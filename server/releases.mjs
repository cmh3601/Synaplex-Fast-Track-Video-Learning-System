import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { DATA, INSTALLED } from './config.mjs';
import { L } from './i18n.mjs';

/** 下載版的 App 沒有 git，改看 GitHub 上最新發佈的安裝檔。 */
const LATEST = process.env.SYNAPLEX_RELEASES || 'https://api.github.com/repos/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest';
/** Mac 下載版。從原始碼執行、測試時指定假的發佈頁，則走 Windows 安裝程式這條路。 */
export const MAC = INSTALLED && process.platform === 'darwin';
const FOLDER = path.join(DATA, 'update');
/** Windows App 也用這個檔名找安裝程式，修改時要連 windows/Program.cs 一起改。 */
export const SETUP = path.join(FOLDER, MAC ? 'Synaplex.dmg' : 'Synaplex-Setup.exe');

const get = async (url, timeout) => {
  const res = await fetch(url, { headers: { 'user-agent': 'Synaplex' }, signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  return res;
};

/** 最新的安裝檔；還沒發佈過，或缺少安裝檔、雜湊值時回傳 null。 */
export async function latest() {
  let release;
  try { release = await (await get(LATEST, 30000)).json(); } catch (err) { if (err.status === 404) return null; throw err; }
  const version = /^v(\d+\.\d+\.\d+)$/.exec(release.tag_name)?.[1];
  const asset = (name) => release.assets?.find((a) => a.name === name);
  const setup = asset(MAC ? `Synaplex-Mac-${version}-arm64.dmg` : `Synaplex-Setup-${version}-x64.exe`);
  const sha256 = /^sha256:([0-9a-f]{64})$/.exec(setup?.digest ?? '')?.[1];
  if (!version || !sha256) return null;
  const notes = asset('CHANGELOG.md');
  const log = notes ? await (await get(notes.browser_download_url, 30000)).text().catch(() => '') : '';
  return { version, url: setup.browser_download_url, sha256, log };
}

/** 下載安裝檔，內容和 GitHub 公布的雜湊值相同才留下。 */
export async function download({ url, sha256 }) {
  discard();
  fs.mkdirSync(FOLDER, { recursive: true });
  const hash = createHash('sha256'); const part = `${SETUP}.part`;
  try {
    const res = await get(url, 30 * 60 * 1000);
    await pipeline(Readable.fromWeb(res.body), async function* check(chunks) { for await (const c of chunks) { hash.update(c); yield c; } }, fs.createWriteStream(part));
  } catch { discard(); throw new Error(L`無法下載新版，請檢查網路後再試一次。`); }
  if (hash.digest('hex') !== sha256) { discard(); throw new Error(L`下載的安裝程式不完整，請再試一次。`); }
  fs.renameSync(part, SETUP);
}

/** 清掉用過的安裝檔。它還開著時刪不掉，下次啟動再刪。 */
export function discard() { try { fs.rmSync(FOLDER, { recursive: true, force: true }); } catch { /* 下次再刪 */ } }
