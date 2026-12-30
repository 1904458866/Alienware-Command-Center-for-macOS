#[derive(Clone, Copy, Debug, Default)]
pub struct SaveFlags {
    pub profile: bool,
    pub lighting: bool,
    pub buttons: bool,
    pub macro_data: u8,
    pub macro_name: u8,
}

/// One 6-byte macro action: [type, modifiers, key1, key2, delay_lo, delay_hi].
pub type Action = [u8; 6];

pub const VID: u16 = 0x0461;
/// Wired mode (USB directly into the mouse).
pub const PID: u16 = 0x4E9D;
/// Wireless mode (the USB dongle). Same HID protocol, different USB PID.
pub const PID_DONGLE: u16 = 0x4EC0;
pub const PIDS: [u16; 2] = [PID, PID_DONGLE];

/// HID usage IDs used by the mouse macro engine (AWCC's VK -> HID table).
pub fn key_code(name: &str) -> Option<u8> {
    let n = name.to_ascii_lowercase();
    let table = [
        ("a", 4u8), ("b", 5), ("c", 6), ("d", 7), ("e", 8), ("f", 9),
        ("g", 10), ("h", 11), ("i", 12), ("j", 13), ("k", 14), ("l", 15),
        ("m", 16), ("n", 17), ("o", 18), ("p", 19), ("q", 20), ("r", 21),
        ("s", 22), ("t", 23), ("u", 24), ("v", 25), ("w", 26), ("x", 27),
        ("y", 28), ("z", 29), ("1", 30), ("2", 31), ("3", 32), ("4", 33),
        ("5", 34), ("6", 35), ("7", 36), ("8", 37), ("9", 38), ("0", 39),
        ("enter", 40), ("esc", 41), ("backspace", 42), ("tab", 43),
        ("space", 44), ("-", 45), ("=", 46), ("[", 47), ("]", 48),
        ("\\", 49), (";", 51), ("'", 52), ("`", 53), (",", 54), (".", 55),
        ("/", 56), ("f1", 58), ("f2", 59), ("f3", 60), ("f4", 61),
        ("f5", 62), ("f6", 63), ("f7", 64), ("f8", 65), ("f9", 66),
        ("f10", 67), ("f11", 68), ("f12", 69), ("home",74), ("pageup",75),
        ("delete",76), ("end",77), ("pagedown",78), ("right",79),
        ("left",80), ("down",81), ("up",82),
    ];
    table.iter().find(|(k, _)| *k == n).map(|(_, v)| *v)
}

/// Modifier bit for a chord component, if it is a modifier.
pub fn modifier_bit(name: &str) -> Option<u8> {
    match name.to_ascii_lowercase().as_str() {
        "ctrl" | "lctrl" => Some(1),
        "shift" | "lshift" => Some(2),
        "alt" | "lalt" | "option" => Some(4),
        "win" | "lwin" | "cmd" | "command" => Some(8),
        "rctrl" => Some(0x10),
        "rshift" => Some(0x20),
        "ralt" => Some(0x40),
        "rwin" => Some(0x80),
        _ => None,
    }
}

/// Build macro actions from e.g. "ctrl+a hello delay:100".
pub fn parse_macro(spec: &str) -> Result<Vec<Action>, String> {
    let mut toks: Vec<String> = Vec::new();
    for tok in spec.split_whitespace() {
        if tok.starts_with("delay:") || tok.contains('+') || key_code(tok).is_some()
            || modifier_bit(tok).is_some()
        {
            toks.push(tok.to_string());
        } else {
            toks.extend(tok.chars().map(|c| c.to_string()));
        }
    }
    let mut actions = Vec::new();
    for tok in toks {
        if let Some(ms) = tok.strip_prefix("delay:") {
            let ms: u16 = ms.parse().map_err(|_| "延时无效，请用 delay:100 表示等待 100 毫秒".to_string())?;
            actions.push([1, 0, 0, 0, ms as u8, (ms >> 8) as u8]);
            continue;
        }
        let mut mask = 0u8;
        let mut keys = Vec::new();
        for part in tok.split('+') {
            if let Some(b) = modifier_bit(part) {
                mask |= b;
            } else if let Some(k) = key_code(part) {
                keys.push(k);
            } else {
                return Err(format!("无法识别按键 {:?}", part));
            }
        }
        if !(1..=2).contains(&keys.len()) {
            return Err("每个组合键需要 1 至 2 个普通按键".into());
        }
        let mut press = [1, mask, 0, 0, 0, 0];
        press[2..2 + keys.len()].copy_from_slice(&keys);
        actions.push(press);
        actions.push([1, mask, 0, 0, 0, 0]);
        if mask != 0 {
            actions.push([1, 0, 0, 0, 0, 0]); // release modifiers
        }
    }
    actions.push([1, 0, 0, 0, 0, 0]); // end
    Ok(actions)
}

pub const REAL_BUTTONS: [usize; 7] = [0, 1, 2, 3, 4, 8, 9];
