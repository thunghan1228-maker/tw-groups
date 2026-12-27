// 天燈階梯翻轉的圓圈箭頭＋「畫線」面板放最左邊（2026-12-27 使用者）。假資料、假代號，不打正式站
//   node scripts/stair_arrow_check.js（ONLY=board 只跑看盤版面那段）
require('./lib/net_guard');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const B = 'https://tw-groups.judystock.workers.dev';
let bad = 0, n = 0; const check = (t, ok, d) => { n++; if (!ok) bad++; console.log((ok ? 'PASS  ' : 'FAIL  ') + t + (ok ? '' : '\n        → ' + JSON.stringify(d).slice(0, 600))); };
// 上上下下的日線：一定有幾次翻紅、翻藍
const T0 = Date.parse('2026-12-24T05:30:00Z'), BARS = []; { let d = T0, c = 100; const days = []; while (days.length < 260){ const w = new Date(d).getUTCDay(); if (w && w < 6) days.unshift(d); d -= 864e5; }
  days.forEach((t, i) => { const o = c; c = +(100 + 22 * Math.sin(i / 17) + 3 * Math.sin(i / 3.1) + i * 0.05).toFixed(2); BARS.push({ ts: new Date(t).toISOString(), open: +o.toFixed(2), high: +(Math.max(o, c) + 0.8).toFixed(2), low: +(Math.min(o, c) - 0.8).toFixed(2), close: c, volume: 1000 + (i * 37) % 900 }); }); }
// 照說明另外算一次：收盤站上前 13 根最高翻紅、跌破前 13 根最低翻藍
const want = () => { const hi = (a, b) => Math.max(...BARS.slice(Math.max(0, a), b).map((x) => x.high)), lo = (a, b) => Math.min(...BARS.slice(Math.max(0, a), b).map((x) => x.low)); let dir = 0; const out = []; for (let i = 20; i < BARS.length; i++){ const c = BARS[i].close; if (dir <= 0 && c > hi(i - 13, i)){ dir = 1; out.push(i + '↑' + lo(i - 3, i + 1)); } else if (dir >= 0 && c < lo(i - 13, i)){ dir = -1; out.push(i + '↓' + hi(i - 4, i + 1)); } } return out; };
(async () => {
  const html = await renderHome(), br = await chromium.launch(), W = want();
  const open = async (opt, q, init) => {
    const cx = await br.newContext(Object.assign({ serviceWorkers: 'block' }, opt)), errs = [];
    await cx.route('**/*', async (r) => { const u = new URL(r.request().url()); if (u.origin !== B) return r.abort(); if (r.request().isNavigationRequest()) return r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
      const js = (x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) }); if (/\/api\/bars1d\//.test(u.pathname)) return js({ status: 'ok', bars: BARS }); return u.pathname.startsWith('/api/') ? js({ status: 'ok', items: [], bars: [], groups: [], rows: [] }) : r.fulfill({ status: 404, body: '' }); });
    if (init) await cx.addInitScript(init);
    const p = await cx.newPage(); p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await p.goto(B + '/?embed=chart&code=9901&name=' + encodeURIComponent('測試') + '&tf=daily' + q, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => { try { return currentChart.geom && currentChart.bars.length > 200; } catch (_){ return false; } }, null, { timeout: 20000 }); await p.waitForTimeout(600);
    return { cx, p, errs };
  };
  // 記下畫了哪些圈（位置、半徑、方向），重畫一次收集
  const arrows = (p) => p.evaluate(() => { const o = kitStairArrow, L = []; window.kitStairArrow = function(ctx, x, y, r, up){ L.push([Math.round(x), Math.round(y), +r.toFixed(1), up]); return o.apply(this, arguments); }; try { drawChart(); } finally { window.kitStairArrow = o; } const k = chartKitData(), kp = kitEff(), A = []; for (let i = 0; i < k.n; i++) if (k.tdA.step[i] === 2) A.push(i + (k.tdA.dir[i] > 0 ? '↑' : '↓') + k.tdA.line[i]); return { L, A, td: kp.td, tdar: kp.tdar, ver: kitVerKey() }; });
  const PC = { viewport: { width: 1300, height: 800 } }, ALL = process.env.ONLY !== 'board';
  if (ALL) for (const v of ['boll', 'wen', 'rsi', 'all', 'v1']){
    const { cx, p, errs } = await open(PC, '&compact=1&kver=' + v), s = await arrows(p);
    check(v + '：階梯線和箭頭內定都打開；翻紅、翻藍的那幾根跟另外算的一樣', s.ver === v && s.td && s.tdar && JSON.stringify(s.A) === JSON.stringify(W) && s.L.length >= 3, { s, W });
    const g = await p.evaluate(() => { const k = chartKitData(), G = currentChart.geom; return { top: G.padTop, h: G.plotH, w: kitLs().td.w }; });
    check(v + '：翻多紅圈在線下面、翻空藍圈在線上面，整顆都在圖裡面；階梯線是細的', s.L.some((x) => x[3]) && s.L.some((x) => !x[3]) && s.L.every((x) => x[1] - x[2] >= g.top - 1 && x[1] + x[2] <= g.top + g.h + 1) && g.w === 3.2, { L: s.L, g });
    // 設定裡關掉、再打開
    const off = await p.evaluate(() => { renderSettingsPanel(); const q = document.querySelector('[data-kind="kit-tdar"],[data-kind="rsia-tdar"]'); if (!q) return null; q.checked = false; q.dispatchEvent(new Event('change', { bubbles: true })); return [kitEff().tdar, kitEff().td]; }), s2 = await arrows(p);
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => { try { return currentChart.geom && currentChart.bars.length > 200; } catch (_){ return false; } }); await p.waitForTimeout(400); const s3 = await arrows(p);
    check(v + '：設定裡有「階梯翻轉箭頭」可以關，關掉只少箭頭、階梯線還在；重開還記得', off && off[0] === false && off[1] === true && !s2.L.length && !s3.tdar && s3.td && !s3.L.length, { off, a: s2.L.length, b: s3 });
    check(v + '：沒有程式錯誤', !errs.length, errs); await cx.close();
  }
  if (ALL){ const { cx, p } = await open(PC, '&compact=1&kver=wen'), h = await p.evaluate(() => { const k = chartKitData(), i = k.tdA.step.lastIndexOf(2); return kitHoverNotes(i).map((x) => x.t).filter((t) => /圓圈|翻紅：|翻藍：/.test(t)); }); check('蔡老師版：滑鼠移到翻轉那一根，說明只寫一次', h.length === 1 && /^圓圈 [↑↓]＝階梯翻/.test(h[0]), h); await cx.close(); }
  if (ALL) for (const [nm, d] of [['iPhone', devices['iPhone 13']], ['iPad', devices['iPad Pro 11']]]) for (const v of ['boll', 'wen', 'v1']){
    const { cx, p, errs } = await open(d, '&compact=1&mobile=1&kver=' + v), s = await arrows(p); check(nm + ' ' + v + '：照舊（不畫新的箭頭；階梯線只有蔡老師版有、粗細不變）', !s.tdar && !s.L.length && s.td === (v === 'wen') && !errs.length && await p.evaluate(() => kitLs().td.w === KIT_TD_W), { s, errs }); await cx.close(); }
  // 「畫線」面板：單獨開的圖、選股頁的圖 → 貼在最左邊、說明先收著
  if (ALL){ const { cx, p, errs } = await open(PC, '&slots=1'); await p.click('#cmDrawBtn'); const s = await p.evaluate(() => { const e = document.querySelector('.cd-panel'), r = e.getBoundingClientRect(); return { l: r.left, w: r.width, b: r.bottom <= innerHeight, help: !!e.querySelector('p'), n: e.querySelectorAll('.cd-t').length }; });
    check('單獨開的圖：畫線面板貼在最左邊，12 種都在，說明先收起來', s.l <= 6 && s.b && !s.help && s.n === 12, s); await p.click('.cd-panel [data-cd-help]'); check('按「怎麼畫」才展開說明', await p.evaluate(() => !!document.querySelector('.cd-panel p')) && !errs.length, errs); await cx.close(); }
  // 看盤版面：面板放在外面那一頁最左邊那一欄，不蓋任何一格 K 線圖
  { const cx = await br.newContext({ viewport: { width: 1700, height: 900 }, serviceWorkers: 'block' }), errs = []; await cx.route('**/*', async (r) => { const u = new URL(r.request().url()); if (u.origin !== B) return r.abort(); if (r.request().isNavigationRequest()) return r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' }); const js = (x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) }); if (/\/api\/bars1d\//.test(u.pathname)) return js({ status: 'ok', bars: BARS }); return r.fulfill({ status: 503, contentType: 'application/json', body: '{}' }); });
    const p = await cx.newPage(); p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); await p.goto(B + '/', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(800);
    await p.evaluate(() => { openXqBoard(); xqb.link21 = false; xqb.panes.forEach((q, i) => { q.code = '990' + (i + 1); q.name = '測試' + (i + 1); q.tf = 'daily'; q.tline = false; }); ['3x2', '2x2'].forEach((x) => document.querySelector('#xqBoard [data-xqb-layout="' + x + '"]').click()); });
    await p.waitForFunction(() => { const f = [...document.querySelectorAll('#xqbGrid iframe')].slice(0, 2); return f.length === 2 && f.every((x) => { try { return x.contentWindow.eval('!!currentChart.geom'); } catch (_){ return false; } }); }, null, { timeout: 25000 }); await p.waitForTimeout(500);
    const st = () => p.evaluate(() => { const g = document.getElementById('xqbGrid').getBoundingClientRect(); return { on: [...document.querySelectorAll('.cd-panel-in')].filter((e) => !e.hidden).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), r.right <= g.left, e.querySelector('.cd-hd b').textContent]; }), items: [...document.querySelectorAll('#xqbGrid iframe')].slice(0, 2).map((f) => f.contentWindow.cdw.items.length) }; });
    await p.click('[data-xqb-draw="1"]'); const a = await st(); await p.click('[data-xqb-draw="0"]'); const b = await st();
    check('看盤版面：面板在最左邊那一欄、不蓋 K 線圖，標題寫哪一檔；換一格開，前一格的自動收起來', a.on.length === 1 && a.on[0][0] <= 8 && a.on[0][1] && /測試2/.test(a.on[0][2]) && b.on.length === 1 && /測試1/.test(b.on[0][2]), { a, b });
    await p.click('.cd-panel-in:not([hidden]) [data-cd-tool="hline"]'); const bx = await (await p.$('#xqbGrid iframe')).boundingBox(); await p.mouse.click(bx.x + 250, bx.y + bx.height * 0.4); await p.waitForTimeout(250); const c = await st();
    check('選了工具面板不會自己收掉，線畫在那一格', c.on.length === 1 && c.items.join() === '1,0', c);
    await p.click('.cd-panel-in:not([hidden]) [data-cd-c]'); await p.keyboard.press('Delete'); await p.waitForTimeout(200); const e1 = await st(); await p.keyboard.press('Escape'); await p.waitForTimeout(150); const e2 = await st();
    check('按完面板，Delete 刪得到線、Esc 收得起面板，看盤版面還開著', e1.items.join() === '0,0' && !e2.on.length && await p.evaluate(() => !document.getElementById('xqBoard').hidden), { e1, e2 });
    check('看盤版面沒有程式錯誤', !errs.length, errs); await cx.close(); }
  await br.close(); console.log((bad ? '❌ ' + bad + ' 項沒過' : '全部通過') + '（' + (n - bad) + '／' + n + '）'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
