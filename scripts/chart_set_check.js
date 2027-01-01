// K 線圖設定（2026-12-31）本機檢查：主圖 K 線直接選、原始值｜還原值、240 日三層布林、EMA 500、全部恢復預設。約 50 秒。
// 載入 src/index.js 那個 Worker 產生的網頁，用本機小伺服器開 ?embed=chart（跟看盤版面的格子、選股頁左邊那張圖同一套），資料是這支自己編的（代號 9901、9902）。
// 核對用的數字（還原、週K 月K 合併、布林、EMA）都是這裡另外算的，不是從頁面抄的。
// 跑法：node build/assemble.js && node scripts/chart_set_check.js [只跑名字有這幾個字的]      要留截圖：SHOTS=/某個資料夾
'use strict';
require('./lib/net_guard'); const { seed8, lsp } = require('./lib/slots8');   // 這支沒有自己擋掉的請求，一律不送到正式站
const http = require('http');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const results = [], ONLY = process.argv[2] || '', SHOTS = process.env.SHOTS || '';
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 1100))); }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- 假資料：原始價一份，還原價照「那天之後的還原事件全部乘起來」另外算 ----
const LAST = '2026-12-04', EV = [{ date: '2025-08-12', factor: 0.5 }, { date: '2026-06-15', factor: 0.9 }, { date: '2026-11-26', factor: 0.95 }, { date: '2026-12-18', factor: 0.98 }];   // 分割、除息、分K 看得到的那一次除息、還沒到的除息（已經公告）
function dates(n){ const day = new Date(LAST + 'T00:00:00Z'), out = []; while (out.length < n){ const w = day.getUTCDay(); if (w && w < 6) out.unshift(day.toISOString().slice(0, 10)); day.setUTCDate(day.getUTCDate() - 1); } return out; }
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, r2 = (x) => Math.round(x * 100) / 100, r4 = (x) => Math.round(x * 1e4) / 1e4;
let EVS = EV;   // 伺服器現在知道哪幾次還原事件（換過就是「又多一次除權息」）
const fac = (d, upto) => EVS.reduce((f, e) => (e.date > d && (!upto || e.date <= upto) ? f * e.factor : f), 1);
const RAW = (() => { let p = 100, m = 0; return dates(780).map((ts) => { m = m * 0.9 + (rnd() - 0.5) * 0.012; const o = r2(p * (1 + (rnd() - 0.5) * 0.01)), c = r2(Math.max(5, p * (1 + m + (rnd() - 0.5) * 0.03 - Math.log(p / 100) * 0.002))); p = c; return { ts, open: o, high: r2(Math.max(o, c) * (1 + rnd() * 0.01)), low: r2(Math.min(o, c) * (1 - rnd() * 0.01)), close: c, volume: Math.round(2000 + rnd() * 5000) }; }).map((b) => { const f = EV.reduce((x, e) => (e.date > b.ts && e.date <= LAST ? x * e.factor : x), 1); return Object.assign(b, { open: r2(b.open / f), high: r2(b.high / f), low: r2(b.low / f), close: r2(b.close / f) }); }); })();   // 原始價：除權息那天真的跳空
const adjB = (b, f) => Object.assign({}, b, { open: r4(b.open * f), high: r4(b.high * f), low: r4(b.low * f), close: r4(b.close * f), volume: Math.round(b.volume / f) });
const ADJ = RAW.map((b) => adjB(b, fac(b.ts)));
const M5 = [].concat(...dates(12).map((d) => { const D = RAW.find((b) => b.ts === d); let p = D.open; return Array.from({ length: 54 }, (_, k) => { const m = 540 + 5 * k, o = p, c = r2(k === 53 ? D.close : p * (1 + (rnd() - 0.5) * 0.004)); p = c; return { ts: Date.parse(d + 'T' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ':00+08:00'), open: o, high: Math.max(o, c), low: Math.min(o, c), close: c, volume: 50 + (k * 7) % 90, d }; }); }));
const pick = (B) => B.map((b) => [b.open, b.high, b.low, b.close, b.volume]), close = (a, b) => a.length === b.length && a.every((x, i) => x.every((v, k) => Math.abs(v - b[i][k]) < 2e-4 * Math.max(1, Math.abs(v))));
const agg = (B, key) => { const M = new Map(); B.forEach((b) => { const k = key(b.ts), o = M.get(k); if (!o) M.set(k, [b.open, b.high, b.low, b.close, b.volume]); else { o[1] = Math.max(o[1], b.high); o[2] = Math.min(o[2], b.low); o[3] = b.close; o[4] += b.volume; } }); return [...M.values()]; };
const wk = (d) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); };
const boll = (C, n, k) => C.map((_, i) => { if (i < n - 1) return null; const w = C.slice(i - n + 1, i + 1), m = w.reduce((a, b) => a + b, 0) / n, s = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / n); return [m, m + k * s, m - k * s]; });
const ema = (C, n) => { const a = 2 / (n + 1); let e = null; return C.map((c) => (e = e === null ? c : c * a + e * (1 - a))); };

let html = '', base = '', Q = [], NET = () => 0, M5S = M5;   // NET：這個網址要等多久（毫秒），'x'＝讀不到；M5S：分K 現在有到哪裡
function startServer(){
  const server = http.createServer(async (req, res) => {
    const w = NET(req.url); if (w === 'x'){ res.writeHead(502, { 'content-type': 'application/json' }); res.end('{}'); return; } if (w) await new Promise((r) => setTimeout(r, w));
    const u = new URL(req.url, 'http://localhost'), J = (x) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); };
    if (u.pathname === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(html); return; }
    if (u.pathname.startsWith('/api/bars1d/')){ const a = u.searchParams.get('adj') === '1', l = u.searchParams.get('long') === '1'; Q.push((a ? 'adj' : 'raw') + (l ? ' long' : '')); return J(Object.assign({ status: 'ok', adjusted: a, bars: (a ? (EVS === EV ? ADJ : RAW.map((b) => adjB(b, fac(b.ts)))) : RAW).slice(l ? -780 : a ? -365 : -260) }, a ? { adjust_events: EVS } : {})); }
    if (u.pathname.startsWith('/api/idx-bars/')) return J({ status: 'ok', bars: RAW.slice(-365).map((b) => Object.assign({}, b, { ts: Date.parse(b.ts + 'T13:30:00+08:00') })) });
    if (u.pathname.startsWith('/api/bars5range/')) return J({ status: 'ok', bars: M5S });
    if (u.pathname.startsWith('/api/bars/')) return J({ status: 'ok', bars: M5S.filter((b) => b.d === M5S[M5S.length - 1].d) });   // 這個只給今天的
    if (u.pathname.startsWith('/api/')) return J({});
    res.writeHead(404); res.end('');
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; ok(server); }));
}
async function goto(page, q){
  await page.goto(base + '/?embed=chart&code=9901&name=' + encodeURIComponent('測試股') + (/tf=/.test(q || '') ? '' : '&tf=daily') + (q || ''), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.toast{display:none !important}' });
  await page.evaluate(() => {
    window.T_ok = () => currentChart.isRealBars && currentChart.bars && currentChart.bars.length > 20 && !currentChart.loadingToken && !!currentChart.geom;
    window.T_till = async (f, n) => { for (let i = 0; i < (n || 120); i++){ let v = false; try { v = f(); } catch (_){} if (v) return true; await new Promise((r) => setTimeout(r, 40)); } return false; };
    window.T_open = () => { const p = document.getElementById('maControls'); if (p.hidden) document.getElementById('cmSettingsToggle').click(); renderSettingsPanel(); return p; };
    window.T_btn = (k, v) => document.querySelector('#maControls [data-cset="' + k + '"]' + (v === undefined ? '' : '[data-v="' + v + '"]'));
    window.T_click = async (k, v) => { T_open(); const b = T_btn(k, v); if (!b) return false; b.click(); await new Promise((r) => setTimeout(r, 60)); await T_till(T_ok); await new Promise((r) => setTimeout(r, 60)); return true; };
    window.T_bars = () => currentChart.bars.map((b) => [b.open, b.high, b.low, b.close, b.volume]);
    window.T_sig = () => { redrawAll(); const c = document.getElementById('klineCanvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 7; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7) | 0; return h; };
    window.T_lbl = () => (document.getElementById('cmTfLbl') || {}).textContent || '';
    window.T_tf = async (t) => { switchTimeframe(t); await new Promise((r) => setTimeout(r, 40)); await T_till(() => T_ok() && currentChart.tfSel === t); await new Promise((r) => setTimeout(r, 80)); };
    window.T_ver = async (v) => { kitVerSwitch(v); await new Promise((r) => setTimeout(r, 40)); await T_till(T_ok); await new Promise((r) => setTimeout(r, 80)); };
  });
  await page.evaluate(() => T_till(T_ok)); await page.waitForTimeout(250);
}
async function open(br, opt, q, store, now){
  const ctx = await br.newContext(Object.assign({ timezoneId: 'Asia/Taipei', locale: 'zh-TW', serviceWorkers: 'block' }, opt)), page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(String((e && e.stack) || e).slice(0, 300)));
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await page.addInitScript(lsp); if (store) await page.addInitScript((kv) => { try { if (!sessionStorage.getItem('_s')){ sessionStorage.setItem('_s', '1'); Object.entries(kv).forEach(([k, v]) => localStorage.setItem(k, v)); } } catch (_){} }, seed8(store));
  await page.clock.install({ time: new Date(now || LAST + 'T17:00:00+08:00') }); await goto(page, q);
  return { ctx, page, errs, ev: (f, a) => page.evaluate(f, a) };
}
const PC = { viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1 };

const T = {
  '主圖K線': async (br, n) => {
    const P = await open(br, PC, '&kver=ref'), r = await P.ev(async () => { const o = { sig: {}, key: {}, btn: {} }; const p = T_open(); const row = p.querySelector('.cset'); o.first = row && !row.previousElementSibling || !!(row && row.previousElementSibling && row.previousElementSibling.className === 'set-head'); o.seg = [...p.querySelectorAll('[data-cset="bar"]')].map((b) => b.dataset.v + b.textContent.trim()); o.def = [...p.querySelectorAll('[data-cset="bar"].on')].map((b) => b.dataset.v); for (const v of ['candle', 'tower', 'ohlc', 'ha']){ await T_click('bar', v); o.sig[v] = T_sig(); o.key[v] = [chartBarStyle(), localStorage.getItem('chartRefBarStyle'), T_btn('bar', v).classList.contains('on'), T_btn('bar', v).getAttribute('aria-pressed')]; o.btn[v] = document.querySelector('[data-bar-style]').textContent; } o.shared = localStorage.getItem('chartBarStyle'); return o; });
    check(n + '：設定打開最上面就是「主圖 K 線」：傳統K線、平均K線、寶塔線、美國線直接點；樓梯版內定平均K線', r.first && eq(r.seg, ['candle傳統K線', 'ha平均K線', 'tower寶塔線', 'ohlc美國線']) && eq(r.def, ['ha']), r);
    check(n + '：點哪一種圖就換哪一種（四種畫出來都不一樣）、有記住、圖上面那顆「K棒」跟著變；其他版本的不動', new Set(Object.values(r.sig)).size === 4 && ['candle', 'tower', 'ohlc', 'ha'].every((v) => eq(r.key[v], [v, v, true, 'true'])) && /寶塔/.test(r.btn.tower) && /一般/.test(r.btn.candle) && r.shared === null, r);
    const q = await P.ev(async () => { await T_ver('boll'); T_open(); const o = { def: [...document.querySelectorAll('[data-cset="bar"].on')].map((b) => b.dataset.v) }; await T_click('bar', 'tower'); document.querySelector('[data-bar-style]').click(); renderSettingsPanel(); o.now = [chartBarStyle(), document.querySelector('[data-cset="bar"].on').dataset.v]; await T_ver('ref'); o.ref = chartBarStyle(); return o; });
    check(n + '：布林版內定傳統K線；按圖上面的「K棒」換，設定裡亮的那顆也跟著換；切回樓梯版還是平均K線', eq(q, { def: ['candle'], now: ['ohlc', 'ohlc'], ref: 'ha' }), q);
    check(n + '：沒有程式錯誤', !P.errs.length, P.errs); await P.ctx.close();
  },
  '原始值還原值': async (br, n) => {
    const P = await open(br, PC, '&kver=ref'), ev = P.ev;
    const a = await ev(async () => { const o = {}; T_open(); o.on0 = document.querySelector('[data-cset="adj"].on').dataset.v; o.b0 = T_bars(); o.l0 = T_lbl(); o.s0 = T_sig(); await T_click('adj', '0'); o.on1 = document.querySelector('[data-cset="adj"].on').dataset.v; o.b1 = T_bars(); o.l1 = T_lbl(); const k = chartKitData(); o.kit = k.C.slice(-300); o.st = [...k.tdA.line].slice(-1)[0]; o.vol = k.V.slice(-300); const m = mrlForChart ? 1 : 0; o.ttl = (document.getElementById('regStrip') || {}).innerText || ''; await T_tf('week'); o.w = T_bars(); o.lw = T_lbl(); await T_tf('month'); o.m = T_bars(); await T_tf('daily'); await T_click('adj', '1'); o.b2 = T_bars(); o.s2 = T_sig(); return o; });
    check(n + '：樓梯版內定還原值（跟以前一樣），資料＝還原那一份', a.on0 === '1' && close(a.b0, pick(ADJ)) && /還原/.test(a.l0), [a.on0, a.l0, a.b0.length]);
    check(n + '：點「原始值」：K 棒、量、樓梯線用的收盤都換成原始價那一份，標題不寫「還原」', a.on1 === '0' && close(a.b1, pick(RAW)) && eq(a.kit, RAW.slice(-300).map((b) => b.close)) && eq(a.vol, RAW.slice(-300).map((b) => b.volume)) && !/還原/.test(a.l1) && a.ttl.includes(RAW[779].close.toFixed(1)), [a.on1, a.l1, a.b1.length, a.ttl.slice(0, 200)]);
    check(n + '：週線、月線跟著是原始值（用原始日K 自己合併一次核對）', close(a.w, agg(RAW, wk)) && close(a.m, agg(RAW, (d) => d.slice(0, 7))) && !/還原/.test(a.lw), [a.w.length, a.m.length, a.lw]);
    check(n + '：切回「還原值」：整張跟一開始一模一樣', close(a.b2, pick(ADJ)) && a.s2 === a.s0, [a.s0, a.s2]);
    // 畫線：畫在除息以前那一根的最高、最低 → 換成原始值還是在那一根的最高、最低
    const I = 700, J = 560, d = await ev(async ([I, J]) => { const B = currentChart.bars, t = (i) => B[i].ts, o = {}; cdEnsure(); cdw.pane = 'main'; const it = cdNewItem('trend', [{ t: t(J), p: B[J].low }, { t: t(I), p: B[I].high }]), h = cdNewItem('hline', [{ t: t(J), p: B[779].close }]); cdw.items.push(it, h); cdSave(); const g = () => { cdPaint(); const y = currentChart.geom.yAt, C = currentChart.bars, q = cdw.items.find((x) => x.type === 'trend').pts; return [q[0].p - C[J].low, q[1].p - C[I].high, cdw.items.find((x) => x.type === 'hline').pts[0].p - C[779].close].map((x) => Math.abs(x) < 0.02); }; o.a = g(); await T_click('adj', '0'); o.b = g(); o.raw = currentChart.bars[J].low; await T_click('adj', '1'); o.c = g(); await T_click('adj', '0'); return o; }, [I, J]);
    check(n + '：畫好的線跟著同一份：換成原始值還是釘在那一根的最高、最低，水平線還是在現在的價位；換回來也一樣', eq(d.a, [true, true, true]) && eq(d.b, d.a) && eq(d.c, d.a) && Math.abs(d.raw - RAW[J].low) < 1e-6, d);
    await goto(P.page, '&kver=ref'); const e = await ev(async ([I, J]) => { cdEnsure(); cdPaint(); const C = currentChart.bars, q = cdw.items.find((x) => x.type === 'trend').pts, o = { raw: !currentChart.dailyAdjusted, d: [q[0].p - C[J].low, q[1].p - C[I].high] }; await T_ver('wen'); o.wen = currentChart.dailyAdjusted; T_open(); o.wb = T_bars(); await T_ver('v1'); T_open(); o.v1 = [!!currentChart.dailyAdjusted, document.querySelector('[data-cset="adj"].on').dataset.v]; o.v1n = T_bars(); await T_click('adj', '1'); o.v1a = T_bars(); o.keys = Object.keys(localStorage).filter((k) => /^chartSet/.test(k)).sort(); o.sync = o.keys.every((k) => CSYNC.re.test(k)); await T_click('adj', '0'); return o; }, [I, J]);
    check(n + '：有記住（重開還是原始值，線的位置也對），每個版本各記各的：蔡老師版照舊還原值、K線第一版照舊原始值', e.raw && e.d.every((x) => Math.abs(x) < 0.02) && e.wen && close(e.wb, pick(ADJ).slice(-365)) && eq(e.v1, [false, '0']) && close(e.v1n, pick(RAW).slice(-260)) && close(e.v1a, pick(ADJ).slice(-365)), [e.raw, e.d, e.wen, e.v1, e.v1n.length, e.v1a.length]);
    check(n + '：設定的名字會跟著跨裝置同步', e.keys.length >= 1 && e.sync, e.keys);
    const m = await ev(async () => { await T_ver('ref'); await T_tf('m5'); const o = { b0: T_bars(), l0: T_lbl() }; T_open(); o.on0 = document.querySelector('[data-cset="adj"].on').dataset.v; await T_click('adj', '1'); o.b1 = T_bars(); o.l1 = T_lbl(); o.p1 = [54, 540].map((k) => [chartPrevClose(currentChart.bars, k)]); await T_click('adj', '0'); o.p0 = [54, 540].map((k) => [chartPrevClose(currentChart.bars, k)]); await T_click('adj', '1'); await T_tf('m30'); o.b30 = T_bars().length; o.c30 = currentChart.bars[0].close; await T_tf('m5'); o.b2 = T_bars(); await T_tf('daily'); o.day = !currentChart.dailyAdjusted; return o; }), n0 = m.b0.length, W = M5.slice(-n0);
    check(n + '：分K 內定原始值（跟以前一樣）；點「還原值」：除息那天以前的 K 棒往下還原、那天以後不動，標題寫「還原」，10～60 分跟著；日線的設定各記各的', m.on0 === '0' && n0 > 300 && W[0].d < '2026-11-26' && close(m.b0, pick(W)) && !/還原/.test(m.l0) && close(m.b1, W.map((b) => { const x = adjB(b, fac(b.d, LAST)); return [x.open, x.high, x.low, x.close, x.volume]; })) && /還原/.test(m.l1) && close(m.b2, m.b1) && m.b30 < n0 / 4 && m.day, [m.on0, n0, W[0].d, m.l0, m.l1, m.b1.slice(0, 1), pick(W.slice(0, 1)), m.day]);
    const px = [54, 540].map((k) => { const d = W[k].d, i = RAW.findIndex((b) => b.ts === d), c = RAW[i - 1].close, a = RAW[i - 1].ts, f = EV.reduce((x, e) => (e.date > a && e.date <= d ? x * e.factor : x), 1), g = EV.reduce((x, e) => (e.date > d && e.date <= LAST ? x * e.factor : x), 1); return [[c * f], [c * f * g]]; });
    check(n + '：分K 的漲跌幅，前一天收盤跟看的那一份同一個價位（日線是還原的、分K 是原始的也對得上）', close(m.p0, px.map((x) => x[0])) && close(m.p1, px.map((x) => x[1])), [m.p0, m.p1, px]);
    check(n + '：沒有程式錯誤', !P.errs.length, P.errs); await P.ctx.close();
  },
  '布林240和EMA500': async (br, n) => {
    Q = []; const P = await open(br, PC, '&kver=wen'), ev = P.ev, near = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) < 1e-6 * Math.abs(b));
    const a = await ev(async () => { const o = { s0: T_sig(), n0: currentChart.bars.length }; T_open(); const c = (k) => document.querySelector('#maControls [data-kind="cset-' + k + '"]'); o.def = [c('b240').checked, c('ema500').checked]; c('b240').click(); await new Promise((r) => setTimeout(r, 80)); await T_till(T_ok); o.n1 = currentChart.bars.length; const g = csetBand(currentChart.bars.map((b) => b.close)); o.g = { mid: g.mid, t: g.tiers.map((x) => [x.k, x.up, x.dn]) }; o.s1 = T_sig(); o.leg = document.getElementById('maLegend').textContent; T_open(); c('b240').click(); await new Promise((r) => setTimeout(r, 60)); o.s2 = T_sig(); c('ema500').click(); await new Promise((r) => setTimeout(r, 80)); await T_till(T_ok); o.e = csetEma(currentChart.bars.map((b) => b.close)); o.s3 = T_sig(); o.leg3 = document.getElementById('maLegend').textContent; await T_ver('ref'); T_open(); o.ref = [c('b240').checked, c('ema500').checked]; await T_ver('wen'); T_open(); o.wen = [c('b240').checked, c('ema500').checked]; return o; });
    const C = ADJ.map((b) => b.close), B = [1.5, 2, 3].map((k) => boll(C, 240, k)), E = ema(C, 500);
    check(n + '：兩個內定都沒有開，打開會自己多抓幾年（240 根、500 根才夠算）', eq(a.def, [false, false]) && a.n0 === 365 && a.n1 === 780, [a.def, a.n0, a.n1]);
    check(n + '：240 日三層＝1.5、2、3 倍標準差，每一根都跟另外算的一樣（跟選股頁大龍門、布林同一種算法）；圖有變、上面有寫數值', eq(a.g.t.map((x) => x[0]), [1.5, 2, 3]) && a.g.t.every((x, j) => x[1].every((v, i) => near(v, B[j][i] && B[j][i][1])) && x[2].every((v, i) => near(v, B[j][i] && B[j][i][2]))) && a.g.mid.every((v, i) => near(v, B[0][i] && B[0][i][0])) && a.s1 !== a.s0 && /布林240/.test(a.leg), a.leg.slice(0, 160));
    check(n + '：EMA 500 每一根都跟另外算的一樣，不到 500 根的那一段不畫；圖有變、上面有寫數值', a.e.every((v, i) => (i < 499 ? v === null : near(v, E[i]))) && a.s3 !== a.s2 && new RegExp('EMA500 ' + E[779].toFixed(2).replace('.', '\\.')).test(a.leg3), a.leg3.slice(0, 160));
    check(n + '：每個版本各記各的', eq(a.ref, [false, false]) && eq(a.wen, [false, true]), [a.ref, a.wen]);
    const q = await ev(async () => { await T_ver('wen'); const c = () => document.querySelector('#maControls [data-kind="cset-ema500"]'); T_open(); if (c().checked) c().click(); await T_tf('daily'); const o = { n0: currentChart.bars.length }; T_open(); const p = document.querySelector('#maControls [data-kind="ma-period"]'); p.value = '500'; p.dispatchEvent(new Event('input', { bubbles: true })); p.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 120)); await T_till(T_ok); o.n1 = currentChart.bars.length; o.leg = document.getElementById('maLegend').textContent; return o; });
    check(n + '：均線的數字改成 500：自己多抓幾年，算得出一般的 500 均線', q.n0 === 365 && q.n1 === 780 && q.leg.includes('MA500 ' + (C.slice(-500).reduce((x, y) => x + y, 0) / 500).toFixed(2)), q);
    const w = await ev(async () => { await T_tf('week'); const p = T_open(), r = (k) => p.querySelector('[data-kind="cset-' + k + '"]').closest('.ind-row').textContent; return [r('b240'), r('ema500')]; });
    check(n + '：週線根數不夠，設定裡寫明要幾根、現在幾根', /要 240 根.*現在 \d+ 根/.test(w[0]) && /要 500 根.*現在 \d+ 根/.test(w[1]), w);
    check(n + '：沒有程式錯誤', !P.errs.length, P.errs); await P.ctx.close();
  },
  '恢復預設': async (br, n) => {
    const keep = { watchData: JSON.stringify({ data: { groups: [{ id: 'g1', name: '測試', codes: ['9901', '9902'] }], settings: {} }, version: 1 }), chartDraw_9901: JSON.stringify([{ id: '1', type: 'hline', pts: [{ t: '2026-11-02', p: 90 }], text: '' }]), chartAllOpt_lamps: '0', chartKitBoom: '0', chartRsiOpt_s1: '0', chartMaCfg_wen_daily_5_10_20_60_120_240: '[{"p":7}]', chartFontScale: '1.1', kitLineStyle: '{"td":{"w":5}}', chartSetAll_b240: '1' };
    const own = { chartRefOpt_band: '0', chartRefOpt_hl: '0', chartRefAdd_cloud: '0', chartRefAdd_surge: '1', chartRefSrz_on: '1', chartRefBarStyle: 'tower', chartSetRef_adj: '0', chartSetRef_b240: '1', chartSetRef_ema500: '1', chartVwapCfg_ref: '{"on":{"daily":true}}', chartRefReg_reg: '1', chartKitTowerRef: '1', chartSubpRef: 'twr' };
    const P0 = await open(br, PC, '&kver=ref', keep), s0 = await P0.ev(() => { T_open(); document.getElementById('cmSettingsToggle').click(); return [T_sig(), subpList().join()]; }); await P0.ctx.close();
    const P = await open(br, PC, '&kver=ref', Object.assign({}, keep, own)), ev = P.ev;
    const a = await ev(async () => { const o = { s1: T_sig() }, L = () => { const x = {}; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); x[k] = localStorage.getItem(k); } return x; }; T_open(); T_btn('reset').click(); o.ask = document.querySelector('#maControls .cset-ask').textContent; o.same = JSON.stringify(L()); T_btn('reset-no').click(); o.no = !document.querySelector('#maControls .cset-ask') && T_sig() === o.s1; o.k0 = L(); T_btn('reset').click(); await T_click('reset-yes'); o.k1 = L(); o.sub1 = subpList().join(); o.undo = !!T_btn('undo'); document.getElementById('cmSettingsToggle').click(); await T_till(() => false, 5); o.s2 = T_sig(); T_open(); await T_click('undo'); o.k2 = L(); document.getElementById('cmSettingsToggle').click(); await T_till(() => false, 5); o.s3 = T_sig(); T_open(); T_btn('reset').click(); document.querySelector('#maControls [data-kind="cset-subp"]').click(); await T_click('reset-yes'); o.sub2 = subpList().join(); o.k4 = L(); document.getElementById('cmSettingsToggle').click(); await T_till(() => false, 5); o.s4 = T_sig(); return o; });
    check(n + '：按了先問，寫清楚是哪一版、不會動到什麼；按「取消」什麼都沒變', /樓梯版/.test(a.ask) && /畫線/.test(a.ask) && /自選股/.test(a.ask) && a.no && a.same === JSON.stringify(a.k0), [a.ask, a.no]);
    check(n + '：確定以後：這一版的設定全部清掉；副圖也勾了，整張圖跟第一次打開一模一樣', Object.keys(own).filter((k) => k !== 'chartSubpRef').every((k) => !(k in a.k1)) && a.s2 !== a.s1 && a.s4 === s0[0] && a.s1 !== s0[0], [Object.keys(own).filter((k) => k in a.k1), a.s1, a.s2, a.s4, s0[0]]);
    check(n + '：畫線、自選股、字體大小、線的粗細、其他版本的設定一個都沒動', Object.keys(keep).every((k) => a.k1[k] === keep[k]) && a.k1.chartKitVer === a.k0.chartKitVer, Object.keys(keep).filter((k) => a.k1[k] !== keep[k]));
    check(n + '：副圖選了哪幾格內定不動（只留一格的還是一格），打勾才一起恢復成一開始的 8 格', a.sub1 === 'twr' && a.sub2 === s0[1] && a.sub2.split(',').length === 8 && !('chartSubpRef' in a.k4), [a.sub1, a.sub2, s0[1]]);
    check(n + '：「復原」按了，剛剛清掉的全部回來', a.undo && Object.keys(seed8(own)).every((k) => a.k2[k] === seed8(own)[k]) && a.s3 === a.s1, [a.undo, Object.keys(own).filter((k) => a.k2[k] !== seed8(own)[k])]);
    const w = await ev(async () => { localStorage.setItem('chartSrz_on', '1'); localStorage.setItem('chartKitDots', '0'); await T_ver('wen'); T_open(); T_btn('reset').click(); const t = document.querySelector('#maControls .cset-ask').textContent; await T_click('reset-yes'); return { t, k: ['chartSrz_on', 'chartKitDots', 'chartKitBoom', 'chartMaCfg_wen_daily_5_10_20_60_120_240'].filter((k) => localStorage.getItem(k) !== null), rsi: localStorage.getItem('chartRsiOpt_s1'), all: localStorage.getItem('chartAllOpt_lamps'), on: srzOn('on') }; });
    check(n + '：蔡老師版：跟別的版本共用同一份的，先寫出來是哪幾項；自己的清掉，RSI 版、綜合版自己的不動', /支撐壓力區/.test(w.t) && /共用/.test(w.t) && !w.k.length && w.rsi === '0' && w.all === '0' && !w.on, w);
    check(n + '：沒有程式錯誤', !P.errs.length, P.errs); await P.ctx.close();
  },
  '別的格子': async (br, n) => {
    const P = await open(br, PC, '&kver=ref'), p2 = await P.ctx.newPage(), e2 = []; p2.on('pageerror', (e) => e2.push(String(e).slice(0, 200)));
    await p2.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort())); await goto(p2, '&kver=ref');
    const p3 = await P.ctx.newPage(); await p3.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort())); await goto(p3, '&kver=wen'); const b3 = await p3.evaluate(() => T_bars());
    await P.ev(() => T_click('adj', '0')); await P.ev(async () => { T_open(); document.querySelector('#maControls [data-kind="cset-b240"]').click(); });
    const g = async (raw) => { for (let i = 0; i < 60; i++){ if (await p2.evaluate((r) => T_ok() && !currentChart.dailyAdjusted === r, raw)) break; await p2.waitForTimeout(50); } return p2.evaluate(() => ({ b: T_bars(), l: T_lbl(), leg: document.getElementById('maLegend').textContent })); };
    const a = await g(true); await P.ev(() => T_click('adj', '1')); const b = await g(false);
    check(n + '：看盤版面別的格子（同一版）跟著換成同一份，標題也對；別的版本那一格不動', close(a.b, pick(RAW)) && !/還原/.test(a.l) && /布林240/.test(a.leg) && close(b.b, pick(ADJ)) && /還原/.test(b.l) && close(await p3.evaluate(() => T_bars()), b3), [a.l, a.leg.slice(0, 60), close(a.b, pick(RAW)), b.l]);
    check(n + '：沒有程式錯誤', !P.errs.length && !e2.length, [P.errs, e2]); await P.ctx.close();
  },
  '讀不到和換來換去': async (br, n) => {
    let P = await open(br, PC, '&kver=ref', { chartKitOn: '0', chartRefOpt_band: '0' });
    const a = await P.ev(async () => { T_open(); T_btn('reset').click(); const t = document.querySelector('#maControls .cset-ask').textContent; await T_click('reset-yes'); const on = kitPrefs().on; T_open(); await T_click('undo'); return { t, on, back: [localStorage.getItem('chartKitOn'), localStorage.getItem('chartRefOpt_band')] }; });
    check(n + '：多空工具整個關著時按「全部恢復預設」：會一起打開，先寫明這一項別的版本也共用；復原會關回去', /多空工具/.test(a.t) && /共用/.test(a.t) && a.on && eq(a.back, ['0', '0']), a);
    const b = await P.ev(async () => { kitPrefSet('on', true); T_open(); const o = [], lit = () => [chartBarStyle(), document.querySelector('[data-cset="bar"].on').dataset.v]; o.push(lit()); for (let i = 0; i < 2; i++){ document.querySelector('[data-bar-style]').click(); o.push(lit()); } return o; });
    check(n + '：設定開著的時候按圖上面的「K棒」：設定裡亮的那顆馬上跟著換', b.every((x) => x[0] === x[1]) && new Set(b.map((x) => x[0])).size === 3, b);
    await P.ctx.close();
    NET = (u) => (/bars1d.*adj=1/.test(u) ? 'x' : 0); P = await open(br, PC, '&kver=v1&tf=m5', { chartSetV1_adjm: '1' });
    const c = await P.ev(() => { T_open(); return { row: T_btn('adj', '1').closest('.ind-row').textContent, adj: currentChart.minAdj, l: T_lbl(), b: T_bars().slice(0, 5) }; }); NET = () => 0;
    const c2 = await P.ev(async () => { await T_tf('m15'); T_open(); return { row: T_btn('adj', '1').closest('.ind-row').textContent, adj: currentChart.minAdj }; });
    check(n + '：分K 選了還原值，可是除權息資料讀不到：先畫原始值，設定裡寫明；讀到了那句就不見', !c.adj && !/還原/.test(c.l) && /讀不到/.test(c.row) && c2.adj && !/讀不到/.test(c2.row), [c, c2]); await P.ctx.close();
    NET = (u) => (/bars1d/.test(u) && !/adj=1/.test(u) ? 500 : 0); P = await open(br, PC, '&kver=ref');
    const d = await P.ev(async () => { const w = (x) => new Promise((r) => setTimeout(r, x)); T_open(); T_btn('adj', '0').click(); await w(60); T_btn('adj', '1').click(); await w(900); await T_till(T_ok); return [T_lbl(), currentChart.dailyAdjusted, csetBasis(), currentChart.csetB, currentChart.bars[0].close, currentChart.mrlAdj]; });
    check(n + '：點了原始值、還沒讀完又點回還原值：慢到的那一份不會把記號弄反', /還原/.test(d[0]) && d[1] === true && d[2] === 'a' && d[3] === 'a' && Math.abs(d[4] - ADJ[0].close) < 1e-3 && !d[5], d); await P.ctx.close();
    NET = (u) => (/bars1d\/9901/.test(u) && !/adj=1/.test(u) ? 700 : 0); P = await open(br, PC, '&kver=ref');
    const e = await P.ev(async () => { const w = (x) => new Promise((r) => setTimeout(r, x)); T_open(); currentChart.viewCount = 100; currentChart.viewStart = 300; redrawAll(); T_btn('adj', '0').click(); await w(60); openStockChart('9902', '測試二', 'daily'); await w(300); const r = () => { const v = visibleRange(currentChart.bars.length); return [currentChart.barsCode, v.start, v.count]; }, o = [r()]; await w(900); o.push(r()); return o; }); NET = () => 0;
    check(n + '：往回看的時候換價格、馬上又換股票：新的那一檔照平常停在最新一根，不會跳到以前', e[0][0] === '9902' && e[0][1] + e[0][2] === 780 && eq(e[0], e[1]), e);
    check(n + '：沒有程式錯誤', !P.errs.length, P.errs); await P.ctx.close();
  },
  '新的一次除權息': async (br, n) => {
    const cut = M5.filter((b) => b.d <= '2026-11-25'), day = M5.filter((b) => b.d === '2026-11-26'), raw = cut[cut.length - 1].close;   // 11/26 除息：圖前一天就開著，今天第一批 K 棒進來
    M5S = cut; let P = await open(br, PC, '&kver=ref&tf=m5', { chartSetRef_adjm: '1' }, '2026-11-26T08:50:00+08:00'); M5S = cut.concat(day.slice(0, 6)); await P.page.clock.setSystemTime(new Date('2026-11-26T09:31:00+08:00'));
    const a = await P.ev(async () => { const B0 = currentChart.bars, k = 100, o = { c0: B0[B0.length - 1].close, v0: B0[k].volume, n0: B0.length }; cdEnsure(); cdw.pane = 'main'; cdw.items.push(cdNewItem('trend', [{ t: B0[k].ts, p: B0[k].low }, { t: B0[k + 90].ts, p: B0[k + 90].high }])); cdSave(); cdPaint(); await refreshLiveIntraday(); await T_till(T_ok); const B = currentChart.bars, i = o.n0 - 1; cdPaint(); const q = cdw.items[0].pts; return Object.assign(o, { n1: B.length, c1: B[i].close, v1: B[k].volume, open: B[o.n0].open, line: [q[0].p - B[k].low, q[1].p - B[k + 90].high] }); });
    check(n + '：分K 還原值的圖開著過夜，隔天除息：今天的 K 棒進來，前面的跟著往下還原，接得起來', Math.abs(a.c0 - raw) < 1e-6 && a.n1 === a.n0 + 6 && Math.abs(a.c1 - raw * 0.95) < 2e-3 && a.v1 === Math.round(a.v0 / 0.95) && Math.abs(a.open - day[0].open) < 1e-6, [a, raw]);
    check(n + '：在那張圖上畫好的線也跟著，還是釘在原來那一根的最高、最低', a.line.every((x) => Math.abs(x) < 0.02), a.line); await P.ctx.close(); M5S = M5;
    EVS = EV.slice(0, 2); P = await open(br, PC, '&kver=ref'); const I = 700, J = 560;
    await P.ev(([I, J]) => { const B = currentChart.bars; cdEnsure(); cdw.pane = 'main'; cdw.items.push(cdNewItem('trend', [{ t: B[J].ts, p: B[J].low }, { t: B[I].ts, p: B[I].high }]), cdNewItem('hline', [{ t: B[J].ts, p: B[779].close }])); cdSave(); cdPaint(); }, [I, J]);
    EVS = EV; await goto(P.page, '&kver=ref');
    const g = () => P.ev(([I, J]) => { cdEnsure(); cdPaint(); const B = currentChart.bars, q = cdw.items[0].pts; return [q[0].p - B[J].low, q[1].p - B[I].high, cdw.items[1].pts[0].p - B[779].close]; }, [I, J]), b = [await g()]; await P.ev(() => { T_open(); return T_click('adj', '0'); }); b.push(await g());   // 水平線＝現在的價位：已經過的除息不動它，剛公告的跟著現在那根一起還原
    check(n + '：日線還原值畫的線，之後又多兩次除息（一次已經過了、一次剛公告，整條往下還原）：線跟著，還是釘在原來那兩根；換成原始值也對；水平線還是那個價位', b.every((x) => x.every((v) => Math.abs(v) < 0.02)), b);
    check(n + '：沒有程式錯誤', !P.errs.length, P.errs); await P.ctx.close();
  },
  '手機和指數': async (br, n) => {
    for (const [nm, dev] of [['手機', 'iPhone 13'], ['iPad', 'iPad Pro 11']]){
      const P = await open(br, devices[dev], '&kver=wen&mobile=1'), r = await P.ev(async () => { const p = T_open(), W = p.clientWidth, o = { vis: !p.hidden, bad: [], ver: kitVerKey(), def: document.querySelector('[data-cset="adj"].on').dataset.v }; p.querySelectorAll('.cset button, .cset .ind-row').forEach((b) => { const q = b.getBoundingClientRect(), R = p.getBoundingClientRect(); if (q.right > R.right + 1 || q.left < R.left - 1 || (b.tagName === 'BUTTON' && (q.height < 32 || b.scrollWidth > b.clientWidth + 1))) o.bad.push([b.textContent.slice(0, 12), Math.round(q.width), Math.round(q.height), Math.round(q.right - R.right)]); }); o.over = p.scrollWidth - p.clientWidth; const s0 = T_sig(); await T_click('bar', 'ha'); o.chg = T_sig() !== s0; await T_click('bar', 'candle'); o.back = T_sig() === s0; await T_click('adj', '0'); o.raw = !currentChart.dailyAdjusted; await T_click('adj', '1'); T_btn('reset').click(); o.ask = document.querySelector('.cset-ask').getBoundingClientRect().right <= p.getBoundingClientRect().right + 1; return o; });
      check(n + '：' + nm + '的設定也能用：按鈕夠大、沒有超出去、點了有換', r.vis && !r.bad.length && r.over <= 1 && r.chg && r.back && r.raw && r.ask && r.def === '1' && !P.errs.length, [r, P.errs]);
      if (SHOTS) await P.page.screenshot({ path: SHOTS + '/set_' + (nm === '手機' ? 'phone' : 'ipad') + '.png' });
      await P.ctx.close();
    }
    { const P = await open(br, devices['iPhone 13'], ''); await P.page.goto(base + '/?shell=0', { waitUntil: 'domcontentloaded' }); await P.page.waitForFunction(() => typeof openStockChart === 'function');
      const y = await P.ev(async () => { const w = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 40)); }, st = () => [CHART_WINDOW_MODE, !!currentChart.dailyAdjusted, currentChart.bars && currentChart.bars[0].close, currentChart.bars && currentChart.bars.length]; openStockChart('9901', '測試股', 'daily'); await w(() => currentChart.isRealBars && !currentChart.loadingToken); const o = [st()]; localStorage.setItem('chartSet' + csetVK() + '_adj', '0'); csyncRefreshPage('t'); await w(() => !currentChart.dailyAdjusted && !currentChart.loadingToken); o.push(st()); return o; });
      check(n + '：手機舊版（圖開在同一頁）：別台改成原始值同步過來，資料跟著換，不會只有設定變', eq(y, [[false, true, ADJ[415].close, 365], [false, false, RAW[415].close, 365]]), y); await P.ctx.close(); }
    const P = await open(br, PC, '&kver=ref', { chartDraw_IDX_TAIEX: JSON.stringify([{ id: '1', type: 'hline', pts: [{ t: Date.parse('2026-11-02T13:30:00+08:00'), p: 90 }], text: '' }]) }); Q = []; const x = await P.ev(async () => { openStockChart('IDX_TAIEX', '加權指數', 'daily'); await new Promise((r) => setTimeout(r, 300)); await T_till(T_ok); cdEnsure(); cdPaint(); await new Promise((r) => setTimeout(r, 200)); T_open(); const b = [...document.querySelectorAll('[data-cset="adj"]')]; return { dis: b.every((y) => y.disabled), t: b[0].closest('.ind-row').textContent, line: cdw.items.map((y) => y.pts[0].p), basis: currentChart.csetB }; });
    check(n + '：指數沒有還原值：兩顆不能按，寫明原因', x.dis && /指數/.test(x.t), x);
    check(n + '：以前在指數上畫的線照舊：價位不變，也不會多問一次還原日線', eq(x.line, [90]) && x.basis === 'r' && !Q.length, [x.line, x.basis, Q]); if (SHOTS){ await goto(P.page, '&kver=ref'); await P.ev(() => T_open()); await P.page.screenshot({ path: SHOTS + '/set_pc.png' }); }
    check(n + '：沒有程式錯誤', !P.errs.length, P.errs); await P.ctx.close();
  },
};
(async () => {
  html = await renderHome(); const server = await startServer(), br = await chromium.launch(), t0 = Date.now();
  for (const [n, f] of Object.entries(T)){ if (ONLY && !n.includes(ONLY)) continue; try { await f(br, n); } catch (e) { check(n + '（整段跑不完）', false, String((e && e.stack) || e).slice(0, 600)); } }
  await br.close(); server.close(); const bad = results.filter((x) => !x).length; console.log('\n' + (results.length - bad) + ' 項過，' + bad + ' 項沒過（' + Math.round((Date.now() - t0) / 1000) + ' 秒）'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL  檢查自己壞掉：' + (e && e.stack || e)); process.exit(1); });
