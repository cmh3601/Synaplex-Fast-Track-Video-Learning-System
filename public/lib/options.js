import { h } from './dom.js';

export const SPOKEN = [['auto', '自動判斷'], ['zh', '中文'], ['en', '英文'], ['ja', '日文'], ['ko', '韓文']];
export const TARGET = [['none', '不翻譯'], ['zh', '繁體中文'], ['en', '英文'], ['ja', '日文'], ['ko', '韓文']];
export const select = (id, list, value, onchange) => h('select', { id, onchange: (e) => onchange(e.target.value) }, list.map(([k, label]) => h('option', { value: k, selected: k === value }, label)));

const KEY = 'synaplex.add';
const DEFAULTS = { lang: 'auto', translate: 'none', ocr: false, wide: false, hold: false };
/** 記住上次的選擇，下次不用重選。 */
export function loadOptions() { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { ...DEFAULTS }; } }
export function saveOptions(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* 只影響下次的預設 */ } }
