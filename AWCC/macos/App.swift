import AppKit
import IOKit.hid
import WebKit
import UniformTypeIdentifiers

typealias SendRequest = @convention(c) (UnsafeRawPointer, UnsafePointer<CChar>) -> Void

@_cdecl("aw_run")
func runApp(_ html: UnsafePointer<CChar>, _ icon: UnsafeRawPointer, _ size: Int,
            _ context: UnsafeRawPointer, _ send: @escaping SendRequest) {
    let application = NSApplication.shared
    let logo = NSImage(data: Data(bytes: icon, count: size))!
    let app = App(html: String(cString: html), logo: logo) { command in
        command.withCString { send(context, $0) }
    }
    UserDefaults.standard.register(defaults: [SystemControls.dockKey: true])
    let dock = UserDefaults.standard.bool(forKey: SystemControls.dockKey)
    application.setActivationPolicy(dock ? .regular : .accessory)
    application.delegate = app
    withExtendedLifetime(app) { application.run() }
}

@_cdecl("aw_emit")
func receive(_ raw: UnsafePointer<CChar>) {
    let json = String(cString: raw)
    DispatchQueue.main.async {
        (NSApp.delegate as? App)?.receiveState(json)
    }
}

final class ControlWindow: NSWindow {
    private var press: NSEvent?

    override func sendEvent(_ event: NSEvent) {
        if event.type == .leftMouseDown { press = event }
        if event.type == .leftMouseUp { press = nil }
        super.sendEvent(event)
    }

    func dragBackground() {
        guard let press, !styleMask.contains(.fullScreen) else { return }
        self.press = nil
        performDrag(with: press)
    }
}

final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    static let name = "Alienware Command Center"
    private let html: String
    private let logo: NSImage
    private var system: SystemControls!
    private let request: (String) -> Void
    private let preferences = "AlienFX.preferences.v2"
    private var window: ControlWindow!
    private var web: WKWebView!
    private var controls: ControlToolbar!
    private var mouse: MouseInterface?
    private var session: Int?
    private var mouseTest: MouseTest?
    private var hud: NSPanel?
    private var hudTimer: Timer?
    private var ready = false
    private var authorizedQuit = false

    init(html: String, logo: NSImage, request: @escaping (String) -> Void) {
        self.html = html
        self.logo = logo
        self.request = request
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let launchEvent = NSAppleEventManager.shared().currentAppleEvent
        let login = launchEvent?.eventID == kAEOpenApplication &&
            launchEvent?.paramDescriptor(forKeyword: keyAEPropData)?.enumCodeValue == keyAELaunchedAsLogInItem
        system = SystemControls(icon: logo) { [weak self] action in self?.openControl(action) }
        system.updateSummary(tr("正在读取鼠标…", "Reading mouse settings…"))
        let screen = NSScreen.main!.visibleFrame
        let size = NSSize(width: min(1376, screen.width * 0.94), height: min(808, screen.height * 0.94))
        window = ControlWindow(contentRect: NSRect(origin: .zero, size: size),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.delegate = self
        window.title = App.name
        window.minSize = NSSize(width: 920, height: 600)
        window.titleVisibility = .hidden
        window.isMovable = true
        window.titlebarSeparatorStyle = .none
        window.backgroundColor = .windowBackgroundColor
        configureToolbar()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self, name: "aw")
        web = WKWebView(frame: NSRect(origin: .zero, size: size), configuration: config)
        web.navigationDelegate = self
        web.allowsMagnification = false
        window.contentView = web
        window.setFrame(NSRect(origin: .zero, size: size), display: false)
        window.center()
        window.setFrameAutosaveName("AW610M.Main")
        configureMenu()
        web.loadHTMLString(html, baseURL: nil)
        if !login { showWindow() }
    }

    private func showWindow() {
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func openControl(_ action: String) {
        showWindow()
        if ready && action != "show" { deliver(["type":"toolbar", "action":action]) }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showWindow()
        return true
    }

    func applicationDidBecomeActive(_ notification: Notification) {
        if ready { syncSystem() }
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        mouseTest?.stop()
        sender.orderOut(nil)
        return false
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if !ready || authorizedQuit { return .terminateNow }
        deliver(["type":"quit"])
        return .terminateCancel
    }

    func windowDidResignKey(_ notification: Notification) {
        mouseTest?.stop()
    }

    func applicationWillTerminate(_ notification: Notification) {
        mouseTest?.stop()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.absoluteString == "about:blank" ? .allow : .cancel)
    }

    private func configureToolbar() {
        controls = ControlToolbar(window: window) { [weak self] action in
            self?.deliver(["type":"toolbar", "action":action])
        }
    }

    private func configureMenu() {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let item = NSMenuItem()
            bar.addItem(item)
            let child = NSMenu(title: title)
            item.submenu = child
            return child
        }
        let app = menu(App.name)
        app.addItem(withTitle: tr("关于 \(App.name)", "About \(App.name)"), action: #selector(about), keyEquivalent: "").target = self
        app.addItem(withTitle: tr("偏好设置…", "Preferences…"), action: #selector(options), keyEquivalent: ",").target = self
        app.addItem(.separator())
        app.addItem(withTitle: tr("隐藏 \(App.name)", "Hide \(App.name)"), action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: tr("退出 \(App.name)", "Quit \(App.name)"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = menu(tr("编辑", "Edit"))
        for (name, selector, key) in [(tr("撤销", "Undo"),"undo:","z"), (tr("重做", "Redo"),"redo:","Z"), (tr("剪切", "Cut"),"cut:","x"),
                                      (tr("复制", "Copy"),"copy:","c"), (tr("粘贴", "Paste"),"paste:","v"), (tr("全选", "Select All"),"selectAll:","a")] {
            edit.addItem(withTitle: name, action: NSSelectorFromString(selector), keyEquivalent: key)
        }
        let view = menu(tr("窗口", "Window"))
        view.addItem(withTitle: tr("打开 \(App.name)", "Open \(App.name)"), action: #selector(reopen), keyEquivalent: "0").target = self
        view.addItem(withTitle: tr("重新读取鼠标", "Refresh mouse settings"), action: #selector(refresh), keyEquivalent: "r").target = self
        view.addItem(withTitle: tr("最小化", "Minimize"), action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        view.addItem(withTitle: tr("关闭窗口", "Close Window"), action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = bar
    }

    @objc private func about() { openControl("about") }
    @objc private func options() { openControl("options") }
    @objc private func reopen() { showWindow() }
    @objc private func refresh() { deliver(["type":"refresh"]) }

    func receiveState(_ json: String) {
        do {
            guard var message = try JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any] else { return }
            if let state = message["data"] as? [String: Any], let id = state["session"] as? Int {
                if session != id {
                    mouseTest?.stop()
                    session = id
                    mouse = nil
                    if let endpoint = state["endpoint"] as? [String:Any],
                       let model = endpoint["model"] as? [String: Any],
                       let vid = model["vid"] as? Int, let pid = endpoint["pid"] as? Int {
                        mouse = MouseInterface.find(vid: vid, pid: pid, location: endpoint["location"] as? Int)
                    }
                }
                message["hid"] = mouse?.summary
            }
            deliver(message)
        } catch { report(error) }
    }

    private func deliver(_ message: [String: Any]) {
        web.callAsyncJavaScript("window.receive(message)", arguments: ["message":message], in: nil, in: .page) { result in
            if case .failure(let error) = result { NSLog("界面更新失败，%@", error.localizedDescription) }
        }
    }

    private func report(_ error: Error) { deliver(["type":"error", "error":error.localizedDescription]) }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let data = message.body as? [String:Any] else { return }
        if let op = data["native"] as? String {
            handle(op, data)
        } else {
            do {
                let command = try JSONSerialization.data(withJSONObject: data)
                request(String(decoding: command, as: UTF8.self))
            } catch { report(error) }
        }
    }

    private func syncSystem(_ error: Error? = nil) {
        var message: [String: Any] = ["type":"system", "system":system.state]
        message["error"] = error?.localizedDescription
        deliver(message)
    }

    private func handle(_ op: String, _ data: [String:Any]) {
        switch op {
        case "show": showWindow()
        case "summary":
            if let title = data["title"] as? String { system.updateSummary(title) }
        case "loginSettings": system.openLoginSettings()
        case "language":
            guard let value = data["value"] as? String, let language = AppLanguage(rawValue: value) else { return }
            AppLanguage.current = language
            configureMenu()
            configureToolbar()
            system.updateLanguage()
            syncSystem()
        case "system":
            guard let key = data["key"] as? String, let enabled = data["enabled"] as? Bool else { return }
            do {
                try system.set(key, enabled: enabled)
                if key == "dock" { showWindow() }
                syncSystem()
            } catch { syncSystem(error) }
        case "drag": window.dragBackground()
        case "toolbar":
            controls.update(window: window, data: data)
        case "ready":
            ready = true
            var message: [String:Any] = ["type":"ready", "system":system.state]
            message["prefs"] = UserDefaults.standard.string(forKey: preferences)
            deliver(message)
        case "store":
            if let value = data["value"] as? String { UserDefaults.standard.set(value, forKey: preferences) }
        case "quit":
            authorizedQuit = true
            NSApp.terminate(nil)
        case "pick":
            NSColorSampler().show { [weak self] color in
                guard let color = color?.usingColorSpace(.sRGB) else { return }
                let rgb = [color.redComponent, color.greenComponent, color.blueComponent].map { Int(($0 * 255).rounded()) }
                self?.deliver(["type":"color", "rgb":rgb])
            }
        case "test":
            if let duration = data["duration"] as? Double { startTest(duration) }
        case "stop": mouseTest?.stop()
        case "hud":
            if !NSApp.isActive, let text = data["text"] as? String { showHUD(text) }
        case "export":
            if let value = data["value"] as? String { exportPresets(value) }
        case "import": importPresets()
        case "copy":
            if let value = data["value"] as? String {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(value, forType: .string)
            }
        default: break
        }
    }

    private func startTest(_ duration: Double) {
        guard let mouse,
              let device = IOHIDDeviceCreate(nil, IOHIDDeviceGetService(mouse.device)) else {
            deliver(["type":"error", "error":tr("未找到当前鼠标的输入接口", "No input interface was found for the selected mouse.")])
            return
        }
        mouseTest?.stop()
        let threshold = NSEvent.doubleClickInterval * 1000
        let test = MouseTest(device: device, duration: duration, doubleClickMs: threshold) { [weak self] sample in
            self?.deliver(sample)
            if sample["done"] as? Bool == true { self?.mouseTest = nil }
        }
        if let error = test.start() { deliver(["type":"error","error":error]); return }
        mouseTest = test
        deliver(["type":"started", "threshold":threshold, "duration":duration])
    }

    private func showHUD(_ text: String) {
        hudTimer?.invalidate()
        hud?.orderOut(nil)
        let label = NSTextField(labelWithString: text)
        label.textColor = .labelColor
        label.font = .systemFont(ofSize: 16, weight: .medium)
        label.sizeToFit()
        let frame = NSScreen.main!.visibleFrame
        let panel = NSPanel(contentRect: NSRect(x: frame.maxX-label.frame.width-68, y: frame.maxY-80,
                                                width: label.frame.width+40, height: 52),
                            styleMask: [.nonactivatingPanel, .borderless], backing: .buffered, defer: false)
        panel.level = .floating
        panel.ignoresMouseEvents = true
        panel.appearance = window.appearance
        let body = NSView(frame: NSRect(origin: .zero, size: panel.frame.size))
        label.setFrameOrigin(NSPoint(x: 20, y: (body.bounds.height - label.frame.height) / 2))
        body.addSubview(label)
        if #available(macOS 26, *) {
            let glass = NSGlassEffectView(frame: body.bounds)
            glass.cornerRadius = body.bounds.height / 2
            glass.contentView = body
            panel.isOpaque = false
            panel.backgroundColor = .clear
            panel.contentView = glass
        } else {
            panel.contentView = body
        }
        panel.orderFrontRegardless()
        hud = panel
        hudTimer = Timer.scheduledTimer(withTimeInterval: 2, repeats: false) { [weak self] _ in self?.hud?.orderOut(nil) }
    }

    private func exportPresets(_ value: String) {
        let panel = NSSavePanel()
        panel.allowedContentTypes = [.json]
        panel.nameFieldStringValue = tr("Alienware-预设.json", "Alienware-Presets.json")
        panel.beginSheetModal(for: window) { result in
            guard result == .OK, let url = panel.url else { return }
            do {
                try value.write(to: url, atomically: true, encoding: .utf8)
                self.deliver(["type":"exported"])
            } catch { self.report(error) }
        }
    }

    private func importPresets() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.json]
        panel.beginSheetModal(for: window) { result in
            guard result == .OK, let url = panel.url else { return }
            do { self.deliver(["type":"import","value":try String(contentsOf: url, encoding: .utf8)]) }
            catch { self.report(error) }
        }
    }
}
