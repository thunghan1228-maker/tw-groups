// 族群指數（細產業、產業、XQ 細產業、網站族群）K 線圖的籌碼副圖 本機檢查（2027-01-01）。
// 使用者：「細產業族群下面這些，主力、外資都不見了，主力、外資、投信、主力進出、連買連賣都要補回來，各個族群的都補」
//   → 後端每一根指數日K 帶成分股加總（/api/ic-index-bars），個股那些副圖照用，選單最上面多「主力進出、外資買賣超、投信買賣超（億元）」。
// 不連線上：本機小伺服器開「只有 K 線圖」那一頁（?embed=chart），全部回假資料。
// 跑法：node build/assemble.js && node scripts/icx_chip_check.js      （要有 Playwright＋Chromium；SHOTS=/某個/資料夾 存圖）
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
require('./lib/net_guard'); const { seed8, lsp } = require('./lib/slots8');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const SHOTS = process.env.SHOTS || '', results = [];
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900))); }
const r2 = (x) => Math.round(x * 100) / 100, N = 200, LAST = N - 1;
const DAYS = (() => { const d = new Date(Date.UTC(2026, 11, 4)), a = []; while (a.length < N){ if (d.getUTCDay() % 6) a.unshift(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1); } return a; })();
// 族群：量（張）40 萬上下、成交值（億）90 上下；法人從第 40 根、分點主力從第 150 根、收集派發從第 120 根開始有；最後一天都還沒公布，只有融資那幾項前一天
const wave = (i, a, b) => Math.round(Math.sin(i / a) * b) || 3;
const ROWS = DAYS.map((d, i) => { const c = 1000 + 90 * Math.sin(i / 17) + i, o = c - 6 * Math.cos(i / 3), on = (from, v) => (i >= from && i < LAST ? v : null);
  return { ts: d + 'T00:00:00+08:00', open: r2(o), high: r2(Math.max(o, c) + 9), low: r2(Math.min(o, c) - 9), close: r2(c), volume: 400000 + (i % 7) * 9000, value: 90 + (i % 5) * 4, members: 30,
    foreignNet: on(40, wave(i, 5, 8000)), trustNet: on(40, wave(i, 4, 1500)), dealerNet: on(40, wave(i, 3, 700)), instNet: on(40, wave(i, 5, 8000) + wave(i, 4, 1500)), foreignAmt: on(40, r2(Math.sin(i / 5) * 21.4)), trustAmt: on(40, r2(Math.cos(i / 4) * 5.2)),
    brokerNet: on(150, i === 170 ? null : wave(i, 6, 30000)), brokerAmt: on(150, i === 170 ? null : r2(Math.sin(i / 6) * 44.8)), brokerCnt: on(120, wave(i, 4, 900)), marginBal: on(40, 230000 + wave(i, 8, 9000)), shortBal: on(40, 5000 + wave(i, 8, 300)), sblBal: on(40, 42000 + wave(i, 9, 900)) }; });
const BARE = ROWS.map((b) => { const c = {}; ['ts', 'open', 'high', 'low', 'close', 'volume', 'value', 'members'].forEach((k) => { c[k] = b[k]; }); return c; });   // 後端還沒換版：只有 K 棒
const STOCK = ROWS.map((b) => ({ ts: b.ts, open: b.open / 10, high: b.high / 10, low: b.low / 10, close: b.close / 10, volume: 5000, foreignNet: 20, trustNet: 9, marginBal: 300 })), TINY = ROWS.map((b) => Object.assign({}, b, { foreignAmt: b.foreignAmt === null ? null : b.foreignAmt / 100, trustAmt: null }));
const CODE = 'ICX_xq:I900099', log = []; let html = '', base = '';
const server = () => new Promise((ok) => { const s = http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), J = (x) => { r.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); r.end(JSON.stringify(x)); }; log.push(u.pathname + u.search);
  if (u.pathname === '/'){ r.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); return r.end(html); }
  if (u.pathname === '/api/ic-index-bars'){ const k = u.searchParams.get('key'); return J({ status: 'ok', key: k, bars: k === 'xq:I900098' ? BARE : k === 'xq:I900097' ? TINY : ROWS, members: [] }); }
  if (u.pathname.startsWith('/api/bars1d/')) return J({ status: 'ok', bars: STOCK });
  if (u.pathname === '/api/broker-main') return J({ status: 'ok', code: u.searchParams.get('code'), days: DAYS.slice(150, LAST), d1: DAYS.slice(150, LAST).map(() => 11) });
  if (u.pathname.startsWith('/api/')) return J({}); r.writeHead(404); r.end(''); }); s.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + s.address().port; ok(s); }); });
async function open(br, ctx, code, q, store){
  const c = await br.newContext({ ...ctx, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }); await c.addInitScript(lsp); if (store) await c.addInitScript((kv) => { try { if (!sessionStorage.getItem('sd')){ sessionStorage.setItem('sd', '1'); Object.entries(kv).forEach(([k, v]) => localStorage.setItem(k, v)); } } catch (_){} }, seed8(store));
  const page = await c.newPage(), errors = []; page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400))); page.on('console', (m) => { if (m.type() === 'error' && /^subp/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort())); await page.clock.setFixedTime(new Date('2026-12-04T17:00:00+08:00'));
  await page.goto(base + '/?embed=chart&code=' + encodeURIComponent(code) + '&name=' + encodeURIComponent('測試指標') + q, { waitUntil: 'domcontentloaded' }); await page.addStyleTag({ content: '#remindModal,.toast{display:none !important}' });
  await page.waitForFunction(() => { try { return currentChart.isRealBars && currentChart.bars.length > 100; } catch (_){ return false; } }, null, { timeout: 20000 }); await page.waitForTimeout(600); await page.evaluate(() => { redrawAll(); redrawAll(); }); await page.waitForTimeout(200);
  return { c, page, errors, shot: async (n) => { if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); } } };
}
const slots = (p) => p.evaluate(() => [...document.querySelectorAll('#chartModalInner > .slot-on:not([hidden])')].map((e) => ({ k: e.querySelector(':scope > .subp-chip').dataset.subp, name: e.querySelector('.subp-name').textContent, val: (e.querySelector('.subp-val') || {}).textContent || '' })));
const ink = (p, kind) => p.evaluate((k) => { const el = [...document.querySelectorAll('.subp-gen:not([hidden])')].find((e) => e.dataset.subp === k); if (!el) return null; const P = CanvasRenderingContext2D.prototype, f = P.fillText, cv = el.querySelector('canvas'), out = []; P.fillText = function (t){ if (this.canvas === cv) out.push(String(t)); return f.apply(this, arguments); }; try { subpDrawGen(el, k); } finally { P.fillText = f; } return out.join('｜'); }, kind);
const same = (a, b, e) => Array.isArray(a) && a.length === b.length && a.every((x, i) => (x == null ? b[i] == null : b[i] != null && Math.abs(x - b[i]) < (e || 1e-6)));
const col = (f) => ROWS.map((b) => b[f]), run = (v) => { let s = 0; return v.map((x) => { if (x === null){ s = 0; return null; } s = x > 0 ? (s > 0 ? s + 1 : 1) : x < 0 ? (s < 0 ? s - 1 : -1) : 0; return s; }); };
const week = (d) => { const x = new Date(d.slice(0, 10) + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x.toISOString().slice(0, 10); };
const PC = { viewport: { width: 1500, height: 940 }, deviceScaleFactor: 1 }, USER = 'stM,mg,stF,stT';

(async () => {
  html = await renderHome(); const s = await server(), br = await chromium.launch();
  const A = async () => {   // 使用者那張圖：四格都空的
    const { c, page, errors, shot } = await open(br, PC, CODE, '&tf=daily&kver=ref&compact=1', { chartSubpRef: USER }); await shot('pc_user');
    const S = await slots(page); check('使用者那四格（連買天數主力、外資、投信、融資）都有字、有數字', S.map((x) => x.k).join() === USER && S.every((x) => /連買|連賣|餘額/.test(x.val)), S);
    check('沒有一格寫「沒有資料」', (await Promise.all(USER.split(',').map((k) => ink(page, k)))).every((t) => t && !/沒有這項|沒有大單|讀不到/.test(t)));
    const G = (k) => page.evaluate((k) => { const d = subpData(k, currentChart.bars); return { v: d.v, line: d.line, run: d.run, first: d.first }; }, k), g = {}; for (const k of ['bm', 'fi', 'tr', 'de', 'rt', 'mg', 'sh', 'stM', 'stF', 'stT', 'stR', 'ad', 'ixp', 'ixf', 'ixt', 'runm', 'sigc', 'cc3', 'lend']) g[k] = await G(k);
    check('張數：主力、外資、投信、自營商、散戶跟後端的加總一樣', same(g.bm.v, col('brokerNet')) && same(g.fi.v, col('foreignNet')) && same(g.tr.v, col('trustNet')) && same(g.de.v, col('dealerNet')) && same(g.rt.v, col('instNet').map((x) => (x === null ? null : -x))));
    check('融資、融券：餘額和每天增減', same(g.mg.line, col('marginBal')) && same(g.sh.line, col('shortBal')) && g.mg.v[100] === ROWS[100].marginBal - ROWS[99].marginBal);
    check('連買天數：主力、外資、投信、散戶', same(g.stM.v, run(col('brokerNet'))) && same(g.stF.v, run(col('foreignNet'))) && same(g.stT.v, run(col('trustNet'))) && same(g.stR.v, run(col('instNet').map((x) => (x === null ? null : -x)))), [g.stM.v.slice(-4), run(col('brokerNet')).slice(-4)]);
    check('收集派發用真的家數（不是量價估的）', same(g.ad.v, col('brokerCnt')), g.ad.v && g.ad.v.slice(-3)); check('億元：主力進出、外資、投信', same(g.ixp.v, col('brokerAmt')) && same(g.ixf.v, col('foreignAmt')) && same(g.ixt.v, col('trustAmt')));
    check('主力進出的累計線：一路加起來', Math.abs(g.ixp.line[LAST - 1] - col('brokerAmt').reduce((a, x) => a + (x || 0), 0)) < 0.01, g.ixp.line && g.ixp.line[LAST - 1]);
    const conc = (() => { let a = 0, v = 0; for (let i = LAST - 10; i < LAST; i++){ a += ROWS[i].brokerNet || 0; v += ROWS[i].volume; } return a / v * 100; })(); const cc = await page.evaluate((i) => subpData('cc3', currentChart.bars).c[0][i], LAST - 1); check('主力集中度 10 日：除的是成交張數，不是圖上的成交值（億）', Math.abs(cc - conc) < 1e-6, [cc, conc]);
    const sig = (i) => { let up = 0, dn = 0; [[col('brokerNet'), 1], [col('foreignNet'), 1], [col('trustNet'), 1], [col('marginBal').map((x, j, a) => (j && x !== null && a[j - 1] !== null ? x - a[j - 1] : null)), 1]].forEach(([v]) => { const x = v[i], r = run(v)[i]; if (x === null) return; if (x > 0) up++; if (x < 0) dn++; if (r >= 3) up++; if (r <= -3) dn++; if (x / ROWS[i].volume >= 0.05) up++; if (x / ROWS[i].volume <= -0.05) dn++; }); return [up, dn]; };
    const sg = await page.evaluate((i) => { const d = subpData('sigc', currentChart.bars); return [d.v[i], d.dn[i]]; }, LAST - 1); check('主力籌碼訊號：占成交量 5% 那一條也是跟張數比', JSON.stringify(sg) === JSON.stringify(sig(LAST - 1)), [sg, sig(LAST - 1)]);
    check('籌碼連買標記、借券：也有', g.runm.first >= 0 && g.lend.first >= 0); check('主圖下面的成交金額還是億元', await page.evaluate(() => currentChart.bars[10].volume) === ROWS[10].value);
    check('不去問個股才有的資料', !log.some((x) => /broker-main|bars1d|otc-insti|futures-chips|force-backfill/.test(x)), log.filter((x) => /broker-main|bars1d|otc|chips|force/.test(x)));
    // 選單
    await page.locator('#chartModalInner > .slot-on:not([hidden]) > .subp-chip .subp-name').first().click(); await page.waitForTimeout(200); await shot('pc_menu'); const M = await page.evaluate(() => [...document.querySelectorAll('#subpPop button[data-k]')].map((b) => [b.dataset.k, b.textContent, b.title, b.className]));
    check('選單「籌碼」最上面三個：主力進出、外資買賣超、投信買賣超（億元）', M.slice(0, 3).map((x) => x[1]).join() === '主力進出（億元）,外資買賣超（億元）,投信買賣超（億元）', M.slice(0, 5)); check('選單裡還有張數的那幾種，沒有「千張大戶」這種族群沒有的', ['bm', 'fi', 'tr', 'mg', 'sh', 'stM', 'stF', 'stT', 'stR', 'ad', 'cc3', 'sigc', 'runm'].every((k) => M.some((x) => x[0] === k && !/ n[ad]/.test(x[3]))) && !M.some((x) => ['lot', 'ixo', 'ixr', 'ixb', 'ixm'].includes(x[0])), M.map((x) => x[0]).join());
    check('說明寫清楚是成分股加起來的', /成分股/.test((M.find((x) => x[0] === 'ixp') || [])[2] || '') && /成分股/.test((M.find((x) => x[0] === 'fi') || [])[2] || ''), M.find((x) => x[0] === 'fi'));
    await page.locator('#subpPop button[data-k="ixp"]').click(); await page.waitForTimeout(400); const S2 = await slots(page); check('換成主力進出：寫買超／賣超幾億、累計', S2[0].k === 'ixp' && /(買超|賣超) [\d.]+ 億.*累計 [+-][\d.]+ 億/.test(S2[0].val), S2[0]); await shot('pc_ixp');
    check('另外記一串，不動到個股那一串', await page.evaluate(() => [LSP('chartSubpRefG'), LSP('chartSubpRef')].join('|')) === 'ixp,mg,stF,stT|' + USER, await page.evaluate(() => [LSP('chartSubpRefG'), LSP('chartSubpRef')]));
    // 週線、月線
    for (const [tf, key] of [['week', (d) => week(d)], ['month', (d) => d.slice(0, 7)]]){ await page.evaluate((t) => switchTimeframe(t), tf); await page.waitForTimeout(500); const R = await page.evaluate(() => { const b = currentChart.bars, f = (k) => subpData(k, b); return { day: b.map((x) => dailyBarDay(x)), fi: f('fi').v, bm: f('bm').v, ixp: f('ixp').v, mg: f('mg').line, cc: f('cc3').c[0], stM: f('stM').v }; }), sum = (f, d) => { const a = ROWS.filter((b) => key(b.ts) === key(d) && b[f] !== null); return a.length ? a.reduce((t, b) => t + b[f], 0) : null; }, n = R.day.length, j = n - 2, dj = R.day[j];
      check((tf === 'week' ? '週線' : '月線') + '：外資、主力、主力進出＝整段加起來，融資＝最後一天，集中度有數字', Math.abs(R.fi[j] - sum('foreignNet', dj)) < 1e-6 && Math.abs(R.bm[j] - sum('brokerNet', dj)) < 1e-6 && Math.abs(R.ixp[j] - sum('brokerAmt', dj)) < 1e-6 && R.mg[j] === ROWS.filter((b) => key(b.ts) === key(dj)).pop().marginBal && Number.isFinite(R.cc[j]) && Number.isFinite(R.stM[j]), [dj, R.fi[j], sum('foreignNet', dj), R.bm[j], sum('brokerNet', dj), R.ixp[j], sum('brokerAmt', dj), R.mg[j], R.cc[j]]); if (tf === 'week') await shot('pc_week'); }
    check('沒有程式錯誤（電腦）', !errors.length, errors); await c.close();
  };
  const B = async () => {   // 個股、別的族群、舊後端
    { const { c, page, errors } = await open(br, PC, '9401', '&tf=daily&kver=ref&compact=1', { chartSubpRef: 'bm,fi', chartSubpRefG: 'ixp,ixf' }); const S = await slots(page); check('個股的圖：照個股自己那一串，選單沒有億元那幾種', S.map((x) => x.k).join() === 'bm,fi' && await page.evaluate(() => !subpFits('ixp') && subpName('fi') === '外資買賣超'), S); check('沒有程式錯誤（個股）', !errors.length, errors); await c.close(); }
    { const { c, page, errors, shot } = await open(br, PC, 'ICX_xq:I900098', '&tf=daily&kver=ref&compact=1', { chartSubpRef: 'stM,mg,fi,lot', chartSubpRefG: 'stM,mg,fi,lot' }); const T = []; for (const k of ['stM', 'mg', 'fi', 'lot']) T.push(await ink(page, k)); await shot('pc_old'); check('後端沒給的時候：K 棒照開，格子寫還沒讀到，不當成 0', /還沒有讀到/.test(T[0] + T[1] + T[2]) && !/^0$/.test(T[0]) && /族群指數沒有這項資料/.test(T[3]), T); check('沒有程式錯誤（舊後端）', !errors.length, errors); await c.close(); }
    { const { c, page, errors } = await open(br, PC, 'ICX_xq:I900097', '&tf=daily&kver=ref&compact=1', { chartSubpRefG: 'ixf,ixt' }); const S = await slots(page), t = await ink(page, 'ixf'); check('很小的族群：億元寫到小數兩位，刻度不會都是 0.0', /0\.\d\d 億/.test(S[0].val) && /0\.\d\d/.test(t), [S[0], t]); check('沒有程式錯誤（小族群）', !errors.length, errors); await c.close(); }
    { const { c, page, errors } = await open(br, PC, CODE, '&tf=daily&kver=wen&compact=1'); const t = await page.evaluate(() => { const e = document.getElementById('kitChipPanelSum') || document.getElementById('kitChipSum') || document.getElementById('kitChipBlock'); return [chartCostSeries(currentChart.bars), e ? e.textContent : '']; }); check('第四版：不多畫「主力成本線」（指數點數沒有成本）', t[0] === null, t); check('沒有程式錯誤（第四版）', !errors.length, errors); await c.close(); }
  };
  const E = async () => {   // 2027-01-02：沒選過的一打開就是 8 格（五個版本）
    const { c, page, errors, shot } = await open(br, PC, CODE, '&tf=daily&kver=ref&compact=1'), R = {};
    for (const v of ['ref', 'boll', 'wen', 'v1', 'rsi']){ if (v !== 'ref'){ await page.goto(base + '/?embed=chart&code=' + encodeURIComponent(CODE) + '&name=x&tf=daily&compact=1&kver=' + v, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => { try { return currentChart.isRealBars && currentChart.bars.length > 100; } catch (_){ return false; } }, null, { timeout: 20000 }); await page.waitForTimeout(600); await page.evaluate(() => { redrawAll(); redrawAll(); }); await page.waitForTimeout(200); }
      const S = await slots(page), T = []; for (const x of S) T.push(await ink(page, x.k)); R[v] = { k: S.map((x) => x.k).join(), val: S.map((x, i) => (T[i] === null ? '（原本的副圖）' : x.val)), T, g: await page.evaluate(() => { const B = (e) => e.getBoundingClientRect(), e = [...document.querySelectorAll('#chartModalInner > .slot-on:not([hidden])')], h = e.map((x) => Math.round(B(x).height * 10) / 10); return { main: Math.round(B(document.querySelector('#chartModalInner > .price-wrap')).height), h, in: Math.round(Math.max(...e.map((x) => B(x).bottom))) <= innerHeight }; }) }; }
    await shot('pc_8'); check('沒選過的一打開就是 8 格：樓梯版前四格照舊，後面接外資、投信和兩種連買天數', R.ref.k === 'td4,bm,fox3,stM,fi,tr,stF,stT', R.ref.k);
    check('五個版本都是 8 格，有主力、外資、投信，每一格都有數字，沒有一格寫「沒有」；一樣高、主圖還是最高、不超出畫面', Object.values(R).every((x) => x.k.split(',').length === 8 && ['bm', 'fi', 'tr'].every((k) => x.k.split(',').includes(k)) && x.val.every(Boolean) && !x.T.some((t) => /沒有這項|沒有大單|沒有讀到|讀不到/.test(t || '')) && Math.max(...x.g.h) - Math.min(...x.g.h) <= 1.5 && x.g.main >= Math.max(...x.g.h) * 3 && x.g.in), R);
    check('沒有程式錯誤（一打開 8 格）', !errors.length, errors); await c.close();
  };
  const D = async () => {   // 手機、iPad
    for (const [n, dv, vp] of [['手機', 'iPhone 13', { width: 390, height: 560 }], ['iPad', 'iPad Pro 11 landscape', null]]){ const { defaultBrowserType, ...d } = devices[dv], { c, page, errors, shot } = await open(br, Object.assign({}, d, { deviceScaleFactor: 1 }, vp ? { viewport: vp } : {}), CODE, '&tf=daily&kver=ref&compact=1' + (n === '手機' ? '&mobile=1' : ''), { chartSubpMob: 'bm,stF' });
      const g = await page.evaluate(() => [sbmOk(), subpList().join(), subpShown().join(), [...document.querySelectorAll('.subp-gen:not([hidden]) .subp-val')].map((e) => e.textContent)]); await shot(n === '手機' ? 'ph' : 'pad'); check(n + '：選過的主力、外資連買照樣有數字', g[0] && g[1] === 'bm,stF' && g[3].length >= 1 && /買超|賣超/.test(g[3][0]), g);
      const M = await page.evaluate(() => { sbmOpen(); const a = [...document.querySelectorAll('#subpPop button[data-k]')].map((b) => b.dataset.k); subpPickClose(); return a; }); check(n + '：選單最上面有主力進出、外資、投信（億元）', M.slice(0, 3).join() === 'ixp,ixf,ixt' && M.includes('fi') && M.includes('mg'), M); check('沒有程式錯誤（' + n + '）', !errors.length, errors); await c.close(); }
  };
  for (const f of [A, B, E, D]){ try { await f(); } catch (e){ check(f.name + ' 這一段跑得完', false, String(e.stack || e).slice(0, 700)); } }
  await br.close(); s.close(); const bad = results.filter((x) => !x).length; console.log('\n' + (bad ? '有 ' + bad + ' 項沒過' : '全部通過') + '（' + results.length + ' 項）'); process.exit(bad ? 1 : 0);
})();
