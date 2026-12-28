<h1 align="center">Synaplex 知萃</h1>

<p align="center"><strong>用讀的學影片，找到關鍵那一句，留下真正重要的。</strong></p>

https://github.com/user-attachments/assets/4384968d-5c6c-4681-9ff7-2bde6ae4409a

<p align="center">
  <a href="../../README.md">English</a> |
  <b>繁體中文</b> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.de.md">Deutsch</a>
</p>

![知萃工作台：影片、聲紋軸與雙語逐字稿](../images/zh-TW/workbench.png)

長篇演講和課程很難快速瀏覽，更難搜尋。知萃（Synaplex）是個人用的學習工具，把影片變成可以閱讀、搜尋、提問的文字，而且每一句都連回影片裡的那一刻。它在你自己的電腦上執行，使用你自己的 Gemini API key，不需要帳號。程式本身沒有使用任何第三方套件。

> **預覽版。** 在 macOS 上開發，提供 Mac 和 Windows App。介面、導讀和問答有**繁體中文與英文**兩種版本，可以隨時從頂列、設定頁或 App 的選單切換；逐字稿保留影片原本的語言，字幕可以翻譯成繁體中文、英文、日文或韓文。

## 可以做什麼

| | |
|---|---|
| **用讀的，不必用看的** | 全頁閱讀模式把逐字稿依章節接成段落，筆記穿插其中，可以存成 PDF。 |
| **一眼看懂影片結構** | 摘要、章節、重點和關鍵詞都附有可點的時間，並標示在聲紋軸上。 |
| **什麼都能搜尋** | 同時搜尋逐字稿、譯文、筆記和重點。多個詞可以分散在相鄰的兩句。 |
| **提問附依據** | 針對影片提問，回答會標出時間。需要看畫面時，可以附上當下的畫面。 |
| **逐句精讀** | 重複播放一句、延長範圍、逐句移動、調整速度，全部用鍵盤完成。 |
| **修正文字** | 邊聽邊改，全部取代人名，合併或刪除句子，也能復原。 |
| **放入自己的素材** | 電腦檔案、公開的 YouTube 影片、Google 雲端硬碟共用檔案、影片檔網址，以及 SRT 或 VTT 字幕。 |

## 畫面

畫面中的影片、逐字稿和回答，都是為這個專案製作的示範內容。

| 影片庫 | 閱讀模式 |
|---|---|
| ![影片庫](../images/zh-TW/library.png) | ![閱讀模式](../images/zh-TW/read.png) |
| **附時間的問答** | **放入影片** |
| ![附時間的問答](../images/zh-TW/ask.png) | ![放入影片](../images/zh-TW/add.png) |

![什麼都能搜尋](../images/zh-TW/search.png)

## 快速開始

知萃有三種使用方式，功能相同，而且都在你自己的電腦上執行。

| 版本 | 開啟方式 | 需要準備 |
|---|---|---|
| **Windows App** | 自己的視窗 | Windows 10 或 11（64 位元），其他都已內含 |
| **Mac App** | 自己的視窗 | macOS 13.5 以上、Apple 晶片，其他都已內含 |
| **網頁版** | 瀏覽器，macOS、Windows、Linux 都可以 | [Node.js](https://nodejs.org) 24 以上和 [ffmpeg](https://ffmpeg.org) |

### Windows App

從[最新版本](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest)下載 `Synaplex-Setup-<版本>-x64.exe`，打開就能安裝。不需要系統管理員權限，也已經內含 Node.js 和 ffmpeg。影片庫放在 `%LOCALAPPDATA%\Synaplex\data`，更新和解除安裝都會保留。

> 安裝程式沒有程式碼簽章，Windows SmartScreen 可能會先攔下，請選「其他資訊 → 仍要執行」。每次修改都會在 Windows 測試機上自動安裝並開啟一次，但還沒有很多人在自己的電腦上用過。遇到問題請[開 issue 告訴我](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/issues)。

### Mac App

從[最新版本](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest)下載 `Synaplex-Mac-<版本>-arm64.dmg`，打開後把**知萃**拖進 Applications（應用程式）。已經內含 Node.js 和 ffmpeg。影片庫放在 `~/Library/Application Support/Synaplex/data`，更新或刪除 App 都會保留。

> App 沒有經過 Apple 公證，第一次打開時 macOS 會攔下來。請按「完成」，再到「系統設定 → 隱私權與安全性」捲到最下面，選「強制打開」。只需要做一次。Intel 的 Mac 請用下面的網頁版。

如果你原本用的是自己製作的 Mac App，請先結束它，把專案 `data/` 資料夾裡的所有內容複製到上面的資料夾，再換成新的 App。如果有連接 AI 助理，換好後請到「設定」重新複製指令。

### 網頁版

在終端機啟動知萃，再用瀏覽器開啟 http://localhost:4711 。使用期間請保留終端機視窗，關掉就會停止。不需要 Docker。

macOS：

```bash
brew install node ffmpeg
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
npm start
```

Windows：開啟 PowerShell，安裝需要的工具。

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
winget install Git.Git
```

關掉 PowerShell 再重新打開，下載並啟動知萃。

```powershell
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
node server/index.mjs
```

Linux：用套件管理工具安裝 Node.js、ffmpeg 和 Git，再執行同樣的最後三行指令。

### 第一次使用

1. 開啟 App；網頁版請開啟 http://localhost:4711 。
2. 到「設定」貼上 [Gemini API key](https://aistudio.google.com/apikey)。知萃會先向 Google 驗證，再存進 macOS 鑰匙圈；在 Windows 會加密，只有你的使用者帳號能解開。在 Linux 會存成使用者資料夾裡的檔案（`.config/synaplex`），沒有加密。
3. 按「放入影片」，貼上網址或拖進檔案。

沒有 API key 也可以播放影片、寫筆記和載入字幕檔。

## 更新版本

知萃每週自動檢查一次新版本，也可以隨時到「設定 → 版本更新」手動檢查。按下按鈕才會下載安裝：先備份資料庫，用複本試開新版，打不開就退回原本的版本。影片庫會保留。如果你自己改過程式，更新不會蓋掉你的修改。

下載版的 Mac 和 Windows App 會從 GitHub 的發佈頁取得新版，並確認內容完整。Mac App 試開成功後直接換成新版；Windows App 會關閉知萃，再打開安裝程式。

1.2.0 以前的版本沒有更新功能，請在知萃的資料夾執行一次下面的指令，再重新啟動：

```bash
git pull
```

## 連接 AI 助理

知萃內建唯讀的 MCP Server，讓 Claude Code、Codex 和 Gemini（Antigravity CLI）查詢你的影片庫，並附上影片時間的連結。各工具的指令列在「設定」頁。AI 助理不能修改或刪除任何內容。

## 鍵盤操作

| 按鍵 | 動作 |
|---|---|
| `Space` | 播放或暫停 |
| `←` `→` | 前後 5 秒；加 `Shift` 是上一章、下一章 |
| `↑` `↓` | 上一句、下一句 |
| `R` | 重複這一句；用 `+` 和 `-` 調整範圍 |
| `,` `.` | 放慢、加快 |
| `V` | 切換雙語、原文、譯文 |
| `N` | 暫停並在這裡記筆記 |
| `E` | 全頁閱讀 |
| `/` | 搜尋影片庫 |
| `?` | 顯示所有快速鍵 |

## 隱私與費用

- 影片庫存在你的電腦裡：網頁版在 `data/` 資料夾，Mac App 在 `~/Library/Application Support/Synaplex/data`，Windows App 在 `%LOCALAPPDATA%\Synaplex\data`。備份這個資料夾，就備份了 API key 以外的所有資料。
- 分析影片時，Google 會收到聲音和一份壓縮過的影片；YouTube 影片只送出網址。翻譯和提問會送出標題與逐字稿，提問還會附上最近的對話。筆記和標籤不會送給 Google。
- 使用免費方案的 Gemini key 時，Google 可能會用你送出的內容改進產品，請參考 [Gemini API 條款](https://ai.google.dev/gemini-api/terms)。
- 每週檢查更新時只會連到 GitHub，不會送出影片庫的任何內容，也可以在「設定」關閉。
- 用量計入你自己的 key。在一次測試中，50 分鐘的課程使用 Gemini Helium，約花 90 秒和 350,000 tokens。
- **請不要把知萃架設到公開的伺服器。** 它沒有登入功能，只接受這台電腦的連線。

AI 的內容可能有誤，引用前請點時間核對原影片。請只使用你有權使用的影片。

## 開發

```bash
npm test
```

測試使用假的 Gemini 伺服器，不需要 key，也不會產生費用。伺服器是單純的 Node.js，介面是原生 JavaScript，沒有建置步驟。設計說明在 [docs/DESIGN.md](../DESIGN.md)。

要製作 Windows 安裝程式，請看 [windows/README.md](../../windows/README.md)。

要從原始碼製作 Mac App，請執行 `app/build.sh`（繼續使用這個資料夾）或 `app/package.sh`（給大家下載的版本）。

## 參與貢獻

**歡迎大家提出 PR，精進極速影音學習系統。**

特別需要：介面翻譯、Windows 與 Linux 測試，以及更準確的逐字稿。請先閱讀 [CONTRIBUTING.md](../../CONTRIBUTING.md)。

Windows App 由 [ottolan0728](https://github.com/ottolan0728) 製作，謝謝！

## 授權

[MIT](../../LICENSE)。知萃是獨立專案，與 Google、YouTube、Anthropic、OpenAI 沒有關係。
