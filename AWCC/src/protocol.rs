use crate::device::{Action, SaveFlags, PID_DONGLE, REAL_BUTTONS};
use serde::{Deserialize, Serialize};

pub type Report = [u8; 65];
pub type Outcome<T> = Result<T, String>;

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
    pub dpi: [u16; 5],
    pub lod: u8,
    pub sku: Option<u8>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct Battery {
    pub level: u8,
    pub charging: bool,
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
    pub error: Option<String>,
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
        dpi: [u16; 5],
        persist: bool,
    },
    Sensor {
        rate: Option<u8>,
        lod: Option<u8>,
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
        return Err(format!("应答与指令 {command:02X}/{sub:02X} 不一致"));
    }
    if (command == 0x40 || r[3] <= 3) && r[6] == 0xfa {
        return Err(format!(
            "设备拒绝 {command:02X}/{sub:02X}，错误码 0x{:02X}",
            r[7]
        ));
    }
    Ok(())
}

fn require(r: &Report, min: u8) -> Outcome<()> {
    if r[3] < min {
        return Err(format!(
            "读取 {:02X}/{:02X} 得到 {} 字节，需要至少 {min} 字节",
            r[1], r[2], r[3]
        ));
    }
    Ok(())
}

fn version(bytes: &[u8]) -> Option<String> {
    if bytes.iter().all(|&v| v == 0) || bytes.iter().all(|&v| v == 255) {
        return None;
    }
    Some(format!(
        "{:02X}.{:02X}.{:02X}.{:02X}",
        bytes[0], bytes[1], bytes[2], bytes[3]
    ))
}

pub fn decode_info(r: &Report, pid: u16) -> Outcome<Info> {
    require(r, 16)?;
    if u16::from_le_bytes([r[9], r[10]]) != pid {
        return Err("设备信息与当前连接不符，请检查鼠标电源".into());
    }
    let wireless = pid == PID_DONGLE;
    let firmware = if wireless {
        require(r, 20)?;
        version(&r[21..25])
    } else {
        version(&r[5..9])
    }
    .ok_or("没有收到鼠标固件版本")?;
    let receiver = if wireless { version(&r[5..9]) } else { None };
    let dpi = std::array::from_fn(|i| u16::from(r[i + 15]) * 100);
    if r[14] >= 5 || dpi.iter().any(|v| !(100..=16000).contains(v)) {
        return Err("鼠标未返回有效的 DPI 档位".into());
    }
    Ok(Info {
        firmware,
        receiver,
        profile: r[11],
        rate: r[12],
        snap: r[13],
        active: r[14],
        dpi,
        lod: r[20],
        sku: (r[3] >= 25 && r[29] != 255).then_some(r[29]),
    })
}

pub fn decode_battery(r: &Report) -> Outcome<Battery> {
    require(r, 4)?;
    if r[5] != 1 {
        return Err("无线鼠标已休眠或离线".into());
    }
    let level = if r[6] <= 10 { r[11].min(r[6]) } else { r[11] };
    if level > 100 {
        return Err("电量读数无效".into());
    }
    Ok(Battery {
        level,
        charging: r[7] == 1,
        critical: r[8] == 1,
        limit: r[6],
    })
}

fn valid_button(id: u8) -> bool {
    REAL_BUTTONS.iter().any(|i| *i + 1 == usize::from(id))
}

fn valid_repeat(repeat: u8) -> bool {
    matches!(repeat, 0..=99 | 0xe0 | 0xe1)
}

impl Change {
    pub fn validate(&self) -> Outcome<()> {
        match self {
            Self::Lighting { zones } => {
                if !matches!(
                    zones.as_slice(),
                    [Zone { id: 0..=2, .. }]
                        | [Zone { id: 1, .. }, Zone { id: 2, .. }]
                        | [Zone { id: 2, .. }, Zone { id: 1, .. }]
                ) {
                    return Err("请选择一个或两个灯区".into());
                }
                for z in zones {
                    let l = z.light;
                    if l.mode > 6 || (l.mode == 6 && z.id != 0) || l.brightness > 100 || l.tempo > 2
                    {
                        return Err("当前灯区不支持这个灯效、亮度或速度".into());
                    }
                }
            }
            Self::Dpi { active, dpi, .. } => {
                if *active > 4
                    || dpi
                        .iter()
                        .any(|v| !(100..=16000).contains(v) || v % 100 != 0)
                {
                    return Err("DPI 必须是 100 至 16000 之间的 100 倍数".into());
                }
            }
            Self::Sensor { rate, lod } => {
                if (rate.is_none() && lod.is_none())
                    || rate.is_some_and(|v| v > 3)
                    || lod.is_some_and(|v| !matches!(v, 0 | 2 | 4 | 6))
                {
                    return Err("回报率或抬升高度档位无效".into());
                }
            }
            Self::Calibrate => {}
            Self::Button {
                id,
                function,
                repeat,
            } => {
                if !valid_button(*id)
                    || !matches!(function,0..=10|65..=70|255)
                    || !valid_repeat(*repeat)
                    || (*repeat != 0 && !(1..=10).contains(function))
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
                if !(1..=10).contains(slot)
                    || actions.is_empty()
                    || actions.len() > 99
                    || button.is_some_and(|id| !valid_button(id))
                    || !valid_repeat(*repeat)
                {
                    return Err("宏需要 1 至 99 个动作和有效的槽位、按键".into());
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

    pub fn info(&mut self) -> Outcome<Info> {
        let r = self.request(0xc0, 0, 4, &[0, 0x18, 0x25, 0x51, 0x32])?;
        decode_info(&r, self.pid)
    }

    pub fn online(&mut self) -> Outcome<bool> {
        Ok(self.pid != PID_DONGLE || self.query(9, 1)?[5] == 0xcc)
    }

    pub fn battery(&mut self) -> Outcome<Battery> {
        decode_battery(&self.query(10, 4)?)
    }

    pub fn calibration(&mut self) -> Outcome<u8> {
        Ok(self.query(8, 1)?[5])
    }

    pub fn lighting(&mut self) -> Outcome<[Light; 3]> {
        let r = self.query(1, 36)?;
        Ok(std::array::from_fn(|i| {
            let pos = 5 + i * 12;
            Light {
                mode: r[pos],
                brightness: r[pos + 1],
                tempo: r[pos + 2],
                colors: std::array::from_fn(|c| std::array::from_fn(|k| r[pos + 3 + c * 3 + k])),
            }
        }))
    }

    pub fn buttons(&mut self) -> Outcome<[u8; 30]> {
        let r = self.query(2, 30)?;
        Ok(std::array::from_fn(|i| r[5 + i]))
    }

    pub fn slot(&mut self, slot: u8) -> Outcome<Slot> {
        if !(1..=10).contains(&slot) {
            return Err("宏槽位超出 1 至 10 范围".into());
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
        if result.count > 209 || first[3] < 6 || first[6] != 0 || size != 6 * u32::from(result.count) {
            result.error = Some("无法识别宏头部，保留原槽位".into());
            return Ok(result);
        }
        let mut page = first;
        let count = usize::from(result.count);
        for index in 0..(count + 1).div_ceil(10) {
            if index > 0 {
                match self.request(0xc0, sub, 4, &[index as u8]) {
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
            result.actions.extend_from_slice(page[start..start + needed * 6].as_chunks::<6>().0);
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
            self.write(0x20 + slot - 1, &page)?;
        }
        Ok(())
    }

    pub fn apply(&mut self, change: &Change) -> Outcome<()> {
        change.validate()?;
        let mut flags = SaveFlags::default();
        match change {
            Change::Lighting { zones } => {
                for z in zones {
                    let light = z.light.normalized();
                    let mut p = [0; 13];
                    p[1..4].copy_from_slice(&[light.mode, light.brightness, light.tempo]);
                    p[4..].copy_from_slice(light.colors.as_flattened());
                    self.write(0x10 + z.id, &p)?;
                }
                flags.lighting = true;
            }
            Change::Dpi {
                active,
                dpi,
                persist,
            } => {
                let mut p = [0, *active, 1, 0, 0, 0, 0, 0];
                p[3..].copy_from_slice(&dpi.map(|d| (d / 100) as u8));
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
