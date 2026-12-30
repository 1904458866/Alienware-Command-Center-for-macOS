use crate::device::{model_for, DeviceError, Model, AW720M_BT};
use crate::protocol::{Mouse, Outcome, Report, Transport};
use hidapi::{HidApi, HidDevice};
use serde::Serialize;
use std::collections::BTreeMap;
use std::ffi::CString;
use std::time::{Duration, Instant};

#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct Endpoint {
    #[serde(skip)]
    path: CString,
    pub pid: u16,
    pub model: &'static Model,
    pub product: Option<String>,
    pub manufacturer: Option<String>,
    pub release: u16,
    pub interface: i32,
    pub location: Option<u32>,
}

pub fn discover() -> Outcome<Vec<Endpoint>> {
    let api = HidApi::new()
        .map_err(|e| DeviceError::new("无法枚举 HID 设备，{0}", vec![e.to_string()]))?;
    let mut devices = Vec::new();
    for info in api.device_list() {
        let pid = info.product_id();
        let Some(model) = model_for(pid) else {
            continue;
        };
        let usage = if pid == AW720M_BT {
            (1, 2)
        } else {
            (0xff00, 1)
        };
        if info.vendor_id() != model.vid || (info.usage_page(), info.usage()) != usage {
            continue;
        }
        devices.push(Endpoint {
            path: info.path().to_owned(),
            pid,
            model,
            interface: info.interface_number(),
            product: info.product_string().map(str::to_owned),
            manufacturer: info.manufacturer_string().map(str::to_owned),
            release: info.release_number(),
            location: None,
        });
    }
    devices.sort_by_key(|ep| (ep.pid == AW720M_BT, ep.wireless(), ep.pid));
    if let Some(pair) = devices.windows(2).find(|pair| pair[0].pid == pair[1].pid) {
        return Err(DeviceError::new(
            "检测到多个同模式的 {0}，请只保留一个连接",
            vec![pair[0].model.name.into()],
        ));
    }
    Ok(devices)
}

#[derive(Default)]
pub struct Notices {
    pub dpi: bool,
    pub rf: Option<bool>,
    pub battery: Option<Report>,
    pub profile: bool,
}

pub struct MacHid {
    dev: HidDevice,
    pending: Notices,
    pub reports: BTreeMap<String, Vec<u8>>,
}

impl Endpoint {
    pub fn wireless(&self) -> bool {
        self.model.receiver == Some(self.pid)
    }

    pub fn open(&mut self) -> Outcome<Mouse<MacHid>> {
        let api = HidApi::new()
            .map_err(|e| DeviceError::new("无法初始化 HID，{0}", vec![e.to_string()]))?;
        api.set_open_exclusive(false);
        let dev = api.open_path(&self.path).map_err(|e| {
            DeviceError::new(
                "无法打开 {0} 控制接口，{1}",
                vec![self.model.name.into(), e.to_string()],
            )
        })?;
        self.location = Some(
            dev.get_location_id()
                .map_err(|e| DeviceError::new("无法取得 USB 位置，{0}", vec![e.to_string()]))?,
        );
        Ok(Mouse {
            io: MacHid {
                dev,
                pending: Notices::default(),
                reports: BTreeMap::new(),
            },
            pid: self.pid,
        })
    }

    pub fn same_device(&self, other: &Self) -> bool {
        self.path == other.path && self.pid == other.pid
    }
}

impl MacHid {
    fn receive(&self, ms: i32) -> Outcome<Option<Report>> {
        let mut r = [0; 65];
        // macOS omits report ID 0 on input.
        match self.dev.read_timeout(&mut r[1..], ms) {
            Ok(0) => Ok(None),
            Ok(64) => Ok(Some(r)),
            Ok(n) => Err(DeviceError::new(
                "HID 应答不完整，收到 {0} / 64 字节",
                vec![n.to_string()],
            )),
            Err(e) => Err(DeviceError::new("读取鼠标失败，{0}", vec![e.to_string()])),
        }
    }

    fn record(&mut self, r: &Report) {
        if r[1] == 0xc0 && matches!(r[2], 0..=2 | 8..=10 | 0x73) {
            self.reports
                .insert(format!("C0 {:02X}", r[2]), r[1..].to_vec());
        }
    }

    fn notice(&mut self, r: Report) {
        if r[1] != 0xc0 {
            return;
        }
        self.record(&r);
        match r[2] {
            7 if r[3] == 10 && (matches!(r[13], 66 | 71) || r[14] == 67) => self.pending.dpi = true,
            9 if r[3] >= 1 => self.pending.rf = Some(r[5] == 0xcc),
            10 if r[3] >= 4 => self.pending.battery = Some(r),
            0x76 if r[3] >= 1 => self.pending.profile = true,
            _ => {}
        }
    }

    pub fn listen(&mut self) -> Outcome<Notices> {
        while let Some(r) = self.receive(0)? {
            self.notice(r);
        }
        Ok(std::mem::take(&mut self.pending))
    }
}

impl Transport for MacHid {
    fn exchange(&mut self, packet: &Report) -> Outcome<Report> {
        let written = self
            .dev
            .write(packet)
            .map_err(|e| DeviceError::new("发送 HID 指令失败，{0}", vec![e.to_string()]))?;
        if written != packet.len() {
            return Err(DeviceError::new(
                "HID 指令仅发出 {0} 字节",
                vec![written.to_string()],
            ));
        }
        let deadline = Instant::now() + Duration::from_millis(800);
        while let Some(remaining) = deadline.checked_duration_since(Instant::now()) {
            let Some(r) = self.receive(remaining.as_millis() as i32)? else {
                break;
            };
            if r[1..3] == packet[1..3] {
                self.record(&r);
                return Ok(r);
            }
            self.notice(r);
        }
        Err(DeviceError::new(
            "鼠标未响应 {0}",
            vec![format!("{:02X}/{:02X}", packet[1], packet[2])],
        ))
    }
}
