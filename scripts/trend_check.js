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
//   T5 細產業指數：沒有走勢圖（鈕藏起來、跳提示、不會當掉）；國際指數 2027-01-01 起都有（數字、時段的檢查在 trend_world_check.js，SOXX、台積電 ADR 見 T16）
//   T7（2026-12-17）右下「K線圖」分頁的小 K 線：1分／5分／日、均線 6 條（開關、期數、顏色）、均線值（日／5分／1分／台指期，跟測試自己算的比）、畫布（K 棒、均線顏色、刻度）、
//      記住設定（重開、跨裝置同步寫進來）、只在選了那個週期才抓一次歷史（60 秒不重抓、換來換去不重抓、抓不到 30 秒才再試）、不碰 /api/bars/、即時多一根跟著變、
//      13:30 收盤撮合併進 13:25、大圖、加權（沒有 1分）、台指期、格子 tv-M、手機 iPhone 13（面板在畫面裡、沒有橫向捲動、手指點、橫過來 tv-XS）
//   T10（2026-12-17）期貨的內外盤（估）：台指期 1 分K 沒有逐筆（期交所沒給）→ 用 1 分K 推估（bulk volume classification），畫面全標「(估)」；
//       跟測試自己另一套算法（erf 泰勒級數、手排的 K 棒）比；夜盤跨午夜、日夜盤分開算、量 0／平盤／第一根、不到 10 根、不到 30 根標「樣本少」、極端比例（外／內盤只剩幾 %）手機不跑出列外、個股真的內外盤沒變、個股沒有真的不估、指數沒有
//   T12（2026-12-18 使用者）走勢圖左右拖拉分隔線：右欄（報價／五檔／小 K 線）拉寬縮窄、上下限、存比例（重開還在、別的格子改了跟著變、壞值忽略）、雙擊還原、
//       ⚙均線面板跟著右欄、tv-L／tv-M 才有（tv-S 上下疊沒有）
//   T13（2026-12-18 使用者）期貨 15 分K 的天燈對 XQ 台指期 12/17 15 分截圖：23 顆燈、3 次翻轉、紅線 5 根、首次天燈 152／192／222；股票／60 分／5 分對照組
//   T14（2026-12-21 使用者）小 K 線的一目均衡表：預設（9／26／52／位移 26、全開）、五條線的值跟測試自己算的比、上面那行、畫布（五條線顏色＋雲帶底色）、
//       ⚙設定 7 列（期數、位移、顏色、開關、總開關、不合法的值改回）、各週期各記各的、改布林／均線不會把一目洗掉、還原預設、舊設定／壞值、縮放（離很遠的雲帶不壓扁 K 棒）、1500 根×480 期不卡不變
//   T15（2026-12-21 使用者）小 K 線每一條線的粗細（均線 6 條、布林上下軌／中軌、一目五條線）：預設＝原本的粗細（畫布實際用的 lineWidth）、⚙粗細下拉、
//       改了馬上畫＋只存目前週期（自己的鑰匙 chartTvMkW）、舊版頁面存 chartTvMk／chartTvMkIch 不會洗掉粗細、同步不整頁重開、壞值改回預設、還原預設、
//       存的長度 < 同步上限、版面（電腦 1440×900／1024×768、手機 390×844、窄格子 tv-M）沒有橫向捲動／切掉、滑鼠移來移去那幾列不會一下換行一下不換
//   T17（2026-12-23 使用者）小 K 線 1 分、5 分的 VWAP（黃色粗虛線）：值跟測試自己算的比、每一盤從頭算（台指期夜盤跨午夜不歸零）、日K 沒有、離很遠不壓扁 K 棒
// 跑法：node build/assemble.js && node scripts/trend_check.js      （要有 Playwright＋Chromium；Claude 雲端環境內建）
// 只跑其中幾段：SECT=1,4 node scripts/trend_check.js     要留截圖：SHOTS=/某個資料夾 node scripts/trend_check.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium, webkit, devices } = require('playwright');   // ENGINE=webkit：用 Safari 核心跑（只有 GitHub 的 mobile-check.yml 有裝，MODE=local）
const { renderHome } = require('./page_syntax_check.js');

const SHOTS = process.env.SHOTS || '';
const SECT = String(process.env.SECT || '0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17').split(',').map((s) => s.trim());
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
  // T7（2026-12-17 小 K 線）：日K 260 根（Worker 的上限）＋長的 600 根（?long=1）；1 分K 歷史（/api/bars1mrange）＝前一天整盤＋今天前 30 根；更早的 5 分K（Yahoo /api/bars5ext）
  '3034': { name: '聯詠', prev: 1500, lim: [1650, 1350], b1: bars1m(91, 0, 1500, 41), b5: bars5m(1490, 18), bd: daily(260, 1500, 12345), bdL: daily(600, 1500, 12345),
    b1h: bars1m(265, -1440, 1490, 43).concat(bars1m(91, 0, 1500, 41).slice(0, 30)), b5x: bars5m(1450, 54).map((b) => Object.assign({}, b, { ts: b.ts - 7 * 86400e3 })) },
  // T9b（2026-12-17 使用者：凌群走勢圖黃線 12:00 以後才有）：後端 1 分K 第一根 10:00 才有（那時才開始記）；Yahoo 5 分K 有 09:00～09:55（09:00 那根量 0、開盤價 204）
  '2603': { name: '長榮', prev: 200, lim: [220, 180], b1: bars1m(31, 60, 205, 61), b5: bars5m(198, 18), bd: daily(120, 200, 50000),
    b5x: Array.from({ length: 12 }, (_, i) => ({ ts: T0 + i * 300000, open: i ? 203 + (i - 1) * 0.5 : 204, high: 206 + i * 0.5, low: 202 + i * 0.25, close: 203 + i * 0.5, volume: i ? 100 + i * 10 : 0 })) },
  '2317': { name: '鴻海', prev: 200, lim: [220, 180], b1: bars1m(86, 5, 200, 23), b5: bars5m(198, 18), bd: daily(120, 200, 1234567) },   // 昨量七位數：小 K 線右邊那一欄要寫得下量的最大值（T7）
  '2303': { name: '聯電', prev: 50, lim: [55, 45], b1: [], b5: bars5m(50, 18), bd: daily(120, 50, 23456) },   // 1 分K 空的（半夜換日後、後端還沒有）
  // 2026-12-17：09:00、09:01 還沒成交（1 分K 先放量 0、開高低收＝昨收的空 K 棒），09:02 才開出 3600
  '2454': { name: '聯發科', prev: 3510, lim: [3860, 3160], b1: [0, 1].map((i) => ({ ts: T0 + i * 60000, open: 3510, high: 3510, low: 3510, close: 3510, volume: 0 })).concat(bars1m(60, 2, 3600, 41)), b5: bars5m(3500, 18), bd: daily(120, 3510, 13229) },
  '2408': { name: '南亞科', prev: 280, lim: [308, 252], b1: bars1m(91, 0, 280, 31), b5: bars5m(278, 18), bd: daily(120, 280, 65432), hp: true },   // T6：後端說歷史還在回補（history_ok＝false）→ K 線每 6 秒重抓
  // T10：個股的 1 分K 沒有 buy_volume／sell_volume（後端沒追蹤這一檔）→ 不能拿期貨那套去估，照舊寫「無內外盤資料」
  '2882': { name: '國泰金', prev: 60, lim: [66, 54], b1: bars1m(91, 0, 60, 51).map((b) => { const o = Object.assign({}, b); delete o.buy_volume; delete o.sell_volume; return o; }), b5: bars5m(59, 18), bd: daily(120, 60, 123456) },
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
// T7（2026-12-17 修正）：測試中途改假後端的行為——IDX_D1X[id]＝日K 多一根（今天那根的快照）；M1R[code]＝/api/bars1mrange 的狀況
//   { fail: true }＝回 HTTP 500；{ pend: k }＝前 k 次只給今天的＋history_ok=false（後端回補中）；每次問都記在 qs（網址的 ?…）
const IDX_D1X = {}, M1R = {};
function idxPayload(id, tf){
  const x = IDX[id];
  if (x){ const b = tf === '1d' ? x.d1.concat(IDX_D1X[id] ? [IDX_D1X[id]] : []) : tf === '5m' ? x.m5 : (x.m1 || x.m5); return { status: 'ok', bars: b }; }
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
    if ((m = /^\/api\/bars1d\/(\w+)$/.exec(p)) && STK[m[1]]) return j({ status: 'ok', bars: u.searchParams.get('long') === '1' && STK[m[1]].bdL ? STK[m[1]].bdL : STK[m[1]].bd });
    if ((m = /^\/api\/bars1mrange\/(\w+)$/.exec(p)) && M1R[m[1]]){
      const o = M1R[m[1]]; o.qs = o.qs || []; o.qs.push(u.search);
      if (o.fail){ res.writeHead(500, { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'no-store' }); res.end('{"status":"error"}'); return; }
      if (o.pend && o.qs.length <= o.pend) return j({ status: 'ok', bars: (STK[m[1]].b1h || []).filter((b) => b.ts >= T0), bootstrap: { history_ok: false } });
    }
    if ((m = /^\/api\/bars1mrange\/(\w+)$/.exec(p)) && STK[m[1]] && STK[m[1]].b1h) return j({ status: 'ok', bars: STK[m[1]].b1h, bootstrap: { history_ok: true } });
    if ((m = /^\/api\/bars5ext\/(\w+)$/.exec(p)) && STK[m[1]] && STK[m[1]].b5x) return j({ status: 'ok', bars: STK[m[1]].b5x });
    if (p === '/api/quote-book'){   // T8：QB_MODE[代號]＝'fail'（證交所擋住，Worker 回 502）或 { stale: 秒 }（Worker 回上一份）
      const c = String(u.searchParams.get('code') || '').toUpperCase(), md = QB_MODE[c];
      if (md === 'fail'){ res.writeHead(502, { 'content-type': 'application/json; charset=UTF-8', 'cache-control': 'no-store' }); res.end(JSON.stringify({ status: 'error', error: 'Error: TWSE API 回應錯誤: 520', tries: 3 })); return; }
      if (md && md.stale) return j(Object.assign(quote(c), { stale: true, age: md.stale, tries: 3 }));
      if (md && md.noPx) return j(Object.assign(quote(c), { price: null, tickVol: null }));   // T9：證交所不給成交價、單量（z、tv＝"-"），只有五檔跟總量
      return j(quote(c));
    }
    if ((m = /^\/api\/idx-bars\/(\w+)$/.exec(p))) return j(idxPayload(m[1], u.searchParams.get('tf')));
    if (p === '/api/ic-index-bars') return j({ status: 'ok', bars: daily(120, 1000, 100), members: [] });
    if (/^\/api\/force5range\//.test(p)) return j({ status: 'ok', bars: [] });   // 走勢圖下面的副圖：後端存好的主力（這裡當成沒存）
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
  await page.addInitScript(mkInit);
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
// T7：右下小 K 線畫布（#tvMkCv）上畫了什麼——填色（底色、K 棒、量）、線色（均線）、字（刻度）；畫布上的東西沒有別的辦法量
function mkInit(){
  window.__mk = { fill: {}, stroke: {}, txt: [] };
  const P = CanvasRenderingContext2D.prototype, fr = P.fillRect, sk = P.stroke, ft = P.fillText;
  const mine = (c) => !!(c && c.canvas && c.canvas.id === 'tvMkCv');
  P.fillRect = function (){ if (mine(this)){ const k = String(this.fillStyle).toLowerCase(); window.__mk.fill[k] = (window.__mk.fill[k] || 0) + 1; } return fr.apply(this, arguments); };
  P.stroke = function (){
    if (mine(this)){
      const k = String(this.strokeStyle).toLowerCase(); window.__mk.stroke[k] = (window.__mk.stroke[k] || 0) + 1;
      // 2026-12-21（T15 線的粗細）：每一種線色畫的時候用的粗細、虛線格子（「1.2」「1.4|5,3」），同一種只記一次；畫布存的粗細是單精度（1.2 讀回來 1.2000000476…），取到小數 3 位
      if (window.__mk.lw){ const a = window.__mk.lw[k] || (window.__mk.lw[k] = []), dd = this.getLineDash(), s = String(Math.round(this.lineWidth * 1000) / 1000) + (dd.length ? '|' + dd.map((x) => Math.round(x * 100) / 100).join(',') : ''); if (a.indexOf(s) < 0) a.push(s); }
    }
    return sk.apply(this, arguments);
  };
  const pf = P.fill;   // 2026-12-21：路徑填色（一目雲帶）也記
  P.fill = function (){ if (mine(this) && window.__mk.path){ const k = String(this.fillStyle).toLowerCase(); window.__mk.path[k] = (window.__mk.path[k] || 0) + 1; } return pf.apply(this, arguments); };
  P.fillText = function (t, x, y){ if (mine(this)){ window.__mk.txt.push(String(t)); if (window.__mk.at) window.__mk.at.push([String(t), x, y]); } return ft.apply(this, arguments); };
  // 讀存起來的設定（沒存到也不要讓測試自己當掉，回一份空的讓檢查照實 FAIL）
  window.__mkLS = () => { try { const o = JSON.parse(localStorage.getItem('chartTvMk')); if (o && Array.isArray(o.ma)) return o; } catch (_){} return { tf: null, ma: [{}, {}, {}, {}, {}, {}] }; };
}
// 清掉紀錄、叫小 K 線重畫一次，回傳這一次畫了什麼＋tvMkDebug()
const mkRedraw = (page) => page.evaluate(() => { window.__mk = { fill: {}, stroke: {}, txt: [], at: [], path: {}, lw: {} }; tvMkDraw(); return Object.assign({ d: tvMkDebug() }, window.__mk); });
// 開著的每一條均線：最後一根的值＝測試自己用同一批收盤算的（不夠根數＝null）；給了上面那行（沒指著＝最新一根）就也要照寫
const fmtN = (v, dp) => v.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const smaLast = (cl, p) => (cl.length >= p ? cl.slice(-p).reduce((s, v) => s + v, 0) / p : null);
function maBad(d, cl, leg){
  if (!d) return [{ err: 'tvMkDebug() 是 null' }];
  return d.ma.filter((x) => x.on).map((x) => {
    const want = smaLast(cl, x.p);
    const okV = want === null ? x.last === null : x.last !== null && Math.abs(x.last - want) < 1e-6;
    const txt = 'MA' + x.p + ' ' + (want === null ? '—' : fmtN(want, d.maDec));
    return okV && (leg === undefined || leg.indexOf(txt) >= 0) ? null : { p: x.p, got: x.last, want, txt };
  }).filter(Boolean);
}

// ═════════ T0：頁面原始碼 ═════════
function t0(){
  const src = fs.readFileSync(path.join(__dirname, '..', 'build', 'client_body.html'), 'utf8');
  const bt = (src.match(/`/g) || []).length, dl = src.split('${').length - 1;
  check('T0 client_body.html 沒有反引號、「${」還是只有原本那一個', bt === 0 && dl === 1, { backticks: bt, dollarBrace: dl });
}

// 電腦的週期列（2026-12-27）：分鐘收在「分鐘 ▾」裡，點開再選
async function pickMin(page, tf){ await page.click('#cmMinBtn'); await page.click('#cmMinPop [data-mtf="' + tf + '"]'); }
// ═════════ T1：桌面 K 線視窗（1280×800，2330 5 分K → 走勢） ═════════
async function t1(browser){
  const F = STK['2330'];
  const { context, page, errors, reqs } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&tf=m5' });
  try {
    const m5Ready = () => typeof currentChart === 'object' && currentChart.tf === 'm5' && Array.isArray(currentChart.bars) && currentChart.bars.length > 50 && !currentChart.loadingToken;
    check('T1 5 分K 先載入', await spinUntil(page, m5Ready, null, 25000), errors);
    // 1. 走勢鈕在「月」後面
    const pos = await page.evaluate(() => { const mo = document.querySelector('#chartTabs [data-tf="month"]'), t = document.getElementById('cmTvTab'), a = document.getElementById('cmRange').getBoundingClientRect(), b = t.getBoundingClientRect(), tabs = [...document.querySelectorAll('#cmSegTf [data-tf]')].map((x) => x.dataset.tf).join(); return { next: tabs === 'daily,week,month' && b.left >= a.right && b.left - a.right < 20 && mo.offsetParent !== null ? t.id : tabs, txt: t.textContent.trim(), hidden: t.hidden, rootDisp: getComputedStyle(document.getElementById('tvRoot')).display }; });
    check('T1-1 週期列：日線｜週線｜月線、分鐘 ▾、範圍鈕，後面就是「走勢」鈕，一開始走勢圖藏著', pos.next === 'cmTvTab' && pos.txt === '走勢' && !pos.hidden && pos.rootDisp === 'none', pos);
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
    await pickMin(page, 'm5');
    await spin(page, 500);
    const off = await page.evaluate(() => { const kc = document.getElementById('klineCanvas'); return { tvOn: document.body.classList.contains('tv-on'), m5: document.querySelector('#chartTabs [data-tf="m5"]').classList.contains('active'), tvAct: document.getElementById('cmTvTab').classList.contains('active'), kcW: kc.getBoundingClientRect().width, geom: !!currentChart.geom, tok: currentChart.requestToken, timer: tvState.timer, rootDisp: getComputedStyle(document.getElementById('tvRoot')).display }; });
    const d7 = diff(r7, reqs);
    check('T1-7 按「5分」：tv-on 拿掉、5分 亮、走勢圖藏起來、計時器停、K 線重畫（寬 > 0）', !off.tvOn && off.m5 && !off.tvAct && off.rootDisp === 'none' && !off.timer && off.kcW > 0 && off.geom, off);
    // 計畫書寫「500 毫秒內沒有新的 /api/bars/2330」；但同一份計畫的 tvKickUnderlying 收走勢圖時會補一次盤中即時更新（refreshLiveIntraday 抓一次 /api/bars）
    // → 這裡驗的是「沒有重新載入」：requestToken 沒變（沒跑 switchTimeframe）、歷史 K 線（bars5range）沒重抓、/api/bars 最多那一次即時更新
    check('T1-7 同一個週期不重新載入（requestToken 沒變、沒抓歷史、/api/bars 最多補一次即時）', off.tok === tok0 && (d7['/api/bars/2330'] || 0) <= 1 && !d7['/api/bars5range/2330'] && !d7['/api/bars1d/2330'], { tok0, tok: off.tok, d7 });
    // 10. 換別的週期（真的跑 switchTimeframe）：#chartTabs 外面的 .chart-tab.active 不能被洗掉
    await pickMin(page, 'm15');
    await spinUntil(page, () => currentChart.tfSel === 'm15' && !currentChart.loadingToken, null, 15000);
    const sc = await page.evaluate(() => ({ outside: document.getElementById('__outsideTab').classList.contains('active'), m15: document.querySelector('#chartTabs [data-tf="m15"]').classList.contains('active'), act: [...document.querySelectorAll('#chartTabs .chart-tab.active')].map((b) => b.dataset.tf || b.id) }));
    check('T1-10 換週期只動 #chartTabs 的鈕，外面其他分頁列的 .active 留著（H2）', sc.outside && sc.m15 && sc.act.length === 1, sc);
    await pickMin(page, 'm5');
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
    // 6. K線圖分頁 → 小 K 線（2026-12-17 使用者：可切 1分／5分／日、均線可設；點圖本身不再跳走（要看十字線），按「大圖」才收走勢圖看大張的 K 線）
    await page.click('#tvLowTabs [data-tv-low="k"]');
    await spin(page, 500);
    const k6 = await page.evaluate(() => ({ cv: !!document.querySelector('#tvLow canvas#tvMkCv'), ls: localStorage.getItem('tvLowTab'), on: !!document.querySelector('#tvLowTabs [data-tv-low="k"].on'), mk: !!document.querySelector('#tvLow .tv-mk'),
      tf: tvMkDebug() && tvMkDebug().tf, leg: (document.getElementById('tvMkLeg') || {}).textContent || '' }));
    check('T1-6 「K線圖」分頁：小 K 線（畫布、預設日K、上面寫均線值）、記住在 localStorage.tvLowTab＝k', k6.cv && k6.mk && k6.ls === 'k' && k6.on && k6.tf === 'daily' && /MA5 \d/.test(k6.leg), k6);
    await page.click('#tvMkCv');
    await spin(page, 500);
    const k6b = await page.evaluate(() => ({ tvOn: document.body.classList.contains('tv-on'), tf: chartStateForParent().tf }));
    check('T1-6 點小 K 線本身：不收走勢圖（2026-12-17 起改成按「大圖」）', k6b.tvOn && k6b.tf === 'trend', k6b);
    await page.click('#tvLow [data-tv-mkbig]');
    await spinUntil(page, () => currentChart.tf === 'daily' && !currentChart.loadingToken, null, 15000);
    const d6 = await page.evaluate(() => ({ tvOn: document.body.classList.contains('tv-on'), tf: chartStateForParent().tf }));
    check('T1-6 按「大圖」（小 K 線是日K）：收走勢圖、看日線（chartStateForParent().tf＝daily）', !d6.tvOn && d6.tf === 'daily', d6);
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
          txt: t.textContent.trim(), size1: parseFloat(getComputedStyle(t).fontSize), tvL: Math.round(tr.left), moL: Math.round(mr.left), tvT: Math.round(tr.top), moT: Math.round(mr.top), tvW: Math.round(tr.width),
          ver: vb ? { vis: getComputedStyle(vb).visibility, w: Math.round(vb.getBoundingClientRect().width) } : null, othersHidden: others.every((x) => getComputedStyle(x).visibility === 'hidden'), nOthers: others.length,
          tight: document.body.classList.contains('chart-tight'), kver: kitVerKey(), under: currentChart.tf, tf: chartStateForParent().tf };
      });
      check(tag + '：開機就是走勢圖、#tvRoot 看得到（沒有被 compact 藏掉）', ok && s.tvOn && s.vis && s.tf === 'trend' && s.kver === v, s);
      check(tag + '：「走勢」在「月線」後面、字看得到', s.txt === '走勢' && s.size1 >= 11 && s.tvW > 0 && (s.tvL > s.moL || s.tvT > s.moT), s);
      check(tag + '：版本鈕看得到、均線說明其他東西藏起來（保留寬度）', !!s.ver && s.ver.vis === 'visible' && s.ver.w > 0 && s.othersHidden, s);
      if (vw === 700) check(tag + '：版面 tv-M', s.lay === 'tv-M', s);
      const lm = await page.evaluate(() => { const m = tvDebug(); return { txt: [...(window.__tvTxt || [])], exp: m && m.lim ? [txN(m.lim.up, m.dec), txN(m.lim.down, m.dec)] : [], lim: m && m.lim }; });   // 2026-12-23 使用者：±10% 標籤旁邊要寫漲停價、跌停價
      if (s.lay !== 'tv-L') check(tag + '：右邊沒有寫價格的版面，±10% 標籤旁邊（圖裡面）寫漲停價 ' + lm.exp[0] + '、跌停價 ' + lm.exp[1], lm.exp.length === 2 && lm.txt.includes(lm.exp[0]) && lm.txt.includes(lm.exp[1]), { lay: s.lay, lim: lm.lim, exp: lm.exp, txt: lm.txt.slice(0, 40) });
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

// ═════════ T5：國際指數直接開走勢圖、沒有走勢圖的代號 ═════════
async function t5(browser){
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=IDX_DJI&name=' + q('道瓊工業') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && !!tvState.m, null, 15000); await spin(page, 500);
      const s = await page.evaluate(() => ({ tvOn: document.body.classList.contains('tv-on'), hidden: document.getElementById('cmTvTab').hidden, toast: (document.getElementById('toastBox') || {}).textContent || '', tf: currentChart.tf, st: chartStateForParent().tf }));
      check('T5 道瓊 tf=trend：開走勢圖、走勢鈕看得到、不跳「沒有走勢圖」', s.tvOn && !s.hidden && !/沒有走勢圖/.test(s.toast) && s.st === 'trend', s);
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
      const row = await page.evaluate(() => { const a = document.getElementById('cmRange').getBoundingClientRect(), b = document.getElementById('cmTvTab').getBoundingClientRect(), m = document.querySelector('#chartTabs [data-tf="month"]').getBoundingClientRect(); return { mo: Math.round(a.top), tv: Math.round(b.top), gap: Math.round(b.left - a.right), one: Math.abs(m.top - a.top) < 6 }; });
      check('T6 1280 寬：「走勢」跟「月」同一排（標題列不會多換一行把 K 線往下擠）', ok && row.one && Math.abs(row.mo - row.tv) <= 1 && row.gap >= 0 && row.gap < 20, row);
      await page.evaluate(() => { const b = document.getElementById('chartInfoBar'); if (b && !b.textContent) b.textContent = '開 1 高 2 低 3 收 4'; });
      await page.click('#cmTvTab');
      await spin(page, 500);
      const s0 = snap(reqs);
      await spin(page, 30000);
      const d = diff(s0, snap(reqs));
      const hid = await page.evaluate(() => ({ info: getComputedStyle(document.getElementById('chartInfoBar')).display, badge: getComputedStyle(document.getElementById('cmDataBadge')).display, on: tvOn() }));
      check('T6 走勢圖開著 30 秒：底下 K 線不重抓歷史（bars5range／force5range／force-backfill 都 0）', hid.on && n(d, /^\/api\/(bars5range|force5range|force-backfill)/) === 0, d);
      check('T6 走勢圖開著：K 線那排開高低收、示範資料標籤收起來', hid.info === 'none' && hid.badge === 'none', hid);
      await pickMin(page, 'm5');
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
  // 6e 手機殼：小 K 線的「大圖」（日K）叫殼換到日線（殼的週期列跟著亮）；圖自己收了走勢圖再按「走勢」照樣打開；按返回（iframe 藏起來）走勢圖不再抓
  {
    const { context, page, errors, reqs } = await openPage(browser, { device: devices['iPhone 13'], url: '/' });
    try {
      const built = await spinUntil(page, () => typeof mShell !== 'undefined' && mShell.on && mShell.built, null, 25000);
      await page.evaluate(() => mOpenStock('2330', '台積電', 'mtrend'));
      const fw = () => document.getElementById('msFrame').contentWindow;
      const inT = await spinUntil(page, () => { try { const w = document.getElementById('msFrame').contentWindow; return w.tvOn && w.tvOn() && !!w.tvState.daily; } catch (_){ return false; } }, null, 25000);
      await page.evaluate(() => document.getElementById('msFrame').contentDocument.querySelector('[data-tv-low="k"]').click());
      await spin(page, 800);
      await page.evaluate(() => { const mk = document.getElementById('msFrame').contentDocument.querySelector('[data-tv-mkbig]'); if (mk) mk.click(); });
      await spin(page, 3000);
      const a = await page.evaluate(() => { const w = document.getElementById('msFrame').contentWindow; return { tv: w.tvOn(), tf: w.chartStateForParent().tf, shell: mShell.stock.tf, on: [...document.querySelectorAll('#msPer .ms-pb.on')].map((b) => b.textContent) }; });
      check('T6 手機殼：小 K 線按「大圖」（日K）→ 殼換到日線（週期列亮「日」）', built && inT && !a.tv && a.tf === 'daily' && a.shell === 'daily' && a.on.join() === '日', a);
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
      // 2026-12-31：「走勢」固定在下面那一排（原本的五格都在、不用先按「更多」）；320 寬也排得下；手機橫著拿時圖有地方畫
      const row = await page.evaluate(async () => { const o = {}, txt = () => [...document.querySelectorAll('#msPer .ms-pb')].map((b) => b.textContent.replace('◢', '')).join(' '), nap = (t) => new Promise((r) => setTimeout(r, t)); localStorage.setItem('mFavTf', JSON.stringify(['m1', 'm5', 'm15', 'daily', 'mtrend'])); mStockPaintPeriods(); o.old = txt(); localStorage.removeItem('mFavTf'); mStockPaintPeriods(); o.def = txt(); o.on = [...document.querySelectorAll('#msPer .ms-pb.on')].map((b) => b.textContent).join(); o.ls = localStorage.getItem('mFavTf'); const c = mShell.stock.code; mShell.stock.code = 'icx:x'; o.icx = isIcxCode('icx:x') ? (mStockPaintPeriods(), txt()) : 'skip'; mShell.stock.code = c; mStockPaintPeriods(); return o; });
      const fits = []; const vp0 = page.viewportSize(); for (const w of [320, 360, 390, 430]){ await page.setViewportSize({ width: w, height: 760 }); await spin(page, 200); fits.push(...await page.evaluate((w) => { const R = [...document.querySelectorAll('#msPer button')], bad = R.filter((b, i) => { const g = document.createRange(); g.selectNodeContents(b.firstChild); const q = g.getBoundingClientRect(), z = b.getBoundingClientRect(); return q.width > z.width + 0.5 || z.right > innerWidth + 0.5 || q.height < 13 || (i && z.left < R[i - 1].getBoundingClientRect().right - 0.5); }); return bad.map((b) => w + b.textContent); }, w)); }
      check('T6 手機殼：「走勢」固定一格、原本五格都在；以前記住的也一樣；320～430 寬每一格的字都放得下', row.def === '1分 5分 15分 日 60分 走勢 更多' && row.old === row.def && row.on === '走勢' && !row.ls && (row.icx === 'skip' || row.icx.indexOf('走勢') < 0) && !fits.length, { row, fits });
      const land = []; for (const [w, h] of [[667, 331], [750, 342]]){ await page.setViewportSize({ width: w, height: h }); await spin(page, 500); land.push(await page.evaluate(() => { const f = document.getElementById('msFrame'), d = f.contentDocument, c = d.querySelector('#tvCanvas,.tv-left canvas'), q = (x) => { const e = document.querySelector(x); return !!e && e.getBoundingClientRect().height > 0; }; return { f: Math.round(f.getBoundingClientRect().height), c: c ? Math.round(c.getBoundingClientRect().height) : 0, bar: !!d.querySelector('#tvOvBar') && !d.getElementById('tvOvBar').hidden, quote: q('.ms-quote') || q('.ms-grid') || q('.ms-search'), tabs: q('#msTabs'), per: q('#msPer') }; })); }
      const bk = await page.evaluate(() => { mStockTab('book'); const e = document.querySelector('.ms-quote'), o = e.getBoundingClientRect().height > 0; mStockTab('chart'); return o; });
      if (vp0) await page.setViewportSize(vp0); await spin(page, 400);
      check('T6 手機橫著拿：看圖時搜尋、報價先收起來，圖至少 200 高；五檔那頁照舊', land.every((x) => x.f >= 200 && x.c >= 110 && !x.quote && x.tabs && x.per) && bk, { land, bk });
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

// ═════════ T7：右下「K線圖」分頁的小 K 線（2026-12-17 使用者：1分／5分／日、均線 6 條可設開關／期數／顏色、看得到均線值） ═════════
async function t7(browser){
  const F = STK['3034'], ma = (cl, p) => cl.slice(-p).reduce((s, v) => s + v, 0) / p, C = (b) => b.close;
  const HIST = /bars1mrange|bars5range|bars5ext|force|long=1|\/api\/bars\/3034/;   // 歷史、永豐回補、長日K、永豐即時訂閱
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  const open = async (url) => {
    const page = await ctx.newPage(), errors = [], urls = [];
    page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 500)));
    page.on('request', (r) => { const x = r.url(); if (x.startsWith(base)){ const u = new URL(x); if (u.pathname.startsWith('/api/')) urls.push(u.pathname + u.search); } });
    await page.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
    await page.addInitScript(mkInit);
    await page.clock.install({ time: new Date('2026-12-16T10:30:00+08:00') });
    await page.goto(base + url, { waitUntil: 'domcontentloaded' });
    return { page, errors, urls };
  };
  const since = (urls, n, re) => urls.slice(n).filter((x) => re.test(x));
  const tfBtns = (page) => page.evaluate(() => [...document.querySelectorAll('#tvLow [data-tv-mktf]')].map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')).join('|'));
  try {
    // ── 底下 K 線是日線：5分／1分要自己抓（只抓一次）
    const { page, errors, urls } = await open('/?embed=chart&kver=v1&code=3034&name=' + q('聯詠') + '&tf=daily');
    await spinUntil(page, () => typeof currentChart === 'object' && currentChart.tf === 'daily' && Array.isArray(currentChart.bars) && currentChart.bars.length > 100 && !currentChart.loadingToken, null, 25000);
    await page.click('#cmTvTab');
    await spinUntil(page, () => tvOn() && tvDebug() && tvDebug().bars.length === 91 && !!tvState.daily, null, 15000);
    const nK = urls.length;
    await page.click('#tvLowTabs [data-tv-low="k"]');
    await spin(page, 6000);   // 走勢圖照常更新幾次（報價 5 秒一次）
    const a = await page.evaluate(() => { const d = tvMkDebug(); return { d, tfs: [...document.querySelectorAll('#tvLow [data-tv-mktf]')].map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')), leg: document.getElementById('tvMkLeg').textContent, price: tvDebug().price, sync: CSYNC.re.test('chartTvMk') }; });
    const cl = F.bd.map(C).concat([a.price]);
    check('T7 小 K 線預設：日K（大龍門開著要 240 根布林：抓長的那一份 600 根＋今天接一根）、週期鈕 1分｜5分｜日（日 亮）、預設開 MA5／MA20／MA60', a.d && a.d.tf === 'daily' && a.d.n === 601 && a.tfs.join('|') === '1分|5分|日*' && a.d.ma.map((x) => x.p + (x.on ? '+' : '-')).join() === '5+,10-,20+,60+,120-,240-', a);
    check('T7 日K 均線值＝自己用同一批收盤算（MA5／MA20／MA60 差 < 1e-6）、上面那行照 txN 寫出來', a.d && [0, 2, 3].every((k) => Math.abs(a.d.ma[k].last - ma(cl, a.d.ma[k].p)) < 1e-6) && a.leg.indexOf('MA5 ' + ma(cl, 5).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })) >= 0, { leg: a.leg, mine: [5, 20, 60].map((p) => ma(cl, p)), d: a.d && a.d.ma });
    check('T7 日K 上面那行：開著的每一條均線（MA5／MA20／MA60）都照寫、關著的（MA10／MA120／MA240）不寫', maBad(a.d, cl, a.leg).length === 0 && !/MA10 |MA120 |MA240 /.test(a.leg), { bad: maBad(a.d, cl, a.leg), leg: a.leg });
    const dw = await mkRedraw(page);
    const vis = dw.d && dw.d.g ? dw.d.n - dw.d.g.start : 0;
    check('T7 日K 畫布：黑底、紅 K 棒、開著的 3 條均線照各自的顏色畫、關著的不畫、時間刻度 MM/DD',
      dw.fill['#000000'] >= 1 && dw.fill['#ff3b3b'] >= 20 && ['#60a5fa', '#f59e0b', '#c084fc'].every((c) => dw.stroke[c] >= 1) && ['#facc15', '#22d3ee', '#f472b6'].every((c) => !dw.stroke[c]) && dw.txt.some((t) => /^\d\d\/\d\d$/.test(t)),
      { fill: dw.fill, stroke: dw.stroke, txt: dw.txt.slice(0, 30) });
    check('T7 看得到的根數照寬度（40～120 根、一根 5～7.5px）', vis >= 40 && vis <= 120 && dw.d.g.bw >= 5 && dw.d.g.bw <= 7.5, { vis, g: dw.d && dw.d.g });
    check('T7 設定鑰匙 chartTvMk 在「指標設定跨裝置同步」的範圍（CSYNC.re）', a.sync, a.sync);
    const ag = await page.evaluate((t0) => {
      const arr = []; for (let mn = 0; mn <= 270; mn++) arr.push({ t: t0 + mn * 60000, o: 100 + mn, h: 101 + mn, l: 99 + mn, c: 100.5 + mn, v: 10 });   // 09:00～13:30 每分鐘一根（13:30 那根＝收盤撮合）
      const st = tvMkAgg5(arr, true), fu = tvMkAgg5(arr, false), L = st[st.length - 1];
      return { nS: st.length, nF: fu.length, last: L, lastF: fu[fu.length - 1] };
    }, T0);
    check('T7 1 分K 合成 5 分K：台股 09:00～13:30 一天 54 根、13:30 收盤撮合併進 13:25（收＝13:30 那根、量 6 根）；期貨不併（55 根）', ag.nS === 54 && ag.last.t === T0 + 265 * 60000 && ag.last.o === 365 && ag.last.h === 371 && ag.last.l === 364 && ag.last.c === 370.5 && ag.last.v === 60 && ag.nF === 55 && ag.lastF.t === T0 + 270 * 60000, ag);
    // 2026-12-17（真資料檢查）：沒成交的那一分鐘（量 0、開高低收＝昨收）不能把 5 分K 的開盤、最低拉過去；整根都沒成交才照畫
    const ag0 = await page.evaluate((t0) => tvMkAgg5([{ t: t0, o: 90, h: 90, l: 90, c: 90, v: 0 }, { t: t0 + 60000, o: 100, h: 102, l: 99, c: 101, v: 10 }, { t: t0 + 120000, o: 95, h: 95, l: 95, c: 95, v: 0 },
      { t: t0 + 180000, o: 101, h: 103, l: 100, c: 102, v: 5 }, { t: t0 + 300000, o: 102, h: 102, l: 102, c: 102, v: 0 }, { t: t0 + 360000, o: 102, h: 102.5, l: 102, c: 102.5, v: 0 }], true), T0);
    check('T7 1 分K 合成 5 分K：量 0 的那一分鐘不算（09:00 那根＝100／103／99／102 量 15，不是 90 開、90 低）；整根都沒成交照畫', ag0.length === 2 && ag0[0].o === 100 && ag0[0].h === 103 && ag0[0].l === 99 && ag0[0].c === 102 && ag0[0].v === 15 && ag0[1].o === 102 && ag0[1].h === 102.5 && ag0[1].c === 102.5 && ag0[1].v === 0, ag0);
    check('T7 選「日」（預設）：沒有抓 1分／5分歷史、沒有 force*、沒有 /api/bars/；長日K 只抓一次（大龍門要用），之後照常更新不再抓', since(urls, nK, HIST).length === 1 && since(urls, nK, /bars1d\/3034\?long=1/).length === 1, urls.slice(nK));
    // 均線設定：打開 → 開 MA240 → 多抓一次長日K
    await page.click('#tvLow [data-tv-mkset]');
    await spin(page, 300);
    const pr = await page.evaluate(() => { const p = document.getElementById('tvMkSet'), r = p.getBoundingClientRect(), R = document.getElementById('tvRoot').getBoundingClientRect(), cv = document.getElementById('tvMkCv').getBoundingClientRect();
      return { lay: document.getElementById('tvRoot').dataset.lay, noCover: r.right <= cv.left + 1 || r.left >= cv.right - 1 || r.bottom <= cv.top + 1 || r.top >= cv.bottom - 1, vis: !p.hidden && r.width > 100, inside: r.left >= R.left - 1 && r.right <= R.right + 1 && r.top >= R.top - 1 && r.bottom <= R.bottom + 1, rows: p.querySelectorAll('.tv-mks-r').length, fs: parseFloat(getComputedStyle(p).fontSize), v0: (p.querySelector('[data-mk-v="0"]') || {}).textContent,
        kinds: [...p.querySelectorAll('.tv-mks-r')].map((r) => [r.querySelector('input[type=checkbox]') ? 1 : 0, r.querySelector('input[type=number]') ? 1 : 0, r.querySelector('input[type=color]') ? 1 : 0].join('')).join(), rst: !!p.querySelector('[data-tv-mkrst]'), x: !!p.querySelector('[data-tv-mkx]') }; });
    // 2026-12-21 加一目均衡表 7 列：總開關＋位移（110）、轉換線／樞紐線（111）、先行帶一（101，沒有期數）、先行帶二（111）、後行線（101）、雲帶（101，多空兩個顏色）
    check('T7 ⚙均線：設定面板 6 列均線（開關＋期數＋顏色）＋天燈樓梯、大龍門各 1 列（開關＋兩個顏色）＋布林 2 列（開關＋期數＋倍數／上下軌色＋中軌色）＋一目 7 列、還原預設、✕、整個在走勢圖裡面、字 ≥ 14px、每列後面寫均線值', pr.vis && pr.inside && pr.rows === 17 && pr.kinds === '111,111,111,111,111,111,101,101,110,001,110,111,111,101,111,101,101' && pr.rst && pr.x && pr.fs >= 14 && /\d/.test(pr.v0 || ''), pr);
    check('T7 電腦（tv-L）：⚙均線面板放在右欄左邊（蓋走勢圖右下角），不蓋住小 K 線（改顏色、期數馬上看得到線變了）', pr.lay === 'tv-L' && pr.noCover, pr);
    const n0 = urls.length;
    await page.click('#tvMkSet [data-mk-on="5"]');
    await spinUntil(page, () => tvMkDebug() && tvMkDebug().n === 601, null, 8000);
    const b = await page.evaluate(() => ({ d: tvMkDebug(), ls: __mkLS(), leg: document.getElementById('tvMkLeg').textContent }));
    const clL = F.bdL.map(C).concat([a.price]);
    check('T7 開 MA240：用同一份長日K（不再抓）、600＋1 根、MA240 值對', since(urls, n0, /bars1d\/3034\?long=1/).length === 0 && b.d.n === 601 && Math.abs(b.d.ma[5].last - ma(clL, 240)) < 1e-6 && /MA240 \d/.test(b.leg) && b.ls.ma[5].on === true, { u: urls.slice(n0), n: b.d && b.d.n, leg: b.leg });
    const dw2 = await mkRedraw(page);
    check('T7 開 MA240：畫布馬上多一條 MA240 的顏色（#f472b6）', dw2.stroke['#f472b6'] >= 1, dw2.stroke);
    // 期數：打 50 → 馬上套用；打 0 / 481 / 12.5（不合法）→ 離開時改回 50；顏色
    await page.fill('#tvMkSet [data-mk-p="0"]', '50');
    await spin(page, 200);
    const p50 = await page.evaluate(() => tvMkDebug().ma[0].p);
    const badIn = {};
    for (const v of ['0', '481', '12.5']){
      await page.fill('#tvMkSet [data-mk-p="0"]', v);
      const mid = await page.evaluate(() => tvMkDebug().ma[0].p);
      await page.dispatchEvent('#tvMkSet [data-mk-p="0"]', 'change');
      badIn[v] = { mid, after: await page.evaluate(() => ({ inp: document.querySelector('#tvMkSet [data-mk-p="0"]').value, p: tvMkDebug().ma[0].p, ls: __mkLS().ma[0].p })) };
    }
    check('T7 期數打 0／481／12.5（不合法）：打的時候不套用、離開時改回 50、存的還是 50', p50 === 50 && Object.values(badIn).every((x) => x.mid === 50 && x.after.inp === '50' && x.after.p === 50 && x.after.ls === 50), { p50, badIn });
    await page.evaluate(() => { const c = document.querySelector('#tvMkSet [data-mk-c="0"]'); c.value = '#ff8800'; c.dispatchEvent(new Event('input', { bubbles: true })); });
    await spin(page, 300);
    const c = await page.evaluate(() => ({ d: tvMkDebug(), ls: __mkLS(), inp: document.querySelector('#tvMkSet [data-mk-p="0"]').value, leg: document.getElementById('tvMkLeg').innerHTML }));
    check('T7 期數改 50 馬上套用、打 0 不算（改回 50）、顏色改了也存起來（localStorage chartTvMk）', c.ls.ma[0].p === 50 && c.inp === '50' && c.d.ma[0].p === 50 && c.ls.ma[0].c === '#ff8800' && /color:#ff8800">MA50 /.test(c.leg) && Math.abs(c.d.ma[0].last - ma(clL, 50)) < 1e-6, { ls: c.ls, inp: c.inp, leg: c.leg.slice(0, 300) });
    const dw3 = await mkRedraw(page);
    check('T7 顏色改了：畫布上那條線馬上換成新顏色（#ff8800，舊的 #60a5fa 不見）', dw3.stroke['#ff8800'] >= 1 && !dw3.stroke['#60a5fa'], dw3.stroke);
    // 指標設定跨裝置同步寫進來（csyncWrite：別台改了 MA60 → 30）：不用重開，下一次畫就照新的；開著的設定面板也跟著改
    await page.evaluate(() => { const kv = csyncSnap(), o = kv.chartTvMk ? JSON.parse(kv.chartTvMk) : __mkLS(); o.ma[3].p = 30; kv.chartTvMk = JSON.stringify(o); csyncWrite(kv); });
    await spin(page, 6000);
    const sy = await page.evaluate(() => ({ d: tvMkDebug(), inp: document.querySelector('#tvMkSet [data-mk-p="3"]').value, leg: document.getElementById('tvMkLeg').textContent }));
    check('T7 跨裝置同步寫進新設定（MA60→30）：小 K 線下一次畫就照新的、設定面板也改成 30、MA30 值對', sy.d.ma[3].p === 30 && sy.inp === '30' && Math.abs(sy.d.ma[3].last - ma(clL, 30)) < 1e-6 && maBad(sy.d, clL, sy.leg).length === 0, { ma: sy.d.ma, inp: sy.inp, bad: maBad(sy.d, clL, sy.leg) });
    // 5分：底下是日線 → 抓一次 5 分K（跟 K 線圖 5 分鐘同一個網址＋Yahoo 更早的），今天用走勢圖的 1 分K 合成接上去；不碰 /api/bars/
    const n1 = urls.length;
    await page.click('#tvLow [data-tv-mktf="m5"]');
    await spinUntil(page, () => tvMkDebug() && tvMkDebug().tf === 'm5', null, 8000);
    const m5 = await page.evaluate(() => { const s = tvState.mkSer, b = s.bars; return { n: b.length, last: b[b.length - 1], prev: b[b.length - 2], leg: document.getElementById('tvMkLeg').textContent, on: [...document.querySelectorAll('#tvLow [data-tv-mktf].on')].map((x) => x.textContent), d: tvMkDebug() }; });
    const agg = (arr) => ({ o: arr[0].open, h: Math.max(...arr.map((x) => x.high)), l: Math.min(...arr.map((x) => x.low)), c: arr[arr.length - 1].close, v: arr.reduce((s, x) => s + x.volume, 0) });
    const e25 = agg(F.b1.slice(85, 90)), e30 = agg(F.b1.slice(90));
    const firstMain = F.b5[0].ts, nExt = F.b5x.filter((x) => x.ts < firstMain).length;
    check('T7 5分（底下是日線）：抓一次 /api/bars5range，/api/bars5ext 用疊圖已經拿的那份、不抓第二次，沒有 /api/bars/', since(urls, n1, /\/api\/bars5range\/3034/).length === 1 && since(urls, 0, /\/api\/bars5ext\/3034/).length === 1 && since(urls, n1, /\/api\/bars\/3034/).length === 0, urls.slice(n1));
    check('T7 5分：Yahoo 更早的＋後端的＋今天 1 分K 合成（10:25 那根換成合成的、10:30 接上去）', m5.n === nExt + F.b5.length + 1 && m5.last.t === T0 + 90 * 60000 && m5.last.c === e30.c && m5.last.v === e30.v && m5.prev.o === e25.o && m5.prev.h === e25.h && m5.prev.l === e25.l && m5.prev.c === e25.c && m5.prev.v === e25.v && m5.on.join() === '5分' && /10:35/.test(m5.leg), { m5: Object.assign({}, m5, { d: undefined }), e25, e30, nExt });
    const cl5 = F.b5x.filter((x) => x.ts < firstMain).map(C).concat(F.b5.slice(0, -1).map(C), [e25.c, e30.c]);
    check('T7 5分 均線值（MA50／20／30／240）＝自己用同一批 5 分K 收盤算、上面那行照寫', maBad(m5.d, cl5, m5.leg).length === 0, { bad: maBad(m5.d, cl5, m5.leg), leg: m5.leg });
    const dw5 = await mkRedraw(page);
    const gl = await page.evaluate((at) => {
      const g = tvState.mkG, d = tvMkDebug(), fs = Math.round(10.5 * chartFontScale() * 10) / 10, boxH = Math.round(fs + 4), lt = txN(d.last.c, d.dec);
      const col = at.filter((a) => Math.abs(a[1] - (g.R + 4)) < 0.01 && a[2] <= g.T + g.H + 1), box = col.filter((a) => a[0] === lt).pop();
      return { box, near: col.filter((a) => box && a !== box && Math.abs(a[2] - box[2]) < boxH - 1), n: col.length, boxH };
    }, dw5.at);
    check('T7 右邊價格刻度：最新價那一格上下碰到的刻度字不寫（不會半個字露在格子旁邊）', !!gl.box && gl.near.length === 0 && gl.n >= 3, gl);
    // 十字線的價格那一格剛好壓在一個刻度上：那個刻度字不寫
    const gh = await page.evaluate((at) => {
      const g = tvState.mkG, fs = Math.round(10.5 * chartFontScale() * 10) / 10, boxH = Math.round(fs + 4);
      const lt = txN(tvMkDebug().last.c, tvMkDebug().dec), ticks = at.filter((a) => Math.abs(a[1] - (g.R + 4)) < 0.01 && a[0] !== lt && a[2] > g.T + boxH && a[2] < g.T + g.H - boxH), tk = ticks[0];
      if (!tk) return { none: true, at };
      tvState.mkHov = { x: g.L + 20, y: tk[2] - 0.5 }; window.__mk = { fill: {}, stroke: {}, txt: [], at: [] }; tvMkDraw1();   // 只畫一次（tvMkDraw 大小變了會畫第二次）
      const col = window.__mk.at.filter((a) => Math.abs(a[1] - (g.R + 4)) < 0.01), hvT = col[col.length - 1];
      tvState.mkHov = null; tvMkDraw();
      return { tk, hvT, near: col.filter((a) => a !== hvT && Math.abs(a[2] - hvT[2]) < boxH - 1) };
    }, dw5.at);
    check('T7 右邊價格刻度：十字線的價格那一格壓到的刻度字不寫', !gh.none && gh.near.length === 0, gh);
    check('T7 5分 畫布：紅 K 棒、綠 K 棒都有、量、時間刻度 HH:MM', dw5.fill['#ff3b3b'] >= 5 && dw5.fill['#22c55e'] >= 5 && dw5.txt.some((t) => /^\d\d:\d\d$/.test(t)), { fill: dw5.fill, txt: dw5.txt.slice(0, 30) });
    // 1分：整頁只抓一次 /api/bars1mrange，今天接走勢圖的 1 分K（2026-12-27 起走勢圖的疊圖一打開就先借這一份，按 1分 不再抓第二次）
    const n2 = urls.length;
    await page.click('#tvLow [data-tv-mktf="m1"]');
    await spinUntil(page, () => tvMkDebug() && tvMkDebug().tf === 'm1', null, 8000);
    const m1 = await page.evaluate(() => { const b = tvState.mkSer.bars; return { n: b.length, last: b[b.length - 1], leg: document.getElementById('tvMkLeg').textContent, d: tvMkDebug() }; });
    check('T7 1分：整頁只抓一次 /api/bars1mrange（前一天＋今天前 30 根）、今天接走勢圖的 1 分K（共 265＋91 根）、沒有 /api/bars/', since(urls, 0, /\/api\/bars1mrange\/3034/).length === 1 && since(urls, n2, /\/api\/bars\/3034/).length === 0 && m1.n === 265 + 91 && m1.last.c === F.b1[90].close && /10:31/.test(m1.leg), { u: urls.slice(n2), m1: Object.assign({}, m1, { d: undefined }) });
    const cl1 = F.b1h.slice(0, 265).map(C).concat(F.b1.map(C));
    check('T7 1分 均線值＝自己用同一批 1 分K 收盤算（前一天＋今天）、上面那行照寫', maBad(m1.d, cl1, m1.leg).length === 0, { bad: maBad(m1.d, cl1, m1.leg), leg: m1.leg });
    // 60 秒：不定時重抓歷史（走勢圖自己的 1 分K 照常 20 秒一次）
    const n3 = urls.length;
    await spin(page, 60000);
    check('T7 小 K 線（1分）開著 60 秒：歷史（bars1mrange／bars5range／bars5ext／long 日K）、force* 都不再抓、沒有 /api/bars/；走勢圖自己的 1 分K 照常', since(urls, n3, HIST).length === 0 && since(urls, n3, /\/api\/bars1m\/3034/).length >= 2, urls.slice(n3).filter((x) => /bars|force/.test(x)));
    // 跨過半夜還開著（看盤版面的格子）：昨天抓的 1 分K 歷史少了昨天後半天 → 換日重抓一次（只一次）
    const nD = urls.length;
    await page.evaluate(() => { tvState.mk.m1.day = '2026-12-15'; tvRender(); });
    await spin(page, 1500);
    await spin(page, 30000);
    const dd = await page.evaluate(() => ({ n: tvMkDebug().n, day: tvState.mk.m1.day }));
    check('T7 換日（格子整晚開著）：1 分K 歷史重抓一次（只一次）、照樣 265＋91 根', since(urls, nD, /\/api\/bars1mrange\/3034/).length === 1 && dd.n === 265 + 91 && dd.day === '2026-12-16', { u: since(urls, nD, /bars1mrange/), dd });
    // 即時：後端多一根 10:31 的 1 分K → 走勢圖下一次抓 1 分K 時小 K 線最後一根跟著變（不抓歷史）
    const L1 = F.b1[F.b1.length - 1], nb = { ts: T0 + 91 * 60000, open: L1.close, high: L1.close + 3, low: L1.close - 1, close: L1.close + 2.5, volume: 55, buy_volume: 33, sell_volume: 22, total_amount: L1.total_amount + (L1.close + 2.5) * 55 * 1000 };
    const nL = urls.length;
    F.b1.push(nb);
    let lv, lv5, lvTf;
    try {
      const got = await spinUntil(page, (t) => tvMkDebug() && tvMkDebug().last.t === t, nb.ts, 30000);
      lv = await page.evaluate(() => ({ d: tvMkDebug(), leg: document.getElementById('tvMkLeg').textContent }));
      check('T7 即時：多一根 10:31 的 1 分K → 小 K 線（1分）最後一根換成它（收盤、根數＋1、上面寫 10:32）', got && lv.d.n === 265 + 92 && lv.d.last.c === nb.close && lv.d.last.h === nb.high && /10:32/.test(lv.leg), { got, d: lv.d && { n: lv.d.n, last: lv.d.last }, leg: lv.leg });
      check('T7 即時：MA 跟著新的一根重算（值對）', maBad(lv.d, cl1.concat([nb.close]), lv.leg).length === 0, maBad(lv.d, cl1.concat([nb.close]), lv.leg));
      // 換回 5分：10:30 那根（10:30～10:34）合成進 10:31 這根；換日、再換回 1分：同一檔同一個週期都不再抓
      await page.click('#tvLow [data-tv-mktf="m5"]');
      await spinUntil(page, () => tvMkDebug() && tvMkDebug().tf === 'm5', null, 5000);
      lv5 = await page.evaluate(() => tvMkDebug());
      const w30 = agg([F.b1[90], nb]);
      check('T7 即時：換 5分，10:30 那根把 10:31 合成進去（開高低收量）、根數不變', lv5.tf === 'm5' && lv5.n === m5.n && lv5.last.t === T0 + 90 * 60000 && lv5.last.o === w30.o && lv5.last.h === w30.h && lv5.last.l === w30.l && lv5.last.c === w30.c && lv5.last.v === w30.v, { last: lv5.last, w30, n: lv5.n, n0: m5.n });
      await page.click('#tvLow [data-tv-mktf="daily"]');
      await spinUntil(page, () => tvMkDebug() && tvMkDebug().tf === 'daily', null, 5000);
      await page.click('#tvLow [data-tv-mktf="m1"]');
      await spinUntil(page, () => tvMkDebug() && tvMkDebug().tf === 'm1', null, 5000);
      await spin(page, 1000);
      lvTf = await page.evaluate(() => tvMkDebug());
      check('T7 1分→5分→日→1分 換來換去：歷史都只抓過一次（沒有再問 bars1mrange／bars5range／bars5ext／long／force／/api/bars/）、1分照樣接著即時', since(urls, nL, HIST).length === 0 && lvTf.tf === 'm1' && lvTf.n === 265 + 92, { u: since(urls, nL, /bars|force/), n: lvTf.n });
    } finally { F.b1.pop(); }   // 假資料還原（後面重開頁面的檢查用 91 根）
    // 滑鼠指到某一根：十字線、上面那行換成那一根（時間＋開著的均線值）
    const hv = await page.evaluate(() => { const g = tvState.mkG, r = document.getElementById('tvMkCv').getBoundingClientRect(); return { x: r.left + g.L + (10.5) * g.bw, y: r.top + g.T + 10, i: g.start + 10 }; });
    await page.mouse.move(hv.x, hv.y);
    await spin(page, 300);
    const h1 = await page.evaluate((i) => { const s = tvState.mkSer; return { leg: document.getElementById('tvMkLeg').textContent, lbl: tvMkLabel(s, i, true), v: s.ma.filter((x) => x.on).map((x) => 'MA' + x.p + ' ' + (x.v[i] === null ? '—' : txN(x.v[i], s.maDec))), hov: !!tvState.mkHov, tvOn: tvOn() }; }, hv.i);
    check('T7 滑鼠指到小 K 線：上面那行換成那一根的時間、均線值（走勢圖不收）', h1.hov && h1.tvOn && h1.leg.indexOf(h1.lbl) >= 0 && h1.v.every((t) => h1.leg.indexOf(t) >= 0), h1);
    await page.mouse.move(5, 5);
    await spin(page, 300);
    // 還原預設：均線回預設、週期留著
    await page.click('#tvMkSet [data-tv-mkrst]');
    await spin(page, 300);
    const r = await page.evaluate(() => ({ ls: __mkLS(), p0: document.querySelector('#tvMkSet [data-mk-p="0"]').value, d: tvMkDebug() }));
    check('T7 還原預設：6 條均線回預設（5/10/20/60/120/240、預設顏色開關），週期（1分）留著、畫的也跟著回預設', r.ls.tf === 'm1' && r.ls.ma.map((x) => x.p + x.c + x.on).join() === '5#60a5fatrue,10#facc15false,20#f59e0btrue,60#c084fctrue,120#22d3eefalse,240#f472b6false' && r.p0 === '5' && r.d.ma.map((x) => x.p + x.c + x.on).join() === r.ls.ma.map((x) => x.p + x.c + x.on).join(), r);
    // 留幾個跟預設不一樣的（重開頁面看有沒有記住）：MA10 打開、第 3 條期數 30、顏色 #123456
    await page.click('#tvMkSet [data-mk-on="1"]');
    await page.fill('#tvMkSet [data-mk-p="2"]', '30');
    await page.dispatchEvent('#tvMkSet [data-mk-p="2"]', 'change');
    await page.evaluate(() => { const c = document.querySelector('#tvMkSet [data-mk-c="2"]'); c.value = '#123456'; c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.click('#tvMkSet [data-tv-mkx]');
    await spin(page, 300);
    const cl2 = await page.evaluate(() => ({ hid: document.getElementById('tvMkSet').hidden, pressed: document.querySelector('#tvLow [data-tv-mkset]').getAttribute('aria-pressed'), tvOn: tvOn() }));
    check('T7 ✕ 關掉設定（走勢圖還開著）', cl2.hid && cl2.pressed === 'false' && cl2.tvOn, cl2);
    // 點小 K 線本身：不收走勢圖
    await page.click('#tvMkCv');
    await spin(page, 500);
    const stay = await page.evaluate(() => tvOn() && chartStateForParent().tf === 'trend');
    check('T7 點小 K 線本身：不收走勢圖（要看十字線）', stay);
    if (!stay){ await page.click('#cmTvTab'); await spinUntil(page, () => tvOn() && !!document.querySelector('#tvLow [data-tv-mkbig]'), null, 8000); }   // 收掉了也要接著驗「大圖」
    // 大圖：收走勢圖、看 1 分K
    await page.click('#tvLow [data-tv-mkbig]');
    await spinUntil(page, () => currentChart.tf === 'm1' && !currentChart.loadingToken, null, 15000);
    const g1 = await page.evaluate(() => ({ tvOn: tvOn(), tf: chartStateForParent().tf }));
    check('T7 按「大圖」（小 K 線是 1分）：收走勢圖、看 1 分K', !g1.tvOn && g1.tf === 'm1', g1);
    check('T7 沒有 pageerror（底下日線那頁）', errors.length === 0, errors);
    await page.close();
    // ── 重開（同一台）：記住週期跟均線；底下是 5 分K → 小 K 線的 5分直接借，不抓
    const p2 = await open('/?embed=chart&kver=v1&code=3034&name=' + q('聯詠') + '&tf=m5');
    await spinUntil(p2.page, () => typeof currentChart === 'object' && currentChart.tf === 'm5' && Array.isArray(currentChart.bars) && currentChart.bars.length > 50 && !currentChart.loadingToken, null, 25000);
    await spin(p2.page, 2000);
    await p2.page.click('#cmTvTab');
    await spinUntil(p2.page, () => tvOn() && tvDebug() && tvDebug().bars.length === 91 && tvMkDebug() && tvMkDebug().tf === 'm1', null, 15000);
    const k2 = await p2.page.evaluate(() => ({ d: tvMkDebug(), low: document.getElementById('tvRoot').dataset.low, leg: document.getElementById('tvMkLeg').innerHTML }));
    check('T7 重開頁面：還是「K線圖」分頁、1分、MA10 開著、第 3 條期數 30 顏色 #123456（記在這台）', k2.low === 'k' && k2.d && k2.d.tf === 'm1' && k2.d.ma[1].on === true && k2.d.ma[2].p === 30 && k2.d.ma[2].c === '#123456' && k2.d.ma[0].p === 5 && /color:#123456">MA30 /.test(k2.leg), { ma: k2.d && k2.d.ma, low: k2.low });
    const n4 = p2.urls.length;
    // 開機的時候底下的 K 線還在載入同一檔 5 分K（記住 5分、tf=trend 開機）：小 K 線等它，不要自己再抓一份（這裡把 loadingToken 暫時設起來模擬「還在載入」）
    await p2.page.evaluate(() => { currentChart.loadingToken = 987654; });
    await p2.page.click('#tvLow [data-tv-mktf="m5"]');
    await spin(p2.page, 1500);
    const br = await p2.page.evaluate(() => { const s = document.getElementById('tvMkSt'); return { msg: s && !s.hidden ? s.textContent : '', d: !!tvMkDebug(), mk: tvState.mk ? Object.keys(tvState.mk).filter((k) => k !== 'code') : [] }; });
    await p2.page.evaluate(() => { currentChart.loadingToken = 0; tvRender(); });   // 載完了（switchTimeframe 最後會 redrawAll → tvRender）
    await spin(p2.page, 500);
    check('T7 底下的 K 線還在載入同一檔 5 分K：小 K 線寫「載入中…」等它，不自己抓 bars5range／bars5ext', br.msg === '載入中…' && !br.d && br.mk.indexOf('m5') < 0 && since(p2.urls, n4, /bars5range|bars5ext/).length === 0, { br, u: p2.urls.slice(n4) });
    const k3 = await p2.page.evaluate(() => { const b = tvState.mkSer.bars; return { tf: tvState.mkSer.tf, n: b.length, own: currentChart.rawBars.length, last: b[b.length - 1] }; });
    check('T7 底下就是 5 分K：小 K 線的 5分直接借（不抓 bars5range／bars5ext／bars），今天用 1 分K 合成接上', since(p2.urls, n4, /bars5range|bars5ext|\/api\/bars\/3034/).length === 0 && k3.tf === 'm5' && k3.n === k3.own + 1 && k3.last.c === F.b1[90].close, { u: p2.urls.slice(n4), k3 });
    check('T7 沒有 pageerror（底下 5 分K 那頁）', p2.errors.length === 0, p2.errors);
    await p2.page.close();
    // ── 加權指數：沒有 1 分K → 沒有「1分」鈕，記住的 1分照 5分畫（用走勢圖本來就抓的 5 分K，不多抓）
    await (async () => {
      // 指數的日K 已經有今天那根（後端給的是載入那時候的快照，收盤 22,100 跟現在不一樣）：小 K 線「日」的今天要跟著走勢圖這一盤（收＝現價），不是停在快照
      IDX_D1X.taiex = { ts: '2026-12-16', open: 23010, high: 23900, low: 22000, close: 22100, volume: 0 };
      const p3 = await open('/?embed=chart&kver=v1&code=IDX_TAIEX&tf=m5');
      await spinUntil(p3.page, () => typeof currentChart === 'object' && currentChart.tf === 'm5' && Array.isArray(currentChart.bars) && currentChart.bars.length > 5 && !currentChart.loadingToken, null, 25000);
      await p3.page.evaluate(() => { const o = __mkLS(); o.tf = 'm1'; localStorage.setItem('chartTvMk', JSON.stringify(o)); });
      const n5 = p3.urls.length;
      await p3.page.click('#cmTvTab');
      await spinUntil(p3.page, () => tvOn() && tvMkDebug() && tvMkDebug().n > 0, null, 15000);
      const t = await p3.page.evaluate(() => ({ d: tvMkDebug(), tfs: [...document.querySelectorAll('#tvLow [data-tv-mktf]')].map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')) }));
      check('T7 加權指數：沒有「1分」鈕、記住 1分的照 5分畫、不多抓', t.d.tf === 'm5' && t.tfs.join('|') === '5分*|日' && since(p3.urls, n5, /idx-bars\/taiex\?tf=1m|idx-bars\/taiex\?tf=5m/).length <= 1, { t, u: p3.urls.slice(n5) });
      await p3.page.click('#tvLow [data-tv-mktf="daily"]');
      await spinUntil(p3.page, () => tvMkDebug() && tvMkDebug().tf === 'daily', null, 5000);
      await spin(p3.page, 6000);
      const dx = await p3.page.evaluate(() => ({ d: tvMkDebug(), price: tvDebug().price, want: '收 ' + txN(tvDebug().price, tvMkDebug().dec), leg: document.getElementById('tvMkLeg').textContent }));
      check('T7 加權指數「日」：日K 快照已經有今天那根 → 收盤換成走勢圖現價、開盤留快照的、高低取兩邊的、不多接一根（121 根）', dx.d && dx.d.n === 121 && dx.d.last.t === '2026-12-16' && dx.d.last.c === dx.price && dx.price !== 22100 && dx.d.last.o === 23010 && dx.d.last.h === 23900 && dx.d.last.l === 22000 && dx.leg.indexOf(dx.want) >= 0, { last: dx.d && dx.d.last, n: dx.d && dx.d.n, price: dx.price, leg: dx.leg });
      check('T7 沒有 pageerror（加權指數）', p3.errors.length === 0, p3.errors);
      await p3.page.close();
      delete IDX_D1X.taiex;
    })();
  } finally { await ctx.close(); }
  // ── 台指期（夜盤 22:00）：有「1分」鈕；1分 用走勢圖本來就抓的好幾天 1 分K、5分 用它合成接上；都不抓 1分／5分歷史；「大圖」（5分）看 5 分K
  {
    IDX_D1X.txf = { ts: '2026-12-16', open: 22990, high: 23120, low: 22900, close: 22950, volume: 88000, ref: 23000, closeTime: '13:45' };   // 日K 已經有今天（12/16）日盤那根
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, time: '2026-12-16T22:00:00+08:00', url: '/?embed=chart&kver=v1&code=IDX_TXF&name=' + q('台指期近月') + '&tf=trend' });
    const urls = [];
    page.on('request', (r) => { const x = r.url(); if (x.startsWith(base)){ const u = new URL(x); if (u.pathname.startsWith('/api/')) urls.push(u.pathname + u.search); } });
    try {
      // 底下的 5 分K 也要先載完（還在載的時候選 5分，小 K 線借不到、會自己抓一份——那是可以的，但這裡要驗「借」）
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length === 420 && !!tvState.daily && currentChart.tf === 'm5' && Array.isArray(currentChart.rawBars) && currentChart.rawBars.length > 0 && !currentChart.loadingToken, null, 15000);
      await spin(page, 1000);
      const nT = urls.length;
      await page.click('#tvLowTabs [data-tv-low="k"]');
      await spin(page, 1000);
      const t0 = { tfs: await tfBtns(page), d: await page.evaluate(() => tvMkDebug()) };
      check('T7 台指期：週期鈕 1分｜5分｜日（有 1 分K）、預設日K 畫出來', t0.tfs === '1分|5分|日*' && t0.d && t0.d.tf === 'daily' && t0.d.n >= 120, { tfs: t0.tfs, n: t0.d && t0.d.n });
      check('T7 台指期夜盤（22:00）「日」：12/16 那根（日盤收 22,950、量 88,000）不被夜盤的價格蓋掉（夜盤算下一個交易日）、不多接一根', t0.d && t0.d.n === 121 && t0.d.last.t === '2026-12-16' && t0.d.last.c === 22950 && t0.d.last.v === 88000 && t0.d.last.h === 23120, t0.d && { last: t0.d.last, n: t0.d.n });
      await page.click('#tvLow [data-tv-mkset]');
      await spin(page, 300);
      const few = await page.evaluate(() => { const v = document.querySelector('#tvMkSet [data-mk-v="5"]'), v4 = document.querySelector('#tvMkSet [data-mk-v="4"]'); return { t: v && v.textContent, tip: v && v.title, t4: v4 && v4.textContent }; });
      check('T7 台指期日K 只有 121 根：均線設定 MA240 那列寫「資料不足」（滑鼠移上去：只有幾根）、MA120 照寫數字', few.t === '資料不足' && /只有 121 根/.test(few.tip || '') && /\d/.test(few.t4 || ''), few);
      await page.click('#tvMkSet [data-tv-mkx]');
      await spin(page, 300);
      await page.click('#tvLow [data-tv-mktf="m1"]');
      await spinUntil(page, () => tvMkDebug() && tvMkDebug().tf === 'm1', null, 5000);
      const t1 = await page.evaluate(() => ({ d: tvMkDebug(), raw: tvState.raw.length, leg: document.getElementById('tvMkLeg').textContent }));
      const M1 = IDX.txf.m1, clT = M1.map(C);
      check('T7 台指期 1分：就是走勢圖抓的 1 分K（日盤＋夜盤 720 根）、最後一根 21:59、均線值對', t1.d.n === M1.length && t1.raw === M1.length && t1.d.last.c === M1[M1.length - 1].close && t1.d.last.t === M1[M1.length - 1].ts && /22:00/.test(t1.leg) && maBad(t1.d, clT, t1.leg).length === 0, { n: t1.d.n, raw: t1.raw, last: t1.d.last, leg: t1.leg, bad: maBad(t1.d, clT, t1.leg) });
      await page.click('#tvLow [data-tv-mktf="m5"]');
      await spinUntil(page, () => tvMkDebug() && tvMkDebug().tf === 'm5', null, 5000);
      await spin(page, 1000);
      const t5 = await page.evaluate(() => tvMkDebug());
      const tail = M1.slice(-5), w = { t: tail[0].ts, o: tail[0].open, h: Math.max(...tail.map((x) => x.high)), l: Math.min(...tail.map((x) => x.low)), c: tail[4].close, v: tail.reduce((s, x) => s + x.volume, 0) };
      check('T7 台指期 5分：最後一根（21:55）＝走勢圖 1 分K 21:55～21:59 合成（開高低收量）', t5.tf === 'm5' && t5.last.t === w.t && t5.last.o === w.o && t5.last.h === w.h && t5.last.l === w.l && t5.last.c === w.c && t5.last.v === w.v, { last: t5.last, w });
      check('T7 台指期 1分／5分／日：沒有 bars1mrange／bars5range／force／/api/bars/、5 分K 最多抓一次', since(urls, nT, /bars1mrange|bars5range|bars5ext|force|\/api\/bars\//).length === 0 && since(urls, nT, /idx-bars\/txf\?tf=5m/).length <= 1, { u: urls.slice(nT), mk: await page.evaluate(() => tvState.mk && Object.keys(tvState.mk)), under: await page.evaluate(() => [currentChart.tf, !!currentChart.loadingToken]) });
      await page.click('#tvLow [data-tv-mkbig]');
      await spinUntil(page, () => !tvOn() && currentChart.tf === 'm5' && !currentChart.loadingToken, null, 15000);
      const gb = await page.evaluate(() => ({ tvOn: tvOn(), tf: chartStateForParent().tf }));
      check('T7 台指期按「大圖」（小 K 線是 5分）：收走勢圖、看 5 分K', !gb.tvOn && gb.tf === 'm5', gb);
      check('T7 台指期：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); delete IDX_D1X.txf; }
  }
  // ── 看盤版面格子（tv-M，700×460 蔡老師版）：K線圖分頁、⚙均線面板都在格子（走勢圖）裡
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 700, height: 460 }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&compact=1&kver=wen&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0 && !!tvState.daily, null, 15000);
      await page.click('#tvLowTabs [data-tv-low="k"]');
      await spin(page, 800);
      await page.click('#tvLow [data-tv-mkset]');
      await spin(page, 300);
      const s = await page.evaluate(() => { const root = document.getElementById('tvRoot'), R = root.getBoundingClientRect(), p = document.getElementById('tvMkSet'), r = p.getBoundingClientRect(), cv = document.getElementById('tvMkCv').getBoundingClientRect();
        return { lay: root.dataset.lay, d: tvMkDebug(), noCover: r.right <= cv.left + 1 || r.left >= cv.right - 1 || r.bottom <= cv.top + 1 || r.top >= cv.bottom - 1, vis: !p.hidden, inside: r.left >= R.left - 1 && r.right <= R.right + 1 && r.top >= R.top - 1 && r.bottom <= R.bottom + 1, cv: [Math.round(cv.width), Math.round(cv.height)], hs: document.documentElement.scrollWidth <= innerWidth }; });
      check('T7 格子 tv-M 700×460：小 K 線畫出來（日K）、畫布夠大、⚙均線面板在格子裡、沒有橫向捲動', s.lay === 'tv-M' && s.d && s.d.tf === 'daily' && s.d.n > 100 && s.cv[0] > 150 && s.cv[1] > 60 && s.vis && s.inside && s.hs, Object.assign({}, s, { d: s.d && { tf: s.d.tf, n: s.d.n } }));
      check('T7 格子 tv-M：⚙均線面板放在右欄左邊，不蓋住小 K 線', s.noCover, s);
      await shot(page, 't7_board_minik');
      // 6 條均線全開（上面那行變三行）→ 換 5分：畫布照那一格「寫完上面那行之後」的大小畫（不被拉扁、滑鼠對得準）
      for (const i of [1, 4, 5]) await page.click('#tvMkSet [data-mk-on="' + i + '"]');
      await page.click('#tvMkSet [data-tv-mkx]');
      await page.click('#tvLow [data-tv-mktf="m5"]');
      await spin(page, 100);
      // 2026-12-17 使用者：1分、5分、日的均線各記各的——日K 開滿 6 條，換 5分還是 5分自己的（預設 3 條），不跟著變；再在 5分裡自己開滿 6 條
      const own5 = await page.evaluate(() => { const d = tvMkDebug(), ls = JSON.parse(localStorage.getItem('chartTvMk') || 'null'); return { tf: d && d.tf, on: d && d.ma.filter((x) => x.on).length, dailyOn: ls && ls.mas && ls.mas.daily.filter((x) => x.on).length, m5On: ls && ls.mas && ls.mas.m5.filter((x) => x.on).length }; });
      check('T7 均線各週期各記各的：日K 開滿 6 條，換 5分還是 5分自己的 3 條（日K 那份照樣 6 條）', own5.tf === 'm5' && own5.on === 3 && own5.dailyOn === 6 && own5.m5On === 3, own5);
      await page.click('#tvLow [data-tv-mkset]');
      for (const i of [1, 4, 5]) await page.click('#tvMkSet [data-mk-on="' + i + '"]');
      await page.click('#tvMkSet [data-tv-mkx]');
      await spin(page, 100);
      const rs = await page.evaluate(() => { const cv = document.getElementById('tvMkCv'), w = cv.parentElement, dpr = window.devicePixelRatio || 1; return { tf: tvMkDebug() && tvMkDebug().tf, on: tvMkDebug() && tvMkDebug().ma.filter((x) => x.on).length, cvW: cv.width, cvH: cv.height, wrapW: w.clientWidth, wrapH: w.clientHeight, dpr, wh: tvState.mkWH, legH: Math.round(document.getElementById('tvMkLeg').getBoundingClientRect().height) }; });
      check('T7 格子 6 條均線換 5分（上面那行變好幾行）：畫布大小＝那一格現在的大小（不被拉扁）', rs.tf === 'm5' && rs.on === 6 && rs.legH > 20 && rs.cvH === Math.round(rs.wrapH * rs.dpr) && rs.cvW === Math.round(rs.wrapW * rs.dpr) && rs.wh && rs.wh[1] === rs.wrapH, rs);
      check('T7 格子：沒有 pageerror', errors.length === 0, errors);
      // 跨裝置同步只改到小 K 線設定（chartTvMk）：格子不要整頁重開（不重抓、不碰 /api/bars/），小 K 線下一次畫就照新的
      let navs = 0;
      page.on('framenavigated', (f) => { if (f === page.mainFrame()) navs++; });
      const cs0 = await page.evaluate(() => { const kv = csyncSnap(), o = JSON.parse(kv.chartTvMk || '{}'); o.tf = 'daily'; kv.chartTvMk = JSON.stringify(o); const r = csyncApply({ at: Date.now(), dev: 'test', kv });
        return { r, applied: localStorage.getItem('csyncApplied'), reload: sessionStorage.getItem('csyncReload'), tf: tvMkDebug() && tvMkDebug().tf }; });
      await spin(page, 1500);
      check('T7 同步只改到 chartTvMk（週期 5分→日）：格子不整頁重開、小 K 線馬上照新的畫', cs0.r === true && navs === 0 && !cs0.applied && !cs0.reload && cs0.tf === 'daily' && await page.evaluate(() => tvOn()), Object.assign({ navs }, cs0));
      // 在設定裡打期數時按 Esc：只關設定（不要傳到整頁把走勢圖／K 線圖關掉）
      await page.click('#tvLow [data-tv-mkset]');
      await spin(page, 300);
      await page.focus('#tvMkSet [data-mk-p="2"]');
      await page.keyboard.press('Escape');
      await spin(page, 300);
      const esc = await page.evaluate(() => ({ hid: document.getElementById('tvMkSet').hidden, st: tvState.mkSet, tv: tvOn(), tf: chartStateForParent().tf, pressed: (document.querySelector('#tvLow [data-tv-mkset]') || { getAttribute: () => null }).getAttribute('aria-pressed') }));
      check('T7 格子：在均線設定裡按 Esc＝只關設定，走勢圖還開著', esc.hid && !esc.st && esc.tv && esc.tf === 'trend' && esc.pressed === 'false', esc);
      const navP = page.waitForEvent('framenavigated', { timeout: 10000 }).then(() => true, () => false);
      await page.evaluate(() => { const kv = csyncSnap(); kv.chartTestKey = '1'; csyncApply({ at: Date.now() + 1, dev: 'test', kv }); });
      check('T7 對照：同步改到別的 K 線設定（chartTestKey）照舊整頁重開', await navP);
    } finally { await context.close(); }
  }
  // ── 手機個股頁 iframe（iPhone 13 直的 tv-S）：設定面板在畫面裡、沒有橫向捲動、字 ≥ 14px、手指點得動；點小 K 線有十字線、2 秒後收；
  //    1分 抓不到（假後端沒有 2330 的 1 分K 歷史）照畫今天的、寫「抓不到」，30 秒內不再問；橫過來（tv-XS）設定面板收起來
  {
    const { context, page, errors, reqs } = await openPage(browser, { device: devices['iPhone 13'], url: '/?embed=chart&kver=v1&code=2330&name=' + q('台積電') + '&compact=1&mobile=1&tf=mtrend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0 && !!tvState.daily, null, 15000);
      await page.tap('#tvLowTabs [data-tv-low="k"]');
      await spin(page, 600);
      await page.tap('#tvLow [data-tv-mkset]');
      await spin(page, 300);
      const s = await page.evaluate(() => { const p = document.getElementById('tvMkSet'), r = p.getBoundingClientRect(), R = document.getElementById('tvRoot').getBoundingClientRect(), n = p.querySelector('input[type=number]'), b = document.querySelector('#tvLow [data-tv-mkbig]'), cb = p.querySelector('input[type=checkbox]').getBoundingClientRect();
        return { lay: document.getElementById('tvRoot').dataset.lay, vw: [innerWidth, innerHeight], vis: !p.hidden, inside: r.left >= R.left - 1 && r.right <= R.right + 1 && r.top >= R.top - 1 && r.bottom <= R.bottom + 1,
          inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, noHS: document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth, pFit: p.scrollWidth <= p.clientWidth + 1,
          fs: parseFloat(getComputedStyle(p).fontSize), nfs: parseFloat(getComputedStyle(n).fontSize), bfs: parseFloat(getComputedStyle(b).fontSize), cb: [Math.round(cb.width), Math.round(cb.height)] }; });
      check('T7 手機 iPhone 13（tv-S）：設定面板在走勢圖裡、整個在畫面裡、沒有橫向捲動（頁面、面板）、字 ≥ 14px（輸入框 16px）、上面的鈕 ≥ 14px', s.lay === 'tv-S' && s.vis && s.inside && s.inView && s.noHS && s.pFit && s.fs >= 14 && s.nfs >= 16 && s.bfs >= 14, s);
      await page.tap('#tvMkSet [data-mk-on="1"]');
      await spin(page, 300);
      const tp = await page.evaluate(() => ({ on: tvMkDebug().ma[1].on, leg: document.getElementById('tvMkLeg').textContent, ls: __mkLS().ma[1].on }));
      check('T7 手機：手指點 MA10 的勾 → 馬上開、上面那行多 MA10、存起來', tp.on === true && tp.ls === true && /MA10 \d/.test(tp.leg), tp);
      await page.tap('#tvMkSet [data-tv-mkx]');
      await spin(page, 300);
      const r = await page.evaluate(() => { const c = document.getElementById('tvMkCv').getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2 }; });
      await page.touchscreen.tap(r.x, r.y);
      await spin(page, 300);
      const t1 = await page.evaluate(() => ({ hov: !!tvState.mkHov, tv: tvOn() }));
      await spin(page, 2500);
      const t2 = await page.evaluate(() => ({ hov: !!tvState.mkHov }));
      check('T7 手機：點小 K 線＝十字線（不跳走），2 秒後收起來', t1.hov && t1.tv && !t2.hov, { t1, t2 });
      if (!t1.tv){ await page.evaluate(() => chartGoTf('trend')); await spinUntil(page, () => tvOn() && !!document.querySelector('#tvLow [data-tv-mktf]'), null, 8000); }   // 跳走了也要接著驗下面的
      await shot(page, 't7_phone_minik');
      // 1分 後端說沒有歷史（假後端 2330 的 /api/bars1mrange 回空的）：照畫今天走勢圖的 1 分K、寫「沒有 1 分K 歷史，只畫今天」；空的不算失敗，不再問（2026-12-17 修正：原本每 30 秒一直問）
      const k1 = () => reqs['/api/bars1mrange/2330'] || 0, b0 = reqs['/api/bars/2330'] || 0;
      await page.tap('#tvLow [data-tv-mktf="m1"]');
      await spin(page, 1500);
      const f1 = await page.evaluate(() => { const st = document.getElementById('tvMkSt'); return { d: tvMkDebug(), msg: st && !st.hidden ? st.textContent : '' }; });
      const c1 = k1();
      await spin(page, 24000);
      const c25 = k1();
      await spin(page, 40000);
      const c65 = k1();
      check('T7 手機 1分 後端說沒有歷史：照畫今天的 91 根、寫「沒有 1 分K 歷史，只畫今天」', f1.d && f1.d.tf === 'm1' && f1.d.n === 91 && f1.msg === '沒有 1 分K 歷史，只畫今天', { d: f1.d && { tf: f1.d.tf, n: f1.d.n }, msg: f1.msg });
      check('T7 手機 1分 後端說沒有：65 秒內只問 1 次（空的不是失敗，不定時重問）、沒有 /api/bars/', c1 === 1 && c25 === 1 && c65 === 1 && (reqs['/api/bars/2330'] || 0) === b0, { c1, c25, c65, bars: (reqs['/api/bars/2330'] || 0) - b0 });
      await page.tap('#tvLow [data-tv-mktf="m1"]');   // 使用者自己再按一次「1分」＝再問一次
      await spin(page, 1500);
      check('T7 手機：再按一次「1分」＝重問一次（使用者自己按的）', k1() === 2, { n: k1() });
      // 橫過來（手機殼在 iframe 的 body 加 chart-land → tv-XS 只剩走勢圖）：開著的設定面板收起來
      await page.tap('#tvLow [data-tv-mkset]');
      await spin(page, 300);
      await page.evaluate(() => { document.body.classList.add('chart-land'); redrawAll(); });
      await spin(page, 600);
      const xs = await page.evaluate(() => ({ lay: document.getElementById('tvRoot').dataset.lay, hid: document.getElementById('tvMkSet').hidden, st: tvState.mkSet }));
      await page.evaluate(() => { document.body.classList.remove('chart-land'); redrawAll(); });
      await spin(page, 600);
      const back = await page.evaluate(() => ({ lay: document.getElementById('tvRoot').dataset.lay, d: !!tvMkDebug() }));
      check('T7 手機橫過來（tv-XS）：設定面板收起來；轉回來（tv-S）小 K 線照畫', xs.lay === 'tv-XS' && xs.hid && !xs.st && back.lay === 'tv-S' && back.d, { xs, back });
      check('T7 手機：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // ── 1分 歷史抓不到（後端 HTTP 500）：不能每 30 秒一直問（等於定時問後端）——30、60、120 秒後再試，4 次都不行就停、寫「點「1分」再試」；
  //    重試的時候今天的 K 棒照畫（不要整張變空白）；使用者按「1分」才重來。順便驗右邊那一欄寫得下七位數的量（2026-12-17 檢查：110,715 被切成 110,71）
  {
    M1R['2317'] = { fail: true };
    const { context, page, errors, reqs } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&kver=v1&code=2317&name=' + q('鴻海') + '&tf=daily' });
    try {
      await spinUntil(page, () => typeof currentChart === 'object' && currentChart.tf === 'daily' && Array.isArray(currentChart.bars) && currentChart.bars.length > 100 && !currentChart.loadingToken, null, 25000);
      await page.click('#cmTvTab');
      await spinUntil(page, () => tvOn() && tvDebug() && tvDebug().bars.length === 86 && !!tvState.daily, null, 15000);
      await page.click('#tvLowTabs [data-tv-low="k"]');
      await spin(page, 1000);
      const vl = await page.evaluate(() => { const cv = document.getElementById('tvMkCv'), c = cv.getContext('2d'), g = tvState.mkG, s = tvState.mkSer; let vm = 0; for (let i = g.start; i < s.bars.length; i++) vm = Math.max(vm, s.bars[i].v); const t = txN(vm); return { tf: s.tf, t, right: Math.round(g.R + 4 + c.measureText(t).width), w: cv.clientWidth }; });
      check('T7 右邊刻度那一欄夠寬：量的最大值（' + vl.t + '）整個寫得下、不被畫布邊切掉', vl.tf === 'daily' && vl.t === '1,234,567' && vl.right <= vl.w, vl);
      const k = () => (M1R['2317'].qs || []).length, b0 = reqs['/api/bars/2317'] || 0;
      const st = () => page.evaluate(() => { const s = document.getElementById('tvMkSt'), d = tvMkDebug(); return { n: d ? d.n : 0, msg: s && !s.hidden ? s.textContent : '' }; });
      await page.click('#tvLow [data-tv-mktf="m1"]');
      const at = {}, minN = [];
      for (let t = 5; t <= 380; t += 5){ await spin(page, 5000); const x = await st(); at[t] = k(); minN.push(x.n); if (t === 5) at.msg5 = x.msg; if (t === 300) at.msg300 = x.msg; }
      check('T7 1分 抓不到（HTTP 500）：0、30、60＋、120＋ 秒後各試一次（25 秒 1 次、60 秒 2 次、85 秒 2 次、110 秒 3 次、205 秒 3 次、240 秒 4 次），之後停（380 秒還是 4 次）',
        at[25] === 1 && at[60] === 2 && at[85] === 2 && at[110] === 3 && at[205] === 3 && at[240] === 4 && at[300] === 4 && at[380] === 4, at);
      check('T7 1分 抓不到：重試的時候今天的 86 根一直照畫（不會整張變空白）、先寫「抓不到 1 分K，稍後再試」、停了寫「抓不到 1 分K（點「1分」再試）」',
        Math.min(...minN) === 86 && at.msg5 === '抓不到 1 分K，稍後再試' && at.msg300 === '抓不到 1 分K（點「1分」再試）', { minN: [...new Set(minN)], msg5: at.msg5, msg300: at.msg300 });
      M1R['2317'].fail = false;   // 後端好了（但這一檔沒有 1 分K 歷史＝空的）
      await page.click('#tvLow [data-tv-mktf="m1"]');
      await spin(page, 1500);
      const rr = await st();
      check('T7 1分 停了之後按「1分」＝馬上再問一次（後端好了、回空的 → 寫「沒有 1 分K 歷史，只畫今天」）', k() === 5 && rr.n === 86 && rr.msg === '沒有 1 分K 歷史，只畫今天', Object.assign({ k: k() }, rr));
      check('T7 1分 抓不到的整段：沒有 /api/bars/（永豐訂閱）', (reqs['/api/bars/2317'] || 0) === b0, { bars: (reqs['/api/bars/2317'] || 0) - b0 });
      check('T7 1分 抓不到：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); delete M1R['2317']; }
  }
  // ── 1分 後端歷史還在回補（bootstrap.history_ok=false、只給今天的）：先畫今天的、寫「歷史回補中」，每 30 秒帶 fresh 再問，補好了就接上前一天（原本只抓一次、之後一直只有今天）
  {
    M1R['3034'] = { pend: 2 };
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&kver=v1&code=3034&name=' + q('聯詠') + '&tf=daily' });
    try {
      await spinUntil(page, () => typeof currentChart === 'object' && currentChart.tf === 'daily' && Array.isArray(currentChart.bars) && currentChart.bars.length > 100 && !currentChart.loadingToken, null, 25000);
      await page.click('#cmTvTab');
      await spinUntil(page, () => tvOn() && tvDebug() && tvDebug().bars.length === 91 && !!tvState.daily, null, 15000);
      await page.click('#tvLowTabs [data-tv-low="k"]');
      await spin(page, 800);
      await page.click('#tvLow [data-tv-mktf="m1"]');
      await spin(page, 1500);
      const st = () => page.evaluate(() => { const s = document.getElementById('tvMkSt'), d = tvMkDebug(); return { n: d ? d.n : 0, days: d ? [...new Set(tvState.mkSer.bars.map((b) => taipeiDateStr(b.t)))].length : 0, msg: s && !s.hidden ? s.textContent : '' }; });
      const qs = () => (M1R['3034'].qs || []).slice();
      const a1 = await st(), q1 = qs();
      await spin(page, 23000);
      const q25 = qs();
      await spin(page, 15000);
      const a40 = await st(), q40 = qs();
      await spin(page, 40000);
      const a80 = await st(), q80 = qs();
      await spin(page, 60000);
      const q140 = qs();
      check('T7 1分 後端回補中：先畫今天的 91 根、寫「1 分K 歷史回補中…」', a1.n === 91 && a1.days === 1 && a1.msg === '1 分K 歷史回補中…' && q1.length === 1, { a1, q1 });
      check('T7 1分 後端回補中：30 秒後帶 fresh 再問（25 秒 1 次、40 秒 2 次 ?fresh=1）、還在回補照寫', q25.length === 1 && q40.length === 2 && q40[1] === '?fresh=1' && a40.msg === '1 分K 歷史回補中…' && a40.n === 91, { q25, q40, a40 });
      check('T7 1分 回補好了：接上前一天（265＋91 根、兩天）、字收起來；之後不再問', q80.length === 3 && a80.n === 265 + 91 && a80.days === 2 && a80.msg === '' && q140.length === 3, { q80, a80, q140 });
      check('T7 1分 回補中：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); delete M1R['3034']; }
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
  {   // 2026-12-17 使用者（凌群走勢圖黃線 12:00 以後才有）：1 分K 第一根 10:00 才有（後端那時才開始記）→ 開盤到 10:00 用 Yahoo 5 分K 補畫；不問永豐
    const { context, page, errors, reqs } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2603&name=' + q('長榮') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvDebug === 'function' && tvDebug() && tvDebug().gap && tvDebug().pts.length > 80, null, 25000);
      await spin(page, 60000);
      const g = await page.evaluate(() => {
        const m = tvDebug(), live = m.bars.filter((b) => !b.est), est = m.bars.filter((b) => b.est);
        const liveV = live.reduce((a, b) => a + b.volume, 0), estV = est.reduce((a, b) => a + b.volume, 0);
        return { gap: m.gap, n: m.bars.length, nEst: est.length, firstSlot: tvSlot(m.sess, m.bars[0].ts), startsAtOpen: m.startsAtOpen, open: m.open, exactAvg: m.exactAvg, ip: m.io && Math.round(m.io.ip * 10) / 10, io: m.io && m.io.i + m.io.o, liveV, estV, sumV: m.sumV,
          minsEst: m.mins ? m.mins.filter((x) => x.ts < live[0].ts).length : -1, ptsLen: m.pts.length, note: document.getElementById('tvNote').textContent, ioTitle: document.getElementById('tvIo').title, mono: m.pts.every((p, i) => !i || p[0] > m.pts[i - 1][0]) };
      });
      check('T9 補洞：1 分K 10:00 才有 → 09:05～09:59 用 Yahoo 5 分K 補（假 1 分K 55 根、連續、時間遞增），標「10:00 起」', g.gap && g.gap.from === '10:00' && g.nEst === 55 && g.firstSlot === 5 && g.mono && g.ptsLen === 55 + 31, g);
      check('T9 補洞：開盤價＝Yahoo 第一根的開盤 204（黃線從開盤價起頭）、量平分加總＝5 分K 的量、均價改標估', g.open === 204 && g.startsAtOpen && Math.abs(g.estV - [110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 210].reduce((a, b) => a + b, 0)) < 1e-6 && g.exactAvg === false, g);
      check('T9 補洞：內外盤只算 1 分K 那段（內 40.0%）、提示寫「只算 10:00 之後」；補的不進「每分鐘彙總」；總量＝補的＋1 分K', g.ip === 40 && g.io > 0 && /10:00/.test(g.ioTitle) && g.minsEst === 0 && Math.abs(g.sumV - (g.liveV + g.estV)) < 1e-6, g);
      check('T9 補洞：畫面寫「用 Yahoo 5 分K 補畫」、說明價格是收盤連線', /Yahoo 5 分K 補畫/.test(g.note) && /10:00/.test(g.note), g.note);
      // 底下的主 K 線自己也會抓 5 分K／永豐（跟走勢圖補洞無關）：這裡只看 Yahoo 5 分K 全頁只抓一次（跟 K 線共用 10 分鐘快取）、補洞本身只呼叫 fetchM5Ext（不問永豐）
      check('T9 補洞：Yahoo 5 分K（/api/bars5ext）全頁只抓一次（走勢圖補洞跟 K 線共用快取）、疊圖要的 bars1mrange 最多一次', (reqs['/api/bars5ext/2603'] || 0) === 1 && (reqs['/api/bars1mrange/2603'] || 0) <= 1, { ext: reqs['/api/bars5ext/2603'], r1: reqs['/api/bars1mrange/2603'] });
      await shot(page, 't9_gapfill');
      check('T9 補洞：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {   // 開盤就有 1 分K 的（2330）：不補、不抓 Yahoo
    const { context, page, errors, reqs } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvDebug === 'function' && tvDebug() && tvDebug().pts.length > 50, null, 20000);
      await spin(page, 30000);
      const g = await page.evaluate(() => { const m = tvDebug(); return { gap: m.gap, est: m.bars.filter((b) => b.est).length, exactAvg: m.exactAvg }; });
      check('T9 補洞：開盤就有 1 分K（2330）→ 不補、均價照樣精確', g.gap === null && g.est === 0 && g.exactAvg === true, { g });
      check('T9 補洞：2330 沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {   // 2026-12-17 使用者：小 K 線視窗滾輪放大縮小（以滑鼠為中心）、左鍵按住拖＝平移、連點兩下回預設；不多問任何網址
    const { context, page, errors, reqs } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&kver=v1&code=3034&name=' + q('聯詠') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvMkDebug === 'function' && tvState.on, null, 20000);
      await page.click('#tvLowTabs [data-tv-low="k"]');
      await spinUntil(page, () => { const d = tvMkDebug(); return !!(d && d.n > 100 && d.g); }, null, 20000);
      await spin(page, 500);
      const cv = await page.evaluate(() => { const r = document.getElementById('tvMkCv').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
      const st = () => page.evaluate(() => { const d = tvMkDebug(); return d && { vis: d.g.vis, end: d.g.end, len: d.g.len, z: d.z.daily || 0, endT: d.endT, tf: d.tf }; });
      const net0 = Object.keys(reqs).filter((k) => /^\/api\//.test(k)).reduce((a, k) => a + reqs[k], 0);
      const cx = cv.x + cv.w * 0.5, cy = cv.y + cv.h * 0.4;
      const s0 = await st();
      await page.mouse.move(cx, cy); await page.mouse.wheel(0, -100); await spin(page, 500);
      const s1 = await st();
      await page.mouse.wheel(0, -100); await spin(page, 500);
      const s2 = await st();
      check('T9 小 K 線滾輪往前＝放大（看的根數變少、2 次越來越少、不少於 10 根）', s0.vis > s1.vis && s1.vis > s2.vis && s2.vis >= 10 && s2.z === s2.vis, { s0, s1, s2 });
      await page.mouse.wheel(0, 100); await spin(page, 500);
      const s3 = await st();
      check('T9 小 K 線滾輪往後＝縮小（根數變多）', s3.vis > s2.vis, { s2, s3 });
      await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 60, cy, { steps: 4 }); await page.mouse.move(cx + 120, cy, { steps: 4 }); await page.mouse.up(); await spin(page, 500);
      const s4 = await st();
      check('T9 小 K 線左鍵按住往右拖＝平移看比較早的（右邊那一根往前、根數不變、endT 有記）', s4.end < s3.end && s4.vis === s3.vis && s4.endT !== null, { s3, s4 });
      await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 300, cy, { steps: 8 }); await page.mouse.move(cx - 600, cy, { steps: 8 }); await page.mouse.up(); await spin(page, 500);
      const s5 = await st();
      check('T9 小 K 線往左拖回去＝最新一根（不會拖過頭、endT 清掉）', s5.end === s5.len && s5.endT === null, { s5 });
      await page.mouse.dblclick(cx, cy); await spin(page, 500);
      const s6 = await st();
      check('T9 小 K 線連點兩下＝回預設（滾輪調的根數清掉、回到最新一根）', s6.z === 0 && s6.end === s6.len && s6.endT === null && s6.vis === s0.vis, { s0, s6 });
      const net1 = Object.keys(reqs).filter((k) => /^\/api\//.test(k)).reduce((a, k) => a + reqs[k], 0);
      check('T9 小 K 線縮放／平移：沒有多問任何 /api/ 網址（只在放大到超過手上的根數才會補抓長日K，這裡沒有）', net1 - net0 <= 4, { net0, net1 });
      check('T9 小 K 線縮放／平移：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {   // 2026-12-17 使用者：小 K 線加布林通道（期數、倍數、上下軌／中軌顏色可設，1分／5分／日各記各的）
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&kver=v1&code=3034&name=' + q('聯詠') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvMkDebug === 'function' && tvState.on, null, 20000);
      await page.click('#tvLowTabs [data-tv-low="k"]');
      await spinUntil(page, () => { const d = tvMkDebug(); return !!(d && d.n > 100 && d.bb); }, null, 20000);
      await spin(page, 500);
      const calc = (p, k) => page.evaluate((a) => { const p = a[0], k = a[1], cl = tvState.mkSer.bars.map((b) => b.c), x = cl.slice(-p), m = x.reduce((s, v) => s + v, 0) / p, sd = Math.sqrt(x.reduce((s, v) => s + (v - m) * (v - m), 0) / p), d = tvMkDebug().bb; return { want: [m + k * sd, m, m - k * sd], got: [d.up, d.mid, d.lo], p: d.p, k: d.k, on: d.on }; }, [p, k]);
      const near = (r) => r.want.every((w, i) => r.got[i] !== null && Math.abs(w - r.got[i]) < 1e-6);
      const a0 = await calc(20, 2);
      check('T9 小 K 線布林：預設開、20 期 2 倍標準差（母體標準差），上軌＞中軌＞下軌、數值對', a0.on && a0.p === 20 && a0.k === 2 && near(a0) && a0.got[0] > a0.got[1] && a0.got[1] > a0.got[2], a0);
      const r0 = await mkRedraw(page), leg0 = await page.evaluate(() => document.getElementById('tvMkLeg').textContent);
      check('T9 小 K 線布林：畫布上畫了上下軌（#cbd5e1）、中軌（#94a3b8）；上面那行寫 BB(20,2) 上 中 下', (r0.stroke['#cbd5e1'] || 0) >= 2 && (r0.stroke['#94a3b8'] || 0) >= 1 && /BB\(20,2\) 上 .+中 .+下/.test(leg0), { s: r0.stroke, leg: leg0.slice(0, 200) });
      await page.click('#tvLow [data-tv-mkset]'); await spin(page, 300);
      const setv = (sel, v) => page.evaluate((a) => { const c = document.querySelector('#tvMkSet ' + a[0]); c.value = a[1]; c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);
      await setv('[data-bb-p]', '10'); await spin(page, 300);
      await setv('[data-bb-k]', '1.5'); await spin(page, 300);
      const a1 = await calc(10, 1.5);
      check('T9 小 K 線布林：期數改 10、倍數改 1.5 馬上套用、數值對', a1.p === 10 && a1.k === 1.5 && near(a1), a1);
      await setv('[data-bb-p]', '1'); await setv('[data-bb-k]', '9'); await spin(page, 300);
      const inv = await page.evaluate(() => ({ p: document.querySelector('#tvMkSet [data-bb-p]').value, k: document.querySelector('#tvMkSet [data-bb-k]').value, bb: tvMkDebug().bb }));
      check('T9 小 K 線布林：期數 1、倍數 9 不合法 → 留原本的（10、1.5）', inv.p === '10' && inv.k === '1.5' && inv.bb.p === 10 && inv.bb.k === 1.5, inv);
      await setv('[data-bb-c]', '#ff00ff'); await setv('[data-bb-cm]', '#00ffff'); await spin(page, 300);
      const r1 = await mkRedraw(page), v1 = await page.evaluate(() => ({ v: document.querySelector('#tvMkSet [data-bb-v]').textContent, ls: JSON.parse(localStorage.getItem('chartTvMk')) }));
      check('T9 小 K 線布林：上下軌改洋紅、中軌改青色 → 畫布照新顏色畫、舊顏色沒了；設定那列後面寫上中下軌的值；記在 chartTvMk（只動日K 那份）',
        (r1.stroke['#ff00ff'] || 0) >= 2 && (r1.stroke['#00ffff'] || 0) >= 1 && !r1.stroke['#cbd5e1'] && !r1.stroke['#94a3b8'] && /上 .+中 .+下/.test(v1.v) && v1.ls.bb.c === '#ff00ff' && v1.ls.bbs.daily.p === 10 && v1.ls.bbs.m5.p === 20 && v1.ls.bbs.m1.k === 2, { s: r1.stroke, v: v1.v, bbs: v1.ls.bbs });
      // 換 5分：自己的布林（預設）不跟著日K 變；換回日K 還是 10／1.5／洋紅
      await page.click('#tvLow [data-tv-mktf="m5"]'); await spin(page, 1500);
      const m5 = await page.evaluate(() => { const d = tvMkDebug(); return d && { tf: d.tf, bb: d.bb && { on: d.bb.on, p: d.bb.p, k: d.bb.k, c: d.bb.c }, title: document.querySelector('#tvMkSet .tv-mks-h b').textContent, p: document.querySelector('#tvMkSet [data-bb-p]').value }; });
      check('T9 小 K 線布林各週期各記各的：5分還是預設（20、2 倍、#cbd5e1），設定面板標題寫 5 分K、輸入框是 20', m5 && m5.tf === 'm5' && m5.bb.on && m5.bb.p === 20 && m5.bb.k === 2 && m5.bb.c === '#cbd5e1' && /5 分K/.test(m5.title) && m5.p === '20', m5);
      await page.click('#tvLow [data-tv-mktf="daily"]'); await spin(page, 800);
      const d2 = await page.evaluate(() => { const d = tvMkDebug(); return d && { tf: d.tf, bb: { p: d.bb.p, k: d.bb.k, c: d.bb.c } }; });
      check('T9 小 K 線布林：換回日K 還是自己的（10、1.5、洋紅）', d2 && d2.tf === 'daily' && d2.bb.p === 10 && d2.bb.k === 1.5 && d2.bb.c === '#ff00ff', d2);
      // 關掉：不畫、價格範圍不含它、上面那行沒有 BB；存起來
      await page.evaluate(() => { const c = document.querySelector('#tvMkSet [data-bb-on]'); c.checked = false; c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new Event('change', { bubbles: true })); });
      await spin(page, 300);
      const r2 = await mkRedraw(page), off = await page.evaluate(() => ({ leg: document.getElementById('tvMkLeg').textContent, on: tvMkDebug().bb.on, ls: JSON.parse(localStorage.getItem('chartTvMk')).bbs.daily.on, rows: [...document.querySelectorAll('#tvMkSet .tv-mks-bb.off, #tvMkSet .tv-mks-bb2.off')].length }));
      check('T9 小 K 線布林：取消勾選 → 不畫、上面那行沒有 BB、存成關、設定兩列變暗', !r2.stroke['#ff00ff'] && !r2.stroke['#00ffff'] && !/BB\(/.test(off.leg) && off.on === false && off.ls === false && off.rows === 2, { s: r2.stroke, off });
      // 還原預設：只還原目前這個週期（日K）的均線＋布林
      await page.click('#tvMkSet [data-tv-mkrst]'); await spin(page, 300);
      const rst = await page.evaluate(() => { const ls = JSON.parse(localStorage.getItem('chartTvMk')); return { d: ls.bbs.daily, m5: ls.bbs.m5 }; });
      check('T9 小 K 線布林：還原預設 → 日K 回開、20、2、預設顏色', rst.d.on && rst.d.p === 20 && rst.d.k === 2 && rst.d.c === '#cbd5e1' && rst.d.cm === '#94a3b8', rst);
      // 舊資料（沒有布林）：三個週期都是預設開
      await page.evaluate(() => { localStorage.setItem('chartTvMk', JSON.stringify({ tf: 'm5', ma: [{ p: 11, c: '#ff0000', on: true }] })); });
      const lg = await page.evaluate(() => { const c = tvMkCfg(); return { bb: c.bb, m1: c.bbs.m1.p, daily: c.bbs.daily.on, ma0: c.ma[0].p }; });
      check('T9 小 K 線布林：舊資料（只有 ma、沒有 bb）→ 布林都用預設（開、20、2），均線照舊沿用', lg.bb.on && lg.bb.p === 20 && lg.bb.k === 2 && lg.m1 === 20 && lg.daily === true && lg.ma0 === 11, lg);
      check('T9 小 K 線布林：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
}

// ═════════ T10：期貨的內外盤（估）（2026-12-17 使用者：台指期近月走勢圖沒有內外盤比） ═════════
// 測試自己的算法（跟頁面刻意不同寫法）：Φ 用 erf 的泰勒級數、σ 兩次掃描、一根一根照規格走
function erfT(x){ let s = 0, t = x; for (let n = 0; n < 120; n++){ s += t / (2 * n + 1); t *= -x * x / (n + 1); } return 2 / Math.sqrt(Math.PI) * s; }
function phiT(z){ if (z > 7) return 1; if (z < -7) return 0; return 0.5 * (1 + erfT(z / Math.SQRT2)); }
function ioRef(bars, tick){   // bars：{ open, close, volume }，時間由舊到新；回傳 { i, o, n, sg } 或 null（不到 10 根有成交的）
  const v = bars.filter((b) => b.volume > 0);
  if (v.length < 10) return null;
  const d = v.map((b, k) => b.close - (k ? v[k - 1].close : b.open)), pool = d.slice(1);
  const mu = pool.reduce((s, x) => s + x, 0) / pool.length, sg = Math.max(Math.sqrt(pool.reduce((s, x) => s + (x - mu) * (x - mu), 0) / pool.length), 0.5 * tick);
  let f = 0.5, out = 0, tot = 0;
  v.forEach((b, k) => { if (d[k] !== 0) f = phiT(d[k] / sg); out += b.volume * f; tot += b.volume; });
  const o = Math.round(out);
  return { i: tot - o, o, n: v.length, sg, tot };
}
// 手排的台指期 1 分K：cl＝每根收盤、vols＝每根量、o0＝第一根開盤（其他根開盤＝前一根收盤）
function ioBars(t0, o0, cl, vols){ return cl.map((c, k) => { const o = k ? cl[k - 1] : o0; return { ts: t0 + k * 60000, open: o, high: Math.max(o, c) + 1, low: Math.min(o, c) - 1, close: c, volume: vols[k], ref: 23000 }; }); }
function ioSeries(n, seed, p0){ const rnd = lcg(seed), cl = [], vols = []; let p = p0; for (let k = 0; k < n; k++){ p += Math.round((rnd() - 0.5) * 24); cl.push(p); vols.push(5 + Math.floor(rnd() * 60)); } return { cl, vols }; }
const TXF_URL = '/?embed=chart&code=IDX_TXF&name=' + encodeURIComponent('台指期近月') + '&tf=trend';
const ioWait = (page) => spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0, null, 15000);
const ioRead = (page) => page.evaluate(() => { const m = tvDebug(), q = document.getElementById('tvQuote'), cells = [...q.children].map((e) => ({ t: e.textContent, ti: e.title || '' })), io = document.getElementById('tvIo');
  return { n: m.bars.length, io: m.io, ioE: m.ioE, inV: m.inV, outV: m.outV, vol: m.vol, sumV: m.sumV, stock: m.stock, fut: m.fut, txt: io.textContent, ioTitle: io.title, ioHtml: io.innerHTML, cells, ovf: io.scrollWidth - io.clientWidth }; });
const cellOf = (r, name) => { const k = r.cells.findIndex((c) => c.t === name); return k >= 0 ? { lb: r.cells[k], v: r.cells[k + 1] } : null; };
async function t10(browser){
  const saved = IDX.txf.m1;
  try {
    {   // 預設台指期假資料（日盤 300 根＋夜盤 420 根），22:00：只算夜盤那一盤（日盤的不能混進 σ），跟測試自己的算法比
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, time: '2026-12-16T22:00:00+08:00', url: TXF_URL });
      try {
        const ok = await ioWait(page); await spin(page, 1500);
        const r = await ioRead(page), night = IDX.txf.m1.filter((b) => b.ts >= TXF_NIGHT0), ref = ioRef(night, 1);
        check('T10 台指期夜盤 22:00：畫夜盤 420 根、有估內外盤（io.est）', ok && r.n === 420 && r.fut && r.io && r.io.est === true && !!r.ioE && r.ioE.ok, r);
        check('T10 夜盤：內盤量／外盤量＝測試自己算的（±1，內＋外＝夜盤總量）', !!r.io && r.inV + r.outV === ref.tot && Math.abs(r.outV - ref.o) <= 1 && Math.abs(r.inV - ref.i) <= 1 && Math.abs(r.ioE.sigma - ref.sg) < 1e-9 && r.ioE.n === ref.n, { r: [r.inV, r.outV, r.ioE && r.ioE.sigma, r.ioE && r.ioE.n], ref });
        const allRef = ioRef(IDX.txf.m1, 1);
        check('T10 夜盤：沒有把日盤的 K 棒混進去（混進去的 σ、量都不一樣）', !!r.io && Math.abs(r.ioE.sigma - allRef.sg) > 1e-6 && r.inV + r.outV !== allRef.tot, { sg: r.ioE && r.ioE.sigma, all: allRef.sg });
        check('T10 夜盤：整數、內＋外＝總量格（1 分K 加總）', Number.isInteger(r.inV) && Number.isInteger(r.outV) && r.inV + r.outV === r.vol && r.vol === r.sumV, [r.inV, r.outV, r.vol, r.sumV]);
        const ip = r.inV / (r.inV + r.outV) * 100, op = r.outV / (r.inV + r.outV) * 100;
        check('T10 比例列：「內 xx.x%」「外 xx.x%」照內外盤量算、中間有「(估)」', r.txt.indexOf('內 ' + ip.toFixed(1) + '%') >= 0 && r.txt.indexOf('外 ' + op.toFixed(1) + '%') >= 0 && /\(估\)/.test(r.txt) && /class="tv-ioe"/.test(r.ioHtml), { txt: r.txt, ip, op });
        check('T10 夜盤 420 根（夠多）：「(估)」不加「樣本少」、io.few＝false、說明不說「現在才」', /<i class="tv-ioe">\(估\)<\/i>/.test(r.ioHtml) && r.io.few === false && r.ioE.few === false && !/樣本少\)/.test(r.txt) && !/現在才/.test(r.ioTitle) && /開盤後 30 根以內樣本少/.test(r.ioTitle) && /只有股票對過，期貨沒有真值可對/.test(r.ioTitle), { html: r.ioHtml, few: r.ioE.few, ti: r.ioTitle });
        check('T10 比例列滑鼠說明：期貨為 1 分K 推估、不是逐筆內外盤、這個資料來源沒給逐筆、用了幾根、σ', /期貨為 1 分K 推估/.test(r.ioTitle) && /不是逐筆內外盤/.test(r.ioTitle) && /這個資料來源沒給逐筆/.test(r.ioTitle) && !/期交所沒給逐筆/.test(r.ioTitle) && /收盤價漲跌÷波動/.test(r.ioTitle) && r.ioTitle.indexOf('用了 420 根') >= 0 && r.ioTitle.indexOf('（σ）約 ' + ref.sg.toFixed(1) + ' 點') >= 0, r.ioTitle);
        const ci = cellOf(r, '內盤量(估)'), co = cellOf(r, '外盤量(估)');
        check('T10 右邊報價：內盤量(估)／外盤量(估) 兩格、數字＝估的口數（綠／紅）、滑鼠說明同上', !!ci && !!co && ci.v.t === txN0(r.inV) && co.v.t === txN0(r.outV) && /期貨為 1 分K 推估/.test(ci.lb.ti) && /期貨為 1 分K 推估/.test(co.v.ti), { ci, co, inV: r.inV, outV: r.outV });
        check('T10 比例列沒有超出格子（桌面 1280）', r.ovf <= 1, r.ovf);
        await shot(page, 't10_txf_night');
        check('T10 台指期夜盤：沒有 pageerror', errors.length === 0, errors);
      } finally { await context.close(); }
    }
    {   // 手排：第一根「收−開」很大（不算進 σ）、量 0 的 K 棒（收盤故意跟前一根差很多，要跳過）、平盤（沿用前一根的比例）、最前面兩根平盤（一開始 50%）
      const n = 70, S = ioSeries(n, 77, 23100), cl = S.cl.slice(), vols = S.vols.slice();
      cl[0] = 23100 + 45;   // 第一根：開 23100、收 23145（Δ＝+45，σ 只有幾點）
      [20, 21].forEach((k) => { cl[k] = cl[k - 1]; });                                  // 平盤
      [5, 33].forEach((k) => { vols[k] = 0; cl[k] = cl[k - 1] + 40; });                  // 量 0：收盤比前一根高 40（不能拿來算漲跌）
      cl[34] = cl[32]; cl[1] = cl[0]; cl[2] = cl[0];                                     // 33 號量 0 之後那根、1、2 號平盤
      const bars = ioBars(TXF_NIGHT0, 23100, cl, vols);
      IDX.txf.m1 = bars;
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, time: '2026-12-16T16:30:00+08:00', url: TXF_URL });
      try {
        const ok = await ioWait(page); await spin(page, 1500);
        const r = await ioRead(page), ref = ioRef(bars, 1);
        check('T10 手排 K 棒（第一根大漲、量 0、平盤）：根數 68、內外盤量＝測試自己算的（±1）、σ 一樣', ok && !!r.io && r.ioE.n === 68 && ref.n === 68 && Math.abs(r.outV - ref.o) <= 1 && Math.abs(r.inV - ref.i) <= 1 && Math.abs(r.ioE.sigma - ref.sg) < 1e-9, { r: [r.inV, r.outV, r.ioE && r.ioE.sigma, r.ioE && r.ioE.n], ref });
        // 把第一根算進 σ、或把量 0 的 K 棒也算進去，結果會不一樣（證明這兩個規則真的有照做）
        const wrong1 = (() => { const v = bars.filter((b) => b.volume > 0), d = v.map((b, k) => b.close - (k ? v[k - 1].close : b.open)), mu = d.reduce((s, x) => s + x, 0) / d.length; return Math.sqrt(d.reduce((s, x) => s + (x - mu) * (x - mu), 0) / d.length); })();
        check('T10 第一根的「收−開」不算進 σ（算進去 σ 會是 ' + wrong1.toFixed(2) + '，頁面是 ' + (r.ioE ? r.ioE.sigma.toFixed(2) : '—') + '）', !!r.ioE && Math.abs(r.ioE.sigma - wrong1) > 0.3, { sg: r.ioE && r.ioE.sigma, wrong1 });
        check('T10 σ 不是小於 0.5 點、外盤比例在 0～100%', !!r.io && r.ioE.sigma >= 0.5 && r.io.op > 0 && r.io.op < 100, r.io);
        check('T10 手排：沒有 pageerror', errors.length === 0, errors);
      } finally { await context.close(); }
    }
    {   // 不到 10 根有成交的：不估，寫「無內外盤資料」、說明講實話；剛好 10 根開始估、不到 30 根（10、29）標「樣本少」、30 根拿掉
      for (const [nb, want] of [[9, false], [10, true], [29, true], [30, true]]){
        const S = ioSeries(40, 91, 23100), cl = S.cl.slice(0, nb + 3), vols = S.vols.slice(0, nb + 3);
        [2, 6, 9].forEach((k) => { if (k < nb + 3 && vols[k] !== undefined) { vols[k] = 0; } });   // 其中三根量 0：總共 nb+3 根、有成交的 nb 根
        const bars = ioBars(TXF_NIGHT0, 23100, cl, vols);
        IDX.txf.m1 = bars;
        const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, time: '2026-12-16T15:30:00+08:00', url: TXF_URL });
        try {
          const ok = await ioWait(page); await spin(page, 1200);
          const r = await ioRead(page), ref = ioRef(bars, 1);
          if (!want){
            check('T10 只有 9 根有成交（共 12 根）：不估、比例列寫「無內外盤資料」、格子「內盤量」「外盤量」寫—', ok && !r.io && r.ioE && r.ioE.ok === false && r.ioE.n === 9 && r.txt === '無內外盤資料' && cellOf(r, '內盤量') && cellOf(r, '內盤量').v.t === '—' && cellOf(r, '外盤量').v.t === '—' && !cellOf(r, '內盤量(估)'), r);
            check('T10 不到 10 根：說明照實寫（期貨為 1 分K 推估、才 9 根、要 10 根以上）', /期貨為 1 分K 推估/.test(r.ioTitle) && /才 9 根/.test(r.ioTitle) && /要 10 根以上/.test(r.ioTitle) && cellOf(r, '內盤量').v.ti === r.ioTitle, r.ioTitle);
          } else {
            check('T10 剛好 ' + nb + ' 根有成交（共 ' + (nb + 3) + ' 根）：開始估、跟測試算的一樣', ok && !!r.io && r.ioE.n === nb && Math.abs(r.outV - ref.o) <= 1 && r.inV + r.outV === ref.tot, { r: [r.inV, r.outV, r.ioE && r.ioE.n], ref });
            const few = nb < 30;   // 不到 30 根：「(估·樣本少)」、說明寫「現在才 N 根」；30 根起拿掉
            check('T10 ' + nb + ' 根：' + (few ? '比例列寫「(估·樣本少)」、io.few＝true、說明寫「現在才 ' + nb + ' 根（不到 30 根），樣本少」' : '「(估)」不加「樣本少」、io.few＝false、說明沒有「現在才」'),
              few ? (/<i class="tv-ioe">\(估·樣本少\)<\/i>/.test(r.ioHtml) && r.io.few === true && r.ioE.few === true && r.ioTitle.indexOf('現在才 ' + nb + ' 根（不到 30 根），樣本少、誤差大') >= 0 && !!cellOf(r, '內盤量(估)') && cellOf(r, '內盤量(估)').lb.ti === r.ioTitle)
                  : (/<i class="tv-ioe">\(估\)<\/i>/.test(r.ioHtml) && r.io.few === false && !/現在才/.test(r.ioTitle) && !/樣本少\)/.test(r.txt)), { html: r.ioHtml, few: r.ioE && r.ioE.few, ti: r.ioTitle });
          }
          check('T10 ' + nb + ' 根：沒有 pageerror', errors.length === 0, errors);
        } finally { await context.close(); }
      }
    }
    {   // 夜盤跨午夜：15:00 開到隔天 01:59（660 根）＋前面日盤 300 根；現在是 02:05
      const day = ioSeries(300, 5, 23000), ng = ioSeries(660, 6, 23100);
      const bars = ioBars(TXF_DAY0, 23000, day.cl, day.vols).concat(ioBars(TXF_NIGHT0, 23100, ng.cl, ng.vols));
      IDX.txf.m1 = bars;
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, time: '2026-12-17T02:05:00+08:00', url: TXF_URL });
      try {
        const ok = await ioWait(page); await spin(page, 1500);
        const r = await ioRead(page), ref = ioRef(bars.slice(300), 1);
        check('T10 夜盤跨午夜（15:00～隔天 01:59 共 660 根）：只算這一盤、跟測試算的一樣', ok && r.n === 660 && !!r.io && Math.abs(r.outV - ref.o) <= 1 && r.inV + r.outV === ref.tot && Math.abs(r.ioE.sigma - ref.sg) < 1e-9, { n: r.n, r: [r.inV, r.outV, r.ioE && r.ioE.sigma], ref });
        check('T10 夜盤跨午夜：沒有 pageerror', errors.length === 0, errors);
      } finally { await context.close(); }
    }
    {   // 日盤（08:45～13:44，現在 13:50）：只有這一盤的 K 棒
      const day = ioSeries(300, 15, 23000), bars = ioBars(TXF_DAY0, 23000, day.cl, day.vols);
      IDX.txf.m1 = bars;
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, time: '2026-12-16T13:50:00+08:00', url: TXF_URL });
      try {
        const ok = await ioWait(page); await spin(page, 1500);
        const r = await ioRead(page), ref = ioRef(bars, 1);
        check('T10 日盤 300 根：內外盤量＝測試自己算的、有「(估)」', ok && r.n === 300 && !!r.io && Math.abs(r.outV - ref.o) <= 1 && r.inV + r.outV === ref.tot && /\(估\)/.test(r.txt), { n: r.n, r: [r.inV, r.outV], ref });
        check('T10 日盤：沒有 pageerror', errors.length === 0, errors);
      } finally { await context.close(); }
    }
  } finally { IDX.txf.m1 = saved; }
  // 窄版面：手機 iframe（tv-S，下面分頁「報價」）、iPad 寬（tv-M）：「(估)」標籤在比例列裡面、不壓到「內 xx.x%」「外 xx.x%」，比例列沒有超出
  for (const [tag, vp, dev, lay, low, url] of [['手機 390×700', { width: 390, height: 700 }, { isMobile: true, hasTouch: true }, 'tv-S', 'quote', '/?embed=chart&code=IDX_TXF&name=' + q('台指期近月') + '&compact=1&mobile=1&tf=mtrend'], ['iPad 1024×1366', { width: 1024, height: 1366 }, { isMobile: true, hasTouch: true }, 'tv-M', null, TXF_URL]]){
    const { context, page, errors } = await openPage(browser, { viewport: vp, device: dev, time: '2026-12-16T22:00:00+08:00', url });
    try {
      const ok = await ioWait(page); await spin(page, 1200);
      if (low){ await page.click('#tvLowTabs [data-tv-low="' + low + '"]'); await spin(page, 400); }
      const g = await page.evaluate(() => { const io = document.getElementById('tvIo'), b = io.getBoundingClientRect(), e = io.querySelector('.tv-ioe'), er = e ? e.getBoundingClientRect() : null, tr = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
        const l = tr(io.querySelector('.i')), rr = tr(io.querySelector('.o')); return { lay: document.getElementById('tvRoot').dataset.lay, w: b.width, ovf: io.scrollWidth - io.clientWidth, inBar: !!er && er.left >= b.left && er.right <= b.right, clash: !er || er.left < l.right + 2 || er.right > rr.left - 2, txt: io.textContent }; });
      check('T10 ' + tag + '：版面 ' + lay + '、比例列看得到（有「(估)」）、沒有超出、「(估)」在列裡面不壓到內／外的字', ok && g.lay === lay && g.w > 150 && g.ovf <= 1 && g.inBar && !g.clash && /\(估\)/.test(g.txt), g);
      await shot(page, 't10_' + (low ? 'phone' : 'ipad'));
      check('T10 ' + tag + '：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // 極端比例（外盤或內盤只剩幾 %，格子比字窄）＋樣本少：手機窄版面，字不能跑出比例列、「(估·樣本少)」在列裡面不壓到字（2026-12-17）
  // 上漲為主：成交量集中在漲的 K 棒（外盤很大、內盤只剩幾 %）；下跌為主反過來。個股（真的內外盤）一樣的極端比例也測：基準版本外盤 5% 時「外 5.0%」會跑出右邊
  function ioExtreme(dir, n){ const rnd = lcg(dir > 0 ? 301 : 302), cl = [], vols = []; let p = 23100; for (let k = 0; k < n; k++){ const maj = k % 10 !== 9; p += (maj ? 1 : -1) * dir * (maj ? 3 + Math.floor(rnd() * 4) : 1 + Math.floor(rnd() * 3)); cl.push(p); vols.push(maj ? 80 + Math.floor(rnd() * 60) : 3 + Math.floor(rnd() * 5)); } return { cl, vols }; }
  const ioGeom = (page) => page.evaluate(() => { const io = document.getElementById('tvIo'), b = io.getBoundingClientRect(), e = io.querySelector('.tv-ioe'), er = e ? e.getBoundingClientRect() : null, tr = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
    const ie = io.querySelector('.i'), oe = io.querySelector('.o'), l = tr(ie), rr = tr(oe), lc = ie.getBoundingClientRect(), rc = oe.getBoundingClientRect();
    return { lay: document.getElementById('tvRoot').dataset.lay, w: b.width, ovf: io.scrollWidth - io.clientWidth, txtL: l.left - b.left, txtLR: l.right - b.left, txtOL: rr.left - b.left, txtOR: b.right - rr.right, cellI: lc.width, cellO: rc.width, wI: l.width, wO: rr.width,
      inBar: !!er && er.left >= b.left && er.right <= b.right, pillClash: !er || er.left < l.right + 2 || er.right > rr.left - 2, pill: e ? e.textContent : '', txt: io.textContent }; });
  {
    const saved2 = IDX.txf.m1;
    try {
      for (const [tag, dir, nb, wantFew] of [['台指期上漲為主（內盤只剩幾 %）', 1, 70, false], ['台指期下跌為主（外盤只剩幾 %）', -1, 70, false], ['台指期只有 12 根（樣本少）', 1, 12, true]]){
        const S = ioExtreme(dir, nb), bars = ioBars(TXF_NIGHT0, 23100, S.cl, S.vols);
        IDX.txf.m1 = bars;
        const { context, page, errors } = await openPage(browser, { viewport: { width: 390, height: 700 }, device: { isMobile: true, hasTouch: true }, time: '2026-12-16T16:30:00+08:00', url: '/?embed=chart&code=IDX_TXF&name=' + q('台指期近月') + '&compact=1&mobile=1&tf=mtrend' });
        try {
          const ok = await ioWait(page); await spin(page, 1200);
          await page.click('#tvLowTabs [data-tv-low="quote"]'); await spin(page, 400);
          const r = await ioRead(page), g = await ioGeom(page), ref = ioRef(bars, 1);
          const op = r.io ? r.io.op : -1, minor = dir > 0 ? r.io && r.io.ip : r.io && r.io.op;
          check('T10 極端比例 ' + tag + '（手機）：估出來少的那邊 ≤ ' + (wantFew ? 100 : 9) + '%、量＝測試自己算的', ok && !!r.io && r.ioE.n === ref.n && Math.abs(r.outV - ref.o) <= 1 && (wantFew || minor <= 9), { minor, op, ref });
          check('T10 極端比例 ' + tag + '：比例列沒有超出（scrollWidth）、字沒有跑出列的右邊／左邊、「(估' + (wantFew ? '·樣本少' : '') + ')」在列裡面不壓到字', g.lay === 'tv-S' && g.ovf <= 1 && g.txtOR >= -1 && g.txtL >= -1 && g.inBar && !g.pillClash && g.pill === (wantFew ? '(估·樣本少)' : '(估)'), g);
          if (!wantFew) check('T10 極端比例 ' + tag + '：少的那一邊格子（' + (dir > 0 ? g.cellI : g.cellO).toFixed(0) + 'px）真的比字（' + (dir > 0 ? g.wI : g.wO).toFixed(0) + 'px）窄（這個測試真的測到溢出）', (dir > 0 ? g.cellI < g.wI : g.cellO < g.wO), g);
          await shot(page, 't10_extreme_' + (dir > 0 ? 'up' : 'dn') + nb);
          check('T10 極端比例 ' + tag + '：沒有 pageerror', errors.length === 0, errors);
        } finally { await context.close(); }
      }
    } finally { IDX.txf.m1 = saved2; }
    const F2 = STK['2330'], sb = F2.b1;
    try {
      F2.b1 = sb.map((b) => { const ob = Math.round(b.volume * 0.05); return Object.assign({}, b, { buy_volume: ob, sell_volume: b.volume - ob }); });   // 個股外盤只剩約 5%
      const { context, page, errors } = await openPage(browser, { viewport: { width: 390, height: 700 }, device: { isMobile: true, hasTouch: true }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&compact=1&mobile=1&tf=mtrend' });
      try {
        await spinUntil(page, () => typeof tvDebug === 'function' && tvDebug() && tvDebug().bars.length === 91, null, 20000); await spin(page, 800);
        await page.click('#tvLowTabs [data-tv-low="quote"]'); await spin(page, 400);
        const r = await ioRead(page), g = await ioGeom(page);
        check('T10 極端比例 個股（真的內外盤，外盤約 5%、手機）：外 5% 的字不跑出比例列右邊（基準版本會溢出）、沒有 (估)、沒有 pageerror', r.stock && !!r.io && !r.io.est && r.io.op < 6 && g.ovf <= 1 && g.txtOR >= -1 && g.cellO < g.wO && g.pill === '' && errors.length === 0, { g, op: r.io && r.io.op, errors });
      } finally { await context.close(); }
    } finally { F2.b1 = sb; }
  }
  {   // 個股：真的內外盤一個字都沒變（數字、比例列、格子名稱、說明）；沒有真的內外盤的個股不估；指數沒有內外盤
    const F = STK['2330'];
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvDebug === 'function' && tvDebug() && tvDebug().bars.length === 91, null, 20000); await spin(page, 1000);
      const r = await ioRead(page), ci = cellOf(r, '內盤量'), co = cellOf(r, '外盤量');
      check('T10 個股（真的內外盤）：內盤量／外盤量＝Σsell／Σbuy、io 沒有 est、沒有 ioE', r.stock && !r.fut && r.inV === F.inV && r.outV === F.outV && r.io && !r.io.est && r.ioE === null, r);
      check('T10 個股：比例列「內 40.0%」「外 60.0%」、沒有「(估)」、說明照舊（內盤 … 成交在買價）', r.txt === '內 40.0%外 60.0%' && !/估/.test(r.ioHtml) && /^內盤 .*（成交在買價）／外盤 .*（成交在賣價）；分不出內外的中性量不算在比例裡$/.test(r.ioTitle), { txt: r.txt, ti: r.ioTitle });
      check('T10 個股：格子名稱還是「內盤量」「外盤量」（不是 (估)）、數字照舊、沒有滑鼠說明', !!ci && !!co && ci.v.t === txN0(F.inV) && co.v.t === txN0(F.outV) && ci.lb.ti === '' && ci.v.ti === '' && co.v.ti === '' && !cellOf(r, '內盤量(估)'), { ci, co });
      check('T10 個股：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=2882&name=' + q('國泰金') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvDebug === 'function' && tvDebug() && tvDebug().bars.length === 91, null, 20000); await spin(page, 1000);
      const r = await ioRead(page);
      check('T10 個股沒有真的內外盤：不估（io＝null、ioE＝null）、寫「無內外盤資料」、說明照舊「只有後端即時追蹤的股票才有」', r.stock && r.io === null && r.ioE === null && r.txt === '無內外盤資料' && r.ioTitle === '內外盤只有後端即時追蹤的股票才有（1 分K 的內盤／外盤量），這一檔沒有' && !!cellOf(r, '內盤量') && cellOf(r, '內盤量').v.t === '—' && !cellOf(r, '內盤量(估)'), r);
      check('T10 個股沒有真的內外盤：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: '/?embed=chart&code=IDX_TAIEX&name=' + q('加權指數') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvDebug === 'function' && tvDebug() && tvDebug().bars.length === 18, null, 20000); await spin(page, 800);
      const r = await ioRead(page);
      check('T10 加權指數：還是「無內外盤資料」、說明「指數沒有內外盤」、不估（io＝null、ioE＝null）、格子名稱不加 (估)', !r.stock && !r.fut && r.io === null && r.ioE === null && r.txt === '無內外盤資料' && r.ioTitle === '指數沒有內外盤' && !!cellOf(r, '內盤量') && !cellOf(r, '內盤量(估)'), r);
      check('T10 加權指數：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
}
// ═════════ T11：主圖的均線設定每個週期各記各的（2026-12-17 使用者：小 K 線拆開了，主圖也拆開） ═════════
// 改設定走真的面板（#maControls 裡的 input），不直接動 currentChart；新名字 chartMaCfg_<版本>_<週期>_<內定>，舊的共用那份只當沒存過的週期的起點
async function t11(browser){
  const url = '/?embed=chart&code=2330&name=' + q('台積電') + '&tf=m5&kver=v1';
  const tfReady = (tf) => spinUntil(page_, (t) => currentChart.tfSel === t && !currentChart.loadingToken && Array.isArray(currentChart.bars) && currentChart.bars.length > 20, tf, 15000);
  let page_ = null;
  const rd = () => page_.evaluate(() => ({ tf: currentChart.tfSel, key: currentChart.maCfgKey, ma: currentChart.maLines.map((m) => ({ p: m.period, c: m.color, w: m.width, on: m.on !== false, d: m.dash || '' })),
    ls: Object.keys(localStorage).filter((k) => /^chart(MaCfg|AllMa|BollMa)/.test(k)).sort() }));
  const edit = async (idx, kind, val) => {   // 在真的面板上改一個欄位（事件跟使用者操作一樣：input／change 都送）
    await page_.evaluate(([i, k, v]) => { const el = document.querySelector('#maControls [data-kind="' + k + '"][data-idx="' + i + '"]'); if (!el) throw new Error('沒有 ' + k + i); if (el.type === 'checkbox') el.checked = !!v; else el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, [idx, kind, val]);
    await spin(page_, 300);
  };
  const go = async (tf) => { await page_.evaluate((t) => { switchTimeframe(t); }, tf); const ok = await tfReady(tf); await spin(page_, 400); return ok; };
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url });
    page_ = page;
    try {
      check('T11 開機就是 5 分K', await tfReady('m5'));
      const a0 = await rd();
      check('T11 名字帶週期：chartMaCfg_<版本>_m5_5_20_100', /^chartMaCfg_[a-z0-9]+_m5_5_20_100$/.test(a0.key), a0);
      // 5 分：第 1 條改成 7、粗 4、顏色改、關掉第 2 條
      await edit(0, 'ma-period', '7'); await edit(0, 'ma-width', '4'); await edit(0, 'ma-color', '#123456'); await edit(1, 'ma-on', false);
      const a1 = await rd();
      check('T11 5 分改完：這個週期照改（7、4px、#123456、第 2 條關）', a1.ma[0].p === 7 && a1.ma[0].w === 4 && a1.ma[0].c === '#123456' && a1.ma[1].on === false, a1.ma);
      check('T11 只存了 5 分自己那份（localStorage 裡 chartMaCfg 只有一個、不是共用名字）', a1.ls.filter((k) => /^chartMaCfg/.test(k)).length === 1 && a1.ls.includes(a1.key), a1.ls);
      // 換 1 分：還是內定（沒被 5 分的設定帶走）；改成自己的
      check('T11 換 1 分K 載好', await go('m1'));
      const b0 = await rd();
      check('T11 1 分：沒被 5 分的設定帶走（5、25、100 內定、第 2 條開、粗細內定）', b0.ma.map((m) => m.p).join() === '5,25,100' && b0.ma[1].on === true && b0.ma[0].w !== 4 && b0.ma[0].c !== '#123456', b0.ma);
      await edit(2, 'ma-period', '120'); await edit(0, 'ma-width', '1');
      const b1 = await rd();
      check('T11 1 分改完：第 3 條 120、第 1 條 1px，名字是 m1 那份', b1.ma[2].p === 120 && b1.ma[0].w === 1 && /_m1_5_25_100$/.test(b1.key), b1);
      // 日線：也是內定
      check('T11 換日線載好', await go('daily'));
      const c0 = await rd();
      check('T11 日線：還是內定（5、10、20、60、120、240；第一條不是 7／1px）', c0.ma.map((m) => m.p).join() === '5,10,20,60,120,240' && c0.ma[0].w !== 4 && c0.ma[0].w !== 1, c0.ma);
      await edit(0, 'ma-color', '#abcdef');
      // 回 5 分：照 5 分自己的
      check('T11 回 5 分K 載好', await go('m5'));
      const a2 = await rd();
      check('T11 回 5 分：7、4px、#123456、第 2 條關都還在，第 3 條仍是 100（沒吃到 1 分的 120）', a2.ma[0].p === 7 && a2.ma[0].w === 4 && a2.ma[0].c === '#123456' && a2.ma[1].on === false && a2.ma[2].p === 100, a2.ma);
      check('T11 回 1 分：120、1px 都還在', await go('m1') && (await rd()).ma[2].p === 120 && (await rd()).ma[0].w === 1);
      check('T11 回日線：#abcdef 還在、其他內定', await go('daily') && (await rd()).ma[0].c === '#abcdef' && (await rd()).ma[1].c !== '#abcdef');
      // 10 分、週線（合併出來的週期）也是自己的，不吃日線／5 分的
      check('T11 換 10 分K 載好', await go('m10'));
      const d0 = await rd();
      check('T11 10 分：內定（沒吃到 5 分的 7、日線的顏色）', d0.ma[0].p === 5 && d0.ma[0].w !== 4 && d0.ma[0].c !== '#123456' && /_m10_/.test(d0.key), d0);
      check('T11 換週線載好', await go('week'));
      const w0 = await rd();
      check('T11 週線：名字是 week、沒吃到日線的 #abcdef', /_week_/.test(w0.key) && w0.ma[0].c !== '#abcdef', w0);
      check('T11 全程沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {   // 舊的共用那份：沒存過自己的週期拿它當起點；一改就變自己的，不動共用那份、不動別的週期
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url });
    page_ = page;
    try {
      await page.evaluate(() => { localStorage.setItem('chartMaCfg_v1_5_20_100', JSON.stringify([{ p: 9, c: '#ff0000', w: 3, d: '', on: true }, { p: 20, c: '#00ff00', w: 2, d: '', on: false }, { p: 100, c: '#0000ff', w: 2, d: '', on: true }])); });
      await page.evaluate(() => { switchTimeframe('m15'); }); await tfReady('m15');
      await page.evaluate(() => { switchTimeframe('m5'); }); await tfReady('m5');
      const e0 = await rd();
      check('T11 舊共用設定：5 分沒存過 → 拿來當起點（9、紅、第 2 條關）', e0.ma[0].p === 9 && e0.ma[0].c === '#ff0000' && e0.ma[1].on === false, e0);
      await edit(0, 'ma-period', '11');
      const e1 = await rd();
      check('T11 一改就存自己的 m5 那份，舊的共用那份沒被動', e1.ma[0].p === 11 && e1.ls.includes(e1.key) && e1.ls.includes('chartMaCfg_v1_5_20_100') && JSON.parse(await page.evaluate(() => localStorage.getItem('chartMaCfg_v1_5_20_100')))[0].p === 9, e1.ls);
      await page.evaluate(() => { switchTimeframe('m15'); }); await tfReady('m15');
      const e2 = await rd();
      check('T11 別的週期（15 分）還是拿舊共用的 9，沒被 5 分的 11 帶走', e2.ma[0].p === 9, e2.ma);
      check('T11 全部名字都在跨裝置同步的名字規則裡（chart 開頭、後面 ≤ 40 字元）', await page.evaluate(() => Object.keys(localStorage).filter((k) => /^chartMaCfg/.test(k)).every((k) => CSYNC.re.test(k))));
      check('T11 舊共用的版本名字＋所有週期名字最長也在 40 字元內', await page.evaluate(() => { const worst = ['all', 'boll', 'rsi', 'wen', 'v1'].map((v) => 'chartMaCfg_' + v + '_' + Object.keys(TF_SEL_LABEL).reduce((a, b) => (a.length > b.length ? a : b)) + '_5_10_20_60_120_240'); return worst.every((k) => CSYNC.re.test(k)); }));
      check('T11 舊共用名字也沒被改壞：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {   // 綜合版（chartAllMa_<週期>）：開關不再寫共用的，只記在各週期自己那份
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 800 }, url: url.replace('kver=v1', 'kver=all') });
    page_ = page;
    try {
      check('T11 綜合版 5 分載好', await tfReady('m5'));
      const f0 = await rd();
      await edit(0, 'ma-on', false);
      const f1 = await rd();
      check('T11 綜合版：關掉第 1 條 → 只存這個週期自己的，沒有寫 chartAllMa_5（共用的）', f1.ma[0].on === false && !f1.ls.includes('chartAllMa_5') && f1.ls.some((k) => /^chartMaCfg_all_m5_/.test(k)), { f0: f0.ls, f1: f1.ls });
      check('T11 綜合版：換 15 分載好', await go('m15'));
      const f2 = await rd();
      check('T11 綜合版：15 分的第 1 條還是開的（沒被 5 分的關掉帶走）', f2.ma[0].on === true, f2.ma);
      check('T11 綜合版：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
}

// ── T12 走勢圖左右拖拉分隔線（2026-12-18 使用者：右邊報價欄可以左右拉，右下小 K 線拉寬看多一點）
async function t12(browser){
  const GEO = () => { const root = document.getElementById('tvRoot'), sp = document.getElementById('tvSplit'), L = root.querySelector('.tv-left').getBoundingClientRect(), R = root.querySelector('.tv-right').getBoundingClientRect(), S = sp.getBoundingClientRect(), T = root.getBoundingClientRect();
    const cv = document.getElementById('tvMkCv');
    return { lay: root.dataset.lay, disp: getComputedStyle(sp).display, L: [L.left, L.right, L.width], R: [R.left, R.right, R.width], S: [S.left, S.right, S.width, S.height], T: [T.left, T.right, T.top, T.bottom, T.width], v: root.style.getPropertyValue('--tv-rw'), ls: localStorage.getItem('tvSplit'), cvW: cv ? cv.clientWidth : null, hs: document.documentElement.scrollWidth > innerWidth }; };
  const near = (a, b, d) => Math.abs(a - b) <= d;
  const drag = async (page, g, toX) => { const y = (g.T[2] + g.T[3]) / 2, x0 = (g.S[0] + g.S[1]) / 2; await page.mouse.move(x0, y); await page.mouse.down(); await page.mouse.move((x0 + toX) / 2, y, { steps: 3 }); await page.mouse.move(toX, y, { steps: 3 }); await page.mouse.up(); await spin(page, 600); };
  // iPad 直拿的個股頁（整塊約 653 寬，2027-01-02）：右欄至少 300，明細最右邊的「總量」不會被切掉；以前拖窄、記著比例的也一樣
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 667, height: 820 }, device: { isMobile: true, hasTouch: true }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&compact=1&mobile=1&kver=boll&tf=mtrend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0, null, 15000);
      await page.click('#tvLowTabs [data-tv-low="detail"]'); await spin(page, 700);
      const LOW = () => { const r = document.getElementById('tvRoot'), l = r.querySelector('.tv-low'); return { lay: r.dataset.lay, R: Math.round(r.querySelector('.tv-right').getBoundingClientRect().width), sw: l.scrollWidth, cw: l.clientWidth, cells: l.querySelectorAll('td').length, n: (l.textContent.match(/\d/g) || []).length }; };
      const a = await page.evaluate(LOW); await shot(page, 't12_ipad');
      await page.evaluate(() => { localStorage.setItem('tvSplit', '0.35'); window.dispatchEvent(new StorageEvent('storage', { key: 'tvSplit', newValue: '0.35' })); }); await spin(page, 500); const b = await page.evaluate(LOW);
      check('T12 iPad 直拿個股頁：右欄 300 寬、明細右邊沒有被切掉；記著的比例太窄也至少 300', a.lay === 'tv-M' && a.n > 10 && [a, b].every((v) => v.R >= 299 && v.sw <= v.cw + 1), { a, b });
      check('T12 iPad：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // 看盤版面格子 tv-M 700×460
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 700, height: 460 }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&compact=1&kver=wen&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0 && !!tvState.daily, null, 15000);
      await page.click('#tvLowTabs [data-tv-low="k"]');
      await spin(page, 800);
      const g0 = await page.evaluate(GEO);
      check('T12 格子 tv-M：分隔線看得到、在左右兩欄中間、有高度', g0.lay === 'tv-M' && g0.disp === 'block' && g0.S[3] > 200 && g0.S[0] >= g0.L[1] - 3 && g0.S[1] <= g0.R[0] + 9, g0);
      check('T12 沒拖過：右欄還是預設（260～300px）、沒有 --tv-rw、沒存', g0.R[2] >= 259 && g0.R[2] <= 301 && g0.v === '' && g0.ls === null, g0);
      await drag(page, g0, g0.S[0] + 5 - 120);
      const g1 = await page.evaluate(GEO);
      check('T12 往左拖 120px：右欄跟著變寬約 120、左欄變窄、小 K 線畫布變寬、沒有橫向捲動', near(g1.R[2] - g0.R[2], 120, 8) && near(g0.L[2] - g1.L[2], 120, 8) && g1.cvW - g0.cvW >= 100 && !g1.hs, { g0, g1 });
      check('T12 拖完：--tv-rw 是 clamp(...)、存了比例（0～1 之間）、分隔線跟著新位置', /^clamp\(/.test(g1.v) && Number(g1.ls) > 0.4 && Number(g1.ls) < 0.8 && g1.S[0] >= g1.L[1] - 3 && g1.S[1] <= g1.R[0] + 9, g1);
      await drag(page, g1, g1.T[0] + 4);   // 一路拖到最左：左欄至少 200px
      const g2 = await page.evaluate(GEO);
      check('T12 拖到最左：左欄停在下限約 200px（走勢圖不會被擠沒）；存的比例也夾在範圍內', g2.L[2] >= 198 && g2.L[2] <= 215 && g2.R[2] >= 450 && Number(g2.ls) <= 0.75, g2);
      // 左欄被拉窄到 200px 時 ⚙均線面板不能被壓扁／切掉：寬度照 340、整個在走勢圖裡（不夠地方就往右蓋一點右欄）
      await page.click('#tvLow [data-tv-mkset]');
      await spin(page, 300);
      const mkn = await page.evaluate(() => { const p = document.getElementById('tvMkSet'), r = p.getBoundingClientRect(), R = document.getElementById('tvRoot').getBoundingClientRect();
        return { vis: !p.hidden, w: r.width, inside: r.left >= R.left - 1 && r.right <= R.right + 1 && r.top >= R.top - 1 && r.bottom <= R.bottom + 1, sw: p.scrollWidth, cw: p.clientWidth }; });
      check('T12 左欄拉窄後 ⚙均線面板：寬度夠（≥ 298）、整個在走勢圖裡、內容沒被切（橫向）', mkn.vis && mkn.w >= 298 && mkn.inside && mkn.sw <= mkn.cw + 1, mkn);
      await page.click('#tvMkSet [data-tv-mkx]');
      await spin(page, 200);
      await drag(page, g2, g2.T[1] - 4);   // 一路拖到最右：右欄至少 240px
      const g3 = await page.evaluate(GEO);
      check('T12 拖到最右：右欄停在下限約 240px（報價格放得下、不被切掉）', g3.R[2] >= 237 && g3.R[2] <= 255, g3);
      const qc = await page.evaluate(() => { const e = document.querySelector('#tvRoot .tv-quote'); return e ? { sw: e.scrollWidth, cw: e.clientWidth } : null; });
      check('T12 右欄在 240px 下限：報價格沒有被切掉（scrollWidth ≤ clientWidth）', !qc || qc.sw <= qc.cw + 1, qc);
      await drag(page, g3, g3.S[0] + 5 - 130);
      const g4 = await page.evaluate(GEO);
      // ⚙均線面板：放在右欄左邊、不蓋住小 K 線
      await page.click('#tvLow [data-tv-mkset]');
      await spin(page, 300);
      const mk = await page.evaluate(() => { const p = document.getElementById('tvMkSet'), r = p.getBoundingClientRect(), R = document.getElementById('tvRoot').getBoundingClientRect(), cv = document.getElementById('tvMkCv').getBoundingClientRect();
        return { vis: !p.hidden && r.width > 100, inside: r.left >= R.left - 1 && r.right <= R.right + 1 && r.top >= R.top - 1 && r.bottom <= R.bottom + 1, noCover: r.right <= cv.left + 1 || r.left >= cv.right - 1 || r.bottom <= cv.top + 1 || r.top >= cv.bottom - 1 }; });
      check('T12 右欄拉寬後 ⚙均線面板還在走勢圖裡、不蓋住小 K 線', mk.vis && mk.inside && mk.noCover, mk);
      await page.click('#tvMkSet [data-tv-mkx]');
      await spin(page, 200);
      // 重開還在
      await page.reload({ waitUntil: 'domcontentloaded' });
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0, null, 15000);
      await spin(page, 500);
      const g5 = await page.evaluate(GEO);
      check('T12 重開頁面：右欄寬度還是拉過的（比預設寬）', g5.R[2] - g0.R[2] >= 60 && g5.v === g4.v && g5.ls === g4.ls, { g0: g0.R, g4: g4.R, g5 });
      // 別的格子／視窗（同一台裝置）改了比例：storage 事件 → 這邊照新的
      await page.evaluate(() => { localStorage.setItem('tvSplit', '0.45'); window.dispatchEvent(new StorageEvent('storage', { key: 'tvSplit', newValue: '0.45' })); });
      await spin(page, 600);
      const g6 = await page.evaluate(GEO);
      check('T12 別的格子改了比例（storage 事件）：這格右欄跟著變成約 45%', near(g6.R[2] / (g6.T[4] - 2), 0.45, 0.02), g6);
      for (const bad of ['abc', '1.5', '1', '0', '-1', '']){
        await page.evaluate((b) => { localStorage.setItem('tvSplit', b); window.dispatchEvent(new StorageEvent('storage', { key: 'tvSplit', newValue: b })); }, bad);
        await spin(page, 300);
        const gb = await page.evaluate(GEO);
        check('T12 存的值壞掉（' + JSON.stringify(bad) + '）：忽略、回預設右欄', gb.v === '' && gb.R[2] >= 259 && gb.R[2] <= 301, gb);
      }
      // 很極端但合法的比例（很寬的視窗拖出來的）：照上下限夾住，不當壞值丟掉
      for (const [val, wantR] of [['0.95', null], ['0.05', 240]]){
        await page.evaluate((b) => { localStorage.setItem('tvSplit', b); window.dispatchEvent(new StorageEvent('storage', { key: 'tvSplit', newValue: b })); }, val);
        await spin(page, 300);
        const gx = await page.evaluate(GEO);
        check('T12 存的比例很極端（' + val + '）：照上下限夾住（左欄 ≥ 200、右欄 ≥ 240），不是回預設', gx.v !== '' && gx.L[2] >= 198 && gx.R[2] >= 237 && (wantR === null ? gx.L[2] <= 215 : near(gx.R[2], wantR, 15)), gx);
      }
      // 鍵盤：點到分隔線後 ← 右欄變寬 16px、Shift+→ 變窄 64px、Home 還原
      await page.evaluate(() => { localStorage.setItem('tvSplit', '0.5'); window.dispatchEvent(new StorageEvent('storage', { key: 'tvSplit', newValue: '0.5' })); });
      await spin(page, 400);
      const gk0 = await page.evaluate(GEO);
      await page.focus('#tvSplit');
      await page.keyboard.press('ArrowLeft'); await spin(page, 250);
      const gk1 = await page.evaluate(GEO);
      await page.keyboard.press('Shift+ArrowRight'); await spin(page, 250);
      const gk2 = await page.evaluate(GEO);
      check('T12 鍵盤：← 右欄變寬約 16px、Shift+→ 變窄約 64px', near(gk1.R[2] - gk0.R[2], 16, 4) && near(gk1.R[2] - gk2.R[2], 64, 6) && gk2.ls !== null, { a: gk0.R, b: gk1.R, c: gk2.R, ls: gk2.ls });
      await page.keyboard.press('Home'); await spin(page, 400);
      const gk3 = await page.evaluate(GEO);
      check('T12 鍵盤：Home 還原預設（--tv-rw 沒有、存的刪掉）', gk3.v === '' && gk3.ls === null && gk3.R[2] >= 259 && gk3.R[2] <= 301, gk3);
      // 放開的事件掉了（pointermove 的 buttons 變 0）：當作拖完、存起來、不再跟著游標；按下去不會跳（抓邊緣也一樣）
      const lost = await page.evaluate(() => {
        const sp = document.getElementById('tvSplit'), r = sp.getBoundingClientRect(), y = (r.top + r.bottom) / 2, mk = (type, x, b) => new PointerEvent(type, { pointerId: 7, pointerType: 'mouse', button: 0, buttons: b, clientX: x, clientY: y, bubbles: true });
        const out = {};
        sp.dispatchEvent(mk('pointerdown', r.left + 1, 1));   // 抓在離中心約 4px 的邊緣
        sp.dispatchEvent(mk('pointermove', r.left + 1, 1));
        out.jump = document.querySelector('#tvRoot .tv-right').getBoundingClientRect().width;
        sp.dispatchEvent(mk('pointermove', r.left + 1 - 90, 1));
        out.after1 = document.querySelector('#tvRoot .tv-right').getBoundingClientRect().width;
        out.dragging = sp.classList.contains('drag');
        sp.dispatchEvent(mk('pointermove', r.left + 1 - 150, 0));   // 沒按著了：結束，這一下不算
        out.ended = !sp.classList.contains('drag');
        out.ls = localStorage.getItem('tvSplit');
        sp.dispatchEvent(mk('pointermove', r.left + 1 - 220, 1));   // 結束後再動不該跟著
        out.after2 = document.querySelector('#tvRoot .tv-right').getBoundingClientRect().width;
        return out;
      });
      await spin(page, 300);
      check('T12 放開事件掉了（buttons=0）：拖拉結束並存起來、之後不再跟著游標；一按下去右欄寬度不跳（≤ 3px）', lost.ended && lost.ls !== null && near(lost.after1, lost.after2, 2) && Math.abs(lost.jump - gk3.R[2]) <= 3 && lost.after1 - gk3.R[2] >= 70, { lost, base: gk3.R[2] });
      await page.dblclick('#tvSplit');   // 清掉，接下去的測試從預設開始
      await spin(page, 300);
      // 雙擊還原
      await page.evaluate(() => { localStorage.setItem('tvSplit', '0.5'); window.dispatchEvent(new StorageEvent('storage', { key: 'tvSplit', newValue: '0.5' })); });
      await spin(page, 400);
      const gd0 = await page.evaluate(GEO);
      await page.dblclick('#tvSplit');
      await spin(page, 500);
      const gd1 = await page.evaluate(GEO);
      check('T12 連點兩下分隔線：還原預設（--tv-rw 沒有、存的刪掉、右欄回 260～300px）', gd0.R[2] > 320 && gd1.v === '' && gd1.ls === null && gd1.R[2] >= 259 && gd1.R[2] <= 301, { gd0: gd0.R, gd1 });
      await shot(page, 't12_split_cell');
      check('T12 格子：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // 大視窗 tv-L（左右各一半）
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 700 }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0, null, 15000);
      await spin(page, 500);
      const g0 = await page.evaluate(GEO);
      check('T12 大視窗 tv-L：有分隔線、預設左右各一半', g0.lay === 'tv-L' && g0.disp === 'block' && near(g0.L[2], g0.R[2], 8), g0);
      await drag(page, g0, g0.S[0] + 5 + 200);   // 往右拖：右欄變窄
      const g1 = await page.evaluate(GEO);
      check('T12 大視窗：往右拖 200px，右欄變窄約 200、左欄變寬', near(g0.R[2] - g1.R[2], 200, 10) && near(g1.L[2] - g0.L[2], 200, 10), { g0: g0.R, g1: g1.R, L0: g0.L, L1: g1.L });
      check('T12 大視窗：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // 很寬的視窗（2500px）：拖到最右＝右欄 240px，比例 < 0.1，重開頁面要還是 240px（以前會被當壞值丟掉變回一半）
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 2500, height: 700 }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0, null, 15000);
      await spin(page, 500);
      const g0 = await page.evaluate(GEO);
      await drag(page, g0, g0.T[1] - 4);
      const g1 = await page.evaluate(GEO);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0, null, 15000);
      await spin(page, 500);
      const g2 = await page.evaluate(GEO);
      check('T12 很寬的視窗（2500px）：拖到最右（右欄 ≈ 240px、比例 < 0.1）重開頁面還在，沒被當壞值丟掉', g1.R[2] >= 237 && g1.R[2] <= 255 && Number(g1.ls) < 0.1 && g2.R[2] >= 237 && g2.R[2] <= 255 && g2.ls === g1.ls, { g1: g1.R, g1ls: g1.ls, g2: g2.R, g2ls: g2.ls });
      check('T12 很寬的視窗：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // 手機直的 tv-S：沒有分隔線，存了比例也不影響版面
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 390, height: 700 }, device: devices['iPhone 13'], url: '/?embed=chart&code=2330&name=' + q('台積電') + '&compact=1&mobile=1&tf=mtrend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0, null, 15000);
      await page.evaluate(() => { localStorage.setItem('tvSplit', '0.6'); window.dispatchEvent(new StorageEvent('storage', { key: 'tvSplit', newValue: '0.6' })); });
      await spin(page, 600);
      const g = await page.evaluate(GEO);
      check('T12 手機直的 tv-S：沒有分隔線、上下疊（右欄跟左欄一樣寬）、存了比例也不影響', g.lay === 'tv-S' && g.disp === 'none' && near(g.R[2], g.L[2], 3) && !g.hs, g);
      check('T12 手機：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
}
// T14（2026-12-21 使用者）走勢圖右下小 K 線加一目均衡表（轉換線、樞紐線、先行帶一／二、後行線、雲帶），⚙設定可調期數、位移、顏色、開關
async function t14(browser){
  const ICH = ['#ff5a1f', '#38bdf8', '#ec4899', '#0ea5e9', '#a3e635'];   // 轉換、樞紐、先行一、先行二、後行
  // 測試自己算：往前 p 根（含自己）最高最低的中點（直接掃，不用頁面那個單調佇列）
  const mid = (B, p, j) => { if (j < p - 1 || j < 0) return null; let h = -Infinity, l = Infinity; for (let k = j - p + 1; k <= j; k++){ h = Math.max(h, B[k].h); l = Math.min(l, B[k].l); } return (h + l) / 2; };
  const want = (B, I) => { const n = B.length, j = n - 1 - I.d, t = mid(B, I.t, j), k = mid(B, I.k, j);
    return { tv: mid(B, I.t, n - 1), kv: mid(B, I.k, n - 1), a: t === null || k === null ? null : (t + k) / 2, b: mid(B, I.s, j), cvN: Math.max(0, n - I.d), cv0: n > I.d ? B[I.d].c : null }; };
  const near = (x, y) => (x === null || y === null ? x === y : Math.abs(x - y) < 1e-6);
  const same = (got, w) => ['tv', 'kv', 'a', 'b', 'cv0'].every((k) => near(got[k], w[k])) && got.cvN === w.cvN;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  try {
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 500)));
    await page.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
    await page.addInitScript(mkInit);
    await page.clock.install({ time: new Date('2026-12-16T10:30:00+08:00') });
    await page.goto(base + '/?embed=chart&kver=v1&code=3034&name=' + q('聯詠') + '&tf=daily', { waitUntil: 'domcontentloaded' });
    await spinUntil(page, () => typeof currentChart === 'object' && currentChart.tf === 'daily' && Array.isArray(currentChart.bars) && currentChart.bars.length > 100 && !currentChart.loadingToken, null, 25000);
    await page.click('#cmTvTab');
    await spinUntil(page, () => tvOn() && tvDebug() && tvDebug().bars.length === 91 && !!tvState.daily, null, 15000);
    await page.click('#tvLowTabs [data-tv-low="k"]');
    await spinUntil(page, () => tvMkDebug() && tvMkDebug().n > 200, null, 10000);
    await spin(page, 500);
    // 一目存在自己的鑰匙 chartTvMkIch（只存跟預設不一樣的欄位，見 tvMkIchPack）：ls.ichs＝用頁面的 tvMkNormIch 展開三個週期
    const st = () => page.evaluate(() => ({ d: tvMkDebug(), B: tvState.mkSer.bars.map((b) => ({ h: b.h, l: b.l, c: b.c })), leg: document.getElementById('tvMkLeg').textContent, legH: document.getElementById('tvMkLeg').innerHTML,
      ls: (() => { try { const o = JSON.parse(localStorage.getItem('chartTvMk')) || {}, r = JSON.parse(localStorage.getItem('chartTvMkIch') || 'null'); o.ichRaw = r; o.ichs = {}; ['m1', 'm5', 'daily'].forEach((k) => { o.ichs[k] = tvMkNormIch(r && r[k]); }); return o; } catch (_){ return null; } })() }));
    const a = await st(), I0 = a.d.ich;
    check('T14 預設：一目開、轉換 9／樞紐 26／先行帶二 52／位移 26、五條線＋雲帶都開、顏色照 K 線圖（轉換亮橘紅、樞紐水藍、先行一粉紅、二水藍）',
      I0 && I0.on && I0.t === 9 && I0.k === 26 && I0.s === 52 && I0.d === 26 && ['tOn', 'kOn', 'aOn', 'bOn', 'cOn', 'fOn'].every((k) => I0[k] === true) && [I0.ct, I0.ck, I0.ca, I0.cb, I0.cc].join() === ICH.join() && I0.cu === '#f472b6' && I0.cd === '#38bdf8', I0);
    const w0 = want(a.B, I0);
    check('T14 日K（' + a.B.length + ' 根）：轉換線、樞紐線、先行帶一（推 26 根）、先行帶二、後行線（往左推 26 根）的值＝測試自己掃一遍算的', same(I0, w0), { got: I0 && { tv: I0.tv, kv: I0.kv, a: I0.a, b: I0.b, cvN: I0.cvN, cv0: I0.cv0 }, want: w0 });
    const dp = a.d.maDec;
    const legWant = ['轉換9 ' + fmtN(w0.tv, dp), '樞紐26 ' + fmtN(w0.kv, dp), '先行一 ' + fmtN(w0.a, dp), '先行二52 ' + fmtN(w0.b, dp), '後行26 —'];
    check('T14 上面那行（最新一根）：轉換9／樞紐26／先行一／先行二52 的值、後行26 寫「—」（最新 26 根沒有）、各自的顏色', legWant.every((x) => a.leg.indexOf(x) >= 0) && ICH.every((c) => a.legH.indexOf('color:' + c) >= 0), { leg: a.leg, legWant });
    const dw = await mkRedraw(page);
    check('T14 畫布：五條線各用自己的顏色畫、雲帶有塗底色（上漲的假資料＝先行帶一在上＝多方粉紅）', ICH.every((c) => dw.stroke[c] >= 1) && dw.path['#f472b6'] >= 1, { stroke: dw.stroke, path: dw.path });
    // hover 早一點的那一根：後行線有值＝那一根往後第 26 根的收盤
    const hv = await page.evaluate(() => { const g = tvState.mkG, i = g.start + 5; tvState.mkHov = { x: g.L + (i - g.start + 0.5) * g.bw, y: g.T + 5 }; tvMkDraw(); const t = document.getElementById('tvMkLeg').textContent; tvState.mkHov = null; tvMkDraw(); return { i, t, c: tvState.mkSer.bars[i + 26] ? tvState.mkSer.bars[i + 26].c : null }; });
    check('T14 指到早一點的那一根：後行26 ＝往後第 26 根的收盤', hv.c !== null && hv.t.indexOf('後行26 ' + fmtN(hv.c, dp)) >= 0, hv);
    // ⚙設定
    await page.click('#tvLow [data-tv-mkset]');
    await spin(page, 300);
    const pr = await page.evaluate(() => { const p = document.getElementById('tvMkSet'), rows = [...p.querySelectorAll('[data-ich-row]')];
      return { rows: rows.map((r) => r.dataset.ichRow).join(''), lab: rows.map((r) => (r.querySelector('label') || {}).textContent).join('|'), vt: (p.querySelector('[data-ich-v="t"]') || {}).textContent,
        vc: (p.querySelector('[data-ich-v="c"]') || {}).textContent, noHS: p.scrollWidth <= p.clientWidth + 1, d: (p.querySelector('[data-ich-p="d"]') || {}).value,
        p: [...p.querySelectorAll('[data-ich-p]')].map((x) => x.dataset.ichP + '=' + x.value).join(), c: [...p.querySelectorAll('[data-ich-c]')].map((x) => x.dataset.ichC + '=' + x.value).join() }; });
    check('T14 ⚙設定：一目 7 列（總開關＋位移、轉換線、樞紐線、先行帶一、先行帶二、後行線、雲帶）、期數 9／26／52、位移 26、7 個顏色、每列後面寫值、面板沒有橫向捲動',
      pr.rows === 'mtkabcf' && pr.lab === '一目均衡表|轉換線|樞紐線|先行帶一|先行帶二|後行線|雲帶' && pr.p === 'd=26,t=9,k=26,s=52' && pr.c === 't=#ff5a1f,k=#38bdf8,a=#ec4899,b=#0ea5e9,c=#a3e635,u=#f472b6,d=#38bdf8' && pr.vt === fmtN(w0.tv, dp) && pr.vc === '—' && pr.noHS, pr);
    // 期數：轉換 5 → 馬上套用、只存日K；打 0／481／2.5 → 離開時改回 5
    await page.fill('#tvMkSet [data-ich-p="t"]', '5');
    await spin(page, 200);
    const b = await st();
    check('T14 轉換線期數改 5：馬上照 5 根算、存在日K 那份（5分、1分還是 9）', b.d.ich.t === 5 && same(b.d.ich, want(b.B, b.d.ich)) && b.ls && b.ls.ichs && b.ls.ichs.daily.t === 5 && b.ls.ichs.m5.t === 9 && b.ls.ichs.m1.t === 9 && b.leg.indexOf('轉換5 ') >= 0, { ich: b.d.ich, ls: b.ls && b.ls.ichs });
    const bad = {};
    for (const v of ['0', '481', '2.5']){
      await page.fill('#tvMkSet [data-ich-p="t"]', v);
      const m0 = await page.evaluate(() => tvMkDebug().ich.t);
      await page.dispatchEvent('#tvMkSet [data-ich-p="t"]', 'change');
      bad[v] = { mid: m0, after: await page.evaluate(() => ({ inp: document.querySelector('#tvMkSet [data-ich-p="t"]').value, t: tvMkDebug().ich.t })) };
    }
    check('T14 期數打 0／481／2.5（不合法）：打的時候不套用、離開時改回 5', Object.values(bad).every((x) => x.mid === 5 && x.after.inp === '5' && x.after.t === 5), bad);
    // 位移 10
    await page.fill('#tvMkSet [data-ich-p="d"]', '10');
    await spin(page, 200);
    const c10 = await st();
    check('T14 位移改 10：先行帶往右推 10、後行線往左推 10（值重算）、上面那行寫「後行10」', c10.d.ich.d === 10 && same(c10.d.ich, want(c10.B, c10.d.ich)) && c10.leg.indexOf('後行10 —') >= 0, { ich: c10.d.ich, want: want(c10.B, c10.d.ich) });
    // 顏色
    await page.evaluate(() => { const c = document.querySelector('#tvMkSet [data-ich-c="k"]'); c.value = '#123456'; c.dispatchEvent(new Event('input', { bubbles: true })); });
    await spin(page, 200);
    const dc = await mkRedraw(page), lsC = await page.evaluate(() => JSON.parse(localStorage.getItem('chartTvMkIch')).daily.ck);
    check('T14 樞紐線顏色改 #123456：畫布馬上換色、存起來', dc.stroke['#123456'] >= 1 && !dc.stroke['#38bdf8'] && lsC === '#123456', { stroke: dc.stroke, lsC });
    // 雲帶關
    await page.click('#tvMkSet [data-ich-l="f"]');
    await spin(page, 200);
    const df = await mkRedraw(page), offF = await page.evaluate(() => document.querySelector('#tvMkSet [data-ich-row="f"]').classList.contains('off'));
    check('T14 雲帶關：不塗底色（線照畫）、那一列變暗', !df.path['#f472b6'] && !df.path['#38bdf8'] && df.stroke['#ec4899'] >= 1 && offF, { path: df.path, offF });
    await page.click('#tvMkSet [data-ich-l="f"]');
    // 總開關關
    await page.click('#tvMkSet [data-ich-on]');
    await spin(page, 200);
    const dm = await mkRedraw(page), m0 = await st(), offAll = await page.evaluate(() => [...document.querySelectorAll('#tvMkSet [data-ich-row]')].every((r) => r.classList.contains('off')));
    check('T14 一目總開關關：五條線、雲帶都不畫、上面那行沒有一目、7 列都變暗、存起來', !m0.d.ich.on && ['#ff5a1f', '#123456', '#ec4899', '#0ea5e9', '#a3e635'].every((c) => !dm.stroke[c]) && !dm.path['#f472b6'] && !/轉換|樞紐|先行|後行/.test(m0.leg) && offAll && m0.ls.ichs.daily.on === false, { stroke: dm.stroke, leg: m0.leg });
    await page.click('#tvMkSet [data-ich-on]');
    await spin(page, 200);
    // 改布林期數、開 MA10：一目的設定不能被洗掉（存檔要帶著 ichs）
    await page.fill('#tvMkSet [data-bb-p]', '21');
    await page.click('#tvMkSet [data-mk-on="1"]');
    await spin(page, 200);
    const r1 = await st();
    check('T14 改布林期數、開 MA10 之後：一目還是轉換 5、位移 10、樞紐 #123456、開著', r1.d.ich.on && r1.d.ich.t === 5 && r1.d.ich.d === 10 && r1.d.ich.ck === '#123456' && r1.ls.ichs.daily.t === 5 && r1.d.bb.p === 21, { ich: r1.d.ich, ls: r1.ls.ichs.daily });
    // 換週期：5分用自己那份（預設），換回日K 還在
    await page.click('#tvLow [data-tv-mktf="m5"]');
    await spinUntil(page, () => tvMkDebug() && tvMkDebug().tf === 'm5', null, 10000);
    const m5 = await page.evaluate(() => ({ ich: tvMkDebug().ich, inp: (document.querySelector('#tvMkSet [data-ich-p="t"]') || {}).value }));
    await page.click('#tvLow [data-tv-mktf="daily"]');
    await spinUntil(page, () => tvMkDebug() && tvMkDebug().tf === 'daily', null, 10000);
    const dBack = await page.evaluate(() => ({ ich: tvMkDebug().ich, inp: (document.querySelector('#tvMkSet [data-ich-p="t"]') || {}).value }));
    check('T14 各週期各記各的：5分＝預設（轉換 9、位移 26，設定面板也寫 9）、換回日K 還是轉換 5、位移 10', m5.ich.t === 9 && m5.ich.d === 26 && m5.inp === '9' && dBack.ich.t === 5 && dBack.ich.d === 10 && dBack.inp === '5', { m5, dBack });
    // 5分 的值也照算（測試自己掃）
    // 還原預設：只還原日K 這一份
    await page.evaluate(() => { const kv = JSON.parse(localStorage.getItem('chartTvMkIch')) || {}; kv.m5 = Object.assign({}, kv.m5, { t: 7 }); localStorage.setItem('chartTvMkIch', JSON.stringify(kv)); });
    await page.click('#tvMkSet [data-tv-mkrst]');
    await spin(page, 200);
    const rs = await st();
    check('T14 還原預設：日K 的一目回到 9／26／52／26、全開、原本的顏色；5分那份（轉換 7）不動', rs.d.ich.t === 9 && rs.d.ich.d === 26 && rs.d.ich.ck === '#38bdf8' && rs.ls.ichs.daily.t === 9 && rs.ls.ichs.m5.t === 7, { ich: rs.d.ich, ls: rs.ls.ichs });
    // 舊設定（沒有 ichs）、壞值
    const old = await page.evaluate((def) => {
      localStorage.removeItem('chartTvMkIch');
      const c1 = tvMkCfg();
      localStorage.setItem('chartTvMkIch', JSON.stringify({ daily: { t: 0, k: '26', s: 481, d: 2.5, ct: 'red', tOn: 'yes', on: false } }));
      const c2 = tvMkCfg();
      return { c1: ['m1', 'm5', 'daily'].every((k) => JSON.stringify(c1.ichs[k]) === JSON.stringify(def)) && JSON.stringify(c1.ich) === JSON.stringify(def), c2: c2.ich, ma: c1.ma.length };
    }, { on: true, t: 9, k: 26, s: 52, d: 26, tOn: true, kOn: true, aOn: true, bOn: true, cOn: true, fOn: true, ct: '#ff5a1f', ck: '#38bdf8', ca: '#ec4899', cb: '#0ea5e9', cc: '#a3e635', cu: '#f472b6', cd: '#38bdf8',
      wt: 1.4, wk: 1.4, wa: 1, wb: 1, wc: 1.1 });   // 2026-12-21 加了每一條線的粗細（T15）
    check('T14 舊設定（沒有一目）：三個週期都用預設、均線照舊；壞值（0、字串、481、2.5、red、yes）改回預設、對的（on:false）留著',
      old.c1 && old.ma === 6 && old.c2.t === 9 && old.c2.k === 26 && old.c2.s === 52 && old.c2.d === 26 && old.c2.ct === '#ff5a1f' && old.c2.tOn === true && old.c2.on === false, old);
    // 存的長度：跨裝置同步每個值最多 2000 字（csyncSnap、Worker 都會丟掉超過的）——三個週期都改到最長也要遠低於上限；chartTvMk 還是舊格式（沒有 ich／ichs）
    const len = await page.evaluate(() => {
      const keep = [localStorage.getItem('chartTvMk'), localStorage.getItem('chartTvMkIch')];
      try {
        const cfg = tvMkCfg(), worst = { on: false, t: 480, k: 480, s: 480, d: 480, tOn: false, kOn: false, aOn: false, bOn: false, cOn: false, fOn: false, ct: '#123456', ck: '#123457', ca: '#123458', cb: '#123459', cc: '#12345a', cu: '#12345b', cd: '#12345c' };
        tvMkSave({ tf: cfg.tf, ma: cfg.ma, mas: cfg.mas, bb: cfg.bb, bbs: cfg.bbs, ichs: { m1: worst, m5: worst, daily: worst } });
        const a = localStorage.getItem('chartTvMk'), b = localStorage.getItem('chartTvMkIch'), o = JSON.parse(a);
        return { a: a.length, b: b.length, oldFmt: !('ich' in o) && !('ichs' in o), snap: Object.prototype.hasOwnProperty.call(csyncSnap(), 'chartTvMkIch'), back: tvMkCfg().ichs.m5.t === 480 && tvMkCfg().ichs.m5.ct === '#123456' };
      } finally { localStorage.setItem('chartTvMk', keep[0]); if (keep[1] === null) localStorage.removeItem('chartTvMkIch'); else localStorage.setItem('chartTvMkIch', keep[1]); }
    });
    check('T14 跨裝置同步：一目存在自己的鑰匙 chartTvMkIch（三個週期改到最長 ' + len.b + ' 字 < 1000）、chartTvMk 還是舊格式（' + len.a + ' 字 < 1500，舊版頁面存檔不會洗掉一目）、會被同步、讀回來一樣',
      len.b < 1000 && len.a < 1500 && len.oldFmt && len.snap && len.back, len);
    // 舊版頁面（還沒重新整理的格子）存 chartTvMk（不認得一目）：一目設定不受影響
    const keepIch = await page.evaluate(() => {
      const cfg = tvMkCfg(); tvMkSave({ tf: cfg.tf, ma: cfg.ma, mas: cfg.mas, bb: cfg.bb, bbs: cfg.bbs, ich: Object.assign({}, cfg.ich, { t: 6 }), ichs: cfg.ichs });
      localStorage.setItem('chartTvMk', JSON.stringify({ tf: cfg.tf, ma: cfg.ma, mas: cfg.mas, bb: cfg.bb, bbs: cfg.bbs }));
      const t = tvMkCfg().ich.t; tvMkSave({ tf: cfg.tf, ma: cfg.ma, mas: cfg.mas, bb: cfg.bb, bbs: cfg.bbs, ich: TV_MK_ICH_DEF, ichs: cfg.ichs }); return t;
    });
    check('T14 舊版頁面存 chartTvMk（{tf,ma,mas,bb,bbs}）之後：一目還是轉換 6', keepIch === 6, keepIch);
    // 跨裝置同步只寫進 chartTvMkIch：不整頁重開、下一次畫就照新的
    const sy = await page.evaluate(() => { window.__noReload = 1; const kv = csyncSnap(); kv.chartTvMkIch = JSON.stringify({ daily: { t: 4 } }); return csyncApply({ kv: kv, at: Date.now(), dev: 'other' }); });
    await spin(page, 1500);
    const sy2 = await page.evaluate(() => ({ t: tvMkDebug().ich.t, alive: window.__noReload === 1, leg: document.getElementById('tvMkLeg').textContent }));
    check('T14 同步只改到 chartTvMkIch：格子不整頁重開、小 K 線照新的（轉換 4）', sy && sy2.alive && sy2.t === 4 && sy2.leg.indexOf('轉換4 ') >= 0, { sy, sy2 });
    // 縮放：離很遠的雲帶不把 K 棒壓扁；只差一點點（≤ 5%）的拉進來整條看得到
    const fit = await page.evaluate(() => {
      const S = tvState, keep = { ser: S.mkSer, z: Object.assign({}, S.mkZ), end: S.mkEndT };
      const cfg = { ma: TV_MK_DEF.map((x) => Object.assign({}, x, { on: false })), bb: Object.assign({}, TV_MK_BB_DEF, { on: false }), ich: Object.assign({}, TV_MK_ICH_DEF) };
      const mk = (f, w) => { const B = []; for (let i = 0; i < 300; i++){ const c = f(i); B.push({ t: '2026-' + String(1 + Math.floor(i / 28) % 12).padStart(2, '0') + '-' + String(1 + i % 28).padStart(2, '0'), o: c, h: c + w, l: c - w, c: c, v: 10 }); } return B; };
      const run = (B) => {
        S.mkSer = tvMkSeries(B, cfg, 'daily', { code: '9101', dec: 2, unit: '' }); S.mkZ.daily = 20; S.mkEndT = null; tvMkDraw1();
        const g = S.mkG; let bh = -Infinity, bl = Infinity, ih = -Infinity, il = Infinity;
        for (let i = g.start; i < g.end; i++){ bh = Math.max(bh, B[i].h); bl = Math.min(bl, B[i].l); [S.mkSer.ich.tv, S.mkSer.ich.kv, S.mkSer.ich.a, S.mkSer.ich.b, S.mkSer.ich.cv].forEach((a) => { const v = a[i]; if (v !== null){ ih = Math.max(ih, v); il = Math.min(il, v); } }); }
        return { vis: g.end - g.start, hi: g.hi, lo: g.lo, bh, bl, ih, il };
      };
      try {
        const far = run(mk((i) => (i < 260 ? 100 : 200), 1));                  // 最後 40 根跳到 200：樞紐線、雲帶還在 150 附近
        // 每根漲 0.002、高低 ±0.1：看得到的 20 根最低 100.46，先行帶二（往前 52 根中點、推 26 根）100.457，只低 0.003（範圍 0.238 的 1.3%）
        const nearB = run(mk((i) => 100 + i * 0.002, 0.1));
        return { far, nearB };
      } finally { S.mkSer = keep.ser; S.mkZ = keep.z; S.mkEndT = keep.end; tvMkDraw(); }
    });
    const F1 = fit.far, rg = F1.bh - F1.bl, N1 = fit.nearB, rg2 = N1.bh - N1.bl;
    check('T14 縮放：雲帶、樞紐線離 K 棒很遠（150 vs 200）→ 價格範圍只看 K 棒（不壓扁，雲帶在圖邊切掉）',
      F1.vis === 20 && F1.il < F1.bl - rg && Math.abs(F1.hi - (F1.bh + rg * 0.06)) < 1e-6 && Math.abs(F1.lo - (F1.bl - rg * 0.06)) < 1e-6, F1);
    const nLo = Math.min(N1.bl, N1.il), nHi = Math.max(N1.bh, N1.ih), nr = nHi - nLo;
    check('T14 縮放：雲帶只比 K 棒低一點點（≤ 5%）→ 拉進來整條看得到', N1.vis === 20 && N1.il < N1.bl && N1.bl - N1.il <= rg2 * 0.05 && Math.abs(N1.lo - (nLo - nr * 0.06)) < 1e-6 && Math.abs(N1.hi - (nHi + nr * 0.06)) < 1e-6, N1);
    // 價格範圍沒拉進來的一目（低於 K 棒）：只畫在價格那一格，不能畫進下面量的那一格（2026-12-21 審查：原本裁切範圍含量那一格）
    const clip = await page.evaluate(() => {
      const S = tvState, keep = { ser: S.mkSer, z: Object.assign({}, S.mkZ), end: S.mkEndT };
      const cfg = { ma: TV_MK_DEF.map((x) => Object.assign({}, x, { on: false })), bb: Object.assign({}, TV_MK_BB_DEF, { on: false }), ich: Object.assign({}, TV_MK_ICH_DEF) };
      try {
        for (let k = 1; k <= 40; k++){   // 找一個斜率：有一目的值落在量那一格的高度（不是更下面、被畫布切掉）
          const sl = k * 0.01, B = [];
          for (let i = 0; i < 300; i++){ const c = i < 250 ? 100 : 100 + (i - 250) * sl; B.push({ t: i, o: c, h: c + 0.3, l: c - 0.3, c: c, v: 10 + (i % 3) }); }
          S.mkSer = tvMkSeries(B, cfg, 'daily', { code: '9101', dec: 2, unit: '' }); S.mkZ.daily = 20; S.mkEndT = null; tvMkDraw1();
          const g = S.mkG, I = S.mkSer.ich, Yv = (v) => g.T + g.H * (g.hi - v) / (g.hi - g.lo);
          let inVol = 0;
          for (let i = g.start; i < g.end; i++) [I.kv, I.a, I.b].forEach((a) => { const v = a[i]; if (v !== null && Yv(v) > g.T + g.H + 4 && Yv(v) < g.bot - 2) inVol++; });
          if (inVol < 3) continue;
          const cv = document.getElementById('tvMkCv'), dpr = cv.width / cv.clientWidth, c2 = cv.getContext('2d');
          const y0 = Math.ceil((g.T + g.H + 4) * dpr), y1 = Math.floor((g.bot - 2) * dpr), x0 = Math.ceil(g.L * dpr), x1 = Math.floor(g.R * dpr);
          const d = c2.getImageData(x0, y0, x1 - x0, y1 - y0).data;
          let blue = 0, pink = 0;
          for (let j = 0; j < d.length; j += 4){ const r = d[j], gg = d[j + 1], b = d[j + 2]; if (b > 150 && b > r + 80 && gg > 100) blue++; if (r > 180 && b > 100 && gg < 120) pink++; }
          return { sl, inVol, blue, pink, g: { T: g.T, H: g.H, bot: g.bot } };
        }
        return { none: true };
      } finally { S.mkSer = keep.ser; S.mkZ = keep.z; S.mkEndT = keep.end; tvMkDraw(); }
    });
    check('T14 低於價格範圍的樞紐線／先行帶：不畫進下面量的那一格（那一格裡沒有水藍、粉紅的線）', !clip.none && clip.inVol >= 3 && clip.blue === 0 && clip.pink === 0, clip);
    // 效能：1500 根、期數 480／位移 480 也不卡
    const perf = await page.evaluate(() => {
      const B = []; for (let i = 0; i < 1500; i++){ const c = 100 + Math.sin(i / 17) * 10; B.push({ t: i, o: c, h: c + 1 + (i % 7) * 0.1, l: c - 1 - (i % 5) * 0.1, c: c, v: 1 }); }
      const cfg = { ma: TV_MK_DEF, bb: TV_MK_BB_DEF, ich: Object.assign({}, TV_MK_ICH_DEF, { t: 480, k: 480, s: 480, d: 480 }) };
      const t0 = performance.now(); let s = null; for (let r = 0; r < 5; r++) s = tvMkSeries(B, cfg, 'm1', { code: '9101', dec: 2 });
      const ms = (performance.now() - t0) / 5, j = 1499 - 480;
      let h = -Infinity, l = Infinity; for (let k = j - 479; k <= j; k++){ h = Math.max(h, B[k].h); l = Math.min(l, B[k].l); }
      return { ms, ok: Math.abs(s.ich.b[1499] - (h + l) / 2) < 1e-9 };
    });
    check('T14 1500 根、期數／位移都 480：算一次 < 30ms、值對', perf.ms < 30 && perf.ok, perf);
    check('T14 沒有 pageerror', errors.length === 0, errors);
  } finally { await ctx.close(); }
  // 看盤版面的窄格子（700×460，tv-M）：上面那行一目只寫「一目(9,26,52,26)」一小段（數值在⚙面板看），不能把小 K 線擠掉一大塊（量那一格要還在）
  const { context, page, errors } = await openPage(browser, { viewport: { width: 700, height: 460 }, url: '/?embed=chart&kver=v1&code=3034&name=' + q('聯詠') + '&tf=trend&compact=1' });
  try {
    await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && !!tvState.daily, null, 25000);
    await page.click('#tvLowTabs [data-tv-low="k"]');
    await spinUntil(page, () => tvMkDebug() && tvMkDebug().n > 200, null, 10000);
    await spin(page, 500);
    const m = (on) => page.evaluate((o) => {
      const cfg = tvMkCfg(); tvMkSave({ tf: cfg.tf, ma: cfg.ma, mas: cfg.mas, bb: cfg.bb, bbs: cfg.bbs, ich: Object.assign({}, cfg.ich, { on: o }), ichs: cfg.ichs }); tvLowPaint(); tvMkDraw();
      const L = document.getElementById('tvMkLeg'), cv = document.getElementById('tvMkCv');
      return { lay: document.getElementById('tvRoot').dataset.lay, legW: L.clientWidth, legH: L.offsetHeight, cvH: cv.clientHeight, leg: L.textContent };
    }, on);
    const on = await m(true), off = await m(false);
    await m(true);
    const hov = await page.evaluate(() => { const g = tvState.mkG, out = []; [0, 5, g.vis - 1].forEach((k) => { tvState.mkHov = { x: g.L + (k + 0.5) * g.bw, y: g.T + 3 }; tvMkDraw(); out.push(document.getElementById('tvMkLeg').offsetHeight); }); tvState.mkHov = null; tvMkDraw(); return out; });
    check('T14 窄格子（tv-M，上面那行 ' + on.legW + 'px）：一目只寫「一目(9,26,52,26)」、沒有逐條數值；上面那行最多多一行（' + off.legH + '→' + on.legH + 'px）、滑鼠移來移去高度不變',
      on.lay === 'tv-M' && on.legW < 480 && on.leg.indexOf('一目(9,26,52,26)') >= 0 && !/轉換9|樞紐26|後行26/.test(on.leg) && on.legH - off.legH <= 16 && hov.every((h) => h === hov[0]), { on, off, hov });
    check('T14 窄格子：沒有 pageerror', errors.length === 0, errors);
  } finally { await context.close(); }
}
// T15（2026-12-21 使用者：「走勢圖裡面的均線設定，還有一目均衡表的設定，裡面那個線的粗細要能調整」）小 K 線每一條線的粗細：
//   均線 6 條（預設 1.2）、布林上下軌／中軌（1.1／1.1）、一目轉換線／樞紐線／先行帶一／先行帶二／後行線（1.4／1.4／1／1／1.1）；雲帶是塗色，沒有粗細。
//   預設＝改之前寫死的粗細（畫布上每一種線色實際用的 lineWidth、虛線格子）、⚙每一列一個粗細下拉、改了馬上畫、只存目前這個週期、壞值改回預設、還原預設、存的長度、
//   版面（電腦 1440×900、手機 iPhone 13 390×844、看盤格子窄的 tv-M）：面板沒有橫向捲動、控制項沒被切掉
const MKW_DEF = { '#60a5fa': '1.2', '#f59e0b': '1.2', '#c084fc': '1.2', '#cbd5e1': '1.1', '#94a3b8': '1.1|4,3', '#ff5a1f': '1.4|5,3', '#38bdf8': '1.4|5,3', '#ec4899': '1', '#0ea5e9': '1', '#a3e635': '1.1' };
const mkwBad = (lw, want) => Object.keys(want).filter((k) => !lw[k] || lw[k].join(';') !== want[k]).map((k) => [k, lw[k] || null, want[k]]);
// a＝chartTvMk、b＝chartTvMkIch（這兩個維持原本的格式、不含粗細）、w＝chartTvMkW（粗細，只存跟預設不一樣的）；aw＝chartTvMk 裡有沒有任何 w／wm
const mkwLS = (page) => page.evaluate(() => { const a = localStorage.getItem('chartTvMk'), b = localStorage.getItem('chartTvMkIch'), w = localStorage.getItem('chartTvMkW');
  return { a: JSON.parse(a || 'null'), b: JSON.parse(b || 'null'), w: JSON.parse(w || 'null'), wRaw: w, aw: /"wm?"/.test(a || '') || /"w[tkabc]"/.test(b || '') }; });
// 面板版面：沒有橫向捲動、每一列的東西都在面板裡（沒被切掉）、值的字沒超出自己那格、哪幾列換了行；long＝每一列的值都寫成最長的「23,456.78」（加權指數那種）再量一次
const mkwLay = (page) => page.evaluate(() => {
  const p = document.getElementById('tvMkSet'), pr = p.getBoundingClientRect(), cs = getComputedStyle(p);
  const L = pr.left + p.clientLeft + parseFloat(cs.paddingLeft) - 0.5, R = pr.left + p.clientLeft + p.clientWidth - parseFloat(cs.paddingRight) + 0.5;
  const meas = () => {
    const out = [];
    p.querySelectorAll('.tv-mks-r > *, .tv-mks-f > *').forEach((el) => { const r = el.getBoundingClientRect(); if (r.width > 0 && (r.left < L || r.right > R)) out.push(Object.keys(el.dataset || {}).map((k) => k + el.dataset[k]).join('') || el.className || el.tagName); });
    const vOver = [...p.querySelectorAll('.tv-mks-v')].filter((sp) => sp.scrollWidth > sp.clientWidth + 1).map((sp) => Object.keys(sp.dataset).map((k) => k + sp.dataset[k]).join(''));
    const wrapped = [...p.querySelectorAll('.tv-mks-r')].filter((r) => { const ys = [...r.children].map((c) => c.getBoundingClientRect()).filter((b) => b.width > 0).map((b) => (b.top + b.bottom) / 2); return Math.max(...ys) - Math.min(...ys) > 4; })
      .map((r) => (r.classList.contains('tv-mks-bb2') ? 'bb2' : r.dataset.ichRow ? 'ich-' + r.dataset.ichRow : r.querySelector('[data-mk-w]') ? 'ma' + r.querySelector('[data-mk-w]').dataset.mkW : 'bb'));
    return { out, vOver, wrapped, noHS: p.scrollWidth <= p.clientWidth + 1 };
  };
  const now = meas(), S = [...p.querySelectorAll('select')], sb = S[0] && S[0].getBoundingClientRect();
  const keep = [...p.querySelectorAll('.tv-mks-v:not([data-bb-v])')].map((sp) => [sp, sp.textContent]);
  keep.forEach((x) => { x[0].textContent = '23,456.78'; });
  const long = meas();
  keep.forEach((x) => { x[0].textContent = x[1]; });
  return Object.assign(now, { long, lay: document.getElementById('tvRoot').dataset.lay, pw: Math.round(pr.width), vw: innerWidth, inView: pr.left >= -0.5 && pr.right <= innerWidth + 0.5 && pr.bottom <= innerHeight + 0.5, pageHS: document.documentElement.scrollWidth <= innerWidth,
    selFs: S.length ? parseFloat(getComputedStyle(S[0]).fontSize) : 0, selH: sb ? Math.round(sb.height) : 0, selW: sb ? Math.round(sb.width) : 0, fs: parseFloat(cs.fontSize) });
});
// 滑鼠移來移去（指到第一根、中間、最新、沒指著＝「—」）：每一列換不換行、面板多高都不能變
//   （2026-12-21 審查：值的格子只佔 3.4em 時，加權指數「22,284.87」這種值在 300px 面板、有捲軸時一下一行一下兩行，面板跟著跳）
const mkwJit = (page) => page.evaluate(() => {
  const p = document.getElementById('tvMkSet'), n = tvState.mkSer.bars.length, out = [];
  [-1, 0, Math.floor(n / 2), n - 1, -1].forEach((i) => {
    tvMkLegend(i);
    const w = [...p.querySelectorAll('.tv-mks-r')].map((r) => { const ys = [...r.children].map((c) => c.getBoundingClientRect()).filter((b) => b.width > 0).map((b) => (b.top + b.bottom) / 2); return Math.max(...ys) - Math.min(...ys) > 4 ? 1 : 0; }).join('');
    out.push({ i, w, sh: p.scrollHeight, v: [...p.querySelectorAll('[data-ich-v], [data-mk-v]')].map((x) => x.textContent).join('|') });
  });
  tvMkDraw();
  return { out, same: out.every((x) => x.w === out[0].w && x.sh === out[0].sh), vw: p.style.getPropertyValue('--mkvw'), pw: Math.round(p.getBoundingClientRect().width) };
});
async function t15(browser){
  // ── 電腦 1440×900（假資料日K，均線／布林／一目都開著）
  const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, url: '/?embed=chart&kver=v1&code=3034&name=' + q('聯詠') + '&tf=daily' });
  try {
    await spinUntil(page, () => typeof currentChart === 'object' && currentChart.tf === 'daily' && Array.isArray(currentChart.bars) && currentChart.bars.length > 100 && !currentChart.loadingToken, null, 25000);
    await page.click('#cmTvTab');
    await spinUntil(page, () => tvOn() && tvDebug() && tvDebug().bars.length === 91 && !!tvState.daily, null, 15000);
    await page.click('#tvLowTabs [data-tv-low="k"]');
    await spinUntil(page, () => tvMkDebug() && tvMkDebug().n > 200, null, 10000);
    await spin(page, 500);
    // 1. 預設：沒動過的人畫面不變
    const d0 = await mkRedraw(page), D = d0.d;
    check('T15 預設粗細＝原本寫死的：均線 6 條 1.2、布林上下軌 1.1／中軌 1.1、一目轉換 1.4／樞紐 1.4／先行一 1／先行二 1／後行 1.1',
      D.ma.every((x) => x.w === 1.2) && D.bb.w === 1.1 && D.bb.wm === 1.1 && [D.ich.wt, D.ich.wk, D.ich.wa, D.ich.wb, D.ich.wc].join() === '1.4,1.4,1,1,1.1', { ma: D.ma.map((x) => x.w), bb: [D.bb.w, D.bb.wm], ich: [D.ich.wt, D.ich.wk, D.ich.wa, D.ich.wb, D.ich.wc] });
    check('T15 預設畫布：每一種線色實際用的粗細／虛線格子跟改之前一樣（MA5／20／60 1.2、布林 1.1、中軌虛線 4,3、轉換／樞紐 1.4 虛線 5,3、先行一／二 1、後行 1.1）', mkwBad(d0.lw, MKW_DEF).length === 0, { bad: mkwBad(d0.lw, MKW_DEF), lw: d0.lw });
    // 2. ⚙設定：13 個粗細下拉（均線 6、布林 2、一目 5 條線；雲帶、一目總開關那列沒有）
    await page.click('#tvLow [data-tv-mkset]');
    await spin(page, 300);
    const pn = await page.evaluate(() => {
      const p = document.getElementById('tvMkSet'), S = [...p.querySelectorAll('select:not([data-st-i])')], o0 = p.querySelector('[data-mk-w="0"]');
      return { n: S.length, attrs: S.map((s) => Object.keys(s.dataset).map((k) => k + '=' + s.dataset[k]).join('&')).join(), vals: S.map((s) => s.value).join(), opts: o0 ? [...o0.options].map((o) => o.value).join() : '',
        lab: S.map((s) => s.getAttribute('aria-label')).join('|'), tip: S.length > 0 && S.every((s) => s.title === '線的粗細（像素）'), noCloud: !p.querySelector('[data-ich-row="f"] select') && !p.querySelector('[data-ich-row="m"] select'),
        foot: (p.querySelector('.tv-mks-f span') || {}).textContent, btn: (document.querySelector('#tvLow [data-tv-mkset]') || {}).title, bg: S[0] && getComputedStyle(S[0]).backgroundColor, bd: S[0] && getComputedStyle(S[0]).borderTopColor, fs: S[0] && parseFloat(getComputedStyle(S[0]).fontSize),
        afterColor: S.every((s) => { const pv = s.previousElementSibling; return pv && pv.type === 'color'; }) };
    });
    check('T15 ⚙設定：13 個粗細下拉（data-mk-w 0～5、data-bb-w、data-bb-wm、data-ich-w t／k／a／b／c；雲帶、總開關那列沒有），都在顏色後面、值是預設、選項 0.5～5＋現在的 1.2 照大小插進去',
      pn.n === 13 && pn.attrs === 'mkW=0,mkW=1,mkW=2,mkW=3,mkW=4,mkW=5,bbW=,bbWm=,ichW=t,ichW=k,ichW=a,ichW=b,ichW=c' && pn.vals === '1.2,1.2,1.2,1.2,1.2,1.2,1.1,1.1,1.4,1.4,1,1,1.1' && pn.opts === '0.5,1,1.2,1.5,2,2.5,3,4,5' && pn.noCloud && pn.afterColor, pn);
    check('T15 ⚙設定：粗細下拉有中文名字（第 1 條均線粗細、布林上下軌粗細、轉換線粗細…）、滑鼠提示「線的粗細（像素）」、樣子跟輸入框一樣（#111827 底、#475569 框、14px）、⚙均線鈕的提示寫到粗細、下面那行短到放得進同一行',
      pn.lab === '第 1 條均線粗細|第 2 條均線粗細|第 3 條均線粗細|第 4 條均線粗細|第 5 條均線粗細|第 6 條均線粗細|布林上下軌粗細|布林中軌粗細|轉換線粗細|樞紐線粗細|先行帶一粗細|先行帶二粗細|後行線粗細' && pn.tip &&
      pn.bg === 'rgb(17, 24, 39)' && pn.bd === 'rgb(71, 85, 105)' && pn.fs === 14 && /粗細/.test(pn.btn || '') && pn.foot === '改了馬上套用；各週期各記各的', pn);
    // 3. 均線：MA5 改 3（Playwright 選單＝input＋change 都會來）→ 存起來（只動日K 那份）、畫布 MA5 那條用 3、其他線不變
    await page.selectOption('#tvMkSet [data-mk-w="0"]', '3');
    await spin(page, 200);
    const m3 = await mkRedraw(page), l3 = await mkwLS(page), s3 = await page.evaluate(() => {
      const v = document.querySelector('#tvMkSet [data-mk-w="0"]').value;
      tvMkSetPaint();   // 重排一次（關掉再開、換週期都會重排）：預設 1.2 還要在選項裡，改成 3 之後還能選回原本的粗細
      const o = document.querySelector('#tvMkSet [data-mk-w="0"]');
      return { v, v2: o.value, opts: [...o.options].map((x) => x.value).join(), c: tvMkCfg().mas.daily[0].w, m5: tvMkCfg().mas.m5[0].w };
    });
    check('T15 MA5 粗細改 3：馬上存起來（chartTvMkW＝{"daily":{"m":[3,null…]}}，5分、1分、其他 5 條都沒存＝預設 1.2）；chartTvMk 維持原本的格式（沒有 w）；面板重排後選項還有預設 1.2',
      l3.wRaw === '{"daily":{"m":[3,null,null,null,null,null]}}' && !l3.aw && l3.a && !('w' in l3.a.ma[0]) && s3.c === 3 && s3.m5 === 1.2 && m3.d.ma[0].w === 3 && s3.v === '3' && s3.v2 === '3' && s3.opts === '0.5,1,1.2,1.5,2,2.5,3,4,5',
      { w: l3.wRaw, aw: l3.aw, ma0: l3.a && l3.a.ma[0], s3 });
    check('T15 MA5 粗細改 3：畫布上 MA5（#60a5fa）那條用 3 畫、其他線的粗細都沒變', mkwBad(m3.lw, Object.assign({}, MKW_DEF, { '#60a5fa': '3' })).length === 0, { bad: mkwBad(m3.lw, Object.assign({}, MKW_DEF, { '#60a5fa': '3' })), lw: m3.lw });
    // 4. 布林：只發 change（有的瀏覽器選單只發 change）→ 上下軌 2、中軌 0.5（中軌的虛線格子比預設細也不縮）
    await page.evaluate(() => { const a = document.querySelector('#tvMkSet [data-bb-w]'), b = document.querySelector('#tvMkSet [data-bb-wm]'); a.value = '2'; a.dispatchEvent(new Event('change', { bubbles: true })); b.value = '0.5'; b.dispatchEvent(new Event('change', { bubbles: true })); });
    await spin(page, 200);
    const b2 = await mkRedraw(page), lb = await mkwLS(page);
    const wantB = Object.assign({}, MKW_DEF, { '#60a5fa': '3', '#cbd5e1': '2', '#94a3b8': '0.5|4,3' });
    check('T15 布林上下軌改 2、中軌改 0.5：存在 chartTvMkW 日K 那份（5分沒存＝1.1；chartTvMk 的 bb 沒有 w）、畫布上下軌（#cbd5e1）用 2、中軌（#94a3b8）用 0.5 虛線 4,3',
      lb.wRaw === '{"daily":{"m":[3,null,null,null,null,null],"w":2,"wm":0.5}}' && !lb.aw && b2.d.bb.w === 2 && b2.d.bb.wm === 0.5 && mkwBad(b2.lw, wantB).length === 0,
      { w: lb.wRaw, bb: lb.a.bb, bad: mkwBad(b2.lw, wantB) });
    // 5. 一目：樞紐線改 4 → chartTvMkIch 只多存 daily.wk（只存跟預設不一樣的）、畫布樞紐線（#38bdf8）用 4、虛線格子跟著放大（5,3 × 4/1.4）
    await page.selectOption('#tvMkSet [data-ich-w="k"]', '4');
    await spin(page, 200);
    const i4 = await mkRedraw(page), li = await mkwLS(page);
    const wantI = Object.assign({}, wantB, { '#38bdf8': '4|14.29,8.57' });
    check('T15 一目樞紐線粗細改 4：chartTvMkW 日K 那份多存 wk 4（5分、1分不動）、chartTvMkIch 沒動（一樣是空的）、畫布樞紐線（#38bdf8）用 4、虛線格子放大成 14.29,8.57、轉換線還是 1.4 虛線 5,3',
      li.wRaw === '{"daily":{"m":[3,null,null,null,null,null],"w":2,"wm":0.5,"wk":4}}' && JSON.stringify(li.b || {}) === '{}' && i4.d.ich.wk === 4 && mkwBad(i4.lw, wantI).length === 0, { w: li.wRaw, b: li.b, bad: mkwBad(i4.lw, wantI) });
    // 6. 各週期各記各的：5分是自己那份（預設），設定面板也照 5分的；換回日K 還在
    await page.click('#tvLow [data-tv-mktf="m5"]');
    await spinUntil(page, () => tvMkDebug() && tvMkDebug().tf === 'm5', null, 10000);
    await spin(page, 300);
    const t5 = await mkRedraw(page), p5 = await page.evaluate(() => [...document.querySelectorAll('#tvMkSet select:not([data-st-i])')].map((s) => s.value).join());
    await page.click('#tvLow [data-tv-mktf="daily"]');
    await spinUntil(page, () => tvMkDebug() && tvMkDebug().tf === 'daily', null, 10000);
    await spin(page, 300);
    const td = await page.evaluate(() => ({ d: tvMkDebug(), p: [...document.querySelectorAll('#tvMkSet select:not([data-st-i])')].map((s) => s.value).join() }));
    check('T15 各週期各記各的：5分＝預設粗細（畫布 MA5 1.2、布林 1.1、樞紐 1.4，面板也寫預設）、換回日K 還是 3／2／0.5／4',
      t5.d.tf === 'm5' && t5.d.ma[0].w === 1.2 && t5.d.bb.w === 1.1 && t5.d.bb.wm === 1.1 && t5.d.ich.wk === 1.4 && (t5.lw['#60a5fa'] || []).join(';') === '1.2' && p5 === '1.2,1.2,1.2,1.2,1.2,1.2,1.1,1.1,1.4,1.4,1,1,1.1' &&
      td.d.ma[0].w === 3 && td.d.bb.w === 2 && td.d.bb.wm === 0.5 && td.d.ich.wk === 4 && td.p === '3,1.2,1.2,1.2,1.2,1.2,2,0.5,1.4,4,1,1,1.1', { m5: { ma0: t5.d.ma[0].w, bb: [t5.d.bb.w, t5.d.bb.wm], wk: t5.d.ich.wk, lw: t5.lw['#60a5fa'], p5 }, daily: td.p });
    // 6b. 一目五條線、MA20 都改成不一樣的粗細（先行帶一／二預設都是 1，接錯了只看預設抓不到）：每一種線色各用各的、虛線格子跟著放大、存的鑰匙各是各的
    await page.selectOption('#tvMkSet [data-ich-w="t"]', '2');
    await page.selectOption('#tvMkSet [data-ich-w="a"]', '3');
    await page.selectOption('#tvMkSet [data-ich-w="b"]', '0.5');
    await page.selectOption('#tvMkSet [data-ich-w="c"]', '5');
    await page.selectOption('#tvMkSet [data-mk-w="2"]', '2.5');
    await spin(page, 200);
    const i5 = await mkRedraw(page), l5 = await mkwLS(page);
    const want5 = Object.assign({}, wantI, { '#ff5a1f': '2|7.14,4.29', '#ec4899': '3', '#0ea5e9': '0.5', '#a3e635': '5', '#f59e0b': '2.5' });
    check('T15 一目五條線＋MA20 各改各的（轉換 2、樞紐 4、先行一 3、先行二 0.5、後行 5、MA20 2.5）：畫布每一種線色用自己的粗細、轉換線虛線放大成 7.14,4.29；chartTvMkW 每一個鑰匙各是各的',
      mkwBad(i5.lw, want5).length === 0 && [i5.d.ich.wt, i5.d.ich.wk, i5.d.ich.wa, i5.d.ich.wb, i5.d.ich.wc].join() === '2,4,3,0.5,5' && i5.d.ma[2].w === 2.5 &&
      l5.wRaw === '{"daily":{"m":[3,null,2.5,null,null,null],"w":2,"wm":0.5,"wt":2,"wk":4,"wa":3,"wb":0.5,"wc":5}}' && !l5.aw, { bad: mkwBad(i5.lw, want5), w: l5.wRaw });
    // 6c. 舊版頁面（還沒重新整理的看盤視窗、別的分頁、別台）按 1分／5分／日：照它認得的欄位重寫 chartTvMk、chartTvMkIch（沒有粗細）→ 粗細不能被洗掉
    const old = await page.evaluate(() => {
      const cfg = tvMkCfg(), ma0 = (a) => a.map((x) => ({ p: x.p, c: x.c, on: x.on })), bb0 = (b) => ({ on: b.on, p: b.p, k: b.k, c: b.c, cm: b.cm }), mas = {}, bbs = {};
      ['m1', 'm5', 'daily'].forEach((k) => { mas[k] = ma0(cfg.mas[k]); bbs[k] = bb0(cfg.bbs[k]); });
      const ich = {}; ['m1', 'm5', 'daily'].forEach((k) => { const d = {}; Object.keys(cfg.ichs[k]).forEach((f) => { if (!/^w[tkabc]$/.test(f) && cfg.ichs[k][f] !== TV_MK_ICH_DEF[f]) d[f] = cfg.ichs[k][f]; }); if (Object.keys(d).length) ich[k] = d; });
      localStorage.setItem('chartTvMk', JSON.stringify({ tf: 'm5', ma: mas.m5, mas: mas, bb: bbs.m5, bbs: bbs }));
      localStorage.setItem('chartTvMkIch', JSON.stringify(ich));
      const c = tvMkCfg(), r = { tf: c.tf, ma: [c.mas.daily[0].w, c.mas.daily[2].w].join(), bb: [c.bbs.daily.w, c.bbs.daily.wm].join(), ich: TV_MK_W_ICH.map((k) => c.ichs.daily[k]).join(), m5: c.ma[0].w };
      tvMkSave({ tf: 'daily', mas: c.mas, bbs: c.bbs, ichs: c.ichs });   // 換回日K
      return r;
    });
    check('T15 舊版頁面存 chartTvMk（{tf,ma,mas,bb,bbs}，沒有粗細）、chartTvMkIch（沒有 wt～wc）之後：日K 的粗細全部還在（MA5 3、MA20 2.5、布林 2／0.5、一目 2／4／3／0.5／5）',
      old.tf === 'm5' && old.ma === '3,2.5' && old.bb === '2,0.5' && old.ich === '2,4,3,0.5,5' && old.m5 === 1.2, old);
    // 6d. 跨裝置同步只寫進 chartTvMkW：不整頁重開（CSYNC_LIVE）、小 K 線馬上照新的粗細畫
    const sw = await page.evaluate(() => { window.__noReload = 1; const kv = csyncSnap(), o = JSON.parse(kv.chartTvMkW || '{}'); o.daily = Object.assign({}, o.daily, { wc: 1.5 }); kv.chartTvMkW = JSON.stringify(o); return { live: CSYNC_LIVE.test('chartTvMkW'), r: csyncApply({ kv: kv, at: Date.now(), dev: 'other' }) }; });
    await spin(page, 1500);
    const sw2 = await page.evaluate(() => ({ alive: window.__noReload === 1, wc: tvMkDebug().ich.wc, sel: document.querySelector('#tvMkSet [data-ich-w="c"]').value }));
    const sw3 = await mkRedraw(page);
    check('T15 同步只改到 chartTvMkW（後行線 5→1.5）：在 CSYNC_LIVE 裡、格子不整頁重開、小 K 線跟⚙面板都照新的（畫布後行線 #a3e635 用 1.5）',
      sw.live && sw.r && sw2.alive && sw2.wc === 1.5 && sw2.sel === '1.5' && (sw3.lw['#a3e635'] || []).join(';') === '1.5', { sw, sw2, lw: sw3.lw['#a3e635'] });
    // 7. 存的是壞值（0、99、"x"、null、負的、字串 "2"、整個週期是字串）→ 預設；2.75 → 2.8、0.55 → 0.6（一位小數）、6 留著；
    //    chartTvMk／chartTvMkIch 裡的 w 不算（粗細只認 chartTvMkW）；存檔照樣只留跟預設不一樣的；不在選項裡的 2.8 跟預設 1.2 都照大小插進下拉
    const bad = await page.evaluate(() => {
      localStorage.setItem('chartTvMkW', JSON.stringify({ m1: 'x', m5: { m: [2], wt: 2.5 }, daily: { m: [0, 99, 'x', null, 2.75, 6], w: 0.4, wm: '2', wt: 0, wk: 99, wa: 'x', wb: 0.55, wc: -1 } }));   // 5分那份 MA5 2、轉換線 2.5：等一下還原預設（日K）不能動到
      const o = JSON.parse(localStorage.getItem('chartTvMk'));
      o.mas.daily = o.mas.daily.map((x) => Object.assign({}, x, { w: 4 })); o.ma = o.mas.daily; o.bbs.daily = Object.assign({}, o.bbs.daily, { w: 4, wm: 4 }); o.bb = o.bbs.daily;
      localStorage.setItem('chartTvMk', JSON.stringify(o));
      localStorage.setItem('chartTvMkIch', JSON.stringify({ daily: { t: 12, wk: 4 } }));
      const c = tvMkCfg(); tvMkSetPaint(); tvLowPaint();
      const sel = document.querySelector('#tvMkSet [data-mk-w="4"]');
      return { ma: c.ma.map((x) => x.w).join(), bb: [c.bb.w, c.bb.wm].join(), ich: [c.ich.wt, c.ich.wk, c.ich.wa, c.ich.wb, c.ich.wc, c.ich.t].join(), opts: [...sel.options].map((x) => x.value).join(), val: sel.value,
        pack: JSON.stringify(tvMkIchPack(c.ichs)), wpack: JSON.stringify(tvMkWPack(c)), m5: c.mas.m5[0].w, m1: c.mas.m1.map((x) => x.w).join() };
    });
    check('T15 存的粗細是壞值（0、99、"x"、null、0.4、"2"、-1）→ 改回預設；2.75→2.8、0.55→0.6、6 留著；chartTvMk／chartTvMkIch 裡的 w 不算；兩個存檔都只留跟預設不一樣的；2.8、1.2 照大小插進下拉',
      bad.ma === '1.2,1.2,1.2,1.2,2.8,6' && bad.bb === '1.1,1.1' && bad.ich === '1.4,1.4,1,0.6,1.1,12' && bad.pack === '{"daily":{"t":12}}' &&
      bad.wpack === '{"m5":{"m":[2,null,null,null,null,null],"wt":2.5},"daily":{"m":[null,null,null,null,2.8,6],"wb":0.6}}' && bad.opts === '0.5,1,1.2,1.5,2,2.5,2.8,3,4,5' && bad.val === '2.8' && bad.m5 === 2 && bad.m1 === '1.2,1.2,1.2,1.2,1.2,1.2', bad);
    // 8. 還原預設：日K 的粗細全部回預設（畫布也是），5分那份（MA5 2、轉換線 2.5）不動
    await page.click('#tvMkSet [data-tv-mkrst]');
    await spin(page, 300);
    const r0 = await mkRedraw(page), lr = await mkwLS(page), pr = await page.evaluate(() => [...document.querySelectorAll('#tvMkSet select:not([data-st-i])')].map((s) => s.value).join());
    check('T15 還原預設：日K 的粗細全部回預設（存的、畫布、面板），5分那份（MA5 2、轉換線 2.5）不動；chartTvMk 又是原本的格式（沒有 w）',
      lr.wRaw === '{"m5":{"m":[2,null,null,null,null,null],"wt":2.5}}' && JSON.stringify(lr.b) === '{}' && !lr.aw && mkwBad(r0.lw, MKW_DEF).length === 0 && pr === '1.2,1.2,1.2,1.2,1.2,1.2,1.1,1.1,1.4,1.4,1,1,1.1',
      { w: lr.wRaw, b: lr.b, aw: lr.aw, bad: mkwBad(r0.lw, MKW_DEF), pr });
    // 9. 存的長度：跨裝置同步每個值最多 2000 字——三個週期、每一條都改到最長（期數 480、關著、倍數 4.5、粗細 5.5）；chartTvMk 還是原本的格式（每一條只有 p、c、on）
    const len = await page.evaluate(() => {
      const keep = [localStorage.getItem('chartTvMk'), localStorage.getItem('chartTvMkIch'), localStorage.getItem('chartTvMkW')];
      try {
        const ma = TV_MK_DEF.map((x, i) => ({ p: 480 - i, c: '#12345' + i, on: false, w: 5.5 })), bb = { on: false, p: 480, k: 4.5, c: '#123456', cm: '#654321', w: 5.5, wm: 5.5 };
        const ich = { on: false, t: 480, k: 480, s: 480, d: 480, tOn: false, kOn: false, aOn: false, bOn: false, cOn: false, fOn: false, ct: '#123456', ck: '#123457', ca: '#123458', cb: '#123459', cc: '#12345a', cu: '#12345b', cd: '#12345c', wt: 5.5, wk: 5.5, wa: 5.5, wb: 5.5, wc: 5.5 };
        tvMkSave({ tf: 'daily', ma: ma, mas: { m1: ma, m5: ma, daily: ma }, bb: bb, bbs: { m1: bb, m5: bb, daily: bb }, ich: ich, ichs: { m1: ich, m5: ich, daily: ich } });
        const a = localStorage.getItem('chartTvMk'), b = localStorage.getItem('chartTvMkIch'), w = localStorage.getItem('chartTvMkW'), c = tvMkCfg(), snap = csyncSnap(), o = JSON.parse(a);
        const oldFmt = ['m1', 'm5', 'daily'].every((k) => o.mas[k].every((x) => Object.keys(x).join() === 'p,c,on') && Object.keys(o.bbs[k]).join() === 'on,p,k,c,cm') && Object.keys(o).join() === 'tf,ma,mas,bb,bbs' && !/"w[tkabc]"/.test(b);
        return { a: a.length, b: b.length, w: w.length, oldFmt, snap: snap.chartTvMk === a && snap.chartTvMkIch === b && snap.chartTvMkW === w, back: c.mas.m1[5].w === 5.5 && c.bbs.m5.wm === 5.5 && c.ichs.m1.wc === 5.5 && c.ichs.daily.t === 480 };
      } finally { ['chartTvMk', 'chartTvMkIch', 'chartTvMkW'].forEach((k, i) => { if (keep[i] === null) localStorage.removeItem(k); else localStorage.setItem(k, keep[i]); }); }
    });
    check('T15 存的長度：三個週期每一條都改到最長，chartTvMk ' + len.a + ' 字（原本的格式、< 1200）、chartTvMkIch ' + len.b + ' 字（< 1000）、chartTvMkW ' + len.w + ' 字（< 500），同步上限 2000、都會被同步、讀回來一樣',
      len.a < 1200 && len.b < 1000 && len.w < 500 && len.oldFmt && len.snap && len.back, len);
    // 10. 版面（電腦）：面板沒有橫向捲動、東西都在面板裡；截圖（MA5 改 3、樞紐線改 2.5，看得出變粗）
    await page.selectOption('#tvMkSet [data-mk-w="0"]', '3');
    await page.selectOption('#tvMkSet [data-ich-w="k"]', '2.5');
    await spin(page, 300);
    const ly = await mkwLay(page);
    check('T15 電腦 1440×900（' + ly.lay + '，面板 ' + ly.pw + 'px）：面板沒有橫向捲動、每一列的開關／期數／顏色／粗細都在面板裡、值的字沒被切掉、只有布林第二列換行；值寫到「23,456.78」那麼長也一樣',
      ly.lay === 'tv-L' && ly.noHS && !ly.out.length && !ly.vOver.length && ly.wrapped.join() === 'bb2' && ly.long.noHS && !ly.long.out.length && !ly.long.vOver.length && ly.long.wrapped.join() === 'bb2' && ly.inView && ly.pageHS, ly);
    await shot(page, 't15_mkw_desk');
    // 10b. 電腦 1024×768（面板 340px）：直的也要放得下（不出現捲軸），下面那行「還原預設＋說明」只佔一行（2026-12-21 審查：說明太長換到第二行、面板多 20px 就要捲）
    await page.setViewportSize({ width: 1024, height: 768 });
    await spin(page, 500);
    const v1 = await page.evaluate(() => { const p = document.getElementById('tvMkSet'), f = p.querySelector('.tv-mks-f'); return { lay: document.getElementById('tvRoot').dataset.lay, pw: Math.round(p.getBoundingClientRect().width), sh: p.scrollHeight, ch: p.clientHeight, fh: Math.round(f.getBoundingClientRect().height) }; });
    const v1j = await mkwJit(page);
    check('T15 電腦 1024×768（' + v1.lay + '，面板 ' + v1.pw + 'px）：面板直的放得下（' + v1.sh + ' ≤ ' + v1.ch + '）、下面那行只佔一行（' + v1.fh + 'px）、滑鼠移來移去每一列換不換行都不變',
      v1.sh <= v1.ch + 1 && v1.fh <= 30 && v1j.same, { v1, v1j });
    check('T15 電腦：沒有 pageerror', errors.length === 0, errors);
  } finally { await context.close(); }
  // ── 手機個股頁 iframe（iPhone 13 直的 tv-S，畫面 390×844）：粗細下拉 16px（iPhone 小於 16px 會放大整頁）、面板在畫面裡、沒有橫向捲動；手指選了照樣存
  {
    const { context, page, errors } = await openPage(browser, { device: devices['iPhone 13'], viewport: { width: 390, height: 844 }, url: '/?embed=chart&kver=v1&code=2330&name=' + q('台積電') + '&compact=1&mobile=1&tf=mtrend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0 && !!tvState.daily, null, 15000);
      await page.tap('#tvLowTabs [data-tv-low="k"]');
      await spin(page, 600);
      await page.tap('#tvLow [data-tv-mkset]');
      await spin(page, 300);
      await page.selectOption('#tvMkSet [data-mk-w="0"]', '3');
      await spin(page, 300);
      const ly = await mkwLay(page), ph = await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('chartTvMkW') || '{}'), tf = tvMkCfg().tf; return { tf, ls: ((o[tf] || {}).m || [])[0], d: tvMkDebug() && tvMkDebug().ma[0].w }; });
      check('T15 手機 iPhone 13（' + ly.lay + '，' + ly.vw + 'px 寬、面板 ' + ly.pw + 'px）：粗細下拉 16px、面板在畫面裡、沒有橫向捲動、東西都沒被切掉；值寫到「23,456.78」那麼長也一樣',
        ly.lay === 'tv-S' && ly.selFs >= 16 && ly.inView && ly.pageHS && ly.noHS && !ly.out.length && !ly.vOver.length && ly.long.noHS && !ly.long.out.length && !ly.long.vOver.length, ly);
      check('T15 手機：MA5 粗細選 3 → 馬上套用、存起來', ph.ls === 3 && ph.d === 3, ph);
      await shot(page, 't15_mkw_phone');
      check('T15 手機：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // ── 看盤版面格子（700×460，tv-M）右欄拉寬到 60%：設定面板縮到最窄 300px，還是放得下、沒有橫向捲動（值太長就換到下一行，不能切掉）
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 700, height: 460 }, url: '/?embed=chart&code=2330&name=' + q('台積電') + '&compact=1&kver=wen&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0 && !!tvState.daily, null, 15000);
      await page.evaluate(() => { localStorage.setItem('tvSplit', '0.6'); tvState.splitLoaded = false; tvRender(); });
      await spin(page, 300);
      await page.click('#tvLowTabs [data-tv-low="k"]');
      await spin(page, 800);
      await page.click('#tvLow [data-tv-mkset]');
      await spin(page, 300);
      const ly = await mkwLay(page);
      check('T15 看盤格子 700×460 右欄拉到 60%（' + ly.lay + '，面板 ' + ly.pw + 'px）：沒有橫向捲動、東西都在面板裡、值的字沒被切掉（太長的換行）；值寫到「23,456.78」那麼長也一樣',
        ly.lay === 'tv-M' && ly.pw <= 302 && ly.noHS && !ly.out.length && !ly.vOver.length && ly.long.noHS && !ly.long.out.length && !ly.long.vOver.length, ly);
      await shot(page, 't15_mkw_board');
      check('T15 看盤格子：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  // ── 看盤格子（700×460，右欄 60%、面板 300px）放加權指數（值是「23,0xx.xx」五位數）：滑鼠移來移去每一列換不換行、面板高度都不變
  {
    const { context, page, errors } = await openPage(browser, { viewport: { width: 700, height: 460 }, url: '/?embed=chart&code=IDX_TAIEX&name=' + q('加權指數') + '&compact=1&kver=wen&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0, null, 15000);
      await page.evaluate(() => { localStorage.setItem('tvSplit', '0.6'); localStorage.setItem('chartTvMk', JSON.stringify({ tf: 'daily' })); tvState.splitLoaded = false; tvRender(); });
      await spin(page, 300);
      await page.click('#tvLowTabs [data-tv-low="k"]');
      await spinUntil(page, () => tvMkDebug() && tvMkDebug().tf === 'daily' && tvMkDebug().n > 100, null, 10000);
      await page.click('#tvLow [data-tv-mkset]');
      await spin(page, 300);
      const j = await mkwJit(page), ly = await mkwLay(page);
      check('T15 看盤格子放加權指數（面板 ' + j.pw + 'px、值的格子 ' + j.vw + '）：滑鼠指到第一根／中間／最新／沒指著，每一列換不換行、面板高度都一樣；沒有橫向捲動、值沒被切掉',
        j.same && /^\d+px$/.test(j.vw) && j.out.some((x) => /\d{2},\d{3}\.\d{2}/.test(x.v)) && j.out.some((x) => /—/.test(x.v)) && ly.noHS && !ly.out.length && !ly.vOver.length, { j, ly: { out: ly.out, vOver: ly.vOver, wrapped: ly.wrapped } });
      check('T15 看盤格子（加權指數）：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
}
// T13（2026-12-18 XQ 校正）期貨 15 分K 的天燈：用台指期近月 12/17 的 XQ 15 分截圖對過（23 顆燈、3 次翻轉、翻轉後的紅線位置、首次天燈直線）。
// 只套在「期貨＋15 分」；同一份 K 棒換成股票代號、或換成 60 分／5 分，必須還是原本的規則（對照組）
async function t13(browser){
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'txf_15m_1217.json'), 'utf8'));
  const XQ_LAMP = [151, 152, 153, 154, 207, 168, 171, 172, 173, 189, 192, 199, 200, 222, 223, 224, 226, 228, 230, 231, 241, 242, 247];
  const { context, page, errors } = await openPage(browser, { viewport: { width: 1100, height: 700 }, url: '/?embed=chart&code=IDX_TXF&name=' + q('台指期') + '&compact=1&kver=wen' });
  try {
    const ready = await spinUntil(page, () => typeof chartKitCompute === 'function' && typeof currentChart === 'object', null, 15000);
    check('T13 頁面載入、chartKitCompute 在', ready);
    const run = (code, agg, tfBase) => page.evaluate((a) => {
      const keep = { code: currentChart.code, agg: currentChart.agg };
      currentChart.code = a.code; currentChart.agg = a.agg;
      try {
        const k = chartKitCompute(a.bars, a.tf, false, 'wen'), n = a.bars.length, idx = (arr, f) => { const o = []; for (let i = 139; i < n; i++) if (f(arr[i])) o.push(i); return o; };
        return { kUp: k.tdM && k.tdM.kUp, lampFix: k.tdM && k.tdM.lampFix, subGap: k.tdM && k.tdM.subGap, lamps: idx(k.td1.step, (x) => x === 1), flips: idx(k.td1.step, (x) => x === 2), line: k.td1.line, first: idx(k.tdSub.first, (x) => !!x) };
      } finally { currentChart.code = keep.code; currentChart.agg = keep.agg; }
    }, { bars: fx.bars, code, agg, tf: tfBase || 'm5' });
    const r = await run('IDX_TXF', 15);
    const miss = XQ_LAMP.filter((x) => !r.lamps.includes(x)), extra = r.lamps.filter((x) => !XQ_LAMP.includes(x));
    check('T13 台指期 15 分：XQ 的 23 顆燈全亮（含 151 藍、189 紅）、沒有多的（193 是截圖上沒讀到的一顆，容許）', miss.length === 0 && extra.every((x) => x === 193), { miss, extra });
    check('T13 台指期 15 分：翻轉剛好 3 次（161 紅、205 藍、218 紅）', JSON.stringify(r.flips) === '[161,205,218]', r.flips);
    check('T13 台指期 15 分：161 翻紅後紅線＝最近 5 根最低點 35051（不是 4 根的 35453）；189 亮燈後線 36840', [163, 164, 165, 166].every((i) => r.line[i] === 35051) && r.line[190] === 36840 && r.line[191] === 36840, [r.line[163], r.line[190]]);
    check('T13 台指期 15 分：首次天燈直線在 152、192、222（沉寂門檻 17 根；原本 35 根漏掉 192）', JSON.stringify(r.first) === '[152,192,222]', r.first);
    check('T13 台指期 15 分：用的是 15 分那組參數（視窗 13、紅線 5 根、門檻 17）', r.lampFix === 13 && r.kUp === 5 && r.subGap === 17, r);
    // 對照組：一模一樣的 K 棒，換成股票／別的週期，照原本的規則
    const s = await run('2330', 15);
    check('T13 對照：同一份 K 棒、股票代號 → 原規則（151、189 不亮、紅線 4 根 35453、首次天燈沒有 192）', !s.lamps.includes(151) && !s.lamps.includes(189) && s.line[163] === 35453 && !s.first.includes(192) && s.kUp === 4 && !s.lampFix && s.subGap === 35, { lamps: s.lamps.filter((x) => x === 151 || x === 189), l163: s.line[163], first: s.first, kUp: s.kUp });
    const f60 = await run('IDX_TXF', 60), f5 = await run('IDX_TXF', null);
    check('T13 對照：期貨 60 分、5 分（不合併）→ 原規則（4 根、沒有固定視窗、門檻 35）', f60.kUp === 4 && !f60.lampFix && f60.subGap === 35 && f5.kUp === 4 && !f5.lampFix && f5.subGap === 35, { f60: [f60.kUp, f60.lampFix, f60.subGap], f5: [f5.kUp, f5.lampFix, f5.subGap] });
    const cdf = await run('IDX_CDF', 15);
    check('T13 其他期貨（IDX_CDF）15 分也用 15 分那組', cdf.lampFix === 13 && cdf.kUp === 5, [cdf.lampFix, cdf.kUp]);
    // 提示文字跟著用的參數走：紅線「最近 N 根」
    check('T13 沒有 pageerror', errors.length === 0, errors);
  } finally { await context.close(); }
}
// ═════════ T16：SOXX、台積電 ADR 也有走勢圖（2026-12-22 使用者：看盤版面 2×1，左格 SOXX、右格沒有走勢圖跟 K 線） ═════════
// 一個交易日＝紐約 20:00 起 24 小時（冬令台北 09:00、夏令 08:00）；第幾分鐘：0 白天盤、480 盤前、810 正常時段、1200 盤後。
// us16：from＝第一根的時間、a～b＝第幾分鐘到第幾分鐘；ref(分鐘) 回那根的 prevRef（Worker 正常時段收過盤的那天不給）
function us16(from, a, b, p0, seed, ref, step){
  const out = [], rnd = lcg(seed);
  let p = p0;
  for (let i = a; i < b; i += step || 1){
    const c = Math.round((p + (rnd() - 0.5) * 0.2) * 100) / 100, reg = i >= 810 && i < 1200;
    const x = { ts: from + i * 60000, open: p, high: Math.max(p, c) + 0.05, low: Math.min(p, c) - 0.05, close: c, volume: (reg ? 90000 : 200) + Math.floor(rnd() * 100) }, r = ref(i);
    if (r) x.ref = r;
    out.push(x); p = c;
  }
  return out;
}
function us16Set(id, m1, d1){
  const m5 = [];
  m1.forEach((b) => { const k = Math.floor(b.ts / 300000) * 300000, L = m5[m5.length - 1]; if (L && L.ts === k){ L.high = Math.max(L.high, b.high); L.low = Math.min(L.low, b.low); L.close = b.close; L.volume += b.volume; } else m5.push(Object.assign({}, b, { ts: k })); });
  IDX[id] = { m1, m5, d1 };
}
const us16D = (lastDay, close) => daily(120, close, 5000000).filter((b) => b.ts <= lastDay).map((b, i, a) => (i === a.length - 1 ? Object.assign({}, b, { close }) : b));
const us16State = () => { const m = tvDebug(); return { date: m.date, notToday: m.notToday, s: m.sess.s, n: m.sess.n, bars: m.bars.length, ref: m.ref, unit: m.unit, avg: m.avgNow, open: m.open, hi: m.hi, price: m.price, chg: m.chg, live: m.live, vol: m.vol, yVol: m.yVol,
  head: document.getElementById('tvHead').textContent, note: document.getElementById('tvNote').textContent, book: document.getElementById('tvBook').textContent, io: document.getElementById('tvIo').textContent, ioTip: document.getElementById('tvIo').title,
  foot: (document.querySelector('#tvLow .foot') || {}).textContent || '', quote: document.getElementById('tvQuote').textContent, txt: [...window.__tvTxt], mag: window.__tvMag }; };
async function t16(browser){
  const D15 = Date.parse('2026-12-15T09:00:00+08:00'), D16 = D15 + 86400e3, vp = { width: 1280, height: 800 };
  const prev = us16(D15, 0, 1440, 148, 3, (i) => (i < 810 ? 147 : i < 1200 ? 0 : 150));   // 前一天整天：正常時段收過了，Worker 不給 ref；盤後跟 150 比
  const open16 = async (o) => { const x = await openPage(browser, Object.assign({ viewport: vp, url: '/?embed=chart&code=IDX_SOXX&name=SOXX&tf=trend' }, o)); x.ok = await spinUntil(x.page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0 && !!tvState.daily, null, 12000); await spin(x.page, 1500); return x; };
  const lowK = async (page, tf) => { await page.click('#tvLowTabs [data-tv-low="k"]'); await page.click('#tvLow [data-tv-mktf="' + tf + '"]'); await spinUntil(page, (t) => { const d = tvMkDebug(); return !!d && d.tf === t; }, tf, 8000); await spin(page, 500); return page.evaluate(() => tvMkDebug()); };
  const none = (m) => ({ bars: 0, txt: [], head: '', note: '', book: '', io: '', ioTip: '', foot: '', quote: '', ref: {}, bad: m });
  const st = async (x) => (x.ok ? x.page.evaluate(us16State) : none('走勢圖沒有開'));
  {   // 台灣白天（冬令）：這一盤從 09:00 開始
    const gapB = prev.filter((b) => b.ts < D15 + 1300 * 60000 || b.ts >= D15 + 1380 * 60000);   // 盤後有 80 分鐘沒成交：不能當成換一盤
    us16Set('soxx', gapB.concat(us16(D16, 0, 91, 150.5, 5, () => 150)), us16D('2026-12-15', 150));
    const x = await open16({ time: '2026-12-16T10:30:30+08:00' });
    try {
      const s = await st(x);
      check('T16 SOXX 台灣白天：有走勢圖，只畫今天這一盤（09:00 起 91 根、橫軸到 17:00 盤前開始）', x.ok && s.bars === 91 && s.date === '2026-12-16' && !s.notToday && s.s === 540 && s.n === 480, s);
      check('T16 SOXX：漲跌跟昨收 150 比', x.ok && s.ref.v === 150 && s.ref.src === '昨收' && Math.abs(s.chg - (s.price - 150)) < 1e-6, s);
      const miss = ['9', '13', '17'].filter((t) => !s.txt.includes(t));
      check('T16 SOXX 白天：時間刻度 9、13、17（還沒到的 22:30 不寫）', x.ok && !miss.length && !s.txt.includes('22:30'), { miss, txt: s.txt.slice(0, 40) });
      check('T16 SOXX：有均價線（標「估」）、有畫量、單位「股」', x.ok && s.avg > 0 && /均價\(估\)/.test(s.quote) && s.mag > 0 && s.unit === '股', s);
      // 疊圖的迴歸通道要前兩盤完整的 K 棒，這裡的假資料只有這一盤 → 只會多這一句（2026-12-27）
      check('T16 SOXX：標題寫「白天盤」、下面沒有多餘的說明', /白天盤/.test(s.head) && s.note.replace('迴歸通道要前 2 個交易日完整的 K 棒，現在不夠，先不畫', '') === '', s);
      check('T16 SOXX：五檔、內外盤、明細照實寫美股沒有（不是「指數沒有」）', /美股沒有五檔/.test(s.book) && /美股/.test(s.ioTip) && !/指數/.test(s.ioTip) && /美股沒有五檔與逐筆/.test(s.foot), s);
      check('T16 SOXX：沒有問證交所報價、個股 1 分K', !x.reqs['/api/quote-book'] && !Object.keys(x.reqs).some((k) => /^\/api\/bars/.test(k)), x.reqs);
      if (x.ok){
        const a = x.reqs['/api/idx-bars/soxx']; await spin(x.page, 30000); const n = x.reqs['/api/idx-bars/soxx'] - a;
        check('T16 SOXX：有在交易時約 10 秒更新一次（30 秒內 2～4 次）', n >= 2 && n <= 4, n);
        const g = await x.page.evaluate(() => { const r = document.getElementById('tvCanvas').getBoundingClientRect(); return { x: r.left + tvState.g.L + 40, y: r.top + tvState.g.T + tvState.g.H / 2 }; });
        await x.page.mouse.move(g.x, g.y); for (let k = 0; k < 4; k++){ await x.page.mouse.wheel(0, -100); await spin(x.page, 250); }
        const z0 = await x.page.evaluate(() => tvState.zoom), r0 = x.reqs['/api/idx-bars/soxx']; await spin(x.page, 12000);
        const z1 = await x.page.evaluate(() => tvState.zoom); check('T16 SOXX：滾輪放大後，資料更新了還是放大的（不會跳回整盤）', !!z0 && !!z1 && z0.a === z1.a && z0.b === z1.b && x.reqs['/api/idx-bars/soxx'] > r0, { z0, z1 });
        const k1 = await lowK(x.page, 'm1'); check('T16 小 K 線 1分：前一天＋今天都有', k1 && k1.tf === 'm1' && k1.n === 1360 + 91 && k1.last.t === D16 + 90 * 60000, k1 && [k1.tf, k1.n]);
        const k5 = await lowK(x.page, 'm5'); check('T16 小 K 線 5分：接得上、沒有重複', k5 && k5.tf === 'm5' && k5.n === 272 + 19, k5 && [k5.tf, k5.n]);
        const dw = await mkRedraw(x.page), G = dw.d.g, dt = dw.at.filter((o) => /^\d\d\/\d\d$/.test(o[0])); check('T16 小 K 線 5分：換一盤（09:00）畫紅色分隔線、寫日期；盤後停 80 分鐘不畫', (dw.lw['#ff3b3b'] || []).includes('3|6,6') && dt.length === 1 && dt[0][0] === '12/16' && Math.abs(dt[0][1] + 15 - (G.L + (dw.d.n - 19 - G.start + 0.5) * G.bw)) < 20, { dt, G });
        const kd = await lowK(x.page, 'daily'); check('T16 小 K 線 日：還沒開盤，最後一根是昨天（白天盤不算進日K）', kd && kd.tf === 'daily' && kd.last.t === '2026-12-15' && kd.last.c === 150, kd && [kd.tf, kd.last]);
        await shot(x.page, 't16_soxx_day');
      }
      check('T16 SOXX 白天：沒有 pageerror', x.errors.length === 0, x.errors);
    } finally { await x.context.close(); }
  }
  {   // 台灣半夜（紐約正常時段）：跨過台北 00:00 還是同一盤；日K 今天那根只算正常時段
    const td = us16(D16, 0, 960, 150.5, 5, () => 150); td[100].high = 190;   // 白天盤一根很高的：不能算進日K
    us16Set('soxx', prev.concat(td), us16D('2026-12-15', 150));
    const x = await open16({ time: '2026-12-17T01:00:10+08:00' });
    try {
      const s = await st(x), rg = td.slice(810);
      check('T16 SOXX 台北 01:00：還是 12/16 那一盤（960 根，不會從 00:00 重新開始）、標題寫「盤中」', x.ok && s.bars === 960 && s.date === '2026-12-16' && !s.notToday && s.s === 540 && /盤中/.test(s.head), s);
      const miss = ['9', '17', '22:30', '5'].filter((t) => !s.txt.includes(t));
      check('T16 SOXX 正常時段：橫軸到 05:00 收盤，刻度有 9、17、22:30、5', x.ok && s.n === 1200 && !miss.length, { n: s.n, miss, txt: s.txt.slice(0, 40) });
      if (x.ok){
        const kd = await lowK(x.page, 'daily'), L = kd && kd.last;
        check('T16 小 K 線 日：今天那根＝正常時段的開高低收量', !!L && L.t === '2026-12-16' && L.o === rg[0].open && Math.abs(L.h - Math.max(...rg.map((b) => b.high))) < 1e-9 && Math.abs(L.l - Math.min(...rg.map((b) => b.low))) < 1e-9 && L.c === rg[rg.length - 1].close && L.v === sum(rg, (b) => b.volume), L);
      }
    } finally { await x.context.close(); }
  }
  {   // 盤後：這一盤的昨收不變；日K 收盤用官方收盤
    const td = us16(D16, 0, 1260, 150.5, 5, (i) => (i < 1200 ? 150 : 152.34));
    us16Set('soxx', prev.concat(td), us16D('2026-12-15', 150));
    const x = await open16({ time: '2026-12-17T06:00:10+08:00' });
    try {
      const s = await st(x);
      check('T16 SOXX 盤後：昨收還是 150、標題寫「盤後」、橫軸整天', x.ok && s.n === 1440 && s.ref.v === 150 && s.date === '2026-12-16' && !s.notToday && /盤後/.test(s.head), s);
      if (x.ok){ const kd = await lowK(x.page, 'daily'); check('T16 小 K 線 日：收盤用官方收盤 152.34（盤後的價格不算）', kd && kd.last.t === '2026-12-16' && kd.last.c === 152.34, kd && kd.last); }
    } finally { await x.context.close(); }
  }
  {   // Naver 還沒換成今天的收盤（盤後第一批 ref 還是昨天的 150）；TradingView 接不上（16:00 那根平的、沒有 ref）
    const lag = us16(D16, 0, 1210, 150.5, 5, () => 150), rg = lag.slice(810, 1200);
    us16Set('soxx', prev.concat(lag), us16D('2026-12-15', 150));
    const x = await open16({ time: '2026-12-17T05:10:10+08:00' });
    try { const kd = x.ok ? await lowK(x.page, 'daily') : null; check('T16 小 K 線 日：剛收盤、報價還沒換成今天的收盤 → 用最後一根正常時段的，不能變成昨收', !!kd && kd.last.t === '2026-12-16' && kd.last.c === rg[389].close && rg[389].close !== 150, kd && kd.last); } finally { await x.context.close(); }
    us16Set('soxx', us16(D15, 810, 1200, 148, 3, () => 0).concat(rg.map((b) => Object.assign({}, b, { ref: undefined })), [{ ts: D16 + 1200 * 60000, open: 152.34, high: 152.34, low: 152.34, close: 152.34, volume: 0 }]), us16D('2026-12-15', 150));
    const y = await open16({ time: '2026-12-17T05:10:10+08:00' });
    try { const kd = y.ok ? await lowK(y.page, 'daily') : null; check('T16 小 K 線 日：只有正常時段的資料 → 收盤用 16:00 那根官方收盤 152.34', !!kd && kd.last.t === '2026-12-16' && kd.last.c === 152.34, kd && kd.last); } finally { await y.context.close(); }
  }
  {   // 開著過夜：前一天晚上開的，隔天早上換下一盤，日K 要重抓（不然少一根）
    us16Set('soxx', us16(D15, 0, 660, 148, 3, () => 147), us16D('2026-12-14', 147));
    const x = await open16({ time: '2026-12-15T20:00:10+08:00' });
    try {
      const a = await st(x);
      us16Set('soxx', prev.concat(us16(D16, 0, 5, 150.5, 5, () => 150)), us16D('2026-12-15', 150));
      await x.page.clock.fastForward('13:05:00');
      const ok = x.ok && await spinUntil(x.page, () => tvDebug().date === '2026-12-16' && tvDebug().bars.length === 5, null, 15000); await spin(x.page, 2500);
      const kd = ok ? await lowK(x.page, 'daily') : null, b = await st(x);
      check('T16 SOXX 開著過夜：09:00 換成新的一盤、昨收換成 150、日K 有前一天那根', a.date === '2026-12-15' && ok && b.ref.v === 150 && !!kd && kd.last.t === '2026-12-15' && kd.last.c === 150, { ok, a: a.date, b: b.date, ref: b.ref, last: kd && kd.last });
    } finally { await x.context.close(); }
  }
  {   // 夏令：早一小時
    const J = Date.parse('2026-07-15T08:00:00+08:00');
    us16Set('tsm', us16(J - 86400e3, 0, 1440, 300, 3, (i) => (i < 810 ? 299 : i < 1200 ? 0 : 301)).concat(us16(J, 0, 200, 301, 5, () => 301)), us16D('2026-07-14', 301));
    const x = await open16({ time: '2026-07-15T11:20:10+08:00', url: '/?embed=chart&code=IDX_TSM&name=ADR&tf=trend' });
    try {
      const s = await st(x), miss = ['8', '12', '16'].filter((t) => !s.txt.includes(t));
      check('T16 ADR 夏令：這一盤從 08:00 開始、刻度 8、12、16（盤前 16:00）', x.ok && s.s === 480 && s.bars === 200 && s.date === '2026-07-15' && !miss.length, { miss, s });
      check('T16 ADR：沒有 pageerror', x.errors.length === 0, x.errors);
    } finally { await x.context.close(); }
  }
  {   // 週末；TradingView 接不上（只剩 Yahoo 正常時段、沒有 ref）
    const reg = us16(D15, 810, 1200, 148, 3, () => 0);
    us16Set('soxx', reg, us16D('2026-12-14', 146.5));
    const x = await open16({ time: '2026-12-19T12:00:00+08:00' });
    try {
      const s = await st(x);
      check('T16 SOXX 只有正常時段：照樣畫、昨收用日K 前一天 146.5、寫明是哪一天', x.ok && s.bars === 390 && s.ref.v === 146.5 && s.notToday && /12\/15/.test(s.head) && /這是 12\/15 的走勢/.test(s.note) && !/白天盤|盤中/.test(s.head), s);
    } finally { await x.context.close(); }
  }
  us16Set('soxx', prev.concat(us16(D16, 0, 91, 150.5, 5, () => 150)), us16D('2026-12-15', 150));
  {   // 手機
    const x = await open16({ viewport: null, device: devices['iPhone 13'], time: '2026-12-16T10:30:30+08:00' });
    try {
      const w = await x.page.evaluate(() => { const h = document.getElementById('tvHead'), r = h.getBoundingClientRect(), p = [...h.children].find((e) => /%$/.test(e.textContent)); return [document.documentElement.scrollWidth, innerWidth, p ? Math.round(p.getBoundingClientRect().right) : null, Math.round(r.right)]; });
      check('T16 手機：SOXX 走勢圖打得開、沒有左右捲動、標題看得到漲跌%、沒有 pageerror', x.ok && w[0] <= w[1] && w[2] !== null && w[2] <= w[3] && x.errors.length === 0, { w, errors: x.errors });
      await shot(x.page, 't16_soxx_phone');
    } finally { await x.context.close(); }
  }
  {   // 看盤版面 2×1：左格換 SOXX，右格跟著開它的走勢圖
    const { context, page, errors } = await openPage(browser, { viewport: { width: 1600, height: 900 }, time: '2026-12-16T10:30:30+08:00', url: '/' });
    try {
      await spinUntil(page, () => typeof openXqBoard === 'function', null, 15000);
      await page.evaluate(() => openXqBoard()); await spin(page, 1000);
      await page.evaluate(() => document.querySelector('#xqBoard [data-xqb-layout="2x1"]').click()); await spin(page, 500);
      await page.evaluate(() => xqbSetPane(0, 'IDX_SOXX', 'SOXX')); await spin(page, 500);
      const ok = await spinUntil(page, () => { const f = document.querySelector('#xqbGrid [data-xqb-pane="1"] iframe'), w = f && f.contentWindow; return !!w && typeof w.tvOn === 'function' && w.tvOn() && !!w.tvDebug() && w.tvDebug().code === 'IDX_SOXX' && w.tvDebug().bars.length === 91; }, null, 15000);
      const s = await page.evaluate(() => xqb.panes.slice(0, 2).map((p) => p.code + '/' + p.tf));
      check('T16 看盤版面 2×1：左格 SOXX → 右格開 SOXX 走勢圖', ok && /^IDX_SOXX\//.test(s[0]) && s[1] === 'IDX_SOXX/trend', { ok, s });
      await spin(page, 1500); await shot(page, 't16_board');
      await page.evaluate(() => xqbSetPane(0, 'IDX_DJI', '道瓊工業')); await spin(page, 500);
      check('T16 看盤版面 2×1：左格換道瓊 → 右格跟著開道瓊的走勢圖', await page.evaluate(() => xqb.panes[0].code === 'IDX_DJI' && xqb.panes[1].code === 'IDX_DJI' && xqb.panes[1].tf === 'trend'), await page.evaluate(() => xqb.panes));
      check('T16 看盤版面：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
}
// ═════════ T17：小 K 線 1 分、5 分的 VWAP（2026-12-23 使用者：黃色粗的虛線） ═════════
// 測試自己算：newDay(這根, 前一根)＝是不是換了一盤
function vwRef(bars, newDay){ let pv = 0, vv = 0; return bars.map((b, i) => { if (i && newDay(b, bars[i - 1])){ pv = 0; vv = 0; } if (b.v > 0){ pv += (b.h + b.l + b.c) / 3 * b.v; vv += b.v; } return vv > 0 ? pv / vv : null; }); }
async function t17(browser){
  const vp = { width: 1440, height: 900 }, YEL = '#f2c94c';
  const pick = async (page, tf) => { await page.click('#tvLow [data-tv-mktf="' + tf + '"]'); await spinUntil(page, (t) => { const d = tvMkDebug(); return !!d && d.tf === t; }, tf, 9000); await spin(page, 1500); const d = await mkRedraw(page); return Object.assign(d, await page.evaluate(() => ({ bars: tvState.mkSer.bars, vw: tvState.mkSer.vw, leg: document.getElementById('tvMkLeg').textContent, maDec: tvState.mkSer.maDec }))); };
  const same = (r, ref) => !!r.vw && r.vw.v.length === ref.length && r.vw.v.every((v, i) => (v === null) === (ref[i] === null) && (v === null || Math.abs(v - ref[i]) < 1e-6));
  const day8 = (t) => Math.floor((t + 8 * 3600e3) / 86400e3), byDay = (b, p) => day8(b.t) !== day8(p.t), byGap = (b, p) => b.t - p.t > 3600e3;
  const brief = (r) => ({ n: r.bars.length, last: r.vw && r.vw.v[r.vw.v.length - 1], s: r.vw && r.vw.s.filter(Boolean).length, leg: r.leg, lw: r.lw[YEL] });
  {   // 個股：前一天整盤＋今天
    const { context, page, errors } = await openPage(browser, { viewport: vp, time: '2026-12-16T10:30:00+08:00', url: '/?embed=chart&code=3034&name=' + q('聯詠') + '&tf=trend' });
    try {
      await spinUntil(page, () => typeof tvOn === 'function' && tvOn() && tvDebug() && tvDebug().bars.length > 0 && !!tvState.daily, null, 15000);
      await page.click('#tvLowTabs [data-tv-low="k"]');
      for (const tf of ['m5', 'm1']){
        const r = await pick(page, tf), ref = vwRef(r.bars, byDay), L = ref[ref.length - 1];
        check('T17 個股 ' + tf + '：VWAP 每一根都跟測試算的一樣、每天從頭算', same(r, ref) && r.vw.s.some(Boolean) && r.bars.every((b, i) => !i || r.vw.s[i] === byDay(b, r.bars[i - 1])), brief(r));
        check('T17 個股 ' + tf + '：畫成黃色粗虛線（3 像素），上面那行寫 VWAP 的值', (r.lw[YEL] || []).join() === '3|9,5' && r.leg.indexOf('VWAP ' + fmtN(L, r.maDec)) >= 0, brief(r));
        await shot(page, 't17_' + tf);
      }
      const far = await page.evaluate(() => { const S = tvState, V = S.mkSer.vw, G0 = [S.mkG.hi, S.mkG.lo], keep = V.v.slice(), rng = S.mkG.hi - S.mkG.lo, go = (f) => { V.v = keep.map((v) => (v === null ? null : f)); tvMkDraw(); return { g: [S.mkG.hi, S.mkG.lo], leg: document.getElementById('tvMkLeg').textContent }; };
        const up = go(G0[0] + rng * 5), dn = go(G0[1] - rng * 1.5), near = go(G0[0] + rng * 0.1); V.v = keep; tvMkDraw(); return { G0, up, dn, near, x: G0[0] + rng * 0.1 }; });
      check('T17 VWAP 離 K 棒很遠：不把 K 棒壓扁，上面那行寫線在圖的上面／下面；離得近就拉進來看得到', far.up.g[0] <= far.G0[0] && far.dn.g[1] >= far.G0[1] && /VWAP [\d,.]+ ▲圖外/.test(far.up.leg) && /VWAP [\d,.]+ ▼圖外/.test(far.dn.leg) && far.near.g[0] > far.x && !/圖外/.test(far.near.leg), far);
      const d = await pick(page, 'daily');
      check('T17 日K：沒有 VWAP（不算、不畫、上面那行不寫）', d.vw === null && !d.lw[YEL] && !/VWAP/.test(d.leg), brief(d));
      const u = await page.evaluate(() => { const B = (n, v) => Array.from({ length: n }, (_, i) => ({ t: 1765846800000 + i * 60000, o: 10, h: 12, l: 9, c: 9, v: v })), m = { code: '9901' };
        const cut = B(TV_MK_MAX, 5).map((b, i) => (i >= 100 ? Object.assign({}, b, { t: b.t + 86400e3 }) : b)), r = tvMkVwap(cut, 'm1', m);
        return { zero: tvMkVwap(B(20, 0), 'm1', m), none: tvMkVwap([], 'm1', m), one: tvMkVwap(B(3, 5), 'm5', m).v, cut: [r.v[0], r.v[99], r.v[100]] }; });
      check('T17 整段沒有量、沒有 K 棒：沒有 VWAP；K 棒太多被切掉前面：最左邊那一盤不畫、下一盤照畫', u.zero === null && u.none === null && u.one.join() === '10,10,10' && u.cut[0] === null && u.cut[1] === null && u.cut[2] === 10, u);
      check('T17 個股：沒有 pageerror', errors.length === 0, errors);
    } finally { await context.close(); }
  }
  {   // 台指期：日盤 300 根＋夜盤 15:00 到隔天 01:59
    const day = ioSeries(300, 5, 23000), ng = ioSeries(660, 6, 23100), keep = IDX.txf.m1;
    IDX.txf.m1 = ioBars(TXF_DAY0, 23000, day.cl, day.vols).concat(ioBars(TXF_NIGHT0, 23100, ng.cl, ng.vols));
    const { context, page, errors } = await openPage(browser, { viewport: vp, time: '2026-12-17T02:05:00+08:00', url: TXF_URL });
    try {
      await ioWait(page); await page.click('#tvLowTabs [data-tv-low="k"]');
      const r = await pick(page, 'm1'), k = r.bars.findIndex((b, i) => i && byDay(b, r.bars[i - 1]));
      check('T17 台指期夜盤跨午夜：從 15:00 一路累計、午夜不歸零，只有換盤那一根從頭算', r.bars.length === 960 && same(r, vwRef(r.bars, byGap)) && r.vw.s.filter(Boolean).length === 1 && r.vw.s[300] === true && k > 300 && r.vw.s[k] === false, Object.assign(brief(r), { k }));
      check('T17 台指期：畫黃色粗虛線、沒有 pageerror', (r.lw[YEL] || []).join() === '3|9,5' && errors.length === 0, { lw: r.lw[YEL], errors });
      await shot(page, 't17_txf');
    } finally { IDX.txf.m1 = keep; await context.close(); }
  }
}
const txN0 = (v) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });   // 頁面的 txN(v)（千分位、整數）

(async () => {
  if (SECT.includes('0')) t0();
  pageHtml = await renderHome();
  const server = await startServer();
  const browser = await (process.env.ENGINE === 'webkit' ? webkit : chromium).launch();
  try {
    if (SECT.includes('1')) await t1(browser);
    if (SECT.includes('2')) await t2(browser);
    if (SECT.includes('3')) await t3(browser);
    if (SECT.includes('4')) await t4(browser);
    if (SECT.includes('5')) await t5(browser);
    if (SECT.includes('6')) await t6(browser);
    if (SECT.includes('7')) await t7(browser);
    if (SECT.includes('8')) await t8(browser);
    if (SECT.includes('9')) await t9(browser);
    if (SECT.includes('10')) await t10(browser);
    if (SECT.includes('11')) await t11(browser);
    if (SECT.includes('12')) await t12(browser);
    if (SECT.includes('13')) await t13(browser);
    if (SECT.includes('14')) await t14(browser);
    if (SECT.includes('15')) await t15(browser);
    if (SECT.includes('16')) await t16(browser);
    if (SECT.includes('17')) await t17(browser);
  } catch (e){ check('執行過程沒有例外', false, String((e && e.stack) || e)); }
  await browser.close(); server.close();
  const fail = results.filter((r) => !r.ok).length;
  console.log(fail ? '有 ' + fail + ' 項失敗（共 ' + results.length + ' 項）' : '全部通過（' + results.length + ' 項）');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
