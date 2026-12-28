import { L } from './i18n.js';

async function call(method, url, body, signal) {
  let res;
  try {
    res = await fetch(url, {
      method, signal, headers: { 'x-synaplex': '1', ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body),
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error(L`連不上知萃的本機程式，請確認它還在執行`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || L`發生未預期的錯誤`), { status: res.status, code: data.code });
  return data;
}
export const get = (url, signal) => call('GET', url, undefined, signal);
export const post = (url, body = {}) => call('POST', url, body);
export const patch = (url, body) => call('PATCH', url, body);
export const del = (url) => call('DELETE', url);

export async function sendSubtitles(url, file, as) {
  const res = await fetch(`${url}/subtitles`, { method: 'POST', headers: { 'x-synaplex': '1', 'x-as': as, 'content-type': 'application/octet-stream' }, body: file });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || L`字幕沒有載入成功，請再試一次`);
  return data;
}

export function upload(file, options, onProgress) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/videos');
    x.setRequestHeader('x-synaplex', '1');
    x.setRequestHeader('x-filename', encodeURIComponent(file.name));
    x.setRequestHeader('x-options', encodeURIComponent(JSON.stringify(options)));
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    x.onerror = () => reject(new Error(L`檔案沒有傳完，請再試一次`));
    x.onload = () => {
      let data = {};
      try { data = JSON.parse(x.responseText); } catch { /* 用下面的預設訊息 */ }
      if (x.status < 300) resolve(data); else reject(new Error(data.error || L`檔案沒有傳完，請再試一次`));
    };
    x.send(file);
  });
}

/** 送出問題，逐一回呼伺服器串流回來的事件。 */
export async function askStream(id, body, onEvent, signal) {
  const res = await fetch(`/api/videos/${id}/ask`, { method: 'POST', signal, headers: { 'x-synaplex': '1', 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || L`發生未預期的錯誤`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = ''; let finished = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let cut;
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const ev = JSON.parse(buf.slice(6, cut));
      buf = buf.slice(cut + 2);
      if (ev.error) throw new Error(ev.error);
      if (ev.done) finished = true; else onEvent(ev);
    }
  }
  if (!finished) throw new Error(L`回答中斷了，請再問一次`);
}
