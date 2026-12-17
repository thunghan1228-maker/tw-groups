// 走勢圖（K 線圖「月」後面的「走勢」＝XQ 商品盤勢）本機檢查（2026-12-16 使用者）。
// 不連線上：載入 src/index.js 那個 Worker 產生首頁，用本機小伺服器開「只有 K 線圖」那一頁（?embed=chart），
// 1 分K、5 分K、日K、證交所五檔報價（/api/quote-book）、指數／台指期 K 棒都回假資料；時鐘固定在 2026-12-16（三）10:30 台北盤中。
// 檢查（照計畫書 16 節 T1～T5）：
//   T0 頁面原始碼還是只用字串相加（沒有反引號、「${」只有原本那一個）
//   T1 桌面 K 線視窗：走勢鈕位置、開關、版面 tv-L、均價／內外盤算法、畫布字（±10%、時間刻度、最高最低）、洋紅色量、五檔、
//      明細（取樣在上＋每分鐘彙總在下＋「不是逐筆成交」）、K線圖分頁、收走勢不重新載入、換版本、請求次數（不能多問永豐回補）、其他分頁列的 .active
//   T2 看盤版面格子（compact，五個版本）網址 tf=trend 開機就是走勢圖（TDZ）、版本鈕看得到、tv-M；600×400 擠的格子
//   T3 手機個股頁 iframe（tv-S：明細｜K線圖｜報價）、橫的（tv-XS）、手機殼（週期選單有「走勢」、細產業指數沒有）
//   T4 加權指數（沒有五檔、沒有 ±10%、不問證交所報價）、台指期夜盤（15 18 21 0 3 5）
//   T5 國際指數、細產業指數：沒有走勢圖（鈕藏起來、跳提示、不會當掉）
// 跑法：node build/assemble.js && node scripts/trend_check.js      （要有 Playwright＋Chromium；Claude 雲端環境內建）
// 只跑其中幾段：SECT=1,4 node scripts/trend_check.js     要留截圖：SHOTS=/某個資料夾 node scripts/trend_check.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const SHOTS = process.env.SHOTS || '';
const SECT = String(process.env.SECT || '0,1,2,3,4,5,6,8,9').split(',').map((s) => s.trim());
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}

// ───────── 假資料 ─────────
const T0 = Date.UTC(2026, 11, 16, 1, 0);   // 2026-12-16 09:00 台北
const lcg = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// 1 分K（/api/bars1m 原始 JSON）：量是 5 的倍數，外盤（buy_volume）＝ 6 成、內盤（sell_volume）＝ 4 成 → 內 40.0%／外 60.0%；
// total_amount 是累計成交金額（元）＝ Σ收盤×量×1000 → 精確均價＝Σ(收×量)/Σ量；故意不給 total_volume
function bars1m(n, startMin, p0, seed){
  const out = [], rnd = lcg(seed);
  let cumAmt = 0, p = p0;
  for (let i = 0; i < n; i++){
    const o = p, c = Math.round((p + (rnd() - 0.45) * p * 0.006) * 2) / 2, h = Math.max(o, c) + 0.5, l = Math.min(o, c) - 0.5;
    const k = 10 + Math.floor(rnd() * 30), v = 5 * k;
    cumAmt += c * v * 1000;
    out.push({ ts: T0 + (startMin + i) * 60000, open: o, high: h, low: l, close: c, volume: v, buy_volume: 3 * k, sell_volume: 2 * k, total_amount: cumAmt });
    p = c;
  }
  return out;
}
// 5 分K（底下的 K 線用）：前四天整盤＋今天 09:00～10:25
function bars5m(p0, todayN){
  const out = [];
  let p = p0;
  for (let d = 4; d >= 0; d--){
    const day0 = T0 - d * 86400e3, n = d ? 54 : todayN;
    for (let i = 0; i < n; i++){ const c = Math.round((p + Math.sin(i / 5) * p * 0.003) * 2) / 2; out.push({ ts: day0 + i * 300000, open: p, high: Math.max(p, c) + 1, low: Math.min(p, c) - 1, close: c, volume: 500 + i * 3 }); p = c; }
  }
  return out;
}
// 日K：字串日期、最後一根 2026-12-15（收盤＝昨收、量＝昨量）
function daily(n, lastClose, lastVol){
  const out = [], day = new Date(Date.UTC(2026, 11, 15));
  let p = lastClose * 0.95;
  while (out.length < n){
    const wd = day.getUTCDay();
    if (wd !== 0 && wd !== 6){ out.unshift({ ts: day.toISOString().slice(0, 10), open: p, high: p * 1.01, low: p * 0.99, close: p * 1.002, volume: 30000 }); p -= lastClose * 0.0004; }
    day.setUTCDate(day.getUTCDate() - 1);
  }
  Object.assign(out[out.length - 1], { close: lastClose, volume: lastVol });
  return out;
}
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
// 個股：2330 從 09:00 開始（精確均價）；2317 從 09:05 才有（均價只能估）
const STK = {
  '2330': { name: '台積電', prev: 1000, lim: [1100, 900], b1: bars1m(91, 0, 1000, 11), b5: bars5m(990, 18), bd: daily(120, 1000, 31234) },
  '2317': { name: '鴻海', prev: 200, lim: [220, 180], b1: bars1m(86, 5, 200, 23), b5: bars5m(198, 18), bd: daily(120, 200, 45678) },
  '2303': { name: '聯電', prev: 50, lim: [55, 45], b1: [], b5: bars5m(50, 18), bd: daily(120, 50, 23456) },   // 1 分K 空的（半夜換日後、後端還沒有）
  // 2026-12-17：09:00、09:01 還沒成交（1 分K 先放量 0、開高低收＝昨收的空 K 棒），09:02 才開出 3600
  '2454': { name: '聯發科', prev: 3510, lim: [3860, 3160], b1: [0, 1].map((i) => ({ ts: T0 + i * 60000, open: 3510, high: 3510, low: 3510, close: 3510, volume: 0 })).concat(bars1m(60, 2, 3600, 41)), b5: bars5m(3500, 18), bd: daily(120, 3510, 13229) },
  '2408': { name: '南亞科', prev: 280, lim: [308, 252], b1: bars1m(91, 0, 280, 31), b5: bars5m(278, 18), bd: daily(120, 280, 65432), hp: true },   // T6：後端說歷史還在回補（history_ok＝false）→ K 線每 6 秒重抓
};
Object.values(STK).forEach((f) => {
  f.vwap = f.b1.length ? sum(f.b1, (b) => b.close * b.volume) / sum(f.b1, (b) => b.volume) : null;
  f.inV = sum(f.b1, (b) => b.sell_volume); f.outV = sum(f.b1, (b) => b.buy_volume);
  f.hi = f.b1.length ? Math.max(...f.b1.map((b) => b.high)) : f.prev * 1.01; f.lo = f.b1.length ? Math.min(...f.b1.map((b) => b.low)) : f.prev * 0.99;
  f.qn = 0; f.qVol = f.b1.length ? sum(f.b1, (b) => b.volume) : 1000;
});
const BID_V = [12, 24, 36, 48, 60], ASK_V = [10, 20, 30, 40, 50];   // 五檔量：合計 180／150
// 證交所五檔報價（Worker /api/quote-book 的格式）：每問一次時間 +5 秒、總量 +3～9 張（單量 3 張 → 兩次取樣中間還有別的成交）
function quote(code){
  const f = STK[code];
  if (!f) return { status: 'empty', code };
  f.qn++;
  const last = f.b1.length ? f.b1[f.b1.length - 1] : { close: f.prev }, sec = 10 * 3600 + 30 * 60 + 5 * f.qn;
  f.qVol += 3 + (f.qn * 5) % 7;
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60, p2 = (x) => String(x).padStart(2, '0');
  return { status: 'ok', code, name: f.name, market: 'tse', price: last.close, prevClose: f.prev, open: f.b1.length ? f.b1[0].open : f.prev, high: f.hi, low: f.lo,
    volume: f.qVol, tickVol: 3, time: p2(hh) + ':' + p2(mm) + ':' + p2(ss), date: '20261216', limitUp: f.lim[0], limitDown: f.lim[1],
    asks: ASK_V.map((v, k) => ({ p: last.close + 0.5 * (k + 1), v })), bids: BID_V.map((v, k) => ({ p: last.close - 0.5 * k, v })) };
}
const QB_MODE = {};
// 指數、期貨（/api/idx-bars/<id>?tf=1m|5m|1d，ts 毫秒、ref＝昨結）
function idxBars(t0, n, stepMin, p0, ref, seed, amp){
  const out = [], rnd = lcg(seed);
  let p = p0;
  for (let i = 0; i < n; i++){
    const c = Math.round(p + (rnd() - 0.5) * amp);
    out.push({ ts: t0 + i * stepMin * 60000, open: p, high: Math.max(p, c) + 2, low: Math.min(p, c) - 2, close: c, volume: 100 + Math.floor(rnd() * 400), ref });
    p = c;
  }
  return out;
}
const TXF_DAY0 = Date.UTC(2026, 11, 16, 0, 45), TXF_NIGHT0 = Date.UTC(2026, 11, 16, 7, 0);   // 日盤 08:45、夜盤 15:00（台北）
const IDX = {
  taiex: { m5: idxBars(T0, 18, 5, 23000, null, 5, 30), d1: daily(120, 23000, 5000) },   // 漲跌不到 1%：縱軸自動縮放，不會有 ±10%
  txf: { m1: idxBars(TXF_DAY0, 300, 1, 23050, 23000, 7, 8).concat(idxBars(TXF_NIGHT0, 420, 1, 23100, 23080, 9, 8)),
    m5: idxBars(TXF_DAY0, 60, 5, 23050, 23000, 7, 15).concat(idxBars(TXF_NIGHT0, 84, 5, 23100, 23080, 9, 15)), d1: daily(120, 23000, 90000) },
};
function idxPayload(id, tf){
  const x = IDX[id];
  if (x){ const b = tf === '1d' ? x.d1 : tf === '5m' ? x.m5 : (x.m1 || x.m5); return { status: 'ok', bars: b }; }
  // 其他（國際指數）：給一點 5 分K、日K，圖畫得出來就好
  return { status: 'ok', bars: tf === '1d' ? daily(120, 40000, 1000) : idxBars(Date.UTC(2026, 11, 15, 14, 30), 78, 5, 40000, null, 3, 20) };
}

// ───────── 本機小伺服器 ─────────
let pageHtml = '', base = '';
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost'), p = u.pathname;
    const j = (o) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
    if (p === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(pageHtml); return; }
    let m;
    if ((m = /^\/api\/bars1m\/(\w+)$/.exec(p)) && STK[m[1]]) return j({ status: 'ok', bars: STK[m[1]].b1 });
    if ((m = /^\/api\/bars\/(\w+)$/.exec(p)) && STK[m[1]]) return j({ status: 'ok', bars: STK[m[1]].b5 });
    if ((m = /^\/api\/bars5range\/(\w+)$/.exec(p)) && STK[m[1]]) return j({ status: 'ok', bars: STK[m[1]].b5, bootstrap: { history_ok: !STK[m[1]].hp } });
    if ((m = /^\/api\/bars1d\/(\w+)$/.exec(p)) && STK[m[1]]) return j({ status: 'ok', bars: STK[m[1]].bd });
    if (p === '/api/quote-book'){   // T8：QB_MODE[代號]＝'fail'（證交所擋住，Worker 回 502）或 { stale: 秒 }（Worker 回上一份）
      const c = String(u.searchParams.get('code') || '').toUpperCase(), md = QB_MODE[c];
      if (md === 'fail'){ res.writeHead(502, { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'no-store' }); res.end(JSON.stringify({ status: 'error', error: 'Error: TWSE API 回應錯誤: 520', tries: 3 })); return; }
      if (md && md.stale) return j(Object.assign(quote(c), { stale: true, age: md.stale, tries: 3 }));
      if (md && md.noPx) return j(Object.assign(quote(c), { price: null, tickVol: null }));   // T9：證交所不給成交價、單量（z、tv＝"-"），只有五檔跟總量
      return j(quote(c));
    }
    if ((m = /^\/api\/idx-bars\/(\w+)$/.exec(p))) return j(idxPayload(m[1], u.searchParams.get('tf')));
    if (p === '/api/ic-index-bars') return j({ status: 'ok', bars: daily(120, 1000, 100), members: [] });
    if (p.startsWith('/api/')) return j({});
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; resolve(server); }));
}

// ───────── 開頁面 ─────────
async function openPage(browser, o){
  const ctxOpt = Object.assign({ deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.device || {}, o.viewport ? { viewport: o.viewport } : {});
  delete ctxOpt.defaultBrowserType;
  const context = await browser.newContext(ctxOpt);
  const page = await context.newPage();
  const errors = [], reqs = {};
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 500)));
  page.on('request', (r) => { const url = r.url(); if (url.startsWith(base)){ const pn = new URL(url).pathname; reqs[pn] = (reqs[pn] || 0) + 1; } });
  await page.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
  // 走勢圖畫布上寫了哪些字、有沒有畫洋紅色的量（canvas 上的東西沒有別的辦法量）
  await page.addInitScript(() => {
    window.__tvTxt = new Set(); window.__tvMag = 0;
    const ft = CanvasRenderingContext2D.prototype.fillText, fr = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillText = function (t){ if (this.canvas && this.canvas.id === 'tvCanvas') window.__tvTxt.add(String(t)); return ft.apply(this, arguments); };
    CanvasRenderingContext2D.prototype.fillRect = function (){ if (this.canvas && this.canvas.id === 'tvCanvas' && String(this.fillStyle).toLowerCase() === '#ff00ff') window.__tvMag++; return fr.apply(this, arguments); };
  });
  await page.clock.install({ time: new Date(o.time || '2026-12-16T10:30:00+08:00') });
  await page.goto(base + o.url, { waitUntil: 'domcontentloaded' });
  return { context, page, errors, reqs };
}
// 時鐘往前走（計時器照跑），每一小步讓真的 fetch 有機會回來
async function spin(page, ms){ for (let t = 0; t < ms; t += 250){ await page.clock.runFor(250); await page.waitForTimeout(15); } }
async function spinUntil(page, fn, arg, maxMs){
  for (let t = 0; t < (maxMs || 20000); t += 250){
    const ok = await page.evaluate(fn, arg).catch(() => false);
    if (ok) return true;
    await spin(page, 250);
  }
  return false;
}
const q = (s) => encodeURIComponent(s);
async function shot(page, name){ if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); }
const bad = (reqs, keys) => keys.map((k) => [k, reqs[k] || 0]).filter((x) => x[1] > 0);
const cnt = (reqs, re) => Object.keys(reqs).filter((k) => re.test(k)).reduce((s, k) => s + reqs[k], 0);
const snap = (reqs) => Object.assign({}, reqs);
const diff = (a, b) => { const o = {}; Object.keys(b).forEach((k) => { const d = b[k] - (a[k] || 0); if (d) o[k] = d; }); return o; };
const NO_SINOPAC = ['/api/force-backfill', '/api/bars1mrange', '/api/bars5range', '/api/force1range', '/api/force5range'];

// ═════════ T0：頁面原始碼 ═════════
function t0(){
  const src = fs.readFileSync(path.join(__dirname, '..', 'build', 'client_body.html'), 'utf8');
  const bt = (src.match(/`/g) || []).length, dl = src.split('${').length - 1;
  check('T0 client_body.html 沒有反引號、「${」還是只有原本那一個', bt === 0 && dl === 1, { backticks: bt, dollarBrace: dl });
}

// ═════════ T1：桌面 K 線視窗（1280×800，2330 5 分K → 走勢） ═════════
async function t1(browser){
  const F = STK['2330'];
  const { context, page, errors, reqs } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&tf=m5' });
  try {
    const m5Ready = () => typeof currentChart === 'object' && currentChart.tf === 'm5' && Array.isArray(currentChart.bars) && currentChart.bars.length > 50 && !currentChart.loadingToken;
    check('T1 5 分K 先載入', await spinUntil(page, m5Ready, null, 25000), errors);
    // 1. 走勢鈕在「月」後面
    const pos = await page.evaluate(() => { const mo = document.querySelector('#chartTabs [data-tf="month"]'), t = document.getElementById('cmTvTab'); return { next: mo.nextElementSibling && mo.nextElementSibling.id, txt: t.textContent.trim(), hidden: t.hidden, rootDisp: getComputedStyle(document.getElementById('tvRoot')).display }; });
    check('T1-1 「月」後面就是「走勢」鈕，一開始走勢圖藏著', pos.next === 'cmTvTab' && pos.txt === '走勢' && !pos.hidden && pos.rootDisp === 'none', pos);
    // T1-10 準備：#chartTabs 外面另一排分頁的 .active（訊號中心那種）
    await page.evaluate(() => { const b = document.createElement('button'); b.className = 'chart-tab active'; b.id = '__outsideTab'; document.body.appendChild(b); });
    await page.click('#cmTvTab');
    await spin(page, 1500);
    const on = await page.evaluate(() => {
      const root = document.getElementById('tvRoot'), r = root.getBoundingClientRect(), L = root.querySelector('.tv-left').getBoundingClientRect(), R = root.querySelector('.tv-right').getBoundingClientRect();
      const pw = document.querySelector('#chartModalInner > .price-wrap');
      return { tvOn: document.body.classList.contains('tv-on'), w: Math.round(r.width), h: Math.round(r.height), kcHidden: document.getElementById('klineCanvas').offsetParent === null,
        pwHidden: !pw || pw.offsetParent === null || getComputedStyle(pw).display === 'none', tvAct: document.getElementById('cmTvTab').classList.contains('active'),
        tfAct: [...document.querySelectorAll('#chartTabs [data-tf].active')].map((b) => b.dataset.tf), tf: chartStateForParent().tf, under: currentChart.tf,
        lay: root.dataset.lay, cls: root.classList.contains('tv-L'), lw: L.width / r.width, rw: R.width / r.width, lbl: (document.getElementById('cmTfLbl') || {}).textContent };
    });
    check('T1-1 按「走勢」：body.tv-on、#tvRoot 寬 > 600、K 線畫布和價格列藏起來', on.tvOn && on.w > 600 && on.kcHidden && on.pwHidden, on);
    check('T1-1 只有「走勢」亮、chartStateForParent().tf＝trend（底下 K 線還是 5 分）', on.tvAct && on.tfAct.length === 0 && on.tf === 'trend' && on.under === 'm5', on);
    check('T1-1 版面 tv-L：左右各佔 45～55%', on.lay === 'tv-L' && on.cls && on.lw >= 0.45 && on.lw <= 0.55 && on.rw >= 0.45 && on.rw <= 0.55, on);
    // 2. 算法（tvDebug）
    const m = await page.evaluate(() => { const m = tvDebug(); return m && { n: m.bars.length, avgNow: m.avgNow, exactAvg: m.exactAvg, inV: m.inV, outV: m.outV, ref: m.ref, bHi: m.bHi, bLo: m.bLo, hiTxt: txN(m.bHi, m.dec), loTxt: txN(m.bLo, m.dec), yVol: m.yVol, est: m.est, estProj: m.estProj, vol: m.vol, fixed: m.scale.fixed, pct: m.scale.pct }; });
    check('T1-2 均價＝成交金額÷成交股數（精確，跟假資料的 VWAP 差 < 0.01）', m && m.n === 91 && m.exactAvg === true && Math.abs(m.avgNow - F.vwap) < 0.01, { m, vwap: F.vwap });
    check('T1-2 內盤量＝Σsell_volume、外盤量＝Σbuy_volume', m && m.inV === F.inV && m.outV === F.outV, { m, inV: F.inV, outV: F.outV });
    const io = await page.evaluate(() => document.getElementById('tvIo').textContent);
    check('T1-2 內外盤比例列寫「內 40.0%」「外 60.0%」', /內 40\.0%/.test(io) && /外 60\.0%/.test(io), io);
    check('T1-2 昨收＝證交所參考價、縱軸固定 ±10%、昨量＝日K 前一天、估計量是推算的', m && m.ref.v === F.prev && m.ref.src === '昨收' && m.fixed && m.pct === 10 && m.yVol === 31234 && m.estProj === true && m.est > m.vol, m);
    // 3. 畫布
    const cvs = await page.evaluate(() => ({ txt: [...window.__tvTxt], mag: window.__tvMag }));
    const need = ['+10.00%', '9', '10', '11', '12', '13', '13:30', m && m.hiTxt, m && m.loTxt];
    const miss = need.filter((t) => !cvs.txt.includes(t));
    const hasMinus = cvs.txt.includes('-10.00%') || cvs.txt.includes('−10.00%');
    check('T1-3 畫布字：±10.00%、9 10 11 12 13 13:30、最高最低價', !miss.length && hasMinus && m.bHi === F.hi && m.bLo === F.lo, { miss, hasMinus, bHi: m && m.bHi, hi: F.hi, bLo: m && m.bLo, lo: F.lo, txt: cvs.txt.slice(0, 50) });
    check('T1-3 量：至少一根洋紅色（#ff00ff）長條', cvs.mag >= 1, cvs.mag);
    // 4. 五檔
    const bk = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#tvBook tr.lv')].map((tr) => ({ bb: tr.querySelector('td.bb').textContent.trim(), bp: tr.querySelector('td.bp').textContent.trim(), ap: tr.querySelector('td.ap').textContent.trim(), ab: tr.querySelector('td.ab').textContent.trim() })),
      tot: (document.querySelector('#tvBook tr.tot') || {}).textContent || '' }));
    const sb = sum(BID_V, (v) => v), sa = sum(ASK_V, (v) => v);
    check('T1-4 五檔：買 5 檔、賣 5 檔都有價有量', bk.rows.length === 5 && bk.rows.every((r) => /\d/.test(r.bb) && /\d/.test(r.bp) && /\d/.test(r.ap) && /\d/.test(r.ab)), bk);
    check('T1-4 五檔：最後一列括號合計＝假資料加總（(' + sb + ')／(' + sa + ')）', bk.tot.indexOf('(' + sb + ')') >= 0 && bk.tot.indexOf('(' + sa + ')') >= 0, bk.tot);
    // 5. 明細（12 秒後）
    await spin(page, 12000);
    const dt = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#tvLow tbody tr')].map((tr) => ({ c: tr.className, t: tr.textContent, title: tr.title || '' }));
      return { rows, foot: (document.querySelector('#tvLow .foot') || {}).textContent || '', detOn: !!document.querySelector('#tvLowTabs [data-tv-low="detail"].on'), ticks: tvState.ticks.length };
    });
    const sepI = dt.rows.findIndex((r) => /以下每分鐘彙總/.test(r.t));
    const smpTop = sepI > 0 && dt.rows.slice(0, sepI).every((r) => /\bsmp\b/.test(r.c));
    const minBelow = sepI > 0 && dt.rows.slice(sepI + 1).length > 50 && dt.rows.slice(sepI + 1).every((r) => /\bmin\b/.test(r.c));
    check('T1-5 明細：上面至少 2 筆取樣、接著「以下每分鐘彙總」、下面是每分鐘的列', sepI >= 2 && smpTop && minBelow, { sepI, smpTop, minBelow, n: dt.rows.length, head: dt.rows.slice(0, sepI + 2) });
    const gaps = dt.rows.filter((r) => /\bgap\b/.test(r.c));
    check('T1-5 明細照實寫：頁尾「不是逐筆成交」、取樣中間有別的成交的列有說明', /不是逐筆成交/.test(dt.foot) && (!gaps.length || gaps.every((r) => /沒有逐筆/.test(r.title))), { foot: dt.foot, gaps: gaps.length, gap0: gaps[0] });
    check('T1-5 右下預設是「明細」分頁', dt.detOn, dt.detOn);
    await shot(page, 't1_desktop_trend');
    // 7. 按 5分 收走勢：同一個週期不重新載入
    const r7 = snap(reqs), tok0 = await page.evaluate(() => currentChart.requestToken);
    await page.evaluate(() => { currentChart.geom = null; });   // 看得出來有沒有重畫
    await page.click('#chartTabs [data-tf="m5"]');
    await spin(page, 500);
    const off = await page.evaluate(() => { const kc = document.getElementById('klineCanvas'); return { tvOn: document.body.classList.contains('tv-on'), m5: document.querySelector('#chartTabs [data-tf="m5"]').classList.contains('active'), tvAct: document.getElementById('cmTvTab').classList.contains('active'), kcW: kc.getBoundingClientRect().width, geom: !!currentChart.geom, tok: currentChart.requestToken, timer: tvState.timer, rootDisp: getComputedStyle(document.getElementById('tvRoot')).display }; });
    const d7 = diff(r7, reqs);
    check('T1-7 按「5分」：tv-on 拿掉、5分 亮、走勢圖藏起來、計時器停、K 線重畫（寬 > 0）', !off.tvOn && off.m5 && !off.tvAct && off.rootDisp === 'none' && !off.timer && off.kcW > 0 && off.geom, off);
    // 計畫書寫「500 毫秒內沒有新的 /api/bars/2330」；但同一份計畫的 tvKickUnderlying 收走勢圖時會補一次盤中即時更新（refreshLiveIntraday 抓一次 /api/bars）
    // → 這裡驗的是「沒有重新載入」：requestToken 沒變（沒跑 switchTimeframe）、歷史 K 線（bars5range）沒重抓、/api/bars 最多那一次即時更新
    check('T1-7 同一個週期不重新載入（requestToken 沒變、沒抓歷史、/api/bars 最多補一次即時）', off.tok === tok0 && (d7['/api/bars/2330'] || 0) <= 1 && !d7['/api/bars5range/2330'] && !d7['/api/bars1d/2330'], { tok0, tok: off.tok, d7 });
    // 10. 換別的週期（真的跑 switchTimeframe）：#chartTabs 外面的 .chart-tab.active 不能被洗掉
    await page.click('#chartTabs [data-tf="m15"]');
    await spinUntil(page, () => currentChart.tfSel === 'm15' && !currentChart.loadingToken, null, 15000);
    const sc = await page.evaluate(() => ({ outside: document.getElementById('__outsideTab').classList.contains('active'), m15: document.querySelector('#chartTabs [data-tf="m15"]').classList.contains('active'), act: [...document.querySelectorAll('#chartTabs .chart-tab.active')].map((b) => b.dataset.tf || b.id) }));
    check('T1-10 換週期只動 #chartTabs 的鈕，外面其他分頁列的 .active 留著（H2）', sc.outside && sc.m15 && sc.act.length === 1, sc);
    await page.click('#chartTabs [data-tf="m5"]');
    check('T1 回 5 分K', await spinUntil(page, m5Ready, null, 15000));
    await spin(page, 3000);   // 換週期後的背景抓取（日線、主力回補）先跑完
    // 9. 請求次數：從已經載入好的 5 分K 進走勢圖，盤中跑 60 秒
    const r9 = snap(reqs);
    await page.click('#cmTvTab');
    await spin(page, 60000);
    const d9 = diff(r9, reqs), live = await page.evaluate(() => tvLiveNow('2330') && tvOn());
    console.log('        （走勢圖開著盤中 60 秒的請求：' + JSON.stringify(d9) + '）');
    const qb = d9['/api/quote-book'] || 0, b1 = cnt(d9, /^\/api\/bars1m\//), bb = cnt(d9, /^\/api\/bars\//), sp = bad(d9, NO_SINOPAC);
    check('T1-9 盤中 60 秒：證交所報價 ≤ 13 次（約 5 秒一次）', live && qb >= 10 && qb <= 13, { live, d9 });
    check('T1-9 盤中 60 秒：1 分K ≤ 4 次、底下 5 分K（/api/bars/）0 次（暫停）', b1 >= 2 && b1 <= 4 && bb === 0, d9);
    check('T1-9 沒有永豐回補類請求（force-backfill／bars1mrange／bars5range／force1range／force5range）', sp.length === 0, d9);
    // 8. 走勢圖開著換版本：照樣是走勢圖，版本鈕寫新的版本；蔡老師版也維持黑底（Q1）
    const v0 = await page.evaluate(() => kitVerKey()), target = v0 === 'v1' ? 'wen' : 'v1', names = { v1: 'K線第一版', wen: '蔡老師版' };
    const vbVis = await page.evaluate(() => { const b = document.querySelector('#maLegend .kit-ver-btn'); return !!b && b.offsetParent !== null && getComputedStyle(b).visibility === 'visible'; });
    if (vbVis){
      await page.click('#maLegend .kit-ver-btn');
      await spin(page, 250);
      const item = page.locator('#xqCtxMenu button', { hasText: names[target] }).first();
      await item.click();
      await spinUntil(page, () => !currentChart.loadingToken, null, 15000);
      await spin(page, 1500);
    }
    const v8 = await page.evaluate(() => { const b = document.querySelector('#maLegend .kit-ver-btn'), c = document.getElementById('tvCanvas'), px = c.getContext('2d').getImageData(2, 2, 1, 1).data;
      return { tvOn: document.body.classList.contains('tv-on'), ver: kitVerKey(), btn: b ? b.textContent : '', btnVis: !!b && getComputedStyle(b).visibility === 'visible', rootVis: document.getElementById('tvRoot').offsetParent !== null, px: [px[0], px[1], px[2]], wen: document.body.classList.contains('kit-wen') }; });
    check('T1-8 走勢圖開著換版本（' + v0 + ' → ' + target + '）：還是走勢圖、版本鈕寫新版本名', vbVis && v8.tvOn && v8.rootVis && v8.ver === target && v8.btn.indexOf(names[target]) >= 0, Object.assign({ vbVis }, v8));
    check('T1-8 走勢圖照 XQ 一直是黑底（蔡老師版也是）', v8.px[0] === 0 && v8.px[1] === 0 && v8.px[2] === 0, v8);
    // 6. K線圖分頁 → 迷你日K → 點一下看日 K
    await page.click('#tvLowTabs [data-tv-low="k"]');
    await spin(page, 500);
    const k6 = await page.evaluate(() => ({ svg: !!document.querySelector('#tvLow svg'), ls: localStorage.getItem('tvLowTab'), on: !!document.querySelector('#tvLowTabs [data-tv-low="k"].on'), mk: !!document.querySelector('#tvLow .tv-mk') }));
    check('T1-6 「K線圖」分頁：迷你日K（svg）、記住在 localStorage.tvLowTab＝k', k6.svg && k6.mk && k6.ls === 'k' && k6.on, k6);
    await page.click('#tvLow .tv-mk');
    await spinUntil(page, () => currentChart.tf === 'daily' && !currentChart.loadingToken, null, 15000);
    const d6 = await page.evaluate(() => ({ tvOn: document.body.classList.contains('tv-on'), tf: chartStateForParent().tf }));
    check('T1-6 點迷你日K：收走勢圖、看日線（chartStateForParent().tf＝daily）', !d6.tvOn && d6.tf === 'daily', d6);
    try { await page.evaluate(() => localStorage.setItem('tvLowTab', 'detail')); } catch (_){}
    // 2b. 第二份假資料：1 分K 從 09:05 才有 → 均價只能估（標「均價(估)」）
    await page.evaluate(() => openStockChart('2317', '鴻海', 'trend'));
    const ok2 = await spinUntil(page, () => tvOn() && tvState.code === '2317' && tvDebug() && tvDebug().bars.length === 86, null, 15000);
    const m2 = await page.evaluate(() => { const m = tvDebug(); return m && { code: m.code, n: m.bars.length, exactAvg: m.exactAvg, avgNow: m.avgNow, quote: document.getElementById('tvQuote').textContent, under: currentChart.tf }; });
    check('T1-2 1 分K 從 09:05 才有：exactAvg＝false、報價寫「均價(估)」', ok2 && m2 && m2.exactAvg === false && m2.avgNow > 0 && m2.quote.indexOf('均價(估)') >= 0, m2);
    // 1 分K 空的（半夜換日後、或後端還沒有）：沒有均價就不寫「(估)」，下面那行照實寫還沒有資料
    await page.evaluate(() => openStockChart('2303', '聯電', 'trend'));
    const ok3 = await spinUntil(page, () => tvOn() && tvState.code === '2303' && tvDebug() && tvDebug().code === '2303' && tvState.raw !== null && !!tvDebug().qSame, null, 15000);
    const m3 = await page.evaluate(() => { const m = tvDebug(); return m && { n: m.bars.length, avgNow: m.avgNow, quote: document.getElementById('tvQuote').textContent, note: document.getElementById('tvNote').textContent, price: m.price }; });
    check('T1 1 分K 空的：報價寫「均價 —」不寫「(估)」、下面寫還沒有資料', ok3 && m3 && m3.n === 0 && m3.avgNow === null && m3.quote.indexOf('均價—') >= 0 && m3.quote.indexOf('均價(估)') < 0 && /還沒有資料/.test(m3.note), m3);
    check('T1-11 沒有 pageerror', errors.length === 0, errors);
  } finally { await context.close(); }
}

// ═════════ T2：看盤版面格子（compact）網址 tf=trend 直接開機 ═════════
async function t2(browser){
  const cases = [['v1', 700, 460], ['wen', 700, 460], ['rsi', 700, 460], ['boll', 700, 460], ['all', 700, 460], ['v1', 600, 400], ['wen', 600, 400]];
  for (const [v, vw, vh] of cases){
    const tag = 'T2 格子 ' + v + ' ' + vw + '×' + vh;
    const { context, page, errors } = await openPage(browser, { viewport: { width: vw, height: vh }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&compact=1&kver=' + v + '&tf=trend' });
    try {
      const ok = await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && !!document.getElementById('tvRoot').dataset.lay && tvDebug() && tvDebug().bars.length > 0, null, 15000);
      await spin(page, 1500);
      const s = await page.evaluate(() => {
        const root = document.getElementById('tvRoot'), r = root.getBoundingClientRect(), t = document.getElementById('cmTvTab'), mo = document.querySelector('#chartTabs [data-tf="month"]');
        const tr = t.getBoundingClientRect(), mr = mo.getBoundingClientRect(), vb = document.querySelector('#maLegend .kit-ver-btn');
        const others = [...document.querySelectorAll('#maLegend > *')].filter((x) => !x.classList.contains('kit-ver-btn'));
        return { tvOn: document.body.classList.contains('tv-on'), vis: root.offsetParent !== null && r.width > 250 && r.height > 150, size: [Math.round(r.width), Math.round(r.height)], lay: root.dataset.lay,
          after: getComputedStyle(t, '::after').content, next: mo.nextElementSibling && mo.nextElementSibling.id, tvL: Math.round(tr.left), moL: Math.round(mr.left), tvT: Math.round(tr.top), moT: Math.round(mr.top), tvW: Math.round(tr.width),
          ver: vb ? { vis: getComputedStyle(vb).visibility, w: Math.round(vb.getBoundingClientRect().width) } : null, othersHidden: others.every((x) => getComputedStyle(x).visibility === 'hidden'), nOthers: others.length,
          tight: document.body.classList.contains('chart-tight'), kver: kitVerKey(), under: currentChart.tf, tf: chartStateForParent().tf };
      });
      check(tag + '：開機就是走勢圖、#tvRoot 看得到（沒有被 compact 藏掉）', ok && s.tvOn && s.vis && s.tf === 'trend' && s.kver === v, s);
      check(tag + '：「走勢」在「月」後面（::after「走勢」）', s.next === 'cmTvTab' && s.after === '"走勢"' && s.tvW > 0 && (s.tvL > s.moL || s.tvT > s.moT), s);
      check(tag + '：版本鈕看得到、均線說明其他東西藏起來（保留寬度）', !!s.ver && s.ver.vis === 'visible' && s.ver.w > 0 && s.othersHidden, s);
      if (vw === 700) check(tag + '：版面 tv-M', s.lay === 'tv-M', s);
      else check(tag + '：擠的格子（chart-tight）版面 ' + s.lay, s.tight && /^tv-(M|S|XS)$/.test(s.lay), s);
      check(tag + '：沒有 pageerror（開機 TDZ）', errors.length === 0, errors);
      if (v === 'wen' || v === 'v1') await shot(page, 't2_' + v + '_' + vw);
    } finally { await context.close(); }
  }
}

// ═════════ T3：手機 ═════════
async function t3(browser){
  // 手機個股頁裡的 iframe（直的）：tv-S，下面分頁「明細｜K線圖｜報價」
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 390, height: 700 }, device: { isMobile: true, hasTouch: true }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&compact=1&mobile=1&tf=mtrend' });
    try {
      const ok = await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && !!document.getElementById('tvRoot').dataset.lay && tvDebug() && tvDebug().bars.length > 0, null, 15000);
      await spin(page, 1500);
      const s = await page.evaluate(() => {
        const root = document.getElementById('tvRoot'), ht = document.querySelector('.cm-head-tabs');
        return { lay: root.dataset.lay, size: [root.clientWidth, root.clientHeight], headHidden: !ht || ht.offsetParent === null || getComputedStyle(ht).display === 'none',
          tabs: [...document.querySelectorAll('#tvLowTabs [data-tv-low]')].filter((b) => b.offsetParent !== null).map((b) => b.textContent.trim()), tf: chartStateForParent().tf };
      });
      check('T3 手機 iframe 390×700（tf=mtrend）：開機走勢圖、版面 tv-S', ok && s.lay === 'tv-S' && s.tf === 'trend', s);
      // 順序照計畫書 M2 的標記（跟 XQ 下面「K線圖｜明細」一樣），手機直的多一個「報價」
      check('T3 手機 iframe：上面的週期列藏起來、下面分頁 K線圖｜明細｜報價', s.headHidden && s.tabs.join('|') === 'K線圖|明細|報價', s);
      await page.click('#tvLowTabs [data-tv-low="quote"]');
      await spin(page, 300);
      const qv = await page.evaluate(() => { const el = document.getElementById('tvQuote'); return { vis: el.offsetParent !== null && el.getBoundingClientRect().height > 20, n: el.querySelectorAll(':scope > span').length, ls: localStorage.getItem('tvLowTabS') }; });
      check('T3 手機 iframe：按「報價」看得到 #tvQuote（記在 tvLowTabS）', qv.vis && qv.n === 36 && qv.ls === 'quote', qv);
      await shot(page, 't3_phone_quote');
      check('T3 手機 iframe：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // 手機橫的（手機殼會在 iframe 的 body 加 chart-land）：只有走勢圖
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 844, height: 390 }, device: { isMobile: true, hasTouch: true }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&compact=1&mobile=1&tf=mtrend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && !!document.getElementById('tvRoot').dataset.lay, null, 15000);
      await page.evaluate(() => { document.body.classList.add('chart-land'); redrawAll(); });
      await spin(page, 500);
      const s = await page.evaluate(() => ({ lay: document.getElementById('tvRoot').dataset.lay, right: (() => { const r = document.querySelector('#tvRoot .tv-right'); return r ? getComputedStyle(r).display : 'none'; })() }));
      check('T3 手機橫的 844×390（chart-land）：版面 tv-XS（只有走勢圖）', s.lay === 'tv-XS' && s.right === 'none', s);
      check('T3 手機橫的：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // 手機殼（首頁，iPhone 13）：週期選單有「走勢」、細產業指數沒有
  {
    const { context, page, errors } = await openPage(browser, { device: devices['iPhone 13'], url: '/' });
    try {
      const built = await spinUntil(page, () => typeof mShell !== 'undefined' && mShell.on && mShell.built, null, 25000);
      const s = built ? await page.evaluate(() => {
        const out = { periods: M_PERIODS.some((x) => x[0] === 'mtrend') };
        mShell.stock = { code: '2330', name: '台積電', tf: 'm5', tab: 'chart' };   // 只換個股頁的狀態看選單（不載入 iframe）
        mPerSheet(true); out.stk = !!document.querySelector('#msPerSheet [data-mtf="mtrend"]'); mPerSheet(false);
        mShell.stock = { code: 'ICX_node_D100', name: '細產業', tf: 'daily', tab: 'chart' };
        mPerSheet(true); out.icx = !!document.querySelector('#msPerSheet [data-mtf="mtrend"]'); mPerSheet(false);
        return out;
      }).catch((e) => ({ err: String(e) })) : null;
      check('T3 手機殼：M_PERIODS 有 mtrend、2330 的週期選單有「走勢」、細產業指數沒有', !!s && s.periods && s.stk && !s.icx, { built, s });
      check('T3 手機殼：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
}

// ═════════ T4：指數、期貨 ═════════
async function t4(browser){
  {
    const { context, page, errors, reqs } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=IDX_TAIEX&name=' + q('加權指數') + '&tf=trend' });
    try {
      const ok = await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length === 18, null, 15000);
      await spin(page, 6000);
      const s = await page.evaluate(() => { const m = tvDebug(); return { book: document.getElementById('tvBook').textContent, txt: [...window.__tvTxt], step: m.sess.step, ref: m.ref, avg: m.avgLine, pct: m.scale.pct, foot: (document.querySelector('#tvLow .foot') || {}).textContent || '' }; });
      check('T4 加權指數 tf=trend：走勢圖用 5 分K（18 根）、昨收＝日K 前一天', ok && s.step === 5 && s.ref.v === 23000, s);
      check('T4 加權指數：五檔寫「指數／期貨沒有五檔」', /指數／期貨沒有五檔/.test(s.book), s.book);
      check('T4 加權指數：縱軸自動縮放（沒有 ±10.00%）、沒有均價線', !s.txt.includes('+10.00%') && !s.txt.includes('-10.00%') && s.avg === null && s.pct < 10, { pct: s.pct, txt: s.txt.slice(0, 40) });
      check('T4 加權指數：明細頁尾照實寫「沒有證交所五檔與逐筆」', /沒有證交所五檔與逐筆/.test(s.foot), s.foot);
      check('T4 加權指數：沒有問 /api/quote-book', !reqs['/api/quote-book'], reqs);
      // 2026-12-17 使用者：開盤價線（第一根 K 棒的開盤價，暗紅色橫線一直到收盤），大版面右邊寫「開盤 x」
      const op = await page.evaluate(() => { const m = tvDebug(); return { open: m.open, first: m.bars[0] && m.bars[0].open, lbl: [...window.__tvTxt].filter((t) => /^開盤價 /.test(t)) }; });
      check('T4 開盤價線：開盤＝第一根 K 棒的開盤價、右邊寫「開盤價 x」', op.open > 0 && op.open === Number(op.first) && op.lbl.length > 0, op);
      // 2026-12-17 使用者：游標停在還沒開到的時段（右邊空白）滾輪放大，不能放大成一片空白；要看得到最新那一點、寫「放大中・雙擊還原」
      const g = await page.evaluate(() => { const r = document.getElementById('tvCanvas').getBoundingClientRect(); return { x: r.left + tvState.g.R - 6, y: r.top + tvState.g.T + tvState.g.H / 2 }; });
      await page.mouse.move(g.x, g.y);
      for (let k = 0; k < 6; k++){ await page.mouse.wheel(0, -100); await spin(page, 250); }
      const zz = await page.evaluate(() => ({ z: tvState.zoom, last: tvLastSlot(tvDebug()), n: tvDebug().sess.n, hint: window.__tvTxt.has('放大中・雙擊還原') }));
      check('T4 滾輪在右邊空白處放大：放大了、最新那一點在畫面裡、有寫「放大中・雙擊還原」', !!zz.z && zz.z.b - zz.z.a < zz.n && zz.z.a <= zz.last && zz.last <= zz.z.b && zz.hint, zz);
      check('T4 滾輪在右邊空白處放大：最新那一點靠右、前面的走勢（從開盤）也看得到', !!zz.z && zz.z.a === 0 && zz.last >= zz.z.a + (zz.z.b - zz.z.a) * 0.6, zz);
      await page.mouse.dblclick(g.x, g.y); await spin(page, 500);
      check('T4 雙擊：回整盤', await page.evaluate(() => tvState.zoom === null), await page.evaluate(() => tvState.zoom));
      await shot(page, 't4_taiex');
      check('T4 加權指數：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {
    const { context, page, errors, reqs } = await openPage(browser, { viewport: { width: 1280, height: 800 }, time: '2026-12-16T22:00:00+08:00', url: '/?embed=chart&code=IDX_TXF&name=' + q('台指期近月') + '&tf=trend' });
    try {
      const ok = await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0, null, 15000);
      await spin(page, 1500);
      const s = await page.evaluate(() => { const m = tvDebug(); return { n: m.bars.length, night: !!(tvState.sel && tvState.sel.night), sessS: m.sess.s, ref: m.ref, txt: [...window.__tvTxt], head: document.getElementById('tvHead').textContent, unit: m.unit }; });
      const need = ['15', '18', '21', '0', '3', '5'], miss = need.filter((t) => !s.txt.includes(t));
      check('T4 台指期 22:00：畫夜盤（420 根、從 15:00 開始、昨結）', ok && s.night && s.n === 420 && s.sessS === 900 && s.ref.src === '昨結' && s.ref.v === 23080, s);
      check('T4 台指期夜盤：時間刻度 15 18 21 0 3 5', !miss.length, { miss, txt: s.txt.slice(0, 40) });
      check('T4 台指期：單位「口」、沒有問 /api/quote-book', s.unit === '口' && /口/.test(s.head) && !reqs['/api/quote-book'], { head: s.head, reqs });
      await shot(page, 't4_txf_night');
      check('T4 台指期：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {   // 2026-12-17 使用者（開盤價線不對）：開頭量 0 的空 K 棒（昨收）不算，開盤價＝第一根有成交的開盤價
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2454&name=' + q('聯發科') + '&tf=trend' });
    try {
      const ok = await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length === 60, null, 15000);
      await spin(page, 1500);
      const s = await page.evaluate(() => { const m = tvDebug(); return { open: m.open, b0: m.bars[0] && [m.bars[0].open, m.bars[0].volume], lo: m.bLo, hi: m.bHi, sao: m.startsAtOpen, exact: m.exactAvg, quoteOpen: [...document.querySelectorAll('#tvQuote td, #tvQuote span, #tvQuote div')].map((e) => e.textContent).join('|').slice(0, 400), lbl: [...window.__tvTxt].filter((t) => /^開盤價 /.test(t)) }; });
      check('T4 2454 09:02 才開出：開盤價 3600（不是昨收 3510 的空 K 棒）、最低不是 3510、右邊寫「開盤價 3,600」', ok && s.open === 3600 && s.b0[1] > 0 && s.lo > 3510 && s.lbl.includes('開盤價 3,600'), s);
      check('T4 2454：空 K 棒拿掉了還是算從開盤就有（均價照樣用成交金額算）', s.sao === true && s.exact === true, s);
      check('T4 2454：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
}

// ═════════ T5：沒有走勢圖的代號 ═════════
async function t5(browser){
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=IDX_DJI&name=' + q('道瓊工業') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof currentChart === 'object' && Array.isArray(currentChart.bars) && currentChart.bars.length > 0 && !currentChart.loadingToken, null, 15000);
      const s = await page.evaluate(() => ({ tvOn: document.body.classList.contains('tv-on'), hidden: document.getElementById('cmTvTab').hidden, toast: (document.getElementById('toastBox') || {}).textContent || '', tf: currentChart.tf, st: chartStateForParent().tf }));
      check('T5 道瓊 tf=trend：沒有走勢圖、走勢鈕藏起來、跳提示、改看 K 線', !s.tvOn && s.hidden && /沒有走勢圖/.test(s.toast) && s.st !== 'trend' && !!s.tf, s);
      check('T5 道瓊：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=ICX_node_D100&name=' + q('細產業') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof currentChart === 'object' && Array.isArray(currentChart.bars) && currentChart.bars.length > 0 && !currentChart.loadingToken, null, 15000);
      const a = await page.evaluate(() => ({ tvOn: document.body.classList.contains('tv-on'), hidden: document.getElementById('cmTvTab').hidden, tf: currentChart.tf }));
      check('T5 細產業指數 tf=trend：沒有走勢圖、走勢鈕藏起來、看日線', !a.tvOn && a.hidden && a.tf === 'daily', a);
      // 直接要走勢（switchTimeframe('trend')）：H1 要在細產業指數那條之前，'trend' 不能送進 TF_CONFIG
      const b = await page.evaluate(async () => { const el = document.getElementById('toastBox'); if (el) el.textContent = ''; let err = ''; try { await switchTimeframe('trend'); } catch (e){ err = String(e); } return { err, tvOn: tvOn(), tf: currentChart.tf, toast: (document.getElementById('toastBox') || {}).textContent || '' }; });
      await spin(page, 500);
      check('T5 細產業指數 switchTimeframe(trend)：跳提示、照樣日線、不會當掉', !b.err && !b.tvOn && b.tf === 'daily' && /沒有走勢圖/.test(b.toast), b);
      check('T5 細產業指數：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
}

// ═════════ T6：檢查後補修（2026-12-16 兩份檢查報告：程式碼檢查＋真資料檢查） ═════════
async function t6(browser){
  const m5Ready = () => typeof currentChart === 'object' && currentChart.tf === 'm5' && Array.isArray(currentChart.bars) && currentChart.bars.length > 50 && !currentChart.loadingToken;
  const n = (d, re) => Object.keys(d).filter((k) => re.test(k)).reduce((s, k) => s + d[k], 0);
  // 6a 桌面：週期鈕一排放得下「走勢」；走勢圖開著時底下 K 線的歷史重抓（永豐回補）暫停、開高低收那一排收起來；回 K 線後接著抓
  {
    const { context, page, errors, reqs } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2408&name=' + q('南亞科') + '&tf=m5' });
    try {
      const ok = await spinUntil(page, m5Ready, null, 25000);
      const row = await page.evaluate(() => { const a = document.querySelector('#chartTabs [data-tf="month"]').getBoundingClientRect(), b = document.getElementById('cmTvTab').getBoundingClientRect(); return { mo: Math.round(a.top), tv: Math.round(b.top), gap: Math.round(b.left - a.right) }; });
      check('T6 1280 寬：「走勢」跟「月」同一排（標題列不會多換一行把 K 線往下擠）', ok && row.mo === row.tv && row.gap >= 0 && row.gap < 20, row);
      await page.evaluate(() => { const b = document.getElementById('chartInfoBar'); if (b && !b.textContent) b.textContent = '開 1 高 2 低 3 收 4'; });
      await page.click('#cmTvTab');
      await spin(page, 500);
      const s0 = snap(reqs);
      await spin(page, 30000);
      const d = diff(s0, snap(reqs));
      const hid = await page.evaluate(() => ({ info: getComputedStyle(document.getElementById('chartInfoBar')).display, badge: getComputedStyle(document.getElementById('cmDataBadge')).display, on: tvOn() }));
      check('T6 走勢圖開著 30 秒：底下 K 線不重抓歷史（bars5range／force5range／force-backfill 都 0）', hid.on && n(d, /^\/api\/(bars5range|force5range|force-backfill)/) === 0, d);
      check('T6 走勢圖開著：K 線那排開高低收、示範資料標籤收起來', hid.info === 'none' && hid.badge === 'none', hid);
      await page.click('#chartTabs [data-tf="m5"]');
      const s1 = snap(reqs);
      await spin(page, 13000);
      const d1 = diff(s1, snap(reqs));
      const back = await page.evaluate(() => ({ info: getComputedStyle(document.getElementById('chartInfoBar')).display, on: tvOn() }));
      check('T6 回 5 分K：歷史重抓接著跑（bars5range ≥ 1）、開高低收那排回來', !back.on && n(d1, /^\/api\/bars5range\/2408/) >= 1 && back.info !== 'none', { d1, back });
      check('T6 桌面：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // 6b 看盤版面格子開機就是走勢圖：底下 K 線載入要排的主力回補（force-backfill）擱著，回 K 線才排
  {
    const { context, page, errors, reqs } = await openPage(browser, { viewport: { width: 700, height: 460 }, url: '/?embed=chart&code=2408&name=' + q('南亞科') + '&compact=1&kver=v1&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && typeof currentChart === 'object' && Array.isArray(currentChart.bars) && currentChart.bars.length > 50 && !currentChart.loadingToken, null, 25000);
      await spin(page, 20000);
      const d = snap(reqs), pend = await page.evaluate(() => !!tvState.bfPend);
      check('T6 格子 tf=trend 開機 20 秒：force-backfill 0、bars5range 只有開機那一次', n(d, /^\/api\/force-backfill/) === 0 && n(d, /^\/api\/bars5range/) <= 1 && pend, { d, pend });
      const s1 = snap(reqs);
      await page.evaluate(() => chartGoTf('m5'));
      await spin(page, 2000);
      const d1 = diff(s1, snap(reqs));
      check('T6 格子回 5 分K：擱著的主力回補這時才排（force-backfill ≥ 1）', n(d1, /^\/api\/force-backfill\/2408/) >= 1, d1);
      check('T6 格子：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // 6c 半夜（週六 01:00）1 分K 空的：用底下已經載好的 5 分K 補畫最後一盤（照實寫）；收盤後拿到空的不一直重問
  {
    const { context, page, errors, reqs } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2303&name=' + q('聯電') + '&tf=m5', time: '2026-12-19T01:00:00+08:00' });
    try {
      const ok = await spinUntil(page, m5Ready, null, 25000);
      await page.click('#cmTvTab');
      await spinUntil(page, () => tvOn() && tvState.raw !== null && tvDebug() && tvDebug().bars.length > 0, null, 10000);
      await spin(page, 1000);
      const m = await page.evaluate(() => { const m = tvDebug(); const sep = document.querySelector('#tvLow tr.sep'); return m && { fb: m.fb, n: m.bars.length, step: m.sess.step, date: m.date, avg: m.avgNow, note: document.getElementById('tvNote').textContent, quote: document.getElementById('tvQuote').textContent, io: document.getElementById('tvIo').title, sep: sep ? sep.textContent : '', foot: (document.querySelector('#tvLow .foot') || {}).textContent }; });
      check('T6 半夜 1 分K 空的：用底下 5 分K 補畫 12/16 那一盤（18 根、寫「補畫」、均價(估)）', ok && m && m.fb && m.n === 18 && m.step === 5 && m.date === '2026-12-16' && m.avg > 0 && /5 分K 補畫/.test(m.note) && m.quote.indexOf('均價(估)') >= 0, m);
      check('T6 補畫的：內外盤說明照實寫、明細寫「每 5 分鐘彙總」、頁尾還是「不是逐筆成交」', m && /補畫/.test(m.io) && !/這一檔沒有/.test(m.io) && /每 5 分鐘彙總/.test(m.sep) && /不是逐筆成交/.test(m.foot), m);
      const s0 = snap(reqs);
      await spin(page, 90000);
      const d = diff(s0, snap(reqs));
      check('T6 收盤後 1 分K 空的：90 秒內不再問 /api/bars1m', n(d, /^\/api\/bars1m\//) === 0, d);
      check('T6 半夜：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // 6d 期貨：微型台指夜盤 15:00 開（股期才 17:25）；台指期借首頁台指期那格的報價接最新價；指數走勢圖回報給殼的價位是走勢圖的
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=IDX_TXF&name=' + q('台指期近月') + '&tf=trend', time: '2026-12-16T22:00:00+08:00' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length === 420, null, 15000);
      const r = await page.evaluate(() => {
        const mk = (startUtcMin, k) => { const o = []; for (let i = 0; i < k; i++) o.push({ ts: Date.UTC(2026, 11, 16, 0, 0) + (startUtcMin + i) * 60000, open: 1, high: 1, low: 1, close: 1 }); return o; };
        const out = { tmf: tvPickSession('IDX_TMF', mk(7 * 60, 300)).sess.s, cdf: tvPickSession('IDX_CDF', mk(9 * 60 + 25, 200)).sess.s, txf: tvPickSession('IDX_TXF', mk(7 * 60, 300)).sess.s };
        const last = tvDebug().pts[tvDebug().pts.length - 1][1], px = last + 7;
        TXF.d = { status: 'ok', price: px, change: 7, pct: 0.03, date: '2026-12-16', time: '22:00:30', session: 'night', volume: 1 }; TXF.at = Date.now();
        tvRender();
        const m = tvDebug(), cs = chartStateForParent();
        Object.assign(out, { px: px, price: m.price, time: m.time, tail: m.tail && m.tail[1], csClose: cs.close, csTf: cs.tf });
        TXF.d = { status: 'ok', price: px + 50, change: 7, pct: 0.03, date: '2026-12-16', time: '13:44:00', session: 'day', volume: 1 }; TXF.at = Date.now();   // 別盤的報價：不能接
        tvRender();
        out.stale = tvDebug().price;
        const keep = tvState.sel.bars; tvState.sel.bars = keep.slice(0, 300);   // 1 分K 停在 19:59（2 小時前）：期貨正在交易 → 照實寫這一盤還沒進來
        tvRender(); out.note = document.getElementById('tvNote').textContent;
        tvState.sel.bars = keep; tvRender(); out.note2 = document.getElementById('tvNote').textContent;
        return out;
      });
      check('T6 微型台指（IDX_TMF）夜盤 15:00 開、股期（IDX_CDF）17:25、台指期 15:00', r.tmf === 900 && r.cdf === 1045 && r.txf === 900, r);
      check('T6 台指期：首頁那格的報價（同一盤、比較新）接成現價、時間、最後一點', r.price === r.px && r.time === '22:00:30' && r.tail === r.px, r);
      check('T6 台指期：別盤的報價不接', r.stale !== r.px + 50, r);
      check('T6 台指期：1 分K 停在 10 分鐘以前（盤中）照實寫「這一盤的 1 分K 還沒進來」，跟得上就不寫', /1 分K 還沒進來/.test(r.note) && !/還沒進來/.test(r.note2), r);
      check('T6 走勢圖開著時 chartStateForParent 回報走勢圖的價位（殼的指數價位區不會停住）', r.csTf === 'trend' && r.csClose === r.px, r);
      check('T6 期貨：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // 6e 手機殼：迷你日K 叫殼換到日線（殼的週期列跟著亮）；圖自己收了走勢圖再按「走勢」照樣打開；按返回（iframe 藏起來）走勢圖不再抓
  {
    const { context, page, errors, reqs } = await openPage(browser, { device: devices['iPhone 13'], url: '/' });
    try {
      const built = await spinUntil(page, () => typeof mShell !== 'undefined' && mShell.on && mShell.built, null, 25000);
      await page.evaluate(() => mOpenStock('2330', '台積電', 'mtrend'));
      const fw = () => document.getElementById('msFrame').contentWindow;
      const inT = await spinUntil(page, () => { try { const w = document.getElementById('msFrame').contentWindow; return w.tvOn && w.tvOn() && !!w.tvState.daily; } catch (_){ return false; } }, null, 25000);
      await page.evaluate(() => document.getElementById('msFrame').contentDocument.querySelector('[data-tv-low="k"]').click());
      await spin(page, 800);
      await page.evaluate(() => { const mk = document.getElementById('msFrame').contentDocument.querySelector('[data-tv-mk]'); if (mk) mk.click(); });
      await spin(page, 3000);
      const a = await page.evaluate(() => { const w = document.getElementById('msFrame').contentWindow; return { tv: w.tvOn(), tf: w.chartStateForParent().tf, shell: mShell.stock.tf, on: [...document.querySelectorAll('#msPer .ms-pb.on')].map((b) => b.textContent) }; });
      check('T6 手機殼：點迷你日K → 殼換到日線（週期列亮「日」）', built && inT && !a.tv && a.tf === 'daily' && a.shell === 'daily' && a.on.join() === '日', a);
      await page.evaluate(() => document.getElementById('msFrame').contentWindow.chartGoTf('trend'));   // 圖自己開回走勢圖、再自己收掉（殼不知道）
      await spin(page, 1500);
      await page.evaluate(() => { mStockTf('mtrend'); });
      await spin(page, 1500);
      await page.evaluate(() => document.getElementById('msFrame').contentWindow.chartGoTf('m5'));
      await spin(page, 1500);
      await page.evaluate(() => { mStockTf('mtrend'); });
      await spin(page, 2000);
      const b = await page.evaluate(() => ({ tv: document.getElementById('msFrame').contentWindow.tvOn(), shell: mShell.stock.tf }));
      check('T6 手機殼：圖自己收了走勢圖、殼還記著「走勢」，再按「走勢」照樣打開', b.tv && b.shell === 'mtrend', b);
      await page.evaluate(() => mStockAct('back'));
      await spin(page, 1000);
      const s0 = snap(reqs);
      await spin(page, 30000);
      const d = diff(s0, snap(reqs));
      const st = await page.evaluate(() => { const w = document.getElementById('msFrame').contentWindow; return { tv: w.tvOn(), w: w.document.getElementById('tvRoot').clientWidth }; });
      check('T6 手機殼按返回（iframe 藏起來）：30 秒內走勢圖不再問證交所報價、1 分K', n(d, /^\/api\/(quote-book|bars1m\/)/) === 0, { d, st });
      check('T6 手機殼：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
}

// ═════════ T8：證交所五檔問不到（2026-12-17 使用者：2355 五檔整片「—」；證交所盤中常擋，Worker 回 502 或回上一份） ═════════
async function t8(browser){
  const bookNow = () => { const rows = [...document.querySelectorAll('#tvBook tr.lv')]; return { n: rows.filter((tr) => /\d/.test(tr.querySelector('td.bp').textContent)).length, txt: document.getElementById('tvBook').textContent }; };
  {   // 先抓到，之後一直擋：五檔留著、標幾秒前
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&tf=trend' });
    try {
      const got = await spinUntil(page, () => { const b = document.getElementById('tvBook'); return !!b && [...b.querySelectorAll('td.bp')].some((td) => /\d/.test(td.textContent)); }, null, 20000);
      check('T8 2330 走勢圖：先抓到五檔', got, await page.evaluate(bookNow));
      QB_MODE['2330'] = 'fail';
      await spin(page, 40000);
      const a = await page.evaluate(bookNow);
      check('T8 證交所擋 40 秒：五檔照樣顯示上一份（不是一片「—」）', a.n === 5, a);
      check('T8 證交所擋 40 秒：五檔下面標「幾秒前的五檔」', /\d+ 秒前的五檔/.test(a.txt), a.txt);
      QB_MODE['2330'] = null;
      await spin(page, 12000);
      const b = await page.evaluate(bookNow);
      check('T8 證交所恢復：五檔換新的、「秒前」拿掉', b.n === 5 && !/秒前/.test(b.txt), b.txt);
      check('T8 2330：沒有 pageerror', errors.length === 0, errors);
    } finally { QB_MODE['2330'] = null; await context.close(); }
  }
  {   // 一開始就問不到：照實寫，不是只有一片「—」
    QB_MODE['2317'] = 'fail';
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2317&name=' + q('鴻海') + '&tf=trend' });
    try {
      await spinUntil(page, () => !!document.getElementById('tvBook') && document.getElementById('tvBook').textContent.length > 0 && typeof tvDebug === 'function' && !!tvDebug(), null, 20000);
      await spin(page, 8000);
      const a = await page.evaluate(bookNow);
      check('T8 2317 一開始就被擋：五檔寫「暫時抓不到…自動重試中」', a.n === 0 && /暫時抓不到/.test(a.txt) && /自動重試/.test(a.txt), a.txt);
      check('T8 2317：沒有 pageerror', errors.length === 0, errors);
    } finally { QB_MODE['2317'] = null; await context.close(); }
  }
  {   // Worker 回上一份（stale，30 秒前）：五檔照樣畫、標 30 秒前
    QB_MODE['2408'] = { stale: 30 };
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2408&name=' + q('南亞科') + '&tf=trend' });
    try {
      const got = await spinUntil(page, () => { const b = document.getElementById('tvBook'); return !!b && [...b.querySelectorAll('td.bp')].some((td) => /\d/.test(td.textContent)); }, null, 20000);
      const a = await page.evaluate(bookNow);
      check('T8 Worker 回 30 秒前那份：五檔照樣畫、標「3x 秒前的五檔」', got && a.n === 5 && /3\d 秒前的五檔/.test(a.txt), a.txt);
      check('T8 2408：沒有 pageerror', errors.length === 0, errors);
    } finally { QB_MODE['2408'] = null; await context.close(); }
  }
  {   // 看盤版面左上「報價五檔」：這次沒抓到就用最近一次抓到的五檔（標幾秒前）；完全沒有就照實寫
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, url: '/' });
    try {
      await spinUntil(page, () => typeof openXqBoard === 'function' && typeof qbookLast === 'function', null, 20000);
      QB_MODE['2330'] = 'fail';
      await page.evaluate(() => { localStorage.removeItem('xqBoardCfg'); openXqBoard({ code: '2330', name: '台積電' }); xqb.qtab = 'book';
        const now = Date.now(); qbookCache['2330'] = { at: now, okAt: now - 30000, p: null, d: { status: 'ok', code: '2330', name: '台積電', price: 1000, prevClose: 990, _at: now - 30000,
          bids: [1, 2, 3, 4, 5].map((k) => ({ p: 1000 - k, v: 10 * k })), asks: [1, 2, 3, 4, 5].map((k) => ({ p: 1000 + k, v: 11 * k })) } }; });
      await page.evaluate(() => xqbRenderQuote());
      await spin(page, 1500);
      const a = await page.evaluate(() => ({ rows: document.querySelectorAll('#xqbQuote table.xqb-book tr').length, txt: document.getElementById('xqbQuote').textContent }));
      check('T8 看盤版面報價五檔：證交所擋住時照樣列上一份五檔、標「幾秒前」', a.rows === 6 && /五檔是 3\d 秒前的/.test(a.txt), { rows: a.rows, txt: a.txt.slice(0, 300) });
      await page.evaluate(() => { delete qbookCache['2330']; xqbRenderQuote(); });
      await spin(page, 1500);
      const b = await page.evaluate(() => ({ rows: document.querySelectorAll('#xqbQuote table.xqb-book tr').length, txt: document.getElementById('xqbQuote').textContent }));
      check('T8 看盤版面報價五檔：完全沒有時寫「證交所即時報價暫時抓不到…自動重試中」', b.rows === 0 && /暫時抓不到/.test(b.txt), { rows: b.rows, txt: b.txt.slice(0, 300) });
      check('T8 看盤版面：沒有 pageerror', errors.length === 0, errors);
    } finally { QB_MODE['2330'] = null; await context.close(); }
  }
}

// ═════════ T9：滑鼠說明框浮動放空白處；證交所沒給成交價時明細照樣記（2026-12-17） ═════════
async function t9(browser){
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvDebug === 'function' && tvDebug() && tvDebug().pts.length > 50 && tvState.g, null, 20000);
      const g = await page.evaluate(() => { const r = document.getElementById('tvCanvas').getBoundingClientRect(); return { ox: r.left, oy: r.top, L: tvState.g.L, R: tvState.g.R, T: tvState.g.T, H: tvState.g.H }; });
      const res = [];
      for (const [fx, fy] of [[0.15, 0.2], [0.3, 0.5], [0.5, 0.85], [0.7, 0.3], [0.85, 0.6], [0.95, 0.1], [0.05, 0.95]]){
        const cx = g.L + (g.R - g.L) * fx, cy = g.T + g.H * fy;
        await page.mouse.move(g.ox + cx, g.oy + cy); await spin(page, 250);
        const d = await page.evaluate(() => { const t = document.getElementById('tvTip'); return { dbg: tvState.tipDbg, hidden: t.hidden, left: t.offsetLeft, top: t.offsetTop, w: t.offsetWidth, h: t.offsetHeight, txt: t.textContent }; });
        res.push({ fx, fy, cx: Math.round(cx), cy: Math.round(cy), d });
      }
      const bad = res.filter((r) => { const d = r.d, b = d.dbg; if (d.hidden || !b || b.fallback) return true;
        const inside = d.left >= g.L && d.left + d.w <= g.R + 1 && d.top >= g.T - 2 && d.top + d.h <= g.T + g.H + 2;
        const coversCursor = r.cx >= d.left - 2 && r.cx <= d.left + d.w + 2 && r.cy >= d.top - 2 && r.cy <= d.top + d.h + 2;
        const dx = r.cx < d.left ? d.left - r.cx : r.cx > d.left + d.w ? r.cx - d.left - d.w : 0, dy = r.cy < d.top ? d.top - r.cy : r.cy > d.top + d.h ? r.cy - d.top - d.h : 0;
        return !inside || coversCursor || Math.hypot(dx, dy) > 160 || b.hits > 2; });
      check('T9 滑鼠說明框：跟著游標、在價格區裡、不蓋游標、離游標近、幾乎不蓋到黃線／均價線（7 個位置）', bad.length === 0, bad.length ? bad : res.map((r) => [r.fx, r.fy, r.d.left, r.d.top, r.d.dbg && r.d.dbg.hits]));
      const tops = new Set(res.map((r) => r.d.top));
      check('T9 滑鼠說明框：不是固定在同一個地方（上下會跟著游標換）', tops.size >= 3, [...tops]);
      check('T9 滑鼠說明框：內容照舊（時間、價、均、量）', res.every((r) => /價/.test(r.d.txt)) && res.some((r) => /均/.test(r.d.txt) && /量/.test(r.d.txt)), res.map((r) => r.d.txt).slice(0, 3));
      await shot(page, 't9_tip');
      await page.mouse.move(g.ox + 2, g.oy + 2); await spin(page, 250);
      check('T9 滑鼠移出走勢圖：說明框收起來', await page.evaluate(() => document.getElementById('tvTip').hidden), null);
      check('T9 2330：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {   // 小格子（看盤版面 2×2 的一格）：放得下就浮動、放不下照舊左上角，不會出錯
    const { context, page, errors } = await openPage(browser, { viewport: { width: 560, height: 380 }, url: '/?embed=chart&code=2317&name=' + q('鴻海') + '&tf=trend&compact=1' });
    try {
      await spinUntil(page, () => typeof tvDebug === 'function' && tvDebug() && tvDebug().pts.length > 30 && tvState.g, null, 20000);
      const g = await page.evaluate(() => { const r = document.getElementById('tvCanvas').getBoundingClientRect(); return { ox: r.left, oy: r.top, L: tvState.g.L, R: tvState.g.R, T: tvState.g.T, H: tvState.g.H }; });
      await page.mouse.move(g.ox + (g.L + g.R) / 2, g.oy + g.T + g.H / 2); await spin(page, 250);
      const d = await page.evaluate(() => { const t = document.getElementById('tvTip'); return { dbg: tvState.tipDbg, hidden: t.hidden, left: t.offsetLeft, w: t.offsetWidth, cw: t.parentElement.clientWidth }; });
      check('T9 小格子：說明框顯示、沒有超出圖', !d.hidden && !!d.dbg && d.left >= 0 && d.left + d.w <= d.cw + 1, d);
      check('T9 小格子：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {   // 證交所不給成交價、單量：明細照樣一筆一筆記（價標「估」、單量＝跟上一筆的總量差、標「計」）
    QB_MODE['2330'] = { noPx: true };
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvDebug === 'function' && tvDebug() && tvDebug().pts.length > 50, null, 20000);
      await spin(page, 25000);
      const a = await page.evaluate(() => { const m = tvDebug(); return { n: m.ticks.length, t: m.ticks.slice(0, 3), price: m.price, rows: [...document.querySelectorAll('#tvLow tr.smp')].slice(0, 3).map((tr) => tr.textContent), titles: [...document.querySelectorAll('#tvLow tr.smp')].slice(0, 2).map((tr) => tr.title) }; });
      check('T9 證交所沒給成交價：明細照樣有記（≥3 筆）、價＝走勢圖最新價、標估', a.n >= 3 && a.t.every((x) => x.est && x.px === a.price) && a.rows.every((r) => /估/.test(r)), a);
      check('T9 證交所沒給單量：單量＝跟上一筆的總量差、標計（第一筆沒有前一筆＝—）', a.t.slice(0, a.t.length - 1).every((x, i) => x.sum && x.v === x.tot - a.t[i + 1].tot) && /計/.test(a.rows[0]), a.t);
      check('T9 估的那幾筆：滑鼠移上去有說明（證交所這次沒給…）', a.titles.every((x) => /證交所這次沒給/.test(x)), a.titles);
      check('T9 證交所沒給成交價：沒有 pageerror', errors.length === 0, errors);
    } finally { QB_MODE['2330'] = null; await context.close(); }
  }
}

(async () => {
  if (SECT.includes('0')) t0();
  pageHtml = await renderHome();
  const server = await startServer();
  const browser = await chromium.launch();
  try {
    if (SECT.includes('1')) await t1(browser);
    if (SECT.includes('2')) await t2(browser);
    if (SECT.includes('3')) await t3(browser);
    if (SECT.includes('4')) await t4(browser);
    if (SECT.includes('5')) await t5(browser);
    if (SECT.includes('6')) await t6(browser);
    if (SECT.includes('8')) await t8(browser);
    if (SECT.includes('9')) await t9(browser);
  } catch (e){ check('執行過程沒有例外', false, String((e && e.stack) || e)); }
  await browser.close(); server.close();
  const fail = results.filter((r) => !r.ok).length;
  console.log(fail ? '有 ' + fail + ' 項失敗（共 ' + results.length + ' 項）' : '全部通過（' + results.length + ' 項）');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
