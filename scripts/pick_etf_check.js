// 選股頁（/pick）「ETF 專區」本機檢查（2026-12-30 使用者：「單獨指 ETF 去過濾而已」）。約 40 秒。
// 載入 src/index.js 產生的網頁，用 Playwright 當成正式站打開；資料全部是這支自己編的（股票 91xx、ETF 0091xx，名稱都是「測試…」）。
// 檢查：動作列最後一顆打開、再按一次回來，兩邊的條件、分頁、排序、量門檻各記各的（重開、舊格式、存回去也一樣）；只有技術那五頁、ETF 沒有的條件不列；
//   沒點條件＝全部 ETF 照成交值排；每一顆的檔數跟後端那份另外算一次的一樣；且／或／排除；類型；日週月；多空；前一天；量門檻內定不限；自選股分組；
//   「我的條件」舊天燈的名稱對得到、ETF 沒有的先不算；大盤產業的策略數還是用股票算；後端沒有（404、off）；三種寬度不破版；手機、iPad 沒有這一顆、「我的條件」照舊用股票那份。
// 跑法：node build/assemble.js && node scripts/pick_etf_check.js      要留截圖：SHOTS=/某個資料夾
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', PREV = '2026-12-16', SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){
  results.push(!!ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1200)));
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), srt = (a) => a.slice().sort();
let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const CODES = Array.from({ length: 60 }, (_, i) => String(9101 + i)), ETFS = Array.from({ length: 48 }, (_, i) => '0091' + String(10 + i)), KINDS = ['股票型', '股票型', '股票型', '主動式', '債券', '債券', '槓桿', '反向'];
const EF = ['code', 'name', 'mkt', 'kind', 'close', 'chg', 'pct', 'vol', 'v20', 'vr', 'value', 'foreign', 'trust', 'dealer'];
const IDLE = ETFS[40], NEWBIE = ETFS[41];   // 那天沒有成交的、上市不到 20 天的
let KEYS = [], KEYS_D = [], ONLY = [];   // 網頁用到的每一個 key（開頁以後跟網頁拿）；KEYS_D＝只有日線有的；ONLY＝ETF 沒有的
function etfList(date, salt){
  seed = salt; const rows = ETFS.map((c, i) => { const px = ri(1000, 20000) / 100, v = c === IDLE ? 0 : i % 5 === 0 ? ri(3, 400) : ri(500, 90000), p = c === IDLE ? null : ri(-300, 300) / 100;
    return [c, '測試' + c, i % 3 ? '市' : '櫃', KINDS[i % KINDS.length], px, p === null ? null : 1, p, v, c === NEWBIE ? null : ri(5, 60000), c === IDLE || c === NEWBIE ? null : ri(1, 60) / 10, Math.round(px * v / 100) / 1000, ri(-3000, 3000), ri(-200, 200), i % 7 ? ri(-9000, 9000) : 0]; });
  rows.sort((a, b) => b[10] - a[10] || (a[0] < b[0] ? -1 : 1)); return { status: 'ok', date, prev: date === DATE ? PREV : '2026-12-15', fields: EF, note: '', instDate: date, rows };
}
function conds(codes, date, tf, salt, etf){
  seed = salt * 7 + tf.charCodeAt(0); const C = {}, none = {}, use = etf ? codes.filter((c) => c !== IDLE) : codes;   // 條件名單只有那天有成交的
  KEYS.concat(tf === 'd' ? KEYS_D : []).forEach((k) => ['_u', '_d'].forEach((e) => { const p = 0.08 + rnd() * 0.3, a = []; use.forEach((c, i) => { if (rnd() < p) a.push(i); }); if (etf && ONLY.includes(k)) none[k + e] = 'ETF 專區沒有籌碼這幾條'; else C[k + e] = a; }));
  const quad = { bits: ['黃布林', '九尾狐', '二線貼合', '均線雙助漲'], u: [], d: [] }; ['u', 'd'].forEach((e) => { use.forEach((c, i) => { const m = rnd() < 0.55 ? ri(1, 15) : 0; if (m) quad[e].push([i, m]); }); [2, 3, 4].forEach((n) => { C['quad' + n + '_' + e] = quad[e].filter((x) => x[1].toString(2).split('1').length - 1 >= n).map((x) => x[0]); }); });
  return { status: 'ok', v: 1, date, tf, complete: true, asOf: { price: date, inst: date, margin: date, lend: date, holder: date, hedge: date }, codes: use, conds: C, none, quad, runs: { ha: use.map(() => ri(-9, 9) || 1), hb: use.map(() => ri(0, 8)), up: use.map(() => ri(-6, 6)) } };
}
const MA = (() => { const N = [5, 10, 20, 50, 60, 120, 240], B = [20, 50, 60, 120, 240]; return ['c', 'c1', ...N.flatMap((n) => ['e' + n, 'e' + n + '_1']), ...B.flatMap((n) => ['m' + n, 'm' + n + '_1', 's' + n, 's' + n + '_1']), 't9', 't9_1', 'k26', 'k26_1', 'v', 'v20']; })();
function maRaw(codes, date, tf, salt){ seed = salt * 19 + tf.charCodeAt(0); return { status: 'ok', v: 1, date, tf, complete: true, sig: 'x', note: '', fields: MA, codes, rows: codes.map(() => MA.map((f) => (/^s\d/.test(f) ? ri(1, 9) : ri(9000, 11000) / 100))) }; }
function stockWorld(date, salt){
  seed = salt; const nm = (c) => '測試股' + c, bm = {}, lamp = [], band = [], cs = {}, bc = {};
  CODES.forEach((c) => { const d = ri(-900, 900) || 1, v = ri(300, 9000), px = ri(20, 400), s = Math.sign(d);
    bm[c] = [nm(c), s * ri(1, 9), d, d * 3, d * 5, d * 8, d * px / 10, d * px, d * px * 2, v, v * 5, v * 10, v * 20, v, 90000, px, ri(-90, 90) / 10];
    lamp.push([c, nm(c), px, 1, v, s * ri(0, 4), 0, 0, [0, 0, 0, 0, 0], [s, s, s, s], v]); band.push([c, nm(c), px, ri(-90, 90) / 10, v, v, 1, ri(-120, 120) / 10, 0, 0.5, 20, 1, 0, 5, 1, v, 1]); bc[c] = [1, 1, 1, 1, 1];
    cs[c] = { name: nm(c), group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: 0, trust: 0, dealer: 0, total: 0, retail: 0 }, close: px, prevClose: px - 1, changePct: 1, volume: v, foreign: ri(-900, 900), trust: ri(-300, 300), dealer: 0, total: 0, retail: 0, mf: { net: 1, pct: 1 } }; });
  return { bm: { status: 'ok', date, updated: date + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'], rows: bm },
    lamp: { status: 'ok', date, complete: true, windows: [13, 21, 34, 55], fields: ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], rows: lamp }, band: { status: 'ok', date, live: false, session: false, asOf: null, fields: ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'], rows: band },
    chips: { status: 'ok', date, dates: [DATE, PREV], institutionalDates: [DATE, PREV], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: cs }, bc: { status: 'ok', date, late: 0, cols: ['streak', 'c1', 'c5', 'c10', 'c20'], rows: bc } };
}
const E0 = etfList(DATE, 31), E1 = etfList(PREV, 32), S0 = stockWorld(DATE, 41), S1 = stockWorld(PREV, 42), row = (E, c) => { const r = E.rows.find((x) => x[0] === c), o = {}; if (r) EF.forEach((k, i) => { o[k] = r[i]; }); return r ? o : null; };
const GROUPS = [{ id: 'g1', name: '甲組', items: CODES.slice(0, 9).concat(ETFS.slice(3, 9)).map((c) => ({ code: c, addedAt: '2026-12-01' })) }, { id: 'g2', name: '只有股票', items: CODES.slice(20, 25).map((c) => ({ code: c, addedAt: '2026-12-01' })) }];
const CONDS = [{ n: 'ETF組', side: 'b', c: ['首次4天燈', '均線・多頭排列'], ts: 1 }, { n: '股票組', side: 'b', c: ['主力連買3天', '均線・多頭排列'], ts: 2 }];
let html = '', data = null;
function build(){ const mk = (codes, salt, etf) => ({ [DATE]: Object.fromEntries(['d', 'w', 'm'].map((t) => [t, conds(codes, DATE, t, salt, etf)])), [PREV]: Object.fromEntries(['d', 'w', 'm'].map((t) => [t, conds(codes, PREV, t, salt + 1, etf)])) }); data = { stk: mk(CODES, 51, false), etf: mk(ETFS, 61, true) }; }
async function open(browser, st, o){
  o = o || {}; st.q = st.q || []; st.errs = st.errs || [];
  const ctx = await browser.newContext(Object.assign({ viewport: o.vp || { width: 1536, height: 900 }, deviceScaleFactor: o.dpr || 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.phone ? devices[o.phone] : {}));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('seed')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('seed', '1'); } catch (_){} }, Object.assign({ chipAsof: 'day', watchData: JSON.stringify({ data: { groups: GROUPS, settings: {}, conds: CONDS }, version: 0 }) }, o.kv || {}));
  await ctx.clock.install({ time: new Date('2026-12-17T14:30:00Z') });
  const J = (r, j, s) => r.fulfill({ status: s || 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(j) }), q = (r) => new URL(r.request().url()).searchParams;
  await ctx.route('**/*', (r) => (r.request().url().startsWith(O) ? r.fallback() : r.fulfill({ status: 204, body: '' })));
  await ctx.route((u) => u.origin === O && !u.pathname.startsWith('/api/'), (r) => { const u = new URL(r.request().url()); return u.pathname === '/' || u.pathname === '/pick' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: /embed=chart/.test(u.search) ? '<!doctype html><title>圖</title><script>function openStockChart(c, n, t){ parent.T_ch = [c, n, t]; }</script>' : html }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route((u) => u.origin === O && u.pathname.startsWith('/api/'), (r) => J(r, {}));
  const back = (r) => { const p = q(r); return p.get('date') === PREV || p.get('day') === 'prev'; };
  for (const [u, k] of [['chips-daily', 'chips'], ['broker-main', 'bm'], ['broker-count', 'bc'], ['lamp4', 'lamp'], ['band-board', 'band']]) await ctx.route('**/api/' + u + '**', (r) => J(r, (back(r) ? S1 : S0)[k]));
  await ctx.route('**/api/stock-models**', (r) => J(r, { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [{ key: 't1', name: '測試模型', cat: 'chip', side: 'long', recent: [], picks: [] }] }));
  await ctx.route('**/api/inst-rank**', (r) => J(r, { status: 'ok', date: DATE, markets: ['OTC', 'TSE'], rows: [] }));
  await ctx.route('**/api/pick-conds**', (r) => { const p = q(r), e = p.get('u') === 'etf', tf = p.get('tf') || 'd'; st.q.push('pc:' + (e ? 'etf' : '') + ':' + tf + ':' + (p.get('date') || '')); if (!data) return J(r, { status: 'warming', date: null }); if (e && st.etf === '404') return J(r, data.stk[DATE][tf]); if (e && st.etf === 'off') return J(r, { status: 'off', date: null }); return J(r, (e ? data.etf : data.stk)[back(r) ? PREV : DATE][tf]); });   // 404＝後端還是舊的：不認得 u，回的是股票那份
  await ctx.route('**/api/pick-ma**', (r) => { const p = q(r), e = p.get('u') === 'etf', tf = p.get('tf') || 'd'; st.q.push('ma:' + (e ? 'etf' : '') + ':' + tf + ':' + (p.get('date') || '')); return J(r, maRaw(e ? ETFS : CODES, back(r) ? PREV : DATE, tf, e ? 71 : 72)); });
  await ctx.route('**/api/etf-list**', (r) => { st.q.push('list:' + (q(r).get('date') || '')); if (st.etf === '404') return J(r, { detail: 'Not Found' }, 404); if (st.etf === 'off') return J(r, { status: 'none', date: null, fields: EF, rows: [] }); return J(r, back(r) ? E1 : E0); });
  const page = await ctx.newPage(); page.on('pageerror', (e) => st.errs.push(String(e).slice(0, 300)));
  await page.goto(O + (o.phone ? '/' : '/pick'), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  await page.evaluate(() => {
    window.T_nap = (n) => new Promise((r) => setTimeout(r, n));
    window.T_till = async (f, n) => { for (let i = 0; i < (n || 100); i++){ if (f()) return true; await T_nap(60); } return false; };
    window.T_ready = () => T_till(() => SPK.P && STK.a.chips && BMF.data && LMP.data && BND.now && (PCF.d.now || PCF.d.nil));
    window.T_etf = async (on) => { if (!!SPK.etf !== on) document.querySelector('[data-etf-on]').click(); return !on || T_till(() => EFL.now && PCFE.d.now && SPK.P && SPK.P.etf); };
    window.T_tab = (k) => { document.querySelector('#sptTabs [data-spk-tab="' + k + '"]').click(); const z = k !== 'sts' && document.querySelector('[data-sts-off]'); if (z) z.click(); };   // 逐頁走一圈會經過「多方統計」，它會一直開著：換到別頁就按「關掉統計」，這裡查的是平常的名單（統計在 pick_stats_check.js）
    window.T_tabs = () => [...document.querySelectorAll('#sptTabs [data-spk-tab]')].map((x) => x.dataset.spkTab);
    window.T_clr = () => document.querySelector('[data-spk-clrall]').click();
    window.T_go = (n) => { const t = SPK.tabs.find((x) => x.rows.some((r) => r[1].some((y) => y.n === n))); if (t && SPK.tab !== t.k) T_tab(t.k); return [...document.querySelectorAll('#sptBody [data-spk-c],#spkQr [data-spk-c]')].find((x) => x.dataset.spkC === n) || null; };
    window.T_dom = () => [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => x.dataset.spkCode);
    window.T_chg = (q, v) => { const el = document.querySelector(q); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
    window.T_txt = (q) => ((document.querySelector(q) || {}).textContent || '').trim();
  });
  return { ctx, page, ev: (f, a) => page.evaluate(f, a) };
}
// 後端那份 → 代號（另外算一次，跟網頁不同寫法）：量不看
const hit = (k, tf, date, etf) => { const D = (etf === false ? data.stk : data.etf)[date || DATE][tf || 'd']; return D.conds[k].map((i) => D.codes[i]).sort(); };

(async () => {
  html = await renderHome(); const browser = await chromium.launch(), t00 = Date.now();
  { const st = {}, { ctx, ev } = await open(browser, st);   // 先跟網頁拿它用到的每一個 key，假資料才會每一條都有
    const k = await ev(() => { const a = new Set(), d = new Set(), only = new Set(), add = (s) => (x) => s.add(x[0]), F = Object.values(SPT_PD); [SPT_MA, SPT_K, SPT_IND, SPT_PW].forEach((t) => t.forEach((r) => r[1].forEach(add(a)))); [SPT_V, SPT_LP, SPT_PX].forEach((t) => t.forEach(add(a))); F.forEach((f) => f.v.forEach((n) => add(a)(f.x(n)))); Object.values(SPT_FM).forEach((z) => { if (z.pc) (z.p.length ? z.p[0][2] : [0]).forEach((v) => a.add(z.pc([v]))); }); add(d)(SPT_SUP); [SPT_IN3, SPT_OTH, SPT_MG2, sptSix('fi'), sptSix('ti'), sptSix('wr'), sptSix('mg')].forEach((t) => t.forEach((x) => { d.add(x[0]); only.add(x[0]); })); return { a: [...a], d: [...d], only: [...only] }; });
    KEYS = k.a.filter((x) => x && !/^quad/.test(x)); KEYS_D = k.d; ONLY = k.only.concat('limit');
    build(); await ctx.close(); check('網頁用到的條件都拿得到（這支的假資料照它編）', KEYS.length > 120 && KEYS_D.length > 20 && !st.errs.length, { n: KEYS.length, d: KEYS_D.length, e: st.errs }); }

  const st = {}, { ctx, page, ev } = await open(browser, st, { kv: { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['主力連買3天'], s: [] }, x: { vol: 0 }, tab: 'in', tf: 'd', sortK: 'pct', pv: 2 }) } });
  check('頁面開得起來', await ev(() => T_ready()), st.errs);

  // ===== A. 打開、關掉：兩邊各記各的 =====
  const a0 = await ev(() => { const b = [...document.querySelectorAll('#spkAct button')].filter((x) => x.offsetParent); return { last: b.length && b[b.length - 1].textContent, on: b[b.length - 1].className, etf: SPK.etf, q: SPK.tab }; });
  check('「ETF 專區」在動作列最後一顆，沒打開時不亮；沒開過就不去問 ETF 的資料', a0.last === 'ETF 專區' && !/ on\b/.test(a0.on) && !a0.etf && !st.q.some((x) => /etf|list/.test(x)), { a0, q: st.q });
  const a1 = await ev(async () => { const n = SPK.rows.length, ok = await T_etf(true); await T_nap(60); return { ok, n, tabs: T_tabs(), sel: SPK.sel.b, vol: SPK.x.vol, dom: T_dom(), bar: T_txt('#spkIcBar'), date: T_txt('#spkDate'), cnt: T_txt('#spkSel .spk-cnt'), on: / on\b/.test(document.querySelector('[data-etf-on]').className), th: [...document.querySelectorAll('#spkList th')].map((x) => x.firstChild.textContent), mod: [...document.querySelectorAll('#spkAct button')].map((x) => x.textContent) }; });
  check('打開：只剩統計、量價、指標、均線、K線、萬紫千紅六頁，沒點條件＝每一檔 ETF 都列，照成交值大到小', a1.ok && a1.on && eq(a1.tabs, ['sts', 'pv', 'ind', 'ma', 'k', 'pw']) && !a1.sel.length && a1.vol === null && eq(a1.dom, E0.rows.map((r) => r[0])), a1);
  check('名單的欄位（類型、成交值、量、量比、三大法人）、最上面寫清楚現在只列 ETF、哪一天的；沒有「選股模型」那顆', eq(a1.th, ['#', '代號', '名稱', '類型', '策略', '收盤', '漲跌%', '值(億)', '成交量', '20日均量', '量比', '外資', '投信', '自營']) && /只列 ETF/.test(a1.bar) && /ETF 12\/17 收盤/.test(a1.date) && /三大法人 12\/17/.test(a1.date) && !a1.mod.includes('選股模型') && /48/.test(a1.cnt), a1);
  const a2 = await ev((idle) => { const c = (code) => [...document.querySelector('#spkList tr[data-spk-code="' + code + '"]').children].map((x) => x.textContent), t = T_dom(); return { idle: c(idle), first: c(t[0]), code: t[0] }; }, IDLE), r2 = row(E0, a2.code);
  check('每一格的數字跟送來的一樣；那天沒成交的照列、量 0、漲跌和量比是「—」', eq(a2.first.slice(1, 4), [r2.code, r2.name, r2.kind]) && a2.first[5] === r2.close.toFixed(2) && a2.first[6] === (r2.pct > 0 ? '+' : '') + r2.pct.toFixed(2) && a2.first[8] === r2.vol.toLocaleString('en-US') && a2.first[10] === (r2.vr === null ? '—' : r2.vr.toFixed(1)) && Number(a2.first[11].replace(/[+,]/g, '')) === r2.foreign && a2.idle[6] === '—' && a2.idle[8] === '0' && a2.idle[10] === '—', { a2, r2 });
  const a3 = await ev(async () => { T_go('均線・多頭排列').click(); T_tab('k'); T_chg('#spkVol', '800'); document.querySelector('#spkList [data-spk-sort="vol"]').click(); const e = { sel: SPK.sel.b.slice(), tab: SPK.tab, vol: SPK.x.vol, k: SPK.sortK }; document.querySelector('[data-etf-on]').click(); await T_nap(80); const s = { sel: SPK.sel.b.slice(), tab: SPK.tab, vol: SPK.x.vol, k: SPK.sortK, n: SPK.rows.length, codes: SPK.rows.every((r) => /^91/.test(r.code)), tabs: T_tabs().length }; const p = JSON.parse(localStorage.getItem('spkPrefs')); document.querySelector('[data-etf-on]').click(); await T_nap(80); return { e, s, p: { sel: p.sel.b, tab: p.tab, vol: p.x.vol, k: p.sortK, etf: p.etf, e: p.e && { sel: p.e.sel.b, tab: p.e.tab, vol: p.e.x.vol, k: p.e.sortK } }, back: { sel: SPK.sel.b.slice(), tab: SPK.tab, vol: SPK.x.vol, k: SPK.sortK } }; });
  check('再按一次回到股票：原本的條件、分頁、量門檻、排序都還在，15 頁都回來；再打開，ETF 那邊的也都還在', eq(a3.s, { sel: ['主力連買3天'], tab: 'in', vol: 0, k: 'pct', n: a1.n, codes: true, tabs: 15 }) && eq(a3.back, a3.e) && eq(a3.e, { sel: ['均線・多頭排列'], tab: 'k', vol: 800, k: 'vol' }), a3);
  check('存起來的最外面永遠是股票那一份（舊網頁也看得懂），ETF 的另外放', eq(a3.p, { sel: ['主力連買3天'], tab: 'in', vol: 0, k: 'pct', etf: 0, e: { sel: ['均線・多頭排列'], tab: 'k', vol: 800, k: 'vol' } }), a3.p);
  await page.reload({ waitUntil: 'domcontentloaded' });
  const a4 = await ev(async () => { for (let i = 0; i < 100 && !(SPK.P && SPK.P.etf && EFL.now && PCFE.d.now); i++) await new Promise((r) => setTimeout(r, 60)); return { etf: SPK.etf, sel: SPK.sel.b, tab: SPK.tab, vol: SPK.x.vol, alt: SPK.alt.sel.b, altTab: SPK.alt.tab, on: / on\b/.test(document.querySelector('[data-etf-on]').className) }; });
  check('重新整理：停在 ETF 專區，兩邊的設定都記得', a4.etf && a4.on && eq(a4, { etf: true, sel: ['均線・多頭排列'], tab: 'k', vol: 800, alt: ['主力連買3天'], altTab: 'in', on: true }), a4);
  await ctx.close();

  // ===== B. 條件：每一顆的檔數 =====
  const s2 = {}, B = await open(browser, s2), e2 = B.ev; await e2(async () => { await T_ready(); return T_etf(true); });
  const all = (tf) => e2(async (tf) => { document.querySelector('[data-spk-tfall="' + tf + '"]').click(); T_tab('ma'); await T_till(() => PCFE[tf].now && PMFE[tf].now); await T_nap(120); const o = {}, bad = []; T_tabs().forEach((k) => { T_tab(k); document.querySelectorAll('#sptBody [data-spk-c]').forEach((x) => { const n = x.dataset.spkC, c = SPK.P.by[n], b = x.querySelector('b'); if (!c) return bad.push(n); o[n] = [c.m ? [...c.m.keys()].sort() : null, b ? b.textContent : '', c.no || '']; }); }); return { o, bad }; }, tf);
  const d = await all('d'), w = await all('w'), m = await all('m');
  const nonum = (o) => Object.keys(o).filter((n) => o[n][0] === null);
  check('日、週、月每一頁的每一顆都有數字，按鈕上的檔數＝那一條有幾檔', [d, w, m].every((z) => !z.bad.length && Object.keys(z.o).length > 90 && !nonum(z.o).length && Object.keys(z.o).every((n) => Number(z.o[n][1]) === z.o[n][0].length)), [d, w, m].map((z) => ({ bad: z.bad, n: Object.keys(z.o).length, no: nonum(z.o).slice(0, 5), dif: Object.keys(z.o).filter((n) => z.o[n][0] && Number(z.o[n][1]) !== z.o[n][0].length).slice(0, 5).map((n) => [n, z.o[n][1], z.o[n][0].length]) })));
  const kk = await e2(() => { const o = {}; ['d', 'w', 'm'].forEach((tf) => { const pre = tf === 'd' ? '' : tf, t = SPK.P.N.tech[tf], put = (x, side, g) => { o[tf + '|' + sptKey(x, 'b', side, g, pre).n] = x[0]; }; [[SPT_MA, '均線'], [SPT_K, 'K線'], [SPT_IND, '指標'], [SPT_PW, '萬紫千紅']].forEach((z) => z[0].forEach((r) => r[1].forEach((x) => put(x, z[1], z[1] + '・' + r[0])))); Object.keys(t.pv).forEach((k) => { if (k !== 'any') o[tf + '|' + t.pv[k].n] = k; }); }); return o; });
  const both = Object.keys(kk).filter((q) => { const [tf, n] = q.split('|'), z = { d, w, m }[tf].o[n]; return z && data.etf[DATE][tf].conds[kk[q] + '_u']; }), dif = both.filter((q) => { const [tf, n] = q.split('|'); return !eq({ d, w, m }[tf].o[n][0], hit(kk[q] + '_u', tf)); });
  check('日、週、月每一條跟後端送來的逐檔比：一檔不差（全部是 ETF，沒有混到股票）', !dif.length && both.length > 250 && [d, w, m].every((z) => Object.keys(z.o).every((n) => z.o[n][0] === null || z.o[n][0].every((c) => ETFS.includes(c)))), { n: both.length, dif: dif.slice(0, 8) });
  check('ETF 沒有的條件（漲停跌停、籌碼、型態、量能排行）一顆都不列；沒有籌碼篩選', !Object.keys(d.o).some((n) => /鎖|漲停|外資|投信|融資|避險|排行|型態/.test(n) && !/^量價・(爆|多)/.test(n)) && (await e2(() => !document.querySelector('#sptTech [data-spk-chip], #sptTech [data-spk-tech]'))), Object.keys(d.o).filter((n) => /鎖|漲停|外資|投信|融資|避險|排行|型態/.test(n)));
  const b1 = await e2(async () => { document.querySelector('[data-spk-tfall="d"]').click(); const q = [...document.querySelectorAll('#spkQr [data-spk-c]')].map((x) => [x.dataset.spkC, x.querySelector('b').textContent]), set = (n) => [...SPK.P.by[n].m.keys()].sort(); return { q, sup: set('量價・壓力轉支撐'), loose: set('量價・天燈寬鬆'), tip: SPK.P.by['量價・壓力轉支撐'].tip }; }), uni = (a) => srt([...new Set([].concat(...a))]);
  check('最上面那一排：壓力轉支撐不看均量、天燈（寬鬆）＝3 盞＋4 盞，都跟後端的一樣', eq(b1.sup, hit('sup_turn_u')) && eq(b1.loose, uni([hit('lamp_3_u'), hit('lamp4_u')])) && b1.q.length === 8 && b1.q.slice(0, 7).every((x) => /^\d+$/.test(x[1])) && b1.q[7][0] === '日週月・均線・雙助漲' && /^(\d+|點我|—)$/.test(b1.q[7][1]) && !/固定只看/.test(b1.tip), b1);

  // ===== C. 組合、類型、量門檻、分組、多空、前一天 =====
  const O1 = '均線・多頭排列', c1 = await e2(async (n) => { T_clr(); T_go(n).click(); return { dom: T_dom().sort(), n: SPK.total }; }, O1), A1 = hit('ma_order_u');
  check('點一個條件：名單＝那一條的 ETF', eq(c1.dom, A1), { c1, A1 });
  const c2 = await e2(async (n) => { const pick = SPK.P.N.tech.d.k[0][1].find((c) => c.m && c.m.size > 3).n; T_go(pick).click(); const and = T_dom().sort(), S = [...SPK.P.by[pick].m.keys()]; const op = (m, v) => { const b = [...document.querySelectorAll('#spkSel select[data-spk-op]')].find((x) => x.dataset.spkOp === m); b.value = v; b.dispatchEvent(new Event('change', { bubbles: true })); }; op(pick, 'x'); const x = T_dom().sort(); op(pick, 'o'); op(n, 'o'); const or = T_dom().sort(); return { pick, S, and, x, or }; }, O1);
  const inS = (c) => c2.S.includes(c);
  check('兩個條件：且＝兩邊都有、或、排除，跟股票那邊同一套', eq(c2.and, A1.filter(inS)) && eq(c2.x, A1.filter((c) => !inS(c))) && eq(c2.or, uni([A1, c2.S])), c2);
  const c3 = await e2(async (n) => { T_clr(); const b = [...document.querySelectorAll('[data-etf-kd]')].map((x) => [x.dataset.etfKd, x.querySelector('small').textContent]); document.querySelector('[data-etf-kd="債券"]').click(); const one = T_dom(); document.querySelector('[data-etf-kd="槓桿"]').click(); const two = T_dom(); T_go(n).click(); const and = T_dom().sort(), tag = T_txt('#spkSel'), b2 = [...document.querySelectorAll('[data-etf-kd]')].map((x) => [x.dataset.etfKd, x.querySelector('small').textContent]); document.querySelector('#spkIcBar [data-etf-kdx]').click(); return { b, one, two, and, tag, b2, off: SPK.x.kd.length, dom: T_dom().sort() }; }, O1);
  const kd = (E, ...k) => E.rows.filter((r) => k.includes(r[3])).map((r) => r[0]), cntK = (a) => srt([...new Set(KINDS)].map((k) => k + a.filter((c) => row(E0, c).kind === k).length)), flat = (b) => srt(b.map((x) => x.join('')));
  check('類型：可以選好幾種、跟條件一起套；每一種旁邊的檔數跟著條件變；「不限」拿掉', eq(flat(c3.b), cntK(ETFS)) && eq(c3.one, kd(E0, '債券')) && eq(c3.two, kd(E0, '債券', '槓桿')) && eq(c3.and, A1.filter((c) => ['債券', '槓桿'].includes(row(E0, c).kind))) && /類型：債券、槓桿/.test(c3.tag) && eq(flat(c3.b2), cntK(A1)) && !c3.off && eq(c3.dom, A1), c3);
  const c4 = await e2(async (n) => { T_clr(); T_go(n).click(); const ph = document.getElementById('spkVol').placeholder; T_chg('#spkVol', '1000'); const d = T_dom().sort(); document.querySelector('[data-spk-volby="a"]').click(); const a = T_dom().sort(); T_clr(); return { ph, d, a, by: SPK.x.volBy }; }, O1);
  check('量門檻內定不限；打 1000 只留當日量 1000 張以上的，換成 20 日均量也對', c4.ph === '不限' && eq(c4.d, A1.filter((c) => row(E0, c).vol >= 1000)) && eq(c4.a, A1.filter((c) => (row(E0, c).v20 || 0) >= 1000)), c4);
  const c5 = await e2(async () => { T_clr(); const s = document.querySelector('[data-spk-wg]'), op = [...s.options].map((x) => x.textContent.trim()); T_chg('[data-spk-wg]', [...s.options].find((x) => /甲組/.test(x.textContent)).value); const dom = T_dom().sort(); T_clr(); return { op, dom }; });
  check('自選股分組：只算裡面的 ETF（沒有 ETF 的分組不列）', eq(c5.dom, srt(ETFS.slice(3, 9))) && !c5.op.some((x) => /只有股票/.test(x)) && c5.op.some((x) => /甲組.*6/.test(x)), c5);
  const c6 = await e2(async () => { document.querySelector('[data-spk-side="s"]').click(); await T_nap(40); const q = [...document.querySelectorAll('#spkQr [data-spk-c]')].map((x) => x.childNodes[0].textContent), o = [...SPK.P.by['均線・空頭排列'].m.keys()].sort(), pw = T_tabs(); T_go('均線・空頭排列').click(); const dom = T_dom().sort(); T_clr(); document.querySelector('[data-spk-side="b"]').click(); return { q, o, dom, pw }; });
  check('空方對稱：最上面那一排、名單都換成空方的', eq(c6.o, hit('ma_order_d')) && eq(c6.dom, c6.o) && c6.q[0] === '首4地燈' && c6.q[1] === '支撐轉壓力' && c6.pw.length === 6, c6);
  const c7 = await e2(async (n) => { T_go(n).click(); document.querySelector('#spkOpts [data-spk-asof="prev"]').click(); await T_till(() => SPK.asof === 'prev' && /12\/16/.test(T_txt('#spkOpts .on')) && T_dom().length && EFL.past && Object.keys(EFL.past).length); await T_nap(250); const r = { dom: T_dom().sort(), th: document.querySelector('#spkList [data-spk-sort="price"]').title, all: null }; T_clr(); r.all = T_dom(); document.querySelector('#spkOpts [data-spk-asof="day"]').click(); await T_nap(100); r.back = T_dom(); return r; }, O1);
  check('前一天：條件、收盤、量、排序都是前一個交易日的；切回當天馬上換回來', eq(c7.dom, hit('ma_order_u', 'd', PREV)) && eq(c7.all, E1.rows.map((r) => r[0])) && /12\/16/.test(c7.th) && eq(c7.back, E0.rows.map((r) => r[0])), { dom: c7.dom, want: hit('ma_order_u', 'd', PREV), th: c7.th, a: c7.all.slice(0, 4), b: c7.back.slice(0, 4) });
  const c8 = await e2(async () => { const o = {}; for (const k of ['pct', 'vr', 'v20', 'kd', 'code', 'fi']){ document.querySelector('#spkList [data-spk-sort="' + k + '"]').click(); o[k] = T_dom(); } return o; }), num = (k, asc) => { const v = (c) => row(E0, c)[k]; return ETFS.slice().sort((a, b) => { const x = v(a), y = v(b); if (x === null || y === null) return x === null && y === null ? (a < b ? -1 : 1) : x === null ? 1 : -1; return (asc ? x - y : y - x) || (a < b ? -1 : 1); }); };
  check('每一欄點一下就照那欄排；沒資料的排最後', eq(c8.pct, num('pct')) && eq(c8.vr, num('vr')) && eq(c8.v20, num('v20')) && eq(c8.fi, num('foreign')) && (eq(c8.code, srt(ETFS)) || eq(c8.code, srt(ETFS).reverse())) && c8.kd.length === 48, { pct: c8.pct.slice(0, 5), want: num('pct').slice(0, 5), vr: c8.vr.slice(-3), wv: num('vr').slice(-3) });

  // ===== D. 我的條件、K 線圖、查個股、大盤產業 =====
  const D1 = await e2(async () => { T_clr(); document.querySelector('[data-spk-menu]').click(); await T_nap(40); const b = [...document.querySelectorAll('#spkMenu [data-spk-load]')]; b[0].click(); await T_nap(60); const one = { sel: SPK.sel.b.slice(), dom: T_dom().sort(), gone: document.querySelectorAll('#spkSel .gone').length }; document.querySelector('[data-spk-menu]').click(); await T_nap(40); [...document.querySelectorAll('#spkMenu [data-spk-load]')][1].click(); await T_nap(60); const two = { dom: T_dom().sort(), gone: T_txt('#spkSel .gone'), etf: SPK.etf }; T_clr(); return { one, two }; });
  check('「我的條件」在這裡也能用：舊的「首次4天燈」對到 ETF 的同一條；ETF 沒有的（主力連買）標出來、不算，其他照算', eq(D1.one.dom, hit('lamp_first_u').filter((c) => A1.includes(c))) && !D1.one.gone && eq(D1.two.dom, A1) && /主力連買3天.*ETF 沒有/.test(D1.two.gone) && D1.two.etf, D1);
  const D2 = await e2(async () => { const c = T_dom()[2]; document.querySelector('#spkList tr[data-spk-code="' + c + '"]').click(); await T_nap(200); await T_till(() => window.T_ch && window.T_ch[0] === c, 40); const u = window.T_ch || [], s = T_txt('#spkStock'), star = !!document.querySelector('#spkWl .wl-star'); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); await T_nap(30); return { c, code: SPK.code, next: T_dom()[3], u, s, star }; });
  check('點一列：左邊開那一檔的 K 線、名稱和三大法人寫在上面、可以加入自選股；↓ 換下一檔', D2.code === D2.next && D2.u[0] === D2.c && D2.u[1] === '測試' + D2.c && D2.s.includes('測試' + D2.c) && /自營/.test(D2.s) && D2.star, D2);
  const D3 = await e2(async () => { const f = spkFindList('測試0091').length, g = spkFindList('009112').map((x) => x.code || x[0] || x); const side = SPK.side, of = sdxOf(side), k = [...of.keys()]; return { f, g, n: k.length, stk: k.every((c) => /^91/.test(c)), etf: SPK.etf, sel: SPK.sel.b.slice(), day: SPK.day === null }; });
  check('查個股打 ETF 的代號、名稱找得到；大盤產業要的「每檔符合幾項」還是用股票算，算完回到 ETF', D3.f > 0 && D3.g.length > 0 && D3.n > 20 && D3.stk && D3.etf && D3.day, D3);
  const D4 = await e2(async () => { T_tab('ma'); await T_till(() => PMFE.d.now, 60); await T_nap(80); const fm = [].concat(...SPK.tabs.find((t) => t.k === 'ma').rows.map((r) => r[1])).filter((x) => x.fm).map((x) => { const c = SPK.P.by[x.n]; return [x.n, c && c.m ? c.m.size : -1]; }); return { fm, dd: document.querySelectorAll('#sptBody select').length }; });
  check('均線頁可以換參數的那幾顆（EMA、期布林、轉換線、4取N）用 ETF 自己的原料算', D4.fm.length > 5 && D4.fm.every((x) => x[1] >= 0) && D4.dd > 3 && s2.q.includes('ma:etf:d:') && !s2.q.includes('ma::d:'), { D4, q: s2.q.filter((x) => /^ma/.test(x)) });
  check('沒有 JS 錯誤；ETF 的每一份只問一次', !st.errs.length && !s2.errs.length && ['pc:etf:d:', 'pc:etf:w:', 'pc:etf:m:', 'list:'].every((k) => s2.q.filter((x) => x === k).length === 1), { e: st.errs.concat(s2.errs), q: s2.q });
  if (SHOTS) await B.page.screenshot({ path: SHOTS + '/etf_1536.png' });

  // ===== E. 三種寬度 =====
  for (const vp of [{ width: 1920, height: 1080 }, { width: 1366, height: 768 }, { width: 1180, height: 800 }]){
    await B.page.setViewportSize(vp); await e2(() => T_nap(150));
    const z = await e2(() => { const r = (q) => { const x = document.querySelector(q); return x ? x.getBoundingClientRect() : null; }, act = r('#spkAct'), b = r('[data-etf-on]'), bar = r('#spkIcBar'), l = r('#spkList'); return { over: document.documentElement.scrollWidth - innerWidth, b: b && b.width > 40 && b.right <= innerWidth + 1, act: !!act, bar: bar && bar.right <= innerWidth + 1 && bar.height < 90, l: l && l.height > 80 }; });
    check(vp.width + '×' + vp.height + '：不破版，按鈕、類型、名單都看得到', z.over <= 1 && z.b && z.bar && z.l, z);
    if (SHOTS) await B.page.screenshot({ path: SHOTS + '/etf_' + vp.width + '.png' });
  }
  await B.ctx.close();

  // ===== F. 後端還沒有這份、手機 =====
  await Promise.all([
    (async () => { const s = { etf: '404' }, z = await open(browser, s), r = await z.ev(async () => { await T_ready(); document.querySelector('[data-etf-on]').click(); await T_till(() => EFL.off, 60); await T_nap(100); const t = T_txt('#spkList'), n = T_dom().length; document.querySelector('[data-etf-on]').click(); await T_nap(80); return { t, n, back: T_dom().length }; }); check('後端還沒更新（404）：寫「還在更新」、不會把股票當成 ETF 列出來；回到股票一切正常', /還在更新/.test(r.t) && !r.n && r.back > 0 && !s.errs.length, { r, e: s.errs }); await z.ctx.close(); })(),
    (async () => { const s = { etf: 'off' }, z = await open(browser, s), r = await z.ev(async () => { await T_ready(); document.querySelector('[data-etf-on]').click(); await T_till(() => EFL.nil, 60); await T_nap(100); return { t: T_txt('#spkList'), n: T_dom().length }; }); check('後端還沒算好：講清楚收盤後會自己出來', /收盤後算好會自己出來/.test(r.t) && !r.n && !s.errs.length, { r, e: s.errs }); await z.ctx.close(); })(),
    (async () => { const s = {}, z = await open(browser, s, { phone: 'iPhone 13', kv: { mShell: 'off', spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['主力連買3天'], s: [] }, x: {}, tab: 'in', etf: 1, e: { sel: { b: ['均線・多頭排列'], s: [] }, tab: 'ma' }, pv: 2 }) } }), r = await z.ev(async () => { await T_nap(900); return { page: !!(document.getElementById('spkPage') && !document.getElementById('spkPage').hidden), btn: !!document.querySelector('[data-etf-on]'), etf: sptEtf() }; }); check('手機切回舊版：沒有這一顆，也不會去問 ETF 的資料', !r.page && !r.btn && !r.etf && !s.q.some((x) => /etf|list/.test(x)) && !s.errs.length, { r, q: s.q, e: s.errs }); await z.ctx.close(); })()
  ]);
  await browser.close();
  const bad = results.filter((x) => !x).length; console.log('\n' + (bad ? '❌ ' + bad + ' 項沒過' : '✅ 全部通過') + '，共 ' + results.length + ' 項，' + ((Date.now() - t00) / 1000).toFixed(0) + ' 秒');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
