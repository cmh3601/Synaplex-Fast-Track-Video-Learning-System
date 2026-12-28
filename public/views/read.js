import { button, clock, copyText, day, fill, h, icon, pref } from '../lib/dom.js';
import * as api from '../lib/api.js';
import { L } from '../lib/i18n.js';

const width = (s) => [...s].reduce((n, ch) => n + (ch.codePointAt(0) > 0x2e7f ? 1 : 0.45), 0);
const glue = (a, b) => (a && /[\x21-\x7e]$/.test(a) && /^[\x21-\x7e]/.test(b) ? `${a} ${b}` : a + b);

/** 把一句一句的逐字稿接成段落：停頓久，或累積夠長又剛好講完一句時換段。 */
function paragraphs(cues) {
  const out = [];
  for (const c of cues) {
    const p = out.at(-1);
    const full = p && width(p.text) > 130 && /[。！？!?.…]["」』”)）]?$/.test(p.text);
    if (!p || full || c.t - p.e > 4) out.push({ t: c.t, e: c.e, text: c.text, tr: c.tr ?? '' });
    else { p.e = c.e; p.text = glue(p.text, c.text); p.tr = glue(p.tr, c.tr ?? ''); }
  }
  return out;
}

export async function read(root, app, [id]) {
  const v = await api.get(`/api/videos/${id}`);
  app.setTitle(L`閱讀：${v.title}`);
  const a = v.analysis; const bilingual = v.cues.some((c) => c.tr);
  let mode = pref.get('subtitles', 'both');
  const at = (t, cls = '') => h('a', { cls: `time num ${cls}`, href: `/v/${id}?t=${Math.floor(t)}`, 'aria-label': L`在影片裡看 ${clock(t)}` }, clock(t));
  const parts = a?.chapters.length ? a.chapters.map((c, i) => ({ ...c, end: a.chapters[i + 1]?.t ?? Infinity })) : [{ t: 0, end: Infinity, title: L`逐字稿`, summary: '' }];
  const text = h('div', { cls: 'reader-text' });

  function draw() {
    fill(text, parts.map((c, i) => h('section', { id: `part-${i}` }, h('h2', null, c.title), c.summary && h('p', { cls: 'reader-sum' }, at(c.t), c.summary),
      [...paragraphs(v.cues.filter((x) => x.t >= c.t && x.t < c.end)).map((p) => ({ ...p, kind: 'text' })), ...v.notes.filter((n) => n.t >= c.t && n.t < c.end).map((n) => ({ ...n, kind: 'note' }))]
        .sort((x, y) => x.t - y.t || (x.kind === 'note' ? 1 : -1))
        .map((p) => (p.kind === 'note' ? h('aside', { cls: 'reader-note' }, at(p.t, 'time-note'), h('p', null, p.text))
          : h('div', { cls: 'para' }, at(p.t), h('div', null, (mode !== 'tr' || !p.tr) && h('p', null, p.text), mode !== 'src' && p.tr && h('p', { cls: mode === 'both' ? 'para-tr' : null }, p.tr))))))));
  }
  const modes = bilingual && h('div', { cls: 'modes', role: 'group', 'aria-label': L`顯示方式` }, [['both', L`雙語`], ['src', L`原文`], ['tr', L`譯文`]].map(([k, label]) => h('button', { type: 'button', 'aria-pressed': String(mode === k), onclick: (e) => {
    mode = k; pref.set('subtitles', k); for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); draw();
  } }, label)));
  const copy = button(L`複製全文`, { async onclick() {
    let ok = true;
    try { await copyText(fetch(`/api/videos/${id}/export.md`).then((res) => { if (!res.ok) throw new Error(L`無法匯出`); return res.text(); })); } catch { ok = false; }
    copy.lastChild.textContent = ok ? L`已複製` : L`無法複製`; setTimeout(() => { copy.lastChild.textContent = L`複製全文`; }, 2000);
  } });

  fill(root, h('div', { cls: 'reader' },
    h('nav', { cls: 'reader-toc', 'aria-label': L`章節` }, h('a', { href: `/v/${id}`, cls: 'btn' }, icon('play'), h('span', null, L`回到影片`)),
      parts.length > 1 && h('ol', null, parts.map((c, i) => h('li', null, h('a', { href: `#part-${i}`, onclick: (e) => { e.preventDefault(); document.getElementById(`part-${i}`).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } }, h('span', { cls: 'num' }, clock(c.t)), h('span', null, c.title)))))),
    h('article', null, h('header', null, h('h1', null, v.title), h('p', { cls: 'quiet' }, L`${clock(v.duration)}，${day(v.created_at)} 放入${v.tags.length ? L`，${v.tags.join(L`、`)}` : ''}`),
      h('div', { cls: 'row reader-tools' }, modes, copy, button(L`列印或存成 PDF`, { onclick: () => window.print() }))),
    a && h('section', { cls: 'reader-guide' }, h('p', { cls: 'thesis' }, a.thesis), a.summary.split('\n').filter(Boolean).map((p) => h('p', null, p)),
      a.points.length > 0 && h('ul', { cls: 'points' }, a.points.map((p) => h('li', null, at(p.t), h('span', null, p.text))))),
    v.cues.length ? text : h('p', { cls: 'quiet' }, L`還沒有逐字稿，完成分析後就能在這裡閱讀。`))));
  draw();

  const spy = new IntersectionObserver((list) => {
    for (const x of list) if (x.isIntersecting) { const i = Number(x.target.id.slice(5)); root.querySelectorAll('.reader-toc li a').forEach((el, k) => (k === i ? el.setAttribute('aria-current', 'true') : el.removeAttribute('aria-current'))); }
  }, { rootMargin: '-15% 0px -75% 0px' });
  root.querySelectorAll('.reader-text section').forEach((s) => spy.observe(s));
  const onKey = (e) => { if (!e.target.closest('input, textarea, select, dialog') && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'e' || e.key === 'E')) app.navigate(`/v/${id}`); };
  document.addEventListener('keydown', onKey);
  return () => { spy.disconnect(); document.removeEventListener('keydown', onKey); };
}
