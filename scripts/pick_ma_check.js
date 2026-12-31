// 選股頁（/pick）「指標」「均線」分頁補齊＋籌碼篩選 本機檢查（2026-12-27）。約 40 秒。
// 載入 src/index.js 產生的網頁，用 Playwright 當成正式站打開；資料全部是這支自己編的（代號 91xx、92xx；重算時間那一段用 5 碼的假代號 2000 檔）。
// 檢查：大龍門、黃布林、三布林、黃妖、魚魚、淡紫、4 樓梯呈多各顆用對後端的 key；換參數的條件（EMA、期布林、轉換線）每一種參數都跟另外寫的一份算法一樣；
//   /api/pick-ma 開「均線」那一頁才去問、只問一次；下拉換參數；參數跟著條件存進「我的條件」、手機沒開過均線那一頁也列得出一樣的名單；
//   四項的小圓點；籌碼篩選跟技術篩選同時套；前一天、週線；後端沒有這份（404）；三種寬度；重算時間。
// 跑法：node build/assemble.js && node scripts/pick_ma_check.js      要留截圖：SHOTS=/某個資料夾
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
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)), r6 = (x) => Number(x.toPrecision(6));
const BM_COLS = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'];
const LAMP_F = ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], BAND_F = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'];
const EMN = [5, 10, 20, 50, 60, 120, 240], BBN = [20, 50, 60, 120, 240], BBK = [1, 1.5, 2, 2.5, 3];
const FIELDS = ['c', 'c1', ...EMN.flatMap((n) => ['e' + n, 'e' + n + '_1']), ...BBN.flatMap((n) => ['m' + n, 'm' + n + '_1', 's' + n, 's' + n + '_1']), 't9', 't9_1', 'k26', 'k26_1', 'v', 'v20'];
// 這幾顆和後端 key 的對照（名稱是「我的條件」存的鑰匙，不可以改）：[分頁, 名稱, key]
const NEW = { b: [['ind', '指標・剛剛大龍門', 'gate_new_u'], ['ind', '指標・剛剛大龍門3根內', 'gate_new3_u'], ['ind', '指標・目前大龍門', 'gate_on_u'], ['ind', '指標・空方大龍門剛剛消失', 'gate_gone_u'], ['ind', '指標・空方大龍門3根內消失', 'gate_gone3_u'], ['ind', '指標・首4天燈接大龍門差0根內', 'gate_lamp_u'],
  ['ind', '指標・目前黃布林', 'yb_on_u'], ['ind', '指標・剛剛黃布林', 'yb_new_u'], ['ind', '指標・三布林開花', 'bl3_open_u'], ['ind', '指標・剛三布林開花', 'bl3_new_u'], ['ind', '指標・三布林開花3根內', 'bl3_new3_u'], ['ind', '指標・黃妖', 'yy_on_u'], ['ind', '指標・魚魚', 'fish_on_u'], ['ind', '指標・九尾狐＋黃布林', 'fox_bl_u'], ['ind', '指標・九尾狐或黃布林', 'fox_or_bl_u'],
  ['ind', '指標・連4根天燈（淡紫）', 'purple_u'], ['ind', '指標・剛剛4樓梯呈多', 'stair4_new_u'], ['ind', '指標・目前4樓梯呈多', 'lamp_stair_u'], ['ma', '均線・2線貼合2雲帶上彎', 'cloud2_touch_u'], ['ma', '均線・目前2雲帶上彎', 'cloud2_on_u'], ['ma', '均線・剛剛2雲帶上彎', 'cloud2_new_u'], ['ma', '均線・轉換線高於樞紐線', 'conv_on_u'], ['ma', '均線・剛剛轉換線高於樞紐線', 'conv_new_u'], ['ma', '均線・乖離均線4取4', 'quad4_u']],
s: [['ind', '指標・剛剛空方大龍門', 'gate_new_d'], ['ind', '指標・剛剛空方大龍門3根內', 'gate_new3_d'], ['ind', '指標・目前空方大龍門', 'gate_on_d'], ['ind', '指標・大龍門剛剛消失', 'gate_gone_d'], ['ind', '指標・大龍門3根內消失', 'gate_gone3_d'], ['ind', '指標・首4地燈接空方大龍門差0根內', 'gate_lamp_d'],
  ['ind', '指標・空方黃妖', 'yy_on_d'], ['ind', '指標・空方魚魚', 'fish_on_d'], ['ind', '指標・連4根地燈（淡紫）', 'purple_d'], ['ind', '指標・剛剛4樓梯呈空', 'stair4_new_d'], ['ind', '指標・目前4樓梯呈空', 'lamp_stair_d'],
  ['ma', '均線・2線貼合2雲帶下彎', 'cloud2_touch_d'], ['ma', '均線・目前2雲帶下彎', 'cloud2_on_d'], ['ma', '均線・剛剛2雲帶下彎', 'cloud2_new_d'], ['ma', '均線・轉換線低於樞紐線', 'conv_on_d'], ['ma', '均線・剛剛轉換線低於樞紐線', 'conv_new_d'], ['ma', '均線・空方乖離均線4取4', 'quad4_d']] };
const KEYS = [...new Set(NEW.b.concat(NEW.s).map((x) => x[2].slice(0, -2)))].concat(['gate_lamp3', 'quad2', 'quad3', 'ma_order', 'ma_on20', 'k_long', 'fox', 'in_all', 'in_ft', 'fi_3', 'ti_3', 'v_boom', 'sup_turn', 'kd_x']);
function world(codes, date, salt){
  seed = salt; const nm = (c) => '測試' + c, bm = {}, lamp = [], band = [], cs = {}, bc = {};
  codes.forEach((c, i) => {
    const s = rnd() < 0.5 ? 1 : -1, d1 = s * ri(1, 900), v = ri(300, 9000), px = ri(20, 400), full = [0, 1, 2, 3].map(() => (rnd() < 0.8 ? s : -s) * ri(1, 30));
    bm[c] = [nm(c), s * ri(1, 12), d1, d1 * ri(1, 5), d1 * ri(2, 9), d1 * ri(3, 16), d1 * px / 10, d1 * px, d1 * px * 2, v, v * 5, v * 10, v * 20, v, ri(3e4, 9e5), px, ri(-90, 90) / 10];
    lamp.push([c, nm(c), px, 1, i % 5 === 2 ? 300 : 800, s * ri(0, 4), 0, 0, [0, 0, 0, 0, 0], full, v]);
    band.push([c, nm(c), px, ri(-90, 90) / 10, v, v, 1, ri(-120, 120) / 10, 0, 0.5, 20, 1, 0, 5, 1, v, 1]);
    cs[c] = { name: nm(c), group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: 0, trust: 0, dealer: 0, total: 0, retail: 0 }, close: px, prevClose: px - 1, changePct: 1, volume: v, foreign: ri(-900, 900), trust: ri(-300, 300), dealer: 0, total: 0, retail: 0, mf: { net: 1, pct: 1 } };
    bc[c] = [1, 1, 1, 1, 1];
  });
  const pc = (tf) => { seed = salt * 13 + tf.charCodeAt(0); const conds = {}, quad = { bits: ['黃布林', '九尾狐', '二線貼合', '均線雙助漲'], u: [], d: [] };
    KEYS.forEach((k) => ['_u', '_d'].forEach((e) => { if (/^quad/.test(k) || (tf !== 'd' && /^(in_|fi_|ti_|v_|sup)/.test(k))) return; const a = []; codes.forEach((c, i) => { if (rnd() < 0.3) a.push(i); }); conds[k + e] = a; }));
    ['u', 'd'].forEach((e) => { codes.forEach((c, i) => { const m = rnd() < 0.55 ? ri(1, 15) : 0; if (m) quad[e].push([i, m]); }); [2, 3, 4].forEach((n) => { conds['quad' + n + '_' + e] = quad[e].filter((x) => x[1].toString(2).split('1').length - 1 >= n).map((x) => x[0]); }); });
    return { status: 'ok', v: 1, date, tf, complete: true, sig: 'x', asOf: { price: date, inst: date, margin: date, lend: date, holder: date, hedge: date }, codes, conds, none: {}, quad }; };
  const ma = (tf) => { seed = salt * 17 + tf.charCodeAt(0); const rows = codes.map((c, i) => { const p = ri(20, 900), near = () => r6(p * (1 + ri(-60, 60) / 1000)), o = {}; FIELDS.forEach((f) => { o[f] = /^s\d/.test(f) ? r6(p * ri(0, 40) / 1000) : near(); });
      if (i % 9 === 0){ o.e50 = o.e10; o.e50_1 = o.e10_1; o.e5 = o.c; o.t9 = o.c; }   // 一樣高的不算高於
      if (i % 9 === 1) ['e10_1', 'e50_1'].forEach((f) => { o[f] = r6(p); });                 // 昨天一樣高、今天分開＝剛剛穿過去
      if (i % 13 === 3) ['e240', 'e240_1', 'm240', 'm240_1', 's240', 's240_1'].forEach((f) => { o[f] = null; });   // 上市不久：根數不夠
      if (i % 13 === 5) ['e240_1', 'm240_1', 's240_1'].forEach((f) => { o[f] = null; });
      return FIELDS.map((f) => o[f]); });
    if (tf === 'm') rows.forEach((r, i) => FIELDS.forEach((f, k) => { if (/240/.test(f) || (/120/.test(f) && i % 10)) r[k] = null; }));   // 月線：沒有一檔有 240 根；有 120 根的只有一成
    return { status: 'ok', v: 1, date, tf, complete: true, sig: 'x', note: '', fields: FIELDS, codes, rows }; };
  return { codes, date, bm: { status: 'ok', date, updated: date + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: BM_COLS, rows: bm }, lamp: { status: 'ok', date, complete: true, windows: [13, 21, 34, 55], fields: LAMP_F, rows: lamp }, band: { status: 'ok', date, live: false, session: false, asOf: null, fields: BAND_F, rows: band },
    chips: { status: 'ok', date, dates: [DATE, PREV], institutionalDates: [DATE, PREV], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: cs }, bc: { status: 'ok', date, late: 0, cols: ['streak', 'c1', 'c5', 'c10', 'c20'], rows: bc }, pc: { d: pc('d'), w: pc('w'), m: pc('m') }, ma: { d: ma('d'), w: ma('w'), m: ma('m') } };
}
const CODES = Array.from({ length: 90 }, (_, i) => String(9101 + i)).concat(Array.from({ length: 60 }, (_, i) => String(9201 + i)));
const W0 = world(CODES, DATE, 41), W1 = world(CODES, PREV, 42);
const thick = (W) => { const V = new Map(W.lamp.rows.map((r) => [r[0], r[10]])); return (c) => V.get(c) >= 500; };   // 技術那五頁內定只算當日量 500 張以上（2026-12-30）
const pcRaw = (W, tf, k) => W.pc[tf].conds[k].map((i) => W.codes[i]).sort();   // 籌碼的不看量門檻
const pcOf = (W, tf, k) => W.pc[tf].conds[k].map((i) => W.codes[i]).filter(thick(W)).sort();
// ---- 另外寫的一份算法：一檔一檔、用物件、差多少看相對值 → { 名稱: [代號] } ----
function wantAll(W, tf){
  const T = W.ma[tf], big = thick(W), objs = T.rows.map((r, i) => Object.assign({ code: T.codes[i] }, Object.fromEntries(T.fields.map((f, k) => [f, r[k]])))), out = {}, pre = { d: '', w: '週・', m: '月・' }[tf], up = (a, b) => (a - b) / Math.abs(b) > 1e-9, need = (o, fs) => fs.every((f) => o[f] !== null);
  const put = (n, fs, f) => { const h = objs.filter((o) => need(o, fs)); out[pre + '均線・' + n] = h.length >= objs.length / 5 ? h.filter(f).map((o) => o.code).filter(big).sort() : '沒有'; };
  EMN.forEach((a) => EMN.forEach((b) => { if (a === b) return; const A = 'e' + a, B = 'e' + b;
    put('EMA' + a + '高於EMA' + b, [A, B], (o) => up(o[A], o[B])); put('EMA' + a + '低於EMA' + b, [A, B], (o) => up(o[B], o[A]));
    put('剛剛EMA' + a + '高於EMA' + b, [A, B, A + '_1', B + '_1'], (o) => up(o[A], o[B]) && !up(o[A + '_1'], o[B + '_1'])); put('剛剛EMA' + a + '低於EMA' + b, [A, B, A + '_1', B + '_1'], (o) => up(o[B], o[A]) && !up(o[B + '_1'], o[A + '_1']));
    EMN.forEach((c) => { if (c === a || c === b) return; const C = 'e' + c; put('EMA' + a + '高於' + b + '高於' + c, [A, B, C], (o) => up(o[A], o[B]) && up(o[B], o[C])); put('EMA' + a + '低於' + b + '低於' + c, [A, B, C], (o) => up(o[C], o[B]) && up(o[B], o[A])); }); }));
  EMN.map((n) => ['EMA' + n, 'e' + n]).concat([['轉換線（9）', 't9']]).forEach(([n, k]) => { put('收盤高於' + n, ['c', k], (o) => up(o.c, o[k])); put('收盤低於' + n, ['c', k], (o) => up(o[k], o.c)); const f = ['c', 'c1', k, k + '_1']; const P = k + '_1', st = k === 't9'; put('收盤突破' + n, f, (o) => up(o.c, o[k]) && (st ? up(o[P], o.c1) : !up(o.c1, o[P]))); put('收盤跌破' + n, f, (o) => up(o[k], o.c) && (st ? up(o.c1, o[P]) : !up(o[P], o.c1))); });   // 轉換線：前一根要真的在另一邊
  BBN.forEach((n) => BBK.forEach((q) => { const L = (o, s, e) => o['m' + n + e] + s * q * o['s' + n + e], f = ['c', 'm' + n, 's' + n], f2 = f.concat(['c1', 'm' + n + '_1', 's' + n + '_1']);
    put('收盤高於' + n + '期布林' + q + '倍上軌', f, (o) => up(o.c, L(o, 1, ''))); put('收盤低於' + n + '期布林' + q + '倍下軌', f, (o) => up(L(o, -1, ''), o.c));
    put('收盤突破' + n + '期布林' + q + '倍上軌', f2, (o) => up(o.c, L(o, 1, '')) && !up(o.c1, L(o, 1, '_1'))); put('收盤跌破' + n + '期布林' + q + '倍下軌', f2, (o) => up(L(o, -1, ''), o.c) && !up(L(o, -1, '_1'), o.c1)); }));
  return out;
}
let html = '';
async function open(browser, st, o){
  o = o || {}; const A = o.w0 || W0, B = o.w1 || W1;
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1536, height: 900 }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.phone ? devices[o.phone] : {}));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('seed')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('seed', '1'); } catch (_){} }, Object.assign({ chipAsof: 'day', watchData: JSON.stringify({ data: { groups: [], settings: {}, conds: o.conds || [] }, version: 0 }), condsIn: '1' }, o.ls || {}));
  await ctx.clock.install({ time: new Date('2026-12-17T14:30:00Z') });
  const J = (r, j, s) => r.fulfill({ status: s || 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(j) }), q = (r) => new URL(r.request().url()).searchParams;
  await ctx.route('**/*', (r) => (r.request().url().startsWith(O) ? r.fallback() : r.fulfill({ status: 204, body: '' })));
  await ctx.route((u) => u.origin === O && !u.pathname.startsWith('/api/'), (r) => { const u = new URL(r.request().url()); return u.pathname === '/' || u.pathname === '/pick' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: /embed=chart/.test(u.search) ? '<!doctype html><title>圖</title>' : html }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route((u) => u.origin === O && u.pathname.startsWith('/api/'), (r) => J(r, {}));
  const day = (r) => { const p = q(r); return p.get('date') === PREV || p.get('day') === 'prev' ? B : A; };
  for (const [u, k] of [['chips-daily', 'chips'], ['broker-main', 'bm'], ['broker-count', 'bc'], ['lamp4', 'lamp'], ['band-board', 'band']]) await ctx.route('**/api/' + u + '**', (r) => J(r, day(r)[k]));
  await ctx.route('**/api/stock-models**', (r) => J(r, { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [{ key: 't1', name: '測試模型', cat: 'chip', side: 'long', recent: [], picks: [{ code: CODES[2], name: '測試', close: 30, pct: 1 }] }] }));
  await ctx.route('**/api/pick-conds**', (r) => (st.old ? J(r, Object.assign({}, day(r).pc[q(r).get('tf') || 'd'], { quad: undefined, conds: { ma_order_u: [1, 2] } })) : J(r, day(r).pc[q(r).get('tf') || 'd'])));
  await ctx.route('**/api/pick-ma**', (r) => { const p = q(r), tf = p.get('tf') || 'd'; (st.pm = st.pm || []).push((p.get('date') || '') + ':' + tf); return st.mode === '404' ? J(r, { detail: 'Not Found' }, 404) : J(r, day(r).ma[tf]); });
  const page = await ctx.newPage(); page.on('pageerror', (e) => st.errs.push(String(e).slice(0, 300)));
  await page.goto(O + (o.phone ? '/' : '/pick'), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  await page.evaluate(() => {
    window.T_nap = (n) => new Promise((r) => setTimeout(r, n));
    window.T_ready = async () => { for (let i = 0; i < 150; i++){ if (SPK.P && STK.a.chips && BMF.data && LMP.data && BND.now && BCF.data && PCF.d.now) return true; await T_nap(100); } return false; };
    window.T_ma = async (tf, t) => { for (let i = 0; i < 60; i++){ const F = PMF[tf || 'd']; if (t ? F.past[t] || F.none[t] : F.now || F.off) break; await T_nap(100); } await T_nap(60); spkRender(); };
    window.T_tab = (k) => { document.querySelector('#sptTabs [data-spk-tab="' + k + '"]').click(); const z = k !== 'sts' && document.querySelector('[data-sts-off]'); if (z) z.click(); };   // 逐頁走一圈會經過「多方統計」，它會一直開著：換到別頁就按「關掉統計」，這裡查的是平常的名單（統計在 pick_stats_check.js）
    window.T_side = (s) => document.querySelector('[data-spk-side="' + s + '"]').click();
    window.T_el = (n) => [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === n) || null;
    window.T_fm = (k, i) => document.querySelectorAll('#sptBody select[data-spk-fm="' + k + '"]')[i || 0];
    window.T_pill = (k) => T_fm(k).closest('.spk-c');
    window.T_num = (e) => e.querySelector('b').textContent;
    window.T_set = (n) => { const o = SPK.P.by[n]; return !o ? null : o.no ? '沒有' : o.m ? [...o.m.keys()].map(String).sort() : '讀取中'; };
    window.T_list = () => spkIn(() => { const R = spkRows(SPK.side, SPK.P); return R.codes ? R.codes.slice().sort() : null; });
    window.T_chg = (el, v) => { el.value = String(v); el.dispatchEvent(new Event('change', { bubbles: true })); };
    window.T_clr = () => document.querySelector('[data-spk-clrall]').click();
    window.T_cnt = () => (document.querySelector('#spkSel .spk-cnt') || {}).textContent;
  });
  return { ctx, page, ev: (f, a) => page.evaluate(f, a) };
}

(async () => {
  html = await renderHome(); const browser = await chromium.launch(), st = { errs: [] }, t00 = Date.now();
  const A = await open(browser, st), ev = A.ev, pg = A.page;
  check('頁面開得起來、資料讀得到', await ev(() => T_ready()), st.errs);

  // ===== A. 後端算好的那些顆 =====
  await ev(() => T_nap(300)); const before = (st.pm || []).length;
  for (const s of ['b', 's']){
    const g = await ev(([s, N]) => { T_side(s); const o = { m: {}, on: {}, gl: {}, name: [] }; ['ind', 'ma'].forEach((k) => { T_tab(k); o.gl[k] = [...document.querySelectorAll('#sptBody .spk-gl')].map((x) => x.textContent); [...document.querySelectorAll('#sptBody [data-spk-c]')].forEach((x) => { o.on[x.dataset.spkC] = [k, T_num(x), x.title]; o.name.push(x.textContent); }); }); N.forEach((n) => { o.m[n] = T_set(n); }); return o; }, [s, NEW[s].map((x) => x[1])]);
    const bad = NEW[s].filter((x) => !eq(g.m[x[1]], pcOf(W0, 'd', x[2])) || !g.on[x[1]] || g.on[x[1]][0] !== x[0] || +g.on[x[1]][1] !== pcOf(W0, 'd', x[2]).length || g.on[x[1]][2].length < 30);
    check((s === 'b' ? '多方' : '空方') + '：大龍門、布林、天燈、2雲帶、轉換線、4取4 在該在的那一頁，名單和檔數跟後端的 key 一樣，停上去有說明', !bad.length, bad.map((x) => [x[1], g.on[x[1]]]));
    if (s === 'b') check('「指標」前三排是大龍門、布林開花、天燈；「均線」前六排照順序', eq(g.gl.ind.slice(0, 3), ['大龍門', '布林開花', '天燈']) && eq(g.gl.ma.slice(0, 6), ['均線糾結', '均線助漲', '均線金叉', '均線趨勢', '均線突破', '均線與乖離']), g.gl);
    else check('空方那幾排的名稱也反過來：均線助跌、均線死叉、均線跌破、地燈', eq(g.gl.ma.slice(0, 6), ['均線糾結', '均線助跌', '均線死叉', '均線趨勢', '均線跌破', '均線與乖離']) && eq(g.gl.ind.slice(0, 3), ['大龍門', '布林開花', '地燈']), g.gl), check('黃布林只有多方：空方那一邊沒有這兩顆', !Object.keys(g.on).some((n) => /^指標・(目前|剛剛).*黃布林$/.test(n)), Object.keys(g.on).filter((n) => /黃布林/.test(n)));
  }
  await ev(async () => { T_side('b'); await T_ma('d'); });
  check('換參數的原料：開「均線」那一頁以前不問，開了才問、只問日線那一份', before === 0 && eq(st.pm, [':d']), { before, pm: st.pm });

  // ===== B. 每一種參數都跟另外寫的一份算法一樣 =====
  const all = wantAll(W0, 'd'), got = await ev((ns) => ns.map((n) => T_set(n)), Object.keys(all)), diff = Object.keys(all).filter((n, i) => !eq(got[i], all[n]));
  check('EMA 兩條、三條、收盤和 EMA、期布林、轉換線：' + Object.keys(all).length + ' 種參數（多空都有）跟另外寫的算法一檔不差；根數不夠的不算、一樣高的不算', Object.keys(all).length === 7 * 6 * 4 + 7 * 6 * 5 * 2 + 8 * 4 + 5 * 5 * 4 && !diff.length && Object.values(all).filter((x) => x.length > 0).length > 600, diff.slice(0, 5).map((n) => [n, all[n].length, got[Object.keys(all).indexOf(n)] && got[Object.keys(all).indexOf(n)].length]));
  const nm = Object.keys(all);
  check('名稱可以存：沒有 < > |、加上週・還在 40 個字以內、不會撞', nm.every((n) => !/[<>|]/.test(n) && n.length + 2 <= 40) && new Set(nm).size === nm.length, nm.filter((n) => n.length > 36));

  // ===== C. 畫面上的下拉 =====
  const c1 = await ev(async () => { T_clr(); const o = {}; T_tab('ma'); o.row = [...document.querySelectorAll('#sptBody select[data-spk-fm]')].map((x) => x.dataset.spkFm + x.dataset.i + '=' + x.value); o.txt = ['xo', 'tr', 'bo', 'ba', 'q4'].map((k) => [...T_pill(k).childNodes].filter((x) => x.tagName !== 'B').map((x) => (x.tagName === 'SELECT' ? x.value : x.textContent)).join('')); o.n0 = T_num(T_pill('xo'));
    T_fm('xo').click(); o.sel0 = SPK.sel.b.length; T_chg(T_fm('xo'), 20); o.sel1 = SPK.sel.b.length; o.n1 = T_num(T_pill('xo')); o.w1 = T_set('均線・EMA20高於EMA50').length; T_pill('xo').click(); o.sel2 = SPK.sel.b.slice(); o.l2 = T_list();
    T_chg(T_fm('xo', 1), 120); o.sel3 = SPK.sel.b.slice(); o.l3 = T_list(); T_chg(T_fm('xo'), 120); o.sel4 = SPK.sel.b.slice(); o.v4 = [T_fm('xo').value, T_fm('xo', 1).value]; T_chg(T_fm('xo'), 10); T_chg(T_fm('xo', 1), 50);
    T_pill('ba').click(); T_chg(T_fm('ba'), 20); T_chg(T_fm('ba', 1), 1.5); o.sel5 = SPK.sel.b.slice(); o.l5 = T_list(); T_chg(document.querySelectorAll('#spkSel select[data-spk-op]')[0], 'o'); T_chg(T_fm('xo', 1), 240); o.op = JSON.stringify(SPK.x.op.b); o.why = document.getElementById('sptWhy').textContent; o.tabN = document.querySelector('#sptTabs .on i').textContent; return o; });
  check('下拉的內定：EMA10＞EMA50、EMA50＞EMA120＞EMA240、突破 240 期布林 2 倍、＞240 期布林 3 倍、4取4', eq(c1.row, ['xo0=10', 'xo1=50', 'xn0=10', 'xn1=50', 'tr0=50', 'tr1=120', 'tr2=240', 'co0=5', 'ca0=5', 'bo0=240', 'bo1=2', 'ba0=240', 'ba1=3', 'q40=4']) && eq(c1.txt, ['目前 EMA10＞EMA50', 'EMA50＞EMA120＞EMA240', '收盤突破240期布林2倍上軌', '收盤＞240期布林3倍上軌', '乖離／均線 4取4以上']), { r: c1.row, t: c1.txt });
  check('點下拉不會把條件點起來；沒點的只換數字；點著的換參數，條件和名單一起換；兩格選一樣＝對調', c1.sel0 === 0 && c1.sel1 === 0 && +c1.n1 === c1.w1 && eq(c1.sel2, ['均線・EMA20高於EMA50']) && eq(c1.l2, all['均線・EMA20高於EMA50']) && eq(c1.sel3, ['均線・EMA20高於EMA120']) && eq(c1.l3, all['均線・EMA20高於EMA120']) && eq(c1.sel4, ['均線・EMA120高於EMA20']) && eq(c1.v4, ['120', '20']), c1);
  check('兩種一起點＝交集；改成「或」再換參數，「或」還在；頁名旁邊的數字算得到', eq(c1.sel5, ['均線・EMA10高於EMA50', '均線・收盤高於20期布林1.5倍上軌']) && eq(c1.l5, all['均線・EMA10高於EMA50'].filter((c) => all['均線・收盤高於20期布林1.5倍上軌'].includes(c))) && eq(JSON.parse(c1.op), { '均線・EMA10高於EMA240': 'o' }) && /10 根的指數均線（EMA）在 240 根/.test(c1.why) && c1.tabN === '2', { sel: c1.sel5, op: c1.op, why: c1.why, tabN: c1.tabN });
  await pg.reload({ waitUntil: 'domcontentloaded' });
  const c2 = await ev(async () => { for (let i = 0; i < 150 && !(SPK.P && SPK.tabs && PMF.d.now && PCF.d.now); i++) await new Promise((r) => setTimeout(r, 100)); spkRender(); return { sel: SPK.sel.b, v: [...document.querySelectorAll('#sptBody select[data-spk-fm]')].slice(0, 2).map((x) => x.value) }; });
  check('重新整理：條件、參數都還在', eq(c2.sel, ['均線・EMA10高於EMA240', '均線・收盤高於20期布林1.5倍上軌']) && eq(c2.v, ['10', '240']), c2);
  await A.ctx.close();
  const B = await open(browser, st), E = B.ev, pb = B.page; await E(() => T_ready());
  const c3 = await E(async () => { const o = {}; T_side('s'); T_clr(); T_side('b'); T_clr(); T_tab('ind'); o.a = [T_fm('gl').value, T_num(T_pill('gl')), T_set('指標・首4天燈接大龍門差0根內').length]; T_chg(T_fm('gl'), 3); o.b = [T_pill('gl').dataset.spkC, T_num(T_pill('gl'))]; T_pill('gl').click(); T_chg(T_fm('gl'), 0); o.c = SPK.sel.b.slice(); o.l = T_list(); T_side('s'); T_tab('ma'); await T_ma('d'); T_pill('co').click(); o.s = SPK.sel.s.slice(); o.sl = T_list(); o.st = T_pill('tr').textContent.replace(/[\d\s]+/g, ''); T_clr(); T_side('b'); T_clr(); return o; });
  check('首4天燈接大龍門差 0 或 3 根內：換的是後端的另一個 key；空方的字和名單都反過來', c3.a[0] === '0' && +c3.a[1] === c3.a[2] && eq(c3.b, ['指標・首4天燈接大龍門差3根內', String(pcOf(W0, 'd', 'gate_lamp3_u').length)]) && eq(c3.c, ['指標・首4天燈接大龍門差0根內']) && eq(c3.l, pcOf(W0, 'd', 'gate_lamp_u')) && eq(c3.s, ['均線・收盤跌破EMA5']) && eq(c3.sl, all['均線・收盤跌破EMA5']) && c3.st === 'EMA＜EMA＜EMA', c3);

  // ===== D. 週線、月線 =====
  const allW = wantAll(W0, 'w'), allM = wantAll(W0, 'm');
  const d1 = await E(async () => { const o = {}; T_tab('ma'); document.querySelector('[data-spk-tfall="w"]').click(); await T_ma('w'); T_pill('bo').click(); o.sel = SPK.sel.b.slice(); o.l = T_list(); o.tip = T_pill('bo').title; T_chg(document.querySelector('#spkSel select[data-spk-tfc]'), 'm'); await T_ma('m'); o.m = SPK.sel.b.slice(); o.mt = T_cnt(); o.list = document.getElementById('spkList').textContent; T_chg(document.querySelector('#spkSel select[data-spk-tfc]'), 'd'); o.d = T_list(); document.querySelector('[data-spk-tfall="d"]').click(); T_clr(); return o; });
  const mall = await E(async (ns) => ns.map((n) => T_set(n)), Object.keys(allM)), mbad = Object.keys(allM).filter((n, i) => !eq(mall[i], allM[n]));
  check('月線：每一種參數也跟另外寫的算法一樣；夠算的股票不到兩成的那幾種寫沒有資料，不會只列零星幾檔', !mbad.length && allM['月・均線・收盤高於EMA120'] === '沒有' && allM['月・均線・收盤高於EMA60'].length > 0, mbad.slice(0, 5));
  check('週線：用週線那一份算，② 裡可以換成月線、日線；月線沒有一檔有 240 根＝寫沒有資料和原因，不寫 0 檔', eq(d1.sel, ['週・均線・收盤突破240期布林2倍上軌']) && eq(d1.l, allW[d1.sel[0]]) && /週線圖/.test(d1.tip) && eq(d1.m, ['月・均線・收盤突破240期布林2倍上軌']) && allM[d1.m[0]] === '沒有' && /還沒有資料/.test(d1.mt) && /根數/.test(d1.list) && eq(d1.d, all['均線・收盤突破240期布林2倍上軌']) && st.pm.includes(':w') && st.pm.includes(':m'), { sel: d1.sel, m: d1.m, mt: d1.mt, list: d1.list.slice(0, 80), pm: st.pm });

  // ===== E. 四項的小圓點 =====
  const bits = (W, e) => new Map(W.pc.d.quad[e].map((x) => [W.codes[x[0]], x[1]]));
  for (const s of ['b', 's']){
    const e1 = await E(async (s) => { T_side(s); T_clr(); T_tab('ma'); const o = { no: document.querySelectorAll('#spkList .spt-q4').length }; T_chg(T_fm('q4'), 2); SPK.sortK = ''; T_pill('q4').click(); o.sel = SPK.sel[s].slice(); o.l = T_list(); o.dots = [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((r) => [r.dataset.spkCode, [...r.querySelectorAll('.spt-q4 i')].map((x) => (x.className ? 1 : 0)), r.querySelector('td.spt-q4').title]); document.querySelector('#spkList th[data-spk-sort="qd"]').click(); o.srt = [...document.querySelectorAll('#spkList td.spt-q4')].map((x) => x.querySelectorAll('i[class]').length); o.th = document.querySelector('#spkList th.spt-q4').title; o.tip = T_pill('q4').title; o.col = [document.querySelectorAll('#spkList thead th').length, document.querySelectorAll('#spkList tbody tr:first-child td').length];
      T_chg(document.querySelector('#spkSel select[data-spk-op]'), 'x'); o.ex = document.querySelectorAll('#spkList .spt-q4').length; T_chg(T_fm('q4'), 4); T_clr(); document.querySelector('#spkConds').scrollTop = 0; return o; }, s);
    const M = bits(W0, s === 'b' ? 'u' : 'd'), n1 = (m) => m.toString(2).split('1').length - 1, ok4 = thick(W0), w = [...M.keys()].filter((c) => ok4(c) && n1(M.get(c)) >= 2).sort(), N = s === 'b' ? ['黃布林', '九尾狐', '二線貼合', '均線雙助漲'] : ['黃布林反過來', '空方九尾狐', '二線貼合（往下彎）', '均線雙助跌'];
    const bad = e1.dots.filter(([c, d, t]) => !eq(d, [1, 2, 4, 8].map((k) => (M.get(c) & k ? 1 : 0))) || !eq(t, '成立 ' + n1(M.get(c)) + ' 項：' + N.filter((x, k) => M.get(c) & (1 << k)).join('、')));
    check((s === 'b' ? '多方' : '空方') + '「乖離／均線 4取2」：名單對、多一欄四個小圓點（亮的是哪幾項、停上去寫名字）；可以照項數排；沒點或設成排除就沒有這一欄', e1.no === 0 && eq(e1.sel, [s === 'b' ? '均線・乖離均線4取2' : '均線・空方乖離均線4取2']) && eq(e1.l, w) && w.length > 10 && !bad.length && e1.srt.every((x, i, a) => !i || a[i - 1] >= x) && e1.srt[0] === 4 && e1.ex === 0 && e1.col[0] === e1.col[1], { sel: e1.sel, bad: bad.slice(0, 3), srt: e1.srt.slice(0, 5), ex: e1.ex, col: e1.col });
    const e2 = await E(async (s) => { T_side(s); T_clr(); const nm = (k) => '均線・' + (s === 's' ? '空方' : '') + '乖離均線4取' + k, b = (k) => document.querySelector('#spkQr [data-spk-c="' + nm(k) + '"]'), o = { seen: [], n: [2, 3, 4].map((k) => +b(k).querySelector('b').textContent) };
      for (const t of SPT_TABS){ T_tab(t[0]); o.seen.push([4, 3, 2].every((k) => { const e = b(k); return e && e.getBoundingClientRect().height > 0; })); }
      T_tab('ma'); b(4).click(); o.s4 = [SPK.sel[s].slice(), T_list()]; T_chg(document.querySelector('#spkSel select[data-spk-op]'), 'x'); b(3).click(); o.s3 = [SPK.sel[s].slice(), Object.assign({}, SPK.x.op[s])]; b(3).click(); b(2).click(); o.s2 = [SPK.sel[s].slice(), b(2).classList.contains('on'), +T_fm('q4').value]; b(2).click(); o.end = SPK.sel[s].slice(); T_clr(); return o; }, s);
    const nm = (k) => '均線・' + (s === 's' ? '空方' : '') + '乖離均線4取' + k, W = (k) => [...M.keys()].filter((c) => ok4(c) && n1(M.get(c)) >= k).sort();
    check((s === 'b' ? '多方' : '空方') + '：最上面固定有 4取4、4取3、4取2 三顆，每一頁都看得到、數字對；點另一顆＝換掉（且／排除照舊），均線頁的下拉跟著', e2.seen.every(Boolean) && eq(e2.n, [2, 3, 4].map((k) => W(k).length)) && eq(e2.s4, [[nm(4)], W(4)]) && eq(e2.s3, [[nm(3)], { [nm(3)]: 'x' }]) && eq(e2.s2, [[nm(2)], true, 2]) && !e2.end.length, e2);
    if (s === 'b') check('說明把四項的規則寫清楚', ['黃布林', '九尾狐', '二線貼合', '均線雙助漲', '指數均線減簡單均線'].every((x) => e1.tip.includes(x)) && /均線雙助漲/.test(e1.th), e1.tip);
  }
  await E(() => T_side('b'));

  // ===== F. 籌碼篩選 =====
  const f1 = await E(async () => { const o = { bar: {}, bad: [] }; T_clr(); SPK.tabs.forEach((t) => { T_tab(t.k); o.bar[t.k] = document.querySelector('#sptTech .spt-tl').textContent; if (t.k === 'sts') o.sts = [...document.querySelectorAll('#sptTech .spt-tl')].map((x) => x.textContent); }); T_tab('ma'); o.opt = [...document.querySelectorAll('#sptTech [data-spk-chip] option')].map((x) => x.textContent); const N = '均線・多頭排列', S0 = T_set(N); T_el(N).click();
    T_chg(document.querySelector('#sptTech [data-spk-chip]'), 'ia'); const C = new Set(T_set('外部・三大法人同買')); o.l1 = T_list(); o.w1 = S0.filter((c) => C.has(c)); o.note1 = document.querySelector('#sptTech .spt-tn').textContent; T_tab('main'); o.other = document.querySelector('#sptTech').textContent; T_chg(document.querySelector('#sptTech [data-spk-tech]'), 'stu'); const T = new Set([...spkIn(() => sptTech()).set]); o.l2 = T_list(); o.w2 = o.w1.filter((c) => T.has(c)); o.note2 = document.querySelector('#sptTech .spt-tn').textContent;
    SPK.tabs.forEach((t) => { T_tab(t.k); [...document.querySelectorAll('#sptBody [data-spk-c]')].forEach((x) => { const c = SPK.P.by[x.dataset.spkC]; if (!c.no && c.m && +T_num(x) !== [...c.m.keys()].filter((q) => C.has(q) && T.has(q)).length) o.bad.push(x.dataset.spkC); }); });
    o.tags = [...document.querySelectorAll('#spkSel .spk-tag.ic .tn')].map((x) => x.textContent); o.selN = SPK.sel.b.length; o.sv = JSON.parse(localStorage.getItem('spkPrefs')).x; document.querySelector('#spkSel [data-spk-techx]').click(); o.l3 = T_list(); o.t3 = [SPK.x.tech, SPK.x.chip]; document.querySelector('#sptBody'); T_el(N) ? 0 : T_tab('ma'); T_el(N).click(); o.only = T_list(); o.want = [...C].sort(); document.querySelector('#spkSel [data-spk-chipx]').click(); o.t4 = SPK.x.chip;
    T_chg(document.querySelector('#sptTech [data-spk-chip]'), 'f3'); T_side('s'); T_tab('k'); o.s = [document.querySelector('#sptTech [data-spk-chip]').selectedOptions[0].textContent, [...spkIn(() => sptChip(SPK.P, 's')).set].sort()]; T_side('b'); document.querySelector('[data-spk-clear]').click(); o.clr = SPK.x.chip; return o; });
  const chipTabs = ['pv', 'ind', 'ma', 'k', 'pw'];
  check('量價、指標、均線、K線、萬紫千紅那五頁上面是「籌碼篩選」，其他頁是「技術篩選」（最前面的多方統計兩個都有）；選項有主力集中度、連三買、法人同買、總訊號', Object.keys(f1.bar).length === 15 && f1.sts.join() === '技術篩選,籌碼篩選' && Object.entries(f1.bar).every(([k, v]) => v === (chipTabs.includes(k) ? '籌碼篩選' : '技術篩選')) && ['不篩選', '主力集中度10%以上', '主力連三買', '外資連三買', '投信連三買', '三大法人同買', '總訊號64取32'].every((x) => f1.opt.includes(x)), { bar: f1.bar, sts: f1.sts, opt: f1.opt });
  check('籌碼篩選：名單＝交集；切到籌碼那幾頁再選技術篩選，兩個同時套；每一頁每一顆的數字都是同時符合的', eq(f1.l1, f1.w1) && f1.w1.length > 3 && eq(f1.l2, f1.w2) && f1.w2.length > 0 && f1.w2.length < f1.w1.length && !f1.bad.length && f1.selN === 1 && /同時符合「三大法人同買」的檔數/.test(f1.note1) && /三大法人同買/.test(f1.other) && /4樓梯呈多方」「三大法人同買/.test(f1.note2), { l1: f1.l1.length, w1: f1.w1.length, l2: f1.l2.length, w2: f1.w2.length, bad: f1.bad.slice(0, 5), n: [f1.note1, f1.note2, f1.other] });
  check('② 條件組合看得到兩個篩選，按 × 各自拿掉；沒點條件＝列整個範圍；有記住；「清除」會一起拿掉', eq(f1.tags, ['技術篩選：4樓梯呈多方', '籌碼篩選：三大法人同買']) && f1.sv.tech === 'stu' && f1.sv.chip === 'ia' && eq(f1.t3, ['', 'ia']) && eq(f1.l3, f1.w1) && eq(f1.only, f1.want) && f1.t4 === '' && f1.clr === '', { tags: f1.tags, t3: f1.t3, t4: f1.t4, clr: f1.clr, only: f1.only && f1.only.length, want: f1.want.length });
  check('切到空方：字換成連三賣，用的也是空方那一條', f1.s[0] === '外資連三賣' && eq(f1.s[1], pcRaw(W0, 'd', 'fi_3_d')), f1.s[0]);

  // ===== G. 我的條件：參數、籌碼篩選一起存；手機沒開過均線那一頁也要一樣 =====
  pb.on('dialog', (d) => d.accept('參數組合'));
  const g1 = await E(async () => { T_clr(); T_tab('ma'); T_chg(T_fm('tr'), 20); T_chg(T_fm('tr', 1), 60); T_pill('tr').click(); T_chg(T_fm('ba'), 50); T_chg(T_fm('ba', 1), 1); T_pill('ba').click(); T_el('均線・收盤高於轉換線（9）').click(); const op = (i, v) => T_chg(document.querySelectorAll('#spkSel select[data-spk-op]')[i], v); op(1, 'o'); op(2, 'o'); T_chg(document.querySelector('#sptTech [data-spk-chip]'), 'cc'); return { sel: SPK.sel.b.slice(), l: T_list() }; });
  await pb.locator('#spkSel [data-spk-save]').click(); await pb.waitForTimeout(200);
  const chipCc = new Set(CODES.filter((c) => { const r = W0.bm.rows[c], g = (k) => r[BM_COLS.indexOf(k)]; return [5, 10, 20].some((n) => g('d' + n) / g('v' + n) * 100 > 10); })), gw = all['均線・EMA20高於60高於240'].filter((c) => chipCc.has(c) && (all['均線・收盤高於50期布林1倍上軌'].includes(c) || all['均線・收盤高於轉換線（9）'].includes(c)));
  const g2 = await E(async () => { const o = { c: condList()[0].c, words: condWords(condList()[0].c, 'b') }; T_clr(); T_tab('main'); document.querySelector('#spkAct [data-spk-menu]').click(); document.querySelector('#spkMenu [data-spk-load]').click(); o.sel = SPK.sel.b.slice(); o.chip = SPK.x.chip; o.l = T_list(); T_tab('ma'); o.v = [...document.querySelectorAll('#sptBody select[data-spk-fm="tr"]')].map((x) => x.value); condPut('b', '舊名字', ['指標・九尾狐＋布林開花', '週・均線・收盤高於EMA60']); return o; });
  check('存成我的條件：參數在名稱裡、籌碼篩選一起存；叫回來條件、下拉、名單都一樣；最多 8 個字串、每個 40 字以內', eq(g1.sel, ['均線・EMA20高於60高於240', '均線・收盤高於50期布林1倍上軌', '均線・收盤高於轉換線（9）']) && eq(g1.l, gw) && gw.length > 0 && eq(srt(g2.sel), srt(g1.sel)) && g2.chip === 'cc' && eq(g2.l, g1.l) && eq(g2.v, ['20', '60', '240']) && g2.c.length <= 8 && g2.c.every((x) => x.length <= 40) && /=c:cc/.test(g2.c.map((x) => x.replace(/^新版設定\d：/, '')).join('')) && g2.words.includes('籌碼篩選 主力集中度10%以上'), { g1, g2, gw });
  const g3 = await E(() => { const o = condUnpack(condList().find((x) => x.n === '舊名字').c, 'b'); return [o.sel, sptRen('空方九尾狐或布林'), sptRen('指標・九尾狐或黃布林')]; });
  check('改過名字的那兩條：以前存的照新名字找得到', eq(g3, [['指標・九尾狐＋黃布林', '週・均線・收盤高於EMA60'], '空方九尾狐或黃布林', '指標・九尾狐或黃布林']), g3);
  const saved = await E(() => JSON.stringify(wl.data.conds));

  // ===== H. 前一天 =====
  const h1 = await E(async (P) => { T_clr(); T_tab('ma'); T_pill('ca').click(); const n = SPK.sel.b[0]; document.querySelector('#spkOpts [data-spk-asof="prev"]').click(); for (let i = 0; i < 80 && !(PMF.d.past[P] && SPK.P.by[n].m && BMP.data); i++) await T_nap(100); await T_nap(150); spkRender(); const o = { n, l: T_list(), tip: T_pill('ca').title }; document.querySelector('#spkOpts [data-spk-asof="day"]').click(); await T_nap(80); o.back = T_list(); T_clr(); return o; }, PREV);
  check('切前一天：問的是那一天的原料，名單用那一天的算；切回來一樣', st.pm.includes(PREV + ':d') && eq(h1.l, wantAll(W1, 'd')[h1.n]) && /12\/16/.test(h1.tip) && eq(h1.back, all[h1.n]), { n: h1.n, l: h1.l && h1.l.length, pm: st.pm });

  // ===== I. 快選四顆、教學、名詞解釋 =====
  const i1 = await E(() => { const G = JSON.stringify(GUIDE_MORE) + JSON.stringify(guideTermsAll()), V = new Map([...LMP.data.rows].map(([c, r]) => [c, r.v20])); return { thin: ['首次4天燈', '有天燈（1盞↑）'].map((n) => [...SPK.P.by[n].m.keys()].filter((c) => V.get(c) < 500).length), n: SPK.P.by['有天燈（1盞↑）'].m.size, tip: SPK.P.by['首次4天燈'].tip, miss: ['大龍門', '黃布林', '三布林開花', '黃妖', '魚魚', '淡紫', '2線貼合2雲帶上彎', '籌碼篩選', '期布林', '指數均線', '轉換線', '乖離／均線', '近似'].filter((x) => !G.includes(x)), name: guideTermsAll().map((x) => x[0]) }; });
  check('快選「首次4天燈」「天燈（寬鬆）」：20 日均量不到 500 張的不列，提示有寫', eq(i1.thin, [0, 0]) && i1.n > 0 && /20 日均量 500 張以上/.test(i1.tip), i1);
  check('新手教學、名詞解釋有寫這次加的', !i1.miss.length && i1.name.includes('選股頁・籌碼篩選') && i1.name.includes('選股頁・均線（可以換參數的）'), i1);

  // ===== J. 三種寬度 =====
  const wide = [];
  for (const [w, h] of [[1366, 768], [1536, 864], [1920, 1080]]){
    await pb.setViewportSize({ width: w, height: h }); await pb.waitForTimeout(120);
    wide.push(...await E(async (w) => { const bad = []; for (const s of ['b', 's']){ T_side(s); T_clr(); for (const k of ['ind', 'ma']){ T_tab(k); if (k === 'ma'){ T_chg(T_fm('q4'), 2); T_pill('q4').click(); T_chg(document.querySelector('#sptTech [data-spk-chip]'), 'cc'); }
        const box = document.getElementById('spkConds'), R = box.getBoundingClientRect(); if (box.scrollWidth > box.clientWidth + 1) bad.push([w, s, k, '左右捲']); [...box.querySelectorAll('.spk-c')].forEach((x) => { const q = x.getBoundingClientRect(); if (q.right > R.right + 1 || q.height > 34 || x.scrollWidth > x.clientWidth + 2) bad.push([w, s, k, x.textContent.slice(0, 20), q.height]); });
        const t = document.querySelector('#spkList td.spt-q4'); if (k === 'ma' && (!t || new Set([...t.querySelectorAll('i')].map((x) => Math.round(x.getBoundingClientRect().top))).size !== 1)) bad.push([w, s, '四個點折行']); } } T_side('b'); return bad; }, w));
    if (SHOTS) await pb.screenshot({ path: SHOTS + '/ma-' + w + '.png' });
  }
  check('1366、1536、1920：「指標」「均線」兩頁多方空方，按鈕不折行、不超出，四個點排成一排', !wide.length, wide.slice(0, 10));
  await B.ctx.close();

  // ===== K. 手機 =====
  {
    const s2 = { errs: st.errs }, Q = await open(browser, s2, { phone: 'iPhone 13', conds: JSON.parse(saved) });
    const m = await Q.ev(async () => { for (let i = 0; i < 60 && !(typeof mShell !== 'undefined' && mShell && mShell.on); i++) await T_nap(100); mShell.tab = 'intel'; mShell.view = null; mRender(); document.querySelector('[data-mstk="tab:cond"]').click(); const o = {}; for (const n of ['參數組合', '舊名字']){ for (let i = 0; i < 120; i++){ const b = [...document.querySelectorAll('.m-cnd [data-mstk^="cndl:"]')].find((x) => x.textContent.includes(n)); if (b) b.click(); if (b && /\d+ 檔/.test((document.querySelector('.m-sth') || {}).textContent || '')) break; await T_nap(150); } await T_nap(300); mRender(); o[n] = { rows: [...document.querySelectorAll('#mBody .m-st[data-mcode]')].map((x) => x.dataset.mcode).sort(), t: document.getElementById('mBody').innerText.slice(0, 400), sw: document.getElementById('mBody').scrollWidth - document.getElementById('mBody').clientWidth }; }
      [...document.querySelectorAll('.m-cnd [data-mstk^="cndl:"]')].find((x) => x.textContent.includes('參數組合')).click(); document.querySelector('[data-mstk="cnde"]').click(); const x = document.querySelector('[data-mstk="cndp"]'); o.x = !!x; if (x) x.click(); o.chip = mCnd.x.chip; return o; });
    const w2 = pcOf(W0, 'd', 'fox_bl_u').filter((c) => allW['週・均線・收盤高於EMA60'].includes(c));
    check('手機「我的條件」：沒開過均線那一頁，帶參數、帶籌碼篩選的那一組列出來跟電腦一樣，看得到也拿得掉篩選；只問用得到的那幾份', eq(m['參數組合'].rows, gw) && /籌碼篩選：主力集中度10%以上/.test(m['參數組合'].t) && m['參數組合'].sw <= 1 && m.x && m.chip === '' && !s2.pm.includes(':m') && s2.pm.includes(':d'), { rows: m['參數組合'].rows.length, w: gw.length, t: m['參數組合'].t, pm: s2.pm, x: m.x });
    check('手機：週線的參數、改過名字的條件也一樣', eq(m['舊名字'].rows, w2) && w2.length > 0 && s2.pm.includes(':w'), { rows: m['舊名字'].rows, w2, pm: s2.pm });
    if (SHOTS) await Q.page.screenshot({ path: SHOTS + '/ma-phone.png' });
    await Q.ctx.close();
  }

  // ===== L. 後端還沒有這份資料 =====
  {
    const s3 = { errs: st.errs, mode: '404', old: true }, N = await open(browser, s3);
    const n = await N.ev(async () => { await T_ready(); T_tab('ma'); await T_ma('d'); const o = { xo: [T_num(T_pill('xo')), T_pill('xo').title], q4: T_num(T_pill('q4')), ord: T_num(T_el('均線・多頭排列')) }; T_pill('xo').click(); o.cnt = T_cnt(); o.l = document.getElementById('spkList').textContent; T_tab('ind'); o.g = [T_num(T_el('指標・目前大龍門')), T_el('指標・目前大龍門').title]; T_chg(document.querySelector('#sptTech [data-spk-chip]'), 'ia'); o.t = document.getElementById('sptTech').textContent; T_clr(); T_chg(document.querySelector('#sptTech [data-spk-chip]'), 'm3'); o.m3 = T_list().length; return o; });
    check('後端還沒有這份（404）或還是舊的那一份：那幾顆寫「—」和原因、不寫 0；其他照常；籌碼篩選沒有資料就先不篩', n.xo[0] === '—' && /後端還沒有這份資料/.test(n.xo[1]) && n.q4 === '—' && n.ord === '2' && /還沒有資料/.test(n.cnt) && /後端還沒有這份資料/.test(n.l) && n.g[0] === '—' && /先不篩/.test(n.t) && n.m3 > 0, n);
    await N.ctx.close();
  }

  // ===== M. 重算時間（2000 檔）=====
  {
    const big = Array.from({ length: 2000 }, (_, i) => String(91001 + i)), T = await open(browser, { errs: st.errs }, { w0: world(big, DATE, 5), w1: world(big, PREV, 6) }), t = T.page;
    await t.evaluate(async () => { await T_ready(); T_tab('ma'); await T_ma('d'); T_pill('xo').click(); T_chg(document.querySelector('#sptTech [data-spk-chip]'), 'cc'); await T_nap(200); });
    const ms = async (f, n) => { const a = []; for (let i = 0; i < n; i++){ const x = process.hrtime.bigint(); await t.evaluate(f); a.push(Number(process.hrtime.bigint() - x) / 1e6); } a.sort((p, q) => p - q); return a[Math.floor(a.length / 2)]; };
    const idle = await ms('1', 15), render = await ms(() => { spkRender(); }, 25) - idle, chg = await ms(() => { window.T_i = (window.T_i || 0) + 1; T_chg(T_fm('ba', 1), [1, 1.5, 2, 2.5, 3][T_i % 5]); T_chg(T_fm('ba'), [20, 50, 60, 120, 240][Math.floor(T_i / 5) % 5]); }, 21) - idle, same = await t.evaluate(() => { const a = SPK.P.N, m = SPK.P.by['均線・EMA10高於EMA50'].m; spkRender(); return a === SPK.P.N && m === SPK.P.by['均線・EMA10高於EMA50'].m; });
    console.log('        2000 檔：平常每一輪 ' + render.toFixed(1) + ' 毫秒、換兩次參數 ' + chg.toFixed(1) + ' 毫秒');
    check('重算時間：2000 檔、資料沒變的那一輪 40 毫秒內、不重算；換參數馬上有', render < 40 && chg < 150 && same, { render, chg, same });
    await T.ctx.close();
  }
  check('沒有網頁錯誤', !st.errs.length, st.errs);
  await browser.close();
  const bad = results.filter((x) => !x).length;
  console.log('\n' + (bad ? bad + ' 項沒過' : '全部通過') + '（' + results.length + ' 項，' + Math.round((Date.now() - t00) / 1000) + ' 秒）');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
