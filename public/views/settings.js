import { button, fill, h, icon, iconButton } from '../lib/dom.js';
import * as api from '../lib/api.js';

export async function settings(root, app) {
  app.setTitle('設定');
  await app.refresh();
  const keyBox = h('div'); const after = h('div', { 'aria-live': 'polite' });

  let turn = 0;
  function showForm(replacing) {
    turn += 1;
    const input = h('input', { id: 'key', name: 'gemini-key', type: 'password', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', 'aria-describedby': 'key-help', 'aria-required': 'true' });
    const help = h('p', { id: 'key-help', cls: 'help' }, '貼上後會先向 Google 確認可用，再存起來。');
    const eye = iconButton('eye', '顯示輸入的內容', { 'aria-pressed': 'false', onclick() {
      const show = input.type === 'password'; input.type = show ? 'text' : 'password'; eye.setAttribute('aria-pressed', String(show));
    } });
    const save = h('button', { type: 'submit', cls: 'btn btn-primary' }, h('span', null, '驗證並儲存'));
    const setError = (text) => { input.setAttribute('aria-invalid', text ? 'true' : 'false'); help.classList.toggle('is-error', Boolean(text)); help.textContent = text || '貼上後會先向 Google 確認可用，再存起來。'; };
    input.addEventListener('input', () => setError(''));
    const form = h('form', { cls: 'key-form', novalidate: true, async onsubmit(e) {
      e.preventDefault();
      const key = input.value.trim();
      if (!key) { setError('請先貼上 API key。'); input.focus(); return; }
      save.disabled = true; save.firstChild.textContent = '驗證中';
      try {
        app.state.key = await api.post('/api/key', { key });
        input.value = '';
        await showSaved();
      } catch (err) { setError(err.message); save.disabled = false; save.firstChild.textContent = '驗證並儲存'; input.focus(); }
    } },
    h('label', { for: 'key' }, 'Gemini API key'),
    h('div', { cls: 'field' }, input, eye), help,
    h('div', { cls: 'row' }, save, replacing && button('保留原本的', { onclick: () => showSaved() })));
    fill(keyBox, form);
    if (replacing) input.focus();
  }

  async function showSaved() {
    const mine = ++turn;
    const { key } = app.state;
    fill(keyBox, h('div', { cls: 'key-saved' }, h('p', null, icon('check'), h('span', null, '已設定，末四碼 '), h('b', { cls: 'num' }, key.last4)),
      h('div', { cls: 'row' }, button('更換', { onclick: () => showForm(true) }),
        button('移除', { onclick: async () => { app.state.key = await api.del('/api/key'); fill(after); showForm(); } }))));
    const waiting = (await api.get('/api/videos')).filter((v) => v.status === 'needs_key');
    if (mine !== turn) return;
    fill(after, waiting.length > 0 && h('div', { cls: 'notice desk' }, h('p', null, `有 ${waiting.length} 支影片在等 API key，現在可以開始分析。`),
      button('開始分析', { onclick: async () => { for (const v of waiting) await api.post(`/api/videos/${v.id}/analyze`, { resume: true }); app.navigate('/'); } })));
  }

  const where = app.state.key.store === 'keychain' ? '這台 Mac 的鑰匙圈' : '知萃的資料夾，只有你的使用者帳號能讀取';
  const modelNote = h('p', { cls: 'help', 'aria-live': 'polite' });
  const models = h('fieldset', { cls: 'models' }, h('legend', { cls: 'visually-hidden' }, '分析用的模型'), app.state.models.map((m) => h('label', null,
    h('input', { type: 'radio', name: 'model', value: m.id, checked: m.id === app.state.model, async onchange() {
      try { app.state.model = (await api.post('/api/model', { model: m.id })).model; modelNote.textContent = '已儲存，下一次分析與提問就會使用。'; } catch (err) { modelNote.textContent = err.message; }
    } }), h('span', null, h('b', null, m.name), h('small', null, m.note)))));

  const copyable = (text, label) => { const b = button('複製', { 'aria-label': `複製${label}`, async onclick() { try { await navigator.clipboard.writeText(text); b.lastChild.textContent = '已複製'; } catch { b.lastChild.textContent = '請手動選取'; } setTimeout(() => { b.lastChild.textContent = '複製'; }, 2000); } }); return h('div', { cls: 'code desk' }, h('code', null, text), b); };
  const { node, script } = app.state.mcp;
  const command = `claude mcp add --scope user synaplex -- "${node}" "${script}"`;
  const codex = `codex mcp add synaplex -- "${node}" "${script}"`;
  const gemini = `~/.gemini/bin/agy mcp add synaplex "${node}" "${script}"`;
  const desktop = JSON.stringify({ mcpServers: { synaplex: { command: node, args: [script] } } }, null, 2);

  fill(root, h('div', { cls: 'page page-narrow' }, h('div', { cls: 'page-head' }, h('h1', null, '設定')),
    h('section', { cls: 'setting' }, h('h2', null, 'API key'),
      h('div', null, h('p', null, `key 只會存在${where}，用來直接連線到 Google。儲存後，網頁只看得到末四碼。`),
        h('p', null, h('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noreferrer' }, '到 Google AI Studio 取得 API key')), keyBox, after)),
    h('section', { cls: 'setting' }, h('h2', null, '模型'), h('div', null, models, modelNote)),
    h('section', { cls: 'setting' }, h('h2', null, '讓 AI 助理查詢影片庫'), h('div', null,
      h('p', null, '連接後，可以直接問「我看過的影片裡，誰講過某個主題」。AI 助理只能讀取，不能修改或刪除，知萃沒有執行時也能用。'),
      h('p', { cls: 'help' }, '在終端機貼上你要用的那一行，再重新開啟該工具。'),
      h('h3', null, 'Claude Code'), copyable(command, 'Claude Code 指令'), h('h3', null, 'Codex'), copyable(codex, 'Codex 指令'), h('h3', null, 'Gemini（Antigravity CLI）'), copyable(gemini, 'Gemini 指令'),
      h('h3', null, 'Claude 桌面版'), h('p', { cls: 'help' }, '開啟 Claude 的設定，到「開發者」編輯設定檔，貼上這段內容。檔案裡已有其他設定時，只加入 synaplex 那一段。'), copyable(desktop, '桌面版設定'),
      h('p', { cls: 'help' }, 'AI 助理讀到的逐字稿和筆記，會送到提供它的公司（Anthropic、OpenAI 或 Google）。如果移動知萃的資料夾，要回到這裡重新複製。'))),
    h('section', { cls: 'setting' }, h('h2', null, '哪些資料會送到 Google'),
      h('dl', { cls: 'facts' },
        h('dt', null, '分析影片時'), h('dd', null, '電腦裡的影片會送出聲音和一份壓縮過的影片，Google 會在 48 小時後自動刪除這份檔案。YouTube 影片只送出網址，由 Google 自己讀取。'),
        h('dt', null, '提問時'), h('dd', null, '你的問題、逐字稿、摘要和最近的對話。勾選時才會附上當下畫面或整支影片。'),
        h('dt', null, '影片標題'), h('dd', null, '翻譯和提問時會附上。標題預設取自檔名，如果含有姓名或客戶名稱，請先在影片頁改掉。'),
        h('dt', null, '免費方案的差別'), h('dd', null, '使用免費方案的 key 時，Google 可以用你送出的內容來改進產品；付費方案不會。機密或含個資的影片，建議改用付費方案的 key。', ' ', h('a', { href: 'https://ai.google.dev/gemini-api/terms', target: '_blank', rel: 'noreferrer' }, '查看 Google 的條款')),
        h('dt', null, '不會送出'), h('dd', null, '筆記和標籤。')))));
  if (app.state.key.configured) await showSaved(); else showForm();
}
