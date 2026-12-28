<h1 align="center">Synaplex 知萃</h1>

<p align="center"><strong>動画を読む。必要な一文を見つける。大切なことを残す。</strong></p>

https://github.com/user-attachments/assets/4384968d-5c6c-4681-9ff7-2bde6ae4409a

<p align="center">
  <a href="../../README.md">English</a> |
  <a href="README.zh-TW.md">繁體中文</a> |
  <b>日本語</b> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.de.md">Deutsch</a>
</p>

![Synaplex の作業画面：動画、声紋軸、二言語の文字起こし](../images/workbench.png)

長い講演や講義は、ざっと見るのも検索するのも大変です。Synaplex は、動画を「読める・探せる・質問できる」テキストに変える個人用の学習ツールです。すべての文が動画のその瞬間につながっています。自分のパソコンで動き、自分の Gemini API キーを使います。アカウントは必要ありません。プログラム自体は外部パッケージを使っていません。

> **プレビュー版です。** macOS で開発しており、Mac と Windows のアプリがあります。画面、ガイド、回答は**英語と繁体字中国語**に対応し、上部のバー、設定、アプリのメニューからいつでも切り替えられます。文字起こしは元の言語のまま残り、字幕は繁体字中国語、英語、日本語、韓国語に翻訳できます。

## できること

| | |
|---|---|
| **見る代わりに読む** | 文字起こしを章と段落にまとめた全画面の閲覧ビュー。メモも本文の中に表示され、PDF に保存できます。 |
| **動画の全体像をつかむ** | 要約、章、要点、用語のすべてにクリックできる時刻が付き、声紋軸の上にも表示されます。 |
| **すべてを検索** | 文字起こし、翻訳、メモ、要点をまとめて検索。複数の語が隣り合う文に分かれていても見つかります。 |
| **根拠付きで質問** | 動画について質問すると、時刻を示した回答が返ります。画面が重要なときは、その場面を添付できます。 |
| **一文ずつ学ぶ** | 一文の繰り返し、範囲の拡張、文ごとの移動、速度の変更をすべてキーボードで操作できます。 |
| **テキストを直す** | 聞きながら修正し、名前を一括置換し、文を結合・削除し、元に戻せます。 |
| **手持ちの素材を使う** | パソコンのファイル、公開 YouTube 動画、共有された Google ドライブのファイル、直接リンク、SRT・VTT 字幕に対応します。 |

## スクリーンショット

画像の中の動画、文字起こし、回答は、このプロジェクトのために用意したサンプルです。画面は英語版です。

| ライブラリ | 閲覧ビュー |
|---|---|
| ![ライブラリ](../images/library.png) | ![閲覧ビュー](../images/read.png) |
| **時刻付きの回答** | **動画の追加** |
| ![時刻付きの回答](../images/ask.png) | ![動画の追加](../images/add.png) |

![すべてを検索](../images/search.png)

## はじめに

Synaplex には 3 つの使い方があります。機能は同じで、どれも自分のパソコンで動きます。

| 種類 | 開く場所 | 必要なもの |
|---|---|---|
| **Windows アプリ** | 専用のウィンドウ | Windows 10 または 11（64 ビット）。ほかはすべて含まれています |
| **Mac アプリ** | 専用のウィンドウ | macOS 13.5 以降、Apple シリコン。ほかはすべて含まれています |
| **Web 版** | ブラウザ（macOS、Windows、Linux） | [Node.js](https://nodejs.org) 24 以降と [ffmpeg](https://ffmpeg.org) |

### Windows アプリ

[最新リリース](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest)から `Synaplex-Setup-<バージョン>-x64.exe` をダウンロードして開きます。管理者権限は不要で、Node.js と ffmpeg も含まれています。ライブラリは `%LOCALAPPDATA%\Synaplex\data` にあり、更新やアンインストールをしても残ります。

> インストーラーにはコード署名がないため、Windows SmartScreen の警告が出ることがあります。**詳細情報 → 実行** を選んでください。変更のたびに Windows のテスト環境で自動的にインストールと起動を確認していますが、実際のパソコンで使った人はまだ多くありません。問題があれば [issue でお知らせください](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/issues)。

### Mac アプリ

[最新リリース](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest)から `Synaplex-Mac-<バージョン>-arm64.dmg` をダウンロードして開き、**知萃** を Applications にドラッグします。Node.js と ffmpeg も含まれています。ライブラリは `~/Library/Application Support/Synaplex/data` にあり、アプリを更新したり削除したりしても残ります。

> Apple の公証を受けていないため、初回は macOS にブロックされます。アプリをゴミ箱に入れずにメッセージを閉じ、**システム設定 → プライバシーとセキュリティ** の一番下で **このまま開く** を選んでください。必要なのは一度だけです。Intel の Mac では、下の Web 版を使ってください。

自分でビルドした Mac アプリを使っている場合は、先に終了してください。プロジェクトの `data/` フォルダの中身をすべて上のフォルダにコピーしてから、アプリを入れ替えます。AI アシスタントとつないでいる場合は、設定からコマンドをもう一度コピーしてください。

### Web 版

ターミナルで Synaplex を起動し、ブラウザで http://localhost:4711 を開きます。使用中はターミナルを開いたままにしてください。閉じると停止します。Docker は使いません。

macOS：

```bash
brew install node ffmpeg
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
npm start
```

Windows：PowerShell を開き、必要なツールをインストールします。

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
winget install Git.Git
```

PowerShell を一度閉じて開き直し、Synaplex をダウンロードして起動します。

```powershell
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
node server/index.mjs
```

Linux：パッケージマネージャーで Node.js、ffmpeg、Git を入れ、最後の 3 行と同じコマンドを実行します。

### 初回の設定

1. アプリを開きます。Web 版では http://localhost:4711 を開きます。
2. **Settings（設定）** で [Gemini API キー](https://aistudio.google.com/apikey) を貼り付けます。Google で確認した後、macOS ではキーチェーンに、Windows では自分のアカウントだけが読めるように暗号化して保存されます。Linux では、ユーザーフォルダ内のファイル（`.config/synaplex`）に暗号化せずに保存されます。
3. **Add video（動画を追加）** を選び、リンクを貼り付けるかファイルをドロップします。

キーがなくても、動画の再生、メモ、字幕ファイルの読み込みはできます。

## アップデート

Synaplex は週に一度、新しいバージョンを確認します。**Settings → Updates（設定 → 更新）** からいつでも手動で確認できます。ボタンを押すまでインストールはされません。データベースをバックアップし、コピーで新しいバージョンを試し、起動しなければ元に戻します。ライブラリはそのまま残ります。自分でコードを変更している場合、その変更を上書きすることはありません。

ダウンロード版の Mac アプリと Windows アプリは、GitHub のリリースから新しいバージョンを取得し、破損がないか確認します。Mac アプリは試しに起動してから自分自身を置き換えます。Windows アプリは Synaplex を閉じてインストーラーを開きます。

1.2.0 より前のバージョンには更新機能がありません。Synaplex のフォルダで一度だけ次を実行し、再起動してください。

```bash
git pull
```

## AI アシスタントとつなぐ

読み取り専用の MCP サーバーを内蔵しています。Claude Code、Codex、Gemini（Antigravity CLI）がライブラリを検索し、該当の時刻へのリンクを示せます。各ツールのコマンドは設定画面にあります。アシスタントは内容の変更や削除ができません。

## キーボード操作

| キー | 動作 |
|---|---|
| `Space` | 再生・一時停止 |
| `←` `→` | 5 秒戻る・進む。`Shift` を押すと前後の章 |
| `↑` `↓` | 前の文・次の文 |
| `R` | この文を繰り返す。`+` と `-` で範囲を変更 |
| `,` `.` | 遅く・速く |
| `V` | 二言語・原文・翻訳を切り替え |
| `N` | 一時停止してメモを書く |
| `E` | 閲覧ビュー |
| `/` | ライブラリを検索 |
| `?` | すべてのショートカットを表示 |

## プライバシーと費用

- ライブラリは自分のパソコンに保存されます。Web 版は `data/` フォルダ、Mac アプリは `~/Library/Application Support/Synaplex/data`、Windows アプリは `%LOCALAPPDATA%\Synaplex\data` です。このフォルダをバックアップすれば、API キー以外のすべてを保存できます。
- 動画を分析するとき、Google には音声と圧縮した動画が送られます。YouTube の場合はリンクだけです。翻訳と質問ではタイトルと文字起こしが送られ、質問では最近の会話も送られます。メモとタグは Google に送られません。
- 無料枠の Gemini キーでは、送信した内容を Google が製品の改善に使うことがあります。[Gemini API の規約](https://ai.google.dev/gemini-api/terms) を確認してください。
- 週に一度の更新確認では GitHub にだけ接続し、ライブラリの内容は送りません。設定でオフにできます。
- 利用料は自分のキーに請求されます。あるテストでは、50 分の講義の処理に Gemini Helium で約 90 秒、約 350,000 トークンかかりました。
- **公開サーバーには置かないでください。** ログイン機能がなく、自分のパソコンからの接続だけを受け付けます。

AI の出力は間違うことがあります。引用する前に時刻をクリックして元の動画を確認してください。利用する権利のある動画だけを使ってください。

## 開発

```bash
npm test
```

テストは偽の Gemini サーバーを使うため、キーも費用も不要です。サーバーは素の Node.js、画面は素の JavaScript で、ビルド作業はありません。設計の記録は [docs/DESIGN.md](../DESIGN.md)（繁体字中国語）にあります。

Windows インストーラーの作り方は [windows/README.md](../../windows/README.md)（繁体字中国語）をご覧ください。

Mac アプリをソースから作るには、`app/build.sh`（このフォルダを使い続ける版）または `app/package.sh`（配布用の版）を実行します。

## コントリビューション

**プルリクエストを歓迎します。私が開発しているこの動画学習システムを、一緒に磨いてください。**

画面の翻訳、Windows と Linux でのテスト、文字起こしの改善は特に助かります。まず [CONTRIBUTING.md](../../CONTRIBUTING.md) をご覧ください。

Windows アプリは [ottolan0728](https://github.com/ottolan0728) さんが作りました。ありがとうございます！

## ライセンス

[MIT](../../LICENSE)。Synaplex は独立したプロジェクトで、Google、YouTube、Anthropic、OpenAI とは関係ありません。
