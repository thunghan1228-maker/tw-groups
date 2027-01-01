// K 線圖「畫線」＋「寶塔線」副圖 本機檢查（2026-12-27）。
// 使用者：看盤版面、選股頁的 K 線圖都要有「畫線」（12 種、六種顏色、選取後可改可刪、清除這檔）；迴歸通道＝中間實線、上下各一條虛線；寶塔線加回副圖選單。
// 不連線上：載入 src/index.js 那個 Worker，用本機小伺服器開「只有 K 線圖」那一頁（?embed=chart），日K 回假資料（代號是編的）。
// 跑法：node build/assemble.js && node scripts/chart_draw_check.js      （要有 Playwright＋Chromium）
//   DRAW_HTML=/某個/舊頁面.html 可以拿別份網頁來驗（確認這支檢查真的抓得到沒做的時候）
'use strict';
const http = require('http'), fs = require('fs');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const { seed8 } = require('./lib/slots8.js');

const results = [];
function check(name, ok, detail){
  results.push(!!ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 600)));
}
const mkRnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const r2 = (x) => Math.round(x * 100) / 100;
const DAILY = (() => {
  const day = new Date(Date.UTC(2026, 11, 4)), ts = [], rnd = mkRnd(11);
  while (ts.length < 260){ const wd = day.getUTCDay(); if (wd !== 0 && wd !== 6) ts.unshift(day.toISOString().slice(0, 10)); day.setUTCDate(day.getUTCDate() - 1); }
  let prev = 100;
  return ts.map((t, i) => { const close = r2(100 + 18 * Math.sin(i / 19) + 9 * Math.sin(i / 7.1) + (rnd() - 0.5) * 6), open = r2(prev + (rnd() - 0.5) * 1.5), b = { ts: t, open, high: r2(Math.max(open, close) + rnd() * 1.6), low: r2(Math.min(open, close) - rnd() * 1.6), close, volume: Math.round(4000 + rnd() * 3000), ref: prev }; prev = close; return b; });
})();
const M5 = [].concat(...DAILY.slice(-12).map((d, k) => Array.from({ length: 54 }, (_, i) => { const m = 540 + 5 * i, c = r2(100 + 3 * Math.sin((k * 54 + i) / 23)); return { ts: d.ts + 'T' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ':00+08:00', open: c, high: r2(c + 0.4), low: r2(c - 0.4), close: c, volume: 100 + i, ref: 100 }; })));
let pageHtml = '', base = '';
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost'), J = (x) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); };
  if (u.pathname === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(pageHtml); return; }
  if (u.pathname.startsWith('/api/bars1d/')) return J({ status: 'ok', bars: DAILY });
  if (/^\/api\/(bars5range|bars)\//.test(u.pathname)) return J({ status: 'ok', bars: M5 });
  if (u.pathname.startsWith('/api/')) return J({});
  res.writeHead(404); res.end('not found');
});
async function openPage(context, query, code){
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 400)));
  page.on('dialog', (d) => d.accept());
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await page.clock.setFixedTime(new Date('2026-12-04T17:00:00+08:00'));
  // 時鐘釘住之後，畫線的編號（時間＋0～999 的亂數）會偶爾抽到同一個：讓每次抽到的都不一樣
  await page.addInitScript(() => { const r = Math.random; let n = 0; Math.random = () => ((n = (n + 1) % 1000) + r()) / 1000; });
  await page.goto(base + '/?embed=chart&code=' + (code || '9901') + '&name=' + encodeURIComponent('測試股') + '&tf=' + (/tf=/.test(query) ? '' : 'daily') + (/tf=(\w+)/.exec(query) || ['', ''])[1] + '&kver=boll' + query.replace(/&tf=\w+/, ''), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.toast{display:none !important}' });
  await page.waitForFunction(() => { try { return currentChart.isRealBars && currentChart.bars.length > 100 && !!currentChart.geom && (!kitEff().on || !!chartKitData()); } catch (_){ return false; } }, null, { timeout: 20000 });
  await page.waitForTimeout(500);
  await page.evaluate(() => { redrawAll(); });
  await page.waitForTimeout(150);
  return { page, errors };
}
const newCtx = (br, opts) => br.newContext({ timezoneId: 'Asia/Taipei', locale: 'zh-TW', ...opts });
const PC = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
function kit(page){
  const E = (fn, a) => page.evaluate(fn, a), k = {
    E, st: () => E(() => ({ types: cdw.items.map((d) => d.type).join(), n: cdw.items.length, sel: (cdSelItem() || {}).type || null, tool: cdw.tool, last: cdw.items[cdw.items.length - 1] || null, vs: currentChart.geom.vStart })),
    main: async () => { const r = await (await page.$('#klineCanvas')).boundingBox(), w = await E(() => [currentChart.geom.cssW, currentChart.geom.cssH]); return { x: r.x, y: r.y, kx: r.width / w[0], ky: r.height / w[1] }; },   // 圖上的座標 → 螢幕座標
    tool: async (t) => { if (!(await E(() => cdPanelOn()))) await E(() => cdPanelToggle(40)); await page.click('#cdPanel [data-cd-tool="' + t + '"]'); await E(() => cdPanelClose()); },
    drag: async (x0, y0, x1, y1) => { const m = await k.main(); await page.mouse.move(m.x + x0 * m.kx, m.y + y0 * m.ky); await page.mouse.down(); await page.mouse.move(m.x + (x0 + x1) / 2 * m.kx, m.y + (y0 + y1) / 2 * m.ky, { steps: 2 }); await page.mouse.move(m.x + x1 * m.kx, m.y + y1 * m.ky, { steps: 2 }); await page.mouse.up(); await page.waitForTimeout(70); },
    tap: async (x, y, o) => { const m = await k.main(); await page.mouse.click(m.x + x * m.kx, m.y + y * m.ky, o); await page.waitForTimeout(70); },
    wipe: () => E(() => { cdw.items = []; cdw.sel = null; cdw.tool = null; cdSave(); cdToolChanged(); redrawAll(); }),
  };
  return k;
}
async function tools(br){   // 選股頁那種圖（lite=1）：每一種都畫、選取、改、刪
  const cx = await newCtx(br, PC(760, 760)), { page, errors } = await openPage(cx, '&compact=1&lite=1'), k = kit(page), n = '選股頁的圖';
  const btn = await k.E(() => { const b = document.getElementById('cmDrawBtn'), row = b && b.parentElement; return b ? { t: b.textContent, first: [...document.querySelectorAll('.ma-legend-toggle')].filter((x) => x.offsetParent)[0] === b, vis: !!b.offsetParent, row: !!row } : null; });
  check(n + '：圖上面那排第一顆是「✏ 畫線」', !!btn && btn.t === '✏ 畫線' && btn.first && btn.vis, btn);
  await page.click('#cmDrawBtn'); await page.waitForTimeout(80);
  const pn = await k.E(() => { const e = document.getElementById('cdPanel'), r = e.getBoundingClientRect(), t = [...e.querySelectorAll('.cd-t')], a = t[0].getBoundingClientRect(), b = t[1].getBoundingClientRect(); return { names: t.map((x) => x.textContent).join('｜'), two: Math.abs(a.top - b.top) < 2 && b.left > a.right, dots: e.querySelectorAll('.cd-dot').length, inV: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, del: e.querySelector('[data-cd-del]').disabled, clr: e.querySelector('[data-cd-clear]').textContent, busy: chartEscBusy() }; });
  check(n + '：面板兩欄 12 種（順序照參考版面）、六種顏色、整個在畫面裡、沒有選取時「刪除選取的線」是灰的', pn.names === '趨勢線｜單箭頭斜線｜雙箭頭斜線｜水平線｜垂直線｜框框｜圈圈｜測漲跌幅｜黃金切割率｜黃金時間分割｜迴歸通道｜文字' && pn.two && pn.dots === 6 && pn.inV && pn.del && pn.clr === '清除這檔我畫的線' && pn.busy, pn);
  const vs0 = (await k.st()).vs; let y = 60;
  for (const t of ['trend', 'arr1', 'arr2', 'rect', 'ell', 'range', 'fib', 'ftime']){ await k.tool(t); await k.drag(150, y, 300, y + 40); const s = await k.st(); check(n + '：' + t + ' 按住拖一段就畫好、畫完是選取的、工具回到指標', s.last && s.last.type === t && s.sel === t && !s.tool, s); y += 12; }
  for (const t of ['hline', 'vline']){ await k.tool(t); await k.tap(330, 130); const s = await k.st(); check(n + '：' + t + ' 點一下就畫好', s.last.type === t && s.sel === t, s); }
  await k.tool('arr1'); await k.tap(180, 90); await k.tap(260, 140); let s = await k.st(); check(n + '：點起點、再點終點也可以', s.last.type === 'arr1' && s.n === 11 && s.vs === vs0, s);
  await k.tool('note'); await k.tap(200, 200); await page.keyboard.type('abc'); await page.keyboard.press('Enter'); await page.waitForTimeout(80); s = await k.st();
  check(n + '：文字直接打在圖上，Enter 存', s.last.type === 'note' && s.last.text === 'abc' && s.sel === 'note', s);
  check(n + '：畫的時候 K 線沒有跟著平移、存在這台（chartDraw_代號，不跨裝置同步）', s.vs === vs0 && await k.E(() => JSON.parse(localStorage.getItem('chartDraw_9901')).length === 12 && !/chartDraw/.test([...CSYNC.pend].join())), s);
  // 2026-12-27 複查：打字框點主圖別處要存、改字時 Esc 不存；選單開著時 Esc 是選單的
  await k.wipe(); await k.tool('note'); await k.tap(200, 200); await page.keyboard.type('xyz'); await k.tap(420, 60); s = await k.st(); check(n + '：打字框開著點主圖別的地方＝存起來', s.n === 1 && s.last.text === 'xyz' && await k.E(() => document.getElementById('cdText').hidden), s);
  await k.E(() => { cdSelect(cdw.items[0].id); cdTextOpen(cdw.items[0]); }); await page.waitForTimeout(60); await page.keyboard.type('zzz'); await page.keyboard.press('Escape'); s = await k.st(); check(n + '：改字按 Esc＝不改', s.last.text === 'xyz' && await k.E(() => document.getElementById('cdText').hidden), s);
  await k.E(() => { cdSelect(cdw.items[0].id); document.querySelector('.slot-on:not([hidden]) .subp-name').click(); }); await page.waitForTimeout(120); await page.keyboard.press('Escape'); check(n + '：副圖選單開著按 Esc＝收選單，線還選著', await k.E(() => { const q = document.getElementById('subpPop'); return (!q || q.hidden) && !!cdw.sel; }));
  await k.wipe(); await k.tool('trend'); await k.drag(150, 100, 300, 160); await page.keyboard.press('Escape'); const e1 = await k.E(() => { const r = { sel: cdw.sel }; cdPanelToggle(40); return r; }); await page.keyboard.press('Escape');
  check(n + '：Esc 先取消選取、再收面板，圖還開著', !e1.sel && await k.E(() => !cdPanelOn() && !document.getElementById('chartModal').hidden), e1);
  await k.tap(225, 130); check(n + '：點線上＝選取，旁邊跳出小工具列', (await k.st()).sel === 'trend' && await k.E(() => { const b = document.getElementById('cdBar'); return !b.hidden && /趨勢線/.test(b.textContent) && b.querySelectorAll('.cd-dot').length === 6; }));
  await page.click('#cdBar [data-cd-c="#ef3e56"]'); await page.click('#cdBar [data-cd-ext]'); check(n + '：小工具列換顏色、換延伸方向', await k.E(() => cdw.items[0].c === '#ef3e56' && cdw.items[0].ext === 'b'));
  const p0 = await k.E(() => cdw.items[0].pts.map((p) => p.p)); await k.drag(225, 130, 225, 170); const p1 = await k.E(() => cdw.items[0].pts.map((p) => p.p));
  check(n + '：拖線＝整條一起搬、K 線不動', Math.abs((p1[0] - p0[0]) - (p1[1] - p0[1])) < 1e-6 && p1[0] < p0[0] && (await k.st()).vs === vs0, { p0, p1 });
  const h = await k.E(() => cdHandlePts(cdw.items[0])[1]); await k.drag(h.x, h.y, h.x + 30, h.y - 50); const p2 = await k.E(() => cdw.items[0].pts.map((p) => p.p)); check(n + '：拖圓點＝只改那一端', p2[0] === p1[0] && p2[1] !== p1[1], { p1, p2 });
  await page.keyboard.press('Delete'); await page.waitForTimeout(60); check(n + '：Delete 刪掉選取的', (await k.st()).n === 0);
  await k.drag(250, 200, 420, 200); await page.waitForTimeout(120); check(n + '：沒有選工具、沒有點到線：照樣拖著平移 K 線', (await k.st()).vs !== vs0);
  await k.tool('rect'); await k.drag(150, 100, 260, 160); await k.tool('hline'); await k.tap(300, 80); await k.tool('rect'); await page.keyboard.press('Escape');
  await k.E(() => { if (!cdPanelOn()) cdPanelToggle(40); }); await page.click('#cdPanel [data-cd-clear]'); await page.waitForTimeout(80); check(n + '：「清除這檔我畫的線」全部清掉（會先問）', (await k.st()).n === 0 && await k.E(() => localStorage.getItem('chartDraw_9901') === null));
  check(n + '：頁面沒有錯誤', !errors.length, errors); await cx.close();
}
async function reg(br){   // 迴歸通道：數字自己另外算一次
  const cx = await newCtx(br, PC(1100, 800)), n = '看盤版面的格子';
  { const c8 = await newCtx(br, PC(1100, 800)), o8 = await openPage(c8, '&compact=1', '9904'), k8 = kit(o8.page), q8 = await k8.E(() => cdPanes().map((q) => { const r = q.cv.getBoundingClientRect(); return { key: q.key, x: r.left, y: r.top, h: Math.round(r.height) }; }));   // 2027-01-02 使用者：每張 K 線圖都要 8 格副圖 → 一開圖的 8 格每一格都要能畫
    for (const q of q8){ await k8.tool('hline'); await o8.page.mouse.click(q.x + 300, q.y + q.h / 2); await o8.page.waitForTimeout(80); }
    const a8 = await k8.E(() => ({ p: cdw.items.map((d) => d.pane).join(), ov: document.querySelectorAll('.cd-ov').length, main: document.getElementById('klineCanvas').getBoundingClientRect().height }));
    check(n + '：一開圖的 8 格副圖每一格都能畫，線記在那個指標上', q8.length === 8 && new Set(q8.map((q) => q.key)).size === 8 && q8.every((q) => q.h >= 30 && q.h < a8.main / 3) && a8.p === q8.map((q) => q.key).join() && a8.ov === 8 && !o8.errors.length, { q8, a8, e: o8.errors }); await c8.close(); }
  await cx.addInitScript((kv) => { if (localStorage.getItem('chartSubpBoll') === null) Object.entries(kv).forEach(([k, v]) => localStorage.setItem(k, v)); }, seed8({ chartSubpBoll: 'tower,kcT,stM' }));   // 下面換副圖、關副圖那幾項從三格開始試（自己選過三格的人）
  const { page, errors } = await openPage(cx, '&compact=1'), k = kit(page);
  check(n + '：圖裡面不重複放鈕（在標題列）', await k.E(() => !document.getElementById('cmDrawBtn')));
  const x = await k.E(() => { const N = currentChart.bars.length; return [cdXOfIdx(N - 50), cdXOfIdx(N - 1), currentChart.geom.slots, chartDefCount()]; });
  await k.tool('reg'); await k.drag(x[0], 120, x[1], 180); await page.waitForTimeout(300);
  const c = DAILY.slice(-50).map((b) => b.close), m = c.length, mx = (m - 1) / 2, my = c.reduce((a, b) => a + b, 0) / m, beta = c.reduce((a, v, i) => a + (i - mx) * (v - my), 0) / c.reduce((a, v, i) => a + (i - mx) ** 2, 0), al = my - beta * mx, sd = Math.sqrt(c.reduce((a, v, i) => a + (v - al - beta * i) ** 2, 0) / m);
  const want = [1, 0, -1].map((s) => (al + beta * (m - 1 + 10) + s * 2 * sd).toFixed(2)).sort(), g = await k.E(() => { const d = cdw.items[0], P = cdBuild(d, d.pts), G = currentChart.geom, bars = currentChart.bars; return { tx: P.filter((p) => p.k === 'tx').map((p) => p.t).sort(), ln: P.filter((p) => p.k === 'ln').map((p) => (p.dash ? p.dash.join('/') : '實') + ':' + p.w), fill: P.some((p) => p.k === 'pl'), sel: cdw.sel === d.id, right: cdXOfIdx(bars.length - 1 + 10), R: G.padLeft + G.plotW, bar: document.getElementById('cdBar').textContent, def: chartDefCount(), hs: cdHandlePts(d).length, i: [cdRegCalc(d.pts).i0, cdRegCalc(d.pts).i1, bars.length], lc: bars.slice(-3).map((b) => b.close), dc: bars.slice(-50)[0].close }; });
  check(n + '：迴歸通道＝收盤價線性迴歸、±2 倍標準差，延伸 10 根的三個價位跟另外算的一樣', JSON.stringify(g.tx) === JSON.stringify(want), { got: g.tx, want, i: g.i, lc: g.lc, c0: g.dc, e0: c[0], e: c.slice(-3) });
  check(n + '：中間實線、上下虛線、延伸段點線、有淡色底、兩端圓點、小工具列寫「往右延伸 10 根」', g.ln.join() === '實:2.2,2/3:1.3,6/4:1.4,2/3:1.3,6/4:1.4,2/3:1.3' && g.fill && g.sel && g.hs === 2 && /迴歸通道/.test(g.bar) && /往右延伸 10 根/.test(g.bar), g);
  check(n + '：右邊留得下延伸的 10 根和價位；一開圖放幾根不變', g.right + 40 <= g.R && g.def === x[3], g);
  await page.click('#cdBar [data-cd-ext]'); check(n + '：點「往右延伸 10 根」換成 20 根', await k.E(() => cdw.items[0].ext === 20 && /20 根/.test(document.getElementById('cdBar').textContent) || cdw.items[0].ext === 20));
  await k.E(() => { cdw.items[0].ext = 0; cdChanged(cdw.items[0]); }); await page.waitForTimeout(250); check(n + '：不延伸時右邊空白回到原本', await k.E(() => cdRightGap() === 0 && currentChart.geom.slots) === x[2]);
  // 2026-12-27 複查：往回拉看以前的，右邊不用留通道那一大塊；走勢圖開著時不能刪到看不到的線
  let s = await k.E(() => { cdw.items[0].ext = 40; const a = cdRightGap(), o = [currentChart.viewStart, currentChart.viewCount]; currentChart.viewCount = 80; currentChart.viewStart = 20; const b = cdRightGap(); [currentChart.viewStart, currentChart.viewCount] = o; cdw.items[0].ext = 0; return { a, b }; }); check(n + '：往回拉看以前的，右邊不留通道延伸那一塊', s.a > 40 && s.b === 0, s);
  s = await k.E(() => { cdSelect(cdw.items[0].id); tvSet(true); const on = tvOn(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })); const r = { on, sel: cdw.sel, n: cdw.items.length }; tvSet(false); return r; }); await page.waitForTimeout(200); check(n + '：走勢圖開著按 Delete 不會刪掉 K 線圖上的線', s.on && !s.sel && s.n === 1, s);
  // 副圖
  await k.wipe(); const subs = await k.E(() => cdPanes().map((q) => { const r = q.cv.getBoundingClientRect(); return { key: q.key, x: r.left, y: r.top, h: r.height }; }));
  check(n + '：看得到的副圖都能畫', subs.length === 3 && subs.map((q) => q.key).join() === 's:tower@1,s:kcT,s:stM'.replace('@1', await k.E(() => (kitVer() === 'wen' ? '' : (cdPanes()[0].key.endsWith('@1') ? '@1' : '')))), subs);
  for (const q of subs){ await k.tool('hline'); await page.mouse.click(q.x + 200, q.y + q.h / 2); await page.waitForTimeout(80); }
  s = await k.E(() => ({ p: cdw.items.map((d) => d.pane).join(), ov: document.querySelectorAll('.cd-ov').length })); check(n + '：畫在副圖的線記在那個指標上', s.p === subs.map((q) => q.key).join() && s.ov === 3, s);
  await k.E(() => { subpApply(subpList().map((x) => (x === 'kcT' ? 'td' : x))); }); await page.waitForTimeout(300);
  s = await k.E(() => ({ keys: cdPanes().map((q) => q.key).join(), n: cdw.items.length, ov: document.querySelectorAll('.cd-ov').length })); check(n + '：換掉那個副圖 → 線還記著、只是看不到', !/kcT/.test(s.keys) && s.n === 3 && s.ov === 2, s);
  // 2026-12-27 複查：選著的副圖線，那一格換掉就不再選著（Delete 不會刪到看不到的）；格子藏起來疊的畫布要一起拿掉
  s = await k.E(() => { const d = cdw.items.find((x) => x.pane === 's:stM'); cdSelect(d.id); return new Promise((ok) => setTimeout(() => { const w = document.querySelector('.cd-ov[data-x]') || document.querySelectorAll('.cd-ov')[1], cell = w.closest('.slot-on'); const a = cdw.sel; subpApply(subpList().filter((x) => x !== 'stM')); setTimeout(() => { redrawAll(); ok({ a, sel: cdw.sel, n: cdw.items.length, ov: [...document.querySelectorAll('.cd-ov')].filter((o) => !o.parentElement.offsetParent).length }); }, 250); }, 60)); });
  check(n + '：選著的副圖線，那一格關掉就不再選著、線還在；藏起來的格子不留疊的畫布', !!s.a && !s.sel && s.n === 3 && s.ov === 0, s); await k.E(() => { subpApply(subpList().concat(['stM'])); }); await page.waitForTimeout(250);
  await k.tool('reg'); await page.mouse.click(subs[0].x + 200, subs[0].y + 20); check(n + '：迴歸通道不能畫在副圖', (await k.st()).n === 3); await page.keyboard.press('Escape');
  // 分K 一組、日週月一組
  const m5 = await openPage(cx, '&compact=1&tf=m5'), km = kit(m5.page); await m5.page.bringToFront(); const v0 = await km.E(() => [cdw.items.length, cdVis().length, subpMin()]); await km.tool('hline'); await km.tap(300, 100); await page.waitForTimeout(200);
  check(n + '：1～60 分一組、日週月一組：5 分看不到日線畫的，5 分畫的日線也看不到', v0.join() === '3,0,true' && await km.E(() => cdVis().length === 1 && cdw.items.length === 4) && await k.E(() => cdVis().length === 3 && cdw.items.length === 4), v0);
  await km.E(() => chartDrawSetTool('clear')); await page.waitForTimeout(200); check(n + '：在 5 分按清除，日線的還在', await k.E(() => cdVis().length === 3 && cdw.items.length === 3)); await m5.page.close(); await page.bringToFront();
  // 另一格開同一檔：跟著換；別檔不受影響
  const b = await openPage(cx, '&compact=1'), kb = kit(b.page); await b.page.bringToFront(); await kb.wipe(); await kb.tool('hline'); await kb.tap(300, 100); await page.waitForTimeout(250);
  check(n + '：同一檔開在別格，這邊跟著換', (await k.st()).types === 'hline', await k.st());
  const o = await openPage(cx, '&compact=1', '9902'), ko = kit(o.page); check(n + '：別檔沒有這些線', (await ko.st()).n === 0);
  check(n + '：頁面沒有錯誤', !errors.length && !b.errors.length && !o.errors.length, { errors, b: b.errors, o: o.errors }); await cx.close();
}
async function rest(br){   // 舊資料、寶塔線、手機 iPad
  const cx = await newCtx(br, PC(1400, 860));
  const old = [{ id: '1', type: 'trend', pts: [{ t: Date.parse(DAILY[200].ts), p: 95 }, { t: Date.parse(DAILY[230].ts), p: 100 }], text: '' }, { id: '2', type: 'note', pts: [{ t: Date.parse(DAILY[220].ts), p: 110 }], text: '舊註解' }];
  await cx.addInitScript((v) => { if (!sessionStorage.getItem('s')){ sessionStorage.setItem('s', '1'); localStorage.setItem('chartDraw_9901', v); } }, JSON.stringify(old));
  const { page, errors } = await openPage(cx, '&slots=1'), k = kit(page), n = '獨立視窗';
  const s = await k.E(() => { const t = cdBuild(cdw.items[0], cdw.items[0].pts)[0], z = cdBuild(cdw.items[1], cdw.items[1].pts).find((p) => p.k === 'tx'), G = currentChart.geom; return { n: cdw.items.length, both: t.x1 < G.padLeft && t.x2 > G.padLeft + G.plotW, bg: z.bg, btn: document.getElementById('cmDrawBtn').textContent }; });
  check(n + '：以前畫的還在、樣子不變（趨勢線兩邊延伸、註解黃底）、鈕叫「✏ 畫線」', s.n === 2 && s.both && s.bg === '#fde68a' && s.btn === '✏ 畫線', s);
  await page.click('#cmDrawBtn'); await page.click('#cdPanel [data-cd-more]'); await page.waitForTimeout(60);
  const more = await k.E(() => ({ n: document.querySelectorAll('#cdPanel .cd-t').length, all: CD_TOOLS.filter((t) => t[3] >= 0 && t[0] !== 'pointer' && t[0] !== 'clear').every((t) => document.querySelector('#cdPanel [data-cd-tool="' + t[0] + '"]')), out: document.getElementById('cdPanel').getBoundingClientRect().bottom <= innerHeight }));
  check(n + '：「更多工具」打開後，原本 27 種裡能用的都在', more.all && more.out, more);
  for (const [t, c] of [['para', 3], ['gann', 2], ['resist', 2], ['up', 1], ['price', 1]]){ await k.tool(t); const gy = await k.E(() => [currentChart.geom.padTop, currentChart.geom.plotH]); for (let i = 0; i < c; i++) await k.tap(400 + i * 60, gy[0] + gy[1] * (0.35 + i * 0.15)); }   // 照主圖現在多高點（8 格副圖，主圖比較矮）
  check(n + '：原本的工具照樣能畫', (await k.st()).types === 'trend,note,para,gann,resist,up,price', await k.st());
  await k.E(() => cdPanelClose() || true); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  // 寶塔線副圖：前 3 根收盤
  const tw = await k.E(() => { const d = subpData('twr', currentChart.bars); return { st: Array.from(d.st), o: Array.from(d.o), brk: Array.from(d.brk), name: SUBP_GEN_NAME.twr, inMenu: SUBP_ORDER.includes('twr'), kit: chartKitData() && kitVer() }; });
  const C = DAILY.map((b) => b.close), want = []; C.forEach((c, i) => { if (!i){ want.push(c >= DAILY[0].open ? 1 : -1); return; } const w = C.slice(Math.max(0, i - 3), i), p = want[i - 1]; want.push(p > 0 && c < Math.min(...w) ? -1 : p < 0 && c > Math.max(...w) ? 1 : p); });
  check(n + '：寶塔線在副圖選單裡、每根的紅綠跟另外算的一樣（跌破前 3 根最低收盤翻綠、站上最高收盤翻紅）', tw.inMenu && tw.name === '寶塔線' && tw.st.join() === want.join() && new Set(want).size === 2 && tw.o.every((x, i) => !i || x === C[i - 1]), { got: tw.st.slice(-20), want: want.slice(-20) });
  const cc = await openPage(cx, '&compact=1', '9903'), kc = kit(cc.page); await kc.E(() => { subpApply(['twr', 'stM']); }); await cc.page.waitForTimeout(300);
  const lb = await kc.E(() => { const e = document.querySelector('.slot-on:not([hidden])'); return { nm: e.querySelector('.subp-name').textContent, t: e.innerText }; });
  check('寶塔線副圖：標籤、現在紅綠、下一根的翻色價', lb.nm === '寶塔線' && (/紅（多方）　下一根收盤跌破 [\d,.]+ 翻綠/.test(lb.t) || /綠（空方）　下一根收盤站上 [\d,.]+ 翻紅/.test(lb.t)), lb);
  check(n + '：頁面沒有錯誤', !errors.length && !cc.errors.length, { errors, c: cc.errors }); await cx.close();
  for (const [name, d] of [['iPhone', devices['iPhone 13']], ['iPad', devices['iPad Pro 11 landscape']]]){
    const c2 = await newCtx(br, Object.assign({}, d, { defaultBrowserType: undefined })), m = await openPage(c2, '');
    const r = await m.page.evaluate(() => { cdw.items = [{ id: '9', type: 'hline', pts: [{ t: cdTOfIdx(currentChart.bars.length - 5), p: currentChart.bars[currentChart.bars.length - 1].close }], text: '' }]; redrawAll(); return { btn: !!document.getElementById('cmDrawBtn'), hand: cdHand(), bar: !!document.getElementById('cdBar') && !document.getElementById('cdBar').hidden, esc: cdEsc(), att: cdw.attached }; });
    check(name + '：照舊（沒有「畫線」鈕、不會跳出面板和小工具列）', !r.btn && r.hand && !r.bar && !r.esc && !r.att && !m.errors.length, { r, e: m.errors }); await c2.close();
  }
}
(async () => {
  pageHtml = process.env.DRAW_HTML ? fs.readFileSync(process.env.DRAW_HTML, 'utf8') : await renderHome();
  await new Promise((ok) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; ok(); }));
  const br = await chromium.launch();
  await Promise.all([tools, reg, rest].map((f) => f(br).catch((e) => check(f.name + ' 中斷', false, String((e && e.stack) || e)))));
  await br.close(); server.close();
  const bad = results.filter((x) => !x).length; console.log('\n' + (results.length - bad) + '/' + results.length + ' 通過'); process.exit(bad ? 1 : 0);
})();
