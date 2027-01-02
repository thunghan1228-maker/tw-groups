// 名單「幾檔」旁邊的「只看有股期」本機檢查（2027-01-01 使用者：「多方統計幾檔，那旁邊要有一個篩選，打勾的話就秀出只有股期的股票」）。125 項，整支約 70 秒，分開跑比較好：PART=p 約 25 秒、b 約 6 秒、m 約 40 秒。
// 載入 src/index.js 產生的網頁，用 Playwright 當成正式站打開；資料全部是這支自己編的（股票 91xx～94xx、ETF 0091xx），哪幾檔有股期也是這支自己指定的，不會送請求出去。
// 檢查：平常不勾＝跟以前一樣；勾了＝只剩有股期的，而且是「先篩再取前幾檔」（有股期的故意排在 300 檔、120 檔、100 檔後面）；檔數寫法、那顆會變色；條件按鈕上的檔數不變；
//   上一檔、下一檔跟著篩過的走，圖上那檔被篩掉時圖不動、寫一聲；不算條件（清除拿不掉、不會存進我的條件）；0 檔時的「看全部」；重新整理還在、多方空方同一個；
//   多方統計（單獨、加條件）、上榜次數、預估名單、ETF 專區、看盤版面（盤後、盤中、統計、熱門股、上榜次數、預估）、手機（直、橫、首頁的我的條件和選股統計）、iPad（直、橫）；契約取消了、後端名單卻還寫著有股期的股票不算；電腦滑鼠停著連點兩下回得來；手機上榜次數的「最近一週、上一週」不能被蓋住。
// 跑法：node build/assemble.js && node scripts/pick_fut_check.js      PART=p（選股頁）／b（看盤版面）／m（手機、iPad）      要留截圖：SHOTS=/某個資料夾
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const O = 'https://tw-groups.judystock.workers.dev', SHOTS = process.env.SHOTS || '', PART = process.env.PART || 'pbmk', DATE = '2026-12-17', PREV = '2026-12-16', DS = ['2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', PREV, DATE];
const results = [], eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), srt = (a) => a.slice().sort();
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1400))); }

// ---- 假資料：380 檔，每一檔主力、外資都連買 5 天（一個條件就點得出全部），成交值每一檔都不一樣 ----
const N = 380, CODES = Array.from({ length: N }, (_, i) => String(9101 + i)), nm = (c) => '測試' + c, IX = new Map(CODES.map((c, i) => [c, i]));
const px = (i) => 20 + (i * 7) % 60, vol = (i) => (i % 19 === 4 ? 300 : 700 + ((i * 1373) % 9001)), val = (c) => px(IX.get(c)) * vol(IX.get(c)), odd = (c) => IX.get(c) % 2 === 1;
const BYVAL = CODES.slice().sort((a, b) => val(b) - val(a) || (a < b ? -1 : 1));
// 有股期的 34 檔：成交值最小的 20 檔（不先篩的話永遠排不進前 300、前 120、前 100）＋前面挑 14 檔。三種來源都要認得：表裡有股期、表裡只有小型、只有後端說有
const FUT = BYVAL.slice(-20).concat(BYVAL.filter((_, i) => i < 280 && i % 20 === 5)), VIA = (c) => ['s', 'm', 'api'][FUT.indexOf(c) % 3], F = new Set(FUT);
const ETFS = Array.from({ length: 24 }, (_, i) => '0091' + String(10 + i)), EFUT = ETFS.filter((_, i) => i % 5 === 2);
const BM_COLS = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'], LAMP_F = ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], BAND_F = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'];
const EF = ['code', 'name', 'mkt', 'kind', 'close', 'chg', 'pct', 'vol', 'v20', 'vr', 'value', 'foreign', 'trust', 'dealer'];
function world(date){
  const bm = {}, lamp = [], band = [], cs = {};
  CODES.forEach((c, i) => { const p = px(i), v = vol(i), pct = ((i * 31) % 90 - 40) / 10, f = odd(c) ? 400 + i : -300 - i, d = 200 + i;
    bm[c] = [nm(c), 5, d, d * 3, d * 5, d * 9, d * p / 10, d * p / 3, d * p, v, v * 5, v * 10, v * 20, Math.max(v, 700), 90000, p, pct]; lamp.push([c, nm(c), p, pct, v, i % 7 === 0 ? 4 : 1, 0, 1, [0, 0, 0, 0, 1], [1, 1, 1, 1], v]);
    band.push([c, nm(c), p, pct, v, Math.round(v / 2), 2, 3, 2, 0.5, 20, 1, 0, 5, 1, v, 1]);
    cs[c] = { name: nm(c), group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: f > 0 ? 5 : -5, trust: 0, dealer: 0, total: 0, retail: 0 }, close: p, prevClose: p - 1, changePct: pct, volume: v, foreign: f, trust: 10, dealer: 0, total: f + 10, retail: -f - 10, mf: { net: 1, pct: 1 } }; });
  return { bm: { status: 'ok', date, updated: date + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: BM_COLS, rows: bm }, lamp: { status: 'ok', date, complete: true, windows: [13, 21, 34, 55], fields: LAMP_F, rows: lamp }, band: { status: 'ok', date, live: false, session: false, asOf: null, fields: BAND_F, rows: band },
    chips: { status: 'ok', date, dates: [DATE, PREV], institutionalDates: [DATE, PREV], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: cs } };
}
const W0 = world(DATE), W1 = world(PREV);
// 上榜次數、預估名單：60 檔，有股期的 FUT 裡取 6 檔，其他取沒有股期的
const TWF = FUT.slice(0, 6), TWN = CODES.filter((c) => !F.has(c)).slice(0, 54), TW = TWN.slice(0, 40).concat(TWF, TWN.slice(40));
const streak = { status: 'ok', date: DATE, complete: true, builtAt: '', note: '', fields: ['code', 'name', 'm', 'a', 'close', 'last', 't', 'k', 'x'], days: DS.map((d, i) => (i ? { date: d, chips: DS[i - 1], state: 'ok', main: 'ok', hold: 'ok' } : { date: d, chips: null, state: 'base' })),
  rows: TW.map((c, j) => { const on = DS.map((_, i) => (i && (i >= 4 || j % 3 === 0) ? 1 : 0)); return [c, nm(c), on, DS.map((_, i) => 50 + j + i / 2), 52.5 + j, DATE, on.map(() => 0), on, on]; }) };
const LIVE = TW.map((c, j) => [c, nm(c), 100, 1.2, j % 5 === 1 ? 300 : 5000, 4000, 1, 0, 1, j % 2, j % 5 === 2 ? 101 : null, 95, 'm', 1, -1, null, j % 2]), live = { status: 'ok', date: DATE, phase: 'next', base: PREV, state: 'ok', main: 'ok', asOf: '13:30:00', fields: ['code', 'name', 'price', 'chg', 'vol', 'v20', 'm', 't', 'k', 'was', 'need', 'keep', 'src', 'x', 'needT', 'keepT', 'wasX'], rows: LIVE };
// 上櫃的：每三檔一檔。沒有這一份（otc 沒帶）＝還不知道，那時候只畫按鈕、不寫數字、不篩
const OTC = CODES.filter((_, i) => i % 3 === 1), O3 = new Set(OTC);
const etf = { status: 'ok', date: DATE, prev: PREV, fields: EF, note: '', instDate: DATE, rows: ETFS.map((c, i) => [c, nm(c), i % 4 === 3 ? '櫃' : '市', i % 2 ? '股票型' : '債券', 20 + i, 1, 1, 9000 - i * 100, 5000, 1.2, 50 - i, 10, 5, 1]) };
const COND = [{ n: '測試組', side: 'b', c: ['主力連買3天'], ts: 1 }];
let html = '';
async function open(browser, st, o){
  o = o || {}; st.errs = [];
  const dv = o.dev ? Object.assign({}, devices[o.dev]) : { viewport: o.vp || { width: 1536, height: 900 }, deviceScaleFactor: 1 }; delete dv.defaultBrowserType; if (o.dev && !SHOTS) dv.deviceScaleFactor = 1;
  const ctx = await browser.newContext(Object.assign({ timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, dv));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('seed')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('seed', '1'); } catch (_){} }, Object.assign({ chipAsof: 'day', watchData: JSON.stringify({ data: { groups: [], settings: {}, conds: COND }, version: 0 }), condsIn: '1', spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['主力連買3天'], s: [] }, tab: 'main', tf: 'd', pv: 2 }) }, o.ls || {}));
  await ctx.clock.install({ time: new Date(DATE + 'T14:30:00Z') });
  const J = (r, j, s) => r.fulfill({ status: s || 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(j) }), back = (r) => { const p = new URL(r.request().url()).searchParams; return p.get('date') === PREV || p.get('day') === 'prev'; };
  await ctx.route('**/*', (r) => (r.request().url().startsWith(O) ? r.fallback() : r.fulfill({ status: 204, body: '' })));
  await ctx.route((u) => u.origin === O && !u.pathname.startsWith('/api/'), (r) => { const u = new URL(r.request().url()); return u.pathname === '/' || u.pathname === '/pick' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: /embed=chart/.test(u.search) ? '<!doctype html><title>圖</title><script>function openStockChart(){}</script>' : html }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route((u) => u.origin === O && u.pathname.startsWith('/api/'), (r) => J(r, {}));
  for (const [u, k] of [['chips-daily', 'chips'], ['broker-main', 'bm'], ['lamp4', 'lamp'], ['band-board', 'band']]) await ctx.route('**/api/' + u + '**', (r) => J(r, (back(r) ? W1 : W0)[k]));
  await ctx.route('**/api/stock-models**', (r) => J(r, { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [] }));
  await ctx.route('**/api/tick-runs**', (r) => J(r, { status: 'ok', date: DATE, live: false, session: false, asOf: '', fields: ['code', 'side', 'n', 'lots', 'lit', 'xSide', 'xTime'], rows: [] }));
  await ctx.route('**/api/inst-rank**', (r) => J(r, { status: 'ok', date: DATE, markets: ['OTC', 'TSE'], rows: [] }));
  for (const u of ['broker-count', 'pick-conds', 'pick-ma', 'pick-extra']) await ctx.route('**/api/' + u + '**', (r) => J(r, { detail: 'Not Found' }, 404));
  if (o.otc) await ctx.route('**/api/stock-flags-all**', async (r) => { if (o.otcWait) await o.otcWait; return J(r, { status: 'ok', rows: {}, otc: OTC, infoDate: DATE }); });
  await ctx.route('**/api/stair-streak**', (r) => J(r, streak)); await ctx.route('**/api/stair-live**', (r) => J(r, live)); await ctx.route('**/api/etf-list**', (r) => J(r, etf));
  const page = await ctx.newPage(); page.on('pageerror', (e) => st.errs.push(String(e).slice(0, 300)));
  const boot = async () => {
    await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
    await page.evaluate((fut) => {
      fut.forEach((x) => { if (x[1] === 'api') stockFlags[x[0]] = { hasStockFutures: true, hasMiniStockFutures: false }; else SF_OF_STOCK[x[0]] = { [x[1]]: 'ZZF' }; });
      try { if (SPK.P) spkRender(); } catch (_){}   // 假資料回得很快，塞進去以前名單可能已經畫過一次（那時候 0 檔有股期）
      window.T_nap = (n) => new Promise((r) => setTimeout(r, n));
      window.T_until = async (f, n) => { for (let i = 0; i < (n || 150); i++){ let v = null; try { v = f(); } catch (_){} if (v) return v; await T_nap(60); } return null; };
      window.T_ready = () => T_until(() => SPK.P && STK.a.chips && BMF.data && LMP.data && BND.now && SPK.rows.length);
      window.T_list = (q) => [...document.querySelectorAll((q || '#spkList') + ' tr[data-spk-code],' + (q || '#spkList') + ' tr[data-xqb-code]')].map((x) => x.dataset.spkCode || x.dataset.xqbCode);
      window.T_txt = (q) => ((document.querySelector(q) || {}).textContent || '').replace(/\s+/g, ' ').trim();
      window.T_fb = (q) => [...document.querySelectorAll((q || '#spkSel') + ' [data-fut-only]')].filter((x) => x.offsetParent)[0] || null;
      window.T_b = (q) => { const b = T_fb(q); if (!b) return null; const r = b.getBoundingClientRect(), g = getComputedStyle(b); return { t: b.textContent.replace(/\s+/g, ''), on: b.getAttribute('aria-pressed') === 'true', bg: g.backgroundColor, h: Math.round(r.height), l: Math.round(r.left), r: Math.round(r.right), cut: b.scrollWidth > b.clientWidth + 1, edge: [3, r.height - 3].every((y) => b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + y))), hit: b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && b.contains(document.elementFromPoint(r.left + 4, r.top + r.height / 2)) && b.contains(document.elementFromPoint(r.right - 4, r.top + r.height / 2)), tip: b.title }; };
      window.T_go = async (q) => { const b = T_fb(q); if (b) b.click(); await T_nap(80); return !!b; };
      window.T_pills = () => [...document.querySelectorAll('#spkQr [data-spk-c],#sptBody [data-spk-c]')].map((x) => x.textContent + x.title).join('|');
      window.T_sel = (a) => { SPK.sel[SPK.side] = a.slice(); SPK.sortK = ''; spkRender(); };
      window.T_over = () => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth;
    }, FUT.map((c) => [c, VIA(c)]).concat(EFUT.map((c) => [c, 's'])));
  };
  await page.goto(O + (o.path || '/pick'), { waitUntil: 'domcontentloaded' }); await boot();
  return { ctx, page, boot, ev: (f, a) => page.evaluate(f, a), shot: async (n) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + n + '.png' }); } };
}
const FBV = BYVAL.filter((c) => F.has(c)), BIG = CODES.filter((c) => vol(IX.get(c)) >= 500), FB = BIG.filter((c) => F.has(c));   // 有股期的照成交值排；量 500 張以上的（統計內定的門檻）

async function partP(browser){   // ===== 選股頁（電腦） =====
  const st = {}, X = await open(browser, st), { ev, page } = X;
  check('頁面開得起來、假資料讀得到', !!(await ev(() => T_ready())), st.errs);
  const a0 = await ev(() => ({ b: T_b(), n: T_txt('#spkSel .spk-cnt'), list: T_list(), pills: T_pills(), code: SPK.code, pos: T_txt('#spkStock .spk-pos'), prefs: localStorage.getItem('spkPrefs') }));
  check('名單上面「N 檔」旁邊有一顆「只看有股期」，後面寫這份名單裡有幾檔有股期；內定不勾', !!a0.b && a0.b.t === '只看有股期' + FUT.length && !a0.b.on && a0.b.hit && !a0.b.cut, a0.b);
  if (!a0.b){ await X.ctx.close(); return false; }
  check('沒勾：跟以前一樣，全部列（380 檔，只列前 300）', a0.n === N + ' 檔' && eq(a0.list, BYVAL.slice(0, 300)), [a0.n, a0.list.length]);
  check('滑鼠停在上面講清楚：股票期貨或小型股票期貨、資料是期交所的', /股票期貨/.test(a0.b.tip) && /小型/.test(a0.b.tip) && /期交所/.test(a0.b.tip), a0.b.tip);
  await X.shot('p_off');
  const nx = BYVAL.slice(0, 300).find((c) => !F.has(c) && c !== a0.code), a1 = await ev(async (c) => { spkPick(c, false); await T_nap(60); await T_go(); return { b: T_b(), n: T_txt('#spkSel .spk-cnt'), list: T_list(), pills: T_pills(), code: SPK.code, out: T_txt('#spkStock .spk-out'), pos: T_txt('#spkStock .spk-pos'), foot: T_txt('#spkList .spk-foot'), top: document.getElementById('spkList').scrollTop }; }, nx);
  check('勾了：只剩有股期的，而且是先篩再取前幾檔（排在 300 檔後面的那 20 檔也列得出來），照成交值排', eq(a1.list, FBV), { n: a1.list.length, want: FBV.length, a: a1.list.slice(0, 8) });
  check('檔數寫「34 檔（共 380 檔）」，那顆會變色', a1.n === FUT.length + ' 檔（共 ' + N + ' 檔）' && a1.b.on && a1.b.bg !== a0.b.bg && a1.b.t === a0.b.t, [a1.n, a1.b]);
  check('條件按鈕上的檔數一個都沒變', a1.pills === a0.pills && a0.pills.length > 50, a1.pills.slice(0, 300));
  check('圖上那一檔被篩掉：圖不動，旁邊寫沒有股期；右邊寫共幾檔', a1.code === nx && /沒有股期/.test(a1.out) && a1.pos === '共 ' + FUT.length + ' 檔', a1);
  await X.shot('p_on');
  const a2 = await ev(async () => { const g = (d) => document.querySelector('#spkStock [data-spk-step="' + d + '"]').click(), o = []; g(1); await T_nap(60); o.push([SPK.code, T_txt('#spkStock .spk-pos')]); g(1); await T_nap(60); o.push([SPK.code, T_txt('#spkStock .spk-pos')]); g(-1); await T_nap(60); o.push([SPK.code, T_txt('#spkStock .spk-pos')]); return o; });
  check('上一檔、下一檔照篩過的名單走，寫第幾／34 檔', eq(a2, [[FBV[0], '第 1／34 檔'], [FBV[1], '第 2／34 檔'], [FBV[0], '第 1／34 檔']]), a2);
  const a3 = await ev(async () => { const pk = JSON.stringify(condPack(SPK.sel.b.slice(), SPK.x, 'b')); const c = document.querySelector('#spkSel [data-spk-clear]'); c.click(); await T_nap(60); const o = { pk, none: [!!T_fb(), T_txt('#spkList')] }; T_sel(['主力連買3天', '外資連買3天']); await T_nap(60); o.two = T_list(); o.n = T_txt('#spkSel .spk-cnt'); o.words = T_txt('#spkSel'); o.prefs = localStorage.getItem('spkPrefs'); o.keys = Object.keys(localStorage).filter((k) => /fut/i.test(k)); return o; });
  check('不是條件：存成我的條件裡沒有它、清除拿不掉它、不算在「已選幾個條件」', !/fut/i.test(a3.pk) && !a3.none[0] && /已選 2 個條件/.test(a3.words) && !/fut/i.test(a3.prefs), a3);
  check('兩個條件交集也一樣', eq(a3.two, FBV.filter(odd)) && a3.n === FBV.filter(odd).length + ' 檔（共 ' + CODES.filter(odd).length + ' 檔）', [a3.n, a3.two.length]);
  // 還沒有任何一檔有股期的名單
  const a4 = await ev(async () => { T_sel(['主力連買3天']); const sv = SPK.P.by['主力連買3天'].m, none = new Map([...sv].filter((x) => !(SF_OF_STOCK[x[0]] || stockFlags[x[0]])).slice(0, 12)), b0 = spkBuild; window.T_b0 = b0; const f = (s) => { const P = b0(s); if (P.by['主力連買3天']) P.by['主力連買3天'] = Object.assign({}, P.by['主力連買3天'], { m: none }); return P; }; spkBuild = f; spkRender(); await T_nap(60); const o = { t: T_txt('#spkList'), n: T_txt('#spkSel .spk-cnt'), all: !!document.querySelector('#spkList [data-fut-all]') }; if (o.all) document.querySelector('#spkList [data-fut-all]').click(); await T_nap(80); o.after = [T_list().length, T_b().on, T_txt('#spkSel .spk-cnt')]; spkBuild = b0; spkRender(); return o; });
  check('一檔都沒有股期：寫「這份名單裡沒有發行股期的股票」，按「看全部」就回到全部', /這份名單裡沒有發行股期的股票/.test(a4.t) && a4.all && a4.n === '0 檔（共 12 檔）' && eq(a4.after, [12, false, '12 檔']), a4);

  // 每一頁
  const a5 = await ev(async () => { await T_go(); const o = [], T = [...document.querySelectorAll('#sptTabs [data-spk-tab]')].map((x) => x.dataset.spkTab).filter((k) => k !== 'sts'); for (const k of T){ document.querySelector('#sptTabs [data-spk-tab="' + k + '"]').click(); await T_nap(20); const b = T_b(); o.push([k, !!b && b.on, SPK.total]); } document.querySelector('#sptTabs [data-spk-tab="main"]').click(); return o; });
  check('切到每一個分頁，勾選都在、都有套用', a5.length >= 13 && a5.every((x) => x[1] && x[2] === FUT.length), a5);

  // 多方統計
  const b0 = await ev(async () => { T_sel([]); document.querySelector('#sptTabs [data-spk-tab="sts"]').click(); await T_until(() => document.querySelector('#spkList td.sn')); await T_go(); const row = () => [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((t) => [t.dataset.spkCode, +t.querySelector('td.sn').textContent]), a = { n: T_txt('#spkSel .spk-cnt'), r: row(), on: T_b().on, t: T_b().t }; await T_go(); return { a, b: { n: T_txt('#spkSel .spk-cnt'), r: row(), on: T_b().on } }; });
  const c0 = new Map(b0.a.r), ok1 = b0.b.r.every((x, i, a) => (!i || a[i - 1][1] >= x[1]) && (!c0.has(x[0]) || c0.get(x[0]) === x[1]));
  check('多方統計（沒點條件）：標題那一排也有；沒勾是全部', b0.a.n === BIG.length + ' 檔' && !b0.a.on && b0.a.t === '只看有股期' + FB.length && b0.a.r.length === 300, [b0.a.n, b0.a.t, BIG.length, FB.length]);
  check('多方統計勾了：有股期、量夠的全部都在（不是從前 300 檔裡面挑），還是照符合幾個由多到少', eq(srt(b0.b.r.map((x) => x[0])), srt(FB)) && ok1 && b0.b.n === FB.length + ' 檔（共 ' + BIG.length + ' 檔）', [b0.b.n, b0.b.r.length]);
  await X.shot('p_sts_on');
  const b1 = await ev(async () => { SPK.sel.b = ['外資連買3天']; spkRender(); await T_nap(80); const o = { l: T_list(), n: T_txt('#spkSel .spk-cnt'), t: T_txt('#spkSel'), on: T_b().on }; document.querySelector('#spkList th[data-sts-sort="price"]').click(); await T_nap(80); o.p = T_list().map((c) => [c]); return o; });
  check('多方統計再加條件：兩邊都符合、又有股期的；換成照別欄排序也是', eq(srt(b1.l), srt(FB.filter(odd))) && b1.n === FB.filter(odd).length + ' 檔（共 ' + BIG.filter(odd).length + ' 檔）' && /多方統計＋已選 1 個條件/.test(b1.t) && eq(srt(b1.p.map((x) => x[0])), srt(FB.filter(odd))), [b1.n, b1.l.length, b1.p.length]);
  await X.shot('p_sts_cond');
  const b2 = await ev(async () => { document.querySelector('[data-sts-off]').click(); document.querySelector('[data-spk-side="s"]').click(); T_sel(['外資連賣3天']); await T_nap(80); const o = { l: T_list(), n: T_txt('#spkSel .spk-cnt'), on: T_b() && T_b().on }; document.querySelector('[data-spk-side="b"]').click(); await T_nap(40); return o; }), sl = CODES.filter((c) => !odd(c));
  check('空方是同一個設定', b2.on && eq(srt(b2.l), srt(sl.filter((c) => F.has(c)))), [b2.n, b2.l.length]);

  // 上榜次數、預估名單（表是別人的，只在外面篩）
  const c1 = await ev(async () => { T_sel(['主力連買3天']); const o = {}; for (const [k, m] of [['tw', true], ['live', 'live']]){ spkTwSet(m); spkRender(); await T_until(() => document.querySelector('#spkList table.twk')); await T_nap(60); const v = (x) => { o[k + x] = { l: T_list(), b: T_b(), h: T_txt('#spkSel'), sum: T_txt('#spkSel .twk-sum'), cat: T_txt('#spkSel .twk-c'), sec: [...document.querySelectorAll('#spkList tr.slv-g')].map((y) => y.textContent), pos: T_txt('#spkStock .spk-pos') }; }; if (T_b().on) await T_go(); v('0'); await T_go(); v('1'); } spkTwSet(false); spkRender(); return o; });
  check('上榜次數：標題那一排有勾選；勾了只剩有股期的，寫「6 檔（共 60 檔）」，上面的總結、分類檔數不變', c1.tw0.l.length === 60 && c1.tw0.b.t === '只看有股期6' && eq(srt(c1.tw1.l), srt(TWF)) && c1.tw1.b.on && c1.tw1.h.includes('6 檔（共 60 檔）') && c1.tw1.sum === c1.tw0.sum && c1.tw1.cat === c1.tw0.cat, c1.tw1);
  check('預估名單一樣，表裡每一段的檔數也跟著', c1.live0.l.length > 50 && eq(srt(c1.live1.l), srt(TWF.filter((c) => c1.live0.l.includes(c)))) && c1.live1.l.length >= 5 && c1.live1.sec.reduce((a, t) => a + +/(\d+) 檔/.exec(t)[1], 0) === c1.live1.l.length && c1.live1.cat === c1.live0.cat, { l: c1.live1.l, sec: c1.live1.sec, n0: c1.live0.l.length });
  { const all = /全部 (\d+)/.exec(c1.live0.cat), up = /會上榜[^\d]*(\d+) 檔/.exec(c1.live1.sec[0]), a = all && all[1], n = up && up[1];
    check('預估名單：勾選上的檔數、標題「N 檔（共 M 檔）」、說明那句、第一段標題都只算「會上榜」的，M＝按鈕「全部 M」', !!a && !!n && c1.live1.b.t === '只看有股期' + n && c1.live1.h.includes(n + ' 檔（共 ' + a + ' 檔）') && c1.live1.sum.includes('有 ' + a + ' 檔會上榜') && c1.live1.sum.includes('有股期的 ' + n + ' 檔') && !c1.live0.sum.includes('有股期的'), { a, n, v: c1.live1 }); }

  // ETF 專區
  const e0 = await ev(async () => { document.querySelector('[data-etf-on]').click(); await T_until(() => EFL.now && document.querySelectorAll('#spkList tr[data-spk-code]').length); await T_nap(60); const o = { on: T_b(), l: T_list(), n: T_txt('#spkSel .spk-cnt'), kn: T_txt('#spkIcBar') }; await T_go(); o.off = T_list(); o.kn0 = T_txt('#spkIcBar'); await T_go(); document.querySelector('[data-etf-on]').click(); await T_nap(60); return o; });
  check('ETF 專區同一顆，字是「只看有期貨」；類型後面的檔數不變', e0.on && e0.on.t === '只看有期貨' + EFUT.length && eq(e0.l, EFUT) && eq(e0.off, ETFS) && e0.n === EFUT.length + ' 檔（共 ' + ETFS.length + ' 檔）' && e0.kn === e0.kn0, e0);
  // 重新整理還在
  await ev(() => T_sel(['主力連買3天'])); await page.reload({ waitUntil: 'domcontentloaded' }); await X.boot(); await ev(() => T_ready());
  const r0 = await ev(async () => { spkRender(); await T_nap(60); return { on: T_b() && T_b().on, l: T_list() }; });
  check('重新整理：勾選還在（這台裝置記住）', r0.on && eq(r0.l, FBV), [r0.on, r0.l.length]);
  // 期交所代號表：取消了的契約不算有股期，但自選股存著的那個代號還認得
  const g0 = await ev(() => ({ gone: typeof SF_GONE === 'object' ? Object.keys(SF_GONE) : null, bad: typeof SF_GONE === 'object' ? Object.keys(SF_GONE).filter((k) => !SF_INFO[k] || Object.values(SF_OF_STOCK).some((x) => x.s === k || x.m === k)) : ['沒有 SF_GONE'], n: Object.keys(SF_OF_STOCK).length }));
  check('契約已經取消的，不算有股期', g0.gone && g0.gone.length > 0 && !g0.bad.length && g0.n > 250, g0);
  const GX = BYVAL.find((c) => !F.has(c)), GY = FUT.find((c) => VIA(c) === 'm'), g2 = await ev(async (a) => {   // 後端那份名單是寫死的，契約取消了還是寫有股期（正式站真的有一檔這樣）
    const o = { real: Object.keys(SF_GONE).map((k) => SF_INFO[k].code).filter((c) => !SF_OF_STOCK[c]).map((c) => { const sv = stockFlags[c]; stockFlags[c] = { hasStockFutures: true, hasMiniStockFutures: null }; const x = [fufHas(c), stkFlagsOf(c).hasStockFutures]; if (sv) stockFlags[c] = sv; else delete stockFlags[c]; return x; }) };
    SF_INFO.ZYF = { kind: '4', code: a.x, name: '測試', mini: false }; SF_GONE.ZYF = '2026-12-16'; SF_INFO.ZXF = { kind: '4', code: a.y, name: '測試', mini: false }; SF_GONE.ZXF = '2026-12-16'; const see = () => { spkRender(); return { l: T_list(), b: T_b().t, n: T_txt('#spkSel .spk-cnt') }; };
    o.a = see(); stockFlags[a.x] = { marginable: true, hasStockFutures: true, hasMiniStockFutures: true }; o.b = see(); o.pill = chartFlagsPills(a.x).join('').replace(/<[^>]+>/g, '|'); delete SF_GONE.ZYF; o.c = see(); delete SF_INFO.ZYF; delete SF_INFO.ZXF; delete SF_GONE.ZXF; delete stockFlags[a.x]; spkRender(); return o; }, { x: GX, y: GY });
  check('契約全部取消的股票，後端名單還寫著有股期也不列、不算進檔數（資料讀到前後一樣），圖上的標籤也寫無股期；只取消其中一種（小型的還在）照樣算', g2.real.length > 0 && g2.real.every((x) => !x[0] && !x[1]) && eq(g2.a.l, FBV) && eq(g2.b, g2.a) && /無股期/.test(g2.pill) && !/有(小型)?股期/.test(g2.pill) && g2.c.l.includes(GX) && g2.c.l.length === FBV.length + 1, { real: g2.real, a: g2.a.b, b: g2.b, pill: g2.pill, c: g2.c.b });
  const g1 = await ev(async () => { const M = GUIDE_MORE.flatMap((g) => g.cards || []).filter((c) => (c.b || []).some((x) => x.includes('有股期'))).map((c) => c.t).join('|'), T = guideTermsAll().flatMap((x) => x[1]).filter((x) => x[0] === '只看有股期').length, a = T_b().on; localStorage.setItem(Object.keys(localStorage).filter((k) => /fut/i.test(k))[0], a ? '0' : '1'); dispatchEvent(new StorageEvent('storage', { key: Object.keys(localStorage).filter((k) => /fut/i.test(k))[0] })); await T_nap(80); const b = T_b().on; await T_go(); return { M, T, a, b, c: T_b().on }; });
  check('教學、名詞解釋有寫；別的分頁改了，這裡跟著換', /名單每一欄/.test(g1.M) && /手機、iPad/.test(g1.M) && /盤後選股/.test(g1.M) && g1.T === 1 && g1.b === !g1.a && g1.c === g1.a, g1);
  const dbl = []; for (const [w, h] of [[1100, 800], [1280, 720], [1366, 768], [1536, 730], [1920, 950]]){ await page.setViewportSize({ width: w, height: h });   // 滑鼠停在勾選框上不動，連點兩下：第二下要取消得了
    for (const [k, sel, sts] of [['一個條件', ['主力連買3天'], 0], ['兩個條件', ['主力連買3天', '外資連買3天'], 0], ['統計', [], 1], ['統計＋條件', ['外資連買3天'], 1], ['上榜次數', ['主力連買3天'], 'tw']]){
      await ev(async (a) => { fufSet(false); SPK.sel.b = a.sel; SPK.sts = a.sts === 1; SPK.tab = a.sts === 1 ? 'sts' : 'main'; spkTwSet(a.sts === 'tw'); spkRender(); await T_until(() => document.querySelector(a.sts === 1 ? '#spkList td.sn' : a.sts === 'tw' ? '#spkList table.twk' : '#spkList tr[data-spk-code]')); await T_nap(120); }, { sel, sts });
      const at = () => ev(() => { const b = T_fb(), r = b.getBoundingClientRect(); return { x: Math.round(r.left), w: Math.round(r.width), y: Math.round(r.top + r.height / 2), on: b.getAttribute('aria-pressed') === 'true', top: Math.round(document.getElementById('spkList').getBoundingClientRect().top), t: T_txt('#spkSel') }; }), p0 = await at(), go = async () => { await page.mouse.click(p0.x + 14, p0.y); await page.waitForTimeout(120); return at(); }, p1 = await go(), p2 = await go();
      dbl.push([w, k, p1.on && !p2.on && Math.abs(p1.x - p0.x) <= 1 && Math.abs(p1.y - p0.y) <= 1 && Math.abs(p1.top - p0.top) <= 2 && /共 \d+ 檔/.test(p1.t) && !/共 \d+ 檔/.test(p2.t), [p0.x, p1.x, p2.x], [p0.y, p1.y], [p0.top, p1.top], p1.on, p2.on]); } }
  await ev(async () => { spkTwSet(false); SPK.sts = false; SPK.tab = 'main'; SPK.sel.b = ['主力連買3天']; fufSet(true); await T_nap(60); });
  check('打勾以後那顆不會跑掉：滑鼠不動再點一下就取消，名單也不會往下掉（五種寬度 × 一個條件、兩個條件、統計、統計加條件、上榜次數）', dbl.every((x) => x[2]), dbl.filter((x) => !x[2]));
  for (const w of [1280, 1100]){ await page.setViewportSize({ width: w, height: 800 }); const z = await ev(async () => { const o = []; for (const s of [0, 1]){ SPK.sts = !!s; spkRender(); await T_nap(80); o.push([T_b(), T_over()]); } SPK.sts = false; spkRender(); return o; }); check('寬 ' + w + '：看得到、點得到、不左右捲', z.every((x) => x[0] && x[0].hit && !x[0].cut && x[1] <= 1), z); }
  check('沒有網頁錯誤', !st.errs.length, st.errs); await X.ctx.close(); return true;
}

async function partB(browser){   // ===== 看盤版面 =====
  const st = {}, X = await open(browser, st, { path: '/' }), { ev } = X;
  const Q = '#xqbQuote', a0 = await ev(async (Q) => { STK.min = 0; STK.strat = ''; STK.cdays = 0; STK.cpct = 0; openXqBoard(); xqb.qtab = 'sta'; xqbRenderQuote(); await T_until(() => STK.a.chips && BMF.data && T_list(Q).length > 100, 250); await T_nap(150); xqbRenderQuote(); const bar = () => T_txt(Q + ' .xqb-stk-bar'), o = { n0: T_list(Q).length, b0: T_b(Q), t0: bar(), s0: T_txt(Q + ' .xqb-stk-strats') }; await T_go(Q); Object.assign(o, { l: T_list(Q), b: T_b(Q), t: bar(), s: T_txt(Q + ' .xqb-stk-strats'), ls: Object.keys(localStorage).filter((k) => /fut/i.test(k)) }); STK.strat = '主力連買3天'; xqbRenderQuote(); o.l2 = T_list(Q); o.t2 = bar(); await T_go(Q); o.n2 = T_list(Q).length; await T_go(Q); return o; }, Q);
  check('看盤版面・盤後選股統計：右上「・N 檔」旁邊有一顆；沒勾只列前 120', a0.b0 && !a0.b0.on && a0.b0.t === '只看有股期' + FUT.length && a0.n0 === 120 && /・380 檔/.test(a0.t0) && a0.b0.hit, [a0.b0, a0.n0, a0.t0]);
  if (!a0.b0){ await X.ctx.close(); return; }
  check('看盤版面勾了：有股期的全部都在（先篩再取前 120 檔）；策略按鈕上的檔數不變', eq(srt(a0.l), srt(FUT)) && a0.b.on && a0.t.includes('・34 檔（共 380 檔）') && a0.s === a0.s0, [a0.l.length, a0.t]);
  check('看盤版面點了一個策略（平常列前 250 檔）也一樣', a0.n2 === 250 && eq(srt(a0.l2), srt(FUT)) && a0.t2.includes('・34 檔（共 380 檔）'), [a0.n2, a0.l2.length, a0.t2]);
  await X.shot('b_strat');
  const one = await ev(async (Q) => { const o = {}, n = () => [...document.querySelectorAll(Q + ' [data-fut-only]')].filter((x) => x.offsetParent).length; o.a = n(); STK.sts = 'n'; xqbRenderQuote(); await T_until(() => document.querySelector(Q + ' .xqb-stk-tbl.sts tr[data-xqb-code]'), 200); o.sts = [n(), !!T_fb(Q + ' .sts-bar'), T_txt(Q + ' .xqb-stk-bar')]; STK.sts = ''; STK.tw = true; twxOpened(true); xqbRenderQuote(); await T_until(() => document.querySelector(Q + ' table.twk tbody tr')); o.tw = [n(), !!T_fb(Q + ' .twk-h')]; STK.tw = false; xqbRenderQuote(); o.b = n(); return o; }, Q);
  check('看盤版面：統計、上榜次數開著時只有那一段有一顆；上面那一排寫的是底下沒顯示的那份名單，不放勾選', one.a === 1 && one.b === 1 && one.sts[0] === 1 && one.sts[1] && one.tw[0] === 1 && one.tw[1] && !/有股期/.test(one.sts[2]), one);
  const b0 = await ev(async (Q) => { document.querySelector('[data-sts-open="n"]').click(); await T_until(() => document.querySelector(Q + ' .xqb-stk-tbl.sts tr[data-xqb-code]'), 200); await T_nap(80); const S = Q + ' .sts-bar', o = { l: T_list(Q), b: T_b(S), t: T_txt(S) }; await T_go(S); o.l0 = T_list(Q); o.t0 = T_txt(S); await T_go(S); document.querySelector('[data-sts-open="hot"]').click(); await T_nap(200); await T_until(() => /檔/.test(T_txt(S))); o.hot = T_list(Q); o.th = T_txt(S); o.hb = T_b(S); await T_go(S); o.hot0 = T_list(Q); await T_go(S); document.querySelector('[data-sts-open="hot"]').click(); await T_nap(60); return o; }, Q);
  check('看盤版面・多方統計：勾了是全部有股期、量夠的（先篩再取前 100 檔），寫「30 檔（共 …）」', b0.b && b0.b.on && eq(srt(b0.l), srt(FB)) && b0.t.includes(FB.length + ' 檔（共 ' + BIG.length + ' 檔）') && b0.l0.length === 100 && b0.t0.includes(BIG.length + ' 檔'), [b0.b, b0.l.length, b0.t, b0.t0]);
  check('看盤版面・熱門股也一樣', b0.hb && b0.hb.on && b0.hot0.length > 10 && eq(b0.hot, b0.hot0.filter((c) => F.has(c))), [b0.hot, b0.hot0.length, b0.th]);
  const at0 = await ev(async (a) => { const b0 = spkBuild; spkBuild = (s) => { const P = b0(s); P.by[STS_ATT] = Object.assign({}, P.by[STS_ATT], { no: '', m: new Map(a.c.map((c) => [c, []])) }); return P; }; STS.bc = {}; STK.sts = 'att'; xqbRenderQuote(); await T_until(() => T_list(a.Q).length); await T_nap(60); const o = { l: T_list(a.Q), t: T_txt(a.Q + ' .sts-bar') }; spkBuild = b0; STS.bc = {}; STK.sts = 'n'; xqbRenderQuote(); await T_nap(60); return o; }, { Q, c: CODES });
  check('看盤版面・注意股那一份超過 100 檔時，也是先篩再取前 100 檔', eq(srt(at0.l), srt(FUT)) && at0.t.includes('34 檔（共 380 檔）'), [at0.l.length, at0.t]);
  const mv = await ev(async (Q) => { const o = [], see = (s) => { const b = T_fb(s), r = b.getBoundingClientRect(), q = document.querySelector(Q).getBoundingClientRect(); return [Math.round(r.left - q.left), Math.round(r.top - document.querySelector(s).getBoundingClientRect().top), b.getAttribute('aria-pressed')]; };
    for (const [k, f, s] of [['名單', () => { STK.sts = ''; STK.tw = false; STK.strat = '主力連買3天'; }, Q + ' .xqb-stk-bar'], ['統計', () => { STK.sts = 'n'; }, Q + ' .sts-bar'], ['上榜次數', () => { STK.sts = ''; STK.tw = true; twxOpened(true); }, Q + ' .twk-h'], ['預估', () => { STK.tw = 'live'; twxOpened('live'); }, Q + ' .twk-h']]){ fufSet(false); f(); xqbRenderQuote(); await T_until(() => T_fb(s)); await T_nap(80); const a = see(s); await T_go(s); const b = see(s); o.push([k, Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1 && a[2] === 'false' && b[2] === 'true', a, b]); }
    STK.tw = false; STK.sts = ''; STK.strat = ''; fufSet(true); await T_nap(60); return o; }, Q);
  check('看盤版面：打勾以後那顆也不會跑掉（名單、統計、上榜次數、預估）', mv.every((x) => x[1]), mv);
  const c0 = await ev(async (Q) => { const o = {}, H = Q + ' .twk-h'; for (const [k, m] of [['tw', true], ['live', 'live']]){ STK.tw = m; twxOpened(m); xqbRenderQuote(); await T_until(() => document.querySelector(Q + ' table.twk tbody tr')); await T_nap(60); o[k] = { l: T_list(Q), b: T_b(H), t: T_txt(H) }; } STK.tw = false; xqbRenderQuote(); return o; }, Q);
  check('看盤版面・上榜次數、預估名單：也只剩有股期的', c0.tw.b && c0.tw.b.on && eq(srt(c0.tw.l), srt(TWF)) && c0.tw.t.includes('6 檔（共 60 檔）') && c0.live.b && c0.live.b.on && c0.live.l.length >= 5 && c0.live.l.every((c) => TWF.includes(c)), c0);
  {   // 2027-01-01 核對找到的：點著的那一個策略一檔有股期的都沒有時，打開預估名單變成空的
    const k0 = await ev(async (Q) => { const f0 = FUF.on, keep = SF_OF_STOCK, o = {}; STK.strat = '主力連買3天'; STK.tw = false; fufSet(true); await T_nap(60); const un = fufHas; fufHas = (c) => (STK.tw === 'live' ? un(c) : false); xqbRenderQuote(); await T_nap(60); o.z = T_txt(Q).includes('這份名單裡沒有發行股期的股票'); const g = fufZero; fufZero = (F) => (F && STK.tw === 'live' && F.all.length > 200 ? true : g(F)); STK.tw = 'live'; twxOpened('live'); xqbRenderQuote(); await T_until(() => document.querySelector(Q + ' table.twk tbody tr')); await T_nap(60); o.n = T_list(Q).length; o.t = T_txt(Q + ' .fuf-z'); fufZero = g; fufHas = un; STK.tw = false; STK.strat = ''; fufSet(f0); await T_nap(60); return o; }, Q);
    check('看盤版面：點著的策略一檔有股期的都沒有，打開預估名單照樣列得出來', k0.z && k0.n >= 5 && !k0.t, k0);
  }
  {   // 各種寬度：滑鼠不動、原地再點一下就取消
    const bad = [], seen = []; for (const w of [1280, 1366, 1536, 1680, 1920]){ await X.page.setViewportSize({ width: w, height: 900 }); await ev(() => T_nap(120));
      const v = await ev(async (Q) => { const o = [], see = (s) => { const r = T_fb(s).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; };
        for (const side of ['b', 's']) for (const [k, f, s] of [['名單', () => { STK.sts = ''; STK.tw = false; STK.strat = side === 'b' ? '主力連買3天' : '主力連賣3天'; }, Q + ' .xqb-stk-bar'], ['上榜次數', () => { STK.sts = ''; STK.tw = true; twxOpened(true); }, Q + ' .twk-h'], ['預估', () => { STK.tw = 'live'; twxOpened('live'); }, Q + ' .twk-h']]){ STK.side = side; fufSet(false); f(); xqbRenderQuote(); await T_until(() => T_fb(s), 60); await T_nap(50); if (!T_fb(s)){ o.push([side + k, 'x']); continue; } const a = see(s); fufSet(true); await T_nap(50); const b = see(s); o.push([side + k, Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1, a, b]); }
        STK.side = 'b'; STK.tw = false; STK.sts = ''; STK.strat = ''; fufSet(true); await T_nap(40); return o; }, Q); seen.push([w, v.filter((x) => x[1] === true).length]); v.forEach((x) => { if (!x[1]) bad.push([w, ...x]); }); }
    await X.page.setViewportSize({ width: 1536, height: 900 }); await ev(() => T_nap(120)); check('看盤版面：寬 1280～1920，名單、上榜次數、預估名單，多方空方，打勾以後那顆都留在原地', !bad.length && seen.every((x) => x[1] >= 4), { bad, seen });
  }
  const d0 = await ev(async (a) => { const Q = a.Q; xqb.qtab = 'sti'; STK.strat = ''; STK.min = 0; STK.i.rows = a.c.map((c, i) => ({ code: c, name: '測試' + c, side: 'b', label: '測試訊號', price: 50, pct: 1, time: '10:0' + (i % 10) })); STK.i.at = Date.now(); xqbRenderQuote(); await T_nap(80); return { b: T_b(Q), bar: T_txt(Q + ' .xqb-stk-bar') }; }, { Q, c: CODES.slice(0, 30) });
  check('盤中選股統計同一排也有', d0.b && d0.b.on, d0);
  const e0 = await ev(async () => { closeXqBoard(); await T_nap(300); spkOpen(); await T_ready(); spkRender(); await T_nap(60); return { on: T_b() && T_b().on, n: T_list().length }; });   // 關看盤版面會走一次「上一頁」，等它走完再開選股頁
  check('選股頁跟看盤版面是同一個設定', e0.on && e0.n === FUT.length, e0);
  check('看盤版面：沒有網頁錯誤', !st.errs.length, st.errs); await X.ctx.close();
}

async function partM(browser){   // ===== 手機、iPad =====
  for (const [k, dev, sc] of [['手機直', 'iPhone 13'], ['手機窄', 'iPhone SE'], ['手機橫', 'iPhone 13 landscape'], ['手機窄橫', 'iPhone SE landscape'], ['iPad 橫', 'iPad Pro 11 landscape', '1'], ['iPad 直', 'iPad Pro 11', '1'], ['iPad 橫・倍率 1.25', 'iPad Pro 11 landscape', '1.25'], ['iPad 橫・倍率 1.6', 'iPad Pro 11 landscape', '1.6'], ['iPad 直・倍率 1.6', 'iPad Pro 11', '1.6']]){
    const st = {}, X = await open(browser, st, { dev, ls: sc ? { tabletScale: sc } : {} }), { ev, page } = X, ok = await ev(() => T_ready()), pic = 'm_' + dev.replace(/ /g, '_') + (sc && sc !== '1' ? '_' + sc : ''), tap = async () => { const p = await ev(() => { const b = T_fb(); if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); if (p) await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(250); };
    const see = () => ev(() => { const c = document.querySelector('#spkSel .spk-cnt'), r = c ? c.getBoundingClientRect() : null, b = T_b(); return { b, n: T_txt('#spkSel .spk-cnt'), l: SPK.rows.map((x) => x.code), dom: T_list().slice(0, 5), over: T_over(), cnt: r && { l: Math.round(r.left), r: Math.round(r.right), cut: c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 2 }, W: innerWidth }; });
    const good = (v) => v.b && v.b.h >= (/1\.6/.test(k) ? 36 : 40) && v.b.hit && v.b.edge && !v.b.cut && v.b.l >= 0 && v.b.r <= v.W && v.over <= 1 && v.cnt && !v.cnt.cut && v.cnt.l >= 0 && v.cnt.r <= v.W;
    const a = await see(); await tap(); const b = await see();
    check(k + '：勾選看得到、點得到（高 40 以上，iPad 放大到 1.6 倍時 36；上緣下緣都點得到）、字沒被切、整頁不左右捲', ok && good(a) && good(b), [a.b, a.cnt, a.over, b.b, b.cnt, b.over]);
    check(k + '：點一下只剩有股期的', b.b && b.b.on && eq(b.l, FBV) && eq(b.dom, FBV.slice(0, 5)) && b.n === '34 檔（共 380 檔）', [b.n, b.l.length, b.dom]);
    await X.shot(pic + '_on');
    const x = await ev(() => { const i = document.querySelector('#spkSel .spk-tag i'), q = i.getBoundingClientRect(); return [0.2, 0.5, 0.8].map((f) => i.contains(document.elementFromPoint(q.left + q.width * f, q.top + q.height / 2))); });
    check(k + '：只點一個條件時，勾著也不會蓋住那顆條件的 ✕', /iPhone SE/.test(dev) || x.every(Boolean), x);   // 4 吋的 iPhone SE 右邊那一格寬，條件往左滑才看得到 ✕
    const s = await ev(async () => { T_sel([]); document.querySelector('#sptTabs [data-spk-tab="sts"]').click(); await T_until(() => document.querySelector('#spkList td.sn')); await T_nap(80); return SPK.sts; }), c = await see(); await X.shot(pic + '_sts');
    check(k + '：多方統計也有、也套用', s && good(c) && c.b.on && eq(srt(c.l), srt(FB)), [c.b, c.cnt, c.over, c.l.length]);
    const ph = !sc, G = ph ? '#spkPage' : '#spkSel', twOf = (m) => ev(async (a) => { if (SPK.sts) document.querySelector('[data-sts-off]').click(); T_sel(['主力連買3天']); spkTwSet(a.m); spkRender(); await T_until(() => document.querySelector('#spkList table.twk')); await T_nap(120); const S = document.getElementById('spkSel'), W = S.getBoundingClientRect(), b = T_fb(a.G), c = [...document.querySelectorAll(a.G + ' .fuf-c')].find((x) => x.offsetParent), z = b && b.closest('.spk-hsplit,.spk-head,#spkSel').getBoundingClientRect(), cr = c && c.getBoundingClientRect();
      // 每一顆按鈕：一打開看得到幾成（now）、左右滑最多看得到幾成（best）
      const xs = [...S.querySelectorAll('button')].filter((x) => x.offsetParent && !x.matches('.fuf')), sc = [S, ...S.querySelectorAll('*')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1), vis = (x) => { const r = x.getBoundingClientRect(); let n = 0, k = 0; for (let q = r.left + 1.5; q < r.right - 1; q += 3){ n++; const e = document.elementFromPoint(q, r.top + r.height / 2); if (e && x.contains(e)) k++; } return n ? k / n : 0; }, now = xs.map(vis), best = now.slice();
      for (let p = 0, M = Math.max(0, ...sc.map((e) => e.scrollWidth - e.clientWidth)); p <= M + 15; p += 15){ sc.forEach((e) => { e.scrollLeft = p; }); xs.forEach((x, i) => { best[i] = Math.max(best[i], vis(x)); }); } sc.forEach((e) => { e.scrollLeft = 0; });
      const hd = [...document.querySelectorAll('#spkSide, #spkSide button, .spk-head > .phn-b')].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return [e.textContent.slice(0, 4), e.scrollWidth - e.clientWidth <= 1 && r.left >= 0 && r.right <= innerWidth]; });   // 最上面一列：沒有一顆被擠到切掉
      return { hd, b: T_b(a.G), l: T_list(), over: T_over(), W: innerWidth, vw: Math.round(W.width), cnt: c ? c.textContent : '', cut: b ? Math.max(b.getBoundingClientRect().bottom, cr ? cr.bottom : 0) - z.bottom : 99, out: cr ? cr.right > z.right + 1 || cr.left < z.left - 1 : false, btn: xs.map((x, i) => [x.textContent, +now[i].toFixed(2), +best[i].toFixed(2)]) }; }, { m, G }), tapG = async () => { const p = await ev((G) => { const r = T_fb(G).getBoundingClientRect(); return [r.left + 14, r.top + r.height / 2]; }, G); await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(250); return ev(() => fufOn()); };
    const t = await twOf(true); await X.shot(pic + '_tw');
    check(k + '：上榜次數也有、也套用', t.b && t.b.on && t.b.h >= 40 && t.b.hit && t.b.edge && !t.b.cut && t.b.l >= 0 && t.b.r <= t.W && t.over <= 1 && t.cut <= 0 && !t.out && (t.cnt === '6 檔共 60 檔' || t.cnt === '6 檔（共 60 檔）' || (dev === 'iPhone SE landscape' && !t.cnt && t.b.t.endsWith('6'))) && eq(srt(t.l), srt(TWF)), t);
    const o1 = [await tapG(), await tapG()], tl = await twOf('live'), of = [await tapG()]; const t0 = await twOf(true); await X.shot(pic + '_tw_off'); of.push(await tapG()); await ev(() => { spkTwSet(false); spkRender(); });
    check(k + '：上榜次數那顆，手指在同一個地方點兩下就取消、再打勾', eq(o1, [false, true]) && eq(of, [false, true]), [o1, of]);
    if (ph){ const wk = (v, i) => v.btn[i] && /週/.test(v.btn[i][0]) ? v.btn[i] : ['', 0, 0];
      check(k + '：上榜次數、預估名單那一排，每一顆按鈕左右滑都看得到整顆（沒勾、有勾都是）', [t, t0, tl].every((v) => v.btn.length >= 3 && v.btn.every((x) => x[2] >= 0.97)), [t.btn, t0.btn, tl.btn]);
      check(k + '：最上面一列沒有被擠到（多方、空方、大盤產業的字都是整個的）', [t, t0, tl].every((v) => v.hd.length >= 4 && v.hd.every((x) => x[1])), [t.hd, t0.hd]);
      check(k + '：一打開上榜次數，「最近一週」整顆看得到' + (t.vw >= 375 ? '、「上一週」露出一截（看得出來可以切）' : ''), [t, t0].every((v) => (v.vw < 340 || wk(v, 0)[1] >= 0.97) && (v.vw < 375 || wk(v, 1)[1] > 0.05)), [t.vw, t.btn.slice(0, 2), t0.btn.slice(0, 2)]); }
    check(k + '：沒有網頁錯誤', !st.errs.length, st.errs); await X.ctx.close();
  }
  for (const [k, dev] of [['iPad 橫', 'iPad Pro 11 landscape'], ['iPad 直', 'iPad Pro 11']]){
    const st = {}, X = await open(browser, st, { dev, path: '/' }), { ev, page } = X, Q = '#xqbQuote';
    const z = await ev(async (Q) => { STK.min = 0; STK.strat = ''; openXqBoard(); xqb.qtab = 'sta'; xqbRenderQuote(); await T_until(() => STK.a.chips && BMF.data && T_list(Q).length > 100, 250); await T_nap(150); xqbRenderQuote(); T_fb(Q).scrollIntoView({ block: 'center' }); await T_nap(80); const r = T_fb(Q).getBoundingClientRect(); return { b: T_b(Q), over: T_over(), at: [r.left + r.width / 2, r.top + 3] }; }, Q);
    await page.touchscreen.tap(z.at[0], z.at[1]); await page.waitForTimeout(250); const z1 = await ev((Q) => ({ on: T_b(Q).on, l: T_list(Q), h: T_b(Q).h }), Q); await X.shot('m_board_' + dev.replace(/ /g, '_'));
    check('看盤版面・' + k + '：那顆高 40 以上、手指點得到（點在上緣也算），點了就篩', z.b.h >= 40 && z.b.hit && z.b.edge && !z.b.cut && z.over <= 1 && z1.on && z1.h >= 40 && eq(srt(z1.l), srt(FUT)), [z, z1.on, z1.l.length]);
    const z2 = await ev(async (Q) => { fufSet(false); STK.tw = true; twxOpened(true); xqbRenderQuote(); await T_until(() => document.querySelector(Q + ' table.twk tbody tr')); await T_nap(80); const H = Q + ' .twk-h', see = () => { const b = T_fb(H), r = b.getBoundingClientRect(), w = document.querySelector(H).getBoundingClientRect(); return [Math.round(r.left - w.left), Math.round(r.top - w.top), Math.round(r.height)]; }; T_fb(H).scrollIntoView({ block: 'center' }); const a = see(); await T_go(H); return { a, b: see(), on: fufOn(), l: T_list(Q), c: T_txt(H + ' .fuf-c') }; }, Q);
    check('看盤版面・' + k + '：上榜次數也一樣，打勾以後那顆不會跑掉', z2.on && eq(z2.a, z2.b) && z2.a[2] >= 40 && eq(srt(z2.l), srt(TWF)) && z2.c.includes('6 檔'), z2);
    check('看盤版面・' + k + '：沒有網頁錯誤', !st.errs.length, st.errs); await X.ctx.close(); }
  const st = {}, X = await open(browser, st, { dev: 'iPhone 13', path: '/' }), { ev } = X, B = '#mBody';
  const a = await ev(async (B) => { await T_until(() => typeof mShell !== 'undefined' && mShell && mShell.on); mShell.tab = 'intel'; mShell.view = null; mRender(); document.querySelector('[data-mstk="tab:cond"]').click(); await T_until(() => { mRender(); return BMF.data && STK.a.chips && BND.now; }); mCnd.dirty = true; mCnd.at = 0; mCnd.all = true; mRender(); await T_nap(150);
    const L = () => [...document.querySelectorAll('#mBody .m-st[data-mcode]')].map((x) => x.dataset.mcode), o = { n0: L().length, b0: T_b(B), t0: T_txt('#mBody .m-sth') }; T_fb(B) && T_fb(B).scrollIntoView({ block: 'center' }); o.b0 = T_b(B); await T_go(B); o.l = L(); o.b = T_b(B); o.t = T_txt('#mBody .m-sth'); o.over = T_over(); o.nav = mShell.list.length; return o; }, B);
  await X.shot('m_home_cond');
  check('手機首頁「我的條件」：名單上面也有、點得到，先篩再列', a.b0 && a.b0.h >= 40 && a.b0.hit && !a.b0.cut && a.n0 === 300 && a.b && a.b.on && eq(a.l, FBV) && /34 檔（共 380 檔）/.test(a.t) && a.over <= 1 && a.nav === FUT.length, a);
  const b = await ev(async (B) => { STK.min = 0; STK.strat = '主力連買3天'; mShell.intelSub = 'stat'; mShell.statKind = 'a'; mShell.statAll = true; mRender(); await T_nap(120); const L = () => [...document.querySelectorAll('#mBody .m-st[data-mcode]')].map((x) => x.dataset.mcode), o = { b: T_b(B), l: L(), t: T_txt('#mBody .m-sth'), over: T_over() }; return o; }, B);
  const b3 = await ev(async (B) => { mShell.statAll = false; mRender(); await T_nap(120); const L = () => [...document.querySelectorAll('#mBody .m-st[data-mcode]')].map((x) => x.dataset.mcode), o = { l: L(), more: T_txt('#mBody .m-more') }; await T_go(B); o.l0 = L(); o.more0 = T_txt('#mBody .m-more'); o.t0 = T_txt('#mBody .m-sth'); await T_go(B); return o; }, B);
  check('手機首頁「選股統計」平常只列前 60 檔：先篩掉沒有股期的再取前 60 檔，「展開全部」寫的是篩過的檔數', eq(srt(b3.l), srt(FUT)) && !/展開全部/.test(b3.more) && b3.l0.length === 60 && /展開全部 380 檔/.test(b3.more0) && /380 檔/.test(b3.t0) && !/共/.test(b3.t0), [b3.l.length, b3.more, b3.l0.length, b3.more0, b3.t0]);
  check('手機首頁「選股統計」：同一個設定', b.b && b.b.on && eq(srt(b.l), srt(FUT)) && /34 檔（共 380 檔）/.test(b.t) && b.over <= 1, [b.b, b.l.length, b.t]);
  check('手機首頁：沒有網頁錯誤', !st.errs.length, st.errs); await X.ctx.close();
}

async function partK(browser){   // ===== 2027-01-02 使用者：「只看有股期旁邊再加一個只看上市或只看上櫃的勾選，不勾就是全部」 =====
  const srtv = (a) => BYVAL.filter((c) => a.includes(c)), TSE = CODES.filter((c) => !O3.has(c)), FO = FUT.filter((c) => O3.has(c)), FT = FUT.filter((c) => !O3.has(c)), tool = (ev) => ev(() => {
    window.T_mb = (v, q) => [...document.querySelectorAll((q || '#spkPage') + ' [data-mkt-only="' + v + '"]')].filter((x) => x.offsetParent)[0] || null;
    window.T_mk = (q) => ['TSE', 'OTC'].map((v) => { const b = T_mb(v, q); if (!b) return null; const r = b.getBoundingClientRect(); return { t: b.innerText.replace(/\s+/g, ''), on: b.getAttribute('aria-pressed') === 'true', h: Math.round(r.height), l: Math.round(r.left), r: Math.round(r.right), y: Math.round(r.top), cut: b.scrollWidth > b.clientWidth + 1, hit: [3, r.width / 2, r.width - 3].every((x) => b.contains(document.elementFromPoint(r.left + x, r.top + r.height / 2))) }; });
    window.T_mg = async (v, q) => { T_mb(v, q).click(); await T_nap(90); }; });
  {
    const st = {}, X = await open(browser, st, { path: '/pick', otc: true }), { ev, page } = X; await ev(() => T_ready()); await tool(ev); await ev(() => T_until(() => MKF.otc)); await ev(() => T_nap(120));
    const a = await ev(async () => { const cnt = () => T_txt('#spkSel .spk-cnt'), all = () => T_txt('#spkSel .fuf-all'), o = { m0: T_mk(), l0: SPK.rows.map((r) => r.code), p0: T_pills() }; await T_mg('OTC'); o.m1 = T_mk(); o.l1 = SPK.rows.map((r) => r.code); o.n1 = cnt(); o.a1 = all(); o.f1 = T_b().t; o.p1 = T_pills(); await T_mg('TSE'); o.m2 = T_mk(); o.l2 = SPK.rows.map((r) => r.code); await T_go(); o.l3 = SPK.rows.map((r) => r.code); o.m3 = T_mk(); await T_mg('TSE'); o.l4 = SPK.rows.map((r) => r.code); o.m4 = T_mk(); await T_go(); o.l5 = SPK.rows.length; o.m5 = T_mk(); return o; });
    check('「只看有股期」右邊有「上市」「上櫃」兩顆，平常都不勾＝全部；數字加起來是全部', a.m0.every((x) => x && !x.on && x.hit && !x.cut) && a.m0[0].t.endsWith('上市' + TSE.length) && a.m0[1].t.endsWith('上櫃' + OTC.length) && TSE.length + OTC.length === N && a.l0.length === 300, [a.m0, TSE.length, OTC.length]);
    check('勾「上櫃」：只剩上櫃的，先篩再取前 300；檔數寫「N 檔（共 380 檔）」；條件按鈕上的檔數不變', a.m1[1].on && !a.m1[0].on && eq(a.l1, srtv(OTC)) && a.n1.startsWith(OTC.length + ' 檔') && a.a1 === '（共 380 檔）' && a.p0 === a.p1 && a.f1.endsWith(String(FO.length)), [a.m1, a.l1.length, a.n1, a.a1, a.f1]);
    check('改勾「上市」：上櫃自動取消，只剩上市的', a.m2[0].on && !a.m2[1].on && eq(a.l2, srtv(TSE).slice(0, 300)), [a.m2, a.l2.length]);
    check('跟「有股期」一起勾＝兩個都要符合；兩邊的數字跟著另外那一種算', eq(a.l3, srtv(FT)) && a.m3[0].t.endsWith(String(FT.length)) && a.m3[1].t.endsWith(String(FO.length)), [a.l3.length, a.m3]);
    check('再點一次就取消：回到上市、上櫃都列', eq(a.l4, srtv(FUT)) && a.m4.every((x) => !x.on) && a.l5 === 300 && a.m5[0].t === a.m0[0].t, [a.l4.length, a.m4, a.l5]);
    const b = await ev(async () => { const o = {}; T_sel(['主力連買3天']); SPK.code = T_list()[0]; spkRender(); const first = T_list().filter((c) => mkfOf(c) === 'TSE').map((code) => ({ code }))[0]; SPK.code = first.code; await T_mg('OTC'); await T_nap(60); o.title = T_txt('#spkStock'); o.same = SPK.code === first.code; document.querySelector('#spkSel [data-spk-clear]').click(); await T_nap(60); o.keep = mkfOn(); T_sel(['主力連買3天']); await T_nap(60); o.pack = JSON.stringify(condPack(SPK.sel.b.slice(), SPK.x, 'b')); o.prefs = localStorage.getItem('spkPrefs') || ''; o.side = (() => { SPK.side = 's'; spkRender(); const k = mkfOn(); SPK.side = 'b'; spkRender(); return k; })(); return o; });
    check('圖上那一檔被篩掉：圖不動，標題寫「上市（名單沒列）」；清除條件拿不掉、也不會存進我的條件', b.same && /上市（名單沒列）/.test(b.title) && b.keep === 'OTC' && b.side === 'OTC' && !/OTC|mkt/i.test(b.pack + b.prefs), b);
    const c = await ev(async () => { const o = {}; document.querySelector('#sptTabs [data-spk-tab="sts"]').click(); await T_until(() => document.querySelector('#spkList td.sn')); await T_nap(80); o.sts = T_list(); o.stsM = T_mk(); document.querySelector('[data-sts-off]').click(); T_sel(['主力連買3天']); for (const [k, m] of [['tw', true], ['live', 'live']]){ spkTwSet(m); spkRender(); await T_until(() => document.querySelector('#spkList table.twk')); await T_nap(80); o[k] = T_list(); o[k + 'M'] = T_mk(); o[k + 'T'] = T_txt('#spkSel'); } spkTwSet(false); spkRender(); return o; });
    const big = CODES.filter((_, i) => vol(i) >= 500), only = (l, n) => l.length === n && l.every((x) => O3.has(x));
    check('多方統計、上榜次數、預估名單：也都只剩上櫃的，那兩顆都在', only(c.sts, big.filter((x) => O3.has(x)).length) && only(c.tw, TW.filter((x) => O3.has(x)).length) && c.live.length > 5 && c.live.every((x) => O3.has(x)) && [c.stsM, c.twM, c.liveM].every((m) => m[1] && m[1].on && m[1].hit) && /上櫃的/.test(c.liveT), [c.sts.length, c.tw.length, c.live.length, c.stsM, c.twM, c.liveM]);
    const d = await ev(async () => { const o = {}; document.querySelector('[data-etf-on]').click(); await T_until(() => EFL.now && document.querySelectorAll('#spkList tr[data-spk-code]').length); await T_nap(60); o.l = T_list(); o.m = T_mk(); document.querySelector('[data-etf-on]').click(); await T_nap(60); return o; });
    check('ETF 專區：看 ETF 名單自己寫的市／櫃', eq(d.l, ETFS.filter((_, i) => i % 4 === 3)) && d.m[1].on && d.m[0].t.endsWith('18') && d.m[1].t.endsWith('6'), d);
    const z = await ev(async () => { const S = MKF.otc; MKF.otc = new Set(['1234']); MKF_FIT.clear(); spkRender(); await T_nap(60); const o = { t: T_txt('#spkList'), m: T_mk() }; await T_go(); o.t2 = T_txt('#spkList'); document.querySelector('[data-fut-all]').click(); await T_nap(80); o.n = SPK.rows.length; o.k = [mkfOn(), fufOn()]; MKF.otc = S; spkRender(); return o; });
    check('一檔都不剩：寫是哪一種、「看全部」兩種都取消', /沒有上櫃的股票/.test(z.t) && /沒有上櫃又有發行股期的股票/.test(z.t2) && z.n === 300 && eq(z.k, ['', false]), z);
    await ev(() => T_mg('OTC')); await page.reload({ waitUntil: 'domcontentloaded' }); await X.boot(); await ev(() => T_ready()); await tool(ev); await ev(() => T_nap(150)); const e = await ev(() => ({ m: T_mk(), l: SPK.rows.length, st: !!localStorage.getItem('mkOtc') })); check('重新整理還在（記在這台），哪些是上櫃也記著、一打開就篩好', e.m[1].on && e.l === OTC.length && e.st, e);
    // 排行圖表：同一個設定
    const k = await ev(async () => { return fufCut(['9101', '9102', '9103', '9104'], (x) => x).list.length; }); check('別處用同一支篩（排行圖表也是）：給四檔，剩上櫃那幾檔', k === ['9101', '9102', '9103', '9104'].filter((c) => O3.has(c)).length, k);
    // 各種寬度：多了這兩顆，那一塊不能比沒有的時候高；勾了、取消，那顆都留在原地
    const bad = []; await ev(async () => { mkfSet(''); }); for (const [w, h] of [[1280, 720], [1366, 768], [1536, 730], [1920, 950], [2560, 1300]]){ await page.setViewportSize({ width: w, height: h }); await ev(() => T_nap(150)); bad.push(...await ev(async (w) => { const out = [], S = document.getElementById('spkSel'), at = (v) => { const r = T_mb(v).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; };
      for (const [k, f] of [['一個條件', () => { T_sel(['主力連買3天']); }], ['三個條件', () => { T_sel(['主力連買3天', '外資買超', '外資連買3天']); }], ['統計', () => { T_sel([]); SPK.tab = 'sts'; SPK.sts = true; spkRender(); }], ['上榜次數', () => { SPK.sts = false; SPK.tab = 'main'; T_sel(['主力連買3天']); spkTwSet(true); spkRender(); }]]){
        f(); await T_until(() => T_mb('TSE')); await T_nap(120); const g = S.querySelector('.mkf-g'), h1 = S.offsetHeight, lv = S.className; MKF_LV.forEach((c) => S.classList.remove(c)); g.style.display = 'none'; const h0 = S.offsetHeight; g.style.display = ''; S.className = lv; const p0 = at('OTC'); await T_mg('OTC'); const p1 = at('OTC'), on = mkfOn(); await T_mg('OTC'); const p2 = at('OTC'); if (h1 > h0 + 1 || Math.abs(p0[0] - p1[0]) > 1 || Math.abs(p0[1] - p1[1]) > 1 || !eq2(p0, p2) || on !== 'OTC' || S.scrollWidth > S.clientWidth + 1) out.push([w, k, h0, h1, p0, p1, p2, on, lv]); }
      spkTwSet(false); spkRender(); return out; function eq2(a, b){ return JSON.stringify(a) === JSON.stringify(b); } }, w)); }
    check('電腦寬 1280～2560：多了這兩顆也不會多折一排、把名單擠矮；勾了、取消，那顆都留在原地', !bad.length, bad);
    await X.shot('k_pc'); check('上市上櫃・選股頁：沒有網頁錯誤', !st.errs.length, st.errs); await X.ctx.close();
  }
  {   // 還不知道哪些是上櫃：先不篩、不寫數字；讀到馬上篩
    let go; const wait = new Promise((r) => { go = r; }), st = {}, X = await open(browser, st, { path: '/pick', otc: true, otcWait: wait, ls: { pickMkt: 'OTC' } }), { ev } = X; await ev(() => T_ready()); await tool(ev); await ev(() => T_nap(100));
    const a = await ev(() => ({ m: T_mk(), l: SPK.rows.length, n: T_txt('#spkSel .spk-cnt') })); go(); const b = await ev(async () => { await T_until(() => MKF.otc); await T_nap(150); return { l: SPK.rows.length, n: T_txt('#spkSel .spk-cnt') }; });
    check('哪些是上櫃還沒讀到：先列全部、按鈕不寫數字；一讀到馬上篩', a.m[1].on && !/\d/.test(a.m[0].t + a.m[1].t) && a.l === 300 && a.n.startsWith('380 檔') && b.l === OTC.length && b.n.startsWith(OTC.length + ' 檔'), [a, b]);
    // 一般的名單裡偶爾也有 ETF：沒開過 ETF 專區也要知道是市還是櫃（以前兩邊都列、數字也沒算進去）
    const e = await ev(async ([c0, c1, e0, e1]) => { const had = !!EFL.now, f0 = fufDraw; let n = 0; window.fufDraw = () => { n++; return f0(); }; const L = [c0, c1, e0, e1], cut = () => { const F = fufCut(L, (x) => x); return F.list.join() + '|' + F.w.TSE + '+' + F.w.OTC; }; cut(); await T_until(() => EFL.now, 60); await T_nap(60); const o = { had, otc: cut(), n }; mkfSet('TSE'); o.tse = cut(); mkfSet('OTC'); window.fufDraw = f0; return o; }, [CODES.find((c) => !O3.has(c)), OTC[0], ETFS[0], ETFS[3]]);
    check('一般的名單裡混著 ETF、又沒開過 ETF 專區：自己去讀 ETF 是市還是櫃，讀到重畫；兩邊各算各的、加起來是全部', !e.had && e.n > 0 && e.otc === [OTC[0], ETFS[3]].join() + '|2+2' && e.tse === [CODES.find((c) => !O3.has(c)), ETFS[0]].join() + '|2+2', e); await X.ctx.close();
  }
  {   // 看盤版面
    const st = {}, X = await open(browser, st, { path: '/', otc: true }), { ev } = X, Q = '#xqbQuote'; await tool(ev);
    const a = await ev(async (Q) => { STK.min = 0; STK.strat = ''; STK.cdays = 0; STK.cpct = 0; openXqBoard(); xqb.qtab = 'sta'; xqbRenderQuote(); await T_until(() => STK.a.chips && BMF.data && MKF.otc && T_list(Q).length > 100, 250); await T_nap(150); xqbRenderQuote(); const o = { m0: T_mk(Q) }; await T_mg('OTC', Q); o.l = T_list(Q); o.t = T_txt(Q + ' .xqb-stk-bar'); o.m = T_mk(Q); STK.tw = true; twxOpened(true); xqbRenderQuote(); await T_until(() => document.querySelector(Q + ' table.twk tbody tr')); await T_nap(60); o.tw = T_list(Q); o.twM = T_mk(Q + ' .twk-h'); STK.tw = false; STK.sts = 'n'; xqbRenderQuote(); await T_until(() => document.querySelector(Q + ' .xqb-stk-tbl.sts tr[data-xqb-code]')); await T_nap(60); o.sts = T_list(Q); return o; }, Q);
    check('看盤版面：名單、上榜次數、多方統計都有這兩顆，也都套用', a.m0.every((x) => x && !x.on) && a.l.length === 120 && a.l.every((c) => O3.has(c)) && a.t.includes(OTC.length + ' 檔（共 380 檔）') && a.m[1].on && a.tw.length === TW.filter((c) => O3.has(c)).length && a.tw.every((c) => O3.has(c)) && a.twM[1] && a.sts.length > 50 && a.sts.every((c) => O3.has(c)), [a.m0, a.l.length, a.t, a.tw.length, a.sts.length]);
    await X.shot('k_board'); check('上市上櫃・看盤版面：沒有網頁錯誤', !st.errs.length, st.errs); await X.ctx.close();
  }
  for (const [k, dev, sc] of [['手機直', 'iPhone 13'], ['手機窄', 'iPhone SE'], ['手機橫', 'iPhone 13 landscape'], ['手機窄橫', 'iPhone SE landscape'], ['iPad 橫', 'iPad Pro 11 landscape', '1.25'], ['iPad 直', 'iPad Pro 11', '1.25'], ['iPad mini 橫', 'iPad Mini landscape', '1.25'], ['iPad 橫・倍率 1.6', 'iPad Pro 11 landscape', '1.6']]){
    const st = {}, X = await open(browser, st, { dev, path: '/pick', otc: true, ls: sc ? { tabletScale: sc } : {} }), { ev, page } = X; await ev(() => T_ready()); await tool(ev); await ev(() => T_until(() => MKF.otc)); await ev(() => T_nap(150));
    const pt = (v) => ev((v) => { const r = T_mb(v).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, v), tap = async (v) => { const p = await pt(v); await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(260); return p; };
    const see = () => ev(() => { const W = innerWidth, hd = [...document.querySelectorAll('#spkSide button, .spk-head > .phn-b, .spk-hsplit > button')].filter((e) => e.offsetParent).filter((e) => { const r = e.getBoundingClientRect(); return e.scrollWidth - e.clientWidth > 1 || r.left < 0 || r.right > W + 0.5; }).map((e) => e.textContent), i = document.querySelector('#spkSel .spk-tag i'), q = i && i.getBoundingClientRect(); return { m: T_mk(), b: T_b('#spkPage'), over: T_over(), W, hd, x: q ? i.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)) : null, l: T_list().length, n: T_txt('#spkSel .spk-cnt'), rows: SPK.rows.length }; }), fine = (v) => v.m.every((x) => x && x.h >= 36 && x.hit && !x.cut && x.l >= 0 && x.r <= v.W) && v.b && v.b.hit && !v.b.cut && v.over <= 1 && !v.hd.length;
    const s0 = await see(), p1 = await tap('OTC'), s1 = await see(), p2 = await pt('OTC'); await X.shot('k_' + dev.replace(/ /g, '_') + (sc || '')); await tap('OTC'); const s2 = await see();
    check(k + '：看得到、手指點得到（高 36 以上，跟旁邊的「清除、收起條件」一樣高），點了只剩上櫃，再點一次取消，那顆不會跑掉', fine(s0) && fine(s1) && s1.m[1].on && s1.rows === OTC.length && s1.n.includes(OTC.length + ' 檔') && !s2.m[1].on && s2.rows === 300 && Math.abs(p1[0] - p2[0]) < 8 && Math.abs(p1[1] - p2[1]) < 2, [s0, s1, s2.rows, p1, p2]);
    if (!/SE/.test(dev)) check(k + '：點了一個條件時，那顆 ✕ 沒有被蓋住', s0.x && s1.x, [s0.x, s1.x]);
    const t = await ev(async () => { spkTwSet(true); spkRender(); await T_until(() => document.querySelector('#spkList table.twk')); await T_nap(150); }).then(see); await X.shot('k_tw_' + dev.replace(/ /g, '_') + (sc || '')); check(k + '：上榜次數開著也在，最上面一列沒有被擠到', fine(t), t);
    if (sc){   // 名字長的條件、統計、統計又點條件、ETF 專區沒點條件：跟沒有這兩顆的時候比，不多一排（名單少一檔）、不往右凸出去（「關掉統計」被切掉）
      const bad = await ev(async () => { const out = [], S = document.getElementById('spkSel'), nm = new Set(); spkTwSet(false); T_sel([]); for (const t of [...document.querySelectorAll('[data-spk-tab]')].map((b) => b.dataset.spkTab)){ if (t === 'sts') continue; SPK.tab = t; spkRender(); document.querySelectorAll('[data-spk-c]').forEach((b) => { if (/[1-9]\d*$/.test(b.textContent.trim())) nm.add(b.dataset.spkC); }); } SPK.tab = 'main';
        const len = (c) => [...c].length, L = [...nm].sort((x, y) => len(y) - len(x)), pick = [0, 0.25, 0.5, 0.75].map((q) => L[Math.floor(q * (L.length - 1))]), one = async (w) => { await T_until(() => T_mb('OTC')); for (const on of ['', 'OTC']){ mkfSet(on); MKF_FIT.clear(); spkRender(); await T_nap(30); const g = S.querySelector('.mkf-g'), h = S.offsetHeight, sw = S.scrollWidth, lv = S.className; MKF_LV.forEach((c) => S.classList.remove(c)); g.style.display = 'none'; const h0 = S.offsetHeight, w0 = S.scrollWidth; g.style.display = ''; S.className = lv; if (h > h0 + 1 || sw > w0 + 1) out.push([w, on, h0 + '→' + h, w0 + '→' + sw, lv]); } mkfSet(''); };
        for (const c of pick){ T_sel([c]); await one(c); } SPK.tab = 'sts'; SPK.sts = true; T_sel([]); await one('統計'); T_sel([pick[2]]); await one('統計＋' + pick[2]); SPK.sts = false; SPK.tab = 'main'; T_sel([]); document.querySelector('[data-etf-on]').click(); await T_until(() => EFL.now && SPK.rows.length); await one('ETF 專區'); document.querySelector('[data-etf-on]').click(); return { out, pick }; });
      check(k + '：條件名字再長、統計、ETF 專區，多這兩顆都不多一排、也不往右凸出去', !bad.out.length && bad.pick.every(Boolean), bad);
    }
    check(k + '：沒有網頁錯誤', !st.errs.length, st.errs); await X.ctx.close();
  }
  const st = {}, X = await open(browser, st, { dev: 'iPhone SE', path: '/', otc: true }), { ev } = X, B = '#mBody'; await tool(ev);
  const h = await ev(async (B) => { await T_until(() => typeof mShell !== 'undefined' && mShell && mShell.on); STK.min = 0; STK.strat = '主力連買3天'; mShell.tab = 'intel'; mShell.view = null; mShell.intelSub = 'stat'; mShell.statKind = 'a'; mShell.statAll = true; mRender(); await T_until(() => { mRender(); return BMF.data && STK.a.chips && BND.now && MKF.otc; }); await T_nap(200); mRender(); T_mb('OTC', B).scrollIntoView({ block: 'center' }); await T_nap(60); const m = T_mk(B); await T_mg('OTC', B); const t = document.querySelector(B + ' .m-sth.fuf-m > b').getBoundingClientRect(); return { m, l: [...document.querySelectorAll('#mBody .m-st[data-mcode]')].map((x) => x.dataset.mcode), t: T_txt('#mBody .fuf-m'), h: Math.round(t.height), over: T_over(), W: innerWidth }; }, B);
  await X.shot('k_home'); check('手機首頁「選股統計」：也有這兩顆、也套用，標題沒有被擠成一個字一行', h.m.every((x) => x && x.h >= 40 && x.hit && x.r <= h.W) && h.l.length === OTC.length && h.l.every((c) => O3.has(c)) && h.t.includes(OTC.length + ' 檔') && h.h < 60 && h.over <= 1, h);
  check('上市上櫃・手機首頁：沒有網頁錯誤', !st.errs.length, st.errs); await X.ctx.close();
}

(async () => {
  html = await renderHome(); const browser = await chromium.launch(), t0 = Date.now();
  if (PART.includes('p')) await partP(browser);
  if (PART.includes('b')) await partB(browser);
  if (PART.includes('m')) await partM(browser);
  if (PART.includes('k')) await partK(browser);
  await browser.close();
  const bad = results.filter((x) => !x).length;
  console.log('\n' + (bad ? '有 ' + bad + ' 項沒過（共 ' + results.length + ' 項）' : '全部通過：' + results.length + ' 項') + '，' + Math.round((Date.now() - t0) / 1000) + ' 秒');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
