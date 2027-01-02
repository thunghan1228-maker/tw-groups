'use strict';
// 自選股裡股票期貨那幾列的檢查（2027-01-02 使用者截圖：「空的地方怎麼沒有數據？最高最低至少要有，主力那些不知道有沒有資料」）。
// W（PART=w）後端：/api/sf-quotes、/api/fut-trio 讀不到期交所、改問 Yahoo 的時候，日盤也要有開高低、總量——
//   沒有夜盤的契約＝Yahoo 那一份；有夜盤的＝只算那一天日盤的分K（Yahoo 給的是含前一晚夜盤的，不能用）；夜盤照舊；分K 壞掉就留空。
// P（PART=p）網頁：看盤版面左上自選股、中間清單、首頁自選股視窗的總量、最高、最低；大戶力、主力、外資、投信、散戶寫現股的並標「現」、
//   排序跟看到的一樣、沒有量寫「—」不是 0、格子放得下；手機；75（股期黑龍）用真的開盤價。網頁吃的 /api/sf-quotes 就是 W 那支後端算出來的。
// 離線：假的 Yahoo、假的時鐘，不連任何網站。代號 91xx、ZAF… 都是編的（2330 台積電只當例子）。
// 用法：node build/assemble.js && node scripts/sf_quote_check.js      （要有 Playwright＋Chromium；PART=w 不用）
require('./lib/net_guard');
const path = require('path');
const { pathToFileURL } = require('url');
const SRC = pathToFileURL(path.join(__dirname, '..', 'src', 'index.js')).href;
const PART = process.env.PART || 'wp';
const RealDate = Date;
let pass = 0, fail = 0, seq = 0, mod = null;
function check(name, ok, detail){
  if (ok){ pass++; console.log('PASS  ' + name); } else { fail++; console.log('FAIL  ' + name + (detail === undefined ? '' : '\n        → ' + String(JSON.stringify(detail)).slice(0, 900))); }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const J = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'content-type': 'application/json' } });
const TP = (s) => RealDate.parse(s + ':00+08:00');   // 台北時間
const at = (now) => { globalThis.Date = class extends RealDate { constructor(...x){ super(...(x.length ? x : [now])); } static now(){ return now; } }; };

// ---- 假的 Yahoo：o h l v＝報價那一份（整個交易日：有夜盤的含前一晚）；t＝最後成交；tick、m5＝分K（標籤＝那根的結束時間）----
const bar = (end, o, h, l, c, v) => [TP(end) / 1000, o, h, l, c, v];
const DAY = '2026-12-30', NIGHT_BARS = [bar('2026-12-29T17:26', 2148, 2200, 2147, 2150, 500), bar('2026-12-30T05:00', 2120, 2121, 2100, 2110, 7000)];
const CDF_DAY = [bar('2026-12-30T08:46', 2130, 2135, 2128, 2131, 100), bar('2026-12-30T09:30', 2131, 2149, 2131, 2140, 250), bar('2026-12-30T10:29', 2140, 2141, 2122, 2125, 50)];
const Q0 = () => ({
  CDF: { price: 2126, ref: 2120, o: 2148, h: 2200, l: 2100, v: 7900, t: '2026-12-30T10:29', tick: NIGHT_BARS.concat(CDF_DAY) },
  ZAF: { price: 102.5, ref: 100, o: 103, h: 104, l: 99.5, v: 1234, t: '2026-12-30T10:29' },       // 沒有夜盤：收黑（75 要列）
  ZBF: { price: 102, ref: 100, o: 101, h: 103, l: 99, v: 156789, t: '2026-12-30T10:29' },          // 9101 的小型
  ZCF: { price: 45.5, ref: 46, o: 45.2, h: 46.2, l: 45, v: 12, t: '2026-12-30T10:28' },           // 收紅：75 不列
  ZDF: { price: 12.3, ref: 12, o: null, h: null, l: null, v: null, t: '2026-12-30T10:28' },       // Yahoo 沒給：留空
  TXF: { price: 28010, ref: 27900, o: 27500, h: 28500, l: 27400, v: 99999, t: '2026-12-30T10:29', tick: [bar('2026-12-29T15:01', 27500, 28500, 27400, 27600, 9000), bar('2026-12-30T08:46', 27950, 28000, 27940, 27990, 300), bar('2026-12-30T10:29', 27990, 28005, 27980, 28000, 200)] }
});
const SYM = { TXF: 'WTX&', MXF: 'WMT&', TMF: 'WTM&' }, symOf = (c) => SYM[c] || 'W' + c + '&', cidOf = (y) => Object.keys(SYM).find((k) => SYM[k] === y) || y.slice(1, 4);
let S = {}, ups = [];
const num = (v) => (v === null ? { raw: '-' } : { raw: String(v) });
const chart = (L, ref) => J([{ chart: { meta: { previousClose: ref }, timestamp: L.map((b) => b[0]), indicators: { quote: [{ open: L.map((b) => b[1]), high: L.map((b) => b[2]), low: L.map((b) => b[3]), close: L.map((b) => b[4]), volume: L.map((b) => b[5]) }] } } }]);
const fakeFetch = async (input) => {
  const u = decodeURIComponent(String((input && input.url) || input));
  if (u.includes('StockServices.stockList')){
    const ids = u.split('symbols=')[1].split(',').map(cidOf); ups.push('quote ' + ids.join(','));
    return J(ids.filter((c) => S.q[c]).map((c) => { const x = S.q[c]; return { symbol: symOf(c), price: num(x.price), regularMarketPreviousClose: num(x.ref), change: num(Math.round((x.price - x.ref) * 100) / 100), regularMarketOpen: num(x.o), regularMarketDayHigh: num(x.h), regularMarketDayLow: num(x.l), volume: x.v === null ? null : String(x.v), regularMarketTime: new RealDate(TP(x.t)).toISOString() }; }));
  }
  if (u.includes('FinanceChartService')){
    const c = cidOf(/\["([^"]+)"\]/.exec(u)[1]), kind = u.includes('type=tick') ? 'tick' : '5m', x = S.q[c] || {};
    ups.push(kind + ' ' + c);
    if (c === 'TXF' && kind === '5m' && !x.m5) return chart([bar(DAY + 'T08:50', 1, 1, 1, 1, 0.001)], 1);   // 交易日曆
    if (S.hang) return new Promise(() => {});
    if (S.down || !x[kind === 'tick' ? 'tick' : 'm5']) return J({}, 500);
    return chart(x[kind === 'tick' ? 'tick' : 'm5'], x.ref);
  }
  if (u.includes('/api/hub/stock-futures-volumes')){ ups.push('off'); return S.off ? J(S.off) : J({}, 502); }   // 後端收的期交所每日行情（近月、日盤的口數）
  if (S.mis && u.includes('/api/hub/txf-mis?market=0')) return J({ RtData: { QuoteList: S.mis } });
  return J({}, 502);   // 期交所、後端都讀不到
};
const wipe = () => { for (const k of Object.keys(globalThis)) if (/^__(yf|sfq|txf|fut)/.test(k)) globalThis[k] = undefined; };
const fresh = async () => { wipe(); mod = (await import(SRC + '?sfq=' + (++seq))).default; };
async function get(p, now, o){
  ups = []; S = Object.assign({ q: Q0() }, o || {}); at(TP(now) + (S.plus || 0));
  const real = globalThis.fetch, t0 = RealDate.now(); globalThis.fetch = fakeFetch;
  try { const r = await mod.fetch(new Request('http://localhost' + p), {}, { waitUntil(){} }), j = await r.json(); return { j, up: ups.slice(), ms: RealDate.now() - t0 }; }
  finally { globalThis.Date = RealDate; globalThis.fetch = real; }
}
const ask = (ids) => '/api/sf-quotes?ids=' + encodeURIComponent(ids.map((c) => c + ':' + (c === 'TXF' ? 1 : /^(ZBF|QFF)$/.test(c) ? 8 : 4)).join(','));
const ohlv = (q) => (q ? [q.open, q.high, q.low, q.volume === undefined ? '沒有' : q.volume] : null);
const cap = async (fn) => { const t = setTimeout(() => { console.log('FAIL  檢查卡住（超過 50 秒）'); process.exit(1); }, 50000); try { return await fn(); } finally { clearTimeout(t); } };

async function partW(){
  const NOON = DAY + 'T10:30';
  await fresh();
  let r = await get(ask(['ZAF', 'ZCF', 'ZDF']), NOON), q = r.j.quotes;
  check('沒有夜盤的契約，日盤就有開盤、最高、最低、總量（Yahoo 那一份就是日盤自己的）', same(ohlv(q.ZAF.day), [103, 104, 99.5, 1234]) && same(ohlv(q.ZCF.day), [45.2, 46.2, 45, 12]), q);
  check('沒有夜盤的不必另外問分K', r.up.length === 1 && /^quote /.test(r.up[0]), r.up);
  check('Yahoo 自己也沒給的：開高低是 null、不帶總量（不是 0）', same(ohlv(q.ZDF.day), [null, null, null, '沒有']) && q.ZDF.day.price === 12.3, q.ZDF);

  await fresh();
  r = await get(ask(['CDF', 'ZAF', 'TXF']), NOON); q = r.j.quotes;
  check('有夜盤的契約（例：台積電期），日盤的開高低、總量只算當天日盤的分K', same(ohlv(q.CDF.day), [2130, 2149, 2122, 400]), q.CDF);
  check('不是 Yahoo 含前一晚夜盤的那一份（開 2148、高 2200、低 2100、量 7900）', q.CDF.day.open !== 2148 && q.CDF.day.high !== 2200 && q.CDF.day.low !== 2100 && q.CDF.day.volume !== 7900 && q.CDF.night === null, q.CDF);
  check('台指期同一套；最高、最低一定包含現在的價（分K 還沒走到 28,010）', same(ohlv(q.TXF.day), [27950, 28010, 27940, 500]), q.TXF);
  check('價、漲跌、時間、日期照舊', q.CDF.day.price === 2126 && q.CDF.day.ref === 2120 && q.CDF.day.change === 6 && q.CDF.day.pct === 0.28 && q.CDF.day.time === '10:29' && q.CDF.day.date === '20261230', q.CDF);
  check('只問有要的那幾個契約的分K，一個一次', same(r.up.filter((x) => /^tick/.test(x)).sort(), ['tick CDF', 'tick TXF']), r.up);
  r = await get(ask(['CDF', 'ZAF', 'TXF']), NOON, { plus: 3000 });
  check('4 秒內再問一次：報價、分K 都不重問，數字一樣', r.up.length === 0 && same(r.j.quotes.CDF, q.CDF), r.up);
  r = await get(ask(['CDF', 'ZAF', 'TXF']), NOON, { plus: 12000, q: Object.assign(Q0(), { CDF: Object.assign(Q0().CDF, { price: 2155 }) }) });
  check('12 秒後：報價重問、分K 30 秒內共用；新的價比分K 的最高還高，最高跟著變', same(r.up.filter((x) => /^tick/.test(x)), []) && r.up.length === 1 && same(ohlv(r.j.quotes.CDF.day), [2130, 2155, 2122, 400]), [r.up, r.j.quotes.CDF]);
  r = await get(ask(['CDF', 'ZAF', 'TXF']), NOON, { plus: 45000 });
  check('超過 30 秒才再問分K', r.up.includes('tick CDF'), r.up);

  // ---- 好幾個有夜盤的一起問 ----
  await fresh();
  const NC = ['CCF', 'CDF', 'NYF', 'QFF', 'RZF', 'SRF'], MQ = Object.fromEntries(NC.map((c) => [c, Q0().CDF]));
  r = await get(ask(NC), NOON, { q: MQ });
  check('六個有夜盤的一起問：都算得出來，交易日曆（台指期 5 分K）只問一次', NC.every((c) => same(ohlv(r.j.quotes[c].day), [2130, 2149, 2122, 400])) && r.up.filter((x) => x === '5m TXF').length === 1 && r.up.length === 8, r.up);
  await fresh();
  const MANY = [...'ABCDEFGHIJKLMNOPQRST'].map((x) => 'Y' + x + 'F'), YN = {}, YD = {};
  MANY.forEach((c) => { YN[c] = Object.assign(Q0().CDF, { t: '2026-12-29T22:00' }); YD[c] = Q0().CDF; });
  await get(ask(MANY), '2026-12-29T22:01', { q: YN });
  r = await get(ask(MANY), NOON, { q: YD });
  const nT = r.up.filter((x) => /^tick/.test(x)).length, nV = MANY.map((c) => ohlv(r.j.quotes[c].day)), okV = nV.filter((x) => same(x, [2130, 2149, 2122, 400])).length, noV = nV.filter((x) => same(x, [null, null, null, '沒有'])).length;
  check('一批最多 12 個契約去問分K；沒問的留空，不拿含前一晚夜盤的來充數', nT === 12 && okV === 12 && noV === 8, [nT, okV, noV]);

  // ---- 夜盤 ----
  await fresh();
  const NQ = Q0(); Object.assign(NQ.CDF, { price: 2160, o: 2150, h: 2165, l: 2145, v: 888, t: '2026-12-30T21:00' });
  r = await get(ask(['CDF', 'ZAF']), '2026-12-30T21:01', { q: NQ }); q = r.j.quotes;
  check('夜盤照舊：有夜盤的放 night，開高低、總量就是 Yahoo 那一份，不問分K', same(ohlv(q.CDF.night), [2150, 2165, 2145, 888]) && q.CDF.day === null && !r.up.some((x) => /^tick/.test(x)), [q.CDF, r.up]);
  check('晚上看沒有夜盤的契約：留著今天日盤的開高低、總量', q.ZAF.night === null && same(ohlv(q.ZAF.day), [103, 104, 99.5, 1234]), q.ZAF);

  // ---- 名單上沒有的契約，Yahoo 自己說有夜盤 ----
  await fresh();
  const ZN = Q0(); Object.assign(ZN.ZAF, { t: '2026-12-29T22:00' });
  await get(ask(['ZAF']), '2026-12-29T22:01', { q: ZN });
  const ZD = Q0(); ZD.ZAF.tick = [bar('2026-12-29T20:00', 90, 120, 80, 100, 9999), bar('2026-12-30T08:46', 103, 103.5, 102, 102.5, 7)];
  r = await get(ask(['ZAF']), NOON, { q: ZD });
  check('以後新加的夜盤契約：Yahoo 給過夜盤的價，日盤就改用分K 自己算', same(ohlv(r.j.quotes.ZAF.day), [103, 103.5, 102, 7]), r.j.quotes.ZAF);

  // ---- 分K 壞掉、太慢 ----
  await fresh();
  r = await get(ask(['CDF', 'ZAF']), NOON, { down: true }); q = r.j.quotes;
  check('分K 讀不到：有夜盤的開高低 null、不帶總量，價照給；沒有夜盤的不受影響', same(ohlv(q.CDF.day), [null, null, null, '沒有']) && q.CDF.day.price === 2126 && same(ohlv(q.ZAF.day), [103, 104, 99.5, 1234]), q);
  r = await get(ask(['CDF', 'ZAF']), NOON, { plus: 10000, down: true });
  const n1 = r.up.filter((x) => /^tick/.test(x)).length;
  r = await get(ask(['CDF', 'ZAF']), NOON, { plus: 25000 });
  check('壞掉以後 20 秒內不重問分K，之後再試就有了', n1 === 0 && same(ohlv(r.j.quotes.CDF.day), [2130, 2149, 2122, 400]), [n1, r.j.quotes.CDF]);
  r = await get(ask(['CDF', 'ZAF']), NOON, { plus: 70000, down: true });
  check('中途壞掉：2 分鐘內先用剛剛算過的', same(ohlv(r.j.quotes.CDF.day), [2130, 2149, 2122, 400]), r.j.quotes.CDF);
  await fresh();
  r = await get(ask(['CDF', 'ZAF']), NOON, { hang: true });
  check('分K 一直不回來：最多等 2.5 秒就先回答，其他契約照給', r.ms < 4000 && same(ohlv(r.j.quotes.CDF.day), [null, null, null, '沒有']) && r.j.quotes.ZAF.day.volume === 1234, [r.ms, r.j.quotes.CDF]);
  r = await get(ask(['CDF', 'ZAF']), NOON, { plus: 6000, hang: true });
  check('太慢以後 20 秒內不再等它（不會每一次都多等 2.5 秒）', r.ms < 1000 && !r.up.some((x) => /^tick/.test(x)) && r.j.quotes.CDF.day.price === 2126, [r.ms, r.up]);

  // ---- 收盤以後、週末 ----
  await fresh();
  const CL = Q0(); CL.CDF.t = '2026-12-30T13:45'; CL.CDF.price = 2133; CL.CDF.tick = CL.CDF.tick.concat([bar('2026-12-30T13:45', 2130, 2133, 2129, 2133, 60), bar('2026-12-30T17:26', 2200, 2300, 2000, 2200, 5)]);
  r = await get(ask(['CDF']), '2026-12-30T15:30', { q: CL });
  check('13:45 收盤後：還是那一盤的數字（含 13:45 最後一根，不含晚上的）', same(ohlv(r.j.quotes.CDF.day), [2130, 2149, 2122, 460]), r.j.quotes.CDF);
  r = await get(ask(['CDF']), '2026-12-30T16:30', { q: CL });
  check('收盤後算過的不再重問分K', !r.up.some((x) => /^(tick|5m) CDF/.test(x)) && same(ohlv(r.j.quotes.CDF.day), [2130, 2149, 2122, 460]), r.up);
  await fresh();
  const WK = Q0(); WK.CDF.t = '2026-12-31T13:44'; WK.CDF.price = 2133; WK.CDF.tick = [bar('2027-01-03T17:26', 2200, 2300, 2000, 2200, 5)];
  WK.CDF.m5 = [bar('2026-12-31T05:00', 1999, 2999, 1000, 2100, 9), bar('2026-12-31T08:50', 2131, 2140, 2129, 2138, 0.321), bar('2026-12-31T13:45', 2138, 2139, 2120, 2133, 0.1)];
  WK.ZAF.t = '2026-12-31T13:40';
  r = await get(ask(['CDF', 'ZAF']), '2027-01-02T11:00', { q: WK }); q = r.j.quotes;
  check('週末、1 分K 已經換成下一個交易日：改用 5 分K 的最後那個日盤', same(ohlv(q.CDF.day), [2131, 2140, 2120, 421]), q.CDF);
  check('週末看沒有夜盤的：最後那個日盤的數字都在', same(ohlv(q.ZAF.day), [103, 104, 99.5, 1234]) && q.ZAF.day.date === '20261231', q.ZAF);

  // ---- 其他用到同一支的地方 ----
  await fresh();
  r = await get('/api/fut-trio', NOON);
  const it = (r.j.items || []).find((x) => x.key === 'cdf') || {};
  check('首頁三格（/api/fut-trio）：台積電期日盤也是日盤自己的開高低、量', same(ohlv(it.day), [2130, 2149, 2122, 400]), r.j);
  await fresh();
  r = await get('/api/idx-bars/cdf?tf=1d&k=4', NOON);
  check('日K（只要價和參考價）不會因此多問一次 1 分K', r.up.some((x) => x === '5m CDF') && !r.up.includes('tick CDF'), r.up);
  await fresh();
  r = await get(ask(['CDF', 'ZAF']), NOON, { mis: [{ SymbolID: 'CDFA7-F', CLastPrice: '2126', CRefPrice: '2120', COpenPrice: '2131', CHighPrice: '2150', CLowPrice: '2121', CTotalVolume: '432', CDate: '20261230', CTime: '102900' }, { SymbolID: 'ZAFA7-F', CLastPrice: '102.5', CRefPrice: '100', COpenPrice: '103', CHighPrice: '104', CLowPrice: '99', CTotalVolume: '77', CDate: '20261230', CTime: '102900' }] });
  check('期交所讀得到的時候照舊用期交所的，不問 Yahoo', same(ohlv(r.j.quotes.CDF.day), [2131, 2150, 2121, 432]) && same(ohlv(r.j.quotes.ZAF.day), [103, 104, 99, 77]) && !r.up.length, [r.j.quotes, r.up]);
}

// ---- 收盤後的總量換成期交所每日行情的（2027-01-02 例行檢查：Yahoo 的比官方少，最多少兩成）----
async function partOff(){
  const off = (ids) => ask(ids).replace('?', '?off=1&'), OFF = (date, v) => ({ status: 'ok', date, volumes: v });
  const Qat = (t, price) => { const q = Q0(); q.CDF.t = t; q.CDF.price = price || q.CDF.price; q.ZAF.t = t; q.ZBF.t = t; return q; };
  const V = { CDF: ['202701', 29790], ZAF: ['202701', 1999] }, vol = (r, c) => r.j.quotes[c].day.volume;
  await fresh();
  let r = await get(off(['CDF', 'ZAF']), DAY + 'T10:30', { off: OFF(DAY, V) });
  check('官方總量：盤中不問、不換', vol(r, 'CDF') === 400 && vol(r, 'ZAF') === 1234 && !r.up.includes('off'), [r.j.quotes, r.up]);
  await fresh();
  r = await get(off(['CDF', 'ZAF', 'ZBF']), DAY + 'T13:55', { q: Qat(DAY + 'T13:44'), off: OFF('2026-12-29', V) });
  check('官方總量：收盤了、後端還是前一天的那份，照舊', vol(r, 'CDF') === 400 && vol(r, 'ZAF') === 1234 && r.up.includes('off'), [r.j.quotes, r.up]);
  r = await get(off(['CDF', 'ZAF', 'ZBF']), DAY + 'T13:55', { plus: 30000, q: Qat(DAY + 'T13:44'), off: OFF(DAY, V) });
  check('官方總量：沒等到的一分鐘內不再問後端', vol(r, 'ZAF') === 1234 && !r.up.includes('off'), r.up);
  r = await get(off(['CDF', 'ZAF', 'ZBF']), DAY + 'T13:57', { q: Qat(DAY + 'T13:44'), off: OFF(DAY, V) });
  check('官方總量：當天的到了就換；官方沒列的那檔照舊；價、高低不動', vol(r, 'CDF') === 29790 && vol(r, 'ZAF') === 1999 && vol(r, 'ZBF') === 156789 && same(ohlv(r.j.quotes.ZAF.day).slice(0, 3), [103, 104, 99.5]) && r.j.quotes.ZAF.day.price === 102.5, r.j.quotes);
  r = await get(ask(['CDF', 'ZAF', 'ZBF']), DAY + 'T13:57', { plus: 1000, q: Qat(DAY + 'T13:44'), off: OFF(DAY, V) });
  check('官方總量：沒帶 off=1 的（機器人 75 比量用）還是原本的量，共用的那一份沒有被改到', vol(r, 'CDF') === 400 && vol(r, 'ZAF') === 1234 && !r.up.length, [r.j.quotes, r.up]);
  r = await get(off(['CDF', 'ZAF']), DAY + 'T14:05', { q: Qat(DAY + 'T13:44') });
  check('官方總量：拿到當天的以後 10 分鐘內不再問', vol(r, 'CDF') === 29790 && !r.up.includes('off'), r.up);
  await fresh();
  r = await get(off(['CDF', 'ZAF']), '2027-01-02T11:00', { q: Qat('2026-12-31T13:44'), off: OFF('2026-12-31', V) });
  check('官方總量：週末看的是最後那個日盤的', vol(r, 'ZAF') === 1999 && r.j.quotes.ZAF.day.date === '20261231', r.j.quotes);
  await fresh();
  r = await get(off(['CDF', 'ZAF']), DAY + 'T14:00', { q: Qat(DAY + 'T13:44') });
  const n = r.up.filter((x) => x === 'off').length;
  check('官方總量：後端讀不到，照舊給原本的量', n === 1 && r.j.status === 'ok' && vol(r, 'ZAF') === 1234, [r.j, r.up]);
  await fresh();
  r = await get(off(['ZAF', 'CDF']), '2026-12-16T14:00', { q: Qat('2026-12-16T13:44'), off: OFF('2026-12-16', { ZAF: ['202612', 5], CDF: ['202701', 6] }) });
  check('官方總量：結算日（第三個星期三）到期的那個月份不換，Yahoo 可能已經是下個月的', vol(r, 'ZAF') === 1234 && vol(r, 'CDF') === 6, r.j.quotes);
  await fresh();
  const mis = (sym) => ({ SymbolID: sym, CLastPrice: '102.5', CRefPrice: '100', COpenPrice: '103', CHighPrice: '104', CLowPrice: '99', CTotalVolume: '77', CDate: '20261230', CTime: '134459' });
  r = await get(off(['ZAF', 'ZCF']), DAY + 'T14:00', { mis: [mis('ZAFA7-F'), mis('ZCFA7-F')], off: OFF(DAY, { ZAF: ['202701', 80], ZCF: ['202702', 90] }) });
  check('官方總量：期交所的代號（A7＝2027 年 1 月）跟官方同一個月份才換', vol(r, 'ZAF') === 80 && vol(r, 'ZCF') === 77, r.j.quotes);
  await fresh();
  const NQ = Qat(DAY + 'T13:44'); Object.assign(NQ.CDF, { price: 2160, v: 888, t: DAY + 'T21:00' });
  r = await get(off(['CDF', 'ZAF']), DAY + 'T21:01', { q: NQ, off: OFF(DAY, V) });
  check('官方總量：晚上，夜盤那份不動，沒有夜盤的換官方', r.j.quotes.CDF.night.volume === 888 && r.j.quotes.CDF.day === null && vol(r, 'ZAF') === 1999, r.j.quotes);
}

// ================= 網頁 =================
const U = 'https://tw-groups.judystock.workers.dev/';
const SF_ADD = ',ZAF4:9101:測一,ZBF8:9101:測一,ZCF4:9102:測二,ZDF4:9103:測三';   // 編的契約，接在代號表後面
const WL = ['IDX_TXF', 'IDX_CDF', 'IDX_ZAF', 'IDX_ZBF', 'IDX_ZCF', 'IDX_ZDF', '9104'];
const RANK = [{ code: '9101', name: '測一', strengthPct: 12.34, netAmount: 5e7, avgAmount: 4e8 }, { code: '9102', name: '測二', strengthPct: -8.26, netAmount: -3e7, avgAmount: 4e8 }, { code: '9104', name: '測四', strengthPct: 3.5, netAmount: 1e7, avgAmount: 3e8 }];
const INST = [{ code: '9101', f: 98765, t: -12345 }, { code: '9102', f: -321, t: 20 }, { code: '9104', f: 50, t: 60 }, { code: '2330', f: -23456, t: 1234 }];
const CHIPS = { 9101: { mf: { net: -123456 } }, 9102: { mf: { net: 777 } }, 9104: { mf: { net: 10 } } };

async function partP(){
  const { chromium } = require('playwright'), { renderHome } = require('./page_syntax_check.js');
  await fresh();
  const SFQ_DAY = (await get(ask(['TXF', 'CDF', 'ZAF', 'ZBF', 'ZCF', 'ZDF']), DAY + 'T10:30')).j;   // 後端真的算出來的那一份
  const html0 = await renderHome(), mark = ",TMF1::微型台指'", html = html0.replace(mark, mark.slice(0, -1) + SF_ADD + "'");
  if (html === html0) throw new Error('找不到股期代號表的最後一格');
  const browser = await chromium.launch(), errs = [], asked = [];
  const open = async (vp, opt) => {
    const ctx = await browser.newContext(Object.assign({ viewport: vp, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, opt || {}));
    await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('__s')){ Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('__s', '1'); } } catch (_){} },
      { guideSeen: '1', watchSort: 'manual', watchView: 'live', watchActive: 'g1', watchData: JSON.stringify({ data: { groups: [{ id: 'g1', name: '自選', items: WL.map((code) => ({ code, addedAt: '2026-12-01' })) }], settings: { sfMig: 2 } }, version: 0 }) });
    await ctx.clock.install({ time: new RealDate(TP(DAY + 'T10:30')) });
    const page = await ctx.newPage(), json = (o) => ({ contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(o) });
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await page.route('**/*', (r) => (r.request().resourceType() === 'document' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.fulfill({ status: 404, body: '' })));
    await page.route('**/ic-chain.json**', (r) => r.fulfill(json({ updated: 'x', names: {}, industries: [] })));
    await page.route('**/api/**', (r) => r.fulfill(json({})));
    await page.route('**/api/signal-bundle**', (r) => r.fulfill(json({ status: 'ok', signals: { status: 'ok', signals: [], tradeDate: DAY }, ranking: { status: 'ok', tradeDate: DAY, ranking: RANK } })));   // 機器慢的時候網頁自己會再抓一次，要給同一份，不然下面塞的排行會被清空
    await page.route('**/api/sf-quotes**', (r) => { const ids = new URL(r.request().url()).searchParams.get('ids').split(',').map((x) => x.split(':')[0]), q = {}; ids.forEach((c) => { if (SFQ_DAY.quotes[c]) q[c] = SFQ_DAY.quotes[c]; }); return r.fulfill(json({ status: 'ok', quotes: q, at: SFQ_DAY.at })); });
    await page.route('**/api/inst-rank**', (r) => { asked.push('inst-rank'); return r.fulfill(json({ status: 'ok', date: '2026-12-29', rows: INST })); });
    await page.route('**/api/chips-daily**', (r) => { asked.push('chips-daily'); return r.fulfill(json({ status: 'ok', date: '2026-12-29', mainForceDates: ['2026-12-29'], stocks: CHIPS })); });
    await page.route('**/api/extra-holder**', (r) => { const c = new URL(r.request().url()).searchParams.get('codes'); asked.push('extra-holder ' + c); return r.fulfill(json({ status: 'ok', tradeDate: DAY, items: { 2330: { pct: -123.4 } } })); });
    await page.route('**/api/watch-quotes**', (r) => r.fulfill(json({ quotes: { 9104: { name: '測四', price: 45.5, changePercent: 1.11, change: 0.5, volume: null, high: 46, low: 45 } } })));
    await page.goto(U, { waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: '#remindModal{display:none !important}' });
    await page.waitForFunction(() => typeof openXqBoard === 'function' && typeof wl === 'object' && wl.data && wl.data.groups.length, null, { timeout: 20000 });
    await page.waitForFunction(() => !signalRefreshInFlight, null, { timeout: 15000 }).catch(() => {});   // 首頁自己那份排行（這裡回空的）先跑完、之後不再抓：不然電腦忙的時候會把下面放的洗掉
    await page.evaluate(([rank, day]) => { signalRefreshInFlight = true; mainForceRanking = rank; mainForceRankingLoaded = true; mainForceRankingInfo = { tradeDate: day, heldFrom: null }; }, [RANK, DAY]);
    return { ctx, page };
  };
  const draw = (page, l, w) => page.evaluate(async ([ls, ws]) => { xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; xqb.list = 'mine'; xqb.lsort = ls; xqb.wsort = ws; await xqbRenderQuote(); xqbRenderList(); }, [l || null, w || null]);
  const rows = (page, box) => page.evaluate((b) => [...document.querySelectorAll(b + ' .xqb-row[data-xqb-code]')].map((r) => [r.dataset.xqbCode].concat([...r.children].slice(2, 13).map((x) => x.textContent.trim()))), box);   // 大戶力 成交 漲跌 漲幅 總量 最高 最低 主力 外資 投信 散戶
  const of = (L) => Object.fromEntries(L.map((x) => [x[0].replace('IDX_', ''), x.slice(1)]));
  try {
    const { page } = await open({ width: 1920, height: 950 });
    await page.evaluate(() => openXqBoard({}));
    await page.evaluate(async () => { wl.extraAt = 0; await wlFetchSfQuotes(['IDX_TXF', 'IDX_CDF', 'IDX_ZAF', 'IDX_ZBF', 'IDX_ZCF', 'IDX_ZDF'].filter((c) => sfRegister(c))); });
    await draw(page);
    await page.waitForFunction(() => icp.inst && icp.mf, null, { timeout: 8000 }).catch(() => {});
    check('自選股只有期貨的現股（自己沒加）：法人、主力那兩份照樣會載入（全市場那一份，沒有多問）', await page.evaluate(() => !!(icp.inst && icp.inst.map['9101'] && icp.mf && icp.mf.map['9101'])) && asked.filter((x) => x === 'inst-rank').length === 1, asked);
    await page.evaluate(() => { extraHolder.loading = false; extraHolder.at = 0; extraHolder.codes = ''; extraHolderRefresh(); });
    await page.waitForTimeout(400);
    const eh = asked.filter((x) => /^extra-holder/.test(x)).pop() || '';
    check('現股不在大戶力排行裡的（例：2330）：不為期貨多問（那支花永豐額度），自己也加進自選股的才有', !/2330|9101|9102|IDX/.test(eh), eh);
    await page.evaluate(() => { extraHolder.date = mainForceRankingInfo.tradeDate; extraHolder.items['2330'] = { pct: -123.4 };   /* 就當那份本來就有 */ });
    await draw(page);
    const a = of(await rows(page, '#xqbQuote')), m = of(await rows(page, '#xqbRows'));
    check('左上自選股：股期的總量、最高、最低都有數字（日盤）', same(a.ZAF && a.ZAF.slice(1, 7), ['102.5', '▲2.5', '+2.50', '1,234', '104.0', '99.5']) && same(a.CDF && a.CDF.slice(1, 7), ['2,126', '▲6', '+0.28', '400', '2,149', '2,122']), [a.ZAF, a.CDF]);
    check('中間清單：一樣都有', same(m.ZAF, a.ZAF) && same(m.CDF, a.CDF) && same(m.ZBF, a.ZBF), m);
    check('沒有總量、最高、最低的寫「—」，不是 0', same(a.ZDF && a.ZDF.slice(4, 7), ['—', '—', '—']) && same(m.ZDF && m.ZDF.slice(4, 7), ['—', '—', '—']), [a.ZDF, m.ZDF]);
    check('個股沒有量（null）也寫「—」，不是 0', a[9104][4] === '—' && m[9104][4] === '—', a[9104]);
    const WANT = { ZAF: ['現+12.3', '現-123,456', '現+98,765', '現-12,345', '現-86,420'], ZCF: ['現-8.3', '現+777', '現-321', '現+20', '現+301'] }, pick = (x) => (x ? [x[0]].concat(x.slice(7)) : null);
    check('大戶力、主力、外資、投信、散戶：寫現股的數字，前面標「現」', same(pick(a.ZAF), WANT.ZAF) && same(pick(a.ZCF), WANT.ZCF) && same(pick(m.ZAF), WANT.ZAF), [pick(a.ZAF), pick(a.ZCF), pick(m.ZAF)]);
    check('小型期貨跟一般的用同一檔現股', same(pick(a.ZBF), WANT.ZAF), pick(a.ZBF));
    check('現股自己也沒有資料的留「—」、不標「現」；缺哪一項就哪一項「—」', same(pick(a.ZDF), ['—', '—', '—', '—', '—']) && same(pick(a.CDF), ['現-123', '—', '現-23,456', '現+1,234', '現+22,222']), [pick(a.ZDF), pick(a.CDF)]);
    check('台指期照舊「—」，個股照舊沒有「現」', same(pick(a.TXF), ['—', '—', '—', '—', '—']) && same(pick(a[9104]), ['+3.5', '+10', '+50', '+60', '-110']), [pick(a.TXF), pick(a[9104])]);
    const tip = await page.evaluate(() => [...document.querySelectorAll('#xqbQuote [data-xqb-code="IDX_CDF"] .sf-sp')].map((x) => x.title));
    check('滑鼠停在上面寫清楚是現股的（2330 台積電）', tip.length === 4 && tip.every((x) => x === '期貨沒有主力、法人的資料，這是現股（2330 台積電）的'), tip);
    const light = await page.evaluate(() => { const o = (c) => { const e = document.querySelector('#xqbQuote [data-xqb-code="' + c + '"] .xqb-fl.up, #xqbQuote [data-xqb-code="' + c + '"] .xqb-fl.dn'); return e ? +getComputedStyle(e).opacity : 0; }; return [o('IDX_ZAF'), o('9104')]; });
    check('現股的數字顏色淡一點', light[0] > 0.6 && light[0] < 1 && light[1] === 1, light);

    // ---- 排序 ----
    const num2 = (t) => { const v = Number(String(t).replace(/[現+,]/g, '')); return t === '—' || !Number.isFinite(v) ? null : v; };
    for (const [k, i, nm] of [['hf', 1, '大戶力'], ['mf', 8, '主力'], ['fi', 9, '外資'], ['ti', 10, '投信'], ['rt', 11, '散戶'], ['vol', 5, '總量'], ['high', 6, '最高']]){
      await draw(page, { k, asc: false }, { k, asc: false });
      const ok = (L) => { const v = L.map((x) => num2(x[i])), n = v.filter((x) => x !== null); return n.length >= 3 && v.slice(0, n.length).every((x) => x !== null) && n.every((x, j) => !j || n[j - 1] >= x); };
      const q = await rows(page, '#xqbQuote'), l = await rows(page, '#xqbRows');
      check('照「' + nm + '」排：跟看到的數字同一個順序，「—」排最後（兩張清單）', ok(q) && ok(l), q.map((x) => [x[0], x[i]]));
    }
    await draw(page);

    // ---- 放不放得下 ----
    const fit = (p) => p.evaluate(() => [...document.querySelectorAll('#xqbQuote .xqb-hfrow[data-xqb-code] > span:nth-child(n+3), #xqbRows .xqb-hfrow[data-xqb-code] > span:nth-child(n+3)')].map((e) => [e.textContent, e.scrollWidth - e.clientWidth, e.clientWidth]).filter((x) => x[1] > 0));
    for (const w of [1920, 1536, 1366, 1024]){
      await page.setViewportSize({ width: w, height: 860 }); await page.waitForTimeout(150); await draw(page);
      const n = await page.evaluate(() => document.querySelectorAll('#xqbQuote .sf-sp, #xqbRows .sf-sp').length), bad = await fit(page);
      check('畫面寬 ' + w + '：大戶力到散戶每一格（含標「現」的、總量）都放得下，六位數也沒被切掉', n > 20 && !bad.length, [n, bad]);
    }
    await page.setViewportSize({ width: 1920, height: 950 });

    // ---- 加總、篩選不受影響 ----
    const keep = await page.evaluate(() => ({ h: holderPctOf('IDX_ZAF'), f: icpFlowOf('IDX_ZAF'), trk: (() => { const k = homeTrkHold; homeTrkHold = 'pos'; const r = [homeTrkHoldOk('IDX_ZAF'), homeTrkHoldOk('9101')]; homeTrkHold = k; return r; })(), sum: icpInstOf({ codes: ['IDX_ZAF', '9101'] }), head: xqbHfHeadHtml('IDX_ZAF') }));
    check('加總、篩選用的那幾支照舊只認股票自己的代號（股期不會跟現股算兩次）', keep.h === null && keep.f.m === null && keep.f.f === null && same(keep.trk, [false, true]) && keep.sum.m === -123456 && keep.sum.n === 1 && keep.head === '', keep);
    check('沒有跳錯', !errs.length, errs);

    // ---- 首頁自選股視窗 ----
    await page.evaluate(() => { document.body.classList.remove('xqb-open'); openWatchPanel(); });
    await page.waitForSelector('#wlTable tr[data-code="IDX_ZAF"]', { timeout: 8000 });
    const home = () => page.evaluate(() => { const th = [...document.querySelectorAll('#wlTable thead th')].map((x) => x.textContent.replace(/[▲▼\s]/g, '')), h = th.findIndex((x) => /大戶力/.test(x)), v = th.findIndex((x) => /成交量/.test(x)); return [...document.querySelectorAll('#wlTable tbody tr[data-code]')].map((r) => { const e = r.children[h].querySelector('.sf-sp'), p = r.children[h].querySelector('.hf-pct'); return [r.dataset.code.replace('IDX_', ''), p ? p.textContent : '—', e ? e.title : '', r.children[v].textContent.trim(), e ? /現/.test(e.textContent) : false]; }); });
    let H = Object.fromEntries((await home()).map((x) => [x[0], x.slice(1)]));
    check('首頁自選股視窗：股期的盤中大戶力寫現股的、標「現」；個股不標', same(H.ZAF.slice(0, 1), ['+12.3%']) && /現股（9101 測一）/.test(H.ZAF[1]) && H.ZAF[3] && same(H['9104'].slice(0, 2), ['+3.5%', '']) && !H['9104'][3] && H.ZDF[0] === '—' && H.TXF[0] === '—', H);
    check('首頁自選股視窗：成交量有數字；沒有的寫「—」不是 0', H.ZAF[2] === '1,234' && H.CDF[2] === '400' && H.ZDF[2] === '—' && H['9104'][2] === '—', H);
    await page.evaluate(() => { wl.sort = 'holder'; renderWatchTable(); });
    const hv = (await home()).map((x) => (x[1] === '—' ? null : parseFloat(x[1]))), hn = hv.filter((x) => x !== null);
    const asc = hn[0] <= hn[hn.length - 1];
    check('首頁自選股視窗照大戶力排：跟看到的同一個數字，沒有的排最後', hn.length === 5 && hv.slice(0, 5).every((x) => x !== null) && hn.every((x, j) => !j || (asc ? hn[j - 1] <= x : hn[j - 1] >= x)), hv);
    // 2027-01-02 例行檢查：漲跌用報價帶來的那個數字，不從四捨五入過的漲幅倒推（台積電期 +6 會變 +5.94）；股票期貨的損益照一口幾股算
    const col = (n) => page.evaluate((n) => { const th = [...document.querySelectorAll('#wlTable thead th')].findIndex((x) => x.textContent.replace(/[▲▼\s]/g, '') === n); return Object.fromEntries([...document.querySelectorAll('#wlTable tbody tr[data-code]')].map((r) => [r.dataset.code.replace('IDX_', ''), r.children[th] ? r.children[th].textContent.trim() : null])); }, n), d4 = await col('漲跌');
    check('首頁自選股視窗「漲跌」：跟看盤版面同一個數字（+6.00，不是用漲幅倒推的 +5.94）', d4.CDF === '+6.00' && d4.ZAF === '+2.50' && d4['9104'] === '+0.50', d4);
    const pnl = await page.evaluate(() => {
      const I = wl.data.groups[0].items, keep = JSON.stringify(I), put = (c, cost, lots) => Object.assign(I.find((x) => x.code === c), { cost, lots });
      put('IDX_CDF', 2100, 1); put('IDX_ZBF', 100, 2); put('IDX_TXF', 100, 1); put('9104', 40, 1); wl.view = 'pnl'; renderWatch();
      const row = (c) => [...document.querySelectorAll('#watchBody tr[data-code="' + c + '"] td')].map((x) => x.textContent.trim()), kinds = {};
      Object.keys(SF_INFO).forEach((c) => { kinds[SF_INFO[c].kind] = typeof sfPerLot === 'function' ? sfPerLot('IDX_' + c) : null; });
      const o = { c: row('IDX_CDF'), m: row('IDX_ZBF'), t: row('IDX_TXF'), s: row('9104'), kinds, sum: [...document.querySelectorAll('#watchBody .wl-pnl-sum')].map((x) => x.textContent).join(' ') };
      wl.data.groups[0].items = JSON.parse(keep); wl.view = 'live'; renderWatch(); return o; });
    check('持股損益：台積電期 1 口＝2,000 股（2100→2126 賺 52,000，扣期交稅 169），今日 +12,000；小型 1 口＝100 股', pnl.c[5] === '1 口' && pnl.c[6] === '4,252,000' && pnl.c[7] === '+51,831' && pnl.c[9] === '+12,000' && pnl.m[5] === '2 口' && pnl.m[7] === '+399', [pnl.c, pnl.m]);
    check('一口幾股：股期 2,000、小型 100、ETF 期 10,000、小型 ETF 期 1,000；台指期不算損益、個股照舊', pnl.kinds[4] === 2000 && pnl.kinds[8] === 100 && pnl.kinds[5] === 10000 && pnl.kinds[9] === 1000 && !pnl.kinds[1] && pnl.t[4] === '—' && pnl.t[7] === '' && pnl.s[6] === '45,500', pnl);
    check('合計寫清楚股票期貨是照契約總值算', /股票期貨 2 檔照契約總值算，不是保證金/.test(pnl.sum), pnl.sum);
    const chips = await page.evaluate(() => { wl.sort = 'manual'; wlCk.byCode = { 9101: { code: '9101', name: '測一', chip: { instToday: 1200, inst5: -5400, mf5: 880 } } }; const d = document.createElement('div'); d.innerHTML = wlChipsHtml(wlGroup()); const t = (c) => [...d.querySelectorAll('tr[data-code="' + c + '"] td')].map((x) => x.textContent); return { a: t('IDX_ZAF').slice(3, 7), c: t('IDX_ZCF')[3] }; });
    check('盤後籌碼那一頁：現股也在自選股裡的寫現股的；不在的寫清楚要怎麼看', same(chips.a.map((x) => x.replace(/,/g, '')), ['—', '現+1200 張', '現-5400 張', '現+880 張']) && /期貨沒有主力、法人的資料/.test(chips.c) && /9102 測二/.test(chips.c), chips);
    const sfq = await page.evaluate(async () => { const m = document.createElement('div'); m.innerHTML = '<span data-sfq="IDX_ZAF"></span><span data-sfq="IDX_ZDF"></span>'; m.hidden = true; await sfQuoteFill(m); return [...m.children].map((x) => x.textContent); });
    check('右鍵「相關的期貨」旁邊的價照舊', same(sfq, ['102.5 +2.50%', '12.3 +2.50%']), sfq);

    // ---- 個股訊號追蹤（首頁那一欄、那個視窗）：期貨的代號寫「FI…*1」，不是程式裡用的 IDX_…（2027-01-02）----
    const cd = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = homeTrkColHtml(); openTrackPanel(); const w = [...document.querySelectorAll('#trackModal tr[data-code^="IDX_"] td.wl-stock:first-child')].map((e) => e.textContent); document.getElementById('trackModal').hidden = true; const h = [...d.querySelectorAll('.hr-row[data-code^="IDX_"] .hr-code')]; return { h: h.map((e) => e.textContent), w, keep: h.every((e) => /^IDX_/.test(e.closest('.hr-row').dataset.code)) }; });
    check('個股訊號追蹤：期貨的代號寫 FICDF*1 這種，點下去用的還是原本的代號', cd.h.includes('FICDF*1') && cd.w.includes('FICDF*1') && !cd.h.concat(cd.w).some((t) => /^IDX_/.test(t)) && cd.keep, cd);
    const wc = await page.evaluate(() => { const keep = wl.view, o = {}; for (const v of ['live', 'pnl', 'chips']){ wl.view = v; renderWatch(); o[v] = [...document.querySelectorAll('#watchBody tr[data-code^="IDX_"] td.wl-stock:first-child')].map((e) => e.textContent); } wl.view = keep; renderWatch(); return o; });
    check('自選股的即時報價、持股損益、盤後籌碼：代號欄也一樣，不寫 IDX_…', wc.live.includes('FICDF*1') && wc.pnl.includes('FICDF*1') && wc.chips.includes('FICDF*1') && !Object.values(wc).flat().some((t) => /^IDX_/.test(t)), wc);

    // ---- 75（股期黑龍）----
    await page.evaluate(() => { const S0 = (c, n) => ({ code: c, name: n, price: 100, changePercent: 1, volume: 1000 }); lastData = { groups: [{ name: 'AI', avgChange: 1, stocks: [S0('9101', '測一'), S0('9102', '測二'), S0('9103', '測三'), S0('2330', '台積電')] }], quoteDate: '2026-12-30' }; botState.cache = {}; sf75Mem.open.clear(); sf75Mem.mini.clear(); sf75Mem.last = null; dtModel75(); });
    await page.waitForFunction(() => { const k = Object.keys(botState.cache).find((x) => x.startsWith('sf75|')); return k && botState.cache[k].data; }, null, { timeout: 8000 }).catch(() => {});
    const m75 = await page.evaluate(() => { const m = dtModel75(); return { wait: m.wait, note: m.note, rows: (m.rows || []).map((r) => [r.code, r.name, r.chg, r.fut.open, r.fut.price]), missOpen: sf75Mem.open.size }; });
    check('75：期交所讀不到、改用 Yahoo 的時候也有真的開盤價——只列股期現價低於股期開盤的（台積電期 2126 < 日盤開 2130）', same((m75.rows || []).map((r) => r[0]).sort(), ['2330', '9101']) && m75.rows.find((r) => r[0] === '2330')[3] === 2130 && !m75.rows.some((r) => r[0] === '9102'), m75);
    check('75：標準 1,234 口、小型 156,789 口（超過 30 倍）→ 寫小型、用小型的漲跌', same((m75.rows || []).find((r) => r[0] === '9101'), ['9101', '小型測一', 2, 103, 102.5]), m75);
    check('75：還缺開盤價的那一檔照實寫出來', /只給 3\/4 檔/.test(m75.note || ''), m75);

    // ---- 手機 ----
    const ph = await open({ width: 390, height: 780 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
    await ph.page.evaluate(async () => { await wlFetchSfQuotes(['IDX_CDF', 'IDX_ZAF', 'IDX_ZDF'].filter((c) => sfRegister(c))); });
    const mq = await ph.page.evaluate(() => ['IDX_CDF', 'IDX_ZAF', 'IDX_ZDF'].map((c) => { const q = mQuoteOf(c); return [q.price, q.vol, q.open, q.high, q.low]; }));
    check('手機那一份報價：總量、開高低都有，沒有的是 null（不是 0）', same(mq, [[2126, 400, 2130, 2149, 2122], [102.5, 1234, 103, 104, 99.5], [12.3, null, null, null, null]]), mq);
    // 2027-01-02 例行檢查：手機版把電腦首頁藏起來，「1+2 突破／跌破廣播」兩欄就不要一檔一檔問 5 分K
    const bc = await ph.page.evaluate(() => { const real = tdB905Calc, sys = tdSysList; let n = 0; tdB905Calc = () => { n++; return { loading: true }; }; tdSysList = () => [{ code: '9101', name: '測一', t: '09:30' }];
      const go = () => { n = 0; const h = home12BcastColHtml() + home12dBcastColHtml(); return [n, h.length]; }, on = document.body.classList.contains('m-shell'), a = go(); document.body.classList.remove('m-shell'); const b = go(); document.body.classList.add('m-shell'); tdB905Calc = real; tdSysList = sys; return { on, a, b }; });
    check('手機版不算「1+2 突破／跌破廣播」（不問 5 分K）；切回電腦版面照舊算', bc.on && same(bc.a, [0, 0]) && bc.b[0] >= 2 && bc.b[1] > 100, bc);
    await ph.page.evaluate(() => { xqbSetPane && openXqBoard({}); });
    await draw(ph.page); await ph.page.waitForFunction(() => icp.inst && icp.mf, null, { timeout: 8000 }).catch(() => {}); await draw(ph.page);
    const phN = await ph.page.evaluate(() => document.querySelectorAll('#xqbQuote .sf-sp, #xqbRows .sf-sp').length), phBad = await fit(ph.page);
    check('手機的看盤版面：每一格一樣放得下', phN > 8 && !phBad.length, [phN, phBad]);
    check('整輪沒有跳錯', !errs.length, errs);
  } finally { await browser.close(); }
}
(async () => {
  if (PART.includes('w')){ await cap(partW); await cap(partOff); }
  if (PART.includes('p')) await cap(partP);
  console.log('\n' + (fail ? '有 ' + fail + ' 項沒過' : '全部通過') + '：' + pass + '／' + (pass + fail));
  process.exit(fail ? 1 : 0);
})().catch((e) => { globalThis.Date = RealDate; console.error(e); process.exit(1); });
