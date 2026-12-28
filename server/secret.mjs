import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { L } from './i18n.mjs';

const SERVICE = process.env.SYNAPLEX_KEYCHAIN_SERVICE || 'Synaplex Gemini API key';
const ACCOUNT = 'synaplex';
export const KEY_PATTERN = /^[A-Za-z0-9._-]{20,300}$/;

/**
 * 金鑰的存放方式：macOS 用鑰匙圈；Windows 用 DPAPI 加密後存檔，只有同一個使用者帳號能解開；
 * 其他系統用權限 0600 的檔案，放在影片庫之外，備份或分享 data 時才不會帶出金鑰。
 * SYNAPLEX_SECRET_FILE 可以改成指定的檔案，測試和試開新版時不會碰到真正的金鑰。
 */
const OVERRIDE = process.env.SYNAPLEX_SECRET_FILE || null;
const STORE = OVERRIDE ? 'file' : { darwin: 'keychain', win32: 'dpapi' }[process.platform] ?? 'file';
const FILE = OVERRIDE || path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'synaplex', 'gemini.key');
const DPAPI_FILE = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Synaplex', 'gemini.key.dpapi');

function exec(cmd, args, stdin, timeout = 0) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true, timeout });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stdin.on('error', () => {}); // 程式沒能啟動時，由結束代碼回報
    p.on('error', () => resolve({ code: 1, out: '' }));
    p.on('close', (code) => resolve({ code, out: out.trim() }));
    p.stdin.end(stdin ?? '');
  });
}

/* ---------- macOS 鑰匙圈 ---------- */

const security = (args, stdin) => exec('/usr/bin/security', args, stdin);
async function readKeychain() {
  const { code, out } = await security(['find-generic-password', '-a', ACCOUNT, '-s', SERVICE, '-w']);
  return code === 0 && out ? out : null;
}

/* ---------- 檔案 ---------- */

function readFile(file) {
  try { return fs.readFileSync(file, 'utf8').trim() || null; } catch { return null; }
}
/** 先寫到旁邊再換掉，中途失敗時舊的金鑰還在。 */
function writeFile(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(`${file}.tmp`, text, { mode: 0o600 });
  fs.renameSync(`${file}.tmp`, file);
}

/* ---------- Windows DPAPI ---------- */

const POWERSHELL = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
/** 金鑰走標準輸入，不會出現在系統的程序清單裡；entropy 把密文綁在這個用途上。 */
const DPAPI = (action) => [
  "$ErrorActionPreference = 'Stop'",
  'Add-Type -AssemblyName System.Security',
  "$entropy = [Text.Encoding]::UTF8.GetBytes('Synaplex Gemini API key')",
  '$text = [Console]::In.ReadToEnd().Trim()',
  action === 'protect'
    ? "$bytes = [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($text), $entropy, 'CurrentUser'); [Console]::Out.Write([Convert]::ToBase64String($bytes))"
    : "$bytes = [Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($text), $entropy, 'CurrentUser'); [Console]::Out.Write([Text.Encoding]::UTF8.GetString($bytes))",
].join('; ');
async function dpapi(action, text) {
  const { code, out } = await exec(POWERSHELL, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', DPAPI(action)], text, 30000);
  if (code !== 0 || !out) throw new Error(L`無法使用 Windows 的資料保護功能（DPAPI），請確認這台電腦可以執行 PowerShell。`);
  return out;
}
async function writeDpapi(key) {
  writeFile(DPAPI_FILE, await dpapi('protect', key));
  if (await dpapi('unprotect', readFile(DPAPI_FILE)) !== key) throw new Error(L`無法用 Windows 的資料保護功能存下 API key。`);
  fs.rmSync(FILE, { force: true }); // 確定讀得回來，才刪掉 1.2.0 以前留下的明文檔
}
async function readDpapi() {
  const cipher = readFile(DPAPI_FILE);
  try {
    if (cipher) return await dpapi('unprotect', cipher);
    const plain = readFile(FILE); // 1.2.0 以前在 Windows 上存成明文檔，第一次讀到時改成加密
    if (!plain || !KEY_PATTERN.test(plain)) return null;
    await writeDpapi(plain).catch((err) => console.error(err.message)); // 不能加密時先照常使用，下次再試
    return plain;
  } catch (err) { console.error(err.message); return null; }
}

/* ---------- 對外 ---------- */

const read = () => ({ keychain: readKeychain, dpapi: readDpapi }[STORE] ?? (() => readFile(FILE)))();

let cached; let reading = null;
export async function getKey() {
  if (cached !== undefined) return cached;
  // 啟動時會同時問好幾次；PowerShell 開得慢，只讀一次就好
  reading ??= Promise.resolve(read()).finally(() => { reading = null; });
  const key = await reading;
  if (cached === undefined) cached = key;
  return cached;
}

export async function saveKey(key) {
  if (!KEY_PATTERN.test(key)) throw new Error(L`金鑰格式不正確`);
  if (STORE === 'keychain') {
    // 走標準輸入而不是命令列參數，金鑰才不會出現在系統的程序清單裡。
    await security(['-i'], `add-generic-password -U -a "${ACCOUNT}" -s "${SERVICE}" -w "${key}"\n`);
    if ((await read()) !== key) throw new Error(L`無法寫入 macOS 鑰匙圈，請確認登入鑰匙圈已解鎖`);
  } else if (STORE === 'dpapi') await writeDpapi(key);
  else writeFile(FILE, key);
  cached = key;
}

export async function deleteKey() {
  if (STORE === 'keychain') {
    const { code } = await security(['delete-generic-password', '-a', ACCOUNT, '-s', SERVICE]);
    // 44 代表本來就沒有這個項目，其他代碼都是真的沒刪掉
    if ((code !== 0 && code !== 44) || await read()) throw new Error(L`無法移除 API key，請確認鑰匙圈已解鎖後再試一次`);
  } else for (const file of STORE === 'dpapi' ? [DPAPI_FILE, FILE] : [FILE]) fs.rmSync(file, { force: true });
  cached = null;
}

export async function keyStatus() {
  const key = await getKey();
  return { configured: Boolean(key), last4: key ? key.slice(-4) : null, store: STORE };
}
