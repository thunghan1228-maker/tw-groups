// 平日休市日＋期貨日線存檔的檢查（2026-12-25）。不開瀏覽器、不連網：把組好的 Worker（src/index.js）載進來，時鐘和外部來源全部換成假的。
// 跑法：node scripts/holiday_check.js（旁邊有 HanStock 就順便核對兩邊的休市日表）
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const { pathToFileURL } = require('url');
const root = path.join(__dirname, '..'), H = 3600e3, D = 864e5;
const results = [];
const check = (name, ok, detail) => { results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 700))); };

const RealDate = Date;
let nowMs = 0;
class FakeDate extends RealDate { constructor(...a){ if (a.length) super(...a); else super(nowMs); } static now(){ return nowMs; } }
const at = (s) => { nowMs = RealDate.parse(s.replace(' ', 'T') + ':00+08:00'); };
const ymd = (ms) => new RealDate(ms + 8 * H).toISOString().slice(0, 10);

const HOL = require(path.join(root, 'build', 'tw_holidays.js'));
const open = (d) => { const w = new RealDate(d + 'T00:00:00Z').getUTCDay(); return w > 0 && w < 6 && !HOL.includes(d); };
check('休市日表：都是平日、沒重複、照順序', HOL.length > 30 && HOL.every((d, i) => { const w = new RealDate(d + 'T00:00:00Z').getUTCDay(); return w > 0 && w < 6 && (!i || d > HOL[i - 1]); }));
const back = path.join(root, '..', 'HanStock', 'trading_days.py');
if (fs.existsSync(back)){
  const src = fs.readFileSync(back, 'utf8'), body = src.slice(src.indexOf('TW_MARKET_HOLIDAYS'), src.indexOf('})')).replace(/#[^\n]*/g, '');
  const py = [...new Set(body.match(/\d{4}-\d{2}-\d{2}/g))].sort();
  check('休市日表跟後端 trading_days.py 一樣', py.join() === HOL.join(), { 只有後端: py.filter((d) => !HOL.includes(d)), 只有這裡: HOL.filter((d) => !py.includes(d)) });
} else console.log('略過  旁邊沒有 HanStock，不核對後端那份');

check('2026-07-10 颱風臨時休市有列進去（日線本來就沒有這一天）', HOL.includes('2026-07-10') && !HOL.includes('2026-07-09') && !HOL.includes('2026-07-13'));

// ── 假的資料：每個交易日一根日盤（收＝基準＋20、結算＝基準＋19）、前一晚夜盤（開＝基準）；基準每天 +100
const days = []; for (let t = RealDate.parse('2026-06-01T00:00:00Z'); t <= RealDate.parse('2026-12-28T00:00:00Z'); t += D){ const d = new RealDate(t).toISOString().slice(0, 10); if (open(d)) days.push(d); }
const baseOf = (d) => 20000 + days.indexOf(d) * 100;
// 漲跌（change）照期交所的算法＝收盤－同一個月份前一天的結算價＝+101；S.roll＝12/16 以前還有快到期的 12 月（價位低 500，換月那天兩個月份差很多）
const storeRows = (last) => days.filter((d) => d <= last).flatMap((d) => ['202701', '202702'].concat(S.roll && d <= S.roll ? ['202612'] : []).map((month, i) => { const b = baseOf(d) + (i === 2 ? -500 : i * 7); return { day: d, month, open: b + 10, high: b + 30, low: b + 5, close: b + 20, volume: 1000, change: 101, settle: b + 19, nOpen: b, nHigh: b + 40, nLow: b - 10, nVolume: 500 }; }));
const csv = (d0, d1) => ['h'].concat(days.filter((d) => d >= d0 && d <= d1).map((d) => { const b = baseOf(d); return [d.replace(/-/g, '/'), 'TX', '202701', b + 10, b + 30, b + 5, b + 20, 101, '0%', 1000, b + 19, 1, 1, 1, 1, 1, '', '一般'].join(','); })).join('\n');
function bars5(from, to){   // 後端存的 5 分K（每 15 分一根就夠）：日盤 08:45～13:40、夜盤 15:00～04:55
  const out = [];
  for (const d of days.filter((x) => x >= from && x <= to)){
    const t0 = RealDate.parse(d + 'T00:00:00+08:00'), b = baseOf(d), nb = b + 100;
    for (let m = 525; m < 825; m += 15) out.push({ ts: t0 + m * 6e4, open: b + 10, high: b + 30, low: b + 5, close: b + 20, volume: 50 });
    for (let m = 900; m < 1740; m += 15) out.push({ ts: t0 + m * 6e4, open: nb, high: nb + 40, low: nb - 10, close: nb + 1, volume: 10 });
  }
  return out.filter((x) => x.ts <= nowMs);
}
const S = { store: '', taifex: 'block', mis: null, asked: [] };
const json = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'content-type': 'application/json' } });
async function fakeFetch(u, o){
  const url = typeof u === 'string' ? u : u.url;
  S.asked.push(url);
  if (url.includes('/api/hub/futures-daily')) return S.store ? json({ status: 'ok', rows: storeRows(S.store) }) : json({ detail: 'x' }, 502);
  if (url.includes('futDataDown')){
    if (S.taifex === 'block') return new Response('Forbidden', { status: 403 });
    const q = new URLSearchParams(String(o.body)), f = (k) => q.get(k).replace(/\//g, '-');
    return new Response(Buffer.from(csv(f('queryStartDate'), S.taifex < f('queryEndDate') ? S.taifex : f('queryEndDate')).split('一般').join('\xa4\x40\xaf\xeb'), 'latin1'));   // Big5 的「一般」
  }
  if (url.includes('/api/hub/futures-bars/')) return json({ status: 'ok', bars: bars5('2026-12-14', '2026-12-28') });
  if (S.mis && url.includes('/api/hub/txf-mis')){ const r = S.mis(url, o); if (r) return json(r); }
  return json({ error: 'offline' }, 503);
}
let n = 0;
async function worker(q){   // 每次都是全新的執行環境（沒有任何暫存）
  const file = path.join(os.tmpdir(), 'tw-holiday-' + process.pid + '-' + (n += 1) + '.mjs');
  fs.copyFileSync(path.join(root, 'src', 'index.js'), file);
  for (const k of Object.keys(globalThis)) if (k.startsWith('__')) delete globalThis[k];
  S.asked = [];
  try {
    const W = (await import(pathToFileURL(file))).default;
    const out = [];
    for (const p of [].concat(q)) out.push(await (await W.fetch(new Request('https://t.test' + p), {}, { waitUntil(){}, passThroughOnException(){} })).json());
    return Array.isArray(q) ? out : out[0];
  } finally { fs.unlinkSync(file); }
}
const day = (b) => String(b.ts).slice(0, 10), show = (r) => ({ status: r.status, error: r.error, last: (r.bars || []).slice(-3) });
const quote = (d, night) => ({ SymbolID: night ? 'TXFA7-M' : 'TXFA7-F', CDate: d.replace(/-/g, ''), CTime: night ? '045959' : '134459', CLastPrice: String(baseOf(d) + (night ? 101 : 20)), CRefPrice: String(baseOf(d) + 19), COpenPrice: String(baseOf(d) + 10), CHighPrice: String(baseOf(d) + 30), CLowPrice: String(baseOf(d) + 5), CTotalVolume: '1000', CDiff: '1', CDiffRate: '0.01' });

(async () => {
  globalThis.Date = FakeDate; globalThis.fetch = fakeFetch;
  // 期交所報價：日盤、夜盤都回最後交易日（12/24）那一份
  const mis = (d) => (url) => { const night = /market=1|-M\b/.test(url); return { RtCode: '0', RtData: url.includes('txf-mis-chart') ? { Quote: quote(d, night), Ticks: ticks(night) } : { QuoteList: [quote(d, night)] } }; };
  const ticks = (night) => { const out = []; for (let m = night ? 901 : 526; m <= (night ? 1740 : 825); m += 15) out.push([String(Math.floor(m / 60) % 24).padStart(2, '0') + String(m % 60).padStart(2, '0') + '00', '100', '101', '99', '100', '1']); return out; };
  const txf = '/api/idx-bars/txf?tf=1d';
  let r;
  // ── 休市日、期交所擋：用存檔，下一根是假期後第一天
  S.mis = mis('2026-12-24');
  at('2026-12-25 16:00'); S.store = '2026-12-24'; S.taifex = 'block';
  r = await worker(txf);
  check('期交所擋、存檔有：日線有半年、最後一個交易日對', r.status === 'ok' && r.bars.length > 110 && day(r.bars.at(-2)) === '2026-12-24' && r.bars.at(-2).close === baseOf('2026-12-24') + 20, show(r));
  check('休市日：夜盤那根標假期後第一天（12/28），沒有 12/25', day(r.bars.at(-1)) === '2026-12-28' && !r.bars.some((b) => day(b) === '2026-12-25') && /^夜盤/.test(r.bars.at(-1).closeTime), show(r));
  check('日線是全盤：開＝前一晚夜盤的開、量＝兩盤加總、參考價＝前一天結算', r.bars.at(-2).open === baseOf('2026-12-24') && r.bars.at(-2).volume === 1500 && r.bars.at(-2).ref === baseOf('2026-12-23') + 19, r.bars.at(-2));
  check('存檔齊了就不去問期交所', !S.asked.some((u) => u.includes('futDataDown')), S.asked);
  // ── 交易日 15:30、存檔還沒有今天
  at('2026-12-24 15:30'); S.store = '2026-12-23';
  r = await worker([txf, txf]);
  const t = r[0].bars.find((b) => day(b) === '2026-12-24');
  check('今天還沒進存檔、期交所也擋：最近那天照樣有', t && t.close === baseOf('2026-12-24') + 20 && t.high === baseOf('2026-12-24') + 40, show(r[0]));
  check('期交所擋了以後十分鐘內不再去要', S.asked.filter((u) => u.includes('futDataDown')).length <= 1, S.asked.filter((u) => u.includes('futDataDown')).length);
  S.taifex = '2026-12-24';
  r = await worker(txf);
  check('今天還沒進存檔、期交所有：只補問這個月一次', day(r.bars.at(-1)) >= '2026-12-24' && r.bars.some((b) => day(b) === '2026-12-24') && S.asked.filter((u) => u.includes('futDataDown')).length === 1, show(r));
  // ── 後端掛了：照舊問期交所
  S.store = '';
  r = await worker(txf);
  check('後端連不上：照舊用期交所的', r.status === 'ok' && r.bars.length > 110, show(r));
  S.taifex = 'block';
  r = await worker('/api/idx-bars/cdf?tf=1d');
  check('兩邊都沒有：不會當掉', r && (r.status === 'ok' || r.status === 'empty' || r.status === 'error'), r);
  S.store = '2026-12-24'; at('2026-12-26 11:00');
  r = await worker('/api/idx-bars/cdf?tf=1d');
  check('股票期貨日線也用存檔', r.status === 'ok' && r.bars.length > 110 && r.bars.some((b) => day(b) === '2026-12-24' && b.open === baseOf('2026-12-24')) && !r.bars.some((b) => day(b) === '2026-12-25'), show(r));
  // 2027-01-02 例行檢查：股票期貨日K 的漲跌對「前一個交易日的結算價」算，不是前一根的收盤（差 1～4%）
  const refOf = (x) => Object.fromEntries((x.bars || []).map((b) => [day(b), b.ref])), prevD = (d) => days[days.indexOf(d) - 1];
  check('股票期貨日線：每一根都帶昨結算價（不是前一根收盤）', refOf(r)['2026-12-24'] === baseOf('2026-12-23') + 19 && refOf(r)['2026-12-10'] === baseOf('2026-12-09') + 19, show(r));
  S.roll = '2026-12-16'; r = await worker('/api/idx-bars/cdf?tf=1d'); S.roll = '';
  const b16 = r.bars.find((b) => day(b) === '2026-12-16'), b17 = r.bars.find((b) => day(b) === '2026-12-17');
  check('股票期貨日線換月那天：對新月份自己的昨結算價，不拿兩個月份比', b16.close === baseOf('2026-12-16') - 480 && b17.close === baseOf('2026-12-17') + 20 && b17.ref === baseOf(prevD('2026-12-17')) + 19, [b16, b17]);
  S.store = ''; S.taifex = '2026-12-24'; r = await worker('/api/idx-bars/cdf?tf=1d'); S.store = '2026-12-24'; S.taifex = 'block';
  check('股票期貨日線：直接問期交所的那份也一樣', refOf(r)['2026-12-24'] === baseOf('2026-12-23') + 19, show(r));
  // ── 分K：夜盤的日期
  for (const [when, label] of [['2026-12-25 10:00', '休市日早上'], ['2026-12-25 16:00', '休市日下午'], ['2026-12-27 12:00', '連假最後一天']]){
    at(when);
    r = await worker('/api/idx-bars/txf?tf=5m');
    const last = r.bars && r.bars.at(-1);
    check(label + '：5 分K 最後是 12/24 晚上那盤（到 12/25 05:00）', last && ymd(last.ts) === '2026-12-25' && new RealDate(last.ts + 8 * H).getUTCHours() < 5 && r.bars.some((b) => ymd(b.ts) === '2026-12-24' && new RealDate(b.ts + 8 * H).getUTCHours() === 15), show(r));
  }
  // ── 首頁台指期：休市日白天也看夜盤收盤
  at('2026-12-25 11:00');
  r = await worker('/api/txf-live');
  check('休市日白天：首頁台指期是夜盤收盤價', r.session === 'night' && r.price === baseOf('2026-12-24') + 101, r);
  at('2026-12-24 11:00');
  S.mis = (url) => { const j = mis('2026-12-24')(url); (j.RtData.QuoteList || []).forEach((q) => { q.CTime = '105959'; }); return j; };
  r = await worker('/api/txf-live');
  check('交易日白天：照舊看日盤', r.session === 'day', r);
  globalThis.Date = RealDate;

  // ── 網頁這邊：各個時段的判斷
  const page = fs.readFileSync(path.join(root, 'build', 'client_body.html'), 'utf8').split('__TW_HOLIDAYS__').join(JSON.stringify(HOL));
  const fn = (name) => { const i = page.indexOf('function ' + name + '('); if (i < 0) throw new Error('找不到 ' + name); let d = 0, k = page.indexOf('{', page.indexOf(')', i)); for (let j = k; j < page.length; j++){ if (page[j] === '{') d += 1; else if (page[j] === '}' && !(d -= 1)) return page.slice(i, j + 1); } };
  const box = { Date: FakeDate, Math, Number, String, Set, STK: { i: { date: '2026-12-24', fl: {} }, a: { dayUsed: '2026-12-24', chips: { date: '2026-12-24' }, fl: { date: '2026-12-24' } } }, mainForceRankingInfo: { tradeDate: '2026-12-24' }, BMF: { data: { date: '2026-12-24' } } };
  vm.createContext(box);
  vm.runInContext(page.match(/const TW_HOLIDAYS = [^\n]+/)[0] + '\n' + ['twTradingDay', 'twLiveSession', 'marketPollActive', 'twMarketLiveNow', 'txfSessionLiveNow', 'txfSessionLive', 'txfMrlSessions', 'tdSettleTs'].map(fn).join('\n')
    + "\nthis.all = () => ({ live: twLiveSession(), poll: marketPollActive(), tw: twMarketLiveNow(), fut: txfSessionLiveNow(), fut2: txfSessionLive(), mrl: txfMrlSessions(), settle: tdSettleTs() });", box);
  const see = (w) => { at(w); return box.all(); };
  const hol = see('2026-12-25 10:00'), wed = see('2026-12-24 10:00'), nite = see('2026-12-25 02:00'), hnite = see('2026-12-25 20:00'), sat = see('2026-12-26 02:00'), mon = see('2026-12-28 10:00');
  check('網頁 休市日 10:00：不算盤中、不用盤中的速度問', !hol.live && !hol.poll && !hol.tw && !hol.fut && !hol.fut2 && !hol.mrl.day, hol);
  check('網頁 交易日 10:00：照舊', wed.live && wed.poll && wed.tw && wed.fut && wed.fut2 && wed.mrl.day && mon.live && mon.fut, { wed, mon });
  check('網頁 放假前一晚的夜盤（12/25 02:00）算開著；休市日晚上、隔天凌晨不算', nite.fut && nite.fut2 && nite.mrl.night && !hnite.fut && !hnite.fut2 && !hnite.mrl.night && !sat.fut && !sat.fut2 && !sat.mrl.night, { nite, hnite, sat });
  check('網頁 休市日下午：最近一次收盤是 12/24 14:30', see('2026-12-25 16:00').settle === RealDate.parse('2026-12-24T14:30:00+08:00') && see('2026-12-24 16:00').settle === RealDate.parse('2026-12-24T14:30:00+08:00'));
  const want = page.match(/const want = \(afterMin\) => \{[^\n]+/);
  const wantAt = (w, m) => { at(w); return vm.runInContext('(() => { const nowTw = new Date(Date.now() + 8 * 3600e3), mins = nowTw.getUTCHours() * 60 + nowTw.getUTCMinutes(); ' + (want ? want[0] : '') + ' return want(' + m + '); })()', box); };
  check('「已更新／未更新」要的那天：休市日、週末、週一早上都是 12/24；週一 17:00 以後才是 12/28', want && ['2026-12-25 18:00', '2026-12-26 12:00', '2026-12-27 12:00', '2026-12-28 08:00', '2026-12-24 18:00'].every((w) => wantAt(w, 1020) === '2026-12-24') && wantAt('2026-12-28 17:30', 1020) === '2026-12-28' && wantAt('2026-12-24 12:00', 1020) === '2026-12-23');
  vm.runInContext("TW_HOLIDAYS.add('2026-12-28')", box);
  check('臨時休市（颱風假）加進去以後當天就不算開盤', !see('2026-12-28 10:00').live && !see('2026-12-28 10:00').fut);
  // 首頁均20 轉彎(200)：休市日問上一個交易日那份、寫「當天」；盤中提醒休市日不跑
  const m2 = { Date: FakeDate, Math, Number, String, Map, lastData: null, asked: [], M200: { dir: 'down', hold: '' }, twLiveSession: () => false, homeRankRows: () => null, m200HoldOk: () => true, getStockQuote: () => null, holderPctOf: () => null, holderTagHtml: () => '', dtWarnHtml: () => '', botRvTag: () => '', wlEsc: String, botLine: (x) => x, CHART_WINDOW_MODE: false, alertsEnabled: true, ALERT_SUB: { m200: true }, document: { body: { classList: { contains: () => false } } }, botWindowMode: () => false, sgtWindowMode: () => false };
  m2.botFetchCache = (k, u) => { m2.asked.push(u); return { status: 'ok', signals: [] }; };
  vm.createContext(m2); vm.runInContext(['twTodayStr', 'm200Events', 'ma200BotHtml', 'mclSessionLive', 'm200SigTick'].map(fn).join('\n') + '\nthis.html = () => ma200BotHtml((a, b, c) => a + b + c); this.tick = () => m200SigTick();', m2);
  at('2026-12-28 09:30'); m2.lastData = { heldClose: { session: '2026-12-24', today: '2026-12-28', closed: true }, quoteDate: '2026-12-24' };
  const h2 = m2.html(), q2 = m2.asked.splice(0); m2.tick(); const q3 = m2.asked.splice(0); m2.lastData = { heldClose: null, quoteDate: '2026-12-28' }; const h4 = m2.html(), q4 = m2.asked.splice(0);
  check('首頁均20 轉彎(200)：休市日列上一個交易日的、寫「當天」，盤中提醒不跑；交易日照舊問今天', q2.length === 2 && q2.every((u) => u.includes('trade_date=2026-12-24')) && /當天轉下彎過/.test(h2) && !/今天/.test(h2) && q3.length === 0 && q4.every((u) => u.includes('trade_date=2026-12-28')) && /今天轉下彎過/.test(h4), { q2, q3, q4, h2: h2.slice(0, 300) });
  const bad = results.filter((x) => !x).length;
  console.log(bad ? bad + ' 項沒過' : '全部通過（' + results.length + ' 項）');
  process.exit(bad ? 1 : 0);
})().catch((e) => { globalThis.Date = RealDate; console.log('FAIL  檢查本身出錯', e); process.exit(1); });
