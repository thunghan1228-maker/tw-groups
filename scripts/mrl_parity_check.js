// 最小阻力線（build/client_body.html 的 mrlAnalyze）要跟後端 HanStock/min_resistance.py 算出一模一樣的結果。
// 用同一組測試向量（scripts/fixtures/mrl_cases.json，由 Python 版產生）對照：事件、狀態、持有方向、關鍵點、均線、斜率。
// 用法：node scripts/mrl_parity_check.js    改演算法的時候兩邊一起改，這支要全綠。
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'build', 'client_body.html'), 'utf8');
const a = html.indexOf('// ---- 最小阻力線');
const b = html.indexOf('function chartKitCompute(');
if (a < 0 || b < 0 || b < a) { console.error('找不到 mrlAnalyze 區塊'); process.exit(2); }
const mrlAnalyze = new Function(html.slice(a, b) + '\nreturn mrlAnalyze;')();
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'mrl_cases.json'), 'utf8'));
const close = (x, y) => (x === null || y === null ? x === y : Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(y)));
let bad = 0;
for (const c of fx.cases) {
  const r = mrlAnalyze(c.open, c.high, c.low, c.close, c.tf), e = c.expect, errs = [];
  if (JSON.stringify(r.events) !== JSON.stringify(e.events)) errs.push('events');
  if (JSON.stringify(r.state) !== JSON.stringify(e.state)) errs.push('state');
  if (JSON.stringify(r.pos) !== JSON.stringify(e.pos)) errs.push('pos');
  if (JSON.stringify(r.dir) !== JSON.stringify(e.dir)) errs.push('dir');
  if (!r.keyUp.every((v, i) => close(v, e.keyUp[i]))) errs.push('keyUp');
  if (!r.keyDn.every((v, i) => close(v, e.keyDn[i]))) errs.push('keyDn');
  if (!r.stop.every((v, i) => close(v, e.stop[i]))) errs.push('stop');
  if (!r.stopAt.every((v, i) => close(v, e.stopAt[i]))) errs.push('stopAt');
  if (!e.emaEvery10.every((v, k) => close(r.ema[k * 10], v))) errs.push('ema');
  if (!e.slopeEvery10.every((v, k) => close(r.slope[k * 10], v))) errs.push('slope');
  console.log(c.name, errs.length ? 'FAIL ' + errs.join(',') : 'ok', '事件', r.events.length);
  bad += errs.length;
}
if (bad) { console.error('最小阻力線 JS 版跟 Python 版不一致'); process.exit(1); }
console.log('最小阻力線 JS／Python 對照通過');
