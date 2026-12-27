import { clock, day, fill, h, icon } from '../lib/dom.js';
import * as api from '../lib/api.js';
import { spine } from '../lib/axis.js';
import { progressBar, statusText, working } from '../lib/status.js';

export async function library(root, app) {
  app.setTitle('');
  let videos = await api.get('/api/videos');
  let timer; let gone = false;
  const tag = () => new URLSearchParams(location.search).get('tag');
  const notice = h('div'); const filter = h('div', { cls: 'tags', role: 'group', 'aria-label': '依標籤篩選' }); const list = h('ul', { cls: 'catalog' });
  const add = h('a', { href: '/add', cls: 'btn btn-primary' }, icon('plus'), h('span', null, '放入影片'));
  const head = h('div', { cls: 'page-head' }, h('h1', null, '影片庫'), add);

  function row(v) {
    const status = statusText(v);
    return h('li', { cls: 'entry' },
      h('div', { cls: 'entry-pic' }, v.kind === 'video' || v.kind === 'youtube' ? h('img', { src: `/api/videos/${v.id}/poster`, alt: '', width: '160', height: '90', loading: 'lazy', onerror: (e) => e.target.remove() }) : v.kind === 'audio' ? h('span', null, '音檔') : null),
      h('div', { cls: 'entry-main' },
        h('h2', null, h('a', { href: `/v/${v.id}` }, v.title)),
        status ? h('div', { cls: 'entry-status' }, h('p', { cls: v.status === 'failed' ? 'is-error' : null }, v.status === 'failed' || v.status === 'stopped' ? v.error || status : status), working(v) && progressBar(v)) : h('p', { cls: 'entry-thesis' }, v.thesis),
        v.tags.length > 0 && h('div', { cls: 'tags' }, v.tags.map((t) => h('span', { cls: 'tag' }, t)))),
      h('div', { cls: 'entry-spine' }, v.duration ? spine(v) : null),
      h('div', { cls: 'entry-meta' }, h('span', { cls: 'num' }, v.duration ? clock(v.duration) : ''), v.link && h('span', null, { youtube: 'YouTube', drive: '雲端硬碟', direct: '網址' }[v.link.type]), h('time', { datetime: new Date(v.created_at).toISOString() }, day(v.created_at))));
  }

  function draw() {
    const { key } = app.state;
    fill(notice, !key.configured && videos.length > 0 && h('div', { cls: 'notice desk' }, h('p', null, '還沒有設定 Gemini API key。影片現在就能播放和寫筆記，設定後才會開始分析。'), h('a', { href: '/settings', cls: 'btn' }, h('span', null, '前往設定'))));
    const tags = [...new Set(videos.flatMap((v) => v.tags))].sort((a, b) => a.localeCompare(b, 'zh-Hant'));
    const chosen = tags.includes(tag()) ? tag() : null;
    const link = (label, value) => h('a', { cls: 'tag', href: value ? `/?tag=${encodeURIComponent(value)}` : '/', 'aria-current': chosen === value ? 'true' : null }, label);
    fill(filter, tags.length > 0 && [link('全部', null), tags.map((t) => link(t, t))]);
    filter.hidden = !tags.length;
    add.hidden = !videos.length;
    fill(list, videos.filter((v) => !chosen || v.tags.includes(chosen)).map(row));
    list.hidden = !videos.length;
    empty.hidden = videos.length > 0;
  }

  const empty = h('div', { cls: 'empty desk' },
    h('h2', null, '貼網址，或把影片拖進來'),
    h('p', null, '知萃會轉成逐字稿，整理出章節、重點與關鍵詞，之後就能搜尋、提問和做筆記。'),
    h('div', { cls: 'row' }, h('a', { href: '/add', cls: 'btn btn-primary' }, icon('plus'), h('span', null, '放入影片')),
      !app.state.key.configured && h('a', { href: '/settings', cls: 'btn' }, h('span', null, '先設定 API key'))),
    h('p', { cls: 'quiet' }, '可以用 YouTube 公開影片、Google 雲端硬碟共用連結，或電腦裡的 MP4、MOV、MKV、WebM、MP3、M4A。原始檔案會留在原位。'));

  async function poll() {
    clearTimeout(timer);
    if (gone) return;
    try { videos = await api.get('/api/videos'); if (!gone) draw(); } catch { /* 下次再試 */ }
    if (videos.some(working)) timer = setTimeout(poll, 1200);
  }
  window.addEventListener('library-changed', poll);
  fill(root, h('div', { cls: 'page' }, head, notice, filter, list, empty));
  draw();
  if (videos.some(working)) timer = setTimeout(poll, 1200);
  return () => { gone = true; clearTimeout(timer); window.removeEventListener('library-changed', poll); };
}
