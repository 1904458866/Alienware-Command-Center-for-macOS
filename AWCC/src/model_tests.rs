use crate::device::{model_for, AW720M_BT, MODELS};
use crate::protocol::{
    decode_battery, decode_info, Change, Light, Mouse, Outcome, Report, Transport, Zone,
};

#[derive(Default)]
struct Mock {
    requests: Vec<Report>,
}

fn info(pid: u16) -> Report {
    let mut reply = [0; 65];
    reply[1] = 0xc0;
    reply[3] = 36;
    reply[5..9].copy_from_slice(&[1, 2, 3, 4]);
    reply[9..11].copy_from_slice(&pid.to_le_bytes());
    reply[15..20].copy_from_slice(&[4, 8, 12, 16, 24]);
    reply[21..25].copy_from_slice(&[5, 6, 7, 8]);
    reply[26..30].copy_from_slice(&[9, 10, 11, 12]);
    reply
}

impl Transport for Mock {
    fn exchange(&mut self, request: &Report) -> Outcome<Report> {
        self.requests.push(*request);
        let mut reply = *request;
        match (request[1], request[2]) {
            (0xc0, 0) => return Ok(info(0x4e9f)),
            (0x40, _) => reply[3] = 1,
            _ => panic!("Unexpected query {request:?}"),
        }
        Ok(reply)
    }
}

fn mouse(pid: u16) -> Mouse<Mock> {
    Mouse {
        io: Mock::default(),
        pid,
    }
}

fn dpi(values: &[u16], rates: Option<[u8; 5]>) -> Change {
    Change::Dpi {
        active: 1,
        dpi: values.to_vec(),
        rates,
        persist: true,
    }
}

#[test]
fn supported_interfaces_and_dpi_bounds() {
    assert_eq!(MODELS.len(), 7);
    let mut pids = std::collections::HashSet::new();
    for m in MODELS {
        for pid in [m.wired, m.receiver].into_iter().flatten() {
            assert!(pids.insert(pid));
            assert_eq!(model_for(pid), Some(m));
            let rates = m.pro().then_some([0; 5]);
            let mut values = vec![m.max_dpi; m.levels];
            values[2] = 0;
            assert!(dpi(&values, rates).validate(pid).is_ok());
            for invalid in [0, 150, m.max_dpi + 100] {
                values[1] = invalid;
                assert!(dpi(&values, rates).validate(pid).is_err());
            }
            for &id in m.buttons {
                assert!(Change::Button {
                    id,
                    function: 255,
                    repeat: 0
                }
                .validate(pid)
                .is_ok());
            }
        }
    }
    assert_eq!(pids.len(), 11);
    assert_eq!(model_for(AW720M_BT).unwrap().name, "AW720M");
    assert!(model_for(0).is_none());
}

#[test]
fn aw310m_preserves_unused_stages() {
    let mut mouse = mouse(0x4e9f);
    assert_eq!(
        decode_info(&info(mouse.pid), mouse.pid).unwrap().dpi,
        [400, 800, 1200]
    );
    mouse.apply(&dpi(&[800, 12000, 0], None)).unwrap();
    assert_eq!(
        &mouse.io.requests[1][1..12],
        &[0x40, 6, 7, 0, 1, 1, 8, 120, 0, 16, 24]
    );
    assert_eq!(&mouse.io.requests[2][5..8], &[0x9f, 0x4e, 1]);
    assert!(Change::Calibrate.validate(mouse.pid).is_err());
}

#[test]
fn dpi_format_matches_firmware() {
    for pid in [0x302e, 0x302d, 0x3028, 0x3029, 0x211f, 0x2120] {
        let mut mouse = mouse(pid);
        let rates = mouse.model().pro().then_some([0, 5, 6, 2, 3]);
        let values = [100, 26000, 25500, 25600, 0];
        mouse.apply(&dpi(&values, rates)).unwrap();
        let packet = &mouse.io.requests[0];
        assert_eq!(
            &packet[1..7],
            &[0x40, 6, if rates.is_some() { 17 } else { 12 }, 0, 1, 1]
        );
        assert_eq!(&packet[7..17], &[1, 0, 4, 1, 255, 0, 0, 1, 0, 0]);
        let mut r = info(pid);
        r[15..25].copy_from_slice(&packet[7..17]);
        assert_eq!(decode_info(&r, pid).unwrap().dpi, values);
        if let Some(rates) = rates {
            assert_eq!(&packet[17..22], &rates);
        }
    }
    for pid in [0x4e9e, 0x302a] {
        let mut mouse = mouse(pid);
        mouse
            .apply(&dpi(&[100, 800, 1200, 1600, 16000], None))
            .unwrap();
        assert_eq!(&mouse.io.requests[0][7..12], &[1, 8, 12, 16, 160]);
    }
}

#[test]
fn pro_stage_rates_and_firmware_byte_order() {
    struct Pro;
    impl Transport for Pro {
        fn exchange(&mut self, request: &Report) -> Outcome<Report> {
            if request[2] == 0 {
                return Ok(info(0x2120));
            }
            assert_eq!(&request[1..4], &[0xc0, 0x73, 17]);
            let mut r = *request;
            r[5] = 1;
            r[7..17].copy_from_slice(&[4, 0, 16, 0, 32, 0, 80, 0, 4, 1]);
            r[17..22].copy_from_slice(&[1, 4, 6, 2, 3]);
            Ok(r)
        }
    }
    let data = Mouse {
        io: Pro,
        pid: 0x2120,
    }
    .info()
    .unwrap();
    assert_eq!(data.firmware, "0C.0B.0A.09");
    assert_eq!(data.receiver.as_deref(), Some("04.03.02.01"));
    assert_eq!(data.dpi, [400, 1600, 3200, 8000, 26000]);
    assert_eq!(data.rate, 5);
    assert_eq!(data.rates, Some([1, 5, 6, 2, 3]));
    let high = dpi(&data.dpi, Some([4; 5]));
    assert!(high.validate(0x211f).is_ok());
    assert!(high.validate(0x2120).is_err());
}

#[test]
fn lighting_addresses_and_unsupported_writes() {
    let lighting = |id| Change::Lighting {
        zones: vec![Zone {
            id,
            light: Light {
                mode: 1,
                brightness: 75,
                tempo: 0,
                colors: [[30, 120, 180]; 3],
            },
        }],
    };
    for (pid, id, cmd) in [
        (0x4e9e, 1, 0x10),
        (0x302a, 1, 0x10),
        (0x3029, 1, 0x10),
        (0x4ec0, 2, 0x12),
        (0x302d, 3, 0x13),
    ] {
        let mut mouse = mouse(pid);
        mouse.apply(&lighting(id)).unwrap();
        assert_eq!(mouse.io.requests[0][2], cmd);
        assert_eq!(&mouse.io.requests[1][7..10], &[0, 1, 0]);
    }
    for pid in [AW720M_BT, 0x211f, 0x2120] {
        let mut mouse = mouse(pid);
        assert!(mouse.apply(&lighting(1)).is_err());
        assert!(mouse.io.requests.is_empty());
    }
    assert!(dpi(&[800; 5], None).validate(AW720M_BT).is_err());
    assert!(lighting(2).validate(0x3028).is_err());
}

#[test]
fn power_and_macro_limits_are_model_specific() {
    let mut r = [0; 65];
    r[3] = 9;
    r[5] = 1;
    r[6] = 10;
    r[11] = 68;
    r[12] = 2;
    assert_eq!(decode_battery(&r, 0x3029).unwrap().level, 10);
    for pid in [0x302e, 0x302d, 0x211f, 0x2120] {
        let b = decode_battery(&r, pid).unwrap();
        assert!(b.quick && b.charging);
        assert_eq!(b.level, 68);
    }
    let sequence = |slot, n| Change::Macro {
        slot,
        actions: vec![[0; 6]; n],
        button: None,
        repeat: 0,
    };
    assert!(sequence(40, 200).validate(0x211f).is_ok());
    assert!(sequence(40, 201).validate(0x211f).is_err());
    assert!(sequence(11, 1).validate(0x302a).is_err());
    assert!(sequence(10, 100).validate(0x4e9e).is_err());
    assert!(Change::Button {
        id: 9,
        function: 71,
        repeat: 0
    }
    .validate(0x302a)
    .is_err());
}
