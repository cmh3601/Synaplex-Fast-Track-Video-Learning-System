import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PUBLIC = path.join(ROOT, 'public');

/** 下載版的 App：程式旁邊附有自己的 Node.js。 */
export const INSTALLED = ['node', 'node.exe'].some((name) => fs.existsSync(path.join(ROOT, 'runtime', name)));
/** 系統留給每個使用者放 App 資料的位置。 */
const APP_DATA = process.platform === 'win32' ? process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local') : path.join(os.homedir(), 'Library', 'Application Support');
/** 下載版更新時會換掉整個程式資料夾，影片庫要放在別處；其他情況放在專案的 data/。 */
export const DEFAULT_DATA = INSTALLED ? path.join(APP_DATA, 'Synaplex', 'data') : path.join(ROOT, 'data');
export const DATA = path.resolve(process.env.SYNAPLEX_DATA || DEFAULT_DATA);
export const MEDIA = path.join(DATA, 'media');
export const PORT = Number(process.env.SYNAPLEX_PORT || 4711);
export const HOST = '127.0.0.1';

if (process.env.SYNAPLEX_READONLY !== '1') fs.mkdirSync(MEDIA, { recursive: true, mode: 0o700 });

const GOOGLE = 'https://generativelanguage.googleapis.com';

/** 測試時可以把 Gemini 換成本機的假伺服器；其他主機一律拒絕，避免金鑰被導到別處。 */
function geminiBase() {
  const override = process.env.SYNAPLEX_GEMINI_BASE;
  if (!override) return GOOGLE;
  const url = new URL(override);
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) {
    throw new Error('SYNAPLEX_GEMINI_BASE 只能指向本機，用於測試');
  }
  return url.origin;
}
export const GEMINI_BASE = geminiBase();

export const MODELS = [
  { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', note: '回應最快，免費方案可用，適合塞車時或只需要重點時' },
  { id: 'gemini-helium', name: 'Gemini Helium', note: '整理得最細，免費方案可用，尖峰時段可能塞車' },
  { id: 'gemini-4-neon', name: 'Gemini Neon', note: '需要付費方案，理解力更強，適合專業課程與研討會' },
  { id: 'gemini-4-carbon', name: 'Gemini Carbon', note: '需要付費方案，推理最強，適合艱深內容' },
];

/** 還沒選過模型時使用的預設值，和選單順序無關。 */
export const DEFAULT_MODEL = 'gemini-helium';
