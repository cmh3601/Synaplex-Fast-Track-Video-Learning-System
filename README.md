<h1 align="center">Synaplex 知萃</h1>

<p align="center"><strong>Read your videos. Find the exact sentence. Keep what matters.</strong></p>

https://github.com/user-attachments/assets/4384968d-5c6c-4681-9ff7-2bde6ae4409a

<p align="center">
  <b>English</b> |
  <a href="docs/i18n/README.zh-TW.md">繁體中文</a> |
  <a href="docs/i18n/README.ja.md">日本語</a> |
  <a href="docs/i18n/README.ko.md">한국어</a> |
  <a href="docs/i18n/README.es.md">Español</a> |
  <a href="docs/i18n/README.fr.md">Français</a> |
  <a href="docs/i18n/README.de.md">Deutsch</a>
</p>

![Synaplex workbench with a video, its voiceprint axis and a bilingual transcript](docs/images/workbench.png)

Long talks and lectures are hard to skim and harder to search. Synaplex is a personal workspace that turns them into text you can read, search and question, with every sentence linked to its moment in the video. It runs on your own computer, uses your own Gemini API key, and has no accounts. The program itself uses no third-party packages.

> **Preview release.** Developed on macOS, with apps for Mac and Windows. The interface, guides and answers come in **English and Traditional Chinese**; switch at any time from the top bar, Settings, or the app's menu. Transcripts keep the original language, and subtitles can be translated into Traditional Chinese, English, Japanese or Korean.

## What you can do

| | |
|---|---|
| **Read instead of watch** | A full-page reading view joins the transcript into chapters and paragraphs, with your notes in place. Save it as a PDF. |
| **See the shape of a video** | A summary, chapters, key points and terms, each with a time you can click. The voiceprint axis shows them along the audio. |
| **Search everything** | Look through transcripts, translations, notes and key points at once. Several words can match across neighbouring sentences. |
| **Ask, with evidence** | Ask about a video and get answers that cite timestamps. Attach the current frame when the picture matters. |
| **Study sentence by sentence** | Loop one sentence, extend the loop, step through lines and change speed, all from the keyboard. |
| **Fix the text** | Correct lines while listening, replace a name everywhere, merge or delete lines, and undo. |
| **Bring your own material** | Local files, public YouTube videos, shared Google Drive files, direct links, and SRT or VTT subtitles. |

## Screenshots

The videos shown here were made for this project. The screenshots use the Traditional Chinese interface.

| Library | Reading view |
|---|---|
| ![Video library with voiceprints and tags](docs/images/library.png) | ![Full-page reading view in light mode](docs/images/read.png) |
| **Questions with timestamps** | **Adding a video** |
| ![Answer that cites moments in the video](docs/images/ask.png) | ![Form for adding a video and choosing languages](docs/images/add.png) |

![Search results for two words across the library](docs/images/search.png)

## Quick start

There are three ways to run Synaplex. They have the same features, and all of them run on your own computer.

| Version | Opens in | What you need |
|---|---|---|
| **Windows app** | Its own window | Windows 10 or 11 (64-bit). Everything else is included. |
| **Mac app** | Its own window | macOS 13.5 or later on Apple silicon. Everything else is included. |
| **Web version** | Your browser, on macOS, Windows or Linux | [Node.js](https://nodejs.org) 24 or later and [ffmpeg](https://ffmpeg.org) |

### Windows app

Download `Synaplex-Setup-<version>-x64.exe` from the [latest release](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest) and open it. It needs no administrator rights, and Node.js and ffmpeg are included. Your library is in `%LOCALAPPDATA%\Synaplex\data` and is kept when you update or uninstall.

> The installer is not code-signed, so Windows SmartScreen may warn you. Choose **More info → Run anyway**. Every change is installed and opened automatically on a Windows test machine, but few people have used it on their own PC yet. If something goes wrong, please [open an issue](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/issues).

### Mac app

Download `Synaplex-Mac-<version>-arm64.dmg` from the [latest release](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest), open it, and drag **知萃** onto Applications. Node.js and ffmpeg are included. Your library is in `~/Library/Application Support/Synaplex/data` and is kept when you update or delete the app.

> The app is not notarized by Apple, so macOS blocks it the first time you open it. Click **Done**, open **System Settings → Privacy & Security**, scroll to the bottom and choose **Open Anyway**. You only do this once. On an Intel Mac, use the web version below.

If you already use a Mac app you built yourself, quit it first. Copy everything inside the `data/` folder of the project into the folder above, then replace the app. If you connected an AI assistant, copy its command again from Settings.

### Web version

Start Synaplex in a terminal, then open http://localhost:4711 in your browser. Keep the terminal open while you use it; closing it stops Synaplex. Docker is not used.

macOS:

```bash
brew install node ffmpeg
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
npm start
```

Windows: open PowerShell and install the tools.

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
winget install Git.Git
```

Close PowerShell, open it again, then download and start Synaplex.

```powershell
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
node server/index.mjs
```

Linux: install Node.js, ffmpeg and Git with your package manager, then run the same last three commands.

### First run

1. Open the app, or http://localhost:4711 for the web version.
2. Go to **Settings** and paste a [Gemini API key](https://aistudio.google.com/apikey). It is checked with Google, then stored in the macOS Keychain, or encrypted for your user account on Windows. On Linux it is saved as an unencrypted file in your user folder (`.config/synaplex`).
3. Choose **Add video**, then paste a link or drop a file.

You can play videos, take notes and load subtitle files without a key.

## Updating

Synaplex checks for a new version once a week, and you can check at any time under **Settings → Updates**. Nothing is installed until you click the button. It backs up the database, tries the new version on a copy, and goes back to the old one if it does not start. Your library is kept. If you have changed the code yourself, it will not overwrite your changes.

The downloaded Mac and Windows apps get the new version from the GitHub release and check that it is intact. The Mac app then tries it and replaces itself. The Windows app closes and opens the installer.

Versions before 1.2.0 have no updater. Run this once in the Synaplex folder, then restart:

```bash
git pull
```

## Connect an AI assistant

Synaplex includes a read-only MCP server, so Claude Code, Codex and Gemini (Antigravity CLI) can search your library and link back to the exact moment. The Settings page shows the command for each one. Assistants cannot change or delete anything.

## Keyboard

| Key | Action |
|---|---|
| `Space` | Play or pause |
| `←` `→` | Back or forward 5 seconds; with `Shift`, previous or next chapter |
| `↑` `↓` | Previous or next sentence |
| `R` | Repeat this sentence; `+` and `-` change the range |
| `,` `.` | Slower or faster |
| `V` | Bilingual, original or translation |
| `N` | Pause and write a note here |
| `E` | Reading view |
| `/` | Search the library |
| `?` | Show every shortcut |

## Privacy and cost

- Your library stays on your computer: in the `data/` folder for the web version, in `~/Library/Application Support/Synaplex/data` for the Mac app, or in `%LOCALAPPDATA%\Synaplex\data` for the Windows app. Back up that folder to back up everything except the API key.
- Google receives the audio and a compressed copy of a video when you analyse it, or only the link for YouTube. Translations and questions send the title and transcript, and questions also include the recent conversation. Notes and tags are never sent to Google.
- With a free-tier Gemini key, Google may use what you send to improve its products. See the [Gemini API terms](https://ai.google.dev/gemini-api/terms).
- The weekly update check contacts only GitHub and sends nothing from your library. You can turn it off in Settings.
- Usage is billed to your own key. In one test, a 50-minute lecture took about 90 seconds and 350,000 tokens with Gemini Helium.
- **Do not put Synaplex on a public server.** It has no login and only accepts connections from your own computer.

AI output can be wrong. Click the timestamp and check the source before you quote it. Use only videos you have the right to use.

## Development

```bash
npm test
```

Tests use a fake Gemini server, so they need no key and cost nothing. The server is plain Node.js, the interface is plain JavaScript, and there is no build step. Design notes are in [docs/DESIGN.md](docs/DESIGN.md) (Traditional Chinese).

To build the Windows installer, see [windows/README.md](windows/README.md) (Traditional Chinese).

To build the Mac app from source, run `app/build.sh` (it keeps using this folder) or `app/package.sh` (the version people download).

## Contributing

**Pull requests are welcome. Help me refine the video learning system I am building.**

**歡迎大家提出 PR，精進極速影音學習系統。**

Interface translations, Windows and Linux testing, and better transcripts are especially useful. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

The Windows app was made by [ottolan0728](https://github.com/ottolan0728). Thank you!

## License

[MIT](LICENSE). Synaplex is an independent project and is not affiliated with Google, YouTube, Anthropic or OpenAI.
