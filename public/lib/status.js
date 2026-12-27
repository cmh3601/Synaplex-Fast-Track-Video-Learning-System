import { h } from './dom.js';

export const STAGES = [['download', '下載影片'], ['prepare', '準備影片'], ['transcribe', '轉逐字稿'], ['translate', '翻譯字幕'], ['upload', '上傳影片'], ['analyze', '整理導讀']];
/** 依來源與這次的工作內容，列出實際會經過的步驟。 */
export const stagesOf = (v) => {
  const plan = v.job?.plan ?? { transcribe: true, translate: v.options.translate !== 'none', analyze: true };
  const local = v.kind !== 'youtube';
  return STAGES.filter(([k]) => ({
    download: !v.playable && v.link && local, prepare: !v.playable && local, transcribe: plan.transcribe && (v.has_audio || v.options.ocr || !v.playable),
    translate: plan.translate, upload: plan.analyze && local && v.kind !== 'audio', analyze: plan.analyze,
  }[k]) || k === v.stage);
};
export const working = (v) => v.status === 'queued' || v.status === 'running';
export function statusText(v) {
  if (v.status === 'queued') return '排隊中';
  if (v.status === 'running') {
    const name = STAGES.find(([k]) => k === v.stage)?.[1] ?? '處理中';
    if (/重試/.test(v.detail ?? '')) return `${name}：${v.detail}`;
    return v.progress === null ? `${name}中` : `${name} ${Math.round(v.progress * 100)}%`;
  }
  return { needs_key: '等待設定 API key', hold: '還沒分析', failed: '分析失敗', stopped: '已暫停' }[v.status] ?? '';
}
export const progressBar = (v) => h('div', { cls: `bar${v.progress === null ? ' is-open' : ''}`, 'aria-hidden': 'true' }, h('i', { vars: { transform: `scaleX(${v.progress ?? 1})` } }));
