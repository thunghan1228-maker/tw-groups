// 選股頁（/pick）的本機檢查（2026-12-23 使用者：新的選股版面——白底、左邊固定一張 K 線圖、右邊條件可以複選取交集＋名單、上下鍵換股）。
// 做法跟 broker_main_check.js 一樣：載入 src/index.js 產生的網頁，用 Playwright 當成正式站打開（/ 和 /pick 都回同一頁）；
// 籌碼、全市場法人、分點主力、選股模型、日線回手寫的假資料（96xx、94xx 是編的代號，數字也是編的）。
// 分K、回補那幾個網址一律擋下來回空的（編的代號不能真的問到後端），順便數：選股頁的圖（lite=1）不該問任何分K。
// 檢查：直接開 /pick、首頁按鈕、上一頁／下一頁、重新整理；條件的檔數、交集、「剩N」；名單排序；↑↓（主頁、圖裡面都收得到）、上一檔／下一檔、
// 連按只載最後一檔；圖內定 5 分K；多方／空方；存成我的條件、讀回來、刪掉；清除；主力算法切換；不動到盤後選股的設定；圖裡面不會再開一層選股頁；手機開 /pick 是手機的排法（2026-12-31 起，細節在 pick_mobile_check.js）。
// 2026-12-23 審查補的：圖上的營收卡要蓋在選股頁上面；資料在背景更新時選中的那檔不會自己跳走；籌碼沒讀到是「還在讀」不是 0 檔；換多空時不留另一邊的名單；
//   圖載得慢不會一直重來；開開關關瀏覽紀錄不會越疊越多；不問開盤量（813）、不問權證主力；RSI 版少一格不標三週期共振；
//   圖在日線時不抓分K；存壞的設定不當掉；手機切回舊版也不開、沒有按鈕；筆電寬度名單不被切掉。
// 2026-12-23 加「天燈（13・21・34・55）」一組（/api/lamp4）：八個條件的檔數、交集、空方換成地燈、只有天燈那份有的股票的名稱價位、
//   後端還在準備（warming）是「還在讀」、後端沒有這個功能（404）或關掉（off）整組不列（再問一次連不上也不會變回讀取中、裝好以後自己出現）、
//   重讀失敗留著舊的、讀得到以後突然 404 先留著舊的、10 分鐘才重讀、當天日K沒到齊標出來、分頁在背景不讀、手機不問；
//   天燈那份比籌碼新時收盤、漲跌用天燈那份的（比籌碼舊的不用）。
// 2026-12-23 中間那條線可以左右拖（M 段）：沒拖過版面不變；拖了兩邊跟著變、名單欄位看右欄實際多寬；兩邊各至少 380；
//   記住、重新整理還在；點兩下回原本；視窗變小右邊自己讓；存壞的寬度不理。
// 2026-12-23 「當天／前一天」整份名單一起換（O 段）：主力、外資、投信、收盤、漲跌、天燈都是那一天的；讀不到寫出來、不拿當天的混；切回來一模一樣；共用的資料不被改到。
// 2026-12-24 強勢股／弱勢股、買賣盤竭盡（Q 段，/api/band-board、/api/tick-runs）：每一條的門檻、欄位、亮燈的框、照竭盡時間排；盤中（位階那份比籌碼新）變三顆日期鈕、
//   收盤漲跌用盤中的；切前一天、前兩天是那一天的；那天沒有存的竭盡不列；後端沒有這兩個端點就整組不列（其他段都是這個狀態）。
// 2026-12-25 老師連三買、四樓梯、大主力前20（U 段，PART=q）：門檻看當天量、外資算到前一個交易日（切前一天就再往前一天）、法人還沒到也出得來、舊後端不列；前 20 名另外寫一份算法核對。
// 2026-12-27 老師連三買「上榜次數」排行（TW 段，接在 U 段後面，PART=q）：不是條件、每一天幾檔、上榜後／這一週的漲跌、總結那一行、換股、排序、上一週、空方、還在準備／讀不到、關掉回到原本的名單。
// 2026-12-25 營收・基本面（W 段，PART=q）：多方 9 條、空方 8 條、名單的「年增%」欄（跟「收集」共用那一格）、切前一天照舊用最新的、讀不到、還在算、還在讀。
// 2026-12-25 EPS・本益比（X 段，PART=q）：多方 10 條、空方 8 條、名單的「EPS」欄（跟「收集」「年增%」共用那一格：收集 → 年增% → EPS）、後端還沒有這幾欄就整排不列。
// 2026-12-25 收集派發（V 段，PART=q）：收集連3天／收集前20／派發連3天／派發前20、名單的「收集」欄、切前一天、來源比分點主力晚一天、讀不到、還在讀。
// 沒有列出來的 /api/ 網址一律回空的（不會問到正式站）：編的代號問到後端會留下紀錄（權證主力那個網址被問一次就登記 14 天）。
// 跑法：node build/assemble.js && node scripts/pick_page_check.js      要留截圖：SHOTS=/某個資料夾
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', PREV = '2026-12-16', SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){
  results.push(!!ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}
// ---- 假資料 ----
const uni = (name, fo, tr, x) => Object.assign({ name, group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: fo, trust: tr, dealer: 0, total: 0 }, close: 100, prevClose: 99, changePct: 1.01, volume: 10000, foreign: fo ? 500 : 0, trust: tr > 0 ? 300 : tr < 0 ? -300 : 0, dealer: 0, total: 800, mf: { net: 400, pct: 4 } }, x || {});
const chips = (date) => ({ status: 'ok', date, dates: [DATE, PREV], institutionalDates: [DATE, PREV], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: {
  '9601': uni('甲一', 4, 3, { close: 120, retail: -799, streak: { mf: 0, foreign: 4, trust: 3, dealer: 0, total: 0, retail: -5 } }), '9602': uni('乙二', 3, 0, { close: 80 }), '9603': uni('丙三', 0, 2, { close: 300 }), '9604': uni('丁四', 0, -2, { close: 45 }), '9605': uni('戊五', 3, 0, { close: 60 }) } });
// XQ 細產業（Y 段）：三個編的分類；甲、乙有一檔重複（9603），丙裡面有一檔沒有任何行情（9699）
const XQIC = { source: '測試', updated: '2026-12-05', indices: [
  { name: '甲類指標', code: 'I900001', members: [{ code: '9601', name: '甲一' }, { code: '9602', name: '乙二' }, { code: '9603', name: '丙三' }] },
  { name: '乙類指標', code: 'I900002', members: [{ code: '9603', name: '丙三' }, { code: '9604', name: '丁四' }, { code: '9607', name: '庚七' }] },
  { name: '丙類指標', code: 'I900003', members: [{ code: '9605', name: '戊五' }, { code: '9608', name: '辛八' }, { code: '9699', name: '沒行情' }] },
  { name: '丁類指標', code: 'I900004', members: [{ code: '9400', name: '路人0' }, { code: '9401', name: '路人1' }] }, { name: '戊類指標', code: 'I900005', members: [{ code: '9402', name: '路人2' }, { code: '9403', name: '路人3' }] },
  { name: '己類', code: 'I900006', members: [{ code: '9404', name: '路人4' }, { code: '9405', name: '路人5' }] }] };
const rank = (date) => ({ status: 'ok', date, markets: ['OTC', 'TSE'], rows: [{ code: '9607', name: '庚七', mkt: 'OTC', f: 0, t: 90, fs: 0, ts: 4, r: -91, rs: -4, f5: 0, t5: 0, c: 20, p: 0.5, v: 5000, g: '' }] });
const COLS = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'];
function broker(){
  const row = (name, st, d1, av, c) => [name, st, d1, d1 * 4, d1 * 8, d1 * 10, d1 * (c || 50) / 10, d1 * 4 * (c || 50) / 10, d1 * 8 * (c || 50) / 10, 2000, 10000, 20000, 40000, av, 90000, c || 50, 1.25];
  const rows = { '9601': row('甲一', 4, 900, 2000, 120), '9602': row('乙二', -3, -800, 2000, 80), '9603': row('丙三', 6, 700, 2000, 300), '9604': row('丁四', -4, -600, 2000, 45),
    '9605': row('戊五', 3, 500, 2000, 60), '9607': row('庚七', 5, 300, 2000, 20), '9608': row('辛八', 12, 1000, 2000, 70), '9609': row('壬九', 11, 990, 80, 30) };   // 9609 均量不到 500：不列
  for (let i = 0; i < 30; i++) rows[String(9400 + i)] = row('路人' + i, i < 12 ? 3 : 1, 200 - i, 2000, 40 + i);   // 前 12 檔也連買 3 天：名單夠長，才試得出連按
  return { status: 'ok', date: DATE, updated: DATE + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: COLS, rows };
}
// 前一個交易日的那一份：9603 主力還在賣、9604 還在買（跟當天相反），張數也不一樣
function brokerPrev(){
  const j = broker(); j.date = PREV; j.days = 44;
  const set = (code, st, d1) => { const r = j.rows[code]; r[1] = st; r[2] = d1; r[3] = d1 * 3; r[5] = d1 * 9; r[15] -= 1; };
  set('9601', 3, 650); set('9603', -2, -410); set('9604', 5, 220); set('9608', 11, 930);
  return j;
}
function chipsPrev(){
  const j = chips(PREV), s = j.stocks;
  Object.assign(s['9601'], { foreign: 210, trust: 77, close: 118, changePct: -0.8, volume: 6000, mf: { net: 150, pct: 2 } }); s['9601'].streak = { mf: 1, foreign: 3, trust: 2, dealer: 0, total: 0, retail: 1 }; s['9601'].retail = 12;
  Object.assign(s['9604'], { foreign: 0, trust: 333, close: 46, changePct: 2.2, mf: { net: -90, pct: 1 } }); s['9604'].streak = { mf: -1, foreign: 0, trust: 6, dealer: 0, total: 0 };
  return j;
}
const MODELS = { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [{ key: 't1', name: '測試模型', cat: 'chip', side: 'long', recent: [], picks: [{ code: '9603', name: '丙三', close: 300, pct: 1 }, { code: '9608', name: '辛八', close: 70, pct: 2 }] }] };
function dailyBars(code){   // 900 根日線（收盤跟代號有關，才分得出圖換了沒；夠長，RSI 版的月線那一格才算得出來；有漲有跌、最後一段往上）
  const base = (+code % 97) + 20, bars = [], N = 900;
  for (let i = 0; i < N; i++){ const d = new Date(Date.UTC(2026, 11, 16) - (N - 1 - i) * 86400000), c = Math.round((base + i * 0.05 + 8 * Math.sin((i - (N - 1)) / 40 + 0.5) + (i % 7) * 0.3) * 100) / 100; bars.push({ ts: d.toISOString().slice(0, 10) + 'T00:00:00+00:00', open: c - 0.5, high: c + 1, low: c - 1, close: c, volume: 1000 + i }); }
  return { status: 'ok', code, bars };
}
const MIN = /\/api\/(bars\/|bars1m\/|bars5range\/|bars1mrange\/|bars5ext\/|force-backfill\/|force5range\/|force1range\/)/;
// 隔日沖名單（機器人 813 要用）：前一個交易日兩檔，今天的報價都是破開盤、在跌 → 舊版這時候會去問 /api/open-volume（後端為它訂閱永豐、抓 1 分K）
const dtRow = (code, name, hold) => ({ code, name, mkt: 'TSE', close: 50, chg: -1, vol: 9000, net: hold, hold, todayPct: 10, pct: 12, lots: hold, two: false, brokers: [] });
const DAYTRADE = { status: 'ok', dates: [PREV, '2026-12-15'], day: { date: PREV, prev: '2026-12-15', updated: PREV + 'T23:00:00+08:00', branches: [], candidates: 2, rows: [dtRow('9602', '乙二', 900), dtRow('9604', '丁四', 700)] } };
const OPENQ = { quotes: { '9602': { name: '乙二', price: 78, open: 80, prevClose: 80, changePercent: -2.5 }, '9604': { name: '丁四', price: 44, open: 45, prevClose: 45, changePercent: -2.2 } }, quoteDate: DATE, quoteTime: '13:30:00' };

// 四組天燈（/api/lamp4）：n＝今天幾盞（＋天燈、−地燈）、prev＝上一次有亮燈那根幾盞、run＝連續幾根 4 盞、c5＝最近 5 根各幾盞、st＝四組各在哪一邊
const LAMP = () => ({ status: 'ok', date: DATE, windows: [13, 21, 34, 55], fields: ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st'], rows: [
  ['9601', '甲一', 120, 1.5, 2000, 4, 2, 1, [0, 0, 1, 2, 4], [1, 1, 1, 1]],          // 首次 4 天燈
  ['9603', '丙三', 300, 2, 2000, 4, 4, 5, [4, 4, 4, 4, 4], [5, 5, 5, 5]],            // 連續 5 根：不是首次
  ['9605', '戊五', 60, 0.5, 2000, 3, 4, 0, [4, 4, 0, 4, 3], [9, 9, 9, 9]],           // 今天 3 盞；最近 5 根裡 3 根是 4 盞
  ['9608', '辛八', 70, 1, null, 1, 0, 0, [0, 0, 0, 0, 1], [1, 0, 0, 0]],             // 均量還沒有：照列
  ['9609', '壬九', 30, 3, 80, 4, 0, 1, [0, 0, 0, 0, 4], [1, 1, 1, 1]],               // 均量不到 500：不列
  ['9650', '只有天燈', 55.5, 2.25, 900, 4, 1, 1, [0, 0, 0, 1, 4], [1, 1, 1, 1]],     // 籌碼、分點都沒有這一檔：名稱、價位用天燈那份的
  ['9602', '乙二', 80, -2, 2000, -4, -1, 1, [0, 0, 0, -1, -4], [-1, -1, -1, -1]],    // 首次 4 地燈
  ['9604', '丁四', 45, -1, 2000, -2, -4, 0, [0, -4, 0, 0, -2], [-1, -1, 3, 3]],
  ['9606', '己六', 10, 0, 2000, 0, 2, 0, [0, 0, 0, 0, 0], [7, 7, -3, -3]]] });

// 位階那份（/api/band-board）：[代號, 名稱, 收盤, 漲跌%, 量, 均量, 均量比, 位階, 前一天位階, 月斜, 帶寬是前一天幾倍, 喇叭, 券資比]
const BAND = (date, x) => Object.assign({ status: 'ok', date, live: false, session: false, asOf: null, fields: ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bwx', 'edge', 'ssr'], rows: [
  ['9601', '甲一', 121, 2, 5000, 2000, 2.5, 8.4, 7.6, 0.42, 1.0, 0, 25],            // 飆風、投信也買、券資比 25
  ['9603', '丙三', 301, 1, 5000, 2000, 1.2, 9, 7.4, 0.8, 1.0, 0, 30],               // 前一天位階 7：不是飆風
  ['9605', '戊五', 61, 6, 5000, 2000, 2.5, 12.3, 9, 1, 1.3, 1, 5],                  // 飆風＋多喇叭；投信沒買、券資比低
  ['9608', '辛八', 71, 4.9, 5000, 2000, 2.5, 11, 3, 0.35, 1.3, 1, 5],               // 漲不到 5%：不是多喇叭；月斜 0.35 → 0.4、前一天 3：不是飆風
  ['9602', '乙二', 79, -2, 900, 2000, 0.45, -9.2, -7.4, -0.86, 1.05, 1, null],      // 弱勢沿下軌（−9、−7、−0.9）
  ['9604', '丁四', 44, -6, 10000, 2000, 0.45, -8.1, -6, -0.5, 1.08, 1, null],       // 空喇叭；成交量跟籌碼那份一樣（主投賣出的分母）
  ['9650', '量少', 20, -7, 300, 900, 0.33, -8.6, -6, -0.5, 1.08, 1, null],          // 今天量不到 500、20 日均量夠：空喇叭看均量，照列
  ['9606', '己六', 10, 0, 900, 2000, 0.45, null, null, null, null, 0, null]] }, x);
const TICKS = (date, x) => Object.assign({ status: 'ok', date, live: false, asOf: null, fields: ['code', 'side', 'n', 'lots', 'amt', 'lit', 'price', 'time', 'xSide', 'xTime', 'xPrice', 'xn', 'xLots', 'xAmt', 'xBuy', 'xSell'], rows: [
  ['9601', 1, 12, 1350, 16000, 2, 121, '13:24:50', -1, '13:22:10', 120.5, 14, 300, 3600, 0, 2],
  ['9603', -1, 3, 800, 24000, 1, 301, '13:24:00', 1, '10:05:00', 303, 11, 90, 2700, 1, 0],
  ['9605', 0, 0, 0, 0, 0, 61, null, -1, '11:00:00', 60, 20, 500, 3000, 1, 3],
  ['9602', -1, 5, 20, 158, 0, 79, '13:20:00', 0, null, null, 0, 0, 0, 0, 0]] }, x);

// 前一天的各組名單（P 段）：跟當天那份故意不一樣
const PAST = {
  get models(){ const ks = MODELS.models.map((m) => m.key); return { status: 'ok', date: PREV, models: { [ks[0]]: [{ code: '9604', name: '測試9604', close: 51, pct: 2, why: {} }, { code: '9606', name: '測試9606', close: 33, pct: -1, why: {} }] }, mrl: { bull: [{ code: '9607', name: '測試9607', close: 20, pct: 1 }], bear: [], exitLong: [], exitShort: [] } }; },
  flip: { status: 'ok', tradeDate: PREV, phase: 'confirmed', market: { closeFinal: true }, signals: [{ code: '9605', name: '測試9605', kind: 'firstUp', status: 'confirmed', price: 79, closePrice: 79 }] },
  flipDay: { status: 'ok', tradeDate: DATE, phase: 'confirmed', market: { closeFinal: true }, signals: [{ code: '9601', name: '測試9601', kind: 'firstUp', status: 'confirmed', price: 120, closePrice: 120 }, { code: '9603', name: '測試9603', kind: 'firstUp', status: 'confirmed', price: 60, closePrice: 60 }] },
  own: (date, none) => ({ status: 'ok', date, dates: [DATE, PREV], runs: none ? {} : { ma20pbred: { '收盤': { stocks: date === PREV ? [{ c: '9607', n: '測試9607', px: 20, chg: 1 }] : [{ c: '9601', n: '測試9601', px: 120, chg: 1 }] } }, ma20bkblack: { '收盤': { stocks: [] } } } }),
  bot: { status: 'ok', date: PREV, b: [['強中強(888)', [['9604', '測試9604'], ['9608', '測試9608']]]],   // 其他名單那晚沒存到：不列
    s: [['新刀劍空(32)', [['9602', '測試9602']]]] },
  lamp: () => { const L = LAMP(), ix = L.fields.indexOf('n'), pi = L.fields.indexOf('prev'), ri = L.fields.indexOf('run'), ci = L.fields.indexOf('c5'); L.date = PREV; L.complete = true;
    const one = (code, n, prev, run, c5) => { const a = L.rows.find((x) => x[0] === code).slice(); a[ix] = n; a[pi] = prev; a[ri] = run; a[ci] = c5; return a; };
    L.rows = [one('9601', 4, 2, 1, [0, 0, 0, 2, 4]), one('9603', 4, 4, 5, [4, 4, 4, 4, 4]), one('9605', 4, 4, 2, [0, 4, 0, 4, 4])]; return L; }
};
async function newPage(browser, errs, st, opt, start, seed){
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1600, height: 950 }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, opt || {}));
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('seed')){ localStorage.setItem('stkPrefs', JSON.stringify({ side: 'b', min: 2, cdays: 3, cpct: 0 })); localStorage.setItem('chipAsof', 'day'); } sessionStorage.setItem('seed', '1'); } catch (_) {} });
  if (seed) await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('seed2')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('seed2', '1'); } catch (_) {} }, seed);
  await ctx.clock.install({ time: new Date('2026-12-17T14:30:00Z') });
  st.other = []; st.embed = 0;
  const html = await renderHome(), json = (o) => ({ contentType: 'application/json', body: JSON.stringify(o) });
  // 先掛的後比對：下面沒列的 /api/ 一律回空的，順便記是外框（P）還是圖（F）問的
  await ctx.route((u) => u.origin === O && u.pathname.startsWith('/api/'), (r) => { let child = false; try { child = !!r.request().frame().parentFrame(); } catch (_){} st.other.push((child ? 'F ' : 'P ') + new URL(r.request().url()).pathname); return r.fulfill(json({})); });
  await ctx.route('**/api/daytrade**', (r) => r.fulfill(json(DAYTRADE)));
  await ctx.route((u) => u.origin === O && u.pathname === '/xq-ic.json', (r) => { st.xqHits = (st.xqHits || 0) + 1; return st.xqBad ? r.fulfill({ status: 502, contentType: 'application/json', body: '{}' }) : r.fulfill(json(st.xq || XQIC)); });   // 選股頁的「XQ 細產業」：編的分類（不去讀正式站那一份）
  await ctx.route('**/api/open-quotes**', (r) => r.fulfill(json(OPENQ)));
  await ctx.route((u) => u.origin === O && (u.pathname === '/' || u.pathname === '/pick'), async (r) => { const u = new URL(r.request().url()); if (/embed=chart/.test(u.search)){ st.embed += 1; if (st.slow) await new Promise((x) => setTimeout(x, st.slow)); } return r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }); });
  await ctx.route('**/api/chips-daily**', (r) => r.fulfill(json(chips(new URL(r.request().url()).searchParams.get('date') || DATE))));
  await ctx.route('**/api/inst-rank**', (r) => r.fulfill(json(rank(new URL(r.request().url()).searchParams.get('date') || DATE))));
  await ctx.route('**/api/stock-models**', (r) => r.fulfill(json(MODELS)));
  await ctx.route('**/api/broker-main**', async (r) => { const pv = /[?]day=prev$/.test(r.request().url()); if (pv) st.bmPrev = (st.bmPrev || 0) + 1; if (pv && st.pvWait) await st.pvWait; return pv && st.pvBad ? r.fulfill({ status: 502, contentType: 'application/json', body: '{}' }) : r.fulfill(json(pv ? brokerPrev() : broker())); });
  if (st.twoDays){   // 兩天的數字不一樣（O 段）：外資、投信、收盤、逐筆主力
    await ctx.route('**/api/chips-daily**', (r) => { const day = new URL(r.request().url()).searchParams.get('date') || DATE; return st.cpBad && day === PREV ? r.fulfill({ status: 502, contentType: 'application/json', body: '{}' }) : r.fulfill(json(day === PREV ? chipsPrev() : chips(day))); });
    await ctx.route('**/api/inst-rank**', (r) => { const day = new URL(r.request().url()).searchParams.get('date') || DATE, j = rank(day); if (day === PREV) j.rows = [Object.assign({}, j.rows[0], { t: 40, ts: 3, c: 19, p: -1, v: 4000 })]; return r.fulfill(json(j)); });
  }
  if (st.past){
    st.ask = [];
    const Y = (r) => new URL(r.request().url()).searchParams, note = (k, d) => { if (d === PREV) st.ask.push(k); }, hold = async (d) => { if (st.past === 'wait' && d === PREV) await st.pastGo; }, no = st.past === 'none';
    await ctx.route('**/api/stock-models**', async (r) => { const d = Y(r).get('date'); note('models', d); await hold(d); return r.fulfill(json(d !== PREV || st.past === 'old' ? MODELS : no ? { status: 'none', date: PREV } : PAST.models)); });
    await ctx.route('**/api/flip-signals**', async (r) => { const d = Y(r).get('trade_date'); note('fl', d); await hold(d); return r.fulfill(json(d === PREV && st.past !== 'old' ? (no ? { status: 'ok', tradeDate: PREV, phase: 'none', signals: [] } : PAST.flip) : PAST.flipDay)); });
    await ctx.route('**/api/grail-radar**', async (r) => { const d = Y(r).get('date'); note('own', d); await hold(d); return r.fulfill(json(PAST.own(d === PREV && st.past !== 'old' ? PREV : DATE, d === PREV && no))); });
    await ctx.route('**/api/screener**', async (r) => { const d = Y(r).get('date'); note('scr', d); await hold(d); if (d === PREV && no) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"沒有這一天"}' }); return r.fulfill(json({ status: 'ok', date: d || DATE, rows: d === PREV ? [{ code: '9604', name: '測試9604', close: 51, chg: 2 }] : [{ code: '9601', name: '測試9601', close: 120, chg: 1 }, { code: '9605', name: '測試9605', close: 80, chg: 1 }] })); });
    await ctx.route('**/api/margin-call**', (r) => r.fulfill(json({ status: 'ok', date: Y(r).get('date') || DATE, rows: [] })));
    await ctx.route('**/api/patterns**', (r) => r.fulfill(json({ status: 'ok', date: Y(r).get('date') || DATE, rows: [{ code: Y(r).get('date') === PREV ? '9604' : '9601', patterns: { vcp: 1, hl: 1, w: 1, hs: 1 } }] })));
    await ctx.route('**/api/bot-lists**', async (r) => { const d = Y(r).get('date'); note('bot', d); await hold(d); return r.fulfill(json(d === PREV && st.past !== 'none' && st.past !== 'old' ? PAST.bot : { status: 'none' })); });
  }
  if (st.models) await ctx.route('**/api/stock-models**', (r) => r.fulfill(json(st.models)));
  if (st.market) await ctx.route('**/api/pick-lists**', (r) => r.fulfill(json({ status: 'ok', market: st.market })));
  // st.lampMode：'404'＝後端還沒有這個端點、'off'＝後端有但關掉、'502'＝後端連不上、'warming'＝後端剛開機還在準備、'bad'＝回了看不懂的東西、'part'＝那天的日K還沒到齊；沒給＝正常
  await ctx.route('**/api/lamp4**', async (r) => { const m = st.lampMode || 'ok', d = new URL(r.request().url()).searchParams.get('date');
    if (d && st.past && st.past !== 'old'){ st.ask.push('lamp'); if (st.past === 'wait') await st.pastGo; return r.fulfill(json(st.past === 'none' ? { status: 'none', date: d, count: 0, rows: [] } : PAST.lamp())); }
    if (d) return r.fulfill(json(Object.assign(LAMP(), { complete: true })));   // 後端還沒更新：不認得日期、回最新那份
    st.lamp = (st.lamp || 0) + 1;
    if (m === '404' || m === '502') return r.fulfill({ status: +m, contentType: 'application/json', body: '{"detail":"x"}' });
    return r.fulfill({ contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(m === 'warming' ? { status: 'warming', date: null, count: 0, rows: [] } : m === 'off' ? { status: 'off', date: null, count: 0, rows: [] } : m === 'bad' ? {} : m === 'part' ? Object.assign(LAMP(), { complete: false }) : Object.assign(LAMP(), { complete: true })) }); });   // no-store：不然瀏覽器把第一份留著，重讀那幾項問不到這裡
  // st.feed：這兩份要回什麼（(哪一份, 日期) => 內容 或 null＝404）；沒給＝後端還沒有這兩個端點
  for (const [k, u] of [['band', '**/api/band-board**'], ['tick', '**/api/tick-runs**']]) await ctx.route(u, (r) => { const d = new URL(r.request().url()).searchParams.get('date') || '', j = st.feed ? st.feed(k, d) : null; if (st.feed) (st.asked = st.asked || []).push(k + ':' + d); return j ? r.fulfill(json(j)) : r.fulfill({ status: 404, contentType: 'application/json', body: '{"detail":"Not Found"}' }); });
  await ctx.route('**/api/bars1d/**', (r) => { const code = new URL(r.request().url()).pathname.split('/').pop(); st.daily.push(code); return r.fulfill(json(dailyBars(code))); });
  await ctx.route('**/api/watch-quotes**', (r) => r.fulfill(json({ quotes: {} })));
  await ctx.route((u) => u.origin === O && MIN.test(u.pathname), (r) => { let child = false; try { child = !!r.request().frame().parentFrame(); } catch (_){} (child || st.top ? st.minute : st.home).push(new URL(r.request().url()).pathname); return r.fulfill(json({ status: 'ok', bars: [] })); });   // 首頁自己的機器人也會問分K（跟選股頁無關）：分開記
  if (st.more) await st.more(ctx);   // 這一段自己要多掛的假資料（後掛的先比對）
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await page.goto(O + (start || '/pick'), { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert{display:none !important}' });
  return { ctx, page };
}
// 頁面裡的小工具
const HELP = () => {
  window.T_wait = async () => { for (let i = 0; i < 100; i++){ if (STK.a.models && STK.a.chips && BMF.data && SPK.P && SPK.P.conds.every((c) => c.g !== BM_GRP || c.m)) return true; await new Promise((x) => setTimeout(x, 100)); } return false; };
  window.T_cond = (n) => { const c = SPK.P.conds.find((x) => x.n === n); return c && c.m ? [...c.m.keys()].sort() : null; };
  window.T_list = () => [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((tr) => tr.dataset.spkCode);
  // 2026-12-27 條件改成一頁一頁：畫面上只有現在那一頁的條件。T_tg＝切到某個條件（或某一組）在的那一頁；T_el＝那一顆；T_gls＝每一頁的小標（一頁一頁點過去收）；T_all(sel)＝每一頁符合的元素讀出來的東西
  window.T_twb = () => { document.querySelector('#sptTabs [data-spk-tab="main"]').click(); return document.querySelector('[data-twk-open]'); };   // 「上榜次數」在「主力籌碼」那一頁
  window.T_tg = (n) => { const t = (SPK.tabs || []).find((x) => x.rows.some((r) => (r[2] || {}).g === n || r[1].some((y) => y.n === n))); if (t && SPK.tab !== t.k) document.querySelector('#sptTabs [data-spk-tab="' + t.k + '"]').click(); return !!t; };
  window.T_el = (n) => { T_tg(n); return [...document.querySelectorAll('#spkConds [data-spk-c]')].find((x) => x.dataset.spkC === n) || null; };
  window.T_all = (fn) => { const k0 = SPK.tab, out = []; [...document.querySelectorAll('#sptTabs [data-spk-tab]')].map((b) => b.dataset.spkTab).forEach((k) => { if (SPK.tab !== k) document.querySelector('#sptTabs [data-spk-tab="' + k + '"]').click(); out.push(...fn()); const z = document.querySelector('[data-sts-off]'); if (z) z.click(); }); if (SPK.tab !== k0) document.querySelector('#sptTabs [data-spk-tab="' + k0 + '"]').click(); return out; };   // 經過「多方統計」它會一直開著：看完就按「關掉統計」
  window.T_gls = () => { const S = new Map(); (SPK.tabs || []).forEach((x) => x.rows.forEach((r) => { if ((r[2] || {}).g) S.set(r[0], r[2].g); })); return T_all(() => [...document.querySelectorAll('#spkConds .spk-gl')].map((x) => { const s = x.querySelector('small'), l = x.firstChild.textContent; return { t: S.get(l) || l, old: s ? s.textContent : '' }; })); };
  window.T_chip = (n) => { const el = T_el(n), m = el && /還剩 (\d+) 檔/.exec(el.title); return el ? { on: el.classList.contains('on'), n: +((el.querySelector('b') || {}).textContent || NaN), left: m ? +m[1] : null } : null; };
  window.T_tag = () => [...document.querySelectorAll('#spkSel .spk-tag:not(.gone) .tn')].map((x) => x.textContent);
  window.T_pos = () => (document.querySelector('.spk-pos') || {}).textContent || '';
  window.T_fr = () => { const f = document.getElementById('spkFrame'); try { const w = f.contentWindow, cs = w.chartStateForParent(); return { code: cs.code, tf: cs.tf, fell: cs.fell, bars: w.eval('currentChart.barsCode'), n: cs.n, lite: w.document.body.classList.contains('chart-lite'), pick: !!w.document.getElementById('spkPage'), src: String(w.location.href) }; } catch (e){ let u = ''; try { u = String(f.contentWindow.location.href); } catch (_){} return { err: String(e).slice(0, 80), src: u }; } };
};
const frOn = async (page, code) => { for (let i = 0; i < 80; i++){ const s = await page.evaluate(() => T_fr()); if (s.code === code && s.n > 0 && s.bars === code) return s;   // bars：K 棒真的是這一檔的了（換股票時 n 還是上一檔的）
    await page.waitForTimeout(150); } return page.evaluate(() => T_fr()); };

(async () => {
  const browser = await chromium.launch(), errs = [], st = { daily: [], minute: [], home: [] };
  const PART = process.env.PART || '';   // 太長，分兩半一起跑：PART=q 只跑最後的 Q 段、PART=a 跑其他的；沒給＝全部
  if (PART !== 'q'){
  // ===== A. 直接開 /pick =====
  const { ctx, page } = await newPage(browser, errs, st);
  await page.evaluate(HELP);
  await page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }).catch(() => {});
  const ready = await page.evaluate(() => T_wait());
  const a1 = await page.evaluate(() => ({ on: SPK.on, vis: !!document.getElementById('spkPage') && !document.getElementById('spkPage').hidden, body: document.body.classList.contains('spk-open'), path: location.pathname, title: document.title, side: SPK.side, sel: SPK.sel.b.slice(),
    homeHidden: getComputedStyle(document.getElementById('app')).display === 'none', bg: getComputedStyle(document.getElementById('spkPage')).backgroundColor }));
  check('直接開 /pick：選股頁打開、蓋住首頁、標題寫「選股」、白底', ready && a1.on && a1.vis && a1.body && a1.path === '/pick' && /^選股｜/.test(a1.title) && a1.homeHidden && /rgb\(243, 244, 246\)/.test(a1.bg), a1);
  const c3 = await page.evaluate(() => ({ cond: T_cond('主力連買3天'), list: T_list().slice().sort(), chip: T_chip('主力連買3天'), total: SPK.total, cnt: (document.querySelector('.spk-cnt') || {}).textContent }));
  check('第一次打開先點好「主力連買3天」：名單＝那份名單（均量不到 500 的不列、連賣的不列），檔數跟條件上的數字一樣',
    a1.sel.join() === '主力連買3天' && c3.cond && c3.list.join() === c3.cond.join() && ['9601', '9603', '9605', '9607', '9608'].every((c) => c3.list.includes(c)) && !c3.list.includes('9602') && !c3.list.includes('9609')
    && c3.chip && c3.chip.on && c3.chip.n === c3.list.length && c3.total === c3.list.length && c3.cnt === c3.list.length + ' 檔', c3);
  const list0 = await page.evaluate(() => T_list());
  const f1 = await frOn(page, list0[0]);
  const p1 = await page.evaluate(() => ({ code: SPK.code, pos: T_pos(), on: [...document.querySelectorAll('#spkList tr.on')].map((x) => x.dataset.spkCode) }));
  check('自動選第一檔：寫「第 1／N 檔」、那一列反白、左邊的圖開那一檔（內定 5 分K，2026-12-28 使用者；這支的假資料沒有分K，會自己退回日線）', p1.code === list0[0] && p1.pos === '第 1／' + list0.length + ' 檔' && p1.on.join() === list0[0] && f1.code === list0[0] && /&tf=m5/.test(f1.src) && f1.tf === 'daily' && f1.fell === true && f1.n > 0, { p1, f1 });
  check('左邊的圖：網址帶 compact=1、lite=1，圖裡面沒有再開一層選股頁', /embed=chart/.test(f1.src) && /compact=1/.test(f1.src) && /lite=1/.test(f1.src) && f1.lite === true && f1.pick === false, f1);
  // ↑↓
  const hid = []; page.on('request', (r) => { if (/\/api\/(margin-history|patterns\?codes=|dragon123|checkup)|\/api\/margin-call\?limit=5/.test(r.url()) && /embed=chart/.test(r.frame().url())) hid.push(r.url().replace(/^.*\/api\//, '')); });
  await page.keyboard.press('ArrowDown');
  const f2 = await frOn(page, list0[1]);
  const p2 = await page.evaluate(() => ({ code: SPK.code, pos: T_pos(), on: [...document.querySelectorAll('#spkList tr.on')].map((x) => x.dataset.spkCode) }));
  check('按 ↓：換下一檔，寫「第 2／N 檔」，圖跟著換；上一檔沒有分K 退回日線，不會害下一檔也變日線', p2.code === list0[1] && p2.pos === '第 2／' + list0.length + ' 檔' && p2.on.join() === list0[1] && f2.code === list0[1] && f2.n > 0 && f2.fell === true && (await page.evaluate(() => SPK.ktf)) === '', { p2, f2 });
  await page.waitForTimeout(300); check('換股票時，左邊的圖不抓畫面上沒有的東西（融資副圖、形態、斷頭價、123、評分）', !hid.length, hid);
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
  check('按 ↑ 回第一檔，已經在第一檔再按不動', (await page.evaluate(() => SPK.code)) === list0[0] && (await frOn(page, list0[0])).code === list0[0]);
  await page.frameLocator('#spkFrame').locator('body').click({ position: { x: 300, y: 500 } }).catch(() => {});
  await page.frameLocator('#spkFrame').locator('body').press('ArrowDown').catch(() => {});
  check('游標在圖裡面時按 ↓ 也換股', (await page.evaluate(() => SPK.code)) === list0[1] && (await frOn(page, list0[1])).code === list0[1], await page.evaluate(() => SPK.code));
  await page.locator('.spk-title').click();
  await page.waitForTimeout(400);   // 離上一次按鍵超過 0.3 秒，第一下才算「單獨按一下」
  const before = st.daily.length;
  for (let k = 0; k < 4; k++){ await page.keyboard.press('ArrowDown'); await page.waitForTimeout(40); }
  const f3 = await frOn(page, list0[5]);
  await page.waitForTimeout(600);
  const mid = st.daily.slice(before).filter((c) => [list0[2], list0[3], list0[4]].includes(c));
  check('連按四下 ↓：停在第 6 檔；第一下馬上換圖，中間那兩檔的圖不載', (await page.evaluate(() => SPK.code)) === list0[5] && f3.code === list0[5] && [...new Set(mid)].join() === list0[2], { code: await page.evaluate(() => SPK.code), f3: f3.code, mid });
  await page.locator('[data-spk-step="-1"]').click();
  const p4 = await page.evaluate(() => ({ code: SPK.code, pos: T_pos() }));
  await page.locator('#spkList tr[data-spk-code="' + list0[0] + '"]').click();
  const p5 = await page.evaluate(() => ({ code: SPK.code, prevDis: document.querySelector('[data-spk-step="-1"]').disabled, nextDis: document.querySelector('[data-spk-step="1"]').disabled }));
  check('「上一檔」按鈕、點名單的列都能換；第一檔時「上一檔」不能按', p4.code === list0[4] && p4.pos === '第 5／' + list0.length + ' 檔' && p5.code === list0[0] && p5.prevDis && !p5.nextDis && (await frOn(page, list0[0])).code === list0[0], { p4, p5 });
  // 交集、剩N
  const pre = await page.evaluate(() => ({ t: T_cond('投信買超'), left: T_chip('投信買超') }));
  const want2 = c3.cond.filter((c) => (pre.t || []).includes(c));
  await page.evaluate((n) => T_tg(n), '投信買超'); await page.locator('#spkConds [data-spk-c=\"投信買超\"]').click();
  const i2 = await page.evaluate(() => ({ list: T_list().slice().sort(), sel: SPK.sel.b.slice(), cnt: (document.querySelector('.spk-cnt') || {}).textContent, sl: (document.querySelector('.spk-sl') || {}).textContent, saved: JSON.parse(localStorage.getItem('spkPrefs') || '{}'), stk: [STK.min, STK.cdays, STK.cpct] }));
  check('再點「投信買超」：名單＝兩份的交集（甲一、丙三、庚七），點之前那顆上面的「剩N」就是這個數', want2.join() === '9601,9603,9607' && i2.list.join() === want2.join() && pre.left && pre.left.left === want2.length && i2.cnt === want2.length + ' 檔' && /已選 2 個條件/.test(i2.sl), { pre, i2, want2 });
  check('點的條件記在這台電腦（spkPrefs）；盤後選股自己的設定（至少幾個條件、連買天數）沒被動到', (i2.saved.sel && i2.saved.sel.b || []).join() === '主力連買3天,投信買超' && i2.stk.join() === '2,3,0', { saved: i2.saved, stk: i2.stk });
  // 排序
  await page.locator('#spkList th[data-spk-sort="price"]').click();
  const s1 = await page.evaluate(() => T_list());
  await page.locator('#spkList th[data-spk-sort="price"]').click();
  const s2 = await page.evaluate(() => T_list());
  check('點「收盤」表頭：由高到低（丙三 300、甲一 120、庚七 20），再點一下反過來', s1.join() === '9603,9601,9607' && s2.join() === '9607,9601,9603', { s1, s2 });
  // 存成我的條件
  await page.evaluate(() => { window.prompt = () => '測試組合'; });
  await page.locator('[data-spk-save]').click();
  const sv = await page.evaluate(() => condList());
  await page.locator('[data-spk-clear]').click();
  const cl = await page.evaluate(() => ({ sel: SPK.sel.b.slice(), txt: (document.querySelector('#spkList .spk-empty') || {}).textContent || '', code: SPK.code, hint: !document.getElementById('spkHint').hidden }));
  check('「存成我的條件」存起來；「清除」後名單空的、提示「點上面的條件」', sv.length === 1 && sv[0].n === '測試組合' && sv[0].side === 'b' && sv[0].c.join() === '主力連買3天,投信買超' && cl.sel.length === 0 && /點上面的條件/.test(cl.txt), { sv, cl });
  await page.locator('#spkAct [data-spk-menu]').click();
  const menu = await page.evaluate(() => ({ open: !document.getElementById('spkMenu').hidden, items: [...document.querySelectorAll('#spkMenu [data-spk-load]')].map((x) => x.textContent) }));
  await page.locator('#spkMenu [data-spk-load]').first().click();
  const ld = await page.evaluate(() => ({ sel: SPK.sel.b.slice(), list: T_list().slice().sort(), open: !document.getElementById('spkMenu').hidden }));
  check('「我的條件」選單列出剛存的，點了就套回來（選單收起來）', menu.open && menu.items.length === 1 && /測試組合/.test(menu.items[0]) && ld.sel.join() === '主力連買3天,投信買超' && ld.list.join() === want2.join() && !ld.open, { menu, ld });
  // 空方
  await page.locator('[data-spk-side="s"]').click();
  const sd = await page.evaluate(() => ({ side: SPK.side, sel: SPK.sel.s.slice(), list: T_list().slice().sort(), hasB: !!T_chip('主力連買3天'), hasS: !!T_chip('主力連賣3天') }));
  await page.locator('[data-spk-side="b"]').click();
  const bk = await page.evaluate(() => ({ side: SPK.side, sel: SPK.sel.b.slice() }));
  check('切「空方」：條件換成賣的那一組，先點好「主力連賣3天」（乙二、丁四）；切回多方，剛才點的還在', sd.side === 's' && sd.sel.join() === '主力連賣3天' && sd.list.join() === '9602,9604' && !sd.hasB && sd.hasS && bk.side === 'b' && bk.sel.join() === '主力連買3天,投信買超', { sd, bk });
  // 沒有交集、拿掉一個
  await page.evaluate((n) => T_tg(n), '測試模型'); await page.locator('#spkConds [data-spk-c=\"測試模型\"]').click();
  const e1 = await page.evaluate(() => ({ list: T_list(), txt: (document.querySelector('#spkList .spk-empty') || {}).textContent || '', n: SPK.total }));
  await page.locator('#spkSel .spk-tag i').nth(1).click();   // 拿掉「投信買超」
  const e2 = await page.evaluate(() => ({ sel: SPK.sel.b.slice(), list: T_list().slice().sort() }));
  check('三個條件一起：只剩丙三；按標籤上的 × 拿掉「投信買超」→ 丙三、辛八', e1.list.join() === '9603' && e2.sel.join() === '主力連買3天,測試模型' && e2.list.join() === '9603,9608', { e1, e2 });
  // 主力算法切換
  const m0 = await page.evaluate(() => ({ star: T_cond('連三買★三方共振'), th: [...document.querySelectorAll('#spkList th')].map((x) => x.textContent).join('|') }));
  await page.locator('[data-spk-main="mf"]').click();
  const m1 = await page.evaluate(() => ({ main: CHIP_MAIN, use: bmUse(), bmGrp: SPK.P.conds.some((c) => c.g === BM_GRP), star: T_cond('連三買★三方共振'), list: T_list().slice().sort(), th: [...document.querySelectorAll('#spkList th')].map((x) => x.textContent).join('|') }));
  await page.locator('[data-spk-main="bm"]').click();
  const m2 = await page.evaluate(() => ({ main: CHIP_MAIN, use: bmUse(), list: T_list().slice().sort() }));
  check('「主力用：逐筆大單」：只換連三買那一家的主力（甲一的三方共振沒了、表頭寫「主力(逐筆)」），老師主力那一組照舊；切回「老師分點」就回來',
    (m0.star || []).includes('9601') && /主力\(張\)/.test(m0.th) && m1.main === 'mf' && !m1.use && m1.bmGrp && !(m1.star || []).includes('9601') && /主力\(逐筆\)\(張\)/.test(m1.th) && m1.list.join() === '9603,9608' && m2.main === 'bm' && m2.use && m2.list.join() === '9603,9608', { m0, m1, m2 });
  if (SHOTS) await page.screenshot({ path: SHOTS + '/pick_check.png' });
  // 圖上的「營收卡」：是開在外框這一頁，要蓋在選股頁上面；開著的時候 ↑↓ 不換股，Esc 關掉以後照常
  const lR = await page.evaluate(() => T_list());
  await page.locator('#spkList tr[data-spk-code="' + lR[0] + '"]').click(); await frOn(page, lR[0]);
  await page.frameLocator('#spkFrame').locator('[data-kit-rev]').first().click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);
  const rc1 = await page.evaluate(() => { const rc = document.getElementById('rcModal'), el = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return { open: !!rc && !rc.hidden, top: !!(el && el.closest && el.closest('#rcModal')), z: rc ? getComputedStyle(rc).zIndex : '' }; });
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(450);
  const rc2 = await page.evaluate(() => SPK.code);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown');
  const rc3 = await page.evaluate(() => ({ open: !document.getElementById('rcModal').hidden, code: SPK.code }));
  check('圖上的「營收卡」鈕：卡片蓋在選股頁上面看得到；開著時 ↓ 不換股，Esc 關掉以後 ↓ 照常', rc1.open && rc1.top && rc2 === lR[0] && !rc3.open && rc3.code === lR[1], { rc1, rc2, rc3, lR });
  // 資料在背景更新、選中的那檔掉出名單：不會自己跳到第一檔（圖不動），標題列講一聲；按下一檔才換
  await frOn(page, lR[1]);
  const bg1 = await page.evaluate((code) => { const nm = (SPK.rows.find((r) => r.code === code) || {}).name || ''; const picks = STK.a.models.models[0].picks; window.T_keep = picks.slice(); STK.a.models.models[0].picks = picks.filter((x) => x.code !== code); spkRender(); return { nm, code: SPK.code, list: T_list(), bar: document.getElementById('spkStock').textContent, pos: T_pos(), hint: !document.getElementById('spkHint').hidden }; }, lR[1]);
  await page.waitForTimeout(500);
  const bg2 = await page.evaluate(() => T_fr().code);
  await page.keyboard.press('ArrowDown');
  const bg3 = await page.evaluate(() => { const c = SPK.code; STK.a.models.models[0].picks = window.T_keep; spkRender(); return c; });
  check('背景更新後選中的那檔掉出名單：選中的、左邊的圖都不動，標題列還是「代號 名稱」＋「已不在這份名單裡」；按 ↓ 才換到名單第一檔',
    bg1.code === lR[1] && !bg1.list.includes(lR[1]) && /已不在這份名單裡/.test(bg1.bar) && !!bg1.nm && bg1.nm !== lR[1] && bg1.bar.indexOf(lR[1] + ' ' + bg1.nm) === 0 && /共 1 檔/.test(bg1.pos) && !bg1.hint && bg2 === lR[1] && bg3 === bg1.list[0], { bg1, bg2, bg3 });
  // 籌碼那份這次沒讀到：連三買那幾個條件是「還在讀」（…），不是 0 檔；名單、圖留著
  const ch1 = await page.evaluate(() => { window.T_sel = SPK.sel.b.slice(); SPK.sel.b = ['連三買★三方共振']; spkRender(); const before = { code: SPK.code, n: SPK.rows.length };
    window.T_chips = STK.a.chips; STK.a.chips = null; STK.a.at = Date.now(); spkRender();
    const el = T_el('連三買★三方共振');
    const out = { before, code: SPK.code, n: SPK.rows.length, chip: el ? el.querySelector('b').textContent : null, txt: (document.querySelector('#spkList .spk-empty') || {}).textContent || '', hint: !document.getElementById('spkHint').hidden };
    STK.a.chips = window.T_chips; SPK.sel.b = window.T_sel; spkRender(); return out; });
  check('籌碼那份沒讀到：連三買的條件顯示「…」（還在讀）、名單和選中的那檔留著，不會變成「沒有符合的股票」', ch1.before.n > 0 && ch1.code === ch1.before.code && ch1.n === ch1.before.n && ch1.chip === '…' && /還在讀資料/.test(ch1.txt) && !ch1.hint, ch1);
  // 來源後到（分點主力還沒讀到時先用逐筆，到了才換）：名單真的換了才重挑；排序把選中的排到列出的那幾檔後面：不動、不說成「不符合了」
  const ks = await page.evaluate(() => {
    const real = window.spkRows, bm = BMF.data, sel0 = SPK.sel.b.slice(), out = {};
    let drop = '', cut = false;
    window.spkRows = (side, P, solo) => { if (solo) return real(side, P, solo); const R = real(side, P); if (drop && !R.pend){ R.rows = R.rows.filter((r) => r.code !== drop); if (!cut){ R.codes = (R.codes || []).filter((c) => c !== drop); R.total = R.rows.length; } } return R; };
    try {
      SPK.sel.b = ['測試模型'];
      BMF.data = null; SPK.code = ''; SPK.key = ''; spkRender();   // 分點主力還沒讀到
      out.c1 = SPK.code; out.n1 = SPK.rows.length;
      drop = out.c1; BMF.data = bm; spkRender();   // 讀到了、名單換了（剛才選的那檔不在裡面）
      out.c2 = SPK.code; out.first2 = SPK.rows.length ? SPK.rows[0].code : '';
      drop = ''; spkRender(); const cur = SPK.code, nm = (SPK.rows.find((r) => r.code === cur) || {}).name;
      drop = cur; cut = true; spkRender();   // 還符合，只是沒列出來
      out.c3 = SPK.code; out.cur = cur; out.nm = nm; out.bar3 = document.getElementById('spkStock').textContent;
    } finally { window.spkRows = real; BMF.data = bm; SPK.sel.b = sel0; }
    spkRender();
    return out; });
  check('分點主力後到：名單真的換了、剛才選的那檔不在裡面 → 重挑第一檔；選中的被排到列出的那幾檔後面 → 不動，標題列寫「排在前 300 檔以後」（不是「已不在」），名稱還在',
    !!ks.c1 && ks.n1 > 1 && !!ks.c2 && ks.c2 !== ks.c1 && ks.c2 === ks.first2 && ks.c3 === ks.cur && /排在前 300 檔以後/.test(ks.bar3) && !/已不在這份名單裡/.test(ks.bar3) && ks.bar3.indexOf(ks.cur + ' ' + ks.nm) === 0, ks);
  const tk = await page.evaluate(() => { const A = STK.a, keep = [A.chips, A.err, A.at]; A.chips = null; A.err = '讀取失敗'; A.at = Date.now() - 590e3; spkTick(); const out = { at0: A.at === 0, busy: !!A.busy }; A.chips = keep[0]; A.err = keep[1]; A.at = keep[2]; spkRender(); return out; });
  check('整個讀取失敗（有錯誤訊息）的時候：照原本 10 秒後重試，選股頁不搶著每 5 秒重讀一次', !tk.at0 && !tk.busy, tk);
  // 換多空時另一邊的條件還在讀：不留著這一邊的名單（不然 ↑↓ 會翻到畫面上沒有的名單）
  const sw1 = await page.evaluate(() => { window.T_rows = window.spkRows; window.spkRows = (side, P) => (side === 's' ? { sel: SPK.sel.s.slice(), gone: [], pend: true, codes: null, total: 0, rows: [] } : window.T_rows(side, P)); return SPK.rows.length; });
  await page.locator('[data-spk-side="s"]').click();
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(450);
  const sw2 = await page.evaluate(() => ({ side: SPK.side, n: SPK.rows.length, code: SPK.code, bar: document.getElementById('spkStock').textContent, hint: !document.getElementById('spkHint').hidden }));
  await page.evaluate(() => { window.spkRows = window.T_rows; });
  await page.locator('[data-spk-side="b"]').click();
  const sw3 = await page.evaluate(() => ({ side: SPK.side, code: SPK.code, list: T_list() }));
  check('切到空方、那邊的條件還在讀：多方的名單不留（標題列空的、↓ 不動）；切回多方照常選第一檔', sw1 > 0 && sw2.side === 's' && sw2.n === 0 && sw2.code === '' && /還沒有選股票/.test(sw2.bar) && sw2.hint && sw3.side === 'b' && sw3.code === sw3.list[0], { sw1, sw2, sw3 });
  await frOn(page, sw3.code);
  // 圖還在載入（慢的網路）：不要每 20 秒打斷重來；載到錯誤頁：隔一下才再試
  const e0 = st.embed;
  const sl = await page.evaluate(() => { const fr = document.getElementById('spkFrame'), keep = [fr._spkReady, fr._spkLoading, fr._spkAt, fr._spkCode, fr._spkFails];
    fr._spkReady = false; fr._spkLoading = true; fr._spkAt = Date.now() - 30000; fr._spkCode = ''; spkChartShow(); const a = fr._spkAt;
    fr._spkLoading = false; fr._spkFails = 2; fr._spkAt = Date.now() - 3000; spkChartShow(); const b = fr._spkLoading;
    fr._spkReady = keep[0]; fr._spkLoading = keep[1]; fr._spkAt = keep[2]; fr._spkCode = keep[3]; fr._spkFails = keep[4]; return { kept: Date.now() - a >= 30000, b }; });
  await page.waitForTimeout(300);
  check('圖載了 30 秒還沒好：不打斷重來；連兩次載到錯誤頁：3 秒內不再試', sl.kept && sl.b === false && st.embed === e0, { sl, embed: [e0, st.embed] });
  // 回首頁、按鈕、上一頁、重新整理
  const hl = await page.evaluate(() => history.length);
  await page.locator('[data-spk-close]').click();
  const h1 = await page.evaluate(() => ({ on: SPK.on, hidden: document.getElementById('spkPage').hidden, body: document.body.classList.contains('spk-open'), path: location.pathname, title: document.title, app: getComputedStyle(document.getElementById('app')).display, src: (() => { try { return String(document.getElementById('spkFrame').contentWindow.location.href); } catch (_){ return '?'; } })(), btn: !!document.getElementById('spkBtn') && document.getElementById('spkBtn').offsetParent !== null }));
  const hlA = await page.evaluate(() => ({ len: history.length, btn: getComputedStyle(document.getElementById('spkBtn')).display }));
  check('「回首頁」：選股頁關掉、網址回 /（直接用網址開的：不多疊一筆瀏覽紀錄）、標題改回來、首頁看得到、圖停掉；首頁上有「選股」按鈕', !h1.on && h1.hidden && !h1.body && h1.path === '/' && !/^選股｜/.test(h1.title) && h1.app !== 'none' && h1.src === 'about:blank' && h1.btn && hlA.len === hl && hlA.btn !== 'none', { h1, hl, hlA });
  await page.keyboard.press('ArrowDown');
  check('選股頁關著的時候 ↑↓ 不搶（首頁照常捲）', (await page.evaluate(() => SPK.on)) === false);
  await page.locator('#spkBtn').click();
  const h2 = await page.evaluate(async () => { await T_wait(); return { on: SPK.on, path: location.pathname, sel: SPK.sel.b.slice(), list: T_list().slice().sort() }; });
  check('首頁按「選股」：打開、網址變 /pick、上次點的條件還在', h2.on && h2.path === '/pick' && h2.sel.join() === '主力連買3天,測試模型' && h2.list.join() === '9603,9608', h2);
  const l2 = await page.evaluate(() => T_list());
  await frOn(page, l2[0]); await page.keyboard.press('ArrowDown'); await frOn(page, l2[1]);   // 圖載好、換過一檔以後再按上一頁
  await page.goBack({ waitUntil: 'commit', timeout: 8000 }).catch(() => {}); await page.waitForTimeout(400);
  const h3 = await page.evaluate(() => ({ on: SPK.on, path: location.pathname }));
  await page.goForward({ waitUntil: 'commit', timeout: 8000 }).catch(() => {}); await page.waitForTimeout(400);
  const h4 = await page.evaluate(() => ({ on: SPK.on, path: location.pathname }));
  check('瀏覽器上一頁按一下就關掉（圖載過、換過股票也一樣，不用按好幾下）、下一頁再打開', !h3.on && h3.path === '/' && h4.on && h4.path === '/pick', { h3, h4 });
  // 用按鈕開開關關：瀏覽紀錄不會越疊越多（以前關一次疊一筆，按上一頁又把選股頁打開）
  const hl0 = await page.evaluate(() => history.length);
  for (let k = 0; k < 3; k++){
    await page.locator('[data-spk-close]').click(); await page.waitForFunction(() => location.pathname === '/' && !SPK.on, null, { timeout: 5000 }).catch(() => {});
    await page.locator('#spkBtn').click(); await page.waitForFunction(() => location.pathname === '/pick' && SPK.on, null, { timeout: 5000 }).catch(() => {});
  }
  const hl1 = await page.evaluate(() => ({ len: history.length, on: SPK.on, path: location.pathname }));
  check('用按鈕關掉再打開三次：瀏覽紀錄沒有變多', hl1.len === hl0 && hl1.on && hl1.path === '/pick', { hl0, hl1 });
  // 選股頁上面開著營收卡按上一頁：跟著網址回首頁（營收卡也關掉），下一頁再回選股頁，圖照樣載得出來
  const l3 = await page.evaluate(async () => { await T_wait(); return T_list(); });
  await frOn(page, l3[0]);
  await page.frameLocator('#spkFrame').locator('[data-kit-rev]').first().click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  const rb0 = await page.evaluate(() => !document.getElementById('rcModal').hidden);
  await page.goBack({ waitUntil: 'commit', timeout: 8000 }).catch(() => {}); await page.waitForTimeout(400);
  const rb1 = await page.evaluate(() => ({ rc: !document.getElementById('rcModal').hidden, on: SPK.on, path: location.pathname }));
  await page.goForward({ waitUntil: 'commit', timeout: 8000 }).catch(() => {}); await page.waitForTimeout(400);
  const rb2 = await page.evaluate(() => ({ rc: !document.getElementById('rcModal').hidden, on: SPK.on, path: location.pathname, code: SPK.code }));
  const rb3 = await frOn(page, rb2.code);
  check('選股頁上面開著營收卡時按瀏覽器上一頁：營收卡關掉、回首頁；下一頁再回選股頁，圖照樣載得出來', rb0 && !rb1.rc && !rb1.on && rb1.path === '/' && !rb2.rc && rb2.on && rb2.path === '/pick' && rb3.code === rb2.code && rb3.n > 0, { rb0, rb1, rb2, rb3: { code: rb3.code, n: rb3.n } });
  await page.evaluate(() => sessionStorage.setItem('groupsSnap', JSON.stringify({ at: Date.now(), data: { groups: [{ name: '測試族群', stocks: [] }] } })));   // 首頁上次的報價還在：重新整理時不能先畫首頁
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert{display:none !important}' });
  await page.evaluate(HELP);
  await page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }).catch(() => {});
  const r1h = await page.evaluate(() => ({ seeded: !!(lastData && (lastData.snap || lastData.groups)), drew: homeBotPass.id }));
  check('在 /pick 重新整理：不先把整個首頁畫一次（首頁每一欄都會去問自己的資料，選股頁的要排隊）', r1h.seeded && r1h.drew === 0, r1h);
  const r1 = await page.evaluate(async () => { await T_wait(); return { on: SPK.on, sel: SPK.sel.b.slice(), sortK: SPK.sortK, sortAsc: SPK.sortAsc, list: T_list(), saved: condList().length }; });
  check('在 /pick 重新整理：照樣打開，條件、排序、存的組合都還在', r1.on && r1.sel.join() === '主力連買3天,測試模型' && r1.sortK === 'price' && r1.sortAsc === true && r1.list.join() === '9608,9603' && r1.saved === 1, r1);
  await page.locator('#spkAct [data-spk-menu]').click();
  const asked = []; const sayNo = (d) => { asked.push(d.message()); d.dismiss(); }; page.once('dialog', sayNo); await page.locator('#spkMenu [data-spk-del]').first().click(); const kept = await page.evaluate(() => condList().length); if (!(await page.locator('#spkMenu [data-spk-del]').first().isVisible())) await page.locator('#spkAct [data-spk-menu]').click();
  page.once('dialog', (d) => { asked.push(d.message()); d.accept(); }); await page.locator('#spkMenu [data-spk-del]').first().click();
  check('「我的條件」可以刪掉：先問一聲，按取消就留著', kept === 1 && (await page.evaluate(() => condList().length)) === 0 && asked.length === 2 && /刪除「/.test(asked[0]), { kept, asked });
  // 存的條件後來沒有了（改名、下架）：標出來、不當掉
  await page.evaluate(() => { SPK.sel.b = ['主力連買3天', '已經沒有的條件']; spkRender(); });
  const g1 = await page.evaluate(() => ({ gone: [...document.querySelectorAll('#spkSel .spk-tag.gone .tn')].map((x) => x.textContent), list: T_list().length }));
  check('點過的條件現在沒有了：標成劃掉的、其他條件照算', g1.gone.join() === '已經沒有的條件' && g1.list === c3.list.length, g1);
  check('選股頁的圖：內定 5 分K，問的是分K；一檔一檔翻不排主力回補', st.minute.length > 0 && !st.minute.some((x) => /force-backfill/.test(x)), st.minute.filter((x) => /force-backfill/.test(x)).slice(0, 6));
  await page.locator('[data-spk-side="s"]').click();
  await page.waitForFunction(() => { const c = SPK.P && SPK.P.conds.find((x) => /811/.test(x.n)); return !!(c && c.m); }, null, { timeout: 40000 }).catch(() => {});   // 重新整理後十幾秒，機器人名單才算得出隔日沖那幾份
  await page.waitForTimeout(7000);   // 再等一輪重算（舊的寫法這時候會去問開盤量）
  const bot = await page.evaluate(() => ({ names: SPK.P.conds.filter((c) => c.g === '機器人代碼').map((c) => c.n), n811: (() => { const c = SPK.P.conds.find((x) => /811/.test(x.n)); return c && c.m ? c.m.size : null; })() }));
  const ovq = st.other.filter((x) => /open-volume/.test(x));
  check('開著選股頁不問開盤量（機器人 813 要後端訂閱永豐 45 檔）：空方的機器人名單有 811、沒有 813，/api/open-volume 一次都沒問', bot.names.some((n) => /811/.test(n)) && bot.n811 === 2 && !bot.names.some((n) => /813/.test(n)) && ovq.length === 0, { bot, ovq });
  const wmf = st.other.filter((x) => /^F \/api\/warrant-mf\//.test(x));
  check('選股頁的圖不問權證主力（每問一檔後端就排一次 FinMind 回補）', wmf.length === 0, wmf.slice(0, 4));
  await ctx.close();

  // ===== B. 一般的圖（不是 lite）照舊會問分K：確認 lite 沒有影響到別的圖 =====
  const st2 = { daily: [], minute: [], home: [], top: true }, B = await newPage(browser, errs, st2, null, '/?embed=chart&code=9601&name=x&tf=daily&kver=boll&compact=1');
  await B.page.waitForTimeout(4000);
  const b1 = await B.page.evaluate(() => ({ lite: document.body.classList.contains('chart-lite'), pick: typeof SPK !== 'undefined' && SPK.on, lamps: document.querySelectorAll('.mtf-c').length }));
  check('一般的圖（網址沒有 lite=1）照舊：會問分K、權證主力、多週期燈號 8 顆都在、不會開選股頁', !b1.lite && !b1.pick && st2.minute.length > 0 && b1.lamps === 8 && st2.other.some((x) => /warrant-mf\/9601/.test(x)), { b1, minute: st2.minute.length, wmf: st2.other.filter((x) => /warrant/.test(x)) });
  await B.ctx.close();
  const st3 = { daily: [], minute: [], home: [], top: true }, C = await newPage(browser, errs, st3, null, '/pick?embed=chart&code=9601&name=x&tf=daily&kver=boll&compact=1&lite=1');
  await C.page.waitForTimeout(4000);
  const c1 = await C.page.evaluate(() => ({ lite: document.body.classList.contains('chart-lite'), pick: typeof SPK !== 'undefined' && SPK.on, lamps: [...document.querySelectorAll('.mtf-c')].map((x) => x.textContent.replace(/[↑↓→]/g, '')).join() }));
  check('選股頁的圖單獨開：不問分K、不問權證主力、燈號只留日、週、不會再開選股頁', c1.lite && !c1.pick && st3.minute.length === 0 && c1.lamps === '日,週' && !st3.other.some((x) => /warrant-mf/.test(x)), { c1, minute: st3.minute.slice(0, 4) });
  // 使用者自己在這張圖按 5 分：這一檔照一般的圖抓分K（別的週期的燈號也會亮）；外框叫它開日線時，那檔不問分K
  await C.page.locator('#cmMinBtn').click({ timeout: 5000 }).catch(() => {}); await C.page.locator('#cmMinPop [data-mtf="m5"]').click({ timeout: 5000 }).catch(() => {});
  await C.page.waitForTimeout(2500);
  const c2 = await C.page.evaluate(() => { const k = currentChart.tf; let skip = null; try { currentChart.tf = 'm5'; skip = chartLiteSkip('m1'); } catch (_){} currentChart.tf = k; return { skip }; });   // 圖自己在分K 時，別的週期照一般的圖抓
  const m5a = st3.minute.slice();
  await C.page.evaluate(() => openStockChart('9603', 'y', 'daily'));
  await C.page.waitForTimeout(3500);
  const c3b = await C.page.evaluate(() => ({ code: chartStateForParent().code, tf: chartStateForParent().tf, skip: typeof chartLiteSkip === 'function' ? chartLiteSkip('m1') : null }));
  check('選股頁的圖：使用者自己按 5 分，那一檔才問分K；外框叫它開日線，那檔一筆分K 都不問', c2.skip === false && m5a.length > 0 && m5a.every((p) => /\/9601$/.test(p)) && c3b.code === '9603' && c3b.tf === 'daily' && c3b.skip === true && !st3.minute.some((p) => /\/9603$/.test(p)), { c2, c3b, m5a: m5a.slice(0, 4), after: st3.minute.filter((p) => /9603/.test(p)) });
  await C.ctx.close();
  // RSI 版：選股頁沒抓 60 分 → 三格剩兩格，不能標「三週期共振」，第三格寫明沒有資料（不是一直「讀取中」）
  const st5 = { daily: [], minute: [], home: [], top: true }, R = await newPage(browser, errs, st5, null, '/pick?embed=chart&code=9601&name=x&tf=daily&kver=rsi&compact=1&lite=1');
  await R.page.waitForTimeout(4500);
  const r5 = await R.page.evaluate(() => { const m = rsiModel(); return { three: m.three.map((f) => f.tf + (f.ok ? '+' : '-')).join(), tri: m.reso.triStart.length, on: m.reso.tri.filter((x) => x).length, wait: /\|wait/.test(currentChart.rsiFrames.sig), t3: (document.getElementById('kitRsi3Sum') || {}).textContent || '', map: ((document.getElementById('kitRsimapBody') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 400) }; });
  check('RSI 版的選股頁圖：週、日兩格有資料、60 分沒抓 → 不標三週期共振、第三格寫「選股頁只抓日線」、決策表那一格寫「沒抓」（不是「…」讀取中）、不會每次重畫都重算', r5.three === 'week+,daily+,m60-' && r5.tri === 0 && r5.on === 0 && !r5.wait && /選股頁只抓日線/.test(r5.t3) && /60分 沒抓/.test(r5.map) && !/60分 …/.test(r5.map) && !/等小週期/.test(r5.map) && st5.minute.length === 0, r5);
  await R.ctx.close();
  // 存壞的設定（手動改過 localStorage）：不當掉
  const st6 = { daily: [], minute: [], home: [] }, X = await newPage(browser, errs, st6, null, '/pick', { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['constructor', '主力連買3天'], s: [] }, sortK: '__proto__', sortAsc: true }) });
  await X.page.evaluate(HELP);
  await X.page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }).catch(() => {});
  const x1 = await X.page.evaluate(async () => { await T_wait(); return { on: SPK.on, n: T_list().length, cond: (T_cond('主力連買3天') || []).length, gone: [...document.querySelectorAll('#spkSel .spk-tag.gone .tn')].map((x) => x.textContent) }; });
  check('存的設定裡有 constructor、__proto__ 這種怪名字：照樣列出名單（怪的那個當成「現在沒有的條件」），不會卡在讀取中', x1.on && x1.n > 0 && x1.n === x1.cond && x1.gone.join() === 'constructor', x1);
  // 名單不超出框：把每一列都換成真實資料會有的最寬的字（上萬張、連買十幾天、-KY 的名字）再量——測試資料的數字太短，量不出來
  const fit = async (w, h) => { await X.page.setViewportSize({ width: w, height: h }); await X.page.waitForTimeout(250); return X.page.evaluate(() => {
    const R = spkRows(SPK.side, SPK.P);
    R.rows = R.rows.map((r, k) => Object.assign({}, r, { name: '測試長名-KY', price: 4665, pct: -9.99, val: 211.7, mf: -12523 - k, mst: -12, m5: 133660, fi: -112523, fst: -13, ti: 115485, tst: 13, rt: -112962, rst: -13, m20: 135655, msh: -16.62 }));
    const box = document.getElementById('spkList'); box.innerHTML = spkListHtml(R);
    const t = box.querySelector('table'), th = [...t.querySelectorAll('th')].filter((x) => getComputedStyle(x).display !== 'none');
    t.style.width = 'auto'; const nat = t.offsetWidth; t.style.width = '';   // 表格本來就會撐滿框，要量它自己需要多寬
    return { box: box.clientWidth, nat, stick: (() => { box.scrollLeft = 9999; const a = t.rows[1].children[2].getBoundingClientRect(), b = box.getBoundingClientRect(), z = t.rows[1].lastElementChild.getBoundingClientRect(), ok = box.scrollLeft > 0 && a.left >= b.left - 1 && a.right < b.right && z.right <= b.right + 1; box.scrollLeft = 0; return ok; })(), cols: th.length, fr: document.getElementById('spkFrame').clientWidth }; }); };
  const w19 = await fit(1920, 1000), w16 = await fit(1600, 950), w15 = await fit(1536, 800), w13 = await fit(1366, 768);
  const colsOk = (o) => o.nat <= o.box || o.stick;   // 2026-12-27 使用者：每一個條件、每一種寬度都是同一套欄位；放不下就左右捲（捲到底看得到最後一欄、股名還固定在最左邊）
  // 點了收集／派發那幾條多一欄「收集」（2026-12-25）：一樣塞最寬的字量
  const fitC = async (w, h) => { await X.page.setViewportSize({ width: w, height: h }); await X.page.waitForTimeout(250); return X.page.evaluate(() => {
    const R = spkRows(SPK.side, SPK.P); R.cc = true;
    R.rows = R.rows.map((r, k) => Object.assign({}, r, { name: '測試長名-KY', price: 4665, pct: -9.99, val: 211.7, mf: -12523 - k, mst: -12, m5: 133660, fi: -112523, fst: -13, ti: 115485, tst: 13, rt: -112962, rst: -13, m20: 135655, msh: -16.62, bcv: -1234, bcs: -12 }));
    const box = document.getElementById('spkList'); box.innerHTML = spkListHtml(R);
    const t = box.querySelector('table'), th = [...t.querySelectorAll('th')].filter((x) => getComputedStyle(x).display !== 'none').map((x) => x.textContent.replace(/[▲▼]/, ''));
    t.style.width = 'auto'; const nat = t.offsetWidth; t.style.width = '';
    return { box: box.clientWidth, nat, stick: (() => { box.scrollLeft = 9999; const a = t.rows[1].children[2].getBoundingClientRect(), b = box.getBoundingClientRect(), z = t.rows[1].lastElementChild.getBoundingClientRect(), ok = box.scrollLeft > 0 && a.left >= b.left - 1 && a.right < b.right && z.right <= b.right + 1; box.scrollLeft = 0; return ok; })(), th: th.join('|'), small: t.querySelector('td.spk-bcv small').offsetWidth > 0 }; }); };
  const c19 = await fitC(1920, 1000), c16 = await fitC(1600, 950), c15 = await fitC(1536, 800), c13 = await fitC(1366, 768);
  check('多一欄「收集」時基本欄位一個都不少（塞最寬的字量）：1920 寬全部放得下；窄的左右捲、股名固定在左邊',
    [c19, c16, c15, c13].every((o) => colsOk(o) && o.small ) && c19.nat <= c19.box && [c19, c16, c15].every((o) => o.th === '#|代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|收集|主力20日|5日占%') && c13.th === '代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|收集|主力20日|5日占%', { c19, c16, c15, c13 });
  // 點了營收那一組多一欄「年增%」（2026-12-25）：跟「收集」共用那一格，一樣塞最寬的字量
  const fitR = async (w, h) => { await X.page.setViewportSize({ width: w, height: h }); await X.page.waitForTimeout(250); return X.page.evaluate(() => {
    const R = spkRows(SPK.side, SPK.P); R.cc = true; R.xk = 'rv';
    R.rows = R.rows.map((r, k) => Object.assign({}, r, { name: '測試長名-KY', price: 4665, pct: -9.99, val: 211.7, mf: -12523 - k, mst: -12, m5: 133660, fi: -112523, fst: -13, ti: 115485, tst: 13, rt: -112962, rst: -13, m20: 135655, msh: -16.62, rvo: { ym: '2026-11', yoy: -1234.6, revScore: 5, mom: -12.3, cumYoy: 45.6 } }));
    const box = document.getElementById('spkList'); box.innerHTML = spkListHtml(R);
    const t = box.querySelector('table'), th = [...t.querySelectorAll('th')].filter((x) => getComputedStyle(x).display !== 'none').map((x) => x.textContent.replace(/[▲▼]/, ''));
    t.style.width = 'auto'; const nat = t.offsetWidth; t.style.width = '';
    return { box: box.clientWidth, nat, stick: (() => { box.scrollLeft = 9999; const a = t.rows[1].children[2].getBoundingClientRect(), b = box.getBoundingClientRect(), z = t.rows[1].lastElementChild.getBoundingClientRect(), ok = box.scrollLeft > 0 && a.left >= b.left - 1 && a.right < b.right && z.right <= b.right + 1; box.scrollLeft = 0; return ok; })(), th: th.join('|'), small: t.querySelector('td.spk-bcv small').offsetWidth > 0, cell: t.querySelector('td.spk-bcv').textContent }; }); };
  const r19 = await fitR(1920, 1000), r16 = await fitR(1600, 950), r15 = await fitR(1536, 800), r13 = await fitR(1366, 768);
  check('多一欄「年增%」時基本欄位一個都不少（塞最寬的字量）：1920 寬全部放得下；窄的左右捲、股名固定在左邊',
    [r19, r16, r15, r13].every((o) => colsOk(o) && o.small && o.cell === '-1,235分5.0') && r19.nat <= r19.box && [r19, r16, r15].every((o) => o.th === '#|代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|年增%|主力20日|5日占%') && r13.th === '代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|年增%|主力20日|5日占%', { r19, r16, r15, r13 });
  // 點了 EPS 那一組多一欄「EPS」（2026-12-25）：同一格，一樣塞最寬的字量（近 4 季 EPS 上百元、本益比上千倍）
  const fitE = async (w, h) => { await X.page.setViewportSize({ width: w, height: h }); await X.page.waitForTimeout(250); return X.page.evaluate(() => {
    const R = spkRows(SPK.side, SPK.P); R.cc = true; R.xk = 'ep';
    R.rows = R.rows.map((r, k) => Object.assign({}, r, { name: '測試長名-KY', price: 4665, pct: -9.99, val: 211.7, mf: -12523 - k, mst: -12, m5: 133660, fi: -112523, fst: -13, ti: 115485, tst: 13, rt: -112962, rst: -13, m20: 135655, msh: -16.62, rvo: { epsQ: '2026Q3', eps: -60.55, epsLY: 40, eps4: -168.52, epsHi: -1, pe: 1234, dy: 12.34, pbr: 25.5 } }));
    const box = document.getElementById('spkList'); box.innerHTML = spkListHtml(R);
    const t = box.querySelector('table'), th = [...t.querySelectorAll('th')].filter((x) => getComputedStyle(x).display !== 'none').map((x) => x.textContent.replace(/[▲▼]/, ''));
    t.style.width = 'auto'; const nat = t.offsetWidth; t.style.width = '';
    return { box: box.clientWidth, nat, stick: (() => { box.scrollLeft = 9999; const a = t.rows[1].children[2].getBoundingClientRect(), b = box.getBoundingClientRect(), z = t.rows[1].lastElementChild.getBoundingClientRect(), ok = box.scrollLeft > 0 && a.left >= b.left - 1 && a.right < b.right && z.right <= b.right + 1; box.scrollLeft = 0; return ok; })(), th: th.join('|'), small: t.querySelector('td.spk-bcv small').offsetWidth > 0, cell: t.querySelector('td.spk-bcv').textContent }; }); };
  const e19 = await fitE(1920, 1000), e16 = await fitE(1600, 950), e15 = await fitE(1536, 800), e13 = await fitE(1366, 768);
  check('多一欄「EPS」時基本欄位一個都不少（塞最寬的字量）：1920 寬全部放得下；窄的左右捲、股名固定在左邊',
    [e19, e16, e15, e13].every((o) => colsOk(o) && o.small && o.cell === '-168.5益999+') && e19.nat <= e19.box && [e19, e16, e15].every((o) => o.th === '#|代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|EPS|主力20日|5日占%') && e13.th === '代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|EPS|主力20日|5日占%', { e19, e16, e15, e13 });
  check('名單每一種寬度都是同一套 14 欄（每一格都塞最寬的字來量；1366 只收掉 #）：1920、1600 全部放得下；再窄左右捲、股名固定在左邊；圖至少 600 寬',
    w19.cols === 14 && w16.cols === 14 && w15.cols === 14 && w13.cols === 13 && [w19, w16, w15].every((o) => o.nat <= o.box) && colsOk(w13) && [w19, w16, w15, w13].every((o) => o.fr >= 600), { w19, w16, w15, w13 });
  const hs = await X.page.evaluate(() => { const box = document.getElementById('spkList'); box._h = ''; SPK.sortK = ''; spkRender(); const base = T_list().join(); SPK.sortK = 'msh'; SPK.sortAsc = true; spkRender(); const th = document.querySelector('#spkList th.on'); return { base, narrow: T_list().join(), on: th && getComputedStyle(th).display !== 'none' ? th.dataset.spkSort : '' }; });   // 現在 1366 寬；on＝看得到的排序箭頭標在哪一欄
  await X.page.setViewportSize({ width: 1920, height: 1000 }); await X.page.waitForTimeout(250);
  const hs2 = await X.page.evaluate(() => { spkRender(); const th = document.querySelector('#spkList th.on'); return { on: !!th && getComputedStyle(th).display !== 'none', txt: th ? th.textContent : '', wide: T_list().join() }; });
  check('存的排序欄是「5日占%」：寬的、窄的螢幕都有這一欄，都照它排（以前窄的不列、改照成交值）', hs.on === 'msh' && hs.narrow !== hs.base && hs.narrow === hs2.wide && hs2.on && /5日占%/.test(hs2.txt), { hs, hs2 });
  await X.ctx.close();

  // ===== C. 手機：開 /pick 是手機的排法（2026-12-31 以前不開）；切回舊版的不開 =====
  const st4 = { daily: [], minute: [], home: [] }, M = await newPage(browser, errs, st4, Object.assign({}, devices['iPhone 13'], { viewport: { width: 390, height: 844 } }), '/pick');
  await M.page.waitForTimeout(3000);
  const mb = await M.page.evaluate(() => ({ on: typeof SPK !== 'undefined' && SPK.on, cls: (document.getElementById('spkPage') || {}).className || '', shell: (() => { try { return mShellWanted(); } catch (_){ return null; } })() }));
  check('手機開 /pick：開選股頁，掛的是手機的排法', mb.shell === true && mb.on && /spk-tch/.test(mb.cls) && /spk-ph/.test(mb.cls), mb);
  check('手機的選股頁也有天燈那份', st4.lamp > 0, st4.lamp);
  await M.ctx.close();
  const st7 = { daily: [], minute: [], home: [] }, M2 = await newPage(browser, errs, st7, Object.assign({}, devices['iPhone 13'], { viewport: { width: 390, height: 844 } }), '/pick', { mShell: 'off' });
  await M2.page.waitForTimeout(3000);
  const mc = await M2.page.evaluate(() => { const b = document.getElementById('spkBtn'); try { spkOpen(); } catch (_){} return { on: typeof SPK !== 'undefined' && SPK.on, el: !!document.getElementById('spkPage'), shell: (() => { try { return mShellWanted(); } catch (_){ return null; } })(), btn: b ? getComputedStyle(b).display : '' }; });
  check('手機切回舊版（不是手機看板）開 /pick：一樣不開選股頁，首頁上也沒有「選股」按鈕', mc.shell === false && !mc.on && !mc.el && mc.btn === 'none', mc);
  await M2.ctx.close();

  // ===== L. 天燈（13・21・34・55）一組 =====
  const lampWait = async (pg) => { await pg.evaluate(HELP); await pg.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }).catch(() => {}); await pg.evaluate(async () => { await T_wait(); for (let i = 0; i < 60 && typeof LMP !== 'undefined' && !LMP.at; i++) await new Promise((x) => setTimeout(x, 100)); spkRender(); }); };
  const lampAsk = async (pg, st, ff) => {   // 把時鐘往前撥 ff、跑一輪，等那一次天燈問完、畫面更新（撥時鐘的時候 5 秒那一輪可能已經自己問了：只會問一次）
    const n0 = st.lamp || 0;
    if (ff) await pg.context().clock.fastForward(ff);
    await pg.evaluate(() => { spkTick(); });
    for (let i = 0; i < 100 && (st.lamp || 0) === n0; i++) await pg.waitForTimeout(50);
    await pg.evaluate(async () => { for (let i = 0; i < 100 && LMP.job; i++) await new Promise((x) => setTimeout(x, 50)); await new Promise((x) => setTimeout(x, 150)); spkRender(); });
  };
  const facts = () => [...document.querySelectorAll('#spkStock .spk-fact')].map((x) => x.textContent.replace(/\s+/g, ' ').trim());
  try {
  const stL = { daily: [], minute: [], home: [] }, LP = await newPage(browser, errs, stL);
  await lampWait(LP.page);
  const L_l1 = await LP.page.evaluate(() => { const names = ['首次4天燈', '4天燈', '連續4天燈（4根↑）', '密集4天燈（5根有3）', '3天燈', '2天燈', '1天燈', '有天燈（1盞↑）'];
    return { grp: T_gls().map((x) => x.t), n: names.map((k) => (T_chip(k) || {}).n), first: T_cond('首次4天燈'), date: document.getElementById('spkDate').textContent, tip: (T_el('4天燈') || {}).title || '', sel: SPK.sel.b.slice(), list: T_list().length, c3: (T_cond('主力連買3天') || []).length }; });
  check('量價的新資料讀不到時，舊的天燈一組照樣排在「量價」那一頁，八個條件各自的檔數對（均量不到 500 的不列、均量還沒有的照列）；日期列寫「天燈 12/17」；原本先點好的「主力連買3天」照舊',
    L_l1.grp.some((g) => /^天燈（/.test(g)) && L_l1.n.join() === '2,3,1,2,1,0,1,5' && (L_l1.first || []).join() === '9601,9650' && /天燈 12\/17/.test(L_l1.date) && /算到 12\/17 收盤/.test(L_l1.tip) && /500 張以上才列/.test(L_l1.tip)
    && L_l1.sel.join() === '主力連買3天' && L_l1.list > 0 && L_l1.list === L_l1.c3, L_l1);
  await LP.page.evaluate(() => { SPK.sel.b = ['4天燈']; spkRender(); });
  const L_l2 = await LP.page.evaluate((f) => ({ list: T_list(), row: [...document.querySelectorAll('#spkList tr[data-spk-code="9650"] td')].map((x) => x.textContent), code: SPK.code, fact: new Function('return (' + f + ')()')() }), String(facts));
  check('點「4天燈」：名單三檔（成交值大的在前）；籌碼、分點都沒有的那一檔，名稱和價位用天燈那份的；標題列多一格「天燈 4 盞」',
    L_l2.list.join() === '9603,9601,9650' && L_l2.row[2] === '只有天燈' && L_l2.row[4] === '55.5' && L_l2.row[5] === '+2.25' && L_l2.code === '9603' && L_l2.fact.includes('天燈 4 盞'), L_l2);
  await LP.page.evaluate((n) => T_tg(n), '主力連買3天'); await LP.page.locator('#spkConds [data-spk-c=\"主力連買3天\"]').click();
  const L_l3 = await LP.page.evaluate(() => ({ list: T_list(), left: T_chip('首次4天燈'), cnt: (document.querySelector('.spk-cnt') || {}).textContent }));
  check('再點「主力連買3天」：只剩兩份都有的（丙三、甲一）；「首次4天燈」上面寫再加還剩 1 檔', L_l3.list.join() === '9603,9601' && L_l3.left && L_l3.left.left === 1 && L_l3.cnt === '2 檔', L_l3);
  await LP.page.locator('#spkSide [data-spk-side="s"]').click();
  const L_l4 = await LP.page.evaluate((f) => { const names = ['首次4地燈', '4地燈', '連續4地燈（4根↑）', '密集4地燈（5根有3）', '3地燈', '2地燈', '1地燈', '有地燈（1盞↑）']; SPK.sel.s = ['首次4地燈']; spkRender();
    return { n: names.map((k) => (T_chip(k) || {}).n), list: T_list(), fact: new Function('return (' + f + ')()')(), up: T_all(() => (([...document.querySelectorAll('#sptBody [data-spk-c]')].some((x) => x.dataset.spkC === '4天燈')) ? [SPK.tab] : [])).join() }; }, String(facts));
  check('空方：換成地燈那八個（多方的只在「多方訊號」那一頁），點「首次4地燈」列出乙二，標題列寫「地燈 4 盞」', L_l4.n.join() === '1,1,0,0,0,1,0,2' && L_l4.list.join() === '9602' && L_l4.fact.includes('地燈 4 盞') && L_l4.up === 'opp', L_l4);
  const L_lq0 = stL.lamp;
  await LP.ctx.clock.fastForward('08:00');   // 過 8 分鐘：網頁自己那層 /api/ 快取（盤後 60 秒）早就過期了，這時候多問一次一定問得到這裡
  await LP.page.evaluate(() => { spkTick(); spkTick(); spkTick(); });
  await LP.page.waitForTimeout(300);
  check('天燈那份 10 分鐘才重讀一次：過了 8 分鐘連跑三輪沒有多問', L_lq0 === 1 && stL.lamp === 1, { L_lq0, now: stL.lamp });
  stL.lampMode = 'bad';
  await LP.ctx.clock.fastForward('03:00');   // 再 3 分鐘＝離上次讀 11 分鐘
  const L_l5 = await LP.page.evaluate(async () => { spkTick(); for (let i = 0; i < 60 && (LMP.job || !LMP.err); i++) await new Promise((x) => setTimeout(x, 100)); SPK.side = 'b'; spkRender(); return { err: LMP.err, n: (T_chip('4天燈') || {}).n, has: !!LMP.data, off: LMP.off }; });
  check('之後重讀到看不懂的回應：之前讀到的那份留著用（檔數還在），不會整組不見', !!L_l5.err && L_l5.has && !L_l5.off && L_l5.n === 3 && stL.lamp === 2, { L_l5, asked: stL.lamp });
  const L_l6 = await LP.page.evaluate(() => { const td = (c) => [...document.querySelectorAll('#spkList tr[data-spk-code="' + c + '"] td')].map((x) => x.textContent).filter((x, i) => i === 2 || i === 4 || i === 5), val = () => SPK.rows.find((r) => r.code === '9603').val;
    SPK.side = 'b'; SPK.sel.b = ['4天燈']; spkRender(); const same = { a: td('9603'), b: td('9650'), val: val() };
    LMP.data.date = '2026-12-16'; spkRender(); const old = { a: td('9603'), b: td('9650') };
    const asof = () => { SPK.code = '9603'; spkRender(); return (document.querySelector('#spkStock .spk-asof') || {}).textContent || ''; }, hpx = () => (document.querySelector('#spkStock .px') || {}).textContent || '';
    same.asof = asof(); same.hpx = hpx();
    LMP.data.date = '2026-12-18'; spkRender(); const nw = { a: td('9603'), b: td('9650'), val: val(), date: document.getElementById('spkDate').textContent, asof: asof(), hpx: hpx() };
    // 沒有今天日K的那一檔（天燈那份沒有它）：還是籌碼那天的價，淡一點、提示寫是哪一天的
    const keep = LMP.data.rows.get('9603'); LMP.data.rows.delete('9603'); SPK.sel.b = ['主力連買3天']; spkRender();
    const tr = document.querySelector('#spkList tr[data-spk-code="9603"]'), od = tr ? [...tr.querySelectorAll('td.od')] : [], others = ['9601', '9605'].map((c) => document.querySelectorAll('#spkList tr[data-spk-code="' + c + '"] td.od').length).join();   // 這兩檔天燈那份有：不淡
    const miss = { has: !!tr, n: od.length, tip: od[0] ? od[0].title : '', px: tr ? tr.children[4].textContent : '', others, asof: asof() };
    LMP.data.rows.set('9603', keep); LMP.data.date = '2026-12-17'; spkRender(); const none = document.querySelectorAll('#spkList td.od').length;
    LMP.data.date = '2026-12-18'; SPK.sel.b = ['4天燈']; spkRender();
    return { same, old, nw, miss, none, want: spkPx(300) }; });
  check('天燈那份比籌碼新一天（收盤後日K先到、籌碼晚上才到）：收盤、漲跌整欄用天燈那份的（今天的），成交值還是籌碼那天的',
    L_l6.nw.a[1] === L_l6.want && L_l6.nw.a[2] === '+2.00' && L_l6.same.a[2] === '+1.01' && L_l6.nw.b[1] === '55.5' && L_l6.nw.b[2] === '+2.25' && L_l6.nw.val === L_l6.same.val && L_l6.nw.val > 0 && /天燈 12\/18/.test(L_l6.nw.date), L_l6);
  check('上面那排股價旁邊的日期跟著價位走：用天燈那份的價就寫天燈那天（12/18 收盤），平常寫籌碼那天（12/17 收盤）', L_l6.same.asof === '12/17 收盤' && L_l6.nw.asof === '12/18 收盤' && L_l6.nw.hpx === L_l6.want && L_l6.same.hpx !== '' , { same: L_l6.same, nw: L_l6.nw });
  check('天燈那份比籌碼新、但這一檔沒有當天的日K：還是籌碼那天的價，收盤、漲跌兩格淡一點、提示寫是哪一天的；有當天日K的不淡；同一天時沒有淡的',
    L_l6.miss.has && L_l6.miss.n === 2 && /沒有 12\/18 的日K/.test(L_l6.miss.tip) && /12\/17 的收盤/.test(L_l6.miss.tip) && L_l6.miss.px === L_l6.same.a[1] && L_l6.miss.others === '0,0' && L_l6.miss.asof === '12/17 收盤' && L_l6.none === 0, L_l6.miss);
  check('天燈那份比籌碼舊：不拿舊的價位來填（只有天燈那份有的股票寫「—」、名稱照樣有），其他股票照舊用籌碼那份的',
    L_l6.old.b[0] === '只有天燈' && L_l6.old.b[1] === '—' && L_l6.old.a[1] === L_l6.same.a[1] && L_l6.old.a[2] === L_l6.same.a[2], L_l6);
  // 讀得到以後，後端突然回 404（換版那一兩分鐘）：之前那份留著；超過 30 分鐘都這樣才整組不列
  stL.lampMode = '404';
  await LP.page.evaluate(() => { LMP.data.date = '2026-12-17'; });
  await lampAsk(LP.page, stL, '01:05');
  const L_l7 = await LP.page.evaluate(() => ({ off: LMP.off, err: LMP.err, n: (T_chip('4天燈') || {}).n, list: T_list() }));
  await lampAsk(LP.page, stL, '31:00');
  const L_l8 = await LP.page.evaluate(() => ({ off: LMP.off, grp: T_gls().map((x) => x.t), gone: [...document.querySelectorAll('#spkSel .spk-tag.gone')].length }));
  check('讀得到以後後端突然回 404：先當成讀不到、名單照舊（不會清掉選到的）；超過 30 分鐘都這樣才整組不列',
    L_l7.off === false && !!L_l7.err && L_l7.n === 3 && L_l7.list.join() === '9603,9601,9650' && L_l8.off === true && !L_l8.grp.some((g) => /天燈（/.test(g)) && L_l8.gone === 1, { L_l7, L_l8 });
  await LP.ctx.close();
  // 後端剛開機，還在準備（warming）
  const stW = { daily: [], minute: [], home: [], lampMode: 'warming' }, WP = await newPage(browser, errs, stW, null, '/pick', { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['4天燈'], s: [] } }) });
  await lampWait(WP.page);
  const L_w1 = await WP.page.evaluate(() => ({ chip: ((T_el('4天燈') || document.createElement('i')).querySelector('b') || {}).textContent, cnt: (document.querySelector('.spk-cnt') || {}).textContent, empty: (document.querySelector('#spkList .spk-empty') || {}).textContent || '', err: LMP.err, code: SPK.code }));
  stW.lampMode = 'ok';
  const L_w2 = await WP.page.evaluate(async () => { LMP.at = Date.now() - 61e3; spkTick(); for (let i = 0; i < 60 && !LMP.data; i++) await new Promise((x) => setTimeout(x, 100)); await new Promise((x) => setTimeout(x, 150)); return { chip: T_chip('4天燈'), list: T_list(), code: SPK.code }; });
  check('後端剛開機、天燈還在準備：條件上是「…」、名單寫讀取中（不是 0 檔）；一分鐘後再問，讀到了自己補上並選第一檔',
    L_w1.chip === '…' && /讀取中/.test(L_w1.cnt) && /還在讀/.test(L_w1.empty) && L_w1.code === '' && !!L_w1.err && L_w2.chip && L_w2.chip.n === 3 && L_w2.list.join() === '9603,9601,9650' && L_w2.code === '9603', { L_w1, L_w2 });
  await WP.ctx.close();
  // 後端還沒有這個功能（404）
  const stN = { daily: [], minute: [], home: [], lampMode: '404' }, NP = await newPage(browser, errs, stN, null, '/pick', { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['主力連買3天', '4天燈'], s: [] } }) });
  await lampWait(NP.page);
  const L_n1 = await NP.page.evaluate(() => ({ off: LMP.off, grp: T_gls().map((x) => x.t), gone: [...document.querySelectorAll('#spkSel .spk-tag.gone .tn')].map((x) => x.textContent), n: T_list().length, cond: (T_cond('主力連買3天') || []).length, date: document.getElementById('spkDate').textContent, code: SPK.code }));
  check('後端還沒有天燈這個功能（404）：整組不列、日期列不寫天燈；存過的天燈條件標成「現在沒有」，其他條件照算、照樣選第一檔',
    L_n1.off === true && L_n1.grp.length > 0 && !L_n1.grp.some((g) => /天燈（/.test(g)) && L_n1.gone.join() === '4天燈' && L_n1.n > 0 && L_n1.n === L_n1.cond && !/天燈/.test(L_n1.date) && !!L_n1.code, L_n1);
  // 「沒有這個功能」的時候再問一次卻連不上（502）、或分頁在背景：不能變回「讀取中」把名單蓋掉
  stN.lampMode = '502';
  await lampAsk(NP.page, stN, '02:05');
  const L_n2 = await NP.page.evaluate(() => ({ off: LMP.off, err: LMP.err, grp: T_gls().map((x) => x.t), n: T_list().length, cnt: (document.querySelector('.spk-cnt') || {}).textContent }));
  check('後端沒有天燈時，再問一次卻連不上（502）：照樣整組不列、名單照舊，不會變回「讀取中」', stN.lamp === 2 && L_n2.off === true && !!L_n2.err && !L_n2.grp.some((g) => /天燈（/.test(g)) && L_n2.n === L_n1.n && !/讀取中/.test(L_n2.cnt), { asked: stN.lamp, L_n2 });
  // 後端裝好了（換成正常回應）：下一次問就整組出現
  stN.lampMode = 'ok';
  await lampAsk(NP.page, stN, '01:05');
  const L_n3 = await NP.page.evaluate(() => ({ off: LMP.off, grp: (T_gls().find((x) => /^天燈（/.test(x.t)) || {}).t, list: T_list(), gone: [...document.querySelectorAll('#spkSel .spk-tag.gone')].length }));
  check('後端裝好以後：不用重新整理，下一次問到就整組出現，存過的天燈條件自己生效', L_n3.off === false && /^天燈（/.test(L_n3.grp) && L_n3.list.join() === '9603,9601' && L_n3.gone === 0, L_n3);
  await NP.ctx.close();
  // 後端有這個端點但關掉（status off）：一樣整組不列
  const stO = { daily: [], minute: [], home: [], lampMode: 'off' }, OP = await newPage(browser, errs, stO, null, '/pick', { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['主力連買3天', '4天燈'], s: [] } }) });
  await lampWait(OP.page);
  const L_o1 = await OP.page.evaluate(() => ({ off: LMP.off, grp: T_gls().map((x) => x.t), n: T_list().length, cond: (T_cond('主力連買3天') || []).length, cnt: (document.querySelector('.spk-cnt') || {}).textContent }));
  check('後端把天燈關掉（status off）：整組不列、其他條件照算（不是一直「讀取中」）', L_o1.off === true && !L_o1.grp.some((g) => /天燈（/.test(g)) && L_o1.n > 0 && L_o1.n === L_o1.cond && !/讀取中/.test(L_o1.cnt), L_o1);
  await OP.ctx.close();
  // 那天的日K還沒到齊（上市先到、上櫃晚到）：先到的照列，日期旁邊標出來；2 分鐘後再問，到齊了標記就拿掉
  const stP = { daily: [], minute: [], home: [], lampMode: 'part' }, PP = await newPage(browser, errs, stP, null, '/pick', { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['4天燈'], s: [] } }) });
  await lampWait(PP.page);
  const L_p1 = await PP.page.evaluate(() => ({ date: document.getElementById('spkDate').textContent, tip: (T_el('4天燈') || {}).title || '', list: T_list() }));
  stP.lampMode = 'ok';
  await lampAsk(PP.page, stP, '02:05');
  const L_p2 = await PP.page.evaluate(() => ({ date: document.getElementById('spkDate').textContent, part: LMP.data.part }));
  check('當天日K還沒到齊：先到的照列，日期列標「還沒到齊」、說明寫名單會再增加；2 分鐘後再問、到齊了標記拿掉',
    /天燈 12\/17（還沒到齊）/.test(L_p1.date) && /還沒到齊、名單會再增加/.test(L_p1.tip) && L_p1.list.join() === '9603,9601,9650' && stP.lamp === 2 && L_p2.part === false && /天燈 12\/17/.test(L_p2.date) && !/還沒到齊/.test(L_p2.date), { L_p1, L_p2, asked: stP.lamp });
  // 分頁在背景：不去讀（請求會被排著、8 秒後當成失敗）；切回來的下一輪才讀
  const L_p3 = await PP.page.evaluate(async () => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); LMP.at = 0; const a = LMP.err; lmpKick(); const job = !!LMP.job; delete document.visibilityState; return { job, err: LMP.err === a }; });
  check('分頁在背景時不去讀天燈（不會白白記一次失敗）', L_p3.job === false && L_p3.err === true && stP.lamp === 2, { L_p3, asked: stP.lamp });
  await PP.ctx.close();
  } catch (e){ check('天燈這一段跑得完', false, String(e).slice(0, 300)); }

  // ===== M. 中間那條線左右拖 =====
  try {
  const stS = { daily: [], minute: [], home: [] }, SP = await newPage(browser, errs, stS);
  const splitWait = async (pg) => { await pg.evaluate(HELP); await pg.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }).catch(() => {}); await pg.evaluate(async () => { await T_wait(); spkRender(); }); };
  await splitWait(SP.page);
  const geo = () => { const r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return { x: Math.round(b.left), w: Math.round(b.width) }; }, L = document.getElementById('spkList');
    return { l: r('#spkPage .spk-lcol'), h: r('#spkSplit'), r: r('#spkPage .spk-rcol'), fr: r('#spkFrame'), wd: ['m5', 'm20', 'msh'].filter((k) => { const x = document.querySelector('#spkList th[data-spk-sort="' + k + '"]'); return x && x.offsetWidth > 0; }).length, idx: [...document.querySelectorAll('#spkList th.i')].filter((x) => x.offsetParent !== null).length,
      saved: localStorage.getItem('spkRW'), over: L.scrollWidth - L.clientWidth, cols: document.querySelector('#spkPage .spk-body').style.gridTemplateColumns, drag: document.body.classList.contains('spk-drag') }; };
  const dragBy = async (pg, dx) => { const b = await pg.locator('#spkSplit').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x + dx / 2, y + 40, { steps: 5 }); const mid = await pg.evaluate(() => document.body.classList.contains('spk-drag')); await pg.mouse.move(x + dx, y + 80, { steps: 5 }); await pg.mouse.up(); await pg.waitForTimeout(200); return mid; };
  const S_g0 = await SP.page.evaluate(geo);
  check('中間多一條可以拖的線，就在原本兩欄的間距上：沒拖過版面跟以前一樣（1600 寬：右欄 800、間距 10），主力5日、主力20日、5日占% 都在',
    S_g0.h.w === 10 && S_g0.r.w === 800 && S_g0.l.x === 10 && S_g0.h.x === S_g0.l.x + S_g0.l.w && S_g0.r.x === S_g0.h.x + 10 && S_g0.r.x + S_g0.r.w === 1590 && S_g0.wd === 3 && S_g0.idx === 1 && S_g0.saved === null && S_g0.cols === '', S_g0);
  const S_mid = await dragBy(SP.page, -200);
  const S_g1 = await SP.page.evaluate(geo);
  check('把線往左拖 200（滑鼠經過圖上面也照樣拖）：右邊選股變寬 200、左邊 K 線圖跟著變窄 200；欄位不變（主力5日、主力20日、5日占% 一直都在）；寬度記下來',
    S_mid === true && S_g1.drag === false && S_g1.r.w === 1000 && S_g1.l.w === S_g0.l.w - 200 && S_g1.fr.w === S_g0.fr.w - 200 && S_g1.wd === 3 && S_g1.saved === '1000', { S_g0, S_g1, S_mid });
  // 寬的時候照「主力20日」排 → 拉窄到看不到那一欄：自己換回照成交值排
  await SP.page.locator('#spkList th[data-spk-sort="m20"]').click();
  const S_o1 = await SP.page.evaluate(() => ({ on: [...document.querySelectorAll('#spkList th.on')].map((x) => x.dataset.spkSort), list: T_list() }));
  await dragBy(SP.page, 700);
  const S_g2 = await SP.page.evaluate(geo);
  const S_o2 = await SP.page.evaluate(() => { const vis = [...document.querySelectorAll('#spkList th.on')].filter((x) => x.offsetParent !== null).map((x) => x.dataset.spkSort), list = T_list(), k = SPK.sortK; SPK.sortK = 'val'; SPK.sortAsc = false; spkRender(); const byVal = T_list(); SPK.sortK = k; spkRender(); return { vis, list, byVal, k }; });
  check('往右拖到底：右邊至少留 380（名單擠不下就橫向捲、不會被切掉），K 線圖變到最大；本來照「主力20日」排的，那一欄還在、照樣照它排',
    S_g2.r.w === 380 && S_g2.l.w === 1600 - 20 - 10 - 380 && S_g2.saved === '380' && S_g2.wd === 3 && S_g2.idx === 0 && S_g2.over > 0 && S_o1.on.join() === 'm20' && S_o2.k === 'm20' && S_o2.vis.join() === 'm20' && S_o2.list.join() !== S_o2.byVal.join() && S_o2.list.length > 1, { S_g2, S_o1, S_o2 });
  await dragBy(SP.page, -1150);
  const S_g3 = await SP.page.evaluate(geo);
  check('往左拖到底：K 線圖至少留 380，其餘都給選股', S_g3.l.w === 380 && S_g3.r.w === 1600 - 20 - 10 - 380 && S_g3.wd === 3, S_g3);
  await dragBy(SP.page, 300);
  await SP.page.reload();
  await splitWait(SP.page);
  const S_g4 = await SP.page.evaluate(geo);
  check('拖好的寬度重新整理以後還在', S_g4.r.w === 1190 - 300 && S_g4.saved === String(1190 - 300), S_g4);
  await SP.page.setViewportSize({ width: 1200, height: 900 });
  await SP.page.waitForTimeout(200);
  const S_g5 = await SP.page.evaluate(geo);
  await SP.page.setViewportSize({ width: 1600, height: 950 });
  await SP.page.waitForTimeout(200);
  const S_g6 = await SP.page.evaluate(geo);
  check('視窗變小、放不下記住的寬度時：K 線圖保底 380，右邊自己讓；視窗變回來寬度也回來', S_g5.l.w === 380 && S_g5.r.w === 1200 - 20 - 10 - 380 && S_g5.saved === String(1190 - 300) && S_g6.r.w === 1190 - 300, { S_g5, S_g6 });
  await SP.page.locator('#spkSplit').dblclick();
  await SP.page.waitForTimeout(150);
  const S_g7 = await SP.page.evaluate(geo);
  const S_g8 = await SP.page.evaluate((g) => { const out = []; ['50', 'abc', '-900', '1e9'].forEach((v) => { localStorage.setItem('spkRW', v); spkSplitApply(); out.push(Math.round(document.querySelector('#spkPage .spk-rcol').getBoundingClientRect().width)); }); localStorage.removeItem('spkRW'); spkSplitApply(); return out; });
  check('在線上點兩下：回到原本的寬度、記的也清掉；存壞的寬度（太小、不是數字、太大）不理', S_g7.r.w === 800 && S_g7.saved === null && S_g7.cols === '' && S_g7.wd === 3 && S_g8.join() === '800,800,800,800', { S_g7, S_g8 });
  // ----- 條件｜名單中間那條線上下拖（2026-12-26 使用者：下面的名單當成單獨一塊，可以上下拉伸，跟上面的條件分開）-----
  const vgeo = () => { const hh = (q) => Math.round(document.querySelector(q).getBoundingClientRect().height), rc = document.querySelector('#spkPage .spk-rcol'), kids = [...rc.children];
    return { c: hh('#spkConds'), l: hh('#spkList'), s: hh('#spkHSplit'), order: kids.map((x) => x.id).join(), vs: rc.classList.contains('spk-vs'), saved: localStorage.getItem('spkCH'), drag: document.body.classList.contains('spk-vdrag'), rc: rc.clientHeight,
      sum: Math.round(kids.reduce((a, x) => a + x.getBoundingClientRect().height, 0)), other: Math.round(kids.filter((x) => x.id !== 'spkConds' && x.id !== 'spkList').reduce((a, x) => a + x.getBoundingClientRect().height, 0)), cur: getComputedStyle(document.getElementById('spkHSplit')).cursor }; };
  const vdrag = async (pg, dy) => { const b = await pg.locator('#spkHSplit').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await pg.mouse.move(x, y); await pg.mouse.down(); await pg.mouse.move(x - 300, y + dy / 2, { steps: 5 }); const mid = await pg.evaluate(() => document.body.classList.contains('spk-vdrag')); await pg.mouse.move(x - 600, y + dy, { steps: 5 }); await pg.mouse.up(); await pg.waitForTimeout(200); return mid; };
  const near = (a, b) => Math.abs(a - b) <= 1;
  const V0 = await SP.page.evaluate(vgeo);
  check('條件和名單中間多一條可以上下拖的線：沒拖過，條件那一塊照舊（照內容、最多佔 44%），名單吃剩下的',
    V0.order === 'spkOpts,spkIc,spkQk,spkConds,spkHSplit,spkSel,spkList,sdxPane' && V0.s >= 8 && V0.s <= 11 && V0.cur === 'row-resize' && V0.vs === false && V0.saved === null && V0.c <= Math.ceil(V0.rc * 0.44) && V0.c > 140 && V0.l > 200 && near(V0.sum, V0.rc), V0);
  const V_mid = await vdrag(SP.page, -100);
  const V1 = await SP.page.evaluate(vgeo);
  check('把線往上拖 100（滑鼠拖到圖上面也照樣拖）：條件那一塊矮 100、下面的名單高 100，高度記下來', V_mid === true && V1.drag === false && near(V1.c, V0.c - 100) && near(V1.l, V0.l + 100) && V1.vs === true && near(Number(V1.saved), V0.c - 100) && near(V1.sum, V1.rc), { V0, V1, V_mid });
  await vdrag(SP.page, 2000);
  const V2 = await SP.page.evaluate(vgeo);
  check('往下拖到底：名單至少留 120，其餘都給條件', near(V2.l, 120) && near(V2.c, V2.rc - V2.other - 120) && near(V2.sum, V2.rc), V2);
  await vdrag(SP.page, -2000);
  const V3 = await SP.page.evaluate(vgeo);
  check('往上拖到底：條件至少留 40，其餘都給名單', near(V3.c, 40) && V3.saved === '40' && near(V3.l, V3.rc - V3.other - 40), V3);
  await vdrag(SP.page, 260);
  const V4a = await SP.page.evaluate(vgeo);
  await SP.page.reload();
  await splitWait(SP.page);
  const V4 = await SP.page.evaluate(vgeo);
  check('拖好的高度重新整理以後還在', near(V4a.c, 300) && V4.c === V4a.c && V4.saved === V4a.saved && V4.vs === true && V4.l === V4a.l, { V4a, V4 });
  await SP.page.setViewportSize({ width: 1600, height: 520 });
  await SP.page.waitForTimeout(200);
  const V5 = await SP.page.evaluate(vgeo);
  await SP.page.setViewportSize({ width: 1600, height: 950 });
  await SP.page.waitForTimeout(200);
  const V6 = await SP.page.evaluate(vgeo);
  check('視窗變矮、放不下記住的高度時：只縮條件那一塊，名單保底 120、不會被擠出去；視窗變回來高度也回來', V5.c < V4.c && V5.l >= 119 && V5.sum <= V5.rc + 1 && V5.saved === V4.saved && V6.c === V4.c && V6.l === V4.l, { V5, V6 });
  await SP.page.locator('#spkHSplit').dblclick();
  await SP.page.waitForTimeout(150);
  const V7 = await SP.page.evaluate(vgeo);
  { const b = await SP.page.locator('#spkHSplit').boundingBox(); await SP.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await SP.page.mouse.down(); await SP.page.mouse.move(b.x + b.width / 2 + 1, b.y + b.height / 2 + 1); await SP.page.mouse.up(); await SP.page.waitForTimeout(120); }
  const V8 = await SP.page.evaluate(vgeo);
  const V9 = await SP.page.evaluate(() => { const out = []; ['5', 'abc', '-900', '1e9'].forEach((v) => { localStorage.setItem('spkCH', v); spkHSplitApply(); out.push(Math.round(document.getElementById('spkConds').getBoundingClientRect().height)); }); localStorage.removeItem('spkCH'); spkHSplitApply(); return out; });
  check('在線上點兩下：回到原本的高度、記的也清掉；只是點一下（沒拖）不會把高度釘住；存壞的高度（太小、不是數字、太大）不理',
    V7.c === V0.c && V7.l === V0.l && V7.vs === false && V7.saved === null && V8.vs === false && V8.saved === null && V8.c === V0.c && V8.drag === false && V9.every((x) => x === V0.c), { V7, V8, V9 });
  const V10 = await SP.page.evaluate(async () => { localStorage.setItem('spkCH', '200'); spkHSplitApply(); const rows = [...document.querySelectorAll('#spkList tr.spk-r')]; const o = { n: rows.length, c: Math.round(document.getElementById('spkConds').getBoundingClientRect().height) };
    if (rows.length){ rows[rows.length - 1].click(); await new Promise((r) => setTimeout(r, 300)); const L = document.getElementById('spkList').getBoundingClientRect(), on = document.querySelector('#spkList tr.spk-r.on'), b = on ? on.getBoundingClientRect() : null; o.in = !!b && b.top >= L.top - 1 && b.bottom <= L.bottom + 1; o.c2 = Math.round(document.getElementById('spkConds').getBoundingClientRect().height); o.vs = document.querySelector('#spkPage .spk-rcol').classList.contains('spk-vs'); }
    localStorage.removeItem('spkCH'); spkHSplitApply(); return o; });
  check('拖過以後點名單換股、名單重畫：高度還是照記住的，點的那一列看得到', V10.c === 200 && V10.n > 1 && V10.in === true && V10.c2 === 200 && V10.vs === true, V10);
  await SP.ctx.close();
  } catch (e){ check('中間那條線這一段跑得完', false, String(e).slice(0, 300)); }

  // ===== N. 選股模型不看大盤（2026-12-25 使用者：「大盤在月線下不選，把它解除掉」；12/23 加的標示跟著拿掉）=====
  try {
  const M = (name, picks, x) => Object.assign({ key: name, name, cat: 'chip', idea: '說明', rules: ['別的條件'], picks: picks.map((c) => ({ code: c, name: '測試' + c, close: 50, pct: 1, why: {} })), recent: [], stats: {} }, x || {});
  const why = { group: '測試族群', yoy: 50, revMonth: '2026-11', inst10: 100, instDays: 5, capital: 10, buyAbove: 51, stopAt: 47 };
  const mods = { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, categories: [{ key: 'chip', name: '大戶籌碼' }], commonRules: [], backtestRules: [], models: [M('沒有選到的甲', []), M('有選到的乙', ['9608']),
    M('強勢族群拉回', ['9608'], { key: 'groupPullback', watch: ['9608', '9605'].map((c) => ({ code: c, name: '測試' + c, close: 50, why })), candidates: [{ code: '9603', name: '丙三', close: 50, why }] })] };
  const stN = { daily: [], minute: [], home: [], models: mods, market: { status: 'ok', date: DATE, close: 37271.13, ma20: 38986.48, above: false } }, NP = await newPage(browser, errs, stN);
  let asked = 0; NP.page.on('request', (q) => { if (/\/api\/pick-lists/.test(q.url())) asked += 1; });
  await NP.page.evaluate(HELP);
  await NP.page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }).catch(() => {});
  const n1 = await NP.page.evaluate(async () => { await T_wait(); spkRender();
    const g = (n) => { const el = T_el(n); return el ? { t: el.textContent, n: el.querySelector('b').textContent, tip: el.title } : null; };
    return { a: g('沒有選到的甲'), b: g('有選到的乙'), all: document.getElementById('spkConds').textContent }; });
  check('大盤在月線下：選股模型照樣列檔數，不再標「大盤在月線下，不選」，也不去問大盤燈號', n1.a && n1.a.n === '0' && n1.b && n1.b.n === '1' && !/大盤/.test(n1.all + n1.a.tip + n1.b.tip) && asked === 0, { n1: { a: n1.a, b: n1.b }, asked });
  const n2 = await NP.page.evaluate(async (d) => { const old = botFetchCache; botFetchCache = () => d; smSel = 'groupPullback'; const box = document.createElement('div'); try { box.innerHTML = homeModelsCardHtml(); } finally { botFetchCache = old; }
    const subs = [...box.querySelectorAll('.sm-sub')].map((x) => { const c = []; for (let e = x.nextElementSibling; e && e.classList.contains('sm-row'); e = e.nextElementSibling) c.push(e.dataset.code); return [x.textContent, c.join()]; }); return { subs, t: box.textContent }; }, mods);
  const w2 = n2.subs.find((x) => /^觀察名單/.test(x[0])), c2 = n2.subs.find((x) => /^等拉回名單/.test(x[0]));
  check('選股模型面板的「強勢族群拉回」：觀察名單只列前幾天就拉回到位、今天還在位的（今天剛選到的不重複），文字不提大盤', w2 && /1 檔：前幾天就拉回到位/.test(w2[0]) && w2[1] === '9605' && c2 && c2[1] === '9603' && !/大盤|月線下/.test(n2.t), n2);
  // 2026-12-26 使用者：「強勢族群拉回寫 1，下面看起來有 7 檔；日線站上關鍵點寫 7，下面只列 4 檔，數字對不起來」
  const n3 = await NP.page.evaluate(async (d) => { const old = botFetchCache, wk0 = mrlWkKind, sel0 = smSel, o = {};
    const wkRow = (c, x) => Object.assign({ code: c, name: '測試' + c, date: '2026-12-17', close: 50, pct: 1, ema: 45, slope: 0.1, key: 49, status: 'hold', ret: 1, fwd: 1, entryDate: '2026-12-17', entry: 49, days: 1 }, x || {});
    const K = (n, rows) => ({ n, measured: n, right: 0, avgFwd: 0, tradeN: n, tradeWin: 0, avgRet: 0, rows });
    const P = (c) => ({ code: c, name: '測試' + c, close: 50, pct: 1, why: { mrlKey: 1, key: 49, ema: 45, slope: 0.1, state: 'flat', stopAt: 44, size: 5, stopDist: 10 } });
    const mrl = { asOf: d.asOf, counts: { bull: 3, bear: 0, flat: 5 }, bull: ['9611', '9612', '9613'].map((c) => ({ code: c, name: '測試' + c, close: 50, pct: 1, key: 52, size: 5, stopDist: 8 })), bear: [], exitLong: [{ code: '9614', name: '測試9614', close: 40, pct: -3, why: {} }], exitShort: [],
      week: { asOf: d.asOf, days: ['2026-12-16', '2026-12-17'], kinds: { LE: K(1, [wkRow('9621')]), LX: K(4, ['9631', '9632', '9633', '9634'].map((c) => wkRow(c, { status: 'closed', why: 'stop' }))), SE: K(0, []), SX: K(0, []) } } };
    const base = { key: 'x', name: 'x', cat: 'trend', idea: '說明', rules: ['規則'], picks: [], recent: [], stats: {} };
    const data = Object.assign({}, d, { mrl, categories: d.categories.concat([{ key: 'trend', name: '趨勢' }]), models: d.models.concat([
      Object.assign({}, base, { key: 'mrlLong', name: '最小阻力線多', side: 'long', picks: [P('9641')] }), Object.assign({}, base, { key: 'mrlKeyUp', name: '日線站上關鍵點', side: 'long', picks: ['9651', '9652', '9653'].map(P), recent: [Object.assign(P('9661'), { date: '2026-12-16' })] })]) });
    const draw = (key) => { smSel = key; const box = document.createElement('div'); box.innerHTML = homeModelsCardHtml();
      const subs = [...box.querySelectorAll('.sm-sub')].map((x) => { const c = []; for (let e = x.nextElementSibling; e && !e.classList.contains('sm-sub'); e = e.nextElementSibling) if (e.classList.contains('sm-row')) c.push(e.dataset.code || e.dataset.mrlOpen); return [x.textContent.slice(0, 14), c.join()]; });
      const cnt = box.querySelector('.sm-cnt'), btn = box.querySelector('.sm-btn.on i'), kids = [...box.querySelector('.hr-models').children];
      return { subs, cnt: cnt ? cnt.textContent : null, badge: btn ? btn.textContent : '', cntBeforeLists: cnt ? kids.indexOf(cnt) < kids.indexOf(box.querySelector('.sm-sub')) : false, wk: box.querySelectorAll('[data-mrl-wk]').length }; };
    botFetchCache = () => data; mrlWkKind = 'LX';
    try { o.pull = draw('groupPullback'); o.key = draw('mrlKeyUp'); o.long = draw('mrlLong'); } finally { botFetchCache = old; mrlWkKind = wk0; smSel = sel0; }
    return o; }, mods);
  check('選股模型面板：按鈕上的數字＝下面第一份名單的檔數，說明下面有一行寫數字怎麼算、另外列的幾份不算在裡面（強勢族群拉回：今天 1 檔＋觀察 1 檔＋等拉回 1 檔）',
    n3.pull.badge === '1' && /^今天拉回到位/.test(n3.pull.subs[0][0]) && n3.pull.subs[0][1] === '9608' && n3.pull.cntBeforeLists && /今天 1 檔/.test(n3.pull.cnt) && /觀察名單 1 檔、等拉回名單 1 檔，不算在數字裡/.test(n3.pull.cnt), n3.pull);
  check('日線站上關鍵點：下面就是它自己今天的 3 檔；最小阻力線的上週訊號、等突破、出場名單不是它的，不列在它下面（以前先列了別人的 4 檔）',
    n3.key.badge === '3' && n3.key.subs[0][1] === '9651,9652,9653' && n3.key.wk === 0 && n3.key.subs.length === 2 && /^前幾天的訊號/.test(n3.key.subs[1][0]) && n3.key.subs[1][1] === '9661' && /今天 3 檔/.test(n3.key.cnt) && !/另外列/.test(n3.key.cnt), n3.key);
  check('最小阻力線多：今天的名單排最前面，等突破、今天出場、上週訊號排在後面，數字那一行寫清楚各有幾檔',
    n3.long.badge === '1' && n3.long.subs[0][1] === '9641' && /^目前偏多/.test(n3.long.subs[1][0]) && n3.long.subs[1][1] === '9611,9612,9613' && /^今天出場訊號/.test(n3.long.subs[2][0]) && n3.long.subs[2][1] === '9614' && /^上週日線訊號回測/.test(n3.long.subs[3][0]) && n3.long.subs[3][1] === '9631,9632,9633,9634' && n3.long.wk === 4 && /今天 1 檔/.test(n3.long.cnt) && /偏多、等突破 3 檔、今天出場 1 檔，不算在數字裡/.test(n3.long.cnt), n3.long);
  await NP.ctx.close();
  } catch (e){ check('選股模型不看大盤這一段跑得完', false, String(e).slice(0, 300)); }

  // ===== O. 「當天／前一天」整份名單一起換（2026-12-23 使用者：「切換好像都一樣，主力的數據也沒有變」）=====
  try {
  const PF = { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['主力連買3天'], s: [] } }) };
  const helpO = () => {
    window.T_row = (c) => { const tr = document.querySelector('#spkList tr[data-spk-code="' + c + '"]'); return tr ? [...tr.children].slice(4, 11).map((x) => x.textContent) : null; };   // 收盤、漲跌、值、主力、主力5日、外資、投信
    window.T_as = async (v) => { document.querySelector('#spkOpts [data-spk-asof="' + v + '"]').click(); for (let i = 0; i < 60; i++){ await new Promise((x) => setTimeout(x, 100)); if (!/讀取中/.test(document.getElementById('spkOpts').textContent) && !/還在讀/.test(document.getElementById('spkList').textContent) && !SPK.P.conds.some((o) => /^天燈（/.test(o.g) && !o.m)) break; } };
    window.T_snap = () => ({ list: T_list(), r1: T_row('9601'), r4: T_row('9604'), opts: document.getElementById('spkOpts').textContent, date: document.getElementById('spkDate').textContent, stock: document.getElementById('spkStock').textContent, on: [...document.querySelectorAll('#spkOpts [data-spk-asof]')].map((b) => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')) });
  };
  const open = async (x) => { const stO = Object.assign({ daily: [], minute: [], home: [], twoDays: true }, x), OP = await newPage(browser, errs, stO, null, '/pick', PF); await OP.page.evaluate(HELP); await OP.page.evaluate(helpO); await OP.page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }); await OP.page.evaluate(() => T_wait()); return { st: stO, page: OP.page, ctx: OP.ctx }; };
  const [A, B, C] = await Promise.all([open({}), open({ pvBad: true }), open({ cpBad: true })]);
  const o1 = await A.page.evaluate(async () => {
    const a = T_snap(), shared = () => [CHIP_ASOF, STK.a.chips.date, BMF.data.date, LMP.data.date, SPK.day].join();
    const rtOf = (c) => { const ix = [...document.querySelectorAll('#spkList th')].findIndex((x) => x.textContent.startsWith('散戶')), tr = document.querySelector('#spkList tr[data-spk-code="' + c + '"]'); return tr ? tr.children[ix].textContent : null; }, k0 = SPK.sel.b;
    SPK.sel.b = ['主力連買3天']; spkRender(); const rt = [rtOf('9601'), rtOf('9607'), rtOf('9608'), rtOf('9605')]; SPK.sel.b = ['外資買超']; SPK.sortK = 'rt'; SPK.sortAsc = false; spkRender(); rt.push(T_list().join()); SPK.sortK = ''; SPK.sel.b = k0; spkRender();
    const s0 = shared(); await T_as('prev'); rt.push(rtOf('9601')); const b = T_snap(), s1 = shared();
    const cond = { mf: T_cond('主力連買3天'), fo: T_cond('外資買超'), tr3: T_cond('投信連買3天'), l4: T_cond('4天燈'), l3: T_cond('3天燈'), run: T_cond('連續4天燈（4根↑）'), first: SPK.P.conds.some((c) => /^首次4|^密集4/.test(c.n)), co: T_cond('主力＋投信同時買') };
    const tip4 = SPK.P.by['4天燈'].tip, gl = T_gls().filter((x) => x.old).map((x) => x.t);
    document.querySelector('#spkOpts [data-spk-main="mf"]').click(); await new Promise((x) => setTimeout(x, 100)); const mf = { m: T_cond('連三買①主力＋外資') !== null, cell: null }; SPK.sel.b = ['外資買超']; spkRender(); mf.cell = T_row('9601')[3];
    document.querySelector('#spkOpts [data-spk-main="bm"]').click(); SPK.sel.b = ['首次4天燈', '主力連買3天']; spkRender(); const goneTx = document.getElementById('spkSel').textContent; SPK.sel.b = ['主力連買3天']; spkRender();
    await T_as('day'); const c = T_snap();
    return { rt, a, b, c, s0, s1, cond, tip4, gl, mf, goneTx, saved: [localStorage.getItem('chipAsof'), localStorage.getItem('spkPrefs')] };
  });
  check('當天：主力、外資、投信、收盤都是當天的，按鈕上寫日期', o1.a.r1 && o1.a.r1.join('|') === '120.0|+1.01|12.0|+900連買4|+3,600|+500連買4|+300連買3' && o1.a.on.join() === '當天 12/17*,前一天 12/16' && o1.a.list.includes('9603') && !o1.a.list.includes('9604'), o1.a);
  check('散戶那一欄：張數、連買／連賣天數用後端算好的（族群股、全市場都有）；後端沒給的用負的（外資＋投信）、沒有法人資料寫「—」；可以排序；切前一天換成那一天的', o1.rt.join('|') === '-799連賣5|-91連賣4|—|-500|9605,9602,9601|+12連買1' || o1.rt.join('|') === '-799連賣5|-91連賣4|—|-500|9602,9605,9601|+12連買1', o1.rt);
  check('切前一天：同一檔的主力、主力5日、外資、投信、收盤、漲跌、成交值全部換成前一天的（張數跟連買天數同一天）', o1.b.r1 && o1.b.r1.join('|') === '118.0|-0.80|7.08|+650連買3|+1,950|+210連買3|+77連買2' && o1.b.on.join() === '當天 12/17,前一天 12/16*', o1.b);
  check('切前一天：名單也換（那天主力還在賣的拿掉、還在買的進來），上面寫退回哪一天、股價旁邊的日期跟著變', !o1.b.list.includes('9603') && o1.b.list.includes('9604') && /整份名單退回 12\/16/.test(o1.b.opts) && /法人籌碼 12\/16・分點主力 12\/16/.test(o1.b.date) && /天燈 12\/16/.test(o1.b.date) && /12\/16 收盤/.test(o1.b.stock), o1.b);
  check('切前一天：各組條件的檔數也是前一天的（外資買超、投信連買、主力＋投信同時買）', ['9601', '9604'].every((c) => o1.cond.mf.includes(c)) && !o1.cond.mf.includes('9603') && o1.cond.tr3.join() === '9604,9607' && o1.cond.co.includes('9604') && !o1.cond.co.includes('9603') && o1.cond.fo.includes('9601'), o1.cond);
  check('切前一天：天燈退回前一天（那天 2 盞、今天才 4 盞的不算 4 天燈；連續 4 根以上的還在）；首次、密集沒有前一天的不列、點過的會寫出來', o1.cond.l4.join() === '9603,9605' && o1.cond.run.join() === '9603' && !o1.cond.first && /那一天/.test(o1.tip4) && !/今天/.test(o1.tip4) && /首次4天燈（沒有前一天的）/.test(o1.goneTx), { c: o1.cond, tip: o1.tip4, g: o1.goneTx });
  check('切前一天：只有最新一份的那幾組（選股模型…）組名旁邊標「還是最新的」，籌碼、主力、天燈那幾組不標', o1.gl.includes('選股模型') && !o1.gl.some((x) => /老師主力|外資・投信|籌碼連|天燈（13/.test(x)), o1.gl);
  check('逐筆大單切前一天也是那一天的張數', o1.mf.cell === '+150連買1', o1.mf);
  check('切回當天：名單、數字跟一開始一模一樣（正在看的那檔還在名單裡就不跳走）；共用的那幾份資料畫完都換回來、盤後選股統計的設定沒動、不記住（下次打開還是當天）', ['list', 'r1', 'r4', 'opts', 'date', 'on'].every((k) => JSON.stringify(o1.a[k]) === JSON.stringify(o1.c[k])) && /12\/17 收盤/.test(o1.c.stock) && o1.s0 === o1.s1 && /^day,2026-12-17,2026-12-17,2026-12-17,$/.test(o1.s0) && o1.saved[0] === 'day' && !/asof/.test(o1.saved[1]), { s: [o1.s0, o1.s1], saved: o1.saved, a: o1.a, c: o1.c });
  check('前一天的分點主力只問一次、切來切去不重問', A.st.bmPrev === 1, A.st.bmPrev);
  const o2 = await B.page.evaluate(async () => { await T_as('prev'); return { opts: document.getElementById('spkOpts').textContent, bm: T_cond('主力連買3天'), fo: T_cond('外資買超'), list: document.getElementById('spkList').textContent.slice(0, 40), main: BMF.data.date }; });
  check('前一天的分點主力讀不到：寫出來、老師主力那幾條是「還在讀」，不會拿當天的混進去；外資投信照樣是前一天的', /那一天的老師分點主力讀不到/.test(o2.opts) && o2.bm === null && /還在讀/.test(o2.list) && o2.fo && o2.fo.includes('9601') && o2.main === '2026-12-17', o2);
  const o3 = await C.page.evaluate(async () => { await T_as('prev'); const x = { opts: document.getElementById('spkOpts').textContent, list: document.getElementById('spkList').textContent.slice(0, 40) }; await T_as('day'); x.back = T_list().length; return x; });
  check('前一天的籌碼讀不到：寫「讀不到，稍後自動再試」、不列當天的充數；切回當天照常', /前一天的資料讀不到，稍後自動再試/.test(o3.opts) && /還在讀/.test(o3.list) && o3.back > 3, o3);
  B.st.pvBad = false; C.st.cpBad = false;   // 剛剛沒讀到、現在好了：再按一次「前一天」就要馬上重抓，不用等一分鐘
  const [r2, r3] = await Promise.all([B, C].map((x) => x.page.evaluate(async () => { await T_as('day'); await T_as('prev'); return { opts: document.getElementById('spkOpts').textContent, bm: T_cond('主力連買3天'), fo: T_cond('外資買超') }; })));
  check('前一天的沒讀到、後來好了：再按一次「前一天」馬上重抓（分點主力、籌碼都是）', !/讀不到/.test(r2.opts) && r2.bm && r2.bm.includes('9604') && !/讀不到/.test(r3.opts) && r3.fo && r3.fo.includes('9601') && /整份名單退回 12\/16/.test(r3.opts), { r2, r3 });
  // 收盤後天燈先到今天、籌碼還是前一個交易日的：退兩格；隔太多天就不列
  const o4 = await A.page.evaluate(() => { const L = { date: '2026-12-18', rows: new Map([['9601', { n: 4, prev: 0, run: 0, c5: [1, 2, 3, 4, 4], price: 1, pct: 1, st: [] }]]) }, d = { date: '2026-12-17' }, r = spkLampBack(L, d, '2026-12-16'), far = spkLampBack(Object.assign({}, L, { date: '2026-12-22', _back: null }), d, '2026-12-16'); return { n: r && r.rows.get('9601').n, back: r && r.back, far, same: spkLampBack(L, d, '2026-12-18') === L }; });
  check('天燈那份比籌碼新一天：退兩格；隔了兩個以上平日就不列；剛好同一天直接用', o4.n === 3 && o4.back === 2 && o4.far === null && o4.same, o4);
  if (SHOTS){ await A.page.evaluate(() => T_as('prev')); await A.page.screenshot({ path: SHOTS + '/pick_prev.png' }); }
  await Promise.all([A, B, C].map((x) => x.ctx.close()));
  } catch (e){ check('換日這一段跑得完', false, String(e).slice(0, 300)); }

  // ===== P0. 機器人名單每晚存檔（bot_lists_mirror.js）：盤中、還沒算好、不完整的都不存；只留最近幾天 =====
  { const M = require('./bot_lists_mirror.js'), fs2 = require('fs'), dir = fs2.mkdtempSync(require('path').join(require('os').tmpdir(), 'bots-')), five = (n) => Array.from({ length: 5 }, (_, i) => ['名單' + i, i < n ? [['9601', '甲一']] : []]), g = (o) => Object.assign({ date: '2026-12-17', held: false, b: five(1), s: five(0) }, o), miss = (n) => five(1).map((x, i) => (i < n ? [x[0], null] : x));
    check('機器人名單存檔：當天收盤後才存；盤中、過了半夜、休市日、名單太少、全部 0 檔都不存', !M.problem(g(), '2026-12-17T18:50') && M.problem(g(), '2026-12-18T06:20') && M.problem(g({ held: true }), '2026-12-17T18:50') && M.problem(g(), '2026-12-17T13:30') && M.problem(g({ date: '2026-12-18' }), '2026-12-17T18:50') && M.problem(g({ b: miss(1) }), '2026-12-17T18:50') && M.problem(g({ b: [] }), '2026-12-17T18:50') && M.problem(g({ b: five(0) }), '2026-12-17T18:50') && M.problem(null, '2026-12-17T18:50'));
    const six = (a) => a.concat([['另一份', [['9602', '乙二']]]]), rd = () => JSON.parse(fs2.readFileSync(dir + '/tpex/bot-lists/2026-10-05.json', 'utf8')).b.map((x) => x[0] + x[1].length).join();
    M.save(dir, g({ date: '2026-10-05', b: six(five(1)) }), '2026-10-05T14:10'); const w1 = rd(), lost = M.save(dir, g({ date: '2026-10-05', b: six(miss(1)).concat([['沒存過', null]]) }), '2026-10-05T18:50'), w2 = rd();
    check('機器人名單存檔：這次沒讀到的用當天稍早那份、從來沒讀到的不列，都不會存成 0 檔', w1 === '名單01,名單10,名單20,名單30,名單40,另一份1' && w2 === '名單10,名單20,名單30,名單40,另一份1'.replace(/^/, '名單01,') && lost.length === 2 && /稍早/.test(lost[0]) && lost[1] === '沒存過', { w1, w2, lost });
    M.save(dir, g({ date: '2026-10-06', b: six(five(2)) }), '2026-10-06T18:50');
    const rf = dir + '/tpex/bot-lists/2026-10-06.json', w0 = fs2.readFileSync(rf, 'utf8'), bad = (o, n) => { try { return M.redo(dir, g(Object.assign({ date: '2026-10-06', held: true, s: [] }, o)), '2026-10-10T09:00', n || ['名單0']) && ''; } catch (e){ return String(e.message || e); } };
    const no1 = bad({ held: false }), no4 = bad({ rolled: true }), no2 = bad({ date: '2026-10-07' }), no3 = bad({ b: miss(1) }), same = fs2.readFileSync(rf, 'utf8') === w0;
    const did = M.redo(dir, g({ date: '2026-10-06', held: true, s: [], b: five(0).concat([['另一份', []]]) }), '2026-10-10T09:00', ['名單0', '沒有這份']), w3 = JSON.parse(fs2.readFileSync(rf, 'utf8'));
    check('機器人名單重算（改規則以後）：只換指定的那幾份，其他不動；不是週末、那天沒存過、讀不到的都不改', /才能重算/.test(no1) && /才能重算/.test(no4) && no2 && !no3 && same && did.join() === '名單0 1→0' && w3.b.map((x) => x[0] + x[1].length).join() === '名單00,名單11,名單20,名單30,名單40,另一份1' && w3.redo === '2026-10-10 09:00', { no1, no2, no3, no4, same, did, w3 });
    // 811、14：當天晚上讀到的常是前一個交易日的 → late() 拿那一天的資料補；那天的還沒到就先不列
    const lf = dir + '/tpex/bot-lists/2026-10-08.json', put = (o) => fs2.writeFileSync(lf, JSON.stringify(o)), lg = () => { const j = JSON.parse(fs2.readFileSync(lf, 'utf8')); return j.b.concat(j.s).map((x) => x[0] + '=' + x[1].map((c) => c[0])).join('|'); };
    const scr = (o) => async (u) => (u.includes('date=2026-10-08') ? Object.assign({ status: 'ok', date: '2026-10-08', marginReady: true, params: { mup: 500, mf: 300 }, rows: [{ code: '9604', name: '丁四' }, { code: '9605', name: '戊五' }] }, o) : null);
    put({ status: 'ok', date: '2026-10-08', b: [['甲單', [['9601', '甲一']]], ['疑似主力融資買進(14)', [['9604', '丁四']]]], s: [['隔日沖買超(811)', [['9609', '舊的']]]] });
    await M.late(dir, scr({ marginReady: false })); const l1 = lg();
    fs2.mkdirSync(dir + '/tpex/daytrade', { recursive: true }); fs2.writeFileSync(dir + '/tpex/daytrade/2026-10-08.json', JSON.stringify({ date: '2026-10-08', rows: [{ code: '9606', name: '己六' }] }));
    await M.late(dir, scr()); const l2 = lg(), again = await M.late(dir, scr()); await M.late(dir, async () => { throw new Error('斷線'); }); const l3 = lg();
    check('機器人名單補 811、14：那天的還沒到就先不列、到了補成那一天的、讀不到不動', l1 === '甲單=9601' && l2 === '甲單=9601|疑似主力融資買進(14)=9604,9605|隔日沖買超(811)=9606' && !again.length && l3 === l2, { l1, l2, again, l3 });
    fs2.unlinkSync(lf);
    check('0 檔的名單分得出「沒讀到」和「真的沒有」', ['讀取中…', '後端暫時連不上，等一下再試', '期交所擋住，沒有股期開盤價，看不出股期黑K', '股期 08:45 開盤後才看得出黑K（這台還沒有前一個交易日的股期開盤價）', '讀取失敗，稍後再試'].every((x) => M.UNREAD.test(x)) && !['目前沒有', '這天沒有'].some((x) => M.UNREAD.test(x)));
    for (let i = 1; i <= M.KEEP + 3; i++) M.save(dir, g({ date: '2026-11-' + String(i).padStart(2, '0') }), '2026-12-17T18:50');
    const fl = fs2.readdirSync(dir + '/tpex/bot-lists').sort(), one = JSON.parse(fs2.readFileSync(dir + '/tpex/bot-lists/' + fl[fl.length - 1], 'utf8'));
    check('機器人名單存檔：只留最近 ' + M.KEEP + ' 天，格式是網頁讀得懂的那種', fl.length === M.KEEP && fl[0] === '2026-11-04.json' && one.status === 'ok' && one.date === '2026-11-18' && one.b[0][1][0][0] === '9601', fl); fs2.rmSync(dir, { recursive: true }); }

  // ===== P. 選股模型、天燈、系統選股、天燈直線、月線攻防、機器人代碼也要有前一天的（2026-12-23 使用者：「選股模型那幾組只有最新的一天，這樣不行，我之前的也要」）=====
  try {
  const PF = { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['首次4天燈'], s: [] } }) };
  let go = null; const wait = new Promise((r) => { go = r; });
  const open = async (x) => { const stP = Object.assign({ daily: [], minute: [], home: [], twoDays: true }, x), OP = await newPage(browser, errs, stP, null, '/pick', PF); await OP.page.evaluate(HELP); await OP.page.evaluate(() => {
    window.T_as2 = async (v, n) => { document.querySelector('#spkOpts [data-spk-asof="' + v + '"]').click(); for (let i = 0; i < (n || 80); i++){ await new Promise((r) => setTimeout(r, 100)); if (SPK.P.conds.every((o) => o.m)) break; } };
    window.T_grp = () => { const o = {}; SPK.P.conds.forEach((c) => { (o[c.g] = o[c.g] || {})[c.n] = c.m ? [...c.m.keys()].sort().join() : null; }); return o; };
    window.T_old = () => T_gls().filter((x) => x.old).map((x) => x.t);
    window.T_sh = () => [STK.a.models.asOf, STK.a.fl.date, STK.a.own.date, STK.a.dayUsed, LMP.data.date, JSON.stringify(Object.keys(STK.a.scr).sort().map((k) => (STK.a.scr[k].length))), !!(STK.a.bot && STK.a.bot.b.length > 3)].join('|');
  }); await OP.page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }); await OP.page.evaluate(() => T_wait()); await OP.page.waitForFunction(() => STK.a.scrAt && !STK.a.scrBusy && STK.a.fl.rows && STK.a.own.rows, null, { timeout: 30000 }).catch(() => {}); return { st: stP, page: OP.page, ctx: OP.ctx }; };
  const [A, N, O2, W] = await Promise.all([open({ past: 'ok' }), open({ past: 'none' }), open({ past: 'old' }), open({ past: 'wait', pastGo: wait })]);
  const m0 = MODELS.models[0].name;
  const p1 = await A.page.evaluate(async () => { spkRender(); const s0 = T_sh(), day = T_grp(); await T_as2('prev'); const g = T_grp(), old = T_old(), s1 = T_sh(), list = T_list(); SPK.sel.b = ['首次4天燈', '動能排行(250)']; spkRender(); const goneTx = document.getElementById('spkSel').textContent; SPK.sel.b = ['首次4天燈']; spkRender(); const px = (SPK.rows || []).map((r) => r.code + ':' + r.price), opts = document.getElementById('spkOpts').textContent; await T_as2('day'); return { s0, s1, day, g, old, list, px, opts, goneTx, back: Object.keys(day).flatMap((k) => Object.keys(day[k]).filter((n) => T_grp()[k][n] !== day[k][n]).map((n) => [k, n, day[k][n], T_grp()[k][n]])) }; });
  const gm = p1.g['選股模型'] || {}, gl = p1.g['天燈（13・21・34・55）'] || {}, gs = p1.g['系統選股範本'] || {};
  check('切前一天：選股模型換成那一天選到的，當天的不混進來；最小阻力線偏多也是那一天的', gm[m0] === '9604,9606' && gm['最小阻力線・偏多'] === '9607' && Object.keys(gm).filter((k) => ![m0, '最小阻力線・偏多'].includes(k)).every((k) => gm[k] === '') && (p1.day['選股模型'] || {})[m0] !== gm[m0], { gm, day: p1.day['選股模型'] });
  check('切前一天：首次4天燈、密集4天燈也有了（八個條件跟當天一樣多）', gl['首次4天燈'] === '9601' && Object.keys(gl).length === Object.keys(p1.day['天燈（13・21・34・55）']).length && Object.keys(gl).some((k) => /^密集4/.test(k) && gl[k].includes('9603')) && p1.list.join() === '9601', { gl, l: p1.list });
  check('切前一天：系統選股範本、天燈直線、月線回測、機器人代碼都換成那一天的', gs['創高黑龍'] === '9604' && gs['VCP 收斂'] === '9604' && p1.g['天燈直線']['紅線・首次天燈'] === '9605' && p1.g['自選條件']['月線回測長紅站回'] === '9607' && p1.g['機器人代碼']['強中強(888)'] === '9604,9608' && Object.keys(p1.g['機器人代碼']).length === 1 && /動能排行\(250\)（沒有前一天的）/.test(p1.goneTx) && p1.day['系統選股範本']['創高黑龍'] === '9601,9605' && p1.day['天燈直線']['紅線・首次天燈'] === '9601,9603', { gs, fl: p1.g['天燈直線'], own: p1.g['自選條件'], bot: p1.g['機器人代碼'], dayScr: p1.day['系統選股範本'], dayFl: p1.day['天燈直線'] });
  check('每一組都有前一天的：沒有任何一組標「還是最新的」', p1.old.length === 0 && !/還是最新的/.test(p1.opts), { old: p1.old, o: p1.opts });
  check('切來切去：共用的那幾份資料畫完都換回當天的，切回當天每一組跟原本一樣', p1.s0 === p1.s1 && /^2026-12-17\|2026-12-17\|2026-12-17\|2026-12-17\|/.test(p1.s0) && p1.back.length === 0, [p1.s0, p1.s1, p1.back]);
  const cnt = (k) => A.st.ask.filter((x) => x === k).length;
  check('前一天的每一份只問一次（系統選股一個範本問一次）', ['models', 'lamp', 'fl', 'own', 'bot'].every((k) => cnt(k) === 1) && cnt('scr') >= 8 && cnt('scr') <= 18, A.st.ask.join());
  const p2 = await N.page.evaluate(async () => { spkRender(); const day = T_grp(); await T_as2('prev', 30); return { day, g: T_grp(), old: T_old(), opts: document.getElementById('spkOpts').textContent, sel: document.getElementById('spkSel').textContent }; });
  check('那一天真的沒有：那幾組照舊列最新的、組名旁邊標「還是最新的」，上面那行也寫出來；首次4天燈退回用最近 5 根算、寫「沒有前一天的」', ['選股模型', '天燈直線', '自選條件', '機器人代碼', '系統選股範本'].every((x) => p2.old.includes(x)) && p2.g['系統選股範本']['創高黑龍'] === '9601,9605' && p2.g['選股模型'][m0] === p2.day['選股模型'][m0] && /還是最新的/.test(p2.opts) && /首次4天燈（沒有前一天的）/.test(p2.sel), { old: p2.old, sel: p2.sel, o: p2.opts });
  const p3 = await O2.page.evaluate(async () => { await T_as2('prev', 30); return { old: T_old(), g: T_grp() }; });
  check('後端還沒更新（不認得日期、回最新那份）：不會把最新的當成前一天的', p3.old.includes('選股模型') && p3.old.includes('機器人代碼') && !('首次4天燈' in (p3.g['天燈（13・21・34・55）'] || {})), { old: p3.old, l: Object.keys(p3.g['天燈（13・21・34・55）'] || {}) });
  const p4 = await W.page.evaluate(async () => { SPP = sppNew(''); await T_as2('prev', 12); return { g: T_grp(), old: T_old(), list: document.getElementById('spkList').textContent.slice(0, 30) }; });
  go(); const p5 = await W.page.evaluate(async () => { for (let i = 0; i < 80; i++){ await new Promise((r) => setTimeout(r, 100)); if (SPK.P.conds.every((o) => o.m)) break; } return { g: T_grp(), list: T_list() }; });
  const isNull = (o) => o && Object.keys(o).length > 0 && Object.values(o).every((v) => v === null);
  check('前一天的還在讀：那幾組顯示「…」，不拿最新的充數；讀到以後自己補上', isNull(p4.g['選股模型']) && isNull(p4.g['天燈（13・21・34・55）']) && isNull(p4.g['天燈直線']) && isNull(p4.g['自選條件']) && isNull(p4.g['機器人代碼']) && p4.g['系統選股範本']['創高黑龍'] === null && p4.old.length === 0 && /還在讀/.test(p4.list) && p5.g['選股模型'][m0] === '9604,9606' && p5.list.join() === '9601', { p4: ['選股模型', '天燈直線', '自選條件', '機器人代碼', '系統選股範本'].map((k) => p4.g[k]), old: p4.old, l: p4.list, p5: p5.list, p5m: p5.g['選股模型'] });
  if (SHOTS){ await A.page.evaluate(() => T_as2('prev')); await A.page.screenshot({ path: SHOTS + '/pick_prev_all.png' }); }
  await Promise.all([A, N, O2, W].map((x) => x.ctx.close()));
  } catch (e){ check('每一組都有前一天的這一段跑得完', false, String(e).slice(0, 300)); }

  }
  if (PART !== 'a'){
  // ===== R. 查個股（2026-12-25 使用者：股名下面多一格，打 2313 或華通就看得到那一檔的資料、K 線圖和副圖；查到可以加入自選股）=====
  try {
  const stR = { daily: [], minute: [], home: [], twoDays: true }, R0 = await newPage(browser, errs, stR, null, '/pick', { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['主力連買3天'], s: [] } }) }), pg = R0.page;
  await pg.evaluate(HELP); await pg.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }); await pg.evaluate(() => T_wait());
  await pg.waitForFunction(() => document.getElementById('spkFrame')._spkReady, null, { timeout: 30000 });
  await pg.evaluate(() => { window.R_ql = () => [...document.querySelectorAll('#spkQl button')].map((x) => x.textContent + (x.classList.contains('on') ? '*' : '')); window.R_bar = () => document.getElementById('spkStock').textContent.replace(/\s+/g, ' '); window.R_top = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }; });
  const frame = (c) => pg.waitForFunction((x) => { const f = document.getElementById('spkFrame'); return f._spkCode === x && T_fr().code === x; }, c, { timeout: 15000 }).then(() => true, () => false);
  const r0 = await pg.evaluate(() => ({ code: SPK.code, st: R_top('#spkStock'), f: R_top('.spk-find'), fr: R_top('#spkFrame'), ph: document.getElementById('spkQ').placeholder, wl: document.querySelector('#spkWl .wl-star').className }));
  check('股名下面、K 線圖上面多一格「查個股」，旁邊是「加入自選股」', r0.st[1] <= r0.f[0] && r0.f[1] <= r0.fr[0] + 1 && r0.f[1] - r0.f[0] < 60 && /查個股/.test(r0.ph) && /spk-wl/.test(r0.wl) && !/ on/.test(r0.wl), r0);
  await pg.click('#spkQ'); await pg.keyboard.type('96', { delay: 20 });
  const r1 = await pg.evaluate(() => R_ql()); await pg.keyboard.press('ArrowDown'); const r1b = await pg.evaluate(() => [R_ql(), SPK.code]);
  check('打字就列出符合的（最多 8 檔）；上下鍵在清單裡選，不會換掉名單的股票', r1.length === 8 && r1[0] === '9601甲一*' && r1b[0][1] === '9602乙二*' && r1b[1] === r0.code, { r1, r1b });
  await pg.keyboard.press('Enter'); const r2f = await frame('9602');
  const r2 = await pg.evaluate(() => { spkRender(); return { code: SPK.code, inList: T_list().includes('9602'), bar: R_bar(), q: document.getElementById('spkQ').value, open: !document.getElementById('spkQl').hidden, foc: document.activeElement.id, on: document.querySelectorAll('#spkList tr.on').length }; });
  check('查名單以外的股票：上面有收盤、主力、外資、投信、散戶，寫「查個股」，K 線圖也換過去；名單留著', r2f && r2.code === '9602' && !r2.inList && ['乙二', '80.0', '主力 -800 連賣3', '外資 +500 連買3', '投信 0', '散戶 -500', '查個股'].every((x) => r2.bar.includes(x)) && r2.q === '' && !r2.open && r2.foc !== 'spkQ' && r2.on === 0, r2);
  const r3 = await pg.evaluate(async () => { document.querySelector('#spkOpts [data-spk-asof="prev"]').click(); await T_wait(); await new Promise((x) => setTimeout(x, 400)); spkRender(); const a = [SPK.code, R_bar()]; document.querySelector('#spkOpts [data-spk-asof="day"]').click(); await T_wait(); spkRender(); return { a, b: SPK.code }; });
  check('查的那檔還在看的時候切前一天：不會跳走，數字換成那一天的', r3.a[0] === '9602' && r3.b === '9602' && /查個股/.test(r3.a[1]), r3);
  await pg.keyboard.press('ArrowDown'); await pg.waitForTimeout(100);
  const r4 = await pg.evaluate(() => [SPK.code, T_list()[0], /查個股/.test(R_bar()), SPK.find]);
  check('查完按 ↓ 就回到名單第一檔', r4[0] === r4[1] && !r4[2] && r4[3] === '', r4);
  await pg.click('#spkQ'); await pg.keyboard.type('庚七'); await pg.click('[data-spk-go]'); await frame('9607');
  const r5 = await pg.evaluate(() => [SPK.code, R_bar(), document.querySelectorAll('#spkList tr.on').length]);
  check('打名稱按「查」：在名單裡的就選到那一列，散戶寫連賣幾天', r5[0] === '9607' && /散戶 -91 連賣4/.test(r5[1]) && !/查個股/.test(r5[1]) && r5[2] === 1, r5);
  await pg.click('#spkWl .wl-star'); const r6 = await pg.evaluate(() => { const m = document.getElementById('wlPick'), r = m && m.getBoundingClientRect(), t = r && document.elementFromPoint(r.left + 20, r.top + 12); return { h: m && m.querySelector('.wl-pick-h').textContent, top: !!(t && t.closest('#wlPick')) }; });
  await pg.locator('#wlPick [data-wlpick]').first().click(); const r7 = await pg.evaluate(() => ({ has: wlHas('9607'), on: document.querySelector('#spkWl .wl-star').classList.contains('on'), after: getComputedStyle(document.querySelector('#spkWl .wl-star'), '::after').content, pick: SPK.on, code: SPK.code }));
  await pg.evaluate(() => spkRender()); await pg.click('#spkWl .wl-star'); const r8 = await pg.evaluate(() => [wlHas('9607'), document.querySelector('#spkWl .wl-star').classList.contains('on')]);
  check('加入自選股：跳出分組選單、選一組就加進去，按鈕變「已在自選股」；再點一下移除', /9607 庚七/.test(r6.h || '') && r6.top && r7.has && r7.on && /已在自選股/.test(r7.after) && r7.pick && r7.code === '9607' && !r8[0] && !r8[1], { r6, r7, r8 });
  await pg.evaluate(() => { window.R_toast = []; const f = window.showToast; window.showToast = (x) => { R_toast.push(x); return f(x); }; });
  await pg.click('#spkQ'); await pg.keyboard.type('不存在的'); const r9a = await pg.evaluate(() => document.getElementById('spkQl').textContent); await pg.keyboard.press('Enter'); await pg.waitForTimeout(150);
  const r9 = await pg.evaluate(() => [SPK.code, R_toast.some((x) => x.includes('找不到「不存在的」'))]); await pg.keyboard.press('Escape');
  await pg.click('#spkQ'); await pg.keyboard.type('0099'); await pg.keyboard.press('Enter'); const r9f = await frame('0099'); const r10 = await pg.evaluate(() => [SPK.code, R_bar()]);
  check('打錯的名稱：講找不到、圖不動；名單沒有收的代號（ETF 之類）照樣開得了圖', /找不到/.test(r9a) && r9[0] === '9607' && r9[1] && r9f && r10[0] === '0099' && /^0099查個股/.test(r10[1]), { r9a, r9, r9f, r10 });
  await pg.evaluate(() => T_el('主力連買5天') ? T_el('主力連買5天').click() : T_sel(['外資買超'])); await pg.waitForTimeout(200);
  const r11 = await pg.evaluate(() => [SPK.code, T_list()[0], SPK.find]);
  check('查完再點別的條件：跳到新名單的第一檔', r11[0] === r11[1], r11);
  const r12 = []; for (const [w, h] of [[1366, 768], [1600, 950], [1920, 1000]]){ await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(200); r12.push(await pg.evaluate(() => { const f = R_top('.spk-find'), fr = R_top('#spkFrame'); return [innerWidth, f[1] - f[0], fr[1] - fr[0], document.querySelector('.spk-lcol').scrollWidth - document.querySelector('.spk-lcol').clientWidth]; })); }
  check('1366、1600、1920 寬：查個股那一排只佔一行、沒有超出去，圖還有五百多高', r12.every((x) => x[1] <= 48 && x[3] <= 0 && x[2] >= 480), r12);
  if (SHOTS) await pg.screenshot({ path: SHOTS + '/pick_find.png' });
  await R0.ctx.close();
  } catch (e){ check('查個股這一段跑得完', false, String(e).slice(0, 400)); }
  // ===== T. 右上角「教學」（2026-12-25 使用者：「這些解釋要放在教學裡面，文字的教學跟影片教學」）=====
  try {
  const stT = { daily: [], minute: [], home: [], twoDays: true }, T0 = await newPage(browser, errs, stT, null, '/pick', { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['主力連買3天'], s: [] } }) }), pg = T0.page;
  let vids = [{ key: 'basic-chart', title: 'K線圖怎麼用', section: '基礎', file: 'a.mp4', duration: 60 }];
  await pg.route('**/tut-assets/index.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ videos: vids }) }));
  await pg.evaluate(HELP); await pg.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }); await pg.evaluate(() => T_wait());
  await pg.evaluate(() => { tutState.list = null; });
  await pg.click('[data-spk-guide]'); await pg.waitForTimeout(400);
  const t1 = await pg.evaluate(() => { const box = document.getElementById('guideInner'), nav = document.querySelector('.gd-nav').getBoundingClientRect(), h = document.getElementById('gd-s-pick').getBoundingClientRect(), t = document.elementFromPoint(nav.left + 30, nav.top + 20);
    return { gap: Math.round(h.top - nav.bottom), navTop: Math.round(nav.top - box.getBoundingClientRect().top), front: !!(t && t.closest('#guideModal')), vis: [...document.querySelectorAll('#guideBody [data-gd-vnew]')].filter((x) => !x.hidden).map((x) => x.dataset.gdVideo), all: document.querySelectorAll('#guideBody [data-gd-vnew]').length,
      names: GUIDE_TERMS.flatMap((g) => g[1].map((x) => x[0])).join('|'), bad: /undefined|\[object/.test(document.getElementById('guideBody').textContent), dup: GUIDE_TERMS.filter((g) => new Set(g[1].map((x) => x[0])).size !== g[1].length).map((g) => g[0]) }; });
  check('選股頁右上角「教學」：蓋在選股頁上面、直接捲到「選股頁」那一段，上面的目錄黏著', t1.front && t1.gap >= 0 && t1.gap < 40 && t1.navTop >= 0 && t1.navTop <= 2 && !t1.bad && !t1.dup.length, t1);
  check('還沒錄好的影片不放「看影片」鈕，影片清單裡有的才出現', t1.all > 10 && t1.vis.join() === 'basic-chart', t1);
  const t2 = await pg.evaluate(() => { const miss = {}; ['b', 's'].forEach((sd) => { const cs = spkBuild(sd).conds; miss[sd] = cs.filter((c) => [SPK_G4, SPK_G4S, SPK_G6, SPK_G5].includes(c.g)).map((c) => c.n).filter((n) => !GUIDE_TERMS.some((g) => g[1].some((x) => x[0].replace(/（空方[^）]*）/g, '') === n || x[0].includes(n)))); }); return miss; });
  check('強勢股、弱勢股、週轉率、竭盡每一組在名詞解釋裡都有', !t2.b.length && !t2.s.length, t2);
  const t2b = await pg.evaluate(() => { const T = sptTerms(), nm = (g) => { const x = T.find((r) => r[0].startsWith(g)); return x ? x[1].map((r) => r[0]).join('|') : ''; }, box = document.getElementById('guideBody').textContent, lp = nm('選股頁・量價（價');   // 天燈、地燈（2026-12-30 起在「量價」分頁）：名詞解釋直接用量價那張表，不另外手寫一份
    return { lp, miss: SPT_LP.concat([SPT_ANY]).filter((x) => !lp.includes(x[1]) || (x[2] && !lp.includes(x[2])) || !box.includes(x[1])).map((x) => x[1]), v: SPT_V.filter((x) => !nm('選股頁・量價（量').includes(x[1])).map((x) => x[1]), n: SPT_LP.length, old: GUIDE_TERMS.some((g) => ['選股頁・天燈', '選股頁・地燈（空方）'].includes(g[0])) }; });
  check('天燈、地燈（量價分頁那幾顆）在名詞解釋裡每一顆都有，跟按鈕同一張表', t2b.n > 8 && !t2b.miss.length && !t2b.v.length && !t2b.old, t2b);
  const code0 = await pg.evaluate(() => SPK.code); await pg.keyboard.press('ArrowDown'); await pg.waitForTimeout(80);
  await pg.click('[data-gd-nav="terms"]'); const t3 = await pg.evaluate(() => [SPK.code, Math.round(document.getElementById('gd-s-terms').getBoundingClientRect().top - document.querySelector('.gd-nav').getBoundingClientRect().bottom)]);
  await pg.keyboard.press('Escape'); const t4 = await pg.evaluate(() => [document.getElementById('guideModal').hidden, SPK.on]); await pg.keyboard.press('ArrowDown'); await pg.waitForTimeout(80); const code1 = await pg.evaluate(() => SPK.code);
  check('教學開著時 ↑↓ 不會換掉後面的股票；按目錄跳到那一段；Esc 只關教學，選股頁還在', t3[0] === code0 && t3[1] >= 0 && t3[1] < 40 && t4[0] && t4[1] && code1 !== code0, { code0, t3, t4, code1 });
  await pg.evaluate(() => spkClose()); await pg.evaluate(() => openGuidePanel()); await pg.click('#guideBody [data-gd-go="pick"]'); const t5 = await pg.evaluate(() => [SPK.on, document.getElementById('guideModal').hidden]);
  check('首頁的教學按「去選股頁」：教學關掉、選股頁打開', t5[0] && t5[1], t5);
  await T0.ctx.close();
  } catch (e){ check('教學這一段跑得完', false, String(e).slice(0, 400)); }
  // ===== U. 老師連三買、四樓梯、大主力前20（2026-12-25 使用者：「加老師連三買」）=====
  try {
  const T2 = '2026-12-15', NEXT = '2026-12-18';
  const FO = { '9601': [2, 3, 4], '9602': [3, -1, 1], '9603': [4, 5, -1], '9604': [-3, -4, -5], '9605': [0, 1, 2], '9607': [2, 3, 0], '9608': [5, 6, 7] }, FD = { [T2]: 0, [PREV]: 1, [DATE]: 2 };   // 外資連買幾天：[前兩天, 前一天, 當天]
  const uChips = (date) => { const j = chips(date), i = FD[date], ds = [DATE, PREV, T2]; j.dates = ds; j.institutionalDates = ds; Object.keys(j.stocks).forEach((c) => { j.stocks[c].streak.foreign = FO[c][i]; }); return j; };
  const uRank = (date) => { const j = rank(date); j.rows = ['9607', '9608'].filter((c) => FO[c][FD[date]]).map((c) => Object.assign({}, j.rows[0], { code: c, name: '全' + c, fs: FO[c][FD[date]], f: 10 * FO[c][FD[date]] })); return j; };   // 9607 當天外資沒買沒賣：全市場那份就沒有這一列
  const Y4 = [1, 9, 21, 40], N4 = [-1, -9, -2, -4];
  const uLamp = (date, old) => { const L = LAMP(); L.date = date; L.complete = true; const row = (c, st, v, v20) => ['9' + c, '梯' + c, 50, 1, v20 || 2000, 0, 4, 0, [0, 0, 0, 0, 0], st, v];
    L.rows = [row('601', Y4, 800), row('602', Y4, 500), row('603', date === PREV ? [1, 9, 21, -40] : Y4, 900), row('604', N4, 700), row('605', Y4, 5000), row('606', N4, 600), row('607', Y4, 501, 100), row('608', Y4, 499), row('610', [1, 1, 1, 0], 900)];   // 9607 均量才 100、當天有量：照列；9608 均量夠、當天 499 張：不列
    if (old) L.rows.forEach((r) => r.pop()); else L.fields.push('vol'); return L; };
  const uBm = (pv) => { const j = pv ? brokerPrev() : broker(); j.rows['9608'][9] = 499; j.rows['9400'][15] = 300; return j; };   // 9608 主力買最多、當天量 499 張：進得了前 20 名，但不列
  const open = async (x) => { const stU = { daily: [], minute: [], home: [], hold: null }, U0 = await newPage(browser, errs, stU, null, '/', { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['老師連三買'], s: ['老師連三賣'] } }) }), c = U0.ctx, J = (o) => ({ contentType: 'application/json', body: JSON.stringify(o) }), D = (r) => new URL(r.request().url()).searchParams.get('date') || x.date || DATE;
    await c.route('**/api/chips-daily**', async (r) => { const d = D(r); (stU.cd = stU.cd || []).push(d); if (x.hold && d === PREV) await x.hold; return r.fulfill(J(uChips(d))); });
    await c.route('**/api/inst-rank**', (r) => r.fulfill(J(uRank(D(r)))));
    await c.route('**/api/broker-main**', (r) => r.fulfill(J(uBm(/day=prev/.test(r.request().url())))));
    await c.route('**/api/stair-streak**', (r) => { stU.tw = (stU.tw || 0) + 1; return r.fulfill(Object.assign(J({ status: 'ok', date: DATE, complete: true, days: [T2, PREV, DATE].map((d, i) => ({ date: d, chips: null, state: i ? 'ok' : 'base' })), count: 0, rows: [], fields: ['code', 'name', 'm', 'a', 'close', 'last', 't', 'k'] }), { headers: { 'cache-control': 'no-store' } })); });   // 這一段是舊後端（沒有欄位 x）：老師連三買照以前的算法。新的在 teacher_x_check.js
    await c.route('**/api/lamp4**', (r) => { const d = new URL(r.request().url()).searchParams.get('date'); return r.fulfill(Object.assign(J(uLamp(d || x.lamp || DATE, x.old)), { headers: { 'cache-control': 'no-store' } })); });
    await U0.page.goto(O + '/pick', { waitUntil: 'domcontentloaded' }); await U0.page.evaluate(HELP);
    await U0.page.evaluate(() => { window.T_u = (n) => { const o = SPK.P.conds.find((k) => k.n === n); return o ? (o.m ? [...o.m.keys()].sort().join() : null) : 'x'; }; window.T_uw = async (n, w) => { for (let i = 0; i < 90; i++){ if (SPK.P && T_u(n) === w) return true; await new Promise((r) => setTimeout(r, 100)); } return false; }; });
    await U0.page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }); await U0.page.evaluate(() => T_wait()); return Object.assign(U0, { st: stU }); };
  let go; const hold = new Promise((r) => { go = r; });
  const [A, B, C, W] = await Promise.all([open({}), open({ date: PREV, lamp: DATE }), open({ old: true }), open({ hold })]);
  const u1 = await A.page.evaluate(async () => { await T_uw('老師連三買', '9601,9603,9607'); const g = (n) => (SPK.P.conds.find((k) => k.n === n) || {}).g; const o = { ts: T_u('老師連三買'), st: T_u('四樓梯多方'), top: T_u('大主力前20'), c10: T_u('主力連買10天'), g: [g('老師連三買'), g('四樓梯多方'), g('大主力前20')], list: T_list().sort().join(), order: [...SPK.P.by['大主力前20'].m.keys()], tip: SPK.P.by['老師連三買'].tip };
    document.querySelector('[data-spk-side="s"]').click(); await new Promise((r) => setTimeout(r, 300)); o.s = [T_u('老師連三賣'), T_u('四樓梯空方'), T_u('大主力賣超前20'), T_list().join()]; o.sg = [g('老師連三賣'), g('四樓梯空方'), g('大主力賣超前20')];
    o.other = ['b', 's'].map((sd) => stkBuild('a', sd).strats.filter((x) => /四樓梯|大主力/.test(x[0])).length).join();
    o.brd = ['b', 's'].map((sd) => { const B = stkBuild('a', sd), n = STK_TS[sd], m = B.solo.get(n), st = B.strats.find((x) => x[0] === n), pk = spkBuild(sd).by[n]; return !!m && !!st && st[1] === m.size && !!pk && !!pk.m && [...m.keys()].sort().join() === [...pk.m.keys()].sort().join() && m.size > 0; }).join();
    document.querySelector('[data-spk-side="b"]').click(); return o; });
  check('四樓梯多方：四組都在多方、當天量 500 張以上（均量不到 500 也列；當天 499 張、有一組還沒亮過的不列）', u1.st === '9601,9602,9603,9605,9607' && u1.g[1] === '天燈（13・21・34・55）', u1);
  check('老師連三買（舊後端）：再加外資到「前一個交易日」連買 3 天以上（當天轉賣的照列、當天才滿 3 天的不列、全市場那份當天沒列的也查得到）', u1.ts === '9601,9603,9607' && u1.list === u1.ts && u1.g[0] === '籌碼連買' && /前一個交易日為止連買 3 天/.test(u1.tip) && /12\/17/.test(u1.tip), u1);
  check('空方反過來：四樓梯空方、老師連三賣；盤後選股統計（跟寄信、手機共用）沒有多出四樓梯、大主力，老師連三買／賣那一條跟選股頁同一份（2026-12-26 使用者要同步）', u1.s[0] === '9604' && u1.s[1] === '9604,9606' && u1.s[3] === '9604' && u1.sg.join() === '籌碼連賣,地燈（13・21・34・55）,老師主力（分點）' && u1.other === '0,0' && u1.brd === 'true,true', u1);
  // 2026-12-26 使用者：籌碼連買再加「主力＋外資＋投信同時買」「外資＋投信同時買」，老師連三買排最後
  const u9 = await A.page.evaluate(async () => { const sub = (a, b) => a.every((c) => b.includes(c)), ks = (n) => { const o = SPK.P.by[n]; return o && o.m ? [...o.m.keys()].sort() : null; }, grp = (g) => SPK.P.conds.filter((k) => k.g === g).map((k) => k.n), shown = () => T_all(() => [...document.querySelectorAll('#spkConds .spk-grp')].map((x) => [x.querySelector('.spk-gl').childNodes[0].textContent.trim(), [...x.querySelectorAll('.spk-c[data-spk-c]')].map((c) => c.dataset.spkC)]));
    const src = stkCoSrc(), raw = (sg) => src.codes.filter((c) => { const x = src.of(c); return sg * x.mn > 0 && sg * x.fn > 0 && sg * x.tn > 0; }).sort();
    const o = { g: grp('籌碼連買'), g2: grp('外資・投信'), co: ks('主力＋投信同時買'), co3: ks('主力＋外資＋投信同時買'), mf: ks('主力＋外資同時買'), mfTip: (SPK.P.by['主力＋外資同時買'] || {}).tip, mfRaw: src.codes.filter((c) => { const x = src.of(c); return x.mn > 0 && x.fn > 0; }).sort(), ft: ks('外資＋投信同時買'), fb: ks('外資買超'), tb: ks('投信買超'), raw: raw(1), tip: SPK.P.by['主力＋外資＋投信同時買'].tip, dom: (shown().find((x) => x[0] === '籌碼連買') || [0, []])[1] };
    o.okMf = !!o.mf && sub(o.co3, o.mf) && o.mf.join() === o.mfRaw.join() && o.mf.length > o.co3.length && /主力、外資同一天都買超就列，不看投信/.test(o.mfTip || '');
    o.ok = !!o.co3 && sub(o.co3, o.co) && sub(o.co3, o.fb) && sub(o.co3, o.tb) && sub(o.co3, o.ft) && o.co3.join() === o.raw.join() && o.ft.join() === o.fb.filter((c) => o.tb.includes(c)).join();
    const keep = SPK.sel.b.slice(); SPK.sel.b = ['主力＋外資＋投信同時買']; spkRender(); o.list = T_list().sort().join(); SPK.sel.b = keep; spkRender();
    document.querySelector('[data-spk-side="s"]').click(); await new Promise((r) => setTimeout(r, 300));
    o.sg = grp('籌碼連賣'); o.s3 = ks('主力＋外資＋投信同時賣'); o.sraw = raw(-1); o.sft = ks('外資＋投信同時賣'); o.sg2 = grp('外資・投信');
    o.other = ['b', 's'].map((sd) => { const B = stkBuild('a', sd), P = spkBuild(sd); return [STK_COMF[sd], SPK_CO3[sd], STK_COFT[sd]].map((n) => { const m = B.solo.get(n), st = B.strats.find((x) => x[0] === n), pk = P.by[n]; return !!m && !!st && st[1] === m.size && !!pk && !!pk.m && [...m.keys()].sort().join() === [...pk.m.keys()].sort().join() && (sd === 's' || m.size > 0) && P.conds.filter((x) => x.n === n).length === 1 ? 1 : 0; }).join('') + ':' + B.strats.filter((x) => x[2] === (sd === 's' ? '籌碼連賣' : '籌碼連買')).map((x) => x[0]).slice(-5).join('>'); }).join('|');
    document.querySelector('[data-spk-side="b"]').click(); await new Promise((r) => setTimeout(r, 300)); return o; });
  check('籌碼連買多三條（2026-12-26 稍晚再加「主力＋外資同時買」：不看投信，一定包住三方那一條）：「主力＋外資＋投信同時買」（同一天三方都買超，一定在「主力＋投信同時買」裡面）、「外資＋投信同時買」（從外資・投信那一組搬過來）；老師連三買排最後',
    u9.g.slice(-5).join() === '主力＋投信同時買,主力＋外資同時買,主力＋外資＋投信同時買,外資＋投信同時買,老師連三買' && u9.dom.slice(-5).join() === u9.g.slice(-5).join() && u9.g2.join() === '外資買超,外資連買3天,投信買超,投信連買3天' && u9.ok && u9.okMf && u9.co3.length > 0 && u9.co3.length < u9.co.length && u9.ft.length >= u9.co3.length && u9.list === u9.co3.join() && /同一天都買超/.test(u9.tip), u9);
  check('空方：主力＋外資＋投信同時賣、外資＋投信同時賣，老師連三賣排最後；盤後選股統計（看盤版面、手機共用）也有這兩條，名單跟這一頁一模一樣、排在同一個位置（2026-12-26 使用者要同步）',
    u9.sg.slice(-5).join() === '主力＋投信同時賣,主力＋外資同時賣,主力＋外資＋投信同時賣,外資＋投信同時賣,老師連三賣' && !!u9.s3 && u9.s3.join() === u9.sraw.join() && !!u9.sft && u9.sg2.join() === '外資賣超,外資連賣3天,投信賣超,投信連賣3天' && u9.other === '111:主力＋投信同時買>主力＋外資同時買>主力＋外資＋投信同時買>外資＋投信同時買>老師連三買|111:主力＋投信同時賣>主力＋外資同時賣>主力＋外資＋投信同時賣>外資＋投信同時賣>老師連三賣', { sg: u9.sg, s3: u9.s3, sraw: u9.sraw, sft: u9.sft, sg2: u9.sg2, other: u9.other });
  const top20 = (sg) => {   // 另外寫一份算法核對：名次＝比它大的有幾個＋1，四個面向各自平均再加起來
    const R0 = uBm().rows, K = (n) => COLS.indexOf(n), cs = Object.keys(R0), rk = (f) => { const v = cs.map((c) => sg * f(R0[c])); return v.map((a) => v.filter((b) => b > a).length + 1); }, avg = (a) => cs.map((_, i) => a.reduce((t, r) => t + r[i], 0) / a.length);
    const parts = [rk((r) => r[K('streak')]), avg([5, 10, 20].map((n) => rk((r) => r[K('d' + n)] / r[K('v' + n)]))), avg([1, 5, 10].map((n) => rk((r) => r[K('d' + n)] / r[K('shares')]))), avg([1, 5, 10].map((n) => rk((r) => r[K('a' + n)])))];
    return cs.map((c, i) => [c, parts.reduce((t, p) => t + p[i], 0)]).sort((a, b) => (Math.abs(a[1] - b[1]) > 1e-9 ? a[1] - b[1] : a[0] < b[0] ? -1 : 1)).slice(0, 20).map((x) => x[0]); };
  const e1 = top20(1), e2 = top20(-1);
  check('大主力前20：四個名次加起來最前面的 20 檔、再拿掉當天量不到 500 張的（均量小的照列）；空方反過來', e1[0] === '9608' && e1.includes('9609') && u1.order.join() === e1.filter((c) => c !== '9608').join() && !u1.c10.includes('9609') && u1.s[2] === e2.filter((c) => c !== '9608').sort().join() && e2.includes('9602') && u1.g[2] === '老師主力（分點）', { e1, e2, u1 });
  const u2 = await A.page.evaluate(async () => { document.querySelector('#spkOpts [data-spk-asof="prev"]').click(); await T_uw('老師連三買', '9602'); return { ts: T_u('老師連三買'), st: T_u('四樓梯多方'), list: T_list().join(), tip: SPK.P.by['四樓梯多方'].tip }; });
  check('切前一天：四樓梯用那一天的、外資算到再前一天', u2.ts === '9602' && u2.st === '9601,9602,9605,9607' && u2.list === '9602' && /12\/16/.test(u2.tip) && A.st.cd.includes(T2), { u2, cd: A.st.cd });
  const u3 = await B.page.evaluate(async () => { await T_uw('老師連三買', '9601,9603,9607'); return [T_u('老師連三買'), STK.a.chips.date, LMP.data.date]; });
  check('收盤後天燈先到、法人還是前一天的：不用等晚上的法人，名單就出來了', u3[0] === '9601,9603,9607' && u3[1] === PREV && u3[2] === DATE, u3);
  const u4 = await C.page.evaluate(() => [T_u('老師連三買'), T_u('四樓梯多方'), T_u('大主力前20') !== 'x', T_u('4天燈') !== 'x']);
  check('後端還沒有給當天量（舊版）：四樓梯、老師連三買不列，其他的照舊', u4[0] === 'x' && u4[1] === 'x' && u4[2] && u4[3], u4);
  const u5 = await W.page.evaluate(() => [T_u('老師連三買'), T_u('四樓梯多方'), (document.querySelector('.spk-cnt') || {}).textContent]); go();
  const u6 = await W.page.evaluate(async () => { await T_uw('老師連三買', '9601,9603,9607'); return T_u('老師連三買'); });
  check('前一天的外資還沒讀到：「…」（讀取中），不是 0 檔；讀到就補上', u5[0] === null && u5[1] === '9601,9602,9603,9605,9607' && /讀取中/.test(u5[2]) && u6 === '9601,9603,9607', { u5, u6 });
  const u7 = await A.page.evaluate(() => ['b', 's'].flatMap((sd) => [SPK_ST[sd], SPK_TOP[sd], SPK_TS[sd]]).filter((n) => !GUIDE_TERMS.some((g) => g[1].some((x) => x[0].indexOf(n) >= 0 || x[1].indexOf(n) >= 0))));
  check('這幾條在名詞解釋裡都有', !u7.length, u7);
  // ===== TW. 老師連三買「上榜次數」排行（2026-12-27 使用者：「加上榜次數排行」）=====
  try {
    const p = A.page, DS = ['2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'], z = (o) => DS.map((_, i) => o[i] || 0), px = (v, o) => DS.map((_, i) => (o && i in o ? o[i] : v));
    const TWR = [['9601', '甲一', z({ 7: 1, 8: 1, 9: 1, 10: 1 }), px(100, { 7: 110, 8: 112, 9: 115, 10: 121 }), 121, DATE], ['9603', '丙三', z({ 9: 1, 10: 1 }), px(50, { 10: 45 }), 45, DATE], ['9607', '全9607', z({ 10: 1 }), px(20, { 10: 22 }), 22, DATE],
      ['9608', '辛八', z({ 7: 1 }), px(20, { 9: 22, 10: null }), 22, PREV], ['9605', '戊五', z({ 8: 1 }), null, 30, DATE], ['9602', '乙二', z({ 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 }), px(40, { 1: 50, 6: 60, 10: 80 }), 80, DATE], ['9609', '壬九', z({ 1: 1 }), px(10), 10, DATE],
      ['9604', '丁四', z({ 9: -1, 10: -1 }), px(200, { 10: 190 }), 190, DATE], ['9606', '己六', z({ 8: -1, 10: -1 }), px(100, { 10: 80 }), 80, DATE]];
    const twOk = { status: 'ok', date: DATE, complete: true, days: DS.map((d, i) => ({ date: d, chips: '', state: !i ? 'base' : 'ok' })), count: TWR.length, rows: TWR, builtAt: DATE + 'T21:00:00+08:00', fields: ['code', 'name', 'm', 'a', 'close', 'last'], note: '' };
    const TT = { 9601: { 9: 1, 10: 1 }, 9603: { 8: 1 }, 9604: { 10: -1 } }, KK = { 9601: { 8: 1, 9: 1, 10: 1 }, 9603: { 8: 1, 9: 1 }, 9604: { 10: -1 }, 9606: { 8: -1 } }, tw2 = (ok) => Object.assign({}, twOk, { fields: [...twOk.fields, 't', 'k'], days: twOk.days.map((d, i) => (i ? Object.assign({ main: ok && i !== 7 ? 'ok' : 'none' }, d) : d)), rows: [...TWR.map((x) => [...x, z(ok ? TT[x[0]] || {} : {}), z(ok ? KK[x[0]] || {} : {})]), ...(ok ? [['9610', '癸十', z({}), px(30, { 10: 33 }), 33, DATE, z({ 8: 1, 9: 1 }), z({ 8: 1, 9: 1, 10: 1 })], ['9611', '子一', z({}), px(40, { 10: 42 }), 42, DATE, z({}), z({ 10: 1 })]] : [])] });   // 有主力資料的樣子：t＝主力＋投信、k＝只看主力
    const idx = { '2026-12-14': 20000, '2026-12-15': 20200, '2026-12-16': 21000, '2026-12-17': 20500, '2026-12-07': 18000 };
    let mode = 'warming', hits = 0, idxBars = Object.keys(idx).sort().map((d) => ({ ts: d + 'T00:00:00+00:00', close: idx[d] }));
    await A.ctx.route('**/api/stair-streak**', (r) => { hits += 1; return r.fulfill(mode === 'bad' ? { status: 502, contentType: 'application/json', body: '{}' } : ((o) => ({ contentType: 'application/json', body: JSON.stringify(o) }))(mode === 'warming' ? { status: 'warming', date: null, days: [], rows: [] } : mode === 'part' ? Object.assign({}, twOk, { complete: false }) : mode === 'two' || mode === 'nomain' ? tw2(mode === 'two') : twOk)); });
    await A.ctx.route('**/api/idx-bars/taiex**', (r) => r.fulfill(((o) => ({ contentType: 'application/json', body: JSON.stringify(o) }))({ status: 'ok', bars: idxBars })));
    await p.evaluate(async () => { document.querySelector('#spkOpts [data-spk-asof="day"]').click(); await T_uw('老師連三買', '9601,9603,9607');
      window.T_tw = () => { const t = document.querySelector('#spkList table.twk'); return { head: document.getElementById('spkSel').innerText.replace(/\s+/g, ' '), rows: t ? [...t.querySelectorAll('tbody tr')].map((r) => [...r.cells].map((c) => c.innerText.replace(/\s+/g, ''))) : null, th: t ? [...t.querySelectorAll('th')].map((c) => c.innerText.replace(/\s+/g, '')) : null, txt: document.getElementById('spkList').innerText.replace(/\s+/g, ' '), pos: (document.querySelector('.spk-pos') || {}).textContent, code: SPK.code, on: !!document.querySelector('#spkConds [data-twk-open].on') }; };
      window.T_twait = async (f) => { for (let i = 0; i < 80; i++){ if (f(T_tw())) return true; await new Promise((r) => setTimeout(r, 100)); } return false; }; });
    const w1 = await p.evaluate(() => { const b = document.querySelector('#spkConds [data-twk-open]'); return { prev: b && b.previousElementSibling.dataset.spkC, next: !b || b.nextElementSibling !== document.querySelector('#spkConds [data-slv-open]') || !!b.nextElementSibling.nextElementSibling, grp: b && b.closest('.spk-grp').querySelector('.spk-gl').childNodes[0].textContent.trim(), n: document.querySelectorAll('[data-twk-open]').length, cond: SPK.P.conds.some((k) => /上榜/.test(k.n)), stk: stkBuild('a', 'b').strats.some((x) => /上榜/.test(x[0])), sel: SPK.sel.b.join(), mob: /data-twk/.test((mShell.statKind = 'a', mStatHtml())) }; });
    check('上榜次數：按鈕在「老師連三買」後面、後面只有「預估名單」；它不是條件（沒進條件、盤後選股統計的策略、手機）；名單那份一打開頁面就讀，只讀一次', w1.prev === '老師連三買' && w1.next === false && w1.grp === '籌碼連買' && w1.n === 1 && !w1.cond && !w1.stk && !w1.mob && hits === 0 && A.st.tw === 1, { w1, hits, tw: A.st.tw });
    await p.evaluate(() => Object.assign(TWK, { data: null, at: 1, st: 'err' }));
    await p.click('#spkConds [data-twk-open]'); const w2 = await p.evaluate(async () => { await T_twait((o) => /還在準備/.test(o.txt)); return T_tw(); });
    mode = 'ok'; await p.clock.fastForward(25000); const w3 = await p.evaluate(async () => { await T_twait((o) => o.rows && /加權指數/.test(o.head)); return T_tw(); });
    check('後端還在準備：寫出來、不是空的；過一下自己補上', /還在準備/.test(w2.txt) && w2.on && !!w3.rows, { w2, w3: w3.rows });
    const col = (o, c, k) => { const r = (o.rows || []).find((x) => x[1] === c); return r ? r[o.th.findIndex((t) => t.indexOf(k) === 0)] : null; };
    check('最近一週：天數多的在前（同天數看上榜後漲跌、沒有的最後），只有別週上過榜的不列', (w3.rows || []).map((r) => r[1] + r[3]).join() === '9601' + '4天全勤,9603' + '2天,9608' + '1天,9607' + '1天,9605' + '1天', w3.rows);
    check('每天的欄位：日期、那天幾檔（最新一天＝「老師連三買」那顆的檔數）、哪幾天上榜', w3.th && w3.th.slice(4, 8).join() === '12/142檔,12/152檔,12/162檔,12/173檔' && w3.rows[1].slice(4, 8).join('') === '··外外' && w3.rows[0].slice(4, 8).join('') === '外外外外', w3.th);
    check('上榜後＝第一次上榜那天收盤 → 最新收盤（當天的漲跌不算、最新一天才上榜和還原不了的寫 —、停牌的算到最後有成交那天）；這一週＝前一週最後收盤起算', col(w3, '9601', '上榜後') === '+10.00%' && col(w3, '9601', '這一週') === '+21.00%' && col(w3, '9603', '上榜後') === '-10.00%' && col(w3, '9608', '上榜後') === '+10.00%' && col(w3, '9607', '上榜後') === '—' && col(w3, '9607', '這一週') === '+10.00%' && col(w3, '9605', '上榜後') === '—' && col(w3, '9605', '這一週') === '—', w3.rows);
    check('一行總結：檔數、每天都在、平均、漲跌幾檔，加權指數是每一檔各自同一段日期', /4 個交易日有 5 檔上過榜，每天都在的 1 檔，3 天以上 1 檔。上榜後到 12\/17 平均 \+3\.33%（3 檔：漲 2、跌 1），同一段時間加權指數 \+1\.71%。/.test(w3.head) && /每一天都照「老師連三買」的條件重算一次.*這是統計，不是買賣建議。/.test(w3.txt) && !/老師名單|對不出來|主＝/.test(w3.txt) && !/NaN|undefined/.test(w3.txt + w3.head), { head: w3.head, txt: w3.txt.slice(-160) });
    await p.click('#spkList table.twk tbody tr:nth-child(2)'); const w4 = await p.evaluate(() => T_tw()); await p.keyboard.press('ArrowDown'); const w5 = await p.evaluate(async () => { await T_twait((o) => o.code === '9608'); return Object.assign(T_tw(), { stock: document.getElementById('spkStock').innerText.replace(/\s+/g, ' ') }); });
    check('點一列、按 ↓：左邊的股票照排行的順序換，「第幾檔」也照排行', w4.code === '9603' && /第 2／5 檔/.test(w4.pos) && w5.code === '9608' && /第 3／5 檔/.test(w5.pos) && /9608/.test(w5.stock) && w5.on, { w4: [w4.code, w4.pos], w5: [w5.code, w5.pos, w5.stock.slice(0, 80)] });
    const w6 = await p.evaluate(async () => { const c = async (q) => { document.querySelector(q).click(); await new Promise((r) => setTimeout(r, 200)); return T_tw().rows.map((r) => r[1]).join(); }; const o = {}; o.s1 = await c('[data-twk-sort="since"]'); o.s2 = await c('[data-twk-sort="since"]'); o.c1 = await c('[data-twk-sort="code"]'); o.wk = await c('[data-twk-wk="1"]'); o.w = T_tw(); await c('[data-twk-wk="0"]'); await c('[data-twk-sort="n"]');
      document.querySelector('[data-spk-side="s"]').click(); await new Promise((r) => setTimeout(r, 400)); o.bear = T_tw(); document.querySelector('[data-spk-side="b"]').click(); await new Promise((r) => setTimeout(r, 400)); o.back = T_tw().rows.map((r) => r[1]).join(); return o; });
    check('點標題排序、再點一下反過來（沒有數字的一律最後）；切上一週：那一週的名單、上榜後算到最新收盤', w6.s1 === '9601,9608,9603,9607,9605' && w6.s2 === '9603,9601,9608,9607,9605' && w6.c1 === '9601,9603,9605,9607,9608' && w6.wk === '9602' && w6.w.rows[0][3] === '5天全勤' && w6.w.th[w6.w.th.length - 1] === '那一週' && col(w6.w, '9602', '上榜後') === '+100.00%' && col(w6.w, '9602', '那一週') === '+20.00%', { s1: w6.s1, s2: w6.s2, c1: w6.c1, wk: w6.wk, r: w6.w.rows });
    check('切到空方：老師連三賣的排行（跌多的在前），切回來是多方的', /老師連三賣・上榜次數/.test(w6.bear.head) && w6.bear.rows.map((r) => r[1]).join() === '9606,9604' && col(w6.bear, '9606', '上榜後') === '-20.00%' && /四樓梯空方.*連賣 3 天以上/.test(w6.bear.txt) && w6.back === '9601,9603,9608,9607,9605', { b: w6.bear.rows, back: w6.back });
    // 2026-12-28 使用者看到剛收盤就有「主外、主投」，以為是當天買的 →「加說明那行字」
    check('總結下面那行說明：格子的字看到前一個交易日為止，寫得出是哪一天；切上一週、空方跟著換；沒有主力資料時只講外資', /誰連買 3 天以上（外＝外資），都是看到前一個交易日為止：12\/17 那欄看的是到 12\/16，不是 12\/17 當天買的。.*收盤後才更新，盤中看到的是前一個交易日的。/.test(w3.head) && /12\/11 那欄看的是到 12\/10/.test(w6.w.head) && /誰連賣 3 天以上.*不是 12\/17 當天賣的/.test(w6.bear.head), [w3.head, w6.w.head, w6.bear.head]);
    mode = 'bad'; idxBars = []; await p.evaluate(() => { TWK.at = 1; TWK.st = '重問'; TWK.idxAt = 1; spkTick(); }); const w7 = await p.evaluate(async () => { await T_twait(() => TWK.st === 'err'); return T_tw().rows.length; });
    mode = 'part'; await p.evaluate(() => { TWK.at = 1; spkTick(); }); const w8 = await p.evaluate(async () => { await T_twait((o) => /還沒到齊/.test(o.head)); const tr = document.querySelector('#spkList table.twk tr[data-spk-code="9608"]'), r1 = document.querySelector('#spkList table.twk tr[data-spk-code="9601"]'); return { h: T_tw().head, cell: tr.cells[7].innerText + tr.cells[7].title, px: tr.cells[9].title, all: r1.cells[3].innerText.replace(/\s+/g, ''), foot: tr.innerText.includes('全勤') }; });
    check('重讀失敗留著原本的；當天日K沒到齊寫出來：不寫「每天都在」幾檔，還沒進來的那檔（上櫃晚到）那一格是「？」、收盤寫「還沒進來」，不是「沒有上榜」「沒有成交」', w7 === 5 && /12\/17 的日K還沒到齊/.test(w8.h) && !/每天都在/.test(w8.h) && /^？12\/17 的日K還沒進來/.test(w8.cell) && /12\/17 的日K還沒進來，這是 12\/16 的收盤/.test(w8.px) && w8.all === '4天全勤' && !w8.foot, { w7, w8 });
    // 同一天稍晚使用者：「主力加投信用我們自己的，也把它加進來」：第二類（欄位 t）；再晚一點「再加主力加外資、只有主力」（欄位 k）。格子寫 外／主外／主／主投／三，可以只看一類；12/14 那天故意沒有主力資料
    mode = 'two'; await p.evaluate(() => { TWK.at = 1; TWK.st = 'err'; spkTick(); });   // st＝err：重問時不用網頁剛記住的那一份
    const wa = await p.evaluate(async () => { const nap = () => new Promise((r) => setTimeout(r, 250)), o = {}, col = (x) => x.rows.map((r) => r[1] + r[3] + r.slice(4, 8).join('')).join(), cat = async (n) => { document.querySelector('[data-twk-cat="' + n + '"]').click(); await nap(); return T_tw(); };
      await T_twait(() => !!document.querySelector('[data-twk-cat]')); const a = T_tw(); o.btn = [...document.querySelectorAll('[data-twk-cat]')].map((b) => b.innerText + (b.classList.contains('on') ? '*' : '')).join(); o.a = col(a); o.ath = a.th.slice(4, 8).join(); o.ah = a.head; o.foot = document.querySelector('.twk-foot').innerText; o.tip = document.querySelector('#spkList tr[data-spk-code="9601"]').cells[7].title; o.dtip = document.querySelector('#spkList table.twk th:nth-child(8)').title; o.dot = document.querySelector('#spkList tr[data-spk-code="9610"]').cells[4].title;
      const f = await cat(1); o.f = col(f); o.fth = f.th.slice(4, 8).join(); o.chip = (T_el('老師連三買') || document.createElement('i')).querySelector('b').textContent;
      const mf = await cat(2); o.mf = col(mf); o.mfth = mf.th.slice(4, 8).join(); const mo = await cat(3); o.mo = col(mo); o.moth = mo.th.slice(4, 8).join(); o.motip = document.querySelector('#spkList tr[data-spk-code="9611"]').cells[7].title;
      const m = await cat(4); o.m = col(m); o.mth = m.th.slice(4, 8).join(); o.mh = m.head; o.since = m.rows.map((r) => r[r.length - 2]).join(); o.pos = m.pos; document.querySelector('[data-spk-side="s"]').click(); await nap(); await nap(); const s0 = T_tw(); o.s2 = col(s0); o.s3 = col(await cat(2)); const s1 = await cat(0); o.s = col(s1); document.querySelector('[data-spk-side="b"]').click(); await nap(); await nap();
      await cat(4); document.querySelector('[data-twk-x]').click(); await nap(); T_twb().click(); await nap(); o.re = TWK.cat; await cat(0); return o; });
    check('五顆按鈕照使用者的順序：全部、外資、主力＋外資、主力、主力＋投信，各有檔數；全部＝合起來一檔算一次，格子寫那天是誰在連買；那天沒有主力資料要寫出來', wa.btn === '全部 7*,外資 5,主力＋外資 2,主力 4,主力＋投信 3' && wa.a === '96014天全勤外主外三三,96103天·主投主投主,96033天·主投主外外,96081天外···,96071天···外,96111天···主,96051天·外··' && wa.ath === '12/142檔,12/154檔,12/163檔,12/175檔' && /12\/14 要用的主力資料還沒有，有主力的那幾類先沒算進去/.test(wa.ah) && /外資、主力、投信都連買 3 天以上/.test(wa.tip) && /外資 3、主力＋外資 1、主力 3、主力＋投信 1，好幾類都有的算一檔/.test(wa.dtip), wa);
    check('只看外資：最新一天的檔數跟「老師連三買」按鈕一樣；只看主力＋投信：沒有主力資料的那天是「？」、上榜後從這一類第一次上榜算起；空方也分得出來；關掉再開照上次選的那一類', wa.f === '96014天全勤外主外三三,96032天··主外外,96081天外···,96071天···外,96051天·外··' && wa.chip === '3' && wa.fth === '12/142檔,12/152檔,12/162檔,12/17' + wa.chip + '檔' && wa.m === '96102天？主投主投·,96012天？·三三,96031天？主投··' && wa.since === '+10.00%,+5.22%,-10.00%' && wa.mth === '12/14—,12/152檔,12/162檔,12/171檔' && /「主力＋投信」那一類排不出來/.test(wa.mh) && !/每天都在/.test(wa.mh) && /12\/14 外資那一類沒有；主力資料還沒有/.test(wa.dot) && /(／|共 )3 檔/.test(wa.pos) && wa.s2 === '96041天？··三' && wa.s === '96062天·主外·外,96042天··外三' && wa.re === 4, { since: wa.since, pos: wa.pos, s2: wa.s2, s: wa.s, re: wa.re, m: wa.m, mth: wa.mth, dot: wa.dot, f: wa.f, fth: wa.fth, mh: wa.mh });
    check('只看主力＋外資：同一天兩方都連買才算（投信有沒有都算）；只看主力：外資、投信有沒有都算，只有主力的寫「主」；空方一樣', wa.mf === '96013天？主外三三,96031天？·主外·' && wa.mfth === '12/14—,12/151檔,12/162檔,12/171檔' && wa.mo === '96103天？主投主投主,96013天？主外三三,96032天？主投主外·,96111天？··主' && wa.moth === '12/14—,12/153檔,12/163檔,12/173檔' && /為止，主力連買 3 天以上$/.test(wa.motip) && wa.s3 === '96061天？主外··,96041天？··三', { mf: wa.mf, mfth: wa.mfth, mo: wa.mo, moth: wa.moth, tip: wa.motip, s3: wa.s3 });
    check('表格下面那行：每一天都照老師連三買的條件重算、格子裡的字是什麼意思、這是統計；不再寫老師名單對不出來', /^每一天都照「老師連三買」的條件重算一次：四樓梯多方＋當天量 500 張以上＋外資或主力到前一個交易日為止連買 3 天以上；收盤後才有當天的。格子寫那天是誰在連買：外＝外資、主＝主力、主外＝主力＋外資、主投＝主力＋投信、三＝三方都有；「外資」那一類就是「老師連三買」按鈕的名單。這是統計，不是買賣建議。$/.test(wa.foot), wa.foot);
    mode = 'nomain'; await p.evaluate(() => { TWK.cat = 2; TWK.at = 1; TWK.st = 'err'; spkTick(); }); const wb = await p.evaluate(async () => { await T_twait((o) => /主力資料現在讀不到/.test(o.head)); const o = T_tw(); return { h: o.head, r: o.rows.map((r) => r[1]).join(), b: document.querySelectorAll('[data-twk-cat]').length, t: o.txt, again: [30e3, 61e3].map((ms) => { TWK.job = null; TWK.at = Date.now() - ms; twkLoad(); return !!TWK.job; }) }; });
    check('主力資料整份讀不到：退回只有外資那一類、寫出來，沒有分類按鈕；1 分鐘就再問（平常 10 分鐘）', /主力資料現在讀不到，先只列外資連買的/.test(wb.h) && wb.r === '9601,9603,9608,9607,9605' && wb.b === 0 && !/主＝/.test(wb.t) && String(wb.again) === 'false,true', wb);
    mode = 'ok'; await p.evaluate(() => { TWK.cat = 0; TWK.at = 1; TWK.st = 'err'; spkTick(); }); await p.evaluate(async () => { await T_twait((o) => !/主力資料/.test(o.head)); });
    const w9 = await p.evaluate(async () => { const o = { saved: localStorage.getItem('spkPrefs') }; const sel0 = SPK.sel.b.join(); document.querySelector('[data-twk-x]').click(); await new Promise((r) => setTimeout(r, 300)); o.a = [!!document.querySelector('#spkList table.twk'), T_list().sort().join(), SPK.sel.b.join() === sel0, SPK.code];
      T_twb().click(); await new Promise((r) => setTimeout(r, 300)); o.b = !!document.querySelector('#spkList table.twk'); T_el('四樓梯多方').click(); await new Promise((r) => setTimeout(r, 300)); o.c = [!!document.querySelector('#spkList table.twk'), SPK.sel.b.join(), T_list().sort().join()]; T_el('四樓梯多方').click();
      o.g = GUIDE_TERMS.some((g) => g[1].some((x) => x[0] === '上榜次數')); return o; });
    check('「關閉排行」回到原本的名單、勾的條件沒變；排行開著時點條件＝回到名單；不存起來；名詞解釋有', w9.a[0] === false && w9.a[1] === '9601,9603,9607' && w9.a[2] && w9.b === true && w9.c[0] === false && w9.c[1] === '老師連三買,四樓梯多方' && w9.c[2] === '9601,9603,9607' && !/tw/.test(w9.saved || '') && w9.g, w9);
    const w10 = await p.evaluate(async () => { const o = {}, nap = (ms) => new Promise((r) => setTimeout(r, ms)), open = async () => { if (!SPK.tw) T_twb().click(); await T_twait((x) => !!x.rows); };
      await open(); document.querySelector('#spkList table.twk tr[data-spk-code="9605"]').click(); await nap(200); T_el('四樓梯多方').click(); await nap(300); o.a = [SPK.tw, T_list().includes('9605'), SPK.code === T_list()[0] || T_list(), document.querySelector('.spk-pos').textContent]; 
      await open(); document.querySelector('#spkList table.twk tr[data-spk-code="9605"]').click(); await nap(200); T_el('四樓梯多方').click(); await nap(300); o.b = [SPK.tw, SPK.code === SPK.rows[0].code];
      await open(); if (!SPK.icOpen) document.querySelector('[data-spk-icpop]').click(); await nap(300); document.querySelector('#spkIcPop [data-spk-ic]').click(); await nap(300); o.ic = [SPK.tw, SPK.ic.length]; await open(); o.icTxt = document.querySelector('#spkIcBar .spk-on').textContent; document.querySelector('[data-spk-icclr]').click(); await nap(300); o.icClr = [SPK.tw, SPK.ic.length]; if (SPK.icOpen) document.querySelector('[data-spk-icpop]').click();
      await open(); o.mt = [parseFloat(getComputedStyle(document.querySelector('#spkList table.twk tr.spk-r')).scrollMarginTop), document.querySelector('#spkList table.twk th').offsetHeight];
      const at0 = LMP.at, d0 = LMP.data.date, w0 = TWK.data.date; TWK.data.date = '2026-12-18'; LMP.at = Date.now() - 50e3; o.l1 = lmpLoad() === null; LMP.at = Date.now() - 61e3; const j = lmpLoad(); o.l2 = !!j; if (j) await j; TWK.data.date = w0; LMP.at = Date.now() - 61e3; o.l3 = lmpLoad() === null && LMP.data.date === d0; LMP.at = at0; return o; });
    check('排行開著時點條件：左邊換成新名單的第一檔（排行裡點的那檔不在名單裡就不留）；選細產業、按「不限」＝回到名單；先選細產業再開排行有寫「全市場的排行」', w10.a[0] === false && !w10.a[1] && w10.a[2] === true && !/查個股/.test(w10.a[3]) && !w10.b[0] && w10.b[1] && !w10.ic[0] && w10.ic[1] === 1 && /全市場的上榜次數排行，不看細產業/.test(w10.icTxt) && !w10.icClr[0] && w10.icClr[1] === 0, w10);
    check('往上換一檔時選中那列不會躲在表頭下面；排行已經是新的一天、天燈那份還是舊的：1 分鐘就再問（平常 10 分鐘）', w10.mt[0] >= w10.mt[1] && w10.l1 && w10.l2 && w10.l3, w10);
    await p.setViewportSize({ width: 1366, height: 650 }); const w11 = await p.evaluate(async () => { await new Promise((r) => setTimeout(r, 400)); const l = document.getElementById('spkList'); return { tw: !!SPK.tw, h: l.clientHeight, over: document.querySelector('.spk-rcol').scrollHeight - document.querySelector('.spk-rcol').clientHeight }; });
    check('筆電的矮螢幕（1366×650）：排行至少看得到三列', w11.tw && w11.h >= 150 && w11.over <= 1, w11);
  } catch (e){ check('上榜次數這一段跑得完', false, String(e).slice(0, 400)); }
  await Promise.all([A, B, C, W].map((x) => x.ctx.close()));
  } catch (e){ check('老師連三買這一段跑得完', false, String(e).slice(0, 400)); }
  // ===== V. 收集派發（2026-12-25 使用者：參考版面上的「收集派發」要有）=====
  try {
  const T2 = '2026-12-15', VC = ['streak', 'c1', 'c5', 'c10', 'c20'];
  const vCnt = (date) => { const rows = { '9601': [3, 120, 300, 300, 300], '9602': [-4, -90, -200, -200, -200], '9603': [2, 300, 310, 310, 310], '9604': [-3, -40, -90, -90, -90], '9605': [5, 10, 40, 40, 40], '9607': [0, 0, 5, 5, 5], '9608': [6, 500, 900, 900, 900] };
    for (let i = 0; i < 25; i++) if (i !== 11) rows[String(9400 + i)] = [1, 50 - i, 60, 60, 60];   // 9411、9425～9429：來源還沒更新到這一天，這份沒有
    if (date !== DATE){ rows['9601'] = [2, 80, 0, 0, 0]; rows['9602'] = [-3, -60, 0, 0, 0]; rows['9604'] = [3, 15, 0, 0, 0]; rows['9605'] = [4, 33, 0, 0, 0]; }
    return { status: 'ok', date, updated: date + 'T21:00:00+08:00', count: Object.keys(rows).length, late: 6, tries: 1, cols: VC, rows }; };
  const vBm = (pv) => { const j = pv ? brokerPrev() : broker(); j.rows['9608'][9] = 499; return j; };   // 9608 收集最多、當天量 499 張：不列
  const open = async (x) => { const stV = { daily: [], minute: [], home: [], hits: [] }, V0 = await newPage(browser, errs, stV, null, '/', { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['收集連3天'], s: ['派發連3天'] } }) }), c = V0.ctx, J = (o) => ({ contentType: 'application/json', body: JSON.stringify(o) });
    await c.route('**/api/broker-main**', (r) => r.fulfill(J(vBm(/day=prev/.test(r.request().url())))));
    await c.route('**/api/broker-count**', async (r) => { const pv = /day=prev/.test(r.request().url()); stV.hits.push(pv ? 'prev' : 'day'); if (x.hold) await x.hold; if (x.bad) return r.fulfill({ status: 502, contentType: 'application/json', body: '{}' }); return r.fulfill(J(vCnt(x.lag ? (pv ? T2 : PREV) : pv ? PREV : DATE))); });
    await V0.page.goto(O + '/pick', { waitUntil: 'domcontentloaded' }); await V0.page.evaluate(HELP);
    await V0.page.evaluate(() => { window.T_u = (n) => { const o = SPK.P.conds.find((k) => k.n === n); return o ? (o.m ? [...o.m.keys()].sort().join() : null) : 'x'; }; window.T_uw = async (n, w) => { for (let i = 0; i < 90; i++){ if (SPK.P && T_u(n) === w) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
      window.T_bc = (code) => { const i = [...document.querySelectorAll('#spkList th')].findIndex((h) => h.textContent.replace(/[▲▼]/, '') === '收集'), tr = document.querySelector('#spkList tr[data-spk-code="' + code + '"]'); return i < 0 ? 'no-col' : tr ? tr.children[i].textContent : null; };
      window.T_pick = (ns) => { SPK.sel[SPK.side] = ns.slice(); spkRender(); }; window.T_th = () => [...document.querySelectorAll('#spkList th')].map((h) => h.textContent.replace(/[▲▼]/, '')).join('|'); });
    await V0.page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on && BMF.data && SPK.P, null, { timeout: 30000 }); if (!x.hold) await V0.page.evaluate(() => T_wait()); return Object.assign(V0, { st: stV }); };
  let go; const hold = new Promise((r) => { go = r; });
  const [A, B, C, W] = await Promise.all([open({}), open({ lag: true }), open({ bad: true }), open({ hold })]);
  const v1 = await A.page.evaluate(async () => { await T_uw('收集連3天', '9601,9605'); const g = (n) => (SPK.P.conds.find((k) => k.n === n) || {}).g, o = { run: T_u('收集連3天'), top: [...SPK.P.by['收集前20'].m.keys()], g: [g('收集連3天'), g('收集前20')], tip: SPK.P.by['收集連3天'].tip, list: T_list().sort().join(), cell: [T_bc('9601'), T_bc('9605')], date: document.getElementById('spkDate').textContent, cls: document.querySelector('#spkList tr[data-spk-code="9601"] td.up small') ? 1 : 0 };
    T_pick(['主力連買3天']); o.none = [T_bc('9400'), spkRows('b', SPK.P, '9411').rows[0].bcv, spkRows('b', SPK.P, '9400').rows[0].bcv, T_th()]; T_pick(['收集前20']); o.sort = T_list(); o.on = document.querySelector('#spkList th.on').textContent; document.querySelector('#spkList th[data-spk-sort="bcv"]').click(); o.asc = T_list().slice(0, 2); SPK.sortK = ''; SPK.sortAsc = false; T_pick(['收集連3天']); o.th = T_th();
    document.querySelector('[data-spk-side="s"]').click(); await new Promise((r) => setTimeout(r, 300)); o.s = [T_u('派發連3天'), [...SPK.P.by['派發前20'].m.keys()].join(), T_list().join(), T_bc('9602'), g('派發連3天'), SPK.P.by['派發前20'].tip, document.querySelector('#spkList th.on').textContent];
    o.other = ['b', 's'].map((sd) => stkBuild('a', sd).strats.filter((q) => /收集|派發/.test(q[0])).length).join(); document.querySelector('[data-spk-side="b"]').click(); return o; });
  const eTop = ['9603', '9601'].concat(Array.from({ length: 19 }, (_, i) => String(9400 + i)).filter((c) => c !== '9411'));
  check('收集連3天：連續 3 天以上都是正的（只連 2 天、當天 0、當天量不到 500 張的不列）；放在「老師主力（分點）」那一組', v1.run === '9601,9605' && v1.list === v1.run && v1.g.join() === '老師主力（分點）,老師主力（分點）' && /賣出的券商分點家數 − 買進的分點家數/.test(v1.tip) && /算到 12\/17/.test(v1.tip) && /還有 6 檔/.test(v1.tip), v1);
  check('收集前20：當天家數最多的 20 檔（量不到 500 張的、來源還沒更新的不列）；名單內定照家數多到少排，點表頭可以反過來', v1.top.join() === eTop.join() && v1.top.length === 20 && v1.sort.join() === eTop.join() && v1.on === '收集▼' && v1.asc.join() === '9418,9417', { got: v1.top, exp: eTop, sort: v1.sort, on: v1.on, asc: v1.asc });
  check('點了收集那幾條，名單才多一欄「收集」（在散戶右邊）：幾家＋連續幾天（正的紅）；沒點就沒有這一欄、其他欄位照舊；來源還沒更新的那一檔沒有數字；日期那一行寫收集派發到哪一天', v1.cell.join('|') === '+120連收3|+10連收5' && v1.cls === 1 && v1.th === '#|代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|收集|主力20日|5日占%' && v1.none[0] === 'no-col' && v1.none[1] === null && v1.none[2] === 50 && v1.none[3] === '#|代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|主力20日|5日占%' && /收集派發 12\/17/.test(v1.date), { cell: v1.cell, th: v1.th, none: v1.none, date: v1.date });
  check('空方反過來：派發連3天、派發前20（負的，綠）；盤後選股統計（跟寄信、手機共用）沒有多出這幾條', v1.s[0] === '9602,9604' && v1.s[1] === '9602,9604' && v1.s[2] === '9602,9604' && v1.s[3] === '-90連派4' && v1.s[4] === '老師主力（分點）' && /派發家數最多的 20 檔/.test(v1.s[5]) && v1.s[6] === '收集▲' && v1.other === '0,0', v1);
  const v2 = await A.page.evaluate(async () => { document.querySelector('#spkOpts [data-spk-asof="prev"]').click(); await T_uw('收集連3天', '9604,9605'); return { run: T_u('收集連3天'), list: T_list().sort().join(), cell: [T_bc('9604'), T_bc('9605')], tip: SPK.P.by['收集連3天'].tip, date: document.getElementById('spkDate').textContent }; });
  check('切前一天：用前一天那一份（另外讀一次），欄位、日期那一行也是那一天的', /收集派發 12\/16/.test(v2.date) && v2.run === '9604,9605' && v2.list === v2.run && v2.cell.join('|') === '+15連收3|+33連收4' && /算到 12\/16/.test(v2.tip) && A.st.hits.filter((h) => h === 'prev').length === 1, { v2, hits: A.st.hits });
  const v3 = await B.page.evaluate(async () => { await T_uw('收集連3天', ''); const o = { run: T_u('收集連3天'), top: T_u('收集前20'), tip: SPK.P.by['收集連3天'].tip, date: document.getElementById('spkDate').textContent, top20: T_u('大主力前20') }; o.cell = spkRows('b', SPK.P, '9601').rows[0].bcv;
    document.querySelector('#spkOpts [data-spk-asof="prev"]').click(); await T_uw('收集連3天', '9604,9605'); o.prev = T_u('收集連3天'); return o; });
  check('收集派發比分點主力晚一天：當天的 0 檔、說明寫「只到哪一天、還沒出來」，不拿別天的數字來填，其他條件照舊；切前一天就用得上', v3.run === '' && v3.top === '' && /只到 12\/16/.test(v3.tip) && /12\/17 的還沒出來/.test(v3.tip) && /收集派發 12\/16/.test(v3.date) && v3.cell === null && v3.top20 && v3.top20.length > 20 && v3.prev === '9604,9605', { v3, hits: B.st.hits });
  const v4 = await C.page.evaluate(async () => { await T_uw('收集連3天', ''); const o = [T_u('收集連3天'), SPK.P.by['收集連3天'].tip, T_u('大主力前20'), document.getElementById('spkDate').textContent]; T_pick(['主力連買3天']); o.push(T_th(), T_list().length); return o; });
  check('收集派發讀不到：這兩條 0 檔、說明寫讀不到，名單和別的條件照舊', v4[0] === '' && /讀不到/.test(v4[1]) && v4[2].length > 20 && /收集派發 —/.test(v4[3]) && v4[4] === '#|代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|主力20日|5日占%' && v4[5] > 5, v4);
  const v5 = await W.page.evaluate(() => [T_u('收集連3天'), T_u('大主力前20') !== null, (document.querySelector('.spk-cnt') || {}).textContent]); go();
  const v6 = await W.page.evaluate(async () => { await T_uw('收集連3天', '9601,9605'); return T_u('收集連3天'); });
  check('還沒讀到：「…」（讀取中），不是 0 檔，別的條件不用等它；讀到就補上', v5[0] === null && v5[1] === true && /讀取中/.test(v5[2]) && v6 === '9601,9605', { v5, v6 });
  const v7 = await A.page.evaluate(() => ['b', 's'].flatMap((sd) => SPK_CNT[sd]).filter((n) => !GUIDE_TERMS.some((g) => g[1].some((q) => q[0].indexOf(n) >= 0 || q[1].indexOf(n) >= 0))).concat(GUIDE_MORE.some((g) => JSON.stringify(g).indexOf('收集連3天') >= 0) ? [] : ['新手教學沒寫']));
  check('這幾條在名詞解釋、新手教學裡都有', !v7.length, v7);
  await Promise.all([A, B, C, W].map((q) => q.ctx.close()));
  } catch (e){ check('收集派發這一段跑得完', false, String(e).slice(0, 400)); }
  // ===== W. 營收・基本面（2026-12-25 使用者：選股的多方、空方，基本面、營收面的條件都沒有選項可以勾）=====
  try {
  const RF = ['code', 'name', 'market', 'industry', 'group', 'ym', 'revYi', 'yoy', 'mom', 'cumYoy', 'y1', 'y2', 'y3', 'streak', 'turnYm', 'gm', 'gmLY', 'om', 'omLY', 'revScore', 'val5'];
  const rr = (code, yoy, ys, streak, gm, om, score, val5) => [code, '營' + code, '上市', '', '', '2026-11', 12.3, yoy, 5.5, 8.8, ys[0], ys[1], ys[2], streak, '', gm[0], gm[1], om[0], om[1], score, val5];
  const REV = () => ({ status: 'ok', asOf: DATE + 'T21:00+08:00', latestYm: '2026-11', fields: RF, count: 11, rows: [   // 9607：什麼都好、近 5 日平均成交值 0.49 億 → 不列；9605：分數、成交值剛好在門檻上
    rr('9601', 60, [10, 30, 60], 8, [30, 25], [12, 10], 4.6, 3), rr('9602', 25, [-5, 40, 25], 2, [20, 22], [8, 5], 3.2, 1), rr('9603', -30, [5, -10, -30], 0, [15, 18], [2, 6], 1.0, 2),
    rr('9604', -8, [-20, -15, -8], 0, [null, null], [null, null], 1.5, 0.6), rr('9605', 4, [3, 2, 4], 3, [10, 10], [5, 5], 4.0, 0.5), rr('9607', 150, [90, 120, 150], 20, [40, 30], [20, 10], 5.0, 0.49),
    rr('9608', 1234.5, [100, -20, 1234.5], 1, [50, 40], [30, 20], 5.0, 9), rr('9400', -45, [10, 20, -45], 0, [null, null], [null, null], null, 1), rr('9401', null, [null, null, null], null, [null, null], [null, null], null, 5),
    rr('9402', 35, [null, null, 35], 1, [null, null], [null, null], null, 2), rr('9403', -35, [null, null, -35], 0, [null, null], [null, null], null, 2)] });   // 9402、9403：剛上市、前兩個月沒有年增 → 不算「剛轉正／剛轉負」（後端的連續成長月數會給 1）
  const EB = { '營收分數≥4': '9601,9605,9608', '年增≥20%': '9402,9601,9602,9608', '年增≥50%': '9601,9608', '近3月年增都正': '9601,9605', '年增加速': '9601,9605,9608', '營收剛轉正': '9602,9608', '連續成長≥6月': '9601', '毛利率升': '9601,9608', '營益率升': '9601,9602,9608' };
  const ES = { '營收分數≤1.5': '9603,9604', '營收年減': '9400,9403,9603,9604', '年減≥20%': '9400,9403,9603', '近3月年增都負': '9604', '衰退擴大': '9400,9603', '營收剛轉負': '9400,9603', '毛利率降': '9602,9603', '營益率降': '9603' };
  const open = async (x) => { const stW = { daily: [], minute: [], home: [], hits: 0 }, W0 = await newPage(browser, errs, stW, null, '/', { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['年增加速'], s: ['營收年減'] } }) }), c = W0.ctx, J = (o) => ({ contentType: 'application/json', body: JSON.stringify(o) });
    await c.route('**/api/broker-count**', (r) => r.fulfill(J({ status: 'ok', date: /day=prev/.test(r.request().url()) ? PREV : DATE, updated: DATE + 'T21:00:00+08:00', count: 2, late: 0, tries: 1, cols: ['streak', 'c1', 'c5', 'c10', 'c20'], rows: { '9601': [3, 120, 1, 1, 1], '9605': [5, 10, 1, 1, 1] } })));
    await c.route('**/api/revenue-hunt**', async (r) => { stW.hits += 1; if (x.hold) await x.hold; if (x.bad) return r.fulfill({ status: 502, contentType: 'application/json', body: '{}' }); return r.fulfill(J(x.calc ? { status: 'empty', message: '營收獵股的資料還在算', fields: RF, rows: [] } : REV())); });
    await W0.page.goto(O + '/pick', { waitUntil: 'domcontentloaded' }); await W0.page.evaluate(HELP);
    await W0.page.evaluate(() => { window.T_u = (n) => { const o = SPK.P.conds.find((k) => k.n === n); return o ? (o.m ? [...o.m.keys()].sort().join() : null) : 'x'; }; window.T_uw = async (n, w) => { for (let i = 0; i < 90; i++){ if (SPK.P && T_u(n) === w) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
      window.T_th = () => [...document.querySelectorAll('#spkList th')].map((h) => h.textContent.replace(/[▲▼]/, '')).join('|'); window.T_pick = (ns) => { SPK.sel[SPK.side] = ns.slice(); SPK.sortK = ''; SPK.sortAsc = false; spkRender(); };
      window.T_x = (code, l) => { const i = T_th().split('|').indexOf(l || '年增%'), tr = document.querySelector('#spkList tr[data-spk-code="' + code + '"]'); return i < 0 ? 'no-col' : tr ? tr.children[i] : null; }; window.T_grp = (g) => { const o = {}; SPK.P.conds.filter((k) => k.g === g).forEach((k) => { o[k.n] = k.m ? [...k.m.keys()].sort().join() : null; }); return o; }; });
    await W0.page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on && BMF.data && SPK.P, null, { timeout: 30000 }); if (!x.hold) await W0.page.evaluate(() => T_wait()); return Object.assign(W0, { st: stW }); };
  let go; const hold = new Promise((r) => { go = r; });
  const [A, B, C, D] = await Promise.all([open({}), open({ bad: true }), open({ hold }), open({ calc: true })]);
  const w1 = await A.page.evaluate(async () => { await T_uw('年增加速', '9601,9605,9608'); const gl = T_gls().map((x) => x.t), o = { b: T_grp('營收・基本面'), gl: [gl.indexOf('籌碼連買'), gl.indexOf('營收・基本面'), gl.indexOf('選股模型')], list: T_list().join(), on: document.querySelector('#spkList th.on').textContent, th: T_th(), cell: ['9608', '9601', '9605'].map((c) => T_x(c).textContent), cls: T_x('9601').className, tip: T_x('9601').title, ctip: SPK.P.by['年增加速'].tip, date: document.getElementById('spkDate').textContent, name: document.querySelector('#spkList tr[data-spk-code="9608"]').children[2].textContent };
    document.querySelector('#spkList th[data-spk-sort="rv"]').click(); o.asc = T_list().join(); T_pick(['年增加速', '主力連買3天']); o.mix = [T_list().slice().sort().join(), T_cond('主力連買3天').filter((c) => T_cond('年增加速').includes(c)).join(), document.querySelector('#spkList th.on') ? document.querySelector('#spkList th.on').textContent : ''];
    await T_uw('收集連3天', '9601,9605'); T_pick(['年增加速', '收集連3天']); o.both = [T_list().slice().sort().join(), T_th(), document.querySelector('#spkList th.on').textContent]; T_pick(['主力連買3天']); o.none = T_th(); T_pick(['年增加速']);
    o.other = ['b', 's'].map((sd) => { const ns = new Set(spkRvDefs(sd).map((q) => q[0])); return stkBuild('a', sd).strats.filter((q) => ns.has(q[0])).length; }).join(); return o; });
  check('營收・基本面（多方 9 條）：營收分數、年增 20%／50%、近 3 月都正、年增加速、剛轉正、連續 6 個月、毛利率升、營益率升；近 5 日平均成交值不到 0.5 億的不列；自己一頁，排在「籌碼連買」後面、「選股模型」前面', JSON.stringify(w1.b) === JSON.stringify(EB) && w1.gl[0] >= 0 && w1.gl[1] > w1.gl[0] && w1.gl[2] > w1.gl[1] && /0\.5 億以上/.test(w1.ctip) && /營收到 11月/.test(w1.ctip), { got: w1.b, exp: EB, gl: w1.gl, tip: w1.ctip });
  check('點了營收那一組，名單多一欄「年增%」（在散戶右邊）：年增＋營收分數、正的紅，滑鼠停上去看月增、累計、毛利率、營益率；內定照年增大到小排、點表頭反過來；日期那一行寫營收到幾月', w1.list === '9608,9601,9605' && w1.on === '年增%▼' && w1.asc === '9605,9601,9608' && w1.th === '#|代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|年增%|主力20日|5日占%' && w1.cell.join('|') === '+1,235分5.0|+60.0分4.6|+4.0分4.0' && /\bup\b/.test(w1.cls) && w1.tip === '11 月營收 12.3 億：年增 +60.0%、月增 +5.5%、今年累計 +8.8%、連續成長 8 個月；毛利率 30%（去年同季 25%）、營益率 12%（去年同季 10%）；營收分數 4.6／5' && /營收 11月/.test(w1.date), { list: w1.list, on: w1.on, asc: w1.asc, th: w1.th, cell: w1.cell, cls: w1.cls, tip: w1.tip, date: w1.date });
  check('跟別的條件一起點＝只留每個都符合的；同時點了收集那幾條，那一格列「收集」；沒點營收就沒有這一欄；盤後選股統計（跟寄信、手機共用）沒有多出這幾條', w1.mix[0] === w1.mix[1] && w1.mix[1].length > 0 && w1.mix[2] === '年增%▼' && w1.both[0] === '9601,9605' && /\|散戶\|收集\|/.test(w1.both[1]) && !/年增%/.test(w1.both[1]) && w1.both[2] === '收集▼' && w1.none === '#|代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|主力20日|5日占%' && w1.other === '0,0', { mix: w1.mix, both: w1.both, none: w1.none, other: w1.other });
  const w2 = await A.page.evaluate(async () => { document.querySelector('[data-spk-side="s"]').click(); await new Promise((r) => setTimeout(r, 300)); const o = { s: T_grp('營收・基本面'), list: T_list().join(), on: document.querySelector('#spkList th.on').textContent, cell: [T_x('9400').textContent, T_x('9603').textContent], cls: T_x('9603').className };
    document.querySelector('[data-spk-side="b"]').click(); await new Promise((r) => setTimeout(r, 300)); document.querySelector('#spkOpts [data-spk-asof="prev"]').click(); await new Promise((r) => setTimeout(r, 600)); await T_uw('年增加速', '9601,9605,9608'); o.prev = [T_u('年增加速'), SPK.asof === 'prev', SPK.P.by['年增加速'].tip, (T_tg('年增加速'), [...document.querySelectorAll('#spkConds .spk-gl')]).filter((e) => e.textContent.indexOf('營收') === 0).map((e) => e.textContent.trim()).join()]; return o; });
  check('空方 8 條反過來：營收分數 1.5 以下、年減、年減 20%、近 3 月都負、衰退擴大、剛轉負、毛利率降、營益率降；內定照年增小到大排（負的綠、沒有分數的只列年增）', JSON.stringify(w2.s) === JSON.stringify(ES) && w2.list === '9400,9403,9603,9604' && w2.on === '年增%▲' && w2.cell.join('|') === '-45.0|-30.0分1.0' && /\bdn\b/.test(w2.cls), { got: w2.s, exp: ES, list: w2.list, on: w2.on, cell: w2.cell });
  check('切前一天：營收是月資料，照舊用最新公布的（說明有寫），不另外去讀、也不標「還是最新的」', w2.prev[0] === '9601,9605,9608' && w2.prev[1] === true && /切到前一天也是用最新公布的/.test(w2.prev[2]) && w2.prev[3] === '營收・基本面' && A.st.hits === 1, { prev: w2.prev, hits: A.st.hits });
  const w3 = await B.page.evaluate(async () => { await T_uw('年增加速', ''); const o = [T_u('年增加速'), SPK.P.by['年增加速'].tip, T_u('大主力前20'), document.getElementById('spkDate').textContent, document.querySelector('#spkList .spk-empty') ? document.querySelector('#spkList .spk-empty').textContent : '']; T_pick(['主力連買3天']); o.push(T_th(), T_list().length); return o; });
  const w4 = await D.page.evaluate(async () => { await T_uw('年增加速', ''); return [T_u('年增加速'), SPK.P.by['年增加速'].tip]; });
  check('營收資料讀不到（或後端還在算）：這一組 0 檔、說明寫原因，名單和別的條件照舊，日期那一行不寫營收', w3[0] === '' && /營收資料讀不到/.test(w3[1]) && w3[2] && w3[2].length > 20 && !/營收/.test(w3[3]) && /沒有符合「年增加速」/.test(w3[4]) && w3[5] === '#|代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|主力20日|5日占%' && w3[6] > 5 && w4[0] === '' && /營收資料還在算/.test(w4[1]), { w3, w4 });
  const w5 = await C.page.evaluate(() => [T_u('年增加速'), T_u('大主力前20') !== null, (document.querySelector('.spk-cnt') || {}).textContent]); go();
  const w6 = await C.page.evaluate(async () => { await T_uw('年增加速', '9601,9605,9608'); return [T_u('年增加速'), T_list().join()]; });
  check('還沒讀到：「…」（讀取中），不是 0 檔，別的條件不用等它；讀到就補上、名單自己出來', w5[0] === null && w5[1] === true && /讀取中/.test(w5[2]) && w6[0] === '9601,9605,9608' && w6[1] === '9608,9601,9605', { w5, w6 });
  const w7 = await A.page.evaluate(() => { const T = JSON.stringify(GUIDE_TERMS), M = JSON.stringify(GUIDE_MORE); return ['b', 's'].flatMap((sd) => spkRvDefs(sd).map((q) => q[0])).filter((n) => T.indexOf(n) < 0 || M.indexOf(n) < 0).concat(M.indexOf('pick-rev') < 0 ? ['新手教學沒掛影片'] : [], /同時點了收集/.test(M) && !/拉寬到 1200/.test(M + T) ? [] : ['新手教學沒寫「跟收集共用同一格」，或還留著「拉寬才列」的舊說明']); });
  check('這 17 條在名詞解釋、新手教學裡都有，新手教學有掛影片', !w7.length, w7);
  await Promise.all([A, B, C, D].map((q) => q.ctx.close()));
  } catch (e){ check('營收・基本面這一段跑得完', false, String(e).slice(0, 400)); }
  // ===== X. EPS・本益比（2026-12-25 使用者：「加 EPS 本益比」）=====
  try {
  const RF = ['code', 'name', 'market', 'industry', 'group', 'ym', 'revYi', 'yoy', 'mom', 'cumYoy', 'y1', 'y2', 'y3', 'streak', 'turnYm', 'gm', 'gmLY', 'om', 'omLY', 'revScore', 'val5'], EF = ['epsQ', 'eps', 'epsLY', 'eps4', 'epsHi', 'pe', 'dy', 'pbr'];
  const rr = (code, yoy, val5, e) => [code, '財' + code, code === '9605' ? '上櫃' : '上市', '', '', '2026-11', 12.3, yoy, 5.5, 8.8, 1, 2, yoy, 3, '', 30, 25, 12, 10, 3.3, val5].concat(e);
  const EPS = (old) => { const rows = [   // 後面 8 格：季、單季 EPS、去年同季、近 4 季、近 8 季高低、本益比、殖利率、淨值比。9605 每一條都剛好在門檻上；9607 什麼都好但成交值 0.49 億 → 不列
    rr('9601', 60, 3, ['2026Q3', 3.0, 1.5, 12.35, 1, 12.3, 5.5, 2.1]), rr('9602', 5, 1, ['2026Q3', 0.5, -0.3, 1.2, 0, 9.8, 2.0, 0.8]), rr('9603', -30, 2, ['2026Q3', -1.2, 0.8, -2.5, -1, null, 0, 6.2]),
    rr('9604', -8, 0.6, ['2026Q3', 0.2, 0.5, 0.9, 0, 45.5, 1.0, 1.5]), rr('9605', 4, 0.5, ['2026Q2', 1.0, 1.0, 5.0, null, 15.0, 5.0, 1.0]), rr('9607', 150, 0.49, ['2026Q3', 9, 1, 30, 1, 5, 9, 0.5]),
    rr('9608', 20, 9, ['2026Q3', 60.5, 40.0, 168.52, 0, 1234, 0.3, 25.5]), rr('9400', -45, 1, ['2026Q3', -0.5, -1.0, -3.0, 0, null, null, 0.6]), rr('9401', 2, 5, [null, null, null, null, null, null, null, null]),
    rr('9402', 35, 2, ['2026Q3', 2.0, null, null, null, 20, 3, 3])] ;   // 9402：沒有去年同季、湊不滿 4 季 → 跟去年比的那幾條都不算
    return { status: 'ok', asOf: DATE + 'T21:00+08:00', latestYm: '2026-11', peDate: DATE, peDates: { '上市': DATE, '上櫃': PREV }, fields: old ? RF : RF.concat(EF), count: rows.length, rows: old ? rows.map((r) => r.slice(0, RF.length)) : rows }; };
  const EB = { 'EPS年增': '9601,9602,9608', 'EPS年增≥50%': '9601,9608', 'EPS創8季新高': '9601', '由虧轉盈': '9602', '近4季EPS≥5': '9601,9605,9608', '近4季EPS≥10': '9601,9608', '本益比≤15': '9601,9602,9605', '本益比≤10': '9602', '殖利率≥5%': '9601,9605', '股價低於淨值': '9400,9602' };
  const ES = { 'EPS年減': '9603,9604', 'EPS年減≥50%': '9603,9604', 'EPS創8季新低': '9603', '由盈轉虧': '9603', '單季虧損': '9400,9603', '近4季虧損': '9400,9603', '本益比≥40': '9604,9608', '淨值比≥5': '9603,9608' };
  const open = async (x) => { const stX = { daily: [], minute: [], home: [], hits: 0 }, X0 = await newPage(browser, errs, stX, null, '/', { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['EPS年增'], s: ['單季虧損'] } }) }), c = X0.ctx, J = (o) => ({ contentType: 'application/json', body: JSON.stringify(o) });
    await c.route('**/api/broker-count**', (r) => r.fulfill(J({ status: 'ok', date: /day=prev/.test(r.request().url()) ? PREV : DATE, updated: DATE + 'T21:00:00+08:00', count: 2, late: 0, tries: 1, cols: ['streak', 'c1', 'c5', 'c10', 'c20'], rows: { '9601': [3, 120, 1, 1, 1], '9602': [5, 10, 1, 1, 1] } })));
    await c.route('**/api/revenue-hunt**', (r) => { stX.hits += 1; return r.fulfill(J(EPS(x.old))); });
    await X0.page.goto(O + '/pick', { waitUntil: 'domcontentloaded' }); await X0.page.evaluate(HELP);
    await X0.page.evaluate(() => { window.T_u = (n) => { const o = SPK.P.conds.find((k) => k.n === n); return o ? (o.m ? [...o.m.keys()].sort().join() : null) : 'x'; }; window.T_uw = async (n, w) => { for (let i = 0; i < 90; i++){ if (SPK.P && T_u(n) === w) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
      window.T_th = () => [...document.querySelectorAll('#spkList th')].map((h) => h.textContent.replace(/[▲▼]/, '')).join('|'); window.T_pick = (ns) => { SPK.sel[SPK.side] = ns.slice(); SPK.sortK = ''; SPK.sortAsc = false; spkRender(); };
      window.T_x = (code, l) => { const i = T_th().split('|').indexOf(l || 'EPS'), tr = document.querySelector('#spkList tr[data-spk-code="' + code + '"]'); return i < 0 ? 'no-col' : tr ? tr.children[i] : null; }; window.T_grp = (g) => { const o = {}; SPK.P.conds.filter((k) => k.g === g).forEach((k) => { o[k.n] = k.m ? [...k.m.keys()].sort().join() : null; }); return o; }; });
    await X0.page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on && BMF.data && SPK.P, null, { timeout: 30000 }); await X0.page.evaluate(() => T_wait()); return Object.assign(X0, { st: stX }); };
  const [A, B] = await Promise.all([open({}), open({ old: true })]);
  const x1 = await A.page.evaluate(async () => { await T_uw('EPS年增', '9601,9602,9608'); const gl = T_gls().map((x) => x.t), o = { b: T_grp('EPS・本益比'), gl: [gl.indexOf('營收・基本面'), gl.indexOf('EPS・本益比'), gl.indexOf('選股模型')], list: T_list().join(), on: document.querySelector('#spkList th.on').textContent, th: T_th(), cell: ['9608', '9601', '9602'].map((c) => T_x(c).textContent), cls: T_x('9601').className, tip: T_x('9601').title, ctip: SPK.P.by['EPS年增'].tip, date: document.getElementById('spkDate').textContent };
    document.querySelector('#spkList th[data-spk-sort="ep"]').click(); o.asc = T_list().join(); T_pick(['本益比≤15', '殖利率≥5%']); o.two = [T_list().join(), T_x('9605').textContent, T_x('9605').title];
    T_pick(['EPS年增', '主力連買3天']); o.mix = [T_list().slice().sort().join(), T_cond('主力連買3天').filter((c) => T_cond('EPS年增').includes(c)).join()];
    T_pick(['EPS年增', '年增≥20%']); o.rv = [T_list().slice().sort().join(), T_th(), document.querySelector('#spkList th.on').textContent];
    await T_uw('收集連3天', '9601,9602'); T_pick(['EPS年增', '年增≥20%', '收集連3天']); o.bc = [T_list().slice().sort().join(), T_th(), document.querySelector('#spkList th.on').textContent]; T_pick(['主力連買3天']); o.none = T_th(); T_pick(['EPS年增']);
    o.other = ['b', 's'].map((sd) => { const ns = new Set(spkEpDefs(sd).map((q) => q[0])); return stkBuild('a', sd).strats.filter((q) => ns.has(q[0])).length; }).join(); return o; });
  check('EPS・本益比（多方 10 條）：EPS 年增、年增 50%、創 8 季新高、由虧轉盈、近 4 季 EPS 5 元／10 元、本益比 15／10 倍以下、殖利率 5%、股價低於淨值；門檻上的算、近 5 日平均成交值不到 0.5 億的不列；排在「營收・基本面」後面、「選股模型」前面', JSON.stringify(x1.b) === JSON.stringify(EB) && x1.gl[0] >= 0 && x1.gl[1] === x1.gl[0] + 1 && x1.gl[2] === x1.gl[1] + 1 && /0\.5 億以上/.test(x1.ctip) && /EPS 到 Q3、本益比 12\/17/.test(x1.ctip), { got: x1.b, exp: EB, gl: x1.gl, tip: x1.ctip });
  check('點了 EPS 那一組，名單多一欄「EPS」（在散戶右邊）：近 4 季 EPS＋本益比（100 元以上 1 位小數、1000 倍以上寫 999+）、賺錢紅，滑鼠停上去看最新一季、去年同季、殖利率、淨值比；內定照 EPS 大到小排、點表頭反過來；日期那一行寫 EPS 到第幾季', x1.list === '9608,9601,9602' && x1.on === 'EPS▼' && x1.asc === '9602,9601,9608' && x1.th === '#|代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|EPS|主力20日|5日占%' && x1.cell.join('|') === '168.5益999+|12.35益12.3|1.20益9.8' && /\bup\b/.test(x1.cls) && x1.tip === '2026 Q3 單季 EPS 3.00 元（去年同季 1.50 元）、創 8 季新高、近 4 季 EPS 12.35 元、本益比 12.3 倍、殖利率 5.5%、股價淨值比 2.1（本益比 12/17）' && /營收 11月・EPS Q3/.test(x1.date), { list: x1.list, on: x1.on, asc: x1.asc, th: x1.th, cell: x1.cell, cls: x1.cls, tip: x1.tip, date: x1.date });
  check('同一組點兩條＝兩條都符合的（說明裡的本益比日期用那個市場自己的：上櫃晚一天）；跟別的條件一起點也是只留每個都符合的；那一格三種只列一種：點了營收那一排列「年增%」、再點收集那幾條列「收集」；都沒點就沒有這一欄；盤後選股統計沒有多出這幾條', x1.two[0] === '9601,9605' && x1.two[1] === '5.00益15.0' && /^2026 Q2 單季 EPS 1\.00 元（去年同季 1\.00 元）、近 4 季 EPS 5\.00 元/.test(x1.two[2]) && x1.two[2].endsWith('（本益比 12/16）') && x1.mix[0] === x1.mix[1] && x1.rv[0] === '9601,9608' && /\|散戶\|年增%\|/.test(x1.rv[1]) && !/EPS/.test(x1.rv[1]) && x1.rv[2] === '年增%▼' && x1.bc[0] === '9601' && /\|散戶\|收集\|/.test(x1.bc[1]) && !/EPS|年增%/.test(x1.bc[1]) && x1.bc[2] === '收集▼' && x1.none === '#|代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|主力20日|5日占%' && x1.other === '0,0', { two: x1.two, mix: x1.mix, rv: x1.rv, bc: x1.bc, none: x1.none, other: x1.other });
  const x2 = await A.page.evaluate(async () => { document.querySelector('[data-spk-side="s"]').click(); await new Promise((r) => setTimeout(r, 300)); const o = { s: T_grp('EPS・本益比'), list: T_list().join(), on: document.querySelector('#spkList th.on').textContent, cell: [T_x('9400').textContent, T_x('9603').textContent], cls: T_x('9603').className, tip: T_x('9603').title };
    document.querySelector('[data-spk-side="b"]').click(); await new Promise((r) => setTimeout(r, 300)); document.querySelector('#spkOpts [data-spk-asof="prev"]').click(); await new Promise((r) => setTimeout(r, 600)); await T_uw('EPS年增', '9601,9602,9608'); o.prev = [T_u('EPS年增'), SPK.asof === 'prev', SPK.P.by['EPS年增'].tip]; return o; });
  check('空方 8 條反過來：EPS 年減、剩不到一半、創 8 季新低、由盈轉虧、單季虧損、近 4 季虧損、本益比 40 倍以上、淨值比 5 倍以上；虧損的沒有本益比（那幾條不算、名單只列 EPS）；內定照 EPS 小到大排、虧損綠', JSON.stringify(x2.s) === JSON.stringify(ES) && x2.list === '9400,9603' && x2.on === 'EPS▲' && x2.cell.join('|') === '-3.00|-2.50' && /\bdn\b/.test(x2.cls) && x2.tip === '2026 Q3 單季 EPS -1.20 元（去年同季 0.80 元）、創 8 季新低、近 4 季 EPS -2.50 元、本益比 —（虧損或沒有資料）、殖利率 0%、股價淨值比 6.2（本益比 12/17）', { got: x2.s, exp: ES, list: x2.list, on: x2.on, cell: x2.cell, tip: x2.tip });
  check('切前一天：照舊用最新的（說明有寫），不另外去讀', x2.prev[0] === '9601,9602,9608' && x2.prev[1] === true && /切到前一天也是用最新的/.test(x2.prev[2]) && A.st.hits === 1, { prev: x2.prev, hits: A.st.hits });
  const x3 = await B.page.evaluate(async () => { await T_uw('年增≥20%', '9402,9601,9608'); const gl = T_gls().map((x) => x.t); return [T_u('EPS年增'), gl.includes('EPS・本益比'), gl.includes('營收・基本面'), document.getElementById('spkDate').textContent, T_u('年增≥20%'), SPK.sel.b.join(), (document.querySelector('#spkList .spk-empty') || {}).textContent || '']; });
  check('後端還沒有 EPS 那幾欄（舊版）：這一組整排不列、日期那一行不寫 EPS，營收那一組照舊；原本點著的那一條當成「現在沒有的條件」，不會整頁壞掉', x3[0] === 'x' && x3[1] === false && x3[2] === true && !/EPS/.test(x3[3]) && /營收 11月/.test(x3[3]) && x3[4] === '9402,9601,9608', x3);
  const x4 = await A.page.evaluate(() => { const T = JSON.stringify(GUIDE_TERMS), M = JSON.stringify(GUIDE_MORE); return ['b', 's'].flatMap((sd) => spkEpDefs(sd).map((q) => q[0])).filter((n) => T.indexOf(n) < 0 || M.indexOf(n) < 0).concat(M.indexOf('pick-eps') < 0 ? ['新手教學沒掛影片'] : [], /收集 → 年增% → EPS/.test(T) && /三種只列一種/.test(M) ? [] : ['沒寫那一格三種只列一種']); });
  check('這 18 條在名詞解釋、新手教學裡都有，新手教學有掛影片、有寫那一格只列一種', !x4.length, x4);
  await Promise.all([A, B].map((q) => q.ctx.close()));
  } catch (e){ check('EPS・本益比這一段跑得完', false, String(e).slice(0, 400)); }
  // ===== Y. XQ 細產業（2026-12-25 使用者：把 XQ 的細產業抓到選股頁，先選細產業、再用強勢股那些條件在裡面篩）=====
  try {
  const PCT = { '9601': 3, '9602': 1, '9603': -1, '9604': -4, '9605': 2.05 };   // 甲 +1.00（漲 2 跌 1）、乙 -1.50（漲 1 跌 2；9607 +0.5）、丙 +1.65（9608 +1.25，9699 沒行情不算）
  const open = async (x, ic) => { const stY = Object.assign({ daily: [], minute: [], home: [] }, x), Y0 = await newPage(browser, errs, stY, null, '/', { spkPrefs: JSON.stringify(Object.assign({ side: 'b', sel: { b: ['主力連買3天'], s: [] } }, ic ? { ic } : {})) }), c = Y0.ctx;
    await c.route('**/api/chips-daily**', (r) => { const j = chips(new URL(r.request().url()).searchParams.get('date') || DATE); Object.keys(PCT).forEach((k) => { j.stocks[k].changePct = PCT[k]; }); return r.fulfill({ contentType: 'application/json', body: JSON.stringify(j) }); });
    await Y0.page.goto(O + '/pick', { waitUntil: 'domcontentloaded' }); await Y0.page.evaluate(HELP);
    await Y0.page.evaluate(() => { window.T_bar = () => document.getElementById('spkIcBar').textContent.replace(/\s+/g, ' ').trim(); window.T_tags = () => [...document.querySelectorAll('#spkIcBar .spk-tag.ic')].map((e) => e.textContent.replace('×', ''));
      window.T_pop = () => { const p = document.getElementById('spkIcPop'); return p.hidden ? null : [...p.querySelectorAll('.spk-ici')].map((b) => b.textContent.replace(/\s+/g, ' ').trim() + (b.classList.contains('on') ? ' [on]' : '') + (b.classList.contains('zero') ? ' [zero]' : '')); };
      window.T_ici = (n) => [...document.querySelectorAll('#spkIcPop .spk-ici')].find((b) => b.querySelector('.n').textContent.replace('✓ ', '') === n); window.T_sel = () => document.getElementById('spkSel').textContent.replace(/\s+/g, ' ').trim();
      window.T_pick = (ns) => { SPK.sel[SPK.side] = ns.slice(); SPK.sortK = ''; SPK.sortAsc = false; spkRender(); }; window.T_in = (codes) => T_cond('主力連買3天').filter((c) => codes.includes(c)).join(); window.T_sp = (ms) => new Promise((r) => setTimeout(r, ms || 120)); });
    await Y0.page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on && BMF.data && SPK.P, null, { timeout: 30000 }); await Y0.page.evaluate(() => T_wait()); return Object.assign(Y0, { st: stY }); };
  const [A, B, C] = await Promise.all([open({}), open({}, ['I999999', 'I900002']), open({ xqBad: true }, ['I900001'])]);
  const y1 = await A.page.evaluate(async () => { for (let i = 0; i < 50 && !SPI.list; i++) await T_sp(100);
    const kids = [...document.querySelector('.spk-rcol').children].map((e) => e.id), o = { kids: kids.join(), bar: T_bar(), list0: T_list().join(), all: T_cond('主力連買3天').length, pop0: T_pop(), n: SPI.list.length };
    document.querySelector('[data-spk-icpop]').click(); await T_sp(); o.pop = T_pop(); o.sorts = [...document.querySelectorAll('#spkIcPop [data-spk-icsort]')].map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')).join();
    const pr = document.getElementById('spkIcPop').getBoundingClientRect(), rc = document.querySelector('.spk-rcol').getBoundingClientRect(), br = document.getElementById('spkIc').getBoundingClientRect(); o.box = [pr.left >= rc.left - 1, pr.right <= rc.right + 1, pr.top >= br.bottom - 2, pr.height > 60, pr.bottom <= innerHeight];
    T_ici('甲類').click(); await T_sp(); o.one = { ic: SPK.ic.join(), list: T_list().slice().sort().join(), want: T_in(['9601', '9602', '9603']), tags: T_tags(), sel: T_sel(), open: !!T_pop(), on: T_pop().filter((t) => / \[on\]/.test(t)).length, bar: T_bar(), saved: JSON.parse(localStorage.getItem('spkPrefs')).ic.join() };
    T_ici('乙類').click(); await T_sp(); o.two = { ic: SPK.ic.join(), list: T_list().slice().sort().join(), want: T_in(['9601', '9602', '9603', '9604', '9607']), tags: T_tags(), sel: T_sel() };
    document.querySelector('[data-spk-icsort="ok"]').click(); await T_sp(); o.byOk = document.querySelector('#spkIcPop [data-spk-icsort].on').textContent; document.querySelector('[data-spk-icsort="name"]').click(); await T_sp(); o.byName = [document.querySelector('#spkIcPop [data-spk-icsort].on').textContent, JSON.parse(localStorage.getItem('spkPrefs')).icSort]; document.querySelector('[data-spk-icsort="pct"]').click(); await T_sp();
    document.querySelector('[data-spk-icx]').click(); await T_sp(); o.closed = T_pop() === null; o.solo = spkRows(SPK.side, SPK.P, '9400').rows.map((r) => r.code).join(); return o; });
  check('選股頁右邊多一排「XQ 細產業」（在「名單算到」那一排下面、條件上面）：還沒選＝不限（全市場），名單照舊；分類只讀一次', y1.kids.indexOf('spkOpts,spkIc,spkQk,spkConds') === 0 && /^XQ 細產業選細產業 ▾現在不限（全市場）/.test(y1.bar) && y1.list0.split(',').length === Math.min(y1.all, 200) && y1.pop0 === null && y1.n === 6 && A.st.xqHits === 1, { kids: y1.kids, bar: y1.bar, n: y1.n, hits: A.st.xqHits, list0: y1.list0, all: y1.all });
  check('按「選細產業 ▾」打開清單：每個細產業寫今天漲跌（成分股直接平均、沒行情的不算）、漲跌家數、符合現在條件的有幾檔；多方漲最多的排前面；清單在那一排正下方、不超出右邊那一欄', y1.pop && y1.pop.length === 6 && /^丙類\+1\.65%符合 2／3 檔・漲 2 跌 0$/.test(y1.pop[0]) && /^乙類-1\.50%符合 2／3 檔・漲 1 跌 2$/.test(y1.pop[5]) && y1.pop.some((t) => /^甲類\+1\.00%符合 2／3 檔・漲 2 跌 1$/.test(t)) && y1.sorts === '漲最多的在前*,符合檔數,名稱' && y1.box.every(Boolean), { pop: y1.pop, sorts: y1.sorts, box: y1.box });
  check('點一個細產業：名單只剩那個細產業裡符合條件的；那一排多一個標籤（名稱、幾檔、今天漲跌），「已選」那一行寫在哪個細產業裡、全市場有幾檔；清單不會自己關、選的那個打勾；有記住', y1.one.ic === 'I900001' && y1.one.list === y1.one.want && y1.one.want === '9601,9603' && y1.one.tags.join() === '甲類3檔+1.00%' && /已選1個條件：且或排除主力連買3天×，在甲類×裡→2檔只看有股期\d+全市場\d+檔/.test(y1.one.sel.replace(/ /g, '')) && y1.one.open && y1.one.on === 1 && /＋ 再選 ▾不限只列這個細產業裡，每個條件都符合的/.test(y1.one.bar) && y1.one.saved === 'I900001', y1.one);
  check('再點一個＝兩個細產業合起來算（重複的那一檔只列一次）；清單可以改照符合檔數、名稱排（有記住）；按關閉收起來；查個股不受細產業限制', y1.two.ic === 'I900001,I900002' && y1.two.list === y1.two.want && y1.two.want === '9601,9603,9607' && y1.two.tags.join('|') === '甲類3檔+1.00%|乙類3檔-1.50%' && /在甲類×或乙類×裡→3檔/.test(y1.two.sel.replace(/ /g, '')) && y1.byOk === '符合檔數' && y1.byName.join() === '名稱,name' && y1.closed && y1.solo === '9400', { two: y1.two, byOk: y1.byOk, byName: y1.byName, closed: y1.closed, solo: y1.solo });
  const y2 = await A.page.evaluate(async () => { T_pick([]); await T_sp(); const o = { only: T_list().join(), on: document.querySelector('#spkList th.on').textContent, sel: T_sel(), bar: T_bar(), names: [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((tr) => tr.children[2].textContent.trim()).join() };
    document.querySelector('[data-spk-side="s"]').click(); await T_sp(300); o.short = [SPK.ic.join(), T_list().join(), document.querySelector('#spkList th.on').textContent]; document.querySelector('[data-spk-icpop]').click(); await T_sp(); o.spop = [T_pop()[0].replace(/^✓ /, '').slice(0, 2), T_pop()[5].replace(/^✓ /, '').slice(0, 2), document.querySelector('#spkIcPop [data-spk-icsort="pct"]').textContent, !document.querySelector('#spkIcPop [data-spk-icsort="ok"]'), /符合/.test(T_pop()[0])];
    document.getElementById('spkList').click(); o.outOn = document.querySelector('#spkIcBar [data-spk-icpop]').classList.contains('on'); await T_sp(); o.out = T_pop() === null && !o.outOn; document.querySelector('[data-spk-side="b"]').click(); await T_sp(300);
    document.querySelector('#spkIcBar .spk-tag.ic i[data-spk-ic="I900001"]').click(); await T_sp(); o.x = [SPK.ic.join(), T_list().join()]; document.querySelector('[data-spk-icclr]').click(); await T_sp(); o.clr = [SPK.ic.length, T_bar(), (document.querySelector('#spkList .spk-empty') || {}).textContent || '', JSON.parse(localStorage.getItem('spkPrefs')).ic.length];
    document.querySelector('[data-spk-icpop]').click(); await T_sp(); for (const n of ['甲類', '乙類', '丙類', '丁類', '戊類', '己類']){ T_ici(n).click(); await T_sp(60); } o.max = [SPK.ic.length, (document.getElementById('toastBox') || {}).textContent || '', T_list().length]; document.querySelector('[data-spk-icx]').click(); await T_sp();
    document.querySelector('[data-spk-icclr]').click(); await T_sp(); document.querySelector('[data-spk-icpop]').click(); await T_sp(); T_ici('己類').click(); await T_sp(); document.querySelector('[data-spk-icx]').click(); T_pick(['外資連買3天']); await T_sp();
    o.none = [T_list().length, (document.querySelector('#spkList .spk-empty') || {}).textContent || '', T_cond('外資連買3天').length]; document.querySelector('[data-spk-icclr]').click(); T_pick(['主力連買3天']); await T_sp(); o.back = T_list().length; return o; });
  check('只選細產業、沒點條件：先列全部成分股（多方照漲跌幅大到小、沒行情的放最後，名稱用分類裡的）；切空方細產業還在、改成跌最多的在前，清單也是跌最多的排前面、沒點條件就不寫「符合」', y2.only === '9601,9602,9607,9603,9604' && y2.on === '漲跌%▼' && /細產業：甲類×或乙類×→5檔只看有股期\d+還沒點條件，先列全部成分股/.test(y2.sel.replace(/ /g, '')) && /還沒點條件：先列全部成分股/.test(y2.bar) && y2.short.join('|') === 'I900001,I900002|9604,9603,9607,9602,9601|漲跌%▲' && y2.spop[0] === '乙類' && y2.spop[1] === '丙類' && y2.spop[2] === '跌最多的在前' && y2.spop[3] && !y2.spop[4], y2);
  check('點清單外面收起來；標籤上的 × 拿掉一個、「不限」全部拿掉（回到全市場、有記住）；最多選 5 個（第 6 個會提示）；細產業裡沒有符合的＝寫清楚全市場有幾檔，不是空白', y2.out && y2.x.join('|') === 'I900002|9607,9603,9604' && y2.clr[0] === 0 && /現在不限（全市場）/.test(y2.clr[1]) && y2.clr[2] === '點上面的條件就會列出股票。' && y2.clr[3] === 0 && y2.max[0] === 5 && /最多選 5 個/.test(y2.max[1]) && y2.max[2] === 12 && y2.none[0] === 0 && y2.none[1] === '「己類」裡沒有符合「外資連買3天」的股票（不限細產業的話，全市場有 ' + y2.none[2] + ' 檔）。' && y2.none[2] > 0 && y2.back === Math.min(y1.all, 200), y2);
  const y3 = await B.page.evaluate(async () => { for (let i = 0; i < 50 && !SPI.list; i++) await T_sp(100); await T_sp(200); return [SPK.ic.join(), T_list().slice().sort().join(), T_in(['9603', '9604', '9607']), T_tags().join(), JSON.parse(localStorage.getItem('spkPrefs')).ic.join(), T_pop() === null]; });
  check('重新打開：選的細產業有記住、清單是收著的；記著的那個分類後來沒有了＝自己拿掉，不會整排壞掉', y3[0] === 'I900002' && y3[1] === y3[2] && y3[2] === '9603,9607' && y3[3] === '乙類3檔-1.50%' && y3[4] === 'I900002' && y3[5], y3);
  const y4a = await C.page.evaluate(async () => { for (let i = 0; i < 50 && !SPI.err; i++) await T_sp(100); await T_sp(200); const j = SPI.job; SPI.job = new Promise(() => {}); const re = [spkScope() === null, !spkRows(SPK.side, SPK.P).pend]; SPI.job = j; return [T_bar(), T_list().length, SPK.ic.join(), JSON.parse(localStorage.getItem('spkPrefs')).ic.join(), re.join()]; });
  C.st.xqBad = false; await C.page.clock.fastForward(40000); await C.page.waitForTimeout(600);
  const y4b = await C.page.evaluate(async () => { for (let i = 0; i < 50 && !SPI.list; i++) await T_sp(100); await T_sp(200); return [T_tags().join(), T_list().slice().sort().join(), T_in(['9601', '9602', '9603'])]; });
  check('分類讀不到：那一排寫讀不到、先不限細產業，條件照樣能用、記著的不會被洗掉（重試的那一下名單也不會閃成讀取中）；過一下自己再試，讀到就照記著的細產業篩', /分類讀不到，先不限細產業/.test(y4a[0]) && y4a[1] === Math.min(y1.all, 200) && y4a[2] === 'I900001' && y4a[3] === 'I900001' && y4a[4] === 'true,true' && y4b[0] === '甲類3檔+1.00%' && y4b[1] === y4b[2] && C.st.xqHits >= 2, { y4a, y4b, hits: C.st.xqHits });
  const y5 = await A.page.evaluate(() => { const T = JSON.stringify(GUIDE_TERMS), M = JSON.stringify(GUIDE_MORE); return [T.indexOf('XQ 細產業') >= 0, M.indexOf('XQ 細產業') >= 0, M.indexOf('pick-ic') >= 0]; });
  check('名詞解釋、新手教學都有寫「XQ 細產業」，新手教學有掛影片', y5.every(Boolean), y5);
  const y6 = await A.page.evaluate(async () => { const o = {}, real = spkRows;
    spkRows = () => ({ rows: [{ code: '9601', pct: 1, old: false }, { code: '9602', pct: 9.9, old: true }, { code: '9603', pct: null, old: false }] }); try { o.pct = [...spkIcPct(SPK.P, ['9601', '9602', '9603']).entries()].join(';'); } finally { spkRows = real; }
    document.querySelector('[data-spk-icpop]').click(); await T_sp(); o.open = !!T_pop(); document.querySelector('#spkAct [data-spk-menu]').click(); await T_sp(); const m = document.getElementById('spkMenu'); o.menu = [T_pop() === null, !m.hidden, +getComputedStyle(m).zIndex > +getComputedStyle(document.getElementById('spkIcPop')).zIndex]; document.querySelector('#spkAct [data-spk-menu]').click(); await T_sp();
    document.querySelector('[data-spk-icpop]').click(); await T_sp(); o.open2 = !!T_pop(); spkClose(); o.afterClose = SPK.icOpen; spkOpen(); await T_sp(300); o.reopen = T_pop() === null; return o; });
  check('細產業的漲跌平均不算「今天還沒成交、還是前一天收盤」的那幾檔；清單開著時按「我的條件」＝清單收起來（兩個不同時開、選單疊在上面）；離開選股頁再回來，清單是收著的', y6.pct === '9601,1' && y6.open && y6.menu.every(Boolean) && y6.open2 && y6.afterClose === false && y6.reopen, y6);
  await Promise.all([A, B, C].map((q) => q.ctx.close()));
  } catch (e){ check('XQ 細產業這一段跑得完', false, String(e).slice(0, 400)); }
  // ===== Z. K 線圖右上角的交易條件標籤＋放大鈕（2026-12-26 使用者：選股頁的 K 線圖要標融資融券、停資停券、現股當沖、股期、小型股期；右上角加放大鈕）=====
  try {
  const PFZ = { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['主力連買3天'], s: [] } }) };
  const flagsOn = (st) => async (ctx) => { const q = { st, ctx }; q.st.allHits = 0;
    await q.ctx.route((u) => u.origin === O && u.pathname === '/api/stock-flags', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ status: 'ok', stocks: { '9601': { marginable: true, shortable: false, dayTradeEligible: true, dayTrade: 'yes', hasStockFutures: false, hasMiniStockFutures: null, disposition: false, attention: false } } }) }));
    await q.ctx.route((u) => u.origin === O && u.pathname === '/api/stock-flags-all', (r) => { q.st.allHits += 1; return q.st.allBad ? r.fulfill({ status: 502, contentType: 'application/json', body: '{}' }) : r.fulfill({ contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify({ status: 'ok', infoDate: '2026-12-16', rows: { '9602': [0, 0, 'onlybuy', 1, 0, 0, '2026-12-31'], '9603': [1, 1, 'no', 0, 1, 0, null], '9605': [null, null, null, 0, 0, 1, null], '2330': [1, 1, 'yes', 0, 0, 0, null] } }) }); }); };
  const openZ = async (opt) => { const st = { daily: [], minute: [], home: [], twoDays: true }; st.more = flagsOn(st);
    const q = await newPage(browser, errs, st, opt, '/pick', PFZ); q.st = st;
    await q.page.evaluate(HELP); await q.page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }); await q.page.evaluate(() => T_wait());
    await q.page.waitForFunction(() => document.getElementById('spkFrame')._spkReady, null, { timeout: 30000 });
    await q.page.evaluate(() => { window.Z_fl = () => { const w = document.getElementById('spkFrame').contentWindow, d = w.document, f = d.querySelector('#regStrip .rg-flags'), r = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
      return { code: T_fr().code, txt: f ? [...f.children].map((x) => x.textContent + (x.className.replace('flag-pill', '').trim() ? '[' + x.className.replace('flag-pill', '').trim() + ']' : '')).join(' ') : null, box: f ? r(f) : null, strip: r(d.getElementById('regStrip')), stripOn: !d.getElementById('regStrip').hidden, vw: w.innerWidth, tight: d.body.classList.contains('chart-tight'), tips: f ? [...f.children].every((x) => !!x.title) : null }; };
      window.Z_go = async (c) => { spkPick(c, false); for (let i = 0; i < 80; i++){ await new Promise((x) => setTimeout(x, 100)); const f = document.getElementById('spkFrame'); let ok = false; try { ok = f._spkCode === c && T_fr().code === c && T_fr().n > 0; } catch (_){} if (ok) break; } await new Promise((x) => setTimeout(x, 400)); return Z_fl(); };
      window.Z_r = (q) => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; }; });
    return q; };
  const Zw = await openZ({ viewport: { width: 1920, height: 1000 } }), zp = Zw.page;
  const z1 = await zp.evaluate(() => Z_go('9601')), z1hits = Zw.st.allHits;
  check('K 線圖盤別那一排的右邊標這一檔的交易條件：可融資、停券（橘底）、可現股當沖、無股期、無小型股期、非處置；每一顆滑鼠移上去都有說明', z1.txt === '可融資 停券[stop] 可現股當沖 無股期[off] 無小型股期[off] 非處置[off]' && z1.stripOn && z1.box[2] <= z1.strip[2] + 1 && z1.box[2] >= z1.strip[2] - 16 && z1.tips === true && z1hits <= 1 && !z1.tight, { z1, z1hits });
  const z2 = await zp.evaluate(() => Z_go('9602')), z2hits = Zw.st.allHits, z3 = await zp.evaluate(() => Z_go('9603')), z3hits = Zw.st.allHits;
  check('不在族群裡的股票：補抓一次全市場那一份——停資、停券、當沖限先買、處置股（到期日）都標出來；換下一檔不重抓；注意股、不可當沖也標', z2.txt === '停資[stop] 停券[stop] 當沖限先買[warn] 無股期[off] 無小型股期[off] 處置股（至 2026-12-31）[disposition]' && z2hits === 1 && z3.txt === '可融資 可融券 不可當沖[stop] 無股期[off] 無小型股期[off] 非處置[off] 注意股[attention]' && z3hits === 1, { z2, z2hits, z3, z3hits });
  const z4 = await zp.evaluate(() => Z_go('9604')), z5 = await zp.evaluate(() => Z_go('9605'));
  const z6 = await zp.evaluate(() => { const w = document.getElementById('spkFrame').contentWindow, tx = (c, b) => w.chartFlagsPills(c, b).map((h) => h.replace(/<[^>]+>/g, '')).join(' '); return [tx('2330'), tx('2330', true), tx('9602', true), tx('9999'), tx('TXF'), w.stkFlagsOf('9604') === null, JSON.stringify(w.stkFlagsOf('9601').hasMiniStockFutures)]; });
  check('兩份都沒有的股票＝還不知道，不亂標；只知道暫停交易的照標；股期、小型股期看頁面裡那份期交所代號表（2330 兩種都有）；位置小的精簡版不畫三顆灰的', z4.txt === null && z5.txt === '暫停交易[stop] 無股期[off] 無小型股期[off] 非處置[off]' && z6[0] === '可融資 可融券 可現股當沖 有股期 有小型股期 非處置' && z6[1] === '可融資 可融券 可現股當沖 有股期 有小型股期' && z6[2] === '停資 停券 當沖限先買 處置股（至 2026-12-31）' && z6[3] === '' && z6[4] === '' && z6[5] === true && z6[6] === 'false', { z4, z5, z6 });
  // 放大鈕
  await zp.evaluate(() => Z_go('9601'));
  // 2026-12-31：放大時標題列會分兩行，還原以後樣子要拿掉，狀態標和交易條件都要看得到；圖很窄時交易條件不換行
  const mr = await zp.evaluate(async () => { const w = document.getElementById('spkFrame').contentWindow, e = w.document.getElementById('regStrip'), W = (n) => new Promise((x) => setTimeout(x, n)), B = () => document.querySelector('[data-spk-max]').click();
    const see = () => { const r = e.getBoundingClientRect(), q = [...e.querySelectorAll('.rt-t,.rt-n,.rg-flags .flag-pill')].map((x) => x.getBoundingClientRect()); return [e.className, q.length, q.every((x) => x.top >= r.top - 1 && x.bottom <= r.bottom + 1), new Set([...e.querySelectorAll('.rg-flags .flag-pill')].map((x) => Math.round(x.getBoundingClientRect().top))).size]; };
    const a = see(); B(); await W(500); e.classList.add('two', 'thr', 'cmp'); B(); await W(500); const b = see(); const f = document.getElementById('spkFrame'), s = f.style.cssText; f.style.width = '430px'; await W(500); const n = see(); f.style.cssText = s; await W(400); return { a, b, n }; });
  check('放大再還原：標題列的狀態標、交易條件都還在同一行看得到；圖拉到很窄也不會換行被切掉', /ref-ttl/.test(mr.a[0]) && mr.b[0] === mr.a[0] && mr.a[1] > 3 && mr.b[2] && mr.b[1] >= mr.a[1] - 1 && mr.n[2] && mr.n[3] === 1, mr);
  const m0 = await zp.evaluate(() => { const b = document.querySelector('[data-spk-max]'), fw = Z_r('.spk-fw'), bb = Z_r('[data-spk-max]'); return { txt: b.textContent, fw, bb, rcol: Z_r('.spk-rcol'), hintOver: document.elementFromPoint(bb[0] + 5, bb[1] + 5) === b, pressed: b.getAttribute('aria-pressed') }; });
  await zp.click('[data-spk-max]'); await zp.waitForTimeout(400);
  const m1 = await zp.evaluate(() => { const b = document.querySelector('[data-spk-max]'), g = (q) => getComputedStyle(document.querySelector(q)).display; return { txt: b.textContent, pressed: b.getAttribute('aria-pressed'), fw: Z_r('.spk-fw'), rcol: g('.spk-rcol'), split: g('.spk-split'), head: g('.spk-head'), find: g('.spk-find'), stock: Z_r('#spkStock'), nav: !!document.querySelector('#spkStock .spk-nav'), max: SPK.max, cls: document.getElementById('spkPage').classList.contains('spk-max'), vw: innerWidth, vh: innerHeight, fl: Z_fl() }; });
  check('K 線圖右上角有「放大」鈕；按下去圖佔滿整頁（右邊的條件和名單、上面那一排、查個股先收起來），股名那一排和 ◀ ▶ 留著，鈕變成「還原」，交易條件的標籤照樣在右邊', /放大/.test(m0.txt) && m0.pressed === 'false' && m0.hintOver && m0.bb[0] + m0.bb[2] <= m0.fw[0] + m0.fw[2] && m0.bb[0] > m0.fw[0] + m0.fw[2] - 110 && m0.bb[1] - m0.fw[1] < 12 && m0.rcol[2] > 500
    && /還原/.test(m1.txt) && m1.pressed === 'true' && m1.max && m1.cls && m1.rcol === 'none' && m1.split === 'none' && m1.head === 'none' && m1.find === 'none' && m1.fw[2] > m1.vw - 30 && m1.fw[2] > m0.fw[2] * 1.8 && m1.fw[3] > m0.fw[3] && m1.fw[1] + m1.fw[3] <= m1.vh + 1 && m1.nav && m1.stock[3] > 0 && !!m1.fl.txt && m1.fl.box[2] >= m1.fl.strip[2] - 16, { m0, m1 });
  const m2n = await zp.evaluate(() => { const i = SPK.rows.findIndex((r) => r.code === SPK.code); return SPK.rows[i + 1] && SPK.rows[i + 1].code; });
  await zp.keyboard.press('ArrowDown'); await zp.waitForTimeout(700);
  const m2 = await zp.evaluate((n) => ({ code: SPK.code, next: n, max: SPK.max, pos: T_pos() }), m2n);
  await zp.keyboard.press('Escape'); await zp.waitForTimeout(400);
  const m3 = await zp.evaluate(() => ({ max: SPK.max, cls: document.getElementById('spkPage').classList.contains('spk-max'), rcol: Z_r('.spk-rcol'), txt: document.querySelector('[data-spk-max]').textContent, on: (document.querySelector('#spkList tr.spk-r.on') || { dataset: {} }).dataset.spkCode, code: SPK.code, list: T_list().length }));
  check('放大時 ↑ ↓ 鍵照樣換下一檔；按 Esc 還原，右邊的名單回來、停在現在看的那一檔', !!m2.next && m2.code === m2.next && m2.max && m3.max === false && !m3.cls && m3.rcol[2] > 500 && /放大/.test(m3.txt) && m3.on === m3.code && m3.list > 0, { m2, m3 });
  await zp.click('[data-spk-max]'); await zp.waitForTimeout(300);
  const m4 = await zp.evaluate(async () => { const f = document.getElementById('spkFrame'), w = f.contentWindow, key = () => w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, view: w })), o = {};
    w.cdw.tool = 'line'; key(); o.tool = SPK.max; w.cdw.tool = null; key(); o.afterEsc = SPK.max;
    document.querySelector('[data-spk-max]').click(); o.again = SPK.max; spkClose(); o.closed = [SPK.max, document.getElementById('spkPage').classList.contains('spk-max')]; spkOpen(); await new Promise((x) => setTimeout(x, 300)); o.reopen = [SPK.max, /放大/.test(document.querySelector('[data-spk-max]').textContent), !!Z_r('.spk-rcol') && Z_r('.spk-rcol')[2] > 500]; return o; });
  check('游標在圖裡面按 Esc 也能還原；圖裡面正在用畫線工具時 Esc 留給它、不還原；放大著離開選股頁，下次進來是原本的樣子', m4.tool === true && m4.afterEsc === false && m4.again === true && m4.closed.join() === 'false,false' && m4.reopen.join() === 'false,true,true', m4);
  // 複查補的：放大時右邊那一欄藏起來（寬度量到 0），名單的欄位和內定排序不可以因此變掉；Esc 先讓給看盤版面、小選單、走勢圖
  const m5 = await zp.evaluate(async () => { const o = {}, f = document.getElementById('spkFrame'), w = f.contentWindow, key = (t, mark) => { const e = new (t.defaultView || window).KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); if (mark) e._xqbEsc = true; t.dispatchEvent(e); };
    o.w0 = document.querySelector('#spkPage .spk-rcol').clientWidth; o.order0 = SPK.rows.map((r) => r.code).join();
    document.querySelector('[data-spk-max]').click(); await new Promise((x) => setTimeout(x, 300));
    o.w1 = document.querySelector('#spkPage .spk-rcol').clientWidth; o.order1 = SPK.rows.map((r) => r.code).join();
    key(document, true); o.boardEsc = SPK.max;                                   // 這一下 Esc 是關看盤版面用掉的
    w.eval('xqCtxMenu(40, 40, [{ label: "測試", fn: function(){} }])'); o.menuBusy = w.chartEscBusy(); key(w.document); o.menuEsc = SPK.max; o.menuHidden = w.document.getElementById('xqCtxMenu').hidden;
    w.eval('tvState.on = true'); o.tvBusy = w.chartEscBusy(); w.eval('tvState.on = false');
    const css = [...w.document.styleSheets].flatMap((sh) => { try { return [...sh.cssRules]; } catch (_){ return []; } }).filter((r) => r.selectorText && r.selectorText.indexOf('chart-lite.chart-tight .cm-mrl-status') >= 0).map((r) => r.style.marginRight + (r.style.getPropertyPriority('margin-right') ? ' !important' : ''));
    o.css = css.join(); key(document); o.plainEsc = SPK.max; return o; });
  check('放大時名單的欄位和排序跟放大前一樣，↑ ↓ 換股的順序不會偷偷變', m5.w0 > 500 && m5.w1 === 0 && m5.order1 === m5.order0 && m5.order0.length > 0, m5);
  check('放大著：關看盤版面的那一下 Esc、圖裡面的小選單開著、走勢圖開著，Esc 都先讓給它們、不還原；小圖上狀態字留位置給鈕；平常按 Esc 才還原', m5.boardEsc === true && m5.menuBusy === true && m5.menuEsc === true && m5.menuHidden === true && m5.tvBusy === true && m5.css === '72px !important' && m5.plainEsc === false, m5);
  // 複查補的（標籤）：換股票的當下不可以整排重畫；族群那一份放久了要再抓、空的欄位用全市場那一份補；後端還在補的那一份不能放 10 分鐘；手機、iPad 照舊
  await zp.evaluate(() => Z_go('9601'));
  const zR = await zp.evaluate(async () => { const o = {}, w = document.getElementById('spkFrame').contentWindow, d = w.document, txt = () => { const f = d.querySelector('#regStrip .rg-flags'); return f ? f.textContent : null; };
    // 換股票的當下：代號已經換了、K 棒還是上一檔的
    w.eval('var __n = 0, __rs = regStripRender; regStripRender = function(){ __n += 1; return __rs.apply(this, arguments); }; var __c0 = currentChart.code; currentChart.code = "9603"; renderChartFlags("9603");');
    o.midCalls = w.eval('__n'); o.midTxt = txt();
    w.eval('currentChart.code = "9605"; renderChartFlags("9605");'); o.midUnknown = [w.eval('__n'), txt()];   // 這一檔只知道暫停交易 → 還是有一顆
    w.eval('currentChart.code = "9999"; renderChartFlags("9999");'); o.midNone = [w.eval('__n'), txt()];      // 查不到的：那一塊先拿掉，不整排重畫
    w.eval('currentChart.code = __c0; renderChartFlags(__c0);'); o.back = [w.eval('__n') > 0, txt()]; w.eval('regStripRender = __rs;');
    // 族群那一份的欄位是空的（後端剛啟動）：用全市場那一份補
    w.eval('stockFlags["9603"] = { marginable: null, shortable: null, dayTradeEligible: null, dayTrade: null, hasStockFutures: false, disposition: false, attention: false };');
    o.fill = w.eval('var __f = stkFlagsOf("9603"); [__f.marginable, __f.shortable, __f.dayTrade, __f.attention, stkFlagsNeedAll("9603"), stkFlagsNeedAll("9601")].join()'); w.eval('delete stockFlags["9603"];');
    // 族群那一份超過 10 分鐘：換股票時再抓一次（一分鐘內不重複）
    w.eval('var __g = 0, __rf = refreshStockFlags; refreshStockFlags = function(){ __g += 1; }; STKF_ALL.grpAt = Date.now() - 11 * 60e3; STKF_ALL.grpTry = 0; renderChartFlags(currentChart.code); renderChartFlags(currentChart.code); var __g1 = __g; STKF_ALL.grpAt = Date.now(); STKF_ALL.grpTry = 0; renderChartFlags(currentChart.code); var __g2 = __g; refreshStockFlags = __rf;');
    o.grp = [w.eval('__g1'), w.eval('__g2')];
    // 手機、iPad：照舊（原本那幾顆，不抓全市場那一份）
    w.eval('var __a = 0, __al = stkFlagsAllLoad; stkFlagsAllLoad = function(){ __a += 1; return null; }; window.__chartHand = true; renderChartFlags("9602"); var __h1 = [document.getElementById("cmFlags").hidden, __a].join(); stockFlags["9602"] = { marginable: true, shortable: true, dayTradeEligible: true, dayTrade: "onlybuy", hasStockFutures: false, hasMiniStockFutures: null, disposition: false, attention: false }; renderChartFlags("9602"); var __h2 = document.getElementById("cmFlags").textContent + "|" + __a; delete stockFlags["9602"]; window.__chartHand = false; stkFlagsAllLoad = __al; renderChartFlags(currentChart.code);');
    o.hand = [w.eval('__h1'), w.eval('__h2')];
    return o; });
  check('換股票的當下（代號換了、K 棒還是上一檔的）只換標籤那一塊，不整排重畫（整排重畫會用上一檔的週期去要分 K）；換回來、K 棒對得上才整排重畫', zR.midCalls === 0 && /可融資/.test(zR.midTxt) && /注意股/.test(zR.midTxt) && zR.midUnknown[0] === 0 && /暫停交易/.test(zR.midUnknown[1]) && zR.midNone[0] === 0 && zR.midNone[1] === null && zR.back[0] === true && /停券/.test(zR.back[1]), zR);
  check('族群那一份還沒查到的欄位用全市場那一份補；族群那一份超過 10 分鐘，換股票時再抓一次（一分鐘內不重複、沒過期不抓）', zR.fill === 'true,true,no,false,true,false' && zR.grp.join() === '1,1', zR);
  check('手機、iPad 的圖照舊：不在族群裡的不標、不抓全市場那一份；族群裡的是原本那幾顆（只能先買的照舊寫可現股當沖、沒有小型股期的資料就不寫）', zR.hand[0] === 'true,0' && zR.hand[1] === '可融資可融券可現股當沖無股期非處置|0', zR);
  const z7 = await zp.evaluate(() => { const T = JSON.stringify(GUIDE_TERMS), M = JSON.stringify(GUIDE_MORE); return [T.indexOf('停資') >= 0 && T.indexOf('當沖限先買') >= 0, M.indexOf('放大') >= 0 && M.indexOf('當沖限先買') >= 0, M.indexOf('pick-max') >= 0]; });
  check('名詞解釋、新手教學都有寫交易條件的標籤和放大鈕，新手教學有掛影片', z7.every(Boolean), z7);
  await Zw.ctx.close();
  // 筆電的小圖：精簡版（不畫三顆灰的），不多佔一排、不被切掉
  const Zs = await openZ({ viewport: { width: 1366, height: 768 } }), z8 = await Zs.page.evaluate(() => Z_go('9601')), z9 = await Zs.page.evaluate(() => Z_go('9602'));
  check('筆電的小圖也標（精簡版：可融資、停券、可現股當沖；處置、停資照標），整顆都在那一排裡面沒有被切掉', z8.tight && z8.txt === '可融資 停券[stop] 可現股當沖' && z8.box[2] <= z8.strip[2] + 1 && z8.box[0] >= z8.strip[0] && z9.txt === '停資[stop] 停券[stop] 當沖限先買[warn] 處置股（至 2026-12-31）[disposition]' && z9.box[2] <= z9.strip[2] + 1 && z9.box[0] >= z9.strip[0], { z8, z9 });
  // 全市場那一份抓不到：不標、不壞；族群那一份也抓不到：照樣去問全市場那一份
  Zs.st.allBad = true; await Zs.page.clock.fastForward(61000);   // 網頁自己同一個網址 60 秒內只抓一次：撥過去才會真的再問
  const zB = await Zs.page.evaluate(async () => { const w = document.getElementById('spkFrame').contentWindow, o = {}, real = w.fetch;
    const fake = (body) => { w.fetch = (u) => String(u).indexOf('/api/stock-flags-all') >= 0 ? Promise.resolve(new w.Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })) : real.apply(w, arguments); };
    fake({ status: 'ok', total: 2000, unknown: 1500, rows: { '9602': [1, 1, 'yes', 0, 0, 0, null] } }); w.eval('STKF_ALL.rows = null; STKF_ALL.at = 0;'); await w.stkFlagsAllLoad(); o.part = w.eval('STKF_ALL.ttl');
    fake({ status: 'ok', total: 2000, unknown: 31, rows: { '9602': [1, 1, 'yes', 0, 0, 0, null] } }); w.eval('STKF_ALL.at = 0;'); await w.stkFlagsAllLoad(); o.full = w.eval('STKF_ALL.ttl'); w.eval('clearTimeout(STKF_ALL.again)');
    w.fetch = real; return o; });
  check('後端剛重新啟動、全市場還在一輪一輪補的時候拿到的那一份只算 90 秒（不當成完整的放 10 分鐘）；補齊了才放 10 分鐘', zB.part === 90000 && zB.full === 600000, zB);
  const zA = await Zs.page.evaluate(async () => { const w = document.getElementById('spkFrame').contentWindow; w.eval('STKF_ALL.rows = null; STKF_ALL.at = 0;'); const r = await Z_go('9603'); r.again = await Z_go('9602'); return r; }), zAh = Zs.st.allHits;
  check('全市場那一份抓不到：那一檔先不標（不會標錯、圖照常），30 秒內不重問', zA.txt === null && zA.code === '9603' && zA.again.txt === null && zA.again.code === '9602' && zAh === 2, { zA, zAh });
  await Zs.ctx.close();
  } catch (e){ check('交易條件標籤、放大鈕這一段跑得完', false, String(e).slice(0, 400)); }
  // ===== Q. 強勢股／弱勢股、買賣盤竭盡（2026-12-24 使用者給的參考版面：多空各一份名單，欄位要有位階、月斜、連次連量、均量比）=====
  try {
  const PF = { spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['主投買進股'], s: ['主投賣出股'] } }) }, NEXT = '2026-12-18';
  const same = (k, d) => (k === 'band' ? BAND(d || DATE) : d === PREV ? { status: 'none', date: d, rows: [] } : TICKS(d || DATE));
  const live = (k, d) => (k === 'band' ? (d ? BAND(d) : BAND(NEXT, { live: true, session: true, asOf: '10:32:05' })) : d ? (d === PREV ? { status: 'none', date: d, rows: [] } : TICKS(d)) : (() => { const t = TICKS(NEXT, { live: true, asOf: '10:31:00' }); t.rows.forEach((x) => { if (x[7]) x[7] = '10:30:50'; if (x[9]) x[9] = x[0] === '9605' ? '10:20:30' : '10:28:10'; }); return t; })());
  const open = async (x) => { const stQ = Object.assign({ daily: [], minute: [], home: [], twoDays: true }, x), QP = await newPage(browser, errs, stQ, null, '/pick', PF); await QP.page.evaluate(HELP); await QP.page.evaluate(() => {
    window.T_row = (c) => { const tr = document.querySelector('#spkList tr[data-spk-code="' + c + '"]'); return tr ? [...tr.children].slice(4).map((x) => x.textContent) : null; };
    window.T_th = () => [...document.querySelectorAll('#spkList th')].map((x) => x.textContent.replace(/[▲▼]/, ''));
    window.T_g = (g) => SPK.P.conds.filter((o) => o.g === g).map((o) => [o.n, o.m ? [...o.m.keys()].sort().join() : null]);
    window.colMiss = () => ['code', 'name', 'price', 'pct', 'val', 'mf', 'm5', 'fi', 'ti', 'rt', 'm20', 'msh', 'n'].filter((k) => { const x = document.querySelector('#spkList th[data-spk-sort="' + k + '"]'); return !x || !(x.offsetWidth > 0); }).join();
    window.nameStick = () => { const L = document.getElementById('spkList'), tr = L.querySelector('tr[data-spk-code]'); if (L.scrollWidth <= L.clientWidth) return true; L.scrollLeft = 9999; const a = tr.children[2].getBoundingClientRect(), b = L.getBoundingClientRect(), z = tr.lastElementChild.getBoundingClientRect(), h = L.querySelector('th:nth-child(3)').getBoundingClientRect(); L.scrollLeft = 0; return a.left >= b.left - 1 && a.right < b.right && Math.abs(h.left - a.left) < 2 && z.right <= b.right + 1; };
    window.T_sel = (a) => { SPK.sel[SPK.side] = a; SPK.sortK = ''; spkRender(); };
    window.T_go = async (v) => { document.querySelector('#spkOpts [data-spk-asof="' + v + '"]').click(); for (let i = 0; i < 50; i++){ await new Promise((r) => setTimeout(r, 100)); if (T_g(SPK.side === 's' ? '弱勢股' : '強勢股').every((o) => o[1] !== null) && !/讀取中/.test(document.getElementById('spkOpts').textContent)) break; } };
    window.T_on = () => [...document.querySelectorAll('#spkOpts [data-spk-asof]')].map((b) => b.textContent.trim() + (b.classList.contains('on') ? '*' : ''));
  }); await QP.page.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on, null, { timeout: 30000 }); await QP.page.evaluate(async (w) => { await T_wait(); for (let i = 0; i < 60 && w && !(BND.now && TKR.now); i++) await new Promise((r) => setTimeout(r, 100)); spkRender(); }, !!x.feed && !x.dead); return { st: stQ, page: QP.page, ctx: QP.ctx }; };
  const [A, B, C, D] = await Promise.all([open({ feed: same }), open({ feed: live }), open({}), open({ dead: true, feed: () => ({ status: 'warming', date: null, rows: [] }) })]);
  const q1 = await A.page.evaluate(async () => {
    const o = { b: T_g('強勢股'), x: T_g('竭盡訊號'), th: T_th(), r1: T_row('9601'), r3: T_row('9603'), on: T_on(), grp: T_gls().map((x) => x.t), date: document.getElementById('spkDate').textContent, tip: SPK.P.by['主投買進股'].tip };
    const lt = (c) => { const e = document.querySelector('#spkList tr[data-spk-code="' + c + '"] .spk-lt'), i = e && e.querySelector('i'); return e ? [getComputedStyle(e).borderTopColor, getComputedStyle(i).borderTopColor, e.parentElement.className] : null; };
    o.l1 = lt('9601'); o.l3 = lt('9603'); o.wide = document.getElementById('spkList').scrollWidth - document.getElementById('spkList').clientWidth;
    T_sel(['飆風向上股']); o.r5 = T_row('9605'); document.querySelector('#spkList th[data-spk-sort="pos"]').click(); o.sort = T_list(); 
    T_sel(['賣盤竭盡']); o.xth = T_th(); o.xl = T_list(); o.xr = T_row('9601'); o.xw = document.getElementById('spkList').scrollWidth - document.getElementById('spkList').clientWidth;
    T_sel(['主力連買3天']); o.oldTh = T_th(); SPK.sortK = 'pos'; spkRender(); o.byVal = (document.querySelector('#spkList th.on') || {}).textContent === '值(億)▼';
    document.querySelector('[data-spk-side="s"]').click(); o.s = T_g('弱勢股'); o.sx = T_g('竭盡訊號'); o.sl = T_list(); T_sel(['弱勢沿下軌']); o.r2 = T_row('9602'); document.querySelector('[data-spk-side="b"]').click(); T_sel(['主投買進股']);
    await T_go('prev'); o.pv = { on: T_on(), b: T_g('強勢股'), x: T_g('竭盡訊號'), r1: T_row('9601') }; await T_go('day'); o.back = T_row('9601'); return o; });
  check('強勢股五條：主投買進（主力、投信都買、投信占量 3% 以上）、飆風（前一天位階不到 8 的不算）、沿上（投信也買）、嘎空（券資比 20 以上）、多喇叭（漲不到 5% 的不算）', JSON.stringify(q1.b) === JSON.stringify([['主投買進股', '9601,9603'], ['飆風向上股', '9601,9605'], ['主投買沿上', '9601'], ['嘎爆空單股', '9601'], ['布林多喇叭', '9605'], ['飆股回檔買', ''], ['多頭回檔買', ''], ['下軌低接買', '']]), q1.b);
  check('弱勢股八條：主投賣出（投信只占 3%，不到 5.5% 的不算）、沿下軌（離月線不夠遠的不算）、空喇叭（看 20 日均量，今天量少的也列）', JSON.stringify(q1.s) === JSON.stringify([['主投賣出股', ''], ['弱勢沿下軌', ''], ['月線下彎空', ''], ['布林空喇叭', '9604,9650'], ['高檔出貨股', ''], ['上軌高拋賣', ''], ['反彈短空股', ''], ['價籌背離空', '']]) && !q1.sl.length, q1.s);
  check('竭盡：多方列賣盤竭盡、空方列買盤竭盡（看每檔最後一次）；收盤後的「10 分內」＝13:20 以後', JSON.stringify(q1.x) === JSON.stringify([['賣盤竭盡', '9601,9605'], ['賣盤竭盡（10分內）', '9601']]) && JSON.stringify(q1.sx) === JSON.stringify([['買盤竭盡', '9603'], ['買盤竭盡（10分內）', '']]), { b: q1.x, s: q1.sx });
  check('點了這幾組：名單換成位階、月斜、連次連量、券資比、均量比那一套欄位，兩組都在分頁裡，說明裡有回測數字', q1.th.join('|') === '#|代號|名稱|策略|收盤|漲跌%|位階|月斜%|連次／連量|券資比|均量比|值(億)|主力(張)|主力5日|外資|投信|散戶|主力20日|5日占%' && q1.r1.join('|').startsWith('120.0|+1.01|8|0.4|12／1,350|25.0|2.5|12.0|+900連買4|+3,600|+500連買4|+300連買3|-799連賣5|+9,000|+4.00') && q1.grp.includes('強勢股') && q1.grp.includes('竭盡訊號') && /回測：/.test(q1.tip) && /位階 12\/17/.test(q1.date), { th: q1.th, r: q1.r1, g: q1.grp, d: q1.date });
  check('亮燈：10 筆以上而且 1,000 萬以上整個框亮（買紅）、只有金額夠只框張數（賣綠）、沒有連次寫 0／0', q1.l1[0] === q1.l1[0] && q1.l1[0] !== 'rgba(0, 0, 0, 0)' && q1.l1[2] === 'up' && q1.l3[0] === 'rgba(0, 0, 0, 0)' && q1.l3[1] !== 'rgba(0, 0, 0, 0)' && q1.l3[2] === 'dn' && q1.r5[4] === '0／0', { a: q1.l1, b: q1.l3, c: q1.r5 });
  check('可以照位階排；點竭盡多一欄時間、內定晚發生的在上面；換回原本的條件，欄位跟以前一樣（照位階排過也不會亂）', q1.sort.join() === '9605,9601' && q1.xth.includes('竭盡') && q1.xl.join() === '9601,9605' && q1.xr[7] === '13:22' && q1.oldTh.join('|') === '#|代號|名稱|策略|收盤|漲跌%|值(億)|主力(張)|主力5日|外資|投信|散戶|主力20日|5日占%' && q1.byVal, { s: q1.sort, x: q1.xl, r: q1.xr, o: q1.oldTh });
  // 券資比那一欄（2026-12-26 使用者：連次／連量和均量比中間加一欄）
  const qs = await A.page.evaluate(() => { const W0 = BND.now, o = {}, L = () => document.getElementById('spkList'), td = (c) => { const e = document.querySelector('#spkList tr[data-spk-code="' + c + '"] td.ssr'); return e ? [e.textContent, e.className] : null; }, hd = () => document.querySelector('#spkList th[data-spk-sort="ssr"]'), rc = document.querySelector('#spkPage .spk-rcol'), css = rc.getAttribute('style');
    BND.now = Object.assign({}, W0, { mgd: '2026-12-16', rows: new Map(W0.rows) }); const put = (c, v) => BND.now.rows.set(c, Object.assign({}, W0.rows.get(c), { ssr: v })); put('9601', 20); put('9603', 19.9); put('9605', null);
    T_sel(['飆風向上股']); o.a = [td('9601'), td('9605')]; T_sel(['主投買進股']); o.c = td('9603'); o.tip = hd().title; hd().click(); o.s1 = [T_list().join(), hd().textContent]; hd().click(); o.s2 = [T_list().join(), hd().textContent];
    T_sel(['飆風向上股']); SPK.sortK = 'ssr'; SPK.sortAsc = true; spkRender(); o.s3 = T_list().join(); SPK.sortAsc = false; spkRender(); o.s4 = T_list().join(); T_sel(['主投買進股']); o.w = []; SPK.sortK = 'ssr';
    for (const pw of [700, 704, 740, 800, 860, 900, 970, 1010, 1140]){ rc.style.cssText = (css || '') + ';width:' + pw + 'px;flex:none;max-width:none;min-width:0'; spkRender(); o.w.push([pw, hd().offsetWidth > 0, document.querySelector('#spkList th.on').textContent.replace(/[▲▼]/, ''), colMiss(), nameStick()]); }
    if (css === null) rc.removeAttribute('style'); else rc.setAttribute('style', css); T_sel(['主力連買3天']); SPK.sortK = 'ssr'; spkRender(); o.old = [!!hd(), document.querySelector('#spkList th.on').textContent]; SPK.sortK = ''; SPK.sortAsc = false; BND.now = W0; T_sel(['主投買進股']); return o; });
  check('券資比：20 以上紅、19.9 不紅、沒有資料寫「—」；欄名的說明寫用哪一天的融資融券', JSON.stringify(qs.a) === '[["20.0","ssr up"],["—","ssr"]]' && JSON.stringify(qs.c) === '["19.9","ssr"]' && /用 12\/16 的融資融券/.test(qs.tip) && /融券餘額 ÷ 融資餘額/.test(qs.tip), qs);
  check('券資比可以排序，沒有資料的不管哪個方向都排最後；換成沒有這一欄的條件，排序回成交值', qs.s1.join('|') === '9601,9603|券資比▼' && qs.s2.join('|') === '9603,9601|券資比▲' && qs.s3 === '9601,9605' && qs.s4 === '9601,9605' && qs.old[0] === false && qs.old[1] === '值(億)▼', qs);
  check('位階那一套：右邊多窄都是同一套欄位（主力5日、主力20日、5日占%、券資比都在，也照得到它排），放不下就左右捲、股名固定在左邊', qs.w.every((x) => x[1] && x[2] === '券資比' && x[3] === '' && x[4]), qs.w);
  const qa = await A.page.evaluate(() => { const o = { n: 0, bad: [] }; for (const sd of ['b', 's']){ if (SPK.side !== sd) document.querySelector('[data-spk-side="' + sd + '"]').click(); for (const c of SPK.P.conds.filter((x) => x.m && x.m.size)){ T_sel([c.n]); if (!document.querySelector('#spkList tr[data-spk-code]')) continue; o.n++; const m = colMiss(); if (m || !nameStick()) o.bad.push(c.n + '：' + m); } } document.querySelector('[data-spk-side="b"]').click(); T_sel(['主投買進股']); return o; });
  check('每一個條件（多方、空方）的名單都有同樣的基本欄位：代號、名稱、收盤、漲跌%、值、主力、主力5日、外資、投信、散戶、主力20日、5日占%、符合', qa.n > 40 && !qa.bad.length, qa);
  check('切前一天：強勢股換成那一天的（投信那天占量不到 3% 的掉出去）；那天沒有存竭盡就不列；切回來一樣', q1.on.join() === '當天 12/17*,前一天 12/16' && q1.pv.on.join() === '當天 12/17,前一天 12/16*' && q1.pv.x.length === 0 && q1.pv.b.length === 8 && !/9601/.test(q1.pv.b[0][1]) && JSON.stringify(q1.back) === JSON.stringify(q1.r1), q1.pv);
  check('每一天的那份只問一次', ['band:', 'tick:', 'band:' + PREV, 'tick:' + PREV].every((k) => A.st.asked.filter((x) => x === k).length === 1), A.st.asked);
  const q2 = await B.page.evaluate(async () => { const o = { on: T_on(), th: T_th(), r1: T_row('9601'), note: document.getElementById('spkOpts').textContent, date: document.getElementById('spkDate').textContent, stock: document.getElementById('spkStock').textContent, x: T_g('竭盡訊號') };
    T_sel(['主力連買3天']); o.old = T_row('9601'); { const vi = T_th().slice(4).indexOf('值(億)'); o.ov = [...document.querySelectorAll('#spkList tr')].filter((t) => t.querySelector('td.od')).map((t) => T_row(t.dataset.spkCode)[vi]); o.last = T_list(); } o.gone = document.querySelector('#spkList tr[data-spk-code="9400"] td.od') !== null; document.querySelector('[data-spk-side="s"]').click(); o.s = T_g('弱勢股'); document.querySelector('[data-spk-side="b"]').click(); T_sel(['主投買進股']);
    await T_go('cd'); o.cd = { on: T_on(), th: T_th(), r1: T_row('9601'), note: document.getElementById('spkOpts').textContent, x: T_g('竭盡訊號') }; await T_go('prev'); o.pv = { on: T_on(), r1: T_row('9601') }; await T_go('day'); o.back = T_row('9601'); return o; });
  check('盤中：變三顆日期鈕；現價、漲跌、成交值用盤中的，主力投信是前一個交易日的，上面寫清楚', q2.on.join() === '當天 12/18*,前一天 12/17,前兩天 12/16' && q2.th[4] === '現價' && q2.r1.join('|').startsWith('121.0|+2.00|8|0.4|12／1,350|25.0|2.5|6.05|+900連買4|') && /12\/18 盤中 10:32/.test(q2.note) && /算到 12\/17/.test(q2.note) && /12\/18 10:32 盤中/.test(q2.stock), q2);
  check('盤中：原本的條件也用現價；沒有今天報價的標淡；量還沒走完、平常就有量的也算；10 分內照現在的時間算', q2.old[0] === '121.0' && q2.gone && q2.s.find((x) => x[0] === '布林空喇叭')[1] === '9604,9650' && q2.x[0][1] === '9601,9605' && q2.x[1][1] === '9601', { o: q2.old, g: q2.gone, s: q2.s, x: q2.x });
  check('盤中還沒有今天報價的股票：值(億) 寫「—」、排在最後面，不拿前一天整天的來排', q2.ov.length > 0 && q2.ov.every((v) => v === '—'), [q2.ov, q2.last]);
  check('盤中切前一天（12/17）：整份是那一天收盤的，跟平常的當天一樣；再切前兩天是 12/16 的；切回來一樣', q2.cd.on[1] === '前一天 12/17*' && q2.cd.th[4] === '收盤' && q2.cd.r1.join('|') === q1.r1.join('|') && /整份名單退回 12\/17/.test(q2.cd.note) && q2.cd.x.length === 2 && q2.pv.on[2] === '前兩天 12/16*' && (!q2.pv.r1 || q2.pv.r1[0] !== '121.0') && q2.back[0] === '121.0', { cd: q2.cd, pv: q2.pv, b: q2.back });
  const q5 = await A.page.evaluate(async (pv) => { const B0 = BMF.data, g = () => T_g('強勢股')[0][1], o = { a: g() }, p0 = STK.a.chips.prevData; BMF.data = Object.assign({}, B0, { date: pv }); spkRender(); o.b = g(); o.note = document.getElementById('spkOpts').textContent; STK.a.chips.prevData = null; spkRender(); o.c = g(); STK.a.chips.prevData = p0; BMF.data = B0; spkRender(); o.d = g();
    const K0 = TKR.now; TKR.now = null; spkRender(); o.e = T_g('竭盡訊號')[0][1]; TKR.nil = true; spkRender(); o.f = T_g('竭盡訊號')[0][1]; TKR.nil = false; TKR.now = K0; spkRender(); return o; }, PREV);
  check('傍晚投信先到、分點主力還是前一天的：主投買進用同一天的投信（那天占量不到 3% 的不列），那天的投信還沒讀到＝「…」；還沒有存過任何竭盡＝0 檔、不是一直「…」', q5.a === '9601,9603' && /主投買進、主投賣出要同一天，先照 12\/16 的主力和投信選/.test(q5.note) && q5.b !== null && !/9601/.test(q5.b) && q5.c === null && q5.d === q5.a && q5.e === null && q5.f === '', q5);
  const q6 = await B.page.evaluate(async () => { const o = {}, d0 = STK.a.chips, W0 = BND.now, note = () => document.getElementById('spkOpts').textContent, st = () => document.getElementById('spkStock').textContent; T_sel(['主投買進股']); o.chip = st(); o.n0 = note();
    BND.now = Object.assign({}, W0, { mk: '10:12:00' }); W0.rows.get(SPK.code).mk = true; spkRender(); o.n1 = note(); o.s1 = st(); BND.now = Object.assign({}, W0, { mk: '13:18:00', asOf: '13:32:00', session: false }); spkRender(); o.n2 = note(); o.s2 = st(); BND.now = Object.assign({}, W0, { mk: '13:33:00', asOf: '13:36:00', session: false }); spkRender(); o.n3 = note(); o.s3 = st(); W0.rows.get(SPK.code).mk = false; BND.now = W0; spkRender();
    await T_go('cd'); o.cd = T_on(); STK.a.chips = Object.assign({}, d0, { date: W0.date, dates: [W0.date].concat(d0.dates || []), prevData: null, prevState: '' }); o.eve = spkAsof(); BND.now = Object.assign({}, W0, { date: '2026-12-21' }); o.next = spkAsof(); STK.a.chips = d0; BND.now = W0; o.same = spkAsof().a; const M0 = BMF.data; BMF.data = Object.assign({}, M0, { date: '2026-12-16' }); spkRender(); o.bl = note(); BMF.data = M0; STK.a.chips = null; spkRender(); o.nul = [spkAsof().a, note()]; STK.a.chips = d0; SPK.asof = 'day'; spkRender(); return o; });
  check('盤中：圖上面那條寫籌碼是哪一天的；沒有逐筆的股票報價卡住時寫明只到幾點、那一檔也標那個時間', /籌碼 12\/17/.test(q6.chip) && !/報價只到/.test(q6.n0) && /沒有逐筆的股票，報價只到 10:12/.test(q6.n1) && /12\/18 10:12 盤中/.test(q6.s1), q6);
  check('13:30 以後收盤那一輪報價還沒到：照樣寫報價只到幾點，不標成收盤；到了就是收盤', /報價只到 13:18/.test(q6.n2) && /12\/18 13:18 盤中/.test(q6.s2) && !/報價只到/.test(q6.n3) && /12\/18 收盤/.test(q6.s3), [q6.n2, q6.s2, q6.n3, q6.s3]);
  check('盤中選「前一天 12/17」後網頁一直開著：傍晚籌碼換日、隔天開盤，看的都還是 12/17，不會自己跳走', q6.eve.a === 'prev' && q6.eve.T === '2026-12-17' && q6.next.a === 'prev' && q6.next.T === '2026-12-17' && q6.same === 'cd', { e: q6.eve, n: q6.next, s: q6.same });
  check('選「前一天」時：那天的分點主力還沒抓到＝寫明只到哪一天；籌碼一時讀不到＝讀取中，不會跳回當天', /老師分點主力只到 12\/16/.test(q6.bl) && !/：主力、/.test(q6.bl) && q6.nul[0] === 'prev' && /讀取中|讀不到/.test(q6.nul[1]), { a: q6.bl, b: q6.nul });
  const q3 = await C.page.evaluate(() => ({ g: SPK.P.conds.filter((o) => /勢股|竭盡/.test(o.g)).length, off: BND.off && TKR.off, sel: document.getElementById('spkSel').textContent })), q4 = await D.page.evaluate(() => ({ g: T_g('強勢股').concat(T_g('竭盡訊號')), l: document.getElementById('spkList').textContent.slice(0, 20) }));
  check('後端還沒有這兩個端點：整組不列；剛開機還在準備：顯示「…」不是 0 檔', q3.g === 0 && q3.off && q4.g.length === 11 && q4.g.every((x) => x[1] === null) && /還在讀/.test(q4.l), { q3, q4 });
  // ----- 2026-12-24 使用者：剛突破盤整區起漲的、剛起跌的（剛好顛倒）。位階那份多一欄 brk＝[方向, 前 20 天高低差%, 突破價, 季線%, 離半年高低點%]，沒有＝null -----
  const q9 = await A.page.evaluate(async () => { const o = {}, W0 = BND.now, g = (k) => (T_g(SPK.side === 's' ? '弱勢股' : '強勢股').find((x) => x[0] === k) || [k, '沒有這一條'])[1], el = () => document.getElementById('spkList'), wide = () => el().scrollWidth - el().clientWidth, foot = () => [...el().querySelectorAll('.spk-foot')].map((x) => x.textContent).join('|');
    const row = (code, brk, av, close) => [code, '測' + code, close || 102, 2, 3000, av || 2000, 1.5, 9, 5, 0.3, 1.1, 1, null, brk], F = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bwx', 'edge', 'ssr', 'brk'];
    const feed = (x) => bndParse(Object.assign({ status: 'ok', date: W0.date, live: false, session: false, asOf: null, fields: F, rows: [row('9501', [1, 20, 100, 0.01, -4.99]), row('9502', [1, 20.01, 100, 0.5, 1]), row('9503', [1, 12, 100, 0, 1]), row('9504', [1, 12, 100, 0.5, -5]), row('9505', [1, 12, 100, 0.5, 1], 499),
      row('9506', [-1, 20, 50, -0.01, 4.99], 0, 49), row('9507', [-1, 12, 50, 0, 1], 0, 49), row('9508', [-1, 12, 50, -0.5, 5], 0, 49), row('9509', null), row('9510', [1]), row('9511', [1, 12, 90, 0.5, 13.3], 500), row('9512', [1, 12, null, 0.5, 1]), row('9513', [-1, 10, 104, 0.5, -3]), row('9514', [1, 10, 48, -0.5, 3], 0, 49)] }, x));   // 9513、9514：方向跟季線相反（往上的季線、第一天跌破）
    o.old = [g('剛起漲'), T_g('強勢股').length];
    BND.now = feed(); T_sel(['剛起漲']); o.b = [T_g('強勢股')[0], T_g('強勢股').length]; o.th = T_th(); o.r = T_row('9501'); const ti = o.th.indexOf('突破價'), cell = (c) => document.querySelector('#spkList tr[data-spk-code="' + c + '"]').children[ti]; o.tip = cell('9501').title; o.ctip = SPK.P.by['剛起漲'].tip; o.w = wide(); o.foot = foot(); o.vis = document.querySelector('#spkList td.bx small').offsetWidth; o.pd = (() => { const a = BND.now; a.session = true; spkRender(); const x = [cell('9501').title, document.querySelector('#spkList th[data-spk-sort="bx"]').title]; a.session = false; spkRender(); return x; })();
    { const W1 = BND.now, big = (c) => { const x = W1.rows.get(c); x.price = 1235; x.brk.px = 1210; x.ssr = 72.4; }, A0 = STK.a.chips, cs = chipsViewOf(A0).stocks, B0 = BMF.data, keep = {}; ['9501', '9511'].forEach((c) => { big(c); keep[c] = [cs[c], B0.rows[c], TKR.now.rows.get(c)]; cs[c] = { name: '測試股票', close: 1235, changePct: -9.87, volume: 55555, foreign: -45678, trust: -12345, streak: { foreign: -11, trust: -12, mf: -11 }, mf: { net: -34567 } }; B0.rows[c] = Object.assign({}, B0.rows['9601'], { d1: -34567, st: -12 }); TKR.now.rows.set(c, Object.assign({}, TKR.now.rows.get('9601'), { n: 123, lots: 12345 })); }); const rc = document.querySelector('#spkPage .spk-rcol'), w0 = rc.style.width; o.fat = [];
      for (const pw of [700, 780, 860, 900, 980]){ rc.style.cssText += ';width:' + pw + 'px;flex:none;max-width:none;min-width:0'; for (const c of [['剛起漲'], ['剛起漲', '賣盤竭盡']]){ T_sel(c); o.fat.push([rc.clientWidth, c.length, T_list().length, colMiss() || !nameStick(), document.querySelector('#spkList td.bx small').offsetWidth > 0]); SPK.sortK = SPK.xsK = 'ti'; spkRender(); (o.ti = o.ti || []).push([rc.clientWidth, c.length, document.querySelector('#spkList th.on').textContent.replace(/[▲▼]/, ''), document.querySelector('#spkList th[data-spk-sort="ti"]').offsetWidth > 0]); SPK.sortK = SPK.xsK = ''; spkRender(); } }
      o.bcv = []; const P0 = SPK.P.by, fake = (n) => { P0[n] = { n, g: BM_GRP, tip: '', m: new Map([['9501', 1], ['9511', 1]]) }; }; SPK_CNT.b.forEach(fake); BCF.data = { date: BMF.data.date, late: 0, ix: { streak: 0, c1: 1 }, rows: { '9501': [-12, -1234], '9511': [11, 1234] } };   // 收集那一欄（2026-12-25）：位階那一套欄位裡，點了收集那幾條才有；數字很寬，右邊多窄都列
      for (const pw of [900, 1210, 1300]){ rc.style.cssText += ';width:' + pw + 'px;flex:none;max-width:none;min-width:0'; for (const c of [['剛起漲', '收集前20'], ['剛起漲', '賣盤竭盡', '收集前20']]){ T_sel(c); const h = document.querySelector('#spkList th.spk-bcv'); o.bcv.push([pw, h.offsetWidth > 0, colMiss() || !nameStick(), document.querySelector('#spkList td.spk-bcv').textContent, document.querySelector('#spkList th.on').textContent.replace(/[▲▼]/, '')]); } }
      T_sel(['剛起漲']); o.bcv0 = !document.querySelector('#spkList .spk-bcv'); SPK_CNT.b.forEach((n) => { delete P0[n]; }); BCF.data = null;
      { const rh0 = [rhState.data, rhState.at, rhState.err]; o.rv = []; rhState.data = { status: 'ok', latestYm: '2026-11', fields: ['code', 'name', 'ym', 'yoy', 'revScore', 'val5', 'y1', 'y2', 'y3', 'streak'], rows: [['9501', '測試股票', '2026-11', 1234.5, 5, 9, 1, 2, 1234.5, 9], ['9511', '測試股票', '2026-11', 1234.5, 5, 9, 1, 2, 1234.5, 9]] }; rhState.at = Date.now(); rhState.err = '';   // 年增% 那一欄（2026-12-25）：跟收集共用那一格
        for (const pw of [900, 1210, 1300]){ rc.style.cssText += ';width:' + pw + 'px;flex:none;max-width:none;min-width:0'; T_sel(['剛起漲', '年增≥20%']); const h = document.querySelector('#spkList th.spk-bcv'); o.rv.push([pw, !!h && h.offsetWidth > 0, colMiss() || !nameStick(), (document.querySelector('#spkList td.spk-bcv') || {}).textContent, document.querySelector('#spkList th.on').textContent.replace(/[▲▼]/, ''), h ? h.textContent.replace(/[▲▼]/, '') : '']); }
        T_sel(['剛起漲']); o.rv0 = !document.querySelector('#spkList .spk-bcv'); rhState.data = rh0[0]; rhState.at = rh0[1]; rhState.err = rh0[2]; }
      rc.removeAttribute('style'); if (w0) rc.style.width = w0; Object.keys(keep).forEach((c) => { if (keep[c][0]) cs[c] = keep[c][0]; else delete cs[c]; if (keep[c][1]) B0.rows[c] = keep[c][1]; else delete B0.rows[c]; if (keep[c][2]) TKR.now.rows.set(c, keep[c][2]); else TKR.now.rows.delete(c); }); BND.now = feed(); T_sel(['剛起漲']); }
    const hd = () => document.querySelector('#spkList th[data-spk-sort="bx"]'); hd().click(); o.s1 = [T_list().join(), hd().textContent]; hd().click(); o.s2 = [T_list().join(), hd().textContent];
    T_sel(['剛起漲', '賣盤竭盡']); T_sel(['主投買進股']); SPK.sortK = 'bx'; spkRender(); o.no = [T_th().includes('突破價'), document.querySelector('#spkList th.on').textContent]; SPK.sortK = ''; SPK.sortAsc = false;
    document.querySelector('[data-spk-side="s"]').click(); T_sel(['剛起跌']); o.s = T_g('弱勢股')[0]; o.sth = T_th(); o.sr = T_row('9506'); o.stip = document.querySelector('#spkList tr[data-spk-code="9506"]').children[o.sth.indexOf('跌破價')].title;
    BND.now = feed({ live: true, session: true, asOf: '10:32:05', date: '2026-12-18' }); spkRender(); o.sf = foot(); T_sel(['主投賣出股']); document.querySelector('[data-spk-side="b"]').click(); T_sel(['剛起漲']); o.lf = foot(); o.lth = T_th()[4]; T_sel(['布林多喇叭']); o.nf = foot();
    T_sel(['剛起漲']); BND.now = W0; spkRender(); o.gone = document.getElementById('spkSel').textContent; T_sel(['主投買進股']); return o; });
  check('剛起漲：前 20 天高低差剛好 20% 算、超過不算；季線走平不算；離半年高點 5% 不算；均量不到 500 張不算；資料壞的不算', JSON.stringify(q9.b) === JSON.stringify([['剛起漲', '9501,9511'], 9]), q9.b);
  check('剛起跌＝顛倒：季線要往下、離半年低點 5% 以內', JSON.stringify(q9.s) === JSON.stringify(['剛起跌', '9506']), q9.s);
  check('點了才多一欄突破價（空方是跌破價），旁邊寫離它幾 %、滑鼠停著看得到回測的停損價', q9.th.join('|') === '#|代號|名稱|策略|收盤|漲跌%|位階|月斜%|連次／連量|券資比|均量比|突破價|值(億)|主力(張)|主力5日|外資|投信|散戶|主力20日|5日占%' && q9.r[7] === '100.0+2.0%' && /高出 2\.0%/.test(q9.tip) && /跌回 97\.0（突破價下面 3%）或跌破月線/.test(q9.tip) && q9.sth[11] === '跌破價' && q9.sr[7] === '50.0-2.0%' && /低出 2\.0%/.test(q9.stip) && /漲回 51\.5（跌破價上面 3%）或站上月線/.test(q9.stip) && q9.vis > 0, { v: q9.vis, th: q9.th, r: q9.r, t: q9.tip, s: q9.sr, st: q9.stip, w: q9.w });
  check('突破價那一欄可以排序（照離突破價幾 %）；換成別的條件就沒有這一欄、排序回成交值', q9.s1.join('|') === '9511,9501|突破價▼' && q9.s2.join('|') === '9501,9511|突破價▲' && q9.no[0] === false && q9.no[1] === '值(億)▼', [q9.s1, q9.s2, q9.no]);
  check('數字很寬、右邊 700～980 寬、再加竭盡那一欄：基本欄位都在、股名固定在左邊，離突破價幾 % 看得到', q9.fat.length === 10 && q9.fat.every((x) => x[2] === 2 && !x[3] && x[4]), q9.fat);
  check('「收集」那一欄在位階這套欄位裡：點了收集那幾條才有；右邊多寬都列，基本欄位也都在', q9.bcv.length === 6 && q9.bcv0 && q9.bcv.every((x) => x[1] && (x[4] === '收集' || x[4] === '竭盡') && !x[2] && /1,234連[收派]1[12]/.test(x[3])), [q9.bcv, q9.bcv0]);
  check('「年增%」那一欄在位階這套欄位裡：點了營收那一組才有；右邊多寬都列，基本欄位也都在', q9.rv.length === 3 && q9.rv0 && q9.rv.every((x) => x[1] && x[4] === '年增%' && !x[2] && x[3] === '+1,235分5.0' && x[5] === '年增%'), [q9.rv, q9.rv0]);
  check('剛起漲的名單再窄，投信那一欄也在、照得到它排', q9.ti.length === 10 && q9.ti.every((x) => x[3] && x[2] === '投信'), q9.ti);
  check('滑鼠說明：盤中寫「現在」，收盤後（看前一天也是）寫「收盤」', /，收盤高出/.test(q9.tip) && /，現在高出/.test(q9.pd[0]) && /旁邊是現在離它/.test(q9.pd[1]), [q9.tip, q9.pd]);
  check('說明寫清楚四條規則和回測；盤中點這兩個條件，名單下面寫「收盤還在上面（下面）才算數」，收盤後、別的條件不寫', /前 20 天最高到最低差 20% 以內.*第一天站上.*季線往上.*離半年高點 5% 以內/.test(q9.ctip) && /回測：.*2024 年是賠的/.test(q9.ctip) && !/收盤還在/.test(q9.foot) && q9.lth === '現價' && /收盤還在突破價上面才算數/.test(q9.lf) && /收盤還在跌破價下面才算數/.test(q9.sf) && !/收盤還在/.test(q9.nf), { t: q9.ctip, f: [q9.foot, q9.lf, q9.sf, q9.nf] });
  const q10 = await C.page.evaluate(async () => { const F = spkFeed('/api/x', (j) => j, 1), g0 = spkFeedGet, asked = []; let nw = false; window.spkFeedGet = async (f, q) => { asked.push(q); return { got: { date: '2026-12-16', hasBrk: nw } }; }; const T = '2026-12-16'; await spkFeedPast(F, T); F.now = { hasBrk: false }; const a = spkFeedPast(F, T); nw = true; F.now = { hasBrk: true }; const b = spkFeedPast(F, T); F.tryAt[T] = Date.now() - 61e3; await spkFeedPast(F, T); const c = F.past[T].hasBrk; F.tryAt[T] = 1; const d = spkFeedPast(F, T); window.spkFeedGet = g0; return [a, b, c, d, asked.length]; });
  check('網頁開著時後端才更新：前一天那份（舊的、沒有這一欄）隔一分鐘再讀一次，讀到新的就不再讀', JSON.stringify(q10) === JSON.stringify([null, null, true, null, 2]), q10);
  check('後端還沒更新（沒有給這一欄）：不列這兩個條件，不寫成 0 檔；存著的條件標成沒有，不會一直讀取中', q9.old[0] === '沒有這一條' && q9.old[1] === 8 && /剛起漲/.test(q9.gone) && !/讀取中/.test(q9.gone), [q9.old, q9.gone]);
  // ----- 2026-12-25 使用者補的：回檔買、低接、高檔出貨、高拋、反彈短空、背離、月線下彎＋週轉率一組。每一條都試「剛好到門檻」和「差一點」（代號自編）-----
  const q12 = await A.page.evaluate(async () => { const o = { bad: [] }, W0 = BND.now, B0 = BMF.data, el = () => document.getElementById('spkList'), F = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'brk', 'oc', 'vol1', 'chg1'];
    const D = { close: 100, chg: 1, vol: 3000, av: 2000, vr: 1, pos: 5, pos1: 5, slope: 0.3, bw: 20, bwx: 1, edge: 0, ssr: null, brk: null, oc: 1, vol1: 3000, chg1: 1, d1: 0, d5: 0, d10: 0, sh: 100000, t: 0 };
    const CASE = [   // [條件, 哪一邊, 剛好到門檻的（可以好幾種）, 每一種都只差一點點的]
      ['飆股回檔買', 'b', [{ slope: 2, pos: 4, pos1: 0, chg: -4.9, vol: 500 }, { slope: 3, pos: 1, pos1: 6 }], [{ slope: 1.9 }, { pos: 5 }, { pos: 0 }, { pos1: -1 }, { chg: -5 }, { vol: 499 }]],
      ['多頭回檔買', 'b', [{ slope: 1, pos: 3, pos1: 0, chg: -4.9, vol: 500 }, { slope: 1.9, pos: 1, pos1: 5 }], [{ slope: 0.9 }, { slope: 2 }, { pos: 4 }, { pos: 0 }, { pos1: -1 }, { chg: -5 }, { vol: 499 }]],
      ['下軌低接買', 'b', [{ pos: -6, pos1: -6, slope: -0.5, bw: 15, vol: 500 }, { pos: -9, pos1: -9, slope: 0.4, bw: 30 }], [{ pos: -5 }, { slope: -0.6 }, { bw: 14.9 }, { bw: 20, bwx: 1.05 }, { bw: null }, { bwx: null }, { vol: 499 }]],
      ['主投賣出股', 's', [{ d1: -1, t: -165, d5: -200, d10: -200 }, { d1: -1, t: -28, vol: 500, d5: -200, d10: -200 }], [{ d1: 0 }, { t: -164 }, { t: null }, { d5: -199 }, { d10: -199 }, { vol: 499 }, { vol: 3001 }]],
      ['弱勢沿下軌', 's', [{ pos: -9, pos1: -7, bw: 40, slope: -0.6, chg: -0.1, d1: -15, vol: 500 }, { pos: -9.4, pos1: -6.6, bw: 39, slope: -2, chg: -9, d1: -900 }], [{ pos: -8.4, bw: 60 }, { pos1: -6.4 }, { bw: 39.9 }, { bw: null }, { slope: -0.5 }, { chg: 0 }, { d1: -14 }, { d1: 0 }, { vol: 499 }]],
      ['月線下彎空', 's', [{ pos1: 0, pos: -1, slope: -0.6, chg: -0.1, av: 500 }, { pos1: 3, pos: -0.2, slope: -1, chg: -3 }], [{ pos1: -0.2 }, { pos1: -1 }, { pos: 0 }, { pos: 0.2 }, { slope: -0.5 }, { chg: 0 }, { av: 499 }]],
      ['布林空喇叭', 's', [{ edge: 1, pos: -8, pos1: -3, chg: -5, bwx: 1.05, av: 500 }, { edge: 1, pos: -11, pos1: -9, chg: -8, bwx: 1.2, vol: 300 }], [{ edge: 0 }, { pos: -7 }, { chg: -4.9 }, { bwx: 1.04 }, { bwx: null }, { av: 499 }]],
      ['高檔出貨股', 's', [{ pos: 6, vol: 5000, d10: -800, chg: 0.1 }], [{ pos: 5 }, { vol: 4999 }, { d10: -799 }, { sh: null }, { chg: 0 }, { chg: -5 }]],
      ['上軌高拋賣', 's', [{ pos: 6, slope: 0.5, bw: 15, d10: -1, t: -1, vol: 500 }, { pos: 9, slope: -0.3, bw: 25, d10: -1, t: -1 }], [{ pos: 5 }, { slope: 0.6 }, { bw: 14.9 }, { bw: 20, bwx: 1.06 }, { d10: 0 }, { t: 0 }, { t: null }, { vol: 499 }]],
      ['反彈短空股', 's', [{ slope: -1, pos: -3, pos1: -1, chg: 2, av: 500 }, { slope: -2, pos: -1, pos1: -5, chg: -3 }, { slope: -1, pos: -1, pos1: 2, chg: 0 }], [{ slope: -0.9 }, { pos: -4 }, { pos: 0 }, { av: 499 }]],
      ['價籌背離空', 's', [{ chg: 3, slope: 0.1, pos: -4, pos1: -6, d1: -1, d5: -1000, av: 500 }, { chg: 9, slope: 2, pos: 9, pos1: 9, d1: -50, d5: -3000 }], [{ chg: 2.9 }, { slope: 0 }, { slope: -0.1 }, { d1: 0 }, { d5: -999 }, { av: 499 }]],
      ['資金關注焦點', 'b', [{ vol: 10000, vol1: 5000, oc: 2, chg1: 4.9 }], [{ vol: 9999, vol1: 4000 }, { vol1: 5001 }, { vol1: null }, { oc: 1.9 }, { chg1: 5 }, { sh: null }]],
      ['大量換手高危', 's', [{ vol: 15000, chg1: 8.5, oc: -0.1 }, { vol: 10000, chg1: 8.5, oc: 1.4 }, { vol: 10000, chg1: 5, chg: -9.5, oc: -9 }, { vol: 10000, chg1: 9.9, chg: -3, oc: -5 }], [{ vol: 9999 }, { oc: 1.5 }, { oc: null }, { chg1: 8.4 }, { chg1: 8.4, chg: -9.4, oc: -9 }, { chg1: 4.9, chg: -9.9, oc: -9 }, { sh: null }]]];
    let n = 9700; const rows = [], want = {}, all = [], keep = {}, B1 = Object.assign({}, B0, { rows: Object.assign({}, B0.rows) });
    const put = (x) => { const c = String(n++), v = Object.assign({}, D, x); rows.push(F.map((k) => (k === 'code' ? c : k === 'name' ? '測' + c : v[k]))); B1.rows[c] = Object.assign({}, B0.rows['9601'], { nm: '測' + c, d1: v.d1, d5: v.d5, d10: v.d10, v1: v.vol, v5: 10000, v10: 20000, av: v.av, sh: v.sh }); all.push([c, v]); return c; };
    CASE.forEach(([k, side, ok, no]) => { want[k] = { side, ok: ok.map(put), no: no.map((x) => [put(Object.assign({}, ok[0], x)), JSON.stringify(x)]) }; });
    const feed = (x, f) => bndParse(Object.assign({ status: 'ok', date: W0.date, live: false, session: false, asOf: null, fields: f || F, rows }, x));
    BND.now = feed(); BMF.data = B1; const got = {}, cs = chipsViewOf(STK.a.chips).stocks;   // 換了主力那份以後，籌碼那份會重新組一次：組好再放投信
    all.forEach(([c, v]) => { keep[c] = cs[c]; cs[c] = { name: '測' + c, close: v.close, changePct: v.chg, volume: v.vol, foreign: 0, trust: v.t, streak: {}, mf: {} }; });
    ['b', 's'].forEach((sd) => { document.querySelector('[data-spk-side="' + sd + '"]').click(); spkRender(); SPK.P.conds.forEach((c) => { if (c.m) got[sd + c.n] = new Set(c.m.keys()); }); });
    CASE.forEach(([k]) => { const w = want[k], m = got[w.side + k]; if (!m) return o.bad.push(k + ' 沒有這一條'); w.ok.forEach((c, i) => { if (!m.has(c)) o.bad.push(k + ' 少了第 ' + (i + 1) + ' 種'); }); w.no.forEach(([c, t]) => { if (m.has(c)) o.bad.push(k + ' 不該有 ' + t); }); });
    o.n = CASE.reduce((a, x) => a + x[2].length + x[3].length, 0); o.both = ['b', 's'].map((sd) => ['資金關注焦點', '大量換手高危'].map((k) => got[sd + k] && [...got[sd + k]].join()).join('|')); o.tips = Object.keys(want).filter((k) => !/。回測：/.test((SPK.P.by[k] || {}).tip || '')).filter((k) => want[k].side === 's');
    T_sel(['大量換手高危']); o.grp = T_gls().map((x) => x.t).filter((x) => /^(弱勢股|週轉率|竭盡訊號)$/.test(x)); o.th = T_th(); const hit = want['大量換手高危'].ok[0]; o.r = T_row(hit)[7]; o.vis = document.querySelector('#spkList tr[data-spk-code="' + hit + '"]').children[o.th.indexOf('週轉率')].querySelector('small').offsetWidth; o.tip = document.querySelector('#spkList tr[data-spk-code="' + hit + '"]').children[o.th.indexOf('週轉率')].title; o.fat = [];
    { const rc = document.querySelector('#spkPage .spk-rcol'), css = rc.getAttribute('style'), c = cs[hit], b = B1.rows[hit], w = BND.now.rows.get(hit); Object.assign(c, { foreign: -45678, trust: -12345, streak: { foreign: -11, trust: -12, mf: -11 } }); Object.assign(b, { d1: -34567, st: -12 }); w.price = 1235; w.pct = -9.87; w.ssr = 72.4; TKR.now.rows.set(hit, Object.assign({}, TKR.now.rows.get('9601'), { n: 123, lots: 12345 }));
      for (const pw of [700, 780, 900]){ rc.style.cssText = (css || '') + ';width:' + pw + 'px;flex:none;max-width:none;min-width:0'; for (const a of [['大量換手高危'], ['大量換手高危', '買盤竭盡']]){ T_sel(a); if (!T_row(hit)) T_sel([a[0]]); o.fat.push([pw, a.length, colMiss() || !nameStick()]); } }
      if (css === null) rc.removeAttribute('style'); else rc.setAttribute('style', css); TKR.now.rows.delete(hit); }
    T_sel(['大量換手高危']); document.querySelector('#spkList th[data-spk-sort="tr"]').click(); o.sort = document.querySelector('#spkList th.on').textContent; T_sel(['弱勢沿下軌']); o.no = [T_th().includes('週轉率')]; SPK.sortK = 'tr'; spkRender(); o.no.push(document.querySelector('#spkList th.on').textContent); SPK.sortK = ''; T_sel(['高檔出貨股']); o.no.push(T_th().includes('週轉率'));
    BND.now = feed({ live: true, session: true, asOf: '10:32:05' }); T_sel(['大量換手高危']); o.live = document.querySelector('#spkList tr[data-spk-code="' + hit + '"]').children[T_th().indexOf('週轉率')].title;
    BMF.data = null; spkRender(); o.nb = SPK.P.conds.filter((c) => c.g === '弱勢股' && c.m).map((c) => c.n).join(); BMF.data = B1;   // 分點主力讀不到
    BND.now = feed({}, F.slice(0, -3)); T_sel(['大量換手高危']); o.old = [SPK.P.conds.some((c) => c.g === '週轉率'), T_g('弱勢股').length, document.getElementById('spkSel').textContent];
    Object.keys(keep).forEach((c) => { if (keep[c]) cs[c] = keep[c]; else delete cs[c]; }); BND.now = W0; BMF.data = B0; T_sel(['主投賣出股']); document.querySelector('[data-spk-side="b"]').click(); T_sel(['主投買進股']); return o; });
  check('新的十三條：剛好到門檻的都有、每一條只差一點點的都不算', q12.n > 85 && !q12.bad.length, [q12.n, q12.bad]);
  check('週轉率一組：多方、空方都有、名單一樣；說明都有回測', q12.both[0] === q12.both[1] && q12.both[0].split('|').every(Boolean) && q12.grp.slice().sort().join() === ['弱勢股', '週轉率', '竭盡訊號'].sort().join() && !q12.tips.length, [q12.both, q12.grp, q12.tips]);
  check('點週轉率那組（或高檔出貨股）才多一欄週轉率，旁邊是量幾倍，滑鼠停著看得到前一天漲跌、紅K黑K（盤中寫現價）；可以排序', q12.th.includes('週轉率') && q12.r === '15.0%量5.0倍' && q12.vis > 0 && /前一天漲跌 \+8\.5%；當天黑K（收盤比開盤 -0\.1%）/.test(q12.tip) && /現價比開盤/.test(q12.live) && q12.sort === '週轉率▼' && q12.no[0] === false && q12.no[1] === '值(億)▼' && q12.no[2] === true, q12);
  check('週轉率那一欄：右邊 700／780／900 寬、數字很寬：基本欄位都在，放不下就左右捲、股名固定在左邊', q12.fat.length === 6 && q12.fat.every((x) => !x[2]), q12.fat);
  check('分點主力那份讀不到：不用它的條件照樣有名單（只看位階的那幾條），要用的才等', q12.nb === '剛起跌,月線下彎空,布林空喇叭,反彈短空股', q12.nb);
  check('後端還沒更新：週轉率那組整組不列，弱勢股那九條照舊', q12.old[0] === false && q12.old[1] === 9 && !/讀取中/.test(q12.old[2]), q12.old);
  // ----- 2026-12-24 再優化：資料到了就換、首頁停著不畫、換股票時不會看錯、還沒有資料不寫 0 檔 -----
  const q7 = await A.page.evaluate(async (pv) => { const o = {}, zz = (ms) => new Promise((r) => setTimeout(r, ms)), th = () => [...document.querySelectorAll('#spkList th')].map((x) => x.textContent), st = () => document.getElementById('spkStock').textContent;
    T_sel(['主投買進股']); o.on0 = document.querySelector('#spkList th.on').textContent; o.st0 = st(); document.querySelector('#spkList th[data-spk-sort="val"]').click(); o.on1 = document.querySelector('#spkList th.on').textContent; document.querySelector('#spkList th[data-spk-sort="slope"]').click(); o.on2 = document.querySelector('#spkList th.on').textContent;
    const B0 = BMF.data; BMF.data = Object.assign({}, B0, { date: pv }); SPK.sortK = ''; spkRender(); o.th = th(); o.st = st(); o.w = colMiss() || !nameStick();
    const C0 = STK.a.chips, ps = C0.prevState, co = () => { const c = SPK.P.conds.find((x) => x.n === STK_CO.b); return c.m ? c.m.size : null; }; o.co0 = co(); C0.prevState = 'busy'; spkRender(); o.co1 = co(); C0.prevState = 'err'; spkRender(); o.co2 = co(); C0.prevState = ps; BMF.data = B0; spkRender();
    const K0 = TKR.now; TKR.now = null; TKR.nil = true; T_sel(['賣盤竭盡']); o.no = [T_el('賣盤竭盡').querySelector('b').textContent, document.getElementById('spkSel').textContent, document.getElementById('spkList').textContent]; T_sel(['主投買進股']); o.run = document.querySelector('#spkList tr.spk-r td[title*="連次"]'); o.run = o.run ? o.run.title : ''; TKR.nil = false; TKR.now = K0;
    T_sel(['賣盤竭盡（10分內）', '主投賣出股x']); SPK.sel.b = ['主投買沿上', '布林多喇叭']; spkRender(); o.two = document.getElementById('spkList').textContent; const P0 = spkBuild; window.spkBuild = (sd) => { const P = P0(sd); P.by['布林多喇叭'].m.clear(); return P; }; T_sel(['布林多喇叭']); o.one = document.getElementById('spkList').textContent; window.spkBuild = P0;
    // 首頁停著：60 秒內不重畫；資料到了 0.25 秒左右換一次畫面，好幾份併成一次
    const at = renderLastAt; render(); render(); o.idle = renderLastAt === at; let n = 0; const R0 = spkRender; window.spkRender = () => { if (!/spkTick/.test(new Error().stack)) n += 1; };
    // 前面的步驟還在路上的資料回來也會換一次畫面，會被算進去：先等到 0.7 秒沒有人換，再數；最多試 6 次（真的沒併的話每次都是 5）
    o.tries = []; for (let t = 0; t < 6 && o.soon !== 1; t++){ for (let k = 0; k < 12; k++){ n = 0; await zz(700); if (!n && !SPK.soonT) break; } n = 0; for (let i = 0; i < 5; i++) spkSoon(); await zz(600); o.soon = n; o.tries.push(n); } window.spkRender = R0; STK.a.botPend = true; STK.a.botAt = Date.now(); spkSoon(true); await zz(300); const early = STK.a.botAt !== 0; await zz(900); o.bot = early; T_sel(['主投買進股']);
    // 80：一次最多問 6 天、還在讀就是「…」；「讀取股期報價中」也是還在讀
    const F0 = botFetchCache, asked = []; window.botFetchCache = (k, u) => { if (k === 'dt') return { status: 'ok', dates: Array.from({ length: 20 }, (_, i) => '2026-11-' + String(30 - i).padStart(2, '0')), day: { date: '2026-11-30', rows: [] } }; if (k === 'dtDays') return { status: 'error' }; if (/^dt[|]/.test(k)){ asked.push(k); return null; } return F0(k, u, 1); }; const L0 = lastData; lastData = { quoteDate: '2026-12-17', groups: [] }; o.m80 = [dtModel80().wait, asked.length]; lastData = L0; window.botFetchCache = F0;
    const W0 = botAnswerRaw; window.botAnswerRaw = () => '<div>讀取股期報價中…</div>'; o.p75 = stkBotParse('75'); window.botAnswerRaw = () => '<div>沒有</div>'; o.p75b = stkBotParse('75') instanceof Map; window.botAnswerRaw = W0; return o; }, PREV);
  check('名單照哪一欄排看得出來：沒點過就標在「值(億)▼」，再點一下反過來', q7.on0 === '值(億)▼' && q7.on1 === '值(億)▲' && q7.on2 === '月斜%▼', [q7.on0, q7.on1, q7.on2]);
  check('分點主力和投信不同天：欄名、圖上面那條都寫日期，基本欄位都在；同一天的照舊', ['主力 12/16', '投信 12/17', '外資 12/17'].every((x) => q7.th.includes(x) && q7.st.includes(x)) && /主力 [+]/.test(q7.st0) && !q7.w, { th: q7.th, st: q7.st, st0: q7.st0, w: q7.w });
  check('主力＋投信同時買：那天的投信正在讀＝「…」，不先用別的算法頂替；讀失敗才退回去', q7.co0 !== null && q7.co1 === null && q7.co2 !== null, [q7.co0, q7.co1, q7.co2]);
  check('竭盡還沒有資料：寫「—」和原因，不寫 0 檔；連次／連量的說明也是', q7.no[0] === '—' && /還沒有資料/.test(q7.no[1]) && !/→\s*0 檔/.test(q7.no[1]) && /賣盤竭盡.*還沒有資料.*開盤/.test(q7.no[2]) && /還沒有資料/.test(q7.run), { no: q7.no, run: q7.run });
  check('0 檔時的說法：只點一個寫「沒有符合」；點好幾個才叫你拿掉一個', /沒有符合「布林多喇叭」/.test(q7.one) && /拿掉一個條件/.test(q7.two), [q7.one, q7.two]);
  check('首頁在選股頁後面時不重畫；資料到了約 0.25 秒就換，好幾份併成一次；機器人名單隔 0.7 秒以上才重算', q7.idle && q7.soon === 1 && q7.bot, [q7.idle, q7.tries, q7.bot]);
  check('隔日沖黑龍(80)：一次同時問 6 天、沒讀完是讀取中；「讀取股期報價中」不當成 0 檔', q7.m80[0] === '讀取中…' && q7.m80[1] === 6 && q7.p75 === null && q7.p75b, [q7.m80, q7.p75, q7.p75b]);
  // 換股票：K 棒還沒到，上一檔的圖、開高低收要淡掉；提醒不會記到新的這一檔
  let slowGo = null; await A.ctx.route('**/api/bars1d/**', async (r) => { if (slowGo) await slowGo.p; return r.fallback(); });
  await A.page.evaluate(() => T_sel([SPK.P.conds.find((x) => x.m && x.m.size >= 3).n])); const c0 = await A.page.evaluate(() => SPK.rows.map((r) => r.code).slice(SPK.rows.findIndex((r) => r.code === '9601') === 1 ? 1 : 0));   // 下一檔要是圖還沒載過的（9601 一開頁就載過了）
  await A.page.evaluate((c) => spkPick(c, false), c0[0]); await frOn(A.page, c0[0]); const mk = () => { const g = {}; g.p = new Promise((r) => { g.go = r; }); return g; };
  slowGo = mk(); const seen = () => A.page.evaluate(() => { const f = document.getElementById('spkFrame'), w = f.contentWindow, d = w.document, op = (q) => w.getComputedStyle(d.querySelector(q)).opacity; return { code: w.eval('currentChart.code'), bars: w.eval('currentChart.barsCode'), wait: d.body.classList.contains('chart-wait'), k: op('.price-wrap'), i: op('#chartInfoBar'), head: d.getElementById('cmCode').textContent, out: f.parentElement.classList.contains('wait'), sel: SPK.code, asked: f._spkCode }; });
  const until = async (f) => { let x = null; for (let i = 0; i < 40; i++){ x = await seen(); if (f(x)) break; await A.page.waitForTimeout(100); } return x; };   // 機器忙的時候畫面慢一點才變
  await A.page.evaluate(() => spkStep(1)); const w1 = await until((x) => x.wait && +x.k < 0.2 && +x.i < 0.2);
  const w2 = await A.page.evaluate(() => { const w = document.getElementById('spkFrame').contentWindow; return w.eval('(() => { const day = Date.parse(twTodayStr() + "T01:00:00Z"), b0 = currentChart.bars, W0 = mrlWatch, L0 = mrlLite, M = { state: ["x", "y"] }, k = { C: [1, 2], H: [1, 2], L: [1, 2] }; localStorage.removeItem(MRL_CROSS_KEY); currentChart.bars = [{ ts: day - 6e4 }, { ts: day }]; mrlWatch = () => ({ ev: [null, { lvl: 9, kind: "u", dir: 1 }] }); mrlLite = () => false; const a = mrlCrossToday(M, k), s = localStorage.getItem(MRL_CROSS_KEY), c = currentChart.barsCode; currentChart.barsCode = currentChart.code; const b = mrlCrossToday(M, k); currentChart.barsCode = c; localStorage.removeItem(MRL_CROSS_KEY); currentChart.bars = b0; mrlWatch = W0; mrlLite = L0; return [a, s, !!b]; })()'); });
  slowGo.go(); slowGo = null; await frOn(A.page, c0[1]); const w3 = await until((x) => !x.wait && +x.k === 1 && +x.i === 1);
  check('按一下 ↓：圖馬上去換；K 棒還沒到時上一檔的圖和開高低收淡掉，到了就恢復', w1.code === c0[1] && w1.bars === c0[0] && w1.wait && +w1.k < 0.2 && +w1.i < 0.2 && !w3.wait && w3.bars === c0[1] && +w3.k === 1 && +w3.i === 1, { w1, w3 });
  check('換股票那一瞬間：突破關鍵點的提醒不會用上一檔的 K 棒算、也不會記到新的這一檔', w2[0] === null && w2[1] === null && w2[2] === true, w2);
  // 不靠固定的等待毫秒數（機器忙的時候會拖長、變成真的停下來了）：第一下換好馬上按第二下，量第二張圖隔多久才載；兩下隔太久就重來
  const w4 = await A.page.evaluate(async () => { const f = document.getElementById('spkFrame'), zz = (ms) => new Promise((r) => setTimeout(r, ms)), till = async (c) => { for (let i = 0; i < 300 && f._spkCode !== c; i++) await zz(5); return f._spkCode === c; };
    for (let k = 0; k < 8; k++){ SPK.keyAt = 0; spkPick(SPK.rows[0].code, false); await till(SPK.rows[0].code); await zz(350); const t0 = Date.now(), o = []; spkStep(1); o.push(await till(SPK.rows[1].code)); const t1 = Date.now(); if (t1 - t0 > 250) continue; const R0 = spkRender; let hit = 0; window.spkRender = () => { hit += 1; return R0(); };   // 例行更新剛好插進來（它會直接把圖載好）：這次不算，重來
      spkStep(1); o.push(f._spkCode === SPK.rows[1].code && SPK.code === SPK.rows[2].code && f.parentElement.classList.contains('wait')); const ok = await till(SPK.rows[2].code); window.spkRender = R0; if (hit) continue; o.push(ok && Date.now() - t1 >= 290 && !f.parentElement.classList.contains('wait')); return o; }
    return [false, '八次都量不到']; });
  check('按著 ↓ 連續換：停下來才去載圖（這段時間圖先淡掉）', w4.length === 3 && w4.every(Boolean), w4);
  // 80：三十天裡有一天讀失敗，不能整份卡一小時；888 的觀察名單每 5 分鐘重讀，讀幾十次以後不能把自己刪掉
  const w6 = await A.page.evaluate(async () => {
    const o = {}, F0 = botFetchCache, Q0 = dtOpenQuotes, L0 = lastData, f0 = window.fetch, days = Array.from({ length: 20 }, (_, i) => '2026-11-' + String(30 - i).padStart(2, '0')), rows = [{ code: '9601', name: '甲一' }], one = []; let pack = null;
    const run = (bad) => { botState.cache['dt|' + bad] = { at: Date.now() - 61e3, data: { status: 'error', day: null } };
      window.botFetchCache = (k, u, t) => (k === 'dtDays' ? pack || { status: 'error' } : k === 'dt' ? { status: 'ok', dates: days, day: { date: days[0], rows } } : /^dt[|]/.test(k) ? one.push(k) && (k === 'dt|' + bad ? botState.cache[k].data : { status: 'ok', day: { date: k.slice(3), rows } }) : F0(k, u, t));
      const r = dtModel80(); return { r: r.wait || r.rows.map((x) => x.code + x.n).join(), again: !botState.cache['dt|' + bad] }; };
    try { lastData = { quoteDate: '2026-12-17', groups: [] }; window.dtOpenQuotes = () => ({ map: new Map([['9601', { price: 9, open: 10, changePercent: -1 }]]) }); o.old = run('2026-11-15'); o.near = run('2026-11-29');
      pack = { status: 'ok', days: Object.fromEntries(days.map((d) => [d, d === '2026-11-20' ? null : { date: d, rows }])) }; one.length = 0; o.all = run('2026-11-01').r; o.one = one.join(); }
    finally { lastData = L0; window.botFetchCache = F0; window.dtOpenQuotes = Q0; }
    const q = pkQuery('today'), c0 = pkState.cache[q], a0 = pkState.at[q], r0 = pkState.order; pkState.order = [];
    window.fetch = (u, x) => (/\/api\/picker/.test(String(u)) ? Promise.resolve(new Response(JSON.stringify({ status: 'ok' }))) : f0(u, x));
    try { for (let i = 0; i < 30; i++){ pkState.at[q] = 0; delete pkState.loading[q]; delete pkState.errors[q]; await pkEnsure('today'); } o.pk = [!!pkState.cache[q], pkState.order.length]; }
    finally { window.fetch = f0; pkState.order = r0; if (c0){ pkState.cache[q] = c0; pkState.at[q] = a0; } else { delete pkState.cache[q]; delete pkState.at[q]; } }
    return o; });
  check('隔日沖黑龍(80)：很早以前的一天讀失敗，名單照出、那天等一下再讀；最近兩天讀失敗才等', w6.old.r === '960117' && w6.old.again && /11\/29.*讀取中/.test(w6.near.r) && w6.near.again, w6);
  check('隔日沖黑龍(80)：31 天一次拿，只有少的那一天才另外問', w6.all === '960118' && w6.one === 'dt|2026-11-20', [w6.all, w6.one]);
  const w10 = await A.page.evaluate(() => { const W0 = spkHot2Wait, B0 = botAnswerRaw, h0 = hot2Cache.at, at = [], T = Date.now(); window.botAnswerRaw = () => { at.push(hot2Cache.at); return ''; };
    SPK.hot2W = undefined; hot2Cache.at = T; window.spkHot2Wait = () => true; const a = stkBotParse('888'); window.spkHot2Wait = () => false; stkBotParse('888'); hot2Cache.at = T; stkBotParse('888');
    window.spkHot2Wait = W0; window.botAnswerRaw = B0; hot2Cache.at = h0; return [a, at[0], at[1] === T]; });
  check('強中強(888)：四份名單剛到齊就重算，不拿還差一份時暫存的（以前有時先出 5 檔、30 秒後才變 28 檔）', w10[0] === null && w10[1] === 0 && w10[2], w10);
  const w11 = await A.page.evaluate(() => { const F0 = botFetchCache, B0 = botAnswerRaw, h0 = hotBearCache.at, T = Date.now(), at = []; let k12 = null; window.botFetchCache = (k, u, t) => (k === 'kill12' ? k12 : F0(k, u, t)); window.botAnswerRaw = () => { at.push(hotBearCache.at); return ''; };
    SPK.bearW = undefined; hotBearCache.at = T; const w = [stkBotParse('999'), stkBotParse('777')]; k12 = { status: 'error' }; const d = [stkBotParse('999'), stkBotParse('777')]; hotBearCache.at = T; stkBotParse('999');
    window.botFetchCache = F0; window.botAnswerRaw = B0; hotBearCache.at = h0; return { w, d: d.map((x) => x instanceof Map), a: [at[0], at[at.length - 1] === T] }; });
  check('每日功課(777)、空中空(999)：12空 那份還沒到是「…」、不先出一半；到了就重算；讀失敗不會一直等', w11.w.every((x) => x === null) && w11.d.every(Boolean) && w11.a[0] === 0 && w11.a[1], w11);
  check('觀察名單重讀 30 次：還在（以前記滿 24 筆會刪掉自己，強中強就一直「…」）', w6.pk[0] && w6.pk[1] === 1, w6.pk);
  // 法人已經是新的一天、分點主力還是前一天，連買天數又設成「算到當天」：那天的投信要自己去讀，不能一直「…」；往日沒存連次連量的說明不能叫人等開盤
  const w5 = await A.page.evaluate(async () => {
    const zz = (ms) => new Promise((r) => setTimeout(r, ms)), c0 = STK.a.chips, a0 = CHIP_ASOF, at0 = STK.a.at, d0 = SPK.day, N = Object.assign({}, c0, { date: '2026-12-18', dates: ['2026-12-18', ...c0.dates], institutionalDates: ['2026-12-18', ...c0.institutionalDates] });
    ['prevState', 'prevData', 'prevJob', 'prevTry'].forEach((k) => delete N[k]);
    CHIP_ASOF = 'day'; STK.a.chips = N; STK.a.at = Date.now(); const o = { b: BMF.data.date, w0: stkCoWait() };
    spkDayKick(true); for (let i = 0; i < 40 && stkCoWait(); i++) await zz(100);
    Object.assign(o, { w1: stkCoWait(), st: N.prevState });
    SPK.day = { prev: true, kNo: true }; o.t1 = spkRunTd(null); SPK.day = { prev: false, kNo: true }; o.t2 = spkRunTd(null);
    SPK.day = d0; CHIP_ASOF = a0; STK.a.chips = c0; STK.a.at = at0; spkRender(); return o; });
  check('法人已經新的一天、分點主力還是前一天、連買天數算到當天：會自己去讀那天的投信，不會一直「…」', w5.b === DATE && w5.w0 && !w5.w1 && w5.st === 'ok', w5);
  check('往日沒存連次連量：寫「那一天沒有存」，不叫人等開盤', /那一天沒有存/.test(w5.t1) && /要等開盤/.test(w5.t2), [w5.t1, w5.t2]);
  // 提醒視窗在選股頁放左下 K 線圖那一欄、不蓋名單，位置跟首頁分開記；換一邊、換條件後名單回到選到的那一檔
  const EV = (n, t) => Array.from({ length: n }, (_, i) => ({ key: '94' + String(10 + i) + '|M5|' + t, ts: Date.parse('2026-12-17T05:00:00Z') + t * 1000 + i, code: '94' + String(10 + i), name: '測試' + i, kind: 'LE', price: 50, ref: 49, src: '5 分K' }));
  const BX = () => { const b = document.getElementById('mrlSigBox'), r = b.getBoundingClientRect(), l = document.getElementById('spkList').getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), min: b.classList.contains('is-min'), clear: r.right <= l.left + 1 && r.left >= 0, inside: r.bottom <= innerHeight + 1 && r.top >= 0 && b.querySelector('.pk-alert-close').getBoundingClientRect().right <= r.right, home: localStorage.getItem('mrlSigPos'), pick: localStorage.getItem('mrlSigPosPick') }; };
  const ntf = async (n, t) => { await C.page.evaluate((e) => mrlSigNotify(e), EV(n, t)); await C.page.waitForTimeout(250); return C.page.evaluate(BX); };
  await C.page.addStyleTag({ content: '#mrlSigBox.pk-alert{display:block !important}' });   // 上面把提醒視窗都藏起來了，這裡要量它
  const w7 = [];
  for (const [w, h] of [[1366, 768], [1600, 950], [1920, 1080]]){ await C.page.setViewportSize({ width: w, height: h }); w7.push(await ntf(2, w), await ntf(40, w + 1)); await C.page.evaluate(() => document.querySelector('#mrlSigBox .pk-alert-close').click()); await C.page.evaluate(() => { localStorage.removeItem('mrlSigPosPick'); }); }
  check('提醒視窗在選股頁不蓋名單、不超出畫面（1366、1600、1920；2 筆、40 筆）', w7.every((x) => x.w > 300 && x.clear && x.inside && !x.home), w7);
  await C.page.setViewportSize({ width: 1600, height: 950 }); await ntf(3, 5000);
  const hd = await C.page.evaluate(() => { const r = document.querySelector('#mrlSigBox .pk-alert-head').getBoundingClientRect(); return [r.left + 60, r.top + 8]; });
  await C.page.mouse.move(hd[0], hd[1]); await C.page.mouse.down(); await C.page.mouse.move(hd[0] - 30, hd[1] - 200, { steps: 4 }); await C.page.mouse.up(); await C.page.click('#mrlSigBox .pk-alert-min'); await C.page.waitForTimeout(150);
  const w8 = { pick: await C.page.evaluate(BX) }; await C.page.evaluate(() => spkClose()); await C.page.waitForTimeout(300); w8.home = await C.page.evaluate(BX); await C.page.evaluate(() => spkOpen()); await C.page.waitForTimeout(300); w8.again = await C.page.evaluate(BX);
  check('提醒視窗在選股頁拖過、縮小：首頁的位置、大小不變；回選股頁還在拖過的地方', w8.pick.min && w8.pick.pick && !w8.pick.home && !w8.home.min && w8.home.l === Math.round(1600 * 0.24) && w8.again.min && w8.again.l === w8.pick.l && w8.again.t === w8.pick.t, w8);
  await A.page.setViewportSize({ width: 1600, height: 520 });
  const w9 = await A.page.evaluate(async () => { const zz = () => new Promise((r) => setTimeout(r, 200)), L = document.getElementById('spkList'), vis = () => { const t = L.querySelector('tr.on'), a = t && t.getBoundingClientRect(), b = L.getBoundingClientRect(); return !!t && a.top >= b.top - 1 && a.bottom <= b.bottom + 1; };
    T_sel(['主力連買3天']); await zz(); L.scrollTop = 9999; const o = { s0: L.scrollTop }; spkRender(); await zz(); o.keep = L.scrollTop === o.s0; document.querySelector('[data-spk-side="s"]').click(); T_sel(['主力連賣3天']); await zz(); o.v = vis(); o.s1 = L.scrollTop; document.querySelector('[data-spk-side="b"]').click(); T_sel(['主投買進股']); await zz(); return o; });
  await A.page.setViewportSize({ width: 1600, height: 950 });
  check('換多空、換條件：名單回到選到的那一檔；只是背景重畫就停在原本捲到的地方', w9.s0 > 0 && w9.keep && w9.v, w9);
  if (SHOTS){ await B.page.evaluate(() => T_sel(['賣盤竭盡'])); await B.page.screenshot({ path: SHOTS + '/pick_live.png' }); await A.page.evaluate(() => T_sel(['主投買進股'])); await A.page.screenshot({ path: SHOTS + '/pick_strong.png' }); }
  await Promise.all([A, B, C, D].map((x) => x.ctx.close()));
  } catch (e){ check('強勢股、竭盡這一段跑得完', false, String(e).slice(0, 300)); }
  }

  check('整個過程沒有網頁錯誤', errs.length === 0, errs.slice(0, 4));
  await browser.close();
  const bad = results.filter((x) => !x).length;
  console.log('\n' + (bad ? bad + ' 項沒過' : '全部通過') + '（共 ' + results.length + ' 項）');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
