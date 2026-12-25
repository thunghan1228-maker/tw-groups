// 「營收分數」欄：自選股視窗、族群成分股視窗、籌碼連三買、籌碼暴增雷達（含手機殼）的本機檢查（2026-12-20）。
// 使用者（語音）：看盤版面清單加了營收分數以後，「這三個也加」＝自選股視窗、族群成分股視窗、籌碼視窗。
// 分數＝營收獵股全市場表（/api/revenue-hunt）的 revScore，跟營收卡同一個數字；點一格開那檔的營收卡（← → 翻同一張表）。
// 檢查：表頭位置、每列格數（colspan 不錯位）、數字與顏色、排序（大→小／小→大／沒資料最後／置頂仍最前）、點分數開營收卡
// （不開 K 線、名單＝表格現在的順序、每檔有名字、營收卡在最上層）、資料晚到會自己重畫、只抓一次、各寬度版面不擠、手機殼；
// 籌碼暴增雷達的五種表格分頁＋雷達榜單／累積榜／週報（順便確認雷達底部週報讀得出來）。
// 載入 src/index.js 產生的首頁，用 Playwright 當成正式站打開；所有 /api/** 預設回 {}，代號 91xx 和名稱都是編的。
// 跑法：node build/assemble.js && node scripts/rev_score_win_check.js      （要有 Playwright＋Chromium）
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const U = 'https://tw-groups.judystock.workers.dev/';
const DATE = '2026-12-17';
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const HUNT = { status: 'ok', fields: ['code', 'name', 'group', 'revScore', 'yoy'], rows: [['9101', '測一', '甲', 4.5, 30], ['9102', '測二', '甲', 2.0, 5], ['9103', '測三', '乙', 3.2, 12], ['9104', '測四', '乙', null, null], ['9105', '測五', '丙', 5.0, 80], ['9106', '測六', '丙', 0.0, -20]], count: 6 };
const SCORES = { 9101: '4.5', 9102: '2.0', 9103: '3.2', 9104: '—', 9105: '5.0', 9106: '0.0' };
const DESC = ['9105', '9101', '9103', '9102', '9106', '9104'];   // 大到小，沒資料（9104）最後
const ASC = ['9106', '9102', '9103', '9101', '9105', '9104'];    // 小到大，沒資料還是最後
const quotes = { 9101: { price: 10, changePercent: 1 }, 9102: { price: 20, changePercent: 5 }, 9103: { price: 30, changePercent: -2 }, 9104: { price: 40, changePercent: 3 }, 9105: { price: 50, changePercent: 0.5 }, 9106: { price: 60, changePercent: 9 } };
const mk = (code) => ({ code, addedAt: '2026-12-01' });
const seedW = () => ({ groups: [{ id: 'g1', name: '自選', items: ['9101', '9102', '9103', '9104', '9105', '9106'].map(mk) }, { id: 'g2', name: '雜', items: ['IDX_TAIEX', '0050', '9101'].map(mk) }], settings: { sfMig: 2 } });
const lsW = () => ({ watchData: JSON.stringify({ data: seedW(), version: 0 }), watchSort: 'manual', watchView: 'live', watchActive: 'g1' });

// 族群成分股視窗：編的族群（9107 不在營收獵股表）
const GM_NAMES = { 9101: '測試名稱', 9102: '測瑞-KY', 9103: '測三', 9104: '測試四號', 9105: '測五', 9106: '測六', 9107: '測七' };
const GM_PCT = { 9101: 9.9, 9102: 7.12, 9103: -2.5, 9104: 0.3, 9105: -9.8, 9106: 4.4, 9107: 1.1 };
const GM_PX = { 9101: 1234.5, 9102: 456.5, 9103: 1010, 9104: 98.7, 9105: 1385, 9106: 22.35, 9107: 10 };
const GM_CHIP = { status: 'ok', week: '2026-12-12', chips: { 9101: [12.34, 3, 5], 9102: [-3.21, -2, 0], 9103: [0.5, 1, 0], 9105: [-15.67, -4, 0], 9106: [8.8, 2, 12] } };

// 籌碼連三買：編的 chips-daily（9111～9116 是版面壓力：長名稱、長族群、四位數價格、兩位數天數，不在營收表＝「—」）
const uni = (name, mf, fo, tr, g, px, pct) => ({ name, group: g || '測試族群', market: 'TSE', streak: { mf, foreign: fo, trust: tr, dealer: 0, total: 0 }, close: px || 10, prevClose: 9.9, changePct: pct === undefined ? 1 : pct, volume: 1000, foreign: 100, trust: 100, dealer: 0, total: 200, mf: { net: 100, pct: 1 } });
const LG = '測試族群/ABC';
const CHIPS = { status: 'ok', date: DATE, dates: [DATE], institutionalDates: [DATE], mainForceDates: [DATE], sources: { TSE: { source: 'twse', rows: 6 } }, stocks: {
  9101: uni('測一', 5, 5, 5), 9102: uni('測二', 4, 4, 4), 9103: uni('測三', 3, 3, 3), 9104: uni('測四', 6, 6, 6), 9105: uni('測五', 4, 4, 0), 9106: uni('測六', 3, 0, 0),
  9111: uni('測芯-KY', 15, 14, 0, LG, 1234.5, -9.87), 9112: uni('測試晶圓', 12, 11, 0, '測試光子/XYZ', 1234.5, -9.87), 9113: uni('測芯-KY', 15, 0, 14, LG, 1234.5, -9.87),
  9114: uni('測芯-KY', 15, 0, 0, LG, 1234.5, -9.87), 9115: uni('測芯-KY', 0, 15, 0, LG, 1234.5, -9.87), 9116: uni('測芯-KY', -1, 1, 15, LG, 1234.5, -9.87) } };
const INST = { status: 'ok', date: DATE, markets: ['TSE'], rows: [] };

// 籌碼暴增雷達：編的 chips-daily／醞釀發動／雷達／週報
const CC = ['9101', '9102', '9103', '9104', '9105', '9106'];
const NM = { 9101: '測一電子', 9102: '測二', 9103: '測三科技', 9104: '測四', 9105: '測五精密', 9106: '測六' };
const chStock = (c, i) => ({ name: NM[c], group: '甲族群', market: i % 2 ? 'OTC' : 'TSE', close: 100 + i, changePct: 1.5 - i, volume: 100000, foreign: 1234 * (i % 2 ? -1 : 1), trust: 321, dealer: -45, total: 1510,
  streak: { foreign: i % 2 ? -3 : 3, trust: 2, dealer: -1, total: i % 2 ? -3 : 3, mf: i % 2 ? -2 : 2 }, mf: { net: i % 2 ? -2345 : 2345, netAmount: i % 2 ? -123456789 : 123456789, pct: 3.4 }, score: 4, aboveMa20: false });
const CH_CHIPS = { status: 'ok', date: DATE, dates: [DATE, '2026-12-16'], sources: { TSE: {}, OTC: {} }, mainForceRows: 6, stocks: Object.fromEntries(CC.map((c, i) => [c, chStock(c, i)])) };
const BREW = { status: 'ok', days: { [DATE]: { brew: CC.map((c) => ({ code: c, boxHigh: 110, score: 12 })), launch: [{ code: '9102', price: 101, eod: true, score: 13 }] } } };
const lrow = (c, i, side) => ({ code: c, name: NM[c], chip: side === 'buy' ? 12.345 - i : -3.21 - i, chip1: side === 'buy' ? 12.3 - i : -3.2 - i, score: 13 - i, b20: 12.3, b60: -23.4, star: i === 0, capital: i === 1 ? 12.5 : null, vs: i === 2 ? '2026-11-28' : null });
const RADAR = { status: 'ok', week: '2026-12-12', latest: '2026-12-12', scoreDate: DATE, universe: 6, market: 1800,
  lists: [{ date: '2026-12-12', buy: CC.map((c, i) => lrow(c, i, 'buy')), sell: CC.slice(0, 3).map((c, i) => lrow(c, i, 'sell')), excluded: [], outside: { buy: [], sell: [] } }],
  cumulative: { dates: ['2026-11-21', '2026-11-28', '2026-12-05', '2026-12-12'], allWeeks: 4, rows: CC.map((c, i) => ({ code: c, name: NM[c], score: 12, b20: 1.2, b60: 2.3, group: '甲族群', grid: [[1 + i, 5.1], [0, -1], [3, 4.2], [2, 6]] })) },
  groups: [{ name: '甲族群', avg: 5.5, count: 6, members: CC.map((c, i) => ({ code: c, name: NM[c], chip: 6.1 - i, score: 12 - i, rank: i < 3 ? i + 1 : 0 })) }],
  streaks: { six: { weeks: 6, from: '2026-11-07', to: '2026-12-12', rows: CC.map((c, i) => ({ code: c, name: NM[c], avg: 4.56 - i * 0.3, ups: 5, score: 11 })) }, three: { weeks: 3, from: '2026-11-28', to: '2026-12-12', rows: CC.map((c) => ({ code: c, name: NM[c], avg: 3.21, score: 9 })) } },
  hot: { cards: CC.slice(0, 4).map((c, i) => ({ code: c, name: NM[c], chip: 8.8, rank: i + 1, b20: 3, b60: 4, trail: [{ date: '2026-12-12', chip: 8.8, rank: 1 }, { date: '2026-12-05', chip: -1.2 }] })), leaders: [{ code: '9101', name: NM[9101], group: '甲族群', chip: 8.8 }] },
  rules: { groupShow: 10 } };
const wcard = (c) => ({ code: c, name: NM[c], group: '甲族群', chip: 6.1, chip1: 6.1, close: 100, week: 3.2, score: 12, ups: 3, star: true, after: null });
const WEEKLY = { status: 'ok', week: '2026-12-12', latest: '2026-12-12', prevWeek: '2026-12-05', weeks: ['2026-12-12', '2026-12-05'], counts: { buy: 6, sell: 3, togetherGroups: 1, togetherStocks: 2 },
  summary: { top: { name: '甲族群', together: true, listed: 2 }, newIn: [], dropped: [], together: [{ name: '甲族群', count: 2 }], twoWeeks: [], against: [] },
  recon: { from: '2026-12-05', to: '2026-12-12', taiex: 1.2, buy: { avg: 2.3, count: 6, up: 4, priced: 6, best: CC.slice(0, 5).map((c) => ({ code: c, name: NM[c], group: '甲族群', chg: 3.3 })), worst: CC.slice(3, 6).map((c) => ({ code: c, name: NM[c], group: '乙', chg: -2 })) }, sell: { avg: -1, count: 3, up: 1, priced: 3, best: [], worst: [] } },
  ranking: [], together: [{ name: '甲族群', rank: 1, prevRank: 2, count: 2, cards: [wcard('9101'), wcard('9102')] }], single: [wcard('9103')], sell: [wcard('9104')], nogroup: [], against: [], rules: { weeks: 4, sellShow: 10 } };

async function newPage(browser, opt){
  opt = opt || {};
  const ctx = await browser.newContext(Object.assign({ viewport: { width: opt.vw || 1700, height: opt.vh || 900 }, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, opt.mobile ? { isMobile: true, hasTouch: true } : {}));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('__seeded')){ Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('__seeded', '1'); } } catch (_) {} },
    Object.assign({ chipAsof: 'day', mStkMin: '3' }, opt.ls || {}));
  await ctx.clock.install({ time: new Date('2026-12-17T10:30:00Z') });   // 固定時鐘（18:30 台北、盤後）
  const page = await ctx.newPage();
  const errs = [], hunt = { n: 0, at: 0 };
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  const html = await renderHome();
  await page.route((u) => u.origin + u.pathname === U, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  await page.route('**/api/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await page.route('**/api/watch-quotes**', (r) => {
    const codes = (new URL(r.request().url()).searchParams.get('codes') || '').split(',');
    const q = {};
    codes.forEach((c) => { if (quotes[c]) q[c] = Object.assign({ name: '測' + c, change: 0, volume: 1000, limitUp: false, limitDown: false }, quotes[c]); });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ quotes: q }) });
  });
  await page.route('**/api/chip-radar-latest**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(opt.noChip ? {} : GM_CHIP) }));
  await page.route('**/api/chips-daily**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(opt.chips || CHIPS) }));
  await page.route((u) => u.pathname === '/api/chip-radar', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(RADAR) }));
  await page.route('**/api/chip-weekly**', (r) => { hunt.wk = (hunt.wk || 0) + 1; r.fulfill({ contentType: 'application/json', body: JSON.stringify(WEEKLY) }); });
  await page.route('**/api/brew-launch-history**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(BREW) }));
  await page.route('**/api/inst-rank**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(INST) }));
  await page.route('**/api/revenue-hunt**', async (r) => { hunt.n += 1; if (opt.huntDelay) await new Promise((x) => setTimeout(x, opt.huntDelay)); hunt.at = Date.now(); r.fulfill({ contentType: 'application/json', body: JSON.stringify(HUNT) }); });
  await page.goto(U, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal{display:none !important}' });
  await page.waitForFunction(() => typeof openWatchPanel === 'function' && typeof openGroupDetail === 'function' && typeof openStreakPanel === 'function' && typeof rvsOf === 'function' && typeof mShell === 'object', null, { timeout: 20000 });
  return { ctx, page, errs, hunt };
}

// 自選股視窗：解析 #wlTable 的表（表頭文字、每列 colSpan 加總、分數格的欄位起點）
const wlT = (page) => page.evaluate(() => {
  const tb = document.querySelector('#wlTable table');
  if (!tb) return null;
  const heads = [...tb.querySelectorAll('thead th')].map((th) => (th.childNodes[0] ? th.childNodes[0].textContent : th.textContent).replace(/[▲▼⇅]/g, '').trim());
  const colOf = (td) => { let n = 0, p = td.previousElementSibling; while (p){ n += p.colSpan || 1; p = p.previousElementSibling; } return n; };
  const rows = [...tb.querySelectorAll('tbody tr[data-code]')].map((tr) => { const td = tr.querySelector('td.rvs-td'); return { code: tr.dataset.code, span: [...tr.children].reduce((a, c) => a + (c.colSpan || 1), 0), rvCol: td ? colOf(td) : -1, rv: td ? td.textContent : 'NOCELL', click: td ? (td.dataset.rvCell || '') : '' }; });
  return { heads, idx: heads.indexOf('營收分數'), rows, order: rows.map((r) => r.code) };
});
const only91 = (a) => a.filter((c) => /^91\d\d$/.test(c));

// 族群成分股視窗：把編的族群放進 lastData，換掉 openStockChart（只記錄）
async function gmSetup(page, codes){
  await page.evaluate((a) => {
    const cs = a.codes || Object.keys(a.NAMES);
    lastData = { groups: [{ name: '測試族群', avgChange: 1, stocks: cs.map((c) => ({ code: c, name: a.NAMES[c], changePercent: a.PCT[c], price: a.PX[c] })) }] };
    groupDailyChanges = { dates: ['2026-12-16', '2026-12-15'], stocks: { 9101: { pct: [-3, -2] }, 9102: { pct: [-4, -3] }, 9103: { pct: [6, 6] }, 9105: { pct: [5, 5] } } };
    mainForceRanking = [{ code: '9101', strengthPct: 12.3 }, { code: '9102', strengthPct: -4.5 }, { code: '9105', strengthPct: -11.2 }];
    window.__osc = [];
    window.openStockChart = function(){ window.__osc.push([].slice.call(arguments, 0, 2).join(',')); };
  }, { NAMES: GM_NAMES, PCT: GM_PCT, PX: GM_PX, codes });
}
const gmOrder = (page) => page.evaluate(() => [...document.querySelectorAll('#gmList .stock-row[data-code]')].map((r) => r.dataset.code));
const gmCells = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#gmList .stock-row[data-code]')].map((r) => [r.dataset.code, (r.querySelector('.srow-right > .srvs') || {}).textContent || 'NOCELL'])));
const gmHead = (page) => page.evaluate(() => [...document.querySelectorAll('#gmList .stock-col-labels .srow-right > span')].filter((s) => getComputedStyle(s).display !== 'none').map((s) => s.textContent));
const openStreak = (page) => page.evaluate(async () => { mShell.chips = null; mChipsLoad(true); for (let i = 0; i < 60 && !(mShell.chips && mShell.chips.data); i++) await new Promise((x) => setTimeout(x, 100)); openStreakPanel(); });

(async () => {
  const browser = await chromium.launch();
  const allErrs = [];

  // ================= W. 自選股視窗（#watchModal）五種檢視 =================
  {
    const { ctx, page, errs, hunt } = await newPage(browser, { ls: lsW(), huntDelay: 1200 });
    await page.evaluate(() => {
      window.__rw = [];
      const orig = window.renderWatchTable;
      window.renderWatchTable = function(){ window.__rw.push(new Error().stack || ''); return orig.apply(this, arguments); };
      window.__oc = 0; window.openStockChart = () => { window.__oc += 1; };
      openWatchPanel();
    });
    await page.waitForSelector('#wlTable tr[data-code="9101"] td.rvs-td', { timeout: 10000 });
    const pre = await page.evaluate(() => document.querySelector('#wlTable tr[data-code="9101"] td.rvs-td').textContent);
    check('自選股：獵股資料還沒到，格子先是「—」', pre === '—', pre);
    await page.waitForFunction(() => (document.querySelector('#wlTable tr[data-code="9101"] td.rvs-td') || {}).textContent === '4.5', null, { timeout: 8000 }).catch(() => {});
    const viaRefresh = await page.evaluate(() => window.__rw.some((s) => /rvsRefresh/.test(s)));
    check('自選股：資料到了 rvsRefresh 自己重畫這張表（不用等 15 秒報價）', viaRefresh, null);

    // live
    let t = await wlT(page);
    check('即時報價：營收分數在「盤中大戶力」右邊、「漲跌幅」左邊，共 12 欄', t.heads[t.idx - 1] === '盤中大戶力' && t.heads[t.idx + 1] === '漲跌幅' && t.heads.length === 12, t.heads);
    check('即時報價：每列 12 格、分數格在同一欄', t.rows.every((r) => r.span === 12 && r.rvCol === t.idx), t.rows);
    check('即時報價：每檔分數（9104 分數空白也可以點）', same(Object.fromEntries(t.rows.map((r) => [r.code, r.rv])), SCORES) && t.rows.every((r) => r.click === r.code), t.rows);
    await page.click('#wlTable th[data-sortcol="rv"]');
    t = await wlT(page);
    const arrow1 = await page.evaluate(() => ({ th: document.querySelector('#wlTable th[data-sortcol="rv"]').textContent, btn: !!document.querySelector('.wl-sort[data-sort="rv"].active, .wl-sort.active[data-sort="rv"]') }));
    check('即時報價：點表頭「營收分數」→ 大到小、沒資料最後，表頭有 ▼、排序鈕亮', same(t.order, DESC) && /▼/.test(arrow1.th) && arrow1.btn, { order: t.order, arrow1 });
    await page.click('#wlTable th[data-sortcol="rv"]');
    t = await wlT(page);
    const arrow2 = await page.evaluate(() => document.querySelector('#wlTable th[data-sortcol="rv"]').textContent);
    check('即時報價：再點 → 小到大、沒資料還是最後（▲）', same(t.order, ASC) && /▲/.test(arrow2), { order: t.order, arrow2 });
    await page.evaluate(() => { wlSetPinned('9104', true); wlPickSort('manual'); wlPickSort('rv'); });
    t = await wlT(page);
    check('即時報價：置頂的（9104）照樣固定最前，其他照分數大到小', same(t.order, ['9104', '9105', '9101', '9103', '9102', '9106']), t.order);
    await page.evaluate(() => { wlSetPinned('9104', false); });
    t = await wlT(page);
    await page.click('#wlTable tr[data-code="9103"] td.rvs-td');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 });
    const rc = await page.evaluate(() => {
      const ri = document.querySelector('#rcModal .chips-inner').getBoundingClientRect();
      const el = document.elementFromPoint(ri.left + ri.width / 2, ri.top + 20);
      const wm = document.getElementById('watchModal');
      return { code: rcState.code, list: rcState.list.map((x) => x.code), names: rcState.list.filter((x) => x.name && x.name !== x.code).length, idx: rcState.idx, oc: window.__oc,
        open: !wm.hidden, behind: wm.classList.contains('behind-chart'), zr: +getComputedStyle(document.getElementById('rcModal')).zIndex, zw: +getComputedStyle(wm).zIndex, top: !!(el && el.closest('#rcModal')) };
    });
    check('即時報價：點 9103 的分數 → 開 9103 營收卡，名單＝表格現在的順序、每檔有名字，不開 K 線', rc.code === '9103' && same(rc.list, t.order) && rc.names === 6 && rc.idx === t.order.indexOf('9103') && rc.oc === 0, { rc, order: t.order });
    check('即時報價：自選股視窗還開著、營收卡在最上層', rc.open && !rc.behind && rc.zr > rc.zw && rc.top, rc);
    await page.evaluate(() => { document.getElementById('rcModal').hidden = true; });
    await page.click('#wlTable tr[data-code="9106"] .wl-stock');
    const oc = await page.evaluate(() => ({ oc: window.__oc, rc: document.getElementById('rcModal').hidden }));
    check('即時報價：點代號照樣開 K 線、不開營收卡', oc.oc === 1 && oc.rc, oc);

    // g2：指數、ETF 沒有分數、不給點
    await page.evaluate(() => { wl.active = 'g2'; renderWatch(); });
    await page.waitForSelector('#wlTable tr[data-code="0050"]', { timeout: 5000 });
    t = await wlT(page);
    const g2 = Object.fromEntries(t.rows.map((r) => [r.code, r.rv + (r.click ? '' : '(不能點)')]));
    check('即時報價：指數、ETF 顯示「—」不能點；9101 照樣有分數', g2.IDX_TAIEX === '—(不能點)' && g2['0050'] === '—(不能點)' && g2[9101] === '4.5', g2);
    await page.evaluate(() => { wl.active = 'g1'; });

    // pnl
    await page.evaluate(() => { wl.view = 'pnl'; wl.sortPnl = 'manual'; renderWatch(); });
    t = await wlT(page);
    check('持股損益：營收分數在「今日損益」右邊、「明天防守」左邊，共 12 欄、每列 12 格', t.heads[t.idx - 1] === '今日損益' && t.heads[t.idx + 1] === '明天防守' && t.heads.length === 12 && t.rows.every((r) => r.span === 12 && r.rvCol === t.idx), t);
    await page.click('#wlTable th[data-sortcol="rv"]');
    t = await wlT(page);
    check('持股損益：點表頭 → 大到小（沒填成本的也照分數排）', same(t.order, DESC), t.order);
    const ed = await page.evaluate(() => { wl.editing = { gid: 'g1', code: '9102' }; renderWatchTable(); const td = document.querySelector('#wlTable tr.wl-edit-row td'); const n = td ? td.colSpan : 0; wl.editing = null; renderWatchTable(); return n; });
    check('持股損益：編輯列跨滿 12 欄', ed === 12, ed);

    // chips（9101、9105 有盤後資料，其他沒有）
    await page.evaluate(() => {
      wlCk = { key: wlCheckupCodes().join(','), data: { status: 'ok', date: '2026-12-17', rows: [] }, at: Date.now(), loading: false, error: '',
        byCode: { 9101: { close: 100, chgPct: 1, chip: { inst5: 10, mf5: 5 }, hiLen: 3, date: '2026-12-17' }, 9105: { close: 50, chgPct: 2, chip: {}, hiLen: 1, date: '2026-12-17' } } };
      wl.view = 'chips'; wl.sortChips = 'manual'; renderWatch();
    });
    t = await wlT(page);
    check('盤後籌碼：營收分數在「主力5日」右邊、「大戶週增」左邊，共 13 欄', t.heads[t.idx - 1] === '主力5日' && t.heads[t.idx + 1] === '大戶週增' && t.heads.length === 13, t.heads);
    check('盤後籌碼：有資料、沒資料的列都是 13 格，分數格在同一欄', t.rows.length === 6 && t.rows.every((r) => r.span === 13 && r.rvCol === t.idx), t.rows);
    const tagCol = await page.evaluate(() => { const tr = document.querySelector('#wlTable tr[data-code="9102"]'), tds = [...tr.children], td = tds[tds.length - 3]; let n = 0, p = td.previousElementSibling; while (p){ n += p.colSpan || 1; p = p.previousElementSibling; } return n; });
    check('盤後籌碼：沒資料的列，醞釀／發動標籤落在自己那欄（修掉原本錯一欄）；9102 分數 2.0', tagCol === t.heads.indexOf('醞釀／發動') && t.rows.find((r) => r.code === '9102').rv === '2.0', { tagCol, heads: t.heads });
    await page.click('#wlTable th[data-sortcol="rv"]');
    t = await wlT(page);
    check('盤後籌碼：點表頭 → 大到小（沒盤後資料的也照分數排）', same(t.order, DESC), t.order);

    // digest
    await page.evaluate(() => {
      wlDg = { key: wlCheckupCodes().join(','), data: { status: 'ok', rows: [], pending: [] }, at: Date.now(), loading: false, error: '', byCode: {}, round: 0, timer: null };
      wl.view = 'digest'; wl.sortDigest = 'manual'; renderWatch();
    });
    t = await wlT(page);
    check('一頁看完：營收分數是最後一欄（「最新一季」右邊），共 11 欄、每列 11 格', t && t.heads[t.heads.length - 1] === '營收分數' && t.heads[t.idx - 1] === '最新一季' && t.heads.length === 11 && t.rows.every((r) => r.span === 11 && r.rvCol === t.idx), t);
    await page.click('#wlTable th[data-sortcol="rv"]');
    t = await wlT(page);
    check('一頁看完：點表頭 → 大到小', same(t.order, DESC), t.order);

    // mcl（融資斷頭）
    await page.evaluate(() => {
      window.wlMclFetch = () => {};
      const codes = wl.data.groups.find((g) => g.id === 'g1').items.map((it) => it.code);
      wlMcl.key = codes.slice().sort().join(',');
      wlMcl.data = { status: 'ok', date: '2026-12-17', rows: codes.map((c) => ({ code: c, name: '測' + c, group: '甲', market: 'TSE', close: 50, monthHigh: 60, a: 40, b: 45, margin: null })) };
      wlMcl.at = Date.now(); wlMcl.loading = false; wlMcl.sortKey = 'bGap'; wlMcl.sortDir = 1;
      wl.view = 'mcl'; renderWatch();
    });
    t = await wlT(page);
    check('融資斷頭：營收分數在「均線分數」右邊、「融資餘額」左邊，共 17 欄、每列 17 格', t && t.heads[t.idx - 1] === '均線分數' && /^融資餘額/.test(t.heads[t.idx + 1]) && t.heads.length === 17 && t.rows.every((r) => r.span === 17 && r.rvCol === t.idx), t);
    await page.click('#wlTable th[data-wl-mcl-sort="_rv"]');
    t = await wlT(page);
    check('融資斷頭：點表頭 → 大到小', same(t.order, DESC), t.order);
    await page.click('#wlTable th[data-wl-mcl-sort="_rv"]');
    t = await wlT(page);
    check('融資斷頭：再點 → 小到大、沒資料還是最後', same(t.order, ASC), t.order);
    await page.click('#wlTable tr[data-code="9103"] td.rvs-td');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 });
    const rc2 = await page.evaluate(() => ({ code: rcState.code, list: rcState.list.map((x) => x.code), names: rcState.list.map((x) => x.name), oc: window.__oc }));
    check('融資斷頭：點分數開營收卡（名單＝表的順序、名字＝測91xx），不觸發整列開 K 線', rc2.code === '9103' && same(rc2.list, t.order) && rc2.names.every((n, i) => n === '測' + rc2.list[i]) && rc2.oc === 1, rc2);
    await page.evaluate(() => { document.getElementById('rcModal').hidden = true; });
    const dg = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<table>' + mclTheadHtml(false, wlMcl) + '<tbody>' + mclRowHtml(Object.assign({ _lgs: { n: 0, t: [null, null, null], hold: null } }, wlMcl.data.rows[0]), new Set()) + '</tbody></table>'; return { head: /營收分數/.test(d.innerHTML), cell: !!d.querySelector('td.rvs-td') }; });
    check('個股問診的融資斷頭表不變（沒有營收分數欄）', !dg.head && !dg.cell, dg);
    check('自選股：開視窗＋切五種檢視，全市場表只抓一次', hunt.n === 1, hunt.n);
    allErrs.push(...errs); await ctx.close();
  }
  // ---- W2. 手機寬度：表在框裡左右捲，分數格點得到 ----
  {
    const { ctx, page, errs } = await newPage(browser, { vw: 390, vh: 844, ls: lsW() });
    await page.evaluate(() => openWatchPanel());
    await page.waitForFunction(() => document.querySelector('#wlTable tr[data-code="9101"] .rvs-chip'), null, { timeout: 10000 });
    const m = await page.evaluate(() => {
      const w = document.querySelector('#wlTable .wl-table-wrap') || document.querySelector('.wl-table-wrap');
      const td = document.querySelector('#wlTable tr[data-code="9102"] td.rvs-td');
      td.scrollIntoView({ block: 'center', inline: 'center' });
      const b = td.getBoundingClientRect(), el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { scroll: w.scrollWidth > w.clientWidth, sticky: getComputedStyle(document.querySelector('#wlTable tbody tr td')).position, hit: !!(el && (el === td || td.contains(el))) };
    });
    check('自選股（手機 390）：表在框裡左右捲、第一欄釘住、分數格沒被蓋住', m.scroll && m.sticky === 'sticky' && m.hit, m);
    await page.click('#wlTable tr[data-code="9102"] td.rvs-td');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 });
    const top = await page.evaluate(() => { const b = document.querySelector('#rcModal .chips-inner').getBoundingClientRect(); const el = document.elementFromPoint(b.left + b.width / 2, b.top + 20); return { code: rcState.code, top: !!(el && el.closest('#rcModal')) }; });
    check('自選股（手機 390）：點分數開營收卡、在最上層', top.code === '9102' && top.top, top);
    allErrs.push(...errs); await ctx.close();
  }

  // ================= G. 族群成分股視窗（#gmList）=================
  {
    const { ctx, page, errs, hunt } = await newPage(browser, { vw: 1280, vh: 850 });
    await gmSetup(page);
    await page.evaluate(async () => { await rhLoad(true); openGroupDetail('測試族群'); });
    await page.waitForFunction(() => document.querySelector('#gmList .schip'), null, { timeout: 5000 });   // 籌碼資料回來會自己重畫
    const head = await gmHead(page);
    check('族群：表頭最後兩欄是「本週籌碼、營收分數」', same(head.slice(-2), ['本週籌碼', '營收分數']), head);
    const cnt = await page.evaluate(() => { const h = document.querySelectorAll('#gmList .stock-col-labels .srow-right > span').length; const rs = [...document.querySelectorAll('#gmList .stock-row .srow-right')]; return { h, rows: rs.map((r) => r.children.length), last: rs.every((r) => r.lastElementChild.classList.contains('srvs')) }; });
    check('族群：每列右邊的格數跟表頭一樣、營收分數是最後一格', cnt.rows.every((n) => n === cnt.h) && cnt.last, cnt);
    const cells = await gmCells(page);
    check('族群：每檔分數（9107 不在獵股表＝「—」）', same(cells, { 9101: '4.5', 9102: '2.0', 9106: '0.0', 9107: '—', 9104: '—', 9103: '3.2', 9105: '5.0' }), cells);
    const attrs = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#gmList .stock-row[data-code]')].map((r) => [r.dataset.code, (r.querySelector('.srvs') || { dataset: {} }).dataset.rvCell || ''])));
    check('族群：獵股表裡的（含分數空白的 9104）可以點，9107 不行', attrs[9104] === '9104' && attrs[9101] === '9101' && attrs[9107] === '', attrs);
    const cls = await page.evaluate(() => Object.fromEntries(['9101', '9102', '9103', '9105'].map((c) => [c, (document.querySelector('#gmList .stock-row[data-code="' + c + '"] .rvs-chip') || {}).className || ''])));
    check('族群：≥4 紅底、<2.5 灰字、中間沒特別色', /rvs-hi/.test(cls[9101]) && /rvs-hi/.test(cls[9105]) && /rvs-lo/.test(cls[9102]) && !/rvs-(hi|lo)/.test(cls[9103]), cls);
    const lo = await page.evaluate(() => getComputedStyle(document.querySelector('#gmList .stock-row[data-code="9102"] .rvs-chip')).color);
    check('族群：深色視窗裡 <2.5 分的灰字看得到（不是 #4b5563）', lo !== 'rgb(75, 85, 99)', lo);
    const ord = await gmOrder(page);
    await page.click('#gmList .stock-row[data-code="9103"] .srvs');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 });
    const rc = await page.evaluate(() => ({ code: rcState.code, list: rcState.list.map((x) => x.code), names: rcState.list.filter((x) => x.name).length, idx: rcState.idx, osc: window.__osc.slice(), gm: !document.getElementById('groupModal').hidden }));
    check('族群：點 9103 的分數 → 開 9103 營收卡、不開 K 線、族群視窗還在', rc.code === '9103' && rc.osc.length === 0 && rc.gm, rc);
    check('族群：營收卡名單＝族群視窗現在的順序（9107 不在）、每檔有名字', same(rc.list, ord.filter((c) => c !== '9107')) && rc.idx === rc.list.indexOf('9103') && rc.names === rc.list.length, { rc, ord });
    const top = await page.evaluate(() => { const b = document.querySelector('#rcModal .chips-inner').getBoundingClientRect(); const el = document.elementFromPoint(b.left + b.width / 2, b.top + 20); return { inRc: !!(el && el.closest('#rcModal')), zr: +getComputedStyle(document.getElementById('rcModal')).zIndex, zg: +getComputedStyle(document.getElementById('groupModal')).zIndex }; });
    check('族群：營收卡蓋在族群視窗上面', top.inRc && top.zr > top.zg, top);
    await page.keyboard.press('Escape');
    const esc1 = await page.evaluate(() => ({ rc: document.getElementById('rcModal').hidden, gm: document.getElementById('groupModal').hidden }));
    check('族群：Esc 第一下只關營收卡，族群視窗留著', esc1.rc === true && esc1.gm === false, esc1);
    await page.evaluate(() => openGroupDetail('測試族群'));   // 跟 refresh() 每輪一樣重畫
    const cells2 = await gmCells(page);
    check('族群：報價重畫後分數還在', same(cells2, cells), cells2);
    await page.click('#gmList .stock-row[data-code="9101"] .sname');
    const osc = await page.evaluate(() => window.__osc.slice());
    check('族群：點名字照樣開 K 線', same(osc, ['9101,測試名稱']), osc);
    check('族群：獵股表只抓一次', hunt.n === 1, hunt.n);
    const vis = await page.evaluate(() => { const out = {}; ['bot-window-mode', 'wg-window-mode', 'hw-window-mode'].forEach((k) => { document.body.classList.add(k); openRevChart('9101', '測一'); out[k] = getComputedStyle(document.getElementById('rcModal')).display; document.getElementById('rcModal').hidden = true; document.body.classList.remove(k); }); return out; });
    check('族群：機器人／自選族群個股／每日功課另開的視窗裡，營收卡沒被隱藏規則吃掉', Object.values(vis).every((v) => v !== 'none'), vis);
    allErrs.push(...errs); await ctx.close();
  }
  {
    const { ctx, page, errs, hunt } = await newPage(browser, { vw: 1280, vh: 850, noChip: true, huntDelay: 1200 });
    await gmSetup(page);
    await page.evaluate(() => openGroupDetail('測試族群'));
    const h = await gmHead(page);
    check('族群：沒有籌碼資料時表頭最後是「成交價、營收分數」', same(h.slice(-2), ['成交價', '營收分數']), h);
    const c0 = await gmCells(page);
    check('族群：獵股資料還沒到每格「—」', Object.values(c0).every((v) => v === '—'), c0);
    await page.waitForFunction(() => (document.querySelector('#gmList .stock-row[data-code="9101"] .srvs') || {}).textContent === '4.5', null, { timeout: 8000 }).catch(() => {});
    const c1 = await gmCells(page);
    check('族群：資料到了 rvsRefresh 自己重畫、只抓一次', c1[9101] === '4.5' && c1[9105] === '5.0' && hunt.n === 1, { c1, n: hunt.n });
    allErrs.push(...errs); await ctx.close();
  }
  // 版面：各寬度名字不壓到右邊數字、整列不超出視窗
  const lay = [];
  for (const vw of [1280, 721, 700, 660, 600, 520, 481, 480, 414, 390, 375]){
    const { ctx, page, errs } = await newPage(browser, { vw, vh: 850, mobile: vw <= 480 });
    await gmSetup(page);
    await page.evaluate(async () => { await rhLoad(true); openGroupDetail('測試族群'); });
    await page.waitForFunction(() => document.querySelector('#gmList .schip'), null, { timeout: 5000 });
    const m = await page.evaluate(() => {
      const inner = document.querySelector('.group-modal-inner');
      const rows = [...document.querySelectorAll('#gmList .stock-row')];
      const ov = rows.map((r) => { const L = r.querySelector('.srow-left'), R = r.querySelector('.srow-right'); return Math.round(Math.max(...[...L.children].map((k) => k.getBoundingClientRect().right)) - R.getBoundingClientRect().left); });
      const out = rows.map((r) => Math.round(r.querySelector('.srow-right').getBoundingClientRect().right - r.getBoundingClientRect().right));
      return { ov: Math.max(...ov), out: Math.max(...out), hsw: inner.scrollWidth - inner.clientWidth };
    });
    const lim = vw <= 375 ? 12 : 0;   // 375：還沒加欄時就壓到 12px，只要求不比原本差
    if (!(m.ov <= lim && m.out <= 0 && m.hsw <= 0)) lay.push({ vw, m });
    allErrs.push(...errs); await ctx.close();
  }
  check('族群：1280～375 共 11 種寬度，名字不壓到右邊數字、右邊不超出列、視窗不左右捲', lay.length === 0, lay);
  // ---- G2. 手機殼的族群頁（左右滑的寬表）----
  {
    const { ctx, page, errs } = await newPage(browser, { vw: 390, vh: 844, mobile: true });
    await gmSetup(page);
    await page.evaluate(async () => {
      window.mOpenStock = function(c){ window.__mos = c; };
      mShell.view = { back: true, kind: 'grp', key: '測試族群', title: '測試族群' }; mRender();
      for (let i = 0; i < 60 && !rhState.data; i++) await new Promise((x) => setTimeout(x, 100));
      mRender();
    });
    const ok = await page.waitForFunction(() => { const e = document.querySelector('#mBody .m-wr[data-mcode="9101"] .m-rv'); return e && e.textContent === '4.5'; }, null, { timeout: 8000 }).then(() => true, () => false);
    const m = await page.evaluate(() => {
      const h = [...document.querySelectorAll('#mBody .m-wh > span')].map((s) => s.textContent);
      const rows = [...document.querySelectorAll('#mBody .m-wr[data-mcode]')];
      return { on: mShell.on, last: h[h.length - 1], hn: h.length, cells: rows.map((r) => r.children.length), txt: Object.fromEntries(rows.map((r) => { const e = r.querySelector('.m-rv'); return [r.dataset.mcode, e ? e.textContent + (e.dataset.rvCell ? '' : '(不能點)') : 'NOCELL']; })),
        cols: getComputedStyle(rows[0]).gridTemplateColumns.split(' ').length, order: [...document.querySelectorAll('#mBody [data-rv-cell]')].map((e) => e.dataset.rvCell) };
    });
    check('手機族群頁：最後一欄「營收分數」、每列格數跟表頭／欄寬一樣、分數對（9107 不能點）', ok && m.on && m.last === '營收分數' && m.cells.every((n) => n === m.hn) && m.cols === m.hn && m.txt[9101] === '4.5' && m.txt[9104] === '—' && m.txt[9107] === '—(不能點)', m);
    await page.evaluate(() => { const e = document.querySelector('#mBody .m-wr[data-mcode="9103"] .m-rv'); e.scrollIntoView({ inline: 'center', block: 'center' }); });
    await page.tap('#mBody .m-wr[data-mcode="9103"] .m-rv');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 }).catch(() => {});
    const t = await page.evaluate(() => ({ open: !document.getElementById('rcModal').hidden, code: rcState.code, list: rcState.list.map((x) => x.code), names: rcState.list.filter((x) => x.name).length, mos: window.__mos || null }));
    check('手機族群頁：點分數 → 開營收卡（不開個股頁）、名單＝表的順序、每檔有名字', t.open && t.code === '9103' && same(t.list, m.order) && t.names === t.list.length && t.mos === null, { t, order: m.order });
    allErrs.push(...errs); await ctx.close();
  }

  // ================= S. 籌碼連三買（#streakModal）＋手機子分頁 =================
  {
    const { ctx, page, errs, hunt } = await newPage(browser, { vw: 1280, vh: 950, huntDelay: 2500 });
    await openStreak(page);
    await page.waitForSelector('#streakBody .stk-card tr.dyn-row', { timeout: 8000 });
    const pre = await page.evaluate(() => [...document.querySelectorAll('#streakBody tr.dyn-row[data-code="9101"] td.rvs-td')].map((t) => t.textContent));
    check('連三買：資料還沒到，格子先是「—」', same(pre, ['—']), pre);
    await page.waitForFunction(() => { const t = document.querySelector('#streakBody tr.dyn-row[data-code="9101"] td.rvs-td'); return t && t.textContent === '4.5'; }, null, { timeout: 12000 }).catch(() => {});
    const lag = Date.now() - hunt.at;
    check('連三買：資料到了很快重畫（rvsRefresh，不是等 15 秒）', lag < 4000, lag);
    const r = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('#streakBody .stk-card')].filter((c) => c.querySelector('table'));
      const star = cards[0], heads = [...star.querySelectorAll('thead th')].map((x) => x.textContent.trim());
      const cells = Object.fromEntries([...document.querySelectorAll('#streakBody tr.dyn-row')].map((tr) => [tr.dataset.code, tr.querySelector('td.rvs-td').textContent + (tr.querySelector('td.rvs-td').dataset.rvCell ? '' : '(不能點)')]));
      const mis = cards.map((c) => { const ths = c.querySelectorAll('thead th').length; return [...c.querySelectorAll('tbody tr')].every((tr) => tr.children.length === ths); });
      const old = (() => { const tr = star.querySelector('tr[data-code="9104"]'), td = [...tr.querySelectorAll('td')]; return td.slice(2, 5).map((t) => t.innerText.trim()).join('/') + ':' + td[5].innerText.trim(); })();
      const over = cards.map((c) => c.querySelector('.stk-scroll').scrollWidth - c.querySelector('.stk-scroll').clientWidth);
      const cols = getComputedStyle(document.querySelector('#streakBody .stk-grid')).gridTemplateColumns.split(' ').length;
      return { heads, order: [...star.querySelectorAll('tbody tr')].map((x) => x.dataset.code), cells, mis, old, over, cols };
    });
    check('連三買：表頭最右邊是「漲幅、營收分數」、每張卡片每列格數跟表頭一樣', same(r.heads.slice(-2), ['漲幅', '營收分數']) && r.mis.every(Boolean), r);
    check('連三買：分數對（9104 —可點、不在營收表的 9111 —不能點）', r.cells[9101] === '4.5' && r.cells[9102] === '2.0' && r.cells[9103] === '3.2' && r.cells[9104] === '—' && r.cells[9105] === '5.0' && r.cells[9106] === '0.0' && r.cells[9111] === '—(不能點)', r.cells);
    check('連三買：原本欄位位置沒動（td[2..4] 連買天數、td[5] 現價）', /^6\/6\/6:\d/.test(r.old), r.old);
    check('連三買：1280 寬兩欄並排、每張卡片不用左右捲', r.cols === 2 && r.over.every((x) => x <= 1), { cols: r.cols, over: r.over });
    await page.evaluate(() => { window.__bub = false; document.getElementById('streakBody').addEventListener('click', () => { window.__bub = true; }); window.__oc = null; window.openStockChart = (c, n) => { window.__oc = [c, n]; }; });
    await page.click('#streakBody tr.dyn-row[data-code="9103"] td.rvs-td');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 });
    const c = await page.evaluate(() => { const m = document.getElementById('rcModal').getBoundingClientRect(); const el = document.elementFromPoint(m.left + m.width / 2, m.top + 40); return { code: rcState.code, list: rcState.list.map((x) => x.code), names: rcState.list.filter((x) => x.name).length, bub: window.__bub, oc: window.__oc, top: !!(el && el.closest('#rcModal')), z: [+getComputedStyle(document.getElementById('rcModal')).zIndex, +getComputedStyle(document.getElementById('streakModal')).zIndex] }; });
    check('連三買：點分數 → 開營收卡；名單＝這張卡片的順序、每檔有名字；不開 K 線；營收卡在最上面', c.code === '9103' && same(c.list, r.order) && c.names === c.list.length && !c.bub && c.oc === null && c.top && c.z[0] > c.z[1], { c, order: r.order });
    await page.evaluate(() => { document.getElementById('rcModal').hidden = true; });
    await page.click('#streakBody tr.dyn-row[data-code="9103"] td.dyn-stk');
    const oc = await page.evaluate(() => window.__oc);
    check('連三買：點股票那格照樣開 K 線', same(oc, ['9103', '測三']), oc);
    check('連三買：全市場表只抓一次', hunt.n === 1, hunt.n);
    allErrs.push(...errs); await ctx.close();
  }
  for (const vw of [1240, 1920]){
    const { ctx, page, errs } = await newPage(browser, { vw, vh: 950 });
    await page.evaluate(() => rhLoad(true));
    await openStreak(page);
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => { const cards = [...document.querySelectorAll('#streakBody .stk-card')].filter((c) => c.querySelector('table')); return { cols: getComputedStyle(document.querySelector('#streakBody .stk-grid')).gridTemplateColumns.split(' ').length, over: cards.map((c) => c.querySelector('.stk-scroll').scrollWidth - c.querySelector('.stk-scroll').clientWidth) }; });
    check('連三買：' + vw + ' 寬' + (vw <= 1240 ? '一欄' : '兩欄') + '、不用左右捲', r.cols === (vw <= 1240 ? 1 : 2) && r.over.every((x) => x <= 1), r);
    allErrs.push(...errs); await ctx.close();
  }
  {
    const { ctx, page, errs } = await newPage(browser, { vw: 390, vh: 844, mobile: true });
    await page.evaluate(async () => { mShell.tab = 'intel'; mShell.intelSub = 'streak'; mShell.view = null; mRender(); for (let i = 0; i < 60 && !(mShell.chips && mShell.chips.data && rhState.data); i++) await new Promise((x) => setTimeout(x, 100)); mRender(); });
    await page.waitForFunction(() => { const t = document.querySelector('#mBody .m-row.m-st[data-mcode="9101"] i.m-rv'); return t && t.textContent === '營4.5'; }, null, { timeout: 8000 }).catch(() => {});
    const m = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#mBody .m-row.m-st')];
      const r1 = rows.find((r) => r.dataset.mcode === '9101');
      return { on: mShell.on, tags: Object.fromEntries(rows.map((r) => { const i = r.querySelector('i.m-rv'); return [r.dataset.mcode, i ? i.textContent + (i.dataset.rvCell ? '' : '(不能點)') + (i.classList.contains('rvs-hi') ? '[紅]' : '') : 'NOTAG']; })),
        bg: r1 ? getComputedStyle(r1.querySelector('i.m-rv')).backgroundColor : '',
        over: document.getElementById('mBody').scrollWidth - document.getElementById('mBody').clientWidth, maxH: Math.max(...rows.map((r) => r.getBoundingClientRect().height)), bad: /NaN|undefined/.test(document.getElementById('mBody').innerHTML),
        order: [...document.querySelectorAll('#mBody [data-rv-cell]')].map((e) => e.dataset.rvCell) };
    });
    check('連三買（手機）：每列多一個「營x.x」標籤（≥4 紅底、9104 營—可點、9111 不能點）', m.on && m.tags[9101] === '營4.5[紅]' && m.tags[9104] === '營—' && m.tags[9111] === '營—(不能點)' && m.tags[9106] === '營0.0' && /220, 38, 38/.test(m.bg), m);
    check('連三買（手機）：不用左右滑、列高 ≤ 80、沒有 NaN／undefined', m.over <= 0 && m.maxH <= 80 && !m.bad, m);
    await page.tap('#mBody .m-row.m-st[data-mcode="9103"] i.m-rv');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 }).catch(() => {});
    const t = await page.evaluate(() => ({ open: !document.getElementById('rcModal').hidden, code: rcState.code, list: rcState.list.map((x) => x.code), names: rcState.list.filter((x) => x.name).length, stockHidden: document.getElementById('mStock').hidden, z: +getComputedStyle(document.getElementById('rcModal')).zIndex }));
    check('連三買（手機）：點標籤 → 開營收卡（不開個股頁）、名單＝畫面上可點標籤的順序、每檔有名字、在最上層', t.open && t.code === '9103' && t.stockHidden && same(t.list, m.order) && t.names === t.list.length && t.z === 5100, t);
    await page.evaluate(() => { document.getElementById('rcModal').hidden = true; });
    await page.tap('#mBody .m-row.m-st[data-mcode="9103"] .m-nm');
    await page.waitForTimeout(400);
    const s = await page.evaluate(() => ({ stock: mShell.stock && mShell.stock.code, hidden: document.getElementById('mStock').hidden }));
    check('連三買（手機）：點名稱照樣開個股頁', s.stock === '9103' && !s.hidden, s);
    allErrs.push(...errs); await ctx.close();
  }

  // ================= C. 籌碼暴增雷達（#chipsModal）：表格分頁＋雷達 =================
  const tabInfo = (page, m, extra) => page.evaluate(({ m, extra }) => {
    Object.assign(chipsState, { measure: m, limit: 30, shortTech: 'all', shortMin: 2, inst: 'foreign' }, extra || {});
    openChipsPanel();
    const t = document.querySelector('#chipsBody table.chips-table');
    if (!t) return { none: document.getElementById('chipsBody').innerText.slice(0, 200) };
    const heads = [...t.querySelectorAll('thead th')].map((x) => x.textContent.trim());
    const i = heads.findIndex((h) => /^營收分數/.test(h));
    const rows = [...t.querySelectorAll('tbody tr[data-code]')];
    return { heads, left: heads[i - 1], me: heads[i], right: heads[i + 1], ths: heads.length, tds: [...new Set(rows.map((r) => r.children.length))], order: rows.map((r) => r.dataset.code),
      ranks: rows.map((r) => (r.querySelector('.chips-rank') || {}).textContent), cells: Object.fromEntries(rows.map((r) => { const td = r.querySelector('td.rvs-td'); return [r.dataset.code, td ? td.textContent + (td.dataset.rvCell ? '' : '(不能點)') : 'NOCELL']; })) };
  }, { m, extra });
  const rvSortOf = (order, dir) => order.map((c, i) => ({ c, i, v: HUNT.rows.find((r) => r[0] === c) ? HUNT.rows.find((r) => r[0] === c)[3] : null }))
    .sort((a, b) => ((a.v === null) !== (b.v === null)) ? (a.v === null ? 1 : -1) : (a.v !== null && a.v !== b.v) ? dir * (a.v - b.v) : a.i - b.i).map((x) => x.c);
  {
    const { ctx, page, errs, hunt } = await newPage(browser, { vw: 1366, chips: CH_CHIPS });
    await page.evaluate(() => rhLoad(true));
    const expect = { foreign: '佔成交量', mf: '佔成交額', brewx: '均線分數', mfx: '均線分數', short: '均線分數' };
    await page.evaluate(() => { Object.assign(chipsState, { measure: 'foreign', side: 'buy', limit: 30 }); openChipsPanel(); });
    await page.waitForSelector('#chipsBody table.chips-table tr[data-code]', { timeout: 8000 });
    const bad = [], seen = {};
    for (const m of Object.keys(expect).concat(['foreign-sell'])){
      await page.evaluate(() => { try { delete chipsBrewCache['2026-12-17']; } catch (_){} });
      const mm = m === 'foreign-sell' ? 'foreign' : m;
      const ex = { rvSort: '', side: m === 'foreign-sell' ? 'sell' : 'buy' };
      let r = await tabInfo(page, mm, ex);
      if (m === 'brewx' || m === 'mfx'){ await page.waitForTimeout(600); r = await tabInfo(page, mm, ex); }
      if (!(r.me && r.left === expect[mm] && r.right === '漲跌幅' && r.tds.length === 1 && r.tds[0] === r.ths && r.order.length)) bad.push({ m, r });
      Object.assign(seen, r.cells || {});
    }
    check('籌碼表：五種分頁（含賣超）都有「營收分數」，在「佔成交量／佔成交額／均線分數」右邊、「漲跌幅」左邊，每列格數＝表頭數', bad.length === 0, bad);
    check('籌碼表：各分頁的分數都對、都可以點（9104 分數空白＝「—」也可以點）', same(Object.keys(seen).sort(), CC) && CC.every((c) => seen[c] === SCORES[c]), seen);
    let r = await tabInfo(page, 'foreign', { rvSort: '', side: 'buy' });
    const orig = r.order;
    check('籌碼表：≥4 紅底', await page.evaluate(() => /rvs-hi/.test(document.querySelector('#chipsBody tr[data-code="9105"] .rvs-chip').className)), null);
    await page.click('#chipsBody th[data-chips-rvsort]');
    r = await tabInfo(page, 'foreign');
    const on1 = await page.evaluate(() => { const th = document.querySelector('#chipsBody th[data-chips-rvsort]'); return { txt: th.textContent, on: th.classList.contains('on') }; });
    const rankOk = r.order.every((c, i) => r.ranks[i] === String(orig.indexOf(c) + 1));
    check('籌碼表：點表頭 → 大到小（沒資料最後、同分照原名次），名次欄仍是原排名，表頭 ▼ 亮', same(r.order, rvSortOf(orig, -1)) && rankOk && /▼/.test(on1.txt) && on1.on, { order: r.order, want: rvSortOf(orig, -1), ranks: r.ranks, on1 });
    await page.click('#chipsBody th[data-chips-rvsort]');
    r = await tabInfo(page, 'foreign');
    check('籌碼表：再點 → 小到大、沒資料還是最後', same(r.order, rvSortOf(orig, 1)), { order: r.order, want: rvSortOf(orig, 1) });
    await page.click('#chipsBody th[data-chips-rvsort]');
    r = await tabInfo(page, 'foreign');
    check('籌碼表：第三下 → 回原本的排名', same(r.order, orig), r.order);
    // 點分數：開營收卡、名單＝表的順序、不開 K 線
    await page.evaluate(() => { chipsState.rvSort = 'desc'; renderChips(); window.__oc = 0; window.openStockChart = () => { window.__oc += 1; }; });
    r = await tabInfo(page, 'foreign');
    await page.click('#chipsBody tr[data-code="9103"] td.rvs-td');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 });
    const ck = await page.evaluate(() => { const b = document.querySelector('#rcModal .chips-inner').getBoundingClientRect(); const el = document.elementFromPoint(b.left + b.width / 2, b.top + 20);
      return { code: rcState.code, list: rcState.list.map((x) => x.code), names: rcState.list.filter((x) => x.name).length, oc: window.__oc, behind: document.getElementById('chipsModal').classList.contains('behind-chart'), top: !!(el && el.closest('#rcModal')), z: [+getComputedStyle(document.getElementById('rcModal')).zIndex, +getComputedStyle(document.getElementById('chipsModal')).zIndex] }; });
    check('籌碼表：點分數 → 開營收卡、名單＝表格現在的順序（每檔有名字）、不開 K 線、營收卡在最上層', ck.code === '9103' && same(ck.list, r.order) && ck.names === ck.list.length && ck.oc === 0 && !ck.behind && ck.top && ck.z[0] > ck.z[1], { ck, order: r.order });
    await page.evaluate(() => { document.getElementById('rcModal').hidden = true; });
    await page.click('#chipsBody tr[data-code="9103"] td.combo-code');
    check('籌碼表：點代號照樣開 K 線', await page.evaluate(() => window.__oc) === 1, null);
    // 放空分頁：「族群⇅」跟營收排序互斥；換分頁重設
    const mx = await page.evaluate(() => {
      Object.assign(chipsState, { measure: 'short', rvSort: 'desc', shortByGroup: false }); renderChips();
      const out = {};
      document.querySelector('#chipsBody th[data-short-group]').click(); out.afterGroup = { rv: chipsState.rvSort, grp: chipsState.shortByGroup };
      document.querySelector('#chipsBody th[data-chips-rvsort]').click(); out.afterRv = { rv: chipsState.rvSort, grp: chipsState.shortByGroup };
      const btn = document.querySelector('#chipsTabs [data-measure="foreign"]'); if (btn) btn.click(); out.afterTab = chipsState.rvSort;
      return out;
    });
    check('籌碼表：放空分頁的「族群⇅」跟營收排序互斥、換分頁營收排序重設', mx.afterGroup.rv === '' && mx.afterGroup.grp === true && mx.afterRv.rv === 'desc' && mx.afterRv.grp === false && mx.afterTab === '', mx);
    const keep = await page.evaluate(() => { Object.assign(chipsState, { measure: 'short', rvSort: '', shortByGroup: true }); renderChips(); chipsState.measure = 'foreign'; renderChips(); document.querySelector('#chipsBody th[data-chips-rvsort]').click(); const k = chipsState.shortByGroup; Object.assign(chipsState, { rvSort: '', shortByGroup: false }); return k; });
    check('籌碼表：在別的分頁按營收排序，不會關掉放空分頁的「族群⇅」', keep === true, keep);
    const lo = await page.evaluate(() => { Object.assign(chipsState, { measure: 'foreign', side: 'sell', rvSort: '' }); renderChips(); const e = document.querySelector('#chipsBody tr[data-code="9102"] .rvs-chip'); const c = e ? getComputedStyle(e).color : 'NOEL'; chipsState.side = 'buy'; return c; });
    check('籌碼表（深色分頁）：<2.5 分的灰字看得到（不是 #4b5563）', lo !== 'rgb(75, 85, 99)', lo);

    // 雷達
    await page.evaluate(() => { chipsState.measure = 'radar'; renderChips(); });
    const wkOk = await page.waitForFunction(() => document.querySelector('#chipsBody .rd-lrow.rd-b') && document.querySelector('#chipsBody #rw-together'), null, { timeout: 8000 }).then(() => true, () => false);
    const wkTxt = await page.evaluate(() => /週報讀取中/.test(document.getElementById('chipsBody').innerText));
    check('雷達：底部「籌碼週報」讀得出來（ensureWeekly 同名被蓋掉的舊 bug 修好了）', wkOk && !wkTxt, { wkOk, wkTxt });
    const rd = await page.evaluate(() => {
      const q = (s) => [...document.querySelectorAll('#chipsBody ' + s)];
      const grid = (s) => q(s).map((r) => r.children.length + '/' + getComputedStyle(r).gridTemplateColumns.split(' ').length + ':' + ((r.querySelector('.rd-rv') || {}).textContent || 'NOCELL'));
      const cum = document.querySelector('#chipsBody .rd-table');
      return { lb: grid('.rd-lrow.rd-b'), gm: grid('.rd-groups .rd-lrow'), six: grid('.rd-srow:not(.rd-three)'), three: grid('.rd-srow.rd-three'),
        cum: cum ? { ths: cum.querySelectorAll('thead th').length, tds: [...new Set([...cum.querySelectorAll('tbody tr.rd-crow')].map((tr) => tr.children.length))], rv: (cum.querySelector('tbody td.rvs-td') || {}).textContent } : null,
        recon: q('.rw-rtable tbody tr').map((r) => r.children.length + ':' + ((r.querySelector('td.rvs-td') || {}).textContent || 'NOCELL')),
        rwcards: q('.rw-card').map((c) => (c.querySelector('.rd-rv') || {}).textContent), hot: q('.rd-hot .rd-card-head .rd-rv').map((x) => x.textContent) };
    });
    const gridOk = (a) => a.length > 0 && a.every((s) => { const [k, rest] = s.split('/'); return k === rest.split(':')[0]; });
    check('雷達：買賣超榜、族群成分股、連續增排行每列格數＝欄寬數（不會換行跑版）、最右邊有分數', gridOk(rd.lb) && gridOk(rd.gm) && gridOk(rd.six) && gridOk(rd.three) && rd.lb.some((s) => /:4\.5$/.test(s)), rd);
    check('雷達：上榜累積榜表頭 12＝每列 12 格、有分數；週報對帳表每列 5 格；週報卡、熱門卡標題有「營收 x.x」', rd.cum && rd.cum.ths === 12 && same(rd.cum.tds, [12]) && rd.recon.length && rd.recon.every((s) => /^5:/.test(s)) && rd.rwcards.length && rd.rwcards.every((t) => /^營收 /.test(t)) && rd.hot.length === 4, rd);
    const before = await page.evaluate(() => radarState.code);
    await page.click('#chipsBody .rd-lrow.rd-b[data-rd-code="9103"] .rd-rv');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 });
    const c1 = await page.evaluate(() => ({ code: rcState.code, name: rcState.name, list: rcState.list.map((x) => x.code), radar: radarState.code }));
    const buyOrder = await page.evaluate(() => [...document.querySelector('#chipsBody .rd-lrow.rd-b[data-rd-code="9103"]').closest('[data-rv-list]').querySelectorAll('[data-rv-cell]')].map((e) => e.dataset.rvCell));
    check('雷達：點買超榜的分數 → 開營收卡（名字對、名單＝這張榜的順序），不會選到那檔', c1.code === '9103' && c1.name === '測三科技' && same(c1.list, buyOrder) && c1.radar === before, { c1, buyOrder, before });
    await page.evaluate(() => { document.getElementById('rcModal').hidden = true; });
    const exp0 = await page.evaluate(() => JSON.stringify(radarState.expanded));
    await page.click('#chipsBody tr.rd-crow[data-rd-expand="9102"] td.rvs-td');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 });
    const c2 = await page.evaluate((e0) => ({ code: rcState.code, same: JSON.stringify(radarState.expanded) === e0 }), exp0);
    check('雷達：點累積榜的分數 → 開營收卡、不會展開那一列', c2.code === '9102' && c2.same, c2);
    await page.evaluate(() => { document.getElementById('rcModal').hidden = true; });
    const lists = await page.evaluate(async () => {
      const out = {};
      const hit = async (sel) => { const e = document.querySelector('#chipsBody ' + sel); if (!e) return 'NOEL'; e.click(); await new Promise((x) => setTimeout(x, 80)); const l = rcState.list.map((x) => x.code + ':' + (x.name ? 'y' : 'n')); document.getElementById('rcModal').hidden = true; return l; };
      out.rw = await hit('.rw-card .rd-rv[data-rv-cell="9102"]');
      out.hot = await hit('.rd-hot .rd-rv[data-rv-cell="9103"]');
      out.recon = await hit('.rw-rtable td.rvs-td[data-rv-cell="9101"]');
      return out;
    });
    check('雷達：週報卡名單＝那一區（9101、9102）、熱門卡名單＝4 張卡、對帳表名單＝表的順序，每檔有名字', same(lists.rw, ['9101:y', '9102:y']) && same(lists.hot, ['9101:y', '9102:y', '9103:y', '9104:y']) && Array.isArray(lists.recon) && lists.recon.length >= 2 && lists.recon.every((x) => /:y$/.test(x)), lists);
    await page.click('#chipsBody .rd-lrow.rd-b[data-rd-code="9103"] .rd-n');
    await page.waitForTimeout(150);
    check('雷達：點名稱照樣選那檔（radarShowStock）', await page.evaluate(() => radarState.code) === '9103', null);
    check('籌碼暴增雷達：全市場營收表只抓一次', hunt.n === 1, hunt.n);
    const w0 = hunt.wk || 0;
    await page.evaluate(() => ensureChipWeekly(''));
    await page.waitForTimeout(200);
    const w1 = hunt.wk || 0;
    await page.clock.fastForward('11:00');
    await page.evaluate(() => ensureChipWeekly(''));
    await page.waitForTimeout(300);
    check('雷達：「最新一週」週報 10 分鐘內不重抓、過了 10 分鐘會重抓（週六集保更新後不會卡在上一週）', w0 >= 1 && w1 === w0 && (hunt.wk || 0) === w0 + 1, { w0, w1, w2: hunt.wk });
    allErrs.push(...errs); await ctx.close();
  }
  // 資料晚到：表格分頁、雷達都會自己補上分數
  {
    const { ctx, page, errs } = await newPage(browser, { vw: 1366, chips: CH_CHIPS, huntDelay: 1500 });
    await page.evaluate(() => { Object.assign(chipsState, { measure: 'foreign', side: 'buy', limit: 30, rvSort: '' }); openChipsPanel(); });
    await page.waitForSelector('#chipsBody tr[data-code="9101"] td.rvs-td', { timeout: 8000 });
    const pre = await page.evaluate(() => document.querySelector('#chipsBody tr[data-code="9101"] td.rvs-td').textContent);
    const ok = await page.waitForFunction(() => (document.querySelector('#chipsBody tr[data-code="9101"] td.rvs-td') || {}).textContent === '4.5', null, { timeout: 8000 }).then(() => true, () => false);
    check('籌碼表：獵股資料晚到，先「—」，到了自己變分數', pre === '—' && ok, { pre, ok });
    allErrs.push(...errs); await ctx.close();
  }
  // 版面：雷達的 div 列在各寬度都不溢出
  const rlay = [];
  for (const vw of [360, 390, 700, 768, 1280]){
    const { ctx, page, errs } = await newPage(browser, { vw, vh: 900, chips: CH_CHIPS, mobile: vw <= 400 });
    await page.evaluate(async () => { await rhLoad(true); chipsState.measure = 'radar'; openChipsPanel(); });
    await page.waitForFunction(() => document.querySelector('#chipsBody .rd-lrow.rd-b .rd-rv .rvs-chip'), null, { timeout: 8000 }).catch(() => {});
    const m = await page.evaluate(() => [...document.querySelectorAll('#chipsBody .rd-lrow, #chipsBody .rd-srow')].map((r) => r.scrollWidth - r.clientWidth).reduce((a, b) => Math.max(a, b), -99));
    if (!(m <= 1)) rlay.push({ vw, m });
    allErrs.push(...errs); await ctx.close();
  }
  check('雷達：360～1280 共 5 種寬度，榜單、連續增排行的列都不溢出', rlay.length === 0, rlay);

  check('沒有 pageerror', allErrs.length === 0, allErrs);
  await browser.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log('\n' + (results.length - bad) + '／' + results.length + ' 通過');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
