<h1 align="center">Synaplex 知萃</h1>

<p align="center"><strong>Read your videos. Find the exact sentence. Keep what matters.</strong></p>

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

Long talks and lectures are hard to skim and harder to search. Synaplex is a personal workspace that turns them into text you can read, search and question, with every sentence linked to its moment in the video. It runs on your own computer, uses your own Gemini API key, and has no accounts and no third-party packages.

> **Preview release.** Developed and tested on macOS. The interface, guides and answers come in **English and Traditional Chinese**; switch at any time from the top bar, Settings, or the Mac app's menu. Transcripts keep the original language, and subtitles can be translated into Traditional Chinese, English, Japanese or Korean.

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

You need [Node.js](https://nodejs.org) 24 or later and [ffmpeg](https://ffmpeg.org).

### macOS

```bash
brew install node ffmpeg
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
npm start
```

### Windows

> **Not tested on Windows yet.** Mac and Windows share the same code, but nobody has run these steps on a real Windows PC. If something goes wrong, please [open an issue](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/issues).

Open PowerShell and install the tools:

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
winget install Git.Git
```

Close PowerShell, open it again, then download and start Synaplex:

```powershell
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
node server/index.mjs
```

Keep that window open while you use Synaplex. Closing it stops the program. On Windows, Synaplex opens in your browser.

### First run

1. Open http://localhost:4711.
2. Go to **Settings** and paste a [Gemini API key](https://aistudio.google.com/apikey). It is checked with Google, then stored in the macOS Keychain. On other systems it is saved as an unencrypted file in your user folder (`.config/synaplex`).
3. Choose **Add video**, then paste a link or drop a file.

You can play videos, take notes and load subtitle files without a key.

### Optional macOS app

With the Xcode Command Line Tools installed (`xcode-select --install`), this builds **知萃** and puts it in your Applications folder. It opens in its own window instead of a browser tab, and starts and stops the program for you:

```bash
app/build.sh
```

## Updating

Synaplex checks for a new version once a week, and you can check at any time under **Settings → Updates**. Nothing is installed until you click the button. It backs up the database, tries the new version on a copy, and goes back to the old one if it does not start. Your library is kept. If you have changed the code yourself, it will not overwrite your changes.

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

- Your library stays in the `data/` folder on your computer. Back up that folder to back up everything except the API key.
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

## Contributing

**Pull requests are welcome. Help me refine the video learning system I am building.**

**歡迎大家提出 PR，精進我開發的影音系統。**

Interface translations, Windows and Linux testing, and better transcripts are especially useful. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Synaplex is an independent project and is not affiliated with Google, YouTube, Anthropic or OpenAI.
