// K 線圖比例照 XQ 的本機檢查（2026-12-22；2026-12-27 使用者：「K 線一根跟一根之間的距離太大、很鬆散，要照老師的密度」→ 一開圖改成每根約 5.4 像素、很寬的圖最多 7，根數照寬度算）。
// 使用者：「K 棒都擠在一起、畫面太小，都看不清楚，比例要照 XQ」→ 主圖佔全部格子約一半、右邊說明框那一欄最多 19%、
//   蔡老師版 K 棒疊在粗線上面、一般 K 線視窗一打開就看得到整張主圖、VWAP 離太遠不把 K 棒壓扁；手機、iPad 照舊。
// 不連線上：載入 src/index.js 那個 Worker，用本機小伺服器開「只有 K 線圖」那一頁（?embed=chart），日K／5 分K 回假資料。
// 跑法：node build/assemble.js && node scripts/chart_ratio_check.js      （要有 Playwright＋Chromium）
//   RATIO_HTML=/某個/舊頁面.html 可以拿別份網頁來驗（確認這支檢查真的抓得到舊問題）
'use strict';
const http = require('http'), fs = require('fs');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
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
  let main = grow(document.querySelector('#chartModalInner > .price-wrap')), subs = ids.map((id) => grow(document.getElementById(id)));   // 七格副圖全開時的比例（手機、iPad 那一套）
  ids.forEach((id, i) => { if (was[i]) document.getElementById(id).hidden = true; });
  // 2026-12-23 電腦改成副圖格子：比的是現在排出來的那幾格（.slot-on），順便量每格多高、整頁有沒有超出視窗
  const slotEls = [...document.querySelectorAll('#chartModalInner > .slot-on:not([hidden])')], slotsOn = document.body.classList.contains('chart-slots'), inner = document.getElementById('chartModalInner');
  if (slotsOn){ main = grow(document.querySelector('#chartModalInner > .price-wrap')); subs = slotEls.map(grow); }
  const bx = (g._mrlBoxes || []).map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h })), lastX = PAD.left + slot * r.count;
  let over = 0; bx.forEach((a, i) => bx.slice(i + 1).forEach((b) => { if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) over++; }));
  return { n, count: r.count, last: r.start + r.count >= n, slot: +slot.toFixed(2), plotW, col: g.mrlColPx || 0, share: +(main / (main + subs.reduce((a, b) => a + b, 0)) * 100).toFixed(1), boxes: bx.length, over, cover: bx.filter((b) => b.x < lastX - 1).length, bottom: Math.round(kc.bottom), vh: innerHeight, scroll: document.getElementById('chartModalInner').scrollTop, gap: typeof KIT_TOPDOT_GAP === 'number' ? KIT_TOPDOT_GAP : 0,
    slotsOn, slots: slotEls.length, slotH: slotEls.map((e) => Math.round(e.getBoundingClientRect().height)), mainH: Math.round(kc.height), fits: inner.scrollHeight <= inner.clientHeight + 1, chips: [...document.querySelectorAll('.subp-chip')].filter((e) => e.offsetParent !== null).length };
});
// 每根 K 棒實體正中間那一點是不是 K 棒的顏色（被粗線蓋住就不是）
const candleSeen = (page) => page.evaluate(() => {
  const g = currentChart, r = visibleRange(g.bars.length), cv = document.getElementById('klineCanvas'), dpr = cv.width / cv.clientWidth, y = g.yAt || null, plotW = cv.clientWidth - PAD.left - PAD.right, slot = plotW / chartSlots(r.count), ctx = cv.getContext('2d');
  const is = (p, c) => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) + Math.abs(p[2] - c[2]) < 40;
  let hit = 0, all = 0;
  for (let i = 0; i < r.count; i++){
    const x = Math.round((PAD.left + slot * (i + 0.5)) * dpr), col = ctx.getImageData(x, 0, 1, cv.height).data; let ok = false;
    for (let k = 0; k < cv.height && !ok; k++) ok = is([col[k * 4], col[k * 4 + 1], col[k * 4 + 2]], [224, 57, 79]) || is([col[k * 4], col[k * 4 + 1], col[k * 4 + 2]], [23, 134, 111]);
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
// 2027-01-02 使用者：每張 K 線圖都要 8 格副圖。矮的格子放得下幾格就幾格，其他的用主圖下面那一條「副圖 1–3／8 ▲▼」翻 → 一頁一頁翻，看過的全部記下來
// 回傳 { now 現在幾格, h 每格多高, main 主圖多高, use 主圖加副圖可以用多高（最下面那塊固定的決策表、「顯示天數」、翻頁那一條都先扣掉）, cut 最下面那格被視窗切掉幾像素, bar 那一條寫什麼, seen 翻一輪看到哪幾種 }
const slots8 = (page) => page.evaluate(async () => {
  const inner = document.getElementById('chartModalInner'), pw = inner.querySelector(':scope > .price-wrap'), els = () => [...inner.querySelectorAll(':scope > .slot-on:not([hidden])')].filter((e) => e.offsetParent), R = (e) => e.getBoundingClientRect();
  const a = els(), bar = inner.querySelector(':scope > .subp-add.pg:not([hidden])'), low = Math.min(innerHeight, R(inner).bottom), fixed = [...inner.children].filter((e) => e.offsetParent && R(e).top >= R(pw).bottom - 1 && !a.includes(e) && e !== pw && !(parseFloat(getComputedStyle(e).flexGrow) > 0) && getComputedStyle(e).position !== 'absolute').reduce((s, e) => s + e.offsetHeight, 0);
  const o = { now: a.length, h: a.map((e) => Math.round(R(e).height)), main: Math.round(R(pw).height), use: Math.round(low - R(pw).top - fixed), cut: a.length ? Math.round(R(a[a.length - 1]).bottom - innerHeight) : 0, bar: bar ? bar.querySelector('.subp-pg b').textContent : '', all: subpList().filter(subpLive).length };
  const seen = new Set(), look = () => els().forEach((e) => seen.add(e.querySelector('.subp-name').textContent)); look();
  for (let i = 0; i < 8 && bar; i++){ bar.querySelector('[data-subp-pg="1"]').click(); await new Promise((k) => setTimeout(k, 120)); look(); }
  if (bar){ subpPg = 0; redrawAll(); } o.seen = seen.size; return o;
});
const view = (page) => page.evaluate(() => { const r = visibleRange(currentChart.bars.length); return { start: r.start, count: r.count, n: currentChart.bars.length }; });
// 畫布實際像素高跟顯示高度一不一樣（不一樣＝舊的圖被拉長、壓扁）
const stretch = (page) => page.evaluate(() => { const c = document.getElementById('klineCanvas'); return { shown: Math.round(c.getBoundingClientRect().height * devicePixelRatio), drawn: c.height }; });
const saved = (page) => page.evaluate(() => localStorage.getItem(KVIEW_KEY + 'daily'));

// 手機、iPad 舊版面：不是電腦那套格子，原本的副圖照舊；2027-01-02 起下面多出自己挑的那幾格（沒挑過＝先放 8 種），放不下的用同一條翻，主圖至少 170 高
async function touch8(page, n, m){
  const q = await slots8(page), o = await page.evaluate(() => ({ old: ['kitTowerBlock', 'kitTrendBlock', 'forcePanelWrap', 'kitPowerBlock', 'kitLampBlock', 'kitChipBlock', 'kitMcBlock'].filter((id) => { const e = document.getElementById(id); return e && !e.hidden && e.offsetHeight > 8 && !e.classList.contains('slot-on') && !e.querySelector(':scope > .subp-chip'); }).length, mv: [...document.querySelectorAll('.subp-chip [data-subp-mv]')].filter((b) => b.offsetParent).length }));
  check(n + '：沒有套到電腦的副圖格子（原本七種副圖照舊、沒有標籤；自己挑的那幾格沒有上下移的鈕）', !m.slotsOn && o.old === 7 && o.mv === 0, { m, o });
  check(n + '：下面先放 8 種、放不下的翻得到，每格至少 50 高，主圖至少 170 高、比每一格高三倍以上，最下面沒有切掉', q.all === 8 && q.seen === 8 && q.now >= 1 && Math.min(...q.h) >= 50 && /^副圖 1(–\d)?／8$/.test(q.bar) && q.main >= 170 && q.main >= 3 * Math.max(...q.h) && q.cut <= 0 && m.fits, { q, m });
}
const W = '&tf=daily&kver=wen', PC = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
// 開看盤版面某個版面，讀第 i 格這一次畫了哪些布林說明標籤
const boardLabels = async (br, opt, lay, kver, lean) => {
  const context = await br.newContext({ ...opt, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }), page = await context.newPage(), errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await page.addInitScript((lean) => { try { localStorage.setItem('mShell', 'off'); if (lean) localStorage.setItem('chartBollLean', '1'); } catch (_){}
    // 記下這一次畫圖寫了哪些說明標籤（bbwDraw 畫字之前都會把框記進 _txtPlaced，這裡直接攔畫字）
    const f0 = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, x, y){ try { if (window.__cap) window.__cap.push([String(t), Math.round(x), Math.round(y)]); } catch (_){} return f0.apply(this, arguments); }; }, lean);
  await page.clock.setFixedTime(new Date('2026-12-04T17:00:00+08:00'));
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(500);
  await page.evaluate(([lay, kver]) => { openXqBoard(); xqb.panes.forEach((p, i) => { p.code = '99' + String(i + 1).padStart(2, '0'); p.name = '測試' + i; p.tf = 'm5'; p.kver = kver; p.tline = false; }); xqb.link21 = false; document.querySelector('#xqBoard [data-xqb-layout="' + lay + '"]').click(); }, [lay, kver]);
  const labels = async (i) => { const fr = await (await page.locator('#xqbGrid .xqb-pane iframe').nth(i).elementHandle()).contentFrame();
    await fr.waitForFunction(() => { try { return currentChart.isRealBars && currentChart.bars.length > 100 && !!chartKitData(); } catch (_){ return false; } }, null, { timeout: 25000 }); await fr.waitForTimeout(500);
    return fr.evaluate(() => { redrawAll(); window.__cap = []; redrawAll(); const c = window.__cap; window.__cap = null; const re = /^(進 |出 |沿著[上下]軌走|①擠壓|開口突破|假突破|假跌破|無量|跌回上軌|站回下軌|加碼|反彈不過|震盪盤・|布林收縮|布林擴張|⚠?[漲跌]勢減速|[WM][底頭](成形|成立|・|（)|急[漲跌]區|蓄勢|擠壓（)/; const L = c.filter((x) => re.test(x[0])); return { all: L.map((x) => x[0]), n: L.filter((x) => !/^[進出] /.test(x[0])).length, max: typeof bbLblMax === 'function' ? bbLblMax() : 0, w: innerWidth }; }); };
  return { page, context, labels, errors };
};
const T = {
  '看盤 1×1': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), W + '&compact=1'), m = await measure(page), c = await candleSeen(page);
    check(n + '：一開圖約 210 根（每根 6.5～7.5 像素）、看得到最新一根', m.count >= 195 && m.count <= 225 && m.slot >= 6.5 && m.slot <= 7.5 && m.last, m);
    const q = await slots8(page); check(n + '：副圖八格一次全看得到、主圖佔四成五以上、八格一樣高（至少 38）、整格不用捲、不用翻頁', m.slotsOn && m.slots === 8 && m.share >= 45 && m.share <= 55 && Math.max(...m.slotH) - Math.min(...m.slotH) <= 1 && Math.min(...m.slotH) >= 38 && m.fits && q.cut <= 0 && m.chips === 8 && !q.bar, { m, q });   // 2027-01-02 使用者：每張 K 線圖都要 8 格（原本三格、55：15）
    check(n + '：說明框那一欄不超過主圖寬 19%、框不互相蓋住、不蓋 K 棒', m.boxes > 0 && m.col > 0 && m.col <= m.plotW * 0.19 + 1 && !m.over && !m.cover, m);
    check(n + '：K 棒畫在粗線上面（九成五以上看得到 K 棒的顏色）', c.hit >= c.all * 0.95, c);
    // 往回拉看以前：說明框收起來、右邊不留欄
    await page.evaluate(() => { currentChart.viewCount = 150; currentChart.viewStart = 20; redrawAll(); });
    const p = await measure(page); check(n + '：往回拉看以前的，右邊不留欄、不畫說明框', p.col === 0 && p.boxes === 0, p);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '看盤 2×1': async (br, n) => {
    const { context, page, errors } = await open(br, PC(945, 880), W + '&compact=1'), m = await measure(page);
    check(n + '：每根 5.2～6 像素、說明框不互相蓋住、不蓋 K 棒', m.slot >= 5.2 && m.slot <= 6 && m.boxes > 0 && !m.over && !m.cover && m.col <= m.plotW * 0.19 + 1, m);
    const q = await slots8(page); check(n + '：副圖八格都在、一樣高（至少 38），主圖佔四成五以上、整格不用捲、沒有程式錯誤', m.slots === 8 && m.share >= 45 && Math.max(...m.slotH) - Math.min(...m.slotH) <= 1 && Math.min(...m.slotH) >= 38 && m.fits && q.cut <= 0 && !errors.length, { m, q, errors }); await context.close();
  },
  '看盤 2×2': async (br, n) => {
    const { context, page, errors } = await open(br, PC(945, 430), W + '&compact=1'), m = await measure(page);
    check(n + '：每根 5.2～6 像素、說明框不互相蓋住、不蓋 K 棒', m.slot >= 5.2 && m.slot <= 6 && m.boxes > 0 && !m.over && !m.cover, m);
    const q = await slots8(page);
    check(n + '：小格子放得下幾格就幾格（一樣高、每格至少 38）、主圖佔五成五以上；最上面八排點不超過主圖高的三分之一', m.slots >= 2 && m.slots < 8 && Math.min(...m.slotH) >= 38 && Math.max(...m.slotH) - Math.min(...m.slotH) <= 1 && m.share >= 55 && q.main >= Math.min(200, q.use * 0.6) - 2 && 6 + 8 * m.gap <= m.mainH / 3 && m.fits && q.cut <= 0, { m, q });
    check(n + '：放不下的用主圖下面那一條翻，八格都翻得到', q.all === 8 && q.seen === 8 && q.bar === '副圖 1–' + m.slots + '／8', q);
    const one = await page.evaluate(() => { const e = document.getElementById('regStrip'); return e && !e.hidden ? e.getBoundingClientRect().height : 0; });
    check(n + '：盤別只留一行、沒有程式錯誤', one > 0 && one < 34 && !errors.length, { one, errors }); await context.close();
  },
  '一般視窗 1000×680': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1000, 680), W), m = await measure(page);
    check(n + '：一打開不用捲就看得到整張主圖', m.scroll === 0 && m.bottom <= m.vh, m);
    check(n + '：只放最近一段（每根 5.2～6 像素）', m.count < m.n && m.slot >= 5.2 && m.slot <= 6, m);
    const q = await slots8(page); check(n + '：副圖八格都在（放不下往下捲）、一樣高，主圖至少 200 高、比每一格高三倍以上', m.slots === 8 && m.chips === 8 && Math.max(...m.slotH) - Math.min(...m.slotH) <= 1 && Math.min(...m.slotH) >= 38 && q.main >= 200 && q.main >= 3 * Math.max(...m.slotH) && !q.bar, { m, q });
    await page.evaluate(() => { subpApply(['tower', 'trend', 'force']); }); await page.waitForTimeout(400);   // 八格時主圖已經是最矮的 200，標題列變高它也不會再矮：自己只留三格，主圖才會跟著變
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
    check(n + '：一開圖約 205 根', m.count >= 190 && m.count <= 225, m);
    const v0 = await view(page); await drag(page, 420); const v1 = await view(page);
    check(n + '：沒縮放過也能用滑鼠往右拖看以前的', v1.start < v0.start - 15 && v1.count === v0.count, { v0, v1 });
    const c0 = await page.locator('#klineCanvas').boundingBox(); await page.mouse.dblclick(c0.x + c0.width * 0.3, c0.y + c0.height * 0.5); await page.waitForTimeout(250); const v2 = await view(page);
    check(n + '：連點兩下回到最新一段', v2.start === v0.start && v2.count === v0.count, v2);
    await wheel(page, 120, 1); const z = await measure(page);
    check(n + '：滾輪縮小是從一開圖的根數接著變多，不會跳到全部', z.count > m.count && z.count < m.count * 1.3, z);
    await wheel(page, 120, 8); const a = await measure(page), s = await saved(page);
    check(n + '：縮到看全部會記住「全部」', a.count === a.n && Number(s) >= a.n, { count: a.count, s });
    await ready(page, W); const b = await measure(page);
    check(n + '：換一張圖照樣是全部（不會被一次性整理清掉）', b.count === b.n, b);
    await ready(page, W + '&compact=1'); const cell = await measure(page);
    check(n + '：大張圖選的「看全部」不會帶到看盤版面的格子', cell.count >= 195 && cell.count <= 225, cell);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '以前記住的根數': async (br, n) => {
    const x = await open(br, PC(1900, 940), W, { kViewBars_daily: '80', kViewXq156: '1' }), m = await measure(x.page);
    check(n + '：改密度以前記住的忘掉一次 → 照新的密度', m.count >= 190 && m.count <= 225, m); await x.context.close();
    const y = await open(br, PC(1900, 940), W, { kViewBars_daily: '80', kViewXq156: '1', kViewDense: '1' }), k = await measure(y.page);
    check(n + '：改密度以後才調的（80 根）照舊', k.count === 80, k); await y.context.close();
  },
  '5 分K 一般視窗': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), '&tf=m5&kver=wen'), m = await measure(page);
    check(n + '：一開圖三天多（每根 6.5～7.5 像素）', m.count >= 162 && m.slot >= 6.5 && m.slot <= 7.5 && m.n > 300, m);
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
    check(n + '：一開圖約 210 根、說明框不互相蓋住、不蓋 K 棒', m.count >= 195 && m.count <= 225 && !m.over && !m.cover, m);
    await page.setViewportSize({ width: 640, height: 700 }); await page.waitForTimeout(200);   // 選股頁在 1366 寬的螢幕：圖大約這麼寬。盤整的股票整排都是 K 棒，「明日 三日低」只剩右邊那一欄放得下
    const lb = await page.evaluate(() => { const B = currentChart.bars, n = B.length; B.forEach((b, i) => { const k = i >= n - 3; b.open = b.close = 100 + (k ? 3 : Math.sin(i / 7)); b.high = b.close + (k ? 1 : 6); b.low = b.close - (k ? 1 : 6); }); redrawAll(); redrawAll(); const g = currentChart.geom, R = g.cssW - PAD.right - currentChart.mrlColPx; return { col: currentChart.mrlColPx, lab: currentChart._lblPlaced.map((q) => Math.round(q.x + q.w - R)) }; });
    check(n + '：盤整時「明日 三日低」的字不會寫進右邊說明框那一欄', lb.col > 0 && lb.lab.length > 0 && lb.lab.every((x) => x <= 0), lb);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '手機': async (br, n) => {
    const { defaultBrowserType, ...ip } = devices['iPhone 13'], { context, page, errors } = await open(br, ip, W + '&compact=1&mobile=1'), m = await measure(page), old = await page.evaluate(() => Math.min(currentChart.bars.length, chartTouchDefaultCount(currentChart.bars.length)));
    check(n + '：根數照舊（手機那一套）、不留右欄、八排點間距照舊', m.count === old && m.col === 0 && m.gap === 10, { m, old });
    const same = await page.evaluate(() => ['kitMcBlock', 'kitChipBlock', 'forcePanelWrap'].map((id) => { const e = document.getElementById(id), h = e.hidden; e.hidden = false; const f = getComputedStyle(e).flexGrow; e.hidden = h; return f; }).join());
    check(n + '：四燈獎那格的比例照舊（54）、K 棒顏色照舊', same.startsWith('54,') && await page.evaluate(() => { const c = document.getElementById('klineCanvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 208 && d[i + 1] === 32 && d[i + 2] === 42) k++; return k === 0; }), same);
    check(n + '：沒有套到電腦的緊湊樣式', await page.evaluate(() => !document.body.classList.contains('chart-xq') && !document.body.classList.contains('chart-short') && !document.body.classList.contains('chart-tight')));
    await touch8(page, n, m);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '實際小格子': async (br, n) => {   // 看盤版面在 1900×940 的螢幕上量到的真實格子大小（左邊清單佔四成）
    const look = async (page) => { const q = await slots8(page); return Object.assign(q, await page.evaluate(() => {
      const c = document.getElementById('klineCanvas'), pw = c.parentElement.getBoundingClientRect(), nb = currentChart.bars.length, r = visibleRange(nb), plotW = c.clientWidth - PAD.left - PAD.right, H = (id) => { const e = document.getElementById(id); return e && !e.hidden ? Math.round(e.getBoundingClientRect().height) : 0; };
      const slot = plotW / chartSlots(r.count), lastR = PAD.left + slot * r.count, bx = currentChart._mrlBoxes || [], hit = bx.some((a, i) => bx.some((b, j) => j > i && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1));
      const line = document.querySelector('#regStrip .rg-line'), x = c.getContext('2d'); x.save(); x.font = 'bold 13px -apple-system, "PingFang TC", "Noto Sans TC", sans-serif'; const kit = chartKitData(), M = kitEff().mrl ? kit.mrl : null, bw = M ? x.measureText(mrlBadgeLabel(M, kit)).width + 18 : 0; x.restore();
      const ib = document.getElementById('chartInfoBar'), il = ib && ib.querySelector('.xq-l'), ms = document.getElementById('cmMrlStatus');
      return { ttl: !il ? 99 : Math.round(il.getBoundingClientRect().right - ib.getBoundingClientRect().right), ms: ms && !ms.hidden && ms.getClientRects().length ? Math.round(ms.getBoundingClientRect().top - ib.getBoundingClientRect().bottom) : -1, win: innerHeight, main: Math.round(pw.height), strip: H('regStrip'), lineH: line ? Math.round(line.getBoundingClientRect().height) : 0, vol: H('kitTowerBlock'), plotW: Math.round(plotW), slot: +slot.toFixed(2), n: bx.length, cover: bx.some((b) => b.x < lastR - 1), hit, badge: Math.round(bw) };
    })); };
    const one = async (w, h, kver, tf, fn) => { const { context, page, errors } = await open(br, PC(w, h), W.replace('kver=wen', 'kver=' + kver).replace('tf=daily', 'tf=' + tf) + '&compact=1'), m = await look(page); const t = n + ' ' + w + '×' + h + ' ' + (kver === 'wen' ? '蔡老師版' : '布林版'); fn(m, t); check(t + '：標題那行（開高低收、漲跌幅）整行看得到，最小阻力線那句沒有自己多佔一行', m.ttl <= 0 && m.ms < 0, { ttl: m.ttl, ms: m.ms }); check(t + '：八格副圖都翻得到、看得到的一樣高（差 3 以內、至少 38）', m.all === 8 && m.seen === 8 && m.now >= 1 && Math.min(...m.h) >= 38 && Math.max(...m.h) - Math.min(...m.h) <= 3 && /^副圖 1(–\d)?／8$/.test(m.bar), m); check(t + '：最下面那一格副圖沒有被視窗切掉', m.cut <= 1, { cut: m.cut, h: m.h, win: m.win }); check(n + ' ' + w + '×' + h + '：沒有程式錯誤', !errors.length, errors); await context.close(); };
    await Promise.all([
      one(557, 388, 'boll', 'm5', (m, t) => { check(t + '：盤別＋多週期最多兩行、主圖佔下面那一塊的六成', m.strip <= 62 && m.main >= m.use * 0.6 - 1 && m.main >= 3 * Math.max(...m.h), m); check(t + '：說明框不蓋 K 棒、不互相疊，每根 5.2～6 像素', m.n > 0 && !m.cover && !m.hit && m.slot >= 5.2 && m.slot <= 6.1, m); check(t + '：量能柱看得到', m.vol >= 40, m); }),
      one(369, 390, 'boll', 'm5', (m, t) => { check(t + '：主圖佔下面那一塊的六成、不畫說明框', m.main >= m.use * 0.6 - 1 && m.main >= 3 * Math.max(...m.h) && m.n === 0 && m.strip <= 62, m); check(t + '：左下角狀態放得下', m.badge > 0 && m.badge <= m.plotW, m); }),
      one(557, 388, 'wen', 'daily', (m, t) => { check(t + '：說明框不蓋 K 棒、不互相疊', m.n > 0 && !m.cover && !m.hit, m); check(t + '：盤別一行', m.strip <= 34, m); }),
    ]);
  },
  '實際小格子・各版本': async (br, n) => {
    const at = async (w, h, kver, fn, over, seed) => { const { context, page, errors } = await open(br, Object.assign(PC(w, h), over || {}), '&tf=m5&kver=' + kver + '&compact=1', seed); await fn(page); check(n + ' ' + w + '×' + h + ' ' + kver + '：沒有程式錯誤', !errors.length, errors); await context.close(); };
    for (const [w, h] of [[369, 390], [448, 388], [557, 388]]) await at(w, h, 'boll', async (page) => {   // 「偏多 4／8」那段、布林狀態不能被切掉（全部同一邊的字比較長，也試）
      const cut = await page.evaluate(() => { const st = document.getElementById('regStrip'), R = st.getBoundingClientRect().right, S = st.querySelector('.mtf-sum'), over = () => S.getBoundingClientRect().right > R + 0.5; S.textContent = '偏多 4／8'; const a = over(); S.textContent = innerWidth <= 440 ? '全部偏多' : '全部偏多（共振）'; return { mix: a, all: over() }; });
      check(n + ' ' + w + '×' + h + '：多週期最後那段結論沒有被切掉', !cut.mix && !cut.all, cut);
    });
    for (const v of ['rsi', 'all']){   // 副圖多的版本：小格子放得下幾格就幾格，K 線佔下面那一塊的六成，最多比舊排法（網址帶 slots=0）少翻頁那一條的 24，加上舊排法在 388 高的格子裡掉到視窗外的 12
      const mainH = (page) => page.evaluate(() => Math.round(document.querySelector('#chartModalInner > .price-wrap').getBoundingClientRect().height));
      let old = 0; await at(557, 388, v + '&slots=0', async (page) => { old = await mainH(page); });
      await at(557, 388, v, async (page) => { const r = Object.assign(await slots8(page), { old });
        check(n + ' ' + v + '：小格子放得下幾格就幾格（八格都翻得到）、每格至少 38 像素、K 線佔六成、比舊排法最多少翻頁那一條', r.now >= 1 && r.all === 8 && r.seen === 8 && Math.min(...r.h) >= 38 && r.main >= r.use * 0.6 - 1 && old > 0 && r.main >= old - 36, r); });
    }
    for (const v of ['boll', 'rsi', 'all']) await at(1100, 800, v, async (page) => { const c = await candleSeen(page); check(n + ' ' + v + '：K 棒畫在粗線上面（八成五以上看得到，其他是被爆、燈那些記號蓋住）', c.hit >= c.all * 0.85, c); });
    await at(369, 390, 'boll', async (page) => {   // 那麼窄不畫說明框：持有中一定要在左下角寫出停損價；空手照舊
      const r = await page.evaluate(() => { const kit = chartKitData(), M0 = kit.mrl, k = M0.pos.length - 1, mk = (p, sv) => { const pos = M0.pos.slice(), stopAt = (M0.stopAt || []).slice(); pos[k] = p; stopAt[k] = sv; return mrlBadgeLabel(Object.assign({}, M0, { pos, stopAt }), kit); }; return { l: mk(1, 87.65), s: mk(-1, 98.76), f: mk(0, null) }; });
      check(n + '：窄格子持有中寫得出停損價、空手不寫', /停損 87\.65/.test(r.l) && /停損 98\.76/.test(r.s) && !/停損/.test(r.f), r);
    });
    await at(557, 388, 'boll', async (page) => {   // 還沒進場的「參考停損」縮到最短也不能變成「停損」（會以為是手上部位的）
      const t = await page.evaluate(() => { const c = document.getElementById('klineCanvas').getContext('2d'); return mrlTagLayout(c, ['參考停損 90.05（還沒進場）', '停損 80.05（多單）', '上方關鍵點 99.5（先注意）', '下方關鍵點 85.5', '關鍵點 88.8'].map((head) => ({ head, lines: ['說明'] })), 80, 30, true).items.map((x) => x.hl.join('')); });
      check(n + '：說明框最短的寫法＝參考／停損／上方／下方／關鍵', t.join() === '參考 90.05,停損 80.05,上方 99.5,下方 85.5,關鍵 88.8', t);
    });
    await at(557, 388, 'boll', async (page) => {
      const a = await measure(page); check(n + '：大張圖記住的 150 根不會套到小格子', a.count < 90, a);
      await wheel(page, -120, 3); await page.waitForTimeout(400); const k = await page.evaluate(() => [localStorage.getItem('kViewBars_m5'), localStorage.getItem('kViewBars_m5_s')]); check(n + '：小格子自己縮放自己記', k[0] === '150' && +k[1] > 0 && +k[1] < a.count, k);
    }, null, { kViewBars_m5: '150', kViewXq156: '1', kViewDense: '1' });
  },
  '觸控螢幕的電腦': async (br, n) => {   // Windows 觸控筆電：瀏覽器有 ontouchstart、主要指標還是滑鼠 → 要當電腦
    const context = await br.newContext(PC(557, 388)); await context.addInitScript(() => { window.ontouchstart = null; });
    const page = await context.newPage(); await page.goto(base + '/?embed=chart&code=9901&tf=m5&kver=boll&compact=1', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1500);
    const st = await page.evaluate(() => ({ touch: chartIsTouch(), xq: document.body.classList.contains('chart-xq'), strip: Math.round(document.getElementById('regStrip').getBoundingClientRect().height) }));
    check(n + '：照樣套用新比例', st.touch && st.xq && st.strip <= 62, st); await context.close();
  },
  '看盤版面標題列': async (br, n) => {
    const head = async (opt, seed) => {
      const context = await br.newContext(opt); await context.addInitScript(() => { try { localStorage.setItem('mShell', 'off'); } catch (_){} }); const page = await context.newPage();
      await page.goto(base + '/', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(700);
      const o = await page.evaluate(async () => {
        openXqBoard(); document.querySelector('#xqBoard [data-xqb-layout="3x2"]').click(); await new Promise((k) => setTimeout(k, 500));
        const hs = [...document.querySelectorAll('#xqBoard .xqb-ph')], names = ['9901 測試電子', '9902 測試光電投控', '99003 測試永續高股息'], miss = [];
        hs.slice(0, 3).forEach((h, i) => { h.querySelector(':scope > b').textContent = names[i]; const f = h.querySelector('.xqb-phhf'); if (f) f.innerHTML = '<b class="hot-dn">-15.8%</b>'; });
        await new Promise((k) => setTimeout(k, 60));
        hs.slice(0, 3).forEach((h, i) => h.querySelectorAll('button').forEach((b) => { const q = b.getBoundingClientRect(); if (!q.width) return; const p = h.closest('.xqb-pane').getBoundingClientRect(); if (q.right > p.right + 1 || q.left < p.left - 1) miss.push(i + ':' + (b.className || b.title)); }));
        return { pane: Math.round(hs[0].getBoundingClientRect().width), h: Math.round(hs[0].getBoundingClientRect().height), font: getComputedStyle(hs[0].querySelector(':scope > b')).fontSize, n: hs.length, miss };
      }); await context.close(); return o;
    };
    for (const w of [1900, 1536, 1366]) { const o = await head(PC(w, w === 1900 ? 940 : 700)); check(n + ' ' + w + '：每一顆按鈕都看得到' + (w === 1900 ? '、一行放完' : ''), o.n === 6 && !o.miss.length && (w !== 1900 || o.h <= 42), o); }
    const { defaultBrowserType, ...ip } = devices['iPad Pro 11 landscape'], o = await head(ip); check(n + ' iPad：照舊（字 16px）', o.font === '16px', o);
  },
  '小格子標籤只留兩個': async (br, n) => {   // 2026-12-22 使用者：2×2、3×2 的布林說明標籤只留最近兩個；放大、1×1、2×1、iPad 照舊全寫
    for (const [lay, kv] of [['2x2', 'boll'], ['3x2', 'boll'], ['2x2', 'all'], ['2x2', 'wen']]){ const o = await boardLabels(br, PC(1900, 940), lay, kv), a = await o.labels(0); check(n + ' ' + lay + ' ' + kv + '：最多 2 個' + (kv === 'boll' ? '、補滿 2 個' : ''), a.max === 2 && a.n <= 2 && (kv !== 'boll' || a.n === 2) && !o.errors.length, { a, e: o.errors });
      if (lay === '2x2' && kv === 'boll'){
        await o.page.locator('[data-xqb-max="0"]').click(); await o.page.waitForTimeout(500); const b = await o.labels(0); check(n + '：放大那一格全部寫出來', b.max === 0 && b.n > 2 && b.w > 900, b);
        await o.page.locator('[data-xqb-max="0"]').click(); await o.page.waitForTimeout(500); const c = await o.labels(0), d = await o.labels(1); check(n + '：縮回來又是 2 個、旁邊那格也是', c.max === 2 && c.n === 2 && d.n === 2, { c, d });
      }
      await o.context.close(); }
  },
  'RSI 版下面的圖例': async (br, n) => {   // 2027-01-02：有的列高 14.5、有的 16，一格 87 高差一點放不下、多一條捲軸
    const { context, page, errors } = await open(br, PC(1100, 1000), W.replace('kver=wen', 'kver=rsi') + '&compact=1'), r = await page.evaluate(() => { const e = document.querySelector('.rsi-map .rm-legend'), y = e ? [...new Set([...e.children].map((c) => Math.round(c.getBoundingClientRect().top * 4) / 4))].sort((a, b) => a - b) : []; return { on: !!e && !!e.offsetParent, over: e ? e.scrollHeight - e.clientHeight : 99, step: y.slice(1).map((v, i) => v - y[i]) }; });
    check(n + '：每一列一樣高、六列剛好放得下（不用捲）', r.on && r.step.length >= 4 && r.step.every((v) => Math.abs(v - 14.5) <= 0.5) && r.over <= 0 && !errors.length, { r, errors }); await context.close();
  },
  '小格子標籤：其他照舊': async (br, n) => {
    for (const lay of ['1x1', '2x1']){ const o = await boardLabels(br, PC(1900, 940), lay, 'boll'), a = await o.labels(0); check(n + ' ' + lay + '：照舊全寫', a.max === 0 && a.n > 2, a); await o.context.close(); }
    { const o = await boardLabels(br, PC(1366, 650), '2x1', 'boll'), a = await o.labels(0); check(n + '：矮螢幕的 2×1 不會被當成小格子', a.max === 0, a); await o.context.close(); }
    { const o = await boardLabels(br, PC(1900, 940), '2x2', 'boll', true), a = await o.labels(0); check(n + '：開了精簡標示也一樣最多 2 個', a.max === 2 && a.n <= 2 && a.n > 0, a); await o.context.close(); }
    { const { defaultBrowserType, ...ip } = devices['iPad Pro 11 landscape'], o = await boardLabels(br, ip, '2x2', 'boll'), a = await o.labels(0); check(n + '：iPad 2×2 不限制（照舊）', a.max === 0 && !o.errors.length, a); await o.context.close(); }
  },
  'iPad 舊版面': async (br, n) => {   // 不是手機殼，是電腦那套看盤版面、但用手指
    const { defaultBrowserType, ...ip } = devices['iPad Pro 11 landscape'], { context, page, errors } = await open(br, ip, W + '&compact=1'), m = await measure(page);
    const st = await page.evaluate(() => ({ xq: document.body.classList.contains('chart-xq'), grow: getComputedStyle(document.querySelector('#chartModalInner > .price-wrap')).flexGrow, tight: document.body.classList.contains('chart-tight') }));
    check(n + '：主圖比例、根數照舊', !st.xq && ['298', '560'].includes(st.grow) && m.count === await page.evaluate(() => Math.min(currentChart.bars.length, chartTouchDefaultCount(currentChart.bars.length))) && m.col === 0 && !errors.length, { st, m, errors });
    await touch8(page, n, m); await context.close();
  },
};
(async () => {
  pageHtml = process.env.RATIO_HTML ? fs.readFileSync(process.env.RATIO_HTML, 'utf8') : await renderHome();
  const server = await startServer(), browser = await chromium.launch(), names = Object.keys(T).filter((k) => !process.env.ONLY || k.includes(process.env.ONLY));
  const work = names.slice(), lane = async () => { for (let k; (k = work.shift()); ){ try { await T[k](browser, k); } catch (e){ check(k + '（整段跑不完）', false, String((e && e.message) || e).split('\n')[0]); } } };
  await Promise.all([lane(), lane(), lane()]);
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log('\n' + (bad ? '❌ ' + bad + ' 項沒過' : '✅ 全部通過') + '（' + (results.length - bad) + '／' + results.length + '）');
  process.exit(bad ? 1 : 0);
})();
