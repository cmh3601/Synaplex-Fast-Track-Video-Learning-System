# Contributing to Synaplex 知萃

**Pull requests are welcome. Help me refine the video learning system I am building.**

**歡迎大家提出 PR，精進我開發的影音系統。**

## Before you start

- For a small fix, open a pull request directly.
- For a new feature, open an issue first so we can agree on the approach.
- Synaplex is a personal, local tool for dense learning and retrieval. A good feature helps people read faster or find things again. Accounts, billing and public hosting are out of scope.

## Making a change

1. Fork the repository and create a branch.
2. Run `npm start` to try your change and `npm test` to check it. Tests use a fake Gemini server and need no API key.
3. Add a test when you change behaviour. Interface text is written in Traditional Chinese in the code, with English in `public/lang/en.js` (`app/language.swift` and `windows/Language.cs` for the apps); add both.
4. Leave the version in `package.json` alone. I raise it when I publish, because installed copies offer an update when it goes up.
5. Describe what changed and why. Add a screenshot for interface changes.

The server and the interface have no third-party packages, and I would like to keep it that way. The only one is Microsoft's WebView2, used by the Windows app. Please ask before adding another.

## Protect private data

Never include API keys, your `data/` folder, private video titles, transcripts or notes in an issue, a screenshot or a commit. Use a video you made yourself for screenshots.

## 中文說明

- 小修正可以直接提出 PR；新功能請先開 issue 討論做法。
- 改好後請執行 `npm test`。測試使用假的 Gemini，不需要 API key，也不會產生費用。
- 請不要在 issue、截圖或提交紀錄裡放入 API key、`data/` 資料夾、私人影片的標題、逐字稿或筆記。
- 用中文或英文都可以。

By contributing, you agree that your work is released under the [MIT License](LICENSE).
