import Foundation

enum AppLanguage: String {
    case system
    case simplifiedChinese = "zh-Hans"
    case english = "en"

    static var current = UserDefaults.standard.string(forKey: "language").flatMap(AppLanguage.init) ?? .system {
        didSet { UserDefaults.standard.set(current.rawValue, forKey: "language") }
    }

    var usesEnglish: Bool {
        switch self {
        case .system: return Locale.preferredLanguages.first?.hasPrefix("zh") != true
        case .simplifiedChinese: return false
        case .english: return true
        }
    }
}

func tr(_ chinese: String, _ english: String) -> String {
    AppLanguage.current.usesEnglish ? english : chinese
}
