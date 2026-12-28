import { spawn } from 'node:child_process';
import path from 'node:path';
import { L } from './i18n.mjs';

/**
 * ffmpeg / ffprobe 的位置：SYNAPLEX_FFMPEG、SYNAPLEX_FFPROBE 可個別指定；
 * Windows 安裝版把兩者放在 runtime 資料夾，由 App 用 SYNAPLEX_BIN_DIR 告知；
 * 都沒有時用系統 PATH 裡的。
 */
function tool(name) {
  const override = process.env[`SYNAPLEX_${name.toUpperCase()}`];
  if (override) return override;
  if (process.env.SYNAPLEX_BIN_DIR) {
    return path.join(process.env.SYNAPLEX_BIN_DIR, process.platform === 'win32' ? `${name}.exe` : name);
  }
  return name;
}
const FFMPEG = tool('ffmpeg');
const FFPROBE = tool('ffprobe');

/** 執行 ffmpeg 或 ffprobe；signal 中止時會結束子程序。 */
function exec(cmd, args, { signal, onStdout, onProgress } = {}) {
  return new Promise((resolve, reject) => {
    // windowsHide：從 Windows 桌面 App 啟動時，不要閃出主控台視窗。
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], signal, killSignal: 'SIGKILL', windowsHide: true });
    const out = [];
    let err = '';
    p.stdout.on('data', (d) => (onStdout ? onStdout(d) : out.push(d)));
    p.stderr.on('data', (d) => {
      const s = String(d);
      err = (err + s).slice(-4000);
      const m = onProgress && s.match(/time=(\d+):(\d+):([\d.]+)/);
      if (m) onProgress(+m[1] * 3600 + +m[2] * 60 + +m[3]);
    });
    p.on('error', (e) => reject(e.code !== 'ENOENT' ? e
      : new Error(process.env.SYNAPLEX_BIN_DIR ? L`找不到 ${path.basename(cmd)}，請重新安裝知萃` : L`找不到 ${cmd}，請先安裝 ffmpeg`)));
    p.on('close', (code) => (code === 0
      ? resolve(Buffer.concat(out))
      : reject(new Error(err.trim().split('\n').at(-1) || L`${cmd} 結束代碼 ${code}`))));
  });
}
/** 只准讀指定的檔案；有些影片格式其實是清單，會指向別的檔案或網址。 */
const LOCAL = ['-protocol_whitelist', 'file,pipe'];
const ff = (args, opts) => exec(FFMPEG, ['-hide_banner', '-nostdin', '-y', ...args], opts);

export async function probe(file) {
  const raw = await exec(FFPROBE, ['-v', 'error', ...LOCAL, '-show_format', '-show_streams', '-of', 'json', file]);
  const info = JSON.parse(raw);
  if (/hls|dash|concat|sdp|rtsp|imf/.test(info.format?.format_name ?? '')) throw new Error(L`這是播放清單，不是影片檔`);
  const streams = info.streams ?? [];
  const v = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const a = streams.find((s) => s.codec_type === 'audio');
  const duration = Number(info.format?.duration ?? v?.duration ?? a?.duration ?? 0);
  if ((!v && !a) || !(duration > 0)) throw new Error(L`這個檔案沒有可播放的影像或聲音`);
  const turned = Math.abs(Number(v?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0)) % 180 === 90;
  return {
    duration, video: v?.codec_name ?? null, audio: a?.codec_name ?? null, format: info.format?.format_name ?? '',
    portrait: Boolean(v) && (turned ? v.width > v.height : v.height > v.width),
  };
}

/** 主流瀏覽器都能直接播放的組合，其他的轉成 MP4。 */
export function playableAs(p) {
  const audioOk = !p.audio || ['aac', 'mp3', 'opus', 'vorbis', 'flac'].includes(p.audio);
  if (!audioOk) return null;
  if (!p.video) {
    if (/mp3/.test(p.format)) return 'audio/mpeg';
    if (/mp4|m4a|mov/.test(p.format)) return 'audio/mp4';
    if (/ogg/.test(p.format)) return 'audio/ogg';
    if (/flac/.test(p.format)) return 'audio/flac';
    return null;
  }
  if (/mp4|mov/.test(p.format) && ['h264', 'av1', 'vp9'].includes(p.video)) return 'video/mp4';
  if (/webm/.test(p.format) && ['vp8', 'vp9', 'av1'].includes(p.video)) return 'video/webm';
  return null;
}

export function toPlayable(src, dest, isVideo, opts) {
  return ff([...LOCAL, '-i', src, ...(isVideo
    ? ['-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p']
    : ['-map', '0:a:0', '-vn']),
  '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-movflags', '+faststart', dest], opts);
}

/** 直式影片置中，左右補黑邊成 16:9，高度最多 1080。 */
export function toWide(src, dest, opts) {
  return ff([...LOCAL, '-i', src, '-map', '0:v:0', '-map', '0:a:0?', '-vf', "scale=-2:'min(1080,ih)',pad='ceil(ih*16/9/2)*2':ih:'(ow-iw)/2':0:black,setsar=1",
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-ac', '2', '-movflags', '+faststart', dest], opts);
}

/** 給 Gemini 看的小檔：每秒 4 格、最寬 1280，夠讀投影片，上傳又快。 */
export function toProxy(src, dest, opts) {
  return ff([...LOCAL, '-i', src, '-map', '0:v:0', '-map', '0:a:0?', '-vf', "fps=4,scale='min(1280,iw)':-2",
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '29', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '48k', '-ac', '1', '-movflags', '+faststart', dest], opts);
}

export function audioPart(src, start, length, opts) {
  return exec(FFMPEG, ['-hide_banner', '-nostdin', '-ss', String(start), '-t', String(length), ...LOCAL, '-i', src,
    '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '48k', '-f', 'mp3', 'pipe:1'], opts);
}

/** 讀畫面字幕用的片段：每秒 1 格就抓得到字幕，限制位元率讓 8 分鐘也能直接夾帶在請求裡。 */
export function videoPart(src, start, length, opts) {
  return exec(FFMPEG, ['-hide_banner', '-nostdin', '-ss', String(start), '-t', String(length), ...LOCAL, '-i', src,
    '-map', '0:v:0', '-map', '0:a:0?', '-vf', "fps=2,scale='min(1280,iw)':-2", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28',
    '-maxrate', '170k', '-bufsize', '700k', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '40k', '-ac', '1',
    '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1'], opts);
}

export function still(src, t, width, opts) {
  return exec(FFMPEG, ['-hide_banner', '-nostdin', '-ss', String(Math.max(0, t)), ...LOCAL, '-i', src, '-frames:v', '1',
    '-vf', `scale='min(${width},iw)':-2`, '-q:v', '4', '-f', 'mjpeg', 'pipe:1'], opts);
}

const RATE = 8000;
const STEP = 800; // 每 0.1 秒一個值
export const ENVELOPE_HZ = RATE / STEP;

/** 整支影片的音量包絡，每秒 10 個 RMS 值。 */
export async function envelope(src, opts = {}) {
  const env = [];
  let sum = 0; let n = 0; let carry = null;
  await exec(FFMPEG, ['-hide_banner', '-nostdin', ...LOCAL, '-i', src, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', 'pipe:1'], {
    ...opts,
    onStdout(chunk) {
      let b = carry ? Buffer.concat([carry, chunk]) : chunk;
      const usable = b.length - (b.length % 2);
      carry = usable < b.length ? b.subarray(usable) : null;
      for (let i = 0; i < usable; i += 2) {
        const s = b.readInt16LE(i) / 32768;
        sum += s * s; n += 1;
        if (n === STEP) { env.push(Math.sqrt(sum / n)); sum = 0; n = 0; }
      }
    },
  });
  if (n) env.push(Math.sqrt(sum / n));
  return env;
}

/** 縮成固定格數給畫面用，0 到 1。 */
export function buckets(env, count) {
  if (!env.length) return [];
  const out = Array.from({ length: count }, (_, i) => {
    const a = Math.floor((i * env.length) / count);
    const b = Math.max(a + 1, Math.floor(((i + 1) * env.length) / count));
    let peak = 0;
    for (let j = a; j < b && j < env.length; j += 1) peak = Math.max(peak, env[j]);
    return peak;
  });
  const top = Math.max(...out, 0.001);
  return out.map((v) => Math.round((v / top) ** 0.7 * 100) / 100);
}

/** 以 target 秒為目標切段，切點挪到前後 25 秒內最安靜的地方，避免切斷句子。 */
export function splitAtQuiet(env, duration, target = 480, slack = 25) {
  const cuts = [0];
  while (duration - cuts.at(-1) > target * 1.25) {
    const aim = cuts.at(-1) + target;
    const from = Math.round((aim - slack) * ENVELOPE_HZ);
    const to = Math.min(env.length - 5, Math.round((aim + slack) * ENVELOPE_HZ));
    let best = aim; let low = Infinity;
    for (let i = from; i < to; i += 1) {
      const level = env[i - 2] + env[i - 1] + env[i] + env[i + 1] + env[i + 2];
      if (level < low) { low = level; best = i / ENVELOPE_HZ; }
    }
    cuts.push(best);
  }
  return cuts.map((start, i) => ({ start, end: cuts[i + 1] ?? duration }));
}
