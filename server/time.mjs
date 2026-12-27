/** 秒數轉成 M:SS 或 H:MM:SS。 */
export function clock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${String(m).padStart(2, '0')}:${ss}`;
}

/** 讀懂 "1:02:03"、"62:03"、"62:03.5" 與純秒數；讀不懂回傳 null。 */
export function parseClock(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const parts = String(v ?? '').trim().replace(/^\[|\]$/g, '').split(':');
  if (!parts.length || parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
  return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
}
