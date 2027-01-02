'use strict';
// 首頁 SOXX（美股半導體 ETF）、台積電 ADR 那兩格和 K 線圖（2026-12-22 使用者：放費半旁邊、要即時；台灣白天也要有）。離線：假的 Naver／Yahoo 回應，不連任何網站。
// 用法：node scripts/world_soxx_check.js（先 node build/assemble.js）
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const SRC = pathToFileURL(path.join(__dirname, '..', 'src', 'index.js')).href;
const realFetch = globalThis.fetch;
let pass = 0, fail = 0, seq = 0;
function check(name, ok, detail){
  if (ok){ pass++; console.log('PASS  ' + name); } else { fail++; console.log('FAIL  ' + name + '\n        → ' + JSON.stringify(detail)); }
}
const J = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'content-type': 'application/json' } });
const near = (a, b) => Math.abs(a - b) < 1e-6;
const base = { closePrice: '1,100.00', compareToPreviousClosePrice: '10.00', localTradedAt: '2026-12-21T16:00:00-05:00', marketStatus: 'CLOSE' };
const over = (o) => Object.assign({ tradingSessionType: 'PRE_MARKET', overMarketStatus: 'OPEN', overPrice: '1,045.00', localTradedAt: '2026-12-22T05:06:56-05:00' }, o);
async function get(naver){
  globalThis.__naverUs = undefined; globalThis.__tvq = undefined;
  let hits = 0;
  globalThis.fetch = async (input) => {
    const u = String(input && input.url || input);
    if (u.includes('polling.finance.naver.com/api/realtime/worldstock/stock/SOXX.O')){
      hits++;
      if (naver === 'throw') throw new Error('連不上');
      if (naver === '403') return J({}, 403);
      return J({ datas: [naver] });
    }
    if (u.includes('query1.finance.yahoo.com') && u.includes('/SOXX')){
      const s = (d) => Date.parse(d + 'T09:30:00-05:00') / 1000;
      return J({ chart: { result: [{ meta: { regularMarketPrice: 1099, regularMarketTime: s('2026-12-21') + 6.5 * 3600, gmtoffset: -18000 }, timestamp: [s('2026-12-18'), s('2026-12-21')], indicators: { quote: [{ close: [1090, 1099] }] } }] } });
    }
    return J({}, 404);
  };
  try {
    const mod = await import(SRC + '?s=' + (++seq));
    const res = await mod.default.fetch(new Request('http://localhost/api/world-idx?_=' + seq), {}, { waitUntil(){} });
    return { it: (await res.json()).items.soxx, hits };
  } finally { globalThis.fetch = realFetch; }
}
(async () => {
  const pre = (await get(Object.assign({}, base, { overMarketPriceInfo: over() }))).it;
  check('盤前：用盤前價、漲跌跟最近收盤比', pre.price === 1045 && pre.prev === 1100 && near(pre.pct, -5) && pre.live && pre.session === 'pre' && pre.src === 'naver' && pre.day === '2026-12-22', pre);
  const post = (await get(Object.assign({}, base, { overMarketPriceInfo: over({ tradingSessionType: 'AFTER_MARKET', localTradedAt: '2026-12-21T17:00:00-05:00' }) }))).it;
  check('盤後：標盤後', post.price === 1045 && post.session === 'post' && post.live, post);
  const night = (await get(Object.assign({}, base, { overMarketPriceInfo: over({ tradingSessionType: 'DAY_MARKET' }) }))).it;
  check('盤前盤後以外的時段有開：照用、標夜盤', night.price === 1045 && night.session === 'night', night);
  const reg = (await get(Object.assign({}, base, { marketStatus: 'OPEN', localTradedAt: '2026-12-22T10:00:00-05:00', overMarketPriceInfo: over({ overMarketStatus: 'CLOSE' }) }))).it;
  check('正常時段：用成交價、漲跌跟昨收比', reg.price === 1100 && reg.prev === 1090 && near(reg.change, 10) && reg.live && reg.session === '', reg);
  // 2026-12-23 自選股那一列要有最高、最低、總量：正常時段（和收盤後）帶行情那份的開高低量；盤前／盤後／夜盤的價不帶（那四個是前一個正常時段的，網頁改用 5 分K 算）
  const ohlc = { openPrice: '1,095.00', highPrice: '1,111.50', lowPrice: '1,088.25', accumulatedTradingVolume: '49,460,206' };
  const regO = (await get(Object.assign({}, base, ohlc, { marketStatus: 'OPEN', localTradedAt: '2026-12-22T10:00:00-05:00', overMarketPriceInfo: over({ overMarketStatus: 'CLOSE' }) }))).it;
  check('正常時段：帶開高低量（自選股那一列用）', regO.open === 1095 && regO.high === 1111.5 && regO.low === 1088.25 && regO.volume === 49460206 && regO.price === 1100, regO);
  const shutO = (await get(Object.assign({}, base, ohlc, { overMarketPriceInfo: over({ overMarketStatus: 'CLOSE' }) }))).it;
  check('都沒開（最近收盤）：也帶那天的開高低量', shutO.high === 1111.5 && shutO.low === 1088.25 && shutO.volume === 49460206 && !shutO.live, shutO);
  const preO = (await get(Object.assign({}, base, ohlc, { overMarketPriceInfo: over() }))).it;
  check('盤前（盤後、夜盤同一條路）：不帶前一個正常時段的開高低量', preO.price === 1045 && preO.session === 'pre' && !('high' in preO) && !('low' in preO) && !('volume' in preO) && !('open' in preO), preO);
  const both = (await get(Object.assign({}, base, { marketStatus: 'OPEN', localTradedAt: '2026-12-22T10:00:00-05:00', overMarketPriceInfo: over() }))).it;
  check('正常時段已開、盤前那欄還沒關：用成交價', both.price === 1100 && both.session === '', both);
  const shut = (await get(Object.assign({}, base, { overMarketPriceInfo: over({ overMarketStatus: 'CLOSE' }) }))).it;
  check('都沒開：最近收盤、不算即時', shut.price === 1100 && near(shut.change, 10) && !shut.live && shut.day === '2026-12-21', shut);
  const none = (await get(base)).it;
  check('沒有盤前盤後那欄：照樣有收盤', none.price === 1100 && !none.live, none);
  const old = (await get(Object.assign({}, base, { overMarketPriceInfo: over({ localTradedAt: '2026-12-21T09:00:00-05:00' }) }))).it;
  check('盤前那筆比收盤還舊：不用', old.price === 1100 && !old.live, old);
  for (const bad of ['throw', '403', { closePrice: '-' }]){
    const y = (await get(bad)).it;
    check('Naver 抓不到（' + (typeof bad === 'string' ? bad : '資料不完整') + '）：退回 Yahoo', y.price === 1099 && y.prev === 1090 && y.src === 'intl', y);
  }
  const html = fs.readFileSync(path.join(__dirname, '..', 'build', 'client_body.html'), 'utf8');
  const order = [...html.matchAll(/<div class="market-strength-bar txf-box mk-box" id="(mk[A-Z0-9]+)"/g)].map((m) => m[1]);
  check('版面：SOXX 在費半右邊、共 9 格', order.indexOf('mkSOXX') === order.indexOf('mkSOX') + 1 && order.length === 9, order);
  check('點下去有 K 線圖（圖表、時區、名單都有這一檔）', /IDX_SOXX: \{ id: 'soxx'/.test(html) && /IDX_SOXX: 'America\/New_York'/.test(html) && /WORLD_IDX_CODES = \[[^\]]*'IDX_SOXX'/.test(html), null);

  // ---- 2026-12-22 使用者：台灣白天也要即時、K 線圖要有白天那段（XQ 有）。TradingView 的 Blue Ocean 夜盤（台灣 09:00～17:00）＋盤前盤後，接在 Yahoo 正常時段旁邊 ----
  const T = (x) => Date.parse(x + ':00-05:00'), S5 = 300000;
  const RealDate = Date, frame = (m) => { const j = JSON.stringify(m); return '~m~' + j.length + '~m~' + j; };
  const at = (now) => { globalThis.Date = class extends RealDate { constructor(...x){ super(...(x.length ? x : [now])); } static now(){ return now; } }; };
  const row = (t, c, o) => [t, (o || c), Math.max(c, o || c) + 0.1, Math.min(c, o || c) - 0.1, c, 10];
  function fakeWs(series, opt){   // series：{ 'NASDAQ:SOXX': [...], 'BOATS:SOXX': [...] }；一次把兩包黏在一起送，中間夾心跳
    const L = [], sent = [], ws = { sent, closed: false, accept(){}, addEventListener(t, f){ if (t === 'message') L.push(f); }, close(){ ws.closed = true; } };
    const push = (d) => setTimeout(() => L.forEach((f) => f({ data: d })), 0), sym = {};
    ws.send = (d) => { sent.push(d);
      const j = d.indexOf('{') >= 0 ? JSON.parse(d.slice(d.indexOf('{'))) : null; if (!j) return;
      if (j.m === 'resolve_symbol') sym[j.p[0]] = JSON.parse(j.p[2].slice(1)).symbol;
      if (j.m === 'create_series'){
        const cs = j.p[0], rows = series[sym[cs]];
        if (opt && opt.hang === sym[cs]) return;   // 這一檔一直不回
        if (!rows) return push(frame({ m: 'symbol_error', p: [cs, 's1', 'invalid symbol'] }) + frame({ m: 'series_error', p: [cs, 'sr', 'sr1', 'x'] }));   // 查不到的代號會連回兩則
        push('~m~4~m~~h~1' + frame({ m: 'timescale_update', p: [cs, { sr: { s: rows.slice(-j.p[5]).map((v, i) => ({ i, v: [v[0] / 1000].concat(v.slice(1)) })) } }] }) + frame({ m: 'series_completed', p: [cs, 'sr', 'streaming', 'sr1'] }));
      } };
    return ws;
  }
  async function run(o){   // o：now、url、naver、yahoo（正常時段 5 分K）、ws（series 或 null＝接不上）、keep（留著上一次的快取）
    if (!o.keep){ globalThis.__naverUs = undefined; globalThis.__tvq = undefined; globalThis.__usNight = undefined; globalThis.__usNightQ = undefined; }
    const socks = [];
    globalThis.fetch = async (input) => {
      const u = String(input && input.url || input);
      if (/\/worldstock\/stock\/(SOXX\.O|TSM)$/.test(u)) return o.naver ? J({ datas: [o.naver] }) : J({}, 500);
      if (u.includes('data.tradingview.com')){ if (!o.ws) return { status: 403, webSocket: null }; const w = fakeWs(o.ws, o.wsOpt); socks.push(w); return { status: 101, webSocket: w }; }
      if (u.includes('query1.finance.yahoo.com') && /\/(SOXX|TSM)\?/.test(u)){
        const b = o.yahoo || [];
        return J({ chart: { result: [{ meta: { regularMarketPrice: 100, regularMarketTime: 1, gmtoffset: -18000 }, timestamp: b.map((x) => x[0] / 1000), indicators: { quote: [{ open: b.map((x) => x[1]), high: b.map((x) => x[2]), low: b.map((x) => x[3]), close: b.map((x) => x[4]), volume: b.map((x) => x[5]) }] } }] } });
      }
      return J({}, 404);
    };
    at(o.now);
    try {
      const mod = o.keep || await import(SRC + '?s=' + (++seq));
      const res = await mod.default.fetch(new Request('http://localhost' + o.url), {}, { waitUntil(){} });
      return { j: await res.json(), socks, mod };
    } finally { globalThis.fetch = realFetch; globalThis.Date = RealDate; }
  }
  const closed = Object.assign({}, base, { overMarketPriceInfo: over({ overMarketStatus: 'CLOSE', localTradedAt: '2026-12-21T20:00:00-05:00' }) });
  // 12/21 正常時段最後兩根＋16:00 那根平的；12/21 盤後、12/22 白天盤（紐約 12/21 20:00 起）、12/22 盤前
  const yh = [row(T('2026-12-18T15:55'), 1090), row(T('2026-12-21T15:50'), 1098), row(T('2026-12-21T15:55'), 1099.5), [T('2026-12-21T16:00'), 1100, 1100, 1100, 1100, 0]];
  const ext = [row(T('2026-12-18T19:50'), 1083), row(T('2026-12-18T19:55'), 1084), row(T('2026-12-21T15:50'), 1098.2), row(T('2026-12-21T15:55'), 1099.4), row(T('2026-12-21T16:00'), 1101), row(T('2026-12-21T19:55'), 1103)];
  const ov = [row(T('2026-12-18T03:55'), 1082), row(T('2026-12-20T20:00'), 1085), row(T('2026-12-21T20:00'), 1104), row(T('2026-12-22T01:55'), 1092), row(T('2026-12-22T02:00'), 1091)];
  const noon = T('2026-12-22T02:03');   // 台灣 15:03
  const q = (await run({ now: noon, url: '/api/world-idx?a=1', naver: closed, ws: { 'BOATS:SOXX': ov } })).j.items.soxx;
  check('首頁：台灣白天用白天盤的價、漲跌跟最近收盤比、算即時', q.price === 1091 && q.prev === 1100 && near(q.change, -9) && q.live && q.session === 'night' && q.time <= noon / 1000 && q.time >= noon / 1000 - 240, q);
  const qBad = (await run({ now: noon, url: '/api/world-idx?a=2', naver: closed, ws: null })).j.items.soxx;
  check('首頁：白天盤接不上 → 照舊寫最近收盤', qBad.price === 1100 && !qBad.live, qBad);
  const qOld = (await run({ now: T('2026-12-25T02:03'), url: '/api/world-idx?a=3', naver: closed, ws: { 'BOATS:SOXX': ov } })).j.items.soxx;
  check('首頁：白天盤沒開（最後一筆是好幾天前）→ 不當即時', qOld.price === 1100 && !qOld.live, qOld);
  const rPre = await run({ now: T('2026-12-22T06:00'), url: '/api/world-idx?a=4', naver: Object.assign({}, base, { overMarketPriceInfo: over() }), ws: { 'BOATS:SOXX': ov } });
  check('首頁：盤前照用 Naver，不多連 TradingView', rPre.j.items.soxx.price === 1045 && rPre.socks.length === 0, rPre.j.items.soxx);
  const R5 = await run({ now: noon, url: '/api/idx-bars/soxx?tf=5m', naver: closed, yahoo: yh, ws: { 'NASDAQ:SOXX': ext, 'BOATS:SOXX': ov } }), b5 = R5.j.bars, find = (t) => b5.find((b) => b.ts === T(t));
  check('5 分K：白天盤、盤後都接上，時間由舊到新、沒有重複', find('2026-12-22T02:00') && find('2026-12-21T19:55') && find('2026-12-20T20:00') && b5.every((b, i) => !i || b.ts > b5[i - 1].ts) && b5[b5.length - 1].close === 1091, b5.map((b) => b.ts));
  check('5 分K：正常時段照用 Yahoo（量是全市場的）；16:00 那根換成盤後的', find('2026-12-21T15:55').close === 1099.5 && find('2026-12-21T16:00').close === 1101, [find('2026-12-21T15:55'), find('2026-12-21T16:00')]);
  check('5 分K：收盤後那些 K 棒的漲跌跟官方收盤比（1100）；更早的夜盤跟它前一次收盤比、更早的正常時段不帶（網頁用日線）', find('2026-12-22T02:00').ref === 1100 && find('2026-12-21T19:55').ref === 1100 && find('2026-12-21T15:55').ref === undefined && find('2026-12-20T20:00').ref === 1090, b5);
  check('5 分K：太舊、只有正常時段的不放（免得看起來漏 K 棒）', !find('2026-12-18T15:55'), b5[0]);
  check('5 分K：沒有孤零零的舊 K 棒（12/18 那兩根不放）', !find('2026-12-18T19:55') && !find('2026-12-18T03:55'), b5[0]);
  check('用完有關連線、一條連線拿兩段', R5.socks.length === 1 && R5.socks[0].closed, R5.socks.length);
  const R6 = await run({ now: noon + 60000, url: '/api/idx-bars/soxx?tf=5m&b=2', naver: closed, yahoo: yh, keep: R5.mod, ws: { 'NASDAQ:SOXX': ext, 'BOATS:SOXX': ov.concat([row(T('2026-12-22T02:05'), 1088)]) } });
  const ask = R6.socks[0].sent.map((d) => d.indexOf('create_series') > 0 ? JSON.parse(d.slice(d.indexOf('{'))).p[5] : 0).filter(Boolean);
  check('第二次只問最近幾十根、舊的用存起來的，新的一根有接上', ask.length === 2 && ask.every((n) => n <= 60) && R6.j.bars.length === b5.length + 1 && R6.j.bars[R6.j.bars.length - 1].close === 1088, { ask, n: R6.j.bars.length, was: b5.length });
  const R7 = await run({ now: noon + 120000, url: '/api/idx-bars/soxx?tf=5m&b=3', naver: closed, yahoo: yh, keep: R5.mod, ws: null });
  check('中途斷線：白天那段用剛剛存的，圖不會忽然少一段', R7.j.bars.length >= b5.length, R7.j.bars.length);
  const R8 = await run({ now: noon, url: '/api/idx-bars/soxx?tf=5m&b=4', naver: closed, yahoo: yh, ws: null });
  check('一開始就接不上：退回原本只有正常時段的圖', R8.j.status === 'ok' && R8.j.bars.length === yh.length, R8.j);
  const R9 = await run({ now: noon, url: '/api/idx-bars/soxx?tf=5m&b=5', naver: closed, yahoo: yh, ws: { 'NASDAQ:SOXX': ext } });
  check('只拿到盤後、白天那段沒有：照樣有圖', R9.j.status === 'ok' && R9.j.bars.some((b) => b.ts === T('2026-12-21T19:55')), R9.j.bars.length);
  const live = Object.assign({}, base, { marketStatus: 'OPEN', localTradedAt: '2026-12-22T09:41:00-05:00', closePrice: '1124.00', compareToPreviousClosePrice: '24.00' });
  const yl = yh.concat([row(T('2026-12-22T09:30'), 1120), [T('2026-12-22T09:35') + 137000, 1121, 1121.5, 1120.5, 1121, 999]]), el = ext.concat([row(T('2026-12-22T09:30'), 1120.2), row(T('2026-12-22T09:35'), 1123), row(T('2026-12-22T09:40'), 1124)]);
  const b10 = (await run({ now: T('2026-12-22T09:41'), url: '/api/idx-bars/soxx?tf=5m&b=6', naver: live, yahoo: yl, ws: { 'NASDAQ:SOXX': el, 'BOATS:SOXX': ov } })).j.bars, f10 = (t) => b10.filter((b) => b.ts === T(t));
  check('正常時段盤中：Yahoo 落後的那根用即時的補、秒數不整的時間歸位、量留 Yahoo 的', b10[b10.length - 1].close === 1124 && f10('2026-12-22T09:35').length === 1 && f10('2026-12-22T09:35')[0].volume === 999 && f10('2026-12-22T09:35')[0].close === 1123 && b10.every((b) => b.ts % S5 === 0), b10.slice(-3));
  const nowO = T('2026-12-22T09:41'), base10 = { now: nowO, naver: live, yahoo: yl, ws: { 'NASDAQ:SOXX': el, 'BOATS:SOXX': ov } };
  const g10 = (t) => b10.find((b) => b.ts === T(t));
  check('正常時段盤中：昨天盤後跟昨天收盤比、今天的也是（1100，不會跳回前天的）', g10('2026-12-21T19:55').ref === 1100 && g10('2026-12-22T09:30').ref === 1100 && g10('2026-12-22T02:00').ref === 1100 && g10('2026-12-21T15:55').ref === undefined, b10);
  const y2 = yl.slice(0, -1).concat([row(T('2026-12-22T09:35'), 1119), [T('2026-12-22T09:35') + 137000, 1121, 1121.5, 1120.5, 1121, 0]]);
  const b11 = (await run(Object.assign({}, base10, { url: '/api/idx-bars/soxx?tf=5m&b=10', yahoo: y2 }))).j.bars.filter((b) => b.ts === T('2026-12-22T09:35'));
  check('Yahoo 同一根給兩列（整點那列＋現價那列）：併成一根、收盤還是用即時的', b11.length === 1 && b11[0].close === 1123, b11);
  const s1 = await run(Object.assign({}, base10, { url: '/api/idx-bars/soxx?tf=5m&b=11' }));
  const y3 = yl.slice(0, -1).concat([row(T('2026-12-22T09:35'), 1130), row(T('2026-12-22T09:40'), 1135), row(T('2026-12-22T09:45'), 1140)]);
  const s2 = (await run(Object.assign({}, base10, { url: '/api/idx-bars/soxx?tf=5m&b=12', now: nowO + 480000, yahoo: y3, keep: s1.mod, ws: null }))).j.bars.filter((b) => b.ts >= T('2026-12-22T09:35')).map((b) => b.close);
  check('TradingView 中途斷了：舊的即時價不會蓋掉 Yahoo 走完的 K 棒', JSON.stringify(s2) === '[1130,1135,1140]', s2);
  const p1 = await run({ now: noon, url: '/api/idx-bars/soxx?tf=5m&b=13', naver: closed, yahoo: yh, ws: { 'NASDAQ:SOXX': ext } });
  const p2 = await run({ now: noon + 10000, url: '/api/idx-bars/soxx?tf=5m&b=14', naver: closed, yahoo: yh, keep: p1.mod, ws: { 'NASDAQ:SOXX': ext, 'BOATS:SOXX': ov } });
  const p3 = await run({ now: noon + 31000, url: '/api/idx-bars/soxx?tf=5m&b=15', naver: closed, yahoo: yh, keep: p1.mod, ws: { 'NASDAQ:SOXX': ext, 'BOATS:SOXX': ov } });
  const asked = (r) => r.socks[0].sent.filter((d) => d.indexOf('create_series') > 0).map((d) => JSON.parse(d.slice(d.indexOf('{'))).p[5]);
  check('只有一段接不上：另一段照走（只問幾根），停 30 秒後把缺的那段整份補回來，圖不會只剩幾十根', p1.j.bars.length > 0 && JSON.stringify(asked(p2)) === '[6]' && asked(p3).length === 2 && Math.max(...asked(p3)) >= 700 && p3.j.bars.length === b5.length, [asked(p2), asked(p3), p3.j.bars.length, b5.length]);
  const tH = RealDate.now(), hg = await run({ now: noon, url: '/api/idx-bars/soxx?tf=5m&b=16', naver: closed, yahoo: yh, ws: { 'NASDAQ:SOXX': ext, 'BOATS:SOXX': ov }, wsOpt: { hang: 'BOATS:SOXX' } });
  check('有一段一直不回：最多多等 1.5 秒', hg.j.bars.some((b) => b.ts === T('2026-12-21T19:55')) && RealDate.now() - tH < 2500, RealDate.now() - tH);
  // 半天市（12/24 紐約 13:00 收盤）
  const yHalf = [row(T('2026-12-23T15:55'), 1105), row(T('2026-12-24T12:55'), 1110), [T('2026-12-24T13:00'), 1111, 1111, 1111, 1111, 0]];
  const eHalf = [row(T('2026-12-23T15:55'), 1105), row(T('2026-12-24T12:55'), 1110), row(T('2026-12-24T13:00'), 1113), row(T('2026-12-24T13:05'), 1114), row(T('2026-12-24T16:55'), 1115)], oHalf = [row(T('2026-12-23T03:55'), 1100), row(T('2026-12-23T20:00'), 1106)];
  const bH = (await run({ now: T('2026-12-24T18:00'), url: '/api/idx-bars/soxx?tf=5m&b=17', naver: Object.assign({}, closed, { closePrice: '1111.00', compareToPreviousClosePrice: '6.00', localTradedAt: '2026-12-24T13:00:00-05:00' }), yahoo: yHalf, ws: { 'NASDAQ:SOXX': eHalf, 'BOATS:SOXX': oHalf } })).j.bars, fH = (t) => bH.find((b) => b.ts === T(t));
  check('半天市：13:00 那根是盤後的（不是平的），之後都跟當天收盤比', fH('2026-12-24T13:00').close === 1113 && fH('2026-12-24T13:00').ref === 1111 && fH('2026-12-24T16:55').ref === 1111 && fH('2026-12-23T20:00').ref === 1105, bH);
  const nvBad = (await run({ now: noon, url: '/api/idx-bars/soxx?tf=5m&b=18', naver: null, yahoo: yh, ws: { 'NASDAQ:SOXX': ext, 'BOATS:SOXX': ov } })).j.bars;
  check('Naver 抓不到：收盤價改用 Yahoo 收盤那根', nvBad[nvBad.length - 1].ref === 1100, nvBad[nvBad.length - 1]);
  // 網頁：往前捲著看的時候照時間停在原地；VWAP 用美股那天，不在台北半夜重算
  const RI = new Function('S', 'fetchIdxBars', 'var currentChart = S.c, lastIdxRefreshAt = 0, CHART_WINDOW_MODE = true, document = { visibilityState: "visible" }; const tvOn = () => false, chartFrameHid = () => false, isWorldFut = () => false, isIdxCode = () => true, isWorldIdx = () => true, tvUs = () => true, worldIdxLiveNow = () => true, chartAggBars = (b) => b, visibleRange = () => ({ start: S.c.viewStart, count: S.c.viewCount }), computeMACD = () => null, chartComputeKd = () => null, redrawAll = () => {};\n' + pick2(/async function refreshIdxChart\(\)\{[\s\S]*?\n\}/) + '\nreturn refreshIdxChart();');
  function pick2(re){ return (html.match(re) || [''])[0]; }
  const seqBars = (a, b) => Array.from({ length: b - a }, (_, i) => ({ ts: (a + i) * S5, close: 1 }));
  const st = async (vs, next) => { const S = { c: { code: 'IDX_SOXX', tf: 'm5', isRealBars: true, bars: seqBars(100, 200), viewStart: vs, viewCount: 20, requestToken: 1 } }; await RI(S, async () => next); return S.c.bars[S.c.viewStart].ts / S5; };
  const v1 = [await st(30, seqBars(64, 201)), await st(30, seqBars(110, 201)), await st(80, seqBars(64, 201)), await st(80, seqBars(150, 201))];
  check('K 線圖往前捲著看：前面多幾根、少幾根，畫面停在同一個時間；停在最右邊就跟著走', JSON.stringify(v1) === '[130,130,181,181]', v1);
  const VW = new Function('currentChart', 'isWorldIdx', 'const WORLD_TZ = { IDX_SOXX: "America/New_York" };\n' + pick2(/const WORLD_DAY_SHIFT = [^\n]*/) + '\n' + pick2(/const worldDayFmt = [^\n]*/) + '\n' + pick2(/function worldSessionKey\(code, ts\)\{[\s\S]*?\n\}/) + '\n' + pick2(/function computeVWAP\(bars\)\{[\s\S]*?\n\}/) + '\nreturn computeVWAP;')({ code: 'IDX_SOXX' }, () => true);
  const vb = (t, c, v) => ({ ts: T(t), high: c, low: c, close: c, volume: v }), vw = VW([vb('2026-12-21T10:55', 100, 10), vb('2026-12-21T11:00', 200, 10), vb('2026-12-21T19:55', 300, 10), vb('2026-12-21T20:00', 50, 1), vb('2026-12-22T09:30', 70, 1)]);
  check('VWAP：台北半夜不重算，台灣 09:00（新的一天）才重算', JSON.stringify(vw) === '[100,150,200,50,60]', vw);
  const y5 = yl.slice(0, -1).concat([[T('2026-12-22T09:35') + 137000, 1121, 1121, 1121, 1121, 0]]);
  const b12 = (await run(Object.assign({}, base10, { url: '/api/idx-bars/soxx?tf=5m&b=19', yahoo: y5, ws: { 'NASDAQ:SOXX': ext.concat([row(T('2026-12-22T09:30'), 1120.2), row(T('2026-12-22T09:35'), 1123, 1119)]), 'BOATS:SOXX': ov } }))).j.bars.pop();
  check('正常時段剛走出來那根：Yahoo 還沒有量就整根用即時的（開盤價、量都對）', b12.ts === T('2026-12-22T09:35') && b12.open === 1119 && b12.close === 1123 && b12.volume === 10, b12);
  // ---- 2026-12-22 使用者：台積電 ADR 也加白天盤（同一套） ----
  const both2 = { 'BOATS:SOXX': ov, 'BOATS:TSM': ov.slice(0, -1).concat([row(T('2026-12-22T02:00'), 1095)]) };
  const hT = await run({ now: noon, url: '/api/world-idx?a=5', naver: closed, ws: both2 }), iT = hT.j.items;
  check('台積電 ADR 首頁：台灣白天用白天盤的價，SOXX 照舊；兩檔共用一條連線', iT.tsm.price === 1095 && iT.tsm.prev === 1100 && iT.tsm.live && iT.tsm.session === 'night' && iT.soxx.price === 1091 && hT.socks.length === 1 && hT.socks[0].closed, [iT.tsm, iT.soxx, hT.socks.length]);
  const hU = await run({ now: noon + 10000, url: '/api/world-idx?a=6', naver: closed, keep: hT.mod, ws: { 'BOATS:SOXX': ov } }), hV = await run({ now: noon + 20000, url: '/api/world-idx?a=7', naver: closed, keep: hT.mod, ws: both2 });
  check('只有一檔接不上：另一檔照走，接不上的那檔 30 秒內不再問、先用上一次的價', hU.j.items.tsm.price === 1095 && hU.j.items.soxx.live && hV.socks[0].sent.filter((d) => d.indexOf('create_series') > 0).length === 1 && hV.j.items.tsm.live, [hU.j.items.tsm, hV.socks.length]);
  const hP = (await run({ now: T('2026-12-22T06:00'), url: '/api/world-idx?a=8', naver: Object.assign({}, base, { overMarketPriceInfo: over() }), ws: both2 })).j.items.tsm;
  check('台積電 ADR 首頁：盤前也即時', hP.price === 1045 && hP.prev === 1100 && hP.session === 'pre' && hP.live, hP);
  const tB = await run({ now: noon, url: '/api/idx-bars/tsm?tf=5m', naver: closed, yahoo: yh, ws: { 'NYSE:TSM': ext, 'BOATS:TSM': ov } }), tb = tB.j.bars;
  check('台積電 ADR 5 分K：白天盤、盤後都接上，漲跌跟最近收盤比', tb.length === b5.length && tb[tb.length - 1].ts === T('2026-12-22T02:00') && tb[tb.length - 1].ref === 1100 && tB.socks.length === 1, tb.slice(-2));
  const t1 = await run({ now: noon, url: '/api/idx-bars/tsm?tf=1d', naver: closed, yahoo: yh, ws: { 'NYSE:TSM': ext, 'BOATS:TSM': ov } });
  check('台積電 ADR 日線不動', t1.socks.length === 0 && t1.j.bars.length === yh.length, t1.j.bars.length);
  const d1 = await run({ now: noon, url: '/api/idx-bars/soxx?tf=1d', naver: closed, yahoo: yh, ws: { 'NASDAQ:SOXX': ext, 'BOATS:SOXX': ov } });
  check('日線不動（只有正常時段）、不連 TradingView', d1.socks.length === 0 && d1.j.bars.length === yh.length, d1.j.bars.length);
  check('最前面不會孤零零多幾根：從兩段都有的時間開始', b5[0].ts === T('2026-12-20T20:00'), b5[0]);
  const h1 = await run({ now: noon, url: '/api/idx-bars/soxx?tf=5m&b=7', naver: closed, yahoo: yh, ws: null }), h2 = await run({ now: noon + 10000, url: '/api/idx-bars/soxx?tf=5m&b=8', naver: closed, yahoo: yh, keep: h1.mod, ws: { 'NASDAQ:SOXX': ext, 'BOATS:SOXX': ov } }), h3 = await run({ now: noon + 31000, url: '/api/idx-bars/soxx?tf=5m&b=9', naver: closed, yahoo: yh, keep: h1.mod, ws: { 'NASDAQ:SOXX': ext, 'BOATS:SOXX': ov } });
  check('接不上：30 秒內不再試（圖不用每次多等），過了會自己接回來', h2.socks.length === 0 && h2.j.bars.length === yh.length && h3.socks.length === 1 && h3.j.bars.length > yh.length, [h2.socks.length, h3.socks.length]);
  const n1 = await run({ now: noon, url: '/api/idx-bars/sox?tf=5m', naver: closed, yahoo: yh, ws: { 'NASDAQ:SOXX': ext } });
  check('其他指數不受影響', n1.socks.length === 0, n1.socks.length);
  const pick = (re) => (html.match(re) || [''])[0], wl = new Function('Date', pick(/function tvUs\(code\)\{[^\n]*/) + '\n' + pick(/function isUsStk\(c\)\{[^\n]*/) + '\n' + pick(/function futLiveNow\(\)\{[\s\S]*?\n\}/) + '\n' + pick(/function worldIdxLiveNow\(code\)\{[\s\S]*?\n\}/) + '\nreturn worldIdxLiveNow;');
  const when = (iso, code) => { const n = RealDate.parse(iso + ':00+08:00'); return wl(class extends RealDate { constructor(...x){ super(...(x.length ? x : [n])); } static now(){ return n; } })(code || 'IDX_SOXX'); };
  check('K 線圖更新：週一 09:00 到週六 09:00 都算有開（含台灣白天），週日、週六下午不算', when('2026-12-21T09:05') && when('2026-12-22T12:00') && when('2026-12-22T18:00') && when('2026-12-26T08:30') && !when('2026-12-26T12:00') && !when('2026-12-27T12:00') && !when('2026-12-21T06:00'), null);
  check('台積電 ADR、美股個股：K 線圖台灣白天也更新，費半不算', when('2026-12-22T12:00', 'IDX_US0NVDA') && !when('2026-12-26T12:00', 'IDX_US0NVDA') && when('2026-12-22T12:00', 'IDX_TSM') && when('2026-12-21T09:05', 'IDX_TSM') && !when('2026-12-26T12:00', 'IDX_TSM') && !when('2026-12-22T12:00', 'IDX_SOX'), null);
  check('K 線圖：晚上 20:00（紐約）起算隔天的交易日；首頁寫「白天盤」', /WORLD_DAY_SHIFT = \{[^}]*IDX_SOXX: 4 \* 3600e3, IDX_TSM: 4 \* 3600e3/.test(html) && /night: '白天盤 '/.test(html), null);
  // 2026-12-27 韓國耶誕節沒開盤：行情源的更新時間走到 12/25，日K 最後一根是 12/24 → 首頁那格要寫 12/24 收盤、漲跌是 12/24 那天的
  const kospi = async (tv, yh, now) => {
    globalThis.__tvQ = undefined; at(now);
    const ts = (d) => RealDate.parse(d + 'T09:00:00+09:00') / 1000;
    globalThis.fetch = async (input) => { const u = String(input && input.url || input);
      if (u.includes('scanner.tradingview.com')) return tv ? J({ data: [{ s: 'TVC:KOSPI', d: [tv.p, tv.p, tv.p, tv.p, tv.chg, 'streaming', tv.t / 1000, tv.t / 1000] }] }) : J({}, 500);
      if (u.includes('query1.finance.yahoo.com') && decodeURIComponent(u).includes('^KS11')) return J({ chart: { result: [{ meta: { regularMarketPrice: yh.p, regularMarketTime: yh.t / 1000, gmtoffset: 32400, currentTradingPeriod: { regular: { start: ts('2026-12-25'), end: ts('2026-12-25') + 6.5 * 3600 } } }, timestamp: yh.bars.map((b) => ts(b[0])), indicators: { quote: [{ close: yh.bars.map((b) => b[1]) }] } }] } });
      return J({}, 404); };
    try { const mod = await import(SRC + '?s=' + (++seq)); return (await (await mod.default.fetch(new Request('http://localhost/api/world-idx?k=' + seq), {}, { waitUntil(){} })).json()).items.kospi; } finally { globalThis.Date = RealDate; globalThis.fetch = realFetch; }
  };
  const K = (x) => RealDate.parse(x + ':00+09:00'), bars = [['2026-12-23', 5223.44], ['2026-12-24', 5246.43]];
  const kx = await kospi({ p: 5246.44, chg: 22.99, t: K('2026-12-25T08:40') }, { p: 5246.43, t: K('2026-12-24T15:30'), bars }, K('2026-12-25T11:00'));
  const ky = await kospi(null, { p: 5246.43, t: K('2026-12-25T09:01'), bars }, K('2026-12-27T11:00'));
  check('韓國休市：寫最後一個有開盤的那天、不算即時、漲跌是那天的（TradingView、Yahoo 兩條路）', [kx, ky].every((x) => x.day === '2026-12-24' && !x.live && near(Math.round(x.change * 100), 2299)), [kx, ky]);
  const ko = await kospi({ p: 5301.2, chg: 54.77, t: K('2026-12-25T11:00') }, { p: 5290, t: K('2026-12-25T10:40'), bars }, K('2026-12-25T11:00') + 5000);
  check('有開盤、日K 還沒接上今天：照舊是今天、即時', ko.day === '2026-12-25' && ko.live && ko.price === 5301.2, ko);
  console.log((fail ? '沒過' : '全部通過') + '：' + pass + ' 項通過、' + fail + ' 項沒過');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
