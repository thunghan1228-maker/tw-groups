// 盤中跳窗（買盤賣盤竭盡一個、「盤中選股」焦點／高危／紅線兩種一個、預估名單一個）＋內定日線 本機檢查（2026-12-28、12-31 使用者）。每一段約 1 分鐘。
// 2026-12-31 使用者：「資金關注焦點、大量換手高危跟紅線的這兩個，四個單獨一個畫面跳出來，竭盡的賣盤跟買盤是另外，不要混在一起」「盤中及時調出來」。
// 使用者：「當下發生馬上跳出來，之前發生過的就不用再跳顯示了」「越早發生放越下，最近的發生放最上面」「點下去個股的名稱或代號，內定跳出來是五分鐘 K，全部這邊選股的都改成內定五分 K」。
// 資料全部是這支自己編的（代號 91xx），時間固定在 2026-12-17（四）10:00:00；沒擋到的請求一律不送到正式站。
// 跑法：node build/assemble.js && node scripts/pick_xpop_check.js      要留截圖：SHOTS=/某個資料夾      分三段同時跑：PART=a（竭盡）、PART=b（盤中選股在選股頁、預估名單）、PART=c（首頁、看盤版面、手機、盤外、紅線按鈕）
'use strict';
require('./lib/net_guard');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 900))); }
const F = ['code', 'side', 'n', 'lots', 'amt', 'lit', 'xSide', 'xTime', 'xPrice', 'xn', 'xLots', 'xAmt', 'xBuy', 'xSell'];
const PF = ['code', 'name', 'kind', 'time', 'late', 'price', 'on', 'now', 'chg', 'vol', 'turn', 'vol1', 'chg1'];
const PR = (code, kind, time, o) => { o = Object.assign({ late: 0, price: 100, on: 1, now: 103, chg: 3, vol: 12000, turn: 12, vol1: 4000, chg1: 1 }, o); return [code, '測試' + code, kind, time, o.late, o.price, o.on, o.now, o.chg, o.vol, o.turn, o.vol1, o.chg1]; };
const FS = (code, kind, status, o) => Object.assign({ code, name: '測試' + code, kind, status, price: 88, firstTs: 1, liquid: true }, o);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
(async () => {
  const html = await renderHome(), browser = await chromium.launch(), errs = [];
  const open = async (o) => {
    o = o || {};
    const st = { x: new Map(o.x || []), asOf: o.time || '10:00:00', tk: o.tk || {}, est: null, estAsked: 0, live: true, asked: 0, bars: [], bf: 0, pops: o.pops || [], pop: o.pop || 'ok', popDate: o.popDate || DATE, popAsked: 0, fl: o.fl || null, flAsked: 0 }, J = (r, j) => r.fulfill({ contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(j) });
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1536, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.phone ? devices[o.phone] : {}));
    await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('s')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('s', '1'); } catch (_){} }, Object.assign({ spkXpopMin: '1000' }, o.seed));
    const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await page.clock.install({ time: new Date((o.day || DATE) + 'T' + (o.time || '10:00:00') + '+08:00') });
    await ctx.route('**/*', (r) => { const u = new URL(r.request().url()); return u.origin !== O ? r.fulfill({ status: 204, body: '' }) : u.pathname.startsWith('/api/') ? J(r, {}) : r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }); });
    await ctx.route('**/api/tick-runs**', (r) => { st.asked++; const rows = [...st.x].map(([c, x]) => [c, -x.s, 1, 1, 10, 0, x.s, x.t, 100, x.n || 12, 345, x.a || 1500, 0, 0]); return J(r, { status: 'ok', date: DATE, live: st.live, session: st.live, asOf: st.asOf, minCount: 10, minAmount: 10000000, fields: F, rows }); });
    await ctx.route('**/api/band-board**', (r) => J(r, { status: 'ok', date: DATE, live: true, session: true, asOf: st.asOf, marketAsOf: st.asOf, fields: ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'], rows: Array.from({ length: 30 }, (_, i) => [String(9101 + i), '測試' + (9101 + i), 100, 1.5 - i / 10, 3000, 2000, 1.5, 3, 2, 0.2, 1, 0, 5, 0, 3000, 0]).map((x) => { const t = st.tk[x[0]]; if (t){ x[3] = t[0]; x[4] = t[1]; x[13] = t[2]; x[14] = t[3]; x[15] = t[4]; } return x; }) }));
    await ctx.route('**/api/pick-pops**', (r) => { st.popAsked++; return st.pop === '404' ? r.fulfill({ status: 404, body: 'no' }) : J(r, st.pop === 'ok' ? { status: 'ok', date: st.popDate, live: true, asOf: st.asOf, since: '09:00:05', fields: PF, rows: st.pops } : { status: st.pop, rows: [], fields: PF }); });
    if (o.fl) await ctx.route('**/api/flip-signals**', (r) => { const d = new URL(r.request().url()).searchParams.get('trade_date'), F0 = st.fl[d]; if (d === DATE) st.flAsked++; return F0 ? J(r, { status: 'ok', tradeDate: d, phase: F0.phase, market: {}, signals: F0.rows }) : r.fulfill({ status: 502, body: '' }); });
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
    await page.addStyleTag({ content: '#remindModal,.launch-alert,.toast,.pk-alert:not(#spkXpop):not(#spkEpop):not(#spkFpop){display:none !important}' });
    const go = async (sec) => { const [h, m, s] = st.asOf.split(':').map(Number), t = h * 3600 + m * 60 + s + sec, p = (v) => String(v).padStart(2, '0'); st.asOf = p(Math.floor(t / 3600)) + ':' + p(Math.floor(t / 60) % 60) + ':' + p(t % 60); await page.clock.runFor(sec * 1000); await page.waitForTimeout(250); await page.clock.runFor(100); await page.waitForTimeout(60); };
    const pop = () => page.evaluate(() => { const e = document.getElementById('spkXpop'); return e ? { rows: [...e.querySelectorAll('.spx-r')].map((x) => x.dataset.spxCode + ' ' + x.querySelector('.spx-t').textContent + ' ' + x.querySelector('.spx-k').textContent), text: e.textContent, vis: e.getBoundingClientRect().width > 100 } : null; });
    const till = async (code) => { for (let i = 0; i < 6; i++){ await go(2); const p = await pop(); if (p && p.rows.some((x) => x.slice(0, 4) === code)) return p; } return pop(); };   // 最多等 12 秒（機器忙的時候假資料晚一輪才到）
    const fr = async (code) => { let g = null; for (let i = 0; i < 60; i++){ g = await page.evaluate(() => { try { const cs = document.getElementById('spkFrame').contentWindow.chartStateForParent(); return { code: cs.code, tf: cs.tf, n: cs.n }; } catch (_){ return null; } }); if (g && g.code === code && g.n > 0) return g; await page.clock.runFor(300); await page.waitForTimeout(120); } return g; };
    const fpop = (pg) => (pg || page).evaluate(() => { const e = document.getElementById('spkFpop'); return e ? { rows: [...e.querySelectorAll('.spx-r')].map((x) => x.dataset.fppCode + x.querySelector('.spx-k').textContent), t: [...e.querySelectorAll('.spx-t')].map((x) => x.textContent), sub: [...e.querySelectorAll('.spx-r small')].map((x) => x.textContent), fresh: [...e.querySelectorAll('.spx-r.new')].map((x) => x.dataset.fppCode), off: [...e.querySelectorAll('.spx-r.off')].map((x) => x.dataset.fppCode), head: e.querySelector('.pk-alert-head').textContent, nohome: !!e.querySelector('[data-fpp-nohome]'), vis: e.getBoundingClientRect().width > 100 } : null; });
    const ftill = async (code) => { for (let i = 0; i < 9; i++){ await go(2); const p = await fpop(); if (p && p.rows.some((x) => x.slice(0, 4) === code)) return p; } return fpop(); };
    const toast = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map((x) => x.textContent).join('|'));
    return { st, ctx, page, go, pop, fr, till, fpop, ftill, toast };
  };
  const PART = process.env.PART || 'all';
  if (PART === 'a' || PART === 'all'){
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
  // ===== 3. 點下去：跟點名單一樣，內定日線（2027-01-01 使用者）；自己切過週期就照自己切的 =====
  await page.locator('#spkXpop [data-spx-code="9104"] .spx-n').click(); const f1 = await fr('9104');
  check('點視窗裡的股票：左邊開那一檔的日線', f1 && f1.code === '9104' && f1.tf === 'daily' && (await page.evaluate(() => SPK.code)) === '9104', f1);
  await page.evaluate(() => document.getElementById('spkFrame').contentWindow.switchTimeframe('m5')); await go(1); await page.waitForTimeout(400);
  const f2 = await page.evaluate(() => { spkPick('9110'); return 1; }) && await fr('9110');
  check('自己切成 5 分以後，換下一檔照 5 分', f2 && f2.code === '9110' && f2.tf === 'm5', f2);
  await page.locator('#spkXpop [data-spx-code="9103"] .spx-n').click(); const f3 = await fr('9103');
  check('自己切成 5 分時點視窗裡的股票：也照 5 分', f3 && f3.code === '9103' && f3.tf === 'm5', f3);
  await page.evaluate(() => document.getElementById('spkFrame').contentWindow.switchTimeframe('daily')); await go(1); await page.waitForTimeout(300);
  await page.locator('#spkXpop [data-spx-code="9104"] .spx-n').click(); const f5k = await fr('9104');
  check('切回日線以後，點視窗裡的股票也是日線', f5k && f5k.code === '9104' && f5k.tf === 'daily', f5k);
  // ===== 4. 金額門檻、✕、開關、過期 =====
  await page.locator('[data-spx-opt]').click(); await page.selectOption('#spxMin', '10000'); const p3 = await pop();
  check('金額選 1 億以上：只留 2.5 億那一筆；選回來三筆都在', p3 && eq(p3.rows.map((x) => x.slice(0, 4)), ['9104']) && (await page.selectOption('#spxMin', '1000'), await page.locator('[data-spx-opt]').click(), (await pop()).rows.length === 3 && await page.evaluate(() => document.getElementById('spxMenu').hidden)), p3);
  await go(20); const old = st.asOf; await go(100); st.x.set('9105', { s: 1, t: old }); await go(6);
  check('一分多鐘以前發生、現在才讀到的（例如分頁放在背景）不補跳', !(await pop() || { rows: [] }).rows.some((x) => /^9105/.test(x)), await pop());
  await page.evaluate(() => { SPX.rows.forEach((r) => { r.at -= 400; }); }); await go(6);
  check('超過 5 分鐘的自己不見，沒有了整個視窗收掉', (await pop()) === null, await pop());
  st.pops = [PR('9120', 'f', '09:20:00')]; for (let i = 0; i < 6 && !(await A.fpop()); i++) await go(3);
  st.x.set('9106', { s: 1, t: st.asOf }); const p4 = await till('9106'), f4 = await A.fpop(); if (SHOTS) await page.screenshot({ path: SHOTS + '/both.png' });
  check('兩個視窗分開：竭盡那個只有竭盡，盤中選股那個沒有竭盡', p4 && eq(p4.rows.map((x) => x.slice(0, 4)), ['9106']) && /買盤・賣盤竭盡/.test(p4.text) && !/焦點|高危|天燈/.test(p4.text) && f4 && eq(f4.rows, ['9120焦點']) && !/竭盡/.test(f4.head), { p4, f4 });
  await page.locator('#spkXpop .pk-alert-close').click(); const m4 = () => page.evaluate(() => ({ b: document.querySelector('[data-spk-xpop]').textContent, x: document.querySelector('[data-spx-kind="x"]').checked, f: document.querySelector('[data-spx-kind="f"]').checked })), b1 = await m4(), to = await A.toast();
  st.x.set('9107', { s: 1, t: st.asOf }); st.pops.unshift(PR('9121', 'h', st.asOf)); const f5 = await A.ftill('9121');
  check('竭盡按 ✕：只有竭盡今天先不跳（選項裡沒勾、總開關還是開、小提示講清楚），盤中選股那個照跳', b1.b === '盤中跳窗：開' && !b1.x && b1.f && /竭盡今天先不跳，明天照常；資金關注焦點那個視窗照跳/.test(to) && (await pop()) === null && f5 && eq(f5.rows, ['9121高危', '9120焦點']), { b1, to, f5, now: await pop() });
  await page.locator('[data-spx-opt]').click(); await page.locator('#spxMenu [data-spx-kind="x"]').check(); await page.locator('[data-spx-opt]').click(); await go(8); const p5 = await pop(); st.x.set('9108', { s: -1, t: st.asOf }); const p6 = await till('9108');
  check('選項勾回來：恢復跳', p6 && p6.rows.some((x) => /^9108/.test(x)) && (await page.evaluate(() => { const L = localStorage; L.setItem('spkXpopOffX', '2026-12-16'); return L.getItem('spkXpopNo') === '' && spxWant('x'); })), { p5, p6 });
  await page.locator('[data-spk-xpop]').click(); const c1 = [await pop(), await A.fpop(), (await m4()).b]; st.x.set('9114', { s: 1, t: st.asOf }); await go(12);
  check('右上角「盤中跳窗：關」：兩個視窗都收掉、都不跳', eq(c1, [null, null, '盤中跳窗：關']) && (await pop()) === null && (await A.fpop()) === null, c1);
  await page.locator('[data-spk-xpop]').click(); await go(12); const p8 = await pop(), f8 = await A.fpop(); st.x.set('9115', { s: -1, t: st.asOf }); const p9 = await till('9115');
  check('再打開：竭盡關掉那段時間發生的不補、之後新的照跳；盤中選股整份回來；明天自己恢復', p8 === null && f8 && f8.rows.length === 2 && p9 && eq(p9.rows.map((x) => x.slice(0, 4)), ['9115']) && (await page.evaluate(() => { localStorage.setItem('spkXpopOff', '2026-12-16'); return spxOn(); })), { p8, f8, p9 });
  // ===== 5. 名單照時間排 =====
  await page.locator('[data-spk-side="s"]').click(); await page.evaluate(() => { SPK.sortK = 'pct'; SPK.sortAsc = false; SPK.sel.s = ['買盤竭盡']; spkRender(); }); await go(1);
  const L = () => page.evaluate(() => [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => x.dataset.spkCode)), l1 = await L();
  const want = [...st.x].filter(([, x]) => x.s === 1).sort((a, b) => (a[1].t < b[1].t ? 1 : -1)).map((x) => x[0]);
  check('點了竭盡訊號：名單一律照時間排，最近的在最上面（平常記住的是別的排序也一樣）', want.length >= 4 && eq(l1, want), { l1, want });
  await page.locator('[data-spk-sort="code"]').first().click({ timeout: 3000 }).catch(() => {}); await go(1); const l2 = await L(), k2 = await page.evaluate(() => SPK.sortK);
  check('在這份名單自己點表頭可以換排序，不會動到平常記住的那一欄', eq(l2, want.slice().sort()) && k2 === 'pct', { l2, k2 });
  // ===== 6. 翻得快不排主力回補；離開選股頁就收掉 =====
  // （內定日線不問分K，本來就不會排；自己切成 5 分的時候才要看這一條）
  await page.evaluate(() => spkPick('9110')); await fr('9110'); await page.evaluate(() => document.getElementById('spkFrame').contentWindow.switchTimeframe('m5')); await go(1); await page.waitForTimeout(300);
  st.bf = 0; for (const c of ['9111', '9112', '9113']){ await page.evaluate((c) => spkPick(c), c); await go(3); }
  const bf0 = st.bf; await fr('9113'); await go(12); check('切成 5 分以後一檔一檔翻（每檔 3 秒）不排主力回補；同一檔看滿 8 秒才排', bf0 === 0 && st.bf > 0, { bf0, bf: st.bf });
  st.x.set('9109', { s: 1, t: st.asOf }); const p7 = await till('9109'); await page.evaluate(() => { const b = document.querySelector('#spkPage [data-spk-close]'); if (b) b.click(); else history.back(); }); await go(6);
  check('回到首頁：竭盡視窗跟著收掉', p7 !== null && (await page.evaluate(() => SPK.on)) === false && (await pop()) === null, { p7, on: await page.evaluate(() => SPK.on) });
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
  if (PART === 'b' || PART === 'all'){
  // ===== 8. 盤中選股：焦點、高危、紅線兩種（2026-12-31 使用者：「四個單獨一個畫面」「盤中及時調出來」） =====
  const T = await open({ pops: [PR('9124', 'v', '09:58:00'), PR('9122', 'h', '09:50:10', { on: 0, chg1: 9.5, chg: -1, now: 99 }), PR('9123', 'u', '09:45:12', { late: 1 }), PR('9121', 'f', '09:20:00')] });
  for (let i = 0; i < 8 && !(await T.fpop()); i++) await T.go(2);
  const t1 = await T.fpop();
  check('打開選股頁：今天已經發生的四種都列在同一個視窗，最新的在最上面、寫幾點', t1 && t1.vis && eq(t1.rows, ['9124長線翻多', '9122高危（現在不符合了）', '9123首次天燈', '9121焦點']) && eq(t1.t, ['09:58:00', '09:50:10', '9:45 以前', '09:20:00']) && !t1.nohome, t1);
  check('標題寫各種幾檔；第二行寫週轉率、量是昨天幾倍、紅線的提醒、跳出時的價；不符合的變淡', t1 && /焦點 1　高危 1　首次天燈 1　長線翻多 1/.test(t1.head) && eq(t1.off, ['9122']) && t1.sub[3] === '週轉率 12.0%・12,000 張（昨天的 3.0 倍）・跳出時 100.0' && /前一天 \+9\.5%・跳出時/.test(t1.sub[1]) && /^長線翻多後第一個天燈・約一半收盤會消失・跳出時/.test(t1.sub[2]) && /^長線由空翻多・收盤才算數・跳出時/.test(t1.sub[0]), t1);
  T.st.pops.unshift(PR('9125', 'f', T.st.asOf)); const a0 = T.st.popAsked, t2 = await T.ftill('9125');
  check('盤中剛發生的：十幾秒內跳出來，排最上面、底色淡黃', t2 && t2.rows[0] === '9125焦點' && t2.rows.length === 5 && eq(t2.fresh, ['9125']), t2);
  if (SHOTS) await T.page.screenshot({ path: SHOTS + '/fpop_pick.png' });
  const bx = await T.page.evaluate(() => { const e = document.getElementById('spkFpop'), r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { l: r.left, r: r.right, b: r.bottom, w: [...e.querySelectorAll('.spx-r')].every((x) => x.scrollWidth <= x.clientWidth + 1), nm: [...e.querySelectorAll('.spx-n')].every((x) => x.scrollWidth <= x.clientWidth + 1), top: e.contains(at) }; });
  check('視窗在畫面裡、在最上面、字沒有擠掉', bx.l >= 0 && bx.r <= 1536 && bx.b <= 900 && bx.w && bx.nm && bx.top, bx);
  await T.go(66); const a1 = T.st.popAsked; check('10 秒問一次（一分鐘 6 次上下）；過了 60 秒底色拿掉', a1 - a0 >= 5 && a1 - a0 <= 9 && eq((await T.fpop()).fresh, []), a1 - a0);
  await T.page.clock.fastForward(30 * 60e3); T.st.asOf = '10:32:30'; await T.go(12); const t3 = await T.fpop();
  check('半小時後還在（不會 5 分鐘就不見）', t3 && t3.rows.length === 5, t3);
  await T.page.locator('#spkFpop [data-fpp-code="9124"] .spx-n').click(); const g1 = await T.fr('9124'); check('點一檔：左邊開日線', g1 && g1.code === '9124' && g1.tf === 'daily', g1);
  // ✕、重新整理、別的分頁
  const Q = await T.ctx.newPage(); await Q.clock.install({ time: new Date(DATE + 'T10:33:00+08:00') }); await Q.goto(O + '/pick', { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 15 && !(await T.fpop(Q)); i++){ await Q.clock.runFor(2000); await Q.waitForTimeout(150); }
  const q1 = await T.fpop(Q); await T.page.locator('#spkFpop .pk-alert-close').click(); await Q.waitForTimeout(200); await Q.clock.runFor(500); const q2 = [await T.fpop(), await T.fpop(Q)]; await Q.close();
  await T.go(12); const x1 = await T.fpop(), sx = await T.page.evaluate(() => JSON.parse(localStorage.getItem('spkFpopX')));
  check('按 ✕ 先收起來：另一個分頁也收、舊的不再跳，記住收到哪個時間', q1 && q1.rows.length === 5 && eq(q2, [null, null]) && x1 === null && sx.d === DATE && sx.t === T.st.pops[0][3], { q1, q2, x1, sx });
  await T.page.reload({ waitUntil: 'domcontentloaded' }); await T.page.waitForTimeout(500); await T.go(6); await T.go(6); const x2 = await T.fpop(), ak = T.st.popAsked;
  T.st.pops.unshift(PR('9126', 'u', T.st.asOf)); const x3 = await T.ftill('9126');
  check('重新整理也不跳舊的；有新的才再跳，跳的時候整份都列', x2 === null && ak > a1 && x3 && x3.rows.length === 6 && x3.rows[0] === '9126首次天燈', { x2, x3 });
  await T.page.reload({ waitUntil: 'domcontentloaded' }); await T.page.waitForTimeout(500); await T.go(4); const x4 = await T.ftill('9126'); check('沒按 ✕ 就重新整理：整份還在', x4 && x4.rows.length === 6, x4);
  // 四種開關
  await T.page.locator('[data-spx-opt]').click(); const mo = await T.page.evaluate(() => [...document.querySelectorAll('#spxMenu label, #spxMenu button, #spxMenu hr')].map((x) => x.textContent || '—'));
  check('選項的順序：焦點、高危、紅線兩種、首頁也跳、看今天跳過的，隔一條線，竭盡、預估名單，再隔一條線，隔日沖賣壓自己的開關、三種、打開視窗', eq(mo, ['資金關注焦點', '大量換手高危', '紅線・首次天燈', '紅線・長線翻多', '看盤版面、首頁也跳', '看今天跳過的', '—', '買盤、賣盤竭盡', '預估名單', '—', '⚡ 隔日沖警示：開', '開高走低', '翻黑', '大單在倒', '打開隔日沖視窗（即時）']), mo);
  if (SHOTS) await T.page.screenshot({ path: SHOTS + '/menu.png' });
  const sw = []; for (const k of ['f', 'h', 'u', 'v']){ await T.page.locator('#spxMenu [data-spx-kind="' + k + '"]').uncheck(); const p = await T.fpop(); sw.push(p ? p.rows.length : 0); }
  const n4 = T.st.popAsked; await T.go(25); const sv = await T.page.evaluate(() => localStorage.getItem('spkXpopNo')), n5 = T.st.popAsked; await T.page.locator('#spxMenu [data-spx-kind="v"]').check(); const v1 = await T.fpop();
  check('四種可以各自關掉，記得住；四種都沒勾就不問；勾回來馬上列出來', eq(sw, [4, 3, 1, 0]) && sv === 'f,h,u,v' && n5 === n4 && v1 && eq(v1.rows, ['9124長線翻多']), { sw, sv, n4, n5, v1 });
  await T.ctx.close();
  // ===== 9. 預估名單：12:00 跳整份，之後有變動才跳 =====
  const R = (c, m, was, need, vol) => [c, '測試' + c, 100, 1.2, vol === undefined ? 3000 : vol, 3000, m, 0, m, was, need === undefined ? null : need, need === undefined ? 95 : null, 'x'], base = [R('9101', 1, 1), R('9102', 1, 0), R('9103', 1, 0, undefined, 200), R('9104', 1, 0, 101.5), R('9105', -1, 1), R('9106', -1, 0, 98)];
  const E = await open({ time: '11:59:20', pops: [PR('9121', 'f', '09:20:00')] }); E.st.est = base;
  const ep = () => E.page.evaluate(() => { const e = document.getElementById('spkEpop'); return e ? { rows: [...e.querySelectorAll('.spx-r')].map((x) => x.dataset.spxCode + x.querySelector('.spx-k').textContent), text: e.innerText.replace(/\s+/g, ' ') } : null; });
  const jump = async (t) => { await E.page.clock.setFixedTime(new Date(DATE + 'T' + t + '+08:00')); E.st.asOf = t; await E.page.evaluate(() => { SLV.at = 0; estKick(); }); for (let i = 0; i < 20 && (await E.page.evaluate(() => !!SLV.job)); i++) await E.page.waitForTimeout(50); await E.page.evaluate(() => estKick()); };
  await E.go(20); const e0 = [await ep(), E.st.estAsked]; await E.go(25); let e1 = null; for (let i = 0; i < 8 && !e1; i++){ await E.go(5); e1 = await ep(); }
  check('12:00 以前不跳也不去問；一到 12:00 跳整份：只列照現在價格會上榜的（量不到 500 張、差一點的不列），新進在前面', e0[0] === null && e0[1] === 0 && e1 && eq(e1.rows, ['9102新進', '9101續榜']) && /預估名單 12:00/.test(e1.text) && /連三買 2（新進 1）/.test(e1.text) && /連三賣 1（新進 0）/.test(e1.text), { e0, e1 });
  if (SHOTS) await E.page.screenshot({ path: SHOTS + '/est.png' });
  // 小一點的螢幕（1366）預設位置會疊在一起：兩個都要看得到——盤中選股最新那一列、它的 ✕，預估名單整個
  const ov = () => E.page.evaluate(() => { const F = document.getElementById('spkFpop'), P = document.getElementById('spkEpop'); if (!F || !P) return { no: [!!F, !!P] }; const on = (x, e) => { const r = x.getBoundingClientRect(), t = document.elementFromPoint(r.left + Math.min(20, r.width / 2), r.top + r.height / 2); return !!t && e.contains(t); }; return { row: on(F.querySelector('.spx-r .spx-n'), F), x: on(F.querySelector('.pk-alert-close'), F), est: on(P.querySelector('.pk-alert-head'), P) && on(P.querySelector('.pk-alert-close'), P) && on(P.querySelector('.spx-r .spx-n'), P) }; }), good = { row: true, x: true, est: true };
  await E.page.setViewportSize({ width: 1366, height: 768 }); const o1 = await ov(); await E.page.locator('#spkFpop .pk-alert-close').click(); const o2 = [(await E.fpop()) === null, (await ep()) !== null]; E.st.pops.unshift(PR('9122', 'h', E.st.asOf)); await E.ftill('9122'); const o3 = await ov(); if (SHOTS) await E.page.screenshot({ path: SHOTS + '/fpop_est.png' });
  check('預估名單跟盤中選股疊在一起：兩個都看得到；盤中選股按 ✕ 預估名單還在，再跳出來也不會把預估名單整個蓋掉', eq(o1, good) && eq(o2, [true, true]) && eq(o3, good), { o1, o2, o3 }); await E.page.setViewportSize({ width: 1536, height: 900 });
  await E.page.locator('#spkEpop [data-est-side="s"]').click(); const e2 = await ep(); await E.page.locator('#spkEpop .pk-alert-close').click();
  await jump('12:30:05'); const e3 = [await ep(), await E.page.evaluate(() => JSON.parse(localStorage.getItem('spkEst')).s)];
  check('可以切連三賣；✕ 收掉；12:30 名單沒有變就不跳', e2 && eq(e2.rows, ['9105續榜']) && e3[0] === null && e3[1] === '12:30', { e2, e3 });
  E.st.est = base.slice(0, 1).concat([R('9107', 1, 0)], base.slice(2)); await jump('13:00:05'); const e4 = await ep();
  check('13:00 有變動：再跳一次，剛加入的排最前面，也寫掉出去的是哪幾檔', e4 && eq(e4.rows, ['9107剛加入', '9101續榜']) && /跟 12:30 比：多 1 檔、少 1 檔（9102 測試9102）/.test(e4.text), e4);
  await E.page.locator('#spkEpop [data-est-all]').click(); await E.page.waitForTimeout(200);
  const tb = await E.page.evaluate(() => { const q = (x) => document.querySelector(x), t = q('#spkList table.slv'); return { rows: t && [...t.querySelectorAll('tr[data-spk-code]')].map((x) => x.dataset.spkCode), g: t && [...t.querySelectorAll('tr.slv-g')].map((x) => x.textContent), th: t && t.querySelectorAll('th').length, td: t && t.querySelector('tr[data-spk-code]').children.length, head: q('#spkSel').innerText.replace(/\s+/g, ' '), on: q('[data-slv-open]').classList.contains('on'), o2: q('[data-twk-open]').classList.contains('on'), key: t && [...t.querySelectorAll('td.slv-k')].map((x) => x.textContent) }; });
  check('按「看整份」：下面換成預估名單，三段分開（會上榜／量不到／差一點），寫關鍵價；上榜次數那顆沒亮', eq(tb.rows, ['9107', '9101', '9103', '9104']) && tb.g.length === 3 && /會上榜　2 檔/.test(tb.g[0]) && /還不到 500 張　1 檔/.test(tb.g[1]) && tb.th === tb.td && tb.th >= 19 && tb.on && !tb.o2 && /有 2 檔會上榜（新進 1、續榜 1）/.test(tb.head) && /跌破 95(\.0+)? 掉出去 ?5\.0%/.test(tb.key[0]) && /高過 101\.5\d* 就上榜 ?1\.5%/.test(tb.key[3]), tb);
  if (SHOTS) await E.page.screenshot({ path: SHOTS + '/est2.png' });
  const tc = await E.page.evaluate(() => { const L = () => [...document.querySelectorAll('#spkList table.slv tr[data-spk-code]')].map((x) => x.dataset.spkCode); document.querySelector('[data-slv-sort="code"]').click(); const a = L(); document.querySelector('[data-slv-cat="4"]').click(); const b = L(); document.querySelector('[data-slv-cat="0"]').click(); document.querySelector('[data-twk-x]').click(); return { a, b, off: !!document.querySelector('#spkList table.slv'), tw: SPK.tw }; });
  check('點表頭在每一段裡面排序、可以只看一類、「關閉預估」回到原本的名單', eq(tc.a, ['9101', '9107', '9103', '9104']) && eq(tc.b, []) && !tc.off && tc.tw === false, tc);
  await E.page.reload({ waitUntil: 'domcontentloaded' }); await E.page.waitForTimeout(2500); await E.page.evaluate(() => { SLV.at = 0; estKick(); }); await E.page.waitForTimeout(500);
  check('重新整理：同一個時間點不會再跳一次', (await ep()) === null && (await E.page.evaluate(() => SPK.on)), await ep()); await E.ctx.close();
  }
  if (PART === 'c' || PART === 'all'){
  // ===== 10. 首頁、看盤版面 =====
  const H = await open({ path: '/', pops: [PR('9121', 'f', '09:20:00'), PR('9124', 'v', '09:10:00')] }); for (let i = 0; i < 8 && !(await H.fpop()); i++) await H.go(2);
  const h1 = await H.fpop(); if (SHOTS) await H.page.screenshot({ path: SHOTS + '/fpop_home.png' });
  await H.page.locator('#spkFpop [data-fpp-code="9121"] .spx-n').click(); await H.go(2); const h2 = await H.page.evaluate(() => { const b = document.getElementById('xqBoard'); return b && !b.hidden && xqb ? { c: xqb.panes[xqb.active].code, tf: xqb.panes[xqb.active].tf } : null; });
  check('電腦首頁也跳，多一顆「首頁不跳」；點一檔開 K 線圖（5 分）', h1 && eq(h1.rows, ['9121焦點', '9124長線翻多']) && h1.nohome && h2 && h2.c === '9121' && h2.tf === 'm5', { h1, h2 });
  H.st.pops.unshift(PR('9122', 'h', H.st.asOf)); const h3 = await H.ftill('9122'), h4 = await H.page.evaluate(() => { const e = document.getElementById('spkFpop'), r = e.getBoundingClientRect(); return [[0.3, 0.1], [0.5, 0.5], [0.8, 0.9]].every(([x, y]) => e.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height * y))); }); if (SHOTS) await H.page.screenshot({ path: SHOTS + '/fpop_board.png' });
  await H.page.locator('#spkFpop [data-fpp-code="9122"] .spx-n').click(); await H.go(2);
  check('看盤版面開著也跳、沒有被蓋住；點一檔換選中的那一格', h3 && h3.rows[0] === '9122高危' && h4 && (await H.page.evaluate(() => xqb.panes[xqb.active].code)) === '9122', { h3, h4 });
  await H.page.locator('#spkFpop [data-fpp-nohome]').click(); const ht = await H.toast(), h5 = await H.fpop(), ha = H.st.popAsked; H.st.pops.unshift(PR('9123', 'u', H.st.asOf)); await H.go(25);
  check('按「首頁不跳」：收起來、講去哪裡打開、之後不問也不跳', h5 === null && /選股頁右上角「選項」/.test(ht) && H.st.popAsked === ha && (await H.fpop()) === null, { ht, n: H.st.popAsked - ha });
  await H.page.evaluate(() => closeXqBoard()); await H.page.waitForTimeout(300); await H.go(1); await H.page.evaluate(() => spkOpen()); const h6 = await H.ftill('9123'), h7 = await H.page.evaluate(() => document.querySelector('[data-fpp-home]').checked);
  await H.page.evaluate(() => spkClose()); await H.go(2); const h8 = await H.fpop();
  check('選股頁一定會跳（選項裡「首頁也跳」沒勾）；回首頁就收掉', h6 && h6.rows.length === 4 && h7 === false && h8 === null, { h6, h7, h8 }); await H.ctx.close();
  const kn = (a, n) => { a[1] = n; return a; }, W = await open({ path: '/', pops: [kn(PR('9122', 'u', '10:00:00', { on: 0, now: 1085, chg: 9.98 }), '測創-KY'), kn(PR('9123', 'v', '09:58:00', { on: 0, now: 98.7 }), '測試光電科技'), kn(PR('9124', 'h', '09:50:00', { on: 0 }), '測試半導體'), kn(PR('9121', 'f', '09:20:00'), '測試電子')] }); await W.page.setViewportSize({ width: 1366, height: 768 }); for (let i = 0; i < 8 && !(await W.fpop()); i++) await W.go(2);
  const w1 = await W.page.evaluate(() => { const e = document.getElementById('spkFpop'), q = (x) => e.querySelector(x).getBoundingClientRect(), r = e.getBoundingClientRect(), c = q('.pk-alert-ctl'), h = q('.pk-alert-head'); return { row: c.top - h.top, right: r.right - c.right, cut: [...e.querySelectorAll('.spx-n')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent) }; });
  check('首頁四種都有的時候：✕ 還是在右上角、不會掉到下一行；寫「現在不符合了」的那幾列，名字也看得到全部', w1.row < 10 && w1.right < 24 && eq(w1.cut, []), w1); await W.ctx.close();
  // ===== 11. 手機、iPad 不問；404、關掉的時候不一直問 =====
  const ph = []; for (const d of ['iPhone 13', 'iPad Pro 11 landscape']){ const M = await open({ phone: d, path: '/', pops: [PR('9121', 'f', '09:20:00')] }); await M.go(14); await M.go(12); ph.push(M.st.popAsked, await M.fpop()); await M.ctx.close(); }
  check('手機、iPad：不問也不跳', eq(ph, [0, null, 0, null]), ph);
  const no = []; for (const m of ['404', 'off']){ const N = await open({ pop: m }); await N.go(30); await N.go(30); no.push(N.st.popAsked, await N.fpop()); N.st.pop = 'ok'; N.st.pops = [PR('9121', 'f', '09:20:00')]; await N.go(70); no.push(!!(await N.ftill('9121'))); await N.ctx.close(); }
  check('後端還沒有（404）、關掉（off）：不壞、兩分鐘才再問一次，好了自己跳', eq(no, [1, null, true, 1, null, true]), no);
  // ===== 12. 盤外 =====
  const Z = await open({ time: '14:30:00', pops: [PR('9121', 'f', '09:20:00')] }); await Z.go(25); const z0 = [Z.st.popAsked, await Z.fpop()]; await Z.page.locator('[data-spx-opt]').click(); await Z.page.locator('[data-fpp-see]').click(); await Z.page.waitForTimeout(300); await Z.go(1);
  const z1 = await Z.fpop(); await Z.go(25); const z2 = Z.st.popAsked; await Z.page.locator('#spkFpop .pk-alert-close').click(); await Z.go(6);
  check('收盤後不問也不跳；按「看今天跳過的」才問一次、整份打開；✕ 收掉', eq(z0, [0, null]) && z1 && eq(z1.rows, ['9121焦點']) && z2 === 1 && (await Z.fpop()) === null, { z0, z1, z2 });
  await Z.go(65); const z3 = Z.st.popAsked; await Z.page.evaluate(() => { localStorage.removeItem('spkFpopX'); fppSee(); spkClose(); }); await Z.page.waitForTimeout(400); await Z.go(6); check('按了「看今天跳過的」馬上回首頁：首頁不會冒出來', Z.st.popAsked === z3 + 1 && (await Z.fpop()) === null, await Z.fpop()); await Z.page.evaluate(() => spkOpen()); await Z.go(1);
  Z.st.pop = 'none'; await Z.go(65); await Z.page.locator('[data-spx-opt]').click(); await Z.page.locator('[data-fpp-see]').click(); await Z.page.waitForTimeout(300); await Z.go(1); check('今天沒有的時候：小提示「今天還沒有」', /今天還沒有/.test(await Z.toast()) && (await Z.fpop()) === null, await Z.toast()); await Z.ctx.close();
  const Y = await open({ day: '2026-12-19', pops: [PR('9121', 'f', '09:20:00')] }); await Y.go(12); const y0 = Y.st.popAsked; await Y.page.locator('[data-spx-opt]').click(); await Y.page.locator('[data-fpp-see]').click(); await Y.page.waitForTimeout(300); await Y.go(1); const y1 = await Y.fpop();
  check('週末：不自己問；按了列最近一個交易日的，標題寫日期', y0 === 0 && y1 && y1.rows.length === 1 && /盤中選股 12\/17/.test(y1.head), { y0, y1 }); await Y.ctx.close();
  const V = await open({ time: '13:34:20', pops: [PR('9121', 'f', '09:20:00')] }); const vv = await V.ftill('9121'); await V.go(60); const v0 = V.st.popAsked; await V.go(40); const v2 = await V.fpop(); check('13:35 以後不再問，已經在畫面上的留著', vv && V.st.popAsked === v0 && v2 && v2.rows.length === 1, { v0, n: V.st.popAsked, v2 });
  await V.page.locator('#spkFpop .pk-alert-close').click(); const v3 = await V.fpop(); await V.page.locator('[data-spx-opt]').click(); await V.page.locator('[data-fpp-see]').click(); await V.page.waitForTimeout(300); await V.go(1); const v4 = await V.fpop();
  await V.page.clock.fastForward(11 * 3600e3); await V.go(6); const v5 = await V.fpop(); await V.page.clock.fastForward(8 * 3600e3 + 25 * 60e3); await V.go(12); const v6 = await V.fpop();   // 隔天 09:0x，後端先回昨天的
  V.st.popDate = '2026-12-18'; V.st.asOf = '09:04:00'; V.st.pops = [PR('9121', 'f', '09:03:00')]; const v7 = await V.ftill('9121');
  check('網頁開過夜：半夜換日就收掉，隔天後端還是昨天那份時不跳；今天的一到就跳（昨天按過 ✕ 的那一檔也跳）', v3 === null && v4 && v5 === null && v6 === null && v7 && eq(v7.rows, ['9121焦點']) && v7.t[0] === '09:03:00', { v3, v4, v5, v6, v7, d: await V.page.evaluate(() => new Date().toString()) });
  await V.page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('滿了'); }; }); await V.page.locator('#spkFpop .pk-alert-close').click(); const v8 = await V.fpop(); await V.go(12); const v9 = await V.fpop(); V.st.pops.unshift(PR('9122', 'u', V.st.asOf)); const va = await V.ftill('9122');
  check('瀏覽器存不進去（空間滿了）：✕ 還是收得掉，有新的才再跳', v8 === null && v9 === null && va && va.rows.length === 2, { v8, v9, va }); await V.ctx.close();
  // ===== 13. 選股頁的紅線、綠線那幾顆：盤中是今天的 =====
  const fl = { '2026-12-17': { phase: 'intraday', rows: [FS('9101', 'firstUp', 'live'), FS('9102', 'firstUp', 'gone'), FS('9103', 'flipUp', 'live'), FS('9104', 'firstDn', 'live')] }, '2026-12-16': { phase: 'confirmed', rows: [FS('9110', 'firstUp', 'confirmed', { closePrice: 90 }), FS('9111', 'flipUp', 'confirmed', { closePrice: 90 })] } };
  fl['2026-12-17'].phase = 'pre'; const R2 = await open({ fl });
  const red = (n, s) => R2.page.evaluate(([n, s]) => spkIn(() => { const o = spkBuild(s || 'b').by[n]; return { c: o && o.m ? [...o.m.keys()] : null, tip: o ? o.tip : '' }; }), [n, s]);
  for (let i = 0; i < 12 && !(await R2.page.evaluate(() => !!(STK.a.fl.rows && STK.i.fl.rows && STK.a.models && BND.now && STK.a.chips))); i++) await R2.go(3);
  const r0 = await red('紅線・首次天燈'); R2.st.fl['2026-12-17'].phase = 'intraday'; await R2.page.evaluate(() => { STK.i.fl.at = 0; }); for (let i = 0; i < 8 && !(await R2.page.evaluate(() => STK.i.fl.date === '2026-12-17')); i++) await R2.go(3);
  const r1 = await red('紅線・首次天燈'), r2 = await red('紅線・長線翻多'), r3 = await red('綠線・首次地燈', 's');
  check('盤中：今天那份還沒到先列前一個交易日的；到了就換成今天、現在還在的，說明寫盤中即時、收盤才算數', eq(r0.c, ['9110']) && eq(r1.c, ['9101']) && eq(r2.c, ['9103']) && eq(r3.c, ['9104']) && /盤中即時.*收盤才算數，約一半/.test(r1.tip), { r0, r1, r2, r3 });
  const r4 = await R2.page.evaluate(() => { SPK.sel.b = ['紅線・首次天燈']; spkRender(); const r = SPK.rows[0], sv = [STK.min, STK.cdays, STK.cpct], a = (() => { STK.min = 1; STK.cdays = STK.cpct = 0; try { return stkBuild('a', 'b').hits; } finally { [STK.min, STK.cdays, STK.cpct] = sv; } })(), x = { c: SPK.rows.map((y) => y.code), px: r && r.price, pd: r && r.pd, st: ['9101', '9110'].map((c) => { const h = a.get(c); return !!h && h.names.includes('紅線・首次天燈'); }), d: STK.a.fl.date }; SPK.asof = 'cd'; SPK.asT = '2026-12-16'; return x; });
  check('名單的價是現價、日期是今天；看盤版面的盤後選股統計還是收盤後那份（沒有被動到）', eq(r4.c, ['9101']) && r4.px === 100 && r4.pd === DATE && eq(r4.st, [false, true]) && r4.d === '2026-12-16', r4);
  await R2.page.evaluate(() => sppLoad('2026-12-16', false)); await R2.go(3); const r5 = await red('紅線・首次天燈'); check('看「前一天」：照舊是前一個交易日收盤的', eq(r5.c, ['9110']), r5);
  await R2.page.evaluate(() => { SPK.asof = 'day'; }); const k0 = R2.st.flAsked; await R2.go(60); const k1 = R2.st.flAsked - k0; check('今天那份 20 秒上下問一次', k1 >= 2 && k1 <= 5, k1);
  // 看盤版面蓋在選股頁上面（在選股頁點別的提醒視窗裡的股票就會這樣）
  R2.st.pops = [PR('9122', 'h', '09:50:10')]; await R2.ftill('9122'); await R2.page.evaluate(() => openStockChart('9130', '測試9130', 'm5')); await R2.go(3); const s0 = await R2.page.evaluate(() => ({ on: SPK.on, b: !document.getElementById('xqBoard').hidden, c: SPK.code }));
  await R2.page.locator('#spkFpop [data-fpp-code="9122"] .spx-n').click(); await R2.go(2); const s1 = await R2.page.evaluate(() => ({ b: xqb.panes[xqb.active].code, tf: xqb.panes[xqb.active].tf, c: SPK.code }));
  check('看盤版面蓋在選股頁上面時點一檔：換看得到的那一格，不是換底下的', s0.on && s0.b && s1.b === '9122' && s1.tf === 'm5' && s1.c === s0.c, { s0, s1 });
  await R2.page.evaluate(() => { xqb.qtab = 'sta'; STK.side = 'b'; STK.sts = 'n'; xqbRenderQuote(); }); await R2.go(26); await R2.page.evaluate(() => xqbRenderQuote()); await R2.go(1);
  const s2 = await R2.page.evaluate(() => { const C = STS.bc.b && STS.bc.b.C; return C ? ['紅線・首次天燈', '紅線・長線翻多'].map((n) => C.L.d.filter((o) => o.n === n).map((o) => [...o.m.keys()].join())[0]) : null; }), s3 = await red('紅線・首次天燈');
  check('這時候看盤版面的「多方統計」照舊算收盤後的紅線；選股頁自己還是今天的', eq(s2, ['9110', '9111']) && eq(s3.c, ['9101']), { s2, s3 }); await R2.ctx.close();
  }
  check('全程沒有網頁錯誤', !errs.length, errs.slice(0, 4));
  await browser.close();
  const bad = results.filter((x) => !x).length; console.log('\n' + (bad ? bad + ' 項失敗' : '全部通過') + '（' + results.length + ' 項）'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
