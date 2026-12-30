use crate::controller;
use std::ffi::{c_char, c_void, CStr, CString};
use std::sync::mpsc::{self, Sender};

unsafe extern "C" {
    fn aw_run(
        html: *const c_char,
        icon: *const u8,
        size: usize,
        context: *const c_void,
        send: extern "C" fn(*const c_void, *const c_char),
    );
    fn aw_emit(value: *const c_char);
}

extern "C" fn request(context: *const c_void, raw: *const c_char) {
    // AppKit only calls this while aw_run owns the main loop.
    let tx = unsafe { &*context.cast::<Sender<String>>() };
    let value = unsafe { CStr::from_ptr(raw) }
        .to_string_lossy()
        .into_owned();
    if tx.send(value).is_err() {
        let error = c"{\"type\":\"error\",\"error\":{\"text\":\"设备服务已停止，请重新打开应用\",\"args\":[]}}";
        unsafe { aw_emit(error.as_ptr()) };
    }
}

pub fn run() {
    let html = include_str!(concat!(env!("OUT_DIR"), "/ui.html"));
    let page = CString::new(html).expect("界面资源包含无效字符");
    let (tx, rx) = mpsc::channel();
    let worker = std::thread::spawn(move || {
        controller::serve(rx, |value| {
            let json = CString::new(value.to_string()).unwrap();
            unsafe { aw_emit(json.as_ptr()) };
        })
    });
    let icon = include_bytes!("../macos/AlienHead.png");
    unsafe {
        aw_run(
            page.as_ptr(),
            icon.as_ptr(),
            icon.len(),
            std::ptr::from_ref(&tx).cast(),
            request,
        )
    };
    drop(tx);
    worker.join().unwrap();
}
