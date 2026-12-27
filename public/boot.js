// 在畫面出現前套用主題，避免閃一下。
try { const t = localStorage.getItem('synaplex.theme'); if (t === 'light' || t === 'dark') document.documentElement.dataset.mode = t; } catch { /* 無法使用儲存空間時用預設主題 */ }
