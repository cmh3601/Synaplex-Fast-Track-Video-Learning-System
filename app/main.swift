// 知萃.app：啟動本機的知萃程式，準備好後打開瀏覽器；結束 App 時一起關閉。
import AppKit

let site = URL(string: "http://localhost:4711")!

final class App: NSObject, NSApplicationDelegate {
    private var server: Process?
    private var ready = false
    private var quitting = false
    private let log = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Logs/知萃.log")

    // MARK: 生命週期
    func applicationDidFinishLaunching(_ note: Notification) {
        buildMenu()
        Task { await start() }
    }
    func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool {
        if ready { NSWorkspace.shared.open(site) }
        return false
    }
    func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply {
        guard let server, server.isRunning, !quitting else { return .terminateNow }
        Task { @MainActor in
            if await isWorking() {
                let choice = ask("還有影片正在處理", "現在結束的話會先停下來，下次可以從中斷處繼續。", ["繼續處理", "結束"])
                if choice == 0 { NSApp.reply(toApplicationShouldTerminate: false); return }
            }
            quitting = true
            server.terminate()
            for _ in 0..<50 where server.isRunning { try? await Task.sleep(nanoseconds: 100_000_000) }
            if server.isRunning { kill(server.processIdentifier, SIGKILL) }
            NSApp.reply(toApplicationShouldTerminate: true)
        }
        return .terminateLater
    }

    // MARK: 啟動
    @MainActor private func start() async {
        if await isRunning() { ready = true; NSWorkspace.shared.open(site); return } // 已經由別的方式啟動
        guard let folder = projectFolder() else { quitting = true; NSApp.terminate(nil); return }
        guard let node = findNode() else {
            fail("找不到 Node.js", "請先安裝 Node.js 24 以上的版本，再重新打開知萃。"); return
        }
        let process = Process()
        process.executableURL = URL(fileURLWithPath: node)
        process.arguments = ["server/index.mjs"]
        process.currentDirectoryURL = folder
        // 從 Finder 啟動時沒有終端機的路徑設定，要自己補上，才找得到 ffmpeg
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = URL(fileURLWithPath: node).deletingLastPathComponent().path + ":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        process.environment = env
        FileManager.default.createFile(atPath: log.path, contents: nil, attributes: [.posixPermissions: 0o600])
        if let out = try? FileHandle(forWritingTo: log) { process.standardOutput = out; process.standardError = out }
        process.terminationHandler = { [weak self] _ in Task { @MainActor in self?.serverStopped() } }
        do { try process.run() } catch { fail("知萃無法啟動", error.localizedDescription); return }
        server = process
        // 第一次使用會等使用者允許存取「文件」，所以等久一點
        for _ in 0..<480 {
            if !process.isRunning { return }
            if await isRunning() { ready = true; NSWorkspace.shared.open(site); return }
            try? await Task.sleep(nanoseconds: 250_000_000)
        }
        fail("知萃沒有回應", tail())
    }
    /// 先找常見位置，再問登入環境；用 nvm、fnm、volta 等工具安裝的 Node.js 只有登入環境才知道在哪。
    private func findNode() -> String? {
        if let found = ["/opt/homebrew/bin/node", "/usr/local/bin/node"].first(where: FileManager.default.isExecutableFile) { return found }
        let shell = Process(); let pipe = Pipe()
        shell.executableURL = URL(fileURLWithPath: "/bin/zsh"); shell.arguments = ["-lic", "command -v node"]
        shell.standardOutput = pipe; shell.standardError = FileHandle.nullDevice; shell.standardInput = FileHandle.nullDevice
        guard (try? shell.run()) != nil else { return nil }
        let text = String(decoding: pipe.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self); shell.waitUntilExit()
        return text.split(separator: "\n").map(String.init).last { $0.hasPrefix("/") && FileManager.default.isExecutableFile(atPath: $0) }
    }
    @MainActor private func serverStopped() {
        guard !quitting else { return }
        fail("知萃停止執行了", tail())
    }

    /// 依序看：啟動參數或使用者選過的位置、製作時記下的位置；都找不到就請使用者選。
    @MainActor private func projectFolder() -> URL? {
        func valid(_ path: String?) -> URL? {
            guard let path, FileManager.default.fileExists(atPath: path + "/server/index.mjs") else { return nil }
            return URL(fileURLWithPath: path, isDirectory: true)
        }
        if let found = valid(UserDefaults.standard.string(forKey: "ProjectPath")) ?? valid(Bundle.main.object(forInfoDictionaryKey: "SynaplexProject") as? String) { return found }
        while ask("找不到知萃的資料夾", "資料夾可能移動過。請選擇現在的「知萃」資料夾，裡面要有 server 和 data。", ["選擇資料夾", "結束"]) == 0 {
            let panel = NSOpenPanel()
            panel.canChooseDirectories = true; panel.canChooseFiles = false; panel.prompt = "使用這個資料夾"
            guard panel.runModal() == .OK, let url = panel.url else { continue }
            if let found = valid(url.path) { UserDefaults.standard.set(url.path, forKey: "ProjectPath"); return found }
        }
        return nil
    }

    // MARK: 與程式溝通
    private func fetch(_ path: String) async -> Any? {
        var request = URLRequest(url: site.appendingPathComponent(path)); request.timeoutInterval = 2; request.cachePolicy = .reloadIgnoringLocalCacheData
        guard let (data, _) = try? await URLSession.shared.data(for: request) else { return nil }
        return try? JSONSerialization.jsonObject(with: data)
    }
    private func isRunning() async -> Bool { (await fetch("api/state") as? [String: Any])?["mcp"] != nil }
    private func isWorking() async -> Bool {
        let videos = await fetch("api/videos") as? [[String: Any]] ?? []
        return videos.contains { ["queued", "running"].contains($0["status"] as? String ?? "") }
    }

    // MARK: 訊息與選單
    private func tail() -> String {
        let text = (try? String(contentsOf: log, encoding: .utf8)) ?? ""
        let last = text.split(separator: "\n").suffix(4).joined(separator: "\n")
        return last.isEmpty ? "請再打開一次。若仍無法啟動，紀錄檔在「資源庫/Logs/知萃.log」。" : last
    }
    @MainActor @discardableResult private func ask(_ title: String, _ text: String, _ buttons: [String]) -> Int {
        NSApp.activate(ignoringOtherApps: true)
        let alert = NSAlert(); alert.messageText = title; alert.informativeText = text
        buttons.forEach { alert.addButton(withTitle: $0) }
        return alert.runModal().rawValue - NSApplication.ModalResponse.alertFirstButtonReturn.rawValue
    }
    @MainActor private func fail(_ title: String, _ text: String) { quitting = true; ask(title, text, ["好"]); server?.terminate(); NSApp.terminate(nil) }

    @objc private func openSite() { if ready { NSWorkspace.shared.open(site) } }
    @objc private func showFolder() { if let folder = server?.currentDirectoryURL { NSWorkspace.shared.activateFileViewerSelecting([folder]) } }
    private func buildMenu() {
        let menu = NSMenu()
        for (title, action, key) in [("打開知萃", #selector(openSite), "o"), ("在 Finder 顯示資料夾", #selector(showFolder), "")] {
            let item = menu.addItem(withTitle: title, action: action, keyEquivalent: key); item.target = self
        }
        menu.addItem(.separator())
        menu.addItem(withTitle: "結束知萃", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let bar = NSMenu(); let root = NSMenuItem(); root.submenu = menu; bar.addItem(root); NSApp.mainMenu = bar
    }
}

let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
