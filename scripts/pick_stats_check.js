// 「多方統計／空方統計」＋熱門股、當沖率百大、注意股 本機檢查（選股頁第一個分頁、看盤版面盤後選股最前面那一組；2026-12-31 照現在的分頁、量門檻、ETF 專區重寫）。約五十秒。
// 載入 src/index.js 產生的網頁，用 Playwright 當成正式站打開；資料全部是這支自己編的（股票 91xx、92xx、94xx，ETF 0091xx；2000 檔那一段用 95xxx 五碼假代號），不會送請求出去。
// 檢查：排在第一個分頁、兩邊都有；符合幾個＝把每一頁的按鈕一顆一顆拿出來算的一樣，再直接改原始資料看數字該不該變（反方向、不分多空的不變）；週線、月線那幾份打開才讀；
//   量門檻、範圍、排序、↑↓、點一列換圖；滑到數字上列出日週月；跟別頁的條件交集（且、或、排除、週線、共振、細產業、技術篩選、量門檻、ETF），點快選、我的條件不離開，關掉統計回到平常的名單，重新整理還在；前一天；讀不到的寫清楚；ETF 專區只算 ETF；
//   熱門股、當沖率百大、注意股的名單、欄位、排序、第幾款；盤中用條件那一天的量篩、收盤後籌碼還沒公布的先不算、讀不到寫清楚；看盤版面同一個算法、前 100 檔；手機沒有這一組；三種寬度不破版；2000 檔的時間。
// 跑法：node build/assemble.js && node scripts/pick_stats_check.js      要留截圖：SHOTS=/某個資料夾
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', PREV = '2026-12-16', PP = '2026-12-15', SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){
  results.push(!!ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1400)));
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), srt = (a) => a.slice().sort();
let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const BM_COLS = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'];
const LAMP_F = ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], BAND_F = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'];
const EF = ['code', 'name', 'mkt', 'kind', 'close', 'chg', 'pct', 'vol', 'v20', 'vr', 'value', 'foreign', 'trust', 'dealer'], KINDS = ['股票型', '股票型', '主動式', '債券', '槓桿', '反向'];
const MA = (() => { const N = [5, 10, 20, 50, 60, 120, 240], B = [20, 50, 60, 120, 240]; return ['c', 'c1', ...N.flatMap((n) => ['e' + n, 'e' + n + '_1']), ...B.flatMap((n) => ['m' + n, 'm' + n + '_1', 's' + n, 's' + n + '_1']), 't9', 't9_1', 'k26', 'k26_1', 'v', 'v20']; })();
const CODES = Array.from({ length: 90 }, (_, i) => String(9101 + i)).concat(Array.from({ length: 60 }, (_, i) => String(9201 + i)), Array.from({ length: 50 }, (_, i) => String(9401 + i)));
const ETFS = Array.from({ length: 40 }, (_, i) => '0091' + String(10 + i)), BLANK = CODES[199];   // BLANK：每一份資料都把它挖空的那一檔，拿來試「多一個條件就多 1」
// 每一檔的量：第 7、17、27… 檔不到 500 張；第 9、19… 檔當天不到、20 日均量夠
const volOf = (i) => (i % 10 === 7 ? 120 : i % 10 === 9 && i !== 199 ? 300 : 600 + (i * 137) % 9000), avOf = (i) => (i % 10 === 7 ? 200 : i % 10 === 9 ? 2500 : 500 + (i * 613) % 4000);
let KEYS = [], KEYS_D = [], ONLY = [];
function condJson(codes, date, tf, salt, etf){
  seed = salt * 7 + tf.charCodeAt(0); const C = {}, none = {}, use = codes;
  KEYS.concat(tf === 'd' ? KEYS_D : []).forEach((k) => ['_u', '_d'].forEach((e) => { const p = 0.05 + rnd() * 0.3, a = []; use.forEach((c, i) => { if (rnd() < p && c !== BLANK) a.push(i); }); if (etf && ONLY.includes(k)) none[k + e] = 'ETF 專區沒有籌碼這幾條'; else C[k + e] = a; }));
  const quad = { bits: ['黃布林', '九尾狐', '二線貼合', '均線雙助漲'], u: [], d: [] }; ['u', 'd'].forEach((e) => { use.forEach((c, i) => { const m = c !== BLANK && rnd() < 0.55 ? ri(1, 15) : 0; if (m) quad[e].push([i, m]); }); [2, 3, 4].forEach((n) => { C['quad' + n + '_' + e] = quad[e].filter((x) => x[1].toString(2).split('1').length - 1 >= n).map((x) => x[0]); }); });
  const z = (f) => use.map((c) => (c === BLANK ? 0 : f()));
  return { status: 'ok', v: 1, date, tf, complete: true, asOf: { price: date, inst: date, margin: date, lend: date, holder: date, hedge: date }, codes: use, conds: C, none, quad, runs: { ha: z(() => ri(-9, 9) || 1), hb: z(() => ri(0, 8)), up: z(() => ri(-6, 6)) } };
}
function maRaw(codes, date, tf, salt){ seed = salt * 19 + tf.charCodeAt(0); return { status: 'ok', v: 1, date, tf, complete: true, sig: 'x', note: '', fields: MA, codes, rows: codes.map((c) => MA.map((f) => (c === BLANK ? (/^s\d/.test(f) ? 0 : 100) : /^s\d/.test(f) ? ri(1, 9) : ri(9000, 11000) / 100))) }; }
function world(codes, date, salt){
  seed = salt; const nm = (c) => '測試' + c, bm = {}, lamp = [], band = [], cs = {}, bc = {}, dt = [];
  codes.forEach((c, i) => {
    const blank = c === BLANK, s = rnd() < 0.5 ? 1 : -1, z = (v) => (blank ? 0 : v), d1 = z(s * ri(1, 900)), d5 = z(d1 * 3 + ri(-600, 600)), d10 = z(d5 * 2 + ri(-900, 900)), d20 = z(d10 * 2 + ri(-1500, 1500)), px = ri(20, 400), v = volOf(i), st = z(s * ri(1, 12)), pct = blank ? 0 : ri(-90, 90) / 10;
    bm[c] = [nm(c), st, d1, d5, d10, d20, d1 * px / 10, d5 * px / 10, d10 * px / 10, v, v * 5, v * 10, v * 20, avOf(i), ri(3e4, 9e5), px, pct];
    const L = blank ? [1, -1, -1, 1] : [0, 1, 2, 3].map(() => (i % 2 ? -1 : 1) * ri(1, 30)), side = i % 2 ? -1 : 1, n = z(side * ri(0, 4));
    lamp.push([c, nm(c), px, 1, avOf(i), n, z(side * ri(0, 4)), n === 4 * side ? ri(1, 6) : 0, [0, 0, 0, 0, n], L, v]);
    band.push([c, nm(c), px, pct, v, avOf(i), Math.round(v / avOf(i) * 100) / 100, z(ri(-130, 130) / 10), z(ri(-100, 100) / 10), z(ri(-20, 20) / 10), ri(5, 60), 1, 0, ri(0, 40), z(ri(-50, 50) / 10), v, 1]);
    const f = z(ri(-2000, 2000)), t = z(ri(-500, 500)); cs[c] = { name: nm(c), group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: Math.sign(f) * ri(1, 6), trust: Math.sign(t) * ri(1, 6), dealer: 0, total: 0, retail: 0 }, close: px, prevClose: px - 1, changePct: pct, volume: v, foreign: f, trust: t, dealer: 0, total: f + t, retail: -(f + t), mf: { net: z(1), pct: z(1) } };
    bc[c] = [z(ri(-6, 6)), z(ri(-300, 300)), 1, 1, 1]; const r = ri(0, 8000) / 100; dt.push([c, Math.round(v * r / 100), r, v]);
  });
  const three = (f) => ({ d: f('d'), w: f('w'), m: f('m') });
  return { codes, date, bm: { status: 'ok', date, updated: date + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: BM_COLS, rows: bm }, lamp: { status: 'ok', date, complete: true, windows: [13, 21, 34, 55], fields: LAMP_F, rows: lamp }, band: { status: 'ok', date, live: false, session: false, asOf: null, fields: BAND_F, rows: band },
    chips: { status: 'ok', date, dates: [DATE, PREV], institutionalDates: [DATE, PREV], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: cs }, bc: { status: 'ok', date, late: 0, cols: ['streak', 'c1', 'c5', 'c10', 'c20'], rows: bc },
    pc: three((t) => condJson(codes, date, t, salt)), ma: three((t) => maRaw(codes, date, t, salt)), dt, etf: { list: etfList(date, salt), pc: three((t) => condJson(ETFS, date, t, salt + 9, true)), ma: three((t) => maRaw(ETFS, date, t, salt + 9)) } };
}
function etfList(date, salt){ seed = salt + 5; const rows = ETFS.map((c, i) => { const px = ri(1000, 20000) / 100, v = i % 5 === 0 ? ri(3, 400) : ri(500, 90000); return [c, '測試' + c, '市', KINDS[i % KINDS.length], px, 1, ri(-300, 300) / 100, v, ri(5, 60000), ri(1, 60) / 10, Math.round(px * v / 100) / 1000, ri(-3000, 3000), ri(-200, 200), ri(-9000, 9000)]; }); rows.sort((a, b) => b[10] - a[10]); return { status: 'ok', date, prev: date === DATE ? PREV : '2026-12-15', fields: EF, note: '', instDate: date, rows }; }
// 注意股：第 3 檔（量夠）、第 7 檔（量不到 500 張也要列）、第 12、40 檔；上櫃那幾檔用前一天公布的
const ATT = [[CODES[3], 'TSE', [1], '編的原文一'], [CODES[7], 'TSE', [3, 4], '編的原文二'], [CODES[12], 'TSE', [13], '編的原文三'], [CODES[40], 'OTC', [1, 3, 5], '編的原文四']], ATT1 = [[CODES[5], 'TSE', [2], '前一天的']];
const extra = (W) => ({ status: 'ok', date: W.date, daytrade: { date: W.date, rows: W.dt }, attention: W.date === DATE ? { date: DATE, markets: { TSE: DATE, OTC: PREV }, rows: ATT } : { date: PREV, markets: { TSE: PREV, OTC: PREV }, rows: ATT1 }, note: '' });
const GROUPS = [{ id: 'g1', name: '甲組', items: CODES.slice(0, 20).concat(ETFS.slice(0, 6)).map((c) => ({ code: c, addedAt: '2026-12-01' })) }];
let html = '', W0 = null, W1 = null;
async function open(browser, st, o){
  o = o || {}; const A = o.w0 || W0, B = o.w1 || W1; st.errs = st.errs || []; st.q = [];
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1536, height: 900 }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.phone ? devices[o.phone] : {}));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('seed')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('seed', '1'); } catch (_){} }, Object.assign({ chipAsof: 'day', watchData: JSON.stringify({ data: { groups: GROUPS, settings: {}, conds: [] }, version: 0 }), condsIn: '1' }, o.first ? {} : { spkPrefs: JSON.stringify({ side: 'b', sel: { b: [], s: [] }, tab: 'main', tf: 'd', pv: 2 }) }, o.ls || {}));   // 第一次打開會先點好一個條件（主力連買3天），統計會跟它交集：只有第一段照原樣，其他的從沒點條件開始
  await ctx.clock.install({ time: new Date(o.now || '2026-12-17T14:30:00Z') });
  const J = (r, j, s) => r.fulfill({ status: s || 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(j) }), q = (r) => new URL(r.request().url()).searchParams;
  await ctx.route('**/*', (r) => (r.request().url().startsWith(O) ? r.fallback() : r.fulfill({ status: 204, body: '' })));
  await ctx.route((u) => u.origin === O && !u.pathname.startsWith('/api/'), (r) => { const u = new URL(r.request().url()); return u.pathname === '/' || u.pathname === '/pick' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: /embed=chart/.test(u.search) ? '<!doctype html><title>圖</title>' : html }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route((u) => u.origin === O && u.pathname === '/xq-ic.json', (r) => J(r, { updated: DATE, indices: [{ id: 'T1', name: '甲測試指標', members: CODES.slice(0, 60).map((c) => ({ code: c, name: '測試' + c })) }, { id: 'T2', name: '乙測試指標', members: CODES.slice(60, 90).map((c) => ({ code: c, name: '測試' + c })) }] }));
  await ctx.route((u) => u.origin === O && u.pathname.startsWith('/api/'), (r) => J(r, {}));
  const day = (r) => { const p = q(r), d = p.get('date'); return o.by && d && o.by[d] ? o.by[d] : d === PREV || p.get('day') === 'prev' ? B : A; };   // o.by：哪一天要給哪一份（只有收盤後、盤中那兩段用）
  for (const [u, k] of [['chips-daily', 'chips'], ['broker-main', 'bm'], ['broker-count', 'bc'], ['lamp4', 'lamp'], ['band-board', 'band']]) await ctx.route('**/api/' + u + '**', (r) => J(r, day(r)[k]));
  await ctx.route('**/api/stock-models**', (r) => J(r, { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [] }));
  await ctx.route('**/api/tick-runs**', (r) => J(r, { status: 'ok', date: day(r).date, live: false, session: false, asOf: '', fields: ['code', 'side', 'n', 'lots', 'lit', 'xSide', 'xTime'], rows: [[CODES[0], 1, 3, 5, 0, 1, '13:01:00'], [CODES[1], -1, 3, 5, 0, -1, '13:02:00']] }));
  await ctx.route('**/api/inst-rank**', (r) => J(r, { status: 'ok', date: day(r).date, markets: ['OTC', 'TSE'], rows: [] }));
  const pick = (k) => (r) => { const p = q(r), tf = p.get('tf') || 'd', e = p.get('u') === 'etf', W = day(r); st.q.push(k + (e ? 'e' : '') + ':' + tf); if (!e && k === 'pc' && (st.off || []).includes(tf)) return J(r, { detail: 'Not Found' }, 404); return J(r, (e ? W.etf : W)[k][tf]); };
  await ctx.route('**/api/pick-conds**', pick('pc')); await ctx.route('**/api/pick-ma**', pick('ma'));
  await ctx.route('**/api/etf-list**', (r) => J(r, day(r).etf.list));
  await ctx.route('**/api/pick-extra**', (r) => { st.q.push('ex:' + (q(r).get('date') || '')); return st.exOff ? J(r, { detail: 'Not Found' }, 404) : J(r, extra(day(r))); });
  await ctx.route((u) => u.origin === O && !!st.bad && st.bad.test(u.pathname), (r) => J(r, { status: 'error' }, 500));   // st.bad：這幾個端點現在都回 500
  const page = await ctx.newPage(); page.on('pageerror', (e) => st.errs.push(String(e).slice(0, 300)));
  await page.goto(O + (o.path || '/pick'), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  await page.evaluate(() => {
    window.T_nap = (n) => new Promise((r) => setTimeout(r, n));
    window.T_until = async (f, n) => { for (let i = 0; i < (n || 120); i++){ let v = null; try { v = f(); } catch (_){} if (v) return v; await T_nap(60); } return null; };
    window.T_ready = () => T_until(() => SPK.P && STK.a.chips && BMF.data && LMP.data && BND.now && BCF.data && (PCF.d.now || PCF.d.off));
    window.T_tab = (k) => document.querySelector('#sptTabs [data-spk-tab="' + k + '"]').click();
    window.T_off = () => { const x = document.querySelector('[data-sts-off]'); if (x) x.click(); return !!x; };   // 名單上面那顆「關掉統計」
    window.T_side = (s) => document.querySelector('[data-spk-side="' + s + '"]').click();
    window.T_rows = () => [...document.querySelectorAll('#spkList tr[data-spk-code]')].filter((t) => t.querySelector('td.sn')).map((t) => [t.dataset.spkCode, +t.querySelector('td.sn').textContent]);
    window.T_list = () => [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => x.dataset.spkCode);
    window.T_full = () => T_until(() => ['w', 'm'].every((k) => PCF[k].now || PCF[k].off) && ['d', 'w', 'm'].every((k) => PMF[k].now) && BMP.data && document.querySelector('#spkList td.sn'));
    window.T_txt = (s) => (document.querySelector(s) || { textContent: '' }).textContent;
    window.T_chg = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    window.T_hd = () => [...document.querySelectorAll('#spkList th')].map((x) => x.firstChild.textContent);
    window.T_col = (k) => { const i = [...document.querySelectorAll('#spkList th')].findIndex((x) => x.dataset.stsSort === k || x.dataset.spkSort === k); return i < 0 ? [] : [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((t) => t.children[i].textContent); };
    // 另一份算法（跟網頁的寫法不同）：把每一頁真的按鈕一顆一顆拿出來，日線、週線、月線各切一次，看它的名單裡有沒有這一檔。反方向那一頁、綠字的、不分多空的（表格裡空方名稱留空的、排行、量比、週轉率、隔日沖、這次加的三顆）不看；最上面快選多的兩顆也算
    window.T_count = (side, late) => spkIn(() => {   // late(名稱, 分頁, 哪一組)＝這一條先不算
      const s = side === 's', flat = new Set(), tb = (tab, t) => t.forEach((r) => (Array.isArray(r[1]) ? r[1] : [r]).forEach((x) => { if (!x[2] && !x[6]) flat.add(tab + '・' + x[1]); }));
      tb('均線', SPT_MA); tb('K線', SPT_K); tb('指標', SPT_IND); tb('萬紫千紅', SPT_PW); tb('量價', SPT_V.concat(SPT_LP, SPT_PX)); tb('外部', SPT_OTH);
      const skip = (o) => flat.has(sptBase(o.n)) || /^隔日沖・/.test(o.n) || /^量價・(成交量前100|成交值前100|週轉率前100|量比|排行4取|量大於|熱門股|當沖率百大|注意股)/.test(sptBase(o.n)) || o.g === '週轉率', P = spkBuild(side), got = new Map(), used = { d: [], w: [], m: [] }, keep = [SPK.tab, SPK.tf], E = sptEtf();
      const add = (n) => { const o = P.by[n], k = /^週・/.test(n) ? 'w' : /^月・/.test(n) ? 'm' : 'd'; if (!o || used[k].includes(n) || skip(o) || (late && late(sptBase(n), SPK.tab, o.g))) return; used[k].push(n); if (o.m && !o.no) o.m.forEach((v, c) => { const a = got.get(c) || [0, 0, 0]; a['dwm'.indexOf(k)] += 1; got.set(c, a); }); };
      for (const tab of SPT_TABS.map((x) => x[0]).filter((k) => !E || SPT_TFT.includes(k))) for (const tf of ['d', 'w', 'm']){
        if (tab === 'sts' || tab === 'opp') continue;
        SPK.tab = tab; SPK.tf = tf;
        sptTabs(side, P).find((t) => t.k === tab).rows.forEach((r) => r[1].forEach((y) => { if (!y.g) add(y.n); }));
      }
      add('量價・' + (s ? '支撐轉壓力' : '壓力轉支撐')); if (!E) add('量價・' + (s ? '空方爆量＋樓梯空方' : '多方爆量＋樓梯多方'));
      [SPK.tab, SPK.tf] = keep; return { got: [...got], used };
    });
  });
  return { ctx, page };
}

(async () => {
  html = await renderHome(); const browser = await chromium.launch(), st = {}, t00 = Date.now();
  // 後端那份的 key 直接從網頁的表格拿，表格加了新的一列這裡自己會有
  { const c = await browser.newContext(), p = await c.newPage(); await c.route('**/*', (r) => (r.request().resourceType() === 'document' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.fulfill({ status: 204, body: '' })));
    await p.goto(O + '/pick', { waitUntil: 'domcontentloaded' });
    const k = await p.evaluate(() => { const a = new Set(), d = new Set(), only = new Set(), add = (s) => (x) => s.add(x[0]), F = Object.values(SPT_PD); [SPT_MA, SPT_K, SPT_IND, SPT_PW].forEach((t) => t.forEach((r) => r[1].forEach(add(a)))); [SPT_V, SPT_LP, SPT_PX].forEach((t) => t.forEach(add(a))); F.forEach((f) => f.v.forEach((n) => add(a)(f.x(n)))); Object.values(SPT_FM).forEach((z) => { if (z.pc) (z.p.length ? z.p[0][2] : [0]).forEach((v) => a.add(z.pc([v]))); }); add(d)(SPT_SUP); [SPT_IN3, SPT_OTH, SPT_MG2, sptSix('fi'), sptSix('ti'), sptSix('wr'), sptSix('mg')].forEach((t) => t.forEach((x) => { d.add(x[0]); only.add(x[0]); })); return { a: [...a], d: [...d], only: [...only] }; });
    KEYS = k.a.filter((x) => x && !/^quad/.test(x)); KEYS_D = k.d; ONLY = k.only.concat('limit'); await c.close(); }
  W0 = world(CODES, DATE, 31); W1 = world(CODES, PREV, 32);
  const { ctx, page } = await open(browser, st, { first: true }), ev = (f, a) => page.evaluate(f, a);
  check('頁面開得起來、假資料讀得到', !!(await ev(() => T_ready())), st.errs);

  // ===== A. 位置、打開才讀 =====
  const a0 = await ev(async () => { const o = { first: [], w: [!!PCF.w.now, !!PCF.m.now], tab: SPK.tab }; for (const s of ['s', 'b']){ T_side(s); await T_nap(40); o.first.push(T_txt('#sptTabs button')); } return o; });
  check('統計排在分頁列的第一個：多方叫「多方統計」、空方叫「空方統計」；第一次打開還是停在主力籌碼', eq(a0.first, ['空方統計', '多方統計']) && a0.tab === 'main', a0);
  if (a0.first[1] !== '多方統計'){ await browser.close(); console.log('\n沒有這個分頁，後面不用跑'); process.exit(1); }
  const q0 = st.q.slice();
  const a1 = await ev(async () => { document.querySelector('[data-spk-clrall]').click(); T_tab('main'); SPK.sel.s = []; const c = document.querySelector('#sptBody [data-spk-c]'); c.click(); const nm = c.dataset.spkC, n0 = T_txt('#spkSel .spk-cnt'); T_tab('sts'); const wait = T_txt('#spkList'); await T_full(); await T_nap(200); spkRender(); const top = [SPK.code === T_rows()[0][0], document.getElementById('spkList').scrollTop]; return { top, nm, n0, wait, line: T_txt('#sptBody'), head: T_txt('#spkSel'), hdr: T_hd(), n: T_rows().length, m: [...SPK.P.by[nm].m.keys()], rows: T_rows().map((r) => r[0]), h0: (document.querySelector('[data-spk-clrall]').click(), T_txt('#sptTech') + T_txt('#spkSel')), n1: T_rows().length }; });
  check('週線、月線、換參數的原料平常不讀，打開統計才讀；讀到以前寫「讀取中」，不是 0', !q0.some((x) => /:[wm]$|^ma|^ex/.test(x)) && ['pc:w', 'pc:m', 'ma:d', 'ma:w', 'ma:m'].every((x) => st.q.includes(x)) && !st.q.some((x) => /^ex/.test(x)) && /讀取中/.test(a1.wait), { q0, now: st.q, wait: a1.wait });
  check('上面寫說明、算進去幾個；原本點的條件直接跟統計交集，名單上面寫得出來；拿掉條件＝全部都列，也提醒可以再點別頁的條件', /當天成立的多方條件數，日、週、月線各算一次；籌碼條件要等公布後才算進去/.test(a1.line) && /日線 \d+ 個、週線 \d+ 個、月線 \d+ 個/.test(a1.line) && !/不套用/.test(a1.line) && /多方統計＋已選 1 個條件/.test(a1.head) && a1.head.includes(a1.nm) && a1.n > 5 && a1.n < a1.n1 && eq(srt(a1.rows), srt(a1.m.filter((c) => volOf(CODES.indexOf(c)) >= 500))) && /再點別頁的條件，就只留兩邊都符合的/.test(a1.h0) && /關掉統計/.test(a1.h0), { line: a1.line, head: a1.head, h0: a1.h0, n: [a1.n, a1.n1] });
  check('打開統計：名單從最上面開始、左邊是符合最多的那一檔（不會捲到原本在看的那一檔）', eq(a1.top, [true, 0]), a1.top);
  check('名單的欄位照順序', eq(a1.hdr.slice(0, 14), ['#', '代號', '名稱', '符合(多)', '收盤', '漲跌%', '成交量', '20日均量', '量比', '值(億)', '主力', '主力連買', '收集派發', '投信']) && a1.hdr[14] === '外資', a1.hdr);

  // ===== B. 符合幾個：另一份算法、再改原始資料試 =====
  const same = (g, codes) => { const want = new Map(g.w.got), my = new Map(g.my); return codes.filter((c) => { const a = want.get(c) || [0, 0, 0], b = my.get(c) || [0, 0, 0, 0]; return a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2] || b[3] !== a[0] + a[1] + a[2]; }).map((c) => [c, want.get(c), my.get(c)]); };
  const grab = (s) => ev(async (s) => { T_side(s); T_tab('sts'); await T_nap(100); spkRender(); const w = T_count(s), C = STS.p.src.C, o = { rows: T_rows(), w, my: [...C.m], used: { d: C.L.d.map((x) => x.n), w: C.L.w.map((x) => x.n), m: C.L.m.map((x) => x.n) }, wait: C.wait.filter((n) => SPK.P.by[n].m), no: C.no.length }; const names = [].concat(o.used.d, o.used.w, o.used.m); o.dup = names.filter((n, i) => names.indexOf(n) !== i); return o; }, s);
  const diffN = (g) => ['d', 'w', 'm'].map((k) => [g.w.used[k].filter((n) => !g.used[k].includes(n)).slice(0, 6), g.used[k].filter((n) => !g.w.used[k].includes(n)).slice(0, 6)]);
  for (const s of ['b', 's']){
    const g = await grab(s), W = s === 'b' ? '多方' : '空方', d = same(g, CODES), my = new Map(g.my);
    check(W + '：每一檔日、週、月各符合幾個，跟「每一顆按鈕一顆一顆算」的一樣（日線 ' + g.used.d.length + '、週線 ' + g.used.w.length + '、月線 ' + g.used.m.length + ' 個條件），沒有同一個算兩次', !d.length && !g.dup.length && !g.wait.length && g.used.d.length > 200 && g.used.w.length > 80 && g.used.m.length > 80, { n: d.length, ex: d.slice(0, 2), names: diffN(g), dup: g.dup.slice(0, 5), wait: g.wait.slice(0, 5) });
    const exp = CODES.filter((c, i) => volOf(i) >= 500).length;
    check(W + '：當天量不到 500 張的不列（沒填就是 500）、由多到少、數字跟算的一樣', g.rows.length === exp && g.rows.every((r, i) => !i || r[1] <= g.rows[i - 1][1]) && g.rows.every((r) => (my.get(r[0]) || [0, 0, 0, 0])[3] === r[1]), { n: g.rows.length, exp });
  }
  // 直接改「後端送來的原始資料」，看那一檔的數字該加多少（不看網頁怎麼算）：這一檔本來什麼都沒有
  const probe = await ev(async ({ code, pc }) => {
    const put = (tf, keys) => { const j = JSON.parse(JSON.stringify(pc[tf])), i = j.codes.indexOf(code); keys.forEach((k) => { if (!j.conds[k]) throw new Error('沒有 ' + k); if (!j.conds[k].includes(i)) j.conds[k].push(i); }); PCF[tf].now = pcParse(j); };
    const read = (s) => spkIn(() => (stsCalc(s, spkBuild(s)).m.get(code) || [0, 0, 0, 0]).slice()), go = (z) => { ['d', 'w', 'm'].forEach((t) => put(t, z[t] || [])); return { b: read('b'), s: read('s') }; };
    const o = { base: go({}), three: go({ d: ['ma_on20_u'], w: ['ma_on20_u'], m: ['ma_on20_u'] }), opp: go({ d: ['ma_on20_d'], w: ['k_long_d'] }), neutral: go({ d: ['ma_tight_u', 'k_doji_u', 'v_dry_u', 'v_ma20_u'], w: ['ma_tight_u'], m: ['k_doji_u'] }), day: go({ d: ['bh_w1_u'] }) };
    ['d', 'w', 'm'].forEach((t) => { PCF[t].now = pcParse(pc[t]); }); return o; }, { code: BLANK, pc: W0.pc });
  const dl = (a, s) => a[s].map((x, i) => x - probe.base[s][i]);
  check('改原始資料試：站上月線 日、週、月各成立一次＝多 3；跌破月線只加在空方；均線糾結、十字線、量縮、量大於均量（不分多空）不加；只有日線的（千張大戶週增）加 1', eq(dl(probe.three, 'b'), [1, 1, 1, 3]) && eq(dl(probe.three, 's'), [0, 0, 0, 0]) && eq(dl(probe.opp, 'b'), [0, 0, 0, 0]) && eq(dl(probe.opp, 's'), [1, 1, 0, 2]) && eq(dl(probe.neutral, 'b'), [0, 0, 0, 0]) && eq(dl(probe.neutral, 's'), [0, 0, 0, 0]) && eq(dl(probe.day, 'b'), [1, 0, 0, 1]), probe);

  // ===== C. 量門檻、範圍、排序、換股、滑上去 =====
  const c1 = await ev(async () => { const o = {}, n = () => T_rows().length, w = () => T_nap(60); T_side('b'); T_tab('sts'); await w(); o.ph = document.getElementById('spkVol').placeholder; document.querySelector('[data-spk-volby="a"]').click(); await w(); o.a = n(); document.querySelector('[data-spk-volby="d"]').click(); T_chg('#spkVol', '3000'); await w(); o.v3 = n(); T_chg('#spkVol', '0'); await w(); o.v1 = n(); T_chg('#spkVol', ''); await w(); o.v0 = n();
    T_chg('[data-spk-wg]', 'g1'); await w(); o.wg = T_rows().map((r) => r[0]).sort(); o.wgT = T_txt('#spkSel'); document.querySelector('[data-spk-wgx]').click(); await w(); o.back = n();
    T_chg('#sptTech [data-spk-tech]', 'onu'); T_chg('#sptTech [data-spk-chip]', 'f3'); await w(); const f = spkIn(() => [sptTech().set, sptChip(SPK.P, 'b').set]); o.flt = T_rows().map((r) => r[0]); o.fltOk = o.flt.length > 0 && o.flt.every((c) => f[0].has(c) && f[1].has(c)); o.fltN = [...f[0]].filter((c) => f[1].has(c)).length; o.fltT = T_txt('#spkSel'); document.querySelector('[data-spk-techx]').click(); document.querySelector('[data-spk-chipx]').click(); await w(); o.back2 = n(); return o; });
  const cnt = (f) => CODES.filter((c, i) => f(i)).length;
  check('量門檻：空的＝500 張；改數字、改看 20 日均量、打 0 看全部，檔數都對；自選股分組也能一起用', c1.ph === '500' && c1.a === cnt((i) => avOf(i) >= 500) && c1.v3 === cnt((i) => volOf(i) >= 3000) && c1.v1 === CODES.length && c1.v0 === cnt((i) => volOf(i) >= 500) && c1.back === c1.v0 && eq(c1.wg, srt(CODES.slice(0, 20).filter((c, i) => volOf(i) >= 500))) && /甲組/.test(c1.wgT), c1);
  check('技術篩選、籌碼篩選都能當範圍（兩個一起套），上面看得到、拿得掉', c1.fltOk && c1.flt.length <= c1.fltN && /技術篩選：站上月線/.test(c1.fltT) && /籌碼篩選：外資連三買/.test(c1.fltT) && c1.back2 === c1.v0, { n: c1.flt.length, all: c1.fltN, t: c1.fltT });
  const c2 = await ev(async () => { const o = {}, num = (k) => T_col(k).map((x) => x.replace(/,/g, '').replace(/連.*/, '')), hit = async (k) => { document.querySelector('#spkList [data-sts-sort="' + k + '"]').click(); await T_nap(50); };
    const s0 = JSON.stringify([SPK.sortK, SPK.sortAsc]); await hit('vol'); o.vol = num('vol').map(Number); await hit('vol'); o.vol2 = num('vol').map(Number); await hit('code'); o.code = num('code'); await hit('mf'); o.mf = num('mf').map(Number); await hit('sn'); o.sn = num('sn').map(Number); o.keep = JSON.stringify([SPK.sortK, SPK.sortAsc]) === s0; return o; });
  const down = (a) => a.length > 50 && a.every((x, i) => !i || x <= a[i - 1]), up = (a) => a.length > 50 && a.every((x, i) => !i || x >= a[i - 1]);
  check('點欄名換排序（再點一下反過來），不會動到一般名單的排序', down(c2.vol) && up(c2.vol2) && up(c2.code) && down(c2.mf) && down(c2.sn) && c2.keep, { vol: c2.vol.slice(0, 5), v2: c2.vol2.slice(0, 5), code: c2.code.slice(0, 3), mf: c2.mf.slice(0, 5), keep: c2.keep });
  const c3 = await ev(async () => { const r = T_rows(), o = { r: r.slice(0, 3).map((x) => x[0]) }, cur = () => SPK.code, key = async (k) => { document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); await T_nap(50); }; document.querySelectorAll('#spkList tr[data-spk-code]')[1].children[2].click(); await T_nap(50); o.a = cur(); await key('ArrowDown'); o.b = cur(); await key('ArrowUp'); o.c = cur(); o.t = T_txt('#spkStock'); return o; });
  check('點一列、按 ↑ ↓：左邊換成那一檔', c3.a === c3.r[1] && c3.b === c3.r[2] && c3.c === c3.r[1] && c3.t.includes(c3.r[1]), c3);
  for (let i = 0; i < 6; i++){ await page.hover('#spkList tr[data-spk-code]:nth-child(1) td.sn'); await page.waitForTimeout(80); if (await ev(() => !document.getElementById('stsTip').hidden)) break; await page.mouse.move(2, 2); }   // 剛好碰到表格重畫，提示會先收起來：跟真的滑鼠一樣再滑一次
  const c4 = await ev(() => { const x = document.getElementById('stsTip'), r = x.getBoundingClientRect(), td = document.querySelector('#spkList td.sn').getBoundingClientRect(), first = T_rows()[0], C = STS.p.src.C, k = C.m.get(first[0]), nm = C.L.w.filter((o) => o.m && !o.no && o.m.has(first[0])).map((o) => sptBase(o.n).replace(/^[^・]*・/, '')); return { hid: x.hidden, t: x.textContent, k, cls: x.className, code: first[0], in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, over: !(r.right <= td.left || r.left >= td.right || r.bottom <= td.top || r.top >= td.bottom), cut: x.scrollHeight > x.clientHeight + 1, miss: nm.filter((n) => !x.textContent.includes(n)), n: nm.length }; });
  if (SHOTS) await page.screenshot({ path: SHOTS + '/stats-tip.png' });
  check('滑到數字上：日線、週線、月線各列出是哪幾個，沒有超出畫面、沒有切掉、沒有蓋住那個數字', !c4.hid && /\bcd-ui\b/.test(c4.cls) && c4.t.includes(c4.code) && c4.t.includes('符合 ' + c4.k[3] + ' 個多方條件') && c4.t.includes('日線 ' + c4.k[0] + ' 個') && c4.t.includes('週線 ' + c4.k[1] + ' 個') && c4.t.includes('月線 ' + c4.k[2] + ' 個') && !c4.miss.length && c4.n > 0 && c4.in && !c4.over && !c4.cut, Object.assign(c4, { t: c4.t.slice(0, 200) }));
  await page.mouse.move(5, 5); await page.waitForTimeout(50);
  check('滑鼠移開就收起來', await ev(() => document.getElementById('stsTip').hidden));
  const c6 = await ev(async () => { document.querySelector('[data-spk-clrall]').click(); T_tab('sts'); document.querySelector('#spkOpts [data-spk-asof="prev"]').click(); const ok = await T_until(() => spkIn(() => SPK.day.prev && ['d', 'w', 'm'].every((k) => sptPc(k).D && sptPc(k, PMF).D)) && document.querySelector('#spkList td.sn')); await T_nap(300); spkRender(); const w = T_count('b'), o = { day: spkIn(() => SPK.day.T), w: new Map(w.got), rows: T_rows() }, bad = o.rows.filter((r) => { const a = o.w.get(r[0]) || [0, 0, 0]; return a[0] + a[1] + a[2] !== r[1]; }).length; document.querySelector('#spkOpts [data-spk-asof="day"]').click(); await T_nap(150); return { ok: !!ok, day: o.day, n: o.rows.length, bad, top: o.rows.slice(0, 3) }; });
  check('「名單算到」切前一天：用前一天那份重算', c6.ok && c6.day === PREV && c6.n > 100 && !c6.bad, c6);

  // ===== D. 熱門股、當沖率百大、注意股 =====
  const NM = ['量價・熱門股', '量價・當沖率百大', '量價・注意股'], ex0 = st.q.filter((x) => /^ex/.test(x)).length;
  const d1 = await ev(async (NM) => { const o = {}, w = () => T_nap(60); T_off(); T_side('b'); T_tab('pv'); await T_until(() => PXF.now); await w(); spkRender(); const e = [...document.querySelectorAll('#sptBody .spk-grp')], i = e.findIndex((x) => /^排行前100/.test(x.querySelector('.spk-gl').textContent)); o.lab = e[i + 1].querySelector('.spk-gl').textContent; o.btn = [...e[i + 1].querySelectorAll('[data-spk-c]')].map((x) => [x.dataset.spkC, x.querySelector('b').textContent]);
    const run = async (n) => { const b = () => [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === n); b().click(); await w(); const r = { codes: T_list(), hd: T_hd(), sx: T_col('sx'), pct: T_col('pct').map(Number), val: T_col('val').map(Number), tip: [...document.querySelectorAll('#spkList td.sx')].map((x) => x.title), srt: (document.querySelector('#spkList th.on') || { dataset: {} }).dataset.spkSort }; return [r, b]; };
    let x = await run(NM[0]); o.hot = x[0]; x[1]().click(); await w(); x = await run(NM[1]); o.dt = x[0]; T_chg('#spkVol', '0'); await w(); o.dt0 = T_list(); T_chg('#spkVol', ''); await w(); x[1]().click(); await w(); x = await run(NM[2]); o.att = x[0]; const s0 = JSON.stringify([SPK.sortK, SPK.sortAsc]); document.querySelector('#spkList [data-spk-sort="vol"], #spkList [data-spk-sort="val"]').click(); await w(); o.att2 = T_col('val').map(Number); o.keep = JSON.stringify([SPK.sortK, SPK.sortAsc]) === s0; x[1]().click(); await w();
    T_side('s'); await w(); o.s = NM.map((n) => [...SPK.P.by[n].m.keys()].sort()); T_side('b'); await w(); o.b = NM.map((n) => [...SPK.P.by[n].m.keys()].sort()); return o; }, NM);
  const val = W0.band.rows.map((r) => [r[0], r[2] * r[4], r[6], r[4]]).sort((a, b) => b[1] - a[1]), cut = val[99][1], hot = srt(val.filter((x) => x[1] >= cut && x[2] >= 1.5 && x[3] >= 500).map((x) => x[0]));
  check('三顆在「量價」的「排行前100」下面，看那一頁才去讀；多空同一份名單', d1.lab === '熱門・注意' && eq(d1.btn.map((x) => x[0]), NM) && eq(d1.btn.map((x) => +x[1]), d1.b.map((x) => x.length)) && ex0 === 0 && st.q.filter((x) => x === 'ex:').length === 1 && eq(d1.s, d1.b), { lab: d1.lab, btn: d1.btn, ex0, q: st.q.filter((x) => /^ex/.test(x)) });
  check('熱門股＝成交值全市場前 100 名、量比 1.5 以上、再照量門檻', eq(srt(d1.hot.codes), hot) && hot.length > 20 && hot.length < 90, { n: d1.hot.codes.length, w: hot.length });
  const dr = W0.dt.slice().sort((a, b) => b[2] - a[2]), dc = dr[99][2], dtop = dr.filter((x) => x[2] >= dc), dgo = dtop.filter((x) => x[3] >= 500);
  check('當沖率百大：先取全市場當沖率前 100 名、再拿掉量不到 500 張的；多一欄當沖率、照它由大到小；量門檻打 0＝100 檔都列', eq(srt(d1.dt.codes), srt(dgo.map((x) => x[0]))) && d1.dt.hd.includes('當沖率%') && d1.dt.srt === 'sx' && eq(d1.dt.sx.slice(0, 5), dgo.slice(0, 5).map((x) => x[2].toFixed(1))) && eq(srt(d1.dt0), srt(dtop.map((x) => x[0]))) && dgo.length < dtop.length, { n: d1.dt.codes.length, w: dgo.length, sx: d1.dt.sx.slice(0, 5), hd: d1.dt.hd, srt: d1.dt.srt, n0: d1.dt0.length });
  const pctOf = (c) => W0.band.rows.find((r) => r[0] === c)[3], attW = ATT.map((x) => x[0]).sort((a, b) => pctOf(b) - pctOf(a)), i7 = d1.att.codes.indexOf(CODES[7]);
  check('注意股：量不到 500 張的也列、照漲跌幅由大到小；「注意」那一欄寫第幾款，滑上去看原文和哪一天公布的（上櫃還沒公布的用前一天）', eq(d1.att.codes, attW) && d1.att.hd.includes('注意') && d1.att.srt === 'pct' && d1.att.sx[i7] === '第三、四款' && d1.att.sx[d1.att.codes.indexOf(CODES[12])] === '第十三款' && /編的原文二/.test(d1.att.tip[i7]) && /12\/17/.test(d1.att.tip[i7]) && /12\/16/.test(d1.att.tip[d1.att.codes.indexOf(CODES[40])]), d1.att);
  check('在注意股的名單點欄名換排序，只換這份名單，平常的排序不動', d1.keep && d1.att2.every((x, i) => !i || x <= d1.att2[i - 1]), { keep: d1.keep, v: d1.att2 });
  const d2 = await ev(async (n) => { const o = {}; document.querySelector('[data-spk-clrall]').click(); T_tab('pv'); [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === n).click(); document.querySelector('#spkOpts [data-spk-asof="prev"]').click(); await T_until(() => PXF.past['2026-12-16']); await T_nap(150); spkRender(); o.codes = T_list(); document.querySelector('#spkOpts [data-spk-asof="day"]').click(); document.querySelector('[data-spk-clrall]').click(); await T_nap(80); return o; }, NM[2]);
  check('切前一天：注意股換成那一天公布的', eq(d2.codes, ATT1.map((x) => x[0])), d2);

  // ===== E. ETF 專區 =====
  const e1 = await ev(async () => { const o = {}; T_tab('sts'); document.querySelector('[data-etf-on]').click(); await T_until(() => EFL.now && PCFE.d.now && SPK.P && SPK.P.etf); o.tabs = [...document.querySelectorAll('#sptTabs button')].map((x) => x.textContent); o.tab0 = SPK.tab; T_tab('sts'); await T_until(() => ['w', 'm'].every((k) => PCFE[k].now) && ['d', 'w', 'm'].every((k) => PMFE[k].now) && document.querySelector('#spkList td.sn')); await T_nap(200); spkRender(); const w = T_count('b'), C = STS.p.src.C; Object.assign(o, { rows: T_rows(), w, my: [...C.m], used: { d: C.L.d.map((x) => x.n), w: C.L.w.map((x) => x.n), m: C.L.m.map((x) => x.n) }, line: T_txt('#sptBody'), hd: T_hd(), no: C.no.length }); [...document.querySelectorAll('[data-etf-kd]')].find((x) => /^債券/.test(x.textContent)).click(); await T_nap(60); o.kd = T_rows().map((r) => r[0]); o.bar = T_txt('#spkIcBar'); document.querySelector('[data-etf-kdx]').click(); await T_nap(50); document.querySelector('[data-etf-on]').click(); await T_nap(80); o.back = [SPK.tab, T_rows().length]; document.querySelector('[data-etf-on]').click(); await T_nap(80); o.again = SPK.tab; document.querySelector('[data-etf-on]').click(); await T_nap(80); return o; });
  { const d = same(e1, ETFS); check('ETF 專區也有這一頁：只算 ETF、只數技術那五頁（日線 ' + e1.used.d.length + ' 個，沒有籌碼的），跟一顆一顆算的一樣；沒填量門檻＝不限；沒有「沒資料」的雜訊', eq(e1.tabs.slice(0, 2), ['多方統計', '量價']) && e1.tab0 === 'pv' && !d.length && e1.rows.length === ETFS.length && e1.rows.every((r, i) => /^0091/.test(r[0]) && (!i || r[1] <= e1.rows[i - 1][1])) && !e1.used.d.some((n) => /^(大主力|內部|外部|散戶|海撈)/.test(n)) && !e1.no && /ETF/.test(e1.line), { n: d.length, ex: d.slice(0, 2), names: diffN(e1), tabs: e1.tabs, rows: e1.rows.length, no: e1.no, line: e1.line }); }
  check('ETF 的欄位有類型、自營，沒有分點主力那幾欄；選類型就只列那一種；回到股票、再打開，兩邊停在哪一頁各記各的', e1.hd.includes('類型') && e1.hd.includes('符合(多)') && e1.hd.includes('自營') && !e1.hd.includes('主力') && eq(srt(e1.kd), srt(ETFS.filter((c, i) => KINDS[i % KINDS.length] === '債券'))) && eq(e1.back, ['sts', cnt((i) => volOf(i) >= 500)]) && e1.again === 'sts', { hd: e1.hd, kd: e1.kd, back: e1.back, again: e1.again });

  // ===== F. 三種寬度不破版 =====
  const wide = [];
  for (const [w, h] of [[1366, 768], [1536, 864], [1920, 1080]]){
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(100);
    wide.push(...await ev(async (w) => { const bad = []; for (const s of ['b', 's']){ T_side(s); T_tab('sts'); await T_nap(60); const box = document.getElementById('spkConds'), R = document.querySelector('.spk-rcol').getBoundingClientRect(), l = document.getElementById('spkList').getBoundingClientRect(), at = w + s;
        if (box.scrollWidth > box.clientWidth + 1) bad.push([at, '左右捲']); if (box.scrollHeight > box.clientHeight + 1) bad.push([at, '上面那一塊要捲', box.scrollHeight, box.clientHeight]); if (l.height < 250 || l.bottom > R.bottom + 1) bad.push([at, '名單太矮', Math.round(l.height)]);
        [...document.querySelectorAll('.sts-b > div, .sts-h > *, #spkVol, #sptTabs button, #sptTech > *')].filter((x) => x.offsetParent).forEach((x) => { const q = x.getBoundingClientRect(); if (q.right > R.right + 1 || q.left < R.left - 1) bad.push([at, '超出', x.textContent.slice(0, 20)]); });
        const vis = [...document.querySelectorAll('#spkList th')].filter((x) => x.getBoundingClientRect().right <= R.right + 1).length; if (vis < 12) bad.push([at, '看得到的欄位太少', vis]);
        if (document.getElementById('spkList').querySelector('tr[data-spk-code]').getBoundingClientRect().height > 46) bad.push([at, '一列太高']); } T_side('b'); return bad; }, w));
    if (SHOTS) await page.screenshot({ path: SHOTS + '/stats-' + w + '.png' });
  }
  check('1366、1536、1920：上面不用捲、名單夠高、主要欄位都看得到、沒有超出去', !wide.length, wide);
  const wide2 = [];
  for (const [w, h] of [[1366, 768], [1536, 864], [1920, 1080]]){
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(100);
    wide2.push(...await ev(async (w) => { const bad = []; for (const s of ['b', 's']){ T_side(s); T_tab('sts'); SPK.sel[s] = s === 'b' ? ['主力連買3天', '均線・站上月線'] : ['主力連賣3天', '均線・在月線下']; spkRender(); await T_nap(60); const at = w + s, R = document.querySelector('.spk-rcol').getBoundingClientRect(), box = document.getElementById('spkConds'), L = () => document.getElementById('spkList').getBoundingClientRect(), tabs = () => new Set([...document.querySelectorAll('#sptTabs button')].map((x) => Math.round(x.getBoundingClientRect().top))).size, out = () => [...document.querySelectorAll('#spkSel .spt-r > *, #sptTabs button')].filter((x) => { const q = x.getBoundingClientRect(); return q.width && (q.right > R.right + 1 || q.left < R.left - 1); }).map((x) => x.textContent.slice(0, 20));
        if (!T_rows().length) bad.push([at, '沒有名單']); if (box.scrollHeight > box.clientHeight + 1) bad.push([at, '統計那一頁：上面要捲', box.scrollHeight, box.clientHeight]); if (L().height < 250 || L().bottom > R.bottom + 1) bad.push([at, '統計那一頁：名單太矮', Math.round(L().height)]); if (out().length) bad.push([at, '超出', out()]); { const b = [...document.querySelectorAll('#sptTabs button')].map((x) => { const g = document.createRange(); g.selectNodeContents(x.firstChild); return g.getBoundingClientRect(); }), gap = b.slice(1).map((q, i) => (Math.abs(q.top - b[i].top) < 4 ? q.left - b[i].right : 99)); if (tabs() > (w >= 1920 ? 1 : 2)) bad.push([at, '分頁排太多排', tabs()]); if (Math.min(...gap) < 7) bad.push([at, '分頁的字擠在一起', Math.min(...gap)]); if (Math.min(...b.map((q) => q.height)) < 17) bad.push([at, '分頁的字太小']); }
        T_tab('main'); await T_nap(60); const h1 = L().height, t1 = tabs(); if (out().length) bad.push([at, '別頁：超出', out()]); if (t1 > (w >= 1920 ? 1 : 2)) bad.push([at, '別頁：分頁排太多排', t1]); T_off(); await T_nap(60); if (h1 < L().height - 2) bad.push([at, '開著統計看別頁：名單比平常矮', Math.round(h1), Math.round(L().height)]); SPK.sel[s] = []; } T_side('b'); return bad; }, w));
  }
  check('點了兩個條件也不破版：統計那一頁上面不用捲、名單夠高；看別頁時名單跟平常一樣高；分頁的字分得開（1920 一排、窄的兩排）', !wide2.length, wide2);
  if (SHOTS){ await ev(async (n) => { T_off(); T_tab('pv'); [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === n).click(); await T_nap(100); }, NM[2]); await page.screenshot({ path: SHOTS + '/stats-att.png' }); await ev(() => { document.querySelector('[data-spk-clrall]').click(); }); }
  const words = await ev(() => { const G = JSON.stringify(GUIDE_MORE) + JSON.stringify(guideTermsAll()); return ['多方統計', '空方統計', '熱門股', '當沖率百大', '注意股', '符合(多)'].filter((x) => G.indexOf(x) < 0); });
  check('新手教學、名詞解釋有寫多方統計、空方統計、熱門股、當沖率百大、注意股', !words.length, words);
  await page.setViewportSize({ width: 1536, height: 900 });
  const top = (s) => ev(async (s) => { T_side(s); T_tab('sts'); await T_nap(60); return T_rows().slice(0, 100); }, s), want5 = await top('b'), want5s = await top('s');
  const fresh = await ev(() => { T_side('b'); T_off(); const L0 = LMP.data, any = [...L0.rows.values()][0], n = (vol, date) => { LMP.data = Object.assign({}, L0, { date: date || L0.date, rows: new Map([...L0.rows, ['9998', Object.assign({}, any, { code: '9998', name: '新上市', vol, v20: null })]]) }); try { let r = null; stsAside(() => { r = stsRank('b', spkBuild('b'), [], null).codes; }); return [r.length, r.filter((c) => c === '9998').length]; } finally { LMP.data = L0; } };
    return { none: BND.now.rows.has('9998'), big: n(900), small: n(100), old: n(900, '2020-01-02') }; });
  check('剛上市、K 棒還不夠算位階的（只有天燈那份有）：當天 500 張以上就列進統計、只列一次；不到 500 張、或那一份是別天的就不列', !fresh.none && fresh.big[1] === 1 && fresh.big[0] === fresh.small[0] + 1 && fresh.small[1] === 0 && fresh.old[1] === 0, fresh);
  await ctx.close();

  // ===== G. 讀不到、還沒有的 =====
  { const s2 = { off: ['w'], exOff: true, errs: st.errs }, N = await open(browser, s2);
    const n = await N.page.evaluate(async (NM) => { await T_ready(); T_tab('sts'); await T_full(); await T_nap(150); spkRender(); const o = { t: T_txt('#sptBody'), tip: [...document.querySelectorAll('#sptBody .sts-w')].map((x) => x.title).join(), n: T_rows().length }; T_tab('pv'); await T_until(() => PXF.off); await T_nap(80); spkRender(); o.b = NM.map((x) => [...document.querySelectorAll('#sptBody [data-spk-c]')].find((y) => y.dataset.spkC === x).querySelector('b').textContent); return o; }, NM);
    check('週線那份後端沒有：日線、月線照算，寫「另外幾個沒有資料，不算」和是哪些；後端沒有當沖、注意股那份：那兩顆寫「—」，熱門股照算', n.n > 100 && /月線 \d+ 個/.test(n.t) && /另外 \d+ 個沒有資料，不算/.test(n.t) && /（.+）/.test(n.tip || '') && /^\d+$/.test(n.b[0]) && n.b[1] === '—' && n.b[2] === '—', n); await N.ctx.close(); }

  // ===== H. 看盤版面 =====
  { const s3 = { errs: st.errs }, B = await open(browser, s3, { path: '/', ls: { spkPrefs: JSON.stringify({ side: 'b', sel: { b: [], s: [] }, x: { vol: 5000, volBy: 'a' }, tab: 'pv', tf: 'd', pv: 2, etf: 1, e: { sel: { b: [], s: [] }, x: { vol: 0 }, tab: 'pv' } }) } }), b = B.page, bv = (f, a) => b.evaluate(f, a);
    await bv(() => { window.T_brows = () => [...document.querySelectorAll('#xqbQuote .xqb-stk-tbl.sts tr.xqb-stk-r')].map((t) => [t.dataset.xqbCode, t.querySelector('td.sn') ? +t.querySelector('td.sn').textContent : t.querySelector('td.sx') ? t.querySelector('td.sx').textContent : '']); });
    const g0 = await bv(async () => { openXqBoard(); xqb.qtab = 'sta'; xqbRenderQuote(); await T_until(() => document.querySelector('[data-sts-open]') && STK.a.chips, 200); await T_nap(200); const o = { first: [...document.querySelector('.xqb-stk-strats').children].slice(0, 5).map((x) => x.textContent), tbl: !!document.querySelector('#xqbQuote .xqb-stk-tbl.sts'), w: !!PCF.w.now }; document.querySelector('.xqb-stk-strats [data-sts-open="n"]').click(); await T_until(() => T_brows().length >= 100, 250); await T_until(() => BMP.data && STS.bc.b && STS.bc.b.C && ['d', 'w', 'm'].every((k) => PCF[k].now && PMF[k].now), 250); xqbRenderQuote(); await T_nap(100); return Object.assign(o, { rows: T_brows(), bar: T_txt('.sts-bar'), w2: !!PCF.w.now }); });
    check('看盤版面盤後選股：「多方統計」是最前面那一組，按了才讀週線月線、列前 100 檔', /多方統計/.test(g0.first[0]) && /前 100 檔/.test(g0.first[1]) && !g0.tbl && !g0.w && g0.w2 && g0.rows.length === 100 && /當天成立的多方條件數/.test(g0.bar), { first: g0.first, n: g0.rows.length, bar: g0.bar, w: [g0.w, g0.w2] });
    check('看盤版面的前 100 檔跟選股頁一模一樣（同一檔、同一個數字）；選股頁自己設的量門檻、ETF 專區不影響', eq(g0.rows, want5), { a: g0.rows.slice(0, 5), b: want5.slice(0, 5), diff: g0.rows.filter((r, i) => !eq(r, want5[i])).length });
    await b.hover('#xqbQuote .xqb-stk-tbl.sts tr.xqb-stk-r:nth-child(1) td.sn'); await b.waitForTimeout(80);
    if (SHOTS) await b.screenshot({ path: SHOTS + '/stats-board.png' });
    const g1 = await bv(async () => { const w = () => T_nap(80), o = { tip: !document.getElementById('stsTip').hidden && T_txt('#stsTip').slice(0, 40) }; document.querySelector('.xqb-stk-tbl.sts [data-sts-sort="vol"]').click(); await w(); const i = [...document.querySelectorAll('.xqb-stk-tbl.sts th')].findIndex((x) => x.dataset.stsSort === 'vol'); o.vol = [...document.querySelectorAll('.xqb-stk-tbl.sts tr.xqb-stk-r')].map((t) => +t.children[i].textContent.replace(/,/g, '')); o.same = T_brows().map((r) => r[0]).sort(); document.querySelector('.xqb-stk-tbl.sts [data-sts-sort="sn"]').click(); document.querySelector('[data-stk-side="s"]').click(); await T_until(() => T_brows().length >= 100); await w(); o.s = T_brows();
      document.querySelector('.xqb-stk-strats [data-sts-open="att"]').click(); await T_until(() => PXF.now && T_brows().length); await w(); o.att = T_brows(); document.querySelector('.xqb-stk-strats [data-sts-open="dt"]').click(); await w(); o.dt = T_brows(); document.querySelector('.xqb-stk-strats [data-sts-open="hot"]').click(); await w(); o.hot = T_brows().map((r) => r[0]).sort();
      document.querySelector('.sts-bar [data-sts-open]').click(); await w(); o.off = !document.querySelector('.xqb-stk-tbl.sts') && !STK.sts; document.querySelector('.xqb-stk-strats [data-sts-open="n"]').click(); await w(); const x = document.querySelector('[data-stk-strat]:not([data-stk-strat=""])'); x.click(); await w(); o.strat = [!!STK.sts, STK.strat === x.dataset.stkStrat]; return o; });
    check('看盤版面：滑到數字上也列得出來；換排序只在這 100 檔裡換；切空方跟選股頁的空方一樣；再按一次、點別的策略都會回到原本的名單', /符合 \d+ 個多方條件/.test(g1.tip || '') && down(g1.vol) && eq(g1.same, srt(g0.rows.map((r) => r[0]))) && eq(g1.s, want5s) && g1.off && eq(g1.strat, [false, true]), Object.assign({}, g1, { vol: g1.vol.slice(0, 5), same: g1.same.length, s: g1.s.slice(0, 3), w: want5s.slice(0, 3) }));
    check('看盤版面也有熱門股、當沖率百大、注意股，名單跟選股頁一樣（注意股寫第幾款、當沖率由大到小）', eq(g0.first.slice(2).map((x) => x.replace(/[▾▴\d…—]/g, '').trim()), ['熱門股', '當沖率百大', '注意股']) && eq(g1.att.map((r) => r[0]), attW) && g1.att.some((r) => r[1] === '第三、四款') && eq(srt(g1.dt.map((r) => r[0])), srt(dgo.map((x) => x[0]))) && g1.dt[0][1] === dgo[0][2].toFixed(1) && eq(g1.hot, hot), { f: g0.first, att: g1.att, dt: g1.dt.slice(0, 3), hot: g1.hot.length });
    await B.ctx.close(); }
  for (const ph of ['iPhone 13', 'iPad Pro 11 landscape']){
    const s4 = { errs: st.errs }, M = await open(browser, s4, { path: '/', phone: ph });
    const m = await M.page.evaluate(async () => { await T_nap(1200); return { ok: stsBoardOk(), el: !!document.querySelector('[data-sts-open], .sts-b, table.sts'), txt: /多方統計（|空方統計（/.test(document.body.innerText), w: !!PCF.w.now }; });
    check(ph + '：沒有這一組、也沒有多讀週線月線', !m.ok && !m.el && !m.txt && !m.w && !s4.q.some((x) => /^ex|:[wm]$/.test(x)), Object.assign(m, { q: s4.q })); await M.ctx.close();
  }

  // ===== I. 盤中、收盤後籌碼還沒公布、讀不到 =====
  { const full = await (async () => { const w = world(CODES, PREV, 32); w.chips.dates = w.chips.institutionalDates = [PREV, PP]; return w; })(), w2 = world(CODES, PP, 33), ok = CODES.filter((c, i) => volOf(i) >= 500);
    const cmp = (N, late) => N.page.evaluate((late) => { const o = {}; for (const s of ['b', 's']){ T_side(s); T_tab('sts'); spkRender(); const W = new Map(T_count(s, late ? new Function('n', 'tab', 'g', 'return (' + late + ')(n, tab, g)') : null).got), a = T_rows(); o[s] = { n: a.length, codes: a.map((r) => r[0]).sort(), bad: a.filter((r) => (W.get(r[0]) || [0, 0, 0]).reduce((x, y) => x + y, 0) !== r[1]).length, sum: a.reduce((x, r) => x + r[1], 0) }; } T_side('b'); o.t = T_txt('#sptBody'); return o; }, late || '');
    const go = async (o) => { const s6 = { errs: st.errs }, N = await open(browser, s6, o); await N.page.evaluate(async () => { await T_ready(); T_tab('sts'); await T_full(); await T_nap(200); spkRender(); }); return N; };
    // 早上九點零五分：位階那份是今天的、量還很小；條件和籌碼都還是前一個交易日的
    const lv = JSON.parse(JSON.stringify(W0.band)); lv.session = lv.live = true; lv.asOf = '09:05:00'; lv.prevDate = PREV; lv.rows.forEach((r) => { r[4] = Math.round(r[4] * 0.02); r[6] = 0.1; });
    const L = await go({ now: '2026-12-17T01:05:00Z', w0: Object.assign({}, full, { band: lv }), w1: w2, by: { [PREV]: full, [PP]: w2 } }), l = await cmp(L);
    check('盤中：量門檻用「條件那一天」的成交量（跟技術那五頁一樣），不拿剛開盤的量去篩，名單不會只剩幾檔；數字跟一顆一顆按鈕算的一樣', eq(l.b.codes, srt(ok)) && eq(l.s.codes, srt(ok)) && !l.b.bad && !l.s.bad, { b: [l.b.n, l.b.bad], s: [l.s.n, l.s.bad], want: ok.length });
    check('盤中：寫清楚條件和量門檻是哪一天的', /12\/16/.test(l.t) && /12\/17/.test(l.t), l.t);
    const lx = await L.page.evaluate(async () => { const o = {}; T_chg('#spkVol', '1000'); await T_nap(50); o.all = T_rows().length; T_tab('main'); await T_nap(40); [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === '外資買超').click(); await T_nap(50); o.fi = T_list().sort(); document.querySelector('[data-spk-clrall]').click(); T_tab('sts'); await T_nap(50); return o; }), v1k = (c) => volOf(CODES.indexOf(c)) >= 1000;
    check('盤中：自己打了量門檻、再點籌碼條件，也是用條件那一天的量篩一次就好，不會被剛開盤的量篩成 0 檔', lx.all === CODES.filter(v1k).length && eq(lx.fi, srt(CODES.filter((c) => v1k(c) && full.chips.stocks[c].foreign > 0))) && lx.fi.length > 50, [lx.all, lx.fi.length]);
    if (SHOTS) await L.page.screenshot({ path: SHOTS + '/stats-live.png' });
    await L.ctx.close();
    // 下午三點半：技術條件已經是今天的，主力、外資、投信、融資、收集派發還是前一個交易日的 → 籌碼條件先不算（千張大戶一週公布一次、營收、EPS 照算）
    const pcOf = (asOf) => ({ d: Object.assign({}, W0.pc.d, { asOf: Object.assign({}, W0.pc.d.asOf, asOf) }), w: W0.pc.w, m: W0.pc.m }), old = { inst: PREV, margin: PREV, lend: PREV, hedge: PREV, holder: '2026-12-11' }, by = { [PREV]: full, [PP]: w2 };
    const A = await go({ now: '2026-12-17T07:30:00Z', w0: Object.assign({}, W0, { chips: full.chips, bm: full.bm, bc: full.bc, pc: pcOf(old) }), w1: w2, by });
    const chipAll = "(n, tab, g) => (/^(籌碼|大主力|內部|外部|散戶|海撈)・/.test(n) && !/千張大戶/.test(n)) || /^(籌碼連[買賣]|外資・投信|老師主力（分點）)$/.test(g) || (tab === 'st' && ['b', 's'].some((s) => bndDefs(s).some((x) => x[0] === n && x[2]))) || (tab === 'k' && /主力/.test(n))";
    const a = await cmp(A, chipAll), a0 = await cmp(A);
    check('收盤後、籌碼還沒公布：技術條件用今天的，籌碼條件不拿前一個交易日的充數（多方、空方都是）', a.b.n === ok.length && !a.b.bad && !a.s.bad && a0.b.bad > 100, { b: [a.b.n, a.b.bad], s: [a.s.n, a.s.bad], all: a0.b.bad });
    const FD = (p) => p.evaluate(() => { let ok = null; const o = { no: [], ok: [] }; document.querySelectorAll('#sptBody .sts-fd > *').forEach((x) => { if (x.matches('b.n')) ok = 'no'; else if (x.matches('b.y')) ok = 'ok'; else if (x.matches('.sts-f')) o[ok].push([x.textContent, x.title, x.classList.contains('ok')]); }); return o; }), af = await FD(A.page);
    check('更新狀態那一列：還沒到的排在「未更新」後面、每一種寫大約幾點，滑上去寫現在到哪一天，再寫幾個條件先不算', /籌碼更新狀態（12\/17）未更新/.test(a.t) && /\d+ 個條件先不算/.test(a.t) && eq(af.no.map((x) => x[0]), ['外資・投信 約 17:00', '權證 約 18:00', '主力分點 約 19:15', '收集派發 約 半夜 12:30', '融資・融券 約 22:15', '借券 約 23:00']) && af.no.every((x) => /現在只到 12\/16/.test(x[1]) && !x[2]) && eq(af.ok.map((x) => x[0]), ['千張大戶 每週六']), { t: a.t, af });
    await A.page.clock.setFixedTime(new Date('2026-12-17T10:00:00Z')); const al = (await A.page.evaluate(() => { spkRender(); })) || await FD(A.page);
    check('過了大約的時間半小時還沒到，寫「晚到了」；還沒到時間的照寫幾點', al.no[0][0] === '外資・投信 晚到了' && al.no[2][0] === '主力分點 約 19:15', al);
    const nt = []; for (const t of ['2026-12-17T16:20:00Z', '2026-12-17T17:10:00Z']){ await A.page.clock.setFixedTime(new Date(t)); await A.page.evaluate(() => { spkRender(); }); nt.push((await FD(A.page)).no.map((x) => x[0])); }
    check('收集派發半夜才公布：過了十二點還寫約 半夜 12:30，不寫晚到；再過半小時沒到才寫。前一晚的其他幾種是晚到', nt[0].includes('收集派發 約 半夜 12:30') && nt[0].includes('借券 晚到了') && nt[1].includes('收集派發 晚到了'), nt);
    await A.page.clock.setFixedTime(new Date('2026-12-17T10:00:00Z')); await A.page.evaluate(() => { spkRender(); });
    if (SHOTS) await A.page.screenshot({ path: SHOTS + '/stats-noon.png' });
    await A.ctx.close();
    // 傍晚：外資、投信已經是今天的，分點主力、融資、權證還沒到
    const E = await go({ now: '2026-12-17T09:30:00Z', w0: Object.assign({}, W0, { bm: full.bm, bc: full.bc, pc: pcOf({ margin: PREV, lend: PREV, hedge: PREV }) }), w1: full, by });
    const part = "(n, tab, g) => /^(大主力|籌碼)・/.test(n) || (/^內部・/.test(n) && !/^內部・外資/.test(n)) || /^(海撈・|外部・(資券|借券)|散戶・(收集|派發|4取))/.test(n) || g === '老師主力（分點）' || (/^籌碼連[買賣]$/.test(g) && !/^外資＋投信|⑤/.test(n)) || (tab === 'st' && ['b', 's'].some((s) => bndDefs(s).some((x) => x[0] === n && x[2] && x[2] !== 3))) || (tab === 'k' && /主力/.test(n))";
    const e = await cmp(E, part);
    check('傍晚法人先到：外資、投信的開始算，要等分點主力、融資、權證的還是先不算', e.b.n === ok.length && !e.b.bad && !e.s.bad && e.b.sum > a.b.sum, { b: [e.b.n, e.b.bad], s: [e.s.n, e.s.bad], sum: [a.b.sum, e.b.sum] });
    const ef = await FD(E.page);
check('傍晚：外資・投信換到「已更新」那邊，其他還是「未更新」', eq(ef.ok.map((x) => x[0]), ['外資・投信', '千張大戶 每週六']) && ef.no.length === 5, ef);
    if (SHOTS) await E.page.screenshot({ path: SHOTS + '/stats-evening.png' });
    const hf = await E.page.evaluate((bc) => { const t = stsDays().t, half = Object.keys(bc.rows).slice(0, 40), rows = {}; half.forEach((c) => { rows[c] = bc.rows[c]; }); const was = BCF.data, one = () => { spkRender(); const x = [...document.querySelectorAll('#sptBody .sts-f')].find((e) => /^收集派發/.test(e.textContent)); return [x.textContent, x.title, x.classList.contains('ok')]; };
      BCF.data = bcParse(Object.assign({}, bc, { date: t, rows, late: 38 })); const o = [one()]; BCF.data = bcParse(Object.assign({}, bc, { date: t, late: 3 })); o.push(one()); BCF.data = was; spkRender(); return o; }, full.bc);
    check('收集派發只先到一部分：寫「先到 N 檔」，滑上去寫還有幾檔在補；只差幾檔的不寫', hf[0][0] === '收集派發 先到 40 檔' && hf[0][2] && /還有 38 檔正在補/.test(hf[0][1]) && hf[1][0] === '收集派發' && hf[1][2], hf);
    await E.ctx.close();
    // 後端整個讀不到，過一下又好了
    const s7 = { errs: st.errs, bad: /pick-|band-board|lamp4|broker|chips-daily|inst-rank/ }, X = await open(browser, s7, { path: '/pick' });
    const x0 = await X.page.evaluate(async () => { await T_until(() => PCF.d.err && BND.err && LMP.err); T_tab('sts'); STS.p.t0 = 1; await T_until(() => PMF.d.err && PCF.w.err); await T_nap(100); STS.p.t0 = 1; spkRender(); const o = { list: T_txt('#spkList') }; document.querySelector('[data-spk-clrall]').click(); T_off(); T_tab('pv'); await T_until(() => PXF.err); [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === STS_ATT).click(); await T_nap(80); spkRender(); o.att = T_txt('#spkList'); return o; });
    check('資料讀不到：寫「讀不到，會自己再試」，不會叫人把量門檻調小；注意股也不會一直停在「讀取中」', /讀不到/.test(x0.list) && !/量門檻調小/.test(x0.list) && /讀不到/.test(x0.att), x0); await X.ctx.close();
    const s8 = { errs: st.errs, bad: s7.bad }, Y = await open(browser, s8, { path: '/' });
    const y0 = await Y.page.evaluate(async () => { openXqBoard(); xqb.qtab = 'sta'; xqbRenderQuote(); await T_until(() => document.querySelector('[data-sts-open]') && BND.err); const o = {}, txt = () => [...document.querySelectorAll('.sts-bar, .sts-bar ~ *')].map((x) => x.textContent).join('|'); document.querySelector('[data-sts-open="n"]').click(); STS.x.t0 = 1; await T_until(() => PMF.m.err && PCF.w.err); STS.x.t0 = 1; STS.bc = {}; xqbRenderQuote(); o.n = txt(); document.querySelector('[data-sts-open="att"]').click(); await T_until(() => PXF.err); await T_nap(900); o.att = txt(); return o; });
    s8.bad = null; await Y.page.clock.runFor(45e3); await Y.page.waitForTimeout(400); await Y.page.clock.runFor(12e3); await Y.page.waitForTimeout(200);
    const y1 = await Y.page.evaluate(() => document.querySelectorAll('#xqbQuote .xqb-stk-tbl.sts tr.xqb-stk-r').length);
    check('看盤版面讀不到也寫清楚，好了以後自己會出來，不用重按', /讀不到/.test(y0.n) && !/今天沒有/.test(y0.n) && /讀不到/.test(y0.att) && !/讀取中/.test(y0.att) && y1 === ATT.length, { y0, y1 }); await Y.ctx.close(); }

  // ===== K. 統計跟別頁的條件交集（2026-12-31）。要剩哪幾檔，直接用編的原始資料算，不看網頁算的 =====
  { const s9 = { errs: st.errs }, K = await open(browser, s9), kv = (f, a) => K.page.evaluate(f, a), raw = (tf, k, W) => new Set((W || W0.pc)[tf].conds[k].map((i) => (W || W0.pc)[tf].codes[i])), at = (c) => CODES.indexOf(c), keep = (...f) => srt(CODES.filter((c) => f.every((x) => (x instanceof Set ? x.has(c) : x(c))))), v5 = (c) => volOf(at(c)) >= 500;
    const ON = '均線・站上月線', FI = '外資買超', LG = 'K線・長紅K', M3 = '主力連買3天', m = raw('d', 'ma_on20_u'), mw = raw('w', 'ma_on20_u'), mm = raw('m', 'ma_on20_u'), kl = raw('d', 'k_long_u'), fi = (c) => W0.chips.stocks[c].foreign > 0, m3 = (c) => W0.bm.rows[c][1] >= 3 && avOf(at(c)) >= 500, stu = new Set(W0.lamp.rows.filter((r) => r[9].every((x) => x > 0)).map((r) => r[0]));
    const help = () => K.page.evaluate(() => {
      window.T_tap = async (n) => { const t = SPK.tabs.find((x) => x.k !== 'sts' && x.rows.some((r) => r[1].some((y) => y.n === n))); if (!t) throw new Error('沒有 ' + n); if (SPK.tab !== t.k) T_tab(t.k); [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === n).click(); await T_nap(40); };
      window.T_see = () => { const b = document.querySelector('#sptTabs [data-spk-tab="sts"]'); return { on: !!document.querySelector('#spkList table.sts'), rows: T_rows(), all: T_rows().map((r) => (STS.p.src && STS.p.src.C.m.get(r[0]) || [0, 0, 0, 0])[3]), list: T_list().sort(), tab: SPK.tab, btn: b.className, ck: getComputedStyle(b, '::after').content, bg: getComputedStyle(b).backgroundColor, cnt: T_txt('#spkSel .spk-cnt'), head: T_txt('#spkSel'), body: document.querySelectorAll('#sptBody [data-spk-c]').length, sel: SPK.sel[SPK.side].slice(), msg: T_txt('#spkList .spk-empty'), key: SPK.code }; };
      window.T_op = async (n, v) => { T_chg('#spkSel select[data-spk-op="' + n + '"]', v); await T_nap(40); }; });
    await kv(async () => { await T_ready(); document.querySelector('[data-spk-clrall]').click(); T_tab('sts'); await T_full(); await T_nap(200); spkRender(); }); await help();
    const see = (f, a) => kv(new Function('a', 'return (async () => { await (' + f + ')(a); await T_nap(40); return T_see(); })()'), a), base = await kv(() => T_see()), good = (g, want) => g.on && eq(srt(g.rows.map((r) => r[0])), want) && want.length > 0 && g.cnt === want.length + ' 檔' && g.rows.every((r, i) => r[1] === g.all[i] && (!i || r[1] <= g.rows[i - 1][1])), sm = (g, want) => ({ n: g.rows.length, want: want.length, cnt: g.cnt, on: g.on, tab: g.tab, head: g.head.slice(0, 160) });
    const k0 = await see(() => T_tab('ma'));
    check('統計打開以後按別的分頁：上面換成那一頁的條件，下面還是統計；「多方統計」保持亮著（淡藍底＋✓），正在看的是另一頁', k0.on && k0.tab === 'ma' && k0.body > 10 && eq(k0.list, base.list) && base.rows.length === CODES.filter(v5).length && /sts-on/.test(k0.btn) && !/\bon\b/.test(k0.btn.replace('sts-on', '')) && /✓/.test(k0.ck) && k0.bg !== 'rgba(0, 0, 0, 0)' && /\bon\b/.test(base.btn.replace('sts-on', '')), { tab: k0.tab, body: k0.body, btn: [k0.btn, base.btn], ck: k0.ck, bg: k0.bg, n: k0.rows.length });
    const k1 = await see((n) => T_tap(n), ON), w1 = keep(m, v5), k2 = await see((n) => T_tap(n), M3), w2 = keep(m, m3, v5);
    check('點一個條件（均線那頁）、再點一個（主力籌碼那頁）：只留兩邊都符合的，照「符合」由多到少，「符合」的數字不變', good(k1, w1) && good(k2, w2) && k1.tab === 'ma' && k2.tab === 'main' && w2.length < w1.length && /多方統計＋已選 2 個條件/.test(k2.head), [sm(k1, w1), sm(k2, w2)]);
    const k3 = await see(async (n) => { await T_tap(n[0]); await T_tap(n[1]); await T_op(n[1], 'x'); }, [FI, LG]), w3 = keep(m, m3, fi, (c) => !kl.has(c), v5), k4 = await see(async (n) => { await T_op(n[0], 'o'); await T_op(n[1], 'o'); }, [M3, FI]), w4 = keep(m, (c) => m3(c) || fi(c), (c) => !kl.has(c), v5), k5 = await see(async () => { T_chg('#spkSel [data-spk-orn]', '2'); await T_nap(40); }), w5 = keep(m, m3, fi, (c) => !kl.has(c), v5);
    check('且、或、排除、或的至少符合幾項都能改', good(k3, w3) && good(k4, w4) && good(k5, w5) && w4.length > w5.length, [sm(k3, w3), sm(k4, w4), sm(k5, w5)]);
    const k6 = await see(async (n) => { document.querySelector('#spkSel [data-spk-clear]').click(); await T_nap(30); await T_tap(n); T_chg('#spkSel [data-spk-tfc]', 'w'); }, ON), w6 = keep(mw, v5), k7 = await see(async () => { T_chg('#spkSel [data-spk-tfc]', 'x'); }), w7 = keep(m, mw, mm, v5);
    check('換成週線、日週月共振也一樣交集', good(k6, w6) && good(k7, w7) && w7.length < w6.length, [sm(k6, w6), sm(k7, w7)]);
    const k8 = await see(async (n) => { document.querySelector('#spkSel [data-spk-clear]').click(); await T_nap(30); await T_tap(n); T_chg('#sptTech [data-spk-tech]', 'stu'); }, FI), w8 = keep(fi, stu, v5), k9 = await see(async () => { document.querySelector('#spkSel [data-spk-techx]').click(); document.querySelector('#spkIcBar [data-spk-icpop]').click(); await T_until(() => document.querySelector('#spkIcPop [data-spk-ic]')); window.T_ic = [...document.querySelectorAll('#spkIcPop [data-spk-ic]')].map((x) => x.textContent); document.querySelector('#spkIcPop [data-spk-ic]').click(); await T_nap(40); document.querySelector('[data-spk-icx]').click(); }), ic = await kv(() => ({ t: T_ic, c: SPI.list.find((g) => g.k === SPK.ic[0]).codes })), w9 = keep(fi, new Set(ic.c), v5), w8b = keep(fi, v5);
    check('技術篩選、細產業跟條件一起套；細產業清單上的「符合幾檔」、旁邊的全市場幾檔也是交集以後的', good(k8, w8) && good(k9, w9) && k9.head.includes('全市場 ' + w8b.length + ' 檔') && ic.t.some((x) => x.includes('符合 ' + w9.length + '／')), [sm(k8, w8), sm(k9, w9), k9.head, ic.t]);
    const k10 = await see(async () => { document.querySelector('[data-spk-icclr]').click(); await T_nap(30); T_chg('#spkVol', '3000'); }), w10 = keep(fi, (c) => volOf(at(c)) >= 3000), k11 = await see(async () => { T_chg('#spkVol', ''); T_chg('[data-spk-wg]', 'g1'); }), w11 = keep(fi, new Set(CODES.slice(0, 20)), v5);
    check('量門檻、自選股分組也一起套', good(k10, w10) && good(k11, w11), [sm(k10, w10), sm(k11, w11)]);
    // 每一頁拿兩顆：統計的檔數＝平常的名單（量門檻以外都一樣）
    const k12 = await kv(async () => { document.querySelector('[data-spk-clrall]').click(); const o = { bad: [], n: 0 }; for (const t of SPK.tabs.map((x) => x.k).filter((k) => k !== 'sts')){ T_tab('sts'); await T_nap(20); T_tab(t); await T_nap(20); const a = [...document.querySelectorAll('#sptBody [data-spk-c]')].filter((x) => +x.querySelector('b').textContent > 8).slice(0, 2).map((x) => x.dataset.spkC); if (!a.length) continue; for (const n of a) [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === n).click(); await T_nap(20); const s = T_rows().map((r) => r[0]).sort(), g = spkIn(() => sptGate(STS.p.src.C.t, 500, false)).has, on = !!document.querySelector('#spkList table.sts') || /沒有/.test(T_txt('#spkList')); T_off(); await T_nap(20); const all = (SPK.codes || []).filter((c) => g.has(c)).sort(); o.n += 1; if (!on || s.join() !== all.join() || SPK.tab !== t || SPK.sel.b.length !== a.length) o.bad.push([t, a, s.length, all.length, on]); document.querySelector('[data-spk-clrall]').click(); await T_nap(10); } return o; });
    check('每一頁各點兩顆：統計留下的，跟平常名單點一樣的條件是同一批（只差量門檻）；關掉統計停在原本那一頁、條件都還在', !k12.bad.length && k12.n >= 11, k12);
    const k13 = await kv(async (n) => { const o = {}; T_tab('sts'); await T_tap(n); T_tab('sts'); await T_nap(30); o.a = T_see(); T_off(); await T_nap(30); o.b = T_see(); T_tab('sts'); document.querySelector('[data-spk-clrall]').click(); T_off(); await T_nap(30); o.c = T_see(); o.noX = !document.querySelector('[data-sts-off]'); return o; }, ON);
    check('在統計那一頁按「關掉統計」：換到第一個有點條件的分頁、列平常的名單；什麼都沒點＝主力籌碼', k13.a.on && k13.a.tab === 'sts' && !k13.b.on && k13.b.tab === 'ma' && eq(k13.b.sel, [ON]) && !/sts-on/.test(k13.b.btn) && eq(k13.b.list, w1) && !k13.c.on && k13.c.tab === 'main' && k13.noX, [k13.a.tab, k13.b.tab, k13.b.btn, k13.b.list.length, w1.length, k13.c.tab]);
    // 快選、我的條件、空方訊號那一頁、上榜次數
    const k14 = await kv(async (n) => { const o = {}; T_tab('sts'); await T_nap(30); const q = document.querySelector('#spkQr [data-spk-c]'); o.n = q.dataset.spkC; q.click(); await T_nap(40); o.q = T_see(); o.m = [...SPK.P.by[o.n].m.keys()]; q.isConnected; document.querySelector('[data-spk-clrall]').click(); await T_tap(n); window.prompt = () => '編的一組'; document.querySelector('#spkSel [data-spk-save]').click(); await T_nap(40); document.querySelector('[data-spk-clrall]').click(); T_tab('sts'); document.querySelector('#spkAct [data-spk-menu], #spkQk [data-spk-menu]').click(); await T_nap(40); document.querySelector('#spkMenu [data-spk-load]').click(); await T_nap(60); o.l = T_see();
      document.querySelector('[data-spk-clrall]').click(); T_tab('opp'); await T_nap(30); const x = [...document.querySelectorAll('#sptBody [data-spk-c]')].find((y) => +y.querySelector('b').textContent > 20); o.xn = x.dataset.spkC; x.click(); await T_nap(40); o.x = T_see(); o.xm = [...SPK.P.by[o.xn].m.keys()]; document.querySelector('[data-spk-clrall]').click(); T_tab('main'); await T_nap(30); document.querySelector('[data-twk-open]').click(); await T_nap(60); o.tw = [!!SPK.tw, !!document.querySelector('#spkList table.sts')]; T_tab('sts'); await T_nap(40); o.tw2 = [!!SPK.tw, !!document.querySelector('#spkList table.sts')]; return o; }, ON);
    check('開著統計時點最上面的快選、載入「我的條件」：不離開統計，直接交集；空方訊號那一頁點了＝先排除', k14.q.tab === 'sts' && /多方統計＋已選 1 個條件/.test(k14.q.head) && eq(srt(k14.q.rows.map((r) => r[0])), srt(k14.m.filter(v5))) && k14.l.tab === 'sts' && eq(k14.l.sel, [ON]) && good(k14.l, w1) && good(k14.x, keep((c) => !k14.xm.includes(c), v5)), { q: [k14.n, k14.q.rows.length, k14.m.length, k14.q.head.slice(0, 80)], l: sm(k14.l, w1), x: [k14.xn, sm(k14.x, keep((c) => !k14.xm.includes(c), v5))] });
    check('上榜次數打開照舊蓋在上面；按「多方統計」回到統計', eq(k14.tw, [true, false]) && eq(k14.tw2, [false, true]), [k14.tw, k14.tw2]);
    // 換了條件才重挑第一檔；↑↓、點一列照舊
    const k15 = await kv(async (n) => { const o = {}, in1 = new Set(n.w1), r = T_rows().map((x) => x[0]), a = r.find((c) => in1.has(c) && c !== r.find((y) => in1.has(y))), b = r.find((c) => !in1.has(c)), hit = async (c) => { document.querySelector('#spkList tr[data-spk-code="' + c + '"]').children[2].click(); await T_nap(30); }; await hit(a); await T_tap(n.on); o.keep = SPK.code === a; await T_tap(n.on); await hit(b); await T_tap(n.on); o.first = SPK.code === T_rows()[0][0] && SPK.code !== b; return o; }, { w1, on: ON });
    check('加了條件：正在看的那一檔還符合就不動，不符合才換成第一檔', k15.keep && k15.first, k15);
    // 多方↔空方、重新整理
    const k16 = await kv(async () => { const o = {}; T_side('s'); await T_nap(60); o.s0 = T_see(); await T_tap('均線・在月線下'); o.s = T_see(); T_side('b'); await T_nap(60); o.b = T_see(); return o; });
    check('換空方：還是統計（空方統計），用空方自己點的條件；換回多方，多方的條件還在', k16.s0.on && !k16.s0.sel.length && k16.s0.rows.length === CODES.filter(v5).length && k16.s.on && /空方統計＋已選 1 個條件/.test(k16.s.head) && eq(srt(k16.s.rows.map((r) => r[0])), keep(raw('d', 'ma_on20_d'), v5)) && good(k16.b, w1), [k16.s0.rows.length, k16.s.rows.length, k16.s.head.slice(0, 60), sm(k16.b, w1)]);
    const pf = await kv(() => { T_tab('k'); return JSON.parse(localStorage.getItem('spkPrefs')); });
    await K.page.reload({ waitUntil: 'domcontentloaded' });
    const k17 = await kv(async () => { for (let i = 0; i < 200 && !(typeof SPK !== 'undefined' && document.querySelector('#spkList td.sn')); i++) await new Promise((r) => setTimeout(r, 60)); await new Promise((r) => setTimeout(r, 400)); spkRender(); return { tab: SPK.tab, on: !!document.querySelector('#spkList table.sts'), list: [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => x.dataset.spkCode).sort(), btn: document.querySelector('#sptTabs [data-spk-tab="sts"]').className }; });
    check('重新整理：統計還開著、停在原本那一頁、條件也在', pf.sts === 1 && pf.tab === 'k' && k17.on && k17.tab === 'k' && eq(k17.list, w1) && /sts-on/.test(k17.btn), { pf: [pf.sts, pf.tab], k17: Object.assign(k17, { list: k17.list.length }), w: w1.length });
    if (SHOTS) await K.page.screenshot({ path: SHOTS + '/stats-and.png' });
    await K.ctx.close();
    // 舊的存法（只有 tab＝sts）；ETF 專區；週線那份沒有
    const s10 = { off: ['w'], errs: st.errs }, Q = await open(browser, s10, { ls: { spkPrefs: JSON.stringify({ side: 'b', sel: { b: [ON], s: [] }, x: {}, tab: 'sts', tf: 'd', pv: 2 }) } }), qv = (f, a) => Q.page.evaluate(f, a);
    const o0 = await qv(async () => { await T_ready(); await T_full(); await T_nap(200); spkRender(); return { tab: SPK.tab, on: !!document.querySelector('#spkList table.sts'), list: T_list().sort() }; });
    check('以前存的（只記「停在多方統計那一頁」）讀得懂：打開就是統計，點過的條件直接交集', o0.on && o0.tab === 'sts' && eq(o0.list, w1), [o0.tab, o0.on, o0.list.length, w1.length]);
    const o1 = await qv(async (n) => { const o = {}, w = () => T_nap(50); T_chg('#spkSel [data-spk-tfc]', 'w'); await w(); o.a = [T_txt('#spkList'), T_txt('#spkSel .spk-cnt'), T_rows().length]; T_off(); await w(); o.n = [T_txt('#spkList'), T_txt('#spkSel .spk-cnt')]; T_tab('sts'); await w(); T_chg('#spkSel select[data-spk-op]', 'x'); await w(); o.x = [T_rows().length, T_txt('#spkSel')]; document.querySelector('#spkIcBar [data-spk-icpop]').click(); await T_until(() => document.querySelector('#spkIcPop [data-spk-ic]')); document.querySelector('#spkIcPop [data-spk-ic]').click(); await w(); o.ic = [T_rows().map((r) => r[0]).sort(), T_txt('#spkSel'), SPI.list.find((g) => g.k === SPK.ic[0]).codes]; document.querySelector('[data-spk-icclr]').click(); document.querySelector('[data-spk-icx]').click(); await w(); T_chg('#spkSel select[data-spk-op]', 'a'); T_chg('#spkSel [data-spk-tfc]', 'd'); await w(); return o; }, ON);
    check('「且」的條件沒有資料：0 檔，寫的字跟平常的名單一樣；改成排除＝先不算，其他照列', o1.a[2] === 0 && /週・均線・站上月線/.test(o1.a[0]) && eq(o1.a.slice(0, 2), o1.n) && o1.a[1] === '還沒有資料' && o1.x[0] === CODES.filter(v5).length && /沒有資料，先不算/.test(o1.x[1]), o1);
    check('排除的條件沒有資料、又選了細產業：照列那個細產業的，「全市場幾檔」寫的是真的數字', eq(o1.ic[0], keep(new Set(o1.ic[2]), v5)) && o1.ic[1].includes('全市場 ' + CODES.filter(v5).length + ' 檔') && !/undefined|NaN/.test(o1.ic[1]), [o1.ic[0].length, o1.ic[1]]);
    const o2 = await qv(async () => { const o = {}, F = PCF.d.now; PCF.d.now = null; STS.p.t0 = 1; spkRender(); o.t = T_txt('#spkList'); o.c = T_txt('#spkSel .spk-cnt'); PCF.d.now = F; STS.p.t0 = 0; spkRender(); o.back = T_rows().length; T_chg('#spkVol', '9999999'); await T_nap(40); o.z = T_txt('#spkList'); T_chg('#spkVol', ''); await T_nap(40); return o; });
    check('條件還在讀：寫讀取中，不先列錯的；一檔都沒有：寫是哪個條件、套了多少量門檻', /點的條件裡有的還在讀資料/.test(o2.t) && o2.c === '讀取中…' && o2.back === w1.length && /沒有符合「均線・站上月線」的股票（還套了當日量 9,999,999 張以上）/.test(o2.z), o2);
    const o3 = await qv(async (n) => { const o = {}; document.querySelector('[data-etf-on]').click(); await T_until(() => EFL.now && PCFE.d.now && SPK.P && SPK.P.etf); await T_nap(80); o.t0 = [SPK.tab, SPK.sts]; T_tab('sts'); await T_until(() => PCFE.m.now && ['d', 'w', 'm'].every((k) => PMFE[k].now) && document.querySelector('#spkList td.sn')); T_tab('ma'); await T_nap(40); [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === n).click(); await T_nap(60); o.a = T_list().sort(); o.on = !!document.querySelector('#spkList table.sts'); o.kn = [...document.querySelectorAll('[data-etf-kd]')].map((x) => x.textContent.trim()); const k = [...document.querySelectorAll('[data-etf-kd]')].find((x) => /^股票型/.test(x.textContent)); k.click(); await T_nap(50); o.k = T_list().sort(); o.kn2 = [...document.querySelectorAll('[data-etf-kd]')].map((x) => x.textContent.trim()); T_off(); await T_nap(40); o.n = T_list().sort(); document.querySelector('[data-etf-on]').click(); await T_nap(60); o.back = [SPK.tab, SPK.sts, !!document.querySelector('#spkList table.sts')]; return o; }, ON);
    { const em = raw('d', 'ma_on20_u', W0.etf.pc), wa = srt(ETFS.filter((c) => em.has(c))), kd = (k) => wa.filter((c) => KINDS[ETFS.indexOf(c) % KINDS.length] === k), wk = kd('股票型');
      check('ETF 專區也能交集（類型一起套，每一種後面的檔數也對）；開不開統計，股票和 ETF 各記各的', eq(o3.t0, ['pv', false]) && o3.on && eq(o3.a, wa) && wa.length > 2 && eq(o3.k, wk) && eq(o3.n, wk) && o3.kn.includes('債券 ' + kd('債券').length) && eq(o3.kn, o3.kn2) && eq(o3.back, ['sts', true, true]), Object.assign(o3, { wa: wa.length, wk: wk.length })); }
    await Q.ctx.close(); }

  // ===== J. 2000 檔的時間 =====
  { const big = Array.from({ length: 2000 }, (_, i) => String(95001 + i)), s5 = { errs: st.errs }, T = await open(browser, s5, { w0: world(big, DATE, 5), w1: world(big, PREV, 6) }), t = T.page;
    await t.evaluate(async () => { await T_ready(); T_tab('sts'); await T_full(); await T_nap(300); });
    const ms = async (f, n) => { const a = []; for (let i = 0; i < n; i++){ const x = process.hrtime.bigint(); await t.evaluate(f); a.push(Number(process.hrtime.bigint() - x) / 1e6); } a.sort((p, q) => p - q); return a[Math.floor(a.length / 3)]; };   // 頁面裡的時鐘是假的：從外面量，扣掉來回
    const idle = await ms('1', 15);
    const calc = await ms("spkIn(() => { SPT_MEMO.delete('stsN'); stsTable(stsView('b', SPK.P), 'b', STS.p, true); });", 9) - idle, again = await ms(() => { spkRender(); }, 11) - idle, n = await t.evaluate(() => [STS.p.src.C.m.size, T_rows().length]);
    console.log('        2000 檔：統計從頭算（含排序、' + n[1] + ' 列的表）' + calc.toFixed(1) + ' 毫秒、平常每一輪（含整頁）' + again.toFixed(1) + ' 毫秒');
    check('2000 檔：從頭算一次 100 毫秒內、資料沒變的那一輪 100 毫秒內', n[0] > 1900 && n[1] === 300 && calc < 100 && again < 100, { calc, again, n });
    const ps = await t.evaluate(async () => { T_off(); const k = Object.keys(SPK.P.N.by).find((x) => { const c = SPK.P.N.by[x]; return c && c.m && !c.opp && c.m.size > 400; }), g = () => { const e = document.querySelector('.spk-pos'); return [e.textContent, e.title]; }; SPK.sel.b = [k]; SPK.key = ''; spkRender(); await T_nap(60); const a = g(), total = SPK.total, n = SPK.rows.length, few = Object.keys(SPK.P.N.by).find((x) => { const c = SPK.P.N.by[x]; return c && c.m && !c.opp && c.m.size > 3 && c.m.size < 290; }); if (few) SPK.sel.b = [few]; else SPK.total = SPK.rows.length; if (few){ SPK.key = ''; spkRender(); } else { document.getElementById('spkStock')._h = ''; sdxHeadPut(); } await T_nap(60); return { a, total, n, b: g() }; });
    check('符合的比列出來的多：左邊「第幾檔」後面寫全部有幾檔，滑鼠停著看得到為什麼；列得完的不寫', ps.n === 300 && ps.total > 400 && /^(第 \d+／|前 )300 檔（共 \d+）$/.test(ps.a[0]) && ps.a[0].includes('（共 ' + ps.total + '）') && /名單只列前 300 檔/.test(ps.a[1]) && !/共 \d+）/.test(ps.b[0]) && !ps.b[1], ps);
    await T.ctx.close(); }

  // ===== K. 2027-01-02 例行檢查找到的幾個小毛病 =====
  { const s6 = { errs: st.errs }, T = await open(browser, s6), t = T.page; await t.setViewportSize({ width: 1366, height: 768 });
    await t.evaluate(async () => { await T_ready(); await T_nap(200); });
    // 「策略」那一欄＝多方（空方）統計的日線＝大盤產業的「策略」，滑鼠停著的清單也是那幾個
    for (const side of ['b', 's']){
      const r = await t.evaluate(async (side) => {
        T_side(side); await T_nap(60); const C = Object.values(SPK.P.N.by).find((c) => c && c.m && !c.opp && !/^(週|月)・/.test(c.n) && c.m.size > 40 && c.m.size < 200), rd = () => { const i = [...document.querySelectorAll('#spkList th')].findIndex((x) => x.dataset.spkSort === 'n'); return [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => [x.dataset.spkCode, +x.children[i].textContent, x.children[i].title.split('、').filter(Boolean).length]); };
        SPK.sel[side] = [C.n]; SPK.sortK = 'n'; SPK.sortAsc = false; T_tab('sts'); await T_full(); await T_nap(80);
        const s = [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => [x.dataset.spkCode, +x.querySelector('td.sn').getAttribute('aria-label').match(/日線 (\d+)/)[1]]); T_off(); await T_nap(80); SDX.ofc = {}; const z = sdxOf(side), l = rd(); SPK.sortK = 'val';
        return { l, s, z: l.map((x) => (z.get(x[0]) || [0])[0]) };
      }, side), sm = new Map(r.s), nm = side === 's' ? '空方' : '多方';
      check(nm + '名單的「策略」＝' + nm + '統計的日線＝大盤產業的「策略」；滑鼠停著的清單一樣多個；照它排就是由多到少', r.l.filter((x) => sm.has(x[0])).length > 30 && r.l.every((x, i) => (!sm.has(x[0]) || x[1] === sm.get(x[0])) && x[1] === r.z[i] && x[1] === x[2] && (!i || x[1] <= r.l[i - 1][1])) && new Set(r.l.map((x) => x[1])).size > 5, [r.l.slice(0, 4), r.s.slice(0, 4), r.z.slice(0, 4)]);
    }
    // 外資、投信：那一天那個市場到齊了才寫 0
    const fz = await t.evaluate(async (codes) => {
      T_side('b'); const d0 = STK.a.chips, d = Object.assign({}, d0, { stocks: Object.assign({}, d0.stocks) }), [a, b, c] = codes, mk = { [a]: '上市', [b]: '上櫃', [c]: '興櫃' }, rh = rhState.data, g = () => codes.map((x) => { const r = spkIn(() => spkRows('b', SPK.P, [x]).rows[0]); return [r.fi, r.ti, r.rt].map((v) => (v === null ? '—' : v)).join('/'); }), two = (n) => ({ rows: n, source: 'x' });
      codes.forEach((x) => { delete d.stocks[x]; }); STK.a.chips = d; rhState.data = { _rows: codes.filter((x) => mk[x]).map((x) => ({ code: x, name: x, market: mk[x] })) }; const o = {};
      d.mkAdded = 900; d.mkErr = false; d.sources = { TSE: two(1300), OTC: two(870) }; o.all = g(); d.sources = { TSE: two(1300) }; o.tse = g(); d.sources = { OTC: two(870) }; o.otc = g(); d.sources = {}; o.none = g();
      d.sources = { TSE: two(1300), OTC: two(870) }; d.mkErr = true; o.err = g(); d.mkErr = false; rhState.data = null; o.nomk = g();
      STK.a.chips = d0; rhState.data = rh; return o;
    }, [CODES[0], CODES[1], CODES[2], CODES[3]]), NO = '—/—/—', OK = '0/0/0';
    check('外資、投信沒有進出：那一天那個市場的法人資料到齊了才寫 0；上市、上櫃分開看，只到一邊就只有那一邊寫；興櫃、不知道哪個市場、還沒公布、全市場那份沒讀到照舊寫「—」', eq(fz.all, [OK, OK, NO, NO]) && eq(fz.tse, [OK, NO, NO, NO]) && eq(fz.otc, [NO, OK, NO, NO]) && [fz.none, fz.err, fz.nomk].every((x) => eq(x, [NO, NO, NO, NO])), fz);
    // 注意股：6 碼、91 開頭的存託憑證不列；4 碼的 91xx 照列
    const at = await t.evaluate(async (c) => { SPK.sel.b = ['量價・注意股']; SPK.key = ''; spkRender(); await T_until(() => PXF.now && !PXF.job); PXF.now = stsExParse({ status: 'ok', date: STK.a.chips.date, daytrade: null, attention: { date: STK.a.chips.date, markets: { TSE: STK.a.chips.date, OTC: STK.a.chips.date }, rows: [[c[0], 'TSE', [1], '甲'], ['919901', 'TSE', [8], '乙'], [c[1], 'OTC', [1], '丙'], ['919902', 'TSE', [8], '丁']] } }); SPK.sel.b = ['量價・注意股']; T_tab('pv'); SPK.key = ''; spkRender(); await T_nap(60); return { l: T_list().sort(), btn: ([...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === '量價・注意股') || { textContent: '' }).textContent }; }, [CODES[3], CODES[7]]);
    check('注意股：沒有名稱、沒有價格的 6 碼存託憑證不列，按鈕上的檔數也不算', eq(at.l, [CODES[3], CODES[7]].sort()) && /2$/.test(at.btn.trim()), at);
    // 5日占%：四捨五入是 0 的
    const sh = await t.evaluate(async (c) => { [[c[0], 1], [c[1], -1], [c[2], 900]].forEach((x) => { Object.assign(BMF.data.rows[x[0]], { d5: x[1], sh: 900000 }); }); SPK.sel.b = ['量價・注意股']; PXF.now.at.m = new Map(c.map((x) => [x, { k: [1], t: '', d: '' }])); SPK.sxK = 'msh'; SPK.sxA = false; SPK.key = ''; spkRender(); await T_nap(60); const i = [...document.querySelectorAll('#spkList th')].findIndex((x) => x.dataset.spkSort === 'msh'); SPK.sxK = ''; return [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => [x.dataset.spkCode, x.children[i].textContent, x.children[i].className]); }, CODES.slice(20, 23));
    check('5日占%：不到 0.005% 的寫 0.00、不上色（不寫 +0.00、-0.00），排序照原本的值', eq(sh, [[CODES[22], '+0.10', 'up'], [CODES[20], '0.00', ''], [CODES[21], '0.00', '']]), sh);
    // 打開預估名單、上榜次數：按的那一顆還看得到；自己捲走以後重畫不拉回來
    for (const q of ['[data-twk-open]', '[data-slv-open]']){
      const v = await t.evaluate(async (q) => { T_tab('main'); await T_nap(40); const c = document.getElementById('spkConds'), e = () => c.querySelector(q), see = () => { const r = e().getBoundingClientRect(); return [r.top + 2, r.bottom - 2].every((y) => { const h = document.elementFromPoint(r.left + r.width / 2, y); return !!h && !!h.closest(q); }); };   // 黏在上面的分頁列蓋住的不算看得到
        if (!e()) return null;
        c.scrollTop += Math.max(0, e().getBoundingClientRect().bottom - c.getBoundingClientRect().bottom + 2); const h0 = c.clientHeight, s0 = see(); e().click(); await T_nap(60); const sb = document.getElementById('spkSel'); sb.style.minHeight = (sb.offsetHeight + c.clientHeight - 110) + 'px'; spkRender(); await T_nap(60); const tk = () => document.getElementById('sptTech').offsetHeight, o = { s0, h0, h1: c.clientHeight, see: see(), page: [scrollY, document.getElementById('spkPage').scrollTop], lo: tk() };
        c.scrollTop = 0; sb.style.minHeight = (sb.offsetHeight + 15) + 'px'; spkRender(); await T_nap(60); o.h2 = c.clientHeight; o.top = c.scrollTop; T_tab('ind'); await T_nap(40); o.ind = tk(); T_tab('main'); await T_nap(40); sb.style.minHeight = ''; e().click(); await T_nap(60); o.end = tk(); return o; }, q);
      check((q.includes('slv') ? '預估名單' : '上榜次數') + '：資料到了、上面那一塊變矮，按的那一顆整顆還看得到（太矮就先收起技術篩選那一排，換分頁、關掉就回來），整頁不動；自己捲走以後，再變矮也不會拉回來', v && v.s0 && v.h1 < v.h0 && v.see && eq(v.page, [0, 0]) && v.h2 < v.h1 && v.top === 0 && v.lo === 0 && v.ind > 0 && v.end > 0, v);
    }
    // 右上角「選項」：螢幕裝得下就整份看得到，裝不下在裡面捲
    const mn = async () => t.evaluate(async () => { const m = document.getElementById('spxMenu'); if (m.hidden) [...document.querySelectorAll('#spkPage button')].find((x) => /^選項/.test(x.textContent.trim()) && x.offsetParent).click(); await T_nap(80); const r = m.getBoundingClientRect(); return { cut: m.scrollHeight - m.clientHeight, bot: Math.round(r.bottom), h: innerHeight }; });
    const m1 = await mn(); await t.setViewportSize({ width: 1366, height: 560 }); const m2 = await mn();
    check('「選項」：1366×768 整份看得到、不用捲；更矮的螢幕在裡面捲，不會超出畫面', m1.cut <= 1 && m1.bot <= m1.h && m2.cut > 1 && m2.bot <= m2.h, [m1, m2]);
    await T.ctx.close(); }
  check('沒有網頁錯誤', !st.errs.length, st.errs);
  await browser.close();
  const bad = results.filter((x) => !x).length;
  console.log('\n' + (bad ? bad + ' 項沒過' : '全部通過') + '（' + results.length + ' 項，' + Math.round((Date.now() - t00) / 1000) + ' 秒）');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
