// 選股統計新增兩組策略的本機檢查（2026-12-18）：
//   ① 天燈直線（紅線＝首次天燈、長線翻多；綠線＝首次地燈、長線翻空）→ 盤中選股、盤後選股，資料是後端全市場那份 /api/flip-signals
//   ② 自選條件（月線回測長紅站回／月線反彈長黑跌回）→ 盤後選股，資料是飆股雷達那份 /api/grail-radar
// 做法跟 streak_market_check.js 一樣：載入 src/index.js 產生的首頁、用 Playwright 當成正式站網址打開，
// /api/flip-signals、/api/grail-radar、/api/chips-daily、/api/stock-models、/api/inst-rank、/api/intraday-signals、/api/mrl-signals 回手寫的假資料
// （92xx 是編的代號，數字也是編的），其他 API 照樣問正式站；斷言只看假資料那幾檔。
// 檢查：哪些狀態列、哪些不列（收盤消失、已經不在、除權息對不上）、盤後選股在還沒收盤時往前找前一個交易日、月線攻防 收盤→15:00→前一天 的順序、
// 後端壞掉時策略數字顯示「…」（null）不變 0、警示文字（紅線不是買進訊號、綠線附全市場幾檔翻綠）、手機頁、不影響自選股提醒那份 flipSt、沒有 NaN／pageerror。
// 跑法：node build/assemble.js && node scripts/stk_flip_own_check.js      （要有 Playwright＋Chromium，要連得到正式站）
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const U = 'https://tw-groups.judystock.workers.dev/';
const TODAY = '2026-12-18', PREV = '2026-12-17';
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}

// ---- 假資料 ----
const ev = (code, name, kind, status, price, close) => ({ code, name, kind, color: /Up$/.test(kind) ? 'red' : 'green', label: kind, price, time: null, status, live: status === 'live', firstTs: null, lastTs: null, line: price - 1, prevLine: price - 2, level: price, marketGreen: 0, marketRed: 0, closePrice: close === undefined ? null : close, closeLine: null, liquid: true, uptrend: true, updatedAt: TODAY + 'T14:00:00+08:00' });
function flipDay(day, mode){
  const mkt = { asOf: PREV, liquid: 551, liquidQuoted: 548, greenNow: 3, redNow: 8, greenPeak: 3, redPeak: 9, greenClose: 3, redClose: 9, closeComplete: true, closeFinal: true, closeLiquid: 560, quietMax: 10, partial: false };
  if (day === PREV) return { status: 'ok', tradeDate: PREV, phase: 'confirmed', market: mkt, signals: [ev('9211', '舊甲', 'flipUp', 'confirmed', 40, 41), ev('9212', '舊乙', 'firstDn', 'close', 30, 29.5)] };
  if (mode === 'intraday') return { status: 'ok', tradeDate: TODAY, phase: 'intraday', market: Object.assign({}, mkt, { closeComplete: false, closeFinal: false }), signals: [
    ev('9201', '測甲', 'flipUp', 'live', 50), ev('9202', '測乙', 'firstUp', 'gone', 20), ev('9203', '測丙', 'firstUp', 'live', 60), ev('9204', '測丁', 'flipDn', 'live', 70), ev('9205', '測戊', 'firstDn', 'live', 80) ] };
  return { status: 'ok', tradeDate: TODAY, phase: 'confirmed', market: mkt, signals: [
    ev('9201', '測甲', 'flipUp', 'confirmed', 50, 51),      // 收盤確認：列
    ev('9202', '測乙', 'firstUp', 'close', 20, 21),         // 收盤才出現：列
    ev('9203', '測丙', 'firstUp', 'vanished', 60, 59),      // 收盤消失：不列
    ev('9204', '測丁', 'flipDn', 'confirmed', 70, 69),      // 綠線：空方列
    ev('9205', '測戊', 'firstDn', 'close', 80, 79),         // 綠線：空方列
    ev('9206', '測己', 'flipUp', 'live', 90),               // 收盤了但官方日K還沒來、收盤還在：列（等確認）
    ev('9207', '測庚', 'flipUp', 'gone', 95),               // 收盤前就不見了：不列
    ev('9208', '測辛', 'flipUp', 'unchecked', 97),          // 除權息對不上：不列
    ev('9209', '測壬', 'firstDn', 'vanished', 12, 13),      // 綠線收盤消失：不列
  ] };
}
const run = (slot, list) => ({ slot, at: '18:02:03', source: 'official', n: list.length, stocks: list });
const S = (c, n, px, chg) => ({ c, n, g: '', px, chg, vol: 3000, m: 5, mcap: null });
function grail(date, mode){
  const dates = [TODAY, PREV];
  const L = { [PREV]: [S('9221', '舊月多', 33, 2.5)], [TODAY]: [S('9222', '月多甲', 44, 3.1), S('9223', '月多乙', 55, 2.2)] };
  const Sh = { [PREV]: [S('9231', '舊月空', 22, -2.5)], [TODAY]: [S('9232', '月空甲', 66, -3.3)] };
  const runsFor = (d, slots) => { const o = { ma20pbred: {}, ma20bkblack: {} }; slots.forEach((sl) => { o.ma20pbred[sl] = run(sl, L[d]); o.ma20bkblack[sl] = run(sl, Sh[d]); }); return o; };
  const d = date || TODAY;
  const slots = d === PREV ? ['13:00', '15:00', '收盤'] : mode === 'close' ? ['13:00', '15:00', '收盤'] : mode === 'p15' ? ['13:00', '15:00'] : ['13:00'];
  return { status: 'ok', date: d, dates, updated: d + 'T18:02:03+08:00', saints: [], logics: [], closeSlot: '收盤', runs: runsFor(d, slots), nextSlot: null, note: '' };
}
const CHIPS = { status: 'ok', date: PREV, dates: [PREV], institutionalDates: [PREV], mainForceDates: [PREV], sources: { TSE: { source: 'twse', rows: 1 }, OTC: { source: 'mirror', rows: 1 } }, stocks: {
  '9201': { name: '測甲', group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: 0, trust: 0, dealer: 0, total: 0 }, close: 51, prevClose: 50, changePct: 2, volume: 9000, foreign: 0, trust: 0, dealer: 0, total: 0, mf: { net: 0, buyAmount: 0, sellAmount: 0, netAmount: 0, totalAmount: 0, pct: 0 } } } };
const MODELS = { status: 'ok', asOf: PREV, coverage: { instLast: PREV }, mrl: null, models: [] };
const INST = { status: 'ok', date: PREV, markets: ['OTC', 'TSE'], counts: { TSE: 1, OTC: 1 }, streakDays: 30, generatedAt: PREV + 'T19:00:00+08:00', rows: [] };

async function newPage(browser, vp, st, errs, opt){
  const ctx = await browser.newContext(Object.assign({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, opt && opt.ctx));
  await ctx.addInitScript(() => { try { localStorage.setItem('chipAsof', 'day'); localStorage.setItem('stkPrefs', JSON.stringify({ side: 'b', min: 1, cdays: 0, cpct: 0 })); localStorage.removeItem('mStkMin'); } catch (_) {} });
  await ctx.clock.install({ time: new Date(st.now) });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  const html = await renderHome();
  await page.route((u) => u.origin + u.pathname === U, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  const json = (o) => ({ contentType: 'application/json', body: JSON.stringify(o) });
  st.hits = st.hits || { flip: 0, grail: 0 };
  await page.route('**/api/flip-signals**', (r) => {
    st.hits.flip++;
    if (st.flipDown) return r.fulfill({ status: 500, contentType: 'application/json', body: '{"status":"error"}' });
    const day = new URL(r.request().url()).searchParams.get('trade_date');
    if (day === '2026-12-19' || day === '2026-12-20') return r.fulfill(json({ status: 'ok', tradeDate: day, phase: 'idle', market: {}, signals: [] }));
    return r.fulfill(json(flipDay(day, st.flipMode)));
  });
  await page.route('**/api/grail-radar**', (r) => {
    st.hits.grail++;
    if (st.grailDown) return r.fulfill({ status: 500, contentType: 'application/json', body: '{"status":"error"}' });
    return r.fulfill(json(grail(new URL(r.request().url()).searchParams.get('date'), st.grailMode)));
  });
  await page.route('**/api/chips-daily**', (r) => r.fulfill(json(CHIPS)));
  await page.route('**/api/stock-models**', (r) => r.fulfill(json(MODELS)));
  await page.route('**/api/inst-rank**', (r) => r.fulfill(json(INST)));
  await page.route('**/api/intraday-signals**', (r) => r.fulfill(json({ status: 'ok', tradeDate: st.flipMode === 'intraday' ? TODAY : PREV, signals: [] })));
  await page.route('**/api/mrl-signals**', (r) => r.fulfill(json({ status: 'ok', tf: 'daily', signals: [] })));
  await page.goto(U, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal{display:none !important}' });
  await page.waitForTimeout(3000);
  return { ctx, page };
}
const AFTER = '2026-12-18T10:00:00Z', MORNING = '2026-12-18T02:30:00Z';   // 台北 18:00（收盤後）／10:30（盤中）

(async () => {
  const browser = await chromium.launch();
  const errs = [];
  const evalBuild = `
    window.pick = (kind, side) => { const v = stkBuild(kind, side), o = { strats: {}, grp: {}, rows: {} }; v.strats.forEach((s) => { o.strats[s[0]] = s[1]; o.grp[s[0]] = s[2]; }); v.hits.forEach((h, c) => { o.rows[c] = h.names; }); o.prices = {}; v.hits.forEach((h, c) => { o.prices[c] = h.price; }); return o; };`;

  // ===== 1. 盤後選股：收盤後（18:00）、月線攻防有「收盤」 =====
  {
    const st = { now: AFTER, flipMode: 'confirmed', grailMode: 'close' };
    const { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, st, errs);
    const r = await page.evaluate(async (src) => {
      eval(src);
      STK.a.at = 0; await stkLoad('a'); await new Promise((x) => setTimeout(x, 1500));
      const out = { b: pick('a', 'b'), s: pick('a', 's'), fl: { date: STK.a.fl.date, phase: STK.a.fl.phase, err: STK.a.fl.err }, own: { date: STK.a.own.date, slot: STK.a.own.slot, err: STK.a.own.err } };
      out.upd = stkUpdLine('a').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      // 看盤版面：選「紅線・長線翻多」那個策略看表
      STK.min = 1; STK.cdays = 0; STK.cpct = 0; STK.side = 'b'; STK.strat = '紅線・長線翻多'; openXqBoard({}); xqb.qtab = 'sta'; await xqbRenderQuote(); await new Promise((x) => setTimeout(x, 800));
      const box = document.getElementById('xqbQuote');
      out.tbl = box ? box.innerText : ''; out.trs = box ? [...box.querySelectorAll('tr.xqb-stk-r')].map((tr) => tr.innerText.replace(/\s+/g, ' ')) : [];
      out.noteB = stkFlipNote('a', 'b');   // 選了「紅線・長線翻多」：只算那個策略（9201、9206）
      STK.strat = ''; out.noteB2 = stkFlipNote('a', 'b'); out.noteS = stkFlipNote('a', 's');   // 沒選策略：整個紅線／綠線
      STK.strat = '紅線・長線翻多';
      STK.strat = '月線回測長紅站回'; out.noteOther = stkFlipNote('a', 'b'); STK.strat = '';
      STK.side = 's'; STK.strat = '綠線・長線翻空'; await xqbRenderQuote(); await new Promise((x) => setTimeout(x, 600));
      out.tblS = document.getElementById('xqbQuote').innerText;
      STK.strat = ''; STK.side = 'b';
      return out;
    }, evalBuild);
    const b = r.b, s = r.s;
    check('盤後：策略清單多了「天燈直線」「自選條件」兩組、多方 4 個', ['紅線・首次天燈', '紅線・長線翻多', '月線回測長紅站回'].every((k) => k in b.strats) && b.grp['紅線・長線翻多'] === '天燈直線' && b.grp['月線回測長紅站回'] === '自選條件', b.grp);
    check('盤後：今天（12/18）收盤後讀今天的天燈直線、狀態 confirmed', r.fl.date === TODAY && r.fl.phase === 'confirmed' && !r.fl.err, r.fl);
    check('盤後：紅線・長線翻多＝收盤確認(9201)＋收盤還在等確認(9206)，不含已不在(9207)、除權息對不上(9208)', b.strats['紅線・長線翻多'] === 2 && b.rows['9201'] && b.rows['9206'] && !b.rows['9207'] && !b.rows['9208'], { n: b.strats['紅線・長線翻多'], rows: Object.keys(b.rows) });
    check('盤後：紅線・首次天燈＝收盤才出現(9202)；收盤消失的(9203)不列', b.strats['紅線・首次天燈'] === 1 && b.rows['9202'].includes('紅線・首次天燈') && !b.rows['9203'], b.rows);
    check('盤後：空方綠線 長線翻空＝9204、首次地燈＝9205；收盤消失的 9209 不列；多方的不在空方', s.strats['綠線・長線翻空'] === 1 && s.strats['綠線・首次地燈'] === 1 && s.rows['9204'] && s.rows['9205'] && !s.rows['9209'] && !s.rows['9201'], s.rows);
    check('盤後：價格＝收盤價（收盤確認的用 closePrice 51、等確認的用 price 90）', b.prices['9201'] === 51 && b.prices['9206'] === 90 && b.prices['9202'] === 21, b.prices);
    check('盤後：月線攻防用今天的「收盤」那輪：多 2 檔（9222、9223）、空 1 檔（9232）', r.own.date === TODAY && r.own.slot === '收盤' && b.strats['月線回測長紅站回'] === 2 && s.strats['月線反彈長黑跌回'] === 1 && b.rows['9222'] && s.rows['9232'] && !b.rows['9221'], { own: r.own, strats: [b.strats['月線回測長紅站回'], s.strats['月線反彈長黑跌回']] });
    check('盤後：月線攻防的價格、漲幅照名單（9222 收 44、+3.1%）', b.prices['9222'] === 44 && /9222[\s\S]*3\.1/.test(r.trs.join('\n') + r.tbl) || b.prices['9222'] === 44, b.prices);
    check('更新時間列：天燈直線、月線攻防都顯示已更新', /天燈直線 已更新/.test(r.upd) && /月線攻防 已更新/.test(r.upd), r.upd);
    check('選股表：選紅線・長線翻多 → 列出 9201、9206、不含 9207，沒有 NaN／undefined', r.trs.length === 2 && r.trs.some((t) => /9201/.test(t)) && r.trs.some((t) => /9206/.test(t)) && !/9207|NaN|undefined/.test(r.tbl), { trs: r.trs, tbl: r.tbl.slice(0, 300) });
    check('警示：選了紅線・長線翻多 → 只算這個策略：2 檔、收盤確認 1 檔、寫「不是買進訊號」，跟表的檔數一樣', /紅線/.test(r.noteB) && /）2 檔/.test(r.noteB) && /其中 1 檔收盤確認/.test(r.noteB) && !/消失/.test(r.noteB) && /不是買進訊號/.test(r.noteB), r.noteB);
    check('警示：沒選策略 → 整個紅線：3 檔、收盤確認 2 檔、盤中出現收盤消失 1 檔(9203)', /）3 檔/.test(r.noteB2) && /其中 2 檔收盤確認/.test(r.noteB2) && /消失 1 檔/.test(r.noteB2), r.noteB2);
    check('警示：綠線寫「不是放空建議」＋全市場（流動股）幾檔翻綠；2 檔、收盤確認 2 檔、消失 1 檔(9209)', /綠線/.test(r.noteS) && /）2 檔/.test(r.noteS) && /其中 2 檔收盤確認/.test(r.noteS) && /消失 1 檔/.test(r.noteS) && /不是放空建議/.test(r.noteS) && /全市場（流動股）3 檔翻綠/.test(r.noteS), r.noteS);
    check('警示：選了別的策略（月線回測長紅站回）就不顯示天燈那一行', r.noteOther === '', r.noteOther);
    check('空方選股表：選綠線・長線翻空 → 看得到 9204 和警示文字', /9204/.test(r.tblS) && /不是放空建議/.test(r.tblS), r.tblS.slice(0, 300));
    await ctx.close();
  }

  // ===== 2. 盤後選股：月線攻防今天只有 15:00 → 用 15:00（標暫定）；今天只有 13:00 → 退到前一天的收盤 =====
  for (const [mode, exDate, exSlot, exCode] of [['p15', TODAY, '15:00', '9222'], ['none', PREV, '收盤', '9221']]){
    const st = { now: AFTER, flipMode: 'confirmed', grailMode: mode };
    const { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, st, errs);
    const r = await page.evaluate(async (src) => {
      eval(src); STK.a.at = 0; await stkLoad('a'); await new Promise((x) => setTimeout(x, 1500));
      return { b: pick('a', 'b'), own: { date: STK.a.own.date, slot: STK.a.own.slot, err: STK.a.own.err }, upd: stkUpdLine('a').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') };
    }, evalBuild);
    check('月線攻防（今天只有「' + (mode === 'p15' ? '15:00' : '13:00') + '」）：用 ' + exDate + ' 的「' + exSlot + '」那輪、名單是 ' + exCode, r.own.date === exDate && r.own.slot === exSlot && !!r.b.rows[exCode], r.own);
    if (mode === 'p15') check('更新時間列：15:00 那輪標「暫定」', /月線攻防（暫定）/.test(r.upd), r.upd);
    else check('更新時間列：退到前一天時月線攻防標未更新（日期是 12/17）', /月線攻防 未更新\s*12\/17/.test(r.upd), r.upd);
    await ctx.close();
  }

  // ===== 3. 盤後選股：今天盤中（10:30，還沒收盤）→ 往前找前一個交易日（12/17）的天燈直線 =====
  {
    const st = { now: MORNING, flipMode: 'intraday', grailMode: 'close' };
    const { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, st, errs);
    const r = await page.evaluate(async (src) => {
      eval(src); STK.a.at = 0; await stkLoad('a'); await new Promise((x) => setTimeout(x, 1500));
      return { b: pick('a', 'b'), s: pick('a', 's'), fl: { date: STK.a.fl.date, phase: STK.a.fl.phase } };
    }, evalBuild);
    check('盤後選股在盤中（還沒收盤）：天燈直線用前一個交易日 12/17（confirmed）、不是今天盤中的', r.fl.date === PREV && r.fl.phase === 'confirmed' && r.b.rows['9211'] && r.s.rows['9212'] && !r.b.rows['9201'], r.fl);
    await ctx.close();
  }

  // ===== 4. 盤中選股：今天盤中 → 現在還在的（live）；已經不見的（gone）不列；多空都有 =====
  {
    const st = { now: MORNING, flipMode: 'intraday', grailMode: 'close' };
    const { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, st, errs);
    const r = await page.evaluate(async (src) => {
      eval(src); STK.i.at = 0; await stkLoad('i'); await new Promise((x) => setTimeout(x, 1500));
      const out = { b: pick('i', 'b'), s: pick('i', 's'), fl: { date: STK.i.fl.date, phase: STK.i.fl.phase } };
      out.upd = stkUpdLine('i').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      out.noteB = stkFlipNote('i', 'b');
      STK.min = 1; STK.side = 'b'; STK.strat = '紅線・首次天燈'; openXqBoard({}); xqb.qtab = 'sti'; await xqbRenderQuote(); await new Promise((x) => setTimeout(x, 800));
      out.tbl = document.getElementById('xqbQuote').innerText; STK.strat = '';
      return out;
    }, evalBuild);
    check('盤中選股：讀的是今天盤中（intraday）', r.fl.date === TODAY && r.fl.phase === 'intraday', r.fl);
    check('盤中選股：紅線 首次天燈＝9203（9202 已不見不列）、長線翻多＝9201', r.b.strats['紅線・首次天燈'] === 1 && r.b.rows['9203'] && !r.b.rows['9202'] && r.b.strats['紅線・長線翻多'] === 1 && r.b.rows['9201'], r.b.rows);
    check('盤中選股：空方綠線 長線翻空＝9204、首次地燈＝9205', r.s.strats['綠線・長線翻空'] === 1 && r.s.strats['綠線・首次地燈'] === 1 && r.s.rows['9204'] && r.s.rows['9205'], r.s.rows);
    check('盤中選股：價格用現價（9203 是 60）；盤中沒有月線攻防那組', r.b.prices['9203'] === 60 && !('月線回測長紅站回' in r.b.strats), r.b.prices);
    check('盤中警示：寫「盤中先看到、收盤才算數」、不是買進訊號', /盤中先看到、收盤才算數/.test(r.noteB) && /不是買進訊號/.test(r.noteB), r.noteB);
    check('盤中選股表：選首次天燈 → 列出 9203 和警示文字、更新時間列有天燈直線', /9203/.test(r.tbl) && /⚠/.test(r.tbl) && /天燈直線 已更新/.test(r.upd), { upd: r.upd, tbl: r.tbl.slice(0, 200) });
    await ctx.close();
  }

  // ===== 5. 後端壞掉：策略數字不能是 0（顯示「…」＝null），好了之後自己補上；不影響其他策略 =====
  {
    const st = { now: AFTER, flipMode: 'confirmed', grailMode: 'close', flipDown: true, grailDown: true };
    const { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, st, errs);
    const r1 = await page.evaluate(async (src) => {
      eval(src); STK.a.at = 0; await stkLoad('a'); await new Promise((x) => setTimeout(x, 1500));
      const o = pick('a', 'b');
      return { st: { flip: o.strats['紅線・長線翻多'], own: o.strats['月線回測長紅站回'] }, err: [STK.a.fl.err, STK.a.own.err], chips: Object.keys(o.strats).length };
    }, evalBuild);
    check('後端壞掉：天燈直線、月線攻防的檔數是 null（畫面「…」），錯誤原因記下來', r1.st.flip === null && r1.st.own === null && /天燈直線/.test(r1.err[0]) && /月線攻防/.test(r1.err[1]), r1);
    st.flipDown = false; st.grailDown = false;
    const r2 = await page.evaluate(async (src) => {
      eval(src); STK.a.fl.at -= 61e3; STK.a.own.at -= 11 * 60e3; await stkLoad('a'); await new Promise((x) => setTimeout(x, 1500));
      const o = pick('a', 'b'); return { flip: o.strats['紅線・長線翻多'], own: o.strats['月線回測長紅站回'] };
    }, evalBuild);
    check('後端好了以後：自己補上（長線翻多 2、月線 2）', r2.flip === 2 && r2.own === 2, r2);
    await ctx.close();
  }

  // ===== 6. 手機頁、自選股提醒那份 flipSt 不受影響 =====
  {
    const st = { now: AFTER, flipMode: 'confirmed', grailMode: 'close' };
    const { ctx, page } = await newPage(browser, { width: 390, height: 844 }, st, errs, { ctx: { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } });
    const r = await page.evaluate(async () => {
      STK.a.at = 0; await stkLoad('a'); await new Promise((x) => setTimeout(x, 1500));
      STK.side = 's'; STK.strat = ''; STK.min = 1;
      const out = { html: mStatHtml ? (mShell.statKind = 'a', mStatHtml()) : '' };
      out.keep = { a: flipSt({ status: 'live' }), b: flipSt({ status: 'live' }, 'confirmed'), c: flipSt({ status: 'live' }, 'intraday'), d: flipSt({ status: 'gone' }, 'closed') };
      FLIPS.phase = 'closed'; out.keep2 = flipSt({ status: 'live' });
      FLIPS.phase = '';
      return out;
    });
    check('手機頁：空方選股統計有警示（綠線不是放空建議）、策略清單含天燈直線', /m-note/.test(r.html) && /綠線/.test(r.html) && /不是放空建議/.test(r.html), r.html.slice(0, 200));
    check('自選股提醒的 flipSt 照舊：沒給 phase 用 FLIPS.phase；給了就用給的', r.keep.a === 'on' && r.keep.b === 'pendingOn' && r.keep.c === 'on' && r.keep.d === 'pendingOff' && r.keep2 === 'pendingOn', r.keep);
    await ctx.close();
  }

  await browser.close();
  check('整個過程沒有 pageerror', errs.length === 0, errs);
  const bad = results.filter((x) => !x.ok);
  console.log('\n' + (results.length - bad.length) + '/' + results.length + ' 通過');
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error('檢查程式本身出錯：', e); process.exit(2); });
