import { detect } from './pipeline.mjs';

/** 字幕檔多半是 UTF-8；舊的中文字幕可能是 UTF-16 或 Big5。 */
export function decode(buf) {
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('big5').decode(buf); }
}

const TIME = String.raw`(?:(\d{1,3}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})`;
const RANGE = new RegExp(`^\\s*${TIME}\\s*-->\\s*${TIME}`);
const seconds = (h, m, s, ms) => Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, '0')) / 1000;
const plain = (s) => s.replace(/<[^>]*>|\{[^}]*\}/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();

/** 讀懂 SRT 與 VTT，回傳每一句的起訖時間與各行文字。 */
export function parseSubtitles(source) {
  const out = []; let cue = null;
  for (const raw of `${source.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')}\n`.split('\n')) {
    const m = RANGE.exec(raw);
    if (m) {
      // SRT 的句子之間如果少了空行，上一句最後一行會是這一句的編號
      if (cue && /^\d+$/.test(cue.lines.at(-1) ?? '') && cue.lines.length > 1) cue.lines.pop();
      cue = { t: seconds(...m.slice(1, 5)), e: seconds(...m.slice(5, 9)), lines: [] };
      out.push(cue);
    } else if (!raw.trim()) cue = null;
    else if (cue) { const s = plain(raw); if (s) cue.lines.push(s); }
  }
  return out.filter((c) => c.lines.length && c.e > c.t).sort((a, b) => a.t - b.t);
}

const join = (lines) => lines.reduce((a, b) => (a && /[\x21-\x7e]$/.test(a) && /^[\x21-\x7e]/.test(b) ? `${a} ${b}` : a + b), '');

/** 一句裡如果上下是兩種語言，就拆成原文和譯文。 */
export function splitBilingual(cues) {
  const langs = cues.map((c) => c.lines.map(detect));
  const at = langs.map((l) => Math.max(0, l.findIndex((x, i) => i > 0 && x && x !== l[0])));
  // 「OK.」這種短句看不出語言，不列入判斷；整份是雙語時，下一行確實是譯文的語言才拆開
  const clear = at.map((k, i) => [k, langs[i]]).filter(([, l]) => l.length > 1 && l[0]);
  const second = clear.filter(([k]) => k).map(([k, l]) => l[k]);
  const other = second.toSorted((a, b) => second.filter((x) => x === b).length - second.filter((x) => x === a).length)[0];
  at.forEach((k, i) => { if (k && !langs[i][0] && langs[i][k] !== other) at[i] = 0; });
  const two = second.length > clear.length * 0.6 && langs.filter((l) => l.length > 1).length > cues.length * 0.6;
  return cues.map((c, i) => ({ t: c.t, e: c.e, text: join(two && at[i] ? c.lines.slice(0, at[i]) : c.lines), tr: two && at[i] ? join(c.lines.slice(at[i])) : null }));
}
