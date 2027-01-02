// 選股頁「隔日沖」分頁本機檢查（2026-12-31）。約 30 秒。
// 載入 src/index.js 產生的網頁，用 Playwright 當成正式站打開；資料全部是這支自己編的（股票 91xx～95xx），不會送請求出去。
// 檢查：排在主力籌碼右邊、沒看這一頁就不讀；每一顆按鈕的檔數和名單＝直接用編的原始資料另外算的（剛好 10%、9.9%、20%、19.9%、3%…都有）；下拉改幾 %；量門檻；
//   名單多三欄的數字、是哪一天的、排序；點隔佔比開分點視窗、四種關法、不換左邊的圖；滑上去列 6 家；跟別頁的條件、多方統計交集；存成我的條件再叫回來；切前一天；
//   今天的公布前、公布後（自己換成今天的）；盤中（上面那一排和下面那一排都是昨天的，倒貨跟著現價變）；舊檔案沒有這一份、那天是 null、整份還沒有、讀不到、後端沒有；ETF 專區沒有這一頁；手機、iPad 的排法和點法。
// 跑法：node build/assemble.js && node scripts/pick_gap_check.js      要留截圖：SHOTS=/某個資料夾
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const O = 'https://tw-groups.judystock.workers.dev', SHOTS = process.env.SHOTS || '';
const D = ['2026-12-17', '2026-12-16', '2026-12-15', '2026-12-14', '2026-12-11', '2026-12-10'], [T0, T1, T2] = D, md = (d) => d.slice(5).replace('-', '/');   // 四、三、二、一、五、四
const results = [];
function check(name, ok, detail){
  results.push(!!ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1600)));
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), srt = (a) => a.slice().sort();
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const CODES = [].concat(...[91, 92, 93, 94, 95].map((k) => Array.from({ length: 60 }, (_, i) => String(k * 100 + 1 + i))));
const BK = ['甲分點', '乙分點', '丙分點', '丁分點', '戊分點', '己分點', '庚分點', '辛分點', '壬分點'];
const F = ['code', 'name', 'mkt', 'close', 'chg', 'vol', 'net', 'pct', 'lock', 'brokers'], nm = (c) => '測試' + c;
// ---- 每一天的隔日沖：[代號, 隔佔比, 鎖漲停, 成交量]，剩下的亂數 ----
const row = (c, pct, lock, vol, nb) => { const net = Math.round(vol * pct / 100), n = net > 0 ? nb || 2 : 0; let left = net; const b = Array.from({ length: n }, (_, i) => { const v = i === n - 1 ? left : Math.ceil(left * 0.4); left -= v; return [BK[i], v]; }).sort((x, y) => y[1] - x[1]); return [c, nm(c), '市', 50, lock ? 10 : 8, vol, net, pct, lock, b]; };
const FIX = {
  [T0]: [['9101', 10, 1, 5000], ['9102', 9.9, 1, 5000], ['9103', 20, 0, 8000], ['9104', 19.9, 0, 8000], ['9105', 3, 1, 9000], ['9106', 2.9, 1, 9000], ['9107', 5, 0, 7000], ['9108', 5, 0, 7000], ['9109', 12, 1, 300], ['9110', 2.9, 0, 4000], ['9111', 0, 1, 4000], ['9112', 35.4, 1, 20000, 9], ['9113', 4.9, 1, 3000], ['9114', 10, 0, 500], ['9115', 10, 0, 499]],
  [T1]: [['9107', 5, 1, 6000], ['9108', 4.9, 1, 6000], ['9201', 10, 1, 5000], ['9202', 10, 0, 5000], ['9203', 10, 1, 5000], ['9204', 10, 1, 5000], ['9205', 9.9, 1, 5000], ['9206', 20, 1, 5000], ['9207', 20, 1, 5000, 3], ['9208', 15, 1, 300], ['9112', 12, 1, 9000]],
  [T2]: [['9201', 6, 1, 5000], ['9202', 4.9, 1, 5000], ['9301', 33, 1, 5000]],
};
const gapDay = (d, i) => { seed = 100 + i; const fix = FIX[d] || [], has = new Set(fix.map((x) => x[0]).concat(CODES.filter((c) => /^9[12]/.test(c)))), rows = fix.map((x) => row(...x)); CODES.filter((c) => !has.has(c)).forEach((c) => { if (rnd() < 0.35) rows.push(row(c, rnd() < 0.2 ? 0 : ri(0, 420) / 10, rnd() < 0.6 ? 1 : 0, ri(150, 30000), ri(1, 5))); }); return { v: 1, min: 7, names: BK, fields: F, rows: rows.sort((a, b) => b[7] - a[7]), miss: 0 }; };
const GAP = {}; D.forEach((d, i) => { GAP[d] = gapDay(d, i); });
const feed = (dates, f) => ({ status: 'ok', dates, days: Object.fromEntries(dates.map((d) => [d, f && f[d] !== undefined ? f[d] : { date: d, prev: D[D.indexOf(d) + 1] || null, updated: d + 'T19:30:00+08:00', branches: {}, candidates: 1, rows: [], gap: GAP[d] }])) });
// ---- 全市場的收盤、開盤（band-board）：前一天進場的那幾檔固定，剩下的亂數 ----
const PXF = { [T0]: { 9201: [2, -1], 9202: [-1, 1], 9203: [3, 0], 9204: [0, 0], 9205: [-3, -3], 9206: [-2, null], 9207: [-2.5, -2], 9208: [-5, -5], 9112: [10, 4] }, [T1]: { 9201: [1, 0.5], 9202: [-2, -2], 9301: [-4, -1] } };
const BAND_F = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'], BM_COLS = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'], LAMP_F = ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'];
function world(date, salt, live){
  seed = salt; const bm = {}, lamp = [], band = [], cs = {}, Q = {}, pd = D[D.indexOf(date) + 1], gv = new Map(GAP[date].rows.map((r) => [r[0], r]));
  CODES.forEach((c, i) => {
    const g = gv.get(c), v = g ? g[5] : ri(200, 9000), av = i % 7 === 0 ? 300 : 500 + (i * 613) % 4000, fx = (PXF[date] || {})[c], px = ri(20, 400), pct = fx ? fx[0] : ri(-90, 90) / 10, oc = fx ? fx[1] : ri(-50, 50) / 10, st = (rnd() < 0.5 ? 1 : -1) * ri(1, 12), d1 = st > 0 ? ri(1, 900) : -ri(1, 900), sh = ri(3e4, 9e5), v1 = ri(200, 9000);
    Q[c] = { pct, oc, av, vol: v, st, sh, v1, px };
    bm[c] = [nm(c), st, d1, d1 * 3, d1 * 6, d1 * 12, d1 * px / 10, d1 * px / 4, d1 * px / 2, v, v * 5, v * 10, v * 20, av, sh, px, pct];
    lamp.push([c, nm(c), px, 1, av, i % 5 === 0 ? 4 : 0, 0, 0, [0, 0, 0, 0, i % 5 === 0 ? 4 : 0], [0, 0, 0, 0], v]);
    band.push([c, nm(c), px, pct, v, av, Math.round(v / av * 100) / 100, 0, 0, 0, 20, 1, 0, 5, oc, v1, 1]);
    const f = ri(-2000, 2000), t = ri(-500, 500); cs[c] = { name: nm(c), group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: Math.sign(f) * ri(1, 6), trust: Math.sign(t) * ri(1, 6), dealer: 0, total: 0, retail: 0 }, close: px, prevClose: px - 1, changePct: pct, volume: v, foreign: f, trust: t, dealer: 0, total: f + t, retail: -(f + t), mf: { net: 1, pct: 1 } };
  });
  return { date, Q, bm: { status: 'ok', date, updated: date + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: BM_COLS, rows: bm }, lamp: { status: 'ok', date, complete: true, windows: [13, 21, 34, 55], fields: LAMP_F, rows: lamp }, band: { status: 'ok', date, prevDate: pd || null, live: !!live, session: !!live, asOf: live ? '10:00:00' : null, fields: BAND_F, rows: band },
    chips: { status: 'ok', date, dates: [date, pd], institutionalDates: [date, pd], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: cs } };
}
// ---- 另外一份算法：直接用上面的原始資料算 ----
const G = (d) => new Map(GAP[d].rows.map((r) => [r[0], { vol: r[5], net: r[6], pct: r[7], lock: r[8], b: r[9] }]));
function want(g0, g1, g2, W, vg, Wv){   // vg：張數（0＝不限）；Wv：有給＝看那一份的 20 日均量
  const a = G(g0), y = g2 ? G(g2) : new Map(), b = g1 ? G(g1) : new Map(), big = (c, r) => !vg || (Wv ? (Wv.Q[c] || {}).av : r.vol) >= vg, pick = (m, f) => srt([...m].filter(([c, r]) => big(c, r) && f(r, c)).map((x) => x[0])), o = {};
  [5, 10, 15, 20, 30].forEach((n) => { o['隔日沖・進場' + n + '%以上'] = pick(a, (r) => r.pct >= n); });
  o['隔日沖・重壓'] = pick(a, (r) => r.pct >= 20); o['隔日沖・漲停鎖住'] = pick(a, (r) => r.lock === 1 && r.pct >= 10); o['隔日沖・漲停很少隔日沖'] = pick(a, (r) => r.lock === 1 && r.pct < 3);
  o['隔日沖・連兩天'] = pick(a, (r, c) => r.pct >= 5 && y.has(c) && y.get(c).pct >= 5);
  const q = (c) => W.Q[c] || { oc: null, pct: null }, ok = (c) => q(c).oc !== null && q(c).pct !== null;
  o['隔日沖・倒貨'] = pick(b, (r, c) => r.pct >= 10 && ok(c) && (q(c).oc < 0 || q(c).pct < 0)); o['隔日沖・撐住'] = pick(b, (r, c) => r.pct >= 10 && ok(c) && q(c).pct > 0 && q(c).oc >= 0);
  return o;
}
let html = '', W0 = null, W1 = null;
async function open(browser, st, o){
  o = o || {}; st.errs = []; st.q = []; const A = o.w0 || W0, B = o.w1 || W1; st.band = st.band || A.band;
  const dv = o.dev ? Object.assign({}, devices[o.dev], SHOTS ? {} : { deviceScaleFactor: 1 }) : { viewport: o.vp || { width: 1536, height: 900 }, deviceScaleFactor: 1 }; delete dv.defaultBrowserType;
  const ctx = await browser.newContext(Object.assign({ timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, dv));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('seed')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('seed', '1'); } catch (_){} }, Object.assign({ chipAsof: 'day', watchData: JSON.stringify({ data: { groups: [], settings: {}, conds: o.conds || [] }, version: 0 }), condsIn: '1', spkPrefs: JSON.stringify({ side: 'b', sel: { b: [], s: [] }, tab: 'main', tf: 'd', pv: 2 }) }, o.ls || {}));
  await ctx.clock.install({ time: new Date(o.now || T0 + 'T14:30:00Z') });
  const J = (r, j, s) => r.fulfill({ status: s || 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(j) }), q = (r) => new URL(r.request().url()).searchParams;
  await ctx.route('**/*', (r) => (r.request().url().startsWith(O) ? r.fallback() : r.fulfill({ status: 204, body: '' })));
  await ctx.route((u) => u.origin === O && !u.pathname.startsWith('/api/'), (r) => { const u = new URL(r.request().url()); return u.pathname === '/' || u.pathname === '/pick' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: /embed=chart/.test(u.search) ? '<!doctype html><title>圖</title><body>圖</body>' : html }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route((u) => u.origin === O && u.pathname.startsWith('/api/'), (r) => J(r, {}));
  const prev = (r) => q(r).get('date') === B.date || q(r).get('day') === 'prev';
  for (const [u, k] of [['chips-daily', 'chips'], ['broker-main', 'bm'], ['lamp4', 'lamp']]) await ctx.route('**/api/' + u + '**', (r) => J(r, (prev(r) ? B : A)[k]));
  await ctx.route('**/api/band-board**', (r) => J(r, prev(r) ? B.band : st.band));
  await ctx.route('**/api/stock-models**', (r) => J(r, { status: 'ok', asOf: A.date, coverage: { instLast: A.date }, mrl: null, models: [] }));
  await ctx.route('**/api/tick-runs**', (r) => J(r, { status: 'ok', date: prev(r) ? B.date : A.date, live: false, session: false, asOf: '', fields: ['code', 'side', 'n', 'lots', 'lit', 'xSide', 'xTime'], rows: [] }));
  await ctx.route('**/api/inst-rank**', (r) => J(r, { status: 'ok', date: prev(r) ? B.date : A.date, markets: ['OTC', 'TSE'], rows: [] }));
  for (const u of ['broker-count', 'pick-conds', 'pick-ma', 'pick-extra']) await ctx.route('**/api/' + u + '**', (r) => J(r, { detail: 'Not Found' }, 404));
  await ctx.route('**/api/etf-list**', (r) => J(r, { status: 'ok', date: A.date, prev: B.date, fields: ['code', 'name', 'mkt', 'kind', 'close', 'chg', 'pct', 'vol', 'v20', 'vr', 'value', 'foreign', 'trust', 'dealer'], note: '', instDate: A.date, rows: [['009101', '測試009101', '市', '股票型', 20, 1, 1, 900, 900, 1, 1, 1, 1, 1]] }));
  await ctx.route('**/api/daytrade**', (r) => { if (q(r).get('all')){ st.qa = (st.qa || 0) + 1; return J(r, st.all || { status: 'empty' }); } st.q.push(new URL(r.request().url()).search); const g = st.gap; return g === 404 ? J(r, { detail: 'Not Found' }, 404) : g === 502 ? J(r, { status: 'error' }, 502) : J(r, g); });
  const page = await ctx.newPage(); page.on('pageerror', (e) => st.errs.push(String(e).slice(0, 300)));
  await page.goto(O + (o.path || '/pick'), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  await page.evaluate(() => {
    window.T_nap = (n) => new Promise((r) => setTimeout(r, n));
    window.T_until = async (f, n) => { for (let i = 0; i < (n || 120); i++){ let v = null; try { v = f(); } catch (_){} if (v) return v; await T_nap(60); } return null; };
    window.T_ready = () => T_until(() => SPK.P && STK.a.chips && BMF.data && LMP.data && BND.now);
    window.T_tab = async (k, w) => { document.querySelector('#sptTabs [data-spk-tab="' + k + '"]').click(); if (w !== 0) await T_until(() => k !== 'gap' || GAPF.now || GAPF.err || GAPF.nil || GAPF.off); await T_nap(30); spkRender(); };
    window.T_txt = (s) => (document.querySelector(s) || { textContent: '' }).textContent;
    window.T_btn = (n) => document.querySelector('#sptBody [data-spk-c="' + n + '"]');
    window.T_num = (n) => { const b = T_btn(n); return b ? b.querySelector('b').textContent : ''; };   // 按鈕上的檔數
    window.T_sel = (a) => { SPK.sel[SPK.side] = a.slice(); SPK.sortK = ''; spkRender(); };
    window.T_list = () => [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => x.dataset.spkCode);
    window.T_see = () => { const b = T_btn('隔日沖・進場10%以上'), r = b.getBoundingClientRect(), q = document.getElementById('spkConds').getBoundingClientRect(), x = document.elementFromPoint(r.left + 12, r.top + r.height / 2); return r.height > 20 && r.top >= q.top && r.bottom <= q.bottom + 1 && !!x && b.contains(x); };   // 第一顆條件按鈕：不用捲就整顆在框裡、按得到
    window.T_hd = () => [...document.querySelectorAll('#spkList th')].map((x) => x.firstChild.textContent);
    window.T_ix = (k) => [...document.querySelectorAll('#spkList th')].findIndex((x) => x.dataset.stsSort === k || x.dataset.spkSort === k);
    window.T_col = (k) => { const i = T_ix(k); return i < 0 ? [] : [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((t) => t.children[i].textContent); };
    window.T_cell = (c) => document.querySelector('#spkList tr[data-spk-code="' + c + '"]').children[T_ix('gp')];
    window.T_chg = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    window.T_pop = () => { const x = document.getElementById('gapPop'); return !!x && !x.hidden && getComputedStyle(x).display !== 'none'; };
  });
  return { ctx, page };
}
const shot = async (page, n) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + n + '.png' }); };

(async () => {
  html = await renderHome(); const browser = await chromium.launch(), t00 = Date.now(); W0 = world(T0, 41); W1 = world(T1, 42);
  const st = { gap: feed(D) }, W = want(T0, T1, T1, W0, 500);
  const { ctx, page } = await open(browser, st), ev = (f, a) => page.evaluate(f, a);
  check('頁面開得起來、假資料讀得到', !!(await ev(() => T_ready())), st.errs);

  // ===== A. 位置、沒看就不讀 =====
  await ev(async () => { for (const s of ['s', 'b']){ document.querySelector('[data-spk-side="' + s + '"]').click(); await T_nap(40); } const p = SPK.tab; await T_tab('st'); await T_tab('main'); await T_nap(400); return p; });
  const a0 = await ev(() => [...document.querySelectorAll('#sptTabs button')].map((b) => b.firstChild.textContent));
  check('「隔日沖」排在主力籌碼右邊，一共 15 頁', a0.length === 15 && a0[a0.indexOf('主力籌碼') + 1] === '隔日沖', a0);
  check('沒有看這一頁、沒有點它的條件：不讀 /api/daytrade?days=6', !st.q.some((x) => /days=6/.test(x)), st.q);
  const a2 = await ev(async () => { await T_tab('gap'); return { line: T_txt('#sptBody .gp-ln'), tip: document.querySelector('#sptBody .gp-ln').title, hi: T_btn('隔日沖・重壓').textContent, lab: [...document.querySelectorAll('#sptBody .spk-gl')].map((x) => x.textContent), btn: [...document.querySelectorAll('#sptBody [data-spk-c]')].map((x) => x.dataset.spkC), w: [...document.querySelectorAll('#sptBody .gp-w')].map((x) => x.textContent + '→' + x.nextElementSibling.dataset.spkC) }; });
  check('打開這一頁才讀，讀一次', st.q.filter((x) => /days=6/.test(x)).length === 1, st.q);
  check('上面那一行寫是什麼、幾點公布、現在是哪一天的；兩排名稱寫日期', /隔日沖＝今天買、隔天就賣的分點。隔佔比＝這些分點買超 ÷ 當天成交量。當天的晚上八點左右公布，現在是 12\/17 的/.test(a2.line) && eq(a2.lab, ['隔日沖買進（12/17）', '昨天的隔日沖，今天怎樣（12/16）']) && /^重壓 ≥20%/.test(a2.hi) && /^回測（/.test(a2.tip), a2);
  check('七顆按鈕照順序：進場、重壓、漲停鎖住、連兩天、漲停很少隔日沖｜倒貨、撐住', eq(a2.btn, ['隔日沖・進場10%以上', '隔日沖・重壓', '隔日沖・漲停鎖住', '隔日沖・連兩天', '隔日沖・漲停很少隔日沖', '隔日沖・倒貨', '隔日沖・撐住']), a2.btn);

  check('寫清楚多方、空方是同一份；按鈕前面標小心賣壓、賣壓較小、偏弱、偏強', /^⚡ 隔日沖警示：開打開視窗(（\d+）)?多方、空方是同一份。/.test(a2.line) && eq(a2.w, ['小心賣壓→隔日沖・進場10%以上', '賣壓較小→隔日沖・漲停很少隔日沖', '偏弱→隔日沖・倒貨', '偏強→隔日沖・撐住']), [a2.line, a2.w]);

  // ===== B. 檔數、名單＝另外算的 =====
  const all = (names) => ev(async (ns) => { const o = {}; for (const n of ns){ T_sel([n]); const c = SPK.P.by[n]; o[n] = { n: c && c.m ? c.m.size : null, no: c && c.no, list: T_list().sort(), head: T_txt('#spkSel .spk-cnt') }; } T_sel([]); return o; }, names);
  const same = (g, w) => Object.keys(w).filter((n) => !g[n] || g[n].n !== w[n].length || !eq(g[n].list, w[n].slice(0, 300)));
  const b1 = await all(Object.keys(W)), bad1 = same(b1, W);
  check('每一顆的檔數、名單＝直接用原始資料另外算的（12/17；倒貨、撐住用 12/16 的買進、12/17 的開盤和收盤）', !bad1.length && Object.values(W).every((x) => x.length > 0), bad1.map((n) => [n, b1[n], W[n]]));
  const has = (n, c) => b1['隔日沖・' + n].list.includes(c);
  check('剛好踩線的：10% 列進場、9.9% 不列；20% 列重壓、19.9% 不列；漲停 3% 不列「很少」、2.9% 和 0% 列；沒鎖住的 2.9% 不列', has('進場10%以上', '9101') && !has('進場10%以上', '9102') && has('漲停鎖住', '9101') && !has('漲停鎖住', '9102') && has('重壓', '9103') && !has('重壓', '9104') && !has('漲停很少隔日沖', '9105') && has('漲停很少隔日沖', '9106') && has('漲停很少隔日沖', '9111') && !has('漲停很少隔日沖', '9110'), b1);
  check('連兩天：兩天都 5% 列、前一天 4.9% 不列；成交量 500 張列、499 張不列', has('連兩天', '9107') && !has('連兩天', '9108') && has('進場10%以上', '9114') && !has('進場10%以上', '9115'));
  check('倒貨：收黑或跌破昨收有一個就列、兩個都有也列；平盤、昨天 9.9%、沒有開盤價的不列；撐住：漲而且沒跌破開盤價', ['9201', '9202', '9207'].every((c) => has('倒貨', c)) && ['9203', '9204', '9205', '9206', '9208'].every((c) => !has('倒貨', c)) && has('撐住', '9203') && has('撐住', '9112') && ['9204', '9206', '9201'].every((c) => !has('撐住', c)));
  const b4 = await ev(async () => { const o = {}; for (const n of [5, 15, 20, 30, 10]){ T_chg(document.querySelector('#sptBody [data-spk-adj="gp"]'), String(n)); await T_nap(20); const b = document.querySelector('#sptBody [data-spk-c^="隔日沖・進場"]'); T_sel([]); o[n] = [b.dataset.spkC, T_num(b.dataset.spkC), b.textContent]; } return o; });
  check('進場的下拉可以改 5／10／15／20／30，按鈕上的檔數跟著換', [5, 10, 15, 20, 30].every((n) => b4[n][0] === '隔日沖・進場' + n + '%以上' && b4[n][1] === String(W['隔日沖・進場' + n + '%以上'].length) && /^隔日沖進場 ≥/.test(b4[n][2])), { b4, w: Object.fromEntries(Object.entries(W).map(([k, v]) => [k, v.length])) });
  const wv = want(T0, T1, T1, W0, 0), wa = want(T0, T1, T1, W0, 1000, W0), setV = (n, a) => ev(([v, avg]) => { SPK.x.vol = v; SPK.x.volBy = avg ? 'a' : 'd'; spkRender(); return spkIn(() => sptVg()); }, [n, a]);
  const v0 = await setV(0, false), g0 = await all(Object.keys(wv)); check('量門檻改成不限：檔數和名單跟著變', v0.n === 0 && !same(g0, wv).length && wv['隔日沖・進場10%以上'].length > W['隔日沖・進場10%以上'].length, { v0, bad: same(g0, wv).map((n) => [n, g0[n].n, wv[n].length]) });
  const v2 = await setV(1000, true), g2 = await all(Object.keys(wa)); check('量門檻改看 20 日均量 1,000 張：一樣對得起來', v2.n === 1000 && v2.a && !same(g2, wa).length, { v2, bad: same(g2, wa).map((n) => [n, g2[n].n, wa[n].length]) });
  const ln = [await ev(() => T_txt('#sptBody .gp-ln span'))]; await setV(null, true); ln.push(await ev(() => T_txt('#sptBody .gp-ln span'))); await setV(null, false); ln.push(await ev(() => T_txt('#sptBody .gp-ln span')));
  check('最上面那一行寫照幾張篩：當日量、20 日均量都隔一個空格', eq(ln, ['只列 20日均量 1,000 張以上', '只列 20日均量 500 張以上', '只列 500 張以上']), ln);
  const flat = await ev(() => { const P = SPK.P, a = P.conds.concat(P.N.list).filter((o) => /隔日沖・/.test(o.n)).length, s = []; ['b', 's'].forEach((x) => { document.querySelector('[data-spk-side="' + x + '"]').click(); s.push(Object.values(SPK.P.by).filter((o) => /^隔日沖・/.test(o.n) && o.m).map((o) => [o.n, o.m.size])); }); document.querySelector('[data-spk-side="b"]').click(); return { a, same: JSON.stringify(s[0]) === JSON.stringify(s[1]), n: s[0].length }; });
  check('不分多空：多方、空方同一份；不算進「策略」和多方統計', flat.a === 0 && flat.same && flat.n === 11, flat);

  // ===== C. 名單多的三欄、排序 =====
  const g17 = G(T0), g16 = G(T1), pc = (r) => (r ? r.pct.toFixed(1) + '%' : '—'), nt = (r) => (r ? r.net.toLocaleString('en-US') : '—');
  const c1 = await ev(async () => { T_sel(['隔日沖・進場10%以上']); const o = { hd: T_hd(), codes: T_list(), gp: T_col('gp'), gn: T_col('gn'), tr: T_col('tr'), tip: document.querySelector('#spkList [data-spk-sort="gp"]').title, cls: ['9101', '9103', '9104'].map((c) => T_cell(c).className) }; return o; });
  const ix = c1.hd.findIndex((x) => /漲跌/.test(x));
  check('漲跌% 後面多三欄：隔佔比、隔日沖(張)、週轉率', eq(c1.hd.slice(ix + 1, ix + 4), ['隔佔比', '隔日沖(張)', '週轉率']) && c1.hd.filter((x) => x === '週轉率').length === 1, c1.hd);
  check('三欄的數字＝原始資料；欄名說明寫是哪一天的；20% 以上粗紅、10% 以上紅；名單上幾個分點照資料寫', eq(c1.gp, c1.codes.map((c) => pc(g17.get(c)))) && eq(c1.gn, c1.codes.map((c) => nt(g17.get(c)))) && c1.tr.every((x, i) => Math.abs(parseFloat(x) - W0.Q[c1.codes[i]].vol / W0.Q[c1.codes[i]].sh * 100) < 0.0501) && /^12\/17 的/.test(c1.tip) && /「—」＝全市場的還沒算好，先有那天漲 7% 以上的/.test(c1.tip) && /\bup\b/.test(c1.cls[0]) && !/b3/.test(c1.cls[0]) && /up b3/.test(c1.cls[1]) && !/b3/.test(c1.cls[2]) && /名單上 9 個/.test(c1.tip), { c1: Object.assign({}, c1, { codes: c1.codes.slice(0, 8) }) });
  const desc = (codes, f) => codes.every((c, i) => !i || f(codes[i - 1]) >= f(c));
  check('只點隔日沖的條件、沒點過欄名：照隔佔比由大到小', desc(c1.codes, (c) => g17.get(c).pct));
  const c2 = await ev(async () => { const o = {}, th = (k) => document.querySelector('#spkList th[data-spk-sort="' + k + '"]').click(); th('gn'); o.gn = T_list(); th('gn'); o.gnA = T_list(); th('tr'); o.tr = T_col('tr').map(parseFloat); SPK.sortK = ''; T_sel(['隔日沖・進場10%以上', '主力連買3天']); o.mix = T_list(); o.mixVal = o.mix.map((c) => SPK.rows.find((r) => r.code === c).val); o.sel = SPK.sel.b.slice(); T_sel([]); await T_tab('main'); T_sel(['主力連買3天']); o.off = T_hd().includes('隔佔比'); await T_tab('gap'); o.on = T_hd().includes('隔佔比'); o.gp = [T_list(), T_col('gp')]; T_sel([]); return o; });
  check('點欄名可以照那一欄排，再點一下反過來', desc(c2.gn, (c) => g17.get(c).net) && desc(c2.gnA.slice().reverse(), (c) => g17.get(c).net) && c2.tr.every((v, i) => !i || c2.tr[i - 1] >= v), c2.tr);
  check('跟別頁的條件一起點：只留兩邊都符合的，排序照原來的（成交值）', eq(srt(c2.mix), srt(W['隔日沖・進場10%以上'].filter((c) => W0.Q[c].st >= 3 && W0.Q[c].av >= 500))) && c2.mix.length > 1 && c2.mixVal.every((v, i) => !i || c2.mixVal[i - 1] >= v), { mix: c2.mix, val: c2.mixVal });
  check('看別頁、沒點隔日沖的條件時沒有這三欄；看這一頁就有，全市場那份還沒有的時候，沒漲 7% 以上的寫「—」', !c2.off && c2.on && eq(c2.gp[1], c2.gp[0].map((c) => pc(g17.get(c)))) && c2.gp[1].includes('—'), [c2.off, c2.on, c2.gp[1].slice(0, 9)]);
  const c3 = await ev(async () => { const o = {}; T_sel(['隔日沖・倒貨']); o.codes = T_list(); o.gp = T_col('gp'); o.gn = T_col('gn'); o.tip = document.querySelector('#spkList [data-spk-sort="gp"]').title; o.say = Object.fromEntries(['9201', '9202', '9207'].map((c) => [c, T_cell(c).title])); T_sel(['隔日沖・撐住']); o.ok = T_cell('9203').title; T_sel(['隔日沖・撐住', '隔日沖・進場10%以上']); o.two = [T_list(), T_col('gp')]; T_sel([]); return o; });
  check('只點下面那一排：三欄換成前一個交易日的；倒貨寫清楚是收黑、跌破昨收、還是兩個都有', eq(c3.gp, c3.codes.map((c) => pc(g16.get(c)))) && eq(c3.gn, c3.codes.map((c) => nt(g16.get(c)))) && /^12\/16 的/.test(c3.tip) && /12\/17 收盤：收黑（比開盤 -1\.00%）$/.test(c3.say[9201]) && /12\/17 收盤：跌破昨收（-1\.00%）$/.test(c3.say[9202]) && /收黑（比開盤 -2\.00%）、跌破昨收（-2\.50%）/.test(c3.say[9207]) && /撐住，比昨天漲 \+3\.00%/.test(c3.ok), c3);
  check('上下兩排一起點：用上面那一排的日子', c3.two[0].length > 0 && eq(c3.two[1], c3.two[0].map((c) => pc(g17.get(c)))), c3.two);

  // ===== D. 分點視窗 =====
  const d0 = await ev(() => { T_sel(['隔日沖・重壓']); const r = document.querySelectorAll('#spkList tr[data-spk-code]')[2]; r.click(); return { code: SPK.code, tip: T_cell('9112').title }; });
  const cell = (c) => '#spkList tr[data-spk-code="' + c + '"] td[data-gap]', d1 = await (async () => { await page.click(cell('9112')); return ev(() => ({ on: T_pop(), code: SPK.code, t: document.getElementById('gapPop').innerText, rows: [...document.querySelectorAll('#gapPop tbody tr')].map((r) => [...r.children].map((x) => x.textContent)), box: ((b) => [b.left, b.top, b.right, b.bottom])(document.getElementById('gapPop').getBoundingClientRect()) })); })();
  const bk = g17.get('9112').b, sixTip = bk.slice(0, 6).map((b) => b[0] + ' ' + b[1].toLocaleString('en-US') + ' 張').join('、');
  check('滑鼠停在隔佔比上：列出買最多的 6 家和張數', d0.tip.includes(sixTip) && !d0.tip.includes(bk[6][0]) && /共 9 家/.test(d0.tip), d0.tip);
  check('點隔佔比：小視窗列出全部分點、張數、占成交量幾 %；左邊看的那一檔不換；整個在畫面裡', d1.on && d1.code === d0.code && eq(d1.rows, bk.map((b) => [b[0], b[1].toLocaleString('en-US'), (b[1] / 20000 * 100).toFixed(1) + '%'])) && /35\.4%/.test(d1.t) && d1.box[0] >= 0 && d1.box[1] >= 0 && d1.box[2] <= 1536 && d1.box[3] <= 900, d1);
  await shot(page, 'pc_pop');
  const stay = await ev(async () => { spkRender(); await T_nap(30); spkRender(); return T_pop(); });
  const cl = []; await page.click('#gapPop [data-gap-x]'); cl.push(await ev(() => T_pop())); await page.click(cell('9112')); await page.keyboard.press('Escape'); cl.push(await ev(() => T_pop())); await page.click(cell('9112')); await page.click(cell('9112')); cl.push(await ev(() => T_pop())); await page.click(cell('9112')); const on4 = await ev(() => T_pop()); await page.click('#spkSel .spt-h'); cl.push(await ev(() => T_pop()));
  check('名單重畫時視窗還在；按 ×、Esc、再點一次、點外面都會關，選股頁還開著', stay && on4 && eq(cl, [false, false, false, false]) && (await ev(() => SPK.on)), { stay, on4, cl });
  const d5 = await ev(async () => { const a = document.querySelector('#spkList tbody'), h = a.innerHTML; let n = 0; const m = new MutationObserver(() => { n += 1; }); m.observe(document.getElementById('spkList'), { childList: true, subtree: true }); spkRender(); spkRender(); await T_nap(30); m.disconnect(); return n; });
  check('資料沒變時重畫：名單不會整個換掉（不閃）', d5 === 0, d5);
  const d6 = await ev(() => { T_sel(['隔日沖・漲停很少隔日沖']); const c = T_cell('9111'); return [c.textContent, c.hasAttribute('data-gap'), c.title]; });
  check('隔日沖分點沒有買超的：寫 0.0%，點了不會開空的視窗', d6[0] === '0.0%' && !d6[1] && /沒有買超/.test(d6[2]), d6);

  // ===== E. 多方統計交集、我的條件、重新整理、前一天、ETF =====
  const e1 = await ev(async () => { T_sel(['主力連買3天']); await T_tab('sts'); for (let i = 0; i < 60 && !T_list().length; i++) await T_nap(50); const o = { n0: T_list() }; await T_tab('gap'); T_btn('隔日沖・進場10%以上').click(); await T_nap(30); o.hd = T_hd(); o.codes = T_list(); o.gp = T_col('gp'); const th = document.querySelector('#spkList th[data-sts-sort="gp"]'); if (th) th.click(); o.srt = T_list(); return o; });
  const eW = srt(W['隔日沖・進場10%以上'].filter((c) => W0.Q[c].st >= 3 && W0.Q[c].av >= 500 && e1.n0.includes(c)));
  check('多方統計開著，再點隔日沖進場：留兩邊都符合的，一樣多三欄、可以排序', eq(srt(e1.codes), eW) && eW.length > 0 && eq(e1.hd.slice(e1.hd.indexOf('漲跌%') + 1, e1.hd.indexOf('漲跌%') + 4), ['隔佔比', '隔日沖(張)', '週轉率']) && eq(e1.gp, e1.codes.map((c) => pc(g17.get(c)))) && desc(e1.srt, (c) => g17.get(c).pct), { e1, eW });
  await shot(page, 'pc_sts');
  const e1b = await ev(async () => {   // 照隔日沖那三欄排過，再到沒有這三欄的分頁、再回來
    const o = {}, key = () => [...document.querySelectorAll('#spkList th.on')].map((x) => x.dataset.stsSort); T_sel(['主力連買3天']); STS.p.k = 'sn'; STS.p.asc = false; await T_tab('main'); o.base = [T_list(), T_hd().includes('週轉率')];
    for (const k of ['tr', 'gp', 'gn']){ await T_tab('gap'); document.querySelector('#spkList th[data-sts-sort="' + k + '"]').click(); await T_nap(20); const a = T_list(), on = key(); await T_tab('main'); const b = T_list(), hd = T_hd(); await T_tab('gap'); o[k] = { a, on, b, col: hd.some((x) => ['隔佔比', '隔日沖(張)', '週轉率'].includes(x)), c: T_list(), on2: key() }; }
    STS.p.k = 'sn'; STS.p.asc = false; T_sel(['主力連買3天', '隔日沖・進場10%以上']); await T_tab('gap'); return o; });
  check('多方統計照週轉率（隔佔比、張數）排過，到沒有這三欄的分頁：回到照「符合」由多到少，不會照看不到的欄排；回來還記得', !e1b.base[1] && e1b.base[0].length > 5 && ['tr', 'gp', 'gn'].every((k) => { const x = e1b[k]; return eq(x.on, [k]) && !eq(x.a, e1b.base[0]) && !x.col && eq(x.b, e1b.base[0]) && eq(x.c, x.a) && eq(x.on2, [k]); }), Object.fromEntries(['tr', 'gp', 'gn'].map((k) => [k, { on: e1b[k].on, col: e1b[k].col, b: e1b[k].b.slice(0, 5), base: e1b.base[0].slice(0, 5), on2: e1b[k].on2 }])));
  const e2 = await ev(async () => { const x = document.querySelector('[data-sts-off]'); if (x) x.click(); T_chg(document.querySelector('#sptBody [data-spk-adj="gp"]'), '20'); T_sel(['隔日沖・進場20%以上', '隔日沖・漲停鎖住']); const L = T_list(); return { L, dn: SPK.dn.gp }; });
  page.once('dialog', (d) => d.accept('隔日沖測試')); await page.click('#spkSel [data-spk-save]'); await page.waitForTimeout(300);
  const e3 = await ev(() => { const c = condList(); T_sel([]); return c.map((x) => [x.n, x.side, x.c]); });
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.P && STK.a.chips && BND.now);
  const e4 = await ev(async () => { const nap = (n) => new Promise((r) => setTimeout(r, n)), tab = SPK.tab; const o = { tab, dn: SPK.dn.gp }; document.querySelector('#spkAct [data-spk-menu]').click(); await nap(80); o.menu = document.querySelector('#spkMenu').textContent; document.querySelector('#spkMenu [data-spk-load]').click(); for (let i = 0; i < 60 && !document.querySelector('#spkList tr[data-spk-code]'); i++) await nap(60); o.sel = SPK.sel[SPK.side]; o.list = [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => x.dataset.spkCode); o.btn = [...document.querySelectorAll('#sptBody [data-spk-c]')].map((x) => x.dataset.spkC)[0]; return o; });
  check('存成我的條件、重新整理再叫回來：條件一樣、名單一樣；下拉選的 20% 和看的那一頁也記得', e3.length === 1 && eq(e3[0][2], ['隔日沖・進場20%以上', '隔日沖・漲停鎖住']) && eq(srt(e4.sel || []), srt(e3[0][2])) && eq(e4.list, e2.L) && e4.dn === 20 && e4.tab === 'gap' && e4.btn === '隔日沖・進場20%以上', { e2, e3, e4 });
  await ctx.close();

  const s2 = { gap: feed(D) }, p2 = await open(browser, s2), ev2 = (f, a) => p2.page.evaluate(f, a); await ev2(() => T_ready());
  const all2 = (names) => ev2(async (ns) => { const o = {}; for (const n of ns){ T_sel([n]); const c = SPK.P.by[n]; o[n] = { n: c && c.m ? c.m.size : null, no: c && c.no, list: T_list().sort() }; } T_sel([]); return o; }, names);
  const f1 = await ev2(async () => { await T_tab('gap'); document.querySelector('[data-spk-asof="prev"]').click(); const ok = await T_until(() => spkIn(() => SPK.day.prev && SPK.day.W && SPK.day.d)); await T_nap(80); spkRender(); return { ok: !!ok, line: T_txt('#sptBody .gp-ln'), lab: [...document.querySelectorAll('#sptBody .spk-gl')].map((x) => x.textContent) }; });
  const wP = want(T1, T2, T2, W1, 500), gP = await all2(Object.keys(wP)), badP = same(gP, wP);
  check('切前一天：上面換成 12/16、下面換成 12/15，檔數和名單用那兩天的重新算（不會拿到 12/17 的）', f1.ok && eq(f1.lab, ['隔日沖買進（12/16）', '昨天的隔日沖，今天怎樣（12/15）']) && /現在是 12\/16 的/.test(f1.line) && !badP.length, { f1, bad: badP.map((n) => [n, gP[n], wP[n]]) });
  const f2 = await ev2(async () => { document.querySelector('[data-spk-asof="day"]').click(); await T_nap(40); T_sel(['隔日沖・重壓']); document.querySelector('[data-etf-on]').click(); await T_nap(300); return { tabs: [...document.querySelectorAll('#sptTabs button')].map((b) => b.textContent), on: !!SPK.etf, hd: T_hd() }; });
  check('ETF 專區沒有這一頁，也沒有那三欄', f2.on && !f2.tabs.some((x) => /隔日沖/.test(x)) && !f2.hd.includes('隔佔比'), f2);
  check('這幾段都沒有網頁錯誤', !st.errs.length && !s2.errs.length, [st.errs, s2.errs]);
  await p2.ctx.close();

  // ===== F. 公布前、公布後 =====
  const s3 = { gap: feed(D.slice(1)) }, p3 = await open(browser, s3, { now: T0 + 'T10:20:00Z' }), ev3 = (f, a) => p3.page.evaluate(f, a); await ev3(() => T_ready());   // 台北 18:20
  const h1 = await ev3(async () => { await T_tab('gap'); return { line: T_txt('#sptBody .gp-ln'), lab: [...document.querySelectorAll('#sptBody .spk-gl')].map((x) => x.textContent), n: SPK.P.by['隔日沖・進場10%以上'].m.size, tip: T_btn('隔日沖・進場10%以上').title }; }), wB = want(T1, T1, T2, W0, 500);
  check('當天還沒公布：寫「12/17 的還沒公布，先看 12/16 的」，兩排都是 12/16', /12\/17 的還沒公布，先看 12\/16 的/.test(h1.line) && eq(h1.lab, ['隔日沖買進（12/16）', '昨天的隔日沖，今天怎樣（12/16）']) && h1.n === wB['隔日沖・進場10%以上'].length, h1);
  const q1 = s3.q.length; s3.gap = feed(D); await p3.page.clock.fastForward(11 * 60e3); await ev3(async () => { spkRender(); await T_nap(200); }); const q2 = s3.q.length;
  await ev3(async () => { await T_until(() => GAPF.now && GAPF.now.date === '2026-12-17'); await T_nap(400); spkRender(); }); const h2 = await ev3(() => ({ line: T_txt('#sptBody .gp-ln'), lab: [...document.querySelectorAll('#sptBody .spk-gl')].map((x) => x.textContent), n: SPK.P.by['隔日沖・進場10%以上'].m.size }));
  check('晚上公布以後，不用重新整理就換成 12/17 的', q2 > q1 && /現在是 12\/17 的/.test(h2.line) && eq(h2.lab, ['隔日沖買進（12/17）', '昨天的隔日沖，今天怎樣（12/16）']) && h2.n === W['隔日沖・進場10%以上'].length, { q: [q1, q2], h2 });
  const q3 = await ev3(() => { const A = Date.now; const out = []; const go = (hm, d) => { GAPF.now = d ? { date: d } : null; const n = new Date('2026-12-17T' + hm + ':00+08:00').getTime(), k = Date.now; Date.now = () => n; try { GAPF.job = Promise.resolve(); gapKick(); } catch (_){} finally { Date.now = k; } out.push(GAPF.idle / 60e3); }; const keep = GAPF.now; go('18:00', '2026-12-16'); go('18:40', '2026-12-16'); go('18:40', '2026-12-17'); go('22:10', '2026-12-16'); GAPF.now = keep; GAPF.job = null; return out; });
  check('多久問一次：平常 10 分鐘；晚上 18:30～22:00 還沒有今天的 5 分鐘；有了就回 10 分鐘', q3[1] === 5 && q3[2] === 10 && q3[0] === 10 && q3[3] === 10, q3);
  await p3.ctx.close();

  // ===== G. 盤中 =====
  const Wl = world(T0, 43, true), Wy = world(T1, 42), Wyy = world(T2, 44), s4 = { gap: feed(D.slice(1)), band: Wl.band }, p4 = await open(browser, s4, { now: T0 + 'T02:00:00Z', w0: Wy, w1: Wyy }), ev4 = (f, a) => p4.page.evaluate(f, a); await ev4(() => T_ready());
  const wL = want(T1, T1, T2, Wl, 500), all4 = (names) => ev4(async (ns) => { const o = {}; for (const n of ns){ T_sel([n]); const c = SPK.P.by[n]; o[n] = { n: c && c.m ? c.m.size : null, no: c && c.no, list: T_list().sort() }; } T_sel([]); return o; }, names);
  const k1 = await ev4(async () => { await T_tab('gap'); return { lab: [...document.querySelectorAll('#sptBody .spk-gl')].map((x) => x.textContent), line: T_txt('#sptBody .gp-ln') }; }), g4 = await all4(Object.keys(wL)), bad4 = same(g4, wL);
  check('盤中：名單是今天，兩排都用昨天（12/16）的買進；倒貨、撐住用今天的現價和開盤價算', eq(k1.lab, ['隔日沖買進（12/16）', '昨天的隔日沖，今天怎樣（12/16）']) && /12\/17 的還沒公布，先看 12\/16 的/.test(k1.line) && !bad4.length && wL['隔日沖・倒貨'].length > 0, { k1, bad: bad4.map((n) => [n, g4[n], wL[n]]) });
  s4.band = JSON.parse(JSON.stringify(Wl.band)); s4.band.asOf = '10:05:00'; s4.band.rows.find((r) => r[0] === '9203')[14] = -2; s4.band.rows.find((r) => r[0] === '9201')[14] = 1.5;
  const k2 = await ev4(async () => { T_sel(['隔日沖・倒貨']); const o = { a: T_list(), n: T_num('隔日沖・倒貨'), say: T_cell('9201').title }; BND.at = 0; await T_until(() => BND.now.asOf === '10:05:00' || (spkRender(), false)); await T_nap(50); spkRender(); o.b = T_list(); o.n2 = T_num('隔日沖・倒貨'); return o; });
  check('盤中價格一變，倒貨的名單和檔數跟著變；說明寫「現在」', k2.a.includes('9201') && !k2.a.includes('9203') && k2.b.includes('9203') && !k2.b.includes('9201') && k2.b.length === k2.a.length && k2.n === String(k2.a.length) && k2.n2 === String(k2.b.length) && /12\/17 現在：收黑/.test(k2.say), k2);
  check('盤中這一段沒有網頁錯誤', !s4.errs.length && !s3.errs.length, [s3.errs, s4.errs]); await p4.ctx.close();

  // 臨時停市（颱風假，休市表裡沒有）：12/16 沒有開盤，12/17 盤中，法人、分點主力、天燈、隔日沖最新都是 12/15
  const T3 = D[3], Ws = world(T3, 45), ty = async (pv, o) => { const g = feed(D.slice(2)); g.days[T2].prev = T3; const s = { gap: g, band: Object.assign({}, Wl.band, { prevDate: pv }) }, p = await open(browser, s, Object.assign({ now: T0 + 'T02:00:00Z', w0: Wyy, w1: Ws }, o || {})); await p.page.evaluate(() => T_ready());
    const r = await p.page.evaluate(async (ns) => { await T_tab('gap'); const o = { lab: [...document.querySelectorAll('#sptBody .spk-gl')].map((x) => x.textContent), g: {}, tip: T_btn('隔日沖・倒貨').title }; for (const n of ns){ T_sel([n]); const c = SPK.P.by[n]; o.g[n] = { n: c && c.m ? c.m.size : null, no: c && c.no, list: T_list().sort() }; } return o; }, Object.keys(W)); r.errs = s.errs; await p.ctx.close(); return r; };
  const wT = want(T2, T2, T3, Wl, 500), [y1, y2, y3] = await Promise.all([ty(T2), ty(null), ty(T2, { w0: Wy, w1: Wyy })]), bT = same(y1.g, wT);
  check('昨天臨時停市（休市表沒有）、今天盤中：後端說今天的前一個交易日是 12/15，倒貨、撐住照 12/15 的列出來', eq(y1.lab, ['隔日沖買進（12/15）', '昨天的隔日沖，今天怎樣（12/15）']) && !bT.length && wT['隔日沖・倒貨'].length > 0 && wT['隔日沖・撐住'].length > 0 && !y1.errs.length, { lab: y1.lab, bad: bT.map((n) => [n, y1.g[n], wT[n]]) });
  check('不是停市、只是隔日沖那份少了 12/16 的：後端沒說前一個交易日、或法人已經有 12/16 的，倒貨照樣寫「—」，不拿 12/15 的充數', [y2, y3].every((y) => y.lab[1] === '昨天的隔日沖，今天怎樣' && y.g['隔日沖・倒貨'].n === 0 && /前一個交易日的沒有資料/.test(y.g['隔日沖・倒貨'].no) && !y.errs.length), [y2, y3].map((y) => [y.lab, y.g['隔日沖・倒貨']]));

  // ===== H. 舊檔案、null、整份沒有、讀不到 =====
  const odd = async (gap, o) => { const s = { gap }, p = await open(browser, s, o); await p.page.evaluate(() => T_ready()); const r = await p.page.evaluate(async () => { await T_tab('gap'); await T_nap(120); spkRender(); return { line: T_txt('#sptBody .gp-ln'), lab: [...document.querySelectorAll('#sptBody .spk-gl')].map((x) => x.textContent), btn: Object.fromEntries([...document.querySelectorAll('#sptBody [data-spk-c]')].map((b) => [b.dataset.spkC.replace(/隔日沖・|\d+%以上/g, ''), [T_num(b.dataset.spkC), b.title]])), hd: T_hd() }; }); r.q = s.q.filter((x) => /days=6/.test(x)).length; r.qs = s.q; r.errs = s.errs; await p.ctx.close(); return r; };
  const old = { date: T1, prev: T2, updated: '', branches: {}, candidates: 1, rows: [] };
  const [o1, o2, o3, o4, o5] = await Promise.all([odd(feed(D, { [T1]: old })), odd(feed(D, { [T1]: null })), odd(feed(D, Object.fromEntries(D.map((d) => [d, Object.assign({}, old, { date: d })])))), odd(502), odd(404)]);
  const dash = (o, k) => /—$/.test(o.btn[k][0].trim());
  for (const [o, n] of [[o1, '前一個交易日是舊檔案（沒有這一份）'], [o2, '前一個交易日讀不到（null）']]) check(n + '：上面那一排照常，連兩天、倒貨、撐住寫「—」和原因，不會拿更早的來充數', /現在是 12\/17 的/.test(o.line) && eq(o.lab, ['隔日沖買進（12/17）', '昨天的隔日沖，今天怎樣']) && ['連兩天', '倒貨', '撐住'].every((k) => dash(o, k) && /前一個交易日的沒有資料/.test(o.btn[k][1])) && !dash(o, '重壓') && !o.errs.length, o);
  check('整份都還沒有：寫「還沒有資料」，按鈕是「—」，不會一直重讀', /還沒有資料/.test(o3.line) && Object.keys(o3.btn).every((k) => dash(o3, k)) && o3.q === 1 && !o3.errs.length, o3);
  check('讀不到：寫「讀不到，稍後自動再試」', /讀不到，稍後自動再試/.test(o4.line) && Object.keys(o4.btn).every((k) => dash(o4, k)) && !o4.errs.length, o4);
  check('後端沒有：寫「後端還沒有這份資料」', /後端還沒有這份資料/.test(o5.line) && !o5.errs.length, o5);

  // ===== I. 電腦的寬度、手機、iPad =====
  const fit = () => { const vis = (e) => e && e.offsetParent !== null, bad = []; document.querySelectorAll('#sptBody button,#sptBody .gp-ln,#sptTabs button').forEach((b) => { if (vis(b) && b.scrollWidth > b.clientWidth + 1 && !b.closest('.spt-tabs')) bad.push(b.textContent.slice(0, 20)); }); document.querySelectorAll('#spkList td.gpc,#spkList th').forEach((c) => { if (c.scrollWidth > c.clientWidth + 1) bad.push('格:' + c.textContent.slice(0, 12)); }); return { bad: bad.slice(0, 6), page: document.documentElement.scrollWidth - window.innerWidth }; };
  const wide = [];
  for (const w of [1280, 1366, 1536, 1920]){
    const s = { gap: feed(D) }, p = await open(browser, s, { vp: { width: w, height: w > 1600 ? 1000 : 860 } }); await p.page.evaluate(() => T_ready());
    const r = await p.page.evaluate(async () => { await T_tab('gap'); T_sel(['隔日沖・進場10%以上']); await T_nap(80); const b = [...document.querySelectorAll('#sptTabs button')]; return { col: Math.round(document.querySelector('.spk-rcol').getBoundingClientRect().width), rows: new Set(b.map((x) => Math.round(x.getBoundingClientRect().top))).size, pad: parseFloat(getComputedStyle(b[0]).paddingLeft), hd: T_hd() }; });
    Object.assign(r, { w }, await p.page.evaluate(fit)); wide.push(r); await shot(p.page, 'pc_' + w); r.errs = s.errs; await p.ctx.close();
  }
  if (SHOTS) console.log(JSON.stringify(wide));
  check('電腦 1280、1366、1536、1920 寬：分頁列最多兩排（1920 一排）、按鈕和三欄的字沒有被切、整頁不會左右捲', wide.every((r) => r.rows <= 2 && r.page <= 0 && !r.bad.length && !r.errs.length) && wide.every((r) => (r.w === 1920 ? r.rows === 1 && r.pad >= 2 : r.pad >= 5)), wide);
  const s7 = { gap: feed(D) }, p7 = await open(browser, s7, { dev: 'iPhone 13' }), ev7 = (f, a) => p7.page.evaluate(f, a); await ev7(() => T_ready());
  const m1 = await ev7(async () => { const x = document.querySelector('#sptTabs [data-spk-tab="gap"]'); x.click(); await T_until(() => GAPF.now); T_sel(['隔日沖・進場10%以上']); await T_nap(300); spkRender(); await T_nap(100); return { hd: T_hd(), n: SPK.rows.length, line: T_txt('#sptBody .gp-ln') }; });
  const m1f = await ev7(fit); await shot(p7.page, 'phone_390'); check('手機：第一顆「隔日沖進場」不用捲就整顆看得到（沒有被開關、說明擠下去）', await ev7(() => T_see()));
  check('手機：這一頁、三欄都有，整頁不會左右捲', eq(m1.hd.slice(m1.hd.findIndex((x) => /漲跌/.test(x)) + 1).slice(0, 3), ['隔佔比', '隔日沖(張)', '週轉率']) && m1.n === W['隔日沖・進場10%以上'].length && /現在是 12\/17 的/.test(m1.line) && m1f.page <= 0 && !m1f.bad.length, { m1, m1f });
  const m2 = await (async () => { const c = p7.page.locator('#spkList td[data-gap]').first(); await c.scrollIntoViewIfNeeded(); await shot(p7.page, 'phone_390_cols'); await c.tap(); await p7.page.waitForTimeout(250); const r = await ev7(() => ({ t: document.getElementById('phnInfo').innerText, on: !!document.getElementById('phnInfoB').offsetParent, rows: document.querySelectorAll('#phnInfoB .gp-t tbody tr').length, code: SPK.rows[0].code })); await shot(p7.page, 'phone_390_pop'); await p7.page.goBack(); await p7.page.waitForTimeout(250); r.off = await ev7(() => !document.getElementById('phnInfoB').offsetParent && SPK.on); return r; })();
  check('手機點隔佔比：從下面跳出那一檔的分點名單（不會開 K 線）；按返回只關這一張', m2.on && m2.rows === g17.get(m2.code).b.length && /占成交量/.test(m2.t) && m2.off, m2);
  check('手機沒有網頁錯誤', !s7.errs.length, s7.errs); await p7.ctx.close();
  const s7b = { gap: feed(D) }, p7b = await open(browser, s7b, { dev: 'iPhone 13', path: '/', conds: [{ n: '隔日沖組', side: 'b', c: ['隔日沖・進場10%以上', '主力連買3天'], ts: 1 }] }), n1 = await p7b.page.evaluate(async () => {
    for (let i = 0; i < 60 && !(typeof mShell !== 'undefined' && mShell && mShell.on); i++) await T_nap(100); mShell.tab = 'intel'; mShell.view = null; mRender(); document.querySelector('[data-mstk="tab:cond"]').click();
    for (let i = 0; i < 120 && !(GAPF.now && BMF.data && STK.a.chips && BND.now); i++){ await T_nap(100); mRender(); } mCnd.dirty = true; mCnd.at = 0; mCnd.all = true; mRender(); await T_nap(200); return { rows: [...document.querySelectorAll('#mBody .m-st[data-mcode]')].map((x) => x.dataset.mcode), t: document.getElementById('mBody').innerText.slice(0, 500) }; });
  check('手機首頁的「我的條件」：存過的隔日沖條件一樣用，名單跟選股頁同一份', eq(srt(n1.rows), srt(c2.mix)) && s7b.q.some((x) => /days=6/.test(x)) && !s7b.errs.length, { n1, w: srt(c2.mix), e: s7b.errs }); await p7b.ctx.close();
  const s8 = { gap: feed(D) }, p8 = await open(browser, s8, { dev: 'iPad Pro 11 landscape' }), ev8 = (f, a) => p8.page.evaluate(f, a); await p8.page.setViewportSize({ width: 1180, height: 820 }); await ev8(() => T_ready());
  const i1 = await ev8(async () => { await T_tab('gap'); T_sel(['隔日沖・進場10%以上']); await T_nap(200); return { hd: T_hd(), n: T_list().length, line: T_txt('#sptBody .gp-ln') }; }), i1f = await ev8(fit); await shot(p8.page, 'ipad_1180'); const see = [await ev8(() => T_see())];
  check('iPad 1180：這一頁、三欄都有，字沒有被切、整頁不會左右捲', i1.hd.includes('隔佔比') && /現在是 12\/17 的/.test(i1.line) && i1.n === W['隔日沖・進場10%以上'].length && i1f.page <= 0 && !i1f.bad.length, { i1, i1f });
  const c8 = p8.page.locator('#spkList td[data-gap]').nth(1), i2 = {}; i2.code = await ev8(() => SPK.code); await c8.tap(); await p8.page.waitForTimeout(150); i2.on = await ev8(() => ({ on: T_pop(), x: document.querySelector('#gapPop [data-gap-x]').getBoundingClientRect().width, code: SPK.code })); await shot(p8.page, 'ipad_1180_pop');
  await p8.page.goBack(); await p8.page.waitForTimeout(200); i2.back = await ev8(() => [T_pop(), SPK.on]); await c8.tap(); await p8.page.waitForTimeout(120); await p8.page.touchscreen.tap(700, 60); await p8.page.waitForTimeout(250); i2.out = await ev8(() => [T_pop(), SPK.on, history.state && history.state.ov]); await c8.tap(); await p8.page.waitForTimeout(120); await p8.page.tap('#gapPop [data-gap-x]'); await p8.page.waitForTimeout(250); i2.x = await ev8(() => [T_pop(), SPK.on]);
  check('iPad 點隔佔比：小視窗、關閉鈕夠大、左邊的圖不換；返回、點外面、× 都只關這一張，不會離開選股頁', i2.on.on && i2.on.x >= 40 && i2.on.code === i2.code && eq(i2.back, [false, true]) && eq(i2.out.slice(0, 2), [false, true]) && i2.out[2] !== 'gap' && eq(i2.x, [false, true]), i2);
  await p8.page.setViewportSize({ width: 820, height: 1180 }); await p8.page.waitForTimeout(400); const i3 = await ev8(fit); i3.one = await ev8(() => { const e = document.querySelector('#sptBody .gp-ln'), g = document.createRange(); g.selectNodeContents(e); const t = [...g.getClientRects()].map((x) => x.top + x.height / 2); return Math.round(Math.max(...t) - Math.min(...t)); }); await shot(p8.page, 'ipad_820'); see.push(await ev8(() => T_see())); check('iPad 橫著、直著：第一顆「隔日沖進場」不用捲就整顆看得到', see.every(Boolean), see); check('iPad 直著拿也不會切到字，上面那行說明放得進一行', i3.page <= 0 && !i3.bad.length && i3.one < 10, i3);
  check('iPad 沒有網頁錯誤', !s8.errs.length, s8.errs); await p8.ctx.close();

  // ===== J. 教學 =====
  // ===== 全市場每一檔（2027-01-01 使用者：「為什麼這邊都沒有數字」「全部有的全部弄出來，沒有的就寫零」） =====
  {
    const ALL = {}; seed = 77; [T0, T1, T2].forEach((d) => { const g = G(d), rows = {}; CODES.forEach((c, i) => { if (i % 41 === 7) return; const r = g.get(c), vol = r ? r.vol : ri(100, 9000), net = r ? r.net : i % 3 ? 0 : Math.round(vol * ri(1, 30) / 100); rows[c] = [net, r ? r.pct : Math.round(net / vol * 1000) / 10, vol, net > 0 ? [[1, net]] : []]; }); ALL[d] = { v: 1, date: d, names: BK, rows, left: ['9148'], total: 300, tries: 1 }; });
    const left = '9148', gone = CODES.filter((c, i) => i % 41 === 7 && c !== left), A = (d) => { const m = new Map(Object.entries(ALL[d].rows).map(([c, a]) => [c, { net: a[0], pct: a[1], vol: a[2], lock: 0 }])); G(d).forEach((r, c) => m.set(c, r)); return m; }, a17 = A(T0), a16 = A(T1);
    const s2 = { gap: feed(D), all: { status: 'ok', days: ALL } }, q = await open(browser, s2, {}), e2 = (f, a) => q.page.evaluate(f, a); await e2(() => T_ready());
    check('全市場那一份：沒看這一頁不讀', !s2.qa, s2.qa); await e2(() => T_tab('gap')); await q.page.waitForTimeout(500); check('看這一頁才讀，只讀一次', s2.qa === 1, s2.qa);
    const m1 = await e2(async () => { SPK.x.vol = 0; T_sel(['主力連買3天']); const f = () => ({ c: T_list(), gp: T_col('gp'), gn: T_col('gn'), r: Object.fromEntries(SPK.rows.map((r) => [r.code, r.gpo && [r.gpo.pct, r.gpo.net]])) }), a = f(); document.querySelector('[data-spk-side="s"]').click(); T_sel(['主力連賣3天']); const b = f(); document.querySelector('[data-spk-side="b"]').click(); T_sel(['主力連買3天']); return { a, b, line: T_txt('#sptBody .gp-ln'), tip: document.querySelector('#spkList [data-spk-sort="gp"]').title, sel: [...document.querySelectorAll('#sptBody [data-gap-rg] option')].map((x) => x.textContent + (x.selected ? '*' : '')) }; });
    const r1 = Object.assign({}, m1.b.r, m1.a.r), codes = Object.keys(r1), exp = (c) => (a17.has(c) ? [a17.get(c).pct, a17.get(c).net] : c === left ? null : [0, 0]);
    check('名單每一檔都有隔佔比、隔日沖(張)，不管那天漲多少；沒買、沒成交的寫 0', codes.length > 50 && codes.every((c) => eq(r1[c], exp(c))) && codes.filter((c) => r1[c] && r1[c][0] === 0).length > 10 && codes.some((c) => gone.includes(c)) && m1.a.gp.every((x, i) => (m1.a.c[i] === left ? x === '—' : /^\d+\.\d%$/.test(x))), codes.filter((c) => !eq(r1[c], exp(c))).map((c) => [c, r1[c], exp(c)]).slice(0, 5));
    check('最上面那一行寫清楚：每一檔都有、沒買寫 0、幾檔讀不到；下拉內定「每一檔」', /名單每一檔都有數字，沒買的寫 0（1 檔讀不到，寫「—」）/.test(m1.line) && eq(m1.sel, ['每一檔（不限漲幅）*', '只看漲 7% 以上']) && /每一檔都算，不管那天漲多少：0＝隔日沖分點沒有買超/.test(m1.tip), m1);
    const cnt = (m, f) => srt([...m].filter(([, r]) => r.vol >= 500 && f(r)).map((x) => x[0])), get = () => e2(() => { SPK.x.vol = null; const o = {}; ['隔日沖・進場10%以上', '隔日沖・重壓', '隔日沖・漲停很少隔日沖', '隔日沖・連兩天'].forEach((n) => { T_sel([n]); o[n] = T_list().sort(); }); o.tip = T_btn('隔日沖・重壓').title; T_sel([]); return o; }), w = (a, b, n) => ({ '隔日沖・進場10%以上': cnt(a, (r) => r.pct >= 10), '隔日沖・重壓': cnt(a, (r) => r.pct >= 20), '隔日沖・漲停很少隔日沖': cnt(a, (r) => r.lock === 1 && r.pct < 3), '隔日沖・連兩天': srt([...a].filter(([c, r]) => r.vol >= 500 && r.pct >= 5 && b.has(c) && b.get(c).pct >= 5).map((x) => x[0])) })[n];
    const c1 = await get(), K = Object.keys(c1).filter((n) => n !== 'tip'); check('條件也從每一檔裡挑；按鈕說明寫「每一檔都算，不限漲多少」', K.every((n) => eq(c1[n], w(a17, a16, n).slice(0, 300))) && /每一檔都算，不限漲多少/.test(c1.tip), K.map((n) => [n, c1[n].length, w(a17, a16, n).length]));
    await q.page.selectOption('#sptBody [data-gap-rg]', '7'); await q.page.waitForTimeout(200); const c7 = await get(), m7 = await e2(() => { SPK.x.vol = 0; T_sel(['主力連買3天']); return SPK.rows.map((r) => [r.code, r.gpo && r.gpo.pct]); });
    check('下拉改成「只看漲 7% 以上」：條件只從那幾檔裡挑（跟以前一樣），名單的數字不變', K.every((n) => eq(c7[n], w(G(T0), G(T1), n))) && c7[K[0]].length < c1[K[0]].length && /只在那天漲 7% 以上的股票裡挑/.test(c7.tip) && m7.every(([c, p]) => eq(p, exp(c) && exp(c)[0])), K.map((n) => [n, c7[n].length, w(G(T0), G(T1), n).length]));
    await q.page.reload(); await e2(() => T_ready && T_ready()).catch(() => {}); check('重開還記得選哪一個', await e2(() => gapRg()) === '7'); check('全市場：沒有程式錯誤', !s2.errs.length, s2.errs); await shot(q.page, 'gap_all'); await q.ctx.close();
    // 只有今天的還沒算好
    const s3 = { gap: feed(D), all: { status: 'ok', days: { [T1]: ALL[T1] } } }, q3 = await open(browser, s3, {}), l3 = await q3.page.evaluate(async () => { await T_ready(); await T_tab('gap'); await T_nap(500); T_sel(['隔日沖・進場10%以上']); return { line: T_txt('#sptBody .gp-ln'), n: T_list().length }; });
    check('今天的全市場還沒算好：寫清楚先有漲 7% 以上的，條件照樣能用', /12\/17 全市場的還沒算好，先有那天漲 7% 以上的/.test(l3.line) && l3.n === W['隔日沖・進場10%以上'].length, l3); await q3.ctx.close();
  }
  const p9 = await open(browser, { gap: feed(D) }, {}), g9 = await p9.page.evaluate(() => { const M = JSON.stringify(GUIDE_MORE), t = guideTermsAll().find((x) => x[0] === '選股頁・隔日沖'), c = GUIDE_MORE.find((x) => x.id === 'pick').cards.find((x) => x.k === 'gap'); return { c: !!c && c.b.length, bt: !!SPT_GAP_BT && c.b[c.b.length - 1] === SPT_GAP_BT, dash: /每一檔都有數字，隔日沖分點沒買的寫 0；「—」是分點讀不到/.test(c.b.join('')) && /每一檔都算，不管那天漲多少/.test(c.b[0]) && !/只算那天漲 7% 以上/.test(M), vg: [c.b.some((x) => /量門檻/.test(x) && /500 張/.test(x) && /打 0＝不限/.test(x)), /量門檻：量價、指標、均線、K線、萬紫千紅、隔日沖這六頁/.test(M), /隔日沖/.test(guideTermsAll().filter((x) => /量價（量）/.test(x[0])).map((x) => x[1].find((y) => y[0] === '量門檻')[1]).join('')), !!t && t[1].some((x) => x[0] === '量門檻（隔日沖）' && /500 張/.test(x[1]))], page: /分成 15 頁/.test(M) && !/分成 14 頁/.test(M), t: t ? t[1].map((x) => x[0]) : [], sym: Object.keys(SPT_GAP_C).some((k) => /[<>]/.test(SPT_GAP_C[k].join(''))) }; });
  check('教學、名詞解釋寫清楚：隔日沖也照量門檻（沒填＝500 張）；「—」也可能是分點讀不到', g9.dash && g9.vg.every(Boolean), g9);
  check('新手教學、名詞解釋都有寫，回測那一句接在最後；條件名稱沒有大於小於符號', g9.c >= 10 && g9.bt && g9.page && ['隔日沖', '隔佔比', '重壓', '漲停鎖住', '漲停很少隔日沖', '倒貨', '撐住'].every((x) => g9.t.includes(x)) && !g9.sym, g9); await p9.ctx.close();
  // ===== K. 伺服器：往日那幾份重算過，就要拿到新的 =====
  const kf0 = globalThis.fetch, svQ = []; let svUp = '2026-12-17T19:30:00+08:00';
  globalThis.fetch = async (u, o) => { const n = String(u).split('/tpex/')[1] || ''; svQ.push([n, ((o && o.cf && o.cf.cacheTtlByStatus) || {})['200-299']]); return new Response(JSON.stringify(/index/.test(n) ? { updated: svUp, dates: ['2026-12-17', '2026-12-16', '2026-12-15', '2026-12-14', '2026-12-11', '2026-12-10', '2026-12-09', '2026-12-08', '2026-12-07'] } : { date: n.slice(9, 19) })); };
  const svw = (await import(require('path').join(__dirname, '..', 'src', 'index.js'))).default, svAsk = async (q) => { svQ.length = 0; const j = await (await svw.fetch(new Request(O + '/api/daytrade' + q), {}, { waitUntil(){} })).json(); return { j, a: svQ.filter((x) => !/index/.test(x[0])) }; };
  {   // ?all=4：全市場每一檔那一份。原樣接起來、讀不到的那天給 null 而且只記 30 秒、還沒有清單＝empty
    const kf = globalThis.fetch, seen = [], call = async (q) => { const r = await svw.fetch(new Request(O + '/api/daytrade' + q), {}, { waitUntil(){} }); return { j: await r.json(), c: r.headers.get('cache-control') }; }; let ix = { updated: 'U1', dates: ['2026-12-17', '2026-12-16', '2026-12-15', '2026-12-14', '2026-12-11'] }, down = '';
    globalThis.fetch = async (u) => { const n = String(u).split('/tpex/')[1] || ''; seen.push(n); return n === 'daytrade-all-index.json' ? (ix ? new Response(JSON.stringify(ix)) : new Response('404', { status: 404 })) : n.includes(down || '??') ? new Response('x', { status: 500 }) : new Response(JSON.stringify({ date: n.slice(13, 23), rows: { 9101: [5, 1, 500, []] } })); };
    const a = await call('?all=4'); down = '2026-12-16'; const b = await call('?all=4'); ix = null; const c = await call('?all=4'); globalThis.fetch = kf;
    check('伺服器 ?all=4：最近四天每一檔的接起來；少一天給 null、不久記；還沒有＝empty', eq(Object.keys(a.j.days), ['2026-12-17', '2026-12-16', '2026-12-15', '2026-12-14']) && a.j.status === 'ok' && a.j.days['2026-12-15'].date === '2026-12-15' && seen.some((n) => /^daytrade-all\/2026-12-17\.json\?u=U1$/.test(n)) && /max-age=600/.test(a.c) && b.j.days['2026-12-16'] === null && /max-age=30\b/.test(b.c) && c.j.status === 'empty' && /no-store/.test(c.c), { a, b: b.c, c });
  }
  const sv1 = await svAsk('?days=9'); svUp = '2026-12-18T00:05:00+08:00'; const sv2 = await svAsk('?days=9'), sv3 = await svAsk('?date=2026-12-15'); globalThis.fetch = kf0;
  check('伺服器：清單更新過，每一天的檔案都換新網址（不會拿到記著的舊版）；最近 7 天最多記一小時', sv1.a.length === 9 && sv2.a.every((x, i) => x[0] !== sv1.a[i][0] && x[0].slice(0, 25) === sv1.a[i][0].slice(0, 25)) && sv2.a.slice(0, 8).every((x) => x[1] <= 3600) && sv3.a[0][1] <= 3600 && sv3.a[0][0] === sv2.a[2][0] && sv3.j.day.date === '2026-12-15' && Object.keys(sv2.j.days).length === 9, { sv1: sv1.a.slice(0, 3), sv2: sv2.a.slice(0, 3), sv3: sv3.a });

  await browser.close(); const bad = results.filter((x) => !x).length;
  console.log('\n' + (bad ? bad + ' 項沒過' : '全部通過') + '（' + results.length + ' 項，' + Math.round((Date.now() - t00) / 1000) + ' 秒）'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
