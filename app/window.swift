// 知萃的視窗：用系統內建的網頁元件顯示畫面，並補上瀏覽器原本會處理的事（選檔案、存檔、列印、開外部網頁）。
import AppKit
import WebKit

@MainActor class WebWindow: NSObject, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler {
    let window: NSWindow
    let web: WKWebView
    /// 載入失敗時通知 App，例如程式已經停止。
    var onLost: (() -> Void)?
    /// 網頁載入後告知目前的語言。
    var onLanguage: ((Language) -> Void)?
    private let site: URL
    private let waiting = NSStackView()
    private var watching: [NSKeyValueObservation] = []
    private var saves: [ObjectIdentifier: (temp: URL, final: URL)] = [:]

    init(site: URL) {
        self.site = site
        let setup = WKWebViewConfiguration()
        setup.preferences.isElementFullscreenEnabled = true
        setup.mediaTypesRequiringUserActionForPlayback = []
        setup.applicationNameForUserAgent = "Version/18.0 Safari/605.1.15" // 沒有這段時，YouTube 會當成不支援的瀏覽器
        // 網頁元件不理會 window.print()，改成通知 App 來列印
        setup.userContentController.addUserScript(WKUserScript(source: "window.print = () => webkit.messageHandlers.print.postMessage(null);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1360, height: 860), configuration: setup)
        window = NSWindow(contentRect: web.frame, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        super.init()
        setup.userContentController.add(self, name: "print"); setup.userContentController.add(self, name: "language")
        web.navigationDelegate = self; web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        let zoom = UserDefaults.standard.double(forKey: "Zoom"); if zoom > 0 { web.pageZoom = zoom }

        window.title = L("知萃"); window.titleVisibility = .hidden; window.titlebarAppearsTransparent = true
        window.backgroundColor = NSColor(srgbRed: 0.17, green: 0.04, blue: 0.08, alpha: 1)
        window.isReleasedWhenClosed = false; window.tabbingMode = .disallowed
        window.minSize = NSSize(width: 640, height: 520); window.collectionBehavior = [.fullScreenPrimary]
        window.delegate = self
        buildContent()
        window.center(); window.setFrameAutosaveName("main")
        // 標題列跟著網頁的深色或淺色主題
        watching = [
            web.observe(\.underPageBackgroundColor) { [weak self] _, _ in MainActor.assumeIsolated { self?.matchColor() } },
            web.observe(\.title) { [weak self] web, _ in MainActor.assumeIsolated { if let title = web.title, !title.isEmpty { self?.window.title = title } } },
        ]
    }
    private func buildContent() {
        let content = NSView(frame: web.frame); web.autoresizingMask = [.width, .height]; web.isHidden = true
        let spinner = NSProgressIndicator(); spinner.style = .spinning; spinner.appearance = NSAppearance(named: .darkAqua); spinner.startAnimation(nil)
        let label = NSTextField(labelWithString: L("正在啟動知萃⋯")); label.textColor = .white; label.font = .systemFont(ofSize: 15)
        waiting.orientation = .vertical; waiting.spacing = 12; waiting.addArrangedSubview(spinner); waiting.addArrangedSubview(label)
        waiting.translatesAutoresizingMaskIntoConstraints = false
        content.addSubview(web); content.addSubview(waiting); window.contentView = content
        NSLayoutConstraint.activate([waiting.centerXAnchor.constraint(equalTo: content.centerXAnchor), waiting.centerYAnchor.constraint(equalTo: content.centerYAnchor)])
    }
    private func matchColor() { if !web.isHidden, let color = web.underPageBackgroundColor { window.backgroundColor = color } }

    // MARK: 給選單和 App 使用
    func show() { window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
    func open() { web.load(URLRequest(url: site)) }
    @objc func goBack() { web.goBack() }
    @objc func goForward() { web.goForward() }
    @objc func zoomIn() { zoom(to: web.pageZoom + 0.1) }
    @objc func zoomOut() { zoom(to: web.pageZoom - 0.1) }
    @objc func zoomReset() { zoom(to: 1) }
    private func zoom(to value: CGFloat) { web.pageZoom = min(2, max(0.5, (value * 10).rounded() / 10)); UserDefaults.standard.set(Double(web.pageZoom), forKey: "Zoom") }
    /// 由網頁來換，設定才會存進影片庫，還在傳檔時也會先詢問。
    func change(to language: Language) { web.evaluateJavaScript("window.dispatchEvent(new CustomEvent('set-language', { detail: '\(language.rawValue)' }))") }
    @objc func openInBrowser() { NSWorkspace.shared.open(web.url.flatMap { isSite($0) ? $0 : nil } ?? site) }
    @objc func printPage() {
        guard window.attachedSheet == nil else { return }
        printOperation().runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
    }
    func printOperation() -> NSPrintOperation {
        let info = NSPrintInfo.shared.copy() as! NSPrintInfo
        info.topMargin = 48; info.bottomMargin = 48; info.leftMargin = 48; info.rightMargin = 48
        info.isHorizontallyCentered = false; info.isVerticallyCentered = false
        let job = web.printOperation(with: info)
        job.view?.frame = web.bounds // 沒有大小時會印出空白頁
        job.jobTitle = window.title
        return job
    }
    /// 還有檔案正在傳入時，網頁會攔下離開的動作；借用同一個判斷。網頁沒有回應時不能卡住結束。
    func isSending() async -> Bool {
        guard web.url != nil else { return false }
        return await withCheckedContinuation { reply in
            var answered = false
            func finish(_ value: Bool) { if !answered { answered = true; reply.resume(returning: value) } }
            web.evaluateJavaScript("!window.dispatchEvent(new Event('beforeunload', { cancelable: true }))") { value, _ in finish(value as? Bool ?? false) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { finish(false) }
        }
    }
    func windowWillClose(_ note: Notification) { web.pauseAllMediaPlayback() } // 視窗關掉後不該還有聲音

    // MARK: 網址：知萃的頁面留在視窗裡，其他網站交給瀏覽器
    private func isSite(_ url: URL) -> Bool { url.scheme == site.scheme && url.host == site.host && url.port == site.port }
    func openOutside(_ url: URL) { if ["http", "https"].contains(url.scheme) { NSWorkspace.shared.open(url) } }

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if action.shouldPerformDownload { return isSite(url) ? .download : .cancel }
        guard let frame = action.targetFrame, frame.isMainFrame else { return .allow } // 內嵌的播放器，或接下來會問 createWebView 的新視窗
        if isSite(url) { return .allow }
        openOutside(url); return .cancel
    }
    func webView(_ view: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        guard response.isForMainFrame, let http = response.response as? HTTPURLResponse else { return .allow }
        let attached = http.value(forHTTPHeaderField: "content-disposition")?.hasPrefix("attachment") ?? false
        return attached || !response.canShowMIMEType ? .download : .allow
    }
    func webView(_ view: WKWebView, createWebViewWith setup: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { if isSite(url) { web.load(action.request) } else { openOutside(url) } }
        return nil
    }
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        waiting.isHidden = true; web.isHidden = false; matchColor(); window.makeFirstResponder(web)
    }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let error = error as NSError
        if error.code == NSURLErrorCancelled || error.domain == "WebKitErrorDomain" { return } // 改成下載或換頁，不是失敗
        onLost?()
    }
    func webViewWebContentProcessDidTerminate(_ view: WKWebView) { web.reload() }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host == site.host else { return }
        if message.name == "print" { printPage() } else if let language = (message.body as? String).flatMap(Language.init) { onLanguage?(language) }
    }

    // MARK: 選檔案與存檔
    func webView(_ view: WKWebView, runOpenPanelWith options: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo) async -> [URL]? { await chooseFiles(multiple: options.allowsMultipleSelection) }
    func chooseFiles(multiple: Bool) async -> [URL]? {
        let panel = NSOpenPanel(); panel.allowsMultipleSelection = multiple; panel.canChooseDirectories = false
        return await panel.beginSheetModal(for: window) == .OK ? panel.urls : nil
    }
    func chooseDestination(_ name: String) async -> URL? {
        let panel = NSSavePanel(); panel.nameFieldStringValue = name; panel.canCreateDirectories = true; panel.isExtensionHidden = false
        return await panel.beginSheetModal(for: window) == .OK ? panel.url : nil
    }
    func webView(_ view: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ view: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
    /// 先寫到暫存位置，完成後才換掉使用者選的檔案，中途失敗不會弄丟舊檔。
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        guard let final = await chooseDestination(suggestedFilename) else { return nil }
        guard let folder = try? FileManager.default.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: final, create: true) else { warn(L("無法存檔"), L("請換一個位置再試一次。")); return nil }
        let temp = folder.appendingPathComponent(final.lastPathComponent)
        saves[ObjectIdentifier(download)] = (temp, final)
        return temp
    }
    func downloadDidFinish(_ download: WKDownload) {
        guard let save = saves.removeValue(forKey: ObjectIdentifier(download)) else { return }
        do { _ = try FileManager.default.replaceItemAt(save.final, withItemAt: save.temp) } catch { warn(L("無法存檔"), error.localizedDescription) }
        try? FileManager.default.removeItem(at: save.temp.deletingLastPathComponent())
    }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        guard let save = saves.removeValue(forKey: ObjectIdentifier(download)) else { return } // 使用者按了取消
        try? FileManager.default.removeItem(at: save.temp.deletingLastPathComponent())
        warn(L("無法存檔"), error.localizedDescription)
    }
    private func warn(_ title: String, _ text: String) {
        let alert = NSAlert(); alert.messageText = title; alert.informativeText = text; alert.addButton(withTitle: L("好")); alert.beginSheetModal(for: window)
    }
}
