import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { TEST_KEY, startMock } from './mock-gemini.mjs';

const PORT = 4788;
const base = `http://127.0.0.1:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'synaplex-test-'));
const SERVICE = `Synaplex test ${process.pid}`;
// 每個系統都測自己真正的金鑰存放方式（鑰匙圈、DPAPI、檔案），只換成測試用的名稱和資料夾
const env = { ...process.env, SYNAPLEX_PORT: String(PORT), SYNAPLEX_DATA: path.join(tmp, 'data'), SYNAPLEX_KEYCHAIN_SERVICE: SERVICE, XDG_CONFIG_HOME: path.join(tmp, 'config'), APPDATA: path.join(tmp, 'config'), SYNAPLEX_CONTROL: 'stdin' };
let mock; let server; let id; let logs = '';

const api = async (method, url, body, headers = {}) => {
  // connection: close 避免重啟伺服器後 fetch 重用已斷開的連線（EPIPE）。
  const res = await fetch(base + url, { method, headers: { 'x-synaplex': '1', connection: 'close', ...headers }, body: body && !Buffer.isBuffer(body) ? JSON.stringify(body) : body });
  const type = res.headers.get('content-type') ?? '';
  return { status: res.status, headers: res.headers, data: type.includes('json') ? await res.json() : await res.text() };
};
const boot = async () => {
  server = spawn(process.execPath, ['server/index.mjs'], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  server.stderr.on('data', (d) => { logs += d; });
  await new Promise((resolve) => { server.stdout.on('data', (d) => { logs += d; resolve(); }); });
};
// 和 Windows App 一樣，在標準輸入寫 shutdown 請伺服器正常結束，逾時才強制結束。
const halt = () => new Promise((resolve) => {
  const timer = setTimeout(() => server.kill(), 6000);
  server.once('exit', () => { clearTimeout(timer); resolve(); });
  server.stdin.write('shutdown\n');
});
const until = async (vid, ...states) => {
  for (let i = 0; i < 300; i += 1) {
    const { data } = await api('GET', `/api/videos/${vid}`);
    if (states.includes(data.status)) return data;
    await new Promise((r) => { setTimeout(r, 100); });
  }
  throw new Error('等太久');
};
const upload = async (file) => (await api('POST', '/api/videos', fs.readFileSync(file), { 'x-filename': encodeURIComponent(path.basename(file)) })).data;
const clip = (name, args) => { const f = path.join(tmp, name); execFileSync('ffmpeg', ['-v', 'error', '-y', ...args, f]); return f; };

before(async () => {
  mock = await startMock({ fixture: 'test/fixture.json' });
  env.SYNAPLEX_GEMINI_BASE = mock.base;
  env.SYNAPLEX_LINK_BASE = mock.base;
  await boot();
});
after(async () => {
  await api('DELETE', '/api/key').catch(() => {});
  await halt(); mock.close();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
});

test('第一次打開依瀏覽器決定語言，之後可以切換，錯誤訊息和網頁一起換', async () => {
  const open = async (language) => (await fetch(`${base}/settings`, { headers: { 'accept-language': language } })).text();
  assert.match(await open('en-US,en;q=0.9'), /<html lang="en">[\s\S]*Skip to main content/);
  assert.equal((await api('GET', '/api/state')).data.lang, 'en');
  assert.match((await api('GET', '/api/state')).data.models[0].note, /^Fastest/);
  assert.equal((await api('GET', '/api/videos/0000000000000000')).data.error, 'This video could not be found');
  assert.match(await open('zh-TW'), /<html lang="en">/, '選過之後不再看瀏覽器');
  assert.equal((await api('POST', '/api/lang', { lang: 'fr' })).status, 400);
  assert.deepEqual((await api('POST', '/api/lang', { lang: 'zh' })).data, { lang: 'zh' });
  assert.match(await open('en'), /<html lang="zh-Hant-TW">[\s\S]*跳到主要內容/);
  assert.equal((await api('GET', '/api/videos/0000000000000000')).data.error, '找不到這支影片');
});

test('沒有金鑰時也能放入影片並播放', async () => {
  const f = clip('測試影片.mp4', ['-f', 'lavfi', '-i', 'testsrc=s=320x180:d=70', '-f', 'lavfi', '-i', 'sine=300:d=70', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest']);
  id = (await upload(f)).id;
  const v = await until(id, 'needs_key', 'failed');
  assert.equal(v.status, 'needs_key');
  assert.equal(v.title, '測試影片');
  assert.ok(v.playable && v.wave.length === 720);
  assert.equal(mock.log.interactions.length, 0);
  const part = await fetch(`${base}/api/videos/${id}/media`, { headers: { range: 'bytes=0-99' } });
  assert.equal(part.status, 206);
  assert.equal((await part.arrayBuffer()).byteLength, 100);
});

test('無效的金鑰會被擋下，有效的才儲存，而且不會再傳回瀏覽器', async () => {
  const wrong = await api('POST', '/api/key', { key: 'wrong-key-wrong-key-wrong' });
  assert.equal(wrong.status, 502);
  assert.match(wrong.data.error, /API key 無效/);
  assert.ok(!JSON.stringify(wrong.data).includes('wrong-key-wrong-key-wrong'));
  assert.equal((await api('GET', '/api/state')).data.key.configured, false);
  const ok = await api('POST', '/api/key', { key: TEST_KEY });
  assert.deepEqual([ok.data.configured, ok.data.last4, ok.data.store], [true, '0001', { darwin: 'keychain', win32: 'dpapi' }[process.platform] ?? 'file']);
  for (const url of ['/api/state', '/api/videos', `/api/videos/${id}`]) assert.ok(!JSON.stringify((await api('GET', url)).data).includes(TEST_KEY));
});

test('完整分析：逐字稿、章節、用量，且不要求 Google 保存內容', async () => {
  mock.log.fail.push(503); // 第一次暫時失敗，應該自動重試，並讓畫面知道
  await api('POST', `/api/videos/${id}/analyze`, {});
  await new Promise((r) => { setTimeout(r, 800); });
  assert.match((await api('GET', `/api/videos/${id}`)).data.detail, /塞車，第 1 次重試/);
  const v = await until(id, 'ready', 'failed');
  assert.equal(v.status, 'ready', v.error);
  assert.equal(v.cues.length, 11);
  assert.ok(v.cues.every((c, i) => !i || c.t >= v.cues[i - 1].t));
  assert.equal(v.analysis.chapters[0].t, 0);
  assert.equal(v.usage.total, 3000);
  assert.ok(mock.log.interactions.every((b) => b.store === false && b.stream === true && b.generation_config.thinking_level));
  assert.deepEqual(mock.log.interactions.at(-1).input.map((x) => x.type), ['video', 'text']);
  assert.ok(!JSON.stringify(v).includes('不該出現在結果裡'));
  assert.equal((await api('GET', `/api/videos/${id}/chapter/0`)).status, 200);
});

test('問答會串流、附上畫面並保存對話', async () => {
  const r = await api('POST', `/api/videos/${id}/ask`, { question: '為什麼要間隔？', t: 12, frame: true });
  const ev = r.data.trim().split('\n\n').map((l) => JSON.parse(l.slice(6)));
  assert.ok(ev.filter((e) => e.text).length > 1 && ev.at(-1).done);
  assert.deepEqual(mock.log.interactions.at(-1).input.map((x) => x.type), ['image', 'text']);
  assert.equal((await api('GET', `/api/videos/${id}`)).data.messages.length, 2);
});

test('免費方案不能用的模型會直接說明，不浪費時間重試', async () => {
  mock.log.fail.push({ code: 429, message: 'Rate limit exceeded (limit: 0 input tokens per minute on Free Tier).' });
  const before = mock.log.interactions.length;
  const r = await api('POST', `/api/videos/${id}/ask`, { question: '測試', t: 0 });
  assert.match(r.data, /免費方案，不能使用這個模型/);
  assert.equal(mock.log.interactions.length, before + 1);
});

test('筆記、標籤、搜尋、匯出', async () => {
  await api('POST', `/api/videos/${id}/notes`, { t: 9999, text: '100% 要<b>複習</b>' });
  await api('PATCH', `/api/videos/${id}`, { title: '間隔 / 效應', tags: ['學習法', '學習法', '心理學'] });
  const v = (await api('GET', `/api/videos/${id}`)).data;
  assert.equal(v.notes[0].t, v.duration);
  assert.equal(v.tags.length, 2);
  const hit = async (q) => (await api('GET', `/api/search?q=${encodeURIComponent(q)}`)).data;
  assert.ok((await hit('回想'))[0].hits.length > 1); // 兩個字的中文詞也要找得到
  assert.equal((await hit('100%'))[0].hits[0].type, 'note');
  assert.equal((await hit('_')).length, 0);
  const srt = await api('GET', `/api/videos/${id}/export.srt`);
  assert.match(srt.data, /^1\n00:00:00,000 --> 00:00:0\d,\d{3}\n/);
  const md = await api('GET', `/api/videos/${id}/export.md`);
  assert.match(md.data, /## 章節[\s\S]*## 我的筆記[\s\S]*## 逐字稿/);
  assert.match(md.headers.get('content-disposition'), /_/);
});

test('長音檔會在安靜處切段，合併後時間連續', async () => {
  // 25 分鐘，每 60 秒的最後 2 秒是靜音，切點應該落在靜音裡
  const f = clip('長錄音.mp3', ['-f', 'lavfi', '-i', "aevalsrc='if(lt(mod(t,60),58),0.3*sin(2*PI*220*t),0)':s=8000:d=1500", '-b:a', '16k']);
  const before = mock.log.interactions.length;
  const v = await until((await upload(f)).id, 'ready', 'failed');
  assert.equal(v.status, 'ready', v.error);
  const audio = mock.log.interactions.slice(before).filter((b) => b.input[0].type === 'audio');
  assert.equal(audio.length, 3);
  const starts = v.cues.filter((c) => c.text.startsWith('大家好')).map((c) => c.t);
  assert.equal(starts.length, 3);
  assert.ok(starts.slice(1).every((t) => t % 60 >= 58), `切點 ${starts}`);
  assert.ok(v.cues.every((c, i) => c.e > c.t && (!i || c.t >= v.cues[i - 1].t)) && v.cues.at(-1).e <= 1500);
  await api('DELETE', `/api/videos/${v.id}`);
});

test('YouTube：不下載、分段讀網址、翻譯補漏、時間換算正確', async () => {
  const before = mock.log.interactions.length;
  const r = await api('POST', '/api/links', { url: 'https://youtu.be/abcdefghijk?si=x', duration: 1200, options: { translate: 'en', ocr: true } });
  assert.equal(r.status, 201, r.data.error);
  const v = await until(r.data.id, 'ready', 'failed');
  assert.equal(v.status, 'ready', v.error);
  assert.deepEqual([v.title, v.kind, v.link.author], ['測試講座', 'youtube', '測試頻道']);
  const parts = mock.log.interactions.slice(before).filter((b) => b.response_format?.schema.properties.cues);
  assert.deepEqual(parts.map((b) => b.input[0].processing.start_offset).sort(), ['0s', '480s', '960s']);
  assert.ok(parts.every((b) => b.input[0].uri === 'https://www.youtube.com/watch?v=abcdefghijk' && b.input[0].resolution === 'high'));
  assert.deepEqual(v.cues.filter((c) => c.text.startsWith('大家好')).map((c) => c.t), [0, 480, 960]);
  assert.ok(v.cues.every((c, i) => c.tr === `EN ${i}`), '每一句都有自己的譯文');
  assert.ok(v.wave.some((x) => x > 0));
  assert.match((await api('GET', `/api/videos/${v.id}/export.srt?mode=both`)).data, /間隔效應。\nEN 0\n/);
  await api('POST', `/api/videos/${v.id}/ask`, { question: '這張圖？', t: 30, frame: true });
  assert.equal(mock.log.interactions.at(-1).input[0].processing.start_offset, '29s');
  const again = await api('POST', '/api/links', { url: 'https://www.youtube.com/watch?v=abcdefghijk&list=zz', duration: 1200 });
  assert.deepEqual([again.data.existing, again.data.id], [true, v.id]);
  await api('DELETE', `/api/videos/${v.id}`);
});

test('雲端硬碟：保留原檔名；先放著時不使用 Gemini；翻譯不會重做導讀', async () => {
  mock.log.file = fs.readFileSync(clip('直拍.mp4', ['-f', 'lavfi', '-i', 'testsrc=s=180x320:d=4', '-f', 'lavfi', '-i', 'sine=300:d=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest']));
  const before = mock.log.interactions.length;
  const url = 'https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view?usp=sharing';
  const { data } = await api('POST', '/api/links', { url, options: { hold: true, wide: true } });
  let v = await until(data.id, 'hold', 'failed');
  assert.deepEqual([v.status, v.title, mock.log.interactions.length], ['hold', '雲端課程', before]);
  const out = path.join(tmp, 'wide.mp4');
  fs.writeFileSync(out, Buffer.from(await (await fetch(`${base}/api/videos/${v.id}/media`)).arrayBuffer()));
  const [w, h] = String(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', out])).split(',').map(Number);
  assert.ok(Math.abs(w / h - 16 / 9) < 0.01, `${w}x${h}`);
  await api('POST', `/api/videos/${v.id}/analyze`, { resume: true });
  v = await until(v.id, 'ready', 'failed');
  assert.equal(v.status, 'ready', v.error);
  const { at } = v.analysis;
  await api('POST', `/api/videos/${v.id}/translate`, { to: 'en' });
  await new Promise((r) => { setTimeout(r, 100); });
  v = await until(v.id, 'ready', 'failed');
  assert.ok(v.cues.every((c) => c.tr) && v.analysis.at === at);
  await api('DELETE', `/api/videos/${v.id}`);
});

test('不能用的網址會說明原因', async () => {
  const say = async (url, extra) => { const r = await api('POST', '/api/links', { url, duration: 60, ...extra }); return r.status === 201 ? (await until(r.data.id, 'failed')).error : r.data.error; };
  assert.match(await say('youtube'), /完整的網址/);
  assert.match(await say('https://www.youtube.com/@channel'), /不是單支影片/);
  assert.match(await say('https://youtu.be/private0000'), /只有公開影片/);
  assert.match(await say('https://youtu.be/abcdefghijk', { duration: 0 }), /讀不到這支影片的長度/);
  assert.match(await say('https://drive.google.com/drive/folders/1AbCdEfGhIj'), /資料夾/);
  assert.match(await say('https://drive.google.com/file/d/notshared00/view'), /知道連結的任何人/);
  assert.match(await say('http://192.168.1.1/a.mp4'), /區域網路/);
  assert.match(await say('http://[::ffff:127.0.0.1]/a.mp4'), /區域網路/);
  assert.match(await say(`${mock.base}/away`), /區域網路/);
  assert.match(await say(`http://localhost:${new URL(mock.base).port}/download/a.mp4`), /區域網路/); // 網域名稱在連線當下解析到本機
  assert.match(await say('file:///etc/passwd'), /http/);
});

test('載入字幕、校正、復原、多詞檢索都不使用 Gemini', async () => {
  const f = clip('自備字幕.mp4', ['-f', 'lavfi', '-i', 'testsrc=s=160x90:d=20', '-f', 'lavfi', '-i', 'sine=300:d=20', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest']);
  const before = mock.log.interactions.length;
  const { data } = await api('POST', '/api/videos', fs.readFileSync(f), { 'x-filename': encodeURIComponent('自備字幕.mp4'), 'x-options': encodeURIComponent('{"hold":true}') });
  const u = `/api/videos/${data.id}`;
  await until(data.id, 'hold', 'failed');
  const srt = (rows) => Buffer.from(rows.map(([a, b, t], i) => `${i + 1}\n00:00:${a},000 --> 00:00:${b},000\n${t}\n`).join('\n'));
  let r = await api('POST', `${u}/subtitles`, srt([['01', '04', '程佩瑜談記憶鞏固'], ['04', '08', '要靠睡眠'], ['09', '12', '程佩瑜的實驗']]));
  assert.deepEqual([r.status, r.data.count, r.data.undo], [200, 3, '載入字幕'], r.data.error);
  r = await api('POST', `${u}/cues/replace`, { find: '程佩瑜', to: '程沛瑜' });
  assert.equal(r.data.count, 2);
  assert.equal((await api('POST', `${u}/cues/undo`)).data.cues[0].text, '程佩瑜談記憶鞏固');
  r = await api('PATCH', `${u}/cues/1`, { text: '要靠\n充足睡眠' });
  assert.equal(r.data.cues[1].text, '要靠 充足睡眠');
  r = await api('POST', `${u}/subtitles`, srt([['01', '03', 'Memory consolidation'], ['05', '07', 'needs sleep']]), { 'x-as': 'tr' });
  assert.deepEqual(r.data.cues.map((c) => c.tr), ['Memory consolidation', 'needs sleep', null]);
  const hit = async (q) => (await api('GET', `/api/search?q=${encodeURIComponent(q)}`)).data.find((x) => x.id === data.id)?.hits ?? [];
  assert.deepEqual((await hit('鞏固 睡眠')).map((h) => h.t), [1]); // 兩個詞分散在相鄰兩句
  assert.equal((await hit('鞏固 實驗')).length, 0);
  assert.equal((await hit('needs SLEEP')).length, 1);
  assert.equal((await hit('"needs memory"')).length, 0);
  r = await api('POST', `${u}/cues/1/merge`);
  assert.deepEqual([r.data.cues.length, r.data.cues[0].text, r.data.cues[0].e], [2, '程佩瑜談記憶鞏固要靠 充足睡眠', 8]);
  assert.equal((await api('POST', `${u}/cues/0/merge`)).status, 400);
  assert.equal((await api('DELETE', `${u}/cues/1`)).data.cues.length, 1);
  assert.match((await api('POST', `${u}/subtitles`, Buffer.from('hello'))).data.error, /SRT 或 VTT/);
  assert.equal(mock.log.interactions.length, before);
  await api('DELETE', u);
});

/** 用一條標準輸入輸出連線跟 MCP Server 對話。 */
async function mcp(messages) {
  const p = spawn(process.execPath, ['server/mcp.mjs'], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', (d) => { out += d; });
  const want = messages.filter((m) => m.id !== undefined).length;
  for (const m of messages) p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
  for (let i = 0; i < 100 && out.split('\n').length - 1 < want; i += 1) await new Promise((r) => { setTimeout(r, 50); });
  p.stdin.end(); await new Promise((r) => { p.once('exit', r); });
  return Object.fromEntries(out.trim().split('\n').map((l) => JSON.parse(l)).map((m) => [m.id, m]));
}

test('MCP：新舊協定都能連，五個工具都有內容，而且真的只能讀', async () => {
  const call = (n, name, args, extra) => ({ id: n, method: 'tools/call', params: { name, arguments: args, ...extra } });
  const modern = { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } };
  await api('POST', `/api/videos/${id}/notes`, { t: 3, text: 'MCP 測試筆記' });
  const r = await mcp([
    { id: 1, method: 'server/discover', params: modern }, { id: 2, method: 'tools/list', params: modern }, call(3, 'list_videos', {}, modern),
    { id: 4, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '1900-01-01' } } },
    { id: 5, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } }, { method: 'notifications/initialized' },
    call(6, 'search_library', { query: '回想 答案' }), call(7, 'read_guide', { video_id: id }), call(8, 'read_transcript', { video_id: id, from: 20, to: 30 }), call(9, 'read_notes', {}),
    call(10, 'read_guide', { video_id: "x' OR 1=1" }), call(11, 'nope', {}), { id: 12, method: 'resources/list' },
  ]);
  assert.deepEqual([r[1].result.resultType, r[1].result.supportedVersions[0]], ['complete', '2026-07-28']);
  assert.ok(r[2].result.tools.length === 5 && r[2].result.tools.every((t) => t.annotations.readOnlyHint && !t.run) && r[2].result.ttlMs);
  assert.equal(r[3].result.resultType, 'complete');
  assert.match(r[3].result.content[0].text, new RegExp(id));
  assert.equal(r[4].error.code, -32022);
  assert.equal(r[5].result.protocolVersion, '2025-06-18');
  assert.match(r[6].result.content[0].text, /逐字稿：每次只要十分鐘/);
  assert.match(r[7].result.content[0].text, /## 章節[\s\S]*\?t=0/);
  assert.ok(!/大家好/.test(r[8].result.content[0].text) && /提取練習/.test(r[8].result.content[0].text));
  assert.match(r[9].result.content[0].text, /MCP 測試筆記/);
  assert.equal(r[10].result.isError, true);
  assert.deepEqual([r[11].error.code, r[12].error.code], [-32602, -32601]);
  const write = spawn(process.execPath, ['--input-type=module', '-e', "const d = await import('./server/db.mjs'); try { d.run('DELETE FROM notes'); console.log('寫入成功'); } catch (e) { console.log(e.message); }"], { env: { ...env, SYNAPLEX_READONLY: '1' } });
  let said = ''; write.stdout.on('data', (d) => { said += d; }); await new Promise((x) => { write.once('exit', x); });
  assert.match(said, /readonly/);
});

const seconds = (n) => new Promise((r) => { setTimeout(r, n * 1000); });
const kinds = (from) => mock.log.interactions.slice(from).map((b) => { const p = b.response_format?.schema.properties; return p?.cues ? 'cues' : p?.lines ? 'lines' : p?.thesis ? 'guide' : 'ask'; });
const srtOf = (rows) => Buffer.from(rows.map(([a, b, t], i) => `${i + 1}\n00:00:${a},000 --> 00:00:${b},000\n${t}\n`).join('\n'));
const short = async (name, opts) => {
  const f = clip(`${name}.mp4`, ['-f', 'lavfi', '-i', 'testsrc=s=160x90:d=20', '-f', 'lavfi', '-i', 'sine=300:d=20', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest']);
  const { data } = await api('POST', '/api/videos', fs.readFileSync(f), { 'x-filename': encodeURIComponent(`${name}.mp4`), 'x-options': encodeURIComponent(JSON.stringify(opts ?? {})) });
  return { id: data.id, u: `/api/videos/${data.id}` };
};

test('只翻譯字幕時，不會上傳影片也不會做導讀', async () => {
  const { id: vid, u } = await short('只翻譯', { hold: true });
  await until(vid, 'hold', 'failed');
  await api('POST', `${u}/subtitles`, srtOf([['01', '04', '第一句話。'], ['04', '08', '第二句話。'], ['09', '12', '第三句話。']]));
  const [from, uploads] = [mock.log.interactions.length, mock.log.uploads.length];
  assert.match((await api('POST', `${u}/translate`, { to: 'zh' })).data.error, /本來就是這種語言/);
  // 雙語檔當譯文：短句也要取對語言，沒配到的句子留給補翻
  await api('POST', `${u}/subtitles`, srtOf([['01', '04', 'Spacing works well.'], ['04', '08', 'OK.'], ['09', '12', 'It lasts longer.']]));
  const tr = await api('POST', `${u}/subtitles`, srtOf([['01', '04', 'Spacing works well.\n間隔很有效。'], ['04', '08', 'OK.\n好。']]), { 'x-as': 'tr' });
  assert.deepEqual(tr.data.cues.map((c) => c.tr), ['間隔很有效。', '好。', null]);
  await api('POST', `${u}/subtitles`, srtOf([['01', '04', '第一句話。'], ['04', '08', '第二句話。'], ['09', '12', '第三句話。']]));
  await api('POST', `${u}/translate`, { to: 'en' });
  await seconds(0.1);
  const v = await until(vid, 'hold', 'ready', 'failed');
  assert.deepEqual([v.status, v.analysis, mock.log.uploads.length], ['hold', null, uploads]);
  assert.ok(kinds(from).every((k) => k === 'lines') && v.cues.every((c) => c.tr));
  // 換語言時漏掉太多句，就先不換；繼續只補剩下的
  mock.log.skip = 0;
  await api('POST', `${u}/translate`, { to: 'ko' }); await seconds(0.1);
  const partial = await until(vid, 'failed', 'hold', 'ready');
  assert.deepEqual([partial.status, partial.options.translate, partial.cues.map((c) => c.tr)], ['failed', 'en', v.cues.map((c) => c.tr)]);
  assert.match(partial.error, /只翻了 2 句，共 3 句/);
  mock.log.skip = null; await api('POST', `${u}/dismiss`);
  // 重新翻譯失敗時，原本的譯文要原封不動；略過後回到正常
  mock.log.fail.push(400);
  await api('POST', `${u}/translate`, { to: 'ja' });
  await seconds(0.1);
  const broken = await until(vid, 'failed', 'hold', 'ready');
  assert.deepEqual([broken.status, broken.cues.map((c) => c.tr)], ['failed', v.cues.map((c) => c.tr)]);
  assert.equal((await api('POST', `${u}/dismiss`)).data.status, 'hold');
  // 之後才開始分析，會補上導讀
  await api('POST', `${u}/analyze`, { resume: true });
  assert.ok((await until(vid, 'ready', 'failed')).analysis);
  await api('DELETE', u);
});

test('重新轉錄失敗不動舊的；成功後可復原；中斷在導讀前，接續會重做導讀', async () => {
  const { id: vid, u } = await short('重轉錄');
  const first = await until(vid, 'ready', 'failed');
  await api('PATCH', `${u}/cues/0`, { text: '我親手校正過的句子。' });
  mock.log.fail.push(400);
  await api('POST', `${u}/analyze`, { transcript: true });
  await seconds(0.1);
  let v = await until(vid, 'failed', 'ready');
  assert.deepEqual([v.status, v.cues[0].text], ['failed', '我親手校正過的句子。']);
  mock.log.fail.push(null, 400); // 轉錄成功，導讀失敗
  await api('POST', `${u}/analyze`, { resume: true });
  await seconds(0.1);
  v = await until(vid, 'failed', 'ready');
  assert.deepEqual([v.status, v.undo, v.analysis.at], ['failed', '重新轉錄', first.analysis.at]);
  assert.notEqual(v.cues[0].text, '我親手校正過的句子。');
  const from = mock.log.interactions.length;
  await api('POST', `${u}/analyze`, { resume: true });
  await seconds(0.1);
  v = await until(vid, 'failed', 'ready');
  assert.deepEqual([v.status, kinds(from)], ['ready', ['guide']]);
  assert.ok(v.analysis.at > first.analysis.at);
  assert.equal((await api('POST', `${u}/cues/undo`)).data.cues[0].text, '我親手校正過的句子。');
  // 兩個視窗：編號重排後，舊畫面送來的修改要被擋下
  const { rev } = (await api('GET', u)).data;
  assert.equal((await api('DELETE', `${u}/cues/1?rev=${rev}`)).status, 200);
  assert.equal((await api('PATCH', `${u}/cues/2?rev=${rev}`, { text: '改錯句' })).status, 409);
  assert.match((await api('POST', `${u}/subtitles`, srtOf([['55', '58', 'too late']]), { 'x-as': 'tr' })).data.error, /沒有可用的字幕|對不上/);
  await api('DELETE', u);
});

test('自己載入的譯文不會被分析蓋掉；放棄換語言後，補翻仍用原本的語言', async () => {
  // 原本指定日文，但載入的譯文是英文：補翻要跟著用英文，不能混兩種語言
  const { id: vid, u } = await short('人工譯文', { hold: true, translate: 'ja' });
  await until(vid, 'hold', 'failed');
  await api('POST', `${u}/subtitles`, srtOf([['01', '04', '第一句話。\nMy own line.'], ['04', '08', '第二句話。\nSecond one.'], ['09', '12', '第三句話。']]));
  await api('POST', `${u}/analyze`, { resume: true }); await seconds(0.1);
  let v = await until(vid, 'ready', 'failed');
  assert.deepEqual([v.status, v.cues.map((c) => c.tr)], ['ready', ['My own line.', 'Second one.', 'EN 2']]);
  mock.log.fail.push(400);
  await api('POST', `${u}/translate`, { to: 'ja' }); await seconds(0.1);
  v = await until(vid, 'failed', 'ready');
  assert.deepEqual([v.status, v.options.translate], ['failed', 'en']);
  assert.equal((await api('POST', `${u}/dismiss`)).data.status, 'ready');
  await api('DELETE', u);
});

test('第二個程式不會清掉第一個正在用的暫存檔；副檔名是 .part 的影片不會被誤刪', async () => {
  const media = path.join(tmp, 'data/media');
  const [busy, real] = ['aaaaaaaaaaaaaaaa.upload', 'bbbbbbbbbbbbbbbb.src.part'].map((f) => path.join(media, f));
  fs.writeFileSync(busy, 'x'); fs.writeFileSync(real, 'x');
  const second = spawn(process.execPath, ['server/index.mjs'], { env, stdio: 'ignore' });
  assert.equal(await new Promise((r) => { second.once('exit', r); }), 1);
  assert.ok(fs.existsSync(busy));
  const elsewhere = spawn(process.execPath, ['server/index.mjs'], { env: { ...env, SYNAPLEX_PORT: String(PORT + 1) }, stdio: 'ignore' });
  assert.equal(await new Promise((r) => { elsewhere.once('exit', r); }), 1, '換一個連接埠也不能共用同一份影片庫');
  assert.ok(fs.existsSync(busy));
  await halt(); await boot();
  assert.deepEqual([fs.existsSync(busy), fs.existsSync(real)], [false, true]);
  fs.rmSync(real);
});

test('補譯仍漏掉的句子會標成未翻，而且可以只補那幾句', async () => {
  const { id: vid, u } = await short('漏譯', { hold: true });
  await until(vid, 'hold', 'failed');
  await api('POST', `${u}/subtitles`, srtOf([['01', '04', '第一句話。'], ['04', '08', '第二句話。'], ['09', '12', '第三句話。']]));
  mock.log.skip = 2;
  await api('POST', `${u}/translate`, { to: 'en' }); await seconds(0.1);
  let v = await until(vid, 'hold', 'failed');
  assert.deepEqual(v.cues.map((c) => c.tr), ['EN 0', 'EN 1', null]);
  mock.log.skip = null; const from = mock.log.interactions.length;
  await api('POST', `${u}/translate`, { to: 'en', missing: true }); await seconds(0.1);
  v = await until(vid, 'hold', 'failed');
  assert.deepEqual([v.cues.map((c) => c.tr), mock.log.interactions.length - from], [['EN 0', 'EN 1', 'EN 2'], 1]);
  await api('DELETE', u);
});

test('回答傳到一半中斷就不保存；刪除影片會停掉進行中的提問，Google 端刪不掉會再試', async () => {
  const { id: vid, u } = await short('中斷');
  await until(vid, 'ready', 'failed');
  mock.log.fail.push({ cut: true });
  assert.match((await api('POST', `${u}/ask`, { question: '測試', t: 0 })).data, /中斷了/);
  assert.equal((await api('GET', u)).data.messages.length, 0);
  mock.log.fail.push({ hang: true });
  const pending = api('POST', `${u}/ask`, { question: '測試', t: 0 }).catch(() => null);
  await seconds(0.2);
  const deleted = mock.log.deleted.length; mock.log.failDelete = 1;
  assert.equal((await api('DELETE', u)).status, 200);
  await pending; await seconds(0.2);
  assert.equal(mock.log.deleted.length, deleted);
  await halt(); await boot(); await seconds(0.4);
  assert.equal(mock.log.deleted.length, deleted + 1);
});

test('直連網址的授權參數不會出現在匯出檔與 AI 助理；播放清單不會被當成影片', async () => {
  mock.log.file = fs.readFileSync(clip('直連.mp4', ['-f', 'lavfi', '-i', 'testsrc=s=160x90:d=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p']));
  const { data } = await api('POST', '/api/links', { url: `${mock.base}/download/a.mp4?token=SECRET123`, options: { hold: true } });
  await until(data.id, 'hold', 'failed');
  await api('POST', `/api/videos/${data.id}/analyze`, { resume: true });
  assert.equal((await until(data.id, 'ready', 'failed')).status, 'ready');
  const md = (await api('GET', `/api/videos/${data.id}/export.md`)).data;
  const guide = JSON.stringify(await mcp([{ id: 1, method: 'tools/call', params: { name: 'read_guide', arguments: { video_id: data.id } } }]));
  assert.ok(md.includes('/download/a.mp4') && !md.includes('SECRET123') && !guide.includes('SECRET123'));
  await api('DELETE', `/api/videos/${data.id}`);
  const list = path.join(tmp, '清單.mp4'); fs.writeFileSync(list, `#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXTINF:2,\n${mock.base}/download/secret.ts\n#EXT-X-ENDLIST\n`);
  const before = mock.log.downloads;
  const v = await upload(list);
  assert.equal((await until(v.id, 'failed', 'ready', 'hold')).status, 'failed');
  assert.equal(mock.log.downloads, before, '不能去抓清單裡的網址');
  await api('DELETE', `/api/videos/${v.id}`);
});

test('擋掉其他網站的請求與不明主機', async () => {
  assert.equal((await api('DELETE', '/api/key', undefined, { 'x-synaplex': '' })).status, 403);
  assert.equal((await api('POST', '/api/model', { model: 'gemini-helium' }, { origin: 'https://evil.example' })).status, 403);
  const status = await new Promise((resolve) => {
    http.get({ host: '127.0.0.1', port: PORT, path: '/api/state', headers: { host: 'evil.example' } }, (r) => { r.resume(); resolve(r.statusCode); });
  });
  assert.equal(status, 403);
  assert.equal((await api('GET', '/..%2fserver%2fsecret.mjs')).status, 404);
});

test('損壞的檔案會說明原因；舊格式會轉檔', async () => {
  const junk = path.join(tmp, '壞檔.mp4'); fs.writeFileSync(junk, 'not a video');
  assert.equal((await until((await upload(junk)).id, 'failed')).playable, false);
  const mkv = clip('舊.mkv', ['-f', 'lavfi', '-i', 'testsrc=s=160x90:d=2', '-c:v', 'mpeg4']);
  const v = await until((await upload(mkv)).id, 'ready', 'failed');
  assert.equal(v.status, 'ready', v.error);
  assert.equal(v.has_audio, false);
});

test('處理到一半關閉：停掉轉檔、標成可接續、資料庫收成單一檔案', async () => {
  const f = clip('長片.mkv', ['-f', 'lavfi', '-i', 'testsrc2=s=1280x720:d=120', '-c:v', 'mpeg4', '-q:v', '3']);
  const v = await upload(f);
  await until(v.id, 'running');
  const list = process.platform === 'win32'
    ? ['powershell.exe', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "Name='ffmpeg.exe'" | Where-Object CommandLine -like '*${v.id}.play*').ProcessId`]]
    : ['pgrep', ['-f', `${v.id}.play`]];
  const pids = () => { try { return String(execFileSync(...list)).trim(); } catch { return ''; } };
  for (let i = 0; i < 50 && !pids(); i += 1) await new Promise((r) => { setTimeout(r, 40); });
  assert.ok(pids(), '轉檔程序應該正在執行');
  await halt();
  assert.equal(pids(), '');
  assert.deepEqual(fs.readdirSync(path.join(tmp, 'data')).filter((x) => x.startsWith('synaplex.db')), ['synaplex.db']);
  await boot();
  const after = (await api('GET', `/api/videos/${v.id}`)).data;
  assert.deepEqual([after.status, /從中斷處繼續/.test(after.error)], ['stopped', true]);
  await api('DELETE', `/api/videos/${v.id}`);
});

test('Windows：舊版的明文金鑰會改成加密，明文檔會刪掉', { skip: process.platform !== 'win32' }, async () => {
  const plain = path.join(tmp, 'config/synaplex/gemini.key'); const cipher = path.join(tmp, 'config/Synaplex/gemini.key.dpapi');
  assert.ok(!fs.readFileSync(cipher, 'utf8').includes(TEST_KEY));
  await halt();
  fs.rmSync(cipher); fs.writeFileSync(plain, TEST_KEY);
  await boot();
  assert.equal((await api('GET', '/api/state')).data.key.last4, '0001');
  assert.ok(fs.existsSync(cipher) && !fs.existsSync(plain));
});

test('匯出的檔名在 Windows 也能用', async () => {
  const name = async (title) => { await api('PATCH', `/api/videos/${id}`, { title }); return decodeURIComponent((await api('GET', `/api/videos/${id}/export.md`)).headers.get('content-disposition').split("''")[1]); };
  assert.equal(await name('問答：A/B? "最終版" <1>'), '問答：A_B_ _最終版_ _1_.md');
  assert.equal(await name('CON'), 'CON_.md');
});

test('金鑰重啟後仍在；刪除影片會清掉本機與 Google 端的檔案', async () => {
  await halt();
  assert.match((await mcp([{ id: 1, method: 'tools/call', params: { name: 'list_videos', arguments: {} } }]))[1].result.content[0].text, new RegExp(id)); // 知萃沒有執行時也能查
  await boot();
  assert.equal((await api('GET', '/api/state')).data.key.configured, true);
  await api('DELETE', `/api/videos/${id}`);
  assert.equal((await api('GET', `/api/videos/${id}`)).status, 404);
  assert.equal(fs.readdirSync(path.join(tmp, 'data/media')).filter((f) => f.startsWith(id)).length, 0);
  await new Promise((r) => { setTimeout(r, 200); });
  assert.ok(mock.log.deleted.length >= 1);
  assert.ok(!logs.includes(TEST_KEY));
});
