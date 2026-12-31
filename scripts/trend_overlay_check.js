// 走勢圖疊圖本機檢查（2026-12-27）。
// 使用者：「它有多空趨勢上面那些東西，我們也可以加進去…當沖訊號這些…做到我們的那個走勢圖裡面去，就是分成兩個螢幕的那個走勢圖」
//   → 電腦的走勢圖多一排開關：多空趨勢底色、大龍門、當沖訊號★、成交價底色、迴歸通道、最高最低、天燈樓梯、CDP 線、N日高低、當日／3日、顏色。
// 2026-12-31 使用者：「手機版的話跟 iPad 版也要做那個走勢圖，也要做回歸通道」→ 手機、iPad 也有，同一套計算（H 段）。
// 不連線上：載入 src/index.js 那個 Worker，用本機小伺服器開「只有 K 線圖」那一頁（?embed=chart），K 棒、報價全部是編的（代號 99xx）。
// 跑法：node build/assemble.js && node scripts/trend_overlay_check.js      （要有 Playwright＋Chromium，約 1 分鐘）
//   P 左鍵按住左右拖、放大時縱軸跟著放大、線的顏色和粗細（2026-12-31）    K 右下小 K 線的天燈樓梯、大龍門：三個週期、開關、顏色、粗細
//   只跑其中幾段：SECT=V,S node scripts/trend_overlay_check.js     要留截圖：SHOTS=/某個資料夾 node scripts/trend_overlay_check.js
//   V 每種疊圖的數值（用這支自己寫的第二套算法核對）＋畫出來的位置、顏色    S 開關、下拉、顏色、記住、小視窗
//   Q 前幾天的從哪裡來：不自己去要 1 分K、不多打請求（5 分K 攤開的數值也在這裡核對）    R 除權息    O 開著過夜    G 期貨夜盤、美股
//   L 盤中新的一分鐘    I 加權（只有 5 分K）    N 剛上市、還在補、缺前一天、日K 慢一天、抓不到    C 換股票不殘留    D 3日走勢
//   W 2×1 右格的寬度（單一格各種寬度＋真的看盤版面）    M 手機、平板圖層全關時跟以前一樣    H 手機、iPad 的疊圖
// M 段：手機、平板圖層全關時，把每一筆繪圖指令記下來，跟加疊圖以前那一版存的（scripts/fixtures/trend_touch_draw.json）比，一筆都不能差。
//   以後「故意」改手機走勢圖的畫法，改完看過圖再重存：UPDATE=1 SECT=M node scripts/trend_overlay_check.js（TVOV_HTML=/某個/舊頁面.html 可以拿別份網頁來存、來比）
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const tapFix = require('./lib/webkit_tap');   // Safari 核心在 iPad 上手指點的位置要換算（說明在那支裡面）；Chromium 不動
const { chromium, webkit, devices } = require('playwright');   // ENGINE=webkit：用 Safari 核心跑（只有 GitHub 的 mobile-check.yml 有裝，MODE=local）
const { renderHome } = require('./page_syntax_check.js');
const SECT = String(process.env.SECT || 'V,Q,S,R,O,G,L,I,N,C,D,P,K,W,X,M,H').split(',').map((s) => s.trim()), SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 900))); }

// ───────── 假資料：5 個交易日的 1 分K（最後一天＝2026-12-16），有幾分鐘故意沒成交 ─────────
const DAYS = ['2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16'], TODAY = DAYS[4];
const T = (d, m) => Date.parse(d + 'T09:00:00+08:00') + m * 60000;
const lcg = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const tk = (v) => Math.round(v * 2) / 2;
function gen(p0, seed, legs){   // legs：今天每一段 [到第幾分鐘, 每分鐘漂多少（檔）]；前幾天小幅來回
  const rnd = lcg(seed), out = {}; let p = p0;
  DAYS.forEach((d, di) => {
    const a = []; let cum = 0;
    for (let i = 0; i <= 270; i++){
      if (i >= 265 && i < 270) continue;             // 13:25～13:29 只收單不成交，13:30 一次撮合
      if (i > 3 && i < 260 && rnd() < 0.09) continue;   // 沒成交的分鐘
      const drift = di === 4 ? legs.find((q) => i <= q[0])[1] : Math.sin((i + di * 80) / 40) * 0.14;
      const o = i && rnd() < 0.2 ? tk(p + (rnd() - 0.5) * 1.4) : p, c = tk(p + drift + (rnd() - 0.5) * 2.1), h = Math.max(o, c) + (rnd() < 0.35 ? 0.5 : 0), l = Math.min(o, c) - (rnd() < 0.35 ? 0.5 : 0);
      const v = 5 * (3 + Math.floor(rnd() * 40 + (i === 270 ? 200 : 0)));
      cum += c * v * 1000; p = c;
      a.push({ ts: T(d, i), open: o, high: h, low: l, close: c, volume: v, buy_volume: Math.round(v * 0.6), sell_volume: Math.round(v * 0.4), total_amount: cum });
    }
    out[d] = a;
  });
  return out;
}
const dayBar = (d, a) => ({ ts: d, open: a[0].open, high: Math.max(...a.map((b) => b.high)), low: Math.min(...a.map((b) => b.low)), close: a[a.length - 1].close, volume: a.reduce((s, b) => s + b.volume, 0) });
const agg = (a, min) => { const o = [], w = min * 60000; a.forEach((b) => { const k = Math.floor(b.ts / w) * w, L = o[o.length - 1]; if (L && L.ts === k){ L.high = Math.max(L.high, b.high); L.low = Math.min(L.low, b.low); L.close = b.close; L.volume += b.volume; } else o.push({ ts: k, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }); }); return o; };
const LEGS_A = [[25, 0.5], [60, -0.05], [95, -0.75], [125, -0.05], [160, 0.75], [200, 0.05], [235, -0.55], [270, 0.1]], LEGS_B = [[60, -0.5], [120, 0.1], [180, 0.6], [270, -0.2]];
const M1 = { 9901: gen(200, 61, LEGS_A), 9902: gen(120, 977, LEGS_B) };
const NAMES = { 9901: '測試甲', 9902: '測試乙', 9903: '測試新', 9904: '測試補', 9905: '測試缺', 9906: '測試慢', 9907: '測試壞', 9908: '測試息' };
// 9903～9908 用跟 9901 一樣的今天，差別在前幾天給不給；9908 今天除權息：今天以前的成交價都是 1.04 倍（今天的參考價＝9901 的昨收）
const XK = 1.04, XM = Object.fromEntries(DAYS.map((d, i) => [d, i === 4 ? M1[9901][d] : M1[9901][d].map((b) => Object.assign({}, b, { open: b.open * XK, high: b.high * XK, low: b.low * XK, close: b.close * XK }))]));
const src = (c) => (String(c) === '9908' ? XM : M1[c] || M1[9901]);
const pastDays = DAYS.slice(0, 4), ST = { cut: 999, hold: null, held: [] };
const release = () => { ST.hold = null; ST.held.splice(0).forEach((f) => f()); };   // 把扣住的請求放行
const todayBars = (c) => src(c)[TODAY].filter((b) => b.ts <= T(TODAY, ST.cut));
function daily(c){
  if (c === '9903') return [];
  const have = c === '9906' ? pastDays.slice(0, 3) : pastDays, real = have.map((d) => dayBar(d, src(c)[d])), out = [], rnd = lcg(5); let p = real[0].open, t = Date.parse('2026-12-09T00:00:00Z');
  while (out.length < 120){ const w = new Date(t).getUTCDay(); if (w && w < 6){ const o = tk(p * (1 + (rnd() - 0.5) * 0.02)); out.unshift({ ts: new Date(t).toISOString().slice(0, 10), open: o, high: Math.max(o, p) + 1, low: Math.min(o, p) - 1, close: p, volume: 30000 }); p = o; } t -= 864e5; }
  return out.concat(real);
}
const prevClose = (c) => { const a = M1[c] || M1[9901], b = a[DAYS[3]]; return b[b.length - 1].close; };   // 證交所給的參考價（除權息那天已經扣過）
const havePast = (c) => (c === '9903' ? [] : c === '9905' ? pastDays.slice(0, 3) : pastDays);   // 9903 剛上市、9905 缺前一個交易日
const range1 = (c) => [].concat(...havePast(c).map((d) => src(c)[d]), todayBars(c));   // 1 分K（使用者按「1分」才會來要）
// 5 分K：一天 54 根，13:30 收盤撮合算在 13:25 那根（後端是這樣）；Yahoo 那份前幾天只到 13:20，沒有那一根（2026-12-31 用正式資料看過）
const to5 = (a) => agg(a, 5).reduce((o, b) => { const L = o[o.length - 1]; if (L && (b.ts - T(DAYS[0], 0)) % 864e5 === 270 * 60000){ if (L.ts === b.ts - 300000){ L.high = Math.max(L.high, b.high); L.low = Math.min(L.low, b.low); L.close = b.close; L.volume += b.volume; } else o.push(Object.assign({}, b, { ts: b.ts - 300000, open: b.close, high: b.close, low: b.close })); } else o.push(b); return o; }, []);
const past5 = (c) => [].concat(...havePast(c).map((d) => to5(src(c)[d])));
const IDX = (() => { const o = []; pastDays.concat(TODAY).forEach((d) => src('9901')[d].forEach((b) => o.push({ ts: b.ts, open: b.open * 100, high: b.high * 100, low: b.low * 100, close: b.close * 100, volume: 0 }))); return agg(o, 5); })();
const idxNow = () => IDX.filter((b) => b.ts <= T(TODAY, ST.cut));
const idxDaily = () => daily('9901').map((b) => Object.assign({}, b, { open: b.open * 100, high: b.high * 100, low: b.low * 100, close: b.close * 100 }));
function quote(c){
  const a = todayBars(c), L = a[a.length - 1], pc = prevClose(c), hm = new Date(L.ts + 8 * 36e5 + 58000).toISOString().slice(11, 19);
  return { status: 'ok', code: c, name: NAMES[c], market: 'tse', price: L.close, prevClose: pc, open: a[0].open, high: Math.max(...a.map((b) => b.high)), low: Math.min(...a.map((b) => b.low)), volume: a.reduce((s, b) => s + b.volume, 0), tickVol: 3, time: L.ts >= T(TODAY, 270) ? '13:30:00' : hm, date: TODAY.replace(/-/g, ''),
    limitUp: tk(pc * 1.1), limitDown: tk(pc * 0.9), asks: [1, 2, 3, 4, 5].map((k) => ({ p: L.close + 0.5 * k, v: 10 * k })), bids: [0, 1, 2, 3, 4].map((k) => ({ p: L.close - 0.5 * k, v: 12 * (k + 1) })) };
}
// 台指期（日盤 08:45～13:45、夜盤 15:00～隔天 05:00）到 12/17 01:00；美股那一檔一盤 24 小時（台北 09:00 起）到 12/16 14:00
const LONG = (() => {
  const run = (t0, n, p, rnd, ref) => { const o = []; for (let i = 0; i < n; i++){ const c = Math.round(p.v + (rnd() - 0.5) * 12); o.push({ ts: t0 + i * 60000, open: p.v, high: Math.max(p.v, c) + 1, low: Math.min(p.v, c) - 1, close: c, volume: 20 + Math.floor(rnd() * 90), ref }); p.v = c; } return o; };
  const at = (d, h) => Date.parse(d + 'T' + h + ':00+08:00'), f = { v: 23000 }, s = { v: 6000 }, r1 = lcg(31), r2 = lcg(87), D3 = DAYS.slice(2), txf = [], soxx = [];
  D3.forEach((d, i) => { txf.push(...run(at(d, '08:45'), 301, f, r1, 23000), ...run(at(d, '15:00'), i === 2 ? 601 : 841, f, r1, 23000)); });
  DAYS.forEach((d, i) => soxx.push(...run(at(d, '09:00'), i === 4 ? 301 : 1440, s, r2, 6000)));
  const day = (p, k) => daily('9901').map((b) => ({ ts: b.ts, open: b.open * k, high: b.high * k, low: b.low * k, close: b.close * k, volume: 1000 }));
  return { txf: { m: txf, d: day(0, 115) }, soxx: { m: soxx, d: day(0, 30) } };
})();
let html = '', base = '';
const reqs = {}, urls = [];
const hits = (re) => urls.filter((q) => re.test(q)).length;
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), p = u.pathname, j = (o, st) => { res.writeHead(st || 200, { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
    reqs[p] = (reqs[p] || 0) + 1; urls.push(req.url);
    if (ST.hold && ST.hold.test(req.url)){ ST.held.push(handle); return; }
    if (ST.stall && ST.stall.test(req.url)){ ST.stall = null; res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.write('{"bars":['); return; }   // 標頭到了、內容卡住（只卡一次）
    handle();
    function handle(){
    if (p === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); return res.end(html); }
    let m;
    if ((m = /^\/api\/bars1m\/(99\d\d)$/.exec(p))) return j({ status: 'ok', bars: todayBars(m[1]) });
    if ((m = /^\/api\/bars1mrange\/(99\d\d)$/.exec(p))) return j({ status: 'ok', bars: range1(m[1]), bootstrap: { history_ok: true } });
    if ((m = /^\/api\/bars\/(99\d\d)$/.exec(p))) return j({ status: 'ok', bars: to5(todayBars(m[1])) });
    if ((m = /^\/api\/bars5(range|ext)\/(99\d\d)$/.exec(p))){   // 9907 兩支都壞；9904 後端的歷史還在回補（只給今天），Yahoo 那份有
      if (m[2] === '9907') return j({ status: 'error' }, 500);
      const wait = m[1] === 'range' && m[2] === '9904'; return j({ status: 'ok', bars: (wait ? [] : m[1] === 'ext' ? past5(m[2]).filter((b) => (b.ts - T(DAYS[0], 0)) % 864e5 !== 265 * 60000) : past5(m[2])).concat(to5(todayBars(m[2]))), bootstrap: { history_ok: !wait } });
    }
    if ((m = /^\/api\/bars1d\/(99\d\d)$/.exec(p))) return j({ status: 'ok', bars: daily(m[1]) });
    if (p === '/api/quote-book'){ const c = u.searchParams.get('code'); return NAMES[c] ? j(quote(c)) : j({ status: 'empty' }); }
    if ((m = /^\/api\/idx-bars\/(txf|soxx)$/.exec(p))) return j({ status: 'ok', bars: u.searchParams.get('tf') === '1d' ? LONG[m[1]].d : u.searchParams.get('tf') === '5m' ? agg(LONG[m[1]].m, 5) : LONG[m[1]].m });
    if ((m = /^\/api\/idx-bars\/(\w+)$/.exec(p))) return j({ status: 'ok', bars: u.searchParams.get('tf') === '1d' ? idxDaily() : idxNow() });
    if (p.startsWith('/api/')) return j({});
    res.writeHead(404); res.end('');
    }
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; r(server); }));
}

// ───────── 第二套算法（一根一根重頭數，跟頁面裡的寫法不同） ─────────
// 每一天補平沒成交的分鐘 → [{ t, o, h, l, c, day, m 第幾分鐘 }]
function filled(dayBars, step){
  const st = step || 1, out = [], byM = new Map(dayBars.map((b) => [Math.round((b.ts - T(b._d, 0)) / 60000), b])), ms = [...byM.keys()].sort((a, b) => a - b); let last = null;
  for (let m = ms[0]; m <= ms[ms.length - 1]; m += st){ const b = byM.get(m); if (b){ last = b.close; out.push({ t: b.ts, o: b.open, h: b.high, l: b.low, c: b.close, m, day: b._d, real: true }); } else out.push({ t: T(dayBars[0]._d, m), o: last, h: last, l: last, c: last, m, day: dayBars[0]._d, real: false }); }
  return out;
}
const tag = (d, a) => a.map((b) => Object.assign({ _d: d }, b));
// 前幾天只有 5 分K：每根攤成 5 根 1 分K——收盤走直線（從上一根 5 分K 的收盤到這一根的收盤，一天的第一根從開盤價起），最高、最低只給一分鐘
// （收漲：第 2 分鐘最低、第 4 分鐘最高；收跌反過來）；13:25 那根＝收盤撮合，只算 13:29 一分鐘
function open5(b5){
  const out = []; let from = b5[0].open;
  b5.forEach((b) => {
    const rise = b.close >= b.open, hiAt = rise ? 3 : 1, loAt = rise ? 1 : 3;
    if (new Date(b.ts).getUTCHours() === 5 && new Date(b.ts).getUTCMinutes() === 25) out.push(Object.assign({}, b, { ts: b.ts + 240000 }));
    else [0, 1, 2, 3, 4].forEach((k) => { const a = from + (b.close - from) * k / 5, z = from + (b.close - from) * (k + 1) / 5; out.push({ ts: b.ts + k * 60000, open: a, close: z, high: Math.max(a, z, k === hiAt ? b.high : 0), low: Math.min(a, z, k === loAt ? b.low : 1e9), volume: b.volume / 5 }); });
    from = b.close;
  });
  return out;
}
function truth(rows, win){
  const n = rows.length, W = win || [13, 21, 34, 55], C = rows.map((b) => b.c), H = rows.map((b) => b.h), L = rows.map((b) => b.l), mx = (a, i, j) => Math.max(...a.slice(i, j)), mn = (a, i, j) => Math.min(...a.slice(i, j));
  const lit = W.map((w) => C.map((c, i) => (i < w ? 0 : c > mx(H, i - w, i) ? 1 : c < mn(L, i - w, i) ? -1 : 0)));
  const cnt = C.map((_, i) => lit.reduce((s, a) => s + a[i], 0));
  const trend = C.map((_, i) => { const v = lit.map((a) => { for (let k = i; k >= 0; k--) if (a[k]) return a[k]; return 0; }); return v.every((x) => x === 1) ? 1 : v.every((x) => x === -1) ? -1 : 0; });
  const lamps = []; C.forEach((_, i) => { if (Math.abs(cnt[i]) !== W.length) return; let k = i - 1; while (k >= 0 && !cnt[k]) k--; if (k < 0 || cnt[k] !== cnt[i]) lamps.push([i, Math.sign(cnt[i])]); });
  // 天燈樓梯：破前 13 根換邊；換邊以後（至少往前 13 根）再創新高（低）就把線移到最近 5 根的最低（高）
  const stair = new Array(n).fill(null), sdir = new Array(n).fill(0); let side = 0, val = null, from = 0;
  for (let i = 13; i < n; i++){
    const brkUp = C[i] > mx(H, i - 13, i), brkDn = C[i] < mn(L, i - 13, i);
    if (side !== 1 && brkUp){ side = 1; from = i; val = mn(L, Math.max(0, i - 3), i + 1); }
    else if (side !== -1 && brkDn){ side = -1; from = i; val = mx(H, Math.max(0, i - 4), i + 1); }
    else if (side === 1 && C[i] > mx(H, Math.min(from, i - 13), i)) val = mn(L, i - 4, i + 1);
    else if (side === -1 && C[i] < mn(L, Math.min(from, i - 13), i)) val = mx(H, i - 4, i + 1);
    if (side){ stair[i] = val; sdir[i] = side; }
  }
  // 大龍門：收盤衝出 50／120／240 根布林 1.5 倍標準差，5 根指數均線也在 50 根那一組外面
  const ema = []; C.forEach((c, i) => ema.push(i ? ema[i - 1] * 2 / 3 + c / 3 : c));
  const bb = (i, w) => { const a = C.slice(i - w + 1, i + 1), m = a.reduce((s, v) => s + v, 0) / w, sd = Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / w); return [m + 1.5 * sd, m - 1.5 * sd]; };
  const gate = C.map((c, i) => { if (i < 239) return 0; const q = [50, 120, 240].map((w) => bb(i, w)); if (!(q[0][0] > q[0][1])) return 0; return q.every((x) => c >= x[0]) && ema[i] >= q[0][0] ? 1 : q.every((x) => c <= x[1]) && ema[i] <= q[0][1] ? -1 : 0; });
  return { cnt, trend, lamps, stair, sdir, gate };
}
const cdpRef = (d) => { const c = (d.high + d.low + d.close * 2) / 4; return { ah: c + d.high - d.low, nh: c * 2 - d.low, cdp: c, nl: c * 2 - d.high, al: c - (d.high - d.low) }; };
function regRef(code, cnt){   // 前 cnt 天每 5 分鐘一個收盤（13:30 併進最後一個），x＝離今天開盤幾格（一天 271 格）
  const pts = []; pastDays.slice(-cnt).forEach((d, i) => { const g = {}; src(code)[d].forEach((b) => { g[Math.min(53, Math.floor((b.ts - T(d, 0)) / 3e5))] = b.close; }); Object.keys(g).forEach((k) => pts.push([(i - cnt) * 271 + k * 5 + 4, g[k]])); });
  const n = pts.length, ax = pts.reduce((s, p) => s + p[0], 0) / n, ay = pts.reduce((s, p) => s + p[1], 0) / n, beta = pts.reduce((s, p) => s + (p[0] - ax) * (p[1] - ay), 0) / pts.reduce((s, p) => s + (p[0] - ax) ** 2, 0), alpha = ay - beta * ax;
  return { n, alpha, beta, sd: Math.sqrt(pts.reduce((s, p) => s + (p[1] - alpha - beta * p[0]) ** 2, 0) / n) };
}
const near = (a, b, e) => a !== null && b !== null && Math.abs(a - b) <= (e || 1e-6);
const sameArr = (a, b, e) => a.length === b.length && a.every((v, i) => (v === null) === (b[i] === null) && (v === null || near(v, b[i], e)));
const hm = (m) => String(9 + Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

// ───────── 開頁面 ─────────
const CLOSED = '2026-12-16T14:00:00+08:00', emb = (c, x) => '/?embed=chart&code=' + c + '&name=' + encodeURIComponent(NAMES[c] || '加權指數') + '&compact=1&kver=wen&tf=trend' + (x || '');
// 記下 #tvCanvas 的每一筆繪圖指令（window.__rec 是陣列時才記）
function recInit(fixText){
  const P = CanvasRenderingContext2D.prototype, r2 = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
  if (fixText) P.measureText = function (t){ const f = parseFloat((/([\d.]+)px/.exec(this.font) || [0, 11])[1]); let w = 0; for (const ch of String(t)) w += ch.charCodeAt(0) > 255 ? f : f * 0.56; return { width: w }; };   // 每台電腦字型不一樣：字寬改用固定的算法，指令才比得起來
  ['moveTo', 'lineTo', 'arc', 'rect', 'fillRect', 'strokeRect', 'clearRect', 'beginPath', 'closePath', 'stroke', 'fill', 'clip', 'fillText', 'strokeText', 'save', 'restore', 'setLineDash'].forEach((k) => {
    const f = P[k]; P[k] = function (){
      if (Array.isArray(window.__rec) && this.canvas && this.canvas.id === 'tvCanvas'){
        const a = [k].concat([].slice.call(arguments).map((x) => (Array.isArray(x) ? x.map(r2) : r2(x))));
        if (k === 'stroke') a.push(String(this.strokeStyle), r2(this.lineWidth), this.getLineDash().map(r2)); if (k === 'fill' || k === 'fillRect') a.push(String(this.fillStyle)); if (k === 'fillText') a.push(String(this.fillStyle), this.font, this.textAlign);
        window.__rec.push(a);
      }
      return f.apply(this, arguments);
    };
  });
  window.__draw = () => { window.__rec = []; tvDraw(); const r = window.__rec; window.__rec = null; return r; };
  window.__hash = () => { const c = document.getElementById('tvCanvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 2166136261; for (let i = 0; i < d.length; i += 4) h = Math.imul(h ^ (d[i] | d[i + 1] << 8 | d[i + 2] << 16), 16777619); return h >>> 0; };
}
async function openPage(browser, o){
  const ctx = await browser.newContext(Object.assign({ deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.device || {}, o.w ? { viewport: { width: o.w, height: o.h } } : {}));
  const page = await ctx.newPage(), errors = []; await tapFix(browser, page);
  page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 500)));
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await page.addInitScript(recInit, !!o.fixText);
  if (o.ls) await page.addInitScript((ls) => { if (!sessionStorage.getItem('__i')){ sessionStorage.setItem('__i', '1'); Object.keys(ls).forEach((k) => localStorage.setItem(k, ls[k])); } }, o.ls);
  if (o.css) await page.addInitScript((css) => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }); }, o.css);
  await page.clock.install({ time: new Date(o.time || CLOSED) });
  await page.goto(base + o.url, { waitUntil: 'domcontentloaded' });
  const spin = async (ms) => { for (let t = 0; t < ms; t += 250){ await page.clock.runFor(250); await page.waitForTimeout(8); } };
  const until = async (fn, arg, ms) => { for (let t = 0; t < (ms || 20000); t += 250){ if (await page.evaluate(fn, arg).catch(() => false)) return true; await spin(250); } return false; };
  const x = { ctx, page, errors, spin, until, ev: (f, a) => page.evaluate(f, a), shot: async (n) => { if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); } } };
  if (!o.raw) await until((c) => typeof tvOn === 'function' && tvOn() && !!tvDebug() && tvDebug().code === c && tvDebug().bars.length > 0 && !!tvDebug().ref.v, new URL(base + o.url).searchParams.get('code'));
  if (!o.raw) await spin(1200);
  return x;
}
// 頁面算出來的疊圖（時間對時間）
const dump = (x) => x.ev(() => { const v = tvOvDebug(); if (!v || !v.r) return null; const r = v.r; return { t: v.bars.map((b) => b.t), sl: v.bars.map((b) => (b.sl === undefined ? null : b.sl)), n: r.n, a0: v.a0, cnt: r.cnt, trend: r.trend, gate: r.gate, line: r.line, ldir: r.ldir, lamps: r.lamps, cdp: r.cdp, nd: r.nd, reg: r.reg, base: r.base, prov: v.prov, hd: v.hd, st: v.st, days: v.days.map((d) => ({ day: d.day, a: d.a, b: d.b, off: d.off, prev: d.prev })), note: document.getElementById('tvNote').textContent, stars: tvState.ovStars, g: tvState.g, ref: tvDebug().ref.v }; });
const setLs = async (x, o) => { await x.ev((s) => { localStorage.setItem('tvOv', s); tvState.zoom = null; tvRender(); }, JSON.stringify(o)); await x.spin(250); };
const OFF = { trend: 0, gate: 0, sig: 0, base: 0, reg: 0, hl: 0 };   // 全部關掉（stair、cdp、nd 本來就關）
// from 'm1'＝前幾天用真的 1 分K（使用者按過「1分」）；其他＝用 5 分K 攤開
const rowsOf = (code, days, from) => [].concat(...days.map((d) => filled(tag(d, d === TODAY ? todayBars(code) : from === 'm1' ? src(code)[d] : open5(to5(src(code)[d]))))));
const ALLOFF = Object.assign({ sub: 'off', sub2: 'off', stair: 0, cdp: 0, nd: 0, days: 1 }, OFF);
const K1 = { tvLowTab: 'k', chartTvMk: JSON.stringify({ tf: 'm1' }) };   // 使用者把小 K 線切到「1分」
const sameLamps = (d, t) => JSON.stringify(d.lamps.map((l) => [l.i, l.dir])) === JSON.stringify(t.lamps);
const sameAll = (d, t) => d.n === t.trend.length && sameArr(d.trend, t.trend) && sameArr(d.gate, t.gate) && sameArr(d.line, t.stair) && sameLamps(d, t);

(async () => {
  html = process.env.TVOV_HTML ? fs.readFileSync(process.env.TVOV_HTML, 'utf8') : await renderHome();
  const server = await startServer(), browser = await (process.env.ENGINE === 'webkit' ? webkit : chromium).launch(), t00 = Date.now();
  const sect = async (k, fn) => { if (!SECT.includes(k)) return; Object.keys(reqs).forEach((q) => delete reqs[q]); urls.length = 0; ST.cut = 999; release(); try { await fn(); } catch (e){ check(k + ' 這一段跑得完', false, String(e.stack || e).slice(0, 600)); } };

  // ═════════ V：數值、畫的位置 ═════════
  await sect('V', async () => {
    const x = await openPage(browser, { w: 1100, h: 760, url: emb('9901'), ls: Object.assign({ tvOv: JSON.stringify({ stair: 1, cdp: 1, nd: 1 }) }, K1) }), d = await dump(x), rows = rowsOf('9901', DAYS, 'm1'), R = truth(rows), a0 = rows.findIndex((b) => b.day === TODAY);
    const td = (arr) => arr.slice(a0), pd = dayBar(DAYS[3], src('9901')[DAYS[3]]);
    check('V0 假資料夠用：今天多空底色、多方空方直線、大小顆★、黃柱藍柱、沒成交的分鐘都有', R.lamps.some((l) => l[0] >= a0 && l[1] > 0) && R.lamps.some((l) => l[0] >= a0 && l[1] < 0) && td(R.gate).includes(1) && td(R.gate).includes(-1) && td(R.trend).includes(0) && td(rows).some((b) => !b.real), { lamps: R.lamps.filter((l) => l[0] >= a0).map((l) => [hm(rows[l[0]].m), l[1]]), gate: td(R.gate).filter(Boolean).length });
    check('V1 K 棒：前幾天＋今天接起來、沒成交的分鐘補平，每一根的時間都一樣（' + rows.length + ' 根）', !!d && d.n === rows.length && sameArr(d.t, rows.map((b) => b.t)), d && [d.n, rows.length, d.note]);
    check('V2 每一根亮幾盞天燈、地燈', sameArr(d.cnt, R.cnt), d.cnt.map((v, i) => [i, v, R.cnt[i]]).filter((q) => q[1] !== q[2]).slice(0, 8));
    check('V3 多空趨勢底色：每一分鐘一樣', sameArr(d.trend, R.trend), d.trend.map((v, i) => [i, v, R.trend[i]]).filter((q) => q[1] !== q[2]).slice(0, 8));
    check('V4 首4天燈：時間、方向一樣（' + R.lamps.length + ' 條）', JSON.stringify(d.lamps.map((l) => [l.i, l.dir])) === JSON.stringify(R.lamps), { got: d.lamps.map((l) => [l.i, l.dir]), want: R.lamps });
    const big = R.lamps.filter((l) => l[0] >= a0).map((l) => (l[1] > 0 ? rows[l[0]].c > pd.high : rows[l[0]].c < pd.low));
    check('V4 ★大小：站上昨高／跌破昨低＝大顆，大小都有', JSON.stringify(d.lamps.filter((l) => l.i >= a0).map((l) => l.big)) === JSON.stringify(big) && big.includes(true) && big.includes(false), { got: d.lamps.filter((l) => l.i >= a0), big });
    check('V5 天燈樓梯線：價位、顏色一樣', sameArr(d.line, R.stair) && sameArr(d.ldir, R.sdir), d.line.map((v, i) => [i, v, R.stair[i], d.ldir[i], R.sdir[i]]).filter((q) => q[1] !== q[2] || q[3] !== q[4]).slice(0, 6));
    check('V6 大龍門：黃柱、藍柱每一分鐘一樣（要 240 根以上）', sameArr(d.gate, R.gate), d.gate.map((v, i) => [i, v, R.gate[i]]).filter((q) => q[1] !== q[2]).slice(0, 8));
    const c = cdpRef(pd), bl = daily('9901');
    check('V7 CDP 五線＝昨天的高、低、收算的', Object.keys(c).every((k) => near(d.cdp[k], c[k])), { got: d.cdp, want: c });
    check('V7 成交價底色的基準＝CDP 中間價', near(d.base[0], c.cdp), d.base);
    const nd = (k) => ({ hi: Math.max(...bl.slice(-k).map((b) => b.high)), lo: Math.min(...bl.slice(-k).map((b) => b.low)) });
    for (const k of [2, 3, 5]){ await setLs(x, { nd: 1, ndN: k }); const q = await dump(x), w = nd(k); check('V8 N日高低：' + k + ' 日', q.nd.n === k && near(q.nd.hi, w.hi) && near(q.nd.lo, w.lo), { got: q.nd, w }); }
    for (const k of [1, 2, 3]){ await setLs(x, { regN: k }); const q = (await dump(x)).reg, w = regRef('9901', k); check('V9 迴歸通道：前 ' + k + ' 日（不含今天）每 5 分鐘收盤，中線、斜率、標準差', !!q && q.n === w.n && q.k === 2 && near(q.alpha, w.alpha, 1e-6) && near(q.beta, w.beta, 1e-9) && near(q.sd, w.sd, 1e-6), { q, w }); }
    // 畫出來的東西：位置照自己算的值、時間換算（不看頁面裡的中間結果）
    await setLs(x, { stair: 1, cdp: 1, nd: 1 });
    const ops = await x.ev(() => window.__draw()), g = d.g, pal = await x.ev(() => tvPal()), ref = d.ref, X = (sl) => g.L + g.W * sl / 270, Y = (p) => g.T + g.H * (ref * 1.1 - p) / (ref * 0.2);
    const segs = (col, lw) => { const o = []; let pt = null; ops.forEach((q) => { if (q[0] === 'beginPath') pt = []; else if (q[0] === 'moveTo' || q[0] === 'lineTo') pt && pt.push([q[1], q[2]]); else if (q[0] === 'stroke' && pt && q[1] === col && (!lw || Math.abs(q[2] - lw) < 0.02)) o.push({ p: pt, dash: q[3] }); }); return o; };
    const w9 = regRef('9901', 2), rs = segs(pal.reg, 1.4).filter((s) => s.p.length === 2), wantReg = [0, 2, -2].map((k) => [Y(w9.alpha + k * w9.sd), Y(w9.alpha + w9.beta * 270 + k * w9.sd)]);
    check('V10 迴歸通道畫三條虛線，從 09:00 畫到 13:30、高度對', rs.length === 3 && rs.every((s, i) => near(s.p[0][0], X(0), 0.6) && near(s.p[1][0], X(270), 0.6) && near(s.p[0][1], wantReg[i][0], 0.6) && near(s.p[1][1], wantReg[i][1], 0.6) && s.dash.length === 2), { rs, wantReg });
    const inY = (v) => Y(v) >= g.T && Y(v) <= g.T + g.H, cl = segs(pal.cdp).map((s) => s.p[0][1]), cw = Object.values(c).filter(inY).map(Y);
    check('V11 CDP 線：在圖裡面的每一條都有、高度對', cl.length === cw.length && cw.length >= 3 && cw.every((y) => cl.some((v) => near(v, y, 1.1))), { cl, cw });
    const w2 = nd(2), nl = segs(pal.nd).map((s) => s.p[0][1]), nw = [w2.hi, w2.lo].filter(inY).map(Y);
    check('V11 N日高低：線的高度對', nl.length === nw.length && nw.every((y) => nl.some((v) => near(v, y, 1.1))), { nl, nw });
    const wantLine = R.lamps.filter((l) => l[0] >= a0).map((l) => [Math.round(X(rows[l[0]].m)), l[1]]), gotLine = ops.map((q, i) => (q[0] === 'stroke' && near(q[2], 1.5, 0.01) && ops[i - 1][0] === 'lineTo' && ops[i - 2][0] === 'moveTo' && ops[i - 1][1] === ops[i - 2][1] && ops[i - 1][2] - ops[i - 2][2] > g.H ? [Math.round(ops[i - 1][1] - 0.5), 1] : null)).filter(Boolean);
    check('V12 首4天燈直線：畫在對的那一分鐘、從上到下', gotLine.length === wantLine.length && gotLine.every((q, i) => near(q[0], wantLine[i][0], 1.1)), { gotLine, wantLine });
    const px = src('9901')[TODAY], starOk = d.stars.length && d.stars.every((s) => { const b = rows[s.i], y = s.dir > 0 ? Y(b.h) : Y(b.l), y5 = px.filter((q) => Math.abs(X((q.ts - T(TODAY, 0)) / 60000) - s.x) <= s.R + 2).map((q) => Y(q.close)); return near(s.x, X(b.m), s.R + 1.5) && (s.dir > 0 ? s.y + s.R <= Math.min(y, ...y5) : s.y - s.R >= Math.max(y, ...y5)); });
    check('V12 ★：每條直線一顆，多方在價格上面、空方在下面，不壓到成交價線', d.stars.length === wantLine.length && starOk, d.stars);
    // 顏色（取那一段中間、圖最上面的格子，避開線和字）：底色＝半透明疊在黑底上
    await setLs(x, Object.assign({}, OFF, { trend: 1 }));
    const col = async (m) => x.ev(([m, L, W, T, H]) => { const c = document.getElementById('tvCanvas').getContext('2d'), n = {}; for (let k = -1; k <= 1; k++) for (let y = 3; y < 12; y++){ const p = c.getImageData(Math.round(L + W * (m + k * 0.4) / 270), Math.round(T + H * 0.03 + y), 1, 1).data, s = [p[0], p[1], p[2]].join(); n[s] = (n[s] || 0) + 1; } return Object.keys(n).sort((a, b) => n[b] - n[a])[0].split(',').map(Number); }, [m, g.L, g.W, g.T, g.H]);
    const mix = (hex, a, bg) => [1, 3, 5].map((i, k) => Math.round(parseInt(hex.slice(i, i + 2), 16) * a + bg[k] * (1 - a))), like = (p, q) => p.every((v, i) => Math.abs(v - q[i]) <= 4);
    const mid = (arr, v) => { let best = null; for (let i = a0; i < rows.length; i++){ if (arr[i] !== v) continue; let j = i; while (j + 1 < rows.length && arr[j + 1] === v) j++; if (!best || j - i > best[1] - best[0]) best = [i, j]; i = j; } return best && [Math.round((rows[best[0]].m + rows[best[1]].m) / 2), rows[best[0]].m, rows[best[1]].m]; };
    const up = mid(R.trend, 1), dn = mid(R.trend, -1), no = mid(R.trend, 0), bg = [0, 0, 0];
    const cu = await col(up[0]), cd = await col(dn[0]), cn = await col(no[0]);
    check('V13 多空趨勢：多方塗紅、空方塗綠、沒有方向不塗', like(cu, mix(pal.bull, pal.aT, bg)) && like(cd, mix(pal.bear, pal.aT, bg)) && like(cn, bg), { up, dn, no, cu, cd, cn });
    const eg = await col(up[2] - 0.2), eo = await col(up[1] - 1.6);
    check('V13 底色的邊：最後一分鐘還有塗、第一分鐘之前沒塗', like(eg, mix(pal.bull, pal.aT, bg)) && !like(eo, mix(pal.bull, pal.aT, bg)), { eg, eo });
    await setLs(x, Object.assign({}, OFF, { gate: 1 }));
    const gu = mid(R.gate, 1), gb = mid(R.gate, -1), c1 = await col(gu[0]), c2 = await col(gb[0]);
    check('V14 大龍門：黃柱、藍柱畫在對的地方', like(c1, mix(pal.gu, pal.aG, bg)) && like(c2, mix(pal.gb, pal.aG, bg)) && like(await col(gu[1] - 2), bg), { gu, gb, c1, c2 });
    await setLs(x, Object.assign({}, OFF, { base: 1 }));
    const bs = await x.ev(([L, W, T, H, ref, bv]) => { const c = document.getElementById('tvCanvas').getContext('2d'), m = tvDebug(), Y = (p) => T + H * (ref * 1.1 - p) / (ref * 0.2), o = [];
      m.pts.forEach((p) => { const d = Math.abs(Y(p[1]) - Y(bv)); if (d < 24) return; const y = Math.round((Y(p[1]) + Y(bv)) / 2), q = c.getImageData(Math.round(L + W * p[0] / 270), y, 1, 1).data; o.push([p[0], p[1] > bv ? 1 : -1, q[0], q[1], q[2]]); }); return o; }, [g.L, g.W, g.T, g.H, ref, c.cdp]);
    const hit = (s) => bs.filter((q) => q[1] === s), good = (s, hex) => hit(s).filter((q) => like(q.slice(2), mix(hex, pal.aB, bg))).length;
    check('V15 成交價底色：基準上面塗紅、下面塗綠（取樣八成以上，其他是格線、均價線）', hit(1).length > 10 && hit(-1).length > 10 && good(1, pal.bull) >= hit(1).length * 0.8 && good(-1, pal.bear) >= hit(-1).length * 0.8, { up: [good(1, pal.bull), hit(1).length], dn: [good(-1, pal.bear), hit(-1).length] });
    await setLs(x, Object.assign({}, OFF, { hl: 1 }));
    const tx = await x.ev(() => window.__draw().filter((q) => q[0] === 'fillText').map((q) => q[1])), H = Math.max(...px.map((b) => b.high)), Lw = Math.min(...px.map((b) => b.low)), fmt = (v) => v.toFixed(1), k0 = tx.indexOf('最高 '), k1 = tx.indexOf('最低 ');
    check('V16 最高、最低標字寫的是今天的最高、最低價', k0 >= 0 && tx[k0 + 1] === fmt(H) && k1 >= 0 && tx[k1 + 1] === fmt(Lw), { a: tx.slice(-6), H, Lw });
    // 滑鼠提示：指到首4天燈那一分鐘
    await setLs(x, {}); const l0 = d.lamps.find((l) => l.i >= a0 && l.big), box = await x.ev(() => { const r = document.getElementById('tvCanvas').getBoundingClientRect(); return [r.left, r.top]; });
    await x.page.mouse.move(box[0] + X(rows[l0.i].m), box[1] + g.T + g.H * 0.8); await x.spin(300);
    const tip = await x.page.textContent('#tvTip'); check('V17 滑鼠指到★那一分鐘：寫多方／空方首4天燈、大顆的原因', new RegExp('★ ' + (l0.dir > 0 ? '多方' : '空方') + '首4天燈（大顆：' + (l0.dir > 0 ? '站上昨高' : '跌破昨低')).test(tip), tip);
    // 一檔的走法剛好碰不到邊邊的情況（例如 55 改成 56 也算出一樣）：再用 24 組亂數 K 棒直接比兩套算法
    const mk = (seed) => { const r = lcg(seed), o = []; let p = 100, dr = 0; for (let i = 0; i < 620; i++){ if (i % 37 === 0) dr = (r() - 0.5) * (seed % 3 ? 0.5 : 1.6); const q = Math.max(20, Math.round((p + dr + (r() - 0.5) * 1.8) * 2) / 2); o.push({ t: i * 60000, o: p, h: Math.max(p, q) + (r() < 0.3 ? 0.5 : 0), l: Math.min(p, q) - (r() < 0.3 ? 0.5 : 0), c: q, v: 1, sl: i }); p = q; } return o; };
    const sets = Array.from({ length: 24 }, (_, i) => mk(1001 + i * 7)), got = await x.ev((q) => q.map((b) => { const r = tvOvCalc(b, {}); return { cnt: r.cnt, trend: r.trend, lamps: r.lamps.map((l) => [l.i, l.dir]), stair: r.line, sdir: r.ldir, gate: r.gate }; }), sets);
    const wants = sets.map((b) => truth(b)), badR = got.map((r, i) => ['cnt', 'trend', 'stair', 'sdir', 'gate'].filter((k) => !sameArr(r[k], wants[i][k])).concat(JSON.stringify(r.lamps) === JSON.stringify(wants[i].lamps) ? [] : ['lamps'])).map((q, i) => [i, q.join()]).filter((q) => q[1]);
    check('V18 24 組亂數 K 棒：燈數、底色、首4天燈、樓梯、大龍門都跟第二套算法一樣（首4天燈 ' + wants.reduce((n, w) => n + w.lamps.length, 0) + ' 條、黃藍柱 ' + wants.reduce((n, w) => n + w.gate.filter(Boolean).length, 0) + ' 根）', !badR.length, badR.slice(0, 6));
    await x.shot('v_values'); check('V 沒有 pageerror、圖下面沒有多餘的話', !x.errors.length && d.note === '', [x.errors, d.note]); await x.ctx.close();
  });

  // ═════════ Q：前幾天的 K 棒從哪裡來（疊圖不可以自己去要 1 分K：那支會讓後端去訂閱、回補，吃永豐額度） ═════════
  await sect('Q', async () => {
    const list = () => urls.filter((q) => /bars|force/.test(q)), HARD = /bars1mrange|force-backfill|force1range|fresh=1/;
    let x = await openPage(browser, { w: 1100, h: 760, url: emb('9901'), ls: { tvOv: JSON.stringify({ stair: 1 }) } }), d = await dump(x), t = truth(rowsOf('9901', DAYS));
    check('Q1 一打開（底下的 K 線是 5 分）：沒有要 1 分K、沒有帶 fresh 重問，5 分K 只有底下那一次', !hits(HARD) && hits(/bars5range/) === 1 && hits(/bars5ext/) <= 1, list());
    check('Q2 前幾天用 5 分K 攤成 1 分K：底色、★、大龍門、樓梯跟第二套算法一樣（' + d.n + ' 根）', sameAll(d, t) && t.lamps.length > 5 && t.gate.some(Boolean), { n: [d.n, t.trend.length], a0: d.a0, lamps: [d.lamps.map((l) => [l.i, l.dir]), t.lamps], note: d.note });
    check('Q2 圖下面寫一句「前一天用 5 分K 接」', /前一天用 5 分K 接/.test(d.note) && !/抓不到|還沒|不夠/.test(d.note), d.note); await x.shot('q_m5');
    await x.spin(120000); check('Q3 放著兩分鐘：沒有再去問歷史', !hits(HARD) && hits(/bars5range/) === 1 && hits(/bars5ext/) <= 1, list());
    // 使用者自己按小 K 線的「1分」：照舊去要 1 分K（一次），疊圖就改用真的 1 分K
    await x.page.click('#tvLowTabs [data-tv-low="k"]'); await x.spin(1500); check('Q4 右下切到小 K 線（5分）：借底下那份，不再抓', hits(/bars5range/) === 1 && !hits(HARD), list());
    await x.page.click('#tvLow [data-tv-mktf="m1"]'); await x.spin(2500); d = await dump(x); t = truth(rowsOf('9901', DAYS, 'm1'));
    check('Q5 使用者按「1分」：1 分K 抓一次，疊圖改用真的 1 分K、那句說明拿掉', hits(/bars1mrange/) === 1 && sameAll(d, t) && d.note === '', { n: hits(/bars1mrange/), note: d.note, a0: d.a0 });
    check('Q 沒有 pageerror', !x.errors.length, x.errors); await x.ctx.close();
    // 底下是日線、右下是明細：5 分K、1 分K 都沒有 → 只拿 Yahoo 那份 5 分K（不會讓後端去訂閱、回補），一檔一次
    const under = async (tf, ls, hold) => { urls.length = 0; ST.hold = hold || null; const y = await openPage(browser, { w: 1100, h: 760, url: emb('9901').replace('tf=trend', 'tf=' + tf), ls, raw: true }); await y.until(() => typeof chartGoTf === 'function' && currentChart.code === '9901'); if (!hold){ await y.until(() => !currentChart.loadingToken && currentChart.isRealBars); urls.length = 0; } await y.ev(() => chartGoTf('trend')); await y.until(() => tvOn() && !!tvDebug() && tvDebug().bars.length > 0 && !!tvDebug().ref.v); await y.spin(1500); return y; };
    x = await under('daily'); d = await dump(x); t = truth(rowsOf('9901', DAYS));
    check('Q6 底下是日線、右下是明細：疊圖照樣有，只多一次 Yahoo 5 分K（和下面副圖的一次主力紀錄），沒有問後端的 5 分K、1 分K', sameAll(d, t) && !!d.reg && hits(/bars5ext/) === 1 && hits(/force5range/) <= 1 && !hits(/bars5range|bars1mrange|force-backfill|force1range|fresh=1|\/api\/bars\//), { list: list(), note: d.note, a0: d.a0, reg: d.reg });
    await x.page.click('#tvLowTabs [data-tv-low="k"]'); await x.spin(800); await x.page.click('#tvLow [data-tv-mktf="m5"]'); await x.spin(2500); check('Q7 再切到小 K 線（5分）：後端 5 分K 一次，Yahoo 那份不再抓第二次', hits(/bars5range/) === 1 && hits(/bars5ext/) === 1 && !hits(HARD), list());
    await x.ev(() => openStockChart('9902', '測試乙', 'trend')); await x.until(() => tvDebug() && tvDebug().code === '9902' && tvDebug().bars.length > 0 && tvOvDebug().a0 > 0); await x.spin(1500); d = await dump(x);
    check('Q8 換股票：新的那檔一樣只拿一次', sameAll(d, truth(rowsOf('9902', DAYS))) && hits(/bars5ext\/9902/) === 1 && !hits(HARD), list()); await x.ctx.close();
    // 底下的 1 分K 正在載入：等它載完直接借，不要自己再抓一份
    x = await under('m1', K1, /bars1mrange/); await x.spin(3000); d = await dump(x); const w = [hits(/bars1mrange/), hits(/bars5/), d.note];
    release(); await x.until(() => tvOvDebug().a0 > 0, null, 15000); await x.spin(1500); d = await dump(x);
    check('Q9 底下正在載入同一份 1 分K：等它，不抓第二次；載完就用它', w[0] === 1 && w[1] === 0 && /載入中/.test(w[2]) && hits(/bars1mrange/) === 1 && !hits(/bars5|fresh=1/) && sameAll(d, truth(rowsOf('9901', DAYS, 'm1'))), { w, list: list(), a0: d.a0 }); await x.ctx.close();
  });

  // ═════════ R：今天除權息（前幾天的價位要先照今天的參考價換算，不然 09:00 是一個假的跳空） ═════════
  await sect('R', async () => {
    for (const [nm, from, ls] of [['5 分K 攤開', '', {}], ['1 分K', 'm1', K1]]){
      const x = await openPage(browser, { w: 1100, h: 760, url: emb('9908'), ls: Object.assign({ tvOv: JSON.stringify({ stair: 1, cdp: 1, nd: 1 }) }, ls) }), d = await dump(x), t = truth(rowsOf('9901', DAYS, from)), c = cdpRef(dayBar(DAYS[3], src('9901')[DAYS[3]])), w = regRef('9901', 2);
      const early = d.lamps.filter((l) => l.i >= d.a0 && l.i < d.a0 + 6);
      check('R1 除權息（' + nm + '）：沒有開盤那顆假的★，底色、★、大龍門、樓梯跟沒有除權息時一樣', sameAll(d, t) && !early.length, { early, first: d.trend.slice(d.a0, d.a0 + 5), n: [d.n, t.trend.length], a0: d.a0 });
      check('R2 除權息（' + nm + '）：CDP、底色基準、N日高低、迴歸通道都在換算後的價位', near(d.cdp.cdp, c.cdp, 1e-3) && near(d.cdp.ah, c.ah, 1e-3) && near(d.base[0], c.cdp, 1e-3) && near(d.nd.hi, Math.max(...pastDays.slice(-2).map((q) => dayBar(q, src('9901')[q]).high)), 1e-3) && !!d.reg && near(d.reg.alpha, w.alpha, 1e-3) && near(d.reg.sd, w.sd, 1e-3), { cdp: d.cdp, c, nd: d.nd, reg: d.reg, w });
      check('R3 除權息（' + nm + '）：大小顆也照換算後的昨高、昨低', JSON.stringify(d.lamps.filter((l) => l.i >= d.a0).map((l) => l.big)) === JSON.stringify(t.lamps.filter((l) => l[0] >= d.a0).map((l) => { const p = dayBar(DAYS[3], src('9901')[DAYS[3]]), r = rowsOf('9901', DAYS, from)[l[0]]; return l[1] > 0 ? r.c > p.high : r.c < p.low; })), d.lamps.filter((l) => l.i >= d.a0));
      check('R4 除權息（' + nm + '）：圖下面寫今天除權息、怎麼算的', /今天除權息/.test(d.note) && /參考價/.test(d.note), d.note);
      if (from){   // 3日：前兩天的線照原本的成交價畫，底色、★、樓梯跟著那條線（不能飄在換算後的位置）
        await setLs(x, { stair: 1, days: 3 }); const q = await dump(x), o = await x.ev(() => { const P = tvPal(), G = tvState.g, z = window.__draw(), R = [], F = []; let pt = null; z.forEach((a) => { if (a[0] === 'beginPath') pt = []; else if ((a[0] === 'moveTo' || a[0] === 'lineTo') && pt) pt.push([a[1], a[2]]); else if (a[0] === 'stroke' && [P.px, P.pu, P.pd].includes(a[1])) R.push(pt); else if (a[0] === 'fill' && /^rgba/.test(a[1])) F.push(pt); }); return { R, F, h: tvState.ov.hist.filter((b) => b.d === '2026-12-15').map((b) => b.c), st: tvState.ovStars.map((s) => [s.i, s.y, s.R, s.dir]), g: G, sc: [tvDebug().ref.v] }; });
        const raw = src('9908')[DAYS[3]].map((b) => b.close), line = [].concat(...o.R).map((p) => p.join()), fill = o.F[0].slice(1, -1).map((p) => p.join());
        check('R5 3日（除權息）：前兩天的線是原本的成交價，成交價底色的邊緣就是那條線', o.h.length === raw.length && o.h.every((v, i) => near(v, raw[i], 1e-6)) && fill.length > 200 && fill.every((p) => line.includes(p)), { h: o.h.slice(0, 3), raw: raw.slice(0, 3), fill: fill.slice(0, 2), line: line.slice(0, 2) });
        const all = o.R.reduce((z, p) => z.concat(p), []), X = (s) => o.g.L + o.g.W * (s - o.g.za) / (o.g.zb - o.g.za), off = o.st.filter((s) => { const w = all.filter((v) => Math.abs(v[0] - X(q.sl[s[0]])) <= s[2] + 1).map((v) => v[1]), e = s[3] > 0 ? Math.min(...w) - s[1] : s[1] - Math.max(...w); return !w.length || !(e >= s[2] && e <= 60); });   // ★ 那個寬度裡，線的最高（最低）點外面一點點
        check('R5 3日（除權息）：三天的★都貼在那條線旁邊', o.st.length >= 6 && !off.length, { off, n: o.st.length }); await x.shot('r_3day');
      }
      check('R 沒有 pageerror（' + nm + '）', !x.errors.length, x.errors); await x.ctx.close();
    }
  });

  // ═════════ O：開著過夜，借來的 K 棒「昨天」只載到一半 ═════════
  await sect('O', async () => {
    const T5 = truth(rowsOf('9901', DAYS)), half = (m) => T(DAYS[3], m), w = regRef('9901', 2);
    const good = (d, t) => sameAll(d, t || T5) && !!d.reg && near(d.reg.alpha, w.alpha, 1e-6) && near(d.reg.sd, w.sd, 1e-6);
    let x = await openPage(browser, { w: 1100, h: 760, url: emb('9901'), ls: { tvOv: JSON.stringify({ stair: 1 }) } });
    await x.ev((t) => { currentChart.rawBars = currentChart.rawBars.filter((b) => b.ts <= t); tvState.mk = null; tvState.ovX = null; tvRender(); }, half(240)); await x.spin(2000); let d = await dump(x);
    check('O1 底下的 5 分K 昨天只到 13:00：不借，另外拿完整的', good(d), { reg: d.reg, w, a0: d.a0, note: d.note });
    await x.ev((t) => { currentChart.rawBars = currentChart.rawBars.filter((b) => b.ts <= t); tvState.mk = { code: '9901', m5: { bars: currentChart.rawBars.slice(), busy: false, at: Date.now(), err: '', n: 0, pend: false, stop: false, none: false, day: '2026-12-15' } }; currentChart.rawBars = []; tvState.ovX = null; tvRender(); }, half(265)); await x.spin(2000); d = await dump(x);
    check('O2 小 K 線昨天抓的那份 5 分K（今天還沒重抓）：不借', good(d), { reg: d.reg, w, a0: d.a0 });
    check('O3 過夜的兩次都沒有去要 1 分K', !hits(/bars1mrange|fresh=1/), urls.filter((q) => /bars/.test(q))); await x.ctx.close();
    x = await openPage(browser, { w: 1100, h: 760, url: emb('9901').replace('tf=trend', 'tf=m1'), raw: true, ls: { tvOv: JSON.stringify({ stair: 1 }) } }); await x.until(() => typeof chartGoTf === 'function' && currentChart.code === '9901' && currentChart.tf === 'm1' && !currentChart.loadingToken && currentChart.isRealBars);
    await x.ev((t) => { currentChart.rawBars = currentChart.rawBars.filter((b) => b.ts <= t); chartGoTf('trend'); }, half(91)); await x.until(() => tvOn() && !!tvDebug() && tvDebug().bars.length > 0 && !!tvDebug().ref.v); await x.spin(2500); d = await dump(x);
    check('O4 底下的 1 分K 昨天只到 10:31：不借，改用 5 分K 接', good(d) && /前一天用 5 分K 接/.test(d.note), { a0: d.a0, n: [d.n, T5.trend.length], note: d.note });
    await x.ev(() => { localStorage.setItem('tvLowTab', 'k'); localStorage.setItem('chartTvMk', JSON.stringify({ tf: 'm1' })); tvRender(); }); await x.spin(2500);
    const m = await x.ev(() => tvState.mkSer.bars.map((b) => b.t)); check('O5 小 K 線「1分」也不借那份：重新拿，昨天整天都在', m.filter((v) => v >= T(DAYS[3], 0) && v <= T(DAYS[3], 270)).length === src('9901')[DAYS[3]].length, m.length);
    check('O 沒有 pageerror', !x.errors.length, x.errors); await x.ctx.close();
  });

  // ═════════ G：期貨夜盤過半夜、一盤 24 小時的美股 ═════════
  await sect('G', async () => {
    const reg2 = (bars, span) => {   // 前兩盤每 5 分鐘一個收盤；span＝一盤幾格
      const pts = []; bars.forEach((a, i) => { const g = {}; a.b.forEach((b) => { g[Math.floor(Math.min((b.ts - a.t) / 60000, span - 2) / 5)] = b.close; }); Object.keys(g).forEach((k) => pts.push([(i - 2) * span + k * 5 + 4, g[k]])); });
      const n = pts.length, ax = pts.reduce((s, p) => s + p[0], 0) / n, ay = pts.reduce((s, p) => s + p[1], 0) / n, beta = pts.reduce((s, p) => s + (p[0] - ax) * (p[1] - ay), 0) / pts.reduce((s, p) => s + (p[0] - ax) ** 2, 0); return { n, beta, alpha: ay - beta * ax };
    };
    const open = async (code, tf, time, ls) => { const y = await openPage(browser, { w: 1100, h: 760, time, ls, raw: true, url: emb(code).replace('tf=trend', 'tf=' + tf) }); await y.until((c) => typeof chartGoTf === 'function' && currentChart.code === c && !currentChart.loadingToken && currentChart.isRealBars, code); await y.ev(() => chartGoTf('trend')); await y.until(() => tvOn() && !!tvDebug() && tvDebug().bars.length > 0 && !!tvOvDebug() && !!tvOvDebug().r); await y.spin(1500); return y; };
    const at = (d, h) => Date.parse(d + 'T' + h + ':00+08:00'), cut = (k, a, b) => ({ t: a, b: LONG[k].m.filter((q) => q.ts >= a && q.ts <= b) });
    let x = await open('IDX_SOXX', 'daily', '2026-12-16T14:00:30+08:00'), d = await dump(x), w = reg2([DAYS[2], DAYS[3]].map((q) => cut('soxx', at(q, '09:00'), at(q, '09:00') + 1439 * 60000)), 1441);
    check('G1 美股（一盤 1440 根）、底下是日線：迴歸通道用前兩盤算得出來，不會誤寫「不夠」', !!d.reg && d.reg.n === w.n && near(d.reg.alpha, w.alpha, 1e-6) && near(d.reg.beta, w.beta, 1e-9) && !/不夠/.test(d.note), { reg: d.reg, w, note: d.note }); await x.ctx.close();
    x = await open('IDX_TXF', 'daily', '2026-12-17T01:00:30+08:00', { tvOv: JSON.stringify({ days: 3 }) }); d = await dump(x); w = reg2([DAYS[2], DAYS[3]].map((q) => cut('txf', at(q, '15:00'), at(q, '15:00') + 840 * 60000)), 841);
    check('G2 台指期夜盤、底下是日線：迴歸通道用前兩個夜盤算得出來', !!d.reg && d.reg.n === w.n && near(d.reg.alpha, w.alpha, 1e-6) && !/不夠/.test(d.note), { reg: d.reg, w, note: d.note });
    const tx = await x.ev(() => window.__draw().filter((q) => q[0] === 'fillText').map((q) => q[1]).filter((s) => /^\d\d\/\d\d$/.test(s)));
    check('G3 台指期夜盤過了半夜，3日走勢的日期還是開盤那天（12/14、12/15、12/16，沒有 12/17）', d.days.map((q) => q.day).join() === DAYS.slice(2).join() && ['12/14', '12/15', '12/16'].every((q) => tx.includes(q)) && !tx.includes('12/17'), { days: d.days.map((q) => q.day), tx });
    check('G4 走勢圖自己的日期不變（標題照舊用最後一根的日期）', (await x.ev(() => tvDebug().date)) === '2026-12-17'); check('G 沒有 pageerror', !x.errors.length, x.errors); await x.shot('g_txf'); await x.ctx.close();
  });

  // ═════════ S：開關、下拉、顏色、記住 ═════════
  await sect('S', async () => {
    const x = await openPage(browser, { w: 1100, h: 760, url: emb('9901') }), p = x.page, ls = () => x.ev(() => localStorage.getItem('tvOv')), hash = () => x.ev(() => { tvDraw(); return window.__hash(); });
    const pressed = () => x.ev(() => Object.fromEntries([...document.querySelectorAll('#tvOvBar [data-ov]')].map((b) => [b.dataset.ov, b.getAttribute('aria-pressed')])));
    check('S1 預設：多空趨勢、大龍門、當沖訊號、成交價底色、迴歸通道、最高最低開，樓梯、CDP、N日高低關；不先寫設定', JSON.stringify(await pressed()) === JSON.stringify({ trend: 'true', gate: 'true', sig: 'true', base: 'true', reg: 'true', hl: 'true', stair: 'false', cdp: 'false', nd: 'false' }) && (await ls()) === null, [await pressed(), await ls()]);
    const h0 = await hash(), bad = [];
    for (const k of ['trend', 'gate', 'sig', 'base', 'reg', 'hl', 'stair', 'cdp', 'nd']){
      const def = ['stair', 'cdp', 'nd'].includes(k) ? 0 : 1;
      await p.click('#tvOvBar [data-ov="' + k + '"]'); await x.spin(250); const h1 = await hash(), s1 = await ls(), a1 = (await pressed())[k];
      await p.click('#tvOvBar [data-ov="' + k + '"]'); await x.spin(250); const h2 = await hash(), s2 = await ls();
      if (h1 === h0 || s1 !== JSON.stringify({ [k]: def ? 0 : 1 }) || a1 !== String(!def) || h2 !== h0 || s2 !== '{}') bad.push([k, h1 !== h0, s1, a1, h2 === h0, s2]);
    }
    check('S2 九個開關：按一下畫面有變、有記住；再按一下跟原本一模一樣', !bad.length, bad);
    const kind = async (v) => { await p.selectOption('#tvOvBar [data-ov-sel="sigF"]', v); await x.spin(250); return x.ev(() => [tvOvLamps(tvOvDebug()).map((l) => [l.dir, l.big]), tvState.ovStars.length]); };
    const all = await kind('all'), u = await kind('up'), dn = await kind('dn'), bg = await kind('big');
    check('S3 當沖訊號下拉：全部＝多方＋空方；只看順勢＝大顆那幾顆；畫出來的★數量一樣', all[0].length === u[0].length + dn[0].length && u[0].every((l) => l[0] > 0) && dn[0].every((l) => l[0] < 0) && bg[0].length === all[0].filter((l) => l[1]).length && bg[0].length < all[0].length && [all, u, dn, bg].every((q) => q[0].length === q[1]), { all, u, dn, bg });
    await kind('all'); await p.click('#tvOvMore'); await x.spin(250);
    const txt = await p.textContent('#tvOvPop');
    check('S4 「圖層 ▾」：九個圖層＋下面的副圖都有說明、寫了不是買賣建議', await x.ev(() => document.querySelectorAll('#tvOvPop .r2').length === 10 && [...document.querySelectorAll('#tvOvPop .r2 p')].every((e) => e.textContent.length > 12)) && /不是買賣建議/.test(txt) && /自己定的/.test(txt), txt.slice(0, 200));
    const h1 = await hash(); await p.selectOption('#tvOvPop [data-ov-sel="regX"]', 'now'); await x.spin(250);
    check('S4 迴歸通道「畫到現在」有記住（收盤後跟延伸整天一樣長）', /"regX":"now"/.test(await ls()) && (await hash()) === h1, await ls());
    await p.click('#tvOvPop [data-ov="cdp"]'); await x.spin(250); check('S4 小視窗裡按開關，上面那排跟著亮', (await pressed()).cdp === 'true');
    await p.keyboard.press('Escape'); await x.spin(250); check('S5 按 Esc 只關小視窗，走勢圖還開著', !(await p.isVisible('#tvOvPop')) && await x.ev(() => tvOn()));
    await p.click('#tvOvBar [data-ov-pop="col"]'); await x.spin(200); await p.click('#tvOvPop [data-ov-th="wh"]'); await x.spin(250);
    const cor = await x.ev(() => { const c = document.getElementById('tvCanvas'), q = c.getContext('2d').getImageData(1, c.height - 2, 1, 1).data; return [q[0], q[1], q[2]].join(); });
    check('S6 換白底：畫布變白、記住', cor === '255,255,255' && /"th":"wh"/.test(await ls()), [cor, await ls()]);
    await x.ev(() => { const i = document.querySelector('#tvOvPop [data-ov-col="px"]'); i.value = '#123456'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await x.spin(250);
    check('S6 換成交價的顏色：馬上用新的顏色畫、只記在白底那一組', (await x.ev(() => window.__draw().some((q) => q[0] === 'stroke' && q[1] === '#123456'))) && /"wh":\{"px":"#123456"\}/.test(await ls()) && !/"dk"/.test(await ls()), await ls());
    await x.shot('s_white_color'); await p.mouse.click(200, 500); await x.spin(200); check('S7 點小視窗外面就關', !(await p.isVisible('#tvOvPop')));
    await p.selectOption('#tvOvBar [data-ov-sel="regN"]', '3'); await p.click('#tvOvBar [data-ov="trend"]'); await x.spin(250);
    const s0 = await ls(), h3 = await hash(); await p.reload(); await x.until(() => typeof tvOn === 'function' && tvOn() && !!tvDebug() && tvDebug().bars.length > 0 && !!tvDebug().ref.v); await x.spin(1500);
    check('S8 重新整理：開關、下拉、白底、顏色都還在，畫出來一模一樣', (await ls()) === s0 && (await pressed()).trend === 'false' && (await pressed()).cdp === 'true' && (await x.ev(() => document.querySelector('#tvOvBar [data-ov-sel="regN"]').value)) === '3' && (await hash()) === h3, [s0, await pressed()]);
    await p.click('#tvOvMore'); await x.spin(200); await p.click('#tvOvPop [data-ov-rst="all"]'); await x.spin(250); check('S9 還原預設：圖層回預設、底色照留', JSON.stringify(await x.ev(() => { const c = tvOvCfg(); return [c.trend, c.cdp, c.regN, c.regX, c.th]; })) === '[1,0,2,"day","wh"]', await ls());
    await p.keyboard.press('Escape');
    await x.ev(() => { localStorage.setItem('tvOv', '{壞掉'); window.dispatchEvent(new StorageEvent('storage', { key: 'tvOv' })); }); await x.spin(250); const b1 = await hash();
    await x.ev(() => { localStorage.setItem('tvOv', JSON.stringify({ trend: 7, sigF: 'zz', regN: 9, th: 'xx', days: 8, dk: { px: 'red' } })); window.dispatchEvent(new StorageEvent('storage', { key: 'tvOv' })); }); await x.spin(250);
    check('S10 設定壞掉、值不合法：當作預設，畫出來跟一開始一樣', b1 === h0 && (await hash()) === h0, [b1 === h0]);
    check('S11 按來按去：沒有自己去要 1 分K、沒有排回補', !hits(/bars1mrange|force-backfill|force1range|kline-signals/), reqs);
    check('S 沒有 pageerror', !x.errors.length, x.errors); await x.ctx.close();
    // 兩格一起開：一格把開關改回預設，另一格要跟著變；另一格再改別的，不能把舊的設定寫回去
    const a = await openPage(browser, { w: 900, h: 700, url: emb('9901') }), b = await a.ctx.newPage(); await b.clock.install({ time: new Date(CLOSED) }); await b.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort())); await b.goto(base + emb('9902'), { waitUntil: 'domcontentloaded' });
    for (let t = 0; t < 80 && !(await b.evaluate(() => !!document.querySelector('#tvOvBar [data-ov="trend"]') && !!tvDebug() && tvDebug().bars.length > 0).catch(() => false)); t++){ await b.clock.runFor(250); await b.waitForTimeout(20); }
    const on = (pg, k) => pg.evaluate((k) => [tvOvCfg()[k], document.querySelector('#tvOvBar [data-ov="' + k + '"]').getAttribute('aria-pressed')].join(), k), both = async () => { for (let i = 0; i < 6; i++){ await a.page.clock.runFor(100); await b.clock.runFor(100); await b.waitForTimeout(20); } };
    await b.evaluate(() => document.querySelector('#tvOvBar [data-ov="trend"]').click()); await both(); const r1 = await on(a.page, 'trend');
    await a.ev(() => document.querySelector('#tvOvBar [data-ov="trend"]').click()); await both(); const r2 = [await on(a.page, 'trend'), await on(b, 'trend')];
    check('S12 另一格關掉多空趨勢，這格跟著關；這格開回來（＝全部預設），另一格也跟著開', r1 === '0,false' && r2.join('|') === '1,true|1,true', { r1, r2 });
    await b.evaluate(() => document.querySelector('#tvOvBar [data-ov="cdp"]').click()); await both(); const s3 = await a.ev(() => localStorage.getItem('tvOv'));
    check('S12 另一格再開 CDP：只多 CDP，沒有把「多空趨勢關」寫回去', s3 === '{"cdp":1}' && (await on(a.page, 'trend')) === '1,true' && (await on(a.page, 'cdp')) === '1,true', s3);
    await b.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; document.querySelector('#tvOvBar [data-ov="gate"]').click(); }); await both();
    check('S13 真的存不進去：這一頁關掉前照樣記得', (await on(b, 'gate')) === '0,false' && (await on(b, 'cdp')) === '1,true', await on(b, 'gate')); await a.ctx.close();
  });

  // ═════════ L：盤中新的一分鐘 ═════════
  await sect('L', async () => {
    // 停在某條首4天燈那一分鐘：那一顆是「盤中暫定」；時間往前走就換下一根
    const rows = rowsOf('9901', DAYS), a0 = rows.findIndex((b) => b.day === TODAY), L = truth(rows).lamps.filter((l) => l[0] >= a0 && rows[l[0]].m > 40)[0], m0 = rows[L[0]].m;
    ST.cut = m0; const at = (m, s) => TODAY + 'T' + hm(m) + ':' + String(s).padStart(2, '0') + '+08:00';
    const x = await openPage(browser, { w: 900, h: 700, url: emb('9901'), time: at(m0, 20) }), d = await dump(x), t1 = truth(rowsOf('9901', DAYS)), n1 = await x.ev(() => window.__draw().filter((q) => q[0] === 'fillText').map((q) => q[1]));
    check('L1 盤中：最後一分鐘剛亮滿 4 盞，★畫空心、寫「盤中暫定」', d.prov === d.n - 1 && d.lamps[d.lamps.length - 1].i === d.prov && d.stars[d.stars.length - 1].prov === true && n1.includes('盤中暫定') && sameArr(d.trend, t1.trend), { m0, prov: d.prov, last: d.lamps.slice(-1), n: d.n });
    const e0 = await x.ev(() => window.__draw().filter((q) => q[0] === 'stroke' && q[3].length === 2 && q[3][0] === 4).length); check('L1 還沒走完的那條直線是虛線', e0 >= 1, e0);
    await x.shot('l_prov'); ST.cut = m0 + 4; await x.page.clock.runFor(240000); await x.spin(1500);
    const d2 = await dump(x), r2 = rowsOf('9901', DAYS), t2 = truth(r2);
    check('L2 多了 4 分鐘：K 棒接上、每一種都重算過（跟第二套算法一樣）', d2.n === r2.length && d2.n > d.n && sameArr(d2.trend, t2.trend) && sameArr(d2.gate, t2.gate) && sameArr(d2.line, t2.stair) && JSON.stringify(d2.lamps.map((l) => [l.i, l.dir])) === JSON.stringify(t2.lamps), { n: [d.n, d2.n, r2.length] });
    check('L2 原本那顆走完了：變實心、不再寫暫定', d2.stars.some((s) => s.i === L[0] && !s.prov) && d2.prov === d2.n - 1, d2.stars);
    const g = d2.g; await setLs(x, { regX: 'now' }); const r3 = await x.ev(() => { const P = tvPal(), o = []; let q = null; window.__draw().forEach((a) => { if (a[0] === 'moveTo') q = a; else if (a[0] === 'lineTo') q = [q, a]; else if (a[0] === 'stroke' && a[1] === P.reg) o.push(q[1][1]); }); return o; });
    check('L3 迴歸通道「畫到現在」：畫到最後一分鐘就停', r3.length === 3 && r3.every((v) => near(v, g.L + g.W * r2[r2.length - 1].m / 270, 1)), { r3, want: g.L + g.W * r2[r2.length - 1].m / 270 });
    check('L4 盤中過了 4 分鐘：沒有去要 1 分K，前幾天的 5 分K 也沒有再抓', !hits(/bars1mrange|fresh=1/) && hits(/bars5range/) <= 1 && hits(/bars5ext/) <= 1, urls.filter((q) => /bars/.test(q)));
    check('L 沒有 pageerror', !x.errors.length, x.errors); await x.ctx.close();
  });

  // ═════════ I：加權只有 5 分K ═════════
  await sect('I', async () => {
    const x = await openPage(browser, { w: 900, h: 700, url: emb('IDX_TAIEX'), ls: { tvOv: JSON.stringify({ stair: 1 }) } }), d = await dump(x), rows = [].concat(...DAYS.map((q) => filled(tag(q, IDX.filter((b) => b.ts >= T(q, 0) && b.ts <= T(q, 270))), 5))), r = truth(rows), k = rows.findIndex((b) => b.t === d.t[0]), cut = truth(rows.slice(k));
    check('I1 加權：用 5 分K 算，一根一根跟第二套算法一樣', d.n === rows.length - k && sameArr(d.trend, cut.trend) && sameArr(d.gate, cut.gate) && sameArr(d.line, cut.stair) && r.trend.some(Boolean), { n: d.n, k });
    check('I1 寫清楚只有 5 分K、比較粗；沒有問 1 分K', /只有 5 分K，疊圖用 5 分K 算/.test(d.note) && !Object.keys(reqs).some((q) => /bars1m/.test(q)), d.note);
    await x.shot('i_taiex'); check('I 沒有 pageerror', !x.errors.length, x.errors); await x.ctx.close();
  });

  // ═════════ N：資料不夠 ═════════
  await sect('N', async () => {
    const only = (code) => truth(rowsOf(code, [TODAY]));
    ST.cut = 50; let x = await openPage(browser, { w: 900, h: 700, url: emb('9903'), time: TODAY + 'T09:50:30+08:00' }), d = await dump(x);
    check('N1 剛上市、開盤 50 分鐘：沒有底色、★、柱子、通道、成交價底色', !d.trend.some(Boolean) && !d.lamps.length && !d.gate.some(Boolean) && !d.reg && !d.base[0] && !d.cdp && !d.nd, { l: d.lamps, reg: d.reg, base: d.base });
    check('N1 每一種為什麼沒有都寫出來', /沒有前幾天的 K 棒，先只用今天的算/.test(d.note) && /大龍門要 240 根 1 分K，現在 \d+ 根/.test(d.note) && /迴歸通道要前 2 個交易日/.test(d.note) && /沒有昨天的日K，成交價底色先不畫/.test(d.note), d.note);
    await x.shot('n_new'); await x.ctx.close();
    ST.cut = 999; x = await openPage(browser, { w: 900, h: 700, url: emb('9903') }); d = await dump(x); let t = only('9903');
    check('N2 剛上市、收盤後：只用今天的算，數值跟第二套算法一樣；大龍門滿 240 根才開始', d.n === t.trend.length && sameArr(d.trend, t.trend) && sameArr(d.gate, t.gate) && JSON.stringify(d.lamps.map((l) => [l.i, l.dir])) === JSON.stringify(t.lamps) && d.lamps.every((l) => l.i >= 55 && l.big === null), { n: d.n, lamps: d.lamps, note: d.note });
    check('N 沒有 pageerror（剛上市）', !x.errors.length, x.errors); await x.ctx.close();
    ST.hold = /bars5(range|ext)\/9904/; x = await openPage(browser, { w: 900, h: 700, url: emb('9904') }); d = await dump(x); t = only('9904');
    check('N3 前幾天的還沒回來：寫「載入中」、先只用今天的算', /前幾天的 K 棒載入中/.test(d.note) && d.a0 === 0 && sameArr(d.trend, t.trend), [d.note, d.a0]);
    release(); await x.until(() => tvOvDebug().a0 > 0, null, 30000); d = await dump(x); t = truth(rowsOf('9904', DAYS)); const n5 = hits(/bars5range\/9904/); await x.spin(40000);
    check('N3 後端的 5 分K 還在回補（只給今天）：用 Yahoo 那份接上，沒有一直重問後端', d.a0 > 0 && sameAll(d, t) && !/載入中/.test(d.note) && n5 <= 1 && hits(/bars5range\/9904/) === n5 && hits(/bars5ext\/9904/) === 1 && !hits(/bars1mrange|fresh=1/), [d.a0, d.note, urls.filter((q) => /bars/.test(q))]); await x.ctx.close();
    x = await openPage(browser, { w: 900, h: 700, url: emb('9905') }); d = await dump(x); t = only('9905');
    check('N4 只缺前一個交易日：不拿更早的接，寫出來', d.a0 === 0 && sameArr(d.trend, t.trend) && /前一個交易日的 K 棒還沒有/.test(d.note), [d.a0, d.note]); await x.ctx.close();
    x = await openPage(browser, { w: 900, h: 700, url: emb('9906'), ls: { tvOv: '{"cdp":1}' } }); d = await dump(x); const c = cdpRef(dayBar(DAYS[3], src('9906')[DAYS[3]]));
    check('N5 日K 慢一天：CDP、底色基準用昨天的 5 分K 合出來，不會拿前天的算；也不會誤寫除權息', near(d.cdp.cdp, c.cdp) && near(d.cdp.ah, c.ah) && near(d.base[0], c.cdp) && !/除權息/.test(d.note), [d.cdp, c, d.note]); await x.ctx.close();
    x = await openPage(browser, { w: 900, h: 700, url: emb('9907') }); d = await dump(x);
    check('N6 前幾天的抓不到：寫抓不到、只用今天的；CDP、底色基準照畫', /前幾天的 5 分K 抓不到/.test(d.note) && d.a0 === 0 && !d.reg && near(d.base[0], cdpRef(dayBar(DAYS[3], src('9907')[DAYS[3]])).cdp), [d.note, d.reg]);
    const n0 = hits(/bars5(range|ext)/); await x.spin(60000); check('N6 抓不到不會一直重問', hits(/bars5(range|ext)/) === n0 && !hits(/bars1mrange|fresh=1/), [n0, hits(/bars5(range|ext)/)]);
    check('N 沒有 pageerror', !x.errors.length, x.errors); await x.ctx.close();
  });

  // ═════════ C：換股票 ═════════
  await sect('C', async () => {
    const x = await openPage(browser, { w: 900, h: 700, url: emb('9902') }), h2 = await x.ev(() => { tvDraw(); return window.__hash(); }), a = await dump(x);
    await x.ev(() => { openStockChart('9901', '測試甲', 'trend'); }); await x.until(() => tvOn() && tvDebug() && tvDebug().code === '9901' && tvOvDebug() && tvOvDebug().r && tvOvDebug().a0 > 0); await x.spin(1500);
    const b = await dump(x), t = truth(rowsOf('9901', DAYS));
    check('C1 換成另一檔：全部換成新的那檔算的', JSON.stringify(b.lamps.map((l) => [l.i, l.dir])) === JSON.stringify(t.lamps) && sameArr(b.trend, t.trend) && near(b.base[0], cdpRef(dayBar(DAYS[3], src('9901')[DAYS[3]])).cdp) && near(b.reg.alpha, regRef('9901', 2).alpha) && !near(a.reg.alpha, b.reg.alpha, 1), { reg: b.reg });
    // 換到剛上市（沒有前幾天）的那檔：不能留著上一檔的歷史、通道
    await x.ev(() => { openStockChart('9903', '測試新', 'trend'); }); await x.until(() => tvDebug() && tvDebug().code === '9903' && tvDebug().bars.length > 0 && tvOvDebug().st === 'none'); await x.spin(1000); const c = await dump(x);
    check('C2 換到剛上市的：沒有留上一檔的前幾天、通道、CDP', c.a0 === 0 && !c.reg && !c.cdp && !c.base[0], [c.a0, c.reg, c.cdp]);
    await x.ev(() => { openStockChart('9902', '測試乙', 'trend'); }); await x.until(() => tvDebug() && tvDebug().code === '9902' && tvOvDebug() && tvOvDebug().r && tvOvDebug().a0 > 0); await x.spin(1500);
    check('C3 換回來：畫布跟第一次打開一模一樣', (await x.ev(() => { tvDraw(); return window.__hash(); })) === h2);
    await x.page.click('#tvOvMore'); await x.spin(200); await x.ev(() => tvSet(false)); await x.spin(300); check('C4 收走勢圖：圖層小視窗跟著關', !(await x.page.isVisible('#tvOvPop')));
    check('C 沒有 pageerror', !x.errors.length, x.errors); await x.ctx.close();
  });

  // ═════════ D：3日走勢 ═════════
  await sect('D', async () => {
    const x = await openPage(browser, { w: 1100, h: 760, url: emb('9901'), ls: K1 }), h0 = await x.ev(() => { tvDraw(); return window.__hash(); }), one = await dump(x);
    await x.page.click('#tvOvBar [data-ov-days="3"]'); await x.spin(500); const d = await dump(x), t = truth(rowsOf('9901', DAYS, 'm1'));
    check('D1 3日：左邊接前兩個交易日、每天 09:00～13:30 共 271 格（前一天 13:30 跟隔天 09:00 不疊在一起）、日期對', d.hd === 2 && d.g.lo === -542 && d.g.za === -542 && d.days.map((q) => q.day).join() === DAYS.slice(2).join() && d.days.map((q) => q.off).join() === '-542,-271,0', [d.hd, d.g, d.days]);
    const sl = d.sl.filter((v) => v !== null), vb = await x.ev(() => window.__draw().filter((q) => q[0] === 'fillRect' && q[5] === tvPal().vo && q[1] > tvState.g.L + 1).map((q) => q[1]));   // 一根不到 1 px，貼著左邊框的那兩三根會被框推進來疊在一起，不算
    check('D1 每一根的位置都不一樣，量柱一根一根分開', new Set(sl).size === sl.length && new Set(vb).size === vb.length && vb.length > 500, [sl.length, new Set(sl).size, vb.length, new Set(vb).size]);
    check('D2 3日的底色、★、大龍門跟第二套算法一樣（只是多看兩天，今天的不變）', sameArr(d.trend, t.trend) && sameArr(d.gate, t.gate) && sameArr(d.trend.slice(d.a0), one.trend.slice(one.a0)), null);
    const bases = [1, 2, 3].map((i) => cdpRef(dayBar(DAYS[i], src('9901')[DAYS[i]])).cdp);
    check('D3 每一天的成交價底色各用那天的前一天', d.base.length === 3 && d.base.every((v, i) => near(v, bases[i])), [d.base, bases]);
    const want = t.lamps.filter((l) => l[0] >= d.days[0].a).length, sx = d.stars.map((s) => s.x); check('D4 三天的★都畫、時間由左到右', d.stars.length >= want - 1 && sx.every((v, i) => !i || v >= sx[i - 1] - 20), [d.stars.length, want]);
    const tx = await x.ev(() => window.__draw().filter((q) => q[0] === 'fillText').map((q) => q[1])); check('D5 時間刻度寫三天的日期', ['12/14', '12/15', '12/16'].every((s) => tx.includes(s)), tx.filter((s) => /\//.test(s)));
    const r = await x.ev(() => { const v = document.getElementById('tvCanvas').getBoundingClientRect(); return [v.left, v.top]; }), px = d.g.L + d.g.W * (d.days[0].off + 100 + 542) / 812, m = src('9901')[DAYS[2]].reduce((a, b) => (Math.abs(b.ts - T(DAYS[2], 100)) < Math.abs(a.ts - T(DAYS[2], 100)) ? b : a));
    await x.page.mouse.move(r[0] + px, r[1] + 120); await x.spin(300); const tip = await x.page.textContent('#tvTip'); check('D6 滑鼠指到前兩天：寫那天的日期和價位', /^12\/14 1[01]:/.test(tip) && tip.includes(m.close.toFixed(1)), [tip, m.close]);
    const tipAt = async (s) => { await x.ev((s) => { const g = tvState.g; tvState.hover = { x: g.L + g.W * (s - g.za) / (g.zb - g.za), y: g.T + g.H * 0.3 }; tvDraw(); }, s); return x.page.textContent('#tvTip'); }, e1 = await tipAt(-271 + 270), e2 = await tipAt(-271), e3 = await tipAt(-542 + 270), cl = (di, i) => { const a = src('9901')[DAYS[di]]; return (i < 0 ? a[a.length + i] : a[i]).close.toFixed(1); };
    check('D6 前一天最後一根寫 13:30、隔天第一根寫 09:01，價位各是自己的', e1.startsWith('12/15 13:30 價 ' + cl(3, -1)) && e2.startsWith('12/15 09:01 價 ' + cl(3, 0)) && e3.startsWith('12/14 13:30 價 ' + cl(2, -1)), [e1, e2, e3]);
    await x.page.mouse.move(r[0] + px, r[1] + 121); await x.spin(200);
    await x.page.mouse.wheel(0, -300); await x.spin(300); const z = await x.ev(() => tvState.zoom); await x.page.mouse.dblclick(r[0] + d.g.L + d.g.W / 2, r[1] + 120); await x.spin(300);
    check('D7 3日也能滾輪放大、連點兩下還原', !!z && z.b - z.a < 812 && z.a >= -542 && (await x.ev(() => tvState.zoom)) === null, z);
    await x.shot('d_3day'); await x.page.mouse.move(2, 2); await x.page.click('#tvOvBar [data-ov-days="1"]'); await x.spin(400); await x.page.mouse.move(2, 2); await x.spin(200);
    check('D8 按回當日：跟原本一模一樣', (await x.ev(() => { tvDraw(); return window.__hash(); })) === h0); check('D 沒有 pageerror', !x.errors.length, x.errors); await x.ctx.close();
  });

  // ═════════ P：按住左鍵左右拖、放大時線跟著放大、顏色和粗細（2026-12-31 使用者） ═════════
  await sect('P', async () => {
    const x = await openPage(browser, { w: 1100, h: 760, url: emb('9901'), ls: K1 }), p = x.page, zz = () => x.ev(() => ({ z: tvState.zoom, g: tvState.g, last: tvLastSlot(tvDebug()) }));
    const box = await x.ev(() => { const v = document.getElementById('tvCanvas').getBoundingClientRect(); return [v.left, v.top]; }), hash = () => x.ev(() => { tvDraw(); return window.__hash(); }), away = async () => { await p.mouse.move(2, 2); await x.spin(200); };
    const drag = async (dx, up) => { const g = (await zz()).g, cx = box[0] + g.L + g.W / 2, cy = box[1] + g.T + g.H / 2; await p.mouse.move(cx, cy); await p.mouse.down(); for (let i = 1; i <= 5; i++) await p.mouse.move(cx + dx * i / 5, cy); await x.spin(100); const mid = await x.ev(() => ({ cur: document.getElementById('tvCanvas').style.cursor, tip: document.getElementById('tvTip').hidden })); if (up !== false) await p.mouse.up(); await x.spin(150); return mid; };
    // 畫面上成交價那條線的點（最後一次畫的那條），看有沒有在價格區裡、佔多高
    const px = (w) => x.ev((w) => { const g = tvState.g, m = tvDebug(), z = w || [g.za, g.zb], xOf = (sl) => g.L + g.W * (sl - g.za) / (g.zb - g.za), dr = window.__draw(); let i = -1; dr.forEach((q, k) => { if (q[0] === 'stroke' && q[1] === tvPal().px) i = k; }); const pts = []; for (let k = i - 1; k >= 0 && dr[k][0] !== 'beginPath'; k--) if (dr[k][0] === 'lineTo' || dr[k][0] === 'moveTo') pts.push([dr[k][1], dr[k][2]]); const inn = pts.filter((q) => q[0] >= xOf(z[0]) && q[0] <= xOf(z[1])), ys = inn.map((q) => q[1]); return { n: inn.length, span: (Math.max(...ys) - Math.min(...ys)) / g.H, out: ys.filter((y) => y < g.T || y > g.T + g.H).length, z: z, last: m.pts.length }; }, w);
    const h0 = await hash(), full = await px(), m0 = await drag(-3); await away();
    check('P1 只按一下（手抖 3 px）：不會移動', (await zz()).z === null && (await hash()) === h0, [m0, (await zz()).z]);
    const m1 = await drag(120), a1 = await zz(); await away();
    check('P2 沒放大也能拖：往右拖 120 px，畫面左邊留出空白、看的長度不變、手勢變成抓著、拖的時候不出現說明框', !!a1.z && Math.abs(a1.z.a + 120 * 270 / a1.g.W) < 1 && Math.abs(a1.z.b - a1.z.a - 270) < 0.01 && m1.cur === 'grabbing' && m1.tip, [a1, m1]);
    const t1 = await x.ev(() => window.__draw().filter((q) => q[0] === 'fillText').map((q) => q[1]));
    check('P2 空白那一段不寫 09:00 以前的時間、縱軸還是原本的漲跌停、有寫「雙擊還原」', !t1.some((s) => /^0?[0-8]:\d\d$/.test(s)) && t1.includes('+10.00%') && t1.includes('雙擊還原') && !t1.includes('放大中・雙擊還原'), t1);
    await p.mouse.dblclick(box[0] + a1.g.L + 60, box[1] + 120); await away(); check('P3 連點兩下：回到跟原本一模一樣', (await zz()).z === null && (await hash()) === h0);
    await drag(-2000); const a2 = await zz(); await away(); check('P4 往左拖到底：最新那一點還在畫面裡（最左停在三成的位置）', !!a2.z && Math.abs((a2.last - a2.z.a) / (a2.z.b - a2.z.a) - 0.3) < 0.01, a2);
    await drag(4000); await drag(4000); const a3 = await zz(); await away(); check('P4 往右拖到底：開盤那一點還在畫面裡（最右停在一半的位置）', !!a3.z && Math.abs(-a3.z.a / (a3.z.b - a3.z.a) - 0.5) < 0.01, a3);
    await p.mouse.dblclick(box[0] + a1.g.L + 60, box[1] + 120); await x.spin(100);
    const g0 = (await zz()).g, cx = box[0] + g0.L + g0.W * 0.4, cy = box[1] + g0.T + g0.H / 2; await p.mouse.move(cx, cy); for (let i = 0; i < 3; i++){ await p.mouse.wheel(0, -300); await x.spin(100); } await away();
    const b1 = await zz(), q1 = await px(), t2 = await x.ev(() => window.__draw().filter((q) => q[0] === 'fillText').map((q) => q[1])); await x.shot('p_zoom'); await x.ev(() => { window.__z = tvState.zoom; tvState.zoom = null; tvDraw(); }); const same = await px([b1.z.a, b1.z.b]); await x.ev(() => { tvState.zoom = window.__z; tvDraw(); });
    check('P5 滾輪放大：看的長度變短、同一段線變高（原本佔 ' + Math.round(same.span * 100) + '% → ' + Math.round(q1.span * 100) + '%）、沒有一點跑出價格區、寫「放大中・雙擊還原」', !!b1.z && b1.z.b - b1.z.a < 110 && q1.n > 20 && q1.span > 0.6 && q1.span > same.span * 1.3 && q1.out === 0 && t2.includes('放大中・雙擊還原'), [b1.z, full, same, q1]);
    const chk = await x.ev(() => { const g = tvState.g, dr = window.__draw(), f = dr.filter((q) => q[0] === 'fillText' && /^[+-]?\d+\.\d\d%$/.test(q[1])).map((q) => [parseFloat(q[1]), q[3]]).sort((a, b) => a[1] - b[1]); return { f: f, gap: f.map((q, i) => (i ? q[1] - f[i - 1][1] : 99)), top: g.T, bot: g.T + g.H, dec: f.every((q, i) => !i || q[0] < f[i - 1][0]) }; });
    check('P5 放大後縱軸重新標：3～9 格百分比、上大下小、字不重疊、都在價格區裡', chk.f.length >= 3 && chk.f.length <= 9 && chk.dec && chk.gap.every((v) => v >= 12) && chk.f.every((q) => q[1] >= chk.top - 1 && q[1] <= chk.bot + 1), chk);
    const vb = await x.ev(() => { const g = tvState.g, m = tvDebug(), V = m.vols.filter((p) => p[0] >= g.za - 1 && p[0] <= g.zb + 1), mx = Math.max(...V.map((p) => p[1])), hh = window.__draw().filter((q) => q[0] === 'fillRect' && q[5] === tvPal().vo).map((q) => q[4]); return { mx: mx, all: m.vMax, tall: hh.length ? Math.max(...hh) : -1, vH: g.vH, txt: window.__draw().some((q) => q[0] === 'fillText' && q[1] === txN(mx)) }; });
    check('P5 放大後成交量也照看得到的那一段放大：最高那根頂到量區上面、左邊寫的是那一段的最大量', vb.mx < vb.all && vb.txt && Math.abs(vb.tall - (vb.vH - 2)) < 1.5, vb);
    await drag(90); const b2 = await zz(), q2 = await px(); await away(); check('P6 放大中往右拖 90 px：看到比較早的、長度不變、線還是在價格區裡', Math.abs((b1.z.a - b2.z.a) - 90 * (b1.z.b - b1.z.a) / b1.g.W) < 0.6 && Math.abs((b2.z.b - b2.z.a) - (b1.z.b - b1.z.a)) < 0.01 && q2.out === 0 && q2.n > 20, [b1.z, b2.z, q2]);
    await drag(3000); await drag(3000); const b3 = await zz(); await p.mouse.move(cx, cy); await p.mouse.wheel(0, -100); await x.spin(150); const b4 = await zz(); check('P6 拖過頭（左邊留空白）再滾輪放大：不會彈回去', b3.z.a < -5 && b4.z.b - b4.z.a < b3.z.b - b3.z.a && b4.z.a < 0, [b3.z, b4.z]); await away();
    await p.mouse.dblclick(box[0] + a1.g.L + 60, box[1] + 120); await away(); check('P7 連點兩下：跟原本一模一樣', (await hash()) === h0);
    // 3 日
    await p.click('#tvOvBar [data-ov-days="3"]'); await x.spin(400); await p.mouse.move(cx, cy); await p.mouse.wheel(0, -500); await p.mouse.wheel(0, -500); await x.spin(150); await away(); const d1 = await zz(), dq = await px(); await drag(250); await away(); const d2 = await zz(), dt = await x.ev(() => window.__draw().filter((q) => q[0] === 'fillText').map((q) => q[1])); await x.shot('p_zoom_3day');
    check('P8 3日也能放大、左右拖；看不到那一天的開頭時最左邊寫日期', d1.z.b - d1.z.a < 500 && d2.z.a < d1.z.a && d2.z.a > -542 - 300 && dt.some((s) => /^12\/1[4-6]$/.test(s)) && dq.out === 0, [d1.z, d2.z, dt.filter((s) => /\/|:/.test(s))]);
    await p.click('#tvOvBar [data-ov-days="1"]'); await x.spin(300);
    // 天燈樓梯：紅＋深藍、粗 4；顏色、粗細都能改
    await p.click('#tvOvBar [data-ov="stair"]'); await x.spin(300); const lines = () => x.ev(() => { const o = {}; window.__draw().forEach((q) => { if (q[0] === 'stroke') (o[q[1]] = o[q[1]] || new Set()).add(q[2]); }); return Object.fromEntries(Object.keys(o).map((k) => [k, [...o[k]]])); });
    const l1 = await lines(), pal = await x.ev(() => [tvPal().su, tvPal().sd, tvPal().reg, tvPal().bear]);
    check('P9 天燈樓梯：多方紅、空方藍（不是綠的），粗 4（原本 2）', pal[1] === '#2f6bff' && !!l1[pal[0]] && l1[pal[0]].includes(4) && !!l1[pal[1]] && l1[pal[1]].includes(4), [pal, l1]);
    await p.click('#tvOvBar [data-ov-pop="col"]'); await x.spin(200); const lab = await x.ev(() => [...document.querySelectorAll('#tvOvPop label.r')].map((r) => [r.textContent.replace(/[\d.]+$/, ''), r.querySelector('input').value, r.querySelector('select') ? r.querySelector('select').value : '']));
    check('P9 「顏色」裡有天燈樓梯多方、空方，成交價、均價、天燈樓梯、迴歸通道、CDP、N日高低後面都有粗細', lab.filter((q) => /天燈樓梯/.test(q[0])).length === 2 && lab.filter((q) => q[2]).length === 7 && lab.find((q) => /迴歸通道/.test(q[0]))[2] === '1.4', lab);
    await x.shot('p_color'); await p.selectOption('#tvOvPop [data-ov-lw="reg"]', '4'); await p.selectOption('#tvOvPop [data-ov-lw="sd"]', '5'); await x.ev(() => { const i = document.querySelector('#tvOvPop [data-ov-col="sd"]'); i.value = '#0000aa'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await x.spin(250);
    const l2 = await lines(), st = await x.ev(() => [JSON.parse(localStorage.getItem('tvOv')), document.querySelector('#tvOvPop [data-ov-lw="su"]').value]);
    check('P10 迴歸通道改粗 4、樓梯改粗 5、空方換顏色：馬上照新的畫、記住（多方那列的粗細跟著變）', l2[pal[2]].includes(4) && l2['#0000aa'].includes(5) && l2[pal[0]].includes(5) && st[0].lw.reg === 4 && st[0].lw.st === 5 && st[0].dk.sd === '#0000aa' && st[1] === '5', [l2, st]);
    await p.click('#tvOvPop [data-ov-th="wh"]'); await x.spin(250); const l3 = await lines(), v3 = await x.ev(() => [...document.querySelectorAll('#tvOvPop [data-ov-lw]')].map((q) => q.value)); check('P10 白底：樓梯空方是深藍 #1e3a8a，粗細跟黑底共用；每個粗細下拉都有值', !!l3['#1e3a8a'] && l3['#1e3a8a'].includes(5) && v3.every(Boolean) && v3[0] === '1.8', [l3, v3]); await x.shot('p_white'); await p.click('#tvOvPop [data-ov-th="dk"]'); await x.spin(150);
    await p.click('#tvOvPop [data-ov-rst="col"]'); await x.spin(250); const s2 = await x.ev(() => localStorage.getItem('tvOv')); check('P11 還原預設：顏色、粗細都回來，開關不動', s2 === '{"stair":1}', s2);
    await setLs(x, { stair: 1, lw: { reg: 'x', st: 99, px: 0, av: null, zz: 3 } }); const l4 = await lines(); check('P11 存的粗細是壞的：照預設畫', l4[pal[0]].includes(4) && l4[pal[2]].includes(1.4), l4);
    check('P 沒有 pageerror', !x.errors.length, x.errors); await x.ctx.close();
    // 盤中：放大看最新那一段，新的一分鐘進來會跟著走；在看前面的不動
    ST.cut = 150; const y = await openPage(browser, { w: 1100, h: 760, url: emb('9901'), time: '2026-12-16T11:30:20+08:00' });
    const live = async (z) => { await y.ev((z) => { tvState.zoom = z; tvRender(); }, z); await y.spin(200); const l0 = await y.ev(() => tvLastSlot(tvDebug())); ST.cut += 4; await y.until((l) => tvLastSlot(tvDebug()) > l, l0, 90000); await y.spin(300); return y.ev((l) => ({ z: tvState.zoom, l0: l, l1: tvLastSlot(tvDebug()) }), l0); };
    const e1 = await live({ a: 90, b: 151 }), e2 = await live({ a: 20, b: 90 });
    check('P12 盤中放大看最新那一段：新的一分鐘進來畫面跟著往右；在看前面那一段就不動', e1.l1 > e1.l0 && e1.z.b > e1.l1 && Math.abs(e1.z.b - e1.z.a - 61) < 0.01 && e2.l1 > e2.l0 && e2.z.a === 20 && e2.z.b === 90, [e1, e2]);
    check('P 盤中沒有 pageerror', !y.errors.length, y.errors); await y.ctx.close(); ST.cut = 999;
  });

  // ═════════ K：右下小 K 線的天燈樓梯（2026-12-31 使用者） ═════════
  await sect('K', async () => {
    const x = await openPage(browser, { w: 1100, h: 760, url: emb('9901'), ls: { tvLowTab: 'k', chartTvMk: JSON.stringify({ tf: 'm1' }) } }), p = x.page, mk = () => x.ev(() => { const d = tvMkDebug(); return d && { tf: d.tf, n: d.n, st: d.st, bars: tvState.mkSer.bars.map((b) => ({ h: b.h, l: b.l, c: b.c })), leg: document.getElementById('tvMkLeg').textContent }; });
    const want = (b) => { const T = { ch: 13, up: 4, dn: 5, lamp: 5 }, line = [], dir = []; let d = 0, v = null, f = 0;   // 第二套：每一根都從頭往回看
      b.forEach((q, i) => { if (i < T.ch){ line.push(null); dir.push(0); return; } const w = b.slice(i - T.ch, i), H = Math.max(...w.map((o) => o.h)), L = Math.min(...w.map((o) => o.l)), sl = (n) => b.slice(Math.max(0, i - n + 1), i + 1), since = b.slice(f, i);
        if (d <= 0 && q.c > H){ d = 1; f = i; v = Math.min(...sl(T.up).map((o) => o.l)); } else if (d >= 0 && q.c < L){ d = -1; f = i; v = Math.max(...sl(T.dn).map((o) => o.h)); }
        else if (d > 0 && q.c > Math.max(H, ...since.map((o) => o.h))) v = Math.min(...sl(T.lamp).map((o) => o.l)); else if (d < 0 && q.c < Math.min(L, ...since.map((o) => o.l))) v = Math.max(...sl(T.lamp).map((o) => o.h));
        line.push(d ? v : null); dir.push(d); }); return { line, dir }; };
    for (const tf of ['m1', 'm5', 'daily']){
      await p.click('#tvLow [data-tv-mktf="' + tf + '"]'); await x.until((t) => tvMkDebug() && tvMkDebug().tf === t && tvMkDebug().n > 20, tf); await x.spin(300); const d = await mk(), w = want(d.bars); await x.shot('k_' + tf);
      check('K1 小 K 線 ' + tf + '：有天燈樓梯，每一根的價位、紅藍跟第二套算法一樣（' + d.n + ' 根），粗 3、上面那行有寫價位', !!d.st && d.st.w === 3 && d.st.cu === '#ff3b3b' && d.st.cd === '#2f6bff' && JSON.stringify(d.st.line) === JSON.stringify(w.line) && JSON.stringify(d.st.dir) === JSON.stringify(w.dir) && w.dir.includes(1) && (tf === 'daily' || w.dir.includes(-1)) && /樓梯 [\d,.]+/.test(d.leg), [d.st && d.st.line.map((v, i) => [i, v, w.line[i]]).filter((q) => q[1] !== q[2]).slice(0, 5), d.leg]);
    }
    await p.click('#tvLow [data-tv-mkset]'); await x.spin(200); await x.shot('k_set'); const row = await x.ev(() => { const r = document.querySelector('#tvMkSet .tv-mks-st'), b = r.getBoundingClientRect(), o = document.querySelector('#tvMkSet').getBoundingClientRect(); return { t: r.textContent, w: r.querySelector('select').value, h: b.height, fit: b.right <= o.right + 0.5 }; });
    check('K2 ⚙設定裡有「天燈樓梯」：開關、多空兩個顏色、粗細，一行放得下', /天燈樓梯/.test(row.t) && row.w === '3' && row.h < 36 && row.fit, row);
    await p.selectOption('#tvMkSet [data-st-i="w"]', '5'); await x.ev(() => { const i = document.querySelector('#tvMkSet [data-st-i="cd"]'); i.value = '#0000cc'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await x.spin(200); const d1 = await mk(), s1 = await x.ev(() => localStorage.getItem('chartTvMkSt'));
    check('K3 改粗 5、空方換顏色：馬上照新的、只記在日線那一份', d1.st.w === 5 && d1.st.cd === '#0000cc' && s1 === '{"daily":{"cd":"#0000cc","w":5}}', [d1.st && d1.st.w, s1]);
    await p.click('#tvMkSet [data-st-i="on"]'); await x.spin(200); const d2 = await mk(); check('K4 取消打勾：日線的樓梯不見、上面那行也不寫，5 分的還在', d2.st === null && !/樓梯/.test(d2.leg) && await x.ev(() => tvMkSt('m5').on), d2.leg);
    await x.ev(() => tvRender()); await x.spin(300); check('K4 重畫、設定開著：勾選不會跳回去', await x.ev(() => document.querySelector('#tvMkSet [data-st-i="on"]').checked === false && tvMkDebug().st === null));
    await p.reload({ waitUntil: 'domcontentloaded' }); await x.until(() => typeof tvOn === 'function' && tvOn() && !!tvMkDebug() && tvMkDebug().n > 20); await x.spin(500); check('K5 重新整理：記得日線是關的', (await mk()).st === null);
    await p.click('#tvLow [data-tv-mkset]'); await x.spin(200); await p.click('#tvMkSet [data-tv-mkrst]'); await x.spin(300); const d3 = await mk(); check('K5 還原預設：又開起來、紅藍、粗 3', !!d3.st && d3.st.w === 3 && d3.st.cd === '#2f6bff' && (await x.ev(() => localStorage.getItem('chartTvMkSt'))) === '{}', d3.st && d3.st.w);
    await x.ev(() => { localStorage.setItem('chartTvMkSt', '{"daily":{"on":"x","w":99,"cu":"red"},"m5":7}'); tvRender(); }); await x.spin(300); const d4 = await mk(); check('K6 存的是壞的：照預設', !!d4.st && d4.st.w === 3 && d4.st.cu === '#ff3b3b');
    check('K7 其他裝置同步過來只改這一項：不用整頁重開', await x.ev(() => CSYNC_LIVE.test('chartTvMkSt'))); check('K 沒有 pageerror', !x.errors.length, x.errors); await x.ctx.close();
    // 大龍門（同一天使用者：小 K 線也要、設定裡可以開關）
    const g = await openPage(browser, { w: 1100, h: 760, url: emb('9901'), ls: { tvLowTab: 'k', chartTvMk: JSON.stringify({ tf: 'm1' }) } }), q = g.page;
    const gk = () => g.ev(() => { const d = tvMkDebug(), S = tvState.mkSer; return d && { tf: d.tf, n: d.n, gt: d.gt, C: S.bars.map((b) => b.c), leg: document.getElementById('tvMkLeg').textContent, G: tvState.mkG }; });
    const gwant = (C) => C.map((v, i) => { if (i < 239) return 0; let e = null; for (let k = 0; k <= i; k++) e = e === null ? C[k] : e + (C[k] - e) / 3; const B = [50, 120, 240].map((n) => { const w = C.slice(i - n + 1, i + 1), m = w.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(w.reduce((a, b) => a + (b - m) * (b - m), 0) / n); return [m + 1.5 * sd, m - 1.5 * sd]; }); return e >= B[0][0] && B.every((x) => v >= x[0]) ? 1 : e <= B[0][1] && B.every((x) => v <= x[1]) ? -1 : 0; });   // 第二套：每一根都從頭算
    for (const tf of ['m1', 'm5', 'daily']){
      await q.click('#tvLow [data-tv-mktf="' + tf + '"]'); await g.until((t) => tvMkDebug() && tvMkDebug().tf === t && tvMkDebug().n > 20, tf); await g.spin(300); const d = await gk(), w = gwant(d.C); await g.shot('kg_' + tf);
      const bad = w.map((v, i) => [i, v, d.gt && d.gt.v[i]]).filter((r) => r[1] !== r[2]); check('K9 小 K 線 ' + tf + '：大龍門每一根跟第二套算法一樣（' + d.n + ' 根，多 ' + w.filter((v) => v > 0).length + '、空 ' + w.filter((v) => v < 0).length + '），上面那行有寫', !!d.gt && bad.length === 0 && /龍門 [多空—]/.test(d.leg), [d.n, bad.slice(0, 5), d.leg]);
    }
    const cols = () => g.ev(() => { const cv = document.getElementById('tvMkCv'), S = tvState, c = cv.getContext('2d'), P = c.fillRect, a = []; c.fillRect = function (x, y, w, h){ if (Math.abs(c.globalAlpha - 0.6) < 1e-6 && h > 0 && S.mkG && y + h < S.mkG.T + S.mkG.H + 0.02) a.push([c.fillStyle, x, y, w, h]); return P.apply(c, arguments); }; const o = S.mkSer.gt; if (o){ o.v = o.v.map((v, i) => (i % 7 === 0 ? 1 : i % 7 === 3 ? -1 : 0)); } tvMkDraw(); delete c.fillRect; const G = S.mkG, n = { u: 0, d: 0 }; for (let i = G.start; i < G.end; i++){ if (i % 7 === 0) n.u++; if (i % 7 === 3) n.d++; } return { a, n, bot: G.T + G.H, L: G.L, R: G.R }; });
    const c0 = await cols(); check('K10 真的畫：黃柱、水藍柱的根數都對，畫到價格那一格的底，不超出左右', c0.a.filter((r) => r[0] === '#f5b301').length === c0.n.u && c0.a.filter((r) => r[0] === '#38bdf8').length === c0.n.d && c0.n.u > 3 && c0.a.every((r) => Math.abs(r[2] + r[4] - c0.bot) < 0.01 && r[1] >= c0.L - 0.51 && r[1] + r[3] <= c0.R + 0.51), [c0.n, c0.a.length, c0.a.slice(0, 2), c0.bot]);
    await q.click('#tvLow [data-tv-mkset]'); await g.spin(200); await g.shot('kg_set'); const gr = await g.ev(() => { const r = document.querySelector('#tvMkSet .tv-mks-gt'), b = r.getBoundingClientRect(), o = document.querySelector('#tvMkSet').getBoundingClientRect(); return { t: r.textContent, h: b.height, fit: b.right <= o.right + 0.5, on: r.querySelector('[data-gt-i="on"]').checked }; });
    check('K11 ⚙設定裡有「大龍門」：開關、多空兩個顏色，一行放得下，一開始是開的', /大龍門/.test(gr.t) && gr.h < 36 && gr.fit && gr.on, gr);
    await g.ev(() => { const i = document.querySelector('#tvMkSet [data-gt-i="cu"]'); i.value = '#00ff00'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await q.click('#tvMkSet [data-gt-i="on"]'); await g.spin(200); const g2 = await gk(), gs = await g.ev(() => [localStorage.getItem('chartTvMkGt'), localStorage.getItem('chartTvMkSt'), tvMkGt('m5').on]);
    check('K12 換顏色、取消打勾：日線的大龍門不見、上面那行也不寫；只記日線、天燈樓梯不受影響，5 分的還在', g2.gt === null && !/龍門/.test(g2.leg) && /樓梯/.test(g2.leg) && gs[0] === '{"daily":{"on":false,"cu":"#00ff00"}}' && gs[1] === null && gs[2] === true, [g2.leg, gs]);
    await q.reload({ waitUntil: 'domcontentloaded' }); await g.until(() => typeof tvOn === 'function' && tvOn() && !!tvMkDebug() && tvMkDebug().n > 20); await g.spin(500); check('K13 重新整理：記得是關的', (await gk()).gt === null);
    await q.click('#tvLow [data-tv-mkset]'); await g.spin(200); await q.click('#tvMkSet [data-tv-mkrst]'); await g.spin(300); const g3 = await gk(); check('K13 還原預設：又開起來、黃和水藍；存的是壞的也照預設；同步過來不用整頁重開', !!g3.gt && g3.gt.cu === '#f5b301' && (await g.ev(() => { const a = localStorage.getItem('chartTvMkGt'); localStorage.setItem('chartTvMkGt', '{"daily":{"on":1,"cu":"red"},"m5":7}'); const x = tvMkGt('daily'); localStorage.setItem('chartTvMkGt', a); return a === '{}' && x.on === true && x.cu === '#f5b301' && CSYNC_LIVE.test('chartTvMkGt'); }))); check('K 大龍門沒有 pageerror', !g.errors.length, g.errors); await g.ctx.close();
    const ph = await openPage(browser, { device: devices['iPhone 13'], url: emb('9901'), ls: { tvLowTab: 'k', chartTvMk: JSON.stringify({ tf: 'daily' }) }, raw: true }); await ph.until(() => typeof tvOn === 'function' && tvOn() && !!tvDebug() && tvDebug().bars.length > 0); await ph.spin(800);
    check('K8 手機：內定不畫（照舊），設定裡可以自己打開', await ph.ev(() => { const a = tvMkSt('daily').on; tvMkStSave('daily', Object.assign(tvMkSt('daily'), { on: true })); const b = tvMkSt('daily').on, c = localStorage.getItem('chartTvMkSt'); tvMkStSave('daily', null); return a === false && b === true && c === '{"daily":{"on":true}}' && tvMkGt('daily').on === false; })); await ph.ctx.close();
  });

  // ═════════ W：2×1 右格的寬度 ═════════
  await sect('W', async () => {
    const look = (x) => x.ev(() => { const q = (s) => document.querySelector(s), bar = q('#tvOvBar'), L = q('.tv-left').getBoundingClientRect(), kids = bar.hidden ? [] : [...bar.children].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()), cv = q('#tvCvWrap').getBoundingClientRect(), hd = q('#tvHead').getBoundingClientRect(), tabs = [...document.querySelectorAll('#chartTabs button')].filter((e) => e.offsetParent && /^(日線|週線|月線|走勢)$|⇄/.test(e.textContent.trim())).map((e) => e.getBoundingClientRect());   // 後面那幾顆（K棒、營收卡…）本來就可以左右捲
      return { lay: q('#tvRoot').dataset.lay, hidden: bar.hidden, rows: new Set(kids.map((r) => Math.round(r.top / 8))).size, in: kids.every((r) => r.left >= L.left - 0.5 && r.right <= L.right + 0.5 && r.bottom <= cv.top + 1), more: !bar.hidden && !!q('#tvOvMore').offsetParent, cut: kids.length < 12, cvW: Math.round(cv.width), cvH: Math.round(cv.height), lh: Math.round(L.height), head: hd.height > 10 && hd.right <= L.right + 1, tabs: tabs.length >= 4 && tabs.every((r) => r.right <= innerWidth + 1 && r.left >= -1), sw: document.documentElement.scrollWidth <= innerWidth, low: q('#tvLow') ? q('#tvLow').offsetHeight : 0 }; });
    const x = await openPage(browser, { w: 1100, h: 760, url: emb('9901') }), bad = [], seen = [];
    for (const [w, h] of [[1100, 760], [900, 700], [760, 700], [640, 640], [557, 822], [480, 700], [369, 390], [345, 260]]){
      await x.page.setViewportSize({ width: w, height: h }); await x.spin(600); const s = await look(x); seen.push([w, h, s.lay, s.rows, s.hidden]);
      if (!(s.in && s.rows <= 2 && (s.hidden || s.more) && s.head && s.tabs && s.sw && s.cvH >= Math.min(150, s.lh * 0.45))) bad.push([w, h, s]);
    }
    check('W1 寬 345～1100：開關最多兩排、不超出左欄、「圖層 ▾」一直在、標題／週期鈕／版本鈕沒被擠出去、走勢圖還夠高', !bad.length, bad.slice(0, 2)); if (SHOTS) console.log('      ', JSON.stringify(seen));
    await x.page.setViewportSize({ width: 557, height: 822 }); await x.spin(600); await x.shot('w_557');
    const st = await x.ev(() => { const m = tvDebug(), g = tvState.g, B = tvOvDebug().bars, Y = (p) => g.T + g.H * (m.ref.v * 1.1 - p) / (m.ref.v * 0.2), hit = (a, b) => a[0] < b[0] + b[2] - 0.5 && a[0] + a[2] > b[0] + 0.5 && a[1] < b[1] + b[3] - 0.5 && a[1] + a[3] > b[1] + 0.5, o = [...new Set(tvState.ovObs.map((q) => q.map((v) => Math.round(v * 10) / 10).join()))].map((q) => q.split(',').map(Number));
      return { n: tvState.ovStars.length, side: tvState.ovStars.filter((s) => (s.dir > 0 ? s.y > Y(B[s.i].c) : s.y < Y(B[s.i].c))).length, over: o.filter((a, i) => o.some((b, j) => j > i && hit(a, b))) }; });
    const wl = truth(rowsOf('9901', DAYS)).lamps.filter((l) => l[0] >= rowsOf('9901', pastDays).length).length; check('W1 右格大小：★都在對的那一邊（多方在上、空方在下），★、最高最低的字、開盤價互相不疊', st.n === wl && wl >= 4 && !st.side && !st.over.length, st);
    await x.page.setViewportSize({ width: 480, height: 330 }); await x.spin(600); const s1 = await look(x); if (!s1.hidden){ await x.page.click('#tvOvMore'); await x.spin(250); const b = await x.ev(() => { const r = document.getElementById('tvOvPop').getBoundingClientRect(); return [r.left, r.top, innerWidth - r.right, innerHeight - r.bottom]; }); check('W2 小格子打開「圖層 ▾」：整個在畫面裡（高的可以捲）', b.every((v) => v >= -0.5), b); } else check('W2 很矮的格子：開關整排收起來，不擠走勢圖', s1.cvH > 60, s1);
    check('W 沒有 pageerror（單一格）', !x.errors.length, x.errors); await x.ctx.close();
    // 真的看盤版面 2×1：左 K 線、右走勢圖
    const y = await openPage(browser, { w: 1440, h: 900, url: '/', raw: true }); await y.until(() => typeof openXqBoard === 'function');
    await y.ev(() => openXqBoard()); await y.spin(800); await y.ev(() => document.querySelector('#xqBoard [data-xqb-layout="2x1"]').click()); await y.spin(400); await y.ev(() => xqbSetPane(0, '9901', '測試甲')); await y.spin(400);
    const rdy = (c) => y.until((c) => { const f = document.querySelector('#xqbGrid [data-xqb-pane="1"] iframe'), w = f && f.contentWindow; return !!w && typeof w.tvOn === 'function' && w.tvOn() && !!w.tvDebug() && w.tvDebug().code === c && !!w.tvOvDebug() && !!w.tvOvDebug().r && w.tvOvDebug().a0 > 0 && !!w.tvOvDebug().r.reg; }, c, 25000);
    const ok1 = await rdy('9901'); await y.spin(1200);
    const inR = () => y.ev(() => { const f = document.querySelector('#xqbGrid [data-xqb-pane="1"] iframe'), w = f.contentWindow, D = w.document, bar = D.getElementById('tvOvBar'), L = D.querySelector('.tv-left').getBoundingClientRect(), cv = D.getElementById('tvCvWrap').getBoundingClientRect(), k = [...bar.children].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect()); return { code: w.tvDebug().code, vis: !bar.hidden && bar.offsetHeight > 0, rows: new Set(k.map((r) => Math.round(r.top / 8))).size, in: k.every((r) => r.left >= L.left - 0.5 && r.right <= L.right + 0.5), cv: [cv.width, cv.height], alpha: w.tvOvDebug().r.reg.alpha, lamps: w.tvOvDebug().r.lamps.length, sw: D.documentElement.scrollWidth <= w.innerWidth, w: w.innerWidth, h: w.innerHeight }; });
    const a = ok1 ? await inR() : null; await y.shot('w_board');
    check('W3 看盤版面 2×1：右格走勢圖有開關（最多兩排）、不超出、走勢圖還夠大', ok1 && a.vis && a.rows <= 2 && a.in && a.sw && a.cv[0] > 200 && a.cv[1] > 150, a);
    await y.ev(() => xqbSetPane(0, '9902', '測試乙')); const ok2 = await rdy('9902'), b = ok2 ? await inR() : null;
    check('W4 左格換股票：右格的疊圖換成那一檔', ok2 && b.code === '9902' && near(b.alpha, regRef('9902', 2).alpha), b && [b.code, b.alpha, regRef('9902', 2).alpha]);
    await y.ev(() => { const w = document.querySelector('#xqbGrid [data-xqb-pane="1"] iframe').contentWindow; w.document.querySelector('#tvOvBar [data-ov="trend"]').click(); }); await y.spin(300);
    check('W5 右格按開關：看盤版面沒有跑掉、有記住', await y.ev(() => !document.getElementById('xqBoard').hidden && localStorage.getItem('tvOv') === '{"trend":0}'));
    check('W 沒有 pageerror（看盤版面）', !y.errors.length, y.errors); await y.ctx.close();
  });

  // ═════════ X：成交價跟天燈樓梯比，分三色（紅樓梯上面＝粉紅、藍樓梯下面＝深綠、其他＝原來的顏色） ═════════
  await sect('X', async () => {
    // 畫面上成交價那幾種顏色的線段（畫布座標）；want＝自己算：每一分鐘取 4 個點，線在那裡的價位 vs 那一分鐘的階
    const segs = (x) => x.ev(() => { const P = tvPal(), o = []; let pt = [], last = null; window.__draw().forEach((a) => { if (a[0] === 'beginPath') pt = []; else if (a[0] === 'moveTo') last = [a[1], a[2]]; else if (a[0] === 'lineTo'){ pt.push([last, [a[1], a[2]]]); last = [a[1], a[2]]; } else if (a[0] === 'stroke'){ const s = a[1] === P.px ? 0 : a[1] === P.pu ? 1 : a[1] === P.pd ? -1 : null; if (s !== null) pt.forEach((q) => o.push([s, q[0][0], q[0][1], q[1][0], q[1][1]])); } }); return { o, g: tvState.g, pal: [P.px, P.pu, P.pd] }; });
    const cmp = (r, S, st, dir, list, div) => {   // rows、第幾格、階、方向、要看哪幾根、除權息的比例
      const X = (s) => r.g.L + r.g.W * (s - r.g.za) / (r.g.zb - r.g.za), bad = [], n = { '1': 0, '0': 0, '-1': 0 };
      list.forEach((i) => [0.13, 0.37, 0.61, 0.88].forEach((f) => {
        const v = S[i].c + (S[i + 1].c - S[i].c) * f, L = st[i] === null ? null : st[i] / div, w = L === null || Math.abs(v - L) < 0.02 ? (L === null ? 0 : null) : dir[i] > 0 && v > L ? 1 : dir[i] < 0 && v < L ? -1 : 0; if (w === null) return;
        const px = X(S[i].x + f * (S[i + 1].x - S[i].x)), hit = r.o.filter((q) => q[3] > q[1] && px > q[1] + 0.02 && px < q[3] - 0.02).map((q) => q[0]); if (!hit.length) return; n[w]++; if (hit.some((h) => h !== w)) bad.push([i, f, w, hit.join()]);
      }));
      return { bad, n };
    };
    const seq = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
    // 沒成交的分鐘：畫面上的線是前後兩個有成交的點直接連起來（不是平的），照這樣算
    const lerp = (rows, real) => { const o = rows.map((b) => b.c); let p = -1; rows.forEach((b, i) => { if (!real.has(b.t)) return; if (p >= 0 && rows[p].day === b.day) for (let j = p + 1; j < i; j++) o[j] = rows[p].c + (b.c - rows[p].c) * (j - p) / (i - p); p = i; }); return o; };
    let all = { '1': 0, '0': 0, '-1': 0 };
    for (const code of ['9901', '9902']) for (const th of ['wh', 'dk']){
      const x = await openPage(browser, { w: 1100, h: 760, url: emb(code), ls: Object.assign({ tvOv: JSON.stringify({ stair: 1, th }) }, K1) }), rows = rowsOf(code, DAYS, 'm1'), R = truth(rows), a0 = rows.findIndex((b) => b.day === TODAY), lv = lerp(rows, new Set(await x.ev(() => tvDebug().bars.map((b) => b.ts)))), S = rows.map((b, i) => ({ c: b.day === TODAY ? lv[i] : b.c, x: b.m }));
      const r = await segs(x), c = cmp(r, S, R.stair, R.sdir, seq(a0, rows.length - 1), 1); Object.keys(all).forEach((k) => { all[k] += c.n[k]; });
      check('X1 ' + code + (th === 'wh' ? ' 白底' : ' 黑底') + '：每一分鐘的顏色跟自己算的一樣', !c.bad.length && c.n[1] + c.n[0] + c.n[-1] > 800, { n: c.n, bad: c.bad.slice(0, 5) });
      check('X1 ' + code + (th === 'wh' ? ' 白底' : ' 黑底') + '：三種顏色不一樣，整條線沒有斷', new Set(r.pal).size === 3 && (() => { const q = r.o.filter((s) => s[1] >= r.g.L - 1); return q.every((s, i) => !i || (Math.abs(s[1] - q[i - 1][3]) < 0.02 && Math.abs(s[2] - q[i - 1][4]) < 0.02)); })(), r.pal);
      if (th === 'wh'){ await x.shot('x_' + code); await setLs(x, { stair: 0, th }); const z = await segs(x); check('X2 ' + code + '：關掉天燈樓梯，成交價整條回到原來的顏色', z.o.length > 200 && z.o.every((s) => s[0] === 0), z.o.filter((s) => s[0]).length);
        await setLs(x, { stair: 1, th, wh: { px: '#112233', pu: '#445566', pd: '#778899' } }); const y = await segs(x); check('X3 ' + code + '：三個顏色都可以自己換，位置不變', y.pal.join() === '#112233,#445566,#778899' && JSON.stringify(y.o) === JSON.stringify(r.o), y.pal); }
      check('X 沒有 pageerror（' + code + th + '）', !x.errors.length, x.errors); await x.ctx.close();
    }
    check('X1 兩檔加起來三種顏色都有出現', all[1] > 50 && all[-1] > 50 && all[0] > 50, all);
    // 3日＋除權息：前兩天的線照原本的價位，樓梯也除回去再比
    { const x = await openPage(browser, { w: 1300, h: 760, url: emb('9908'), ls: Object.assign({ tvOv: JSON.stringify({ stair: 1, days: 3 }) }, K1) }), rows = rowsOf('9901', DAYS, 'm1'), R = truth(rows), d = await dump(x), r = await segs(x), day = DAYS.slice(-3);
      const k = await x.ev(() => tvOvDebug().k || 1);
      day.forEach((q, i) => { const a = rows.findIndex((b) => b.day === q), e = rows.length - 1 - rows.slice().reverse().findIndex((b) => b.day === q), kk = q === TODAY ? 1 : k, S = rows.map((b) => ({ c: b.c / kk, x: b.m + (i - 2) * 271 })), c = cmp(r, S, R.stair, R.sdir, seq(a, e), kk); check('X4 3日＋除權息，第 ' + (i + 1) + ' 天：顏色跟自己算的一樣', !c.bad.length && c.n[1] + c.n[0] + c.n[-1] > 200, { k, n: c.n, bad: c.bad.slice(0, 5), sl: d.sl.filter((v) => v !== null).slice(0, 2) }); });
      await x.shot('x_3day'); check('X 沒有 pageerror（3日）', !x.errors.length, x.errors); await x.ctx.close(); }
    // 盤中：報價比最後一根新，最後一小段也要有顏色、不會斷；「顏色」小視窗有這兩列
    { ST.cut = 150; const x = await openPage(browser, { w: 1100, h: 760, url: emb('9901'), time: TODAY + 'T11:30:20+08:00', ls: { tvOv: JSON.stringify({ stair: 1, th: 'wh' }) } }), rows = rowsOf('9901', DAYS), R = truth(rows), a0 = rows.findIndex((b) => b.day === TODAY), r = await segs(x), c = cmp(r, rows.map((b) => ({ c: b.c, x: b.m })), R.stair, R.sdir, seq(a0, rows.length - 2), 1);
      check('X5 盤中：到現在為止的顏色跟自己算的一樣', !c.bad.length && c.n[1] + c.n[0] + c.n[-1] > 300, { n: c.n, bad: c.bad.slice(0, 5) });
      await x.page.click('#tvOvBar [data-ov-pop="col"]'); await x.spin(300); const t = await x.ev(() => [...document.querySelectorAll('#tvOvPop label.r')].slice(0, 3).map((e) => [e.querySelector('.n').textContent, e.querySelector('input').value]));
      check('X6 「顏色」裡有：成交價、在紅樓梯上面、在藍樓梯下面', t[0][0] === '成交價' && /紅樓梯上面/.test(t[1][0]) && /藍樓梯下面/.test(t[2][0]) && t[1][1] === '#ec4899' && t[2][1] === '#14703a', t); await x.shot('x_pop');
      check('X 沒有 pageerror（盤中）', !x.errors.length, x.errors); await x.ctx.close(); ST.cut = 999; }
  });

  // ═════════ M：手機、平板，圖層全關 ═════════
  await sect('M', async () => {
    const FX = path.join(__dirname, 'fixtures', 'trend_touch_draw.json'), upd = process.env.UPDATE === '1', old = fs.existsSync(FX) ? JSON.parse(fs.readFileSync(FX, 'utf8')) : {}, now = {};
    const h8 = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 6), box = (w, h) => '#tvCvWrap{position:fixed!important;left:0!important;top:0!important;width:' + w + 'px!important;height:' + h + 'px!important;flex:none!important;}';
    const ls = { tvOv: JSON.stringify(ALLOFF) }, iph = devices['iPhone 13'], ipd = devices['iPad Pro 11'], ipl = devices['iPad Pro 11 landscape'];
    for (const [k, o] of [['手機收盤', { device: iph, url: emb('9901', '&mobile=1'), css: box(380, 420) }], ['手機盤中', { device: iph, url: emb('9901', '&mobile=1'), css: box(380, 420), cut: 110, time: TODAY + 'T10:50:30+08:00' }], ['手機加權', { device: iph, url: emb('IDX_TAIEX', '&mobile=1'), css: box(380, 420) }], ['平板直', { device: ipd, url: emb('9902'), css: box(480, 520) }], ['平板橫盤中', { device: ipl, url: emb('9902'), css: box(560, 460), cut: 200, time: TODAY + 'T12:20:30+08:00' }]]){
      ST.cut = o.cut === undefined ? 999 : o.cut; Object.keys(reqs).forEach((q) => delete reqs[q]);
      const x = await openPage(browser, Object.assign({ ls, fixText: true }, o)), all = [];
      const snap = async () => all.push(...(await x.ev(() => window.__draw())).map((q) => JSON.stringify(q)), '#');
      await x.ev(() => { tvState.zoom = null; tvState.hover = null; }); await snap();
      await x.ev(() => { const g = tvState.g; tvState.hover = { x: g.L + g.W * 0.35, y: g.T + g.H * 0.4, touch: true }; }); await snap();
      await x.ev(() => { tvState.hover = null; tvState.zoom = { a: 30, b: 120 }; }); await snap(); await x.ev(() => { tvState.zoom = null; });
      now[k] = { n: all.length, ops: all.map(h8).join('') };
      const st = await x.ev(() => ({ fit: chartPcFit(), bar: !!document.getElementById('tvOvBar'), pop: !!document.getElementById('tvOvPop'), ov: typeof tvOvDebug === 'function' ? tvOvDebug() : null, wh: document.getElementById('tvRoot').classList.contains('tv-wh'), note: document.getElementById('tvNote').textContent, cv: [document.getElementById('tvCvWrap').clientWidth, document.getElementById('tvCvWrap').clientHeight] }));
      check('M ' + k + '：圖層全關＝開關還在、沒有疊圖、沒有去要 1 分K 的前幾天、底色不變', !st.fit && st.bar && !st.pop && !st.ov && !st.wh && !/疊圖|大龍門|迴歸/.test(st.note) && !Object.keys(reqs).some((q) => /bars1mrange/.test(q)) && !x.errors.length, [st, reqs, x.errors]);
      if (!upd){ const a = old[k], b = now[k]; let i = 0; if (a) while (i < b.n && a.ops.slice(i * 6, i * 6 + 6) === b.ops.slice(i * 6, i * 6 + 6)) i++; check('M ' + k + '：每一筆繪圖指令跟加疊圖以前一樣（' + b.n + ' 筆）', !!a && a.n === b.n && a.ops === b.ops, a ? { n: [a.n, b.n], first: i, op: all[i], cv: st.cv } : '沒有存過 ' + k); }
      await x.ctx.close();
    }
    if (upd){ fs.writeFileSync(FX, JSON.stringify(now, null, 1) + '\n'); console.log('已寫 ' + FX); }
  });

  // ═════════ H：手機、iPad 的疊圖（2026-12-31） ═════════
  await sect('H', async () => {
    const dv = (n) => Object.assign({}, devices[n], { defaultBrowserType: undefined }), REG = () => !!tvOvDebug() && !!tvOvDebug().r && !!tvOvDebug().r.reg, noNew = () => !hits(/bars1mrange|fresh=1|hub\//), pull = () => JSON.stringify(Object.keys(reqs).filter((q) => /bars|force/.test(q)).sort().map((q) => [q, reqs[q]]));   // 底下的 K 線圖、小 K 線自己本來就會抓的不算：跟圖層全關時比
    const off = {}; for (const [k, dev, u] of [['iPhone', 'iPhone 13', '&mobile=1'], ['iPad', 'iPad Pro 11', '']]){ Object.keys(reqs).forEach((q) => delete reqs[q]); const x = await openPage(browser, { device: dv(dev), url: emb('9901', u), ls: { tvOv: JSON.stringify(ALLOFF) } }); await x.spin(6000); off[k] = pull(); check('H0 ' + k + '：圖層全關＝不算', await x.ev(() => tvOvDebug() === null)); await x.ctx.close(); }
    // 圖上的東西：迴歸通道三條線兩頭的高度、有沒有超出去、開關每一顆的大小
    const lines = (x) => x.ev(() => { const P = tvPal(), o = []; let p = []; window.__draw().forEach((a) => { if (a[0] === 'beginPath') p = []; else if (a[0] === 'moveTo' || a[0] === 'lineTo') p.push([a[1], a[2]]); else if (a[0] === 'stroke' && a[1] === P.reg) o.push(p); }); return { o, g: tvState.g, ref: tvDebug().ref.v }; });
    const ui = (x) => x.ev(() => { const R = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, bar = document.getElementById('tvOvBar'), B = [...bar.querySelectorAll('button, select')].filter((e) => e.getClientRects().length), b = B.map(R); let gap = 99; const it = [...bar.querySelectorAll('[data-ov-i]')].filter((e) => e.getClientRects().length).map(R); it.forEach((p, i) => it.forEach((q, j) => { if (j <= i) return; if (q.y < p.b - 2 && p.y < q.b - 2) gap = Math.min(gap, Math.max(q.x - p.r, p.x - q.r)); })); return { hidden: bar.hidden, bar: R(bar), items: [...bar.querySelectorAll('[data-ov-i]')].filter((e) => e.getClientRects().length).map((e) => e.dataset.ovI), minH: Math.min(...b.map((q) => q.h)), rows: new Set(b.map((q) => Math.round(q.y / 8))).size, gap, right: Math.max(...b.map((q) => q.r)), fs: [...bar.querySelectorAll('select')].filter((e) => e.getClientRects().length).map((e) => parseFloat(getComputedStyle(e).fontSize)), sw: [document.documentElement.scrollWidth, innerWidth], cv: R(document.getElementById('tvCanvas')), vh: innerHeight, draw: !!(document.getElementById('tvDrawBtn') && document.getElementById('tvDrawBtn').getClientRects().length), rst: !!document.querySelector('#tvdRst') }; });
    const regOk = (d, c, n) => { const w = regRef(c, n); return !!d.reg && d.reg.k === 2 && near(d.reg.alpha, w.alpha, 1e-6) && near(d.reg.beta, w.beta, 1e-9) && near(d.reg.sd, w.sd, 1e-6); };
    const drawn = (l, c, n) => { const w = regRef(c, n), Y = (p) => l.g.T + l.g.H * (l.ref * 1.1 - p) / (l.ref * 0.2), want = [0, 2, -2].map((k) => [Y(w.alpha + k * w.sd), Y(w.alpha + w.beta * 270 + k * w.sd)]), got = l.o.filter((q) => q.length === 2); return want.every((v) => got.some((q) => near(q[0][1], v[0], 0.6) && near(q[1][1], v[1], 0.6))); };
    for (const [nm, dev, port] of [['iPhone 直', 'iPhone 13', 1], ['iPhone 橫', 'iPhone 13 landscape', 0], ['iPad 直', 'iPad Pro 11', 0], ['iPad 橫', 'iPad Pro 11 landscape', 0]]){
      const ph = /iPhone/.test(nm); Object.keys(reqs).forEach((q) => delete reqs[q]); urls.length = 0;
      const x = await openPage(browser, { device: dv(dev), url: emb('9901', ph ? '&mobile=1' : ''), ls: nm === 'iPhone 橫' ? { tvOv: JSON.stringify({ stair: 1 }) } : {} }); await x.until(REG); await x.spin(6000); const pl = pull(), d = await dump(x), u = await ui(x), l = await lines(x);
      check('H1 ' + nm + '：一打開就有開關那一排，迴歸通道（前 2 日）上軌、中線、下軌跟自己算的一樣，也畫在對的高度', !u.hidden && u.items.includes('reg') && u.items.includes('days') && regOk(d, '9901', 2) && drawn(l, '9901', 2), { u, reg: d.reg, w: regRef('9901', 2), l: l.o.map((q) => q.slice(0, 2)) });
      check('H1 ' + nm + '：多空趨勢、天燈樓梯、★跟自己算的一樣（跟電腦同一套）', sameAll(d, truth(rowsOf('9901', DAYS))));
      check('H2 ' + nm + '：每顆鈕至少 34 高、有間距、下拉 16px、沒有超出畫面、不會橫向捲動；沒有畫線、重設', u.minH >= 33.5 && u.gap >= 4 && u.fs.every((v) => v >= 16) && u.right <= u.sw[1] + 0.5 && u.sw[0] <= u.sw[1] && !u.draw && !u.rst, u);
      if (port) check('H2 ' + nm + '：只有一排，放「當日｜3日」「迴歸通道」「天燈樓梯」「圖層」，不超過 40px', u.rows === 1 && u.items.join() === 'days,reg,stair,more' && u.bar.h <= 40.5, u);
      const cfg0 = await x.ev(() => { const c = tvOvCfg(); return TV_OV_ITEMS.filter((t) => c[t[0]]).map((t) => t[0]).sort().join(); });
      if (nm !== 'iPhone 橫') check('H3 ' + nm + '：內定開哪幾種', cfg0 === (ph ? 'hl,reg,stair,trend' : 'base,gate,hl,reg,sig,trend'), cfg0);
      const got = {}; for (const n of [1, 3]){ await x.page.selectOption('#tvOvBar [data-ov-sel="regN"]', String(n)); await x.spin(400); const q = await dump(x), z = await lines(x); got[n] = regOk(q, '9901', n) && drawn(z, '9901', n); } check('H3 ' + nm + '：上面的下拉換前 1 日、前 3 日，通道跟著換', got[1] && got[3], got); await x.page.selectOption('#tvOvBar [data-ov-sel="regN"]', '2'); await x.spin(300);
      // 點一下圖：說明框寫那一分鐘的上軌、下軌
      const g = (await lines(x)).g, box = u.cv, at = { x: box.x + g.L + g.W * 0.4, y: box.y + g.T + g.H * 0.5 }; await x.page.touchscreen.tap(at.x, at.y); await x.spin(200); const tip = await x.ev(() => { const t = document.getElementById('tvTip'), r = t.getBoundingClientRect(); return { h: t.hidden, s: t.innerText, x: r.left, r: r.right, y: r.top, b: r.bottom, w: innerWidth, vh: innerHeight }; }), m = (/(\d\d):(\d\d)/.exec(tip.s) || []).slice(1).map(Number), w2 = regRef('9901', 2), mid = w2.alpha + w2.beta * ((m[0] - 9) * 60 + m[1]), up = (mid + 2 * w2.sd).toFixed(1), dn = (mid - 2 * w2.sd).toFixed(1), n2 = (/上軌\s*([\d.]+)\s*下軌\s*([\d.]+)/.exec(tip.s) || []).slice(1);
      check('H4 ' + nm + '：點一下圖，說明框寫那一分鐘的上軌、下軌（自己算 ' + up + '／' + dn + '），框沒有跑出畫面', !tip.h && n2.length === 2 && near(+n2[0], +up, 0.11) && near(+n2[1], +dn, 0.11) && tip.x >= 0 && tip.r <= tip.w + 0.5 && tip.y >= 0 && tip.b <= tip.vh + 0.5, { tip, up, dn });
      await x.ev(() => { tvState.hover = null; tvDraw(); });
      if (nm === 'iPad 直'){   // 副圖：手指點一下也讀得到那一分鐘，停 2 秒就收掉
        const sr = await x.ev(() => { const r = document.querySelector('#tvSubs .tv-sub-c'); if (!r) return null; const q = r.getBoundingClientRect(); return [q.left, q.top, q.width, q.height]; }), hv = () => x.ev(() => [!!tvState.hover, !document.getElementById('tvTip').hidden, tvState.hover && Math.round(tvState.hover.x)]); let a1 = null, a2 = null;
        if (sr){ await x.page.touchscreen.tap(sr[0] + sr[2] * 0.6, sr[1] + sr[3] / 2); await x.spin(250); a1 = await hv(); await x.spin(2600); a2 = await hv(); }
        check('H4 iPad 直：手指點下面的副圖，走勢圖同一分鐘出十字線、說明框，2 秒後收掉', !!sr && a1[0] && a1[1] && near(a1[2], sr[2] * 0.6, 2) && !a2[0] && !a2[1], [sr, a1, a2]);
      }
      if (port){   // 手機是上下排：下面那行小字不可以寫「右邊」
        await x.ev((d) => tvdSet(d), DAYS[3]); await x.spin(1500); const nt = await x.ev(() => [document.getElementById('tvRoot').dataset.lay, document.getElementById('tvNote').textContent]); check('H4 iPhone 直：看以前的日子，小字寫「下面的五檔」，不是右邊', nt[0] === 'tv-S' && /下面的五檔、小 K 線還是現在的/.test(nt[1]) && !/右邊|右下/.test(nt[1]), nt); await x.ev(() => tvdSet('')); await x.spin(1200);
      }
      // 圖層視窗
      await x.page.tap('#tvOvMore'); await x.spin(300); const pop = await x.ev(() => { const e = document.getElementById('tvOvPop'), r = e.getBoundingClientRect(), rows = [...e.querySelectorAll('.r')].filter((q) => q.getClientRects().length).map((q) => q.getBoundingClientRect().height), X = e.querySelector('[data-ov-x]').getBoundingClientRect(); e.scrollTop = 1e5; const st = e.scrollTop, over = e.scrollHeight - e.clientHeight, fr = e.querySelector('.f').getBoundingClientRect(); e.scrollTop = 0; return { h: e.hidden, x: r.left, r: r.right, y: r.top, b: r.bottom, w: innerWidth, vh: innerHeight, minRow: Math.min(...rows), n: e.querySelectorAll('[data-ov]').length, X: [X.width, X.height, X.right], st, over, last: fr.bottom <= r.bottom + 1, wide: e.scrollWidth - e.clientWidth, day: !!e.querySelector('[data-tvd-day]') && e.querySelector('[data-tvd-day]').options.length }; });
      check('H5 ' + nm + '：「圖層 ▾」整塊在畫面裡、可以捲到最後一行、每一列好按、九種都有、有 ✕、可以選哪一天', !pop.h && pop.x >= -0.5 && pop.r <= pop.w + 0.5 && pop.y >= 0 && pop.b <= pop.vh + 0.5 && pop.minRow >= (ph ? 43.5 : 33.5) && pop.n === 9 && pop.X[0] >= 33.5 && pop.X[1] >= 33.5 && pop.last && pop.wide <= 1 && (pop.over < 2 || pop.st >= pop.over - 1) && pop.day > 1, pop);
      const bad = [], sig = () => x.ev(() => { tvDraw(); return window.__hash(); }), h0 = await sig(); for (const k of ['trend', 'gate', 'sig', 'base', 'reg', 'hl', 'stair', 'cdp', 'nd']){ const b = '#tvOvPop [data-ov="' + k + '"]', v0 = await x.ev((k) => tvOvCfg()[k], k); await x.page.tap(b); await x.spin(150); const v1 = await x.ev((k) => [tvOvCfg()[k], JSON.parse(localStorage.getItem('tvOv') || '{}')[k], document.querySelector('#tvOvPop [data-ov="' + k + '"]').getAttribute('aria-pressed') === 'true'], k), h1 = await sig(); await x.page.tap(b); await x.spin(150); const h2 = await sig(); if (!!v1[0] === !!v0 || !!v1[1] === !!v0 || v1[2] === !!v0 || h1 === h0 || h2 !== h0) bad.push([k, v0, v1, h1 === h0, h2 === h0]); }
      check('H5 ' + nm + '：九種圖層每一種按了馬上畫（或拿掉）、有記住、再按回來跟原本一樣', !bad.length, bad);
      await x.page.tap('#tvOvPop [data-ov-x]'); await x.spin(100); check('H5 ' + nm + '：按 ✕ 關掉', await x.ev(() => document.getElementById('tvOvPop').hidden)); await x.shot('h_' + dev.replace(/ /g, ''));
      // 3日
      await x.page.tap('#tvOvBar [data-ov-days="3"]'); await x.spin(500); const q3 = await dump(x), tx = await x.ev(() => window.__draw().filter((q) => q[0] === 'fillText').map((q) => q[1])), z3 = (await lines(x)).o.length; check('H6 ' + nm + '：按「3日」接前兩天，寫三天的日期，通道還是同一條', q3.days.slice(-3).map((q) => q.day).join() === DAYS.slice(2).join() && ['12/14', '12/15', '12/16'].every((s) => tx.includes(s)) && regOk(q3, '9901', 2) && z3 >= 3 && near(q3.g.zb - q3.g.za, 812, 2), { days: q3.days, tx: tx.filter((s) => /\//.test(s)), g: q3.g, z3 }); await x.shot('h_' + dev.replace(/ /g, '') + '_3day');
      // 記住：關掉再打開
      await x.page.selectOption('#tvOvBar [data-ov-sel="regN"]', '3'); await x.spin(200); await x.page.reload({ waitUntil: 'domcontentloaded' }); await x.until(() => typeof tvOn === 'function' && tvOn() && !!tvDebug() && tvDebug().bars.length > 0 && !!tvOvDebug() && !!tvOvDebug().r && !!tvOvDebug().r.reg); await x.spin(1200); const r3 = await dump(x); check('H7 ' + nm + '：重新打開，3日、前 3 日都記得', regOk(r3, '9901', 3) && await x.ev(() => tvOvCfg().days === 3 && String(tvOvCfg().regN) === '3' && document.querySelector('#tvOvBar [data-ov-days="3"]').getAttribute('aria-pressed') === 'true'), r3.reg);
      // 換股票、沒有前幾天的
      await x.ev(() => openStockChart('9902', '測試乙', 'trend')); await x.until(() => tvDebug() && tvDebug().code === '9902' && tvOvDebug() && tvOvDebug().r && tvOvDebug().a0 > 0); await x.spin(1200); const c2 = await dump(x); check('H7 ' + nm + '：換股票，通道換成那一檔的', regOk(c2, '9902', 3), [c2.reg, regRef('9902', 3)]);
      await x.ev(() => openStockChart('9903', '測試新', 'trend')); await x.until(() => tvDebug() && tvDebug().code === '9903' && tvDebug().bars.length > 0 && tvOvDebug().st === 'none'); await x.spin(1000); const c3 = await dump(x); check('H7 ' + nm + '：剛上市、沒有前幾天的，不留上一檔的通道，圖下面寫原因', !c3.reg && c3.a0 === 0 && /還沒有|沒有前|剛上市/.test(c3.note), c3.note);
      check('H8 ' + nm + '：開著疊圖跟圖層全關打的請求一模一樣（沒有多要前幾天的）、沒有程式錯誤', pl === off[nm.split(' ')[0]] && noNew() && !x.errors.length, [pl, off, urls.filter((q) => /bars1mrange|fresh=1|hub/.test(q)), x.errors]); await x.ctx.close();
    }
    {   // 底下的 K 線圖和走勢圖下面的副圖同時要主力進出（把回應扣住，兩邊一定同時在等）：共用一份，只問一次
      urls.length = 0; ST.hold = /force5range/; const x = await openPage(browser, { device: dv('iPad Pro 11'), url: emb('9901') }), w = await x.ev(() => tvSubF.get('9901') && tvSubF.get('9901').st), n = hits(/force5range\/9901/); release(); await x.until(() => tvSubF.get('9901').st !== 'load'); await x.spin(1500);
      check('H8 iPad：副圖和底下的 K 線圖同時要主力進出，只問一次', w === 'load' && n === 1 && hits(/force5range\/9901/) === 1 && !x.errors.length, [w, n, hits(/force5range\/9901/), x.errors]); await x.ctx.close();
      urls.length = 0; ST.stall = /force5range\/9902/; const y = await openPage(browser, { device: dv('iPad Pro 11'), url: emb('9902') }), n1 = hits(/force5range\/9902/); await y.page.clock.runFor(70000);
      await y.ev(() => { window.__fr = ''; fetchMainForceRange('/api/force5range/9902').then(() => { window.__fr = 'ok'; }); }); const back = await y.until(() => window.__fr === 'ok', null, 3000);
      check('H8 iPad：主力進出那一份卡住不動，過了一分多鐘再要會重新問，不會一直拿到卡住的那份', !ST.stall && n1 === 1 && back && hits(/force5range\/9902/) === 2 && !y.errors.length, [n1, back, hits(/force5range\/9902/), y.errors]); ST.stall = null; await y.ctx.close();
    }
    // 小一點的手機（iPhone SE）：「圖層 ▾」每一列的字不可以擠成直的、下拉不可以跑到畫面外面；手機不放副圖，就不要列「下面的副圖」。iPad 有副圖，要列
    for (const [nm, dev, vp, ph] of [['iPhone SE', 'iPhone SE (3rd gen)', null, 1], ['320 寬的手機', 'iPhone SE (3rd gen)', { width: 320, height: 568 }, 1], ['iPad mini', 'iPad Mini', null, 0]]){
      const x = await openPage(browser, { device: Object.assign(dv(dev), vp ? { viewport: vp } : {}), url: emb('9901', ph ? '&mobile=1' : '') }); await x.until(REG); await x.spin(800); await x.page.tap('#tvOvMore'); await x.spin(300);
      const q = await x.ev(() => { const e = document.getElementById('tvOvPop'), p = e.getBoundingClientRect(), bad = [...e.querySelectorAll('button, select, .n')].filter((b) => b.getClientRects().length).map((b) => [b.textContent.slice(0, 8), b.getBoundingClientRect(), b.classList.contains('n')]).filter((a) => a[1].left < p.left || a[1].right > p.right + 0.5 || a[1].right > innerWidth + 0.5 || (a[2] && a[1].height > 30)).map((a) => [a[0], Math.round(a[1].left), Math.round(a[1].right), Math.round(a[1].height)]); return { bad, wide: e.scrollWidth - e.clientWidth, sub: e.querySelectorAll('[data-ov-sel="sub"], [data-ov-sel="sub2"]').length }; });
      check('H5 ' + nm + '：「圖層 ▾」每一列都放得下、字沒有擠成直的；' + (ph ? '手機不放副圖，沒有列「下面的副圖」' : '有「下面的副圖」'), !q.bad.length && q.wide <= 1 && q.sub === (ph ? 0 : 2), q); await x.shot('h_pop_' + nm.replace(/ /g, '')); await x.ctx.close();
    }
    // 手機看盤版面：小格子不放開關、圖層照畫；放大以後有開關
    urls.length = 0; Object.keys(reqs).forEach((q) => delete reqs[q]);
    const y = await openPage(browser, { device: dv('iPhone 13'), url: '/', raw: true, ls: { guideSeen: '1' } }), sel = '#xqbGrid [data-xqb-pane="0"] iframe';
    await y.until(() => typeof openXqBoard === 'function'); await y.ev(() => openXqBoard()); await y.spin(600); await y.ev(() => { xqb.link21 = false; xqb.layout = '2x1'; xqb.panes = ['9901', '9902', '9901', '9902', '9901', '9902'].map((c, i) => ({ code: c, name: '測試', tf: i ? 'm5' : 'trend' })); xqbSave(); xqbRenderGrid(); });
    const inn = (f, a) => y.ev(([s, f, a]) => { const w = document.querySelector(s).contentWindow; return w.eval('(' + f + ')')(a); }, [sel, String(f), a]), rdy = () => y.until((s) => { const w = document.querySelector(s).contentWindow; return typeof w.tvOn === 'function' && w.tvOn() && !!w.tvOvDebug() && !!w.tvOvDebug().r && !!w.tvOvDebug().r.reg; }, sel, 25000);
    const look = () => inn(() => { const b = document.getElementById('tvOvBar'), r = tvOvDebug().r.reg, v = b.getClientRects().length ? b.getBoundingClientRect() : null, P = tvPal(); const n = window.__draw().filter((a) => a[0] === 'stroke' && a[1] === P.reg).length; return { bar: !!v, bh: v && v.height, r: v && v.right, n, reg: r, note: document.getElementById('tvNote').getClientRects().length && document.getElementById('tvNote').textContent, sw: [document.documentElement.scrollWidth, innerWidth, innerHeight], cv: document.getElementById('tvCanvas').getBoundingClientRect().height }; });
    const ok0 = await rdy(); await y.spin(1200); const s0 = await look(); check('H9 手機看盤版面小格子：放不下就不放開關，迴歸通道照畫、數字一樣', ok0 && !s0.bar && s0.n >= 3 && regOk({ reg: s0.reg }, '9901', 2) && s0.sw[0] <= s0.sw[1], s0);
    const head = () => inn(() => { const h = document.getElementById('tvHead'), r = h.getBoundingClientRect(), R = r.right - parseFloat(getComputedStyle(h).paddingRight), v = [...h.children].filter((e) => e.getClientRects().length && e.getBoundingClientRect().width > 1); return { px: h.querySelector('.tv-hp').textContent, cut: v.filter((e) => e.getBoundingClientRect().right > R + 0.5).map((e) => e.textContent), all: v.map((e) => e.textContent), w: Math.round(r.width) }; }), h0 = await head(); check('H9 小格子：標題那行的價位、漲跌、漲跌%都寫完整，沒有切成「20…」', !h0.cut.length && h0.all.includes(h0.px) && h0.all.some((t) => /%$/.test(t)), h0);
    await y.ev(() => document.querySelector('[data-xqb-max="0"]').click()); await y.spin(1500); const s1 = await look(); check('H9 按「放大」：開關出來了，沒有超出畫面', s1.bar && s1.bh <= 41 && s1.r <= s1.sw[1] + 0.5 && s1.sw[0] <= s1.sw[1] && s1.n >= 3, s1); await y.shot('h_board_max');
    await y.ev(() => document.querySelector('[data-xqb-dir="0"]').click()); await y.spin(1500); const s2 = await look(); check('H9 再按「橫向」：開關還在，通道一樣', s2.bar && s2.r <= s2.sw[1] + 0.5 && s2.n >= 3 && regOk({ reg: s2.reg }, '9901', 2), s2); await y.shot('h_board_land');
    check('H9 看盤版面：走勢圖那一格沒有去要 1 分K 的前幾天（別格的 K 線圖自己會補，不算）、沒有程式錯誤', !hits(/bars1mrange\/9901|fresh=1|hub\//) && !y.errors.length, [urls.filter((q) => /bars1mrange|fresh=1|hub/.test(q)), y.errors]); await y.ctx.close();
    // 2026-12-31 手機、iPad 右上角的鈕不可以蓋住字：全螢幕、橫向的「✕ 還原」，看盤版面左上報價的「⛶ 放大」，2×1 週期列最右邊的「走勢」
    for (const [nm, dev, b] of [['iPhone SE 全螢幕', 'iPhone SE (3rd gen)', '#msFullTop'], ['iPhone 全螢幕', 'iPhone 13', '#msFullTop'], ['iPhone 橫向', 'iPhone 13', '#msLandBtn']]){
      const z = await openPage(browser, { device: dv(dev), url: '/', raw: true, ls: { guideSeen: '1' } }); await z.until(() => typeof mShell !== 'undefined' && mShell.on && mShell.built); await z.ev(() => mOpenStock('9901', '測試甲', 'mtrend'));
      await z.until(() => { const w = document.getElementById('msFrame').contentWindow; return typeof w.tvOn === 'function' && w.tvOn() && !!w.tvDebug() && w.tvDebug().bars.length > 0; }); await z.spin(1000); await z.page.tap(b); await z.spin(1000);
      const q = await z.ev(() => { const X = document.getElementById('msLandX'), d = document.getElementById('msFrame').contentDocument, L = X.offsetLeft, B = X.offsetTop + X.offsetHeight; const v = [...d.querySelectorAll('#tvHead > span')].filter((e) => e.getClientRects().length && e.textContent.trim()).map((e) => { const r = e.getBoundingClientRect(); return [e.textContent.trim(), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; }), h = d.getElementById('tvHead').getBoundingClientRect(); return { L: L, B: B, v: v, h: [Math.round(h.top), Math.round(h.bottom)] }; });
      check('H10 ' + nm + '：「✕ 還原」沒有蓋住標題那行（價位、漲跌、漲跌%、總量都看得到）', q.L > 100 && q.v.length >= 5 && q.v.some((e) => /%/.test(e[0])) && q.v.some((e) => /總量/.test(e[0])) && q.v.every((e) => e[1] <= q.L && e[3] <= q.h[1] + 1), q); await z.shot('h_x_' + nm.replace(/ /g, '')); await z.ctx.close();
    }
    for (const [nm, dev, ph] of [['iPhone', 'iPhone 13', 1], ['iPad 直', 'iPad Pro 11', 0], ['iPad 橫', 'iPad Pro 11 landscape', 0], ['iPad mini 橫', 'iPad Mini landscape', 0]]){
      const z = await openPage(browser, { device: dv(dev), url: '/', raw: true, ls: { guideSeen: '1' } }); await z.until(() => typeof openXqBoard === 'function'); await z.ev(() => openXqBoard()); await z.spin(500); await z.ev(() => { xqb.link21 = false; xqb.layout = '2x1'; xqb.panes = ['9901', '9902', '9901', '9902', '9901', '9902'].map((c, i) => ({ code: c, name: '測試', tf: i === 1 ? 'trend' : 'm5', kver: 'wen' })); xqbSave(); xqbRenderGrid(); });
      await z.until(() => { const w = document.querySelector('#xqbGrid [data-xqb-pane="1"] iframe').contentWindow; return typeof w.tvOn === 'function' && w.tvOn() && !!w.tvDebug() && w.tvDebug().bars.length > 0 && !!document.querySelector('.xqb-q-head'); }); await z.spin(900);
      const q = await z.ev(() => { const H = document.querySelector('#xqbQuote .xqb-q-head'), h = H.getBoundingClientRect(), Z = document.getElementById('xqbZq').getBoundingClientRect(), on = [...H.children].filter((e) => e.textContent.trim() && e.getBoundingClientRect().top < h.bottom - 1).map((e) => [e.textContent, Math.round(e.getBoundingClientRect().right), Math.round(e.getBoundingClientRect().bottom)]);
        const tab = [0, 1].map((i) => { const w = document.querySelector('#xqbGrid [data-xqb-pane="' + i + '"] iframe').contentWindow, t = w.document.getElementById('cmTvTab'); return t && t.getClientRects().length ? [Math.round(t.getBoundingClientRect().right), w.innerWidth] : null; }); return { on: on, z: Math.round(Z.left), b: Math.round(h.bottom), tab: tab }; });
      check('H10 看盤版面 ' + nm + '：左上報價沒有被「⛶ 放大」蓋住，放不下的整個不寫' + (ph ? '' : '；2×1 兩格的「走勢」都整顆看得到'), q.on.length >= 1 && q.on.every((e) => e[1] <= q.z && e[2] <= q.b + 1) && (ph || q.tab.every((t) => t && t[0] <= t[1])), q); await z.shot('h_q_' + nm.replace(/ /g, ''));
      const dr = await z.ev(async () => { const said = []; const o = window.showToast; window.showToast = (t) => { said.push(t); return o.apply(null, arguments); }; const n0 = document.querySelectorAll('.xq-ctx, #xqCtx').length; document.querySelector('[data-xqb-draw="1"]').click(); await new Promise((r) => setTimeout(r, 150)); return said; });
      check('H10 看盤版面 ' + nm + '：走勢圖那一格按 ✏，說明要先切回 K 線圖（畫了也看不到）', dr.length === 1 && /先切回 K 線圖/.test(dr[0]) && !z.errors.length, [dr, z.errors]); await z.ctx.close();
    }
  });

  await browser.close(); server.close();
  const bad = results.filter((r) => !r).length;
  console.log((bad ? '有 ' + bad + ' 項沒過' : '全部通過') + '（' + results.length + ' 項，' + Math.round((Date.now() - t00) / 1000) + ' 秒）');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
