use crate::device::{model_for, Action, DeviceError, Model, SaveFlags, AW720M_BT, PID, PID_DONGLE};
use serde::{Deserialize, Serialize};

pub type Report = [u8; 65];
pub type Outcome<T> = Result<T, DeviceError>;

pub trait Transport {
    fn exchange(&mut self, packet: &Report) -> Outcome<Report>;
}

pub struct Mouse<T> {
    pub io: T,
    pub pid: u16,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct Info {
    pub firmware: String,
    pub receiver: Option<String>,
    pub profile: u8,
    pub rate: u8,
    pub snap: u8,
    pub active: u8,
    pub dpi: Vec<u16>,
    pub rates: Option<[u8; 5]>,
    pub endurance: Option<bool>,
    pub motion: Option<bool>,
    pub lod: u8,
    pub sku: Option<u8>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Battery {
    pub level: u8,
    pub charging: bool,
    pub quick: bool,
    pub critical: bool,
    pub limit: u8,
}

#[derive(Clone, Copy, Debug, PartialEq, Deserialize, Serialize)]
pub struct Light {
    pub mode: u8,
    pub brightness: u8,
    pub tempo: u8,
    pub colors: [[u8; 3]; 3],
}

#[derive(Debug, Serialize)]
pub struct Slot {
    pub count: u8,
    pub actions: Vec<Action>,
    pub error: Option<DeviceError>,
}

#[derive(Debug, Deserialize)]
pub struct Zone {
    pub id: u8,
    pub light: Light,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Change {
    Lighting {
        zones: Vec<Zone>,
    },
    Dpi {
        active: u8,
        dpi: Vec<u16>,
        rates: Option<[u8; 5]>,
        persist: bool,
    },
    Sensor {
        rate: Option<u8>,
        lod: Option<u8>,
    },
    Power {
        endurance: Option<bool>,
        motion: Option<bool>,
    },
    Calibrate,
    Button {
        id: u8,
        function: u8,
        repeat: u8,
    },
    Macro {
        slot: u8,
        actions: Vec<Action>,
        button: Option<u8>,
        repeat: u8,
    },
}

pub fn check_reply(r: &Report, command: u8, sub: u8) -> Outcome<()> {
    if r[1] != command || r[2] != sub {
        return Err(DeviceError::new(
            "应答与指令 {0} 不一致",
            vec![format!("{command:02X}/{sub:02X}")],
        ));
    }
    if (command == 0x40 || r[3] <= 3) && r[6] == 0xfa {
        return Err(DeviceError::new(
            "设备拒绝 {0}，错误码 0x{1}",
            vec![format!("{command:02X}/{sub:02X}"), format!("{:02X}", r[7])],
        ));
    }
    Ok(())
}

fn require(r: &Report, min: u8) -> Outcome<()> {
    if r[3] < min {
        return Err(DeviceError::new(
            "读取 {0} 得到 {1} 字节，需要至少 {2} 字节",
            vec![
                format!("{:02X}/{:02X}", r[1], r[2]),
                r[3].to_string(),
                min.to_string(),
            ],
        ));
    }
    Ok(())
}

fn version(bytes: &[u8], reverse: bool) -> Option<String> {
    if bytes.iter().all(|&v| v == 0) || bytes.iter().all(|&v| v == 255) {
        return None;
    }
    let mut v: [u8; 4] = bytes.try_into().unwrap();
    if reverse {
        v.reverse();
    }
    Some(format!(
        "{:02X}.{:02X}.{:02X}.{:02X}",
        v[0], v[1], v[2], v[3]
    ))
}

fn validate_dpi(model: &Model, active: u8, dpi: &[u16]) -> Outcome<()> {
    if dpi.len() != model.levels
        || usize::from(active) >= dpi.len()
        || dpi[0] == 0
        || dpi[usize::from(active)] == 0
        || dpi.iter().any(|v| *v > model.max_dpi || v % 100 != 0)
    {
        return Err(DeviceError::new(
            "{0} 需要 {1} 档 DPI，首档和当前档不能停用，最高 {2}，步进 100",
            vec![
                model.name.into(),
                model.levels.to_string(),
                model.max_dpi.to_string(),
            ],
        ));
    }
    Ok(())
}

pub fn decode_info(r: &Report, pid: u16) -> Outcome<Info> {
    let model = model_for(pid).ok_or("未知的鼠标型号")?;
    let lod = if model.wide_dpi() { 25 } else { 20 };
    let wireless = model.receiver == Some(pid);
    require(r, (lod - 4 + if wireless { 4 } else { 0 }) as u8)?;
    if u16::from_le_bytes([r[9], r[10]]) != pid {
        return Err("设备信息与当前连接不符，请检查鼠标电源".into());
    }
    let usb = version(&r[5..9], model.pro());
    let (firmware, receiver) = if wireless {
        (version(&r[lod + 1..lod + 5], model.pro()), usb)
    } else {
        (usb, None)
    };
    let dpi = if model.wide_dpi() {
        r[15..25]
            .as_chunks::<2>()
            .0
            .iter()
            .map(|v| {
                u16::from_le_bytes(*v)
                    .checked_mul(100)
                    .ok_or("DPI 读数超出范围")
            })
            .collect::<Result<Vec<_>, _>>()?
    } else {
        r[15..15 + model.levels]
            .iter()
            .map(|v| u16::from(*v) * 100)
            .collect()
    };
    validate_dpi(model, r[14], &dpi)?;
    let reported = |i: usize| usize::from(r[3]) >= i - 4 && r[i] != 255;
    Ok(Info {
        firmware: firmware.ok_or("没有收到鼠标固件版本")?,
        receiver,
        profile: r[11],
        rate: r[12],
        snap: r[13],
        active: r[14],
        dpi,
        rates: None,
        lod: r[lod],
        sku: reported(lod + 9).then_some(r[lod + 9]),
        endurance: (model.wide_dpi() && reported(35)).then_some(r[35] == 1),
        motion: (model.wide_dpi() && reported(36)).then_some(r[36] == 1),
    })
}

pub fn decode_battery(r: &Report, pid: u16) -> Outcome<Battery> {
    require(r, 4)?;
    let model = model_for(pid).ok_or("未知的鼠标型号")?;
    if model.receiver == Some(pid) && r[5] != 1 {
        return Err("无线鼠标已休眠或离线".into());
    }
    let critical = r[8] == 1;
    let limited = pid == PID_DONGLE || (!critical && matches!(model.name, "AW310M" | "AW720M"));
    let level = if limited && r[6] <= 10 {
        r[11].min(r[6])
    } else {
        r[11]
    };
    if level > 100 {
        return Err("电量读数无效".into());
    }
    let quick = model.wide_dpi() && matches!(r[12], 2 | 3);
    Ok(Battery {
        level,
        charging: if model.wide_dpi() {
            r[12] == 1 || quick
        } else {
            r[7] == 1
        },
        quick,
        critical,
        limit: r[6],
    })
}

fn valid_repeat(repeat: u8) -> bool {
    matches!(repeat, 0..=99 | 0xe0 | 0xe1)
}

impl Change {
    pub fn validate(&self, pid: u16) -> Outcome<()> {
        let model = model_for(pid).ok_or("未知的鼠标型号")?;
        if pid == AW720M_BT {
            return Err("蓝牙连接不能写入板载设置".into());
        }
        let valid_rate = |v: u8| {
            v <= 3 || (model.pro() && (v == 5 || v == 6 || (v == 4 && model.wired == Some(pid))))
        };
        match self {
            Self::Lighting { zones } => {
                let count = model.zones.len();
                if zones.is_empty() || zones.len() > count {
                    return Err("请选择当前鼠标支持的灯区".into());
                }
                for (i, z) in zones.iter().enumerate() {
                    let l = z.light;
                    if usize::from(z.id) > count
                        || (z.id == 0 && zones.len() != 1)
                        || zones[..i].iter().any(|other| other.id == z.id)
                        || l.mode > model.max_mode
                        || (l.mode == 6 && count > 1 && z.id != 0)
                        || l.brightness > 100
                        || l.tempo > 2
                    {
                        return Err("当前灯区不支持这个灯效、亮度或速度".into());
                    }
                }
            }
            Self::Dpi {
                active, dpi, rates, ..
            } => {
                validate_dpi(model, *active, dpi)?;
                if model.pro() != rates.is_some()
                    || rates.is_some_and(|values| !values.into_iter().all(valid_rate))
                {
                    return Err("DPI 档位的回报率与连接模式不符".into());
                }
            }
            Self::Sensor { rate, lod } => {
                if (rate.is_none() && lod.is_none())
                    || rate.is_some_and(|v| !valid_rate(v))
                    || lod.is_some_and(|v| !model.lod.contains(&v))
                {
                    return Err("回报率或抬升高度档位无效".into());
                }
            }
            Self::Power { endurance, motion } => {
                if !model.wide_dpi() || (endurance.is_none() && motion.is_none()) {
                    return Err("当前型号不支持这项节能设置".into());
                }
            }
            Self::Calibrate => {
                if model.lod.is_empty() {
                    return Err("当前型号不支持表面校准".into());
                }
            }
            Self::Button {
                id,
                function,
                repeat,
            } => {
                if !model.buttons.contains(id)
                    || (*function > model.slots
                        && !matches!(function, 65..=70 | 255)
                        && !(model.pro() && *function == 73))
                    || !valid_repeat(*repeat)
                    || (*repeat != 0 && !(1..=model.slots).contains(function))
                {
                    return Err("按键、绑定或重复方式无效".into());
                }
            }
            Self::Macro {
                slot,
                actions,
                button,
                repeat,
            } => {
                if !(1..=model.slots).contains(slot)
                    || actions.is_empty()
                    || actions.len() > if model.pro() { 200 } else { 99 }
                    || button.is_some_and(|id| !model.buttons.contains(&id))
                    || !valid_repeat(*repeat)
                {
                    return Err("宏的动作数量、槽位或绑定按键无效".into());
                }
                if actions.iter().any(|a| a[0] > 2) || actions.last().unwrap()[1..4] != [0; 3] {
                    return Err("宏包含不支持的动作，或未在结尾释放所有按键".into());
                }
            }
        }
        Ok(())
    }
}

impl<T: Transport> Mouse<T> {
    pub fn model(&self) -> &'static Model {
        model_for(self.pid).expect("已按 VID / PID 匹配鼠标")
    }

    pub fn wireless(&self) -> bool {
        self.model().receiver == Some(self.pid)
    }

    fn request(&mut self, command: u8, sub: u8, len: u8, payload: &[u8]) -> Outcome<Report> {
        let mut packet = [0; 65];
        packet[1..4].copy_from_slice(&[command, sub, len]);
        packet[4..4 + payload.len()].copy_from_slice(payload);
        let r = self.io.exchange(&packet)?;
        check_reply(&r, command, sub)?;
        Ok(r)
    }

    fn query(&mut self, sub: u8, min: u8) -> Outcome<Report> {
        let r = self.request(0xc0, sub, 0, &[])?;
        require(&r, min)?;
        Ok(r)
    }

    fn info_report(&mut self) -> Outcome<Report> {
        self.request(0xc0, 0, 4, &[0, 0x18, 0x25, 0x51, 0x32])
    }

    pub fn info(&mut self) -> Outcome<Info> {
        let mut r = self.info_report()?;
        if !self.model().pro() {
            return decode_info(&r, self.pid);
        }
        let stages = self.request(0xc0, 0x73, 17, &[])?;
        require(&stages, 17)?;
        r[14] = stages[5];
        r[15..25].copy_from_slice(&stages[7..17]);
        let mut info = decode_info(&r, self.pid)?;
        let rates = std::array::from_fn(|i| match stages[17 + i] {
            4 if self.wireless() => 5,
            rate => rate,
        });
        info.rate = rates[usize::from(info.active)];
        info.rates = Some(rates);
        Ok(info)
    }

    pub fn online(&mut self) -> Outcome<bool> {
        Ok(!self.wireless() || self.query(9, 1)?[5] == 0xcc)
    }

    pub fn battery(&mut self) -> Outcome<Battery> {
        decode_battery(&self.query(10, 4)?, self.pid)
    }

    pub fn calibration(&mut self) -> Outcome<u8> {
        Ok(self.query(8, 1)?[5])
    }

    pub fn lighting(&mut self) -> Outcome<Vec<Light>> {
        let zones = self.model().zones.len();
        let count = if zones == 1 { 1 } else { zones + 1 };
        let r = self.query(1, (count * 12) as u8)?;
        Ok((0..count)
            .map(|i| {
                let pos = 5 + i * 12;
                Light {
                    mode: r[pos],
                    brightness: r[pos + 1],
                    tempo: r[pos + 2],
                    colors: std::array::from_fn(|c| {
                        std::array::from_fn(|k| r[pos + 3 + c * 3 + k])
                    }),
                }
            })
            .collect())
    }

    pub fn buttons(&mut self) -> Outcome<[u8; 30]> {
        let r = self.query(2, 30)?;
        Ok(std::array::from_fn(|i| r[5 + i]))
    }

    pub fn slot(&mut self, slot: u8) -> Outcome<Slot> {
        if !(1..=self.model().slots).contains(&slot) {
            return Err("宏槽位超出范围".into());
        }
        let sub = 0x20 + slot - 1;
        let first = self.request(0xc0, sub, 4, &[0])?;
        require(&first, 1)?;
        let mut result = Slot {
            count: 0,
            actions: Vec::new(),
            error: None,
        };
        if matches!(first[5], 0 | 255) {
            return Ok(result);
        }
        result.count = first[5];
        let size = u32::from_le_bytes([first[7], first[8], first[9], first[10]]);
        if result.count > 209
            || first[3] < 6
            || first[6] != 0
            || size != 6 * u32::from(result.count)
        {
            result.error = Some("无法识别宏头部，保留原槽位".into());
            return Ok(result);
        }
        let mut page = first;
        let count = usize::from(result.count);
        for index in 0..(count + 1).div_ceil(10) {
            if index > 0 {
                let page_id = if self.model().pro() { 0 } else { index as u8 };
                match self.request(0xc0, sub, 4, &[page_id]) {
                    Ok(next) if next[4] == index as u8 && next[5..] != first[5..] => page = next,
                    Ok(_) => {
                        result.error = Some("设备未确认下一页，已停止读取".into());
                        break;
                    }
                    Err(e) => {
                        result.error = Some(e);
                        break;
                    }
                }
            }
            let start = if index == 0 { 11 } else { 5 };
            let end = 5 + usize::from(page[3]).min(60);
            let needed = (count - result.actions.len()).min((65 - start) / 6);
            if end < start + needed * 6 {
                result.error = Some("宏数据页不完整".into());
                break;
            }
            result
                .actions
                .extend_from_slice(page[start..start + needed * 6].as_chunks::<6>().0);
        }
        Ok(result)
    }

    fn write(&mut self, sub: u8, payload: &[u8]) -> Outcome<()> {
        self.request(0x40, sub, (payload.len() - 1) as u8, payload)
            .map(|_| ())
    }

    fn save(&mut self, flags: SaveFlags) -> Outcome<()> {
        let [lo, hi] = self.pid.to_le_bytes();
        self.write(
            0x60,
            &[
                0,
                lo,
                hi,
                flags.profile as u8,
                flags.lighting as u8,
                flags.buttons as u8,
                flags.macro_data,
                flags.macro_name,
            ],
        )
    }

    fn set_button(&mut self, id: u8, function: u8, repeat: u8) -> Outcome<()> {
        self.write(0x1a, &[0, id, function, 0, repeat, 0, 0, 0])
    }

    fn set_macro(&mut self, slot: u8, actions: &[Action]) -> Outcome<()> {
        let mut bytes = vec![actions.len() as u8, 0];
        bytes.extend_from_slice(&((actions.len() * 6) as u32).to_le_bytes());
        bytes.extend_from_slice(actions.as_flattened());
        for (i, part) in bytes.chunks(60).enumerate() {
            let mut page = [0; 61];
            page[0] = i as u8;
            page[1..1 + part.len()].copy_from_slice(part);
            let len = if i == 0 { 60 } else { part.len() };
            self.write(0x20 + slot - 1, &page[..=len])?;
        }
        Ok(())
    }

    pub fn apply(&mut self, change: &Change) -> Outcome<()> {
        change.validate(self.pid)?;
        let mut flags = SaveFlags::default();
        match change {
            Change::Lighting { zones } => {
                for z in zones {
                    let light = z.light.normalized();
                    let mut p = [0; 13];
                    p[1..4].copy_from_slice(&[light.mode, light.brightness, light.tempo]);
                    p[4..].copy_from_slice(light.colors.as_flattened());
                    let zone = if self.model().zones.len() == 1 {
                        0
                    } else {
                        z.id
                    };
                    self.write(0x10 + zone, &p)?;
                }
                flags.lighting = true;
            }
            Change::Dpi {
                active,
                dpi,
                rates,
                persist,
            } => {
                let mut p = vec![0, *active, 1];
                if self.model().wide_dpi() {
                    for value in dpi {
                        p.extend_from_slice(&(value / 100).to_le_bytes());
                    }
                    if let Some(rates) = rates {
                        p.extend_from_slice(rates);
                    }
                } else {
                    p.extend(dpi.iter().map(|d| (d / 100) as u8));
                    if dpi.len() < 5 {
                        let report = self.info_report()?;
                        decode_info(&report, self.pid)?;
                        p.extend_from_slice(&report[15 + dpi.len()..20]);
                    }
                }
                self.write(6, &p)?;
                if !persist {
                    return Ok(());
                }
                flags.profile = true;
            }
            Change::Sensor { rate, lod } => {
                if let Some(v) = rate {
                    self.write(4, &[0, *v])?;
                }
                if let Some(v) = lod {
                    self.write(7, &[0, *v])?;
                }
                flags.profile = true;
            }
            Change::Power { endurance, motion } => {
                if let Some(on) = endurance {
                    if self.model().pro() {
                        let report = self.info_report()?;
                        require(&report, 33)?;
                        self.write(0x15, &[0, *on as u8, report[37], 0])?;
                    } else {
                        self.write(0x15, &[0, *on as u8])?;
                    }
                }
                if let Some(on) = motion {
                    self.write(0x16, &[0, *on as u8])?;
                }
                flags.profile = true;
            }
            Change::Calibrate => return self.write(8, &[0, 2]),
            Change::Button {
                id,
                function,
                repeat,
            } => {
                self.set_button(*id, *function, *repeat)?;
                flags.buttons = true;
            }
            Change::Macro {
                slot,
                actions,
                button,
                repeat,
            } => {
                self.set_macro(*slot, actions)?;
                if let Some(id) = button {
                    self.set_button(*id, *slot, *repeat)?;
                    flags.buttons = true;
                }
                flags.macro_data = *slot;
                if !matches!(self.pid, PID | PID_DONGLE) && !self.model().pro() {
                    flags.macro_name = *slot;
                }
            }
        }
        self.save(flags)
    }
}

impl Light {
    pub fn normalized(mut self) -> Self {
        if self.mode == 0 {
            self.brightness = 0;
        }
        if matches!(self.mode, 0 | 1) {
            self.tempo = 0;
        }
        if matches!(self.mode, 0 | 4 | 6) {
            self.colors = [[0; 3]; 3];
        }
        if self.mode == 1 {
            self.colors[1..].fill([0; 3]);
        }
        self
    }
}
