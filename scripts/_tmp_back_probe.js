'use strict';
const { Worker } = require('worker_threads'), http = require('http'); require('./lib/net_guard');
const pw = require('playwright'), { devices } = pw, { renderHome } = require('./page_syntax_check.js');
(async () => {
  const html = await renderHome(), srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; if (p === '/'){ r.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); return r.end(html); } r.writeHead(p.startsWith('/api/') ? 200 : 404, { 'content-type': 'application/json' }); r.end('{}'); });
  await new Promise((k) => srv.listen(0, '127.0.0.1', k)); const base = 'http://127.0.0.1:' + srv.address().port, b = await pw[process.env.ENGINE || 'chromium'].launch();
  for (const busy of [0, 6]){
    const ws = Array.from({ length: busy }, () => new Worker('for(;;){}', { eval: true })), all = [];
    await Promise.all([0, 1, 2, 3].map(async () => {
      const c = await b.newContext(Object.assign({}, devices['iPhone 13'], { deviceScaleFactor: 1, defaultBrowserType: undefined })), p = await c.newPage(); await c.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
      await c.addInitScript(() => { try { localStorage.setItem('guideSeen', '1'); } catch (_){} }); await p.goto(base + '/', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(3000);
      for (let i = 0; i < 10; i++){ const gap = i % 2 ? 0 : 400;
        all.push(await p.evaluate(async (gap) => { const z = (n) => new Promise((k) => setTimeout(k, n)); openXqBoard(); await z(500); closeXqBoard(); await z(gap); openXqBoard(); await z(400); const st = history.state && history.state.ov, t = performance.now(); history.back(); let ms = -1; for (let k = 0; k < 200; k++){ await z(25); if (document.getElementById('xqBoard').hidden){ ms = Math.round(performance.now() - t); break; } } if (ms < 0){ closeXqBoard(); await z(300); } return { gap, st, ms }; }, gap).catch((e) => ({ gap, err: String(e).slice(0, 120) }))); }
      await c.close(); }));
    ws.forEach((w) => w.terminate());
    for (const g of [400, 0]){ const a = all.filter((x) => x.gap === g), m = a.map((x) => x.ms).filter((x) => x >= 0).sort((x, y) => x - y); console.log('PROBE 忙=' + busy + ' 關掉後隔 ' + g + ' 毫秒再開：' + a.length + ' 次，關不掉 ' + a.filter((x) => !(x.ms >= 0)).length + ' 次；毫秒 中間 ' + m[m.length >> 1] + '、最久 ' + m[m.length - 1] + '、超過 400 的 ' + m.filter((x) => x > 400).length + ' 次', JSON.stringify(a.filter((x) => !(x.ms >= 0)).slice(0, 4))); }
  }
  await b.close(); srv.close();
})().catch((e) => { console.log('PROBE 出錯', e); process.exit(1); });
