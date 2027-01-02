require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
// 選股頁「📊 排行圖表」（2027-01-02 使用者要做成圖、有圖表的千張大戶排行）：名單怎麼排、門檻、看以前那幾週、盤中、四格、走勢小圖、大圖、存成圖片、手機 iPad、Worker 兩條路。
// 不連線上：本機小伺服器開 /pick，全部是假資料（代號 91xx 是編的）；預期的名單由這支自己另外算一次。
// 跑法：node build/assemble.js && node scripts/pick_rank_check.js      （要有 Playwright＋Chromium）
//   PART=p 電腦、PART=m 手機和 iPad、PART=w 只測 Worker（不用瀏覽器）；沒給＝全部。SHOT=/某個/資料夾 會另外存圖
'use strict';
const http = require('http'), path = require('path'), { pathToFileURL } = require('url');
const PART = process.env.PART || '', part = (x) => !PART || PART.includes(x);
let pass = 0, fail = 0;
function check(name, ok, detail){ if (ok){ pass++; console.log('PASS  ' + name); } else { fail++; console.log('FAIL  ' + name + (detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 1100))); } }
const r2 = (x) => Math.round(x * 100) / 100;

// ── 假資料：14 週、60 檔；每週的持股比例、戶數、那一天的量和收盤 ──
const W = ['2026-12-31', '2026-12-24', '2026-12-18', '2026-12-11', '2026-12-04', '2026-11-27', '2026-11-20', '2026-11-13', '2026-11-06', '2026-10-30', '2026-10-22', '2026-10-16', '2026-10-08', '2026-10-02'];
const N = 60, S = [];
for (let i = 0; i < N; i++){
  const pct = W.map((_, w) => r2(30 + (i % 7) * 4 + Math.sin(i * 1.3 + w * 0.9) * 3 + Math.cos(i * 0.7 + w * 2.1) * 1.7)), n = W.map((_, w) => 8 + (i % 11) * 3 + Math.round(Math.sin(i * 0.9 + w * 1.7) * 3));
  const px = W.map((_, w) => r2(60 + i * 3 + Math.sin(i * 2.1 + w * 1.1) * 8)), vol = W.map((_, w) => 200 + ((i * 37 + w * 91) % 50) * 60);
  S.push({ c: String(9101 + i), nm: '測試' + '甲乙丙丁戊己庚辛壬癸'[i % 10] + i, pct, n, px, vol, day: r2(Math.sin(i * 1.9) * 9) });
}
// 幾個特別的
S[0].pct[0] = S[0].pct[1] + 20; S[0].vol[0] = 499;        // 增最多，可是量差一張
S[1].pct[0] = S[1].pct[1] + 15; S[1].vol[0] = 500;        // 剛好 500 張：要列
S[2].pct[0] = S[2].pct[1] + 18; S[2].noBar = true;        // 興櫃（沒有日K、沒有量）：不列
S[3].pct[1] = null; S[3].n[1] = null;                      // 上一週沒有資料：沒有「較上週」，不能排
S[4].pct = S[4].pct.map((v, w) => (w < 3 ? [50, 42, 39][w] : null)); S[4].n = S[4].n.map((v, w) => (w < 3 ? 9 - w : null)); S[4].vol[0] = 9000;   // 三週前才有：連增 2 週、走勢只有三點
S[5].pct = W.map((_, w) => r2(w ? 40 - w : 46)); S[5].vol[0] = 8000;   // 一路增加：連增 13 週
S[6].px[0] = 88; S[6].px[1] = 80; S[6].pct[0] = S[6].pct[1] + 9; S[6].vol[0] = 3000;
S[7].pct[0] = 44.55; S[7].pct[1] = 36; S[7].vol[0] = 5000;   // 剛好半格：44.55 要寫 44.6
S[8].nm = '測試很長的名字-創'; S[8].n[0] = 1234; S[8].n[1] = 1111; S[8].pct[0] = 88.88; S[8].pct[1] = 77.77; S[8].vol[0] = 9000; S[8].px = S[8].px.map((v) => Math.round(v * 12));   // 字最長的一檔：中間那種寬度最容易疊到
const by = Object.fromEntries(S.map((s) => [s.c, s])), LAST = '2026-12-31', LIVE = '2027-01-04';
const FUT = S.filter((s, i) => i % 3 === 1).map((s) => s.c);
const trim = (a) => { const b = a.slice(); while (b.length && b[b.length - 1] === null) b.pop(); return b; };
const HIST = (lv) => ({ status: 'ok', lv, weeks: W, rows: Object.fromEntries(S.map((s) => [s.c, [trim(s.pct.map((v) => (v === null ? null : lv === 1000 ? v : r2(Math.min(99, v + 20 + (Number(s.c) % 5)))))), trim(s.n)]])) });
const closesOf = (d) => { const i = W.indexOf(d); return i; };
const DC = (ds) => { const d = [...new Set(ds.map((x) => (x === 'last' ? LAST : x)))].sort().reverse(); return { status: 'ok', dates: d, count: N, rows: Object.fromEntries(S.filter((s) => !s.noBar).map((s) => [s.c, [d.map((x) => s.px[closesOf(x)]), d.map((x) => s.vol[closesOf(x)])]])) }; };
const TX = W.map((d, i) => ({ ts: d + 'T00:00:00+08:00', open: 1, high: 1, low: 1, close: r2(28000 + Math.sin(i) * 900), volume: 1 })).reverse();
const tx = (d) => TX.find((b) => b.ts.startsWith(d)).close;
const BF = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'mur', 'src', 'brk', 'oc', 'vol1', 'chg1', 'chg5'];
const band = (live) => ({ status: 'ok', date: live ? LIVE : LAST, prevDate: live ? LAST : '2026-12-30', live, session: live, asOf: null, fields: BF, rows: S.filter((s) => !s.noBar).map((s) => [s.c, s.nm, live ? r2(s.px[0] * (1 + s.day / 100)) : s.px[0], s.day, live ? 50 : s.vol[0], 900, 1, 1, 1, 0.1, 10, 1, 0, 1, 1, 'k', null, 0.1, 1000, 0.5, 1]) });
const XN = ['大族群', '散熱模組', '千元', '連接器'], XM = [[0, 24], [10, 18], [0, 50], [30, 36]];
const XQ = { source: '測試', updated: '2026-12-05', indices: XN.map((n, i) => ({ name: n + '指標', code: 'I9000' + (10 + i), members: S.slice(XM[i][0], XM[i][1]).map((s) => ({ code: s.c, name: s.nm })), ref: { date: '2026-12-04', close: 5000 + i, prev: 4990 } })) };
const CHAIN = { source: '測試', updated: '2026-12-03', names: Object.fromEntries(S.map((s) => [s.c, s.nm])), industries: [{ id: 'T000', name: '測試半導體', nodes: [{ id: 'T100', name: '測試設備(如甲、乙、丙丁戊己庚辛)', pos: '上游', codes: S.slice(0, 40).map((s) => s.c) }, { id: 'T200', name: '測試設計', pos: '中游', codes: S.slice(40).map((s) => s.c) }] }] };
const BARS = () => { const o = []; const d = new Date(LAST + 'T00:00:00Z'); while (o.length < 160){ const w = d.getUTCDay(); if (w && w !== 6) o.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1); } return o.reverse().map((t, i) => { const c = r2(100 + 10 * Math.sin(i / 9)); return { ts: t + 'T00:00:00+08:00', open: c, high: c + 1, low: c - 1, close: c, volume: 5000 + i }; }); };

// ── 這支自己算的名單 ──
function want(o){   // { w 第幾週, dir, by, top, vol, lv, fut, live }
  const H = HIST(o.lv || 1000).rows, sg = o.dir === 'd' ? -1 : 1, L = [];
  for (const s of S){
    if (s.noBar) continue; const r = H[s.c], g = (a, i) => (a[i] === undefined ? null : a[i]), p = g(r[0], o.w), q = g(r[0], o.w + 1), n = g(r[1], o.w), m = g(r[1], o.w + 1); if (p === null || s.vol[o.w] < Math.max(1, o.vol)) continue;
    let rp = 0; for (let k = o.w; ; k++){ const a = g(r[0], k), b = g(r[0], k + 1); if (a === null || b === null || a === b) break; const z = Math.sign(a - b); if (rp && Math.sign(rp) !== z) break; rp += z; }
    L.push({ c: s.c, pct: p, n, d: q === null ? null : r2(p - q), h: m === null ? null : n - m, rp, wk: (s.px[o.w] / s.px[o.w + 1] - 1) * 100, af: o.live ? (s.px[0] * (1 + s.day / 100) / s.px[o.w] - 1) * 100 : o.w ? (s.px[0] / s.px[o.w] - 1) * 100 : null });
  }
  const k = o.by || 'd', g2 = k === 'n' || k === 'pct' ? 1 : sg, tie = { d: ['pct'], h: ['d', 'pct'], rp: ['d', 'pct'], n: ['pct'], pct: ['n'] }[k], v = (x, f) => (f === 'pct' || f === 'n' ? 1 : sg) * (x[f] === null ? -1e6 * sg : x[f]);
  return L.filter((x) => x[k] !== null && g2 * x[k] > 0 && (!o.fut || FUT.includes(x.c))).sort((a, b) => v(b, k) - v(a, k) || v(b, tie[0]) - v(a, tie[0]) || (tie[1] ? v(b, tie[1]) - v(a, tie[1]) : 0) || (a.c < b.c ? -1 : 1)).slice(0, o.top || 10);
}
const p1 = (v) => (Math.floor(v * 10 + 0.5 + 1e-9) / 10).toFixed(1) + '%';   // 四捨五入（toFixed 遇到剛好半格會往下掉）
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, P = (v, d) => (Number(v.toFixed(d)) > 0 ? '+' : '') + v.toFixed(d) + '%';

let html = '', base = '', log = [], mode = '';   // mode：'' 收盤後、live 盤中、noclose 全市場收盤讀不到、empty 大戶每週的表還沒有
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost'), p = u.pathname, q = (k) => u.searchParams.get(k), J = (x, c) => { res.writeHead(c || 200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); };
  log.push(p + u.search);
  if (p === '/' || p === '/pick'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); return res.end(html); }
  if (p === '/ic-chain.json') return J(CHAIN);
  if (p === '/xq-ic.json') return J(XQ);
  if (p === '/api/holder-board') return J(mode === 'empty' ? { status: 'empty' } : q('hist') === '1' ? HIST(Number(q('lv'))) : { status: 'empty' });
  if (p === '/api/day-closes') return mode === 'noclose' ? J({ status: 'error' }, 502) : J(DC(q('dates').split(',')));
  if (p === '/api/idx-bars/taiex') return J({ status: 'ok', id: 'taiex', interval: '1d', bars: TX });
  if (p === '/api/band-board') return J(q('date') ? { status: 'none' } : band(mode === 'live'));
  if (p === '/api/stock-models') return J({ status: 'ok', asOf: LAST, date: LAST, models: [], coverage: { instLast: LAST } });
  if (p.startsWith('/api/bars1d/')) return J({ status: 'ok', bars: BARS() });
  if (p.startsWith('/api/')) return J({});
  res.writeHead(404); res.end('');
});
async function open(br, o){
  const cx = await br.newContext(Object.assign({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.dv || {}, o.cx || {})), page = await cx.newPage(), errors = [];
  page.setDefaultTimeout(9000); page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 400)));
  await page.route('**/*', (r) => (/^(blob|data):/.test(r.request().url()) || r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await cx.addInitScript((a) => { try { localStorage.setItem('guideSeen', '1'); if (!localStorage.getItem('t_seed')){ localStorage.setItem('t_seed', '1'); Object.keys(a).forEach((k) => localStorage.setItem(k, a[k])); } } catch (_){} }, o.seed || {});
  await page.clock.install({ time: new Date(o.now || '2027-01-02T12:00:00+08:00') });
  await page.goto(base + '/pick', { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  const E = (f, a) => page.evaluate(f, a), K = { cx, page, errors, E };
  await page.waitForFunction(() => { try { return SPK.on && BND.now && SPI.list; } catch (_){ return false; } });
  await E((fut) => { fut.forEach((c) => { stockFlags[c] = { hasStockFutures: true, hasMiniStockFutures: false }; }); }, FUT);
  K.nap = (n) => page.waitForTimeout(n);
  K.ready = () => page.waitForFunction(() => { try { return RKC.V && RKC.V.rows && !RKC.V.noWk && RKC.tx.d && cmIcMap && !RKC.soonT; } catch (_){ return false; } });
  K.go = async () => { await E(() => document.querySelector('#spkSide [data-rkc-on]').click()); await K.ready(); await K.nap(120); };
  K.put = async (k, v) => { await E(([k, v]) => { const s = k === 'wk' ? document.getElementById('rkcWk') : document.querySelector('#rkcCt [data-rkc-sel="' + k + '"]'); if (s){ s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); } else document.querySelector('#rkcCt [data-rkc-k="' + k + '"][data-rkc-v="' + v + '"]').click(); }, [k, v]); await K.nap(160); await K.ready(); await K.nap(60); };
  K.list = () => E(() => [...document.querySelectorAll('#rkcLs .rkc-r[data-rkc-c]')].map((r) => { const t = (q) => { const x = r.querySelector(q); return x ? x.textContent.replace(/\s+/g, '') : null; }; return { c: r.dataset.rkcC, no: t('.no'), nm: t('.nm b'), px: t('.px b'), pc: t('.px small'), wk: t('.wg b'), pct: t('.pc b'), d: t('.dd b'), h: t('.hh b'), n: t('.hh small'), rp: t('.rp b'), af: t('.af b'), th: t('.th b'), tb: t('.th small'), pts: ((r.querySelector('.sp path') || { getAttribute: () => '' }).getAttribute('d') || '').split(/[ML]/).length - 1 }; }));
  K.txt = (q) => E((q) => { const x = document.querySelector(q); return x ? x.innerText.replace(/\s+/g, ' ').trim() : null; }, q);
  K.shot = async (n) => { if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/' + n + '.png' }); };
  return K;
}
const same = (L, X) => L.length === X.length && L.every((r, i) => { const x = X[i], h = (v) => (v === null ? '—' : (v > 0 ? '+' : '') + v + '戶'); return r.c === x.c && r.no === String(i + 1) && r.pct === p1(x.pct) && r.d === (x.d === null ? '—' : P(x.d, 2)) && r.h === h(x.h) && r.n === '共' + x.n.toLocaleString('en-US') + '戶' && r.rp === (x.rp ? (x.rp > 0 ? '連增' : '連減') + Math.abs(x.rp) + '週' : '—') && r.wk === P(x.wk, 1) && r.af === (x.af === null ? null : P(x.af, 1)); });
const diff = (L, X) => ({ 畫面: L.slice(0, 4), 預期: X.slice(0, 4), 代號: [L.map((r) => r.c).join(), X.map((x) => x.c).join()] });
// 每一列裡面的字不能疊在一起、不能跑出那一列，股名不能切掉
const fit = (K) => K.E(() => { const bad = []; document.querySelectorAll('#rkcLs .rkc-r').forEach((r, i) => { if (!r.offsetParent) return; const nb = r.querySelector('.nm b'); if (nb && nb.scrollWidth > nb.clientWidth + 1 && getComputedStyle(nb).overflow === 'hidden') bad.push([i, nb.textContent, '股名切掉']); const R = r.getBoundingClientRect(), b = [...r.querySelectorAll('b,small,svg,.no')].filter((x) => x.getClientRects().length && (x.textContent.trim() || x.tagName === 'svg')).map((x) => { const g = document.createRange(); g.selectNodeContents(x); const q = x.tagName === 'svg' || x.matches('.no') ? x.getBoundingClientRect() : g.getBoundingClientRect(), z = x.getBoundingClientRect(); return { t: x.textContent.slice(0, 10) || x.tagName, l: q.left, r: Math.min(q.right, Math.max(z.right, q.left)), a: q.top, b: q.bottom }; }); b.forEach((x, k) => { if (x.l < R.left - 1 || x.r > R.right + 1) bad.push([i, x.t, '超出']); for (let j = k + 1; j < b.length; j++){ const y = b[j]; if (x.l < y.r - 1 && y.l < x.r - 1 && x.a < y.b - 4 && y.a < x.b - 4) bad.push([i, x.t, y.t]); } }); }); const c = document.getElementById('rkcSc'); return { bad: bad.slice(0, 6), sw: c.scrollWidth - c.clientWidth, pg: document.documentElement.scrollWidth - innerWidth }; });
const okFit = (f) => !f.bad.length && f.sw <= 0 && f.pg <= 0;
// 存成圖片：把畫上去的每一段字記下來，看同一列有沒有疊到、有沒有超出
const paint = (K) => K.E(() => { const T = [], C = CanvasRenderingContext2D.prototype, f = C.fillText; C.fillText = function (t, x, y){ const w = this.measureText(t).width, l = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x; T.push({ t, l, r: l + w, y, px: parseInt(this.font.match(/(\d+)px/)[1], 10) }); return f.apply(this, arguments); };
  let cv; try { cv = rkcPaint(); } finally { C.fillText = f; }
  const bad = []; T.forEach((a, i) => { if (a.l < 8 || a.r > cv.width - 8 || a.y > cv.height) bad.push([a.t, '超出']); for (let j = i + 1; j < T.length; j++){ const b = T[j]; if (Math.abs(a.y - b.y) < (a.px + b.px) * 0.45 && a.l < b.r + 3 && b.l < a.r + 3) bad.push([a.t, b.t]); } });
  return { bad: bad.slice(0, 6), n: T.length, w: cv.width, h: cv.height, txt: T.map((x) => x.t).join('|') }; });

async function pc(br){
  let K = await open(br, {});
  const top = await K.E(() => [...document.querySelectorAll('#spkSide button')].map((b) => b.innerText.trim()));
  check('最上面那一排：「大盤產業」右邊多一顆「📊 排行圖表」', top.length === 4 && top[2] === '大盤產業' && top[3] === '📊 排行圖表', top);
  const code0 = await K.E(() => SPK.code); log = []; await K.go(); await K.shot('rank-pc-1');
  const q0 = log.filter((x) => /holder-board|day-closes|idx-bars\/taiex\?/.test(x));
  check('打開只問三份：大戶每週的表、那兩天的收盤、加權日K，各一次', q0.length === 3 && q0.includes('/api/holder-board?lv=1000&hist=1') && q0.includes('/api/day-closes?dates=last,2026-12-31,2026-12-24'), q0);
  check('打開：那一顆亮著、條件和名單收起來、左邊的圖不動', await K.E((c) => document.querySelector('#spkSide .on').dataset.rkcOn === '1' && document.querySelectorAll('#spkSide .on').length === 1 && !document.getElementById('spkSel').offsetParent && !document.getElementById('sdxPane').offsetParent && SPK.code === c, code0));
  let L = await K.list(), X = want({ w: 0, vol: 500 });
  check('千張大戶週增幅前 10：名次、持股、較上週、戶數、連幾週、週漲都跟另外算的一樣', same(L, X), diff(L, X));
  const cs = L.map((r) => r.c); check('量差一張（499）、興櫃（沒有量）、上一週沒資料的不列；剛好 500 張的有列', !cs.includes('9101') && !cs.includes('9103') && !cs.includes('9104') && cs.includes('9102'), cs);
  const t = await K.txt('#rkcHd'), a = avg(X.map((x) => x.wk)), b = (tx(W[0]) / tx(W[1]) - 1) * 100, up = X.filter((x) => x.wk > 0).length;
  check('標題：千張大戶 週增幅前 10 大、哪一天的集保、量門檻', t.includes('千張大戶 週增幅前 10 大') && t.includes('12/31 集保週報・當天成交 500 張以上'), t);
  check('那一週的平均、比大盤多幾個百分點、幾檔漲', t.includes('那一週（12/24～12/31）平均 ' + P(a, 2)) && t.includes('比大盤（' + P(b, 2) + '）' + (a >= b ? '多' : '少') + ' ' + Math.abs(a - b).toFixed(2) + ' 個百分點') && t.includes(up === 10 ? '10 檔都漲' : up + ' 檔漲、' + (10 - up) + ' 檔沒漲'), [t, a, b, up]);
  const s6 = L.find((r) => r.c === '9107'); check('週漲用那兩個集保日的收盤：80 → 88 是 +10.0%', s6 && s6.wk === '+10.0%', s6);
  check('左邊還沒有圖：提示寫「點排行裡的股票」', (await K.txt('#spkHint')).startsWith('點排行裡的股票'), await K.txt('#spkHint'));
  check('最新那一週、還沒有新的交易日：沒有「之後」那一欄', L.every((r) => r.af === null));
  const bx = await K.E(() => [...document.querySelectorAll('#rkcBx .sdx-c')].map((c) => [c.querySelector('h4').textContent].concat([...c.querySelectorAll('button')].map((b) => b.dataset.rkcC + b.querySelector('b').textContent)))), T3 = (k) => X.map((x, i) => [x, i]).filter((x) => x[0][k] > 0).sort((p, q) => q[0][k] - p[0][k] || p[1] - q[1]).slice(0, 3).map((x) => x[0]);
  const wb = [['持股增幅前三'].concat(T3('d').map((x) => x.c + P(x.d, 2))), ['戶數增加前三'].concat(T3('h').map((x) => x.c + '+' + x.h + ' 戶')), ['連增週數前三'].concat(T3('rp').map((x) => x.c + x.rp + ' 週')), ['總戶數前三'].concat(T3('n').map((x) => x.c + x.n.toLocaleString('en-US') + ' 戶'))];
  check('四格：持股增幅、戶數增加、連增週數、總戶數，都是這 10 檔裡面的前三', JSON.stringify(bx) === JSON.stringify(wb), [bx, wb]);
  check('題材：「千元」這種照股價分的不寫、產業鏈括號裡的舉例不寫', !/千元/.test(t + L.map((r) => r.th + r.tb).join()) && L.some((r) => r.tb === '測試設備' || r.th === '測試設備') && !L.some((r) => /[（(]/.test(r.th + r.tb)) && /最多題材/.test(t), L.map((r) => r.th + '/' + r.tb));
  check('走勢小圖：最近 12 週；三週前才有資料的只畫三點', L.filter((r) => r.c !== '9105').every((r) => r.pts === 12) && (L.find((r) => r.c === '9105') || {}).pts === 3, L.map((r) => r.c + ':' + r.pts));
  check('黃底標的是這份名單裡最高的', await K.E((X) => { const R = [...document.querySelectorAll('#rkcLs .rkc-r[data-rkc-c]')], m = (q) => R.filter((r) => r.querySelector(q + '.mx')).map((r) => r.dataset.rkcC).join(), mx = (k) => { const z = Math.max(...X.map((x) => x[k])); return X.filter((x) => x[k] === z).map((x) => x.c).join(); }; return m('.pc b') === mx('pct') && m('.hh b') === mx('h') && m('.hh small') === mx('n') && m('.rp b') === mx('rp'); }, X));
  for (const w of [1920, 1440, 1280, 1100]){ await K.page.setViewportSize({ width: w, height: 900 }); await K.nap(150); const f = await fit(K); check('電腦寬 ' + w + '：每一列的字不疊、不超出', okFit(f), f); }
  await K.page.setViewportSize({ width: 1600, height: 900 }); await K.nap(100);
  // 中間那條拖到任何一個寬度：字最長的那一檔（總戶數四位數、多三位數）也不能疊
  const sweep = async () => { const o = []; for (let w = 320; w <= 960; w += 16){ await K.E((w) => { document.querySelector('#spkPage .spk-body').style.gridTemplateColumns = 'minmax(300px,1fr) 10px minmax(0,' + w + 'px)'; }, w); await K.nap(15); const f = await fit(K); if (!okFit(f)) o.push([w, f]); } await K.E(() => { document.querySelector('#spkPage .spk-body').style.gridTemplateColumns = ''; }); return o; };
  let sw = await sweep(); check('右邊從 320 拖到 960：字不疊、股名不切掉', !sw.length && cs.includes('9109'), [sw.length, sw.slice(0, 3)]);
  check('持股 44.55% 寫 44.6%（四捨五入），存成的圖片也一樣', (L.find((r) => r.c === '9108') || {}).pct === '44.6%' && /\|44\.6%\|/.test((await paint(K)).txt), [L.find((r) => r.c === '9108')]);
  // 下拉真的停著（滑鼠、鍵盤點進去換）：上面那一排馬上跟著換
  const dirN = () => K.E(() => document.querySelectorAll('#rkcCt [data-rkc-k="dir"]').length), dn = []; for (const v of ['n', 'd']){ await K.page.focus('#rkcCt [data-rkc-sel="by"]'); await K.page.selectOption('#rkcCt [data-rkc-sel="by"]', v); dn.push(await dirN()); } check('用下拉換排法：「增加／減少」馬上收起來、馬上回來', dn.join() === '0,2', dn);
  // 盤中價錢一跳整張重畫：大圖、捲動、鍵盤停的那一檔都留著
  await K.page.setViewportSize({ width: 1600, height: 520 }); await K.E(() => document.querySelector('#rkcLs [data-rkc-big="9106"]').click()); await K.nap(120);
  const keep = await K.E(() => { const s = document.getElementById('rkcSc'), g = () => [Math.round(s.scrollTop), document.querySelector('#rkcBig .rd').innerText.replace(/\s+/g, ''), (document.activeElement.dataset || {}).rkcC || '']; const r = document.querySelector('#rkcBig svg').getBoundingClientRect(); rkcHover(r.left + 200); const q = document.querySelector('#rkcLs .rkc-r[data-rkc-c="9106"]'); q.focus({ preventScroll: true }); s.scrollTop = s.scrollHeight; const a = g(), old = document.querySelector('#rkcLs .rkc-r[data-rkc-c="9106"] .px b').textContent, m = new Map(BND.now.rows); window.T_b = BND.now; m.set('9106', Object.assign({}, m.get('9106'), { price: 77.5 })); BND.now = Object.assign({}, BND.now, { rows: m }); rkcRender(); const b = g(); return { a, b, old, now: document.querySelector('#rkcLs .rkc-r[data-rkc-c="9106"] .px b').textContent }; });
  check('價錢變了重畫：捲動的位置、大圖看的那一週、鍵盤停的那一檔都沒跑掉', keep.old !== keep.now && keep.a[0] > 100 && !keep.a[1].startsWith('12/31') && keep.a[2] === '9106' && JSON.stringify(keep.a) === JSON.stringify(keep.b), keep);
  await K.E(() => { document.querySelector('#rkcLs [data-rkc-big="9106"]').click(); BND.now = window.T_b; rkcRender(); }); await K.page.setViewportSize({ width: 1600, height: 900 }); await K.nap(100);
  // 各種換法
  const mxT = async () => (await K.txt('#rkcFt')).split('。')[0], mu = await mxT();
  for (const [nm, k, v, o] of [['減少', 'dir', 'd', { dir: 'd' }], ['減少前 20', 'top', '20', { dir: 'd', top: 20 }], ['減少、照戶數', 'by', 'h', { dir: 'd', top: 20, by: 'h' }], ['減少、照連減週數', 'by', 'rp', { dir: 'd', top: 20, by: 'rp' }], ['總戶數前 20', 'by', 'n', { top: 20, by: 'n' }], ['總持股前 20', 'by', 'pct', { top: 20, by: 'pct' }], ['總持股前 30', 'top', '30', { top: 30, by: 'pct' }], ['連增週數前 30', 'by', 'rp', { top: 30, by: 'rp' }], ['量 1,000 張', 'vol', '1000', { top: 30, by: 'rp', vol: 1000 }], ['不限量', 'vol', '0', { top: 30, by: 'rp', vol: 0 }]]){
    await K.put(k, v); L = await K.list(); X = want(Object.assign({ w: 0, vol: 500 }, o)); check('換成' + nm + '：名單跟另外算的一樣', same(L, X), diff(L, X));
    if (nm === '減少') check('黃底的說明：減少的名單講清楚是減最多的', mu === '黃底＝這份名單裡最高的' && /減最多/.test(await mxT()), [mu, await mxT()]);
  }
  check('總戶數、總持股沒有增減兩個方向：那一組按鈕收起來', await (async () => { await K.put('by', 'n'); const z = await K.E(() => !document.querySelector('#rkcCt [data-rkc-k="dir"]')); await K.put('by', 'd'); return z && await K.E(() => !!document.querySelector('#rkcCt [data-rkc-k="dir"]')); })());
  await K.put('vol', '500'); await K.put('top', '10'); log = []; await K.put('lv', '800'); L = await K.list(); X = want({ w: 0, vol: 500, lv: 800 });
  check('換成 800 張大戶：多問那一份，標題和名單跟著換', same(L, X) && log.includes('/api/holder-board?lv=800&hist=1') && (await K.txt('#rkcHd h3')) === '800 張大戶 週增幅前 10 大', [log, diff(L, X)]);
  await K.put('lv', '1000');
  await K.E(() => document.querySelector('#rkcLs .rkc-r.h [data-rkc-v="h"]').click()); await K.nap(80); L = await K.list(); X = want({ w: 0, vol: 500, by: 'h' });
  check('表頭點「增／總戶」：照戶數增加排', same(L, X) && (await K.E(() => RKC.by)) === 'h', diff(L, X)); await K.put('by', 'd');
  // 只看有股期：先篩再取前 10
  await K.E(() => document.querySelector('#rkcCt [data-fut-only]').click()); await K.nap(150); L = await K.list(); X = want({ w: 0, vol: 500, fut: true });
  check('只看有股期：先篩再取前 10', same(L, X) && (await K.txt('#rkcHd')).includes('只看有股期'), diff(L, X));
  await K.E(() => document.querySelector('#rkcCt [data-fut-only]').click()); await K.nap(120);
  // 以前那幾週
  const wks = await K.E(() => [...document.querySelectorAll('#rkcWk option')].map((o) => o.textContent)); check('可以選最近 12 週', wks.length === 12 && wks[0] === '12/31 最新' && wks[3] === '12/11 那一週', wks);
  log = []; await K.put('wk', W[3]); L = await K.list(); X = want({ w: 3, vol: 500 }); const t3 = await K.txt('#rkcHd'), a3 = avg(X.map((x) => x.af)), m3 = (tx(W[0]) / tx(W[3]) - 1) * 100;
  check('看 12/11 那一週：那時候的名單（用那一天的量），多一欄「之後」＝上榜後到現在', same(L, X) && log.includes('/api/day-closes?dates=last,2026-12-11,2026-12-04'), [log, diff(L, X)]);
  check('上榜後平均、比同一段的大盤', t3.includes('上榜後到 12/31 平均 ' + P(a3, 2)) && t3.includes(Math.abs(a3 - m3).toFixed(2)), [t3, a3, m3]); const f3 = await fit(K); check('多一欄「之後」也排得下', okFit(f3), f3); await K.put('wk', W[1]); sw = await sweep(); check('多一欄「之後」，從 320 拖到 960 也不疊、股名不切掉', !sw.length && (await K.list()).some((r) => r.c === '9109'), [sw.length, sw.slice(0, 3)]); await K.put('wk', W[3]); await K.shot('rank-pc-old');
  let im = await paint(K); check('存成圖片（有「之後」那一欄）：字不疊、不超出', !im.bad.length && im.txt.includes('之後'), im); await K.put('wk', '');
  // 走勢大圖
  await K.E(() => document.querySelector('#rkcLs [data-rkc-big="9106"]').click()); await K.nap(150); await K.shot('rank-pc-big');
  const g = () => K.E(() => { const s = document.querySelector('#rkcBig svg'), r = s.getBoundingClientRect(); return { rd: document.querySelector('#rkcBig .rd').innerText.replace(/\s+/g, ''), br: s.querySelectorAll('.br').length, l: r.left, t: r.top, w: r.width, n: document.querySelectorAll('.rkc-big').length }; });
  let G = await g(); check('點走勢小圖：下面打開大圖，14 週都在，先寫最新那一週', G.n === 1 && G.br === 14 && G.rd.startsWith('12/31持股46.00%+7.00%'), G);
  await K.page.mouse.move(G.l + 47, G.t + 60); await K.nap(80); G = await g(); check('滑鼠移到最左邊：寫最早那一週的數字', G.rd.startsWith('10/02持股27.00%'), G.rd);
  await K.E(() => document.querySelector('#rkcLs [data-rkc-big="9106"]').click()); await K.nap(80); check('再點一次收起來', await K.E(() => !document.getElementById('rkcBig')));
  // 左邊的圖、上一檔下一檔
  X = want({ w: 0, vol: 500 }); await K.E((c) => document.querySelector('#rkcLs .rkc-r[data-rkc-c="' + c + '"] .nm').click(), X[1].c); await K.nap(500);
  const st = async () => Object.assign(await K.E(() => ({ c: SPK.code, h: document.getElementById('spkStock').innerText.replace(/\s+/g, ' '), on: [...document.querySelectorAll('#rkcLs .rkc-r.on')].map((r) => r.dataset.rkcC).join(), rk: RKC.on })), { f: K.page.frames().map((f) => f.url()).filter((u) => u.includes('embed=chart')).join(' ') });
  let s = await st(); check('點第 2 名：左邊開它的日線，這一塊留著、那一列標起來', s.c === X[1].c && s.on === X[1].c && s.rk && s.f.includes('code=' + X[1].c) && /tf=daily/.test(s.f), s); check('圖上面寫「第 2／10 檔」那種位置', /2\s*[／/]\s*10/.test(s.h), s.h);
  await K.page.keyboard.press('ArrowDown'); await K.nap(400); s = await st(); check('按 ↓：照排行換到第 3 名', s.c === X[2].c && s.on === X[2].c, [s, X[2].c]);
  // 存成圖片
  im = await paint(K); check('存成圖片：標題、四格、10 檔都在，字不疊、不超出', !im.bad.length && im.txt.includes('千張大戶 週增幅前 10 大') && X.every((x) => im.txt.includes(x.c)) && im.txt.includes('總戶數前三'), im);
  await K.E(() => document.querySelector('[data-rkc-img]').click()); await K.page.waitForFunction(() => { const i = document.querySelector('#rkcImg img'); return i && i.naturalWidth > 1000; }); await K.shot('rank-pc-img');
  const [dl] = await Promise.all([K.page.waitForEvent('download'), K.E(() => document.querySelector('#rkcImg [data-rkc-do="save"]').click())]); check('下載：檔名寫得出是哪一份', /^(千張大戶週增幅前10大_20261231\.png|download)$/.test(dl.suggestedFilename()) && await K.E(() => rkcImgName()) === '千張大戶週增幅前10大_20261231.png', dl.suggestedFilename());   // 系統語言不是 UTF-8 的機器，瀏覽器回報的檔名會變成 download;
  const c0 = await K.E(() => SPK.code); await K.page.keyboard.press('ArrowDown'); await K.nap(150); check('圖開著時按 ↓：後面的股票不會跟著換', c0 === await K.E(() => SPK.code), [c0, await K.E(() => SPK.code)]);
  await K.page.keyboard.press('Escape'); await K.nap(150); check('Esc 只關那張圖，排行還在', await K.E(() => !document.getElementById('rkcImg') && RKC.on && SPK.on));
  await K.E(() => document.querySelector('[data-rkc-img]').click()); await K.nap(200); await K.page.goBack(); await K.nap(300); check('瀏覽器上一頁也是只關那張圖', await K.E(() => !document.getElementById('rkcImg') && RKC.on && SPK.on));
  // 「我的條件」的選單：點外面就收（大盤產業開著也一樣）
  const mnu = await K.E(async () => { const nap = (n) => new Promise((r) => setTimeout(r, n)), m = () => !document.getElementById('spkMenu').hidden, o = []; const b = () => document.querySelector('#spkPage .spk-head [data-spk-menu]'); b().click(); await nap(60); o.push(m()); document.querySelector('#rkcLs .rkc-r[data-rkc-c] .nm').click(); await nap(60); o.push(m()); document.querySelector('#spkSide [data-sdx-on]').click(); await nap(120); b().click(); await nap(60); o.push(m()); document.getElementById('sdxPane').click(); await nap(60); o.push(m()); document.querySelector('#spkSide [data-rkc-on]').click(); await nap(120); return o; }); check('「我的條件」打開以後點排行（或大盤產業）：選單收起來', mnu.join() === 'true,false,true,false', mnu); await K.ready();
  // 出入
  await K.E(() => document.querySelector('#spkSide [data-sdx-on]').click()); await K.nap(150); check('按「大盤產業」：換過去，不會兩個一起開', await K.E(() => SDX.on && !RKC.on && !!document.getElementById('sdxPane').offsetParent && !document.getElementById('rkcPane').offsetParent));
  await K.E(() => document.querySelector('#spkSide [data-rkc-on]').click()); await K.nap(150); check('再按「排行圖表」：換回來', await K.E(() => !SDX.on && RKC.on && !document.getElementById('sdxPane').offsetParent && !!document.getElementById('rkcPane').offsetParent));
  await K.put('top', '20'); await K.page.reload({ waitUntil: 'domcontentloaded' }); await K.page.waitForFunction(() => { try { return RKC.on && RKC.V && RKC.V.rows && RKC.V.rows.length; } catch (_){ return false; } }); check('重新整理：停在這裡、選過的都記得', await K.E(() => RKC.top === 20 && document.querySelectorAll('#rkcLs .rkc-r[data-rkc-c]').length === 20));
  await K.E(() => document.querySelector('#spkSide [data-spk-side="b"]').click()); await K.nap(200); check('按「多方」：回到條件和名單', await K.E(() => !RKC.on && !!document.getElementById('spkSel').offsetParent && !document.getElementById('rkcPane').offsetParent));
  // 大主力分頁的入口
  const hb = await K.E(async () => { const nap = (n) => new Promise((r) => setTimeout(r, n)), b = [...document.querySelectorAll('#sptTabs button')].find((x) => x.textContent.trim().startsWith('大主力')); if (!b) return ['沒有分頁', document.getElementById('spkConds') ? document.getElementById('spkConds').innerText.slice(0, 300) : document.querySelector('#spkPage .spk-rcol').innerText.slice(0, 300)]; b.click(); await nap(250); const g = document.querySelector('#sptBody [data-rkc-on="hb"],#spkSel [data-rkc-on="hb"]'); if (!g) return '沒有按鈕'; const o = { t: g.textContent, see: !!g.offsetParent }; g.click(); await nap(250); o.on = RKC.on; o.lv = RKC.lv; o.by = RKC.by; return o; }); check('「大主力」分頁千張大戶那一排也有「📊 看圖表」', hb && hb.see && /看圖表/.test(hb.t) && hb.on && hb.lv === 1000 && hb.by === 'd', hb);
  const gd = await K.E(() => { const M = JSON.stringify(GUIDE_MORE).split('排行圖表').length - 1, T = guideTermsAll().flatMap((x) => x[1]).filter((x) => /週增幅/.test(x[0])).length; return [M, T]; }); check('新手教學、名詞解釋有寫', gd[0] > 0 && gd[1] > 0, gd);
  check('整段沒有程式錯誤', !K.errors.length, K.errors); await K.cx.close();

  // 盤中
  mode = 'live'; K = await open(br, { now: LIVE + 'T10:00:00+08:00' }); await K.go(); L = await K.list(); X = want({ w: 0, vol: 500, live: true });
  check('盤中：最新那一週多一欄「之後」，現價和漲跌是盤中的；名單照集保那一天的量，不受盤中的量影響', same(L, X) && L.every((r, i) => { const s = by[X[i].c]; return r.pc === P(s.day, 2); }) && /現價/.test(await K.txt('#rkcLs .rkc-r.h')) && /盤中/.test(await K.txt('#rkcHd')), diff(L, X)); check('盤中沒有程式錯誤', !K.errors.length, K.errors); await K.cx.close();
  // 讀不到
  mode = 'noclose'; K = await open(br, {}); await K.E(() => document.querySelector('#spkSide [data-rkc-on]').click()); await K.page.waitForFunction(() => RKC.V && RKC.V.rows && RKC.V.noWk); await K.nap(150); L = await K.list(); X = want({ w: 0, vol: 500 });
  check('全市場收盤讀不到：名單照樣出來，週漲寫「—」，下面講清楚', L.map((r) => r.c).join() === X.map((x) => x.c).join() && L.every((r) => r.wk === '—') && /暫時讀不到/.test(await K.txt('#rkcFt')) && !/NaN|undefined/.test(await K.txt('#rkcPane')), diff(L, X));
  mode = ''; await K.page.clock.fastForward(70000); await K.ready(); await K.nap(150); L = await K.list(); check('一分鐘後讀到了：自動補上', same(L, X), diff(L, X)); await K.cx.close();
  mode = 'empty'; K = await open(br, {}); await K.E(() => document.querySelector('#spkSide [data-rkc-on]').click()); await K.nap(600); check('每週的表還沒整理好：講清楚，不是空白', /還沒整理好/.test(await K.txt('#rkcLs')) && !K.errors.length, [await K.txt('#rkcLs'), K.errors]); await K.cx.close(); mode = '';
}
// 最上面那一排：每一顆都在畫面裡、不切字、不疊在一起
const head = (K) => K.E(() => { const B = [...document.querySelectorAll('#spkPage .spk-head button')].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return [b.innerText.trim(), r.left, r.right, b.scrollWidth - b.clientWidth]; }).sort((a, b) => a[1] - b[1]); return { ok: B.every((b, i) => b[1] >= -0.5 && b[2] <= innerWidth + 0.5 && b[3] <= 1 && (!i || b[1] >= B[i - 1][2] - 1.5)), B, side: [...document.querySelectorAll('#spkSide button')].map((b) => b.innerText.trim()) }; });
async function mobile(br, devices){
  for (const [nm, w, h] of [['iPhone 390', 390, 664], ['手機 360', 360, 640], ['手機 320', 320, 568], ['iPhone 橫拿', 750, 342], ['iPhone SE 橫拿', 568, 320]]){
    const K = await open(br, { dv: devices['iPhone 13'], cx: { viewport: { width: w, height: h }, deviceScaleFactor: 1 } }); await K.go(); await K.shot('rank-' + w);
    const h0 = await K.E(() => { rkcSet(false); }).then(() => head(K)); await K.E(() => { rkcSet(true); }); await K.nap(120); const hd = await head(K);
    check(nm + '：最上面那一排四顆都放得下，不切字、不疊（排行開著、關著都一樣）', hd.ok && h0.ok && hd.side.join() === '多方,空方,大盤產業,排行', [hd, h0]);
    let f = await fit(K), L = await K.list(), X = want({ w: 0, vol: 500 }); check(nm + '：名單跟電腦一樣，字不疊、不左右捲', okFit(f) && same(L, X), [f, diff(L, X)]);
    const z = await K.E(() => { const hh = (q) => [...document.querySelectorAll('#rkcLs .rkc-r' + q)].map((r) => r.getBoundingClientRect().height), R = hh('[data-rkc-c]:not([data-rkc-c="9109"])'), low = [...document.querySelectorAll('#rkcPane button,#rkcPane select')].filter((b) => b.offsetParent && !b.matches('.sp') && !b.closest('#rkcBx') && b.getBoundingClientRect().height < 35.5).map((b) => b.innerText.slice(0, 8)); return { max: Math.max(...R), long: hh('[data-rkc-c="9109"]')[0], low, fs: [...document.querySelectorAll('#rkcPane select')].map((s) => parseFloat(getComputedStyle(s).fontSize)) }; }); check(nm + '：一檔的高度收得住（股名長到折兩行的那一檔高一點）、按鈕至少 36 高、下拉的字 16（點了畫面不會放大）', z.max <= (w < 340 ? 135 : 115) && z.long <= 150 && !z.low.length && z.fs.every((x) => x >= 16), z);
    await K.put('wk', W[3]); f = await fit(K); check(nm + '：看以前那一週（多「之後」）也不疊', okFit(f), f); await K.put('wk', '');
    if (w === 390){
      await K.page.locator('#rkcLs [data-rkc-big]').nth(1).tap(); await K.nap(200); f = await fit(K); const big = await K.E(() => { const s = document.querySelector('#rkcBig svg').getBoundingClientRect(); return [s.left >= 0, s.right <= innerWidth, s.width]; }); check('手機：點走勢小圖，大圖剛好一個畫面寬', big[0] && big[1] && big[2] > 300 && okFit(f), [big, f]);
      const x3 = X[2].c; await K.page.locator('#rkcLs .rkc-r[data-rkc-c="' + x3 + '"] .nm').tap(); await K.nap(700); const ms = await K.E(() => (mShell.stock ? { c: mShell.stock.code, n: (mShell.list || []).length } : null)); check('手機：點一檔開它的個股頁，左右滑照這張排行', ms && ms.c === x3 && ms.n === 10, ms);
      await K.page.goBack(); await K.nap(500); check('手機：返回還在排行，剛看的那一檔標著', await K.E((c) => !mShell.stock && RKC.on && (document.querySelector('#rkcLs .rkc-r.on') || { dataset: {} }).dataset.rkcC === c, x3));
      await K.page.locator('[data-rkc-img]').tap(); await K.page.waitForFunction(() => { const i = document.querySelector('#rkcImg img'); return i && i.naturalWidth > 1000; }); const ov = await K.E(() => { const r = document.querySelector('#rkcImg img').getBoundingClientRect(), t = document.querySelector('#rkcImg').innerText; return [r.width <= innerWidth, /長按圖片/.test(t), document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest('#rkcImg') !== null]; }); check('手機：存成圖片蓋滿整個畫面，寫可以長按儲存', ov.every(Boolean), ov); await K.shot('rank-390-img'); await K.page.goBack(); await K.nap(300); check('手機：返回只關那張圖', await K.E(() => !document.getElementById('rkcImg') && RKC.on));
    }
    check(nm + '：沒有程式錯誤', !K.errors.length, K.errors); await K.cx.close();
  }
  for (const [nm, d] of [['iPad 橫拿', 'iPad (gen 7) landscape'], ['iPad 直拿', 'iPad (gen 7)'], ['iPad mini 直拿', 'iPad Mini'], ['iPad Pro 11 直拿', 'iPad Pro 11']]){
    const K = await open(br, { dv: devices[d], cx: { deviceScaleFactor: 1 } }); await K.go(); await K.shot('rank-' + d.replace(/[^a-z0-9]/gi, '')); const h0 = await K.E(() => { rkcSet(false); }).then(() => head(K)); await K.E(() => { rkcSet(true); }); await K.nap(120); const hd = await head(K); check(nm + '：最上面那一排都放得下，不切字、不疊（排行開著、關著都一樣）', hd.ok && h0.ok && hd.side.join() === '多方,空方,大盤產業,排行', [hd, h0]); let f = await fit(K); const L = await K.list(), X = want({ w: 0, vol: 500 }); check(nm + '：名單對、字不疊、不左右捲', okFit(f) && same(L, X), [f, diff(L, X)]);
    const pad = await K.E(() => { const s = document.getElementById('rkcSc'), p = document.getElementById('spkPage'); p.style.setProperty('--spk-dkp', '200px'); s.scrollTop = s.scrollHeight; const r = Math.round(s.getBoundingClientRect().bottom - document.getElementById('rkcFt').getBoundingClientRect().bottom); p.style.removeProperty('--spk-dkp'); s.scrollTop = 0; return r; }); check(nm + '：跳窗停在右下角蓋到時，捲到底最後一檔和說明都拉得上來', pad >= 200, pad);
    await K.put('wk', W[3]); f = await fit(K); check(nm + '：看以前那一週也不疊', okFit(f), f); await K.E(() => document.querySelector('[data-rkc-off]').click()); await K.nap(150); check(nm + '：「‹ 回選股」回到條件', await K.E(() => !RKC.on && !document.getElementById('rkcPane').offsetParent)); check(nm + '：沒有程式錯誤', !K.errors.length, K.errors); await K.cx.close();
  }
}
// iPad 字放到最大（1.6）：多了「排行」那一顆，最上面那一排還是要放得下
async function ipad16(br, devices){
  for (const d of ['iPad Pro 11 landscape', 'iPad Pro 11']) for (const sc of ['1.25', '1.6']){ const K = await open(br, { dv: devices[d], cx: { deviceScaleFactor: 1 }, seed: { tabletScale: sc } }); await K.go(); const hd = await head(K), f = await fit(K); check(d.replace('landscape', '橫拿') + ' 字放大 ' + sc + '：最上面那一排放得下、名單字不疊', hd.ok && okFit(f), [hd, f]); await K.cx.close(); }
}
async function worker(){
  const real = globalThis.fetch, asks = []; let down = false;
  globalThis.fetch = async (i, o) => { const u = String((i && i.url) || i); asks.push(u); asks.cf = o && o.cf; if (down) return new Response('x', { status: 502 }); if (/tpex\/holder\/hist-1000\.json$/.test(u)) return Response.json(HIST(1000)); if (/tpex\/holder\/1000\.json$/.test(u)) return Response.json({ status: 'ok', rows: {} }); if (/day-closes/.test(u)) return Response.json(DC(['last', W[0], W[1]])); return new Response('', { status: 404 }); };
  const mod = (await import(pathToFileURL(path.join(__dirname, '..', 'src', 'index.js')).href)).default, ask = (p) => mod.fetch(new Request('https://x.test' + p), {}, { waitUntil(){}, passThroughOnException(){} });
  let r = await ask('/api/holder-board?lv=1000&hist=1'), j = await r.json(); check('Worker：大戶每週的表（hist=1）原封轉出去、快取 15 分', j.status === 'ok' && j.weeks.length === 14 && /tw-groups\/data\/tpex\/holder\/hist-1000\.json$/.test(asks[0]) && /max-age=900/.test(r.headers.get('cache-control')), [asks, j.status]);
  asks.length = 0; await ask('/api/holder-board?lv=1000'); check('Worker：沒給 hist 還是原來那一份', /holder\/1000\.json$/.test(asks[0]), asks);
  asks.length = 0; r = await ask('/api/holder-board?lv=1000;x&hist=1'); check('Worker：亂給張數不往外問', !asks.length && (await r.json()).status === 'empty', asks);
  asks.length = 0; r = await ask('/api/day-closes?dates=2026-12-24,last,2026-12-31,2026-12-24,../x'); j = await r.json(); check('Worker：收盤那一條只放行日期，重複的拿掉、固定順序（同一份快取）', r.status === 200 && j.status === 'ok' && asks.length === 1 && /\/api\/hub\/day-closes\?dates=last,2026-12-31,2026-12-24$/.test(decodeURIComponent(asks[0])), asks);
  asks.length = 0; r = await ask('/api/day-closes?dates=abc'); check('Worker：沒有日期＝400，不往後端問', r.status === 400 && !asks.length, [r.status, asks]);
  asks.length = 0; await ask('/api/day-closes?dates=' + W.slice(0, 9).join(',')); check('Worker：一次最多 6 天', decodeURIComponent(asks[0]).split('dates=')[1].split(',').length === 6, asks);
  down = true; r = await ask('/api/day-closes?dates=last,' + W[2]); check('Worker：後端壞掉不會被快取住', r.status >= 500 || !/max-age=[1-9]/.test(r.headers.get('cache-control') || ''), [r.status, r.headers.get('cache-control')]); globalThis.fetch = real;
}
(async () => {
  if (part('w')) await worker();
  if (part('p') || part('m')){
    const { chromium, devices } = require('playwright'), { renderHome } = require('./page_syntax_check.js');
    html = await renderHome(); await new Promise((r) => server.listen(0, r)); base = 'http://localhost:' + server.address().port;
    const br = await chromium.launch(); try { await Promise.all([part('p') ? pc(br) : 0].filter(Boolean)); if (part('m')){ await mobile(br, devices); await ipad16(br, devices); } } finally { await br.close(); server.close(); }
  }
  console.log('\n' + pass + ' PASS, ' + fail + ' FAIL'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL  ' + (e && e.stack || e)); process.exit(1); });
