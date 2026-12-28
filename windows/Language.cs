// App 的選單和對話框文字。網頁的文字在 public/lang/en.js；語言由網頁決定，App 記住後下次一啟動就能用。
using System.Collections.Generic;
using System.Globalization;

namespace Synaplex.Windows
{
    internal static class Language
    {
        /// 每種語言用自己的文字書寫，看不懂目前介面的人才找得到。
        public static readonly KeyValuePair<string, string>[] All =
        {
            new KeyValuePair<string, string>("zh", "繁體中文"),
            new KeyValuePair<string, string>("en", "English"),
        };

        public static string Current { get; private set; } =
            CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh" ? "zh" : "en";

        /// 認得而且真的換了語言時回傳 true。
        public static bool Set(string language)
        {
            if ((language != "zh" && language != "en") || language == Current) return false;
            Current = language;
            return true;
        }

        /// 程式裡直接寫中文；切到英文時查對照表，查不到就顯示中文。
        public static string L(string text)
        {
            string found;
            return Current == "en" && English.TryGetValue(text, out found) ? found : text;
        }

        private static readonly Dictionary<string, string> English = new Dictionary<string, string>
        {
            ["知萃"] = "Synaplex",
            ["正在啟動知萃⋯"] = "Starting Synaplex…",
            ["還有檔案正在傳入"] = "Files are still being added",
            ["現在結束的話，還沒傳完的檔案要重新放入。仍要結束嗎？"] = "If you quit now, you will have to add the unfinished files again. Quit anyway?",
            ["還有影片正在處理"] = "A video is still being processed",
            ["現在結束的話會先停下來，下次可以從中斷處繼續。仍要結束嗎？"] = "If you quit now, processing stops. You can continue from the same point next time. Quit anyway?",
            ["重新載入的話，還沒傳完的檔案要重新放入。仍要重新載入嗎？"] = "If you reload now, you will have to add the unfinished files again. Reload anyway?",
            ["找不到 Node.js"] = "Node.js was not found",
            ["請重新安裝知萃。從原始碼執行時，請先安裝 Node.js 24 以上的版本。"] = "Please reinstall Synaplex. If you run it from source, install Node.js 24 or later first.",
            ["找不到知萃的程式"] = "The Synaplex program files were not found",
            ["程式檔案不完整，請重新安裝知萃。"] = "Some program files are missing. Please reinstall Synaplex.",
            ["知萃無法啟動"] = "Synaplex could not start",
            ["知萃沒有回應"] = "Synaplex is not responding",
            ["知萃停止執行了"] = "Synaplex stopped running",
            ["程式可能已經停止，請重新打開知萃。"] = "The program may have stopped. Open Synaplex again.",
            ["請再打開一次。若仍無法啟動，紀錄檔在「{0}」。"] = "Open Synaplex again. If it still does not start, the log is at “{0}”.",
            ["這台電腦缺少 Microsoft Edge WebView2，知萃無法開啟自己的視窗。\n\n按「是」前往下載；按「否」先用瀏覽器開啟。"] = "This PC does not have Microsoft Edge WebView2, so Synaplex cannot open its own window.\n\nChoose Yes to download it, or No to use your browser for now.",
            ["知萃已在瀏覽器開啟。關閉這個視窗會停止知萃。"] = "Synaplex is open in your browser. Closing this window stops it.",
            ["安裝程式無法開啟"] = "The installer could not be opened",
            ["無法存檔"] = "The file could not be saved",
            ["請換一個位置再試一次。"] = "Choose another location and try again.",
            ["儲存檔案"] = "Save File",
            ["所有檔案"] = "All files",
            ["檔案"] = "File",
            ["在瀏覽器開啟這一頁"] = "Open This Page in Browser",
            ["列印或存成 PDF⋯"] = "Print or Save as PDF…",
            ["開啟影片庫資料夾"] = "Open Library Folder",
            ["開啟紀錄檔"] = "Open Log",
            ["結束知萃"] = "Quit Synaplex",
            ["檢視"] = "View",
            ["上一頁"] = "Back",
            ["下一頁"] = "Forward",
            ["重新載入"] = "Reload",
            ["放大"] = "Zoom In",
            ["縮小"] = "Zoom Out",
            ["實際大小"] = "Actual Size",
            ["全螢幕"] = "Full Screen",
            ["說明"] = "Help",
            ["關於知萃"] = "About Synaplex",
            ["把長影片變成可以閱讀、搜尋與提問的逐字稿。"] = "Turn long videos into transcripts you can read, search and question.",
            ["影片庫：{0}"] = "Library: {0}",
        };
    }
}
