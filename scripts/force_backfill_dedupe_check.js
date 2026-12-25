// 開 K 線排主力回補（/api/force-backfill）不重送的本機檢查（2026-12-20 例行檢查）。
// 原本每載入一次 K 線就把每一天重送一次：切 1 分K 再一輪、「歷史回補中每 6 秒重抓」最多 10 輪、關掉再開又一輪。
// 後端回補工作是「一檔一天一個」，1 分K、5 分K 一起補，重送沒有作用，只是多用 Cloudflare 請求數。
// 現在 triggerMainForceBackfill 記著送過的「代號｜日期」（sessionStorage，同一個瀏覽器分頁共用），6 小時內不再送；5xx／連不到才忘掉。
// 不連線上：載入 src/index.js 產生首頁，用本機小伺服器開「只有 K 線圖」那一頁（?embed=chart），後端全回假資料，
// 回補請求在假伺服器那一端照「代號｜日期」計數。時鐘固定在 2026-12-16（三）10:30 台北盤中。代號都是編的（91xx）。
// 跑法：node build/assemble.js && node scripts/force_backfill_dedupe_check.js      （要有 Playwright＋Chromium）
'use strict';
const http = require('http');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}

// ───────── 假資料 ─────────
const DAY_MS = 86400e3;
const T0 = Date.UTC(2026, 11, 16, 1, 0);   // 2026-12-16 09:00 台北（今天）
const PAST = ['2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15'];   // 5 分K 歷史那四天（不含今天）
const dayStart = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 1, 0);
function m5Day(d, n, p){ const out = [], t0 = dayStart(d); for (let i = 0; i < n; i++){ const c = p + Math.sin(i / 4); out.push({ ts: t0 + i * 300000, open: p, high: Math.max(p, c) + 0.5, low: Math.min(p, c) - 0.5, close: c, volume: 300 + i }); p = c; } return out; }
function m1Day(d, n, p){ const out = [], t0 = dayStart(d); for (let i = 0; i < n; i++){ const c = p + Math.sin(i / 7) * 0.5; out.push({ ts: t0 + i * 60000, open: p, high: Math.max(p, c) + 0.5, low: Math.min(p, c) - 0.5, close: c, volume: 20 + (i % 9), buy_volume: 12, sell_volume: 8 }); p = c; } return out; }
function daily(n, last){ const out = []; const day = new Date(Date.UTC(2026, 11, 15)); let p = last * 0.95; while (out.length < n){ const wd = day.getUTCDay(); if (wd !== 0 && wd !== 6){ out.unshift({ ts: day.toISOString().slice(0, 10), open: p, high: p * 1.01, low: p * 0.99, close: p, volume: 9000 }); p -= last * 0.0004; } day.setUTCDate(day.getUTCDate() - 1); } out[out.length - 1].close = last; return out; }
const b5 = (p) => PAST.map((d) => m5Day(d, 54, p)).flat().concat(m5Day('2026-12-16', 18, p));
const b1h = (p) => m1Day('2026-12-15', 265, p).concat(m1Day('2026-12-16', 90, p));
// fb：回補請求怎麼回——'ok'、'fail1'（每一天第一次回 502，之後 200）、'422'（一律 422）
const STK = {};
['9101', '9102', '9103', '9104', '9105', '9106', '9107', '9108'].forEach((c, i) => {
  STK[c] = { name: '測試' + c, prev: 100 + i, b5: b5(100 + i), b1: m1Day('2026-12-16', 90, 100 + i), b1h: b1h(100 + i), bd: daily(120, 100 + i), fb: c === '9102' ? 'fail1' : c === '9103' ? '422' : 'ok' };
});
function quote(code){
  const f = STK[code]; if (!f) return { status: 'empty', code };
  const last = f.b1[f.b1.length - 1];
  return { status: 'ok', code, name: f.name, market: 'tse', price: last.close, prevClose: f.prev, open: f.b1[0].open, high: last.close + 2, low: last.close - 2,
    volume: 5000, tickVol: 3, time: '10:30:00', date: '20261216', limitUp: f.prev * 1.1, limitDown: f.prev * 0.9,
    asks: [1, 2, 3, 4, 5].map((k) => ({ p: last.close + 0.5 * k, v: 10 * k })), bids: [0, 1, 2, 3, 4].map((k) => ({ p: last.close - 0.5 * k, v: 10 * k + 2 })) };
}

// ───────── 本機小伺服器（回補請求在這裡照「代號｜日期」數） ─────────
const FB = {};   // 'code|date' → 次數
const fbN = (code, d) => FB[code + '|' + d] || 0;
const fbCode = (code) => Object.keys(FB).filter((k) => k.startsWith(code + '|')).reduce((s, k) => s + FB[k], 0);
const HITS = {};  // 'bars5range|code' 之類 → 次數
let pageHtml = '', base = '';
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost'), p = u.pathname;
    const send = (st, o) => { res.writeHead(st, { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
    const j = (o) => send(200, o);
    if (p === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(pageHtml); return; }
    let m;
    if ((m = /^\/api\/force-backfill\/(\w+)$/.exec(p))){
      const c = m[1], d = u.searchParams.get('trade_date') || '', k = c + '|' + d;
      FB[k] = (FB[k] || 0) + 1;
      const f = STK[c];
      if (f && f.fb === '422') return send(422, { status: 'error', detail: 'trade_date 不對' });
      if (f && f.fb === 'fail1' && FB[k] === 1) return send(502, { status: 'error', error: 'upstream down' });
      return j({ status: 'ok', code: c, bar_count: 0, bars: [], backfill: { queued: true, status: 'pending' } });
    }
    if ((m = /^\/api\/(bars5range|bars1mrange|bars1m|bars|bars1d)\/(\w+)$/.exec(p)) && STK[m[2]]){
      const kind = m[1], f = STK[m[2]], hk = kind + '|' + m[2];
      HITS[hk] = (HITS[hk] || 0) + 1;
      if (kind === 'bars5range') return j({ status: 'ok', bars: f.b5, bootstrap: { history_ok: false } });   // 一直說「歷史回補中」→ K 線每 6 秒重抓（最多 10 次）
      if (kind === 'bars1mrange') return j({ status: 'ok', bars: f.b1h, bootstrap: { history_ok: true } });
      if (kind === 'bars1m') return j({ status: 'ok', bars: f.b1 });
      if (kind === 'bars') return j({ status: 'ok', bars: f.b5.filter((b) => b.ts >= T0) });
      return j({ status: 'ok', bars: f.bd });
    }
    if (p === '/api/quote-book') return j(quote(String(u.searchParams.get('code') || '')));
    if (p.startsWith('/api/')) return j({});
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; resolve(server); }));
}

// ───────── 開頁面 ─────────
async function newCtx(browser, init){
  const context = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await context.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
  if (init) await context.addInitScript(init);
  return context;
}
async function openPage(context, url){
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 500)));
  await page.clock.install({ time: new Date('2026-12-16T10:30:00+08:00') });
  await page.goto(base + url, { waitUntil: 'domcontentloaded' });
  return { page, errors };
}
async function spin(page, ms){ for (let t = 0; t < ms; t += 250){ await page.clock.runFor(250); await page.waitForTimeout(12); } }
async function spinUntil(page, fn, arg, maxMs){
  for (let t = 0; t < (maxMs || 20000); t += 250){
    if (await page.evaluate(fn, arg).catch(() => false)) return true;
    await spin(page, 250);
  }
  return false;
}
const chartUrl = (code, extra) => '/?embed=chart&code=' + code + '&name=' + encodeURIComponent('測試' + code) + (extra || '&tf=m5');
const loaded = (code) => typeof currentChart === 'object' && currentChart.code === code && Array.isArray(currentChart.bars) && currentChart.bars.length > 50 && !currentChart.loadingToken;
const perDay = (code) => Object.fromEntries(PAST.concat(['2026-12-16']).map((d) => [d, fbN(code, d)]));
const allOne = (code) => PAST.every((d) => fbN(code, d) === 1) && fbN(code, '2026-12-16') === 0;

async function main(){
  pageHtml = await renderHome();
  const server = await startServer();
  const browser = await chromium.launch();
  try {
    // ── A：同一個分頁 ──
    const ctxA = await newCtx(browser);
    const { page, errors } = await openPage(ctxA, chartUrl('9101'));
    const ok0 = await spinUntil(page, loaded, '9101', 25000);
    check('A0 K 線載入（9101 5 分K）', ok0);
    await spin(page, 70000);   // 後端一直說「歷史回補中」：每 6 秒重抓，最多 10 輪
    const r5 = HITS['bars5range|9101'] || 0;
    check('A1 歷史回補中重抓了好幾輪（bars5range ≥ 6 次，舊版每一輪都會重送回補）', r5 >= 6, { r5 });
    check('A2 回補請求：歷史四天各 1 次、今天 0 次', allOne('9101'), perDay('9101'));
    await page.evaluate(() => chartGoTf('m1'));
    await spin(page, 6000);
    check('A3 切 1 分K：抓了 1 分K 歷史，回補 0 次新的（1m／5m 是同一個回補工作）', (HITS['bars1mrange|9101'] || 0) >= 1 && allOne('9101'), { m1: HITS['bars1mrange|9101'], fb: perDay('9101') });
    await page.evaluate(() => chartGoTf('m5'));
    await spin(page, 8000);
    check('A4 再切回 5 分K：回補 0 次新的', allOne('9101'), perDay('9101'));
    const ss = await page.evaluate(() => { try { return JSON.parse(sessionStorage.getItem('mfbSent') || 'null'); } catch (_){ return 'bad'; } });
    check('A5 sessionStorage 記著四天、沒有今天', !!ss && PAST.every((d) => Number(ss['9101|' + d]) > 0) && !ss['9101|2026-12-16'], ss);
    // 重新整理（同一個分頁 sessionStorage 還在）
    await page.reload({ waitUntil: 'domcontentloaded' });
    const okR = await spinUntil(page, loaded, '9101', 25000);
    await spin(page, 15000);
    check('A6 重新整理後再載入：回補 0 次新的', okR && allOne('9101'), { okR, fb: perDay('9101') });
    // 同一頁裡面再開一格同一檔（同源 iframe，跟看盤版面的格子一樣）
    await page.evaluate((u) => { const f = document.createElement('iframe'); f.id = 'fbT1'; f.src = u; f.style.cssText = 'position:fixed;left:0;top:0;width:600px;height:400px;z-index:99999'; document.body.appendChild(f); }, chartUrl('9101'));
    const f1 = await (async () => { for (let i = 0; i < 80; i++){ const fr = page.frames().find((x) => x.url().includes('code=9101') && x !== page.mainFrame()); if (fr && await fr.evaluate(() => typeof currentChart === 'object' && Array.isArray(currentChart.bars) && currentChart.bars.length > 50).catch(() => false)) return fr; await spin(page, 250); } return null; })();
    await spin(page, 15000);
    check('A7 同一頁另一格同一檔：K 線載入、回補 0 次新的', !!f1 && allOne('9101'), { frame: !!f1, fb: perDay('9101') });
    await page.evaluate((u) => { const f = document.createElement('iframe'); f.src = u; f.style.cssText = 'position:fixed;left:600px;top:0;width:500px;height:400px;z-index:99999'; document.body.appendChild(f); }, chartUrl('9105'));
    await spin(page, 15000);
    check('A8 另一檔（9105）照樣送：四天各 1 次', allOne('9105'), perDay('9105'));
    // 直接叫：今天不送、新的日期照送、6 小時後可以再送、未來時間的紀錄不算
    const mk = (ds) => ds.map((d) => ({ ts: dayStart(d) + 3600e3 }));
    await page.evaluate((bars) => triggerMainForceBackfill('9104', '5m', bars), mk(['2026-12-09', '2026-12-15', '2026-12-16']));
    await spin(page, 1000);
    await page.evaluate((bars) => triggerMainForceBackfill('9104', '1m', bars), mk(['2026-12-09', '2026-12-15', '2026-12-16']));
    await spin(page, 1000);
    check('A9 直接叫兩次（5m、1m）：12/09、12/15 各 1 次，今天 0 次', fbN('9104', '2026-12-09') === 1 && fbN('9104', '2026-12-15') === 1 && fbN('9104', '2026-12-16') === 0, FB);
    await page.clock.setSystemTime(new Date('2026-12-16T17:00:00+08:00'));   // 上面那兩次是 10:3x 送的：跳到 17:00 一定超過 6 小時（同一天）
    await page.evaluate((bars) => triggerMainForceBackfill('9104', '5m', bars), mk(['2026-12-09', '2026-12-15']));
    await spin(page, 1000);
    check('A10 過了 6 小時：同一檔同一天可以再送一次', fbN('9104', '2026-12-09') === 2 && fbN('9104', '2026-12-15') === 2, FB);
    await page.evaluate(() => { const o = JSON.parse(sessionStorage.getItem('mfbSent')); o['9104|2026-12-08'] = Date.now() + 3600e3; sessionStorage.setItem('mfbSent', JSON.stringify(o)); });
    await page.evaluate((bars) => triggerMainForceBackfill('9104', '5m', bars), mk(['2026-12-08']));
    await spin(page, 1000);
    check('A11 紀錄時間在未來（時鐘被調過）不算數：照送', fbN('9104', '2026-12-08') === 1, FB);
    check('A12 沒有 pageerror', errors.length === 0, errors);
    // 後端 5xx：忘掉，下一輪重抓再送；之後就不再送
    const p2 = await openPage(ctxA, chartUrl('9102'));
    await spinUntil(p2.page, loaded, '9102', 25000);
    await spin(p2.page, 70000);
    check('B1 回補第一次 502：下一輪再送一次（每天剛好 2 次），之後不再送', PAST.every((d) => fbN('9102', d) === 2) && fbN('9102', '2026-12-16') === 0, perDay('9102'));
    // 後端 4xx（日期不對）：不是暫時的，不重送
    const p3 = await openPage(ctxA, chartUrl('9103'));
    await spinUntil(p3.page, loaded, '9103', 25000);
    await spin(p3.page, 70000);
    check('B2 回補回 422：每天只送 1 次', allOne('9103'), perDay('9103'));
    check('B3 沒有 pageerror', p2.errors.length === 0 && p3.errors.length === 0, p2.errors.concat(p3.errors));
    await ctxA.close();

    // ── C：sessionStorage 不能用（隱私模式、被擋）→ 只記在這一頁，照樣不重送、不當掉 ──
    const ctxC = await newCtx(browser, () => { Object.defineProperty(window, 'sessionStorage', { configurable: true, get(){ throw new Error('blocked'); } }); });
    const c1 = await openPage(ctxC, chartUrl('9106'));
    const okC = await spinUntil(c1.page, loaded, '9106', 25000);
    await spin(c1.page, 70000);
    await c1.page.evaluate(() => chartGoTf('m1'));
    await spin(c1.page, 6000);
    check('C1 sessionStorage 不能用：K 線照樣載入、四天各 1 次', okC && allOne('9106'), { okC, fb: perDay('9106') });
    check('C2 沒有 pageerror', c1.errors.length === 0, c1.errors);
    await ctxC.close();

    // ── D：sessionStorage 裡是壞掉的東西（不是物件）→ 當作沒送過，蓋掉 ──
    const ctxD = await newCtx(browser, () => { try { if (!sessionStorage.getItem('fbTInit')){ sessionStorage.setItem('fbTInit', '1'); sessionStorage.setItem('mfbSent', '[1,2,3]'); } } catch (_){} });
    const d1 = await openPage(ctxD, chartUrl('9107'));
    const okD = await spinUntil(d1.page, loaded, '9107', 25000);
    await spin(d1.page, 70000);
    const ssD = await d1.page.evaluate(() => sessionStorage.getItem('mfbSent'));
    check('D1 壞掉的紀錄：四天各 1 次，紀錄蓋成正常的', okD && allOne('9107') && /^\{/.test(ssD || ''), { okD, fb: perDay('9107'), ssD: String(ssD).slice(0, 120) });
    check('D2 沒有 pageerror', d1.errors.length === 0, d1.errors);
    await ctxD.close();

    // ── E：格子開機就是走勢圖：照舊先擱著，回 K 線才送；再切來切去不重送 ──
    const ctxE = await newCtx(browser);
    const e1 = await openPage(ctxE, chartUrl('9108', '&compact=1&kver=v1&tf=trend'));
    const okE = await spinUntil(e1.page, () => typeof tvOn === 'function' && tvOn() && typeof currentChart === 'object' && Array.isArray(currentChart.bars) && currentChart.bars.length > 50 && !currentChart.loadingToken, null, 25000);
    await spin(e1.page, 15000);
    check('E1 走勢圖開著：回補 0 次（擱著）', okE && fbCode('9108') === 0, { okE, fb: perDay('9108') });
    await e1.page.evaluate(() => chartGoTf('m5'));
    await spin(e1.page, 3000);
    check('E2 回 5 分K：擱著的回補這時送出，四天各 1 次', allOne('9108'), perDay('9108'));
    await e1.page.evaluate(() => chartGoTf('trend'));
    await spin(e1.page, 3000);
    await e1.page.evaluate(() => chartGoTf('m5'));
    await spin(e1.page, 20000);
    check('E3 走勢圖、5 分K 再切一次：回補 0 次新的', allOne('9108'), perDay('9108'));
    check('E4 沒有 pageerror', e1.errors.length === 0, e1.errors);
    await ctxE.close();
  } finally {
    await browser.close();
    server.close();
  }
  const fail = results.filter((r) => !r.ok).length;
  console.log('\n' + (results.length - fail) + '/' + results.length + ' 通過');
  return fail ? 1 : 0;
}
main().then((code) => process.exit(code), (err) => { console.error(String((err && err.stack) || err)); process.exit(1); });
