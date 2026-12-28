import { all, get, patchVideo, run, tx, video } from './db.mjs';
import { detect, speechWave } from './pipeline.mjs';
import { decode, parseSubtitles, splitBilingual } from './subtitles.mjs';
import { L } from './i18n.mjs';

export const cuesOf = (id) => all('SELECT n, t, e, text, tr FROM cues WHERE video_id = ? ORDER BY n', id);
export const canUndo = (id) => get('SELECT label FROM cue_undo WHERE video_id = ?', id)?.label ?? null;

/** 寫入整份字幕。編號重排時版本加一，舊畫面送來的編號就會被擋下。 */
export function writeCues(id, rows, renumbered = true) {
  run('DELETE FROM cues WHERE video_id = ?', id);
  run('DELETE FROM tr_parts WHERE video_id = ?', id);
  rows.forEach((c, n) => run('INSERT INTO cues (video_id, n, t, e, text, tr) VALUES (?, ?, ?, ?, ?, ?)', id, n, c.t, c.e, c.text, c.tr ?? null));
  if (renumbered) run('UPDATE videos SET cue_rev = cue_rev + 1 WHERE id = ?', id);
}
/** 留下目前的版本，讓使用者可以復原最近一次的改動。 */
export const keepUndo = (id, label, rows) => run('INSERT INTO cue_undo (video_id, label, cues) VALUES (?, ?, ?) ON CONFLICT(video_id) DO UPDATE SET label = excluded.label, cues = excluded.cues', id, label, JSON.stringify(rows));

function change(id, label, fn, replaced = false) {
  const before = cuesOf(id);
  const after = fn(before.map((c) => ({ ...c })));
  if (!after) return;
  tx(() => { keepUndo(id, label, before); writeCues(id, after, replaced || after.length !== before.length || before.some((c, i) => c.n !== i)); });
}
const at = (rows, n) => { const i = rows.findIndex((c) => c.n === n); if (i < 0) throw new Error(L`找不到這一句，請重新整理頁面`); return i; };
const glue = (a, b) => (!a ? b : !b ? a : /[\x21-\x7e]$/.test(a) && /^[\x21-\x7e]/.test(b) ? `${a} ${b}` : a + b);

export const editCue = (id, n, { text, tr }) => change(id, L`修改`, (rows) => {
  const c = rows[at(rows, n)];
  if (c.text === (text ?? c.text) && c.tr === (tr ?? c.tr)) return null;
  c.text = text ?? c.text; c.tr = tr ?? c.tr;
  return rows;
});
export const removeCue = (id, n) => change(id, L`刪除`, (rows) => { rows.splice(at(rows, n), 1); return rows; });
export const mergeUp = (id, n) => change(id, L`合併`, (rows) => {
  const i = at(rows, n);
  if (!i) throw new Error(L`第一句前面沒有可以合併的句子`);
  const [a, b] = [rows[i - 1], rows[i]];
  a.e = Math.max(a.e, b.e); a.text = glue(a.text, b.text); a.tr = a.tr || b.tr ? glue(a.tr, b.tr) : null;
  rows.splice(i, 1);
  return rows;
});

/** 一次取代所有相同的字，原文與譯文都算；回傳改了幾處。 */
export function replaceText(id, find, to) {
  let count = 0;
  change(id, L`取代`, (rows) => {
    for (const c of rows) for (const k of ['text', 'tr']) if (c[k]) { const parts = c[k].split(find); if (parts.length > 1) { count += parts.length - 1; c[k] = parts.join(to).trim(); } }
    return count ? rows.filter((c) => c.text) : null;
  });
  return count;
}

export function undo(id) {
  const saved = get('SELECT cues FROM cue_undo WHERE video_id = ?', id);
  if (!saved) return;
  tx(() => { writeCues(id, JSON.parse(saved.cues)); run('DELETE FROM cue_undo WHERE video_id = ?', id); });
}

/** as=text 取代整份逐字稿；as=tr 依時間把字幕配到現有的句子，當作譯文。 */
export function importSubtitles(id, buf, as) {
  const v = video(id);
  const parsed = splitBilingual(parseSubtitles(decode(buf)).filter((c) => c.t < v.duration));
  let matched = parsed.length;
  if (!parsed.length) throw new Error(L`這個檔案裡沒有可用的字幕。請確認是 SRT 或 VTT，而且時間在影片長度之內`);
  change(id, L`載入字幕`, (rows) => {
    if (as !== 'tr' || !rows.length) return parsed.map((c) => ({ ...c, e: Math.min(c.e, v.duration) }));
    const tr = rows.map(() => []); matched = 0;
    // 用整份字幕判斷語言；單看一句「OK.」分不出來
    const same = detect(rows.map((r) => r.text).join('')) === detect(parsed.map((c) => c.text).join(''));
    for (const c of parsed) {
      const overlap = (r) => Math.min(r.e, c.e) - Math.max(r.t, c.t);
      let best = 0;
      rows.forEach((r, i) => { if (overlap(r) > overlap(rows[best])) best = i; });
      if (overlap(rows[best]) <= 0) continue; // 時間完全對不上，寧可略過也不硬塞
      tr[best].push(c.tr && same ? c.tr : c.text); matched += 1;
    }
    if (!matched) throw new Error(L`這份字幕的時間和影片完全對不上，請確認是不是同一支影片`);
    rows.forEach((r, i) => { r.tr = tr[i].reduce(glue, '') || null; });
    return rows;
  }, as !== 'tr');
  // 記下載入的譯文是哪一種語言，之後補翻才不會混進別的語言
  const lang = detect(cuesOf(id).map((c) => c.tr ?? '').join(''));
  if (lang) patchVideo(id, { options: { ...v.options, translate: lang }, ...(v.job && { job: { ...v.job, translate: v.job.translate === 'none' ? 'none' : lang } }) });
  if (!v.wave?.some((x) => x > 0)) patchVideo(id, { wave: speechWave(cuesOf(id), v.duration) });
  return { count: matched, skipped: parsed.length - matched };
}
