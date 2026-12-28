import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { DATA, DEFAULT_DATA, HOST, MODELS, PORT, PUBLIC, ROOT } from './config.mjs';
import { DEFAULTS, all, claim, close, patchVideo, run, setSetting, tx, video } from './db.mjs';
import { ask, cancel, emptyRemoteTrash, enqueue, isBusy, mediaPath, model, recover, removeVideo, shutdown, worthTranslating } from './pipeline.mjs';
import { checkKey } from './gemini.mjs';
import { KEY_PATTERN, deleteKey, keyStatus, saveKey } from './secret.mjs';
import { toMarkdown, toSrt } from './export.mjs';
import { canUndo, cuesOf, editCue, importSubtitles, mergeUp, removeCue, replaceText, undo } from './cues.mjs';
import { searchAll } from './search.mjs';
import { classify, youtubeInfo, youtubePoster } from './links.mjs';
import { buckets, splitAtQuiet } from './media.mjs';
import { VERSION, install, setAuto, status } from './update.mjs';
import { discard } from './releases.mjs';
import { L, LANGUAGES, lang, page, say, settle } from './i18n.mjs';

class HttpError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; } }
const bad = (msg) => { throw new HttpError(400, msg); };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const SECURITY = {
  'content-security-policy': "default-src 'none'; script-src 'self' https://www.youtube.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com; style-src 'self'; img-src 'self' blob: data:; media-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
};

/* ---------- 小工具 ---------- */

const json = (res, data, status = 200) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
};
async function rawBody(req, limit) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw new HttpError(413, L`內容太長`); chunks.push(c); }
  return Buffer.concat(chunks);
}
async function body(req, limit = 256 * 1024) {
  const raw = await rawBody(req, limit);
  try { return JSON.parse(raw.toString('utf8') || '{}'); } catch { return bad(L`內容格式不正確`); }
}
const need = (id) => video(id) ?? (() => { throw new HttpError(404, L`找不到這支影片`); })();
const cleanText = (v, max, label) => {
  const s = String(v ?? '').normalize('NFC').trim();
  if (!s) bad(L`${label}不能是空白`);
  if (s.length > max) bad(L`${label}不能超過 ${max} 個字`);
  return s;
};
const time = (v, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(Math.max(0, n), max || 0) : bad(L`時間不正確`); };

function sendFile(req, res, file, type, extra = {}) {
  let stat;
  try { stat = fs.statSync(file); } catch { throw new HttpError(404, L`找不到檔案`); }
  const headers = { 'content-type': type, 'accept-ranges': 'bytes', ...extra };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let start = 0; let end = stat.size - 1; let status = 200;
  if (m && (m[1] || m[2])) {
    start = m[1] ? Number(m[1]) : Math.max(0, stat.size - Number(m[2]));
    if (m[1] && m[2]) end = Math.min(end, Number(m[2]));
    if (start > end) { res.writeHead(416, { 'content-range': `bytes */${stat.size}` }); return res.end(); }
    status = 206;
    headers['content-range'] = `bytes ${start}-${end}/${stat.size}`;
  }
  headers['content-length'] = stat.size ? end - start + 1 : 0;
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || !stat.size) return res.end();
  return pipeline(fs.createReadStream(file, { start, end }), res).catch(() => {}); // 拖動時間軸時瀏覽器會中斷連線
}

/* ---------- 給前端的資料 ---------- */

const tagsOf = (id) => all('SELECT tag FROM tags WHERE video_id = ? ORDER BY tag', id).map((r) => r.tag);
const notesOf = (id) => all('SELECT id, t, text, created_at FROM notes WHERE video_id = ? ORDER BY t, id', id);
const base = (v) => ({
  id: v.id, title: v.title, kind: v.kind, duration: v.duration, size: v.size, created_at: v.created_at,
  status: v.status, stage: v.stage, progress: v.progress, detail: v.detail, error: v.error,
  playable: Boolean(v.play), tags: tagsOf(v.id), link: v.link, options: v.options,
  job: v.job && { transcribe: v.job.transcribe, translate: v.job.translate, analyze: v.job.analyze, plan: v.job.plan },
});
const card = (v) => ({
  ...base(v),
  wave: v.wave ? buckets(v.wave, 120) : [],
  thesis: v.analysis?.thesis ?? null,
  chapters: v.analysis?.chapters.map((c) => c.t) ?? [],
  points: v.analysis?.points.map((p) => p.t) ?? [],
  notes: notesOf(v.id).map((n) => n.t),
});
const full = (v) => ({
  ...base(v), has_audio: Boolean(v.has_audio), wave: v.wave ?? [], analysis: v.analysis, usage: v.usage,
  cues: cuesOf(v.id), undo: canUndo(v.id), rev: v.cue_rev,
  notes: notesOf(v.id),
  messages: all('SELECT id, role, text, t FROM messages WHERE video_id = ? ORDER BY id', v.id),
});

const search = (raw) => searchAll(cleanText(raw, 100, L`搜尋文字`))
  .map(({ video: v, hits }) => ({ ...base(v), total: hits.length, hits: hits.slice(0, 12) }));

/* ---------- 路由 ---------- */

const routes = [];
const on = (method, pattern, fn) => routes.push({ method, re: new RegExp(`^${pattern.replace(/:id/g, '([a-f0-9]{16})').replace(/:n/g, '(\\d+)')}$`), fn });

/** 設定頁顯示的 MCP 連線指令。Homebrew 的實際路徑含版本號，改用不會因升級而失效的捷徑。 */
const stable = '/opt/homebrew/bin/node';
const MCP = {
  node: process.execPath.startsWith('/opt/homebrew/Cellar/') && fs.existsSync(stable) ? stable : process.execPath,
  script: path.join(ROOT, 'server', 'mcp.mjs'),
  platform: process.platform,
  data: DATA === DEFAULT_DATA ? null : DATA, // 影片庫改放別處時，指令要帶上位置，MCP 才找得到同一份
};

/** 每次啟動都不同，網頁靠它知道程式已經重新啟動。 */
const RUN = randomBytes(8).toString('hex');
on('GET', '/api/state', async (req, res) => json(res, { key: await keyStatus(), model: model(), models: MODELS.map((m) => ({ ...m, note: say(m.note) })), mcp: MCP, lang: lang(), version: VERSION, run: RUN }));

on('POST', '/api/lang', async (req, res) => {
  const { lang: to } = await body(req);
  if (!LANGUAGES.includes(to)) bad(L`內容格式不正確`);
  setSetting('lang', to);
  json(res, { lang: to });
});

let receiving = 0; // 正在傳入的檔案數，更新時不能中斷
on('GET', '/api/update', async (req, res) => json(res, await status()));
on('POST', '/api/update/check', async (req, res) => json(res, await status({ force: true })));
on('POST', '/api/update/auto', async (req, res) => { setAuto(Boolean((await body(req)).on)); json(res, await status()); });
on('POST', '/api/update/install', async (req, res) => {
  const idle = () => { if (receiving || all("SELECT id FROM videos WHERE status IN ('queued', 'running')").length) throw new HttpError(409, L`還有影片正在傳入或處理，請等完成後再更新。`); };
  idle();
  const result = await install().catch((err) => { throw new HttpError(409, err.message); });
  while (receiving) await new Promise((r) => { setTimeout(r, 200); });
  json(res, result);
  if (result.app !== 'setup') setTimeout(restart, 200); // 先讓回應送出去
});

on('POST', '/api/key', async (req, res) => {
  const key = String((await body(req, 4096)).key ?? '').trim();
  if (!key) bad(L`請貼上 API key`);
  if (!KEY_PATTERN.test(key)) bad(L`這不像 Gemini 的 API key，請檢查是否貼完整、有沒有多餘的文字`);
  await checkKey(key);
  await saveKey(key);
  emptyRemoteTrash();
  json(res, await keyStatus());
});
on('DELETE', '/api/key', async (req, res) => { await deleteKey(); json(res, await keyStatus()); });
on('POST', '/api/model', async (req, res) => {
  const { model: id } = await body(req);
  if (!MODELS.some((m) => m.id === id)) bad(L`沒有這個模型`);
  setSetting('model', id);
  json(res, { model: id });
});

on('GET', '/api/videos', (req, res) => json(res, all('SELECT id FROM videos ORDER BY created_at DESC').map(({ id }) => card(video(id)))));

/** 只留下認得的選項；說的語言和翻譯目標相同時不必翻譯。 */
function readOptions(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const pick = (v, list, fallback) => (list.includes(v) ? v : fallback);
  const lang = pick(o.lang, ['auto', 'zh', 'en', 'ja', 'ko'], DEFAULTS.lang);
  const translate = pick(o.translate, ['none', 'zh', 'en', 'ja', 'ko'], DEFAULTS.translate);
  return { lang, translate: translate === lang ? 'none' : translate, ocr: Boolean(o.ocr), wide: Boolean(o.wide), hold: Boolean(o.hold) };
}
const readLink = (raw) => { try { return classify(raw); } catch (err) { return bad(err.message); } };
const lookUp = (id) => youtubeInfo(id).catch((err) => bad(err.message));

/** 貼上網址時先看是哪一種來源，還不會加入影片庫。 */
on('POST', '/api/links/check', async (req, res) => {
  const link = readLink((await body(req)).url);
  json(res, { ...link, ...(link.type === 'youtube' && await lookUp(link.id)) });
});
on('POST', '/api/links', async (req, res) => {
  const b = await body(req);
  const link = readLink(b.url);
  const options = readOptions(b.options);
  const same = all('SELECT id, link FROM videos WHERE link IS NOT NULL').find((r) => JSON.parse(r.link).url === link.url);
  if (same) { json(res, { ...card(video(same.id)), existing: true }); return; }
  const id = randomBytes(8).toString('hex');
  const insert = (title) => run("INSERT INTO videos (id, title, filename, source, created_at, status, link, options) VALUES (?, ?, ?, '', ?, 'queued', ?, ?)",
    id, title, title, Date.now(), JSON.stringify(link), JSON.stringify(options));
  if (link.type === 'youtube') {
    const duration = Number(b.duration);
    if (!(duration > 0 && duration < 12 * 3600)) bad(L`讀不到這支影片的長度。直播中的影片要等結束後才能使用`);
    const info = await lookUp(link.id);
    const poster = await youtubePoster(link.id);
    if (poster) fs.writeFileSync(mediaPath(`${id}.poster.jpg`), poster);
    insert(info.title);
    patchVideo(id, { kind: 'youtube', play: `youtube-${link.id}`, duration, has_audio: 1, segments: splitAtQuiet([], duration), link: { ...link, author: info.author } });
  } else insert(link.type === 'drive' ? L`雲端硬碟影片` : new URL(link.url).hostname);
  enqueue(id);
  json(res, card(video(id)), 201);
});

on('POST', '/api/videos', async (req, res) => {
  let filename; let options;
  try { options = readOptions(JSON.parse(decodeURIComponent(req.headers['x-options'] ?? '%7B%7D'))); } catch { bad(L`選項格式不正確`); }
  try { filename = decodeURIComponent(req.headers['x-filename'] ?? ''); } catch { bad(L`檔名不正確`); }
  filename = path.basename(filename).normalize('NFC').slice(0, 200);
  if (!filename) bad(L`缺少檔名`);
  const id = randomBytes(8).toString('hex');
  const ext = /^\.[a-z0-9]{1,5}$/i.test(path.extname(filename)) ? path.extname(filename).toLowerCase() : '.bin';
  const source = `${id}.src${ext}`;
  const file = mediaPath(source); const tmp = mediaPath(`${id}.upload`); // 傳完才改成正式檔名
  receiving += 1;
  try {
    await pipeline(req, fs.createWriteStream(tmp, { mode: 0o600 }));
    const size = fs.statSync(tmp).size;
    const expected = Number(req.headers['content-length']);
    if (!size || (expected && expected !== size)) bad(L`檔案沒有完整傳入，請再試一次`);
    fs.renameSync(tmp, file);
    run('INSERT INTO videos (id, title, filename, source, size, created_at, status, options) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id, path.basename(filename, path.extname(filename)) || filename, filename, source, size, Date.now(), 'queued', JSON.stringify(options));
  } catch (err) { fs.rmSync(tmp, { force: true }); fs.rmSync(file, { force: true }); throw err; } finally { receiving -= 1; }
  enqueue(id);
  json(res, card(video(id)), 201);
});

on('GET', '/api/videos/:id', (req, res, [id]) => json(res, full(need(id))));
on('PATCH', '/api/videos/:id', async (req, res, [id]) => {
  need(id);
  const b = await body(req);
  if (b.title !== undefined) patchVideo(id, { title: cleanText(b.title, 200, L`標題`) });
  if (b.tags !== undefined) {
    if (!Array.isArray(b.tags) || b.tags.length > 20) bad(L`標籤最多 20 個`);
    const tags = [...new Set(b.tags.map((t) => cleanText(t, 24, L`標籤`)))];
    tx(() => { run('DELETE FROM tags WHERE video_id = ?', id); for (const t of tags) run('INSERT INTO tags (video_id, tag) VALUES (?, ?)', id, t); });
  }
  json(res, base(video(id)));
});
on('DELETE', '/api/videos/:id', async (req, res, [id]) => { need(id); await removeVideo(id); json(res, { ok: true }); });

on('POST', '/api/videos/:id/analyze', async (req, res, [id]) => {
  const v = need(id);
  const { transcript, resume } = await body(req);
  if (isBusy(id)) bad(L`這支影片正在處理中`);
  if (transcript) run('DELETE FROM parts WHERE video_id = ?', id); // 只清掉分段暫存，原本的逐字稿要等新的完成才換
  enqueue(id, resume ? undefined : { transcribe: transcript ? 'again' : 'missing', translate: transcript ? v.options.translate : 'none', missing: true, analyze: true });
  json(res, base(video(id)));
});
on('POST', '/api/videos/:id/translate', async (req, res, [id]) => {
  need(id);
  const { to: raw, missing, force } = await body(req);
  const to = readOptions({ translate: raw }).translate;
  if (to === 'none') bad(L`請選擇要翻成哪一種語言`);
  if (!force && !worthTranslating(id, to)) throw new HttpError(400, L`這支影片本來就是這種語言，不需要翻譯`, 'SAME_LANGUAGE');
  if (isBusy(id)) bad(L`這支影片正在處理中`);
  run('DELETE FROM tr_parts WHERE video_id = ?', id);
  enqueue(id, { transcribe: false, translate: to, missing: Boolean(missing), force: Boolean(force), analyze: false }); // 只翻譯，不上傳影片也不做導讀
  json(res, base(video(id)));
});
/** 不想接續上次沒做完的工作時，放棄它並保留現有內容。 */
on('POST', '/api/videos/:id/dismiss', (req, res, [id]) => {
  const v = need(id);
  if (isBusy(id)) bad(L`這支影片正在處理中`);
  if (!v.play) bad(L`這支影片還沒準備好，不能略過`);
  tx(() => { run('DELETE FROM parts WHERE video_id = ?', id); run('DELETE FROM tr_parts WHERE video_id = ?', id); });
  patchVideo(id, { status: v.analysis ? 'ready' : 'hold', job: null, error: null });
  json(res, base(video(id)));
});
/* 校正字幕：先讀完請求，再檢查版本並修改，中間不讓別的請求插進來；每次都回傳最新的整份字幕 */
const cueRoute = (method, pattern, fn, read = body) => on(method, `/api/videos/:id/${pattern}`, async (req, res, [id, n], url) => {
  const input = method === 'DELETE' ? {} : await read(req);
  const v = need(id);
  if (isBusy(id)) bad(L`這支影片正在處理中，完成後才能修改字幕`);
  const rev = url.searchParams.get('rev');
  if (rev !== null && Number(rev) !== v.cue_rev) throw new HttpError(409, L`字幕已經在別的視窗改過，請重新整理頁面再修改`);
  let extra;
  try { extra = fn(id, input, Number(n), req); } catch (err) { if (err.status) throw err; bad(err.message); }
  json(res, { cues: cuesOf(id), undo: canUndo(id), rev: video(id).cue_rev, ...extra });
});
const oneLine = (s) => String(s).replace(/\s+/g, ' ').trim().slice(0, 1000);
cueRoute('PATCH', 'cues/:n', (id, b, n) => editCue(id, n, { text: b.text === undefined ? undefined : oneLine(cleanText(b.text, 1000, L`字幕`)), tr: b.tr === undefined ? undefined : oneLine(b.tr) }));
cueRoute('DELETE', 'cues/:n', (id, b, n) => removeCue(id, n));
cueRoute('POST', 'cues/:n/merge', (id, b, n) => mergeUp(id, n));
cueRoute('POST', 'cues/replace', (id, b) => {
  if (!String(b.find ?? '')) bad(L`請輸入要找的字`);
  return { count: replaceText(id, String(b.find).slice(0, 200), String(b.to ?? '').slice(0, 200)) };
});
cueRoute('POST', 'cues/undo', (id) => undo(id));
cueRoute('POST', 'subtitles', (id, raw, n, req) => importSubtitles(id, raw, req.headers['x-as'] === 'tr' ? 'tr' : 'text'), (req) => rawBody(req, 5 * 1024 * 1024));

on('POST', '/api/videos/:id/cancel', (req, res, [id]) => { need(id); json(res, { ok: cancel(id) }); });

on('GET', '/api/videos/:id/media', (req, res, [id]) => {
  const v = need(id);
  if (!v.play) throw new HttpError(409, L`影片還在準備`);
  return sendFile(req, res, mediaPath(v.play), v.mime);
});
on('GET', '/api/videos/:id/poster', (req, res, [id]) => sendFile(req, res, mediaPath(`${id}.poster.jpg`), 'image/jpeg'));
on('GET', '/api/videos/:id/chapter/:n', (req, res, [id, n]) => sendFile(req, res, mediaPath(`${id}.ch${n}.jpg`), 'image/jpeg'));

on('POST', '/api/videos/:id/notes', async (req, res, [id]) => {
  const v = need(id); const b = await body(req);
  run('INSERT INTO notes (video_id, t, text, created_at) VALUES (?, ?, ?, ?)', id, time(b.t, v.duration), cleanText(b.text, 4000, L`筆記`), Date.now());
  json(res, notesOf(id), 201);
});
on('PATCH', '/api/videos/:id/notes/:n', async (req, res, [id, n]) => {
  run('UPDATE notes SET text = ? WHERE id = ? AND video_id = ?', cleanText((await body(req)).text, 4000, L`筆記`), Number(n), id);
  json(res, notesOf(id));
});
on('DELETE', '/api/videos/:id/notes/:n', (req, res, [id, n]) => { run('DELETE FROM notes WHERE id = ? AND video_id = ?', Number(n), id); json(res, notesOf(id)); });

on('POST', '/api/videos/:id/ask', async (req, res, [id]) => {
  const v = need(id); const b = await body(req);
  if (!v.play) throw new HttpError(409, L`影片還在準備`);
  const question = cleanText(b.question, 2000, L`問題`);
  const t = time(b.t ?? 0, v.duration);
  const abort = new AbortController();
  res.on('close', () => { if (!res.writableFinished) abort.abort(); });
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
  const emit = (data) => { if (!res.destroyed) res.write(`data: ${JSON.stringify(data)}\n\n`); };
  try {
    await ask({ id, question, t, withFrame: Boolean(b.frame), withVideo: Boolean(b.video), signal: abort.signal,
      onStatus: (status) => emit({ status }), onText: (text) => emit({ text }) });
    emit({ done: true });
  } catch (err) { if (!abort.signal.aborted) emit({ error: err.message }); }
  res.end();
});
on('DELETE', '/api/videos/:id/messages', (req, res, [id]) => { run('DELETE FROM messages WHERE video_id = ?', id); json(res, { ok: true }); });

const download = (res, name, type, content) => {
  // Windows 檔名不能含這些字元，也不能以空白或句點結尾；保留字（CON、PRN…）加底線。
  const safe = name.replace(/[/\\:*?"<>|\u0000-\u001f]/g, '_').replace(/[. ]+$/, '')
    .replace(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i, '$1_$2') || 'synaplex';
  res.writeHead(200, { 'content-type': type, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(safe).replace(/'/g, '%27')}` });
  res.end(content);
};
on('GET', '/api/videos/:id/export.md', (req, res, [id]) => download(res, `${need(id).title}.md`, 'text/markdown; charset=utf-8', toMarkdown(id)));
on('GET', '/api/videos/:id/export.srt', (req, res, [id], url) => download(res, `${need(id).title}.srt`, 'application/x-subrip; charset=utf-8', toSrt(id, url.searchParams.get('mode') ?? 'src')));
on('GET', '/api/search', (req, res, _, url) => json(res, search(url.searchParams.get('q'))));

/* ---------- 伺服器 ---------- */

const hosts = new Set([`${HOST}:${PORT}`, `localhost:${PORT}`]);

/** 只接受自己頁面發出的請求：擋掉其他網站的跨站請求與 DNS rebinding。 */
function guard(req) {
  if (!hosts.has(req.headers.host)) throw new HttpError(403, L`不接受這個主機名稱`);
  const { origin } = req.headers;
  if (origin && !hosts.has(origin.replace(/^http:\/\//, ''))) throw new HttpError(403, L`不接受其他網站的請求`);
  if (!['GET', 'HEAD'].includes(req.method) && req.headers['x-synaplex'] !== '1') throw new HttpError(403, L`缺少必要的標頭`);
}

function serveStatic(req, res, pathname) {
  const file = path.join(PUBLIC, path.normalize(pathname));
  const type = TYPES[path.extname(file)];
  if (type && file.startsWith(PUBLIC + path.sep) && fs.existsSync(file)) return sendFile(req, res, file, type);
  if (path.extname(pathname)) throw new HttpError(404, L`找不到檔案`);
  settle(req.headers['accept-language']); // 前端路由：每一頁都是同一份網頁，依語言換掉裡面的文字
  res.writeHead(200, { 'content-type': TYPES['.html'] });
  res.end(req.method === 'HEAD' ? undefined : page(fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8')));
}

const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
  try {
    guard(req);
    const url = new URL(req.url, `http://${HOST}:${PORT}`);
    const method = req.method === 'HEAD' ? 'GET' : req.method;
    for (const r of routes) {
      const m = r.method === method && r.re.exec(url.pathname);
      if (m) return await r.fn(req, res, m.slice(1), url);
    }
    if (url.pathname.startsWith('/api/') || method !== 'GET') throw new HttpError(404, L`沒有這個功能`);
    return await serveStatic(req, res, decodeURIComponent(url.pathname));
  } catch (err) {
    if (res.headersSent || res.destroyed) return res.destroy();
    const status = err.status ?? (err.name === 'GeminiError' || err.code ? 502 : 500);
    if (!err.status) console.error(`${req.method} ${req.url.split('?')[0]}: ${err.message}`);
    return json(res, { error: err.message || L`發生未預期的錯誤`, code: err.code }, status);
  }
});
server.requestTimeout = 0; // 大型影片傳入可能超過預設的 5 分鐘
server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE' ? L`連接埠 ${PORT} 已被占用，知萃可能已經在執行：http://localhost:${PORT}` : err.message);
  process.exit(1);
});
let leaving = false; let successor = null;
async function windDown() {
  leaving = true;
  server.close(); server.closeAllConnections();
  try { await shutdown(); close(); } catch (err) { console.error(err.message); }
}
async function leave() {
  if (successor) { successor.stdin.end('shutdown\n'); return; } // 更新後由新版收尾，這個程序跟著它結束
  if (leaving) return;
  setTimeout(() => process.exit(0), 4000).unref(); // 收尾卡住時也一定會結束
  await windDown();
  process.exit(0);
}
for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP', ...(process.platform === 'win32' ? ['SIGBREAK'] : [])]) process.on(sig, leave);
/**
 * Windows 沒有 SIGTERM，所以 App 改在標準輸入寫一行 shutdown，走和收到訊號相同的收尾流程。
 * 更新後的新版也這樣聽看守的程序。對方異常結束、管線關閉時也跟著結束，不留下占著連接埠的程序。
 */
if (process.env.SYNAPLEX_CONTROL === 'stdin') {
  let buffer = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    const lines = (buffer + chunk).split(/\r?\n/);
    buffer = lines.pop();
    if (lines.some((line) => line.trim() === 'shutdown')) leave();
  });
  process.stdin.on('end', leave);
  process.stdin.on('error', leave);
}
/**
 * 更新後換成新版執行。最初的程序留下來當看守，啟動它的 App 或終端機才不會以為知萃結束了；
 * 之後再更新時，新版用代碼 75 結束，請看守再換一次。
 */
const AGAIN = 75;
async function restart() {
  if (leaving) return;
  await windDown();
  if (process.env.SYNAPLEX_SUPERVISED === '1') process.exit(AGAIN);
  const launch = () => {
    successor = spawn(process.execPath, [path.join(ROOT, 'server/index.mjs')], { stdio: ['pipe', 'inherit', 'inherit'], env: { ...process.env, SYNAPLEX_SUPERVISED: '1', SYNAPLEX_CONTROL: 'stdin' } });
    successor.stdin.on('error', () => {}); // 新版剛好已經結束
    successor.on('error', (err) => { console.error(err.message); process.exit(1); });
    successor.on('exit', (code) => { if (code === AGAIN) launch(); else process.exit(code ?? 0); });
  };
  launch();
}
if (!claim()) { console.error(L`這份影片庫正由另一個知萃使用，請先關閉它`); process.exit(1); }
// 先占到連接埠才清理：已經有一份在執行時，不能動它正在用的檔案
server.listen(PORT, HOST, () => { recover(); discard(); console.log(L`知萃 Synaplex 已啟動：http://localhost:${PORT}`); });
