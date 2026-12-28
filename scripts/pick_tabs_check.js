// 選股頁（/pick）「條件分頁」本機檢查（2026-12-27 使用者給的參考版面：條件改成一頁一頁＋一排一排的小顆按鈕）。約一分鐘。
// 做法跟 pick_page_check.js 一樣：載入 src/index.js 產生的網頁，用 Playwright 當成正式站打開；資料全部是這支自己編的（代號 91xx、92xx、95xx；重算時間那一段用 5 碼的假代號 2000 檔）。
// 檢查：每個舊條件都找得到、後端 key 對得上、分頁切換與記住、技術篩選的數字＝交集、且／或／排除、可調天數、日週月、量門檻、自選股分組、
//   存成我的條件再叫回來、舊格式照樣能用、手機「我的條件」同一份名單、空方對稱、前一天、後端沒有這份（404、off、還在準備）、三種寬度不破版、
//   大主力／內部主力的交叉（另外寫一份算法核對）、K線分頁（假 K 棒自己算平均K線，核對每一顆、每一個下拉選項）、重算時間（資料沒變不重算新的那些）、「萬紫千紅」改名。
// 跑法：node build/assemble.js && node scripts/pick_tabs_check.js      要留截圖：SHOTS=/某個資料夾
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', PREV = '2026-12-16', SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){
  results.push(!!ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}
// ---- 假資料：同一個種子，每次都一樣 ----
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = (a) => a[ri(0, a.length - 1)];
const BM_COLS = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'];
const LAMP_F = ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], BAND_F = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'];
// 後端 /api/pick-conds 說好的 key（後面 _u 多方、_d 空方）：網頁用到的都要在這裡面，這裡的網頁也都要用到
const KEYS = ('ma_order ma_order_new ma_order3 ma_order6 ma_on5 ma_on10 ma_on20 ma_on60 ma_on120 ma_on240 ma_onall ma_up5 ma_up10 ma_up20 ma_up60 ma_up120 ma_up240 ma_slope20 ma_slope60 ma_turn20 ma_turn60 ma_x5_10 ma_x5_20 ma_x10_20 ma_x20_60 ma_tight ma_tight_go ma_back20 bias20_10 bias20_5 bias60_20 ' +
  'k_long k_engulf k_gap k_gap_hold k_shadow k_doji k_three k_star k_pierce k_inside k_rev k_big5 k_top k_eat k_eat2 k_run3 k_ha_on k_ha_turn k_ha_eat2 k_ha_pivot k_ha_run3 k_gap3 k_trap k_spring k_wrap2 k_tail20 k_doji_dry k_big5_hold k_big5_hi20 k_ha_ma20 k_ha_stair tw_on tw_turn tw_high tw_eat2 tw_run3 tw_low tw_top k3_on k3_run k3_lean k3_against hi20 hi60 hi120 hi240 near240 up3 up5 limit kd_x kd_lowx kd_hot rsi_x rsi_50 rsi_hot macd_x macd_bar macd_zero dmi_x dmi_trend bb_out bb_squeeze bb_go bl_open bl3_open bl3_new bl3_new3 fox fox_new fox_bl fox_or_bl ' +
  'pw_on pw_turn pw_run3 pw_burst pw_hi40 pw_rsi24 lamp_first lamp4 lamp4_run lamp4_dense lamp_stair ' +
  'gate_on gate_new gate_new3 gate_gone gate_gone3 gate_lamp gate_lamp3 yb_on yb_new yy_on fish_on cloud2_on cloud2_new cloud2_touch conv_on conv_new stair4_new purple quad2 quad3 quad4').split(' '), KEYS_D = ('v_boom v_boom2 v_flip v_flip2 v_ma5 v_ma10 v_ma20 v_ma60 sup_turn fi_3 fi_5 fi_s1 fi_s5 fi_a1 fi_a5 ti_3 ti_5 ti_s1 ti_s5 ti_a1 ti_a5 de_a1 de_a5 in_a1 in_a5 in_all in_ft ' +
  'wr_3 wr_5 wr_s1 wr_s5 wr_a1 wr_a5 mg_3 mg_5 mg_s1 mg_s5 mg_a1 mg_a5 mg_u1 mg_du5 ml_lock1 ml_lock2 sb_dn1 sb_dn3 bh_w1 bh_w2').split(' ');
// K線分頁：每檔 40 根假 K 棒 → 平均K線的顏色、連續幾根、連漲連跌幾根。照公式一根一根推（後端就是這樣算的），送給網頁；核對時另外用 kWant（不同寫法）算一次
const KBAR = new Map();
function kWorld(codes, key, salt){
  let q = salt * 131 + key.charCodeAt(key.length - 1); const rn = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, bars = codes.map(() => { let c = 50 + rn() * 100, w = rn() * 0.03 - 0.015; return Array.from({ length: 40 }, () => { if (rn() < 0.12) w = rn() * 0.03 - 0.015; const o = c * (1 + rn() * 0.02 - 0.01); c = o * (1 + w + rn() * 0.03 - 0.015); return [o, Math.max(o, c) * (1 + rn() * 0.01), Math.min(o, c) * (1 - rn() * 0.01), c]; }); });
  const R = { ha: [], hb: [], up: [] };
  bars.forEach((b) => { let ao = 0, ac = 0, run = 0, before = 0, up = 0; b.forEach((k, i) => { const nc = (k[0] + k[1] + k[2] + k[3]) / 4, no = i ? (ao + ac) / 2 : (k[0] + k[3]) / 2, t = nc > no ? 1 : -1; before = run && Math.sign(run) !== t ? Math.abs(run) : 0; run = Math.sign(run) === t ? run + t : t; ao = no; ac = nc; if (i){ const d = Math.sign(k[3] - b[i - 1][3]); up = d && Math.sign(up) === d ? up + d : d; } }); R.ha.push(run); R.hb.push(before); R.up.push(up); });
  KBAR.set(key, bars); const at = (f) => codes.map((c, i) => i).filter(f);
  return { runs: R, conds: { k_ha_on_u: at((i) => R.ha[i] > 0), k_ha_on_d: at((i) => R.ha[i] < 0), k_ha_turn_u: at((i) => R.ha[i] === 1 && R.hb[i]), k_ha_turn_d: at((i) => R.ha[i] === -1 && R.hb[i]), up3_u: at((i) => R.up[i] >= 3), up3_d: at((i) => R.up[i] <= -3), up5_u: at((i) => R.up[i] >= 5), up5_d: at((i) => R.up[i] <= -5) } };
}
function kWant(codes, key){   // 另一種寫法：平均開盤展開成以前每一根的加權（1/2、1/4、1/8…），每一根獨立算顏色，再從最後面往回看 → 函式 (哪一種, 哪一邊, 幾根) → [代號]
  const X = KBAR.get(key).map((b) => { const A = b.map((k) => k.reduce((p, v) => p + v, 0) / 4), n = b.length, col = b.map((k, i) => { let o = (b[0][0] + b[0][3]) / 2 / Math.pow(2, i); for (let j = 0; j < i; j++) o += A[j] / Math.pow(2, i - j); return A[i] > o; }), last = col[n - 1], pre = col.slice(0, -1).reverse(), k = pre.indexOf(last), C = b.map((y) => y[3]); return { last, wait: pre[0] === last ? 0 : k < 0 ? n - 1 : k, rise: (m) => C.slice(-m).every((v, i) => v > C[n - m - 1 + i]), fall: (m) => C.slice(-m).every((v, i) => v < C[n - m - 1 + i]) }; });
  return (f, s, m) => codes.filter((c, i) => { const x = X[i], mine = x.last === (s === 'b'); return f === 'on' ? mine : f === 'up' ? (s === 'b' ? x.rise(m) : x.fall(m)) : mine && x.wait > 0 && (f === 'turn' || (f === 'in' ? x.wait <= m : x.wait >= m)); }).sort();
}
function world(codes, date, salt){   // 一整天的假資料
  seed = salt; const nm = (c) => '測試' + c, bm = {}, lamp = [], band = [], cs = {}, bc = {}, half = () => rnd() < 0.5;
  codes.forEach((c, i) => {
    const s = half() ? 1 : -1, d1 = s * ri(0, 900), d5 = d1 * 3 + ri(-600, 600), d10 = d5 * 2 + ri(-900, 900), d20 = d10 * 2 + ri(-1500, 1500), px = ri(20, 400), v = ri(300, 9000), st = d1 === 0 ? 0 : s * (rnd() < 0.4 ? 1 : ri(2, 22));
    bm[c] = [nm(c), st, d1, d5, d10, d20, d1 * px / 10, d5 * px / 10, d10 * px / 10, v, v * 5, v * 10, v * 20, v, ri(3e4, 9e5), px, ri(-90, 90) / 10];
    const L = [0, 1, 2, 3].map(() => (half() ? 1 : -1) * (rnd() < 0.3 ? 1 : ri(2, 30))), full = i % 3 === 0 ? L.map((x) => Math.abs(x)) : i % 3 === 1 ? L.map((x) => -Math.abs(x)) : L, side = full.every((x) => x > 0) ? 1 : full.every((x) => x < 0) ? -1 : 0, n = side * ri(0, 4), c5 = [0, 0, 0, 0].map(() => side * pick([0, 0, 1, 4])).concat([n]);
    lamp.push([c, nm(c), px, 1, v, n, side * ri(0, 4), n === 4 * side && n ? ri(1, 6) : 0, c5, full, i % 11 === 5 ? 200 : v]);
    const pos = ri(-130, 130) / 10; band.push([c, nm(c), px, ri(-90, 90) / 10, v, Math.round(v * (0.5 + rnd())), ri(3, 60) / 10, pos, ri(-100, 100) / 10, ri(-20, 20) / 10, ri(5, 60), 1 + ri(-3, 3) / 10, ri(0, 1), ri(0, 40), ri(-50, 50) / 10, v, 1]);
    const f = ri(-2000, 2000), t = rnd() < 0.5 ? 0 : ri(-500, 500); cs[c] = { name: nm(c), group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: Math.sign(f) * ri(1, 6), trust: Math.sign(t) * ri(1, 6), dealer: 0, total: 0, retail: 0 }, close: px, prevClose: px - 1, changePct: 1, volume: v, foreign: f, trust: t, dealer: 0, total: f + t, retail: -(f + t), mf: { net: 1, pct: 1 } };
    bc[c] = [ri(-6, 6), ri(-300, 300), 1, 1, 1];
  });
  const pc = (tf) => { seed = salt * 7 + tf.charCodeAt(0); const conds = {}, none = {}; (tf === 'd' ? KEYS.concat(KEYS_D) : KEYS).forEach((k) => ['_u', '_d'].forEach((e) => { if (k + e === 'mg_u1_d'){ none[k + e] = '使用率低的沒有意義，空方不算'; return; } const p = 0.05 + rnd() * 0.3, a = []; codes.forEach((c, i) => { if (rnd() < p) a.push(i); }); conds[k + e] = a; }));
    none.bh_w2_u = '千張大戶要兩週才算得出來'; delete conds.bh_w2_u;
    const kw = kWorld(codes, codes.length + date + tf, salt); Object.assign(conds, kw.conds);
    return { status: 'ok', v: 1, date, tf, complete: true, asOf: { price: date, inst: date, margin: PREV, lend: PREV, holder: '2026-12-11', hedge: PREV }, codes, conds, none, runs: kw.runs }; };
  return { codes, date, bm: { status: 'ok', date, updated: date + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: BM_COLS, rows: bm }, lamp: { status: 'ok', date, complete: true, windows: [13, 21, 34, 55], fields: LAMP_F, rows: lamp }, band: { status: 'ok', date, live: false, session: false, asOf: null, fields: BAND_F, rows: band },
    chips: { status: 'ok', date, dates: [DATE, PREV], institutionalDates: [DATE, PREV], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: cs }, bc: { status: 'ok', date, late: 0, cols: ['streak', 'c1', 'c5', 'c10', 'c20'], rows: bc }, pc: { d: pc('d'), w: pc('w'), m: pc('m') } };
}
const CODES = Array.from({ length: 70 }, (_, i) => String(9101 + i)).concat(Array.from({ length: 60 }, (_, i) => String(9201 + i)), Array.from({ length: 30 }, (_, i) => String(9501 + i)));
const W0 = world(CODES, DATE, 77), W1 = world(CODES, PREV, 78);
const GROUPS = [{ id: 'g1', name: '甲組', items: CODES.slice(0, 20).map((c) => ({ code: c, addedAt: '2026-12-01' })) }, { id: 'g2', name: '乙組', items: CODES.slice(90, 100).map((c) => ({ code: c, addedAt: '2026-12-01' })) }];
let html = '';
async function open(browser, st, o){
  o = o || {}; const A = o.w0 || W0, B = o.w1 || W1;
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1536, height: 900 }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.phone ? devices[o.phone] : {}, o.vp ? { viewport: o.vp } : {}));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('seed')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('seed', '1'); } catch (_){} }, Object.assign({ chipAsof: 'day', watchData: JSON.stringify({ data: { groups: GROUPS, settings: {}, conds: o.conds || [] }, version: 0 }), condsIn: '1' }, o.ls || {}));
  await ctx.clock.install({ time: new Date('2026-12-17T14:30:00Z') });
  const J = (r, j, s) => r.fulfill({ status: s || 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(j) }), q = (r) => new URL(r.request().url()).searchParams;
  await ctx.route('**/*', (r) => (r.request().url().startsWith(O) ? r.fallback() : r.fulfill({ status: 204, body: '' })));
  await ctx.route((u) => u.origin === O && !u.pathname.startsWith('/api/'), (r) => { const u = new URL(r.request().url()); return u.pathname === '/' || u.pathname === '/pick' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: /embed=chart/.test(u.search) ? '<!doctype html><title>圖</title>' : html }) : r.fulfill({ status: 404, body: '' }); });   // 左邊的圖這支不檢查：給一頁空的，省時間
  await ctx.route((u) => u.origin === O && u.pathname.startsWith('/api/'), (r) => J(r, {}));
  const day = (r) => { const p = q(r); return p.get('date') === PREV || p.get('day') === 'prev' ? B : A; };
  for (const [u, k] of [['chips-daily', 'chips'], ['broker-main', 'bm'], ['broker-count', 'bc'], ['lamp4', 'lamp'], ['band-board', 'band']]) await ctx.route('**/api/' + u + '**', (r) => J(r, day(r)[k]));
  await ctx.route('**/api/stock-models**', (r) => J(r, { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [{ key: 't1', name: '測試模型', cat: 'chip', side: 'long', recent: [], picks: [{ code: CODES[2], name: '測試', close: 30, pct: 1 }] }] }));
  await ctx.route('**/api/inst-rank**', (r) => J(r, { status: 'ok', date: day(r).date, markets: ['OTC', 'TSE'], rows: [] }));
  await ctx.route('**/api/pick-conds**', (r) => { const p = q(r), tf = p.get('tf') || 'd'; (st.pc = st.pc || []).push((p.get('date') || '') + ':' + tf); if (st.mode === '404') return J(r, { detail: 'Not Found' }, 404); if (st.mode === 'off' || st.mode === 'warming') return J(r, { status: st.mode, date: null }); return J(r, day(r).pc[tf]); });
  await ctx.route('**/api/pick-ma**', (r) => (st.mode === 'off' || st.mode === 'warming' ? J(r, { status: st.mode, date: null }) : J(r, { detail: 'Not Found' }, 404)));   // 換參數的原料：pick_ma_check.js 在查，這裡當成後端還沒有
  const page = await ctx.newPage(); st.errs = st.errs || []; page.on('pageerror', (e) => st.errs.push(String(e).slice(0, 300)));
  await page.goto(O + (o.phone ? '/' : '/pick'), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  await page.evaluate(() => {
    window.T_nap = (n) => new Promise((r) => setTimeout(r, n));
    window.T_ready = async () => { for (let i = 0; i < 150; i++){ if (SPK.P && STK.a.chips && BMF.data && LMP.data && BND.now && BCF.data && (PCF.d.now || PCF.d.off || PCF.d.nil)) return true; await T_nap(100); } return false; };
    window.T_tab = (k) => document.querySelector('#sptTabs [data-spk-tab="' + k + '"]').click();
    window.T_go = (n) => { const t = SPK.tabs.find((x) => x.rows.some((r) => r[1].some((y) => y.n === n))); if (t && SPK.tab !== t.k) T_tab(t.k); return t ? t.k : ''; };
    window.T_el = (n) => { T_go(n); return [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === n) || null; };
    window.T_n = (n) => { const e = T_el(n); return e ? e.querySelector('b').textContent : 'x'; };
    window.T_set = (n) => { const o = SPK.P.by[n]; return o && o.m ? [...o.m.keys()].map(String).sort() : null; };
    window.T_list = () => spkIn(() => { const R = spkRows(SPK.side, SPK.P); return R.codes ? R.codes.slice().sort() : null; });
    window.T_dom = () => [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => x.dataset.spkCode).sort();
    window.T_pick = (a, side) => { document.querySelector('[data-spk-clrall]').click(); a.forEach((n) => T_el(n).click()); };
    window.T_chg = (el, v) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
    window.T_sel = (q, v) => T_chg(document.querySelector(q), v);
    window.T_tech = (v) => { if (!document.querySelector('#sptTech [data-spk-tech]')) T_tab('main'); T_sel('#sptTech [data-spk-tech]', v); };   // 技術篩選：量價～萬紫千紅那五頁換成籌碼篩選（見 pick_ma_check.js），要先切到籌碼那幾頁
    window.T_cnt = () => (document.querySelector('#spkSel .spk-cnt') || {}).textContent;
  });
  return { ctx, page };
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), srt = (a) => a.slice().sort();
// ---- 另外寫一份算法（跟網頁的不同寫法），核對大主力、內部主力 ----
function topN(list, n){ const a = list.filter((x) => x[1] > 0).sort((p, q) => q[1] - p[1]); if (a.length <= n) return a.map((x) => x[0]); const cut = a[n - 1][1]; return a.filter((x) => x[1] >= cut).map((x) => x[0]); }
function bigOf(W, sg){   // → { 名稱: [代號] }、每檔 25 項中幾項
  const ix = (k) => BM_COLS.indexOf(k), R = W.bm.rows, cs = Object.keys(R), g = (c, k) => R[c][ix(k)], pc = (c, n) => sg * g(c, 'd' + n) / g(c, 'v' + n) * 100, w = sg > 0 ? '買' : '賣', S = {}, add = (n, f) => { S[n] = cs.filter(f); };
  add('小蝌蚪', (c) => pc(c, 20) > 0 && pc(c, 10) > pc(c, 20) && pc(c, 5) > pc(c, 10)); add('集中三增', (c) => pc(c, 5) > pc(c, 10) && pc(c, 10) > pc(c, 20));
  add('集中任一10%以上', (c) => [5, 10, 20].some((n) => pc(c, n) > 10)); add('集中全部10%以上', (c) => [5, 10, 20].every((n) => pc(c, n) > 10)); add('集中短期10%以上', (c) => pc(c, 5) > 10);
  const five = Object.keys(S), cnt = (ks, c) => ks.filter((k) => S[k].includes(c)).length; add('集中5取3', (c) => cnt(five, c) >= 3); add('集中5取5', (c) => cnt(five, c) === 5);
  [3, 5, 10].forEach((n) => add('主連' + n, (c) => sg * g(c, 'streak') >= n)); [10, 15, 20].forEach((n) => { S['主連天數前' + n] = topN(cs.map((c) => [c, sg * g(c, 'streak')]), n); });
  [['主本比', (c, n) => sg * g(c, 'd' + n) / g(c, 'shares')], ['主額', (c, n) => sg * g(c, 'a' + n)]].forEach(([k, f]) => { const t = [1, 5, 10].map((n) => { S[k + n + '日'] = topN(cs.map((c) => [c, f(c, n)]), 100); return k + n + '日'; }); [1, 2, 3].forEach((q) => add(k + '3取' + q, (c) => cnt(t, c) >= q)); });
  const all = Object.keys(S), sc = {}; cs.forEach((c) => { sc[c] = cnt(all, c); }); const G = [all.slice(0, 7), all.slice(7, 13), all.slice(13, 19), all.slice(19, 25)];
  const X = { '四群齊發': cs.filter((c) => G.every((k) => cnt(k, c) > 0)), '25取13': cs.filter((c) => sc[c] >= 13), '25取17': cs.filter((c) => sc[c] >= 17) }; [10, 15, 20].forEach((n) => { X['前' + n] = topN(cs.map((c) => [c, sc[c]]), n); });
  return { n: all.length, S: Object.assign({}, S, X), w };
}
function inOf(W, sg){   // 內部主力 20 項
  const D = W.pc.d, e = sg > 0 ? '_u' : '_d', six = (k) => ['_3', '_5', '_s1', '_s5', '_a1', '_a5'].map((x) => k + x), F = six('fi'), M = six('mg').concat(['mg_u1', 'mg_du5']), R = six('wr'), has = (k, c) => (D.conds[k + e] || []).includes(W.codes.indexOf(c)), n = (a, c) => a.filter((k) => has(k, c)).length, f = (g) => W.codes.filter(g);
  const all = F.concat(M, R), groups = (a) => [a.slice(0, 2), a.slice(2, 4), a.slice(4, 6)].concat(a.length > 6 ? [a.slice(6)] : []);
  return { '外資6取3': f((c) => n(F, c) >= 3), '融資8取4': f((c) => n(M, c) >= 4), '外資三群齊發': f((c) => groups(F).every((g) => n(g, c))), '融資四群齊發': f((c) => groups(M).every((g) => n(g, c))), '3取2': f((c) => [F, M, R].filter((g) => n(g, c)).length >= 2), '3取3': f((c) => [F, M, R].every((g) => n(g, c))), '20取10': f((c) => n(all, c) >= 10), '前20': topN(W.codes.map((c) => [c, n(all, c)]), 20) };
}

(async () => {
  html = await renderHome(); const browser = await chromium.launch(), st = {}, t00 = Date.now();
  const { ctx, page } = await open(browser, st), ev = (f, a) => page.evaluate(f, a);
  const r0 = await ev(() => T_ready()); check('頁面開得起來、資料讀得到', r0, r0 ? 0 : { e: st.errs, has: await ev(() => ({ P: !!SPK.P, chips: !!STK.a.chips, bm: !!BMF.data, lamp: !!LMP.data, band: !!BND.now, bc: !!BCF.data, pc: !!PCF.d.now, pcOff: PCF.d.off, tabs: !!SPK.tabs, on: SPK.on })) });

  // ===== A. 每個條件都找得到 =====
  const a1 = await ev(async () => { const o = {}; for (const s of ['b', 's']){ document.querySelector('[data-spk-side="' + s + '"]').click(); await T_nap(30); const all = new Set(), pages = {}; SPK.tabs.forEach((t) => { T_tab(t.k); const p = [...document.querySelectorAll('#sptBody [data-spk-c]')]; pages[t.n] = p.length; p.forEach((x) => { all.add(x.dataset.spkC); const q = x.querySelector('select[data-spk-adj]'); if (q) sptAdjOf(SPK.P, q.dataset.spkAdj).forEach((c) => all.add(c.n)); }); });   // 下拉裡的選項也算找得到（連漲 5 天）
    const nw = new Set(SPK.P.N.list.map((c) => c.n)); o[s] = { miss: SPK.P.conds.filter((c) => !all.has(c.n)).map((c) => c.n), missN: SPK.P.N.list.filter((c) => !all.has(c.n)).map((c) => c.n), dup: SPK.P.conds.filter((c) => nw.has(c.n)).map((c) => c.n), pages, old: SPK.P.conds.length, tip: [...all].filter((n) => !SPK.P.by[n].tip && SPK.P.by[n].nw), lt: [...all].filter((n) => /[<>|]/.test(n)), last: [...document.querySelectorAll('#sptTabs button')].map((b) => b.firstChild.textContent) }; }
    document.querySelector('[data-spk-side="b"]').click(); return o; });
  check('舊的條件一個都沒少：多方、空方每一條都在某一頁找得到（新的也是），名稱沒有撞、沒有 < > |', ['b', 's'].every((s) => !a1[s].miss.length && !a1[s].missN.length && !a1[s].dup.length && !a1[s].lt.length && a1[s].old > 60), a1);
  check('13 個分頁照順序（主力籌碼右邊是「強勢股」），空方那一邊的「空方訊號」換成「多方訊號」、「強勢股」換成「弱勢股」；反方向那一頁 25～35 顆；每一頁都有東西', eq(a1.b.last, ['主力籌碼', '強勢股', '大主力', '內部主力', '外部主力＋散戶', '量價', '指標', '均線', 'K線', '萬紫千紅', '空方訊號', '營收・EPS', '模型・機器人']) && a1.s.last[10] === '多方訊號' && a1.s.last[1] === '弱勢股' && a1.b.pages['強勢股'] >= 8 && a1.s.pages['弱勢股'] >= 8 && ['b', 's'].every((s) => { const n = a1[s].pages[s === 'b' ? '空方訊號' : '多方訊號']; return n >= 25 && n <= 35; }) && Object.entries(a1.b.pages).concat(Object.entries(a1.s.pages)).every(([k, v]) => v > 0 || /營收|模型/.test(k)), a1);
  const a2 = await ev(([K, KD]) => { const use = new Set(), add = (x) => use.add(x[0]); [SPT_MA, SPT_K, SPT_IND, SPT_PW].forEach((t) => t.forEach((r) => r[1].forEach(add))); [SPT_V, [SPT_SUP], SPT_IN3, SPT_OTH, SPT_MG2, sptSix('fi'), sptSix('ti'), sptSix('wr'), sptSix('mg')].forEach((t) => t.forEach(add)); Object.keys(SPT_LAMPK).forEach((k) => use.add(k)); SPT_VMS.forEach((n) => use.add('v_ma' + n)); Object.keys(SPT_FM).forEach((k) => { const F = SPT_FM[k]; if (F.pc) F.p[0][2].forEach((v) => use.add(F.pc([v]))); }); const all = K.concat(KD); return { no: [...use].filter((k) => !all.includes(k)), un: all.filter((k) => !use.has(k)) }; }, [KEYS, KEYS_D]);
  check('網頁用的 key 跟後端 /api/pick-conds 說好的一樣（沒有打錯、沒有漏用）', !a2.no.length && !a2.un.length, a2);
  const a3 = await ev(() => { T_tab('main'); const o = [...document.querySelectorAll('#sptBody .spk-grp')].find((x) => x.querySelector('.spk-gl').textContent.indexOf('籌碼連買') === 0), c = [...o.querySelectorAll('.spk-chips > *')]; return c.slice(-3).map((x) => x.dataset.spkC || (x.dataset.twkOpen ? '上榜次數' : x.dataset.slvOpen ? '預估名單' : '?')); });
  check('老師連三買排在「籌碼連買」最後面，旁邊是「上榜次數」「預估名單」', eq(a3, ['老師連三買', '上榜次數', '預估名單']), a3);

  // ===== B. 大主力、內部主力（另一份算法核對）＋空方對稱 =====
  for (const [s, sg] of [['b', 1], ['s', -1]]){
    const w1 = bigOf(W0, sg), i1 = inOf(W0, sg), g = await ev(async (s) => { document.querySelector('[data-spk-side="' + s + '"]').click(); await T_nap(30); const o = {}; SPK.P.N.list.filter((c) => /^(大主力|內部)・/.test(c.n)).forEach((c) => { o[c.n] = c.m ? [...c.m.keys()].sort() : null; }); return o; }, s);
    const bad = Object.keys(w1.S).filter((k) => !eq(g['大主力・' + k], srt(w1.S[k]))).concat(Object.keys(i1).filter((k) => !eq(g['內部・' + k], srt(i1[k]))));
    check((s === 'b' ? '多方' : '空方') + '：大主力 25 項＋6 個交叉、內部主力的交叉，跟另外寫的一份算法一檔不差', w1.n === 25 && !bad.length, bad.slice(0, 8).map((k) => [k, (g['大主力・' + k] || g['內部・' + k] || []).length, (w1.S[k] || i1[k]).length]));
  }
  const b2 = await ev(() => { document.querySelector('[data-spk-side="s"]').click(); const t = (n) => (SPK.P.by[n] || {}).m, ix = (n) => T_set(n), o = { long: ix('均線・空頭排列'), stair: ix('四樓梯空方'), q: [...document.querySelectorAll('#spkQr [data-spk-c]')].map((x) => x.childNodes[0].textContent), flip: !!t('大主力・連買5日後轉賣'), adj: [...document.querySelectorAll('#spkQr b')].map((x) => x.textContent) }; T_tab('big'); o.row = [...document.querySelectorAll('#sptBody .spk-gl')].map((x) => x.textContent); document.querySelector('[data-spk-side="b"]').click(); o.qb = [...document.querySelectorAll('#spkQr [data-spk-c]')].map((x) => x.childNodes[0].textContent); return o; });
  const pcOf = (W, tf, k) => W.pc[tf].conds[k].map((i) => W.codes[i]).sort();
  check('空方對稱：均線那些用空方的 key，最上面快選七顆、分類名稱都反過來', eq(b2.long, pcOf(W0, 'd', 'ma_order_d')) && eq(b2.q, ['首次4地燈', '支撐轉壓力', '地燈（寬鬆）', '空方爆量＋樓梯空方', '空方乖離均線 4取4', '空方乖離均線 4取3', '空方乖離均線 4取2']) && eq(b2.qb, ['首次4天燈', '壓力轉支撐', '天燈（寬鬆）', '多方爆量＋樓梯多方', '乖離均線 4取4', '乖離均線 4取3', '乖離均線 4取2']) && b2.row.includes('連賣') && b2.flip, b2);
  const boom = pcOf(W0, 'd', 'v_boom_u'), st4 = W0.lamp.rows.filter((r) => r[9].every((x) => x > 0) && r[10] >= 500).map((r) => r[0]);
  const b3 = await ev(() => [T_set('量價・多方爆量＋樓梯多方'), T_set('四樓梯多方'), T_set('量價・剛上樓梯2組以上'), T_set('量價・四樓梯混合偏多'), T_set('量價・前4天燈再起')]);
  const L = (f) => W0.lamp.rows.filter((r) => r[10] >= 500 && f(r[9], r[5], r[8])).map((r) => r[0]).sort();
  check('快選「多方爆量＋樓梯多方」＝兩個的交集；剛上樓梯 2 組、多空混合、前4天燈再起照規則', eq(b3[0], boom.filter((c) => st4.includes(c))) && eq(b3[2], L((s) => s.filter((x) => x === 1).length >= 2)) && eq(b3[3], L((s, n) => s[0] > 0 && s.slice(1).some((x) => x > 0) && s.some((x) => x < 0) && n >= 0 && !s.includes(-1))) && eq(b3[4], L((s, n, c) => c.slice(0, 4).includes(4) && c[3] === 0 && n > 0 && s.every((x) => x > 0))), b3.map((x) => (x || []).length));

  // ===== C. 分頁切換、記住 =====
  const c1 = await ev(async () => { T_pick(['均線・多頭排列', 'K線・長紅K', '外資買超']); T_tab('ind'); const o = { on: document.querySelector('#sptTabs .on').firstChild.textContent, bar: getComputedStyle(document.querySelector('#sptTabs .on')).borderBottomColor, n: Object.fromEntries([...document.querySelectorAll('#sptTabs button')].map((b) => [b.dataset.spkTab, (b.querySelector('i') || {}).textContent || ''])), rows: [...document.querySelectorAll('#sptBody .spk-gl')].map((x) => x.textContent) }; T_tab('k'); o.k = [...document.querySelectorAll('#sptBody .spk-gl')].map((x) => x.textContent); o.has = !!document.querySelector('#sptBody .spk-c.on[data-spk-c="K線・長紅K"]'); return o; });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const c2 = await ev(async () => { for (let i = 0; i < 150 && !(SPK.P && SPK.tabs && PCF.d.now); i++) await new Promise((r) => setTimeout(r, 100)); return { tab: SPK.tab, on: (document.querySelector('#sptTabs .on') || { firstChild: {} }).firstChild.textContent, sel: SPK.sel.b }; });
  check('按分頁就換那一頁的條件；頁名旁邊寫那一頁點了幾個；重新整理還在同一頁、同一組條件', c1.on === '指標' && c1.bar === 'rgb(29, 78, 216)' && c1.n.ma === '1' && c1.n.k === '1' && c1.n.main === '1' && c1.n.big === '' && c1.rows.includes('九尾狐') && c1.k[0] === '傳統K線' && c1.has && c2.tab === 'k' && c2.on === 'K線' && eq(c2.sel, ['均線・多頭排列', 'K線・長紅K', '外資買超']), { c1, c2 });
  await ctx.close();
  const P = await open(browser, st), pg = P.page, E = (f, a) => pg.evaluate(f, a); await E(() => T_ready());

  // ===== C2. K線分頁 =====
  {
    const Kk = await open(browser, st), k = Kk.page, KE = (f, a) => k.evaluate(f, a), want = {}, TFN = { d: '', w: '週・', m: '月・' }, pcs = (tf, key) => pcOf(W0, tf, key); ['d', 'w', 'm'].forEach((tf) => { want[tf] = kWant(CODES, CODES.length + DATE + tf); });
    const g = await KE(async () => { await T_ready(); const o = {}; for (const s of ['b', 's']){ document.querySelector('[data-spk-side="' + s + '"]').click(); T_tab('k'); for (const tf of ['d', 'w', 'm']){ document.querySelector('#sptTech [data-spk-tfall="' + tf + '"]').click(); for (let i = 0; i < 60 && !PCF[tf].now; i++) await T_nap(100); await T_nap(30); spkRender();
      o[s + tf] = [...document.querySelectorAll('#sptBody .spk-grp')].map((r) => [r.querySelector('.spk-gl').textContent, [...r.querySelectorAll('[data-spk-c]')].map((x) => { const q = x.querySelector('select'), t = x.cloneNode(true); t.querySelectorAll('b').forEach((y) => y.remove()); if (q) t.querySelector('select').replaceWith('#'); return { n: x.dataset.spkC, t: t.textContent, c: x.querySelector('b').textContent, tip: x.title, gn: x.classList.contains('gn'), col: getComputedStyle(x).color, set: T_set(x.dataset.spkC), adj: q ? q.dataset.spkAdj : '', w: q ? Math.round(q.getBoundingClientRect().width) : 0, ops: q ? [...q.options].map((y) => [+y.value, y.textContent, T_set(SPK.P.N.adj[q.dataset.spkAdj].find((z) => z.v === +y.value && sptTfOf(z.n) === SPK.tf).n)]) : null }; })]); }
      document.querySelector('#sptTech [data-spk-tfall="d"]').click(); } document.querySelector('[data-spk-side="b"]').click(); return o; });
    const row = (key, i) => g[key][i][1].map((x) => x.t), R = (key) => [].concat(...g[key].map((x) => x[1]));
    const B1 = ['向上跳空', '長紅（漲幅5%以上）', '漲停板', '紅K收最高', '紅吃黑K', '首連續紅吃紅', 'K線連3紅', 'K線連3黑'], B2 = ['平均K線呈紅K', '平均K線翻紅K', '平均K線呈綠K', '平均K線翻綠K', '平均K翻紅（#根綠K以內）', '平均K翻紅（#根綠K以上）', '平均K翻綠（#根紅K以內）', '平均K翻綠（#根紅K以上）', '平均K連首紅吃紅', '變盤紅K', '變盤綠K', '平均K線連3紅', '平均K線連3綠'], B3 = ['寶塔線呈紅K', '寶塔線翻紅K', '寶塔線高過高', '寶塔線首紅吃紅', '寶塔線連3紅', '寶塔線連3綠', '紅寶塔低走平', '紅寶塔高走平', '綠寶塔低走平', '綠寶塔高走平', '寶塔線呈綠K', '寶塔線翻綠K'], B4 = ['3K線皆呈紅K', '3K線皆連續紅K', '3K線皆呈綠K', '3K線皆連續綠K', '多空混合偏多＋3紅K', '多空混合偏多＋3綠K'];
    check('K線分頁照參考版面排：傳統K線 8 顆、平均K線 13 顆、寶塔線 12 顆、三種K線 6 顆，再來型態、我們加的、新高；日、週、月一樣多', ['bd', 'bw', 'bm'].every((x) => eq(row(x, 0), B1) && eq(row(x, 1), B2) && eq(row(x, 2), B3) && eq(row(x, 3), B4) && eq(g[x].map((y) => y[0]), ['傳統K線', '平均K線', '寶塔線', '三種K線', '型態', '我們加的', '新高'])) && eq(['sd', 'sw', 'sm'].map((x) => R(x).length), [66, 66, 66]) && R('bd').length === 66, { a: row('bd', 0), b: row('bd', 1), n: ['bd', 'bw', 'bm', 'sd', 'sw', 'sm'].map((x) => R(x).length) });
    const S1 = ['向下跳空', '長黑（跌幅5%以上）', '跌停板', '黑K收最低', '黑吃紅K', '首連續黑吃黑', 'K線連3黑', 'K線連3紅'];
    check('空方那一邊整頁反過來；同一排裡反方向的：多方那邊寫綠字、空方那邊寫紅字', eq(row('sd', 0), S1) && row('sd', 1)[0] === '平均K線呈綠K' && eq(row('sd', 2).slice(0, 10), ['寶塔線呈綠K', '寶塔線翻綠K', '寶塔線低過低', '寶塔線首綠吃綠', '寶塔線連3綠', '寶塔線連3紅', '綠寶塔高走平', '綠寶塔低走平', '紅寶塔高走平', '紅寶塔低走平']) && row('sd', 3)[4] === '多空混合偏空＋3綠K' && g.sd[6][0] === '新低' && R('bd').filter((x) => x.gn).length === 14 && R('sd').filter((x) => x.gn).length === 14 && R('bd').every((x) => (x.col === 'rgb(21, 128, 61)') === x.gn) && R('sd').every((x) => (x.col === 'rgb(220, 38, 38)') === x.gn), { s: row('sd', 0), b: R('bd').filter((x) => x.gn).map((x) => [x.t, x.col]), c: R('sd').filter((x) => x.gn).map((x) => [x.t, x.col]) });
    const bad = []; let nOp = 0; ['b', 's'].forEach((s) => ['d', 'w', 'm'].forEach((tf) => { const at = s + tf, W = want[tf]; R(at).forEach((x) => {
      if (+x.c !== x.set.length) bad.push([at, x.n, '檔數跟名單不一樣']); if (x.n.indexOf(TFN[tf] + 'K線・') !== 0) bad.push([at, x.n, '名稱']); if (tf !== 'd' && !/線圖（一根＝一/.test(x.tip)) bad.push([at, x.n, '說明沒寫是哪一種 K 線']);
      const y = /平均K線(呈|翻)(紅|綠)K$/.exec(x.n); if (y && !eq(x.set, W(y[1] === '呈' ? 'on' : 'turn', y[2] === '紅' ? 'b' : 's'))) bad.push([at, x.n, '跟另外算的不一樣']);
      if (!x.ops) return; const f = { kin: 'in', kov: 'ov', kup: 'up' }[x.adj.slice(0, 3)], sd = x.adj.slice(3); if (x.w > 44 || !eq(x.ops.map((z) => z[0]), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])) bad.push([at, x.n, '下拉', x.w]);
      x.ops.forEach((z) => { nOp += 1; const w = W(f, sd, z[0]); if (!eq(z[2], w) || z[1] !== z[0] + '　' + w.length + ' 檔') bad.push([at, x.adj, z[0], z[1], w.length]); }); }); }));
    check('平均K線呈紅、翻紅、翻紅前面幾根、連漲幾根：多空 × 日週月 × 1～10 根，名單和下拉裡寫的檔數，跟另外寫的平均K線一檔不差', !bad.length && nOp === 300, { nOp, bad: bad.slice(0, 8) });
    const bmOf = (sg) => CODES.filter((c) => sg * W0.bm.rows[c][1] >= 3), mix = ['d', 'w', 'm'].every((tf) => [['b', '平均K翻紅＋主力連買3天', 1], ['s', '平均K翻綠＋主力連賣3天', -1]].every((z) => { const x = R(z[0] + tf).find((y) => y.n === TFN[tf] + 'K線・' + z[1]); return x && eq(x.set, want[tf]('turn', z[0]).filter((c) => bmOf(z[2]).includes(c))); }));
    const map1 = [['K線・長紅5%以上', 'k_big5_u'], ['K線・紅K收最高', 'k_top_u'], ['K線・紅吃黑K', 'k_eat_u'], ['K線・首連續紅吃紅', 'k_eat2_u'], ['K線・K線連3紅', 'k_run3_u'], ['K線・K線連3黑', 'k_run3_d'], ['K線・變盤紅K', 'k_ha_pivot_u'], ['K線・變盤綠K', 'k_ha_pivot_d'], ['K線・破底翻', 'k_spring_u'], ['K線・寶塔線呈紅K', 'tw_on_u'], ['K線・寶塔線翻紅K', 'tw_turn_u'], ['K線・寶塔線高過高', 'tw_high_u'], ['K線・寶塔線首紅吃紅', 'tw_eat2_u'], ['K線・寶塔線連3紅', 'tw_run3_u'], ['K線・寶塔線連3綠', 'tw_run3_d'], ['K線・紅寶塔低走平', 'tw_low_u'], ['K線・綠寶塔高走平', 'tw_low_d'], ['K線・紅寶塔高走平', 'tw_top_u'], ['K線・綠寶塔低走平', 'tw_top_d'], ['K線・3K線皆呈紅K', 'k3_on_u'], ['K線・3K線皆連續綠K', 'k3_run_d'], ['K線・多空混合偏多＋3紅K', 'k3_lean_u'], ['K線・多空混合偏多＋3綠K', 'k3_against_u'], ['K線・連三紅K', 'k_three_u'], ['K線・長紅K', 'k_long_u']].filter((z) => !eq((R('bd').find((x) => x.n === z[0]) || {}).set, pcs('d', z[1])));
    check('平均K翻紅＋主力連買 3 天＝兩個的交集（日、週、月，空方反過來）；其他每一顆用對後端的 key', mix && !map1.length, { mix, map1 });
    const h = await KE(async () => { const o = {}, q = (a) => document.querySelector('#sptBody select[data-spk-adj="' + a + '"]'); document.querySelector('[data-spk-clrall]').click(); T_tab('k'); o.d0 = [q('kinb').value, q('kovb').value, q('kins').value, q('kovs').value, q('kupb').value]; T_chg(q('kinb'), '5'); o.none = SPK.sel.b.length; q('kinb').closest('.spk-c').click(); o.a = SPK.sel.b.slice(); o.la = T_list(); T_chg(q('kinb'), '2'); o.b = SPK.sel.b.slice(); o.lb = T_list(); o.opAt = document.querySelector('#spkSel .spk-tag .tn').textContent;
      T_chg(document.querySelector('#spkSel select[data-spk-tfc]'), 'w'); await T_nap(50); spkRender(); o.w = SPK.sel.b.slice(); o.lw = T_list(); o.badge = (document.querySelector('#sptTabs [data-spk-tab="k"] i') || {}).textContent; document.querySelector('#sptTech [data-spk-tfall="w"]').click(); o.wv = q('kinb').value; o.on = q('kinb').closest('.spk-c').classList.contains('on'); T_chg(q('kinb'), '6'); o.w6 = SPK.sel.b.slice(); document.querySelector('#sptTech [data-spk-tfall="d"]').click(); o.dn = JSON.parse(localStorage.getItem('spkPrefs')).dn.kinb; o.dv = q('kinb').value;
      document.querySelector('[data-spk-clrall]').click(); T_el('K線・連漲3天').click(); T_chg(q('kupb'), '4'); o.up = SPK.sel.b.slice(); o.lup = T_list(); T_chg(q('kupb'), '3'); o.up3 = SPK.sel.b.slice(); return o; });
    check('換根數：沒點的只換數字；點了的，條件組合裡那一個跟著換；改成週線也留著根數；分頁旁邊的數字照算；記得住', eq(h.d0, ['3', '8', '3', '3', '3']) && h.none === 0 && eq(h.a, ['K線・平均K翻紅・5根綠以內']) && eq(h.la, want.d('in', 'b', 5)) && eq(h.b, ['K線・平均K翻紅・2根綠以內']) && eq(h.lb, want.d('in', 'b', 2)) && eq(h.w, ['週・K線・平均K翻紅・2根綠以內']) && eq(h.lw, want.w('in', 'b', 2)) && h.badge === '1' && h.wv === '2' && h.on && eq(h.w6, ['週・K線・平均K翻紅・6根綠以內']) && h.dn === 6 && h.dv === '6' && eq(h.up, ['K線・連漲4天']) && eq(h.lup, want.d('up', 'b', 4)) && eq(h.up3, ['K線・連漲3天']), h);
    k.on('dialog', (d) => d.accept('平均K組合')); const names = ['K線・平均K翻紅・9根綠以內', 'K線・平均K線呈綠K', '月・K線・平均K線呈綠K', '週・K線・平均K線呈紅K', 'K線・平均K翻紅＋主力連買3天', 'K線・破底翻'];
    const v = await KE(async (names) => { document.querySelector('[data-spk-clrall]').click(); SPK.sel.b = names.slice(); SPK.x.op.b = { [names[1]]: 'x', [names[4]]: 'o', [names[5]]: 'o' }; SPK.dn.kinb = 9; spkFeedKick(); spkRender(); for (let i = 0; i < 40 && !(PCF.w.now && PCF.m.now); i++) await T_nap(100); spkRender(); const o = { l: T_list(), by: names.filter((n) => !SPK.P.by[n]) }; document.querySelector('#spkSel [data-spk-save]').click(); await T_nap(200); o.c = condList().map((x) => x.c); o.conds = JSON.stringify(wl.data.conds); o.tq = 0; document.querySelector('[data-spk-clrall]').click(); { T_tech('stu'); T_tab('k'); const S = new Set(spkIn(() => sptTech()).set), q = document.querySelector('#sptBody select[data-spk-adj="kinb"]'); o.tq = [...q.options].filter((x) => x.textContent !== x.value + '　' + SPK.P.N.adj.kinb.find((z) => z.v === +x.value && sptTfOf(z.n) === 'd').m.size + ' 檔').length; o.tbad = [...q.options].filter((x) => x.textContent !== x.value + '　' + [...SPK.P.N.adj.kinb.find((z) => z.v === +x.value && sptTfOf(z.n) === 'd').m.keys()].filter((c) => S.has(c)).length + ' 檔').length; } return o; }, names);
    const wl1 = want.d('in', 'b', 9).filter((c) => want.w('on', 'b').includes(c) && want.m('on', 's').includes(c) && !want.d('on', 's').includes(c) && (pcs('d', 'k_spring_u').includes(c) || (want.d('turn', 'b').includes(c) && bmOf(1).includes(c))));
    check('有下拉的、週線、月線、反方向的混在一起：名單照算；套技術篩選時下拉的檔數也只算同時符合的', wl1.length > 0 && eq(v.l, wl1) && !v.by.length && v.tq > 0 && v.tbad === 0, { v, w: wl1 });
    if (SHOTS) for (const s of ['b', 's']){ await KE((s) => { document.querySelector('[data-spk-side="' + s + '"]').click(); T_tab('k'); }, s); await k.screenshot({ path: SHOTS + '/tabs-k-' + s + '.png' }); }
    await Kk.ctx.close();
    const Kp = await open(browser, st, { phone: 'iPhone 13', conds: JSON.parse(v.conds) }), mp = await Kp.page.evaluate(async () => { for (let i = 0; i < 60 && !(typeof mShell !== 'undefined' && mShell && mShell.on); i++) await T_nap(100); mShell.tab = 'intel'; mShell.view = null; mRender(); document.querySelector('[data-mstk="tab:cond"]').click(); for (let i = 0; i < 120 && !(PCF.d.now && PCF.w.now && PCF.m.now && BMF.data && STK.a.chips); i++){ await T_nap(100); mRender(); } mCnd.dirty = true; mCnd.at = 0; mRender(); await T_nap(200); return { rows: [...document.querySelectorAll('#mBody .m-st[data-mcode]')].map((x) => x.dataset.mcode).sort(), t: document.getElementById('mBody').innerText.slice(0, 400) }; }); await Kp.ctx.close();
    check('存成「我的條件」（每一段都在 40 個字以內），手機列出一樣的名單', eq(mp.rows, wl1) && v.c.length === 1 && v.c[0].length <= 8 && v.c[0].every((x) => x.length <= 40) && !/不算）/.test(mp.t), { mp, w: wl1, c: v.c });
    // 後端還沒有這一批新 key（也沒有 runs）：新的那些寫「—」和原因，原本的、連漲 3 天照舊
    const OLDK = /^(tw_|k3_|k_(big5|top|eat|run3|ha_|gap3|trap|spring|wrap2|tail20|doji_dry))/, o0 = Object.assign({}, W0, { pc: Object.fromEntries(['d', 'w', 'm'].map((tf) => { const x = Object.assign({}, W0.pc[tf], { conds: Object.fromEntries(Object.entries(W0.pc[tf].conds).filter((z) => !OLDK.test(z[0]))) }); delete x.runs; return [tf, x]; })) });
    const Ko = await open(browser, st, { w0: o0 }), u = await Ko.page.evaluate(async () => { await T_ready(); T_tab('k'); const o = { ok: [], no: [], tip: [] }, q = (a) => document.querySelector('#sptBody select[data-spk-adj="' + a + '"]'); [...document.querySelectorAll('#sptBody [data-spk-c]')].forEach((x) => { const v = x.querySelector('b').textContent; o[v === '—' ? 'no' : 'ok'].push(x.dataset.spkC); if (v === '—' && !/後端還沒有這份資料/.test(x.title)) o.tip.push(x.dataset.spkC); }); o.op = [...q('kinb').options].map((x) => x.textContent); o.u3 = [T_n('K線・連漲3天'), T_set('K線・連漲3天').length]; T_chg(q('kupb'), '4'); o.u4 = q('kupb').closest('.spk-c').querySelector('b').textContent; T_chg(q('kupb'), '5'); o.u5 = q('kupb').closest('.spk-c').querySelector('b').textContent; T_pick(['K線・平均K線翻紅K']); o.l = document.getElementById('spkList').textContent; T_pick(['K線・長紅K']); o.list = T_list(); return o; }); await Ko.ctx.close();
    check('後端的新資料還沒上線：新的那幾顆寫「—」和原因，原本的 18 顆照舊；連漲 3 天、5 天照舊能用', u.no.length === 48 && u.ok.length === 18 && !u.tip.length && eq(u.op, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']) && eq(u.u3, [String(want.d('up', 'b', 3).length), want.d('up', 'b', 3).length]) && u.u4 === '—' && u.u5 === String(want.d('up', 'b', 5).length) && /後端還沒有這份資料/.test(u.l) && eq(u.list, pcs('d', 'k_long_u')), u);
  }

  // ===== D. 技術篩選 =====
  const stu = W0.lamp.rows.filter((r) => r[9].every((x) => x > 0)).map((r) => r[0]), F = BAND_F.indexOf.bind(BAND_F), bias = (r) => r[F('pos')] * r[F('bw')] / 20;
  const d1 = await E(async (stu) => { T_pick(['外資買超']); const S = new Set(stu), o = {}, all = T_set('外資買超'); o.n0 = T_cnt(); T_tech('stu'); o.note = document.querySelector('#sptTech .spt-tn').textContent; o.bad = []; SPK.tabs.forEach((t) => { T_tab(t.k); [...document.querySelectorAll('#sptBody [data-spk-c]')].forEach((x) => { const m = SPK.P.by[x.dataset.spkC].m, no = SPK.P.by[x.dataset.spkC].no, n = x.querySelector('b').textContent; if (!no && m && +n !== [...m.keys()].filter((c) => S.has(c)).length) o.bad.push([x.dataset.spkC, n]); }); });
    o.qk = [...document.querySelectorAll('#spkQr [data-spk-c]')].every((x) => +x.querySelector('b').textContent === [...SPK.P.by[x.dataset.spkC].m.keys()].filter((c) => S.has(c)).length); o.list = T_list(); o.want = all.filter((c) => S.has(c)); o.cnt = T_cnt(); o.sel = SPK.sel.b.length; o.sv = JSON.parse(localStorage.getItem('spkPrefs')).x.tech;
    const V = {}; for (const k of ['std', 'mau', 'mad', 'onu', 'ond', 'b5', 'bp10', 'bm10']){ T_tech(k); V[k] = [...spkIn(() => sptTech()).set].sort(); } o.V = V; T_tech('stu'); document.querySelector('[data-spk-clear]').click(); o.clr = [SPK.x.tech, SPK.sel.b.length]; return o; }, stu);
  const bn = (f) => W0.band.rows.filter(f).map((r) => r[0]).sort(), V = d1.V;
  check('技術篩選選「4樓梯呈多方」：每一頁每一顆的數字、上面四顆快選，都等於同時符合的檔數；名單也是交集；不占條件格數；有記住；「清除」一起拿掉', !d1.bad.length && d1.qk && eq(d1.list, d1.want) && d1.cnt === d1.want.length + ' 檔' && d1.sel === 1 && d1.sv === 'stu' && /按鈕數字＝同時符合「4樓梯呈多方」的檔數/.test(d1.note) && d1.clr[0] === '' && d1.clr[1] === 0, d1);
  check('技術篩選其他八種照規則：樓梯空方、均線排列用後端的，月線上下、乖離用位階那份', eq(V.std, srt(W0.lamp.rows.filter((r) => r[9].every((x) => x < 0)).map((r) => r[0]))) && eq(V.mau, pcOf(W0, 'd', 'ma_order_u')) && eq(V.mad, pcOf(W0, 'd', 'ma_order_d')) && eq(V.onu, bn((r) => r[F('pos')] > 0)) && eq(V.ond, bn((r) => r[F('pos')] < 0)) && eq(V.b5, bn((r) => Math.abs(bias(r)) <= 5)) && eq(V.bp10, bn((r) => bias(r) >= 10)) && eq(V.bm10, bn((r) => bias(r) <= -10)), Object.fromEntries(Object.keys(V).map((k) => [k, V[k].length])));

  // ===== E. 且／或／排除 =====
  const e1 = await E(async () => { const A = '外資買超', B = '均線・站上月線', C = 'K線・紅K吞噬', D = '有地燈（1盞↑）', S = (n) => new Set(T_set(n)), o = {}; T_pick([A, B, C, D]);
    const all = [...BND.now.rows.keys()].map(String).sort(), a = S(A), b = S(B), c = S(C), d = S(D), op = (n, v) => T_chg([...document.querySelectorAll('#spkSel select[data-spk-op]')].find((x) => x.dataset.spkOp === n), v), w = (f) => all.filter(f);
    o.dIs = SPK.x.op.b[D]; o.r = []; const cmp = (n, f) => { const g = T_list(), t = w(f); o.r.push([n, JSON.stringify(g) === JSON.stringify(t), g && g.length, t.length]); };
    cmp('且且且排除', (x) => a.has(x) && b.has(x) && c.has(x) && !d.has(x)); op(B, 'o'); op(C, 'o'); cmp('且＋（或）', (x) => a.has(x) && (b.has(x) || c.has(x)) && !d.has(x)); o.or = document.querySelectorAll('#spkSel select[data-spk-orn] option').length; T_sel('#spkSel select[data-spk-orn]', '2'); cmp('或至少 2 項', (x) => a.has(x) && b.has(x) && c.has(x) && !d.has(x));
    op(A, 'o'); cmp('三個或、至少 2 項', (x) => (a.has(x) + b.has(x) + c.has(x)) >= 2 && !d.has(x)); op(A, 'x'); op(B, 'x'); op(C, 'x'); cmp('只有排除＝全市場扣掉', (x) => !a.has(x) && !b.has(x) && !c.has(x) && !d.has(x)); o.dom = JSON.stringify(T_dom()) === JSON.stringify(T_list()); o.tag = document.querySelector('#spkSel .spk-tag').className; o.why = document.getElementById('sptWhy').textContent; o.pill = T_el(A).className; return o; });
  check('且／或／排除：四種組合的名單都跟另外算的一樣，「或」可以選至少幾項；只有排除時從全市場扣', e1.r.length === 5 && e1.r.every((x) => x[1]) && e1.or === 2 && e1.dom && /op-x/.test(e1.tag) && /ex/.test(e1.pill), e1);
  check('「空方訊號」那一頁點的直接是「排除」；下面一行寫最後點的條件怎麼算', e1.dIs === 'x' && /^主條件：/.test(e1.why) && e1.why.length > 20, e1);

  // ===== F. 可調天數、日週月、量門檻、自選股 =====
  const st0 = (W, sg, n) => Object.keys(W.bm.rows).filter((c) => sg * W.bm.rows[c][1] >= n).sort();
  const f1 = await E(async () => { document.querySelector('[data-spk-clrall]').click(); T_tab('big'); const o = {}, sel = (k) => document.querySelector('#sptBody select[data-spk-adj="' + k + '"]'); o.txt = sel('mb').closest('.spk-c').textContent.replace(/[\d\s]+/g, ''); o.days = [...sel('mb').options].map((x) => +x.value); sel('mb').click(); o.none = SPK.sel.b.length; T_chg(sel('mb'), '4'); o.none2 = SPK.sel.b.length; o.n4 = sel('mb').closest('.spk-c').querySelector('b').textContent; sel('mb').closest('.spk-c').click(); o.sel = SPK.sel.b.slice(); o.l4 = T_list(); T_chg(sel('mb'), '7'); o.sel7 = SPK.sel.b.slice(); o.l7 = T_list(); o.sv = JSON.parse(localStorage.getItem('spkPrefs')).dn.mb;
    for (let i = 0; i < 40 && !BMP.data; i++) await T_nap(100); await T_nap(100); spkRender(); T_chg(sel('tb'), '3'); o.turn = T_set('大主力・連賣3日後轉買'); o.gn = [...document.querySelectorAll('#sptBody .spk-c.gn')].map((x) => x.dataset.spkC); return o; });
  const turn = CODES.filter((c) => W0.bm.rows[c][2] > 0 && W1.bm.rows[c][1] <= -3).sort();
  check('可調天數：動下拉不會連按鈕一起點到，沒點的只換數字，點著的換天數名單跟著變；有記住', f1.txt === '主力連買日' && f1.days.length === 11 && f1.none === 0 && f1.none2 === 0 && +f1.n4 === st0(W0, 1, 4).length && eq(f1.sel, ['大主力・主力連買4日']) && eq(f1.l4, st0(W0, 1, 4)) && eq(f1.sel7, ['大主力・主力連買7日']) && eq(f1.l7, st0(W0, 1, 7)) && f1.sv === 7, f1);
  check('「主力連賣 3 日後轉買」＝前一天已經連賣 3 天以上、今天改成買；反方向的兩顆是綠字', eq(f1.turn, turn) && turn.length > 0 && f1.gn.length === 2, { g: f1.turn && f1.turn.length, w: turn.length, gn: f1.gn });
  const g1 = await E(async () => { document.querySelector('[data-spk-clrall]').click(); T_tab('ma'); const o = {}; o.d = T_set('均線・多頭排列'); document.querySelector('[data-spk-tfall="w"]').click(); for (let i = 0; i < 50 && !PCF.w.now; i++) await T_nap(100); spkRender(); o.names = [...document.querySelectorAll('#sptBody [data-spk-c]')].map((x) => x.dataset.spkC).every((n) => /^週・/.test(n)); [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === '週・均線・多頭排列').click(); o.w = T_list(); T_sel('#spkSel select[data-spk-tfc]', 'm'); for (let i = 0; i < 50 && !PCF.m.now; i++) await T_nap(100); spkRender(); o.sel = SPK.sel.b.slice(); o.m = T_list(); T_sel('#spkSel select[data-spk-tfc]', 'd'); o.back = SPK.sel.b.slice(); o.l = T_list(); T_tab('pv'); o.lamp = [...document.querySelectorAll('#sptBody [data-spk-c]')].filter((x) => /^週・.*天燈/.test(x.dataset.spkC)).length; o.lw = T_set('週・4天燈'); document.querySelector('[data-spk-tfall="d"]').click(); T_tab('main'); o.seg = !!document.querySelector('[data-spk-tfall]'); return o; });
  check('日｜週｜月：那一頁整頁換成週線的，點了會記住是週線；在下面的標籤可以改成月線、日線；後端問的是 tf=w、tf=m', eq(g1.d, pcOf(W0, 'd', 'ma_order_u')) && g1.names && eq(g1.w, pcOf(W0, 'w', 'ma_order_u')) && eq(g1.sel, ['月・均線・多頭排列']) && eq(g1.m, pcOf(W0, 'm', 'ma_order_u')) && eq(g1.back, ['均線・多頭排列']) && eq(g1.l, g1.d) && g1.lamp >= 3 && eq(g1.lw, pcOf(W0, 'w', 'lamp4_u')) && !g1.seg && st.pc.includes(':w') && st.pc.includes(':m'), { n: [g1.w, g1.m, g1.l].map((x) => x && x.length), sel: g1.sel, back: g1.back, lamp: g1.lamp, seg: g1.seg, pc: [...new Set(st.pc)] });
  await E(() => T_pick(['外資買超'])); await pg.locator('#spkVol').fill('5,000'); await pg.locator('#spkVol').press('Enter');
  const h1 = await E(async () => { const o = { v: SPK.x.vol, d: T_list(), base: T_set('外資買超') }; document.querySelector('[data-spk-volby="a"]').click(); o.a = T_list(); o.by = SPK.x.volBy; T_sel('#spkAct select[data-spk-wg]', 'g1'); T_chg(document.getElementById('spkVol'), ''); o.v0 = SPK.x.vol; o.g = T_list(); document.querySelector('#spkSel [data-spk-c]').click(); o.only = T_list(); o.note = document.getElementById('spkSel').textContent; document.querySelector('[data-spk-clrall]').click(); o.clr = [SPK.x.wg, SPK.x.vol, SPK.sel.b.length, document.getElementById('spkList').textContent.slice(0, 20)]; return o; });
  const vD = Object.fromEntries(W0.band.rows.map((r) => [r[0], r[F('vol')]])), vA = Object.fromEntries(CODES.map((c) => [c, W0.bm.rows[c][13]]));
  check('量門檻：打 5000 按 Enter，名單只剩當日量 5,000 張以上的；切「20日均量」換均量；清空就不限', h1.v === 5000 && eq(h1.d, h1.base.filter((c) => vD[c] >= 5000)) && h1.d.length > 0 && h1.d.length < h1.base.length && h1.by === 'a' && eq(h1.a, h1.base.filter((c) => vA[c] >= 5000)) && h1.v0 === 0, { v: h1.v, n: [h1.base.length, h1.d.length, h1.a.length] });
  check('自選股選一組：名單只留那一組裡符合的，沒點條件就列整組；「一鍵清空」全部拿掉', eq(h1.g, h1.base.filter((c) => CODES.slice(0, 20).includes(c))) && eq(h1.only, CODES.slice(0, 20)) && /甲組/.test(h1.note) && h1.clr[0] === '' && h1.clr[1] === 0 && h1.clr[2] === 0 && /點上面的條件/.test(h1.clr[3]), { g: h1.g, clr: h1.clr });

  await E(() => T_pick(['外資買超'])); await pg.locator('#spkVol').click(); await pg.keyboard.type('20'); await pg.waitForTimeout(1100); const h2 = await E(() => [SPK.x.vol, document.activeElement.id]); await pg.keyboard.type('00'); const h3 = await E(() => { spkRender(); return [SPK.x.vol, document.getElementById('spkVol').value]; }); await pg.waitForTimeout(1100);
  const h4 = await E(async () => { const o = [SPK.x.vol, document.getElementById('spkVol').value, document.activeElement.id, T_list(), T_set('外資買超')]; document.querySelector('[data-spk-clrall]').click(); await T_nap(1600); spkRender(); o.push(document.getElementById('spkVol').value); return o; });
  check('量門檻：打完停一下就自己套用（不用按 Enter），游標還在格子裡可以接著打；打到一半重畫不會把字弄掉', eq(h2, [20, 'spkVol']) && eq(h3, [20, '2000']) && h4[0] === 2000 && h4[1] === '2000' && h4[2] === 'spkVol' && eq(h4[3], h4[4].filter((c) => vD[c] >= 2000)) && h4[5] === '', { h2, h3, h4: [h4[0], h4[1], h4[2], h4[5]] });
  const h5 = await E(() => { const k = Object.keys(SF_INFO), a = k.find((x) => !SF_INFO[x].mini), keep = wl.data.groups; wl.data.groups = keep.concat([{ id: 'g3', name: '丙組', items: [{ code: 'IDX_' + a }, { code: 'IDX_TMF' }, { code: 'IDX_SOXX' }, { code: '9101' }] }, { id: 'g4', name: '丁組', items: [{ code: 'IDX_TMF' }] }]); spkRender(); const o = { opt: [...document.querySelectorAll('#spkAct [data-spk-wg] option')].map((x) => x.textContent) }; T_sel('#spkAct select[data-spk-wg]', 'g3'); o.l = T_list(); o.w = [SF_INFO[a].code, '9101'].sort(); document.querySelector('[data-spk-clrall]').click(); wl.data.groups = keep; spkRender(); return o; });
  check('自選股分組裡有股票期貨：用它的現股列，台指期、國外指數不列；整組都是指數的不出現', eq(h5.l, h5.w) && h5.opt.some((x) => /丙組（2）/.test(x)) && !h5.opt.some((x) => /丁組/.test(x)), h5);
  const h6 = await E(() => { const t = (n) => { const e = T_el(n); return [e.querySelector('b').textContent, e.title]; }, o = { wr: t('內部・權證連三買'), fi: t('內部・外資連三買') }, a = PCF.d.now.asOf, v = a.hedge; delete a.hedge; o.back = sptAt(PCF.d.now, 'hedge'); a.hedge = v; document.querySelector('[data-spk-side="s"]').click(); o.m8 = t('內部・融資8取8'); o.m6 = t('內部・融資8取6'); document.querySelector('[data-spk-side="b"]').click(); T_pick(['外資買超', '投信買超']); T_chg(document.querySelector('#spkSel select[data-spk-op]'), 'o'); o.one = document.getElementById('spkSel').textContent; document.querySelector('[data-spk-clrall]').click(); return o; });
  check('權證寫的是避險那份的日期（沒有就用法人的）；有一項沒資料、湊不到「8取8」的寫「—」和原因，不寫 0', /12\/16/.test(h6.wr[1]) && /12\/17/.test(h6.fi[1]) && /12\/17/.test(h6.back) && h6.m8[0] === '—' && /只有 7 項有資料，湊不到 8 項/.test(h6.m8[1]) && /^\d+$/.test(h6.m6[0]), h6);
  check('只有一個「或」：旁邊寫跟「且」一樣', /一個「或」跟「且」一樣/.test(h6.one), h6.one);

  // ===== G. 我的條件 =====
  pg.on('dialog', (d) => d.accept('測試組合'));
  const i1 = await E(async () => { const o = {}; T_pick(['外資買超', '均線・站上月線', 'K線・紅K吞噬', '有地燈（1盞↑）', '大主力・集中三增']); const op = (n, v) => T_chg([...document.querySelectorAll('#spkSel select[data-spk-op]')].find((x) => x.dataset.spkOp === n), v); op('均線・站上月線', 'o'); op('K線・紅K吞噬', 'o'); op('大主力・集中三增', 'o'); T_sel('#spkSel select[data-spk-orn]', '2'); T_tech('b5'); T_chg(document.getElementById('spkVol'), '800'); o.sel = SPK.sel.b.slice(); o.x = JSON.stringify(SPK.x); o.list = T_list(); return o; });
  await pg.locator('#spkSel [data-spk-save]').click(); await pg.waitForTimeout(300);
  const i2 = await E(async () => { const o = {}; o.c = condList().map((x) => x.c); T_pick(['投信買超']); document.querySelector('#spkAct [data-spk-menu]').click(); o.n = document.querySelector('#spkAct [data-spk-menu]').textContent; o.t = document.querySelector('#spkMenu').textContent; document.querySelector('#spkMenu [data-spk-load]').click(); o.sel = SPK.sel.b.slice(); o.x = JSON.stringify(SPK.x); o.list = T_list(); return o; });
  const norm = (s) => { const x = JSON.parse(s); return [x.op.b, x.orN.b, x.tech, x.vol, x.volBy]; }, C0 = i2.c[0] || [];
  check('存成我的條件再叫回來：且／或／排除、至少幾項、技術篩選、量門檻都一樣，名單一樣', eq(srt(i1.sel), srt(i2.sel)) && eq(Object.entries(norm(i1.x)[0]).sort(), Object.entries(norm(i2.x)[0]).sort()) && eq(norm(i1.x).slice(1), norm(i2.x).slice(1)) && eq(i1.list, i2.list) && /我的條件（1）/.test(i2.n) && /測試組合/.test(i2.t), { i1, i2 });
  check('存的格式後端收得下：最多 8 個、每個 40 字以內、頭尾沒有空白、不重複', C0.length <= 8 && C0.every((t) => typeof t === 'string' && t.length <= 40 && t.trim() === t) && new Set(C0).size === C0.length && C0.some((t) => /^新版設定1：/.test(t)), C0);
  const i3 = await E(() => { const o = {}, rt = (sel, op, x) => { const y = sptNewX(); Object.assign(y, x || {}); y.op = { b: op || {}, s: {} }; const c = condPack(sel, y, 'b'); if (!c) return null; const u = condUnpack(c.map((t) => t.trim().slice(0, 40)).slice(0, 8), 'b'); return { c, ok: JSON.stringify(u.sel.slice().sort()) === JSON.stringify(sel.slice().sort()) && JSON.stringify(Object.entries(u.x.op.b).sort()) === JSON.stringify(Object.entries(y.op.b).sort()) && u.x.tech === y.tech && u.x.vol === y.vol && u.x.volBy === y.volBy }; };
    o.old = condPack(['外資買超', '投信買超'], sptNewX(), 'b'); const all = SPK.P.N.list.map((c) => c.n).concat(SPK.P.conds.map((c) => c.n)); let bad = 0, nul = 0, k = 0; for (let i = 0; i + 12 <= all.length; i += 5){ const s = all.slice(i, i + 12), op = {}; s.forEach((n, j) => { if (j % 3 === 1) op[n] = 'o'; if (j % 3 === 2) op[n] = 'x'; }); const r = rt(s, op, { tech: 'stu', vol: 1200, volBy: 'a' }); k += 1; if (!r) nul += 1; else if (!r.ok || r.c.length > 8 || r.c.some((t) => t.length > 40)) bad += 1; } o.r = [k, bad, nul]; o.and12 = rt(all.slice(0, 12)); o.junk = condUnpack(['外資買超', null, 5, '新版設定2：xx', '新版設定1：=t:zzz|=v:-3|?', ''], 'b').sel; return o; });
  check('全部是「且」就跟以前存的一模一樣；12 個混著存也拆得回來（放不下的會講、不會存壞）；看不懂的段落不當掉', eq(i3.old, ['外資買超', '投信買超']) && i3.r[0] > 20 && i3.r[1] === 0 && i3.r[2] < i3.r[0] * 0.2 && i3.and12 && i3.and12.ok && i3.junk.includes('外資買超'), i3);
  const i4 = await E(async () => { condPut('b', '舊的', ['外資買超', '投信買超']); spkRender(); document.querySelector('#spkAct [data-spk-menu]').click(); [...document.querySelectorAll('#spkMenu [data-spk-load]')].find((x) => /舊的/.test(x.textContent)).click(); const a = T_set('外資買超'), b = new Set(T_set('投信買超')); return { sel: SPK.sel.b, x: JSON.stringify(SPK.x), l: T_list(), w: a.filter((c) => b.has(c)) }; });
  check('舊格式的我的條件照樣能用：全部當「且」，不會留著上一組的技術篩選、量門檻', eq(i4.sel, ['外資買超', '投信買超']) && eq(norm(i4.x), [{}, 1, '', 0, 'd']) && eq(i4.l, i4.w), i4);

  // ===== H. 前一天 =====
  const j1 = await E(async () => { T_pick(['均線・多頭排列', '內部・3取2']); document.querySelector('#spkOpts [data-spk-asof="prev"]').click(); for (let i = 0; i < 80 && !(spkIn(() => SPK.day.prev && sptPc('d').D) && BMP.data && SPK.P.by['均線・多頭排列'].m); i++) await T_nap(100); await T_nap(200); spkRender(); const o = { a: T_set('均線・多頭排列'), b: T_set('內部・3取2'), big: T_set('大主力・25取13'), l: T_list(), tip: T_el('均線・多頭排列').title, day: spkIn(() => SPK.day.T) }; T_tech('stu'); o.t = [...spkIn(() => sptTech()).set].sort(); T_tech(''); document.querySelector('#spkOpts [data-spk-asof="day"]').click(); await T_nap(100); o.back = T_set('均線・多頭排列'); return o; });
  const p1 = pcOf(W1, 'd', 'ma_order_u'), p2 = srt(inOf(W1, 1)['3取2']);
  check('切前一天：後端那份問的是那一天、大主力用那一天的分點、技術篩選也是；切回來一樣', j1.day === PREV && eq(j1.a, p1) && eq(j1.b, p2) && eq(j1.big, srt(bigOf(W1, 1).S['25取13'])) && eq(j1.l, p1.filter((c) => p2.includes(c))) && /12\/16/.test(j1.tip) && eq(j1.t, srt(W1.lamp.rows.filter((r) => r[9].every((x) => x > 0)).map((r) => r[0]))) && eq(j1.back, pcOf(W0, 'd', 'ma_order_u')) && st.pc.includes(PREV + ':d'), { day: j1.day, n: [j1.a, j1.b, j1.big, j1.l].map((x) => x && x.length), w: [p1.length, p2.length], tip: j1.tip });
  const j2 = await E(() => { document.querySelector('[data-spk-clrall]').click(); const e = T_el('外部・千張大戶連增'); return [e.querySelector('b').textContent, e.title]; });
  check('後端說「算不出來」的那一顆：寫「—」，提示是後端給的原因', j2[0] === '—' && /要兩週才算得出來/.test(j2[1]), j2);

  // ===== I. 三種寬度不破版 =====
  const wide = [];
  for (const [w, h] of [[1366, 768], [1536, 864], [1920, 1080]]){
    await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(150);
    const r = await E(async (w) => { const bad = []; for (const s of ['b', 's']){ document.querySelector('[data-spk-side="' + s + '"]').click(); await T_nap(20); if (s === 'b'){ T_pick(['外資買超', '均線・站上月線', 'K線・紅K吞噬', '大主力・集中三增', '有地燈（1盞↑）']); T_tech('bp10'); }
        for (const t of SPK.tabs){ T_tab(t.k); const box = document.getElementById('spkConds'), B = box.getBoundingClientRect(), R = document.querySelector('.spk-rcol').getBoundingClientRect(), at = w + s + t.k; if (box.scrollWidth > box.clientWidth + 1) bad.push([at, '左右捲', box.scrollWidth, box.clientWidth]);
          const ps = [...box.querySelectorAll('.spk-c, .spt-tf, .spt-tabs button, .spt-tech select, .spk-gl')].map((x) => [x, x.getBoundingClientRect()]); ps.forEach(([x, q]) => { if (q.right > B.right + 1 || q.left < B.left - 1) bad.push([at, '超出', x.textContent.slice(0, 20)]); if (x.classList.contains('spk-c') && (q.height > 34 || x.scrollWidth > x.clientWidth + 2)) bad.push([at, '折行', x.textContent.slice(0, 20), q.height]); });
          const cs = ps.filter(([x]) => x.classList.contains('spk-c')).map((x) => x[1]); for (let i = 1; i < cs.length; i++) if (Math.abs(cs[i].top - cs[i - 1].top) < 4 && cs[i].left < cs[i - 1].right - 0.5) bad.push([at, '重疊', i]);
          if (new Set([...document.querySelectorAll('#sptTabs button')].map((b) => Math.round(b.getBoundingClientRect().top))).size > (w < 1500 ? 2 : 1)) bad.push([at, '分頁列折行']);
          const l = document.getElementById('spkList').getBoundingClientRect(); if (l.height < 150 || l.bottom > R.bottom + 1) bad.push([at, '名單太矮', Math.round(l.height)]);
          [...document.querySelectorAll('#spkSel .spk-tag, #spkSel .spk-btn, #spkVol, #spkQk .spk-btn, #spkQr .spk-c')].filter((x) => !x.closest('#spkMenu')).forEach((x) => { const q = x.getBoundingClientRect(); if (q.right > R.right + 1 || q.width < 10) bad.push([at, '超出右欄', x.textContent.slice(0, 20)]); }); } } document.querySelector('[data-spk-side="b"]').click(); return bad; }, w);
    wide.push(...r); if (SHOTS) await pg.screenshot({ path: SHOTS + '/tabs-' + w + '.png' });
  }
  check('1366、1536、1920 三種寬度，多方空方 12 頁：按鈕不折行、不重疊、不超出、不用左右捲，名單至少看得到幾檔', !wide.length, wide.slice(0, 12));
  await pg.setViewportSize({ width: 1366, height: 768 });
  const wz = await E(async () => { const o = {}, rc = document.querySelector('.spk-rcol'), l = document.getElementById('spkList'), f = () => { l.scrollTop = 1e6; const t = [...l.querySelectorAll('tr[data-spk-code]')].pop(); l.scrollTop = 1e6; return [Math.round(rc.getBoundingClientRect().bottom - t.getBoundingClientRect().bottom), l.clientHeight]; };
    T_pick(['外資買超']); const a = SPK.P.N.list.slice(0, 11).map((c) => c.n); SPK.sel.b = ['外資買超'].concat(a); a.forEach((n) => { SPK.x.op.b[n] = 'o'; }); SPK.x.tech = ''; spkRender(); await T_nap(60); o.n = [T_dom().length, SPK.sel.b.length]; o.many = f(); T_pick(['外資買超']); T_tab('pv'); localStorage.setItem('spkRW', '400'); spkSplitApply(); await T_nap(60); o.thin = f(); const c = document.getElementById('spkConds'); c.scrollTop = 200; await T_nap(30); o.stk = Math.round(document.getElementById('sptTabs').getBoundingClientRect().bottom - c.getBoundingClientRect().top); localStorage.removeItem('spkRW'); spkSplitApply(); document.querySelector('[data-spk-clrall]').click(); return o; });
  check('點滿 12 個條件、右欄拉到最窄（1366×768）：名單最後一檔捲得到、沒有被切掉；很窄時分頁列跟著捲走', wz.n[0] > 5 && wz.n[1] === 12 && wz.many[0] >= 0 && wz.many[1] >= 90 && wz.thin[0] >= 0 && wz.thin[1] >= 60 && wz.stk < 20, wz);
  check('整段沒有網頁錯誤', !st.errs.length, st.errs);
  // ===== J. 改名「萬紫千紅」、教學 =====
  const k1 = await E(() => { const G = JSON.stringify(GUIDE_MORE) + JSON.stringify(guideTermsAll()), T = guideTermsAll().map((x) => x[0]); return { lab: KIT_PANEL_LABELS.power, ttl: KIT_TTL.power, tip: KIT_POWER_TIP.slice(0, 12), old: document.body.innerText.includes('量價力道柱'), g: ['技術篩選', '量門檻', '排除', '小蝌蚪', '權證主力', '海撈總排行', '萬紫千紅', '條件組合'].filter((x) => G.indexOf(x) < 0), T, miss: [].concat(...SPT_MA.concat(SPT_K, SPT_IND, SPT_PW).map((r) => r[1])).filter((x) => G.indexOf(x[1]) < 0).map((x) => x[1]) }; });
  check('副圖「量價力道柱」改叫「萬紫千紅」（說明留一句它看的是量價）；教學、名詞解釋有寫新的分頁和每一顆', k1.lab === '萬紫千紅' && /^萬紫千紅/.test(k1.ttl) && /量價/.test(k1.ttl) && /量價/.test(k1.tip) && !k1.old && !k1.g.length && !k1.miss.length && k1.T.some((x) => /大主力/.test(x)), k1);
  const saved = await E(() => JSON.stringify(wl.data.conds)); await P.ctx.close();

  // ===== K. 手機「我的條件」同一份名單 =====
  {
    const Q = await open(browser, st, { phone: 'iPhone 13', conds: JSON.parse(saved) }), q = Q.page;
    const m = await q.evaluate(async () => { for (let i = 0; i < 60 && !(typeof mShell !== 'undefined' && mShell && mShell.on); i++) await T_nap(100); mShell.tab = 'intel'; mShell.view = null; mRender(); document.querySelector('[data-mstk="tab:cond"]').click(); const body = () => document.getElementById('mBody'); const o = {}; for (const n of ['測試組合', '舊的']){ for (let i = 0; i < 100; i++){ const b = [...document.querySelectorAll('.m-cnd [data-mstk^="cndl:"]')].find((x) => x.textContent.includes(n)); if (b){ b.click(); if (PCF.d.now && BMF.data && LMP.data && BND.now && STK.a.chips) break; } await T_nap(100); } await T_nap(400); mRender(); o[n] = { rows: [...document.querySelectorAll('#mBody .m-st[data-mcode]')].map((x) => x.dataset.mcode).sort(), t: body().innerText.slice(0, 500), sw: body().scrollWidth - body().clientWidth }; } return o; });
    check('手機「我的條件」：同一組（有或、排除、技術篩選、量門檻）列出來的股票跟電腦一樣，上面看得到這些設定', eq(m['測試組合'].rows, i1.list) && i1.list.length > 0 && /或/.test(m['測試組合'].t) && /排除/.test(m['測試組合'].t) && /技術篩選/.test(m['測試組合'].t) && /800 張以上/.test(m['測試組合'].t) && m['測試組合'].sw <= 1, { m: m['測試組合'], w: i1.list });
    check('手機：舊格式那一組也跟電腦一樣', eq(m['舊的'].rows, i4.l) && i4.l.length > 0, { m: m['舊的'].rows, w: i4.l });
    if (SHOTS){ await q.evaluate(() => { mCnd.edit = false; mCndPick(condList().find((x) => x.n === '測試組合')); mRender(); }); await q.screenshot({ path: SHOTS + '/tabs-phone.png' }); await q.locator('[data-mstk="cnde"]').click(); await q.screenshot({ path: SHOTS + '/tabs-phone-edit.png' }); }
    await Q.ctx.close();
  }

  // ===== L. 後端還沒有這份資料 =====
  for (const mode of ['404', 'off', 'warming']){
    const s2 = { mode, errs: st.errs }, N = await open(browser, s2, { conds: [] });
    const n = await N.page.evaluate(async (mode) => { await Promise.race([T_ready(), T_nap(4000)]); for (let i = 0; i < 30 && !PCF.d.at; i++) await T_nap(100); spkRender(); const e = T_el('均線・多頭排列'), o = { b: e.querySelector('b').textContent, t: e.title, sea: ['海撈・身份4取3', '海撈・總訊號64取43'].map((x) => [T_n(x), T_el(x).title]), sea2: T_n('海撈・身份4取2'), big: T_n('大主力・主連3'), fi: T_n('外資買超') }; T_pick(['外資買超', '均線・多頭排列']); o.cnt = T_cnt(); o.l = document.getElementById('spkList').textContent; T_chg([...document.querySelectorAll('#spkSel select[data-spk-op]')][1], 'x'); o.x = T_cnt(); o.n = T_set('外資買超').length; T_tech('mau'); o.tech = document.querySelector('#sptTech').textContent; o.x2 = T_cnt(); return o; }, mode);
    if (mode === 'warming') check('後端還在準備：那些顆是「…」（還在讀），其他照常', n.b === '…' && +n.big > 0 && +n.fi > 0 && /讀取中/.test(n.cnt), n);
    else check('後端沒有這份資料（' + mode + '）：那些顆寫「—」、提示「後端還沒有這份資料」；其他的照常；設成排除就先不算；技術篩選先不篩', n.b === '—' && /後端還沒有這份資料/.test(n.t) && +n.big > 0 && +n.fi > 0 && /還沒有資料/.test(n.cnt) && /後端還沒有這份資料/.test(n.l) && n.x === n.n + ' 檔' && n.x2 === n.x && /先不篩/.test(n.tech) && n.sea.every((x) => x[0] === '—' && /湊不到/.test(x[1])) && /^\d+$/.test(n.sea2), n);
    await N.ctx.close();
  }

  // ===== M. 重算時間（2000 檔）=====
  {
    const big = Array.from({ length: 2000 }, (_, i) => String(91001 + i)), s3 = { errs: st.errs }, T = await open(browser, s3, { w0: world(big, DATE, 5), w1: world(big, PREV, 6), conds: [] }), t = T.page;
    await t.evaluate(async () => { await T_ready(); T_pick(['外資買超', '大主力・25取13']); T_tab('main'); await T_nap(300); });
    const ms = async (f, n) => { const a = []; for (let i = 0; i < n; i++){ const x = process.hrtime.bigint(); await t.evaluate(f); a.push(Number(process.hrtime.bigint() - x) / 1e6); } a.sort((p, q) => p - q); return a[Math.floor(a.length / 2)]; };   // 頁面裡的時鐘是假的：從外面量，扣掉來回
    const idle = await ms('1', 15), render = await ms(() => { spkRender(); }, 25) - idle, same = await t.evaluate(() => { const a = SPK.P.N; spkRender(); return a === SPK.P.N; });
    const cold = await ms(() => { SPT_MEMO.clear(); [PCF.d, PCF.w, PCF.m].forEach((F) => { if (F.now) F.now.ms = Object.create(null); }); spkRender(); }, 7) - idle;
    const once = await t.evaluate(() => { const a = SPK.P.N; BMF.data = Object.assign({}, BMF.data); spkRender(); const b = SPK.P.N; spkRender(); return [a !== b, b === SPK.P.N]; });
    console.log('        2000 檔：平常每一輪 ' + render.toFixed(1) + ' 毫秒、全部從頭算 ' + cold.toFixed(1) + ' 毫秒');
    check('重算時間：2000 檔、資料沒變的那一輪（含畫面）40 毫秒內；交叉排行只在資料換了才重算一次', render < 40 && cold < 400 && same && once[0] && once[1], { render, cold, same, once });
    await T.ctx.close();
  }
  check('沒有網頁錯誤', !st.errs.length, st.errs);
  await browser.close();
  const bad = results.filter((x) => !x).length;
  console.log('\n' + (bad ? bad + ' 項沒過' : '全部通過') + '（' + results.length + ' 項，' + Math.round((Date.now() - t00) / 1000) + ' 秒）');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
