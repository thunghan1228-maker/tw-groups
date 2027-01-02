// 走勢圖補其他國際指數（日經、韓國、恒生、道瓊、那斯達克、費半、美債殖利率、五個國際期貨）本機檢查（2027-01-01 使用者）。
// 不連線上：本機小伺服器，K 棒、報價全部是編的（隨機走勢，不是真的行情）；時鐘固定。時段、昨收、第幾分鐘用這支自己另外寫的表和算法核對，不從頁面抄。
// 跑法：node build/assemble.js && node scripts/trend_world_check.js      只跑其中幾段：PART=A,U node scripts/trend_world_check.js      留截圖：SHOTS=/某個資料夾
//   A 亞洲現貨（日經午休、韓國有量、恒生半天盤）  U 美股三個（跨半夜同一盤、夏令、沒有量）  T 美債殖利率（3 位小數、前後自己記的）  F 期貨（補前段 5 分K、昨結、夜盤＋日盤、週末）
//   D 3 日、選日期、迴歸通道、小 K 線、縮放拖曳、畫線、字級  B 看盤版面 2×1 右格、多檔走勢搜尋  P 手機走勢鈕  S SOXX、台指期、加權沒變  W Worker 美債的昨收和小數  E 複查補的（換夏令那兩天的 3 日、窄格子、日經期 15:00 那一筆）
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const PART = String(process.env.PART || process.env.SECT || 'A,U,T,F,D,B,P,S,W,E').split(',').map((s) => s.trim()), SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 1100))); }
const near = (a, b, e) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= (e || 1e-6), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const MIN = 60000, at = (d, hm) => Date.parse(d + 'T' + hm + ':00+08:00'), dayPlus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// ───────── 假資料：每個市場一份 [交易日, 開始那一刻（台北）, 幾分鐘] ─────────
const lcg = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
function gen(seed, p0, amp, segs, vol, dec){   // → 1 分K（.d＝哪個交易日，只給這支自己用，不送出去）
  const rnd = lcg(seed), R = dec === 3 ? r3 : r2, out = []; let p = p0;
  segs.forEach((s) => { for (let i = 0; i < s[3]; i++){ const c = R(p + (rnd() - 0.5) * amp); out.push({ d: s[0], ts: at(s[1], s[2]) + i * MIN, open: p, high: R(Math.max(p, c) + amp * 0.1), low: R(Math.min(p, c) - amp * 0.1), close: c, volume: vol ? Math.round(vol * (0.5 + rnd())) : 0 }); p = c; } });
  return out;
}
const send = (a) => a.map((b) => { const o = Object.assign({}, b); delete o.d; return o; });
const agg = (a, min) => { const o = [], w = min * MIN; a.forEach((b) => { const k = Math.floor(b.ts / w) * w, L = o[o.length - 1]; if (L && L.ts === k){ L.high = Math.max(L.high, b.high); L.low = Math.min(L.low, b.low); L.close = b.close; L.volume += b.volume; } else o.push(Object.assign({}, b, { ts: k })); }); return o; };
function dailyOf(a, skip){   // 日K：每個交易日一根；skip＝最後那天不給（盤中還沒進日K）
  const m = new Map(); a.forEach((b) => { const L = m.get(b.d); if (!L) m.set(b.d, { ts: b.d + 'T00:00:00+00:00', open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }); else { L.high = Math.max(L.high, b.high); L.low = Math.min(L.low, b.low); L.close = b.close; L.volume += b.volume; } });
  const v = [...m.values()], f = [], d0 = v[0]; let t = Date.parse(String(d0.ts).slice(0, 10) + 'T00:00:00Z'), p = d0.open;
  while (f.length < 90){ t -= 864e5; const w = new Date(t).getUTCDay(); if (w && w < 6){ const o = r2(p * 0.999); f.unshift({ ts: new Date(t).toISOString().slice(0, 10) + 'T00:00:00+00:00', open: o, high: r2(Math.max(o, p) * 1.003), low: r2(Math.min(o, p) * 0.997), close: p, volume: v[0].volume }); p = o; } }
  return f.concat(skip ? v.slice(0, -1) : v);
}
const WK = ['2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];   // 五、一、二、三、四
const SET = {};   // id → { m1, m5, d1 }；每一段自己放
const put = (id, a, o) => { o = o || {}; SET[id] = { raw: a, m1: send(a).slice(o.from || 0), m5: agg(send(a), 5), d1: dailyOf(a, o.skip) }; if (o.ref) ['m1', 'm5'].forEach((k) => SET[id][k].forEach((b) => { if (b.ts > o.ref[0]) b.ref = o.ref[1]; })); return SET[id]; };
const cash = (days, segs, lastN) => [].concat(...days.map((d, i) => { let left = i === days.length - 1 && lastN ? lastN : 1e9; return segs.map((s) => { const n = Math.min(left, s[1]); left -= n; return [d, d, s[0], n]; }).filter((s) => s[3] > 0); }));
const ROW = { world: {}, fut: {} };   // 首頁那一排
let html = '', base = ''; const urls = [], hits = (re) => urls.filter((q) => re.test(q)).length;
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), p = u.pathname, tf = u.searchParams.get('tf'), j = (o) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
    urls.push(req.url); let m;
    if (p === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); return res.end(html); }
    if ((m = /^\/api\/idx-bars\/(\w+)$/.exec(p))){ const s = SET[m[1]]; return s ? j({ status: 'ok', bars: tf === '1d' ? s.d1 : tf === '5m' ? s.m5 : s.m1 }) : j({ status: 'error' }); }
    const w = { status: 'ok', items: ROW.world }, f = { status: 'ok', items: ROW.fut };
    if (p === '/api/world-idx') return j(w); if (p === '/api/fut-live') return j(f); if (p === '/api/live-bundle') return j({ status: 'ok', world: w, fut: f });
    if (p.startsWith('/api/')) return j({});
    res.writeHead(404); res.end('');
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; r(server); }));
}
async function open(browser, url, o){
  const ctx = await browser.newContext(Object.assign({ deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.device || { viewport: { width: o.w || 1280, height: o.h || 800 } })), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 500))); page.on('dialog', (d) => d.accept());
  await ctx.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await ctx.addInitScript(() => { window.__t = new Set(); const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t){ if (this.canvas && this.canvas.id === 'tvCanvas') window.__t.add(String(t)); return f.apply(this, arguments); }; });
  await ctx.addInitScript((ls) => { if (window !== window.top || sessionStorage.getItem('__i')) return; sessionStorage.setItem('__i', '1'); Object.keys(ls).forEach((k) => localStorage.setItem(k, ls[k])); }, o.ls || {});
  if (o.run) await page.clock.install({ time: new Date(o.at) }); else await page.clock.setFixedTime(new Date(o.at));
  urls.length = 0;
  await page.goto(base + url, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  const nap = async (n) => { if (o.run) for (let t = 0; t < n; t += 250){ await page.clock.runFor(250); await page.waitForTimeout(10); } else await page.waitForTimeout(n); };
  const till = async (f, a, n) => { for (let i = 0; i < (n || 110); i++){ if (await page.evaluate(f, a).catch(() => false)) return true; await nap(o.run ? 250 : 60); } return false; };
  return { ctx, page, errors, nap, till, ev: (f, a) => page.evaluate(f, a), shot: async (n) => { if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); } } };
}
const NAMES = { n225: ['IDX_N225', '日經 225'], kospi: ['IDX_KOSPI', '韓國 KOSPI'], hsi: ['IDX_HSI', '恒生指數'], dji: ['IDX_DJI', '道瓊工業'], ixic: ['IDX_IXIC', '那斯達克'], sox: ['IDX_SOX', '費城半導體'], tnx: ['IDX_TNX', '美國10年期公債殖利率'], futym: ['IDX_FYM', '道瓊期貨'], futnq: ['IDX_FNQ', '那斯達克期貨'], futnk: ['IDX_FNK', '日經期貨'], futhsi: ['IDX_FHSI', '恒生期貨'], futks: ['IDX_FKS', '韓國 KOSPI 200 期貨'] };
async function trend(browser, id, o){   // 單張走勢圖；開不起來也回一份空的，後面的檢查才會一條一條寫 FAIL
  const x = await open(browser, '/?embed=chart&code=' + NAMES[id][0] + '&name=' + encodeURIComponent(NAMES[id][1]) + '&tf=trend', o);
  x.ok = await x.till(() => tvOn() && tvState.m && tvState.m.bars.length > 0 && tvState.g && tvState.dailyCode === tvState.code, null, o.wait || 90);
  if (x.ok && o.five) await x.till(() => tvState.m.bars.some((b) => b.five), null, 40);
  await x.nap(200); x.s = await dump(x); return x;
}
const none = { bad: '走勢圖沒有開', pts: [], txt: [], xl: [['', '']], five: [], head: '', note: '', q: {}, sess: {}, ref: {}, g: {}, days: [], io: '' };
const dump = (x) => x.ev(() => { if (!tvOn() || !tvState.m) return null; const m = tvState.m, g = tvState.g, ov = tvState.ov || {}, q = {}, sp = [...document.querySelectorAll('#tvQuote > span')]; for (let i = 0; i + 1 < sp.length; i += 2) q[sp[i].textContent] = sp[i + 1].textContent;
  return { date: m.date, n: m.sess.n, pts: m.pts.slice(), five: m.bars.map((b) => !!b.five), ref: m.ref, chg: m.chg, pct: m.chgPct, price: m.price, open: m.open, hi: m.hi, lo: m.lo, vol: m.vol, unit: m.unit, avg: m.avgLine, vMax: m.vMax, dec: m.dec, live: m.live, nt: m.notToday, time: m.time,
    xl: m.sess.xl.map((t) => t.slice(0, 2)), txt: [...window.__t], head: document.getElementById('tvHead').textContent, note: document.getElementById('tvNote').textContent, q, io: document.getElementById('tvIo').title, book: document.getElementById('tvBook').textContent, g: g && { vH: g.vH, W: g.W, H: g.H, za: g.za, zb: g.zb },
    days: (ov.days || []).map((d) => [d.day, d.off]), hist: (ov.hist || []).map((b) => [b.d, b.sl - b.off, b.c]), reg: !!(ov.r && ov.r.reg), over: document.documentElement.scrollWidth - innerWidth }; }).then((s) => s || none, () => none);
const close = async (x, tag) => { check(tag + '：沒有 pageerror', x.errors.length === 0, x.errors); await x.ctx.close(); };
const onlyIdx = () => urls.filter((q) => /^\/api\/(bars|quote-book|force)/.test(q));
// 這支自己的「第幾分鐘」：segs＝[[第幾格開始, 那一段開始的時刻（毫秒）, 幾格]…]
const slotOf = (segs, ts) => { const s = segs.find((g) => ts >= g[1] && ts < g[1] + g[2] * MIN); return s ? s[0] + Math.round((ts - s[1]) / MIN) : null; };
const wantPts = (bars, segs) => bars.map((b) => [slotOf(segs, b.ts), b.close]);
const tipAt = async (x, sl) => { const p = await x.ev((v) => { const g = tvState.g, r = document.getElementById('tvCanvas').getBoundingClientRect(); return [r.left + g.L + g.W * (v - g.za) / (g.zb - g.za), r.top + g.T + 30]; }, sl); await x.page.mouse.move(p[0] + 30, p[1] + 20); await x.page.mouse.move(p[0], p[1]); await x.nap(120); return x.ev(() => document.getElementById('tvTip').textContent); };   // 滑鼠移到第幾格，說明框寫什麼
const has = (s, a) => a.filter((t) => !s.txt.includes(t) && !s.xl.some((x) => x[1] === t));
const quoteOk = (s, prev, dec) => near(s.chg, s.price - prev, 1e-6) && near(s.pct, (s.price / prev - 1) * 100, 1e-6) && s.head.includes((Math.abs(s.pct)).toFixed(2) + '%');

// ═════════ A：日經、韓國、恒生 ═════════
async function partA(browser){
  const D = WK, T = D[4], P = D[3], N = [['08:00', 156], ['11:30', 180]], n = put('n225', gen(11, 41000, 30, cash(D, N))), nt = n.raw.filter((b) => b.d === T), pv = n.raw.filter((b) => b.d === P).pop().close;
  {
    const x = await trend(browser, 'n225', { at: T + 'T14:50:00+08:00' }), s = x.s, sg = [[0, at(T, '08:00'), 156], [156, at(T, '11:30'), 180]];
    check('A 日經：走勢圖開得起來，只畫今天這一盤，08:00～14:30', x.ok && s.date === T && s.pts.length === 336 && s.n === 336, s);
    check('A 日經：午休（10:36～11:30）不佔位置，每一根在對的格子', eq(s.pts, wantPts(nt, sg)), s.pts.slice(150, 162));
    check('A 日經：橫軸 8 9 10 11:30 13 14:30', !has(s, ['8', '9', '10', '11:30', '13', '14:30']).length && s.xl[0][0] === 0 && s.xl.some((t) => t[0] === 156 && t[1] === '11:30'), { xl: s.xl });
    check('A 日經：昨收＝日K 前一天收盤，漲跌、漲跌%、標題都對', s.ref.v === pv && s.ref.src === '昨收' && quoteOk(s, pv) && s.price === nt[335].close, { ref: s.ref, pv, head: s.head });
    check('A 日經：沒有量就不畫量、不畫均價，寫「—」', s.g.vH === 0 && !s.avg && s.q['總量'] === '—' && s.q['均價'] === '—' && s.q['昨量'] === '—' && !/總量/.test(s.head), { vH: s.g.vH, q: s.q });
    check('A 日經：內外盤、五檔寫明指數沒有', /指數沒有內外盤/.test(s.io) && /沒有五檔/.test(s.book), { io: s.io, book: s.book });
    check('A 日經：沒有去問個股的行情、證交所、補資料', onlyIdx().length === 0 && hits(/fresh=1/) === 0, onlyIdx());
    const tip = x.ok && [await tipAt(x, 155), await tipAt(x, 156), await tipAt(x, 335)];
    check('A 日經：滑鼠說明框的時間跨過午休也對（10:36、11:31、14:30）', tip && /^10:36/.test(tip[0]) && /^11:31/.test(tip[1]) && /^14:30/.test(tip[2]), tip);
    await x.shot('a_n225'); await close(x, 'A 日經');
  }
  {   // 收盤撮合另外一根（14:30 開始）：明細跟最後一分鐘併成同一列，不要出現兩個 14:30
    const b = gen(11, 41000, 30, cash(D, N)), l = b[b.length - 1]; b.push({ d: T, ts: at(T, '14:30'), open: l.close, high: l.close, low: l.close, close: l.close + 7, volume: 0 }); put('n225', b);
    const x = await trend(browser, 'n225', { at: T + 'T14:50:00+08:00' }), r = await x.ev(() => tvState.m.mins.map((q) => [q.t, q.px]));
    check('A 日經：收盤那一分鐘的明細只有一列 14:30，價格是最後收盤價', x.ok && r.filter((q) => /14:30/.test(q[0])).length === 1 && new Set(r.map((q) => q[0])).size === r.length && r.some((q) => /14:30/.test(q[0]) && q[1] === l.close + 7), r.slice(0, 3).concat(r.slice(-3)));
    await close(x, 'A 日經收盤撮合');
  }
  {   // 盤中、午休前
    put('n225', gen(11, 41000, 30, cash(D, N, 90)), { skip: true });
    const x = await trend(browser, 'n225', { at: T + 'T09:30:20+08:00' }), s = x.s;
    check('A 日經盤中：橫軸還是一整盤的長度，只畫到現在', x.ok && s.n === 336 && s.pts.length === 90 && s.pts[89][0] === 89 && s.live === true && !s.nt, s);
    await close(x, 'A 日經盤中');
  }
  {
    const k = put('kospi', gen(21, 5200, 6, cash(D, [['08:00', 390]]), 400)), kt = k.raw.filter((b) => b.d === T), x = await trend(browser, 'kospi', { at: T + 'T14:50:00+08:00' }), s = x.s, tot = kt.reduce((a, b) => a + b.volume, 0);
    check('A 韓國：08:00～14:30、390 格，有量、有均價線，單位「千股」', x.ok && s.n === 390 && s.pts.length === 390 && s.g.vH > 20 && s.vMax > 0 && Array.isArray(s.avg) && s.unit === '千股' && s.vol === tot, { n: s.n, vH: s.g.vH, unit: s.unit, vol: s.vol, tot });
    check('A 韓國：昨量＝日K 前一天的量；名字後面不重複寫代號', s.q['昨量'] === k.raw.filter((b) => b.d === P).reduce((a, b) => a + b.volume, 0).toLocaleString('en-US') && !/\(KOSPI\)/.test(s.head), { q: s.q['昨量'], head: s.head });
    await x.shot('a_kospi'); await close(x, 'A 韓國');
  }
  {   // 恒生：正常一天＋半天盤（12:11 收盤競價收完）
    const H = [['09:30', 156], ['13:00', 190]], h = put('hsi', gen(31, 22700, 20, cash(D, H))), x = await trend(browser, 'hsi', { at: T + 'T16:30:00+08:00' }), s = x.s;
    check('A 恒生：09:30～12:05、13:00～16:10，午休不佔位置', x.ok && s.n === 346 && eq(s.pts, wantPts(h.raw.filter((b) => b.d === T), [[0, at(T, '09:30'), 156], [156, at(T, '13:00'), 190]])) && !has(s, ['9:30', '11', '13', '15', '16:10']).length, { n: s.n, xl: s.xl });
    await x.shot('a_hsi'); await close(x, 'A 恒生');
    const hh = put('hsi', gen(32, 22700, 20, cash(D.slice(0, 4), H).concat([[T, T, '09:30', 162]]))), y = await trend(browser, 'hsi', { at: T + 'T16:30:00+08:00' }), u = y.s;
    check('A 恒生半天盤：畫到 12:11，橫軸還是正常一盤的長度（到 16:10）', y.ok && u.pts.length === 162 && u.pts[161][0] === 161 && u.n === 352 && u.xl[u.xl.length - 1][1] === '16:10' && u.time === '12:12' && u.price === hh.raw[hh.raw.length - 1].close, { n: u.n, len: u.pts.length, t: u.time });
    await close(y, 'A 恒生半天盤');
  }
}
// ═════════ U：道瓊、那斯達克、費半 ═════════
const us = (days, hm, n, lastN) => days.map((d, i) => [d, d, hm, i === days.length - 1 && lastN ? lastN : n]);
async function partU(browser){
  const D = WK.slice(0, 4), T = D[3];   // 紐約 12/16（三）那一盤：台北 12/16 22:30 → 12/17 05:00
  {
    const j = put('dji', gen(41, 49800, 40, us(D, '22:30', 390, 210), 1500000), { skip: true }), jt = j.raw.filter((b) => b.d === T), pv = j.raw.filter((b) => b.d === D[2]).pop().close, x = await trend(browser, 'dji', { at: '2026-12-17T02:00:10+08:00' }), s = x.s;
    check('U 道瓊：台北半夜 02:00，前一晚 22:30 開始的還是同一盤（不會從 00:00 切開）', x.ok && s.date === T && !s.nt && s.n === 390 && eq(s.pts, wantPts(jt, [[0, at(T, '22:30'), 390]])), { date: s.date, n: s.n, len: s.pts.length });
    check('U 道瓊：橫軸 22:30 0 1 2 3 4 5', !has(s, ['22:30', '0', '1', '2', '3', '4', '5']).length, s.xl);
    check('U 道瓊：昨收＝紐約前一天的日K 收盤', s.ref.v === pv && quoteOk(s, pv), { ref: s.ref, pv });
    check('U 道瓊：一分鐘上百萬股、總量上億，寫成「萬」「億」', /總量[\d.,]+億股/.test(s.head) && s.txt.some((t) => /^[\d,]+萬$/.test(t)) && s.unit === '股', { head: s.head, t: s.txt.filter((t) => /萬|億/.test(t)) });
    await x.shot('u_dji'); await close(x, 'U 道瓊');
  }
  {   // 收盤：05:00 那根官方收盤價；台灣白天看的是昨晚那一盤
    const a = gen(42, 49800, 40, us(D, '22:30', 390), 1500000); a.push({ d: T, ts: at('2026-12-17', '05:00'), open: 49700, high: 49700, low: 49700, close: 49700, volume: 0 });
    put('dji', a); const x = await trend(browser, 'dji', { at: '2026-12-17T15:30:00+08:00' }), s = x.s;
    check('U 道瓊台灣白天：畫昨晚整盤、最後一點是官方收盤、寫明是 12/16 的', x.ok && s.pts.length === 391 && s.pts[390][0] === 390 && s.price === 49700 && s.nt && /12\/16/.test(s.head) && /這是 12\/16 的走勢/.test(s.note) && s.live === false, s);
    await close(x, 'U 道瓊台灣白天');
  }
  {
    put('sox', gen(43, 9400, 12, us(D, '22:30', 390, 100)), { skip: true }); const x = await trend(browser, 'sox', { at: '2026-12-17T00:10:10+08:00' }), s = x.s;
    check('U 費半：台北 00:10 還是 12/16 那一盤；沒有量就沒有量的那一格、沒有均價', x.ok && s.date === T && s.pts.length === 100 && s.pts[99][0] === 99 && s.g.vH === 0 && !s.avg && s.q['總量'] === '—', s);
    await close(x, 'U 費半');
  }
  {   // 夏令早一小時
    const J = ['2026-07-10', '2026-07-13', '2026-07-14', '2026-07-15'], i = put('ixic', gen(44, 24600, 25, us(J, '21:30', 390), 9000000)), x = await trend(browser, 'ixic', { at: '2026-07-16T09:00:00+08:00' }), s = x.s;
    check('U 那斯達克夏令：21:30～04:00', x.ok && s.date === J[3] && s.n === 390 && eq(s.pts, wantPts(i.raw.filter((b) => b.d === J[3]), [[0, at(J[3], '21:30'), 390]])) && !has(s, ['21:30', '0', '2', '4']).length, { xl: s.xl, n: s.n });
    await close(x, 'U 那斯達克夏令');
  }
  {   // 更新頻率：交易中約 10 秒、收盤後不問
    put('dji', gen(41, 49800, 40, us(D, '22:30', 390, 210), 1500000), { skip: true });
    const x = await trend(browser, 'dji', { at: '2026-12-17T02:00:10+08:00', run: true }); let a = hits(/idx-bars\/dji\?tf=1m/); await x.nap(30000); const n = hits(/idx-bars\/dji\?tf=1m/) - a; await x.ctx.close();
    const y = await trend(browser, 'dji', { at: '2026-12-17T12:00:10+08:00', run: true }); a = hits(/idx-bars\/dji\?tf=1m/); await y.nap(30000); const k = hits(/idx-bars\/dji\?tf=1m/) - a; await y.ctx.close();
    check('U 道瓊：交易中約 10 秒更新一次（30 秒 2～4 次），收盤後不一直問', x.ok && y.ok && n >= 2 && n <= 4 && k === 0, { n, k });
  }
}
// ═════════ T：美債殖利率 ═════════
async function partT(browser){
  const D = WK.slice(0, 4), T = D[3], R = 4.123, a = gen(51, 4.1, 0.006, us(D, '21:20', 400), 0, 3);
  {
    put('tnx', a, { ref: [at(T, '07:00'), R] }); const x = await trend(browser, 'tnx', { at: '2026-12-17T04:05:00+08:00' }), s = x.s;
    check('T 美債：21:20～04:00、400 格，跨過半夜同一盤', x.ok && s.date === T && s.n === 400 && s.pts.length === 400 && s.pts[399][0] === 399 && !has(s, ['21:20', '0', '2', '4']).length, { n: s.n, xl: s.xl, date: s.date });
    check('T 美債：3 位小數；昨收用來源給的（不是日K 四捨五入的）', s.dec === 3 && s.ref.v === R && quoteOk(s, R) && s.head.includes(s.price.toFixed(3)), { ref: s.ref, head: s.head });
    check('T 美債：沒有量就不畫', s.g.vH === 0 && !s.avg, s.g);
    await x.shot('t_tnx'); await close(x, 'T 美債');
  }
  {   // 收盤後自己記的那一段（04:00～07:00）：接在後面，還是同一盤
    put('tnx', a.concat(gen(52, 4.1, 0.004, [[T, '2026-12-17', '04:10', 100]], 0, 3)), { ref: [at(T, '07:00'), R] }); const x = await trend(browser, 'tnx', { at: '2026-12-17T05:52:00+08:00' }), s = x.s;
    check('T 美債 04:00 以後：自己記的接在同一盤後面，橫軸到 07:00', x.ok && s.date === T && s.n === 580 && s.pts.length === 500 && s.pts[499][0] === 509 && s.xl[s.xl.length - 1][1] === '7' && s.ref.v === R, { n: s.n, xl: s.xl, len: s.pts.length });
    await close(x, 'T 美債 04:00 以後');
  }
  {   // 台灣白天：07:00 起算新的一盤，只有自己記的
    const T2 = '2026-12-17'; put('tnx', a.concat(gen(53, 4.1, 0.004, [[T2, T2, '07:00', 300]], 0, 3)), { ref: [at(T2, '07:00') - 1, 4.155] }); const x = await trend(browser, 'tnx', { at: T2 + 'T12:00:10+08:00' }), s = x.s;
    check('T 美債台灣白天：07:00 起是新的一盤，橫軸先到 21:20', x.ok && s.date === T2 && !s.nt && s.n === 860 && s.pts.length === 300 && s.pts[0][0] === 0 && s.xl[0][1] === '7' && s.ref.v === 4.155, { date: s.date, n: s.n, xl: s.xl, ref: s.ref });
    const d3 = x.ok && await x.ev(() => { tvOvSet('days', 3); tvRender(); return { n: tvState.m.sess.n, per: tvState.ov.days.map((d) => [d.day, d.off]) }; });
    check('T 美債 3 日：橫軸換成整盤，前兩天接在左邊', d3 && d3.n === 1260 && eq(d3.per, [['2026-12-15', -2522], ['2026-12-16', -1261], [T2, 0]]), d3);
    await close(x, 'T 美債台灣白天');
  }
}
// ═════════ F：期貨 ═════════
async function partF(browser){
  const D = WK;   // 道瓊期：冬令每天 07:00～隔天 06:00
  const ym = (last) => gen(61, 49900, 10, D.map((d, i) => [d, d, '07:00', i === 4 && last ? last : 1380]));
  {
    const a = ym(700), T = D[4], m = put('futym', a, { from: a.length - 400, skip: true, ref: [at(T, '07:00') - 1, 49950] }), s5 = m.m5.length;   // 1 分K 只剩最後 400 根：今天的前 300 分鐘要用 5 分K 補
    const x = await trend(browser, 'futym', { at: T + 'T18:40:10+08:00', five: true }), s = x.s, t0 = at(T, '07:00'), w5 = m.m5.filter((b) => b.ts >= t0 && b.ts + 300000 <= m.m1[0].ts).map((b) => [(b.ts - t0) / MIN + 4, b.close]), w1 = m.m1.map((b) => [(b.ts - t0) / MIN, b.close]);
    check('F 道瓊期：前段用真的 5 分K 接（60 根，放在那 5 分鐘走完的那一格），後面是 1 分K，中間沒有重複也沒有假的 1 分K', x.ok && w5.length === 60 && eq(s.pts, w5.concat(w1)) && eq(s.five, w5.map(() => true).concat(w1.map(() => false))), { len: s.pts.length, want: w5.length + w1.length, head: s.pts.slice(0, 3), s5 });
    check('F 道瓊期：下面寫「前段是 5 分K」', /前段是 5 分K/.test(s.note) && /12:00/.test(s.note), s.note);
    check('F 道瓊期：只畫到現在這一段（07:00～22:30），標「昨結」、用來源的昨結', s.n === 930 && s.xl[0][1] === '7' && s.xl[s.xl.length - 1][1] === '22:30' && s.ref.v === 49950 && s.ref.src === '昨結' && quoteOk(s, 49950), { n: s.n, xl: s.xl, ref: s.ref });
    check('F 道瓊期：沒有量不畫；沒有「單盤｜全盤」；名字後面不寫代號', s.g.vH === 0 && !s.avg && !(await x.ev(() => !!document.querySelector('#tvOvBar [data-ov-i="ses"]'))) && !/\(FYM\)/.test(s.head), s.head);
    const tip = x.ok && await tipAt(x, 4);
    check('F 道瓊期：指到前段寫那一根 5 分K 走完的時間（07:05）和「5 分K」', /^07:05/.test(tip || '') && /5 分K/.test(tip || ''), tip);
    check('F 道瓊期：5 分K 只抓一次', hits(/idx-bars\/futym\?tf=5m/) === 1, urls.filter((q) => /futym/.test(q)));
    await x.shot('f_ym'); await close(x, 'F 道瓊期');
    put('futym', ym(1380), { ref: [at(T, '07:00') - 1, 49950] }); const y = await trend(browser, 'futym', { at: '2026-12-18T06:10:00+08:00' }), u = y.s;
    check('F 道瓊期 06:00 收盤：07:00～隔天 06:00 整盤 1380 格，跨半夜同一盤', y.ok && u.date === T && u.n === 1380 && u.pts.length === 1380 && u.xl[u.xl.length - 1][1] === '6' && !has(u, ['7', '12', '18', '0']).length, { n: u.n, len: u.pts.length, xl: u.xl });
    await close(y, 'F 道瓊期收盤');
  }
  {   // 日經期：夜盤（前一天 15:10～05:15）＋日盤（07:30～14:55）同一盤；有量
    const seg = (d, pv) => [[d, pv, '15:10', 845], [d, d, '07:30', 445]], a = gen(62, 41000, 30, [].concat(seg(D[2], D[1]), seg(D[3], D[2]), [[D[4], D[3], '15:10', 845], [D[4], D[4], '07:30', 200]]), 30), T = D[4];
    a[a.findIndex((b) => b.d === T && b.ts === at(T, '07:30'))].volume = 26000;   // 來源偶爾把整天累計的量塞在一根裡
    const nk = put('futnk', a, { skip: true, ref: [at(D[3], '15:00'), 41100] }), x = await trend(browser, 'futnk', { at: T + 'T10:50:10+08:00' }), s = x.s, mine = nk.raw.filter((b) => b.d === T);
    check('F 日經期：前一天 15:10 的夜盤接今天的日盤算同一盤，中間（05:15～07:30）不佔位置', x.ok && s.date === T && s.n === 1290 && eq(s.pts, wantPts(mine, [[0, at(D[3], '15:10'), 845], [845, at(T, '07:30'), 445]])), { n: s.n, date: s.date, len: s.pts.length });
    check('F 日經期：橫軸 15:10 … 7:30 … 14:55', !has(s, ['15:10', '21', '0', '7:30', '12', '14:55']).length, s.xl);
    check('F 日經期：有量（口）、有均價；塞了整天累計的那一根不算', s.unit === '口' && s.g.vH > 20 && s.vMax < 100 && Array.isArray(s.avg) && s.vol === mine.reduce((q, b) => q + (b.volume > 20000 ? 0 : b.volume), 0), { vMax: s.vMax, vol: s.vol });
    check('F 日經期：國際期貨沒有內外盤，不拿 1 分K 去估', /沒有內外盤/.test(s.io) && s.q['內盤量'] === '—', { io: s.io });
    await x.shot('f_nk'); await close(x, 'F 日經期');
    put('futnk', gen(62, 41000, 30, [].concat(seg(D[3], D[2]), [[T, D[3], '15:10', 300]]), 30), { skip: true }); const y = await trend(browser, 'futnk', { at: D[3] + 'T20:10:10+08:00' });
    check('F 日經期夜盤中：算下一個交易日，橫軸先只到 05:15（不留一大段空白）', y.ok && y.s.date === T && !y.s.nt && y.s.n === 845 && y.s.pts.length === 300 && y.s.xl[y.s.xl.length - 1][1] === '5:15', y.s);
    await close(y, 'F 日經期夜盤中');
  }
  {   // 恒生期：週五夜盤算下週一
    const d = [[D[0], dayPlus(D[0], -1), '17:00', 600], [D[0], D[0], '09:15', 165], [D[0], D[0], '13:00', 210], [D[1], D[0], '17:00', 600], [D[1], D[1], '09:15', 165], [D[1], D[1], '13:00', 210]], h = put('futhsi', gen(63, 22800, 20, d, 60), { ref: [at(D[1], '00:00'), 22777] }), x = await trend(browser, 'futhsi', { at: D[1] + 'T16:40:00+08:00' }), s = x.s;
    check('F 恒生期：週五 17:00 的夜盤算週一那一盤，午休和夜盤到日盤中間都不佔位置', x.ok && s.date === D[1] && s.n === 975 && eq(s.pts, wantPts(h.raw.filter((b) => b.d === D[1]), [[0, at(D[0], '17:00'), 600], [600, at(D[1], '09:15'), 165], [765, at(D[1], '13:00'), 210]])) && !has(s, ['17', '0', '9:15', '13', '16:30']).length, { n: s.n, date: s.date, xl: s.xl, len: s.pts.length });
    await x.shot('f_hsi'); await close(x, 'F 恒生期');
    const Y = '2027-01-04', e = put('futnk', gen(64, 41000, 30, [['2026-12-31', '2026-12-30', '15:10', 845], ['2026-12-31', '2026-12-31', '07:30', 445], [Y, '2026-12-31', '15:10', 845], [Y, Y, '07:30', 100]], 30), { skip: true }), y = await trend(browser, 'futnk', { at: Y + 'T09:10:10+08:00' });
    check('F 日經期長假後第一天：假日前那一晚的夜盤接到今天的日盤', y.ok && y.s.date === Y && y.s.pts.length === 945 && y.s.pts[845][0] === 845 && y.s.ref.v === e.raw.filter((b) => b.d === '2026-12-31').pop().close, { date: y.s.date, len: y.s.pts.length, ref: y.s.ref });
    await close(y, 'F 日經期長假後');
  }
  {
    const k = put('futks', gen(65, 800, 1, cash(D, [['08:00', 405]]), 180), { ref: [at(D[4], '00:00'), 801.5] }), x = await trend(browser, 'futks', { at: D[4] + 'T15:00:00+08:00' }), s = x.s;
    check('F 韓國期：08:00～14:45，有量（口）、昨結、收盤了不算在交易', x.ok && s.n === 405 && s.pts.length === 405 && s.unit === '口' && s.g.vH > 20 && s.ref.v === 801.5 && s.ref.src === '昨結' && s.live === false && s.vol === k.raw.filter((b) => b.d === D[4]).reduce((q, b) => q + b.volume, 0), s);
    await close(x, 'F 韓國期');
  }
}
// ═════════ D：3 日、選日期、通道、小 K 線、縮放、畫線、字級 ═════════
async function partD(browser){
  const D = WK, T = D[4], n = put('n225', gen(11, 41000, 30, cash(D, [['08:00', 156], ['11:30', 180]])));
  {
    const x = await trend(browser, 'n225', { at: T + 'T14:50:00+08:00' });
    const go = async (f, a) => { if (!x.ok) return none; await x.ev(f, a); await x.nap(250); return dump(x); };
    const s3 = await go(() => { tvOvSet('days', 3); tvOvSet('reg', 1); tvRender(); }), day = (d) => n.raw.filter((b) => b.d === d), sl = (d) => wantPts(day(d), [[0, at(d, '08:00'), 156], [156, at(d, '11:30'), 180]]);
    check('D 3 日：前兩天接在左邊、每天一樣寬（午休一樣不佔位置）', eq(s3.days, [[D[2], -674], [D[3], -337], [T, 0]]) && eq((s3.hist || []).filter((b) => b[0] === D[3]).map((b) => [b[1], b[2]]), sl(D[3])) && eq((s3.hist || []).filter((b) => b[0] === D[2]).map((b) => [b[1], b[2]]), sl(D[2])), { days: s3.days, h: (s3.hist || []).length });
    check('D 3 日：「3日」鈕按得下去、每天開頭寫日期、有迴歸通道', s3.txt.includes('12/16') && s3.txt.includes('12/15') && s3.reg && await x.ev(() => { const b = document.querySelector('#tvOvBar [data-ov-days="3"]'); return !!b && !b.disabled; }), { reg: s3.reg, note: s3.note });
    await x.shot('d_3day');
    const L = await x.ev(() => { const s = document.querySelector('#tvOvBar [data-tvd-day]'); return s ? [...s.options].map((o) => [o.value, o.textContent]) : []; });
    check('D 選日期：有資料的幾天都列出來', eq(L.slice(1).map((o) => o[0]), D.slice(0, 4).reverse()), L);
    const sP = await go((d) => { tvOvSet('days', 1); tvdSet(d); }, D[2]);
    check('D 選 12/15：畫那一天、昨收是 12/14 的日K 收盤、寫明是哪一天', sP.date === D[2] && eq(sP.pts, sl(D[2])) && sP.ref.v === day(D[1]).pop().close && /這是 12\/15 的走勢/.test(sP.note), { date: sP.date, ref: sP.ref, note: sP.note });
    const back = await go(() => tvdSet(''));
    check('D 回到今天', back.date === T && back.pts.length === 336, back.date);
    const mk = x.ok && await (async () => { const o = {}; await x.page.click('#tvLowTabs [data-tv-low="k"]'); for (const t of ['m1', 'm5', 'daily']){ await x.page.click('#tvLow [data-tv-mktf="' + t + '"]'); await x.till((k) => { const d = tvMkDebug(); return !!d && d.tf === k && d.n > 0; }, t, 60); o[t] = await x.ev(() => { const d = tvMkDebug(); return [d.tf, d.n, d.last.t, d.last.c]; }); } return o; })();
    check('D 小 K 線：1分、5分、日都有，最後一根是今天的', mk && mk.m1[1] === 1500 && mk.m1[3] === back.price && mk.m5[0] === 'm5' && mk.m5[1] === n.m5.length && mk.daily[2] === T && mk.daily[3] === back.price, mk);
    const z = x.ok && await (async () => { const g = await x.ev(() => { const r = document.getElementById('tvCanvas').getBoundingClientRect(); return { x: r.left + tvState.g.L + tvState.g.W * 0.45, y: r.top + tvState.g.T + 60 }; }); await x.page.mouse.move(g.x, g.y); for (let k = 0; k < 4; k++){ await x.page.mouse.wheel(0, -120); await x.nap(60); } const a = await x.ev(() => tvState.zoom && [tvState.zoom.a, tvState.zoom.b]); await x.page.mouse.down(); await x.page.mouse.move(g.x + 80, g.y, { steps: 4 }); await x.page.mouse.up(); const b = await x.ev(() => tvState.zoom && [tvState.zoom.a, tvState.zoom.b]), xl = await x.ev(() => tvXLabels(tvState.m.sess, 150, 170, 600)); await x.page.mouse.dblclick(g.x, g.y); await x.nap(80); return { a, b, xl, c: await x.ev(() => tvState.zoom) }; })();
    check('D 滾輪放大、拖動、雙擊還原；放大到午休附近的時間刻度是 11:30 不是 10:36', z && z.a && z.a[1] - z.a[0] < 330 && z.b && z.b[0] < z.a[0] && z.c === null && z.xl.some((t) => t[1] === '11:35') && !z.xl.some((t) => /^10:(3[6-9]|[45])/.test(t[1])), z);
    const cd = x.ok && await x.ev(() => { const q = cdTvT(), b = cdTvBars(); return { n1: q.n1, t: [0, 155, 156, 335].map((i) => q.T[q.d0 + i]), y: q.T[q.d0 - q.n1], up: q.T.every((t, i) => !i || t > q.T[i - 1]), lo: b.hi - b.lo }; });
    check('D 畫線的時間軸：一天 337 格、午休跳過、前一天接得上、時間只會往後', cd && cd.n1 === 337 && eq(cd.t, [at(T, '08:00'), at(T, '10:35'), at(T, '11:30'), at(T, '14:29')]) && cd.y === at(D[3], '08:00') && cd.up, cd);
    const a = x.ok && await (async () => { const f = () => x.ev(() => chartFontScale()), b0 = await f(); await x.ev(() => { const b = [...document.querySelectorAll('button')].find((q) => /^A\s*[＋+]$/.test(q.textContent.trim()) && q.offsetParent); if (b) b.click(); }); await x.nap(150); return [b0, await f(), await x.ev(() => tvState.m.pts.length)]; })();
    check('D A＋：字變大，走勢圖照樣在', a && a[1] >= a[0] && a[2] === 336, a);
    await close(x, 'D 日經');
  }
  {   // 資料不夠：照實寫
    put('dji', gen(41, 49800, 40, us([D[3]], '22:30', 390), 1500000)); const x = await trend(browser, 'dji', { at: T + 'T12:00:00+08:00' }), s = x.ok ? (await x.ev(() => { tvOvSet('days', 3); tvOvSet('reg', 1); tvRender(); }), await x.nap(200), await dump(x)) : none;
    check('D 只有一天的資料：3 日、迴歸通道寫明不夠，今天的照畫', s.pts.length === 390 && /3 日走勢：沒有前幾天/.test(s.note) && /迴歸通道要前/.test(s.note), s.note);
    await close(x, 'D 道瓊只有一天');
  }
  {   // 期貨夜盤＋日盤的 3 日、選日期、畫線
    const seg = (d, pv) => [[d, pv, '15:10', 845], [d, d, '07:30', 445]], nk = put('futnk', gen(62, 41000, 30, [].concat(seg(D[1], D[0]), seg(D[2], D[1]), seg(D[3], D[2]), seg(T, D[3])), 30), { from: 2400 }), x = await trend(browser, 'futnk', { at: T + 'T14:58:00+08:00', five: true });
    const s = x.ok ? (await x.ev(() => { tvOvSet('days', 3); tvOvSet('reg', 1); tvRender(); }), await x.nap(250), await dump(x)) : none;
    check('D 日經期 3 日：前兩天（一天用 1 分K、一天前段用 5 分K）接在左邊，每天 1291 格', eq(s.days, [[D[2], -2582], [D[3], -1291], [T, 0]]) && (s.hist || []).filter((b) => b[0] === D[3]).length > 1200 && (s.hist || []).filter((b) => b[0] === D[2]).length >= 250 && s.reg, { days: s.days, reg: s.reg, note: s.note, h: (s.hist || []).length });
    const cd = x.ok && await x.ev(() => { const q = cdTvT(); return { n1: q.n1, t: [0, 844, 845].map((i) => q.T[q.d0 + i]), up: q.T.every((t, i) => !i || t > q.T[i - 1]) }; });
    check('D 日經期畫線的時間軸：夜盤接日盤', cd && cd.n1 === 1291 && eq(cd.t, [at(D[3], '15:10'), at(T, '05:14'), at(T, '07:30')]) && cd.up, cd);
    check('D 日經期：日K 只有這一盤的收盤對得上', nk.d1.length > 90, nk.d1.length);
    await x.shot('d_nk3'); await close(x, 'D 日經期 3 日');
  }
}
// ═════════ E：複查補的（2027-01-01）：換夏令那兩天的 3 日、前一天多出來的那一段、窄格子的開盤時間、日經期 15:00 那一筆 ═════════
async function partE(browser){
  const go3 = async (x) => { if (!x.ok) return none; await x.ev(() => { tvOvSet('days', 3); tvOvSet('reg', 1); tvRender(); }); await x.nap(250); return dump(x); };
  const dup = (h, d) => { const a = (h || []).filter((b) => b[0] === d).map((b) => b[1]); return a.filter((v, i) => i && v <= a[i - 1]).length; }, of = (h, d) => (h || []).filter((b) => b[0] === d).map((b) => [b[1], b[2]]);
  {   // 3/14（日）美國換夏令：週一看 3 日，前兩天還是冬令（22:30 開盤），要從第 0 格畫起
    const D = ['2027-03-10', '2027-03-11', '2027-03-12', '2027-03-15'], j = put('dji', gen(81, 49800, 40, D.map((d, i) => [d, d, i < 3 ? '22:30' : '21:30', i < 3 ? 390 : 200]), 1500000), { skip: true });
    const x = await trend(browser, 'dji', { at: '2027-03-16T00:50:05+08:00' }), s = await go3(x), w = (d) => wantPts(j.raw.filter((b) => b.d === d), [[0, at(d, '22:30'), 390]]);
    check('E 道瓊換夏令後第一天看 3 日：前兩天（冬令）一樣從最左邊畫起，最後一小時不會疊成一條直線', x.ok && s.date === D[3] && s.n === 390 && eq(of(s.hist, D[2]), w(D[2])) && eq(of(s.hist, D[1]), w(D[1])), { first: of(s.hist, D[2])[0], dup: dup(s.hist, D[2]) });
    const tip = x.ok && await tipAt(x, -391);
    check('E 指到前一天的開盤：時間寫那天真正的 22:31（冬令）', /22:31/.test(tip || ''), tip);
    await x.shot('e_dst3'); await close(x, 'E 道瓊換夏令');
  }
  {   // 美債：昨天收盤後自己記到 07:00，今天晚上那一盤的橫軸只有 21:20～04:00
    const D = ['2026-12-09', '2026-12-10', '2026-12-11'], n = (d, k) => [[d, d, '21:20', k || 400]];
    put('tnx', gen(82, 4.2, 0.03, [].concat(n(D[0]), n(D[1]), [[D[1], D[2], '04:00', 180]], n(D[2], 100)), 0, 3), { skip: true });
    const x = await trend(browser, 'tnx', { at: '2026-12-11T23:00:05+08:00' }), s = await go3(x), h = of(s.hist, D[1]);
    check('E 美債 3 日：昨天 04:00 以後多記的那三小時不會全部疊在最後一格', x.ok && s.n === 400 && dup(s.hist, D[1]) === 0 && h.length >= 400 && h.length <= 401, { n: s.n, dup: dup(s.hist, D[1]), len: h.length });
    await close(x, 'E 美債 3 日');
  }
  {   // 日經期長假後第一天沒有夜盤：前兩天的夜盤不能全部疊在第一格
    const seg = (d, pv) => [[d, pv, '15:10', 845], [d, d, '07:30', 445]], Y = '2026-12-15', a = [].concat(seg('2026-12-10', '2026-12-09'), seg('2026-12-11', '2026-12-10'), [[Y, Y, '07:30', 200]]);
    put('futnk', gen(83, 41000, 30, a, 30), { skip: true }); const x = await trend(browser, 'futnk', { at: Y + 'T10:50:05+08:00' }), s = await go3(x);
    check('E 日經期沒有夜盤的那天看 3 日：前一天只畫日盤那一段（445 格），夜盤不會疊在最左邊', x.ok && s.n === 445 && dup(s.hist, '2026-12-11') === 0 && of(s.hist, '2026-12-11').length === 445, { n: s.n, dup: dup(s.hist, '2026-12-11'), len: of(s.hist, '2026-12-11').length });
    await close(x, 'E 日經期沒有夜盤');
  }
  {   // 日經期：15:00 那一筆是日盤的收盤撮合（新的一盤 15:10 才開）；來源以前幾天的日K 開盤價跟 15:10 那一筆對不起來
    const T = WK[4], P = WK[3], seg = (d, pv) => [[d, pv, '15:10', 845], [d, d, '07:30', 445]], raw = gen(84, 41000, 30, [].concat(seg(P, WK[2]), [[P, P, '15:00', 1]], seg(T, P).slice(0, 1).map((q) => [q[0], q[1], q[2], 300])), 30), last = raw.find((b) => b.ts === at(P, '15:00')), o = raw.find((b) => b.ts === at(P, '15:10')).open;
    const K = put('futnk', raw, { skip: true }); K.d1.find((b) => b.ts.startsWith(P)).open = r2(raw[0].open * 1.005);
    const x = await trend(browser, 'futnk', { at: P + 'T20:10:10+08:00', w: 400, h: 760 }), s = x.s;
    check('E 日經期：新的一盤從 15:10 那一根開始，不把 15:00 的日盤收盤撮合算進來', x.ok && s.date === T && s.pts.length === 300 && s.pts[0][0] === 0 && s.open === o, { date: s.date, len: s.pts.length, p: s.pts.slice(0, 2), open: s.open, o });
    for (const q of [[400, '2×1 右格那麼寬'], [300, '更窄']]){   // 先清掉之前畫過的字再重畫一次，只看現在這一張
      if (!x.ok) break; await x.page.setViewportSize({ width: q[0], height: 760 }); await x.nap(250); const t = await x.ev(() => { window.__t.clear(); tvRender(); return [...window.__t].filter((v) => /^\d{1,2}(:\d\d)?$/.test(v)); });
      check('E 窄的格子（' + q[1] + '）：日經期夜盤橫軸最左邊寫得出開盤時間 15:10，不被旁邊的 16 擠掉', t.includes('15:10') && t.includes('5:15'), t);
    }
    if (x.ok){ await x.ev((d) => tvdSet(d), P); await x.nap(300); } const q = x.ok ? await dump(x) : none;
    check('E 日經期選前一天：15:00 那一筆是最後一點；開盤價＝走勢線第一個點（日K 的開盤價差太多就不用）', q.date === P && q.pts.length === 1291 && q.price === last.close && q.open === raw[0].open, { date: q.date, len: q.pts.length, price: q.price, want: last.close, open: q.open, w: raw[0].open });
    await x.shot('e_nk_narrow'); await close(x, 'E 日經期 15:00');
  }
}
// ═════════ B：看盤版面 2×1、多檔走勢 ═════════
const row = (px, pv, t, day) => ({ name: '', price: px, prev: pv, change: px - pv, pct: (px / pv - 1) * 100, time: t / 1000, day, live: false });
async function partB(browser){
  const D = WK, T = D[4];
  const n = put('n225', gen(11, 41000, 30, cash(D, [['08:00', 156], ['11:30', 180]]))), ym = put('futym', gen(61, 49900, 10, D.map((d, i) => [d, d, '07:00', i === 4 ? 480 : 1380])), { skip: true, ref: [at(T, '07:00') - 1, 49950] }); put('dji', gen(41, 49800, 40, us(D.slice(0, 4), '22:30', 390), 1500000)); put('tnx', gen(51, 4.1, 0.006, us(D.slice(0, 4), '21:20', 400), 0, 3));
  const pxN = r2(n.raw[n.raw.length - 1].close - 1.37), pvN = r2(n.raw.filter((b) => b.d === D[3]).pop().close - 0.07), pxY = r2(ym.raw[ym.raw.length - 1].close + 2);   // 首頁那一排跟日K、分K 差一點點：標題要跟首頁一樣
  ROW.world = { n225: row(pxN, pvN, at(T, '14:45'), T) }; ROW.fut = { ym: Object.assign(row(pxY, 49950, at(T, '15:00') - 2000), { day: undefined, date: T }) };
  const x = await open(browser, '/', { w: 1536, h: 864, at: T + 'T15:00:05+08:00' });
  try {
    await x.till(() => typeof openXqBoard === 'function' && !!(WORLDIDX.d && FUTS.d)); await x.ev(() => openXqBoard()); await x.nap(700);
    await x.ev(() => document.querySelector('#xqBoard [data-xqb-layout="2x1"]').click()); await x.nap(400);
    const right = (code) => x.till((c) => { const f = document.querySelector('#xqbGrid [data-xqb-pane="1"] iframe'), w = f && f.contentWindow; return !!w && typeof w.tvOn === 'function' && w.tvOn() && !!w.tvDebug() && w.tvDebug().code === c && w.tvDebug().bars.length > 0 && w.tvState.dailyCode === c; }, code, 130);
    const get = () => x.ev(() => { const w = document.querySelector('#xqbGrid [data-xqb-pane="1"] iframe').contentWindow, m = w.tvDebug(); return { price: m.price, ref: m.ref.v, chg: m.chg, pct: m.chgPct, head: w.document.getElementById('tvHead').textContent, panes: xqb.panes.slice(0, 2).map((p) => p.code + '/' + p.tf) }; }).catch(() => ({}));
    await x.ev(() => xqbSetPane(0, 'IDX_N225', '日經 225')); let ok = await right('IDX_N225'); await x.nap(400); let s = await get();
    check('B 2×1：左格日經 → 右格自動開日經的走勢圖', ok && s.panes[1] === 'IDX_N225/trend', s);
    check('B 右格的成交價、漲跌、漲跌%跟首頁那一排一模一樣', ok && s.price === pxN && s.ref === pvN && near(s.chg, pxN - pvN) && near(s.pct, ROW.world.n225.pct), { s, row: ROW.world.n225 });
    await x.shot('b_n225');
    await x.ev(() => xqbSetPane(0, 'IDX_FYM', '道瓊期貨')); ok = await right('IDX_FYM'); await x.nap(400); s = await get();
    check('B 2×1：換道瓊期貨 → 右格跟著換，價格、昨結跟首頁那一格一樣', ok && s.panes[1] === 'IDX_FYM/trend' && s.price === pxY && s.ref === 49950, { s, pxY });
    await x.ev(() => xqbSetPane(0, 'IDX_TNX', '美債')); ok = await right('IDX_TNX'); check('B 2×1：換美債殖利率 → 右格跟著換', ok, await get());
    const key = (v) => x.ev((v) => { const i = document.querySelector('#xqbGrid [data-xqb-input="0"]'); i.value = v; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, v);
    await key('dji'); ok = await right('IDX_DJI'); check('B 格子上面打英文縮寫 dji → 兩格都換道瓊', ok && (await x.ev(() => xqb.panes[0].code)) === 'IDX_DJI', await get());
    check('B 格子上面打的代號：股票照舊、縮寫找得到、亂打的不亂接', JSON.stringify(await x.ev(() => ['2330', 'YM', 'N225', 'TXF', 'nasdaq', 'PJF', 'ABC'].map(xqbIdxCode))) === '["","IDX_FYM","IDX_N225","IDX_TXF","IDX_IXIC","IDX_PJF",""]', await x.ev(() => ['2330', 'YM', 'N225', 'TXF', 'nasdaq', 'PJF', 'ABC'].map(xqbIdxCode)));
    const f = await x.ev(() => { const o = {}; ['道瓊', '日經', '恒生', '韓國', '費城', '殖利率', 'DJI', 'IXIC', 'SOX', 'N225', 'HSI', 'KOSPI', 'TNX', '加權'].forEach((v) => { o[v] = tvmFind(v).map((q) => q[0]); }); return o; });
    check('B 多檔走勢搜尋：中文名稱、英文縮寫都找得到', f['道瓊'].includes('IDX_DJI') && f['道瓊'].includes('IDX_FYM') && f['日經'].includes('IDX_N225') && f['日經'].includes('IDX_FNK') && f['恒生'].includes('IDX_HSI') && f['韓國'].includes('IDX_FKS') && f['費城'][0] === 'IDX_SOX' && f['殖利率'][0] === 'IDX_TNX' && f.DJI[0] === 'IDX_DJI' && f.IXIC[0] === 'IDX_IXIC' && f.SOX.includes('IDX_SOX') && f.N225[0] === 'IDX_N225' && f.HSI.includes('IDX_HSI') && f.KOSPI[0] === 'IDX_KOSPI' && f.TNX[0] === 'IDX_TNX' && f['加權'][0] === 'IDX_TAIEX', f);
  } finally { await close(x, 'B 看盤版面'); ROW.world = {}; ROW.fut = {}; }
}
// ═════════ P：手機 ═════════
async function partP(browser){
  const D = WK, T = D[4]; put('n225', gen(11, 41000, 30, cash(D, [['08:00', 156], ['11:30', 180]]))); put('futym', gen(61, 49900, 10, D.map((d, i) => [d, d, '07:00', i === 4 ? 480 : 1380])), { skip: true, ref: [at(T, '07:00') - 1, 49950] });
  const dev = Object.assign({}, devices['iPhone 13'], { viewport: { width: 390, height: 844 } }); delete dev.defaultBrowserType;
  const x = await open(browser, '/', { device: dev, at: T + 'T15:00:05+08:00' });
  try {
    await x.till(() => typeof mOpenStock === 'function');
    for (const c of [['IDX_N225', '日經 225', 336], ['IDX_FYM', '道瓊期貨', 480]]){
      await x.ev((q) => mOpenStock(q[0], q[1], 'daily'), c); await x.nap(500);
      const b = await x.ev(() => { const e = document.querySelector('#msPer [data-mtf="mtrend"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [e.textContent, Math.round(r.left), Math.round(r.right), innerWidth]; });
      check('P 手機 ' + c[1] + '：週期列有「走勢」，在畫面裡', b && /走勢/.test(b[0]) && b[1] >= 0 && b[2] <= b[3], b);
      if (b) await x.page.click('#msPer [data-mtf="mtrend"]');
      const ok = await x.till((q) => [...document.querySelectorAll('iframe')].some((f) => { try { const w = f.contentWindow; return w.tvOn() && w.tvState.m && w.tvState.m.code === q[0] && w.tvState.m.pts.length === q[2] && w.tvState.g && w.document.documentElement.scrollWidth <= w.innerWidth; } catch (_){ return false; } }), c, 120);
      check('P 手機 ' + c[1] + '：按「走勢」開得起來、沒有左右捲動、不是跳 5 分', ok && await x.ev(() => mShell.stock.tf === 'mtrend'), await x.ev(() => mShell.stock));
      await x.nap(300); await x.shot('p_' + c[0]);
    }
  } finally { await close(x, 'P 手機'); }
}
// ═════════ S：SOXX、台指期、加權沒變 ═════════
async function partS(browser){
  const D15 = at('2026-12-15', '09:00'), a = gen(71, 148, 0.2, [['2026-12-15', '2026-12-15', '09:00', 1440], ['2026-12-16', '2026-12-16', '09:00', 91]], 300), T = '2026-12-16';
  SET.soxx = { m1: send(a).map((b) => (b.ts >= D15 + 864e5 ? Object.assign(b, { ref: 150 }) : b)), m5: agg(send(a), 5), d1: dailyOf(a, true) };
  NAMES.soxx = ['IDX_SOXX', 'SOXX']; NAMES.txf = ['IDX_TXF', '台指期']; NAMES.taiex = ['IDX_TAIEX', '加權'];
  {
    const x = await trend(browser, 'soxx', { at: T + 'T10:30:30+08:00' }), s = x.s;
    check('S SOXX：照舊只畫今天這一盤，09:00 起 91 根、橫軸到 17:00、刻度 9 13 17', x.ok && s.date === T && s.pts.length === 91 && s.pts[90][0] === 90 && s.n === 480 && eq(s.xl, [[0, '9'], [240, '13'], [480, '17']]), { n: s.n, xl: s.xl });
    check('S SOXX：昨收 150、單位「股」、寫「白天盤」、五檔寫美股沒有', s.ref.v === 150 && s.ref.src === '昨收' && s.unit === '股' && /白天盤/.test(s.head) && /美股沒有五檔/.test(s.book) && /美股/.test(s.io), s);
    check('S SOXX：照舊沒有 3 日走勢', x.ok && await x.ev(() => document.querySelector('#tvOvBar [data-ov-days="3"]').disabled));
    await close(x, 'S SOXX');
  }
  {
    const f = gen(72, 23000, 8, [[T, T, '08:45', 300], [T, T, '15:00', 420]], 60), t = gen(73, 23000, 12, [['2026-12-15', '2026-12-15', '09:00', 270], [T, T, '09:00', 90]], 0);
    SET.txf = { m1: send(f).map((b) => Object.assign(b, { ref: 23010 })), m5: agg(send(f), 5), d1: dailyOf(f, true) }; SET.taiex = { m1: agg(send(t), 5), m5: agg(send(t), 5), d1: dailyOf(t, true) };
    const x = await trend(browser, 'txf', { at: T + 'T22:00:10+08:00' }), s = x.s, keys = await x.ev(() => Object.keys(tvState.m.sess).sort().join());
    check('S 台指期夜盤：照舊 15:00～05:00、420 根、昨結、「單盤｜全盤」還在', x.ok && s.n === 840 && s.pts.length === 420 && eq(s.xl.map((q) => q[1]), ['15', '18', '21', '0', '3', '5']) && s.ref.src === '昨結' && s.ref.v === 23010 && keys === 'n,s,step,xl' && await x.ev(() => !!document.querySelector('#tvOvBar [data-ov-i="ses"]')), { n: s.n, xl: s.xl, keys });
    await close(x, 'S 台指期');
    const y = await trend(browser, 'taiex', { at: T + 'T10:30:10+08:00' }), u = y.s;
    check('S 加權：照舊 5 分K、09:00～13:30', y.ok && u.n === 270 && u.pts.length === 18 && u.pts[1][0] === 5 && u.ref.src === '昨收' && u.unit === '', u);
    await close(y, 'S 加權');
  }
}
// ═════════ W：Worker 給美債分K 的昨收（TradingView 現價－漲跌，跟首頁同一個）、3 位小數 ═════════
async function partW(){
  const { pathToFileURL } = require('url'), SRC = pathToFileURL(path.join(__dirname, '..', 'src', 'index.js')).href, real = globalThis.fetch, now0 = Date.now, NOW = Date.parse('2026-12-17T02:00:30+08:00'), J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
  const st = []; ['2026-12-15', '2026-12-16'].forEach((d, i) => { for (let k = 0; k < (i ? 280 : 400); k++) st.push(at(d, '21:20') / 1000 + k * 60); });
  const px = st.map((_, i) => 4.1 + (i % 9) * 0.0034), ask = async (tf, mode) => {
    globalThis.__tvQ = undefined; Date.now = () => NOW;
    globalThis.fetch = async (i) => { const u = String((i && i.url) || i); if (u.includes('/v8/finance/chart/')) return J({ chart: { result: [{ meta: {}, timestamp: st, indicators: { quote: [{ open: px, high: px, low: px, close: px, volume: px.map(() => 0) }] } }] } }); if (u.includes('scanner.tradingview.com')) return J({ data: [{ s: 'TVC:US10Y', d: [4.1288, 4.1, 4.2, 4.05, 0.0238, mode || 'streaming', NOW / 1000 - 5, NOW / 1000 - 5] }] }); return new Response('{}', { status: 404 }); };
    try { const mod = await import(SRC + '?w=' + tf + (mode || '')); return await (await mod.default.fetch(new Request('http://localhost/api/idx-bars/tnx?tf=' + tf + '&_=' + Math.random()), {}, { waitUntil(){} })).json(); } finally { globalThis.fetch = real; Date.now = now0; }
  };
  const m = await ask('1m'), b = m.bars || [], cur = b.filter((x) => x.ts >= at('2026-12-16', '07:00')), old = b.filter((x) => x.ts < at('2026-12-16', '07:00'));
  check('W 美債 1 分K：這一盤每一根帶昨收 4.105（現價 4.1288－漲跌 0.0238），前一天的不帶', cur.length >= 280 && cur.every((x) => near(x.ref, 4.105, 1e-9)) && old.length === 400 && old.every((x) => x.ref === undefined), { c: cur.slice(-1), o: old.slice(-1) });
  check('W 美債：價格留 3 位小數（首頁、圖上都寫 3 位）', b.some((x) => near(x.close, 4.103, 1e-9)) && b.every((x) => near(x.close, Math.round(x.close * 1000) / 1000, 1e-12)) && near(b[b.length - 1].close, 4.129, 1e-9), b.slice(-3));
  const d = await ask('1m', 'delayed_streaming'); check('W TradingView 抓不到即時的：照舊給 K 棒、不帶昨收', (d.bars || []).length === 680 && d.bars.every((x) => x.ref === undefined), (d.bars || []).slice(-1));
}

(async () => {
  html = await renderHome(path.join(__dirname, '..', 'src', 'index.js'));
  const server = await startServer(), browser = PART.some((p) => p !== 'W') ? await chromium.launch() : null, P = { A: partA, U: partU, T: partT, F: partF, D: partD, B: partB, P: partP, S: partS, W: partW, E: partE };
  try { for (const k of PART) if (P[k]){ try { await P[k](browser); } catch (e){ check(k + ' 這一段跑完', false, String(e.stack || e).slice(0, 900)); } } } finally { if (browser) await browser.close(); server.close(); }
  const bad = results.filter((r) => !r).length; console.log('\n' + (bad ? 'FAIL' : 'PASS') + '  ' + (results.length - bad) + '/' + results.length); process.exit(bad ? 1 : 0);
})();
