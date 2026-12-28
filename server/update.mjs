import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { DATA, HOST, INSTALLED, ROOT } from './config.mjs';
import { setSetting, setting, snapshot } from './db.mjs';
import { L, lang } from './i18n.mjs';
import { MAC, SETUP, discard, download, latest } from './releases.mjs';

const exec = promisify(execFile);
const WEEK = 7 * 24 * 3600 * 1000;
const REMOTE = 'refs/remotes/origin/main';
/** 下載版的 App 從發佈頁更新，其他都用 git。測試時指定假的發佈頁，也走發佈頁這條路。 */
const RELEASED = INSTALLED || Boolean(process.env.SYNAPLEX_RELEASES);
export const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

/** 只讀公開的內容：不詢問密碼，也不動用電腦裡存的 GitHub 登入資料。 */
async function git(...args) {
  const { stdout } = await exec('git', ['-c', 'credential.helper=', ...args], { cwd: ROOT, timeout: 120000, maxBuffer: 1 << 24, windowsHide: true,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: 'ssh -o BatchMode=yes' } });
  return stdout.trim();
}
const works = (...args) => git(...args).then(() => true, () => false);

/** 比較版本號，a 比較新時大於 0。 */
export function compare(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}
/** 從版本紀錄取出比目前新的條目；每版先寫中文，英文放在「### English」之後。 */
export function changes(text, current, latest, language = 'zh') {
  return text.split(/^## /m).slice(1).map((part) => ({
    version: /^\d+\.\d+\.\d+/.exec(part)?.[0],
    items: ((language === 'en' && part.split(/^### English$/m)[1]) || part.split(/^### /m)[0]).split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2).trim()),
  })).filter((x) => x.version && compare(x.version, current) > 0 && compare(x.version, latest) <= 0);
}

const supported = async () => RELEASED || fs.existsSync(path.join(ROOT, '.git')) && works('rev-parse', '--verify', '-q', 'HEAD');

/** 有自己改過的內容時不更新，免得蓋掉。 */
async function obstacle(release) {
  if (await git('symbolic-ref', '--short', '-q', 'HEAD').catch(() => '') !== 'main') return L`知萃的資料夾目前不在 main 分支，請先切換回去。`;
  if (await git('status', '--porcelain', '--untracked-files=no')) return L`這台電腦上的知萃有還沒發佈的修改。為了不蓋掉它們，先不更新。`;
  if (!await works('merge-base', '--is-ancestor', 'HEAD', REMOTE)) return L`這台電腦上的知萃有 GitHub 上沒有的版本，無法直接更新。`;
  const need = Number(/\d+/.exec(release.engines?.node ?? '')?.[0] ?? 0);
  if (need > Number(process.versions.node.split('.')[0])) return L`新版需要 Node.js ${need} 以上，請先更新 Node.js。`;
  return null;
}

let checking = null; let installing = false;
function fetchLatest() {
  const look = () => (RELEASED ? latest().then((release) => setSetting('update_release', JSON.stringify(release)))
    : git('fetch', '--quiet', '--no-tags', 'origin', `+refs/heads/main:${REMOTE}`));
  checking ??= look()
    .then(() => setSetting('update_checked', String(Date.now())), () => { throw new Error(L`連不上 GitHub，請檢查網路後再試一次。`); })
    .finally(() => { checking = null; });
  return checking;
}
/** 上次檢查時看到的版本。 */
async function known() {
  if (RELEASED) return JSON.parse(setting('update_release', 'null'));
  const release = JSON.parse(await git('show', `${REMOTE}:package.json`));
  return { ...release, log: await git('show', `${REMOTE}:CHANGELOG.md`).catch(() => '') };
}

/** 目前狀態。force 是手動檢查；否則距離上次檢查滿一週才連線。 */
export async function status({ force = false } = {}) {
  const auto = setting('update_auto', 'on') === 'on';
  if (!await supported()) return { supported: false, current: VERSION, auto };
  let error = null;
  if (force || (auto && Date.now() - Number(setting('update_checked', 0)) >= WEEK)) {
    try { await fetchLatest(); } catch (err) { if (force) throw err; error = err.message; }
  }
  const checked = Number(setting('update_checked', 0)) || null;
  const base = { supported: true, current: VERSION, auto, checked, error, available: false };
  let release;
  try { release = await known(); } catch { return base; }
  if (!/^\d+\.\d+\.\d+$/.test(release?.version) || compare(release.version, VERSION) <= 0) return base;
  return { ...base, available: true, latest: release.version, setup: RELEASED && !MAC, changes: changes(release.log, VERSION, release.version, lang()), blocked: RELEASED ? null : await obstacle(release) };
}
export const setAuto = (on) => setSetting('update_auto', on ? 'on' : 'off');

/** 用資料庫的複本試開新版。真正的影片庫和 API key 都不會被碰到。 */
async function trial(copy, version, program = ROOT, node = process.execPath) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'synaplex-trial-'));
  const port = 20000 + Math.floor(Math.random() * 30000);
  const env = { ...process.env, SYNAPLEX_DATA: dir, SYNAPLEX_PORT: String(port), SYNAPLEX_SECRET_FILE: path.join(dir, 'gemini.key') };
  delete env.SYNAPLEX_SUPERVISED;
  delete env.SYNAPLEX_CONTROL; // 試開時沒有人在標準輸入那一頭，留著會讓它一啟動就結束
  fs.copyFileSync(copy, path.join(dir, 'synaplex.db'));
  const p = spawn(node, [path.join(program, 'server/index.mjs')], { env, stdio: 'ignore', windowsHide: true });
  let ended = false; const done = new Promise((r) => { p.once('exit', () => { ended = true; r(); }); p.once('error', () => { ended = true; r(); }); });
  try {
    for (let i = 0; i < 75 && !ended; i += 1) {
      const res = await fetch(`http://${HOST}:${port}/api/videos`, { signal: AbortSignal.timeout(2000) }).catch(() => null);
      if (res?.ok) {
        const state = await (await fetch(`http://${HOST}:${port}/api/state`, { signal: AbortSignal.timeout(5000) })).json();
        return state.version === version;
      }
      await new Promise((r) => { setTimeout(r, 200); });
    }
    return false;
  } catch { return false; } finally {
    if (!ended) p.kill('SIGKILL');
    await done;
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** Mac App 是另外編譯的，它的程式有變動時要重做一份。回傳 null（不必）、'rebuilt' 或 'failed'。 */
async function rebuildApp(before) {
  if (process.platform !== 'darwin' || await works('diff', '--quiet', before, 'HEAD', '--', 'app')) return null;
  const bundle = process.env.SYNAPLEX_APP || '/Applications/知萃.app';
  const project = await exec('/usr/bin/plutil', ['-extract', 'SynaplexProject', 'raw', path.join(bundle, 'Contents/Info.plist')]).then((r) => r.stdout.trim(), () => null);
  if (project !== ROOT) return null; // 沒有安裝 App，或 App 屬於另一份知萃
  return exec(path.join(ROOT, 'app/build.sh'), [ROOT, path.dirname(bundle)], { timeout: 300000 }).then(() => 'rebuilt', (err) => { console.error(L`App 沒有更新：${err.message}`); return 'failed'; });
}

/** 剛讀完的磁碟映像檔可能還在忙，多試幾次。只移除空資料夾：還掛著時它是唯讀的，留著也無害。 */
async function eject(mount) {
  for (let i = 0; i < 5; i += 1) {
    if (await exec('/usr/bin/hdiutil', ['detach', mount, ...(i > 2 ? ['-force'] : [])], { timeout: 60000 }).then(() => true, () => false)) break;
    await new Promise((r) => { setTimeout(r, 1000); });
  }
  try { fs.rmdirSync(mount); } catch { /* 還掛著 */ }
}
/**
 * Mac 下載版：從安裝檔取出新的 App，試開成功才換掉舊的，失敗時舊的完全沒動過。
 * 先放在同一個資料夾再改名，中途停電也至少有一個完整的 App。
 */
async function swapApp(copy, version) {
  const bundle = path.resolve(ROOT, '../../..'); // 知萃.app/Contents/Resources/program
  const [fresh, old] = ['new', 'old'].map((x) => path.join(path.dirname(bundle), `.synaplex.${x}.app`));
  const clear = (dir) => fs.rmSync(dir, { recursive: true, force: true });
  const mount = fs.mkdtempSync(path.join(os.tmpdir(), 'synaplex-mount-'));
  try {
    clear(fresh); clear(old);
    await exec('/usr/bin/hdiutil', ['attach', SETUP, '-nobrowse', '-readonly', '-noautoopen', '-mountpoint', mount], { timeout: 120000 });
    await exec('/usr/bin/ditto', [path.join(mount, '知萃.app'), fresh], { timeout: 300000 });
    await exec('/usr/bin/codesign', ['--verify', '--deep', '--strict', fresh], { timeout: 120000 });
  } catch (err) { console.error(err.message); clear(fresh); throw new Error(L`無法取出新版的 App。請到 GitHub 下載新版，再把它拖進「應用程式」。`); } finally { await eject(mount); }
  const program = path.join(fresh, 'Contents/Resources/program');
  if (!await trial(copy, version, program, path.join(program, 'runtime/node'))) { clear(fresh); throw new Error(L`新版 ${version} 在這台電腦上無法啟動，已退回 ${VERSION}。影片庫沒有受到影響。`); }
  try { fs.renameSync(bundle, old); } catch (err) { console.error(err.message); clear(fresh); throw new Error(L`macOS 不允許換掉目前的 App。請到 GitHub 下載新版，再把它拖進「應用程式」。`); }
  try { fs.renameSync(fresh, bundle); } catch (err) { fs.renameSync(old, bundle); clear(fresh); throw err; }
  try { clear(old); } catch { /* 下次更新時再刪 */ }
}

/**
 * 下載並換成新版；新版開不起來就退回原本的版本。完成後由呼叫的人重新啟動。
 * Windows 安裝版只負責備份和下載（app 是 'setup'），接著由 App 結束自己並打開安裝程式。
 */
export async function install() {
  if (installing) throw new Error(L`正在更新，請稍候。`);
  installing = true;
  try {
    const now = await status({ force: true });
    if (!now.available) throw new Error(L`已經是最新版本。`);
    if (now.blocked) throw new Error(now.blocked);
    const backup = path.join(DATA, 'synaplex.before-update.db');
    snapshot(backup);
    if (RELEASED) {
      await download(await known());
      if (!MAC) return { version: now.latest, app: 'setup' };
      try { await swapApp(backup, now.latest); } finally { discard(); }
      return { version: now.latest, app: 'rebuilt' };
    }
    const before = await git('rev-parse', 'HEAD');
    try { await git('merge', '--ff-only', '--quiet', REMOTE); } catch { throw new Error(L`無法換上新版的檔案，知萃維持原本的版本。資料夾裡可能有同名的檔案。`); }
    if (!await trial(backup, now.latest)) {
      await git('reset', '--keep', '--quiet', before);
      throw new Error(L`新版 ${now.latest} 在這台電腦上無法啟動，已退回 ${VERSION}。影片庫沒有受到影響。`);
    }
    return { version: now.latest, app: await rebuildApp(before) };
  } finally { installing = false; }
}
