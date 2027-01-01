'use strict';
// 美股個股（2027-01-01 使用者：「打美股代號可以找到美股嗎」）的 Worker 檢查：/api/idx-bars/us0…、/api/us-quote、/api/us-find。
// 離線：假的 Yahoo／Naver／TradingView、假的時鐘，不連任何網站。用法：node scripts/us_stock_api_check.js（先 node build/assemble.js）
const path = require('path');
const { pathToFileURL } = require('url');
const SRC = pathToFileURL(path.join(__dirname, '..', 'src', 'index.js')).href;
const RealDate = Date, realFetch = globalThis.fetch;
let pass = 0, fail = 0, seq = 0, mod = null;
function check(name, ok, detail){
  if (ok){ pass++; console.log('PASS  ' + name); } else { fail++; console.log('FAIL  ' + name + '\n        → ' + String(JSON.stringify(detail)).slice(0, 900)); }
}
const J = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'content-type': 'application/json' } });
const near = (a, b) => Math.abs(a - b) < 1e-6;
const T = (x) => RealDate.parse(x + ':00-05:00');   // 紐約時間（冬令）
const at = (now) => { globalThis.Date = class extends RealDate { constructor(...x){ super(...(x.length ? x : [now])); } static now(){ return now; } }; };
const wipe = () => { for (const k of ['__usMeta', '__usFind', '__naverUs', '__usNight', '__usNightQ', '__tvQ']) globalThis[k] = undefined; };

// ---- 假資料：每一檔在 Yahoo、Naver、TradingView 各有什麼 ----
const STK = {
  NVDA: { ex: 'NMS', name: 'NVIDIA Corporation', nv: 'NVDA.O' },
  AAPL: { ex: 'NMS', name: 'Apple Inc.', nv: 'AAPL.O' },
  F: { ex: 'NYQ', name: 'Ford Motor Company', nv: 'F' },
  UBER: { ex: 'NYQ', name: 'Uber Technologies, Inc.', nv: 'UBER.K' },
  'BRK.B': { ex: 'NYQ', name: 'Berkshire Hathaway Inc.', nv: 'BRKb' },
  SOXL: { ex: 'PCX', name: 'Direxion Daily <b>Semiconductor</b> Bull 3X', nv: 'SOXL.K', type: 'ETF' },
  ARKK: { ex: 'BTS', name: 'ARK Innovation ETF', nv: 'ARKK.K', type: 'ETF' },
  QUIET: { ex: 'NGM', name: 'Quiet Corp' },   // Naver 沒有
  PENNY: { ex: 'NCM', name: 'Penny Corp', nv: 'PENNY.O' },
  TCEHY: { ex: 'PNK', name: 'Tencent (OTC)' }, VTSAX: { ex: 'NAS', name: 'Vanguard Fund', type: 'MUTUALFUND' },   // 店頭、基金：不收
  SOXX: { ex: 'NGM', name: 'iShares Semiconductor ETF', nv: 'SOXX.O', type: 'ETF' }, TSM: { ex: 'NYQ', name: 'Taiwan Semiconductor', nv: 'TSM' }
};
const S = {};   // 這一輪的設定：naver(sym) → 覆蓋欄位、yahoo（5 分K）、ws、down（哪些來源壞掉）、last（Yahoo 最新價的時間）
const nvBase = { closePrice: '100.00', compareToPreviousClosePrice: '-2.00', localTradedAt: '2026-12-21T16:00:00-05:00', marketStatus: 'CLOSE', openPrice: '101.00', highPrice: '103.50', lowPrice: '99.25', accumulatedTradingVolume: '1,234,567' };
const overP = (type, price, t) => ({ tradingSessionType: type, overMarketStatus: 'OPEN', overPrice: String(price), localTradedAt: t });
let ups = [], socks = [];
const frame = (m) => { const j = JSON.stringify(m); return '~m~' + j.length + '~m~' + j; };
function fakeWs(series){   // series：{ 'NASDAQ:NVDA': [K 棒…] }；沒有的代號回「沒有這個代號」；空陣列＝有代號、一根都沒有
  const L = [], ws = { asked: [], closed: false, accept(){}, addEventListener(t, f){ if (t === 'message') L.push(f); }, close(){ ws.closed = true; } }, sym = {};
  const push = (d) => setTimeout(() => L.forEach((f) => f({ data: d })), 0);
  ws.send = (d) => { const j = d.indexOf('{') >= 0 ? JSON.parse(d.slice(d.indexOf('{'))) : null; if (!j) return;
    if (j.m === 'resolve_symbol') sym[j.p[0]] = JSON.parse(j.p[2].slice(1)).symbol;
    if (j.m !== 'create_series') return;
    const cs = j.p[0], rows = series[sym[cs]]; ws.asked.push([sym[cs], j.p[4], j.p[5]]);
    if (!rows) return push(frame({ m: 'symbol_error', p: [cs, 's1', 'invalid symbol'] }) + frame({ m: 'series_error', p: [cs, 'sr', 'sr1', 'x'] }));
    push((rows.length ? frame({ m: 'timescale_update', p: [cs, { sr: { s: rows.slice(-j.p[5]).map((v, i) => ({ i, v: [v[0] / 1000].concat(v.slice(1)) })) } }] }) : '') + frame({ m: 'series_completed', p: [cs, 'sr', 'streaming', 'sr1'] }));
  };
  return ws;
}
function yMeta(y){
  const sym = y.replace('-', '.'), d = STK[sym]; if (!d) return null;
  const last = S.last || T('2026-12-21T16:00'), reg = S.reg || ['2026-12-21T09:30', '2026-12-21T16:00'];
  return { meta: { currency: 'USD', symbol: y, exchangeName: d.ex, instrumentType: d.type || 'EQUITY', longName: d.name, shortName: 'short', regularMarketPrice: 99.5, regularMarketTime: last / 1000, gmtoffset: -18000, regularMarketDayHigh: 104, regularMarketDayLow: 98, regularMarketVolume: 777, chartPreviousClose: 90, currentTradingPeriod: { regular: { start: T(reg[0]) / 1000, end: T(reg[1]) / 1000 } } },
    timestamp: [T('2026-12-18T09:30') / 1000, T('2026-12-21T09:30') / 1000], indicators: { quote: [{ close: [97.5, 99.5] }] } };
}
globalThis.fetch = async (input, init) => {
  const u = String(input && input.url || input), down = S.down || [];
  ups.push(u);
  if (init && init.cf && init.cf.cacheTtlByStatus) ups.ttl = init.cf.cacheTtlByStatus;
  if (u.includes('/v7/finance/spark')){
    if (down.includes('spark')) return J({}, 401);
    const got = new URL(u).searchParams.get('symbols').split(',').filter((y) => !(S.lost || []).includes(y)).map((y) => [y, yMeta(y)]).filter((x) => x[1]);
    return got.length ? J({ spark: { result: got.map(([y, m]) => ({ symbol: y, response: [m] })), error: null } }) : J({ spark: { result: null, error: { code: 'Not Found' } } }, 404);
  }
  if (u.includes('/v8/finance/chart/')){
    if (down.includes('chart')) return J({}, 500);
    const y = decodeURIComponent(u.split('/chart/')[1].split('?')[0]), m = yMeta(y), b = S.yahoo;
    if (!m) return J({ chart: { result: null, error: { code: 'Not Found' } } }, 404);
    if (!b || u.includes('range=5d&') || /interval=1d&range=5d/.test(u)) return J({ chart: { result: [m] } });
    return J({ chart: { result: [{ meta: m.meta, timestamp: b.map((x) => x[0] / 1000), indicators: { quote: [{ open: b.map((x) => x[1]), high: b.map((x) => x[2]), low: b.map((x) => x[3]), close: b.map((x) => x[4]), volume: b.map((x) => x[5]) }] } }] } });
  }
  if (u.includes('polling.finance.naver.com/api/realtime/worldstock/stock/')){
    if (down.includes('naver')) return J({}, 403);
    const want = u.split('/stock/')[1].split(',');
    return J({ datas: Object.keys(STK).filter((s) => want.includes(STK[s].nv)).map((s) => Object.assign({ reutersCode: STK[s].nv, symbolCode: s.replace('.', ' ') }, nvBase, S.naver && S.naver(s))) });
  }
  if (u.includes('AutocompleteService')) return down.includes('find') ? J({}, 500) : J({ ResultSet: { Result: S.find || [] } });
  if (u.includes('data.tradingview.com')){ if (!S.ws) return { status: 403, webSocket: null }; const w = fakeWs(S.ws); socks.push(w); return { status: 101, webSocket: w }; }
  return J({}, 404);
};
async function get(p, now, o){   // 每次都算一個請求：回 { s, j, up（對外網址）, asked（TradingView 問了什麼）}
  ups = []; socks = [];
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, o || {});
  at(now);
  try {
    const r = await mod.fetch(new Request('http://localhost' + p), {}, { waitUntil(){} }), j = await r.json();
    return { s: r.status, j, up: ups, cc: r.headers.get('cache-control'), asked: [].concat(...socks.map((w) => w.asked)), socks };
  } finally { globalThis.Date = RealDate; }
}
const fresh = async () => { wipe(); mod = (await import(SRC + '?u=' + (++seq))).default; };
const row = (t, c, v) => [t, c, c + 0.1, c - 0.1, c, v === undefined ? 10 : v];

(async () => {
  const noon = T('2026-12-22T02:03');   // 台灣 12/22 15:03：白天盤
  const day = T('2026-12-22T11:00'), M5 = 300000;
  // ---- 代號 ----
  await fresh();
  let r = await get('/api/us-quote?codes=NVDA,F,UBER,BRK.B,SOXL,ARKK', day);
  check('交易所：NASDAQ、NYSE、AMEX、CBOE 都認得，名字用英文', r.j.status === 'ok' && r.j.items.NVDA.exch === 'NASDAQ' && r.j.items.F.exch === 'NYSE' && r.j.items.SOXL.exch === 'AMEX' && r.j.items.ARKK.exch === 'CBOE' && r.j.items.NVDA.name === 'NVIDIA Corporation', r.j);
  check('BRK.B 問 Yahoo 是 BRK-B、問 Naver 是 BRKb', r.up[0].includes('BRK-B') && /[/,]BRKb(,|$)/.test(r.up[1]) && r.j.items['BRK.B'].price === 100, r.up);
  check('名字裡的 < > 拿掉', r.j.items.SOXL.name === 'Direxion Daily bSemiconductor/b Bull 3X', r.j.items.SOXL);
  check('好幾檔合成一個請求：Yahoo 一次、Naver 一次', r.up.length === 2, r.up);
  r = await get('/api/us-quote?codes=NVDA,F,UBER,BRK.B,SOXL,ARKK', day + 5000);
  check('第二次只問 Naver，而且直接用認得的代號（UBER.K、SOXL.K）', r.up.length === 1 && r.up[0].endsWith('/stock/ARKK.K,BRKb,F,NVDA.O,SOXL.K,UBER.K'), r.up);
  r = await get('/api/us-quote?codes=NVDA', day + 6000);
  check('2.5 秒內不重複問', r.up.length === 0 && r.j.items.NVDA.price === 100, r.up);
  r = await get('/api/us-quote?codes=nvda', day + 6100);
  check('小寫也可以', r.j.items.NVDA && r.j.items.NVDA.price === 100, r.j);
  // ---- 查無、格式不合 ----
  r = await get('/api/us-quote?codes=NVDA,ZZZZZ,TCEHY,VTSAX', day + 20000);
  check('沒有的、店頭、基金：那一檔寫 error，其他照常', r.s === 200 && r.j.status === 'ok' && r.j.items.NVDA.price === 100 && ['ZZZZZ', 'TCEHY', 'VTSAX'].every((c) => r.j.items[c].error && r.j.items[c].none), r.j);
  r = await get('/api/us-quote?codes=ZZZZZ', day + 1800000);
  check('查無的記 1 小時，不再問', r.up.length === 0 && r.j.items.ZZZZZ.error, r.up);
  r = await get('/api/us-quote?codes=ZZZZZ', day + 3700000);
  check('過了 1 小時再問一次；邊緣也只記 1 小時', r.up.length === 1 && r.up[0].endsWith('symbols=ZZZZZ') && ups.ttl['404'] === 3600 && ups.ttl['200-299'] === 86400, [r.up, ups.ttl]);
  for (const bad of ['', '2330', 'NV;DA', '../x', 'NVDAQQ', 'A'.repeat(300), Array.from({ length: 21 }, (_, i) => 'A' + String.fromCharCode(65 + i)).join(',')]){
    r = await get('/api/us-quote?codes=' + encodeURIComponent(bad), day);
    check('us-quote 擋掉「' + bad.slice(0, 12) + '」：400、不對外問', r.s === 400 && r.up.length === 0, r);
  }
  r = await get('/api/us-quote?codes=NVDA,' + encodeURIComponent('a/../b'), day + 30000);
  check('混著一個格式不對的：那一檔寫 error，而且沒有拼進對外網址', r.s === 200 && r.j.items.NVDA.price === 100 && r.j.items['A/../B'].error && !r.up.some((u) => u.includes('..')), r);
  for (const bad of ['us0', 'us0nvda1', 'us0NVDA', 'us0nvdaqq', 'us0nvda%2F..', 'us0brk0bb']){
    r = await get('/api/idx-bars/' + bad + '?tf=5m', day);
    check('idx-bars 擋掉「' + bad + '」：400、不對外問', r.s === 400 && r.up.length === 0, r);
  }
  r = await get('/api/idx-bars/us0nvda?tf=1h', day);
  check('不支援的週期：400', r.s === 400 && r.up.length === 0, r);
  await fresh();
  r = await get('/api/idx-bars/us0zzzzz?tf=5m', day);
  check('沒有這一檔：status none、有說明、不是 500；只問一次', r.s === 200 && r.j.status === 'none' && r.j.message.includes('ZZZZZ') && r.up.length === 1, r);
  r = await get('/api/idx-bars/us0zzzzz?tf=1d', day + 60000);
  check('再開一次：不對外問', r.j.status === 'none' && r.up.length === 0, r);

  // ---- 報價的時段 ----
  await fresh();
  r = await get('/api/us-quote?codes=NVDA', T('2026-12-22T10:00'), { naver: () => ({ marketStatus: 'OPEN', localTradedAt: '2026-12-22T10:00:00-05:00' }) });
  let q = r.j.items.NVDA;
  check('正常時段：成交價、跟昨收比、帶開高低量', q.price === 100 && q.prev === 102 && near(q.change, -2) && near(q.pct, -200 / 102) && q.live && q.session === '' && q.open === 101 && q.high === 103.5 && q.low === 99.25 && q.volume === 1234567 && q.time === T('2026-12-22T10:00') / 1000 && q.day === '2026-12-22', q);
  await fresh();
  r = await get('/api/us-quote?codes=NVDA', T('2026-12-22T06:00'), { naver: () => ({ overMarketPriceInfo: overP('PRE_MARKET', 105, '2026-12-22T06:00:00-05:00') }), ws: {} });
  q = r.j.items.NVDA;
  check('盤前：跟最近收盤比、不帶開高低量、不連 TradingView', q.price === 105 && q.prev === 100 && near(q.pct, 5) && q.live && q.session === 'pre' && !('high' in q) && r.socks.length === 0, q);
  await fresh();
  r = await get('/api/us-quote?codes=NVDA', T('2026-12-21T17:00'), { naver: () => ({ overMarketPriceInfo: overP('AFTER_MARKET', 98, '2026-12-21T17:00:00-05:00') }) });
  check('盤後', r.j.items.NVDA.price === 98 && r.j.items.NVDA.session === 'post', r.j.items.NVDA);
  await fresh();
  const night = { 'BOATS:NVDA': [row(T('2026-12-22T02:01'), 101), row(T('2026-12-22T02:02'), 101.5)], 'BOATS:F': [row(T('2026-12-21T22:40'), 103)], 'BOATS:AAPL': [row(T('2026-12-21T03:59'), 90)] };
  r = await get('/api/us-quote?codes=NVDA,F,AAPL,UBER', noon, { ws: night });
  const I = r.j.items;
  check('台灣白天：用夜盤的價、跟最近收盤比', I.NVDA.price === 101.5 && I.NVDA.prev === 100 && near(I.NVDA.pct, 1.5) && I.NVDA.live && I.NVDA.session === 'night' && I.NVDA.time <= noon / 1000, I.NVDA);
  check('夜盤很少成交的（三個多小時前才一筆）也算，時間照那一筆', I.F.price === 103 && I.F.session === 'night' && I.F.time === T('2026-12-21T22:40') / 1000 + 59, I.F);
  check('今晚還沒有成交、沒有夜盤的：最近收盤、不算即時', I.AAPL.price === 100 && !I.AAPL.live && I.UBER.price === 100 && !I.UBER.live && I.UBER.session === '', [I.AAPL, I.UBER]);
  check('好幾檔共用一條連線，用完就關', r.socks.length === 1 && r.socks[0].closed && r.asked.length === 4, r.asked);
  r = await get('/api/us-quote?codes=NVDA,UBER', noon + 60000, { ws: night });
  check('沒有夜盤的那一檔 10 分鐘內不再問', r.asked.length === 1 && r.asked[0][0] === 'BOATS:NVDA', r.asked);
  await fresh();
  r = await get('/api/us-quote?codes=NVDA', T('2026-12-26T02:03'), { ws: night });
  check('週末沒有夜盤：不連線、寫最近收盤', r.socks.length === 0 && r.j.items.NVDA.price === 100 && !r.j.items.NVDA.live, r.j);
  await fresh();
  r = await get('/api/us-quote?codes=NVDA', T('2026-12-20T20:30'), { ws: { 'BOATS:NVDA': [row(T('2026-12-20T20:10'), 97)] }, naver: () => ({ localTradedAt: '2026-12-18T16:00:00-05:00' }) });
  check('週日晚上 20:00 起就有夜盤', r.j.items.NVDA.price === 97 && r.j.items.NVDA.session === 'night', r.j);

  // ---- 來源壞掉 ----
  await fresh();
  r = await get('/api/us-quote?codes=NVDA,QUIET', T('2026-12-21T17:00'), { down: ['naver'] });
  q = r.j.items.NVDA;
  check('Naver 抓不到：用 Yahoo 的（前一天收盤也對）', q.price === 99.5 && q.prev === 97.5 && q.day === '2026-12-21' && !q.live && q.high === 104 && q.volume === 777 && q.exch === 'NASDAQ', r.j);
  await fresh();
  r = await get('/api/us-quote?codes=NVDA,QUIET', day);
  check('只有 Naver 沒有的那一檔退回 Yahoo', r.j.items.NVDA.src === 'naver' && r.j.items.QUIET.price === 99.5 && r.up.filter((u) => u.includes('spark')).length === 2, r);
  r = await get('/api/us-quote?codes=NVDA,QUIET', day + 10000);
  check('Naver 沒有的那一檔 10 分鐘內不再拿去問 Naver', r.up.filter((u) => u.includes('naver')).every((u) => u.endsWith('/NVDA.O')), r.up);
  await fresh();
  r = await get('/api/us-quote?codes=QUIET', T('2026-12-22T11:00'), { down: ['naver'], reg: ['2026-12-22T09:30', '2026-12-22T16:00'] });
  check('休市日 Yahoo 的開盤時段照樣寫著：最新價不是今天的就不算即時', r.j.items.QUIET.price === 99.5 && !r.j.items.QUIET.live, r.j);
  await fresh();
  r = await get('/api/us-quote?codes=NVDA,BRK.B,ZZZZZ', day, { down: ['spark'] });
  check('Yahoo 一次問好幾檔的介面不給問：一檔一檔問，查無的照樣認得', r.j.items.NVDA.price === 100 && r.j.items['BRK.B'].exch === 'NYSE' && r.j.items.ZZZZZ.none, r);
  await fresh();
  r = await get('/api/us-quote?codes=NVDA', day, { down: ['spark', 'chart'] });
  check('Yahoo 整個壞掉：寫暫時抓不到，不可以說沒有這一檔，也不快取', r.s === 200 && r.j.status === 'error' && r.j.items.NVDA.error && !r.j.items.NVDA.none && r.cc === 'no-store', r);
  r = await get('/api/idx-bars/us0nvda?tf=5m', day, { down: ['spark', 'chart'] });
  check('K 線圖：Yahoo 壞掉是 502，不可以說沒有這一檔', r.s === 502 && r.j.status === 'error', r);
  r = await get('/api/us-quote?codes=NVDA', day + 1000);
  check('下一次好了就有', r.j.items.NVDA.price === 100, r.j);
  r = await get('/api/us-quote?codes=NVDA', day + 90000000, { lost: ['NVDA'] });
  check('昨天還有、今天 Yahoo 漏回：照用，不會變成找不到', r.j.items.NVDA.price === 100, r.j);

  // ---- 邊緣快取 ----
  await fresh();
  const store = new Map(), edge = [];
  globalThis.caches = { default: { async match(k){ const t = store.get(k.url); return t ? new Response(t) : undefined; }, async put(k, v){ edge.push([k.url, v.headers.get('cache-control')]); store.set(k.url, await v.text()); } } };
  await get('/api/us-quote?codes=NVDA,AAPL', day);
  await new Promise((res) => setTimeout(res, 5));
  r = await get('/api/us-quote?codes=aapl,nvda', day + 1000);
  check('邊緣快取 4 秒；順序、大小寫不同也是同一份', edge.length === 1 && edge[0][1] === 'public, max-age=4' && r.up.length === 0 && r.j.items.AAPL.price === 100, [edge, r]);
  store.clear(); edge.length = 0; await fresh();
  await get('/api/us-quote?codes=NVDA', day, { down: ['spark', 'chart'] });
  check('抓不到的那一次不放邊緣', edge.length === 0, edge);
  delete globalThis.caches;

  // ---- K 棒 ----
  // 正常時段最後兩根＋16:00 那根平的；盤後、白天盤
  const yh = [row(T('2026-12-18T15:55'), 1090), row(T('2026-12-21T15:50'), 1098), row(T('2026-12-21T15:55'), 1099.5), [T('2026-12-21T16:00'), 1100, 1100, 1100, 1100, 0]];
  const ext = [row(T('2026-12-18T19:55'), 1084), row(T('2026-12-21T15:55'), 1099.4), row(T('2026-12-21T16:00'), 1101), row(T('2026-12-21T19:55'), 1103)];
  const ov = [row(T('2026-12-20T20:00'), 1085), row(T('2026-12-21T20:00'), 1104), row(T('2026-12-22T01:55'), 1092), row(T('2026-12-22T02:00'), 1091)];
  const nv11 = () => ({ closePrice: '1,100.00', compareToPreviousClosePrice: '10.00' });
  const ser = (sym, ex) => ({ [ex + ':' + sym]: ext, ['BOATS:' + sym]: ov });
  await fresh();
  r = await get('/api/idx-bars/us0nvda?tf=5m', noon, { naver: nv11, yahoo: yh, ws: ser('NVDA', 'NASDAQ') });
  const find = (b, t) => b.find((x) => x.ts === T(t));
  let b = r.j.bars;
  check('5 分K：帶英文名、交易所；TradingView 問 NASDAQ:NVDA＋BOATS:NVDA、一條連線', r.j.status === 'ok' && r.j.id === 'us0nvda' && r.j.name === 'NVIDIA Corporation' && r.j.exch === 'NASDAQ' && r.socks.length === 1 && JSON.stringify(r.asked.map((x) => x[0])) === '["NASDAQ:NVDA","BOATS:NVDA"]', r);
  check('5 分K：盤後、白天盤都接上，由舊到新沒有重複', find(b, '2026-12-21T19:55') && find(b, '2026-12-22T02:00') && b.every((x, i) => !i || x.ts > b[i - 1].ts), b);
  check('5 分K：收盤後的漲跌跟官方收盤（1100）比；正常時段照用 Yahoo', find(b, '2026-12-22T02:00').ref === 1100 && find(b, '2026-12-21T19:55').ref === 1100 && find(b, '2026-12-21T15:55').close === 1099.5, b);
  // 前一個交易日的收盤也要用官方的（12/18 分K 最後一根 1090、官方 1091.2）：走勢圖整天的漲跌跟它比，不然收盤後到隔天早上、整個週末會跟日K 差一點
  const prevRef = async (at, nv, y) => { await fresh(); const x = (await get('/api/idx-bars/us0nvda?tf=5m', at, { naver: nv, yahoo: y || yh, ws: { 'NASDAQ:NVDA': ext, 'BOATS:NVDA': ov.filter((k) => k[0] < at) } })).j.bars; return [find(x, '2026-12-18T19:55').ref, find(x, '2026-12-20T20:00').ref, find(x, '2026-12-21T19:55').ref]; };
  const off = (o) => () => Object.assign({ closePrice: '1,100.00', compareToPreviousClosePrice: '8.80' }, o), close = [];
  close.push(await prevRef(noon, off()), await prevRef(T('2026-12-21T19:58'), off({ overMarketPriceInfo: { tradingSessionType: 'AFTER_MARKET', overMarketStatus: 'OPEN', overPrice: '1,103.00', localTradedAt: '2026-12-21T19:57:00-05:00' } })));
  check('5 分K：前一個交易日收盤後的漲跌也跟官方收盤（1091.2）比，不是分K 最後一根；收盤後、盤後交易時都一樣', JSON.stringify(close) === '[[1091.2,1091.2,1100],[1091.2,1091.2,1100]]', close);
  // SOXX、台積電 ADR 也一樣（圖從「隔 4 小時以上」的那次夜盤開始，所以夜盤多放 12/17 那兩根）
  const adr = [], ov2 = [row(T('2026-12-17T01:00'), 1080), row(T('2026-12-17T20:00'), 1081)].concat(ov), ext2 = [row(T('2026-12-17T01:00'), 1080)].concat(ext);
  for (const [id, sy] of [['soxx', 'NASDAQ:SOXX'], ['tsm', 'NYSE:TSM']]){ await fresh(); const x = (await get('/api/idx-bars/' + id + '?tf=5m', noon, { naver: off(), yahoo: yh, ws: { [sy]: ext2, ['BOATS:' + sy.split(':')[1]]: ov2 } })).j.bars; adr.push(['2026-12-18T19:55', '2026-12-20T20:00', '2026-12-21T19:55'].map((t) => (find(x, t) || {}).ref)); }
  check('SOXX、台積電 ADR 5 分K：前一個交易日收盤後的漲跌一樣跟官方收盤（1091.2）比', JSON.stringify(adr) === '[[1091.2,1091.2,1100],[1091.2,1091.2,1100]]', adr);
  const open1 = await prevRef(T('2026-12-22T10:00'), () => ({ marketStatus: 'OPEN', closePrice: '1,105.00', compareToPreviousClosePrice: '5.00', localTradedAt: '2026-12-22T10:00:00-05:00' }), yh.concat([row(T('2026-12-22T09:55'), 1105)]));
  check('正在交易時 Naver 的昨收是昨天的，不會拿去當前天的', JSON.stringify(open1) === '[1090,1090,1100]', open1);
  await fresh(); const qk = (await get('/api/us-quote?codes=NVDA,SOXX', noon, { naver: off() })).j.items; check('前一個交易日的收盤只在裡面用，報價的回應沒有多出欄位', !('pc' in qk.NVDA) && !('pc' in qk.SOXX) && qk.NVDA.price === 1100, qk);
  const odd = await prevRef(noon, off({ compareToPreviousClosePrice: '100.00' })); check('對不上同一天的（差超過 1%）不換', odd[0] === 1090 && odd[2] === 1100, odd);
  const tail = (x) => JSON.stringify(x.filter((k) => k.ts >= T('2026-12-21T20:00')));   // SOXX 從一個完整的夜盤開始放，只比那之後的
  const sx = await get('/api/idx-bars/soxx?tf=5m', noon, { naver: nv11, yahoo: yh, ws: ser('SOXX', 'NASDAQ') });
  check('同樣的資料，NVDA 跟 SOXX 每一根都一樣', tail(b) === tail(sx.j.bars) && sx.j.bars.length === 3 && !('name' in sx.j), [b.length, sx.j.bars.length]);
  check('沒抓滿上限的整份都留著（冷門股不會只剩幾天）', find(b, '2026-12-18T15:55') && find(b, '2026-12-18T19:55'), b.map((x) => x.ts));
  for (const [id, sym] of [['us0soxx', 'soxx'], ['us0tsm', 'tsm']]){
    r = await get('/api/idx-bars/' + id + '?tf=1d', noon, { yahoo: yh });
    check(id + ' 就是原本那一檔，不多一份', r.j.id === sym && !('name' in r.j), r.j);
  }
  check('SOXX、TSM 從 us-quote 問也有，而且跟首頁共用同一份報價', (await get('/api/us-quote?codes=SOXX,TSM', noon)).j.items.SOXX.exch === 'NASDAQ' && globalThis.__naverUs.soxx && !globalThis.__naverUs.us0soxx, Object.keys(globalThis.__naverUs));
  await fresh();
  r = await get('/api/idx-bars/us0brk0b?tf=1m', noon, { naver: nv11, yahoo: yh, ws: ser('BRK.B', 'NYSE') });
  check('BRK.B：Yahoo 問 BRK-B、TradingView 問 NYSE:BRK.B，週期 1 分', r.up.some((u) => u.includes('/chart/BRK-B?interval=1m')) && r.up.some((u) => u.includes(encodeURIComponent('["BRK-B"]'))) && r.asked[0][0] === 'NYSE:BRK.B' && r.asked[1][0] === 'BOATS:BRK.B' && r.asked[0][1] === '1' && r.j.bars.length > 3, r);
  check('個股不去問指數那份 TradingView 報價', !r.up.some((u) => u.includes('scanner.tradingview')), r.up);
  r = await get('/api/idx-bars/us0brk0b?tf=1d', noon, { yahoo: yh });
  check('日K：不連 TradingView，格式跟 SOXX 一樣', r.j.status === 'ok' && r.socks.length === 0 && /^2026-12-\d\dT00:00:00\+00:00$/.test(r.j.bars[0].ts) && r.j.bars[0].closeTime === '收盤' && r.j.name === 'Berkshire Hathaway Inc.', r.j);
  // 沒有夜盤的
  await fresh();
  const only = { 'AMEX:SOXL': ext };
  r = await get('/api/idx-bars/us0soxl?tf=5m', noon, { naver: nv11, yahoo: yh, ws: only });
  check('沒有夜盤的：有盤前盤後、沒有白天那段', find(r.j.bars, '2026-12-21T19:55') && !find(r.j.bars, '2026-12-22T02:00') && r.j.bars[r.j.bars.length - 1].ref === 1100, r.j);
  r = await get('/api/idx-bars/us0soxl?tf=5m', noon + 60000, { naver: nv11, yahoo: yh, ws: only });
  check('沒有夜盤的那一段 10 分鐘內不再問，另一段照問', r.asked.length === 1 && r.asked[0][0] === 'AMEX:SOXL' && r.asked[0][2] < 20, r.asked);
  r = await get('/api/idx-bars/us0soxl?tf=5m', noon + 700000, { naver: nv11, yahoo: yh, ws: ser('SOXL', 'AMEX') });
  check('10 分鐘後再問、有了就接上（而且是問整份，不是只問幾根）', r.asked.length === 2 && r.asked[1][2] === 700 && find(r.j.bars, '2026-12-22T02:00'), r.asked);
  r = await get('/api/idx-bars/us0soxl?tf=5m', noon + 760000, { naver: nv11, yahoo: yh, ws: null });
  check('中途斷線：用剛剛存的，圖不會少一段', find(r.j.bars, '2026-12-22T02:00') && find(r.j.bars, '2026-12-21T19:55'), r.j.bars.length);
  await fresh();
  r = await get('/api/idx-bars/us0nvda?tf=5m', noon, { naver: nv11, yahoo: yh, ws: null });
  check('一開始就接不上：只有正常時段的圖', r.j.status === 'ok' && r.j.bars.length === yh.length, r.j);
  // 夜盤早就停了（SOXL 12/04 之後沒有），盤前盤後抓滿上限：不可以因為夜盤舊就少掉好幾天
  const full = [], stale = [];
  for (let t = T('2026-12-11T04:00'); t <= T('2026-12-21T19:55'); t += M5){ const h = (t - T('2026-12-11T00:00')) / 3600000 % 24, wd = new RealDate(t - 5 * 3600000).getUTCDay(); if (h >= 4 && h < 20 && wd > 0 && wd < 6) full.push(row(t, 50)); }
  for (let i = 0; i < 700; i++) stale.push(row(T('2026-12-01T20:00') + i * M5, 40));
  const rare = stale.slice(0, 20).concat([row(T('2026-12-22T01:00'), 51)]);
  await fresh();
  r = await get('/api/idx-bars/us0soxl?tf=5m', noon, { naver: nv11, yahoo: yh.slice(1), ws: { 'AMEX:SOXL': full, 'BOATS:SOXL': stale } });
  b = r.j.bars;
  check('夜盤早就停的：舊的夜盤不混進來，從下一個紐約 20:00 起對齊', full.length > 1260 && b[0].ts === T('2026-12-14T04:00') && b.length > 1000, [full.length, b[0], b.length]);
  await fresh();
  r = await get('/api/idx-bars/us0soxl?tf=5m', noon, { naver: nv11, yahoo: yh.slice(1), ws: { 'AMEX:SOXL': full, 'BOATS:SOXL': rare } });
  check('夜盤好幾天才一筆的：不會因為那一筆就把前面幾天切掉', r.j.bars[0].ts === T('2026-12-14T04:00') && r.j.bars[r.j.bars.length - 1].close === 51, [r.j.bars[0], r.j.bars.length]);
  // 剛分割：存著的是舊價位
  await fresh();
  await get('/api/idx-bars/us0nvda?tf=5m', noon, { naver: nv11, yahoo: yh, ws: ser('NVDA', 'NASDAQ') });
  const cut = (x) => x.map((v) => [v[0], v[1] / 10, v[2] / 10, v[3] / 10, v[4] / 10, v[5]]), half = { naver: () => ({ closePrice: '110.00', compareToPreviousClosePrice: '1.00' }), yahoo: cut(yh), ws: { 'NASDAQ:NVDA': cut(ext), 'BOATS:NVDA': cut(ov) } };
  await get('/api/idx-bars/us0nvda?tf=5m', noon + 60000, half);
  r = await get('/api/idx-bars/us0nvda?tf=5m', noon + 120000, half);
  check('股票分割：舊價位的不留，重抓整份', r.asked.some((x) => x[2] === 1400) && r.j.bars.every((x) => x.close < 120) && find(r.j.bars, '2026-12-21T20:00'), [r.asked, r.j.bars.map((x) => x.close)]);
  // 不到 1 美元
  await fresh();
  r = await get('/api/idx-bars/us0penny?tf=5m', noon, { yahoo: [row(T('2026-12-21T15:50'), 0.12345), row(T('2026-12-21T15:55'), 1.23456)].map((v) => [v[0], v[4], v[4], v[4], v[4], 5]), ws: null });
  check('不到 1 美元的留 4 位小數，其他兩位', r.j.bars[0].close === 0.1235 && r.j.bars[1].close === 1.23, r.j.bars);
  // 一直換股票看：記憶體不會一直長
  await fresh();
  for (let i = 0; i < 45; i++){ const s = 'Q' + String.fromCharCode(65 + Math.floor(i / 26)) + String.fromCharCode(65 + i % 26); STK[s] = { ex: 'NMS', name: s }; await get('/api/idx-bars/us0' + s.toLowerCase() + '?tf=5m', noon + i * 1000, { yahoo: yh, ws: { ['NASDAQ:' + s]: ext } }); }
  check('記憶體只留最近看的 40 份，最早的先丟', Object.keys(globalThis.__usNight).length === 40 && !globalThis.__usNight['us0qaa-5m'] && globalThis.__usNight['us0qbs-5m'], Object.keys(globalThis.__usNight).length);

  // ---- 找代號 ----
  await fresh();
  const list = [['NVDX', 'T-Rex 2X', 'BTS', 'E'], ['NVDA', 'NVIDIA Corporation', 'NMS', 'S'], ['NVDA.TO', 'NVIDIA', 'TOR', 'S'], ['SNVDA=F', 'Futures', 'CME', 'F'], ['NVDAX-USD', 'token', 'CCC', 'B'], ['BRK-B', 'Berkshire', 'NYQ', 'S'], ['2330.TW', '台積電', 'TAI', 'S'], ['APRU', 'OTC', 'PNK', 'S'], ['VTSAX', 'Fund', 'NAS', 'M'], ['BAC-PL', 'Preferred', 'NYQ', 'S']].map((x) => ({ symbol: x[0], name: x[1], exch: x[2], type: x[3] }));
  r = await get('/api/us-find?q=nvda', day, { find: list });
  check('建議清單：只留美國交易所的股票、ETF，代號一樣的排最前面，BRK-B 寫成 BRK.B', r.j.status === 'ok' && JSON.stringify(r.j.items) === JSON.stringify([{ sym: 'NVDA', name: 'NVIDIA Corporation', exch: 'NASDAQ', kind: 'S' }, { sym: 'NVDX', name: 'T-Rex 2X', exch: 'CBOE', kind: 'E' }, { sym: 'BRK.B', name: 'Berkshire', exch: 'NYSE', kind: 'S' }]), r.j);
  r = await get('/api/us-find?q=NVDA', day + 3600000 * 20, { find: [] });
  check('同一個字一天內不再問（大小寫算同一個）', r.up.length === 0 && r.j.items.length === 3, r);
  r = await get('/api/us-find?q=BRK.B', day, { find: list });
  check('BRK.B 拿 BRK-B 去問', r.up[0].includes('query=BRK-B;') && r.j.items[0].sym === 'BRK.B', r);
  r = await get('/api/us-find?q=many', day, { find: Array.from({ length: 10 }, (_, i) => ({ symbol: 'M' + String.fromCharCode(65 + i), name: 'x', exch: 'NMS', type: 'S' })) });
  check('最多 8 筆', r.j.items.length === 8, r.j);
  r = await get('/api/us-find?q=zzzzz', day, { find: [] });
  check('查無：空陣列', r.s === 200 && r.j.status === 'ok' && r.j.items.length === 0, r);
  check('查無的記 1 小時', (await get('/api/us-find?q=zzzzz', day + 1800000, { find: list })).up.length === 0 && (await get('/api/us-find?q=zzzzz', day + 3700000, { find: list })).j.items.length === 3, null);
  r = await get('/api/us-find?q=' + encodeURIComponent('at&t'), day, { find: [] });
  check('名稱裡的符號有編碼', r.up[0].includes('query=AT%26T;'), r.up);
  for (const bad of ['', '2330', '輝達', 'a;limit=99', 'a/b', 'x'.repeat(30)]){
    r = await get('/api/us-find?q=' + encodeURIComponent(bad), day, { find: list });
    check('us-find 擋掉「' + bad.slice(0, 12) + '」：400、不對外問', r.s === 400 && r.up.length === 0 && Array.isArray(r.j.items), r);
  }
  r = await get('/api/us-find?q=down', day, { down: ['find'] });
  check('來源壞掉：status error、不記著', r.j.status === 'error' && r.cc === 'no-store' && (await get('/api/us-find?q=down', day, { find: list })).j.items.length === 3, r);

  // ---- Yahoo 1 分K 偶爾把一大包量塞在某一分鐘 ----
  const mins = (d, n, f) => Array.from({ length: n }, (x, i) => row(T(d + 'T09:30') + i * 60000, 100, f(i)));
  const vols = (r) => r.j.bars.filter((b) => b.ts >= T('2026-12-21T09:30') && b.ts < T('2026-12-21T16:00')).map((b) => b.volume);
  const spike = mins('2026-12-18', 390, () => 1000).concat(mins('2026-12-21', 390, (i) => i === 0 ? 90000 : i === 120 ? 500000 : i === 200 ? 7000 : i === 389 ? 80000 : 1000 + i % 7));
  for (const id of ['us0nvda', 'soxx']){
    await fresh();
    r = await get('/api/idx-bars/' + id + '?tf=1m', day, { yahoo: spike, ws: null }); const v = vols(r);
    check(id + '：夾在中間、比前後多 8 倍以上的那一根換成前後的中位數', v.length === 390 && v[120] >= 1000 && v[120] <= 1006, [v.length, v[120]]);
    check(id + '：開盤第一根、收盤最後一根、只多 7 倍的都不動', v[0] === 90000 && v[389] === 80000 && v[200] === 7000, [v[0], v[389], v[200]]);
  }
  await fresh();
  r = await get('/api/idx-bars/us0nvda?tf=1m', day, { yahoo: mins('2026-12-21', 390, (i) => i % 50 ? 0 : 300), ws: null });
  check('很少成交的（前後都是 0）不動', vols(r).filter((x) => x === 300).length === 8, vols(r).filter((x) => x > 0));
  await fresh();
  r = await get('/api/idx-bars/n225?tf=1m', day, { yahoo: spike, ws: null });
  check('別的指數不動', !r.j.bars.length || vols(r)[120] === 500000, r.j.status);

  // ---- 首頁那兩檔照舊 ----
  await fresh();
  r = await get('/api/world-idx', noon, { naver: nv11, ws: { 'BOATS:SOXX': ov, 'BOATS:TSM': ov } });
  check('首頁 SOXX、台積電 ADR 照舊：一條連線只問這兩檔', r.j.items.soxx.price === 1091 && r.j.items.soxx.name === 'SOXX 半導體 ETF' && !('exch' in r.j.items.soxx) && r.socks.length === 1 && JSON.stringify(r.asked.map((x) => x[0])) === '["BOATS:SOXX","BOATS:TSM"]', r.j.items.soxx);
  globalThis.fetch = realFetch;
  console.log('\n' + pass + ' 項通過，' + fail + ' 項失敗');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
