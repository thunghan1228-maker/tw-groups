// K 線圖「營收卡」鈕（2026-12-20 使用者：多空工具右邊加營收卡，點下去看營收圖跟數據）的本機檢查。
// 看盤版面格子裡看不到右上角的「📊 營收」，所以在版本／設定／K棒／多空工具那一排的最後面加一顆「營收卡」。
// 查：五個版本都有、緊接在多空工具右邊同一排；只有個股才有（ETF、期貨、指數、6 碼權證沒有）；點了開這檔的營收卡、只問一次後端；
// 在別的頁面裡（看盤版面格子＝iframe）點，營收卡開在外面那一頁（叫外面的 openRevChart），格子裡不另外開；加了這顆以後那一排不會多換一行。
// 不連線上：載入 src/index.js 產生首頁，用本機小伺服器開「只有 K 線圖」那一頁（?embed=chart），後端全回假資料。代號都是編的（91xx）。
// 跑法：node build/assemble.js && node scripts/kline_rev_btn_check.js      （要有 Playwright＋Chromium）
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

// ───────── 假資料：日K（120 根） ─────────
function daily(n, last){
  const out = [], day = new Date(Date.UTC(2026, 11, 15));
  let p = last * 0.95;
  while (out.length < n){
    const wd = day.getUTCDay();
    if (wd !== 0 && wd !== 6){ const c = p + Math.sin(out.length / 5); out.unshift({ ts: day.toISOString().slice(0, 10), open: p, high: Math.max(p, c) + 1, low: Math.min(p, c) - 1, close: c, volume: 3000 + out.length * 7 }); p = c; }
    day.setUTCDate(day.getUTCDate() - 1);
  }
  return out;
}
const CODES = ['9101', '9102', '9105A', '00991', '0091', '091234', 'TXF', 'IDX_TAIEX'];
const BARS = {};
CODES.forEach((c, i) => { BARS[c] = daily(120, 100 + i); });
const RC = {};   // revenue-chart 被問的次數（代號 → 次數）

let pageHtml = '', base = '';
// /host：假的「外面那一頁」——放一個 K 線 iframe，自己有 openRevChart（記下被叫的代號），跟看盤版面一樣
const HOST = '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#111"><script>window.__rev = []; window.openRevChart = function (c, n){ window.__rev.push([c, n].join(",")); };</script>'
  + '<iframe id="f" style="width:1000px;height:640px;border:0" src="/?embed=chart&code=9102&name=%E6%B8%AC%E4%BA%8C&tf=daily&kver=boll&compact=1"></iframe></body>';
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost'), p = u.pathname;
    const j = (o) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
    if (p === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(pageHtml); return; }
    if (p === '/host'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(HOST); return; }
    let m;
    if ((m = /^\/api\/bars1d\/(\w+)$/.exec(p)) && BARS[m[1]]) return j({ status: 'ok', bars: BARS[m[1]] });
    if (p === '/api/revenue-chart'){ const c = String(u.searchParams.get('code') || ''); RC[c] = (RC[c] || 0) + 1; return j({ status: 'error', message: '測試：沒有資料' }); }
    if (p.startsWith('/api/')) return j({});
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; resolve(server); }));
}

async function newCtx(browser, vw, vh){
  const context = await browser.newContext({ viewport: { width: vw || 1400, height: vh || 860 }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await context.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
  return context;
}
async function openPage(context, url){
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 500)));
  await page.goto(base + url, { waitUntil: 'domcontentloaded' });
  return { page, errors };
}
const chartUrl = (code, extra) => '/?embed=chart&code=' + code + '&name=' + encodeURIComponent('測試' + code) + '&tf=daily' + (extra || '');
const loadedFn = (code) => typeof currentChart === 'object' && currentChart.code === code && Array.isArray(currentChart.bars) && currentChart.bars.length > 50 && !currentChart.loadingToken;
async function waitLoaded(frame, code){ try { await frame.waitForFunction(loadedFn, code, { timeout: 25000 }); await frame.waitForTimeout(600); return true; } catch (_){ return false; } }
// 那一排：版本鈕、多空工具、營收卡的位置
const rowInfo = (frame) => frame.evaluate(() => {
  const q = (s) => document.querySelector('#maLegend ' + s), box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), r: Math.round(r.right), w: Math.round(r.width) }; };
  const rev = q('[data-kit-rev]'), kit = q('[data-kit-toggle]');
  return { rev: box(rev), kit: box(kit), text: rev ? rev.textContent : null, afterKit: !!(rev && kit && kit.nextElementSibling === rev), bg: rev ? getComputedStyle(rev).backgroundColor : null,
    legendH: Math.round(document.getElementById('maLegend').getBoundingClientRect().height), vw: innerWidth };
});
const hasBtn = (frame) => frame.evaluate(() => !!document.querySelector('#maLegend [data-kit-rev]'));

async function main(){
  pageHtml = await renderHome();
  const server = await startServer();
  const browser = await chromium.launch();
  try {
    // ── A：單張 K 線圖，五個版本 ──
    for (const v of ['boll', 'v1', 'wen', 'rsi', 'all']){
      const ctx = await newCtx(browser);
      const { page, errors } = await openPage(ctx, chartUrl('9101', '&kver=' + v));
      const ok = await waitLoaded(page, '9101');
      const r = await rowInfo(page);
      check('A1 ' + v + '：K 線載入、多空工具右邊緊接一顆「營收卡」，同一排、深藍底', ok && r.text === '營收卡' && r.afterKit && r.rev && r.kit && Math.abs(r.rev.y - r.kit.y) <= 2 && r.rev.x >= r.kit.r && r.bg === 'rgb(30, 58, 138)', r);
      check('A2 ' + v + '：沒有 pageerror', errors.length === 0, errors);
      await ctx.close();
    }
    // ── B：點了開營收卡（單張圖：沒有外面那一頁 → 在自己這頁開） ──
    {
      const ctx = await newCtx(browser);
      const { page, errors } = await openPage(ctx, chartUrl('9101', '&kver=boll'));
      await waitLoaded(page, '9101');
      await page.click('#maLegend [data-kit-rev]');
      await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(800);
      const st = await page.evaluate(() => ({ open: !document.getElementById('rcModal').hidden, code: rcState.code, name: rcState.name }));
      check('B1 點「營收卡」：開 9101 的營收卡（名字跟著帶過去）', st.open && st.code === '9101' && st.name === '測試9101', st);
      check('B2 後端 revenue-chart 只問 9101 一次', RC['9101'] === 1 && Object.keys(RC).length === 1, RC);
      // ── C：換代號：只有個股有 ──
      await page.evaluate(() => { document.getElementById('rcModal').hidden = true; });
      for (const [c, want, why] of [['9102', true, '一般個股'], ['9105A', false, '特別股（4 碼＋英文，沒有自己的月營收）'], ['00991', false, 'ETF 00 開頭'], ['0091', false, '0 開頭（ETF）'], ['091234', false, '6 碼權證'], ['TXF', false, '期貨'], ['IDX_TAIEX', false, '指數']]){
        await page.evaluate(([c]) => openStockChart(c, '測試' + c, 'daily'), [c]);
        await waitLoaded(page, c);
        const h = await hasBtn(page);
        check('C1 ' + c + '（' + why + '）' + (want ? '有' : '沒有') + '營收卡鈕', h === want, { c, h });
      }
      check('C2 換代號的時候沒有自己去問營收（還是只有 9101 那一次）', Object.keys(RC).length === 1 && RC['9101'] === 1, RC);
      check('C3 沒有 pageerror', errors.length === 0, errors);
      await ctx.close();
    }
    // ── D：在別的頁面裡（看盤版面格子＝iframe）：叫外面那一頁的 openRevChart，格子裡不開 ──
    {
      const ctx = await newCtx(browser, 1100, 720);
      const { page, errors } = await openPage(ctx, '/host');
      const fh = await page.waitForSelector('#f');
      const f = await fh.contentFrame();
      const ok = await waitLoaded(f, '9102');
      const r = await rowInfo(f);
      check('D1 格子（compact）：有營收卡鈕、緊接多空工具、同一排、在格子寬度裡', ok && r.afterKit && r.rev && Math.abs(r.rev.y - r.kit.y) <= 2 && r.rev.r <= r.vw + 1, r);
      const before = Object.assign({}, RC);
      await f.click('#maLegend [data-kit-rev]');
      await page.waitForFunction(() => window.__rev.length > 0, null, { timeout: 8000 }).catch(() => {});
      const host = await page.evaluate(() => window.__rev.slice());
      const inner = await f.evaluate(() => !document.getElementById('rcModal').hidden);
      check('D2 點了叫外面那一頁開 9102 的營收卡（帶名字）', host.length === 1 && host[0] === '9102,測二', host);
      check('D3 格子裡面沒有另外開一張營收卡、也沒有自己去問後端', !inner && JSON.stringify(RC) === JSON.stringify(before), { inner, RC, before });
      check('D4 沒有 pageerror', errors.length === 0, errors);
      await ctx.close();
    }
    // ── E：加了這顆，那一排不會多換一行（跟藏起這顆比高度；寬、窄兩種） ──
    for (const [vw, vh] of [[1400, 860], [1024, 768], [1920, 1000]]){
      const ctx = await newCtx(browser, vw, vh);
      const { page } = await openPage(ctx, chartUrl('9101', '&kver=all'));
      await waitLoaded(page, '9101');
      const withH = (await rowInfo(page)).legendH;
      const withoutH = await page.evaluate(() => { const b = document.querySelector('#maLegend [data-kit-rev]'); b.style.display = 'none'; const h = Math.round(document.getElementById('maLegend').getBoundingClientRect().height); b.style.display = ''; return h; });
      check('E1 ' + vw + '×' + vh + '：有沒有營收卡鈕，那一排一樣高（不多換一行）', withH === withoutH, { withH, withoutH });
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  const bad = results.filter((r) => !r.ok);
  console.log(bad.length ? '\n失敗 ' + bad.length + ' 項（共 ' + results.length + ' 項）' : '\n全部通過（' + results.length + ' 項）');
  process.exit(bad.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
