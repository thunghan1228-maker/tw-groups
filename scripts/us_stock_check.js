// 打美股代號找得到美股的本機檢查（2027-01-01 使用者：「打代號那個地方，打美股代號可以找到美股嗎」）。
// 做法：美股個股＝跟 SOXX、台積電 ADR 一樣的指數類代號（IDX_US0NVDA），日K／5分／1分、走勢圖、自選股整套照用（build/client_body.html 的 US_TABLE 那一段）。
// 檢查：選股頁查個股（清單、Enter、標題、價格、加入自選股、切回台股）、看盤版面每格（2×1 右格跟著開走勢圖）、K 線圖上面的快速查詢、多檔走勢、自選股兩個打代號的地方、
//   報價 10 秒／60 秒一次和沒有美股就不問、手機首頁和個股頁搜尋、iPad 選股頁、重新整理後還在；台股、SOXX、TSM、PJF 照舊；不存在的代號不開圖；台股的 API 不會收到美股代號。
// 載入 src/index.js 產生的網頁，用 Playwright 當成正式站打開；資料全部是這支自己編的（時間固定 2026-12-17 台北 10:30＝美股白天盤），沒列出來的 /api/ 一律回空的，不會打到正式站。
// 跑法：node build/assemble.js && node scripts/us_stock_check.js      PART=p 選股頁／b 看盤版面／w 自選股／m 手機／i iPad（可以寫 PART=pb）      要留截圖：SHOTS=/某個資料夾
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const O = 'https://tw-groups.judystock.workers.dev', PART = process.env.PART || 'pbwmi', SHOTS = process.env.SHOTS || '', DATE = '2026-12-16';
const results = [], eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1200))); }

// ---- 假資料 ----
const NOW = Date.parse('2026-12-17T02:30:00Z'), sec = (iso) => Math.floor(Date.parse(iso) / 1000);
const TW = { 2330: ['台積電', 1085], 2603: ['長榮', 190], 2313: ['華通', 62], 9101: ['測試一', 45.5], 3673: ['TPK-KY', 33] };
// 代號 → [英文名, 交易所, 昨收, 現價]。ZZQ、ABX：表裡沒有的；XXXX：不存在
const US = { DOW: ['Dow Inc.', 'NYSE', 30, 31], QXL: ['Quixel Labs', 'NASDAQ', 9, 9.5], NVDA: ['NVIDIA Corporation', 'NASDAQ', 176, 178.25], AAPL: ['Apple Inc.', 'NASDAQ', 250, 248.5], 'BRK.B': ['Berkshire Hathaway Inc. Class B', 'NYSE', 480, 482.4], F: ['Ford Motor Company', 'NYSE', 12, 12.3], ZZQ: ['Zedcor Quantum Inc.', 'NASDAQ', 20, 22.44], ABX: ['Abacus Life Group', 'NYSE', 8, 8.16], TPK: ['Topeka Mining Corp', 'NYSE', 5, 5.1] };
const quote = (s, o) => { const x = US[s]; if (!x) return { error: '找不到這一檔' }; const live = !o.shut; return Object.assign({ name: x[0], exch: x[1], price: o.px && o.px[s] ? o.px[s] : x[3], prev: x[2], pct: (x[3] / x[2] - 1) * 100, time: sec('2026-12-17T02:29:50Z'), day: DATE, live, session: live ? 'night' : '' }, live ? {} : { open: x[2], high: x[3] + 1, low: x[2] - 1, volume: 212345678 }); };
const day = (i, n, p) => { const d = new Date(Date.UTC(2026, 11, 16) - (n - 1 - i) * 864e5).toISOString().slice(0, 10), c = p * (0.8 + 0.2 * i / (n - 1)); return { ts: d + 'T00:00:00+00:00', open: c * 0.99, high: c * 1.01, low: c * 0.98, close: c, volume: 1e6 + i }; };
function usBars(p, prev, tf){
  if (tf === '1d') return Array.from({ length: 120 }, (_, i) => day(i, 120, prev));
  const st = tf === '5m' ? 300e3 : 60e3, out = [], put = (a, b, v) => { for (let t = Date.parse(a); t < Date.parse(b); t += st){ const k = (t / st) % 7, c = prev + (p - prev) * (v ? 1 : 0.4) + k / 20; out.push({ ts: t, open: c, high: c + 0.3, low: c - 0.3, close: c, volume: v ? 120 : 90000, prevRef: prev }); } };
  put('2026-12-16T14:30:00Z', '2026-12-16T21:00:00Z', 0); put('2026-12-17T01:00:00Z', '2026-12-17T02:30:00Z', 1); return out;
}
const M_F = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'], B_F = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'];
const API = {
  '/api/us-quote': (s, u) => (s.down ? null : { status: 'ok', items: Object.fromEntries((u.searchParams.get('codes') || '').split(',').map((c) => [c, quote(c, s)])) }),
  '/api/us-find': (s, u) => { const q = (u.searchParams.get('q') || '').toUpperCase(); return s.down ? null : { status: 'ok', items: Object.keys(US).filter((c) => c.indexOf(q) === 0 || US[c][0].toUpperCase().indexOf(q) >= 0).slice(0, 8).map((c) => ({ sym: c, name: US[c][0], exch: US[c][1], kind: 'S' })) }; },
  '/api/idx-bars/': (s, u) => { const id = u.pathname.split('/').pop(), tf = u.searchParams.get('tf'), m = /^us0([a-z]+?)(?:0([a-z]))?$/.exec(id), c = m ? (m[1] + (m[2] ? '.' + m[2] : '')).toUpperCase() : '';
    if (m) return US[c] ? { status: 'ok', name: US[c][0], exch: US[c][1], bars: usBars(US[c][3], US[c][2], tf) } : { status: 'none', message: '沒有這一檔' };
    return { status: 'ok', bars: usBars(id === 'soxx' ? 141.5 : 300, id === 'soxx' ? 140 : 298, tf) }; },
  '/api/live-bundle': () => ({ status: 'ok', world: { status: 'ok', items: { soxx: { name: 'SOXX 半導體 ETF', price: 141.5, prev: 140, pct: 1.0714, time: sec('2026-12-17T02:29:50Z'), day: DATE, live: true, session: 'night' }, tsm: { name: '台積電 ADR', price: 341.6, prev: 347.09, pct: -1.5817, time: sec('2026-12-17T02:29:50Z'), day: DATE, live: true, session: 'night' } } }, fut: { status: 'ok', items: {} },
    taiex: { status: 'ok', date: '2026-12-17', price: 37271.13, prevClose: 38667.49, change: -1396.36, pct: -3.61, time: '2026-12-17T02:30:00.000Z' }, txf: { status: 'ok', session: 'day', symbol: 'TXFA7', price: 37693, ref: 37364, change: 329, pct: 0.88, open: 37450, high: 37790, low: 37408, volume: 5780, date: '2026-12-17', time: '10:29:58' } }),
  '/api/watch-quotes': (s, u) => ({ quotes: Object.fromEntries((u.searchParams.get('codes') || '').split(',').filter((c) => TW[c]).map((c) => [c, { name: TW[c][0], price: TW[c][1], changePercent: 1.5, change: 1, volume: 1234, high: TW[c][1] + 1, low: TW[c][1] - 1 }])) }),
  '/api/chips-daily': () => ({ status: 'ok', date: DATE, dates: [DATE, '2026-12-15'], institutionalDates: [DATE, '2026-12-15'], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: Object.fromEntries(Object.keys(TW).map((c) => [c, { name: TW[c][0], group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: 2, trust: 1, dealer: 0, total: 0, retail: 0 }, close: TW[c][1], prevClose: TW[c][1] - 1, changePct: 1.2, volume: 9000, foreign: 500, trust: 20, dealer: 1, total: 521 }])) }),
  '/api/broker-main': () => ({ status: 'ok', date: DATE, updated: DATE + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: M_F, rows: Object.fromEntries(Object.keys(TW).map((c) => [c, [TW[c][0], 5, 700, 2100, 3000, 4000, 70, 210, 300, 9000, 45000, 90000, 180000, 9000, 90000, TW[c][1], 1.2]])) }),
  '/api/band-board': () => ({ status: 'ok', date: DATE, live: false, session: false, asOf: null, fields: B_F, rows: Object.keys(TW).map((c) => [c, TW[c][0], TW[c][1], 1.2, 9000, 9000, 1.1, 3, 2, 0.2, 1, 0, 5, 0, 3000, 0]) }),
  '/api/stock-models': () => ({ status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [] }),
  '/api/bars1d/': (s, u) => { const c = u.pathname.split('/').pop(); return TW[c] ? { status: 'ok', bars: Array.from({ length: 120 }, (_, i) => day(i, 120, TW[c][1])) } : {}; },
  '/api/bars/': (s, u) => { const c = u.pathname.split('/').pop(); return TW[c] ? { status: 'ok', bars: Array.from({ length: 18 }, (_, i) => ({ ts: Date.parse('2026-12-17T01:00:00Z') + i * 300e3, open: TW[c][1], high: TW[c][1] + 1, low: TW[c][1] - 1, close: TW[c][1], volume: 300 })) } : {}; }
};
const J = (r, o) => r.fulfill(o === null ? { status: 503, contentType: 'application/json', body: '{}' } : { contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(o) });
const item = (c) => ({ code: c, addedAt: '2026-12-01' }), seed = (codes, more) => ({ groups: [{ id: 'g1', name: '自選', items: codes.map(item) }].concat(more || []), settings: {} });
let html = '', browser = null;
async function open(o){
  o = o || {}; const s = Object.assign({ q: [], errs: [] }, o.st || {});
  const ctx = await browser.newContext(Object.assign({ timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.dev ? Object.assign({}, devices[o.dev], SHOTS ? {} : { deviceScaleFactor: 1 }) : { viewport: { width: 1700, height: 950 } }));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('T_s')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('T_s', '1'); } catch (_){} }, Object.assign({ guideSeen: '1', spkXpop: '0', chipAsof: 'day', watchData: JSON.stringify({ data: seed(o.wl || ['9101'], o.more), version: 0 }), watchSort: 'manual', watchView: 'live', watchActive: 'g1' }, o.ls || {}));
  await ctx.clock.install({ time: new Date(NOW) });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url()); if (u.origin !== O) return r.fulfill({ status: 204, body: '' });
    if (u.pathname.startsWith('/api/')){ s.q.push(decodeURIComponent(u.pathname + u.search)); const k = Object.keys(API).find((x) => u.pathname.startsWith(x)); const a = k ? API[k](s, u) : {}; return s.slow && /us-(quote|find)/.test(u.pathname) ? new Promise((ok) => setTimeout(ok, s.slow)).then(() => J(r, a)) : J(r, a); }
    return u.pathname === '/' || u.pathname === '/pick' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.fulfill({ status: 404, body: '' });
  });
  const page = await ctx.newPage(); page.on('pageerror', (e) => s.errs.push(String(e).slice(0, 300)));
  const ready = async () => {
    await page.addStyleTag({ content: '#remindModal,.launch-alert,.pk-alert{display:none !important}' });
    await page.waitForFunction((p) => typeof usTab === 'function' && typeof wl === 'object' && (!p || (typeof SPK !== 'undefined' && SPK.on && SPK.rows.length > 0)), !!o.pick, { timeout: 25000 });
    await page.evaluate(() => { window.T_toast = []; const f = showToast; window.showToast = (t, ...a) => { T_toast.push(t); return f(t, ...a); }; });
  };
  await page.goto(O + (o.pick ? '/pick' : '/'), { waitUntil: 'domcontentloaded' }); await ready();
  const ev = (f, a) => page.evaluate(f, a), wait = (f, a, ms) => page.waitForFunction(f, a, { timeout: ms || 9000 }).then(() => true, () => false), nap = (n) => page.waitForTimeout(n);
  return { s, ctx, page, ev, wait, nap, reload: async () => { await page.reload({ waitUntil: 'domcontentloaded' }); await ready(); }, shot: (n) => (SHOTS ? page.screenshot({ path: SHOTS + '/us_' + n + '.png' }) : null),
    us: () => s.q.filter((x) => /^\/api\/us-quote/.test(x)), leak: () => s.q.filter((x) => /NVDA|AAPL|BRK|ZZQ|XXXX|us0/i.test(x) && !/^\/api\/(us-quote|us-find|idx-bars\/us0)/.test(x)), toast: () => ev(() => T_toast.splice(0)) };
}
// 提示字看得完整、有寫到美股（打代號的格子：量字寬跟格子裡面的寬）
const hint = (X, sel) => X.ev((q) => { const e = document.querySelector(q), c = getComputedStyle(e), g = document.createElement('canvas').getContext('2d'); g.font = c.fontStyle + ' ' + c.fontWeight + ' ' + c.fontSize + ' ' + c.fontFamily; return { t: e.placeholder, need: Math.ceil(g.measureText(e.placeholder).width), room: Math.floor(e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight)) }; }, sel);
const hintOk = (h) => /美股/.test(h.t) && h.need <= h.room;
const hide = (X, on) => X.ev((on) => { const set = (d) => { if (on){ Object.defineProperty(d, 'hidden', { value: true, configurable: true }); Object.defineProperty(d, 'visibilityState', { value: 'hidden', configurable: true }); } else { delete d.hidden; delete d.visibilityState; } }; set(document); document.querySelectorAll('iframe').forEach((f) => { try { set(f.contentDocument); } catch (_){} }); }, on);
const frame = (X, sel) => X.ev((q) => { const f = document.querySelector(q), w = f && f.contentWindow; if (!w || !w.chartStateForParent) return null; const c = w.chartStateForParent(); return { code: c.code, bc: c.bc, tf: c.tf, close: c.close, name: (w.document.getElementById('cmName') || {}).textContent }; }, sel);
const frameOn = (X, sel, code, tf) => X.wait(([q, c, t]) => { try { const w = document.querySelector(q).contentWindow, x = w.chartStateForParent(); return x.code === c && (!x.bc || x.bc === c) && x.close > 0 && (!t || x.tf === t); } catch (_){ return false; } }, [sel, code, tf || ''], 15000);

const PARTS = {
  // ═════ 選股頁（電腦）═════
  async p(){
    const X = await open({ pick: true }), { page, ev, wait } = X, Q = '#spkQ';
    const list = () => ev(() => [...document.querySelectorAll('#spkQl button')].map((b) => [b.querySelector('b').textContent, b.textContent.slice(b.querySelector('b').textContent.length).replace('美股', ''), !!b.querySelector('.us-tag'), b.classList.contains('on')]));
    const head = () => ev(() => { const e = document.getElementById('spkStock'); return { nm: (e.querySelector('.nm') || {}).textContent, px: (e.querySelector('.px') || {}).textContent, pc: (e.querySelector('.pc') || {}).textContent, t: e.textContent }; });
    const go = async (t) => { await page.fill(Q, t); await page.press(Q, 'Enter'); await X.nap(150); };
    await page.fill(Q, 'NVDA');
    const l1 = await list(); check('選股頁打 NVDA：清單第一筆「NVDA 輝達」、標「美股」', eq(l1[0], ['NVDA', '輝達', true, true]), l1);
    await page.fill(Q, '輝達'); const l2 = await list(); check('打中文「輝達」也找得到', eq(l2[0], ['NVDA', '輝達', true, true]), l2);
    await page.fill(Q, 'tpk'); const l3 = await list(); check('打 TPK：台股 TPK-KY 排第一、先選它', l3[0][0] === '3673' && l3[0][3], l3);
    await X.shot('pick_list');
    await go('NVDA');
    await frameOn(X, '#spkFrame', 'IDX_US0NVDA', 'daily'); await wait(() => /178\.25/.test(document.getElementById('spkStock').textContent));
    const h1 = await head(), f1 = await frame(X, '#spkFrame');
    const xl = () => ev(() => { const d = document.querySelector('#spkFrame').contentDocument, e = d.querySelector('.xq-l'); return e ? { t: e.textContent, full: d.getElementById('chartInfoBar').title || e.textContent } : null; }), vp = page.viewportSize(), low = () => page.setViewportSize({ width: 1440, height: 810 }).then(() => X.nap(700));   // 這一行只有矮的螢幕才寫
    await low(); const x1 = await xl(); await X.shot('pick_nvda_low'); await page.setViewportSize(vp); await X.nap(400);
    check('圖上面那行：美股寫「美元」「萬股」，不是「點」', !!x1 && /收 [0-9.]+ 美元/.test(x1.t) && /量 100萬股/.test(x1.t) && !/點/.test(x1.t), x1);
    check('按 Enter：標題「輝達 NVDA」、現價 178.25、漲跌 +2.25（+1.28%）、標「白天盤」', h1.nm === '輝達 NVDA' && h1.px === '178.25' && /▲2\.25/.test(h1.pc) && /\+1\.28%/.test(h1.pc) && /白天盤 10:29/.test(h1.t), h1);
    check('K 線圖開 NVDA、預設日線、圖上有 K 棒、圖的標題也是「輝達 NVDA」', f1 && f1.code === 'IDX_US0NVDA' && f1.tf === 'daily' && f1.close > 0 && f1.name === '輝達 NVDA', f1);
    check('台股才有的不寫：主力、外資、投信、散戶、位階、個股資訊；右邊名單沒有選中的列', !/主力|外資|投信|散戶|位階|個股資訊/.test(h1.t) && await ev(() => !document.querySelector('#spkList tr.on')), h1.t);
    await X.shot('pick_nvda');
    await ev(() => document.querySelector('#spkWl .wl-star').click()); await X.nap(80);
    const pk = await ev(() => (document.querySelector('#wlPick .wl-pick-h') || {}).textContent || ''); await ev(() => document.querySelector('#wlPick [data-wlpick="g1"]').click()); await X.nap(80);
    const w1 = await ev(() => ({ it: wl.data.groups[0].items.find((x) => x.code === 'IDX_US0NVDA'), star: document.querySelector('#spkWl .wl-star').textContent }));
    check('「加入自選股」可以加美股（選單寫「輝達 NVDA」），存的是共同約定的代號，星星變成已加入', /輝達 NVDA/.test(pk) && w1.it && w1.it.name === '輝達' && /★/.test(w1.star), { pk, w1 });
    await go('2330'); await frameOn(X, '#spkFrame', '2330', 'daily'); const h2 = await head(), f2 = await frame(X, '#spkFrame');
    await low(); const x2 = await xl(); await page.setViewportSize(vp); await X.nap(400); check('切回台股：那行是「元」「張」（格子窄放不下時只寫數字，滑鼠停著看得到整行）', !!x2 && /收 [0-9.]+ 元/.test(x2.full) && /量 [0-9]+ 張/.test(x2.full) && !/美元|股/.test(x2.t), x2);
    check('切回 2330：標題、主力、外資、圖都是台積電的', /^2330 台積電/.test(h2.nm) && /主力/.test(h2.t) && /外資/.test(h2.t) && f2.code === '2330' && f2.tf === 'daily' && await ev(() => (document.querySelector('#spkList tr.on') || { dataset: {} }).dataset.spkCode === '2330'), { h2, f2 });
    const want = [['台積電', '2330'], ['SOXX', 'IDX_SOXX'], ['TSM', 'IDX_TSM'], ['US:TSM', 'IDX_TSM'], ['PJF', 'IDX_PJF'], ['FIPJF*1', 'IDX_PJF'], ['N225', 'IDX_N225'], ['加權', 'IDX_TAIEX'], ['櫃買', 'IDX_OTC'], ['台指期', 'IDX_TXF'], ['TX', 'IDX_TXF'], ['日經', 'IDX_N225'], ['TPK', '3673'], ['F', 'IDX_US0F'], ['US:F', 'IDX_US0F'], ['brk.b', 'IDX_US0BRK0B'], ['蘋果', 'IDX_US0AAPL']], got = [];
    for (const [t] of want){ await go(t); got.push([t, await ev(() => SPK.code)]); }
    check('台股、SOXX、TSM、股期、N225 照舊，加權、櫃買、台指期、日經也打得到，F、US:F、BRK.B、蘋果是美股', eq(got, want), got.filter((g, i) => g[1] !== want[i][1]));
    await go('SOXX'); await X.nap(300); const h3 = await head(); check('SOXX 有名稱、現價、漲跌', h3.nm === 'SOXX 半導體 ETF' && h3.px === '141.50' && /\+1\.07%/.test(h3.pc), h3);
    // 表裡沒有的：先問有沒有
    await go('NVDA'); await X.toast(); const q0 = X.s.q.length;
    await go('XXXX'); await wait(() => T_toast.some((t) => /找不到/.test(t))); const t1 = await X.toast(), c1 = await ev(() => SPK.code);
    check('打不存在的 XXXX：先問過，說「找不到「XXXX」」，圖還是原本那一檔、沒有去抓它的 K 棒', t1.some((t) => t.indexOf('找不到「XXXX」') === 0) && c1 === 'IDX_US0NVDA' && X.s.q.slice(q0).some((x) => x === '/api/us-quote?codes=XXXX') && !X.s.q.some((x) => /us0xxxx/.test(x)), { t1, c1, q: X.s.q.slice(q0) });
    // 合併後用真資料看到的：剛打開那幾秒，標題先寫圖上最後一根的價（前一天收盤、沒有時間），幾秒後才跳成報價
    const watchTxt = (X2, f) => X2.ev((src) => { const g = eval('(' + src + ')'); window.T_seen = []; clearInterval(window.T_iv); window.T_iv = setInterval(() => { const t = g(); if (t !== null && T_seen[T_seen.length - 1] !== t) T_seen.push(t); }, 15); }, f.toString()), seen = (X2) => X2.ev(() => { clearInterval(window.T_iv); return T_seen; });
    X.s.slow = 350; await page.fill(Q, 'BRK.B'); await page.press(Q, 'Enter'); await watchTxt(X, () => { const e = document.getElementById('spkStock'); return /BRK[.]B/.test(e.textContent) ? [(e.querySelector('.px') || {}).textContent || '', /白天盤/.test(e.textContent) ? 1 : 0].join('|') : null; }); await X.nap(1300); X.s.slow = 0; const sn = await seen(X);
    check('選股頁剛打開美股：馬上問報價（1.3 秒內就有現價和時間），等的時候不先寫圖上最後一根的價', eq(sn[sn.length - 1], '482.40|1') && sn.every((t) => t === '|0' || t === '482.40|1'), sn);
    await page.fill(Q, ''); await page.type(Q, 'zzq', { delay: 40 }); await wait(() => document.querySelectorAll('#spkQl .us-tag').length > 0);
    const l4 = await list(), fq = X.s.q.filter((x) => /us-find\?q=Z/.test(x)); await page.fill(Q, 'zz'); await page.fill(Q, 'zzq'); await X.nap(500);
    check('打 zzq（表裡沒有）：停一下才問一次後端、清單補上英文名；同一個字不再問', eq(l4[0], ['ZZQ', 'Zedcor Quantum', true, true]) && eq(fq, ['/api/us-find?q=ZZQ']) && X.s.q.filter((x) => x === '/api/us-find?q=ZZQ').length === 1, { l4, fq });
    await page.press(Q, 'Enter'); await frameOn(X, '#spkFrame', 'IDX_US0ZZQ', 'daily'); const h4 = await head(); check('表裡沒有的美股：標題用英文名', h4.nm === 'Zedcor Quantum ZZQ', h4);
    X.s.slow = 900; await page.fill(Q, 'AB'); await page.press(Q, 'Enter'); await X.nap(100); await page.fill(Q, '2603'); await page.press(Q, 'Enter'); await X.nap(1300); X.s.slow = 0;
    check('還在問的時候又打別的（2603）：不會被慢回來的美股蓋掉', await ev(() => SPK.code) === '2603', await ev(() => SPK.code));
    await go('2330'); X.s.slow = 900; await page.fill(Q, 'QXL'); await page.press(Q, 'Enter'); await X.nap(100); const rc = await ev(() => { const r = [...document.querySelectorAll('#spkList tr[data-spk-code]')].find((x) => x.dataset.spkCode !== SPK.code); r.querySelector('td').click(); return [r.dataset.spkCode, SPK.code]; }); await X.nap(1300); X.s.slow = 0;
    check('還在問的時候點了名單別檔：停在點的那一檔，慢回來的美股不會跳走', rc[0] === rc[1] && await ev(() => SPK.code) === rc[0], { rc, now: await ev(() => SPK.code) });
    await go('2330'); await page.fill(Q, 'DOW'); await wait(() => [...document.querySelectorAll('#spkQl button')].some((b) => /^DOW/.test(b.textContent))); const ld = await list(); await page.press(Q, 'Enter'); await X.nap(150); const dj = await ev(() => SPK.code); await go('US:DOW');
    check('打 DOW：清單已經查到同名的美股，Enter 還是道瓊（打快打慢一樣）；US:DOW 才是那檔美股', ld.some((x) => x[0] === 'DOW' && x[2]) && dj === 'IDX_DJI' && await ev(() => SPK.code) === 'IDX_US0DOW', { ld, dj, now: await ev(() => SPK.code) });
    X.s.down = true; await X.toast(); await go('QWERT'); await wait(() => T_toast.length > 0); const t2 = await X.toast(); X.s.down = false; check('後端連不上：寫「現在連不上」，不說成找不到', t2.some((t) => /連不上/.test(t)) && !t2.some((t) => /找不到/.test(t)), t2);
    // 語音：講「輝達」
    await ev(() => vmicApply('spkQ', '', ['輝達'])); await X.nap(200); const v1 = await ev(() => SPK.code); await ev(() => vmicApply('spkQ', '', ['台積電'])); await X.nap(200); check('🎤 講「輝達」開 NVDA、講「台積電」還是 2330', v1 === 'IDX_US0NVDA' && await ev(() => SPK.code) === '2330', v1);
    // 多檔走勢的換股票
    await ev(() => document.querySelector('[data-tvm-open="pick"]').click()); await wait(() => !!document.querySelector('[data-tvm-q]')); await ev(() => document.querySelector('[data-tvm-q]').click()); await page.fill('#tvmQ', 'NVDA');
    const tl = await ev(() => [...document.querySelectorAll('#tvmPop .l button')].map((b) => b.textContent)); await page.press('#tvmQ', 'Enter'); await X.nap(200); const tc = await ev(() => TVM.codes[TVM.sel] && TVM.codes[TVM.sel].c);
    await ev(() => document.querySelector('[data-tvm-q]').click()); const tr = await ev(() => [...document.querySelectorAll('#tvmPop .l button')].map((b) => b.textContent)), tv = []; for (const t of ['台指', 'YM', 'TX', 'TMF', '微台', '費半', 'PJF', '2330']){ await ev(() => { if (!tvmPopEl()) document.querySelector('[data-tvm-q]').click(); }); await page.fill('#tvmQ', t); await page.press('#tvmQ', 'Enter'); await X.nap(120); tv.push(await ev(() => TVM.codes[TVM.sel].c)); }
    check('多檔走勢的換股票：打 NVDA 開美股、「最近看過」認得；台指、YM、2330 照舊，TX、TMF、微台、費半、PJF 跟別的搜尋框同一個（不會開成美股）', tl[0] === 'NVDA輝達美股' && tc === 'IDX_US0NVDA' && tr.includes('NVDA輝達美股') && eq(tv, ['IDX_TXF', 'IDX_FYM', 'IDX_TXF', 'IDX_TMF', 'IDX_TMF', 'IDX_SOX', 'IDX_PJF', '2330']), { tl, tc, tr, tv });
    check('選股頁：沒有任何一支台股的 API 帶著美股代號', !X.leak().length, X.leak()); check('選股頁：沒有網頁錯誤', !X.s.errs.length, X.s.errs); await X.ctx.close();
  },
  // ═════ 看盤版面、K 線圖上面的快速查詢、首頁搜尋 ═════
  async b(){
    const X = await open({ wl: ['9101'] }), { page, ev, wait } = X; await X.nap(300);
    check('沒有美股時完全不問美股報價', !X.us().length, X.us());
    const cut = await ev(() => ['Navitas Semiconductor Corporation', 'YieldMax NVDA Option Income Strategy ETF', 'Berkshire Hathaway Inc. Class B', 'Internationalization Partners'].map(usEnCut)); check('太長的英文名切在字的中間之前，不會切出半個字', eq(cut, ['Navitas', 'YieldMax NVDA Option', 'Berkshire Hathaway', 'Internationalization']), cut);
    await ev(() => { openXqBoard({}); xqb.layout = '2x1'; xqb.link21 = undefined; xqbSave(); xqbRenderGrid(); });
    const inp = (i) => '#xqbGrid [data-xqb-input="' + i + '"]', type = async (i, t) => { await page.fill(inp(i), t); await page.press(inp(i), 'Enter'); await X.nap(150); }, panes = () => ev(() => xqb.panes.slice(0, 2).map((p) => [p.code, p.tf])), lab = () => ev(() => [0, 1].map((i) => document.querySelector('#xqbGrid [data-xqb-label="' + i + '"]').textContent));
    await X.nap(1500); await type(0, 'NVDA');
    const r1 = await frameOn(X, '#xqbGrid [data-xqb-pane="0"] iframe', 'IDX_US0NVDA'), r2 = await frameOn(X, '#xqbGrid [data-xqb-pane="1"] iframe', 'IDX_US0NVDA', 'trend'), L1 = await lab(), P1 = await panes();
    await wait(() => { const w = document.querySelector('#xqbGrid [data-xqb-pane="1"] iframe').contentWindow, h = w.document.getElementById('tvHead'); return h && /NVDA/.test(h.textContent) && /178/.test(h.textContent); }, null, 12000);
    const tv = await ev(() => { const w = document.querySelector('#xqbGrid [data-xqb-pane="1"] iframe').contentWindow; return w.document.getElementById('tvHead').textContent; });
    check('看盤版面 2×1：左格打 NVDA 開 K 線，右格跟著開 NVDA 的走勢圖，兩格標題「輝達 NVDA」', r1 && r2 && eq(L1, ['輝達 NVDA', '輝達 NVDA']) && P1[1][1] === 'trend', { r1, r2, L1, P1 });
    check('走勢圖標題列寫「輝達 NVDA」和現價（不會寫出內部代號）', /^輝達 NVDA/.test(tv) && !/US0/.test(tv) && /178\./.test(tv), tv); await X.shot('board_2x1');
    const dw = await ev(() => { const d = document.querySelector('#xqbGrid [data-xqb-pane="1"] iframe').contentDocument, b = d.createElement('div'); b.className = 'tv-low'; b.style.cssText = 'width:299px;flex:none'; const t = d.querySelector('#tvLow table'); if (!t) return null; b.appendChild(t.cloneNode(true)); d.getElementById('tvRoot').appendChild(b); b.querySelectorAll('.min td:nth-child(5)').forEach((x) => { x.textContent = '7,609,038'; }); b.querySelectorAll('.min td:last-child').forEach((x) => { x.textContent = '120,179,537'; }); const w = [b.querySelectorAll('.min').length, b.scrollWidth]; b.remove(); return w; });
    check('1536 寬的螢幕單張走勢圖（明細只有 299px 寬）：美股上億股的總量不會被切掉', dw && dw[0] > 0 && dw[1] <= 299, dw);
    const want = [['2330', '2330'], ['SOXX', 'IDX_SOXX'], ['TSM', 'IDX_TSM'], ['PJF', 'IDX_PJF'], ['TXF', 'IDX_TXF'], ['TX', 'IDX_TXF'], ['N225', 'IDX_N225'], ['AAPL', 'IDX_US0AAPL'], ['BRK.B', 'IDX_US0BRK0B'], ['TPK', '3673'], ['tpk', '3673'], ['M31', '6643'], ['US:TPK', 'IDX_US0TPK'], ['US:F', 'IDX_US0F']], got = [];
    for (const [t] of want){ await type(0, t); got.push([t, (await panes())[0][0]]); } check('格子打 2330、SOXX、TSM、PJF、TXF、N225 照舊，AAPL、BRK.B、US:F 是美股；TPK、M31 是台股的名稱（要那檔美股打 US:TPK）', eq(got, want), got);
    await X.toast(); await type(0, 'XXXX'); await wait(() => T_toast.some((t) => /找不到/.test(t))); check('格子打不存在的 XXXX：說找不到，格子不動', (await panes())[0][0] === 'IDX_US0F' && (await X.toast()).some((t) => /找不到「XXXX」/.test(t)), await panes());
    // 注音開著（鍵盤送 229）打 BRK.B
    await ev((q) => { const el = document.querySelector(q); el.focus(); el.value = ''; }, inp(0)); for (const c of ['KeyB', 'KeyR', 'KeyK', 'Period', 'KeyB']) await ev(([q, c]) => { const e = new KeyboardEvent('keydown', { key: 'Process', code: c, bubbles: true }); Object.defineProperty(e, 'keyCode', { value: 229 }); document.querySelector(q).dispatchEvent(e); }, [inp(0), c]);
    await X.nap(60); const ime = await ev((q) => document.querySelector(q).value, inp(0)); await page.press(inp(0), 'Enter'); await X.nap(150); check('注音開著也打得出 BRK.B', ime === 'BRK.B' && (await panes())[0][0] === 'IDX_US0BRK0B', ime);
    // 圖裡面的快速查詢
    await type(0, '2330'); await frameOn(X, '#xqbGrid [data-xqb-pane="0"] iframe', '2330');
    // 美股的圖：每一種版本都不去問台股才有的資料，量的單位是股
    await type(0, 'NVDA'); await frameOn(X, '#xqbGrid [data-xqb-pane="0"] iframe', 'IDX_US0NVDA'); const unit = async () => { const o = []; for (const v of ['v1', 'boll', 'ref']){ o.push(await ev((v) => { const w = document.querySelector('#xqbGrid [data-xqb-pane="0"] iframe').contentWindow; w.kitVerSet(v); w.subpApply(w.eval('SUBP_ORDER').slice(0, 8)); return 1; }, v)); await X.nap(250); } for (const k of ['twr', 'tower', 'bm']){ await ev((k) => document.querySelector('#xqbGrid [data-xqb-pane="0"] iframe').contentWindow.subpApply([k]), k); await X.nap(200); const m = await ev(() => (document.querySelector('#xqbGrid [data-xqb-pane="0"] iframe').contentDocument.getElementById('chartModal').innerText.match(/量 [0-9,]+ ?[張股口]/g) || [])); o.push(...m); } return o.filter((x) => x !== 1); };
    const un = await unit(); await type(0, '2330'); await frameOn(X, '#xqbGrid [data-xqb-pane="0"] iframe', '2330'); const ut = await unit();
    check('附圖「寶塔線」上面的量：美股寫「股」，台股照舊寫「張」', un.length > 0 && un.every((t) => /股$/.test(t)) && ut.length > 0 && ut.every((t) => /張$/.test(t)), { un, ut });
    check('換到別的版本：形態、123 法則這些台股才有的，不會拿美股代號去問', !X.leak().length, X.leak()); await ev(() => document.querySelector('#xqbGrid [data-xqb-pane="0"] iframe').contentWindow.kitVerSet('ref'));
    const fr = page.frameLocator('#xqbGrid [data-xqb-pane="0"] iframe'), qs = async (t) => { await ev((t) => { const w = document.querySelector('#xqbGrid [data-xqb-pane="0"] iframe').contentWindow, el = w.document.getElementById('cmQuickSearch'); el.value = t; el.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, t); await X.nap(500); return ev(() => document.querySelector('#xqbGrid [data-xqb-pane="0"] iframe').contentWindow.chartStateForParent().code); };
    void fr; const qg = []; for (const t of ['NVDA', '輝達', 'SOXX', 'TSM', '2603', 'XXXX']) qg.push(await qs(t));
    check('K 線圖上面的快速查詢：NVDA、輝達 → 美股，SOXX、TSM、2603 照舊，XXXX 不動', eq(qg, ['IDX_US0NVDA', 'IDX_US0NVDA', 'IDX_SOXX', 'IDX_TSM', '2603', '2603']), qg);
    await qs('ZZQ'); await wait(() => xqb.panes[0].code === 'IDX_US0ZZQ'); const z = await lab(); check('圖裡自己查表裡沒有的美股：外面格子的標題跟著換、有英文名，右格走勢圖也跟', z[0] === 'Zedcor Quantum ZZQ' && (await panes())[1][0] === 'IDX_US0ZZQ', { z, p: await panes() });
    // 指數／期貨那張清單不會多出美股；左邊清單的搜尋
    const fut = await ev(() => { xqb.list = 'fut'; xqbRenderList(); return [...document.querySelectorAll('#xqbRows [data-xqb-code]')].map((x) => x.dataset.xqbCode); }); check('左邊「指數／期貨」那張清單不會混進美股', fut.includes('IDX_SOXX') && !fut.some((c) => /US0/.test(c)), fut);
    // 打代號再按「＋自選股」
    const add = async (t) => { await page.fill(inp(0), t); await ev(() => document.querySelector('[data-xqb-addwl="0"]').click()); await wait(() => !!document.getElementById('wlPick') || T_toast.length > 0); const r = await ev(() => { const m = document.getElementById('wlPick'); const o = m ? [m.dataset.code, m.querySelector('.wl-pick-h').textContent] : null; if (m) wlPickClose(); return o; }); return r || (await X.toast()); };
    await X.toast(); const a1 = await add('NVDA'), a2 = await add('2603'), a3 = await add('TSM'), a4 = await add('XXXX'); check('格子打代號按「＋自選股」：NVDA、2603、TSM 都跳分組選單，XXXX 說查無', a1[0] === 'IDX_US0NVDA' && /輝達 NVDA/.test(a1[1]) && a2[0] === '2603' && a3[0] === 'IDX_TSM' && /查無/.test(a4[0]), { a1, a2, a3, a4 });
    await type(0, 'NVDA'); await X.nap(200); await X.reload(); await wait(() => xqb && document.getElementById('xqBoard') && !document.getElementById('xqBoard').hidden, null, 6000); const back = await ev(() => { if (!xqb || document.getElementById('xqBoard').hidden) openXqBoard({}); return xqb.panes.slice(0, 2).map((p) => p.code); }); const rf = await frameOn(X, '#xqbGrid [data-xqb-pane="0"] iframe', 'IDX_US0NVDA');
    check('重新整理後：記住的格子還是 NVDA，圖也開得出來', eq(back, ['IDX_US0NVDA', 'IDX_US0NVDA']) && rf && (await lab())[0] === '輝達 NVDA', { back, rf });
    // 關掉版面，首頁搜尋
    await ev(() => { const b = document.querySelector('[data-xqb-close]'); if (b) b.click(); document.getElementById('xqBoard').hidden = true; window.T_open = []; window.openStockChart = (c, n) => T_open.push([c, n]); });
    for (const t of ['NVDA', '特斯拉', '2330', 'SOXX', 'XXXX', 'DOW', 'tpk']){ await ev((t) => { const i = document.getElementById('stockSearchInput'); i.value = t; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, t); await X.nap(350); }
    const hs = await ev(() => T_open.map((x) => x[0])); check('首頁搜尋框：NVDA、特斯拉、2330、SOXX、DOW（道瓊）、tpk（台股）都開對；XXXX 不開', eq(hs, ['IDX_US0NVDA', 'IDX_US0TSLA', '2330', 'IDX_SOXX', 'IDX_DJI', '3673']), hs);
    check('看盤版面：沒有任何一支台股的 API 帶著美股代號', !X.leak().length, X.leak()); check('看盤版面：沒有網頁錯誤', !X.s.errs.length, X.s.errs); await X.ctx.close();
  },
  // ═════ 自選股（看盤版面左上、自選股視窗）、報價多久問一次 ═════
  async w(){
    const X = await open({ wl: ['9101', 'IDX_US0NVDA', 'IDX_SOXX'], more: [{ id: 'g2', name: '只有美股', items: [item('IDX_US0AAPL')] }] }), { page, ev, wait } = X;
    await X.nap(3200); check('自選股有美股、但畫面上沒有在看：不問報價', !X.us().length, X.us());
    await ev(async () => { openXqBoard({}); xqb.layout = '1x1'; xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; xqb.list = 'value'; xqbRenderGrid(); await xqbRenderQuote(); });
    await wait(() => wl.usHL && wl.usHL.IDX_US0NVDA && wl.usHL.IDX_US0NVDA.d, null, 12000); await ev(() => xqbRenderQuote());
    const rows = () => ev(() => Object.fromEntries([...document.querySelectorAll('#xqbQuote .xqb-row[data-xqb-code]')].map((r) => [r.dataset.xqbCode, [...r.children].slice(0, 9).map((x) => x.textContent.trim().replace('📌', ''))]))), R = await rows();
    check('左上自選股：代碼欄寫 NVDA、名稱「輝達」、大戶力「—」、成交、漲跌、漲幅、總量、最高、最低（白天盤的量和高低＝這個交易日的 5 分K）', eq((R.IDX_US0NVDA || []).slice(0, 7), ['NVDA', '輝達', '—', '178.25', '▲2.25', '+1.28', '2,160']) && /^178\./.test(R.IDX_US0NVDA[7]) && /^17[78]\./.test(R.IDX_US0NVDA[8]), R.IDX_US0NVDA);
    check('SOXX、台股那兩列照舊', R.IDX_SOXX[0] === '指數' && R.IDX_SOXX[3] === '141.50' && R['9101'][3] === '45.50', R); check('一次只問正在看的這一組（AAPL 在別組，不問）', X.us().length >= 1 && X.us().every((u) => u === '/api/us-quote?codes=NVDA'), X.us()); await X.shot('board_watch');
    const n0 = X.us().length; await X.ctx.clock.runFor(31000); await X.nap(200); const n1 = X.us().length; X.s.shut = true; await X.ctx.clock.runFor(12000); await X.nap(200); const n2 = X.us().length; await X.ctx.clock.runFor(45000); await X.nap(100); const n3 = X.us().length; await X.ctx.clock.runFor(20000); await X.nap(200); const n4 = X.us().length;
    check('有在交易 10 秒一次；都沒在交易 60 秒一次', n1 - n0 >= 2 && n1 - n0 <= 4 && n2 > n1 && n3 - n2 === 0 && n4 - n3 === 1, { n0, n1, n2, n3, n4 });
    await ev(() => xqbRenderQuote()); const R2 = (await rows()).IDX_US0NVDA; check('收盤後：總量、最高、最低用行情那份的', eq(R2.slice(6), ['21,235萬', '179.25', '175.00']), R2); X.s.shut = false;
    await ev(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); }); const h0 = X.us().length; await X.ctx.clock.runFor(70000); await X.nap(100); const h1 = X.us().length; await ev(() => { delete document.hidden; }); check('分頁隱藏時不問', h1 === h0, { h0, h1 });
    // 打代號加自選股（看盤版面左上）
    await ev(async () => { wl.data.groups = wl.data.groups.slice(0, 1); await xqbRenderQuote(); }); await X.toast();
    await page.fill('#xqbWlAdd', 'AAPL 輝達 2330 TSM PJF 台積電 XXXX ZZQ'); await page.press('#xqbWlAdd', 'Enter'); await wait(() => T_toast.some((t) => /已加入/.test(t))); const wt = await X.toast(), codes = await ev(() => wl.data.groups[0].items.map((x) => x.code));
    check('「打代號加自選股」：AAPL、ZZQ 加進去，輝達已經有了，2330、TSM、PJF 照舊，XXXX 說查無', eq(codes.slice(3).sort(), ['2330', 'IDX_PJF', 'IDX_TSM', 'IDX_US0AAPL', 'IDX_US0ZZQ'].sort()) && wt.some((t) => /查無：XXXX/.test(t) && /已經有：輝達/.test(t)), { codes, wt });
    // 自選股視窗
    await ev(() => { document.getElementById('xqBoard').hidden = true; document.body.classList.remove('xqb-open'); openWatchPanel(); }); await wait(() => !!document.getElementById('wlAddInput')); await ev(() => usTick()); await X.nap(400);
    const tr = () => ev(() => Object.fromEntries([...document.querySelectorAll('#watchBody tr[data-code]')].map((r) => [r.dataset.code, [...r.children].slice(0, 10).map((x) => x.textContent.trim().replace('📌', ''))]))), T = await tr();
    check('自選股視窗：NVDA、輝達、漲幅、漲跌、成交價、量（股）；表裡沒有的用英文名', T.IDX_US0NVDA[0] === 'NVDA' && /^輝達/.test(T.IDX_US0NVDA[1]) && /1\.28%/.test(T.IDX_US0NVDA[6]) && T.IDX_US0NVDA[8] === '178.25' && /股$|^—$/.test(T.IDX_US0NVDA[9]) && T.IDX_US0ZZQ[0] === 'ZZQ' && /Zedcor Quantum/.test(T.IDX_US0ZZQ[1]), T);
    await X.shot('watch_modal'); await page.fill('#wlAddInput', '特斯拉 msft 加權 2603 XXXX ABX'); await page.press('#wlAddInput', 'Enter'); await wait(() => wl.data.groups[0].items.some((x) => x.code === 'IDX_US0ABX') && /找不到/.test(wl.addNote || ''));
    const c2 = await ev(() => [wl.data.groups[0].items.map((x) => x.code).slice(8), wl.addNote, document.getElementById('wlAddInput').value]); check('自選股視窗打代號：特斯拉、msft、加權、2603、ABX 加進去，XXXX 留在格子裡說找不到', eq(c2[0], ['IDX_US0TSLA', 'IDX_US0MSFT', 'IDX_TAIEX', '2603', 'IDX_US0ABX']) && /找不到：XXXX/.test(c2[1]) && c2[2] === 'XXXX', c2);
    // 台股才有的分頁、健診、訊號追蹤
    const tk = await ev(() => ({ ck: wlCheckupCodes(), trk: [...trkAllCodes()] })); check('盤後籌碼、一頁看完、健診只問台股；訊號追蹤不列美股', !tk.ck.some((c) => /^IDX_/.test(c)) && tk.ck.includes('2330') && !tk.trk.some((c) => /US0/.test(c)), tk);
    for (const v of ['chips', 'digest', 'mcl', 'pnl', 'live']){ await ev((v) => { wl.view = v; renderWatch(); }, v); await X.nap(150); }
    // 持股損益：美股填股數、算美元、不扣台股的手續費和稅，合計自己一行；指數、台指期不算（股票期貨照一口幾股算，在 sf_quote_check.js）
    const pn = await ev(() => { const I = wl.data.groups[0].items, at = (c) => I.find((x) => x.code === c), keep = JSON.stringify(I); Object.assign(at('IDX_US0NVDA'), { cost: 150, lots: 10 }); Object.assign(at('2330'), { cost: 1000, lots: 1 }); Object.assign(at('IDX_TAIEX'), { cost: 100, lots: 1 }); wl.view = 'pnl'; renderWatch();
      const row = (c) => [...document.querySelectorAll('#watchBody tr[data-code="' + c + '"] td')].map((x) => x.textContent.trim()), o = { us: row('IDX_US0NVDA'), ix: row('IDX_TAIEX'), pos: wlPosition(at('IDX_US0NVDA'), 178.25, 2), tw: wlPosition(at('2330'), 1100, 5), sum: [...document.querySelectorAll('#watchBody .wl-pnl-sum')].map((x) => x.textContent) };
      wl.data.groups[0].items = JSON.parse(keep); wl.view = 'live'; renderWatch(); return o; });
    check('持股損益：美股 150 買 10 股、現價 178.25 → 賺 282.5 美元（不乘 1000、不扣稅），合計另一行寫美元；台股照舊扣費用；加權不算', pn.pos && Math.abs(pn.pos.pnl - 282.5) < 1e-6 && pn.pos.today === 20 && pn.us[5] === '10 股' && pn.us[7] === '+283' && pn.tw.shares === 1000 && pn.tw.pnl < 100000 && pn.tw.pnl > 90000 && pn.ix[4] === '—' && pn.sum.some((t) => /^美股（美元/.test(t)), pn);
    const only = await ev(() => { const g = wl.data.groups, keep = g[0].items; g[0].items = keep.filter((x) => /US0/.test(x.code)); const o = ['chips', 'digest', 'mcl'].map((v) => { wl.view = v; renderWatch(); return document.getElementById('watchBody').textContent; }); g[0].items = keep; wl.view = 'live'; renderWatch(); return o.map((t) => /台股才有/.test(t) && !/讀取中/.test(t)); }); check('只有美股的分組：那三頁寫「台股才有的資料」，不會一直「讀取中」', eq(only, [true, true, true]), only);
    const mg = await ev(() => { const g = wl.data.groups, keep = g[0].items; const a = mineGroups(); g[0].items = keep.filter((x) => /US0/.test(x.code)); const b = mineGroups(); g[0].items = keep; return [a.flatMap((x) => x.codes), b.length]; }); check('自選觀察股 週分析：只送台股代號；整組都是美股的那組不送（只送那組的話後端回「沒有股票」）', mg[0].includes('2330') && !mg[0].some((c) => /^IDX_/.test(c)) && mg[1] === 0, mg);
    await X.reload(); await ev(() => openWatchPanel()); await X.nap(500); const T2 = await tr(); check('重新整理後：自選股的美股還在、名稱也在（ZZQ 的英文名也記得）', T2.IDX_US0NVDA && T2.IDX_US0NVDA[0] === 'NVDA' && /^輝達/.test(T2.IDX_US0NVDA[1]) && T2.IDX_US0ZZQ && /Zedcor Quantum/.test(T2.IDX_US0ZZQ[1]), T2);
    check('自選股：沒有任何一支台股的 API 帶著美股代號', !X.leak().length, X.leak()); check('自選股：沒有網頁錯誤', !X.s.errs.length, X.s.errs); await X.ctx.close();
  },
  // ═════ 手機 ═════
  async m(){
    const X = await open({ dev: 'iPhone 13', wl: ['9101', 'IDX_US0NVDA'] }), { page, ev, wait } = X; await wait(() => mShell.on && !!document.getElementById('mSearchIn'));
    const res = () => ev(() => [...document.querySelectorAll('#mSearchRes button')].map((b) => [b.dataset.mcode, b.textContent]));
    await page.fill('#mSearchIn', 'nvda'); const r1 = await res(); await page.fill('#mSearchIn', '蘋果'); const r2 = await res(); check('手機首頁搜尋：nvda、蘋果都找得到、標「美股」', eq(r1[0], ['IDX_US0NVDA', '輝達NVDA・美股']) && eq(r2[0], ['IDX_US0AAPL', '蘋果AAPL・美股']), { r1, r2 });
    await page.fill('#mSearchIn', 'N225'); const r3 = await res(); await page.fill('#mSearchIn', 'TSM'); const r4 = await res(); check('N225、TSM 找到原本那兩檔，沒有第二份', r3[0][0] === 'IDX_N225' && r4[0][0] === 'IDX_TSM' && !r4.some((x) => /US0TSM/.test(x[0])), { r3, r4 });
    await page.fill('#mSearchIn', 'zzq'); await wait(() => document.querySelectorAll('#mSearchRes button').length > 0); const r5 = await res(); check('表裡沒有的 zzq：停一下後端查到、補進清單', r5[0] && r5[0][0] === 'IDX_US0ZZQ', r5); await page.fill('#mSearchIn', 'NVDA'); await X.shot('phone_search');
    await page.press('#mSearchIn', 'Enter'); await frameOn(X, '#msFrame', 'IDX_US0NVDA'); await wait(() => /178\.25/.test(document.getElementById('msPx').textContent));
    const s1 = await ev(() => ({ nm: document.getElementById('msName').textContent, px: document.getElementById('msPx').textContent, chg: document.getElementById('msChg').textContent, g: document.getElementById('msGrid').textContent, tf: mShell.stock.tf })); check('按鍵盤的「前往」：開 NVDA 的個股頁，名稱、現價、漲跌都有，沒有買價賣價', s1.nm === '輝達NVDA' && s1.px === '178.25' && /2\.25/.test(s1.chg) && /1\.28%/.test(s1.chg) && !/買價/.test(s1.g), s1); await X.shot('phone_nvda');
    X.s.slow = 350; await ev(() => { window.T_seen = []; window.T_iv = setInterval(() => { const t = mShell.stock && mShell.stock.code === 'IDX_US0BRK0B' ? [document.getElementById('msPx').textContent, (document.getElementById('msGrid').textContent.match(/總量(.*?)開盤/) || [])[1]].join('|') : null; if (t !== null && T_seen[T_seen.length - 1] !== t) T_seen.push(t); }, 15); mOpenStock('IDX_US0BRK0B', '', 'm5'); }); await X.nap(1300); X.s.slow = 0;
    const sn = await ev(() => { clearInterval(window.T_iv); return T_seen; }); check('手機剛打開美股：1.3 秒內就是報價，等的時候寫「—」，不先寫圖上最後一根的價', /^482[.]40[|]/.test(sn[sn.length - 1]) && sn.every((t) => t === '—|—' || /^482[.]40[|]/.test(t)), sn);
    await ev(() => mOpenStock('IDX_US0NVDA', '', 'm5')); await frameOn(X, '#msFrame', 'IDX_US0NVDA');
    await ev(() => mStockTf('mtrend')); const tv = await frameOn(X, '#msFrame', 'IDX_US0NVDA', 'trend'); check('手機個股頁：走勢圖也開得出來', tv, await frame(X, '#msFrame')); await X.shot('phone_trend');
    const ms = async (t) => { await page.fill('#msSearchIn', t); await X.nap(60); await ev(() => msGoFirst()); await X.nap(300); return ev(() => mShell.stock.code); }, g = []; await X.toast(); for (const t of ['2330', 'BRK.B', 'SOXX', 'XXXX', 'AAPL']) g.push(await ms(t)); check('個股頁上方的搜尋：2330、BRK.B、SOXX、AAPL 都開對；XXXX 不動、說找不到', eq(g, ['2330', 'IDX_US0BRK0B', 'IDX_SOXX', 'IDX_SOXX', 'IDX_US0AAPL']) && (await X.toast()).some((t) => /找不到「XXXX」/.test(t)), g);
    await ev(() => { mStockAct('back'); mShell.tab = 'wl'; mRender(); }); await ev(() => usTick()); await X.nap(300); const row = await ev(() => { mRender(); return [...document.querySelectorAll('#mBody .m-row')].map((x) => x.textContent.replace(/\s+/g, ' ')); }); check('手機自選股分頁：輝達、NVDA、現價、漲幅', row.some((t) => /^輝達/.test(t) && /178\.25/.test(t) && /1\.28/.test(t) && /NVDA/.test(t)), row); await X.shot('phone_watch');
    // 320～390 寬：六位數的價格、三個字都長的列不疊到隔壁、不切到右邊；英文公司名照字斷行、最多兩行
    const fit = []; for (const [W, H] of [[320, 568], [360, 640], [390, 664]]){ await page.setViewportSize({ width: W, height: H }); await X.nap(150); fit.push([W, await ev(() => { const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;background:#000'; box.innerHTML = [['IDX_US0BRK0A', '波克夏 A', 879500, -6760, -0.76], ['IDX_US0NVDA', '輝達', 134.85, -11.82, -11.33], ['2330', '台積電', 2150, -25, -1.15], ['IDX_US0ZZQ', 'International Flavors & Fragrances Holdings', 1234.5, 120.5, 10.82]].map((a) => mRowHtml({ code: a[0], name: a[1], price: a[2], chg: a[3], pct: a[4], prev: a[2] - a[3], high: a[2] * 1.02, low: a[2] * 0.98 })).join(''); document.getElementById('mApp').appendChild(box); const bad = [], rw = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
      for (const r of box.querySelectorAll('.m-row')){ let last = -1; for (const c of r.querySelectorAll('.m-r1 > *')){ const q = rw(c), b = c.getBoundingClientRect(); if (q.left < last + 1 || q.right > innerWidth) bad.push([c.textContent.slice(0, 12), Math.round(q.left), Math.round(q.right), Math.round(last)]); last = c.classList.contains('m-nm') ? Math.min(b.right, q.right) : q.right; if (c.classList.contains('m-nm') && b.height > parseFloat(getComputedStyle(c).lineHeight) * 2 + 1) bad.push(['名字超過兩行', b.height]); } } box.remove(); return bad; })]); }
    check('手機自選股 320、360、390 寬：波克夏 A 六位數的價格、很長的英文名，都不疊到隔壁、不切到右邊', fit.every((x) => !x[1].length), fit);
    const w = await ev(() => [document.documentElement.scrollWidth, innerWidth]); check('手機：沒有撐出左右捲軸', w[0] <= w[1], w); check('手機：台股的 API 沒有收到美股代號、沒有網頁錯誤', !X.leak().length && !X.s.errs.length, { leak: X.leak(), errs: X.s.errs }); await X.ctx.close();
    // 沒放在自選股的美股：盤前盤後的總量、開高低每個週期都要一樣（原本拿圖上的：日線的最高 177.76 比成交 178.25 還低）；分頁隱藏不問；360 寬的提示字、自選股視窗的格子
    const Z = await open({ dev: 'iPhone 13', wl: ['9101'] }), zg = {}; await Z.wait(() => mShell.on && !!document.getElementById('mSearchIn')); const h1 = await hint(Z, '#mSearchIn'); await Z.ev(() => mOpenStock('IDX_US0NVDA', '', 'm5'));
    for (const t of ['m5', 'daily', 'week', 'mtrend']){ await Z.ev((t) => mStockTf(t), t); await frameOn(Z, '#msFrame', 'IDX_US0NVDA', t === 'mtrend' ? 'trend' : t); await Z.nap(700); await Z.ev(() => mStockPaintQuote()); zg[t] = await Z.ev(() => document.getElementById('msGrid').textContent); }
    check('手機個股頁（沒放在自選股、白天盤）：總量、開盤、最高、最低每個週期都一樣，就是這個交易日到現在的', Object.values(zg).every((x) => x === zg.m5) && /總量2,160股/.test(zg.m5) && /最高178[.]85最低177[.]95/.test(zg.m5), zg); const h2 = await hint(Z, '#msSearchIn');
    const uq = () => Z.s.q.filter((x) => /us-quote|us-find|idx-bars[/]us0/.test(x)).length, u0 = uq(); await Z.ev(() => mStockTf('daily')); await frameOn(Z, '#msFrame', 'IDX_US0NVDA', 'daily'); for (let i = 0; i < 2; i++){ await Z.ctx.clock.runFor(10000); await Z.nap(40); } await hide(Z, true); await Z.nap(300); const u1 = uq(); for (let i = 0; i < 7; i++){ await Z.ctx.clock.runFor(10000); await Z.nap(40); } const u2 = uq(); await hide(Z, false); check('手機開著 NVDA 的日線：看得到的時候有在更新，分頁隱藏 70 秒報價、K 棒都不問', u1 > u0 && u2 === u1, { u0, u1, u2 });
    await Z.page.setViewportSize({ width: 360, height: 640 }); await Z.nap(300); const h3 = await hint(Z, '#msSearchIn'); await Z.ev(() => mStockAct('back')); const h4 = await hint(Z, '#mSearchIn'); check('手機首頁、個股頁搜尋的提示字有寫美股，390、360 寬都看得完整', [h1, h2, h3, h4].every(hintOk), [h1, h2, h3, h4]);
    await Z.ev(() => openWatchPanel()); await Z.nap(300); const wb = await Z.ev(() => { const a = document.getElementById('wlAddInput').getBoundingClientRect(), b = document.getElementById('wlAddBtn').getBoundingClientRect(); return { w: Math.round(a.width), r: Math.round(b.right), W: innerWidth, row: Math.abs(a.top - b.top) < 6 }; }); await Z.page.tap('#wlAddInput'); await Z.page.keyboard.type('NVDA'); await Z.page.tap('#wlAddBtn'); const wa = await Z.wait(() => wl.data.groups[0].items.some((x) => x.code === 'IDX_US0NVDA'));
    check('手機自選股視窗（360 寬）：打代號的格子夠寬、跟「加入」同一列，點下去打 NVDA 加得進去', wb.w >= 180 && wb.row && wb.r <= wb.W && wa, { wb, wa }); await Z.shot('phone_watch_modal'); check('手機（沒放自選股那一輪）：台股的 API 沒有收到美股代號、沒有網頁錯誤', !Z.leak().length && !Z.s.errs.length, { leak: Z.leak(), errs: Z.s.errs }); await Z.ctx.close();
    // 手機的選股頁
    const Y = await open({ dev: 'iPhone 13', pick: true }); await Y.ev(() => { const b = document.querySelector('[data-phn="find"]') || [...document.querySelectorAll('#spkPage .spk-head button')].find((x) => /🔍/.test(x.textContent)); b.click(); }); await Y.nap(200);
    const q1 = await hint(Y, '#spkQ'); await Y.page.setViewportSize({ width: 360, height: 640 }); await Y.nap(300); const q2 = await hint(Y, '#spkQ'); await Y.page.setViewportSize({ width: 390, height: 664 }); await Y.nap(300); check('手機選股頁「查個股」的提示字有寫美股，390、360 寬都看得完整', hintOk(q1) && hintOk(q2), [q1, q2]);
    await Y.page.fill('#spkQ', 'NVDA'); const yl = await Y.ev(() => [...document.querySelectorAll('#spkQl button')].map((b) => b.textContent)); await Y.shot('phone_pick_find'); await Y.page.press('#spkQ', 'Enter'); const yf = await frameOn(Y, '#msFrame', 'IDX_US0NVDA', 'daily'), ys = await Y.ev(() => mShell.stock && [mShell.stock.code, mShell.stock.tf, document.getElementById('msName').textContent]);
    check('手機選股頁 🔍 查個股：打 NVDA 開個股頁、日線', yl[0] === 'NVDA輝達美股' && yf && eq(ys, ['IDX_US0NVDA', 'daily', '輝達NVDA']), { yl, yf, ys }); check('手機選股頁：台股的 API 沒有收到美股代號、沒有網頁錯誤', !Y.leak().length && !Y.s.errs.length, { leak: Y.leak(), errs: Y.s.errs }); await Y.ctx.close();
  },
  // ═════ iPad ═════
  async i(){
    const X = await open({ dev: 'iPad Pro 11 landscape', pick: true }), { page, ev, wait } = X;
    await page.fill('#spkQ', 'NVDA'); await X.nap(100); await X.shot('ipad_find'); await page.press('#spkQ', 'Enter'); const f = await frameOn(X, '#spkFrame', 'IDX_US0NVDA', 'daily'); await wait(() => /178\.25/.test(document.getElementById('spkStock').textContent)); const h = await ev(() => document.getElementById('spkStock').textContent);
    check('iPad 選股頁：打 NVDA，左邊的圖開日線、標題「輝達 NVDA」和現價', f && /輝達 NVDA/.test(h) && /178\.25/.test(h) && !/主力|外資/.test(h), { f, h }); await X.shot('ipad_pick');
    await page.fill('#spkQ', '2330'); await page.press('#spkQ', 'Enter'); const f2 = await frameOn(X, '#spkFrame', '2330', 'daily'); check('iPad：切回 2330 正常', f2 && /2330 台積電/.test(await ev(() => document.getElementById('spkStock').textContent)), await frame(X, '#spkFrame'));
    const w = await ev(() => [document.documentElement.scrollWidth, innerWidth]); check('iPad：沒有左右捲軸、台股的 API 沒有收到美股代號、沒有網頁錯誤', w[0] <= w[1] && !X.leak().length && !X.s.errs.length, { w, leak: X.leak(), errs: X.s.errs }); await X.ctx.close();
    // 直的 iPad：左邊那塊只有三百多高，打「A」清單比它長，美股又排在最後面 → 每一筆都要看得到、點得到
    const V = await open({ dev: 'iPad (gen 7)', pick: true }), vh = await hint(V, '#spkQ'); await V.page.tap('#spkQ'); await V.page.keyboard.type('A'); await V.nap(900);
    const vl = await V.ev(() => [...document.querySelectorAll('#spkQl button')].map((b) => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + 20, r.top + r.height / 2); return [b.textContent, !!e && b.contains(e)]; })); check('iPad 直的：「查個股」提示字有寫美股、看得完整；打 A 的清單每一筆都看得到、點得到', hintOk(vh) && vl.length >= 5 && /美股/.test(vl[vl.length - 1][0]) && vl.every((x) => x[1]), { vh, vl }); await V.shot('ipad_portrait_list');
    await V.page.locator('#spkQl button').last().tap(); const vc = await V.ev(() => SPK.code); check('iPad 直的：點清單最後一筆開得到那一檔美股', /^IDX_US0/.test(vc) && await frameOn(V, '#spkFrame', vc), vc); await V.ctx.close();
    // iPad 的看盤版面、自選股
    const Y = await open({ dev: 'iPad Pro 11 landscape', wl: ['9101', 'IDX_US0NVDA'] }), inp = '#xqbGrid [data-xqb-input="0"]'; await Y.ev(async () => { openXqBoard({}); xqb.layout = '2x1'; xqb.link21 = undefined; xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; xqbSave(); xqbRenderGrid(); await xqbRenderQuote(); }); await Y.nap(1500);
    await Y.page.fill(inp, 'AAPL'); await Y.page.press(inp, 'Enter'); const a = await frameOn(Y, '#xqbGrid [data-xqb-pane="0"] iframe', 'IDX_US0AAPL'), b = await frameOn(Y, '#xqbGrid [data-xqb-pane="1"] iframe', 'IDX_US0AAPL', 'trend');
    await Y.wait(() => wl.extra && wl.extra.IDX_US0NVDA && wl.extra.IDX_US0AAPL); await Y.ev(() => xqbRenderQuote()); await Y.nap(200); const row = await Y.ev(() => [...document.querySelectorAll('#xqbQuote .xqb-row[data-xqb-code="IDX_US0NVDA"] > *')].slice(0, 4).map((x) => x.textContent.trim().replace('📌', '')));
    check('iPad 看盤版面 2×1：打 AAPL 左格 K 線、右格走勢圖；左上自選股那一列有 NVDA、輝達、178.25', a && b && eq(row, ['NVDA', '輝達', '—', '178.25']), { a, b, row }); await Y.shot('ipad_board');
    check('iPad 看盤版面：台股的 API 沒有收到美股代號、沒有網頁錯誤', !Y.leak().length && !Y.s.errs.length, { leak: Y.leak(), errs: Y.s.errs }); await Y.ctx.close();
  }
};
(async () => {
  html = await renderHome(); browser = await chromium.launch();
  try { for (const k of Object.keys(PARTS)) if (PART.includes(k)) await PARTS[k](); } catch (e){ check('中途出錯：' + String(e && e.stack || e).slice(0, 700), false); }
  await browser.close();
  console.log('\n' + (results.every(Boolean) ? '全部通過' : '有沒過的') + '：' + results.filter(Boolean).length + '／' + results.length);
  process.exit(results.every(Boolean) ? 0 : 1);
})();
