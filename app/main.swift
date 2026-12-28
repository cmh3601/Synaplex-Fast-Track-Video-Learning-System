// 知萃.app：啟動本機的知萃程式，並在自己的視窗裡顯示；結束 App 時一起關閉。
import AppKit

let port = ProcessInfo.processInfo.environment["SYNAPLEX_PORT"].flatMap(UInt16.init) ?? 4711 // 和 server/config.mjs 相同
let site = URL(string: "http://localhost:\(port)")!

@MainActor final class App: NSObject, NSApplicationDelegate {
    private let view = WebWindow(site: site)
    private var server: Process?
    private var quitting = false
    /// 下載版的程式、Node.js 和 ffmpeg 都在 App 裡；從原始碼製作的 App 沒有這個資料夾，改用專案資料夾。
    private let bundled = Bundle.main.resourceURL.map { $0.appendingPathComponent("program") }.flatMap { FileManager.default.fileExists(atPath: $0.path + "/server/index.mjs") ? $0 : nil }
    private let log = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Logs/知萃.log")

    // MARK: 生命週期
    func applicationDidFinishLaunching(_ note: Notification) {
        UserDefaults.standard.register(defaults: ["NSFullScreenMenuItemEverywhere": false]) // 選單裡已經有全螢幕，不讓系統再加一個
        buildMenu()
        view.onLost = { [weak self] in self?.lost() }
        view.onLanguage = { [weak self] language in if language != Language.current { Language.set(language); self?.buildMenu() } }
        view.show()
        Task { await start() }
    }
    func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool {
        view.show()
        return false
    }
    func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply {
        if quitting { return .terminateNow }
        Task { @MainActor in
            var warning: (String, String)?
            if await view.isSending() { warning = (L("還有檔案正在傳入"), L("現在結束的話，還沒傳完的檔案要重新放入。")) }
            else if server?.isRunning == true, await isWorking() { warning = (L("還有影片正在處理"), L("現在結束的話會先停下來，下次可以從中斷處繼續。")) }
            if let warning, ask(warning.0, warning.1, [L("繼續處理"), L("結束")]) == 0 { NSApp.reply(toApplicationShouldTerminate: false); return }
            quitting = true
            if let server, server.isRunning {
                server.terminate()
                for _ in 0..<50 where server.isRunning { try? await Task.sleep(nanoseconds: 100_000_000) }
                if server.isRunning { kill(server.processIdentifier, SIGKILL) }
            }
            NSApp.reply(toApplicationShouldTerminate: true)
        }
        return .terminateLater
    }

    // MARK: 啟動
    @MainActor private func start() async {
        // 直接在下載的磁碟映像檔裡打開，或 macOS 暫時換了位置執行時，都是唯讀的，之後無法更新，AI 助理也會找不到程式
        if let bundled, (try? bundled.resourceValues(forKeys: [.volumeIsReadOnlyKey]))?.volumeIsReadOnly == true {
            fail(L("請先把知萃移到「應用程式」"), L("把知萃拖進「應用程式」資料夾，再從那裡打開。")); return
        }
        if await isRunning() { view.open(); return } // 已經由別的方式啟動
        guard let folder = bundled ?? projectFolder() else { quitting = true; NSApp.terminate(nil); return }
        guard let node = bundled.map({ $0.path + "/runtime/node" }) ?? findNode() else {
            fail(L("找不到 Node.js"), L("請先安裝 Node.js 24 以上的版本，再重新打開知萃。")); return
        }
        let process = Process()
        process.executableURL = URL(fileURLWithPath: node)
        process.arguments = ["server/index.mjs"]
        process.currentDirectoryURL = folder
        // 從 Finder 啟動時沒有終端機的路徑設定，要自己補上，才找得到 ffmpeg
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = URL(fileURLWithPath: node).deletingLastPathComponent().path + ":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        if let bundled { env["SYNAPLEX_BIN_DIR"] = bundled.path + "/runtime" }
        env["SYNAPLEX_APP"] = Bundle.main.bundlePath // 更新時才知道要重做哪一個 App
        process.environment = env
        FileManager.default.createFile(atPath: log.path, contents: nil, attributes: [.posixPermissions: 0o600])
        if let out = try? FileHandle(forWritingTo: log) { process.standardOutput = out; process.standardError = out }
        process.terminationHandler = { [weak self] _ in Task { @MainActor in self?.serverStopped() } }
        do { try process.run() } catch { fail(L("知萃無法啟動"), error.localizedDescription); return }
        server = process
        // 第一次使用會等使用者允許存取「文件」，所以等久一點
        for _ in 0..<480 {
            if !process.isRunning { return }
            if await isRunning() { view.open(); return }
            try? await Task.sleep(nanoseconds: 250_000_000)
        }
        fail(L("知萃沒有回應"), tail())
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
        fail(L("知萃停止執行了"), tail())
    }

    /// 依序看：啟動參數或使用者選過的位置、製作時記下的位置；都找不到就請使用者選。
    @MainActor private func projectFolder() -> URL? {
        func valid(_ path: String?) -> URL? {
            guard let path, FileManager.default.fileExists(atPath: path + "/server/index.mjs") else { return nil }
            return URL(fileURLWithPath: path, isDirectory: true)
        }
        if let found = valid(UserDefaults.standard.string(forKey: "ProjectPath")) ?? valid(Bundle.main.object(forInfoDictionaryKey: "SynaplexProject") as? String) { return found }
        while ask(L("找不到知萃的資料夾"), L("資料夾可能移動過。請選擇現在的「知萃」資料夾，裡面要有 server 和 data。"), [L("選擇資料夾"), L("結束")]) == 0 {
            let panel = NSOpenPanel()
            panel.canChooseDirectories = true; panel.canChooseFiles = false; panel.prompt = L("使用這個資料夾")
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
        return last.isEmpty ? L("請再打開一次。若仍無法啟動，紀錄檔在「資源庫/Logs/知萃.log」。") : last
    }
    @MainActor @discardableResult private func ask(_ title: String, _ text: String, _ buttons: [String]) -> Int {
        NSApp.activate(ignoringOtherApps: true)
        let alert = NSAlert(); alert.messageText = title; alert.informativeText = text
        buttons.forEach { alert.addButton(withTitle: $0) }
        return alert.runModal().rawValue - NSApplication.ModalResponse.alertFirstButtonReturn.rawValue
    }
    @MainActor private func fail(_ title: String, _ text: String) { quitting = true; ask(title, text, [L("好")]); server?.terminate(); NSApp.terminate(nil) }

    @MainActor private func lost() { if !quitting { fail(L("知萃沒有回應"), L("程式可能已經停止，請重新打開知萃。")) } }

    // MARK: 選單
    @objc private func pickLanguage(_ item: NSMenuItem) { if let language = (item.representedObject as? String).flatMap(Language.init) { view.show(); view.change(to: language) } }
    @objc private func showWindow() { view.show() }
    @objc private func reload() {
        Task {
            if await view.isSending(), ask(L("還有檔案正在傳入"), L("重新載入的話，還沒傳完的檔案要重新放入。"), [L("繼續傳入"), L("重新載入")]) == 0 { return }
            view.web.reload()
        }
    }
    @objc private func showFolder() {
        // 下載版的程式在 App 裡，使用者要找的是影片庫
        let library = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first?.appendingPathComponent("Synaplex/data")
        if let folder = bundled == nil ? server?.currentDirectoryURL : library { NSWorkspace.shared.activateFileViewerSelecting([folder]) }
    }
    private func buildMenu() {
        let bar = NSMenu()
        /// target 是 nil 時，由目前的視窗或輸入框回應，例如拷貝和貼上。
        func item(_ title: String, _ action: Selector, _ key: String = "", _ target: AnyObject? = nil, _ flags: NSEvent.ModifierFlags = .command) -> NSMenuItem {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: key); item.target = target; item.keyEquivalentModifierMask = flags; return item
        }
        func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let menu = NSMenu(title: title); items.forEach(menu.addItem); let root = NSMenuItem(); root.submenu = menu; bar.addItem(root); return menu
        }
        let line = NSMenuItem.separator
        let bigger = item(L("放大"), #selector(WebWindow.zoomIn), "=", view); bigger.isHidden = true; bigger.allowsKeyEquivalentWhenHidden = true // 不按 Shift 也能放大
        _ = menu(L("知萃"), [
            item(L("關於知萃"), #selector(NSApplication.orderFrontStandardAboutPanel(_:))), item(L("在 Finder 顯示資料夾"), #selector(showFolder), "", self), line(),
            item(L("隱藏知萃"), #selector(NSApplication.hide(_:)), "h"), item(L("隱藏其他"), #selector(NSApplication.hideOtherApplications(_:)), "h", nil, [.command, .option]), line(),
            item(L("結束知萃"), #selector(NSApplication.terminate(_:)), "q")])
        _ = menu(L("檔案"), [
            item(L("在瀏覽器開啟這一頁"), #selector(WebWindow.openInBrowser), "", view), item(L("列印或存成 PDF⋯"), #selector(WebWindow.printPage), "p", view), line(),
            item(L("關閉視窗"), #selector(NSWindow.performClose(_:)), "w")])
        _ = menu(L("編輯"), [
            item(L("還原"), Selector(("undo:")), "z"), item(L("重做"), Selector(("redo:")), "z", nil, [.command, .shift]), line(),
            item(L("剪下"), #selector(NSText.cut(_:)), "x"), item(L("拷貝"), #selector(NSText.copy(_:)), "c"), item(L("貼上"), #selector(NSText.paste(_:)), "v"), item(L("全選"), #selector(NSText.selectAll(_:)), "a")])
        _ = menu(L("顯示方式"), [
            item(L("上一頁"), #selector(WebWindow.goBack), "[", view), item(L("下一頁"), #selector(WebWindow.goForward), "]", view), item(L("重新載入"), #selector(reload), "r", self), line(),
            item(L("放大"), #selector(WebWindow.zoomIn), "+", view), bigger, item(L("縮小"), #selector(WebWindow.zoomOut), "-", view), item(L("實際大小"), #selector(WebWindow.zoomReset), "0", view), line(),
            item(L("進入全螢幕"), #selector(NSWindow.toggleFullScreen(_:)), "f", nil, [.command, .control])])
        // 兩種文字並列，看不懂目前介面的人也找得到
        _ = menu("語言 Language", Language.allCases.map { language in
            let choice = item(language.name, #selector(pickLanguage), "", self); choice.representedObject = language.rawValue; choice.state = language == Language.current ? .on : .off; return choice
        })
        NSApp.windowsMenu = menu(L("視窗"), [item(L("縮到最小"), #selector(NSWindow.performMiniaturize(_:)), "m"), item(L("顯示知萃"), #selector(showWindow), "1", self)])
        NSApp.mainMenu = bar
    }
}

let app = NSApplication.shared
let delegate = MainActor.assumeIsolated { App() }
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
