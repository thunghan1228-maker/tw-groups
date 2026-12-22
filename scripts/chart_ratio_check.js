// K 線圖比例照 XQ 的本機檢查（2026-12-22）。
// 使用者：「K 棒都擠在一起、畫面太小，都看不清楚，比例要照 XQ」→ 主圖佔全部格子約一半、一開圖 156 根、右邊說明框那一欄最多 19%、
//   蔡老師版 K 棒疊在粗線上面、一般 K 線視窗一打開就看得到整張主圖、VWAP 離太遠不把 K 棒壓扁；手機、iPad 照舊。
// 不連線上：載入 src/index.js 那個 Worker，用本機小伺服器開「只有 K 線圖」那一頁（?embed=chart），日K／5 分K 回假資料。
// 跑法：node build/assemble.js && node scripts/chart_ratio_check.js      （要有 Playwright＋Chromium）
//   RATIO_HTML=/某個/舊頁面.html 可以拿別份網頁來驗（確認這支檢查真的抓得到舊問題）
'use strict';
const http = require('http'), fs = require('fs');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600)));
}
const mkRnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const r2 = (x) => Math.round(x * 100) / 100;
function tradeDates(n){
  const day = new Date(Date.UTC(2026, 11, 4)), out = [];   // 最後一天 2026-12-04（五）
  while (out.length < n){ const wd = day.getUTCDay(); if (wd !== 0 && wd !== 6) out.unshift(day.toISOString().slice(0, 10)); day.setUTCDate(day.getUTCDate() - 1); }
  return out;
}
function series(stamps, amp){
  let prev = 100; const rnd = mkRnd(7);
  return stamps.map((ts, i) => {
    const close = r2(100 + amp * (18 * Math.sin(i / 19) + 9 * Math.sin(i / 7.1) + (rnd() - 0.5) * 6)), open = r2(prev + (rnd() - 0.5) * 1.5 * amp);
    const b = { ts, open, high: r2(Math.max(open, close) + rnd() * 1.6 * amp), low: r2(Math.min(open, close) - rnd() * 1.6 * amp), close, volume: Math.round((4000 + rnd() * 3000) * (i % 17 === 0 ? 4.2 : 1)), ref: prev };
    prev = close; return b;
  });
}
const DAILY = series(tradeDates(330), 1);
const M5 = series([].concat(...tradeDates(12).map((d) => Array.from({ length: 54 }, (_, k) => { const m = 9 * 60 + 5 * k; return d + 'T' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ':00+08:00'; }))), 0.2);

let pageHtml = '', base = '';
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost'), J = (x) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); };
    if (u.pathname === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(pageHtml); return; }
    if (u.pathname.startsWith('/api/bars1d/')) return J({ status: 'ok', bars: DAILY });
    if (/^\/api\/(bars5range|bars)\//.test(u.pathname)) return J({ status: 'ok', bars: u.pathname.includes('range') ? M5 : M5.slice(-54) });
    if (u.pathname.startsWith('/api/')) return J({});
    res.writeHead(404); res.end('not found');
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; ok(server); }));
}

async function open(browser, ctxOpts, query, store){
  const context = await browser.newContext({ ...ctxOpts, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }), page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 400)));
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  if (store) await page.addInitScript((kv) => { try { if (!sessionStorage.getItem('seeded')){ sessionStorage.setItem('seeded', '1'); Object.entries(kv).forEach(([k, v]) => localStorage.setItem(k, v)); } } catch (_){} }, store);
  await page.clock.setFixedTime(new Date('2026-12-04T17:00:00+08:00'));
  await ready(page, query);
  return { context, page, errors };
}
async function ready(page, query){
  await page.goto(base + '/?embed=chart&code=9901&name=' + encodeURIComponent('測試股') + query, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.toast{display:none !important}' });
  await page.waitForFunction(() => { try { return currentChart.isRealBars && currentChart.bars.length > 100 && (!kitEff().on || !!chartKitData()); } catch (_){ return false; } }, null, { timeout: 20000 });
  await page.waitForTimeout(700);
  await page.evaluate(() => { redrawAll(); redrawAll(); });   // 說明框多寬要畫過一次才知道
  await page.waitForTimeout(300);
}
// 量這張圖：根數、每根幾像素、右欄、主圖佔幾成、說明框有沒有互相蓋住／蓋到 K 棒
const measure = (page) => page.evaluate(() => {
  const g = currentChart, n = g.bars.length, r = visibleRange(n), cv = document.getElementById('klineCanvas'), kc = cv.getBoundingClientRect(), plotW = kc.width - PAD.left - PAD.right, slot = plotW / chartSlots(r.count);
  const pw = document.querySelector('.chart-canvas-wrap.price-wrap').getBoundingClientRect(), ids = ['kitTrendBlock', 'kitTowerBlock', 'forcePanelWrap', 'kitPowerBlock', 'kitLampBlock', 'kitChipBlock', 'kitMcBlock'];
  const grow = (el) => (el ? parseFloat(getComputedStyle(el).flexGrow) || 0 : 0), was = ids.map((id) => { const e = document.getElementById(id), h = !!(e && e.hidden); if (h) e.hidden = false; return h; });
  const main = grow(document.querySelector('#chartModalInner > .price-wrap')), subs = ids.map((id) => grow(document.getElementById(id)));   // 七格副圖全開時的比例
  ids.forEach((id, i) => { if (was[i]) document.getElementById(id).hidden = true; });
  const bx = (g._mrlBoxes || []).map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h })), lastX = PAD.left + slot * r.count;
  let over = 0; bx.forEach((a, i) => bx.slice(i + 1).forEach((b) => { if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) over++; }));
  return { n, count: r.count, last: r.start + r.count >= n, slot: +slot.toFixed(2), plotW, col: g.mrlColPx || 0, share: +(main / (main + subs.reduce((a, b) => a + b, 0)) * 100).toFixed(1), boxes: bx.length, over, cover: bx.filter((b) => b.x < lastX - 1).length, bottom: Math.round(kc.bottom), vh: innerHeight, scroll: document.getElementById('chartModalInner').scrollTop, gap: typeof KIT_TOPDOT_GAP === 'number' ? KIT_TOPDOT_GAP : 0 };
});
// 每根 K 棒實體正中間那一點是不是 K 棒的顏色（被粗線蓋住就不是）
const candleSeen = (page) => page.evaluate(() => {
  const g = currentChart, r = visibleRange(g.bars.length), cv = document.getElementById('klineCanvas'), dpr = cv.width / cv.clientWidth, y = g.yAt || null, plotW = cv.clientWidth - PAD.left - PAD.right, slot = plotW / chartSlots(r.count), ctx = cv.getContext('2d');
  const is = (p, c) => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) + Math.abs(p[2] - c[2]) < 40;
  let hit = 0, all = 0;
  for (let i = 0; i < r.count; i++){
    const x = Math.round((PAD.left + slot * (i + 0.5)) * dpr), col = ctx.getImageData(x, 0, 1, cv.height).data; let ok = false;
    for (let k = 0; k < cv.height && !ok; k++) ok = is([col[k * 4], col[k * 4 + 1], col[k * 4 + 2]], [208, 32, 42]) || is([col[k * 4], col[k * 4 + 1], col[k * 4 + 2]], [18, 132, 58]);
    all++; if (ok) hit++;
  }
  return { hit, all };
});
async function wheel(page, dy, times){
  const b = await page.locator('#klineCanvas').boundingBox();
  await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.5);
  for (let i = 0; i < times; i++){ await page.mouse.wheel(0, dy); await page.waitForTimeout(35); }
  await page.waitForTimeout(450);
}
async function drag(page, dx){   // 按住左鍵橫拉
  const b = await page.locator('#klineCanvas').boundingBox(), x = b.x + b.width * 0.35, y = b.y + b.height * 0.5;
  await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 6; i++){ await page.mouse.move(x + dx * i / 6, y); await page.waitForTimeout(25); } await page.mouse.up(); await page.waitForTimeout(250);
}
const view = (page) => page.evaluate(() => { const r = visibleRange(currentChart.bars.length); return { start: r.start, count: r.count, n: currentChart.bars.length }; });
// 畫布實際像素高跟顯示高度一不一樣（不一樣＝舊的圖被拉長、壓扁）
const stretch = (page) => page.evaluate(() => { const c = document.getElementById('klineCanvas'); return { shown: Math.round(c.getBoundingClientRect().height * devicePixelRatio), drawn: c.height }; });
const saved = (page) => page.evaluate(() => localStorage.getItem(KVIEW_KEY + 'daily'));

const W = '&tf=daily&kver=wen', PC = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
const T = {
  '看盤 1×1': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), W + '&compact=1'), m = await measure(page), c = await candleSeen(page);
    check(n + '：一開圖 156 根、每根至少 8 像素、看得到最新一根', m.count === 156 && m.slot >= 8 && m.last, m);
    check(n + '：七格副圖全開時主圖佔一半以上', m.share >= 50, m.share);
    check(n + '：說明框那一欄不超過主圖寬 19%、框不互相蓋住、不蓋 K 棒', m.boxes > 0 && m.col > 0 && m.col <= m.plotW * 0.19 + 1 && !m.over && !m.cover, m);
    check(n + '：K 棒畫在粗線上面（九成五以上看得到 K 棒的顏色）', c.hit >= c.all * 0.95, c);
    // 往回拉看以前：說明框收起來、右邊不留欄
    await page.evaluate(() => { currentChart.viewCount = 150; currentChart.viewStart = 20; redrawAll(); });
    const p = await measure(page); check(n + '：往回拉看以前的，右邊不留欄、不畫說明框', p.col === 0 && p.boxes === 0, p);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '看盤 2×1': async (br, n) => {
    const { context, page, errors } = await open(br, PC(945, 880), W + '&compact=1'), m = await measure(page);
    check(n + '：每根至少 6 像素、說明框不互相蓋住、不蓋 K 棒', m.slot >= 5.9 && m.count <= 156 && m.boxes > 0 && !m.over && !m.cover && m.col <= m.plotW * 0.19 + 1, m);
    check(n + '：主圖佔一半以上、沒有程式錯誤', m.share >= 50 && !errors.length, { share: m.share, errors }); await context.close();
  },
  '看盤 2×2': async (br, n) => {
    const { context, page, errors } = await open(br, PC(945, 430), W + '&compact=1'), m = await measure(page);
    check(n + '：每根至少 6 像素、說明框不互相蓋住、不蓋 K 棒', m.slot >= 5.9 && m.boxes > 0 && !m.over && !m.cover, m);
    check(n + '：最上面八排點排密一點（6 像素）、主圖佔五成五以上', m.gap === 6 && m.share >= 55, m);
    const one = await page.evaluate(() => { const e = document.getElementById('regStrip'); return e && !e.hidden ? e.getBoundingClientRect().height : 0; });
    check(n + '：盤別只留一行、沒有程式錯誤', one > 0 && one < 34 && !errors.length, { one, errors }); await context.close();
  },
  '一般視窗 1000×680': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1000, 680), W), m = await measure(page);
    check(n + '：一打開不用捲就看得到整張主圖', m.scroll === 0 && m.bottom <= m.vh, m);
    check(n + '：只放最近一段（每根至少 6 像素）', m.count < m.n && m.slot >= 5.9, m);
    const s0 = await stretch(page);   // 外框內距讓畫布本來就差固定幾個像素：比的是標題列變高前後差一不一樣
    const h0 = await page.evaluate(() => document.querySelector('.price-wrap').getBoundingClientRect().height);
    await page.evaluate(() => { document.getElementById('chartInfoBar').style.minHeight = '96px'; }); await page.waitForTimeout(350);
    const st = await stretch(page), h1 = await page.evaluate(() => document.querySelector('.price-wrap').getBoundingClientRect().height);
    check(n + '：標題列變高時主圖跟著重畫，不會被拉長壓扁', Math.abs((st.drawn - st.shown) - (s0.drawn - s0.shown)) <= 1 && h1 < h0, { s0, st, h0, h1 });
    await page.evaluate(() => { document.getElementById('chartInfoBar').style.minHeight = ''; }); await page.waitForTimeout(300);
    const h2 = await page.evaluate(async () => { const g = document.getElementById('cmSettingsToggle'); g.click(); await new Promise((k) => setTimeout(k, 350)); const open = !document.getElementById('maControls').hidden; g.click(); await new Promise((k) => setTimeout(k, 350)); return { open, h: document.querySelector('.price-wrap').getBoundingClientRect().height }; });
    check(n + '：開過設定再關掉，主圖高度不會變矮', h2.open && Math.abs(h2.h - h0) <= 2, { h0, h2 });
    const play = await page.evaluate(() => { const e = document.querySelector('#regStrip .rg-play'), c = [...document.querySelectorAll('#regStrip .rg-c')]; return e ? { w: e.clientWidth, full: e.scrollWidth, c: c.map((x) => [x.clientWidth, x.scrollWidth]) } : null; });
    check(n + '：盤別那一行先縮條件，操作建議留著', !!play && (play.w >= play.full - 1 || play.c.every((x) => x[0] < x[1] * 0.4)), play);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '一般視窗大': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), W), m = await measure(page);
    check(n + '：一開圖 156 根', m.count === 156, m);
    const v0 = await view(page); await drag(page, 420); const v1 = await view(page);
    check(n + '：沒縮放過也能用滑鼠往右拖看以前的', v1.start < v0.start - 15 && v1.count === v0.count, { v0, v1 });
    const c0 = await page.locator('#klineCanvas').boundingBox(); await page.mouse.dblclick(c0.x + c0.width * 0.3, c0.y + c0.height * 0.5); await page.waitForTimeout(250); const v2 = await view(page);
    check(n + '：連點兩下回到最新一段', v2.start === v0.start && v2.count === v0.count, v2);
    await wheel(page, 120, 1); const z = await measure(page);
    check(n + '：滾輪縮小是從 156 根接著變多，不會跳到全部', z.count > 156 && z.count < 200, z);
    await wheel(page, 120, 8); const a = await measure(page), s = await saved(page);
    check(n + '：縮到看全部會記住「全部」', a.count === a.n && Number(s) >= a.n, { count: a.count, s });
    await ready(page, W); const b = await measure(page);
    check(n + '：換一張圖照樣是全部（不會被一次性整理清掉）', b.count === b.n, b);
    await ready(page, W + '&compact=1'); const cell = await measure(page);
    check(n + '：大張圖選的「看全部」不會帶到看盤版面的格子', cell.count === 156, cell);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '以前記住的根數': async (br, n) => {
    const x = await open(br, PC(1900, 940), W, { kViewBars_daily: '300' }), m = await measure(x.page);
    check(n + '：比 XQ 還多根的忘掉一次 → 156 根', m.count === 156, m); await x.context.close();
    const y = await open(br, PC(1900, 940), W, { kViewBars_daily: '80' }), k = await measure(y.page);
    check(n + '：放大過的（80 根）照舊', k.count === 80, k); await y.context.close();
  },
  '5 分K 一般視窗': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), '&tf=m5&kver=wen'), m = await measure(page);
    check(n + '：一開圖三天 162 根', m.count === 162 && m.n > 300, m);
    await page.evaluate(() => document.querySelector('[data-cm-days="60"]').click());
    await page.waitForTimeout(1500); await page.waitForFunction(() => currentChart.isRealBars && currentChart.bars.length > 100, null, { timeout: 15000 });
    await page.waitForTimeout(600); const d = await measure(page);
    check(n + '：按「幾天」就整段顯示', d.count === d.n && d.n > 300, d);
    await page.evaluate(() => { currentChart.viewCount = null; currentChart.viewStart = 0; redrawAll(); document.querySelector('[data-cm-days="60"]').click(); });
    await page.waitForTimeout(300); const again = await measure(page);
    check(n + '：按亮著的那顆「幾天」也會整段攤開', again.count === again.n, again);
    const leak = await page.evaluate(() => { currentChart.kViewSkipOnce = currentChart.code + '|m5'; const t = currentChart.tfSel; currentChart.tfSel = 'daily'; currentChart.viewCount = null; kViewApply(330, true); const v = currentChart.viewCount; currentChart.tfSel = t; currentChart.kViewSkipOnce = ''; return v; });
    check(n + '：按「幾天」還沒載完就換週期，不會帶到別的週期', leak === null, leak);
    // VWAP 離 K 棒太遠：不拉進價格範圍
    const v = await page.evaluate(() => {
      const sp = () => { redrawAll(); return currentChart.lastRange || null; };
      const cv = document.getElementById('klineCanvas'), seen = () => { let t = Infinity, b = -1; const c = cv.getContext('2d'), d = c.getImageData(0, 0, cv.width, cv.height).data; for (let y = 0; y < cv.height; y++) for (let x = 60; x < cv.width * 0.75; x += 2){ const k = (y * cv.width + x) * 4; if (Math.abs(d[k] - 208) + Math.abs(d[k + 1] - 32) + Math.abs(d[k + 2] - 42) < 30 || Math.abs(d[k] - 18) + Math.abs(d[k + 1] - 132) + Math.abs(d[k + 2] - 58) < 30){ if (y < t) t = y; if (y > b) b = y; } } return (b - t) / cv.height; };
      currentChart.vwapOn = true; currentChart.viewCount = null; sp(); const near = seen(), keep = computeVWAP; window.computeVWAP = (all) => keep(all).map((x) => (x == null ? x : x * 1.6)); try { computeVWAP = window.computeVWAP; } catch (_){}
      sp(); const far = seen(); try { computeVWAP = keep; } catch (_){} return { near, far };
    });
    check(n + '：VWAP 離很遠時 K 棒不會被壓扁', v.near > 0.3 && v.far > v.near * 0.75, v);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '布林版': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), '&tf=daily&kver=boll&compact=1'), m = await measure(page);
    check(n + '：一開圖 156 根、說明框不互相蓋住、不蓋 K 棒', m.count === 156 && !m.over && !m.cover, m);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '手機': async (br, n) => {
    const { defaultBrowserType, ...ip } = devices['iPhone 13'], { context, page, errors } = await open(br, ip, W + '&compact=1&mobile=1'), m = await measure(page), old = await page.evaluate(() => Math.min(currentChart.bars.length, chartTouchDefaultCount(currentChart.bars.length)));
    check(n + '：根數照舊（手機那一套）、不留右欄、八排點間距照舊', m.count === old && m.col === 0 && m.gap === 10, { m, old });
    const same = await page.evaluate(() => ['kitMcBlock', 'kitChipBlock', 'forcePanelWrap'].map((id) => { const e = document.getElementById(id), h = e.hidden; e.hidden = false; const f = getComputedStyle(e).flexGrow; e.hidden = h; return f; }).join());
    check(n + '：四燈獎那格的比例照舊（54）、K 棒顏色照舊', same.startsWith('54,') && await page.evaluate(() => { const c = document.getElementById('klineCanvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 208 && d[i + 1] === 32 && d[i + 2] === 42) k++; return k === 0; }), same);
    check(n + '：沒有套到電腦的緊湊樣式', await page.evaluate(() => !document.body.classList.contains('chart-xq') && !document.body.classList.contains('chart-short') && !document.body.classList.contains('chart-tight')));
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  'iPad 舊版面': async (br, n) => {   // 不是手機殼，是電腦那套看盤版面、但用手指
    const { defaultBrowserType, ...ip } = devices['iPad Pro 11 landscape'], { context, page, errors } = await open(br, ip, W + '&compact=1'), m = await measure(page);
    const st = await page.evaluate(() => ({ xq: document.body.classList.contains('chart-xq'), grow: getComputedStyle(document.querySelector('#chartModalInner > .price-wrap')).flexGrow, tight: document.body.classList.contains('chart-tight') }));
    check(n + '：主圖比例、根數照舊', !st.xq && ['298', '560'].includes(st.grow) && m.count === await page.evaluate(() => Math.min(currentChart.bars.length, chartTouchDefaultCount(currentChart.bars.length))) && m.col === 0 && !errors.length, { st, m, errors }); await context.close();
  },
};
(async () => {
  pageHtml = process.env.RATIO_HTML ? fs.readFileSync(process.env.RATIO_HTML, 'utf8') : await renderHome();
  const server = await startServer(), browser = await chromium.launch(), names = Object.keys(T).filter((k) => !process.env.ONLY || k.includes(process.env.ONLY));
  const work = names.slice(), lane = async () => { for (let k; (k = work.shift()); ){ try { await T[k](browser, k); } catch (e){ check(k + '（整段跑不完）', false, String((e && e.message) || e).split('\n')[0]); } } };
  await Promise.all([lane(), lane()]);
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log('\n' + (bad ? '❌ ' + bad + ' 項沒過' : '✅ 全部通過') + '（' + (results.length - bad) + '／' + results.length + '）');
  process.exit(bad ? 1 : 0);
})();
