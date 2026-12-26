// 1️⃣2️⃣空(123) 的族群標籤規則檢查（2026-12-19）。
// 老師 12/18 收盤的 123：一檔同時在兩個族群時，標的是「族群表裡排最前面的那一族」，不是名次最好的那一族
// （同時在 AI眼鏡(40)／小電組(65) 的標小電組；同時在機器人(2)／光學鏡頭(60) 的標機器人）。
// 這裡把 client_body.html 的 k12GroupIndex 抽出來，用編的代號（9101～）跑：不碰網頁、不需要瀏覽器。
// 跑法：node scripts/k12_group_label_check.js
'use strict';
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'build', 'client_body.html'), 'utf8');
const m = /function k12GroupIndex\(ranked, code\)\{[\s\S]*?\n\}\n/.exec(src);
if (!m){ console.log('FAIL  找不到 k12GroupIndex'); process.exit(1); }

const results = [];
function check(name, ok, detail){
  results.push(ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail)));
}

// 族群表順序：A 族在前、B 族在後；名次（ranked 的排序）相反
const K12_GROUPS = new Set(['A族', 'B族', 'C族']);
const grp = (name, codes) => ({ name, stocks: codes.map((c) => ({ code: c })) });
const lastData = { groups: [grp('A族', ['9101', '9102']), grp('X族', ['9103']), grp('B族', ['9101', '9104']), grp('C族', ['9105', '9102'])] };
const make = new Function('K12_GROUPS', 'lastData', "const K12_LABEL_FIRST = 'Z族';\n" + m[0] + '\nreturn k12GroupIndex;');
const k12GroupIndex = make(K12_GROUPS, lastData);

// ranked＝依今天平均漲跌幅由高到低（B 族名次比 A 族好）
const byName = (n) => lastData.groups.find((g) => g.name === n);
const ranked = [byName('B族'), byName('C族'), byName('X族'), byName('A族')];
const nameAt = (code) => { const i = k12GroupIndex(ranked, code); return i < 0 ? null : ranked[i].name; };

check('同時在 A、B 兩族 → 標族群表較前面的 A（B 名次較好也不選）', nameAt('9101') === 'A族', nameAt('9101'));
check('同時在 A、C 兩族 → 標 A', nameAt('9102') === 'A族', nameAt('9102'));
check('只在一個族群 → 就是那一族', nameAt('9104') === 'B族' && nameAt('9105') === 'C族', [nameAt('9104'), nameAt('9105')]);
check('只在不是 123 範圍的族群 → 找不到（-1）', k12GroupIndex(ranked, '9103') === -1, k12GroupIndex(ranked, '9103'));
check('完全不在任何族群 → -1', k12GroupIndex(ranked, '9999') === -1, k12GroupIndex(ranked, '9999'));
check('回傳的是 ranked 裡的位置（後面算名次用）', ranked[k12GroupIndex(ranked, '9101')].name === 'A族' && k12GroupIndex(ranked, '9101') === 3, k12GroupIndex(ranked, '9101'));

// 2026-12-26：同時在「優先標」那一族（正式程式是資訊）和別族的，一律標優先那族，不管表格順序
const K12z = new Set(['A族', 'Z族']), ldz = { groups: [grp('A族', ['9106', '9107']), grp('Z族', ['9106', '9108'])] };
const idxZ = make(K12z, ldz), rankedZ = [ldz.groups[0], ldz.groups[1]];
check('同時在 A 族和優先標的那一族 → 標優先那族（A 族在表格前面、名次也比較好都不選）', rankedZ[idxZ(rankedZ, '9106')].name === 'Z族', idxZ(rankedZ, '9106'));
check('不在優先標那一族的照舊', rankedZ[idxZ(rankedZ, '9107')].name === 'A族', idxZ(rankedZ, '9107'));
check('正式程式優先標的是「資訊」、而且在 123 的族群裡', /const K12_LABEL_FIRST = '資訊';/.test(src) && /const KILL193_GROUPS = new Set\(\['資訊'/.test(src));

// 2026-12-26：123 不列族裡漲最前面的那一段（多方段）；均線分數只看前一天；最高要衝過 3%
const grabFn = (re, name) => { const x = re.exec(src); if (!x){ console.log('FAIL  找不到 ' + name); process.exit(1); } return x[0]; };
const rules = new Function([
  grabFn(/const K12_RUSH_MIN = [^\n]*\n/, 'K12_RUSH_MIN'), grabFn(/const K12_MIN_SCORE = [^\n]*\n/, 'K12_MIN_SCORE'), grabFn(/const k12ScoreOk = [^\n]*\n/, 'k12ScoreOk'),
  grabFn(/const bladeZoneSize = [^\n]*\n/, 'bladeZoneSize'), grabFn(/function botGroupZones\(n\)\{[\s\S]*?\n\}\n/, 'botGroupZones'), grabFn(/function k12ZoneOk\(g, code\)\{[\s\S]*?\n\}\n/, 'k12ZoneOk'),
  'return { K12_RUSH_MIN, k12ScoreOk, k12ZoneOk };',
].join('\n'))();
// n 檔的族群、漲幅由大到小 9201～；回傳列得出來的第一個名次
const firstOk = (n, up) => { const g = { name: '測試族', stocks: Array.from({ length: n }, (_, i) => ({ code: String(9201 + i), price: 10, changePercent: up - i * 0.1 })).reverse() }; return g.stocks.map((s) => s.code).filter((c) => rules.k12ZoneOk(g, c)).map((c) => +c - 9200).sort((a, b) => a - b)[0]; };
check('族內位置：25 檔的族群從第 6 名開始才列（前 5 名是多方段）', firstOk(25, 3) === 6, firstOk(25, 3));
check('族內位置：12 檔從第 5 名、10 檔從第 4 名、8 檔從第 5 名、7 檔從第 4 名開始列', firstOk(12, 3) === 5 && firstOk(10, 3) === 4 && firstOk(8, 3) === 5 && firstOk(7, 3) === 4, [12, 10, 8, 7].map((n) => firstOk(n, 3)));
check('族內位置：族群大漲那天，漲 6% 但在族裡排第 6 名的照列（不再用固定漲幅擋）', firstOk(20, 6.5) === 6, firstOk(20, 6.5));
check('族內位置：全族跌的那天，跌最少的前 5 名一樣不列', firstOk(18, -1) === 6, firstOk(18, -1));
const gNo = { name: '測試族', stocks: [{ code: '9301', price: null, changePercent: 0 }].concat(Array.from({ length: 14 }, (_, i) => ({ code: String(9302 + i), price: 10, changePercent: 5 - i }))) };
check('族內位置：還沒報價的先不擋、也不占名次', rules.k12ZoneOk(gNo, '9301') === true && rules.k12ZoneOk(gNo, '9306') === false && rules.k12ZoneOk(gNo, '9307') === true);
check('均線分數：前一天 7 分以上才列，前兩天 9 分救不回來；沒有分數的照列', rules.k12ScoreOk({ scoreY: 7 }) && !rules.k12ScoreOk({ scoreY: 4, scoreY2: 9 }) && rules.k12ScoreOk({}));
check('今天最高要衝過 3%', rules.K12_RUSH_MIN === 3, rules.K12_RUSH_MIN);
const zoneUsed = (src.match(/if \(!k12ZoneOk\(/g) || []).length;
check('123 名單與提醒兩處都看族內位置，舊的漲幅上限已經拿掉', zoneUsed === 2 && !/k12PctOk|k12MaxPct|K12_MAX_PCT/.test(src), zoneUsed);

// 32／193／123 不列的三族；75、火多多(23) 照舊看得到
const SET_NAMES = ['BLADE_LIST_SKIP', 'KILL193_GROUPS', 'KILL193_ONLY_GROUPS', 'KILL199_GROUPS', 'RANK188_GROUPS', 'BLADE_GROUPS', 'BLADE32_SKIP', 'BLADE32_EXTRA', 'K12_GROUPS', 'blade32GroupWide', 'blade32Group', 'blade32Names'];
const sets = new Function(SET_NAMES.map((n) => [src.indexOf('\nconst ' + n + ' = '), grabFn(new RegExp('\\nconst ' + n + ' = [\\s\\S]*?;(?=[ \\t]*(?://|\\n))'), n)]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('') +
  '\nreturn { skip: [...BLADE_LIST_SKIP], only193: KILL193_ONLY_GROUPS, k12: K12_GROUPS, blade32Group, blade32GroupWide, blade32Names, wide: BLADE_GROUPS };')();
check('32／193／123 都不列那三族', sets.skip.length === 3 && sets.skip.every((n) => !sets.only193.has(n) && !sets.k12.has(n) && !sets.blade32Group(n)), sets.skip);
check('那三族 33／34／183 的範圍、75 和火多多(23) 用的範圍照舊有', sets.skip.every((n) => sets.wide.has(n) && sets.blade32GroupWide(n)), sets.skip);
check('32 的族群清單（說明文字用）跟規則一致', sets.blade32Names().length === new Set(sets.blade32Names()).size && sets.blade32Names().every(sets.blade32Group), sets.blade32Names().length);

// 正式程式裡兩處都改用這個函式，不能又退回名次最好的那族
const stale = (src.match(/ranked\.findIndex\(\(g\) => K12_GROUPS\.has\(g\.name\)/g) || []).length;
check('網頁裡已經沒有「名次最好那族」的舊寫法', stale === 0, stale);
const used = (src.match(/k12GroupIndex\(ranked, it\.code\)/g) || []).length;
check('123 名單與提醒兩處都用 k12GroupIndex', used === 2, used);

const bad = results.filter((x) => !x).length;
console.log(bad ? 'FAILS ' + bad : 'ALL PASS ' + results.length);
process.exit(bad ? 1 : 0);
