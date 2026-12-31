import AppKit
import ServiceManagement

final class SystemControls: NSObject {
    static let menuKey = "AW610M.menuBar"
    static let dockKey = "AW610M.dock"
    private static let hideDockKey = "AW610M.hideDockOnClose"
    private let defaults = UserDefaults.standard
    private let open: (String) -> Void
    private var status: NSStatusItem?
    private let details = NSMenuItem()
    private let icon: NSImage
    private var menuVisible: Bool { status != nil }
    private var dockEnabled: Bool { defaults.bool(forKey: Self.dockKey) }
    private var hideDockOnClose: Bool { defaults.bool(forKey: Self.hideDockKey) }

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

    func updateLanguage() {
        if let status { status.menu = menu }
    }

    private var menu: NSMenu {
        details.menu?.removeItem(details)
        let menu = NSMenu()
        menu.addItem(details)
        menu.addItem(.separator())
        for (label, key, image) in [
            (tr("打开 \(App.name)", "Open \(App.name)"), "show", "macwindow"),
            (tr("外设设置", "Device Settings"), "fx", "slider.horizontal.3"),
            (tr("鼠标测试", "Mouse test"), "test", "waveform.path.ecg"),
            (tr("偏好设置…", "Preferences…"), "options", "gearshape")
        ] {
            let command = menu.addItem(withTitle: label, action: #selector(selectItem(_:)), keyEquivalent: "")
            command.representedObject = key
            command.target = self
            command.image = NSImage(systemSymbolName: image, accessibilityDescription: label)
        }
        menu.addItem(.separator())
        menu.addItem(withTitle: tr("退出 \(App.name)", "Quit \(App.name)"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q").target = NSApp
        return menu
    }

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
        ["login": loginState, "menuBar": menuVisible, "dock": dockEnabled, "hideDockOnClose": hideDockOnClose,
         "language": AppLanguage.current.rawValue, "english": AppLanguage.current.usesEnglish]
    }

    func windowVisibilityChanged(_ visible: Bool) {
        guard dockEnabled && hideDockOnClose else { return }
        NSApp.setActivationPolicy(visible ? .regular : .accessory)
    }

    func set(_ option: String, enabled: Bool) throws {
        switch option {
        case "menuBar" where enabled || (dockEnabled && !hideDockOnClose):
            if enabled != menuVisible {
                setMenu(enabled)
                defaults.set(enabled, forKey: Self.menuKey)
            }
        case "dock" where enabled || menuVisible:
            if enabled != dockEnabled {
                guard NSApp.setActivationPolicy(enabled ? .regular : .accessory) else {
                    throw NSError(domain: App.name, code: 1, userInfo: [NSLocalizedDescriptionKey: tr("macOS 未允许更改程序坞图标。", "macOS did not allow the Dock icon to change.")])
                }
                defaults.set(enabled, forKey: Self.dockKey)
            }
        case "hideDockOnClose" where menuVisible && dockEnabled:
            defaults.set(enabled, forKey: Self.hideDockKey)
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
