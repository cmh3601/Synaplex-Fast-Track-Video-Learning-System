import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.SYNAPLEX_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'synaplex-cues-'));
const { tidyCues, tidyAnalysis, detect, toLocal } = await import('../server/pipeline.mjs');

test('太碎的句子會接回去，講完的句子不會黏在一起', () => {
  const out = tidyCues([
    { t: '00:00', text: '大家好，今天要談的是' }, { t: '00:02', text: '間隔效應。' }, { t: '00:04', text: '同樣讀60分鐘，' },
    { t: '00:05', text: '分成三天讀，' }, { t: '00:06', text: '會比一次讀完記得更久。' },
  ], 50);
  assert.deepEqual(out, [{ t: 0, text: '大家好，今天要談的是間隔效應。' }, { t: 4, text: '同樣讀60分鐘，分成三天讀，會比一次讀完記得更久。' }]);
  assert.equal(tidyCues([{ t: '00:01', text: 'spacing works,' }, { t: '00:03', text: 'and it lasts.' }], 9)[0].text, 'spacing works, and it lasts.');
});

test('時間倒退、超出範圍或同一秒的句子都會整理好', () => {
  const out = tidyCues([{ t: '00:08', text: '第一句。' }, { t: '00:05', text: '第二句。' }, { t: '09:00', text: '第三句。' }, { t: '壞掉', text: '第四句。' }, { t: '00:09', text: ' ' }], 20);
  assert.equal(out.length, 4);
  assert.ok(out.every((c, i) => c.t <= 20 && (!i || c.t >= out[i - 1].t)));
});

test('導讀會丟掉超出影片長度或缺欄位的項目', () => {
  const a = tidyAnalysis({ thesis: 'x', summary: 'y', chapters: [{ t: '00:03', title: '甲', summary: '乙' }, { t: '9:00:00', title: '丙', summary: '丁' }], points: [{ t: '00:04' }], terms: null, questions: ['問'] }, 60);
  assert.deepEqual(a.chapters, [{ t: 0, title: '甲', summary: '乙' }]);
  assert.deepEqual([a.points, a.terms, a.questions], [[], [], ['問']]);
});

test('分辨語言；切段時間不論絕對或相對都能換算', () => {
  assert.deepEqual(['今天談間隔效應', '今日は学習について話します', '오늘은 학습', 'Spacing works well', '這個 API 叫 Gemini Live'].map(detect), ['zh', 'ja', 'ko', 'en', 'zh']);
  assert.deepEqual(toLocal([{ t: '08:05' }, { t: '09:00' }], 480).map((c) => c.t), [5, 60]);
  assert.deepEqual(toLocal([{ t: '00:05' }], 480), [{ t: '00:05' }]);
  // 第二段可能比起點還長，相對時間也會超過 480 秒，不能誤當成絕對時間
  const relative = [{ t: '00:05' }, { t: '04:00' }, { t: '08:30' }];
  assert.deepEqual(toLocal(relative, 480), relative);
  const late = [{ t: '00:10' }, { t: '08:10' }, { t: '08:20' }];
  assert.deepEqual(toLocal(late, 480), late);
  assert.deepEqual(toLocal([{ t: '08:05' }, { t: '12:00' }, { t: '16:55' }], 480).map((c) => c.t), [5, 240, 535]);
});

test('讀得懂 SRT、VTT、舊編碼與雙語字幕', async () => {
  const { decode, parseSubtitles, splitBilingual } = await import('../server/subtitles.mjs');
  const srt = '\ufeff1\r\n00:00:01,000 --> 00:00:03,500\r\n<i>Spacing works</i>\r\n間隔有效\r\n2\r\n00:00:04,000 --> 00:00:06,000\r\n{\\an8}It lasts\r\nlonger\r\n記得更久\r\n';
  assert.deepEqual(splitBilingual(parseSubtitles(srt)), [{ t: 1, e: 3.5, text: 'Spacing works', tr: '間隔有效' }, { t: 4, e: 6, text: 'It lasts longer', tr: '記得更久' }]);
  const vtt = 'WEBVTT\n\nNOTE 說明\n\nintro\n00:01.200 --> 00:02.000 align:start\n<v 講者>你好 &amp; 歡迎</v>\n\n01:00:00.000 --> 01:00:01.000\n2024\n';
  assert.deepEqual(splitBilingual(parseSubtitles(vtt)).map((c) => [c.t, c.text, c.tr]), [[1.2, '你好 & 歡迎', null], [3600, '2024', null]]);
  assert.equal(decode(Buffer.from([0xa4, 0xa4, 0xa4, 0xe5])), '中文'); // Big5
  assert.equal(decode(Buffer.from('\ufeff中文', 'utf16le')).replace('\ufeff', ''), '中文');
  assert.deepEqual(parseSubtitles('這不是字幕檔'), []);
  const mixed = [['Spacing works.', '間隔有效。'], ['It lasts longer.', '記得更久。'], ['OK.', "Let's continue."], ['OK.', '好。']].map((l, i) => ({ t: i, e: i + 1, lines: l }));
  assert.deepEqual(splitBilingual(mixed).map((c) => [c.text, c.tr]), [['Spacing works.', '間隔有效。'], ['It lasts longer.', '記得更久。'], ["OK. Let's continue.", null], ['OK.', '好。']]);
});

test('簡單的 LaTeX 會變成一般符號，金額不受影響', async () => {
  globalThis.document ??= {};
  const { plainMath } = await import('../public/lib/markdown.js');
  assert.equal(plainMath('讓 $L$ 最小的 $w^*$ 與 $b^{*}$'), '讓 L 最小的 w* 與 b*');
  assert.equal(plainMath('$y = b + w \\cdot x_1$，$\\frac{\\partial L}{\\partial w}$'), 'y = b + w · x₁，∂ L/∂ w');
  assert.equal(plainMath('從 $5 漲到 $10'), '從 $5 漲到 $10');
});

test('整段沒有標點時會被發現，正常的不會誤判', async () => {
  const { lacksPunctuation } = await import('../server/pipeline.mjs');
  const make = (t, n) => Array.from({ length: n }, () => ({ text: t }));
  assert.equal(lacksPunctuation(make('我們算出來的結果跟猜測蠻接近的', 8)), true);
  assert.equal(lacksPunctuation(make('我們算出來的結果，跟猜測蠻接近的。', 8)), false);
  assert.equal(lacksPunctuation(make('對', 8)), false);
  assert.equal(lacksPunctuation([]), false);
});
