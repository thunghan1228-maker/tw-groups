// 大龍門（蔡老師版的黃柱、水藍柱）規則檢查：從 build/client_body.html 抽出 kitGateCalc，跟這裡照定義直接算的一份逐根比。
// 用的是程式產生的假價格，不連網、不開瀏覽器。node scripts/dragon_gate_check.js
const fs = require('fs'), path = require('path');
const s = fs.readFileSync(path.join(__dirname, '../build/client_body.html'), 'utf8');
const a = s.indexOf('const KIT_GATE ='), b = s.indexOf('\n}\n', s.indexOf('function kitGateCalc')) + 3;
const calc = new Function(s.slice(a, b) + 'return kitGateCalc;')();
let ok = 0, bad = 0;
const T = (n, c, d) => { c ? ok++ : bad++; console.log((c ? '  ok  ' : '  NG  ') + n + (c || d === undefined ? '' : '  → ' + d)); };
function plain(C){   // 照定義慢慢算：每根重新加總
  const bull = [], bear = []; let e = null;
  C.forEach((c, i) => {
    e = e === null ? c : e + (c - e) / 3;
    if (i < 239){ bull.push(false); bear.push(false); return; }
    const B = [50, 120, 240].map((p) => { const w = C.slice(i - p + 1, i + 1), m = w.reduce((x, y) => x + y, 0) / p; return [m, 1.5 * Math.sqrt(w.reduce((x, y) => x + (y - m) ** 2, 0) / p)]; });
    bull.push(e >= B[0][0] + B[0][1] && B.every(([m, d]) => c >= m + d)); bear.push(e <= B[0][0] - B[0][1] && B.every(([m, d]) => c <= m - d));
  });
  return { bull, bear };
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const walk = (n, p0, vol, drift) => { const o = [p0]; for (let i = 1; i < n; i++) o.push(Math.max(1, o[i - 1] * (1 + (rnd() - 0.5) * vol + drift(i)))); return o.map((x) => Math.round(x * 100) / 100); };
let up = 0, dn = 0, diff = 0, bars = 0;
[[600, 50, 0.05, (i) => (i > 400 ? 0.012 : 0)], [700, 900, 0.04, (i) => (i > 420 && i < 520 ? -0.014 : i > 600 ? 0.02 : 0)], [500, 38000, 0.02, (i) => Math.sin(i / 40) * 0.006], [780, 12, 0.07, (i) => Math.sin(i / 60) * 0.01]].forEach((x) => {
  const C = walk(...x), r = calc(C), q = plain(C);
  C.forEach((_, i) => { bars++; if (r.bull[i] !== q.bull[i] || r.bear[i] !== q.bear[i]) diff++; up += r.bull[i]; dn += r.bear[i]; });
});
T('四段假價格 ' + bars + ' 根，跟照定義算的一根不差', diff === 0, diff);
T('黃柱、水藍柱都有出現過（不是一直沒有）', up > 20 && dn > 20, up + '／' + dn);
const flat = calc(new Array(400).fill(100)); T('價格完全不動：兩種都不亮', !flat.bull.some(Boolean) && !flat.bear.some(Boolean));
const short = calc(walk(239, 50, 0.05, () => 0.01)); T('不到 240 根：一根都不畫', !short.bull.some(Boolean) && !short.bear.some(Boolean));
T('同一根不會又多又空', (() => { const r = calc(walk(780, 80, 0.06, (i) => Math.sin(i / 50) * 0.012)); return !r.bull.some((v, i) => v && r.bear[i]); })());
T('空陣列不會壞', calc([]).bull.length === 0);
console.log('\n通過 ' + ok + ' 項，失敗 ' + bad + ' 項'); process.exit(bad ? 1 : 0);
