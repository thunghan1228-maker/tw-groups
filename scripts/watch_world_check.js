// 自選股裡的國際指數／SOXX／台積電 ADR／國際期貨要有報價的本機檢查（2026-12-23）。
// 使用者（截圖）：看盤版面「自選股」裡 SOXX 那一列，大戶力到最低整排都是「—」。
// 原因：指數不走個股報價，2026-12-03 只把台指期、加權接上首頁那排行情；國際指數、SOXX、台積電 ADR、五個國際期貨沒接。
// 做法：wlSyncIdx 把首頁那排行情同一份（/api/live-bundle 的 world、fut）補進 wl.extra。最高、最低、總量：期貨那份本來就有；
//   SOXX、台積電 ADR 正常時段／收盤後用行情那份的，盤前／盤後／白天盤用這個交易日（紐約 20:00 起）到現在的 5 分K 算（一分鐘一次、在自選股裡才抓）。
// 檢查：左上自選股分頁、中間清單、首頁自選股表都有數字；小數位照首頁那排；白天盤的高低量只算今天這個交易日的 K 棒；
//   正常時段不另外抓 K 棒；不在自選股裡不抓；一分鐘才再抓一次；K 棒還是前一個交易日的就先不用；台指期、加權、個股照舊。
// 2027-01-01 使用者（截圖）：「櫃買指數」整列也是「—」——漏接。D 段：成交、漲跌、漲幅跟首頁櫃買那格同一份（/api/otc-strength），最高、最低、總量用日K最後一根（同一天才用）；
//   加權也補上最高、最低、總量；中間清單的「指數期貨」那張（原本整排「—」）也要有數字；不在自選股裡不抓日K。
// 載入 src/index.js 產生的首頁，用 Playwright 當成正式站打開；所有 /api/** 預設回 {}，代號 9101 是編的。
// 跑法：node build/assemble.js && node scripts/watch_world_check.js      （要有 Playwright＋Chromium）
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const U = 'https://tw-groups.judystock.workers.dev/';
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1100)));
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const NOW = Date.parse('2026-12-17T02:30:00Z');   // 台北 10:30＝紐約 12/16 21:30：美股夜盤（台灣白天盤），算 12/17 這個交易日
const sec = (iso) => Math.floor(Date.parse(iso) / 1000);
// 首頁那排行情（欄位照 /api/live-bundle）。SOXX：白天盤（只有成交價）；台積電 ADR：當成正常時段（帶開高低量）；日經：只有價；那斯達克期貨：有開高低
function bundle(opt){
  opt = opt || {};
  return { status: 'ok',
    world: { status: 'ok', items: {
      soxx: { name: 'SOXX 半導體 ETF', price: 141.5, prev: 140, change: 1.5, pct: 1.0714, time: sec(opt.soxxTime || '2026-12-17T02:29:50Z'), day: '2026-12-16', live: true, session: 'night', src: 'naver' },
      tsm: { name: '台積電 ADR', price: 341.6, prev: 347.09, change: -5.49, pct: -1.5817, time: sec('2026-12-17T02:29:50Z'), day: '2026-12-16', live: true, session: '', src: 'naver', open: 345, high: 346.2, low: 340.1, volume: 12345678 },
      n225: { name: '日經 225', price: 60196.63, prev: 61438.76, change: -1242.13, pct: -2.0217, time: sec('2026-12-17T02:29:00Z'), day: '2026-12-17', live: true, src: 'intl' } } },
    fut: { status: 'ok', items: { nq: { name: '那斯達克期貨', price: 27868.63, prev: 27814.5, change: 54.13, pct: 0.1946, open: 27880.5, high: 27936.25, low: 27585, time: sec('2026-12-17T02:29:55Z'), date: '2026-12-17', src: 'sina', delayMin: 0 } } },
    taiex: { status: 'ok', date: '2026-12-17', price: 37271.13, prevClose: 38667.49, change: -1396.36, pct: -3.61, time: '2026-12-17T02:30:00.000Z' },
    txf: { status: 'ok', session: 'day', symbol: 'TXFA7', name: '臺指期017', month: 1, price: 37693, ref: 37364, change: 329, pct: 0.88, open: 37450, high: 37790, low: 37408, volume: 5780, date: '2026-12-17', time: '10:29:58' } };
}
// SOXX 的 5 分K：前一個交易日（紐約 12/16 白天，高低故意很誇張）＋今天這個交易日（紐約 12/16 20:00 起）三根
const bar = (iso, o, h, l, c, v) => ({ ts: Date.parse(iso), open: o, high: h, low: l, close: c, volume: v });
const SOXX_BARS = [bar('2026-12-16T15:00:00Z', 150, 999, 1, 140, 900000), bar('2026-12-16T20:55:00Z', 140, 140.5, 139.9, 140, 800000),
  bar('2026-12-17T01:00:00Z', 140.2, 141.2, 140.1, 141, 100), bar('2026-12-17T01:05:00Z', 141, 142, 139.5, 141.3, 250), bar('2026-12-17T02:25:00Z', 141.3, 141.4, 141.1, 141.2, 50)];
const mk = (code) => ({ code, addedAt: '2026-12-01' });
const seed = (codes) => ({ groups: [{ id: 'g1', name: '自選', items: codes.map(mk) }], settings: {} });
const lsFor = (data) => ({ watchData: JSON.stringify({ data, version: 0 }), watchSort: 'manual', watchView: 'live', watchActive: 'g1' });
const ALL = ['IDX_TXF', 'IDX_SOXX', 'IDX_TSM', 'IDX_N225', 'IDX_FNQ', 'IDX_TAIEX', '9101'];

async function newPage(browser, codes, st){
  const ctx = await browser.newContext({ viewport: { width: 1700, height: 900 }, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('__seeded')){ Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('__seeded', '1'); } } catch (_) {} }, lsFor(seed(codes)));
  await ctx.clock.install({ time: new Date(NOW) });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  const html = await renderHome(), json = (o) => ({ contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(o) });
  st.bars = []; st.opt = {};
  await page.route((u) => u.origin + u.pathname === U, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  await page.route('**/api/**', (r) => r.fulfill(json({})));   // 先掛的後比對：下面沒列的 /api/ 一律回空的
  await page.route('**/api/live-bundle**', (r) => r.fulfill(json(bundle(st.opt))));
  await page.route('**/api/idx-bars/**', (r) => { const u = new URL(r.request().url()), id = u.pathname.split('/').pop(); st.bars.push(id + ' ' + u.searchParams.get('tf')); return r.fulfill(json(id === 'soxx' ? { bars: st.opt.bars || SOXX_BARS } : st.day && st.day[id] && u.searchParams.get('tf') === '1d' ? { status: 'ok', bars: st.day[id] } : {})); });
  if (st.otc) await page.route('**/api/otc-strength**', (r) => r.fulfill(json(st.otc)));
  await page.route('**/api/watch-quotes**', (r) => r.fulfill(json({ quotes: { 9101: { name: '測一', price: 45.5, changePercent: 1.11, change: 0.5, volume: 1234, high: 46, low: 45, limitUp: false, limitDown: false } } })));
  await page.goto(U, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal{display:none !important}' });
  await page.waitForFunction(() => typeof openXqBoard === 'function' && typeof wl === 'object' && typeof WORLDIDX === 'object' && !!WORLDIDX.d && !!FUTS.d, null, { timeout: 20000 });
  return { ctx, page, errs };
}
// 重畫看盤版面的自選股分頁＋中間清單，回傳每一列「大戶力、成交、漲跌、漲幅%、總量、最高、最低」七格的字
const draw = async (page) => { await page.evaluate(async () => { if (!document.body.classList.contains('xqb-open')) openXqBoard({}); xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; xqb.wsort = null; xqb.list = 'mine'; xqb.lsort = null; await xqbRenderQuote(); xqbRenderList(); }); await page.waitForTimeout(250); };
const cells = (page, box) => page.evaluate((b) => Object.fromEntries([...document.querySelectorAll(b + ' .xqb-row[data-xqb-code]')].map((r) => [r.dataset.xqbCode, [...r.children].slice(2, 9).map((x) => x.textContent.trim())])), box);
// 看盤版面的格子自己也會抓台指期、加權的 K 棒（畫圖用）：這裡只看國際那幾檔
const world = (st) => st.bars.filter((x) => !/^(txf|taiex|otc) /.test(x));
const redraw = async (page) => { await draw(page); await draw(page); return { q: await cells(page, '#xqbQuote'), m: await cells(page, '#xqbRows') }; };

(async () => {
  const browser = await chromium.launch();
  const allErrs = [];
  try {
    // ===== A. 自選股裡有 SOXX、台積電 ADR、日經、那斯達克期貨 =====
    const st = {}, A = await newPage(browser, ALL, st);
    allErrs.push(A.errs);
    await draw(A.page);
    await A.page.waitForFunction(() => wl.usHL && wl.usHL.IDX_SOXX && wl.usHL.IDX_SOXX.d, null, { timeout: 10000 }).catch(() => {});
    const a = await redraw(A.page);
    const WANT = { soxx: ['—', '141.50', '▲1.50', '+1.07', '400', '142.00', '139.50'], tsm: ['—', '341.60', '▼5.49', '-1.58', '1,235萬', '346.20', '340.10'],
      n225: ['—', '60,197', '▼1242', '-2.02', '—', '—', '—'], fnq: ['—', '27,869', '▲54', '+0.19', '—', '27,936', '27,585'] };
    check('左上自選股分頁：SOXX 那一列有成交、漲跌、漲幅（兩位小數），白天盤的總量、最高、最低＝今天這個交易日的 5 分K（前一個交易日的不算）', same(a.q.IDX_SOXX, WANT.soxx), a.q.IDX_SOXX);
    check('左上自選股分頁：台積電 ADR（正常時段）用行情那份的開高低量，量太大寫「幾萬」', same(a.q.IDX_TSM, WANT.tsm), a.q.IDX_TSM);
    check('左上自選股分頁：日經只有成交、漲跌、漲幅（沒有的留「—」）；那斯達克期貨多了最高、最低', same(a.q.IDX_N225, WANT.n225) && same(a.q.IDX_FNQ, WANT.fnq), { n225: a.q.IDX_N225, fnq: a.q.IDX_FNQ });
    check('左上自選股分頁：台指期、加權、個股照舊', same(a.q.IDX_TXF, ['—', '37,693', '▲329', '+0.88', '5,780', '37,790', '37,408']) && same(a.q.IDX_TAIEX.slice(0, 4), ['—', '37,271', '▼1396', '-3.61']) && same(a.q['9101'].slice(1, 5), ['45.50', '▲0.50', '+1.11', '1,234']),
      { txf: a.q.IDX_TXF, taiex: a.q.IDX_TAIEX, stock: a.q['9101'] });
    check('中間清單（自選股）：同樣四列都有數字，跟左上那張一樣', same(a.m.IDX_SOXX, WANT.soxx) && same(a.m.IDX_TSM, WANT.tsm) && same(a.m.IDX_N225, WANT.n225) && same(a.m.IDX_FNQ, WANT.fnq) && same(a.m.IDX_TXF, a.q.IDX_TXF), a.m);
    check('K 棒只抓了 SOXX 的 5 分K 一次（台積電 ADR 在正常時段、日經、期貨都不抓）', same(world(st), ['soxx 5m']), st.bars);
    const tip = await A.page.evaluate(() => (document.querySelector('#xqbQuote .xqb-row[data-xqb-code="IDX_SOXX"] > span:nth-child(2)') || {}).title || '');
    check('SOXX 名稱的提示寫是哪一段、最後成交幾點（白天盤 10:29）', /白天盤/.test(tip) && /10:29/.test(tip), tip);
    const home = await A.page.evaluate(() => { const m = wlQuoteMap(), q = m.IDX_SOXX || {}; return { price: q.price, pct: q.changePercent, high: q.high, low: q.low, vol: q.volume, prev: q.prevClose, tsmVol: (m.IDX_TSM || {}).volume, n225Vol: (m.IDX_N225 || {}).volume }; });
    check('自選股共用的那份報價（首頁自選股表、手機分頁也用）有 SOXX；沒有量的不會變成 0', home.price === 141.5 && Math.abs(home.pct - 1.0714) < 1e-9 && home.high === 142 && home.low === 139.5 && home.vol === 400 && home.prev === 140 && home.tsmVol === 12345678 && home.n225Vol === undefined, home);

    // 一分鐘內重畫不再抓；過一分鐘才再抓一次
    await redraw(A.page);
    const n1 = world(st).length;
    st.opt = { soxxTime: '2026-12-17T02:30:50Z', bars: SOXX_BARS.concat([bar('2026-12-17T02:30:00Z', 141.2, 143.3, 141.2, 143, 600)]) };
    await A.ctx.clock.fastForward(61000);
    await A.page.evaluate(async () => { await liveBundleLoad(); });
    await draw(A.page);
    await A.page.waitForFunction(() => wl.usHL.IDX_SOXX.d && wl.usHL.IDX_SOXX.d.high === 143.3, null, { timeout: 10000 }).catch(() => {});
    const b = await redraw(A.page);
    check('一分鐘內重畫不再抓 K 棒；過一分鐘再抓一次，最高、總量跟著更新', n1 === 1 && same(world(st), ['soxx 5m', 'soxx 5m']) && b.q.IDX_SOXX[5] === '143.30' && b.q.IDX_SOXX[4] === '1,000', { n1, bars: st.bars, row: b.q.IDX_SOXX });
    // 成交價比 K 棒的最高還高（最後一根 K 棒還沒到）：最高至少是成交價
    await A.page.evaluate(() => { WORLDIDX.d.items.soxx.price = 144.44; });
    const c = await redraw(A.page);
    check('成交價比 K 棒算的最高還高時，最高跟著成交價', c.q.IDX_SOXX[1] === '144.44' && c.q.IDX_SOXX[5] === '144.44' && c.q.IDX_SOXX[6] === '139.50', c.q.IDX_SOXX);
    // 換交易日了、K 棒還是前一個交易日的：先不用（留「—」），成交照樣有
    await A.page.evaluate(() => { WORLDIDX.d.items.soxx.price = 141.5; WORLDIDX.d.items.soxx.time += 86400; });
    const d = await redraw(A.page);
    check('行情已經是下一個交易日、K 棒還是前一個的：最高、最低、總量先留「—」，成交照樣有', same(d.q.IDX_SOXX, ['—', '141.50', '▲1.50', '+1.07', '—', '—', '—']), d.q.IDX_SOXX);
    await A.ctx.close();

    // ===== B. 自選股裡沒有 SOXX：不抓 K 棒 =====
    const st2 = {}, B = await newPage(browser, ['IDX_TXF', '9101'], st2);
    allErrs.push(B.errs);
    const e = await redraw(B.page);
    await B.page.waitForTimeout(300);
    check('自選股裡沒有 SOXX：不會為了它去抓 K 棒；台指期、個股照舊', world(st2).length === 0 && same(e.q.IDX_TXF, ['—', '37,693', '▲329', '+0.88', '5,780', '37,790', '37,408']) && !e.q.IDX_SOXX, { bars: st2.bars, rows: e.q });
    await B.ctx.close();

    // ===== C. 那排行情還沒到／抓不到：不壞、照舊是「—」 =====
    const st3 = {}, C = await newPage(browser, ALL, st3);
    allErrs.push(C.errs);
    await C.page.evaluate(() => { WORLDIDX.d = null; FUTS.d = null; delete wl.extra.IDX_SOXX; delete wl.extra.IDX_TSM; delete wl.extra.IDX_N225; delete wl.extra.IDX_FNQ; });
    const f = await redraw(C.page);
    await C.page.evaluate(() => { WORLDIDX.d = { status: 'ok', items: { soxx: { error: 'x' }, tsm: { name: 'x', price: null } } }; });
    const g = await redraw(C.page);
    check('那排行情還沒到、或那一檔抓不到：那一列照舊是「—」，不會壞', same(f.q.IDX_SOXX, ['—', '—', '—', '—', '—', '—', '—']) && same(g.q.IDX_SOXX, f.q.IDX_SOXX) && same(g.q.IDX_TSM, f.q.IDX_SOXX) && same(f.q.IDX_TXF.slice(1, 2), ['37,693']), { f: f.q, g: g.q });
    await C.ctx.close();

    // ===== D. 櫃買指數：跟首頁櫃買那格同一份；最高、最低、總量用日K最後一根 =====
    const day = (d, o, h, l, c, v) => ({ ts: d + 'T00:00:00+00:00', open: o, high: h, low: l, close: c, volume: v });
    const st4 = { otc: { status: 'ok', ready: true, label: '個股震盪', price: 302.22, prevClose: 299.96, changePct: 0.75, tradeDate: '2026-12-17', ma20: 300, refLow: 299 },
      day: { otc: [day('2026-12-16', 300.8, 999, 1, 299.96, 5), day('2026-12-17', 299.12, 304.45, 297.03, 302.22, 813860)], taiex: [day('2026-12-17', 38000, 38100.4, 37000.6, 37271, 3564400)] } };
    const D = await newPage(browser, ['IDX_OTC', 'IDX_TAIEX', 'IDX_TXF', '9101'], st4);
    allErrs.push(D.errs);
    await draw(D.page);
    await D.page.waitForFunction(() => wl.twHL && ['IDX_OTC', 'IDX_TAIEX'].every((c) => wl.twHL[c] && wl.twHL[c].d), null, { timeout: 10000 }).catch(() => {});
    const h = await redraw(D.page), OTC = ['—', '302.22', '▲2.26', '+0.75', '813,860', '304.45', '297.03'];
    check('左上自選股分頁、中間清單：櫃買指數那一列有成交、漲跌、漲幅（兩位小數）、總量、最高、最低（只有大戶力是「—」，指數沒有大戶力）', same(h.q.IDX_OTC, OTC) && same(h.m.IDX_OTC, OTC), { q: h.q.IDX_OTC, m: h.m.IDX_OTC });
    check('加權指數也有總量、最高、最低；台指期、個股照舊', same(h.q.IDX_TAIEX, ['—', '37,271', '▼1396', '-3.61', '356萬', '38,100', '37,001']) && same(h.q.IDX_TXF, ['—', '37,693', '▲329', '+0.88', '5,780', '37,790', '37,408']) && h.q['9101'][1] === '45.50', { taiex: h.q.IDX_TAIEX, txf: h.q.IDX_TXF });
    const daily = () => D.page.evaluate(() => ['IDX_OTC', 'IDX_TAIEX'].map((c) => wl.twHL[c].at).join('|')), n4 = await daily();   // 只看自選股自己那份（畫面上的 K 線圖也會抓加權日K，不能一起算）
    await redraw(D.page);
    const n5 = await daily(); check('一分鐘內重畫不再抓日K', n5 === n4, [n4, n5]);
    const phone = await D.page.evaluate(() => { const q = mQuoteOf('IDX_OTC'); return [q.price, q.pct, q.high, q.low, q.vol, q.prev]; });
    check('手機自選股用的那份也有（成交、漲幅、最高、最低、總量、昨收）', same(phone, [302.22, 0.75, 304.45, 297.03, 813860, 299.96]), phone);
    const fut = await D.page.evaluate(() => { xqb.list = 'fut'; xqbRenderList(); return Object.fromEntries([...document.querySelectorAll('#xqbRows .xqb-row[data-xqb-code]')].map((r) => [r.dataset.xqbCode, [...r.children].slice(3, 6).map((x) => x.textContent.trim())])); });
    check('中間清單的「指數期貨」那張：櫃買、加權、台指期、日經、那斯達克期貨都有數字', same(fut.IDX_OTC, ['302.22', '▲2.26', '+0.75']) && same(fut.IDX_TAIEX, ['37,271', '▼1396', '-3.61']) && fut.IDX_TXF[0] === '37,693' && fut.IDX_N225[0] === '60,197' && fut.IDX_FNQ[0] === '27,869', fut);
    // 成交價突破日K的最高：最高跟著；日K還是前一天的：最高、最低、總量先留「—」；日K的量是 0（盤中）：總量留「—」
    const step = async (o, vol) => { st4.otc = Object.assign({}, st4.otc, o); await D.ctx.clock.fastForward(15000); await D.page.evaluate(async (v) => { await renderOtcStrengthWidget(); wl.twHL.IDX_OTC.d.volume = v; }, vol); return (await redraw(D.page)).q.IDX_OTC; };   // 首頁櫃買那格重抓一次，換成新的行情
    const up = await step({ price: 305.5 }, 813860), noVol = await step({ price: 302.22 }, 0), old = await step({ tradeDate: '2026-12-18' }, 813860);
    check('成交價比最高還高時最高跟著；盤中日K還沒有量就留「—」；日K還是前一天的，最高、最低、總量先留「—」', up[1] === '305.50' && up[5] === '305.50' && same(noVol, ['—', '302.22', '▲2.26', '+0.75', '—', '304.45', '297.03']) && same(old, ['—', '302.22', '▲2.26', '+0.75', '—', '—', '—']), { up, noVol, old });
    await D.ctx.close();
    const st5 = { otc: Object.assign({}, st4.otc, { price: 302.22, tradeDate: '2026-12-17' }), day: st4.day }, E = await newPage(browser, ['IDX_TXF', '9101'], st5);
    allErrs.push(E.errs);
    await redraw(E.page); await E.page.waitForTimeout(300);
    check('自選股裡沒有櫃買、加權：不會為了它們去抓日K', await E.page.evaluate(() => !wl.twHL || Object.values(wl.twHL).every((x) => !x.at)), st5.bars);
    // 2027-01-02：看盤版面中間清單換成「指數／期貨」——看得到就要有總量、最高、最低（原本沒放進自選股的整排「—」）
    await E.page.evaluate(() => { xqb.list = 'fut'; xqbRenderList(); });
    await E.page.waitForFunction(() => wl.twHL && ['IDX_OTC', 'IDX_TAIEX'].every((c) => wl.twHL[c] && wl.twHL[c].d), null, { timeout: 8000 }).catch(() => {}); await E.page.waitForTimeout(200);
    const seen = await cells(E.page, '#xqbRows');
    check('中間清單「指數／期貨」：沒放進自選股的櫃買、加權也有總量、最高、最低，抓到自己補上去', same(seen.IDX_OTC && seen.IDX_OTC.slice(4), ['813,860', '304.45', '297.03']) && same(seen.IDX_TAIEX && seen.IDX_TAIEX.slice(4), ['356萬', '38,100', '37,001']), { otc: seen.IDX_OTC, taiex: seen.IDX_TAIEX });
    await E.ctx.close();
  } catch (err){ check('檢查跑得完', false, String(err && err.stack || err).slice(0, 600)); }
  check('整個過程沒有網頁錯誤', allErrs.every((x) => x.length === 0), allErrs);
  await browser.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(bad ? '\n' + bad + ' 項沒過（共 ' + results.length + ' 項）' : '\n全部通過（共 ' + results.length + ' 項）');
  process.exit(bad ? 1 : 0);
})();
