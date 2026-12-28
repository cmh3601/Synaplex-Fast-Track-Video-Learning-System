import { h } from './dom.js';
import { L } from './i18n.js';

const INLINE = /\*\*(.+?)\*\*|`([^`]+)`|[[【(（](\d{1,3}(?::\d{2}){1,2}(?:\s*[-–~、,，]\s*\d{1,3}(?::\d{2}){1,2})*)[\]】)）]/g;
const seconds = (s) => s.split(':').reduce((a, p) => a * 60 + Number(p), 0);

/** 模型偶爾仍會寫出簡單的 LaTeX，換成看得懂的一般符號；金額之類的 $ 不受影響。 */
const SUB = '₀₁₂₃₄₅₆₇₈₉'; const SYMBOLS = { times: '×', cdot: '·', partial: '∂', eta: 'η', theta: 'θ', alpha: 'α', beta: 'β', sigma: 'σ', sum: 'Σ', le: '≤', ge: '≥', leq: '≤', geq: '≥', neq: '≠', approx: '≈', to: '→', rightarrow: '→', infty: '∞', nabla: '∇', hat: '', text: '', mathrm: '' };
export function plainMath(s) {
  return s.replace(/\$\$?((?:[^$\n]*[\\^_=][^$\n]*)|[A-Za-z])\$\$?/g, (_, m) => m
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '$1/$2').replace(/\\([a-zA-Z]+)/g, (x, k) => SYMBOLS[k] ?? k)
    .replace(/_\{?(\d+)\}?/g, (x, n) => [...n].map((d) => SUB[d]).join('')).replace(/\^\{?\*\}?/g, '*').replace(/\^\{?2\}?/g, '²').replace(/[{}\\]/g, '').trim());
}

function inline(text, onTime) {
  const out = []; let last = 0;
  for (const m of text.matchAll(INLINE)) {
    out.push(text.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[1]) out.push(h('strong', null, inline(m[1], onTime)));
    else if (m[2]) out.push(h('code', null, m[2]));
    else for (const t of m[3].match(/\d{1,3}(?::\d{2}){1,2}/g)) out.push(timeLink(seconds(t), t, onTime));
  }
  out.push(text.slice(last));
  return out;
}
export const timeLink = (sec, label, onTime) => h('button', { type: 'button', cls: 'time num', 'aria-label': L`跳到 ${label}`, onclick: () => onTime(sec) }, label);

/** 只支援段落、清單、粗體、行內程式碼與時間碼，直接組成節點，不經過 innerHTML。 */
export function markdown(src, onTime) {
  const blocks = []; let list = null; let para = [];
  const flush = () => { if (para.length) blocks.push(h('p', null, inline(para.join(' '), onTime))); para = []; };
  for (const raw of plainMath(src.replace(/\r/g, '')).split('\n')) {
    const line = raw.trim();
    const item = /^(?:([-*+])|(\d+)[.)])\s+(.*)$/.exec(line);
    if (item) {
      flush();
      const tag = item[1] ? 'ul' : 'ol';
      if (list?.localName !== tag) { list = h(tag); blocks.push(list); }
      list.append(h('li', null, inline(item[3], onTime)));
    } else if (!line) { flush(); }
    else { list = null; para.push(line.replace(/^#{1,6}\s+/, '')); }
  }
  flush();
  return blocks;
}
