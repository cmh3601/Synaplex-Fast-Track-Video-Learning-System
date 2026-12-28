import { button, clock, composing, confirmDialog, confirmRemoval, day, fill, h, icon, iconButton, pref } from '../lib/dom.js';
import * as api from '../lib/api.js';
import { createAxis } from '../lib/axis.js';
import { markdown, timeLink } from '../lib/markdown.js';
import { progressBar, stagesOf, statusText, working } from '../lib/status.js';
import { showKeys } from '../lib/keys.js';
import { TARGET, select } from '../lib/options.js';
import { YouTubeMedia } from '../lib/youtube.js';
import { L } from '../lib/i18n.js';

const TABS = [['transcript', L`逐字稿`], ['guide', L`導讀`], ['chat', L`問答`], ['notes', L`筆記`]];

export async function workbench(root, app, [id]) {
  let v = await api.get(`/api/videos/${id}`);
  let gone = false; let timer; let frame;
  const params = new URLSearchParams(location.search);
  let tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'transcript';
  app.setTitle(v.title);
  const url = `/api/videos/${id}`;

  /* ---------- 播放器 ---------- */

  let media = null; let axis = null; let nowCue = -1; let captions = pref.get('captions') !== 'off';
  let mode = pref.get('subtitles', 'both');
  const bilingual = () => v.cues.some((c) => c.tr);
  /** 依顯示方式回傳要顯示的一到兩行；沒有譯文的句子一律顯示原文。 */
  const lines = (c) => (!c.tr || mode === 'src' ? [c.text] : mode === 'tr' ? [c.tr] : [c.text, c.tr]);
  const caption = h('p', { cls: 'caption', 'aria-hidden': 'true' });
  const chapterNow = h('div', { cls: 'chapter-now' });
  const stage = h('div', { cls: 'stage' });
  const time = h('span', { cls: 'num stage-time' });
  const playBtn = iconButton('play', L`播放`, { onclick: toggle });
  const position = () => media?.currentTime ?? 0;
  const cueIndex = (t) => { let lo = 0; let hi = v.cues.length - 1; let hit = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (v.cues[m].t <= t + 0.05) { hit = m; lo = m + 1; } else hi = m - 1; } return hit; };
  const cueAt = (t) => v.cues[cueIndex(t)];

  function toggle() { if (!media) return; if (media.paused) media.play().catch(() => {}); else media.pause(); }
  function seek(t, play = false) {
    if (!media) return;
    if (repeat && (t < repeat.a - 0.3 || t > repeat.b)) setRepeat(null); // 主動跳到別處，就結束重複
    media.currentTime = Math.min(Math.max(0, t), Math.max(0, v.duration - 0.05));
    if (play) media.play().catch(() => {});
    tick();
  }
  const jump = (t) => { follow(true); seek(t, true); };

  /* 重複播放：以句為單位，i 到 j 是句子範圍；自訂起訖時沒有句子範圍 */
  let repeat = null; let markA = null;
  const repeatBar = h('div', { cls: 'repeat-bar desk', hidden: true });
  const repeatBtn = iconButton('repeat', L`重複這一句（R）`, { 'aria-pressed': 'false', onclick: toggleRepeat });
  function setRepeat(next) {
    repeat = next; axis?.setRange(next); repeatBar.hidden = !next; repeatBtn.setAttribute('aria-pressed', String(Boolean(next)));
    if (!next) return;
    const grow = (n) => button(n > 0 ? L`多一句` : L`少一句`, { disabled: n > 0 ? next.j >= v.cues.length - 1 : next.j <= next.i, onclick: () => stretch(n) });
    fill(repeatBar, h('p', { role: 'status' }, L`重複 `, h('b', { cls: 'num' }, clock(next.a)), L` 到 `, h('b', { cls: 'num' }, clock(next.b))), next.i !== undefined && [grow(1), grow(-1)], button(L`結束重複`, { cls: 'btn btn-quiet', onclick: () => setRepeat(null) }));
  }
  const sentence = (i, j) => ({ i, j, a: v.cues[i].t, b: Math.max(v.cues[i].t + 0.8, v.cues[j].e) });
  function repeatFrom(i, j = i) { setRepeat(sentence(i, j)); media.currentTime = repeat.a; media.play().catch(() => {}); tick(); }
  function toggleRepeat() {
    if (!media) return;
    if (repeat) { setRepeat(null); return; }
    if (v.cues.length) repeatFrom(Math.max(0, cueIndex(position())));
    else { const t = position(); setRepeat({ a: Math.max(0, t - 5), b: Math.max(t, 1) }); media.currentTime = repeat.a; media.play().catch(() => {}); }
  }
  function stretch(n) { if (repeat?.i === undefined) return; const j = Math.min(v.cues.length - 1, Math.max(repeat.i, repeat.j + n)); if (j !== repeat.j) setRepeat(sentence(repeat.i, j)); }
  function markEdge(end) {
    const t = position();
    if (!end) { markA = t; setRepeat(null); return; }
    if (markA === null || t - markA < 0.5) return;
    setRepeat({ a: markA, b: t }); media.currentTime = markA; media.play().catch(() => {});
  }

  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, ...(v.kind === 'youtube' ? [] : [2.5, 3])]; // YouTube 最快只到 2 倍
  const speed = h('select', { 'aria-label': L`播放速度`, onchange: () => { media.playbackRate = Number(speed.value); } }, SPEEDS.map((x) => h('option', { value: x, selected: x === 1 }, L`${x} 倍`)));
  function changeSpeed(step) { const i = SPEEDS.indexOf(Number(speed.value)) + step; if (!media || !SPEEDS[i]) return; speed.value = String(SPEEDS[i]); media.playbackRate = SPEEDS[i]; }
  const cc = iconButton('caption', L`字幕（C）`, { 'aria-pressed': String(captions), onclick: toggleCaptions });
  function toggleCaptions() { captions = !captions; pref.set('captions', captions ? 'on' : 'off'); cc.setAttribute('aria-pressed', String(captions)); nowCue = -2; tick(); }
  function setMode(k) { mode = k; pref.set('subtitles', k); if (tab === 'transcript') drawPanel(); else tick(); }
  const fullscreen = () => { if (v.kind === 'audio' || !media) return; if (document.fullscreenElement) document.exitFullscreen(); else stage.requestFullscreen(); };
  const stepCue = (n) => { if (!v.cues.length) return; const i = cueIndex(position()); const to = v.cues[Math.min(v.cues.length - 1, Math.max(0, i + n))]; follow(true); seek(to.t); };
  const stepChapter = (n) => { const list = v.analysis?.chapters ?? []; if (!list.length) return; const i = list.findLastIndex((c) => c.t <= position() + 0.05); follow(true); seek(list[Math.min(list.length - 1, Math.max(0, i + n))].t); };

  function buildStage() {
    const src = `${url}/media`;
    const tube = v.kind === 'youtube';
    media = tube ? new YouTubeMedia(v.link.id) : h(v.kind === 'video' ? 'video' : 'audio', { src, preload: 'metadata', playsinline: true, poster: v.kind === 'video' ? `${url}/poster` : null });
    axis = createAxis({ wave: v.wave, duration: v.duration, seek: (t) => { follow(true); seek(t); }, cueAt });
    const screen = h('div', { cls: `screen${v.kind === 'audio' ? ' is-audio' : ''}` }, tube ? media.el : media, v.kind === 'audio' && h('p', { cls: 'audio-title' }, v.title), !tube && caption);
    if (v.kind === 'video') media.addEventListener('click', toggle);
    fill(stage, screen, tube && h('div', { cls: 'caption-below' }, caption), axis.el, h('div', { cls: 'controls' },
      iconButton('back', L`倒退 5 秒`, { onclick: () => seek(position() - 5) }), playBtn, iconButton('forward', L`前進 5 秒`, { onclick: () => seek(position() + 5) }), time,
      h('span', { cls: 'grow' }), speed, repeatBtn, cc,
      iconButton('note', L`在這裡記筆記（N）`, { onclick: startNote }),
      v.kind !== 'audio' && iconButton('full', L`全螢幕（F）`, { onclick: fullscreen })), repeatBar);
    const setPlay = () => { playBtn.replaceChildren(icon(media.paused ? 'play' : 'pause')); playBtn.setAttribute('aria-label', media.paused ? L`播放` : L`暫停`); playBtn.title = media.paused ? L`播放` : L`暫停`; loop(); };
    for (const e of ['play', 'pause', 'ended']) media.addEventListener(e, setPlay);
    media.addEventListener('ended', () => { if (repeat) { media.currentTime = repeat.a; media.play().catch(() => {}); } });
    for (const e of ['seeked', 'loadedmetadata']) media.addEventListener(e, tick);
    media.addEventListener('error', () => { broken = media.failure ?? L`這個檔案無法播放`; tick(); });
    const start = Number(params.get('t'));
    if (start > 0) media.addEventListener('loadedmetadata', () => seek(start), { once: true });
    if (tube) media.connect();
    refreshAxis(); tick();
  }
  function loop() { cancelAnimationFrame(frame); if (!gone && media && !media.paused) { tick(); frame = requestAnimationFrame(loop); } }
  function refreshAxis() {
    axis?.setChapters(v.analysis?.chapters ?? []);
    axis?.setPins(v.analysis?.points ?? [], v.notes, (n) => { show('notes'); panel.querySelector(`[data-note="${n.id}"]`)?.scrollIntoView({ block: 'nearest' }); });
    shownChapter = undefined;
  }

  let shownChapter; let broken = '';
  function tick() {
    if (!axis) return;
    let t = position();
    if (repeat && !media.paused && t >= repeat.b - 0.03) { media.currentTime = repeat.a; t = repeat.a; }
    fill(time, clock(t), h('span', null, ` / ${clock(v.duration)}`));
    const ch = axis.update(t);
    if (ch !== shownChapter) { shownChapter = ch; fill(chapterNow, ch && [h('h2', null, ch.title), h('p', null, ch.summary)]); chapterNow.hidden = !ch; }
    const i = cueIndex(t);
    const live = captions && i >= 0 && t < v.cues[i].e ? lines(v.cues[i]) : [];
    const cap = broken || live.join('\n');
    if (caption.dataset.text !== cap) { caption.dataset.text = cap; fill(caption, broken || live.map((s, k) => h('span', { cls: k ? 'caption-tr' : null }, s))); }
    caption.hidden = !cap;
    if (i !== nowCue) { nowCue = i; paintCue(); }
    const stamp = panel.querySelector('[data-now]');
    if (stamp) stamp.textContent = clock(t);
  }

  /* ---------- 標題、標籤、選單 ---------- */

  const title = h('div', { cls: 'title' }); const tagBox = h('div', { cls: 'tags' });
  function drawTitle(edit = false) {
    if (!edit) { fill(title, h('h1', null, v.title), iconButton('pen', L`修改標題`, { onclick: () => drawTitle(true) }), v.cues.length > 0 && h('a', { href: `/v/${id}/read`, cls: 'icon-btn', 'aria-label': L`全頁閱讀（E）`, title: L`全頁閱讀（E）` }, icon('read')), menu()); return; }
    const input = h('input', { type: 'text', 'aria-label': L`標題`, value: v.title, maxlength: '200' });
    const form = h('form', { cls: 'inline-form', async onsubmit(e) {
      e.preventDefault();
      if (!input.value.trim()) { input.focus(); return; }
      v.title = (await api.patch(url, { title: input.value })).title; app.setTitle(v.title); drawTitle();
    } }, input, h('button', { type: 'submit', cls: 'btn' }, h('span', null, L`儲存`)), button(L`取消`, { onclick: () => drawTitle() }));
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !composing(e)) drawTitle(); });
    fill(title, form); input.focus(); input.select();
  }
  function menu() {
    const box = h('details', { cls: 'menu' }, h('summary', { cls: 'icon-btn', 'aria-label': L`更多動作`, title: L`更多動作` }, icon('more')),
      h('div', { cls: 'menu-list' },
        h('a', { href: `${url}/export.md`, download: true }, L`匯出 Markdown`),
        v.cues.length > 0 && h('a', { href: `${url}/export.srt`, download: true }, bilingual() ? L`匯出 SRT 原文字幕` : L`匯出 SRT 字幕`),
        bilingual() && h('a', { href: `${url}/export.srt?mode=tr`, download: true }, L`匯出 SRT 譯文字幕`),
        bilingual() && h('a', { href: `${url}/export.srt?mode=both`, download: true }, L`匯出 SRT 雙語字幕`),
        !working(v) && v.playable && h('button', { type: 'button', onclick: pickSubtitles }, L`載入字幕檔`),
        h('button', { type: 'button', onclick: showKeys }, L`鍵盤操作`),
        v.link && h('a', { href: v.link.url, target: '_blank', rel: 'noreferrer' }, L`開啟原始網頁`),
        !working(v) && v.cues.length > 0 && h('button', { type: 'button', onclick: translate }, bilingual() ? L`重新翻譯字幕` : L`翻譯字幕`),
        !working(v) && v.playable && v.cues.length > 0 && h('button', { type: 'button', onclick: () => again(false) }, L`重新整理導讀`),
        !working(v) && v.playable && v.has_audio && v.cues.length > 0 && h('button', { type: 'button', onclick: () => again(true) }, L`重新轉逐字稿`),
        h('button', { type: 'button', onclick: remove }, L`刪除影片`)));
    box.addEventListener('click', (e) => { if (e.target.closest('.menu-list > *')) box.open = false; });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.open) { box.open = false; box.firstChild.focus(); } });
    return box;
  }
  const closeMenu = (e) => { const m = title.querySelector('.menu[open]'); if (m && !m.contains(e.target)) m.open = false; };
  document.addEventListener('pointerdown', closeMenu);

  async function again(transcript) {
    const ok = await confirmDialog(transcript
      ? { title: L`重新轉逐字稿？`, text: L`新的逐字稿全部完成後會先換上，接著重新整理導讀，兩者都會計入 Gemini 用量。筆記和對話會保留，舊的逐字稿可以在「校正」裡復原。`, action: L`重新轉逐字稿` }
      : { title: L`重新整理導讀？`, text: L`會沿用現有逐字稿，重新產生摘要、章節、重點與關鍵詞，並再次計入 Gemini 用量。`, action: L`重新整理` });
    if (ok && !gone) await analyze(transcript);
  }
  async function translate() {
    let to = v.options.translate === 'none' ? 'zh' : v.options.translate;
    const ok = await confirmDialog({ title: L`翻譯字幕`, text: L`逐句翻譯現有的逐字稿，會計入 Gemini 用量。原文、導讀和筆記都不會改變。`, action: L`開始翻譯`,
      extra: h('div', { cls: 'pair' }, h('div', null, h('label', { for: 'to' }, L`翻譯成`), select('to', TARGET.slice(1), to, (x) => { to = x; }))) });
    if (!ok || gone) return;
    try { await api.post(`${url}/translate`, { to }); } catch (err) {
      if (err.code !== 'SAME_LANGUAGE') notice = err.message;
      else if (await confirmDialog({ title: L`仍要翻譯嗎？`, text: L`逐字稿看起來本來就是這種語言。如果是中英夾雜的內容，可以照樣翻譯。`, action: L`照樣翻譯` }) && !gone) {
        try { await api.post(`${url}/translate`, { to, force: true }); } catch (again) { notice = again.message; }
      }
    }
    await reload();
  }
  const subtitlePicker = h('input', { type: 'file', accept: '.srt,.vtt', onchange() { const f = subtitlePicker.files[0]; subtitlePicker.value = ''; if (f) loadSubtitles(f); } });
  function pickSubtitles() { subtitlePicker.click(); }
  async function loadSubtitles(file) {
    let as = 'text';
    if (v.cues.length) {
      const ok = await confirmDialog({ title: L`載入「${file.name}」`, text: L`這支影片已經有逐字稿。載入後可以用「復原」還原。`, action: L`載入`,
        extra: h('div', { cls: 'pair' }, h('div', null, h('label', { for: 'as' }, L`這份字幕要當作`), select('as', [['text', L`原文，取代目前的逐字稿`], ['tr', L`譯文，依時間配到現有的句子`]], as, (x) => { as = x; }))) });
      if (!ok) return;
    }
    if (gone) return;
    try { const d = await api.sendSubtitles(url, file, as); if (gone) return; take(d); notice = d.skipped ? L`有 ${d.skipped} 句字幕的時間對不上，已略過。` : ''; } catch (err) { notice = err.message; }
    if (gone) return;
    show('transcript');
  }
  const onDropped = (e) => loadSubtitles(e.detail);
  window.addEventListener('subtitle-dropped', onDropped);
  /** 收下伺服器回傳的新字幕，更新畫面上所有用到字幕的地方。 */
  function take(d) { v.cues = d.cues; v.undo = d.undo; v.rev = d.rev; setRepeat(null); nowCue = -2; refreshAxis(); if (!title.querySelector('form')) drawTitle(); }

  async function dismiss() { try { await api.post(`${url}/dismiss`); } catch (err) { v.error = err.message; } await reload(); }
  async function fillMissing() { try { await api.post(`${url}/translate`, { to: v.options.translate, missing: true }); } catch (err) { notice = err.message; } await reload(); }
  async function resume() { await api.post(`${url}/analyze`, { resume: true }); await reload(); }
  async function analyze(transcript = false) { await api.post(`${url}/analyze`, { transcript }); await reload(); }
  async function remove() {
    if (!await confirmRemoval(v.title)) return;
    if (gone) return;
    await api.del(url); app.navigate('/');
  }
  function drawTags() {
    const save = async (tags) => { try { v.tags = (await api.patch(url, { tags })).tags; } finally { drawTags(); } };
    const input = h('input', { type: 'text', 'aria-label': L`新增標籤`, placeholder: L`新增標籤`, maxlength: '24' });
    input.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' || composing(e)) return;
      e.preventDefault();
      const t = input.value.trim();
      if (t && !v.tags.includes(t)) { await save([...v.tags, t]); tagBox.querySelector('input').focus(); } else input.value = '';
    });
    fill(tagBox, v.tags.map((t) => h('span', { cls: 'tag' }, t, h('button', { type: 'button', 'aria-label': L`移除標籤 ${t}`, onclick: () => save(v.tags.filter((x) => x !== t)) }, icon('close')))), input);
  }

  /* ---------- 右側面板 ---------- */

  const tabs = h('div', { cls: 'tabs', role: 'tablist', 'aria-label': L`影片內容` }, TABS.map(([k, label]) => h('button', { type: 'button', role: 'tab', id: `tab-${k}`, 'aria-controls': 'panel', onclick: () => show(k) }, h('span', null, label))));
  tabs.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault(); e.stopPropagation();
    const i = (TABS.findIndex(([k]) => k === tab) + step + TABS.length) % TABS.length;
    show(TABS[i][0]); tabs.children[i].focus();
  });
  const panel = h('div', { id: 'panel', cls: 'panel', role: 'tabpanel' });
  const side = h('section', { cls: 'side desk', 'aria-label': L`影片內容` }, tabs, panel);

  function show(k) {
    tab = k;
    const p = new URLSearchParams(location.search); p.delete('t');
    if (k === 'transcript') p.delete('tab'); else p.set('tab', k);
    history.replaceState(null, '', `${location.pathname}${p.size ? `?${p}` : ''}`);
    drawPanel();
  }
  function drawPanel() {
    TABS.forEach(([k], i) => { tabs.children[i].setAttribute('aria-selected', String(k === tab)); tabs.children[i].tabIndex = k === tab ? 0 : -1; });
    panel.setAttribute('aria-labelledby', `tab-${tab}`);
    panel.className = `panel panel-${tab}`;
    fill(panel, { transcript: drawTranscript, guide: drawGuide, chat: drawChat, notes: drawNotes }[tab]());
    nowCue = -2; tick();
  }

  /** 分析還沒完成時，逐字稿、導讀和問答共用的說明。 */
  function pendingView(what) {
    if (working(v)) {
      const steps = stagesOf(v); const at = steps.findIndex(([k]) => k === v.stage);
      return h('div', { cls: 'pending', role: 'status' }, h('h2', null, v.status === 'queued' ? L`排隊中` : L`正在分析`),
        h('ol', { cls: 'steps' }, steps.map(([, label], i) => {
          return h('li', { cls: i < at ? 'is-done' : i === at ? 'is-now' : null }, h('span', null, label), i < at && icon('check'), i === at && [h('small', null, v.detail ?? (v.progress === null ? '' : `${Math.round(v.progress * 100)}%`)), progressBar(v)]);
        })), button(L`取消分析`, { onclick: async () => { await api.post(`${url}/cancel`); setTimeout(reload, 300); } }, 'stop'));
    }
    if (v.status === 'needs_key' || v.status === 'hold') {
      return app.state.key.configured
        ? h('div', { cls: 'pending' }, h('h2', null, L`還沒有${what}`), h('p', null, L`API key 已經設定好，可以開始分析。`), button(L`開始分析`, { cls: 'btn btn-primary', onclick: resume }))
        : h('div', { cls: 'pending' }, h('h2', null, L`還沒有${what}`), h('p', null, L`設定 Gemini API key 之後，知萃才能分析這支影片。現在可以先播放和寫筆記。`), h('a', { href: '/settings', cls: 'btn btn-primary' }, h('span', null, L`前往設定`)));
    }
    if (v.status === 'failed' || v.status === 'stopped') {
      return h('div', { cls: 'pending', role: 'alert' }, h('h2', null, statusText(v)), h('p', null, v.error), v.playable || v.status === 'stopped'
        ? h('div', { cls: 'row' }, button(v.status === 'stopped' ? L`從中斷處繼續` : L`再試一次`, { cls: 'btn btn-primary', onclick: resume }), h('a', { href: '/settings', cls: 'btn' }, h('span', null, L`檢查設定`)))
        : h('p', null, L`這個檔案可能已經損壞，請刪除後換一個檔案。`));
    }
    return h('div', { cls: 'pending' }, h('p', null, v.has_audio ? L`這支影片沒有${what}。` : L`這支影片沒有聲音，所以沒有${what}。`));
  }

  /* 逐字稿 */
  let editing = false; let notice = '';
  let following = true; let rows = []; const back = button(L`回到播放位置`, { cls: 'btn follow', hidden: true, onclick: () => { follow(true); paintCue(); } });
  function follow(on) { following = on; back.hidden = on || tab !== 'transcript' || !v.cues.length; }
  /** 已經有內容時，用一行說明目前的處理狀況。 */
  function stripFor() {
    if (working(v)) return h('p', { cls: 'strip' }, statusText(v));
    if (v.status !== 'failed' && v.status !== 'stopped') {
      const left = bilingual() && v.options.translate !== 'none' ? v.cues.filter((c) => c.tr === null).length : 0;
      return left > 0 && h('div', { cls: 'strip row' }, h('span', null, L`有 ${left} 句還沒有譯文。`), button(L`補翻`, { cls: 'btn btn-quiet', onclick: fillMissing }));
    }
    return h('div', { cls: 'strip row' }, h('span', { cls: 'is-error' }, L`上次處理沒有完成：${v.error}`), button(L`繼續`, { cls: 'btn btn-quiet', onclick: resume }), button(L`略過`, { cls: 'btn btn-quiet', onclick: dismiss }));
  }
  function drawTranscript() {
    rows = [];
    if (!v.cues.length) return [notice && h('p', { cls: 'strip is-error', role: 'alert' }, notice), pendingView(L`逐字稿`), !working(v) && v.playable && h('div', { cls: 'pending pending-more' }, h('p', null, L`已經有字幕檔的話，可以直接載入，不必使用 Gemini 轉錄。`), button(L`載入 SRT 或 VTT`, { onclick: pickSubtitles }))];
    if (editing && !working(v)) return drawEditor();
    const marks = new Map();
    const pin = (t, cls) => { const i = Math.max(0, cueIndex(t)); marks.set(i, [...new Set([...(marks.get(i) ?? []), cls])]); };
    v.analysis?.points.forEach((p) => pin(p.t, 'has-ai')); v.notes.forEach((n) => pin(n.t, 'has-note'));
    const list = h('ol', { cls: 'cues' });
    const count = h('span', { cls: 'num', role: 'status' });
    const find = h('input', { type: 'search', 'aria-label': L`在逐字稿裡找字`, placeholder: L`找字`, oninput() {
      const q = find.value.trim().toLowerCase(); let n = 0;
      rows.forEach((r, i) => { const ok = !q || `${v.cues[i].text}\n${v.cues[i].tr ?? ''}`.toLowerCase().includes(q); r.hidden = !ok; if (ok) n += 1; });
      count.textContent = q ? L`${n} 句` : '';
    } });
    rows = v.cues.map((c, i) => h('li', { cls: marks.get(i)?.join(' ') }, h('button', { type: 'button', cls: 'cue', onclick: () => jump(c.t) }, h('span', { cls: 'num' }, clock(c.t)), h('span', null, lines(c).map((s, k) => (k ? h('span', { cls: 'cue-tr' }, s) : s)), marks.get(i)?.includes('has-ai') && h('span', { cls: 'visually-hidden' }, L`（AI 重點）`), marks.get(i)?.includes('has-note') && h('span', { cls: 'visually-hidden' }, L`（有筆記）`)))));
    list.append(...rows);
    for (const e of ['wheel', 'touchmove']) list.addEventListener(e, () => follow(false), { passive: true });
    follow(true);
    const modes = bilingual() && h('div', { cls: 'modes', role: 'group', 'aria-label': L`字幕顯示方式` }, [['both', L`雙語`], ['src', L`原文`], ['tr', L`譯文`]].map(([k, label]) => h('button', { type: 'button', 'aria-pressed': String(mode === k), onclick: () => { setMode(k); panel.querySelector('.modes [aria-pressed="true"]')?.focus(); } }, label)));
    const edit = !working(v) && button(L`校正`, { onclick: () => { editing = true; drawPanel(); } });
    return [stripFor(), notice && h('p', { cls: 'strip is-error', role: 'alert' }, notice), h('div', { cls: 'panel-bar' }, find, count, modes, edit), list, back];
  }

  /** 校正模式：點進一句就跳到那裡，離開欄位時自動儲存。 */
  function drawEditor() {
    const two = bilingual(); const status = h('p', { cls: 'help', role: 'status' });
    const say = (t, bad = false) => { status.textContent = t; status.classList.toggle('is-error', bad); };
    // 改動依序送出：剛改完字就按刪除時，要先存好文字再刪
    const { rev } = v; let chain = Promise.resolve(); const unsaved = new Set(); // 沒存成功的欄位
    const inTurn = (fn) => { const next = chain.then(fn); chain = next.catch(() => {}); return next; };
    const act = async (fn, after) => { try { const d = await inTurn(fn); if (gone) return; take(d); if (tab !== 'transcript' || !editing) return; drawPanel(); after?.(d); } catch (err) { say(err.message, true); } };
    const list = h('ol', { cls: 'cues cues-edit' });
    const back = (i) => { const el = panel.querySelectorAll('.cues-edit li')[Math.min(i, v.cues.length - 1)]; el?.scrollIntoView({ block: 'center' }); el?.querySelector('textarea').focus(); };
    const field = (c, i, key, label) => {
      const box = h('textarea', { rows: '1', 'aria-label': `${clock(c.t)} ${label}`, value: c[key] ?? '', maxlength: '1000' });
      box.addEventListener('focus', () => { if (cueIndex(position()) !== i) seek(c.t + 0.01); });
      box.addEventListener('change', async () => {
        if (key === 'text' && !box.value.trim()) { box.value = c.text; say(L`原文不能是空白，要移除整句請按刪除。`, true); return; }
        try { const d = await inTurn(() => api.patch(`${url}/cues/${c.n}?rev=${rev}`, { [key]: box.value })); unsaved.delete(`${c.n}:${key}`); if (gone) return; v.cues = d.cues; v.undo = d.undo; c[key] = d.cues.find((x) => x.n === c.n)?.[key] ?? box.value; undoBtn.lastChild.textContent = L`復原${v.undo ?? ''}`; undoBtn.hidden = !v.undo; nowCue = -2; tick(); say(L`已儲存`); } catch (err) { unsaved.add(`${c.n}:${key}`); say(err.message, true); }
      });
      box.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || composing(e)) return;
        e.preventDefault();
        if (e.metaKey || e.ctrlKey) repeatFrom(i); else list.children[i + (e.shiftKey ? -1 : 1)]?.querySelector(`textarea[data-key="${key}"]`)?.focus();
      });
      box.dataset.key = key; return box;
    };
    rows = v.cues.map((c, i) => h('li', null, h('button', { type: 'button', cls: 'num edit-time', 'aria-label': L`重聽 ${clock(c.t)} 這一句`, title: L`重聽這一句`, onclick: () => repeatFrom(i) }, clock(c.t)),
      h('div', { cls: 'edit-fields' }, field(c, i, 'text', L`原文`), two && field(c, i, 'tr', L`譯文`)),
      h('div', { cls: 'edit-tools' }, i > 0 && iconButton('merge', L`併入上一句`, { onclick: () => act(() => api.post(`${url}/cues/${c.n}/merge?rev=${rev}`), () => back(i - 1)) }), iconButton('trash', L`刪除這一句`, { onclick: () => act(() => api.del(`${url}/cues/${c.n}?rev=${rev}`), () => back(i)) }))));
    list.append(...rows);
    const find = h('input', { type: 'text', 'aria-label': L`要找的字`, placeholder: L`找`, maxlength: '200', oninput: () => { const q = find.value; const n = q ? v.cues.reduce((k, c) => k + c.text.split(q).length - 1 + (c.tr ? c.tr.split(q).length - 1 : 0), 0) : 0; say(q ? L`有 ${n} 處` : ''); } });
    const to = h('input', { type: 'text', 'aria-label': L`換成`, placeholder: L`換成`, maxlength: '200' });
    const undoBtn = button(L`復原${v.undo ?? ''}`, { cls: 'btn btn-quiet', hidden: !v.undo, onclick: () => act(() => api.post(`${url}/cues/undo?rev=${rev}`)) });
    undoBtn.hidden = !v.undo;
    return [h('form', { cls: 'edit-bar', onsubmit: (e) => { e.preventDefault(); if (!find.value) { find.focus(); return; } act(() => api.post(`${url}/cues/replace?rev=${rev}`, { find: find.value, to: to.value }), (d) => { const el = panel.querySelector('.edit-bar .help'); el.textContent = d.count ? L`已取代 ${d.count} 處` : L`沒有找到這個字`; }); } },
      h('div', { cls: 'edit-find' }, find, to, h('button', { type: 'submit', cls: 'btn' }, h('span', null, L`全部取代`))),
      h('div', { cls: 'row' }, status, h('span', { cls: 'grow' }), undoBtn, button(L`完成校正`, { cls: 'btn btn-primary', onclick: async () => { await chain; if (gone || (unsaved.size > 0 && !await confirmDialog({ title: L`有修改還沒存好`, text: L`有句子沒有儲存成功。離開校正的話，那些句子會保留原本的文字。`, action: L`仍要離開` })) || gone) return; editing = false; setRepeat(null); drawPanel(); } }))), list];
  }
  function paintCue() {
    if (tab !== 'transcript' || !rows.length) return;
    if (editing) { panel.querySelector('.is-now')?.classList.remove('is-now'); rows[Math.max(0, nowCue)]?.classList.add('is-now'); return; }
    panel.querySelector('.is-now')?.classList.remove('is-now');
    panel.querySelector('.cue[aria-current]')?.removeAttribute('aria-current');
    const row = rows[Math.max(0, nowCue)];
    if (nowCue < 0 || !row) return;
    row.classList.add('is-now'); row.firstChild.setAttribute('aria-current', 'true');
    if (!following || row.hidden) return;
    const list = row.parentElement;
    const top = row.offsetTop - list.offsetTop - list.clientHeight * 0.36;
    list.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches || Math.abs(top - list.scrollTop) > list.clientHeight ? 'auto' : 'smooth' });
  }

  /* 導讀 */
  function drawGuide() {
    const a = v.analysis;
    if (!a) return pendingView(L`導讀`);
    const at = (t) => timeLink(t, clock(t), jump);
    return h('div', { cls: 'guide' }, stripFor(),
      h('p', { cls: 'thesis' }, a.thesis), a.summary.split('\n').filter(Boolean).map((p) => h('p', null, p)),
      a.chapters.length > 0 && [h('h2', null, L`章節`), h('ol', { cls: 'chapters' }, a.chapters.map((c, i) => h('li', null, v.kind === 'video' && h('img', { src: `${url}/chapter/${i}?v=${a.at}`, alt: '', width: '112', height: '63', loading: 'lazy' }), h('div', null, h('h3', null, c.title), h('p', null, at(c.t), c.summary)))))],
      a.points.length > 0 && [h('h2', null, L`重點`), h('ul', { cls: 'points' }, a.points.map((p) => h('li', null, at(p.t), h('span', null, p.text))))],
      a.terms.length > 0 && [h('h2', null, L`關鍵詞`), h('dl', { cls: 'terms' }, a.terms.map((t) => h('div', null, h('dt', null, t.term), h('dd', null, t.definition, ' ', at(t.t)))))],
      h('p', { cls: 'quiet' }, L`由 ${app.state.models.find((m) => m.id === a.model)?.name ?? a.model} 於 ${day(a.at)} 整理，可能有誤，引用前請點時間核對。${v.usage ? L`累計用量 ${v.usage.total.toLocaleString('en')} tokens。` : ''}`));
  }

  /* 問答：狀態放在外層，切換分頁時進行中的回答不會中斷 */
  const chat = { draft: '', frame: false, video: false, busy: null, error: '' };
  function drawChat() {
    if (!v.cues.length && !v.analysis) return pendingView(L`可以提問的內容`);
    const log = h('div', { cls: 'log', 'aria-live': 'polite' });
    const bubble = (m) => h('div', { cls: `msg msg-${m.role}` }, m.role === 'user' ? h('p', null, m.t !== null && m.t !== undefined && [timeLink(m.t, clock(m.t), jump), ' '], m.text) : markdown(m.text, jump));
    const redraw = () => {
      fill(log, !v.messages.length && !chat.busy && h('div', { cls: 'ask-first' }, h('p', null, L`問這支影片任何問題，回答會附上可以點的時間。`), (v.analysis?.questions ?? []).map((q) => button(q, { cls: 'btn btn-long', onclick: () => send(q) }))),
        v.messages.map(bubble), chat.busy && [bubble({ role: 'user', text: chat.busy.question, t: chat.busy.t }), h('div', { cls: 'msg msg-model' }, chat.busy.text ? markdown(chat.busy.text, jump) : h('p', { cls: 'quiet' }, chat.busy.status))], chat.error && h('p', { cls: 'is-error', role: 'alert' }, chat.error));
      log.scrollTop = log.scrollHeight;
      sendBtn.hidden = Boolean(chat.busy); stopBtn.hidden = !chat.busy;
    };
    async function send(q) {
      const question = q.trim();
      if (!question || chat.busy) return;
      if (!app.state.key.configured) { chat.error = L`請先到設定頁輸入 Gemini API key。`; redraw(); return; }
      const ctl = new AbortController(); const t = position();
      const busy = { question, t: chat.frame ? t : null, text: '', status: L`正在連線`, ctl };
      chat.busy = busy; chat.error = ''; chat.draft = ''; input.value = ''; paint();
      try {
        await api.askStream(id, { question, t, frame: chat.frame, video: chat.video }, (ev) => { if (ev.text) busy.text += ev.text; if (ev.status) busy.status = ev.status; paint(); }, ctl.signal);
        v.messages.push({ role: 'user', text: question, t: busy.t }, { role: 'model', text: busy.text });
      } catch (err) { chat.draft = question; chat.error = err.name === 'AbortError' ? '' : err.message; }
      chat.busy = null;
      if (!gone && tab === 'chat') drawPanel();
    }
    let queued = false;
    const paint = () => { if (queued || gone) return; queued = true; requestAnimationFrame(() => { queued = false; if (tab === 'chat') chat.redraw?.(); }); };
    const input = h('textarea', { rows: '2', 'aria-label': L`你的問題`, placeholder: L`例如：講者對重讀的看法是什麼？`, maxlength: '2000', value: chat.draft, oninput: () => { chat.draft = input.value; } });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !composing(e)) { e.preventDefault(); send(input.value); } });
    const sendBtn = h('button', { type: 'submit', cls: 'btn btn-primary' }, h('span', null, L`送出`));
    const stopBtn = button(L`停止`, { onclick: () => chat.busy?.ctl.abort() }, 'stop');
    const opt = (k, ...label) => h('label', { cls: 'check' }, h('input', { type: 'checkbox', checked: chat[k], onchange: (e) => { chat[k] = e.target.checked; } }), h('span', null, label));
    chat.redraw = redraw;
    const form = h('form', { cls: 'composer', onsubmit: (e) => { e.preventDefault(); send(input.value); } }, input,
      v.kind !== 'audio' && opt('frame', L`附上 `, h('b', { cls: 'num', 'data-now': true }, clock(position())), L` 的畫面`), v.kind !== 'audio' && opt('video', L`讓 AI 重看影片，較慢且用量較多`),
      h('div', { cls: 'row' }, sendBtn, stopBtn, v.messages.length > 0 && button(L`清除對話`, { cls: 'btn btn-quiet', async onclick() { if (!chat.busy && await confirmDialog({ title: L`清除對話？`, text: L`這支影片的問答紀錄會永久刪除，無法復原。`, action: L`清除` })) { await api.del(`${url}/messages`); v.messages = []; drawPanel(); } } })));
    redraw(); requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
    return [log, form];
  }

  /* 筆記 */
  let noteDraft = ''; let undo = null; let noteAt = null;
  function startNote() { if (!media) return; media.pause(); noteAt = position(); show('notes'); panel.querySelector('textarea')?.focus(); }
  const setNotes = (list) => { v.notes = list; refreshAxis(); if (tab === 'notes') drawPanel(); else tick(); };
  function drawNotes() {
    if (!v.playable) return pendingView(L`筆記`);
    const input = h('textarea', { rows: '3', 'aria-label': L`新筆記`, placeholder: L`寫下你的想法`, maxlength: '4000', value: noteDraft, oninput: () => { noteDraft = input.value; } });
    const error = h('p', { cls: 'help', role: 'alert' });
    const submit = async () => {
      if (!input.value.trim()) { input.focus(); return; }
      try { const list = await api.post(`${url}/notes`, { t: noteAt ?? position(), text: input.value }); noteDraft = ''; noteAt = null; undo = null; setNotes(list); panel.querySelector('textarea')?.focus(); } catch (err) { error.textContent = err.message; error.classList.add('is-error'); }
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !composing(e)) { e.preventDefault(); submit(); } });
    const stamp = noteAt === null ? h('b', { cls: 'num', 'data-now': true }, clock(position())) : h('b', { cls: 'num' }, clock(noteAt));
    return [h('form', { cls: 'composer', onsubmit: (e) => { e.preventDefault(); submit(); } }, input, error, h('div', { cls: 'row' }, h('button', { type: 'submit', cls: 'btn btn-primary' }, h('span', null, L`記在 `, stamp)), noteAt !== null && button(L`改用目前位置`, { cls: 'btn btn-quiet', onclick: () => { noteAt = null; drawPanel(); } }))),
      undo && h('p', { cls: 'strip', role: 'status' }, L`已刪除一則筆記 `, button(L`復原`, { cls: 'btn btn-quiet', async onclick() { const n = undo; undo = null; setNotes(await api.post(`${url}/notes`, { t: n.t, text: n.text })); } })),
      v.notes.length ? h('ul', { cls: 'notes' }, v.notes.map(noteRow)) : h('p', { cls: 'quiet' }, L`還沒有筆記。播放時按 N，會暫停並記下當時的時間。`)];
  }
  function noteRow(n) {
    const li = h('li', { 'data-note': n.id });
    const view = () => fill(li, h('div', { cls: 'note-head' }, timeLink(n.t, clock(n.t), jump), h('span', { cls: 'grow' }), iconButton('pen', L`修改筆記`, { onclick: edit }), iconButton('close', L`刪除筆記`, { async onclick() { const list = await api.del(`${url}/notes/${n.id}`); undo = n; setNotes(list); } })), h('p', { cls: 'note-text' }, n.text));
    const edit = () => {
      const input = h('textarea', { rows: '4', 'aria-label': L`修改筆記`, maxlength: '4000', value: n.text });
      fill(li, h('form', { cls: 'composer', async onsubmit(e) { e.preventDefault(); if (input.value.trim()) setNotes(await api.patch(`${url}/notes/${n.id}`, { text: input.value })); } }, input, h('div', { cls: 'row' }, h('button', { type: 'submit', cls: 'btn' }, h('span', null, L`儲存`)), button(L`取消`, { cls: 'btn btn-quiet', onclick: view }))));
      input.focus();
    };
    view(); return li;
  }

  /* ---------- 更新 ---------- */

  async function reload() {
    clearTimeout(timer);
    if (gone) return;
    const was = v;
    let next;
    try { next = await api.get(url); } catch { next = was; }
    if (gone) return;
    // 對話以畫面上的為準：回答剛完成時，較早送出的查詢可能還沒有它
    v = { ...next, messages: was.messages.length > next.messages.length || chat.busy ? was.messages : next.messages };
    if (!media && v.playable) buildStage();
    const changed = was.status !== v.status || was.cues.length !== v.cues.length || was.analysis?.at !== v.analysis?.at || was.cues.some((c) => c.tr) !== bilingual();
    if (was.wave.length !== v.wave.length) axis?.setWave(v.wave);
    if (changed) { refreshAxis(); if (!title.querySelector('form')) drawTitle(); }
    const typing = panel.contains(document.activeElement) && document.activeElement.matches('input, textarea');
    if (changed ? !typing : (working(v) && panel.querySelector('.pending'))) drawPanel();
    else { const s = panel.querySelector('.strip'); if (s && working(v)) s.textContent = statusText(v); }
    if (working(v)) timer = setTimeout(reload, 1000);
  }

  const onKey = (e) => {
    if (e.target.closest('input, textarea, select, dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ' ' && e.target.closest('button, a, summary')) return;
    const cycle = () => { const list = ['both', 'src', 'tr']; if (bilingual()) setMode(list[(list.indexOf(mode) + 1) % 3]); };
    const run = {
      ' ': toggle, arrowleft: () => (e.shiftKey ? stepChapter(-1) : seek(position() - 5)), arrowright: () => (e.shiftKey ? stepChapter(1) : seek(position() + 5)), arrowup: () => stepCue(-1), arrowdown: () => stepCue(1),
      ',': () => changeSpeed(-1), '<': () => changeSpeed(-1), '.': () => changeSpeed(1), '>': () => changeSpeed(1), m: () => { if (media) media.muted = !media.muted; }, f: fullscreen,
      r: toggleRepeat, '+': () => stretch(1), '=': () => stretch(1), '-': () => stretch(-1), '[': () => markEdge(false), ']': () => markEdge(true),
      c: toggleCaptions, v: cycle, t: () => show('transcript'), g: () => show('guide'), a: () => show('chat'), n: startNote, e: () => { if (v.cues.length) app.navigate(`/v/${id}/read`); }, '?': showKeys,
    }[e.key.toLowerCase()] ?? (/^[0-9]$/.test(e.key) ? () => { follow(true); seek((v.duration * Number(e.key)) / 10); } : null);
    if (run) { e.preventDefault(); run(); }
  };
  document.addEventListener('keydown', onKey);

  drawTitle(); drawTags();
  fill(root, h('div', { cls: 'bench' }, h('div', { cls: 'bench-main' }, stage, title, tagBox, chapterNow), side));
  if (v.playable) buildStage(); else fill(stage, h('div', { cls: 'screen is-wait' }, h('p', null, v.status === 'failed' ? L`無法播放` : L`正在準備影片`)));
  drawPanel();
  if (working(v)) timer = setTimeout(reload, 1000);

  return () => {
    gone = true; clearTimeout(timer); cancelAnimationFrame(frame); chat.busy?.ctl.abort();
    window.removeEventListener('subtitle-dropped', onDropped); document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', closeMenu);
    if (media?.destroy) media.destroy(); else if (media) { media.pause(); media.removeAttribute('src'); media.load(); }
  };
}
