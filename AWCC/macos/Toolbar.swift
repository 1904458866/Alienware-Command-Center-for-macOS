import AppKit

final class ControlToolbar: NSObject, NSToolbarDelegate {
    private let bar = NSToolbar(identifier: "AW610M.Controls")
    private let heading = NSTextField(labelWithString: "")
    private let back = NSToolbarItem(itemIdentifier: .init("back"))
    private lazy var views = NSToolbarItemGroup(itemIdentifier: .init("views"), titles: [tr("俯视", "Top"), tr("侧视", "Side")],
        selectionMode: .selectOne, labels: [tr("俯视图", "Top view"), tr("侧视图", "Side view")], target: self, action: #selector(selectView))
    private let perform: (String) -> Void
    private let identifiers: [NSToolbarItem.Identifier] = [
        .init("back"), .init("heading"), .flexibleSpace, .init("views"), .space,
        .init("test"), .init("info"), .init("refresh")
    ]

    init(window: NSWindow, perform: @escaping (String) -> Void) {
        self.perform = perform
        super.init()
        views.label = tr("鼠标视角", "Mouse view")
        views.autovalidates = false
        views.controlRepresentation = .expanded
        views.selectedIndex = 0
        heading.lineBreakMode = .byTruncatingTail
        bar.delegate = self
        bar.displayMode = .iconOnly
        bar.allowsUserCustomization = false
        window.toolbarStyle = .unified
        window.toolbar = bar
    }

    func toolbarDefaultItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        identifiers
    }

    func toolbarAllowedItemIdentifiers(_ toolbar: NSToolbar) -> [NSToolbarItem.Identifier] {
        identifiers
    }

    func toolbar(_ toolbar: NSToolbar, itemForItemIdentifier id: NSToolbarItem.Identifier,
                 willBeInsertedIntoToolbar flag: Bool) -> NSToolbarItem? {
        let item: NSToolbarItem
        let symbol: String
        switch id.rawValue {
        case "heading":
            item = NSToolbarItem(itemIdentifier: id)
            item.label = App.name
            let group = NSStackView(views: [heading])
            group.edgeInsets = NSEdgeInsets(top: 0, left: 9, bottom: 0, right: 9)
            item.view = group
            item.isBordered = false
            item.isNavigational = true
            return item
        case "views":
            return views
        case "back":
            item = back
            item.isNavigational = true
            item.label = tr("返回", "Back")
            symbol = "chevron.backward"
        case "test":
            item = NSToolbarItem(itemIdentifier: id)
            item.label = tr("鼠标测试", "Mouse test")
            symbol = "waveform.path.ecg"
        case "info":
            item = NSToolbarItem(itemIdentifier: id)
            item.label = tr("设备信息", "Device info")
            symbol = "info.circle"
        case "refresh":
            item = NSToolbarItem(itemIdentifier: id)
            item.label = tr("重新读取鼠标", "Refresh mouse settings")
            symbol = "arrow.clockwise"
        default: return nil
        }
        item.autovalidates = false
        item.toolTip = item.label
        item.image = NSImage(systemSymbolName: symbol, accessibilityDescription: item.label)
        item.target = self
        item.action = #selector(activate(_:))
        return item
    }

    @objc private func activate(_ item: NSToolbarItem) {
        perform(item.itemIdentifier.rawValue)
    }

    @objc private func selectView() {
        perform(views.selectedIndex == 0 ? "top" : "preview")
    }

    func update(window: NSWindow, data: [String: Any]) {
        switch data["theme"] as? String {
        case "light": window.appearance = NSAppearance(named: .aqua)
        case "dark": window.appearance = NSAppearance(named: .darkAqua)
        default: window.appearance = nil
        }
        let name = data["title"] as! String
        let label = data["label"] as! String
        let accent = NSColor(name: "AlienFX") { appearance in
            appearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
                ? .cyan : NSColor(srgbRed: 0, green: 0.37, blue: 0.38, alpha: 1)
        }
        let title = NSMutableAttributedString(string: name, attributes: [
            .font: NSFont.systemFont(ofSize: 20, weight: .light), .foregroundColor: NSColor.labelColor,
            .kern: 0.4
        ])
        title.append(NSAttributedString(string: "   │   ", attributes: [
            .font: NSFont.systemFont(ofSize: 17, weight: .ultraLight), .foregroundColor: NSColor.tertiaryLabelColor
        ]))
        title.append(NSAttributedString(string: label, attributes: [
            .font: NSFont.systemFont(ofSize: 17, weight: .regular), .foregroundColor: accent
        ]))
        heading.attributedStringValue = title
        heading.invalidateIntrinsicContentSize()
        let locked = data["locked"] as? Bool == true
        for item in bar.items where item.action != nil { item.isEnabled = !locked }
        back.isEnabled = !locked && data["back"] as? Bool == true
        views.selectedIndex = data["view"] as? String == "preview" ? 1 : 0
        let showsViews = data["showViews"] as? Bool == true
        views.isEnabled = showsViews && !locked
        if #available(macOS 15, *) {
            views.isHidden = !showsViews
        }
    }
}
