import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import en from '../public/lang/en.js';
import { translator } from '../public/lang/format.js';
import { MODELS } from '../server/config.mjs';

const HAN = /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/;
const read = (f) => fs.readFileSync(f, 'utf8');
const list = (dir, ext) => fs.readdirSync(dir).filter((f) => f.endsWith(ext)).map((f) => `${dir}/${f}`);
/* 不翻譯的檔案：給 AI 看的指示、AI 助理連線、資料庫和對照表本身 */
const SKIP = new Set(['server/prompts.mjs', 'server/mcp.mjs', 'server/db.mjs', 'server/config.mjs', 'server/i18n.mjs', 'public/lib/i18n.js']);
const files = ['public/app.js', ...list('public/lib', '.js'), ...list('public/views', '.js'), ...list('server', '.mjs')].filter((f) => !SKIP.has(f));

/** 找出程式裡的每段文字：回傳 L`…` 的中文原句，以及沒有標記的中文。 */
function scan(src) {
  const keys = []; const loose = []; let i = 0;
  function template(tagged) { // i 停在開頭反引號之後
    let key = ''; let n = 0;
    while (src[i] !== '`') {
      if (src[i] === '\\') { key += src[i + 1] === 'n' ? '\n' : src[i + 1]; i += 2; }
      else if (src.startsWith('${', i)) { i += 2; key += `{${n}}`; n += 1; code('}'); } else { key += src[i]; i += 1; }
    }
    i += 1; if (tagged) keys.push(key); else if (HAN.test(key)) loose.push(key);
  }
  function code(end) {
    let depth = 0; let last = '';
    while (i < src.length) {
      const c = src[i];
      if (c === end && depth === 0) { i += 1; return; }
      if (src.startsWith('//', i)) { i = (src.indexOf('\n', i) + 1 || src.length + 1) - 1; continue; }
      if (src.startsWith('/*', i)) { i = src.indexOf('*/', i) + 2; continue; }
      if (c === '`') { const tagged = src[i - 1] === 'L' && !/[\w$]/.test(src[i - 2]); i += 1; template(tagged); last = '`'; continue; }
      if (c === "'" || c === '"') { let s = ''; i += 1; while (src[i] !== c) { if (src[i] === '\\') { s += src[i + 1]; i += 2; } else { s += src[i]; i += 1; } } i += 1; if (HAN.test(s)) loose.push(s); last = c; continue; }
      if (c === '/' && /[=(,:!&|?{};[\n]|^$/.test(last)) { let box = false; i += 1; while (src[i] !== '/' || box) { if (src[i] === '\\') i += 1; else if (src[i] === '[') box = true; else if (src[i] === ']') box = false; i += 1; } i += 1; last = '/'; continue; }
      if (c === '{') depth += 1; if (c === '}') depth -= 1;
      if (!/\s/.test(c)) last = c;
      i += 1;
    }
  }
  code(null); return { keys, loose };
}

test('介面上的每句中文都有英文，而且填入的位置一致', () => {
  let count = 0; const used = new Set(); const missing = [];
  for (const f of files) for (const k of scan(read(f)).keys) { used.add(k); count += 1; if (HAN.test(k) && !(k in en)) missing.push(`${f}: ${k}`); }
  assert.ok(count > 500, `只掃到 ${count} 句，掃描方式可能壞了`);
  for (const m of MODELS) { used.add(m.note); if (!(m.note in en)) missing.push(m.note); }
  for (const [, k] of read('public/index.html').matchAll(/(?:content="|>)([^"<>]*[\u4e00-\u9fff][^"<>]*)(?=["<])/g)) { used.add(k); if (!(k in en)) missing.push(`index.html: ${k}`); }
  assert.deepEqual(missing, []);
  assert.deepEqual(Object.keys(en).filter((k) => !used.has(k)), [], '對照表裡有已經沒用到的句子');
  const slots = (s) => (s.match(/\{\d+\}/g) ?? []).sort().join();
  for (const [k, v] of Object.entries(en)) { assert.equal(slots(v), slots(k), k); assert.ok(!HAN.test(v), `英文裡還有中文：${v}`); }
});

test('沒有漏掉標記的中文', () => {
  const allowed = new Set(['中文', '知萃', '知萃.app', '/Applications/知萃.app']); // 切換按鈕、App 的檔名和位置
  const loose = files.flatMap((f) => scan(read(f)).loose.filter((s) => !allowed.has(s)).map((s) => `${f}: ${s}`));
  // 聽打和翻譯的指示是給 Gemini 看的，不跟著介面語言
  assert.deepEqual(loose.filter((s) => !s.startsWith('server/pipeline.mjs')), []);
});

test('Mac App 的每句中文都有英文', () => {
  const table = read('app/language.swift'); const known = new Set([...table.matchAll(/^ {4}"((?:[^"\\]|\\.)*)": "/gm)].map((m) => m[1]));
  const used = new Set(['app/main.swift', 'app/window.swift'].flatMap((f) => [...read(f).matchAll(/\bL\("((?:[^"\\]|\\.)*)"\)/g)].map((m) => m[1])));
  assert.ok(used.size > 40); assert.deepEqual([...used].filter((k) => !known.has(k)), []); assert.deepEqual([...known].filter((k) => !used.has(k)), []);
});

test('Windows App 的每句中文都有英文，也沒有漏掉標記', () => {
  const code = read('windows/Program.cs').replace(/^\s*\/\/.*$/gm, '').replace(/ \/\/ .*$/gm, '');
  const known = new Set([...read('windows/Language.cs').matchAll(/^\s+\["((?:[^"\\]|\\.)*)"\] = "/gm)].map((m) => m[1]));
  const used = new Set([...code.matchAll(/\bL\("((?:[^"\\]|\\.)*)"\)/g)].map((m) => m[1]));
  assert.ok(used.size > 35); assert.deepEqual([...used].filter((k) => !known.has(k)), []); assert.deepEqual([...known].filter((k) => !used.has(k)), []);
  const loose = [...code.matchAll(/(\bL\()?"((?:[^"\\]|\\.)*)"/g)].filter((m) => !m[1] && HAN.test(m[2])).map((m) => m[2]);
  assert.deepEqual(loose, ['語言 Language', '知萃 Synaplex ']); // 兩種文字並列
});

test('填入內容時不會把內容裡的符號再換一次；查不到就顯示中文', () => {
  const L = translator(() => ({ '有 {0} 句，共 {1}': '{1} in total, {0} lines' })); const [a, b] = ['{1}', '$&'];
  assert.equal(L`有 ${a} 句，共 ${b}`, '$& in total, {1} lines'); assert.equal(L`沒有翻譯 ${1}`, '沒有翻譯 1');
});
