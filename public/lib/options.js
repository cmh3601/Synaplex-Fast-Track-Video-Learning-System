import { h } from './dom.js';
import { L } from './i18n.js';

export const SPOKEN = [['auto', L`自動判斷`], ['zh', L`中文`], ['en', L`英文`], ['ja', L`日文`], ['ko', L`韓文`]];
export const TARGET = [['none', L`不翻譯`], ['zh', L`繁體中文`], ['en', L`英文`], ['ja', L`日文`], ['ko', L`韓文`]];
export const select = (id, list, value, onchange) => h('select', { id, onchange: (e) => onchange(e.target.value) }, list.map(([k, label]) => h('option', { value: k, selected: k === value }, label)));

const KEY = 'synaplex.add';
const DEFAULTS = { lang: 'auto', translate: 'none', ocr: false, wide: false, hold: false };
/** 記住上次的選擇，下次不用重選。 */
export function loadOptions() { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { ...DEFAULTS }; } }
export function saveOptions(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* 只影響下次的預設 */ } }
