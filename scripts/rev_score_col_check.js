// 股票清單「營收分數」欄的本機檢查（2026-12-20）。
// 使用者（語音）：看盤版面清單裡「散戶買賣差」的右邊再加一欄「營收分數」（營收卡那個滿分 5 的分數），點下去開那檔的營收卡；所有列股票的清單都要有。
// 做法：分數＝營收獵股那份全市場表（/api/revenue-hunt）的 revScore，跟營收卡同一個數字；不另外問後端。
// 檢查：看盤版面中間清單、左上自選股分頁（表頭、數字、顏色、排序大→小／小→大／回原本、沒資料排最後、指數列不給點）、點分數開營收卡
// （不選到那一檔、名單＝這張表現在的順序）、點別的格子照樣選股、細產業成分股表、訊號成分股表、後端沒有這個端點時不壞也不狂問。
// 載入 src/index.js 產生的首頁，用 Playwright 當成正式站打開；所有 /api/** 預設回 {}，代號 9101～ 是編的。
// 跑法：node build/assemble.js && node scripts/rev_score_col_check.js      （要有 Playwright＋Chromium）
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const U = 'https://tw-groups.judystock.workers.dev/';
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 編的營收獵股表（欄位照 /api/revenue-hunt 的 fields；這裡只放用得到的）
const FIELDS = ['code', 'name', 'group', 'revScore', 'yoy'];
const HUNT = { status: 'ok', fields: FIELDS, rows: [['9101', '測一', '甲', 4.5, 30], ['9102', '測二', '甲', 2.0, 5], ['9103', '測三', '乙', 3.2, 12], ['9104', '測四', '乙', null, null], ['9105', '測五', '丙', 5.0, 80], ['9106', '測六', '丙', 0.0, -20]], count: 6 };
const quotes = { 9101: { price: 10, changePercent: 1 }, 9102: { price: 20, changePercent: 5 }, 9103: { price: 30, changePercent: -2 }, 9104: { price: 40, changePercent: 3 }, 9105: { price: 50, changePercent: 0.5 }, 9106: { price: 60, changePercent: 9 } };
const mk = (code) => ({ code, addedAt: '2026-12-01' });
const seed = () => ({ groups: [{ id: 'g1', name: '自選', items: ['9101', '9102', '9103', '9104', '9105', '9106'].map(mk) }], settings: {} });
const lsFor = (data) => ({ watchData: JSON.stringify({ data, version: 0 }), watchSort: 'manual', watchView: 'live', watchActive: 'g1' });

async function newPage(browser, opt){
  opt = opt || {};
  const ctx = await browser.newContext({ viewport: { width: opt.vw || 1700, height: 900 }, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('__seeded')){ Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('__seeded', '1'); } } catch (_) {} }, opt.ls || {});
  await ctx.clock.install({ time: new Date('2026-12-17T10:30:00Z') });   // 固定時鐘（18:30 台北、盤後）
  const page = await ctx.newPage();
  const errs = [], hunt = { n: 0 };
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
  await page.route('**/api/revenue-hunt**', async (r) => { hunt.n += 1; if (opt.huntDelay) await new Promise((x) => setTimeout(x, opt.huntDelay)); if (opt.huntStatus) r.fulfill({ status: opt.huntStatus, contentType: 'application/json', body: '{}' }); else r.fulfill({ contentType: 'application/json', body: JSON.stringify(opt.huntBody || HUNT) }); });
  await page.goto(U, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal{display:none !important}' });
  await page.waitForFunction(() => typeof openXqBoard === 'function' && typeof rvsOf === 'function' && typeof wl === 'object', null, { timeout: 20000 });
  return { ctx, page, errs, hunt };
}
// 中間清單「自選股」那種清單後面還會接指數列（IDX_…）：只看編的代號 91xx 的個股列
const midRows = (page) => page.evaluate(() => [...document.querySelectorAll('#xqbRows .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode).filter((c) => /^91\d\d$/.test(c)));
const rvText = (page, box) => page.evaluate((b) => Object.fromEntries([...document.querySelectorAll(b + ' .xqb-row[data-xqb-code]')].filter((r) => /^91\d\d$/.test(r.dataset.xqbCode)).map((r) => [r.dataset.xqbCode, (r.querySelector('.xqb-rv') || {}).textContent || 'NOCELL'])), box);

(async () => {
  const browser = await chromium.launch();
  const allErrs = [];

  // ================= A. 看盤版面：中間清單＋左上自選股分頁 =================
  {
    const { ctx, page, errs, hunt } = await newPage(browser, { ls: lsFor(seed()) });
    await page.evaluate(async () => { openXqBoard({}); xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; xqb.wsort = null; xqb.list = 'mine'; xqb.lsort = null; await xqbRenderQuote(); xqbRenderList(); });
    await page.waitForSelector('#xqbRows .xqb-row[data-xqb-code]', { timeout: 10000 });
    await page.waitForFunction(() => document.querySelector('#xqbRows .xqb-row[data-xqb-code="9101"] .rvs-chip'), null, { timeout: 10000 });
    const head = await page.evaluate(() => [...document.querySelectorAll('#xqbRows .xqb-row.hd > span')].map((s) => s.textContent.replace(/[▲▼]/g, '').trim()));
    check('清單：表頭最後兩欄是「散戶買賣差、營收分數」（營收分數在散戶買賣差右邊）', same(head.slice(-2), ['散戶買賣差', '營收分數']), head);
    const grid = await page.evaluate(() => { const r = document.querySelector('#xqbRows .xqb-row.xqb-hfrow:not(.hd)'), h = document.querySelector('#xqbRows .xqb-row.hd'); return { cells: r.children.length, hcells: h.children.length, cols: getComputedStyle(r).gridTemplateColumns.split(' ').length }; });
    check('清單：表頭、每一列的格數都跟欄寬數一樣（不會錯位）', grid.cells === grid.hcells && grid.cells === grid.cols, grid);
    const t = await rvText(page, '#xqbRows');
    check('清單：每一檔顯示營收分數（一位小數；沒資料的是「—」）', same(t, { 9101: '4.5', 9102: '2.0', 9103: '3.2', 9104: '—', 9105: '5.0', 9106: '0.0' }), t);
    const cls = await page.evaluate(() => Object.fromEntries(['9101', '9102', '9103', '9105'].map((c) => [c, (document.querySelector('#xqbRows .xqb-row[data-xqb-code="' + c + '"] .rvs-chip') || {}).className || ''])));
    check('清單：≥4 分紅底（9101、9105）、<2.5 分灰字（9102）、中間的（9103）沒特別顏色', /rvs-hi/.test(cls[9101]) && /rvs-hi/.test(cls[9105]) && /rvs-lo/.test(cls[9102]) && !/rvs-(hi|lo)/.test(cls[9103]), cls);
    check('營收獵股的全市場表只抓了一次（清單、自選股分頁共用）', hunt.n === 1, hunt.n);

    // 指數列、期貨列：沒有分數、不給點
    const idx = await page.evaluate(() => ({ idx: xqbRvCell('IDX_TAIEX'), txf: xqbRvCell('IDX_TXF'), fut: xqbRvCell('FI2330*1') }));
    check('指數、股期列：顯示「—」、沒有可點的屬性', ['idx', 'txf', 'fut'].every((k) => /—/.test(idx[k]) && !/data-rv-cell/.test(idx[k])), idx);
    // 營收獵股那張表裡沒有的代號（ETF、特別股、六碼）：顯示「—」、不給點（點了也沒營收可看，還會白問後端一次）；在表裡但分數是空的（9104）：還是可以點開營收卡
    const nh = await page.evaluate(() => ({ etf: xqbRvCell('0050'), pref: xqbRvCell('2881A'), six: xqbRvCell('00878'), nul: xqbRvCell('9104'), ok: xqbRvCell('9101') }));
    check('不在營收獵股表裡的代號（0050、2881A、00878）：「—」且不給點；表裡有但分數空白的 9104 還是可以點', ['etf', 'pref', 'six'].every((k) => /—/.test(nh[k]) && !/data-rv-cell/.test(nh[k])) && /data-rv-cell="9104"/.test(nh.nul) && /data-rv-cell="9101"/.test(nh.ok), nh);

    // 排序：大→小、小→大、回原本；沒資料的排最後
    const sortBy = async (sel) => { await page.click(sel); await page.waitForTimeout(150); };
    await sortBy('#xqbRows .xqb-row.hd [data-xqb-lsort="rv"]');
    const s1 = await midRows(page);
    check('清單：點「營收分數」表頭第一下 → 大到小，沒資料的排最後', same(s1, ['9105', '9101', '9103', '9102', '9106', '9104']), s1);
    await sortBy('#xqbRows .xqb-row.hd [data-xqb-lsort="rv"]');
    const s2 = await midRows(page);
    check('清單：第二下 → 小到大，沒資料的還是排最後', same(s2, ['9106', '9102', '9103', '9101', '9105', '9104']), s2);
    await sortBy('#xqbRows .xqb-row.hd [data-xqb-lsort="rv"]');
    const s3 = await midRows(page);
    check('清單：第三下 → 回原本的排法', same(s3, ['9101', '9102', '9103', '9104', '9105', '9106']), s3);

    // 點分數 → 開營收卡；不選到那一檔；名單＝這張表現在的順序
    await sortBy('#xqbRows .xqb-row.hd [data-xqb-lsort="rv"]');   // 大→小
    const paneBefore = await page.evaluate(() => (xqb.panes[xqb.active] || {}).code || '');
    await page.click('#xqbRows .xqb-row[data-xqb-code="9103"] .xqb-rv');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 });
    const rc = await page.evaluate(() => ({ code: rcState.code, list: rcState.list.map((x) => x.code), names: rcState.list.map((x) => x.name).filter(Boolean).length, idx: rcState.idx, pane: (xqb.panes[xqb.active] || {}).code || '' }));
    check('點 9103 的營收分數 → 開 9103 的營收卡', rc.code === '9103', rc);
    check('營收卡的名單＝這張清單現在的順序（大→小：9105、9101、9103、…），可以 ← → 翻', same(rc.list, ['9105', '9101', '9103', '9102', '9106', '9104']) && rc.idx === 2, rc);
    check('點分數不會同時選到那一檔（左邊格子的股票沒換）', rc.pane === paneBefore, { paneBefore, pane: rc.pane });
    const z = await page.evaluate(() => { const m = document.getElementById('rcModal'), b = document.getElementById('xqBoard'); return { rc: +getComputedStyle(m).zIndex, board: +getComputedStyle(b).zIndex, open: document.body.classList.contains('xqb-open') }; });
    check('營收卡蓋在看盤版面上面', z.rc > z.board, z);
    await page.evaluate(() => { document.getElementById('rcModal').hidden = true; });

    // 點別的格子：照樣選那一檔（沒有被營收分數的處理吃掉）
    await page.click('#xqbRows .xqb-row[data-xqb-code="9106"] > span:nth-child(2)');
    await page.waitForTimeout(250);
    const sel = await page.evaluate(() => ({ pane: (xqb.panes[xqb.active] || {}).code || '', rcHidden: document.getElementById('rcModal').hidden }));
    check('點名稱那格 → 照樣選那一檔（9106），不開營收卡', sel.pane === '9106' && sel.rcHidden, sel);

    // 左上自選股分頁
    await page.evaluate(async () => { xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; xqb.wsort = null; await xqbRenderQuote(); });
    await page.waitForSelector('#xqbQuote .xqb-row[data-xqb-code]', { timeout: 10000 });
    const wt = await rvText(page, '#xqbQuote');
    check('自選股分頁：也有營收分數欄、數字一樣', same(wt, { 9101: '4.5', 9102: '2.0', 9103: '3.2', 9104: '—', 9105: '5.0', 9106: '0.0' }), wt);
    const whead = await page.evaluate(() => [...document.querySelectorAll('#xqbQuote .xqb-row.hd > span')].map((s) => s.textContent.replace(/[▲▼]/g, '').trim()).slice(-2));
    check('自選股分頁：表頭最後兩欄是「散戶買賣差、營收分數」', same(whead, ['散戶買賣差', '營收分數']), whead);
    await page.click('#xqbQuote .xqb-row.hd [data-xqb-wsort="rv"]');
    await page.waitForTimeout(250);
    const ws = await page.evaluate(() => [...document.querySelectorAll('#xqbQuote .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode).filter((c) => /^91\d\d$/.test(c)));
    check('自選股分頁：點表頭 → 營收分數大到小，沒資料的最後', same(ws, ['9105', '9101', '9103', '9102', '9106', '9104']), ws);
    await page.click('#xqbQuote .xqb-row[data-xqb-code="9102"] .xqb-rv');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden && rcState.code === '9102', null, { timeout: 5000 });
    const wrc = await page.evaluate(() => rcState.list.map((x) => x.code));
    check('自選股分頁：點 9102 的營收分數 → 開營收卡，名單是這一組的順序', same(wrc, ['9105', '9101', '9103', '9102', '9106', '9104']), wrc);
    allErrs.push(...errs); await ctx.close();
  }

  // ================= B. 細產業成分股表、訊號成分股表（直接呼叫畫表函式）=================
  {
    const { ctx, page, errs } = await newPage(browser, { ls: lsFor(seed()) });
    await page.evaluate(async () => { await rhLoad(true); });
    const h = await page.evaluate(() => {
      icp.chain = { names: { 9101: '測一', 9102: '測二', 9103: '測三', 9104: '測四', 9105: '測五' }, groups: [], industries: [], codes: [] };
      icp.q = { 9101: { name: '測一', price: 10, chg: 1, value: 5 }, 9102: { name: '測二', price: 20, chg: 2, value: 4 }, 9103: { name: '測三', price: 30, chg: -1, value: 3 }, 9104: { name: '測四', price: 40, chg: 0, value: 2 }, 9105: { name: '測五', price: 50, chg: 3, value: 1 } };
      const g = { codes: ['9101', '9102', '9103', '9104', '9105'], lv: 'node', name: 'X' };
      icp.msort = { k: 'rv', asc: false };
      const html = icpMembersHtml(g, 0, null);
      const d = document.createElement('div'); d.innerHTML = html;
      const heads = [...d.querySelectorAll('thead th')].map((x) => x.textContent.replace(/[▲▼⇅]/g, '').trim());
      const order = [...d.querySelectorAll('tbody tr')].map((r) => r.dataset.code);
      const cells = [...d.querySelectorAll('tbody tr')].map((r) => { const c = r.querySelector('td.rvs-td'); return c ? c.textContent + (c.dataset.rvCell ? '' : '(不能點)') : 'NOCELL'; });
      const tds = d.querySelector('tbody tr').children.length, ths = d.querySelectorAll('thead th').length;
      icp.msort = { k: 'rv', asc: true };
      const d2 = document.createElement('div'); d2.innerHTML = icpMembersHtml(g, 0, null);
      const order2 = [...d2.querySelectorAll('tbody tr')].map((r) => r.dataset.code);
      icp.msort = { k: 'val', asc: false };
      return { heads, order, cells, tds, ths, order2 };
    });
    check('細產業成分股表：表頭最後是「散戶買賣差、營收分數」，每列格數跟表頭一樣', same(h.heads.slice(-2), ['散戶買賣差', '營收分數']) && h.tds === h.ths, h);
    check('細產業成分股表：營收分數大→小排（9105、9101、9103、9102、沒資料 9104 最後）、小→大（9102、9103、9101、9105、9104 最後）', same(h.order, ['9105', '9101', '9103', '9102', '9104']) && same(h.order2, ['9102', '9103', '9101', '9105', '9104']), h);
    check('細產業成分股表：每格顯示分數（沒資料是「—」），可以點', same(h.cells, ['5.0', '4.5', '3.2', '2.0', '—']), h.cells);
    const sg = await page.evaluate(() => {
      const html = xqSigMembersHtml({ g: { codes: ['9101', '9102', '9104'] } });
      const d = document.createElement('div'); d.innerHTML = html;
      const heads = [...d.querySelectorAll('thead th')].map((x) => x.textContent.trim());
      const row = d.querySelector('tbody tr'), cell = row.querySelector('td.rvs-td');
      return { heads, cell: cell ? cell.textContent : null, click: cell ? cell.dataset.rvCell : null, tds: row.children.length, ths: heads.length };
    });
    check('訊號成分股表：「散戶買賣差」右邊有「營收分數」、再右邊才是「均線分數」，格數對得上', same(sg.heads.slice(-3), ['散戶買賣差', '營收分數', '均線分數']) && sg.tds === sg.ths, sg);
    check('訊號成分股表：分數格可以點（data-rv-cell）', !!sg.click && sg.cell !== null, sg);
    // 在成分股表裡點分數 → 只開營收卡（不去開 K 線）
    await page.evaluate(() => { const d = document.createElement('div'); d.id = 'rvsTest'; d.innerHTML = icpMembersHtml({ codes: ['9101', '9102'], lv: 'node', name: 'X' }, 0, null); d.addEventListener('click', () => { window.__bubbled = true; }); document.body.appendChild(d); window.__bubbled = false; });
    await page.evaluate(() => document.querySelector('#rvsTest tr[data-code="9102"] td.rvs-td').click());
    await page.waitForTimeout(200);
    const cl = await page.evaluate(() => ({ code: rcState.code, hidden: document.getElementById('rcModal').hidden, bubbled: window.__bubbled }));
    check('成分股表點分數 → 開 9102 的營收卡、不再往上傳（不會同時開 K 線）', cl.code === '9102' && !cl.hidden && !cl.bubbled, cl);
    allErrs.push(...errs); await ctx.close();
  }

  // ================= B2. 動能視窗四張表、盤中／盤後選股統計表（用編的資料直接叫畫表函式）=================
  {
    const { ctx, page, errs } = await newPage(browser, { ls: lsFor(seed()) });
    await page.evaluate(async () => { await rhLoad(true); });
    const dyn = await page.evaluate(() => {
      const parse = (html) => { const d = document.createElement('div'); d.innerHTML = html; const heads = [...d.querySelectorAll('thead th')].map((x) => x.textContent.replace(/[▲▼⇅]/g, '').trim()); const rows = [...d.querySelectorAll('tbody tr')]; return { heads, order: rows.map((r) => r.dataset.code || (r.textContent.match(/91\d\d/) || [''])[0]), tds: rows.length ? rows[0].children.length : -1, ths: heads.length, cells: rows.map((r) => { const c = r.querySelector('td.rvs-td'); return c ? c.textContent : 'NOCELL'; }) }; };
      const base = (c, i) => ({ code: c, name: '測' + c, group: '甲', px: 10 + i, close: 10 + i, chg: 1, chgNow: 1, score: 8, val5: 3, val: 3, hiNow: 12, gainNow: 20, dist: -5, wtd: 1, mtd: 2, qtd: 3, ytd: 4, mom: 5, f: 1, t: 1, f5: 1, t5: 1, fs: 1, ts: 1, dNow: 5, dBase: 4, valNow: 3, dDays: () => 2, wDays: () => 2 });
      const codes = ['9102', '9101', '9105', '9104', '9103'];
      const list = codes.map(base);
      const out = {};
      window.trendModel = () => ({ wait: '', date: '2026-12-17', live: false, rows: list });
      dynState.sort.hot = { k: 'rv', asc: false }; out.hot = parse(dynHotHtml());
      window.dynMomData = () => ({ status: 'ok', date: '2026-12-17', rows: list, almost: [], cuts: {}, universe: 5 });
      dynState.sort.rank = { k: 'rv', asc: true }; out.rank = parse(dynRankHtml());
      window.pulseModel = () => ({ d: { date: '2026-12-17' }, live: false, sameWeek: false, gmom: new Map(), MIN: 5, priced: 5, day: { strong: list, weak: [] }, week: { strong: list, weak: [] } });
      dynState.side = 'strong'; dynState.sort.day = { k: 'rv', asc: false }; out.day = parse(dynPulseHtml('day'));
      window.pulseData = () => ({ status: 'ok', date: '2026-12-17', inst: { date: '2026-12-17', lists: { priceVolHigh: list } } });
      dynState.inst = 'priceVolHigh'; dynState.sort.inst = { k: 'rv', asc: false }; out.inst = parse(dynInstHtml());
      return out;
    });
    const dynOk = (k) => dyn[k].heads[dyn[k].heads.length - 1] === '營收分數' && dyn[k].tds === dyn[k].ths;
    check('動能視窗四張表（240日新高、動能排行、日動能、法人動能）：最右邊有「營收分數」、每列格數跟表頭一樣', ['hot', 'rank', 'day', 'inst'].every(dynOk), Object.fromEntries(['hot', 'rank', 'day', 'inst'].map((k) => [k, { heads: dyn[k].heads.slice(-2), tds: dyn[k].tds, ths: dyn[k].ths }])));
    check('動能視窗：營收分數排序（大→小 9105、9101、9103、9102、沒資料 9104 最後；小→大 排行表）', same(dyn.hot.order, ['9105', '9101', '9103', '9102', '9104']) && same(dyn.rank.order, ['9102', '9103', '9101', '9105', '9104']) && same(dyn.inst.order.length, 5), { hot: dyn.hot.order, rank: dyn.rank.order });
    check('動能視窗：每格顯示分數（9105＝5.0、9104＝「—」）', dyn.hot.cells[0] === '5.0' && dyn.hot.cells[4] === '—', dyn.hot.cells);
    const stk = await page.evaluate(async () => {
      openXqBoard({}); xqb.qtab = 'sti';
      window.stkLoad = () => {};
      const mk = (c, i) => ({ code: c, name: '測' + c, price: 10 + i, pct: 1, names: ['甲策略'], week: '' });
      window.stkBuild = () => ({ hits: new Map(['9102', '9101', '9105', '9104', '9103'].map((c, i) => [c, mk(c, i)])), strats: [['甲策略', 5, '', 5]], nMin: 5, dayUsed: '' });
      STK.i.rows = []; STK.i.date = '2026-12-17'; STK.min = 1; STK.strat = ''; STK.sortK = 'rv'; STK.sortAsc = false; STK.side = 'b';
      const box = document.createElement('div'); box.id = 'stkBox'; document.body.appendChild(box);
      xqbRenderStkTab(box, 'i');
      const heads = [...box.querySelectorAll('thead th')].map((x) => x.textContent.replace(/[▲▼]/g, '').trim());
      const rows = [...box.querySelectorAll('tbody tr')];
      const order = rows.map((r) => r.dataset.xqbCode);
      const cells = rows.map((r) => { const c = r.querySelector('td.rvs-td'); return c ? c.textContent + (c.dataset.rvCell ? '' : '(不能點)') : 'NOCELL'; });
      const i = heads.indexOf('營收分數');
      STK.sortAsc = true; box._stkHtml = ''; xqbRenderStkTab(box, 'i');
      const order2 = [...box.querySelectorAll('tbody tr')].map((r) => r.dataset.xqbCode);
      return { heads, order, order2, cells, i, left: heads[i - 1], right: heads[i + 1], tds: rows[0].children.length, ths: heads.length };
    });
    check('選股統計表：「散戶」右邊有「營收分數」、再右邊是「大戶力」，每列格數跟表頭一樣', stk.left === '散戶' && stk.right === '大戶力' && stk.tds === stk.ths, stk);
    check('選股統計表：營收分數大→小（9105、9101、9103、9102、沒資料 9104 最後）、小→大（9102、9103、9101、9105、9104 最後），格子可以點', same(stk.order, ['9105', '9101', '9103', '9102', '9104']) && same(stk.order2, ['9102', '9103', '9101', '9105', '9104']) && same(stk.cells, ['5.0', '4.5', '3.2', '2.0', '—']), stk);
    await page.evaluate(() => { document.querySelector('#stkBox tbody tr[data-xqb-code="9103"] td.rvs-td').click(); });
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 });
    const sc = await page.evaluate(() => ({ code: rcState.code, list: rcState.list.map((x) => x.code), names: rcState.list.filter((x) => x.name).length }));
    check('選股統計表點分數 → 開 9103 的營收卡，名單＝表的順序、每檔都有名字', sc.code === '9103' && same(sc.list, ['9102', '9103', '9101', '9105', '9104']) && sc.names === 5, sc);
    allErrs.push(...errs); await ctx.close();
  }

  // ================= D. 載入中只排一個重試、只重畫一次；釘選／另開的訊號視窗也看得到營收卡；拖完清單的 click 不開卡 =================
  {
    const { ctx, page, errs } = await newPage(browser, { ls: lsFor(seed()), huntDelay: 1500 });
    await page.evaluate(async () => {
      window.__rl = 0; const f0 = xqbRenderList; window.xqbRenderList = function(){ window.__rl += 1; return f0.apply(this, arguments); };
      openXqBoard({}); xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; xqb.list = 'mine'; xqb.lsort = null; await xqbRenderQuote();
    });
    for (let i = 0; i < 12; i++){ await page.evaluate(() => { xqbRenderList(); }); await page.waitForTimeout(80); }   // 載入中（1.5 秒）一直重畫清單，每次都會叫一下 rvsEnsure
    const mid = await page.evaluate(() => ({ rl: window.__rl, timer: !!rvsTimer }));
    await page.waitForFunction(() => document.querySelector('#xqbRows .xqb-row[data-xqb-code="9101"] .rvs-chip'), null, { timeout: 10000 });
    await page.waitForTimeout(4000);   // 舊寫法：等的時候每呼叫一次就排一個計時器，資料來了以後它們各自重畫一次
    const fin = await page.evaluate(() => window.__rl);
    check('載入中反覆重畫清單 → 資料來了以後最多多重畫 3 次（不會每個等待的計時器各畫一次）', fin - mid.rl <= 3, { during: mid.rl, after: fin, extra: fin - mid.rl });
    // 釘選／另開的訊號視窗（body 帶 signal-window-mode／sigtabs-window-mode）：營收卡要看得到
    const vis = await page.evaluate(() => {
      const out = {};
      ['signal-window-mode', 'sigtabs-window-mode'].forEach((cls) => { document.body.classList.add(cls); openRevChart('9101', '測一'); out[cls] = getComputedStyle(document.getElementById('rcModal')).display; document.getElementById('rcModal').hidden = true; document.body.classList.remove(cls); });
      return out;
    });
    check('釘選的盤中訊號視窗、另開的訊號分頁視窗：營收卡打開後看得到（不會被視窗模式的隱藏規則吃掉）', Object.values(vis).every((v) => v !== 'none'), vis);
    // 拖完清單的 click：不當成點分數
    await page.evaluate(async () => { xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; await xqbRenderQuote(); });
    await page.waitForSelector('#xqbQuote .xqb-row[data-xqb-code="9102"] .xqb-rv[data-rv-cell]', { timeout: 10000 });
    await page.evaluate(() => { xqb.wlDragAt = Date.now(); document.querySelector('#xqbQuote .xqb-row[data-xqb-code="9102"] .xqb-rv').click(); });
    await page.waitForTimeout(150);
    const dragged = await page.evaluate(() => document.getElementById('rcModal').hidden);
    await page.evaluate(() => { xqb.wlDragAt = 0; document.querySelector('#xqbQuote .xqb-row[data-xqb-code="9102"] .xqb-rv').click(); });
    await page.waitForTimeout(150);
    const normal = await page.evaluate(() => ({ hidden: document.getElementById('rcModal').hidden, code: rcState.code }));
    check('剛拖完清單（300ms 內）的 click 不開營收卡；平常點照樣開', dragged === true && normal.hidden === false && normal.code === '9102', { dragged, normal });
    allErrs.push(...errs); await ctx.close();
  }

  // ================= E. 營收卡標題旁的 K 線按鈕（1分／5分／日線）=================
  {
    const { ctx, page, errs } = await newPage(browser, { ls: lsFor(seed()) });
    await page.evaluate(async () => { await rhLoad(true); openRevChart('9101', '測一'); });
    await page.waitForSelector('#rcBody .rcc-head .rc-klb', { timeout: 8000 });
    const card = await page.evaluate(() => ({ labels: [...document.querySelectorAll('#rcBody .rcc-head .rc-klb')].map((b) => b.textContent), pri: [...document.querySelectorAll('#rcBody .rcc-head .rc-klb.pri')].map((b) => b.dataset.rcK), tfs: [...document.querySelectorAll('#rcBody .rcc-head .rc-klb')].map((b) => b.dataset.rcK) }));
    check('營收卡（卡片版）標題列有 K 線按鈕：1分、5分、日線，5分是內定（強調色）', same(card.labels, ['1分', '5分', '日線']) && same(card.tfs, ['m1', 'm5', 'daily']) && same(card.pri, ['m5']), card);
    await page.evaluate(() => { rcState.view = 'detail'; renderRevChart(); });
    const det = await page.evaluate(() => ({ labels: [...document.querySelectorAll('#rcKl .rc-klb')].map((b) => b.textContent), pri: [...document.querySelectorAll('#rcKl .rc-klb.pri')].map((b) => b.dataset.rcK), box: (() => { const k = document.getElementById('rcKl').getBoundingClientRect(), t = document.querySelector('#rcHead .rc-titles').getBoundingClientRect(), s = document.getElementById('rcScores').getBoundingClientRect(); return { kl: [Math.round(k.left), Math.round(k.right)], titleRight: Math.round(t.right), scoreLeft: Math.round(s.left) }; })() }));
    check('營收卡（詳細圖表版）：標題跟分數框中間的空白處有 K 線欄位（1分、5分、日線）', same(det.labels, ['1分', '5分', '日線']) && same(det.pri, ['m5']) && det.box.kl[0] >= det.box.titleRight - 1 && det.box.kl[1] <= det.box.scoreLeft + 1, det);
    // 看盤版面還沒開：點 5分 → 開看盤版面 1×1，這一檔、5 分 K，營收卡收起來
    await page.click('#rcKl [data-rc-k="m5"]');
    await page.waitForFunction(() => !document.getElementById('xqBoard').hidden, null, { timeout: 8000 });
    const k5 = await page.evaluate(() => ({ rcHidden: document.getElementById('rcModal').hidden, pane: Object.assign({}, xqb.panes[xqb.active]) }));
    check('點 5分（看盤版面沒開）→ 營收卡收起來、開這檔 9101 的 5 分 K', k5.rcHidden && k5.pane.code === '9101' && k5.pane.tf === 'm5', k5);
    // 看盤版面開著：點日線／1分 → 換選中那一格、指定週期（xqbQuickOpen 不收週期，要走 xqbSetPane）
    await page.evaluate(() => openRevChart('9103', '測三'));
    await page.waitForSelector('#rcBody .rcc-head [data-rc-k="daily"]', { timeout: 8000 });
    await page.click('#rcBody .rcc-head [data-rc-k="daily"]');
    await page.waitForTimeout(400);
    const kd = await page.evaluate(() => ({ rcHidden: document.getElementById('rcModal').hidden, pane: Object.assign({}, xqb.panes[xqb.active]) }));
    check('點日線（看盤版面開著）→ 選中那格換成 9103、日線', kd.rcHidden && kd.pane.code === '9103' && kd.pane.tf === 'daily', kd);
    await page.evaluate(() => openRevChart('9105', '測五'));
    await page.waitForSelector('#rcBody .rcc-head [data-rc-k="m1"]', { timeout: 8000 });
    await page.click('#rcBody .rcc-head [data-rc-k="m1"]');
    await page.waitForTimeout(400);
    const k1 = await page.evaluate(() => ({ rcHidden: document.getElementById('rcModal').hidden, pane: Object.assign({}, xqb.panes[xqb.active]) }));
    check('點 1分（看盤版面開著）→ 選中那格換成 9105、1 分 K', k1.rcHidden && k1.pane.code === '9105' && k1.pane.tf === 'm1', k1);
    // 指數／期貨：沒有營收卡的資料，也不放 K 線按鈕
    await page.evaluate(() => openRevChart('IDX_TAIEX', '加權指數'));
    const idxBtn = await page.evaluate(() => document.querySelectorAll('#rcModal .rc-klb').length);
    check('指數（沒有月營收）的營收卡沒有 K 線按鈕', idxBtn === 0, idxBtn);
    allErrs.push(...errs); await ctx.close();
  }

  // ================= F. 營收獵股表頭點一下排序（大到小、再點小到大）=================
  {
    const F = ['code', 'name', 'group', 'ym', 'revYi', 'yoy', 'y1', 'y2', 'y3', 'streak', 'cumYoy', 'om', 'omLY', 'ma240Pct', 'score2', 'chip', 'revScore', 'val5'];
    const R = (code, o) => F.map((k) => (k === 'code' ? code : k === 'name' ? '測' + code : k === 'group' ? '甲' : k === 'ym' ? '2026-11' : k === 'val5' ? 1 : (o[k] === undefined ? null : o[k])));
    const BODY = { status: 'ok', latestYm: '2026-11', asOf: '2026-12-17T10:00:00', fields: F, rows: [
      R('9101', { revYi: 10, yoy: 30, y1: 10, y2: 20, y3: 30, streak: 5, cumYoy: 25, om: 12, omLY: 10, ma240Pct: 5, score2: 12, chip: 70, revScore: 4.5 }),
      R('9102', { revYi: 5, yoy: 5, y1: 1, y2: 2, y3: 3, streak: 1, cumYoy: 3, om: 5, omLY: 6, ma240Pct: -10, score2: 4, chip: 30, revScore: 2.0 }),
      R('9103', { revYi: 20, yoy: 12, y1: 15, y2: 15, y3: 15, streak: 3, cumYoy: 10, om: 20, omLY: 15, ma240Pct: 20, score2: 9, chip: 50, revScore: 3.2 }),
      R('9104', {}),
      R('9105', { revYi: 1, yoy: 80, y1: 70, y2: 80, y3: 90, streak: 8, cumYoy: 60, om: 8, omLY: 3, ma240Pct: -3, score2: 15, chip: 90, revScore: 5.0 })] };
    const DESC = { revYi: ['9103', '9101', '9102', '9105', '9104'], yoy: ['9105', '9101', '9103', '9102', '9104'], y3m: ['9105', '9101', '9103', '9102', '9104'], streak: ['9105', '9101', '9103', '9102', '9104'], cumYoy: ['9105', '9101', '9103', '9102', '9104'],
      om: ['9103', '9101', '9105', '9102', '9104'], ma240Pct: ['9103', '9101', '9105', '9102', '9104'], score2: ['9105', '9101', '9103', '9102', '9104'], chip: ['9105', '9101', '9103', '9102', '9104'], revScore: ['9105', '9101', '9103', '9102', '9104'] };
    const ASC = { revYi: ['9105', '9102', '9101', '9103', '9104'], y3m: ['9102', '9103', '9101', '9105', '9104'], om: ['9102', '9105', '9101', '9103', '9104'], revScore: ['9102', '9103', '9101', '9105', '9104'] };
    const { ctx, page, errs } = await newPage(browser, { ls: lsFor(seed()), huntBody: BODY });
    await page.evaluate(async () => { rvState.view = 'hunt'; await rhLoad(true); openRevenuePanel(); });
    await page.waitForSelector('#rhRes table.rh-table tbody tr', { timeout: 10000 });
    const order = () => page.evaluate(() => [...document.querySelectorAll('#rhRes tr[data-rh-code]')].map((r) => r.dataset.rhCode));
    const arrow = (k) => page.evaluate((kk) => { const th = document.querySelector('#rhRes th[data-rh-sort="' + kk + '"]'); return th ? (th.querySelector('small') || {}).textContent || '' : null; }, k);
    const ths = await page.evaluate(() => [...document.querySelectorAll('#rhRes th[data-rh-sort]')].map((t) => t.dataset.rhSort));
    check('營收獵股：營收(億)、年增、近 3 月年增、連續、累計、營益率、離年線、均線、籌碼、營收分數 10 個表頭都能點', same(ths, ['revYi', 'yoy', 'y3m', 'streak', 'cumYoy', 'om', 'ma240Pct', 'score2', 'chip', 'revScore']), ths);
    const d0 = await order();
    check('原本照營收分數大到小，表頭「營收分數」旁有 ▼', same(d0, DESC.revScore) && (await arrow('revScore')) === '▼', { d0, a: await arrow('revScore') });
    let bad = [];
    for (const k of ['revYi', 'yoy', 'y3m', 'streak', 'cumYoy', 'om', 'ma240Pct', 'score2', 'chip']){
      await page.evaluate((kk) => document.querySelector('#rhRes th[data-rh-sort="' + kk + '"]').click(), k);
      await page.waitForTimeout(120);
      const o = await order(), a = await arrow(k);
      if (!same(o, DESC[k]) || a !== '▼') bad.push({ k, dir: 'desc', o, a });
      if (ASC[k]){
        await page.evaluate((kk) => document.querySelector('#rhRes th[data-rh-sort="' + kk + '"]').click(), k);
        await page.waitForTimeout(120);
        const o2 = await order(), a2 = await arrow(k);
        if (!same(o2, ASC[k]) || a2 !== '▲') bad.push({ k, dir: 'asc', o: o2, a: a2 });
      }
    }
    check('每個表頭：第一下大到小（▼）、有資料的先、沒資料的 9104 最後；營收(億)、近 3 月年增、營益率再點一下變小到大（▲）、沒資料還是最後', bad.length === 0, bad);
    const clickRs = async () => { await page.evaluate(() => document.querySelector('#rhRes th[data-rh-sort="revScore"]').click()); await page.waitForTimeout(120); return order(); };
    const rs1 = await clickRs(), rs2 = await clickRs(), rs3 = await clickRs();
    check('營收分數：從別的欄位換過來第一下大到小；再點變小到大；再點變回大到小', same(rs1, DESC.revScore) && same(rs2, ASC.revScore) && same(rs3, DESC.revScore), { rs1, rs2, rs3 });
    const btn = await page.evaluate(() => [...document.querySelectorAll('#rhSec .rh-seg button.on[data-rh-sort]')].map((b) => b.textContent.trim()));
    check('上面那排排序按鈕：目前的排序有箭頭（營收分數 ▼）', same(btn, ['營收分數 ▼']), btn);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('rhState') || '{}'));
    check('排序跟方向記在這台（rhState.sort／asc）', saved.sort === 'revScore' && saved.asc === false, saved);
    // 卡片模式照目前排序翻
    await page.evaluate(() => document.querySelector('#rhRes th[data-rh-sort="om"]').click());
    await page.waitForTimeout(120);
    await page.evaluate(() => document.querySelector('[data-rh-cards]').click());
    await page.waitForTimeout(300);
    const cm = await page.evaluate(() => rcState.list.map((x) => x.code));
    check('卡片模式的名單照目前的排序（營益率大到小）', same(cm, DESC.om), cm);
    // 壞掉的記憶：不認得的排序欄位 → 預設；asc 不是布林 → 預設
    await page.evaluate(() => { localStorage.setItem('rhState', JSON.stringify({ sort: 'bogus', asc: 'x', f: {} })); });
    allErrs.push(...errs); await ctx.close();
    // 表頭點了，橫向捲動的位置不跳回最左邊
    const nar = await newPage(browser, { ls: lsFor(seed()), huntBody: BODY, vw: 700 });
    await nar.page.evaluate(async () => { rvState.view = 'hunt'; await rhLoad(true); openRevenuePanel(); });
    await nar.page.waitForSelector('#rhRes table.rh-table tbody tr', { timeout: 10000 });
    const pre = await nar.page.evaluate(() => { const sc = document.querySelector('#rhRes .rv-scroll'); sc.scrollLeft = 260; return { sw: sc.scrollWidth, cw: sc.clientWidth, sl: sc.scrollLeft }; });
    await nar.page.evaluate(() => document.querySelector('#rhRes th[data-rh-sort="chip"]').click());
    await nar.page.waitForTimeout(150);
    const post = await nar.page.evaluate(() => document.querySelector('#rhRes .rv-scroll').scrollLeft);
    check('表頭點下去排序，表格左右捲動的位置不跳回最左邊', pre.sw > pre.cw + 150 && pre.sl > 100 && Math.abs(post - pre.sl) < 5, { pre, post });
    allErrs.push(...nar.errs); await nar.ctx.close();
  }

  // ================= B3. 盤後選股統計表：外資、投信格子旁的連買天數（使用者問「外資投信都買了為什麼沒進三方共振」＝連買要各自連 3 天，表上要看得到天數）=================
  {
    const { ctx, page, errs } = await newPage(browser, { ls: lsFor(seed()) });
    await page.evaluate(async () => { await rhLoad(true); });
    const o = await page.evaluate(async () => {
      openXqBoard({}); xqb.qtab = 'sta';
      window.stkLoad = () => {};
      const mk = (c, i) => ({ code: c, name: '測' + c, price: 10 + i, pct: 1, names: ['連三買③僅主力'], week: '' });
      window.stkBuild = () => ({ hits: new Map(['9101', '9102'].map((c, i) => [c, mk(c, i)])), strats: [['連三買③僅主力', 2, '', 2]], nMin: 2, dayUsed: '' });
      CHIP_ASOF = 'day';
      STK.a.models = { asOf: '2026-12-18' }; STK.min = 1; STK.strat = ''; STK.sortK = ''; STK.cdays = 3; STK.side = 'b';
      STK.a.chips = { status: 'ok', date: '2026-12-18', stocks: {
        9101: { name: '測9101', close: 10, prevClose: 9, volume: 1000, changePct: 1, foreign: 2195, trust: 3, dealer: 0, total: 2198, streak: { mf: 5, foreign: 2, trust: 1 }, mf: { net: 4061 } },
        9102: { name: '測9102', close: 11, prevClose: 10, volume: 1000, changePct: 1, foreign: 500, trust: 800, dealer: 0, total: 1300, streak: { mf: 3, foreign: 3, trust: 4 }, mf: { net: 400 } } } };
      const box = document.createElement('div'); box.id = 'stkBoxA'; document.body.appendChild(box);
      xqbRenderStkTab(box, 'a');
      const cell = (code, ci) => { const td = box.querySelector('tr[data-xqb-code="' + code + '"]').children[ci]; const sm = td.querySelector('small.sd'); return { t: td.textContent, tag: sm ? sm.textContent : '', ok: sm ? sm.classList.contains('ok') : false }; };
      const heads = [...box.querySelectorAll('thead th')].map((x) => x.textContent.replace(/[▲▼]/g, '').trim());
      const fi = heads.indexOf('外資'), ti = heads.indexOf('投信');
      return { fi, ti, f1: cell('9101', fi), t1: cell('9101', ti), f2: cell('9102', fi), t2: cell('9102', ti) };
    });
    check('盤後選股統計表：外資、投信格子旁有連買天數；不到 3 天是灰字、滿 3 天是橘字', o.fi > 0 && o.f1.tag === '連買2' && !o.f1.ok && o.t1.tag === '連買1' && !o.t1.ok && o.f2.tag === '連買3' && o.f2.ok && o.t2.tag === '連買4' && o.t2.ok, o);
    allErrs.push(...errs); await ctx.close();
  }

  // ================= C. 營收獵股的端點壞掉（舊版／502）：欄位顯示「—」、不壞、不狂問 =================
  {
    const { ctx, page, errs, hunt } = await newPage(browser, { ls: lsFor(seed()), huntStatus: 404 });
    await page.evaluate(async () => { openXqBoard({}); xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; xqb.list = 'mine'; xqb.lsort = null; await xqbRenderQuote(); xqbRenderList(); });
    await page.waitForSelector('#xqbRows .xqb-row[data-xqb-code]', { timeout: 10000 });
    for (let i = 0; i < 4; i++){ await page.evaluate(async () => { xqbRenderList(); await xqbRenderQuote(); }); await page.waitForTimeout(300); }
    const t = await rvText(page, '#xqbRows');
    check('端點壞掉（404）：清單照常畫，營收分數都是「—」', Object.values(t).length === 6 && Object.values(t).every((x) => x === '—'), t);
    check('端點壞掉：重畫好幾次也只問 1 次（1 分鐘內不重問）', hunt.n === 1, hunt.n);
    await page.click('#xqbRows .xqb-row.hd [data-xqb-lsort="rv"]');
    const ord = await midRows(page);
    check('端點壞掉：按營收分數排序不會壞（全部沒資料＝原本順序）', same(ord, ['9101', '9102', '9103', '9104', '9105', '9106']), ord);
    allErrs.push(...errs); await ctx.close();
  }

  check('沒有 pageerror', allErrs.length === 0, allErrs);
  await browser.close();
  const bad = results.filter((x) => !x.ok);
  console.log('\n' + (bad.length ? '失敗 ' + bad.length + ' / ' + results.length + ' 項' : '全部通過（' + results.length + ' 項）'));
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
