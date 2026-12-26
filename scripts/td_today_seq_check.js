// 今天的時間序列（tdTodaySeq）接法檢查（2026-12-21）。
// 機器人 32／123／194／777／999／193 跟每日功課「功課廣播」的時間、跑／回都從這份序列算：每 5 分鐘的紀錄＋最新那份報價。
// 以前只有「報價日＝今天、不是休市暫留」才接最新那份：週末／假日（heldClose）、過了午夜報價日不是今天時完全不接，
// 收盤撮合才進榜的在 194／777 寫 --:--、那一族沒有「最新」排到最下面，32／123 停在 13:30 撮合前那份（13:30 那格是撮合前記的），
// 跟當天收盤後看到的不一樣。改成跟當天收盤後一樣：收盤那份取代 13:30 那份；平日開盤前／平日休市（bladeRolled，名單基準挪一天）照舊不接。
// 這裡把 client_body.html 的 tdTodaySeq／tdFirstAt／tdBroadcast／tdRecSnap／bladeRolled 等抽出來，用編的代號（91xx～97xx）跑：不碰網頁、不需要瀏覽器。
// 跑法：node scripts/td_today_seq_check.js
'use strict';
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'build', 'client_body.html'), 'utf8');
const grab = (re, name) => { const m = re.exec(src); if (!m){ console.log('FAIL  找不到 ' + name); process.exit(1); } return m[0]; };
const parts = [
  grab(/function tdTodaySeq\(m\)\{[\s\S]*?\n\}\n/, 'tdTodaySeq'),
  grab(/function tdFirstAt\(seq\)\{[\s\S]*?\n\}\n/, 'tdFirstAt'),
  grab(/function tdBroadcast\(seq, kind\)\{[\s\S]*?\n\}\n/, 'tdBroadcast'),
  grab(/function tdRecSnap\(rec, date, slot\)\{[\s\S]*?\n\}\n/, 'tdRecSnap'),
  grab(/function bladeRolled\(\)\{[\s\S]*?\n\}\n/, 'bladeRolled'),
  grab(/const tdRecRulesOk = [^\n]*\n/, 'tdRecRulesOk'),
];

const results = [];
function check(name, ok, detail){
  results.push(ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail)));
}

// env：lastData、今天日期、紀錄、最新那份；回傳 { seq, first, bc, b12 }
function run(env){
  const S = { lastData: env.lastData, bladeTrack: env.bladeTrack || { data: env.rec || null, at: 1, loading: false }, refreshed: 0 };
  const make = new Function('S', 'liveObj', 'today', [
    'let lastData = S.lastData; const bladeTrack = S.bladeTrack;',
    'const TD_RULES_VER = 1, BLADE_HARVEST_PCT = 5; const blade32Group = (n) => n !== "G99";',
    'const twTodayStr = () => today; const bladeSeenMap = () => ({}); const k12SeenMap = () => ({});',
    'const bladeTrackRefresh = () => { S.refreshed++; };',
    'const tdLiveSnap = () => liveObj;',
    parts.join('\n'),
    'return { tdTodaySeq, tdFirstAt, tdBroadcast };',
  ].join('\n'));
  const f = make(S, env.live, env.today);
  const seq = f.tdTodaySeq({});
  return { seq, S, first: seq ? f.tdFirstAt(seq) : null, bc: seq ? new Map(f.tdBroadcast(seq, 'blade').map((x) => [x.code, x])) : null, b12: seq ? new Map(f.tdBroadcast(seq, 'k12').map((x) => [x.code, x])) : null };
}
const row = (code, g) => ({ code, name: '', g: g || 'G91', gr: g === 'G92' ? 45 : 40, pct: -3 });
const recOf = (date, slots) => { const o = { status: 'ok', date, slots: {} }; Object.entries(slots).forEach(([sl, v]) => { o.slots[sl] = { rows: v.rows.map((c) => row(c, c >= '9200' ? 'G92' : 'G91')), k12: (v.k12 || []).map((c) => row(c)), total: 67, quoteTime: v.qt || sl + ':00' }; }); return o; };
const liveOf = (date, slot, codes, k12, extra) => Object.assign({ live: true, date, slot, total: 67, rows: codes.map((c) => row(c, c >= '9200' ? 'G92' : 'G91')), k12: (k12 || []).map((c) => row(c)), k12Tracked: true, k12Loaded: true, big: {}, nq: new Set(), k12Meta: { status: 'ok', tradeDate: date } }, extra || {});
// 12/18（週五）的紀錄：13:15～13:30，13:30 那格是撮合前記的（報價 13:24:27）
const base = { '13:15': { rows: ['9101', '9102', '9105'], k12: ['9701'] }, '13:20': { rows: ['9101', '9102', '9104'], k12: ['9701'] }, '13:25': { rows: ['9101', '9102', '9103', '9104'], k12: ['9701'] }, '13:30': { rows: ['9101', '9102', '9103'], k12: ['9701'], qt: '13:24:27' } };
const held = (today) => ({ quoteDate: '2026-12-18', quoteTime: '13:30:00', heldClose: { session: '2026-12-18', today } });
// 收盤那份：9201 撮合才進榜、9103 撮合跑掉、9104 撮合前那格沒有（又回來）、9105 早上跑掉收盤又回來
const closeLive = () => liveOf('2026-12-18', '13:30', ['9101', '9102', '9104', '9105', '9201'], ['9701', '9702']);

// T1 週六（休市暫留）：收盤那份取代 13:30 那份，撮合才進榜的有時間
let r = run({ today: '2026-12-19', lastData: held('2026-12-19'), rec: recOf('2026-12-18', base), live: closeLive() });
check('週六：13:30 那份換成收盤那份（不是多接一份）', r.seq.length === 4 && r.seq[3][0] === '13:30' && r.seq[3][1].live === true, r.seq.map((e) => [e[0], e[1].live]));
check('週六：撮合才進榜的 9201 時間＝13:30（194／777 不再寫 --:--）', r.first.get('9201') === '13:30', r.first.get('9201'));
// T2 週日：12空 撮合才進榜的也有時間
r = run({ today: '2026-12-20', lastData: held('2026-12-20'), rec: recOf('2026-12-18', base), live: closeLive() });
check('週日：12空 撮合才進榜的 9702 時間＝13:30（194之二 不寫 --:--）', r.first.get('k12:9702') === '13:30', r.first.get('k12:9702'));
// T3 撮合真的跑掉的：跑 13:30
check('週末：撮合跑掉的 9103 標「跑 13:30」（跟當天收盤後一樣）', r.bc.get('9103') && r.bc.get('9103').inNow === false && r.bc.get('9103').out === '13:30', r.bc.get('9103'));
// T4 11/19 那種：撮合前那格剛好沒有、收盤還在 → 不能記成跑
const x4 = r.bc.get('9104');
check('週末：撮合前 13:30 那格沒有、收盤還在的 9104 照樣在榜、沒有跑／回', x4 && x4.inNow === true && x4.hist.length === 0 && x4.first === '13:20', x4);
// T5 早上跑掉、收盤又回來
const x5 = r.bc.get('9105');
check('週末：早上跑掉、收盤回來的 9105 標「回 13:30」', x5 && x5.inNow === true && x5.back === '13:30' && JSON.stringify(x5.hist) === JSON.stringify([['跑', '13:20'], ['回', '13:30']]), x5);
// T6 13:30 那格沒記到：收盤那份接在後面
const noLast = Object.assign({}, base); delete noLast['13:30'];
r = run({ today: '2026-12-19', lastData: held('2026-12-19'), rec: recOf('2026-12-18', noLast), live: closeLive() });
check('週末、13:30 沒記到：收盤那份接在 13:25 後面', r.seq.length === 4 && r.seq[3][0] === '13:30' && r.seq[3][1].live === true && r.first.get('9201') === '13:30', r.seq.map((e) => [e[0], e[1].live]));
// T7 過了午夜（還沒休市暫留，報價日是昨天、報價 14:30）
r = run({ today: '2026-12-19', lastData: { quoteDate: '2026-12-18', quoteTime: '14:30:00', heldClose: null }, rec: recOf('2026-12-18', base), live: closeLive() });
check('過了午夜（報價日是昨天、沒休市暫留）：一樣換成收盤那份', r.seq.length === 4 && r.seq[3][1].live === true && r.first.get('9201') === '13:30', r.seq.map((e) => [e[0], e[1].live]));
// T8 平日開盤前／平日休市（bladeRolled：名單基準挪一天）→ 照舊不接，不能多出「跑 13:30」
r = run({ today: '2026-12-21', lastData: { quoteDate: '2026-12-18', quoteTime: '13:30:00', heldClose: { session: '2026-12-18', today: '2026-12-21' } }, rec: recOf('2026-12-18', base), live: liveOf('2026-12-18', '13:30', ['9101', '9102'], ['9701']) });
check('平日開盤前（名單基準挪一天）：照舊不接最新那份，9103 不會變「跑 13:30」', r.seq.length === 4 && r.seq[3][1].live === false && r.bc.get('9103').inNow === true, r.seq.map((e) => [e[0], e[1].live]));
// T9 週末但 12空 後端沒狀態（tracked=false）或不是那天的：12空 沿用最後一份紀錄，不整批跑
r = run({ today: '2026-12-19', lastData: held('2026-12-19'), rec: recOf('2026-12-18', base), live: liveOf('2026-12-18', '13:30', ['9101', '9102'], [], { k12Tracked: false }) });
check('週末、12空 後端沒狀態：12空 沿用最後一份紀錄（9701 還在榜）', r.b12.get('9701') && r.b12.get('9701').inNow === true, r.b12.get('9701'));
r = run({ today: '2026-12-19', lastData: held('2026-12-19'), rec: recOf('2026-12-18', base), live: liveOf('2026-12-18', '13:30', ['9101', '9102'], [], { k12Meta: { status: 'ok', tradeDate: '2026-12-17' } }) });
check('週末、12空 是別天的：12空 沿用最後一份紀錄', r.b12.get('9701') && r.b12.get('9701').inNow === true && r.seq[3][1].live === true, r.b12.get('9701'));
// T10 紀錄跟報價不是同一天（紀錄還是前一天）：不接紀錄、只有最新那份（跟以前一樣）
r = run({ today: '2026-12-19', lastData: held('2026-12-19'), rec: recOf('2026-12-17', base), live: closeLive() });
check('紀錄不是報價那天：只有最新那份（跟以前一樣）', r.seq.length === 1 && r.seq[0][1].live === true, r.seq.map((e) => [e[0], e[1].live]));
// T11 盤中（報價日＝今天）：照舊接在後面
r = run({ today: '2026-12-21', lastData: { quoteDate: '2026-12-21', quoteTime: '10:07:12', heldClose: null }, rec: recOf('2026-12-21', { '10:00': { rows: ['9101'] }, '10:05': { rows: ['9101', '9102'] } }), live: liveOf('2026-12-21', '10:07', ['9101', '9102', '9201']) });
check('盤中：最新那份接在 10:05 後面、9201 時間 10:07', r.seq.length === 3 && r.seq[2][0] === '10:07' && r.seq[2][1].live && r.first.get('9201') === '10:07', r.seq.map((e) => [e[0], e[1].live]));
// T12 當天收盤後（報價 13:33）：照舊取代 13:30
r = run({ today: '2026-12-18', lastData: { quoteDate: '2026-12-18', quoteTime: '13:33:00', heldClose: null }, rec: recOf('2026-12-18', base), live: closeLive() });
check('當天收盤後：照舊 13:30 換成收盤那份', r.seq.length === 4 && r.seq[3][1].live === true && r.first.get('9201') === '13:30', r.seq.map((e) => [e[0], e[1].live]));
// T13 盤中、最後一格紀錄比報價時間新（別台電腦用時鐘記的）：照舊不接
r = run({ today: '2026-12-21', lastData: { quoteDate: '2026-12-21', quoteTime: '13:24:59', heldClose: null }, rec: recOf('2026-12-21', base), live: liveOf('2026-12-21', '13:24', ['9101']) });
check('盤中、紀錄比報價新：照舊不接（不動）', r.seq.length === 4 && r.seq[3][1].live === false, r.seq.map((e) => [e[0], e[1].live]));
// T14 剛打開網頁、紀錄第一次還沒抓回來 → null（機器人寫「讀取中…」），會去抓
r = run({ today: '2026-12-21', lastData: { quoteDate: '2026-12-21', quoteTime: '10:07:12', heldClose: null }, bladeTrack: { data: null, at: 0, loading: true }, live: liveOf('2026-12-21', '10:07', ['9101']) });
check('剛打開網頁、紀錄還沒回來：回 null（不要每列都寫現在的時間）、有叫去抓', r.seq === null && r.S.refreshed === 1, [r.seq, r.S.refreshed]);
// T15 抓失敗（at 有值、沒資料）→ 照舊只有最新那份
r = run({ today: '2026-12-21', lastData: { quoteDate: '2026-12-21', quoteTime: '10:07:12', heldClose: null }, bladeTrack: { data: null, at: 123, loading: false }, live: liveOf('2026-12-21', '10:07', ['9101']) });
check('紀錄抓失敗：照舊只有最新那份', r.seq && r.seq.length === 1 && r.seq[0][1].live === true, r.seq && r.seq.map((e) => [e[0], e[1].live]));

// 每日功課「看今天」也要用同一個函式（不能又自己接一套）
const hw = /function hwTodayHtml\([\s\S]*?\n\}\n/.exec(src);
// T（2026-12-26）規則改版：收盤後看舊規則的紀錄——還在名單上的留著第一次進榜的時間，新規則拿掉的不會變成「跑」；盤中照舊整份不接
const oldRec = (day, slots) => { const o = recOf(day, slots); Object.values(o.slots).forEach((x) => { x.rv = 9; }); return o; };
r = run({ today: '2026-12-19', lastData: held('2026-12-19'), rec: oldRec('2026-12-18', base), live: closeLive() });
check('規則改版、週末：還在名單上的 9101 第一次進榜時間照舊 13:15、9701 也是', r.first.get('9101') === '13:15' && r.first.get('k12:9701') === '13:15', [r.first.get('9101'), r.first.get('k12:9701')]);
check('規則改版、週末：盤中真的跑掉的 9103（族群照列）照樣標「跑 13:30」', r.bc.get('9103') && r.bc.get('9103').inNow === false && r.bc.get('9103').out === '13:30', r.bc.get('9103'));
r = run({ today: '2026-12-19', lastData: held('2026-12-19'), rec: (() => { const o = oldRec('2026-12-18', base); Object.values(o.slots).forEach((x) => { x.rows.push(row('9501', 'G99')); x.k12.push(row('9801')); }); return o; })(), live: closeLive() });
check('規則改版、週末：不列的族群（9501）、123 新規則沒有的（9801）整檔不見，不標「跑」', !r.bc.has('9501') && !r.b12.has('9801') && r.b12.has('9701'), [r.bc.get('9501'), r.b12.get('9801')]);
r = run({ today: '2026-12-18', lastData: { quoteDate: '2026-12-18', quoteTime: '13:27:00', heldClose: null }, rec: oldRec('2026-12-18', base), live: liveOf('2026-12-18', '13:27', ['9101'], ['9701']) });
check('規則改版、盤中：舊規則的紀錄整份不接', r.seq.length === 1 && r.seq[0][1].live === true, r.seq.map((e) => [e[0], e[1].live]));
r = run({ today: '2026-12-21', lastData: held('2026-12-21'), rec: (() => { const o = oldRec('2026-12-18', base); Object.values(o.slots).forEach((x) => x.rows.push(row('9501', 'G99'))); return o; })(), live: liveOf('2026-12-18', '13:30', ['9999'], ['9701']) });
check('規則改版、平日開盤前（名單基準挪一天）：刀劍空只拿掉不列的族群，其他照舊在榜', r.bc.has('9101') && r.bc.get('9101').inNow && !r.bc.has('9501'), [...r.bc.keys()]);
// 2026-12-26 晚例行檢查抓到的三個
r = run({ today: '2026-12-19', lastData: held('2026-12-19'), rec: oldRec('2026-12-18', base), live: liveOf('2026-12-18', '13:30', ['9101', '9102'], [], { k12Tracked: false }) });
check('規則改版、週末、12空 還沒讀到：沿用最後一份紀錄，不會整份變空的', r.b12.get('9701') && r.b12.get('9701').inNow === true, r.b12.get('9701'));
const rolled = (kd) => run({ today: '2026-12-21', lastData: held('2026-12-21'), rec: recOf('2026-12-18', base), live: Object.assign(liveOf('2026-12-18', '13:30', ['9101'], [], { k12Meta: { status: 'ok', tradeDate: kd } }), { k12: [Object.assign(row('9701'), { h1: 50, h2: 49 })] }) }).seq[3][1].k12;
check('平日開盤前：12空 的 1高／2高從 kill12 補上（不然寫「① 0 檔 ② 0 檔」）', rolled('2026-12-18').length === 1 && rolled('2026-12-18')[0].h1 === 50 && rolled('2026-12-18')[0].h2 === 49, rolled('2026-12-18'));
check('平日開盤前：kill12 是別天的就不補', rolled('2026-12-17')[0].h1 === undefined, rolled('2026-12-17'));
check('每日功課回放：規則版本不一樣的紀錄只在盤中不接（收盤後、週末回放那天的時段照列）', !!hw && /!liveSession \|\| tdRecRulesOk\(/.test(hw[0]) && hw[0].indexOf('const liveSession') < hw[0].indexOf('tdRecRulesOk('), !!hw);
check('每日功課看今天：功課廣播的序列也走 tdTodaySeq', !!hw && /tdTodaySeq\(m\)/.test(hw[0]), !!hw);

const pass = results.filter(Boolean).length;
console.log('\n' + pass + '/' + results.length + ' 項通過');
process.exit(pass === results.length ? 0 : 1);
