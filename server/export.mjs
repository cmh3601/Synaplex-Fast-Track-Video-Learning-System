import { all, video } from './db.mjs';
import { publicSource } from './links.mjs';
import { clock } from './time.mjs';
import { L } from './i18n.mjs';

const stamp = (sec) => {
  const ms = Math.max(0, Math.round(sec * 1000));
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

/** mode：src 原文、tr 譯文、both 雙語（原文在上）。沒有譯文的句子一律用原文。 */
const line = (c, mode) => (!c.tr || mode === 'src' ? c.text : mode === 'tr' ? c.tr : `${c.text}\n${c.tr}`);

export const toSrt = (id, mode = 'src') => all('SELECT t, e, text, tr FROM cues WHERE video_id = ? ORDER BY n', id)
  .map((c, i) => `${i + 1}\n${stamp(c.t)} --> ${stamp(c.e)}\n${line(c, mode)}\n`).join('\n');

export function toMarkdown(id) {
  const v = video(id);
  const a = v.analysis;
  const tags = all('SELECT tag FROM tags WHERE video_id = ? ORDER BY tag', id).map((r) => r.tag);
  const notes = all('SELECT t, text FROM notes WHERE video_id = ? ORDER BY t', id);
  const cues = all('SELECT t, text, tr FROM cues WHERE video_id = ? ORDER BY n', id);
  const out = [`# ${v.title}`, L`長度：${clock(v.duration)}${v.link ? L`\n來源：${publicSource(v.link)}` : ''}${tags.length ? L`\n標籤：${tags.join(L`、`)}` : ''}`];
  if (a) {
    out.push(`> ${a.thesis}`, L`## 摘要`, a.summary);
    out.push(L`## 章節`, a.chapters.map((c) => L`- **${clock(c.t)} ${c.title}**：${c.summary}`).join('\n'));
    out.push(L`## 重點`, a.points.map((p) => L`- ${p.text}（${clock(p.t)}）`).join('\n'));
    out.push(L`## 關鍵詞`, a.terms.map((t) => L`- **${t.term}**：${t.definition}（${clock(t.t)}）`).join('\n'));
  }
  if (notes.length) out.push(L`## 我的筆記`, notes.map((n) => L`- ${clock(n.t)}　${n.text.replace(/\n/g, '\n  ')}`).join('\n'));
  if (cues.length) out.push(L`## 逐字稿`, cues.map((c) => L`${clock(c.t)}　${c.text}${c.tr ? `  \n${c.tr}` : ''}`).join('\n\n'));
  if (a) out.push('---', L`摘要、章節、重點與關鍵詞由 ${a.model} 產生，引用前請核對原影片。`);
  return `${out.join('\n\n')}\n`;
}
