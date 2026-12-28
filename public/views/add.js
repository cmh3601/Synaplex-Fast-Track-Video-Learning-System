import { button, clock, fill, h, iconButton } from '../lib/dom.js';
import * as api from '../lib/api.js';
import { SPOKEN, TARGET, loadOptions, saveOptions, select } from '../lib/options.js';
import { YouTubeMedia } from '../lib/youtube.js';
import { L } from '../lib/i18n.js';

const mb = (n) => (n > 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1024 ** 2))} MB`);

export async function add(root, app) {
  app.setTitle(L`放入影片`);
  const opts = loadOptions();
  let files = app.takeFiles(); let link = null; let player = null; let timer; let turn = 0; let gone = false;

  /* ---------- 來源 ---------- */
  const help = h('p', { id: 'link-help', cls: 'help', 'aria-live': 'polite' });
  const HINT = L`支援 YouTube 公開影片、Google 雲端硬碟的共用連結，以及直接指向影片檔的網址。`;
  const say = (text, bad = false) => { help.textContent = text; help.classList.toggle('is-error', bad); input.setAttribute('aria-invalid', String(bad)); };
  const input = h('input', { id: 'link', name: 'link', type: 'url', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', 'aria-describedby': 'link-help', oninput: () => { clearTimeout(timer); timer = setTimeout(check, 450); } });
  const preview = h('div', { cls: 'add-preview' });
  const chosen = h('ul', { cls: 'add-files' });
  const submit = h('button', { type: 'submit', cls: 'btn btn-primary' }, h('span', null, L`開始`));

  function clearLink() { link = null; player?.destroy(); player = null; fill(preview); }
  async function check() {
    const mine = ++turn; clearLink(); ready();
    const url = input.value.trim();
    if (!url) { say(HINT); return; }
    if (files.length) { files = []; drawFiles(); }
    say(L`正在確認這個網址`);
    try {
      const found = await api.post('/api/links/check', { url });
      if (mine !== turn || gone) return;
      if (found.type === 'youtube') await showYouTube(found, mine);
      else { link = found; say(found.type === 'drive' ? L`Google 雲端硬碟的檔案。共用設定要是「知道連結的任何人」，知萃才拿得到。` : L`會直接從這個網址下載影片檔。`); ready(); }
    } catch (err) { if (mine === turn && !gone) say(err.message, true); }
  }
  async function showYouTube(found, mine) {
    say(L`正在讀取影片長度`);
    player = new YouTubeMedia(found.id);
    const mineOne = player;
    const length = h('span', { cls: 'num' });
    fill(preview, h('div', { cls: 'add-frame' }, player.el), h('div', null, h('h3', null, found.title), h('p', { cls: 'quiet' }, found.author), length));
    player.addEventListener('error', () => { if (mine === turn) say(L`不能使用這支影片：${mineOne.failure}`, true); });
    player.addEventListener('loadedmetadata', async () => {
      for (let i = 0; i < 40 && mine === turn && !gone; i += 1) {
        const d = mineOne.duration;
        if (d > 0) { link = { ...found, duration: d }; length.textContent = clock(d); say(L`YouTube 公開影片。會直接從 YouTube 播放，不會下載到電腦。`); ready(); return; }
        await new Promise((r) => { setTimeout(r, 250); });
      }
      if (mine === turn && !gone) say(L`讀不到影片長度。直播中的影片要等結束後才能使用。`, true);
    });
    await player.connect();
  }

  function drawFiles() {
    fill(chosen, files.map((f, i) => h('li', null, h('span', { cls: 'upload-name' }, f.name), h('span', { cls: 'num quiet' }, mb(f.size)), iconButton('close', L`移除 ${f.name}`, { onclick: () => { files.splice(i, 1); drawFiles(); } }))));
    chosen.hidden = !files.length; ready();
  }
  const takeMore = (list) => { if (!list.length) return; turn += 1; input.value = ''; clearLink(); say(HINT); files = [...files, ...list]; drawFiles(); };
  const onFiles = (e) => takeMore(e.detail);
  window.addEventListener('files-chosen', onFiles);

  /* ---------- 選項 ---------- */
  const set = (k) => (v) => { opts[k] = v; saveOptions(opts); ready(); };
  const check1 = (k, label, note) => {
    const box = h('input', { type: 'checkbox', checked: opts[k], 'aria-describedby': `note-${k}`, onchange: () => set(k)(box.checked) });
    return h('div', { cls: 'choice', 'data-choice': k }, h('label', { cls: 'check' }, box, h('span', null, label)), h('p', { id: `note-${k}`, cls: 'help' }, note));
  };
  const wide = check1('wide', L`直式影片補成橫式`, L`手機直拍的影片會置中，左右補黑邊成 16:9，字幕才有足夠的寬度。橫式影片不受影響。`);
  const same = h('p', { cls: 'help' });

  function ready() {
    submit.disabled = false;
    wide.hidden = link?.type === 'youtube';
    same.textContent = opts.translate === 'none' ? L`逐字稿會維持影片原本的語言，導讀則使用介面的語言。`
      : opts.translate === opts.lang ? L`翻譯的語言和影片相同，會自動略過翻譯。` : L`逐字稿會同時保留原文和譯文，播放時可以切換。`;
    submit.firstChild.textContent = opts.hold ? L`放入影片庫` : L`放入並開始分析`;
  }

  async function go(e) {
    e.preventDefault();
    if (files.length) { app.sendFiles(files, { ...opts }); app.navigate('/'); return; }
    if (!link) { if (!input.value.trim()) say(L`請貼上網址，或選擇電腦裡的檔案。`, true); input.focus(); return; }
    submit.disabled = true;
    try {
      const v = await api.post('/api/links', { url: link.url, duration: link.duration, options: opts });
      app.navigate(v.existing || link.type === 'youtube' ? `/v/${v.id}` : '/');
    } catch (err) { say(err.message, true); ready(); }
  }

  fill(root, h('form', { cls: 'page page-narrow', novalidate: true, onsubmit: go }, h('div', { cls: 'page-head' }, h('h1', null, L`放入影片`)),
    h('section', { cls: 'setting' }, h('h2', null, L`影片在哪裡`), h('div', null,
      h('div', { cls: 'key-form' }, h('label', { for: 'link' }, L`網址`), h('div', { cls: 'field field-link' }, input), help), preview,
      h('div', { cls: 'add-pick desk' }, h('p', null, L`或把檔案拖進視窗`), button(L`從這台電腦選擇`, { onclick: app.pickFiles }, 'plus')), chosen)),
    h('section', { cls: 'setting' }, h('h2', null, L`語言與字幕`), h('div', null,
      h('div', { cls: 'pair' }, h('div', null, h('label', { for: 'lang' }, L`影片說的語言`), select('lang', SPOKEN, opts.lang, set('lang'))),
        h('div', null, h('label', { for: 'translate' }, L`把字幕翻譯成`), select('translate', TARGET, opts.translate, set('translate')))), same,
      check1('ocr', L`優先採用畫面上的字幕`, L`影片本身已經印有字幕，或專有名詞很多時勾選，用字會更準。因為要連畫面一起讀，轉逐字稿的用量約為平常的十倍。只對影片有效。`))),
    h('section', { cls: 'setting' }, h('h2', null, L`處理方式`), h('div', null, wide,
      check1('hold', L`先放著，晚點再分析`, L`只加入影片庫，不使用 Gemini，也不產生費用。之後在影片頁按「開始分析」。`))),
    h('div', { cls: 'row row-end' }, h('a', { href: '/', cls: 'btn' }, h('span', null, L`取消`)), submit),
    !app.state.key.configured && h('div', { cls: 'notice desk' }, h('p', null, L`還沒有設定 Gemini API key。影片可以先放進來，設定後才會開始分析。`), h('a', { href: '/settings', cls: 'btn' }, h('span', null, L`前往設定`)))));
  say(HINT); drawFiles();
  if (!files.length) input.focus({ preventScroll: true });
  return () => { gone = true; turn += 1; clearTimeout(timer); player?.destroy(); window.removeEventListener('files-chosen', onFiles); };
}
