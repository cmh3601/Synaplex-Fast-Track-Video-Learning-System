import { all, video } from './db.mjs';
import { L } from './i18n.mjs';

/** 空白分開的詞都要出現；用引號包起來的當成一個詞。 */
export const termsOf = (query) => [...query.matchAll(/"([^"]+)"|(\S+)/g)].map((m) => (m[1] ?? m[2]).toLowerCase()).slice(0, 8);

/** 在一支影片裡找。講者常把一個概念拆成兩句，所以多個詞可以分散在相鄰的兩句。 */
export function searchVideo(id, terms) {
  const v = video(id);
  const every = (s) => terms.every((t) => s.includes(t)); const some = (s) => terms.some((t) => s.includes(t));
  const low = (...s) => s.filter(Boolean).join('\n').toLowerCase();
  const hits = [];
  for (const n of all('SELECT t, text FROM notes WHERE video_id = ? ORDER BY t', id)) if (every(low(n.text))) hits.push({ type: 'note', t: n.t, text: n.text });
  for (const p of v.analysis?.points ?? []) if (every(low(p.text))) hits.push({ type: 'point', t: p.t, text: p.text });
  for (const k of v.analysis?.terms ?? []) if (every(low(k.term, k.definition))) hits.push({ type: 'term', t: k.t, text: L`${k.term}：${k.definition}` });
  const cues = all('SELECT t, text, tr FROM cues WHERE video_id = ? ORDER BY n', id);
  for (let i = 0; i < cues.length; i += 1) {
    const [c, next] = [cues[i], cues[i + 1]];
    const own = low(c.text, c.tr);
    if (!some(own)) continue;
    if (every(own)) hits.push({ type: 'cue', t: c.t, text: c.text, tr: c.tr || null });
    // 下一句自己就完全符合時，留給下一輪，不把這一句也黏進去
    else if (next && some(low(next.text, next.tr)) && !every(low(next.text, next.tr)) && every(`${own}\n${low(next.text, next.tr)}`)) {
      hits.push({ type: 'cue', t: c.t, text: `${c.text} ${next.text}`, tr: c.tr ? `${c.tr} ${next.tr ?? ''}` : null }); i += 1;
    }
  }
  return { video: v, title: every(low(v.title)), hits };
}

export function searchAll(query) {
  const terms = termsOf(query);
  if (!terms.length) return [];
  return all('SELECT id FROM videos').map(({ id }) => searchVideo(id, terms)).filter((r) => r.title || r.hits.length)
    .sort((a, b) => (b.title - a.title) || b.hits.length - a.hits.length);
}
