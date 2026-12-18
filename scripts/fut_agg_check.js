// 期貨 10／30／60 分K 合併對齊檢查（2026-12-18 XQ 校正）。不開瀏覽器：從 build/client_body.html 把 aggregateChartBars 那一段抄出來在 Node 裡跑。
// 規則（台指期近月 12/17 的 XQ 60 分截圖，用量柱高度反推）：
//   日盤 08:45 起每 60 分一根（08:45／09:45／10:45／11:45／12:45，13:45 收盤撮合併進 12:45 那根）、夜盤 15:00 起整點（15:00…04:00 共 14 根）；
//   10／30 分同理從 08:45 起（沒有 XQ 截圖驗證）；5、15 分本來就對得齊、股票照舊（整點）、週／月不動。
// 跑法：node scripts/fut_agg_check.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'build', 'client_body.html'), 'utf8');
const a = src.indexOf('const FUT_DAY_OPEN_MIN');
const b = src.indexOf('function chartAggBars(');
if (a < 0 || b < 0 || b < a) { console.log('FAIL  找不到 aggregateChartBars 那一段'); process.exit(1); }
const m = src.match(/const TXF_LIKE_CODES = [^\n]+/);
const m2 = src.match(/function isTxfLike\(code\)\{[^\n]+/);
const ctx = {
  currentChart: { code: 'IDX_TXF' },
  sfCidOf: (c) => (typeof c === 'string' && /^IDX_[A-Z]{2}F$/.test(c) && c !== 'IDX_TXF' && c !== 'IDX_CDF' && c !== 'IDX_CCF' && c !== 'IDX_NYF' ? c.slice(4) : null),
  dailyBarDay: (x) => new Date((typeof x.ts === 'number' ? x.ts : Date.parse(x.ts)) + 8 * 3600e3).toISOString().slice(0, 10),
  Date, Math, Object, Array, Number, String,
};
vm.createContext(ctx);
vm.runInContext(m[0] + '\n' + m2[0] + '\n' + src.slice(a, b) + '\nthis.aggregateChartBars = aggregateChartBars; this.isTxfLike = isTxfLike;', ctx);
const agg = (raw, n, code) => ctx.aggregateChartBars(raw, n, code);

const results = [];
function check(name, ok, detail) {
  results.push(ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 600)));
}

// 5 分K：台北時間 dateStr hh:mm 起、n 根；量＝（根序＋1）
function bars5(dateStr, hh, mm, n, o0 = 100) {
  const t0 = Date.parse(dateStr + 'T00:00:00Z') - 8 * 3600e3 + (hh * 60 + mm) * 60e3;
  const out = [];
  for (let i = 0; i < n; i++) out.push({ ts: t0 + i * 300e3, open: o0 + i, high: o0 + i + 2, low: o0 + i - 1, close: o0 + i + 1, volume: i + 1 });
  return out;
}
const hhmm = (ts) => new Date(ts + 8 * 3600e3).toISOString().slice(11, 16);
const sum = (a_, f) => a_.reduce((s, x) => s + (x[f] || 0), 0);

// ── 台指期日盤：08:45～13:40 共 60 根 ＋ 13:45 那顆（收盤撮合）＝ 61 根
const day = bars5('2026-12-17', 8, 45, 61);
const d60 = agg(day, 60);
check('TXF 60 分 日盤＝5 根、起點 08:45／09:45／10:45／11:45／12:45', d60.map((x) => hhmm(x.ts)).join(',') === '08:45,09:45,10:45,11:45,12:45', d60.map((x) => hhmm(x.ts)));
check('TXF 60 分 日盤 每根 12 顆 5 分K（最後一根 13 顆＝含 13:45）', d60.slice(0, 4).every((x, i) => sum(day.slice(i * 12, i * 12 + 12), 'volume') === x.volume) && d60[4].volume === sum(day.slice(48), 'volume'), d60.map((x) => x.volume));
check('TXF 60 分 開＝第一顆開、收＝最後一顆收、高低取極值', d60[0].open === 100 && d60[0].close === day[11].close && d60[0].high === Math.max(...day.slice(0, 12).map((x) => x.high)) && d60[4].close === day[60].close, d60[4]);
check('TXF 60 分 沒有 08:45 的小棒（第一根要含 08:45～09:40 共 12 顆）', d60[0].volume === sum(day.slice(0, 12), 'volume'));

// ── 台指期夜盤：15:00 起到隔天 04:55（跨午夜）共 14 小時＝168 根
const night = bars5('2026-12-17', 15, 0, 168);
const n60 = agg(night, 60);
check('TXF 60 分 夜盤＝14 根、15:00…23:00、00:00…04:00（整點，沒動）', n60.length === 14 && hhmm(n60[0].ts) === '15:00' && hhmm(n60[8].ts) === '23:00' && hhmm(n60[9].ts) === '00:00' && hhmm(n60[13].ts) === '04:00', n60.map((x) => hhmm(x.ts)));
check('TXF 60 分 夜盤每根 12 顆、量守恆', n60.every((x, i) => x.volume === sum(night.slice(i * 12, i * 12 + 12), 'volume')));

// ── 日夜接在一起：一個交易日 19 根（5＋14）
const both = day.concat(bars5('2026-12-17', 15, 0, 168, 300));
check('TXF 60 分 日＋夜＝19 根、總量守恆', agg(both, 60).length === 19 && sum(agg(both, 60), 'volume') === sum(both, 'volume'));

// ── 10／30 分（同一個規則）
const d30 = agg(day, 30), d10 = agg(day, 10);
check('TXF 30 分 日盤＝10 根、起點 08:45、09:15…13:15', d30.length === 10 && hhmm(d30[0].ts) === '08:45' && hhmm(d30[1].ts) === '09:15' && hhmm(d30[9].ts) === '13:15' && sum(d30, 'volume') === sum(day, 'volume'), d30.map((x) => hhmm(x.ts)));
check('TXF 10 分 日盤＝30 根、起點 08:45、08:55、09:05…13:35、量守恆', d10.length === 30 && hhmm(d10[0].ts) === '08:45' && hhmm(d10[1].ts) === '08:55' && hhmm(d10[29].ts) === '13:35' && sum(d10, 'volume') === sum(day, 'volume'), d10.map((x) => hhmm(x.ts)).slice(0, 4));
check('TXF 30 分 夜盤＝28 根、整點／半點（15:00、15:30…）', agg(night, 30).length === 28 && hhmm(agg(night, 30)[1].ts) === '15:30');

// ── 沒動的：15 分、5 分（agg=5 不會出現在這）、股票、週月
const d15 = agg(day, 15);
check('TXF 15 分 照舊（08:45 起每 15 分、原本就對齊）', hhmm(d15[0].ts) === '08:45' && hhmm(d15[1].ts) === '09:00' && d15.length === 21, d15.map((x) => hhmm(x.ts)).slice(0, 3));
const stock = bars5('2026-12-17', 9, 0, 54);   // 09:00～13:25
const s60 = agg(stock, 60, '2330');
check('股票 60 分 照舊：整點切（09:00／10:00／11:00／12:00／13:00）', s60.map((x) => hhmm(x.ts)).join(',') === '09:00,10:00,11:00,12:00,13:00', s60.map((x) => hhmm(x.ts)));
ctx.currentChart.code = '2330';
check('不給代號時看 currentChart.code（股票→整點）', agg(day, 60).map((x) => hhmm(x.ts))[1] === '09:00');
ctx.currentChart.code = 'IDX_CDF';
check('不給代號時看 currentChart.code（IDX_CDF 期貨→08:45 起算）', agg(day, 60).map((x) => hhmm(x.ts))[1] === '09:45');
check('股票期貨近月（IDX_PJF）也是日盤＋夜盤 → 08:45 起算', agg(day, 60, 'IDX_PJF').map((x) => hhmm(x.ts))[1] === '09:45');
const dly = [{ ts: Date.parse('2026-12-14T00:00:00Z'), open: 1, high: 2, low: 0, close: 1, volume: 1 }, { ts: Date.parse('2026-12-15T00:00:00Z'), open: 1, high: 3, low: 0, close: 2, volume: 2 }];
check('週線不受影響', agg(dly, 'W', 'IDX_TXF').length === 1 && agg(dly, 'W', 'IDX_TXF')[0].volume === 3);
check('agg 空／非陣列照舊回原樣', agg(day, null) === day && agg(null, 60) === null);

const fails = results.filter((x) => !x).length;
console.log(fails ? ('\nFAILED ' + fails + ' / ' + results.length) : ('\nALL OK ' + results.length));
process.exit(fails ? 1 : 0);
