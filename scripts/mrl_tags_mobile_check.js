// 手機、iPad 的 K 線圖不畫最小阻力線的說明框（參考停損點、上方關鍵點、下方關鍵點）的本機檢查（2026-12-19）。
// 使用者：手機、iPad 圖上右邊那幾個框佔版面、擋到 K 棒 → 手機和 iPad 一律不畫，也不留右邊那一欄、不寫主圖上方那一條；電腦照舊畫。
// 不連線上：載入 src/index.js 那個 Worker，用本機小伺服器開「只有 K 線圖」的那一頁（?embed=chart），日K 回假資料，
// 用 Playwright 的 iPhone／iPad 裝置（手指操作、沒有滑鼠）跟一般電腦視窗各開一次，看有沒有畫框、有沒有留右欄。
// 跑法：node build/assemble.js && node scripts/mrl_tags_mobile_check.js      （要有 Playwright＋Chromium；Claude 雲端環境內建）
// 注意：Playwright 的 hasTouch 會連 (hover:none)(pointer:coarse) 一起切過去，所以「有觸控螢幕的筆電」（主要輸入還是滑鼠）這裡沒辦法模擬，沒測。
'use strict';
const http = require('http');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700)));
}

function fakeDailyBars(n){   // 一波一波上上下下（最小阻力線才有關鍵點、停損可以寫）
  const bars = [];
  const day = new Date(Date.UTC(2026, 11, 4));
  const dates = [];
  while (dates.length < n){ const wd = day.getUTCDay(); if (wd !== 0 && wd !== 6) dates.unshift(day.toISOString().slice(0, 10)); day.setUTCDate(day.getUTCDate() - 1); }
  let prev = 100, seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  dates.forEach((ts, i) => {
    const close = Math.round((100 + 18 * Math.sin(i / 9) + 9 * Math.sin(i / 3.1) + i * 0.12 + (rnd() - 0.5) * 3) * 100) / 100;
    const open = Math.round((prev + (rnd() - 0.5) * 1.5) * 100) / 100;
    const high = Math.round((Math.max(open, close) + rnd() * 1.6) * 100) / 100, low = Math.round((Math.min(open, close) - rnd() * 1.6) * 100) / 100;
    const volume = Math.round((4000 + rnd() * 3000) * (i % 17 === 0 ? 4.2 : 1));
    bars.push({ ts, open, high, low, close, volume, ref: prev });
    prev = close;
  });
  return bars;
}
const BARS = fakeDailyBars(230);

let pageHtml = '';
let base = '';
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(pageHtml); return; }
    if (u.pathname.startsWith('/api/bars1d/')){ res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify({ status: 'ok', bars: BARS })); return; }
    if (u.pathname.startsWith('/api/')){ res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end('{}'); return; }
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; resolve(server); }));
}

async function probe(browser, label, contextOpts, query){
  const context = await browser.newContext({ ...contextOpts, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 500)));
  await page.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
  await page.clock.setFixedTime(new Date('2026-12-04T17:00:00+08:00'));
  try {
    await page.goto(base + '/?embed=chart&code=2330&name=' + encodeURIComponent('台積電') + '&tf=daily' + query, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof currentChart === 'object' && currentChart.tf === 'daily' && Array.isArray(currentChart.bars) && currentChart.bars.length > 100 && !!chartKitData(), null, { timeout: 20000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => { redrawAll(); });   // 第一次畫完才知道框多寬、要不要留右欄，再畫一次
    await page.waitForTimeout(800);
    const s = await page.evaluate(() => {
      const st = document.getElementById('mrlTagStrip'), kp = kitEff();
      return { mrlOn: !!(kp.on && kp.mrl), hidden: mrlTagsHidden(), tagW: currentChart.mrlTagW || 0, colPx: currentChart.mrlColPx || 0, boxes: (currentChart._mrlBoxes || []).length, stripShown: !!(st && !st.hidden) };
    });
    check(label + '：沒有程式錯誤', errors.length === 0, errors);
    return s;
  } catch (err){
    check(label + '（整段跑不完）', false, String((err && err.message) || err).split('\n')[0]);
    return null;
  } finally { await context.close(); }
}

async function main(){
  pageHtml = await renderHome();
  const server = await startServer();
  const browser = await chromium.launch();
  try {
    const desk = await probe(browser, '電腦（1280×800）', { viewport: { width: 1280, height: 800 } }, '&kver=boll');   // 2026-12-27 電腦內定改成樓梯版（預設不畫最小阻力線），這裡要檢查的是布林版
    if (desk){
      check('電腦：最小阻力線有開（不是空測）', desk.mrlOn, desk);
      check('電腦：說明框照舊有畫、也留了右邊那一欄', !desk.hidden && desk.boxes > 0 && desk.tagW > 0 && desk.colPx > 0, desk);
    }
    for (const [name, dev] of [['iPhone', devices['iPhone 13']], ['iPad', devices['iPad (gen 7)']]]){
      for (const [qn, q] of [['手機／iPad 的 K 線頁（mobile=1）', '&mobile=1'], ['一般頁面（手指操作的裝置）', '']]){
        const s = await probe(browser, name + '・' + qn, dev, q);
        if (!s) continue;
        check(name + '・' + qn + '：最小阻力線有開（不是空測）', s.mrlOn, s);
        check(name + '・' + qn + '：不畫說明框、不留右欄、不寫主圖上方那一條', s.hidden && s.boxes === 0 && s.tagW === 0 && s.colPx === 0 && !s.stripShown, s);
      }
    }
  } finally { await browser.close(); server.close(); }
  const failed = results.filter((r) => !r.ok);
  console.log('\n' + (results.length - failed.length) + '/' + results.length + ' 項通過' + (failed.length ? '，失敗：' + failed.map((r) => r.name).join('；') : ''));
  process.exit(failed.length ? 1 : 0);
}
main().catch((err) => { console.error(err); process.exit(1); });
