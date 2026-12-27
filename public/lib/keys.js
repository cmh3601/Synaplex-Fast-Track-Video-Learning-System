import { button, h } from './dom.js';

const KEYS = [
  ['播放', [['空白鍵', '播放或暫停'], ['← →', '前後 5 秒'], ['↑ ↓', '上一句、下一句'], ['Shift ← →', '上一章、下一章'], ['0 到 9', '跳到影片的 0% 到 90%'], [', .', '放慢、加快'], ['M', '靜音'], ['F', '全螢幕']]],
  ['重複', [['R', '重複目前這一句，再按一次結束'], ['+ −', '多一句、少一句'], ['[ ]', '自訂起點、終點']]],
  ['字幕與面板', [['C', '開關字幕'], ['V', '切換雙語、原文、譯文'], ['T G A', '逐字稿、導讀、問答'], ['N', '暫停並在這裡記筆記'], ['E', '全頁閱讀'], ['/', '搜尋影片庫'], ['?', '顯示這份說明']]],
];
export function showKeys() {
  if (document.querySelector('.keys')) return;
  const dlg = h('dialog', { cls: 'dialog keys', 'aria-labelledby': 'keys-title' }, h('h2', { id: 'keys-title' }, '鍵盤操作'),
    h('div', { cls: 'keys-grid' }, KEYS.map(([name, rows]) => h('section', null, h('h3', null, name), h('dl', null, rows.map(([k, text]) => h('div', null, h('dt', null, k.split(' ').map((x) => (x === '到' ? x : h('kbd', null, x)))), h('dd', null, text))))))),
    h('div', { cls: 'row row-end' }, button('關閉', { onclick: () => dlg.close() })));
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg); dlg.showModal();
}
