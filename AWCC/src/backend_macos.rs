use crate::device::{PIDS, VID};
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
    pub product: Option<String>,
    pub manufacturer: Option<String>,
    pub release: u16,
    pub interface: i32,
    pub location: Option<u32>,
}

pub fn discover() -> Outcome<Option<Endpoint>> {
    let api = HidApi::new().map_err(|e| format!("无法枚举 HID 设备，{e}"))?;
    let devices: Vec<_> = api
        .device_list()
        .filter(|d| {
            d.vendor_id() == VID
                && PIDS.contains(&d.product_id())
                && d.usage_page() == 0xff00
                && d.usage() == 1
        })
        .collect();
    let selected = PIDS
        .iter()
        .find_map(|pid| devices.iter().find(|d| d.product_id() == *pid));
    let Some(info) = selected else {
        return Ok(None);
    };
    if devices
        .iter()
        .filter(|d| d.product_id() == info.product_id())
        .count()
        > 1
    {
        return Err("检测到多个同模式的 AW610M，请只保留一个连接".into());
    }
    Ok(Some(Endpoint {
        path: info.path().to_owned(),
        pid: info.product_id(),
        interface: info.interface_number(),
        product: info.product_string().map(str::to_owned),
        manufacturer: info.manufacturer_string().map(str::to_owned),
        release: info.release_number(),
        location: None,
    }))
}

#[derive(Default)]
pub struct Notices {
    pub dpi: bool,
    pub rf: Option<bool>,
    pub battery: Option<Report>,
}

pub struct MacHid {
    dev: HidDevice,
    pending: Notices,
    pub reports: BTreeMap<String, Vec<u8>>,
}

impl Endpoint {
    pub fn open(&mut self) -> Outcome<Mouse<MacHid>> {
        let api = HidApi::new().map_err(|e| format!("无法初始化 HID，{e}"))?;
        api.set_open_exclusive(false);
        let dev = api
            .open_path(&self.path)
            .map_err(|e| format!("无法打开 AW610M 控制接口，{e}"))?;
        self.location = Some(
            dev.get_location_id()
                .map_err(|e| format!("无法取得 USB 位置，{e}"))?,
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
            Ok(n) => Err(format!("HID 应答不完整，收到 {n} / 64 字节")),
            Err(e) => Err(format!("读取鼠标失败，{e}")),
        }
    }

    fn record(&mut self, r: &Report) {
        if r[1] == 0xc0 && matches!(r[2], 0..=2 | 8..=10) {
            self.reports.insert(format!("C0 {:02X}", r[2]), r[1..].to_vec());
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
            .map_err(|e| format!("发送 HID 指令失败，{e}"))?;
        if written != packet.len() {
            return Err(format!("HID 指令仅发出 {written} 字节"));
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
        Err(format!("鼠标未响应 {:02X}/{:02X}", packet[1], packet[2]))
    }
}
