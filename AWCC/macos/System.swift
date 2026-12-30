import AppKit
import ServiceManagement

final class SystemControls: NSObject {
    static let menuKey = "AW610M.menuBar"
    static let dockKey = "AW610M.dock"
    private let defaults = UserDefaults.standard
    private let open: (String) -> Void
    private var status: NSStatusItem?
    private let details = NSMenuItem()
    private let icon: NSImage
    private var menuVisible: Bool { status != nil }
    private var dockVisible: Bool { NSApp.activationPolicy() == .regular }

    init(icon: NSImage, open: @escaping (String) -> Void) {
        self.icon = icon
        self.open = open
        super.init()
        defaults.register(defaults: [Self.menuKey: true])
        if defaults.bool(forKey: Self.menuKey) { setMenu(true) }
    }

    private func setMenu(_ enabled: Bool) {
        if !enabled {
            if let status { NSStatusBar.system.removeStatusItem(status) }
            status = nil
            return
        }
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        status = item
        icon.size = NSSize(width: 18, height: 18)
        icon.isTemplate = true
        item.button?.image = icon
        item.button?.setAccessibilityLabel(App.name)
        item.menu = menu
        item.button?.toolTip = details.title
    }

    private lazy var menu: NSMenu = {
        let menu = NSMenu()
        menu.addItem(details)
        menu.addItem(.separator())
        for (label, key, image) in [
            ("打开 \(App.name)", "show", "macwindow"),
            ("灯光", "light", "lightbulb"),
            ("鼠标测试", "test", "waveform.path.ecg"),
            ("偏好设置…", "options", "gearshape")
        ] {
            let command = menu.addItem(withTitle: label, action: #selector(selectItem(_:)), keyEquivalent: "")
            command.representedObject = key
            command.target = self
            command.image = NSImage(systemSymbolName: image, accessibilityDescription: label)
        }
        menu.addItem(.separator())
        menu.addItem(withTitle: "退出 \(App.name)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q").target = NSApp
        return menu
    }()

    @objc private func selectItem(_ sender: NSMenuItem) {
        if let key = sender.representedObject as? String { open(key) }
    }

    func updateSummary(_ title: String) {
        details.title = title
        status?.button?.toolTip = title
    }

    private var loginState: String {
        guard #available(macOS 13, *) else { return "unsupported" }
        switch SMAppService.mainApp.status {
        case .notRegistered, .notFound: return "off"
        case .enabled: return "on"
        case .requiresApproval: return "approval"
        @unknown default: return "unknown"
        }
    }

    var state: [String: Any] {
        ["login": loginState, "menuBar": menuVisible, "dock": dockVisible]
    }

    func set(_ option: String, enabled: Bool) throws {
        switch option {
        case "menuBar" where enabled || dockVisible:
            if enabled != menuVisible {
                setMenu(enabled)
                defaults.set(enabled, forKey: Self.menuKey)
            }
        case "dock" where enabled || menuVisible:
            if enabled != dockVisible {
                guard NSApp.setActivationPolicy(enabled ? .regular : .accessory) else {
                    throw NSError(domain: "AW610M", code: 1, userInfo: [NSLocalizedDescriptionKey: "macOS 未允许更改程序坞图标。"])
                }
                defaults.set(enabled, forKey: Self.dockKey)
            }
        case "login":
            guard #available(macOS 13, *) else { return }
            let service = SMAppService.mainApp
            switch (enabled, service.status) {
            case (true, .notRegistered), (true, .notFound): try service.register()
            case (false, .enabled), (false, .requiresApproval): try service.unregister()
            default: break
            }
        default: break
        }
    }

    func openLoginSettings() {
        if #available(macOS 13, *) { SMAppService.openSystemSettingsLoginItems() }
    }
}
