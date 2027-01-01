// 選股頁（/pick）手機、iPad 版的本機檢查（2026-12-31 使用者：「新的選股頁也要做手機和 iPad 版」）。全部跑完一分鐘內。
// 測的樣子：iPhone 13 直／橫、iPad Pro 11 橫／直；資料全部是這支自己編的（代號 91xx），時間固定在 2026-12-17（四）10:00:00，沒擋到的請求一律不送到正式站。
// 分段（一段一個函式，PARTS 那張表）：
//   0 打得開（四種畫面掛的樣式對、頁面不左右跑、點一檔該去哪裡、切回舊版的不開、電腦不受影響）
//   a 手機：最上面一列、「⋯」、條件和名單      b iPad：左圖右名單、直著上下排      c 大盤產業（手機、iPad）      d 盤中跳窗、入口大鈕、教學
//   e 四塊合起來才有的（跳窗和名單、選單、放大的泡泡圖疊在一起，上一頁一次關一張）
//   細的在各自那一支：手機 pick_phone_check.js、iPad pick_ipad_check.js、大盤產業 pick_ind_mobile_check.js
// 跑法：node build/assemble.js && node scripts/pick_mobile_check.js      PART=0／a／b／c／d／e（可以寫好幾個，例如 PART=0d）      SHOTS=/某個資料夾（留截圖）
//   ENGINE=webkit：用 Safari 核心跑（只有 GitHub 的 mobile-check.yml 有裝）
'use strict';
require('./lib/net_guard'); const tapFix = require('./lib/webkit_tap');
const { chromium, webkit, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', PREV = '2026-12-16', SHOTS = process.env.SHOTS || '', PART = process.env.PART || 'all', t00 = Date.now();
const WK = process.env.ENGINE === 'webkit';
const DEV = { phone: 'iPhone 13', phoneL: 'iPhone 13 landscape', ipadL: 'iPad Pro 11 landscape', ipadP: 'iPad Pro 11' }, isPh = (k) => /^phone/.test(k);
const results = [], eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 1100))); }

// ---- 假資料：60 檔，前 45 檔主力連買 3 天以上（一打開就點好的那個條件），成交值由大到小就是代號由小到大 ----
const CODES = Array.from({ length: 60 }, (_, i) => String(9101 + i)), nm = (c) => '測試' + c, KIND = { f: '焦點', h: '高危', u: '紅線・首次天燈', v: '紅線・長線翻多' };
const vol = (i) => 9000 - i * 100, BUY = CODES.slice(0, 45);
const RUN_F = ['code', 'side', 'n', 'lots', 'amt', 'lit', 'xSide', 'xTime', 'xPrice', 'xn', 'xLots', 'xAmt', 'xBuy', 'xSell'], POP_F = ['code', 'name', 'kind', 'time', 'late', 'price', 'on', 'now', 'chg', 'vol', 'turn', 'vol1', 'chg1'];
const POP = (code, kind, time, o) => { o = Object.assign({ late: 0, on: 1, chg: 3 }, o); return [code, nm(code), kind, time, o.late, 100, o.on, 103, o.chg, 12000, 12, 4000, 1]; };   // 盤中選股的一筆
const EST = (code, was, m) => [code, nm(code), 98.7, 1.2, 5000, 4000, m, 0, m, was, null, 95, 'live'];   // 預估名單的一筆：was＝昨天在不在、m＝照現在價進哪一邊
const BAND_F = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'];
const BM_F = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'];
const bar = (d, i) => ({ ts: d + 'T' + String(9 + Math.floor(i / 12)).padStart(2, '0') + ':' + String(i * 5 % 60).padStart(2, '0') + ':00+08:00', open: 100 + i / 10, high: 101 + i / 10, low: 99 + i / 10, close: 100.5 + i / 10, volume: 100 + i });
const DAY = Array.from({ length: 200 }, (_, i) => ({ ts: new Date(Date.UTC(2026, 11, 16) - (199 - i) * 864e5).toISOString().slice(0, 10) + 'T00:00:00+00:00', open: 90 + i / 30, high: 92 + i / 30, low: 89 + i / 30, close: 91 + i / 30, volume: 2000 }));
const API = {   // 路徑開頭 → 回什麼（s＝這一頁自己的狀態，測到一半可以改）。沒列的一律回空的
  '/api/broker-main': () => ({ status: 'ok', date: PREV, updated: PREV + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: BM_F, rows: Object.fromEntries(CODES.map((c, i) => { const g = BUY.includes(c) ? 1 : -1, d = g * (200 + i); return [c, [nm(c), g * 4, d, d * 3, d * 5, d * 8, d, d * 3, d * 5, vol(i), vol(i) * 5, vol(i) * 10, vol(i) * 20, vol(i), 90000, 100, 1]]; })) }),
  '/api/band-board': (s) => ({ status: 'ok', date: DATE, live: true, session: true, asOf: s.asOf, marketAsOf: s.asOf, fields: BAND_F, rows: CODES.map((c, i) => [c, nm(c), 100, 3 - i / 10, vol(i), vol(i), 1.5, 3, 2, 0.2, 1, 0, 5, 0, 3000, 0]) }),
  '/api/chips-daily': () => ({ status: 'ok', date: PREV, dates: [PREV, '2026-12-15'], institutionalDates: [PREV, '2026-12-15'], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: Object.fromEntries(CODES.map((c, i) => [c, { name: nm(c), group: '測試族群', market: 'TSE', close: 100, prevClose: 99, changePct: 1, volume: vol(i), foreign: 10, trust: 5, dealer: 0, streak: { mf: 0, foreign: 1, trust: 1, dealer: 0 } }])) }),
  '/api/stock-models': () => ({ status: 'ok', asOf: PREV, coverage: { instLast: PREV }, mrl: null, models: [] }),
  '/api/tick-runs': (s) => ({ status: 'ok', date: DATE, live: true, session: true, asOf: s.asOf, minCount: 10, minAmount: 10000000, fields: RUN_F, rows: [...s.runs].map(([c, x]) => [c, -x.s, 1, 1, 10, 0, x.s, x.t, 100, 12, 345, x.a || 8000, 0, 0]) }),
  '/api/pick-pops': (s) => ({ status: 'ok', date: DATE, live: true, asOf: s.asOf, since: '09:00:05', fields: POP_F, rows: s.pops }),
  '/api/stair-live': (s) => ({ status: 'ok', date: DATE, phase: 'live', base: PREV, state: 'ok', main: 'ok', asOf: s.asOf, fields: ['code', 'name', 'price', 'chg', 'vol', 'v20', 'm', 't', 'k', 'was', 'need', 'keep', 'src'], rows: s.est }),
  '/api/bars5range/': () => ({ status: 'ok', bars: ['2026-12-15', PREV].flatMap((d) => Array.from({ length: 54 }, (_, i) => bar(d, i))) }),
  '/api/bars1d/': () => ({ status: 'ok', bars: DAY }), '/api/bars/': () => ({ status: 'ok', bars: Array.from({ length: 12 }, (_, i) => bar(DATE, i)) })
};
// 大盤產業：4 個細產業（各 8 檔）、1 個產業。一個族群的數字：[日期, 收, 昨收, 成交值, 20 日均值, 幾個樓梯呈多, …]
const XQN = ['測試散熱', '測試連接器', '測試伺服器', '測試重電'], XQK = (i) => 'I9000' + (10 + i), XQM = (i) => CODES.slice(i * 8, i * 8 + 8), LVV = [[2, 1.6, 900, 4], [-1, 1.8, 700, -4], [1.5, 0.8, 600, 4], [-3, 2, 500, -4], [0.5, 1, 400, 0]].map(([p, vr, a, st]) => { const c = 1000 * (1 + p / 100), v = Math.round(a / vr); return [DATE, c, 1000, a, v, st, c, c, v * 4, v * 5]; });
const LVS = Object.fromEntries(XQN.flatMap((n, i) => [['xq:' + XQK(i), LVV[i]], ['cap:' + XQK(i), LVV[i]]]).concat([['ind:T000', LVV[4]], ['node:T100', LVV[4]]]));
Object.assign(API, {
  '/xq-ic.json': () => ({ source: '測試', updated: PREV, indices: XQN.map((n, i) => ({ name: n + '指標', code: XQK(i), members: XQM(i).map((c) => ({ code: c, name: nm(c) })), ref: { date: PREV, close: 5000 + i, prev: 4990 } })) }),
  '/ic-chain.json': () => ({ source: '測試', updated: PREV, names: Object.fromEntries(CODES.map((c) => [c, nm(c)])), industries: [{ id: 'T000', name: '測試產業', nodes: [{ id: 'T100', name: '測試節點', pos: '上游', codes: CODES.slice(0, 8) }] }] }),
  '/api/ic-index-bars': () => ({ status: 'ok', bars: DAY, members: [] }),
  '/api/ic-index': (s, u) => (u.searchParams.get('date') || u.searchParams.get('day') ? { status: 'empty', levels: {} } : { status: 'ok', date: DATE, building: false, levels: LVS, extra: [], dates: [DATE, PREV] }),
  '/api/ic-quotes': (s, u) => ({ status: 'ok', quoteDate: DATE, quoteTime: s.asOf, quotes: Object.fromEntries((u.searchParams.get('codes') || '').split(',').filter((c) => CODES.includes(c)).map((c) => [c, { price: 100 + (+c % 7), changePercent: +c % 7, volume: vol(CODES.indexOf(c)), open: 100, high: 107, low: 99, prevClose: 100 }])) })
});
let html = '', browser = null;
const STUB = '<!doctype html><meta charset="utf-8"><title>圖</title><body style="margin:0;background:#fff;font:16px sans-serif"><script>var q = new URLSearchParams(location.search); try { parent.T_url = location.href; } catch (_){} function openStockChart(c, n, t){ parent.T_ch = [c, n, t]; document.body.textContent = "K 線圖 " + c + " " + t; }</script>';   // 圖不是這支要測的：外框裡放這個假的，快很多。要真的圖：open(…, { chart: 1 })
// 開一頁。k＝DEV 的鍵、或 'pc'。o：path、seed（localStorage）、pops／runs／est（三個跳窗的資料）、time、chart、keep（畫面上別的提醒照放）
async function open(k, o){
  o = o || {};
  const s = { asOf: o.time || '10:00:00', runs: new Map(o.runs || []), pops: o.pops || [], est: o.est || [], q: [], errs: [], shots: 0 };
  const dv = k === 'pc' ? { viewport: { width: 1536, height: 900 } } : Object.assign({}, devices[DEV[k]], SHOTS ? {} : { deviceScaleFactor: 1 }); delete dv.defaultBrowserType;
  const ctx = await browser.newContext(Object.assign({ timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, dv)), page = await ctx.newPage(); await tapFix(browser, page);
  page.on('pageerror', (e) => s.errs.push(String(e).slice(0, 240)));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('T_s')) Object.keys(kv).forEach((x) => localStorage.setItem(x, kv[x])); sessionStorage.setItem('T_s', '1'); } catch (_){} }, Object.assign({ spkXpopMin: '1000' }, o.seed));
  await page.addInitScript(() => addEventListener('resize', (e) => { if (window.__noRz && e.isTrusted) e.stopImmediatePropagation(); }));   // __noRz＝裝成瀏覽器沒說「寬度變了」（要比網頁自己的程式先裝）
  await page.clock.install({ time: new Date(DATE + 'T' + s.asOf + '+08:00') });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url()); if (u.origin !== O) return r.fulfill({ status: 204, body: '' });
    const f = Object.keys(API).find((x) => u.pathname.startsWith(x)); if (f || u.pathname.startsWith('/api/')){ s.q.push(u.pathname); return r.fulfill({ contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(f ? API[f](s, u) : {}) }); }
    return r.fulfill({ contentType: 'text/html; charset=utf-8', body: !o.chart && /[?&](chart|embed|compact)=/.test(u.search) ? STUB : html });
  });
  await page.goto(O + (o.path || '/pick'), { waitUntil: 'domcontentloaded' });
  if (!o.keep) await page.addStyleTag({ content: '#remindModal,.launch-alert,.pk-alert:not(#spkXpop):not(#spkEpop):not(#spkFpop){display:none !important}' });
  const ev = (f, a) => page.evaluate(f, a);
  let T = s.asOf.split(':').reduce((a, x) => a * 60 + +x, 0);
  const go = async (sec) => { T += sec; const t = Math.floor(T), p = (v) => String(v).padStart(2, '0'); s.asOf = p(Math.floor(t / 3600)) + ':' + p(Math.floor(t / 60) % 60) + ':' + p(t % 60); await page.clock.runFor(sec * 1000); await page.waitForTimeout(60); await page.clock.runFor(100); await page.waitForTimeout(40); };   // 時間往前走幾秒（後端那邊的時間一起走）
  const till = async (f, n, a) => { for (let i = 0; i < (n || 20); i++){ const v = await ev(f, a); if (v) return v; await go(1); } return ev(f, a); };
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/pm_' + k + '_' + name + '.png' }); };
  const tap = async (sel) => { const l = page.locator(sel).first(); if (k === 'pc') await l.click(); else if (process.env.ENGINE === 'webkit') await page.tap(sel); else await l.tap(); await go(0.2); };   // Safari 核心：手指點的位置要先乘整頁倍率（tapFix，說明在 lib/webkit_tap.js）
  const X = { k, s, ctx, page, ev, go, till, shot, tap, done: async () => { const e = s.errs.slice(); await ctx.close(); return e; } };
  if (!o.path) await till(() => typeof SPK !== 'undefined' && SPK.on && document.querySelectorAll('#spkList tr[data-spk-code]').length > 0);
  return X;
}
const rows = (X) => X.ev(() => { const a = SPK.rows.map((r) => r.code), b = [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => x.dataset.spkCode); return b.length && b.every((c, i) => c === a[i]) ? a : ['畫面跟資料對不起來', b.length, a.length]; });   // 名單整份（手機先畫前面幾十列，往下捲才接著畫；畫出來的要跟資料同一個順序）
const small = (X, sel, min) => X.ev(([sel, min]) => [...document.querySelectorAll(sel)].filter((x) => x.getClientRects().length).map((x) => { const r = x.getBoundingClientRect(); return [x.textContent.trim().slice(0, 12), Math.round(r.width), Math.round(r.height)]; }).filter((x) => x[2] < min - 0.5), [sel, min]);   // 比 min 矮的（按不到的）
const wide = (X) => X.ev(() => document.documentElement.scrollWidth - window.innerWidth);   // 整頁左右跑出去多少（要 ≤ 1）

const box = (X, sel) => X.ev((q) => { const e = document.querySelector(q); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, sel);
const seen = (X) => X.ev(() => { const L = document.getElementById('spkList').getBoundingClientRect(), t = document.querySelector('#spkList thead').getBoundingClientRect().bottom, D = document.getElementById('spkDock'), d = D && document.getElementById('spkPage').classList.contains('spk-ph') ? D.getBoundingClientRect().top : innerHeight, b = Math.min(L.bottom, d, innerHeight); return [...document.querySelectorAll('#spkList tr[data-spk-code]')].filter((x) => { const r = x.getBoundingClientRect(); return r.top >= t - 1 && r.bottom <= b + 1; }).length; });   // 整列看得到的有幾檔（手機的跳窗蓋住的不算）
const font = (X, sel, min) => X.ev(([sel, min]) => [...document.querySelectorAll(sel)].filter((x) => x.getClientRects().length && x.type !== 'checkbox' && parseFloat(getComputedStyle(x).fontSize) < min).map((x) => (x.id || x.className || x.tagName) + ' ' + getComputedStyle(x).fontSize).slice(0, 5), [sel, min]);
const drag = async (X, sel, dx, dy) => {   // 手指按住拖
  const b = await X.page.locator(sel).first().boundingBox(), x = b.x + b.width / 3, y = b.y + b.height / 2, P = (X1, Y1) => [{ x: X1, y: Y1 }];
  if (WK){ const m = X.page.mouse; await m.move(x, y); await m.down(); for (let i = 1; i <= 8; i++){ await m.move(x + dx * i / 8, y + dy * i / 8); await X.page.clock.runFor(30); } await m.up(); await X.go(0.5); return; }   // Safari 核心送不了真的手指：那幾條線吃的是 pointer 事件，用滑鼠按著拖一樣走到
  const c = await X.ctx.newCDPSession(X.page);
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: P(x, y) }); for (let i = 1; i <= 8; i++){ await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: P(x + dx * i / 8, y + dy * i / 8) }); await X.page.clock.runFor(30); }
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await X.go(0.5);
};
const back = async (X) => { await X.page.goBack({ timeout: 3000 }).catch(() => {}); await X.go(0.6); };
const ind = async (X) => { await X.ev(() => document.querySelector('[data-sdx-on]').click()); await X.till(() => SDX.on && SDX.bub.length >= 4 && !!document.querySelector('#sdxList tr.spk-r'), 20); await X.go(0.5); };   // 換到大盤產業

const near = (W, q) => W.every((x, i) => Math.abs(x - q[i]) <= 1);   // Safari 核心縮放後會少 1
const PARTS = {};
// ===== 0. 四種畫面都打得開 =====
PARTS[0] = async () => {
  await Promise.all([['phone', 'spk-tch spk-ph'], ['phoneL', 'spk-tch spk-ph spk-land'], ['ipadL', 'spk-tch'], ['ipadP', 'spk-tch spk-pt']].map(async ([k, want]) => {
    const X = await open(k), c = await X.ev(() => ['spk-tch', 'spk-ph', 'spk-land', 'spk-pt'].filter((x) => document.getElementById('spkPage').classList.contains(x)).join(' ')), L = await rows(X), w = await wide(X); await X.shot('open');
    check(k + '：選股頁打得開、掛的樣式對、名單跟電腦一樣（主力連買3天 45 檔）、整頁不會左右跑', c === want && eq(L.slice().sort(), BUY) && w <= 1, { c, n: L.length, w });
    await X.ev((c) => document.querySelector('#spkList tr[data-spk-code="' + c + '"]').scrollIntoView({ block: 'center' }), L[3]); await X.tap('#spkList tr[data-spk-code="' + L[3] + '"] td:visible');
    const g = await X.ev(() => ({ code: SPK.code, stock: mShell.stock && [mShell.stock.code, mShell.stock.tf], up: !document.getElementById('mStock') || document.getElementById('mStock').hidden ? false : getComputedStyle(document.getElementById('mStock')).visibility !== 'hidden', list: mShell.list && mShell.list.length }));
    if (isPh(k)){
      await X.ev(() => mStockAct('next')); const n1 = await X.ev(() => mShell.stock.code); await X.page.goBack().catch(() => {}); await X.go(1);
      const b = await X.ev(() => ({ on: SPK.on, stock: !!mShell.stock, hid: document.getElementById('mStock').hidden }));
      check(k + '：點一檔開那一檔的個股頁，下一檔照名單換；按上一頁回到名單', g.up && g.stock && g.stock[0] === L[3] && g.list === 45 && n1 === L[4] && b.on && !b.stock && b.hid, { g, n1, want: L.slice(3, 5), b });
    } else check(k + '：點一檔換旁邊的圖，不另外開個股頁', g.code === L[3] && !g.stock && (await X.till(() => window.T_ch && window.T_ch[0] === SPK.code, 12)), g);
    const e = await X.done(); check(k + '：沒有網頁錯誤', !e.length, e);
  }));
  const Z = await open('phone', { path: '/pick', seed: { mShell: 'off' } }); await Z.go(3); const z = await Z.ev(() => { try { spkOpen(); } catch (_){} return { on: SPK.on, el: !!document.getElementById('spkPage'), btn: getComputedStyle(document.getElementById('spkBtn')).display }; }); await Z.ctx.close();
  check('手機切回舊版：不開選股頁、首頁也沒有那顆按鈕', !z.on && !z.el && z.btn === 'none', z);
  const P = await open('pc'), p = await P.ev(() => ({ tch: document.getElementById('spkPage').className, dock: !!document.getElementById('spkDock'), split: !!document.querySelector('#spkPage .spk-split').getClientRects().length })); await P.ctx.close();
  check('電腦：沒有掛手機、iPad 的樣式', !/spk-(tch|ph|land|pt)\b/.test(p.tch) && !p.dock && p.split, p);
};
// ===== a. 手機：最上面一列、「⋯」、條件和名單 =====   
PARTS.a = async () => {
  await Promise.all([(async () => {
    const X = await open('phone'), H = 664, hd = await box(X, '.spk-head'), cd = await box(X, '#spkConds'), n = await seen(X); await X.shot('a');
    check('手機直著（390×664）：最上面一列 46 左右；挑條件約三成五，名單同時看得到至少 5 檔', hd.h <= 48 && cd && Math.abs(cd.h / H - 0.35) < 0.04 && n >= 5, { hd, cd, n });
    const c = await X.ev(() => { const b = document.querySelector('#spkSel .spk-cnt'), r = document.querySelector('#spkSel .fuf-g').getBoundingClientRect(), S = document.getElementById('spkSel').getBoundingClientRect(), L = document.getElementById('spkList'), td = L.querySelector('tr[data-spk-code] td'), x0 = td.getBoundingClientRect().left; L.scrollLeft = 200; const o = { t: b.textContent, in: b.getBoundingClientRect().left >= r.left && b.getBoundingClientRect().right <= r.right, r: r.right, W: innerWidth, h: S.height, sl: L.scrollLeft, d: Math.abs(td.getBoundingClientRect().left - x0) }; L.scrollLeft = 0; return o; });
    check('手機：右邊固定寫幾檔（跟「有股期」勾選同一格）；名單往左滑，名稱那一欄不動、整頁不跟著跑', c.t === '45 檔' && c.in && Math.abs(c.r - c.W) <= 1 && c.h <= 48 && c.sl > 100 && c.d < 1 && (await wide(X)) <= 1, c);
    {   // 用手指滑（真的觸控事件）：往左、往回、斜著滑，放手後都要停在整欄
      const cdp = WK ? null : await X.ctx.newCDPSession(X.page), nap = (t) => new Promise((r) => setTimeout(r, t)), pos = () => X.ev(() => { const L = document.getElementById('spkList'), h = [...L.querySelectorAll('thead th')].map((x) => x.getBoundingClientRect()), e = h[0].right; return [Math.round(L.scrollLeft), Math.round(L.scrollTop), L.scrollLeft >= L.scrollWidth - L.clientWidth - 1 ? 0 : Math.round(10 * Math.min(...h.slice(1).map((x) => Math.abs(x.left - e)))) / 10]; });
      const [x0, y0] = await X.ev(() => { const r = document.getElementById('spkList').getBoundingClientRect(); return [r.left + r.width * 0.6, r.top + r.height * 0.6]; }), T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      const sw = WK ? async (dx, dy) => { await X.ev(([a, b]) => { const L = document.getElementById('spkList'); L.scrollLeft -= a; L.scrollTop -= b; }, [dx, dy]); await nap(700); return pos(); }   // Safari 核心沒有送觸控滑動的工具：直接捲到半欄，看它有沒有自己靠到整欄
        : async (dx, dy) => { await T('touchStart', x0, y0); for (let k = 1; k <= 8; k++){ await T('touchMove', x0 + dx * k / 8, y0 + dy * k / 8); await nap(16); } await nap(80); await T('touchEnd'); await nap(650); return pos(); };
      const o = [await pos()]; for (const m of [[-45, 0], [-95, 0], [-130, 0], [0, -130], [60, 0], [75, 0], [-30, -90], [200, 0], [200, 0]]) o.push(await sw(...m));
      check('手機名單左右滑：放手後停在整欄（往左、往回都是），「+」不會被股名欄蓋住一半；上下滑照舊、滑得回最左邊', o.every((x) => x[2] <= 1) && o[0][0] === 0 && o[2][0] > 60 && o[3][0] > o[2][0] && o[4][0] === o[3][0] && o[4][1] > 60 && o[5][0] < o[4][0] && o[9][0] === 0, o);
      await X.ev(() => { const L = document.getElementById('spkList'); L.scrollLeft = 0; L.scrollTop = 0; });
    }
    const sm = (await small(X, '#spkPage .spk-head button, #spkPage .spk-hsplit', 40)).concat(await small(X, '#spkQk button, #sptTabs button, #sptBody .spk-c, #spkSel button, .spk-hsplit button', 36), await small(X, '#spkList tr[data-spk-code]', 44)), fs = (await font(X, '#spkPage input, #spkPage select', 16)).concat(await font(X, '#spkList td', 15));
    check('手機：最上面那一列和中間那條線 40 高、其他鈕 36、名單一列 44；輸入框和下拉的字 16、名單的字 15', !sm.length && !fs.length, { sm, fs });
    await drag(X, '#spkHSplit', 0, 70); const c2 = await box(X, '#spkConds'); await X.tap('#phnCb'); const n2 = await seen(X), c3 = await box(X, '#spkConds'); await X.tap('#phnCb'); const c4 = await box(X, '#spkConds');
    check('手機：中間那條線拖得動；「收起條件」整個收掉、名單至少 9 檔，再按一次回到拖過的高度', Math.abs(c2.h - cd.h - 70) < 14 && !c3 && n2 >= 9 && c4 && Math.abs(c4.h - c2.h) <= 1, { c2, c3, n2, c4 });
    await X.ev(() => { document.getElementById('spkList').scrollTop = 500; }); await X.go(0.3); const a = await X.ev(() => { const L = document.getElementById('spkList'), t = L.getBoundingClientRect().top + 60, r = [...L.querySelectorAll('tr[data-spk-code]')].find((x) => x.getBoundingClientRect().top > t); return { code: r.dataset.spkCode, y: r.getBoundingClientRect().top + 20, top: L.scrollTop }; });
    await X.page.touchscreen.tap(40, a.y); await X.go(0.6); const st = await X.ev(() => mShell.stock && mShell.stock.code); await back(X);
    const b = await X.ev(() => ({ top: document.getElementById('spkList').scrollTop, on: [...document.querySelectorAll('#spkList tr.on')].map((x) => x.dataset.spkCode) })); check('手機：看完一檔回來，名單停在原位、那一檔標起來', st === a.code && a.top > 400 && b.top === a.top && eq(b.on, [a.code]), { a, st, b });
    check('手機：沒有「多檔走勢」', !(await X.ev(() => [...document.querySelectorAll('#spkPage .tvm-open')].some((x) => x.getClientRects().length))));
    const ws = []; await X.ev(() => { localStorage.removeItem('spkCH'); spkHSplitApply(); }); for (const [w, h, m] of [[320, 568, 3], [360, 740, 5], [375, 667, 5], [430, 800, 5]]){ await X.page.setViewportSize({ width: w, height: h }); await X.go(0.5); const k = await seen(X), z = await X.ev(() => { const q = [...document.querySelector('.spk-head').children].map((x) => x.getBoundingClientRect()).filter((x) => x.width); return { over: q.some((x, i) => x.right > innerWidth + 1 || (i && x.left < q[i - 1].right - 1)), cnt: Math.abs(document.querySelector('#spkSel .fuf-g').getBoundingClientRect().right - innerWidth) <= 1 && document.querySelector('#spkSel .spk-cnt').getBoundingClientRect().left > 0 }; }), wd = await wide(X); if (k < m || z.over || !z.cnt || wd > 1) ws.push([w, k, z, wd]); }
    check('手機寬 320、360、375、430：上面一列排得下、幾檔看得到、名單 5 檔以上（320 那支矮，3 檔）、不左右跑', !ws.length, ws);
    const e = await X.done(); check('手機直著：沒有網頁錯誤', !e.length, e);
  })(), (async () => {
    const X = await open('phoneL'), cd = await box(X, '#spkConds'), L = await box(X, '#spkList'), hd = await box(X, '.spk-head'), n = await seen(X), v = await X.ev(() => innerHeight); await X.shot('a');
    check('手機橫著：左邊條件、右邊名單，兩邊都到底，名單 4 檔以上', hd.h <= 48 && cd.r <= L.l + 1 && Math.abs(cd.b - v) <= 1 && Math.abs(L.b - v) <= 1 && n >= 4 && (await wide(X)) <= 1, { cd, L, n });
    const e = await X.done(); check('手機橫著：沒有網頁錯誤（條件、名單）', !e.length, e);
  })()]);
};
// ===== b. iPad：左圖右名單、直著上下排 =====   
PARTS.b = async () => {
  await Promise.all(['ipadL', 'ipadP'].map(async (k) => {
    const X = await open(k), L = k === 'ipadL', t = L ? 'iPad 橫' : 'iPad 直', W = await X.ev(() => [innerWidth, innerHeight]), hd = await box(X, '.spk-head'), lc = await box(X, '.spk-lcol'), rc = await box(X, '.spk-rcol'), f = await box(X, '#spkFrame'), cd = await box(X, '#spkConds'), n = await seen(X); await X.shot('b');
    if (L) check(t + '（956×668）：圖在左邊至少 400 高；右邊條件約三成五、名單看得到至少 6 檔；最上面一列', near(W, [956, 668]) && hd.h <= 50 && lc.r <= rc.l + 1 && f.h >= 400 && Math.abs(cd.h / rc.h - 0.35) < 0.06 && n >= 6, { W, hd, f, cd, rc, n });
    else check(t + '（667×955）：圖在上面約四成，下面條件和名單，名單看得到至少 4 檔', near(W, [667, 955]) && hd.h <= 50 && lc.b <= rc.t + 1 && Math.abs(lc.h / W[1] - 0.41) < 0.04 && rc.w > W[0] * 0.9 && n >= 4, { W, lc, rc, n });
    const sm = (await small(X, '#spkPage .spk-head button, #spkPage .spk-find button, #spkPage .spb-bar button, #sptTabs button, #spkConds .spk-c', 36)).concat(await small(X, '#spkList tr[data-spk-code]', 40)), fs = await font(X, '#spkPage input, #spkPage select', 16); check(t + '：鈕 36 高、名單一列 40、輸入框和下拉的字 16、不左右跑', !sm.length && !fs.length && (await wide(X)) <= 1, { sm, fs });
    const nb = await X.ev(() => { const b = [...document.querySelectorAll('#sptTabs button')].find((x) => x.querySelector('i')); if (!b) return null; const i = b.querySelector('i').getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(b.firstChild); return i.left >= g.getBoundingClientRect().right; }); check(t + '：分頁上「點了幾個」的小數字排在字後面，不壓在字上', nb === true, nb);
    await X.tap('.spk-find .tvm-open'); await X.go(2); const w = await X.ev(() => [...document.querySelectorAll('#tvmBox .tvm-p')].filter((x) => x.getClientRects().length).map((x) => { const r = x.getBoundingClientRect(); return [r.left, r.top]; })), more = await X.ev(() => [...document.querySelectorAll('#tvmBox [data-tvm-n]')].some((x) => x.getClientRects().length));
    check(t + '：多檔走勢只有 2 檔、' + (L ? '左右' : '上下') + '排', w.length === 2 && !more && (L ? w[1][0] > w[0][0] + 100 : w[1][1] > w[0][1] + 100), { w, more });
    const e = await X.done(); check(t + '：沒有網頁錯誤（排法、多檔走勢）', !e.length, e);
  }));
  const X = await open('ipadL', { chart: 1, seed: { chartKitVer: 'boll' } }), v = await X.till(() => { try { return document.getElementById('spkFrame').contentWindow.eval('typeof currentChart !== "undefined" && currentChart && kitVerKey()'); } catch (_){ return false; } }, 25), e = await X.done(); check('iPad：圖內定是樓梯版（別的圖選了別的版本也一樣）', v === 'ref' && !e.length, { v, e });
};
// ===== c. 大盤產業：手機、iPad =====   
const tip = (X) => X.ev(() => { const t = document.getElementById('sdxTip'); if (!t || t.hidden) return null; const r = t.getBoundingClientRect(), c = document.getElementById('sdxCv').getBoundingClientRect(); return { hov: SDX.hov, in: r.left >= c.left - 1 && r.right <= c.right + 1 && r.top >= c.top - 1 && r.bottom <= Math.min(c.bottom, innerHeight) + 1, btn: [...t.querySelectorAll('.tb button')].map((q) => q.textContent), h: Math.min(...[...t.querySelectorAll('button')].map((q) => q.getBoundingClientRect().height)) }; });
const bub = async (X, out) => { const p = await X.ev((out) => { const s = document.getElementById('sdxSc'), c1 = document.querySelector('.sdx-c1'); s.scrollTop += c1.getBoundingClientRect().top - s.getBoundingClientRect().top - 4; const L = SDX.bub.map((b) => Object.assign({ gap: Math.min(...SDX.bub.filter((x) => x !== b).map((x) => Math.hypot(x.x - b.x, x.y - b.y) - x.q - b.q)) }, b)).sort((a, b) => b.gap - a.gap)[0], c = document.getElementById('sdxCanvas'), r = c.getBoundingClientRect(), d = out ? Math.max(L.q, 12) + out : 0; return { id: L.id, x: r.left + L.x + (L.x > r.width / 2 ? -d : d), y: r.top + L.y }; }, out); await X.page.touchscreen.tap(p.x, p.y); await X.go(0.4); return p.id; };   // 點旁邊最空的那一顆泡泡；out＝點在外面幾點
PARTS.c = async () => {
  await Promise.all(['phone', 'phoneL', 'ipadL', 'ipadP'].map(async (k) => {
    const X = await open(k), t = { phone: '手機直', phoneL: '手機橫', ipadL: 'iPad 橫', ipadP: 'iPad 直' }[k]; await ind(X); await X.shot('c');
    const a = await X.ev(() => { const x = document.getElementById('sdxIx'), c = [...x.querySelectorAll('.sdx-ic')].map((e) => Math.round(e.getBoundingClientRect().top)); x.scrollLeft = 200; const o = { n: c.length, one: new Set(c).size, sl: x.scrollLeft, over: x.scrollWidth - x.clientWidth, page: scrollX }; x.scrollLeft = 0; return o; });
    check(t + '：大盤那幾張卡一列、自己左右滑，整頁不跟著動', a.n >= 6 && a.one === 1 && a.sl >= Math.min(190, a.over - 1) && a.over > 0 && a.page === 0 && (await wide(X)) <= 1, a);
    const id = await bub(X, 8), p = await tip(X); await X.shot('c_tip'); check(t + '：點在泡泡旁邊 8 點也算點到；資訊框不超出去、鈕夠高' + (isPh(k) ? '、有「看 K 線」' : ''), p && p.hov === id && p.in && p.h >= 36 && (!isPh(k) || p.btn.some((x) => /看 K 線/.test(x))), { id, p });
    await X.tap('[data-sdx-tx]');
    const L = await X.ev(() => { const c = document.getElementById('sdxTbC'), s = document.getElementById('sdxSc'); s.scrollTop += c.getBoundingClientRect().top - s.getBoundingClientRect().top - 4; const T = document.getElementById('sdxList'), td = T.querySelector('tr.spk-r td.nm'), W = T.style.width; T.style.width = '300px'; const x0 = td.getBoundingClientRect().left; T.scrollLeft = 200; const o = { sl: T.scrollLeft, d: Math.abs(td.getBoundingClientRect().left - x0) }; T.scrollLeft = 0; T.style.width = W; return o; }), sm = (await small(X, '#sdxPane button, #sdxPane select, #sdxPane input', 36)).concat(await small(X, '#sdxPane tr.spk-r', 44)), fs = (await font(X, '#sdxPane input, #sdxPane select', 16)).concat(await font(X, '#sdxPane tr.spk-r td', 15));
    check(t + '：族群表往左滑，名稱那一欄不動；一列 44、字 15、鈕 36、下拉的字 16', L.sl > 50 && L.d < 12 && !sm.length && !fs.length, { L, sm, fs });
    await X.tap('#sdxList tr[data-sdx-key="cap:' + XQK(1) + '"] td.nm'); await X.go(0.6); const m = await X.ev(() => ({ key: SDX.key, n: document.querySelectorAll('#sdxMemL tr.spk-r').length, k: !!document.querySelector('#sdxMemH [data-sdx-open]') }));
    if (isPh(k)){ await X.tap('#sdxMemH [data-sdx-open]'); await X.go(0.6); const g = await X.ev(() => mShell.stock && mShell.stock.code); await back(X); check(t + '：點一個族群出成員，「看 K 線」開那一族的指數，上一頁回得來', m.key === 'cap:' + XQK(1) && m.n === 8 && m.k && /^ICX_/i.test(g || '') && (await X.ev(() => SDX.on && !mShell.stock)), { m, g }); }
    else { const g = await X.ev(() => [SDX.show, icxCodeOf(SDX.key), !!mShell.stock]); check(t + '：點一個族群出成員，旁邊的圖換成那一族的指數', m.n === 8 && !!g[0] && g[0] === g[1] && !g[2], { m, g }); }
    const e = await X.done(); check(t + '：大盤產業沒有網頁錯誤', !e.length, e);
  }));
};
// ===== d. 盤中跳窗（#spkDock）、入口大鈕、教學 =====
const dock = (X) => X.ev(() => {   // 現在的跳窗：在哪裡、多大、幾個分頁、現在看哪一個、列幾檔、選股頁最上面那一列到哪
  const D = document.getElementById('spkDock'); if (!D) return null;
  const r = D.getBoundingClientRect(), h = document.querySelector('#spkPage .spk-head').getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + 12), on = [...D.querySelectorAll('.pk-alert')].filter((x) => x.getClientRects().length);
  return { l: r.left, r: innerWidth - r.right, t: r.top, b: innerHeight - r.bottom, w: r.width, h: r.height, H: innerHeight, head: h.bottom, top: !!at && D.contains(at), min: D.classList.contains('min'), tabs: [...D.querySelectorAll('[data-sdk]')].map((x) => x.textContent), cur: (D.querySelector('[data-sdk].on') || { dataset: {} }).dataset.sdk, one: D.querySelector('.sdk-1').textContent,
    vis: on.map((x) => x.id), rows: on.length ? [...on[0].querySelectorAll('.spx-r')].map((x) => x.dataset.fppCode || x.dataset.spxCode) : [], over: D.scrollWidth - D.clientWidth };
});
const POPS = () => [POP('9112', 'v', '09:58:00'), POP('9111', 'h', '09:50:10', { on: 0, chg: -1 }), POP('9113', 'u', '09:45:12', { late: 1 }), POP('9114', 'f', '09:20:00')], POPC = ['9112', '9111', '9113', '9114'];
PARTS.d = async () => {
  await Promise.all([
    (async () => {   // ---- 手機直著 ----
      const X = await open('phone', { pops: POPS() }), { s } = X, D1 = await X.till(() => !!document.getElementById('spkFpop'), 15) && await dock(X); await X.shot('pop');
      check('手機跳窗：貼在最下面、跟畫面一樣寬、最多三成五、蓋在名單上面；四檔照時間排', D1 && D1.b === 0 && D1.l === 0 && D1.r === 0 && D1.h <= D1.H * 0.35 + 1 && D1.h >= 120 && D1.top && !D1.min && eq(D1.rows, POPC) && D1.over <= 1, D1);
      check('手機跳窗：只有一個的時候寫全名和幾檔；看過了不寫「新」', eq(D1.tabs, ['🔥 盤中選股4 檔']), D1.tabs);
      const sm = (await small(X, '#spkDock .sdk-h button', 40)).concat(await small(X, '#spkDock .spx-r', 44), await small(X, '#spkDock .sdk-set', 40)); check('手機跳窗：按得到的都夠高（按鈕 40、一列 44）', !sm.length, sm);
      const cover = await X.ev(async () => { const b = document.getElementById('spkList'); let x = b; while (x && x.scrollHeight <= x.clientHeight + 1) x = x.parentElement; if (!x) return null; for (let i = 0; i < 5; i++){ x.scrollTop = 1e6; x.dispatchEvent(new Event('scroll')); await new Promise((f) => { const c = new MessageChannel(); c.port1.onmessage = f; c.port2.postMessage(0); }); } const r = [...document.querySelectorAll('#spkList tr[data-spk-code]')].pop().getBoundingClientRect(), d = document.getElementById('spkDock').getBoundingClientRect(); const v = [Math.round(r.bottom), Math.round(d.top)]; x.scrollTop = 0; return v; });
      check('手機跳窗開著：名單捲到最下面，最後一檔不會被蓋住', cover && cover[0] <= cover[1] + 1, cover);
      // 竭盡也來了：不疊在一起，小分頁切
      for (let i = 0; i < 12 && !(await X.ev(() => !!SPX.seen)); i++) await X.go(2);
      s.runs.set('9121', { s: -1, t: s.asOf }); await X.till(() => !!document.getElementById('spkXpop'), 12); const D2 = await dock(X);
      check('竭盡也跳了：還是同一塊、還是看原本那一種，另一個分頁寫「新 1」', D2 && D2.cur === 'f' && eq(D2.vis, ['spkFpop']) && eq(D2.tabs, ['盤中選股4', '竭盡1新 1']) && D2.b === 0 && D2.h <= D2.H * 0.35 + 1, D2);
      await X.tap('#spkDock [data-sdk="x"]'); const D3 = await dock(X); await X.shot('pop_x');
      check('點「竭盡」：換成竭盡那一份，一次只看一種，「新」不見', D3 && D3.cur === 'x' && eq(D3.vis, ['spkXpop']) && eq(D3.rows, ['9121']) && eq(D3.tabs, ['盤中選股4', '竭盡1']), D3);
      const ws = []; for (const w of [320, 360, 375, 430]){ await X.page.setViewportSize({ width: w, height: 640 }); await X.go(0.3); if (w === 320) await X.shot('pop_320'); ws.push(await X.ev((w) => { const D = document.getElementById('spkDock'), t = D.querySelector('.sdk-t'), out = [...D.querySelectorAll('.sdk-h button, .spx-r > *')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1); }).map((x) => x.textContent.slice(0, 12)); return innerWidth === w && !out.length && t.scrollWidth <= t.clientWidth + 1 && D.getBoundingClientRect().height <= innerHeight * 0.35 + 1 ? 'ok' : [w, innerWidth, out, t.scrollWidth, t.clientWidth]; }, w)); }
      await X.page.setViewportSize(devices[DEV.phone].viewport); await X.go(0.3); check('320、360、375、430 寬的手機：標題列、每一列都排得下', ws.every((x) => x === 'ok'), ws);
      // 收成一行
      await X.tap('#spkDock [data-sdk="x"]'); const D4 = await dock(X); s.pops.unshift(POP('9115', 'f', s.asOf)); await X.till(() => fppRows().length === 5, 25); const D5 = await dock(X); await X.shot('pop_min');
      check('再點一下標題：收成一行；又有新的不會自己打開，只寫「新 1」', D4 && D4.min && D4.h <= 60 && D4.b === 0 && !D4.vis.length && D5 && D5.min && D5.h <= 60 && D5.tabs[0] === '盤中選股5新 1', { D4, D5 });
      await X.tap('#spkDock [data-sdk="f"]'); const D6 = await dock(X); check('點「盤中選股」：展開，新的在最上面', D6 && !D6.min && eq(D6.rows, ['9115'].concat(POPC)) && eq(D6.tabs, ['盤中選股5', '竭盡1']), D6);
      // 「⋯」、「⚙ 設定」、說明那幾張打開時：跳窗先讓開，關掉就回來（那幾張的 class：phn-sh、spb-set）
      const cv = await X.ev(async () => { const pg = document.getElementById('spkPage'), e = document.createElement('div'), D = document.getElementById('spkDock'), v = () => getComputedStyle(D).visibility, nap = () => new Promise((f) => { const c = new MessageChannel(); c.port1.onmessage = f; c.port2.postMessage(0); }); e.className = 'phn-sh'; e.hidden = true; pg.appendChild(e); await nap(); const a = v(); e.hidden = false; await nap(); const b = v(); e.hidden = true; await nap(); const c = v(); e.remove(); return [a, b, c]; });
      check('選股頁自己的「⋯」那幾張打開時，跳窗先讓開；關掉就回來', eq(cv, ['visible', 'hidden', 'visible']), cv);
      // 點一檔
      await X.tap('#spkDock [data-fpp-code="9111"] .spx-n'); const g = await X.ev(() => ({ s: mShell.stock && [mShell.stock.code, mShell.stock.tf], L: mShell.list.map((x) => x.code), top: (() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight - 40); return !!e && !!e.closest('#spkDock'); })() })); await X.shot('pop_stock');
      await X.ev(() => mStockAct('next')); const g2 = await X.ev(() => mShell.stock.code); await X.page.goBack().catch(() => {}); await X.go(1);
      check('手機點跳窗裡的一檔：開那一檔的日線，跳窗不擋在上面；下一檔照跳窗這幾檔換；回來選股頁、跳窗都還在', eq(g.s, ['9111', 'daily']) && eq(g.L, ['9115'].concat(POPC)) && !g.top && g2 === '9113' && (await X.ev(() => SPK.on && !mShell.stock && !!document.getElementById('spkDock'))), { g, g2 });
      // 選項那一張
      await X.tap('#spkDock [data-sdk-set]'); await X.shot('pop_opt'); const o = await X.ev(() => { const e = document.getElementById('spkDkOpt'), s = e.firstChild.getBoundingClientRect(), v = (q) => { const x = e.querySelector(q); return !!x && x.getClientRects().length > 0; }; return { hid: e.hidden, b: innerHeight - s.bottom, h: s.height, H: innerHeight, kinds: ['f', 'h', 'u', 'v', 'x', 'e'].filter((k) => v('[data-spx-kind="' + k + '"]')).join(''), home: v('[data-fpp-home]'), see: v('[data-fpp-see]'), fs: parseFloat(getComputedStyle(document.getElementById('spxMin')).fontSize), over: e.firstChild.scrollWidth - e.firstChild.clientWidth }; }), osm = await small(X, '#spkDkOpt label, #spkDkOpt button, #spkDkOpt select', 36);
      check('選項：從下面出來，六種都能勾、有「看今天跳過的」，沒有電腦才用的「首頁也跳」；按得到、下拉的字夠大', !o.hid && o.b <= 1 && o.h <= o.H && o.kinds === 'fhuvxe' && !o.home && o.see && o.fs >= 16 && o.over <= 1 && !osm.length, { o, osm });
      await X.tap('#spkDkOpt [data-spx-kind="h"]'); await X.tap('#spkDkOpt [data-sdk-optx]'); const D7 = await dock(X); check('不勾「大量換手高危」：那一檔不見，其他照舊', D7 && eq(D7.rows, ['9115', '9112', '9113', '9114']) && (await X.ev(() => document.getElementById('spkDkOpt').hidden)), D7);
      // ✕
      await X.tap('#spkDock [data-sdk-x]'); const D8 = await dock(X); await X.tap('#spkDock [data-sdk-x]'); const D9 = await dock(X);
      check('✕ 只關正在看的那一種；兩種都關掉，整塊不見', D8 && eq(D8.vis, ['spkXpop']) && D8.tabs.length === 1 && D9 === null && !(await X.ev(() => document.getElementById('spkPage').classList.contains('spk-dk'))), { D8, D9 });
      await X.go(3); s.pops.unshift(POP('9116', 'v', s.asOf)); await X.till(() => !!document.getElementById('spkFpop'), 25); const D10 = await dock(X); await X.ev(() => spkClose()); await X.go(8);
      check('關掉以後又有新的：再跳出來；離開選股頁就收掉、首頁不跳', D10 && eq(D10.vis, ['spkFpop']) && D10.rows[0] === '9116' && (await dock(X)) === null && !(await X.ev(() => SPK.on || !!document.getElementById('spkFpop'))), D10);
      const e = await X.done(); check('手機跳窗：沒有網頁錯誤', !e.length, e);
    })(),
    (async () => {   // ---- 手機橫著、總開關、預估名單 ----
      const X = await open('phoneL', { time: '11:59:30', pops: POPS(), est: [EST('9101', 1, 1), EST('9102', 0, 1), EST('9103', 0, 1), EST('9131', 0, -1)] }); await X.till(() => !!document.getElementById('spkFpop'), 15); const a = await dock(X); await X.shot('pop');
      check('手機橫著：一樣貼在最下面、最多三成五、不左右跑', a && a.b === 0 && a.h <= a.H * 0.35 + 1 && a.over <= 1 && a.rows.length === 4 && (await wide(X)) <= 1, a);
      await X.till(() => !!document.getElementById('spkEpop'), 45); const b = await dock(X); await X.tap('#spkDock [data-sdk="e"]'); const c = await dock(X), t = await X.ev(() => document.getElementById('spkEpop').textContent); await X.shot('pop_est');
      check('12 點的預估名單：同一塊多一個分頁、寫「新」；點了就看得到', b && b.cur === 'f' && /^預估 12:00新$/.test(b.tabs[1] || '') && c && eq(c.vis, ['spkEpop']) && /測試9102/.test(t), { b, c, t: t.slice(0, 200) });
      await X.tap('#spkDock [data-sdk-set]'); await X.tap('#spkDkOpt .sdk-all'); const off = await dock(X), on = await X.ev(() => spxOn()); await X.shot('pop_opt'); await X.tap('#spkDkOpt .sdk-all'); await X.tap('#spkDkOpt [data-sdk-optx]'); await X.till(() => !!document.getElementById('spkFpop'), 15);
      check('選項最上面「今天要跳」關掉：全部收掉；再打開就回來', off === null && !on && (await dock(X)) !== null, off);
      const e = await X.done(); check('手機橫著：沒有網頁錯誤', !e.length, e);
    })(),
    (async () => {   // ---- iPad 橫著 ----
      const X = await open('ipadL', { pops: POPS() }), { s } = X; await X.till(() => !!document.getElementById('spkFpop'), 15); const a = await dock(X); await X.shot('pop');
      check('iPad 跳窗：小視窗、放在右下、不蓋最上面那一列', a && a.r <= 16 && a.b <= 16 && a.w < 460 && a.h < a.H * 0.5 && a.t > a.head && a.top && eq(a.rows, POPC) && a.over <= 1, a);
      const sm = (await small(X, '#spkDock .sdk-h button', 40)).concat(await small(X, '#spkDock .spx-r', 44)); check('iPad 跳窗：按得到的都夠高', !sm.length, sm);
      const drag = async (dx, dy) => { const q = await X.ev(() => { const r = document.querySelector('#spkDock .sdk-t').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await X.page.mouse.move(q[0], q[1]); await X.page.mouse.down(); await X.page.mouse.move(q[0] + dx / 2, q[1] + dy / 2, { steps: 4 }); await X.page.mouse.move(q[0] + dx, q[1] + dy, { steps: 4 }); await X.page.mouse.up(); await X.go(0.5); };
      await drag(-300, -160); const b = await dock(X); await drag(-3000, -3000); const c = await dock(X);
      check('iPad 跳窗：按住標題拖得動（拖完不會變成點一下收起來）；拖過頭也留在畫面裡、不蓋最上面那一列', b && !b.min && Math.abs((a.l - b.l) - 300) <= 2 && Math.abs((a.t - b.t) - 160) <= 2 && c && c.l >= 0 && c.t >= c.head && !c.min, { a: [a.l, a.t], b: b && [b.l, b.t], c });
      await X.ev(() => { const R = window.__rz = [], t0 = Date.now(), add = (k) => R.push([k, innerWidth, innerHeight, Date.now() - t0]); addEventListener('resize', () => add('r')); addEventListener('orientationchange', () => add('o')); });
      await X.page.setViewportSize({ width: 834, height: 1194 }); await X.go(1); let p = null, nw = 0; const pin = (q) => !!q && q.l >= 0 && q.r >= 0 && q.t >= q.head && q.b >= 0;   // 這支的時鐘是假的：瀏覽器「寬度變了」的通知要等它真的畫下一張才會來，機器忙的時候會慢，最多等 6 秒（真的時間）
      for (; nw < 40; nw++){ p = await dock(X); if (pin(p)) break; await X.page.waitForTimeout(150); await X.page.clock.runFor(150); }
      const rz = await X.ev(() => window.__rz); if (nw) console.log('      轉成直的：等了 ' + nw + ' 次（每次 0.15 秒）才排好，通知：' + JSON.stringify(rz)); await X.shot('pop_turn'); check('轉成直的：還在畫面裡、不蓋最上面那一列', pin(p), { p, rz });
      await X.ev(() => { window.__noRz = 1; });   // Safari 有時只說「方向變了」，「寬度變了」慢很多才到：這裡把瀏覽器自己的通知全部擋掉，網頁要自己發現
      await X.page.setViewportSize({ width: 1194, height: 834 }); await X.page.waitForTimeout(200); await X.ev(() => window.dispatchEvent(new Event('orientationchange'))); await X.go(0.3); await X.page.waitForTimeout(200); await X.go(1.5); const q2 = await dock(X), lay = await X.ev(() => ({ w: innerWidth, pt: document.getElementById('spkPage').classList.contains('spk-pt') })); await X.shot('pop_turn2');
      check('轉方向時瀏覽器沒說「寬度變了」：一秒多以後網頁自己重排（轉回橫的排法），跳窗還在畫面裡', Math.abs(lay.w - 955) <= 1 && !lay.pt && pin(q2), { lay, q2 });
      await X.page.setViewportSize(devices[DEV.ipadL].viewport); await X.go(1);
      await X.tap('#spkDock [data-fpp-code="9113"] .spx-n'); const g = await X.till(() => window.T_ch && window.T_ch[0] === '9113' && [T_ch[2], SPK.code, !!mShell.stock], 12); check('iPad 點一檔：旁邊的圖換成那一檔的日線，不另外開一頁', eq(g, ['daily', '9113', false]), g);
      await X.tap('#spkDock [data-sdk-min]'); s.pops.unshift(POP('9117', 'f', s.asOf)); await X.till(() => fppRows().length === 5, 25); const m = await dock(X); await X.shot('pop_min'); check('iPad 收成一行：寫「新 1」和是哪一檔', m && m.min && m.h <= 60 && /新 1/.test(m.tabs[0]) && /9117/.test(m.one), m);
      await X.page.reload({ waitUntil: 'domcontentloaded' }); await X.till(() => !!document.getElementById('spkFpop'), 25); const r = await dock(X); check('重新整理：收成一行、拖到哪裡都記得', r && r.min && r.l < 100, r);
      const e = await X.done(); check('iPad 跳窗：沒有網頁錯誤', !e.length, e);
    })(),
    (async () => {   // ---- 首頁不跳、入口大鈕、教學；電腦照舊 ----
      const X = await open('phone', { path: '/', pops: POPS(), keep: 0 }); await X.till(() => typeof mShell !== 'undefined' && mShell && mShell.on, 15); await X.go(12); const q = X.s.q.filter((x) => /pick-pops|tick-runs/.test(x)).length, d = await dock(X).catch(() => null);
      check('手機首頁：不跳、也不去問', !q && !d, { q });
      await X.shot('home'); const hq = await X.ev(() => [...document.querySelectorAll('.m-qgo button')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, h: r.height, b: r.bottom, l: r.left, r: innerWidth - r.right, fs: parseFloat(getComputedStyle(e).fontSize), over: e.scrollWidth - e.clientWidth }; }));
      check('手機首頁搜尋框下面就有「🎯 新版選股」「⚡ 隔日沖」兩顆：一打開就看得到、夠大', eq(hq.map((x) => x.t), ['🎯 新版選股', '⚡ 隔日沖']) && hq.every((x) => x.h >= 48 && x.b < 300 && x.l >= 8 && x.r >= 8 && x.fs >= 18 && x.over <= 1), hq);
      await X.tap('.m-qgo .gp'); const gq = await X.till(() => SPK.on && spkPh() && SPK.tab === 'gap' && document.querySelector('#sptTabs .on, #sptTabs [aria-selected="true"]') && [SPK.sel[SPK.side], SPK.sts, SPK.etf], 15); await X.go(1); await X.shot('home_gap'); check('按「⚡ 隔日沖」：直接開到隔日沖那一頁，已經選好隔日沖進場', gq && eq(gq[0], ['隔日沖・進場10%以上']) && !gq[1] && !gq[2], gq);
      await X.ev(() => { spkClose(); SPK.tab = 'main'; }); await X.go(1); await X.ev(() => { localStorage.removeItem('spkPrefs'); });
      await X.ev(() => { mShell.tab = 'intel'; mShell.view = null; mRender(); }); await X.go(1); await X.shot('entry'); const b = await X.ev(() => { const e = document.querySelector('.m-npk'); if (!e) return null; const r = e.getBoundingClientRect(), t = e.querySelector('b'); return { h: r.height, l: r.left, r: innerWidth - r.right, t: t.textContent, fs: parseFloat(getComputedStyle(t).fontSize), sfs: parseFloat(getComputedStyle(e.querySelector('small')).fontSize), first: r.top, over: e.scrollWidth - e.clientWidth }; });
      check('手機「🎯 選股」最上面是大鈕「🎯 新版選股」：夠大、字夠大、一打開就看得到', b && b.t === '🎯 新版選股' && b.h >= 60 && b.fs >= 20 && b.sfs >= 14 && b.first < 200 && b.l >= 8 && b.r >= 8 && b.over <= 1, b);
      await X.tap('.m-npk'); const on = await X.till(() => SPK.on && spkPh() && SPK.rows.length === 45, 15); check('按大鈕：打開選股頁', !!on, on);
      await X.ev(() => openGuidePanel('pick')); await X.go(1); await X.shot('guide');
      const h = await X.ev(() => { const B = document.getElementById('guideBody'), card = [...B.querySelectorAll('.gd-tool')].find((x) => /手機、iPad 的選股頁怎麼按/.test(x.textContent)), m = document.getElementById('guideModal').getBoundingClientRect(), at = document.elementFromPoint(innerWidth / 2, m.top + m.height / 2); return { card: !!card, go: !!card && !!card.querySelector('[data-gd-go="pick"]'), lay: !!B.querySelector('[data-gd-go="layout"]'), old: (B.textContent.match(/選股」頁要用電腦看|手機和 iPad 沒有這顆|手機、iPad 不會跳|只有電腦版有/) || []).join(), top: !!at && !!at.closest('#guideModal'), dock: !!document.getElementById('spkDock') }; });
      check('教學：有手機、iPad 怎麼按那一張，「去選股頁」手機也有；沒有留著「只有電腦才有」的舊說法；打開時跳窗不擋在上面', h.card && h.go && !h.lay && !h.old && h.top, h);
      const e = await X.done(); check('手機首頁、教學：沒有網頁錯誤', !e.length, e);
      const P = await open('pc', { pops: POPS() }); await P.till(() => !!document.getElementById('spkFpop'), 15); const p = await P.ev(() => { const f = document.getElementById('spkFpop'); return { par: f.parentNode === document.body, dock: !!document.getElementById('spkDock'), of: f.textContent.includes('（現在不符合了）'), w: f.getBoundingClientRect().width, menu: !!document.querySelector('#spkPage .spx-mw #spxMenu') }; }), pe = await P.done();
      check('電腦：盤中選股照舊是自己一個浮動視窗，沒有手機那一塊', p.par && !p.dock && p.of && p.w > 300 && p.menu && !pe.length, { p, pe });
    })()
  ]);
};
// ===== e. 四塊合起來才有的 =====
const lay = (X) => X.ev(() => ({ ov: (history.state && history.state.ov) || '', open: PHN.open || '', opt: !!document.getElementById('spkDkOpt') && !document.getElementById('spkDkOpt').hidden, big: !!SDX.big, ms: !!mShell.stock, on: SPK.on }));
PARTS.e = async () => {
  await Promise.all([(async () => {   // ---- 手機直著：跳窗和名單 ----
    const X = await open('phone', { seed: { watchData: JSON.stringify({ data: { groups: [], settings: {}, conds: [{ n: '測試存的組合', side: 'b', c: ['主力連買3天'], ts: 1 }] }, version: 0 }) } }), c0 = await box(X, '#spkConds'); X.s.pops = POPS(); await X.till(() => !!document.getElementById('spkFpop'), 15); await X.go(0.5); const D = await dock(X), L = await box(X, '#spkList'), c1 = await box(X, '#spkConds'), n = await seen(X); await X.shot('e');
    check('手機：跳窗展開時名單還看得到至少 3 檔、挑條件還在；名單停在跳窗上面，沒有被蓋住', n >= 3 && c1.h >= 80 && c1.h < c0.h && Math.abs(L.b - D.t) <= 1, { n, D, L, c0, c1 });
    const ws = []; for (const [w, h] of [[320, 568], [360, 640], [430, 739]]){ await X.page.setViewportSize({ width: w, height: h }); await X.go(0.5); let k = await seen(X); for (let i = 0; i < 4 && k < 3; i++){ await X.go(0.5); k = await seen(X); }   // Safari 核心改完大小要多等一下才排好
      const d = await dock(X); if (k < 3 || d.h > h * 0.35 + 1 || d.h < 120){ ws.push([w, h, k, d.h, await box(X, '#spkConds'), await box(X, '#spkList'), await X.ev(() => [document.getElementById('spkList').scrollTop, innerWidth, innerHeight, (document.querySelector('#spkList tr[data-spk-code]') || document.body).getBoundingClientRect().top])]); await X.shot('e' + w); } }
     check('手機寬 320、360、430：跳窗開著一樣看得到 3 檔', !ws.length, ws); await X.page.setViewportSize(devices[DEV.phone].viewport); await X.go(0.5);
    await X.tap('#spkDock [data-sdk="f"]'); const c2 = await box(X, '#spkConds'), n2 = await seen(X); check('手機：跳窗收成一行，挑條件回到原本的高度', (await dock(X)).min && Math.abs(c2.h - c0.h) <= 1 && n2 >= 4, { c2, c0, n2 }); await X.tap('#spkDock [data-sdk="f"]');
    // 上一頁：一次只關最上面那一張
    const h = []; const at = async (f) => { await f(); await X.go(0.4); h.push(await lay(X)); };
    await at(() => X.tap('[data-phn="more"]')); await at(() => X.tap('#phnMore [data-spx-opt]')); await at(() => back(X)); await at(() => back(X));
    check('上一頁：「⋯」上面再開跳窗的選項，第一次只關選項、第二次關「⋯」，選股頁都還在', h[0].open === 'more' && h[1].opt && h[1].open === 'more' && !h[2].opt && h[2].open === 'more' && !h[3].open && h.every((x) => x.on), h); h.length = 0;
    await at(() => X.tap('[data-phn="find"]')); await at(() => back(X)); check('上一頁：查個股開著，先關查個股', h[0].open === 'find' && !h[1].open && h[1].on && !h[1].ov, h); h.length = 0;
    // 大盤產業
    const vis = () => X.ev(() => ['phnRngS', 'phnIcS', 'phnVolS', 'phnSrcS', 'phnSave'].filter((i) => { const x = document.getElementById(i); return !!x && x.getClientRects().length > 0; }));
    await X.tap('[data-phn="more"]'); const v1 = await vis(); await back(X); await ind(X); await X.tap('[data-phn="more"]'); const v2 = await vis(), vl = await X.ev(() => !!document.querySelector('#phnMenu [data-spk-load]') && document.querySelector('#phnMenu [data-spk-load]').getClientRects().length > 0); await X.shot('e_more'); await back(X);
    check('大盤產業的「⋯」：只管名單的那幾段不列，「我的條件」還在', v1.length === 5 && !v2.length && vl, { v1, v2, vl });
    await X.ev(() => { const s = document.getElementById('sdxSc'); s.scrollTop += document.querySelector('.sdx-c1').getBoundingClientRect().top - s.getBoundingClientRect().top - 4; });
    await at(() => X.tap('.sdx-bb1')); const cv = await box(X, '#sdxCv'), d2 = await dock(X); await X.shot('e_big'); check('泡泡圖放大：停在跳窗上面，沒有被蓋住', cv && cv.h > 200 && cv.b <= d2.t + 1, { cv, d2 });
    await at(() => X.tap('#spkDock [data-sdk-set]')); await at(() => back(X)); await at(() => X.tap('#spkDock [data-fpp-code="9113"] .spx-n')); await at(() => back(X)); await at(() => back(X));
    check('上一頁：放大的泡泡圖上面開選項、點跳窗裡的一檔，回來都還是放大的；最後才還原', h[0].big && h[1].opt && !h[2].opt && h[2].big && h[3].ms && !h[4].ms && h[4].big && !h[5].big && h.every((x) => x.on), h);
    await X.tap('[data-phn="more"]'); await X.tap('#phnMenu [data-spk-load]'); await X.go(0.6); const g = await X.ev(() => ({ ind: SDX.on, open: PHN.open, n: SPK.rows.length })); check('在大盤產業點「我的條件」：回到名單', !g.ind && !g.open && g.n > 0, g);
    const e = await X.done(); check('手機合起來：沒有網頁錯誤', !e.length, e);
  })(), (async () => {   // ---- 手機橫著 ----
    const X = await open('phoneL', { pops: POPS() }); await X.till(() => !!document.getElementById('spkFpop'), 15); await X.go(0.5); const D = await dock(X), L = await box(X, '#spkList'), c = await box(X, '#spkConds'); await X.shot('e'); check('手機橫著：跳窗展開時，條件和名單都停在它上面', L.b <= D.t + 1 && c.b <= D.t + 1 && L.h > 80, { D, L, c });
    const e = await X.done(); check('手機橫著合起來：沒有網頁錯誤', !e.length, e);
  })(), ...['ipadL', 'ipadP'].map(async (k) => {   // ---- iPad ----
    const bad = []; for (const sc of ['1', '1.25', '1.6']){
      const X = await open(k, { pops: POPS(), seed: { tabletScale: sc } }); await X.till(() => !!document.getElementById('spkFpop'), 15); await X.go(0.5); const D = await dock(X), sel = await box(X, '#spkSel'), li = await box(X, '#spkList'), n = await X.ev(async () => { const L = document.getElementById('spkList'); L.scrollTop = 1e6; const r = [...L.querySelectorAll('tr[data-spk-code]')].pop().getBoundingClientRect(); const v = [r.bottom, document.getElementById('spkDock').getBoundingClientRect().top, document.querySelectorAll('#spkList tr[data-spk-code]').length]; L.scrollTop = 0; return v; }); await X.shot('e' + sc);
      const ok = k === 'ipadL' ? n[0] <= n[1] + 1 && D.t - li.t >= 74 : D.t >= sel.b - 1 && D.l - li.l >= 90;   // 橫著：名單露出欄名（34）和一列（40）以上，最後一檔捲得到跳窗上面。直著名單矮：左邊的代號、名稱露出來
      if (!(D.h <= 251 && D.h <= D.H * 0.34 && D.h >= 125) || !ok || n[2] !== 45) bad.push([sc, D.h, D.H, D.t, D.l, sel.b, li, n]);
      if (sc === '1.25'){ await X.ev(() => sinfOpen('9101', '測試9101')); await X.go(0.8);   /* 假資料的視窗很矮，拉到真資料的高度再量 */ const w = await X.ev(() => { const p = document.getElementById('sinfPop'), d = document.getElementById('spkDock').getBoundingClientRect(); if (!p || p.hidden) return null; p.style.height = Math.floor((d.bottom - p.getBoundingClientRect().top) * p.offsetHeight / p.getBoundingClientRect().height) + 'px'; p.style.maxHeight = 'none'; const r = p.getBoundingClientRect(), l = Math.max(r.left, d.left), q = Math.min(r.right, d.right), t = Math.max(r.top, d.top), b = Math.min(r.bottom, d.bottom); return { over: q - l > 8 && b - t > 8, top: p.contains(document.elementFromPoint((l + q) / 2, (t + b) / 2)) }; }); await X.shot('e_sinf'); check((k === 'ipadL' ? 'iPad 橫' : 'iPad 直') + '：跳窗開著時按「個股資訊」，視窗蓋在跳窗上面', w && w.over && w.top, w); await X.ev(() => document.querySelector('#sinfPop [data-sinf-x]').click()); }
      if (sc === '1.25'){ await ind(X); await X.ev(() => { const b = document.querySelector('[data-sdx-seg="s"]'); b.click(); }); await X.go(0.8); const g = await X.ev(() => { const v = (q) => { const x = [...document.querySelectorAll(q)].find((y) => y.getClientRects().length); return x ? x.getBoundingClientRect() : null; }, a = v('.spk-find .tvm-open'), b = v('.spk-nav'); return { a: a && a.right, b: b && b.left, t: document.querySelector('.spk-pos').textContent }; }); await X.shot('e_ind'); check((k === 'ipadL' ? 'iPad 橫' : 'iPad 直') + '：大盤產業的「◀ 排行 第幾檔 ▶」不會壓到「多檔走勢」', g.a && g.b && g.a <= g.b, g); }
      const e = await X.done(); if (e.length) bad.push([sc, e]);
    }
    check((k === 'ipadL' ? 'iPad 橫' : 'iPad 直') + '（倍率 1、1.25、1.6）：跳窗最多 250 高、三成三' + (k === 'ipadP' ? '，不蓋到上面的條件，名單的代號、名稱露在旁邊' : '；名單露出欄名和一列以上，捲到底最後一檔不會被蓋住'), !bad.length, bad);
  })]);
};
(async () => {
  html = await renderHome(); browser = await (WK ? webkit : chromium).launch();
  for (const k of ['0', 'a', 'b', 'c', 'd', 'e']) if (PART === 'all' || PART.includes(k)) await PARTS[k]();
  await browser.close();
  const bad = results.filter((x) => !x).length; console.log('\n' + (bad ? '❌ ' + bad + ' 項沒過' : '✅ 全部通過') + '，共 ' + results.length + ' 項，' + ((Date.now() - t00) / 1000).toFixed(0) + ' 秒');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
