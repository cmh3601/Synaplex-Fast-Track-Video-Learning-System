import { button, h } from './dom.js';
import { L } from './i18n.js';

const KEYS = [
  [L`播放`, [[L`空白鍵`, L`播放或暫停`], ['← →', L`前後 5 秒`], ['↑ ↓', L`上一句、下一句`], ['Shift ← →', L`上一章、下一章`], [L`0 到 9`, L`跳到影片的 0% 到 90%`], [', .', L`放慢、加快`], ['M', L`靜音`], ['F', L`全螢幕`]]],
  [L`重複`, [['R', L`重複目前這一句，再按一次結束`], ['+ −', L`多一句、少一句`], ['[ ]', L`自訂起點、終點`]]],
  [L`字幕與面板`, [['C', L`開關字幕`], ['V', L`切換雙語、原文、譯文`], ['T G A', L`逐字稿、導讀、問答`], ['N', L`暫停並在這裡記筆記`], ['E', L`全頁閱讀`], ['/', L`搜尋影片庫`], ['?', L`顯示這份說明`]]],
];
export function showKeys() {
  if (document.querySelector('.keys')) return;
  const dlg = h('dialog', { cls: 'dialog keys', 'aria-labelledby': 'keys-title' }, h('h2', { id: 'keys-title' }, L`鍵盤操作`),
    h('div', { cls: 'keys-grid' }, KEYS.map(([name, rows]) => h('section', null, h('h3', null, name), h('dl', null, rows.map(([k, text]) => h('div', null, h('dt', null, k.split(' ').map((x) => (x === L`到` || x === '-' ? x : h('kbd', null, x)))), h('dd', null, text))))))),
    h('div', { cls: 'row row-end' }, button(L`關閉`, { onclick: () => dlg.close() })));
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg); dlg.showModal();
}
