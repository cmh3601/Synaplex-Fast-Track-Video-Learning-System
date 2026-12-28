import { clock, fill, h } from '../lib/dom.js';
import * as api from '../lib/api.js';
import { L } from '../lib/i18n.js';

const KIND = { cue: L`逐字稿`, tr: L`譯文`, note: L`我的筆記`, point: L`AI 重點`, term: L`AI 關鍵詞` };

/** 標出每個符合的詞；很長的文字從第一個符合處附近開始顯示。 */
function mark(text, q) {
  const terms = [...q.matchAll(/"([^"]+)"|(\S+)/g)].map((m) => (m[1] ?? m[2]).toLowerCase());
  const low = text.toLowerCase();
  const next = (from) => terms.map((t) => [low.indexOf(t, from), t.length]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0] || b[1] - a[1])[0];
  const first = next(0);
  if (!first) return text;
  let pos = Math.max(0, first[0] - 40);
  const out = [pos ? '…' : ''];
  for (let hit = first; hit; hit = next(pos)) { out.push(text.slice(pos, hit[0]), h('mark', null, text.slice(hit[0], hit[0] + hit[1]))); pos = hit[0] + hit[1]; }
  return [...out, text.slice(pos)];
}

export async function search(root, app) {
  const q = (new URLSearchParams(location.search).get('q') ?? '').trim();
  app.setTitle(q ? L`搜尋「${q}」` : L`搜尋`);
  const form = h('form', { cls: 'search search-page', role: 'search', onsubmit: (e) => { e.preventDefault(); const v = e.target.q.value.trim(); if (v) app.navigate(`/search?q=${encodeURIComponent(v)}`); } },
    h('input', { name: 'q', type: 'search', 'aria-label': L`搜尋逐字稿、筆記與重點`, value: q, maxlength: '100' }));
  const page = h('div', { cls: 'page' }, h('div', { cls: 'page-head' }, h('h1', null, q ? L`「${q}」` : L`搜尋`)), form);
  fill(root, page);
  if (!q) { page.append(h('p', { cls: 'quiet' }, L`會同時找標題、逐字稿、譯文、筆記、AI 重點與關鍵詞。用空白分開多個詞，可以找出同時提到它們的段落；要找完整詞組，請加上引號。`)); return; }
  const found = await api.get(`/api/search?q=${encodeURIComponent(q)}`);
  if (!found.length) { page.append(h('p', { cls: 'quiet' }, L`沒有找到。試試更短的詞、少一個詞，或換成影片原本的語言。`)); return; }
  page.append(...found.map((v) => h('section', { cls: 'found' },
    h('h2', null, h('a', { href: `/v/${v.id}` }, v.title)),
    h('ul', null, v.hits.map((x) => h('li', null, h('a', { href: `/v/${v.id}?t=${Math.floor(x.t)}${x.type === 'note' ? '&tab=notes' : x.type === 'cue' || x.type === 'tr' ? '' : '&tab=guide'}` },
      h('span', { cls: `time num${x.type === 'note' ? ' time-note' : ''}` }, clock(x.t)), h('span', { cls: 'found-text' }, mark(x.text, q), x.tr && h('span', { cls: 'cue-tr' }, mark(x.tr, q))), h('span', { cls: 'found-kind' }, KIND[x.type]))))),
    v.total > v.hits.length && h('p', { cls: 'quiet' }, L`另外還有 ${v.total - v.hits.length} 處，請進影片頁用「找字」查看。`))));
}
