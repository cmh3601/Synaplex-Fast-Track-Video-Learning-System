import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { L } from './i18n.mjs';

const SERVICE = process.env.SYNAPLEX_KEYCHAIN_SERVICE || 'Synaplex Gemini API key';
const ACCOUNT = 'synaplex';
/** 沒有鑰匙圈的系統才用檔案，放在影片庫之外，備份或分享 data 時才不會帶出金鑰。 */
const FILE = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'synaplex', 'gemini.key');
const KEYCHAIN = process.platform === 'darwin';
export const KEY_PATTERN = /^[A-Za-z0-9._-]{20,300}$/;

let cached;

function security(args, stdin) {
  return new Promise((resolve) => {
    const p = spawn('/usr/bin/security', args, { stdio: ['pipe', 'pipe', 'ignore'] });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('error', () => resolve({ code: 1, out: '' }));
    p.on('close', (code) => resolve({ code, out: out.trim() }));
    p.stdin.end(stdin ?? '');
  });
}

async function find(account, service) {
  const { code, out } = await security(['find-generic-password', '-a', account, '-s', service, '-w']);
  return code === 0 && out ? out : null;
}
async function read() {
  if (KEYCHAIN) return find(ACCOUNT, SERVICE);
  try { return fs.readFileSync(FILE, 'utf8').trim() || null; } catch { return null; }
}

export async function getKey() {
  if (cached === undefined) cached = await read();
  return cached;
}

export async function saveKey(key) {
  if (!KEY_PATTERN.test(key)) throw new Error(L`金鑰格式不正確`);
  if (KEYCHAIN) {
    // 走標準輸入而不是命令列參數，金鑰才不會出現在系統的程序清單裡。
    await security(['-i'], `add-generic-password -U -a "${ACCOUNT}" -s "${SERVICE}" -w "${key}"\n`);
    if ((await read()) !== key) throw new Error(L`無法寫入 macOS 鑰匙圈，請確認登入鑰匙圈已解鎖`);
  } else {
    fs.mkdirSync(path.dirname(FILE), { recursive: true, mode: 0o700 });
    fs.writeFileSync(FILE, key, { mode: 0o600 });
    fs.chmodSync(FILE, 0o600);
  }
  cached = key;
}

export async function deleteKey() {
  if (KEYCHAIN) {
    const { code } = await security(['delete-generic-password', '-a', ACCOUNT, '-s', SERVICE]);
    // 44 代表本來就沒有這個項目，其他代碼都是真的沒刪掉
    if (code !== 0 && code !== 44) throw new Error(L`無法移除 API key，請確認鑰匙圈已解鎖後再試一次`);
  } else fs.rmSync(FILE, { force: true });
  if (await read()) throw new Error(L`無法移除 API key，請確認鑰匙圈已解鎖後再試一次`);
  cached = null;
}

export async function keyStatus() {
  const key = await getKey();
  return { configured: Boolean(key), last4: key ? key.slice(-4) : null, store: KEYCHAIN ? 'keychain' : 'file' };
}
