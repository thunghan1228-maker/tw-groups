// 選股頁（/pick）「日｜週｜月」後面那顆「共振」本機檢查（2026-12-31：同一個條件，日線、週線、月線同一天都成立）。約 50 秒。
// 載入 src/index.js 產生的網頁，用 Playwright 當成正式站打開；資料全部是這支自己編的（股票 91xx、92xx，ETF 0091xx，名稱都是「測試…」）。
// 檢查：技術那五頁每一顆（含下拉、多空）＝另外拿後端那三份原始名單自己取交集；量門檻、籌碼篩選；標籤換成共振、日線；且或排除；存成「我的條件」、重開、手機同一份名單；
//   最上面那顆「雙助漲共振」（沒點以前不多讀週線、月線）；月線根數不夠的寫清楚、雙助漲改用後端的 dual20；後端還沒更新、三份不是同一天、讀不到；前一天；ETF 專區；三種寬度不破版。
// 跑法：node build/assemble.js && node scripts/pick_reso_check.js      要留截圖：SHOTS=/某個資料夾
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', PREV = '2026-12-16', SHOTS = process.env.SHOTS || '', TF = ['d', 'w', 'm'];
const results = [];
function check(name, ok, detail){
  results.push(!!ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1400)));
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), srt = (a) => a.slice().sort();
let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const CODES = Array.from({ length: 90 }, (_, i) => String(9101 + i)).concat(Array.from({ length: 50 }, (_, i) => String(9201 + i))), ETFS = Array.from({ length: 48 }, (_, i) => '0091' + String(10 + i));
const EF = ['code', 'name', 'mkt', 'kind', 'close', 'chg', 'pct', 'vol', 'v20', 'vr', 'value', 'foreign', 'trust', 'dealer'];
const MA = (() => { const N = [5, 10, 20, 50, 60, 120, 240], B = [20, 50, 60, 120, 240]; return ['c', 'c1', ...N.flatMap((n) => ['e' + n, 'e' + n + '_1']), ...B.flatMap((n) => ['m' + n, 'm' + n + '_1', 's' + n, 's' + n + '_1']), 't9', 't9_1', 'k26', 'k26_1', 'v', 'v20']; })();
const LONG = /^(lamp|dual_|cloud2_(dual|or)|k3_flat|k_ha_stair|ma_on(60|120|240|all)|ma_up(60|120|240)|hi(60|120|240)|bl|gate|quad|stair4)/;   // 假裝月線根數不夠的那幾條
let KEYS = [], BOTH = [], data = null;   // BOTH＝不分多空的那幾條：後端 _u、_d 兩份名單一樣
function conds(codes, date, tf, salt, etf){
  seed = salt * 7 + tf.charCodeAt(0); const C = {}, none = {}, hot = codes.map((c, i) => i % 3 === 0);   // 三分之一的股票比較常成立，三種週期的交集才不會都是 0
  KEYS.concat('dual20').forEach((k) => ['_u', '_d'].forEach((e) => { const p = 0.12 + rnd() * 0.25, a = []; codes.forEach((c, i) => { if (rnd() < (hot[i] ? 0.75 : p)) a.push(i); }); if (tf === 'm' && LONG.test(k)) none[k + e] = '要 56 根月K，現在最多只有 39 根'; else if (etf && k === 'limit') none[k + e] = 'ETF 沒有這一條（每一種 ETF 的漲跌幅限制不一樣）'; else if (tf !== 'd' && k === 'limit') none[k + e] = '週線、月線沒有漲停、跌停'; else C[k + e] = a; }));
  BOTH.forEach((k) => { if (C[k + '_u']) C[k + '_d'] = C[k + '_u']; });
  const sg = codes.map((c, i) => (hot[i] ? 1 : rnd() < 0.5 ? 1 : -1)), up = sg.map((x) => x * ri(0, 7)); [3, 5].forEach((n) => { C['up' + n + '_u'] = up.map((x, i) => (x >= n ? i : -1)).filter((i) => i >= 0); C['up' + n + '_d'] = up.map((x, i) => (x <= -n ? i : -1)).filter((i) => i >= 0); });   // 連漲 3、5 天跟 runs 是同一件事
  return { status: 'ok', v: 1, date, tf, complete: true, asOf: { price: date, inst: date, margin: date, lend: date, holder: date, hedge: date }, codes, conds: C, none, quad: { bits: [], u: codes.map((c, i) => [i, ri(1, 15)]), d: [] }, runs: { ha: sg.map((x) => x * ri(1, 5)), hb: sg.map(() => (rnd() < 0.7 ? ri(1, 9) : 0)), up } };
}
function maRaw(codes, date, tf, salt){ seed = salt * 19 + tf.charCodeAt(0); return { status: 'ok', v: 1, date, tf, complete: true, sig: 'x', note: '', fields: MA, codes, rows: codes.map((c, i) => MA.map((f) => (/^s\d/.test(f) ? ri(1, 9) : f === 'e10' && i % 3 === 0 ? 120 : ri(9000, 11000) / 100))) }; }
function world(date, salt){
  seed = salt; const nm = (c) => '測試股' + c, bm = {}, lamp = [], band = [], cs = {}, bc = {}, vol = {}, av = {};
  CODES.forEach((c) => { const d = ri(-900, 900) || 1, v = vol[c] = rnd() < 0.2 ? ri(100, 499) : ri(500, 9000), a = av[c] = rnd() < 0.25 ? ri(100, 499) : ri(500, 9000), px = ri(20, 400), s = Math.sign(d);
    bm[c] = [nm(c), s * ri(1, 9), d, d * 3, d * 5, d * 8, d * px / 10, d * px, d * px * 2, v, v * 5, v * 10, v * 20, a, 90000, px, ri(-90, 90) / 10];
    lamp.push([c, nm(c), px, 1, a, s * ri(0, 4), 0, 0, [0, 0, 0, 0, 0], [s, s, s, s], v]); band.push([c, nm(c), px, ri(-90, 90) / 10, v, a, rnd() * 4, ri(-120, 120) / 10, 0, 0.5, 20, 1, 0, 5, 1, v, 1]); bc[c] = [1, 1, 1, 1, 1];
    cs[c] = { name: nm(c), group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: ri(-5, 5), trust: 0, dealer: 0, total: 0, retail: 0 }, close: px, prevClose: px - 1, changePct: 1, volume: v, foreign: ri(-900, 900), trust: ri(-300, 300), dealer: 0, total: 0, retail: 0, mf: { net: 1, pct: 1 } }; });
  return { vol, av, bm: { status: 'ok', date, updated: date + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'], rows: bm },
    lamp: { status: 'ok', date, complete: true, windows: [13, 21, 34, 55], fields: ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], rows: lamp }, band: { status: 'ok', date, live: false, session: false, asOf: null, fields: ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'], rows: band },
    chips: { status: 'ok', date, dates: [DATE, PREV], institutionalDates: [DATE, PREV], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: cs }, bc: { status: 'ok', date, late: 0, cols: ['streak', 'c1', 'c5', 'c10', 'c20'], rows: bc } };
}
const S0 = world(DATE, 41), S1 = world(PREV, 42);
const E = (date, salt) => { seed = salt; return { status: 'ok', date, prev: date === DATE ? PREV : '2026-12-15', fields: EF, note: '', instDate: date, rows: ETFS.map((c) => [c, '測試' + c, '市', '股票型', 20, 1, 1, ri(1, 9000), ri(1, 9000), 1, ri(1, 900), 1, 1, 1]) }; }, E0 = E(DATE, 31), E1 = E(PREV, 32);
function build(){ const mk = (codes, salt, etf) => ({ [DATE]: Object.fromEntries(TF.map((t) => [t, conds(codes, DATE, t, salt, etf)])), [PREV]: Object.fromEntries(TF.map((t) => [t, conds(codes, PREV, t, salt + 1, etf)])) }), ma = (codes, salt) => ({ [DATE]: Object.fromEntries(TF.map((t) => [t, maRaw(codes, DATE, t, salt)])), [PREV]: Object.fromEntries(TF.map((t) => [t, maRaw(codes, PREV, t, salt + 1)])) }); data = { stk: mk(CODES, 51, false), etf: mk(ETFS, 61, true), mS: ma(CODES, 71), mE: ma(ETFS, 81) }; }
// ---- 另外寫的答案：直接拿那三份原始資料取交集（不用網頁算好的）----
const at = (P, k) => (P.conds[k] ? new Set(P.conds[k].map((i) => P.codes[i])) : null);
const gate = (day, n, a) => { const W = day === DATE ? S0 : S1; return (c) => W[a ? 'av' : 'vol'][c] >= n; };
function reso(key, day, n, a, etf){ const s = TF.map((t) => at((etf ? data.etf : data.stk)[day][t], t === 'm' && /^dual_on/.test(key) ? key.replace('dual_on', 'dual20') : key)); return s.some((x) => !x) ? null : [...s[0]].filter((c) => s[1].has(c) && s[2].has(c) && (etf || gate(day, n === undefined ? 500 : n, a)(c))).sort(); }
let html = '';
async function open(browser, st, o){
  o = o || {}; st.q = st.q || []; st.errs = st.errs || [];
  const ctx = await browser.newContext(Object.assign({ viewport: o.vp || { width: 1536, height: 900 }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.phone ? devices[o.phone] : {}));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('seed')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('seed', '1'); } catch (_){} }, Object.assign({ chipAsof: 'day', watchData: JSON.stringify({ data: { groups: [], settings: {}, conds: o.conds || [] }, version: 0 }), condsIn: '1' }, o.kv || {}));
  await ctx.clock.install({ time: new Date('2026-12-17T14:30:00Z') });
  const J = (r, j, s) => r.fulfill({ status: s || 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(j) }), q = (r) => new URL(r.request().url()).searchParams;
  await ctx.route('**/*', (r) => (r.request().url().startsWith(O) ? r.fallback() : r.fulfill({ status: 204, body: '' })));
  await ctx.route((u) => u.origin === O && !u.pathname.startsWith('/api/'), (r) => { const u = new URL(r.request().url()); return u.pathname === '/' || u.pathname === '/pick' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: /embed=chart/.test(u.search) ? '<!doctype html><title>圖</title>' : html }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route((u) => u.origin === O && u.pathname.startsWith('/api/'), (r) => J(r, {}));
  const day = (r) => { const p = q(r); return p.get('date') === PREV || p.get('day') === 'prev' ? PREV : DATE; };
  for (const [u, k] of [['chips-daily', 'chips'], ['broker-main', 'bm'], ['broker-count', 'bc'], ['lamp4', 'lamp'], ['band-board', 'band']]) await ctx.route('**/api/' + u + '**', (r) => J(r, (day(r) === PREV ? S1 : S0)[k]));
  await ctx.route('**/api/stock-models**', (r) => J(r, { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [{ key: 't1', name: '測試模型', cat: 'chip', side: 'long', recent: [], picks: [] }] }));
  await ctx.route('**/api/inst-rank**', (r) => J(r, { status: 'ok', date: DATE, markets: ['OTC', 'TSE'], rows: [] }));
  await ctx.route('**/api/pick-conds**', (r) => { const p = q(r), tf = p.get('tf') || 'd', e = p.get('u') === 'etf'; st.q.push('pc:' + tf); if (!data) return J(r, { status: 'warming', date: null }); if (st.mode === '404') return J(r, { detail: 'Not Found' }, 404); let j = (e ? data.etf : data.stk)[day(r)][tf]; if (st.mode === 'old' && tf === 'm'){ const c = Object.assign({}, j.conds); delete c.dual20_u; delete c.dual20_d; j = Object.assign({}, j, { conds: c }); } if (st.mode === 'late' && tf === 'w') j = data.stk[PREV].w; return J(r, j); });
  await ctx.route('**/api/pick-ma**', (r) => { const p = q(r), tf = p.get('tf') || 'd'; st.q.push('ma:' + tf); return J(r, (p.get('u') === 'etf' ? data.mE : data.mS)[day(r)][tf]); });
  await ctx.route('**/api/etf-list**', (r) => J(r, day(r) === PREV ? E1 : E0));
  const page = await ctx.newPage(); page.on('pageerror', (e) => st.errs.push(String(e).slice(0, 300)));
  await page.goto(O + (o.phone ? '/' : '/pick'), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  await page.evaluate(() => {
    window.T_nap = (n) => new Promise((r) => setTimeout(r, n));
    window.T_till = async (f, n) => { for (let i = 0; i < (n || 120); i++){ if (f()) return true; await T_nap(50); } return false; };
    window.T_ready = () => T_till(() => SPK.P && STK.a.chips && BMF.data && LMP.data && BND.now && (PCF.d.now || PCF.d.nil || PCF.d.off));
    window.T_tab = (k) => document.querySelector('#sptTabs [data-spk-tab="' + k + '"]').click();
    window.T_tf = async (k) => { const b = document.querySelector('#sptTech [data-spk-tfall="' + k + '"]'); if (!b) return false; b.click(); const F = () => (SPK.etf ? [PCFE, PMFE] : [PCF, PMF]), E = SPK.etf ? [PCFE, PMFE] : [PCF, PMF]; return k !== 'x' || T_till(() => E[0].w.now && E[0].m.now && (SPK.tab !== 'ma' || (E[1].d.now && E[1].w.now && E[1].m.now)) && [...document.querySelectorAll('#sptBody .spk-c[data-spk-c^="日週月"] b')].every((x) => x.textContent !== '…')); };
    window.T_pills = () => [...document.querySelectorAll('#sptBody [data-spk-c]')].map((x) => ({ n: x.dataset.spkC, v: x.querySelector('b').textContent, tip: x.title }));
    window.T_el = (n) => [...document.querySelectorAll('#sptBody [data-spk-c], #spkQr [data-spk-c]')].find((x) => x.dataset.spkC === n) || null;
    window.T_set = (n) => { const o = SPK.P.by[n]; return o && o.m && !o.no ? [...o.m.keys()].map(String).sort() : null; };
    window.T_list = () => spkIn(() => { const R = spkRows(SPK.side, SPK.P); return R.codes ? R.codes.slice().sort() : null; });
    window.T_dom = () => [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => x.dataset.spkCode).sort();
    window.T_chg = (el, v) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
    window.T_clr = () => document.querySelector('[data-spk-clrall]').click();
    window.T_shot = () => 0;
  });
  return { ctx, page };
}

(async () => {
  html = await renderHome(); const browser = await chromium.launch(), st = {}, t00 = Date.now();
  // 先開一次空的：跟網頁拿條件表（哪個名稱對哪個 key），假資料照這些 key 編
  { const { ctx, page } = await open(browser, {}); [KEYS, BOTH] = await page.evaluate(() => { const s = new Set(), b = new Set(), one = (x) => { s.add(x[0]); if (!x[2]) b.add(x[0]); }; [SPT_MA, SPT_K, SPT_IND, SPT_PW].forEach((t) => t.forEach((r) => r[1].forEach(one))); [SPT_V, SPT_LP, SPT_PX].forEach((t) => t.forEach(one)); Object.values(SPT_PD).forEach((F) => F.v.forEach((n) => one(F.x(n)))); Object.values(SPT_FM).forEach((F) => { if (F.pc) (F.p.length ? F.p[0][2] : [0]).forEach((v) => s.add(F.pc([v]))); }); ['up3', 'up5'].forEach((k) => s.add(k)); return [[...s], [...b]]; }); await ctx.close(); build(); }
  const { ctx, page } = await open(browser, st), ev = (f, a) => page.evaluate(f, a), shot = async (n) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/reso_' + n + '.png' }); };
  check('頁面開得起來', await ev(() => T_ready()), st.errs);

  // ===== A. 第四顆、最上面那顆；沒點以前不多讀 =====
  await ev(() => T_nap(300));
  const a1 = await ev(async () => { const q = [...document.querySelectorAll('#spkQr [data-spk-c]')].map((x) => [x.dataset.spkC, x.childNodes[0].textContent, x.querySelector('b').textContent]), o = { q }; T_tab('ma'); o.seg = [...document.querySelectorAll('#sptTech [data-spk-tfall]')].map((x) => x.textContent + x.dataset.spkTfall); return o; });
  check('技術那幾頁是「日｜週｜月｜共振」四顆；最上面那一排多一顆「雙助漲共振（日週月）」；沒點以前不讀週線、月線，數字寫「點我」', eq(a1.seg, ['日d', '週w', '月m', '共振x']) && eq(a1.q[a1.q.length - 1], ['日週月・均線・雙助漲', '雙助漲共振（日週月）', '點我']) && !st.q.some((x) => /pc:[wm]/.test(x)), { a1, q: st.q });

  // ===== B. 每一顆＝另外取的交集 =====
  const names = await ev(() => { const o = {}; const add = (tab, x) => { o[tab + '・' + x[1]] = [x[0], 'u']; if (x[2]) o[tab + '・' + x[2]] = [x[0], 'd']; else o[tab + '・' + x[1]] = [x[0], 'both']; }; [['均線', SPT_MA], ['K線', SPT_K], ['指標', SPT_IND], ['萬紫千紅', SPT_PW]].forEach((t) => t[1].forEach((r) => r[1].forEach((x) => add(t[0], x)))); [SPT_V, SPT_LP, SPT_PX].forEach((t) => t.forEach((x) => add('量價', x))); Object.values(SPT_PD).forEach((F) => F.v.forEach((n) => add('量價', F.x(n)))); return o; });
  const wantOf = (n, sd, day, g, a, etf) => { const b = n.slice(4), x = names[b]; if (!x) return undefined; const k = x[0] + (x[1] === 'both' ? (sd === 's' ? '_d' : '_u') : '_' + x[1]); return reso(k, day, g, a, etf); };
  for (const sd of ['b', 's']){
    const bad = [], seen = { n: 0, none: 0, zero: 0, other: [] };
    for (const tab of ['pv', 'ind', 'ma', 'k', 'pw']){
      await ev(async ([sd, tab]) => { document.querySelector('[data-spk-side="' + sd + '"]').click(); T_tab(tab); await T_tf('w'); await T_nap(30); }, [sd, tab]);
      const w = await ev(() => T_pills().map((x) => x.n.replace(/^週・/, ''))), ok = await ev(() => T_tf('x')), p = await ev(() => T_pills().map((x) => Object.assign(x, { set: T_set(x.n) })));
      const day1 = p.filter((x) => !/^日週月・/.test(x.n)).map((x) => x.n);
      if (!ok || !eq(p.map((x) => x.n.replace(/^日週月・/, '')), w)) bad.push([tab, '按鈕跟週線那一頁不一樣', ok]);
      if (day1.some((n) => !/^量價・(排行|成交|週轉率前|漲幅前|跌幅前|量比前|熱門股|當沖率百大|注意股)|^[^・]*$/.test(n))) bad.push([tab, '有沒加日週月的', day1]);
      p.filter((x) => /^日週月・/.test(x.n)).forEach((x) => { const want = wantOf(x.n, sd, DATE); if (want === undefined){ seen.other.push(x.n.slice(4)); return; } seen.n++; if (want === null){ seen.none++; if (x.v !== '—' || !/月線.*要 56 根月K，現在最多只有 39 根|沒有漲停/.test(x.tip)) bad.push([x.n, x.v, x.tip.slice(-80)]); return; } if (!want.length) seen.zero++; if (!eq(x.set, want) || x.v !== String(want.length)) bad.push([x.n, x.v, want.length]); });
    }
    check((sd === 'b' ? '多方' : '空方') + '：量價、指標、均線、K線、萬紫千紅每一顆的檔數和名單＝日、週、月三份原始名單自己取交集（過 500 張）；月線根數不夠的寫「—」和原因；按鈕跟週線那一頁同一套', !bad.length && seen.n > 90 && seen.none > 15 && seen.zero < seen.n / 3, { bad: bad.slice(0, 6), seen: [seen.n, seen.none, seen.zero] });
  }
  const oth = await ev(async () => { document.querySelector('[data-spk-side="b"]').click(); const o = {}; for (const t of ['k', 'ma']){ T_tab(t); await T_tf('x'); T_pills().forEach((x) => { o[x.n] = [x.v, T_set(x.n)]; }); } return o; });
  // 平均K 翻紅的下拉、連漲、EMA：自己從 runs、pick-ma 的原料算
  const R3 = (f) => { const s = TF.map((t) => { const P = data.stk[DATE][t]; return new Set(P.codes.filter((c, i) => f(P.runs.ha[i], P.runs.hb[i], P.runs.up[i]))); }), G = gate(DATE, 500); return [...s[0]].filter((c) => s[1].has(c) && s[2].has(c) && G(c)).sort(); };
  const M3 = (f, day) => { const s = TF.map((t) => { const P = data.mS[day || DATE][t], g = (r, k) => r[MA.indexOf(k)]; return new Set(P.codes.filter((c, i) => f((k) => g(P.rows[i], k)))); }), G = gate(day || DATE, 500); return [...s[0]].filter((c) => s[1].has(c) && s[2].has(c) && G(c)).sort(); };
  const w1 = [['日週月・K線・平均K翻紅・3根綠以內', R3((a, b) => a > 0 && b > 0 && b <= 3)], ['日週月・K線・平均K翻綠・3根紅以上', R3((a, b) => a < 0 && b >= 3)], ['日週月・K線・連漲3天', R3((a, b, u) => u >= 3)], ['日週月・均線・EMA10高於EMA50', M3((g) => g('e10') > g('e50'))], ['日週月・均線・收盤高於EMA5', M3((g) => g('c') > g('e5'))]];
  check('有下拉的（平均K翻紅幾根、連漲幾天、EMA）也是三種週期取交集', w1.every(([n, w]) => oth[n] && eq(oth[n][1], w) && oth[n][0] === String(w.length)) && w1.some((x) => x[1].length > 3), w1.map(([n, w]) => [n, w.length, oth[n] && oth[n][0]]));

  // ===== C. 名單、標籤、下拉、量門檻、籌碼篩選 =====
  const c1 = await ev(async () => { const o = {}; T_clr(); T_tab('ma'); await T_tf('x'); const n = '日週月・均線・多頭排列'; T_el(n).click(); await T_nap(80); o.sel = SPK.sel.b.slice(); o.l = T_list(); o.dom = T_dom(); o.cnt = document.querySelector('#spkSel .spk-cnt').textContent; const s = document.querySelector('#spkSel select[data-spk-tfc]'); o.opt = [...s.options].map((x) => x.value + x.textContent); o.now = s.value; o.tn = document.querySelector('#spkSel .spk-tag .tn').textContent; o.tip = SPK.P.by[n].tip;
    T_chg(s, 'd'); await T_nap(80); o.d = [SPK.sel.b.slice(), T_list()]; T_chg(document.querySelector('#spkSel select[data-spk-tfc]'), 'x'); await T_nap(80); o.x = [SPK.sel.b.slice(), T_list()];
    const e = document.querySelector('#sptBody [data-spk-fm="xo"][data-i="0"]'); T_el('日週月・均線・EMA10高於EMA50').click(); await T_nap(50); T_chg(document.querySelector('#sptBody [data-spk-fm="xo"][data-i="0"]'), '20'); await T_nap(80); o.fm = [SPK.sel.b.slice(), T_list()]; return o; });
  const o1 = reso('ma_order_u', DATE), e1 = M3((g) => g('e20') > g('e50'));
  check('點了：名單、檔數＝交集；下面的標籤是「共振」，可以換成日、週、月再換回來；換 EMA 的數字，條件跟著換', eq(c1.sel, ['日週月・均線・多頭排列']) && o1.length > 2 && eq(c1.l, o1) && eq(c1.dom, o1) && c1.cnt === o1.length + ' 檔' && eq(c1.opt, ['d日', 'w週', 'm月', 'x共振']) && c1.now === 'x' && c1.tn === '均線・多頭排列' && /日線、週線、月線/.test(c1.tip) && eq(c1.d[0], ['均線・多頭排列']) && eq(c1.d[1], [...at(data.stk[DATE].d, 'ma_order_u')].filter(gate(DATE, 500)).sort()) && eq(c1.x, [['日週月・均線・多頭排列'], o1]) && eq(c1.fm, [['日週月・均線・多頭排列', '日週月・均線・EMA20高於EMA50'], o1.filter((c) => e1.includes(c))]), c1);
  await shot('ma');
  const c2 = await ev(async () => { const o = {}; T_clr(); T_el('日週月・均線・多頭排列').click(); const v = document.getElementById('spkVol'); sptVolSet('0'); await T_nap(80); o.v0 = T_list(); sptVolSet('2000'); document.querySelector('[data-spk-volby="a"]').click(); await T_nap(80); o.a = T_list(); sptVolSet(''); document.querySelector('[data-spk-volby="d"]').click(); await T_nap(60); T_chg(document.querySelector('#sptTech [data-spk-chip]'), 'm3'); await T_nap(100); o.chip = T_list(); o.num = T_el('日週月・均線・多頭排列').querySelector('b').textContent; o.set = [...(SPK.P.by['大主力・主連3'].m || new Map()).keys()].sort(); T_clr(); return o; });
  check('量門檻（0＝不限、20 日均量 2000 張）、籌碼篩選：名單、按鈕數字都對', eq(c2.v0, reso('ma_order_u', DATE, 0)) && eq(c2.a, reso('ma_order_u', DATE, 2000, true)) && eq(c2.chip, o1.filter((c) => c2.set.includes(c))) && c2.num === String(c2.chip.length), c2);
  const c3 = await ev(async () => { const o = {}; T_clr(); T_tab('k'); await T_tf('d'); T_el('K線・平均K線呈紅K').click(); await T_tf('x'); T_el('日週月・K線・平均K線呈紅K').click(); await T_nap(60); T_chg(document.querySelectorAll('#spkSel select[data-spk-op]')[1], 'x'); await T_nap(80); o.sel = SPK.sel.b.slice(); o.l = T_list(); return o; }), k0 = reso('k_ha_on_u', DATE);
  check('日線要符合、共振的「排除」：剩下日線有、但不是三種都有的', eq(c3.l, [...at(data.stk[DATE].d, 'k_ha_on_u')].filter(gate(DATE, 500)).filter((c) => !k0.includes(c)).sort()) && k0.length > 0, [c3.sel, c3.l && c3.l.length]);

  // ===== D. 雙助漲共振：月線根數不夠 → 後端的 dual20 =====
  const d1 = await ev(async () => { const o = {}, n = '日週月・均線・雙助漲'; T_clr(); T_tab('main'); T_el(n).click(); await T_till(() => T_list()); await T_nap(80); o.l = T_list(); o.v = T_el(n).querySelector('b').textContent; o.tip = SPK.P.by[n].tip; T_tab('ma'); await T_tf('x'); o.pill = T_el(n).querySelector('b').textContent; o.m = SPK.P.by['月・均線・雙助漲'].no; o.oth = SPK.P.by['日週月・均線・剛剛雙助漲'].no; return o; }), dw = reso('dual_on_u', DATE);
  check('最上面那顆：日、週的雙助漲＋月線的 dual20（月線不夠 56 根），說明寫清楚；月線那一頁照舊寫「—」', eq(d1.l, dw) && dw.length > 2 && d1.v === String(dw.length) && d1.pill === d1.v && /月線.*20 根/.test(d1.tip) && /56 根/.test(d1.m) && /^月線要 56 根月K/.test(d1.oth), d1);
  const cn = ['日週月・均線・雙助漲', '日週月・K線・平均K線呈紅K'];
  const d2 = await ev(async (cn) => { T_clr(); T_tab('k'); T_el(cn[1]).click(); const q = T_el(cn[0]); q.click(); await T_nap(80); const c = condPack(SPK.sel.b, SPK.x, 'b'), u = condUnpack(c, 'b'); const long = []; SPT_FMN || sptFmBy(''); [...SPT_FMN.keys()].forEach((n) => { if (n.length + 4 > 40) long.push(n); }); return { c, u: u.sel, w: condWords(c, 'b'), l: T_list(), p: JSON.parse(localStorage.getItem('spkPrefs')), long }; }, cn);
  const cw = dw.filter((c) => k0.includes(c));
  check('存成「我的條件」：名稱前面寫「日週月」，存進去、拿出來一樣，每個都在 40 個字以內；記得現在看的是共振', eq(srt(d2.c), srt(cn)) && eq(srt(d2.u), srt(cn)) && d2.w.every((x) => /日週月/.test(x)) && eq(d2.l, cw) && d2.p.tf === 'x' && !d2.long.length, d2);
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.P && PCF.w.now && PCF.m.now && document.querySelector('#spkSel .spk-cnt') && /檔/.test(document.querySelector('#spkSel .spk-cnt').textContent), null, { timeout: 20000 }).catch(() => 0);
  const d3 = await ev(() => ({ tf: SPK.tf, on: (document.querySelector('#sptTech [data-spk-tfall].on') || {}).textContent, cnt: (document.querySelector('#spkSel .spk-cnt') || {}).textContent, sel: SPK.sel.b }));
  check('重開：還是共振、同一份條件和檔數', d3.tf === 'x' && d3.on === '共振' && d3.cnt === cw.length + ' 檔', d3);
  check('整段沒有程式錯誤', !st.errs.length, st.errs); await ctx.close();

  // ===== E. 後端還沒更新、三份不是同一天、讀不到、前一天 =====
  for (const [mode, name, re] of [['old', '後端還沒有 dual20', /收盤後才有/], ['late', '週線那一份還停在前一天', /不是同一天.*12\/16/], ['404', '後端沒有這份', /後端還沒有這份資料/]]){
    const s2 = { mode }, P = await open(browser, s2), r = await P.page.evaluate(async () => { await T_ready(); T_tab('ma'); document.querySelector('#sptTech [data-spk-tfall="x"]').click(); await T_till(() => (PCF.w.now && PCF.m.now) || PCF.d.off || PCF.d.nil, 60); await T_nap(200); const n = '日週月・均線・雙助漲', o = SPK.P.by[n], e = T_el(n); T_el(n).click(); await T_nap(120); return { no: o && o.no, v: e.querySelector('b').textContent, txt: document.getElementById('spkList').textContent.slice(0, 120), ok: (SPK.P.by['日週月・均線・多頭排列'] || {}).no || '' }; });
    check(name + '：寫「—」和原因，不會壞、不會寫 0 檔' + (mode === 'old' ? '；其他條件照常' : ''), r.v === '—' && re.test(r.no) && (mode !== 'old' || r.ok === '') && !s2.errs.length, [r, s2.errs]); await P.ctx.close();
  }
  { const s3 = {}, P = await open(browser, s3, { kv: { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['日週月・均線・多頭排列', '日週月・均線・收盤高於EMA5'], s: [] }, tab: 'ma', tf: 'x', pv: 2 }) } });
    const r = await P.page.evaluate(async () => { await T_ready(); await T_till(() => T_list()); const o = { d: T_list() }; document.querySelector('[data-spk-asof="prev"]').click(); await T_till(() => { const l = T_list(); return l && JSON.stringify(l) !== JSON.stringify(o.d); }); await T_nap(150); o.p = T_list(); return o; });
    const w = (day) => { const e = M3((g) => g('c') > g('e5'), day); return reso('ma_order_u', day).filter((c) => e.includes(c)); };
    check('切到前一天：三種週期都換成前一天的，照前一天的量過濾', eq(r.d, w(DATE)) && eq(r.p, w(PREV)) && !eq(r.d, r.p), [r, w(PREV)]); await P.ctx.close(); }

  // ===== F. ETF 專區、手機、寬度 =====
  { const s4 = {}, P = await open(browser, s4), r = await P.page.evaluate(async () => { await T_ready(); document.querySelector('[data-etf-on]').click(); await T_till(() => EFL.now && PCFE.d.now && SPK.P && SPK.P.etf); T_tab('k'); await T_tf('x'); const o = { p: T_pills().map((x) => [x.n, x.v, T_set(x.n)]) }; T_el('日週月・K線・平均K線呈紅K').click(); await T_nap(100); o.l = T_list(); o.q = [...document.querySelectorAll('#spkQr [data-spk-c]')].pop().dataset.spkC; document.querySelector('[data-etf-on]').click(); await T_nap(60); o.back = [SPK.tf, SPK.sel.b.length]; return o; });
    const bad = r.p.filter((x) => { const w = wantOf(x[0], 'b', DATE, 0, false, true); return w !== undefined && !(w === null ? x[1] === '—' : eq(x[2], w) && x[1] === String(w.length)); });
    check('ETF 專區也有共振：每一顆＝ETF 那三份的交集（內定不看量），ETF 沒有的不列；回到股票各記各的', !bad.length && r.p.length > 30 && !r.p.some((x) => /漲停/.test(x[0])) && eq(r.l, reso('k_ha_on_u', DATE, 0, false, true)) && r.q === '日週月・均線・雙助漲' && r.back[0] === 'd', { bad: bad.slice(0, 5).map((x) => [x[0], x[1]]), r: [r.l, r.q, r.back], e: s4.errs }); await P.ctx.close(); }
  { const s5 = {}, P = await open(browser, s5, { phone: 'iPhone 13', conds: [{ n: '共振組', side: 'b', c: cn, ts: 1 }] }), r = await P.page.evaluate(async () => { const f = () => typeof mCndHtml === 'function'; await T_till(f); let h = ''; for (let i = 0; i < 100; i++){ h = mCndHtml(); if (/data-mcode/.test(h)) break; await T_nap(80); } return { codes: mCndUse(() => spkRows('b', mCnd.P)).codes, h: h.replace(/<[^>]*>/g, ' ').slice(0, 300) }; });
    check('手機「我的條件」：同一組、同一份名單，名稱前面有「日週月」', r.codes && eq(srt(r.codes), cw) && /日週月・均線・雙助漲/.test(r.h) && !s5.errs.length, [r, s5.errs]); await P.ctx.close(); }
  for (const vp of [{ width: 1280, height: 720 }, { width: 1536, height: 900 }, { width: 1920, height: 1080 }]){
    const P = await open(browser, {}, { vp }), r = await P.page.evaluate(async () => { await T_ready(); T_tab('k'); await T_tf('x'); T_el('日週月・K線・平均K線呈紅K').click(); await T_nap(100); const box = document.getElementById('sptTech').getBoundingClientRect(), seg = [...document.querySelectorAll('#sptTech [data-spk-tfall]')].map((x) => x.getBoundingClientRect()), out = []; document.querySelectorAll('#spkQr .spk-c, #sptBody .spk-c, #spkSel .spk-tag').forEach((x) => { if (x.scrollWidth > x.clientWidth + 1) out.push(x.textContent.slice(0, 20)); }); return { line: new Set(seg.map((r) => Math.round(r.top))).size, in: seg.every((r) => r.right <= box.right + 1 && r.width > 15), page: document.documentElement.scrollWidth <= innerWidth + 1, out }; });
    if (SHOTS) await P.page.screenshot({ path: SHOTS + '/reso_' + vp.width + '.png' });
    check(vp.width + ' 寬：四顆排在同一行、沒有超出去、按鈕的字沒有被切', r.line === 1 && r.in && r.page && !r.out.length, r); await P.ctx.close();
  }
  await browser.close();
  const bad = results.filter((x) => !x).length; console.log('\n' + (results.length - bad) + ' 項過，' + bad + ' 項沒過（' + Math.round((Date.now() - t00) / 1000) + ' 秒）'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL  檢查自己壞掉：' + (e && e.stack || e)); process.exit(1); });
