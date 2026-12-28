<h1 align="center">Synaplex 知萃</h1>

<p align="center"><strong>영상을 읽고, 필요한 한 문장을 찾고, 중요한 것을 남기세요.</strong></p>

https://github.com/user-attachments/assets/4384968d-5c6c-4681-9ff7-2bde6ae4409a

<p align="center">
  <a href="../../README.md">English</a> |
  <a href="README.zh-TW.md">繁體中文</a> |
  <a href="README.ja.md">日本語</a> |
  <b>한국어</b> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.de.md">Deutsch</a>
</p>

![Synaplex 작업 화면: 영상, 음성 파형 축, 이중 언어 자막](../images/workbench.png)

긴 강연과 강의는 훑어보기도, 검색하기도 어렵습니다. Synaplex는 영상을 읽고, 찾고, 질문할 수 있는 글로 바꿔 주는 개인용 학습 도구입니다. 모든 문장이 영상의 해당 순간과 연결됩니다. 내 컴퓨터에서 실행되고 내 Gemini API 키를 사용하며, 계정이 필요 없습니다. 프로그램 자체는 외부 패키지를 사용하지 않습니다.

> **미리보기 버전입니다.** macOS에서 개발했으며 Mac과 Windows 앱이 있습니다. 화면, 안내, 답변은 **영어와 번체 중국어**를 지원하며, 상단 바, 설정, 앱 메뉴에서 언제든지 바꿀 수 있습니다. 녹취록은 원래 언어로 유지되며, 자막은 번체 중국어, 영어, 일본어, 한국어로 번역할 수 있습니다.

## 할 수 있는 일

| | |
|---|---|
| **보는 대신 읽기** | 녹취록을 장과 단락으로 이어 주는 전체 화면 읽기 보기입니다. 메모가 본문 속에 함께 나오며 PDF로 저장할 수 있습니다. |
| **영상의 구조 파악** | 요약, 장, 핵심, 용어마다 클릭할 수 있는 시간이 붙고, 음성 파형 축에도 표시됩니다. |
| **모두 검색** | 녹취록, 번역, 메모, 핵심을 한 번에 찾습니다. 여러 단어가 이웃한 두 문장에 나뉘어 있어도 찾습니다. |
| **근거 있는 질문** | 영상에 대해 물으면 시간을 표시한 답을 받습니다. 화면이 중요할 때는 현재 장면을 첨부할 수 있습니다. |
| **문장 단위 학습** | 한 문장 반복, 범위 늘리기, 문장 이동, 속도 조절을 모두 키보드로 합니다. |
| **글 고치기** | 들으면서 고치고, 이름을 한꺼번에 바꾸고, 문장을 합치거나 지우고, 되돌릴 수 있습니다. |
| **내 자료 넣기** | 컴퓨터 파일, 공개 YouTube 영상, 공유된 Google Drive 파일, 직접 링크, SRT와 VTT 자막을 지원합니다. |

## 화면

화면에 나오는 영상, 녹취록, 답변은 이 프로젝트를 위해 만든 예시입니다. 화면은 영어 버전입니다.

| 영상 보관함 | 읽기 보기 |
|---|---|
| ![영상 보관함](../images/library.png) | ![읽기 보기](../images/read.png) |
| **시간이 표시된 답변** | **영상 추가** |
| ![시간이 표시된 답변](../images/ask.png) | ![영상 추가](../images/add.png) |

![모두 검색](../images/search.png)

## 빠른 시작

Synaplex를 사용하는 방법은 세 가지입니다. 기능은 모두 같고, 모두 내 컴퓨터에서 실행됩니다.

| 종류 | 열리는 곳 | 필요한 것 |
|---|---|---|
| **Windows 앱** | 자체 창 | Windows 10 또는 11(64비트). 나머지는 모두 포함되어 있습니다 |
| **Mac 앱** | 자체 창 | macOS 13.5 이상, Apple 실리콘. 나머지는 모두 포함되어 있습니다 |
| **웹 버전** | 브라우저(macOS, Windows, Linux) | [Node.js](https://nodejs.org) 24 이상과 [ffmpeg](https://ffmpeg.org) |

### Windows 앱

[최신 릴리스](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest)에서 `Synaplex-Setup-<버전>-x64.exe`를 내려받아 엽니다. 관리자 권한이 필요 없고 Node.js와 ffmpeg도 포함되어 있습니다. 보관함은 `%LOCALAPPDATA%\Synaplex\data`에 있으며, 업데이트하거나 제거해도 남아 있습니다.

> 설치 프로그램에 코드 서명이 없어 Windows SmartScreen이 경고할 수 있습니다. **추가 정보 → 실행**을 선택하세요. 변경할 때마다 Windows 테스트 환경에서 자동으로 설치하고 실행해 확인하지만, 실제 PC에서 사용해 본 사람은 아직 많지 않습니다. 문제가 있으면 [이슈로 알려 주세요](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/issues).

### Mac 앱

[최신 릴리스](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest)에서 `Synaplex-Mac-<버전>-arm64.dmg`를 내려받아 열고, **知萃**를 Applications로 끌어다 놓습니다. Node.js와 ffmpeg도 포함되어 있습니다. 보관함은 `~/Library/Application Support/Synaplex/data`에 있으며, 앱을 업데이트하거나 삭제해도 남아 있습니다.

> Apple 공증을 받지 않았기 때문에 처음 열 때 macOS가 차단합니다. 앱을 휴지통으로 옮기지 말고 메시지를 닫은 뒤 **시스템 설정 → 개인정보 보호 및 보안**의 맨 아래에서 **그래도 열기**를 선택하세요. 한 번만 하면 됩니다. Intel Mac에서는 아래의 웹 버전을 사용하세요.

직접 만든 Mac 앱을 사용하고 있다면 먼저 종료하세요. 프로젝트의 `data/` 폴더 안에 있는 내용을 모두 위 폴더로 복사한 다음 앱을 교체합니다. AI 도우미를 연결했다면 설정에서 명령을 다시 복사하세요.

### 웹 버전

터미널에서 Synaplex를 시작한 뒤 브라우저에서 http://localhost:4711 을 엽니다. 사용하는 동안 터미널을 열어 두세요. 닫으면 중지됩니다. Docker는 사용하지 않습니다.

macOS:

```bash
brew install node ffmpeg
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
npm start
```

Windows: PowerShell을 열고 필요한 도구를 설치합니다.

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
winget install Git.Git
```

PowerShell을 닫았다가 다시 연 뒤, Synaplex를 내려받아 시작합니다.

```powershell
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
node server/index.mjs
```

Linux: 패키지 관리자로 Node.js, ffmpeg, Git을 설치한 뒤 마지막 세 줄과 같은 명령을 실행합니다.

### 처음 사용하기

1. 앱을 엽니다. 웹 버전은 http://localhost:4711 을 엽니다.
2. **Settings(설정)** 에서 [Gemini API 키](https://aistudio.google.com/apikey)를 붙여 넣습니다. Google에서 확인한 뒤 macOS에서는 키체인에, Windows에서는 내 계정만 읽을 수 있도록 암호화해 저장합니다. Linux에서는 사용자 폴더의 파일(`.config/synaplex`)에 암호화하지 않고 저장합니다.
3. **Add video(영상 추가)** 를 선택하고 링크를 붙여 넣거나 파일을 끌어다 놓습니다.

키가 없어도 영상 재생, 메모, 자막 파일 불러오기는 할 수 있습니다.

## 업데이트

Synaplex는 일주일에 한 번 새 버전을 확인하며, **Settings → Updates(설정 → 업데이트)** 에서 언제든지 직접 확인할 수 있습니다. 버튼을 누르기 전에는 설치하지 않습니다. 데이터베이스를 백업하고 복사본으로 새 버전을 시험한 뒤, 시작되지 않으면 이전 버전으로 되돌립니다. 보관함은 그대로 유지됩니다. 코드를 직접 수정했다면 그 내용을 덮어쓰지 않습니다.

내려받은 Mac 앱과 Windows 앱은 GitHub 릴리스에서 새 버전을 받아 손상되지 않았는지 확인합니다. Mac 앱은 시험 실행한 뒤 스스로 교체하고, Windows 앱은 Synaplex를 닫고 설치 프로그램을 엽니다.

1.2.0 이전 버전에는 업데이트 기능이 없습니다. Synaplex 폴더에서 다음을 한 번 실행한 뒤 다시 시작하세요.

```bash
git pull
```

## AI 도우미 연결

읽기 전용 MCP 서버가 들어 있어 Claude Code, Codex, Gemini(Antigravity CLI)가 보관함을 검색하고 해당 순간의 링크를 알려 줍니다. 각 도구의 명령은 설정 화면에 있습니다. 도우미는 내용을 바꾸거나 지울 수 없습니다.

## 키보드

| 키 | 동작 |
|---|---|
| `Space` | 재생 또는 일시 정지 |
| `←` `→` | 5초 뒤로·앞으로. `Shift`를 함께 누르면 이전·다음 장 |
| `↑` `↓` | 이전·다음 문장 |
| `R` | 이 문장 반복. `+`와 `-`로 범위 조절 |
| `,` `.` | 느리게·빠르게 |
| `V` | 이중 언어·원문·번역 전환 |
| `N` | 일시 정지하고 메모 쓰기 |
| `E` | 읽기 보기 |
| `/` | 보관함 검색 |
| `?` | 모든 단축키 보기 |

## 개인 정보와 비용

- 보관함은 내 컴퓨터에 저장됩니다. 웹 버전은 `data/` 폴더, Mac 앱은 `~/Library/Application Support/Synaplex/data`, Windows 앱은 `%LOCALAPPDATA%\Synaplex\data`입니다. 이 폴더를 백업하면 API 키를 제외한 모든 것이 백업됩니다.
- 영상을 분석할 때 Google에는 음성과 압축한 영상이 전송됩니다. YouTube는 링크만 전송됩니다. 번역과 질문에는 제목과 녹취록이, 질문에는 최근 대화도 함께 전송됩니다. 메모와 태그는 Google로 보내지 않습니다.
- 무료 등급 Gemini 키를 쓰면 Google이 보낸 내용을 제품 개선에 사용할 수 있습니다. [Gemini API 약관](https://ai.google.dev/gemini-api/terms)을 확인하세요.
- 매주 업데이트를 확인할 때는 GitHub에만 연결하며 보관함의 내용은 보내지 않습니다. 설정에서 끌 수 있습니다.
- 사용량은 내 키로 청구됩니다. 한 테스트에서 50분 강의를 Gemini Helium으로 처리하는 데 약 90초, 약 350,000토큰이 들었습니다.
- **공개 서버에 올리지 마세요.** 로그인 기능이 없고 내 컴퓨터의 연결만 받습니다.

AI의 결과는 틀릴 수 있습니다. 인용하기 전에 시간을 눌러 원본을 확인하세요. 사용할 권리가 있는 영상만 사용하세요.

## 개발

```bash
npm test
```

테스트는 가짜 Gemini 서버를 사용하므로 키도 비용도 필요 없습니다. 서버는 순수 Node.js, 화면은 순수 JavaScript이며 빌드 과정이 없습니다. 설계 기록은 [docs/DESIGN.md](../DESIGN.md)(번체 중국어)에 있습니다.

Windows 설치 프로그램을 만드는 방법은 [windows/README.md](../../windows/README.md)(번체 중국어)를 참고하세요.

소스에서 Mac 앱을 만들려면 `app/build.sh`(이 폴더를 계속 사용) 또는 `app/package.sh`(배포용)를 실행하세요.

## 기여하기

**풀 리퀘스트를 환영합니다. 제가 개발하고 있는 이 영상 학습 시스템을 함께 다듬어 주세요.**

화면 번역, Windows와 Linux 테스트, 더 정확한 녹취록이 특히 도움이 됩니다. 먼저 [CONTRIBUTING.md](../../CONTRIBUTING.md)를 읽어 주세요.

Windows 앱은 [ottolan0728](https://github.com/ottolan0728) 님이 만들었습니다. 고맙습니다!

## 라이선스

[MIT](../../LICENSE). Synaplex는 독립 프로젝트이며 Google, YouTube, Anthropic, OpenAI와 관련이 없습니다.
