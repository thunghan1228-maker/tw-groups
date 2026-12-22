'use strict';
// 首頁 SOXX（美股半導體 ETF）那格（2026-12-22 使用者：放費半旁邊、要即時）。離線：假的 Naver／Yahoo 回應，不連任何網站。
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
  console.log((fail ? '沒過' : '全部通過') + '：' + pass + ' 項通過、' + fail + ' 項沒過');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
