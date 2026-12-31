// K 線圖「副圖格子」本機檢查（2026-12-23）。
// 使用者：每一格副圖左上角要有標籤，點下去直接換這一格要看的指標（主力、外資、投信、融資、K線對照、連買天數…），不用進設定；
//   一個畫面放 3 格、不用捲，主圖跟副圖的比例照他給的參考版面（主圖 55：每格 15）；手機、iPad 照舊。
// 不連線上：載入 src/index.js 那個 Worker，用本機小伺服器開「只有 K 線圖」那一頁（?embed=chart），日K／5 分K 回假資料（代號是編的）。
// 跑法：node build/assemble.js && node scripts/sub_slots_check.js      （要有 Playwright＋Chromium）
//   SUBP_HTML=/某個/舊頁面.html 可以拿別份網頁來驗（確認這支檢查真的抓得到沒做的時候）
'use strict';
const http = require('http'), fs = require('fs');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700)));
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
const NZ = (x) => (x === 0 ? 7 : x);   // 假資料不要剛好 0（0 會讓連買歸零，另外一條專門驗）
// 日K：法人、融資從第 60 根開始有，逐筆大單只有最後 28 根（跟線上一樣只存最近一段；28 根＝頭一週只有後面幾天有資料）
const DAILY = series(tradeDates(330), 1).map((b, i, a) => Object.assign(b,
  i >= a.length - 28 ? { bigNet: NZ(Math.round(Math.sin(i / 2.3) * 900)), mainNet: NZ(Math.round(Math.cos(i / 3.1) * 700)) } : {},
  i >= 60 ? { foreignNet: NZ(Math.round(Math.sin(i / 5) * 1500)), trustNet: NZ(Math.round(Math.cos(i / 4) * 400)), dealerNet: NZ(Math.round(Math.sin(i / 3) * 200)), marginBal: 20000 + Math.round(Math.sin(i / 9) * 3000), shortBal: 3000 + Math.round(Math.cos(i / 7) * 1200), sblBal: 500 + i } : {}));
// 千張大戶（集保每週結算一次）：第 60 根開始有，每 5 根換一次數字；最後一根＝今天即時接上的那根，沒有這個欄位（要沿用前一根）
DAILY.forEach((b, i, a) => { if (i < 60 || i === a.length - 1) return; const w = Math.floor((i - 60) / 5); b.bigLotPct = Math.round((40 + Math.sin(w / 3) * 4) * 100) / 100; b.bigLotN = 100 + w; b.bigLotDate = a[60 + w * 5].ts.slice(0, 10); });
DAILY.forEach((b) => { if (b.foreignNet !== undefined) b.instNet = b.foreignNet + b.trustNet + b.dealerNet; });
DAILY[DAILY.length - 3].trustNet = 0;   // 買賣超剛好 0 的那一天：連買要歸零
const M5 = series([].concat(...tradeDates(12).map((d) => Array.from({ length: 54 }, (_, k) => { const m = 9 * 60 + 5 * k; return d + 'T' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ':00+08:00'; }))), 0.2);

// 分點主力（Worker /api/broker-main?code=）：最近 45 個交易日；最後一天還沒有（晚上才公布），中間一天是 0、一天是空的
const BM_DAYS = DAILY.slice(-46, -1).map((b) => b.ts.slice(0, 10)), BM_D1 = BM_DAYS.map((d, i) => (i === 20 ? 0 : i === 30 ? null : NZ(Math.round(Math.sin(i / 2.7) * 800))));
let bmMode = 'ok', bmHits = 0;
// 收集派發（同一個回應多帶 cdays、c1）：只存最近 30 個交易日；9906 那一檔才有，中間一天是 0、一天是空的
const bcHits = {}, BC_DAYS = BM_DAYS.slice(-30), BC_C1 = BC_DAYS.map((d, i) => (i === 12 ? 0 : i === 18 ? null : NZ(Math.round(Math.cos(i / 3.1) * 120))));

let pageHtml = '', base = '';
const apiHits = [];
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost'), J = (x) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); };
    if (u.pathname === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(pageHtml); return; }
    if (u.pathname.startsWith('/api/')) apiHits.push((u.searchParams.get('__tag') || '') + ' ' + u.pathname);
    if (u.pathname.startsWith('/api/bars1d/')) return J({ status: 'ok', bars: DAILY });
    if (/^\/api\/(bars5range|bars)\//.test(u.pathname)) return J({ status: 'ok', bars: u.pathname.includes('range') ? M5 : M5.slice(-54) });
    if (u.pathname === '/api/broker-main' && /^990[56]$/.test(u.searchParams.get('code') || '')){ const code = u.searchParams.get('code'); bcHits[code] = (bcHits[code] || 0) + 1; return J(Object.assign({ status: 'ok', code, days: BM_DAYS, d1: BM_D1 }, code === '9906' ? { cdays: BC_DAYS, c1: BC_C1 } : {})); }   // 收集派發那一段專用（三段同時跑：不看別段切的 bmMode、不算進 bmHits）
    if (u.pathname === '/api/broker-main' && u.searchParams.get('code')){ if (req.headers['x-bm-count']) bmHits++; const code = u.searchParams.get('code'); setTimeout(() => J(code === '9909' ? { status: 'none', code } : bmMode === 'ok' ? { status: 'ok', code, days: BM_DAYS, d1: BM_D1 } : { status: 'error', code }), code === '9908' ? 1200 : 0); return; }
    if (u.pathname.startsWith('/api/')) return J({});   // 其他一律空的：編的代號不會跑到線上後端
    res.writeHead(404); res.end('not found');
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; ok(server); }));
}
const PC = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
const PCB = (w, h) => Object.assign(PC(w, h), { extraHTTPHeaders: { 'x-bm-count': '1' } });   // 「分點主力」那一段的頁面：只有它問的才算進 bmHits（三段同時跑，別段的收集派發也會問同一個網址）
async function newCtx(browser, ctxOpts, store){
  const context = await browser.newContext({ ...ctxOpts, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  if (store) await context.addInitScript((kv) => { try { if (!sessionStorage.getItem('seeded')){ sessionStorage.setItem('seeded', '1'); Object.entries(kv).forEach(([k, v]) => localStorage.setItem(k, v)); } } catch (_){} }, store);
  return context;
}
async function openIn(context, query, min){
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 400)));
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await page.clock.setFixedTime(new Date('2026-12-04T17:00:00+08:00'));
  await ready(page, query, min);
  return { page, errors };
}
async function open(browser, ctxOpts, query, store, min){ const context = await newCtx(browser, ctxOpts, store), o = await openIn(context, query, min); return { context, ...o }; }
async function ready(page, query, min){
  await page.goto(base + '/?embed=chart&code=9901&name=' + encodeURIComponent('測試股') + query, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.toast{display:none !important}' });
  await page.waitForFunction((min) => { try { return currentChart.isRealBars && currentChart.bars.length > min && (!kitEff().on || !!chartKitData()); } catch (_){ return false; } }, min || 100, { timeout: 20000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => { redrawAll(); redrawAll(); });
  await page.waitForTimeout(250);
}
// 現在畫面上的格子：每格是哪一種、標籤寫什麼、多高、▲▼ 能不能按
const slots = (page) => page.evaluate(() => {
  const inner = document.getElementById('chartModalInner'), pw = inner.querySelector(':scope > .price-wrap'), kids = [...inner.children];
  const els = [...inner.querySelectorAll(':scope > .slot-on:not([hidden])')].filter((e) => getComputedStyle(e).display !== 'none');
  const grow = (e) => parseFloat(getComputedStyle(e).flexGrow) || 0;
  return {
    on: document.body.classList.contains('chart-slots'), saved: localStorage.getItem(subpKey()), list: subpList().join(),
    kinds: els.map((e) => e.querySelector(':scope > .subp-chip').dataset.subp).join(), names: els.map((e) => e.querySelector('.subp-name').textContent),
    h: els.map((e) => Math.round(e.getBoundingClientRect().height)), cv: els.map((e) => { const c = e.querySelector('canvas'); return c ? Math.round(c.getBoundingClientRect().height) : 0; }),
    up: els.map((e) => !e.querySelector('[data-subp-mv="-1"]').disabled), dn: els.map((e) => !e.querySelector('[data-subp-mv="1"]').disabled),
    after: els.length && kids.slice(kids.indexOf(pw) + 1, kids.indexOf(els[0])).every((e) => e.id === 'cmDaysRow' || e.classList.contains('subp-add')) ? 1 : 0, order: els.map((e) => kids.indexOf(e)).every((x, i, a) => !i || x === a[i - 1] + 1),
    mainH: Math.round(pw.getBoundingClientRect().height), share: els.length ? +(grow(pw) / (grow(pw) + els.reduce((a, e) => a + grow(e), 0)) * 100).toFixed(1) : 100,
    bottom: els.length ? Math.round(els[els.length - 1].getBoundingClientRect().bottom) : 0, vh: innerHeight, fits: inner.scrollHeight <= inner.clientHeight + 1,
    addBar: (() => { const b = inner.querySelector(':scope > .subp-add'); return !!b && !b.hidden && getComputedStyle(b).display !== 'none'; })(),
    over: inner.classList.contains('subp-over'), chipsVisible: [...document.querySelectorAll('.subp-chip')].filter((e) => e.offsetParent !== null).length,
  };
});
const pop = (page) => page.evaluate(() => {
  const p = document.getElementById('subpPop');
  if (!p || p.hidden || getComputedStyle(p).display === 'none') return null;
  const r = p.getBoundingClientRect(), bs = [...p.querySelectorAll('button[data-k]')], a = bs[0].getBoundingClientRect(), b = bs[1].getBoundingClientRect();
  return { n: bs.length, names: bs.map((x) => x.textContent), cur: bs.filter((x) => x.classList.contains('cur')).map((x) => x.dataset.k).join(), used: bs.filter((x) => x.classList.contains('used')).map((x) => x.dataset.k).join(), na: bs.filter((x) => x.classList.contains('na')).map((x) => x.dataset.k).join(), nd: bs.filter((x) => x.classList.contains('nd') && !x.disabled).map((x) => x.dataset.k).join(), at: bs.filter((x) => x.dataset.at).map((x) => x.dataset.k + x.dataset.at).join(), kinds: bs.map((x) => x.dataset.k), cut: bs.filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent), sepAfter: (() => { const e = p.querySelectorAll('.subp-gh')[1]; return e && e.previousElementSibling ? e.previousElementSibling.dataset.k : null; })(), heads: [...p.querySelectorAll('.subp-gh')].map((x) => x.textContent),
    twoCols: Math.abs(a.top - b.top) < 2 && b.left > a.right - 1, inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, addOff: p.querySelector('[data-act="add"]').disabled, open: document.querySelectorAll('.subp-chip.open').length };
});
const chipBtn = (page, i, sel) => page.locator('#chartModalInner > .slot-on:not([hidden]) > .subp-chip').nth(i).locator(sel);
async function pick(page, i, kind){ await chipBtn(page, i, '.subp-name').click(); await page.waitForTimeout(120); await page.locator('#subpPop button[data-k="' + kind + '"]').click(); await page.waitForTimeout(250); }
async function act(page, i, what){ await chipBtn(page, i, '.subp-name').click(); await page.waitForTimeout(120); await page.locator('#subpPop [data-act="' + what + '"]').click(); await page.waitForTimeout(250); }

// ── 自己另外算一次（不看頁面的算法），拿來對頁面畫的數字 ──
function expStreak(bars, f){ return bars.map((b, i) => { const v = f(b); if (v === null || v === undefined) return null; if (!v) return 0; let k = 0; for (let j = i; j >= 0; j--){ const w = f(bars[j]); if (w === null || w === undefined || !w || (w > 0) !== (v > 0)) break; k++; } return v > 0 ? k : -k; }); }
function expLamp(bars, i){   // 收盤高過前 13／21／34／55 根的最高價各算一盞；低過最低價＝負的
  const up = [13, 21, 34, 55].filter((w) => i >= w && bars.slice(i - w, i).every((b) => b.high < bars[i].close)).length;
  const dn = [13, 21, 34, 55].filter((w) => i >= w && bars.slice(i - w, i).every((b) => b.low > bars[i].close)).length;
  return up ? up : -dn;
}
function expDmi(bars, len){   // 標準 Wilder：前 len 根先加總當起點
  const n = bars.length, tr = [], pd = [], md = [];
  for (let i = 1; i < n; i++){ const up = bars[i].high - bars[i - 1].high, dw = bars[i - 1].low - bars[i].low; tr.push(Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - bars[i - 1].close), Math.abs(bars[i].low - bars[i - 1].close))); pd.push(up > dw && up > 0 ? up : 0); md.push(dw > up && dw > 0 ? dw : 0); }
  const sm = (a) => { const o = []; let s = a.slice(0, len).reduce((x, y) => x + y, 0); o[len - 1] = s; for (let i = len; i < a.length; i++){ s = s - s / len + a[i]; o[i] = s; } return o; };
  const T = sm(tr), P = sm(pd), M = sm(md), dx = [];
  for (let i = len - 1; i < tr.length; i++){ const p = 100 * P[i] / T[i], m = 100 * M[i] / T[i]; dx.push(p + m ? 100 * Math.abs(p - m) / (p + m) : 0); }
  let adx = dx.slice(0, len).reduce((x, y) => x + y, 0) / len;
  for (let i = len; i < dx.length; i++) adx = (adx * (len - 1) + dx[i]) / len;
  const k = tr.length - 1;
  return { pdi: 100 * P[k] / T[k], mdi: 100 * M[k] / T[k], adx };
}

const T = {
  '一開圖（布林版，看盤 1×1 格）': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), '&tf=daily&kver=boll&compact=1'), s = await slots(page);
    check(n + '：內定三格＝量能柱、K線對照（寶塔線 20）、連買天數（主力），排在主圖正下面', s.on && s.kinds === 'tower,kcT,stM' && s.names.join('|') === '量能柱|K線對照（寶塔線 20）|連買天數（主力）' && s.after === 1 && s.order, s);
    check(n + '：主圖 55：每格 15、三格一樣高、不用捲、每格左上角一顆標籤', s.share === 55 && Math.max(...s.h) - Math.min(...s.h) <= 1 && s.fits && s.chipsVisible === 3 && s.bottom <= s.vh, s);
    check(n + '：標籤那一列在圖的上面（圖沒有被蓋到）、第一格 ▲ 不能按、最後一格 ▼ 不能按', !s.over && s.cv.every((c, i) => c <= s.h[i] - 24 && c >= 40) && s.up.join() === 'false,true,true' && s.dn.join() === 'true,true,false', s);
    check(n + '：還沒動過不會先寫進設定', s.saved === null, s.saved);
    const pos = await page.evaluate(() => [...document.querySelectorAll('#chartModalInner > .slot-on:not([hidden])')].map((e) => { const c = e.querySelector('.subp-chip').getBoundingClientRect(), b = e.getBoundingClientRect(); return [Math.round(c.left - b.left), Math.round(c.top - b.top), Math.round(c.height)]; }));
    check(n + '：標籤在每格的左上角', pos.every((p) => p[0] >= 2 && p[0] <= 12 && p[1] >= 0 && p[1] <= 8 && p[2] >= 18 && p[2] <= 28), pos);
    // 選單
    await chipBtn(page, 1, '.subp-name').click(); await page.waitForTimeout(150);
    const p1 = await pop(page);
    check(n + '：點標籤跳出選單（兩欄、整個在畫面裡）、現在這種標藍色、別格用掉的標灰', !!p1 && p1.twoCols && p1.inView && p1.cur === 'kcT' && p1.used === 'stM,tower' && p1.open === 1, p1);
    check(n + '：選單分「籌碼」「指標」兩組（2026-12-31 照參考版面的順序），主力、外資、投信、散戶、融資、融券、千張大戶、連買天數都在籌碼那一組；放在別格的標第幾格', !!p1 && p1.kinds.slice(0, 21).join() === 'bm,cc3,ccl,sigc,runm,stM,ad,lot,fi,tr,de,mg,sh,lend,rt,stF,stT,stR,conc,force,chip' && p1.heads.join() === '籌碼,指標' && p1.sepAfter === 'chip' && p1.at === 'stM③,tower①' && !p1.cut.length && p1.nd === '', p1 && { k: p1.kinds.slice(0, 15), sep: p1.sepAfter, at: p1.at, cut: p1.cut, nd: p1.nd });
    check(n + '：選單有使用者點名的那幾種（主力、外資、投信、融資、K線對照三種、連買天數）、布林版也能疊 RSI 和蔡老師版副圖', !!p1 && ['主力買賣超', '大單淨買力', '外資買賣超', '投信買賣超', '自營商買賣超', '融資', '融券', '千張大戶', '主力集中度', '大單集中度（當根）', '連買天數（主力）', '連買天數（外資）', '連買天數（投信）', '連買天數（散戶）', '天燈數', 'DMI (20)', 'DMI (50)', '九尾狐 (20/50/100)', 'K線對照（寶塔線 20）', 'K線對照（傳統K線）', 'K線對照（平均K線）', '收集派發', '散戶買賣超', '量能柱', 'RSI 中週期', '四燈獎'].every((x) => p1.names.includes(x)) && p1.kinds.slice(21, 31).join() === 'td,dmi20,td4,fox3,kcT,kcK,kcH,power,tt3,dmi50' && p1.kinds.indexOf('twr') === 31, p1 && p1.names);
    await page.keyboard.press('Escape'); await page.waitForTimeout(100);
    check(n + '：按 Esc 收起來', (await pop(page)) === null);
    await chipBtn(page, 1, '.subp-name').click(); await page.waitForTimeout(100); await page.mouse.click(900, 300); await page.waitForTimeout(150);
    check(n + '：點別的地方也會收起來', (await pop(page)) === null && (await slots(page)).kinds === 'tower,kcT,stM');
    // 換指標
    await pick(page, 1, 'fi'); let t = await slots(page);
    check(n + '：選「外資買賣超」→ 第二格直接換掉、記起來', t.kinds === 'tower,fi,stM' && t.saved === 'tower,fi,stM' && t.names[1] === '外資買賣超' && (await pop(page)) === null, t);
    await pick(page, 0, 'stM'); t = await slots(page);
    check(n + '：選到別格已經有的 → 兩格對調', t.kinds === 'stM,fi,tower' && t.saved === 'stM,fi,tower', t);
    await chipBtn(page, 0, '[data-subp-mv="1"]').click(); await page.waitForTimeout(250); t = await slots(page);
    check(n + '：▼ 往下移一格', t.kinds === 'fi,stM,tower', t);
    await chipBtn(page, 2, '[data-subp-mv="-1"]').click(); await page.waitForTimeout(250); t = await slots(page);
    check(n + '：▲ 往上移一格', t.kinds === 'fi,tower,stM' && t.order && t.after === 1, t);
    await chipBtn(page, 1, '[data-subp-x]').click(); await page.waitForTimeout(250); t = await slots(page);
    check(n + '：✕ 關掉那一格，剩下兩格、主圖變高、還是不用捲', t.kinds === 'fi,stM' && t.mainH > s.mainH + 40 && t.fits && Math.abs(t.h[0] - t.h[1]) <= 1, t);
    await act(page, 0, 'add'); t = await slots(page);
    check(n + '：選單最下面「＋ 下面再加一格」→ 加在這格的下面', t.kinds.split(',').length === 3 && t.kinds === 'fi,bm,stM', t);
    await act(page, 0, 'add'); await act(page, 0, 'add'); await act(page, 0, 'add'); const t6 = await slots(page);
    await chipBtn(page, 0, '.subp-name').click(); await page.waitForTimeout(120); const p6a = await pop(page); await page.keyboard.press('Escape');
    check(n + '：六格還能再加（2026-12-25 使用者：上限從 6 格加到 8 格）', t6.kinds.split(',').length === 6 && !!p6a && !p6a.addOff && t6.share >= 45 && t6.fits, { t6, off: p6a && p6a.addOff });
    await act(page, 0, 'add'); await act(page, 0, 'add'); t = await slots(page);
    await chipBtn(page, 0, '.subp-name').click(); await page.waitForTimeout(120); const p6 = await pop(page); await page.keyboard.press('Escape');
    check(n + '：最多八格（再多就不能加；選單裡別格的格數標到第 8 格）、八格時主圖不再變小（45% 以上）、每格一樣高、還是不用捲', t.kinds.split(',').length === 8 && !!p6 && p6.addOff && (p6.at.match(/[①②③④⑤⑥⑦⑧]/g) || []).length === 7 && /[⑦⑧]/.test(p6.at) && t.share >= 45 && Math.max(...t.h) - Math.min(...t.h) <= 1 && t.fits, { t, p6: p6 && p6.addOff });
    check(n + '：八格時每格比較矮，標籤改成疊在圖上（圖不會只剩三十幾像素）', t.over && t.cv.every((c) => c >= 40) && t6.over && t6.cv.every((c) => c >= 40), { t, t6 });
    await act(page, 2, 'x'); t = await slots(page);
    check(n + '：選單最下面「✕ 關掉這一格副圖」', t.kinds.split(',').length === 7, t);
    for (let k = 0; k < 7; k++){ await chipBtn(page, 0, '[data-subp-x]').click(); await page.waitForTimeout(150); }
    t = await slots(page);
    check(n + '：全部關掉 → 主圖佔滿、主圖下面留一顆「＋ 副圖」', t.kinds === '' && t.saved === '' && t.addBar && t.fits, t);
    await page.locator('.subp-add button').click(); await page.waitForTimeout(250); t = await slots(page);
    check(n + '：按「＋ 副圖」加回一格', t.kinds.split(',').filter(Boolean).length === 1 && !t.addBar, t);
    await ready(page, '&tf=daily&kver=boll&compact=1'); const t2 = await slots(page);
    check(n + '：重新整理還是剛才那樣（有記住）', t2.kinds === t.kinds && t2.saved === t.kinds, { t2, was: t.kinds });
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '每一版各記各的': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), '&tf=daily&kver=wen&compact=1', { chartSubpBoll: 'fi,tr' }), w = await slots(page);
    check(n + '：蔡老師版內定＝原本開著的前三格（量能柱、階梯防守線、大單淨買力），不受布林版影響', w.kinds === 'tower,trend,force' && w.names.join('|') === '量能柱|階梯防守線＋長線翻轉燈|大單淨買力', w);
    await chipBtn(page, 0, '.subp-name').click(); await page.waitForTimeout(120); const pw = await pop(page); await page.keyboard.press('Escape');
    check(n + '：蔡老師版的選單沒有 RSI、有四燈獎和籌碼連買串', !!pw && !pw.names.some((x) => /^RSI/.test(x)) && pw.names.includes('四燈獎') && pw.names.includes('籌碼連買串＋主力集中星'), pw && pw.names);
    await pick(page, 2, 'mc'); const w2 = await slots(page);
    check(n + '：蔡老師版換成四燈獎', w2.kinds === 'tower,trend,mc' && w2.saved === 'tower,trend,mc', w2);
    await ready(page, '&tf=daily&kver=boll&compact=1'); const b = await slots(page);
    check(n + '：回布林版是布林版自己那一串', b.kinds === 'fi,tr' && b.names.join('|') === '外資買賣超|投信買賣超', b);
    await ready(page, '&tf=daily&kver=v1&compact=1'); const v = await slots(page);
    await chipBtn(page, 0, '.subp-name').click(); await page.waitForTimeout(120); const pv = await pop(page); await page.keyboard.press('Escape');
    check(n + '：第一版內定＝多條件燈號、多空趨勢、主力買賣力；選單沒有四燈獎、RSI', v.kinds === 'lamp,trend,force' && v.names.join('|') === '多條件燈號|多空趨勢|主力買賣力' && !!pv && !pv.names.includes('四燈獎') && !pv.names.some((x) => /^RSI/.test(x)), { v, pv: pv && pv.names });
    await ready(page, '&tf=daily&kver=rsi&compact=1'); const r = await slots(page);
    check(n + '：RSI 版內定＝RSI 大、中、小週期', r.kinds === 'rsi1,rsi2,rsi3', r);
    await ready(page, '&tf=daily&kver=all&compact=1'); const a = await slots(page);
    check(n + '：綜合版內定三格、每格一樣高', a.kinds.split(',').length === 3 && Math.max(...a.h) - Math.min(...a.h) <= 1 && a.fits, a);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '新副圖的數字': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), '&tf=daily&kver=boll&compact=1', { chartSubpBoll: 'stF,td,kcH,mg' });
    await page.evaluate(() => { subpBmLoad(currentChart.code); }); await page.waitForFunction(() => SUBP_BM[currentChart.code].st === 'ok', null, { timeout: 8000 });   // 連買天數（主力）要先讀分點
    const d = await page.evaluate(() => { const bars = currentChart.bars, g = (k) => subpData(k, bars), pk = (k, f) => { const x = g(k); return f.reduce((o, key) => { o[key] = x[key]; return o; }, {}); };
      return { bars: bars.map((b) => ({ ts: dailyBarDay(b), open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume, bigNet: b.bigNet, mainNet: b.mainNet, foreignNet: b.foreignNet, trustNet: b.trustNet, dealerNet: b.dealerNet, instNet: b.instNet, marginBal: b.marginBal, shortBal: b.shortBal, bigLotPct: b.bigLotPct, bigLotN: b.bigLotN, bigLotDate: b.bigLotDate })), algo: forceAlgo,
        fi: pk('fi', ['v', 'first', 'line', 'cum']), tr: pk('tr', ['v', 'line', 'cum']), de: pk('de', ['v', 'line', 'cum']), rt: pk('rt', ['v', 'line', 'cum']), stF: pk('stF', ['v', 'line']), stT: pk('stT', ['v']), stR: pk('stR', ['v']), stM: pk('stM', ['v', 'first']), conc: pk('conc', ['v', 'line']), td: pk('td', ['v']), mg: pk('mg', ['v', 'line', 'first']), sh: pk('sh', ['v', 'line', 'first']), lot: pk('lot', ['v', 'line', 'cnt', 'day', 'chg', 'first']), ad: pk('ad', ['v', 'line']),
        kcH: pk('kcH', ['o', 'h', 'l', 'c']), kcK: pk('kcK', ['o', 'c']), kcT: pk('kcT', ['o', 'c', 'st', 'brk']), d20: pk('dmi20', ['pdi', 'mdi', 'adx', 'first']), d50: pk('dmi50', ['pdi', 'mdi', 'adx', 'first']), fox: pk('fox3', ['trend', 'ladx', 'rows', 'zd', 'ar', 'one', 'first']), foxBull: (() => { const x = subpCalc('fox3', bars.map((b, i) => ({ open: 100 + i, high: 102 + i, low: 99 + i, close: 101 + i }))), n = bars.length - 1; return [x.trend[n], x.ladx[n], x.rows.map((r) => r[n])]; })(), foxFew: [0, 1, 20, 21, 60, 100, 101].map((k) => { const x = subpCalc('fox3', bars.slice(0, k)); return [x.first, x.trend.filter((v) => v !== null).length, x.rows[0].length]; }) }; });
    const B = d.bars, N = B.length, same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i] || (x !== null && b[i] !== null && b[i] !== undefined && Math.abs(x - b[i]) < 1e-6));
    const nn = (x) => (x == null ? null : x), big = (b) => nn(d.algo === 'teacher' ? b.bigNet : b.mainNet);
    check(n + '：外資／投信／自營商買賣超＝每根 K 棒帶的數字，沒有的那幾根是空的（不是 0）', same(d.fi.v, B.map((b) => nn(b.foreignNet))) && same(d.tr.v, B.map((b) => nn(b.trustNet))) && same(d.de.v, B.map((b) => nn(b.dealerNet))) && d.fi.first === 60 && d.fi.v[59] === null, { first: d.fi.first });
    { const cumE = (A) => { let sum = 0, on = false; return A.map((x) => { if (x !== null){ sum += x; on = true; } return on ? sum : null; }); };   // 2026-12-25 使用者：買賣超的副圖加一條累計線
      check(n + '：外資／投信／自營商／散戶買賣超多一條累計線＝從最早有資料的那一根一路加起來（之前是空的）', ['fi', 'tr', 'de', 'rt'].every((k) => same(d[k].line, cumE(d[k].v)) && d[k].cum === true && d[k].line[59] === null && d[k].line[60] === d[k].v[60]) && d.fi.line[N - 1] === d.fi.v.reduce((a, x) => a + (x || 0), 0) && !d.stF.line && !d.conc.line, { tail: d.fi.line.slice(-3) }); }
    check(n + '：散戶買賣超＝負的（外資＋投信＋自營商）', same(d.rt.v, B.map((b) => (b.instNet == null ? null : -b.instNet))) && d.rt.v[N - 1] === -(B[N - 1].foreignNet + B[N - 1].trustNet + B[N - 1].dealerNet));
    const eF = expStreak(B, (b) => nn(b.foreignNet)), eT = expStreak(B, (b) => nn(b.trustNet)), eM = expStreak(B, (b) => { const k = BM_DAYS.indexOf(b.ts.slice(0, 10)); return k < 0 ? null : BM_D1[k]; });
    check(n + '：連買天數（外資）＝連續同方向幾天（買正賣負）', same(d.stF.v, eF) && Math.max(...eF.filter((x) => x !== null)) >= 10 && Math.min(...eF.filter((x) => x !== null)) <= -10, { got: d.stF.v.slice(-8), exp: eF.slice(-8) });
    check(n + '：連買天數（投信）買賣超剛好 0 的那天歸零、隔天從 1 重算', same(d.stT.v, eT) && d.stT.v[N - 3] === 0 && Math.abs(d.stT.v[N - 2]) === 1, d.stT.v.slice(-5));
    const eR = expStreak(B, (b) => (b.instNet == null ? null : -b.instNet));
    check(n + '：連買天數（散戶）＝散戶買賣超（負的外資＋投信）連續同方向幾天', same(d.stR.v, eR) && Math.max(...eR.filter((x) => x !== null)) >= 2 && Math.min(...eR.filter((x) => x !== null)) <= -2, d.stR.v.slice(-6));
    check(n + '：連買天數（主力）用老師分點，只有存著的那 45 天有、之前是空的', same(d.stM.v, eM) && d.stM.first === N - 46 && d.stM.v[N - 47] === null, { first: d.stM.first, tail: d.stM.v.slice(-6) });
    check(n + '：大單集中度（當根）＝大單淨買 ÷ 成交量（%）', same(d.conc.v, B.map((b) => (big(b) === null || !(b.volume > 0) ? null : big(b) / b.volume * 100))));
    const eL = B.map((_, i) => expLamp(B, i));
    check(n + '：天燈數＝收盤高過前 13／21／34／55 根最高價各一盞（低過最低價＝負的），範圍 −4～4、兩邊都出現過', same(d.td.v, eL) && Math.max(...eL) >= 2 && Math.min(...eL) <= -2 && eL.every((x) => x >= -4 && x <= 4), { max: Math.max(...eL), min: Math.min(...eL) });
    check(n + '：融資：藍線＝餘額、柱＝跟前一天比的增減', same(d.mg.line, B.map((b) => nn(b.marginBal))) && same(d.mg.v, B.map((b, i) => (i && b.marginBal != null && B[i - 1].marginBal != null ? b.marginBal - B[i - 1].marginBal : null))) && d.mg.first === 60);
    check(n + '：融券：藍線＝融券餘額、柱＝跟前一天比的增減', same(d.sh.line, B.map((b) => nn(b.shortBal))) && same(d.sh.v, B.map((b, i) => (i && b.shortBal != null && B[i - 1].shortBal != null ? b.shortBal - B[i - 1].shortBal : null))) && d.sh.first === 60 && d.sh.line[N - 1] !== d.mg.line[N - 1]);
    { const L = d.lot, eP = B.map((b, i) => (b.bigLotPct != null ? b.bigLotPct : null)); eP[N - 1] = eP[N - 2];   // 最後一根沒有欄位 → 沿用前一根
      const eV = eP.map((x, i) => (i && x !== null && eP[i - 1] !== null ? Math.round((x - eP[i - 1]) * 100) / 100 : null)), steps = eV.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
      check(n + '：千張大戶：橘線＝持股比例（每根帶最近一次結算的數字）、柱只出現在換結算的那一根、今天那根沿用前一根', same(L.line, eP) && same(L.v, eV) && L.first === 60 && L.v[60] === null && steps.length > 30 && steps.every((i) => (i - 60) % 5 === 0) && L.line[N - 1] === B[N - 2].bigLotPct && L.cnt[N - 1] === B[N - 2].bigLotN && L.day[N - 1] === B[N - 2].bigLotDate, { first: L.first, steps: steps.slice(0, 4), tail: L.line.slice(-3) });
      check(n + '：千張大戶：指著哪一根都知道「這次結算比上一次」差多少（不是只有換結算那根）', steps.slice(1, 6).every((i) => [0, 1, 2, 3, 4].every((k) => i + k >= N || L.chg[i + k] === eV[i])) && L.chg[62] === null, { chg: L.chg.slice(64, 72) }); }
    let cum = 0; const eAd = B.map((b) => { const r = b.high - b.low, v = r > 0 ? ((b.close - b.low) - (b.high - b.close)) / r * b.volume : 0; cum += v; return [v, cum]; });
    check(n + '：收集派發＝((收−低)−(高−收))÷(高−低)×量，線＝累計', same(d.ad.v, eAd.map((x) => x[0])) && same(d.ad.line, eAd.map((x) => x[1])));
    const ha = []; B.forEach((b, i) => { const c = (b.open + b.high + b.low + b.close) / 4, o = i ? (ha[i - 1].o + ha[i - 1].c) / 2 : (b.open + b.close) / 2; ha.push({ o, c, h: Math.max(b.high, o, c), l: Math.min(b.low, o, c) }); });
    check(n + '：K線對照（平均K線）＝Heikin-Ashi；（傳統K線）＝原本的開收', same(d.kcH.o, ha.map((x) => x.o)) && same(d.kcH.c, ha.map((x) => x.c)) && same(d.kcH.h, ha.map((x) => x.h)) && same(d.kcH.l, ha.map((x) => x.l)) && same(d.kcK.o, B.map((b) => b.open)) && same(d.kcK.c, B.map((b) => b.close)));
    const flips = []; let okT = d.kcT.o.every((x, i) => (i ? x === B[i - 1].close : true)) && same(d.kcT.c, B.map((b) => b.close));
    for (let i = 1; i < N; i++){ const pr = B.slice(Math.max(0, i - 20), i), mx = Math.max(...pr.map((b) => b.close)), mn = Math.min(...pr.map((b) => b.close)), was = d.kcT.st[i - 1], now = d.kcT.st[i], want = was > 0 && B[i].close < mn ? -1 : was < 0 && B[i].close > mx ? 1 : was; if (now !== want) okT = false; if (now !== was){ flips.push(i); if (d.kcT.brk[i] !== (now > 0 ? mx : mn)) okT = false; } else if (d.kcT.brk[i] !== null) okT = false; }
    check(n + '：K線對照（寶塔線 20）＝前一根收盤到這根收盤的方塊；站上前 20 根收盤的最高翻紅、跌破前 20 根收盤的最低翻綠（翻色那根記穿過的價位）', okT && flips.length >= 4, { flips: flips.length });
    const e20 = expDmi(B, 20), e50 = expDmi(B, 50), near = (a, b, tol) => Math.abs(a - b) <= tol;
    check(n + '：DMI (20)／(50) 最後一根跟標準 Wilder 算法一樣（誤差 1 以內）、資料不滿 2 倍根數的那段不畫', near(d.d20.pdi[N - 1], e20.pdi, 0.5) && near(d.d20.mdi[N - 1], e20.mdi, 0.5) && near(d.d20.adx[N - 1], e20.adx, 1) && near(d.d50.pdi[N - 1], e50.pdi, 1) && near(d.d50.adx[N - 1], e50.adx, 1.5) && d.d20.first === 40 && d.d50.first === 100 && d.d20.adx[39] === null, { got: [d.d20.pdi[N - 1], d.d20.mdi[N - 1], d.d20.adx[N - 1]], exp: e20, got50: [d.d50.pdi[N - 1], d.d50.adx[N - 1]], exp50: e50 });
    // 九尾狐 (20/50/100)：另外算一次 DMI 來對（這裡用「每根往回加權」的寫法，跟頁面上一根一根推的寫法不同）
    { const F = d.fox, LEN = [20, 50, 100], eq = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) < 1e-6);
      const dmi = LEN.map((len) => { const w = 1 - 1 / len, df = [], dx = [], A = [];
        for (let i = 0; i < N; i++){ let t = 0, p = 0, m = 0;
          for (let j = i, k = 1; j > 0; j--, k *= w){ const x = B[j], y = B[j - 1], u = x.high - y.high, v = y.low - x.low; t += k * (Math.max(x.high, y.close) - Math.min(x.low, y.close)); if (u > v && u > 0) p += k * u; if (v > u && v > 0) m += k * v; }
          df.push(t ? (p - m) / t * 100 : 0); dx.push(p + m ? Math.abs(p - m) / (p + m) * 100 : 0);
          const from = len / 2; A.push(i < from ? null : i < from + len ? dx.slice(from, i + 1).reduce((a, q) => a + q, 0) / (i - from + 1) : A[i - 1] * w + dx[i] / len); }
        return { df: df.map((x, i) => (i < len ? null : x)), A: A.map((x, i) => (i < len ? null : x)) }; });
      const rows = [0, 1, 2, 3].map((k) => B.map((_, i) => { if (i < 100) return 0; const f = dmi.map((x) => x.df[i]), s = f.every((x) => x > 0) ? 1 : f.every((x) => x < 0) ? -1 : 0, up = dmi.map((x) => x.A[i - 1] !== null && x.A[i] > x.A[i - 1]); return s && (k < 3 ? up[k] : up.every(Boolean)) ? s : 0; }));
      check(n + '：九尾狐：趨勢＝100 根的 +DI − −DI、長天期 ADX＝100 根 ADX、灰線上四排點（三組同方向＋各自的 ADX 上升），跟另外算的一樣；前 100 根不畫', F.trend.every((x, i) => eq(x, dmi[2].df[i])) && F.ladx.every((x, i) => eq(x, dmi[2].A[i])) && F.trend[99] === null && F.trend[100] !== null && rows.every((r, k) => r.every((x, i) => x === F.rows[k][i])) && rows[0].some(Boolean) && rows[1].some(Boolean), { got: [F.trend[N - 1], F.ladx[N - 1]], exp: [dmi[2].df[N - 1], dmi[2].A[N - 1]], cnt: rows.map((r) => r.filter(Boolean).length) });
      const M = (len, i) => B.slice(i - len + 1, i + 1).reduce((a, b) => a + b.close, 0) / len, SD = (len, i) => { const m = M(len, i); return Math.sqrt(B.slice(i - len + 1, i + 1).reduce((a, b) => a + (b.close - m) ** 2, 0) / len); }, wide = (len, i, k) => M(len, i) + k * SD(len, i) > M(len, i - 1) + k * SD(len, i - 1) && M(len, i) - k * SD(len, i) < M(len, i - 1) - k * SD(len, i - 1);
      const Cs = B.map((b) => b.close), emaN = (len) => { const r = []; Cs.forEach((x, i) => r.push(i ? r[i - 1] + (x - r[i - 1]) * 2 / (len + 1) : x)); return r; }, E3 = emaN(3), E20 = emaN(20), E50 = emaN(50), g2 = (i) => E20[i] - M(20, i), g5 = (i) => E50[i] - M(50, i);
      // 箭頭＝雙助漲（2026-12-30 對上的規則）：月線、季線的「指數均線減簡單均線」都比前一根大，而且樓梯偏那一邊（13 根那組在那邊，21、34、55 至少一組也在）；樓梯＝收盤過了前 W 根的最高翻多、破了最低翻空，中間維持
      const stair = (W) => { let st = 0; return B.map((b, i) => { if (i >= W){ const pv = B.slice(i - W, i); if (b.close > Math.max(...pv.map((x) => x.high))) st = 1; else if (b.close < Math.min(...pv.map((x) => x.low))) st = -1; } return st; }); }, ST = [13, 21, 34, 55].map(stair), leanN = (i) => { const f = ST[0][i]; return f && ST.slice(1).some((x) => x[i] === f) ? f : 0; };
      const both = B.map((b, i) => { if (i < 50) return 0; const x = g2(i) - g2(i - 1), y = g5(i) - g5(i - 1); return x > 0 && y > 0 ? 1 : x < 0 && y < 0 ? -1 : 0; }), eA = both.map((v, i) => (v && leanN(i) === v ? v : 0));
      const HL = (len, i) => (Math.max(...B.slice(i - len + 1, i + 1).map((b) => b.high)) + Math.min(...B.slice(i - len + 1, i + 1).map((b) => b.low))) / 2, sm = (a, b) => Math.abs(a - b) < 1e-9 * Math.abs(a);   // 「1」＝二線貼合（2026-12-27 換成跟參考版面對過的規則）：雲的兩條線當天都往上（往下），而且樞紐線＝先行帶二、或轉換線＝樞紐線
      const e1 = B.map((b, i) => { if (i < 52) return 0; const t = HL(9, i), k = HL(26, i), s = HL(52, i), da = t + k - HL(9, i - 1) - HL(26, i - 1), db = s - HL(52, i - 1); return !sm(k, s) && !sm(t, k) ? 0 : da > 0 && db > 0 ? 1 : da < 0 && db < 0 ? -1 : 0; });
      const eZ = B.map((b, i) => { if (i < 50) return 0; const m = M(20, i) - M(20, i - 1); return g2(i) > 0 && g5(i) > 0 && m > 0 ? 1 : g2(i) < 0 && g5(i) < 0 && m < 0 ? -1 : 0; });
      check(n + '：九尾狐：最下面的箭頭、最上面的「1」、零線的圓點跟另外算的一樣，多空都有出現過', [[eA, F.ar], [e1, F.one], [eZ, F.zd]].every(([a, b]) => a.every((x, i) => x === b[i])) && eA.includes(1) && eA.includes(-1) && both.some((v, i) => v && !eA[i]) && eZ.includes(1) && eZ.includes(-1), { ar: eA.filter(Boolean).length, one: e1.filter(Boolean).length, zd: eZ.filter(Boolean).length });
      check(n + '：九尾狐：一路漲的時候趨勢是正的；K 棒很少（0～101 根）不會出錯，20 根以內算沒有資料、超過 100 根才有趨勢', d.foxBull[0] > 0 && d.foxBull[1] > 50 && d.foxBull[2].every((x) => x >= 0) && JSON.stringify(d.foxFew) === JSON.stringify([[-1, 0, 0], [-1, 0, 1], [-1, 0, 20], [20, 0, 21], [20, 0, 60], [20, 0, 100], [20, 1, 101]]), { bull: d.foxBull, few: d.foxFew }); }
    // 畫面上寫的字：沒指著 → 最後一根；指著某一根 → 那一根（寫在標籤右邊＝左上角，不是右上角）
    const txt = () => page.evaluate(() => [...document.querySelectorAll('#chartModalInner > .subp-gen.slot-on:not([hidden])')].map((e) => { const v = e.querySelector('.subp-val'), c = e.querySelector('.subp-chip').getBoundingClientRect(), r = v.getBoundingClientRect(); return { t: v.textContent, right: r.left >= c.right - 1 && r.left < c.right + 40, drawn: (() => { const cv = e.querySelector('canvas'), dd = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let k = 0; for (let i = 3; i < dd.length; i += 4) if (dd[i]) k++; return k; })() }; }));
    const t0 = await txt(), last = N - 1, u = (v) => Math.round(Math.abs(v)).toLocaleString('en-US');
    check(n + '：四格都有畫東西、數字寫在標籤右邊', t0.length === 4 && t0.every((x) => x.right && x.drawn > 300), t0);
    check(n + '：沒指著時寫最後一根：連買／連賣幾天、幾盞燈、平均K 開高低收、融資增減＋餘額', t0[0].t === (eF[last] > 0 ? '連買 ' : '連賣 ') + Math.abs(eF[last]) + ' 天' && t0[1].t === (eL[last] > 0 ? '天燈 ' + eL[last] + ' 盞' : eL[last] < 0 ? '地燈 ' + (-eL[last]) + ' 盞' : '0 盞') && /^開 [\d.]+　高 [\d.]+　低 [\d.]+　收 [\d.]+$/.test(t0[2].t) && t0[3].t.includes('餘額 ' + u(B[last].marginBal) + ' 張'), t0.map((x) => x.t));
    const kc = await page.locator('#klineCanvas').boundingBox(); await page.mouse.move(kc.x + kc.width * 0.4 - 20, kc.y + kc.height * 0.5); await page.mouse.move(kc.x + kc.width * 0.4, kc.y + kc.height * 0.5, { steps: 5 }); await page.waitForTimeout(250);
    const hv = await page.evaluate(() => { const r = visibleRange(currentChart.bars.length); return currentChart.hoverIndex == null ? -1 : r.start + currentChart.hoverIndex; }), t1 = await txt();
    check(n + '：滑鼠指著某一根 → 四格都換成那一根的日期和數字', hv >= 0 && hv < last && t1.every((x) => /^\d+\/\d+/.test(x.t)) && t1[0].t.endsWith((eF[hv] > 0 ? '連買 ' : '連賣 ') + Math.abs(eF[hv]) + ' 天') && t1[3].t.includes('餘額 ' + u(B[hv].marginBal) + ' 張'), { hv, t: t1.map((x) => x.t) });
    await page.mouse.move(5, 5); await page.waitForTimeout(200);
    { const of = await open(br, PC(1900, 940), '&tf=daily&kver=boll&compact=1', { chartSubpBoll: 'fox3,dmi20,kcT' }), look = () => of.page.evaluate(() => { const e = document.querySelector('#chartModalInner > .subp-gen[data-subp="fox3"]'), cv = e.querySelector('canvas'), c = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let k = 0; for (let i = 3; i < c.length; i += 4) if (c[i]) k++; return { t: e.querySelector('.subp-val').textContent, drawn: k, axis: Array.isArray(cv.__cdY) && cv.__cdY.every(Number.isFinite) && cv.__cdY[0] !== cv.__cdY[2] }; });
      const txtOf = (i) => '趨勢 ' + (d.fox.trend[i] < 0 ? '−' : '') + Math.abs(d.fox.trend[i]).toFixed(1) + '　長天期 ADX ' + d.fox.ladx[i].toFixed(2), a = await look(), kb = await of.page.locator('#klineCanvas').boundingBox();
      await of.page.mouse.move(kb.x + kb.width * 0.5 - 20, kb.y + kb.height * 0.5); await of.page.mouse.move(kb.x + kb.width * 0.5, kb.y + kb.height * 0.5, { steps: 5 }); await of.page.waitForTimeout(250);
      const hi = await of.page.evaluate(() => visibleRange(currentChart.bars.length).start + currentChart.hoverIndex), h = await look();
      await of.page.evaluate(() => { currentChart.bars = currentChart.bars.slice(-60); currentChart.viewCount = null; currentChart.hoverIndex = null; chartFullGen++; redrawAll(); }); const few = await look();
      check(n + '：九尾狐那一格：標籤右邊寫「趨勢、長天期 ADX」（指著哪一根就寫哪一根）、有畫、有登記刻度給畫線用；只剩 60 根也不會出錯', a.t === txtOf(N - 1) && a.drawn > 300 && a.axis && hi > 100 && hi < N - 1 && h.t.endsWith(txtOf(hi)) && /^\d+\/\d+/.test(h.t) && few.t.includes('前 100 根還沒有') && few.drawn > 100 && !of.errors.length, { a, want: txtOf(N - 1), hi, h, few, errors: of.errors }); await of.context.close(); }
    { const o2 = await open(br, PC(1900, 940), '&tf=daily&kver=boll&compact=1', { chartSubpBoll: 'sh,lot,mg' }), tt = await o2.page.evaluate(() => [...document.querySelectorAll('#chartModalInner > .subp-gen.slot-on:not([hidden])')].map((e) => { const cv = e.querySelector('canvas'), dd = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let k = 0; for (let i = 3; i < dd.length; i += 4) if (dd[i]) k++; return { name: e.querySelector('.subp-name').textContent, t: e.querySelector('.subp-val').textContent, drawn: k }; }));
      // 連幾週：另外從每次結算的比例往回數一次來對
      const wks = []; B.forEach((b) => { if (b.bigLotPct != null && (!wks.length || wks[wks.length - 1][0] !== b.bigLotDate)) wks.push([b.bigLotDate, b.bigLotPct]); });
      let wk = 0; for (let i = wks.length - 1; i > 0; i--){ const g = Math.sign(Math.round((wks[i][1] - wks[i - 1][1]) * 100)); if (!g || (wk && Math.sign(wk) !== g)) break; wk += g; }
      const pl = B[N - 2], chg = d.lot.chg[N - 1], sd = B[N - 1].shortBal - B[N - 2].shortBal;
      check(n + '：融券那一格寫「增減＋餘額＋券資比」、千張大戶寫「持股 %（比上次、連幾週）＋人數（比上次）＋結算日」，兩格都有畫', tt.length === 3 && tt[0].name.includes('融券') && tt[1].name.includes('千張大戶') && tt.every((x) => x.drawn > 300)
        && tt[0].t === '增減 ' + (sd > 0 ? '+' : sd < 0 ? '-' : '') + u(sd) + ' 張　餘額 ' + u(B[N - 1].shortBal) + ' 張　券資比 ' + (B[N - 1].shortBal / B[N - 1].marginBal * 100).toFixed(1) + '%'
        && tt[1].t === '持股 ' + pl.bigLotPct.toFixed(2) + '%（' + (chg > 0 ? '+' : chg < 0 ? '-' : '') + Math.abs(chg).toFixed(2) + (Math.abs(wk) >= 2 ? '，連 ' + Math.abs(wk) + ' 週' + (wk > 0 ? '增' : '減') : '') + '）　' + pl.bigLotN + ' 人（+1）　' + Number(pl.bigLotDate.slice(5, 7)) + '/' + Number(pl.bigLotDate.slice(8, 10)) + ' 結算', { tt, chg, wk, errors: o2.errors });
      const axc = await o2.page.evaluate(() => [...document.querySelectorAll('#chartModalInner > .subp-gen.slot-on:not([hidden])')].map((e) => { const cv = e.querySelector('canvas'), r = cv.width / cv.clientWidth, x0 = Math.ceil((cv.clientWidth - PAD.right + 2) * r), dd = cv.getContext('2d').getImageData(x0, 0, cv.width - x0, cv.height).data, w = cv.width - x0, ys = []; for (let i = 0; i < dd.length; i += 4) if (dd[i + 3] > 60 && Math.max(dd[i], dd[i + 1], dd[i + 2]) - Math.min(dd[i], dd[i + 1], dd[i + 2]) > 70) ys.push(Math.floor(i / 4 / w) / cv.height); return { top: ys.filter((y) => y < 0.45).length, bot: ys.filter((y) => y > 0.55).length }; }));
      check(n + '：右邊刻度用線的顏色標出線自己的最高、最低（融券、千張大戶、融資都有）', axc.length === 3 && axc.every((x) => x.top > 15 && x.bot > 15), axc);
      // 數字一直沒變（千張大戶好幾週一樣、融券一直 0 張）：線還是要畫（一條平的），不能整格空白
      const flat = await o2.page.evaluate(() => { currentChart.bars.forEach((b) => { if (b.bigLotPct != null) b.bigLotPct = 45.67; if (b.shortBal != null) b.shortBal = 0; }); chartFullGen++; redrawAll();
        const px = (e, f) => { const cv = e.querySelector('canvas'), dd = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let k = 0; for (let i = 0; i < dd.length; i += 4) if (dd[i + 3] > 90 && f(dd[i], dd[i + 1], dd[i + 2])) k++; return k; };
        const els = [...document.querySelectorAll('#chartModalInner > .subp-gen.slot-on:not([hidden])')];
        return { blue: px(els[0], (r, g, b2) => b2 > 200 && r < 160), orange: px(els[1], (r, g, b2) => r > 160 && g > 60 && g < 200 && b2 < 120 && r - b2 > 100), t: els.map((e) => e.querySelector('.subp-val').textContent) }; });
      check(n + '：數字一直沒變（千張大戶 45.67% 不動、融券一直 0 張）也畫得出一條平的線，字照寫', flat.blue > 200 && flat.orange > 200 && flat.t[0] === '增減 0 張　餘額 0 張　券資比 0.0%' && flat.t[1].startsWith('持股 45.67%'), flat);
      await o2.context.close(); }
    // 滾輪在新副圖上也能縮放
    const c0 = await page.evaluate(() => visibleRange(currentChart.bars.length).count), gb = await page.locator('.subp-gen.slot-on canvas').first().boundingBox();
    await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); for (let i = 0; i < 4; i++){ await page.mouse.wheel(0, 240); await page.waitForTimeout(40); } await page.waitForTimeout(400);
    const c1 = await page.evaluate(() => visibleRange(currentChart.bars.length).count);
    check(n + '：滑鼠在新副圖上滾滾輪，跟主圖一樣會縮放', c1 !== c0, { c0, c1 });
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '週線、分K': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), '&tf=week&kver=boll&compact=1', { chartSubpBoll: 'fi,de,stF' }, 40);
    { const w = await page.evaluate(() => { const raw = currentChart.rawBars, bars = currentChart.bars, lot = subpData('lot', bars), sh = subpData('sh', bars); let j = raw.length - 2; while (j > 0 && raw[j].shortBal == null) j--;
        return { n: bars.length, lastLot: lot.line[bars.length - 1], rawLot: raw[raw.length - 2].bigLotPct, lastSh: sh.line[bars.length - 1], rawSh: raw[raw.length - 1].shortBal, moves: lot.v.filter((x) => x).length, seen: lot.v.filter((x) => x !== null).length }; });
      check(n + '：週線的千張大戶、融券＝那一週最後一天的數字，千張大戶幾乎每週都有增減柱', w.n >= 40 && w.lastLot === w.rawLot && w.lastSh === w.rawSh && w.moves >= w.seen - 3 && w.seen > 30, w); }
    const w = await page.evaluate(() => { const b = currentChart.bars, sum = (f) => b.reduce((a, x) => a + (x[f] || 0), 0); return { tf: currentChart.tf, n: b.length, fi: sum('foreignNet'), de: sum('dealerNet'), has: b.filter((x) => x.dealerNet != null).length, st: subpData('stF', b).v.slice(-3) }; });
    const sumD = (f) => DAILY.reduce((a, x) => a + (x[f] || 0), 0);
    check(n + '：週線的自營商買賣超＝那一週每天加起來（外資也是）', w.n > 40 && w.n < 100 && w.de === sumD('dealerNet') && w.fi === sumD('foreignNet') && w.has > 40, { w, de: sumD('dealerNet'), fi: sumD('foreignNet') });
    const wk = (ts) => { const d = new Date(ts.slice(0, 10) + 'T00:00:00Z'), dow = (d.getUTCDay() + 6) % 7; return new Date(d.getTime() - dow * 86400e3).toISOString().slice(0, 10); };
    const cw = await page.evaluate(() => { const b = currentChart.bars, c = subpData('conc', b); return { algo: forceAlgo, v: c.v, first: c.first, n: b.length }; });
    const f = cw.algo === 'teacher' ? 'bigNet' : 'mainNet', grp = {}; DAILY.forEach((b) => { const k = wk(b.ts); (grp[k] = grp[k] || []).push(b); });
    const expW = Object.keys(grp).sort().map((k) => { const ds = grp[k].filter((b) => b[f] != null), vol = ds.reduce((a, b) => a + b.volume, 0); return ds.length ? ds.reduce((a, b) => a + b[f], 0) / vol * 100 : null; });
    const part = Object.keys(grp).sort().findIndex((k) => grp[k].some((b) => b[f] != null) && grp[k].some((b) => b[f] == null));
    check(n + '：週線的大單集中度，分母只算那一週有大單資料的那幾天（頭一週只有部分天數有資料，不會被稀釋）', cw.v.length === expW.length && cw.v.every((x, i) => (x === null) === (expW[i] === null) && (x === null || Math.abs(x - expW[i]) < 1e-6)) && part >= 0 && cw.first === part, { part, got: cw.v.slice(-8), exp: expW.slice(-8) });
    const tw = await page.evaluate(() => document.querySelector('.subp-gen.slot-on[data-subp="stF"] .subp-val').textContent);
    check(n + '：週線的連買天數單位寫「週」', /^連[買賣] \d+ 週$/.test(tw), tw);
    // 剛按 5 分、新的 K 棒還沒回來（非族群股回補要幾十秒）：畫面還是日線的 K 棒，副圖也要還是日線那一串
    { await ready(page, '&tf=daily&kver=boll&compact=1'); const w = await page.evaluate(() => { const k0 = subpKey(); currentChart.tf = 'm5'; const k1 = subpKey(); chartHoverOnly = true; redrawAll(); const s1 = subpShown().join(); currentChart.barsTf = 'm5'; const k2 = subpKey(); currentChart.tf = 'daily'; currentChart.barsTf = 'daily'; return { k0, k1, k2, s1 }; });
      check(n + '：按了 5 分、新 K 棒還沒回來 → 副圖照舊是日線那三格，K 棒換了才跟著換', w.k0 === 'chartSubpBoll' && w.k1 === 'chartSubpBoll' && w.s1 === 'fi,de,stF' && w.k2 === 'chartSubpBollM', w); }
    // 分K 另外記一串：日線放的是分K 沒有的（法人…）→ 切到 5 分換成這一版原本的副圖，不是三格空白；分K 改了不動到日線
    { await ready(page, '&tf=m5&kver=boll&compact=1'); const a5 = await slots(page), st0 = await page.evaluate(() => [localStorage.getItem('chartSubpBoll'), localStorage.getItem('chartSubpBollM')]);
      await chipBtn(page, 0, '.subp-name').click(); await page.waitForTimeout(120); const pm = await pop(page); await page.locator('#subpPop [data-k="td"]').click(); await page.waitForTimeout(250); const b5 = await slots(page), st1 = await page.evaluate(() => [localStorage.getItem('chartSubpBoll'), localStorage.getItem('chartSubpBollM')]);
      check(n + '：日線放外資、自營商、連買天數 → 切到 5 分自動換成 5 分有的三種（沒動到記著的東西）', a5.kinds === 'tower,kcT,stM' && st0[0] === 'fi,de,stF' && st0[1] === null, { a5: a5.kinds, st0 });
      check(n + '：5 分的選單裡，沒有資料的（外資、投信、融資、融券、千張大戶…）變灰但還能點', !!pm && ['fi', 'tr', 'de', 'mg', 'sh', 'lot', 'rt', 'stF', 'stT', 'stR'].every((k) => pm.nd.split(',').includes(k)) && !pm.nd.split(',').includes('td') && !pm.nd.split(',').includes('kcT'), pm && pm.nd);
      check(n + '：在 5 分換一格 → 只記在 5 分那一串，日線那一串不變', b5.kinds === 'td,kcT,stM' && st1[0] === 'fi,de,stF' && st1[1] === 'td,kcT,stM', { b5: b5.kinds, st1 });
      await ready(page, '&tf=daily&kver=boll&compact=1'); const bd = await slots(page); check(n + '：切回日線還是原本那三格', bd.kinds === 'fi,de,stF', bd.kinds);
      await page.evaluate(() => localStorage.setItem('chartSubpBollM', 'fi,de,stF')); }
    await ready(page, '&tf=m5&kver=boll&compact=1');
    const m = await page.evaluate(() => { const b = currentChart.bars; return { tf: currentChart.tf, fi: subpData('fi', b).first, td: subpData('td', b).v.filter((x) => x).length, kinds: subpShown().join(), drawn: [...document.querySelectorAll('#chartModalInner > .subp-gen.slot-on:not([hidden]) canvas')].map((cv) => { const dd = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let k = 0; for (let i = 3; i < dd.length; i += 4) if (dd[i]) k++; return k; }) }; });
    check(n + '：5 分K 沒有法人資料 → 那幾格寫「這個週期沒有這項資料」（有畫字、不會當掉），天燈數照樣算得出來', m.fi === -1 && m.td > 0 && m.kinds === 'fi,de,stF' && m.drawn.length === 3 && m.drawn.every((x) => x > 100), m);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '最後一根還沒有資料': async (br, n) => {   // 法人晚上才公布、融資隔天才有：當天那根是空的
    const context = await newCtx(br, PC(1900, 940), { chartSubpBoll: 'fi,mg,stF' }), page = await context.newPage(), errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
    await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
    const cut = DAILY.map((b, i) => { if (i < DAILY.length - 1) return b; const c = Object.assign({}, b); ['foreignNet', 'trustNet', 'dealerNet', 'instNet', 'marginBal'].forEach((k) => delete c[k]); return c; });
    await page.route('**/api/bars1d/**', (r) => r.fulfill({ contentType: 'application/json; charset=UTF-8', body: JSON.stringify({ status: 'ok', bars: cut }) }));
    await page.clock.setFixedTime(new Date('2026-12-04T17:00:00+08:00')); await ready(page, '&tf=daily&kver=boll&compact=1');
    const prev = DAILY[DAILY.length - 2], t = await page.evaluate(() => [...document.querySelectorAll('#chartModalInner > .subp-gen.slot-on:not([hidden]) .subp-val')].map((e) => e.textContent));
    const u = (v) => Math.round(Math.abs(v)).toLocaleString('en-US');
    check(n + '：沒指著時寫前一根（有資料的那根），前面帶日期，不是寫「沒有資料」', t.length === 3 && /^12\/0?3/.test(t[0]) && t[0].includes((prev.foreignNet > 0 ? '買超 ' : '賣超 ') + u(prev.foreignNet) + ' 張　累計 ') && /累計 [+\-][\d,]+ 張$/.test(t[0]) && /^12\/0?3/.test(t[1]) && t[1].includes('餘額 ' + u(prev.marginBal) + ' 張') && /^12\/0?3.*連[買賣] \d+ 天$/.test(t[2]), t);
    const kc = await page.locator('#klineCanvas').boundingBox(), xl = await page.evaluate(() => { const r = visibleRange(currentChart.bars.length), c = document.getElementById('klineCanvas'), plotW = c.clientWidth - PAD.left - PAD.right; return PAD.left + plotW * (r.count - 0.5) / chartSlots(r.count); });
    await page.mouse.move(kc.x + xl - 20, kc.y + kc.height * 0.5); await page.mouse.move(kc.x + xl, kc.y + kc.height * 0.5, { steps: 4 }); await page.waitForTimeout(250);
    const hv = await page.evaluate(() => { const r = visibleRange(currentChart.bars.length); return { last: currentChart.hoverIndex === r.count - 1, t: document.querySelector('#chartModalInner > .subp-gen.slot-on:not([hidden]) .subp-val').textContent }; });
    check(n + '：滑鼠指著最後那一根時照實寫「這一根沒有資料」', hv.last && /這一根沒有資料$/.test(hv.t), hv);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '小格子、一般視窗': async (br, n) => {
    { const { context, page, errors } = await open(br, PC(557, 388), '&tf=daily&kver=boll&compact=1'), s = await slots(page);
      check(n + ' 557×388：只排第一格（其他兩格還記著）、那格至少 40 像素、主圖佔六成、不用捲', s.kinds === 'tower' && s.list === 'tower,kcT,stM' && s.h[0] >= 40 && s.mainH >= s.vh * 0.6 && s.fits && s.saved === null, s);
      await chipBtn(page, 0, '.subp-name').click(); await page.waitForTimeout(150); const p = await pop(page);
      check(n + ' 557×388：選單整個在格子裡、放不下更多格所以「再加一格」不能按', !!p && p.inView && p.addOff, p);
      await page.locator('#subpPop button[data-k="fi"]').click(); await page.waitForTimeout(250); const s2 = await slots(page);
      check(n + ' 557×388：換成外資 → 只換第一格，後面兩格照舊記著', s2.kinds === 'fi' && s2.saved === 'fi,kcT,stM', s2);
      check(n + ' 557×388：沒有程式錯誤', !errors.length, errors); await context.close(); }
    { const { context, page, errors } = await open(br, PC(557, 822), '&tf=daily&kver=boll&compact=1'), s = await slots(page);
      check(n + ' 557×822（2×1 的格子）：一樣三格、主圖 55%', s.kinds === 'tower,kcT,stM' && s.share === 55 && s.fits && !s.over, s);
      check(n + ' 557×822：沒有程式錯誤', !errors.length, errors); await context.close(); }
    { const { context, page, errors } = await open(br, PC(1900, 940), '&tf=daily&kver=wen'), s = await slots(page);   // 不是格子：一般 K 線視窗
      const r = s.mainH / (s.mainH + s.h.reduce((a, b) => a + b, 0));
      check(n + ' 一般視窗：主圖＋三格副圖剛好排滿視窗（不用捲就全部看到）、主圖佔 55% 左右、三格一樣高', s.kinds === 'tower,trend,force' && s.bottom <= s.vh && s.bottom >= s.vh - 30 && r > 0.52 && r < 0.6 && Math.max(...s.h) - Math.min(...s.h) <= 1, { s, r });
      const below = await page.evaluate(() => { const e = document.getElementById('kdPanelBlock'); return e ? Math.round(e.getBoundingClientRect().top) : -1; });
      check(n + ' 一般視窗：原本更下面的（MACD、KD…）還在，往下捲看得到', below > s.bottom, { below, bottom: s.bottom });
      const set = await page.evaluate(async () => { document.getElementById('cmSettingsToggle').click(); await new Promise((k) => setTimeout(k, 350)); const mc = document.getElementById('maControls'); const o = { open: !mc.hidden, note: /直接點每一格副圖左上角的標籤/.test(mc.textContent), boxes: mc.querySelectorAll('[data-kind^="kitp-"]:not([data-kind="kitp-rsimap"]),[data-kind^="rsia-p_"]').length }; document.getElementById('cmSettingsToggle').click(); await new Promise((k) => setTimeout(k, 350)); return o; });
      check(n + ' 一般視窗：設定裡不再有副圖的勾選（改成一句說明）', set.open && set.note && set.boxes === 0, set);
      const fs = await page.evaluate(() => { const e = document.getElementById('forceSum'), c = document.querySelector('#forcePanelWrap > .subp-chip'); if (!e || !c) return null; const r = e.getBoundingClientRect(), cr = c.getBoundingClientRect(); return { t: e.textContent, right: r.left >= cr.right, gap: Math.round(r.left - cr.right), shown: r.width > 0 && r.height > 0 }; });
      check(n + ' 一般視窗：大單淨買力那一格的數字寫在標籤右邊（不是畫在圖上被標籤蓋住）', !!fs && fs.shown && fs.right && fs.gap <= 20 && /^(買超|賣超) [\d,]+ 張$/.test(fs.t), fs);
      const fh = await page.evaluate(() => { const out = {}; const n = currentChart.bars.length, { start, count } = visibleRange(n); [['has', n - 2], ['none', n - 40]].forEach(([k, g]) => { currentChart.hoverIndex = g - start; drawForcePanel(); out[k] = document.getElementById('forceSum').textContent; out[k + 'V'] = barForceNet(currentChart.bars[g]); out[k + 'In'] = g >= start && g < start + count; }); currentChart.hoverIndex = null; redrawAll(); return out; });
      check(n + ' 一般視窗：指著某一根時寫那一根的買賣超；那一根沒有大單資料就寫沒有（不是寫 0）', fh.hasIn && fh.noneIn && fh.has === (fh.hasV > 0 ? '買超 ' : '賣超 ') + Math.abs(fh.hasV).toLocaleString() + ' 張' && fh.noneV === null && fh.none === '這一根沒有大單資料', fh);
      check(n + ' 一般視窗：沒有程式錯誤', !errors.length, errors); await context.close(); }
    { const { context, page, errors } = await open(br, PC(1900, 940), '&tf=m5&kver=wen'), s = await slots(page);   // 5 分K：主圖下面多一列「顯示天數」，也要算進去
      const row = await page.evaluate(() => { const e = document.getElementById('cmDaysRow'); return !!e && !e.hidden && e.offsetHeight > 0; });
      const f5 = await page.evaluate(() => { const e = document.getElementById('forceSum'); return e ? e.textContent : null; });
      check(n + ' 一般視窗 5 分K：沒有大單資料時大單淨買力寫「沒有」、不是 +0', f5 === '這一根沒有大單資料', f5);
      check(n + ' 一般視窗 5 分K：多了「顯示天數」那一列，三格副圖還是整個在視窗裡', row && s.kinds.split(',').length === 3 && s.bottom <= s.vh && s.bottom >= s.vh - 30, { row, s });
      for (let k = 0; k < 3; k++){ await chipBtn(page, 0, '[data-subp-x]').click(); await page.waitForTimeout(200); }
      await page.waitForTimeout(300); const z = await page.evaluate(() => { const b = document.querySelector('#chartModalInner > .subp-add').getBoundingClientRect(); return { bottom: Math.round(b.bottom), vh: innerHeight, h: Math.round(b.height) }; });
      check(n + ' 一般視窗 5 分K：副圖全關掉，「＋ 副圖」那顆整個看得到', z.h > 10 && z.bottom <= z.vh, z);
      check(n + ' 一般視窗 5 分K：沒有程式錯誤', !errors.length, errors); await context.close(); }
    { const { context, page, errors } = await open(br, PC(369, 390), '&tf=daily&kver=rsi&compact=1'), s = await slots(page);   // 最窄的格子
      const r = await page.evaluate(() => { const b = document.querySelector('#chartModalInner > .slot-on:not([hidden])'), c = b.querySelector('.subp-chip').getBoundingClientRect(), sum = b.querySelector('.cm-chip-sum').getBoundingClientRect(), br = b.getBoundingClientRect(); return { chipW: Math.round(c.width), blockW: Math.round(br.width), sumL: Math.round(sum.left - br.left), sumR: Math.round(sum.right - br.left), sumW: Math.round(sum.width), txt: b.querySelector('.cm-chip-sum').textContent, chipIn: c.right <= br.right }; });
      check(n + ' 369×390 RSI 版：標籤不超過格子一半多、RSI 的數字整個看得到（排在長標題前面）', s.kinds === 'rsi1' && r.chipIn && r.chipW <= r.blockW * 0.57 && r.sumW > 20 && r.sumL >= r.chipW && r.sumR <= r.blockW - 50 && r.txt.length > 2, r);
      check(n + ' 369×390：沒有程式錯誤', !errors.length, errors); await context.close(); }
  },
  '別的格子跟著變、舊排法、不多發請求': async (br, n) => {
    const context = await newCtx(br, PC(1200, 820)), a = await openIn(context, '&tf=daily&kver=boll&compact=1'), b = await openIn(context, '&tf=daily&kver=boll&compact=1');
    await pick(a.page, 2, 'tr'); await b.page.waitForTimeout(500);
    const sb = await slots(b.page);
    check(n + '：這一格改了，同一個瀏覽器的另一格（同一版）也跟著換', sb.kinds === 'tower,kcT,tr', sb);
    check(n + '：沒有程式錯誤', !a.errors.length && !b.errors.length, a.errors.concat(b.errors)); await context.close();
    const o = await open(br, PC(1900, 940), '&tf=daily&kver=wen&compact=1&slots=0'), so = await slots(o.page);
    check(n + '：網址帶 slots=0 回到舊排法（沒有標籤、副圖照各版的開關）', !so.on && so.chipsVisible === 0 && await o.page.evaluate(() => !document.getElementById('kitChipBlock').hidden && !document.getElementById('kitMcBlock').hidden && !document.querySelector('.subp-gen')), so);
    check(n + '：舊排法沒有程式錯誤', !o.errors.length, o.errors); await o.context.close();
    // 新副圖只用已經載入的 K 棒：跟舊排法比，問伺服器的東西一樣多
    const paths = async (q, tag) => { const c = await newCtx(br, PC(1900, 940), { chartSubpBoll: 'fi,tr,de,mg,stM,conc' }), pg = await c.newPage(); await pg.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort())); await pg.route('**/api/**', (r) => { const u = new URL(r.request().url()); u.searchParams.set('__tag', tag); r.continue({ url: u.toString() }); }); await pg.clock.setFixedTime(new Date('2026-12-04T17:00:00+08:00')); await ready(pg, q); await pg.waitForTimeout(1500); await pg.waitForFunction(() => PAT.map || PAT.failedAt, null, { timeout: 8000 }).catch(() => 0); await c.close(); return [...new Set(apiHits.filter((x) => x.startsWith(tag + ' ')).map((x) => x.slice(tag.length + 1)))].sort().join(); };   // 比「問了哪些路徑」：定時重問的那幾條次數會跟著機器快慢變，不算；開頁 3 秒後才問的那一條（/api/patterns）等它問完再收，不然機器快慢不同就會少一條
    const pNew = await paths('&tf=daily&kver=boll&compact=1&lite=1', 'new'), pOld = await paths('&tf=daily&kver=boll&compact=1&lite=1&slots=0', 'old');
    check(n + '：六格全放法人、融資、主力，只比舊排法多問一次這一檔的分點主力，其他一模一樣（不多抓）', pNew.split(',').filter((x) => x === '/api/broker-main').length === 1 && pNew.split(',').filter((x) => x !== '/api/broker-main').join() === pOld && pNew.includes('/api/bars1d/9901'), { pNew, pOld });
  },
  '換版本、畫不出來的指標、選單': async (br, n) => {
    { // 布林版用了兩個共用的新副圖格子 → 切到第一版 → 換一格成新副圖：重畫幾次都還在主圖正下面（不會跑到最上面）
      const { context, page, errors } = await open(br, PC(1900, 940), '&tf=daily&kver=boll&compact=1');
      await page.evaluate(() => { kitVerSet('v1'); redrawAll(); }); await page.waitForTimeout(400);
      const s0 = await slots(page);
      await pick(page, 1, 'fi');
      for (let k = 0; k < 4; k++){ await page.evaluate(() => redrawAll()); await page.waitForTimeout(120); }
      const s1 = await slots(page), top = await page.evaluate(() => { const inner = document.getElementById('chartModalInner'), pw = inner.querySelector(':scope > .price-wrap').getBoundingClientRect(), g = [...inner.querySelectorAll(':scope > .subp-gen:not([hidden])')]; return { n: g.length, below: g.every((e) => e.getBoundingClientRect().top >= pw.bottom - 1), head: inner.querySelector(':scope > .chart-modal-head, :scope > .modal-head') ? 1 : 0 }; });
      check(n + '：布林版切到第一版再把一格換成外資買賣超，重畫幾次那一格都還在主圖正下面', s0.kinds === 'lamp,trend,force' && s1.kinds === 'lamp,fi,force' && s1.after === 1 && s1.order && top.n === 1 && top.below, { s0: s0.kinds, s1, top });
      await page.evaluate(() => { kitVerSet('boll'); redrawAll(); }); await page.waitForTimeout(400);
      for (let k = 0; k < 2; k++){ await page.evaluate(() => redrawAll()); await page.waitForTimeout(120); }
      const s2 = await slots(page);
      check(n + '：再切回布林版，三格照原本那一串、順序對、排在主圖正下面', s2.kinds === 'tower,kcT,stM' && s2.after === 1 && s2.order && s2.fits, s2);
      // 換版本之後新的 K 棒還沒回來就動滑鼠（只有滑鼠移動那種重畫）：照新版本整個排好
      const s3 = await page.evaluate(() => { kitVerSet('v1'); currentChart.hoverIndex = 20; redrawAll(true); redrawAll(true); currentChart.hoverIndex = null; redrawAll(true); return { gen: chartFullGen }; }), s4 = await slots(page);
      const stray = await page.evaluate(() => Object.keys(SUBP_OLD).filter((k) => { const e = document.getElementById(SUBP_OLD[k]); return e && !e.hidden && !e.classList.contains('slot-on'); }));
      check(n + '：換版本後馬上動滑鼠，副圖照新版本排好（沒有多出沒標籤的、沒有跑到最上面）', s4.kinds === 'lamp,fi,force' && s4.after === 1 && s4.order && !stray.length, { s3, s4, stray });
      check(n + '：換版本沒有程式錯誤', !errors.length, errors); await context.close(); }
    { // 小格子只放一格：第一種這一檔畫不出來（例：指數沒有大單淨買力）→ 後面那一種遞補，那一串不動
      const { context, page, errors } = await open(br, PC(557, 388), '&tf=daily&kver=boll&compact=1', { chartSubpBoll: 'force,kcT,stM' });
      const s0 = await slots(page);
      await page.evaluate(() => { currentChart.force = null; redrawAll(); redrawAll(); }); await page.waitForTimeout(300);
      const s1 = await slots(page);
      check(n + '：小格子第一種畫不出來時，後面那一種遞補上來（不是整格空的），記的那一串沒被改', s0.kinds === 'force' && s1.kinds === 'kcT' && !s1.addBar && s1.list === 'force,kcT,stM' && s1.saved === 'force,kcT,stM', { s0: s0.kinds, s1 });
      await chipBtn(page, 0, '.subp-name').click(); await page.waitForTimeout(150);
      const p1 = await page.evaluate(() => { const p = document.getElementById('subpPop'), c = document.querySelector('.subp-chip.open'), pr = p.getBoundingClientRect(), cr = c.getBoundingClientRect(), f = p.querySelector('button[data-k="force"]'); return { apart: pr.top >= cr.bottom - 1 || pr.bottom <= cr.top + 1, inView: pr.top >= 0 && pr.bottom <= innerHeight, scroll: p.scrollHeight > p.clientHeight, forceOff: f.disabled && f.classList.contains('na') }; });
      check(n + '：小格子的選單不會蓋住自己那顆標籤（裡面可以捲）、畫不出來的那一種不能點', p1.apart && p1.inView && p1.scroll && p1.forceOff, p1);
      await chipBtn(page, 0, '.subp-name').click(); await page.waitForTimeout(150);
      const s2 = await slots(page);
      check(n + '：標籤再點一下＝收起選單，那一格沒有被換掉', (await pop(page)) === null && s2.kinds === 'kcT' && s2.saved === 'force,kcT,stM', s2);
      check(n + '：小格子沒有程式錯誤', !errors.length, errors); await context.close(); }
    { // 選單開著按 Esc：只收選單，不會把整個 K 線視窗關掉
      const { context, page, errors } = await open(br, PC(1900, 940), '&tf=daily&kver=boll&compact=1');
      await page.evaluate(() => { window.__closed = 0; closeStockChart = function(){ window.__closed++; }; });
      await chipBtn(page, 1, '.subp-name').click(); await page.waitForTimeout(150);
      const opened = (await pop(page)) !== null;
      await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      const c1 = await page.evaluate(() => window.__closed), gone = (await pop(page)) === null;
      await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      const c2 = await page.evaluate(() => window.__closed);
      check(n + '：選單開著按 Esc 只收選單，K 線視窗還在；選單收起來後 Esc 照舊', opened && gone && c1 === 0 && c2 === 1, { opened, gone, c1, c2 });
      check(n + '：Esc 沒有程式錯誤', !errors.length, errors); await context.close(); }
    { // 月線：RSI 只有大週期那一套 → 中、小週期不佔位置，下面那一格往上搬得動
      const { context, page, errors } = await open(br, PC(1900, 940), '&tf=month&kver=rsi&compact=1', null, 10), s = await slots(page);
      const live = await page.evaluate(() => ['rsi1', 'rsi2', 'rsi3'].map((k) => subpLive(k)).join());
      check(n + '：RSI 版月線只畫得出大週期，中、小週期不佔位置（那一串還是三種）', live === 'true,false,false' && s.kinds === 'rsi1' && s.list === 'rsi1,rsi2,rsi3' && !s.addBar && s.fits, { live, s });
      check(n + '：RSI 版月線沒有程式錯誤', !errors.length, errors); await context.close(); }
    { const { context, page, errors } = await open(br, PC(1900, 940), '&tf=month&kver=all&compact=1', { chartSubpAll: 'tower,rsi2,rsi3,kcT,td,ad' }, 10), s = await slots(page);
      await chipBtn(page, 0, '.subp-name').click(); await page.waitForTimeout(120); const p = await pop(page); await page.locator('#subpPop [data-act="add"]').click(); await page.waitForTimeout(250); const t = await slots(page);
      check(n + '：記了六種、有兩種月線畫不出來 → 畫面四格，「再加一格」還能按，按了變五格、原本記的都還在', s.kinds === 'tower,kcT,td,ad' && !!p && !p.addOff && t.kinds.split(',').length === 5 && ['tower', 'rsi2', 'rsi3', 'kcT', 'td', 'ad'].every((k) => t.saved.split(',').includes(k)), { s: s.kinds, off: p && p.addOff, t: t.kinds, saved: t.saved });
      // 換回日線：十種都畫得出來，只看得到八格；按 ✕ 要真的少一格（藏著的不遞補），按一次少一格
      await page.evaluate(() => { localStorage.setItem('chartSubpAll', 'tower,rsi2,rsi3,kcT,td,ad,dmi20,kcK,dmi50,kcH'); }); await ready(page, '&tf=daily&kver=all&compact=1'); const d0 = await slots(page);
      await chipBtn(page, 0, '[data-subp-x]').click(); await page.waitForTimeout(250); const d1 = await slots(page);
      check(n + '：記了十種、看得到八格 → 按 ✕ 變七格，藏著的不會遞補上來', d0.kinds.split(',').length === 8 && d1.kinds === 'rsi2,rsi3,kcT,td,ad,dmi20,kcK', { d0: d0.kinds, d1: d1.kinds });
      check(n + '：加一格沒有程式錯誤', !errors.length, errors); await context.close(); }
    { const { context, page, errors } = await open(br, PC(1900, 940), '&tf=month&kver=all&compact=1', null, 10), s = await slots(page);
      await chipBtn(page, 1, '[data-subp-mv="-1"]').click(); await page.waitForTimeout(300);
      const s1 = await slots(page);
      check(n + '：綜合版月線中間那格（RSI 中週期）畫不出來 → 只排兩格，下面那格按 ▲ 真的往上換', s.kinds === 'tower,trend' && s.up.join() === 'false,true' && s1.kinds === 'trend,tower' && s1.saved === 'trend,rsi2,tower', { s: s.kinds, up: s.up, s1 });
      check(n + '：綜合版月線沒有程式錯誤', !errors.length, errors); await context.close(); }
  },
  '標籤旁邊的數字': async (br, n) => {
    // 量每一格標籤旁邊那串數字：緊接在標籤右邊、不伸到右邊價格刻度那一欄；空的不畫一塊底
    const nums = (page) => page.evaluate(() => [...document.querySelectorAll('#chartModalInner > .slot-on:not([hidden])')].map((b) => { const br = b.getBoundingClientRect(), c = b.querySelector('.subp-chip').getBoundingClientRect(), e = b.querySelector('.subp-val,.cm-chip-sum'), h = b.querySelector(':scope > .ind-panel-head,:scope > .force-panel-head'), r = e.getBoundingClientRect(), right = h ? Math.min(r.right, h.getBoundingClientRect().right) : r.right;
      return { k: b.querySelector('.subp-chip').dataset.subp, t: e.textContent.slice(0, 40), shown: r.width > 0, gap: Math.round(r.left - c.right), toAxis: Math.round(br.right - PAD.right - right), bg: getComputedStyle(e).backgroundColor, pe: getComputedStyle(e).pointerEvents }; }));
    { const { context, page, errors } = await open(br, PC(1000, 680), '&tf=daily&kver=wen', { chartSubpWen: 'trend,mc,force,power,mg' }), over = await page.evaluate(() => document.getElementById('chartModalInner').classList.contains('subp-over')), r = await nums(page);
      check(n + '：一般視窗開五格（疊在圖上）：每格的數字都緊接在標籤右邊、有墊底、不蓋到右邊刻度', over && r.length === 5 && r.every((x) => x.shown && x.gap >= 0 && x.gap <= 20 && x.toAxis >= 0 && x.bg !== 'rgba(0, 0, 0, 0)'), { over, r });
      const em = await page.evaluate(() => { const e = document.getElementById('kitTrendSum'), t = e.innerHTML; e.textContent = ''; const w = e.getBoundingClientRect().width, d = getComputedStyle(e).display; e.innerHTML = t; return { w, d }; });
      check(n + '：數字是空的時候不留一塊空底', em.d === 'none' && em.w === 0, em);
      check(n + '：五格沒有程式錯誤', !errors.length, errors); await context.close(); }
    { const { context, page, errors } = await open(br, PC(369, 390), '&tf=daily&kver=v1&compact=1', { chartSubpV1: 'trend,lamp,force' }), r = await nums(page);
      check(n + '：第一版小格子（字很長的多空趨勢）也不蓋到右邊刻度', r.length === 1 && r[0].k === 'trend' && r[0].gap >= 0 && r[0].toAxis >= 0, r);
      check(n + '：小格子沒有程式錯誤', !errors.length, errors); await context.close(); }
    { const { context, page, errors } = await open(br, PC(1900, 940), '&tf=daily&kver=v1', { chartSubpV1: 'lamp,trend,force' }), r = await nums(page), over = await page.evaluate(() => document.getElementById('chartModalInner').classList.contains('subp-over'));
      check(n + '：標籤在圖的上面時，指著數字看得到原本的說明', !over && r.every((x) => x.pe === 'auto' && x.gap >= 0 && x.gap <= 20), { over, r });
      check(n + '：一般視窗沒有程式錯誤', !errors.length, errors); await context.close(); }
  },
  '跨裝置同步': async (br, n) => {
    // 別台換了副圖、同步過來：電腦這頁直接換、不整頁重開；手機、iPad 用不到，什麼都不做（尤其不能重載）
    const sync = (page) => page.evaluate(() => { window.__same = 1; const kv = csyncSnap(); kv.chartSubpBoll = 'mg,fi'; const r = csyncApply({ at: Date.now(), dev: 'other', kv }); return { r, applied: localStorage.getItem('csyncApplied') }; });
    { const { context, page, errors } = await open(br, PC(1900, 940), '&tf=daily&kver=boll&compact=1'), r = await sync(page); await page.waitForTimeout(500);
      const s = await slots(page), same = await page.evaluate(() => window.__same === 1);
      check(n + ' 電腦：同步過來只改到副圖那一串 → 直接換成新的兩格、沒有整頁重開', r.r && r.applied === null && same && s.kinds === 'mg,fi', { r, same, s });
      check(n + ' 電腦：沒有程式錯誤', !errors.length, errors); await context.close(); }
    { const { defaultBrowserType, ...ip } = devices['iPhone 13'], { context, page, errors } = await open(br, ip, '&tf=daily&kver=boll&compact=1&mobile=1');
      // 開圖時最後一次例行重畫在機器忙的時候會晚到，跟同步無關：等圖連續 0.8 秒沒再重畫才開始量
      await page.evaluate(async () => { for (let g = -1, t = 0, i = 0; t < 8 && i < 100; i++){ if (chartFullGen === g) t++; else { g = chartFullGen; t = 0; } await new Promise((x) => setTimeout(x, 100)); } });
      const gen0 = await page.evaluate(() => chartFullGen), r = await sync(page); await page.waitForTimeout(500);
      const a = await page.evaluate(() => ({ same: window.__same === 1, gen: chartFullGen, chips: document.querySelectorAll('.subp-chip,.slot-on').length }));
      check(n + ' 手機：電腦換副圖同步過來 → 不重開、不重畫、沒有格子', r.r && r.applied === null && a.same && a.gen === gen0 && a.chips === 0 && !errors.length, { r, a, gen0, errors }); await context.close(); }
  },
  '分點主力': async (br, n) => {
    // 2026-12-24 使用者：副圖的「連買天數（主力）」怎麼不見了、只看到外資跟投信 → 主力（老師分點）的買賣超和連買天數
    const h0 = bmHits, { context, page, errors } = await open(br, PCB(1900, 940), '&tf=daily&kver=boll&compact=1', { chartSubpBoll: 'tower,kcT,fi' });
    check(n + '：沒有放主力副圖就不去問', bmHits === h0, bmHits - h0);
    await pick(page, 0, 'bm'); await pick(page, 1, 'stM'); await page.waitForFunction(() => { const x = SUBP_BM[currentChart.code]; return x && x.st === 'ok'; }, null, { timeout: 8000 }); await page.waitForTimeout(300);
    const get = () => page.evaluate(() => { const b = currentChart.bars, one = (k) => { const d = subpData(k, b); return { v: d.v, first: d.first, line: d.line || null }; }; return { bm: one('bm'), st: one('stM'), n: b.length, day: b.map((x) => dailyBarDay(x)), names: [...document.querySelectorAll('.slot-on:not([hidden]) .subp-name')].map((x) => x.textContent), val: [...document.querySelectorAll('.slot-on:not([hidden])')].map((e) => { const v = e.querySelector('.subp-val'); return v ? v.textContent : ''; }) }; });
    let d = await get(); const M = new Map(BM_DAYS.map((x, i) => [x, BM_D1[i]])), eV = d.day.map((x) => (M.has(x) ? M.get(x) : null)), eS = expStreak(eV, (x) => x), N = d.n;
    check(n + '：名字是「主力買賣超」「連買天數（主力）」，只問一次', d.names[0] === '主力買賣超' && d.names[1] === '連買天數（主力）' && bmHits - h0 === 1, [d.names, bmHits - h0]);
    check(n + '：每天幾張跟資料一樣（對日期；還沒公布的那天、沒有資料的那天是空的）', JSON.stringify(d.bm.v) === JSON.stringify(eV) && d.bm.v[N - 1] === null && d.bm.first === N - 46, { got: d.bm.v.slice(-6), exp: eV.slice(-6), f: d.bm.first });
    { let sum = 0, on = false; const eC = eV.map((x) => { if (x !== null){ sum += x; on = true; } return on ? sum : null; }), lastC = eC[N - 1];   // 2026-12-25 使用者：主力買賣超加累計線
      check(n + '：主力買賣超的累計線＝從開始存那天一路加起來（之前是空的；沒資料的那天照前一天）；標籤旁寫「累計 ±N 張」', JSON.stringify(d.bm.line) === JSON.stringify(eC) && d.bm.line[N - 47] === null && lastC === eC[N - 2] && d.st.line === null && d.val[0].includes('累計 ' + (lastC > 0 ? '+' : lastC < 0 ? '-' : '') + Math.abs(lastC).toLocaleString('en-US') + ' 張'), { got: d.bm.line.slice(-4), exp: eC.slice(-4), val: d.val[0] }); }
    check(n + '：連買天數另外算一次一樣（剛好 0、沒資料的那天會中斷）', JSON.stringify(d.st.v) === JSON.stringify(eS) && Math.max(...eS.filter((x) => x !== null)) >= 6, { got: d.st.v.slice(-20), exp: eS.slice(-20) });
    const last = eS[N - 2]; check(n + '：最後一天還沒公布 → 標籤旁寫前一天的日期和連買（賣）幾天', d.val[1].includes((last > 0 ? '連買 ' : '連賣 ') + Math.abs(last) + ' 天') && /\d/.test(d.val[1].slice(0, 3)) && /[買賣]超 [\d,]+ 張/.test(d.val[0]), d.val);
    await ready(page, '&tf=week&kver=boll&compact=1', 40); await page.waitForFunction(() => { const x = SUBP_BM[currentChart.code]; return x && x.st === 'ok'; }, null, { timeout: 8000 }); await page.waitForTimeout(300); d = await get();
    const wk = (x) => { const t = new Date(x + 'T00:00:00Z'); return new Date(t - ((t.getUTCDay() + 6) % 7) * 86400e3).toISOString().slice(0, 10); }, eW = d.day.map((x) => { if (x < BM_DAYS[0]) return null; const a = BM_DAYS.map((q, i) => [q, BM_D1[i]]).filter((q) => wk(q[0]) === wk(x) && q[1] !== null); return a.length ? a.reduce((p, q) => p + q[1], 0) : null; });
    check(n + '：週線＝那一週每天加起來，連買幾週照這個算；最早那一週資料不完整的不算', JSON.stringify(d.bm.v) === JSON.stringify(eW) && JSON.stringify(d.st.v) === JSON.stringify(expStreak(eW, (x) => x)) && eW.filter((x) => x !== null).length >= 8, { got: d.bm.v.slice(-11), exp: eW.slice(-11) });
    const note = async (code, ms) => { await page.evaluate((c) => { window.__txt = []; const f = CanvasRenderingContext2D.prototype.fillText; if (!window.__ft){ window.__ft = f; CanvasRenderingContext2D.prototype.fillText = function(t){ window.__txt.push(String(t)); return window.__ft.apply(this, arguments); }; } openStockChart(c, '測試' + c, 'daily'); }, code); await page.waitForFunction((c) => currentChart.barsCode === c, code, { timeout: 15000 }); await page.waitForTimeout(ms); return page.evaluate(() => { const x = window.__txt.filter((t) => /主力|這一檔/.test(t)); window.__txt = []; redrawAll(); return { x, now: window.__txt.filter((t) => /主力|這一檔/.test(t)), nd: subpNoData('stM') }; }); };
    const a = await note('9908', 500), a2 = await page.waitForFunction(() => SUBP_BM['9908'] && SUBP_BM['9908'].st === 'ok' && subpData('stM', currentChart.bars).first >= 0, null, { timeout: 8000 }).then(() => true, () => false);
    check(n + '：慢的時候寫「讀取中」、不當成沒有資料，讀到自己補上', a.now.includes('主力資料讀取中…') && !a.nd && a2, { a, a2 });
    const b = await note('9909', 700), bL = await page.evaluate(() => ({ d: subpData('stM', currentChart.bars).v, big: currentChart.bars.map((x) => barForceNet(x)) }));
    check(n + '：分點那份裡沒有這一檔 → 主力買賣超寫「這一檔沒有這項資料」，連買天數照舊用逐筆大單', b.now.includes('這一檔沒有這項資料') && !b.nd && JSON.stringify(bL.d) === JSON.stringify(expStreak(bL.big, (x) => x)) && bL.d.some((x) => x), { b, t: bL.d.slice(-5) });
    bmMode = 'err'; const c = await note('9907', 700); bmMode = 'ok'; check(n + '：讀不到 → 寫「讀不到，等一下會再試」', c.now.includes('主力資料讀不到，等一下會再試') && !c.nd, c);
    const h1 = bmHits; await page.clock.setFixedTime(new Date('2026-12-04T17:01:01+08:00')); await page.evaluate(() => redrawAll()); await page.waitForTimeout(500); const c2 = await page.evaluate(() => SUBP_BM['9907'].st);
    check(n + '：一分鐘後再試一次就有了', bmHits - h1 === 1 && c2 === 'ok', [bmHits - h1, c2]);
    // 沒有的那一檔半小時後再問一次；資料比圖上最後一天舊（晚上才有當天的）五分鐘就再問
    const at = async (code, clock) => { const h = bmHits; await page.clock.setFixedTime(new Date('2026-12-04T' + clock + '+08:00')); await page.evaluate((c) => { if (currentChart.code !== c) openStockChart(c, '測試' + c, 'daily'); else redrawAll(); }, code); await page.waitForFunction((c) => currentChart.barsCode === c && currentChart.isRealBars, code, { timeout: 15000 }); await page.waitForTimeout(500); await page.evaluate(() => redrawAll()); await page.waitForTimeout(300); return bmHits - h; };
    const w = [await at('9907', '17:04:00'), await at('9907', '17:07:00'), await at('9909', '17:20:00'), await at('9909', '17:40:00')];
    check(n + '：當天的還沒公布 → 五分鐘再問一次；分點那份裡沒有的那一檔 → 半小時才再問', w.join() === '0,1,0,1', w);
    // 沒開著主力那兩種時打開選單：讀完以後不能還標成「沒有資料」，「再加一格」也輪得到
    { const o = await open(br, PCB(1900, 940), '&tf=daily&kver=boll&compact=1', { chartSubpBoll: 'tower,kcT,fi' }), nd = () => o.page.evaluate(() => ['bm', 'stM'].map((k) => document.querySelector('#subpPop button[data-k="' + k + '"]').classList.contains('nd')).join());
      await chipBtn(o.page, 0, '.subp-name').click(); await o.page.waitForTimeout(150); const x1 = await nd(); await o.page.waitForFunction(() => { const x = SUBP_BM[currentChart.code]; return x && x.st === 'ok'; }, null, { timeout: 8000 }); await o.page.keyboard.press('Escape'); await o.page.waitForTimeout(150);
      await chipBtn(o.page, 0, '.subp-name').click(); await o.page.waitForTimeout(150); const x2 = await nd(); await o.page.locator('#subpPop [data-act="add"]').click(); await o.page.waitForTimeout(300); const x3 = (await slots(o.page)).kinds;
      check(n + '：沒放主力副圖時開選單，資料讀到以後不會標成「沒有資料」，再加一格就是主力買賣超', x1 === 'false,false' && x2 === 'false,false' && x3 === 'tower,bm,kcT,fi' && !o.errors.length, [x1, x2, x3, o.errors]); await o.context.close(); }
    const nm = await page.evaluate(() => SUBP_ORDER.map((k) => subpName(k)).filter((x) => /連買天數/.test(x)).join());
    check(n + '：連買天數有主力、外資、投信、散戶四種，沒有「大單」', nm === '連買天數（主力）,連買天數（外資）,連買天數（投信）,連買天數（散戶）', nm);
    await page.evaluate(() => switchTimeframe('m5')); await page.waitForFunction(() => subpMin() && currentChart.isRealBars, null, { timeout: 15000 }); await page.waitForTimeout(400); const h2 = bmHits, k5 = (await slots(page)).kinds;
    check(n + '：分K 沒有主力買賣超：換成別種、也不去問（連買天數用逐筆大單）', !/bm/.test(k5) && bmHits === h2, k5);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
    // 選股頁的圖：起點裡的「連買天數（主力）」換成主力
    { const o = await open(br, PCB(1000, 800), '&tf=daily&kver=boll&compact=1&lite=1'), s = await slots(o.page); check(n + '：選股頁沒設過 → 第三格是「連買天數（主力）」', s.kinds === 'tower,kcT,stM' && s.names[2] === '連買天數（主力）' && !o.errors.length, { s, e: o.errors }); await o.context.close(); }
    // Worker 那條路由：從字串切出那一檔；收集派發那份有這一檔就多帶 cdays、c1
    { const src = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'index.js'), 'utf8'), mod = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64')), old = globalThis.fetch, asked = []; let up = true, cnt = true;
      globalThis.fetch = async (u) => { asked.push(String(u)); if (String(u).endsWith('/broker-count/hist.json')) return cnt ? new Response('{"status":"ok","date":"2026-12-03","days":["2026-12-01","2026-12-02","2026-12-03"],"rows":{"9102":[null,31,-8],"9104":[1,2,3]}}') : new Response('x', { status: 404 }); return up ? new Response('{"status":"ok","date":"2026-12-03","days":["2026-12-02","2026-12-03"],"rows":{"9101":[3,null],"9102":[-12,-4]}}') : new Response('x', { status: 404 }); };
      const go = async (q) => { const r = await mod.default.fetch(new Request('https://x.test/api/broker-main?code=' + q), {}, { waitUntil(){} }); return [await r.json(), r.headers.get('cache-control')]; };
      try { const r = [await go('9101'), await go('9102'), await go('9103'), await go('days'), await go('')]; const n5 = asked.length; cnt = false; const r2 = await go('9102'); up = false; const e = await go('9101');
        check(n + '：Worker 只回那一檔（每天幾張、日期）；沒有的、不是代號的回 none；檔案還沒有時回 error、不快取', JSON.stringify(r[0][0]) === '{"status":"ok","code":"9101","days":["2026-12-02","2026-12-03"],"d1":[3,null]}' && JSON.stringify(r[1][0].d1) === '[-12,-4]' && r.slice(2).every((x) => x[0].status === 'none') && n5 === 6 && asked.filter((u) => u.endsWith('/broker-main/hist.json')).length === 5 && asked.filter((u) => u.endsWith('/broker-count/hist.json')).length === 5 && e[0].status === 'error' && e[1] === 'no-store', { r, e, asked });
        check(n + '：收集派發那份有這一檔 → 多帶 cdays、c1（日期是它自己的）；沒有這一檔、那份還沒有 → 不帶，主力照給', JSON.stringify(r[1][0]) === '{"status":"ok","code":"9102","days":["2026-12-02","2026-12-03"],"d1":[-12,-4],"cdays":["2026-12-01","2026-12-02","2026-12-03"],"c1":[null,31,-8]}' && !('c1' in r[0][0]) && JSON.stringify(r2[0]) === '{"status":"ok","code":"9102","days":["2026-12-02","2026-12-03"],"d1":[-12,-4]}', { r: r[1][0], r2: r2[0] });
      } finally { globalThis.fetch = old; } }
  },
  '收集派發（家數）': async (br, n) => {
    // 2026-12-25 使用者：收集派發要用真的買賣家數差（免費的來源每晚存）。日線以上的個股用家數；沒有這一檔、分K 才用量價估
    const { context, page, errors } = await open(br, PC(1900, 940), '&tf=daily&kver=boll&compact=1', { chartSubpBoll: 'tower,kcT,fi' });
    const go = async (code, tf) => { await page.evaluate(([c, t]) => openStockChart(c, '測試' + c, t), [code, tf]); await page.waitForFunction(([c, t]) => currentChart.barsCode === c && currentChart.isRealBars && (currentChart.tfSel || currentChart.tf) === t && (!subpHas('ad') || (SUBP_BM[c] && SUBP_BM[c].st === 'ok')), [code, tf], { timeout: 20000 }); await page.waitForTimeout(400); };
    await go('9905', 'daily'); const h0 = bcHits['9905'] || 0; await pick(page, 0, 'ad'); await page.waitForFunction(() => { const x = SUBP_BM['9905']; return x && x.st === 'ok'; }, null, { timeout: 8000 }); await page.waitForTimeout(300);
    const get = () => page.evaluate(() => { const b = currentChart.bars, d = subpData('ad', b); return { v: d.v, line: d.line, real: !!d.real, n: b.length, day: b.map((x) => dailyBarDay(x)), bars: b.map((x) => ({ high: x.high, low: x.low, close: x.close, volume: x.volume })), code: currentChart.code, name: document.querySelector('.slot-on:not([hidden]) .subp-name').textContent, val: document.querySelector('.slot-on:not([hidden]) .subp-val').textContent }; });
    const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i] || (x !== null && b[i] !== null && b[i] !== undefined && Math.abs(x - b[i]) < 1e-6));
    const est = (B) => { let cum = 0; return B.map((b) => { const r = b.high - b.low, v = r > 0 ? ((b.close - b.low) - (b.high - b.close)) / r * b.volume : 0; cum += v; return [v, cum]; }); };
    let d = await get(); const e0 = est(d.bars);
    check(n + '：收集派發那份沒有這一檔 → 照舊用量價估（問一次、不當成沒有資料）', !d.real && same(d.v, e0.map((x) => x[0])) && same(d.line, e0.map((x) => x[1])) && bcHits['9905'] - h0 === 1 && d.code === '9905' && d.name === '收集派發' && d.val.includes('量價估算'), { real: d.real, hits: bcHits['9905'] - h0, val: d.val, code: d.code });
    await go('9906', 'daily'); d = await get();
    const M = new Map(BC_DAYS.map((x, i) => [x, BC_C1[i]])), eV = d.day.map((x) => (M.has(x) && M.get(x) !== null ? M.get(x) : null)); let sum = 0, on = false; const eL = eV.map((x) => { if (x !== null){ sum += x; on = true; } return on ? sum : null; }), N = d.n;
    check(n + '：有家數的那一檔 → 每天幾家照資料（對日期；剛好 0 是 0，沒有的那天、還沒公布的那天是空的）', d.real && JSON.stringify(d.v) === JSON.stringify(eV) && d.v[N - 1] === null && eV.filter((x) => x !== null).length === 29 && eV.includes(0), { got: d.v.slice(-8), exp: eV.slice(-8) });
    check(n + '：紫線＝從開始存那天累計（之前是空的；沒資料的那天照前一天）', JSON.stringify(d.line) === JSON.stringify(eL) && d.line[N - 32] === null && d.line[N - 1] === eL[N - 2], { got: d.line.slice(-6), exp: eL.slice(-6) });
    const lastV = eV[N - 2]; check(n + '：標籤旁寫「家數差 ±N 家　累計 …家」', d.val.includes('家數差') && d.val.includes((lastV > 0 ? '+' : '') + lastV) && /累計 [+\-−]?[\d,]+ 家/.test(d.val) && !d.val.includes('量價估算'), d.val);
    await go('9906', 'week'); d = await get();
    const wk = (x) => { const t = new Date(x + 'T00:00:00Z'); return new Date(t - ((t.getUTCDay() + 6) % 7) * 86400e3).toISOString().slice(0, 10); }, first = BC_DAYS[BC_C1.findIndex((x) => x !== null)], eW = d.day.map((x) => { if (x < first) return null; const a = BC_DAYS.map((q, i) => [q, BC_C1[i]]).filter((q) => wk(q[0]) === wk(x) && q[1] !== null); return a.length ? a.reduce((p, q) => p + q[1], 0) : null; });
    check(n + '：週線＝那一週每天的家數加起來；最早那一週不完整的不算', d.real && JSON.stringify(d.v) === JSON.stringify(eW) && eW.filter((x) => x !== null).length >= 5, { got: d.v.slice(-8), exp: eW.slice(-8) });
    await page.evaluate(() => switchTimeframe('m5')); await page.waitForFunction(() => subpMin() && currentChart.isRealBars, null, { timeout: 15000 }); await page.waitForTimeout(400); const h2 = bcHits['9906'], m = await page.evaluate(() => { const d = subpData('ad', currentChart.bars); return { real: !!d.real, some: d.v.some((x) => x) }; });
    check(n + '：分K 沒有家數：用量價估、也不去問', !m.real && m.some && bcHits['9906'] === h2 && h2 === 1, [m, bcHits]);
    check(n + '：選單的「收集派發」排在常用那一區、說明寫家數差', await page.evaluate(() => SUBP_TOP.includes('ad') && SUBP_ORDER.filter((k) => k === 'ad').length === 1 && /買賣家數差/.test(SUBP_GEN_TIP.ad || '')), null);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '選股頁的圖': async (br, n) => {
    // 2026-12-24 使用者：「選股頁的 K 線圖要記憶我最後開的附圖指標，再開新的股票就是相同的附圖」。選股頁左邊那張圖帶 lite=1，換股票走 openStockChart（跟 spkChartShow 一樣）
    const Q = '&tf=daily&kver=boll&compact=1&lite=1', { context, page, errors } = await open(br, PC(1000, 800), Q, { chartSubpBoll: 'tower,kcT,fi', watchKey: 'abcdef12', csyncOn: '1', csyncFor: 'abcdef12' });
    const LS = (p) => p.evaluate(() => ({ spk: localStorage.getItem('chartSubpPickBoll'), home: localStorage.getItem('chartSubpBoll'), min: localStorage.getItem('chartSubpBollM'), pend: [...CSYNC.pend].join() }));
    const settle = async (p, min) => { await p.waitForFunction((m) => currentChart.isRealBars && currentChart.bars.length > 100 && subpMin() === m && !!chartKitData(), min, { timeout: 15000 }); await p.waitForTimeout(400); await p.evaluate(() => { redrawAll(); }); await p.waitForTimeout(200); };
    const next = async (code) => { await page.evaluate((c) => { openStockChart(c, '測試' + c, 'daily'); }, code); await page.waitForFunction((c) => currentChart.code === c && currentChart.barsCode === c, code, { timeout: 15000 }); await settle(page, false); };
    const m5 = async () => { await page.evaluate(() => switchTimeframe('m5')); await settle(page, true); };
    let s = await slots(page), L = await LS(page);
    check(n + '：第一次照現在的那三格，安靜地存成自己的一串（不當成使用者改的、不送去同步）', s.kinds === 'tower,kcT,fi' && L.spk === 'tower,kcT,fi' && L.pend === '', { s: s.kinds, L });
    await pick(page, 0, 'lot'); s = await slots(page); L = await LS(page);
    check(n + '：換了一格 → 記在選股頁自己那一串，首頁 K 線圖那一串不動，會同步', s.kinds === 'lot,kcT,fi' && L.spk === 'lot,kcT,fi' && L.home === 'tower,kcT,fi' && L.pend.includes('chartSubpPickBoll'), { s: s.kinds, L });
    await next('9902'); const a1 = (await slots(page)).kinds; await next('9903'); const a2 = (await slots(page)).kinds;
    check(n + '：換兩檔股票，附圖都一樣', a1 === 'lot,kcT,fi' && a2 === a1, [a1, a2]);
    await m5(); const b0 = (await slots(page)).kinds, b0L = (await LS(page)).spk;
    check(n + '：切到 5 分：分K 沒有的那兩格原地換成別種、中間那格不動，記著的不變', /^(?!lot)\w+,kcT,(?!fi)\w+$/.test(b0) && b0L === 'lot,kcT,fi', [b0, b0L]);
    await pick(page, 1, 'dmi20'); await next('9904'); const c1 = (await slots(page)).kinds;
    check(n + '：在 5 分換了中間那格 → 換下一檔（回日線）還在，另外兩格是原來的', c1 === 'lot,dmi20,fi', c1);
    await m5(); await pick(page, 0, 'td'); await next('9905'); const c2 = (await slots(page)).kinds;
    check(n + '：在 5 分換掉頂替的那格 → 日線那格也換', c2 === 'td,dmi20,fi', c2);
    await m5(); await chipBtn(page, 2, '[data-subp-mv="-1"]').click(); await page.waitForTimeout(250); await next('9906'); const c3 = (await slots(page)).kinds;
    check(n + '：在 5 分把第三格往上移 → 日線順序跟著', c3 === 'td,fi,dmi20', c3);
    await m5(); await pick(page, 0, (await slots(page)).kinds.split(',')[1]); await next('9907'); const c4 = (await slots(page)).kinds;
    check(n + '：在 5 分把第一格換成別格那一種（兩格對調）→ 日線也對調', c4 === 'fi,td,dmi20', c4);
    await m5(); await act(page, 0, 'x'); await next('9908'); const c5 = (await slots(page)).kinds;
    check(n + '：在 5 分關掉一格 → 日線那格也關', c5 === 'td,dmi20', c5);
    await pick(page, 1, 'tr'); await page.evaluate(() => kitVerSwitch('rsi')); await page.waitForTimeout(500); await settle(page, false); const d1 = (await slots(page)).kinds;
    await page.evaluate(() => kitVerSwitch('boll')); await page.waitForTimeout(500); await settle(page, false); const d2 = (await slots(page)).kinds;
    check(n + '：換到 RSI 版是 RSI 那三格，換回布林版還是剛才那幾格', d1 === 'rsi1,rsi2,rsi3' && d2 === 'td,tr', [d1, d2]);
    // 日線放好幾種分K 沒有的：在 5 分動一格，別格不能跟著變，日線那一串也不能少
    const put = async (v) => { await page.evaluate((x) => { SUBP_ST[subpSpkKey()] = x.split(','); subpSave(x.split(',')); redrawAll(); }, v); await page.waitForTimeout(250); };
    await put('bm,fi,tr'); await m5(); const e0 = (await slots(page)).kinds.split(',');
    await chipBtn(page, 0, '[data-subp-mv="1"]').click(); await page.waitForTimeout(250); const e1 = (await slots(page)).kinds, e1L = (await LS(page)).spk;
    await act(page, 0, 'x'); const e2 = (await slots(page)).kinds, e2L = (await LS(page)).spk;
    await pick(page, 1, 'dmi50'); const e3 = (await slots(page)).kinds, e3L = (await LS(page)).spk;
    check(n + '：三格都是分K 沒有的，在 5 分按往下移、關掉、換一格，都只動到按的那一格', new Set(e0).size === 3 && e1 === [e0[1], e0[0], e0[2]].join() && e1L === 'fi,bm,tr' && e2 === [e0[0], e0[2]].join() && e2L === 'bm,tr' && e3 === e0[0] + ',dmi50' && e3L === 'bm,dmi50', { e0, e1, e1L, e2, e2L, e3, e3L });
    await next('9901'); await put('bm,stM,fi,stF,tr,stT'); await m5(); const g0 = (await slots(page)).kinds.split(','); await chipBtn(page, 1, '[data-subp-mv="-1"]').click(); await page.waitForTimeout(250); const g1L = (await LS(page)).spk;
    check(n + '：日線放滿六格，在 5 分移一下，六格都還在', new Set(g0).size === g0.length && g1L === 'stM,bm,fi,stF,tr,stT', [g0, g1L]);
    await next('9902'); await put('td,tr');
    const H = await openIn(context, '&tf=daily&kver=boll&compact=1'), h0 = (await slots(H.page)).kinds; await pick(H.page, 0, 'mg'); const h1 = (await slots(H.page)).kinds; await page.waitForTimeout(300); const k1 = (await slots(page)).kinds;
    await ready(page, Q); const k2 = (await slots(page)).kinds;
    check(n + '：首頁那邊的 K 線圖照自己的，在那邊換也不會動到選股頁；選股頁重開還是剛才那幾格', h0 === 'tower,kcT,fi' && h1 === 'mg,kcT,fi' && k1 === 'td,tr' && k2 === 'td,tr', [h0, h1, k1, k2]);
    await act(page, 0, 'x'); await act(page, 0, 'x'); await ready(page, Q); s = await slots(page);
    check(n + '：全部關掉也記著（重開是空的，有「＋ 副圖」）', s.kinds === '' && s.addBar, s);
    check(n + '：沒有程式錯誤', !errors.length && !H.errors.length, errors.concat(H.errors)); await context.close();
  },
  '手機、iPad 照舊': async (br, n) => {
    { // 週線：自營商那一欄手機照舊（原本就沒有整週加總，只有電腦的副圖格子才加）；外資、投信本來就有加
      const { defaultBrowserType, ...ip } = devices['iPhone 13'], { context, page, errors } = await open(br, ip, '&tf=week&kver=wen&compact=1&mobile=1', null, 40);
      const w = await page.evaluate(() => { const b = currentChart.bars[currentChart.bars.length - 2]; return { d: b.dealerNet, f: b.foreignNet }; }), days = DAILY.slice(-10, -5);
      check(n + ' 手機週線：自營商照舊是那一週第一天的值，外資是整週加總', w.d === days[0].dealerNet && w.f === days.reduce((x, b) => x + b.foreignNet, 0) && !errors.length, { w, days: days.map((b) => b.dealerNet), errors }); await context.close(); }
    { const { defaultBrowserType, ...ip } = devices['iPhone 13'], { context, page, errors } = await open(br, ip, '&tf=daily&kver=wen&compact=1&mobile=1', { chartSubpWen: 'fi,tr' });
      const r = await page.evaluate(() => ({ on: document.body.classList.contains('chart-slots'), chips: document.querySelectorAll('.subp-chip,.subp-gen,.subp-add,#subpPop,.slot-on').length, tower: !document.getElementById('kitTowerBlock').hidden, chip: !document.getElementById('kitChipBlock').hidden }));
      check(n + ' 手機：沒有副圖格子、沒有標籤，副圖照原本的（就算別台存了那一串也不看）', !r.on && r.chips === 0 && r.tower && r.chip && !errors.length, { r, errors }); await context.close(); }
    { const { defaultBrowserType, ...ip } = devices['iPad Pro 11 landscape'], { context, page, errors } = await open(br, ip, '&tf=daily&kver=wen&compact=1', { chartSubpWen: 'fi,tr' });
      const r = await page.evaluate(() => ({ on: document.body.classList.contains('chart-slots'), chips: document.querySelectorAll('.subp-chip,.subp-gen,.subp-add,#subpPop,.slot-on').length, tower: !document.getElementById('kitTowerBlock').hidden, chip: !document.getElementById('kitChipBlock').hidden }));
      check(n + ' iPad：沒有副圖格子、沒有標籤，副圖照原本的', !r.on && r.chips === 0 && r.tower && r.chip && !errors.length, { r, errors }); await context.close(); }
  },
};
(async () => {
  pageHtml = process.env.SUBP_HTML ? fs.readFileSync(process.env.SUBP_HTML, 'utf8') : await renderHome();
  const server = await startServer(), browser = await chromium.launch(), names = Object.keys(T).filter((k) => !process.env.ONLY || k.includes(process.env.ONLY));
  const work = names.slice(), lane = async () => { for (let k; (k = work.shift()); ){ try { await T[k](browser, k); } catch (e){ check(k + '（整段跑不完）', false, String((e && e.message) || e).split('\n')[0]); } } };
  await Promise.all([lane(), lane(), lane()]);
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log('\n' + (bad ? '❌ ' + bad + ' 項沒過' : '✅ 全部通過') + '（' + (results.length - bad) + '／' + results.length + '）');
  process.exit(bad ? 1 : 0);
})();
