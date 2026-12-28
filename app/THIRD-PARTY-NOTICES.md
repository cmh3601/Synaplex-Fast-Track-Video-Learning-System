# 第三方元件

知萃 Synaplex 本身以 MIT License 授權（見 `LICENSE`）。可以直接下載的 Mac 版另外內含下列元件，
各自的授權全文放在 `licenses/` 資料夾：

| 元件 | 用途 | 授權 | 來源 |
| --- | --- | --- | --- |
| Node.js 24 | 執行知萃伺服器 | MIT（見 `licenses/Node.js-LICENSE.txt`） | https://nodejs.org |
| ffmpeg / ffprobe 9.1（Martin Riedl 編譯） | 影片檢查、轉檔、音量包絡 | GPL v3（見 `licenses/ffmpeg-LICENSE.txt`） | https://ffmpeg.martin-riedl.de ，編譯方式 https://git.martin-riedl.de/ffmpeg/build-script ，原始碼 https://ffmpeg.org |

ffmpeg 是獨立程序，知萃透過命令列呼叫它；其授權不影響知萃本身的 MIT 授權。
