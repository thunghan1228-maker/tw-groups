// 選股頁（/pick）iPad 排法的本機檢查（2026-12-31 使用者：「新的選股頁也要做手機和 iPad 版」）。大約一分鐘。
// 測的樣子：iPad Pro 11 橫／直，整頁倍率 1、1.25、1.6；資料全部是這支自己編的（代號 91xx），時間固定在 2026-12-17（四）10:00:00，不送任何請求到正式站。
// 分段：1 大小（圖多高、名單幾列、按得到的多高、不左右跑）  2 設定那一塊  3 拖線、轉方向（圖不重載、橫直各記各的、不動到電腦的）
//   4 多檔走勢只開 2 檔  5 圖本身（樓梯版、手指畫線、不動到別的圖的版本）  6 電腦、手機不受影響
// 跑法：node build/assemble.js && node scripts/pick_ipad_check.js      PART=13（只跑第 1、3 段）      SHOTS=/某個資料夾（留截圖）      ENGINE=webkit（Safari 核心，要自己有裝）
'use strict';
require('./lib/net_guard'); const tapFix = require('./lib/webkit_tap');
const { chromium, webkit, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', PREV = '2026-12-16', SHOTS = process.env.SHOTS || '', PART = process.env.PART || 'all', t00 = Date.now();
const results = [], eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 1100))); }
// ---- 假資料：60 檔，前 45 檔主力連買 3 天以上（一打開就點好的那個條件），成交值由大到小就是代號由小到大 ----
const CODES = Array.from({ length: 60 }, (_, i) => String(9101 + i)), nm = (c) => '測試' + c;
const vol = (i) => 9000 - i * 100, BUY = CODES.slice(0, 45);
const BAND_F = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'];
const BM_F = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'];
const bar = (d, i) => ({ ts: Date.parse(d + 'T09:00:00+08:00') + i * 300000, open: 100 + i / 10, high: 101 + i / 10, low: 99 + i / 10, close: 100.5 + i / 10, volume: 100 + i });
const DAY = Array.from({ length: 200 }, (_, i) => ({ ts: new Date(Date.UTC(2026, 11, 16) - (199 - i) * 864e5).toISOString().slice(0, 10) + 'T00:00:00+00:00', open: 90 + i / 30, high: 92 + i / 30, low: 89 + i / 30, close: 91 + i / 30, volume: 2000 }));
const API = {   // 路徑開頭 → 回什麼（s＝這一頁自己的狀態，測到一半可以改）。沒列的一律回空的
  '/api/broker-main': () => ({ status: 'ok', date: PREV, updated: PREV + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: BM_F, rows: Object.fromEntries(CODES.map((c, i) => { const g = BUY.includes(c) ? 1 : -1, d = g * (200 + i); return [c, [nm(c), g * 4, d, d * 3, d * 5, d * 8, d, d * 3, d * 5, vol(i), vol(i) * 5, vol(i) * 10, vol(i) * 20, vol(i), 90000, 100, 1]]; })) }),
  '/api/band-board': (s) => ({ status: 'ok', date: DATE, live: true, session: true, asOf: s.asOf, marketAsOf: s.asOf, fields: BAND_F, rows: CODES.map((c, i) => [c, nm(c), 100, 3 - i / 10, vol(i), vol(i), 1.5, 3, 2, 0.2, 1, 0, 5, 0, 3000, 0]) }),
  '/api/chips-daily': () => ({ status: 'ok', date: PREV, dates: [PREV, '2026-12-15'], institutionalDates: [PREV, '2026-12-15'], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: Object.fromEntries(CODES.map((c, i) => [c, { name: nm(c), group: '測試族群', market: 'TSE', close: 100, prevClose: 99, changePct: 1, volume: vol(i), foreign: 10, trust: 5, dealer: 0, streak: { mf: 0, foreign: 1, trust: 1, dealer: 0 } }])) }),
  '/api/stock-models': () => ({ status: 'ok', asOf: PREV, coverage: { instLast: PREV }, mrl: null, models: [] }),
  '/api/tick-runs': (s) => ({ status: 'ok', date: DATE, live: true, session: true, asOf: s.asOf, minCount: 10, minAmount: 10000000, fields: ['code'], rows: [] }),
  '/api/pick-pops': (s) => ({ status: 'ok', date: DATE, live: true, asOf: s.asOf, since: '09:00:05', fields: ['code'], rows: [] }),
  '/api/bars5range/': () => ({ status: 'ok', bars: ['2026-12-15', PREV].flatMap((d) => Array.from({ length: 54 }, (_, i) => bar(d, i))) }),
  '/api/bars1d/': () => ({ status: 'ok', bars: DAY }), '/api/bars/': () => ({ status: 'ok', bars: Array.from({ length: 12 }, (_, i) => bar(DATE, i)) })
};
let html = '', browser = null;
const STUB = '<!doctype html><meta charset="utf-8"><title>圖</title><body style="margin:0;background:#fff"><script>try { parent.T_urls = (parent.T_urls || []).concat(location.search); } catch (_){} function openStockChart(c, n, t){ parent.T_ch = [c, n, t]; }</script>';   // 圖不是重點的那幾段放假的，載得快
// 開一頁。k＝L 橫、P 直、pc 電腦、ph 手機；o：scale 倍率、seed（localStorage）、chart（用真的圖）
async function open(k, o){
  o = o || {};
  const s = { asOf: '10:00:00', errs: [] }, dv = k === 'pc' ? { viewport: { width: 1536, height: 900 } } : Object.assign({}, devices[k === 'ph' ? 'iPhone 13' : 'iPad Pro 11' + (k === 'L' ? ' landscape' : '')], SHOTS ? {} : { deviceScaleFactor: 1 }); delete dv.defaultBrowserType;
  const ctx = await browser.newContext(Object.assign({ timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, dv)), page = await ctx.newPage(); await tapFix(browser, page);
  page.on('pageerror', (e) => s.errs.push(String(e).slice(0, 240)));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('T_s')) Object.keys(kv).forEach((x) => localStorage.setItem(x, kv[x])); sessionStorage.setItem('T_s', '1'); } catch (_){} }, Object.assign({ spkXpop: '0', guideSeen: '1', tabletScale: String(o.scale || 1.25) }, o.seed));
  await page.clock.install({ time: new Date(DATE + 'T' + s.asOf + '+08:00') });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url()); if (u.origin !== O) return r.fulfill({ status: 204, body: '' });
    if (u.pathname.startsWith('/api/')){ const f = Object.keys(API).find((x) => u.pathname.startsWith(x)); return r.fulfill({ contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(f ? API[f](s, u) : {}) }); }
    return r.fulfill({ contentType: 'text/html; charset=utf-8', body: !o.chart && /[?&](chart|embed|compact)=/.test(u.search) ? STUB : html });
  });
  await page.goto(O + '/pick', { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.launch-alert,.pk-alert{display:none !important}' });
  const ev = (f, a) => page.evaluate(f, a);
  let T = 36000;
  const go = async (sec) => { T += sec; const t = Math.floor(T), p = (v) => String(v).padStart(2, '0'); s.asOf = p(Math.floor(t / 3600)) + ':' + p(Math.floor(t / 60) % 60) + ':' + p(t % 60); await page.clock.runFor(sec * 1000); await page.waitForTimeout(60); await page.clock.runFor(100); await page.waitForTimeout(40); };
  const till = async (f, n, a) => { for (let i = 0; i < (n || 20); i++){ const v = await ev(f, a); if (v) return v; await go(1); } return ev(f, a); };
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/ipad_' + k + String(o.scale || 1.25).replace('.', '') + '_' + name + '.png' }); };
  const tap = async (sel) => { const l = page.locator(sel).first(); if (k === 'pc') await l.click(); else if (process.env.ENGINE === 'webkit') await page.tap(sel); else await l.tap(); await go(0.4); };   // Safari 核心：手指點的位置要先乘整頁倍率（tapFix，說明在 lib/webkit_tap.js）
  const drag = async (sel, dx, dy, fr) => {   // 手指按住拖。fr＝圖裡面的東西
    const b = await (fr ? page.frameLocator('#spkFrame').locator(sel) : page.locator(sel)).first().boundingBox(), x = b.x + b.width * (fr ? 0.35 : 0.5), y = b.y + b.height * (fr ? 0.4 : 0.5), P = (X, Y) => [{ x: X, y: Y }];
    if (process.env.ENGINE === 'webkit'){ const m = page.mouse; await m.move(x, y); await m.down(); for (let i = 1; i <= 8; i++){ await m.move(x + dx * i / 8, y + dy * i / 8); await page.clock.runFor(30); } await m.up(); await go(0.4); return; }   // Safari 核心送不了真的手指：那兩條線吃的是 pointer 事件，用滑鼠按著拖一樣走到
    const c = await ctx.newCDPSession(page);
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: P(x, y) }); for (let i = 1; i <= 8; i++){ await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: P(x + dx * i / 8, y + dy * i / 8) }); await page.clock.runFor(30); }
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await go(0.4);
  };
  const rot = async () => { const v = page.viewportSize(); await page.setViewportSize({ width: v.height, height: v.width }); await go(0.6); };
  const X = { k, s, ctx, page, ev, go, till, shot, tap, drag, rot, done: async () => { const e = s.errs.slice(); await ctx.close(); return e; } };
  await till(() => typeof SPK !== 'undefined' && SPK.on && document.querySelectorAll('#spkList tr[data-spk-code]').length > 0); await go(1);
  return X;
}
const box = (X, sel) => X.ev((q) => { const e = document.querySelector(q); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, sel);
const geo = async (X) => Object.fromEntries(await Promise.all([['head', '.spk-head'], ['stock', '#spkStock'], ['find', '.spk-find'], ['frame', '#spkFrame'], ['lcol', '.spk-lcol'], ['rcol', '.spk-rcol'], ['conds', '#spkConds'], ['list', '#spkList'], ['bar', '.spb-bar']].map(async ([n, q]) => [n, await box(X, q)])));
const seen = (X) => X.ev(() => { const L = document.getElementById('spkList').getBoundingClientRect(), th = document.querySelector('#spkList thead'), t = th ? th.getBoundingClientRect().bottom : L.top; return [...document.querySelectorAll('#spkList tr[data-spk-code]')].filter((x) => { const r = x.getBoundingClientRect(); return r.top >= t - 1 && r.bottom <= L.bottom + 1; }).length; });
const small = (X, sel, min) => X.ev(([sel, min]) => [...document.querySelectorAll(sel)].filter((x) => x.getClientRects().length).map((x) => { const r = x.getBoundingClientRect(); return [x.textContent.trim().slice(0, 12), Math.round(r.width), Math.round(r.height)]; }).filter((x) => x[1] > 0 && x[2] < min - 0.5), [sel, min]);

const PARTS = {};
PARTS[1] = async () => {   // ===== 大小 =====
  for (const [k, sc, fh, n] of [['L', 1, 600, 8], ['L', 1.25, 450, 6], ['L', 1.6, 330, 4], ['P', 1, 380, 6], ['P', 1.25, 290, 4], ['P', 1.6, 200, 2]]){
    const X = await open(k, { scale: sc }), g = await geo(X), v = await seen(X), t = (k === 'L' ? '橫' : '直') + '・倍率 ' + sc;
    const m = await X.ev(() => ({ w: document.documentElement.scrollWidth - innerWidth, W: innerWidth, cls: document.getElementById('spkPage').className, n: SPK.rows.length, tvm: !!document.querySelector('.spk-find .tvm-open').getClientRects().length, over: [...document.querySelectorAll('#spkPage .spk-head > *, #spkPage .spk-find > *, #spkPage .spb-bar > *')].filter((x) => x.getClientRects().length && x.getBoundingClientRect().right > innerWidth + 1).map((x) => x.textContent.trim().slice(0, 10)) }));
    check(t + '：iPad 的排法、名單 45 檔、整頁不左右跑、鈕沒有超出畫面', /\bspb\b/.test(m.cls) && !/spk-ph/.test(m.cls) && /spk-pt/.test(m.cls) === (k === 'P') && m.n === 45 && m.w <= 1 && !m.over.length && m.tvm, m);
    check(t + '：' + (k === 'L' ? '圖在左、名單在右' : '圖在上、名單在下') + '，最上面一列；圖至少 ' + fh + ' 高、名單看得到 ' + n + ' 列以上', g.head.h <= 50 && (k === 'L' ? g.lcol.r <= g.rcol.l + 1 && Math.abs(g.lcol.t - g.rcol.t) <= 2 : g.lcol.b <= g.rcol.t + 1 && g.rcol.w > m.W * 0.9) && g.stock.h <= 46 && g.find.h <= 48 && g.frame.h >= fh && v >= n, { f: g.frame.h, v, head: g.head.h, l: g.lcol, r: g.rcol });
    const sm = (await small(X, '#spkPage .spk-head button, #spkPage .spk-find button, #spkPage .spb-bar button, #sptTabs button, #spkSel button:not(.x), #spkConds .spk-c', 36)).concat(await small(X, '#spkList tr[data-spk-code]', 40)); check(t + '：按得到的都夠高（鈕 36、名單一列 40）', !sm.length, sm);
    const fs = await X.ev(() => [...document.querySelectorAll('#spkPage input, #spkPage select')].filter((x) => x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 16).map((x) => (x.id || x.className || x.tagName + ' ' + x.parentElement.className) + ' ' + getComputedStyle(x).fontSize)); check(t + '：輸入框、下拉的字 16 以上（不然會自己放大整頁）', !fs.length, fs);
    await X.shot('open'); { const w = await X.ev(() => { const q = document.getElementById('spkQ'), s = getComputedStyle(q), c = document.createElement('canvas').getContext('2d'), nav = document.querySelector('#spkPage .spk-nav').getBoundingClientRect(); c.font = s.font; return { gap: Math.round(nav.left - Math.max(...[...document.querySelectorAll('#spkPage .spk-find > :not(.spk-nav)')].filter((x) => x.getClientRects().length && x.getBoundingClientRect().height > 30).map((x) => x.getBoundingClientRect().right))), room: Math.round(q.offsetWidth - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth) - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)), need: Math.ceil(c.measureText(q.placeholder).width) }; }); check(t + '：「多檔」跟「◀」沒有疊在一起，「查股票」看得完整', w.gap >= 2 && w.room >= w.need, w); }
    { const w = await X.ev(() => { const x = document.querySelector('#spkSel .spk-tag i, .spk-selbar .spk-tag i'), r = x.getBoundingClientRect(), n = document.querySelector('.spk-selbar .spk-cnt').getBoundingClientRect(); return { hit: [0.15, 0.5, 0.85].every((f) => document.elementFromPoint(r.left + r.width * f, r.top + r.height / 2) === x), x: [r.left, r.right].map(Math.round), cnt: Math.round(n.left) }; }); check(t + '：只點一個條件時，那顆 ✕ 沒有被檔數蓋住', w.hit, w); }
    { const c = await X.ev(() => { const L = document.getElementById('spkConds').getBoundingClientRect(), r = document.querySelector('#sptBody .spk-c').getBoundingClientRect(); return [r.height, Math.min(L.bottom, r.bottom) - r.top].map(Math.round); }); check(t + '：一打開就看得到第一排條件（不是只剩技術篩選）', c[1] >= c[0] * 0.7, c); }
    if (sc === 1.25){ const bad = []; for (const id of await X.ev(() => [...document.querySelectorAll('#sptTabs button[data-spk-tab]')].map((b) => b.dataset.spkTab))){ await X.ev((i) => document.querySelector('#sptTabs button[data-spk-tab="' + i + '"]').click(), id); await X.go(0.5); const z = (await small(X, '#spkConds button, #spkConds .spt-tech select', 36)).slice(0, 4), w = await X.ev(() => document.documentElement.scrollWidth - innerWidth); if (z.length || w > 1) bad.push([id, z, w]); } check(t + '：每一個分頁裡面按得到的都有 36 高，都不左右跑', !bad.length, bad); }
    const e = await X.done(); check(t + '：沒有網頁錯誤', !e.length, e);
  }
};
PARTS[2] = async () => {   // ===== 設定那一塊 =====
  for (const k of ['L', 'P']){
    const X = await open(k), t = k === 'L' ? '橫' : '直';
    const a = await X.ev(() => ({ opts: !!document.getElementById('spkOpts').getClientRects().length, act: !!document.getElementById('spkAct').getClientRects().length })); await X.tap('#spbSetBtn'); await X.shot('set');
    const b = await X.ev(() => { const p = document.getElementById('spbSet'), r = p.getBoundingClientRect(); return { on: !p.hidden, in: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, ov: p.scrollWidth - p.clientWidth, has: ['spkOpts', 'spkIc', 'spkAct', 'spbVol', 'spbDate'].map((i) => p.contains(document.getElementById(i))), etf: !!p.querySelector('[data-etf-on]') }; });
    check(t + '：「設定」平常收著，點一下打開——主力用什麼、名單算到、細產業、量門檻、資料日期、ETF 專區都在裡面，沒有超出畫面', !a.opts && !a.act && b.on && b.in && b.ov <= 1 && b.has.every(Boolean) && b.etf, { a, b });
    const sm = await small(X, '#spbSet button:not(.vmic)', 36); check(t + '：設定裡面按得到的都夠高', !sm.length, sm);
    await X.page.locator('#spbVol input').fill('2000'); await X.page.locator('#spbVol input').blur(); await X.go(1.2); const v = await X.ev(() => ({ v: SPK.x.vol, b: document.getElementById('spbSetBtn').textContent })); check(t + '：改了量門檻就算數，鈕上寫「改 1 項」', v.v === 2000 && /改 1 項/.test(v.b), v);
    await X.page.touchscreen.tap(...Object.values(await X.ev(() => { const r = document.querySelector('#spkStock').getBoundingClientRect(); return { x: r.left + 60, y: r.top + 20 }; }))); await X.go(0.4); const c = await X.ev(() => document.getElementById('spbSet').hidden); check(t + '：點外面就收起來', c === true, c);
    await X.tap('#spbMy'); const m = await X.ev(() => { const p = document.getElementById('spkMenu'), r = p.getBoundingClientRect(); return { on: !p.hidden && r.height > 40, in: r.left >= 0 && r.right <= innerWidth + 1 }; }); check(t + '：「我的條件」打得開、沒有超出畫面', m.on && m.in, m);
    const e = await X.done(); check(t + '：設定沒有網頁錯誤', !e.length, e);
  }
};
PARTS[3] = async () => {   // ===== 拖線、轉方向 =====
  const X = await open('L'), ls = () => X.ev(() => Object.fromEntries(Object.keys(localStorage).filter((x) => /^(spkRW|spkCH|spbPH)/.test(x)).sort().map((x) => [x, localStorage.getItem(x)])));
  await X.ev(() => { document.getElementById('spkFrame').contentWindow.T_mark = 7; window.T_n = (window.T_urls || []).length; });
  const a = await geo(X); await X.drag('.spk-split', 60, 0); const b = await geo(X); check('橫著：左右那條線用手指拖得動，圖變寬、名單變窄', b.lcol.w - a.lcol.w > 40 && a.rcol.w - b.rcol.w > 40, { a: a.lcol.w, b: b.lcol.w });
  await X.drag('.spk-hsplit', 0, 60); const c = await geo(X); check('橫著：條件｜名單那條線用手指拖得動', c.conds.h - b.conds.h > 40 && b.list.h - c.list.h > 40, { b: b.conds.h, c: c.conds.h });
  const l1 = await ls(); await X.rot(); const d = await geo(X), cls = await X.ev(() => document.getElementById('spkPage').className); check('轉成直的：圖在上、名單在下，橫著拖過的大小不會帶過來', /spk-pt/.test(cls) && d.lcol.b <= d.rcol.t + 1 && d.lcol.w > 600 && d.frame.h >= 290, { cls, d });
  await X.drag('.spk-split', 0, 80); const e = await geo(X); check('直著：圖和名單中間那條線上下拖得動', e.lcol.h - d.lcol.h > 60, { d: d.lcol.h, e: e.lcol.h });
  await X.drag('.spk-split', 0, 900); const f = await geo(X); check('直著：拖過頭也留得住下面的條件和名單', f.rcol.h >= 280 && f.rcol.b <= 956 && f.list.h >= 118 && f.list.b <= f.rcol.b + 1, f);
  await X.drag('.spk-hsplit', 0, 60); const f2 = await geo(X); check('直著、圖拖到最高：條件｜名單那條線往下拖，條件不會反而變矮，名單還在畫面裡', f2.conds.h >= f.conds.h - 1 && f2.list.h >= 118 && f2.list.b <= f2.rcol.b + 1, { f, f2 }); await X.ev(() => { localStorage.removeItem('spkCHP'); spkHSplitApply(); });
  await X.drag('.spk-split', 0, -900); const g = await geo(X); check('直著：往上拖過頭，圖還有 200 高', g.lcol.h >= 195, g.lcol);
  await X.rot(); const h = await geo(X), l2 = await ls(); check('轉回橫的：剛剛橫著拖過的大小還在', Math.abs(h.lcol.w - c.lcol.w) <= 2 && Math.abs(h.conds.h - c.conds.h) <= 2, { c: [c.lcol.w, c.conds.h], h: [h.lcol.w, h.conds.h] });
  check('大小橫、直分開記，不動到電腦版記的那兩個', eq(Object.keys(l1), ['spkCHL', 'spkRWL']) && !('spkRW' in l2) && !('spkCH' in l2) && 'spbPH' in l2, { l1, l2 });
  const m = await X.ev(() => ({ mark: document.getElementById('spkFrame').contentWindow.T_mark, n: (window.T_urls || []).length - window.T_n })); check('轉方向、拖線都沒有重新載入圖', m.mark === 7 && m.n === 0, m);
  const er = await X.done(); check('拖線、轉方向沒有網頁錯誤', !er.length, er);
};
PARTS[4] = async () => {   // ===== 多檔走勢 =====
  for (const k of ['L', 'P']){
    const X = await open(k), t = k === 'L' ? '橫' : '直'; await X.tap('.spk-find .tvm-open'); await X.go(2); await X.shot('tvm');
    const st = () => X.ev(() => { const w = [...document.querySelectorAll('#tvmBox .tvm-p')].filter((x) => x.getClientRects().length).map((x) => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }); return { host: TVM.host, w, max: SPK.max, url: (window.T_urls || []).filter((u) => /tvm=1/.test(u)).every((u) => /padpc=1/.test(u)) && (window.T_urls || []).filter((u) => /tvm=1/.test(u)).length === 2, n: [...document.querySelectorAll('#tvmBox [data-tvm-n]')].filter((x) => x.getClientRects().length).length }; });
    const a = await st(), side = a.w.length === 2 && (k === 'L' ? a.w[1][0] > a.w[0][0] + 100 && a.w[1][1] === a.w[0][1] : a.w[1][1] > a.w[0][1] + 100 && a.w[1][0] === a.w[0][0]); check(t + '：多檔走勢只開 2 檔、' + (k === 'L' ? '左右' : '上下') + '排，沒有 3 檔、4 檔可以選；一打開就放大', a.host === 'pick' && side && a.max && a.url && !a.n, a);
    await X.rot(); const turned = (b) => b.w.length === 2 && (k === 'L' ? b.w[1][1] > b.w[0][1] + 100 : b.w[1][0] > b.w[0][0] + 100); let b = await st(); for (let i = 0; i < 10 && !turned(b); i++){ await X.go(0.3); b = await st(); }   // 排法是量到框的大小變了才換，慢的機器要多等一下；換不過來還是會紅
    check(t + '：多檔走勢轉方向，排法跟著換', turned(b), b.w); await X.rot();
    await X.tap('[data-spk-max]'); const c = await geo(X), cd = await X.ev(() => document.querySelectorAll('#spkList tr[data-spk-code]')[5].dataset.spkCode); check(t + '：按「還原」名單回來，多檔走勢還開著', c.list && c.list.h > 80 && (await st()).host === 'pick', c.list);
    await X.ev((q) => document.querySelector('#spkList tr[data-spk-code="' + q + '"]').scrollIntoView({ block: 'center' }), cd); await X.tap('#spkList tr[data-spk-code="' + cd + '"] td:visible'); await X.go(1); const p = await X.ev(() => document.querySelector('#tvmBox .tvm-p').textContent); check(t + '：點名單上的股票，換掉選取的那一格', p.includes(cd), p.slice(0, 60));
    await X.tap('#tvmBox [data-tvm-x]'); const d = await X.ev(() => ({ host: TVM.host, max: SPK.max })); check(t + '：「回 K 線圖」關得掉，名單還在', !d.host && !d.max, d);
    const e = await X.done(); check(t + '：多檔走勢沒有網頁錯誤', !e.length, e);
  }
};
PARTS[5] = async () => {   // ===== 圖本身 =====
  const X = await open('L', { chart: true, seed: { chartKitVer: 'boll' } });
  await X.till(() => { const w = document.getElementById('spkFrame').contentWindow; try { return w.eval('typeof currentChart !== "undefined" && currentChart && kitVer()'); } catch (_){ return false; } }, 25); await X.go(2); await X.shot('chart');
  const a = await X.ev(() => { const w = document.getElementById('spkFrame').contentWindow, d = w.document; return { v: w.eval('kitVerKey()'), pc: d.body.classList.contains('chart-padpc'), over: d.getElementById('chartModalInner').scrollWidth - d.getElementById('chartModalInner').clientWidth, small: [...d.querySelectorAll('#chartTabs button')].filter((x) => x.getClientRects().length && x.getBoundingClientRect().height < 31).map((x) => x.textContent.slice(0, 8)) }; });
  check('圖內定是樓梯版（別的圖選了別的版本也一樣），圖裡面沒有左右跑、鈕夠高', a.v === 'ref' && a.pc && a.over <= 1 && !a.small.length, a);
  const pop = () => X.ev(() => { const p = document.getElementById('sinfPop'); if (!p || p.hidden) return null; const r = p.getBoundingClientRect(), c = document.elementFromPoint(r.left + 40, r.top + 16), b = p.querySelector('[data-sinf-x]').getBoundingClientRect(); return { t: p.querySelector('.sinf-h').textContent, in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, top: !!c && p.contains(c), x: Math.round(Math.min(b.width, b.height)), ft: p.querySelector('.sinf-ft').textContent }; });
  const sb = X.page.frameLocator('#spkFrame').locator('#chartTabs [data-sinf-open]'); await sb.scrollIntoViewIfNeeded(); await X.go(0.3); const sr = await sb.boundingBox(); await X.page.touchscreen.tap(sr.x + sr.width / 2, sr.y + sr.height / 2); await X.go(1); const q1 = await pop(); await X.shot('sinf'); await X.tap('#spkList tr[data-spk-code="9102"] td:visible'); await X.go(2); const q2 = await pop(); if (q2) await X.tap('#sinfPop [data-sinf-x]'); const q3 = await pop();
  check('圖上的「個股資訊」按了會開視窗、蓋在最上面，名單換一檔跟著換，✕ 關得掉', q1 && /9101/.test(q1.t) && q1.in && q1.top && q1.x >= 36 && !/ETF、指數/.test(q1.ft) && q2 && /9102/.test(q2.t) && !q3, { q1, q2, q3 }); check('名單上面那一排沒有多出第二顆「個股資訊」', !(await X.ev(() => document.querySelector('#spkStock [data-sinf-open]'))));
  await X.ev(() => { document.getElementById('spkFrame').contentWindow.eval('kitVerSet("rsi")'); }); await X.go(1); const b = await X.ev(() => [localStorage.getItem('spkKver'), localStorage.getItem('chartKitVer')]); check('在圖上換版本：這一頁記住，不動到別的圖的版本', b[0] === 'rsi' && b[1] === 'boll', b);
  const e = await X.done(); check('圖沒有網頁錯誤', !e.length, e);
  const Y = await open('P', { chart: true, scale: 1.6 }); await Y.till(() => { try { return document.getElementById('spkFrame').contentWindow.eval('typeof currentChart !== "undefined" && currentChart && kitVerKey()'); } catch (_){ return false; } }, 25); await Y.go(2); await Y.shot('chart');
  const sub = () => Y.ev(() => { const d = document.getElementById('spkFrame').contentWindow.document; return { h: d.defaultView.innerHeight, k: d.getElementById('klineCanvas').clientHeight, sub: [...d.querySelectorAll('#chartModalInner > .slot-on')].filter((x) => x.getClientRects().length).length }; }), m = await sub(); await Y.tap('[data-spk-max]'); await Y.go(1.5); const n = await sub();
  check('直著、倍率開到最大：圖矮的時候先收副圖，K 線至少 100 高；按「放大」副圖就回來', m.h < 280 && m.k >= 100 && !m.sub && n.sub > 0 && n.k > m.k, { m, n }); const ye = await Y.done(); check('直著的圖沒有網頁錯誤', !ye.length, ye);
};
PARTS[6] = async () => {   // ===== 電腦、手機不受影響 =====
  const P = await open('pc'), p = await P.ev(() => ({ cls: document.getElementById('spkPage').className, spb: document.querySelectorAll('[id^="spb"],[class^="spb-"]').length, url: spkChartUrl('9101', '測試9101'), body: document.body.className, tvm: !!document.querySelector('.spk-find .tvm-open').getClientRects().length, ph: document.getElementById('spkQ').placeholder })); const pe = await P.done();
  check('電腦：沒有 iPad 那幾塊，圖的網址也沒有多東西', !/\bspb\b|spk-tch/.test(p.cls) && !p.spb && !/padpc/.test(p.url) && !/spk-pad/.test(p.body) && p.tvm && !/^查股票$/.test(p.ph) && !pe.length, { p, pe });
  const H = await open('ph'), h = await H.ev(() => ({ cls: document.getElementById('spkPage').className, set: !!document.getElementById('spbSet'), tvm: [...document.querySelectorAll('#spkPage .tvm-open')].some((x) => x.getClientRects().length) })), he = await H.done(); check('手機：不是 iPad 的排法，沒有「多檔走勢」', /spk-ph/.test(h.cls) && !/\bspb\b/.test(h.cls) && !h.set && !h.tvm && !he.length, { h, he });
};
(async () => {
  html = await renderHome(); browser = await (process.env.ENGINE === 'webkit' ? webkit : chromium).launch();
  for (const k of ['1', '2', '3', '4', '5', '6']) if (PART === 'all' || PART.includes(k)) await PARTS[k]();
  await browser.close();
  const bad = results.filter((x) => !x).length; console.log('\n' + (bad ? '❌ ' + bad + ' 項沒過' : '✅ 全部通過') + '，共 ' + results.length + ' 項，' + ((Date.now() - t00) / 1000).toFixed(0) + ' 秒');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
