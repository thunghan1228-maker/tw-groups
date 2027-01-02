// 選股頁「大盤產業」第二階段（大盤資訊卡、大盤籌碼、市場寬度、泡泡圖三段切換＋個股排行＋縱軸、4 樓梯、成員表）本機檢查（2026-12-27）。
// 族群表、日期、指數 K 線圖那些在 pick_industry_check.js。
// 不連線上：本機小伺服器開 /pick，全部是假資料（代號 91xx、92xx 是編的）。
// 跑法：node build/assemble.js && node scripts/pick_bubble_check.js      （要有 Playwright＋Chromium；約一分鐘）
//   SHOT=/某個/資料夾 會另外存幾張圖
'use strict';
const http = require('http');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium } = require('playwright');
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
async function open(br, w, h, opt){
  const o = opt || {}, cx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }), page = await cx.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 400)));
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  if (o.init) await cx.addInitScript("try{localStorage.setItem('spkInd', JSON.stringify(" + JSON.stringify(o.init) + "))}catch(_){}");
  await page.clock.install({ time: new Date(o.now || NOW) });
  log = [];
  await page.goto(base + '/pick', { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  await page.waitForFunction(() => { try { return SPK.on && !!document.querySelector('[data-sdx-on]'); } catch (_){ return false; } });
  await page.waitForTimeout(400);
  const K = { cx, page, errors, E: (f, a) => page.evaluate(f, a), click: async (s) => { await page.click(s); await page.waitForTimeout(120); }, shot: async (n) => { if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/' + n + '.png' }); } };
  K.show = async (q) => { await K.E((q) => { const x = document.querySelector(q), s = document.getElementById('sdxSc'); s.scrollTop += x.getBoundingClientRect().top - s.getBoundingClientRect().top - 4; }, q); await page.waitForTimeout(80); };
  K.sel = async (k, v) => { await page.selectOption('[data-sdx-sel="' + k + '"]', v); await page.waitForTimeout(120); };
  K.at = (id) => K.E((id) => { const r = document.getElementById('sdxCanvas').getBoundingClientRect(), b = SDX.bub.find((x) => x.id === id); return b ? [r.left + b.x, r.top + b.y] : null; }, id);
  K.tip = async (id) => { const p = await K.at(id); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(80); return K.E(() => { const t = document.getElementById('sdxTip'), r = t.getBoundingClientRect(), c = document.getElementById('sdxCv').getBoundingClientRect(); return { txt: t.hidden ? '' : t.innerText, in: r.left >= c.left - 1 && r.right <= c.right + 1 && r.top >= c.top - 1 && r.bottom <= c.bottom + 1, hov: SDX.hov }; }); };
  K.ready = () => page.waitForFunction(() => SDX.bub.length > 0 && icp.qAt && BND.now && BMF.data && BCF.data && LMP.data && icp.inst && document.querySelector('#sdxList tr.spk-r'), null, { timeout: 12000 });
  K.code = (want) => page.waitForFunction((c) => { const f = document.getElementById('spkFrame'); return f && f._spkReady && f._spkCode === c; }, want, { timeout: 12000 }).then(() => true, () => false);
  return K;
}
const cells = (K, q) => K.E((q) => [...document.querySelectorAll(q)].map((tr) => [...tr.children].map((x) => x.innerText.replace(/\s+/g, ' ').trim())), q);
const list = (K) => K.E(() => SDX.top.map((r) => r.c));
const desc = (a) => a.every((v, i) => !i || a[i - 1] >= v - 1e-9);

(async () => {
  html = await renderHome();
  await new Promise((r) => server.listen(0, r));
  base = 'http://localhost:' + server.address().port;
  const br = await chromium.launch();

  // ── 0. 細產業指標「市值加權」（一打開就是這個）：比重%、泡泡圖照成交值加權 ──
  let K = await open(br, 1536, 864); await K.click('[data-sdx-on]'); await K.ready(); await K.page.waitForFunction(() => SDX.rows.some((r) => r.share !== null)); await K.show('.sdx-c1');
  const cw = (L, f) => { const w = L.reduce((a, s) => a + val(s), 0); return L.reduce((a, s) => a + val(s) * f(s), 0) / w; }, own = [50, 51, 52, 53].map((i) => S[i]), all0 = S.reduce((a, s) => a + val(s), 0);
  const cp = await K.E(() => { const r = SDX.rows.find((x) => x.nm === '伺服器'), b = SDX.bub.find((x) => x.id === r.key), x = SDX.bub.find((y) => y.id === 'cap:I900010'); return { key: r.key, pct: r.pct, px: r.px, p5: r.pct5, sh: r.share, n: r.n, td: [...document.querySelector('#sdxList tr[data-sdx-key="' + r.key + '"]').children].map((y) => y.innerText.replace(/\s+/g, ' ').trim()), th: document.querySelector('#sdxList thead').innerText, note: document.getElementById('sdxNote').innerText, bx: b.x - x.x, dx: r.px - x.r.px }; });
  check('比重%＝成交值佔全市場（市場寬度那格的成交值）幾 %，排在成交值右邊', cp.key === 'cap:I900013' && Math.abs(cp.sh - 500 / all0 * 100) < 1e-6 && cp.td[7] === (500 / all0 * 100).toFixed(2) && /成交值\(億\)[▼▲]?\s*比重%/.test(cp.th), [cp, all0]);
  check('泡泡橫軸和 5 日漲跌照成交值加權，表上的漲幅照舊是後端市值加權那份', Math.abs(cp.px - cw(own, (s) => s.pct)) < 1e-6 && Math.abs(cp.p5 - cw(own, (s) => s.p5)) < 1e-6 && Math.abs(cp.pct + 3) < 0.01 && cp.td[4] === '-3.00%' && Math.sign(cp.bx) === Math.sign(cp.dx) && /照成交值加權/.test(cp.note), cp);
  const bz = await K.E(() => { const mk = (id, nm, v, x) => ({ id, nm, s: v, x, l: 0, r: SDX.rows[0] }), A = [mk('a', '甲', 400, 1), mk('b', '乙', 100, -1)], q = (D) => { sdxDraw(D); const o = {}; SDX.bub.forEach((b) => { o[b.nm] = b.q; }); return o; }, one = q(A), two = q([mk('z', '股期標的', 90000, 2)].concat(A)); sdxDraw(); return { one, two }; });
  check('「股期標的」是清單不是產業：它的泡泡最大就是最大那一顆的大小，別顆不會被它壓成小點', bz.two['股期標的'] === bz.two['甲'] && bz.two['甲'] === bz.one['甲'] && bz.two['乙'] === bz.one['乙'] && bz.one['乙'] > 8, bz);
  const ct = await K.tip('cap:I900013');
  check('提示框兩個漲跌都寫', ct.txt.includes('今日 -3.00%（照成交值算 ' + (cp.px > 0 ? '+' : '') + cp.px.toFixed(2) + '%）'), ct);
  await K.page.mouse.move(5, 5); await K.show('.sdx-c2'); await K.shot('bub-cap');
  await K.click('[data-sdx-sort="sh"]'); check('比重% 可以排序', await K.E(() => { const a = [...document.querySelectorAll('#sdxList tr.spk-r')].map((x) => Number(x.children[7].textContent)); return a.length === 12 && a.every((v, i) => !i || a[i - 1] >= v); }));
  const cd = await K.E(() => document.getElementById('sdxDay').options[1].value); await K.page.selectOption('#sdxDay', cd); await K.page.waitForTimeout(300);
  check('看前幾天：比重寫 —，泡泡橫軸用那一天的漲幅', await K.E(() => SDX.rows.every((r) => r.share === null && r.px === null)) && !K.errors.length, K.errors);
  await K.cx.close();
  const EQ = { eq: true };   // 下面整段用「XQ 等權」那一種（原本就有的算法）

  // ── 1. 大盤資訊卡 ──
  K = await open(br, 1536, 864, { init: EQ });
  const pre = log.filter((x) => /mini=1/.test(x)).length;
  await K.click('[data-sdx-on]'); await K.ready(); await K.page.waitForFunction(() => SDX_FQ.d && document.querySelectorAll('#sdxIx .sdx-ic').length === 9 && /成交/.test(document.querySelector('[data-id="TAIEX"]').textContent)); await K.page.waitForTimeout(400);
  const card = await K.E(() => { const o = {}; document.querySelectorAll('#sdxIx .sdx-ic').forEach((x) => { o[x.dataset.id] = { t: x.innerText.replace(/\s+/g, ' ').trim(), btn: x.tagName === 'BUTTON', cur: getComputedStyle(x).cursor, cls: x.querySelector('.p').className, cut: x.scrollWidth > x.clientWidth + 1 }; }); return { o, g: [...document.querySelectorAll('#sdxIx .sdx-gt')].map((x) => x.textContent) }; }), O = card.o;
  check('九張卡、三組：大盤、台指期近月、美股', card.g.join() === '大盤,台指期近月（日盤）,美股' && Object.keys(O).join() === 'TAIEX,OTC,TXF,TX,MXF,TMF,DJI,IXIC,SOX', card);
  check('加權：點數、漲跌、%、成交值、日期', O.TAIEX.t === '加權指數 28,123.45 +233.33 +0.84% 成交 4,069 億 12/24 收盤' && /up/.test(O.TAIEX.cls), O.TAIEX);
  check('櫃買沒有成交值的來源就不寫；台指期全盤寫夜盤時間和口數', O.OTC.t === '櫃買指數 268.12 +1.62 +0.61% 12/24 收盤' && O.TXF.t === '台指期全盤 28,301 +121 +0.43% 夜盤 04:59 23,456 口', [O.OTC, O.TXF]);
  check('大台寫基差（同一天的日盤 − 加權）；小台、微台寫口數；跌的是綠色', /基差 \+57 81,234 口/.test(O.TX.t) && /28,177 .*120,345 口/.test(O.MXF.t) && /-12 .*220,123 口/.test(O.TMF.t) && /dn/.test(O.TMF.cls), [O.TX, O.MXF, O.TMF]);
  check('讀不到的那一格寫還沒有報價，不寫假的數字', /費城半導體 — 還沒有報價/.test(O.SOX.t), O.SOX);
  check('小台沒有圖：不是按鈕、游標不變；其他的可以點；字沒有被切', !O.MXF.btn && O.MXF.cur !== 'pointer' && ['TAIEX', 'OTC', 'TXF', 'TX', 'TMF', 'DJI', 'IXIC', 'SOX'].every((k) => O[k].btn && O[k].cur === 'pointer') && Object.values(O).every((x) => !x.cut), O);
  check('大台、小台、微台是跟著首頁那個合併請求回來的，沒打開這一塊之前不多要，也沒有另外的請求', pre === 0 && log.some((x) => x === '/api/live-bundle?mini=1') && !log.some((x) => /sf-quotes.*MXF/.test(x)), log.filter((x) => /bundle|sf-q/.test(x)));
  await K.click('[data-sdx-ix="TAIEX"]');
  check('點「加權指數」：左邊開它的 K 線圖，卡片標起來，上面那一排寫它的點數', await K.code('IDX_TAIEX') && await K.E(() => document.querySelector('.sdx-ic.on').dataset.id === 'TAIEX' && document.querySelectorAll('.sdx-ic.on').length === 1 && /加權指數/.test(document.getElementById('spkStock').innerText) && /28,123\.45/.test(document.getElementById('spkStock').innerText)), await K.E(() => document.getElementById('spkStock').innerText));
  await K.click('[data-sdx-ix="TX"]'); const tx = await K.code('IDX_TXF') && await K.E(() => [...document.querySelectorAll('.sdx-ic.on')].map((x) => x.dataset.id).join());
  await K.click('[data-sdx-ix="DJI"]'); const dj = await K.code('IDX_DJI');
  check('大台開台指期的圖（只標大台那張）、道瓊也開得了', tx === 'TX' && dj, [tx, dj]);
  await K.E(() => document.activeElement && document.activeElement.blur()); await K.page.keyboard.press('ArrowDown');
  check('↓ 換下一張卡（那斯達克）', await K.code('IDX_IXIC'), await K.E(() => SDX.show));

  // ── 2. 大盤籌碼 ──
  const ch0 = await K.E(() => ({ h: document.getElementById('sdxChip').getBoundingClientRect().height, t: document.getElementById('sdxChip').innerText.replace(/\s+/g, ' ') }));
  await K.click('[data-sdx-chip]'); const ch1 = await K.E(() => { const a = [...document.querySelectorAll('.sdx-cg > span:not(.h)')].map((x) => x.innerText.replace(/\s+/g, '').trim()), o = {}; for (let i = 0; i < a.length; i += 3) o[a[i].replace(/[0-9]+\/[0-9]+$/, '')] = a.slice(i, i + 3); return { o, h: document.getElementById('sdxChip').getBoundingClientRect().height, keep: JSON.parse(localStorage.getItem('spkInd')).chip }; });
  check('大盤籌碼平常只有一行，點開是數值和較前日', ch0.h < 48 && /外資 \+88\.8 億/.test(ch0.t) && ch1.h > 120 && ch1.keep === true && ch1.o['外資現貨'].join('|') === '外資現貨|+88.8億|+209.3' && ch1.o['外資台指淨未平倉'].join('|') === '外資台指淨未平倉|-31,234口|-1,234' && ch1.o['小台散戶多空比'].join('|') === '小台散戶多空比|+12.34%|+2.34%' && ch1.o['台指期基差'].join('|') === '台指期基差|+57點|—', [ch0, ch1]);
  check('融資不是同一天的寫上日期；沒有來源的（全市場未平倉）不列', /12\/23/.test(ch1.o['融資餘額'][0]) && Object.keys(ch1.o).length === 10 && !Object.keys(ch1.o).some((x) => /全市場/.test(x)), Object.keys(ch1.o));
  await K.click('[data-sdx-chip]');

  // ── 3. 市場寬度 ──
  const wb = await K.E(() => ({ t: document.getElementById('sdxBr').innerText.replace(/\s+/g, ' '), w: [...document.querySelectorAll('.sdx-bb i')].map((x) => x.getBoundingClientRect().width) })), up = S.filter((s) => s.pct > 0).length, dn = S.filter((s) => s.pct < 0).length, eq = N - up - dn;
  const isUp = (s) => Math.abs(s.px - s.prev * 1.1) < 0.051 && s.pct > 9, isDn = (s) => Math.abs(s.px - s.prev * 0.9) < 0.051 && s.pct < -9;
  check('漲、平、跌、漲跌停、超過 5% 的家數都對（五碼的不算）', new RegExp('上漲 ' + up + ' ?・漲停 ' + S.filter(isUp).length + ' 平 ' + eq + ' 跌停 ' + S.filter(isDn).length + ' ?・下跌 ' + dn + ' ').test(wb.t) && wb.t.includes('漲超過 5% ' + S.filter((s) => s.pct > 5).length + ' 檔') && wb.t.includes('跌超過 5% ' + S.filter((s) => s.pct < -5).length + ' 檔') && /100 檔/.test(wb.t), [wb, up, eq, dn]);
  check('那條色帶照比例', Math.abs(wb.w[0] / wb.w[2] - up / dn) < 0.05, wb.w);

  // ── 4. 族群泡泡：篩選、5 日、提示框、點了不自己捲 ──
  await K.show('.sdx-c1');
  const seg = async () => K.E(() => ({ on: document.querySelector('[data-sdx-seg].on').textContent, tab: document.querySelector('#sdxTabs .on').textContent, n: SDX.bub.length, cnt: document.querySelector('.sdx-b2 .c').textContent, rows: document.querySelectorAll('#sdxList tr.spk-r').length }));
  const g0 = await seg(); await K.click('[data-sdx-seg="c"]'); const g1 = await seg(); await K.click('[data-sdx-seg="g"]'); const g2 = await seg();
  check('族群｜概念股 跟下面的分頁是同一件事，切回來是原本那個分頁', g0.on === '族群' && g0.n === 12 && g0.cnt === '12 個' && g1.on === '概念股' && g1.tab === '概念股' && g1.n === 2 && g2.tab === '細產業指標' && g2.n === 12, [g0, g1, g2]);
  const FL = { st4: [0, 2, 5, 7], st4n: [1, 3, 8, 10], hu: [0, 5, 7, 11], hd: [1, 3, 10], pb: [1, 8], rb: [2, 9], top: GV.map((x, i) => i) }, fr = {};
  for (const k of Object.keys(FL)){ await K.sel('fl', k); fr[k] = await K.E(() => [SDX.bub.map((b) => b.nm).sort().join(), document.querySelector('.sdx-b2 .c').textContent, document.querySelectorAll('#sdxList tr.spk-r').length]); }
  check('七種篩選都對，旁邊寫幾個；下面的表不受影響', Object.keys(FL).every((k) => fr[k][0] === FL[k].map((i) => XN[i]).sort().join() && fr[k][1] === FL[k].length + ' 個' && fr[k][2] === 12), fr);
  await K.sel('fl', 'all');
  const id = (i) => 'xq:I9000' + (10 + i), t0 = await K.tip(id(5)), mem5 = XM[5].map((c) => by[c]);
  check('族群提示框：檔數、今日・5 日、量比・成交、漲跌家數、4 樓梯', /^重電 6 檔\n今日 \+3\.00%・5 日 \+8\.00%\n量比 2\.40・成交 350 億\n/.test(t0.txt) && t0.txt.includes('漲 ' + mem5.filter((s) => s.pct > 0).length + '／跌 ' + mem5.filter((s) => s.pct < 0).length + '（漲停 ' + mem5.filter(isUp).length + '、跌停 ' + mem5.filter(isDn).length + '）') && /族群指數 4 樓梯呈多方$/.test(t0.txt) && t0.in, t0);
  const xy = () => K.E(() => { const o = {}; SDX.bub.forEach((b) => { o[b.nm] = [b.x, b.y, b.q]; }); return o; }), p1 = await xy();
  await K.click('[data-sdx-z="1"]'); const p5 = await xy(), t5 = await K.tip(id(5));
  check('「5 日」：橫軸換成 5 日漲跌、縱軸換成 5 日均量比，提示框也寫', p1['連接器'][0] > p1['散熱模組'][0] && p5['連接器'][0] < p5['散熱模組'][0] && p5['連接器'][1] < p5['散熱模組'][1] && p1['連接器'][1] > p1['散熱模組'][1] && /5 日均 [0-9]+ 億、量比 1\.70/.test(t5.txt), [p1, p5, t5]);
  await K.click('[data-sdx-z="0"]'); await K.page.mouse.move(5, 5);
  const q = await K.at(id(7)), sc0 = await K.E(() => document.getElementById('sdxSc').scrollTop); await K.page.mouse.click(q[0], q[1]); await K.page.waitForTimeout(250);
  const c0 = await K.E(() => ({ sc: document.getElementById('sdxSc').scrollTop, jump: document.getElementById('sdxJump').hidden ? '' : document.getElementById('sdxJump').textContent, sel: document.querySelector('#sdxList tr.on .nm b').textContent, mem: document.getElementById('sdxMemH').innerText.replace(/\s+/g, ' '), show: SDX.show }));
  check('點族群泡泡：選中那一族、開它的指數圖、成員表換掉；畫面不自己捲，右上冒一顆「光通訊 6 檔 ↓」', c0.sc === sc0 && c0.jump === '光通訊 6 檔 ↓' && c0.sel === '光通訊' && /^光通訊 6 檔・依主力由大到小/.test(c0.mem) && await K.code('ICX_xq_I900017'), c0);
  await K.click('#sdxJump'); const memSee = () => K.E(() => { const a = document.getElementById('sdxMem').getBoundingClientRect(), b = document.getElementById('sdxSc').getBoundingClientRect(); return a.top >= b.top - 1 && a.top < b.bottom - 100; });
  check('按那一顆才捲到成員表', await memSee());
  await K.show('.sdx-c2'); await K.click('#sdxList tr[data-sdx-key="' + id(0) + '"]');
  check('點族群表的一列：會捲到看得到成員表', await memSee() && await K.code('ICX_xq_I900010'));
  const st4 = await K.E(() => [...document.querySelectorAll('#sdxList tr.spk-r')].map((tr) => { const x = tr.children[11], d = x.querySelector('.sdx-dot'); return d ? (d.classList.contains('u') ? 1 : -1) : x.textContent.trim(); }));
  check('族群表「4樓梯」：多方紅點、空方綠點、都不是寫 —', st4.join() === GV.map((v) => (v[5] === 4 ? 1 : v[5] === -4 ? -1 : '—')).join(), st4);

  await K.show('.sdx-c1'); await K.tip(id(5));
  const hv = await K.E(() => { const T = document.getElementById('sdxTip'), a = [SDX.hov, T.hidden], v = icp.lv.levels[SDX.hov][3]; icp.lv.levels[SDX.hov][3] = 777; sdxRender(); const t = T.innerText; icp.lv.levels[SDX.hov][3] = v; SDX.fl = 'st4n'; sdxRender(); const b = [SDX.hov, T.hidden]; SDX.fl = 'all'; sdxRender(); return { a, t, b }; });
  check('滑鼠停在泡泡上時資料換了：提示框跟著換數字；那顆不在圖上了就收起來', hv.a[0] === id(5) && !hv.a[1] && /成交 777 億/.test(hv.t) && hv.b[0] === '' && hv.b[1] === true, hv);
  await K.page.mouse.move(5, 5);

  // ── 5. 成員表 ──
  const memCodes = () => K.E(() => [...document.querySelectorAll('#sdxMemL tr.spk-r')].map((x) => x.dataset.sdxStk)), m0 = await memCodes(), hd = (await cells(K, '#sdxMemL thead tr'))[0];
  check('成員表 70 檔全部都在，照主力由大到小，12 欄', m0.length === 70 && [...m0].sort().join() === [...XM[0]].sort().join() && desc(m0.map((c) => by[c].d1)) && hd.length === 12, [m0.length, hd]);
  const GET = { code: (s) => -Number(s.c), px: (s) => s.px, pct: (s) => s.pct, p5: (s) => s.p5, val, vr: (s) => s.vr, mf: (s) => s.d1, sk: (s) => s.st, fi: (s) => s.f, ti: (s) => s.t, bc: (s) => s.c1 }, bad = [];
  for (const k of Object.keys(GET)){
    await K.click('[data-sdx-msort="' + k + '"]'); const a = (await memCodes()).map((c) => GET[k](by[c]));
    await K.click('[data-sdx-msort="' + k + '"]'); const b = (await memCodes()).map((c) => GET[k](by[c]));
    if (!desc(a) || !desc([...b].reverse())) bad.push([k, a.slice(0, 6), b.slice(0, 6)]);
  }
  await K.click('[data-sdx-msort="n"]'); const nn = await K.E(() => [...document.querySelectorAll('#sdxMemL tr.spk-r')].map((x) => Number(x.children[5].textContent))), nw = await K.E(() => SDX.mcodes.map((c) => { const m = spkIn(() => stsCalc('b', spkBuild('b'))).m.get(c); return m ? m[0] : 0; }).slice(0, 5));
  check('每一欄都能排，再點一下反過來', !bad.length, bad);
  check('「策略」是符合幾個日線多方條件，跟「多方統計」的日線一樣', desc(nn) && nn[0] > 0 && nn.slice(0, 5).join() === nw.join(), [nn.slice(0, 8), nw]);
  const lim = await K.E((a) => a.map((c) => { const td = document.querySelector('#sdxMemL tr[data-sdx-stk="' + c + '"]').children[2], i = td.querySelector('i'); return i ? [td.className, getComputedStyle(i).backgroundColor, td.textContent] : [td.className, '', td.textContent]; }), ['9106', '9107', '9108']);
  check('漲停實心紅底、跌停實心綠底，其他的沒有底色', /lm/.test(lim[0][0]) && lim[0][1] === 'rgb(220, 38, 38)' && lim[1][1] === 'rgb(21, 128, 61)' && !lim[2][1] && lim[0][2] === '+10.00%', lim);
  check('新股剛上市沒有漲跌幅限制：漲 60%、跌 40% 不標漲跌停；剛好在那個價的照標', (await K.E(() => [sdxLim(80, 60), sdxLim(30, -40), sdxLim(55, 10), sdxLim(45, -10), sdxLim(9.35, 10), sdxLim(null, 10), sdxLim(50, 4)])).join() === '0,0,1,-1,1,0,0');
  await K.click('[data-sdx-msort="mf"]'); const m1 = await memCodes(), one = (await cells(K, '#sdxMemL tbody tr:first-child'))[0], s0 = by[m1[0]], sg = (v, d) => (v > 0 ? '+' : '') + v.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  check('第一列的數字對', one[0].includes(s0.c) && one[0].includes(s0.n) && one[2] === sg(s0.pct, 2) + '%' && one[3] === sg(s0.p5, 2) + '%' && one[6] === s0.vr.toFixed(2) && one[7] === sg(s0.d1) && one[9] === sg(s0.f) && one[11] === sg(s0.c1), [one, s0]);
  await K.click('#sdxMemL tr[data-sdx-stk="' + m1[2] + '"]'); const k1 = await K.code(m1[2]); await K.E(() => document.activeElement && document.activeElement.blur()); await K.page.keyboard.press('ArrowDown'); const k2 = await K.code(m1[3]);
  check('點股票開它的 K 線圖；↓ 換成員表的下一檔，表格跟著標', k1 && k2 && await K.E(() => document.querySelector('#sdxMemL tr.on').dataset.sdxStk) === m1[3] && await K.E(() => /成員 4／70 檔/.test(document.getElementById('spkStock').innerText)), [k1, k2, await K.E(() => document.getElementById('spkStock').innerText)]);
  await K.page.fill('#spkQ', m1[6]); await K.page.press('#spkQ', 'Enter'); await K.page.waitForTimeout(400);
  check('用「查個股」換股票：成員表標的那一列馬上跟著換', await K.E((c) => { const x = document.querySelector('#sdxMemL tr.on'); return SPK.code === c && !!x && x.dataset.sdxStk === c; }, m1[6]), await K.E(() => [SPK.code, SDX.show]));
  await K.click('#sdxMemH [data-sdx-open]'); check('「看技術圖」回到族群的指數圖', await K.code('ICX_xq_I900010'));
  await K.click('[data-sdx-mem]'); check('✕ 收起來，記住', await K.E(() => document.getElementById('sdxMem').hidden && JSON.parse(localStorage.getItem('spkInd')).mem === false));

  const dy = await K.E(() => document.getElementById('sdxDay').options[1].value); await K.page.focus('#sdxDay'); await K.page.selectOption('#sdxDay', dy); await K.page.waitForTimeout(200);
  const dv = () => K.E(() => { const d = document.getElementById('sdxDay'); return [document.activeElement === d, d.value, d.disabled].join(); }), dv0 = await dv(); await K.click('[data-sdx-seg="s"]'); const dv1 = await dv(); await K.click('[data-sdx-seg="g"]'); const dv2 = await dv(); await K.page.selectOption('#sdxDay', '');
  check('選完日期游標就放開（↑ ↓ 才不會變成換日期）；個股一律是最新的，日期那格也寫最新，回族群再換回來', dv0 === 'false,' + dy + ',false' && dv1 === 'false,,true' && dv2 === 'false,' + dy + ',false', [dy, dv0, dv1, dv2]);
  check('打開時剛好有一個沒帶期貨的請求在路上：等它回來馬上再要一次，不用等下一輪', await K.E(() => { const a = [LIVEB.loading, LIVEB.tried, SDX_FQ.at]; LIVEB.loading = true; SDX_FQ.at = 0; sdxFutAsk(); const ok = LIVEB.tried === 0; [LIVEB.loading, LIVEB.tried, SDX_FQ.at] = a; return ok; }));

  // ── 6. 個股：每一個排行 ──
  await K.click('[data-sdx-seg="s"]'); await K.show('.sdx-c1');
  const d0 = await K.E(() => ({ rk: SDX.rk, ax: SDX.ax, t: document.querySelector('.sdx-b1').innerText, n: SDX.top.length, bub: SDX.bub.length, lab: SDX.lab.length, mem: document.getElementById('sdxMem').hidden, tabs: document.getElementById('sdxTabs').getBoundingClientRect().height }));
  check('內定：排行＝主力買超（量）、縱軸＝收集派發；下面換成那幾檔的表', d0.rk === 'mfv' && d0.ax === 'bc' && d0.n === S.filter((s) => s.d1 > 0).length && d0.bub === d0.n && d0.lab > 0 && d0.lab <= 10 && d0.mem && !d0.tabs, d0);
  const v1 = (s) => s.vol >= 500, RK = { mfv: [(s) => s.d1, 1], mfa: [(s) => s.a1, 1], msv: [(s) => s.d1, -1], msa: [(s) => s.a1, -1], fib: [(s) => s.f, 1], fis: [(s) => s.f, -1], tib: [(s) => s.t, 1], tis: [(s) => s.t, -1], val: [val, 1], vr: [(s) => s.vr, 1, v1], up: [(s) => s.pct, 1, v1], dn: [(s) => s.pct, -1, v1],
    st4: [(s) => s.vr, 1, (s) => s.lamp > 0 && v1(s)], st4n: [(s) => s.vr, 1, (s) => s.lamp < 0 && v1(s)], bcb: [(s) => s.c1, 1], bcs: [(s) => s.c1, -1], str: [(s) => s.st, 1], mp: [(s) => s.d1 / s.vol, 1, v1], tr: [(s) => s.vol / s.sh, 1, v1] }, rb = [], opts = await K.E(() => [...document.querySelectorAll('[data-sdx-sel="rk"] option')].map((x) => x.value));
  for (const k of opts){
    await K.sel('rk', k); const a = await list(K), n = await K.E(() => document.querySelectorAll('#sdxList tr.spk-r').length);
    if (k === 'sb' || k === 'ss'){ const c = await K.E((sd) => SDX.top.map((r) => sdxCnt(sd, r.c)), k === 'sb' ? 'b' : 's'); if (!a.length || a.length > 60 || n !== a.length || !desc(c) || !(c[c.length - 1] > 0)) rb.push([k, a.length, c]); continue; }
    const [f, dir, ok] = RK[k], want = S.filter((s) => f(s) * dir > 0 && (!ok || ok(s))).map((s) => f(s) * dir).sort((x, y) => y - x).slice(0, 60), got = a.map((c) => f(by[c]) * dir);
    if (!a.length || n !== a.length || got.length !== want.length || got.some((v, i) => Math.abs(v - want[i]) > 1e-9)) rb.push([k, got.slice(0, 5), want.slice(0, 5), got.length, want.length]);
  }
  check('21 個排行每個都有東西、順序對、最多 60 檔', opts.length === 21 && !rb.length, [opts.length, rb]);
  await K.sel('rk', 'val'); check('成交值排行剛好 60 檔', (await list(K)).length === 60);
  await K.sel('rk', 'mfv');
  const AX = {}; for (const k of await K.E(() => [...document.querySelectorAll('[data-sdx-sel="ax"] option')].map((x) => x.value))){ await K.sel('ax', k); AX[k] = await K.E(() => ({ y: SDX.bub.slice(0, 12).map((b) => Math.round(b.y)).join(), t: SDX.ticks.map((x) => x.t), pos: Object.fromEntries(SDX.ticks.map((x) => [x.t, x.y])), in: SDX.bub.every((b) => b.y - b.q >= 0 && b.y + b.q <= document.getElementById('sdxCv').clientHeight - 20), th: document.querySelector('#sdxList thead').innerText })); }
  check('七種縱軸都畫得出來，位置都不一樣，泡泡都在圖裡', Object.keys(AX).length === 7 && new Set(Object.values(AX).map((x) => x.y)).size === 7 - 1 + (AX.mf.y !== AX.bc.y ? 1 : 0) && Object.values(AX).every((x) => x.in && x.t.length >= 3), AX);
  const bc = AX.bc.pos, gap = (a, b) => Math.abs(bc[a] - bc[b]);
  check('收集派發是對稱對數：0、±1、±10、±100，每一格一樣高、上下對稱', ['0', '+1', '-1', '+10', '-10', '+100', '-100'].every((k) => bc[k] !== undefined) && Math.abs(gap('+10', '+1') - gap('+100', '+10')) <= 2 && Math.abs(gap('+10', '0') - gap('0', '-10')) <= 2 && gap('+1', '0') < gap('+10', '+1'), bc);
  check('量比是每格差一倍、成交量是 10 倍', AX.vr.t.includes('1x') && /張數/.test(AX.vol.th) && AX.vol.t.some((x) => /1,000/.test(x)), [AX.vr.t, AX.vol.t, AX.vol.th]);
  await K.sel('ax', 'bc');
  const big = await K.E(() => SDX.bub.find((b) => sdxHit(b.x, b.y) === b).id), s1 = by[big], tp = await K.tip(big), h = await K.E(() => SDX.hov);
  check('個股提示框四行：名稱、今日・5 日、收盤・量比・成交、主力・收集派發', h === big && tp.in && tp.txt.startsWith(s1.c + ' ' + s1.n) && tp.txt.includes('今日 ' + sg(s1.pct, 2) + '%・5 日 ' + sg(s1.p5, 2) + '%') && tp.txt.includes('・量比 ' + s1.vr.toFixed(2) + '・成交 ') && tp.txt.includes(s1.vol.toLocaleString('en-US') + ' 張') && tp.txt.includes('主力 ' + sg(s1.d1) + ' 張（約 ') && tp.txt.includes('收集派發 ' + sg(s1.c1) + ' 家') && tp.txt.split('\n').length === 4, tp);
  await K.shot('bub-stk');
  const w1 = await K.at(big); await K.page.mouse.click(w1[0], w1[1]); const o1 = await K.code(big);
  await K.E(() => document.activeElement && document.activeElement.blur()); await K.page.keyboard.press('ArrowDown'); const L = await list(K), nx = L[L.indexOf(big) + 1] || big;
  check('點個股泡泡開那一檔；↓ 換排行的下一檔', o1 && await K.code(nx) && await K.E(() => document.querySelector('#sdxList tr.on').dataset.sdxStk) === nx, [o1, big, nx]);
  await K.click('[data-sdx-z="1"]'); const z5 = await list(K), zt = await K.E(() => document.querySelector('#sdxList thead').innerText);
  check('個股「5 日」：照 5 日合計排，表頭寫 5日', desc(z5.map((c) => by[c].d5)) && z5.every((c) => by[c].d5 > 0) && /5日主力/.test(zt) && /5日收集派發/.test(zt), [z5.slice(0, 5), zt]);
  await K.sel('rk', 'str'); check('沒有 5 日的排行（連買天數）：「5 日」變灰，照今日畫', await K.E(() => document.querySelector('[data-sdx-z="1"]').disabled && document.querySelector('[data-sdx-z].on').textContent === '今日'));
  await K.sel('rk', 'fib'); await K.sel('ax', 'ti');
  const ms = await K.E(() => { let m = 0; for (let i = 0; i < 20; i++){ const t = performance.now(); sdxDraw(); document.getElementById('sdxCanvas').getContext('2d').getImageData(0, 0, 1, 1); m += performance.now() - t; } return m / 20; });
  check('畫一次在 16 毫秒以內（' + ms.toFixed(1) + '）', ms < 16, ms);
  check('整段沒有程式錯誤', !K.errors.length, K.errors);
  const keep = await K.E(() => JSON.parse(localStorage.getItem('spkInd')));
  await K.cx.close();

  // ── 7. 記住設定、三種寬度 ──
  for (const [w, hh] of [[1366, 768], [1536, 864], [1920, 1000]]){
    K = await open(br, w, hh, { init: Object.assign({}, keep, { chip: true, show: '', cid: '' }) }); await K.ready();
    const g = await K.E(() => ({ stk: SDX.stk, rk: SDX.rk, ax: SDX.ax, z: SDX.z, chip: SDX.chip, seg: document.querySelector('[data-sdx-seg].on').textContent }));
    await K.click('[data-sdx-seg="g"]'); await K.click('#sdxList tr.spk-r');
    const f = await K.E(() => { const sc = document.getElementById('sdxSc'), b = sc.getBoundingClientRect(), out = (x) => { const r = x.getBoundingClientRect(); return r.width && (r.right > b.right + 1 || r.left < b.left - 1); }; return { doc: document.documentElement.scrollWidth - innerWidth, body: document.documentElement.scrollHeight - innerHeight, sc: sc.scrollWidth - sc.clientWidth, bad: [...sc.querySelectorAll('button,select,input,.sdx-ic,.sdx-cg > span,.sdx-bn > span')].filter(out).length, cut: [...sc.querySelectorAll('.sdx-ic,.sdx-seg button,.sdx-tabs button,.sdx-cg > span,th')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent), list: document.getElementById('sdxList').scrollWidth - document.getElementById('sdxList').clientWidth, mem: document.getElementById('sdxMemL').scrollWidth - document.getElementById('sdxMemL').clientWidth, rows: document.getElementById('sdxList').clientHeight / document.querySelector('#sdxList tr.spk-r').getBoundingClientRect().height, cv: document.getElementById('sdxCv').clientHeight }; });
    check(w + ' 寬：設定記得，沒有東西超出去、字沒被切，族群表大約看得到 11 列', g.stk && g.rk === 'fib' && g.ax === 'ti' && g.chip && g.seg === '個股' && f.doc <= 0 && f.body <= 0 && f.sc <= 0 && !f.bad && !f.cut.length && f.mem <= 0 && f.rows > 10 && f.rows < 13 && f.cv >= 280 && !K.errors.length, [g, f, K.errors]);
    await K.shot('bub-' + w); await K.cx.close();
  }

  // ── 8. 盤中：5 日用 close4、value4 接上今天 ──
  mode = 'live'; K = await open(br, 1536, 864, { init: EQ, now: TODAY + 'T10:31:20+08:00' }); await K.click('[data-sdx-on]'); await K.ready(); await K.page.waitForFunction(() => SDX.live && TAIEX.fc && SDX_FQ.d && /外資/.test(document.getElementById('sdxChip').innerText)); await K.page.waitForTimeout(200);
  const lv = await K.E(() => { const r = SDX.rows.find((x) => x.nm === '重電'), l = icp.lv.levels[r.key]; return { ok: Math.abs(r.pct5 - (r.v / l[6] - 1) * 100) < 0.02 && Math.abs(r.val5 - (l[8] + r.val) / 5) < 0.02 && Math.abs(r.vr5 - r.val5 / l[4]) < 0.01, r: [r.v, r.pct5, r.val, r.val5, r.vr5], l }; });
  const lc = await K.E(() => ({ tw: document.querySelector('[data-id="TAIEX"]').innerText.replace(/\s+/g, ' '), otc: document.querySelector('[data-id="OTC"]').innerText.replace(/\s+/g, ' '), chip: document.getElementById('sdxChip').innerText.replace(/\s+/g, ' '), p5: sdxS1('9101').p5, pct: sdxS1('9101').pct }));
  check('盤中：加權寫 12/28 10:31（台北時間）、櫃買寫盤中', /12\/28 10:31$/.test(lc.tw) && /12\/28 盤中$/.test(lc.otc), lc);
  check('盤中的大盤籌碼標題寫籌碼那一天（12/24），今天才有的基差、晚一天的融資各自標日期', /^大盤籌碼 12\/24 /.test(lc.chip) && /基差 \+57（12\/28）/.test(lc.chip) && /融資 3,413 億（12\/23）/.test(lc.chip) && !/外資 [^・]*（/.test(lc.chip), lc.chip);
  check('個股的價是今天的、5 日漲跌那份還是昨天的：先寫 —，不把兩天的數字放在同一列', lc.p5 === null && lc.pct === S[0].pct, lc);
  check('盤中的 5 日漲跌＝現在 ÷ 4 天前收盤、5 日均成交值＝（前 4 天＋今天）÷ 5', lv.ok && !K.errors.length, [lv, K.errors]);
  await K.cx.close();

  // ── 8之二. 開盤前（08:40）：報價的日期已經換成今天、漲跌和量都是 0 → 照舊用前一個交易日的 ──
  mode = 'open'; K = await open(br, 1536, 864, { init: EQ, now: TODAY + 'T08:40:20+08:00' }); await K.click('[data-sdx-on]'); await K.page.waitForFunction(() => SDX.bub.length > 0 && icp.qDate && BND.now && BMF.data && LMP.data && otcStrengthLatest); await K.page.waitForTimeout(400); await K.click('#sdxList tr.spk-r');
  const oq = await K.E(() => ({ qd: icp.qDate, otc: document.querySelector('[data-id="OTC"]').innerText.replace(/\s+/g, ' '), st: document.getElementById('sdxSt').innerText, mem: document.getElementById('sdxMemH').innerText.replace(/\s+/g, ' '), pct: ['9101', '9106', '9130'].map((c) => sdxS1(c).pct), val: sdxS1('9101').val })); await K.click('[data-sdx-seg="s"]'); await K.sel('rk', 'val'); const on = (await list(K)).length;
  check('開盤前不會整排變成 0.00%、成交 0 億：照舊是前一個交易日的，日期也寫那一天', oq.qd === TODAY && oq.st === '收盤 12/24' && /盤後 12\/24/.test(oq.mem) && oq.pct.join() === ['9101', '9106', '9130'].map((c) => by[c].pct).join() && Math.abs(oq.val - val(by['9101'])) < 0.01 && on === 60, [oq, on]);
  check('開盤前的櫃買寫 12/24 收盤，不是今天盤中', /12\/24 收盤$/.test(oq.otc) && !K.errors.length, [oq.otc, K.errors]);
  await K.cx.close();

  // ── 9. 後端還沒有 stairs…、chg5 ──
  mode = 'old'; K = await open(br, 1536, 864, { init: { on: true, eq: true, tab: 'xq', z: true, fl: 'st4' } }); await K.page.waitForFunction(() => SDX.rows.length === 12 && BND.now && BMF.data && icp.qAt); await K.page.waitForTimeout(400);
  const o0 = await K.E(() => ({ z: document.querySelector('[data-sdx-z="1"]').disabled, w: document.getElementById('sdxWait').innerText, st: [...document.querySelectorAll('#sdxList tr.spk-r')].map((x) => x.children[11].textContent.trim()).join('') }));
  await K.sel('fl', 'all'); await K.show('.sdx-c1'); const o2 = await K.E(() => SDX.bub.length), o3 = await K.tip(id(5)); await K.click('[data-sdx-seg="s"]'); const o4 = await K.E(() => [document.querySelector('[data-sdx-z="1"]').disabled, SDX.top.length, SDX.bub.length, document.querySelector('#sdxList tr.spk-r').children[4].textContent]);
  check('後端還沒更新：「5 日」變灰、4樓梯寫 —、篩選寫資料準備中，今日的照樣畫', o0.z && /4 樓梯的資料準備中/.test(o0.w) && /^—{12}$/.test(o0.st) && o2 === 12 && /今日 \+3\.00%・5 日 —/.test(o3.txt) && !/樓梯/.test(o3.txt) && o4[0] && o4[1] > 20 && o4[2] === o4[1] && o4[3] === '—' && !K.errors.length, [o0, o2, o3, o4, K.errors]);
  await K.cx.close();

  await br.close(); server.close();
  const no = results.filter((x) => !x).length;
  console.log('\n共 ' + results.length + ' 項，' + (no ? no + ' 項沒過' : '全部通過'));
  process.exit(no ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
