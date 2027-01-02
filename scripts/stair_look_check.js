// K 線圖「樓梯版」（代號 ref）本機檢查（2026-12-27）。
// 使用者：K 線圖的比例和表現法照他給的參考版面做 → 電腦內定開這一版；手機、iPad 沒有這一版、一切照舊。
// 量：① 規則（天燈數、首4天燈、底色、樓梯線、四排點）跟這裡照定義慢慢算的一份逐根比  ② 內定版本、只換一次、切回去要記得
//     ③ 比例和位置（主圖／副圖高度、右邊留白、成交量高度、燈在線上、標籤上下、字框不壓到燈）  ④ 圖上沒有多出別的字
//     ⑤ 標題列跟著游標  ⑥ 分K、週線、指數、族群指數、剛上市、小格子不出錯  ⑦ 設定每一項真的會動  ⑧ 手機、iPad、其他五版沒被影響
// 不連線上：載入 src/index.js 那個 Worker，用本機小伺服器開 ?embed=chart，回假資料（代號是編的 99xx）。
// 跑法：node build/assemble.js && node scripts/stair_look_check.js [只跑名字有這幾個字的]      （要有 Playwright＋Chromium）
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const results = [], ONLY = process.argv[2] || '';
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 900))); }
const mkRnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const r2 = (x) => Math.round(x * 100) / 100;

// ---- 假資料 ----
const LAST = '2026-12-04';
function tradeDates(n){ const day = new Date(LAST + 'T00:00:00Z'), out = []; while (out.length < n){ const wd = day.getUTCDay(); if (wd && wd < 6) out.unshift(day.toISOString().slice(0, 10)); day.setUTCDate(day.getUTCDate() - 1); } return out; }
function series(stamps, seed, amp, p0, drift){   // 有趨勢、有盤整的假走勢，紅燈、藍燈、4天燈、大龍門、四排點都會出現
  const rnd = mkRnd(seed); let prev = p0, m = 0;
  return stamps.map((ts, i) => {
    m = m * 0.9 + (rnd() - 0.5) * 0.01 * amp + (drift ? drift(i) : 0) - Math.log(prev / p0) * 0.0015; const close = r2(Math.max(p0 * 0.05, prev * (1 + m + (rnd() - 0.5) * 0.04 * amp))), open = r2(prev * (1 + (rnd() - 0.5) * 0.01 * amp));
    const b = { ts, open, high: r2(Math.max(open, close) * (1 + rnd() * 0.012 * amp)), low: r2(Math.min(open, close) * (1 - rnd() * 0.012 * amp)), close, volume: Math.round(1500 + rnd() * 2500 + Math.abs(close / prev - 1) * 90000), ref: prev }; prev = close; return b; });
}
const LONG = series(tradeDates(780), 23, 1, 100, (i) => (i > 630 && i < 656 ? 0.0026 : i > 690 && i < 712 ? -0.003 : i > 758 ? 0.0024 : 0));
const M5 = series([].concat(...tradeDates(12).map((d) => Array.from({ length: 54 }, (_, k) => { const m = 540 + 5 * k; return d + 'T' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ':00+08:00'; }))), 5, 0.12, 100);
M5.forEach((b) => { b.ts = Date.parse(b.ts); });   // 分K 的時間是毫秒數字，跟正式的一樣
const NEW = LONG.slice(-6), FLAT = LONG.slice(-90).map((b) => Object.assign({}, b, { open: 50, high: 50, low: 50, close: 50, ref: 50, volume: 10 })), NOVOL = LONG.map((b) => Object.assign({}, b, { volume: 0 }));
// 台指期 5 分K：夜盤 15:00～隔天 05:00（中間經過 17:25）、日盤 08:45 起（最後一天只放 6 根，兩盤的開頭才都在畫面上）；股票期貨夜盤 17:25 才開
const NIGHT = (from) => { const d = (x, h, m) => Date.parse(x + 'T' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':00+08:00'), seg = (t0, t1) => Array.from({ length: Math.round((t1 - t0) / 3e5) }, (_, k) => t0 + k * 3e5); return series([].concat(seg(d('2026-12-03', 8, 45), d('2026-12-03', 13, 45)), seg(d('2026-12-03', from[0], from[1]), d('2026-12-04', 5, 0)), seg(d('2026-12-04', 8, 45), d('2026-12-04', 9, 15))), 5, 0.12, 38000); };
const TXF5 = NIGHT([15, 0]), SF5 = NIGHT([17, 25]);
const BIG = LONG.slice(-300).map((b) => Object.assign({}, b, { open: r2(b.open * 520), high: r2(b.high * 520), low: r2(b.low * 520), close: r2(b.close * 520), ref: r2(b.ref * 520), volume: 143400000 + b.volume }));   // 五位數的指數、量好幾億：標題列最長的那種
const LOWEND = LONG.slice(-300).map((d, i, a) => { const b = Object.assign({}, LONG[LONG.length - 375 + i], { ts: d.ts }), w = LONG.slice(-275, -75); return i < a.length - 1 ? b : Object.assign(b, { low: r2(Math.min(...w.map((x) => x.low)) * 0.985), volume: Math.round(Math.max(...w.map((x) => x.volume)) * 0.8) }); });   // 最後一根就是最低價，量也大
const DAY = { 9907: BIG, 9901: LONG, 9902: LONG, 9903: NEW, 9904: FLAT, 9905: LONG.slice(-40), 9909: LOWEND };

// ---- ① 規則：照定義慢慢算 ----
const src = fs.readFileSync(path.join(__dirname, '../build/client_body.html'), 'utf8');
const cut = (a, end) => { const i = src.indexOf(a); if (i < 0) throw new Error('找不到 ' + a); return src.slice(i, src.indexOf(end, i) + end.length); };
function ruleCheck(){
  const F = new Function(cut('const KIT_LANTERN =', '\n') + cut('function kitLanternCalc(', '\n}\n') + cut('function kitMaRules(', '\n}\n') + 'return { kitLanternCalc, kitMaRules };')();
  const slowTd = (C, H, L) => {
    const W = [13, 21, 34, 55], n = C.length, o = { cnt: [], first: [], zone: [], run: new Array(n).fill(0), dir: [], line: [], step: [] }; let last = 0, d = 0, px = null; const mem = [0, 0, 0, 0], lampUp = [];
    for (let i = 0; i < n; i++){
      const s = W.map((w) => (i < w ? 0 : C[i] > Math.max(...H.slice(i - w, i)) ? 1 : C[i] < Math.min(...L.slice(i - w, i)) ? -1 : 0)), c = s.reduce((a, b) => a + b, 0);
      s.forEach((x, k) => { if (x) mem[k] = x; });
      o.cnt.push(c); o.first.push(Math.abs(c) === 4 && last !== c ? Math.sign(c) : 0); if (c) last = c;
      o.zone.push(mem[0] && mem.every((x) => x === mem[0]) ? mem[0] : 0);
      if (s[0]){ o.step.push(s[0] !== d ? 2 : 1); d = s[0]; const a = Math.max(0, i - 4); px = d > 0 ? Math.min(...L.slice(a, i + 1)) : Math.max(...H.slice(a, i + 1)); } else o.step.push(0);
      o.dir.push(d); o.line.push(d ? px : null); lampUp.push(o.step[i] === 1 && d > 0);
    }
    for (let i = 0; i < n; i++) if (lampUp[i] && !lampUp[i - 1]){ let e = i; while (lampUp[e]) e++; if (e - i >= 4) for (let k = i; k < e; k++) o.run[k] = 1; }
    return o;
  };
  const slowMa = (C, H, L) => {
    const n = C.length, bb = (i, p) => { if (i < p - 1) return null; const w = C.slice(i - p + 1, i + 1), m = w.reduce((a, b) => a + b, 0) / p; return [m, Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / p)]; };
    const open = (i, p) => { const a = bb(i, p), b = i ? bb(i - 1, p) : null; return !!(a && b) && a[0] + 3 * a[1] > b[0] + 3 * b[1] && a[0] - 3 * a[1] < b[0] - 3 * b[1]; };
    const mid = (i, p) => (i < p - 1 ? null : (Math.max(...H.slice(i - p + 1, i + 1)) + Math.min(...L.slice(i - p + 1, i + 1))) / 2), near = (a, b) => Math.abs(a - b) <= Math.abs(a) * 1e-9, o = { ybl: [], tri: [], yao: [], fish: [], one: [] }; let e = null;
    for (let i = 0; i < n; i++){
      e = e === null ? C[i] : (e + C[i]) / 2; const a = bb(i, 50), b = bb(i, 120), out = (q, v, k) => (!q || !q[1] ? 0 : v >= q[0] + k * q[1] ? 1 : v <= q[0] - k * q[1] ? -1 : 0);
      const y = open(i, 50) && out(a, e, 2) > 0 ? 1 : 0; o.ybl.push(y); o.tri.push(y && open(i, 120) && open(i, 240) ? 1 : 0); o.yao.push(out(a, e, 3)); const f = out(a, C[i], 3); o.fish.push(f && f === out(b, C[i], 3) ? f : 0);
      let one = 0; if (i > 51){ const T = mid(i, 9), K = mid(i, 26), S = mid(i, 52), dA = T + K - mid(i - 1, 9) - mid(i - 1, 26), dB = S - mid(i - 1, 52); if (near(K, S) || near(T, K)) one = dA > 0 && dB > 0 ? 1 : dA < 0 && dB < 0 ? -1 : 0; } o.one.push(one);
    }
    return o;
  };
  const eq = (a, b) => { let d = 0; for (let i = 0; i < b.length; i++) if ((a[i] === null ? null : +a[i]) !== b[i] && !(typeof b[i] === 'number' && typeof a[i] === 'number' && Math.abs(a[i] - b[i]) < 1e-9)) d++; return d; };
  const bad = {}, hit = {};
  [LONG, M5, series(tradeDates(600), 91, 1.6, 40), series(tradeDates(700), 7, 0.6, 900)].forEach((B) => {
    const C = B.map((b) => b.close), H = B.map((b) => b.high), L = B.map((b) => b.low), a = F.kitLanternCalc(C, H, L), s = slowTd(C, H, L), m = F.kitMaRules(C, H, L), q = slowMa(C, H, L);
    [['天燈數', a.cnt, s.cnt], ['首4天燈', a.first, s.first], ['多空趨勢底色', a.zone, s.zone], ['連續 4 根以上（淡紫）', a.run, s.run], ['樓梯方向', a.st.dir, s.dir], ['樓梯價位', a.st.line, s.line], ['亮燈／翻轉', a.st.step, s.step]]
      .concat([['黃布林', 'ybl'], ['三布林', 'tri'], ['黃妖', 'yao'], ['魚魚', 'fish'], ['二線貼合', 'one']].map(([n, k]) => [n, m[k], q[k]]))
      .forEach(([n, x, y]) => { bad[n] = (bad[n] || 0) + eq(x, y); hit[n] = (hit[n] || 0) + y.filter(Boolean).length; });
  });
  check('規則：天燈數、首4天燈、底色、淡紫、樓梯、四排點、二線貼合都跟照定義算的一根不差（四段假走勢）', Object.values(bad).every((x) => x === 0), bad);
  check('規則：每一種在假走勢裡都有出現過（不是一直沒有）', Object.values(hit).every((x) => x > 0), hit);
  // 「爆」「轉強點」「5」：照定義慢慢算（均量、均線每一根都從頭加）
  const G = new Function('const KIT_FIVE_N = 5;' + cut('function kitRefBoom(', '\n}\n') + cut('function kitFiveMarks(', '\n}\n') + 'return { kitRefBoom, kitFiveMarks };')(), bad2 = [0, 0, 0], hit2 = [0, 0, 0, 0];
  [LONG, M5, series(tradeDates(700), 7, 0.6, 900)].forEach((B) => {
    const O = B.map((b) => b.open), C = B.map((b) => b.close), V = B.map((b) => b.volume), a = G.kitRefBoom(O, C, V), five = G.kitFiveMarks(B.map((b) => b.high), B.map((b) => b.low), C); let last = 0, side = 0;
    const ema = [5, 10, 20].map((w) => { const o = []; C.forEach((c, i) => o.push(i ? o[i - 1] + (c - o[i - 1]) * 2 / (w + 1) : c)); return o; }), av = (w, i) => V.slice(i - w + 1, i + 1).reduce((x, y) => x + y, 0) / w;
    B.forEach((b, i) => {
      let m = 0;
      if (i >= 20 && b.close !== b.open){ const s = b.close > b.open ? 1 : -1, line = (ema[0][i] - ema[1][i]) * s > 0 && (ema[1][i] - ema[2][i]) * s > 0, big = [5, 10, 20].every((w) => V[i] > av(w, i)), cross = [5, 10, 20].some((w) => V[i] > av(w, i) && V[i - 1] <= av(w, i - 1)); if (line && (big || cross || V[i] >= 2 * V[i - 1])) m = s; }
      const t = m && last === -m ? m : 0; if (m) last = m;
      const w = B.slice(Math.max(0, i - 5), i), k = i < 5 ? 0 : b.close > Math.max(...w.map((x) => x.high)) ? 1 : b.close < Math.min(...w.map((x) => x.low)) ? -1 : 0, f = k && k !== side ? k : 0; if (k) side = k;
      if (a.boom[i] !== m) bad2[0]++; if (a.turn[i] !== t) bad2[1]++; if (five[i] !== f) bad2[2]++; hit2[0] += m > 0; hit2[1] += m < 0; hit2[2] += !!t; hit2[3] += !!f;
    });
  });
  check('規則：「爆」「轉強點／轉弱點」「5」跟照定義算的一根不差，而且多空都有出現', bad2.every((x) => !x) && hit2.every((x) => x > 5), { bad2, hit2 });
  const zv = G.kitRefBoom(new Array(60).fill(10), new Array(60).fill(11), new Array(60).fill(0)); check('規則：沒有成交量（指數）不標「爆」', !zv.boom.some(Boolean));
  const z = F.kitLanternCalc([], [], []), f = F.kitMaRules(new Array(300).fill(10), new Array(300).fill(10), new Array(300).fill(10));
  check('規則：沒有資料、價格完全不動都不會壞、也不亮', z.cnt.length === 0 && !f.ybl.some(Boolean) && !f.fish.some(Boolean) && !f.yao.some(Boolean));
}

// ---- 本機小伺服器 ----
let html = '', base = '';
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost'), J = (x) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); }, cd = u.pathname.split('/').pop();
    if (u.pathname === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(html); return; }
    if (u.pathname.startsWith('/api/idx-bars/') && u.searchParams.get('tf') === '5m') return J({ status: 'ok', bars: cd === 'txf' ? TXF5 : SF5 });
    if (u.pathname.startsWith('/api/idx-bars/')) return J({ status: 'ok', bars: NOVOL.slice(-365).map((b) => Object.assign({}, b, { ts: Date.parse(b.ts + 'T13:30:00+08:00') })) });
    if (u.pathname.startsWith('/api/bars1d/')){ const B = DAY[cd] || LONG; return J({ status: 'ok', adjusted: u.searchParams.get('adj') === '1', bars: u.searchParams.get('long') === '1' ? B : B.slice(-365) }); }
    if (u.pathname === '/api/ic-index-bars') return J({ status: 'ok', bars: LONG.slice(-365).map((b, i) => Object.assign({}, b, { volume: 700000 + i, value: 2000 + i })), members: [] });
    if (/^\/api\/(bars5range|bars)\//.test(u.pathname)) return J({ status: 'ok', bars: M5 });
    if (u.pathname.startsWith('/api/')) return J({});
    res.writeHead(404); res.end('');
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; ok(server); }));
}
async function goto(page, q, code, min){
  await page.goto(base + '/?embed=chart&code=' + (code || '9901') + '&name=' + encodeURIComponent('測試股') + (/tf=/.test(q) ? '' : '&tf=daily') + q, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.toast{display:none !important}' });
  await page.waitForFunction((n) => { try { return currentChart.isRealBars && currentChart.bars.length >= n && !currentChart.loadingToken && !!currentChart.geom; } catch (_){ return false; } }, min || 60, { timeout: 20000 });
  await page.waitForTimeout(500); await page.evaluate(() => { redrawAll(); redrawAll(); }); await page.waitForTimeout(120);
}
async function open(br, opt, q, code, store, min){
  const context = await br.newContext({ timezoneId: 'Asia/Taipei', locale: 'zh-TW', serviceWorkers: 'block', ...opt }), page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String((e && e.stack) || e).slice(0, 300)));
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  if (store) await page.addInitScript((kv) => { try { if (!sessionStorage.getItem('_seeded')){ sessionStorage.setItem('_seeded', '1'); Object.entries(kv).forEach(([k, v]) => localStorage.setItem(k, v)); } } catch (_){} }, store);
  await page.clock.setFixedTime(new Date(LAST + 'T17:00:00+08:00'));
  await goto(page, q || '', code, min);
  return { context, page, errors };
}
const PC = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
// 整張重畫一次，把「畫了什麼、畫在哪裡」記下來：換掉幾個畫圖的函式和 fillText
const spy = (page) => page.evaluate(() => {
  const S = { lamp: [], arrow: [], box: [], tag: [], txt: [], bad: [], ring: [] }, o = { refRing, refLamp, kitStairArrow, refRR, refTag, refOver }, P = CanvasRenderingContext2D.prototype, ft = P.fillText;
  window.refLamp = function(c, x, y, r, col){ S.lamp.push([x, y, r, col]); return o.refLamp.apply(this, arguments); };
  window.refRing = function(c, x, y, r, col, t, ring){ S.ring.push([x, y, r, t, ring ? 1 : 0, col]); return o.refRing.apply(this, arguments); };
  window.kitStairArrow = function(c, x, y, r, up){ S.arrow.push([x, y, r, up ? 1 : -1]); return o.kitStairArrow.apply(this, arguments); };
  window.__g = null; window.refOver = function(c, g){ window.__g = g; return o.refOver.apply(this, arguments); };   // 記下這次用的座標換算
  window.refRR = function(c, x, y, w, h){ if (c.canvas.id === 'klineCanvas') S.box.push([x, y, w, h]); return o.refRR.apply(this, arguments); };
  window.refTag = function(c, x, y, w, h, bg, t){ S.tag.push([t, bg, x, y, w, h]); return o.refTag.apply(this, arguments); };
  P.fillText = function(t, x, y){ if (this.canvas.id === 'klineCanvas') S.txt.push([String(t), x, y]); if (/NaN|undefined|null|Infinity/.test(String(t)) || !Number.isFinite(x) || !Number.isFinite(y)) S.bad.push([this.canvas.id, String(t), x, y]); return ft.apply(this, arguments); };
  try { redrawAll(); } finally { Object.keys(o).forEach((k) => { window[k] = o[k]; }); P.fillText = ft; }
  const g = window.__g || currentChart.geom, k = chartKitData(), n = currentChart.bars.length, vr = visibleRange(n), d = k && k.lantern ? refData(k) : null, rr = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
  const strip = document.getElementById('regStrip'), cv = document.getElementById('klineCanvas'), ax = document.querySelector('.ref-axis');
  S.info = { ver: kitVerKey(), n, start: vr.start, count: vr.count, slots: chartSlots(vr.count), padTop: g.padTop, plotH: g.plotH, plotW: g.plotW, L: PAD.left, R: PAD.right, cssW: g.cssW, bar: chartBarStyle(), lantern: !!(k && k.lantern), body: document.body.classList.contains('kit-ref'),
    ttl: strip && !strip.hidden ? strip.innerText.replace(/\s+/g, ' ').trim() : null, ttlR: strip && !strip.hidden ? rr(strip) : null, ttlOver: strip ? strip.scrollWidth - strip.clientWidth : 0, main: rr(cv), axis: ax && ax.offsetParent ? rr(ax) : null,
    subs: [...document.querySelectorAll('.subp-wrap')].filter((e) => e.getBoundingClientRect().height > 4).map(rr), kinds: subpOn() ? subpShown().slice() : [], H: innerHeight, W: innerWidth,
    name: (document.querySelector('.kit-ver-btn,#kitVerBtn') || {}).textContent || null, close: currentChart.bars[n - 1].close };
  if (d){ S.y = {}; S.x = {}; S.f = {}; for (let i = 0; i < vr.count; i++){ const gi = vr.start + i, v = k.tdA.line[gi]; S.x[gi] = g.xAt(i); if (v !== null) S.y[gi] = g.yAt(v); }
    const pick = (a) => { const r = {}; for (let i = 0; i < vr.count; i++) if (a[vr.start + i]) r[vr.start + i] = a[vr.start + i]; return r; };
    S.f = { step: pick(k.tdA.step), dir: pick(k.tdA.dir), first: pick(d.first), run: pick(d.run), gold: pick(k.gold), crash: pick(k.crash), tri: pick(d.tri), ybl: pick(d.ybl), yao: pick(d.yao), fish: pick(d.fish), cnt: pick(d.cnt), zone: pick(d.zone), boom: pick(d.boom), turn: pick(d.turn), god5: pick(d.god5) }; S.hl = {}; for (let i = 0; i < vr.count; i++) S.hl[vr.start + i] = [g.yAt(k.H[vr.start + i]), g.yAt(k.L[vr.start + i])]; }
  return S;
});
const px = (page, pts) => page.evaluate((pts) => { const c = document.getElementById('klineCanvas'), k = c.width / c.getBoundingClientRect().width, x = c.getContext('2d'); return pts.map(([a, b]) => { const d = x.getImageData(Math.round(a * k), Math.round(b * k), 1, 1).data, q = d[3] / 255; return [0, 1, 2].map((i) => Math.round(d[i] * q + 255 * (1 - q))); }); }, pts);   // 畫布底是透明的，疊在白底上才是看到的顏色
const sig = (page) => page.evaluate(() => [...document.querySelectorAll('#klineCanvas,.ref-axis canvas')].map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 7; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7) | 0; return h; }).join());
const near = (a, b, t) => Math.abs(a - b) <= t;

const T = {
  '內定版本': async (br, n) => {
    let { context, page, errors } = await open(br, PC(1500, 900), ''), s = await spy(page);
    check(n + '：電腦第一次開＝樓梯版', s.info.ver === 'ref' && s.info.body && s.info.lantern, s.info);
    const menu = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].filter((x) => x.offsetParent && /樓梯版/.test(x.textContent))[0]; if (!b) return null; b.click(); const t = [...document.querySelectorAll('button,[role=menuitem],li,a')].filter((x) => x.offsetParent && /^(✓\s*)?(樓梯版|布林版|蔡老師版|RSI版|綜合版|K線第一版)/.test(x.textContent.trim())).map((x) => x.textContent.trim()); return { btn: b.textContent.trim(), t }; });
    check(n + '：圖上面的版本鈕寫「樓梯版」，選單六版都在', !!menu && ['樓梯版', '布林版', '蔡老師版', 'RSI版', '綜合版', 'K線第一版'].every((x) => menu.t.some((t) => t.includes(x))), menu);
    await page.keyboard.press('Escape');
    await page.evaluate(() => kitVerSet('boll')); await page.waitForTimeout(500); let b = await spy(page);
    check(n + '：切到布林版＝樓梯版的東西全部收掉（標題列、時間軸、底色）', b.info.ver === 'boll' && !b.info.body && !b.info.lantern && !b.info.axis && !b.lamp.length && !/乖離/.test(b.info.ttl || ''), b.info);
    await goto(page, ''); b = await spy(page); check(n + '：重開還是布林版（自己切過就照切的）', b.info.ver === 'boll', b.info.ver);
    await page.evaluate(() => kitVerSet('ref')); await page.waitForTimeout(500); b = await spy(page); check(n + '：切回樓梯版，畫的東西跟一開始一樣', b.info.ver === 'ref' && b.lamp.length === s.lamp.length && b.info.axis, b.info);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
    const o = await open(br, PC(1500, 900), '', '9901', { chartKitVer: 'wen', spkKver: 'boll', xqBoardCfg: JSON.stringify({ layout: '2x2', panes: [{ code: '9901', kver: 'boll' }, { code: '9902' }, { code: '9905', kver: 'v1' }] }) }), a = await o.page.evaluate(() => [kitVerKey(), localStorage.getItem('chartKitVer'), localStorage.getItem('spkKver'), JSON.parse(localStorage.getItem('xqBoardCfg')).panes.map((p) => p.kver || '-').join()]);
    check(n + '：以前記住別版的電腦換成樓梯版一次（單獨開、選股頁、看盤版面自己選過的那幾格）', a.join('|') === 'ref|ref|ref|ref,-,ref', a);
    await o.page.evaluate(() => kitVerSet('wen')); await goto(o.page, ''); const c = await o.page.evaluate(() => [kitVerKey(), localStorage.getItem('kitRefMig')]);
    check(n + '：只換一次，之後切回蔡老師版就一直是蔡老師版', c.join() === 'wen,1', c); await o.context.close();
  },
  '比例': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1890, 940), '&kver=ref'), s = await spy(page), I = s.info, [,, mw, mh] = I.main, sh = I.subs.map((r) => r[3]);
    check(n + '：副圖八格＝多空趨勢＋首4天燈、主力買賣超、九尾狐、連買天數（主力），後面補外資、投信的買賣超和連買天數', I.kinds.join() === 'td4,bm,fox3,stM,fi,tr,stF,stT' && sh.length === 8, I);   // 2027-01-02 使用者：每張 K 線圖都要 8 格（原本四格）
    const all = mh + sh.reduce((a, b) => a + b, 0);
    check(n + '：主圖佔四成到五成半、八格副圖一樣高（差 3 以內）、每格至少 38 高', mh / all > 0.4 && mh / all < 0.55 && Math.max(...sh) - Math.min(...sh) <= 3 && Math.min(...sh) >= 38, { mh, sh });
    check(n + '：一開圖 210～240 根、一根 7～8.5 寬，最後一根右邊留約 7%（14～17 根）', I.count >= 210 && I.count <= 240 && I.plotW / I.slots >= 7 && I.plotW / I.slots <= 8.5 && I.slots - I.count >= 14 && I.slots - I.count <= 17, { c: I.count, sl: I.slots, w: I.plotW / I.slots });
    const sEnd = (i) => I.subs[i][1] + sh[i], sN = sh.length - 1; check(n + '：主圖正下面接副圖、一格接一格，時間軸在最底下一條，整張塞在視窗裡', near(I.subs[0][1], I.main[1] + mh, 3) && I.subs.every((q, i) => !i || near(q[1], sEnd(i - 1), 3)) && !!I.axis && near(I.axis[1], sEnd(sN), 4) && I.axis[1] + I.axis[3] <= I.H, { m: I.main, s: I.subs, a: I.axis });
    const v = await page.evaluate(() => { const g = window.__g, k = chartKitData(), q = refVol(g, k); return { h: (g.padTop + g.plotH - q.y(q.max)) / g.plotH, max: q.max, want: Math.max(...k.V.slice(g.vStart, g.vStart + g.count)) }; });
    check(n + '：成交量最高那根佔主圖下面 18%～22%', v.h > 0.17 && v.h < 0.225 && v.max === v.want, v);
    check(n + '：燈的大小 7.5～10、階梯線 3', s.lamp.length > 5 && s.lamp.every((l) => l[2] >= 7.5 && l[2] <= 10) && await page.evaluate(() => refLs().w === 3), s.lamp.slice(0, 3));
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '主圖': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1890, 940), '&kver=ref'), s = await spy(page), I = s.info, f = s.f, keys = Object.keys;
    const L1 = keys(f.step).filter((i) => f.step[i] === 1), L2 = keys(f.step).filter((i) => f.step[i] === 2);
    check(n + '：每一根亮燈都畫一顆「燈」、壓在樓梯線上（紅＝多、藍＝空）', L1.length > 3 && s.lamp.length === L1.length && L1.every((i) => s.lamp.some((l) => near(l[0], s.x[i], 0.6) && near(l[1], s.y[i], 0.6) && (f.dir[i] > 0) === (l[3] === '#b01e2e'))), { a: L1.length, b: s.lamp.length });
    check(n + '：翻轉那一根是圓圈箭頭：翻多在線下面、翻空在線上面，整顆在圖裡', L2.length > 1 && s.arrow.length === L2.length && s.arrow.every((a) => a[1] - a[2] >= I.padTop - 1 && a[1] + a[2] <= I.padTop + I.plotH + 1) && L2.every((i) => s.arrow.some((a) => near(a[0], s.x[i], 0.6) && a[3] === f.dir[i] && (a[1] - s.y[i]) * a[3] > 0)), { a: s.arrow, L2 });
    const F4 = keys(f.first), T4 = s.txt.filter((t) => t[0] === '4天燈');
    check(n + '：首4天燈的標籤：多＝線下面、空＝線上面，一根一個', F4.length > 0 && T4.length === F4.length && F4.every((i) => T4.some((t) => Math.abs(t[1] - s.x[i]) < 30 && (t[2] - s.y[i]) * f.first[i] > 0)), { F4, T4 });
    const hit = T4.filter((t) => s.lamp.some((l) => Math.abs(l[0] - t[1]) < 14 && Math.abs(l[1] - t[2]) < l[2] + 6)); check(n + '：4天燈標籤沒有壓到燈', !hit.length, hit);
    const hitA = T4.filter((t) => s.arrow.some((l) => Math.abs(l[0] - t[1]) < 21 + l[2] && Math.abs(l[1] - t[2]) < 9 + l[2])); check(n + '：4天燈標籤沒有蓋到旁邊的翻轉箭頭', T4.length > 0 && s.arrow.length > 0 && !hitA.length, { hitA, arrow: s.arrow });
    // 沒有多出別的字：只能有這幾種
    const okTxt = /^(燈|爆|4天燈|天燈樓梯|一目均衡表|成交量（張）|三布林|黃布林|黃妖|魚魚|支撐|壓力|轉換|-?[\d,]+(\.\d+)?)$/, odd = s.txt.map((t) => t[0]).filter((t) => !okTxt.test(t));
    check(n + '：主圖上沒有多出別的字（5、B／S、布林說明、關鍵點…都沒有）', !odd.length, [...new Set(odd)].slice(0, 20));
    const BM = keys(f.boom), at = (l, i) => near(l[0], s.x[i], 0.6);
    check(n + '：每一根爆量畫一顆「爆」：多＝紅、在 K 棒上面，空＝綠、在下面；轉強點、轉弱點外面多一圈；沒有「5」', BM.length > 5 && s.ring.length === BM.length && BM.every((i) => s.ring.some((l) => at(l, i) && l[3] === '爆' && l[4] === (f.turn[i] ? 1 : 0) && (f.boom[i] > 0 ? l[1] < s.hl[i][0] && l[5] === '#e0316f' : l[1] > s.hl[i][1] && l[5] === '#1b7f3b'))) && BM.some((i) => f.boom[i] > 0) && BM.some((i) => f.boom[i] < 0), { n: BM.length, r: s.ring.length });
    const hitB = s.ring.filter((b) => s.lamp.concat(s.arrow).some((l) => Math.hypot(l[0] - b[0], l[1] - b[1]) < l[2] + b[2] - 1) || b[1] - b[2] < I.padTop - 1 || b[1] + b[2] > I.padTop + I.plotH + 1); check(n + '：「爆」沒有壓到燈、箭頭，也沒有跑出圖外', !hitB.length, hitB);
    const five = await page.evaluate(() => { rsiOptSet('god5', true); redrawAll(); return true; }), s5 = await spy(page), G5 = keys(s5.f.god5), R5 = s5.ring.filter((l) => l[3] === '5');
    check(n + '：設定打開「5」：突破前 5 根高低、換方向那一根才標，紅在上、黑在下', five && G5.length > 2 && R5.length === G5.length && G5.every((i) => R5.some((l) => near(l[0], s5.x[i], 0.6) && (s5.f.god5[i] > 0 ? l[1] < s5.hl[i][0] : l[1] > s5.hl[i][1] && l[5] === '#1f2328'))), { G5: G5.length, R5: R5.length });
    await page.evaluate(() => { rsiOptSet('god5', false); redrawAll(); });
    const names = ['三布林', '黃布林', '黃妖', '魚魚'].map((x) => s.txt.find((t) => t[0] === x)); check(n + '：左上角四個小色塊由上到下是 三布林、黃布林、黃妖、魚魚', names.every(Boolean) && names.every((t, i) => !i || t[2] > names[i - 1][2]) && names[0][2] < I.padTop + 14, names);
    const B = await page.evaluate(() => { const g = window.__g, k = chartKitData(), H = k.H.slice(g.vStart, g.vStart + g.count), L = k.L.slice(g.vStart, g.vStart + g.count), V = k.V.slice(g.vStart, g.vStart + g.count); return { hi: Math.max(...H).toFixed(2), lo: Math.min(...L).toFixed(2), v: Math.max(...V).toLocaleString(), last: V[V.length - 1].toLocaleString() }; });
    check(n + '：畫面內最高價、最低價、最大量、最後一根的量都標了數字', [B.hi, B.lo, B.v, B.last].every((x) => s.txt.some((t) => t[0] === x)), B);
    // 底色、大龍門、成交量：直接量顏色
      const col = async (list) => { const r = []; for (const i of list) r.push((await px(page, [[s.x[i] - 2.5, I.padTop + 1.5]]))[0]); return r; };
    const up = F4.filter((i) => f.first[i] > 0), dn = F4.filter((i) => f.first[i] < 0), cu = await col(up), cd = await col(dn);
    check(n + '：4天燈那一根整條淡粉紅（多）／淡綠（空）', up.length + dn.length > 0 && cu.every((c) => c[0] > 235 && c[1] < 235 && c[1] > 200) && cd.every((c) => c[0] < 235 && c[1] > 225), { cu, cd });
    const g1 = keys(f.gold).concat(keys(f.crash)); check(n + '：假走勢畫面裡有大龍門的柱子（後面的顏色才驗得到）', g1.length > 0, g1.length);
    const tags = s.tag.map((t) => t[0]); check(n + '：右邊價位框＝現價、轉換、支撐（壓力），現價寫真的收盤', tags.includes(I.close.toFixed(2)) && tags.includes('轉換') && (tags.includes('支撐') || tags.includes('壓力')), tags);
    const q = s.tag.filter((t) => t[2] > I.cssW - I.R).map((t) => t[3]).sort((a, b) => a - b); check(n + '：三個價位框沒有疊在一起', q.length === 3 && q.every((y, i) => !i || y - q[i - 1] >= s.tag[0][5] - 1), q);
    check(n + '：K 棒內定畫平均K（可以按「K棒」切回一般）', I.bar === 'ha', I.bar);
    const box = s.box.filter((b) => b[3] >= 15 && b[3] <= 22 && b[2] > 34 && !T4.some((t) => Math.abs(t[1] - b[0] - b[2] / 2) < 1 && Math.abs(t[2] - b[1] - b[3] / 2) < 2)), over = box.filter((b) => s.lamp.concat(s.arrow).some((l) => l[0] + l[2] - 2 > b[0] && l[0] - l[2] + 2 < b[0] + b[2] && Math.abs(l[1] - b[1] - b[3] / 2) < l[2] + b[3] / 2 - 2)); check(n + '：價位小框沒有蓋到燈、箭頭', over.length === 0, over);
    check(n + '：沒有 NaN、沒有程式錯誤', !s.bad.length && !errors.length, { b: s.bad, errors }); await context.close();
  },
  '標題列': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1890, 940), '&kver=ref'), s = await spy(page), I = s.info, t0 = I.ttl, m = I.main;
    check(n + '：沒指著＝最後一根：日期星期、開高低收、漲跌、量、支撐／壓力、轉換、N／4', /2026\/12\/04 五/.test(t0) && /開 .*高 .*低 .*收 /.test(t0) && /[+-]?\d+\.\d\d%/.test(t0) && /量 [\d,]+ 張/.test(t0) && /(支撐|壓力) \d/.test(t0) && /轉換 \d/.test(t0) && /乖離／均線 [0-4]／4/.test(t0), t0);
    const base1 = await sig(page), k = Object.keys(s.f.first)[0], x = m[0] + s.x[k], y = m[1] + I.padTop + I.plotH * 0.5;
    await page.mouse.move(x, y); await page.waitForTimeout(200);
    const h = await page.evaluate(() => { const e = document.getElementById('regStrip'), r = e.getBoundingClientRect(), t = document.getElementById('kitHoverTipBox'), q = t && !t.hidden ? t.getBoundingClientRect() : null, vr = visibleRange(currentChart.bars.length), b = currentChart.bars[vr.start + currentChart.hoverIndex]; return { t: e.innerText.replace(/\s+/g, ' '), top: r.top, h: r.height, tip: q ? { b: q.bottom, y: q.top, t: t.innerText } : null, day: dailyBarDay(b).replace(/-/g, '/'), c: b.close.toFixed(2), gi: vr.start + currentChart.hoverIndex }; });
    check(n + '：游標移到某一根，標題列換成那一根（日期、收盤都對）、高度不變', h.gi === +k && h.t.includes(h.day) && h.t.includes(h.c) && near(h.h, I.ttlR[3], 1), h);
    check(n + '：說明框寫「4天燈＝…」，不蓋住標題列（上面放不下就放進圖裡）', !!h.tip && /4天燈＝/.test(h.tip.t) && (h.tip.b <= h.top + 1 || h.tip.y >= h.top + h.h - 1), h);
    await page.mouse.move(m[0] + m[2] / 2, 5); await page.waitForTimeout(250); const b = await spy(page), s2 = await sig(page);
    check(n + '：游標離開圖＝回到最後一根，圖跟原本一模一樣', b.info.ttl === t0 && s2 === base1, { t0, t: b.info.ttl, same: s2 === base1 });
    const zone = await page.evaluate(() => { const kk = chartKitData(), d = refData(kk), out = []; for (let i = kk.n - 200; i < kk.n; i++){ refTitle(i); const t = document.getElementById('regStrip').innerText; const ok = ((t.match(/(?:^|\s)((?:連\d+)?爆量)(?=\s|$)/) || [])[1] || '') === (!d.boom[i] || d.turn[i] ? '' : d.boom[i - 1] === d.boom[i] ? '連' + [...Array(i + 1).keys()].findIndex((k) => d.boom[i - k] !== d.boom[i]) + '爆量' : '爆量') && /轉強點/.test(t) === (d.turn[i] > 0) && /轉弱點/.test(t) === (d.turn[i] < 0) && ((t.match(/(\d)天燈/) || [])[1] || 0) == Math.max(0, d.cnt[i]) && ((t.match(/(\d)地燈/) || [])[1] || 0) == Math.max(0, -d.cnt[i]) && /多方樓梯趨勢/.test(t) === (d.zone[i] > 0) && /空方樓梯趨勢/.test(t) === (d.zone[i] < 0) && /黃布林/.test(t) === (d.ybl[i] > 0) && /三布林/.test(t) === (d.tri[i] > 0) && /九尾狐/.test(t) === !!d.fox[i] && /大龍門/.test(t) === !!(kk.gold[i] || kk.crash[i]) && /二線貼合/.test(t) === !!d.glue[i]; if (!ok) out.push([i, t]); } refTitle(null); return out.slice(0, 3); });
    check(n + '：最近 200 根，狀態標（爆量和連幾根、轉強點、幾天燈、黃布林、三布林、九尾狐、二線貼合、樓梯趨勢、大龍門）都跟算出來的一樣', !zone.length, zone);
    const hue = await page.evaluate(() => { const B = currentChart.bars, out = []; let mix = 0; for (let i = B.length - 60; i < B.length; i++){ refTitle(i); const b = [...document.querySelectorAll('#regStrip .rt-c b')].slice(0, 9), at = b.findIndex((x) => x.textContent === B[i].open.toFixed(2)), got = b.slice(at, at + 4).map((x) => x.className), want = [B[i].open, B[i].high, B[i].low, B[i].close].map((v) => (v > B[i - 1].close ? 'up' : v < B[i - 1].close ? 'dn' : '')); if (new Set(want).size > 1) mix++; if (at < 0 || got.join() !== want.join()) out.push([i, got, want]); } refTitle(null); return { n: out.length, out: out.slice(0, 3), mix }; });
    check(n + '：開、高、低、收各自跟昨收比：高過的紅、低過的綠（不是四個都跟著漲跌一個顏色）', hue.n === 0 && hue.mix > 10, hue);
    const ap = await page.evaluate(() => { const kk = chartKitData(), d = refData(kk), i = d.dual.reduce((a, v, j) => (v ? j : a), -1); if (i < 0) return 'none'; refTitle(i); const e = [...document.querySelectorAll('#regStrip .rt-t')].find((x) => /雙助/.test(x.textContent)), r = e ? { t: e.textContent, b: getComputedStyle(e).borderStyle, tip: e.title } : null; refTitle(null); return r; });
    check(n + '：雙助漲（跌）標在標題列：跟其他狀態一樣的實線框，提示寫兩個條件（兩條紫線往上＋樓梯偏多）', !!ap && /雙助/.test(ap.t || '') && !/dashed/.test(ap.b) && /樓梯/.test(ap.tip) && !/近似|還沒定案/.test(ap.tip), ap);
    const du = await page.evaluate(() => { // 另外寫一份：月線（EMA20−SMA20）、季線（EMA50−SMA50）都比前一根大，而且 13 根那組樓梯在多方、21／34／55 至少一組在多方；空方反過來
      const kk = chartKitData(), d = refData(kk), C = currentChart.bars.map((b) => b.close), n = C.length, ema = (p) => { const o = []; let e = C[0]; C.forEach((c, i) => { e = i ? e + (c - e) * 2 / (p + 1) : c; o.push(e); }); return o; }, sma = (p) => C.map((c, i) => (i < p - 1 ? null : C.slice(i - p + 1, i + 1).reduce((a, x) => a + x, 0) / p)), gap = (p) => { const e = ema(p), m = sma(p); return C.map((c, i) => (m[i] === null ? null : e[i] - m[i])); }, st = (w) => { const o = [], B = currentChart.bars; let s = 0; C.forEach((c, i) => { if (i >= w){ const q = B.slice(i - w, i); if (c > Math.max(...q.map((b) => b.high))) s = 1; else if (c < Math.min(...q.map((b) => b.low))) s = -1; } o.push(s); }); return o; };
      const g2 = gap(20), g5 = gap(50), S = [13, 21, 34, 55].map(st), bad = [], cnt = [0, 0]; for (let i = 250; i < n; i++){ const u = g2[i] > g2[i - 1] && g5[i] > g5[i - 1], dn = g2[i] < g2[i - 1] && g5[i] < g5[i - 1], has = (k) => S[0][i] === k && S.slice(1).some((x) => x[i] === k), w = u && has(1) ? 1 : dn && has(-1) ? -1 : 0; if (w) cnt[w > 0 ? 0 : 1] += 1; if ((d.dual[i] || 0) !== w) bad.push([i, d.dual[i], w]); } return { n: bad.length, bad: bad.slice(0, 4), cnt }; });
    check(n + '：雙助漲（跌）＝月線、季線兩條差距都在往上（下），而且樓梯偏多（空）：第 250 根以後每一根都跟另外算的一樣', du.n === 0 && du.cnt[0] > 0 && du.cnt[1] > 0, du);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '副圖': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1890, 940), '&kver=ref'), s = await spy(page);
    const r = await page.evaluate(() => {
      const g = window.__g, k = chartKitData(), d = refData(k), cv = document.querySelector('.subp-wrap canvas'), x = cv.getContext('2d'), R = cv.width / cv.getBoundingClientRect().width, H = cv.height, at = (i, yy) => [...x.getImageData(Math.round(g.xAt(i) * R), Math.round(yy), 1, 1).data].slice(0, 3), bad = [];
      for (let i = 30; i < g.count; i++){ const gi = g.vStart + i, c = at(i, H * 0.985), z = d.zone[gi], f = d.first[gi], red = c[0] - c[1] > 20, grn = c[1] - c[0] > 20, dark = c[0] + c[1] + c[2] < 420; if (f ? !(dark && (f > 0 ? red : grn)) : z ? dark || (z > 0 ? !red : !grn) : red || grn) bad.push([gi, z, f, c]); }
      return { bad: bad.slice(0, 5), n: bad.length, val: (document.querySelector('.subp-val') || {}).innerText, sub: subpName('td4') };
    });
    check(n + '：多空趨勢＋首4天燈：底色、整條深色每一根都跟算出來的一樣，標「天燈數 N」', r.n === 0 && /天燈數 -?\d/.test(r.val || ''), r);
    await page.evaluate(() => kitVerSet('boll')); await page.waitForTimeout(400);
    const o = await page.evaluate(() => { const l = document.querySelector('.subp-over .subp-name,.subp-name,.subp-tag'); if (l) l.click(); const t = document.body.innerText; return { has: subpFits('td4') && SUBP_TOP.includes('td4'), t: /多空趨勢＋首4天燈/.test(t) }; });
    check(n + '：別的版本的副圖選單也選得到這一種', o.has, o);
    check(n + '：沒有 NaN、沒有程式錯誤', !s.bad.length && !errors.length, { b: s.bad, errors }); await context.close();
  },
  '各種圖': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1500, 900), '&kver=ref&tf=m5');
    const one = async (name, q, code, min, more) => { if (q !== null) await goto(page, q, code, min); const s = await spy(page), I = s.info; check(n + '・' + name + '：畫得出來、沒有 NaN、標題列沒有超出去', I.ver === 'ref' && I.count > 0 && !s.bad.length && !/NaN|undefined|Infinity/.test(I.ttl || '') && I.ttlOver <= 1 && I.axis && I.axis[1] + I.axis[3] <= I.H + 1, { b: s.bad, i: I }); if (more) more(s, I); return s; };
    await one('5 分K', null, null, 60, (s, I) => check(n + '・5 分K：有燈、有樓梯線，標題列寫到幾點幾分', s.lamp.length > 0 && /2026\/12\/04 五 13:25/.test(I.ttl), I.ttl));
    await one('週線', '&kver=ref&tf=week', '9901', 60);
    await one('月線', '&kver=ref&tf=month', '9901', 20);
    await one('加權指數（沒有量）', '&kver=ref', 'IDX_TAIEX', 60, (s, I) => check(n + '・加權指數：沒有量就不寫量、不寫成交量圖例', !/量 /.test(I.ttl) && !s.txt.some((t) => /成交量/.test(t[0])), I.ttl));
    await one('族群指數', '&kver=ref', 'ICX_ind_9901', 60, (s, I) => check(n + '・族群指數：量改寫成交值（億）', /成交值 [\d,.]+ 億/.test(I.ttl) && s.txt.some((t) => t[0] === '成交金額（億）'), I.ttl));
    // 2027-01-02：每一盤第一根的白色粗虛線。台指期 15:00 就開了，17:25 還在交易中，不可以再畫一條；股票期貨的夜盤 17:25 才開，照舊要畫
    const opens = () => page.evaluate(() => { const o = [], P = CanvasRenderingContext2D.prototype, st = P.stroke, mv = P.moveTo; let x = 0; P.moveTo = function(a, b){ x = a; return mv.apply(this, arguments); }; P.stroke = function(){ if (this.canvas.id === 'klineCanvas' && this.lineWidth === 6 && this.getLineDash().join() === '5,6') o.push(x); return st.apply(this, arguments); }; try { redrawAll(); } finally { P.stroke = st; P.moveTo = mv; }
      const g = currentChart.geom, vr = visibleRange(currentChart.bars.length), X = (i) => g.padLeft + g.plotW * (i + 0.5) / g.slots, at = (x) => { let k = 0; for (let i = 0; i < vr.count; i++) if (Math.abs(X(i) - x) < Math.abs(X(k) - x)) k = i; return new Date(currentChart.bars[vr.start + k].ts + 288e5).toISOString().slice(11, 16); }; return o.map(at).join(); });
    await goto(page, '&kver=ref&tf=m5', 'IDX_TXF', 60); const ot = await opens(); await goto(page, '&kver=ref&tf=m5', 'IDX_CDF', 60); const oc = await opens();
    check(n + '・台指期 5 分K：開盤虛線只有夜盤 15:00 和日盤 08:45，17:25 沒有；股票期貨的 17:25 照舊有', /15:00/.test(ot) && /08:45/.test(ot) && !/17:25/.test(ot) && /17:25/.test(oc), { ot, oc });
    await one('剛上市 6 根', '&kver=ref', '9903', 5);
    await one('40 根', '&kver=ref', '9905', 30);
    await one('價格完全不動', '&kver=ref', '9904', 30, (s) => check(n + '・價格完全不動：沒有燈、沒有 4天燈', !s.lamp.length && !s.txt.some((t) => t[0] === '4天燈'), s.lamp.length));
    check(n + '：全部沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '小格子': async (br, n) => {
    for (const [w, h, q, nm] of [[560, 430, '&compact=1&slots=1&tight=1', '2×2'], [372, 420, '&compact=1&slots=1&tight=1', '3×2'], [277, 420, '&compact=1&slots=1&tight=1', '3×2（1440 寬的螢幕）'], [1140, 880, '&compact=1&slots=1', '1×1'], [760, 760, '&compact=1&lite=1', '選股頁']]){
      const { context, page, errors } = await open(br, PC(w, h), '&kver=ref' + q), s = await spy(page), I = s.info;
      check(n + '・' + nm + ' ' + w + '×' + h + '：樓梯版、時間軸看得到、沒有切到（最下面不超出視窗）', I.ver === 'ref' && I.axis && I.axis[1] + I.axis[3] <= h + 1 && I.main[3] > h * 0.24, I);
      check(n + '・' + nm + '：整張圖沒有比格子寬（右邊的價位看得到）', I.main[0] + I.main[2] <= w + 1, [I.main, w]);
      check(n + '・' + nm + '：燈、標籤、價位框都在圖裡面', s.lamp.length > 0 && s.box.every((b) => b[0] >= I.L - 2 && b[0] + b[2] <= I.cssW + 1) && s.tag.every((t) => t[2] >= 0 && t[2] + t[4] <= I.cssW + 1), { b: s.box.slice(0, 5), t: s.tag });
      check(n + '・' + nm + '：沒有 NaN、沒有程式錯誤', !s.bad.length && !errors.length, { b: s.bad, errors }); await context.close();
    }
    { // 2027-01-02：最高、最低、最大量三個小框：後畫的會讓開前面畫好的；最大量怎麼放都會蓋到就不寫（高低價一定要寫）
      const { context, page, errors } = await open(br, PC(900, 700), '&kver=ref&compact=1&lite=1'), r = await page.evaluate(() => { const c = document.createElement('canvas').getContext('2d'), draw = (rects, opt) => { let t = 0; const ft = c.fillText; c.fillText = function(){ t++; return ft.apply(this, arguments); }; refBox(c, '12,345', 100, 50, '#333', 1, 5, 12, [], rects, 0, 300, opt); delete c.fillText; return t; }, a = [], n1 = draw(a), k = a.length; draw(a); const two = a.length === 2 && a[0][2] > a[1][0] && a[0][0] < a[1][2] && a[0][3] > a[1][1] && a[0][1] < a[1][3]; return { n1, k, two, skip: draw([[0, 0, 300, 100]], true), keep: draw([[0, 0, 300, 100]]) }; });
      check(n + '・價位小框：畫過的記著、第二個換一邊；最大量沒有地方放就不寫，最高最低照樣寫', r.n1 === 1 && r.k === 1 && !r.two && r.skip === 0 && r.keep === 1 && !errors.length, { r, errors }); await context.close(); }
    for (const [w, h, q] of [[277, 420, '&compact=1&slots=1&tight=1'], [560, 430, '&compact=1&slots=1&tight=1'], [846, 700, '&compact=1']]){   // 2027-01-02：最低價就在最後一根的時候，價位小框原本會蓋住最後一根的量
      const { context, page, errors } = await open(br, PC(w, h), '&kver=ref' + q, '9909'), r = await page.evaluate(() => { const P = CanvasRenderingContext2D.prototype, ft = P.fillText, rb = refBox, box = []; let last = null, on = false;
        window.refBox = function(c, t){ on = true; try { return rb.apply(this, arguments); } finally { on = false; } };
        P.fillText = function(t, x, y){ if (this.canvas.id === 'klineCanvas'){ const k = this.measureText(t).width, f = parseFloat((/([\d.]+)px/.exec(this.font) || [])[1]); if (on) box.push([x - k / 2 - 6, y - 1 - (f + 6) / 2, x + k / 2 + 6, y - 1 + (f + 6) / 2, t]); else if (t === refVolTxt(currentChart.bars[currentChart.bars.length - 1].volume)) last = [x - k / 2, y - f * 0.75, x + k / 2, y, t]; } return ft.apply(this, arguments); };
        try { redrawAll(); } finally { P.fillText = ft; window.refBox = rb; } return { last, box, hit: box.filter((b) => last && b[0] < last[2] - 1 && b[2] > last[0] + 1 && b[1] < last[3] - 1 && b[3] > last[1] + 1).map((b) => b[4]) }; });
      check(n + '・價位小框 寬 ' + w + '：最低價在最後一根時，不會蓋住最後一根的量（兩個都看得到）', !!r.last && r.box.length >= 2 && !r.hit.length && !errors.length, { r, errors }); await context.close(); }
    { // 2027-01-02：八百多寬的圖、五位數的指數：第一行（日期到轉換）自己就比框寬，「轉換」原本被切掉半個數字
      const { context, page, errors } = await open(br, PC(846, 782), '&kver=ref&compact=1', '9907'), r = await page.evaluate(() => { const e = document.getElementById('regStrip'), R = e.getBoundingClientRect(), k = [...e.querySelectorAll('.rt-c,.rt-t,.rt-n')].filter((x) => x.offsetParent).map((x) => [x.textContent, Math.round(x.getBoundingClientRect().right - R.right)]); return { cls: e.className, k, h: R.height }; });
      check(n + '・標題列 寬 846、五位數：第一行每一塊都整塊看得到（日期、開高低收、漲跌、量、支撐壓力都在）', r.k.length >= 5 && r.k.every((x) => x[1] <= 0) && /開 /.test(r.k.map((x) => x[0]).join()) && /支撐|壓力/.test(r.k.map((x) => x[0]).join()) && !errors.length, { r, errors }); await context.close(); }
    for (const w of [760, 888, 1240, 1890]){   // 標題列：狀態標全亮＋交易條件最多顆，也不可以有一排被切掉一半
      const { context, page, errors } = await open(br, PC(w, 800), '&kver=ref&compact=1&lite=1');
      const r = await page.evaluate(() => {
        stockFlags['9901'] = { marginable: true, shortable: true, dayTrade: 'yes', attention: true, disposition: false }; const d = refData(chartKitData()), n = currentChart.bars.length; ['ybl', 'tri', 'fox', 'glue', 'one', 'dual', 'zone', 'boom', 'turn'].forEach((k) => { d[k][n - 1] = 1; }); d.cnt[n - 1] = 4; chartKitData().gold[n - 1] = true;
        refTitle(null); const e = document.getElementById('regStrip'), b = e.getBoundingClientRect(), k = [...e.querySelectorAll('.rt-c,.rt-t,.rt-n,.flag-pill')].map((x) => x.getBoundingClientRect());
        return { cls: e.className, h: Math.round(b.height), n: k.length, fl: e.querySelectorAll('.flag-pill').length, bad: k.filter((q) => q.top < b.top || q.bottom > b.bottom || q.right > b.right + 0.5).length };
      });
      check(n + '・標題列 寬 ' + w + '：狀態標全亮、交易條件都在，沒有一顆被切掉', r.fl >= 4 && r.n >= 10 && !r.bad && !errors.length, { r, errors }); await context.close();
    }
  },
  '設定': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1500, 900), '&kver=ref');
    const R = await page.evaluate(() => {
      const w = () => document.getElementById('maControls'), cv = () => document.getElementById('klineCanvas'), hs = () => { const c = cv(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 7; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7) | 0; return h + '|' + document.getElementById('regStrip').hidden; };
      renderSettingsPanel(); redrawAll(); const b0 = hs(), out = [], kinds = REF_OWN_KEYS.map((k) => 'rsio-' + k[0]).concat(Object.keys(REF_ADD_DEF).map((k) => 'rsia-' + k), ['rsia-kijun', 'rsia-boll3', 'l3-on']);
      const set = (k, v) => { const e = w().querySelector('[data-kind="' + k + '"]'); e.checked = v; e.dispatchEvent(new Event('change', { bubbles: true })); redrawAll(); renderSettingsPanel(); };
      for (const k of kinds){ const e = w().querySelector('[data-kind="' + k + '"]'); if (!e){ out.push([k, '沒有這一項']); continue; } const was = e.checked; set(k, !was); const s1 = hs(), kept = w().querySelector('[data-kind="' + k + '"]').checked === !was; set(k, was); const s2 = hs(); if (s1 === b0 || !kept || s2 !== b0) out.push([k, was, s1 !== b0, kept, s2 === b0]); }
      return { out, n: kinds.length, on: REF_OWN_KEYS.every((k) => rsiOpt(k[0]) === !k[4]), off: REF_OWN_KEYS.filter((k) => k[4]).map((k) => k[0]).join() };
    });
    check(n + '：' + R.n + ' 項每一項關掉（打開）圖都會變、記得住、切回來跟原本一樣；自己的項目內定都開，只有「5」關', !R.out.length && R.on && R.off === 'god5', R);
    const o = await page.evaluate(() => { const v = {}; ['boll', 'wen', 'rsi', 'all', 'v1'].forEach((k) => { v[k] = 0; }); renderSettingsPanel(); const e = document.querySelector('#maControls [data-kind="rsia-cloud"]'); e.checked = false; e.dispatchEvent(new Event('change', { bubbles: true })); kitVerSet('wen'); redrawAll(); const w = kitEff().cloud; kitVerSet('ref'); redrawAll(); const r = kitEff().cloud; return { w, r }; });
    check(n + '：在樓梯版關掉雲帶，蔡老師版的雲帶照樣開著（各記各的）', o.w === true && o.r === false, o);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '手機iPad': async (br, n) => {
    for (const [nm, d] of [['iPhone', devices['iPhone 13']], ['iPad', devices['iPad (gen 7)']], ['iPad 橫', devices['iPad Pro 11 landscape']]]) for (const q of ['', '&kver=ref', '&mobile=1']){
      const { context, page, errors } = await open(br, d, q, '9901', q ? null : { chartKitVer: 'wen' }), r = await page.evaluate(() => ({ v: kitVerKey(), ls: localStorage.getItem('chartKitVer'), mig: localStorage.getItem('kitRefMig'), body: document.body.classList.contains('kit-ref'), ok: kitVerValid('ref'), l: !!chartKitData().lantern, t: /樓梯版/.test(document.body.innerText), bars: currentChart.bars.length }));
      check(n + '・' + nm + (q ? '（' + q.slice(1) + '）' : '（以前記住蔡老師版）') + '：沒有樓梯版、不換掉記住的版本、日線照舊 365 根', r.v === (q ? 'boll' : 'wen') && (q || r.ls === 'wen') && !r.mig && !r.body && !r.ok && !r.l && !r.t && r.bars <= 365 && !errors.length, { r, errors }); await context.close();
    }
  },
  '其他五版': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1500, 900), '&kver=boll');
    for (const v of ['boll', 'wen', 'rsi', 'all', 'v1']){ await goto(page, '&kver=' + v); const s = await spy(page), I = s.info; check(n + '・' + v + '：沒有用到樓梯版的畫法（燈、標籤、成交量、標題列、時間軸都沒有）、日線照舊 365 根', I.ver === v && !I.lantern && !s.lamp.length && !s.tag.length && !I.axis && !/乖離／均線/.test(I.ttl || '') && I.n <= 365 && !s.txt.some((t) => t[0] === '天燈樓梯'), I); }
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
};
(async () => {
  html = await renderHome(); if (!ONLY || '規則'.includes(ONLY)) ruleCheck();
  const server = await startServer(), br = await chromium.launch();
  try { for (const [name, fn] of Object.entries(T)) if (!ONLY || name.includes(ONLY)){ try { await fn(br, name); } catch (e){ check(name + '：跑得完', false, String((e && e.stack) || e).slice(0, 500)); } } }
  finally { await br.close(); server.close(); }
  const bad = results.filter((x) => !x).length; console.log('\n' + (bad ? '❌ ' + bad + ' 項沒過' : '✅ 全部通過') + '（' + (results.length - bad) + '／' + results.length + '）'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
