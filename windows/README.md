# 知萃 Windows 版

Windows 版和 macOS 版共用同一套伺服器與介面（`server/`、`public/`），差別只在桌面外殼與系統整合：

| | macOS | Windows |
| --- | --- | --- |
| 桌面 App | Swift + WKWebView（`app/`） | C# WinForms + WebView2（`windows/Program.cs`，文字在 `Language.cs`） |
| 執行環境 | App 內含 Node.js 24 與 ffmpeg | 安裝包內含 Node.js 24 與 ffmpeg |
| 影片庫 | `~/Library/Application Support/Synaplex/data` | `%LOCALAPPDATA%\Synaplex\data` |
| API key | 鑰匙圈 | DPAPI 加密（`%APPDATA%\Synaplex\gemini.key.dpapi`），只有同一個使用者帳號能解開 |
| 結束程式 | SIGTERM | 標準輸入寫 `shutdown`（Windows 沒有 SIGTERM） |
| 更新 | 從 GitHub 發佈頁下載，自動換掉 App | 從 GitHub 發佈頁下載安裝程式 |

App 本身跑在 Windows 10/11 內建的 .NET Framework 4.8 與 Edge WebView2 上，
不必另外安裝執行環境；安裝程式會在缺少 WebView2 時自動補裝。

## 使用者安裝

從[最新版本](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest)下載 `Synaplex-Setup-<版本>-x64.exe`，雙擊安裝即可（每位使用者安裝，不需要系統管理員權限）。
安裝程式尚未做程式碼簽章，Windows SmartScreen 可能會先攔下，選「其他資訊 → 仍要執行」。

解除安裝只刪除知萃自己的檔案，不會刪除影片庫；不需要時自行刪除 `%LOCALAPPDATA%\Synaplex` 資料夾
（API key 在 `%APPDATA%\Synaplex`）。

從網頁版搬過來：先關閉知萃，把舊的 `data/` 資料夾內容複製到
`%LOCALAPPDATA%\Synaplex\data`，再開啟 App。API key 若舊版曾存成明文檔
（`~/.config/synaplex/gemini.key`），新版第一次啟動會自動搬進 DPAPI 並刪除明文。

## 從原始碼建置

需要 .NET SDK 10 與網路（下載釘住版本的 Node.js、ffmpeg、NSIS、WebView2 安裝程式，
並驗證 SHA256；WebView2 安裝程式驗證微軟數位簽章）：

```powershell
powershell -ExecutionPolicy Bypass -File windows\build.ps1
```

產出在 `dist/`：安裝內容 `dist\Synaplex\`、安裝程式與 `SHA256SUMS.txt`。
只想組裝內容不做安裝程式：加上 `-SkipInstaller`。

只編譯 App 本身（從原始碼執行時，App 會往上找專案根目錄，用系統 PATH 的 Node.js）：

```powershell
dotnet build windows\Synaplex.Windows.csproj -c Release
```

`build.ps1`、`installer.nsi` 和 `test-installer.ps1` 要存成含 BOM 的 UTF-8。
少了 BOM，Windows 內建的 PowerShell 5.1 和 NSIS 會用系統編碼讀取，中文會變成亂碼，甚至無法執行。

## 測試與發佈

`.github/workflows/apps.yml` 每次修改都會在 Windows 上製作安裝程式、跑 `npm test`，
再用 `test-installer.ps1` 實際安裝、開啟、更新和解除安裝一次。
安裝程式和過程中的畫面截圖可以從該次執行的 Artifacts 下載。

推送 `v1.2.3` 這樣的標籤（要和 `package.json` 的版本相同）時，會把安裝程式放到 GitHub 的發佈頁。
已經安裝的 Windows App 從那裡檢查新版本。

## 升級內含元件

`windows/build.ps1` 開頭釘住了 Node.js、ffmpeg、NSIS 的版本與 SHA256。
升級時改版本號並換上新雜湊（Node.js 看 https://nodejs.org/dist/ 的 `SHASUMS256.txt`；
ffmpeg 看 gyan.dev 或作者 GitHub 發佈頁上的雜湊值），同時更新 `windows/THIRD-PARTY-NOTICES.md`。
WebView2 的 NuGet 版本在 `windows/Synaplex.Windows.csproj`。App 和安裝程式的版本號取自 `package.json`。

圖示由 `windows/make-icon.py` 依 `app/icon.svg` 的圖形產生 `windows/assets/icon.ico`。
