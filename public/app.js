import { button, fill, h, icon, iconButton } from './lib/dom.js';
import * as api from './lib/api.js';
import { library } from './views/library.js';
import { add } from './views/add.js';
import { workbench } from './views/workbench.js';
import { read } from './views/read.js';
import { search } from './views/search.js';
import { settings } from './views/settings.js';

const main = document.getElementById('main');
const topbar = document.getElementById('topbar');
const routes = [
  [/^\/$/, library], [/^\/v\/([a-f0-9]{16})$/, workbench], [/^\/v\/([a-f0-9]{16})\/read$/, read], [/^\/add$/, add], [/^\/search$/, search], [/^\/settings$/, settings],
];

export const app = { state: null, navigate, setTitle, sendFiles, takeFiles, pickFiles, async refresh() { this.state = await api.get('/api/state'); return this.state; } };

function setTitle(t) { document.title = t ? `${t}｜知萃` : '知萃 Synaplex'; }
function navigate(url, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', url);
  render();
}

/* ---------- 換頁 ---------- */

let leave = null; let turn = 0;
async function render() {
  leave?.(); leave = null;
  for (const d of document.querySelectorAll('body > dialog')) d.close(''); // 換頁時收掉開著的視窗，等同取消
  const mine = ++turn;
  const { pathname } = location;
  for (const a of topbar.querySelectorAll('nav a')) {
    const on = a.pathname === '/' ? pathname === '/' || pathname === '/add' || pathname.startsWith('/v/') : pathname === a.pathname;
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  document.getElementById('q').value = pathname === '/search' ? new URLSearchParams(location.search).get('q') ?? '' : '';
  const hit = routes.map(([re, view]) => [re.exec(pathname), view]).find(([m]) => m);
  const root = h('div', { cls: 'view' });
  main.replaceChildren(root);
  window.scrollTo(0, 0);
  try {
    if (!hit) { setTitle('找不到頁面'); fill(root, message('找不到這個頁面', '網址可能打錯了，或影片已經刪除。', h('a', { href: '/', cls: 'btn btn-primary' }, h('span', null, '回影片庫')))); return; }
    app.state ??= await app.refresh();
    if (mine !== turn) return;
    // 已經離開的頁面晚到的結果，不能再改標題或把人帶到別頁
    const here = { ...app, get state() { return app.state; }, set state(s) { app.state = s; }, refresh: () => app.refresh(), setTitle: (t) => { if (mine === turn) setTitle(t); }, navigate: (...a) => { if (mine === turn) navigate(...a); } };
    const cleanup = await hit[1](root, here, hit[0].slice(1));
    if (mine === turn) leave = cleanup; else cleanup?.();
  } catch (err) {
    if (mine !== turn) return;
    fill(root, message('這一頁打不開', err.message, button('重新載入', { cls: 'btn btn-primary', onclick: render })));
  }
}
export const message = (title, text, ...actions) => h('div', { cls: 'message' }, h('h1', null, title), h('p', null, text), actions.length > 0 && h('div', { cls: 'row' }, actions));

document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.origin !== location.origin || a.target || a.hasAttribute('download') || a.getAttribute('href').startsWith('#')) return;
  e.preventDefault();
  navigate(a.href);
  main.focus({ preventScroll: true });
});
window.addEventListener('popstate', render);

/* ---------- 頂列 ---------- */

const logo = () => {
  const el = h('a', { href: '/', cls: 'brand', 'aria-label': '知萃 Synaplex，回影片庫' });
  el.append(h('span', { cls: 'brand-mark', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('span', { cls: 'brand-zh' }, '知萃'), h('span', { cls: 'brand-en' }, 'Synaplex'));
  return el;
};
topbar.append(logo(),
  h('form', { cls: 'search', role: 'search', onsubmit: (e) => { e.preventDefault(); const q = document.getElementById('q').value.trim(); if (q) navigate(`/search?q=${encodeURIComponent(q)}`); } },
    icon('search'), h('input', { id: 'q', name: 'q', type: 'search', 'aria-label': '搜尋逐字稿、筆記與重點', placeholder: matchMedia('(max-width: 40rem)').matches ? '搜尋' : '搜尋逐字稿、筆記與重點', autocomplete: 'off', maxlength: '100' })),
  h('nav', { 'aria-label': '主要' }, h('a', { href: '/' }, '影片庫'), h('a', { href: '/settings' }, '設定'),
    iconButton('theme', '切換深色或淺色', { onclick() {
      const next = document.documentElement.dataset.mode === 'light' ? 'dark' : 'light';
      document.documentElement.dataset.mode = next;
      try { localStorage.setItem('synaplex.theme', next); } catch { /* 只影響下次開啟時的預設 */ }
    } })));
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.target.closest('input, textarea, dialog')) { e.preventDefault(); document.getElementById('q').focus(); }
});

/* ---------- 放入影片：換頁也不會中斷 ---------- */

const tray = document.getElementById('uploads');
const pending = []; let sending = false; let waiting = [];
const looksMedia = (f) => /^(video|audio)\//.test(f.type) || /\.(mp4|m4v|mov|mkv|webm|avi|wmv|flv|ts|mpe?g|3gp|mp3|m4a|wav|aac|flac|ogg|opus|wma)$/i.test(f.name);

/** 選好檔案後先到「放入影片」頁決定語言與翻譯。 */
function chooseFiles(files) {
  if (!files.length) return;
  if (/^\/v\/[a-f0-9]{16}$/.test(location.pathname) && files.length === 1 && /\.(srt|vtt)$/i.test(files[0].name)) { window.dispatchEvent(new CustomEvent('subtitle-dropped', { detail: files[0] })); return; }
  if (location.pathname === '/add') { window.dispatchEvent(new CustomEvent('files-chosen', { detail: files })); return; }
  waiting = files; navigate('/add');
}
export function takeFiles() { const f = waiting; waiting = []; return f; }

export function sendFiles(files, options) {
  for (const file of files) {
    const bar = h('i');
    const note = h('span', { cls: 'upload-note' }, '等待中');
    const row = h('div', { cls: 'upload' }, h('span', { cls: 'upload-name' }, file.name), note, h('div', { cls: 'bar', 'aria-hidden': 'true' }, bar));
    tray.append(row);
    if (!looksMedia(file)) { fail(row, note, '這不是影片或音檔'); continue; }
    pending.push({ file, options, bar, note, row });
  }
  drain();
}
function fail(row, note, text) {
  row.classList.add('is-error'); note.textContent = text;
  row.append(iconButton('close', '關閉這則訊息', { onclick: () => row.remove() }));
}
async function drain() {
  if (sending) return;
  sending = true;
  while (pending.length) {
    const { file, options, bar, note, row } = pending[0];
    try {
      note.textContent = '正在複製到影片庫';
      const v = await api.upload(file, options, (p) => bar.style.setProperty('transform', `scaleX(${p})`));
      row.remove();
      window.dispatchEvent(new CustomEvent('library-changed', { detail: v }));
    } catch (err) { fail(row, note, err.message); }
    pending.shift();
  }
  sending = false;
}
window.addEventListener('beforeunload', (e) => { if (sending) e.preventDefault(); });

const picker = h('input', { type: 'file', accept: 'video/*,audio/*,.mkv', multiple: true, hidden: true, onchange() { chooseFiles([...picker.files]); picker.value = ''; } });
document.body.append(picker);
export function pickFiles() { picker.click(); }

const drop = document.getElementById('drop'); let depth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth += 1; drop.hidden = false; } });
window.addEventListener('dragleave', (e) => { if (hasFiles(e)) { depth = Math.max(0, depth - 1); drop.hidden = depth === 0; } });
window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault(); depth = 0; drop.hidden = true;
  chooseFiles([...e.dataTransfer.files]);
});

render();
