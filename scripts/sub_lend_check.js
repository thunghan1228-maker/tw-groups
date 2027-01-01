// K 線圖副圖「借券」本機檢查（2026-12-31 使用者：參考版面的副圖有借券，我們沒有）。
// 不連線上：載入 src/index.js 那個 Worker，用本機小伺服器開「只有 K 線圖」那一頁（?embed=chart），全部回假資料（代號是編的）。
// 跑法：node build/assemble.js && node scripts/sub_lend_check.js      （要有 Playwright＋Chromium；SUBP_HTML=/某個/舊頁面.html 可以拿別份網頁來驗）
'use strict';
require('./lib/net_guard'); const { seed8, lsp } = require('./lib/slots8');   // 這支沒有自己擋掉的請求，一律不送到正式站
const http = require('http'), fs = require('fs');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}
const mkRnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, r2 = (x) => Math.round(x * 100) / 100;
function tradeDates(n){ const day = new Date(Date.UTC(2026, 11, 4)), out = []; while (out.length < n){ const wd = day.getUTCDay(); if (wd !== 0 && wd !== 6) out.unshift(day.toISOString().slice(0, 10)); day.setUTCDate(day.getUTCDate() - 1); } return out; }
const DAYS = tradeDates(260), FROM = 232, rnd = mkRnd(11);   // 借券從第 232 根開始有（只收了 28 天，跟剛上線的時候一樣）
let prev = 100;
const DAILY = DAYS.map((ts, i) => { const close = r2(100 * (1 + 0.15 * Math.sin(i / 19) + (rnd() - 0.5) * 0.04)), open = r2(prev * (1 + (rnd() - 0.5) * 0.01)); const b = { ts, open, high: r2(Math.max(open, close) * 1.01), low: r2(Math.min(open, close) * 0.99), close, volume: 5000 + i, ref: prev }; prev = close; return b; });
// 先一路增加、再一路減少；中間一天沒收到（null）、一天跟前一天一樣、一天是 0；最後一根＝今天，還沒公布
const LEND = DAYS.map((d, i) => (i < FROM || i === DAYS.length - 1 ? null : i === 240 ? null : i === 243 ? 5000 + 242 * 7 : i === 246 ? 0 : i < 250 ? 5000 + i * 7 : 9000 - i * 11));
DAILY.forEach((b, i) => { b.sblBal = LEND[i]; b.marginBal = 20000 + i; b.shortBal = 900 + i; });
const NONE = DAILY.map((b) => Object.assign({}, b, { sblBal: null })), OLD = DAILY.map((b) => { const c = Object.assign({}, b); delete c.sblBal; return c; });   // 後端還沒更新：連欄位都沒有
const M5 = [].concat(...DAYS.slice(-5).map((d) => Array.from({ length: 54 }, (_, k) => { const m = 540 + 5 * k; return { ts: d + 'T' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ':00+08:00', open: 100, high: 101, low: 99, close: 100 + (k % 3) / 2, volume: 50 }; })));

let pageHtml = '', base = '';
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost'), J = (x) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); };
  if (u.pathname === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(pageHtml); return; }
  if (u.pathname.startsWith('/api/bars1d/')) return J({ status: 'ok', bars: u.pathname.endsWith('/9402') ? NONE : u.pathname.endsWith('/9403') ? OLD : DAILY });
  if (/^\/api\/(bars5range|bars)\//.test(u.pathname)) return J({ status: 'ok', bars: u.pathname.includes('range') ? M5 : M5.slice(-54) });
  if (u.pathname.startsWith('/api/idx-bars/')) return J({ status: 'ok', bars: OLD.map((b) => ({ ts: b.ts, open: b.open * 200, high: b.high * 200, low: b.low * 200, close: b.close * 200, volume: 1e6 })) });
  if (u.pathname.startsWith('/api/')) return J({});
  res.writeHead(404); res.end('not found');
});
async function open(browser, ctx, store){
  const context = await browser.newContext({ ...ctx, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await context.addInitScript(lsp); if (store) await context.addInitScript((kv) => { try { Object.entries(kv).forEach(([k, v]) => { if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }); } catch (_){} }, seed8(store));
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error' && /^subp/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await page.clock.setFixedTime(new Date('2026-12-04T17:00:00+08:00'));
  return { context, page, errors };
}
async function go(page, code, query, min){
  await page.goto(base + '/?embed=chart&code=' + code + '&name=' + encodeURIComponent('測試') + query, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.toast{display:none !important}' });
  await page.waitForFunction((min) => { try { return currentChart.isRealBars && currentChart.bars.length > min; } catch (_){ return false; } }, min || 100, { timeout: 20000 });
  await page.waitForTimeout(500); await page.evaluate(() => { redrawAll(); redrawAll(); }); await page.waitForTimeout(200);
}
const EL = '.subp-gen[data-subp="lend"]:not([hidden])';
const look = (page) => page.evaluate((EL) => {
  const el = document.querySelector(EL); if (!el) return null;
  const P = CanvasRenderingContext2D.prototype, f0 = P.fillText, r0 = P.fillRect, cv = el.querySelector('canvas'), txt = [], box = [];
  P.fillText = function (t){ if (this.canvas === cv) txt.push(String(t)); return f0.apply(this, arguments); };
  P.fillRect = function (x, y, w, h){ if (this.canvas === cv) box.push([Math.round(y), Math.round(y + h), String(this.fillStyle)]); return r0.apply(this, arguments); };
  try { subpDrawGen(el, 'lend'); } finally { P.fillText = f0; P.fillRect = r0; }
  const d = subpData('lend', currentChart.bars);
  return { name: el.querySelector('.subp-name') && el.querySelector('.subp-name').textContent, val: el.querySelector('.subp-val').textContent, txt: txt.join('｜'), boxes: box.length, cdY: cv.__cdY || null, first: d.first, line: d.line && Array.from(d.line), v: d.v && Array.from(d.v), days: currentChart.bars.map((b) => dailyBarDay(b)) };
}, EL);
const same = (a, b) => Array.isArray(a) && a.length === b.length && a.every((x, i) => (x === null || x === undefined ? b[i] === null : b[i] !== null && Math.abs(x - b[i]) < 1e-6));
const diff = (L) => L.map((x, i) => (i && x !== null && L[i - 1] !== null ? x - L[i - 1] : null));
const lastOf = (days, day0) => days.map((d, i) => { const nx = days[i + 1] || '9999'; let v = null; DAYS.forEach((x, k) => { if (x >= d && x < nx && LEND[k] !== null) v = LEND[k]; }); return v; });   // 週線、月線：那一段最後一個有數字的日子
const PC = { viewport: { width: 1900, height: 940 }, deviceScaleFactor: 1 }, Q = '&kver=ref&compact=1&tf=';

(async () => {
  pageHtml = process.env.SUBP_HTML ? fs.readFileSync(process.env.SUBP_HTML, 'utf8') : await renderHome();
  await new Promise((ok) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; ok(); }));
  const browser = await chromium.launch();
  try {
    const { context, page, errors } = await open(browser, PC, { chartSubpRef: 'td4,lend' });
    await go(page, '9401', Q + 'daily');
    const N = DAYS.length, a = await look(page);
    check('日線：放得出「借券」這一格', a && a.name === '借券', a && a.name);
    if (a){
      check('線＝每天的借券賣出餘額、柱＝比前一天多幾張；沒收到的那天空著（不當成 0），0 就是 0', same(a.line, LEND) && same(a.v, diff(LEND)) && a.first === FROM, { first: a.first, l: a.line.slice(-20), v: a.v.slice(-20) });
      const fd = DAYS[FROM].replace(/-/g, '/');
      check('圖上寫從哪一天開始有資料', a.txt.includes('更早沒有資料') && a.txt.includes(fd), [fd, a.txt]);
      const p = LEND[N - 2], q = p - LEND[N - 3]; let run = 0; for (let i = N - 2; i > 0 && LEND[i] !== null && LEND[i - 1] !== null && LEND[i] < LEND[i - 1]; i--) run++;
      check('最後一根還沒公布：讀數寫前一天的（帶日期），有增減、餘額、連幾天減少', a.val.includes(DAYS[N - 2].slice(5).replace('-', '/').replace('/0', '/')) && a.val.includes(p.toLocaleString()) && a.val.includes(String(q)) && a.val.includes('連 ' + run + ' 天減少'), [p, q, run, a.val]);
      check('右邊刻度登記好（十字線讀得到數字）、柱子有紅有綠', Array.isArray(a.cdY) && a.boxes >= 15, [a.cdY, a.boxes]);
      const pop = await page.evaluate(() => { document.querySelector('.subp-gen[data-subp="lend"] .subp-name').click(); const k = [...document.querySelectorAll('#subpPop button[data-k]')].map((b) => b.dataset.k), t = document.querySelector('#subpPop button[data-k="lend"]'); return { k, tip: t && t.title, cut: t && t.scrollWidth > t.clientWidth + 1 }; });
      check('選單：在「籌碼」那一組、接在融券後面；說明寫清楚怎麼看', pop.k.indexOf('lend') === pop.k.indexOf('sh') + 1 && /借/.test(pop.tip) && /放空/.test(pop.tip) && !pop.cut, pop);
      await page.keyboard.press('Escape');
      await go(page, '9401', Q + 'week', 20); const w = await look(page), wl = lastOf(w.days);
      check('週線：那一週最後一個有數字的日子', same(w.line, wl) && same(w.v, diff(wl)) && /張/.test(w.val), { got: w.line.slice(-6), want: wl.slice(-6), v: w.val });
      await go(page, '9401', Q + 'month', 8); const m = await look(page), ml = lastOf(m.days);
      check('月線也一樣', same(m.line, ml), { got: m.line.slice(-3), want: ml.slice(-3) });
      await go(page, '9402', Q + 'daily'); const z = await look(page);
      check('這一檔沒有借券：寫沒有資料，不畫 0', z.first === -1 && /沒有/.test(z.txt) && !z.boxes, z);
      await go(page, '9403', Q + 'daily'); const o = await look(page);
      check('後端還沒給這個欄位：一樣寫沒有，不會壞', o.first === -1 && /沒有/.test(o.txt), o.txt);
      await go(page, 'IDX_TAIEX', Q + 'daily'); const iz = await look(page), il = await page.evaluate(() => [subpList().join(), subpShown().length]);
      check('加權指數：借券是個股才有的，不帶過來佔一格，空出來的補指數有的（一樣兩格）', iz === null && il[0].startsWith('td4,') && !il[0].includes('lend') && il[1] === 2, il);
      await page.evaluate(() => { localStorage.setItem('chartSubpRefX', 'td4,lend,+8'); subpReread(); }); await page.waitForTimeout(300); const ix = await look(page);
      check('加權指數：自己在那邊選了借券 → 寫指數沒有這項資料', !!ix && /指數沒有/.test(ix.txt) && !ix.boxes, ix && ix.txt);
      await go(page, '9401', Q + 'm5', 40);
      const mm = await page.evaluate(() => ({ list: subpList().join(), menu: SUBP_DAYONLY.includes('lend') }));
      check('分K：借券一天才一筆，換成別種副圖頂替', mm.menu && !mm.list.includes('lend'), mm);
      check('名詞解釋查得到借券', await page.evaluate(() => (GUIDE_TERMS.find((g) => g[0] === 'K 線圖・副圖') || [0, []])[1].some((x) => /借券/.test(x[0]))));
    }
    check('沒有程式錯誤', !errors.length, errors); await context.close();
    for (const [nm, dev, extra] of [['手機', 'iPhone 13', '&mobile=1'], ['iPad', 'iPad Pro 11 landscape', '']]){   // 手機、iPad 的選單跟以前一樣
      const { defaultBrowserType: _d, ...d } = devices[dev], x = await open(browser, d);
      await go(x.page, '9401', '&tf=daily&kver=boll&compact=1' + extra);
      const k = await x.page.evaluate(() => { sbmOpen(); const a = [...document.querySelectorAll('#subpPop button[data-k]')].map((b) => b.dataset.k); subpPickClose(); return a; });
      check(nm + '：副圖選單跟以前一樣（沒有多出借券）', k.length > 15 && !k.includes('lend') && !x.errors.length, { k, e: x.errors }); await x.context.close();
    }
  } catch (e){ check('整支跑得完', false, String((e && e.stack) || e).slice(0, 600)); }
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log('\n' + (bad ? '❌ ' + bad + ' 項沒過' : '✅ 全部通過') + '（' + (results.length - bad) + '／' + results.length + '）');
  process.exit(bad ? 1 : 0);
})();
