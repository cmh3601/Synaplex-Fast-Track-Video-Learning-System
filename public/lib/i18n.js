import en from '../lang/en.js';
import { translator } from '../lang/format.js';

/** 伺服器送出網頁時就寫好語言，所以一開始就知道，畫面不會先閃過另一種語言。換語言時會重新載入。 */
export const LANG = globalThis.document?.documentElement?.lang === 'en' ? 'en' : 'zh';
export const LOCALE = LANG === 'en' ? 'en-GB' : 'zh-TW';
/** 每種語言用自己的文字書寫，看不懂目前介面的人才找得到。 */
export const LANGUAGES = [['zh', '繁體中文'], ['en', 'English']];
export const L = translator(() => (LANG === 'en' ? en : null));
