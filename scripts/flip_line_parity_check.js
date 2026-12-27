// 翻轉直線（K 線圖蔡老師版／綜合版日K的紅綠直線：chartKitCompute 的 tdWaveCalc td1＋tdSub、drawKitOverlay 的 kp.flip）
// 要跟後端 HanStock/flip_line.py（自選股翻轉直線盤中提醒用的 Python 版）逐根一樣。
// 用同一組測試向量（scripts/fixtures/flip_line_cases.json，由圖上這段程式產生，後端 tests/fixtures 也有一份）對照：每根的直線種類、副圖方向、副圖線、主圖方向。
// 用法：node scripts/flip_line_parity_check.js    改 tdWaveCalc、KIT_TDM、kp.flip 的時候兩邊一起改，這支要全綠。
const fs = require('fs');
const path = require('path');
const lines = fs.readFileSync(path.join(__dirname, '..', 'build', 'client_body.html'), 'utf8').split('\n');
const pick = (re) => { const i = lines.findIndex((l) => re.test(l)); if (i < 0) { console.error('找不到 ' + re); process.exit(2); } return lines[i]; };
const consts = [
  pick(/^const CHART_RIGHT_GAP_WEN = \d+, KIT_CLOUD_AHEAD = /).replace(/^const CHART_RIGHT_GAP_WEN = \d+, /, 'const '),
  pick(/^const KIT_PIVOT_N = /), pick(/^const KIT_TD_N = /), pick(/^const KIT_TD_K = /), pick(/^const KIT_TDM = /),
  pick(/^const KIT_GATE = /), (() => { const i = lines.findIndex((l) => l.startsWith('function kitGateCalc(')), j = lines.findIndex((l, k) => k > i && l === '}'); return lines.slice(i, j + 1).join('\n'); })(),   // 大龍門另外算，chartKitCompute 開頭就會叫到
];
const a = lines.findIndex((l) => l.startsWith('function chartKitCompute(bars, tf, isIdx, ver, ref){'));
const b = lines.findIndex((l, i) => i > a && l.includes('// 第一版的多空趨勢'));
if (a < 0 || b < 0) { console.error('找不到 chartKitCompute 的 tdWaveCalc／tdSub 區塊'); process.exit(2); }
// 只取到 tdSub（含直條紋）為止，後面接一行 return：翻轉直線只看 td1、tdSub
const chartKitCompute = new Function(consts.join('\n') + '\n' + lines.slice(a, b).join('\n') + '\n  return { td1, tdSub };\n}\nreturn chartKitCompute;')();
const kindAt = (s, i) => {   // drawKitOverlay kp.flip（ver 'wen'）：st !== 2 && !fst 不畫；紅＝first>0 或翻多，綠＝first<0 或翻空
  const st = s.step[i], fst = s.first[i];
  if (st !== 2 && !fst) return '';
  return fst ? (fst > 0 ? 'firstUp' : 'firstDn') : (s.dir[i] > 0 ? 'flipUp' : 'flipDn');
};
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'flip_line_cases.json'), 'utf8'));
let bad = 0;
for (const c of fx.cases) {
  const bars = c.bars.map(([ts, open, high, low, close, volume]) => ({ ts, open, high, low, close, volume }));
  const k = chartKitCompute(bars, 'daily', false, 'wen'), e = c.expect, errs = [];
  const kinds = bars.map((_, i) => kindAt(k.tdSub, i));
  if (JSON.stringify(kinds) !== JSON.stringify(e.kind)) errs.push('kind');
  if (JSON.stringify(Array.from(k.tdSub.dir)) !== JSON.stringify(e.dir)) errs.push('dir');
  if (JSON.stringify(Array.from(k.tdSub.line)) !== JSON.stringify(e.line)) errs.push('line');
  if (JSON.stringify(Array.from(k.td1.dir)) !== JSON.stringify(e.mainDir)) errs.push('mainDir');
  console.log(c.name, errs.length ? 'FAIL ' + errs.join(',') : 'ok', '直線', kinds.filter(Boolean).length);
  bad += errs.length;
}
if (bad) { console.error('翻轉直線：圖上的 JS 跟測試向量（後端 Python 版）不一致'); process.exit(1); }
console.log('翻轉直線 JS／Python 對照通過');
