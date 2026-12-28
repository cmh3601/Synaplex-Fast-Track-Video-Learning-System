import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { setTimeout as sleep } from 'node:timers/promises';
import { GEMINI_BASE } from './config.mjs';
import { L } from './i18n.mjs';

export class GeminiError extends Error {
  constructor(message, { code, retry = false } = {}) { super(message); this.name = "GeminiError"; this.code = code; this.retry = retry; }
}

const redact = (text, key) => (key ? String(text).split(key).join(L`[金鑰已遮蔽]`) : String(text));

function explain(status, body, key) {
  const upstream = redact(body?.error?.message ?? '', key).slice(0, 300);
  const tail = upstream ? L`（Google 回覆：${upstream}）` : '';
  const badKey = status === 401 || /api key not valid|API_KEY_INVALID/i.test(JSON.stringify(body ?? ''));
  if (badKey) return new GeminiError(L`API key 無效，請確認後重新輸入${tail}`, { code: 'BAD_KEY' });
  if (status === 403) return new GeminiError(L`這把 API key 沒有使用權限${tail}`, { code: 'FORBIDDEN' });
  if (status === 404) return new GeminiError(L`找不到模型或檔案，可到設定頁換一個模型${tail}`, { code: 'NOT_FOUND' });
  if (status === 429 && /limit: 0\b/.test(upstream)) return new GeminiError(L`你的 API key 是免費方案，不能使用這個模型。請到設定頁改選標示「免費方案可用」的模型`, { code: 'PAID_ONLY' });
  if (status === 429) return new GeminiError(L`已達 Gemini 的用量上限，請稍後再試，或到 AI Studio 檢查額度${tail}`, { code: 'QUOTA', retry: true });
  if (status === 503 || /high demand|overloaded/i.test(upstream)) return new GeminiError(L`Gemini 目前塞車，請稍後再試，或到設定頁換一個模型${tail}`, { code: 'BUSY', retry: true });
  if (status >= 500) return new GeminiError(L`Gemini 暫時無法回應${tail}`, { code: 'UPSTREAM', retry: true });
  return new GeminiError(L`Gemini 拒絕了這次請求${tail}`, { code: 'REJECTED' });
}

async function send(url, { key, signal, ...init }) {
  let res;
  try {
    res = await fetch(url, { ...init, signal, redirect: 'error', headers: { 'x-goog-api-key': key, ...init.headers } });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new GeminiError(L`連不上 Gemini，請檢查網路連線`, { code: 'NETWORK', retry: true });
  }
  if (!res.ok) throw explain(res.status, await res.json().catch(() => null), key);
  return res;
}

const PAUSES = [2000, 5000, 10000, 20000];

/** 塞車或斷線時最多再試四次，間隔逐漸拉長；onRetry 讓畫面能說明正在等什麼。 */
async function withRetry(fn, signal, onRetry) {
  for (let i = 0; ; i += 1) {
    try { return await fn(); }
    catch (err) {
      if (signal?.aborted || !err.retry || i >= PAUSES.length) throw err;
      onRetry?.(i + 1, err);
      await sleep(PAUSES[i] * (0.85 + Math.random() * 0.3), undefined, { signal });
    }
  }
}

/** 用最便宜的方式確認金鑰可用：列出模型，不產生任何內容。 */
export async function checkKey(key) {
  await send(`${GEMINI_BASE}/v1beta/models?pageSize=1`, { key, signal: AbortSignal.timeout(20000) });
}

/** 逐一吐出 SSE 事件的 JSON。 */
async function* events(body) {
  const decoder = new TextDecoder();
  let buf = '';
  const parse = (block) => {
    const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
    if (!data || data === '[DONE]') return null;
    try { return JSON.parse(data); } catch { return null; }
  };
  for await (const chunk of body) {
    buf = (buf + decoder.decode(chunk, { stream: true })).replace(/\r\n/g, '\n');
    let cut;
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const event = parse(buf.slice(0, cut));
      buf = buf.slice(cut + 2);
      if (event) yield event;
    }
  }
  const last = parse(buf);
  if (last) yield last;
}

/** 呼叫 Interactions API，一律串流，避免長時間思考時連線逾時。 */
export async function interact({ key, model, system, input, schema, thinking, signal, onText, onRetry }) {
  const body = {
    model, input, stream: true, store: false,
    ...(system && { system_instruction: system }),
    ...(thinking && { generation_config: { thinking_level: thinking } }),
    ...(schema && { response_format: { type: 'text', mime_type: 'application/json', schema } }),
  };
  let started = false;
  return withRetry(async () => {
    const res = await send(`${GEMINI_BASE}/v1beta/interactions`, {
      key, signal, method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    let text = ''; let usage = null; let status = null;
    try {
      for await (const ev of events(res.body)) {
        if (ev.event_type === 'step.delta' && ev.delta?.type === 'text') {
          text += ev.delta.text;
          if (onText) { started = true; onText(ev.delta.text); }
        } else if (ev.event_type === 'interaction.completed') {
          status = ev.interaction?.status ?? 'completed';
          usage = ev.interaction?.usage ?? null;
        } else if (ev.event_type === 'interaction.status_update') {
          status = ev.status;
        } else if (ev.event_type === 'error' || ev.error) {
          throw explain(Number(ev.error?.code) || 500, ev, key);
        }
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      const e = err instanceof GeminiError ? err : new GeminiError(L`與 Gemini 的連線中斷`, { code: 'NETWORK', retry: true });
      if (started) e.retry = false; // 已經把部分回答送給使用者，不能重來一次
      throw e;
    }
    if (status === 'incomplete') throw new GeminiError(L`回覆超過模型的輸出上限`, { code: 'TRUNCATED' });
    // 沒收到完成事件就結束，代表回覆只傳了一部分，不能當成完整答案存起來
    if (!status || status === 'in_progress') throw new GeminiError(L`Gemini 的回覆中斷了，請再試一次`, { code: 'NETWORK', retry: !started });
    if (status !== 'completed') throw new GeminiError(L`Gemini 沒有完成回覆（狀態：${status}）`, { code: 'STATUS' });
    if (!text) throw new GeminiError(L`Gemini 回傳了空白內容`, { code: 'EMPTY', retry: true });
    return { text, usage };
  }, signal, onRetry);
}

export async function interactJson(opts) {
  for (let i = 0; ; i += 1) {
    const { text, usage } = await interact(opts);
    try { return { data: JSON.parse(text), usage }; }
    catch { if (i) throw new GeminiError(L`Gemini 回傳的格式無法解析，請重試`, { code: 'BAD_JSON' }); }
  }
}

function putFile(url, file, size, { key, signal, onProgress }) {
  const target = new URL(url);
  const allowed = target.origin === GEMINI_BASE || (target.protocol === 'https:' && target.hostname.endsWith('.googleapis.com'));
  if (!allowed) throw new GeminiError(L`Google 回傳了非預期的上傳位置，已停止上傳`, { code: 'BAD_UPLOAD_URL' });
  return new Promise((resolve, reject) => {
    const req = (target.protocol === 'https:' ? https : http).request(target, {
      method: 'POST', signal,
      headers: { 'content-length': size, 'x-goog-upload-offset': '0', 'x-goog-upload-command': 'upload, finalize' },
    }, (res) => {
      let raw = '';
      res.setEncoding('utf8');
      res.on('error', () => reject(signal?.aborted ? signal.reason : new GeminiError(L`上傳到 Gemini 時連線中斷`, { code: 'NETWORK', retry: true })));
      res.on('data', (d) => { raw += d; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(raw); } catch { /* 交給下面判斷 */ }
        if (res.statusCode >= 300 || !json?.file) reject(explain(res.statusCode, json, key));
        else resolve(json.file);
      });
    });
    req.on('error', (err) => reject(signal?.aborted ? err : new GeminiError(L`上傳到 Gemini 時連線中斷`, { code: 'NETWORK', retry: true })));
    let sent = 0;
    const stream = fs.createReadStream(file, { highWaterMark: 1 << 20 });
    stream.on('data', (d) => { sent += d.length; onProgress?.(sent / size); });
    stream.on('error', reject);
    stream.pipe(req);
  });
}

/** 上傳到 Files API，等到狀態變成 ACTIVE 才回傳。 */
export async function uploadFile({ key, file, mime, signal, onProgress }) {
  const size = fs.statSync(file).size;
  let info = await withRetry(async () => {
    const res = await send(`${GEMINI_BASE}/upload/v1beta/files`, {
      key, signal, method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-upload-protocol': 'resumable',
        'x-goog-upload-command': 'start',
        'x-goog-upload-header-content-length': String(size),
        'x-goog-upload-header-content-type': mime,
      },
      body: JSON.stringify({ file: { display_name: 'synaplex' } }), // 不把原始檔名送出去
    });
    const url = res.headers.get('x-goog-upload-url');
    if (!url) throw new GeminiError(L`Google 沒有回傳上傳位置`, { code: 'UPSTREAM', retry: true });
    return putFile(url, file, size, { key, signal, onProgress });
  }, signal);
  for (let wait = 250; info.state === 'PROCESSING'; wait = Math.min(wait * 2, 4000)) {
    await sleep(wait, undefined, { signal });
    info = await withRetry(async () => (await send(`${GEMINI_BASE}/v1beta/${info.name}`, { key, signal })).json(), signal);
  }
  if (info.state === 'FAILED') throw new GeminiError(L`Google 無法處理這支影片`, { code: 'FILE_FAILED' });
  return {
    name: info.name, uri: info.uri, mime,
    expires: Date.parse(info.expirationTime ?? '') || Date.now() + 47 * 3600e3,
  };
}

export async function deleteFile(key, name) {
  await send(`${GEMINI_BASE}/v1beta/${name}`, { key, method: 'DELETE', signal: AbortSignal.timeout(15000) });
}
