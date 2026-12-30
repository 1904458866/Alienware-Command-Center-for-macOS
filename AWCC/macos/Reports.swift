import Foundation
import IOKit.hid

struct MouseInterface {
    let device: IOHIDDevice

    static func find(pid: Int, location: Int) -> MouseInterface? {
        let manager = IOHIDManagerCreate(nil, 0)
        let match = [
            kIOHIDVendorIDKey: 0x0461, kIOHIDProductIDKey: pid,
            kIOHIDPrimaryUsagePageKey: 1, kIOHIDPrimaryUsageKey: 2,
            kIOHIDLocationIDKey: location
        ]
        IOHIDManagerSetDeviceMatching(manager, match as CFDictionary)
        guard let devices = IOHIDManagerCopyDevices(manager) as? Set<IOHIDDevice>,
              devices.count == 1, let device = devices.first else { return nil }
        return MouseInterface(device: device)
    }

    func number(_ key: String) -> Int? {
        (IOHIDDeviceGetProperty(device, key as CFString) as? NSNumber)?.intValue
    }

    var summary: [String: Int] {
        var result = [String: Int]()
        result["interval"] = number(kIOHIDReportIntervalKey)
        result["size"] = number(kIOHIDMaxInputReportSizeKey)
        return result
    }
}

struct Intervals {
    private var previous: Double?
    private var durations: [Double] = []
    private var total = 0.0
    private var batch = 0.0
    private var batchCount = 0
    private(set) var count = 0

    mutating func add(_ ms: Double) {
        count += 1
        defer { previous = ms }
        guard let prior = previous else { return }
        let delta = ms - prior
        guard delta > 0, delta <= 50 else { return }
        durations.append(delta)
        total += delta
        batch += delta
        batchCount += 1
    }

    mutating func sample(final: Bool) -> [String: Any] {
        var result: [String: Any] = ["count": count]
        if batchCount > 0 {
            result["current"] = 1000.0 * Double(batchCount) / batch
            batchCount = 0
            batch = 0
        }
        if !durations.isEmpty {
            result["mean"] = 1000.0 * Double(durations.count) / total
            if final {
                let ordered = durations.sorted()
                let mid = ordered.count / 2
                result["median"] = (ordered[(ordered.count - 1) / 2] + ordered[mid]) / 2
                result["p95"] = ordered[Int(ceil(Double(ordered.count) * 0.95)) - 1]
            }
        }
        return result
    }
}

struct MouseMetrics {
    private var intervals = Intervals()
    private var held = 0
    private var pressed = 0
    private var clicks = Array(repeating: 0, count: 5)
    private var down = Array<Double?>(repeating: nil, count: 5)
    private var gaps = Array<Double?>(repeating: nil, count: 5)
    private var holds = Array<Double?>(repeating: nil, count: 5)
    private var quick = Array(repeating: 0, count: 5)
    private let doubleClickMs: Double
    private var up = 0
    private var scrollDown = 0
    private var wheel = 0
    private var turns = 0
    private var x = 0, y = 0
    private var distance = 0.0
    private var trace: [[Int]] = []
    private var lastPoint = -Double.infinity

    init(doubleClickMs: Double) {
        self.doubleClickMs = doubleClickMs
    }

    mutating func add(_ data: UnsafePointer<UInt8>, at ms: Double) {
        let buttons = Int(data[0] & 0x1f)
        if buttons != held {
            pressed |= buttons & ~held
            for i in clicks.indices where (buttons ^ held) & (1 << i) != 0 {
                if buttons & (1 << i) != 0 {
                    clicks[i] += 1
                    if let last = down[i] {
                        let interval = ms - last
                        gaps[i] = interval
                        if interval <= doubleClickMs { quick[i] += 1 }
                    }
                    down[i] = ms
                } else if let last = down[i] {
                    holds[i] = ms - last
                }
            }
            held = buttons
        }

        let scroll = Int(Int8(bitPattern: data[5]))
        if scroll != 0 {
            if wheel * scroll < 0 { turns += 1 }
            wheel = scroll
            up += max(scroll, 0)
            scrollDown += max(-scroll, 0)
        }

        let dx = Int(Int16(bitPattern: UInt16(data[1]) | UInt16(data[2]) << 8))
        let dy = Int(Int16(bitPattern: UInt16(data[3]) | UInt16(data[4]) << 8))
        guard dx != 0 || dy != 0 else { return }
        intervals.add(ms)
        x += dx
        y += dy
        distance += hypot(Double(dx), Double(dy))
        if ms - lastPoint >= 8 {
            trace.append([x, y])
            lastPoint = ms
        }
    }

    mutating func sample(final: Bool) -> [String: Any] {
        var result = intervals.sample(final: final)
        result["held"] = held
        result["pressed"] = pressed
        result["clicks"] = clicks
        result["gaps"] = gaps
        result["holds"] = holds
        result["quick"] = quick
        result["up"] = up
        result["down"] = scrollDown
        result["wheel"] = wheel
        result["turns"] = turns
        result["x"] = x
        result["y"] = y
        result["distance"] = distance
        result["trace"] = trace
        pressed = 0
        trace.removeAll(keepingCapacity: true)
        return result
    }
}

final class MouseTest {
    private let device: IOHIDDevice
    private let report = UnsafeMutablePointer<UInt8>.allocate(capacity: 11)
    private var metrics: MouseMetrics
    private var timer: Timer?
    private var startTime = 0.0
    private let duration: Double
    private let toMs: Double
    private let update: ([String: Any]) -> Void

    init(device: IOHIDDevice, duration: Double, doubleClickMs: Double, update: @escaping ([String: Any]) -> Void) {
        self.device = device
        self.duration = duration
        self.update = update
        metrics = MouseMetrics(doubleClickMs: doubleClickMs)
        var scale = mach_timebase_info_data_t()
        mach_timebase_info(&scale)
        toMs = Double(scale.numer) / Double(scale.denom) / 1_000_000
    }

    deinit { report.deallocate() }

    func start() -> String? {
        let result = IOHIDDeviceOpen(device, 0)
        guard result == kIOReturnSuccess else {
            return "无法读取鼠标输入，请检查「系统设置 → 隐私与安全性 → 输入监控」及鼠标连接（\(String(format: "%08X", result))）。"
        }
        IOHIDDeviceSetDispatchQueue(device, .main)
        IOHIDDeviceSetCancelHandler(device) { [self] in
            IOHIDDeviceClose(device, 0)
        }
        IOHIDDeviceRegisterInputReportWithTimeStampCallback(device, report, 11, {
            context, result, _, _, reportID, data, length, time in
            guard let context, result == kIOReturnSuccess, reportID == 0, length == 11 else { return }
            let test = Unmanaged<MouseTest>.fromOpaque(context).takeUnretainedValue()
            guard test.timer != nil else { return }
            test.metrics.add(data, at: Double(time) * test.toMs)
        }, Unmanaged.passUnretained(self).toOpaque())
        startTime = ProcessInfo.processInfo.systemUptime
        let tick = Timer(timeInterval: 0.08, repeats: true) { [weak self] _ in
            guard let self else { return }
            if self.elapsed >= self.duration { self.stop() }
            else { self.publish(final: false) }
        }
        timer = tick
        IOHIDDeviceActivate(device)
        RunLoop.main.add(tick, forMode: .common)
        return nil
    }

    private var elapsed: Double { ProcessInfo.processInfo.systemUptime - startTime }

    private func publish(final: Bool) {
        var sample = metrics.sample(final: final)
        sample["type"] = "sample"
        sample["elapsed"] = min(duration, elapsed)
        sample["done"] = final
        update(sample)
    }

    func stop() {
        guard let timer else { return }
        timer.invalidate()
        self.timer = nil
        IOHIDDeviceCancel(device)
        publish(final: true)
    }
}
