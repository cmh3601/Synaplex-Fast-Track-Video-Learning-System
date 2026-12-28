// App 的選單和對話框文字。網頁的文字在 public/lang/en.js；語言由網頁決定，App 記住後下次一啟動就能用。
import Foundation

enum Language: String, CaseIterable {
    case zh, en
    var name: String { self == .zh ? "繁體中文" : "English" }

    static private(set) var current: Language = {
        if let saved = UserDefaults.standard.string(forKey: "Language").flatMap(Language.init) { return saved }
        return (Locale.preferredLanguages.first ?? "zh").hasPrefix("zh") ? .zh : .en
    }()
    static func set(_ language: Language) {
        current = language
        UserDefaults.standard.set(language.rawValue, forKey: "Language")
        // 系統的選檔、存檔與列印視窗也用同一種語言，下次打開 App 時生效
        UserDefaults.standard.set([language == .zh ? "zh-Hant-TW" : "en"], forKey: "AppleLanguages")
    }
}

/// 程式裡直接寫中文；切到英文時查對照表，查不到就顯示中文。
func L(_ text: String) -> String { Language.current == .en ? english[text] ?? text : text }

private let english = [
    "知萃": "Synaplex",
    "正在啟動知萃⋯": "Starting Synaplex…",
    "還有檔案正在傳入": "Files are still being added",
    "現在結束的話，還沒傳完的檔案要重新放入。": "If you quit now, you will have to add the unfinished files again.",
    "還有影片正在處理": "A video is still being processed",
    "現在結束的話會先停下來，下次可以從中斷處繼續。": "If you quit now, processing stops. You can continue from the same point next time.",
    "繼續處理": "Keep Going",
    "結束": "Quit",
    "找不到 Node.js": "Node.js was not found",
    "請先安裝 Node.js 24 以上的版本，再重新打開知萃。": "Install Node.js 24 or later, then open Synaplex again.",
    "知萃無法啟動": "Synaplex could not start",
    "知萃沒有回應": "Synaplex is not responding",
    "知萃停止執行了": "Synaplex stopped running",
    "程式可能已經停止，請重新打開知萃。": "The program may have stopped. Open Synaplex again.",
    "請先把知萃移到「應用程式」": "Move Synaplex to Applications first",
    "把知萃拖進「應用程式」資料夾，再從那裡打開。": "Drag 知萃 into your Applications folder, then open it from there.",
    "找不到知萃的資料夾": "The Synaplex folder was not found",
    "資料夾可能移動過。請選擇現在的「知萃」資料夾，裡面要有 server 和 data。": "It may have been moved. Choose the Synaplex folder that contains “server” and “data”.",
    "選擇資料夾": "Choose Folder",
    "使用這個資料夾": "Use This Folder",
    "請再打開一次。若仍無法啟動，紀錄檔在「資源庫/Logs/知萃.log」。": "Open Synaplex again. If it still does not start, the log is at “Library/Logs/知萃.log”.",
    "重新載入的話，還沒傳完的檔案要重新放入。": "If you reload now, you will have to add the unfinished files again.",
    "繼續傳入": "Keep Adding",
    "無法存檔": "The file could not be saved",
    "請換一個位置再試一次。": "Choose another location and try again.",
    "好": "OK",
    "關於知萃": "About Synaplex",
    "在 Finder 顯示資料夾": "Show Folder in Finder",
    "隱藏知萃": "Hide Synaplex",
    "隱藏其他": "Hide Others",
    "結束知萃": "Quit Synaplex",
    "檔案": "File",
    "在瀏覽器開啟這一頁": "Open This Page in Browser",
    "列印或存成 PDF⋯": "Print or Save as PDF…",
    "關閉視窗": "Close Window",
    "編輯": "Edit",
    "還原": "Undo",
    "重做": "Redo",
    "剪下": "Cut",
    "拷貝": "Copy",
    "貼上": "Paste",
    "全選": "Select All",
    "顯示方式": "View",
    "上一頁": "Back",
    "下一頁": "Forward",
    "重新載入": "Reload",
    "放大": "Zoom In",
    "縮小": "Zoom Out",
    "實際大小": "Actual Size",
    "進入全螢幕": "Enter Full Screen",
    "視窗": "Window",
    "縮到最小": "Minimise",
    "顯示知萃": "Show Synaplex",
]
