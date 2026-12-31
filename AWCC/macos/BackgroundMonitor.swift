import Foundation

struct BackgroundMonitor {
    private enum Status: String {
        case bluetooth, online, reading, sleep, disconnected, error
    }

    static func update(_ message: [String: Any], previous: [String: Any]?, preferences: String?,
                       summary: (String) -> Void, hud: (String) -> Void,
                       at time: Double = Date().timeIntervalSince1970 * 1000) throws -> String? {
        let state = message["data"] as! [String: Any]
        let before = previous?["data"] as? [String: Any]
        let endpoint = state["endpoint"] as? [String: Any]
        let model = endpoint?["model"] as? [String: Any]
        let name = model?["name"] as? String ?? tr("Alienware 鼠标", "Alienware mouse")
        let status = statusLabel(state)
        let battery = state["battery"] as? [String: Any]
        let info = state["info"] as? [String: Any]
        var details = [name, status]
        if let battery {
            let charging = battery["charging"] as! Bool
            details.append("\(battery["level"] as! Int)%" + (charging ? tr(" 充电中", " · Charging") : ""))
        }
        if let info { details.append("\(activeDpi(info)) DPI") }
        summary(details.joined(separator: "  ·  "))

        var prefs: [String: Any] = [:]
        if let preferences {
            prefs = try JSONSerialization.jsonObject(with: Data(preferences.utf8)) as! [String: Any]
        }
        var stored: String?
        if let battery, prefs["track"] as? Bool ?? true {
            var history = prefs["history"] as? [[String: Any]] ?? []
            let prior = history.last
            let unchanged = prior?["model"] as? String == name &&
                prior?["level"] as? Int == battery["level"] as? Int &&
                prior?["charging"] as? Bool == battery["charging"] as? Bool &&
                prior?["critical"] as? Bool == battery["critical"] as? Bool
            if !unchanged || time - (prior!["time"] as! Double) >= 300000 {
                history.append(["model": name, "time": time, "level": battery["level"]!,
                                "charging": battery["charging"]!, "critical": battery["critical"]!])
                let cutoff = time - 30 * 86400000
                if let first = history.firstIndex(where: { ($0["time"] as! Double) >= cutoff }), first > 0 {
                    history.removeFirst(first)
                }
                prefs["history"] = history
                stored = String(decoding: try JSONSerialization.data(withJSONObject: prefs), as: UTF8.self)
            }
        }

        guard prefs["hud"] as? Bool ?? true, let before else { return stored }
        let cause = message["cause"] as! String
        if state["session"] as! Int != before["session"] as! Int || cause == "refresh" {
            if before["status"] as! String != "reading" && cause != "refresh" {
                hud(name + " · " + status)
            }
            return stored
        }
        if cause == "apply" { return stored }
        if let info, let previousInfo = before["info"] as? [String: Any],
           info["active"] as! Int != previousInfo["active"] as! Int {
            let stage = (info["active"] as! Int) + 1
            hud(tr("第 \(stage) 档", "Stage \(stage)") + " · \(activeDpi(info)) DPI")
        }
        if let battery, let previousBattery = before["battery"] as? [String: Any] {
            let level = battery["level"] as! Int
            let charging = battery["charging"] as! Bool
            if charging != previousBattery["charging"] as! Bool {
                hud((charging ? tr("开始充电", "Charging started") : tr("停止充电", "Charging stopped")) + " · \(level)%")
            } else if battery["critical"] as! Bool && !(previousBattery["critical"] as! Bool) {
                hud(tr("电量不足 · ", "Low battery · ") + "\(level)%")
            }
        }
        if cause == "calibration" {
            let labels = [tr("已完成", "Complete"), tr("校准中", "Calibrating"),
                          tr("已超时", "Timed out"), tr("校准失败", "Calibration failed")]
            let calibration = state["calibration"] as? Int
            let label = calibration.flatMap { labels.indices.contains($0) ? labels[$0] : nil }
            hud(tr("传感器校准 · ", "Sensor calibration · ") + (label ?? tr("状态未知", "Unknown status")))
        }
        return stored
    }

    private static func activeDpi(_ info: [String: Any]) -> Int {
        (info["dpi"] as! [Int])[info["active"] as! Int]
    }

    private static func statusLabel(_ state: [String: Any]) -> String {
        switch Status(rawValue: state["status"] as! String)! {
        case .bluetooth: return tr("蓝牙 · 仅输入测试", "Bluetooth · Input tests only")
        case .online:
            let endpoint = state["endpoint"] as! [String: Any]
            let model = endpoint["model"] as! [String: Any]
            let wireless = (endpoint["pid"] as! Int) == model["receiver"] as? Int
            return wireless ? tr("2.4 GHz 无线", "2.4 GHz wireless") : tr("USB 有线", "Wired USB")
        case .reading: return tr("正在读取鼠标…", "Reading mouse settings…")
        case .sleep: return tr("接收器已连接 · 鼠标休眠或离线", "Receiver connected · Mouse asleep or offline")
        case .disconnected: return tr("未检测到设备", "No device detected")
        case .error: return tr("设备通信失败", "Unable to communicate with the mouse")
        }
    }
}
