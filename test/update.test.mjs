import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

/* 用兩個本機資料夾模擬：hub 是 GitHub 上的版本，mine 是使用者 clone 下來的知萃。全程不連網路。 */
const PORT = 4791;
const base = `http://127.0.0.1:${PORT}`;
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'synaplex-update-')));
const hub = path.join(tmp, 'hub'); const mine = path.join(tmp, 'mine');
process.env.SYNAPLEX_DATA = path.join(tmp, 'unit'); // 載入前先指到暫存位置，測試才不會打開真正的影片庫
const { changes, compare } = await import('../server/update.mjs');
const { close } = await import('../server/db.mjs');
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const env = { ...process.env, SYNAPLEX_PORT: String(PORT), SYNAPLEX_DATA: path.join(tmp, 'data'), SYNAPLEX_KEYCHAIN_SERVICE: `Synaplex update test ${process.pid}`, XDG_CONFIG_HOME: path.join(tmp, 'config'), APPDATA: path.join(tmp, 'config'), SYNAPLEX_GEMINI_BASE: 'http://127.0.0.1:9', SYNAPLEX_CONTROL: 'stdin' };
let server; let exited = false;

const call = async (method, url, body) => {
  const res = await fetch(base + url, { method, headers: { 'x-synaplex': '1' }, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
};
const state = async () => (await call('GET', '/api/state').catch(() => null))?.data;
const waitFor = async (fn) => { for (let i = 0; i < 150; i += 1) { const v = await fn(); if (v) return v; await new Promise((r) => { setTimeout(r, 100); }); } throw new Error('等太久'); };
/** 在假的 GitHub 上發佈新版本。 */
const publish = (version, change = () => {}) => {
  const file = path.join(hub, 'package.json'); const pkg = JSON.parse(fs.readFileSync(file)); pkg.version = version;
  const log = path.join(hub, 'CHANGELOG.md'); fs.writeFileSync(log, fs.readFileSync(log, 'utf8').replace('\n## ', `\n## ${version} (2030-01-01)\n\n- 新功能 ${version}\n\n### English\n\n- Feature ${version}\n\n## `));
  change(pkg); fs.writeFileSync(file, JSON.stringify(pkg, null, 2));
  git(hub, 'add', '-A'); git(hub, 'commit', '-qm', version); return git(hub, 'rev-parse', 'HEAD');
};
const head = () => git(mine, 'rev-parse', 'HEAD');

before(async () => {
  for (const f of execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8' }).split('\0').filter((x) => x && fs.existsSync(x))) {
    fs.mkdirSync(path.dirname(path.join(hub, f)), { recursive: true }); fs.copyFileSync(f, path.join(hub, f));
  }
  fs.writeFileSync(path.join(hub, 'CHANGELOG.md'), '# Changelog\n\n## 0.9.0\n\n- 舊版\n');
  git(hub, 'init', '-qb', 'main'); publish('1.0.0'); git(tmp, 'clone', '-q', hub, mine);
  server = spawn(process.execPath, ['server/index.mjs'], { cwd: mine, env, stdio: ['pipe', 'ignore', 'ignore'] }); // 和 Windows App 啟動的方式相同
  server.once('exit', () => { exited = true; });
  await waitFor(state);
});
after(async () => {
  if (!exited) { const gone = new Promise((r) => { server.once('exit', r); }); server.kill(); await gone; }
  close(); // 這個測試自己也開著資料庫，Windows 不能刪除使用中的檔案
  await fs.promises.rm(tmp, { recursive: true, force: true, maxRetries: 5 }); // rmSync 在 Windows 刪不掉 git 的唯讀檔案
});

test('比較版本號並取出新版本的說明', () => {
  assert.ok(compare('1.10.0', '1.9.9') > 0 && compare('1.2.0', '1.2.0') === 0 && compare('1.2.3', '2.0.0') < 0);
  const log = '# x\n\n## 1.3.0 (a)\n\n- 甲\n\n### English\n\n- A\n\n## 1.2.0\n\n- 乙\n- 丙\n\n## 1.1.0\n\n- 丁\n';
  assert.deepEqual(changes(log, '1.1.0', '1.3.0'), [{ version: '1.3.0', items: ['甲'] }, { version: '1.2.0', items: ['乙', '丙'] }]);
});

test('自動檢查每週一次，可以關閉，手動檢查不受限制', async () => {
  const first = (await call('GET', '/api/update')).data;
  assert.equal(first.available, false); assert.ok(first.auto && first.checked);
  publish('1.1.0');
  assert.equal((await call('GET', '/api/update')).data.available, false, '一週內不會再連線');
  const { data } = await call('POST', '/api/update/check');
  assert.equal(data.latest, '1.1.0'); assert.equal(data.blocked, null);
  assert.deepEqual(data.changes, [{ version: '1.1.0', items: ['新功能 1.1.0'] }]);
  assert.equal((await call('POST', '/api/update/auto', { on: false })).data.auto, false);
  assert.equal((await call('POST', '/api/update/auto', { on: true })).data.auto, true);
});

test('有自己修改過的檔案時不更新，也不動到它', async () => {
  const file = path.join(mine, 'README.md'); const was = fs.readFileSync(file, 'utf8'); const at = head();
  fs.writeFileSync(file, '我的修改');
  assert.match((await call('POST', '/api/update/check')).data.blocked, /還沒發佈的修改/);
  assert.equal((await call('POST', '/api/update/install')).status, 409);
  assert.equal(fs.readFileSync(file, 'utf8'), '我的修改'); assert.equal(head(), at);
  fs.writeFileSync(file, was);
});

test('更新後自動換成新版，原本的程序還在，資料保留', async () => {
  await call('POST', '/api/model', { model: 'gemini-4-neon' });
  const old = await state();
  const { status, data } = await call('POST', '/api/update/install');
  assert.equal(status, 200, JSON.stringify(data)); assert.deepEqual(data, { version: '1.1.0', app: null });
  const now = await waitFor(async () => { const s = await state(); return s && s.run !== old.run && s; });
  assert.equal(now.version, '1.1.0'); assert.equal(now.model, 'gemini-4-neon'); assert.equal(exited, false);
  assert.ok(fs.statSync(path.join(tmp, 'data/synaplex.before-update.db')).size > 0);
  assert.equal((await call('GET', '/api/update')).data.available, false);
});

test('新版打不開時退回原本的版本，程式不中斷', async () => {
  const at = head(); const old = await state();
  publish('1.2.0', () => fs.appendFileSync(path.join(hub, 'server/time.mjs'), '\nthrow new Error("壞掉的版本");\n'));
  const { status, data } = await call('POST', '/api/update/install');
  assert.equal(status, 409); assert.match(data.error, /已退回 1\.1\.0/);
  assert.equal(head(), at); assert.equal((await state()).run, old.run);
  assert.equal(git(mine, 'status', '--porcelain'), '');
});

test('修好後可以再次更新；需要更新的 Node.js 時先擋下', async () => {
  publish('1.3.0', (pkg) => { pkg.engines.node = '>=99'; });
  assert.match((await call('POST', '/api/update/check')).data.blocked, /Node\.js 99/);
  publish('1.4.0', (pkg) => { pkg.engines.node = '>=24'; const f = path.join(hub, 'server/time.mjs'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/\nthrow new Error.*\n/, '\n')); });
  const old = await state();
  assert.equal((await call('POST', '/api/update/install')).status, 200);
  const now = await waitFor(async () => { const s = await state(); return s && s.run !== old.run && s; });
  assert.equal(now.version, '1.4.0'); assert.equal(exited, false, '第二次更新仍由最初的程序看守');
});

test('連不上時說明原因；結束最初的程序會連新版一起結束', async () => {
  fs.renameSync(hub, `${hub}-away`);
  const { status, data } = await call('POST', '/api/update/check');
  assert.ok(status >= 400); assert.match(data.error, /連不上 GitHub/);
  const gone = new Promise((r) => { server.once('exit', r); });
  if (process.platform === 'win32') server.stdin.write('shutdown\n'); else server.kill('SIGTERM'); // Mac App 用訊號，Windows App 用標準輸入
  await gone;
  assert.equal(await state(), undefined);
  fs.renameSync(`${hub}-away`, hub);
});

test('看守的程序被強制結束時，新版也跟著結束，不會占著連接埠', async () => {
  const start = () => spawn(process.execPath, ['server/index.mjs'], { cwd: mine, env, stdio: ['pipe', 'ignore', 'ignore'] });
  const first = start(); const old = await waitFor(state);
  publish('1.5.0');
  await call('POST', '/api/update/check');
  assert.equal((await call('POST', '/api/update/install')).status, 200);
  await waitFor(async () => { const s = await state(); return s && s.run !== old.run; });
  first.kill('SIGKILL');
  await waitFor(async () => !await state());
});

test('Windows 安裝版：從發佈頁檢查，核對雜湊值後才留下安裝程式', async () => {
  const setup = Buffer.from('假的安裝程式'); let digest = createHash('sha256').update(setup).digest('hex'); let tag = 'v9.0.0';
  const page = http.createServer((req, res) => {
    const at = `http://127.0.0.1:${page.address().port}`;
    if (req.url === '/setup') res.end(setup);
    else if (req.url === '/log') res.end('# x\n\n## 9.0.0\n\n- 新的安裝版\n');
    else if (!tag) { res.statusCode = 404; res.end('{}'); }
    else res.end(JSON.stringify({ tag_name: tag, assets: [{ name: 'Synaplex-Setup-9.0.0-x64.exe', digest: `sha256:${digest}`, browser_download_url: `${at}/setup` }, { name: 'CHANGELOG.md', browser_download_url: `${at}/log` }] }));
  });
  await new Promise((r) => { page.listen(0, '127.0.0.1', r); });
  const data = path.join(tmp, 'installed'); const file = path.join(data, 'update/Synaplex-Setup.exe');
  const app = spawn(process.execPath, ['server/index.mjs'], { env: { ...env, SYNAPLEX_DATA: data, SYNAPLEX_RELEASES: `http://127.0.0.1:${page.address().port}/latest` }, stdio: ['pipe', 'ignore', 'ignore'] });
  try {
    const { run } = await waitFor(state);
    const found = (await call('GET', '/api/update')).data;
    assert.deepEqual([found.latest, found.setup, found.blocked, found.changes], ['9.0.0', true, null, [{ version: '9.0.0', items: ['新的安裝版'] }]]);
    const good = digest; digest = '0'.repeat(64);
    const broken = await call('POST', '/api/update/install');
    assert.equal(broken.status, 409); assert.match(broken.data.error, /不完整/); assert.ok(!fs.existsSync(path.dirname(file)));
    digest = good;
    assert.deepEqual((await call('POST', '/api/update/install')).data, { version: '9.0.0', app: 'setup' });
    assert.deepEqual(fs.readFileSync(file), setup); assert.ok(fs.existsSync(path.join(data, 'synaplex.before-update.db')));
    await new Promise((r) => { setTimeout(r, 400); });
    assert.equal((await state()).run, run, '安裝版由 App 結束，伺服器不自己重新啟動');
    tag = null; // 還沒有發佈過安裝程式
    const none = await call('POST', '/api/update/check'); assert.equal(none.status, 200); assert.equal(none.data.available, false);
  } finally {
    const gone = new Promise((r) => { app.once('exit', r); }); app.stdin.write('shutdown\n'); await gone; page.close();
  }
});
