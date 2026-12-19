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
const make = new Function('K12_GROUPS', 'lastData', m[0] + '\nreturn k12GroupIndex;');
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

// 正式程式裡兩處都改用這個函式，不能又退回名次最好的那族
const stale = (src.match(/ranked\.findIndex\(\(g\) => K12_GROUPS\.has\(g\.name\)/g) || []).length;
check('網頁裡已經沒有「名次最好那族」的舊寫法', stale === 0, stale);
const used = (src.match(/k12GroupIndex\(ranked, it\.code\)/g) || []).length;
check('123 名單與提醒兩處都用 k12GroupIndex', used === 2, used);

const bad = results.filter((x) => !x).length;
console.log(bad ? 'FAILS ' + bad : 'ALL PASS ' + results.length);
process.exit(bad ? 1 : 0);
