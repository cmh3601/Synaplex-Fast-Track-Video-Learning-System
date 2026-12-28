import en from '../public/lang/en.js';
import { translator } from '../public/lang/format.js';
import { get, setSetting, setting } from './db.mjs';

export const LANGUAGES = ['zh', 'en'];
export const lang = () => (setting('lang') === 'en' ? 'en' : 'zh');
/** 每次使用時才查目前的語言，切換後不必重新啟動。 */
export const L = translator(() => (lang() === 'en' ? en : null));
/** 翻譯放在變數裡的文字，例如模型說明。 */
export const say = (text) => L([text]);

/** 還沒選過語言時：新的影片庫看瀏覽器的語言，已經在使用的維持中文。 */
export function settle(accept = '') {
  if (setting('lang')) return;
  const first = /^\s*([a-z]{2,3})/i.exec(accept)?.[1].toLowerCase();
  setSetting('lang', !first || first === 'zh' || get('SELECT 1 FROM videos LIMIT 1') ? 'zh' : 'en');
}

/** 網頁本身的文字也換成目前的語言。 */
export const page = (html) => (lang() === 'en' ? html.replace('lang="zh-Hant-TW"', 'lang="en"')
  .replace(/(content="|>)([^"<>]*[\u4e00-\u9fff][^"<>]*)(?=["<])/g, (_, before, text) => before + say(text)) : html);
