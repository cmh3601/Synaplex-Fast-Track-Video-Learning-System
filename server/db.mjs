import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { DATA } from './config.mjs';

/** MCP 只查詢：以唯讀方式開啟，資料庫本身就會拒絕任何寫入。 */
const READONLY = process.env.SYNAPLEX_READONLY === '1';
const db = new DatabaseSync(path.join(DATA, 'synaplex.db'), { readOnly: READONLY });
if (!READONLY) db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, filename TEXT NOT NULL, source TEXT NOT NULL,
    play TEXT, mime TEXT, kind TEXT, size INTEGER, duration REAL, has_audio INTEGER,
    created_at INTEGER NOT NULL, status TEXT NOT NULL, stage TEXT, progress REAL, detail TEXT,
    error TEXT, wave TEXT, segments TEXT, analysis TEXT, remote TEXT, usage TEXT
  );
  CREATE TABLE IF NOT EXISTS parts (
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    n INTEGER NOT NULL, cues TEXT NOT NULL, PRIMARY KEY (video_id, n)
  );
  CREATE TABLE IF NOT EXISTS cues (
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    n INTEGER NOT NULL, t REAL NOT NULL, e REAL NOT NULL, text TEXT NOT NULL,
    PRIMARY KEY (video_id, n)
  );
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY, video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    t REAL NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tags (
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    tag TEXT NOT NULL, PRIMARY KEY (video_id, tag)
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY, video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    role TEXT NOT NULL, text TEXT NOT NULL, t REAL, created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tr_parts (
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    n INTEGER NOT NULL, lang TEXT NOT NULL, text TEXT NOT NULL, PRIMARY KEY (video_id, n)
  );
  CREATE TABLE IF NOT EXISTS remote_trash (name TEXT PRIMARY KEY, expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS cue_undo (
    video_id TEXT PRIMARY KEY REFERENCES videos(id) ON DELETE CASCADE, label TEXT NOT NULL, cues TEXT NOT NULL
  );
`);

// 舊版資料庫補上新欄位
const addColumn = (table, name, type) => {
  if (!READONLY && !db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
};
addColumn('videos', 'link', 'TEXT');
addColumn('videos', 'options', 'TEXT');
addColumn('cues', 'tr', 'TEXT');
addColumn('videos', 'job', 'TEXT');
addColumn('videos', 'cue_rev', 'INTEGER NOT NULL DEFAULT 0');

/** 同一份影片庫只能由一個程式使用。用系統檔案鎖，程式不管怎麼結束都會自動放開。 */
let lock;
export function claim() {
  lock = new DatabaseSync(path.join(DATA, 'in-use.lock'));
  try { lock.exec('PRAGMA journal_mode = DELETE; BEGIN EXCLUSIVE'); return true; } catch { lock.close(); return false; }
}

/** 收好暫存紀錄再關閉，資料夾裡就只剩一個完整的資料庫檔。 */
export function close() { if (!READONLY) db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); db.close(); lock?.close(); }

/** 存一份完整的資料庫複本，蓋掉上一份。 */
export function snapshot(file) { fs.rmSync(file, { force: true }); db.prepare('VACUUM INTO ?').run(file); fs.chmodSync(file, 0o600); }

const cache = new Map();
const q = (sql) => cache.get(sql) ?? (cache.set(sql, db.prepare(sql)), cache.get(sql));
export const all = (sql, ...a) => q(sql).all(...a);
export const get = (sql, ...a) => q(sql).get(...a);
export const run = (sql, ...a) => q(sql).run(...a);

export function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (err) { db.exec('ROLLBACK'); throw err; }
}

export const setting = (k, fallback = null) => get('SELECT v FROM settings WHERE k = ?', k)?.v ?? fallback;
export const setSetting = (k, v) =>
  run('INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, v);

const JSON_COLS = ['wave', 'segments', 'analysis', 'remote', 'usage', 'link', 'options', 'job'];
export const DEFAULTS = { lang: 'auto', translate: 'none', ocr: false, wide: false, hold: false };
const COLS = new Set(['title', 'filename', 'source', 'play', 'mime', 'kind', 'size', 'duration', 'has_audio', 'status', 'stage',
  'progress', 'detail', 'error', ...JSON_COLS]);

export function video(id) {
  const row = get('SELECT * FROM videos WHERE id = ?', id);
  if (!row) return null;
  for (const c of JSON_COLS) row[c] = row[c] ? JSON.parse(row[c]) : null;
  row.options = { ...DEFAULTS, ...row.options };
  return row;
}

export function patchVideo(id, patch) {
  const keys = Object.keys(patch);
  for (const k of keys) if (!COLS.has(k)) throw new Error(`未知欄位 ${k}`);
  const values = keys.map((k) => (JSON_COLS.includes(k) && patch[k] !== null ? JSON.stringify(patch[k]) : patch[k]));
  run(`UPDATE videos SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...values, id);
}
