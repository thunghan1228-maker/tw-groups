// 選股頁（/pick）「盤中跳窗」（竭盡、資金關注焦點、大量換手高危、預估名單）＋內定 5 分K 本機檢查（2026-12-28 使用者）。約 1 分鐘。
// 使用者：「當下發生馬上跳出來，之前發生過的就不用再跳顯示了」「越早發生放越下，最近的發生放最上面」「點下去個股的名稱或代號，內定跳出來是五分鐘 K，全部這邊選股的都改成內定五分 K」。
// 資料全部是這支自己編的（代號 91xx），時間固定在 2026-12-17（四）10:00:00；沒擋到的請求一律不送到正式站。
// 跑法：node build/assemble.js && node scripts/pick_xpop_check.js      要留截圖：SHOTS=/某個資料夾      分兩段同時跑：PART=a、PART=b
'use strict';
require('./lib/net_guard');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 900))); }
const F = ['code', 'side', 'n', 'lots', 'amt', 'lit', 'xSide', 'xTime', 'xPrice', 'xn', 'xLots', 'xAmt', 'xBuy', 'xSell'];
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
(async () => {
  const html = await renderHome(), browser = await chromium.launch(), errs = [];
  const open = async (o) => {
    o = o || {};
    const st = { x: new Map(o.x || []), asOf: o.time || '10:00:00', tk: o.tk || {}, est: null, estAsked: 0, live: true, asked: 0, bars: [], bf: 0 }, J = (r, j) => r.fulfill({ contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(j) });
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1536, height: 900 }, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.phone ? devices[o.phone] : {}));
    await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('s')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('s', '1'); } catch (_){} }, Object.assign({ spkXpopMin: '1000' }, o.seed));
    const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await page.clock.install({ time: new Date(DATE + 'T' + (o.time || '10:00:00') + '+08:00') });
    await ctx.route('**/*', (r) => { const u = new URL(r.request().url()); return u.origin !== O ? r.fulfill({ status: 204, body: '' }) : u.pathname.startsWith('/api/') ? J(r, {}) : r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }); });
    await ctx.route('**/api/tick-runs**', (r) => { st.asked++; const rows = [...st.x].map(([c, x]) => [c, -x.s, 1, 1, 10, 0, x.s, x.t, 100, x.n || 12, 345, x.a || 1500, 0, 0]); return J(r, { status: 'ok', date: DATE, live: st.live, session: st.live, asOf: st.asOf, minCount: 10, minAmount: 10000000, fields: F, rows }); });
    await ctx.route('**/api/band-board**', (r) => J(r, { status: 'ok', date: DATE, live: true, session: true, asOf: st.asOf, marketAsOf: st.asOf, fields: ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'], rows: Array.from({ length: 30 }, (_, i) => [String(9101 + i), '測試' + (9101 + i), 100, 1.5 - i / 10, 3000, 2000, 1.5, 3, 2, 0.2, 1, 0, 5, 0, 3000, 0]).map((x) => { const t = st.tk[x[0]]; if (t){ x[3] = t[0]; x[4] = t[1]; x[13] = t[2]; x[14] = t[3]; x[15] = t[4]; } return x; }) }));
    if (o.sh) await ctx.route('**/api/broker-main**', (r) => J(r, { status: 'ok', date: '2026-12-16', days: 45, minAvgVol: 500, cols: ['streak', 'd1', 'd5', 'd20', 'v1', 'v5', 'av20', 'shares'], rows: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [String(9101 + i), [1, 10, 10, 10, 0, 2000, 2000, 100000]])) }));
    await ctx.route('**/api/stair-live**', (r) => { st.estAsked++; return J(r, { status: 'ok', date: DATE, phase: 'live', base: '2026-12-16', state: 'ok', main: 'ok', asOf: st.asOf, fields: ['code', 'name', 'price', 'chg', 'vol', 'v20', 'm', 't', 'k', 'was', 'need', 'keep', 'src'], rows: st.est || [] }); });
    await ctx.route('**/api/stock-models**', (r) => J(r, { status: 'ok', asOf: '2026-12-16', coverage: { instLast: '2026-12-16' }, mrl: null, models: [] }));
    await ctx.route('**/api/chips-daily**', (r) => J(r, { status: 'ok', date: '2026-12-16', dates: ['2026-12-16', '2026-12-15'], institutionalDates: ['2026-12-16', '2026-12-15'], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [String(9101 + i), { name: '測試' + (9101 + i), group: '測試族群', market: 'TSE', close: 100, changePct: 1, volume: 3000, foreign: 10, trust: 5, dealer: 0, streak: { mf: 0, foreign: 1, trust: 1, dealer: 0 } }])) }));
    const bar = (i, d, n) => ({ ts: d + 'T' + String(9 + Math.floor(i * n / 60)).padStart(2, '0') + ':' + String(i * n % 60).padStart(2, '0') + ':00+08:00', open: 100 + i / 10, high: 101 + i / 10, low: 99 + i / 10, close: 100.5 + i / 10, volume: 100 + i });
    await ctx.route(/\/api\/bars5range\//, (r) => { st.bars.push(new URL(r.request().url()).pathname.split('/').pop()); return J(r, { status: 'ok', bars: ['2026-12-15', '2026-12-16'].flatMap((d) => Array.from({ length: 54 }, (_, i) => bar(i, d, 5))) }); });
    await ctx.route(/\/api\/bars\//, (r) => J(r, { status: 'ok', bars: Array.from({ length: 12 }, (_, i) => bar(i, DATE, 5)) }));
    await ctx.route('**/api/force-backfill/**', (r) => { st.bf++; return J(r, {}); });
    await ctx.route(/\/api\/bars1d\//, (r) => J(r, { status: 'ok', bars: Array.from({ length: 300 }, (_, i) => { const d = new Date(Date.UTC(2026, 11, 16) - (299 - i) * 864e5); return { ts: d.toISOString().slice(0, 10) + 'T00:00:00+00:00', open: 90 + i / 30, high: 92 + i / 30, low: 89 + i / 30, close: 91 + i / 30, volume: 2000 }; }) }));
    await page.goto(O + (o.path || '/pick'), { waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: '#remindModal,.launch-alert,.toast,.pk-alert:not(#spkXpop):not(#spkEpop){display:none !important}' });
    const go = async (sec) => { const [h, m, s] = st.asOf.split(':').map(Number), t = h * 3600 + m * 60 + s + sec, p = (v) => String(v).padStart(2, '0'); st.asOf = p(Math.floor(t / 3600)) + ':' + p(Math.floor(t / 60) % 60) + ':' + p(t % 60); await page.clock.runFor(sec * 1000); await page.waitForTimeout(250); await page.clock.runFor(100); await page.waitForTimeout(60); };
    const pop = () => page.evaluate(() => { const e = document.getElementById('spkXpop'); return e ? { rows: [...e.querySelectorAll('.spx-r')].map((x) => x.dataset.spxCode + ' ' + x.querySelector('.spx-t').textContent + ' ' + x.querySelector('.spx-k').textContent), text: e.textContent, vis: e.getBoundingClientRect().width > 100 } : null; });
    const till = async (code) => { for (let i = 0; i < 6; i++){ await go(2); const p = await pop(); if (p && p.rows.some((x) => x.slice(0, 4) === code)) return p; } return pop(); };   // 最多等 12 秒（機器忙的時候假資料晚一輪才到）
    const fr = async (code) => { let g = null; for (let i = 0; i < 60; i++){ g = await page.evaluate(() => { try { const cs = document.getElementById('spkFrame').contentWindow.chartStateForParent(); return { code: cs.code, tf: cs.tf, n: cs.n }; } catch (_){ return null; } }); if (g && g.code === code && g.n > 0) return g; await page.clock.runFor(300); await page.waitForTimeout(120); } return g; };
    return { st, ctx, page, go, pop, fr, till };
  };
  const PART = process.env.PART || 'all';
  if (PART !== 'b'){
  const A = await open({ x: [['9101', { s: 1, t: '09:20:11' }], ['9102', { s: -1, t: '09:59:58' }]] }), { st, page, go, pop, fr, till } = A;
  // ===== 1. 打開以前就有的不跳 =====
  for (let i = 0; i < 12 && !(await page.evaluate(() => typeof SPX !== 'undefined' && !!SPX.seen)); i++) await go(3);
  await go(6);
  check('打開選股頁以前就發生的竭盡（連兩秒前那筆）不跳，只先記著', (await pop()) === null && (await page.evaluate(() => SPX.seen.size)) === 2, { p: await pop(), n: await page.evaluate(() => SPX.seen && SPX.seen.size) });
  // ===== 2. 剛發生的馬上跳、兩邊都要、最新的在最上面 =====
  st.x.set('9103', { s: 1, t: st.asOf }); const n0 = st.asked, p1 = await till('9103');
  check('剛發生的買盤竭盡：幾秒內跳出視窗，只有這一筆', p1 && p1.vis && eq(p1.rows.map((x) => x.slice(0, 4)), ['9103']) && /買盤竭盡・偏空/.test(p1.rows[0]) && st.asked > n0, p1);
  await go(5); const t4 = st.asOf; st.x.set('9104', { s: -1, t: t4, a: 25000 }); await till('9104'); const t5 = st.asOf; st.x.set('9101', { s: -1, t: t5 }); const p2 = await till('9101');
  check('後面再發生的排在最上面、越早的越下面；賣盤竭盡也跳；同一檔又發生一次也跳', p2 && eq(p2.rows.map((x) => x.slice(0, 4)), ['9101', '9104', '9103']) && /賣盤竭盡・偏多/.test(p2.rows[0]) && /2\.5 億/.test(p2.text) && /測試9104/.test(p2.text), p2);
  await go(6); check('沒有新的：不重複列', eq((await pop()).rows.length, 3), await pop());
  if (SHOTS) await page.screenshot({ path: SHOTS + '/xpop.png' });
  const box = await page.evaluate(() => { const r = document.getElementById('spkXpop').getBoundingClientRect(), z = +getComputedStyle(document.getElementById('spkXpop')).zIndex, p = +getComputedStyle(document.getElementById('spkPage')).zIndex || 0, h = [...document.querySelectorAll('#spkXpop .spx-r')].every((x) => x.scrollWidth <= x.clientWidth + 1); return { l: r.left, r: r.right, b: r.bottom, z, p, h }; });
  check('視窗在畫面裡、壓在選股頁上面、一列不會破版', box.l >= 0 && box.r <= 1536 && box.b <= 900 && box.z > box.p && box.h, box);
  // 使用者 2026-12-28：「改成一跳出來就在最上面」——別的提醒視窗疊在同一個位置，也是竭盡這個在上面（小提示照舊最上面）
  const top = await page.evaluate(() => {
    const e = document.getElementById('spkXpop'), r = e.getBoundingClientRect(), F = ['pk-alert', 'pk-alert mcl-touch-alert', 'launch-alert', 'launch-alert k12-alert', 'launch-alert obs-alert'].map((c) => { const d = document.createElement('div'); d.className = c; d.style.cssText = 'display:block !important;position:fixed;transform:none;margin:0;max-width:none;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;'; document.body.appendChild(d); return d; });
    const at = [[0.1, 0.1], [0.5, 0.5], [0.9, 0.9]].map(([x, y]) => { const t = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); return !!t && e.contains(t); });
    const t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); const tz = +getComputedStyle(t).zIndex, z = +getComputedStyle(e).zIndex; t.remove(); F.forEach((d) => d.remove()); return { at, tz, z };
  });
  check('別的提醒視窗疊在同一個位置：竭盡視窗在最上面（小提示照舊在它上面）', top.at.every(Boolean) && top.tz > top.z, top);
  // ===== 3. 點下去開 5 分K =====
  await page.locator('#spkXpop [data-spx-code="9104"] .spx-n').click(); const f1 = await fr('9104');
  check('點視窗裡的股票：左邊開那一檔的 5 分K', f1 && f1.code === '9104' && f1.tf === 'm5' && (await page.evaluate(() => SPK.code)) === '9104', f1);
  await page.evaluate(() => document.getElementById('spkFrame').contentWindow.switchTimeframe('daily')); await go(1); await page.waitForTimeout(400);
  const f2 = await page.evaluate(() => { spkPick('9110'); return 1; }) && await fr('9110');
  check('自己切成日線以後，換下一檔照日線', f2 && f2.code === '9110' && f2.tf === 'daily', f2);
  await page.locator('#spkXpop [data-spx-code="9103"] .spx-n').click(); const f3 = await fr('9103');
  check('正在看日線時點視窗裡的股票：還是 5 分K', f3 && f3.code === '9103' && f3.tf === 'm5', f3);
  await page.evaluate(() => document.getElementById('spkFrame').contentWindow.switchTimeframe('daily')); await go(1); await page.waitForTimeout(300);
  await page.locator('#spkXpop [data-spx-code="9103"] .spx-n').click(); await go(1); for (let i = 0; i < 20 && (await fr('9103')).tf !== 'm5'; i++) await page.waitForTimeout(100);
  check('同一檔正在看日線，再點一次也換成 5 分K', (await fr('9103')).tf === 'm5', await fr('9103'));
  // ===== 4. 金額門檻、✕、開關、過期 =====
  await page.locator('[data-spx-opt]').click(); await page.selectOption('#spxMin', '10000'); const p3 = await pop();
  check('金額選 1 億以上：只留 2.5 億那一筆；選回來三筆都在', p3 && eq(p3.rows.map((x) => x.slice(0, 4)), ['9104']) && (await page.selectOption('#spxMin', '1000'), await page.locator('[data-spx-opt]').click(), (await pop()).rows.length === 3 && await page.evaluate(() => document.getElementById('spxMenu').hidden)), p3);
  await go(20); const old = st.asOf; await go(100); st.x.set('9105', { s: 1, t: old }); await go(6);
  check('一分多鐘以前發生、現在才讀到的（例如分頁放在背景）不補跳', !(await pop() || { rows: [] }).rows.some((x) => /^9105/.test(x)), await pop());
  await page.evaluate(() => { SPX.rows.forEach((r) => { r.at -= 400; }); }); await go(6);
  check('超過 5 分鐘的自己不見，沒有了整個視窗收掉', (await pop()) === null, await pop());
  st.x.set('9106', { s: 1, t: st.asOf }); const p4 = await till('9106'); await page.locator('#spkXpop .pk-alert-close').click();
  const b1 = await page.evaluate(() => document.querySelector('[data-spk-xpop]').textContent); st.x.set('9107', { s: 1, t: st.asOf }); await go(12);
  check('按 ✕：今天先不跳，右上角寫「盤中跳窗：關」', p4 && p4.rows.length === 1 && b1 === '盤中跳窗：關' && (await pop()) === null, { p4, b1, now: await pop() });
  await page.locator('[data-spk-xpop]').click(); await go(12); const p5 = await pop(); st.x.set('9108', { s: -1, t: st.asOf }); const p6 = await till('9108');
  check('再按一次打開：關掉那段時間發生的不補，之後新的照跳；明天自己恢復', p5 === null && p6 && eq(p6.rows.map((x) => x.slice(0, 4)), ['9108']) && (await page.evaluate(() => { localStorage.setItem('spkXpopOff', '2026-12-16'); return spxOn(); })), { p5, p6 });
  // ===== 5. 名單照時間排 =====
  await page.locator('[data-spk-side="s"]').click(); await page.evaluate(() => { SPK.sortK = 'pct'; SPK.sortAsc = false; SPK.sel.s = ['買盤竭盡']; spkRender(); }); await go(1);
  const L = () => page.evaluate(() => [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => x.dataset.spkCode)), l1 = await L();
  const want = [...st.x].filter(([, x]) => x.s === 1).sort((a, b) => (a[1].t < b[1].t ? 1 : -1)).map((x) => x[0]);
  check('點了竭盡訊號：名單一律照時間排，最近的在最上面（平常記住的是別的排序也一樣）', want.length >= 4 && eq(l1, want), { l1, want });
  await page.locator('[data-spk-sort="code"]').first().click({ timeout: 3000 }).catch(() => {}); await go(1); const l2 = await L(), k2 = await page.evaluate(() => SPK.sortK);
  check('在這份名單自己點表頭可以換排序，不會動到平常記住的那一欄', eq(l2, want.slice().sort()) && k2 === 'pct', { l2, k2 });
  // ===== 6. 翻得快不排主力回補；離開選股頁就收掉 =====
  st.bf = 0; for (const c of ['9111', '9112', '9113']){ await page.evaluate((c) => spkPick(c), c); await go(3); }
  const bf0 = st.bf; await fr('9113'); await go(12); check('一檔一檔翻（每檔 3 秒）不排主力回補；同一檔看滿 8 秒才排', bf0 === 0 && st.bf > 0, { bf0, bf: st.bf });
  st.x.set('9109', { s: 1, t: st.asOf }); const p7 = await till('9109'); await page.evaluate(() => { const b = document.querySelector('#spkPage [data-spk-close]'); if (b) b.click(); else history.back(); }); await go(6);
  check('回到首頁：視窗跟著收掉', p7 !== null && (await page.evaluate(() => SPK.on)) === false && (await pop()) === null, { p7, on: await page.evaluate(() => SPK.on) });
  await A.ctx.close();
  // ===== 7. 沒選過金額＝5,000 萬；收盤後不跳、手機沒有 =====
  const D = await open({ seed: { spkXpopMin: '' } }); for (let i = 0; i < 12 && !(await D.page.evaluate(() => typeof SPX !== 'undefined' && !!SPX.seen)); i++) await D.go(3);
  D.st.x.set('9103', { s: 1, t: D.st.asOf, a: 4900 }); D.st.x.set('9104', { s: 1, t: D.st.asOf, a: 5000 }); const d1 = await D.till('9104');
  check('沒選過金額：預設 5,000 萬以上才跳（4,900 萬的不跳），下拉寫 5,000萬以上', d1 && eq(d1.rows.map((x) => x.slice(0, 4)), ['9104']) && (await D.page.evaluate(() => document.getElementById('spxMin').selectedOptions[0].textContent)) === '5,000萬以上', d1); await D.ctx.close();
  const B = await open({}); B.st.live = false; await B.go(12); B.st.x.set('9103', { s: 1, t: B.st.asOf }); await B.go(65);
  check('收盤後（不是盤中的資料）不跳', (await B.pop()) === null); await B.ctx.close();
  const C = await open({ phone: 'iPhone 13', path: '/' }); await C.go(12); C.st.x.set('9103', { s: 1, t: C.st.asOf }); await C.go(12);
  check('手機沒有這個視窗、也不會為了它去問', (await C.pop()) === null && C.st.asked === 0, C.st.asked); await C.ctx.close();
  }
  if (PART !== 'a'){
  // ===== 8. 資金關注焦點、大量換手高危：一符合就跳（2026-12-28 使用者：「有符合的條件就把它跳出來，要及時跳出來」） =====
  const hot = { f: [4, 12000, 3, 4000, 1], h: [-1, 15000, -2, 14000, 9.5] }, T = await open({ sh: 1, tk: { 9120: hot.f } });
  for (let i = 0; i < 14 && !(await T.page.evaluate(() => typeof SPX !== 'undefined' && !!SPX.turn)); i++) await T.go(3);
  await T.go(12); const t1 = await T.pop(); T.st.tk = { 9120: hot.f, 9121: hot.f, 9122: hot.h }; await T.till('9121'); const t2 = await T.till('9122');
  check('打開以前就符合的不跳；後來才符合的十幾秒內跳：資金關注焦點、大量換手高危，寫週轉率和量是昨天幾倍', t1 === null && t2 && eq(t2.rows.map((x) => x.slice(0, 4)).sort(), ['9121', '9122']) && t2.rows.some((x) => /^9121.*資金關注焦點/.test(x)) && t2.rows.some((x) => /^9122.*大量換手高危/.test(x)) && /週轉率 12\.0%・12,000 張（昨天的 3\.0 倍）/.test(t2.text) && /前一天 \+?9\.5%/.test(t2.text), { t1, t2 });
  T.st.tk = { 9122: hot.h }; await T.go(12); T.st.tk = { 9121: hot.f, 9122: hot.h }; await T.go(12); const t3 = await T.pop();
  check('同一檔掉出去又回來：一天只跳一次', t3 && t3.rows.length === 2, t3);
  if (SHOTS) await T.page.screenshot({ path: SHOTS + '/turn.png' });
  await T.page.locator('[data-spx-opt]').click(); await T.page.locator('#spxMenu [data-spx-kind="f"]').uncheck(); T.st.tk = { 9121: hot.f, 9122: hot.h, 9123: hot.f, 9124: hot.h }; const t4x = await T.till('9124');
  check('選項把「資金關注焦點」的勾拿掉：那一種收掉、之後也不跳，別種照跳；重新整理還記得', t4x && eq(t4x.rows.map((x) => x.slice(0, 4)).sort(), ['9122', '9124']) && (await T.page.evaluate(() => localStorage.getItem('spkXpopNo'))) === 'f', t4x); await T.ctx.close();
  // ===== 9. 預估名單：12:00 跳整份，之後有變動才跳 =====
  const R = (c, m, was, need, vol) => [c, '測試' + c, 100, 1.2, vol === undefined ? 3000 : vol, 3000, m, 0, m, was, need === undefined ? null : need, need === undefined ? 95 : null, 'x'], base = [R('9101', 1, 1), R('9102', 1, 0), R('9103', 1, 0, undefined, 200), R('9104', 1, 0, 101.5), R('9105', -1, 1), R('9106', -1, 0, 98)];
  const E = await open({ time: '11:59:20' }); E.st.est = base;
  const ep = () => E.page.evaluate(() => { const e = document.getElementById('spkEpop'); return e ? { rows: [...e.querySelectorAll('.spx-r')].map((x) => x.dataset.spxCode + x.querySelector('.spx-k').textContent), text: e.innerText.replace(/\s+/g, ' ') } : null; });
  const jump = async (t) => { await E.page.clock.setFixedTime(new Date(DATE + 'T' + t + '+08:00')); E.st.asOf = t; await E.page.evaluate(() => { SLV.at = 0; estKick(); }); for (let i = 0; i < 20 && (await E.page.evaluate(() => !!SLV.job)); i++) await E.page.waitForTimeout(50); await E.page.evaluate(() => estKick()); };
  await E.go(20); const e0 = [await ep(), E.st.estAsked]; await E.go(25); let e1 = null; for (let i = 0; i < 8 && !e1; i++){ await E.go(5); e1 = await ep(); }
  check('12:00 以前不跳也不去問；一到 12:00 跳整份：只列照現在價格會上榜的（量不到 500 張、差一點的不列），新進在前面', e0[0] === null && e0[1] === 0 && e1 && eq(e1.rows, ['9102新進', '9101續榜']) && /預估名單 12:00/.test(e1.text) && /連三買 2（新進 1）/.test(e1.text) && /連三賣 1（新進 0）/.test(e1.text), { e0, e1 });
  if (SHOTS) await E.page.screenshot({ path: SHOTS + '/est.png' });
  await E.page.locator('#spkEpop [data-est-side="s"]').click(); const e2 = await ep(); await E.page.locator('#spkEpop .pk-alert-close').click();
  await jump('12:30:05'); const e3 = [await ep(), await E.page.evaluate(() => JSON.parse(localStorage.getItem('spkEst')).s)];
  check('可以切連三賣；✕ 收掉；12:30 名單沒有變就不跳', e2 && eq(e2.rows, ['9105續榜']) && e3[0] === null && e3[1] === '12:30', { e2, e3 });
  E.st.est = base.slice(0, 1).concat([R('9107', 1, 0)], base.slice(2)); await jump('13:00:05'); const e4 = await ep();
  check('13:00 有變動：再跳一次，剛加入的排最前面，也寫掉出去的是哪幾檔', e4 && eq(e4.rows, ['9107剛加入', '9101續榜']) && /跟 12:30 比：多 1 檔、少 1 檔（9102 測試9102）/.test(e4.text), e4);
  await E.page.locator('#spkEpop [data-est-all]').click(); await E.page.waitForTimeout(200);
  const tb = await E.page.evaluate(() => { const q = (x) => document.querySelector(x), t = q('#spkList table.slv'); return { rows: t && [...t.querySelectorAll('tr[data-spk-code]')].map((x) => x.dataset.spkCode), g: t && [...t.querySelectorAll('tr.slv-g')].map((x) => x.textContent), th: t && t.querySelectorAll('th').length, td: t && t.querySelector('tr[data-spk-code]').children.length, head: q('#spkSel').innerText.replace(/\s+/g, ' '), on: q('[data-slv-open]').classList.contains('on'), o2: q('[data-twk-open]').classList.contains('on'), key: t && [...t.querySelectorAll('td.slv-k')].map((x) => x.textContent) }; });
  check('按「看整份」：下面換成預估名單，三段分開（會上榜／量不到／差一點），寫關鍵價；上榜次數那顆沒亮', eq(tb.rows, ['9107', '9101', '9103', '9104']) && tb.g.length === 3 && /會上榜　2 檔/.test(tb.g[0]) && /還不到 500 張　1 檔/.test(tb.g[1]) && tb.th === 10 && tb.td === 10 && tb.on && !tb.o2 && /有 2 檔會上榜（新進 1、續榜 1）/.test(tb.head) && /跌破 95(\.0+)? 掉出去5\.0%/.test(tb.key[0]) && /高過 101\.5\d* 就上榜1\.5%/.test(tb.key[3]), tb);
  if (SHOTS) await E.page.screenshot({ path: SHOTS + '/est2.png' });
  const tc = await E.page.evaluate(() => { const L = () => [...document.querySelectorAll('#spkList table.slv tr[data-spk-code]')].map((x) => x.dataset.spkCode); document.querySelector('[data-slv-sort="code"]').click(); const a = L(); document.querySelector('[data-slv-cat="4"]').click(); const b = L(); document.querySelector('[data-slv-cat="0"]').click(); document.querySelector('[data-twk-x]').click(); return { a, b, off: !!document.querySelector('#spkList table.slv'), tw: SPK.tw }; });
  check('點表頭在每一段裡面排序、可以只看一類、「關閉預估」回到原本的名單', eq(tc.a, ['9101', '9107', '9103', '9104']) && eq(tc.b, []) && !tc.off && tc.tw === false, tc);
  await E.page.reload({ waitUntil: 'domcontentloaded' }); await E.page.waitForTimeout(2500); await E.page.evaluate(() => { SLV.at = 0; estKick(); }); await E.page.waitForTimeout(500);
  check('重新整理：同一個時間點不會再跳一次', (await ep()) === null && (await E.page.evaluate(() => SPK.on)), await ep()); await E.ctx.close();
  }
  check('全程沒有網頁錯誤', !errs.length, errs.slice(0, 4));
  await browser.close();
  const bad = results.filter((x) => !x).length; console.log('\n' + (bad ? bad + ' 項失敗' : '全部通過') + '（' + results.length + ' 項）'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
