import { h } from './dom.js';
import { L } from './i18n.js';

let loading = null;
function loadApi() {
  loading ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const s = h('script', { src: 'https://www.youtube.com/iframe_api' });
    s.onerror = () => { loading = null; s.remove(); reject(new Error(L`連不上 YouTube，請檢查網路連線`)); };
    document.head.append(s);
  });
  return loading;
}
const ERRORS = { 2: L`影片編號不正確`, 5: L`播放器發生錯誤`, 100: L`影片已刪除或不公開`, 101: L`影片擁有者不允許在其他網站播放`, 150: L`影片擁有者不允許在其他網站播放`, 153: L`YouTube 拒絕了嵌入播放` };

/** 把 YouTube 官方播放器包成和 <video> 相同的介面，工作台就能共用同一套程式。 */
export class YouTubeMedia extends EventTarget {
  #player = null; #ready = false; #started = false; #state = -1; #pending = null; #rate = 1; #from = 0; #at = 0; #timers = [];

  constructor(id) {
    super();
    const src = `https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&playsinline=1&rel=0&origin=${encodeURIComponent(location.origin)}`;
    this.el = h('iframe', { cls: 'yt', src, title: L`YouTube 播放器`, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', referrerpolicy: 'strict-origin-when-cross-origin' });
    this.failure = null;
  }

  /** iframe 放進頁面後才能連接播放器。 */
  async connect() {
    try {
      const YT = await loadApi();
      if (!this.el.isConnected) return;
      this.#player = new YT.Player(this.el, { host: 'https://www.youtube-nocookie.com', events: {
        onReady: () => { this.#ready = true; this.#player.setPlaybackRate(this.#rate); this.#emit('loadedmetadata'); },
        onStateChange: ({ data }) => {
          const was = this.paused; this.#state = data;
          if (data === 1 || data === 3) this.#started = true;
          if (data === 1 && this.#pending !== null) { const t = this.#pending; this.#pending = null; this.#seek(t); }
          if (was !== this.paused) this.#emit(this.paused ? 'pause' : 'play');
          if (data === 0) this.#emit('ended');
        },
        onError: ({ data }) => { this.failure = ERRORS[data] ?? L`這支影片無法播放`; this.#emit('error'); },
      } });
    } catch (err) { this.failure = err.message; this.#emit('error'); }
  }
  #emit(type) { this.dispatchEvent(new Event(type)); }
  #seek(t) {
    this.#at = t; this.#from = performance.now(); this.#player.seekTo(t, true);
    this.#timers.forEach(clearTimeout); this.#timers = [60, 700].map((ms) => setTimeout(() => this.#emit('seeked'), ms));
  }

  get duration() { return this.#ready ? this.#player.getDuration() || 0 : 0; }
  get paused() { return this.#state !== 1 && this.#state !== 3; }
  get currentTime() {
    if (this.#pending !== null) return this.#pending;
    if (!this.#ready) return 0;
    // 剛跳轉時播放器還會回報舊位置，先相信我們要去的地方。
    // 網路慢時可能超過一秒，所以等到回報的位置真的接近目標，最多等 5 秒。
    const t = this.#player.getCurrentTime() || 0; const waited = performance.now() - this.#from;
    if (waited < 600 || (waited < 5000 && Math.abs(t - this.#at) > waited / 1000 * 3 + 1)) return this.#at;
    return t;
  }
  set currentTime(t) {
    // 還沒開始播放時呼叫 seekTo 會自動開播，所以先記著，等按下播放再跳。
    if (this.#ready && this.#started) this.#seek(t); else { this.#pending = t; this.#emit('seeked'); }
  }
  get playbackRate() { return this.#rate; }
  set playbackRate(r) { this.#rate = r; if (this.#ready) this.#player.setPlaybackRate(r); }
  get muted() { return this.#ready && this.#player.isMuted(); }
  set muted(on) { if (this.#ready) { if (on) this.#player.mute(); else this.#player.unMute(); } }
  async play() { if (this.#ready) this.#player.playVideo(); }
  pause() { if (this.#ready) this.#player.pauseVideo(); }
  destroy() { this.#timers.forEach(clearTimeout); this.#ready = false; try { this.#player?.destroy(); } catch { /* 頁面已離開 */ } this.el.remove(); }
}
