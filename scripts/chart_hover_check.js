// K 線圖「滑鼠指到那一根」的資訊放在哪裡的本機檢查（2026-12-04）。
// 使用者：滑鼠指到的說明原本貼在圖的右上角，會擋到最新的 K 棒 → 統一放左上角（主圖的說明框、成交量副圖的數字都一樣）。
// 不連線上：載入 src/index.js 那個 Worker，用本機小伺服器開「只有 K 線圖」的那一頁（?embed=chart），日K 回假資料，
// 用 Playwright 把滑鼠移到最右邊一根有說明的 K 棒上，量說明框跟成交量數字畫在哪裡。
// 2026-12-27：電腦內定改開「樓梯版」，它的說明框放在標題列上面（stair_look_check.js 另外量），這支固定量布林版
// 跑法：node build/assemble.js && node scripts/chart_hover_check.js      （要有 Playwright＋Chromium；Claude 雲端環境內建）
// 要留截圖：SHOTS=/某個資料夾 node scripts/chart_hover_check.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700)));
}

// ---- 假日K：一波一波上上下下（才會有翻多／翻空、B／S 這些說明），每隔一陣子爆量 ----
function fakeDailyBars(n){
  const bars = [];
  const day = new Date(Date.UTC(2026, 11, 4));   // 最後一根 2026-12-04（五）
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

async function openChart(browser, viewport, extraQuery, wantVolume){
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 500)));
  await page.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
  // 記下成交量副圖上寫了哪些字、寫在哪裡（canvas 上的字沒有別的辦法量）
  await page.addInitScript(() => {
    window.__volTexts = [];
    const orig = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, x, y, ...rest){
      if (this.canvas && this.canvas.id === 'volumeCanvas') window.__volTexts.push({ t: String(t), x, align: this.textAlign, w: this.measureText(String(t)).width });
      return orig.call(this, t, x, y, ...rest);
    };
  });
  await page.clock.setFixedTime(new Date('2026-12-04T17:00:00+08:00'));
  await page.goto(base + '/?embed=chart&code=2330&name=' + encodeURIComponent('台積電') + '&tf=daily&kver=boll' + (extraQuery || ''), { waitUntil: 'domcontentloaded' });
  try { await page.waitForFunction(() => typeof currentChart === 'object' && currentChart.tf === 'daily' && Array.isArray(currentChart.bars) && currentChart.bars.length > 100 && !!chartKitData(), null, { timeout: 15000 }); }
  catch (_){ throw new Error('K 線圖沒有畫出來' + (errors.length ? '：' + errors[0] : '')); }
  await page.waitForTimeout(600);
  // 成交量副圖內定是關的（2026-11-30 使用者），這裡按「開啟」才量得到它的字
  if (wantVolume){
    await page.evaluate(() => { if (!chartVolOn()) document.getElementById('volPanelToggle').click(); });
    await page.waitForFunction(() => { const c = document.getElementById('volumeCanvas'); return !!c && c.getBoundingClientRect().width > 0; }, null, { timeout: 5000 });
    await page.waitForTimeout(200);
  }
  return { context, page, errors };
}

// 把滑鼠移到「畫面上最右邊那一根有說明的 K 棒」，回說明框、主圖、成交量數字的位置
async function hoverLastNoted(page){
  const geo = await page.evaluate(() => {
    const all = currentChart.bars, r = visibleRange(all.length), c = document.getElementById('klineCanvas').getBoundingClientRect();
    const plotW = c.width - PAD.left - PAD.right, slots = chartSlots(r.count), noted = [];
    for (let i = 0; i < r.count; i++){ let n = []; try { n = kitHoverNotes(r.start + i); } catch (_){} if (n.length) noted.push(i); }
    return { count: r.count, start: r.start, noted, padL: PAD.left, padR: PAD.right, plotW, slots, canvas: { left: c.left, top: c.top, width: c.width, height: c.height } };
  });
  if (!geo.noted.length) throw new Error('假資料裡畫面上沒有任何一根 K 棒有說明');
  const i = geo.noted[geo.noted.length - 1];
  const x = geo.canvas.left + geo.padL + geo.plotW * (i + 0.5) / geo.slots, y = geo.canvas.top + geo.canvas.height * 0.6;
  await page.mouse.move(x - 3, y - 3);
  await page.evaluate(() => { window.__volTexts.length = 0; });
  await page.mouse.move(x, y);
  await page.waitForFunction(() => { const el = document.getElementById('kitHoverTipBox'); return !!el && !el.hidden; }, null, { timeout: 5000 });
  await page.waitForTimeout(250);
  const seen = await page.evaluate((idx) => {
    const el = document.getElementById('kitHoverTipBox'), b = el.getBoundingClientRect();
    const vc = document.getElementById('volumeCanvas'), vr = vc ? vc.getBoundingClientRect() : null;
    const r = visibleRange(currentChart.bars.length);
    // 2026-12-25：每一種記號顏色放在黑底說明框裡都要看得到（對比 4.5 以上）；深灰就是「假突破？」那一種
    const lum = (c) => c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, k) => s + v * [0.2126, 0.7152, 0.0722][k], 0), rgb = (t) => (t.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const d0 = document.createElement('div'), bg = lum(rgb(getComputedStyle(el).backgroundColor)); el.appendChild(d0);
    const ink = ['#475569', '#1e3a8a', '#7c3aed', '#15803d', '#b91c1c', '#000000'].map((c) => { d0.style.color = kitTipInk(c); return Math.round((lum(rgb(getComputedStyle(d0).color)) + 0.05) / (bg + 0.05) * 10) / 10; }); d0.remove();
    const real = [...el.children].map((x) => Math.round((lum(rgb(getComputedStyle(x).color)) + 0.05) / (bg + 0.05) * 10) / 10);
    return { ink, real, bright: kitTipInk('#fde68a'), tip: { left: b.left, right: b.right, top: b.top, bottom: b.bottom, text: el.innerText.slice(0, 80) }, hoverIndex: currentChart.hoverIndex,
      vol: vr && vr.width ? { width: vr.width, texts: window.__volTexts.slice(), hoverVolume: Math.round(currentChart.bars[r.start + idx].volume) } : null };
  }, i);
  return { geo, i, ...seen };
}

async function scenario(browser, label, viewport, extraQuery, wantVolume){
  let ctx = null;
  try {
    ctx = await openChart(browser, viewport, extraQuery, wantVolume);
    const { page, errors } = ctx;
    const s = await hoverLastNoted(page);
    if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, label.replace(/[^\w一-鿿]+/g, '_') + '.png') }); }
    const plotLeft = s.geo.canvas.left + s.geo.padL, plotRight = s.geo.canvas.left + s.geo.canvas.width - s.geo.padR;
    check(label + '：滑鼠移到有說明的 K 棒，說明框有跳出來', s.hoverIndex === s.i && s.tip.text.length > 0, s);
    check(label + '：說明框貼在圖的左邊（跟 K 線區的左緣對齊）', Math.abs(s.tip.left - plotLeft) <= 2, { tipLeft: s.tip.left, plotLeft });
    check(label + '：說明框在圖的最上面（上緣外面或裡面最上面）', s.tip.top >= s.geo.canvas.top - (s.tip.bottom - s.tip.top) - 3 && s.tip.top <= s.geo.canvas.top + 3, { tipTop: s.tip.top, tipBottom: s.tip.bottom, canvasTop: s.geo.canvas.top });
    check(label + '：說明框沒有蓋到圖最右邊四分之一（最新的 K 棒在那裡）', s.tip.right <= plotLeft + (plotRight - plotLeft) * 0.75 + 1, { tipRight: s.tip.right, limit: plotLeft + (plotRight - plotLeft) * 0.75 });
    check(label + '：說明框的字夠亮（黑底看得到），本來就亮的顏色不改', s.real.length > 0 && s.real.concat(s.ink).every((v) => v >= 4.4) && s.bright === '#fde68a', { real: s.real, ink: s.ink, bright: s.bright });
    check(label + '：說明框整個在視窗裡面', s.tip.left >= 0 && s.tip.right <= viewport.width && s.tip.top >= 0, s.tip);
    if (!wantVolume){ /* 看盤版面的格子（第一版）沒有成交量副圖 */ }
    else if (s.vol){
      const texts = s.vol.texts.filter((t) => t.t.indexOf('量') === 0);
      const leftEdge = (t) => (t.align === 'right' ? t.x - t.w : t.align === 'center' ? t.x - t.w / 2 : t.x);
      const hoverText = texts.filter((t) => t.t.indexOf('量 ' + s.vol.hoverVolume + '張') === 0);
      check(label + '：成交量副圖有寫滑鼠那一根的量', hoverText.length > 0, { want: s.vol.hoverVolume, texts });
      check(label + '：成交量副圖的字都寫在左上角（不寫在右上角）', texts.length > 0 && texts.every((t) => leftEdge(t) < s.vol.width / 2 && leftEdge(t) + t.w < s.vol.width * 0.75), { width: s.vol.width, texts });
    } else check(label + '：成交量副圖有畫出來', false, '找不到成交量副圖');
    check(label + '：沒有程式錯誤', errors.length === 0, errors);
  } catch (err){
    check(label + '（整段跑不完）', false, String((err && err.message) || err).split('\n')[0]);
  } finally { if (ctx) await ctx.context.close(); }
}

async function main(){
  pageHtml = await renderHome();
  const server = await startServer();
  const browser = await chromium.launch();
  try {
    await scenario(browser, '獨立 K 線圖視窗 1280×800', { width: 1280, height: 800 }, '', true);
    await scenario(browser, '看盤版面的一格 640×460', { width: 640, height: 460 }, '&compact=1', false);
  } finally { await browser.close(); server.close(); }
  const failed = results.filter((r) => !r.ok);
  console.log('\n' + (failed.length ? '沒過 ' + failed.length + ' 項（共 ' + results.length + ' 項）' : '全部通過：' + results.length + ' 項'));
  process.exit(failed.length ? 1 : 0);
}
main().catch((err) => { console.error('檢查跑不起來：' + String((err && err.stack) || err)); process.exit(1); });
