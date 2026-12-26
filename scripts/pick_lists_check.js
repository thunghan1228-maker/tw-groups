// 「每日名單」面板的本機檢查（2026-12-04）。
// 不連線上：直接載入 src/index.js 那個 Worker，把首頁 HTML 用本機小伺服器開起來，/api/pick-lists 回假資料
// （正常、大盤在月線下、等指數、缺欄位、型別亂掉、惡意字串、後端壞掉），用 Playwright 實際點一輪。
// 跑法：node build/assemble.js && node scripts/pick_lists_check.js      （要有 Playwright＋Chromium；Claude 雲端環境內建）
// 要留截圖：SHOTS=/某個資料夾 node scripts/pick_lists_check.js
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OK = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'pick_lists_ok.json'), 'utf8'));
const SHOTS = process.env.SHOTS || '';
const clone = (o) => JSON.parse(JSON.stringify(o));
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700)));
}

// ---- 假資料 ----
const HOLDING = { code: '2330', name: '台積電', signal: '2026-12-01', entryDate: '2026-12-02', entry: 1000, last: 1035, ret: 3.12, days: 3, daysLeft: 2, target: 1100, stop: 900, stillOk: false };
function belowFixture(){   // 大盤在月線下：做空名單有兩檔、做多只有觀察名單、實盤還抱著一檔
  const d = clone(OK);
  d.final = true;
  d.market = { status: 'ok', date: '2026-12-04', close: 39800.12, ma20: 40584.64, above: false, gapPct: -1.93, streak: 3 };
  d.long.enabled = false;
  d.long.watch = d.long.picks;
  d.long.picks = [];
  d.long.holding = [HOLDING];
  d.short.enabled = true;
  d.short.picks = [
    { code: '2317', name: '鴻海', close: 201.5, pct: -3.36, rank: 1, why: { tenkan: 205.25, kijun: 207.5, dayPct: -3.36, difDays: 2, shortRatio: 12.3, group: '組裝代工' } },
    { code: '3008', name: '大立光', close: 2105, pct: -2.1, rank: 2, why: { tenkan: 2150, kijun: 2180.5, dayPct: -2.1, difDays: 1, shortRatio: null, group: null } },
  ];
  return d;
}
const PENDING = { status: 'pending', reason: '今天的名單還在等加權指數的收盤資料（通常 16:00 前後會有），到了才能判斷大盤燈號', indexDate: '2026-12-03', asOf: '2026-12-04',
  generatedAt: '2026-12-04T14:35:00', long: { holding: [HOLDING] }, live: clone(OK.live) };
const PENDING_BARE = { status: 'pending', reason: '還沒算好（收盤後跟選股模型一起算），晚點再看' };
const WRONG_TYPES = { status: 'ok', asOf: 20261204, final: 'yes', freezeAt: {}, market: null, backtest: 'x', long: 'x', short: [], live: 5, caveats: 'nope', examPeriod: null };
const WRONG_INNER = { status: 'ok', asOf: '2026-12-04', freezeAt: 'not a date', market: { status: 'ok', above: true, close: 'abc', ma20: null, gapPct: {}, streak: 'x' }, backtest: { from: 5, to: null, days: 'x' },
  long: { enabled: true, picks: {}, watch: 'x', holding: [null, 5, {}], stats: [], months: 'no', lastTrades: [null, {}, 'x'], rules: 'r', backtestRules: 3, entryTip: null, exam: 'x', skipped: 'many' },
  short: { enabled: false, picks: [null, 'x', {}, { code: 2317, name: null, why: 'x' }], stats: null, months: [null, {}, 7], exam: { byYear: 'x' } }, live: { since: {}, days: null, rows: [null, {}, 'x'], long: 'x', short: null } };
function hostileFixture(){   // 股名、族群名、說明文字裡塞 HTML：要當成字顯示，不能變成真的標籤
  const d = clone(OK);
  d.long.picks[0].code = '<img src=x onerror="window.__xss=1">';
  d.long.picks[0].name = '<script>window.__xss=2</script>';
  d.long.picks[0].why.group = '"><img src=x onerror="window.__xss=3">';
  d.long.rules = ['<b onmouseover="window.__xss=4">rule</b>'];
  d.caveats = ['<svg onload="window.__xss=5"></svg>caveat'];
  d.live.rows[0].name = '<img src=x onerror="window.__xss=6">';
  d.long.lastTrades[0].name = '<img src=x onerror="window.__xss=7">';
  d.long.months[0].ym = '<img src=x onerror="window.__xss=8">';
  d.examPeriod = '<img src=x onerror="window.__xss=9">';
  return d;
}
// 2026-12-04 使用者：注意股、處置股要在名單上標出來；做空名單要標能不能現股當沖。後端在回應的時候把標示放在 flags。
const WARN_TEXT = '到 12/04 已經連續 2 個交易日被列注意（第一款）；12/07 再被列一次第一款注意，12/08 起就會被處置';
const MET_TEXT = '到 12/04 已經連續 3 個交易日被列注意（第一款），達到處置標準；處置公告還沒進來，12/07 起很可能開始處置';
function flagFixture(){   // 月線下那一份＋標示：做空兩檔（注意＋可當沖、處置中）、觀察名單一檔快被處置、還抱著的一檔已公告要處置
  const d = belowFixture();
  d.final = false;
  d.flags = { status: 'ok', tradeDay: '2026-12-07', notice: { TSE: '2026-12-04', OTC: '2026-12-04' }, stocks: {
    2317: { attention: { date: '2026-12-04', clauses: [1], info: '最近六個營業日累積收盤價漲幅達35.35%﹝第一款﹞' }, dayTrade: { value: 'yes', why: null, infoDate: '2026-12-04' } },
    3008: { disposition: { start: '2026-12-04', end: '2026-12-10', release: '2026-12-11', minutes: 5, active: true }, dayTrade: { value: 'no', why: 'disposition', infoDate: '2026-12-04' } },
    6148: { attention: { date: '2026-12-04', clauses: [1, 4], info: '累積漲幅' }, warn: { text: WARN_TEXT } },
    2330: { disposition: { start: '2026-12-09', end: '2026-12-22', release: '2026-12-23', minutes: 20, active: false } },
  } };
  return d;
}
function dayTradeFixture(){   // 做空名單五檔，能不能現股當沖各一種：只能先買後賣、不能、還不知道、處置剛結束、處置中但券商那份還寫可以
  const d = flagFixture();
  const row = (code, name, rank) => ({ code, name, close: 100, pct: -1.5, rank, why: { tenkan: 101, kijun: 102, dayPct: -1.5, difDays: 1, shortRatio: 5, group: null } });
  d.short.picks = [row('1101', '台泥', 1), row('1102', '亞泥', 2), row('1103', '嘉泥', 3), row('1104', '環泥', 4), row('1108', '幸福', 5)];
  d.flags.stocks = { 1101: { dayTrade: { value: 'onlybuy', why: null, infoDate: '2026-12-04' } }, 1102: { dayTrade: { value: 'no', why: null, infoDate: '2026-12-05' } },
    1103: { dayTrade: { value: null, why: null, infoDate: null } }, 1104: { dayTrade: { value: null, why: 'released', infoDate: '2026-12-04' } },
    1108: { disposition: { start: '2026-12-01', end: '2026-12-14', release: '2026-12-15', minutes: 20, active: true }, warn: { text: '到 12/04 最近 9 個交易日被列注意 5 次；12/07 再被列一次注意（第一～八款），處置就會延長' },
      dayTrade: { value: 'yes', why: null, infoDate: '2026-12-01' } } };
  return d;
}
// 2026-12-05 獨立複查：「可當沖」要有把握才能寫；已經達到處置標準、處置公告還沒進來的要標出來
function cautionFixture(){   // 做空名單七檔：達處置標準（公告還沒進來）、券商資料太舊、券商資料沒日期、暫停交易、停券、券商說處置中但公告沒有、處置中又達標準
  const d = dayTradeFixture();
  const row = (code, name, rank) => ({ code, name, close: 100, pct: -1.5, rank, why: { tenkan: 101, kijun: 102, dayPct: -1.5, difDays: 1, shortRatio: 5, group: null } });
  d.short.picks.push(row('1109', '信大', 6), row('1110', '東泥', 7));
  d.flags.stocks = {
    1101: { attention: { date: '2026-12-04', clauses: [1], info: '累積漲幅' }, warn: { text: MET_TEXT, met: true, from: '2026-12-07' }, dayTrade: { value: null, why: 'pending', infoDate: '2026-12-04' } },
    1102: { dayTrade: { value: null, why: 'stale', infoDate: '2026-12-03', broker: 'yes' } },
    1103: { dayTrade: { value: null, why: 'undated', infoDate: null } },
    1104: { dayTrade: { value: 'no', why: 'suspended', infoDate: '2026-12-04' } },
    1108: { dayTrade: { value: 'onlybuy', why: 'shortSuspended', infoDate: '2026-12-04' } },
    1109: { dayTrade: { value: null, why: 'brokerDisposition', infoDate: '2026-12-04' } },
    1110: { disposition: { start: '2026-12-01', end: '2026-12-14', release: '2026-12-15', minutes: 20, active: true },
      warn: { text: '到 12/04 已經連續 3 個交易日被列注意（第一款），又達到處置標準；處置公告還沒進來，處置很可能延長', met: true, from: '2026-12-07' }, dayTrade: { value: 'no', why: 'disposition', infoDate: '2026-12-04' } },
  };
  return d;
}
// 2026-12-05 使用者：做空名單裡「不能當沖／處置中」的直接拿掉。後端拿掉、放在 short.removed（原本的名次、原因）
function removedFixture(all){   // 做空名單原本三檔：鴻海照列；大立光（處置中）、幸福（停券）被拿掉。all＝三檔都被拿掉
  const d = flagFixture();
  d.short.picks = all ? [] : [d.short.picks[0]];
  d.short.removed = [{ code: '3008', name: '大立光', rank: 2, reason: 'disposition' }, { code: '1108', name: '幸福', rank: 3, reason: 'shortSuspended' }];
  d.flags.stocks[1108] = { dayTrade: { value: 'onlybuy', why: 'shortSuspended', infoDate: '2026-12-04' } };
  if (all){ d.short.removed.unshift({ code: '2317', name: '鴻海', rank: 1, reason: 'no' }); d.flags.stocks[2317].dayTrade = { value: 'no', why: null, infoDate: '2026-12-04' }; }
  d.live.rows.unshift({ signal: '2026-12-04', side: 'short', code: '3008', name: '大立光', rank: 2, status: 'skipped', reason: 'noDayTrade', entryDate: '2026-12-07', entry: null, exitDate: null, exit: null, ret: null, days: null });
  return d;
}
function oldBackendFixture(){   // 後端還是舊版（沒有幫忙把關）：券商資料比名單舊、或沒有日期，網頁自己也不能寫成確定的答案
  const d = dayTradeFixture();
  d.flags.stocks = { 1101: { dayTrade: { value: 'yes', why: null, infoDate: '2026-12-03' } }, 1102: { dayTrade: { value: 'yes', why: null, infoDate: null } },
    1103: { dayTrade: { value: 'no', why: null, infoDate: '2026-12-03' } }, 1104: { dayTrade: { value: 'onlybuy', why: null } }, 1108: { dayTrade: { value: 'yes', why: null, infoDate: '2026-12-04' } } };
  return d;
}
function hostileFlags(){   // 標示裡塞 HTML：官方說明、提醒文字、日期、分鐘數都要當成字
  const d = flagFixture();
  d.flags.tradeDay = '<img src=x onerror="window.__xss=20">';
  d.flags.notice = { TSE: '<img src=x onerror="window.__xss=21">', OTC: '2026-12-04"><img src=x onerror="window.__xss=22">' };
  d.flags.stocks[2317].attention.info = '"><img src=x onerror="window.__xss=23">';
  d.flags.stocks[2317].dayTrade.infoDate = '2026-12-04<img src=x onerror="window.__xss=24">';
  d.flags.stocks[3008].disposition.minutes = '<img src=x onerror="window.__xss=25">';
  d.flags.stocks[3008].disposition.start = '<img src=x onerror="window.__xss=26">';
  d.flags.stocks[6148].warn.text = '<img src=x onerror="window.__xss=27">快被處置的說明';
  return d;
}
// 2026-12-05 使用者：要加 13:10 的尾盤預告名單。後端在回應的時候把預告接在名單上：
//   preview＝{state:'ahead', …整份預告}（那天的正式名單還沒出來）或 {state:'settled', …跟正式名單的對照}（正式名單出來了）；
//   previewNotice＝{state:'waiting'|'computing'|'missing', date, at, reason?}（今天的預告還沒有的時候，現在是哪一種情況）。
const PV_CLOCK = '2026-12-07T13:12:00+08:00';   // 12/07（一）13:12：畫面上的正式名單還是 12/04（五）的
const pvLong = (code, name, rank, close, pct) => ({ code, name, close, pct, rank, why: { group: 'IC 設計', groupRank: 2, gain20: 12.5, volRatio: 0.55, quietDays: 2, kijun: 1380, tenkan: 1402.5, aboveTenkan: true } });
const pvShort = (code, name, rank, close, pct) => ({ code, name, close, pct, rank, why: { tenkan: 205.25, kijun: 207.5, dayPct: pct, difDays: 2, shortRatio: 12.3, group: '組裝代工' } });
function previewAhead(over){   // 12/07 13:11 算出來的預告：大盤在月線上、離月線不近，做多兩檔（第二檔是注意股）
  return Object.assign({ state: 'ahead', status: 'ok', date: '2026-12-07', at: '13:11', computedAt: '2026-12-07T13:11:02+08:00', quotes: 1734, skipped: { noQuote: 9, halted: 2, refJump: 1 }, volumeScale: 1.2,
    market: { status: 'ok', date: '2026-12-07', close: 41100.5, ma20: 40610.2, above: true, gapPct: 1.21, streak: 6, near: false },
    long: { enabled: true, picks: [pvLong('2454', '聯發科', 1, 1415, 0.71), pvLong('3034', '聯詠', 2, 528, -0.38)], watch: [] },
    short: { enabled: false, picks: [], alt: [] },
    flags: { status: 'ok', tradeDay: '2026-12-08', notice: { TSE: '2026-12-04', OTC: '2026-12-04' }, stocks: { 3034: { attention: { date: '2026-12-04', clauses: [1], info: '累積漲幅' } } } } }, over || {});
}
function aheadFixture(over){ const d = clone(OK); d.final = true; d.preview = previewAhead(over); return d; }
function nearAboveFixture(alt){   // 月線上、離月線只差 0.53%：收盤可能翻到線下，做空的候選先列（一檔券商資料是今天的、一檔還停在上週五）
  return aheadFixture({ market: { status: 'ok', date: '2026-12-07', close: 40825.4, ma20: 40610.2, above: true, gapPct: 0.53, streak: 6, near: true },
    short: { enabled: false, picks: [], alt: alt === undefined ? [pvShort('2317', '鴻海', 1, 201.5, -3.36), pvShort('3008', '大立光', 2, 2105, -2.1)] : alt },
    flags: { status: 'ok', tradeDay: '2026-12-08', notice: { TSE: '2026-12-04', OTC: '2026-12-04' }, stocks: {
      2317: { dayTrade: { value: 'yes', why: null, infoDate: '2026-12-07' } }, 3008: { dayTrade: { value: null, why: 'stale', infoDate: '2026-12-04', broker: 'yes' } } } } });
}
function belowPreviewFixture(near){   // 月線下：做空預告兩檔、做多只有觀察一檔
  return aheadFixture({ market: { status: 'ok', date: '2026-12-07', close: near ? 40500.1 : 39800.12, ma20: 40610.2, above: false, gapPct: near ? -0.27 : -1.99, streak: 1, near: !!near },
    long: { enabled: false, picks: [], watch: [pvLong('2454', '聯發科', 1, 1415, 0.71)] },
    short: { enabled: true, picks: [pvShort('2317', '鴻海', 1, 201.5, -3.36), pvShort('3008', '大立光', 2, 2105, -2.1)], alt: [] },
    flags: { status: 'ok', tradeDay: '2026-12-08', notice: { TSE: '2026-12-04', OTC: '2026-12-04' }, stocks: {
      2317: { dayTrade: { value: 'yes', why: null, infoDate: '2026-12-07' } }, 3008: { disposition: { start: '2026-12-04', end: '2026-12-10', release: '2026-12-11', minutes: 5, active: true }, dayTrade: { value: 'no', why: 'disposition', infoDate: '2026-12-07' } } } } });
}
const brief = (code, name) => ({ code, name });
function settledFixture(over){   // 12/04 的正式名單出來了：預告做多兩檔，一檔（驊宏資）也在正式名單上、一檔（聯發科）後來沒選到
  const d = clone(OK);
  d.preview = Object.assign({ state: 'settled', date: '2026-12-04', at: '13:10', marketSame: true,
    long: { previewed: [brief('6148', '驊宏資'), brief('2454', '聯發科')], kept: [brief('6148', '驊宏資')], dropped: [brief('2454', '聯發科')], added: [] },
    short: { previewed: [], kept: [], dropped: [], added: [] } }, over || {});
  return d;
}
function noticeFixture(state, reason){ const d = clone(OK); d.final = true; d.previewNotice = { state, date: '2026-12-07', at: '13:10' }; if (reason !== undefined) d.previewNotice.reason = reason; return d; }
function hostilePreview(){   // 預告裡塞 HTML：股名、族群、時間、日期、原因都要當成字
  const d = nearAboveFixture();
  const P = d.preview;
  P.at = '<img src=x onerror="window.__xss=30">';
  P.long.picks[0].code = '<img src=x onerror="window.__xss=31">';
  P.long.picks[0].name = '<script>window.__xss=32</script>';
  P.long.picks[1].why.group = '"><img src=x onerror="window.__xss=33">';
  P.short.alt[0].name = '<img src=x onerror="window.__xss=34">';
  P.short.alt[0].why.group = '<svg onload="window.__xss=35"></svg>';
  P.volumeScale = '<img src=x onerror="window.__xss=36">';
  P.quotes = '<img src=x onerror="window.__xss=37">';
  P.flags.notice = { TSE: '<img src=x onerror="window.__xss=38">', OTC: '2026-12-04' };
  d.previewNotice = { state: 'missing', date: '<img src=x onerror="window.__xss=39">', at: '<img src=x onerror="window.__xss=40">', reason: '<img src=x onerror="window.__xss=41">報價不夠' };
  return d;
}
function hostileSettled(){
  const d = settledFixture();
  d.preview.date = '<img src=x onerror="window.__xss=42">';
  d.preview.at = '<img src=x onerror="window.__xss=43">';
  d.preview.long.kept[0].name = '<img src=x onerror="window.__xss=44">';
  d.preview.long.dropped[0].name = '<script>window.__xss=45</script>';
  d.previewNotice = { state: 'waiting', date: '2026-12-07', at: '<img src=x onerror="window.__xss=46">' };
  return d;
}
const BAD_PREVIEWS = [   // 預告那一塊缺欄位、型別亂掉：名單照樣要畫得出來，畫面上不能有 undefined／NaN
  { preview: 'x', previewNotice: 'x' }, { preview: 5, previewNotice: 5 }, { preview: [], previewNotice: [] }, { preview: null, previewNotice: null },
  { preview: { state: 'ahead' }, previewNotice: {} }, { preview: { state: 'weird' }, previewNotice: { state: 'weird' } },
  { preview: { state: 'ahead', status: 'ok', date: 5, at: 7, market: 'x', long: 'x', short: null, flags: 'x', skipped: 'x', quotes: 'x', volumeScale: {} }, previewNotice: { state: 'missing', reason: {}, date: 5, at: null } },
  { preview: { state: 'ahead', status: 'ok', date: '2026-12-07', at: '13:11', market: { above: true, near: 'x', close: 'x', ma20: null, gapPct: {} }, long: { picks: [null, 5, {}, { code: 2454 }], watch: 'x' }, short: { picks: {}, alt: [null, 'x'], ratioChecked: 'x' },
    flags: { status: 'ok', stocks: 'x', notice: 5 }, skipped: { noQuote: 'x', halted: null }, quotes: null, volumeScale: 'x' }, previewNotice: { state: 'computing', date: null } },
  { preview: { state: 'ahead', status: 'ok', date: '2026-12-07', at: '13:11', market: { above: false, near: true }, long: {}, short: { ratioChecked: false } }, previewNotice: { state: 'waiting' } },
  { preview: { state: 'ahead', status: 'ok', date: '2026-12-07', at: '13:11', market: { above: false }, long: {}, short: { picks: [{ code: '2317', name: '鴻海', why: {} }], ratioChecked: 0 } } },
  { preview: { state: 'settled' }, previewNotice: { state: 'missing' } },
  { preview: { state: 'settled', date: 5, at: {}, marketSame: 'x', long: 'x', short: 5 } },
  { preview: { state: 'settled', date: '2026-12-04', at: '13:10', marketSame: false, long: { previewed: [null, 5, {}, { code: 5 }], kept: 'x', dropped: [{ code: '1', name: null }], added: {} }, short: { previewed: 'x' } } },
];
const BAD_FLAGS = [   // 標示那一塊缺欄位、型別亂掉：名單照樣要畫得出來
  'x', 5, [], null, { status: 'ok' }, { status: 'ok', stocks: 'x', notice: 7, tradeDay: 9 }, { status: 'ok', stocks: [], notice: [] },
  { status: 'ok', tradeDay: '2026-12-07', notice: { TSE: 20261204, OTC: null }, stocks: { 2317: 5, 3008: 'x', 6148: null, 2330: [] } },
  { status: 'ok', tradeDay: '2026-12-07', notice: {}, stocks: { 2317: { attention: 'x', warn: 5, disposition: [], dayTrade: 'yes' }, 3008: { attention: { date: 5 }, warn: { text: {} }, disposition: { end: 5, active: 'x' }, dayTrade: { value: 7, why: [], infoDate: {} } },
    6148: { disposition: { start: null, end: '2026-12-10', release: 9, minutes: 'x' } }, 2330: { dayTrade: { value: 'weird' } } } },
];
const json = (o) => ({ status: 200, type: 'application/json; charset=UTF-8', body: JSON.stringify(o) });

// ---- 本機小伺服器 ----
const api = { current: json(OK), hits: 0 };
let pageHtml = '';
let base = '';
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(pageHtml); return; }
    if (u.pathname === '/api/pick-lists'){ api.hits += 1; res.writeHead(api.current.status, { 'content-type': api.current.type }); res.end(api.current.body); return; }
    if (u.pathname.startsWith('/api/')){ res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end('{}'); return; }
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; resolve(server); }));
}

// ---- 共用 ----
const CLOCK = '2026-12-04T17:00:00+08:00';   // 假裝現在是 12/04（五）收盤後：定案時間（12/07 08:30）還沒到
async function openPage(browser, opts){
  api.current = opts.fixture; api.hits = 0;
  const context = await browser.newContext({ viewport: opts.viewport, deviceScaleFactor: 1, hasTouch: !!opts.touch, isMobile: !!opts.touch, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 500)));
  page.on('dialog', (dlg) => { errors.push('dialog: ' + dlg.message()); dlg.dismiss().catch(() => {}); });
  await page.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
  await page.clock.setFixedTime(new Date(opts.clock || CLOCK));
  await page.goto(base + '/' + (opts.query || ''), { waitUntil: 'domcontentloaded' });
  try { await page.waitForFunction(() => typeof openModelsPanel === 'function' && !!document.getElementById('toolbarBottom'), null, { timeout: 15000 }); }
  catch (_){ throw new Error('網頁沒有跑起來' + (errors.length ? '：' + errors[0] : '')); }
  await page.waitForTimeout(700);
  return { context, page, errors };
}
async function waitPanel(page){   // 面板畫出資料（不是「讀取中」）
  await page.waitForFunction(() => { const w = document.querySelector('#picksBody [data-pkl-state]'); return !!w && w.dataset.pklState !== 'loading' && !document.getElementById('picksModal').hidden; }, null, { timeout: 6000 });
}
async function openPanel(page){ await page.evaluate(() => openPicksPanel()); await waitPanel(page); }
const bodyText = (page) => page.evaluate(() => document.getElementById('picksBody').innerText);
const activeTab = (page) => page.evaluate(() => { const b = document.querySelector('#picksBody [data-pkl-tab].on'); return b ? b.dataset.pklTab : null; });
const panelState = (page) => page.evaluate(() => { const w = document.querySelector('#picksBody [data-pkl-state]'); return w ? w.dataset.pklState : null; });
const modalHidden = (page) => page.evaluate(() => { const m = document.getElementById('picksModal'); return !m || m.hidden; });
const noSideScroll = (page) => page.evaluate(() => { const el = document.getElementById('picksInner'); return { ok: el.scrollWidth <= el.clientWidth + 1, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }; });
const tbOff = (page) => page.evaluate(() => {   // 桌機下方工具列：有幾排、哪幾顆超出畫面右邊（要橫向捲才看得到）
  const rs = [...document.querySelectorAll('#toolbarBottom .tb-btn')].map((b) => ({ label: b.dataset.label, r: b.getBoundingClientRect() }));
  return { n: rs.length, rows: new Set(rs.map((x) => Math.round(x.r.top))).size, off: rs.filter((x) => x.r.right > window.innerWidth + 0.5).map((x) => x.label) };
});
async function shot(page, name){ if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } }
const ONLY = process.env.ONLY || '';   // 只跑名字裡有這幾個字的情境（開發時省時間；部署前要整套跑，不要設）
async function scenario(name, fn){
  if (ONLY && !name.includes(ONLY)) return;
  try { await fn(); }
  catch (err){ check(name + '（整段跑不完）', false, String((err && err.message) || err).split('\n')[0]); }
}

async function main(){
  // ---- Worker 路由 ----
  const mod = await import(path.join(ROOT, 'src', 'index.js'));
  const ctx = { waitUntil(){}, passThroughOnException(){} };
  const realFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (u) => { calls.push(String((u && u.url) || u)); return new Response(JSON.stringify({ status: 'ok', probe: 1 }), { status: 200 }); };
  const routed = await mod.default.fetch(new Request('http://localhost/api/pick-lists'), {}, ctx);
  const routedText = await routed.text();
  check('Worker：/api/pick-lists 轉給後端 /api/hub/pick-lists', calls.length === 1 && /\/api\/hub\/pick-lists$/.test(calls[0]) && routedText === '{"status":"ok","probe":1}' && /json/.test(routed.headers.get('content-type') || ''),
    { calls, body: routedText.slice(0, 60) });
  globalThis.fetch = async () => new Response('boom', { status: 502 });
  const failed = await mod.default.fetch(new Request('http://localhost/api/pick-lists'), {}, ctx);
  check('Worker：後端回錯誤時照樣回錯誤碼、不讓瀏覽器快取', failed.status === 502 && failed.headers.get('cache-control') === 'no-store', { status: failed.status, cc: failed.headers.get('cache-control') });
  // 2026-12-05：13:10 的尾盤預告一算好就要看得到。平常 /api/pick-lists 在 Cloudflare 和瀏覽器各快取 2 分鐘，
  // 13:09～13:31 這一段縮成 20 秒（其他時間照舊，後端不會多被問）。
  globalThis.fetch = async () => new Response('{"status":"ok"}', { status: 200 });
  const realNow = Date.now;
  const ccAt = async (iso) => { Date.now = () => new Date(iso).getTime(); try { return (await mod.default.fetch(new Request('http://localhost/api/pick-lists'), {}, ctx)).headers.get('cache-control'); } finally { Date.now = realNow; } };
  const cc = { before: await ccAt('2026-12-07T13:08:59+08:00'), start: await ccAt('2026-12-07T13:09:00+08:00'), mid: await ccAt('2026-12-07T13:12:00+08:00'), end: await ccAt('2026-12-07T13:30:59+08:00'),
    after: await ccAt('2026-12-07T13:31:00+08:00'), evening: await ccAt('2026-12-07T18:00:00+08:00') };
  check('Worker：/api/pick-lists 平常快取 2 分鐘，13:09～13:31（尾盤預告出來那一段）縮成 20 秒',
    cc.before === 'public, max-age=120' && cc.start === 'public, max-age=20' && cc.mid === 'public, max-age=20' && cc.end === 'public, max-age=20' && cc.after === 'public, max-age=120' && cc.evening === 'public, max-age=120', cc);
  globalThis.fetch = realFetch;
  pageHtml = await require('./page_syntax_check.js').renderHome();   // 一整頁（程式放回網頁裡；Worker 現在把它另外當 /app.<版本>.js 送）

  // ---- 網頁裡每一段程式都要能解析 ----
  // node --check src/index.js 只看得到 Worker 那一層；網頁的程式是包在字串裡的，同名變數宣告兩次這種錯要到瀏覽器才會爆（整頁空白）。
  // 2026-12-04 獨立複查：這一項原本只有手動跑這支檢查才會做，推上 main 自動部署時沒有人擋 →
  // 抽成 scripts/page_syntax_check.js（不用瀏覽器、不用裝東西），部署流程每次都跑；這裡用同一支，順便檢查它真的會擋。
  let syntax = null;
  try { syntax = require('./page_syntax_check.js'); }
  catch (err){ check('部署前的網頁語法檢查（scripts/page_syntax_check.js）載得進來', false, String(err && err.message).split('\n')[0]); }
  if (syntax){
    const found = syntax.inlineScriptErrors(pageHtml);
    check('網頁裡的程式語法正確（' + found.count + ' 段 script 都能解析）', found.count > 0 && found.errors.length === 0, found.errors);
    const dup = syntax.inlineScriptErrors('<html><script>const a = 1;</script><script type="application/json">{not js}</script><script>const b = 1; const b = 2;</script></html>');
    check('語法檢查：抓得到「同名 const 宣告兩次」這種整頁會壞掉的錯，並說出是第幾段', dup.count === 2 && dup.errors.length === 1 && /第 2 段/.test(dup.errors[0]), dup);
    // 部署流程看的是結束代碼，所以真的當成指令跑一次
    const run = (args) => spawnSync(process.execPath, [path.join(__dirname, 'page_syntax_check.js'), ...args], { encoding: 'utf8' });
    const good = run([]);
    check('部署前檢查：現在這份網頁會過（結束代碼 0）', good.status === 0 && /通過/.test(good.stdout), { status: good.status, out: (good.stdout + good.stderr).slice(-300) });
    const tmp = path.join(os.tmpdir(), 'pkl-bad-' + process.pid + '.html');
    fs.writeFileSync(tmp, '<html><script>const b = 1; const b = 2;</script></html>');
    const bad = run([tmp]);
    fs.unlinkSync(tmp);
    check('部署前檢查：網頁程式有語法錯就擋下來（結束代碼 1，並說出是哪一段）', bad.status === 1 && /第 1 段/.test(bad.stdout + bad.stderr), { status: bad.status, out: (bad.stdout + bad.stderr).slice(-300) });
    fs.writeFileSync(tmp, '<html><body>沒有程式</body></html>');
    const empty = run([tmp]);
    fs.unlinkSync(tmp);
    check('部署前檢查：整頁一段程式都沒有（打包壞掉）也擋下來', empty.status === 1, { status: empty.status, out: (empty.stdout + empty.stderr).slice(-300) });
  }
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8');
  const iGate = wf.indexOf('run: node scripts/page_syntax_check.js'), iShip = wf.indexOf('wrangler@4 deploy');
  check('部署流程（deploy.yml）：先跑網頁語法檢查，過了才部署', iGate > 0 && iShip > iGate, { iGate, iShip });

  const server = await startServer();
  const browser = await chromium.launch();
  try {
    // ---- 桌機、正常資料 ----
    await scenario('桌機正常資料', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(OK) });
      const labels = await page.evaluate(() => [...document.querySelectorAll('#toolbarBottom .tb-btn')].map((b) => b.dataset.label));
      check('桌機：工具列 21 顆，第一顆是「每日名單」', labels.length === 21 && labels[0] === '每日名單', labels);
      const tb1440 = await tbOff(page);
      check('桌機 1440px：工具列還是一排，要往右捲才看得到的跟加「每日名單」之前一樣是 2 顆', tb1440.rows === 1 && tb1440.off.length === 2, tb1440);
      await page.evaluate(() => { window.__chart = null; window.openStockChart = (c, n) => { window.__chart = [c, n]; }; });
      await page.click('#toolbarBottom .tb-btn[data-label="每日名單"]', { timeout: 3000 });
      await waitPanel(page);
      await shot(page, 'desktop-long');
      let t = await bodyText(page);
      check('大盤燈號：月線之上＋收盤、月線、差距、連續天數', /月線之上/.test(t) && t.includes('40,963.46') && t.includes('40,584.64') && t.includes('0.93%') && /連續 5 天/.test(t), t.slice(0, 400));
      check('還沒到定案時間：寫出幾號幾點定案', t.includes('12/07 08:30') && !/已定案/.test(t), t.slice(0, 400));
      check('後端沒有給尾盤預告（舊版、或被關掉）：面板上不多出任何預告的東西', (await page.evaluate(() => document.querySelectorAll('#picksBody [data-pkl-sec^="preview"], #picksBody [data-pkl-sec^="pv-"], #picksBody [data-pkl-sec="final-head"]').length)) === 0 && !/尾盤預告/.test(t));
      check('預設開在做多名單（大盤在月線上）', (await activeTab(page)) === 'long');
      check('沒有預告卡片的時候：燈號照舊寫「今天出『做多名單』」、標題照舊是「今日做多名單」', /今天出「做多名單」/.test(t) && /今日做多名單（1 檔）/.test(t) && !/收盤後選的做多名單|這一份是/.test(t), t.slice(0, 500));
      const row = await page.evaluate(() => { const r = document.querySelector('#picksBody [data-pkl-sec="picks"] [data-code="6148"]'); return r ? r.innerText : null; });
      check('做多名單列出 6148 驊宏資、收盤、漲跌幅和選它的理由', !!row && row.includes('驊宏資') && row.includes('57.6') && row.includes('+9.92%') && row.includes('資訊') && row.includes('34.3') && row.includes('0.21') && row.includes('52.12'), row);
      check('回測：近一年（379 筆、57.3%、+1.7%）旁邊有三年對照（733 筆、54.4%、+1.15%）', t.includes('近一年') && t.includes('379') && t.includes('57.3%') && t.includes('+1.7%') && t.includes('三年') && t.includes('733') && t.includes('54.4%') && t.includes('+1.15%'));
      check('回測：三年分年度、按月份、最近交易都看得到', t.includes('2025') && t.includes('49.7%') && t.includes('2025-12') && t.includes('+2.65%') && t.includes('聯德控股-KY') && t.includes('-4.90%') && t.includes('抱滿 5 天'));
      check('選股條件、買賣規則、進場提醒、注意事項都看得到', t.includes('量縮') && t.includes('第 5 個交易日') && t.includes('5 分 K') && t.includes('不是保證'));
      check('做多：寫出有幾筆開盤漲停買不到沒算', /22 筆/.test(t), t.slice(0, 200));
      const stick = await page.evaluate(() => {
        const inner = document.getElementById('picksInner');
        inner.scrollTop = 600;
        const i = inner.getBoundingClientRect(), t = document.querySelector('#picksBody .pkl-tabs').getBoundingClientRect();
        const out = { gap: Math.round(t.top - i.top), visible: t.bottom > i.top && t.top < i.bottom, scrolled: inner.scrollTop };
        inner.scrollTop = 0;
        return out;
      });
      check('往下捲：分頁按鈕黏在面板最上面，上面不會露出捲過去的字', stick.scrolled > 300 && stick.visible && stick.gap <= 2, stick);
      await page.click('#picksBody [data-pkl-sec="picks"] [data-code="6148"]');
      const chart = await page.evaluate(() => window.__chart);
      check('點名單上的股票開 K 線圖（代號＋名稱）', !!chart && chart[0] === '6148' && chart[1] === '驊宏資', chart);
      await page.click('#picksBody [data-pkl-tab="short"]');
      t = await bodyText(page);
      await shot(page, 'desktop-short-off');
      check('做空分頁：大盤在月線上，寫明今天不出做空名單，回測照樣看得到', (await activeTab(page)) === 'short' && /不出做空名單/.test(t) && t.includes('61.5%') && t.includes('545') && t.includes('58.2%') && t.includes('現股當沖'), t.slice(0, 400));
      await page.click('#picksBody [data-pkl-tab="live"]');
      t = await bodyText(page);
      await shot(page, 'desktop-live');
      const liveRows = await page.evaluate(() => document.querySelectorAll('#picksBody [data-pkl-sec="live"] [data-code]').length);
      check('實盤成績分頁：起算日、做空 22 筆 54.5% +1.39%、做多還沒有成交', (await activeTab(page)) === 'live' && t.includes('2026-11-16') && t.includes('22') && t.includes('54.5%') && t.includes('+1.39%') && /還沒有/.test(t), t.slice(0, 500));
      check('實盤成績分頁：每一筆都列出來，等開盤、沒空到（開盤跌停）有寫清楚', liveRows === OK.live.rows.length && /等開盤/.test(t) && /沒空到/.test(t), { liveRows, want: OK.live.rows.length });
      check('桌機：面板沒有橫向捲軸', (await noSideScroll(page)).ok, await noSideScroll(page));
      if (SHOTS){   // 淺色版面也截一張（只給人看，不檢查）
        await page.click('#picksBody [data-pkl-tab="long"]');
        await page.evaluate(() => { document.body.classList.add('home-light'); document.getElementById('picksInner').scrollTop = 520; });
        await shot(page, 'desktop-long-light-scrolled');
        await page.evaluate(() => { document.body.classList.remove('home-light'); document.getElementById('picksInner').scrollTop = 0; });
        await page.click('#picksBody [data-pkl-tab="live"]');
      }
      await page.click('#picksClose');
      check('按 ✕ 關掉面板', await modalHidden(page));
      const hits0 = api.hits;
      await openPanel(page);
      check('重開面板：回到大盤燈號那一張（做多），兩分鐘內不重抓', (await activeTab(page)) === 'long' && api.hits === hits0, { tab: await activeTab(page), hits0, hits: api.hits });
      await page.mouse.click(4, 4);
      check('點面板外面的暗色區關掉', await modalHidden(page));
      await page.clock.setFixedTime(new Date(new Date(CLOCK).getTime() + 181e3));   // 過了三分鐘（網頁另外還有一層「收盤後同一個網址 60 秒內只抓一次」，所以用撥時鐘的，才跟真的一樣）
      const fresh = clone(OK); fresh.long.picks[0].name = '改過的名字';
      api.current = json(fresh);
      await page.evaluate(() => openPicksPanel());
      await page.waitForFunction(() => document.getElementById('picksBody').innerText.includes('改過的名字'), null, { timeout: 6000 }).catch(() => {});
      check('資料放超過兩分鐘再開：重抓一次並換成新的', api.hits === hits0 + 1 && (await bodyText(page)).includes('改過的名字'), { hits0, hits: api.hits });
      check('桌機正常資料：整個過程網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });

    // ---- 桌機、大盤在月線下 ----
    await scenario('桌機大盤在月線下', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(belowFixture()) });
      await page.evaluate(() => { window.__chart = null; window.openStockChart = (c, n) => { window.__chart = [c, n]; }; });
      await openPanel(page);
      await shot(page, 'desktop-below-short');
      let t = await bodyText(page);
      check('月線下：燈號寫月線之下、低 1.93%、連續 3 天', /月線之下/.test(t) && t.includes('39,800.12') && t.includes('1.93%') && /連續 3 天/.test(t), t.slice(0, 300));
      check('月線下：預設開在做空名單', (await activeTab(page)) === 'short');
      const rows = await page.evaluate(() => [...document.querySelectorAll('#picksBody [data-pkl-sec="picks"] [data-code]')].map((r) => r.dataset.code + '|' + r.innerText));
      check('做空名單兩檔照名次，理由有轉換線、樞紐線、當日跌幅、DIF 天數、券資比、弱勢族群', rows.length === 2 && rows[0].startsWith('2317|') && rows[1].startsWith('3008|') && rows[0].includes('鴻海') && rows[0].includes('205.25') &&
        rows[0].includes('207.5') && rows[0].includes('-3.36%') && /第 2 天/.test(rows[0]) && rows[0].includes('12.3%') && rows[0].includes('組裝代工') && !/券資比/.test(rows[1]) && !/null|undefined|NaN/.test(rows.join('')), rows);
      check('已過定案時間（後端說定案了）：顯示已定案', /已定案/.test(t), t.slice(0, 400));
      await page.click('#picksBody [data-pkl-tab="long"]');
      t = await bodyText(page);
      await shot(page, 'desktop-below-long');
      const watch = await page.evaluate(() => { const r = document.querySelector('#picksBody [data-pkl-sec="watch"] [data-code="6148"]'); return r ? r.innerText : null; });
      check('做多分頁：寫明今天不出做多名單，觀察名單另外列', /不出做多名單/.test(t) && !!watch && watch.includes('驊宏資') && (await page.evaluate(() => document.querySelectorAll('#picksBody [data-pkl-sec="picks"] [data-code]').length)) === 0, t.slice(0, 300));
      const hold = await page.evaluate(() => { const r = document.querySelector('#picksBody [data-pkl-sec="holding"] [data-code="2330"]'); return r ? r.innerText : null; });
      check('還抱著的：買進價、現價、損益、停利停損價、抱了幾天、還符不符合', !!hold && hold.includes('台積電') && hold.includes('1,000') && hold.includes('1,035') && hold.includes('+3.12%') && hold.includes('1,100') && hold.includes('900') &&
        /3 天/.test(hold) && /2 天/.test(hold) && /不符合/.test(hold), hold);
      await page.click('#picksBody [data-pkl-sec="holding"] [data-code="2330"]');
      check('點還抱著的那一檔也會開 K 線圖', JSON.stringify(await page.evaluate(() => window.__chart)) === '["2330","台積電"]');
      check('桌機大盤在月線下：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });

    // ---- 名單上的標示：注意股、快被處置、處置、（做空）能不能現股當沖 ----
    const flagsOf = (page, sec, code) => page.evaluate(([sec, code]) => {
      const r = document.querySelector('#picksBody [data-pkl-sec="' + sec + '"] [data-code="' + code + '"]');
      if (!r) return null;
      const line = r.querySelector('[data-pkl-flagline]');
      return { badges: [...r.querySelectorAll('.pkl-flag')].map((b) => b.textContent), titles: [...r.querySelectorAll('.pkl-flag')].map((b) => b.getAttribute('title') || ''), line: line ? line.innerText : '', text: r.innerText };
    }, [sec, code]);
    const noteOf = (page, sec) => page.evaluate((sec) => { const n = document.querySelector('#picksBody [data-pkl-sec="' + sec + '"]'); return n ? n.innerText : null; }, sec);
    const flagCount = (page) => page.evaluate(() => document.querySelectorAll('#picksBody .pkl-flag, #picksBody [data-pkl-flagline]').length);
    await scenario('標示：注意／處置／當沖', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(flagFixture()) });
      await page.evaluate(() => { window.__chart = null; window.openStockChart = (c, n) => { window.__chart = [c, n]; }; });
      await openPanel(page);
      await shot(page, 'desktop-flags-short');
      const t0 = new Date(CLOCK).getTime();
      let step = 0;
      const swap = async (fixture) => {   // 換一份資料再打開（超過兩分鐘會重抓）
        step += 1; api.current = json(fixture);
        const before = api.hits;
        await page.clock.setFixedTime(new Date(t0 + step * 181e3));
        await page.evaluate(() => { closePicksPanel(); openPicksPanel(); });
        for (let i = 0; i < 60 && api.hits === before; i++) await page.waitForTimeout(100);
        // 面板每秒看一次資料回來了沒有，回來才重畫：等到畫面上那一份就是剛抓到的那一份
        await page.waitForFunction(() => { const e = botState.cache.pickLists; return !!e && !e.loading && pklShown === e.data; }, null, { timeout: 6000 }).catch(() => {});
      };
      let a = await flagsOf(page, 'picks', '2317'), b = await flagsOf(page, 'picks', '3008');
      check('做空名單、注意股：股名後面標「注意」「可當沖」，下面一行寫哪天公告、可以先賣、券商資料是哪天的', !!a && JSON.stringify(a.badges) === '["注意","可當沖"]' && a.line.includes('12/04 被公告為注意股') &&
        a.line.includes('可以現股當沖先賣') && a.line.includes('券商 12/04 的資料'), a);
      check('注意股：滑鼠停在「注意」上看得到交易所那一句說明', !!a && a.titles[0].includes('累積收盤價漲幅達35.35%'), a);
      check('做空名單、處置中：標「處置」「不能當沖」，寫出期間、幾分鐘撮合一次、哪天恢復、不能現股當沖', !!b && JSON.stringify(b.badges) === '["處置","不能當沖"]' && b.line.includes('處置中：12/04～12/10') &&
        b.line.includes('每 5 分鐘撮合一次') && b.line.includes('12/11 恢復正常交易') && b.line.includes('不能現股當沖'), b);
      check('標示不會把原本的內容擠掉：收盤價、漲跌幅、選它的理由都還在', !!a && a.text.includes('鴻海') && a.text.includes('201.5') && a.text.includes('-3.36%') && a.text.includes('205.25'), a);
      let note = await noteOf(page, 'flag-note');
      check('名單下面有標示說明：三種標籤的意思、看的是 12/07 那天、公告更新到哪一天（上市、上櫃各自寫）', !!note && note.includes('注意') && note.includes('快被處置') && note.includes('處置') && note.includes('12/07') &&
        note.includes('上市 12/04') && note.includes('上櫃 12/04'), note);
      check('做空名單的說明：當沖資格是券商的資料，下單前以下單軟體為準', !!note && note.includes('券商') && note.includes('下單軟體'), note);
      check('公告都到齊：不會多一句「還沒到齊」', (await noteOf(page, 'flag-late')) === null);
      await page.click('#picksBody [data-pkl-sec="picks"] [data-code="3008"] .pkl-flag');
      check('點標籤跟點那一列一樣，開 K 線圖', JSON.stringify(await page.evaluate(() => window.__chart)) === '["3008","大立光"]');
      await page.click('#picksBody [data-pkl-tab="long"]');
      await shot(page, 'desktop-flags-long');
      const w = await flagsOf(page, 'watch', '6148'), h = await flagsOf(page, 'holding', '2330');
      check('觀察名單、快被處置的注意股：標「快被處置」「注意」，寫出為什麼', !!w && JSON.stringify(w.badges) === '["快被處置","注意"]' && w.line.includes(WARN_TEXT) && w.line.includes('12/04 被公告為注意股'), w);
      check('做多那一頁不標能不能當沖', !!w && !/當沖/.test(w.badges.join('')) && !/當沖/.test(w.line), w);
      check('還抱著的、已公告要處置：標「將處置」，寫出哪天開始、幾分鐘撮合一次、哪天恢復', !!h && JSON.stringify(h.badges) === '["將處置"]' && h.line.includes('已經公告要處置：12/09～12/22') &&
        h.line.includes('每 20 分鐘撮合一次') && h.line.includes('12/23 恢復正常交易') && h.text.includes('1,035'), h);
      note = await noteOf(page, 'flag-note');
      check('做多那一頁的說明不提當沖', !!note && note.includes('上市 12/04') && !/當沖|下單軟體/.test(note), note);
      check('一頁有兩段名單（觀察名單＋還抱著的）：標示說明只寫一次', (await page.evaluate(() => document.querySelectorAll('#picksBody [data-pkl-sec="flag-note"]').length)) === 1);
      await page.click('#picksBody [data-pkl-tab="live"]');
      check('實盤成績那一頁（歷史紀錄）不標', (await flagCount(page)) === 0 && (await noteOf(page, 'flag-note')) === null);

      await swap(dayTradeFixture());
      const dt = {};
      for (const code of ['1101', '1102', '1103', '1104', '1108']) dt[code] = await flagsOf(page, 'picks', code);
      check('只能先買後賣：標「不能先賣」，寫明做空當沖這一檔做不了', !!dt[1101] && JSON.stringify(dt[1101].badges) === '["不能先賣"]' && dt[1101].line.includes('只能先買後賣') && dt[1101].line.includes('券商 12/04 的資料'), dt[1101]);
      check('不能現股當沖：標「不能當沖」，寫出券商資料是哪天的（12/05）', !!dt[1102] && JSON.stringify(dt[1102].badges) === '["不能當沖"]' && dt[1102].line.includes('不能現股當沖') && dt[1102].line.includes('券商 12/05 的資料'), dt[1102]);
      check('券商資料還沒查到：標「當沖？」，寫還不知道、下單前自己確認（不能留白）', !!dt[1103] && JSON.stringify(dt[1103].badges) === '["當沖？"]' && dt[1103].line.includes('還不知道') && dt[1103].line.includes('自己確認'), dt[1103]);
      check('處置剛結束：標「當沖？」，寫要等券商更新', !!dt[1104] && JSON.stringify(dt[1104].badges) === '["當沖？"]' && dt[1104].line.includes('處置剛結束') && dt[1104].line.includes('券商更新'), dt[1104]);
      check('處置中、券商那份舊資料還寫可以當沖：照樣標「不能當沖」（處置股不能當沖）；已經在處置就不再標「快被處置」，只寫處置會延長', !!dt[1108] && JSON.stringify(dt[1108].badges) === '["處置","不能當沖"]' &&
        dt[1108].line.includes('處置就會延長') && dt[1108].line.includes('處置期間不能現股當沖') && !dt[1108].line.includes('可以現股當沖'), dt[1108]);

      // ---- 2026-12-05 獨立複查 ----
      await swap(cautionFixture());
      const ct = {};
      for (const code of ['1101', '1102', '1103', '1104', '1108', '1109', '1110']) ct[code] = await flagsOf(page, 'picks', code);
      await shot(page, 'desktop-flags-caution');
      check('已經達到處置標準、處置公告還沒進來：標「達處置標準」「注意」「當沖？」（不是只標注意、更不能寫可當沖），寫出哪天起很可能處置、先當作不能當沖',
        !!ct[1101] && JSON.stringify(ct[1101].badges) === '["達處置標準","注意","當沖？"]' && ct[1101].line.includes(MET_TEXT) && ct[1101].line.includes('處置期間不能現股當沖') &&
        ct[1101].line.includes('先當作不能做') && !ct[1101].line.includes('可以現股當沖'), ct[1101]);
      check('券商資料比名單舊：標「當沖？」，寫出資料停在哪天、那時怎麼說、下單前自己確認', !!ct[1102] && JSON.stringify(ct[1102].badges) === '["當沖？"]' && ct[1102].line.includes('券商資料停在 12/03') &&
        ct[1102].line.includes('那時是「可以先賣」') && ct[1102].line.includes('自己確認') && !ct[1102].line.includes('可以現股當沖先賣'), ct[1102]);
      check('券商資料沒有日期：標「當沖？」，寫不知道是不是最新的', !!ct[1103] && JSON.stringify(ct[1103].badges) === '["當沖？"]' && ct[1103].line.includes('沒有日期') && ct[1103].line.includes('自己確認'), ct[1103]);
      check('暫停交易：標「不能當沖」，寫暫停交易中', !!ct[1104] && JSON.stringify(ct[1104].badges) === '["不能當沖"]' && ct[1104].line.includes('暫停交易') && ct[1104].line.includes('券商 12/04 的資料'), ct[1104]);
      check('暫停融券（停券）：標「不能先賣」，寫融券暫停中、做空當沖做不了', !!ct[1108] && JSON.stringify(ct[1108].badges) === '["不能先賣"]' && ct[1108].line.includes('融券暫停') && ct[1108].line.includes('做不了'), ct[1108]);
      check('券商標成處置中、處置公告裡沒有：標「當沖？」，寫兩邊對不上、下單前自己確認', !!ct[1109] && JSON.stringify(ct[1109].badges) === '["當沖？"]' && ct[1109].line.includes('處置公告裡沒有') && ct[1109].line.includes('自己確認'), ct[1109]);
      check('處置中又達到處置標準：標籤還是「處置」「不能當沖」（不多標一個），說明寫處置很可能延長', !!ct[1110] && JSON.stringify(ct[1110].badges) === '["處置","不能當沖"]' && ct[1110].line.includes('處置很可能延長'), ct[1110]);
      note = await noteOf(page, 'flag-note');
      check('標示說明有講「達處置標準」是什麼意思，也講券商資料太舊或沒日期一律標「當沖？」', !!note && note.includes('達處置標準') && /太舊|比名單舊/.test(note) && note.includes('當沖？'), note);
      check('標示說明：寫的是「注意公告」更新到哪一天，並提醒處置公告可能更晚（不能講成處置公告也到齊了）', !!note && note.includes('注意公告更新到：上市 12/04、上櫃 12/04') && /處置公告.*晚/.test(note) && !note.includes('注意／處置公告更新到'), note);
      await swap(oldBackendFixture());
      const ob = {};
      for (const code of ['1101', '1102', '1103', '1104', '1108']) ob[code] = await flagsOf(page, 'picks', code);
      check('後端沒把關（舊版）：券商說可以、但資料比名單舊 → 網頁自己也標「當沖？」，不寫可當沖', !!ob[1101] && JSON.stringify(ob[1101].badges) === '["當沖？"]' && ob[1101].line.includes('券商資料停在 12/03') && ob[1101].line.includes('那時是「可以先賣」'), ob[1101]);
      check('後端沒把關（舊版）：券商說可以、但沒有日期 → 標「當沖？」', !!ob[1102] && JSON.stringify(ob[1102].badges) === '["當沖？"]' && ob[1102].line.includes('沒有日期'), ob[1102]);
      check('後端沒把關（舊版）：券商說不行、但資料比名單舊 → 也是「當沖？」（那時是「不能當沖」）', !!ob[1103] && JSON.stringify(ob[1103].badges) === '["當沖？"]' && ob[1103].line.includes('那時是「不能當沖」'), ob[1103]);
      check('後端沒把關（舊版）：只能先買後賣、但沒有日期 → 「當沖？」', !!ob[1104] && JSON.stringify(ob[1104].badges) === '["當沖？"]' && ob[1104].line.includes('沒有日期'), ob[1104]);
      check('券商資料是名單那天的、說可以：照樣標「可當沖」', !!ob[1108] && JSON.stringify(ob[1108].badges) === '["可當沖"]' && ob[1108].line.includes('券商 12/04 的資料'), ob[1108]);
      const colours = await page.evaluate(() => {
        const lum = (rgb) => { const [r, g, b] = rgb.match(/[\d.]+/g).slice(0, 3).map((v) => { const c = Number(v) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
        const probe = document.createElement('span'); probe.className = 'pkl-flag warn'; probe.textContent = '快被處置'; document.getElementById('picksBody').appendChild(probe);
        const cs = getComputedStyle(probe), out = { warn: ratio(cs.color, cs.backgroundColor) }; probe.remove();
        const line = document.querySelector('#picksBody [data-pkl-flagline]'), modal = document.getElementById('picksInner');
        let bg = 'rgb(0, 0, 0)';
        for (let el = line; el; el = el.parentElement){ const c = getComputedStyle(el).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)){ bg = c; break; } }
        out.line = line ? ratio(getComputedStyle(line).color, bg) : 0; out.lineColor = line ? getComputedStyle(line).color : ''; out.bg = bg; out.hasModal = !!modal;
        return out;
      });
      check('「快被處置」標籤的字看得清楚（白字配底色對比至少 4.5）', colours.warn >= 4.5, colours);
      check('標籤下面那一行說明在深色面板上看得清楚（對比至少 4.5）', colours.line >= 4.5, colours);
      const other = await page.evaluate(() => {   // 把首頁主題切到另一種再量一次，量完切回來
        const had = document.body.classList.contains('home-light');
        document.body.classList.toggle('home-light', !had);
        const line = document.querySelector('#picksBody [data-pkl-flagline]'), color = line ? getComputedStyle(line).color : '';
        document.body.classList.toggle('home-light', had);
        return { light: had, color };
      });
      check('首頁換主題（深色／淺色）名單面板都是深色的：說明那一行的字色不能跟著換（換成深色字會看不見）', other.color === colours.lineColor, { other, now: colours.lineColor });

      const late = flagFixture(); late.flags.notice = { TSE: '2026-12-04', OTC: '2026-12-03' };
      await swap(late);
      let lateNote = await noteOf(page, 'flag-late');
      check('上櫃 12/04 的公告還沒進來：名單上面明講還沒到齊、上櫃只到 12/03、到了會自動更新、下單前再看一次', !!lateNote && lateNote.includes('12/04 的注意公告還沒到齊') && lateNote.includes('上櫃只到 12/03') &&
        !lateNote.includes('上市只到') && /自動更新/.test(lateNote) && /再回來看/.test(lateNote), lateNote);
      const lateTop = await page.evaluate(() => { const n = document.querySelector('#picksBody [data-pkl-sec="flag-late"]'), p = document.querySelector('#picksBody [data-pkl-sec="picks"]'); return !!n && !!p && n.getBoundingClientRect().top < p.getBoundingClientRect().top; });
      check('「還沒到齊」那一句放在名單上面（先看到）', lateTop);
      const none = flagFixture(); none.flags.notice = {}; none.flags.stocks = { 2317: { dayTrade: { value: 'yes', why: null, infoDate: '2026-12-04' } }, 3008: { dayTrade: { value: 'yes', why: null, infoDate: '2026-12-04' } } };
      await swap(none);
      lateNote = await noteOf(page, 'flag-late');
      check('兩個市場的公告都沒有資料：兩邊都寫還沒有資料', !!lateNote && lateNote.includes('上市還沒有資料') && lateNote.includes('上櫃還沒有資料'), lateNote);

      const broken = flagFixture(); broken.flags = { status: 'error' };
      await swap(broken);
      note = await noteOf(page, 'flag-note');
      check('後端說標示算不出來：寫明暫時讀不到、沒標不代表沒事，名單照樣在', !!note && /暫時讀不到/.test(note) && /不代表/.test(note) && (await flagCount(page)) === 0 &&
        (await page.evaluate(() => document.querySelectorAll('#picksBody [data-pkl-sec="picks"] [data-code]').length)) === 2, note);
      const empty = flagFixture(); empty.short.picks = []; empty.long.watch = []; empty.long.holding = [];
      await swap(empty);
      const quiet = [];
      for (const tab of ['short', 'long']){ await page.click('#picksBody [data-pkl-tab="' + tab + '"]'); quiet.push(await noteOf(page, 'flag-note'), await noteOf(page, 'flag-late')); }
      check('這一頁一檔都沒有：不用寫標示說明', quiet.every((x) => x === null), quiet);
      await swap(belowFixture());
      check('後端沒有給標示（舊版）：什麼都不標、也不寫說明，名單照舊', (await flagCount(page)) === 0 && (await noteOf(page, 'flag-note')) === null && (await noteOf(page, 'flag-late')) === null &&
        (await page.evaluate(() => document.querySelectorAll('#picksBody [data-pkl-sec="picks"] [data-code]').length)) === 2);

      await swap(hostileFlags());
      const seenH = [];
      for (const tab of ['short', 'long']){ await page.click('#picksBody [data-pkl-tab="' + tab + '"]'); seenH.push(await bodyText(page)); }
      await page.waitForTimeout(300);
      const st = await page.evaluate(() => ({ xss: window.__xss === undefined ? null : window.__xss, tags: document.querySelectorAll('#picksBody img, #picksBody script, #picksBody svg').length }));
      check('標示裡的惡意字串：當成文字、沒有變成真的標籤、沒有執行', st.xss === null && st.tags === 0 && seenH[1].includes('<img src=x onerror="window.__xss=27">快被處置的說明'), { st, sample: seenH[1].slice(0, 300) });
      for (let i = 0; i < BAD_FLAGS.length; i++){
        const fx = flagFixture(); fx.flags = BAD_FLAGS[i];
        await swap(fx);
        const seen = [];
        for (const tab of ['short', 'long']){ await page.click('#picksBody [data-pkl-tab="' + tab + '"]', { timeout: 3000 }); seen.push(await bodyText(page)); }
        const rows = await page.evaluate(() => document.querySelectorAll('#picksBody [data-code]').length);
        check('標示那一塊壞掉（第 ' + (i + 1) + ' 種）：名單照樣畫得出來，畫面上沒有 undefined／NaN／null／[object', rows >= 2 && !seen.some((x) => /undefined|NaN|null|\[object/.test(x)), { rows, hit: seen.map((x) => (x.match(/.{0,30}(undefined|NaN|null|\[object).{0,30}/) || [''])[0]) });
      }
      check('標示：整個過程網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });
    await scenario('手機標示', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 390, height: 844 }, touch: true, fixture: json(flagFixture()) });
      await page.tap('[data-mt="intel"]');
      await page.tap('[data-mstk="tab:picks"]');
      await waitPanel(page);
      await page.waitForTimeout(300);
      const fit = [];
      for (const tab of ['short', 'long']){
        await page.tap('#picksBody [data-pkl-tab="' + tab + '"]');
        await page.waitForTimeout(150);
        fit.push({ tab, ...(await noSideScroll(page)) });
        await shot(page, 'phone-flags-' + tab);
      }
      const b = await flagsOf(page, 'watch', '6148');
      check('手機：有標示的時候兩張名單分頁還是不用左右滑', fit.every((f) => f.ok), fit);
      check('手機：標籤和說明那一行都看得到', !!b && JSON.stringify(b.badges) === '["快被處置","注意"]' && b.line.includes(WARN_TEXT), b);
      check('手機標示：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
      // 2026-12-05 複查：最長的一排標籤（達處置標準＋注意＋當沖？）在手機上也不能把畫面撐寬、不能被切掉
      const wide = await openPage(browser, { viewport: { width: 390, height: 844 }, touch: true, fixture: json(cautionFixture()) });
      await wide.page.tap('[data-mt="intel"]');
      await wide.page.tap('[data-mstk="tab:picks"]');
      await waitPanel(wide.page);
      await wide.page.tap('#picksBody [data-pkl-tab="short"]');
      await wide.page.waitForTimeout(200);
      await shot(wide.page, 'phone-flags-caution');
      const three = await flagsOf(wide.page, 'picks', '1101');
      const inside = await wide.page.evaluate(() => {
        const row = document.querySelector('#picksBody [data-pkl-sec="picks"] [data-code="1101"]'), box = document.getElementById('picksInner').getBoundingClientRect();
        return [...row.querySelectorAll('.pkl-flag')].map((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.left >= box.left - 1 && r.right <= box.right + 1; });
      });
      check('手機：三個標籤排在一起（達處置標準、注意、當沖？）畫面不用左右滑，三個都完整在畫面裡', (await noSideScroll(wide.page)).ok && !!three && three.badges.length === 3 && inside.length === 3 && inside.every(Boolean),
        { fit: await noSideScroll(wide.page), three, inside });
      check('手機三個標籤：網頁沒有出錯', wide.errors.length === 0, wide.errors);
      await wide.context.close();
    });


    // ---- 13:10 尾盤預告（2026-12-05 使用者：要加 13:10 的尾盤預告名單） ----
    const pvRows = (page, sec) => page.evaluate((sec) => [...document.querySelectorAll('#picksBody [data-pkl-sec="' + sec + '"] [data-code]')].map((r) => ({ code: r.dataset.code, text: r.innerText,
      badges: [...r.querySelectorAll('.pkl-flag')].map((b) => b.textContent), line: (r.querySelector('[data-pkl-flagline]') || { innerText: '' }).innerText })), sec);
    const secText = (page, sec) => page.evaluate((sec) => { const n = document.querySelector('#picksBody [data-pkl-sec="' + sec + '"]'); return n ? n.innerText : null; }, sec);
    const secCount = (page, sel) => page.evaluate((sel) => document.querySelectorAll('#picksBody ' + sel).length, sel);
    const selText = (page, sel) => page.evaluate((sel) => { const n = document.querySelector('#picksBody ' + sel); return n ? n.innerText : null; }, sel);
    const paneText = (page) => selText(page, '.pkl-pane');
    // 換一份假資料、強制重抓、等畫面換好。網頁自己有一層「同一個網址幾秒內只抓一次」（盤中 2 秒、收盤後 60 秒），所以每次都把時鐘往後撥 70 秒。
    const reloader = (page, startIso) => { let now = new Date(startIso).getTime(); return async (fixture) => {
      now += 70e3;
      await page.clock.setFixedTime(new Date(now));
      api.current = json(fixture);
      await page.evaluate(() => { const e = botState.cache.pickLists; if (e) e.at = 0; closePicksPanel(); openPicksPanel(); });
      await page.waitForFunction(() => { const e = botState.cache.pickLists; return !!e && !e.loading && e.at > 0; }, null, { timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(1300);   // 面板每秒看一次資料有沒有換
    }; };
    await scenario('尾盤預告：月線上', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(aheadFixture()), clock: PV_CLOCK });
      await page.evaluate(() => { window.__chart = null; window.openStockChart = (c, n) => { window.__chart = [c, n]; }; });
      await openPanel(page);
      await shot(page, 'desktop-preview-above');
      const card = await secText(page, 'preview');
      check('預告：面板最上面多一張「13:10 尾盤預告」的卡片，寫明是哪一天、幾點的報價算的、不是正式名單', !!card && card.includes('13:10 尾盤預告') && card.includes('12/07（一）') && card.includes('13:11') && /不是正式名單/.test(card) && /正式名單.*收盤後/.test(card), card);
      check('預告：13:11 的大盤位置（月線之上、加權、月線、高出多少）和「收盤後預計出做多名單」', !!card && /月線之上/.test(card) && card.includes('41,100.5') && card.includes('40,610.2') && card.includes('1.21%') && /預計出「做多名單」/.test(card), card);
      const order = await page.evaluate(() => { const top = (sel) => { const n = document.querySelector('#picksBody ' + sel); return n ? n.getBoundingClientRect().top : null; };
        return { card: top('[data-pkl-sec="preview"]'), head: top('[data-pkl-sec="final-head"]'), light: top('.pkl-light'), tabs: top('.pkl-tabs') }; });
      check('預告卡片排在正式名單的大盤燈號上面，中間有一行「目前的正式名單」隔開', order.card !== null && order.head !== null && order.light !== null && order.card < order.head && order.head < order.light && order.light < order.tabs, order);
      // 2026-12-05 獨立複查：卡片下面那一份是前一個交易日選的，再寫「今天出…」「今日…名單」會跟卡片打架（尤其大盤翻邊的日子）
      const under = { head: await secText(page, 'final-head'), light: await selText(page, '.pkl-light'), pane: await paneText(page) };
      check('預告卡片下面的正式名單寫明是哪一天選的：標題「目前的正式名單（12/04（五）收盤後選的）」', !!under.head && under.head.includes('目前的正式名單') && under.head.includes('12/04（五）') && /收盤後選的/.test(under.head), under.head);
      check('預告卡片下面的大盤燈號寫「12/04 收盤：大盤在月線之上」「這一份是做多名單」，不寫「今天」', !!under.light && /12\/04 收盤：大盤在月線之上/.test(under.light) && /這一份是「做多名單」/.test(under.light) && !/今天|今日/.test(under.light), under.light);
      check('預告卡片下面的名單標題寫「12/04 選的做多名單」，不寫「今日」', !!under.pane && /12\/04 選的做多名單（1 檔）/.test(under.pane) && !/今日做多名單/.test(under.pane), (under.pane || '').slice(0, 200));
      check('預告卡片的說明不寫「今天的要晚上才公布」（卡片可能留到隔天），改寫日期', !!card && !/今天的要晚上/.test(card) && /12\/07 當天的要晚上才公布/.test(card) && !/今天還沒成交|今天減資/.test(card), card);
      const rows = await pvRows(page, 'pv-long');
      check('預告做多兩檔照名次：代號、股名、13:10 的價、漲跌幅、選它的理由', rows.length === 2 && rows[0].code === '2454' && rows[1].code === '3034' && rows[0].text.includes('聯發科') && rows[0].text.includes('1,415') && rows[0].text.includes('+0.71%') &&
        rows[0].text.includes('IC 設計') && rows[1].text.includes('聯詠') && rows[1].text.includes('-0.38%') && /做多預告（2 檔）/.test(card), rows);
      check('預告的股票也標注意股（看到昨天晚上為止的公告）', JSON.stringify(rows[1].badges) === '["注意"]' && rows[1].line.includes('12/04 被公告為注意股') && rows[0].badges.length === 0, rows);
      check('預告的說明：量是用 13:10 的累計量 × 1.2 估的、標示只到前一晚的公告、十檔大約九檔會留下來、不列入實盤成績', !!card && card.includes('× 1.2') && /上市 12\/04、上櫃 12\/04/.test(card) && /十檔.*九檔/.test(card) && /不列入實盤成績/.test(card), card);
      check('預告的說明：用了幾檔報價、幾檔沒算進去', !!card && card.includes('1,734 檔') && card.includes('12 檔'), card);
      check('月線上、離月線不近：不列做空的東西、沒有「離月線很近」的提醒', (await secCount(page, '[data-pkl-sec="pv-short"], [data-pkl-sec="pv-alt"], [data-pkl-sec="pv-near"], [data-pkl-sec="pv-watch"]')) === 0 && !/券資比/.test(card), card);
      check('預告下面的正式名單照舊（12/04 的 6148 驊宏資）', (await pvRows(page, 'picks')).map((r) => r.code).join() === '6148' && /已定案/.test(await bodyText(page)));
      await page.click('#picksBody [data-pkl-sec="pv-long"] [data-code="3034"]');
      check('點預告上的股票也會開 K 線圖', JSON.stringify(await page.evaluate(() => window.__chart)) === '["3034","聯詠"]');
      await page.click('#picksBody [data-pkl-tab="live"]');
      check('切到別的分頁預告卡片還在', !!(await secText(page, 'preview')) && (await activeTab(page)) === 'live');
      check('預告：面板沒有橫向捲軸', (await noSideScroll(page)).ok, await noSideScroll(page));
      // 沒有符合的
      await reloader(page, PV_CLOCK)(aheadFixture({ long: { enabled: true, picks: [], watch: [] } }));
      const none = await secText(page, 'preview');
      check('預告一檔都沒有：寫明 13:11 的時候沒有符合全部條件的股票（不是空白）', !!none && /沒有符合全部條件/.test(none) && (await pvRows(page, 'pv-long')).length === 0, none);
      check('尾盤預告（月線上）：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });
    await scenario('尾盤預告：離月線很近', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(nearAboveFixture()), clock: PV_CLOCK });
      await openPanel(page);
      await shot(page, 'desktop-preview-near');
      const near = await secText(page, 'pv-near');
      check('月線上但離月線很近：提醒收盤可能翻到線下、翻過去就改出做空名單', !!near && near.includes('0.53%') && /翻到月線之下/.test(near) && /做空/.test(near), near);
      const alt = await pvRows(page, 'pv-alt');
      const card = await secText(page, 'preview');
      check('做空的候選先列出來（兩檔），標題寫明是收盤翻到月線下才會用到', alt.length === 2 && alt[0].code === '2317' && alt[1].code === '3008' && /做空候選（2 檔）/.test(card) && /翻到月線之下才/.test(card) && alt[0].text.includes('205.25') && alt[0].text.includes('12.3%'), { alt, card });
      check('做空候選每一檔都標能不能現股當沖：券商資料是今天的寫「可當沖」，還停在上週五的寫「當沖？」', JSON.stringify(alt[0].badges) === '["可當沖"]' && alt[0].line.includes('券商 12/07 的資料') && JSON.stringify(alt[1].badges) === '["當沖？"]' && alt[1].line.includes('券商資料停在 12/04'), alt);
      check('有做空候選時說明券資比用的是前一個交易日的（不寫「今天的」）', /券資比用的是前一個交易日的/.test(card) && /12\/07 當天的要晚上才公布/.test(card) && !/今天的要晚上/.test(card), card);
      check('後端沒有說券資比有沒有篩過（舊版）：不多出「沒有套用」的提醒', (await secCount(page, '[data-pkl-sec="pv-ratio"]')) === 0 && !/沒有套用/.test(card), card);
      check('做多預告照樣列', (await pvRows(page, 'pv-long')).length === 2);
      // 2026-12-05 獨立複查：預告沿用前一個交易日的券資比，那一天的融資融券資料也可能還沒到齊——沒篩過要講，不能照樣寫「券資比用的是前一個交易日的」
      const reload = reloader(page, PV_CLOCK);   // 同一個情境共用一個：每次都要把時鐘再往後撥，不然網頁會當成剛抓過
      const unchecked = nearAboveFixture(); unchecked.preview.short.ratioChecked = false;
      await reload(unchecked);
      const warnAlt = await secText(page, 'pv-ratio'), cardAlt = await secText(page, 'preview');
      const posAlt = await page.evaluate(() => { const y = (sel) => { const n = document.querySelector('#picksBody ' + sel); return n ? n.getBoundingClientRect().top : null; }; return { warn: y('[data-pkl-sec="pv-ratio"]'), rows: y('[data-pkl-sec="pv-alt"]'), long: y('[data-pkl-sec="pv-long"]') }; });
      check('做空候選沒有用券資比篩過：卡片上提醒「券資比 30% 以下」這一條沒有套用、放空前自己看', !!warnAlt && /融資融券資料還沒到齊/.test(warnAlt) && /券資比 30% 以下/.test(warnAlt) && /沒有套用/.test(warnAlt) && /自己看/.test(warnAlt), warnAlt);
      check('沒篩過的提醒放在做空候選那幾檔的正上面（做多預告的下面）', posAlt.warn !== null && posAlt.rows !== null && posAlt.long !== null && posAlt.long < posAlt.warn && posAlt.warn < posAlt.rows, posAlt);
      check('沒篩過的時候，下面的說明不再寫「券資比用的是前一個交易日的」', !!cardAlt && !/券資比用的是/.test(cardAlt), cardAlt);
      await reload(nearAboveFixture([]));
      const empty = await secText(page, 'preview');
      check('離月線很近但做空沒有候選：寫明目前沒有（不是空白）', !!empty && /做空候選.*目前沒有/.test(empty.replace(/\n/g, ' ')) && (await pvRows(page, 'pv-alt')).length === 0, empty);
      check('尾盤預告（離月線很近）：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });
    await scenario('尾盤預告：月線下', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(belowPreviewFixture(false)), clock: PV_CLOCK });
      await openPanel(page);
      await shot(page, 'desktop-preview-below');
      let card = await secText(page, 'preview');
      check('月線下：寫大盤在月線之下、低多少、收盤後預計出做空名單', !!card && /月線之下/.test(card) && card.includes('39,800.12') && card.includes('1.99%') && /預計出「做空名單」/.test(card), card);
      const shorts = await pvRows(page, 'pv-short');
      check('做空預告兩檔照名次，標題寫現股當沖，理由有轉換線、樞紐線、券資比', shorts.length === 2 && shorts[0].code === '2317' && shorts[1].code === '3008' && /做空預告（2 檔）/.test(card) && /現股當沖/.test(card) && shorts[0].text.includes('鴻海') &&
        shorts[0].text.includes('-3.36%') && shorts[0].text.includes('207.5') && shorts[0].text.includes('12.3%'), { shorts, card });
      check('做空預告的標示：可當沖、處置中不能當沖', JSON.stringify(shorts[0].badges) === '["可當沖"]' && JSON.stringify(shorts[1].badges) === '["處置","不能當沖"]' && shorts[1].line.includes('處置期間不能現股當沖'), shorts);
      const watch = await pvRows(page, 'pv-watch');
      check('月線下：做多只列觀察（條件都符合、只差大盤），不叫做多預告', watch.length === 1 && watch[0].code === '2454' && /做多觀察（1 檔）/.test(card) && /只差大盤/.test(card) && (await secCount(page, '[data-pkl-sec="pv-long"]')) === 0, { watch, card });
      check('月線下、離月線不近：沒有「離月線很近」的提醒', (await secCount(page, '[data-pkl-sec="pv-near"]')) === 0);
      check('有做空預告時說明券資比用的是前一個交易日的（不寫「今天的」）', /券資比用的是前一個交易日的/.test(card) && !/今天的要晚上/.test(card) && (await secCount(page, '[data-pkl-sec="pv-ratio"]')) === 0, card);
      // 大盤翻邊的日子（13:10 在月線下、上一份正式名單是月線上選的）：卡片說「預計出做空名單」，下面那一份不能再寫「今天出做多名單」
      const flip = { light: await selText(page, '.pkl-light'), head: await secText(page, 'final-head') };
      check('翻邊的日子：卡片下面的燈號寫明是 12/04 收盤的位置、那一份是做多名單，不寫「今天出」', !!flip.light && /12\/04 收盤：大盤在月線之上/.test(flip.light) && /這一份是「做多名單」/.test(flip.light) && !/今天/.test(flip.light) && !!flip.head && flip.head.includes('12/04（五）'), flip);
      await page.click('#picksBody [data-pkl-tab="short"]');
      const offShort = await paneText(page);
      check('翻邊的日子：正式名單的做空分頁寫「12/04 收盤大盤在月線之上，這一份不出做空名單」，不寫「今天不出」', !!offShort && /12\/04 選的做空名單/.test(offShort) && /12\/04 收盤大盤在月線之上，這一份不出做空名單/.test(offShort) && !/今天不出|今日做空/.test(offShort), (offShort || '').slice(0, 200));
      const reload = reloader(page, PV_CLOCK);
      // 反過來：上一份是月線下選的（只出做空）、13:10 站回月線上
      const back = belowFixture(); back.preview = previewAhead();
      await reload(back);
      const backLight = await selText(page, '.pkl-light'), backShort = await paneText(page);
      check('反過來翻邊：燈號寫「12/04 收盤：大盤在月線之下」「這一份是做空名單」，做空分頁標題「12/04 選的做空名單（2 檔）」', !!backLight && /12\/04 收盤：大盤在月線之下/.test(backLight) && /這一份是「做空名單」/.test(backLight) && !/今天/.test(backLight) &&
        (await activeTab(page)) === 'short' && /12\/04 選的做空名單（2 檔）・現股當沖，不留倉/.test(backShort) && !/今日做空/.test(backShort), { backLight, backShort: (backShort || '').slice(0, 120) });
      await page.click('#picksBody [data-pkl-tab="long"]');
      const offLong = await paneText(page);
      check('反過來翻邊：做多分頁寫「12/04 收盤大盤在月線之下，這一份不出做多名單」', !!offLong && /12\/04 選的做多名單/.test(offLong) && /12\/04 收盤大盤在月線之下，這一份不出做多名單/.test(offLong) && !/今天不出|今日做多/.test(offLong), (offLong || '').slice(0, 200));
      // 上一份正式名單本來就是空的
      const blank = aheadFixture(); blank.long.picks = [];
      await reload(blank);
      const blankPane = await paneText(page);
      check('卡片下面那一份本來就沒有選到股票：寫「12/04 收盤後沒有符合全部條件的股票」，不寫「今天沒有」', !!blankPane && /12\/04 收盤後沒有符合全部條件的股票/.test(blankPane) && !/今天沒有/.test(blankPane), (blankPane || '').slice(0, 200));
      // 券資比：沒篩過要提醒；有篩過、或沒有做空的股票就不提醒
      const noRatio = belowPreviewFixture(false); noRatio.preview.short.ratioChecked = false;
      await reload(noRatio);
      await shot(page, 'desktop-preview-ratio');
      const warn = await secText(page, 'pv-ratio'), cardNo = await secText(page, 'preview');
      const pos = await page.evaluate(() => { const y = (sel) => { const n = document.querySelector('#picksBody ' + sel); return n ? n.getBoundingClientRect().top : null; }; return { warn: y('[data-pkl-sec="pv-ratio"]'), rows: y('[data-pkl-sec="pv-short"]') }; });
      check('做空預告沒有用券資比篩過（前一個交易日的融資融券還沒到齊）：卡片上提醒這一條沒有套用，放在那幾檔的正上面', !!warn && /前一個交易日的融資融券資料還沒到齊/.test(warn) && /券資比 30% 以下/.test(warn) && /沒有套用/.test(warn) &&
        pos.warn !== null && pos.rows !== null && pos.warn < pos.rows && !/券資比用的是/.test(cardNo), { warn, pos });
      const okRatio = belowPreviewFixture(false); okRatio.preview.short.ratioChecked = true;
      await reload(okRatio);
      check('做空預告有用券資比篩過：不提醒，說明照舊寫券資比用的是前一個交易日的', (await secCount(page, '[data-pkl-sec="pv-ratio"]')) === 0 && /券資比用的是前一個交易日的/.test(await secText(page, 'preview')));
      const noRows = belowPreviewFixture(false); noRows.preview.short.ratioChecked = false; noRows.preview.short.picks = [];
      await reload(noRows);
      check('沒篩過、可是做空一檔都沒有：不用提醒券資比', (await secCount(page, '[data-pkl-sec="pv-ratio"]')) === 0 && !/券資比/.test(await secText(page, 'preview')), await secText(page, 'preview'));
      const farAbove = aheadFixture(); farAbove.preview.short.ratioChecked = false;
      await reload(farAbove);
      check('沒篩過、可是大盤在月線上又離得遠（卡片上沒有做空的東西）：不用提醒券資比', (await secCount(page, '[data-pkl-sec="pv-ratio"]')) === 0 && !/券資比/.test(await secText(page, 'preview')), await secText(page, 'preview'));
      await reload(belowPreviewFixture(true));
      const near = await secText(page, 'pv-near');
      check('月線下但離月線很近：提醒收盤可能站回線上、站回去就改出做多名單（候選就是觀察那幾檔）', !!near && near.includes('0.27%') && /站回月線之上/.test(near) && /做多/.test(near) && /觀察/.test(near), near);
      check('尾盤預告（月線下）：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });
    await scenario('尾盤預告：正式名單出來後的對照', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(settledFixture()) });
      await openPanel(page);
      await shot(page, 'desktop-preview-settled');
      let line = await secText(page, 'preview-settled');
      check('正式名單出來後：不再放整張預告，只留一行對照——預告幾檔、幾檔留在正式名單、哪一檔後來沒選到', !!line && line.includes('13:10 尾盤預告') && /做多.*預告 2 檔/.test(line) && /1 檔也在正式名單上（驊宏資）/.test(line) && /1 檔收盤後沒選到（聯發科）/.test(line) &&
        (await secCount(page, '[data-pkl-sec="preview"], [data-pkl-sec="final-head"]')) === 0, line);
      check('正式名單出來後（沒有預告卡片了）：燈號和標題照舊寫「今天出…」「今日…名單」', /今天出「做多名單」/.test(await selText(page, '.pkl-light')) && /今日做多名單/.test(await paneText(page)));
      check('對照那一行排在大盤燈號下面、分頁上面', await page.evaluate(() => { const y = (sel) => document.querySelector('#picksBody ' + sel).getBoundingClientRect().top; return y('.pkl-light') < y('[data-pkl-sec="preview-settled"]') && y('[data-pkl-sec="preview-settled"]') < y('.pkl-tabs'); }));
      const reload = reloader(page, CLOCK);
      const swap = async (over) => { await reload(settledFixture(over)); return secText(page, 'preview-settled'); };
      line = await swap({ long: { previewed: [brief('6148', '驊宏資')], kept: [brief('6148', '驊宏資')], dropped: [], added: [brief('2330', '台積電')] }, short: { previewed: [], kept: [], dropped: [], added: [] } });
      check('對照：全部留下來、另外有收盤後才選到的', !!line && /預告 1 檔，都在正式名單上（驊宏資）/.test(line) && /另外 1 檔是收盤後才選到的（台積電）/.test(line) && !/沒選到/.test(line), line);
      line = await swap({ marketSame: false, long: { previewed: [], kept: [], dropped: [], added: [brief('6148', '驊宏資')] }, short: { previewed: [brief('2317', '鴻海')], kept: [], dropped: [brief('2317', '鴻海')], added: [] } });
      check('對照：大盤收盤翻邊了要講（13:10 在月線之下、收盤站回月線之上），預告的做空就不算數', !!line && /13:10 的時候大盤在月線之下，收盤站回月線之上/.test(line) && /做空.*預告 1 檔.*沒選到（鴻海）/.test(line) && /做多.*預告沒有.*收盤後選到 1 檔（驊宏資）/.test(line), line);
      line = await swap({ long: { previewed: [], kept: [], dropped: [], added: [] }, short: { previewed: [], kept: [], dropped: [], added: [] } });
      check('對照：預告和正式名單都沒有選到股票也寫一句', !!line && /預告和正式名單都沒有選到股票/.test(line), line);
      check('尾盤預告（對照）：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });
    await scenario('尾盤預告：還沒出來的提示和自動更新', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(noticeFixture('waiting')), clock: '2026-12-07T13:05:00+08:00' });
      await openPanel(page);
      await shot(page, 'desktop-preview-waiting');
      const noticeOf = () => page.evaluate(() => { const n = document.querySelector('#picksBody [data-pkl-sec="preview-notice"]'); return n ? { state: n.dataset.pklNotice, text: n.innerText } : null; });
      let n = await noticeOf();
      check('還沒到 13:10：最上面一行提示今天 13:10 會出尾盤預告、面板開著會自己出現', !!n && n.state === 'waiting' && n.text.includes('12/07（一）') && n.text.includes('13:10') && /尾盤預告/.test(n.text) && /自己出現/.test(n.text) && (await secCount(page, '[data-pkl-sec="preview"]')) === 0, n);
      const at = (clock) => page.clock.setFixedTime(new Date('2026-12-07T' + clock + '+08:00'));
      await at('13:09:50');
      await page.waitForTimeout(2300);
      check('13:10 之前：不會為了預告多抓', api.hits === 1, { hits: api.hits });
      api.current = json(noticeFixture('computing'));
      await at('13:10:25');
      await page.waitForFunction(() => { const n = document.querySelector('#picksBody [data-pkl-sec="preview-notice"]'); return !!n && n.dataset.pklNotice === 'computing'; }, null, { timeout: 6000 }).catch(() => {});
      n = await noticeOf();
      check('面板開著跨過 13:10：自己去問一次，提示換成「正在計算」', api.hits === 2 && !!n && n.state === 'computing' && /正在計算/.test(n.text), { hits: api.hits, n });
      await page.waitForTimeout(2300);
      check('正在計算：還沒滿半分鐘不會一直問', api.hits === 2, { hits: api.hits });
      api.current = json(aheadFixture());
      await at('13:10:57');
      await page.waitForFunction(() => !!document.querySelector('#picksBody [data-pkl-sec="preview"]'), null, { timeout: 6000 }).catch(() => {});
      check('正在計算：每半分鐘自己再問一次，預告出來就自動換上、提示拿掉', api.hits === 3 && !!(await secText(page, 'preview')) && (await noticeOf()) === null && (await pvRows(page, 'pv-long')).length === 2, { hits: api.hits });
      await at('13:13:00');
      await page.waitForTimeout(2300);
      check('預告已經出來之後：不會再為了預告一直重抓', api.hits === 3, { hits: api.hits });
      // 沒算出來
      const force = async (clock, fixture) => {
        await at(clock);
        api.current = json(fixture);
        await page.evaluate(() => { const e = botState.cache.pickLists; if (e) e.at = 0; closePicksPanel(); openPicksPanel(); });
        await page.waitForFunction(() => { const e = botState.cache.pickLists; return !!e && !e.loading && e.at > 0; }, null, { timeout: 6000 }).catch(() => {});
        await page.waitForTimeout(1300);
      };
      await force('13:14:00', noticeFixture('missing', '今天的即時報價只有 12 檔（應該要有 1900 檔上下），不夠算'));
      n = await noticeOf();
      const hitsMissing = api.hits;
      check('今天的預告沒算出來：寫明沒有算出來和原因、不影響收盤後的正式名單', !!n && n.state === 'missing' && n.text.includes('12/07（一）') && /沒有算出來/.test(n.text) && n.text.includes('即時報價只有 12 檔') && /不影響/.test(n.text), n);
      await at('13:20:00');
      await page.waitForTimeout(2300);
      check('沒算出來：不會一直重抓', api.hits === hitsMissing, { hitsMissing, hits: api.hits });
      await force('13:20:30', noticeFixture('missing', null));
      n = await noticeOf();
      check('沒算出來又不知道原因：照樣講沒有算出來，不會印出 null 或空括號', !!n && n.state === 'missing' && /沒有算出來/.test(n.text) && !/null|undefined|（）/.test(n.text), n);
      // 上週五的對照＋今天的提示可以同時在
      const both = settledFixture(); both.final = true; both.previewNotice = { state: 'waiting', date: '2026-12-07', at: '13:10' };
      await force('13:21:00', both);   // 這台的時鐘可能比後端快：後端還說「等 13:10」，那就繼續每半分鐘問一次，但不會問不停（超過 20 分鐘就算了）
      check('上一份名單的預告對照和今天的提示可以同時顯示', !!(await secText(page, 'preview-settled')) && ((await noticeOf()) || {}).state === 'waiting');
      const hitsBoth = api.hits;
      await at('13:21:40');
      await page.waitForTimeout(2300);
      check('後端還說「等 13:10」但這台的時鐘已經過了：半分鐘再問一次', api.hits === hitsBoth + 1, { hitsBoth, hits: api.hits });
      await at('13:45:00');
      await page.waitForTimeout(2300);
      const hitsLate = api.hits;
      await at('13:46:00');
      await page.waitForTimeout(2300);
      check('過了 13:30 還是「等 13:10」（時鐘差太多）：不再每半分鐘問', api.hits === hitsLate, { hitsLate, hits: api.hits });
      check('尾盤預告（提示和自動更新）：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });
    await scenario('尾盤預告：名單還沒算好也看得到', async () => {
      const bare = Object.assign({}, PENDING_BARE, { preview: previewAhead() });
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(bare), clock: PV_CLOCK });
      await openPanel(page);
      const t = await bodyText(page);
      check('正式名單還沒算過（第一天上線、或正式名單出不來）：預告卡片照樣顯示，下面寫名單還沒算好', (await panelState(page)) === 'pending' && !!(await secText(page, 'preview')) && (await pvRows(page, 'pv-long')).length === 2 && t.includes('還沒算好') && !/undefined|NaN/.test(t), t.slice(0, 300));
      await reloader(page, PV_CLOCK)(Object.assign({}, PENDING, { preview: previewAhead() }));
      check('今天的名單在等加權指數收盤：預告卡片還在（這時候最需要它）', !!(await secText(page, 'preview')) && (await bodyText(page)).includes('還在等加權指數'));
      check('尾盤預告（名單還沒算好）：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });
    await scenario('尾盤預告：壞資料和惡意字串', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(OK), clock: PV_CLOCK });
      await openPanel(page);
      const seen = [], reload = reloader(page, PV_CLOCK);
      for (const extra of BAD_PREVIEWS){
        await reload(Object.assign(clone(OK), extra));
        seen.push({ state: await panelState(page), main: (await pvRows(page, 'picks')).length, text: await bodyText(page) });
      }
      check('預告那一塊缺欄位、型別亂掉（' + BAD_PREVIEWS.length + ' 種）：正式名單照樣畫得出來、網頁沒有出錯', errors.length === 0 && seen.every((s) => s.state === 'ok' && s.main === 1), errors.length ? errors : seen.map((s) => [s.state, s.main]));
      check('預告壞資料：畫面上不會出現 undefined／null／NaN／[object Object]', !seen.some((s) => /undefined|NaN|\[object|null/.test(s.text)), seen.map((s) => (s.text.match(/.{0,30}(undefined|NaN|\[object|null).{0,30}/) || [''])[0]));
      const hostile = [];
      for (const fx of [hostileSettled(), hostilePreview()]){
        await reload(fx);
        hostile.push({ text: await bodyText(page), tags: await page.evaluate(() => document.querySelectorAll('#picksBody img, #picksBody script, #picksBody svg, #picksBody [onerror], #picksBody [onload]').length),
          shown: await secCount(page, '[data-pkl-sec="preview"], [data-pkl-sec="preview-settled"], [data-pkl-sec="preview-notice"]') });
      }
      const xss = await page.evaluate(() => (window.__xss === undefined ? null : window.__xss));
      check('預告裡的惡意字串：當成文字顯示，沒有變成真的標籤、沒有執行', xss === null && hostile.every((h) => h.tags === 0 && h.shown === 2) && hostile[0].text.includes('<img src=x') && hostile[0].text.includes('<script>') &&
        hostile[1].text.includes('<img src=x') && hostile[1].text.includes('<script>') && errors.length === 0, { xss, hostile: hostile.map((h) => [h.tags, h.shown]), errors });
      await context.close();
    });
    await scenario('尾盤預告：手機', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 390, height: 844 }, touch: true, fixture: json(nearAboveFixture()), clock: PV_CLOCK });
      await page.tap('[data-mt="intel"]');
      await page.tap('[data-mstk="tab:picks"]');
      await waitPanel(page);
      await page.waitForTimeout(300);
      await shot(page, 'phone-preview-near');
      const fit = await noSideScroll(page);
      const inside = await page.evaluate(() => { const box = document.getElementById('picksInner').getBoundingClientRect(), c = document.querySelector('#picksBody [data-pkl-sec="preview"]').getBoundingClientRect();
        return { cardInside: c.left >= box.left - 1 && c.right <= box.right + 1, flags: [...document.querySelectorAll('#picksBody [data-pkl-sec="preview"] .pkl-flag')].every((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.right <= box.right + 1; }) }; });
      check('手機：預告卡片（含做空候選和標籤）不用左右滑、沒有被切掉', fit.ok && inside.cardInside && inside.flags && (await pvRows(page, 'pv-alt')).length === 2, { fit, inside });
      await reloader(page, PV_CLOCK)(belowPreviewFixture(true));
      await shot(page, 'phone-preview-below');
      check('手機：月線下的預告（做空預告＋做多觀察＋離月線很近的提醒）也不用左右滑', (await noSideScroll(page)).ok && (await pvRows(page, 'pv-short')).length === 2, await noSideScroll(page));
      check('尾盤預告（手機）：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });

    // ---- 桌機工具列寬度（2026-12-04 獨立複查：多了第 21 顆之後，1560～1637px 寬的視窗最後一顆被擠出畫面） ----
    // ---- 2026-12-05 使用者：做空名單裡「不能當沖／處置中」的直接拿掉（後端拿掉，網頁寫出拿掉了哪幾檔、為什麼） ----
    await scenario('做空名單拿掉不能當沖', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(removedFixture()) });
      await openPanel(page);
      await shot(page, 'desktop-short-removed');
      const kept = await pvRows(page, 'picks'), gone = await secText(page, 'removed');
      check('做空名單：後端拿掉的不畫在名單上，標題寫剩下幾檔', kept.length === 1 && kept[0].code === '2317' && /今日做空名單（1 檔）/.test((await paneText(page)) || ''), { kept });
      check('名單下面寫出拿掉了哪幾檔、為什麼（處置中、停券不能先賣），不補下一名', !!gone && /拿掉 2 檔/.test(gone) && gone.includes('3008 大立光（處置中）') && gone.includes('1108 幸福') && /停券/.test(gone) && /不補下一名/.test(gone), gone);
      check('拿掉的那幾檔：寫明實盤成績記成「沒做」', !!gone && /實盤成績裡記成「沒做」/.test(gone), gone);
      const order = await page.evaluate(() => [...document.querySelectorAll('#picksBody .pkl-pane [data-pkl-sec]')].map((n) => n.dataset.pklSec).filter((k) => ['picks', 'removed', 'flag-note'].includes(k)));
      check('順序：名單 → 拿掉了哪幾檔 → 標示說明', JSON.stringify(order) === '["picks","removed","flag-note"]', order);
      const note = await noteOf(page, 'flag-note');
      check('做空名單的標示說明：改寫成「確定不能當沖的已經從名單拿掉」，不再寫「不會把股票從名單拿掉」', !!note && /確定不能現股當沖先賣的.*已經從名單拿掉/.test(note) && !/不會把股票從名單拿掉/.test(note), note);
      check('做空分頁的數字只算留下的', (await page.evaluate(() => { const i = document.querySelector('#picksBody [data-pkl-tab="short"] i'); return i ? i.textContent : null; })) === '1');
      await page.click('#picksBody [data-pkl-tab="long"]');
      const longNote = await noteOf(page, 'flag-note');
      check('做多那邊（觀察名單）的說明照舊：只標示、不會把股票從名單拿掉', !!longNote && /只標示、不會把股票從名單拿掉/.test(longNote), longNote);
      await page.click('#picksBody [data-pkl-tab="live"]');
      const liveRow = await page.evaluate(() => { const r = document.querySelector('#picksBody [data-pkl-sec="live"] [data-code="3008"]'); return r ? r.innerText : null; });
      check('實盤成績：被拿掉的那一列寫「沒做」和原因、右邊寫「不算」', !!liveRow && /沒做/.test(liveRow) && /不能現股當沖/.test(liveRow) && /不算/.test(liveRow), liveRow);
      const reload = reloader(page, CLOCK);
      await reload(removedFixture(true));
      const allText = await paneText(page), allGone = await secText(page, 'removed');
      check('全部被拿掉：寫「符合條件的 3 檔都不能現股當沖先賣」，不寫「沒有符合全部條件的股票」', !!allText && /今天符合條件的 3 檔都不能現股當沖先賣/.test(allText) && !/沒有符合全部條件/.test(allText) &&
        !!allGone && allGone.includes('2317 鴻海（券商標示不能當沖）'), (allText || '').slice(0, 400));
      check('全部被拿掉：做空分頁不顯示數字', (await page.evaluate(() => !document.querySelector('#picksBody [data-pkl-tab="short"] i'))) === true);
      await reload(flagFixture());
      const oldNote = await noteOf(page, 'flag-note');
      check('舊版後端（沒有 removed）：不畫「已經拿掉」那一段，說明照舊寫只標示', (await secCount(page, '[data-pkl-sec="removed"]')) === 0 && !!oldNote && /只標示、不會把股票從名單拿掉/.test(oldNote), oldNote);
      const broken = flagFixture();
      broken.flags = { status: 'error' };
      await reload(broken);
      const warn = await noteOf(page, 'flag-note');
      check('標示讀不到：提醒裡講確定不能當沖的這次也沒辦法先拿掉', !!warn && /沒辦法先拿掉/.test(warn), warn);
      const messy = removedFixture();
      messy.short.removed = [null, 5, 'a', { name: '沒代號' }, { code: '3008' }, { code: '2454', name: '聯發科', reason: 'whatever' }];
      await reload(messy);
      const messyText = (await secText(page, 'removed')) || '';
      check('拿掉的那一段資料亂掉：沒有代號的略過、沒有名稱只寫代號、看不懂的原因寫「不能現股當沖」，畫面上沒有 undefined／NaN／null', /拿掉 2 檔/.test(messyText) && messyText.includes('3008（處置中）') === false &&
        messyText.includes('3008（不能現股當沖）') && messyText.includes('2454 聯發科（不能現股當沖）') && !/undefined|NaN|null|\[object/.test((await paneText(page)) || ''), messyText);
      const notArray = removedFixture();
      notArray.short.removed = 'x';
      await reload(notArray);
      check('拿掉的那一段不是陣列：不畫那一段，名單照樣畫', (await secCount(page, '[data-pkl-sec="removed"]')) === 0 && (await pvRows(page, 'picks')).length === 1);
      const hostile = removedFixture();
      hostile.short.removed = [{ code: '<b>9</b>', name: '<img src=x onerror="window.__pwned=1">', rank: 2, reason: '<script>window.__pwned=1</script>' }];
      await reload(hostile);
      const hostileOut = await page.evaluate(() => { const n = document.querySelector('#picksBody [data-pkl-sec="removed"]'); return n ? { text: n.innerText, tags: n.querySelectorAll('img,script,b:not(:first-child)').length, pwned: !!window.__pwned } : null; });
      check('拿掉的那一段塞 HTML：當成字顯示，不會變成真的標籤', !!hostileOut && hostileOut.text.includes('<img src=x') && hostileOut.text.includes('<b>9</b>') && !hostileOut.pwned && !/script/.test(hostileOut.text), hostileOut);
      check('做空名單拿掉不能當沖：整個過程網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });
    await scenario('尾盤預告：拿掉不能當沖', async () => {
      const below = belowPreviewFixture(false);
      below.preview.short.picks = [below.preview.short.picks[0]];
      below.preview.short.removed = [{ code: '3008', name: '大立光', rank: 2, reason: 'disposition' }];
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(below), clock: PV_CLOCK });
      await openPanel(page);
      await shot(page, 'desktop-preview-removed');
      const shorts = await pvRows(page, 'pv-short'), gone = await secText(page, 'pv-short-removed'), card = (await secText(page, 'preview')) || '';
      check('尾盤預告（月線下）：拿掉的不畫在做空預告上，下面寫拿掉了哪一檔、為什麼', shorts.length === 1 && shorts[0].code === '2317' && !!gone && gone.includes('3008 大立光（處置中）') && /做空預告（1 檔）/.test(card), { shorts, gone });
      check('尾盤預告拿掉的：不講實盤成績（預告本來就不列入）', !!gone && !/實盤/.test(gone), gone);
      const reload = reloader(page, PV_CLOCK);
      const all = belowPreviewFixture(false);
      all.preview.short.picks = [];
      all.preview.short.removed = [{ code: '2317', name: '鴻海', rank: 1, reason: 'no' }, { code: '3008', name: '大立光', rank: 2, reason: 'disposition' }];
      await reload(all);
      const allCard = (await secText(page, 'preview')) || '';
      check('尾盤預告：做空全部被拿掉，寫「13:11 的時候符合條件的 2 檔都不能現股當沖先賣」，不寫「沒有符合全部條件」', /13:11 的時候符合條件的 2 檔都不能現股當沖先賣/.test(allCard) && !/沒有符合全部條件/.test(allCard) &&
        (await secCount(page, '[data-pkl-sec="pv-short-removed"]')) === 1, allCard.slice(0, 600));
      const near = nearAboveFixture([pvShort('2317', '鴻海', 1, 201.5, -3.36)]);
      near.preview.short.altRemoved = [{ code: '3008', name: '大立光', rank: 2, reason: 'shortSuspended' }];
      await reload(near);
      const alt = await pvRows(page, 'pv-alt'), altGone = await secText(page, 'pv-alt-removed');
      check('離月線很近的做空候選：拿掉的也寫出來（停券、不能先賣）', alt.length === 1 && alt[0].code === '2317' && !!altGone && altGone.includes('3008 大立光') && /停券/.test(altGone), { alt, altGone });
      await reload(nearAboveFixture());
      check('舊版後端（預告沒有 removed／altRemoved）：不畫拿掉的那一段', (await secCount(page, '[data-pkl-sec="pv-alt-removed"], [data-pkl-sec="pv-short-removed"]')) === 0 && (await pvRows(page, 'pv-alt')).length === 2);
      check('尾盤預告拿掉不能當沖：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });
    await scenario('桌機工具列 1560px', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1560, height: 900 }, fixture: json(OK) });
      const L = await tbOff(page);
      await shot(page, 'desktop-1560-toolbar');
      check('桌機 1560px：工具列 21 顆一排、全部都在畫面內（加之前 20 顆在這個寬度也是全部看得到）', L.n === 21 && L.rows === 1 && L.off.length === 0, L);
      check('桌機工具列 1560px：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });

    // ---- 做空名單：融資融券（券資比）晚上才公布 ----
    // 2026-12-04 獨立複查：下午出的做空名單，「券資比 30% 以下」那一條其實還沒辦法套用（上市約 21 點、上櫃約 22 點才有資料）。
    // 後端現在資料到了會自動重算，並用 short.ratioChecked 說這一條套用了沒有；面板要把「還沒套用」講清楚。
    await scenario('券資比還沒公布', async () => {
      const fx = belowFixture(); fx.final = false; fx.short.ratioChecked = false;
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(fx) });
      await openPanel(page);
      await shot(page, 'desktop-short-ratio-note');
      const note = () => page.evaluate(() => { const n = document.querySelector('#picksBody [data-pkl-sec="ratio-note"]'); return n ? n.innerText : null; });
      const picksN = () => page.evaluate(() => document.querySelectorAll('#picksBody [data-pkl-sec="picks"] [data-code]').length);
      const t0 = new Date(CLOCK).getTime();
      const reopenAt = async (sec, fixture) => {   // 過幾分鐘再打開（超過兩分鐘會重抓）
        api.current = json(fixture);
        await page.clock.setFixedTime(new Date(t0 + sec * 1e3));
        await page.evaluate(() => { closePicksPanel(); openPicksPanel(); });
      };
      let n = await note();
      check('做空名單、融資融券還沒到：寫明「券資比 30% 以下」還沒套用、資料到了會自動重算、下單前再回來看', (await activeTab(page)) === 'short' && (await picksN()) === 2 && !!n && n.includes('券資比 30% 以下') && /還沒套用/.test(n) &&
        /自動重算/.test(n) && /再回來看/.test(n), n);
      check('券資比提醒寫的是名單那一天的日期（12/04），不是「今天」：週末資料沒來的時候打開也不會講錯', !!n && n.includes('12/04 的融資融券') && !/今天的融資融券/.test(n), n);
      const arrived = clone(fx); arrived.short.ratioChecked = true; arrived.short.picks = [arrived.short.picks[0]];
      await reopenAt(181, arrived);
      await page.waitForFunction(() => document.querySelectorAll('#picksBody [data-pkl-sec="picks"] [data-code]').length === 1, null, { timeout: 6000 }).catch(() => {});
      check('融資融券到了、後端重算過：提醒拿掉，名單換成重算後的（剩 1 檔）', (await note()) === null && (await picksN()) === 1, { note: await note(), picks: await picksN() });
      const frozen = clone(fx); frozen.final = true;
      await reopenAt(362, frozen);
      await page.waitForFunction(() => !!document.querySelector('#picksBody [data-pkl-sec="ratio-note"]'), null, { timeout: 6000 }).catch(() => {});
      n = await note();
      check('到定案都沒等到融資融券：改成說定案時這一條沒有套用、放空前自己看券資比（不再說會重算）', !!n && /定案的時候/.test(n) && /沒有套用/.test(n) && /自己看/.test(n) && !/自動重算/.test(n), n);
      const empty = clone(fx); empty.short.picks = [];
      await reopenAt(543, empty);
      await page.waitForFunction(() => document.getElementById('picksBody').innerText.includes('今天沒有符合全部條件的股票'), null, { timeout: 6000 }).catch(() => {});
      check('名單本來就是空的：不用提醒券資比', (await note()) === null && (await bodyText(page)).includes('今天沒有符合全部條件的股票'), await note());
      const old = belowFixture(); old.final = false;
      await reopenAt(724, old);
      await page.waitForFunction(() => document.querySelectorAll('#picksBody [data-pkl-sec="picks"] [data-code]').length === 2, null, { timeout: 6000 }).catch(() => {});
      check('後端沒有給「套用了沒有」這個欄位：不亂提醒', (await note()) === null && (await picksN()) === 2, await note());
      check('券資比還沒公布：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });

    // ---- 面板一直開著（或手機分頁隔天才切回來） ----
    // 2026-12-04 獨立複查：原本名單一出來面板就不再更新，放到隔天早上還是昨晚定案前的版本；重抓失敗還會把好好的名單換成「讀不到」。
    await scenario('面板開著放著', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(OK) });
      await openPanel(page);
      const t0 = new Date(CLOCK).getTime();
      const at = (min, sec) => page.clock.setFixedTime(new Date(t0 + min * 60e3 + (sec || 0) * 1e3));
      const stale = () => page.evaluate(() => { const n = document.querySelector('#picksBody [data-pkl-sec="stale"]'); return n ? n.innerText : null; });
      const has = (word) => page.waitForFunction((w) => document.getElementById('picksBody').innerText.includes(w), word, { timeout: 6000 }).catch(() => {});
      await at(29);
      await page.waitForTimeout(2300);
      check('面板開著 29 分鐘：還不會重抓', api.hits === 1, { hits: api.hits });
      const v2 = clone(OK); v2.long.picks[0].name = '半小時後的名字';
      api.current = json(v2);
      await at(31);
      await has('半小時後的名字');
      check('面板開著超過 30 分鐘：自己重抓一次、換成新的（不用關掉重開）', api.hits === 2 && (await bodyText(page)).includes('半小時後的名字') && (await stale()) === null, { hits: api.hits, stale: await stale() });
      api.current = { status: 500, type: 'text/plain', body: 'Internal Server Error' };
      await at(62);
      await page.waitForFunction(() => !!document.querySelector('#picksBody [data-pkl-sec="stale"]'), null, { timeout: 6000 }).catch(() => {});
      await shot(page, 'desktop-stale-note');
      let note = await stale();
      check('重抓失敗：原本的名單留在畫面上，並寫明是幾點讀到的、可能不是最新、會自己再試', api.hits === 3 && (await panelState(page)) === 'ok' && (await bodyText(page)).includes('半小時後的名字') && !!note && note.includes('12/04 17:31') &&
        /不是最新/.test(note) && /再試/.test(note), { hits: api.hits, state: await panelState(page), note });
      await page.evaluate(() => { closePicksPanel(); openPicksPanel(); });
      await page.waitForTimeout(1300);
      note = await stale();
      check('後端還壞著時關掉重開：照樣看得到上次讀到的名單和那句提醒（不會整片變成「讀不到」）', api.hits === 4 && (await panelState(page)) === 'ok' && (await bodyText(page)).includes('半小時後的名字') && !!note && note.includes('12/04 17:31'),
        { hits: api.hits, state: await panelState(page), note });
      const v3 = clone(OK); v3.long.picks[0].name = '修好之後的名字';
      api.current = json(v3);
      await page.waitForTimeout(1500);
      check('重抓失敗後還沒滿一分鐘：不會一直重試', api.hits === 4, { hits: api.hits });
      await at(63, 40);
      await has('修好之後的名字');
      check('重抓失敗後每分鐘自己再試：後端好了就換成新的，提醒拿掉', api.hits === 5 && (await bodyText(page)).includes('修好之後的名字') && (await stale()) === null, { hits: api.hits, stale: await stale() });
      await page.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }));
      await at(100);
      await page.waitForTimeout(2300);
      check('分頁在背景（看不到）的時候不重抓，省請求數', api.hits === 5, { hits: api.hits });
      await page.evaluate(() => { delete document.hidden; });
      await page.waitForTimeout(2300);
      check('切回前景：馬上補抓一次', api.hits === 6, { hits: api.hits });
      check('面板開著放著：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });
    await scenario('開著跨過定案時間', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(OK), clock: '2026-12-07T08:20:00+08:00' });
      await openPanel(page);
      const t = await bodyText(page);
      check('定案前十分鐘打開：寫 12/07 08:30 定案，還沒說已定案', t.includes('12/07 08:30 定案') && !/已定案/.test(t) && api.hits === 1, { hits: api.hits, t: t.slice(0, 300) });
      await page.clock.setFixedTime(new Date('2026-12-07T08:30:30+08:00'));
      await page.waitForFunction(() => /已定案/.test(document.getElementById('picksBody').innerText), null, { timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(900);
      check('面板開著跨過 08:30：自己換成「已定案」，並向後端再確認一次名單', /已定案/.test(await bodyText(page)) && api.hits === 2, { hits: api.hits, t: (await bodyText(page)).slice(0, 300) });
      await page.waitForTimeout(2500);
      check('跨過定案時間之後：只確認那一次，不會一直重抓', api.hits === 2, { hits: api.hits });
      check('開著跨過定案時間：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });

    // ---- 定案時間到了，但後端那份是定案前算的 ----
    await scenario('定案時間', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(OK), clock: '2026-12-07T09:00:00+08:00' });
      await openPanel(page);
      const t = await bodyText(page);
      check('現在已經過了定案時間：就算後端那份寫還沒定案，也顯示已定案', /已定案/.test(t), t.slice(0, 400));
      const late = clone(OK); late.long.logged = false; late.final = true;
      api.current = json(late);
      await page.clock.setFixedTime(new Date('2026-12-07T09:03:01+08:00'));
      await page.evaluate(() => { closePicksPanel(); openPicksPanel(); });
      await page.waitForFunction(() => /不列入實盤成績/.test(document.getElementById('picksBody').innerText), null, { timeout: 6000 }).catch(() => {});
      check('名單第一次算出來就已經過了定案時間：寫明不列入實盤成績', /不列入實盤成績/.test(await bodyText(page)), (await bodyText(page)).slice(0, 500));
      check('定案時間：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });

    // ---- 還在等指數／還沒算 ----
    await scenario('等資料', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(PENDING) });
      await openPanel(page);
      await shot(page, 'desktop-pending');
      let t = await bodyText(page);
      check('等指數：寫出原因，不亮燈號、不出名單', (await panelState(page)) === 'pending' && t.includes('還在等加權指數的收盤資料') && !/月線之上|月線之下/.test(t) && (await page.evaluate(() => document.querySelectorAll('#picksBody [data-pkl-sec="picks"]').length)) === 0, t.slice(0, 300));
      check('等指數：還抱著的和實盤成績照樣看得到', t.includes('台積電') && (await page.evaluate(() => !!document.querySelector('#picksBody [data-pkl-tab="live"]'))), t.slice(0, 300));
      await page.click('#picksBody [data-pkl-tab="live"]');
      t = await bodyText(page);
      check('等指數：切到實盤成績看得到紀錄', t.includes('2026-11-16') && t.includes('54.5%'), t.slice(0, 300));
      api.current = json(PENDING_BARE);
      await page.clock.setFixedTime(new Date(new Date(CLOCK).getTime() + 61e3));
      await page.evaluate(() => { closePicksPanel(); openPicksPanel(); });
      await page.waitForFunction(() => document.getElementById('picksBody').innerText.includes('還沒算好'), null, { timeout: 6000 }).catch(() => {});
      t = await bodyText(page);
      check('後端還沒算過：只顯示原因那句話', (await panelState(page)) === 'pending' && t.includes('還沒算好') && !/undefined|null|NaN/.test(t), t.slice(0, 300));
      // 面板一直開著等：一分鐘後自己再問一次，資料到了自動換上（不用關掉重開）
      api.current = json(OK);
      const hitsBefore = api.hits;
      await page.waitForTimeout(1500);
      check('等資料時面板開著：還沒滿一分鐘不會再問', api.hits === hitsBefore, { hitsBefore, hits: api.hits });
      await page.clock.setFixedTime(new Date(new Date(CLOCK).getTime() + 125e3));
      await page.waitForFunction(() => { const w = document.querySelector('#picksBody [data-pkl-state]'); return !!w && w.dataset.pklState === 'ok'; }, null, { timeout: 6000 }).catch(() => {});
      check('等資料時面板開著：過一分鐘自己再問一次，名單出來就自動換上', (await panelState(page)) === 'ok' && api.hits === hitsBefore + 1 && /月線之上/.test(await bodyText(page)), { state: await panelState(page), hitsBefore, hits: api.hits });
      await page.clock.setFixedTime(new Date(new Date(CLOCK).getTime() + 400e3));
      await page.waitForTimeout(2300);
      check('名單已經出來之後：面板開著不會一直重抓', api.hits === hitsBefore + 1, { hitsBefore, hits: api.hits });
      check('等資料：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });

    // ---- 資料缺欄位、型別亂掉、惡意字串 ----
    for (const [label, fx] of [['只有 status', { status: 'ok' }], ['每個欄位型別都不對', WRONG_TYPES], ['裡層欄位型別不對', WRONG_INNER]]){
      await scenario('壞資料：' + label, async () => {
        const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(fx) });
        await openPanel(page);
        const seen = [];
        for (const tab of ['long', 'short', 'live']){
          await page.click('#picksBody [data-pkl-tab="' + tab + '"]', { timeout: 3000 });
          seen.push(await bodyText(page));
        }
        check('壞資料（' + label + '）：三張分頁都畫得出來、網頁沒有出錯', errors.length === 0 && seen.every((s) => s.trim().length > 20), errors.length ? errors : seen.map((s) => s.length));
        check('壞資料（' + label + '）：畫面上不會出現 undefined／NaN／[object Object]', !seen.some((s) => /undefined|NaN|\[object/.test(s)), seen.map((s) => (s.match(/.{0,30}(undefined|NaN|\[object).{0,30}/) || [''])[0]));
        await context.close();
      });
    }
    await scenario('惡意字串', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: json(hostileFixture()) });
      await openPanel(page);
      const texts = [];
      for (const tab of ['long', 'short', 'live']){ await page.click('#picksBody [data-pkl-tab="' + tab + '"]', { timeout: 3000 }); texts.push(await bodyText(page)); }
      await page.waitForTimeout(300);
      const state = await page.evaluate(() => ({ xss: window.__xss === undefined ? null : window.__xss, tags: document.querySelectorAll('#picksBody img, #picksBody script, #picksBody svg, #picksBody [onmouseover]').length }));
      check('惡意字串：當成文字顯示，沒有變成真的標籤、沒有執行', state.xss === null && state.tags === 0 && texts[0].includes('<img src=x') && texts[0].includes('<script>') && texts[2].includes('<img src=x') && errors.length === 0, { state, errors });
      await context.close();
    });

    // ---- 後端壞掉 ----
    await scenario('後端壞掉', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1440, height: 900 }, fixture: { status: 500, type: 'text/plain', body: 'Internal Server Error' } });
      await openPanel(page);
      await shot(page, 'desktop-error');
      let t = await bodyText(page);
      check('後端回 500：顯示讀不到、晚點再試，不是空白', (await panelState(page)) === 'error' && /讀不到|抓不到/.test(t) && /再試|再開/.test(t), t.slice(0, 200));
      api.current = json({ detail: 'Not Found' });
      await page.evaluate(() => { closePicksPanel(); openPicksPanel(); });
      await page.waitForTimeout(1500);
      t = await bodyText(page);
      check('後端回的不是名單資料（沒有 status）：一樣顯示讀不到，而且重開會再抓一次', (await panelState(page)) === 'error' && api.hits === 2 && !/undefined|NaN/.test(t), { hits: api.hits, t: t.slice(0, 200) });
      check('後端壞掉：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });

    // ---- 手機（新版看板） ----
    await scenario('手機新版看板', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 390, height: 844 }, touch: true, fixture: json(belowFixture()) });
      const shell = await page.evaluate(() => ({ on: !!(mShell && mShell.on), first: mShell.tbBtns && mShell.tbBtns[0] && mShell.tbBtns[0].label }));
      check('手機：新版看板開著，捷徑第一顆是「每日名單」', shell.on && shell.first === '每日名單', shell);
      await page.tap('[data-mt="intel"]');
      const pills = await page.evaluate(() => [...document.querySelectorAll('[data-mstk^="tab:"]')].map((b) => b.dataset.mstk + '=' + b.textContent.trim()));
      const dup = await page.evaluate(() => [...document.querySelectorAll('.m-grid .m-sc')].filter((b) => b.textContent.includes('每日名單')).length);
      check('手機選股頁：上面那排有「每日名單」，下面「其他研究工具」不重複列', pills.includes('tab:picks=每日名單') && dup === 0, { pills, dup });
      await page.tap('[data-mstk="tab:picks"]');
      await waitPanel(page);
      await page.waitForTimeout(300);
      await shot(page, 'phone-short');
      const top = await page.evaluate(() => { const el = document.elementFromPoint(195, 300); return !!(el && el.closest('#picksModal')); });
      check('手機：點「每日名單」開面板，面板蓋在最上面', top && !(await modalHidden(page)));
      check('手機：預設做空名單、兩檔都在', (await activeTab(page)) === 'short' && (await page.evaluate(() => document.querySelectorAll('#picksBody [data-pkl-sec="picks"] [data-code]').length)) === 2);
      const fit = [];
      for (const tab of ['short', 'long', 'live']){
        await page.tap('#picksBody [data-pkl-tab="' + tab + '"]');
        await page.waitForTimeout(150);
        fit.push({ tab, ...(await noSideScroll(page)) });
        await shot(page, 'phone-' + tab);
      }
      check('手機：三張分頁都不用左右滑（寬度放得下）', fit.every((f) => f.ok), fit);
      const tabsBox = await page.evaluate(() => { const r = document.querySelector('#picksBody [data-pkl-tab="live"]').getBoundingClientRect(); return { right: r.right, w: window.innerWidth, h: r.height }; });
      check('手機：分頁按鈕都在畫面內，手指點得到（高度 ≥ 36px）', tabsBox.right <= tabsBox.w && tabsBox.h >= 36, tabsBox);
      await page.tap('#picksClose');
      check('手機：按 ✕ 關掉', await modalHidden(page));
      check('手機新版看板：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });

    // ---- 舊版版面的下方工具列（手機直放、平板橫放） ----
    const tbLayout = (page) => page.evaluate(() => {
      const tb = document.getElementById('toolbarBottom'), W = tb.getBoundingClientRect();
      const bs = [...tb.querySelectorAll('.tb-btn')].map((b) => { const r = b.getBoundingClientRect(); return { label: b.dataset.label, top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) }; });
      const tops = [...new Set(bs.map((b) => b.top))].sort((a, b) => a - b);
      return { width: Math.round(W.width), height: Math.round(W.height), bottomGap: Math.round(window.innerHeight - W.bottom), rows: tops.map((t) => bs.filter((b) => b.top === t).map((b) => b.label)), first: bs[0], second: bs[1],
        tbh: getComputedStyle(document.documentElement).getPropertyValue('--tb-h').trim(), coarse: matchMedia('(pointer: coarse)').matches, sideScroll: tb.scrollWidth > tb.clientWidth + 1 };
    });
    await scenario('舊版手機工具列', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 390, height: 844 }, touch: true, query: '?shell=0', fixture: json(OK) });
      const L = await tbLayout(page);
      await shot(page, 'classic-phone-toolbar');
      check('舊版手機工具列：「每日名單」自己一整排在最上面，原本 20 顆照舊 4 顆一排 5 排', L.rows.length === 6 && L.rows[0].length === 1 && L.rows[0][0] === '每日名單' && L.first.w >= L.width - 2 &&
        L.rows.slice(1).every((r) => r.length === 4) && L.rows[1][0] === '選股模型' && !L.sideScroll, L);
      check('舊版手機工具列：貼齊畫面底、量到的高度有寫回去（內容不會被擋住）', L.bottomGap === 0 && L.tbh === L.height + 'px', { bottomGap: L.bottomGap, tbh: L.tbh, height: L.height });
      await page.tap('#toolbarBottom .tb-btn[data-label="每日名單"]');
      await waitPanel(page);
      check('舊版手機：點工具列「每日名單」開面板', !(await modalHidden(page)) && (await noSideScroll(page)).ok);
      check('舊版手機工具列：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });
    await scenario('舊版平板橫放工具列', async () => {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1180, height: 820 }, touch: true, query: '?shell=0', fixture: json(OK) });
      const L = await tbLayout(page);
      await shot(page, 'classic-tablet-toolbar');
      check('舊版平板橫放工具列：剛好兩排（不會多出第三排），「每日名單」佔兩格在最前面', L.coarse && L.rows.length === 2 && L.rows[0][0] === '每日名單' && L.rows[0].length === 10 && L.rows[1].length === 11 &&
        Math.abs(L.first.w - 2 * L.second.w) <= 3 && !L.sideScroll, L);
      const wraps = await page.evaluate(() => [...document.querySelectorAll('#toolbarBottom .tb-btn .tb-sub')].map((sub) => {
        const main = sub.parentElement.firstChild, r = document.createRange();
        r.selectNodeContents(main);
        return { label: main.textContent, lines: r.getClientRects().length, subBelow: sub.getBoundingClientRect().top >= r.getBoundingClientRect().bottom - 1 };
      }));
      check('舊版平板橫放工具列：格子變窄後「創高黑龍（自動）」這種長名字不會從字中間斷開（括號那段自己一行）', wraps.length === 2 && wraps.every((w) => w.lines === 1 && w.subBelow), wraps);
      check('舊版平板橫放工具列：網頁沒有出錯', errors.length === 0, errors);
      await context.close();
    });
  } finally {
    await browser.close();
    server.close();
  }
  const bad = results.filter((r) => !r.ok);
  console.log('\n' + (results.length - bad.length) + ' / ' + results.length + ' 通過' + (bad.length ? '；沒過的：\n  - ' + bad.map((r) => r.name).join('\n  - ') : ''));
  process.exit(bad.length ? 1 : 0);
}
main().catch((err) => { console.error(err); process.exit(1); });
