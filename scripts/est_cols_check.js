// 「預估名單」欄位的本機檢查（2027-01-01 使用者：預估名單的項目要跟「老師連三買」那份名單一樣，成交、主力、外資、投信那些都要有，放得下就放）。一分鐘左右。
// 看盤版面、選股頁各自的預估名單＝同一邊「老師連三買」名單的每一欄（名稱、順序、每一格的字）＋自己的 誰連買、狀態、關鍵價（最前面）、細產業。以後原本名單加欄位，這支會要求預估名單也有。
// 只有在預估名單裡、不在老師連三買名單裡的股票，每一格用下面 calc() 另外算一次對。盤中：價、漲跌、量是現在的，籌碼是前一個交易日的（表頭要寫日期）。
// 資料全部是這支自己編的（代號 91xx～97xx），時間固定在 2026-12-17（四）、12-18（五），沒擋到的請求一律不送到正式站。
// 跑法：node build/assemble.js && node scripts/est_cols_check.js      PART=b（看盤版面）、p（選股頁）、m（手機、iPad）、t（收盤後、下午四點半那幾個時段）、v（一打開看得到哪幾欄、幾檔）      SHOTS=/某個資料夾（留截圖）
'use strict';
require('./lib/net_guard');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const O = 'https://tw-groups.judystock.workers.dev', SHOTS = process.env.SHOTS || '', PART = process.env.PART || 'bpmtv', t00 = Date.now();
const DS = ['2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'], DATE = DS[10], PREV = DS[9], NEXT = '2026-12-18', N = DS.length;
const DEV = { phone: 'iPhone 13', ipadL: 'iPad Pro 11 landscape', ipadP: 'iPad Pro 11' };
const results = [], eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 1500))); }
const r2 = (v) => Math.round(v * 100) / 100;

// ---- 假資料。每檔：[12/17 收盤, 12/16 收盤, 12/17 量, 分點主力 1／5／20 日, 發行張數, 外資, 投信, 自營商, 主力／外資／投信連買, 老師連三買 x, 盤中價, 盤中量, 預估名單那一列 { m, k, was, wasX, need, keep, needT, keepT }（沒有＝不在預估名單）]
const F = -1, S = {
  9101: [120, 118, 5200, 812, 3300, 9100, 90000, 640, 0, 25, 5, 4, 0, 1, 121.5, 1830, { m: 1, k: 1, was: 1, wasX: 1, need: null, keep: 112, needT: F, keepT: null }],
  9102: [23.45, 23.9, 1240, 96, 410, -1250, 30000, -88, 45, -3, 3, -1, 4, 2, 23.3, 610, { m: 0, k: 0, was: 0, wasX: 1, need: F, keep: null, needT: null, keepT: 22.8 }],
  9103: [1250, 1180, 15300, 2333, 8800, 21000, 400000, 3100, 520, -12, 6, 8, 5, 3, 1275, 9000, { m: 1, k: 1, was: 1, wasX: 1, need: null, keep: 1190, needT: null, keepT: 1100 }],
  9104: [88.8, 88.8, 730, -40, 260, 900, 25000, 310, 0, 0, -1, 3, 0, 0, 89.4, 420, { m: 1, k: 0, was: 0, wasX: 0, need: null, keep: 86.1, needT: F, keepT: null }],   // 只在預估名單（只有外資那一類）；盤中量不到 500
  9105: [47.6, 46.05, 2890, 505, 1420, 1500, 60000, -210, 130, 8, 7, -2, 3, 0, 47.1, 2750, { m: 0, k: 1, was: 0, wasX: 0, need: null, keep: 45.5, needT: null, keepT: 44 }],   // 只在預估名單（主力）
  9106: [310.5, 305, 990, 61, 330, 720, 18000, 45, 12, 1, 4, 3, 3, 0, 306, 1400, { m: 1, k: 1, was: 0, wasX: 0, need: 315, keep: null, needT: 312, keepT: null }],   // 差一點
  9107: [66.6, 65, 3100, 700, 2100, 3300, 70000, 500, 20, 4, 4, 5, 0, 1, 60, 5000, null],   // 只在老師連三買，不在預估
  9108: [15.2, 15.25, 640, 30, 95, 210, 22000, null, null, null, 3, 0, 0, 0, 15.3, 900, { m: 0, k: 1, was: 1, wasX: 0, need: null, keep: 14.9, needT: F, keepT: null }],   // 法人那份沒有這一檔
  9201: [75.4, 77, 4100, -900, -4200, -8000, 80000, -1500, -30, 60, -5, -4, 0, -1, 74.1, 3300, { m: -1, k: -1, was: 1, wasX: 1, need: null, keep: 79, needT: F, keepT: null }],
  9202: [505, 498, 1700, -150, -700, 300, 45000, 80, -260, 4, -3, 1, -5, -2, 509, 900, { m: 0, k: 0, was: 0, wasX: 0, need: F, keep: null, needT: null, keepT: 540 }],
  9203: [33.35, 33.35, 860, -20, -80, -90, 15000, -61, 0, 0, -3, -3, 0, 0, 33.5, 700, { m: -1, k: -1, was: 0, wasX: 0, need: 33, keep: null, needT: F, keepT: null }]
};
const CODES = Object.keys(S), nm = (c) => '測試' + c, pct = (a, b) => r2((a / b - 1) * 100), X = {};
CODES.forEach((c) => { const [cl, pc, vol, d1, d5, d20, sh, fo, tr, de, sm, sf, st, x, lp, lv, est] = S[c]; X[c] = { cl, pc, vol, d1, d5, d20, sh, fo, tr, de, sm, sf, st, x, lp, lv, est, pct: pct(cl, pc), g: c[1] === '2' ? -1 : 1 }; });
const EX = Array.from({ length: 92 }, (_, i) => String(9601 + i)).filter((c) => c < '9700');   // 量畫一次要多久用的：湊到 100 檔
const LF = ['code', 'name', 'price', 'chg', 'vol', 'v20', 'm', 't', 'k', 'was', 'need', 'keep', 'src', 'x', 'needT', 'keepT', 'wasX'];
// s.ph：next 收盤後先算下一個交易日、live 盤中、after 13:30 收盤到官方日K到之前（價是 12/18 最後的報價，籌碼還是 12/17 的）。s.main＝'none'：分點主力還沒到（下午四點半）
const isNow = (s) => s.ph !== 'next', liveOf = (s) => { const L = isNow(s), M = s.main !== 'none', row = (c) => { const v = X[c], e = v.est; return [c, nm(c), L ? v.lp : v.cl, L ? pct(v.lp, v.cl) : null, L ? v.lv : null, 4000, e.m, 0, M ? e.k : 0, e.was, e.need, e.keep, !L ? 'c' : s.ph === 'after' && CODES.indexOf(c) % 2 ? 'k' : 'm', !M ? 0 : v.x || (v.sm * v.g >= 3 ? v.g * ((v.sf * v.g >= 3 ? 1 : 0) + (v.st * v.g >= 3 ? 2 : 0)) : 0), e.needT, e.keepT, e.wasX]; };
  return { status: 'ok', date: NEXT, phase: s.ph, base: DATE, state: 'ok', main: s.main || 'ok', asOf: s.asOf, fields: LF, rows: CODES.filter((c) => X[c].est && (M || X[c].est.m)).map(row).concat(s.many ? EX.map((c, i) => [c, nm(c), 50 + i + (s.tick || 0) / 10, 1 + i / 50, 900 + i * 7, 4000, 1, 0, 1, i % 2, null, 48 + i, 'm', 1, F, null, i % 2]) : []) }; };
const chips = (day) => ({ status: 'ok', date: day, dates: DS.slice(0, DS.indexOf(day) + 1).reverse(), institutionalDates: DS.slice(0, DS.indexOf(day) + 1).reverse(), sources: { TSE: { rows: 1 }, OTC: { rows: 1 } },
  stocks: Object.fromEntries(CODES.filter((c) => X[c].fo !== null).map((c) => { const v = X[c], k = day === DATE ? 1 : 2; return [c, { name: nm(c), group: '測試族群', market: 'TSE', close: day === DATE ? v.cl : v.pc, prevClose: day === DATE ? v.pc : v.pc - 1, changePct: day === DATE ? v.pct : 1, volume: v.vol / k, foreign: v.fo / k, trust: v.tr / k, dealer: v.de / k, total: (v.fo + v.tr + v.de) / k, retail: -(v.fo + v.tr) / k, streak: { mf: v.sm, foreign: v.sf, trust: v.st, dealer: 0 } }]; })) });
const streak = () => ({ status: 'ok', date: DATE, complete: true, fields: ['code', 'name', 'm', 'a', 'close', 'last', 't', 'k', 'x'], days: DS.map((x, i) => (i ? { date: x, chips: DS[i - 1], state: 'ok', main: 'ok', hold: 'ok' } : { date: x, chips: null, state: 'base' })),
  rows: CODES.filter((c) => X[c].x).map((c) => { const v = X[c], z = (a) => DS.map((_, i) => (i > 8 ? a : 0)); return [c, nm(c), z(v.g), DS.map(() => v.cl), v.cl, DATE, z(0), z(v.g), z(v.x)]; }) });
const lamp = (day) => ({ status: 'ok', date: day, complete: true, count: CODES.length, fields: ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], rows: CODES.map((c) => { const v = X[c], g = v.g; return [c, nm(c), day === DATE ? v.cl : v.pc, day === DATE ? v.pct : 1, 3000, 0, 0, 0, [0, 0, 0, 0, 0], [g, g * 2, g * 3, g * 4], v.vol]; }) });
const BM = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'];
const API = {
  '/api/stair-live': (s) => liveOf(s), '/api/stair-streak': () => streak(), '/api/lamp4': (s, u) => lamp(u.searchParams.get('date') || (s.lampOld ? PREV : DATE)), '/api/chips-daily': (s, u) => (s.noChips ? { status: 'warming' } : chips(u.searchParams.get('date') || DATE)),
  '/api/inst-rank': (s, u) => ({ status: 'ok', date: u.searchParams.get('date') || DATE, dates: DS.slice().reverse(), rows: [] }),
  '/api/broker-main': (s, u) => { const p = /prev/.test(u.search) || !!s.bmOld, k = p ? 2 : 1; return { status: 'ok', date: p ? PREV : DATE, updated: DATE + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: BM, rows: Object.fromEntries(CODES.map((c) => { const v = X[c]; return [c, [nm(c), v.sm, v.d1 / k, v.d5, v.d5, v.d20, 1, 1, 1, v.vol, v.vol * 5, v.vol * 10, v.vol * 20, 2500, v.sh, p ? v.pc : v.cl, p ? 1 : v.pct]]; })) }; },
  '/api/band-board': (s) => { const L = isNow(s), on = s.ph === 'live', old = !!s.bandOld, now = L ? NEXT : old ? PREV : DATE; return { status: 'ok', date: now, prevDate: L ? DATE : PREV, live: on, session: on, asOf: on ? s.asOf : null, marketAsOf: on ? s.asOf : null, fields: ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'], rows: CODES.map((c) => { const v = X[c]; return [c, nm(c), L ? v.lp : old ? v.pc : v.cl, L ? pct(v.lp, v.cl) : old ? 1 : v.pct, L ? v.lv : v.vol, 2500, 1, 3, 2, 0.2, 1, 0, 5, 0, 2500, 0]; }) }; },
  '/api/stock-models': () => ({ status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [{ key: 'tA', name: '測試模型甲', picks: ['9101', '9104', '9105', '9103'].map((c) => ({ code: c, name: nm(c), close: X[c].cl, pct: X[c].pct })) }, { key: 'tB', name: '測試模型乙', side: 'short', picks: ['9201', '9203'].map((c) => ({ code: c, name: nm(c), close: X[c].cl, pct: X[c].pct })) }] }),
  '/xq-ic.json': () => ({ source: '測試', updated: DATE, indices: [{ name: '測試散熱指標', code: 'I900010', members: ['9101', '9104', '9201'].map((c) => ({ code: c, name: nm(c) })), ref: { date: DATE, close: 5000, prev: 4990 } }] })
};
let html = '', browser = null;
const STUB = '<!doctype html><meta charset="utf-8"><title>圖</title><body style="margin:0;background:#fff"><script>function openStockChart(){}</script>', errs = [];
async function open(k, o){   // k＝'pc' 或 DEV 的鍵。o：path、time（ISO，台北）、s（這一頁的狀態，測到一半可以改）、vp
  const s = Object.assign({ ph: 'next', q: [], errs: [], asOf: '10:32:05' }, o.s);
  const dv = k === 'pc' ? { viewport: { width: (o.vp || [1536, 900])[0], height: (o.vp || [1536, 900])[1] } } : Object.assign({}, devices[DEV[k]]); delete dv.defaultBrowserType; if (!SHOTS) dv.deviceScaleFactor = 1;
  const ctx = await browser.newContext(Object.assign({ timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, dv)), page = await ctx.newPage(); page.on('pageerror', (e) => s.errs.push(String(e).slice(0, 240)));
  await ctx.addInitScript((kv) => { try { Object.keys(kv).forEach((x) => localStorage.setItem(x, kv[x])); } catch (_){} }, { guideSeen: '1', chipAsof: 'day', spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['老師連三買'], s: ['老師連三賣'] } }) });
  await page.clock.install({ time: new Date((s.at || (s.ph === 'live' ? NEXT + 'T10:32:10' : s.ph === 'after' ? NEXT + 'T13:55:00' : DATE + 'T21:30:00')) + '+08:00') });
  await ctx.route('**/*', async (r) => { const u = new URL(r.request().url()); if (u.origin !== O) return r.fulfill({ status: 204, body: '' });
    const f = Object.keys(API).find((x) => u.pathname.startsWith(x)); if (f || u.pathname.startsWith('/api/')){ s.q.push(u.pathname); return r.fulfill({ contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(f ? API[f](s, u) : {}) }).catch(() => {}); }
    return r.fulfill({ contentType: 'text/html; charset=utf-8', body: /[?&](chart|embed|compact)=/.test(u.search) ? STUB : html }); });
  await page.goto(O + (o.path || '/pick'), { waitUntil: 'domcontentloaded' }); await page.addStyleTag({ content: '#remindModal,.launch-alert,.pk-alert{display:none !important}' });
  const ev = (f, a) => page.evaluate(f, a), go = async (sec) => { await page.clock.runFor(sec * 1000); await page.waitForTimeout(50); await page.clock.runFor(100); await page.waitForTimeout(30); }, till = async (f, n, a) => { for (let i = 0; i < (n || 25); i++){ const v = await ev(f, a); if (v) return v; await go(1); } return ev(f, a); };
  await ev(() => {
    window.T_box = () => (SPK.on ? document.getElementById('spkList') : document.getElementById('xqbQuote'));
    window.T_txt = (x) => x.innerText.replace(/\s+/g, '');
    window.T_tab = () => { const t = T_box().querySelector('table'); if (!t) return null; const o = { h: [...t.querySelectorAll('thead th')].map((x) => T_txt(x).replace(/[▲▼]/g, '')), tip: [...t.querySelectorAll('thead th')].map((x) => x.title), k: [...t.querySelectorAll('thead th')].map((x) => x.dataset.slvSort || x.dataset.stkSort || x.dataset.spkSort || ''), r: {}, c: {}, g: [] }; let g = -1; t.querySelectorAll('tbody tr').forEach((tr) => { if (tr.classList.contains('slv-g')){ o.g.push({ t: tr.innerText.trim(), r: [], n: tr.cells[0].colSpan }); return; } const c = tr.dataset.spkCode || tr.dataset.xqbCode; o.r[c] = [...tr.cells].map(T_txt); o.c[c] = [...tr.cells].map((x) => x.className.replace(/\bod\b/, '').trim()); if (o.g.length) o.g[o.g.length - 1].r.push(c); }); return o; };
  });
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + n + '.png' }); };
  return { s, ctx, page, ev, go, till, shot, n: (p) => s.q.filter((x) => x.startsWith(p)).length, done: async () => { errs.push(...s.errs); await ctx.close(); } };
}
const num = (t) => { const m = /[+\-▲▼]?[\d,]+(\.\d+)?/.exec(String(t || '')); return m ? Number(m[0].replace(/[,+▲]/g, '').replace('▼', '-')) : null; };
const cm = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ','), px = (v) => { const s = v.toFixed(v < 50 ? 2 : v < 1000 ? 1 : 0).split('.'); s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); return s.join('.'); };
const OWN = ['誰連買', '誰連賣', '狀態', '關鍵價', '細產業'], strip = (T, own) => T.h.map((x, i) => [x, i]).filter((x) => !own.includes(x[0])), noDay = (h) => h.replace(/\(?\d\d\/\d\d\)?$/, '').replace(/\(張\)$/, '');
// 原本名單每一欄、每一檔都要一樣；回不一樣的。skip＝這幾欄不比（盤中不同天的價量）；day＝欄名後面的日期不比
function diff(a, b, own, skip, day){ const A = a.h.map((x, i) => [x, i]), B = strip(b, own), hd = (x) => (day ? noDay(x) : x), bad = []; if (!eq(A.map((x) => hd(x[0])), B.map((x) => hd(x[0])))) bad.push(['欄名', A.map((x) => x[0]).join('|'), B.map((x) => x[0]).join('|')]);
  const both = Object.keys(a.r).filter((c) => b.r[c]); both.forEach((c) => A.forEach((x, i) => { const y = B[i]; if (!y || x[0] === '#' || (skip || []).includes(hd(x[0]))) return; if (a.r[c][x[1]] !== b.r[c][y[1]] || a.c[c][x[1]] !== b.c[c][y[1]]) bad.push([c, x[0], a.r[c][x[1]], b.r[c][y[1]], a.c[c][x[1]], b.c[c][y[1]]]); })); return { n: both.length, bad }; }
const cell = (T, c, h) => { const i = T.h.findIndex((x) => noDay(x) === h || x === h); return i < 0 || !T.r[c] ? undefined : T.r[c][i]; };
async function sorts(A, skip){   // 每一欄點兩次：三段的標題不變，每一段裡照那一欄由大到小／由小到大，「—」放最後。回有問題的
  const T0 = await A.ev(() => T_tab()), bad = [], ks = T0.k; for (let i = 0; i < ks.length; i++){ if (T0.h[i] === '#' || (skip || []).includes(T0.h[i])) continue; if (!ks[i]){ bad.push([T0.h[i], '不能排序']); continue; }
    const got = []; for (let j = 0; j < 2; j++){ const T = await A.ev((k) => { T_box().querySelector('th[data-slv-sort="' + k + '"]').click(); return T_tab(); }, ks[i]); got.push(T); if (!eq(T.g.map((g) => g.t), T0.g.map((g) => g.t))) bad.push([T0.h[i], '段落變了', T.g.map((g) => g.t)]);
      T.g.forEach((g) => { const v = g.r.map((c) => T.r[c][i]), z = v.map((t) => (/^[—…]/.test(t) || t === '' ? null : t)), nn = z.filter((t) => t !== null); if (z.slice(0, nn.length).some((t) => t === null)) bad.push([T0.h[i], '—沒有放最後', v]);
        if (/代[碼號]|商品|名稱|誰連|狀態|細產業|符合哪些|關鍵價/.test(T0.h[i])) return; const q = nn.map(num); for (let y = 1; y < q.length; y++) if (j === 0 ? q[y] > q[y - 1] + 1e-9 : q[y] < q[y - 1] - 1e-9){ bad.push([T0.h[i], j ? '小到大' : '大到小', v]); break; } }); }
    if (/代[碼號]/.test(T0.h[i])){ const a = got[0].g[0].r, b = got[1].g[0].r; if (!eq(a, a.slice().sort()) || !eq(b, b.slice().sort().reverse())) bad.push([T0.h[i], a, b]); } if (T0.g.some((g) => g.r.length > 2) && /商品|名稱|關鍵價/.test(T0.h[i]) && eq(got[0].g.map((g) => g.r), got[1].g.map((g) => g.r))) bad.push([T0.h[i], '點兩下沒有反過來']); }
  return bad; }
const stick = (A, x, y) => A.ev(([x, y]) => {   // 從表格最上面往下捲 y、往右捲 x：哪幾格固定住、有沒有被蓋住、表頭還在不在最上面
  const b = T_box(), t = b.querySelector('table'), B = b.getBoundingClientRect(), pin = (r) => [...r.cells].filter((q) => getComputedStyle(q).position === 'sticky'), rect = (q) => { const z = q.getBoundingClientRect(); return [Math.round(z.left - B.left), Math.round(z.top - B.top), Math.round(z.width)]; };
  b.scrollTop = 0; b.scrollLeft = 0; const y0 = Math.round(t.getBoundingClientRect().top - B.top); b.scrollTop = y0; b.scrollLeft = x; const g = t.querySelector('tr.slv-g span'), o = { w: b.clientWidth, sw: b.scrollWidth, sl: Math.round(b.scrollLeft), over: document.documentElement.scrollWidth - innerWidth, g: Math.round(g.getBoundingClientRect().left - B.left) };
  b.scrollTop = y0 + y; o.st = Math.round(b.scrollTop); o.sl2 = Math.round(b.scrollLeft); const th = t.querySelector('thead th:nth-child(4)'), hb = th.getBoundingClientRect().bottom, R = [...t.querySelectorAll('tbody tr:not(.slv-g)')].find((r) => r.getBoundingClientRect().top >= hb), P = pin(R);
  o.th = rect(th); o.pin = P.map((q) => [T_txt(q)].concat(rect(q))); o.top = P.every((q) => { const z = q.getBoundingClientRect(), e = document.elementFromPoint(z.right - 4, z.top + z.height / 2); return !!e && e.closest('td') === q; }); o.gone = [...t.querySelectorAll('tbody tr:not(.slv-g)')].indexOf(R); return o; }, [x, y]);

const openB = async (o) => { const A = await open(o.k || 'pc', Object.assign({ path: '/' }, o)); await A.go(3); await A.ev(() => { openXqBoard({}); }); await A.go(3); await A.ev(() => { xqb.qtab = 'sta'; Object.assign(STK, { side: 'b', min: 1, cdays: 0, cpct: 0, strat: '' }); xqbRenderQuote(); }); await A.till(() => !!T_box().querySelector('[data-slv-open]'), 30); return A; };
const pickB = (A, side, ts) => A.ev(async ([side, ts]) => { STK.side = side; STK.tw = false; STK.strat = side === 's' ? '老師連三賣' : '老師連三買'; xqbRenderQuote(); const T = T_tab(); if (!ts){ STK.strat = ''; T_box().querySelector('[data-slv-open]').click(); } return ts ? T : null; }, [side, ts]);
const openP = async (k, o) => { const A = await open(k, o); await A.till(() => SPK.P && SPK.rows.length > 0 && !!STK.a.chips && !!BMF.data && !!document.querySelector('[data-slv-open]'), 30); await A.go(2); return A; };
const readyB = async (A) => { await A.till(() => (stkTeachRows('b') || {}).size > 0 && !!STK.a.chips && !!BMF.data, 30); await A.go(2); }, estB = async (A, side) => { await pickB(A, side || 'b'); await A.till(() => !!T_box().querySelector('table.slv')); return A.ev(() => T_tab()); };
// 盤中、收盤後：成交、漲跌、總量、成交值要是現在（12/18）的，昨收＝12/17 收盤。另外算一次，回不對的
function nowBad(T){ const bad = []; ['9101', '9102', '9103', '9104', '9105', '9106', '9108'].forEach((c) => { const v = X[c], ch = v.lp - v.cl, val = v.lp * v.lv / 1e5, p = pct(v.lp, v.cl), W = { 成交: px(v.lp), 漲跌: (ch > 0 ? '▲' : '▼') + Math.abs(ch).toFixed(v.lp < 50 ? 2 : 1), '漲幅%': (p > 0 ? '+' : '') + p.toFixed(2), 總量: cm(v.lv), '成交值(億)': val.toFixed(val >= 10 ? 1 : 2), 昨收: px(v.cl).replace(/^([\d,]+)$/, '$1.0') }; Object.keys(W).forEach((h) => { if (cell(T, c, h) !== W[h]) bad.push([c, h, cell(T, c, h), W[h]]); }); }); return bad; }
function nowBadP(T, name){ const bad = []; ['9101', '9102', '9103', '9104', '9105', '9106'].forEach((c) => { const v = X[c], val = v.lp * v.lv / 1e5, p = pct(v.lp, v.cl), W = { [name]: px(v.lp), '漲跌%': (p > 0 ? '+' : '') + p.toFixed(2), 量: cm(v.lv), '值(億)': val.toFixed(val >= 10 ? 1 : 2), 主力: (v.d1 > 0 ? '+' : '') + cm(v.d1) + (v.sm > 0 ? '連買' : '連賣') + Math.abs(v.sm) }; Object.keys(W).forEach((h) => { if (cell(T, c, h) !== W[h]) bad.push([c, h, cell(T, c, h), W[h]]); }); }); return bad; }

async function partB(){   // ---- 看盤版面 ----
  const A = await openB({}); await A.till(() => (stkTeachRows('b') || {}).size > 0 && !!STK.a.chips && !!BMF.data, 30); await A.go(2);
  await A.ev(() => { rhState.data = { status: 'ok', rows: ['9101', '9103', '9104', '9201'].map((c, i) => ({ code: c, name: c, revScore: 1.5 + i })) }; mainForceRanking = ['9101', '9102', '9104', '9105', '9201'].map((c, i) => ({ code: c, strengthPct: 12.3 - i * 7 })); mainForceRankingInfo = { tradeDate: '2026-12-17' }; });
  for (const side of ['b', 's']){
    const w = side === 's' ? '空方' : '多方', a = await pickB(A, side, true); await A.shot('chk_board_ts_' + side); await pickB(A, side); await A.till(() => !!T_box().querySelector('table.slv')); if (side === 'b') await A.till(() => /測試散熱/.test(T_box().querySelector('table.slv').innerText), 15); const b = await A.ev(() => T_tab()); await A.shot('chk_board_next_' + side);
    const own = b.h.slice(0, 5), D = diff(a, b, OWN); check('看盤版面・' + w + '：原本名單的每一欄都有、名稱順序一樣；誰連' + (side === 's' ? '賣' : '買') + '、狀態、關鍵價接在名稱後面，細產業留著', !D.bad.some((x) => x[0] === '欄名') && eq(own, ['代碼', '商品', side === 's' ? '誰連賣' : '誰連買', '狀態', '關鍵價']) && b.h.includes('細產業') && a.h.length >= 15, { own, D });
    check('看盤版面・' + w + '：同一檔在兩份名單裡，每一格的字和顏色都一樣（' + D.n + ' 檔 × ' + a.h.length + ' 欄）', D.n >= (side === 's' ? 2 : 3) && !D.bad.length, D);
    { const W = side === 'b' ? { 9101: ['主外', '續榜', '跌破112.0掉出去6.7%'], 9106: ['三', '新進', '高過312.0就上榜0.5%'], 9104: ['外', '新進', '跌破86.1掉出去3.0%'] } : { 9201: ['主外', '續榜', '高過79.0掉出去4.8%'], 9203: ['主外', '新進', '跌破33.00就上榜1.0%'] }, g = {}; Object.keys(W).forEach((c) => { g[c] = ['誰連' + (side === 's' ? '賣' : '買'), '狀態', '關鍵價'].map((h) => cell(b, c, h)); }); check('看盤版面・' + w + '：誰連' + (side === 's' ? '賣' : '買') + '、狀態、關鍵價寫對（關鍵價：掉出去、就上榜各看哪一邊，離現價幾 %）', eq(g, W), g); }
    if (side === 'b'){ const T = b, bad = []; ['9104', '9105', '9106', '9108'].forEach((c) => { const v = X[c], ch = v.cl - v.pc, val = v.cl * v.vol / 1e5, f = (q, st) => (q === null ? '—' : cm(q) + (st ? (st > 0 ? '連買' : '連賣') + Math.abs(st) : '')), W = { 成交: px(v.cl), 漲跌: (ch > 1e-9 ? '▲' : ch < -1e-9 ? '▼' : '') + Math.abs(ch).toFixed(v.cl < 50 ? 2 : 1), '漲幅%': (v.pct > 0 ? '+' : '') + v.pct.toFixed(2), 總量: cm(v.vol), '成交值(億)': val.toFixed(val >= 10 ? 1 : 2), 主力: f(v.d1, v.sm), 外資: f(v.fo, v.sf), 投信: f(v.tr, v.st), 自營商: f(v.de), 法人: f(v.fo === null ? null : v.fo + v.tr + v.de), 散戶: f(v.fo === null ? null : -(v.fo + v.tr)), 昨收: v.pc.toFixed(v.pc < 50 ? 2 : 1) };
      Object.keys(W).forEach((h) => { if (cell(T, c, h) !== W[h]) bad.push([c, h, cell(T, c, h), W[h]]); }); }); check('看盤版面：不在老師連三買名單裡的，價、量、主力、外資、投信…另外算一次也對得上；沒有資料的寫「—」', !bad.length, bad);
      check('看盤版面：「符合」照原本的算法——在老師連三買裡的跟原本一樣、不在的不多算那一條；「符合哪些」寫得出來', cell(T, '9104', '符合') === '2' && cell(T, '9104', '符合哪些') === '測試模型甲、連三買④僅外資' && cell(T, '9106', '符合') === '1' && !/老師連三買/.test(cell(T, '9104', '符合哪些')) && /老師連三買/.test(cell(T, '9101', '符合哪些')) && cell(T, '9106', '細產業') === '測試族群' && cell(T, '9104', '細產業') === '測試散熱', [cell(T, '9106', '符合'), cell(T, '9106', '符合哪些'), cell(T, '9104', '符合'), cell(T, '9104', '符合哪些'), cell(T, '9101', '符合哪些'), cell(T, '9104', '細產業')]);
      const hd = await A.ev(() => T_box().querySelector('.twk-h').innerText.replace(/\s+/g, ' ')); check('看盤版面：下一個交易日的預估，說明寫價、漲跌、量是哪一天收盤的；同一天的表頭不多寫日期', /成交、漲跌、總量是 12\/17 收盤的/.test(hd) && !b.h.some((x) => /\d\d\/\d\d/.test(x)) && !/NaN|undefined/.test(hd), [hd, b.h]);
      check('看盤版面：三段照舊、整條橫跨全部欄位', eq(b.g.map((g) => [g.t.replace(/\s+/g, ' ').split(' ')[0], g.r.join(), g.n === b.h.length]), [['照現在的價格會上榜', b.g[0].r.join(), true], ['差一點：再漲', '9106', true]]) && b.g[0].r.length === 6, b.g);
      const sb = await sorts(A); check('看盤版面：每一欄都能點表頭排序（一次大到小、再一次反過來），沒資料的放最後，三段不變', !sb.length, sb); }
  }
  // 沒按過「當天」的人預設是「外資投信連買算到 前一天」：兩份名單旁邊的小字要一樣，說明寫算到哪一天
  await A.ev(() => { chipAsofSet('prev'); }); await A.till(() => STK.a.chips && STK.a.chips.prevState === 'ok', 20); await A.go(1); const pa = await pickB(A, 'b', true); await pickB(A, 'b'); await A.till(() => !!T_box().querySelector('table.slv')); const pb = await A.ev(() => ({ T: T_tab(), h: T_box().querySelector('.twk-h').innerText.replace(/\s+/g, ' ') })), pd = pa && pb.T ? diff(pa, pb.T, OWN) : null;
  check('看盤版面：上面選「前一天」時，外資、投信旁邊的小字也跟原本名單一樣，說明寫算到 12/16', pd && pd.n >= 3 && !pd.bad.length && /旁邊的小字算到 12\/16/.test(pb.h), { pd, h: pb.h }); await A.ev(() => { chipAsofSet('day'); }); await A.go(1);
  const z = await A.ev(() => { const D = SLV.data; STK.a.scr = STK.a.scr; return D && D.rows.length; }), kick = ['/api/chips-daily', '/api/broker-main', '/api/stair-streak', '/api/inst-rank'].filter((p) => !A.n(p)); check('看盤版面：打開預估名單，籌碼、分點、法人、名單那幾份都有去讀', z > 0 && !kick.length, { z, kick });
  await A.done();
  // 盤中：不同天
  const B = await openB({ s: { ph: 'live' } }); await B.till(() => (stkTeachRows('b') || {}).size > 0 && !!STK.a.chips && !!BMF.data, 30); await B.go(2); const a = await pickB(B, 'b', true); await pickB(B, 'b'); await B.till(() => !!T_box().querySelector('table.slv')); const b = await B.ev(() => T_tab()); await B.shot('chk_board_live');
  const D = diff(a, b, OWN, ['成交', '漲跌', '漲幅%', '總量', '成交值(億)', '昨收', '大戶力'], true), day = b.h.filter((x) => /\(12\/17\)$/.test(x)).map(noDay);
  check('看盤版面・盤中：主力、外資、投信、自營商、法人、散戶、符合、符合哪些的表頭寫 (12/17)，價和量不寫；籌碼的數字跟原本名單一樣', !D.bad.length && D.n >= 3 && eq(day.sort(), ['主力', '外資', '投信', '自營商', '法人', '散戶', '符合', '符合哪些'].sort()), { D, day, h: b.h });
  { const bad = nowBad(b); check('看盤版面・盤中：成交、漲跌、總量、成交值用現在的價和量，昨收＝12/17 收盤', !bad.length, bad); }
  check('看盤版面・盤中：量不到 500 張的在第二段', b.g.length === 3 && b.g[1].r.join() === '9104' && /量還不到 500 張/.test(b.g[1].t), b.g);
  const hd = await B.ev(() => T_box().querySelector('.twk-h').innerText.replace(/\s+/g, ' ')); check('看盤版面・盤中：說明寫價和量是現在的、籌碼是 12/17 的', /成交、漲跌、總量是現在的/.test(hd) && /主力、外資、投信[^。]*12\/17/.test(hd), hd);
  // 窄：左右捲、固定、10 秒更新位置留著；100 檔
  B.s.many = true; await B.ev(() => { SLV.at = 0; slvLoad(); }); await B.till(() => T_box().querySelectorAll('tr.xqb-stk-r').length > 90); const k = await stick(B, 420, 900); await B.shot('chk_board_scroll');
  check('看盤版面：放不下就左右捲，代碼、商品固定在左邊、沒有被蓋住，段落標題也留在左邊，表頭往下捲固定，整頁不左右跑', k.sw > k.w && k.sl === 420 && k.pin.length === 2 && k.pin[0][1] === 0 && k.pin[1][1] === k.pin[0][3] && k.top && k.g >= 0 && k.g < 40 && k.gone > 10 && Math.abs(k.th[1]) <= 1 && k.over <= 0, k);
  B.s.tick = 5; B.s.asOf = '10:32:20'; const pxOf = async () => cell(await B.ev(() => T_tab()), '9601', '成交'), t0 = await pxOf(); await B.go(12); const u = await B.ev(() => ({ x: Math.round(T_box().scrollLeft), y: Math.round(T_box().scrollTop) })), t1 = await pxOf();
  check('看盤版面：盤中自動更新（價格換了）以後，左右、上下捲的位置都留著', t0 === '50.0' && t1 === '50.5' && u.x === k.sl && u.y === k.st, { u, k, t0, t1 });
  await B.done();
  // 籌碼那份這一次讀不到（整頁先等選股模型和籌碼一起到，跟原本一樣；籌碼壞掉、之後才讀到）
  const C = await openB({ s: { noChips: true } }); await C.ev(() => { STK.tw = 'live'; twxOpened('live'); xqbRenderQuote(); }); await C.till(() => !!T_box().querySelector('table.slv'), 15); await C.till(() => !!BMF.data, 10); const c1 = await C.ev(() => T_tab());
  C.s.noChips = false; await C.go(90); await C.ev(() => { STK.a.at = 0; xqbRenderQuote(); }); await C.till(() => ((T_tab() || { r: {} }).r['9101'] || []).includes('640連買4'), 20); const c2 = await C.ev(() => T_tab());
  check('看盤版面：籌碼還沒到，名單先出來，符合「…」、外資那幾格「—」；到了自己補上', c1 && Object.keys(c1.r).length === 7 && cell(c1, '9101', '符合') === '…' && cell(c1, '9101', '外資') === '—' && cell(c1, '9101', '成交') === '120.0' && cell(c2, '9101', '符合') === '3' && cell(c2, '9101', '主力') === '812連買5' && cell(c2, '9101', '外資') === '640連買4', { c1: c1 && c1.r['9101'], c2: c2 && c2.r['9101'] }); await C.done();
}

async function partP(){   // ---- 選股頁（電腦） ----
  const ONP = OWN.concat(['量(張)']);
  const A = await openP('pc', {});
  for (const side of ['b', 's']){
    const w = side === 's' ? '空方' : '多方'; await A.ev((s) => { if (SPK.tw) document.querySelector('[data-twk-x]').click(); document.querySelector('[data-spk-side="' + s + '"]').click(); }, side); await A.till((s) => T_box().querySelectorAll('tr.spk-r').length > 1 && SPK.rowsSide === s, 20, side); const a = await A.ev(() => T_tab()); await A.ev(() => document.querySelector('[data-slv-open]').click()); await A.till(() => !!T_box().querySelector('table.slv')); const b = await A.ev(() => T_tab()); await A.shot('chk_pick_next_' + side);
    const D = diff(a, b, ONP); check('選股頁・' + w + '：原本名單的每一欄都有、名稱順序一樣；誰連' + (side === 's' ? '賣' : '買') + '、狀態、關鍵價接在名稱後面，量、細產業留著', !D.bad.some((x) => x[0] === '欄名') && eq(b.h.slice(1, 6), ['代號', '名稱', side === 's' ? '誰連賣' : '誰連買', '狀態', '關鍵價']) && b.h.includes('細產業') && b.h.includes('量(張)') && a.h.length >= 14, { h: b.h, D });
    check('選股頁・' + w + '：同一檔在兩份名單裡，每一格的字和顏色都一樣（' + D.n + ' 檔 × ' + a.h.length + ' 欄）', D.n >= (side === 's' ? 2 : 3) && !D.bad.length, D);
    if (side === 'b'){ const bad = [], T = b; ['9104', '9105', '9106', '9108'].forEach((c) => { const v = X[c], val = v.cl * v.vol / 1e5, f = (q, st) => (q === null ? '—' : (q > 0 ? '+' : '') + cm(q) + (st ? (st > 0 ? '連買' : '連賣') + Math.abs(st) : '')), sh = v.d5 / v.sh * 100, W = { 收盤: px(v.cl), '漲跌%': (v.pct > 0 ? '+' : '') + v.pct.toFixed(2), 量: cm(v.vol), '值(億)': val.toFixed(val >= 10 ? 1 : 2), 主力: f(v.d1, v.sm), 主力5日: f(v.d5), 外資: f(v.fo, v.sf), 投信: f(v.tr, v.st), 主力20日: f(v.d20), '5日占%': (sh > 0 ? '+' : '') + sh.toFixed(2) };
      Object.keys(W).forEach((h) => { const g = String(cell(T, c, h)); if (g !== W[h]) bad.push([c, h, g, W[h]]); }); }); check('選股頁：不在老師連三買名單裡的，價、量、主力、外資、投信…另外算一次也對得上', !bad.length, bad);
      const sb = await sorts(A); check('選股頁：每一欄都能點表頭排序，沒資料的放最後，三段不變', !sb.length, sb); const nv = await A.ev(() => ({ a: SPK.twCodes.join(), b: [...T_box().querySelectorAll('tr.spk-r')].map((x) => x.dataset.spkCode).join() })); check('選股頁：↑ ↓ 換股照畫面上的順序', nv.a === nv.b && nv.a.length > 10, nv);
      const hd = await A.ev(() => document.getElementById('spkSel').innerText.replace(/\s+/g, ' ')); check('選股頁：說明寫價、漲跌、量是哪一天收盤的', /收盤、漲跌、量是 12\/17 的/.test(hd) && !/NaN|undefined/.test(hd), hd); }
  }
  // 原本名單有時候會多幾欄（例：看「隔日沖」那一頁）：預估名單自動跟著多
  await A.ev(() => { if (SPK.tw) document.querySelector('[data-twk-x]').click(); document.querySelector('[data-spk-side="b"]').click(); document.querySelector('[data-spk-tab="gap"]').click(); }); await A.go(1); const ga = await A.ev(() => T_tab()); await A.ev(() => { document.querySelector('[data-spk-tab="main"]').click(); document.querySelector('[data-slv-open]').click(); document.querySelector('[data-spk-tab="gap"]').click(); }); await A.go(1); const gb = await A.ev(() => T_tab()), gd = diff(ga, gb, ONP);
  check('選股頁：原本名單多出來的欄位（隔日沖那一頁的三欄），預估名單也跟著有，每一格一樣', ga.h.includes('隔佔比') && gb.h.includes('隔佔比') && gb.h.includes('誰連買') && gd.n >= 3 && !gd.bad.length, { a: ga.h, b: gb.h, gd }); await A.ev(() => document.querySelector('[data-spk-tab="main"]').click());
  await A.ev(() => { document.querySelector('[data-spk-side="b"]').click(); document.querySelector('#spkOpts [data-spk-asof="prev"]').click(); }); await A.go(4); await A.till(() => /12\/16/.test((T_tab() || { h: [] }).h.join()), 20); const pv = await A.ev(() => T_tab()); check('選股頁：名單算到前一天時，籌碼的表頭寫 12/16；價、漲跌、量還是 12/17 的', pv.h.filter((x) => /12\/16$/.test(x)).map(noDay).filter((x) => ['主力', '外資', '投信', '散戶'].includes(x)).length === 4 && cell(pv, '9104', '收盤') === '88.8' && cell(pv, '9104', '量') === '730' && cell(pv, '9105', '漲跌%') === '+3.37', { h: pv.h, r: pv.r['9104'] });
  await A.done();
  const B = await openP('pc', { s: { ph: 'live' } }); await B.ev(() => document.querySelector('[data-slv-open]').click()); await B.till(() => !!T_box().querySelector('table.slv')); const b = await B.ev(() => T_tab()); await B.shot('chk_pick_live');
  { const bad = nowBadP(b, '現價');
    check('選股頁・盤中：價和量用現在的，主力、外資、投信、散戶、策略的表頭寫 12/17', !bad.length && ['主力', '外資', '投信', '散戶', '策略'].every((x) => b.h.includes(x + '12/17')), { bad, h: b.h }); }
  B.s.many = true; await B.ev(() => { SLV.at = 0; slvLoad(); }); await B.till(() => T_box().querySelectorAll('tr.spk-r').length > 90); const k = await stick(B, 150, 900); await B.shot('chk_pick_scroll');
  check('選股頁 1536：放不下的左右捲，代號、名稱固定在左邊沒被蓋住，表頭往下捲固定，整頁不左右跑', k.sl > 0 && k.pin.length === 2 && Math.abs(k.pin[0][1]) <= 1 && Math.abs(k.pin[1][1] - k.pin[0][3]) <= 2 && k.top && k.g >= 0 && k.g < 40 && k.gone > 10 && Math.abs(k.th[1]) <= 1 && k.over <= 0, k);
  B.s.tick = 5; B.s.asOf = '10:32:20'; const pxOf = async () => cell(await B.ev(() => T_tab()), '9601', '現價'), t0 = await pxOf(); await B.go(12); const u = await B.ev(() => ({ x: Math.round(T_box().scrollLeft), y: Math.round(T_box().scrollTop) })), t1 = await pxOf(); check('選股頁：盤中自動更新（價格換了）以後，左右、上下捲的位置都留著', t0 === '50.0' && t1 === '50.5' && u.x === k.sl && u.y === k.st, { u, k, t0, t1 });
  const ms = await B.ev(() => { const a = []; for (let i = 0; i < 7; i++){ T_box()._h = null; const t = performance.now(); spkRender(); a.push(performance.now() - t); } return a.sort((x, y) => x - y).map((x) => Math.round(x)); }); check('選股頁：100 檔畫一次夠快（中間值 ' + ms[3] + ' 毫秒）', ms[3] < 400, ms);
  await B.done();
}

async function partT(){   // ---- 收盤後到官方日K到之前、下午四點半（法人到了、分點還是前一天）、每一份都還是舊的：價和籌碼各自用對的那一天，表頭的日期要對 ----
  const dated = (T, md) => T.h.filter((x) => new RegExp('\\(?' + md + '\\)?$').test(x)).map(noDay), openEst = async (A) => { await A.ev(() => document.querySelector('[data-slv-open]').click()); await A.till(() => !!T_box().querySelector('table.slv')); await A.go(1); return A.ev(() => T_tab()); };
  { const A = await openB({ s: { ph: 'after', asOf: '13:54:50' } }); await readyB(A); const T = await estB(A), bad = nowBad(T), hd = await A.ev(() => T_box().querySelector('.twk-h').innerText.replace(/\s+/g, ' ')); await A.shot('chk_board_after');
    check('看盤版面・13:55（收盤了、官方日K還沒到）：成交、漲跌、總量、成交值是 12/18 最後的報價，昨收＝12/17 收盤', !bad.length, bad); check('看盤版面・13:55：主力、外資、投信那些的表頭寫 (12/17)，價和量不寫；說明寫價是 12/18 最後的報價、籌碼是 12/17 的', eq(dated(T, '12/17').sort(), ['主力', '外資', '投信', '自營商', '法人', '散戶', '符合', '符合哪些'].sort()) && !dated(T, '12/18').length && cell(T, '9101', '主力') === '812連買5' && /成交、漲跌、總量是 12\/18 最後的報價；主力、外資、投信那幾欄是 12\/17 的/.test(hd), { h: T.h, hd }); await A.done(); }
  { const A = await openP('pc', { s: { ph: 'after', asOf: '13:54:50' } }), T = await openEst(A), bad = nowBadP(T, '收盤'), hd = await A.ev(() => document.getElementById('spkSel').innerText.replace(/\s+/g, ' ')); await A.shot('chk_pick_after');
    check('選股頁・13:55：收盤、漲跌、量是 12/18 最後的報價，主力、外資、投信、散戶、策略的表頭寫 12/17', !bad.length && ['主力', '外資', '投信', '散戶', '策略'].every((x) => T.h.includes(x + '12/17')) && !dated(T, '12/18').length && /收盤、漲跌、量是 12\/18 最後的報價/.test(hd), { bad, h: T.h, hd });
    check('選股頁：細產業寫得出來（XQ 的細產業，沒有的寫族群）', cell(T, '9104', '細產業') === '測試散熱' && cell(T, '9106', '細產業') === '測試族群', [cell(T, '9104', '細產業'), cell(T, '9106', '細產業')]); await A.done(); }
  const S1630 = { main: 'none', bmOld: true, at: DATE + 'T16:30:00' };
  { const A = await openB({ s: Object.assign({}, S1630) }); await readyB(A); const T = await estB(A), hd = await A.ev(() => T_box().querySelector('.twk-h').innerText.replace(/\s+/g, ' ')); await A.shot('chk_board_1630');
    check('看盤版面・16:30（法人到了、分點還是前一天）：只有主力的表頭寫 (12/16)，外資、投信、自營商、法人、散戶是當天的不寫', eq(dated(T, '12/16'), ['主力']) && !dated(T, '12/17').length && cell(T, '9101', '主力') === '406連買5' && cell(T, '9101', '外資') === '640連買4' && cell(T, '9101', '投信') === '0' && cell(T, '9101', '成交') === '120.0', { h: T.h, r: T.r['9101'] });
    check('看盤版面・16:30：說明寫主力那幾欄是 12/16 的，還沒有主力資料、先只列外資連買的', /主力那幾欄是 12\/16 的/.test(hd) && !/外資、投信那幾欄是/.test(hd) && /主力資料還沒有，先只列外資連買的/.test(hd) && Object.keys(T.r).sort().join() === '9101,9103,9104,9106', { hd, r: Object.keys(T.r) }); await A.done(); }
  { const A = await openP('pc', { s: Object.assign({}, S1630) }), T = await openEst(A);
    check('選股頁・16:30：主力那幾欄的表頭寫 12/16，外資、投信、散戶是當天的不寫', ['主力', '主力5日', '主力20日', '5日占%'].every((x) => T.h.includes(x + '12/16')) && !['外資', '投信', '散戶'].some((x) => T.h.some((h) => h.startsWith(x) && /\d\d\/\d\d/.test(h))) && !dated(T, '12/17').length, T.h); await A.done(); }
  // 9108 沒有法人那份的收盤，分點、樓梯、位階那幾份又都是 12/16 的：不可以拿 12/16 的 15.25 冒充 12/17
  const OLD = { bmOld: true, lampOld: true, bandOld: true }, no = (t) => /^[—…]?$/.test(String(t));
  { const A = await openB({ s: Object.assign({}, OLD) }); await readyB(A); const T = await estB(A), W = ['成交', '漲跌', '漲幅%', '總量', '成交值(億)'].map((h) => cell(T, '9108', h)); check('看盤版面：手上只有前一天的收盤時，成交寫拿來預估的那個價，漲跌、總量寫「—」，不拿別天的冒充', W[0] === '15.20' && W.slice(1).every(no) && cell(T, '9101', '總量') === '5,200', W); await A.done(); }
  { const A = await openP('pc', { s: Object.assign({}, OLD) }), T = await openEst(A), W = ['收盤', '漲跌%', '量', '值(億)'].map((h) => cell(T, '9108', h)); check('選股頁：手上只有前一天的收盤時，收盤寫拿來預估的那個價，漲跌、量寫「—」，不拿別天的冒充', W[0] === '15.20' && W.slice(1).every(no) && cell(T, '9101', '量') === '5,200', W); await A.done(); }
}

async function partV(){   // ---- 看盤版面一打開（都不捲）看得到什麼：左上那一格 ----
  const eye = (A) => A.ev(() => {   // 完整看得到的欄、檔；right＝每一欄的右邊；cov＝被「放大」蓋住的按鈕；cut＝字被切掉的格；sm＝小字
    const b = T_box(), t = b.querySelector('table'), B = b.getBoundingClientRect(), bt = B.top + b.clientHeight + 1, hs = [...t.querySelectorAll('thead th')], hb = hs[0].getBoundingClientRect().bottom, rs = [...t.querySelectorAll('tbody tr:not(.slv-g)')], cs = rs.slice(0, 8).flatMap((r) => [...r.cells]);
    const R = {}; hs.forEach((h) => { R[T_txt(h).replace(/[▲▼]/g, '').replace(/\(\d\d\/\d\d\)$/, '')] = Math.round(h.getBoundingClientRect().right - B.left); });
    const z = document.getElementById('xqbZq').getBoundingClientRect(), cov = [...b.querySelectorAll('.twk-h button')].filter((x) => { const q = x.getBoundingClientRect(); return q.top < bt && q.right > z.left && q.left < z.right && q.bottom > z.top + 1 && q.top < z.bottom - 1; }).map((x) => x.innerText);
    return { w: b.clientWidth, h: b.clientHeight, sl: b.scrollLeft, R, nm: Math.round(hs[1].getBoundingClientRect().width), n: rs.filter((r) => { const q = r.getBoundingClientRect(); return q.top >= hb - 1 && q.bottom <= bt; }).length, all: hs.filter((h) => h.getBoundingClientRect().right <= B.left + b.clientWidth + 1).length + '/' + hs.length, cov, cut: cs.filter((c) => !c.matches('.twk-ic,.why') && c.scrollWidth > c.clientWidth + 1).map((c) => c.innerText), sm: Math.min(...cs.flatMap((c) => [...c.querySelectorAll('small')]).map((x) => parseFloat(getComputedStyle(x).fontSize))), sd: getComputedStyle(t.querySelector('small.sd')).display }; });
  const openV = async (k, o) => { const A = await openB(Object.assign({ k }, o)); await readyB(A); return A; };
  for (const ph of ['live', 'next']){ const A = await openV('pc', { vp: [1920, 1000], s: { ph } }), o = await pickB(A, 'b', true), i0 = await A.ev(() => [...T_box().querySelectorAll('table small.sd')].map((x) => getComputedStyle(x).display + parseFloat(getComputedStyle(x).fontSize))[0]); await estB(A); const e = await eye(A); await A.shot('chk_eye_1920_' + ph);
    // 真的瀏覽器有一條直的捲軸（17）；名稱欄用最長的股名（119 寬）算
    const pad = 17 + Math.max(0, 119 - e.nm), V = ['符合', '成交', '主力', '外資', '投信'].filter((h) => !(e.R[h] + pad <= e.w)); check('看盤版面・電腦 1920 寬・' + (ph === 'live' ? '盤中' : '收盤後') + '：打開預估名單，不用往右捲就看得到符合、成交、主力、外資、投信', e.sl === 0 && !V.length && !e.cut.length && e.sm >= 11, { V, e });
    const th = await A.ev(() => { const f = () => Math.round(T_box().querySelector('thead th').getBoundingClientRect().height), a = f(), k = [...T_box().querySelectorAll('thead th')].map((x) => x.dataset.slvSort); return k.map((x) => { T_box().querySelector('th[data-slv-sort="' + x + '"]').click(); return [x, f() - a]; }).filter((x) => Math.abs(x[1]) > 1); }); check('看盤版面・1920 寬：點哪一欄排序，▲▼ 都在欄名旁邊，表頭不會變高', !th.length, th);
    if (ph === 'live'){ await A.ev(() => document.getElementById('xqbZq').click()); await A.go(1); const z = await eye(A); await A.shot('chk_eye_1920_zoom'); check('看盤版面・1920 寬按「放大」：連買幾天排在數字旁邊、一檔一行，每一欄都看得到', z.sd === 'inline' && z.all.split('/')[0] === z.all.split('/')[1], z); }
    check('看盤版面・1920 寬：原本「老師連三買」的名單沒有動到（連買幾天還是寫在數字旁邊）', o && i0 === 'inline10', i0); await A.done(); }
  { const A = await openV('pc', { vp: [1536, 730], s: { ph: 'live', many: true } }); await A.ev(() => { chipAsofSet('prev'); }); await A.till(() => STK.a.chips && STK.a.chips.prevState === 'ok', 20); await estB(A); await A.till(() => T_box().querySelectorAll('tr.xqb-stk-r').length > 90); await estB(A); const e = await eye(A), txt = () => A.ev(() => T_box().querySelector('.twk-h').innerText.replace(/\s+/g, ' ')), h1 = await txt(); await A.shot('chk_eye_1536x730');
    check('看盤版面・1536×730：一打開就看得到 3 檔以上，按鈕沒有被「放大」蓋住', e.n >= 3 && !e.cov.length, e);
    check('看盤版面：說明先只寫要緊的（用幾點的價、幾檔會上榜、籌碼是哪一天、小字算到哪一天），其他收在「說明」', /用 10:32:05 的價格算，12\/18 會上榜 \d+ 檔（新進 \d+、續榜 \d+）/.test(h1) && /那幾欄是 12\/17 的/.test(h1) && /旁邊的小字算到 12\/16/.test(h1) && /說明 ▾/.test(h1) && !/不是買賣訊號/.test(h1) && h1.length < 190, h1);
    await A.ev(() => T_box().querySelector('[data-slv-more]').click()); const h2 = await txt(); await A.go(12); const h3 = await txt(); await A.ev(() => T_box().querySelector('[data-slv-more]').click()); const h4 = await txt(); check('看盤版面：按「說明」看得到完整的說明，自動更新後還開著，再按收起來', [h2, h3].every((x) => /收盤如果停在這個價/.test(x) && /量還不到 500 張的 \d+ 檔/.test(x) && /收盤才算數/.test(x) && /不是買賣訊號/.test(x) && /收起 ▴/.test(x)) && /說明 ▾/.test(h4) && !/不是買賣訊號/.test(h4), { h2, h3, h4 });
    await A.ev(() => document.getElementById('xqbZq').click()); await A.go(1); const z = await eye(A); await A.shot('chk_eye_zoom'); check('看盤版面・1536 寬按「放大」：每一欄都看得到，不用捲（連買幾天還是疊在下面，名稱長的才放得下）', z.sd === 'block' && z.all.split('/')[0] === z.all.split('/')[1] && !z.cut.length, z); await A.done(); }
  { const A = await openV('pc', { vp: [1180, 760], s: { ph: 'live', many: true } }); await estB(A); await A.go(1); const e = await eye(A), h = await A.ev(() => T_box().querySelector('.twk-h').innerText.replace(/\s+/g, ' ')); await A.shot('chk_eye_1180'); check('看盤版面・小視窗 1180×760：一打開就看得到 2 檔以上，按鈕沒有被「放大」蓋住', e.n >= 2 && !e.cov.length && /那幾欄是 12\/17 的/.test(h), { e, h }); await A.done(); }
  for (const ph of ['live', 'next', 'after']){ const A = await openV('ipadL', { s: { ph } }); await estB(A); await A.go(1); const e = await eye(A), h = await A.ev(() => T_box().querySelector('.twk-h').innerText.replace(/\s+/g, ' ')); await A.shot('chk_eye_ipadL_' + ph);
    if (ph === 'live'){ const tp = await A.ev(() => { const b = T_box().querySelector('.twk-h .fuf'); if (!b) return null; const r = b.getBoundingClientRect(), x = r.left + r.width / 2, on = (y) => { const t = document.elementFromPoint(x, y); return !!t && b.contains(t); }; let t = r.top, d = r.bottom; while (on(t - 1)) t--; while (on(d)) d++; return { see: Math.round(r.height), tap: Math.round(d - t) }; }); check('看盤版面・iPad 橫：「有股期」看起來矮，手指點得到的範圍照樣 36 以上', !!tp && tp.see <= 28 && tp.tap >= 36, tp); }
    check('看盤版面・iPad 橫・' + { live: '盤中', next: '收盤後', after: '13:55' }[ph] + '：一打開就看得到股票，說明寫得出用哪個價', e.n >= 1 && !e.cov.length && { live: /用 10:32:05 的價格算/, next: /用 12\/17 的收盤先算/, after: /先用最後的報價算/ }[ph].test(h), { e, h }); await A.done(); }
}

async function partM(){   // ---- 手機、iPad ----
  for (const k of ['phone', 'ipadL', 'ipadP']){
    const ph = k === 'phone', nm1 = ph ? '手機 390 寬' : k === 'ipadL' ? 'iPad 橫' : 'iPad 直', A = await open(k, { s: { ph: 'live', many: true } }); await A.till(() => SPK.P && SPK.rows.length > 0 && !!STK.a.chips && !!BMF.data && !!document.querySelector('[data-slv-open]'), 40); await A.go(3); const a = await A.ev(() => T_tab()); await A.ev(() => document.querySelector('[data-slv-open]').click()); await A.till(() => !!T_box().querySelector('table.slv')); await A.go(2); if (ph) await A.ev(() => phnMore(999)); const b = await A.ev(() => T_tab()); await A.shot('chk_' + k);
    const D = diff(a, b, OWN.concat(['量(張)']), ['現價', '收盤', '漲跌%', '值(億)', '名稱'], true); check(nm1 + '：原本名單的每一欄都有、順序一樣，籌碼的數字一樣', D.n >= 3 && !D.bad.length, D);
    const s = await stick(A, 200, 700); await A.shot('chk_' + k + '_scroll'); check(nm1 + '：左右捲時' + (ph ? '名稱（下面是代號）' : '代號、名稱') + '固定在左邊、沒被蓋住，表頭固定，整頁不左右跑', s.sl > 0 && s.pin.length === (ph ? 1 : 2) && Math.abs(s.pin[0][1]) <= 1 && (ph || Math.abs(s.pin[1][1] - s.pin[0][3]) <= 2) && s.top && s.g >= 0 && s.g < 40 && Math.abs(s.th[1]) <= 1 && s.over <= 0 && s.gone > 5, s);
    const fs = await A.ev(() => { const t = T_box().querySelector('table'), q = [...t.querySelectorAll('tbody tr.spk-r')].slice(0, 6); return { min: Math.min(...q.flatMap((r) => [...r.cells].map((c) => parseFloat(getComputedStyle(c).fontSize)))), small: Math.min(...q.flatMap((r) => [...r.querySelectorAll('small')].map((c) => parseFloat(getComputedStyle(c).fontSize)))), cut: q.flatMap((r) => [...r.cells].filter((c) => !c.classList.contains('twk-ic') && c.scrollWidth > c.clientWidth + 1).map((c) => c.innerText)) }; }); check(nm1 + '：字沒有縮到看不清楚、沒有被切掉', fs.min >= (ph ? 15 : 13.5) && fs.small >= 11 && !fs.cut.length, fs);
    if (ph){ const n = await A.ev(async () => { T_box().scrollLeft = 0; T_box().scrollTop = 0; const x = T_box().querySelector('tr[data-spk-code="9105"] td.n'); if (!x) return null; x.click(); await 0; const p = document.getElementById('phnInfo'); return p && !p.hidden ? p.innerText.replace(/\s+/g, ' ') : ''; }); check('手機：點「策略」那一格，跳出是哪幾個條件（不在老師連三買裡的也可以）', !!n && /9105/.test(n) && /符合 \d+ 個條件/.test(n), n); }
    await A.done();
  }
}

(async () => {
  html = await renderHome(); browser = await chromium.launch({ args: ['--no-sandbox'] });
  for (const [k, f] of [['b', partB], ['p', partP], ['m', partM], ['t', partT], ['v', partV]]) if (PART.includes(k)) try { await f(); } catch (e){ check(k + ' 這一段跑得完', false, String(e && e.stack || e).slice(0, 700)); }
  check('整支跑下來沒有程式錯誤', !errs.length, errs.slice(0, 5));
  await browser.close(); const bad = results.filter((x) => !x).length; console.log('\n' + (bad ? bad + ' 項沒過' : '全部通過') + '（共 ' + results.length + ' 項，' + Math.round((Date.now() - t00) / 1000) + ' 秒）'); process.exit(bad ? 1 : 0);
})();
