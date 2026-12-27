// K 線圖週期列、範圍鈕、K 棒密度、雲帶的本機檢查（2026-12-27）。
// 使用者：「日週月，然後分鐘就是點下來再選；一個月、三個月、六個月、一年、今年、全部」「K 線一根跟一根之間的距離太大…要依老師這個密度」
//   「雲帶的畫法、上色，要依它的這個 K 線圖」→ 電腦的 K 線圖（看盤版面、選股頁、一般視窗）改成這樣；手機、iPad 照舊。
// 不連線上：載入 src/index.js 那個 Worker，用本機小伺服器開「只有 K 線圖」那一頁，日K／分K 回假資料。
// 跑法：node build/assemble.js && node scripts/chart_range_check.js      （要有 Playwright＋Chromium）
'use strict';
const http = require('http');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const results = [];
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 700))); }
const mkRnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, r2 = (x) => Math.round(x * 100) / 100, LAST = '2026-12-04';
function tradeDates(n){ const day = new Date(LAST + 'T00:00:00Z'), out = []; while (out.length < n){ const wd = day.getUTCDay(); if (wd !== 0 && wd !== 6) out.unshift(day.toISOString().slice(0, 10)); day.setUTCDate(day.getUTCDate() - 1); } return out; }
function series(stamps, amp){ let prev = 100; const rnd = mkRnd(7); return stamps.map((ts, i) => { const close = r2(100 + amp * (18 * Math.sin(i / 19) + 9 * Math.sin(i / 7.1) + (rnd() - 0.5) * 6)), open = r2(prev + (rnd() - 0.5) * 1.5 * amp); const b = { ts, open, high: r2(Math.max(open, close) + rnd() * 1.6 * amp), low: r2(Math.min(open, close) - rnd() * 1.6 * amp), close, volume: Math.round(4000 + rnd() * 3000), ref: prev }; prev = close; return b; }); }
const LONG = series(tradeDates(780), 1), DAILY = LONG.slice(-365), M5 = series([].concat(...tradeDates(12).map((d) => Array.from({ length: 54 }, (_, k) => { const m = 9 * 60 + 5 * k; return d + 'T' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ':00+08:00'; }))), 0.2);
const daysFrom = (from, bars) => bars.filter((b) => b.ts.slice(0, 10) >= from).length;
let html = '', base = '';
const asked = [];
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost'), J = (x) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); };
    if (u.pathname === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(html); return; }
    if (u.pathname.startsWith('/api/bars1d/')){ const long = u.searchParams.get('long') === '1'; const cd = u.pathname.split('/').pop(), adj = u.searchParams.get('adj') === '1'; asked.push(cd + (long ? '|long' : '')); if (adj) asked.push(cd + '|adj' + (long ? '|long' : '')); if (long && cd === '9907'){ res.writeHead(502); res.end(''); return; } return J({ status: 'ok', adjusted: adj, bars: long ? LONG : DAILY }); }
    if (u.pathname === '/api/ic-index-bars') return J({ status: 'ok', bars: DAILY.map((b, i) => Object.assign({}, b, { volume: 700000 + i, value: 2000 + i })), members: [] });
    if (/^\/api\/(bars5range|bars)\//.test(u.pathname)) return J({ status: 'ok', bars: u.pathname.includes('range') ? M5 : M5.slice(-54) });
    if (u.pathname.startsWith('/api/')) return J({});
    res.writeHead(404); res.end('');
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; ok(server); }));
}
const loaded = (page) => page.waitForFunction(() => { try { return currentChart.isRealBars && currentChart.bars.length > 15 && !currentChart.loadingToken; } catch (_){ return false; } }, null, { timeout: 20000 });
async function go(page, query, code){ await page.goto(base + '/?embed=chart&code=' + (code || '9901') + '&name=' + encodeURIComponent('測試股') + query, { waitUntil: 'domcontentloaded' }); await page.addStyleTag({ content: '#remindModal,.toast{display:none !important}' }); await loaded(page); await page.waitForTimeout(700); await page.evaluate(() => { redrawAll(); redrawAll(); }); await page.waitForTimeout(150); }
async function open(br, opt, query, store, code){
  const context = await br.newContext({ ...opt, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }), page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String((e && e.stack) || e).slice(0, 300)));
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  if (store) await page.addInitScript((kv) => { try { Object.entries(kv).forEach(([k, v]) => { if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }); } catch (_){} }, store);
  await page.clock.setFixedTime(new Date(LAST + 'T17:00:00+08:00')); await go(page, query, code); return { context, page, errors };
}
const st = (page) => page.evaluate(() => { const n = currentChart.bars.length, r = visibleRange(n), g = currentChart.geom, q = (s) => [...document.querySelectorAll(s)], vis = (e) => !!e && e.getBoundingClientRect().width > 0;
  return { n, start: r.start, count: r.count, last: r.start + r.count >= n, slots: g.slots, slot: g.plotW / g.slots, tf: currentChart.tfSel, on: q('#cmRange .on').map((b) => b.dataset.rg).join(), off: q('#cmRange button:disabled').map((b) => b.dataset.rg).join(), seg: q('#cmSegTf .active').map((b) => b.dataset.tf).join(), min: (document.getElementById('cmMinBtn') || {}).textContent, minOn: !!document.querySelector('#cmMinBtn.on'), pop: vis(document.getElementById('cmMinPop')),
    oldMin: q('#chartTabs > [data-tf]').filter(vis).length, segTxt: q('#cmSegTf button').filter(vis).map((b) => b.textContent.trim()).join('｜'), rgTxt: q('#cmRange button').filter(vis).map((b) => b.textContent.trim()).join('｜'), saved: localStorage.getItem('kViewRange_daily') }; });
const rg = async (page, k) => { await page.click('#cmRange [data-rg="' + k + '"]'); await loaded(page); await page.waitForTimeout(250); return st(page); };
const PC = (w, h, d) => ({ viewport: { width: w, height: h }, deviceScaleFactor: d || 1 }), W = '&tf=daily&kver=wen';
const T = {
  '週期列': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1400, 860), W), a = await st(page);
    check(n + '：日線｜週線｜月線、分鐘 ▾、1M～全部都看得到，舊的分鐘鈕收起來', a.segTxt === '日線｜週線｜月線' && a.rgTxt === '1M｜3M｜6M｜1Y｜今年｜全部' && a.min === '分鐘 ▾' && a.seg === 'daily' && a.oldMin === 0, a);
    const sk = await page.evaluate(() => { const e = (s) => getComputedStyle(document.querySelector(s)); return { sel: e('#cmSegTf .active').backgroundColor, box: e('#cmSegTf').borderRadius, h: ['#cmSegTf', '#cmMinBtn', '#cmRange', '#cmTvTab'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().height)) }; });
    check(n + '：選到的是藍底、圓角框、四塊一樣高', sk.sel === 'rgb(37, 99, 235)' && parseFloat(sk.box) >= 7 && Math.max(...sk.h) - Math.min(...sk.h) <= 1, sk);
    await page.click('#cmMinBtn'); const p = await st(page), items = await page.evaluate(() => [...document.querySelectorAll('#cmMinPop button')].map((b) => b.textContent).join('｜'));
    check(n + '：點「分鐘」跳出 1／5／10／15／30／60 分', p.pop && items === '1 分｜5 分｜10 分｜15 分｜30 分｜60 分', items);
    await page.keyboard.press('Escape'); const e1 = await st(page); await page.click('#cmMinBtn'); await page.mouse.click(700, 500); const e2 = await st(page);
    check(n + '：按 Esc、點旁邊都會收起來', !e1.pop && !e2.pop, { e1: e1.pop, e2: e2.pop });
    await page.click('#cmMinBtn'); await page.click('#cmMinPop [data-mtf="m5"]'); await page.waitForFunction(() => currentChart.tf === 'm5' && !currentChart.loadingToken); await page.waitForTimeout(400); const m = await st(page);
    check(n + '：選 5 分 → 換成 5 分K、鈕寫「5 分 ▾」、日週月都不亮、範圍鈕反灰', m.tf === 'm5' && m.min === '5 分 ▾' && m.minOn && !m.seg && !m.pop && m.off === '1M,3M,6M,1Y,YTD,ALL' && !m.on, m);
    await page.click('#cmMinBtn'); await page.click('#cmMinPop [data-mtf="m15"]'); await page.waitForFunction(() => currentChart.tfSel === 'm15' && !currentChart.loadingToken); const m15 = await st(page);
    check(n + '：再換 15 分', m15.min === '15 分 ▾' && m15.tf === 'm15', m15);
    await page.click('#cmSegTf [data-tf="week"]'); await page.waitForFunction(() => currentChart.tfSel === 'week' && !currentChart.loadingToken); await page.waitForTimeout(300); const w = await st(page);
    check(n + '：回週線：週線亮、分鐘鈕恢復、1M 根數太少反灰、其他能按', w.seg === 'week' && w.min === '分鐘 ▾' && !w.minOn && w.off.includes('1M') && !/6M|1Y|ALL/.test(w.off), w);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '範圍鈕': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1400, 860), W, null, '9905'), a = await st(page);
    const want = { '1M': daysFrom('2026-11-05', DAILY), '3M': daysFrom('2026-09-05', DAILY), '6M': daysFrom('2026-06-05', DAILY), '1Y': daysFrom('2025-12-05', DAILY), YTD: daysFrom('2026-01-01', DAILY) };
    for (const k of Object.keys(want)){ const s = await rg(page, k); check(n + '：' + k + ' → ' + want[k] + ' 根、停在最新、那顆亮', s.count === want[k] && s.last && s.on === k && s.saved === k, { want: want[k], s }); }
    check(n + '：到這裡都沒有多抓長日線', !asked.includes('9905|long'), asked);
    const all = await rg(page, 'ALL'); check(n + '：全部 → 多載到三年（780 根）整段攤開', all.n === 780 && all.count === 780 && all.on === 'ALL' && asked.includes('9905|long'), all);
    await rg(page, '6M'); await go(page, W, '9902'); const o = await st(page);
    check(n + '：換一檔照樣是 6M，而且不用抓長日線', o.count === want['6M'] && o.on === '6M' && !asked.includes('9902|long'), o);
    await page.mouse.move(600, 400); await page.mouse.wheel(0, 120); await page.waitForTimeout(500); const z = await st(page);
    check(n + '：滾輪縮放＝改用自己的根數，範圍鈕不再記著', z.count > o.count && z.saved === null, z);
    await page.evaluate(() => kViewFlush()); await go(page, W, '9903'); const z2 = await st(page); check(n + '：換一檔照自己縮放的根數', z2.count === z.count, { z, z2 });
    await rg(page, '3M'); await page.mouse.dblclick(500, 400); await page.waitForTimeout(400); const d = await st(page);
    check(n + '：連點兩下回到預設（跟第一次打開一樣）', d.saved === null && d.count === a.count, { a, d });
    await page.click('#cmTvTab'); await page.waitForTimeout(400); const tv = await page.evaluate(() => ({ seg: document.querySelectorAll('#cmSegTf .active').length, tv: document.getElementById('cmTvTab').classList.contains('active'), off: document.querySelectorAll('#cmRange button:disabled').length }));
    check(n + '：走勢圖開著：只有「走勢」亮、範圍鈕反灰', tv.seg === 0 && tv.tv && tv.off === 6, tv);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '小格子': async (br, n) => {   // 看盤版面 2×2 的一格：六顆範圍鈕收成一顆下拉，後面的多空工具、營收卡看得到
    const { context, page, errors } = await open(br, PC(562, 430), W + '&compact=1'), look = () => page.evaluate(() => { const r = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : { width: 0, right: 0 }; }, bt = [...document.querySelectorAll('#chartTabs .ma-legend button')].find((b) => /多空工具/.test(b.textContent)); return { tight: document.body.classList.contains('chart-tight'), six: r('#cmRange').width, one: r('#cmRngBtn').width, txt: (document.getElementById('cmRngBtn') || {}).textContent, on: document.getElementById('cmRngBtn').classList.contains('on'), off: document.getElementById('cmRngBtn').disabled, tool: bt ? Math.round(bt.getBoundingClientRect().right) : null, vw: innerWidth }; });
    const a = await look(); check(n + '：六顆收成一顆「… ▾」，多空工具在畫面裡', a.tight && a.six === 0 && a.one > 20 && / ▾$/.test(a.txt) && a.tool !== null && a.tool <= a.vw, a);
    await page.click('#cmRngBtn'); const items = await page.evaluate(() => [...document.querySelectorAll('#cmMinPop button')].map((b) => b.textContent).join('｜')); check(n + '：點開是 1M～全部', items === '1M｜3M｜6M｜1Y｜今年｜全部', items);
    await page.click('#cmMinPop [data-prg="3M"]'); await loaded(page); await page.waitForTimeout(250); const b = await st(page), b2 = await look(); check(n + '：選 3M → 根數對、鈕寫「3M ▾」', b.count === daysFrom('2026-09-05', DAILY) && b2.txt === '3M ▾' && b2.on && !b.pop, { b, b2 });
    await page.click('#cmRngBtn'); await page.click('#cmMinBtn'); const sw = await page.evaluate(() => [...document.querySelectorAll('#cmMinPop button')].map((x) => x.textContent)[0]); check(n + '：開著範圍再點分鐘＝換成分鐘那一份', sw === '1 分', sw);
    await page.click('#cmMinPop [data-mtf="m5"]'); await page.waitForFunction(() => currentChart.tf === 'm5' && !currentChart.loadingToken); await page.waitForTimeout(300); const c = await look(); check(n + '：分鐘線：範圍鈕反灰', c.off && c.txt === '範圍 ▾', c);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '密度': async (br, n) => {
    for (const [w, h, q, d] of [[700, 640, '&compact=1&lite=1', 1], [760, 430, '&compact=1', 1.25], [1400, 860, '', 1], [1900, 940, '&compact=1', 2]]){
      const { context, page, errors } = await open(br, PC(w, h, d), W + q), s = await st(page);
      const c = await page.evaluate(() => { const cv = document.getElementById('klineCanvas'), r = cv.getBoundingClientRect(), g = currentChart.geom; return { bw: chartBodyW(g.plotW / g.slots), dw: Math.abs(cv.width - r.width * devicePixelRatio), dh: Math.abs(cv.height - r.height * devicePixelRatio), over: document.getElementById('chartTabs').scrollWidth - document.getElementById('chartTabs').clientWidth }; });
      check(n + ' ' + w + '×' + h + '@' + d + '：每根 5.2～7.5 像素、K 棒佔六成以上', s.slot >= 5.2 && s.slot <= 7.5 && c.bw / s.slot >= 0.6 && c.bw < s.slot, { s, c });
      check(n + ' ' + w + '×' + h + '@' + d + '：畫布跟顯示的大小一樣（不會糊）', c.dw <= 1.5 && c.dh <= 1.5, c);
      if (q.includes('lite')) check(n + ' ' + w + '：選股頁的圖按鈕沒有被擠到看不見', c.over <= 1, c);
      check(n + ' ' + w + '：沒有程式錯誤', !errors.length, errors); await context.close();
    }
  },
  '雲帶': async (br, n) => {
    const look = (page) => page.evaluate(() => {   // 最後一根 K 棒右邊那一塊，有幾個直排看得到雲帶（粉紅或薄荷綠的底色）
      const cv = document.getElementById('klineCanvas'), k = cv.width / cv.clientWidth, g = currentChart.geom, r = visibleRange(currentChart.bars.length), x0 = (g.padLeft + g.plotW / g.slots * r.count) * k + 3, x1 = (g.padLeft + g.plotW) * k, d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let cols = 0;
      for (let x = Math.ceil(x0); x < x1; x++){ let hit = 0; for (let y = 0; y < cv.height; y++){ const i = (y * cv.width + x) * 4, al = d[i + 3] / 255, R = d[i] * al + 255 * (1 - al), G = d[i + 1] * al + 255 * (1 - al), B = d[i + 2] * al + 255 * (1 - al); if ((R > 238 && G > 205 && G < 238 && B > 228 && B < 250) || (R > 205 && R < 236 && G > 238 && B > 226 && B < 250)) hit++; } if (hit > 3) cols++; }
      return { cols, all: Math.round(x1 - x0), gap: g.slots - r.count, ahead: typeof chartCloudAheadOn === 'function' && chartCloudAheadOn() };
    });
    const { context, page, errors } = await open(br, PC(1400, 860), W + '&compact=1'), a = await look(page);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    check(n + '：蔡老師版的雲帶往右畫到還沒到的日期，右邊留的空位最多 27 根', a.ahead && a.cols > a.all * 0.35 && a.gap >= 5 && a.gap <= 46, a);
    await page.evaluate(() => { currentChart.viewCount = 120; currentChart.viewStart = 60; redrawAll(); }); const b = await st(page); check(n + '：往回拉看以前的，右邊不多留空位', b.slots - b.count <= 6, b);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '手機、iPad 照舊': async (br, n) => {
    for (const [name, q] of [['iPhone 13', '&compact=1&mobile=1'], ['iPad Pro 11 landscape', '&compact=1']]){
      const { defaultBrowserType, ...dv } = devices[name], { context, page, errors } = await open(br, dv, W + q, { kViewBars_daily: '80' });
      const s = await page.evaluate(() => ({ nw: !!document.querySelector('#chartTabs.tfnew,#cmRange,#cmSegTf,#cmMinBtn,#cmMinPop'), tabs: document.querySelectorAll('#chartTabs > [data-tf]').length, n: visibleRange(currentChart.bars.length).count, want: Math.min(currentChart.bars.length, chartTouchDefaultCount(currentChart.bars.length)), ahead: chartCloudAheadOn(), saved: localStorage.getItem('kViewBars_daily') }));
      check(n + ' ' + name + '：沒有新的週期列、九顆週期鈕都在、雲帶不往右畫', !s.nw && s.tabs === 9 && !s.ahead, s);
      check(n + ' ' + name + '：根數照舊、記住的根數不會被清掉', (s.n === s.want || s.n === 80) && s.saved === '80', s);
      check(n + ' ' + name + '：沒有程式錯誤', !errors.length, errors); await context.close();
    }
  },
  '複查補修': async (br, n) => {   // 2026-12-27 上線前複查找到、修掉的
    { const { context, page, errors } = await open(br, PC(1400, 860), '&tf=daily&kver=v1', null, '9906');
      const all = await rg(page, 'ALL'), m = await page.evaluate(() => ({ n: currentChart.mrlAdj ? currentChart.mrlAdj.rows.length : 0, long: currentChart.dailyLong }));
      check(n + '：第一版按「全部」：最小阻力線用的還原日線也是同樣長度', all.n === 780 && m.n === 780 && asked.includes('9906|adj|long') && m.long === '9906', { all, m });
      const b = await rg(page, '6M'); check(n + '：從「全部」換回 6M：重抓平常的長度', b.n === 365 && b.on === '6M' && await page.evaluate(() => currentChart.dailyLong === ''), b);
      const g = await page.evaluate(() => cdPanes().map((p) => { const q = cdGeo(p); return { k: p.key, d: Math.abs(q.cssH - p.cv.clientHeight), w: Math.abs(q.cssW - p.cv.clientWidth) }; }));
      check(n + '：每一格副圖的畫線座標都用畫布真正的大小', g.length > 0 && g.every((x) => x.d < 0.6 && x.w < 0.6), g); check(n + '：第一版沒有程式錯誤', !errors.length, errors); await context.close(); }
    { const { context, page, errors } = await open(br, PC(1400, 860), W, null, '9907'); await rg(page, 'ALL'); const s = await page.evaluate(() => ({ real: currentChart.isRealBars, n: currentChart.bars.length, badge: document.getElementById('cmDataBadge').hidden }));
      check(n + '：長日線抓不到：照平常的長度畫真的資料，不是示範資料', s.real && s.n === 365 && s.badge, s); check(n + '：長日線抓不到也沒有程式錯誤', !errors.length, errors); await context.close(); }
    { const { context, page, errors } = await open(br, PC(562, 430), W + '&compact=1', null, '9908'), cnt = async () => { await page.waitForTimeout(350); return st(page); };
      const a = await cnt(); await page.click('#cmRngBtn'); await page.click('#cmMinPop [data-prg="3M"]'); const b = await cnt(); await page.setViewportSize({ width: 1400, height: 860 }); const c = await cnt(); await rg(page, '1Y'); await page.setViewportSize({ width: 562, height: 430 }); const d = await cnt();
      check(n + '：看盤那一格放大、縮回：各照各的根數', b.count === daysFrom('2026-09-05', DAILY) && c.count > b.count && c.slot < 8 && d.count === b.count, { a, b, c, d }); check(n + '：放大縮回沒有程式錯誤', !errors.length, errors); await context.close(); }
    for (const [nm, opt, q, want] of [['電腦', PC(1400, 860), W, 2364], ['iPad', (({ defaultBrowserType, ...x }) => x)(devices['iPad Pro 11 landscape']), W + '&compact=1', 700364]]){
      const { context, page, errors } = await open(br, opt, q, null, 'ICX_ind_9901'), v = await page.evaluate(() => { const b = currentChart.bars; return b[b.length - 1].volume; });
      check(n + '：族群指數的量，' + nm + (want < 1e4 ? '＝成交值（億）' : '照舊是張數'), v === want, v); check(n + '：族群指數（' + nm + '）沒有程式錯誤', !errors.length, errors); await context.close(); }
  },
  '深色版': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1400, 860), '&tf=daily&kver=v1');
    const s = await page.evaluate(() => { const e = getComputedStyle(document.querySelector('#cmRange')), b = getComputedStyle(document.querySelector('#cmRange [data-rg="6M"]')); return { bg: e.backgroundColor, c: b.color, light: document.body.classList.contains('kit-wen') }; });
    check(n + '：K線第一版是黑底：週期列也是深色底、淺色字', !s.light && s.bg === 'rgb(30, 41, 59)' && s.c === 'rgb(203, 213, 225)', s); check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
};
(async () => {
  html = await renderHome();
  const server = await startServer(), browser = await chromium.launch(), work = Object.keys(T).filter((k) => !process.env.ONLY || k.includes(process.env.ONLY));
  const lane = async () => { for (let k; (k = work.shift()); ){ try { await T[k](browser, k); } catch (e){ check(k + '（整段跑不完）', false, String((e && e.message) || e).slice(0, 300)); } } };
  await Promise.all([lane(), lane(), lane()]);
  await browser.close(); server.close();
  const bad = results.filter((x) => !x).length; console.log('\n' + (bad ? '❌ ' + bad + ' 項沒過' : '✅ 全部通過') + '（' + (results.length - bad) + '／' + results.length + '）'); process.exit(bad ? 1 : 0);
})();
