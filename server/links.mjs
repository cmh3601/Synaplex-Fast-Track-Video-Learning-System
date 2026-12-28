import fs from 'node:fs';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import { lookup } from 'node:dns';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { L } from './i18n.mjs';

/** 測試時把外部網站換成本機的假伺服器；只接受本機位址。 */
const TEST_BASE = (() => {
  const v = process.env.SYNAPLEX_LINK_BASE;
  if (!v) return null;
  if (new URL(v).hostname !== '127.0.0.1') throw new Error(L`SYNAPLEX_LINK_BASE 只能指向本機，用於測試`);
  return new URL(v).origin;
})();
const LIMIT = 8 * 1024 ** 3;

/** 判斷網址是哪一種來源；看不懂時丟出能照著做的說明。 */
export function classify(raw) {
  let u;
  try { u = new URL(String(raw ?? '').trim()); } catch { throw new Error(L`這不是完整的網址，請從 https:// 開始貼上`); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error(L`只支援 http 和 https 網址`);
  if (u.username || u.password) throw new Error(L`網址裡不能包含帳號密碼`);
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  if (['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(host)) {
    const id = host === 'youtu.be' ? u.pathname.slice(1).split('/')[0] : u.searchParams.get('v') ?? /^\/(?:shorts|live|embed|v)\/([^/?]+)/.exec(u.pathname)?.[1];
    if (!/^[\w-]{11}$/.test(id ?? '')) throw new Error(L`這個 YouTube 網址不是單支影片，請打開影片後複製網址`);
    return { type: 'youtube', id, url: `https://www.youtube.com/watch?v=${id}` };
  }
  if (host === 'drive.google.com' || host === 'drive.usercontent.google.com') {
    if (/\/folders\//.test(u.pathname)) throw new Error(L`這是雲端硬碟的資料夾，請改貼單一影片的共用連結`);
    const id = /\/file\/(?:u\/\d+\/)?d\/([\w-]+)/.exec(u.pathname)?.[1] ?? u.searchParams.get('id');
    if (!/^[\w-]{10,}$/.test(id ?? '')) throw new Error(L`看不懂這個雲端硬碟網址，請用「共用」裡的「複製連結」`);
    return { type: 'drive', id, url: `https://drive.google.com/file/d/${id}/view` };
  }
  return { type: 'direct', url: u.href };
}

/** 給匯出檔和 AI 助理看的來源。直連網址的參數可能含有下載授權，不對外提供。 */
export const publicSource = (link) => { if (link.type !== 'direct') return link.url; const u = new URL(link.url); return u.origin + u.pathname; };

/** YouTube 公開的影片資訊；不公開或不存在的影片在這裡就會擋下。 */
export async function youtubeInfo(id) {
  const target = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
  const res = await fetch(`${TEST_BASE ?? 'https://www.youtube.com'}/oembed?format=json&url=${target}`, { signal: AbortSignal.timeout(15000) })
    .catch(() => { throw new Error(L`連不上 YouTube，請檢查網路連線`); });
  if (!res.ok) throw new Error(L`讀不到這支 YouTube 影片。只有公開影片可以使用，私人、不公開或已刪除的都不行`);
  const d = await res.json();
  return { title: String(d.title ?? L`YouTube 影片`).slice(0, 200), author: String(d.author_name ?? '').slice(0, 100) };
}

export async function youtubePoster(id) {
  const res = await fetch(`${TEST_BASE ?? 'https://i.ytimg.com'}/vi/${id}/hqdefault.jpg`, { signal: AbortSignal.timeout(15000) }).catch(() => null);
  return res?.ok ? Buffer.from(await res.arrayBuffer()) : null;
}

function isPrivate(ip) {
  if (net.isIPv6(ip)) {
    // 內嵌 IPv4 的位址有「::ffff:127.0.0.1」和「::ffff:7f00:1」兩種寫法，都要還原再檢查。
    const dotted = /:(\d+\.\d+\.\d+\.\d+)$/.exec(ip)?.[1];
    if (dotted) return isPrivate(dotted);
    const hex = /^(?:::ffff:|::|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(ip);
    if (hex) { const n = (parseInt(hex[1], 16) << 16 | parseInt(hex[2], 16)) >>> 0; return isPrivate([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.')); }
    return !/^[23]/.test(ip); // 公開的 IPv6 都在 2000::/3，其餘一律拒絕
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168);
}

/** 解析和連線用的是同一組位址，外部網站無法在檢查之後把網域改指到內部。 */
function publicOnly(host, opts, done) {
  lookup(host, { ...opts, all: true }, (err, list) => {
    if (err) return done(err);
    if (list.some((a) => isPrivate(a.address))) return done(Object.assign(new Error('private address'), { code: 'EPRIVATE' }));
    return opts.all ? done(null, list) : done(null, list[0].address, list[0].family);
  });
}
function get(url, signal) {
  const trusted = url.origin === TEST_BASE;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!trusted && net.isIP(host) && isPrivate(host)) throw new Error(L`不能使用區域網路或這台電腦的網址`);
  return new Promise((resolve, reject) => {
    const req = (url.protocol === 'https:' ? https : http).get(url, { signal, agent: false, headers: { 'user-agent': 'Synaplex' }, ...(!trusted && { lookup: publicOnly }) }, resolve);
    req.setTimeout(60000, () => req.destroy(new Error('timeout')));
    req.on('error', (err) => {
      if (signal?.aborted) reject(err);
      else if (err.code === 'EPRIVATE') reject(new Error(L`不能使用區域網路或這台電腦的網址`));
      else reject(new Error(err.code === 'ENOTFOUND' ? L`找不到這個網站，請檢查網址` : L`連不上這個網址`));
    });
  });
}
async function openPublic(start, signal) {
  let url = new URL(start);
  for (let hop = 0; hop < 6; hop += 1) {
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error(L`這個網址轉到了不支援的位置`);
    const res = await get(url, signal);
    if (res.statusCode < 300 || res.statusCode >= 400 || !res.headers.location) return res;
    res.destroy();
    url = new URL(res.headers.location, url);
  }
  throw new Error(L`這個網址轉址太多次`);
}

function nameFrom(res, link) {
  const cd = res.headers['content-disposition'] ?? '';
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd)?.[1];
  const plain = /filename="?([^";]+)"?/i.exec(cd)?.[1];
  try {
    if (star) return decodeURIComponent(star);
    if (plain) return Buffer.from(plain, 'latin1').toString('utf8');
    return decodeURIComponent(new URL(link.url).pathname.split('/').pop());
  } catch { return ''; }
}

/** 把雲端硬碟或影片直連的檔案存到 dest，回傳原始檔名與大小。 */
export async function download(link, dest, { signal, onProgress }) {
  const url = link.type === 'drive'
    ? `${TEST_BASE ?? 'https://drive.usercontent.google.com'}/download?id=${link.id}&export=download&confirm=t`
    : link.url;
  const res = await openPublic(url, signal);
  const type = res.headers['content-type'] ?? '';
  const ok = res.statusCode < 300;
  const failed = !ok || /^text\/|json|xml/.test(type);
  if (failed) {
    res.destroy();
    if (link.type === 'drive') throw new Error(L`雲端硬碟沒有交出檔案。請在「共用」把一般存取權改成「知道連結的任何人」，再試一次`);
    throw new Error(ok ? L`這個網址是網頁，不是影片檔。請改用 YouTube 網址，或先把影片存到電腦再放進來` : L`對方網站拒絕提供檔案（狀態碼 ${res.statusCode}）`);
  }
  const total = Number(res.headers['content-length']) || 0;
  if (total > LIMIT) throw new Error(L`檔案超過 8 GB，請先下載到電腦再放進來`);
  let got = 0;
  const meter = new Transform({ transform(chunk, _, done) {
    got += chunk.length;
    if (got > LIMIT) { done(new Error(L`檔案超過 8 GB，請先下載到電腦再放進來`)); return; }
    onProgress?.(total ? got / total : null, got); done(null, chunk);
  } });
  try { await pipeline(res, meter, fs.createWriteStream(dest, { mode: 0o600 }), { signal }); }
  catch (err) { if (signal?.aborted || /8 GB/.test(err.message)) throw err; throw new Error(L`下載中斷了，請再試一次`); }
  if (!got || (total && got !== total)) throw new Error(L`檔案沒有下載完整，請再試一次`);
  return { filename: nameFrom(res, link).normalize('NFC').replace(/[/\\]/g, '_').slice(0, 200), size: got };
}
