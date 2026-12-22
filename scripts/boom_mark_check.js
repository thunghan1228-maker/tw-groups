'use strict';
// 蔡老師版 K 棒上下的「爆」圈（2026-12-22 使用者：換成跟 XQ 首4天燈版面對得上的算法）、個股的「5」圈（同一天使用者：「加 5」）。離線，不連任何網站。
// 用法：node scripts/boom_mark_check.js
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'build', 'client_body.html'), 'utf8');
const F = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'boom_xq_txf.json'), 'utf8'));
const FS = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'boom_five_xq_stock.json'), 'utf8'));
let pass = 0, fail = 0;
function check(name, ok, detail){
  if (ok){ pass++; console.log('PASS  ' + name); } else { fail++; console.log('FAIL  ' + name + '\n        → ' + JSON.stringify(detail)); }
}
const consts = html.match(/^const KIT_BOOM = .*$/m), at = html.indexOf('function kitBoomMarks('), end = html.indexOf('\n}\n', at);
if (!consts || at < 0) { console.log('FAIL  找不到 KIT_BOOM／kitBoomMarks'); process.exit(1); }
const kitBoomMarks = new Function(consts[0] + '\n' + html.slice(at, end + 2) + '\nreturn kitBoomMarks;')();
const cols = (bars) => [0, 1, 2, 3, 4].map((k) => bars.map((b) => b[k]));

// ① 台指期三張 XQ 截圖（日線 12/23、5 分 12/22、5 分 12/17）：對到幾個、多標幾個
const LIMIT = { txf_1d_1223: [19, 4], txf_5m_1222: [22, 8], txf_5m_1217: [21, 4] };   // 至少對到、最多多標
Object.keys(LIMIT).forEach((k) => {
  const f = F[k], m = kitBoomMarks(...cols(f.bars)).slice(f.start), up = new Set(f.up), dn = f.down && new Set(f.down);
  let hit = 0, extra = 0;
  m.forEach((v, i) => { if (v > 0){ if (up.has(i)) hit++; else extra++; } else if (v < 0 && dn){ if (dn.has(i)) hit++; else extra++; } });
  const all = up.size + (dn ? dn.size : 0);
  check('XQ ' + k + '：' + all + ' 個對到 ' + hit + '、多標 ' + extra, hit >= LIMIT[k][0] && extra <= LIMIT[k][1], { hit, extra });
});

// ② 規則本身：30 根盤整後接一根
const base = Array.from({ length: 30 }, (_, i) => [100, 101, 99, 100 + (i % 2 ? 0.5 : -0.5), 1000]);
const last = (bar, pre) => { const b = (pre || base).concat([bar]); return kitBoomMarks(...cols(b))[b.length - 1]; };
check('紅K、最高衝過 24 根均線＋1.1 倍標準差、量比 5 根平均大 → 紅爆', last([100, 104, 100, 103, 1500]) === 1);
check('黑K、最低跌破 24 根均線－1.1 倍標準差、量比 5 根平均大 → 藍爆', last([100, 100, 96, 97, 1500]) === -1);
check('量比 5 根平均小 → 不標', last([100, 104, 100, 103, 900]) === 0);
check('衝高但收黑 → 不標紅', last([103, 104, 99.9, 100, 1500]) === 0);
check('紅K 但沒衝過上緣 → 不標', last([100, 100.4, 99.9, 100.3, 1500]) === 0);
check('開＝收 → 不標', last([103, 104, 96, 103, 1500]) === 0);
check('不到 24 根 → 不標', kitBoomMarks(...cols(base.slice(0, 20).concat([[100, 104, 100, 103, 1500]])))[20] === 0);
check('量是空的或 0 → 不標、不出錯', kitBoomMarks(...cols(base.map((b) => [b[0], b[1], b[2], b[3], 0]).concat([[100, 104, 100, 103, 0]]))).every((v) => v === 0));
check('說明文字跟著換（沒有留「前 20 根平均」的舊說法）', !/KIT_BOOM_K\b/.test(html) && !/爆[^\n]{0,40}前 20 根平均/.test(html.split('\n').filter((l) => /爆（紅）|'爆量圈'/.test(l)).join('\n')));

// ③「5」圈（只有個股）：收盤突破前 5 根最高／跌破前 5 根最低、方向跟上一次不一樣；XQ 三張個股日線 35 個全中、沒有多的
const cf = html.match(/^const KIT_FIVE_N = .*$/m), grab = (name) => { const a = html.indexOf('function ' + name + '('); return a < 0 ? '' : html.slice(a, html.indexOf('\n}\n', a) + 2); };
const srcs = ['kitFiveMarks', 'kitBoomAt', 'kitRingAt'].map(grab);
check('找得到 KIT_FIVE_N、kitFiveMarks、kitBoomAt、kitRingAt', !!cf && srcs.every(Boolean), srcs.map((x) => x.length));
if (cf && srcs.every(Boolean)){
  const { kitFiveMarks, kitBoomAt, kitRingAt } = new Function(cf[0] + '\n' + srcs.join('\n') + '\nreturn { kitFiveMarks, kitBoomAt, kitRingAt };')();
  const five = (bars) => kitFiveMarks(...cols(bars).slice(1, 4)), KP = { boom: true, five: true };
  let want = 0, hit5 = 0, extra5 = 0, all = 0, hit = 0, extra = 0, extraOld = 0, hitOld = 0;
  Object.keys(FS).filter((k) => k[0] !== '_').forEach((k) => {
    const f = FS[k], kit = { boom: kitBoomMarks(...cols(f.bars)), five: five(f.bars) }, up = new Set(f.up), dn = new Set(f.down);
    if (f.five){ const w = new Set(f.five); want += w.size; for (let i = 0; i < f.n; i++) if (kit.five[f.start + i]){ if (w.has(i)) hit5++; else extra5++; } }
    all += up.size + dn.size;
    for (let i = 1; i < f.n; i++){
      const ok = (v) => (v > 0 ? up : dn).has(i), v = kitBoomAt(KP, kit, f.start + i), v0 = kit.boom[f.start + i];
      if (v){ if (ok(v)) hit++; else extra++; } if (v0){ if (ok(v0)) hitOld++; else extraOld++; }
    }
  });
  check('XQ 三張個股日線「5」：' + want + ' 個對到 ' + hit5 + '、多標 ' + extra5, want === 35 && hit5 === 35 && extra5 === 0, { want, hit5, extra5 });
  check('XQ 四張個股日線「爆」（5 那根不標）：' + all + ' 個對到 ' + hit + '、多標 ' + extra + '（不讓開是對到 ' + hitOld + '、多標 ' + extraOld + '）', hit >= 68 && hit === hitOld && extra <= 18, { hit, extra, hitOld, extraOld });
  const flat = Array.from({ length: 8 }, () => [100, 101, 99, 100, 1000]), seq = (cs) => five(flat.concat(cs.map((c) => [c, c, c, c, 1000]))).slice(8);
  check('收盤突破前 5 根最高 → 紅 5；繼續創高不重複標；跌破前 5 根最低 → 黑 5', JSON.stringify(seq([102, 103, 104, 98])) === '[1,0,0,-1]', seq([102, 103, 104, 98]));
  check('收盤剛好等於前 5 根最高 → 不算突破', JSON.stringify(seq([101])) === '[0]', seq([101]));
  check('前面不到 5 根 → 不標', five([[1, 1, 1, 1, 1], [2, 2, 2, 2, 1], [3, 3, 3, 3, 1]]).every((v) => v === 0));
  const kit = { boom: [1, 1, -1, 0], five: [1, 0, 0, -1] };
  check('5 那根不標爆；設定把 5 關掉，爆就回來', [0, 1, 2, 3].map((i) => kitBoomAt(KP, kit, i)).join() === '0,1,-1,0' && kitBoomAt({ boom: true, five: false }, kit, 0) === 1);
  check('圈在 K 棒哪一邊（字要讓開）：5、爆都算，兩個都關就沒有', [0, 1, 2, 3].map((i) => kitRingAt(KP, kit, i)).join() === '1,1,-1,-1' && kitRingAt({}, kit, 0) === 0 && kitRingAt({ five: true }, kit, 1) === 0);
}
check('「5」只有個股：指數、期貨不算', /const five = wenVer && !isIdx \? kitFiveMarks\(H, L, C\)/.test(html));
check('畫圖、讓位、說明都走 kitBoomAt／kitRingAt（沒有直接看 kit.boom）', !/\b(?:kit|kit0|kt)\.boom\[/.test(html.replace(grab('kitBoomAt'), '')), (html.match(/\b(?:kit|kit0|kt)\.boom\[/g) || []).length);
console.log((fail ? '沒過' : '全部通過') + '：' + pass + ' 項通過、' + fail + ' 項沒過');
process.exit(fail ? 1 : 0);
