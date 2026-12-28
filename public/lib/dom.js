import { L, LANG, LOCALE } from './i18n.js';

/** 建立元素。文字一律以文字節點加入，不解析 HTML。 */
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'vars') for (const [n, x] of Object.entries(v)) el.style.setProperty(n, x);
    else if (k === 'value' || k === 'checked' || k === 'muted' || k === 'selected') el[k] = v;
    else el.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
export const fill = (el, ...kids) => { el.replaceChildren(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false)); return el; };

const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs ?? {})) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

const ICONS = {
  play: 'M8 5.5v13l10.5-6.5z', pause: 'M8 5.5v13M16 5.5v13', back: 'M11 7 6 12l5 5M18 7l-5 5 5 5', forward: 'M13 7l5 5-5 5M6 7l5 5-5 5',
  search: 'M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6 6 18', check: 'M5 12.5l4.5 4.5L19 7.5',
  more: 'M5.5 12h.01M12 12h.01M18.5 12h.01', pen: 'M5 19l1-4L16 5l3 3L9 18z', caption: 'M4 6h16v12H4zM7.5 14.5h5M15 14.5h1.5M7.5 11h2M12 11h4.5',
  full: 'M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15', theme: 'M12 4a8 8 0 1 0 0 16zM12 4a8 8 0 0 1 0 16', note: 'M6 4h12v11l-5 5H6zM13 20v-5h5',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', alert: 'M12 4 3 20h18zM12 10v4.5M12 17.3v.01', eye: 'M3 12c3-5 6-6.5 9-6.5s6 1.5 9 6.5c-3 5-6 6.5-9 6.5S6 17 3 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  repeat: 'M5 11V9a3 3 0 0 1 3-3h11M16 3l3 3-3 3M19 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3', merge: 'M12 20V5M6.5 10.5 12 5l5.5 5.5', trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7', read: 'M12 7c-2-1.5-4.5-2-8-2v13c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2V5c-3.5 0-6 .5-8 2zM12 7v13',
  stop: 'M7 7h10v10H7z', send: 'M12 19V5M6 11l6-6 6 6',
};
export const icon = (name) => svg('svg', { viewBox: '0 0 24 24', class: `icon icon-${name}`, 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] }));

export const button = (label, props = {}, iconName) => h('button', { type: 'button', cls: 'btn', ...props }, iconName && icon(iconName), h('span', null, label));
export const iconButton = (name, label, props = {}) => h('button', { type: 'button', cls: 'icon-btn', 'aria-label': label, title: label, ...props }, icon(name));

/** 中文輸入法正在選字。Safari 選字的 Enter 不會標示 isComposing，要看 keyCode。 */
export const composing = (e) => e.isComposing || e.keyCode === 229;
/** 內容還在抓取時也能複製：Safari 只接受在按下按鈕的當下就開始寫入，所以交給它一個稍後才完成的內容。 */
export const copyText = (text) => navigator.clipboard.write([new ClipboardItem({ 'text/plain': Promise.resolve(text).then((t) => new Blob([t], { type: 'text/plain' })) })]);

/** 偏好設定；瀏覽器不允許儲存時就只在這次有效。 */
export const pref = {
  get(k, fallback) { try { return localStorage.getItem(`synaplex.${k}`) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(`synaplex.${k}`, v); } catch { /* 只影響下次的預設 */ } },
};

export function clock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const hh = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  return `${hh ? `${hh}:` : ''}${mm}:${String(s % 60).padStart(2, '0')}`;
}
/** 給報讀軟體聽的時間。 */
export const spoken = (sec) => { const s = Math.floor(sec || 0); return L`${s >= 60 ? L`${Math.floor(s / 60)} 分 ` : ''}${s % 60} 秒`; };
export const day = (ms) => new Intl.DateTimeFormat(LOCALE, { year: 'numeric', month: LANG === 'en' ? 'short' : 'numeric', day: 'numeric' }).format(ms);

/** 影片庫和影片頁共用；寫出片名，才不會刪錯。 */
export const confirmRemoval = (title) => confirmDialog({ title: L`刪除「${title}」？`, text: L`知萃裡的影片、逐字稿、筆記和對話都會永久刪除，無法復原。你放入時的原始檔案不受影響。`, action: L`永久刪除` });

/** 確認視窗。回傳使用者是否同意。 */
export function confirmDialog({ title, text, action, extra }) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { cls: 'dialog', 'aria-labelledby': 'dlg-title' },
      h('h2', { id: 'dlg-title' }, title), h('p', null, text), extra,
      h('div', { cls: 'row row-end' },
        button(L`取消`, { onclick: () => dlg.close('') }),
        button(action, { cls: 'btn btn-primary', onclick: () => dlg.close('ok') })));
    dlg.addEventListener('close', () => { dlg.remove(); resolve(dlg.returnValue === 'ok'); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(''); });
    document.body.append(dlg);
    dlg.showModal();
  });
}
