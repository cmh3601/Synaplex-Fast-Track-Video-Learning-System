import { button, day, fill, h } from '../lib/dom.js';
import * as api from '../lib/api.js';
import { L } from '../lib/i18n.js';

const REPO = 'https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System';
const DONE = 'synaplex.updated';

/** 設定頁的「版本更新」。每週自動檢查，但只有按下按鈕才會下載和安裝。 */
export function updateSection(app) {
  let state = null; let busy = false;
  const line = h('p', null, L`目前版本 ${app.state.version}`);
  const result = h('div', { cls: 'update-result', 'aria-live': 'polite' });
  const auto = h('input', { type: 'checkbox', checked: true, async onchange() {
    try { show(await api.post('/api/update/auto', { on: auto.checked })); } catch (err) { auto.checked = !auto.checked; say(err.message, true); }
  } });
  const check = button(L`檢查更新`, { async onclick() {
    if (busy) return;
    lock(true, L`檢查中`);
    try { show(await api.post('/api/update/check'), true); } catch (err) { say(err.message, true); }
    lock(false);
  } });
  const say = (text, bad = false) => fill(result, h('p', { cls: bad ? 'is-error' : null }, text));
  const lock = (on, label = L`檢查更新`) => { busy = on; check.disabled = on; check.lastChild.textContent = label; };

  function show(next, asked = false) {
    state = next; auto.checked = state.auto;
    app.showUpdate(state);
    if (!state.supported) {
      controls.hidden = true;
      fill(result, h('p', null, L`這份知萃不是用 git 下載的，無法自動更新。`, h('a', { href: REPO, target: '_blank', rel: 'noreferrer' }, L`到 GitHub 下載新版`)));
      return;
    }
    line.textContent = L`目前版本 ${state.current}${state.checked ? L`，上次檢查 ${day(state.checked)}` : ''}`;
    if (!state.available) { if (asked) say(L`已經是最新版本。`); else if (state.error) say(state.error, true); else fill(result); return; }
    fill(result, h('div', { cls: 'notice desk update-new' }, h('h3', null, L`有新版本 ${state.latest}`),
      state.changes.map((c) => h('div', null, state.changes.length > 1 && h('p', { cls: 'quiet' }, c.version), h('ul', null, c.items.map((x) => h('li', null, x))))),
      state.blocked ? h('p', { cls: 'is-error' }, state.blocked)
        : [h('p', { cls: 'quiet' }, state.setup ? L`會先備份資料庫，下載完成後關閉知萃並安裝新版。影片和筆記都會保留。` : L`會先備份資料庫並試開新版，成功後才切換。影片和筆記都會保留。`), button(L`下載並更新到 ${state.latest}`, { cls: 'btn btn-primary', onclick: (e) => install(e.currentTarget) })]));
  }

  async function install(go) {
    if (busy) return;
    lock(true); go.disabled = true; go.lastChild.textContent = state.setup ? L`正在下載新版⋯` : L`正在下載並測試新版⋯`;
    const { run } = app.state;
    let done;
    try { done = await api.post('/api/update/install'); } catch (err) { lock(false); say(err.message, true); return; }
    if (done.app === 'setup') {
      lock(false);
      if (!window.chrome?.webview) { say(L`安裝程式已經下載到影片庫的 update 資料夾。請結束知萃，再打開它完成更新。`); return; }
      say(L`已下載新版，知萃會關閉並開啟安裝程式。`); window.chrome.webview.postMessage('install-update'); // 由 Windows App 接手
      return;
    }
    go.lastChild.textContent = L`正在重新啟動⋯`;
    try { sessionStorage.setItem(DONE, JSON.stringify(done)); } catch { /* 只是少了完成訊息 */ }
    for (let i = 0; i < 120; i += 1) {
      await new Promise((r) => { setTimeout(r, 500); });
      const now = await api.get('/api/state').catch(() => null);
      if (now && now.run !== run) { history.replaceState(null, '', '/settings#update'); location.reload(); return; }
    }
    say(L`新版已經裝好，但沒有自動重新啟動。請結束知萃再重新打開。`, true);
  }

  const controls = h('div', { cls: 'row' }, check, h('label', { cls: 'check' }, auto, h('span', null, L`每週自動檢查一次`)));
  const el = h('section', { cls: 'setting', id: 'update' }, h('h2', null, L`版本更新`), h('div', { cls: 'update' }, line, controls, result));

  api.get('/api/update').then((s) => {
    show(s);
    let done = null;
    try { done = JSON.parse(sessionStorage.getItem(DONE)); sessionStorage.removeItem(DONE); } catch { /* 沒有完成訊息 */ }
    if (done?.version === s.current) say(L`已更新到 ${s.current}。${{ rebuilt: L`請結束知萃再重新打開，視窗的更新才會生效。`, failed: L`但 Mac 視窗沒有更新成功，請在終端機執行 app/build.sh。` }[done.app] ?? ''}`);
    if (location.hash === '#update') el.scrollIntoView(); // 內容載入後高度才確定
  }).catch((err) => say(err.message, true));
  return el;
}
