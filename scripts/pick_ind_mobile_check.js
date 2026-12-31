require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
// 選股頁「大盤產業」在手機、iPad 的樣子和手勢（2026-12-31 使用者要選股頁也能在手機、iPad 用）。規則、數字那些在 pick_bubble_check.js、pick_industry_check.js。
// 不連線上：本機小伺服器開 /pick，全部是假資料（代號 91xx、92xx 是編的，跟 pick_bubble_check.js 同一份）。
// 跑法：node build/assemble.js && node scripts/pick_ind_mobile_check.js      （要有 Playwright＋Chromium；約一分鐘）
//   SHOT=/某個/資料夾 會另外存幾張圖
'use strict';
const http = require('http');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const results = [];
function check(name, ok, detail){
  results.push(!!ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 900)));
}
const DATE = '2026-12-24', TODAY = '2026-12-28', NOW = '2026-12-27T20:00:00+08:00', r2 = (x) => Math.round(x * 100) / 100;
const back = (n) => { const o = [], d = new Date(DATE + 'T00:00:00Z'); while (o.length < n){ const w = d.getUTCDay(); if (w && w !== 6) o.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1); } return o; };
// ── 假的股票 100 檔（9101～9200）＋一檔五碼的（不算在市場寬度裡）──
const N = 100, S = [];
for (let i = 0; i < N; i++){
  const prev = 40 + (i % 20) * 2; let pct = r2(Math.sin(i * 1.7) * 6), px = r2(prev * (1 + pct / 100));
  if (i === 5){ px = r2(prev * 1.1); } if (i === 6){ px = r2(prev * 0.9); } if (i === 7){ px = prev; }   // 漲停、跌停、平盤各一檔（昨收 50、52、54）
  px = Math.round(px * 20) / 20; pct = r2((px / prev - 1) * 100);
  const vol = 300 + ((i * 137) % 97) * 100, v5 = vol * 5 + ((i * 53) % 31) * 300 - 4000, v20 = 20 * (800 + ((i * 71) % 41) * 60), d1 = Math.round(Math.sin(i * 2.3) * 900), d5 = Math.round(Math.cos(i * 1.1) * 4000);
  S.push({ c: String(9101 + i), n: '測試' + '甲乙丙丁戊己庚辛壬癸'[i % 10] + i, prev, px, pct, vol, v5: Math.max(vol, v5), v20, vr: r2(vol / (v20 / 20)), d1, d5, a1: Math.round(d1 * px / 10), a5: Math.round(d5 * px / 10), st: (i % 9) - 4, sh: 20000 + i * 500,
    f: Math.round(Math.cos(i * 0.7) * 700), t: i % 3 ? Math.round(Math.sin(i * 0.9) * 150) : 0, f5: Math.round(Math.sin(i * 0.4) * 2500), t5: Math.round(Math.cos(i * 0.5) * 600), c1: Math.round(Math.sin(i * 0.8) * 300), c5: Math.round(Math.cos(i * 1.3) * 1100), p5: r2(Math.cos(i * 0.6) * 12), lamp: i % 7 === 1 ? 1 : i % 7 === 2 ? -1 : 0 });
}
const by = {}; S.forEach((s) => { by[s.c] = s; });
const val = (s) => s.px * s.vol / 1e5, codes = (a, b) => S.slice(a, b).map((s) => s.c), sum = (L, f) => L.reduce((a, c) => a + f(by[c]), 0);
const BF = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'mur', 'src', 'brk', 'oc', 'vol1', 'chg1', 'chg5'];
const band = (o5) => ({ status: 'ok', date: DATE, prevDate: '2026-12-23', live: false, session: false, asOf: null, fields: o5 ? BF.slice(0, 20) : BF, rows: S.map((s) => [s.c, s.n, s.px, s.pct, s.vol, s.v20 / 20, s.vr, 1, 1, 0.1, 10, 1, 0, 1, 1, 'k', null, 0.1, 1000, 0.5].concat(o5 ? [] : [s.p5])).concat([['91011', '測試特別股', 50, 9.9, 9000, 900, 9, 1, 1, 0.1, 10, 1, 0, 1, 1, 'k', null, 0.1, 1000, 0.5].concat(o5 ? [] : [1])]) });
const LAMP = { status: 'ok', date: DATE, count: N, total: N, complete: true, final: true, windows: [13, 21, 34, 55], fields: ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], rows: S.map((s) => [s.c, s.n, s.px, s.pct, s.v20 / 20, 0, 0, 0, [0, 0, 0, 0, 0], s.lamp > 0 ? [3, 4, 5, 6] : s.lamp < 0 ? [-3, -4, -5, -6] : [3, -4, 5, 6], s.vol]) };
const BMAIN = { status: 'ok', date: DATE, updated: DATE + 'T21:00:00+08:00', days: 45, cols: ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'], rows: Object.fromEntries(S.map((s) => [s.c, [s.n, s.st, s.d1, s.d5, 1, 1, s.a1, s.a5, 1, s.vol, s.v5, s.v5 * 2, s.v20, s.v20 / 20, s.sh, s.px, s.pct]])) };
const BCNT = { status: 'ok', date: DATE, updated: DATE + ' 21:43', count: N, late: 0, tries: 1, cols: ['streak', 'c1', 'c5', 'c10', 'c20'], rows: Object.fromEntries(S.map((s) => [s.c, [1, s.c1, s.c5, 0, 0]])) };
const RANK = { status: 'ok', date: DATE, markets: ['OTC', 'TSE'], streakDays: 30, rows: S.map((s) => ({ code: s.c, name: s.n, mkt: 'TSE', f: s.f, t: s.t, r: -s.f, fs: 1, ts: 0, rs: 0, f5: s.f5, t5: s.t5, c: s.px, p: s.pct, v: s.vol, g: '' })), dates: [{ date: DATE, markets: ['OTC', 'TSE'] }] };
// ── 族群：XQ 12 個（第一個 70 檔，看會不會漏列）、2 個產業、2 個概念股 ──
const XN = ['大族群', '散熱模組', '連接器', '伺服器', '機器人', '重電', '軍工', '光通訊', '被動元件', '面板', '銅箔基板', '網通設備'], XM = XN.map((n, i) => (i ? codes(i * 6, i * 6 + 6) : codes(0, 70)));
const XQ = { source: '測試', updated: '2026-12-05', indices: XN.map((n, i) => ({ name: n + '指標', code: 'I9000' + (10 + i), members: XM[i].map((c) => ({ code: c, name: by[c].n })), ref: { date: '2026-12-04', close: 5000 + i, prev: 4990 } })) };
XQ.indices[3].own = [50, 51, 52, 53].map((i) => ({ code: S[i].c, name: S[i].n }));   // 市值加權那一種：伺服器用自己整理的四檔
const CHAIN = { source: '測試', updated: '2026-12-03', names: Object.fromEntries(S.map((s) => [s.c, s.n])), industries: [{ id: 'T000', name: '測試半導體', nodes: [{ id: 'T100', name: '測試設計', pos: '上游', codes: codes(0, 8) }, { id: 'T200', name: '測試封裝', pos: '下游', codes: codes(8, 14) }] }, { id: 'U000', name: '測試通信', nodes: [{ id: 'U100', name: '測試交換器', pos: '上游', codes: codes(14, 22) }] }] };
const EXTRA = [{ key: 'grp:AB12CD01', name: '概念甲', codes: codes(3, 9) }, { key: 'grp:AB12CD02', name: '概念乙', codes: codes(30, 36) }];
// [漲跌%, 5 日漲跌%, 量比, 5 日量比, 成交值(億), stairs]
const GV = [[2, 5, 1.6, 1.2, 900, 4], [-1, 3, 1.8, 0.9, 700, -4], [1.5, -2, 0.8, 1.4, 600, 4], [-3, -6, 2, 1.1, 500, -4], [0.5, 1, 1, 1, 400, 0], [3, 8, 2.4, 1.7, 350, 4], [-0.5, -1, 0.6, 0.8, 300, 2], [4, 2, 1.5, 1, 250, 4], [-2, 4, 1.2, 1.3, 200, -4], [1, -3, 0.9, 0.7, 150, 0], [-1.5, -4, 1.7, 1.6, 100, -4], [2.5, 6, 3, 2, 50, 1]];
const lvOf = (v) => { const c = 1000, close = r2(c * (1 + v[0] / 100)), v20 = r2(v[4] / v[2]), c5 = r2(close / (1 + v[1] / 100)); return [DATE, close, c, v[4], v20, v[5], r2(c5 * 1.01), c5, r2(v20 * v[3] * 4), r2(v20 * v[3] * 5)]; };
const LV = {}; XQ.indices.forEach((it, k) => { LV['xq:' + it.code] = lvOf(GV[k]); LV['cap:' + it.code] = lvOf(GV[k]); }); ['ind:T000', 'ind:U000', 'node:T100', 'node:T200', 'node:U100', EXTRA[0].key, EXTRA[1].key].forEach((k, i) => { LV[k] = lvOf(GV[i + 2]); });
const BARS = () => back(200).reverse().map((t, i) => { const c = r2(100 + 10 * Math.sin(i / 9)), o = r2(c - Math.cos(i)); return { ts: t + 'T00:00:00+08:00', open: o, high: Math.max(o, c) + 1, low: Math.min(o, c) - 1, close: c, volume: 5000 + i, value: 100, members: 4 }; });
// ── 大盤 ──
const fq = (px, chg, vol, date, time) => ({ price: px, ref: px - chg, change: chg, pct: r2(chg / (px - chg) * 100), volume: vol, date: date.replace(/-/g, ''), time });
// 加權的時間是世界標準時間那種寫法（跟 /api/taiex-live 真的格式一樣）；櫃買沒開盤時 tradeDate＝資料那天、heldFrom＝今天
const tw = (day, iso) => ({ status: 'ok', date: day, price: 28123.45, prevClose: 27890.12, pct: 0.84, time: iso });
const bundle = (mini) => ({ status: 'ok', world: { status: 'ok', items: { dji: { price: 48123.45, change: 210.3, pct: 0.44, time: 1798146000, live: false, day: DATE }, ixic: { price: 22987.1, change: -55.2, pct: -0.24, time: 1798146000, live: false, day: DATE }, sox: { error: 'x' } } }, fut: { status: 'ok', items: {} },
  taiex: mode === 'live' ? tw(TODAY, TODAY + 'T02:31:00.000Z') : tw(DATE, DATE + 'T05:30:00.000Z'), txf: Object.assign({ status: 'ok', session: 'night' }, fq(28301, 121, 23456, '2026-12-25', '04:59')), ...(mini ? { mini: { status: 'ok', quotes: { TXF: { day: mode === 'live' ? fq(28180, 260, 81234, TODAY, '10:31') : fq(28180, 260, 81234, DATE, '13:45'), night: null }, MXF: { day: fq(28177, 255, 120345, DATE, '13:45'), night: null }, TMF: { day: fq(28182, -12, 220123, DATE, '13:45'), night: null } } } } : {}) });
const FU = { status: 'ok', series: back(70).reverse().map((d, i) => ({ d, t: 27000 + i * 10, o: 27000, m: 3300 + i, mo: 900, to: 1, th: 1, tl: 1, tv: 4000 + i })) };
const FC = { status: 'ok', asOf: DATE, prevDate: '2026-12-23', cards: { margin: { value: 3412.55, date: '2026-12-23', d1: 12.3, d5: 1, d20: 2 }, txForeign: { value: -31234, prev: -30000, chg: -1234 }, txTrust: { value: 20111, prev: 19000, chg: 1111 }, callForeign: { value: -5123, prev: -4000, chg: -1123 }, putForeign: { value: 3210, prev: 4000, chg: -790 }, mtxRatio: { value: 12.34, prev: 10, chg: 2.34 }, spot: {} }, series: [{ d: '2026-12-23', sf: -120.5, st: 10.1, sd: -20.2 }, { d: DATE, sf: 88.8, st: 22.4, sd: -5.6 }] };
const OTC = () => ({ status: 'ok', ready: true, price: 268.12, prevClose: 266.5, changePct: 0.61, ...(mode === 'live' ? { tradeDate: TODAY } : { tradeDate: DATE, heldFrom: mode === 'open' ? TODAY : '2026-12-27' }), label: '強多', aboveMa20: true, aboveRefLow: true, ma20: 266, refLow: 265, updatedAt: DATE + 'T13:30:00+08:00' });

let html = '', base = '', log = [], mode = 'new';   // new＝後端更新好了、old＝還沒有 stairs…和 chg5、live＝盤中、open＝開盤前（報價的日期已經換成今天，漲跌和量都還是 0）
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost'), J = (x, c) => { res.writeHead(c || 200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); }, p = u.pathname, day = u.searchParams.get('date') || u.searchParams.get('day');
  log.push(p + u.search);
  if (p === '/' || p === '/pick'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); return res.end(html); }
  if (p === '/ic-chain.json') return J(CHAIN);
  if (p === '/xq-ic.json') return J(XQ);
  if (p === '/api/ic-index') return J(day ? { status: 'empty', date: day, levels: {} } : { status: 'ok', date: DATE, building: false, levels: mode === 'old' ? Object.fromEntries(Object.entries(LV).map(([k, v]) => [k, v.slice(0, 5)])) : LV, extra: EXTRA, dates: back(5) });
  if (p === '/api/ic-index-bars') return J({ status: 'ok', key: u.searchParams.get('key'), bars: BARS(), members: [] });
  if (p === '/api/ic-quotes'){ const o = {}; (u.searchParams.get('codes') || '').split(',').forEach((c) => { const s = by[c]; if (s) o[c] = mode === 'open' ? { price: s.px, changePercent: 0, volume: 0, prevClose: s.px } : { price: s.px, changePercent: s.pct, volume: s.vol, open: s.px, high: s.px, low: s.px, prevClose: s.prev }; }); return J({ status: 'ok', quotes: o, quoteDate: mode === 'live' || mode === 'open' ? TODAY : DATE, quoteTime: mode === 'live' ? '10:31:05' : mode === 'open' ? '08:40:00' : '13:30:00' }); }
  if (p === '/api/turnover-watch') return J({ date: DATE, rows: (u.searchParams.get('codes') || '').split(',').filter((c) => by[c]).map((c) => ({ code: c, name: by[c].n, sharesLots: by[c].sh, price: by[c].px, chg: by[c].pct, volume: by[c].vol })) });
  if (p === '/api/band-board') return J(day ? { status: 'none' } : band(mode === 'old'));
  if (p === '/api/lamp4') return J(day ? { status: 'none' } : LAMP);
  if (p === '/api/broker-main') return J(day ? { status: 'none' } : BMAIN);
  if (p === '/api/broker-count') return J(day ? { status: 'none' } : BCNT);
  if (p === '/api/inst-rank') return J(day && day !== DATE ? { status: 'none' } : RANK);
  if (p === '/api/stock-models') return J({ status: 'ok', asOf: DATE, date: DATE, models: [], coverage: { instLast: DATE } });
  if (p === '/api/live-bundle') return J(bundle(u.searchParams.get('mini') === '1'));
  if (p === '/api/fund-umbrella') return J(FU);
  if (p === '/api/futures-chips') return J(FC);
  if (p === '/api/otc-strength') return J(OTC());
  if (p.startsWith('/api/bars1d/') || /idx-bars|bars/.test(p)) return J({ status: 'ok', bars: BARS() });
  if (p === '/api/pick-conds') return J({ status: 'none' });   // 後端還沒有技術條件那一份：策略數照其他條件算（讀不到的時候會寫「—」，在 pick_ind_strat_check.js 看）
  if (p.startsWith('/api/')) return J({});
  res.writeHead(404); res.end('');
});
async function open(br, dv, opt){
  const o = opt || {}, D = typeof dv === 'string' ? devices[dv] : dv, cx = await br.newContext(Object.assign({}, D, { deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' })), page = await cx.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 400)));
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await cx.addInitScript("try{localStorage.setItem('guideSeen','1');if(!localStorage.getItem('spkInd'))localStorage.setItem('spkInd', JSON.stringify(" + JSON.stringify(o.init || { on: true, eq: true, tab: 'xq' }) + "))}catch(_){}");
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(base + '/pick', { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  const K = { cx, page, errors, E: (f, a) => page.evaluate(f, a), wait: (n) => page.waitForTimeout(n), shot: async (n) => { if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/' + n + '.png' }); } };
  K.tap = async (s) => { await page.locator(s).first().tap(); await page.waitForTimeout(200); };
  K.xy = async (x, y) => { await page.touchscreen.tap(x, y); await page.waitForTimeout(250); };
  K.show = async (q) => { await K.E((q) => { const x = document.querySelector(q), s = document.getElementById('sdxSc'); s.scrollTop += x.getBoundingClientRect().top - s.getBoundingClientRect().top - 4; }, q); await page.waitForTimeout(120); };
  K.at = (id, dx, dy) => K.E(([id, dx, dy]) => { const r = document.getElementById('sdxCanvas').getBoundingClientRect(), b = SDX.bub.find((x) => x.id === id); return b ? [r.left + b.x + (dx || 0), r.top + b.y + (dy || 0)] : null; }, [id, dx, dy]);
  K.bub = async (id) => { const p = await K.at(id); await K.xy(p[0], p[1]); };
  // 資訊框：字、在不在圖裡、在不在看得到的那一段、有沒有蓋住點的那一顆
  K.tip = () => K.E(() => { const t = document.getElementById('sdxTip'); if (t.hidden) return null; const r = t.getBoundingClientRect(), c = document.getElementById('sdxCv').getBoundingClientRect(), s = document.getElementById('sdxSc').getBoundingClientRect(), b = SDX.bub.find((x) => x.id === SDX.hov), x = c.left + b.x, y = c.top + b.y;
    return { txt: t.innerText, hov: SDX.hov, in: r.left >= c.left - 1 && r.right <= c.right + 1 && r.top >= c.top - 1 && r.bottom <= c.bottom + 1, see: r.top >= s.top - 1 && r.bottom <= Math.min(s.bottom, innerHeight) + 1, cover: x > r.left && x < r.right && y > r.top && y < r.bottom, btn: [...t.querySelectorAll('.tb button')].map((q) => q.textContent), bh: Math.min(...[...t.querySelectorAll('button')].map((q) => q.getBoundingClientRect().height)) }; });
  K.ms = () => K.E(() => { const m = document.getElementById('mStock'), on = !!mShell.stock && !!m && !m.hidden && m.getClientRects().length > 0; return on ? { code: mShell.stock.code, name: mShell.stock.name, n: (mShell.list || []).length } : null; });
  await page.waitForFunction(() => { try { return SPK.on && SDX.on && SDX.bub.length > 0 && icp.qAt && BND.now && BMF.data && BCF.data && LMP.data && icp.inst && document.querySelector('#sdxList tr.spk-r') && document.querySelector('#sdxChip button'); } catch (_){ return false; } }, null, { timeout: 15000 });
  await page.waitForTimeout(500);
  return K;
}
// 整頁不能左右捲；左右捲的那幾塊以外，東西不能超出畫面；按得到的至少 36 高；表格一列至少 44 高、字 15；輸入框、下拉 16
const look = (K) => K.E(() => {
  const w = innerWidth, pane = document.getElementById('sdxPane'), vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden', cut = (e) => { for (let p = e.parentElement; p && p !== pane; p = p.parentElement){ if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)) return true; } return false; };
  const all = [...pane.querySelectorAll('*')].filter(vis), nm = (e) => (e.className && e.className.baseVal === undefined ? e.className : e.tagName) + '|' + e.textContent.trim().slice(0, 16);
  return { sw: document.documentElement.scrollWidth <= w && document.body.scrollWidth <= w, out: all.filter((e) => { const r = e.getBoundingClientRect(); return (r.right > w + 1 || r.left < -1) && !cut(e); }).slice(0, 4).map(nm),
    low: all.filter((e) => e.matches('button,select,input') && e.getBoundingClientRect().height < 35.5).slice(0, 4).map((e) => nm(e) + '|' + Math.round(e.getBoundingClientRect().height)),
    row: all.filter((e) => e.matches('tr.spk-r') && e.getBoundingClientRect().height < 43.5).length, td: all.filter((e) => e.matches('tr.spk-r td') && parseFloat(getComputedStyle(e).fontSize) < 15).length, inp: all.filter((e) => e.matches('select,input') && parseFloat(getComputedStyle(e).fontSize) < 16).length };
});
const good = (r) => r.sw && !r.out.length && !r.low.length && !r.row && !r.td && !r.inp;

(async () => {
  html = await renderHome();
  await new Promise((r) => server.listen(0, r));
  base = 'http://localhost:' + server.address().port;
  const br = await chromium.launch(), id = (i) => 'xq:I9000' + (10 + i);

  // ── 1. 手機直著拿 ──
  let K = await open(br, 'iPhone 13');
  let r = await look(K); await K.shot('ind-ph-1');
  check('手機：不左右跑、按鈕夠高、表格字 15 列高 44、輸入框 16', good(r), r);
  r = await K.E(() => { const x = document.getElementById('sdxIx'), c = [...x.querySelectorAll('.sdx-ic')].map((e) => Math.round(e.getBoundingClientRect().top)), y0 = document.getElementById('sdxSc').scrollLeft; x.scrollLeft = 300; return { one: new Set(c).size === 1, n: c.length, sl: x.scrollLeft, page: document.getElementById('sdxSc').scrollLeft === y0 && scrollX === 0, ob: getComputedStyle(x).overscrollBehaviorX, g: [...x.querySelectorAll('.sdx-gt')].every((e) => e.scrollHeight <= e.clientHeight + 1) }; });
  check('大盤那幾張卡排一列、自己左右滑，整頁不跟著動', r.one && r.n === 9 && r.sl > 200 && r.page && r.ob === 'contain' && r.g, r);
  if (!(await K.E(() => document.querySelectorAll('.sdx-cg > span').length))) await K.tap('#sdxChip button');
  await K.page.waitForFunction(() => document.querySelectorAll('.sdx-cg > span[title]').length >= 8, null, { timeout: 8000 }).catch(() => {});
  await K.tap('.sdx-cg > span[title]'); r = await K.E(() => { const w = document.querySelector('.sdx-cg .w'), t = document.querySelector('.sdx-cg > span[title]'); return { w: w && w.textContent, t: t && t.title }; });
  check('大盤籌碼點一列：下面寫這個數字是什麼（電腦是滑鼠停上去看）', !!r.w && r.w === r.t, r);
  await K.E(() => sdxRender()); check('資料更新重畫，說明不會自己收起來', await K.E(() => !!document.querySelector('.sdx-cg .w')));
  await K.tap('.sdx-cg > span[title]'); r = await K.E(() => document.querySelector('.sdx-cg').innerText.slice(0, 200)); check('再點一下收起來', await K.E(() => !document.querySelector('.sdx-cg .w')), r);

  // ── 2. 手機的泡泡圖 ──
  await K.show('.sdx-c1');
  r = await K.E(() => { const c = document.getElementById('sdxCv').getBoundingClientRect(), v = document.getElementById('sdxCanvas'); return { w: c.width, h: c.height, cw: v.getBoundingClientRect().width, iw: innerWidth }; });
  check('泡泡圖佔滿寬度', r.w > r.iw - 40 && r.cw >= r.w - 1 && r.h >= 300, r);
  const far = await K.E(() => { let o = null; SDX.bub.forEach((b) => { const d = Math.min(...SDX.bub.filter((x) => x !== b).map((x) => Math.hypot(x.x - b.x, x.y - b.y) - x.q)); if (!o || d - b.q > o.d) o = { id: b.id, d: d - b.q, q: Math.max(b.q, 12), x: b.x, y: b.y, w: document.getElementById('sdxCv').clientWidth }; }); return o; });
  const off = far.q + 9, p0 = await K.at(far.id, far.x > far.w / 2 ? -off : off, 0); await K.xy(p0[0], p0[1]); r = await K.tip(); await K.shot('ind-ph-tip');
  check('點在泡泡旁邊一點點也算點到', !!r && r.hov === far.id, [r, far]);
  check('資訊框：不超出圖、不蓋住那一顆、按鈕夠大、有「看成員」「看 K 線」', !!r && r.in && r.see && !r.cover && r.btn.join() === '看成員 ↓,看 K 線 ›' && r.bh >= 36 && /今日/.test(r.txt) && /成交/.test(r.txt), r);
  check('手機點泡泡不會自己開個股頁，成員表換好了', !(await K.ms()) && await K.E((k) => SDX.key === k && SDX.mcodes.length > 0, far.id));
  await K.tap('[data-sdx-tx]'); check('✕ 收起來', !(await K.tip()));
  await K.bub(far.id); r = await K.tip(); await K.bub(far.id); check('同一顆再點一下也收起來', !!r && !(await K.tip()));
  const two = await K.E(() => { const g = [SDX.bub[0], SDX.bub[1]]; g[1].x = g[0].x + 3; g[1].y = g[0].y + 3; SDX.lab = []; const c = document.getElementById('sdxCanvas').getBoundingClientRect(), L = sdxTapL(g[0].x, g[0].y); return { n: L.length, a: L[0].id, b: L[1] && L[1].id, x: c.left + g[0].x, y: c.top + g[0].y }; });
  r = await K.E(() => { const g = SDX.bub[0], s = []; const pick = sdxPick; window.sdxPick = () => {}; sdxTap(g.x, g.y); s.push(SDX.hov, SDX.tp.n, SDX.tp.i, document.getElementById('sdxTip').innerText); return s; });
  const r2b = await K.E(() => { const T = SDX.tp, a = SDX.hov, g0 = SDX.bub.find((x) => x.id === a), o = SDX.bub.find((x) => x !== g0); o.x = T.x + 2; o.y = T.y + 2; g0.x = T.x; g0.y = T.y; sdxTap(T.x + 1, T.y); return [a, SDX.hov, SDX.tp && SDX.tp.i]; });
  check('疊在一起的：同一個地方再點一下換下一顆，框裡寫疊了幾個', two.n >= 2 && r[1] >= 2 && r[2] === 1 && /疊了 \d+ 個/.test(r[3]) && r2b[0] !== r2b[1], [two, r, r2b]);
  await K.cx.close();

  // ── 3. 手機：放大、縮放、上一頁 ──
  K = await open(br, 'iPhone 13'); await K.show('.sdx-c1'); const y0 = await K.E(() => document.getElementById('sdxSc').scrollTop);
  await K.tap('.sdx-bb1'); r = await K.E(() => { const c = document.getElementById('sdxCv').getBoundingClientRect(), v = (q) => { const e = document.querySelector(q); return !!e && e.getClientRects().length > 0; }; return { big: SDX.big, h: c.height, b: c.bottom, ih: innerHeight, w: c.width, iw: innerWidth, hd: v('.spk-head'), ix: v('#sdxIx'), ls: v('#sdxList'), zc: v('#sdxZc'), sw: document.documentElement.scrollWidth }; }); await K.shot('ind-ph-big');
  check('⛶ 放大：只剩泡泡圖，佔滿整個手機畫面，多出 ＋ － 整張', r.big && !r.hd && !r.ix && !r.ls && r.zc && r.w >= r.iw - 12 && r.h > r.ih * 0.75 && r.b <= r.ih + 1 && r.sw <= r.iw, r);
  const span = () => K.E(() => { const x = SDX.bub.map((b) => b.x); return Math.max(...x) - Math.min(...x); });
  const s0 = await span(), cdp = await K.cx.newCDPSession(K.page), cen = await K.E(() => { const c = document.getElementById('sdxCanvas').getBoundingClientRect(); return [c.left + c.width / 2, c.top + c.height / 2]; });
  const T2 = (d) => [{ x: cen[0] - d, y: cen[1], id: 1 }, { x: cen[0] + d, y: cen[1], id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: T2(40) }); for (const d of [55, 70, 85, 100]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: T2(d) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await K.wait(200);
  r = await K.E(() => SDX.zm); const s1 = await span();
  check('兩隻手指撐開＝放大（泡泡之間拉開）', !!r && r.k > 1.8 && r.k < 3.2 && s1 > s0 * 1.5, [r, s0, s1]);
  const cx0 = r.cx; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cen[0], y: cen[1], id: 1 }] }); for (const d of [20, 40, 60]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cen[0] + d, y: cen[1], id: 1 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await K.wait(200);
  r = await K.E(() => SDX.zm); check('放大以後一隻手指拖著看', !!r && r.cx < cx0 - 0.02, [r, cx0]);
  await K.tap('[data-sdx-zm="1"]'); check('「整張」回到原來的樣子', await K.E(() => SDX.zm === null) && Math.abs((await span()) - s0) < 1);
  await K.tap('[data-sdx-zm="1.6"]'); check('「＋」放大', await K.E(() => SDX.zm && SDX.zm.k > 1.5)); await K.tap('[data-sdx-zm="1"]');
  await K.bub(id(5)); if (!(await K.tip())) await K.bub(id(5)); r = await K.tip(); await K.tap('[data-sdx-tk]'); await K.wait(700); let m = await K.ms();
  check('放大的圖點泡泡 →「看 K 線」：開那一族指數的個股頁', !!r && r.in && !!m && /^ICX_/i.test(m.code) && /指數$/.test(m.name) && m.n > 5, [r, m]);
  await K.page.goBack(); await K.wait(500); check('按上一頁：個股頁收起來，泡泡圖還是放大的', !(await K.ms()) && await K.E(() => SDX.big));
  await K.page.goBack(); await K.wait(400); r = await K.E(() => [SDX.big, SPK.on, SDX.on, document.getElementById('sdxSc').scrollTop]);
  check('再按上一頁：還原，還在大盤產業，捲到的位置沒跑掉', !r[0] && r[1] && r[2] && Math.abs(r[3] - y0) < 3, [r, y0]);
  await K.tap('.sdx-bb1'); await K.tap('.sdx-bb1'); check('「✕ 還原」也可以', await K.E(() => !SDX.big && !document.getElementById('spkPage').classList.contains('sdx-big')) && !K.errors.length, K.errors);

  // ── 4. 手機：表格、成員表、個股頁 ──
  await K.show('#sdxTbC'); r = await K.E(() => { const L = document.getElementById('sdxList'), td = L.querySelector('tr.spk-r td.nm'), a = td.getBoundingClientRect().left; L.scrollLeft = 200; const o = { sl: L.scrollLeft, d: Math.abs(td.getBoundingClientRect().left - a), page: scrollX === 0, ob: getComputedStyle(L).overscrollBehaviorX }; L.scrollLeft = 0; return o; });
  check('族群表左右滑，名稱那一欄不動', r.sl > 50 && r.d < 12 && r.page, r);
  await K.tap('#sdxList tr[data-sdx-key="' + id(1) + '"] td.nm'); await K.wait(400); r = await look(K); await K.shot('ind-ph-mem');
  check('點族群那一列：下面換成它的成員，不開個股頁，畫面不左右跑', !(await K.ms()) && await K.E((k) => SDX.key === k && document.querySelectorAll('#sdxMemL tr.spk-r').length === 6, id(1)) && good(r), r);
  r = await K.E(() => { const h = [...document.querySelectorAll('#sdxMemL thead th')], b = document.querySelector('#sdxMemL tr.spk-r'), i = h.findIndex((x) => x.dataset.sdxMsort === 'mf'); return { h: h.map((x) => x.textContent.replace(/[▲▼]/g, '')).join(), r: h[i].getBoundingClientRect().right <= innerWidth, ok: b.children[i].textContent === sdxNum(sdxS1(SDX.mcodes[0]).d1, '張').replace(/<[^>]+>/g, '') }; });
  check('手機成員表：主力搬到漲跌後面（照它排的，不用滑就看得到），數字沒有對錯欄', /^股票,收盤,漲跌%,主力,連買,5日%/.test(r.h) && r.r && r.ok, r);
  await K.tap('#sdxMemH [data-sdx-open]'); await K.page.waitForFunction(() => { const f = document.getElementById('msFrame'); try { return f.contentWindow.chartStateForParent().close > 0; } catch (_){ return false; } }, null, { timeout: 10000 }).catch(() => {}); await K.wait(1600); m = await K.ms();
  r = await K.E(() => { const c = document.getElementById('msFrame').contentWindow.chartStateForParent(); return { tf: c.tf, code: c.code, px: document.getElementById('mStock').innerText.replace(/,/g, '').includes(c.close.toFixed(2)) }; });
  check('成員表「看 K 線」：開這一族的指數日線，價位有出來', !!m && m.code.toUpperCase() === 'ICX_' + id(1).replace(/:/g, '_').toUpperCase() && r.tf === 'daily' && r.px, [m, r]);
  await K.page.goBack(); await K.wait(400);
  const mem = await K.E(() => SDX.mcodes.slice()); await K.tap('#sdxMemL tr.spk-r:nth-child(2) td'); await K.wait(500); m = await K.ms();
  check('點成員：開那一檔的個股頁，名單＝這一族', !!m && m.code === mem[1] && m.n === mem.length, [m, mem]);
  await K.E(() => mOpenStock(mShell.list[2].code, mShell.list[2].name)); await K.wait(700); await K.page.goBack(); await K.wait(400);
  check('個股頁換到下一檔再回來：成員表標的是剛看的那一檔', await K.E((c) => { const t = document.querySelector('#sdxMemL tr.spk-r.on'); return !!t && t.innerText.includes(c); }, mem[2]));
  await K.tap('[data-sdx-up]'); await K.wait(300); check('「↑ 回上面的表」', await K.E(() => { const a = document.getElementById('sdxTbC').getBoundingClientRect(), b = document.getElementById('sdxSc').getBoundingClientRect(); return Math.abs(a.top - b.top) < 60; }));
  await K.E(() => { document.getElementById('sdxSc').scrollTop = 0; }); await K.tap('[data-sdx-ix="TAIEX"]'); await K.wait(500); m = await K.ms(); check('點加權那張卡：開大盤的個股頁', !!m && await K.E(() => isIdxCode(mShell.stock.code)), m); await K.page.goBack(); await K.wait(400);
  await K.tap('[data-sdx-seg="s"]'); await K.wait(300); r = await look(K); check('手機看個股排行：不左右跑、按鈕夠高', good(r), r);
  await K.show('.sdx-c1'); const sk = await K.E(() => SDX.bub[0].id); await K.bub(sk); r = await K.tip(); check('點個股泡泡：先出數字，按「看 K 線」才開個股頁', !!r && !(await K.ms()) && r.btn.join() === '看 K 線 ›' && r.in && /主力/.test(r.txt), r);
  const hv = await K.E(() => SDX.hov); await K.tap('[data-sdx-tk]'); await K.wait(500); m = await K.ms(); check('按了就開那一檔，上一檔、下一檔照排行', !!m && m.code === hv && m.n > 5, [m, hv]); await K.page.goBack(); await K.wait(400);
  for (const t of ['ind', 'node', 'grp']){ await K.E(() => { document.querySelector('[data-sdx-seg="g"]').click(); }); await K.E((t) => { document.querySelector('[data-sdx-tab="' + t + '"]').click(); }, t); await K.wait(250); r = await look(K); check('手機分頁 ' + t + '：不左右跑', good(r) && await K.E(() => document.querySelectorAll('#sdxList tr.spk-r').length > 0), r); }
  await K.tap('[data-sdx-off]'); await K.wait(300); check('「‹ 回選股」：回到條件和名單', await K.E(() => !SDX.on && SPK.on && !document.getElementById('spkPage').classList.contains('spk-ind') && document.getElementById('spkConds').getClientRects().length > 0) && !K.errors.length, K.errors);
  await K.cx.close();

  // ── 5. 別的手機寬度 ──
  for (const w of [320, 344, 360, 375, 384, 393, 430]){
    K = await open(br, Object.assign({}, devices['iPhone 13'], { viewport: { width: w, height: 640 }, screen: { width: w, height: 820 } }));
    const a = await look(K), bn = await K.E(() => new Set([...document.querySelectorAll('#sdxBh button,#sdxBh select')].filter((e) => e.getClientRects().length).map((e) => { const q = e.getBoundingClientRect(); return Math.round((q.top + q.height / 2) / 12); })).size); await K.show('.sdx-c1'); await K.bub(id(0)); const t = await K.tip(); await K.tap('[data-sdx-tx]'); await K.tap('.sdx-seg [data-sdx-seg="s"]'); const c = await look(K);
    check('手機寬 ' + w + '：族群、個股都不左右跑，泡泡圖上面剛好兩列，資訊框在圖裡', bn === 2 && good(a) && good(c) && !!t && t.in && !K.errors.length, [bn, a, c, t, K.errors]);
    if (w <= 360){ if (!(await K.E(() => document.querySelectorAll('.sdx-cg > span').length))) await K.tap('#sdxChip button'); await K.wait(250); const cg = await K.E(() => ({ n: document.querySelectorAll('.sdx-cg > span').length, bad: [...document.querySelectorAll('.sdx-cg > span')].filter((e) => e.offsetWidth && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent), ax: [...document.querySelectorAll('[data-sdx-sel="ax"] option')].filter((e) => /（/.test(e.textContent)).length })); check('手機寬 ' + w + '：大盤籌碼的名稱和數字不疊在一起；縱軸下拉用短的名字', cg.n > 8 && !cg.bad.length && !cg.ax, cg); }
    await K.cx.close();
  }

  // ── 6. 手機橫著拿 ──
  K = await open(br, 'iPhone 13 landscape'); r = await look(K); await K.show('.sdx-c1');
  const bh = await K.E(() => { const L = [...document.querySelectorAll('#sdxBh button,#sdxBh select')].filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2)); return Math.max(...L) - Math.min(...L); });
  await K.bub(id(0)); const tl = await K.tip(); await K.shot('ind-phL-tip');
  check('橫著：泡泡圖上面併成一列、不左右跑', good(r) && bh < 8, [r, bh]); check('橫著：資訊框整個看得到（連按鈕）', !!tl && tl.see && tl.bh >= 36, tl);
  await K.tap('[data-sdx-tx]'); await K.tap('.sdx-bb1'); r = await K.E(() => { const c = document.getElementById('sdxCv').getBoundingClientRect(); return [c.width, c.height, c.bottom, innerWidth, innerHeight]; }); { const z = await K.E(() => { const c = document.getElementById('sdxCv').getBoundingClientRect(), b = [...document.querySelectorAll('.sdx-zc button')].map((e) => e.getBoundingClientRect()); return { n: b.length, top: Math.round(Math.min(...b.map((q) => q.top)) - c.top), row: Math.round(Math.max(...b.map((q) => q.top)) - Math.min(...b.map((q) => q.top))), h: c.height }; }); check('橫著放大：放大縮小那三顆排成一橫列，不佔掉右邊整排', z.n === 3 && z.row < 3 && z.top > z.h * 0.5, z); }
  check('橫著放大：佔滿', r[0] >= r[3] - 12 && r[1] > r[4] * 0.7 && r[2] <= r[4] + 1 && !K.errors.length, [r, K.errors]);
  await K.cx.close();

  // ── 7. iPad 橫、直：左邊（上面）那張圖跟著換，不開個股頁 ──
  for (const [n, dv] of [['iPad 橫', 'iPad Pro 11 landscape'], ['iPad 直', 'iPad Pro 11']]){
    K = await open(br, dv); r = await look(K); await K.shot(dv.includes('land') ? 'ind-ipL' : 'ind-ipP'); check(n + '：不左右跑、按鈕夠高、字夠大', good(r), r);
    await K.show('.sdx-c1'); await K.bub(id(5)); r = await K.tip(); check(n + '點泡泡：出資訊框，旁邊的圖換成那一族的指數', !!r && r.in && r.see && r.btn.join() === '看成員 ↓' && !(await K.ms()) && await K.E(() => SDX.show === icxCodeOf(SDX.key) && SDX.key === SDX.hov), r);
    await K.tap('[data-sdx-tm]'); await K.wait(400); check(n + '「看成員」：捲到成員表', await K.E(() => { const a = document.getElementById('sdxMem') || document.getElementById('sdxMemL'), b = a.getBoundingClientRect(), s = document.getElementById('sdxSc').getBoundingClientRect(); return b.top < s.bottom - 80; }));
    const c1 = await K.E(() => SDX.mcodes[1]); await K.tap('#sdxMemL tr.spk-r:nth-child(2) td'); await K.wait(300); check(n + '點成員：旁邊的圖換成那一檔', !(await K.ms()) && await K.E((c) => SPK.code === c && !SDX.show, c1));
    await K.show('.sdx-c1'); await K.tap('.sdx-bb1'); r = await K.E(() => { const c = document.getElementById('sdxCv').getBoundingClientRect(); return [c.width, c.height, innerWidth, innerHeight, document.getElementById('spkFrame').getClientRects().length]; }); await K.shot(dv.includes('land') ? 'ind-ipL-big' : 'ind-ipP-big');
    check(n + '放大：泡泡圖佔滿整頁', r[0] >= r[2] - 24 && r[1] > r[3] * 0.7, r); await K.tap('.sdx-bb1'); check(n + '還原以後圖還在', await K.E(() => !SDX.big && document.getElementById('spkFrame').getClientRects().length > 0) && !K.errors.length, K.errors);
    await K.cx.close();
  }

  // ── 8. 電腦：多出來的東西一樣都看不到，泡泡照舊用滑鼠 ──
  K = await open(br, { viewport: { width: 1536, height: 864 } });
  r = await K.E(() => ({ see: ['.sdx-off', '.sdx-bb1', '#sdxZc', '.sdx-br1', '[data-sdx-up]', '.sdx-tip .tb', '.sdx-tip .tx'].filter((q) => [...document.querySelectorAll('#spkPage ' + q)].some((e) => e.getClientRects().length)), cls: document.getElementById('spkPage').className, col: document.querySelectorAll('#sdxList thead th').length }));
  check('電腦：沒有手機、iPad 那些按鈕，class 也沒有', !r.see.length && !/spk-(tch|ph|pt|land)|sdx-big/.test(r.cls) && r.col === 14, r);
  const pp = await K.at(id(5)); await K.page.mouse.move(pp[0], pp[1]); await K.wait(150); r = await K.E(() => { const t = document.getElementById('sdxTip'); return { h: t.hidden, b: t.querySelectorAll('button').length, t: t.innerText }; }); check('電腦：滑鼠停上去出數字，框裡沒有按鈕', !r.h && !r.b && /今日/.test(r.t) && !K.errors.length, [r, K.errors]);
  await K.cx.close();

  await br.close(); server.close();
  const no = results.filter((x) => !x).length;
  console.log('\n共 ' + results.length + ' 項，' + (no ? no + ' 項沒過' : '全部通過'));
  process.exit(no ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
