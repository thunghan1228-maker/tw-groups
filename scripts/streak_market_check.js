// 連三買「⑤外資連買（沒有主力資料）／⑥僅投信連買」的本機檢查（2026-12-17）。
// 使用者：連三買①②常常沒有股票。chips-daily 只有逐筆範圍約 680 檔，其他股票的外資、投信連買天數 /api/inst-rank 本來就有 →
// chipsAddMarket 把它們併進去（nomf＝沒有主力資料），只進 ⑤外資連買、⑥僅投信連買，不進要看主力的 ★①②③④；
// ⑥ 另外也收逐筆範圍內「只有投信連買、主力外資都還沒」的股票。
// 做法：載入 src/index.js 那個 Worker 產生首頁，用 Playwright 把它當成 https://tw-groups.judystock.workers.dev/ 打開；
// /api/chips-daily、/api/inst-rank、/api/stock-models 回手寫的假資料（9101～9113 是編的代號，數字也是編的），其他 API 照樣問正式站
// （所以不是完全隔離的環境；斷言只看假資料那幾檔，不看正式站資料）。
// 另外：「外資投信算到 當天｜前一天」切換（2026-12-17）——前一天的資料（/api/chips-daily?date=、/api/inst-rank?date=）也是假的，PREV＝2026-12-16。
// 檢查：併進來的規則（不蓋掉逐筆那些、日期／市場對不上、後端壞掉或卡住就照舊、標出原因並提早重試）、連三買視窗／手機頁的分類
// （沒有主力資料的不進 ★①②③④、主力欄寫「—」、沒價格的不出現 NaN／undefined、選了題材 ⑤ 收起來）、選股統計（多方、空方、至少符合、
// 占成交量 ≥X%、模型選到的範圍外股票在連買天數篩選下保留、統計表本身沒有 NaN）、沒有 pageerror。
// 跑法：node build/assemble.js && node scripts/streak_market_check.js      （要有 Playwright＋Chromium，要連得到正式站）
// 要留截圖：SHOTS=/某個資料夾 node scripts/streak_market_check.js
'use strict';
const fs = require('fs');
const path = require('path');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const U = 'https://tw-groups.judystock.workers.dev/';
const DATE = '2026-12-17';
const PREV = '2026-12-16';   // 前一個交易日（假資料裡 institutionalDates 的第二個）
const SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}

// ---- 假資料 ----
const uni = (name, mf, fo, tr, extra) => Object.assign({ name, group: '測試族群', market: 'TSE', streak: { mf, foreign: fo, trust: tr, dealer: 0, total: 0 }, close: 100, prevClose: 99, changePct: 1.01, volume: 10000,
  foreign: 500, trust: 300, dealer: 0, total: 800, mf: { net: 400, buyAmount: 0, sellAmount: 0, netAmount: 0, totalAmount: 0, pct: 4 } }, extra || {});
function chipsDaily(){
  return { status: 'ok', date: DATE, dates: [DATE], institutionalDates: [DATE, PREV], mainForceDates: [DATE], sources: { TSE: { source: 'twse', rows: 1 }, OTC: { source: 'mirror', rows: 1 } }, mainForceRows: 7, stockCount: 7, generatedAt: DATE + 'T18:55:00+08:00', stocks: {
    '2330': uni('甲電', 4, 5, 3),                               // ★三方共振
    '2317': uni('乙機', 3, 3, 0),                               // ①主力＋外資
    '2454': uni('丙芯', 3, 0, 4),                               // ②主力＋投信
    '3008': uni('丁光', 5, 0, 0),                               // ③僅主力
    '2603': uni('戊航', 0, 6, 0, { mf: { net: -50, pct: -1 } }), // ④僅外資（逐筆範圍內）
    '2412': uni('己信', -2, 1, 9),                              // 逐筆範圍內、只有投信連買：以前不在任何類，現在進 ⑥
    '2002': uni('壬鋼', -1, 1, -5, { trust: -400, foreign: 100, mf: { net: -400, pct: -4 } }),   // 只有投信連賣：連三賣⑥
  } };
}
// 前一個交易日（PREV）的假資料：逐筆範圍內只看外資、投信連買天數（主力天數切換後不用前一天的），其他股票看 inst-rank 的 fs／ts
function chipsPrev(){
  const u = (fo, tr, f, t) => ({ name: 'x', group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: fo, trust: tr, dealer: 0, total: 0 }, close: 99, changePct: 0, volume: 9000, foreign: f === undefined ? 100 : f, trust: t === undefined ? 100 : t });   // 前一天的買賣超（張）、成交量 9000：預設只占 1.1%
  return { status: 'ok', date: PREV, dates: [PREV], institutionalDates: [PREV], mainForceDates: [PREV], sources: { TSE: { source: 'twse', rows: 1 }, OTC: { source: 'mirror', rows: 1 } }, stocks: {
    '2330': u(4, 2), '2317': u(2, 0), '2454': u(0, 3), '3008': u(0, 0), '2603': u(5, 0, 450, 0), '2412': u(-1, 8, 0, 300), '2002': u(0, -4),   // 2603 外資前一天買 450 張＝5%；2412 投信前一天買 300 張＝3.3%
  } };
}
function instRankPrev(){
  const r = (code, name, fs, ts, f, t) => ({ code, name, mkt: 'OTC', f: f === undefined ? 111 : f, t: t === undefined ? 222 : t, fs, ts, f5: 0, t5: 0, c: 10, p: 0.5, v: 7777, g: '' });   // 前一天成交量 7777：預設外資買 111 張＝1.4%、投信 222 張＝2.9%（都不到 3%）
  return { status: 'ok', date: PREV, markets: ['OTC', 'TSE'], counts: { TSE: 1, OTC: 9 }, streakDays: 30, rows: [
    r('2330', '甲電', 99, 99), r('9101', '測A', 3, 0, 500), r('9102', '測B', 6, 0, 50), r('9103', '測C', -3, 3, 0, 100), r('9105', '測E', 2, 2), r('9106', '測F', 4, 0, 300),
    r('9110', '測J', 5, 0, 20), r('9113', '測M', 0, 4, 0, 500), r('9114', '測N', 3, 0, 10), r('9115', '測O', 6, 0, 600),   // 9115：前一天有、今天的 inst-rank 沒列（今天買賣超剛好 0 張之類）
  ] };
}
const mk = (code, name, fs, ts, f, t, c, p, v) => ({ code, name, mkt: 'OTC', f, t, fs, ts, f5: 0, t5: 0, c, p, v, g: '' });
function instRank(date, markets){
  return { status: 'ok', date: date || DATE, markets: markets || ['OTC', 'TSE'], counts: { TSE: 1, OTC: 14 }, streakDays: 30, generatedAt: DATE + 'T19:00:00+08:00', rows: [
    mk('2330', '甲電', 99, 99, 9999, 9999, 1, 1, 1),            // 逐筆範圍內的：不能蓋掉 chips-daily 那份
    mk('2603', '戊航', 99, 0, 9999, 0, 1, 1, 1),
    mk('9101', '測A', 4, 0, 1104, 0, 51.8, 9.98, 2801),         // 只有外資：⑤（占成交量 39%）
    mk('9102', '測B', 7, 0, 504, 0, 89.1, 2.3, 2437),           // 只有外資：⑤（天數最多；21%）
    mk('9103', '測C', -4, 4, -395, 489, 192.5, 1.32, 1114),     // 外資連賣 4 天、投信連買 4 天：⑥、連三賣⑤
    mk('9104', '測D', -2, -1, -62, -195, 200, -3.61, 1928),     // 都沒連到 3 天：不進
    mk('9105', '測E', 3, 3, 800, 700, 30, 0.5, 5000),           // 外資投信都連買 3 天：⑤（不進 ⑥）
    mk('9106', '測F', 5, 0, 300, 0, null, null, null),          // 沒有價格、沒有成交量：⑤、不能出現 NaN／undefined
    mk('9107', '測G', 2, 2, 100, 100, 20, 1, 800),              // 只有 2 天：連買 ≥3 不進、連買 ≥2 進 ⑤
    mk('9108', '測H', -5, 0, -700, 0, 40, -2, 3000),            // 外資連賣：連三賣⑤（23%）
    mk('9109', '測I', 1, -4, 50, -600, 60, -1, 2000),           // 投信連賣、外資沒連賣：連三賣⑥（30%）
    mk('9110', '測J', 6, 0, 20, 0, 25, 0.2, 5000),              // 外資連買 6 天但買超只占成交量 0.4%：占比 ≥3% 時要被濾掉
    mk('9111', '測K', -6, 0, -10, 0, 25, -0.2, 5000),           // 外資連賣 6 天但只占 0.2%：連賣占比 ≥3% 時要被濾掉
    mk('9112', '測L', -3, -3, -300, -300, 20, -1, 5000),        // 外資投信都連賣 3 天：連三賣⑤（不進連三賣⑥）
    mk('9113', '測M', 0, 5, 0, 5, 22, 0.1, 5000),               // 投信連買 5 天但只占 0.1%：⑥，占比 ≥3% 時要被濾掉
    mk('9114', '測N', 4, 0, 20, 900, 35, 0.3, 5000),            // 外資連買 4 天但外資只買 0.4%、當天投信買了 18%：⑤ 的占比看外資（0.4%），占比 ≥3% 時要被濾掉
  ] };
}
const MODELS = { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [
  { key: 't1', name: '測試模型', cat: 'chip', side: 'long', recent: [], picks: [{ code: '9101', name: '測A', close: 51.8, pct: 1 }, { code: '8001', name: '範圍外沒資料', close: 10, pct: 0 }] },
] };

async function newPage(browser, vp, mode, errs, opt){
  const st = (opt && opt.state) || { prevMode: 'ok' }; st.hits = st.hits || { cp: 0, ip: 0 };   // prevMode：ok／down（前一天 chips-daily 500）／wrongdate（前一天回成今天的日期）／rankdown（前一天 inst-rank 500）
  const ctx = await browser.newContext(Object.assign({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, opt && opt.ctx));
  // 預設是「前一天」（2026-12-17 使用者決定）；其他檢查多半在看「當天」的版本，所以這裡先存成 day，要測預設的才用 keepDefault
  if (!(opt && opt.keepDefault)) await ctx.addInitScript((kv) => { try { Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); } catch (_) {} }, Object.assign({ chipAsof: 'day' }, opt && opt.ls));
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('chipMain')) localStorage.setItem('chipMain', 'mf'); } catch (_) {} });   // 這支驗的是「逐筆大單」那一種；老師的分點算法（2026-12-22 起內定）在 broker_main_check.js
  await ctx.addInitScript(() => { try { localStorage.setItem('stkPrefs', JSON.stringify({ side: 'b', min: 1, cdays: 3, cpct: 0 })); localStorage.removeItem('mStkMin'); } catch (_) {} });
  // 時鐘固定在資料那天（12/17）收盤後：盤中時段首頁「盤中大戶力」會自己多抓一次前一天的 chips-daily（botFetchCache），「前一天只抓一次」的計數就多 1（2026-12-18 開盤時段才發現）
  await ctx.clock.install({ time: new Date('2026-12-17T10:30:00Z') });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  const html = await renderHome();
  await page.route((u) => u.origin + u.pathname === U, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  const json = (o) => ({ contentType: 'application/json', body: JSON.stringify(o) });
  await page.route('**/api/chips-daily**', (r) => {
    if (new URL(r.request().url()).searchParams.get('date') === PREV){
      st.hits.cp++;
      if (st.prevMode === 'down') return r.fulfill({ status: 500, contentType: 'application/json', body: '{"status":"error"}' });
      return r.fulfill(json(st.prevMode === 'wrongdate' ? Object.assign(chipsPrev(), { date: DATE }) : chipsPrev()));
    }
    return r.fulfill(json(chipsDaily()));
  });
  await page.route('**/api/stock-models**', (r) => { st.hits.sm = (st.hits.sm || 0) + 1; return r.fulfill({ contentType: 'application/json', body: JSON.stringify(MODELS) }); });
  await page.route('**/api/inst-rank**', (r) => {
    if (new URL(r.request().url()).searchParams.get('date') === PREV){
      st.hits.ip++;
      if (st.prevMode === 'rankdown') return r.fulfill({ status: 500, contentType: 'application/json', body: '{"status":"error"}' });
      return r.fulfill(json(instRankPrev()));
    }
    if (mode === 'hang') return;                                                   // 永遠不回
    if (mode === 'down') return r.fulfill({ status: 500, contentType: 'application/json', body: '{"status":"error"}' });
    if (mode === 'empty') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ status: 'empty', date: DATE, rows: [] }) });
    if (mode === 'olddate') return r.fulfill({ contentType: 'application/json', body: JSON.stringify(instRank('2026-12-16')) });
    if (mode === 'partial') return r.fulfill({ contentType: 'application/json', body: JSON.stringify(instRank(DATE, ['TSE'])) });   // 上櫃還沒進來
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(instRank()) });
  });
  await page.goto(U, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal{display:none !important}' });
  await page.waitForTimeout(3500);
  return { ctx, page, st };
}

(async () => {
  const browser = await chromium.launch();
  const errs = [];

  // ===== 1. 併進來的規則 =====
  {
    const { ctx, page } = await newPage(browser, { width: 1400, height: 900 }, 'ok', errs);
    const r = await page.evaluate(async () => {
      const d = JSON.parse(JSON.stringify(await (await fetch('/api/chips-daily')).json()));
      await chipsAddMarket(d);
      const again = d.mkAdded; await chipsAddMarket(d);   // 第二次不能重複併
      return { n: Object.keys(d.stocks).length, added: again, afterTwice: d.mkAdded, err: d.mkErr, e2330: d.stocks['2330'], e2603: d.stocks['2603'], e9101: d.stocks['9101'], e9106: d.stocks['9106'], has9106Close: 'close' in d.stocks['9106'], e9103: d.stocks['9103'] };
    });
    check('併進來：7 檔逐筆 + 14 檔沒有主力資料 = 21 檔', r.n === 21 && r.added === 14 && !r.err, { n: r.n, added: r.added, err: r.err });
    check('併進來兩次也不重複', r.afterTwice === r.added, r);
    check('逐筆範圍內的（2330、2603）不被 inst-rank 蓋掉', r.e2330.streak.foreign === 5 && !r.e2330.nomf && r.e2603.streak.foreign === 6 && !r.e2603.nomf, { a: r.e2330.streak, b: r.e2603.streak });
    check('沒有主力資料的標 nomf、主力連買天數 0、mf 是 null', r.e9101.nomf === true && r.e9101.streak.mf === 0 && r.e9101.mf === null && r.e9101.streak.foreign === 4 && r.e9101.close === 51.8 && r.e9101.volume === 2801, r.e9101);
    check('沒有收盤價的不設 close（不能變成價格 0）', r.has9106Close === false && r.e9106.changePct === undefined && r.e9106.volume === undefined, r.e9106);
    check('外資連賣、投信連買的天數正負號照 inst-rank', r.e9103.streak.foreign === -4 && r.e9103.streak.trust === 4, r.e9103.streak);
    await ctx.close();
  }
  // 日期／市場對不上、後端壞掉：照舊只有逐筆那些，不出錯，記下原因
  for (const [mode, why, label] of [['olddate', 'date', '日期對不上（12/16）'], ['down', 'http', '回 500'], ['empty', 'empty', '回 empty'], ['partial', 'partial', '只有上市、上櫃還沒進來']]){
    const { ctx, page } = await newPage(browser, { width: 1400, height: 900 }, mode, errs);
    const r = await page.evaluate(async () => {
      const d = JSON.parse(JSON.stringify(await (await fetch('/api/chips-daily')).json()));
      await chipsAddMarket(d);
      return { n: Object.keys(d.stocks).length, added: d.mkAdded, err: d.mkErr };
    });
    check('inst-rank ' + label + '：不併進來、照舊 7 檔、記下原因 ' + why, r.n === 7 && r.added === 0 && r.err === why, r);
    await ctx.close();
  }
  // 卡住不回：8 秒後放棄，逐筆那些照樣出來，而且提早重試（不是等整個快取時間）
  {
    const { ctx, page } = await newPage(browser, { width: 1400, height: 900 }, 'hang', errs);
    const r = await page.evaluate(async () => {
      const t0 = Date.now();
      mShell.chips = null; mChipsLoad(true);
      for (let i = 0; i < 90 && !(mShell.chips && mShell.chips.data); i++) await new Promise((x) => setTimeout(x, 150));
      const c = mShell.chips;
      return { ms: Date.now() - t0, has: !!(c && c.data), n: c && c.data ? Object.keys(c.data.stocks).length : 0, err: c && c.data && c.data.mkErr, early: c ? Date.now() - c.at > 3 * 60e3 : false, busy: c && c.busy };
    });
    check('inst-rank 卡住不回：8 秒後放棄，逐筆那 7 檔照樣出來、不卡住 busy', r.has && r.n === 7 && r.err === 'net' && r.ms >= 7500 && r.ms < 11500 && r.busy === false, r);
    check('inst-rank 卡住不回：標「提早重試」（資料時間往前推，不是等整個快取）', r.early === true, r);
    const t = await page.evaluate(() => { const d = mShell.chips.data; openStreakPanel(); renderStreak(); return { desk: document.getElementById('streakBody').innerText, mob: mStreakHtml().replace(/<[^>]+>/g, ' '), nF: mStkBuild(d, 3).F.length }; });
    check('inst-rank 沒讀到：⑤⑥ 空的時候寫「還沒讀到、稍後自動再試」，不是「目前沒有」（電腦視窗＋手機頁）', /全市場的外資、投信連買還沒讀到/.test(t.desk) && /全市場的外資、投信連買還沒讀到/.test(t.mob) && t.nF === 0, { nF: t.nF });
    await ctx.close();
  }

  // ===== 2. 連三買視窗／手機頁分類 =====
  {
    const { ctx, page } = await newPage(browser, { width: 1400, height: 900 }, 'ok', errs);
    const r = await page.evaluate(async () => {
      mShell.chips = null; mChipsLoad(true);
      for (let i = 0; i < 40 && !(mShell.chips && mShell.chips.data); i++) await new Promise((x) => setTimeout(x, 150));
      const d = mShell.chips.data, codes = (L) => Object.fromEntries(Object.keys(L).map((k) => [k, L[k].map((x) => x.code)]));
      const out = { loaded: !!d, added: d && d.mkAdded, L3: codes(mStkBuild(d, 3)), L2: codes(mStkBuild(d, 2)), L4: codes(mStkBuild(d, 4)), cats: M_STK_CATS.map((c) => c[0] + c[1]) };
      out.htmlM = mStreakHtml();
      openStreakPanel(); renderStreak(); await new Promise((x) => setTimeout(x, 300));
      const body = document.getElementById('streakBody');
      out.htmlD = body.innerText; out.cards = body.querySelectorAll('.stk-card').length;
      out.rows = [...body.querySelectorAll('.stk-card')].map((c) => c.querySelector('h3').innerText.replace(/\s+/g, ' ') + ' => ' + [...c.querySelectorAll('tr.dyn-row')].map((tr) => tr.dataset.code + ':' + [...tr.querySelectorAll('td')].slice(2, 5).map((t) => t.innerText.trim()).join('/') + ':' + tr.querySelectorAll('td')[5].innerText.trim()).join(' '));
      // 選了題材：⑤（沒有主力資料、查不到題材）整張收起來，其他照常
      streakState.grp = '測試族群'; renderStreak(); await new Promise((x) => setTimeout(x, 200));
      out.cardsGrp = body.querySelectorAll('.stk-card').length; out.grpText = body.innerText;
      mShell.stkGrp = '測試族群'; out.htmlMGrp = mStreakHtml().replace(/<[^>]+>/g, ' ');
      streakState.grp = ''; mShell.stkGrp = ''; renderStreak();
      return out;
    });
    check('連三買資料讀得到，併進來 14 檔', r.loaded && r.added === 14, r.added);
    check('分類共 7 類：★①②③④⑤⑥', r.cats.join(',') === 'E★,A①,B②,C③,D④,F⑤,G⑥', r.cats);
    const L = r.L3;
    check('連買 ≥3：逐筆那些的 ★①②③④ 跟以前一樣（沒有主力資料的不進）', JSON.stringify([L.E, L.A, L.B, L.C, L.D]) === JSON.stringify([['2330'], ['2317'], ['2454'], ['3008'], ['2603']]), L);
    check('連買 ≥3：⑤＝測B(7天)、測J(6)、測F(5)、測A(4)、測N(4)、測E(3)，天數多的排前面（同天數外資買超多的先）；測G(2天)、測H(連賣)不在', JSON.stringify(L.F) === JSON.stringify(['9102', '9110', '9106', '9101', '9114', '9105']), L.F);
    check('連買 ≥3：⑥＝己信(逐筆範圍內、投信 9 天、主力外資沒連買)、測M(5)、測C(4)；測E(外資也連買)不在、逐筆範圍內主力連買的丙芯不在', JSON.stringify(L.G) === JSON.stringify(['2412', '9113', '9103']), L.G);
    check('連買 ≥2：⑤多了測G（2 天）', r.L2.F.includes('9107') && !L.F.includes('9107'), r.L2.F);
    check('連買 ≥4：⑤⑥ 只剩 4 天以上的（丙芯主力只有 3 天，到 4 天就不算 ②、變成只有投信連買，進 ⑥）', JSON.stringify(r.L4.F) === JSON.stringify(['9102', '9110', '9106', '9101', '9114']) && JSON.stringify(r.L4.G) === JSON.stringify(['2412', '9113', '9103', '2454']), r.L4);
    check('手機頁：⑤⑥ 有標題、沒有 NaN／undefined', /⑤ 外資連買（無主力資料）/.test(r.htmlM) && /⑥ 僅投信連買/.test(r.htmlM) && !/NaN|undefined/.test(r.htmlM), r.htmlM.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300));
    check('手機頁：沒有主力資料的那列主力寫「主—」，不是「主0」', /<i title="不在逐筆範圍，沒有主力資料">主—<\/i>/.test(r.htmlM), '');
    check('電腦視窗：7 張卡片、⑤⑥ 在裡面', r.cards === 7 && /⑤ 外資連買（無主力資料）/.test(r.htmlD) && /⑥ 僅投信連買/.test(r.htmlD), { cards: r.cards });
    const f = r.rows.find((x) => /⑤/.test(x)) || '', g = r.rows.find((x) => /⑥/.test(x)) || '';
    check('電腦視窗：⑤ 的主力欄是「—」、外資天數照 inst-rank、沒價格的顯示「—」', /9102:—\/7\/0:89\.1/.test(f) && /9106:—\/5\/0:—/.test(f) && !/NaN|undefined/.test(r.htmlD), f);
    check('電腦視窗：⑥ 逐筆範圍內的己信顯示真的主力 −2（不是「—」）、測C 主力「—」外資 −4 投信 4', /2412:-2\/1\/9/.test(g) && /9103:—\/-4\/4:192\.5/.test(g), g);
    check('選了題材：⑤ 整張收起來（6 張卡片）、不出現 0／14；手機頁也不顯示 ⑤', r.cardsGrp === 6 && !/⑤ 外資連買/.test(r.grpText) && !/0\/14/.test(r.grpText) && !/⑤ 外資連買/.test(r.htmlMGrp) && /⑥ 僅投信連買/.test(r.htmlMGrp), { cardsGrp: r.cardsGrp });
    if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, 'streak_desktop.png') }); }
    await ctx.close();
  }

  // ===== 3. 選股統計（多方、空方、至少符合、占成交量）＋統計表本身 =====
  {
    const { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, 'ok', errs);
    const r = await page.evaluate(async () => {
      STK.a.at = 0; STK.a.busy = false; STK.a.chips = null;
      await stkLoad('a');   // 整條路都走：stock-models＋chips-daily＋inst-rank
      const o0 = { merged: STK.a.chips && STK.a.chips.mkAdded, err: STK.a.err, models: !!STK.a.models };
      const run = (min, cd, cp, side) => { const k = { min: STK.min, cdays: STK.cdays, cpct: STK.cpct }; STK.min = min; STK.cdays = cd; STK.cpct = cp; try { const v = stkBuild('a', side || 'b'); const o = {}; v.strats.forEach((s) => { if (/^連.[買賣][★①②③④⑤⑥]/.test(s[0])) o[s[0]] = s[1]; }); o.names = {}; ['9101', '9102', '2603', '2412', '9103', '9106', '8001', '9108'].forEach((c) => { const h = v.hits.get(c); o.names[c] = h ? h.names : null; }); o.rows = [...v.hits.values()].filter((h) => h.names.length >= STK.min).map((h) => h.code); return o; } finally { Object.assign(STK, k); } };
      const out = { o0, b3: run(1, 3, 0), b2: run(2, 3, 0), b3p: run(1, 3, 3), b3p10: run(1, 3, 10), b4: run(1, 4, 0), s3: run(1, 3, 0, 's'), s3p: run(1, 3, 3, 's'), b0: run(1, 0, 0) };
      // 沒有 merge 的對照：模型選到的範圍外股票，在連買天數篩選下以前會被丟掉
      const keep = STK.a.chips; const raw = JSON.parse(JSON.stringify(await (await fetch('/api/chips-daily')).json())); STK.a.chips = raw; out.noMerge = run(1, 3, 0).names['9101']; STK.a.chips = keep;
      // 統計表本身（電腦看盤版面）：選 ⑤，沒價格的那檔不能是 NaN
      openXqBoard({}); xqb.qtab = 'sta'; STK.strat = '連三買⑤全市場外資'; STK.min = 1; STK.cdays = 3; STK.cpct = 0;
      await xqbRenderQuote(); await new Promise((x) => setTimeout(x, 1200));
      const box = document.getElementById('xqbQuote'); out.tbl = box ? box.innerText : '';
      out.trs = box ? [...box.querySelectorAll('tr.xqb-stk-r')].map((tr) => tr.innerText.replace(/\s+/g, ' ')) : [];
      STK.strat = ''; STK.min = 1;
      return out;
    });
    check('選股統計：stkLoad 這條路也會併進來（14 檔）', r.o0.merged === 14 && !r.o0.err && r.o0.models, r.o0);
    const b = r.b3;
    check('選股統計：多方 連三買⑤全市場外資＝6、⑥僅投信＝3', b['連三買⑤全市場外資'] === 6 && b['連三買⑥僅投信'] === 3, b);
    check('選股統計：逐筆範圍的 ★①②③④ 照舊（各 1 檔）', ['★三方共振', '①主力＋外資', '②主力＋投信', '③僅主力', '④僅外資'].map((k) => b['連三買' + k]).join() === '1,1,1,1,1', b);
    // 2026-12-21：2603 只比「連三買」那幾個策略（跟 2412 一樣）——法人動能・外資動能連買讀的是正式站真資料（/api/momentum-pulse 沒有攔），那天真的有這檔就會多一個名字
    check('選股統計：沒有主力資料的股票只進 ⑤⑥、不進 ④僅外資；逐筆範圍的 2603 只進 ④、己信(2412)只進 ⑥',
      b.names['9102'].join() === '連三買⑤全市場外資' && b.names['9101'].includes('連三買⑤全市場外資') && !b.names['9101'].includes('連三買④僅外資') && b.names['9103'].join() === '連三買⑥僅投信' && b.names['2603'].filter((n) => /^連三買/.test(n)).join() === '連三買④僅外資' && b.names['2412'].includes('連三買⑥僅投信') && b.names['2412'].filter((n) => /^連三買/.test(n)).length === 1, b.names);   // 9101 還在測試模型裡；2412 是真的股票代號，正式站的動能名單也有它
    check('選股統計：空方 連三賣⑤全市場外資＝測C、測H、測K、測L 共 4 檔；⑥僅投信＝壬鋼(逐筆範圍)＋測I 共 2 檔（測L 外資也連賣，不進 ⑥）', r.s3['連三賣⑤全市場外資'] === 4 && r.s3['連三賣⑥僅投信'] === 2, r.s3);
    check('選股統計：連買 4 天以上：⑤ 剩 5 檔、⑥ 4 檔（多了主力只有 3 天的丙芯）', r.b4['連四買⑤全市場外資'] === 5 && r.b4['連四買⑥僅投信'] === 4, r.b4);
    check('選股統計：至少符合 2 個時，只有 ⑤⑥ 一個策略的股票被濾掉，沒有別的策略的不在清單', !r.b2.rows.includes('9102') && !r.b2.rows.includes('9103') && !r.b2.rows.includes('9113') && r.b2.rows.includes('9101'), r.b2.rows);   // 9101 還被「測試模型」選到，所以有兩個策略
    check('選股統計：占成交量 ≥3%：⑤ 6→3（測J、測N 外資只占 0.4%，測N 當天投信買很多也不算；測F 沒有成交量）、⑥ 3→2（測M 0.1% 被濾掉）', r.b3p['連三買⑤全市場外資'] === 3 && r.b3p['連三買⑥僅投信'] === 2 && r.b3p.names['9106'] === null, r.b3p);
    check('選股統計：占成交量 ≥10%：⑤ 仍 3 檔（21%／39%／16%）、⑥ 剩 1 檔（己信只有 3%）', r.b3p10['連三買⑤全市場外資'] === 3 && r.b3p10['連三買⑥僅投信'] === 1, r.b3p10);
    check('選股統計：空方占成交量 ≥3%：⑤ 4→3（測K 連賣但只占 0.2%）、⑥ 2（壬鋼 4%、測I 30%）', r.s3p['連三賣⑤全市場外資'] === 3 && r.s3p['連三賣⑥僅投信'] === 2 && r.s3p.names['9108'] !== null, r.s3p);
    check('選股統計：「連買天數不限」(0)＝照 3 天算，⑤⑥ 數字跟 3 天一樣', r.b0['連三買⑤全市場外資'] === 6 && r.b0['連三買⑥僅投信'] === 3, r.b0);
    check('選股統計：模型選到的範圍外股票（測A）在連買天數 3 天篩選下保留、範圍外沒資料的（8001）丟掉；沒併進來時測A 會被丟掉', r.b3.names['9101'] && r.b3.names['9101'].includes('測試模型') && r.b3.names['8001'] === null && r.noMerge === null, { a: r.b3.names['9101'], n8001: r.b3.names['8001'], noMerge: r.noMerge });
    check('統計表：⑤ 清單有列出來、沒有價格的測F 不是 NaN、整張表沒有 NaN／undefined', r.trs.length >= 5 && r.trs.some((t) => /9106/.test(t) && !/NaN/.test(t)) && !/NaN|undefined/.test(r.tbl), { n: r.trs.length, tbl: r.tbl.slice(0, 200) });
    await ctx.close();
  }

  // ===== 3b. 主力＋投信同時買／賣（2026-12-22：不必連三天，同一天都買超就列） =====
  {
    const { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, 'ok', errs);
    const r = await page.evaluate(async () => {
      STK.a.at = 0; STK.a.busy = false; STK.a.chips = null; await stkLoad('a');
      const S = STK.a.chips.stocks, add = (code, mf, trust, sk, x) => { S[code] = Object.assign({ name: '測' + code, group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: 0, trust: 0, dealer: 0, total: 0, ...sk }, close: 50, changePct: 1, volume: 10000, foreign: 0, trust, mf: mf === null ? null : { net: mf, pct: 1 } }, x || {}); };
      add('9701', 300, 20, { mf: 1, trust: 1 });      // 都只買一天 → 要列
      add('9702', 300, 0); add('9703', -300, 20); add('9704', 0, 20); add('9705', null, 20); add('9706', 300, null);   // 只有一邊、0 張、沒資料 → 不列
      add('9707', -300, -20, { mf: -1, trust: -1 });  // 都賣 → 空方
      add('9708', 5000, 20, { mf: 1, trust: 1 }, { close: null, changePct: null });   // 沒價格：不能變 0 或 NaN
      const mine = (v) => [...v.co.keys()].filter((c) => /^97/.test(c)).sort().join(), nm = { b: '主力＋投信同時買', s: '主力＋投信同時賣' };
      const run = (side, min, cd, cp, asof) => { const k = { min: STK.min, cdays: STK.cdays, cpct: STK.cpct, strat: STK.strat }, a0 = CHIP_ASOF; Object.assign(STK, { min, cdays: cd, cpct: cp, strat: nm[side] }); if (asof) CHIP_ASOF = asof; try { const v = stkBuild('a', side), st = v.strats.find((x) => x[0] === nm[side]); return { co: mine(v), n: v.co.size, cnt: st && st[1], all: st && st[3], g: st && st[2], rows: stkRowsOf('a', side, v).length, h1: (v.hits.get('9701') || {}).names || null, nm: (v.co.get('9701') || {}).names, a: v.co.has('2330') && v.co.get('2330').names }; } finally { Object.assign(STK, k); CHIP_ASOF = a0; } };
      const out = { b: run('b', 2, 3, 0), b5: run('b', 4, 5, 0), bp: run('b', 2, 3, 10), bprev: run('b', 2, 3, 0, 'prev'), s: run('s', 2, 3, 0) };
      const chips0 = STK.a.chips; STK.a.chips = null; const w = stkBuild('a', 'b'); out.wait = { st: w.strats.find((x) => x[0] === nm.b), n: w.co.size }; STK.a.chips = chips0;
      openXqBoard({}); xqb.qtab = 'sta'; STK.side = 'b'; STK.min = 2; STK.cdays = 3; STK.cpct = 0; STK.strat = '';
      xqbRenderQuote(); await new Promise((x) => setTimeout(x, 900));
      const box = document.getElementById('xqbQuote'), btn = box.querySelector('[data-stk-strat="' + nm.b + '"]');
      out.btn = btn && btn.innerText.replace(/\s+/g, ''); if (btn) btn.click(); await new Promise((x) => setTimeout(x, 700));
      out.trs = [...box.querySelectorAll('tr.xqb-stk-r')].map((tr) => tr.innerText.replace(/\s+/g, ' ')); out.txt = box.innerText;
      mShell.statKind = 'a'; out.mob = mStatHtml().replace(/<[^>]+>/g, ' '); STK.strat = ''; return out;
    });
    check('同時買：主力、投信同一天都買超才列（各買一天就算；只有一邊、0 張、沒資料都不列）', r.b.co === '9701,9708', r.b);
    check('同時賣：對稱', r.s.co === '9707', r.s);
    check('同時買：按鈕在「籌碼連買」那組、檔數＝整份名單，不受連買天數、至少符合影響', r.b.g === '籌碼連買' && r.b.cnt === r.b.n && r.b.all === r.b.n && r.b.rows === r.b.n && r.b5.n === r.b.n && r.b5.rows === r.b.n, { b: r.b, b5: r.b5 });
    check('同時買：占成交量 ≥10% 照套（只剩買 50% 的那檔）', r.bp.co === '9708', r.bp);
    check('同時買：外資投信選「前一天」時名單不變（一律同一天）', r.bprev.co === r.b.co && r.bprev.n === r.b.n, r.bprev);
    check('同時買：不算進別的檢視的「符合幾個」，名單裡會列出還符合哪些策略', r.b.h1 === null && r.b.nm.join() === '主力＋投信同時買' && r.b.a[0] === '主力＋投信同時買' && r.b.a.includes('連三買★三方共振'), r.b);
    check('同時買：籌碼還沒讀到時顯示「…」不是 0', r.wait.st && r.wait.st[1] === null && r.wait.n === 0, r.wait);
    check('統計表：點按鈕後整份列出、沒有 NaN／undefined、說明寫清楚', r.btn === '主力＋投信同時買' + r.b.n && r.trs.length === r.b.n && r.trs.some((t) => /9701/.test(t)) && /不用連三天/.test(r.txt) && !/NaN|undefined/.test(r.txt), { btn: r.btn, n: r.trs.length, t: r.trs.slice(0, 4) });
    check('手機頁：同一份名單、沒有 NaN／undefined', /9701/.test(r.mob) && /9708/.test(r.mob) && !/9702|9703/.test(r.mob) && !/NaN|undefined/.test(r.mob), r.mob.slice(0, 600));
    await ctx.close();
  }

  // ===== 3c. 籌碼連買再多三條（2026-12-26 使用者：選股頁有的「主力＋外資＋投信同時買」「外資＋投信同時買」「老師連三買」，看盤版面也要同步有） =====
  {
    const { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, 'ok', errs);
    const r = await page.evaluate(async () => {
      const sleep = (ms) => new Promise((x) => setTimeout(x, ms));
      STK.a.at = 0; STK.a.busy = false; STK.a.chips = null; await stkLoad('a');
      for (let i = 0; i < 40 && (LMP.job || STK.a.chips.prevState === 'busy'); i++) await sleep(100);   // 開頁自己去讀的那兩份先等它結束，下面再放測試資料
      const C = STK.a.chips, S = C.stocks;
      const add = (code, mf, foreign, trust) => { S[code] = { name: '測' + code, group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: 0, trust: 0, dealer: 0, total: 0 }, close: 50, changePct: 1, volume: 10000, foreign, trust, mf: mf === null ? null : { net: mf, pct: 1 } }; };
      add('9801', 300, 50, 20);      // 三方都買
      add('9802', 300, -50, 20);     // 外資賣 → 只有「主力＋投信」
      add('9803', -300, 50, 20);     // 主力賣 → 只有「外資＋投信」
      add('9804', null, 50, 20);     // 沒有主力資料 → 只有「外資＋投信」
      add('9805', 300, 50, 0);       // 投信 0 張 → 只有「主力＋外資」（2026-12-26 加的那一條不看投信）
      add('9806', -300, -50, -20);   // 三方都賣 → 空方
      add('9807', 5000, 50, 20);     // 主力占成交量 50%
      add('9808', null, 2000, 20);   // 沒有主力資料、外資當天買 20%：占成交量看當天的外資，不拿前一天的
      // 老師連三買要的兩份：天燈四組在哪一邊＋當天量、外資到前一個交易日連買幾天
      const lr = (code, st, vol) => [code, { code, name: '燈' + code, price: 60, pct: 2, v20: 2000, vol, thin: false, n: 4, prev: 0, run: 1, c5: [], st }];
      const lamp = { date: C.date, part: false, hasSt: true, rows: new Map([lr('9801', [1, 2, 3, 4], 800), lr('9802', [1, 2, 3, 4], 800), lr('9803', [1, 2, -3, 4], 800), lr('9807', [1, 1, 1, 1], 300), lr('9806', [-1, -2, -3, -4], 900), lr('9811', [2, 2, 2, 2], 900)]) };
      Object.assign(LMP, { off: false, err: '', at: Date.now(), okAt: Date.now(), job: null, data: lamp });
      // 老師連三買的名單＝/api/stair-streak 的 x（2026-12-31 換成老師現在用的條件）：1 主力＋外資、2 主力＋投信（不看四樓梯，9804 天燈那份沒有它也要列）、3 都有，負的＝空方。9802 只有以前的算法（m）有 → 不列
      const twJ = (x) => { const z = [0, 0, 0], on = (v) => [0, 0, v]; return { status: 'ok', date: C.date, complete: true, days: [{ date: '2026-12-15', chips: null, state: 'base' }, { date: '2026-12-16', chips: '2026-12-15', state: 'ok', main: 'ok', hold: 'ok' }, { date: C.date, chips: '2026-12-16', state: 'ok', main: 'ok', hold: 'ok' }], fields: ['code', 'name', 'm', 'a', 'close', 'last', 't', 'k'].concat(x ? ['x'] : []), rows: [['9801', 1, 0, 1, 1], ['9811', 1, 1, 1, 3], ['9804', 0, 0, 0, 2], ['9802', 1, 0, 0, 0], ['9806', -1, 0, -1, -1]].map((r) => [r[0], '測' + r[0], on(r[1]), [50, 50, 50], 50, C.date, on(r[2]), on(r[3])].concat(x ? [on(r[4])] : [])) }; };
      const twSet = (x) => Object.assign(TWK, { st: 'ok', at: Date.now(), job: null, data: x === null ? null : twkParse(twJ(x)) }); if (TWK.job) await TWK.job; twSet(1);
      C.prevState = 'ok'; C.prevData = Object.assign({ nm: {}, pv: {}, tr: {} }, C.prevData || {}, { fo: { '9801': 3, '9802': 2, '9803': 5, '9807': 4, '9806': -3, '9811': 6 } });
      const NM = { co: STK_CO, mf: STK_COMF, co3: SPK_CO3, ft: STK_COFT, ts: STK_TS }, keys = (m) => (m ? [...m.keys()].sort().join() : null), mine = (m) => (m ? [...m.keys()].filter((c) => /^98/.test(c)).sort().join() : null);
      const run = (side, min, cd, cp) => {
        const k = { min: STK.min, cdays: STK.cdays, cpct: STK.cpct, strat: STK.strat }; Object.assign(STK, { min, cdays: cd, cpct: cp, strat: '' });
        try {
          const v = stkBuild('a', side), o = { all: {} };
          Object.keys(NM).forEach((q) => { const n = NM[q][side], st = v.strats.find((x) => x[0] === n); o[q] = mine(v.solo.get(n)); o.all[q] = keys(v.solo.get(n)); o[q + 'N'] = st ? st[1] : undefined; o[q + 'G'] = st ? st[2] : undefined; o[q + 'Sz'] = v.solo.get(n) ? v.solo.get(n).size : null; });
          o.order = v.strats.filter((x) => x[2] === (side === 's' ? '籌碼連賣' : '籌碼連買')).map((x) => x[0]).slice(-5).join();
          o.hit = (v.hits.get('9801') || {}).names || null; o.row = v.solo.get(NM.ts[side]) ? v.solo.get(NM.ts[side]).get('9811') || null : null;
          return o;
        } finally { Object.assign(STK, k); }
      };
      const out = { b: run('b', 1, 0, 0), b5: run('b', 4, 5, 0), bp: run('b', 1, 0, 10), s: run('s', 1, 0, 0) };
      { // 外資投信選「前一天」＋占成交量 10%：名單看當天的張數，占比也用當天的（前一天外資 0 張的那檔照樣列）
        const a0 = CHIP_ASOF; CHIP_ASOF = 'prev';
        try { const e = chipsViewOf(C).stocks['9808'], pv0 = e.pv; e.pv = { foreign: 0, trust: 0, volume: 10000 }; out.bpPrev = run('b', 1, 0, 10).ft; out.pvSeen = !!e.pv; e.pv = pv0; } finally { CHIP_ASOF = a0; }
      }
      // 選股頁算出來的同一條要一模一樣（選股頁在算的時候，盤後選股統計不重複加這三條）
      try {
        const P = { b: spkBuild('b'), s: spkBuild('s') }; out.pick = {}; out.dup = {};
        ['b', 's'].forEach((side) => { out.pick[side] = {}; ['co', 'mf', 'co3', 'ft', 'ts'].forEach((q) => { const c = P[side].by[NM[q][side]]; out.pick[side][q] = c && c.m ? keys(c.m) : null; out.dup[side + q] = P[side].conds.filter((x) => x.n === NM[q][side]).length; }); });
        STK.botLite = true; { const vl = stkBuild('a', 'b'); out.lite = vl.strats.filter((x) => [NM.co3.b, NM.ft.b, NM.ts.b].includes(x[0])).length; out.liteMf = vl.strats.filter((x) => x[0] === NM.mf.b).length; } STK.botLite = false;
      } catch (e){ out.pickErr = String(e && e.stack || e).slice(0, 300); STK.botLite = false; }
      // 還在讀＝「…」；後端沒有四樓梯的材料＝老師連三買不列
      const chips0 = STK.a.chips; STK.a.chips = null; const w = stkBuild('a', 'b'); out.wait = ['mf', 'co3', 'ft', 'ts'].map((q) => { const st = w.strats.find((x) => x[0] === NM[q].b); return st ? st[1] : 'none'; }); STK.a.chips = chips0;
      const tsN = () => (stkBuild('a', 'b').strats.find((x) => x[0] === NM.ts.b) || [0, 'none'])[1]; LMP.data = null; out.lampWait = tsN(); LMP.off = true; out.lampOff = stkBuild('a', 'b').strats.some((x) => x[0] === NM.ts.b); LMP.off = false; LMP.data = lamp;
      // 名單那份還在讀＝「…」；後端沒有那一天＝不列；天燈已經到新的一天、名單還沒＝「…」；舊後端（沒有 x）＝照以前的算法
      twSet(null); out.twWait = tsN(); twSet(1); LMP.data = Object.assign({}, lamp, { date: '2026-11-02' }); out.twNo = tsN(); LMP.data = Object.assign({}, lamp, { date: '2027-01-04' }); out.twNext = tsN(); LMP.data = lamp; twSet(0); out.old = [run('b', 1, 0, 0).ts, run('s', 1, 0, 0).ts, stkPlainNoteOld()]; twSet(1); out.newNote = stkTeachRule('b') + '|' + stkTeachRule('s');
      function stkPlainNoteOld(){ return stkTeachRule('b'); }
      // 畫面：三顆按鈕都在、點了整份列出
      openXqBoard({}); xqb.qtab = 'sta'; Object.assign(STK, { side: 'b', min: 2, cdays: 3, cpct: 0, strat: '' });
      xqbRenderQuote(); await sleep(900);
      const box = document.getElementById('xqbQuote'); out.ui = {};
      out.btns = [...box.querySelectorAll('[data-stk-strat]')].map((b) => b.dataset.stkStrat); out.btnTxt = {};
      for (const q of ['mf', 'co3', 'ft', 'ts']){
        const btn = box.querySelector('[data-stk-strat="' + NM[q].b + '"]'); out.btnTxt[q] = btn ? btn.innerText.replace(/\s+/g, '') : null; if (btn) btn.click(); await sleep(700);
        const tr = [...box.querySelectorAll('tr.xqb-stk-r')];
        out.ui[q] = { n: tr.length, codes: tr.map((t) => t.dataset.xqbCode).filter((c) => /^98/.test(c)).sort().join(), bad: /NaN|undefined/.test(box.innerText), note: [...box.querySelectorAll('.xqb-q-note')].map((x) => x.innerText).join(' | ').slice(0, 400), th: [...box.querySelectorAll('th')].map((x) => x.innerText.replace(/\s+/g, '')).join('|'), row1: tr.length ? tr.find((t) => t.dataset.xqbCode === (q === 'ts' ? '9811' : '9801')).innerText.replace(/\s+/g, ' ') : '' };
        mShell.statKind = 'a'; out.ui[q].mob = mStatHtml().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      }
      // 選到的那一條還在讀：不能寫「今天沒有股票」
      LMP.data = null; STK.strat = NM.ts.b; xqbRenderQuote(); await sleep(500); out.loadTxt = box.innerText.replace(/\s+/g, ' ').match(/這一條[^。]*/g); out.loadMob = /這一條的資料還在讀/.test(mStatHtml()); LMP.data = lamp;
      // 籌碼那份這次沒讀到：三條「同時買」也一樣寫「還在讀」（原本會寫成「沒有主力、外資同一天都買超的股票」）
      { const keep = STK.a.chips; out.coLoad = {}; STK.a.at = Date.now(); STK.a.chips = null;
        for (const q of ['co', 'mf', 'co3']){ STK.strat = NM[q].b; xqbRenderQuote(); await sleep(400); const t = box.innerText.replace(/\s+/g, ' '), m = mStatHtml(); out.coLoad[q] = [/還在讀/.test(t), /沒有主力、[^。]*超的股票/.test(t), /還在讀/.test(m), /沒有主力、[^。<]*超的股票/.test(m)].join(); }
        STK.a.chips = keep; }
      STK.strat = ''; return out;
    });
    check('3c 選到的那一條資料還在讀：寫「還在讀」，不是「今天沒有股票」（電腦、手機）', Array.isArray(r.loadTxt) && r.loadTxt.some((t) => /還在讀/.test(t)) && !r.loadTxt.some((t) => /今天沒有股票/.test(t)) && r.loadMob, { loadTxt: r.loadTxt, loadMob: r.loadMob });
    check('3c 三條「同時買」的資料還沒讀到：寫「還在讀」，不是「沒有…同一天都買超的股票」（電腦、手機）', ['co', 'mf', 'co3'].every((q) => r.coLoad[q] === 'true,false,true,false'), r.coLoad);
    check('3c 多方：主力＋外資＋投信同時買＝三方同一天都買超；外資＋投信同時買不看主力（主力賣、沒有主力資料的也列）；0 張不算',
      r.b.co === '9801,9802,9807' && r.b.co3 === '9801,9807' && r.b.ft === '9801,9803,9804,9807,9808', r.b);
    check('3c 主力＋外資同時買（2026-12-26 再加的）：主力、外資同一天都買超就列，不看投信（投信 0 張、投信賣的都算；外資賣、主力賣、沒有主力資料的不列）；空方對稱', r.b.mf === '9801,9805,9807' && r.s.mf === '9806' && r.b.mfG === '籌碼連買' && r.b.mfN === r.b.mfSz && r.b5.all.mf === r.b.all.mf && r.bp.mf === '9807', { b: r.b.mf, s: r.s.mf, n: r.b.mfN, sz: r.b.mfSz, bp: r.bp.mf });
    check('3c 老師連三買＝後端算好的那一份（x）：主力＋外資、主力＋投信（不用四樓梯）都列，只有以前的算法有的不列；不在籌碼表裡的股票名字、價格用天燈那份補', r.b.ts === '9801,9804,9811' && !!r.b.row && r.b.row.name === '燈9811' && r.b.row.price === 60 && r.b.row.pct === 2, { ts: r.b.ts, row: r.b.row });
    check('3c 空方對稱：三方同時賣、外資＋投信同時賣、老師連三賣', r.s.co3 === '9806' && r.s.ft === '9806' && r.s.ts === '9806' && r.s.order === '主力＋投信同時賣,主力＋外資同時賣,主力＋外資＋投信同時賣,外資＋投信同時賣,老師連三賣', r.s);
    check('3c 排在籌碼連買最後面：主力＋投信同時買 → 主力＋外資同時買 → 主力＋外資＋投信同時買 → 外資＋投信同時買 → 老師連三買；按鈕上的檔數＝整份名單',
      r.b.order === '主力＋投信同時買,主力＋外資同時買,主力＋外資＋投信同時買,外資＋投信同時買,老師連三買' && ['co3', 'ft', 'ts'].every((q) => r.b[q + 'G'] === '籌碼連買' && r.b[q + 'N'] === r.b[q + 'Sz']), r.b);
    check('3c 不受「連買天數」「至少符合」影響、不算進別的檢視的「符合幾個」', ['co3', 'ft', 'ts'].every((q) => r.b5.all[q] === r.b.all[q]) && (r.b.hit === null || !r.b.hit.some((n) => /同時買|老師連三買/.test(n))), { b5: r.b5.all, hit: r.b.hit });
    check('3c 「占成交量 ≥10%」照套（只剩主力買 50% 的那檔）', r.bp.co3 === '9807' && r.bp.ft === '9807,9808' && r.bp.ts === '' && r.bpPrev === '9807,9808', { bp: r.bp, bpPrev: r.bpPrev });
    check('3c 跟選股頁同一條的名單一模一樣（多方、空方各三條），選股頁不會重複出現', !r.pickErr && ['b', 's'].every((sd) => ['co', 'mf', 'co3', 'ft', 'ts'].every((q) => r.pick[sd][q] !== null && r.pick[sd][q] === r[sd].all[q] && r.dup[sd + q] === 1)) && r.lite === 0 && r.liteMf === 1,
      { err: r.pickErr, pick: r.pick, b: r.b.all, s: r.s.all, dup: r.dup, lite: r.lite });
    check('3c 資料還沒讀到（天燈、名單哪一份沒到都算）顯示「…」不是 0；後端沒有天燈、或沒有那一天時老師連三買整顆不列', r.wait.every((x) => x === null) && r.lampWait === null && r.lampOff === false && r.twWait === null && r.twNext === null && r.twNo === 'none', { wait: r.wait, lampWait: r.lampWait, lampOff: r.lampOff, tw: [r.twWait, r.twNext, r.twNo] });
    check('3c 後端還沒有 x（舊版）：照以前的算法（四樓梯＋外資到前一個交易日連買 3 天＋當天量），說明也寫以前的；有 x 的說明寫新條件', r.old[0] === '9801,9811' && r.old[1] === '9806' && /四樓梯多方＋外資到前一個交易日為止連買 3 天以上/.test(r.old[2]) && /主力和外資（或主力和投信）都到前一個交易日為止連買 3 天以上，而且當天也還在買/.test(r.newNote) && /10 日線在 60 日線上面/.test(r.newNote) && /都到前一個交易日為止連賣 3 天以上，而且當天也還在賣/.test(r.newNote) && /10 日線在 60 日線下面/.test(r.newNote), { old: r.old, n: r.newNote });
    check('3c 看盤版面：三顆按鈕都在，點了整份列出、說明寫清楚、沒有 NaN／undefined',
      ['mf', 'co3', 'ft', 'ts'].every((q) => r.ui[q].n === r.b[q + 'Sz'] && r.ui[q].codes === r.b[q] && !r.ui[q].bad) && r.btnTxt.mf === '主力＋外資同時買' + r.b.mfSz && /主力、外資同一天都買超就列/.test(r.ui.mf.note) && !/主力、外資、投信/.test(r.ui.mf.note) && r.btnTxt.co3 === '主力＋外資＋投信同時買' + r.b.co3Sz && r.btnTxt.ft === '外資＋投信同時買' + r.b.ftSz && r.btnTxt.ts === '老師連三買' + r.b.tsSz
        && /主力、外資、投信同一天都買超就列/.test(r.ui.co3.note) && /外資、投信同一天都買超就列/.test(r.ui.ft.note) && /當天也還在買/.test(r.ui.ts.note) && /四樓梯多方/.test(r.ui.ts.note) && !/主力5日/.test(r.ui.ft.th + r.ui.ts.th),
      { btnTxt: r.btnTxt, ui: { co3: [r.ui.co3.n, r.ui.co3.codes, r.ui.co3.note.slice(0, 120)], ft: [r.ui.ft.n, r.ui.ft.codes, r.ui.ft.note.slice(0, 120)], ts: [r.ui.ts.n, r.ui.ts.codes, r.ui.ts.note.slice(0, 160), r.ui.ts.th] } });
    check('3c 手機的選股統計：同一份名單、沒有 NaN／undefined', /9805/.test(r.ui.mf.mob) && !/9802/.test(r.ui.mf.mob) && /9801/.test(r.ui.co3.mob) && /9804/.test(r.ui.ft.mob) && /9811/.test(r.ui.ts.mob) && !/9802/.test(r.ui.ts.mob) && ['mf', 'co3', 'ft', 'ts'].every((q) => !/NaN|undefined/.test(r.ui[q].mob)), { ts: r.ui.ts.mob.slice(0, 500) });
    await ctx.close();
  }

  // ===== 3d. 「老師連三買」後面的「上榜次數」排行（2026-12-27 使用者：「加上榜次數排行」；跟選股頁同一塊 twk*，細的算法在 pick_page_check.js 的 TW 段） =====
  {
    const { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, 'ok', errs); let hits = 0;
    const DS = ['2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'], D2 = ['2026-12-10', ...DS], J = (o) => ({ contentType: 'application/json', body: JSON.stringify(o) });
    await page.route('**/api/stair-streak**', (r) => { hits += 1; return r.fulfill(J({ status: 'ok', date: DS[4], complete: true, days: D2.map((d, i) => (i ? { date: d, chips: '', state: 'ok', main: 'ok' } : { date: d, chips: null, state: 'base' })), count: 3, fields: ['code', 'name', 'm', 'a', 'close', 'last', 't', 'k'], rows: [['9801', '測9801', [0, 1, 1, 1, 1], [100, 110, 112, 115, 121], 121, DS[4], [0, 0, 0, 1, 1], [0, 0, 1, 1, 1]], ['9811', '燈9811', [0, 0, 0, 1, 1], [50, 50, 50, 50, 45], 45, DS[4], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], ['9806', '測9806', [0, -1, 0, 0, -1], [80, 80, 80, 80, 72], 72, DS[4], [0, 0, -1, 0, 0], [0, 0, -1, 0, 0]]].map((x) => [x[0], x[1], [0, ...x[2]], [x[3][0], ...x[3]], x[4], x[5], [0, ...x[6]], [0, ...x[7]]]) })); });
    await page.route('**/api/idx-bars/taiex?tf=1d**', (r) => r.fulfill(J({ status: 'ok', bars: [[DS[1], 20000], [DS[3], 21000], [DS[4], 20500]].map((x) => ({ ts: x[0] + 'T00:00:00+00:00', open: x[1], high: x[1], low: x[1], close: x[1], volume: 1 })) })));   // 只管日線：分K 是右邊加權那格的圖在問
    const r = await page.evaluate(async () => {
      const sleep = (ms) => new Promise((x) => setTimeout(x, ms)), out = {};
      STK.a.at = 0; STK.a.busy = false; STK.a.chips = null; await stkLoad('a'); for (let i = 0; i < 40 && (LMP.job || STK.a.chips.prevState === 'busy'); i++) await sleep(100);
      const lr = (code, st, vol) => [code, { code, name: '燈' + code, price: 60, pct: 2, v20: 2000, vol, thin: false, n: 4, prev: 0, run: 1, c5: [], st }];
      Object.assign(LMP, { off: false, err: '', at: Date.now(), okAt: Date.now(), job: null, data: { date: STK.a.chips.date, part: false, hasSt: true, rows: new Map([lr('9801', [1, 2, 3, 4], 800), lr('9811', [1, 2, 3, 4], 800), lr('9806', [-1, -2, -3, -4], 900)]) } });
      STK.a.chips.prevState = 'ok'; STK.a.chips.prevData = Object.assign({ nm: {}, pv: {}, tr: {} }, STK.a.chips.prevData || {}, { fo: { '9801': 3, '9811': 6, '9806': -3 } });
      openXqBoard({}); xqb.qtab = 'sta'; Object.assign(STK, { side: 'b', min: 1, cdays: 0, cpct: 0, strat: '' }); xqbRenderQuote(); await sleep(900);
      const box = document.getElementById('xqbQuote'), q = (x) => box.querySelector(x), T = () => { const t = q('table.twk'); return t ? [...t.querySelectorAll('tbody tr')].map((x) => [...x.cells].map((c) => c.innerText.replace(/\s+/g, '')).join('|')) : null; }, wait = async (f) => { for (let i = 0; i < 60 && !f(); i++) await sleep(100); };
      const b = q('[data-twk-open]'); out.btn = b && [b.previousElementSibling.dataset.stkStrat, b.innerText.trim(), box.querySelectorAll('[data-twk-open]').length]; out.plain = box.querySelectorAll('tr.xqb-stk-r').length;
      b.click(); await wait(() => T() && /加權指數/.test(box.innerText)); out.rows = T(); out.head = q('.twk-h').innerText.replace(/\s+/g, ' '); out.top = Math.round(q('.twk-h').getBoundingClientRect().top - box.getBoundingClientRect().top); out.btm = box.scrollTop + box.clientHeight >= box.scrollHeight - 2; out.foot = (q('.twk-foot') || {}).innerText || ''; out.bad = /NaN|undefined/.test(box.innerText); out.old = box.querySelectorAll('table.xqb-stk-tbl').length;
      { const x = q('[data-twk-x]').getBoundingClientRect(), e = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2), e2 = document.elementFromPoint(x.right - 3, x.top + x.height / 2); out.xHit = !!e && !!e.closest('[data-twk-x]') && !!e2 && !!e2.closest('[data-twk-x]'); }
      q('table.twk tbody tr:nth-child(2)').click(); await sleep(400); out.pick = [xqb.panes[xqb.active].code, !!q('table.twk')];
      q('[data-twk-sort="since"]').click(); await sleep(200); q('[data-twk-sort="since"]').click(); await sleep(200); out.sort = T().map((x) => x.slice(0, 4)).join();
      out.cb = [...box.querySelectorAll('[data-twk-cat]')].map((x) => x.innerText).join(); q('[data-twk-cat="4"]').click(); await sleep(200); out.cat = T(); q('[data-twk-cat="0"]').click(); await sleep(200);
      const sb = [...box.querySelectorAll('button')].find((x) => /空方統計/.test(x.innerText)); sb.click(); await sleep(400); out.bear = [T(), q('.twk-t').innerText]; [...box.querySelectorAll('button')].find((x) => /多方統計/.test(x.innerText)).click(); await sleep(300);
      q('[data-stk-strat="' + STK_TS.b + '"]').click(); await sleep(400); out.cls = [!!q('table.twk'), STK.strat, box.querySelectorAll('tr.xqb-stk-r').length];
      q('[data-twk-open]').click(); await sleep(300); const on = !!q('table.twk'); q('[data-twk-x]').click(); await sleep(300); out.x = [on, !!q('table.twk')];
      SLV.data = slvParse({ status: 'ok', date: '2026-12-17', phase: 'live', base: '2026-12-16', state: 'ok', main: 'ok', asOf: '12:00:05', fields: ['code', 'name', 'price', 'chg', 'vol', 'v20', 'm', 't', 'k', 'was', 'need', 'keep', 'src'], rows: [['9201', 1, 1, 1, null, 95, 3000], ['9202', 0, 1, 0, null, 96, 800], ['9203', 1, 0, 0, 101.5, null, 900]].map((x) => [x[0], '測試' + x[0], 100, 1.2, x[6], 2000, x[1], 0, x[2], x[3], x[4], x[5], 'm']) }); SLV.st = 'ok'; SLV.at = Date.now();   // 預估名單：旁邊那顆，跟上榜次數互換
      q('[data-slv-open]').click(); await sleep(300); const lt = q('table.slv'); out.slv = { codes: lt && [...lt.querySelectorAll('tr[data-xqb-code]')].map((x) => x.dataset.xqbCode).join(), w: lt && [lt.querySelectorAll('th').length, lt.querySelector('tr[data-xqb-code]').children.length].join(), head: (q('.twk-h') || {}).innerText, on: q('[data-slv-open]').classList.contains('on') && !q('[data-twk-open]').classList.contains('on') };
      q('[data-twk-open]').click(); await sleep(300); out.slv.sw = !q('table.slv') && q('[data-twk-open]').classList.contains('on'); q('[data-twk-x]').click(); await sleep(200); out.slv.off = !q('table.twk') && !q('table.slv');
      out.saved = /tw/.test(localStorage.getItem('stkPrefs') || ''); mShell.statKind = 'a'; out.mob = /data-twk|上榜次數/.test(mStatHtml()); return out;
    });
    { const L = r.slv; check('3d 預估名單（看盤版面）：上榜次數旁邊那顆，兩段分開、欄位對齊，跟上榜次數互換，關掉回到原本表格', L && L.codes === '9202,9201,9203' && L.w === '22,22' && /會上榜 2 檔（新進 1、續榜 1）/.test(L.head) && L.on && L.sw && L.off, L); }
    const hit = {};   // 右上的「放大」鈕蓋在左上視窗上面：排行的按鈕、最後一欄的標題都要點得到
    for (const w of [1280, 1440, 1536, 1920]){ await page.setViewportSize({ width: w, height: 900 }); hit[w] = await page.evaluate(async () => { const box = document.getElementById('xqbQuote'); await new Promise((r) => setTimeout(r, 250)); if (!STK.tw) box.querySelector('[data-twk-open]').click(); await new Promise((r) => setTimeout(r, 400)); box.scrollLeft = 0;
      const ok = (e, xs) => { const b = e.getBoundingClientRect(); return xs.every((f) => { const g = document.elementFromPoint(b.left + b.width * f, b.top + b.height / 2); return !!g && (g === e || e.contains(g)); }); }, o = [...box.querySelectorAll('.twk-h button')].map((e) => ok(e, [0.05, 0.5, 0.95])); box.scrollLeft = 9999; const th = box.querySelector('table.twk th:last-child'), tb = th.getBoundingClientRect(), z = document.getElementById('xqbZq').getBoundingClientRect(); o.push(tb.right - 84 <= z.left + 6); box.scrollLeft = 0; return o; }); }
    const r2 = await page.evaluate(async () => { const nap = (ms) => new Promise((x) => setTimeout(x, ms)), box = document.getElementById('xqbQuote'), q = (x) => box.querySelector(x), out = {};
      if (!STK.tw) q('[data-twk-open]').click(); STK.cpct = 5; xqbRenderQuote(); await nap(200); out.note = q('.twk-h').innerText.replace(/\s+/g, ' '); STK.cpct = 0; xqbRenderQuote(); await nap(200); out.note0 = q('.twk-h').innerText;
      STK.strat = ''; xqb.qtab = 'sti'; xqbRenderQuote(); await nap(300); const n = '瞬間特大買單', hitI = async () => { const e = document.createElement('button'); e.dataset.stkStrat = n; box.appendChild(e); e.click(); e.remove(); await nap(200); }; await hitI(); out.i1 = STK.strat === n; await hitI(); out.i2 = [STK.strat, STK.tw]; xqb.qtab = 'sta'; xqbRenderQuote(); await nap(300); out.i3 = !!q('table.twk');
      q('[data-twk-x]').click(); const D = TWK.data; TWK.data = null; TWK.st = 'err'; TWK.at = Date.now(); q('[data-twk-open]').click(); await nap(300); out.w = box.innerText.includes('上榜次數讀不到'); out.s0 = box.scrollTop; box.scrollTop = 0; TWK.at = Date.now(); [...box.querySelectorAll('button')].find((x) => /空方統計/.test(x.innerText)).click(); await nap(300); out.s1 = box.scrollTop; TWK.data = D; TWK.st = 'ok'; [...box.querySelectorAll('button')].find((x) => /多方統計/.test(x.innerText)).click(); await nap(300); out.s2 = box.scrollTop; return out; });
    check('3d 「放大」鈕不會蓋到排行的按鈕（最近一週、上一週、全部／外資／主力＋外資／主力／主力＋投信、只看有股期、只看上市、只看上櫃、關閉排行的左中右都點得到）和最後一欄（1280～1920 寬）', Object.values(hit).every((x) => x.length === 12 && x.every(Boolean)), hit);
    check('3d 選了「占成交量」時寫明排行不套用；盤中選股的策略照樣點一下選、再點一下取消，不動到盤後的排行', /排行不套用上面的「占成交量 ≥5%」/.test(r2.note) && !/不套用/.test(r2.note0) && r2.i1 && r2.i2[0] === '' && r2.i2[1] === true && r2.i3, r2);
    check('3d 資料讀不到時捲到排行一次就好：自己捲回上面以後，按別的按鈕、資料到了都不會再被拉下去', r2.w && r2.s0 > 0 && r2.s1 === 0 && r2.s2 === 0, r2);
    check('3d 看盤版面：「老師連三買」後面有「上榜次數」（只有一顆），按了下面的表格換成排行、捲到看得到的地方、「關閉排行」沒被右上的放大鈕蓋住', Array.isArray(r.btn) && r.btn[0] === '老師連三買' && /^上榜次數/.test(r.btn[1]) && r.btn[2] === 1 && !!r.rows && r.old === 1 && r.top >= 0 && (r.top < 40 || (r.btm && r.top < 260)) && r.xHit && !r.bad, { btn: r.btn, top: r.top, btm: r.btm, xHit: r.xHit, old: r.old });
    check('3d 排行的內容跟選股頁同一套：天數、哪幾天、上榜後、這一週、總結和加權指數', !!r.rows && r.rows.length === 2 && /^9801\|測9801\|4天全勤\|外\|主外\|三\|三\|.*\|121\.0\|\+10\.00%\|\+21\.00%$/.test(r.rows[0]) && /^9811\|燈9811\|2天\|·\|·\|外\|外\|.*\|45\.00\|-10\.00%\|-10\.00%$/.test(r.rows[1]) && /平均 0\.00%（2 檔：漲 1、跌 1），同一段時間加權指數 \+0\.06%/.test(r.head) && /這是統計，不是買賣建議。$/.test(r.foot) && !/老師名單|對不出來/.test(r.foot) && r.cb === '全部 2,外資 2,主力＋外資 1,主力 1,主力＋投信 1' && r.cat.length === 1 && /^9801\|測9801\|2天\|·\|·\|三\|三\|/.test(r.cat[0]), { rows: r.rows, head: r.head, foot: r.foot, cb: r.cb, cat: r.cat });
    check('3d 總結下面那行說明（有主力資料）：主、外、投、三是什麼，看到前一個交易日為止', /主＝主力、外＝外資、投＝投信、三＝三個都有），都是看到前一個交易日為止：\d+\/\d+ 那欄看的是到 \d+\/\d+，不是/.test(r.head), r.head);
    check('3d 點一列換右邊的 K 線圖、排行還在；點標題排序；空方是老師連三賣', r.pick[0] === '9811' && r.pick[1] && r.sort === '9811,9801' && !!r.bear[0] && r.bear[0].length === 1 && /^9806\|測9806\|3天\|外\|主投\|·\|外\|/.test(r.bear[0][0]) && /老師連三賣/.test(r.bear[1]), { pick: r.pick, sort: r.sort, bear: r.bear });
    check('3d 點策略＝回到那一條的名單；「關閉排行」收起來；不存起來、手機沒有；後端只問一次（按鈕和排行同一份）', r.cls[0] === false && r.cls[1] === '老師連三買' && r.cls[2] === 2 && r.x[0] && !r.x[1] && !r.saved && !r.mob && hits === 1, { cls: r.cls, x: r.x, saved: r.saved, mob: r.mob, hits });
    await ctx.close();
  }

  // ===== 4. 外資／投信「當天｜前一天」切換 =====
  {
    const { ctx, page, st } = await newPage(browser, { width: 1400, height: 900 }, 'ok', errs);
    const r = await page.evaluate(async () => {
      const wait = async (f, n) => { for (let i = 0; i < (n || 80) && !f(); i++) await new Promise((x) => setTimeout(x, 150)); };
      mShell.chips = null; mChipsLoad(true); await wait(() => mShell.chips && mShell.chips.data);
      const d = mShell.chips.data, codes = (L) => Object.fromEntries(Object.keys(L).map((k) => [k, L[k].map((x) => x.code)]));
      const out = { asof0: CHIP_ASOF, day3: codes(mStkBuild(chipsViewOf(d), 3)), same0: chipsViewOf(d) === d, note0: chipsAsofNote(d) };
      openStreakPanel(); renderStreak(); await new Promise((x) => setTimeout(x, 200));
      const bt = () => [...document.querySelectorAll('#streakBody [data-stk-asofw]')].map((b) => b.dataset.stkAsofw + (b.classList.contains('on') ? '*' : ''));
      out.btns0 = bt();
      document.querySelector('#streakBody [data-stk-asofw="prev"]').click();      // 真的點「前一天」
      await wait(() => d.prevState === 'ok'); await new Promise((x) => setTimeout(x, 400));
      out.asof1 = CHIP_ASOF; out.ls = localStorage.getItem('chipAsof'); out.state = d.prevState; out.pdate = d.prevData && d.prevData.date; out.btns1 = bt();
      out.prev3 = codes(mStkBuild(chipsViewOf(d), 3)); out.prev2 = codes(mStkBuild(chipsViewOf(d), 2));
      out.rawKept = d.stocks['2330'].streak.foreign === 5 && d.stocks['9105'].streak.foreign === 3 && !d.stocks['9115'] && d.stocks['2330'].streak.mf === 4;   // 原資料不被改
      out.mfKept = chipsViewOf(d).stocks['2330'].streak.mf === 4 && chipsViewOf(d).stocks['2330'].streak.foreign === 4;
      out.note = chipsAsofNote(d);
      const body = document.getElementById('streakBody');
      out.winText = body.innerText;
      out.rowsD = [...body.querySelectorAll('.stk-card')].map((c) => c.querySelector('h3').innerText.replace(/\s+/g, ' ') + ' => ' + [...c.querySelectorAll('tr.dyn-row')].map((tr) => tr.dataset.code + ':' + [...tr.querySelectorAll('td')].slice(2, 7).map((td) => td.innerText.trim()).join('/')).join(' '));
      out.htmlM = mStreakHtml();
      // 回到當天：跟切換前完全一樣
      document.querySelector('#streakBody [data-stk-asofw="day"]').click(); await new Promise((x) => setTimeout(x, 400));
      out.back = codes(mStkBuild(chipsViewOf(d), 3)); out.asof2 = CHIP_ASOF; out.ls2 = localStorage.getItem('chipAsof'); out.btns2 = bt(); out.winBack = body.innerText;
      // 手機頁：點「外資投信」那顆
      mShell.on = true; mShell.tab = 'intel'; mShell.intelSub = 'streak'; out.mBefore = /data-mstk="asof">當天/.test(mStreakHtml());
      mStkAct('asof'); await wait(() => d.prevState === 'ok'); out.mAfter = CHIP_ASOF === 'prev' && /data-mstk="asof">前一天/.test(mStreakHtml()) && /外資、投信算到 12\/16/.test(mStreakHtml());
      mStkAct('asof'); out.mBack = CHIP_ASOF === 'day' && /data-mstk="asof">當天/.test(mStreakHtml());
      // 重新讀一次主資料：前一天的資料不用再抓、畫面不跳回當天
      chipAsofSet('prev'); await wait(() => d.prevState === 'ok');
      const old = d; mShell.chips = null; mChipsLoad(true); await wait(() => mShell.chips && mShell.chips.data && mShell.chips.data !== old);
      const d2 = mShell.chips.data; out.reload = { newObj: d2 !== old, state: d2.prevState, same: JSON.stringify(codes(mStkBuild(chipsViewOf(d2), 3))) === JSON.stringify(out.prev3) };
      // 快取本身：全新的一份主資料（沒有任何前一天的狀態）一呼叫就同步拿到前一天的資料、不用再等網路（瀏覽器自己的 HTTP 快取不算數）
      const d3 = JSON.parse(JSON.stringify(old)); ['prevState', 'prevData', 'prevJob', 'prevTry', '_pv', '_pvOf'].forEach((k) => { delete d3[k]; });
      const jj = chipsPrevLoad(d3); out.cacheSync = { job: jj === null, state: d3.prevState, date: d3.prevData && d3.prevData.date };
      // 寄信（預覽也一樣）一律照「當天」算：排程的信是無頭瀏覽器開的，沒有這台裝置存的切換
      chipAsofSet('prev'); await wait(() => d2.prevState === 'ok');
      const seen = [], orig = stkBuild; stkBuild = function(){ seen.push(CHIP_ASOF); return orig.apply(this, arguments); };
      const pr = mailReportBuild({ local: true, pref: { min: 1, cdays: 3, cpct: 0 } }).catch(() => null);
      await Promise.race([pr, new Promise((x) => setTimeout(x, 15000))]);
      stkBuild = orig; out.mail = { n: seen.length, allDay: seen.length > 0 && seen.every((x) => x === 'day'), after: CHIP_ASOF };
      chipAsofSet('day');
      return out;
    });
    check('切換：選了「當天」時，chipsViewOf 回傳原資料、沒有註記', r.asof0 === 'day' && r.same0 && r.note0 === '', { a: r.asof0, s: r.same0, n: r.note0 });
    check('切換：電腦連三買視窗有「當天／前一天」兩顆、當天亮著', JSON.stringify(r.btns0) === JSON.stringify(['day*', 'prev']), r.btns0);
    check('切換：當天的分類跟原本一樣（★ 2330、① 2317、② 2454、③ 3008、④ 2603）', JSON.stringify([r.day3.E, r.day3.A, r.day3.B, r.day3.C, r.day3.D]) === JSON.stringify([['2330'], ['2317'], ['2454'], ['3008'], ['2603']]), r.day3);
    check('切換：點「前一天」→ 存起來（localStorage chipAsof=prev）、前一天亮著、讀到的是 12/16', r.asof1 === 'prev' && r.ls === 'prev' && r.state === 'ok' && r.pdate === PREV && JSON.stringify(r.btns1) === JSON.stringify(['day', 'prev*']), { a: r.asof1, ls: r.ls, s: r.state, p: r.pdate, b: r.btns1 });
    const P3 = r.prev3;
    check('前一天（連買 ≥3）：逐筆範圍＝2330 掉到 ①（外資 4 投信 2）、2317 掉到 ③（外資 2）、2454 還是 ②、3008 ③、2603 ④；★ 沒有', JSON.stringify([P3.E, P3.A, P3.B, P3.C, P3.D]) === JSON.stringify([[], ['2330'], ['2454'], ['3008', '2317'], ['2603']]), P3);
    check('前一天（連買 ≥3）：⑤＝測O(6，今天的 inst-rank 沒列、前一天有；前一天外資買超 600 比測B 的 50 多，同天數排前面)、測B(6)、測J(5)、測F(4)、測A(3)、測N(3)；測E(前一天只有 2 天)不在', JSON.stringify(P3.F) === JSON.stringify(['9115', '9102', '9110', '9106', '9101', '9114']), P3.F);
    check('前一天（連買 ≥3）：⑥＝己信(投信 8)、測M(4)、測C(投信 3)', JSON.stringify(P3.G) === JSON.stringify(['2412', '9113', '9103']), P3.G);
    check('前一天（連買 ≥2）：測E（前一天外資 2 天）進 ⑤', r.prev2.F.includes('9105') && !P3.F.includes('9105'), r.prev2.F);
    check('前一天：只換外資、投信天數——主力連買天數照舊（2330 主力 4 天）、原資料不被改', r.mfKept && r.rawKept, { mf: r.mfKept, raw: r.rawKept });
    check('前一天：視窗標「外資、投信算到 12/16」', /外資、投信算到 12\/16/.test(r.winText) && r.note === '外資、投信算到 12/16', { note: r.note });
    const f4 = r.rowsD.find((x) => /⑤/.test(x)) || '';
    check('前一天：視窗的 ⑤ 列出測O、順序同上，沒價格的測O 顯示「—」、沒有 NaN／undefined', /9115:.*9102:.*9110:.*9106:.*9101:.*9114:/.test(f4) && /9115:—\/6\/0\/—\/—/.test(f4) && !/NaN|undefined/.test(r.winText), f4);
    const g4 = r.rowsD.find((x) => /⑥/.test(x)) || '';
    check('前一天：⑥ 那幾列顯示的是前一天的天數（己信 主 −2／外 −1／投 8、測M 投 4、測C 外 −3 投 3），不是當天的（9／5／4）', /2412:-2\/-1\/8/.test(g4) && /9113:—\/0\/4/.test(g4) && /9103:—\/-3\/3/.test(g4), g4);
    check('前一天：手機頁有「外資投信 前一天」、⑤ 有測O、沒有 NaN／undefined', /data-mstk="asof">前一天/.test(r.htmlM) && /測O/.test(r.htmlM) && !/NaN|undefined/.test(r.htmlM), r.htmlM.replace(/<[^>]+>/g, ' ').slice(0, 200));
    check('切回「當天」：分類跟切換前完全一樣、視窗不再有「算到 12/16」', JSON.stringify(r.back) === JSON.stringify(r.day3) && r.asof2 === 'day' && r.ls2 === 'day' && JSON.stringify(r.btns2) === JSON.stringify(['day*', 'prev']) && !/算到 12\/16/.test(r.winBack), { back: r.back, a: r.asof2, b: r.btns2 });
    check('手機：點「外資投信 當天 ⟳」切到前一天、再點切回來', r.mBefore && r.mAfter && r.mBack, { b: r.mBefore, a: r.mAfter, c: r.mBack });
    check('主資料重讀：前一天的資料只抓一次（快取）、新資料馬上就是前一天的版本', r.reload.newObj && r.reload.state === 'ok' && r.reload.same && st.hits.cp === 1 && st.hits.ip === 1, { r: r.reload, hits: st.hits });
    check('寄信（預覽）：就算這台選了「前一天」，信還是照當天算（排程的信是無頭瀏覽器寄的，沒有這個設定）、算完切換設定還在', r.mail.n > 0 && r.mail.allDay && r.mail.after === 'prev', r.mail);
    check('前一天資料的快取：新的主資料一呼叫 chipsPrevLoad 就同步拿到（不回傳 Promise、state 直接是 ok、日期 12/16）', r.cacheSync.job && r.cacheSync.state === 'ok' && r.cacheSync.date === PREV, r.cacheSync);
    await ctx.close();
  }
  // 預設是「前一天」：沒存過任何設定的新裝置，一打開就是前一天（外資、投信算到 12/16）；按「當天」會記住、重新整理後還是當天
  {
    const { ctx, page } = await newPage(browser, { width: 1400, height: 900 }, 'ok', errs, { keepDefault: true });
    const r = await page.evaluate(async () => {
      const wait = async (f, n) => { for (let i = 0; i < (n || 80) && !f(); i++) await new Promise((x) => setTimeout(x, 150)); };
      const out = { asof: CHIP_ASOF, ls0: localStorage.getItem('chipAsof') };
      mShell.chips = null; mChipsLoad(true); await wait(() => mShell.chips && mShell.chips.data && mShell.chips.data.prevState === 'ok');
      const d = mShell.chips.data; out.state = d.prevState; out.F = mStkBuild(chipsViewOf(d), 3).F.map((x) => x.code);
      openStreakPanel(); renderStreak(); await new Promise((x) => setTimeout(x, 200));
      out.win = document.getElementById('streakBody').innerText.includes('外資、投信算到 12/16');
      out.on = [...document.querySelectorAll('#streakBody [data-stk-asofw]')].map((b) => b.dataset.stkAsofw + (b.classList.contains('on') ? '*' : '')).join();
      document.querySelector('#streakBody [data-stk-asofw="day"]').click(); await new Promise((x) => setTimeout(x, 200));
      out.ls1 = localStorage.getItem('chipAsof'); out.asof1 = CHIP_ASOF;
      return out;
    });
    await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1500);
    const r2 = await page.evaluate(() => ({ asof: CHIP_ASOF, ls: localStorage.getItem('chipAsof') }));
    check('預設「前一天」：沒存過設定的新裝置，連三買資料一讀到就用前一天（⑤ 是前一天的名單）、視窗標「算到 12/16」、前一天亮著', r.asof === 'prev' && r.ls0 === null && r.state === 'ok' && r.F.join() === '9115,9102,9110,9106,9101,9114' && r.win && r.on === 'day,prev*', r);
    check('預設「前一天」：按「當天」會記住（localStorage chipAsof=day），重新整理後還是「當天」', r.ls1 === 'day' && r.asof1 === 'day' && r2.asof === 'day' && r2.ls === 'day', { r1: { ls: r.ls1, a: r.asof1 }, r2 });
    await ctx.close();
  }
  // 上次選的「前一天」記在這台裝置：重新開網頁直接就是前一天
  {
    const { ctx, page } = await newPage(browser, { width: 1400, height: 900 }, 'ok', errs, { ls: { chipAsof: 'prev' } });
    const r = await page.evaluate(async () => {
      const wait = async (f, n) => { for (let i = 0; i < (n || 80) && !f(); i++) await new Promise((x) => setTimeout(x, 150)); };
      mShell.chips = null; mChipsLoad(true); await wait(() => mShell.chips && mShell.chips.data && mShell.chips.data.prevState === 'ok');
      const d = mShell.chips.data;
      return { asof: CHIP_ASOF, state: d.prevState, F: mStkBuild(chipsViewOf(d), 3).F.map((x) => x.code) };
    });
    check('重新開網頁：記得上次選的「前一天」，載入後自動讀前一天', r.asof === 'prev' && r.state === 'ok' && r.F.join() === '9115,9102,9110,9106,9101,9114', r);
    await ctx.close();
  }
  // 前一天的資料讀不到：用當天、標原因、過 1 分鐘會再試，好了就換過去
  for (const [pm, label] of [['down', '前一天 chips-daily 回 500'], ['wrongdate', '前一天回的日期不對'], ['rankdown', '前一天 inst-rank 回 500（今天的有併進來，混著算會錯）']]){
    const stt = { prevMode: pm };
    const { ctx, page } = await newPage(browser, { width: 1400, height: 900 }, 'ok', errs, { state: stt });
    const r = await page.evaluate(async () => {
      const wait = async (f, n) => { for (let i = 0; i < (n || 80) && !f(); i++) await new Promise((x) => setTimeout(x, 150)); };
      mShell.chips = null; mChipsLoad(true); await wait(() => mShell.chips && mShell.chips.data);
      const d = mShell.chips.data; openStreakPanel(); chipAsofSet('prev'); await wait(() => d.prevState === 'err');
      await new Promise((x) => setTimeout(x, 300));
      const out = { state: d.prevState, same: chipsViewOf(d) === d, note: chipsAsofNote(d), win: document.getElementById('streakBody').innerText, F: mStkBuild(chipsViewOf(d), 3).F.map((x) => x.code), cool: chipsPrevLoad(d) === null };   // 剛失敗：1 分鐘內不重試
      d.prevTry -= 61e3; out.job = !!chipsPrevLoad(d); out.hasData = !!d.prevData;
      return out;
    });
    check('前一天讀不到（' + label + '）：還是用當天的原資料、畫面和註記標「前一天的資料讀不到」', r.state === 'err' && r.same && /前一天的資料讀不到/.test(r.note) && /前一天的資料讀不到/.test(r.win), { s: r.state, same: r.same, note: r.note });
    check('前一天讀不到（' + label + '）：當天的名單原封不動（⑤ 有測E、沒有測O）、1 分鐘內不重試、過了 1 分鐘會再試', r.F.includes('9105') && !r.F.includes('9115') && r.cool && r.job && !r.hasData, r);
    // 後端好了 → 再試一次就換成前一天
    stt.prevMode = 'ok';
    const r2 = await page.evaluate(async () => {
      const wait = async (f, n) => { for (let i = 0; i < (n || 80) && !f(); i++) await new Promise((x) => setTimeout(x, 150)); };
      const d = mShell.chips.data; await wait(() => d.prevState !== 'busy');
      d.prevTry -= 61e3; renderStreak(); await wait(() => d.prevState === 'ok');   // 視窗每 15 秒重畫一次：過了冷卻，重畫就順便重試
      return { state: d.prevState, F: mStkBuild(chipsViewOf(d), 3).F.map((x) => x.code), note: chipsAsofNote(d) };
    });
    check('前一天讀不到（' + label + '）：後端好了以後自動換成前一天（⑤ 有測O、沒有測E）', r2.state === 'ok' && r2.F.includes('9115') && !r2.F.includes('9105') && /算到 12\/16/.test(r2.note), r2);
    await ctx.close();
  }
  // 今天的全市場資料沒併成（inst-rank 壞掉）：前一天只換逐筆範圍那些，不補全市場的；前一天沒有可用日期：用當天、標「沒有前一個交易日」
  {
    const { ctx, page } = await newPage(browser, { width: 1400, height: 900 }, 'down', errs, { ls: { chipAsof: 'prev' } });
    const r = await page.evaluate(async () => {
      const wait = async (f, n) => { for (let i = 0; i < (n || 80) && !f(); i++) await new Promise((x) => setTimeout(x, 150)); };
      mShell.chips = null; mChipsLoad(true); await wait(() => mShell.chips && mShell.chips.data && mShell.chips.data.prevState === 'ok');
      const d = mShell.chips.data, v = chipsViewOf(d), L = mStkBuild(v, 3);
      const d2 = JSON.parse(JSON.stringify(d)); d2.prevState = undefined; d2.prevData = undefined; d2.institutionalDates = [d2.date]; chipsPrevLoad(d2);
      return { mkErr: d.mkErr, n: Object.keys(v.stocks).length, A: L.A.map((x) => x.code), F: L.F.length, G: L.G.map((x) => x.code), none: d2.prevState, noteNone: chipsAsofNote(d2), viewNone: chipsViewOf(d2) === d2 };
    });
    check('今天的 inst-rank 壞掉：前一天只換逐筆範圍那 7 檔（2330 掉到 ①）、不補全市場', r.mkErr === 'http' && r.n === 7 && r.A.join() === '2330' && r.F === 0 && r.G.join() === '2412', r);
    check('沒有前一個交易日的資料：用當天、標「沒有前一個交易日的資料」', r.none === 'none' && /沒有前一個交易日/.test(r.noteNone) && r.viewNone, r);
    await ctx.close();
  }
  // 手機版面（390 寬、真的點按鈕）：連三買頁和選股統計頁的切換、讀失敗自動重試、提示文字放得下
  {
    const stt = { prevMode: 'down' };
    const { ctx, page } = await newPage(browser, { width: 390, height: 844 }, 'ok', errs, { state: stt, ctx: { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } });
    const r1 = await page.evaluate(async () => {
      const wait = async (f, n) => { for (let i = 0; i < (n || 80) && !f(); i++) await new Promise((x) => setTimeout(x, 150)); };
      const out = { on: !!mShell.on };
      mShell.tab = 'intel'; mShell.intelSub = 'streak'; mRender(); await wait(() => mShell.chips && mShell.chips.data); mRender(); await new Promise((x) => setTimeout(x, 300));
      const body = () => document.getElementById('mBody');
      out.hasBtn = !!body().querySelector('[data-mstk="asof"]') && /data-mstk="asof"[^>]*>當天/.test(body().innerHTML);
      body().querySelector('[data-mstk="asof"]').click();     // 真的點（走 click 委派 → mStkAct → chipAsofSet → chipsRerender 的手機分支）
      await wait(() => mShell.chips.data.prevState === 'err'); await new Promise((x) => setTimeout(x, 300));
      out.errTxt = body().innerText.includes('前一天的資料讀不到') && /data-mstk="asof"[^>]*>前一天/.test(body().innerHTML);
      out.noteBlock = !!body().querySelector('.m-stupd');
      return out;
    });
    stt.prevMode = 'ok';
    const r2 = await page.evaluate(async () => {
      const wait = async (f, n) => { for (let i = 0; i < (n || 80) && !f(); i++) await new Promise((x) => setTimeout(x, 150)); };
      const body = () => document.getElementById('mBody'), d = mShell.chips.data;
      d.prevTry -= 61e3; mRender();                              // 過了冷卻，手機頁重畫（每 3 秒一次）就順便重試
      await wait(() => d.prevState === 'ok'); await new Promise((x) => setTimeout(x, 600));
      const out = { state: d.prevState, ok: body().innerText.includes('外資、投信算到 12/16'), has9115: body().innerText.includes('測O') };
      body().querySelector('[data-mstk="asof"]').click(); await new Promise((x) => setTimeout(x, 300));
      out.back = CHIP_ASOF === 'day' && !body().innerText.includes('算到 12/16') && /data-mstk="asof"[^>]*>當天/.test(body().innerHTML);
      // 選股統計頁：真的點「前一天」
      mShell.intelSub = 'stat'; mShell.statKind = 'a'; STK.a.at = 0; STK.a.busy = false; STK.a.chips = null; mRender(); await wait(() => STK.a.chips && STK.a.chips.stocks); mRender(); await new Promise((x) => setTimeout(x, 300));
      const bt = () => [...body().querySelectorAll('[data-mstk^="sasof:"]')].map((b) => b.dataset.mstk.slice(6) + (b.classList.contains('on') ? '*' : ''));
      out.sb0 = bt();
      body().querySelector('[data-mstk="sasof:prev"]').click();
      await wait(() => STK.a.chips.prevState === 'ok'); await new Promise((x) => setTimeout(x, 400));
      out.sb1 = bt(); out.sNote = body().innerText.includes('外資、投信算到 12/16');
      const nt = [...body().querySelectorAll('.m-stupd')].find((e) => /算到 12\/16/.test(e.innerText));
      out.noteOwnBlock = !!nt && !nt.closest('.m-sub');          // 提示文字自己一塊，不塞在會左右捲動的那一排裡
      out.noteVisible = !!nt && nt.getBoundingClientRect().right <= window.innerWidth + 1;
      body().querySelector('[data-mstk="sasof:day"]').click(); await new Promise((x) => setTimeout(x, 300));
      out.sb2 = bt(); out.sBack = !body().innerText.includes('算到 12/16');
      return out;
    });
    check('手機版面：連三買頁有「外資投信 當天」鈕，真的點它 → 前一天；讀不到時標「前一天的資料讀不到」、提示自己一塊', r1.on && r1.hasBtn && r1.errTxt && r1.noteBlock, r1);
    check('手機版面：過了冷卻，頁面一重畫就自動重試、好了換成前一天（標「算到 12/16」、有測O）；再點一下切回當天', r2.state === 'ok' && r2.ok && r2.has9115 && r2.back, r2);
    check('手機版面：選股統計頁真的點「前一天」→ 前一天亮著、提示放在自己一塊（不在會左右捲動的那一排）、整段看得到；點「當天」切回', JSON.stringify(r2.sb0) === JSON.stringify(['day*', 'prev']) && JSON.stringify(r2.sb1) === JSON.stringify(['day', 'prev*']) && r2.sNote && r2.noteOwnBlock && r2.noteVisible && JSON.stringify(r2.sb2) === JSON.stringify(['day*', 'prev']) && r2.sBack, r2);
    await ctx.close();
  }
  // 選股統計：前一天讀失敗 → 只重試前一天（不重抓整包選股模型），好了就換過去；快取命中時按「前一天」馬上就是前一天的版本（不是先閃「讀取中」）
  {
    const stt = { prevMode: 'down' };
    const { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, 'ok', errs, { state: stt, ls: { chipAsof: 'prev' } });   // 一開始就是「前一天」：選股資料載入完就去讀前一天（讀失敗）
    const r1 = await page.evaluate(async () => {
      const wait = async (f, n) => { for (let i = 0; i < (n || 80) && !f(); i++) await new Promise((x) => setTimeout(x, 150)); };
      STK.a.at = 0; STK.a.busy = false; STK.a.chips = null; await stkLoad('a');
      openXqBoard({}); xqb.qtab = 'sta'; STK.strat = ''; STK.min = 1; STK.cdays = 3; STK.cpct = 0; await xqbRenderQuote();
      await wait(() => STK.a.chips.prevState === 'err'); await new Promise((x) => setTimeout(x, 400));
      return { state: STK.a.chips.prevState, txt: document.getElementById('xqbQuote').innerText.includes('讀不到') };
    });
    const sm0 = stt.hits.sm; stt.prevMode = 'ok';
    const r2 = await page.evaluate(async () => {
      const wait = async (f, n) => { for (let i = 0; i < (n || 80) && !f(); i++) await new Promise((x) => setTimeout(x, 150)); };
      STK.a.chips.prevTry -= 61e3; STK.a.at -= 61e3; await xqbRenderQuote();    // 過了 1 分鐘、畫面重畫一次（平常 5 秒一次）：只重試前一天；整包選股資料（10 分鐘才重讀）不能跟著重抓
      await wait(() => STK.a.chips.prevState === 'ok'); await new Promise((x) => setTimeout(x, 400));
      const out = { state: STK.a.chips.prevState, txt: document.getElementById('xqbQuote').innerText.includes('算到 12/16') };
      // 回當天、整份重讀（新的主資料沒有前一天的狀態），再按「前一天」：快取命中，馬上就是前一天的版本
      const old = STK.a.chips;
      chipAsofSet('day'); STK.a.at = 0; STK.a.busy = false; STK.a.chips = null; await stkLoad('a'); await new Promise((x) => setTimeout(x, 300));
      out.fresh = !!STK.a.chips && STK.a.chips !== old && STK.a.chips.prevState !== 'busy' && STK.a.chips.prevState !== 'err';   // 2026-12-26：老師連三買要前一天的外資，所以選「當天」時也會先把前一天那份接上（有快取就不用再問）
      chipAsofSet('prev'); await new Promise((x) => setTimeout(x, 80));
      const t = document.getElementById('xqbQuote').innerText; out.sync = t.includes('算到 12/16') && !t.includes('讀取中'); out.state2 = STK.a.chips.prevState;
      return out;
    });
    check('選股統計：前一天讀失敗，畫面標「讀不到」', r1.state === 'err' && r1.txt, r1);
    check('選股統計：過了冷卻畫面一重畫就只重試前一天（不重抓整包選股模型），好了就換成前一天', r2.state === 'ok' && r2.txt && stt.hits.sm === sm0, { r2, sm0, sm: stt.hits.sm });
    check('選股統計：新的主資料＋前一天已有快取，按「前一天」馬上就是前一天的版本（不是先閃「讀取中」）', r2.fresh && r2.sync && r2.state2 === 'ok', r2);
    await ctx.close();
  }
  // 選股統計（電腦看盤版面）：前一天
  {
    const { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, 'ok', errs);
    const r = await page.evaluate(async () => {
      const wait = async (f, n) => { for (let i = 0; i < (n || 80) && !f(); i++) await new Promise((x) => setTimeout(x, 150)); };
      const NAMES = ['9101', '9102', '9105', '9115', '9108', '2330', '2317', '2412', '2603', '9106', '9113', '9103', '9114', '9110'];
      const run = (min, cd, cp, side) => { const k = { min: STK.min, cdays: STK.cdays, cpct: STK.cpct }; STK.min = min; STK.cdays = cd; STK.cpct = cp; try { const v = stkBuild('a', side || 'b'); const o = {}; v.strats.forEach((s) => { if (/^連.[買賣][★①②③④⑤⑥]/.test(s[0])) o[s[0]] = s[1]; }); o.names = {}; NAMES.forEach((c) => { const h = v.hits.get(c); o.names[c] = h ? h.names : null; }); return o; } finally { Object.assign(STK, k); } };
      STK.a.at = 0; STK.a.busy = false; STK.a.chips = null; await stkLoad('a');
      const out = { day: run(1, 3, 0), daySell: run(1, 3, 0, 's') };
      openXqBoard({}); xqb.qtab = 'sta'; STK.strat = ''; STK.min = 1; STK.cdays = 3; STK.cpct = 0; await xqbRenderQuote(); await new Promise((x) => setTimeout(x, 800));
      const box = () => document.getElementById('xqbQuote');
      out.btns0 = [...box().querySelectorAll('[data-stk-asof]')].map((b) => b.dataset.stkAsof + (b.classList.contains('on') ? '*' : ''));
      box().querySelector('[data-stk-asof="prev"]').click();     // 真的點
      await wait(() => STK.a.chips && STK.a.chips.prevState === 'ok'); await new Promise((x) => setTimeout(x, 600));
      out.asof = CHIP_ASOF; out.btns1 = [...box().querySelectorAll('[data-stk-asof]')].map((b) => b.dataset.stkAsof + (b.classList.contains('on') ? '*' : '')); out.barText = box().innerText.includes('外資、投信算到 12/16');
      out.prev = run(1, 3, 0); out.prevSell = run(1, 3, 0, 's'); out.prevP3 = run(1, 3, 3);
      STK.strat = '連三買⑤全市場外資'; await xqbRenderQuote(); await new Promise((x) => setTimeout(x, 800));
      out.tbl = box().innerText; out.trs = [...box().querySelectorAll('tr.xqb-stk-r')].map((tr) => tr.innerText.replace(/\s+/g, ' '));
      STK.strat = '';
      box().querySelector('[data-stk-asof="day"]').click(); await new Promise((x) => setTimeout(x, 400));
      out.back = run(1, 3, 0); out.asof2 = CHIP_ASOF;
      // 手機選股統計
      mShell.on = true; mShell.tab = 'intel'; mShell.intelSub = 'stat'; mShell.statKind = 'a'; STK.side = 'b';
      out.m0 = mStatHtml(); mStkAct('sasof:prev'); await wait(() => STK.a.chips.prevState === 'ok'); out.asofM = CHIP_ASOF; out.m1 = mStatHtml();
      mStkAct('sasof:day'); out.asofM2 = CHIP_ASOF; out.m2 = mStatHtml();
      return out;
    });
    const d = r.day, p = r.prev;
    check('統計面板：電腦版有「當天／前一天」兩顆，當天亮著；點「前一天」→ 前一天亮著、標「算到 12/16」', JSON.stringify(r.btns0) === JSON.stringify(['day*', 'prev']) && r.asof === 'prev' && JSON.stringify(r.btns1) === JSON.stringify(['day', 'prev*']) && r.barText, { b0: r.btns0, b1: r.btns1, t: r.barText });
    check('統計面板：當天 ⑤＝6（有測E、沒有測O）、⑥＝3', d['連三買⑤全市場外資'] === 6 && d['連三買⑥僅投信'] === 3 && d.names['9105'] && d.names['9105'].includes('連三買⑤全市場外資') && !d.names['9115'], d);
    check('統計面板：前一天 ⑤＝6（有測O、沒有測E）、⑥＝3；逐筆範圍＝2330 掉到 ①（不再是 ★）、2317 掉到 ③', p['連三買⑤全市場外資'] === 6 && p['連三買⑥僅投信'] === 3 && p.names['9115'] && p.names['9115'].includes('連三買⑤全市場外資') && !p.names['9105'] && p.names['2330'].includes('連三買①主力＋外資') && !p.names['2330'].includes('連三買★三方共振') && p.names['2317'].includes('連三買③僅主力') && !p.names['2317'].includes('連三買①主力＋外資'), p);
    check('統計面板：前一天的連三賣也套用（測H 前一天沒列＝沒連賣，不在連三賣⑤；當天在）', !!(r.daySell.names['9108'] && r.daySell.names['9108'].includes('連三賣⑤全市場外資')) && !(r.prevSell.names['9108'] && r.prevSell.names['9108'].includes('連三賣⑤全市場外資')), { d: r.daySell.names['9108'], p: r.prevSell.names['9108'] });
    const has = (o, c, n) => !!(o.names[c] && o.names[c].includes(n));
    check('統計面板：前一天＋占成交量 ≥3%：外資、投信的占比用「前一天」的買賣超和成交量算（跟前一天的連買天數對得起來）——⑤ 剩測A(500/7777)、測O(600/7777，今天沒有成交量也算得出來)、測F(300/7777，今天沒有成交量)；測B、測J、測N 前一天只買 0.1～0.6% 被濾掉；⑥ 剩己信(300/9000)、測M(500/7777)，測C(100/7777) 被濾掉（逐筆範圍內的股票占比一律看主力：2603 主力今天賣超，所以 ④ 不留——這是原本的規則）',
      r.prevP3['連三買⑤全市場外資'] === 3 && has(r.prevP3, '9101', '連三買⑤全市場外資') && has(r.prevP3, '9115', '連三買⑤全市場外資') && has(r.prevP3, '9106', '連三買⑤全市場外資') && !has(r.prevP3, '9102', '連三買⑤全市場外資') && !has(r.prevP3, '9110', '連三買⑤全市場外資') && !has(r.prevP3, '9114', '連三買⑤全市場外資') &&
      r.prevP3['連三買⑥僅投信'] === 2 && has(r.prevP3, '2412', '連三買⑥僅投信') && has(r.prevP3, '9113', '連三買⑥僅投信') && !has(r.prevP3, '9103', '連三買⑥僅投信') && !has(r.prevP3, '9105', '連三買⑤全市場外資'), r.prevP3);
    check('統計面板（手機）：有「外資投信連買算到 當天／前一天」兩顆、點「前一天」→ 前一天亮著＋標「算到 12/16」、點「當天」切回', /data-mstk="sasof:day" class="on"/.test(r.m0) && /data-mstk="sasof:prev" class=""/.test(r.m0) && r.asofM === 'prev' && /data-mstk="sasof:prev" class="on"/.test(r.m1) && /外資、投信算到 12\/16/.test(r.m1) && r.asofM2 === 'day' && !/算到 12\/16/.test(r.m2) && !/NaN|undefined/.test(r.m1), { a: r.asofM, a2: r.asofM2 });
    check('統計面板：前一天的 ⑤ 表格：測O 有列、沒有 NaN／undefined', r.trs.some((t) => /9115/.test(t)) && !/NaN|undefined/.test(r.tbl), { n: r.trs.length });
    const chipOnly = (o) => JSON.stringify(Object.keys(o).filter((k) => /^連/.test(k)).map((k) => [k, o[k]]).concat(Object.keys(o.names).map((c) => [c, (o.names[c] || []).filter((n) => /^連/.test(n))])));
    check('統計面板：點「當天」切回來：連三買各策略的數字、每檔所屬的連三買策略跟切換前完全一樣', chipOnly(r.back) === chipOnly(r.day) && r.asof2 === 'day', { back: chipOnly(r.back), day: chipOnly(r.day) });
    await ctx.close();
  }

  check('沒有 pageerror', errs.length === 0, errs);
  await browser.close();
  const bad = results.filter((x) => !x.ok);
  console.log('\n' + (bad.length ? '失敗 ' + bad.length + ' / ' + results.length + ' 項' : '全部通過（' + results.length + ' 項）'));
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
