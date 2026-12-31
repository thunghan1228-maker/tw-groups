// 選股頁（/pick）主力籌碼補齊的本機檢查（2026-12-31）：10、20、50 日主力集中度、籌碼12訊號、連三買、身份 4 取幾、大戶每週變化。約半分鐘。
// 資料全部自己編（代號 91xx、92xx、95xx）；每一顆的名單都用另外寫的一份算法核對（從編的數字直接算，不從頁面抄）。
// 檢查：最前面三排的順序和按鈕、跟別頁同名的是同一份名單、多方空方對稱、前一天用前一天的集中度、沒有那一份時退回 5、10、20 日而且說明寫明、還在讀寫「…」、
//   大戶四排＋兩個下拉、「前幾」先看量門檻、換張數和週期點著的一起換、存成我的條件再叫回來、手機列名單、ETF 專區沒有籌碼頁、三種寬度不破版。
// 跑法：node build/assemble.js && node scripts/pick_chip12_check.js      要留截圖：SHOTS=/某個資料夾
'use strict';
require('./lib/net_guard');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', PREV = '2026-12-16', SHOTS = process.env.SHOTS || '';
const results = [], eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), srt = (a) => a.slice().sort();
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1100))); }
let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)), half = () => rnd() < 0.5;
const BM = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'];
const LAMP_F = ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], BAND_F = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'];
const KD = 'fi_3 fi_5 fi_s1 fi_s5 fi_a1 fi_a5 ti_3 ti_5 ti_s1 ti_s5 ti_a1 ti_a5 de_a1 de_a5 in_a1 in_a5 in_all in_ft wr_3 wr_5 wr_s1 wr_s5 wr_a1 wr_a5 mg_3 mg_5 mg_s1 mg_s5 mg_a1 mg_a5 mg_u1 mg_du5 ml_lock1 ml_lock2 sb_dn1 sb_dn3 bh_w1 bh_w2 ma_on20 lamp4'.split(' ');
const CODES = Array.from({ length: 70 }, (_, i) => String(9101 + i)).concat(Array.from({ length: 60 }, (_, i) => String(9201 + i)), Array.from({ length: 30 }, (_, i) => String(9501 + i)));
const DAYS = 53;   // 每天的主力、成交量 → 集中度、連買天數、合計都從這裡加
const FLOW = new Map(CODES.map((c, i) => { let m = ri(-300, 300); return [c, Array.from({ length: DAYS }, () => { if (rnd() < 0.15) m = ri(-300, 300); return [m + ri(-250, 250), i % 9 === 4 ? ri(100, 420) : ri(600, 2600)]; })]; }));
function world(date, back, salt){   // back＝最後一天往前幾天
  seed = salt; const N = DAYS - back, bm = {}, lamp = [], band = [], cs = {}, bc = {}, sum = (a, n, k) => a.slice(N - n, N).reduce((p, x) => p + x[k], 0);
  CODES.forEach((c) => {
    const f = FLOW.get(c), px = ri(20, 400), sg = Math.sign(f[N - 1][0]); let st = 0; while (st < N && sg && Math.sign(f[N - 1 - st][0]) === sg) st += 1;
    const d = [1, 5, 10, 20].map((n) => sum(f, n, 0)), v = [1, 5, 10, 20].map((n) => sum(f, n, 1)), av = Math.round(v[3] / 20);
    bm[c] = ['測試' + c, sg * st, ...d, d[0] * px / 10, d[1] * px / 10, d[2] * px / 10, ...v, av, ri(3e4, 9e5), px, ri(-90, 90) / 10];
    lamp.push([c, '測試' + c, px, 1, av, 0, 0, 0, [0, 0, 0, 0, 0], [1, 1, 1, 1], f[N - 1][1]]); band.push([c, '測試' + c, px, 1, f[N - 1][1], av, 1, 1, 1, 1, 10, 1, 0, 0, 1, 900, 1]);
    const fo = ri(-2000, 2000), t = half() ? 0 : ri(-500, 500); cs[c] = { name: '測試' + c, group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: 1, trust: 1, dealer: 0, total: 0, retail: 0 }, close: px, prevClose: px - 1, changePct: 1, volume: 900, foreign: fo, trust: t, dealer: 0, total: fo + t, retail: -(fo + t), mf: { net: 1, pct: 1 } };
    bc[c] = [ri(-6, 6), ri(-300, 300), 1, 1, 1];
  });
  const conds = {}; KD.forEach((k) => ['_u', '_d'].forEach((e) => { if (k + e === 'mg_u1_d') return; const p = 0.05 + rnd() * 0.3; conds[k + e] = CODES.map((c, i) => i).filter(() => rnd() < p); }));
  const pc = (tf) => ({ status: 'ok', v: 1, date, tf, complete: true, asOf: { price: date, inst: date, margin: PREV, lend: PREV, holder: '2026-12-11', hedge: PREV }, codes: CODES, conds, none: { mg_u1_d: '使用率低的沒有意義，空方不算' } });
  return { date, N, bm: { status: 'ok', date, days: 45, minAvgVol: 500, pagesLeft: 0, cols: BM, rows: bm }, lamp: { status: 'ok', date, complete: true, windows: [13, 21, 34, 55], fields: LAMP_F, rows: lamp }, band: { status: 'ok', date, live: false, session: false, asOf: null, fields: BAND_F, rows: band }, conds,
    chips: { status: 'ok', date, dates: [DATE, PREV], institutionalDates: [DATE, PREV], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: cs }, bc: { status: 'ok', date, late: 0, cols: ['streak', 'c1', 'c5', 'c10', 'c20'], rows: bc }, pc };
}
const W0 = world(DATE, 0, 21), W1 = world(PREV, 1, 22);
// 集中度的答案：往前一天一天加到 n 天（跟程式的切片加總不同寫法）
function conc(c, N, n){ const f = FLOW.get(c); let m = 0, v = 0; for (let i = N; i > N - n; i -= 1){ m += f[i - 1][0]; v += f[i - 1][1]; } return m / v * 100; }
function concAll(N){ const o = {}; CODES.forEach((c) => { const a = [10, 20, 50].map((n) => conc(c, N, n)), b = [10, 20, 50].map((n) => conc(c, N - 1, n)); o[c] = a.concat(a.every((x, i) => x > b[i]) ? 1 : a.every((x, i) => x < b[i]) ? -1 : 0); }); return o; }
const C0 = concAll(DAYS), C1 = concAll(DAYS - 1);
const CONC = { status: 'ok', date: DATE, prev: PREV, need: 50, used: 50, usedPrev: 47, cols: ['c10', 'c20', 'c50', 'up', 'p10', 'p20', 'p50', 'pup'], rows: Object.fromEntries(CODES.map((c) => [c, C0[c].concat(C1[c])])) };
CONC.rows['9103'] = [12.5, 3, null, null, 1, 1, null, null];   // 50 日算不出來的一檔：短期、任一照算，其他三項不算
// 大戶：每一種張數一份；9110 沒有這一檔，9111 比 4 週前沒有資料
const LV = [400, 600, 800, 1000], SPAN = [1, 2, 3, 4, 8, 12], HC = ['pct', 'n', 'pp'].concat(...SPAN.map((s) => ['d' + s, 'h' + s]), ['rp', 'rn']);
const HOLD = Object.fromEntries(LV.map((lv) => { seed = lv; const rows = {}; CODES.concat(['9998']).forEach((c) => { if (c === '9110') return; rows[c] = [ri(1000, 9000) / 100, ri(1, 60), 1].concat(...SPAN.map((s) => [ri(-60 * s, 60 * s) / 10, ri(-6 * s, 6 * s)]), [ri(-9, 9), ri(-5, 5)]); }); rows['9111'][HC.indexOf('d4')] = rows['9111'][HC.indexOf('h4')] = null; rows['9998'][3] = 99; return [lv, { status: 'ok', lv, date: '2026-12-11', span: SPAN, weeks: ['2026-12-04', '2026-11-27', '2026-11-20', '2026-11-13', '2026-10-16', '2026-09-18'], cols: HC, rows }]; }));
let html = '';
async function open(browser, st, o){
  o = o || {};
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1536, height: 900 }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.phone ? devices[o.phone] : {}));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('seed')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('seed', '1'); } catch (_){} }, { chipAsof: 'day', watchData: JSON.stringify({ data: { groups: [], settings: {}, conds: o.conds || [] }, version: 0 }), condsIn: '1' });
  await ctx.clock.install({ time: new Date('2026-12-17T14:30:00Z') });
  const J = (r, j, s) => r.fulfill({ status: s || 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(j) }), q = (r) => new URL(r.request().url()).searchParams, day = (r) => (q(r).get('date') === PREV || q(r).get('day') === 'prev' ? W1 : W0);
  await ctx.route('**/*', (r) => (r.request().url().startsWith(O) ? r.fallback() : r.fulfill({ status: 204, body: '' })));
  await ctx.route((u) => u.origin === O && !u.pathname.startsWith('/api/'), (r) => { const u = new URL(r.request().url()); return u.pathname === '/' || u.pathname === '/pick' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: /embed=chart/.test(u.search) ? '<!doctype html><title>圖</title>' : html }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route((u) => u.origin === O && u.pathname.startsWith('/api/'), (r) => J(r, {}));
  for (const [u, k] of [['chips-daily', 'chips'], ['broker-count', 'bc'], ['lamp4', 'lamp'], ['band-board', 'band']]) await ctx.route('**/api/' + u + '**', (r) => J(r, day(r)[k]));
  await ctx.route('**/api/broker-main**', async (r) => { if (q(r).get('conc') !== '1') return st.mode === 'nobm' ? J(r, { detail: 'x' }, 500) : J(r, day(r).bm); st.conc = (st.conc || 0) + 1; if (st.mode === 'wait') return new Promise((ok) => { st.go = () => { J(r, CONC); ok(); }; }); return st.mode === 'none' ? J(r, { status: 'empty' }) : st.mode === 'old' ? J(r, { detail: 'x' }, 500) : J(r, st.mode === 'short' ? Object.assign({}, CONC, { used: 48 }) : CONC); });
  await ctx.route('**/api/holder-board**', (r) => { const lv = q(r).get('lv'); (st.hold = st.hold || []).push(lv); return st.mode === 'none' ? J(r, { status: 'empty' }) : J(r, HOLD[lv]); });
  await ctx.route('**/api/stock-models**', (r) => J(r, { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [] }));
  await ctx.route('**/api/inst-rank**', (r) => J(r, { status: 'ok', date: day(r).date, markets: ['OTC', 'TSE'], rows: [] }));
  await ctx.route('**/api/pick-conds**', (r) => J(r, day(r).pc(q(r).get('tf') || 'd')));
  await ctx.route('**/api/pick-ma**', (r) => J(r, { detail: 'Not Found' }, 404));
  const page = await ctx.newPage(); st.errs = st.errs || []; page.on('pageerror', (e) => st.errs.push(String(e).slice(0, 300)));
  await page.goto(O + (o.phone ? '/' : '/pick'), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  await page.evaluate(() => {
    window.T_nap = (n) => new Promise((r) => setTimeout(r, n));
    window.T_wait = async (f) => { for (let i = 0; i < 120; i++){ try { if (f()) return true; } catch (_){} await T_nap(80); } return false; };
    window.T_side = async (s) => { document.querySelector('[data-spk-side="' + s + '"]').click(); await T_nap(30); };
    window.T_tab = (k) => document.querySelector('#sptTabs [data-spk-tab="' + k + '"]').click();
    window.T_set = (n) => { const o = SPK.P.by[n]; return o && o.m && !o.no ? [...o.m.keys()].map(String).sort() : o ? (o.no ? '—' : '…') : null; };
    window.T_chg = (el, v) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
    window.T_rows = () => [...document.querySelectorAll('#sptBody .spk-grp')].map((g) => [g.querySelector('.spk-gl').childNodes[0].textContent, [...g.querySelectorAll('.spk-chips > [data-spk-c]')].map((x) => [x.dataset.spkC, x.textContent, x.querySelector('b').textContent])]);
    window.T_list = () => spkIn(() => { const R = spkRows(SPK.side, SPK.P); return R.codes ? R.codes.slice().sort() : null; });
  });
  return { ctx, page };
}
// ---- 另外寫的答案 ----
function topN(list, n){ const a = list.filter((x) => x[1] > 0).sort((p, q) => q[1] - p[1]); if (a.length <= n) return a.map((x) => x[0]); const cut = a[n - 1][1]; return a.filter((x) => x[1] >= cut).map((x) => x[0]); }
function want(W, C, sg){
  const g = (c, k) => W.bm.rows[c][BM.indexOf(k)], has = (k, c) => (W.conds[k + (sg > 0 ? '_u' : '_d')] || []).includes(CODES.indexOf(c)), pick = (f) => CODES.filter(f).sort(), w = sg > 0 ? '買' : '賣';
  const v = (c, i) => (C[c][i] === null ? -Infinity : sg * C[c][i]), t = { a: (c) => v(c, 2) > 0 && v(c, 1) > v(c, 2) && v(c, 0) > v(c, 1), u: (c) => v(c, 3) === 1, o: (c) => Math.max(v(c, 0), v(c, 1), v(c, 2)) > 10, l: (c) => Math.min(v(c, 0), v(c, 1), v(c, 2)) > 10, s: (c) => v(c, 0) > 10 };
  const cnt = (ks, c) => ks.reduce((p, k) => p + (t[k](c) ? 1 : 0), 0), o = { '大主力・小蝌蚪': pick(t.a), '大主力・集中三增': pick(t.u), '大主力・集中任一10%以上': pick(t.o), '大主力・集中全部10%以上': pick(t.l), '大主力・集中短期10%以上': pick(t.s) };
  [2, 3].forEach((k) => { o['籌碼・主力集中4取' + k + '以上'] = pick((c) => cnt(['a', 'u', 'o', 'l'], c) >= k); }); [3, 5].forEach((k) => { o['大主力・集中5取' + k] = pick((c) => cnt(['a', 'u', 'o', 'l', 's'], c) >= k); });
  const big100 = new Set(topN(CODES.map((c) => [c, sg * g(c, 'a1')]), 100)), sig = (c) => [[sg * g(c, 'streak') >= 3, sg * g(c, 'streak') >= 5, big100.has(c)]].concat(['fi', 'mg', 'wr'].map((k) => [has(k + '_3', c), has(k + '_5', c), has(k + '_a1', c)]));
  [1, 3, 5].forEach((k) => { o['籌碼・12訊號12取' + k + '以上'] = pick((c) => sig(c).flat().filter(Boolean).length >= k); }); o['籌碼・12訊號4種身份到齊'] = pick((c) => sig(c).every((a) => a.some(Boolean)));
  // 四種身份：每一種只要中自己那幾項的任何一項
  const sh = [1, 5, 10].map((n) => new Set(topN(CODES.map((c) => [c, sg * g(c, 'd' + n) / g(c, 'shares')]), 100))), am = [1, 5, 10].map((n) => new Set(topN(CODES.map((c) => [c, sg * g(c, 'a' + n)]), 100))), days = new Set(topN(CODES.map((c) => [c, sg * g(c, 'streak')]), 20)), R = W.chips.stocks, B = W.bc.rows;
  const c1 = new Set(topN(CODES.map((c) => [c, sg * B[c][1]]), 100)), r1 = new Set(topN(CODES.map((c) => [c, sg * (R[c].foreign + R[c].trust)]), 100)), r2 = new Set(topN(CODES.map((c) => [c, sg * (R[c].foreign + R[c].trust) * R[c].close]), 100));
  const six = (k) => ['_3', '_5', '_s1', '_s5', '_a1', '_a5'].map((x) => k + x), id = (c) => [cnt(['a', 'u', 'o', 'l', 's'], c) > 0 || sg * g(c, 'streak') >= 3 || days.has(c) || sh.concat(am).some((x) => x.has(c)), six('fi').concat(six('mg'), ['mg_u1', 'mg_du5'], six('wr')).some((k) => has(k, c)), six('ti').concat(['in_all', 'in_ft', 'in_a1', 'in_a5', 'de_a1', 'de_a5']).some((k) => has(k, c)), sg * B[c][0] >= 3 || c1.has(c) || r1.has(c) || r2.has(c)].filter(Boolean).length;
  [2, 3, 4].forEach((k) => { o['海撈・身份4取' + k] = pick((c) => id(c) >= k); });
  return { o, w };
}
function wantH(lv, wk, sg, vol){   // 大戶那幾排：vol＝哪些股票夠量
  const D = HOLD[lv].rows, U = CODES.filter((c) => D[c] && vol(c)), x = (c, k) => { const v = D[c][HC.indexOf(k)]; return v === null ? NaN : v; }, d = (c) => sg * x(c, 'd' + wk), h = (c) => sg * x(c, 'h' + wk), rp = (c) => sg * x(c, 'rp');
  const ge = (f, v) => U.filter((c) => f(c) >= v), top = (f, n) => U.filter((c) => f(c) > 0).sort((p, q) => f(q) - f(p) || x(q, 'pct') - x(p, 'pct') || (p < q ? -1 : 1)).slice(0, n), hi = (k, n) => top((c) => x(c, k), n), at = (sets, k) => U.filter((c) => sets.filter((s) => s.includes(c)).length >= k);
  const g1 = [ge(d, 1), top(d, 20), hi('pct', 20)], g2 = [ge(h, 1), top(h, 20), hi('n', 20)], g3 = [ge(rp, 1), top(rp, 20)], e = sg < 0 ? '空方' : '', z = sg < 0 ? '減' : '增', L = '大主力・' + (lv === 1000 ? '千' : lv) + '張大戶', W = L + wk + '週';
  return { [W + '持股' + z + '5%以上']: ge(d, 5), [W + '持股' + z + '幅前20']: top(d, 20), [L + '總持股前20']: hi('pct', 20), [W + e + '持股3取2']: at(g1, 2), [W + '戶數' + z + '7戶以上']: ge(h, 7), [W + '戶數' + z + (sg < 0 ? '少' : '加') + '前10']: top(h, 10), [L + '總戶數前20']: hi('n', 20), [W + e + '戶數3取2']: at(g2, 2),
    [L + '連' + z + '5週以上']: ge(rp, 5), [L + '連' + z + '週數前20']: top(rp, 20), [L + e + '週數2取2']: at(g3, 2), [W + e + '三群齊發']: U.filter((c) => [g1, g2, g3].every((g) => g.some((s) => s.includes(c)))), [W + e + '9取6']: at(g1.concat(g2, g3, [ge((c) => sg * x(c, 'rn'), 1)]), 6) };
}
const volOf = (n) => (c) => FLOW.get(c)[DAYS - 1][1] >= n;

(async () => {
  html = await renderHome(); const browser = await chromium.launch(), st = {}, t0 = Date.now();
  const { ctx, page } = await open(browser, st), ev = (f, a) => page.evaluate(f, a), shot = async (n) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + n + '.png' }); };
  const r0 = await ev(() => T_wait(() => SPK.P && SPK.P.N && STK.a.chips && BMF.data && LMP.data && BND.now && BCF.data && PCF.d.now && CCF.data)); check('頁面開得起來、集中度那一份讀得到', r0, st.errs);

  // ===== A. 最前面三排 =====
  for (const [s, sg] of [['b', 1], ['s', -1]]){
    const w = s === 'b' ? '買' : '賣', cw = s === 'b' ? '主力集中度' : '主力賣超集中度', a = await ev(async (s) => { await T_side(s); T_tab('main'); return T_rows(); }, s);
    check((s === 'b' ? '多方' : '空方') + '：主力籌碼最前面三排照順序（12 訊號 4 顆、集中度 7 顆、連三' + w + ' 5 顆），再來才是原本的籌碼連' + w, eq(a.slice(0, 4).map((r) => [r[0], r[1].length]).slice(0, 3), [['籌碼12訊號', 4], ['主力集中度', 7], ['連三' + w, 5]]) && a[3][0] === '籌碼連' + w && eq(a[0][1].map((x) => x[1].replace(/\d+$/, '')), ['12取1以上', '12取3以上', '12取5以上', '4種身份到齊'].map((x) => '籌碼12訊號 ' + x))
      && eq(a[2][1].map((x) => x[1].replace(/\d+$/, '')), ['主力', '外資', '融資主力', '權證主力', '投信'].map((x) => x + '連三' + w)) && a[1][1][0][1].indexOf(cw + (s === 'b' ? '多' : '空') + '頭排列（小蝌蚪）') === 0 && a[1][1][1][1].indexOf(cw + '三期皆較前一天增加') === 0, a.slice(0, 4));
    const W = want(W0, CONC.rows, sg), names = Object.keys(W.o), got = await ev((ns) => ns.map((n) => T_set(n)), names), bad = names.filter((n, i) => !eq(got[i], W.o[n]));
    check((s === 'b' ? '多方' : '空方') + '：集中度九條、12 訊號四條、身份 4 取 2、3、4，跟另外寫的算法一檔不差', !bad.length, bad.map((n) => [n, got[names.indexOf(n)] && got[names.indexOf(n)].length, W.o[n].length]));
    check((s === 'b' ? '多方' : '空方') + '：每一種都有股票、也不是全部（不是巧合都一樣）', names.filter((n) => W.o[n].length > 0 && W.o[n].length < CODES.length).length >= names.length - 2, names.map((n) => [n, W.o[n].length]));
    const same = await ev(async () => { const m = {}; T_tab('main'); T_rows().slice(0, 3).forEach((r) => r[1].forEach((x) => { m[x[0]] = x[2]; })); const o = {}; ['big', 'in', 'out'].forEach((k) => { T_tab(k); T_rows().forEach((r) => r[1].forEach((x) => { if (m[x[0]] !== undefined) o[x[0]] = [m[x[0]], x[2]]; })); }); return o; });
    check((s === 'b' ? '多方' : '空方') + '：跟大主力、內部、外部那幾頁同名的十顆，兩邊檔數一樣', Object.keys(same).length === 10 && Object.values(same).every((x) => x[0] === x[1]), same);
  }
  await ev(async () => { await T_side('b'); T_tab('main'); await T_nap(60); }); await shot('main');
  const tip = await ev(() => ['大主力・小蝌蚪', '大主力・集中三增', '籌碼・12訊號12取3以上'].map((n) => SPK.P.by[n].tip));
  check('說明：小蝌蚪第一句是白話、寫 10、20、50 日；三增寫跟前一個交易日比；12 訊號寫明是我們自己定的', tip[0].indexOf('最近 10、20、50 日主力都是買超，而且越近買得越兇') === 0 && /前一個交易日的同一期/.test(tip[1]) && /我們自己定的/.test(tip[2]) && !/先用/.test(tip.join('')), tip);

  // ===== B. 籌碼篩選下拉、前一天 =====
  const f1 = await ev(async () => { T_tab('ma'); const q = document.querySelector('#sptTech [data-spk-chip]'), op = [...q.options].map((x) => x.textContent); T_chg(q, 'ck'); await T_nap(40); document.querySelector('#sptBody [data-spk-c="均線・站上月線"]').click(); const l = T_list(), x = T_set('大主力・小蝌蚪').filter((c) => T_set('均線・站上月線').includes(c)); document.querySelector('[data-spk-clrall]').click(); return { op, ok: JSON.stringify(l) === JSON.stringify(x), n: x.length }; });
  check('技術那幾頁的「籌碼篩選」有「主力集中度（小蝌蚪）」和 12 訊號，選了以後名單＝兩個都符合', f1.op.includes('主力集中度（小蝌蚪）') && f1.op.some((x) => /12取3/.test(x)) && f1.ok && f1.n > 0, f1);
  const p1 = await ev(async () => { T_tab('main'); document.querySelector('[data-spk-asof="prev"]').click(); const ok = await T_wait(() => { let r = false; spkIn(() => { r = BMF.data && BMF.data.date === '2026-12-16'; }); return r && SPK.P.by['大主力・小蝌蚪'].m && /12\/16/.test(SPK.P.by['大主力・小蝌蚪'].tip); }); return { ok, x: ['大主力・小蝌蚪', '大主力・集中三增', '籌碼・主力集中4取2以上', '籌碼・12訊號12取3以上'].map((n) => T_set(n)), tip: SPK.P.by['大主力・小蝌蚪'].tip }; });
  const Wp = want(W1, Object.fromEntries(CODES.map((c) => [c, c === '9103' ? [1, 1, null, null] : C1[c]])), 1).o;
  check('切到「前一天」：用前一個交易日的集中度（也是 10、20、50 日），而且寫明 50 日那期用了 47 天', p1.ok && eq(p1.x, ['大主力・小蝌蚪', '大主力・集中三增', '籌碼・主力集中4取2以上', '籌碼・12訊號12取3以上'].map((n) => Wp[n])) && /只存了 47 天/.test(p1.tip), { ok: p1.ok, tip: p1.tip, n: p1.x.map((x) => x.length), w: Object.values(Wp).map((x) => x.length) });
  await ev(async () => { document.querySelector('[data-spk-asof="day"]').click(); await T_nap(60); });

  // ===== C. 大戶每週變化 =====
  for (const [s, sg] of [['b', 1], ['s', -1]]){
    const g = await ev(async (s) => { await T_side(s); T_tab('big'); await T_wait(() => HBF[1000].data); await T_nap(120); const r = T_rows(), o = {}; r.slice(-4).forEach((x) => x[1].forEach((y) => { o[y[0]] = T_set(y[0]); })); return { o, rows: r.slice(-5).map((x) => [x[0], x[1].length]), num: r.slice(-4).every((x) => x[1].every((y) => y[2] === String(T_set(y[0]).length))) }; }, s), w = wantH(1000, 1, sg, volOf(500));
    const bad = Object.keys(w).filter((k) => !eq(g.o[k], srt(w[k])));
    check((s === 'b' ? '多方' : '空方') + '：千張大戶四排 13 顆，跟另外寫的算法一檔不差（先過濾當日量 500 張以上，再排前幾名）', !bad.length && Object.keys(g.o).length === 13 && g.num && eq(g.rows, [['千張大戶', 0], ['大戶持股', 4], ['大戶戶數', 4], ['大戶連' + (s === 'b' ? '增' : '減') + '週數', 3], ['大戶總統計', 2]]), { bad: bad.map((k) => [k, g.o[k] && g.o[k].length, w[k].length]), rows: g.rows, names: Object.keys(g.o) });
  }
  await ev(() => T_side('b')); if (SHOTS){ await ev(() => { document.querySelector('.spt-hb').scrollIntoView(); }); await shot('holder'); }
  const h1 = await ev(async () => { const c = [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => /持股增5%以上$/.test(x.dataset.spkC)); c.click(); const a = SPK.sel.b.slice(); T_chg(document.querySelector('[data-spk-hb="pa"]'), '3'); const b = SPK.sel.b.slice(); T_chg(document.querySelector('[data-spk-hb="l"]'), '400'); const d = SPK.sel.b.slice(); await T_wait(() => HBF[400].data); await T_nap(80); T_chg(document.querySelector('[data-spk-hb="w"]'), '4'); const e = SPK.sel.b.slice(); await T_nap(60); return { a, b, d, e, l: T_list(), tip: SPK.P.by[SPK.sel.b[0]].tip, st: JSON.parse(localStorage.getItem('spkPrefs')).dn, tab: document.querySelector('#sptTabs [data-spk-tab="big"]').textContent }; });
  const wh = wantH(400, 4, 1, volOf(500)), w3 = CODES.filter((c) => HOLD[400].rows[c] && volOf(500)(c) && HOLD[400].rows[c][HC.indexOf('d4')] >= 3).sort();
  check('換門檻、張數、週期：點著的那一顆一起換（名稱跟著變），名單照新的算，選過的記得住，分頁上寫點了 1 個', eq([h1.a, h1.b, h1.d, h1.e], [['大主力・千張大戶1週持股增5%以上'], ['大主力・千張大戶1週持股增3%以上'], ['大主力・400張大戶1週持股增3%以上'], ['大主力・400張大戶4週持股增3%以上']]) && eq(h1.l, w3) && h1.st.hbl === 400 && h1.st.hbw === 4 && h1.st.hbpa === 3 && /1$/.test(h1.tab) && /400 張以上/.test(h1.tip) && /4 週前（11\/13）/.test(h1.tip) && Object.keys(wh).length === 13, { h1, w3 });
  const h2 = await ev(async () => { const n = '大主力・400張大戶4週持股增幅前20', v = document.getElementById('spkVol'); T_chg(v, '0'); await T_nap(60); const a = T_set(n); T_chg(document.getElementById('spkVol'), '1500'); await T_nap(60); const b = T_set(n); T_chg(document.getElementById('spkVol'), ''); await T_nap(40); return { a, b }; });
  check('改量門檻：「前 20 大」照新的量門檻重排（0＝不限），不是先排再拿掉', eq(h2.a, srt(wantH(400, 4, 1, () => true)['大主力・400張大戶4週持股增幅前20'])) && eq(h2.b, srt(wantH(400, 4, 1, volOf(1500))['大主力・400張大戶4週持股增幅前20'])) && h2.b.length === 20 && !eq(h2.a, h2.b), { a: h2.a.length, b: h2.b.length });
  const h3 = await ev(async () => { const c = condPack(SPK.sel.b, SPK.x, 'b'), keep = SPK.sel.b.slice(); document.querySelector('[data-spk-clrall]').click(); T_chg(document.querySelector('[data-spk-hb="l"]'), '1000'); T_chg(document.querySelector('[data-spk-hb="w"]'), '1'); const u = condUnpack(c, 'b'); SPK.sel.b = u.sel; spkFeedKick(); spkRender(); await T_nap(60); const p = [...document.querySelectorAll('#sptBody .spk-c.on')].map((x) => x.childNodes[0].textContent); const r = { c, same: JSON.stringify(u.sel) === JSON.stringify(keep), l: T_list(), p }; document.querySelector('[data-spk-clrall]').click(); return r; });
  check('存成我的條件再叫回來：一樣的名單；張數、週期跟上面下拉不一樣的，按鈕上寫出來', h3.same && h3.c.length === 1 && h3.c[0].length <= 40 && eq(h3.l, w3) && h3.p.length === 1 && h3.p[0].indexOf('400張大戶 4週 ') === 0, h3);
  const lt = await ev(() => { const a = []; ['b', 's'].forEach((s) => Object.keys(HB_K).forEach((k) => HB_LV.forEach((lv) => HB_WK.forEach((wk) => (HB_K[k].o.length ? HB_K[k].o : [0]).forEach((v) => { const n = hbName(k, s === 's' ? 1 : 0, lv, wk, v), z = hbBy(n); if (/[<>|]/.test(n) || n.length > 40 || !z || z.k !== k || z.lv !== lv || z.v !== v || (HB_K[k].w && z.wk !== wk)) a.push(n); }))))); return a; });
  check('大戶那幾種每一個參數的名稱：找得回來、不撞名、沒有 < > |、不超過 40 個字', !lt.length, lt.slice(0, 6));
  const wd = [];
  for (const [w, h] of [[1366, 768], [1536, 900], [1920, 1080]]){ await page.setViewportSize({ width: w, height: h }); for (const s of ['b', 's']) wd.push(...await ev(async ([w, s]) => { await T_side(s); const bad = []; for (const k of ['main', 'big']){ T_tab(k); await T_nap(30); const c = document.getElementById('spkConds'), R = c.getBoundingClientRect(); if (c.scrollWidth > c.clientWidth + 1) bad.push([w, s, k, '左右捲']); document.querySelectorAll('#sptBody .spk-chips > *').forEach((x) => { const r = x.getBoundingClientRect(); if (r.right > R.right + 1) bad.push([w, s, k, x.textContent.slice(0, 20), '超出']); if (x.dataset.spkC && r.height > 34) bad.push([w, s, k, x.textContent.slice(0, 20), '折行', Math.round(r.height)]); }); } return bad; }, [w, s])); }
  check('三種寬度：這兩頁的按鈕不折行、不超出、不用左右捲', !wd.length, wd.slice(0, 8));
  const e1 = await ev(async () => { await T_side('b'); document.querySelector('[data-etf-on]').click(); await T_nap(200); const t = [...document.querySelectorAll('#sptTabs [data-spk-tab]')].map((x) => x.dataset.spkTab); document.querySelector('[data-etf-on]').click(); await T_nap(100); return t; });
  check('ETF 專區沒有籌碼那幾頁', e1.length > 0 && !['main', 'big', 'in', 'out'].some((k) => e1.includes(k)), e1);
  await ctx.close();

  // ===== D. 還沒有那一份、只存了 48 天、還在讀 =====
  for (const mode of ['none', 'old', 'short']){
    const s2 = { errs: st.errs, mode }, T = await open(browser, s2), r = await T.page.evaluate(async () => { await T_wait(() => SPK.P && SPK.P.N && STK.a.chips && BMF.data && BCF.data && PCF.d.now && CCF.at); await T_nap(120); T_tab('main'); const o = { m: T_rows()[1][1].map((x) => x[1]), a: T_set('大主力・小蝌蚪'), u: T_set('大主力・集中三增'), tip: SPK.P.by['大主力・小蝌蚪'].tip }; T_tab('big'); await T_wait(() => HBF[1000].at); await T_nap(100); o.h = T_rows().slice(-4).map((x) => x[1].map((y) => y[2])); o.why = SPK.P.by['大主力・千張大戶1週三群齊發'].no; o.old = T_set('大主力・25取13'); return o; });
    if (mode === 'short') check('只存了 48 天：照樣用 10、20、50 日，說明寫明 50 日那期先用 48 天', /只存了 48 天/.test(r.tip) && eq(r.a, want(W0, CONC.rows, 1).o['大主力・小蝌蚪']), r.tip);
    else { const g = (c, n) => W0.bm.rows[c][BM.indexOf('d' + n)] / W0.bm.rows[c][BM.indexOf('v' + n)];
      check((mode === 'none' ? '還沒有那一份' : '那一份讀不到') + '：退回 5、10、20 日，整排都有數字，說明寫明；三增的按鈕也換字', eq(r.a, CODES.filter((c) => g(c, 20) > 0 && g(c, 10) > g(c, 20) && g(c, 5) > g(c, 10))) && eq(r.u, CODES.filter((c) => g(c, 10) > g(c, 20) && g(c, 5) > g(c, 10))) && /先用 5、10、20 日/.test(r.tip) && /最近 5、10、20 日/.test(r.tip) && r.m.every((x) => /\d$/.test(x)) && /一段比一段大/.test(r.m[1]) && Array.isArray(r.old), r);
      if (mode === 'none') check('大戶那一份還沒有：那幾顆寫「—」和原因，別的不受影響', r.h.every((x) => x.every((y) => y === '—')) && /還沒整理好/.test(r.why), r); }
    await T.ctx.close();
  }
  { const s2 = { errs: st.errs, mode: 'wait' }, T = await open(browser, s2), r = await T.page.evaluate(async () => { await T_wait(() => SPK.P && SPK.P.N && STK.a.chips && BMF.data && BCF.data && PCF.d.now && CCF.job); await T_nap(100); return [T_set('大主力・小蝌蚪'), T_set('大主力・25取13'), T_set('大主力・主連3').length > 0]; }); s2.go(); const r2 = await T.page.evaluate(async () => { await T_wait(() => CCF.data); await T_nap(100); return T_set('大主力・小蝌蚪'); });
    check('第一次還在讀：集中度寫「…」不寫 0、也不先列錯的；讀到就換上', eq(r, ['…', '…', true]) && eq(r2, want(W0, CONC.rows, 1).o['大主力・小蝌蚪']), [r, r2 && r2.length]); await T.ctx.close(); }

  { const s4 = { errs: st.errs, mode: 'nobm' }, T = await open(browser, s4), r = await T.page.evaluate(async () => { await T_wait(() => SPK.P && SPK.P.N && STK.a.chips && PCF.d.now && BMF.at); T_tab('big'); await T_wait(() => HBF[1000].data); await T_nap(120); const o = { t: T_rows().map((x) => x[1].map((y) => y[2])).flat(), why: SPK.P.by['大主力・千張大戶1週三群齊發'].no }; document.querySelector('[data-spk-clrall]').click(); [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => /持股增5%以上$/.test(x.dataset.spkC)).click(); await T_nap(60); o.l = document.getElementById('spkList').textContent.slice(0, 200); return o; });
    check('分點主力整份讀不到：大戶那幾排跟上面幾排一樣寫「—」和原因，名單也說原因，不會一直停在「讀取中」', r.t.length > 40 && r.t.every((x) => x === '—') && /分點主力讀不到/.test(r.why) && /分點主力讀不到/.test(r.l), r); await T.ctx.close(); }

  // ===== E. 手機「我的條件」 =====
  { const s3 = { errs: st.errs }, cd = [{ n: '集中', side: 'b', c: ['大主力・小蝌蚪'], at: 1 }, { n: '大戶', side: 'b', c: ['大主力・千張大戶1週持股增幅前20'], at: 2 }], T = await open(browser, s3, { phone: 'iPhone 13', conds: cd });
    const r = await T.page.evaluate(async (cd) => { await T_wait(() => typeof mShell !== 'undefined' && mShell && mShell.on); mShell.tab = 'intel'; mShell.view = null; mRender(); document.querySelector('[data-mstk="tab:cond"]').click(); const out = [];
      for (const x of cd){ mCndPick(condList().find((y) => y.n === x.n)); mCnd.dirty = true; mCnd.at = 0; mCnd.all = true; for (let i = 0; i < 60; i++){ mCndKick(); mCnd.dirty = true; mRender(); await T_nap(100); const l = [...document.querySelectorAll('#mBody .m-st[data-mcode]')]; if (l.length && i > 5) break; } out.push([...document.querySelectorAll('#mBody .m-st[data-mcode]')].map((y) => y.dataset.mcode).sort()); }
      return out; }, cd).catch((e) => String(e).slice(0, 300));
    check('手機的「我的條件」：小蝌蚪、千張大戶都列得出跟電腦一樣的名單', Array.isArray(r) && eq(r[0], want(W0, CONC.rows, 1).o['大主力・小蝌蚪']) && eq(r[1], srt(wantH(1000, 1, 1, volOf(500))['大主力・千張大戶1週持股增幅前20'])), r); await T.ctx.close(); }
  { const s5 = { errs: st.errs }, T = await open(browser, s5, { phone: 'iPhone 13', conds: [{ n: '均線', side: 'b', c: ['均線・站上月線'], at: 1 }] }), r = await T.page.evaluate(async () => { await T_wait(() => typeof mShell !== 'undefined' && mShell && mShell.on); mShell.tab = 'intel'; mShell.view = null; mRender(); document.querySelector('[data-mstk="tab:cond"]').click(); await T_wait(() => STK.a.models && BMF.data && PCF.d.now && BCF.data);
      const ask0 = CCF.at; document.querySelector('[data-mstk="cndn"]').click(); mCnd.open = { 籌碼: true, 大主力: true, 海撈: true }; const get = () => [...document.querySelectorAll('#mBody .m-stst > button[data-mstk^="cndc:"]')].map((x) => [x.dataset.mstk.slice(5), x.querySelector('b').textContent]).filter((x) => /^(籌碼|大主力|海撈)・/.test(x[0]));
      for (let i = 0; i < 40; i++){ mCnd.dirty = true; mCnd.at = 0; mRender(); await T_nap(100); const g = get(); if (i > 5 && g.length && g.every((x) => x[1] !== '…')) break; } return { ask0, g: get() }; }).catch((e) => String(e).slice(0, 300)), w = want(W0, CONC.rows, 1).o, g = Object.fromEntries(r.g || []);
    check('手機按「＋ 新增」挑條件：籌碼、大主力、海撈每一條後面都有檔數（還沒點任何一條也要去讀集中度），沒有停在「…」；沒在挑、也沒用到的時候不多讀', !r.ask0 && (r.g || []).length > 40 && r.g.every((x) => /^\d+$/.test(x[1])) && ['大主力・小蝌蚪', '大主力・集中三增', '籌碼・主力集中4取2以上', '海撈・身份4取3'].every((n) => g[n] === String(w[n].length)), r); await T.ctx.close(); }
  check('沒有網頁錯誤', !st.errs.length, st.errs);
  await browser.close();
  const bad = results.filter((x) => !x).length; console.log('\n' + (bad ? bad + ' 項沒過' : '全部通過') + '（' + results.length + ' 項，' + Math.round((Date.now() - t0) / 1000) + ' 秒）'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
