import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

/* 安裝程式只能在 Windows 上製作和執行；這裡先擋下在任何系統都看得出來的錯誤。 */
const read = (f) => fs.readFileSync(f, 'utf8');
const nsi = read('windows/installer.nsi'); const build = read('windows/build.ps1');

test('Windows 工具要有 BOM，才不會用系統編碼讀錯中文', () => {
  const files = fs.readdirSync('windows').filter((f) => /\.(ps1|nsi)$/.test(f)); assert.equal(files.length, 3);
  for (const f of files) assert.equal(read(`windows/${f}`).codePointAt(0), 0xfeff, f);
});

test('解除安裝只刪知萃自己的檔案，不會整個資料夾刪掉', () => {
  const code = nsi.replace(/;.*$/gm, '');
  assert.ok(!/RMDir\s+\/r\s+(\/REBOOTOK\s+)?"?\$INSTDIR"?\s*$/im.test(code));
  assert.ok(!/taskkill[^']*\/T/i.test(code), '由知萃開啟的安裝程式會把自己一起關掉');
  const removed = new Set([...code.matchAll(/"\$INSTDIR\\([^"\\]+)"/g)].map((m) => m[1]));
  // 裝進去的每一項（build.ps1 放進 $Stage 的）都要會移除
  const staged = [...build.matchAll(/^Copy-Item \(Join-Path \$\w+ '([^']+)'\) \$Stage(?: -Recurse)?\s*$/gm)].map((m) => m[1].split('\\').at(-1));
  assert.ok(staged.length >= 10); assert.deepEqual([...staged, 'runtime', 'licenses'].filter((f) => !removed.has(f)), []);
});

test('問程式狀態時直接連 127.0.0.1；Windows 連 localhost 要先等 IPv6 失敗，會超過逾時', () => {
  assert.match(read('windows/Program.cs'), /ApiUrl = "http:\/\/127\.0\.0\.1:"[\s\S]*GetStringAsync\(ApiUrl/);
  for (const f of ['build.ps1', 'test-installer.ps1']) assert.doesNotMatch(read(`windows/${f}`), /RestMethod 'http:\/\/localhost/);
});

test('App 和伺服器用同一個位置放下載好的安裝程式', () => {
  assert.match(read('server/releases.mjs'), /path\.join\(DATA, 'update'\)[\s\S]*'Synaplex-Setup\.exe'/);
  assert.match(read('windows/Program.cs'), /Path\.Combine\(_dataDir, "update", "Synaplex-Setup\.exe"\)/);
});
