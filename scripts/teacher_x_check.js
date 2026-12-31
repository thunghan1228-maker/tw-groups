// 「老師連三買／老師連三賣」新條件的本機檢查（2026-12-31 使用者：「再找出規律，那個主力的條件…再對一下」）。一分鐘左右。
// 規則：主力和外資（或主力和投信）都到前一個交易日連買 3 天以上、當天也還在買；外資那一腳要四樓梯，投信那一腳看 10 日線和 60 日線。名單後端算好（/api/stair-streak 的 x），
// 這支只看網頁有沒有照著列：選股頁、看盤版面、上榜次數三個地方同一份、當天籌碼公布前後、切前一天／前兩天、空方、預估名單兩腳各自的關鍵價、手機和 iPad 看得到「還沒確認」、舊後端（沒有 x）照舊。
// 資料全部是這支自己編的（代號 91xx～93xx），時間固定在 2026-12-17（四），沒擋到的請求一律不送到正式站。舊後端的細項在 pick_page_check.js（PART=q）和 streak_market_check.js。
// 跑法：node build/assemble.js && node scripts/teacher_x_check.js      PART=p（選股頁）、b（看盤版面）、l（預估名單）、m（手機、iPad）      SHOTS=/某個資料夾（留截圖）
'use strict';
require('./lib/net_guard');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const O = 'https://tw-groups.judystock.workers.dev', SHOTS = process.env.SHOTS || '', PART = process.env.PART || 'pblm', t00 = Date.now();
const DS = ['2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'], DATE = DS[10], PREV = DS[9], PP = DS[8], N = DS.length;
const DEV = { phone: 'iPhone 13', ipadL: 'iPad Pro 11 landscape', ipadP: 'iPad Pro 11' };
const results = [], eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 1300))); }

// ---- 假資料。一檔寫三天（前兩天、前一天、當天）的籌碼：[主力連買, 外資連買, 投信連買, 四樓梯, 10 日線在 60 日線哪一邊, 當天主力, 當天外資, 當天投信]，x、m、t、k 由下面的 mark() 另外算一次，不抄頁面的 ----
const S0 = null, d = (a) => a, ST = {
  9101: ['測試甲', d([5, 4, 0, 1, 1, 9, 9, 0]), d([6, 5, 0, 1, 1, 9, 9, 0]), d([7, 6, 0, 1, 1, 9, 9, 0])],          // 主力＋外資，三天都在
  9102: ['測試乙', S0, S0, d([3, 0, 4, 0, 1, 9, 0, 9])],                                                          // 主力＋投信，四樓梯沒全到：只有新條件有
  9103: ['測試丙', S0, d([3, 3, 3, 1, 1, 9, 9, 9]), d([4, 4, 4, 1, 1, 9, 9, 9])],                                  // 三方
  9104: ['測試丁', S0, S0, d([3, 3, 0, 1, 1, -9, 9, 0])],                                                         // 當天主力轉賣：公布後拿掉（以前的算法照列）
  9105: ['測試戊', S0, S0, d([4, 3, 3, 1, 1, 9, 9, -9])],                                                         // 當天投信轉賣：公布後從三方變主力＋外資
  9106: ['測試己', S0, d([0, 4, 0, 1, 1, 0, 9, 0]), d([0, 5, 0, 1, 1, 0, 9, 0])],                                  // 只有外資：以前的算法
  9107: ['測試庚', S0, S0, d([8, 1, 0, 1, -1, 9, 9, 0])],                                                         // 只有主力
  9108: ['測試辛', S0, S0, d([3, 3, 3, 0, -1, 9, 9, 9])],                                                         // 籌碼夠、四樓梯和均線都不夠：不列
  9110: ['測試壬', S0, d([3, 3, 0, 1, 1, 9, 9, 0]), S0],                                                          // 只有前一天在
  9111: ['測試癸', d([3, 0, 3, 0, 1, 9, 0, 9]), S0, S0],                                                          // 只有前兩天在
  9201: ['測試子', S0, S0, d([-3, -4, 0, -1, -1, -9, -9, 0])], 9202: ['測試丑', S0, d([-3, 0, -3, 0, -1, -9, 0, -9]), d([-4, 0, -4, 0, -1, -9, 0, -9])], 9203: ['測試寅', S0, S0, d([-5, -3, -3, -1, -1, -9, 9, -9])], 9204: ['測試卯', S0, S0, d([0, -3, 0, -1, 1, 0, -9, 0])]
};
const CODES = Object.keys(ST);
const mark = (a, known) => {   // known＝當天的籌碼看得到了沒
  if (!a) return { m: 0, t: 0, k: 0, x: 0 };
  const o = { m: 0, t: 0, k: 0, x: 0 };
  [1, -1].forEach((g) => { const M = a[0] * g >= 3, F = a[1] * g >= 3, T = a[2] * g >= 3, st = a[3] === g; if (F && st) o.m = g; if (M && T && st) o.t = g; if (M && st) o.k = g;
    if (M && !(known && !(a[5] * g > 0))) o.x += g * ((F && st && !(known && !(a[6] * g > 0)) ? 1 : 0) + (T && a[4] === g && !(known && !(a[7] * g > 0)) ? 2 : 0)); });
  return o;
};
const want = (day, hold, f) => { const i = [PP, PREV, DATE].indexOf(day); return CODES.filter((c) => f(mark(ST[c][i + 1], day !== DATE || hold === 'ok'))).sort().join(); };   // 那一天符合 f 的代號
const FX = ['code', 'name', 'm', 'a', 'close', 'last', 't', 'k', 'x'];
const streak = (s) => { const old = s.old, to = s.twDate || DATE, n = DS.indexOf(to) + 1; return { status: 'ok', date: to, complete: true, builtAt: '', note: '', fields: old ? FX.slice(0, -1) : FX,
  days: DS.slice(0, n).map((x, i) => (i ? Object.assign({ date: x, chips: DS[i - 1], state: s.none && x === DATE ? 'none' : 'ok', main: s.noMain && x === DATE ? 'none' : 'ok' }, old ? {} : { hold: x === DATE ? s.hold : 'ok' }) : { date: x, chips: null, state: 'base' })),
  rows: CODES.map((c, j) => { const q = DS.map((x, i) => { const y = [PP, PREV, DATE].indexOf(x); return mark(y < 0 ? null : ST[c][y + 1], x !== DATE || s.hold === 'ok'); }).slice(0, n); return [c, ST[c][0], q.map((v) => v.m), DS.slice(0, n).map((_, i) => 50 + j + i / 2), 50 + j + (n - 1) / 2, to, q.map((v) => v.t), q.map((v) => v.k)].concat(old ? [] : [q.map((v) => v.x)]); }).filter((r) => [2, 6, 7].concat(old ? [] : [8]).some((k) => r[k].some(Boolean))) }; };
const lamp = (day) => { const i = [PP, PREV, DATE].indexOf(day); return { status: 'ok', date: day, complete: true, count: CODES.length, fields: ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], rows: CODES.map((c, j) => { const a = ST[c][i + 1], g = a ? a[3] : 0; return [c, ST[c][0], 50 + j, (j % 5) - 2, 3000, 0, 0, 0, [0, 0, 0, 0, 0], g ? [g, g * 2, g * 3, g * 4] : [1, -1, 1, -1], 2500]; }) }; };
const chips = (day) => { const i = [PP, PREV, DATE].indexOf(day), nx = i + 2; return { status: 'ok', date: day, dates: DS.slice(0, DS.indexOf(day) + 1).reverse(), institutionalDates: DS.slice(0, DS.indexOf(day) + 1).reverse(), sources: { TSE: { rows: 1 }, OTC: { rows: 1 } },
  stocks: Object.fromEntries(CODES.map((c, j) => { const a = (nx <= 3 && ST[c][nx]) || [0, 0, 0]; return [c, { name: ST[c][0], group: '測試族群', market: 'TSE', close: 50 + j, prevClose: 49 + j, changePct: 1, volume: 2500, foreign: a[1] * 100, trust: a[2] * 50, dealer: 0, streak: { mf: a[0], foreign: a[1], trust: a[2], dealer: 0 } }]; })) }; };
const BM_F = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'];
// 預估名單：現價都是 100。[代號, x, m, t, k, was, wasX, need, keep, needT, keepT, 量]
const LF = ['code', 'name', 'price', 'chg', 'vol', 'v20', 'm', 't', 'k', 'was', 'need', 'keep', 'src', 'x', 'needT', 'keepT', 'wasX'], LV = [
  ['9301', 1, 1, 0, 1, 1, 1, null, 95, -1, null, 5000], ['9302', 2, 0, 0, 0, 0, 1, -1, null, null, 97, 5000], ['9303', 3, 1, 1, 1, 0, 0, null, 96, null, 92, 5000], ['9304', 3, 1, 1, 1, 1, 1, 101, null, null, 94, 5000],
  ['9305', 3, 1, 1, 1, 0, 0, 102.5, null, 101.2, null, 5000], ['9306', 0, 1, 0, 0, 1, 0, null, 90, -1, null, 5000], ['9307', 0, 0, 0, 1, 0, 0, null, 91, -1, null, 300], ['9308', 2, 0, 0, 0, 0, 0, -1, null, 102, null, 5000],
  ['9351', -3, -1, -1, -1, 1, 1, null, 104, null, 108, 5000], ['9352', -2, 0, 0, 0, 0, 0, -1, null, 98.5, null, 5000], ['9353', -1, -1, 0, -1, 0, 0, 98, null, -1, null, 5000]];
const live = (s) => ({ status: 'ok', date: DATE, phase: 'live', base: PREV, state: 'ok', main: 'ok', asOf: s.asOf, fields: s.old ? LF.slice(0, 13) : LF, rows: LV.filter((r) => !s.old || r[6 + 1] !== -1).map((r) => [r[0], '測試' + r[0], 100, r[1] < 0 ? -1.2 : 1.2, r[11], 4000, r[2], r[3], r[4], r[5], r[7], r[8], 'm'].concat(s.old ? [] : [r[1], r[9], r[10], r[6]])) });
const API = {
  '/api/stair-streak': (s) => streak(s), '/api/stair-live': (s) => live(s), '/api/lamp4': (s, u) => lamp(u.searchParams.get('date') || s.lamp || DATE), '/api/chips-daily': (s, u) => chips(u.searchParams.get('date') || s.chips || PREV),
  '/api/inst-rank': (s, u) => ({ status: 'ok', date: u.searchParams.get('date') || s.chips || PREV, dates: DS.slice().reverse(), rows: [] }),
  '/api/broker-main': (s, u) => ({ status: 'ok', date: /prev/.test(u.search) ? PP : PREV, updated: PREV + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: BM_F, rows: Object.fromEntries(CODES.map((c, j) => { const a = ST[c][3] || [1], v = a[0] * 100 || 10; return [c, [ST[c][0], a[0], v, v * 3, v * 5, v * 8, v, v * 3, v * 5, 2500, 12000, 25000, 50000, 2500, 90000, 50 + j, 1]]; })) }),
  '/api/band-board': (s) => (s.live ? { status: 'ok', date: DATE, live: true, session: true, asOf: s.asOf, marketAsOf: s.asOf, fields: ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'], rows: CODES.map((c, j) => [c, ST[c][0], 50 + j, 1, 2500, 2500, 1, 3, 2, 0.2, 1, 0, 5, 0, 2500, 0]) } : {}),
  '/api/idx-bars/taiex': () => ({ status: 'ok', bars: DS.map((x, i) => ({ ts: x + 'T00:00:00+00:00', close: 20000 + i * 50 })) }), '/api/stock-models': () => ({ status: 'ok', asOf: PREV, coverage: { instLast: PREV }, mrl: null, models: [] }),
  '/xq-ic.json': () => ({ source: '測試', updated: PREV, indices: [{ name: '測試散熱指標', code: 'I900010', members: CODES.slice(0, 8).map((c) => ({ code: c, name: ST[c][0] })), ref: { date: PREV, close: 5000, prev: 4990 } }] })
};
let html = '', browser = null;
const STUB = '<!doctype html><meta charset="utf-8"><title>圖</title><body style="margin:0;background:#fff"><script>function openStockChart(){}</script>';
async function open(k, o){   // k＝'pc' 或 DEV 的鍵。o：path、time、s（這一頁的狀態，測到一半可以改）、seed
  o = o || {}; const s = Object.assign({ hold: 'none', q: [], errs: [], asOf: o.time || '15:30:00' }, o.s);
  const dv = k === 'pc' ? { viewport: { width: 1536, height: 900 } } : Object.assign({}, devices[DEV[k]]); delete dv.defaultBrowserType; if (!SHOTS) dv.deviceScaleFactor = 1;
  const ctx = await browser.newContext(Object.assign({ timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, dv)), page = await ctx.newPage(); page.on('pageerror', (e) => s.errs.push(String(e).slice(0, 240)));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('T_s')) Object.keys(kv).forEach((x) => localStorage.setItem(x, kv[x])); sessionStorage.setItem('T_s', '1'); } catch (_){} }, Object.assign({ spkPrefs: JSON.stringify({ side: 'b', sel: { b: ['老師連三買'], s: ['老師連三賣'] } }), chipAsof: 'day' }, o.seed));
  await page.clock.install({ time: new Date(DATE + 'T' + s.asOf + '+08:00') });
  await ctx.route('**/*', async (r) => { const u = new URL(r.request().url()); if (u.origin !== O) return r.fulfill({ status: 204, body: '' });
    const f = Object.keys(API).find((x) => u.pathname.startsWith(x)); if (f || u.pathname.startsWith('/api/')){ s.q.push(u.pathname); if (s.wait && f === '/api/stair-streak') await s.wait; return r.fulfill({ contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(f ? API[f](s, u) : {}) }); }
    return r.fulfill({ contentType: 'text/html; charset=utf-8', body: /[?&](chart|embed|compact)=/.test(u.search) ? STUB : html }); });
  await page.goto(O + (o.path || '/pick'), { waitUntil: 'domcontentloaded' }); await page.addStyleTag({ content: '#remindModal,.launch-alert,.pk-alert:not(#spkEpop){display:none !important}' });
  const ev = (f, a) => page.evaluate(f, a), go = async (sec) => { await page.clock.runFor(sec * 1000); await page.waitForTimeout(60); await page.clock.runFor(100); await page.waitForTimeout(40); }, till = async (f, n, a) => { for (let i = 0; i < (n || 25); i++){ const v = await ev(f, a); if (v) return v; await go(1); } return ev(f, a); };
  await ev(() => {
    window.T_ks = (n) => { const x = SPK.P && SPK.P.by[n]; return !x ? 'x' : x.m ? [...x.m.keys()].sort().join() : null; }; window.T_list = () => [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((r) => r.dataset.spkCode);
    window.T_pill = (n) => { const e = document.querySelector('#sptBody [data-spk-c="' + n + '"] b'); return e ? e.textContent : null; }; window.T_wait = (q) => { const e = document.querySelector(q + ' .twk-wait'); if (!e) return null; const b = e.getBoundingClientRect(), s = getComputedStyle(e); return { t: e.textContent, l: Math.round(b.left), r: Math.round(b.right), h: Math.round(b.height), y: Math.round(b.top), cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1, fs: parseFloat(s.fontSize), hit: document.elementFromPoint(Math.min(innerWidth - 4, b.left + 20), b.top + b.height / 2) === e }; };
    window.T_tw = () => { const t = document.querySelector('table.twk'); return !t ? null : { th: [...t.querySelectorAll('th.twk-d')].map((x) => x.innerText.replace(/\s+/g, '')), tip: [...t.querySelectorAll('th.twk-d')].map((x) => x.title), rows: [...t.querySelectorAll('tbody tr')].map((r) => (r.dataset.spkCode || r.dataset.xqbCode) + ':' + [...r.querySelectorAll('td.twk-d')].map((c) => c.innerText.trim()).join('')).sort() }; };
    window.T_reload = () => { TWK.at = 1; TWK.st = '重問'; if (SPK.on) spkTick(); else stkTeachKick(); };
  });
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + n + '.png' }); };
  return { s, ctx, page, ev, go, till, shot, n: (p) => s.q.filter((x) => x.startsWith(p)).length, done: async () => { const e = s.errs.slice(); await ctx.close(); return e; } };
}
const X = (g, f) => (v) => (f ? f(v.x * g) : v.x * g > 0), bit = (b) => (v) => v > 0 && (v & b) > 0, errs = [];

async function partP(){   // ---- 選股頁（電腦） ----
  const A = await open('pc'), wn = want(DATE, 'none', X(1)), wo = want(DATE, 'ok', X(1));
  await A.till(() => T_ks('老師連三買') && T_list().length > 0);
  const a = await A.ev(() => ({ ks: T_ks('老師連三買'), pill: T_pill('老師連三買'), list: T_list().sort().join(), tip: SPK.P.by['老師連三買'].tip, w: T_wait('#spkList'), last: SPK.P.conds.filter((x) => x.g === '籌碼連買').map((x) => x.n).pop() }));
  check('選股頁一打開就去讀名單那份、只讀一次；加權指數等打開排行才讀', A.n('/api/stair-streak') === 1 && A.n('/api/idx-bars/taiex') === 0, [A.n('/api/stair-streak'), A.n('/api/idx-bars/taiex')]);
  check('老師連三買＝後端算好的 x：主力＋外資、主力＋投信（四樓梯沒全到也算）、三方都列；只有外資、只有主力的不列；還是籌碼連買的最後一條', a.ks === wn && a.list === wn && a.pill === String(wn.split(',').length) && wn === '9101,9102,9103,9104,9105' && a.last === '老師連三買', { a, wn });
  check('當天的籌碼還沒公布：先列，名單上面寫「今天還在不在買：晚上公布後才確認」和大約幾點（照 STS_FD）；說明寫新條件', a.w && /12\/17 今天還在不在買：晚上公布後才確認（外資・投信約 17:00、主力約 19:15），轉賣的會自動拿掉。$/.test(a.w.t) && /今天還在不在買/.test(a.w.t) && !a.w.cut && a.w.hit && a.w.h <= 34 && /當天也還在買/.test(a.tip) && /10 日線在 60 日線上面/.test(a.tip) && /今天還在不在買還沒確認，公布後轉賣的會自動拿掉$/.test(a.tip), a);
  await A.shot('teach_pc');
  await A.ev(() => document.querySelector('#spkConds [data-twk-open]').click()); await A.till(() => T_tw() && TWK.idx && /加權指數/.test(document.getElementById('spkSel').innerText));
  const cats = async () => { const o = {}; for (const c of [0, 1, 2, 3, 4]) o[c] = await A.ev((c) => { document.querySelector('[data-twk-cat="' + c + '"]').click(); return Object.assign(T_tw(), { btn: document.querySelector('[data-twk-cat="' + c + '"]').innerText, wait: !!document.querySelector('#spkList .twk-wait'), head: document.getElementById('spkSel').innerText.replace(/\s+/g, ' '), foot: document.querySelector('.twk-foot').innerText }); }, c); await A.ev(() => document.querySelector('[data-twk-cat="0"]').click()); return o; };
  const last = (o) => o.rows.filter((r) => !/[·？]$/.test(r)).map((r) => r.split(':')[0]).join(), cell = (o, c) => { const r = o.rows.find((x) => x.startsWith(c)); return r ? r.slice(-1 * (/主[外投]$/.test(r) ? 2 : 1)) : ''; };
  const c1 = await cats(), W = (h) => [(v) => v.m > 0 || v.k > 0 || v.x > 0, (v) => v.m > 0, X(1, bit(1)), (v) => v.k > 0, X(1, bit(2))].map((f) => want(DATE, h, f));
  check('上榜次數五類：主力＋外資＝x 有 1、主力＋投信＝x 有 2、外資和主力照以前的算法、全部＝任何一類', eq([0, 1, 2, 3, 4].map((c) => last(c1[c])), W('none')), [[0, 1, 2, 3, 4].map((c) => last(c1[c])), W('none')]);
  check('老師連三買的檔數＝主力＋外資、主力＋投信合起來；按鈕、排行最新一天、說明三個地方一樣', [...new Set((last(c1[2]) + ',' + last(c1[4])).split(','))].sort().join() === a.ks && c1[0].tip[3].includes('「老師連三買」' + a.pill + ' 檔'), c1[0].tip);
  check('格子的字：三、主外、主投看 x；只有以前的算法有的寫外、主', eq(['9103', '9101', '9102', '9106', '9107', '9104', '9105'].map((c) => cell(c1[0], c)), ['三', '主外', '主投', '外', '主', '主外', '三']) && !c1[0].rows.some((r) => r.startsWith('9108')), c1[0].rows);
  check('還沒確認的那一天：標題旁有 ⏳、滑鼠說明寫原因，上面一條寫清楚；看外資、主力那兩類（不看當天）不標', /⏳$/.test(c1[0].th[3]) && !/⏳/.test(c1[0].th.slice(0, 3).join()) && /還在不在買：晚上公布後才確認/.test(c1[0].tip[3]) && eq([0, 1, 2, 3, 4].map((c) => c1[c].wait), [true, false, true, false, true]) && !/⏳/.test(c1[1].th.join()), [c1[0].th, [0, 1, 2, 3, 4].map((c) => c1[c].wait)]);
  check('排行上面、下面的說明寫新條件：前一個交易日連買 3 天、當天也還在買、四樓梯、10 日線和 60 日線、公布時間、外資那一類是以前比較寬的算法', /主外、主投、三＝「老師連三買」：到前一個交易日連買 3 天以上，當天也還在買/.test(c1[0].head) && /10 日線在 60 日線上面/.test(c1[0].foot) && /四樓梯多方/.test(c1[0].foot) && /外資・投信約 17:00、主力分點約 19:15/.test(c1[0].foot) && /「外資」那一類是老師以前比較寬的算法/.test(c1[0].foot) && /這是統計，不是買賣建議/.test(c1[0].foot) && /（「老師連三買」\d+ 檔）/.test(c1[0].head), [c1[0].head, c1[0].foot]);
  await A.shot('rank_pc');
  // 晚上：籌碼公布了
  A.s.hold = 'part'; await A.ev(() => T_reload()); await A.till(() => /只公布了一部分/.test((document.querySelector('#spkList .twk-wait') || {}).textContent || '')); const p1 = await A.ev(() => T_wait('#spkList'));
  A.s.hold = 'ok'; await A.ev(() => T_reload()); await A.till(() => !document.querySelector('#spkList .twk-wait')); const c2 = await cats();
  const b = await A.ev(() => { document.querySelector('[data-twk-x]').click(); return new Promise((r) => setTimeout(() => r({ ks: T_ks('老師連三買'), pill: T_pill('老師連三買'), list: T_list().sort().join(), w: T_wait('#spkList'), tip: SPK.P.by['老師連三買'].tip }), 0)); });
  check('只公布一部分：寫「只公布了一部分，到齊才確認」；全部公布以後，今天轉賣的自動拿掉、不再標還沒確認', p1 && /只公布了一部分，到齊才確認/.test(p1.t) && b.ks === wo && b.list === wo && wo === '9101,9102,9103,9105' && b.pill === '4' && !b.w && !/還沒確認/.test(b.tip), { p1, b });
  check('公布以後排行跟著：主力轉賣的那檔老師連三買不算（以前的算法還在，寫外），投信轉賣的從三變主外；三個地方的檔數還是一樣', eq([0, 1, 2, 3, 4].map((c) => last(c2[c])), W('ok')) && cell(c2[0], '9104') === '外' && cell(c2[0], '9105') === '主外' && !/⏳/.test(c2[0].th.join()) && c2[0].tip[3].includes('「老師連三買」4 檔'), { r: c2[0].rows, t: c2[0].tip[3] });
  // 切前一天
  await A.ev(() => document.querySelector('#spkOpts [data-spk-asof="prev"]').click()); await A.till((w) => T_ks('老師連三買') === w, 20, want(PP, 'ok', X(1)));
  const pd = await A.ev(() => ({ ks: T_ks('老師連三買'), tip: SPK.P.by['老師連三買'].tip, d: spkIn(() => LMP.data.date), w: T_wait('#spkList') }));
  check('切前一天：名單換成那一天的 x', pd.ks === want(pd.d, 'ok', X(1)) && pd.ks.length > 0 && pd.ks !== wo && pd.tip.includes('算到 ' + pd.d.slice(5).replace('-', '/')) && !pd.w, { pd, w: want(pd.d, 'ok', X(1)) });
  await A.ev(() => document.querySelector('#spkOpts [data-spk-asof="day"]').click());
  // 空方
  A.s.hold = 'none'; await A.ev(() => { T_reload(); document.querySelector('[data-spk-side="s"]').click(); }); await A.till((w) => T_ks('老師連三賣') === w && !!document.querySelector('#spkList .twk-wait'), 20, want(DATE, 'none', X(-1)));
  const s1 = await A.ev(() => ({ ks: T_ks('老師連三賣'), tip: SPK.P.by['老師連三賣'].tip, w: T_wait('#spkList'), last: SPK.P.conds.filter((x) => x.g === '籌碼連賣').map((x) => x.n).pop() }));
  await A.ev(() => document.querySelector('#spkConds [data-twk-open]').click()); await A.till(() => !!T_tw()); const s2 = await A.ev(() => Object.assign(T_tw(), { foot: document.querySelector('.twk-foot').innerText }));
  A.s.hold = 'ok'; await A.ev(() => T_reload()); await A.till(() => !document.querySelector('#spkList .twk-wait')); const s3 = await A.ev(() => ({ ks: T_ks('老師連三賣'), r: T_tw().rows }));
  check('空方反過來：老師連三賣、格子的字、「今天還在不在賣」、今天轉買的公布後拿掉那一腳', s1.ks === '9201,9202,9203' && s1.ks === want(DATE, 'none', X(-1)) && s1.last === '老師連三賣' && /今天還在不在賣：.*轉買的會自動拿掉/.test(s1.w.t) && /連賣 3 天以上，而且當天也還在賣/.test(s1.tip) && /10 日線在 60 日線下面/.test(s1.tip) && eq(['9201', '9202', '9203', '9204'].map((c) => cell(s2, c)), ['主外', '主投', '三', '外']) && /四樓梯空方/.test(s2.foot) && s3.ks === want(DATE, 'ok', X(-1)) && cell({ rows: s3.r }, '9203') === '主投', { s1, s2: s2.rows, s3 });
  // 讀取的規矩
  const q0 = A.n('/api/stair-streak'), z = await A.ev(async () => { const t = Date.now(), o = {}, D = TWK.data; TWK.at = t - 9 * 60e3; twkLoad(); o.a = !!TWK.job; TWK.at = t - 601e3; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); twkLoad(); o.b = !!TWK.job; delete document.visibilityState; twkLoad(); o.c = !!TWK.job; await TWK.job;
    const n = (f) => { f(); const v = stkTeachRows('b'); return v === undefined ? '不列' : v === null ? '…' : v.size; }, L = LMP.data, st = TWK.st; o.wait = n(() => { TWK.data = null; TWK.st = ''; }); o.off = n(() => { TWK.st = 'off'; }); TWK.data = D; TWK.st = st; o.next = n(() => { LMP.data = Object.assign({}, L, { date: '2026-12-18' }); }); o.gone = n(() => { LMP.data = Object.assign({}, L, { date: '2026-12-01' }); }); o.base = n(() => { LMP.data = Object.assign({}, L, { date: TWK.data.days[0].d }); }); LMP.data = L; return o; });
  check('重讀照 10 分鐘的規矩，分頁在背景不讀', !z.a && !z.b && z.c && q0 > 0, z);
  check('還在讀、名單還沒換到新的一天＝「…」；後端沒有那一天、沒有這個功能＝不列', z.wait === '…' && z.next === '…' && z.gone === '不列' && z.base === '不列' && z.off === '不列', z);
  errs.push(...await A.done());
  // 前一個交易日的主力還沒有：「…」，說明寫原因
  const B = await open('pc', { s: { noMain: 1 } }); await B.till(() => TWK.data && LMP.data && SPK.P); const b1 = await B.ev(() => ({ ks: T_ks('老師連三買'), tip: SPK.P.by['老師連三買'].tip })); check('前一個交易日的主力資料還沒有：「…」、說明寫原因，不是 0 檔', b1.ks === null && /前一個交易日的主力資料還沒有/.test(b1.tip), b1); errs.push(...await B.done());
  // 盤中：當天（算到昨天）、前一天、前兩天
  const C = await open('pc', { time: '10:00:00', s: { live: 1, lamp: PREV, twDate: PREV, hold: 'ok' } }); await C.till(() => T_ks('老師連三買') && document.querySelectorAll('#spkOpts [data-spk-asof]').length > 2);
  const c3 = []; for (const as of await C.ev(() => [...document.querySelectorAll('#spkOpts [data-spk-asof]')].map((e) => e.dataset.spkAsof))){ await C.ev((x) => document.querySelector('#spkOpts [data-spk-asof="' + x + '"]').click(), as); await C.go(3); await C.till(() => T_ks('老師連三買') !== null, 15); c3.push(await C.ev((x) => [x, spkIn(() => LMP.data && LMP.data.date), T_ks('老師連三買')], as)); }
  check('盤中的當天、前一天、前兩天：每一顆都是那一天的名單', c3.length === 3 && c3.every((x) => x[2] === want(x[1], 'ok', X(1))) && c3.some((x) => x[1] === PP) && c3.some((x) => x[1] === PREV), c3); errs.push(...await C.done());
  // 舊後端沒有 x
  const D = await open('pc', { s: { old: 1 } }); await D.till(() => T_ks('老師連三買')); const o1 = await D.ev(() => ({ ks: T_ks('老師連三買'), tip: SPK.P.by['老師連三買'].tip, w: T_wait('#spkList') })); await D.ev(() => document.querySelector('#spkConds [data-twk-open]').click()); await D.till(() => !!T_tw()); const o2 = await D.ev(() => { const g = (c) => { document.querySelector('[data-twk-cat="' + c + '"]').click(); return T_tw(); }; return { r: g(0).rows, mf: last2(g(2)), mt: last2(g(4)), foot: document.querySelector('.twk-foot').innerText }; function last2(o){ return o.rows.filter((r) => !/[·？]$/.test(r)).map((r) => r.split(':')[0]).join(); } });
  check('後端還沒有 x（舊版）：老師連三買、主力＋外資、主力＋投信照以前的算法，不標「還沒確認」、說明也是以前的', o1.ks === want(DATE, 'ok', (v) => v.m > 0) && !o1.w && /四樓梯多方＋外資到前一個交易日為止連買 3 天以上/.test(o1.tip) && o2.mf === want(DATE, 'ok', (v) => v.m > 0 && v.k > 0) && o2.mt === want(DATE, 'ok', (v) => v.t > 0) && /「外資」那一類就是「老師連三買」按鈕的名單/.test(o2.foot), { o1, o2 }); errs.push(...await D.done());
}

async function partB(){   // ---- 看盤版面的盤後選股 ----
  const A = await open('pc', { path: '/' }); await A.go(3); const n0 = A.n('/api/stair-streak');
  await A.ev(() => { openXqBoard({}); }); await A.go(3); const n1 = A.n('/api/stair-streak');
  await A.ev(() => { xqb.qtab = 'sta'; Object.assign(STK, { side: 'b', min: 1, cdays: 0, cpct: 0, strat: '' }); xqbRenderQuote(); }); await A.till(() => (stkTeachRows('b') || {}).size > 0 && !!document.querySelector('#xqbQuote [data-stk-strat="老師連三買"]'), 30);
  const f = () => A.ev(() => { const box = document.getElementById('xqbQuote'), b = box.querySelector('[data-stk-strat="老師連三買"]'); if (STK.strat !== '老師連三買') b.click(); return new Promise((r) => setTimeout(() => r({ n: box.querySelector('[data-stk-strat="老師連三買"]').querySelector('b').textContent, tip: b.title, codes: [...box.querySelectorAll('tr.xqb-stk-r')].map((x) => x.dataset.xqbCode).sort().join(), w: T_wait('#xqbQuote'), note: [...box.querySelectorAll('.xqb-q-note')].map((x) => x.innerText).join('|'), mob: (mShell.statKind = 'a', mStatHtml()).replace(/<[^>]+>/g, ' ') }), 0)); });
  await A.go(1); const pr = f(); await A.go(1); const a = await pr, wn = want(DATE, 'none', X(1)), wo = want(DATE, 'ok', X(1));
  check('看盤版面：開了盤後選股才讀名單那份、只讀一次', n0 === 0 && n1 === 0 && A.n('/api/stair-streak') === 1, [n0, n1, A.n('/api/stair-streak')]);
  check('看盤版面：老師連三買跟選股頁同一份、寫「還沒確認」；手機的選股統計也有', a.codes === wn && a.n === String(wn.split(',').length) && a.w && /今天還在不在買：晚上公布後才確認/.test(a.w.t) && !a.w.cut && /當天也還在買/.test(a.tip) && /當天也還在買/.test(a.note) && wn.split(',').every((c) => a.mob.includes(c)) && !/9106|9108/.test(a.mob) && /晚上公布後才確認/.test(a.mob), a);
  A.s.hold = 'ok'; await A.ev(() => T_reload()); await A.till((w) => [...stkTeachRows('b').keys()].sort().join() === w, 15, wo); await A.go(6); const p2 = f(); await A.go(1); const b = await p2; check('看盤版面：公布以後今天轉賣的不見、不再標', b.codes === wo && b.n === '4' && !b.w, b);
  const sg = await A.ev(() => { let V = stsBoardGet('b', 'n'); V.pend = false; V.at = Date.now() - 3000; const a = stsBoardGet('b', 'n') === V; const D = TWK.data; TWK.data = Object.assign({}, D); const b = stsBoardGet('b', 'n') !== V; TWK.data = D; return [a, b]; }); check('看盤版面的多方統計：名單那份換了就重算，沒換用上次的', sg[0] && sg[1], sg);
  A.s.hold = 'none'; await A.ev(() => T_reload()); await A.go(2); await A.ev(() => document.querySelector('#xqbQuote [data-twk-open]').click()); await A.till(() => !!T_tw()); const t = await A.ev(() => Object.assign(T_tw(), { w: T_wait('#xqbQuote') })); check('看盤版面的上榜次數：同一份、同一天有 ⏳、上面一條看得到', t.th.length > 1 && /⏳$/.test(t.th[t.th.length - 1]) && t.w && t.tip.pop().includes('「老師連三買」5 檔'), t);
  errs.push(...await A.done());
}

async function partL(){   // ---- 預估名單 ----
  const A = await open('pc', { time: '11:58:30', s: { live: 1, lamp: PREV, twDate: PREV, hold: 'ok' } }); await A.till(() => SPK.P && document.querySelector('#spkConds [data-slv-open]'));
  await A.ev(() => document.querySelector('#spkConds [data-slv-open]').click()); await A.till(() => !!document.querySelector('table.slv'));
  const get = (c) => A.ev((c) => { document.querySelector('[data-slv-cat="' + c + '"]').click(); const o = { btn: [...document.querySelectorAll('[data-slv-cat]')].map((x) => x.innerText).join(), g: [], r: {}, head: document.getElementById('spkSel').innerText.replace(/\s+/g, ' ') }; let k = ''; document.querySelectorAll('table.slv tbody tr').forEach((tr) => { if (tr.classList.contains('slv-g')){ k = tr.innerText.slice(0, 2); o.g.push(tr.innerText.trim()); return; } const td = [...tr.cells].map((x) => x.innerText.replace(/\s+/g, '')); o.r[td[1]] = [k, td[3], td[4], [...tr.cells].find((x) => x.classList.contains('slv-k')).innerText.replace(/\s+/g, '').replace(/[\d.]+%$/, '')].join(' '); }); return o; }, c);
  const L = []; for (const c of [0, 1, 2, 3, 4]) L.push(await get(c));
  check('預估名單「全部」：任一腳到了就算會上榜、寫到了的那一腳；兩腳都到了寫兩腳都沒了才掉出去的價；都沒到的寫比較近的那一腳', eq(L[0].r, { 9301: '照現 主外 續榜 跌破95.0掉出去', 9302: '照現 主投 續榜 跌破97.0掉出去', 9303: '照現 三 新進 跌破92.0掉出去', 9304: '照現 主投 續榜 跌破94.0掉出去', 9306: '照現 外 續榜 跌破90.0掉出去', 9307: '價格 主 新進 跌破91.0掉出去', 9305: '差一 三 新進 高過101.2就上榜', 9308: '差一 主投 新進 高過102.0就上榜' }), L[0]);
  check('只看主力＋外資（外資、主力也是）用四樓梯那一腳的關鍵價；沒有那一腳的不列', eq(L[2].r, { 9301: '照現 主外 續榜 跌破95.0掉出去', 9303: '照現 三 新進 跌破96.0掉出去', 9304: '差一 三 續榜 高過101.0就上榜', 9305: '差一 三 新進 高過102.5就上榜' }) && L[1].r['9304'].startsWith('差一') && L[1].r['9306'] === '照現 外 續榜 跌破90.0掉出去' && !L[1].r['9302'] && L[3].r['9307'] === '價格 主 新進 跌破91.0掉出去', [L[1].r, L[2].r, L[3].r]);
  check('只看主力＋投信用均線那一腳的關鍵價', eq(L[4].r, { 9302: '照現 主投 續榜 跌破97.0掉出去', 9303: '照現 三 新進 跌破92.0掉出去', 9304: '照現 主投 續榜 跌破94.0掉出去', 9305: '差一 三 新進 高過101.2就上榜', 9308: '差一 主投 新進 高過102.0就上榜' }), L[4].r);
  check('五顆的檔數＝照現在的價格會上榜的；說明寫今天還在不在買晚上才知道', L[0].btn === '全部 5,外資 3,主力＋外資 2,主力 2,主力＋投信 3' && /今天還在不在買，晚上公布後才知道，這裡先不看/.test(L[0].head) && /有 5 檔會上榜（新進 1、續榜 4）/.test(L[0].head) && !/NaN|undefined/.test(L[0].head), [L[0].btn, L[0].head]);
  const nar = await A.ev(() => { document.querySelector('[data-slv-cat="0"]').click(); const l = document.getElementById('spkList'); const r = l.querySelector('tr.spk-r'), L0 = l.getBoundingClientRect().left; l.scrollLeft = 9999; const o = [document.documentElement.scrollWidth - innerWidth, l.scrollWidth - l.clientWidth, [...r.cells].slice(1, 3).map((x) => Math.round(x.getBoundingClientRect().left - L0)), [...l.querySelectorAll('thead th')].slice(3, 6).map((x) => x.innerText.trim())]; l.scrollLeft = 0; return o; }); await A.shot('est_pc');
  check('電腦 1536 寬：欄位跟原本名單一樣多，放不下的左右捲一點點；代號、名稱固定在左邊，整頁不左右跑', nar[0] <= 0 && nar[1] <= 260 && nar[2][0] >= -1 && nar[2][0] <= 1 && nar[2][1] > 30 && nar[2][1] < 60 && nar[3].join() === '誰連買,狀態,關鍵價', nar);
  await A.ev(() => document.querySelector('[data-spk-side="s"]').click()); await A.go(1); const S = []; for (const c of [0, 2, 4]) S.push((await get(c)).r);
  check('空方反過來：高過多少掉出去、跌破多少才上榜，兩腳各自的價', eq(S[0], { 9351: '照現 三 續榜 高過108.0掉出去', 9352: '差一 主投 新進 跌破98.5就上榜', 9353: '差一 主外 新進 跌破98.0就上榜' }) && S[1]['9351'] === '照現 三 續榜 高過104.0掉出去' && !S[1]['9352'] && S[2]['9351'] === '照現 三 續榜 高過108.0掉出去' && !S[2]['9353'], S);
  await A.ev(() => document.querySelector('[data-spk-side="b"]').click());
  // 均線那一腳的關鍵價常常比跌停還遠：寫「跌停也還在」，不要寫「跌破 9.20 掉出去 95.0%」。只看均線那一腳（四樓梯那一腳照寫價格），官方日K已經到了的（src＝k）沒有關鍵價
  const far = await A.ev((f) => { const D = slvParse({ status: 'ok', date: '2026-12-17', phase: 'live', base: '2026-12-16', state: 'ok', main: 'ok', asOf: '12:00:00', fields: f, rows: [[2, 0, -1, null, null, 89, 'm'], [2, 0, -1, null, null, 91, 'm'], [2, 0, -1, null, null, null, 'm'], [2, 0, -1, null, null, null, 'k'], [1, 1, null, 20, -1, null, 'm'], [3, 1, null, 95, null, 12, 'm'], [-2, 0, -1, null, null, 111, 'm'], [-2, 0, -1, null, null, 109, 'm'], [2, 0, -1, null, 102, null, 'm']].map((x, i) => ['93' + (60 + i), '測', 100, 0, 5000, 3000, x[1], 0, x[1], 0, x[2], x[3], x[6], x[0], x[4], x[5], 0]) });
    return D.rows.map((r, i) => [0, 2, 4].map((c) => { const g = r.x < 0 ? -1 : 1, v = slvLeg(r, g, c); return v ? slvKeyTxt(v, g < 0) + (slvGap(r, v) === null ? '' : ' ' + slvGap(r, v).toFixed(0) + '%') : ''; }).join('｜')); }, LF);
  check('關鍵價比跌停（空方：漲停）還遠的寫「跌停也還在」；四樓梯那一腳照寫價格', eq(far, ['跌停也還在｜｜跌停也還在', '跌破 91.0 掉出去 9%｜｜跌破 91.0 掉出去 9%', '跌停也還在｜｜跌停也還在', '—｜｜—', '跌破 20.00 掉出去 80%｜跌破 20.00 掉出去 80%｜', '跌停也還在｜跌破 95.0 掉出去 5%｜跌停也還在', '漲停也還在｜｜漲停也還在', '高過 109.0 掉出去 9%｜｜高過 109.0 掉出去 9%', '高過 102.0 就上榜 2%｜｜高過 102.0 就上榜 2%']), far);
  // 12:00 的跳窗也用同一套
  A.s.asOf = '12:00:10'; const e = await A.till(() => { const x = document.getElementById('spkEpop'); return x && { t: x.innerText.replace(/\s+/g, ' '), n: [...x.querySelectorAll('.spx-r')].map((r) => r.dataset.spxCode).sort().join() }; }, 130);
  check('12:00 的預估名單跳窗：同一份、同一個關鍵價', e && e.n === '9301,9302,9303,9304,9306' && /連三買 5（新進 1）/.test(e.t) && /連三賣 1（新進 0）/.test(e.t) && /9302 測試9302 續榜 100\.0 \+1\.20% 跌破 97\.0 掉出去/.test(e.t), e);
  errs.push(...await A.done());
  const B = await open('pc', { time: '10:00:00', s: { live: 1, lamp: PREV, twDate: PREV, old: 1 } }); await B.till(() => SPK.P && document.querySelector('#spkConds [data-slv-open]')); await B.ev(() => document.querySelector('#spkConds [data-slv-open]').click()); await B.till(() => !!document.querySelector('table.slv')); const o = await B.ev(() => ({ btn: [...document.querySelectorAll('[data-slv-cat]')].map((x) => x.innerText).join(), h: document.getElementById('spkSel').innerText }));
  check('預估名單：舊後端（沒有 x、needT）照以前的算法', o.btn === '全部 3,外資 3,主力＋外資 2,主力 2,主力＋投信 1' && !/晚上公布後才知道/.test(o.h), o); errs.push(...await B.done());
}

async function partM(){   // ---- 手機、iPad：看得到、不擠、不切到 ----
  for (const k of ['phone', 'ipadL', 'ipadP']){
    const A = await open(k), ph = k === 'phone', nm = ph ? '手機 390 寬' : k === 'ipadL' ? 'iPad 橫' : 'iPad 直', tap = (q) => A.ev((q) => document.querySelector(q).click(), q); await A.till(() => T_list().length > 0);
    const ok = (w, m) => w && w.l >= 0 && w.r <= m.vw + 1 && !w.cut && w.fs >= 13 && w.h <= (ph ? 60 : k === 'ipadP' ? 34 : 54) && w.hit && w.y >= 0 && w.y < m.vh, m = await A.ev(() => ({ vw: innerWidth, vh: innerHeight, over: document.documentElement.scrollWidth - innerWidth, list: T_list().sort().join(), w: T_wait('#spkList') }));
    await A.shot('teach_' + k); await tap('[data-twk-open]'); await A.till(() => !!T_tw()); await A.go(1); const r = await A.ev(() => ({ w: T_wait('#spkList'), t: T_tw(), cut: (() => { const e = document.getElementById('spkSel'); return e.scrollHeight - e.clientHeight; })(), over: document.documentElement.scrollWidth - innerWidth, rows: document.querySelectorAll('#spkList table.twk tr.spk-r').length, seen: [...document.querySelectorAll('#spkList table.twk tr.spk-r')].filter((x) => { const b = x.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }).length }));
    await A.shot('rank_' + k);
    const mm = { m, w: r.w, over: r.over, seen: r.seen, th: r.t.th }; if (!ph) check(nm + '：排行上面的說明整段看得到，沒有被切掉', r.cut <= 2, r.cut); check(nm + '：老師連三買、上榜次數都看得到「還沒確認」那一條，整句在畫面裡、沒切到；標題旁有 ⏳；頁面不左右跑、名單至少看得到 ' + (k === 'ipadP' ? 2 : 3) + ' 列', m.list === want(DATE, 'none', X(1)) && ok(m.w, m) && ok(r.w, m) && m.over <= 0 && r.over <= 0 && /⏳$/.test(r.t.th[3]) && r.seen >= (k === 'ipadP' ? 2 : 3), mm);
    const th = await A.ev(() => [...document.querySelectorAll('#spkList table.twk th.twk-d')].map((x) => [x.scrollWidth - x.clientWidth, Math.round(x.getBoundingClientRect().width), Math.round(x.getBoundingClientRect().height)])); check(nm + '：日期標題的字沒有擠出格子', th.every((x) => x[0] <= 1), th);
    if (ph){ await A.ev(() => document.querySelector('[data-phn="twi"]').click()); const i = await A.ev(() => (document.querySelector('.phn-tip') || document.body).innerText.replace(/\s+/g, ' ')); check('手機的「說明」：寫新條件', /當天也還在買/.test(i) && /以前比較寬的算法/.test(i), i.slice(0, 500)); await A.ev(() => phnShut()); }
    await tap('[data-slv-open]'); await A.till(() => !!document.querySelector('table.slv')); await A.go(1); await A.shot('est_' + k);
    const e = await A.ev(() => ({ over: document.documentElement.scrollWidth - innerWidth, n: document.querySelectorAll('table.slv tr.spk-r').length, w: !!document.querySelector('#spkList .twk-wait') })); check(nm + '：預估名單 8 檔、頁面不左右跑', e.over <= 0 && e.n === 8 && !e.w, e);
    errs.push(...await A.done());
  }
}

(async () => {
  html = await renderHome(); browser = await chromium.launch({ args: ['--no-sandbox'] });
  for (const [k, f] of [['p', partP], ['b', partB], ['l', partL], ['m', partM]]) if (PART.includes(k)) try { await f(); } catch (e){ check(k + ' 這一段跑得完', false, String(e && e.stack || e).slice(0, 700)); }
  check('整支跑下來沒有程式錯誤', !errs.length, errs.slice(0, 5));
  await browser.close(); const bad = results.filter((x) => !x).length; console.log('\n' + (bad ? bad + ' 項沒過' : '全部通過') + '（共 ' + results.length + ' 項，' + Math.round((Date.now() - t00) / 1000) + ' 秒）'); process.exit(bad ? 1 : 0);
})();
