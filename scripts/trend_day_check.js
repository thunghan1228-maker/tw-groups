// 走勢圖選日期、台指期「單盤｜全盤」、「重設」、在下面的副圖上畫線 本機檢查（2026-12-31）。約 1 分鐘。
// 使用者給的參考版面：每一格可以自己選日期看前幾天的走勢；台指期的交易日從前一晚 15:00 夜盤算起；放大或拖動以後有一顆「重設」；副圖上也能畫框框。
// 不連線上：本機小伺服器，K 棒、報價、主力全部是編的（代號 99xx、名稱「測試…」）。數字用這支自己另外寫的算法核對，不從頁面抄。
// 跑法：node build/assemble.js && node scripts/trend_day_check.js      只跑其中幾段：SECT=A,F node scripts/trend_day_check.js      留截圖：SHOTS=/某個資料夾
//   A 單檔選日期    B 多檔走勢每一格自己選    F 台指期、股期：選以前的盤、全盤    R 重設    W 副圖上畫線    X 資料不齊、除權息、跟別的畫面接起來    H 手機、iPad 也可以選日期、全盤
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const SECT = String(process.env.SECT || 'A,B,F,R,W,X,H').split(',').map((s) => s.trim()), SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 1000))); }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), near = (a, b, e) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= (e || 1e-6);

// ───────── 假資料：個股 5 個交易日（今天＝2026-12-17 四），中間隔一個週末 ─────────
const DAYS = ['2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'], TODAY = DAYS[4];
const CODES = ['9901', '9902', '9903', '9904'], NAME = (c) => '測試' + '甲乙丙丁'[+c - 9901];
const T = (d, m) => Date.parse(d + 'T09:00:00+08:00') + m * 60000, at = (d, h) => Date.parse(d + 'T' + h + ':00+08:00');
const lcg = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, tk = (v) => Math.round(v * 2) / 2;
const FORCE = ['main_buy_volume', 'main_sell_volume', 'main_net_volume', 'main_buy_amount', 'main_sell_amount', 'main_net_amount', 'big_buy_amount', 'big_sell_amount'];
const M1 = {};
CODES.forEach((c, ci) => { const rnd = lcg(171 + ci * 13); let p = 100 + ci * 20; M1[c] = {}; DAYS.forEach((d, di) => { const a = []; let cum = 0; for (let i = 0; i <= 270; i++){ if ((i >= 265 && i < 270) || (i > 3 && i < 260 && rnd() < 0.08)) continue; const o = p, q = tk(p + Math.sin((i + di * 90 + ci * 40) / 38) * 0.28 + (rnd() - 0.5) * 0.9); p = q; const v = 4 + Math.floor(rnd() * 60), k = rnd() - 0.48; cum += v * q * 1000;
  a.push({ ts: T(d, i), open: o, high: Math.max(o, q), low: Math.min(o, q), close: q, volume: v, buy_volume: Math.round(v * 0.55), sell_volume: Math.round(v * 0.4), main_force_available: true, main_buy_volume: 20 + Math.round(20 * Math.max(0, k)), main_sell_volume: 20, main_net_volume: Math.round(20 * k), main_buy_amount: 5e6 + 5e6 * k, main_sell_amount: 5e6, main_net_amount: Math.round(5e6 * k), big_buy_amount: Math.round(9e6 + 8e6 * k), big_sell_amount: 9e6, total_amount: cum }); } M1[c][d] = a; }); });
const agg = (a, min) => { const o = [], w = min * 60000; a.forEach((b) => { const k = Math.floor(b.ts / w) * w, L = o[o.length - 1]; if (L && L.ts === k){ L.high = Math.max(L.high, b.high); L.low = Math.min(L.low, b.low); L.close = b.close; ['volume', 'buy_volume', 'sell_volume'].concat(FORCE).forEach((f) => { if (b[f] !== undefined) L[f] += b[f]; }); } else o.push(Object.assign({}, b, { ts: k })); }); return o; };
const past = DAYS.slice(0, -1), sum = (a, f) => a.reduce((s, b) => s + b[f], 0);
const dayBar = (d, a) => ({ ts: d, open: a[0].open, high: Math.max(...a.map((b) => b.high)), low: Math.min(...a.map((b) => b.low)), close: a[a.length - 1].close, volume: sum(a, 'volume') });
function filler(p, end, n){ const out = [], rnd = lcg(5); let t = Date.parse(end + 'T00:00:00Z'); while (out.length < n){ const w = new Date(t).getUTCDay(); if (w && w < 6){ const o = tk(p * (1 + (rnd() - 0.5) * 0.02)); out.unshift({ ts: new Date(t).toISOString().slice(0, 10), open: o, high: Math.max(o, p) + 1, low: Math.min(o, p) - 1, close: p, volume: 4000 }); p = o; } t -= 864e5; } return out; }
const daily = (c) => filler(M1[c][DAYS[0]][0].open, '2026-12-10', 90).concat(past.map((d) => dayBar(d, M1[c][d])));
const past5 = (c) => [].concat(...past.map((d) => agg(M1[c][d], 5).filter((b) => (b.ts - T(d, 0)) / 60000 < 265).map((b, i) => Object.assign(b, { volume: i ? Math.round(b.volume * 0.8) : 0 }))));   // Yahoo 那份：前幾天只到 13:20；09:00 那根（開盤那一筆）量是 0、其他的量也比真的少（2026-12-31 拿真的對過，七成的日子是這樣）
const EXD = { code: '9904', date: DAYS[2], factor: 0.97 };   // 9904 在 12/15 除權息：參考價＝前一天收盤 × 0.97
const tvDayOf = (ts) => new Date(ts + 8 * 3600e3).toISOString().slice(0, 10);
const lastClose = (c, d) => { const a = M1[c][d]; return a[a.length - 1].close; };
function quote(c){ const a = M1[c][TODAY], L = a[a.length - 1], pc = lastClose(c, DAYS[3]); return { status: 'ok', code: c, name: NAME(c), market: 'tse', price: L.close, prevClose: pc, open: a[0].open, high: Math.max(...a.map((b) => b.high)), low: Math.min(...a.map((b) => b.low)), volume: sum(a, 'volume'), tickVol: 3, time: '13:30:00', date: TODAY.replace(/-/g, ''), limitUp: tk(pc * 1.1), limitDown: tk(pc * 0.9), asks: [1, 2, 3, 4, 5].map((k) => ({ p: L.close + 0.5 * k, v: 10 * k })), bids: [0, 1, 2, 3, 4].map((k) => ({ p: L.close - 0.5 * k, v: 9 * (k + 1) })) }; }
// ───────── 期貨：每一盤自己列（夜盤算下一個交易日，週五晚上的算下週一） ─────────
const SES = [['2026-12-11', 'd', '2026-12-11', '08:45', 300], ['2026-12-14', 'n', '2026-12-11', '15:00', 840], ['2026-12-14', 'd', '2026-12-14', '08:45', 300], ['2026-12-15', 'n', '2026-12-14', '15:00', 840], ['2026-12-15', 'd', '2026-12-15', '08:45', 300],
  ['2026-12-16', 'n', '2026-12-15', '15:00', 840], ['2026-12-16', 'd', '2026-12-16', '08:45', 300], ['2026-12-17', 'n', '2026-12-16', '15:00', 840], ['2026-12-17', 'd', '2026-12-17', '08:45', 135]];   // [算哪個交易日, 日盤／夜盤, 哪一天開始, 幾點, 幾分鐘]；最後一盤走到 11:00
const SETTLE = { '2026-12-11': 23000, '2026-12-14': 23050, '2026-12-15': 23110, '2026-12-16': 23020, '2026-12-17': 23090 };
function fut(st0){ const rnd = lcg(31); let p = 23010; return SES.map((s) => { const st = s[1] === 'n' ? st0 : '08:45', t0 = at(s[2], st), n = s[1] === 'n' ? (st === '17:25' ? 695 : 840) : s[4], a = []; for (let i = 0; i < n; i++){ if (s[1] === 'n' && i > 5 && rnd() < 0.03) continue; const c = Math.round(p + (rnd() - 0.5) * 12); a.push({ ts: t0 + i * 60000, open: p, high: Math.max(p, c) + 1, low: Math.min(p, c) - 1, close: c, volume: 20 + Math.floor(rnd() * 90), ref: SETTLE[s[0]] }); p = c; } return { day: s[0], k: s[1], a }; }); }
const TXF = fut('15:00'), SF = fut('17:25'), futRaw = (F) => [].concat(...F.map((s) => s.a));
const futDaily = (F) => filler(23000, '2026-12-10', 60).concat(DAYS.map((d) => dayBar(d, [].concat(...F.filter((s) => s.day === d).map((s) => s.a)))));
const idx5 = () => agg([].concat(...DAYS.map((d) => M1[9901][d])), 5).map((b) => ({ ts: b.ts, open: b.open * 100, high: b.high * 100, low: b.low * 100, close: b.close * 100, volume: 0 }));
const x100 = (a) => a.map((b) => Object.assign({}, b, { open: b.open * 100, high: b.high * 100, low: b.low * 100, close: b.close * 100 }));
let html = '', base = '', cut = 0; const urls = [], hits = (re) => urls.filter((q) => re.test(q)).length;
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), p = u.pathname, j = (o, st) => { res.writeHead(st || 200, { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); }, tf = u.searchParams.get('tf');
    urls.push(req.url); let m;
    if (p === '/' || p === '/pick'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); return res.end(html); }
    if ((m = /^\/api\/(bars1m|bars|bars5range|bars5ext|bars1d|force5range)\/(99\d\d)$/.exec(p)) && M1[m[2]]){ const c = m[2];
      if (m[1] === 'bars1m') return j({ status: 'ok', bars: M1[c][TODAY] });
      if (m[1] === 'bars') return j({ status: 'ok', bars: agg(M1[c][TODAY], 5) });
      if (m[1] === 'bars1d') return j(u.searchParams.get('adj') ? { status: 'ok', adjusted: true, bars: daily(c), adjust_events: c === EXD.code ? [{ date: '2026-07-01', factor: 0.9 }, { date: EXD.date, factor: EXD.factor }] : [] } : { status: 'ok', bars: daily(c) });
      if (m[1] === 'force5range') return j({ status: 'ok', bars: [].concat(...DAYS.map((d) => agg(M1[c][d], 5))).map((b) => Object.assign({}, b, { open: undefined, close: undefined })) });
      return j({ status: 'ok', bars: past5(c).concat(agg(M1[c][TODAY], 5)), bootstrap: { history_ok: true } }); }
    if (p === '/api/quote-book'){ const c = u.searchParams.get('code'); return M1[c] ? j(quote(c)) : j({ status: 'empty' }); }
    if ((m = /^\/api\/idx-bars\/(\w+)$/.exec(p))){ const F = m[1] === 'txf' ? TXF : /^(taiex|otc)$/.test(m[1]) ? null : SF; const R = F && futRaw(F).filter((b) => !cut || b.ts < cut); return j({ status: 'ok', bars: F ? (tf === '1d' ? futDaily(F).filter((b) => !cut || String(b.ts).slice(0, 10) < new Date(cut + 8 * 3600e3).toISOString().slice(0, 10)) : tf === '5m' ? agg(R, 5) : R) : tf === '1d' ? x100(daily('9901')) : idx5() }); }
    if (p.startsWith('/api/')) return j({});
    res.writeHead(404); res.end('');
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; r(server); }));
}
const emb = (c, x) => '/?embed=chart&code=' + c + '&name=' + encodeURIComponent(M1[c] ? NAME(c) : c) + '&compact=1&tf=trend' + (x || '');
const ST = { at: TODAY + 'T14:00:00+08:00' };
async function open(browser, url, o){
  o = o || {}; const ctx = await browser.newContext(Object.assign({ deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.device || { viewport: { width: o.w || 1200, height: o.h || 760 } })), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 500))); page.on('dialog', (d) => d.accept());
  await ctx.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await ctx.addInitScript((ls) => { if (window !== window.top || sessionStorage.getItem('__i')) return; sessionStorage.setItem('__i', '1'); Object.keys(ls).forEach((k) => localStorage.setItem(k, ls[k])); }, o.ls || {});
  await page.clock.setFixedTime(new Date(o.at || ST.at));
  await page.goto(base + url, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  const nap = (n) => page.waitForTimeout(n), till = async (f, a, n) => { for (let i = 0; i < (n || 120); i++){ if (await page.evaluate(f, a).catch(() => false)) return true; await nap(60); } return false; };
  const x = { ctx, page, errors, nap, till, ev: (f, a) => page.evaluate(f, a), shot: async (n) => { if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); } } };
  if (/tf=trend/.test(url)) check('（' + (o.tag || url.slice(0, 40)) + '）走勢圖開得起來', await till(() => tvOn() && tvState.m && tvState.m.bars.length > 50 && tvState.g && tvState.ov && tvState.ov.st !== 'load' && tvState.dailyCode === tvState.code), errors);
  await nap(150); return x;
}
const px = (x, sl, p) => x.ev(([s, v]) => { const g = tvState.g, r = document.getElementById('tvCanvas').getBoundingClientRect(); return { x: r.left + g.L + g.W * (s - g.za) / (g.zb - g.za), y: r.top + g.T + g.H * (g.top - v) / (g.top - g.bot) }; }, [sl, p]);
const drag = async (x, a, b) => { await x.page.mouse.move(a.x, a.y); await x.page.mouse.down(); await x.page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 }); await x.page.mouse.move(b.x, b.y, { steps: 2 }); await x.page.mouse.up(); await x.nap(60); };
const dump = (x) => x.ev(() => { const m = tvState.m, ov = tvState.ov || {}; return { date: m.date, step: m.sess.step, n: m.sess.n, pts: m.pts.slice(), ref: m.ref.v, src: m.ref.src, hi: m.hi, lo: m.lo, open: m.open, price: m.price, vol: m.vol, chg: m.chg, live: m.live, tail: m.tail, stock: m.stock, dec: m.dec, yVol: m.yVol, time: m.time,
  head: document.getElementById('tvHead').textContent, note: document.getElementById('tvNote').textContent, hd: ov.hd, days: (ov.days || []).map((d) => [d.day, d.off]), hist: (ov.hist || []).map((b) => [b.sl, b.c]), cdp: ov.r && ov.r.cdp, nd: ov.r && ov.r.nd, reg: ov.r && ov.r.reg, st: ov.st, zoom: tvState.zoom,
  cnt: ov.r ? ov.bars.map((b, i) => [b.sl, ov.r.cnt[i]]).slice(ov.a0) : null }; });
const sel = '#tvOvBar [data-tvd-day]', opts = (x) => x.ev((q) => { const s = document.querySelector(q); return s ? { v: s.value, o: [...s.options].map((k) => [k.value, k.textContent]) } : null; }, sel);
const pick = async (x, v) => { await x.page.selectOption(sel, v); await x.till(() => !tvState.ov || tvState.ov.st !== 'load'); await x.nap(120); };
// 第二套算法：那一天的 5 分K 收盤（13:30 收盤撮合算最後一根）
const five = (c, d) => { const g = new Map(); M1[c][d].forEach((b) => g.set(Math.min(265, Math.floor((b.ts - T(d, 0)) / 3e5) * 5), b.close)); return [...g.entries()].sort((a, b) => a[0] - b[0]); };
const cdpOf = (b) => { const c = (b.high + b.low + 2 * b.close) / 4; return [c + b.high - b.low, 2 * c - b.low, c, 2 * c - b.high, c - b.high + b.low]; };
const samePts = (a, b) => a.length === b.length && a.every((p, i) => p[0] === b[i][0] && near(p[1], b[i][1], 1e-6));

(async () => {
  html = process.env.TVD_HTML ? fs.readFileSync(process.env.TVD_HTML, 'utf8') : await renderHome();
  const server = await startServer(), browser = await chromium.launch(), t00 = Date.now();
  const sect = async (k, fn) => { if (!SECT.includes(k)) return; urls.length = 0; try { await fn(); } catch (e){ check(k + ' 這一段跑得完', false, String(e.stack || e).slice(0, 700)); } };

  // ───────── A 單檔選日期 ─────────
  await sect('A', async () => {
    const c = '9901', D2 = DAYS[2], x = await open(browser, emb(c), { tag: 'A', ls: { tvOv: JSON.stringify({ cdp: 1, nd: 1 }) } });
    const o = await opts(x), pos = await x.ev((q) => { const b = document.getElementById('tvOvBar'), k = [...b.children], i = k.findIndex((e) => e.dataset.ovI === 'days'); return !!(k[i + 1] && k[i + 1].querySelector(q.split(' ')[1])); }, sel);
    check('日期下拉放在「當日｜3日」旁邊，預設今天', !!o && pos && o.v === '' && /今天/.test(o.o[0][1]), [o && o.o.slice(0, 3), pos]);
    const want = daily(c).slice(-20).reverse().map((b) => String(b.ts).slice(0, 10));
    check('可以選前 20 個交易日（由近到遠），寫月／日', !!o && eq(o.o.slice(1).map((q) => q[0]), want) && /12\/16/.test(o.o[1][1]) && /12\/11/.test(o.o[4][1]), o && o.o.slice(0, 6));
    await x.nap(700); const u0 = urls.slice();   // 開走勢圖本來就會要的
    const t0 = await dump(x), kNow = await x.ev(() => { document.querySelector('[data-tv-low="k"]').click(); document.querySelector('[data-tv-mktf="daily"]').click(); const q = tvMkDebug(); return [q.n, q.last]; }), bk0 = await x.ev(() => document.getElementById('tvBook').innerHTML);
    await pick(x, D2); const d = await dump(x), db = dayBar(D2, M1[c][D2]), pv = dayBar(DAYS[1], M1[c][DAYS[1]]);
    check('選 12/15：畫的是那天的 5 分K（每一根的收盤都對，最後一根＝收盤撮合）', d.date === D2 && d.step === 5 && samePts(d.pts, five(c, D2)), [d.date, d.step, d.pts.length, d.pts.slice(-2), five(c, D2).slice(-2)]);
    check('昨收是 12/14 的收盤；開高低收、總量照日K', near(d.ref, pv.close) && near(d.open, db.open) && near(d.hi, db.high) && near(d.lo, db.low) && near(d.price, db.close) && d.vol === db.volume && near(d.chg, db.close - pv.close), [d.ref, pv.close, d.open, d.hi, d.lo, d.price, d.vol, db]);
    check('標題寫 12/15，下面寫清楚是 5 分K', /12\/15/.test(d.head) && /12\/15/.test(d.note) && /5 分K/.test(d.note), [d.head, d.note]);
    check('CDP、N日高低用 12/15 以前的日K 算', near(d.cdp.ah, cdpOf(pv)[0]) && near(d.cdp.cdp, cdpOf(pv)[2]) && near(d.cdp.al, cdpOf(pv)[4]) && near(d.nd.hi, Math.max(...[DAYS[0], DAYS[1]].map((q) => dayBar(q, M1[c][q]).high))), [d.cdp, cdpOf(pv), d.nd]);
    { // 天燈數：另一套算法（5 分K，前面接 12/11、12/14）
      const rows = [DAYS[0], DAYS[1], D2].map((q) => agg(M1[c][q], 5).filter((b) => (b.ts - T(q, 0)) / 60000 < 265).concat([{ ts: T(q, 265), high: lastClose(c, q), low: lastClose(c, q), close: lastClose(c, q) }])), all = [].concat(...rows), n0 = rows[0].length + rows[1].length;
      const cn = rows[2].map((b, i) => { const k = n0 + i; return [13, 21, 34, 55].reduce((s, w) => { const p = all.slice(k - w, k); return s + (b.close > Math.max(...p.map((q) => q.high)) ? 1 : b.close < Math.min(...p.map((q) => q.low)) ? -1 : 0); }, 0); });
      check('多空底色、★ 用那天的 5 分K 算（每一根亮幾盞燈都對）', !!d.cnt && eq(d.cnt.map((q) => q[1]), cn) && cn.some((v) => v), [d.cnt && d.cnt.map((q) => q[1]).join(), cn.join()]); }
    { const p = []; [DAYS[0], DAYS[1]].forEach((q, i) => five(c, q).forEach((a) => p.push([(i - 2) * 271 + a[0] + 4, a[1]]))); const n = p.length, ax = p.reduce((s, q) => s + q[0], 0) / n, ay = p.reduce((s, q) => s + q[1], 0) / n, be = p.reduce((s, q) => s + (q[0] - ax) * (q[1] - ay), 0) / p.reduce((s, q) => s + (q[0] - ax) ** 2, 0);
      check('迴歸通道用 12/15 前兩個交易日算', !!d.reg && near(d.reg.beta, be, 1e-9) && near(d.reg.alpha, ay - be * ax, 1e-6), [d.reg, be, ay - be * ax]); }
    // 副圖：後端存好的 5 分鐘主力
    await x.till(() => tvSubF.get('9901') && tvSubF.get('9901').st === 'ok'); await x.nap(120);
    const sb = await x.ev(() => { const r = tvSubRows(), L = r[r.length - 1].rows; return { day: r[r.length - 1].day, n: L.length, amt: L[L.length - 1].amt, io: L[L.length - 1].io, lot: L[L.length - 1].lot, algo: forceAlgo }; }), f5 = agg(M1[c][D2], 5), net = (b) => (sb.algo === 'teacher' ? b.big_buy_amount - b.big_sell_amount : b.main_net_amount);
    check('下面的副圖換成那天的主力累計（用後端存好的 5 分鐘紀錄）', sb.day === D2 && near(sb.amt, f5.reduce((s, b) => s + net(b), 0), 1) && near(sb.io, f5.reduce((s, b) => s + b.buy_volume - b.sell_volume, 0)), sb);
    { const cl = new Map(five(c, D2)); let w = 0; f5.forEach((b) => { const s = Math.min(265, (b.ts - T(D2, 0)) / 60000); w += sb.algo === 'teacher' ? net(b) / (cl.get(s) * 1000) : b.main_net_volume; }); check('主力(累)張數：金額照那 5 分鐘的價位換成張', near(sb.lot, w, 1e-6), [sb.lot, w]); }
    const kOld = await x.ev(() => { const q = tvMkDebug(); return [q.n, q.last]; }), bk1 = await x.ev(() => document.getElementById('tvBook').innerHTML);
    check('右邊的五檔、小 K 線還是現在的（不會跟著回到以前）', eq(kOld, kNow) && bk0 === bk1, [kNow, kOld]);
    check('每 5 秒更新報價以後還停在選的那天', await x.ev(async () => { tvState.qAt = 0; tvState.barsAt = 0; await tvTick(true); return tvState.m.date; }) === D2);
    { const tb = await x.ev(() => document.getElementById('tvRoot').innerText.replace(/\s+/g, ' ')), yv = db.volume, pvv = pv.volume.toLocaleString('en-US'); check('報價表的昨量是 12/14 的、總量是 12/15 的', new RegExp('昨量 ?' + pvv).test(tb) && new RegExp('總量 ?' + yv.toLocaleString('en-US')).test(tb), [pvv, yv, tb.slice(0, 400)]); }
    await x.shot('A1');
    await x.page.click('#tvOvBar [data-ov-days="3"]'); await x.nap(150); const d3 = await dump(x);
    check('按 3日：左邊接 12/11、12/14 兩天，沒有今天的', eq(d3.days.map((q) => q[0]), [DAYS[0], DAYS[1], D2]) && samePts(d3.hist.slice(0, 54), five(c, DAYS[0]).map((q) => [q[0] - 542, q[1]])), [d3.days, d3.hist.slice(0, 2)]);
    await x.page.click('#tvOvBar [data-ov-days="1"]'); await x.nap(100);
    { const more = urls.slice(u0.length).filter((u) => /9901/.test(u) && !/quote-book|bars1m\/|\/bars\//.test(u));
      check('不多用永豐：選日期、3日 以後只多問 Yahoo 5 分K、主力紀錄、除權息日期（各最多一次），沒有去要 1 分K、5 分K 的歷史', more.every((u) => /bars5ext|force5range|bars1d\/9901\?adj=1$/.test(u)) && hits(/bars5ext\/9901/) === 1 && hits(/force5range\/9901/) <= 1 && hits(/bars1d\/9901\?adj=1/) <= 1 && hits(/bars1mrange|fresh=1/) === 0, [u0.filter((u) => /9901/.test(u)), more]); }
    const old = want[want.length - 1]; await pick(x, old); const dn = await dump(x);
    check('太早、沒有 5 分K 的日子：寫清楚，不拿別天的來畫', dn.date === old && !dn.pts.length && /沒有 5 分K/.test(dn.note), [dn.date, dn.pts.length, dn.note]);
    await pick(x, ''); const b = await dump(x); check('選回今天：1 分K、即時的都回來', b.date === TODAY && b.step === 1 && eq(b.pts, t0.pts) && b.note === t0.note && b.head === t0.head, [b.date, b.step, b.note, t0.note]);
    await x.page.mouse.move(400, 400); await x.page.mouse.wheel(0, -600); await x.nap(100); const z0 = await x.ev(() => !!tvState.zoom); await pick(x, DAYS[3]); check('換日期：放大的不帶過去', z0 && (await x.ev(() => tvState.zoom)) === null);
    await x.ev(() => openStockChart('9902', '測試乙', 'trend')); await x.till(() => tvState.m && tvState.m.code === '9902' && tvState.m.bars.length > 50); await x.nap(150); const s2 = await dump(x), o2 = await opts(x);
    check('換股票：回到今天', s2.date === TODAY && s2.step === 1 && o2.v === '', [s2.date, o2.v]);
    check('不記住（重開還是今天）', await x.ev((k) => !Object.keys(localStorage).some((q) => (localStorage.getItem(q) || '').includes(k)), DAYS[3]));
    await x.ev(() => openStockChart('IDX_TAIEX', '加權指數', 'trend')); await x.till(() => tvState.m && tvState.m.code === 'IDX_TAIEX' && tvState.m.bars.length > 50 && tvState.dailyCode === 'IDX_TAIEX'); await x.nap(120); const oi = await opts(x); await pick(x, DAYS[1]); const di = await dump(x), w5 = x100(agg(M1[9901][DAYS[1]], 5)).map((q) => [(q.ts - T(DAYS[1], 0)) / 60000, q.close]);
    check('加權：用本來就載入的那份 5 分K，有幾天列幾天', eq(oi.o.slice(1).map((q) => q[0]), past.slice().reverse()) && di.date === DAYS[1] && samePts(di.pts, w5) && near(di.ref, lastClose('9901', DAYS[0]) * 100), [oi.o, di.date, di.pts.length, di.ref]);
    check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  });

  // ───────── B 多檔走勢：每一格自己選日期 ─────────
  const pane = (x, i, f, a) => x.ev(([k, src, v]) => { const w = tvmWin(k); return w.eval('(' + src + ')')(v); }, [i, String(f), a]);
  const ready = (x, codes) => x.till((cs) => TVM.box && cs.every((c, i) => { const w = tvmWin(i); try { return w.tvOn() && w.tvState.m && w.tvState.m.code === c && w.tvState.m.bars.length > 50 && w.tvState.g && w.tvState.ov && w.tvState.ov.st !== 'load' && w.tvState.dailyCode === c; } catch (_){ return false; } }), codes, 260);
  const seed = (codes, n) => ({ tvMulti: JSON.stringify({ n: n, sel: 0, codes: codes.map((c) => ({ c, n: M1[c] ? NAME(c) : c })), rec: [] }) });
  const pd = (x, i) => pane(x, i, () => ({ date: tvState.m.date, step: tvState.m.sess.step, n: tvState.m.bars.length, code: tvState.m.code, note: document.getElementById('tvNote').textContent, head: document.getElementById('tvHead').textContent, days: (tvState.ov.days || []).map((d) => d.day), lab: (tvState.m.pk || {}).lab || '' }));
  const ps = (x, i) => x.ev((k) => { const s = document.querySelector('[data-tvm-i="' + k + '"] [data-tvd-day]'), r = s.getBoundingClientRect(), p = s.closest('.tvm-h').getBoundingClientRect(); return { v: s.value, on: s.classList.contains('on'), o: [...s.options].map((q) => q.value), t: s.selectedOptions[0].textContent, fit: r.width > 40 && r.left >= p.left && r.right <= p.right + 0.5 }; }, i);
  const psel = async (x, i, v) => { await x.page.selectOption('[data-tvm-i="' + i + '"] [data-tvd-day]', v); await x.till((k) => tvmWin(k).tvState.ov.st !== 'load', i); await x.nap(150); };
  await sect('B', async () => {
    const x = await open(browser, '/pick', { w: 1600, h: 900, tag: 'B', ls: seed(['9901', '9902'], 2) }); await x.till(() => typeof SPK !== 'undefined' && SPK.on && document.querySelector('.spk-find [data-tvm-open="pick"]'));
    await x.page.click('[data-tvm-open="pick"]'); check('多檔走勢開得起來', await ready(x, ['9901', '9902'])); await x.nap(200);
    let a = await ps(x, 0), b = await ps(x, 1); check('每一格的標題列各有一個日期下拉，預設今天', a.v === '' && b.v === '' && a.t === '今天' && a.fit && b.fit && a.o.length === 21 && !(await x.ev(() => !!document.querySelector('.tvm-bar [data-tvd-day]'))), [a, b]);
    urls.length = 0; await psel(x, 1, DAYS[3]); a = await pd(x, 0); b = await pd(x, 1); const sb = await ps(x, 1);
    check('第 2 格選 12/16：只有那一格換，第 1 格還是今天', a.date === TODAY && a.step === 1 && b.date === DAYS[3] && b.step === 5 && b.code === '9902' && sb.v === DAYS[3] && sb.on, [a, b, sb]);
    check('格子裡看得出是哪一天、5 分K', /12\/16/.test(b.head + b.note) && /5 分K/.test(b.note) && !/右邊/.test(b.note), b);
    await psel(x, 0, DAYS[1]); a = await pd(x, 0); b = await pd(x, 1); check('兩格可以看不同的日子', a.date === DAYS[1] && b.date === DAYS[3], [a.date, b.date]);
    check('選日期沒有多問永豐', hits(/bars1mrange|bars5range|fresh=1|\/api\/bars\//) === 0, urls);
    await x.page.click('.tvm-bar [data-ov-days="3"]'); await x.nap(300); a = await pd(x, 0); b = await pd(x, 1); check('上面按「3日」：每格各自接自己那天前面的', eq(a.days, [DAYS[0], DAYS[1]]) && eq(b.days, [DAYS[1], DAYS[2], DAYS[3]]), [a.days, b.days]); await x.shot('B1'); await x.page.click('.tvm-bar [data-ov-days="1"]'); await x.nap(200);
    await x.ev(() => { STOCK_NAME_CACHE['9903'] = '測試丙'; spkPick('9903', false); }); await x.nap(200); const si = await x.ev(() => TVM.sel); await x.till((k) => { const w = tvmWin(k); return w.tvState.m && w.tvState.m.code === '9903' && w.tvState.m.bars.length > 50; }, si); await x.nap(300);
    a = await pd(x, si); const sa = await ps(x, si), ot = await pd(x, 1 - si), so = await ps(x, 1 - si); check('換掉那一格的股票：那格回到今天，別格留在選的日子', a.code === '9903' && a.date === TODAY && sa.v === '' && !sa.on && ot.date !== TODAY && so.v === ot.date, [si, a, sa, ot.date, so.v]);
    check('不記住', await x.ev((ds) => !Object.keys(localStorage).some((q) => /^tv/.test(q) && ds.some((d) => (localStorage.getItem(q) || '').includes(d))), past));
    await x.page.click('[data-tvm-n="4"]'); await x.till(() => TVM.codes.length === 4 && [2, 3].every((i) => { const w = tvmWin(i); return w && w.tvOn && w.tvOn() && w.tvState.m; }), 0, 260); await x.nap(400); const f4 = []; for (let i = 0; i < 4; i++) f4.push((await ps(x, i)).fit); check('4 檔：每格的下拉都放得下', f4.every(Boolean), f4); await x.shot('B2');
    check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  });

  // ───────── F 台指期、股期：選以前的盤、單盤｜全盤 ─────────
  // 第二套算法：全盤＝夜盤第 0 分鐘開始、日盤接在夜盤走完的地方
  const fday = (F, d) => F.filter((s) => s.day === d), nlen = (F) => (F === SF ? 695 : 840);
  const fpts = (F, d) => [].concat(...fday(F, d).map((s) => s.a.map((b) => [s.k === 'n' ? (b.ts - s.a[0].ts) / 60000 : nlen(F) + (b.ts - s.a[0].ts) / 60000, b.close])));
  const ses = (x) => x.ev(() => { const e = document.querySelector('#tvOvBar [data-ov-i="ses"]'); return e && e.getClientRects().length ? [...e.querySelectorAll('button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')]) : null; });
  await sect('F', async () => {
    const at11 = TODAY + 'T11:00:30+08:00', x = await open(browser, emb('IDX_TXF'), { tag: 'F', at: at11, ls: { tvOv: JSON.stringify({ cdp: 1 }) } });
    const o = await opts(x), one = SES.slice(0, -1).reverse(), c1 = one.map((s) => [s[2] + s[1], +s[2].slice(5, 7) + '/' + +s[2].slice(8, 10), s[1] === 'n' ? '夜盤' : '日盤']);
    check('台指期單盤：下拉是以前的每一盤（日盤、夜盤分開，夜盤寫開始那天）', o.v === '' && /最新/.test(o.o[0][1]) && eq(o.o.slice(1).map((q) => q[0]), c1.map((q) => q[0])) && o.o.slice(1).every((q, i) => q[1].replace(/\b0/g, '').startsWith(c1[i][1]) && q[1].includes(c1[i][2])), o);
    check('台指期才有「單盤｜全盤」，預設單盤', eq(await ses(x), [['單盤', 'true'], ['全盤', 'false']]), await ses(x));
    const s0 = await dump(x), D17 = SES.length - 1; check('預設跟以前一樣：只畫最新的日盤', s0.n === 300 && s0.date === TODAY && samePts(s0.pts, TXF[D17].a.map((b, i) => [i, b.close])), [s0.n, s0.pts.length]);
    await pick(x, '2026-12-15n'); const sn = await dump(x), N16 = TXF.find((s) => s.day === '2026-12-16' && s.k === 'n'); check('選 12/15 的夜盤：畫那一盤，照樣是 1 分K', sn.step === 1 && sn.n === 840 && samePts(sn.pts, N16.a.map((b) => [(b.ts - N16.a[0].ts) / 60000, b.close])) && sn.ref === SETTLE['2026-12-16'] && /12\/15 夜盤/.test(sn.head) && !/5 分K/.test(sn.note) && /12\/15 夜盤/.test(sn.note), [sn.n, sn.pts.length, sn.ref, sn.head, sn.note]);
    await pick(x, '');
    // 全盤
    await x.page.click('#tvOvBar [data-ov-ses="full"]'); await x.nap(200); const f = await dump(x), w = fpts(TXF, TODAY), all = [].concat(...fday(TXF, TODAY).map((s) => s.a));
    check('全盤：前一晚 15:00 的夜盤接到今天的日盤，每一分鐘的價位、位置都對', f.date === TODAY && f.n === 1140 && samePts(f.pts, w), [f.date, f.n, f.pts.length, w.length, f.pts.slice(-2), w.slice(-2)]);
    check('全盤：最高、最低、總量、開盤包含夜盤，昨收照今天的昨結', f.hi === Math.max(...all.map((b) => b.high)) && f.lo === Math.min(...all.map((b) => b.low)) && f.vol === sum(all, 'volume') && f.open === all[0].open && f.ref === SETTLE[TODAY], [f.hi, f.lo, f.vol, f.open, f.ref]);
    { const pd1 = dayBar('2026-12-16', [].concat(...fday(TXF, '2026-12-16').map((s) => s.a))); check('CDP 用前一個交易日（含夜盤）的高低收', near(f.cdp.cdp, cdpOf(pd1)[2]) && near(f.cdp.ah, cdpOf(pd1)[0]), [f.cdp, cdpOf(pd1)]); }
    { // 多空：每一盤自己補平沒成交的分鐘，全部排成一條來數
      const rows = [], from = []; TXF.forEach((s) => { let p = null; s.a.forEach((b) => { if (p) for (let t = p.ts + 60000; t < b.ts; t += 60000){ rows.push({ high: p.close, low: p.close, close: p.close }); from.push(s.day); } rows.push(b); from.push(s.day); p = b; }); });
      const i0 = from.indexOf(TODAY), cn = rows.slice(i0).map((b, i) => [13, 21, 34, 55].reduce((q, n) => { const a = rows.slice(i0 + i - n, i0 + i); return q + (b.close > Math.max(...a.map((r) => r.high)) ? 1 : b.close < Math.min(...a.map((r) => r.low)) ? -1 : 0); }, 0)), got = f.cnt.map((q) => q[1]), df = cn.map((v, i) => i).filter((i) => cn[i] !== got[i]);
      check('全盤的多空底色、★：夜盤接日盤連續算，每一分鐘亮幾盞燈都對', got.length === cn.length && !df.length && cn.some((v) => Math.abs(v) >= 3), [got.length, cn.length, df.length, df.slice(0, 5)]); }
    const lb = await x.ev(() => tvXLabels(tvState.m.sess, 0, tvState.m.sess.n, tvState.g.W).map((q) => [q[0], q[1]])); check('時間刻度：15、18、21、0、3、8:45、11、13:45', eq(lb, [[0, '15'], [180, '18'], [360, '21'], [540, '0'], [720, '3'], [840, '8:45'], [975, '11'], [1140, '13:45']]), lb);
    const tip = async (sl) => { const q = await px(x, sl, f.price); await x.page.mouse.move(q.x, q.y); await x.nap(90); return x.ev(() => document.getElementById('tvTip').textContent); }, dd = w.find((q) => q[0] === 900), n1 = w.find((q) => q[0] > 600), t1 = await tip(n1[0]), t2 = await tip(900);
    { const hm = (m) => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), g1 = /(\d\d):(\d\d)/.exec(t1), g2 = /(\d\d):(\d\d)/.exec(t2), mm = (g) => +g[1] * 60 + +g[2]; check('滑鼠提示的時間：夜盤、日盤都對（' + hm(900 + n1[0] + 1 - 1440) + '、09:46 附近）', !!dd && g1 && g2 && Math.abs(mm(g1) - (900 + n1[0] + 1 - 1440)) <= 3 && Math.abs(mm(g2) - 586) <= 3, [t1, t2]); }
    await x.shot('F1'); await x.page.mouse.move(5, 5);
    // 放大後的刻度（整點）
    { const z = await x.ev(() => { return tvXLabels(tvState.m.sess, 780, 960, 500).map((q) => [q[0], q[1]]); }), ok = z.every((q) => { const m = /(\d+):?(\d*)/.exec(q[1]), t = +m[1] * 60 + +(m[2] || 0); return q[0] < 840 ? (900 + q[0]) % 1440 === t : 525 + q[0] - 840 === t; }); check('放大以後的時間刻度也對（夜盤尾、日盤頭）', z.length >= 2 && ok, z); }
    await x.page.click('#tvOvBar [data-ov-days="3"]'); await x.nap(250); const f3 = await dump(x); check('全盤 3日：接前兩個交易日，每天都含夜盤', eq(f3.days.map((q) => q[0]), ['2026-12-15', '2026-12-16', TODAY]) && eq(f3.days.map((q) => q[1]), [-2282, -1141, 0]) && samePts(f3.hist, fpts(TXF, '2026-12-15').map((q) => [q[0] - 2282, q[1]]).concat(fpts(TXF, '2026-12-16').map((q) => [q[0] - 1141, q[1]]))), [f3.days, f3.hist.length]);
    { const p = []; ['2026-12-15', '2026-12-16'].forEach((d, i) => { const g = new Map(); fpts(TXF, d).forEach((q) => g.set(Math.floor(Math.min(q[0], 1139) / 5), q[1])); [...g.entries()].forEach((q) => p.push([(i - 2) * 1141 + q[0] * 5 + 4, q[1]])); }); const n = p.length, ax = p.reduce((s, q) => s + q[0], 0) / n, ay = p.reduce((s, q) => s + q[1], 0) / n, be = p.reduce((s, q) => s + (q[0] - ax) * (q[1] - ay), 0) / p.reduce((s, q) => s + (q[0] - ax) ** 2, 0); check('全盤的迴歸通道：前兩個交易日（含夜盤）', !!f3.reg && near(f3.reg.beta, be, 1e-6) && near(f3.reg.alpha, ay - be * ax, 0.02), [f3.reg, be, ay - be * ax]); }
    await x.shot('F2'); await x.page.click('#tvOvBar [data-ov-days="1"]'); await x.nap(100);
    const of = await opts(x); check('全盤的下拉是一個一個交易日；第一天只有日盤也寫出來', eq(of.o.slice(1).map((q) => q[0]), past.slice().reverse()) && /今天/.test(of.o[0][1]) && /只有日盤/.test(of.o[4][1]), of);
    await pick(x, '2026-12-14'); const m14 = await dump(x); check('選 12/14（一）：從 12/11（五）晚上的夜盤開始', m14.date === '2026-12-14' && samePts(m14.pts, fpts(TXF, '2026-12-14')) && m14.ref === SETTLE['2026-12-14'] && m14.hi === Math.max(...[].concat(...fday(TXF, '2026-12-14').map((s) => s.a)).map((b) => b.high)), [m14.date, m14.pts.length, m14.ref]); await pick(x, '');
    // 記住、換股票、右下小 K 線
    check('單盤｜全盤會記住', await x.ev(() => JSON.parse(localStorage.getItem('tvOv')).ses) === 'full'); await x.ev(() => openStockChart('9901', '測試甲', 'trend')); await x.till(() => tvState.m && tvState.m.code === '9901' && tvState.m.bars.length > 50); await x.nap(150); const st = await dump(x); check('換到個股：沒有這個開關，走勢圖照舊', (await ses(x)) === null && st.n === 270 && st.date === TODAY, [await ses(x), st.n]);
    check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    // 週三晚上 20:00：夜盤算明天的，全盤只有夜盤那段
    cut = at('2026-12-16', '20:00'); const y = await open(browser, emb('IDX_TXF'), { tag: 'F 晚上', at: '2026-12-16T20:00:30+08:00', ls: { tvOv: JSON.stringify({ ses: 'full' }) } }), yn = await dump(y); check('晚上 8 點看全盤：算明天的交易日，圖上只有夜盤那一段', yn.date === TODAY && yn.n === 1140 && samePts(yn.pts.slice(0, 200), fpts(TXF, TODAY).slice(0, 200)) && yn.pts.every((q) => q[0] <= 300) && !/最新的交易日/.test(yn.note), [yn.date, yn.pts.length, yn.note, yn.head]); await y.shot('F3'); await y.ctx.close(); cut = 0;
    { const g = await open(browser, emb('IDX_TXF'), { tag: 'F 下午', at: '2026-12-16T14:20:00+08:00', ls: { tvOv: JSON.stringify({ ses: 'full' }) } }); cut = at('2026-12-16', '14:00'); await g.ev(() => { tvState.barsAt = 0; }); await g.page.reload({ waitUntil: 'domcontentloaded' }); await g.till(() => tvOn() && tvState.m && tvState.m.bars.length > 50 && tvState.g); await g.nap(200); const og = await opts(g), gd = await dump(g); check('下午 2 點多（日盤收完、夜盤還沒開）：全盤還是叫「今天」', og.o[0][1] === '今天' && gd.date === '2026-12-16' && !/最新的交易日/.test(gd.note), [og.o[0], gd.date, gd.note]);
      await g.page.click('#tvOvMore'); await g.nap(100); const pp = await g.ev(() => [...document.querySelectorAll('.tv-ov-pop [data-ov-ses]')].map((b) => [b.textContent, b.getAttribute('aria-pressed')])); await g.page.click('.tv-ov-pop [data-ov-ses="one"]'); await g.nap(200); check('「圖層 ▾」裡也有「單盤｜全盤」，按了有用', eq(pp, [['單盤', 'false'], ['全盤', 'true']]) && (await g.ev(() => tvState.m.sess.n)) === 300, pp); await g.ctx.close(); cut = 0; }
    // 股票期貨（夜盤 17:25）
    const z = await open(browser, emb('IDX_CDF'), { tag: 'F 股期', at: at11, ls: { tvOv: JSON.stringify({ ses: 'full' }) } }), zf = await dump(z); check('股票期貨全盤：夜盤 17:25 開始', zf.n === 995 && samePts(zf.pts, fpts(SF, TODAY)), [zf.n, zf.pts.length, zf.pts.slice(0, 2)]); await z.ctx.close();
    const mt = await open(browser, '/pick', { w: 1600, h: 900, tag: 'F 多檔', ls: seed(['IDX_TXF', '9901'], 2), at: at11 }); await mt.till(() => typeof SPK !== 'undefined' && SPK.on && document.querySelector('.spk-find [data-tvm-open="pick"]')); await mt.page.click('[data-tvm-open="pick"]'); await ready(mt, ['IDX_TXF', '9901']); await mt.nap(300);
    await mt.page.click('.tvm-bar [data-ov-ses="full"]'); await mt.nap(500); const p0 = await pane(mt, 0, () => [tvState.m.sess.n, tvState.m.date]), p1 = await pane(mt, 1, () => tvState.m.sess.n); check('多檔走勢：有台指期那格時共用那排有「單盤｜全盤」，只有期貨那格跟著', eq(p0, [1140, TODAY]) && p1 === 270, [p0, p1]); await mt.shot('F4');
    await mt.ev(() => tvmPut('9902', '測試乙', 0)); await mt.nap(500); const gone = await mt.ev(() => [TVM.codes.map((q) => q.c), !!document.querySelector('.tvm-bar [data-ov-ses]')]); check('格子裡沒有期貨了：那顆開關收起來', !gone[0].includes('IDX_TXF') && !gone[1], gone); check('沒有程式錯誤', !mt.errors.length, mt.errors); await mt.ctx.close();
  });

  // ───────── R 「↺ 重設」 ─────────
  await sect('R', async () => {
    const x = await open(browser, emb('9901'), { tag: 'R' }), rb = () => x.ev(() => { const b = document.getElementById('tvdRst'); return b && !b.hidden && b.getClientRects().length ? { t: b.textContent, tip: b.title, r: (({ left, top, right, bottom }) => [left, top, right, bottom])(b.getBoundingClientRect()) } : null; }), Z = () => x.ev(() => tvState.zoom && [tvState.zoom.a, tvState.zoom.b]);
    check('一打開沒有「重設」', (await rb()) === null); const c = await px(x, 120, 100); await x.page.mouse.move(c.x, c.y); await x.page.mouse.wheel(0, -500); await x.nap(150); let r = await rb(); const z1 = await Z();
    check('滾輪放大以後才出現「重設」，提示寫連點兩下也可以', !!z1 && !!r && /重設/.test(r.t) && /兩下/.test(r.tip), [z1, r]); const cv = await x.ev(() => { const b = document.getElementById('tvCanvas').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }); check('在走勢圖裡面，沒有超出去', !!r && r.r[0] >= cv[0] && r.r[1] >= cv[1] && r.r[2] <= cv[2] && r.r[3] <= cv[3], [r, cv]); await x.shot('R1');
    await x.page.click('#tvdRst'); await x.nap(120); check('按下去：回到整天，鈕收起來', (await Z()) === null && (await rb()) === null, [await Z(), await rb()]);
    await drag(x, c, { x: c.x + 120, y: c.y }); await x.nap(120); const z2 = await Z(); r = await rb(); check('拖動以後也會出現', !!z2 && !!r, [z2, r]); await x.page.mouse.dblclick(c.x, c.y + 40); await x.nap(150); check('連點兩下一樣回得去', (await Z()) === null && (await rb()) === null);
    const wide = []; for (const w of [320, 420, 560]){ await x.page.setViewportSize({ width: w, height: 620 }); await x.nap(250); await x.ev(() => { tvState.zoom = { a: 60, b: 160 }; tvDrawSoon(); }); await x.nap(150); const q = await x.ev(() => { const b = document.getElementById('tvdRst'), k = document.getElementById('tvCanvas').getBoundingClientRect(); if (!b || b.hidden) return null; const v = b.getBoundingClientRect(); return v.left >= k.left && v.right <= k.right && b.scrollWidth <= b.clientWidth + 1; }); wide.push([w, q]); } check('窄的格子也放得下', wide.every((q) => q[1] === true), wide);
    check('新手教學、名詞解釋有寫', await x.ev(() => GUIDE_MORE.some((g) => g.cards.some((c) => /看前幾天的走勢/.test(c.t) && c.b.length >= 5 && c.b.every((q) => typeof q === 'string'))) && GUIDE_TERMS.some((g) => g[1].some((q) => q[0] === '單盤／全盤'))));
    check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  });

  // ───────── W 副圖上畫線；選日期、全盤時的畫線 ─────────
  const tool = async (x, k) => { await x.ev(() => { if (!cdPanelOn()) document.getElementById('tvDrawBtn').click(); }); await x.page.click('#cdPanel [data-cd-tool="' + k + '"]'); await x.ev(() => { cdPanelClose(); }); };
  const items = (x) => x.ev(() => cdw.items.map((d) => ({ type: d.type, tfg: d.tfg, pane: d.pane, c: d.c, ss: d.ss, pts: d.pts.map((a) => [a.t, a.p]) })));
  const sxy = (x, sl, k) => x.ev(([s, q]) => { const g = tvState.g, r = document.querySelector('.tv-sub-c').getBoundingClientRect(); return { x: r.left + g.L + g.W * (s - g.za) / (g.zb - g.za), y: r.top + r.height * q, h: r.height, top: r.top }; }, [sl, k]);
  const ink = (x, q, X, Y) => x.ev(([sel, a, b]) => { const cv = document.querySelector(sel); if (!cv) return -1; const r = cv.getBoundingClientRect(), d = cv.width / r.width, v = cv.getContext('2d').getImageData(Math.round((a - r.left) * d) - 3, Math.round((b - r.top) * d) - 3, 7, 7).data; let n = 0; for (let i = 3; i < v.length; i += 4) if (v[i] > 90) n++; return n; }, [q, X, Y]);
  await sect('W', async () => {
    const x = await open(browser, emb('9901'), { tag: 'W' }), A = M1['9901'][TODAY]; await x.nap(200);
    const algo = await x.ev(() => forceAlgo), net = (b) => (algo === 'teacher' ? b.big_buy_amount - b.big_sell_amount : b.main_net_amount); let hi = 0, lo = 0, cum = 0; A.forEach((b) => { cum += net(b); hi = Math.max(hi, cum); lo = Math.min(lo, cum); });   // 另外算：今天的主力累計最高、最低＝副圖的上緣、下緣
    await tool(x, 'rect'); const p1 = await sxy(x, 60, 0.3), p2 = await sxy(x, 150, 0.7), val = (p) => hi - (p.y - p.top - 2) / (p.h - 5) * (hi - lo); await drag(x, p1, p2); let it = await items(x);
    check('走勢圖下面的副圖上可以畫框框：時間、金額都對', it.length === 1 && it[0].type === 'rect' && it[0].tfg === 't' && Math.abs(it[0].pts[0][0] - T(TODAY, 60)) < 60000 && Math.abs(it[0].pts[1][0] - T(TODAY, 150)) < 60000 && near(it[0].pts[0][1], val(p1), (hi - lo) / 40) && near(it[0].pts[1][1], val(p2), (hi - lo) / 40), [it, val(p1), val(p2), hi, lo]);
    const mid = await sxy(x, 105, 0.3), q = '.tv-sub-c .cd-ov'; check('真的畫在副圖上，走勢圖沒有被拖走', (await ink(x, q, mid.x, mid.y)) > 0 && (await x.ev(() => tvState.zoom)) === null, [await ink(x, q, mid.x, mid.y)]); await x.page.mouse.move(5, 5); await x.shot('W1');
    const br = await x.ev(() => { const b = document.getElementById('cdBar'), r = b && b.getBoundingClientRect(); return b && !b.hidden ? { t: b.textContent, dots: b.querySelectorAll('[data-cd-c]').length, r: [r.left, r.top, r.right, r.bottom], in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight } : null; }); check('選到那個框：浮出小工具列（名稱、6 色、刪除、✕）', !!br && /框/.test(br.t) && br.dots === 6 && /刪除/.test(br.t) && /✕/.test(br.t) && br.in, br); check('小工具列沒有蓋住畫的框', !!br && br.r[3] <= p1.y + 1, [br && br.r, p1]);
    await x.page.click('#cdBar [data-cd-c]:nth-of-type(2)').catch(() => {}); await x.nap(60); await x.page.keyboard.press('Escape'); await x.nap(60);
    await x.page.selectOption('#tvSubs select', 'lot'); await x.nap(200); check('換成別種副圖：框先收起來', !(await x.ev((k) => !!document.querySelector(k), q)) && (await items(x)).length === 1); await x.page.selectOption('#tvSubs select', 'amt'); await x.nap(200); check('換回來：框還在原來的地方', (await ink(x, q, mid.x, mid.y)) > 0);
    await x.page.click('#tvOvBar [data-ov-days="3"]'); await x.nap(400); { const s3 = await x.ev(([a, b]) => { const g = tvState.g, r = document.querySelector('.tv-sub-c').getBoundingClientRect(), X = (sl) => r.left + g.L + g.W * (sl - g.za) / (g.zb - g.za), y = document.querySelector('.tv-sub-c canvas').__cdY; return { x: X(105), y: y && r.top + y[1] + (a - y[0]) * (y[3] - y[1]) / (y[2] - y[0]) }; }, [it[0].pts[0][1], 0]); check('按 3日：框跟著時間、金額走', !!s3.y && (await ink(x, q, s3.x, s3.y)) > 0, s3); } await x.page.click('#tvOvBar [data-ov-days="1"]'); await x.nap(200);
    // 滾輪放大：副圖和上面一起
    await x.ev(() => { const f = showToast; window.__t = []; showToast = (m) => { window.__t.push(m); f(m); }; }); await tool(x, 'reg'); await drag(x, await sxy(x, 60, 0.4), await sxy(x, 150, 0.6)); const tt = await x.ev(() => window.__t.join()); check('迴歸通道畫在副圖：不畫，跳出來說要畫在上面的走勢圖', (await items(x)).length === 1 && /要畫在上面的走勢圖/.test(tt), tt); await x.page.keyboard.press('Escape');
    await x.page.mouse.click(mid.x, mid.y); await x.nap(80); await x.page.keyboard.press('Delete'); await x.nap(80); check('點一下框線選取，按 Delete 刪掉', (await items(x)).length === 0, await items(x));
    // 選了以前的日子畫線：記的是那天的時間，回到今天按 3日 看得到
    await pick(x, DAYS[3]); const md = await x.ev(() => (tvState.m.hi + tvState.m.lo) / 2); await tool(x, 'trend'); await drag(x, await px(x, 60, md), await px(x, 150, md)); it = await items(x); check('看以前的日子時畫的線：時間記在那一天', it.length === 1 && Math.abs(it[0].pts[0][0] - T(DAYS[3], 60)) < 90000 && Math.abs(it[0].pts[1][0] - T(DAYS[3], 150)) < 90000, it); await x.page.keyboard.press('Escape');
    await pick(x, ''); await x.page.click('#tvOvBar [data-ov-days="3"]'); await x.nap(400); { const c = await px(x, -271 + 105, md); check('回到今天按 3日：線在昨天那一段的同一個位置', (await ink(x, '#tvDrawCanvas', c.x, c.y)) > 0, c); } await x.page.click('#tvOvBar [data-ov-days="1"]');
    check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    // 台指期：全盤的時間軸（夜盤、日盤中間跳過 05:00～08:45）
    const f = await open(browser, emb('IDX_TXF'), { tag: 'W 全盤', at: TODAY + 'T11:00:30+08:00', ls: { tvOv: JSON.stringify({ ses: 'full' }) } }), v = await f.ev(() => (tvState.m.hi + tvState.m.lo) / 2); await tool(f, 'trend'); await drag(f, await px(f, 800, v), await px(f, 900, v)); it = await items(f); const nt = at('2026-12-16', '15:00') + 800 * 60000, dy = at(TODAY, '08:45') + 60 * 60000;
    check('全盤：跨夜盤和日盤的線，兩頭的時間都對（04:20、09:45）', it.length === 1 && Math.abs(it[0].pts[0][0] - nt) <= 240000 && Math.abs(it[0].pts[1][0] - dy) <= 240000, [it, nt, dy]); await f.page.keyboard.press('Escape'); await f.nap(60); { const a = await px(f, 820, v), b = await px(f, 880, v), c = await px(f, 960, v); check('全盤：線畫在對的位置', (await ink(f, '#tvDrawCanvas', a.x, a.y)) > 0 && (await ink(f, '#tvDrawCanvas', b.x, b.y)) > 0 && (await ink(f, '#tvDrawCanvas', c.x, c.y)) >= 0); }
    await tool(f, 'trend'); await f.ev(() => { const q = cdPrefs(); q.te = 'n'; }); await drag(f, await px(f, 860, v + 20), await px(f, 940, v + 20)); await f.page.keyboard.press('Escape'); await f.nap(60); const vis = () => f.ev(() => cdVis().map((d) => cdw.items.indexOf(d)));
    const v1 = await vis(); await f.page.click('#tvOvBar [data-ov-ses="one"]'); await f.nap(250); const v2 = await vis(), d0 = await px(f, 50, v + 20), i2 = await ink(f, '#tvDrawCanvas', d0.x, d0.y); check('切回單盤（日盤）：只在日盤裡的線照畫、位置對；跨兩盤的先不畫', eq(v1, [0, 1]) && eq(v2, [1]) && i2 > 0, [v1, v2, i2]);
    await tool(f, 'trend'); await drag(f, await px(f, 30, v - 20), await px(f, 90, v - 20)); await f.page.keyboard.press('Escape'); await f.nap(60); await f.page.click('#tvOvBar [data-ov-ses="full"]'); await f.nap(250); { const e = await px(f, 900, v - 20); check('單盤畫的線到全盤：接在日盤那一段', eq(await vis(), [0, 1, 2]) && (await ink(f, '#tvDrawCanvas', e.x, e.y)) > 0, [await vis(), await ink(f, '#tvDrawCanvas', e.x, e.y)]); } await f.shot('W2');
    await f.page.click('#tvOvBar [data-ov-days="3"]'); await f.nap(300); { const e = await px(f, 900, v - 20); check('全盤 3日：線還在原來的時間', (await ink(f, '#tvDrawCanvas', e.x, e.y)) > 0); }
    check('沒有程式錯誤', !f.errors.length, f.errors); await f.ctx.close();
  });

  // ───────── X 複查補的：資料不齊、除權息、跟別的畫面接起來 ─────────
  await sect('X', async () => {
    const c = '9901', D2 = DAYS[2], D3 = DAYS[3], x = await open(browser, emb(c), { tag: 'X' }), db = dayBar(D2, M1[c][D2]);
    await pick(x, D2); let d = await dump(x);
    check('開盤那 5 分鐘不可以不見（Yahoo 09:00 那根的量是 0，價位是真的）：第一點 09:00、開盤價照日K', d.pts[0][0] === 0 && near(d.pts[0][1], five(c, D2)[0][1]) && near(d.open, db.open), [d.pts.slice(0, 2), five(c, D2).slice(0, 2), d.open, db.open]);
    { const a = await x.ev(() => ({ amt: tvState.m.amt, est: tvState.m.amtEst, avg: tvState.m.avgNow })); const y = past5(c).filter((b) => b.ts >= T(D2, 0) && b.ts < T(D2, 265)), v = y.reduce((s, b) => s + b.volume, 0), av = y.reduce((s, b) => s + (b.high + b.low + b.close) / 3 * b.volume, 0) / v;
      check('成交值照日K 的總量估（Yahoo 每一根的量加起來比真的少），標「估」', a.est && near(a.avg, av, 1e-6) && near(a.amt / (av * db.volume * 1000), 1, 1e-6), [a, av, db.volume, v]); }
    { const t = await x.ev(() => { document.querySelector('[data-tv-low="d"], [data-tv-low="detail"]').click(); return document.getElementById('tvRoot').querySelector('.tv-right').innerText.replace(/\s+/g, ' '); }); check('右下明細寫清楚：那天每 5 分鐘的彙總、量加起來比總量少', /那天每 5 分鐘的彙總/.test(t) && /比總量少/.test(t) && !/秒取樣/.test(t), t.slice(-300)); }
    { const p = await x.ev(() => chartStateForParent()), n = await x.ev(() => tvState.mN.price); check('看以前的日子時，外面那一頁（看盤版面左上角、多檔走勢的標題）拿到的還是現在的價位', near(p.close, n) && p.day.date === TODAY && near(p.close, quote(c).price), [p, n]); }
    { const r = await x.ev(async (t) => { const f = window.tvQbookLast, g = tvQbook, q0 = tvState.q; tvState.ticks = []; tvState.lastTickKey = ''; const q = Object.assign({}, q0, { price: null, tickVol: null, time: '13:30:05', volume: q0.volume + 7 }); tvQbook = () => Promise.resolve(q); tvState.qAt = 0; await tvTick(true); tvQbook = g; const k = tvState.ticks[0]; tvState.q = q0; return k ? JSON.parse(JSON.stringify(k)) : null; }, 0); check('看以前的日子時，明細照樣記得到現在估的價位', !!r && Object.values(r).some((v) => typeof v === 'number' && Math.abs(v - quote(c).price) < 2), r); }
    await x.page.focus(sel); await pick(x, D3); check('選完日期，鍵盤 ↑↓ 可以直接換股票（游標不留在下拉裡）', (await x.ev(() => document.activeElement && document.activeElement.tagName)) !== 'SELECT'); await pick(x, D2);
    { const k = (await opts(x)).o.pop()[0]; await pick(x, k); const t = await x.ev(() => [document.getElementById('tvSubs').innerText + document.getElementById('tvRoot').querySelector('.tv-right').innerText, document.getElementById('tvNote').textContent]); check('太早、沒有 5 分K 的日子：副圖、明細不會寫「開盤後開始畫」「還沒有成交」', /沒有 5 分K/.test(t[1]) && !/開盤後開始畫|還沒有成交|比總量少/.test(t[0]) && (t[0].match(/沒有 5 分K/g) || []).length >= 2, [t[1], t[0].slice(-300)]); await pick(x, D2); }
    // 看 K 線、換股票、換回來
    await x.ev(() => chartGoTf('daily')); await x.nap(150); await x.ev(() => openStockChart('9902', '測試乙', 'daily')); await x.nap(400); await x.ev(() => openStockChart('9901', '測試甲', 'daily')); await x.nap(400); await x.ev(() => chartGoTf('trend')); await x.till(() => tvState.m && tvState.m.code === '9901' && tvState.g); await x.nap(200);
    d = await dump(x); check('中間看過別檔的 K 線再回來：也是回到今天', d.date === TODAY && (await opts(x)).v === '', [d.date, await opts(x).then((o) => o.v)]);
    // 手上那份 5 分K 不夠長、不完整、是還原值：不可以拿來充數
    const put = (days, day, f) => x.ev(([b, k]) => { tvState.mk = Object.assign({}, tvState.mk, { code: '9901', m5: { bars: b, busy: false, at: Date.now(), err: '', n: 0, pend: false, stop: false, none: false, day: k } }); }, [[].concat(...days.map((q) => agg(M1[c][q], 5))).filter(f || (() => true)), day]);
    await x.ev(() => { tvState.ovX = null; tvOvSet('reg', 1); }); await put([DAYS[1], DAYS[2], DAYS[3], TODAY], TODAY); await pick(x, D2); await x.till(() => tvState.ovX && !tvState.ovX.busy); await x.nap(150); d = await dump(x);
    check('手上的 5 分K 只有 4 天：前面不夠的改用 Yahoo 那份，迴歸通道照樣有', !!d.reg && samePts(d.pts, five(c, D2)), [d.reg, d.pts.length]);
    await x.ev(() => { tvState.ovX = null; }); await put([DAYS[0], DAYS[1], DAYS[2], DAYS[3]], DAYS[3], (b) => b.ts < T(D3, 120)); await pick(x, D3); await x.till(() => tvState.ovX && !tvState.ovX.busy); await x.nap(150); d = await dump(x);
    check('整晚開著、昨天只載到 11:00 的那一份：不拿來當昨天整天的', samePts(d.pts, five(c, D3)), [d.pts.length, five(c, D3).length, d.pts.slice(-1)]);
    await x.ev(() => { tvState.ovX = null; }); await put(past, TODAY, (b) => b.ts < T(D2, 0) || b.ts >= T(D2, 180)); await pick(x, D2); await x.till(() => tvState.ovX && !tvState.ovX.busy); await x.nap(150); d = await dump(x);
    check('那一天前半段是空的（後來才開始收的）：換成 Yahoo 整天的', samePts(d.pts, five(c, D2)), [d.pts.length, d.pts[0]]);
    await x.ev((b) => { tvState.mk = null; const k = currentChart; window.__k = [k.tf, k.rawBars, k.minAdj, k.loadingToken, k.isRealBars]; k.tf = 'm5'; k.rawBars = b; k.minAdj = true; k.loadingToken = null; k.isRealBars = true; tvRender(); }, [].concat(...DAYS.map((q) => agg(M1[c][q], 5))).map((b) => Object.assign({}, b, { open: b.open * 0.9, high: b.high * 0.9, low: b.low * 0.9, close: b.close * 0.9 })));
    await x.nap(150); d = await dump(x); check('底下 K 線切成「還原值」：以前的日子還是畫原本的成交價', samePts(d.pts, five(c, D2)), [d.pts.slice(0, 2), five(c, D2).slice(0, 2)]); await x.ev(() => { const k = currentChart; [k.tf, k.rawBars, k.minAdj, k.loadingToken, k.isRealBars] = window.__k; });
    // 很少成交的股票：最後一筆盤中的在 13:00 以前，收盤撮合又成交
    await x.ev(() => { tvState.ovX = null; }); await put(past, TODAY, (b) => b.ts < T(D2, 0) || b.ts > T(D2, 300) || (b.ts < T(D2, 200) && b.ts !== T(D2, 60))); await x.ev((b) => { tvState.ovX = { code: '9901', day: taipeiDateStr(Date.now()), bars: b, busy: false }; }, past5(c).filter((b) => b.ts < T(D2, 0) || b.ts > T(D2, 300) || b.ts < T(D2, 200))); await pick(x, D2); d = await dump(x);
    check('很少成交、13:20 沒有 K 棒的：線還是接到收盤價', near(d.pts[d.pts.length - 1][1], db.close) && d.pts[d.pts.length - 1][0] === 265, [d.pts.slice(-2), db.close]);
    // Yahoo 有些日子多一根 13:25 的，只有收盤撮合以前那幾筆，不是收盤價
    await x.ev((b) => { tvState.mk = null; tvState.ovX = { code: '9901', day: taipeiDateStr(Date.now()), bars: b, busy: false }; tvOvSet('days', 3); }, past5(c).concat([D2, DAYS[1]].map((q) => { const v = lastClose(c, q) + 2; return { ts: T(q, 265), open: v, high: v, low: v, close: v, volume: 5 }; })).sort((a, b) => a.ts - b.ts)); await x.nap(150); d = await dump(x);
    check('Yahoo 多出來的 13:25 那根不是收盤價：最後一點照日K 收盤（前兩天的也是）', d.pts.length === 54 && near(d.pts[53][1], db.close) && near((d.hist.find((q) => q[0] === 265 - 271) || [])[1], lastClose(c, DAYS[1])), [d.pts.slice(-2), db.close, d.hist.slice(-2), lastClose(c, DAYS[1])]);
    await x.ev(() => { tvState.mk = null; tvState.ovX = null; tvOvSet('days', 1); tvOvSet('reg', 0); }); check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    // 除權息那天：漲跌跟參考價比
    urls.length = 0; const e = await open(browser, emb(EXD.code), { tag: 'X 除權息', ls: { tvOv: JSON.stringify({ cdp: 1 }) } }), pc = lastClose(EXD.code, DAYS[1]), rf = tk(pc * EXD.factor), eb = dayBar(EXD.date, M1[EXD.code][EXD.date]);
    await pick(e, EXD.date); await e.till((v) => Math.abs(tvState.m.ref.v - v) < 1e-6, rf, 40); d = await dump(e); const lim = await e.ev(() => tvState.m.lim), nt = await e.ev(() => document.getElementById('tvNote').textContent);
    check('除權息那一天：昨收換成參考價（前一天收盤扣掉權息），漲跌、漲跌停跟著', near(d.ref, rf) && near(d.chg, eb.close - rf) && near(lim.up, Math.floor(rf * 1.1 / 0.5 + 1e-6) * 0.5) && near(lim.down, Math.ceil(rf * 0.9 / 0.5 - 1e-6) * 0.5), [d.ref, rf, pc, d.chg, lim]);
    { const pv = dayBar(DAYS[1], M1[EXD.code][DAYS[1]]), k = rf / pc; check('除權息那一天：CDP 用換算過的前一天高低收', near(d.cdp.cdp, cdpOf(pv)[2] * k, 1e-3) && near(d.cdp.ah, cdpOf(pv)[0] * k, 1e-3), [d.cdp, cdpOf(pv).map((v) => v * k)]); }
    check('下面寫那天除權息，不寫「今天除權息」', /除權息/.test(nt) && !/今天除權息/.test(nt), nt);
    { const v = await e.ev(([a, b]) => { const S = tvState, k = [S.daily, S.exF, S.ovX], t = taipeiDateStr(Date.now()), f = (c, p) => { S.daily = [{ ts: a, open: p, high: p, low: p, close: p, volume: 9 }, { ts: b, open: p, high: p, low: p, close: p, volume: 9 }]; S.exF = { code: c, day: t, ev: [{ date: b, factor: 0.98 }] }; S.ovX = { code: c, day: t, bars: [], busy: false }; return tvdStock(c, b).q.prevClose; }, r = [f('0099', 35.27), f('0099', 88.35), f('9904', 35.25), f('9904', 742)]; [S.daily, S.exF, S.ovX] = k; return r; }, [DAYS[1], DAYS[2]]);
      check('參考價照升降單位取整：ETF 是 0.01／0.05，股票照價位', near(v[0], 34.56, 1e-9) && near(v[1], 86.6, 1e-9) && near(v[2], 34.55, 1e-9) && near(v[3], 727, 1e-9), v); }
    await pick(e, DAYS[3]); d = await dump(e); check('除權息隔天：昨收就是前一天的收盤', near(d.ref, lastClose(EXD.code, DAYS[2])), [d.ref]); await pick(e, ''); d = await dump(e); check('選回今天：照證交所的昨收', near(d.ref, quote(EXD.code).prevClose));
    check('除權息日期一檔只問一次', hits(/bars1d\/9904\?adj=1/) === 1, urls.filter((u) => /bars1d/.test(u))); check('沒有程式錯誤', !e.errors.length, e.errors); await e.ctx.close();
    // 很少成交的股票期貨：兩筆中間隔超過一個小時，還是同一盤
    const f = await open(browser, emb('IDX_CDF'), { tag: 'X 股期', at: TODAY + 'T11:00:30+08:00' }), keep = { d: [0, 1, 90, 200, 299], n: [3, 100, 320, 500, 690] }, thin = SF.map((q) => ({ day: q.day, k: q.k, a: q.a.filter((b) => keep[q.k].some((m) => Math.abs((b.ts - (q.k === 'n' ? at(tvDayOf(q.a[0].ts), '17:25') : q.a[0].ts)) / 60000 - m) < 1.5)) }));
    await f.ev((b) => { tvLoadBars = async () => true; tvState.raw = b; tvState.sel = tvPickSession('IDX_CDF', b); tvRender(); }, futRaw(thin).map((b) => ({ ts: b.ts, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume, prevRef: b.ref }))); await f.nap(150);
    const of = await opts(f), one = SES.slice(0, -1).reverse(); check('很少成交的股期：一盤只列一次（中間隔超過一小時、跨半夜都算同一盤）', eq(of.o.slice(1).map((q) => q[0]), one.map((s) => s[2] + s[1])), of.o);
    await pick(f, '2026-12-15n'); d = await dump(f); const tn = thin.find((q) => q.day === '2026-12-16' && q.k === 'n'); check('選那一盤：整盤都畫，不是只畫最後一段', samePts(d.pts, tn.a.map((b) => [(b.ts - at('2026-12-15', '17:25')) / 60000, b.close])) && d.n === 695, [d.n, d.pts, tn.a.length]);
    await f.ctx.close();
    // 選了日期再切「單盤｜全盤」：停在同一天
    const g = await open(browser, emb('IDX_TXF'), { tag: 'X 台指期', at: TODAY + 'T11:00:30+08:00' }), tap = async (k) => { await g.page.click('#tvOvBar [data-ov-ses="' + k + '"]'); await g.nap(200); return [(await opts(g)).v, await g.ev(() => tvState.m.date + '|' + tvState.m.sess.n)]; };
    await pick(g, '2026-12-15d'); const q1 = await tap('full'), q2 = await tap('one'); await pick(g, '2026-12-15n'); const q3 = await tap('full'); check('選了 12/15 再按全盤、單盤：還是 12/15（夜盤的算下一個交易日）', eq(q1, ['2026-12-15', '2026-12-15|1140']) && eq(q2, ['2026-12-15d', '2026-12-15|300']) && eq(q3, ['2026-12-16', '2026-12-16|1140']), [q1, q2, q3]);
    { const v = await g.ev(() => { const k = cdw.items; cdw.items = [{ id: 'x', type: 'trend', tfg: 't', ss: 'f', pts: [null, null] }, { id: 'y', type: 'rect', tfg: 't', ss: 'f', pts: [] }, { id: 'z', type: 'hline', tfg: 't', ss: 'f', pts: [{ t: Date.now(), p: tvState.m.price }] }]; tvOvSet('ses', 'one'); let r; try { r = cdVis().map((d) => d.id).join(); } catch (e){ r = String(e); } cdw.items = k; tvOvSet('ses', 'full'); return r; }); check('畫線存檔裡有壞掉的：那幾條不畫，別的照畫', v === 'z', v); }
    await tap('one'); check('沒有程式錯誤', !g.errors.length && !f.errors.length, g.errors.concat(f.errors)); await g.ctx.close();
  });

  // ───────── H 手機、iPad：日期、單盤｜全盤、3日也有（2026-12-31），沒有重設、畫線 ─────────
  await sect('H', async () => {
    for (const [nm, dv] of [['手機', 'iPhone 13'], ['iPad', 'iPad Pro 11 landscape']]) for (const c of ['9901', 'IDX_TXF']){
      const fut = c !== '9901', x = await open(browser, emb(c), { tag: nm + ' ' + c, device: Object.assign({}, devices[dv], { defaultBrowserType: undefined }), at: TODAY + 'T11:00:30+08:00', ls: { tvOv: JSON.stringify({ ses: 'full', days: 1 }) } }); await x.nap(600);
      const st = () => x.ev(() => ({ n: tvState.m.sess.n, date: tvState.m.date, pk: !!tvState.m.pk, days: tvOvDebug() && tvOvDebug().days ? tvOvDebug().days.length : 0, ui: ['#tvdRst', '#tvDrawCanvas'].concat(document.getElementById('tvRoot').dataset.lay === 'S' ? ['#tvSubs .tv-sub'] : []).filter((k) => document.querySelector(k)), pan: tvPanOk(), sw: document.documentElement.scrollWidth <= innerWidth })), s0 = await st();
      check(nm + '、' + c + '：記過「全盤」的，台指期就看全盤（夜盤接日盤）、股票照舊；沒有重設、拖動、畫線', s0.n === (fut ? 1140 : 270) && s0.date === TODAY && (fut || !s0.pk) && !s0.ui.length && !s0.pan && s0.sw, s0);
      await x.page.tap('#tvOvMore'); await x.nap(200); const op = await x.ev(() => [...document.querySelectorAll('#tvOvPop [data-tvd-day] option')].map((o) => o.value)); await x.page.selectOption('#tvOvPop [data-tvd-day]', '2026-12-15'); await x.nap(500); const s1 = await st();
      check(nm + '、' + c + '：「圖層 ▾」裡的「看哪一天」選 12/15，就看那一天', op[0] === '' && op.includes('2026-12-15') && s1.date === '2026-12-15' && s1.pk && s1.n === s0.n, [op.slice(0, 4), s1]);
      await x.page.selectOption('#tvOvPop [data-tvd-day]', ''); await x.nap(300); await x.page.tap('#tvOvPop [data-ov-days="3"]'); await x.nap(500); const s2 = await st(); check(nm + '、' + c + '：回到今天，再按 3日：接前兩天', s2.date === TODAY && (fut || !s2.pk) && s2.days >= 3 && await x.ev(() => tvOvCfg().days === 3), s2); check(nm + '沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    }
  });

  await browser.close(); server.close();
  const bad = results.filter((v) => !v).length; console.log('\n' + (bad ? '✗ ' + bad + ' 項沒過（共 ' : '✓ 全部通過（') + results.length + ' 項，' + Math.round((Date.now() - t00) / 1000) + ' 秒）');
  process.exit(bad ? 1 : 0);
})();
