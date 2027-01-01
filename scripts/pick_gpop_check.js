// 「隔日沖賣壓」跳窗（gpp…、#spkGpop）的本機檢查（2026-12-31 使用者：「隔天盤中去追蹤這隔日沖的是不是有賣壓，要跳出警示」「單獨的跳出來，不要跟別的訊號混在一起」）。
// 資料全部是這支自己編的（代號 91xx），日期固定 2026-12-17（四），沒擋到的請求一律不送到正式站。
// 該列哪幾筆、什麼順序、寫什麼數字：都由這支照規格另外算（want…），不呼叫網頁的函式。
// 分段（PART=a／b／t／c／d／p／e／s／w，一段一分鐘內；可以寫好幾個，例如 PART=ab）：
//   a 電腦選股頁：內定就是打開（盤前名單一來就開著）、按 ✕ 才關、新的在最上面、✕ 之後有新的再跳、重新整理、換日
//   b 後端關著／沒有這個功能／剛開機／名單還沒來／斷線／數字停住，隔佔比下拉、選項
//   t 多久問一次（盤前、9:00～9:30、之後、盤後、背景、星期六）、Worker 轉去哪裡、快取幾秒
//   c 電腦首頁、看盤版面：也跳、首頁不跳的開關、點一檔開 5 分K、拖了拉了記得住、別的跳窗不混在一起
//   d 手機：首頁就跳、點一檔開個股頁收成一行、點開、✕、全螢幕、橫向、字和按鈕的大小
//   p 手機選股頁（「⋯」裡的選項）、看盤版面、橫著拿
//   e iPad：首頁、選股頁、看盤版面
//   s 捲到下面看的時候有新警示（電腦、手機）：不可以被拉回最上面
//   w 視窗：每一種寬度股名和代號都看得完整、手機和 iPad 拉高拉矮、轉方向和縮小瀏覽器、放大時按 ✕、預設位置、窄手機的那一小條
// 跑法：node build/assemble.js && node scripts/pick_gpop_check.js      SHOTS=/某個資料夾（留截圖）
'use strict';
require('./lib/net_guard');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', PREV = '2026-12-16', SHOTS = process.env.SHOTS || '', PART = process.env.PART || 'all', t00 = Date.now();
const DEV = { phone: 'iPhone 13', phoneL: 'iPhone 13 landscape', ipadL: 'iPad Pro 11 landscape', ipadP: 'iPad Pro 11' };
const results = [], eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 1400))); }

// ---- 假資料 ----
const F = ['code', 'name', 'kind', 'time', 'late', 'price', 'on'], WF = ['code', 'name', 'pct', 'net', 'vol0', 'lock', 'price', 'chg', 'open', 'ochg', 'oc', 'sold', 'bought', 'live'];
const KN = { c: '翻黑', a: '開高走低', b: '大單在倒' }, r2 = (v) => Math.round(v * 100) / 100, pc = (a, b) => r2((a / b - 1) * 100);
// 今天盯的：[代號, 隔佔比, 手上幾張, 昨收, 開盤, 現在, 大單賣]。昨收、開盤、現在是錢，漲跌幅由這支自己算
const LIST = [['9101', 34.2, 5210, 100, 104, 103, 900], ['9102', 26.4, 1234, 50, 51.5, 50.8, 300], ['9103', 23.1, 2345, 200, 207, 205, null], ['9104', 18.8, 876, 80, 79, 79.5, 120], ['9105', 12.3, 3456, 30, 30.9, 30.5, 1800], ['9106', 9.4, 640, 40, 41, 41, 0], ['9107', 6.2, 410, 60, 60, 60.5, 10]];
const nm = (c) => '測試' + c, W = (o) => LIST.map((x) => { const [c, p, n, ref, op, px, so] = Object.assign([...x], (o || {})[x[0]] || {}); return px === null ? [c, nm(c), p, n, 9000, 0, null, null, null, null, null, null, null, 1] : [c, nm(c), p, n, 9000, 0, px, pc(px, ref), op, pc(op, ref), pc(px, op), so, so === null ? null : 50, 1]; });
const R = (code, kind, time, o) => { o = Object.assign({ late: 0, on: 1, price: 100 }, o); return [code, nm(code), kind, time, o.late, o.price, o.on]; };
const PRE = Object.fromEntries(LIST.map((x) => [x[0], { 5: null }]));   // 盤前：還沒成交
const RUL = { up: 2, fall: 1, dump: 50 }, comma = (v) => String(v).replace(/\B(?=(\d{3})+$)/g, ',');
const wantSort = (rows) => rows.slice().sort((x, y) => (x[3] < y[3] ? 1 : x[3] > y[3] ? -1 : 'cab'.indexOf(x[2]) - 'cab'.indexOf(y[2]) || (x[0] < y[0] ? -1 : 1))).map((x) => x[0] + KN[x[2]]);   // 新的在上；同一秒：翻黑、開高走低、大單在倒
const wantSmall = (c) => { const x = LIST.find((y) => y[0] === c), so = x[6]; return '隔佔比 ' + Math.floor(x[1]) + '%・手上 ' + comma(x[2]) + ' 張・' + (so === null ? '沒有逐筆，看不到大單' : '大單已賣 ' + comma(so) + ' 張（約 ' + Math.round(so / x[2] * 100) + '%）'); };
const CODES = Array.from({ length: 40 }, (_, i) => String(9101 + i)), BM_F = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'];
const bar = (d, i) => ({ ts: d + 'T' + String(9 + Math.floor(i / 12)).padStart(2, '0') + ':' + String(i * 5 % 60).padStart(2, '0') + ':00+08:00', open: 100 + i / 10, high: 101 + i / 10, low: 99 + i / 10, close: 100.5 + i / 10, volume: 100 + i });
const DAY = Array.from({ length: 200 }, (_, i) => ({ ts: new Date(Date.UTC(2026, 11, 16) - (199 - i) * 864e5).toISOString().slice(0, 10) + 'T00:00:00+00:00', open: 90 + i / 30, high: 92 + i / 30, low: 89 + i / 30, close: 91 + i / 30, volume: 2000 }));
const API = {
  '/api/gap-pops': (s) => (s.gp === 'ok' ? { status: 'ok', date: s.day, from: s.from, live: true, asOf: !s.watch.length || s.asOf < '09:00:00' ? null : s.stop || s.asOf, since: '09:00:02', rules: RUL, fields: F, rows: s.rows, wfields: WF, watch: s.watch, note: '' }
    : { status: s.gp, date: s.gp === 'off' ? null : s.day, from: s.gp === 'none' ? PREV : null, live: false, asOf: null, since: null, rules: RUL, fields: F, rows: [], wfields: WF, watch: [], note: '' }),
  '/api/pick-pops': (s) => ({ status: 'ok', date: DATE, live: true, asOf: s.asOf, since: '09:00:05', fields: ['code', 'name', 'kind', 'time', 'late', 'price', 'on', 'now', 'chg', 'vol', 'turn', 'vol1', 'chg1'], rows: s.pops }),
  '/api/broker-main': () => ({ status: 'ok', date: PREV, updated: PREV + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: BM_F, rows: Object.fromEntries(CODES.map((c, i) => [c, [nm(c), 4, 200 + i, 900, 1500, 2500, 5, 5, 5, 4000, 20000, 40000, 80000, 4000, 100000, 100, 3]])) }),
  '/api/band-board': (s) => ({ status: 'ok', date: DATE, live: true, session: true, asOf: s.asOf, marketAsOf: s.asOf, fields: ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'], rows: CODES.map((c, i) => [c, nm(c), 100, 3 - i / 10, 9000, 9000, 1.5, 3, 2, 0.2, 1, 0, 5, 0, 3000, 0]) }),
  '/api/stock-models': () => ({ status: 'ok', asOf: PREV, coverage: { instLast: PREV }, mrl: null, models: [] }),
  '/api/bars5range/': () => ({ status: 'ok', bars: ['2026-12-15', PREV].flatMap((d) => Array.from({ length: 54 }, (_, i) => bar(d, i))) }), '/api/bars1d/': () => ({ status: 'ok', bars: DAY }), '/api/bars/': () => ({ status: 'ok', bars: Array.from({ length: 12 }, (_, i) => bar(DATE, i)) })
};
const STUB = '<!doctype html><meta charset="utf-8"><title>圖</title><body style="margin:0;background:#fff;font:16px sans-serif"><script>var q = new URLSearchParams(location.search); function openStockChart(c, n, tf){ try { parent.T_ch = [c, tf]; } catch (_){} document.body.textContent = c + " " + (tf || ""); } if (q.get("chart")) openStockChart(q.get("chart"), "", q.get("tf")); function chartStateForParent(){ return parent.T_ch ? { code: parent.T_ch[0], tf: parent.T_ch[1], n: 9 } : null; }</scr' + 'ipt>';
let html = '', browser = null; const errs = [];
// 開一頁。k＝DEV 的鍵或 'pc'。o：path、time、day、rows、watch、gp（ok／none／warming／off／404／500／down）、seed、chart（真的畫 K 線，不用假圖）
async function open(k, o){
  o = o || {};
  const s = { asOf: o.time || '09:05:00', day: o.date || DATE, from: PREV, rows: o.rows || [], watch: o.watch || W(), gp: o.gp || 'ok', stop: '', pops: o.pops || [], ask: [], q: [], errs: [] };
  const dv = k === 'pc' ? { viewport: { width: 1536, height: 900 }, deviceScaleFactor: 1 } : Object.assign({}, devices[DEV[k]], SHOTS ? {} : { deviceScaleFactor: 1 }); delete dv.defaultBrowserType;
  const ctx = await browser.newContext(Object.assign({ timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, dv)), page = await ctx.newPage();
  const hook = (p) => p.on('pageerror', (e) => { s.errs.push(String(e).slice(0, 240)); errs.push(k + ' ' + String(e).slice(0, 240)); }); hook(page);
  await ctx.addInitScript((kv) => { try { if (!localStorage.getItem('T_s')) Object.keys(kv).forEach((x) => localStorage.setItem(x, kv[x])); localStorage.setItem('T_s', '1'); } catch (_){} }, Object.assign({}, o.seed));
  await page.clock.install({ time: new Date((o.day || DATE) + 'T' + s.asOf + '+08:00') });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url()); if (u.origin !== O) return r.fulfill({ status: 204, body: '' });
    if (u.pathname === '/api/gap-pops'){ s.ask.push(s.asOf); if (s.gp === '404' || s.gp === '500') return r.fulfill({ status: +s.gp, body: 'no' }); if (s.gp === 'down') return r.abort(); }
    const f = Object.keys(API).find((x) => u.pathname.startsWith(x)); if (f || u.pathname.startsWith('/api/')){ s.q.push(u.pathname); return r.fulfill({ contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(f ? API[f](s, u) : {}) }); }
    return r.fulfill({ contentType: 'text/html; charset=utf-8', body: !o.chart && /[?&](chart|embed|compact)=/.test(u.search) ? STUB : html });
  });
  const css = (p) => p.addStyleTag({ content: '#remindModal,.launch-alert,.pk-alert:not(#spkXpop):not(#spkEpop):not(#spkFpop):not(#spkGpop){display:none !important}' });
  await page.goto(O + (o.path || '/pick'), { waitUntil: 'domcontentloaded' }); await css(page);
  const ev = (f, a) => page.evaluate(f, a), p2 = (v) => String(v).padStart(2, '0');
  let T = s.asOf.split(':').reduce((a, x) => a * 60 + +x, 0);
  const go = async (sec) => { T += sec; const t = Math.floor(T); s.asOf = p2(Math.floor(t / 3600)) + ':' + p2(Math.floor(t / 60) % 60) + ':' + p2(t % 60); await page.clock.runFor(sec * 1000); await page.waitForTimeout(60); await page.clock.runFor(60); await page.waitForTimeout(20); };
  const jump = async (t, day) => { T = t.split(':').reduce((a, x) => a * 60 + +x, 0); s.asOf = t; await page.clock.setSystemTime(new Date((day || DATE) + 'T' + t + '+08:00')); };   // 時鐘跳到這個時間
  const till = async (f, n, a) => { for (let i = 0; i < (n || 20); i++){ const v = await ev(f, a); if (v) return v; await go(1); } return ev(f, a); };
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/gp_' + k + '_' + name + '.png' }); };
  const pop = () => ev(() => { const e = document.getElementById('spkGpop'); if (!e) return null; const r = e.getBoundingClientRect(), T = (q, x) => ((x || e).querySelector(q) || { textContent: '' }).textContent, vis = (x) => !!x && x.getClientRects().length > 0 && getComputedStyle(x).visibility !== 'hidden';
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + 12);
    return { up: vis(e), one: e.classList.contains('gpp-1'), min: e.classList.contains('is-min'), top: !!top && e.contains(top), t: T('.gpp-t'), n: vis(e.querySelector('.gpp-n')) ? T('.gpp-n') : '', msg: T('.gpp-m'), warn: e.querySelector('.gpp-m').classList.contains('w'), none: T('.gpp-e'), s: T('.gpp-s'), pct: e.querySelector('select').value,
      rows: [...e.querySelectorAll('.gpp-r')].map((x) => x.dataset.gppCode + T('.k', x)), small: Object.fromEntries([...e.querySelectorAll('.gpp-r')].map((x) => [x.dataset.k, [...x.querySelectorAll('small > :not(.q)')].map((y) => y.textContent).join('')])), at: [...e.querySelectorAll('.gpp-r .t')].map((x) => x.textContent), fresh: [...e.querySelectorAll('.gpp-r.new')].map((x) => x.dataset.k), off: [...e.querySelectorAll('.gpp-r.off')].map((x) => x.dataset.k),
      w: T('.gpp-w'), watch: [...e.querySelectorAll('.gpp-l > [data-gpp-code]')].filter((x) => x.dataset.gppCode).map((x) => x.dataset.gppCode), box: [r.left, r.top, r.width, r.height].map(Math.round), text: e.textContent }; });
  const ptill = async (key, n) => { for (let i = 0; i < (n || 12); i++){ const p = await pop(); if (p && p.rows.includes(key)) return p; await go(1); } return pop(); };
  const tap = async (sel) => { const l = page.locator(sel).first(); if (k === 'pc') await l.click(); else await l.tap(); await go(0.3); };
  const drag = async (sel, dx, dy, at) => { const b = await page.locator(sel).first().boundingBox(), x = b.x + b.width * ((at && at[0]) || 0.3), y = b.y + b.height * ((at && at[1]) || 0.5);
    if (k === 'pc'){ const m = page.mouse; await m.move(x, y); await m.down(); await m.move(x + dx / 2, y + dy / 2); await m.move(x + dx, y + dy); await m.up(); await go(0.3); return; }
    const c = await ctx.newCDPSession(page), P = (a, b2) => [{ x: a, y: b2 }]; await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: P(x, y) }); for (let i = 1; i <= 6; i++){ await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: P(x + dx * i / 6, y + dy * i / 6) }); await page.clock.runFor(30); } await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await go(0.3); };
  const X = { k, s, ctx, page, ev, go, jump, till, shot, pop, ptill, tap, drag, reload: async () => { await page.reload({ waitUntil: 'domcontentloaded' }); await css(page); await go(2); }, done: async () => { const e = s.errs.slice(); await ctx.close(); return e; } };
  if (!o.path || o.path === '/pick') await till(() => typeof SPK !== 'undefined' && SPK.on, 20); else await till(() => typeof GPP !== 'undefined' && document.readyState !== 'loading', 20);
  return X;
}
const PARTS = {};
// ===== 分段 =====
const see = (X) => X.ev(() => { document.querySelector('[data-gpp-see]') ? document.querySelector('#spxMenu [data-gpp-see]').click() : 0; });   // 選項裡的「看隔日沖今天跳過的」
const X0 = (X) => X.ev(() => JSON.parse(localStorage.getItem('spkGpX') || 'null'));
const D0 = [R('9101', 'a', '09:04:41', { price: 102.9 }), R('9105', 'b', '09:03:12', { price: 30.6 }), R('9102', 'c', '09:03:12', { price: 49.9, on: 0 }), R('9103', 'a', '09:01:20', { price: 204.5, late: 1 }), R('9106', 'a', '09:01:20')];   // 9106 隔佔比 9.4%，內定（10%）不列
// 名字、代號、數字有沒有整個看得到：一個字一個字量，要在自己那一格裡面。長短都有（二～五個字、-KY）；張數五位數的也有
const LONG = { 9101: '測試', 9102: '測試乙', 9103: '測試電子', 9104: '測試電子五', 9105: '測試電子-KY' }, long = (L) => L.map((r) => (LONG[r[0]] ? [r[0], LONG[r[0]], ...r.slice(2)] : r)), BIG = { 9105: { 2: 23456, 6: 12345 }, 9101: { 5: 91.2 } };
const names = (X) => X.ev((N) => { const E = document.getElementById('spkGpop'), bad = [], n0 = E.querySelectorAll('.gpp-l > [data-gpp-code]:not(.hd)').length, seen = (b) => { const r = b.getBoundingClientRect(), o = []; const w = document.createTreeWalker(b, 4), g = document.createRange(); while (w.nextNode()) for (let i = 0; i < w.currentNode.length; i++){ g.setStart(w.currentNode, i); g.setEnd(w.currentNode, i + 1); const q = g.getBoundingClientRect(); if (q.width && q.left >= r.left - 0.6 && q.right <= r.right + 0.6 && q.top >= r.top - 3 && q.bottom <= r.bottom + 3) o.push(w.currentNode.data[i]); } return o.join('').replace(/\s/g, ''); };
  E.querySelectorAll('.gpp-l > div').forEach((x) => { const c = x.dataset.gppCode, vis = [...x.children].filter((y) => y.getClientRects().length && y.tagName !== 'SMALL'); if (!x.classList.contains('hd') && seen(x.querySelector('b')) !== N[c] + c) bad.push([c, seen(x.querySelector('b'))]); vis.forEach((y, i) => { const t = y.textContent.replace(/\s/g, ''); if (seen(y) !== t) bad.push([c, t, seen(y)]); vis.slice(i + 1).forEach((z) => { const a = y.getBoundingClientRect(), b = z.getBoundingClientRect(); if (a.right > b.left + 0.6 && a.left < b.right - 0.6 && a.bottom > b.top + 0.6 && a.top < b.bottom - 0.6) bad.push(['疊在一起', c, t, z.textContent]); }); }); });
  E.querySelectorAll('.gpp-r').forEach((x) => { const t = x.dataset.gppCode + N[x.dataset.gppCode]; if (seen(x.querySelector('.n')) !== t) bad.push(['警示', t, seen(x.querySelector('.n'))]); }); const sc = E.querySelector('.mt-scroll'); if (sc.scrollWidth > sc.clientWidth + 1) bad.push(['左右會捲', sc.scrollWidth, sc.clientWidth]); return { w: E.offsetWidth, n: n0, bad }; }, LONG);
const seeX = (X) => X.ev(() => { const e = document.getElementById('spkGpop'); if (!e) return null; const c = e.querySelector('.pk-alert-close').getBoundingClientRect(), t = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2), r = e.getBoundingClientRect(); return { x: !!t && !!t.closest('#spkGpop .pk-alert-close'), box: [r.left, r.top, r.width, r.height].map(Math.round), win: [innerWidth, innerHeight] }; });   // ✕ 按不按得到
const near = (a, b, d) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= (d || 2));
const over10 = (rows) => rows.filter((r) => LIST.find((x) => x[0] === r[0])[1] >= 10);

// ===== a. 電腦選股頁 =====
PARTS.a = async () => {
  const X = await open('pc', { time: '08:58:50', watch: W(PRE) }), { s } = X; await X.go(20);
  const a0 = await X.pop(); await X.shot('a_pre'); check('盤前名單一來，不用按，視窗就自己開著：說還沒開盤、列今天盯的 5 檔', s.ask.length >= 1 && a0 && a0.up && a0.top && /還沒開盤/.test(a0.msg) && !a0.rows.length && a0.watch.length === 5 && !(await X.ev(() => GPP.man)), { ask: s.ask, a0 });
  await X.tap('#spkGpop .pk-alert-close'); await X.go(6); const a00 = await X.pop(), k00 = await X0(X); await X.reload(); await X.go(10); check('盤前按 ✕：關掉，過幾秒、重新整理都不會自己又開', a00 === null && k00 && k00.d === DATE && eq(k00.k, []) && (await X.pop()) === null, [a00, k00, await X.pop()]);
  await X.ev(() => document.querySelector('[data-spk-tab="gap"]').click()); await X.go(1); await X.tap('#sptBody [data-gpp-see]'); await X.go(1); const a1 = await X.pop();
  check('按過 ✕ 還想看：「隔日沖」分頁的「⚡ 盤中警示」打得開，隔佔比 10% 以上的由大到小，還沒成交的不亂寫數字', a1 && a1.up && /還沒開盤/.test(a1.msg) && !a1.rows.length && eq(a1.watch, ['9101', '9102', '9103', '9104', '9105']) && /今天盯的 5 檔/.test(a1.w) && !/NaN|null|undefined|沒有逐筆/.test(a1.text), a1);
  await X.tap('#spkGpop .pk-alert-close'); check('按 ✕ 收起來', (await X.pop()) === null, await X.pop());
  s.watch = W(); await X.go(50); check('按過 ✕、9:00 開盤了還沒有警示：不會自己又開', s.asOf > '09:00:00' && (await X.pop()) === null, [s.asOf, await X.pop()]);
  // 第一筆
  const t1 = s.asOf; s.rows = [R('9105', 'b', t1, { price: 30.6 })]; const b1 = await X.ptill('9105大單在倒', 8), took = +s.asOf.slice(6) - +t1.slice(6);
  check('按過 ✕，第一個警示出現：8 秒內又自己跳出來，壓在最上面，黃底，時間、代號、哪一種、小字都對', b1 && b1.up && b1.top && eq(b1.rows, ['9105大單在倒']) && eq(b1.at, [t1]) && eq(b1.fresh, ['9105b']) && b1.small['9105b'] === wantSmall('9105') && (took + 60) % 60 <= 8, { b1, want: wantSmall('9105'), t1, now: s.asOf });
  check('寫「大單已賣」，沒有寫成「隔日沖已賣」；三句說明都在；沒有叫人買賣的話', /大單已賣/.test(b1.text) && !/隔日沖已賣|買進|放空|出場|停損|建議/.test(b1.text) && ['盤中看不到是哪一家分點在賣，已賣張數是用大單估的', '開高走低和翻黑，12 月測下來之後到收盤平均再跌約 3%；一般強勢股開高走低也會跌差不多，這是提醒不是保證', '大單在倒只當參考，沒開高的後面漲跌各半'].every((x) => b1.text.includes(x)), b1.text);
  const col = await X.ev(() => { const c = (q) => getComputedStyle(document.querySelector(q)).color; const e = document.querySelector('#spkGpop .gpp-l > [data-gpp-code="9101"]').children, g = (i) => getComputedStyle(e[i].className === 'up' || e[i].className === 'dn' ? e[i] : e[i]).color; return { up: [e[3].textContent, g(3)], dn: [e[5].textContent, g(5)] }; });
  const w9 = LIST[0]; check('今天盯的：現在、開盤、對開盤的漲跌幅跟自己算的一樣；漲紅、跌綠', col.up[0] === '+' + pc(w9[5], w9[3]).toFixed(2) + '%' && col.dn[0] === pc(w9[5], w9[4]).toFixed(2) + '%' && col.up[1] === 'rgb(220, 38, 38)' && col.dn[1] === 'rgb(21, 128, 61)', col);
  // 後面再來的
  const t2 = s.asOf; s.rows = [R('9101', 'a', t2, { price: 102.9 }), R('9104', 'b', t2, { price: 78.8 }), R('9102', 'c', t2, { price: 49.9 }), ...s.rows]; const b2 = await X.ptill('9102翻黑', 8);
  check('有新的排最上面；同一秒：翻黑、開高走低、大單在倒；翻黑是綠底粗字、開高走低橘、大單在倒灰', b2 && eq(b2.rows, wantSort(s.rows)) && b2.rows[0] === '9102翻黑' && eq(await X.ev(() => ['c', 'a', 'b'].map((k) => { const y = getComputedStyle(document.querySelector('#spkGpop .gpp-r .k.' + k)); return [y.backgroundColor, y.color]; })), [['rgb(21, 128, 61)', 'rgb(255, 255, 255)'], ['rgb(255, 237, 213)', 'rgb(194, 65, 12)'], ['rgb(229, 231, 235)', 'rgb(75, 85, 99)']]), { b2, want: wantSort(s.rows) });
  s.rows = s.rows.map((r) => (r[0] === '9102' ? R('9102', 'c', t2, { price: 49.9, on: 0 }) : r)); await X.go(11); const b3 = await X.pop();
  check('後來不符合了：留著、變淡、寫「現在不符合了」', b3.rows.length === 4 && eq(b3.off, ['9102c']) && b3.small['9102c'] === '現在不符合了・' + wantSmall('9102'), b3);
  const fit = await X.ev(() => { const e = document.getElementById('spkGpop'), r = e.getBoundingClientRect(); return { in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, cut: [...e.querySelectorAll('.gpp-r > *, .gpp-l > * > *')].filter((x) => x.getClientRects().length && x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent) }; });
  check('整個視窗在畫面裡、沒有字被切掉', fit.in && !fit.cut.length, fit); await X.shot('a');
  // ✕、再跳、重新整理
  await X.tap('#spkGpop .pk-alert-close'); await X.go(12); const c1 = await X.pop(), k1 = await X0(X); check('按 ✕：收起來，舊的不再跳，記住收到哪幾筆', c1 === null && k1 && k1.d === DATE && eq(k1.k.slice().sort(), s.rows.map((r) => r[0] + r[2]).sort()), { c1, k1 });
  const n0 = s.ask.length; await X.reload(); await X.go(12); check('重新整理：✕ 掉的不再跳，照樣在問', (await X.pop()) === null && s.ask.length > n0, [await X.pop(), s.ask.length, n0]);
  s.rows = [R('9106', 'c', s.asOf), ...s.rows]; await X.go(12); check('只多了隔佔比 9.4% 的一筆（沒到 10%）：不跳', (await X.pop()) === null, await X.pop());
  s.rows = [R('9103', 'a', s.asOf, { price: 204.9 }), ...s.rows]; const c2 = await X.ptill('9103開高走低', 8); check('有新的再跳：整份都列，新的在最上面', c2 && eq(c2.rows, wantSort(over10(s.rows))) && c2.rows[0] === '9103開高走低', { c2, want: wantSort(over10(s.rows)) });
  await X.reload(); const c3 = await X.ptill('9103開高走低', 8); check('沒按 ✕ 就重新整理：整份還在', c3 && c3.rows.length === over10(s.rows).length, c3);
  // 開兩個分頁：這一頁之前按過 ✕，又有新的跳出來，另一頁先按了 ✕ → 這一頁也要收掉、不能又跳
  await X.tap('#spkGpop .pk-alert-close'); s.rows = [R('9102', 'b', s.asOf), ...s.rows]; const h1 = await X.ptill('9102大單在倒', 8), pg2 = await X.ctx.newPage(); await pg2.route('**', (r) => r.fulfill({ contentType: 'text/html', body: '<p>另一頁</p>' })); await pg2.goto(new URL('/', X.page.url()).href);
  await pg2.evaluate((v) => localStorage.setItem('spkGpX', v), JSON.stringify({ d: DATE, k: s.rows.map((r) => r[0] + r[2]) })); await X.go(12); const h2 = await X.pop(); await pg2.evaluate(() => localStorage.removeItem('spkGpX')); await pg2.close(); await X.go(6);
  check('開兩個分頁：另一頁按了 ✕，這一頁跟著收掉、不會又跳', !!h1 && h1.rows[0] === '9102大單在倒' && h2 === null, [h1 && h1.rows, h2 && h2.rows]);
  // 盤後、換日
  await X.ev(() => { document.querySelector('#spkGpop .gpp-w').click(); }); await X.reload(); await X.ptill('9103開高走低', 8); const d0 = await X.pop(); check('「今天盯的」收起來，重新整理還是收著', !d0.watch.length && /點一下打開/.test(d0.w), d0.w);
  await X.jump('08:35:00', '2026-12-18'); s.day = '2026-12-18'; s.from = DATE; s.rows = []; s.watch = W(PRE); s.gp = 'none'; await X.go(6); const e0 = await X.pop();
  check('整晚沒關、隔天早上：昨天的不留在畫面上，也不自己跳', e0 === null && (await X.ev(() => GPP.data)) === null, e0);
  s.gp = 'ok'; const k0 = s.ask.length; for (let i = 0; i < 14; i++) await X.go(5); const e2 = await X.pop(), dn = await X.ev(() => GPP.data && GPP.data.date);
  check('隔天名單一來：又自己開著，列隔天要盯的，昨天的警示不在', !!d0 && s.ask.length > k0 && dn === '2026-12-18' && e2 && e2.up && !e2.rows.length && /還沒開盤/.test(e2.msg) && /今天盯的 5 檔/.test(e2.w), { n: s.ask.length - k0, dn, e2: e2 && e2.msg });
  await X.jump('09:00:30', '2026-12-18'); s.watch = W(); s.rows = [R('9101', 'a', '09:00:20')]; await X.go(6); const e1 = await X.pop(); check('隔天第一筆（跟昨天 ✕ 掉的同一檔、同一種）照樣排上來', e1 && eq(e1.rows, ['9101開高走低']), e1);
  const er = await X.done(); check('選股頁：沒有網頁錯誤', !er.length, er);
};

// ===== b. 各種狀態、斷線、多久問一次、選項 =====
PARTS.b = async () => {
  const SAY = [['off', '這個功能後端現在關著。'], ['404', '後端還沒有這個功能，更新好就會有。'], ['warming', '後端剛開機，名單還在讀，一兩分鐘就好。'], ['none', '12/16 的隔日沖名單還沒來，每 5 分鐘會再看一次。'], ['500', '讀不到，過一下會自己再試。']], bad = [];
  const X = await open('pc', { gp: 'off', time: '09:10:00' }), { s } = X; for (const [g, t] of SAY){ s.gp = g; await X.ev(() => { GPP.last = GPP.data = null; GPP.err = ''; }); await X.go(12); const q = await X.pop(); await see(X); await X.go(1.5); const p = await X.pop(); if (q || !p || p.msg !== t || p.rows.length || p.watch.length) bad.push([g, q, p && p.msg]); await X.tap('#spkGpop .pk-alert-close'); }
  check('後端關著、沒有這個功能、剛開機、名單還沒來、讀不到：都不自己跳；自己打開時各有一句白話', !bad.length, bad);
  s.gp = 'ok'; s.watch = []; await X.ev(() => { GPP.last = GPP.data = null; GPP.err = ''; }); await X.go(12); const q0 = await X.pop(); s.watch = W({ 9101: { 1: 8.1 }, 9102: { 1: 7 }, 9103: { 1: 6 }, 9104: { 1: 5.5 }, 9105: { 1: 5.2 } }); await X.go(12); const q1 = await X.pop(); s.watch = W(); await X.go(12); const q2 = await X.pop();
  check('今天沒有要盯的（名單是空的、或都不到選的 %）：不自己開；有要盯的、還沒有警示：自己開著，寫「到現在還沒有警示」', q0 === null && q1 === null && q2 && q2.up && !q2.rows.length && q2.watch.length === 5 && q2.none === '到現在還沒有警示，一出現就排在這裡。', [q0, q1, q2]); await X.tap('#spkGpop .pk-alert-close'); await X.ev(() => { localStorage.removeItem('spkGpX'); GPP.x = GPP.last = GPP.data = null; });
  s.watch = []; await see(X); await X.go(2); await X.go(60); const w0 = await X.pop(); s.watch = W({ 9101: { 1: 8.1 }, 9102: { 1: 7 }, 9103: { 1: 6 }, 9104: { 1: 5.5 }, 9105: { 1: 5.2 } }); await X.go(9); const w1 = await X.pop(); s.watch = W(); await X.go(9); const w2 = await X.pop();
  check('昨天沒有隔日沖的股票（後端這時候沒有時間，不可以說成後端沒進來）、隔佔比都不到 10%、還沒有警示：各有一句白話', w0.msg === '12/16 沒有隔佔比 5% 以上的股票，今天沒有要盯的。' && !w0.warn && w1.msg === '沒有隔佔比 10% 以上的。把上面的 % 調低，5% 以上有 7 檔。' && w2.msg === '' && w2.none === '到現在還沒有警示，一出現就排在這裡。', [w0.msg, w1.msg, w2.msg, w2.none]);
  s.rows = D0; const r0 = await X.ptill('9101開高走低', 8), at0 = Object.fromEntries(over10(D0).map((r) => [r[0] + r[2], r[4] ? '9:01 以前' : r[3]])), no9 = await X.ev(() => { const x = [...document.querySelectorAll('#spkGpop .gpp-l > [data-gpp-code="9103"] > *')]; return x[x.length - 2].textContent; });
  check('每一筆的時間、小字都對：打開以前就符合的寫「9:01 以前」；沒有逐筆的寫「看不到大單」，不可以當成賣 0 張', Object.keys(at0).every((k, i) => r0.small[k] === (k === '9102c' ? '現在不符合了・' : '') + wantSmall(k.slice(0, 4))) && r0.rows.every((k, i) => r0.at[i] === at0[k.slice(0, 4) + Object.keys(KN).find((z) => KN[z] === k.slice(4))]) && no9 === '—／2,345', { small: r0.small, at: r0.at, no9 });
  // 斷線、停住
  s.gp = 'down'; await X.go(20); const d1 = await X.pop(); await X.go(40); const d2 = await X.pop(); s.gp = 'ok'; await X.go(8); const d3 = await X.pop();
  check('網路斷了：原本的留著；超過 45 秒寫「數字停在幾點」，接上自己消失', d1.rows.length === 4 && !d1.warn && d2.rows.length === 4 && d2.warn && /^⚠ 數字停在 09:1\d:\d\d，/.test(d2.msg) && !d3.warn && d3.msg === '', [d1.msg, d2.msg, d3.msg]);
  s.stop = s.asOf; await X.go(56); const d4 = await X.pop(); s.stop = ''; await X.go(8); const d5 = await X.pop(); check('後端活著但是數字停住：一樣說', d4.warn && /數字停在/.test(d4.msg) && d4.rows.length === 4 && !d5.warn, [d4.msg, d5.msg]);
  // 隔佔比、選項
  const rowsAt = (p) => wantSort(D0.filter((r) => LIST.find((x) => x[0] === r[0])[1] >= p)), pick = []; for (const p of [5, 15, 20, 30, 10]){ await X.page.locator('#spkGpop select').selectOption(String(p)); await X.go(0.3); const q = await X.pop(); if (!eq(q.rows, rowsAt(p)) || !eq(q.watch, LIST.filter((x) => x[1] >= p).map((x) => x[0]))) pick.push([p, q.rows, rowsAt(p), q.watch]); }
  check('隔佔比 5／15／20／30／10% 以上：警示和盯的檔都照著換（自己另外算）', !pick.length, pick);
  await X.page.locator('#spkGpop select').selectOption('20'); await X.reload(); const f1 = await X.ptill('9101開高走低', 8), sp = await X.ev(() => localStorage.getItem('spkFpopPct')); check('選的 % 重新整理還記得，只管這個視窗', f1.pct === '20' && eq(f1.rows, rowsAt(20)) && sp === null, f1.rows);
  await X.page.locator('#spkGpop select').selectOption('10'); await X.go(0.3); await X.page.locator('[data-spx-opt]').click(); const kk = []; for (const [k, n] of [['ga', 'a'], ['gc', 'c'], ['gb', 'b']]){ await X.page.locator('#spxMenu [data-spx-kind="' + k + '"]').uncheck(); const q = await X.pop(); kk.push([q ? q.rows.length : 0, over10(D0).filter((r) => (n === 'a' ? r[2] !== 'a' : n === 'c' ? r[2] === 'b' : false)).length]); }
  const n1 = s.ask.length; await X.go(20); const n2 = s.ask.length, off = await X.pop(); check('選項裡三種可以各自關掉；三種都關＝視窗收起來、也不問了', kk.every((x) => x[0] === x[1]) && off === null && n2 === n1, { kk, off, n1, n2 });
  await X.page.locator('#spxMenu [data-gpp-see]').click(); await X.go(1.5); const m1 = await X.pop(); check('三種都關了，按「看隔日沖今天跳過的」照樣打得開，說明為什麼是空的', m1 && !m1.rows.length && m1.none.startsWith('隔佔比 10% 以上、而且有勾要跳的，沒有警示。全部有 5 筆'), m1 && m1.none); await X.tap('#spkGpop .pk-alert-close');
  await X.ev(() => { ['ga', 'gb', 'gc'].forEach((k) => spxMenuSet(k, true)); localStorage.removeItem('spkGpX'); GPP.x = null; }); await X.go(6); const m2 = await X.pop(); await X.ev(() => spxSet(false)); await X.go(6); const m3 = await X.pop(); await X.ev(() => spxSet(true)); await X.go(6); const m4 = await X.pop();
  check('右上角「盤中跳窗：關」＝這個也不跳，打開又回來', m2 && m2.rows.length === 4 && m3 === null && m4 && m4.rows.length === 4, [m2 && m2.rows, m3, m4 && m4.rows]);
  const e = await X.done(); check('各種狀態：沒有網頁錯誤', !e.length, e);
};
PARTS.t = async () => {   // 多久問一次
  const X = await open('pc', { time: '08:40:00', watch: W(PRE) }), { s } = X, jump = async (t, day) => { await X.jump(t, day); await X.go(6); }, n = async (sec) => { const a = s.ask.length; await X.go(sec); return s.ask.length - a; };
  await X.go(5); const pre = await n(120); await jump('08:59:40'); s.watch = W(); const i0 = s.ask.length; for (let i = 0; i < 24; i++) await X.go(1); const nine = s.ask.slice(i0).filter((x) => x >= '09:00:00')[0];
  const hot = await n(60);   // 時間只往後走：網頁共用的 fetch 會把同一個網址存 2 秒，時鐘倒退就一直拿舊的
  await jump('09:10:00'); await X.ev(() => { window.T_h = true; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (window.T_h ? 'hidden' : 'visible') }); }); const hid = await n(30), a = s.ask.length; await X.ev(() => { window.T_h = false; document.dispatchEvent(new Event('visibilitychange')); }); await X.go(0.5); const back = s.ask.length - a;
  check('分頁在背景不問；切回來馬上問，不等下一輪', hid === 0 && back === 1, { hid, back });
  s.gp = '404'; await X.ev(() => { GPP.data = null; }); await X.go(6); const no = await n(60); s.gp = 'ok'; await jump('10:00:00'); const mid = await n(60); await jump('13:36:00'); const post = await n(60); const q0 = s.ask.length; await jump('09:20:00', '2026-12-19'); await n(30); const sat = s.ask.length - q0; await jump('09:05:00', '2027-01-01'); await n(30); const hol = s.ask.length - q0;
  check('多久問一次：盤前一分鐘一次、9:00 一到 6 秒內就問、9:00～9:30 每 5 秒、之後每 10 秒、13:35 以後不問、星期六和元旦一次都不問', pre >= 1 && pre <= 3 && nine && nine <= '09:00:06' && hot >= 11 && hot <= 13 && mid >= 5 && mid <= 7 && post === 0 && sat === 0 && hol === 0, { pre, nine, hot, mid, post, sat, hol });
  check('後端還沒有這個功能：問得少（一分鐘 5 次以內）', no >= 1 && no <= 5, no);
  const mod = await import(require('path').join(__dirname, '..', 'src', 'index.js')), rf = globalThis.fetch, up = []; globalThis.fetch = async (u, i) => { up.push([String(u), i && i.cf && JSON.stringify(i.cf)]); return new Response('{"status":"ok"}', { status: up.length === 3 ? 404 : 200 }); };
  const ask = async (q) => { const r = await mod.default.fetch(new Request('http://localhost/api/gap-pops' + q), {}, { waitUntil(){}, passThroughOnException(){} }); return [r.status, r.headers.get('cache-control')]; }, r1 = await ask(''), r2 = await ask('?date=2026-12-16'), r3 = await ask(''); globalThis.fetch = rf;
  check('Worker：轉給後端 /api/hub/gap-pops，今天的快取 3 秒、帶日期的 60 秒、404 原樣回去不快取', /\/api\/hub\/gap-pops$/.test(up[0][0]) && /\/api\/hub\/gap-pops\?date=2026-12-16$/.test(up[1][0]) && eq(r1, [200, 'public, max-age=3']) && eq(r2, [200, 'public, max-age=60']) && eq(r3, [404, 'no-store']), { up, r1, r2, r3 });
  const e = await X.done(); check('節奏：沒有網頁錯誤', !e.length, e);
};

// ===== c. 電腦首頁、看盤版面 =====
PARTS.c = async () => {
  const POPS = [['9121', nm('9121'), 'f', '09:20:00', 0, 100, 1, 103, 3, 12000, 12, 4000, 1]], X = await open('pc', { path: '/', rows: D0, pops: POPS, time: '09:25:00' }), { s } = X; await X.ptill('9101開高走低', 12); await X.go(4); const p = await X.pop();
  const two = await X.ev(() => { const a = document.getElementById('spkGpop'), b = document.getElementById('spkFpop'); return { b: !!b, bRows: b ? [...b.querySelectorAll('[data-fpp-code]')].map((x) => x.dataset.fppCode) : [], a: [...a.querySelectorAll('.gpp-r')].map((x) => x.dataset.gppCode), dock: !!document.querySelector('#spkDock #spkGpop') }; });
  check('電腦首頁也跳；跟盤中選股是兩個視窗，不混在一起', p && p.up && p.top && eq(p.rows, wantSort(over10(D0))) && two.b && eq(two.bRows, ['9121']) && !two.a.includes('9121') && !two.dock, { p, two }); await X.shot('c_home');
  const off = () => X.ev(() => { const r = document.getElementById('spkGpop').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }), r0 = await off(); check('整個視窗在畫面裡', r0[0] >= 0 && r0[1] >= 0 && r0[0] + r0[2] <= 1536 && r0[1] + r0[3] <= 900, r0);
  await X.drag('#spkGpop .gpp-t', -300, -150); const r1 = await off(); await X.drag('#spkGpop .pk-rz-br', 90, -120, [0.5, 0.5]); const r2 = await off(); await X.reload(); await X.ptill('9101開高走低', 8); const r3 = await off(), fx = await X.ev(() => localStorage.getItem('spkFPos'));
  check('按住標題拖、拉右下角：跟著動，重新整理還在那裡、那麼大，沒有動到別的視窗', Math.abs(r1[0] - r0[0] + 300) <= 2 && Math.abs(r1[1] - r0[1] + 150) <= 2 && Math.abs(r2[2] - r1[2] - 90) <= 2 && r2[3] < r1[3] - 90 && r3.every((v, i) => Math.abs(v - r2[i]) <= 2) && fx === null, { r0, r1, r2, r3, fx });
  await X.tap('#spkGpop .pk-alert-min'); const m1 = await X.pop(); s.rows = [R('9104', 'c', s.asOf), ...D0]; await X.go(7); const m2 = await X.pop(); await X.tap('#spkGpop .pk-alert-min'); const m3 = await X.pop(); check('按 － 收成標題列：有新的寫「新 1」，展開看過就不見', m1.min && m1.box[3] < 70 && m1.n === '' && m2.min && m2.n === '新 1' && !m3.min && m3.rows[0] === '9104翻黑' && m3.n === '', [m1, m2.n, m3.n, m3.rows]);
  await X.tap('#spkGpop [data-gpp-code="9103"]'); await X.go(2.5); const b = await X.ev(() => { const x = document.getElementById('xqBoard'); return x && !x.hidden && xqb ? [xqb.panes[xqb.active].code, xqb.panes[xqb.active].tf] : null; }), pb = await X.pop();
  check('首頁點一檔：打開看盤版面、那一檔的 5 分K，跳窗還在最上面', eq(b, ['9103', 'm5']) && pb && pb.up && pb.top, { b, pb }); await X.shot('c_board');
  await X.tap('#spkGpop .gpp-l [data-gpp-code="9105"]'); await X.go(1.5); check('看盤版面裡點「今天盯的」一檔：換選中的那一格', eq(await X.ev(() => [xqb.panes[xqb.active].code, xqb.panes[xqb.active].tf]), ['9105', 'm5']), await X.ev(() => xqb.panes[xqb.active].code));
  await X.tap('#spkGpop [data-gpp-nohome]'); const n0 = s.ask.length; await X.go(12); const h1 = await X.pop(), n1 = s.ask.length, fh = await X.ev(() => localStorage.getItem('spkFpopHome')); check('按「首頁不跳」：收起來、也不問了（跟盤中選股同一個開關）', h1 === null && n1 === n0 && fh === '0', { h1, n0, n1, fh });
  const e = await X.done(), Y = await open('pc', { rows: D0, seed: { spkFpopHome: '0' } }); await Y.ptill('9101開高走低', 8); const y1 = await Y.pop(); await Y.tap('#spkGpop [data-gpp-code="9105"]'); await Y.go(2); const yc = await Y.ev(() => [SPK.code, document.getElementById('xqBoard') ? document.getElementById('xqBoard').hidden : true]);
  check('首頁不跳＝選股頁照跳；點一檔換左邊那張圖，不離開選股頁', y1 && y1.rows.length === 4 && y1.ev === undefined && yc[0] === '9105' && yc[1], { y1, yc });
  const e2 = await Y.done(); check('首頁、看盤版面：沒有網頁錯誤', !e.length && !e2.length, [e, e2]);
};

// ===== d. 手機 =====
const small = (X, min) => X.ev((m) => [...document.querySelectorAll('#spkGpop button, #spkGpop select, #spkGpop .gpp-r, #spkGpop .gpp-l > [data-gpp-code]:not(.hd)')].filter((x) => x.getClientRects().length).map((x) => { const r = x.getBoundingClientRect(); return [x.className || x.tagName, Math.round(r.width), Math.round(r.height)]; }).filter((x) => x[1] < m - 0.5 || x[2] < m - 0.5), min);
const cut = (X) => X.ev(() => [...document.querySelectorAll('#spkGpop .gpp-r :is(.n,.k,.g), #spkGpop .gpp-l > :not(.hd) > :is(b,span), #spkGpop button, #spkGpop .gpp-s')].filter((x) => x.getClientRects().length && x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent));
PARTS.d = async () => {
  const X = await open('phone', { path: '/', rows: [], time: '08:59:30', watch: W(PRE) }), { s } = X; await X.go(15); const z = await X.pop(); await X.shot('d_pre'); s.watch = W(); await X.go(20); const z2 = await X.pop(); s.rows = D0.map((r) => R(r[0], r[2], '09:00:0' + (9 - D0.indexOf(r)), { on: r[6], price: r[5], late: r[4] })); const p = await X.ptill('9101開高走低', 8);
  const v = await X.ev(() => { const e = document.getElementById('spkGpop').getBoundingClientRect(), n = document.querySelector('#mApp .m-nav, .m-nav, .m-tabs'); return { l: e.left, r: innerWidth - e.right, w: e.width / innerWidth, h: e.height / innerHeight, b: e.bottom / innerHeight, dock: !!document.querySelector('#spkDock #spkGpop'), W: document.documentElement.scrollWidth - innerWidth }; });
  check('手機首頁：盤前名單一來就自己開著；開盤還沒有警示也開著；有警示就排上來', z && z.up && /還沒開盤/.test(z.msg) && z.watch.length === 5 && z2 && !z2.rows.length && z2.none === '到現在還沒有警示，一出現就排在這裡。' && p && p.up && p.top && eq(p.rows, wantSort(over10(s.rows))), { z, z2, p });
  check('手機：約 88% 寬、置中、高度不到畫面 45%、在上半部、自己浮著（不在下面那一條裡），整頁不會左右跑', Math.abs(v.w - 0.88) < 0.02 && Math.abs(v.l - v.r) <= 2 && v.h <= 0.455 && v.b < 0.62 && !v.dock && v.W <= 1, v); await X.shot('d_home');
  const sm = await small(X, 38), ct = await cut(X), fz = await X.ev(() => parseFloat(getComputedStyle(document.querySelector('#spkGpop select')).fontSize)); check('手機：按鈕、下拉、每一列都有 38 點以上好按；沒有字被切掉；下拉字 16 點（點了不會整頁放大）', !sm.length && !ct.length && fz >= 16, { sm, ct, fz });
  const b0 = (await X.pop()).box; await X.drag('#spkGpop .gpp-t', 0, 120); const b1 = (await X.pop()).box; await X.reload(); await X.ptill('9101開高走低', 8); const b2 = (await X.pop()).box; check('手指按住標題拖得動，重新整理還在那裡', Math.abs(b1[1] - b0[1] - 120) <= 3 && Math.abs(b2[1] - b1[1]) <= 2, [b0, b1, b2]);
  // 個股頁
  const pos = () => X.ev(() => localStorage.getItem('spkGPosT')), ps0 = await pos(); await X.tap('#spkGpop [data-gpp-code="9102"]'); await X.go(1.5); const st = await X.ev(() => ({ s: mShell.stock && [mShell.stock.code, mShell.stock.tf], L: (mShell.list || []).map((x) => x.code) })), q = await X.pop();
  const free = () => X.ev(() => { const e = document.getElementById('spkGpop').getBoundingClientRect(), hit = (x) => { const r = x.getBoundingClientRect(); return r.width && r.left < e.right - 9 && r.right > e.left + 9 && r.top < e.bottom - 1 && r.bottom > e.top + 1; }; return [...document.querySelectorAll('#mStock :is(.ms-ttl,.ms-px,#msTabs button,.ms-frame,.ms-per button,#msSearchIn,#msFullTop)')].filter((x) => x.getClientRects().length && hit(x)).map((x) => x.id || x.className || x.textContent); });
  check('點一檔：開那一檔的個股頁 5 分K（◀ ▶ 照這個視窗的順序）；視窗收成一行、不蓋到股名、價錢、分頁鈕、圖', st.s && eq(st.s, ['9102', 'm5']) && eq(st.L.slice(0, 4), wantSort(over10(s.rows)).map((x) => x.slice(0, 4))) && q.one && q.up && q.box[3] <= 41 && !(await free()).length, { st, q: q.box, free: await free() }); await X.shot('d_stock');
  s.rows = [R('9104', 'c', s.asOf), R('9105', 'a', s.asOf), ...s.rows]; await X.go(7); const q2 = await X.pop(); check('有新的：那一行寫「新 2」，照樣不蓋到東西', q2.one && q2.n === '新 2' && !(await free()).length, [q2.n, q2.box, await free()]); await X.shot('d_stock_new');
  await X.tap('#spkGpop .gpp-t'); await X.go(0.5); const q3 = await X.pop(); await X.tap('#spkGpop .pk-alert-min'); const q4 = await X.pop(); check('點那一行：展開整個視窗，壓在個股頁上面；按 － 又收成一行，「新」不見了', !q3.one && q3.up && q3.top && q3.rows[0] === '9104翻黑' && q4.one && q4.n === '' && (await pos()) === ps0, [q3.one, q3.top, q3.rows, q4.one, q4.n, ps0, await pos()]);
  await X.ev(() => { mFullSet(true); }); await X.go(1); const g1 = await X.pop(); s.rows = [R('9101', 'c', s.asOf), ...s.rows]; await X.go(7); const g2 = await X.pop(); await X.ev(() => mFullSet(false)); await X.go(1); check('圖放大到全螢幕：沒有新的就不擋圖，有新的才在左下角出現', !g1.up && g2.up && g2.n === '新 1' && g2.box[0] < 20 && g2.box[1] > 400, [g1.up, g2]);
  await X.ev(() => mLandSet(true)); await X.go(1); const l1 = await X.ev(() => { const e = document.getElementById('spkGpop'), r = e.getBoundingClientRect(); return [e.classList.contains('gpp-rot'), r.width < r.height, r.left < 20, r.top < 20]; }); await X.tap('#spkGpop .gpp-t'); await X.go(1); const l2 = await X.pop(), ld = await X.ev(() => document.getElementById('mStock').classList.contains('ms-land')); check('圖轉成橫的：那一行跟著轉；點一下先轉回直的再展開', l1.every(Boolean) && !l2.one && l2.up && !ld, [l1, l2.one, ld]);
  await X.tap('#spkGpop .pk-alert-close'); const x1 = await X.pop(); await X.page.goBack({ timeout: 3000 }).catch(() => {}); await X.go(6); const x2 = await X.pop(); s.rows = [R('9103', 'c', s.asOf), ...s.rows]; const x3 = await X.ptill('9103翻黑', 8); check('按 ✕ 收起來、回首頁也不跳；有新的才再跳，回到原本的樣子', x1 === null && x2 === null && x3 && !x3.one && x3.top, [x1, x2, x3 && x3.one]);
  const e = await X.done(); check('手機首頁、個股頁：沒有網頁錯誤', !e.length, e);
};
const POPS = [['9121', nm('9121'), 'f', '09:04:00', 0, 100, 1, 103, 3, 12000, 12, 4000, 1], ['9122', nm('9122'), 'h', '09:03:00', 0, 100, 1, 103, 3, 12000, 12, 4000, 1]];
const dock = (X) => X.ev(() => { const d = document.getElementById('spkDock'), g = document.getElementById('spkGpop'), a = d && d.getBoundingClientRect(), b = g.getBoundingClientRect(); return { on: !!d && !d.hidden && a.height > 40 && !!d.querySelector('#spkFpop'), inside: g.parentNode !== document.body, over: !!a && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1, a: a && [a.left, a.top, a.right, a.bottom].map(Math.round), b: [b.left, b.top, b.right, b.bottom].map(Math.round) }; });
PARTS.p = async () => {   // 手機選股頁、看盤版面、橫著拿
  const X = await open('phone', { rows: D0, pops: POPS }), { s } = X; const p = await X.ptill('9101開高走低', 8); await X.till(() => { const d = document.getElementById('spkDock'); return d && !d.hidden && d.querySelector('#spkFpop'); }, 15); const dk = await dock(X);
  check('手機選股頁也跳，自己浮著：下面那一塊（盤中選股）有出來，它不在裡面、也沒有蓋到', p && p.top && dk.on && !dk.inside && !dk.over, { p, dk }); await X.shot('p_pick');
  {   // 使用者把它拖到最下面、正好壓在貼底那一塊的位置：貼底那一塊的分頁、▾、✕ 照樣按得到，這個的 ✕ 也按得到；收成一條時下面不留空白
    await X.drag('#spkGpop .gpp-t', 0, 700); await X.go(0.5); const v = await X.ev(() => { const g = document.getElementById('spkGpop'), d = document.getElementById('spkDock'), hit = (e) => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (e === t || e.contains(t)); }, a = g.getBoundingClientRect(), b = d.getBoundingClientRect(); g.style.top = Math.round(b.top - 60) + 'px'; const o = { lap: g.getBoundingClientRect().bottom > b.top + 20, dk: [...d.querySelectorAll('.sdk-t button, .sdk-c')].map(hit), x: hit(g.querySelector('.pk-alert-close')) }; g.style.top = a.top + 'px'; return o; });
    check('手機選股頁：跟貼在下面那一塊疊到時，那一塊在上面（分頁、收起來、✕ 都按得到），這個的 ✕ 也按得到', v.lap && v.dk.length >= 3 && v.dk.every(Boolean) && v.x, v);
    await X.tap('#spkGpop .pk-alert-min'); await X.go(0.4); const m = await X.ev(() => { const g = document.getElementById('spkGpop'); return [g.offsetHeight, g.querySelector('.pk-alert-head').offsetHeight]; }); check('收起來：只剩標題那一條，下面不留一塊空白', m[0] - m[1] <= 14, m); await X.tap('#spkGpop .pk-alert-min'); await X.ev(() => { localStorage.removeItem('spkGPosTPick'); document.getElementById('spkGpop')._posLoad(); }); await X.go(0.4);
  }
  await X.ev(() => { mpdOpt(true); }); await X.go(0.5); const o = await X.ev(() => { const m = document.querySelector('#spkDkOpt #spxMenu'), v = (x) => x.getClientRects().length > 0; return { all: document.querySelector('#spkDkOpt .sdk-all').textContent, L: [...m.querySelectorAll('label, button')].filter(v).map((x) => x.textContent), h: [...m.querySelectorAll('label, button')].filter(v).map((x) => Math.round(x.getBoundingClientRect().height)), top: document.getElementById('spkDkOpt').contains(document.elementFromPoint(innerWidth / 2, innerHeight - 60)) }; });
  check('手機「盤中跳窗」的選項：有隔日沖三種和「看隔日沖今天跳過的」，每一列 40 點以上，沒有被跳窗蓋住；上面那句有說隔日沖賣壓首頁也會跳', /隔日沖賣壓/.test(o.all) && /首頁/.test(o.all) && !/照常。只在選股頁開著時跳/.test(o.all) && ['開高走低', '翻黑', '大單在倒', '看隔日沖今天跳過的'].every((x) => o.L.includes(x)) && Math.min(...o.h) >= 40 && o.top, o);
  await X.ev(() => mpdOpt(false)); await X.tap('#spkGpop .pk-alert-close'); await X.ev(() => mpdOpt(true)); await X.go(0.5); await X.ev(() => document.querySelector('#spkDkOpt [data-gpp-see]').scrollIntoView()); await X.tap('#spkDkOpt [data-gpp-see]'); await X.go(1); const r = await X.pop(), sh = await X.ev(() => { const x = document.getElementById('spkDkOpt'); return !x || x.hidden; }); check('✕ 掉之後按「看隔日沖今天跳過的」：選項收掉、視窗打開，整份都列', r && r.up && r.rows.length === 4 && sh, [r && r.rows, sh]);
  await X.ev(() => { const b = document.querySelector('#spkPage [data-phn-open="more"], #spkPage .phn-more'); if (b) b.click(); }); const e1 = await X.done();
  const Y = await open('phone', { path: '/', rows: D0 }); await Y.ev(() => openXqBoard()); await Y.ptill('9101開高走低', 8); const b = await Y.pop(); await Y.tap('#spkGpop [data-gpp-code="9101"]'); await Y.go(1.5); check('手機看盤版面也跳、壓在最上面；點一檔換選中的那一格', b && b.top && eq(await Y.ev(() => [xqb.panes[xqb.active].code, xqb.panes[xqb.active].tf]), ['9101', 'm5']), b); await Y.shot('p_board'); const e2 = await Y.done();
  const Z = await open('phoneL', { path: '/', rows: D0 }); await Z.ptill('9101開高走低', 8); const z = await Z.pop(), zv = await Z.ev(() => { const r = document.getElementById('spkGpop').getBoundingClientRect(); return [r.top >= 0, r.bottom <= innerHeight - 50, r.height / innerHeight < 0.68]; }), sm = await small(Z, 38), zr = await Z.ev(() => { const c = document.querySelector('#spkGpop .mt-scroll').getBoundingClientRect(); return [...document.querySelectorAll('#spkGpop .gpp-r')].filter((x) => x.getBoundingClientRect().bottom <= c.bottom + 1).length; }); await Z.shot('p_land');
  await Z.tap('#spkGpop [data-gpp-code="9101"]'); await Z.go(1.5); const zs = await Z.pop(); check('手機橫著：不蓋到下面的導覽列、看得到 2 筆以上、按鈕好按；開個股頁一樣收成一行', z.top && zv.every(Boolean) && !sm.length && zr >= 2 && zs.one && zs.up && zs.box[3] <= 41, { zv, sm, zr, zs: zs.box });
  { const V = await open('phoneL', { path: '/', rows: D0 }); await V.ptill('9101開高走低', 8); const f = () => V.ev(() => { const r = document.getElementById('spkGpop').getBoundingClientRect(); return [Math.round(r.left + r.width / 2 - document.documentElement.clientWidth / 2), Math.round(r.left)]; }), a = await f(); await V.ev(() => awFitAll()); const b = await f(); await V.ev(() => { dispatchEvent(new Event('resize')); }); await V.go(0.6); const c = await f(); check('手機橫著、沒拖過：左右置中，畫面重排以後不會往左跳', Math.abs(a[0]) <= 1 && eq(a, b) && eq(a, c), { a, b, c }); e1.push(...(await V.done())); }
  const e3 = await Z.done();
  check('手機選股頁、看盤版面、橫著拿：沒有網頁錯誤', !e1.length && !e2.length && !e3.length, [e1, e2, e3]);
};

// ===== e. iPad =====
PARTS.e = async () => {
  for (const k of ['ipadL', 'ipadP']){
    const X = await open(k, { path: '/', rows: D0 }); await X.ptill('9101開高走低', 8); const p = await X.pop(), sm = await small(X, 38), ct = await cut(X), v = await X.ev(() => { const r = document.getElementById('spkGpop').getBoundingClientRect(); return [r.left >= 0, r.top >= 0, r.right <= innerWidth, r.bottom <= innerHeight, r.height / innerHeight <= 0.455, document.documentElement.scrollWidth <= innerWidth + 1]; }); await X.shot('e_home');
    check(k + '：首頁也跳，在畫面裡、按鈕好按、字沒有被切掉', p && p.top && eq(p.rows, wantSort(over10(D0))) && v.every(Boolean) && !sm.length && !ct.length, { p, sm, ct, v });
    await X.tap('#spkGpop [data-gpp-code="9102"]'); await X.go(1.5); const q = await X.pop(), sp = await X.ev(() => mShell.split && !mStockEl().classList.contains('m-over')); check(k + '：點一檔開個股頁' + (k === 'ipadL' ? '（左右並排，視窗照舊）' : '（整頁蓋著，收成一行）'), eq(await X.ev(() => mShell.stock && [mShell.stock.code, mShell.stock.tf]), ['9102', 'm5']) && q.up && q.one === !sp && sp === (k === 'ipadL'), { q: [q.one, q.up, q.box], sp }); await X.shot('e_stock'); const e = await X.done();
    const Y = await open(k, { rows: D0, pops: POPS }); await Y.ptill('9101開高走低', 8); await Y.till(() => { const d = document.getElementById('spkDock'); return d && !d.hidden && d.querySelector('#spkFpop'); }, 15); const y = await Y.pop(), dk = await dock(Y); await Y.tap('#spkGpop [data-gpp-code="9105"]'); await Y.go(1.5); const c = await Y.ev(() => [SPK.on, SPK.code, !!mShell.stock]); check(k + '：選股頁也跳，沒有放進右下那一塊、也沒有蓋到；點一檔換旁邊的圖', y && y.top && dk.on && !dk.inside && !dk.over && eq(c, [true, '9105', false]), { y: y && y.rows, dk, c }); await Y.shot('e_pick');
    await Y.ev(() => document.querySelector('[data-spk-tab="gap"]').click()); await Y.go(1); const g = await Y.ev(() => { const b = document.querySelector('#sptBody [data-gpp-see]'), r = b && b.getBoundingClientRect(); return b && [b.textContent, Math.round(r.height), b.scrollWidth <= b.clientWidth + 1]; }); check(k + '：「隔日沖」分頁有「⚡ 盤中警示」，寫今天幾筆、好按', g && g[0] === '⚡ 盤中警示 4' && g[1] >= 36 && g[2], g); await Y.shot('e_tab');
    const e2 = await Y.done(); check(k + '：沒有網頁錯誤', !e.length && !e2.length, [e, e2]);
  }
};
// ===== s. 捲到下面看的時候有新的 =====
PARTS.s = async () => {
  const all = ['a', 'b', 'c'].flatMap((k, j) => LIST.slice(0, 5).map((x, i) => R(x[0], k, '09:0' + (1 + j) + ':' + (10 + i * 9), { price: x[5] })));
  const at = (X) => X.ev(() => { const e = document.getElementById('spkGpop'), c = e.querySelector('.mt-scroll'), t = c.getBoundingClientRect().top, r = [...c.querySelectorAll('.gpp-r')].find((x) => x.getBoundingClientRect().top >= t); return { sc: Math.round(c.scrollTop), key: r && r.dataset.k, y: r && Math.round(r.getBoundingClientRect().top - t), max: c.scrollHeight - c.clientHeight }; });
  for (const k of ['pc', 'phone']){
    const X = await open(k, { path: k === 'pc' ? '/pick' : '/', rows: all.slice(0, 11), time: '09:05:00' }), { s } = X; await X.ptill('9101開高走低', 8); const to = async (y) => { if (k === 'pc'){ const b = (await X.pop()).box; await X.page.mouse.move(b[0] + b[2] / 2, b[1] + b[3] * 0.6); await X.page.mouse.wheel(0, y); } else await X.ev((v) => { document.querySelector('#spkGpop .mt-scroll').scrollTop += v; }, y); await X.page.waitForTimeout(200); await X.go(0.3); };
    await to(230); const a0 = await at(X); s.watch = W({ 9101: { 5: 102.5 } }); await X.go(12); const a1 = await at(X), bad = [];
    for (let i = 11; i < 15; i++){ const t = s.asOf, z = all[i]; s.rows = [R(z[0], z[2], t, { price: 99 }), ...s.rows]; await X.go(7); const y = await at(X); if (y.key !== a0.key || Math.abs(y.y - a0.y) > 1) bad.push([i, y]); }
    const p = await X.pop(); check(k + '：捲到中間看，30 秒內來了 4 筆新的：正在看的那一列留在原地，標題寫「新 4」', a0.sc >= 200 && a1.sc === a0.sc && !bad.length && p.n === '新 4', { a0, a1, bad, n: p.n }); await X.shot('s_mid');
    await to(-9000); await X.go(1); const q = await X.pop(), a2 = await at(X); check(k + '：自己捲回最上面：新的都在，「新 4」不見', a2.sc === 0 && q.n === '' && q.rows.length === 15 && q.rows[0] === all[14][0] + KN[all[14][2]], { a2, n: q.n, r: q.rows.slice(0, 3) });
    s.rows = s.rows.filter((r) => r[0] + r[2] !== '9105b'); await X.ev(() => { GPP.got.delete('9105b'); const v = JSON.parse(localStorage.getItem('spkGpSeen')); v.k = v.k.filter((x) => x !== '9105b'); localStorage.setItem('spkGpSeen', JSON.stringify(v)); GPP.seen = null; }); await X.go(7); s.rows = [R('9105', 'b', s.asOf), ...s.rows]; await X.go(7); const a3 = await at(X), q3 = await X.pop();
    check(k + '：本來就在最上面：有新的照樣看得到，排第一筆', a3.sc === 0 && a3.key === '9105b' && a3.y >= 0 && q3.n === '', { a3, n: q3.n });
    // 點「新 N」回最上面
    await to(230); s.rows = [R('9106', 'c', s.asOf), R('9106', 'a', s.asOf), ...s.rows]; s.watch = W({ 9106: { 1: 10.4 } }); await X.go(7); const n1 = (await X.pop()).n, b1 = (await X.pop()).box; if (n1) await X.tap('#spkGpop .gpp-n'); await X.go(1); const a4 = await at(X), q4 = await X.pop(); check(k + '：點「新 2」就回最上面，視窗沒有跑掉', n1 === '新 2' && a4.sc === 0 && q4.n === '' && near(q4.box, b1), { n1, a4, n: q4.n, b1, b2: q4.box });
    if (k === 'phone'){ await X.ev(() => { document.querySelector('#spkGpop .gpp-b').scrollIntoView({ block: 'center' }); }); await X.go(0.3); const y = () => X.ev(() => Math.round(document.querySelector('#spkGpop select').getBoundingClientRect().top)), y0 = await y(); await X.page.locator('#spkGpop select').selectOption('20'); await X.go(0.3); const y1 = await y(), r1 = await X.pop(); check('手機：捲下去換隔佔比幾 %，上面的警示變少，下拉還在原地、不會跑掉', Math.abs(y1 - y0) <= 60 && r1.rows.length < 15 && (await X.ev(() => { const a = document.querySelector('#spkGpop select').getBoundingClientRect(), c = document.querySelector('#spkGpop .mt-scroll').getBoundingClientRect(); return a.top >= c.top - 1 && a.bottom <= c.bottom + 1; })), { y0, y1, n: r1.rows.length }); }
    const e = await X.done(); check(k + '：捲動這段沒有網頁錯誤', !e.length, e);
  }
};

// ===== w. 視窗的寬、高、位置 =====
PARTS.w = async () => {
  const LR = long(D0).concat([R('9104', 'c', '09:00:40')].map((r) => long([r])[0])), LW = long(W(BIG)), er = [];
  // 名字：每一種裝置、每一種寬度
  for (const [k, sizes] of [['pc', [null, 'min']], ['ipadL', [null, 'min']], ['ipadP', [null]], ['phone', [null, 375, 360, 344, 320]]]){ const bad = [], ws = [];
    for (const z of sizes){ const X = await open(k, { path: '/', rows: LR, watch: LW }); if (z > 0) await X.page.setViewportSize({ width: z, height: 640 }); await X.ptill('9101開高走低', 8); if (z === 'min') await X.drag('#spkGpop .pk-rz-r', -420, 0); await X.ev(() => { document.querySelector('#spkGpop .gpp-w').scrollIntoView(); }); await X.go(0.3); const v = await names(X); ws.push(v.w); if (v.bad.length || v.n !== 5) bad.push([z, v]); await X.shot('w_name' + (z || '')); er.push(...(await X.done())); }
    check(k + '：視窗寬 ' + ws.join('、') + '，每一檔的名字（二～五個字、-KY）、代號、數字都看得完整、沒有疊在一起', !bad.length && (sizes[1] !== 'min' || ws[1] < ws[0] - 100), bad); }
  // 手機、iPad 拉高、拉矮
  for (const k of ['ipadL', 'phone']){ const out = []; for (const dy of [140, -100]){ const X = await open(k, { path: k === 'phone' ? '/' : '/pick', rows: LR, watch: LW }); await X.ptill('9101開高走低', 8); const h0 = (await seeX(X)).box[3]; await X.drag('#spkGpop .pk-rz-b', 0, dy); const h1 = (await seeX(X)).box[3]; await X.go(6); await X.reload(); await X.ptill('9101開高走低', 8); const h2 = (await seeX(X)).box[3]; out.push([dy, h0, h1, h2]); await X.shot('w_tall' + dy); er.push(...(await X.done())); }
    check(k + '：按住下緣往下拉、往上拉，放開以後就是那麼高，重新整理還是', out.every(([dy, a, b, c]) => Math.abs(b - a - dy) <= 6 && Math.abs(c - b) <= 2), out); }
  // 轉方向、縮小瀏覽器
  for (const [k, path] of [['phone', '/'], ['ipadL', '/pick'], ['ipadP', '/'], ['pc', '/'], ['pc', '/pick']]){ const X = await open(k, { path, rows: D0 }); await X.ptill('9101開高走低', 8); const v = X.page.viewportSize(); if (k !== 'pc' || path === '/') await X.drag('#spkGpop .gpp-t', 300, k === 'pc' ? 40 : 240); const a = await seeX(X); await X.page.setViewportSize(k === 'pc' ? { width: 1000, height: 600 } : { width: v.height, height: v.width }); await X.go(1); const b = await seeX(X); await X.shot('w_rot' + (path === '/' ? '' : '_pick')); await X.page.setViewportSize(v); await X.go(1); const c = await seeX(X);
    const din = (q) => q.box[0] >= -1 && q.box[1] >= -1 && q.box[0] + q.box[2] <= q.win[0] + 1 && q.box[1] + q.box[3] <= q.win[1] + 1; check(k + (path === '/' ? ' 首頁' : ' 選股頁') + '：' + (k === 'pc' ? '瀏覽器縮小' : '轉方向') + '以後整個視窗還在畫面裡、✕ 按得到；變回來就回到原位', a.x && b.x && din(b) && c.x && near(a.box, c.box, 3), { a, b, c });
    if (k === 'pc' && path === '/'){ await X.tap('#spkGpop .pk-alert-max'); const m = await seeX(X); await X.tap('#spkGpop .pk-alert-close'); await X.ev(() => { localStorage.removeItem('spkGpX'); GPP.x = null; }); await X.go(6); const n = await seeX(X); check('放大以後按 ✕：下次跳出來在原本的位置、原本的大小，不是左上角', m.box[2] > 1400 && n && near(n.box, c.box, 3), { m, n, c }); }
    er.push(...(await X.done())); }
  // 預設位置
  const pops = Array.from({ length: 12 }, (_, i) => [String(9121 + i), nm(9121 + i), 'fhuv'[i % 4], '09:0' + (i % 5) + ':0' + (i % 9), 0, 100, 1, 103, 3, 12000, 12, 4000, 1]), many = ['a', 'b', 'c'].flatMap((q) => LIST.slice(0, 5).map((x, i) => R(x[0], q, '09:01:1' + i)));
  const part = (X) => X.ev(() => ['spkFpop', 'spkGpop'].map((id) => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(), c = e.querySelector('.pk-alert-close').getBoundingClientRect(), h = e.querySelector('.pk-alert-head').getBoundingClientRect(), hit = (x, y) => { const t = document.elementFromPoint(x, y); return !!t && e.contains(t); }; let s = 0, n = 0; for (let x = r.left + 5; x < r.right - 4; x += 10) for (let y = r.top + 5; y < r.bottom - 4; y += 10){ n++; if (hit(x, y)) s++; } return { pct: Math.round(s / n * 100), head: hit(h.left + 20, h.top + 10) && hit(c.left + c.width / 2, c.top + c.height / 2), box: [r.left, r.top, r.right, r.bottom].map(Math.round) }; }));
  for (const [w, h, path, min] of [[1536, 900, '/pick', 65], [1920, 1080, '/pick', 85], [1366, 768, '/pick', 50], [1536, 900, '/', 95]]){ const X = await open('pc', { path, rows: many, pops, time: '09:10:00' }); await X.page.setViewportSize({ width: w, height: h }); await X.ptill('9101開高走低', 8); await X.till(() => !!document.getElementById('spkFpop'), 12); await X.go(6); const v = await part(X), a = await X.ev(() => { const c = document.querySelector('#spkGpop .mt-scroll').getBoundingClientRect(); return [...document.querySelectorAll('#spkGpop .gpp-r')].filter((x) => x.getBoundingClientRect().bottom <= c.bottom + 1).length; }); await X.shot('w_def' + w + (path === '/' ? '_home' : ''));
    check('沒拖過、盤中選股和隔日沖賣壓一起跳（' + w + '×' + h + (path === '/' ? ' 首頁' : ' 選股頁') + '）：盤中選股看得到 ' + min + '% 以上、兩個的標題和 ✕ 都在，隔日沖看得到 3 筆以上', v[0] && v[1] && v[0].pct >= min && v[1].pct === 100 && v[0].head && v[1].head && a >= 3 && v[1].box[1] >= 0 && v[1].box[3] <= h, { v, a });
    if (w === 1536 && path === '/pick'){   // 同時開著好幾個：點到哪一個，哪一個就在最上面；放大的那一個，按鈕不會被別的蓋住
      const top = () => X.ev(() => { const a = document.getElementById('spkFpop').getBoundingClientRect(), b = document.getElementById('spkGpop').getBoundingClientRect(), x = (Math.max(a.left, b.left) + Math.min(a.right, b.right)) / 2, y = (Math.max(a.top, b.top) + Math.min(a.bottom, b.bottom)) / 2, t = document.elementFromPoint(x, y); return t && t.closest('.pk-alert') ? t.closest('.pk-alert').id : ''; });
      const click = async (sel) => { const q = await X.ev((s) => { const e = document.querySelector(s), r = e.getBoundingClientRect(); for (let y = r.top + 12; y < r.bottom - 12; y += 6) for (let x = r.left + 12; x < r.right - 12; x += 12){ const t = document.elementFromPoint(x, y); if (t && e.contains(t) && !t.closest('button, select, .spx-r, .gpp-r, .gpp-l, .gpp-w, .pk-rz')) return [x, y]; } return null; }, sel); await X.page.mouse.click(q[0], q[1]); await X.go(0.6); }; const t0 = await top(); await click('#spkFpop'); const t1 = await top(); await click('#spkGpop'); const t2 = await top(); await X.tap('#spkFpop .pk-alert-max'); await X.go(0.4); const big = await X.ev(() => ['min', 'max', 'close'].map((k) => { const e = document.querySelector('#spkFpop .pk-alert-' + k), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t === e; })); await X.tap('#spkFpop .pk-alert-max'); await X.go(0.4); const z = await X.ev(() => ['spkFpop', 'spkGpop'].map((i) => +getComputedStyle(document.getElementById(i)).zIndex));
      check('電腦：點盤中選股，它到最上面；點隔日沖，換它；放大以後 －、還原、✕ 都按得到；不超過個股資訊那一層', t0 === 'spkGpop' && t1 === 'spkFpop' && t2 === 'spkGpop' && big.every(Boolean) && Math.max(...z) < 1394, { t0, t1, t2, big, z });
      await X.page.mouse.move(1500, 20); X.s.rows = [R('9106', 'c', X.s.asOf), ...X.s.rows]; X.s.watch = W({ 9106: { 1: 10.4 } }); await X.go(7); const t3 = await top(); check('電腦：已經開著、被蓋住的又來了新的一筆，也會到最上面', t3 === 'spkGpop', { t3, r: (await X.pop()).rows.slice(0, 2) }); }
    er.push(...(await X.done())); }
  // 窄手機的那一小條
  const X = await open('phone', { path: '/', rows: D0 }), { s } = X, bad = [], hit = () => X.ev(() => { const g = document.getElementById('spkGpop').getBoundingClientRect(), t = document.querySelector('#spkGpop .pk-alert-head'); return { on: [...document.querySelectorAll('#msTabs button')].filter((b) => { const r = b.getBoundingClientRect(); return r.left < g.right - 1 && r.right > g.left + 1; }).map((b) => b.textContent), out: g.right > innerWidth + 1 || g.left < 0, cut: t.scrollWidth > t.clientWidth + 1, text: t.innerText.replace(/\s+/g, ' ') }; });
  await X.ptill('9101開高走低', 8); await X.tap('#spkGpop [data-gpp-code="9102"]'); await X.go(1.5); const pg = [];
  for (const nw of [0, 2]){ if (nw){ s.rows = [R('9104', 'c', s.asOf), R('9105', 'a', s.asOf), ...s.rows]; await X.go(7); } for (const w of [390, 375, 360, 344, 320]){ await X.page.setViewportSize({ width: w, height: 640 }); await X.go(0.6); const v = await hit(), p = await X.pop(); pg.push([w, v.text]); if (!p.one || !p.up || v.on.length || v.out || v.cut || (nw ? p.n !== '新 2' || !v.text.includes('新 2') : !/⚡.*(隔日沖|4 筆)/.test(v.text))) bad.push([w, nw, v, p.n]); await X.shot('w_bar' + w + (nw ? 'n' : '')); } }
  check('手機開著個股頁，寬 390～320：那一小條都不蓋到分頁鈕（行情｜K線｜五檔｜資料），新的有幾筆看得到', !bad.length, { bad, pg }); er.push(...(await X.done()));
  check('視窗這段沒有網頁錯誤', !er.length, er);
};
(async () => {
  html = await renderHome(); browser = await chromium.launch();
  for (const k of ['a', 'b', 't', 'c', 'd', 'p', 'e', 's', 'w']) if (PART === 'all' || PART.includes(k)) await PARTS[k]();
  await browser.close();
  const bad = results.filter((x) => !x).length; console.log('\n' + (bad ? '❌ ' + bad + ' 項沒過' : '✅ 全部通過') + '，共 ' + results.length + ' 項，' + ((Date.now() - t00) / 1000).toFixed(0) + ' 秒');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
