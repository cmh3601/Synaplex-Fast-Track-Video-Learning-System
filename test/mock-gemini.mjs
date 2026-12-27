/**
 * 假的 Gemini：只實作知萃會用到的端點，用來在沒有金鑰、不花用量的情況下測試。
 * 回傳內容來自 fixture，不是真的 AI 分析。
 */
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const TEST_KEY = 'mock-key-for-local-tests-0001';

export function startMock({ port = 0, fixture, delay = 0 } = {}) {
  const fx = typeof fixture === 'string' ? JSON.parse(fs.readFileSync(fixture, 'utf8')) : fixture;
  const log = { downloads: 0, skip: null, failDelete: 0, file: Buffer.alloc(0), interactions: [], uploads: [], deleted: [], fail: [] };
  let polls = 0;
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const server = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const origin = `http://127.0.0.1:${server.address().port}`;
    const send = (status, data, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(data)); };
    if (req.url === '/session/1') {
      log.uploads.push(raw.length);
      return send(200, { file: { name: 'files/mock1', uri: `${origin}/v1beta/files/mock1`, state: 'PROCESSING', expirationTime: new Date(Date.now() + 48 * 3600e3).toISOString() } });
    }
    // 以下模擬 YouTube 與雲端硬碟
    if (req.url.startsWith('/oembed')) return req.url.includes('private0000') ? send(401, {}) : send(200, { title: '測試講座', author_name: '測試頻道' });
    if (req.url.startsWith('/vi/')) { res.writeHead(200, { 'content-type': 'image/jpeg' }); return res.end(Buffer.from([0xff, 0xd8, 0xff, 0xd9])); }
    if (req.url.startsWith('/download')) {
      log.downloads += 1;
      if (req.url.includes('notshared00')) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<html>sign in</html>'); }
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-disposition': `attachment; filename="x.mp4"; filename*=UTF-8''${encodeURIComponent('雲端課程.mp4')}`, 'content-length': log.file.length });
      return res.end(log.file);
    }
    if (req.url === '/away') { res.writeHead(302, { location: 'http://127.0.0.1:1/x.mp4' }); return res.end(); }
    if (req.headers['x-goog-api-key'] !== TEST_KEY) return send(400, { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } });
    if (req.url.startsWith('/v1beta/models')) return send(200, { models: [] });
    if (req.url === '/upload/v1beta/files') return send(200, {}, { 'x-goog-upload-url': `${origin}/session/1` });
    if (req.url === '/v1beta/files/mock1') {
      if (req.method === 'DELETE' && log.failDelete) { log.failDelete -= 1; return send(500, { error: { code: 500, message: 'mock' } }); }
      if (req.method === 'DELETE') { log.deleted.push('files/mock1'); return send(200, {}); }
      polls += 1;
      return send(200, { name: 'files/mock1', uri: `${origin}/v1beta/files/mock1`, state: polls > 1 ? 'ACTIVE' : 'PROCESSING' });
    }
    if (req.url === '/v1beta/interactions') {
      const b = JSON.parse(raw);
      log.interactions.push(b);
      const fault = log.fail.shift();
      if (fault?.hang) return undefined; // 一直不回應
      if (fault?.cut) { res.writeHead(200, { 'content-type': 'text/event-stream' }); return res.end(`data: ${JSON.stringify({ event_type: 'step.delta', delta: { type: 'text', text: '只有一半' } })}\n\n`); }
      if (fault) return send(fault.code ?? fault, { error: { code: fault.code ?? fault, message: fault.message ?? `mock fault ${fault}` } });
      const props = b.response_format?.schema?.properties;
      const clip = b.input[0].processing?.start_offset;
      const cues = clip ? fx.cues.map((c) => { const [m, s] = c.t.split(':').map(Number); const t = m * 60 + s + parseInt(clip, 10); return { ...c, t: `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` }; }) : fx.cues;
      const asked = props?.lines ? [...b.input[0].text.matchAll(/^(\d+)\. (.+)$/gm)] : [];
      // 第一次故意漏掉第 2 句，確認會補譯
      const lines = asked.filter((m) => !(asked.length > 2 && m[1] === '2') && Number(m[1]) !== log.skip).map((m) => ({ n: Number(m[1]), text: `EN ${m[1]}` }));
      const out = props?.lines ? JSON.stringify({ lines }) : props?.cues ? JSON.stringify({ cues }) : props?.thesis ? JSON.stringify(fx.analysis) : fx.answer;
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ ...data, event_type: type })}\n\n`);
      ev('interaction.created', { interaction: { id: 'int_mock', status: 'in_progress' } });
      ev('step.start', { index: 0, step: { type: 'thought' } });
      ev('step.delta', { index: 0, delta: { type: 'thought_summary', content: { type: 'text', text: '不該出現在結果裡' } } });
      ev('step.stop', { index: 0 });
      await wait(delay);
      ev('step.start', { index: 1, step: { type: 'model_output' } });
      for (let i = 0; i < out.length; i += 24) { ev('step.delta', { index: 1, delta: { type: 'text', text: out.slice(i, i + 24) } }); if (delay) await wait(25); }
      ev('step.stop', { index: 1 });
      ev('interaction.completed', { interaction: { id: 'int_mock', status: 'completed', usage: { total_input_tokens: 1200, total_output_tokens: 300, total_tokens: 1500 } } });
      return res.end();
    }
    return send(404, { error: { code: 404, message: 'mock: not found' } });
  });
  return new Promise((resolve) => { server.listen(port, '127.0.0.1', () => resolve({ server, log, base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })); });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , fixture, port = '4799', delay = '900'] = process.argv;
  const m = await startMock({ fixture, port: Number(port), delay: Number(delay) });
  console.log(`mock gemini at ${m.base}`);
}
