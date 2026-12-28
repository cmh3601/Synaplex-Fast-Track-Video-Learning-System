import { clock, h, spoken, svg } from './dom.js';
import { L } from './i18n.js';

/** 把 0 到 1 的音量畫成上下對稱的單一路徑。 */
export function wavePath(wave, height) {
  if (!wave.length) return `M0 ${height / 2 - 0.5}H100V${height / 2 + 0.5}H0z`;
  const w = 100 / wave.length; const mid = height / 2;
  return wave.map((v, i) => { const a = Math.max(0.6, v * mid); return `M${(i * w).toFixed(3)} ${(mid - a).toFixed(2)}h${(w * 0.62).toFixed(3)}v${(a * 2).toFixed(2)}h-${(w * 0.62).toFixed(3)}z`; }).join('');
}
const waveSvg = (wave, height, cls) => svg('svg', { class: cls, viewBox: `0 0 100 ${height}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, svg('path', { d: wavePath(wave, height) }));
const pct = (t, d) => `${Math.min(100, Math.max(0, (t / (d || 1)) * 100))}%`;

/** 影片庫裡的縮小版：波形、章節分界、筆記位置。 */
export function spine(v) {
  return h('div', { cls: 'spine', 'aria-hidden': 'true' },
    waveSvg(v.wave, 30, 'wave'),
    v.chapters.slice(1).map((t) => h('i', { cls: 'spine-cut', vars: { left: pct(t, v.duration) } })),
    v.points.map((t) => h('i', { cls: 'spine-ai', vars: { left: pct(t, v.duration) } })),
    v.notes.map((t) => h('i', { cls: 'spine-note', vars: { left: pct(t, v.duration) } })));
}

/** 工作台的聲紋軸，同時是播放進度的滑桿。 */
export function createAxis({ wave, duration, seek, cueAt }) {
  const under = waveSvg(wave, 40, 'wave'); const played = waveSvg(wave, 40, 'wave wave-played');
  const head = h('i', { cls: 'axis-head' }); const range = h('i', { cls: 'axis-range', hidden: true });
  const tip = h('div', { cls: 'axis-tip', hidden: true });
  const bands = h('div', { cls: 'axis-bands', 'aria-hidden': 'true' });
  const pins = h('div', { cls: 'axis-pins' });
  const track = h('div', { cls: 'axis-track', role: 'slider', tabindex: '0', 'aria-label': L`播放位置`, 'aria-valuemin': '0', 'aria-valuemax': String(Math.floor(duration)) },
    range, under, played, head);
  const gap = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600].find((s) => duration / s <= 8) ?? 7200;
  const ruler = h('div', { cls: 'axis-ruler num', 'aria-hidden': 'true' }, Array.from({ length: Math.ceil((duration - gap * 0.4) / gap) }, (_, i) => h('span', { vars: { left: pct(i * gap, duration) } }, clock(i * gap))));
  const el = h('div', { cls: 'axis' }, bands, track, pins, ruler, tip);
  let chapters = []; let now = 0; let active = -2;

  const timeAt = (e) => { const r = track.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * duration; };
  const hover = (e) => {
    const t = timeAt(e); const r = el.getBoundingClientRect();
    tip.hidden = false;
    tip.replaceChildren(h('b', { cls: 'num' }, clock(t)), h('span', null, cueAt(t)?.text ?? ''));
    const x = Math.min(Math.max(e.clientX - r.left, tip.offsetWidth / 2), r.width - tip.offsetWidth / 2);
    tip.style.setProperty('--x', `${x}px`);
  };
  let dragging = false;
  track.addEventListener('pointerdown', (e) => { if (e.button) return; dragging = true; track.setPointerCapture(e.pointerId); seek(timeAt(e)); });
  track.addEventListener('pointermove', (e) => { hover(e); if (dragging) seek(timeAt(e)); });
  for (const type of ['pointerup', 'pointercancel']) track.addEventListener(type, () => { dragging = false; });
  track.addEventListener('pointerleave', () => { tip.hidden = true; });
  track.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -30, PageUp: 30 }[e.key];
    const to = step ? now + step : e.key === 'Home' ? 0 : e.key === 'End' ? duration : null;
    if (to === null) return;
    e.preventDefault(); e.stopPropagation();
    seek(Math.min(duration, Math.max(0, to)));
  });

  return {
    el,
    /** 標出正在重複的區間；傳入 null 就收起來。 */
    setRange(r) { range.hidden = !r; if (r) { range.style.setProperty('left', pct(r.a, duration)); range.style.setProperty('width', pct(r.b - r.a, duration)); } },
    /** YouTube 影片要等逐字稿完成才有資料可畫。 */
    setWave(next) { for (const s of [under, played]) s.firstChild.setAttribute('d', wavePath(next, 40)); },
    setChapters(list) {
      chapters = list; active = -2;
      bands.replaceChildren(...list.map((c, i) => h('button', {
        type: 'button', tabindex: '-1', cls: 'band', title: `${clock(c.t)} ${c.title}`, onclick: () => seek(c.t),
        vars: { left: pct(c.t, duration), width: pct((list[i + 1]?.t ?? duration) - c.t, duration) },
      }, h('span', null, c.title))));
      bands.hidden = !list.length;
      this.update(now);
    },
    setPins(points, notes, onNote) {
      pins.replaceChildren(
        ...points.map((p) => h('button', { type: 'button', cls: 'pin pin-ai', 'aria-label': L`AI 重點，${clock(p.t)}：${p.text}`, title: p.text, vars: { left: pct(p.t, duration) }, onclick: () => seek(p.t) })),
        ...notes.map((n) => h('button', { type: 'button', cls: 'pin pin-note', 'aria-label': L`筆記，${clock(n.t)}：${n.text}`, title: n.text, vars: { left: pct(n.t, duration) }, onclick: () => { seek(n.t); onNote(n); } })));
    },
    update(t) {
      now = t;
      head.style.setProperty('left', pct(t, duration));
      played.style.setProperty('clip-path', `inset(0 ${100 - (t / (duration || 1)) * 100}% 0 0)`);
      track.setAttribute('aria-valuenow', String(Math.floor(t)));
      track.setAttribute('aria-valuetext', L`${spoken(t)}，共 ${spoken(duration)}`);
      const i = chapters.findLastIndex((c) => c.t <= t + 0.05);
      if (i !== active) { bands.children[active]?.classList.remove('is-now'); bands.children[i]?.classList.add('is-now'); active = i; }
      return chapters[i] ?? null;
    },
  };
}
