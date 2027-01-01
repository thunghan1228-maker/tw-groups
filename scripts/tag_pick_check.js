// 點 K 線圖標題列的狀態標（黃布林、雙助漲、多方樓梯、2／4、天燈、爆量…）→ 選股頁右邊列出那一條全市場符合的股票（2027-01-01 使用者要的，空方一樣）
// 檢查：每一種標、正負、幾盞幾根，都換成對的那一條條件，名單跟後端那一份一樣；日、週、月、分K；範圍清掉、量門檻照舊；圖留在原本那一檔；藍框；
//   「↩ 回到剛剛的名單」整份還原（條件、範圍、分頁、統計、前一天、大盤產業、捲到哪裡）、連點兩個標、重新整理後還在、換成別的條件就不再出現；
//   看盤版面、單獨開的圖用網址開選股頁；多方統計不算那兩種只有點標才用的條件；iPad、手機。
// 所有 /api/** 都是假的（代號 91xx）。跑法：node build/assemble.js && node scripts/tag_pick_check.js    （PART=a,b,c,d；SHOTS=/資料夾）
'use strict';
require('./lib/net_guard');
const fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', PREV = '2026-12-16', SHOTS = process.env.SHOTS || '', PART = (process.env.PART || 'a,b,c,d').split(','), results = [];
const check = (name, ok, d) => { results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || d === undefined ? '' : '\n        → ' + JSON.stringify(d).slice(0, 1100))); }, eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const CODES = Array.from({ length: 120 }, (_, i) => String(9101 + i)).filter((c) => c !== '9136' && c !== '9105' && c !== '9110' && c !== '9103' && c !== '9188');
// 哪一個標（正、負）→ 條件名稱、後端的 key、在哪一頁。這張表是另外寫的，不是從網頁抄的
const MAP = [['ybl', 1, '指標・目前黃布林', 'yb_on_u', 'ind'], ['tri', 1, '指標・三布林開花', 'bl3_open_u', 'ind'], ['fox', 1, '指標・目前九尾狐', 'fox_u', 'ind'], ['fox', -1, '指標・目前空方九尾狐', 'fox_d', 'ind'], ['glue', 1, '均線・二線貼合', 'cloud2_glue_u', 'ma'], ['glue', -1, '均線・空方二線貼合', 'cloud2_glue_d', 'ma'],
  ['dual', 1, '均線・雙助漲', 'dual_on_u', 'ma'], ['dual', -1, '均線・雙助跌', 'dual_on_d', 'ma'], ['zone', 1, '量價・四樓梯皆多方', 'lamp_stair_u', 'pv'], ['zone', -1, '量價・四樓梯皆空方', 'lamp_stair_d', 'pv'], ['gate', 1, '指標・目前大龍門', 'gate_on_u', 'ind'], ['gate', -1, '指標・目前空方大龍門', 'gate_on_d', 'ind'],
  ['boom', 1, '', 'v_boom_u', 'pv'], ['boom', -1, '', 'v_boom_d', 'pv'], ['boom2', 1, '', 'v_boom2_u', 'pv'], ['boom2', -1, '', 'v_boom2_d', 'pv'], ['flip', 1, '', 'v_flip_u', 'pv'], ['flip', -1, '', 'v_flip_d', 'pv'],
  ['cnt', 1, '', 'lamp_1_u', 'pv'], ['cnt', 2, '', 'lamp_2_u', 'pv'], ['cnt', 3, '', 'lamp_3_u', 'pv'], ['cnt', 4, '', 'lamp4_u', 'pv'], ['cnt', -1, '', 'lamp_1_d', 'pv'], ['cnt', -3, '', 'lamp_3_d', 'pv'], ['cnt', -4, '', 'lamp4_d', 'pv'],
  ['run', 2, '指標・連2根以上天燈', 'lamp_run2_u', 'ind'], ['run', 3, '指標・連3根以上天燈', 'lamp_run3_u', 'ind'], ['run', -2, '指標・連2根以上地燈', 'lamp_run2_d', 'ind'], ['run', -3, '指標・連3根以上地燈', 'lamp_run3_d', 'ind'], ['run', 4, '指標・連4根天燈（淡紫）', 'purple_u', 'ind'], ['run', 9, '指標・連4根天燈（淡紫）', 'purple_u', 'ind'], ['run', -6, '指標・連4根地燈（淡紫）', 'purple_d', 'ind'],
  ['q4', 1, '均線・乖離均線4取1', 'quad1_u', 'ma'], ['q4', 2, '均線・乖離均線4取2', 'quad2_u', 'ma'], ['q4', 3, '均線・乖離均線4取3', 'quad3_u', 'ma'], ['q4', 4, '均線・乖離均線4取4', 'quad4_u', 'ma'], ['q4', -1, '均線・空方乖離均線4取1', 'quad1_d', 'ma'], ['q4', -2, '均線・空方乖離均線4取2', 'quad2_d', 'ma']];
const KEYS = [...new Set(MAP.map((x) => x[3].slice(0, -2)))].concat(['ma_order', 'fi_3', 'ti_3', 'kd_x', 'quad1', 'quad2', 'quad3', 'quad4']);
const LAMP_F = ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], BAND_F = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'], BM_COLS = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'];
function world(date, salt){
  seed = salt; const nm = (c) => '測試' + c, bm = {}, lamp = [], band = [], cs = {}, bc = {};
  CODES.forEach((c, i) => { const s = rnd() < 0.5 ? 1 : -1, d1 = s * ri(1, 900), px = ri(20, 400), v = i % 6 === 4 ? 300 : ri(600, 9000);
    bm[c] = [nm(c), s * ri(1, 12), d1, d1 * 3, d1 * 5, d1 * 9, d1 * px / 10, d1 * px, d1 * px * 2, v, v * 5, v * 10, v * 20, v, ri(3e4, 9e5), px, ri(-90, 90) / 10]; lamp.push([c, nm(c), px, 1, 800, s * ri(0, 4), 0, 0, [0, 0, 0, 0, 0], [s, s, s, s], v]); band.push([c, nm(c), px, ri(-90, 90) / 10, v, v, 1, ri(-120, 120) / 10, 0, 0.5, 20, 1, 0, 5, 1, v, 1]);
    cs[c] = { name: nm(c), group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: 0, trust: 0, dealer: 0, total: 0, retail: 0 }, close: px, prevClose: px - 1, changePct: 1, volume: v, foreign: ri(-900, 900), trust: ri(-300, 300), dealer: 0, total: 0, retail: 0, mf: { net: 1, pct: 1 } }; bc[c] = [1, 1, 1, 1, 1]; });
  const pc = (tf) => { seed = salt * 13 + tf.charCodeAt(0); const conds = {}, quad = { bits: ['黃布林', '九尾狐', '二線貼合', '均線雙助漲'], u: [], d: [] };
    KEYS.forEach((k) => ['_u', '_d'].forEach((e) => { if (/^quad/.test(k)) return; conds[k + e] = CODES.map((c, i) => i).filter(() => rnd() < 0.3); }));
    ['u', 'd'].forEach((e) => { CODES.forEach((c, i) => { const m = rnd() < 0.55 ? ri(1, 15) : 0; if (m) quad[e].push([i, m]); }); [2, 3, 4].forEach((n) => { conds['quad' + n + '_' + e] = quad[e].filter((x) => x[1].toString(2).split('1').length - 1 >= n).map((x) => x[0]); }); });
    return { status: 'ok', v: 1, date, tf, complete: true, sig: 'x', asOf: { price: date, inst: date, margin: date, lend: date, holder: date, hedge: date }, codes: CODES, conds, none: {}, quad }; };
  return { date, vol: new Map(lamp.map((r) => [r[0], r[10]])), bm: { status: 'ok', date, updated: date + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: BM_COLS, rows: bm }, lamp: { status: 'ok', date, complete: true, windows: [13, 21, 34, 55], fields: LAMP_F, rows: lamp }, band: { status: 'ok', date, live: false, session: false, asOf: null, fields: BAND_F, rows: band },
    chips: { status: 'ok', date, dates: [DATE, PREV], institutionalDates: [DATE, PREV], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: cs }, bc: { status: 'ok', date, late: 0, cols: ['streak', 'c1', 'c5', 'c10', 'c20'], rows: bc }, pc: { d: pc('d'), w: pc('w'), m: pc('m') } };
}
const W0 = world(DATE, 41), W1 = world(PREV, 42);
const want = (tf, key, gate) => { const C = W0.pc[tf], e = key.slice(-1), idx = /^quad1_/.test(key) ? C.quad[e].map((x) => x[0]) : C.conds[key]; return idx.map((i) => CODES[i]).filter((c) => W0.vol.get(c) >= (gate === undefined ? 500 : gate)).sort(); };
// 每一檔的日線：91 開頭單數往上走、雙數往下走，中間抖一抖（圖上的標才會亮）
function bars(code){ const up = Number(code) % 2, n = 365, out = []; let d = new Date(DATE + 'T00:00:00Z'), days = []; while (days.length < n){ if (d.getUTCDay() % 6) days.unshift(d.toISOString().slice(0, 10)); d = new Date(d.getTime() - 864e5); }
  let p = up ? 60 : 300; for (let i = 0; i < n; i++){ const g = (up ? 1 : -1) * (i > n - 60 ? 0.011 : 0.002) + 0.006 * Math.sin(i * 1.7), o = p, c = p * (1 + g); p = c; const r = (x) => Math.round(x * 100) / 100; out.push({ ts: days[i] + 'T00:00:00+00:00', open: r(o), high: r(Math.max(o, c) * 1.006), low: r(Math.min(o, c) * 0.994), close: r(c), volume: 3000 + (i > n - 3 ? 9000 : ri(0, 900)) }); } return out; }
let html = '';
async function open(browser, url, o){
  o = o || {}; const ctx = await browser.newContext(Object.assign({ viewport: { width: o.w || 1900, height: o.h || 1000 }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.device || {})), errors = [], asked = [];
  await ctx.addInitScript((kv) => { try { if (!localStorage.getItem('seed')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); localStorage.setItem('seed', '1'); } catch (_){} }, Object.assign({ launchAlertOff: '1', guideSeen: '1', chipAsof: 'day' }, o.ls || {}));
  const J = (r, j) => r.fulfill({ contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(j) });
  await ctx.route('**/*', (r) => { const u = new URL(r.request().url()), p = u.pathname; if (u.origin !== O) return r.abort(); if (p === '/' || p === '/pick') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }); if (!p.startsWith('/api/')) return r.fulfill({ status: 404, body: '' });
    const A = u.searchParams.get('date') === PREV || u.searchParams.get('day') === 'prev' ? W1 : W0, tf = u.searchParams.get('tf') || 'd', k = { 'chips-daily': 'chips', 'broker-main': 'bm', 'broker-count': 'bc', lamp4: 'lamp', 'band-board': 'band' }[p.slice(5)];
    if (k) return J(r, A[k]); if (p === '/api/pick-conds'){ asked.push(tf); return J(r, o.old ? Object.assign({}, A.pc[tf], { conds: Object.fromEntries(Object.entries(A.pc[tf].conds).filter((x) => !/^(cloud2_glue|lamp_run)/.test(x[0]))) }) : A.pc[tf]); }
    if (p === '/api/stock-models') return J(r, { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [{ key: 't1', name: '測試模型', cat: 'chip', side: 'long', recent: [], picks: [{ code: CODES[2], name: '測試', close: 30, pct: 1 }] }] });
    if (p.startsWith('/api/bars1d/')) return J(r, { status: 'ok', adjusted: true, bars: bars(p.split('/').pop()) }); return J(r, {}); });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400))); await page.clock.install({ time: new Date(DATE + 'T22:30:00+08:00') });
  await page.goto(O + (url || '/pick'), { waitUntil: 'domcontentloaded' }); await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert{display:none !important}' });
  const nap = (n) => page.waitForTimeout(n), till = async (f, a, n) => { for (let i = 0; i < (n || 110); i++){ if (await page.evaluate(f, a).catch(() => false)) return true; await nap(70); } return false; };
  const ready = () => till(() => SPK.on && SPK.P && STK.a.chips && BMF.data && LMP.data && BND.now && PCF.d.now && SPK.rows.length > 0), ev = (f, a) => page.evaluate(f, a);
  const fr = async () => { for (let i = 0; i < 90; i++){ for (const f of page.frames()) if (f !== page.mainFrame() && await f.evaluate(() => typeof rtgGo === 'function' && document.querySelectorAll('#regStrip [data-rtg]').length > 1 && !document.getElementById('regStrip').hidden).catch(() => 0)) return f; await nap(80); } return null; };
  const st = () => ev(() => ({ side: SPK.side, sel: SPK.sel[SPK.side].join('|'), other: SPK.sel[SPK.side === 's' ? 'b' : 's'].join('|'), tab: SPK.tab, tf: SPK.tf, asof: SPK.asof, code: SPK.code, ic: (SPK.ic || []).join(), vol: SPK.x.vol, chip: JSON.stringify(SPK.x.chip || ''), list: (SPK.codes || SPK.rows.map((r) => r.code)).slice().sort().join(), back: [...document.querySelectorAll('[data-tgb]')].filter((e) => { const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && t && (t === e || e.contains(t)); }).length }));
  const go = async (k, v) => { const f = await fr(); await f.evaluate(([a, b]) => rtgGo(a, b), [k, v]); await nap(160); return st(); };
  return { ctx, page, errors, asked, nap, till, ready, ev, fr, st, go, back: async () => { await (o.device ? page.tap('[data-tgb]') : page.click('[data-tgb]')); await nap(250); return st(); }, toast: () => ev(() => [...document.querySelectorAll('.toast, #toast, [class*=toast]')].map((e) => e.textContent.trim()).filter(Boolean).pop() || ''), shot: async (n) => { if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); } } };
}
(async () => {
  html = await renderHome(); const browser = await chromium.launch();
  const sect = async (k, fn) => { if (!PART.includes(k)) return; try { await fn(); } catch (e){ check(k + ' 這一段跑得完', false, String(e.stack || e).slice(0, 700)); } };

  await sect('a', async () => {   // 每一種標 → 哪一條
    const x = await open(browser); check('選股頁開得起來', await x.ready()); await x.ev(() => spkFindGo('9131', '')); await x.nap(700); const f = await x.fr(); check('圖上有可以點的標', !!f);
    const T = await f.evaluate(() => [...document.querySelectorAll('#regStrip [data-rtg]')].map((e) => ({ k: e.dataset.rtg, v: +e.dataset.v, t: e.textContent, tip: e.title, cur: getComputedStyle(e).cursor, cls: e.className })));
    check('標：游標是手指、提示寫「點一下」、顏色跟正負一樣', T.length >= 3 && T.every((t) => t.cur === 'pointer' && /點一下：列出全市場符合的股票/.test(t.tip) && (t.v > 0 ? / up/ : / dn/).test(t.cls)), T);
    const bad = []; for (const [k, v, n, key, tab] of MAP){ const s = await x.go(k, v), w = want('d', key), on = await f.evaluate(() => rtgSel); if ((n && s.sel !== n) || !s.sel || s.sel.includes('|') || s.side !== (v < 0 ? 's' : 'b') || s.tab !== tab || s.tf !== 'd' || s.list !== w.join() || s.code !== '9131' || on !== k + '|' + v || !s.back) bad.push([k, v, s, on, w.length]); }
    check(MAP.length + ' 種標（多方、空方）：都換成對的那一條，名單跟後端那一份一檔不差，圖留在原本那一檔，那一顆標加藍框', !bad.length, bad.slice(0, 3));
    const no = await x.ev(() => [['ybl', -1], ['cnt', 0], ['run', 1], ['q4', 5], ['xx', 1], ['toString', 1], ['q4', 1.5]].map(([k, v]) => tgbName(k, v, 'd'))); check('沒有對應的（黃布林空方、連 1 根、亂打的）＝不動', no.every((n) => !n), no);
    const H = await x.ev(async () => { const n = ['指標・連2根以上天燈', '均線・二線貼合'], o = {}; for (const k of ['ind', 'ma']){ SPK.tab = k; spkRender(); o[k] = [...document.querySelectorAll('#sptBody [data-spk-c]')].map((e) => e.dataset.spkC).filter((z) => n.includes(z)).length; } return o; });
    check('「連 2 根以上天燈」「二線貼合」分頁裡不多出按鈕', eq(H, { ind: 0, ma: 0 }), H);
    await x.go('glue', 1); check('條件下面那行說明寫得出規則', /樞紐線貼在先行帶二上/.test(await x.ev(() => (document.querySelector('#spkSel .spt-why') || {}).textContent || '')), await x.ev(() => (document.querySelector('#spkSel .spt-why') || {}).textContent));
    // 週線、月線、分K
    await f.evaluate(() => { currentChart.agg = 'W'; }); let s = await x.go('dual', 1); await x.till(() => PCF.w.now); await x.nap(200); s = await x.st(); check('週線圖：列週線的', s.tf === 'w' && s.sel === '週・均線・雙助漲' && s.list === want('w', 'dual_on_u').join(), [s.tf, s.sel, s.list.length]);
    await f.evaluate(() => { currentChart.agg = 'M'; }); await x.go('glue', -1); await x.till(() => PCF.m.now); await x.nap(200); s = await x.st(); check('月線圖：列月線的（空方）', s.tf === 'm' && s.sel === '月・均線・空方二線貼合' && s.side === 's' && s.list === want('m', 'cloud2_glue_d').join(), [s.tf, s.sel]);
    await f.evaluate(() => { currentChart.agg = null; currentChart.tf = 'm5'; }); s = await x.go('zone', 1); const t = await x.toast(); check('分K 圖：列日線的，並且講清楚', s.tf === 'd' && s.sel === '量價・四樓梯皆多方' && /分 K 沒有全市場的名單，列的是日線的「四樓梯皆多方」/.test(t), [s.sel, t]); await f.evaluate(() => { currentChart.tf = 'daily'; });
    check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  });

  await sect('b', async () => {   // 回到剛剛的名單
    const x = await open(browser); await x.ready(); await x.ev(() => { spkFindGo('9133', ''); SPK.sel.b = ['主力連買3天', '均線・雙助漲']; SPK.sel.s = ['主力連賣3天']; SPK.x.op.b = { '均線・雙助漲': 'x' }; SPK.x.vol = 800; SPK.tab = 'main'; SPK.why = '主力連買3天'; spkPrefsSave(); spkRender(); document.getElementById('spkList').scrollTop = 120; }); await x.nap(400);
    const S0 = await x.st(), y0 = await x.ev(() => document.getElementById('spkList').scrollTop), f = await x.fr(), h = await f.$('#regStrip [data-rtg]'), k = await h.evaluate((e) => [e.dataset.rtg, +e.dataset.v]); check('一開始沒有「回到剛剛的名單」', !S0.back && /9133/.test(S0.code), S0);
    await h.click(); await x.nap(300); let s = await x.st(); await x.shot('b_on'); check('真的用滑鼠點標：換過去、只剩那一條、量門檻照使用者的 800', s.back === 1 && !s.sel.includes('|') && s.sel && s.sel !== S0.sel && s.vol === 800 && s.code === '9133', s);
    check('藍框只有點的那一顆', eq(await f.evaluate(() => [...document.querySelectorAll('#regStrip .rt-on')].map((e) => [e.dataset.rtg, +e.dataset.v])), [k]));
    await (await f.$('#regStrip .rt-on')).click(); await x.nap(200); check('同一顆再點一下：不變（不會跳回去）', eq(await x.st(), s)); await x.go('gate', -1); await x.go('run', 3); s = await x.st(); check('接著點別的標：還是一顆「回到剛剛的名單」', s.back === 1 && s.sel === '指標・連3根以上天燈' && s.side === 'b', s);
    s = await x.back(); const y1 = await x.ev(() => document.getElementById('spkList').scrollTop); check('按「回到剛剛的名單」：整份回來（多方、空方的條件、排除、量門檻、分頁、名單捲到哪裡）', eq(s, S0) && await x.ev(() => SPK.x.op.b['均線・雙助漲']) === 'x' && Math.abs(y1 - y0) < 3, [s, S0, y0, y1]); check('回去以後：按鈕不見、藍框拿掉', !s.back && !(await f.evaluate(() => rtgSel)));
    // 前一天、細產業以外的範圍、統計
    await x.ev(() => { SPK.asof = 'prev'; SPK.x.chip = SPK.x.chip || ''; spkDayKick(); spkRender(); }); await x.nap(500); const S1 = await x.st(); s = await x.go('dual', 1); check('本來在看前一天：列當天的', s.asof === 'day' && s.list === want('d', 'dual_on_u', 800).join(), s.asof); s = await x.back(); await x.nap(400); s = await x.st(); check('回去還是前一天', eq(s, S1), [s, S1]); await x.ev(() => { SPK.asof = 'day'; spkRender(); });
    await x.ev(() => { document.querySelector('#sptTabs [data-spk-tab="sts"]').click(); }); await x.nap(500); const on = await x.ev(() => stsOn()); s = await x.go('zone', 1); const off = await x.ev(() => stsOn()); s = await x.back(); check('多方統計開著也可以：點標先關掉，回去又打開', on && !off && await x.ev(() => stsOn()) && s.tab === 'sts', [on, off, s.tab]); await x.ev(() => { stsOff(); SPK.tab = 'main'; spkRender(); }); await x.nap(200);
    // 重新整理還在；換成別的條件就不再出現
    await x.ev(() => { SPK.sel.b = ['主力連買3天']; SPK.sel.s = []; spkPrefsSave(); spkRender(); }); await x.go('dual', 1); await x.page.reload({ waitUntil: 'domcontentloaded' }); await x.ready(); await x.nap(400); s = await x.st(); check('重新整理：名單和「回到剛剛的名單」都還在', s.back === 1 && s.sel === '均線・雙助漲', s); s = await x.back(); check('重新整理以後也回得去', s.sel === '主力連買3天' && !s.back, s);
    await x.go('dual', 1); await x.ev(() => { spkToggle('主力連買3天'); }); await x.nap(200); s = await x.st(); check('再加一條條件：還可以回去', s.back === 1 && s.sel.split('|').length === 2, s); await x.ev(() => { SPK.sel.b = ['投信連買3天']; spkPrefsSave(); spkRender(); }); await x.nap(200); s = await x.st(); check('已經換成別的條件：不再出現', !s.back && !(await x.ev(() => localStorage.getItem('spkTagB'))), s);
    await x.go('dual', 1); await x.ev(() => document.querySelector('[data-spk-clrall]').click()); await x.nap(200); s = await x.st(); check('把那一條清掉、什麼都沒選：還可以回去', s.back === 1 && !s.sel, s); await x.back();
    // 大盤產業
    await x.ev(() => sdxSet(true)); await x.nap(400); const sd = await x.ev(() => spkTagGo({ k: 'dual', v: -1, tf: 'd' }) && !SDX.on); s = await x.back(); check('在大盤產業裡的圖點也可以，回去還是大盤產業', sd && await x.ev(() => !!SDX.on)); await x.ev(() => sdxSet(false));
    check('沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  });

  await sect('c', async () => {   // 別的地方的圖、網址、後端還沒換版、統計
    const x = await open(browser, '/'); await x.till(() => typeof openXqBoard === 'function'); await x.ev(() => { window.__o = []; window.open = (u) => { __o.push(u); return null; }; wl.data = { groups: [{ id: 'g1', name: '我的自選', items: [{ code: '9131', name: '測試甲' }] }], settings: { sfMig: 99 } }; wl.loaded = true; openXqBoard(); }); await x.till(() => !!document.querySelector('#xqbGrid .xqb-pane')); await x.ev(() => xqbSetPane(0, '9131', '測試甲', false, 'daily')); let f = null; for (let i = 0; i < 60 && !f; i++){ const g = await x.fr(); if (g && await g.evaluate(() => currentChart.code === '9131' && currentChart.tf === 'daily' && currentChart.barsCode === '9131').catch(() => 0)) f = g; else await x.nap(150); } check('看盤版面的圖也有可以點的標', !!f);
    if (f){ await f.evaluate(() => { window.__o = []; window.open = (u) => { __o.push(u); return null; }; }); const T = await f.evaluate(() => { const e = document.querySelector('#regStrip [data-rtg]'); return [e.dataset.rtg, +e.dataset.v]; }), M = MAP.find((m) => m[0] === T[0] && m[1] === T[1]); await (await f.$('#regStrip [data-rtg]')).click(); const u = (await f.evaluate(() => __o)).concat(await x.ev(() => __o)); check('看盤版面點：另外開一頁選股頁，帶著哪一個標、哪一檔', u.length === 1 && u[0].indexOf('/pick?tag=' + T.join('.') + '&ttf=d&code=9131&name=') === 0 && !!M, [u, T]);
      const y = await open(browser, u[0], { ls: { spkPrefs: '' } }); await y.ready(); await y.nap(700); const s = await y.st(); check('那一頁一打開：列出那一條的名單、圖是剛剛那一檔、網址收乾淨', s.sel === M[2] && s.list === want('d', M[3]).join() && s.code === '9131' && await y.ev(() => location.pathname + location.search) === '/pick', s); check('也可以回到原本的名單', s.back === 1 && (await y.back()).back === 0); check('沒有程式錯誤（網址）', !y.errors.length, y.errors); await y.ctx.close(); }
    check('沒有程式錯誤（看盤版面）', !x.errors.length, x.errors); await x.ctx.close();
    const z = await open(browser, '/pick?tag=%3Cb%3E.1&code=<img>&name=<b>x</b>'); await z.ready(); let s = await z.st(); check('網址亂打：照平常打開', !s.back && await z.ev(() => location.search) === '' && !z.errors.length, [s, z.errors]);
    const n = await z.ev(() => { const a = Object.keys(SPT_FM).filter((k) => SPT_FM[k].hid); return [a.sort().join(), a.some((k) => SPT_FMAT.ma && JSON.stringify(SPT_FMAT).includes('"' + k + '"'))]; }); check('只有點標才用的兩種：沒有放進分頁', n[0] === 'gu,rn' && !n[1], n);
    const c = await z.ev(async () => { document.querySelector('#sptTabs [data-spk-tab="sts"]').click(); await new Promise((r) => setTimeout(r, 600)); const src = stsHit ? String(JSON.stringify([...document.querySelectorAll('#spkPage [title]')].map((e) => e.title))) : ''; return /二線貼合（|連2根以上/.test(src); }).catch(() => false); check('多方統計不算這兩種', c === false); await z.ctx.close();
    const o = await open(browser, '/pick', { old: 1 }); await o.ready(); await o.ev(() => spkFindGo('9131', '')); await o.nap(500); s = await o.go('glue', 1); const t = await o.ev(() => document.getElementById('spkPage').textContent); check('後端還沒有那一條：寫沒有資料，不當成 0 檔也不壞掉', s.sel === '均線・二線貼合' && !s.list && !o.errors.length, [s, o.errors]); await o.ctx.close();
  });

  await sect('d', async () => {   // iPad、手機
    for (const [n, d] of [['iPad 橫的', 'iPad Pro 11 landscape'], ['iPad 直的', 'iPad Pro 11']]){ const dv = { ...devices[d], deviceScaleFactor: 1 }; delete dv.defaultBrowserType; const x = await open(browser, '/pick', { device: dv }); await x.ready(); await x.ev(() => spkFindGo('9131', '')); await x.nap(500); const S0 = await x.st(), f = await x.fr(), h = f && await f.$('#regStrip [data-rtg="zone"]'); check(n + '：圖上有標', !!h); if (!h){ await x.ctx.close(); continue; }
      const sz = await h.evaluate((e) => { const a = getComputedStyle(e, '::after'), r = e.getBoundingClientRect(); return r.height + 18 - 2 * 0 >= 40 && a.position === 'absolute'; }); check(n + '：按得到的範圍加高', sz); await h.tap(); await x.nap(400); let s = await x.st(); await x.shot('d_' + d.replace(/ /g, '_')); check(n + '：點標換名單，「回名單」看得到', s.sel === '量價・四樓梯皆多方' && s.list === want('d', 'lamp_stair_u').join() && s.back === 1, s); s = await x.back(); check(n + '：按了回到原本', eq(s, S0), [s, S0]); check(n + '：沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close(); }
    const dv = { ...devices['iPhone 13'], deviceScaleFactor: 1 }; delete dv.defaultBrowserType; const x = await open(browser, '/pick', { device: dv, ls: { mKver: 'ref' } }); await x.ready(); const S0 = await x.st(); await x.ev(() => spkPhGo('9131', '')); await x.nap(900); await x.shot('d_phone_chart');
    const ok = await x.ev(() => spkTagGo({ k: 'zone', v: -1, tf: 'd', code: '9131', name: '' })); await x.nap(500); let s = await x.st(); await x.shot('d_phone'); check('手機：名單換過去、個股頁收起來、「回名單」看得到', ok && s.sel === '量價・四樓梯皆空方' && s.back === 1 && !(await x.ev(() => !!mShell.stock)), s); s = await x.back(); check('手機：按了回到原本', s.sel === S0.sel && s.side === S0.side && !s.back, [s, S0]); check('手機：沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  });

  await browser.close(); const bad = results.filter((r) => !r).length; console.log('\n' + (bad ? '有 ' + bad + ' 項沒過' : '全部通過') + '（' + results.length + ' 項）'); process.exit(bad ? 1 : 0);
})();
