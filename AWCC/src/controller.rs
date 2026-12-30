use crate::backend_macos::{discover, Endpoint, MacHid};
use crate::device::{parse_macro, PID_DONGLE};
use crate::protocol::{
    decode_battery, Battery, Change, Info, Light, Mouse, Outcome, Slot, Transport,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::time::{Duration, Instant};

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase")]
enum Command {
    Refresh,
    Parse { text: String },
    Apply { session: u64, change: Change },
}

#[derive(Serialize, Default)]
struct State {
    session: u64,
    endpoint: Option<Endpoint>,
    status: &'static str,
    info: Option<Info>,
    lighting: Option<[Light; 3]>,
    battery: Option<Battery>,
    buttons: Option<[u8; 30]>,
    slots: Vec<Option<Slot>>,
    calibration: Option<u8>,
    errors: BTreeMap<String, String>,
}

impl State {
    fn record<V>(&mut self, key: &str, result: Outcome<V>) -> Option<V> {
        match result {
            Ok(val) => {
                self.errors.remove(key);
                Some(val)
            }
            Err(e) => {
                self.errors.insert(key.into(), e);
                None
            }
        }
    }

    fn read_slot<T: Transport>(&mut self, mouse: &mut Mouse<T>, slot: u8) {
        let result = self.record(&format!("slot{slot}"), mouse.slot(slot));
        self.slots[usize::from(slot - 1)] = result;
    }

    fn load<T: Transport>(&mut self, mouse: &mut Mouse<T>) -> Outcome<()> {
        self.info = Some(mouse.info()?);
        if mouse.pid == PID_DONGLE {
            self.battery = self.record("battery", mouse.battery());
        }
        self.lighting = self.record("lighting", mouse.lighting());
        self.calibration = self.record("calibration", mouse.calibration());
        self.buttons = self.record("buttons", mouse.buttons());
        self.slots = (1..=10).map(|_| None).collect();
        for slot in 1..=10 {
            self.read_slot(mouse, slot);
        }
        self.status = "online";
        Ok(())
    }

    fn apply<T: Transport>(
        &mut self,
        mouse: &mut Mouse<T>,
        session: u64,
        change: &Change,
    ) -> Outcome<()> {
        if self.status != "online" || self.session != session || !mouse.online()? {
            return Err("连接已改变，请重新读取后再保存".into());
        }
        change.validate()?;
        if let Change::Macro { slot, .. } = change {
            let current = self.slots[usize::from(*slot - 1)].as_ref();
            if !matches!(current,Some(s) if s.error.is_none()) {
                return Err("该宏槽未完整读取，无法覆盖".into());
            }
        }
        let sent = mouse.apply(change);
        let matched = match change {
            Change::Lighting { zones } => {
                self.lighting = self.record("lighting", mouse.lighting());
                self.lighting.is_some_and(|lights| {
                    zones.iter().all(|z| {
                        let target = z.light.normalized();
                        if z.id == 0 {
                            lights[1] == target && lights[2] == target
                        } else {
                            lights[usize::from(z.id)] == target
                        }
                    })
                })
            }
            Change::Dpi { active, dpi, .. } => {
                self.info = self.record("info", mouse.info());
                self.info
                    .as_ref()
                    .is_some_and(|i| i.active == *active && i.dpi == *dpi)
            }
            Change::Sensor { rate, lod } => {
                self.info = self.record("info", mouse.info());
                self.info.as_ref().is_some_and(|i| {
                    rate.is_none_or(|v| i.rate == v) && lod.is_none_or(|v| i.lod == v)
                })
            }
            Change::Calibrate => {
                self.calibration = self.record("calibration", mouse.calibration());
                matches!(self.calibration, Some(0 | 1))
            }
            Change::Button { id, function, .. } => {
                self.buttons = self.record("buttons", mouse.buttons());
                self.buttons
                    .is_some_and(|b| b[usize::from(*id - 1)] == *function)
            }
            Change::Macro {
                slot,
                actions,
                button,
                ..
            } => {
                self.read_slot(mouse, *slot);
                let bound = if let Some(id) = button {
                    self.buttons = self.record("buttons", mouse.buttons());
                    self.buttons
                        .is_some_and(|b| b[usize::from(*id - 1)] == *slot)
                } else {
                    true
                };
                bound
                    && self.slots[usize::from(*slot - 1)]
                        .as_ref()
                        .is_some_and(|m| m.error.is_none() && m.actions == *actions)
            }
        };
        sent?;
        if !matched {
            return Err("设备已应答，但回读未能确认全部更改，请核对实际状态".into());
        }
        Ok(())
    }
}

struct Controller {
    state: State,
    mouse: Option<Mouse<MacHid>>,
    scan: Instant,
    rf: Instant,
    battery: Instant,
    calibration: Instant,
}

impl Controller {
    fn new() -> Self {
        let now = Instant::now();
        Self {
            state: State {
                status: "disconnected",
                ..State::default()
            },
            mouse: None,
            scan: now,
            rf: now,
            battery: now,
            calibration: now,
        }
    }

    fn clear(&mut self, status: &'static str) {
        self.state = State {
            status,
            session: self.state.session + 1,
            endpoint: self.state.endpoint.take(),
            ..State::default()
        };
    }

    fn reload(&mut self, online: bool) -> Outcome<()> {
        self.clear(if online { "reading" } else { "sleep" });
        if online {
            self.state.load(self.mouse.as_mut().unwrap())?;
        }
        self.battery = Instant::now();
        self.rf = Instant::now();
        Ok(())
    }

    fn detect(&mut self, force: bool) -> Outcome<bool> {
        self.scan = Instant::now();
        let endpoint = discover()?;
        let same = match (&self.state.endpoint, &endpoint) {
            (Some(a), Some(b)) => a.same_device(b),
            (None, None) => true,
            _ => false,
        };
        if !force && same {
            return Ok(false);
        }
        self.mouse = None;
        self.state.endpoint = endpoint;
        self.clear("disconnected");
        if let Some(ep) = &mut self.state.endpoint {
            let mut mouse = ep.open()?;
            let online = mouse.online()?;
            self.mouse = Some(mouse);
            self.reload(online)?;
        }
        Ok(true)
    }

    fn tick(&mut self) -> Outcome<Option<&'static str>> {
        if self.scan.elapsed() >= Duration::from_secs(3) && self.detect(false)? {
            return Ok(Some("connection"));
        }
        let Some(mouse) = &mut self.mouse else {
            return Ok(None);
        };
        let notices = mouse.io.listen()?;
        let online = self.state.status == "online";
        let mut event = None;
        if mouse.pid == PID_DONGLE {
            let link = if let Some(up) = notices.rf {
                Some(up)
            } else if self.rf.elapsed() >= Duration::from_secs(if online { 12 } else { 3 }) {
                self.rf = Instant::now();
                Some(mouse.online()?)
            } else {
                None
            };
            if link.is_some_and(|up| online != up) {
                self.reload(!online)?;
                return Ok(Some("connection"));
            }
            if !online {
                return Ok(None);
            }
            if notices.battery.is_some() || self.battery.elapsed() >= Duration::from_secs(30) {
                self.battery = Instant::now();
                let b = match notices.battery {
                    Some(r) => decode_battery(&r),
                    None => mouse.battery(),
                };
                self.state.battery = self.state.record("battery", b);
                event = Some("battery");
            }
        }
        if notices.dpi {
            self.state.info = self.state.record("info", mouse.info());
            event = Some("dpi");
        }
        if self.state.calibration == Some(1) && self.calibration.elapsed() >= Duration::from_secs(1)
        {
            self.calibration = Instant::now();
            self.state.calibration = self.state.record("calibration", mouse.calibration());
            if self.state.calibration != Some(1) {
                event = Some("calibration");
            }
        }
        Ok(event)
    }

    fn fault(&mut self, error: String) {
        self.mouse = None;
        self.clear("error");
        self.state.errors.insert("connection".into(), error);
    }

    fn response(&self, cause: &str, error: Option<String>) -> Value {
        let reports = self.mouse.as_ref().map(|mouse| &mouse.io.reports);
        json!({"type":"state","cause":cause,"data":self.state,"error":error,"reports":reports})
    }

    fn command(&mut self, raw: &str) -> Value {
        match serde_json::from_str::<Command>(raw) {
            Ok(Command::Refresh) => {
                if let Err(e) = self.detect(true) {
                    self.fault(e);
                }
                self.response("refresh", None)
            }
            Ok(Command::Apply { session, change }) => {
                let result = self
                    .mouse
                    .as_mut()
                    .ok_or_else(|| "当前没有连接鼠标".to_owned())
                    .and_then(|m| self.state.apply(m, session, &change));
                self.response("apply", result.err())
            }
            Ok(Command::Parse { text }) => match parse_macro(&text) {
                Ok(actions) => json!({"type":"parsed","text":text,"actions":actions}),
                Err(error) => json!({"type":"parsed","text":text,"error":error}),
            },
            Err(e) => json!({"type":"error","error":format!("操作格式不正确，{e}")}),
        }
    }
}

pub fn serve(rx: Receiver<String>, emit: impl Fn(Value)) {
    let mut app = Controller::new();
    loop {
        match rx.recv_timeout(Duration::from_millis(150)) {
            Ok(command) => emit(app.command(&command)),
            Err(RecvTimeoutError::Timeout) => match app.tick() {
                Ok(Some(cause)) => emit(app.response(cause, None)),
                Ok(None) => {}
                Err(error) => {
                    app.fault(error);
                    emit(app.response("connection", None));
                }
            },
            Err(RecvTimeoutError::Disconnected) => return,
        }
    }
}
