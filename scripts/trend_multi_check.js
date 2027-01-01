// 走勢圖上畫線、下面的主力累計副圖、一頁看 2／3／4 檔 本機檢查（2026-12-31）。約 2 分鐘（兩半一起跑：SECT=D,S,E,H 和 SECT=P,X,R）。
// 使用者給的參考版面：走勢圖上面有自己的畫線列；「多個股江波」一頁同時看 2／3／4 檔，點一格選取、再從清單點股票換掉那一格，每一格有代號搜尋；單檔 3 日放大：右邊報價明細、下面「主力(累)・金額」。
// 不連線上：本機小伺服器，K 棒、報價、主力全部是編的（代號 99xx、名稱「測試…」）。
// 跑法：node build/assemble.js && node scripts/trend_multi_check.js      只跑其中幾段：SECT=D,S node scripts/trend_multi_check.js      留截圖：SHOTS=/某個資料夾
//   D 走勢圖上畫線    S 下面的副圖    P 選股頁的多檔走勢    X 看盤版面的多檔走勢    H 手機、iPad 沒有畫線、多檔走勢
//   V 右欄上下拖拉（下面的小 K 線拉大）、收起報價五檔，四格都有
//   E 畫線、副圖跟左右拖、換股票、隔天一起用    R 多檔走勢：半夜、還沒載好、載入失敗、大盤產業、Esc、報價跟著選取的格子
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const SECT = String(process.env.SECT || 'D,S,E,P,X,R,H,V').split(',').map((s) => s.trim()), SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 1000))); }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), near = (a, b, e) => Math.abs(a - b) <= (e || 1e-6);

// ───────── 假資料：4 個交易日的 1 分K，今天＝2026-12-17（四） ─────────
const DAYS = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'], NEXT = '2026-12-18', TODAY = DAYS[3];
const CODES = Array.from({ length: 12 }, (_, i) => String(9901 + i)), NAME = (c) => '測試' + '甲乙丙丁戊己庚辛壬癸子丑'[+c - 9901];
const T = (d, m) => Date.parse(d + 'T09:00:00+08:00') + m * 60000, lcg = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, tk = (v) => Math.round(v * 2) / 2;
const M1 = {};
CODES.concat('9950').forEach((c, ci) => { const rnd = lcg(71 + ci * 13); let p = 100 + ci * 12; M1[c] = {}; DAYS.concat(NEXT).forEach((d, di) => { const a = []; for (let i = 0; i <= 270; i++){ if ((i >= 265 && i < 270) || (i > 3 && i < 260 && rnd() < 0.08)) continue; const o = p, q = tk(p + Math.sin((i + di * 90 + ci * 40) / 38) * 0.28 + (rnd() - 0.5) * 0.9); p = q; const v = 4 + Math.floor(rnd() * 60), am = v * q * 1000, k = rnd() - 0.48;
  a.push({ ts: T(d, i), open: o, high: Math.max(o, q), low: Math.min(o, q), close: q, volume: v, buy_volume: Math.round(v * 0.55), sell_volume: Math.round(v * 0.4), main_force_available: true, main_buy_volume: 20 + Math.round(20 * Math.max(0, k)), main_sell_volume: 20, main_net_volume: Math.round(20 * k), main_buy_amount: 5e6 + 5e6 * k, main_sell_amount: 5e6, main_net_amount: Math.round(5e6 * k), big_buy_amount: Math.round(9e6 + 8e6 * k), big_sell_amount: 9e6, total_amount: am }); } M1[c][d] = a; }); });
const agg = (a, min) => { const o = [], w = min * 60000; a.forEach((b) => { const k = Math.floor(b.ts / w) * w, L = o[o.length - 1]; if (L && L.ts === k){ L.high = Math.max(L.high, b.high); L.low = Math.min(L.low, b.low); L.close = b.close; ['volume', 'buy_volume', 'sell_volume', 'main_buy_volume', 'main_sell_volume', 'main_net_volume', 'main_buy_amount', 'main_sell_amount', 'main_net_amount', 'big_buy_amount', 'big_sell_amount', 'total_amount'].forEach((f) => { L[f] += b[f]; }); } else o.push(Object.assign({}, b, { ts: k })); }); return o; };
const ST = { day: TODAY, cut: 999, noForce: false, no1m: false, at: '', page: null };
const daysNow = () => (ST.day === NEXT ? DAYS.concat(NEXT) : DAYS), past = () => daysNow().slice(0, -1);
const today = (c) => (M1[c] || M1[9901])[ST.day].filter((b) => b.ts <= T(ST.day, ST.cut));
const past5 = (c) => [].concat(...past().map((d) => agg(M1[c][d], 5).filter((b) => (b.ts - T(d, 0)) / 60000 < 265)));
const dayBar = (d, a) => ({ ts: d, open: a[0].open, high: Math.max(...a.map((b) => b.high)), low: Math.min(...a.map((b) => b.low)), close: a[a.length - 1].close, volume: a.reduce((s, b) => s + b.volume, 0) });
function daily(c){ const real = past().map((d) => dayBar(d, M1[c][d])), out = []; let p = real[0].open, t = Date.parse('2026-12-11T00:00:00Z'); const rnd = lcg(5); while (out.length < 90){ const w = new Date(t).getUTCDay(); if (w && w < 6){ const o = tk(p * (1 + (rnd() - 0.5) * 0.02)); out.unshift({ ts: new Date(t).toISOString().slice(0, 10), open: o, high: Math.max(o, p) + 1, low: Math.min(o, p) - 1, close: p, volume: 4000 }); p = o; } t -= 864e5; } return out.concat(real); }
const lastClose = (c) => { const a = M1[c][past()[past().length - 1]]; return a[a.length - 1].close; };
function quote(c){ const a = today(c), L = a[a.length - 1], pc = lastClose(c); return { status: 'ok', code: c, name: NAME(c), market: 'tse', price: L.close, prevClose: pc, open: a[0].open, high: Math.max(...a.map((b) => b.high)), low: Math.min(...a.map((b) => b.low)), volume: a.reduce((s, b) => s + b.volume, 0), tickVol: 3, time: '13:30:00', date: ST.day.replace(/-/g, ''), limitUp: tk(pc * 1.1), limitDown: tk(pc * 0.9), asks: [1, 2, 3, 4, 5].map((k) => ({ p: L.close + 0.5 * k, v: 10 * k })), bids: [0, 1, 2, 3, 4].map((k) => ({ p: L.close - 0.5 * k, v: 9 * (k + 1) })) }; }
const idx = () => agg([].concat(...daysNow().map((d) => M1[9901][d])), 5).map((b) => ({ ts: b.ts, open: b.open * 100, high: b.high * 100, low: b.low * 100, close: b.close * 100, volume: 0 }));
let html = '', base = '';
const urls = [], hits = (re) => urls.filter((q) => re.test(q)).length;
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), p = u.pathname, j = (o, st) => { res.writeHead(st || 200, { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
    urls.push(req.url); let m;
    if (p === '/' || p === '/pick'){ const g = ST.page && ST.page(req.url); if (g && g.fail){ res.writeHead(503, { 'content-type': 'text/html' }); return res.end('<h1>503</h1>'); } if (g && g.delay){ setTimeout(() => { res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(html); }, g.delay); return; } res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); return res.end(html); }
    if ((m = /^\/api\/bars1m\/(99\d\d)$/.exec(p))) return M1[m[1]] ? j({ status: 'ok', bars: ST.no1m ? [] : ST.late ? today(m[1]).map((b) => ((b.ts - T(ST.day, 0)) / 60000 < ST.late ? Object.assign({}, b, { main_force_available: false, main_buy_volume: null, main_sell_volume: null, main_net_volume: null, main_buy_amount: null, main_sell_amount: null, main_net_amount: null, big_buy_amount: null, big_sell_amount: null }) : b)) : today(m[1]) }) : j({ status: 'error' }, 404);
    if ((m = /^\/api\/bars\/(99\d\d)$/.exec(p)) && M1[m[1]]) return j({ status: 'ok', bars: agg(today(m[1]), 5) });
    if ((m = /^\/api\/bars5(range|ext)\/(99\d\d)$/.exec(p)) && M1[m[2]]) return j({ status: 'ok', bars: past5(m[2]).concat(agg(today(m[2]), 5)), bootstrap: { history_ok: true } });
    if ((m = /^\/api\/bars1d\/(99\d\d)$/.exec(p)) && M1[m[1]]) return j({ status: 'ok', bars: daily(m[1]) });
    if ((m = /^\/api\/force5range\/(99\d\d)$/.exec(p)) && M1[m[1]]) return ST.noForce ? j({ status: 'error' }, 500) : j({ status: 'ok', bars: [].concat(...past().map((d) => agg(M1[m[1]][d], 5)), agg(today(m[1]), 5)).map((b) => Object.assign({ trade_date: new Date(b.ts + 288e5).toISOString().slice(0, 10) }, b, { ts: b.ts, open: undefined, close: undefined })) });
    if (p === '/api/quote-book'){ const c = u.searchParams.get('code'); return M1[c] ? j(quote(c)) : j({ status: 'empty' }); }
    if (/^\/api\/idx-bars\//.test(p)) return j({ status: 'ok', bars: u.searchParams.get('tf') === '1d' ? daily('9901').map((b) => Object.assign({}, b, { open: b.open * 100, high: b.high * 100, low: b.low * 100, close: b.close * 100 })) : idx() });
    if (p === '/api/bars1m/9999' || p === '/api/bars1d/9999') return j({ status: 'error' }, 404);
    if (p.startsWith('/api/')) return j({});
    res.writeHead(404); res.end('');
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; r(server); }));
}
const emb = (c, x) => '/?embed=chart&code=' + c + '&name=' + encodeURIComponent(NAME(c)) + '&compact=1&tf=trend' + (x || ''), AT = (d) => d + 'T14:00:00+08:00';
async function open(browser, url, o){
  o = o || {}; const ctx = await browser.newContext(Object.assign({ deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.device || { viewport: { width: o.w || 1200, height: o.h || 760 } })), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 500))); page.on('dialog', (d) => { errors.dialog = d.message(); d.accept(); });
  await ctx.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await ctx.addInitScript((ls) => { if (window !== window.top || sessionStorage.getItem('__i')) return; sessionStorage.setItem('__i', '1'); Object.keys(ls).forEach((k) => localStorage.setItem(k, ls[k])); }, o.ls || {});
  await page.clock.setFixedTime(new Date(ST.at || AT(ST.day)));
  await page.goto(base + url, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  const nap = (n) => page.waitForTimeout(n), till = async (f, a, n) => { for (let i = 0; i < (n || 120); i++){ if (await page.evaluate(f, a).catch(() => false)) return true; await nap(60); } return false; };
  const x = { ctx, page, errors, nap, till, ev: (f, a) => page.evaluate(f, a), shot: async (n) => { if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); } } };
  if (/tf=trend/.test(url) && !o.raw) check('（' + (o.tag || url.slice(0, 40)) + '）走勢圖開得起來', await till((d) => tvOn() && tvState.m && tvState.m.bars.length > 100 && tvState.m.date === d && tvState.g && tvState.ov && tvState.ov.st !== 'load' && tvState.dailyCode === tvState.code, ST.day), errors);
  await nap(150); return x;
}
// 走勢圖自己的座標（不靠畫線那一套，另外算）：第 sl 分鐘、價 p 在畫面上哪裡
const px = (x, sl, p) => x.ev(([s, v]) => { const g = tvState.g, r = document.getElementById('tvCanvas').getBoundingClientRect(); return { x: r.left + g.L + g.W * (s - g.za) / (g.zb - g.za), y: r.top + g.T + g.H * (g.top - v) / (g.top - g.bot) }; }, [sl, p]);
const items = (x) => x.ev(() => cdw.items.map((d) => ({ type: d.type, tfg: d.tfg, c: d.c, ext: d.ext, text: d.text, rv: d.rv, pts: d.pts.map((a) => ({ m: Math.round((a.t - new Date(tvState.m.date + 'T09:00:00+08:00').getTime()) / 60000), p: a.p, t: a.t })) })));
const drag = async (x, a, b) => { await x.page.mouse.move(a.x, a.y); await x.page.mouse.down(); await x.page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 }); await x.page.mouse.move(b.x, b.y, { steps: 2 }); await x.page.mouse.up(); await x.nap(60); };
const tool = async (x, k) => { await x.ev(() => { if (!cdPanelOn()) document.getElementById('tvDrawBtn').click(); }); await x.page.click('#cdPanel [data-cd-tool="' + k + '"]'); await x.ev(() => { cdPanelClose(); }); };
const ink = (x, sl, p) => x.ev(([s, v]) => { const g = tvState.g, cv = document.getElementById('tvDrawCanvas'); if (!cv) return -1; const d = cv.width / cv.clientWidth, X = Math.round((g.L + g.W * (s - g.za) / (g.zb - g.za)) * d), Y = Math.round((g.T + g.H * (g.top - v) / (g.top - g.bot)) * d), q = cv.getContext('2d').getImageData(X - 3, Y - 3, 7, 7).data; let n = 0; for (let i = 3; i < q.length; i += 4) if (q[i] > 90) n++; return n; }, [sl, p]);   // 那一點附近有沒有畫到東西

(async () => {
  html = process.env.TVM_HTML ? fs.readFileSync(process.env.TVM_HTML, 'utf8') : await renderHome();
  const server = await startServer(), browser = await chromium.launch(), t00 = Date.now();
  const sect = async (k, fn) => { if (!SECT.includes(k)) return; ST.day = TODAY; ST.cut = 999; ST.noForce = ST.no1m = false; ST.at = ''; ST.page = null; urls.length = 0; try { await fn(); } catch (e){ check(k + ' 這一段跑得完', false, String(e.stack || e).slice(0, 700)); } };

  // ───────── D 走勢圖上畫線 ─────────
  await sect('D', async () => {
    const x = await open(browser, emb('9901'), { tag: 'D' }), r = await x.ev(() => ({ first: document.getElementById('tvOvBar').firstElementChild.textContent, hi: tvState.m.hi, lo: tvState.m.lo, bot: tvState.g.bot, top: tvState.g.top })), mid = (r.hi + r.lo) / 2;
    check('圖層那一排最左邊是「✏ 畫線」', /畫線/.test(r.first), r);
    await x.page.click('#tvDrawBtn');
    const p0 = await x.ev(() => ({ on: cdPanelOn(), t: document.getElementById('cdPanel').textContent, tools: [...document.querySelectorAll('#cdPanel [data-cd-tool]')].length, ex: document.getElementById('tvDrawBtn').getAttribute('aria-expanded'), left: document.getElementById('cdPanel').getBoundingClientRect().left, dots: document.querySelectorAll('#cdPanel [data-cd-c]').length }));
    check('按了跳出畫線面板（12 種、6 種顏色），貼在最左邊', p0.on && p0.tools === 12 && p0.dots === 6 && p0.ex === 'true' && p0.left <= 6, p0);
    await x.page.click('#cdPanel [data-cd-tool="hline"]'); const h = await x.ev(() => ({ hint: document.getElementById('cdHint').textContent, vis: !!document.getElementById('cdHint').offsetParent, btn: document.getElementById('tvDrawBtn').textContent, in: document.getElementById('cdHint').parentElement.id }));
    check('選了工具：走勢圖上面寫怎麼畫、按鈕寫現在在畫什麼', /水平線：在圖上點一下/.test(h.hint) && h.vis && /水平線/.test(h.btn) && h.in === 'tvCvWrap', h);
    await x.ev(() => { cdPanelClose(); });
    const hp = r.bot + (r.top - r.bot) * 0.85, a = await px(x, 100, hp); await x.page.mouse.click(a.x, a.y); await x.nap(80);
    let it = await items(x);
    check('水平線：記的是點下去那個價位、那一分鐘，自己一組（不跟 K 線圖混）', it.length === 1 && it[0].tfg === 't' && near(it[0].pts[0].p, hp, (r.top - r.bot) * 0.004) && near(it[0].pts[0].m, 100, 1), it);
    check('真的畫出來了：左、右兩端那個價位都有線', (await ink(x, 5, it[0].pts[0].p)) > 2 && (await ink(x, 200, it[0].pts[0].p)) > 2 && (await ink(x, 5, it[0].pts[0].p + (r.top - r.bot) * 0.05)) === 0);
    const bar = await x.ev(() => { const b = document.getElementById('cdBar'); return { on: !!b && !b.hidden && b.getClientRects().length > 0, t: b && b.textContent }; });
    check('畫完選著，旁邊跳出換顏色／刪除那一條', bar.on && /水平線/.test(bar.t) && /刪除/.test(bar.t), bar);
    await x.page.keyboard.press('Escape'); check('Esc：先取消選取，走勢圖還在', await x.ev(() => !cdw.sel && tvOn()));
    // 趨勢線：拖一段，兩端貼到成交價
    const cl = await x.ev(() => { const f = (s) => { const b = tvState.m.pts.find((q) => q[0] >= s); return b; }; return [f(30), f(150)]; });
    await tool(x, 'trend'); await drag(x, await px(x, cl[0][0], cl[0][1]), await px(x, cl[1][0], cl[1][1])); it = await items(x);
    check('趨勢線：拖一段，兩端吸到走勢線的成交價和那一分鐘', it.length === 2 && it[1].type === 'trend' && near(it[1].pts[0].p, cl[0][1]) && near(it[1].pts[1].p, cl[1][1]) && it[1].pts[0].m === cl[0][0] && it[1].pts[1].m === cl[1][0], { it, cl });
    // 換顏色
    await x.page.click('#cdBar [data-cd-c="#9b27b0"]'); it = await items(x); check('選著的線可以換顏色', it[1].c === '#9b27b0', it[1]);
    // 測漲跌幅
    await x.page.keyboard.press('Escape'); await tool(x, 'range'); await drag(x, await px(x, 20, mid), await px(x, 80, mid * 1.01));
    const rg = await x.ev(() => { const d = cdw.items[cdw.items.length - 1]; return { t: cdBuild(d, d.pts).filter((p) => p.k === 'tx').map((p) => p.t), a: d.pts }; });
    check('測漲跌幅：寫幾％、隔幾分鐘', /％|%/.test(rg.t[0]) && /60 分$|61 分$|59 分$/.test(rg.t[0]), rg);
    // 迴歸通道：跟自己另外算的一樣
    await x.page.keyboard.press('Escape'); await tool(x, 'reg'); await drag(x, await px(x, 40, mid), await px(x, 160, mid));
    const g1 = await x.ev(() => { const d = cdw.items[cdw.items.length - 1], q = cdRegCalc(d.pts, d); return { ty: d.type, q, rv: d.rv, ext: cdRegExt(d), lbl: cdExtLbl(d) }; });
    const cls = []; { const m = new Map(today('9901').map((b) => [(b.ts - T(TODAY, 0)) / 60000, b.close])); let v = null; for (let i = 0; i <= 160; i++){ if (m.has(i)) v = m.get(i); if (i >= 40) cls.push(v); } }
    const ols = (y) => { const n = y.length, ax = (n - 1) / 2, ay = y.reduce((s, v) => s + v, 0) / n, b = y.reduce((s, v, i) => s + (i - ax) * (v - ay), 0) / y.reduce((s, v, i) => s + (i - ax) ** 2, 0), a0 = ay - b * ax; return { a: a0, b, sd: Math.sqrt(y.reduce((s, v, i) => s + (v - a0 - b * i) ** 2, 0) / n) }; }, o1 = ols(cls);
    check('迴歸通道：用那一段每分鐘的成交價算（沒成交的分鐘用前一分鐘），中線、標準差跟另外算的一樣；往右延伸 30 分', g1.ty === 'reg' && g1.q && near(g1.q.alpha, o1.a, 1e-6) && near(g1.q.beta, o1.b, 1e-8) && near(g1.q.sd, o1.sd, 1e-6) && g1.ext === 30 && /30 分/.test(g1.lbl), { g1, o1, n: cls.length });
    await x.shot('D1');
    // 當日 → 3 日：線在同一個時間、同一個價位
    const n0 = (await items(x)).length; await x.page.keyboard.press('Escape'); await x.page.click('#tvOvBar [data-ov-days="3"]'); await x.nap(150);
    const v3 = await x.ev(() => ({ hd: tvState.ov.hd, za: tvState.g.za, px: cdw.items.filter((d) => d.type === 'trend').map((d) => d.pts.map(cdPx))[0] }));
    const r0 = await x.ev(() => { const r = document.getElementById('tvCanvas').getBoundingClientRect(); return [r.left, r.top]; }), w0 = await px(x, cl[0][0], cl[0][1]), w1 = await px(x, cl[1][0], cl[1][1]);
    check('換到 3 日：線還在原來的時間和價位', v3.hd === 2 && v3.za < -500 && near(v3.px[0].x + r0[0], w0.x, 0.6) && near(v3.px[1].x + r0[0], w1.x, 0.6) && near(v3.px[0].y + r0[1], w0.y, 0.6), { v3, w0, w1 });
    // 在前一天畫：時間記前一天的
    await tool(x, 'vline'); const vp = await px(x, -100, mid); await x.page.mouse.click(vp.x, vp.y); await x.nap(60);
    const vt = await x.ev(() => cdw.items[cdw.items.length - 1].pts[0].t); check('3 日上點前一天那一段：記的是前一天那一分鐘', near(vt, T(DAYS[2], 171), 60001), { got: new Date(vt + 288e5).toISOString() });
    await x.page.keyboard.press('Escape'); await tool(x, 'reg'); await drag(x, await px(x, -250, mid), await px(x, -60, mid)); const rp = await x.ev(() => cdw.items[cdw.items.length - 1].rv); check('前一天的迴歸通道：頭尾和標準差記下來', Array.isArray(rp) && rp.length === 3 && rp.every(Number.isFinite), rp);
    await x.shot('D2'); await x.page.keyboard.press('Escape'); await x.page.click('#tvOvBar [data-ov-days="1"]'); await x.nap(120);
    const rr = await x.ev(() => { const d = cdw.items[cdw.items.length - 1]; return cdRegCalc(d.pts, d); }); check('回到當日：前一天畫的通道照樣算得出來（往右延伸到今天看得到）', rr && Number.isFinite(rr.sd), rr);
    // 重新整理、K 線圖看不到、清除只清走勢圖的
    await x.ev(() => { const a = JSON.parse(localStorage.getItem('chartDraw_9901')); a.push({ id: 'k1', type: 'hline', tfg: 'm', c: '#2563eb', pts: [{ t: a[0].pts[0].t, p: a[0].pts[0].p }], text: '' }); localStorage.setItem('chartDraw_9901', JSON.stringify(a)); });
    await x.page.reload({ waitUntil: 'domcontentloaded' }); await x.page.addStyleTag({ content: '#remindModal,.toast{display:none !important}' }); await x.till(() => tvOn() && tvState.m && tvState.m.bars.length > 100 && tvState.g && tvState.ov && tvState.ov.r && cdw.items.length); await x.nap(200);
    const vis = await x.ev(() => ({ n: cdVis().length, all: cdw.items.length })); check('重新整理：線還在；K 線圖上的線這裡看不到', vis.n === n0 + 2 && vis.all === n0 + 3 && (await ink(x, 5, hp)) >= 0, { vis, n0 });
    check('重新整理後真的有畫出來', (await ink(x, 200, (await items(x))[0].pts[0].p)) > 2);
    await x.ev(() => { chartGoTf('m5'); }); await x.till(() => !tvOn() && currentChart.bars && currentChart.bars.length > 50 && currentChart.geom); await x.nap(200); check('切到 K 線：走勢圖的線不會跑到 K 線圖上', await x.ev(() => cdVis().length === 1 && cdVis()[0].id === 'k1'));
    await x.ev(() => { chartGoTf('trend'); }); await x.till(() => tvOn() && tvState.g); await x.nap(150);
    // 選取 → Delete
    const hy = await px(x, 230, (await items(x))[0].pts[0].p); await x.page.mouse.click(hy.x, hy.y); await x.nap(60); const s1 = await x.ev(() => (cdSelItem() || {}).type); await x.page.keyboard.press('Delete'); await x.nap(60);
    check('點一下線＝選取，按 Delete 刪掉', s1 === 'hline' && (await x.ev(() => cdVis().length)) === n0 + 1, s1);
    await x.ev(() => { chartDrawSetTool('clear'); }); await x.nap(60); const cz = await x.ev(() => ({ n: cdVis().length, all: cdw.items.map((d) => d.id) })); check('清除：只清走勢圖上的，K 線圖的不動（先問過）', cz.n === 0 && eq(cz.all, ['k1']) && /走勢圖/.test(x.errors.dialog || ''), { cz, d: x.errors.dialog });
    // 黑底的黑線、文字
    await tool(x, 'note'); const np = await px(x, 60, hp); await x.page.mouse.click(np.x, np.y); await x.till(() => (document.activeElement || {}).id === 'cdText'); await x.page.keyboard.type('壓力'); await x.page.keyboard.press('Enter'); await x.nap(60); it = await items(x); check('文字：點一下直接在圖上打字', it.length === 2 && it[1].text === '壓力' && it[1].type === 'note', it);
    check('黑底：黑色的線畫成淺色', await x.ev(() => cdInk('#111827') !== '#111827'));
    check('整段沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    // 隔天再看：昨天畫的趨勢線延伸到今天
    ST.day = TODAY; const y = await open(browser, emb('9902'), { tag: 'D 隔天' }), ya = await y.ev(() => [tvState.m.pts[60], tvState.m.pts[200]]); await tool(y, 'trend'); await drag(y, await px(y, ya[0][0], ya[0][1]), await px(y, ya[1][0], ya[1][1])); const keep = await y.ev(() => localStorage.getItem('chartDraw_9902')); await y.ctx.close();
    ST.day = NEXT; const z = await open(browser, emb('9902'), { tag: 'D 隔天再看', ls: { chartDraw_9902: keep } }), slope = (ya[1][1] - ya[0][1]) / (ya[1][0] - ya[0][0]), want = ya[1][1] + slope * (271 - ya[1][0] + 50);
    const got = await z.ev(() => { const d = cdw.items[0], [a, b] = d.pts.map(cdPx), g = tvState.g, X = g.L + g.W * (50 - g.za) / (g.zb - g.za); return cdG().inv(a.y + (b.y - a.y) * (X - a.x) / (b.x - a.x)); }); check('昨天畫的趨勢線，今天照同樣的斜率接過來（收盤到開盤之間不佔位置）', near(got, want, 0.02), { got, want });
    check('沒有程式錯誤', !z.errors.length, z.errors); await z.ctx.close();
  });

  // ───────── S 下面的副圖 ─────────
  await sect('S', async () => {
    const net = (b) => b.big_buy_amount - b.big_sell_amount, sum = (a, f) => a.reduce((s, b) => s + f(b), 0), fmt = (v) => (v > 0 ? '+' : '') + (Math.abs(v) >= 1e8 ? (v / 1e8).toFixed(2) + '億' : Math.round(v / 1e4).toLocaleString('en-US') + '萬');
    const x = await open(browser, emb('9903'), { tag: 'S' }), head = () => x.ev(() => [...document.querySelectorAll('#tvSubs .tv-sub')].map((d) => ({ k: d.querySelector('select').value, v: d.querySelector('b').textContent, c: d.querySelector('b').className, n: d.querySelector('.tv-lb').textContent }))), a = today('9903');
    let h = await head(); check('內定就有一格「主力(累)・金額」，數字＝今天每分鐘大戶買進減賣出加起來', h.length === 1 && h[0].k === 'amt' && h[0].v === fmt(sum(a, net)) && h[0].c === (sum(a, net) > 0 ? 'tv-up' : 'tv-dn'), { h, want: fmt(sum(a, net)) });
    check('當日、今天從開盤就有資料：不去要前幾天的', (await x.ev(() => tvSubF.size)) === 0);
    const al = await x.ev(() => { const a = document.getElementById('tvCanvas').getBoundingClientRect(), b = document.querySelector('.tv-sub-c canvas').getBoundingClientRect(); return [a.left - b.left, a.width - b.width, b.top - a.bottom, b.height]; });
    check('副圖跟走勢圖左右對齊、在走勢圖下面', near(al[0], 0) && near(al[1], 0) && al[2] >= 0 && al[3] >= 58, al);
    // 滑鼠：同一分鐘
    const mp = await px(x, 120, 0); await x.page.mouse.move(mp.x, al[2] + (await x.ev(() => document.querySelector('.tv-sub-c').getBoundingClientRect().top + 20)) - al[2]); await x.nap(120);
    h = await head(); const s120 = sum(a.filter((b) => (b.ts - T(TODAY, 0)) / 60000 <= 120), net), hv = await x.ev(() => ({ tip: document.getElementById('tvTip').textContent, on: !document.getElementById('tvTip').hidden })); check('滑鼠指副圖：數字換成那一分鐘的累計，上面走勢圖同一分鐘也有十字線', h[0].v === fmt(s120) && /11:0\d/.test(h[0].n) && hv.on && /11:0\d/.test(hv.tip), { h, want: fmt(s120), hv });
    await x.page.mouse.move(5, 5); await x.nap(100);
    // 3 日：每天從 0 重來
    await x.page.click('#tvOvBar [data-ov-days="3"]'); await x.till(() => tvSubF.get('9903') && tvSubF.get('9903').st === 'ok'); await x.nap(150);
    const d3 = await x.ev(() => tvSubRows().map((d) => ({ day: d.day, n: d.rows.length, last: d.rows[d.rows.length - 1].amt, io: d.rows[d.rows.length - 1].io }))), want = DAYS.slice(1).map((d) => sum(M1['9903'][d], net));
    check('3 日：前兩天用後端存好的 5 分鐘主力，每天從 0 重新累計', eq(d3.map((d) => d.day), DAYS.slice(1)) && d3.every((d, i) => near(d.last, want[i], 1)) && hits(/force5range/) === 1, { d3, want, n: hits(/force5range/) });
    await x.shot('S1');
    // 換一種
    const pick = async (k, slot) => { await x.page.selectOption('#tvSubs [data-sub="' + (slot || 'sub') + '"] select', k); await x.nap(80); return head(); };
    h = await pick('io'); const io = sum(a, (b) => b.buy_volume - b.sell_volume), io3 = await x.ev(() => tvSubRows().map((d) => d.rows[d.rows.length - 1].io)), wio = DAYS.slice(1).map((d) => sum(M1['9903'][d], (b) => b.buy_volume - b.sell_volume)); check('外盤−內盤：前兩天有存的也畫出來，每天從 0 重來', h[0].v === (io > 0 ? '+' : '') + io.toLocaleString('en-US') + '張' && h[0].n === '' && eq(io3, wio), { h, io3, wio });
    h = await pick('lot'); let lp = null; const lot = Math.round(sum(a, (b) => net(b) / (b.close * 1000))); check('主力張數＝金額除以那一分鐘的成交價', h[0].v === (lot > 0 ? '+' : '') + lot.toLocaleString('en-US') + '張', { h, lot, lp });
    h = await pick('ret'); check('散戶＝外盤−內盤再扣掉主力', near(Number(h[0].v.replace(/[+,張]/g, '')), io - sum(a, (b) => net(b) / (b.close * 1000)), 1), h);
    h = await pick('dir'); const tr = await x.ev(() => { const r = tvState.ov.r; return [r.trend[r.n - 1], r.cnt[r.n - 1]]; }); check('多空趨勢・天燈數：跟圖上底色同一條規則', h[0].v === (tr[0] > 0 ? '多方趨勢' : tr[0] < 0 ? '空方趨勢' : '沒有方向') + (tr[1] ? '・' + (tr[1] > 0 ? '天燈 ' : '地燈 ') + Math.abs(tr[1]) : ''), { h, tr });
    // 第二格、收起來、記住
    await x.page.click('#tvOvMore'); await x.page.selectOption('#tvOvPop [data-ov-sel="sub2"]', 'amt'); await x.nap(100); h = await head(); check('「圖層 ▾」可以多開一格', h.length === 2 && h[1].k === 'amt' && h[1].v === fmt(sum(a, net)), h);
    await x.shot('S2'); await x.page.keyboard.press('Escape'); await x.page.click('#tvSubs [data-sub-x="sub"]'); await x.nap(80); h = await head(); check('✕ 收起來', h.length === 1 && h[0].k === 'amt', h);
    await x.page.reload({ waitUntil: 'domcontentloaded' }); await x.till(() => tvOn() && tvState.m && tvState.m.bars.length > 100 && document.querySelector('#tvSubs b') && document.querySelector('#tvSubs b').textContent); h = await head(); check('重新整理：照樣是剛剛那一種', h.length === 1 && h[0].k === 'amt' && (await x.ev(() => tvOvCfg().sub)) === 'off', h);
    // 單筆 20 張
    await x.ev(() => { localStorage.setItem('forceAlgo', 'single20'); forceAlgo = 'single20'; tvRender(); }); await x.nap(80); h = await head(); check('主力算法照 K 線圖切的那一種（單筆 20 張）', h[0].v === fmt(sum(a, (b) => b.main_net_amount)), h);
    check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    ST.noForce = true; const y = await open(browser, emb('9904'), { tag: 'S 前幾天抓不到', ls: { tvOv: '{"days":3}' } }); await y.till(() => tvSubF.get('9904') && tvSubF.get('9904').st === 'fail'); await y.nap(80);
    const yh = await y.ev(() => [document.querySelector('#tvSubs b').textContent, document.querySelector('#tvSubs .tv-lb').textContent]); check('前幾天抓不到：今天的照畫，旁邊照實寫', yh[0] === fmt(sum(today('9904'), net)) && /抓不到/.test(yh[1]), yh); await y.ctx.close(); ST.noForce = false;
    const z = await open(browser, emb('9904'), { tag: 'S 矮的格子', w: 700, h: 330 }); check('很矮的格子不放副圖', await z.ev(() => !document.getElementById('tvSubs'))); await z.ctx.close();
  });

  // ───────── 多檔走勢 ─────────
  const tvmSt = (x) => x.ev(() => ({ host: TVM.host, n: TVM.n, sel: TVM.sel, max: TVM.max, codes: TVM.codes.map((p) => p.c), ls: JSON.parse(localStorage.getItem('tvMulti') || 'null'), heads: [...document.querySelectorAll('.tvm-p .nm')].map((b) => b.textContent), box: [...document.querySelectorAll('.tvm-p')].filter((d) => d.offsetWidth).map((d) => { const r = d.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }), on: [...document.querySelectorAll('.tvm-p')].findIndex((d) => d.classList.contains('on')) }));
  const pane = (x, i, f, a) => x.ev(([k, src, v]) => { const w = tvmWin(k); return w.eval('(' + src + ')')(v); }, [i, String(f), a]);
  const ready = (x, codes) => x.till((cs) => TVM.box && cs.every((c, i) => { const w = tvmWin(i); try { return w.tvOn() && w.tvState.m && w.tvState.m.code === c && w.tvState.m.bars.length > 100 && w.tvState.g && w.tvState.ov && w.tvState.ov.st !== 'load'; } catch (_){ return false; } }), codes, 260);
  const seed = (codes, n, sel) => ({ tvMulti: JSON.stringify({ n: n, sel: sel || 0, codes: codes.map((c) => ({ c, n: NAME(c) })), rec: [] }) });

  // ═════════ E：畫線、副圖跟左右拖、換股票、隔天一起用（2026-12-31 複查找到的） ═════════
  await sect('E', async () => {
    let x = await open(browser, emb('9901'), { tag: 'E' }); const bar = () => x.ev(() => { const b = document.getElementById('cdBar'); return !!b && !b.hidden; }), zz = () => x.ev(() => tvState.zoom), mid = await x.ev(() => (tvState.m.hi + tvState.m.lo) / 2);
    await tool(x, 'trend'); await drag(x, await px(x, 60, mid), await px(x, 150, mid)); check('選了畫線工具時按住拖：是畫線，圖不會跟著跑', (await items(x)).length === 1 && (await zz()) === null, [await items(x), await zz()]);
    await x.page.keyboard.press('Escape'); await drag(x, await px(x, 60, mid), await px(x, 60, mid)); const i0 = (await items(x))[0]; await drag(x, await px(x, 105, mid), await px(x, 105, mid + 0.6)); const i1 = (await items(x))[0];
    check('拖一條畫好的線：線在動，圖不會跟著跑', i1.pts[0].p > i0.pts[0].p && (await zz()) === null, [i0.pts, i1.pts, await zz()]);
    await x.page.keyboard.press('Escape'); const p0 = await px(x, 200, mid - 1); await drag(x, p0, { x: p0.x + 100, y: p0.y }); const z1 = await zz(), i2 = (await items(x))[0], ln = await ink(x, 105, i2.pts[0].p);
    check('按住空白的地方拖：圖往右走，線還是在原來那幾分鐘', !!z1 && z1.a < -30 && eq(i2.pts, i1.pts) && ln > 0, [z1, i2.pts, ln]);
    const sb = await x.ev(() => { const c = document.querySelector('.tv-sub-c canvas'), g = tvState.g, d = c.width / c.clientWidth, X = Math.round((g.L + g.W * (0 - g.za) / (g.zb - g.za)) * d), q = (a) => { const v = c.getContext('2d').getImageData(a, 0, 1, c.height).data; let n = 0; for (let i = 0; i < v.length; i += 4) if (Math.max(v[i], v[i + 1], v[i + 2]) - Math.min(v[i], v[i + 1], v[i + 2]) > 90) n++; return n; }; let l = 0, r = 0; for (let k = 6; k < 40; k++){ l += q(X - k); r += q(X + k + 30); } return [l, r]; });
    check('下面的副圖一起往右走：開盤以前那一段是空的', sb[0] === 0 && sb[1] > 0, sb); await x.shot('E1');
    await x.page.mouse.dblclick(p0.x, p0.y); await x.nap(150); check('連點兩下回到整天（沒選畫線工具時）', (await zz()) === null);
    await tool(x, 'reg'); await drag(x, await px(x, 40, mid), await px(x, 160, mid)); const lb = []; for (let i = 0; i < 6; i++){ lb.push(await x.ev(() => document.querySelector('#cdBar [data-cd-ext]').textContent)); await x.page.click('#cdBar [data-cd-ext]'); await x.nap(40); }
    check('迴歸通道「往右延伸」：每一種都按得到', new Set(lb.slice(0, 5)).size === 5 && lb[5] === lb[0], lb);
    const on = await bar(); await x.ev(() => openStockChart('9999', '沒資料', 'trend')); await x.nap(700); const off = await bar(); await x.page.keyboard.press('Delete'); await x.nap(60); check('換到還沒有資料的股票：上一檔的浮動列收起來，按 Delete 也不會刪到上一檔的線', on && !off && await x.ev(() => JSON.parse(localStorage.getItem('chartDraw_9901')).length === 2), [on, off]);
    check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    // 迴歸通道：當天、隔天、隔天換顏色，價位都一樣
    x = await open(browser, emb('9902'), { tag: 'E 迴歸' }); const m2 = await x.ev(() => (tvState.m.hi + tvState.m.lo) / 2), pr = () => x.ev(() => { const d = cdw.items[0]; const q = cdRegCalc(d.pts, d); return [q.alpha, q.alpha + q.beta * (q.i1 - q.i0), q.sd].map((v) => v.toFixed(4)).join(' '); }); await tool(x, 'reg'); await drag(x, await px(x, 200, m2), await px(x, 245, m2)); await x.page.keyboard.press('Escape'); const v1 = await pr(), keep = await x.ev(() => localStorage.getItem('chartDraw_9902')); await x.ctx.close();
    ST.day = NEXT; x = await open(browser, emb('9902'), { tag: 'E 隔天', ls: { chartDraw_9902: keep, tvOv: '{"days":3}' } }); const v2 = await pr(); await x.ev(() => { cdSelect(cdw.items[0].id); }); await x.nap(60); await x.ev(() => document.querySelectorAll('#cdBar [data-cd-c]')[1].click()); await x.nap(60); const v3 = await pr(); check('迴歸通道：隔天再開、換顏色，價位都不變', v1.length > 5 && v1 === v2 && v1 === v3, [v1, v2, v3]); await x.ctx.close(); ST.day = TODAY;
    // 期貨：日盤畫的線到夜盤先不畫；加權（5 分K）：畫線用的價＝畫面那條線
    x = await open(browser, emb('9904'), { tag: 'E 期貨' }); const fu = await x.ev(() => { const m0 = tvState.m, P = (a) => [{ t: Date.parse(m0.date + 'T10:00:00+08:00'), p: a }, { t: Date.parse(m0.date + 'T11:00:00+08:00'), p: a }], S = (s) => { tvState.m = Object.assign({}, m0, { fut: true, sess: Object.assign({}, m0.sess, { s: s }) }); return cdVis().map((d) => d.id).join(); }; const it0 = cdw.items; cdw.items = [{ id: 1, type: 'trend', tfg: 't', ss: 525, pts: P(100) }, { id: 2, type: 'hline', tfg: 't', ss: 525, pts: P(100) }, { id: 3, type: 'trend', tfg: 't', pts: P(100) }]; const r = [S(525), S(900), S(525)]; tvState.m = m0; cdw.items = it0; return r; }); check('期貨：日盤畫的斜線到夜盤先不畫，水平線照畫，回日盤又出現', eq(fu, ['1,2,3', '2,3', '1,2,3']), fu); await x.ctx.close();
    x = await open(browser, emb('IDX_TAIEX'), { raw: 1 }); await x.till(() => tvOn() && tvState.m && tvState.m.code === 'IDX_TAIEX' && tvState.m.pts.length > 20 && tvState.g); const ix = await x.ev(() => { const m = tvState.m, B = cdTvBars(), pt = m.pts, a = B.a || B.bars || B; let d = 0, n = 0; const T0 = cdTvT(); for (let k = 0; k + 1 < pt.length; k++){ if (pt[k + 1][0] - pt[k][0] !== 5) continue; for (let j = 1; j < 5; j++){ const w = pt[k][1] + (pt[k + 1][1] - pt[k][1]) * j / 5, b = a[T0.d0 + pt[k][0] + j]; if (b){ d = Math.max(d, Math.abs(b.close - w) / w); n++; } } } return [n, d]; }); check('加權（5 分K）：畫線用的價就在畫面那條線上', ix[0] > 100 && ix[1] < 1e-9, ix); await x.ctx.close();
    // 副圖：時間跟說明框一樣；今天的主力資料晚開始也不會漏
    x = await open(browser, emb('9903'), { tag: 'E 副圖' }); const h = await px(x, 120, 0); await x.page.mouse.move(h.x, await x.ev(() => document.querySelector('.tv-sub-c').getBoundingClientRect().top + 20)); const tq = await x.till(() => !document.getElementById('tvTip').hidden && /\d\d:\d\d/.test(document.getElementById('tvTip').textContent), 0, 50); const tm = await x.ev(() => [(/(\d\d:\d\d)/.exec(document.getElementById('tvTip').textContent) || [])[1], document.querySelector('#tvSubs .tv-lb').textContent, JSON.stringify(tvState.hover), !!tvState.g]); check('滑鼠停在副圖：寫的時間跟說明框同一分鐘', tq && !!tm[0] && tm[1].includes(tm[0]), tm); await x.ctx.close();
    const all = M1['9903'][TODAY].reduce((q, b) => q + b.big_buy_amount - b.big_sell_amount, 0);
    ST.late = 27; x = await open(browser, emb('9903'), { tag: 'E 晚開始' }); await x.till(() => tvSubF.get('9903') && tvSubF.get('9903').st === 'ok'); await x.nap(150); const lt = await x.ev(() => { const r = tvSubRows(); return r[r.length - 1].rows.slice(-1)[0].amt; }); check('今天的主力從 09:27 才有 1 分K 的：前面用 5 分鐘那份補，整天加起來一塊不差', near(lt, all, 1), [lt, all]); await x.ctx.close(); ST.late = 0;
  });

  await sect('P', async () => {
    const x = await open(browser, '/pick', { w: 1600, h: 900, tag: 'P', ls: seed(['9901', '9902'], 2) });
    check('選股頁「查個股」那一排有「⊞ 多檔走勢」', await x.till(() => typeof SPK !== 'undefined' && SPK.on && document.querySelector('.spk-find [data-tvm-open="pick"]') && document.querySelector('.spk-find [data-tvm-open="pick"]').offsetWidth > 0));
    urls.length = 0; await x.page.click('[data-tvm-open="pick"]');
    check('開起來是上次那兩檔，兩格都是走勢圖', await ready(x, ['9901', '9902']), await tvmSt(x)); let s = await tvmSt(x);
    check('兩檔左右並排、一樣寬，蓋在 K 線圖上', s.box.length === 2 && s.box[0][1] === s.box[1][1] && Math.abs(s.box[0][2] - s.box[1][2]) <= 1 && s.box[1][0] > s.box[0][0], s);
    check('按鈕亮著、鍵盤讀得到', await x.ev(() => document.querySelector('[data-tvm-open="pick"]').getAttribute('aria-pressed') === 'true' && document.querySelector('[data-tvm-n="2"]').getAttribute('aria-pressed') === 'true'));
    check('格子只抓走勢圖要的：不載底下的 K 線（沒有任何分K回補、主力回補）', hits(/\/api\/(bars5range|bars1mrange|bars|force-backfill|open-volume|extra-holder|revenue-chart|warrant-mf)\/?(99|\?)/) === 0, urls.filter((u) => /99\d\d/.test(u)));
    check('前一天的 K 棒：一檔只問一次 Yahoo 那份', hits(/bars5ext\/9901/) === 1 && hits(/bars5ext\/9902/) === 1, urls.filter((u) => /bars5ext/.test(u)));
    check('格子裡沒有標題列、沒有自己那排開關（外面共用一排）', await pane(x, 0, () => { const v = (q) => { const e = document.querySelector(q); return !!e && e.getClientRects().length > 0; }; return !v('.chart-modal-head') && !v('#tvOvBar') && v('#tvCanvas'); }));
    await x.shot('P1');
    // 開關共用
    const st0 = await pane(x, 1, () => tvState.ov.cfg.days); await x.page.click('.tvm-bar [data-ov-days="3"]'); await x.till(() => [0, 1].every((i) => tvmWin(i).tvState.ov.cfg.days === 3 && tvmWin(i).tvState.ov.hd >= 1));
    check('按「3日」：每一格一起換', st0 === 1 && (await pane(x, 0, () => tvState.ov.cfg.days)) === 3 && (await pane(x, 1, () => tvState.ov.cfg.days)) === 3 && await x.ev(() => document.querySelector('.tvm-bar [data-ov-days="3"]').getAttribute('aria-pressed') === 'true'), await pane(x, 0, () => tvState.ov.hd));
    const cd0 = await x.ev(() => tvOvCfg().cdp); await x.page.click('.tvm-bar [data-ov="cdp"]'); await x.till((v) => tvmWin(1).tvState.ov.cfg.cdp === !v, cd0); const cd1 = [cd0, await pane(x, 0, () => tvState.ov.cfg.cdp), await pane(x, 1, () => tvState.ov.cfg.cdp), await x.ev(() => document.querySelector('.tvm-bar [data-ov="cdp"]').getAttribute('aria-pressed'))]; check('CDP 開關：每一格跟著', eq(cd1, [cd0, +!cd0, +!cd0, String(!cd0)]), cd1);
    await x.page.click('.tvm-bar [data-ov-pop="all"]'); await x.nap(80); check('「圖層 ▾」的小視窗開在外面這一頁', await x.ev(() => !!tvOvPopEl() && tvOvPopEl().getClientRects().length > 0)); await x.page.keyboard.press('Escape'); await x.nap(80);
    check('Esc 先關小視窗，多檔走勢還在', await x.ev(() => !tvOvPopEl() && TVM.host === 'pick')); await x.page.click('.tvm-bar [data-ov-days="1"]'); await x.nap(150);
    // 選取＋從名單點
    const cv = await x.ev(() => { const r = document.querySelector('[data-tvm-i="1"] iframe').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }); await x.page.mouse.click(cv.x, cv.y); await x.nap(150); s = await tvmSt(x); check('點第 2 格的圖：選取第 2 格', s.sel === 1 && s.on === 1 && s.ls.sel === 1, s);
    check('選取的那格更新得快、別格慢', (await pane(x, 1, () => tvPaneActive())) === true && (await pane(x, 0, () => tvPaneActive())) === false);
    await x.ev(() => { STOCK_NAME_CACHE['9905'] = '測試戊'; spkPick('9905', false); }); check('從名單點一檔：換掉選取的那一格，別格不動', await ready(x, ['9901', '9905']), await tvmSt(x)); s = await tvmSt(x);
    check('標題、記住的都換了', s.heads[1].startsWith('9905 測試戊') && eq(s.ls.codes.map((p) => p.c), ['9901', '9905']) && s.ls.rec[0].c === '9905', s);
    await x.ev(() => { SPK.code = '9907'; spkChartShow(); }); await x.nap(200); check('換條件時名單自己跳到第一檔：格子不動', eq((await tvmSt(x)).codes, ['9901', '9905']));
    // 點代號搜尋
    await x.page.click('[data-tvm-i="0"] .nm'); await x.nap(120); const pop = await x.ev(() => { const e = tvmPopEl(), r = e && e.getBoundingClientRect(); return { on: !!e, f: document.activeElement && document.activeElement.id, h: e && [...e.querySelectorAll('h5')].map((q) => q.firstChild.textContent), c: e && [...e.querySelectorAll('[data-tvm-c]')].map((b) => b.dataset.tvmC), r: r && r.right <= innerWidth && r.bottom <= innerHeight + 1 }; });
    check('點代號：跳出搜尋，下面是最近看過＋大盤與期貨', pop.on && pop.f === 'tvmQ' && eq(pop.h, ['最近看過', '大盤與期貨']) && pop.c.includes('9905') && pop.c.includes('IDX_TAIEX') && pop.c.includes('IDX_TXF') && pop.r, pop); await x.shot('P2');
    await x.ev(() => { STOCK_NAME_CACHE['9912'] = '測試丑'; }); await x.page.fill('#tvmQ', '測試丑'); await x.nap(80); const fd = await x.ev(() => [[...document.querySelectorAll('#tvmPop [data-tvm-c]')].map((b) => b.dataset.tvmC), document.getElementById('tvmQ').value, STOCK_NAME_CACHE['9912'], tvmFind('測試丑'), spkFindList('測試丑')]); check('打名稱找得到', eq(fd[0], ['9912']), fd); await x.page.keyboard.press('Enter');
    check('按 Enter 換掉那一格', await ready(x, ['9912', '9905']) && await x.ev(() => !tvmPopEl()), await tvmSt(x));
    await x.page.click('[data-tvm-i="1"] .nm'); await x.page.fill('#tvmQ', '加權'); await x.nap(60); await x.page.keyboard.press('Enter'); check('打「加權」：換成加權指數的走勢', await x.till(() => { const w = tvmWin(1); return TVM.codes[1].c === 'IDX_TAIEX' && w.tvState.m && w.tvState.m.code === 'IDX_TAIEX' && w.tvState.m.bars.length > 20; }), await tvmSt(x));
    await x.page.click('[data-tvm-i="1"] .nm'); await x.nap(60); await x.page.click('#tvmPop [data-tvm-clr]'); check('清除紀錄', await x.ev(() => !TVM.rec.length && !document.querySelector('#tvmPop [data-tvm-clr]'))); await x.page.keyboard.press('Escape'); await x.nap(60); check('Esc 只關搜尋', await x.ev(() => !tvmPopEl() && TVM.host === 'pick'));
    // 3 檔、4 檔
    await x.page.click('[data-tvm-n="4"]'); await x.till(() => TVM.codes.length === 4 && [2, 3].every((i) => { const w = tvmWin(i); return w && w.tvOn && w.tvOn() && w.tvState.m; }), 0, 260); s = await tvmSt(x); check('4 檔：兩排兩欄，前兩格沒有重新載入', s.box.length === 4 && s.box[0][1] === s.box[1][1] && s.box[2][1] > s.box[0][1] && new Set(s.codes).size === 4 && (await pane(x, 0, () => tvState.code)) === '9912', s); await x.shot('P3');
    await x.page.click('[data-tvm-n="3"]'); await x.nap(200); s = await tvmSt(x); check('3 檔：三欄', s.box.length === 3 && s.box.every((b) => b[1] === s.box[0][1]), s); await x.shot('P4');
    check('格子窄：只有走勢圖，不疊報價', /tv-XS/.test(await pane(x, 0, () => document.getElementById('tvRoot').className)), await pane(x, 0, () => document.getElementById('tvRoot').className));
    // 放大
    await x.page.click('[data-tvm-i="0"] [data-tvm-max]'); await x.nap(400); s = await tvmSt(x); const big = await pane(x, 0, () => ({ lay: document.getElementById('tvRoot').className, sub: !!document.querySelector('#tvSubs .tv-sub-c') })); check('放大：只剩那一格，右邊多報價明細、下面多主力累計', s.box.length === 1 && s.max === 0 && /tv-(M|L)/.test(big.lay) && big.sub, { s, big }); await x.shot('P5');
    await x.page.keyboard.press('Escape'); await x.nap(200); s = await tvmSt(x); check('Esc 先縮回', s.max === -1 && s.box.length === 3 && s.host === 'pick', s);
    // 畫線
    await x.page.click('[data-tvm-i="0"] [data-tvm-draw]'); await x.nap(250); check('格子裡可以畫線', await pane(x, 0, () => cdPanelOn())); await pane(x, 0, () => cdPanelClose());
    // 格子裡按 Esc、回 K 線
    await x.page.mouse.click(cv.x - 500, cv.y); await x.nap(100); await x.page.keyboard.press('Escape'); await x.nap(250); check('在格子裡按 Esc：關掉多檔走勢，回 K 線圖', await x.ev(() => !TVM.host && !document.getElementById('tvmBox') && document.getElementById('spkFrame').getClientRects().length > 0 && !document.querySelector('.spk-fw').classList.contains('tvm-on')));
    await x.page.click('[data-tvm-open="pick"]'); await x.nap(200); s = await tvmSt(x); check('再打開：照上次的 3 檔', s.n === 3 && s.codes[0] === '9912', s);
    await x.ev(() => spkClose()); await x.nap(150); check('離開選股頁：一起關掉', await x.ev(() => !TVM.host && !document.getElementById('tvmBox')));
    check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    // 第一次、壞的存檔
    const y = await open(browser, '/pick', { w: 1366, h: 768, tag: 'P 第一次', ls: { tvMulti: '{"n":9,"codes":[{"c":"<b>"},{"c":"ICX_XX"}],"rec":5}' } }); await y.till(() => SPK.on && document.querySelector('[data-tvm-open="pick"]')); await y.ev(() => { STOCK_NAME_CACHE['9903'] = '測試丙'; SPK.code = '9903'; }); await y.page.click('[data-tvm-open="pick"]'); await y.nap(300); s = await tvmSt(y);
    check('第一次（或存壞了）：兩檔，第一格是現在看的那檔', s.n === 2 && s.codes[0] === '9903' && s.codes.length === 2 && s.codes.every((c) => /^\d{4}/.test(c)), s); await y.shot('P6');
    const ov = await y.ev(() => { const b = document.querySelector('.tvm-bar'), m = document.querySelector('.spk-maxb').getBoundingClientRect(), hit = [...b.querySelectorAll('button,select')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > m.left && r.left < m.right && r.bottom > m.top && r.top < m.bottom; }).map((e) => e.textContent); return { hit, over: b.scrollWidth - b.clientWidth }; }); check('1366 寬：上面那排不會蓋到「放大」鈕、不會超出去', !ov.hit.length && ov.over <= 1, ov);
    check('沒有程式錯誤（第一次）', !y.errors.length, y.errors); await y.ctx.close();
  });

  await sect('X', async () => {
    const x = await open(browser, '/', { w: 1600, h: 900, tag: 'X', ls: seed(['9903', '9904'], 2) }); await x.till(() => typeof openXqBoard === 'function' && typeof xqbSetPane === 'function');
    await x.ev(() => { openXqBoard({}); }); await x.nap(400); check('看盤版面上面有「⊞ 多檔走勢」', await x.ev(() => !!document.querySelector('.xqb-head [data-tvm-open="xqb"]') && document.querySelector('.xqb-head [data-tvm-open="xqb"]').offsetWidth > 0));
    const before = await x.ev(() => JSON.stringify(xqb.panes)); await x.page.click('[data-tvm-open="xqb"]'); check('開起來：右邊換成兩格走勢圖', await ready(x, ['9903', '9904']) && await x.ev(() => !document.getElementById('xqbGrid').getClientRects().length), await tvmSt(x)); await x.shot('X1');
    await x.ev(() => xqbSetPane(xqb.active, '9907', '測試庚')); check('清單點股票：換掉選取的那一格，原本的 K 線格子不動', await ready(x, ['9907', '9904']) && before === await x.ev(() => JSON.stringify(xqb.panes)), await tvmSt(x));
    await x.page.keyboard.press('Escape'); await x.nap(200); check('Esc：先關多檔走勢，看盤版面還在', await x.ev(() => !TVM.host && !document.getElementById('xqBoard').hidden && document.getElementById('xqbGrid').getClientRects().length > 0));
    await x.page.click('[data-tvm-open="xqb"]'); await x.nap(200); await x.page.click('[data-xqb-layout="2x1"]'); await x.nap(200); check('按版面鈕：回到 K 線格子', await x.ev(() => !TVM.host && xqb.layout === '2x1'));
    await x.page.click('[data-tvm-open="xqb"]'); await ready(x, ['9907', '9904']); await pane(x, 1, () => { tvMkGoBig(); }); await x.nap(300); check('格子裡右下小 K 線按「大圖」：回到那一檔的 K 線圖', await x.ev(() => !TVM.host && xqb.panes[xqb.active].code === '9904' && /^(m\d+|daily)$/.test(xqb.panes[xqb.active].tf)), await x.ev(() => xqb.panes[xqb.active]));
    await x.page.click('[data-tvm-open="xqb"]'); await x.nap(150); await x.ev(() => closeXqBoard()); await x.nap(100); check('關掉看盤版面：一起關', await x.ev(() => !TVM.host && !document.getElementById('tvmBox')));
    check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  });

  // ═════════ R：多檔走勢（2026-12-31 複查找到的） ═════════
  await sect('R', async () => {
    const pick = async (tag, codes, o) => { const x = await open(browser, '/pick', Object.assign({ w: 1600, h: 900, tag: 'R ' + tag, ls: seed(codes || ['9901', '9902'], 2) }, o || {})); await x.till(() => typeof SPK !== 'undefined' && SPK.on && document.querySelector('.spk-find [data-tvm-open="pick"]') && document.querySelector('.spk-find [data-tvm-open="pick"]').offsetWidth > 0); return x; };
    // 半夜（1 分K 清空）
    ST.no1m = true; ST.at = '2026-12-18T01:00:00+08:00'; ST.day = TODAY; let x = await pick('半夜'); await x.page.click('[data-tvm-open="pick"]'); const n = () => x.ev(() => { const w = tvmWin(0); return [w.eval('currentChart.code'), w.tvState.m ? w.tvState.m.bars.length : 0]; });
    check('半夜 1 分K 清空：用 5 分K 補畫最後一盤，不是空的', await x.till(() => { const w = tvmWin(0); return w && w.tvState && w.tvState.m && w.tvState.m.bars.length > 20; }), await n());
    await x.ev(() => tvmPut('IDX_TAIEX', '', 0)); await x.till(() => tvmWin(0).tvState.m && tvmWin(0).tvState.m.code === 'IDX_TAIEX'); await x.ev(() => tvmPut('9901', '', 0)); check('半夜換成加權再換回來：圖還在', await x.till(() => { const w = tvmWin(0); return w.tvState.m && w.tvState.m.code === '9901' && w.tvState.m.bars.length > 20; }), await n()); check('沒有程式錯誤（半夜）', !x.errors.length, x.errors); await x.ctx.close(); ST.no1m = false; ST.at = '';
    // 還在載入就點股票、第一次載入失敗
    ST.page = (u) => (/tvm=1/.test(u) ? { delay: 700 } : null); x = await pick('載入中'); await x.page.click('[data-tvm-open="pick"]'); await x.nap(60); const lo = await x.ev(() => !document.querySelector('[data-tvm-i="0"] iframe')._ok); await x.ev(() => spkPick('9905', false)); await ready(x, ['9905', '9902']); await x.nap(500); let s = await tvmSt(x); check('格子還在載入時點股票：最後是點的那一檔', lo && s.codes[0] === '9905' && s.heads[0].startsWith('9905') && s.ls.codes[0].c === '9905' && (await pane(x, 0, () => tvState.code)) === '9905', s); await x.ctx.close();
    let k = 0; ST.page = (u) => (/tvm=1/.test(u) && /code=9901/.test(u) && k++ < 1 ? { fail: true } : null); x = await pick('載入失敗'); await x.page.click('[data-tvm-open="pick"]'); await ready(x, ['9902'].map(() => '9902'), 1); await x.nap(1500); await x.ev(() => spkPick('9905', false)); check('第一次載入失敗：再點股票就載得起來', await ready(x, ['9905', '9902']), await tvmSt(x)); await x.ctx.close(); ST.page = null;
    // 大盤產業正開著指數 K 線
    x = await pick('大盤產業'); await x.ev(() => { SPK.code = '9903'; }); await x.page.click('[data-sdx-on]'); await x.nap(200); await x.ev(() => sdxIdxOpen('TAIEX')); await x.nap(500); await x.page.click('[data-tvm-open="pick"]'); await ready(x, ['9901', '9902']); await x.ev(() => { spkRender(); }); await x.nap(6000); check('大盤產業開著指數 K 線時打開多檔走勢：過 6 秒還在', await x.ev(() => TVM.host === 'pick' && !SDX.show));
    await x.ev(() => sdxIdxOpen('TAIEX')); await x.nap(200); s = await tvmSt(x); check('多檔走勢開著時點「加權指數」那張卡：換掉選取的那一格', s.host === 'pick' && s.codes[0] === 'IDX_TAIEX', s);
    await x.page.click('[data-tvm-i="0"] [data-tvm-max]'); await x.nap(300); await pane(x, 0, () => { tvMkGoBig(); }); await x.nap(400); const bg = await x.ev(() => [SPK.code, document.getElementById('spkStock').textContent, TVM.host, !document.getElementById('xqBoard').hidden, xqb.panes[0].code]); check('指數那一格按「大圖」：用看盤版面開它的 K 線，選股頁不會把指數當股票', bg[0] === '9903' && !/IDX_/.test(bg[1]) && bg[2] === 'pick' && bg[3] && bg[4] === 'IDX_TAIEX', bg); check('沒有程式錯誤（大盤產業）', !x.errors.length, x.errors); await x.ctx.close();
    // Esc 的順序
    x = await pick('Esc'); await x.page.click('[data-tvm-open="pick"]'); await ready(x, ['9901', '9902']); await x.page.click('[data-tvm-i="0"] [data-tvm-draw]'); await x.nap(200); const on = await pane(x, 0, () => cdPanelOn()); await x.page.keyboard.press('Escape'); await x.nap(200); check('選股頁：畫線面板開著按 Esc，只關面板', on && (await x.ev(() => TVM.host)) === 'pick' && !(await pane(x, 0, () => cdPanelOn()))); await x.ctx.close();
    x = await open(browser, '/', { w: 1600, h: 900, tag: 'R 看盤', ls: seed(['9903', '9904'], 2) }); await x.till(() => typeof openXqBoard === 'function'); await x.ev(() => { openXqBoard({}); }); await x.nap(300); await x.page.click('[data-tvm-open="xqb"]'); await ready(x, ['9903', '9904']);
    await x.page.click('.tvm-bar [data-ov-pop="col"]'); await x.nap(80); await x.page.keyboard.press('Escape'); await x.nap(120); const e1 = await x.ev(() => [TVM.host, !!tvOvPopEl()]); await x.page.click('[data-tvm-i="0"] .nm'); await x.nap(80); await x.page.click('#tvmPop h5'); await x.page.keyboard.press('Escape'); await x.nap(120); const e2 = await x.ev(() => [TVM.host, !!tvmPopEl()]); await x.page.click('[data-tvm-i="0"] [data-tvm-draw]'); await x.nap(200); await x.page.keyboard.press('Escape'); await x.nap(150); const e3 = await x.ev(() => TVM.host); check('看盤版面：顏色、搜尋、畫線面板開著按 Esc，都只關那一個', eq(e1, ['xqb', false]) && eq(e2, ['xqb', false]) && e3 === 'xqb', [e1, e2, e3]);
    // 左上角報價跟著選取的格子
    await x.ev(() => xqbSetPane(xqb.active, '9907', '測試庚')); await ready(x, ['9907', '9904']); const q7 = String(quote('9907').price); check('看盤版面：左上角的報價、五檔跟著選取的那一格', await x.till((v) => { const t = document.getElementById('xqbLeft').textContent; return /9907/.test(t) && t.includes(v); }, q7), await x.ev(() => document.getElementById('xqbLeft').textContent.slice(0, 160)));
    // 存不進去
    await x.ev(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; }); const c0 = await pane(x, 1, () => tvState.ov.cfg.cdp); await x.page.click('.tvm-bar [data-ov="cdp"]'); await x.nap(200); check('瀏覽器存不進設定：按開關每一格還是跟著變', (await pane(x, 0, () => tvOvCfg().cdp)) === +!c0 && (await pane(x, 1, () => tvOvCfg().cdp)) === +!c0);
    check('沒有程式錯誤（看盤版面）', !x.errors.length, x.errors); await x.ctx.close();
  });

  // ───────── V 右欄上下拖拉、收起報價五檔（2027-01-01 使用者：多檔走勢四格，右下的 K 線圖要能拉大、上面的五檔要能藏起來，每一格都要） ─────────
  await sect('V', async () => {
    const G = () => { const q = (i) => document.getElementById(i), R = (e) => e.getBoundingClientRect(), r = R(q('tvRight')), t = R(q('tvTop')), b = R(q('tvVs')), l = R(q('tvLow')), k = R(q('tvLowTabs')), c = document.getElementById('tvMkCv'), top = q('tvTop'); let cut = 0;
      if (t.height > 0) document.querySelectorAll('#tvQuote > span, #tvBook td, #tvIo').forEach((e) => { const y = R(e); if (y.height > 0 && y.top < t.bottom - 2 && y.bottom > t.bottom + 2) cut++; });
      return { lay: q('tvRoot').dataset.lay, H: Math.round(r.height), top: Math.round(t.height), bar: Math.round(b.height), low: Math.round(l.height), end: Math.round(r.bottom - k.bottom), cv: c ? Math.round(R(c).height) : 0, nat: top.scrollHeight, cut: cut, btn: q('tvVsB').textContent, btnIn: R(q('tvVsB')).right <= r.right + 1 && R(q('tvVsB')).width > 40, over: q('tvRight').scrollHeight - q('tvRight').clientHeight, bars: typeof tvMkDebug === 'function' && tvMkDebug() ? tvMkDebug().n : 0 }; };
    const grip = async (x, i, dy, base0) => { const f = x.page.locator('#tvmBox iframe').nth(i), fb = base0 ? { x: 0, y: 0 } : await f.boundingBox(), g = await (base0 ? x.ev : (fn) => pane(x, i, fn))(() => { const r = document.getElementById('tvVsG').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }); const X = fb.x + g.x, Y = fb.y + g.y; await x.page.mouse.move(X, Y); await x.page.mouse.down(); await x.page.mouse.move(X, Y + dy / 2, { steps: 3 }); await x.page.mouse.move(X, Y + dy, { steps: 3 }); await x.page.mouse.up(); await x.nap(350); };
    // 四格：跟使用者那張圖一樣大的螢幕，下面停在「K線圖」
    let x = await open(browser, '/pick', { w: 2000, h: 1060, tag: 'V', ls: Object.assign(seed(['9901', '9902', '9903', '9904'], 4), { tvLowTab: 'k' }) });
    await x.till(() => typeof SPK !== 'undefined' && SPK.on && !!document.querySelector('.spk-find [data-tvm-open="pick"]')); await x.ev(() => { document.getElementById('spkQ').value = '9901'; document.querySelector('[data-spk-go]').click(); }); await x.till(() => !!document.querySelector('.spk-find .wl-star.spk-wl'));   // ☆ 要選到一檔才有
    const bt = await x.ev(() => ['.wl-star.spk-wl', '.tvm-open'].map((q) => { const e = document.querySelector('.spk-find ' + q), c = getComputedStyle(e), r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return [c.fontSize, c.fontWeight, c.color, r.right <= p.right, e.scrollWidth <= e.clientWidth + 1, r.height <= 34]; }));
    check('「加入自選股」「多檔走勢」：字粗、黑、大約 1.2 倍，沒有被切掉', bt.every((v) => parseFloat(v[0]) >= 16 && v[1] === '700' && v[2] === 'rgb(0, 0, 0)' && v[3] && v[4] && v[5]), bt);
    await x.shot('v_pick_btn'); await x.page.click('[data-tvm-open="pick"]'); await ready(x, ['9901', '9902', '9903', '9904']);
    await x.ev(() => { const b = document.querySelector('#tvmBox [data-tvm-full], #spkMax, [data-spk-max]'); if (b) b.click(); }); await x.nap(900);
    const all = async () => { const o = []; for (let i = 0; i < 4; i++) o.push(await pane(x, i, G)); return o; };
    let s = await all(); await x.shot('v_4_default');
    check('四格：每一格右欄都有橫條和「收起報價、五檔」，底部沒有超出去', s.every((v) => /^tv-[LM]$/.test(v.lay) && v.bar >= 18 && v.btn === '▲ 收起報價、五檔' && v.btnIn && Math.abs(v.end) <= 1 && v.over <= 0), s);
    check('四格：沒拉過，K 線圖也看得到（不會被五檔整個擠掉），上面沒有切到半行字', s.every((v) => v.low >= 185 && v.cv >= 48 && v.bars > 0 && !v.cut && v.top > 60), s);
    // 2027-01-01 使用者：「每一格自己獨立，不要互相連動」——拉高度、收起來、週期、明細／K 線圖都只動那一格
    const s0 = s, same3 = (t, k) => t.every((v, i) => i === k || (Math.abs(v.low - s0[i].low) <= 2 && v.btn === s0[i].btn));
    await grip(x, 0, -70); s = await all(); await x.shot('v_4_up');
    check('第一格往上拉：K 線圖變高，另外三格不動', s[0].low > s0[0].low + 40 && s[0].cv > s0[0].cv + 40 && !s[0].cut && s[0].over <= 0 && same3(s, 0), [s0.map((v) => v.low), s.map((v) => [v.top, v.low, v.cv, v.cut])]);
    const sv = await x.ev(() => JSON.parse(localStorage.getItem('tvPane:m0')).f);
    await grip(x, 0, -900); s = await all(); await x.shot('v_4_max'); check('拉到最上面＝收起報價、五檔：那一格的 K 線圖佔滿整個右欄', s[0].top === 0 && s[0].btn === '▼ 顯示報價、五檔' && s[0].low > s[0].H * 0.8 && s[0].over <= 0 && same3(s, 0), s);
    await pane(x, 0, () => document.getElementById('tvVsB').click()); await x.nap(350); s = await all(); check('按「顯示報價、五檔」：回來，高度跟收起來以前一樣', s[0].top > 60 && s[0].btn === '▲ 收起報價、五檔' && await x.ev(() => JSON.parse(localStorage.getItem('tvPane:m0')).f) === sv, [sv, s]);
    await pane(x, 0, () => { const g = document.getElementById('tvVsG'); g.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); }); await x.nap(400); s = await all(); check('橫條連點兩下：回到原本的樣子', s.every((v, i) => Math.abs(v.low - s0[i].low) <= 2 && v.btn === '▲ 收起報價、五檔'), s.map((v) => v.low));
    await grip(x, 3, 700); s = await all(); check('第四格往下拉到底：五檔全部看得到，K 線圖還在，別格不動', s[3].top + 1 >= Math.min(s[3].nat, s[3].H - s[3].bar - 100) && s[3].low >= 55 && same3(s, 3), s);
    await pane(x, 2, () => document.getElementById('tvVsB').click()); await x.nap(350); s = await all(); check('第三格按「收起報價、五檔」：只有那一格收', s.map((v) => v.top === 0).join() === 'false,false,true,false' && s[2].cv > 200, s);
    // 週期：四格各選各的
    const TF = () => { const on = document.querySelector('#tvLow [data-tv-mktf].on'), q = tvState.mkSer; return [on && on.dataset.tvMktf, q && q.tf, tvMkCfg().tf].join(); }, tfs = async () => { const o = []; for (let i = 0; i < 4; i++) o.push(await pane(x, i, TF)); return o.join(' '); };
    const shared = () => x.ev(() => localStorage.getItem('chartTvMk')), sh0 = await shared(), f0 = await tfs();
    for (const [i, t] of [[0, 'm5'], [1, 'm1'], [2, 'daily'], [3, 'm5']]){ await pane(x, i, (v) => document.querySelector('#tvLow [data-tv-mktf="' + v + '"]').click(), t); await x.nap(250); }
    await x.nap(500); const f1 = await tfs(); await x.shot('v_4_tf');
    check('四格各選 5分、1分、日、5分：各走各的，不互相連動', /^m5,(m5|),m5 m1,(m1|),m1 daily,(daily|),daily m5,(m5|),m5$/.test(f1.replace(/undefined/g, '')), [f0, f1]);
    const mas = await x.ev(() => { const o = JSON.parse(localStorage.getItem('chartTvMk') || '{}'); return [o.tf || 'daily', JSON.stringify(o.ma) === JSON.stringify((o.mas || {})[o.tf || 'daily'])]; });
    check('共用那份設定的週期沒有被格子改掉，均線也沒有寫錯週期', mas[0] === (sh0 ? JSON.parse(sh0).tf : 'daily') && mas[1] !== false, [sh0, mas]);
    await pane(x, 0, () => document.querySelector('[data-tv-low="detail"]').click()); await x.nap(300); const lows = []; for (let i = 0; i < 4; i++) lows.push(await pane(x, i, () => document.getElementById('tvRoot').dataset.low)); check('第一格換到「明細」：別格還是 K 線圖', lows.join() === 'detail,k,k,k', lows);
    await pane(x, 0, () => document.querySelector('[data-tv-low="k"]').click());
    // 關掉再開：每一格都記得
    await x.ev(() => { tvmClose(); }); await x.nap(300); await x.ev((h) => tvmOpen(h), 'pick'); await ready(x, ['9901', '9902', '9903', '9904']); await x.nap(600); s = await all(); const f2 = await tfs();
    check('關掉再開：每一格的週期、收起來的那格都還記得', f2.split(' ').map((v) => v.split(',')[2]).join() === 'm5,m1,daily,m5' && s.map((v) => v.top === 0).join() === 'false,false,true,false', [f2, s.map((v) => v.top)]);
    check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    // 單獨一張走勢圖：夠高時跟以前一樣（五檔整個看得到），鍵盤也能調，重開還記得
    x = await open(browser, emb('9902'), { tag: 'V 單張', w: 1200, h: 900, ls: { tvLowTab: 'k' } }); let g = await x.ev(G); await x.shot('v_one');
    check('一張大的走勢圖：報價、五檔整個看得到，跟以前一樣', g.top + 1 >= g.nat && g.low > 250 && !g.cut, g);
    await x.ev(() => document.getElementById('tvVsG').focus()); for (let i = 0; i < 3; i++) await x.page.keyboard.press('Shift+ArrowUp'); await x.nap(300); const g2 = await x.ev(G); check('鍵盤 Shift＋↑：一次 64px', g2.low - g.low >= 150 && g2.top < g.top && !g2.cut, [g, g2]);
    await x.page.reload(); await x.till(() => tvOn() && tvState.m && tvState.m.bars.length > 100 && tvState.g && document.getElementById('tvMkCv')); await x.nap(400); g = await x.ev(G); check('重新整理：還是剛剛拉的高度', Math.abs(g.low - g2.low) <= 2, [g2, g]);
    await x.page.setViewportSize({ width: 1200, height: 420 }); await x.nap(400); g = await x.ev(G); check('視窗變矮：照比例縮，沒有超出去', g.lay === 'tv-XS' || (g.over <= 0 && Math.abs(g.end) <= 1 && g.low >= 55), g);
    await x.page.setViewportSize({ width: 760, height: 560 }); await x.nap(400); g = await x.ev(G); await x.shot('v_M'); check('右欄窄的版面（tv-M）：一樣有橫條、分頁鈕一直看得到', g.lay === 'tv-M' && g.bar >= 18 && g.btnIn && Math.abs(g.end) <= 1 && g.over <= 0 && !g.cut, g);
    for (const bad of ['{"f":5}', 'abc', '{"f":null,"h":1}']){ await x.ev((v) => { localStorage.setItem('tvVs', v); tvState.vsLoaded = false; tvRender(); }, bad); await x.nap(120); g = await x.ev(G); check('記錯的值（' + bad + '）：不會壞', g.over <= 0 && g.low >= 100 && (bad.includes('"h":1') ? g.top === 0 : g.top > 30), g); }
    check('單張：沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    // iPad：手指拖、鈕夠大；手機直的（上下疊）沒有這條
    x = await open(browser, emb('9902'), { tag: 'V iPad', device: Object.assign({}, devices['iPad Pro 11 landscape'], { defaultBrowserType: undefined }), ls: { tvLowTab: 'k' } }); g = await x.ev(G); await x.shot('v_ipad');
    check('iPad：橫條至少 30 高，手指按得到', /^tv-[LM]$/.test(g.lay) && g.bar >= 30 && g.btnIn && g.over <= 0, g);
    await x.ev(() => { const t = document.getElementById('tvVsG'), r = t.getBoundingClientRect(), E = (n, y, b) => t.dispatchEvent(new PointerEvent(n, { bubbles: true, pointerId: 7, pointerType: 'touch', button: 0, buttons: b, clientX: r.left + 40, clientY: y })); E('pointerdown', r.top + 10, 1); E('pointermove', r.top - 40, 1); E('pointermove', r.top - 90, 1); E('pointerup', r.top - 90, 0); }); await x.nap(300); const gi = await x.ev(G); check('iPad：手指往上拖，K 線圖變高', gi.low >= g.low + 60, [g, gi]); check('iPad：沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    x = await open(browser, emb('9902'), { tag: 'V 手機', raw: 1, device: Object.assign({}, devices['iPhone 13'], { defaultBrowserType: undefined }), ls: { tvVs: '{"f":0.5,"h":1}', tvLowTabS: 'quote' } }); await x.till(() => tvOn() && tvState.m && tvState.g); await x.nap(300); g = await x.ev(() => ({ lay: document.getElementById('tvRoot').dataset.lay, bar: document.getElementById('tvVs').offsetHeight, q: document.getElementById('tvQuote').offsetHeight })); check('手機直的：沒有橫條，「報價」分頁照樣看得到', g.bar === 0 && (g.lay !== 'tv-S' || g.q > 50), g); await x.ctx.close();
  });

  await sect('H', async () => {
    for (const [nm, dv] of [['iPad', devices['iPad Pro 11 landscape']], ['手機', devices['iPhone 13']]]){
      const x = await open(browser, emb('9902'), { tag: 'H ' + nm, device: Object.assign({}, dv, { defaultBrowserType: undefined }) });
      check(nm + '：走勢圖沒有「畫線」；副圖只有 iPad 夠高才放，手機沒有', await x.ev((ph) => { const n = document.querySelectorAll('#tvSubs .tv-sub').length, h = document.querySelector('#tvRoot .tv-left').clientHeight; return ph ? !n : (h >= 480 ? n > 0 : !n); }, nm === '手機') && await x.ev(() => !(document.getElementById('tvDrawBtn') && document.getElementById('tvDrawBtn').getClientRects().length) && !document.getElementById('tvDrawCanvas')), await x.ev(() => document.getElementById('tvOvBar') && document.getElementById('tvOvBar').hidden));
      check(nm + '：不會打開多檔走勢', await x.ev(() => { tvmOpen('pick'); tvmOpen('xqb'); return !TVM.host && !document.getElementById('tvmBox'); })); check(nm + '：沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    }
  });

  await browser.close(); server.close();
  const bad = results.filter((v) => !v).length; console.log('\n' + (bad ? '✗ ' + bad + ' 項沒過（共 ' : '✓ 全部通過（') + results.length + ' 項，' + Math.round((Date.now() - t00) / 1000) + ' 秒）');
  process.exit(bad ? 1 : 0);
})();
