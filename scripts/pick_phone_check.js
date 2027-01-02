// 選股頁（/pick）手機版本機檢查（2026-12-31 使用者：「做手機和 iPad 版」）：最上面一列、「⋯」選單、查個股、條件、名單、返回停在原位。約一分鐘。
// 做法跟 pick_tabs_check.js 一樣：載入 src/index.js 產生的網頁，用 Playwright 模擬 iPhone；資料全部是這支自己編的（代號 91xx、92xx、ETF 0091xx），沒列出來的網址回空的。
// 檢查：一打開看得到幾檔、按得到的東西夠大、不左右晃、名單跟電腦同一批同一個順序、一批一批接著放、排序、收起和拖拉條件、長按看說明、點「策略」看是哪幾個條件、
//   ⋯ 選單（改設定、小紅點、上一頁只關選單）、查個股、點一檔再回來停在原位並標起來、◀ ▶ 照名單換、多方統計、ETF 專區、橫放、320～430 寬、離開手機排法東西放回原位、前一天的資料打開選單才讀。
// 跑法：node build/assemble.js && node scripts/pick_phone_check.js      要留截圖：SHOTS=/某個資料夾
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const O = 'https://tw-groups.judystock.workers.dev', DATE = '2026-12-17', PREV = '2026-12-16', SHOTS = process.env.SHOTS || '';
const results = [], eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1200))); }
// ---- 假資料 ----
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const CODES = Array.from({ length: 99 }, (_, i) => String(9101 + i)).concat(Array.from({ length: 81 }, (_, i) => String(9201 + i))), ETFS = Array.from({ length: 45 }, (_, i) => '0091' + String(10 + i)), KINDS = ['股票型', '主動式', '債券', '槓桿', '反向'];
const EF = ['code', 'name', 'mkt', 'kind', 'close', 'chg', 'pct', 'vol', 'v20', 'vr', 'value', 'foreign', 'trust', 'dealer'], nm = (c) => '測試股' + c;
function world(date, salt){
  seed = salt; const bm = {}, lamp = [], band = [], cs = {}, bc = {};
  CODES.forEach((c, i) => { const s = i % 3 ? 1 : -1, d = s * ri(50, 900), v = ri(900, 9000), px = ri(20, 400), f = s * ri(20, 900), t = ri(-300, 300);
    bm[c] = [nm(c), s * ri(3, 9), d, d * 3, d * 5, d * 8, d * px / 10, d * px, d * px * 2, v, v * 5, v * 10, v * 20, v, 90000, px, ri(-90, 90) / 10];
    lamp.push([c, nm(c), px, 1, v, s * ri(0, 4), 0, 0, [0, 0, 0, 0, 0], [s, s, s, s], v]); band.push([c, nm(c), px, ri(-90, 90) / 10, v, v, 1, ri(-120, 120) / 10, 0, 0.5, 20, 1, 0, 5, 1, v, 1]); bc[c] = [1, 1, 1, 1, 1];
    cs[c] = { name: nm(c), group: '測試族群', market: 'TSE', streak: { mf: 0, foreign: s * ri(1, 6), trust: Math.sign(t), dealer: 0, total: 0, retail: 0 }, close: px, prevClose: px - 1, changePct: ri(-90, 90) / 10, volume: v, foreign: f, trust: t, dealer: 0, total: 0, retail: 0, mf: { net: 1, pct: 1 } }; });
  return { bm: { status: 'ok', date, updated: date + 'T20:20:00+08:00', days: 45, minAvgVol: 500, pagesLeft: 0, cols: ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'], rows: bm },
    lamp: { status: 'ok', date, complete: true, windows: [13, 21, 34, 55], fields: ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], rows: lamp }, band: { status: 'ok', date, live: false, session: false, asOf: null, fields: ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'oc', 'vol1', 'chg1'], rows: band },
    chips: { status: 'ok', date, dates: [DATE, PREV], institutionalDates: [DATE, PREV], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: cs }, bc: { status: 'ok', date, late: 0, cols: ['streak', 'c1', 'c5', 'c10', 'c20'], rows: bc } };
}
function conds(codes, date, tf, salt, keys){
  seed = salt * 7 + tf.charCodeAt(0); const C = {}; keys.forEach((k) => ['_u', '_d'].forEach((e) => { const p = 0.1 + rnd() * 0.5; C[k + e] = codes.map((c, i) => i).filter(() => rnd() < p); }));
  return { status: 'ok', v: 1, date, tf, complete: true, asOf: { price: date, inst: date, margin: date, lend: date, holder: date, hedge: date }, codes, conds: C, none: {}, runs: { ha: codes.map(() => 1), hb: codes.map(() => 2), up: codes.map(() => 3) } };
}
function etfList(date){ seed = 91; return { status: 'ok', date, prev: date === DATE ? PREV : '2026-12-15', fields: EF, note: '', instDate: date, rows: ETFS.map((c, i) => [c, '測試ETF' + c, '市', KINDS[i % 5], 20, 0.1, ri(-300, 300) / 100, ri(500, 9000), 900, 1, 900 - i, 0, 0, 0]) }; }
const W0 = world(DATE, 31), W1 = world(PREV, 32), GROUPS = [{ id: 'g1', name: '甲組', items: CODES.slice(0, 9).map((c) => ({ code: c, addedAt: '2026-12-01' })) }];
let html = '', KEYS = [];
async function open(browser, st, o){
  st.q = []; st.errs = st.errs || [];
  const ctx = await browser.newContext(Object.assign({}, devices[o.dev || 'iPhone 13'], { deviceScaleFactor: o.dpr || 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, o.vp ? { viewport: o.vp } : {}));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('seed')) Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('seed', '1'); } catch (_){} }, { guideSeen: '1', chipAsof: 'day', watchData: JSON.stringify({ data: { groups: GROUPS, settings: {}, conds: [{ n: '我存的組合', side: 'b', c: ['主力連買3天'], ts: 1 }] }, version: 0 }) });
  await ctx.clock.install({ time: new Date('2026-12-17T14:30:00Z') });
  const J = (r, j, s) => r.fulfill({ status: s || 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(j) }), q = (r) => new URL(r.request().url()).searchParams;
  await ctx.route('**/*', (r) => (r.request().url().startsWith(O) ? r.fallback() : r.fulfill({ status: 204, body: '' })));
  await ctx.route((u) => u.origin === O && !u.pathname.startsWith('/api/'), (r) => { const u = new URL(r.request().url()); st.q.push(u.pathname + u.search); return u.pathname === '/' || u.pathname === '/pick' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: /embed=chart/.test(u.search) ? '<!doctype html><title>圖</title><body style="background:#123">圖</body>' : html }) : r.fulfill({ status: 404, body: '' }); });
  await ctx.route((u) => u.origin === O && u.pathname.startsWith('/api/'), (r) => { const u = new URL(r.request().url()); st.q.push(u.pathname + u.search); return J(r, {}); });
  const isP = (r) => { const p = q(r); return p.get('date') === PREV || p.get('day') === 'prev'; }, log = (r) => { const u = new URL(r.request().url()); st.q.push(u.pathname + u.search); };
  for (const [u, k] of [['chips-daily', 'chips'], ['broker-main', 'bm'], ['broker-count', 'bc'], ['lamp4', 'lamp'], ['band-board', 'band']]) await ctx.route('**/api/' + u + '**', (r) => { log(r); return J(r, (isP(r) ? W1 : W0)[k]); });
  await ctx.route('**/api/stock-models**', (r) => J(r, { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [] }));
  await ctx.route('**/api/inst-rank**', (r) => J(r, { status: 'ok', date: isP(r) ? PREV : DATE, markets: ['OTC', 'TSE'], rows: [] }));
  await ctx.route('**/api/pick-conds**', (r) => { log(r); const tf = q(r).get('tf') || 'd'; return J(r, conds(/etf/.test(r.request().url()) ? ETFS : CODES, isP(r) ? PREV : DATE, tf, 51, KEYS)); });
  await ctx.route('**/api/etf-list**', (r) => J(r, etfList(isP(r) ? PREV : DATE)));
  const page = await ctx.newPage(); page.on('pageerror', (e) => st.errs.push(String(e).slice(0, 300)));
  await page.goto(O + '/pick', { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  await page.evaluate(() => {
    window.T_nap = (n) => new Promise((r) => setTimeout(r, n));
    window.T_vis = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return b.width && b.height ? [b.left, b.top, b.right, b.bottom].map(Math.round) : null; };
    window.T_dom = () => [...document.querySelectorAll('#spkList tr[data-spk-code]')].map((x) => x.dataset.spkCode);
    window.T_full = () => { const L = document.getElementById('spkList').getBoundingClientRect(), h = document.querySelector('#spkList thead').getBoundingClientRect().bottom; return [...document.querySelectorAll('#spkList tr.spk-r')].filter((x) => { const b = x.getBoundingClientRect(); return b.top >= h - 1 && b.bottom <= Math.min(L.bottom, innerHeight) + 1; }).length; };
    window.T_want = () => SPK.rows.map((r) => String(r.code));
    window.T_el = (n) => [...document.querySelectorAll('#sptBody [data-spk-c]')].find((x) => x.dataset.spkC === n);
  });
  const wait = (f, a) => page.waitForFunction(f, a, { timeout: 20000 }).then(() => true, () => false);
  const ok = await wait(() => typeof SPK !== 'undefined' && SPK.on && SPK.P && SPK.rows.length > 0 && !!PCF.d.now && !!LMP.data && !!BND.now);
  return { ctx, page, wait, ok, ev: (f, a) => page.evaluate(f, a), shot: (n) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + n + '.png' }) : null) };
}
async function finger(page, from, to, ms, steps){   // 真的觸控：按下、移動、停一下、放開
  const c = page.T_cdp || (page.T_cdp = await page.context().newCDPSession(page)), pt = (p) => [{ x: p[0], y: p[1] }];
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from) });
  const n = to ? steps || 8 : 0; for (let i = 1; i <= n; i++){ await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt([from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n]) }); await new Promise((r) => setTimeout(r, 16)); }
  if (ms) await new Promise((r) => setTimeout(r, ms));
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(to ? 900 : 120);   // 模擬器快速滑完馬上點，那一下會被當成「停住滑動」吃掉
}

(async () => {
  html = await renderHome(); const browser = await chromium.launch(), errs = [], t0 = Date.now();
  { const src = require('fs').readFileSync(__dirname + '/../build/client_body.html', 'utf8'); KEYS = [...new Set([...src.matchAll(/'((?:ma|bias|k|tw|k3|pw|lamp|lamp4|god5|v|near|near20|dual|dual20|cloud2|gate|yb|yy|fish|conv|stair4|purple|sup|fi|ti|de|in|wr|mg|ml|sb|bh)_?[a-z0-9_]*)'/g)].map((m) => m[1]))].filter((k) => k.includes('_')); }

  // ===== A. 直著，剛打開 =====
  const st = { errs }, A = await open(browser, st, {}); const { page, ev, wait } = A;
  check('手機開 /pick 直接是選股頁，名單讀得到', A.ok, await ev(() => ({ on: SPK.on, rows: SPK.rows.length })));
  await page.waitForTimeout(400); await A.shot('phone_a');
  const a = await ev(() => { const r = (s) => T_vis(document.querySelector(s)), el = document.getElementById('spkPage'); return { cls: el.className, w: document.documentElement.scrollWidth, vw: innerWidth, vh: innerHeight, head: r('.spk-head'), conds: r('#spkConds'), sel: r('#spkSel'), list: r('#spkList'), lcol: r('.spk-lcol'), full: T_full(), side: [...document.querySelectorAll('#spkSide button')].map((x) => x.innerText.trim()) }; });
  check('最上面一列約 46 高、整頁不會左右晃、左邊那張圖不出現', a.head[3] - a.head[1] <= 48 && a.w === a.vw && !a.lcol && a.side.join() === '多方,空方,大盤產業,排行', a);
  check('一打開看得到「挑條件」（約三成五畫面）和名單至少 5 檔', a.full >= 5 && Math.abs((a.conds[3] - a.conds[1]) / a.vh - 0.35) < 0.03 && a.list[3] === a.vh, a);
  check('左邊那張 K 線圖沒有在背景載', !st.q.some((u) => /embed=chart/.test(u)), st.q.filter((u) => /embed/.test(u)));
  const tch = await ev(() => { const bad = [], seen = [...document.querySelectorAll('#spkPage .spk-head button, #spkQk button, #sptTabs button, #sptTech button, #sptTech select, #sptBody .spk-c, .spk-hsplit button, #spkSel button, #spkSel i, #spkSel .spk-tag, #spkList th, #spkList tr.spk-r')].filter((x) => T_vis(x));
    seen.forEach((x) => { const b = x.getBoundingClientRect(), min = x.matches('th') ? 30 : x.matches('.phn-cb') ? 32 : x.matches('tr') ? 44 : 36; if (b.height < min || (b.width < 32 && !x.matches('th'))) bad.push([x.tagName, x.textContent.slice(0, 12), Math.round(b.width), Math.round(b.height)]); });
    const ps = [...document.querySelectorAll('#sptBody .spk-chips')].flatMap((c) => { const k = [...c.children].map((x) => x.getBoundingClientRect()); return k.slice(1).map((b, i) => (Math.abs(b.top - k[i].top) < 4 ? b.left - k[i].right : b.top - k[i].bottom)); }); return { n: seen.length, bad: bad.slice(0, 8), gap: Math.min(...ps), fs: [...document.querySelectorAll('#spkPage select, #spkPage input')].filter((x) => T_vis(x) && parseFloat(getComputedStyle(x).fontSize) < 16 && !/checkbox/.test(x.type)).map((x) => x.outerHTML.slice(0, 60)) }; });
  check('按得到的東西夠高、每顆條件中間隔 8 以上、下拉的字 16 以上（iPhone 點了不會自己放大）', tch.n > 30 && !tch.bad.length && tch.gap >= 7.5 && !tch.fs.length, tch);

  // ===== B. 名單 =====
  const b1 = await ev(() => { const th = [...document.querySelectorAll('#spkList thead th')], tr = document.querySelector('#spkList tr.spk-r'), td = tr.children[0], cs = getComputedStyle(td); return { th: th.map((x) => x.textContent.replace(/[▲▼]/g, '')), td: tr.children.length, name: td.querySelector('b').textContent, code: td.querySelector('small').textContent, pos: cs.position, left: cs.left, fs: parseFloat(getComputedStyle(td.querySelector('b')).fontSize), fs2: parseFloat(getComputedStyle(tr.children[2]).fontSize), h: tr.getBoundingClientRect().height, dom: T_dom().length, all: SPK.rows.length, same: T_dom().join() === T_want().slice(0, T_dom().length).join(), first: T_want()[0], on: document.querySelectorAll('#spkList tr.on').length, hid: [...th, ...tr.children].filter((x) => getComputedStyle(x).display === 'none').length }; });
  check('名單第一欄固定：名稱大、代號在下面（# 和代號不另外佔欄），一欄都沒藏掉', !b1.hid && b1.th[0] === '名稱' && !b1.th.includes('代號') && b1.td === b1.th.length && b1.code === b1.first && b1.name === '測試股' + b1.first && b1.pos === 'sticky' && b1.left === '0px', b1);
  check('名單字 15 以上、一列 44 以上；還沒看過的不標', b1.fs >= 16 && b1.fs2 >= 15 && b1.h >= 44 && !b1.on, b1);
  check('先放看得到的那幾十檔，順序跟算出來的一樣', b1.all > 90 && b1.dom < b1.all && b1.dom >= 20 && b1.same, b1);
  const b2 = await ev(async () => { const x = document.getElementById('spkList'); for (let i = 0; i < 40 && T_dom().length < SPK.rows.length; i++){ x.scrollTop = x.scrollHeight; await T_nap(40); } return { dom: T_dom().length, all: SPK.rows.length, same: T_dom().join() === T_want().join(), top: x.scrollTop }; });
  check('往下滑會自己接著放，到底一檔不少、不重複', b2.same && b2.dom === b2.all, b2);
  const b3 = await ev(async () => { const x = document.getElementById('spkList'), t = x.scrollTop; spkRender(); await T_nap(60); return { t, t2: x.scrollTop, dom: T_dom().length }; }); check('背景重畫（資料沒變）：捲到哪就停在哪', b3.t > 500 && b3.t === b3.t2, b3);
  await page.locator('#spkList th[data-spk-sort="price"]').tap(); await page.waitForTimeout(150);
  const b4 = await ev(() => { const r = SPK.rows.map((x) => x.price); return { k: SPK.sortK, top: document.getElementById('spkList').scrollTop, desc: r.every((v, i) => !i || r[i - 1] >= v), same: T_dom().join() === T_want().slice(0, T_dom().length).join(), n: r.length }; });
  check('點欄名排序，並且從最上面看', b4.k === 'price' && b4.top === 0 && b4.desc && b4.same, b4);

  // ===== C. 條件 =====
  const n0 = await ev(() => SPK.rows.length); await page.locator('#sptTabs [data-spk-tab="ma"]').tap(); await page.waitForTimeout(150);
  const c1 = await ev(() => { const T = document.getElementById('sptTabs'), b = T.querySelector('button.on').getBoundingClientRect(); return { tab: SPK.tab, mid: Math.round((b.left + b.right) / 2), vw: innerWidth, sc: T.scrollLeft, nm: [...document.querySelectorAll('#sptBody .spk-c')].filter((x) => !x.classList.contains('none')).map((x) => x.dataset.spkC).slice(0, 3) }; });
  check('換分頁：選中的那一頁捲到中間', c1.tab === 'ma' && c1.sc > 0 && Math.abs(c1.mid - c1.vw / 2) < 60, c1);
  await page.locator('#sptBody [data-spk-c="' + c1.nm[0] + '"]').tap(); await page.waitForTimeout(150); await page.locator('#sptBody [data-spk-c="' + c1.nm[1] + '"]').tap(); await page.waitForTimeout(250); await A.shot('phone_c');
  // 固定在右邊的那一格＝幾檔＋「有股期」勾選（2027-01-01）
  const c2 = await ev((nm) => { const S = document.getElementById('spkSel'), t = [...S.querySelectorAll('[data-spk-tag]')].pop().getBoundingClientRect(), c = S.querySelector('.fuf-g').getBoundingClientRect(), m = nm.map((n) => SPK.P.by[n].m); return { sel: SPK.sel.b.slice(), cnt: S.querySelector('.fuf-g .spk-cnt').textContent, fut: !!S.querySelector('.fuf-g [data-fut-only]'), rows: SPK.total, want: [...SPK.P.by[SPK.sel.b[0]].m.keys()].filter((k) => m.every((q) => q.has(k))).length, tagR: Math.round(t.right), cntL: Math.round(c.left), cntR: Math.round(c.right), h: S.getBoundingClientRect().height, vw: innerWidth }; }, [c1.nm[0], c1.nm[1]]);
  check('再點兩顆：只留每個都符合的，右邊幾檔固定看得到、剛點的那一顆捲得進來、還是一列', c2.sel.length === 3 && c2.rows === c2.want && c2.rows < n0 && c2.cnt === c2.rows + ' 檔' && c2.fut && c2.cntR === c2.vw && c2.tagR <= c2.cntL + 1 && c2.h <= 47, c2);
  const lp = await ev((n) => { const x = document.querySelector('#sptBody [data-spk-c="' + n + '"]'); x.scrollIntoView({ block: 'center' }); const b = x.getBoundingClientRect(); return [b.left + 20, b.top + b.height / 2]; }, c1.nm[0]);
  await finger(page, lp, null, 650); const c3 = await ev((n) => ({ open: PHN.open, t: document.querySelector('#phnInfo .phn-bar b').textContent, body: document.getElementById('phnInfoB').textContent.length, sel: SPK.sel.b.length, on: SPK.on, n }), c1.nm[0]); await A.shot('phone_hold');
  check('長按一顆條件：跳出說明，條件沒有被點掉', c3.open === 'info' && c3.t === c1.nm[0] && c3.body > 8 && c3.sel === 3, c3);
  await page.locator('#phnInfo [data-phn="x"]').tap(); await page.waitForTimeout(150); await page.locator('#sptBody [data-spk-c="' + c1.nm[0] + '"]').tap(); await page.waitForTimeout(150);
  const c4 = await ev(() => ({ open: PHN.open, sel: SPK.sel.b.length, on: SPK.on, path: location.pathname })); check('關掉說明後馬上點得動（拿掉那一顆），還在選股頁', !c4.open && c4.sel === 2 && c4.on && c4.path === '/pick', c4);
  await page.locator('#phnCb').tap(); await page.waitForTimeout(200); await A.shot('phone_fold');
  const c5 = await ev(() => ({ conds: T_vis(document.getElementById('spkConds')), full: T_full(), txt: document.getElementById('phnCb').textContent, rows: SPK.rows.length })); await page.locator('#phnCb').tap(); await page.waitForTimeout(200);
  const c6 = await ev(() => ({ conds: T_vis(document.getElementById('spkConds')), txt: document.getElementById('phnCb').textContent })); check('「收起條件」：名單佔滿，再按一次回來', !c5.conds && c5.full >= Math.min(9, c5.rows) && /展開/.test(c5.txt) && !!c6.conds && /收起/.test(c6.txt), { c5, c6 });
  const hs = await ev(() => T_vis(document.getElementById('spkHSplit'))); await finger(page, [120, hs[1] + 20], [120, hs[1] + 90]);
  const c7 = await ev(() => { const x = T_vis(document.getElementById('spkConds')); return { h: x[3] - x[1], open: PHN.open, saved: localStorage.getItem('spkCH') }; }), h6 = c6.conds[3] - c6.conds[1]; check('中間那一條用手指往下拖：條件變高，記得住，沒有誤開說明', Math.abs(c7.h - h6 - 70) < 14 && !!c7.saved && !c7.open, { c7, h6 });
  await finger(page, [120, hs[1] + 90], [120, 60]); const c8 = await ev(() => { const x = T_vis(document.getElementById('spkConds')); return x[3] - x[1]; }); check('往上拖到底：分頁那一列還在，不會整塊不見', c8 >= 40 && c8 < 60, c8); await ev(() => { localStorage.removeItem('spkCH'); spkHSplitApply(); });
  const c9 = await ev(async () => { const td = document.querySelector('#spkList td.n'), code = td.closest('tr').dataset.spkCode, n = Number(td.textContent); td.click(); await T_nap(60); const o = { open: PHN.open, t: document.querySelector('#phnInfo .phn-bar b').textContent, li: document.querySelectorAll('#phnInfoB li').length, n, code, ms: !!mShell.stock }; phnShut(); await T_nap(120); return o; });
  check('點「策略」那個數字：列出是哪幾個條件（不會跑去開 K 線）', c9.open === 'info' && c9.li === c9.n && c9.t.includes(c9.code) && !c9.ms, c9);

  // ===== D. ⋯ 選單、查個股 =====
  check('前一天那幾份：還沒打開「⋯」不去讀（省流量）', !st.q.some((u) => /(pick-conds|band-board|lamp4)/.test(u) && u.includes(PREV)), st.q.filter((u) => u.includes(PREV)));
  await page.locator('.phn-more').tap(); await page.waitForTimeout(250); await A.shot('phone_more');
  const d1 = await ev(() => { const M = document.getElementById('phnMore'), R = (s) => { const x = M.querySelector(s); return !!x; }; return { h4: [...M.querySelectorAll('h4')].map((x) => x.childNodes[0].textContent), has: ['#spkOpts [data-spk-asof]', '#spkAct [data-spk-wg]', '#spkIcBar', '#spkVol', '[data-spk-xpop]', '[data-spk-save]', '[data-spk-load]', '[data-spk-guide]'].map(R), go: document.getElementById('phnGo').textContent, dup: [...document.querySelectorAll('#spkPage [id]')].map((x) => x.id).filter((x, i, z) => z.indexOf(x) !== i), dot: !document.getElementById('phnDot').hidden, n: SPK.total, small: [...M.querySelectorAll('button, select, input[type="text"]')].filter((x) => T_vis(x) && x.getBoundingClientRect().height < 38).map((x) => x.outerHTML.slice(0, 70)) }; });
  check('「⋯」裡面：我的條件、自選股／ETF／選股模型、XQ 細產業、量門檻、用哪一份、盤中跳窗、資料日期、教學都在，按鈕都夠大', d1.h4.length === 7 && d1.has.every(Boolean) && !d1.dup.length && !d1.dot && !d1.small.length && d1.go.includes(d1.n + ' 檔'), d1);
  await ev(() => { const v = document.getElementById('spkVol'); v.value = '3000'; v.dispatchEvent(new Event('change', { bubbles: true })); }); await page.locator('#phnSrc [data-spk-asof="prev"]').tap(); await wait(() => SPK.asof === 'prev' && !!SPK.rows.length); await page.waitForTimeout(400);
  const d2 = await ev(() => ({ open: PHN.open, dot: !document.getElementById('phnDot').hidden, xt: [...document.querySelectorAll('#spkSel .phn-xt')].map((x) => x.textContent), as: SPK.asof, vol: SPK.x.vol })); check('改了「前一天」和量門檻：⋯ 上面有紅點，外面有小標籤看得出來', d2.open === 'more' && d2.dot && d2.xt.length === 2 && /12\/16/.test(d2.xt[0]) && /3,000/.test(d2.xt[1]) && d2.vol === 3000, d2);
  check('打開「⋯」以後才讀前一天的', st.q.some((u) => /pick-conds/.test(u) && u.includes(PREV)));
  await page.evaluate(() => { history.back(); }); await page.waitForTimeout(300); const d3 = await ev(() => ({ open: PHN.open, on: SPK.on, path: location.pathname, vis: !document.getElementById('spkPage').hidden })); check('選單開著按「上一頁」：只關選單，選股頁還在', !d3.open && d3.on && d3.vis && d3.path === '/pick', d3);
  for (const i of [0, 1]) { await ev(() => { document.querySelector('#spkSel .phn-xt i').click(); }); await page.waitForTimeout(250); } const d4 = await ev(() => ({ as: SPK.asof, vol: SPK.x.vol, xt: document.querySelectorAll('#spkSel .phn-xt').length, dot: !document.getElementById('phnDot').hidden })); check('點小標籤的 × 就回到平常的設定', d4.as === 'day' && d4.vol === null && !d4.xt && !d4.dot, d4);
  await page.locator('.phn-more').tap(); await page.waitForTimeout(200); await page.locator('#phnMenu [data-spk-load]').first().tap(); await page.waitForTimeout(300); const d5 = await ev(() => ({ open: PHN.open, sel: SPK.sel.b.join() })); check('叫回「我的條件」：選單自己收起來，條件換成那一組', !d5.open && d5.sel === '主力連買3天', d5);
  await page.locator('.phn-find').tap(); await page.waitForTimeout(200); await page.locator('#spkQ').fill('9205'); await page.waitForTimeout(500); await A.shot('phone_find');
  const d6 = await ev(() => ({ foc: document.activeElement.id, fs: parseFloat(getComputedStyle(document.getElementById('spkQ')).fontSize), n: document.querySelectorAll('#spkQl button').length, box: T_vis(document.getElementById('spkQl')) })); await page.locator('#spkQl button').first().tap(); await page.waitForTimeout(400);
  const d7 = await ev(() => ({ open: PHN.open, ms: mShell.stock && mShell.stock.code, vis: !!T_vis(document.getElementById('mStock')) })); check('查個股：打代號、點一下就開那一檔', d6.foc === 'spkQ' && d6.fs >= 16 && d6.n >= 1 && !!d6.box && !d7.open && d7.ms === '9205' && d7.vis, { d6, d7 });
  await page.evaluate(() => { history.back(); }); await page.waitForTimeout(350); const d8 = await ev(() => ({ ms: mShell.stock, on: SPK.on, path: location.pathname, vis: !!T_vis(document.getElementById('spkList')) })); check('按「上一頁」回到名單', !d8.ms && d8.on && d8.vis && d8.path === '/pick', d8);

  // ===== E. 點一檔、回來 =====
  await ev(async () => { const x = document.getElementById('spkList'); x.scrollTop = 900; await T_nap(120); }); const e0 = await ev(() => { const L = T_vis(document.getElementById('spkList')), r = [...document.querySelectorAll('#spkList tr.spk-r')].find((x) => x.getBoundingClientRect().top > L[1] + 60), b = r.getBoundingClientRect(); return { code: r.dataset.spkCode, y: b.top + 20, top: document.getElementById('spkList').scrollTop, list: T_want() }; });
  await page.touchscreen.tap(40, e0.y); await page.waitForTimeout(400); const e1 = await ev(() => ({ code: mShell.stock && mShell.stock.code, list: mShell.list.map((x) => x.code), top: document.elementFromPoint(195, 300).closest('#mStock') ? 1 : 0 })); check('點一檔：開個股頁，◀ ▶ 用的就是這張名單', e1.code === e0.code && eq(e1.list, e0.list) && e1.top === 1, { c: e0.code, e1: e1.code, n: e1.list.length });
  const e2 = await ev(async () => { const d = SPK.rows.length; PHN.raw = 'x'; spkRender(); await T_nap(50); return { due: PHN.due, raw: PHN.raw, d }; }); check('個股頁蓋著的時候名單先不重畫', e2.due === true && e2.raw === 'x', e2);
  await page.evaluate(() => { history.back(); }); await page.waitForTimeout(400); await A.shot('phone_back'); const e3 = await ev(() => ({ top: document.getElementById('spkList').scrollTop, on: [...document.querySelectorAll('#spkList tr.on')].map((x) => x.dataset.spkCode), ms: mShell.stock })); check('回來：名單停在原位，剛看的那一檔標起來', !e3.ms && e3.top === e0.top && e3.on.join() === e0.code, { e0: e0.top, e3 });
  await ev((c) => document.querySelector('#spkList tr[data-spk-code="' + c + '"]').click(), e0.code); await page.waitForTimeout(300); for (let i = 0; i < 9; i++){ await page.locator('#mStock [data-ms="next"]').tap(); await page.waitForTimeout(60); } await page.locator('#mStock [data-ms="back"]').tap(); await page.waitForTimeout(400);
  const e4 = await ev((c) => { const want = T_want()[T_want().indexOf(c) + 9], r = document.querySelector('#spkList tr.on'), L = document.getElementById('spkList').getBoundingClientRect(), b = r && r.getBoundingClientRect(); return { want, on: r && r.dataset.spkCode, vis: !!r && b.top >= L.top + 30 && b.bottom <= L.bottom + 1 }; }, e0.code); check('▶ 按 9 次再回來：標的是最後看的那一檔，而且看得到', e4.on === e4.want && e4.vis, e4);

  // ===== F. 多方統計、ETF 專區、空方 =====
  await page.locator('[data-spk-clear]').tap(); await page.waitForTimeout(150); const f0 = await ev(() => ({ sel: SPK.sel.b.length, t: document.getElementById('spkSel').textContent, rows: SPK.rows.length })); check('清除：條件都拿掉，寫清楚還沒點條件', !f0.sel && /還沒點條件/.test(f0.t), f0);
  await ev(() => document.querySelector('#sptTabs [data-spk-tab="sts"]').click()); await wait(() => SPK.sts && document.querySelectorAll('#spkList td.sn').length > 5); await page.waitForTimeout(200); await A.shot('phone_sts');
  const f1 = await ev(async () => { const td = document.querySelector('#spkList td.sn'), n = Number(td.textContent), o = { dom: T_dom().length, all: SPK.rows.length, th: document.querySelector('#spkList th').textContent, off: !!document.querySelector('#spkSel [data-sts-off]'), n }; o.same = T_dom().join() === T_want().slice(0, o.dom).join(); td.click(); await T_nap(80); o.open = PHN.open; o.txt = document.getElementById('phnInfoB').textContent; phnShut(); await T_nap(150); return o; }); check('多方統計：名單照樣第一欄固定、分批放；點「符合」的數字看是哪幾個條件', f1.th === '名稱' && f1.same && f1.dom < f1.all && f1.open === 'info' && f1.txt.includes('符合 ' + f1.n + ' 個') && f1.off, f1);
  // 統計開著又點了條件：「✕ 關掉統計」排在那一列最前面，不可以被右邊固定的「幾檔、有股期」蓋住（2027-01-02）
  { const o = []; await ev(async () => { document.querySelector('#sptTabs [data-spk-tab="ma"]').click(); await T_nap(150); const b = [...document.querySelectorAll('#spkConds [data-spk-c]')].find((e) => e.offsetParent && !e.disabled); b.click(); await T_nap(250); });
    for (const [w, h] of [[390, 664], [320, 568]]){ await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(350); await A.shot('phone_sts_' + w); o.push(await ev(() => { const S = document.getElementById('spkSel'), x = S.querySelector('[data-sts-off]'); S.scrollLeft = 0; const r = x.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), n = S.querySelectorAll('[data-spk-tag]').length; return { w: innerWidth, at: [r.left, r.right].map(Math.round), ok: t === x, n, fut: S.querySelector('.fuf-g') ? Math.round(innerWidth - S.querySelector('.fuf-g').getBoundingClientRect().left) : 0 }; })); }
    check('統計開著又點了條件：一打開就看得到、按得到「✕ 關掉統計」（390、320 寬）', o.every((v) => v.ok && v.n >= 1), o); await page.setViewportSize({ width: 390, height: 664 }); await page.waitForTimeout(300); }
  await ev(() => document.querySelector('#spkSel [data-sts-off]').click()); await page.locator('#phnEtf').tap(); await wait(() => SPK.rows.length && /^00/.test(SPK.rows[0].code)); await page.waitForTimeout(250); await A.shot('phone_etf');
  const f2 = await ev(() => { const k = document.getElementById('spkIc').closest('#spkConds'), s = document.getElementById('spkSel'); return { inC: !!k, kinds: document.querySelectorAll('#phnKd [data-etf-kd]').length, t: document.getElementById('phnEtf').textContent, n: SPK.rows.length, th: [...document.querySelectorAll('#spkList th')].map((x) => x.textContent.replace(/[▲▼]/g, '')).slice(0, 3), sel: s.textContent, w: document.documentElement.scrollWidth }; }); check('ETF 專區：類型那一排在條件區最上面，名單換成 ETF，一顆鈕回到股票', f2.inC && f2.kinds === 5 && /回到股票/.test(f2.t) && f2.n === 45 && f2.th[0] === '名稱' && f2.w === 390, f2);
  await page.locator('#phnEtf').tap(); await page.waitForTimeout(200); await page.locator('#spkSide [data-spk-side="s"]').tap(); await page.waitForTimeout(250); const f3 = await ev(() => ({ side: SPK.side, etf: sptEtf(), ic: !!document.getElementById('spkIc').closest('#phnIc'), h: document.querySelector('.spk-head').getBoundingClientRect().height })); check('回到股票、換空方：都還在同一個排法', f3.side === 's' && !f3.etf && f3.ic && f3.h === 46, f3); await page.locator('#spkSide [data-spk-side="b"]').tap();
  const f4 = await ev(() => { const h = phnTw('<div class="twk-h"><b class="twk-t">老師連三買・上榜次數</b><span class="twk-c"><button>最近一週</button></span><span class="twk-x"><button data-twk-x="1">關閉排行</button></span></div><div class="twk-sum">共 <b>3</b> 檔</div><div class="twk-sum w">說明文字</div>'); return { h, i: PHN.info }; }); check('上榜次數、預估名單：說明那幾行收進「說明」，標題縮短，關閉鈕還在', !/twk-sum/.test(f4.h) && />上榜次數</.test(f4.h) && /data-phn="twi"/.test(f4.h) && /✕ 關閉</.test(f4.h) && /說明文字/.test(f4.i) && /共 <b>3<\/b> 檔/.test(f4.i), f4);

  // ===== G. 離開手機排法：東西都放回原位（電腦、iPad 用的是同一份） =====
  const g1 = await ev(() => { if (!SPK.sel.b.length) spkToggle('主力連買3天'); const P = (id) => { const x = document.getElementById(id); return x.parentNode.id || x.parentNode.className; }, L = () => ['spkOpts', 'spkIc', 'spkAct', 'spkDate', 'spkQ', 'spxMenu', 'spkSel', 'spkList'].map((i) => (document.getElementById(i) ? P(i) : '')).join('|'), on = L(); phnDom(false); spkRender(); const off = L(), cols = document.querySelector('#spkList thead').textContent, rows = T_dom().length, x = [...document.querySelectorAll('.phn-x')].filter((q) => getComputedStyle(q).display !== 'none' && !document.getElementById('spkPage').classList.contains('spk-ph')).length; phnDom(true); spkRender(); return { on, off, back: L(), cols, rows, all: SPK.rows.length, x }; });
  check('離開手機排法：搬走的都回原位、名單變回一次列完；再進來又搬過去', !/phn/.test(g1.off) && /spk-rcol/.test(g1.off) && g1.on === g1.back && /#代號名稱/.test(g1.cols) && g1.rows === g1.all, g1); await A.ctx.close();

  // ===== H. 橫放、各種寬度 =====
  { const s2 = { errs }, B = await open(browser, s2, { dev: 'iPhone 13 landscape' }); await B.page.waitForTimeout(300); await B.shot('phone_land'); const h1 = await B.ev(() => { const r = (s) => T_vis(document.querySelector(s)); return { cls: document.getElementById('spkPage').className, w: document.documentElement.scrollWidth, vw: innerWidth, vh: innerHeight, conds: r('#spkConds'), list: r('#spkList'), sel: r('#spkSel'), hs: r('#spkHSplit'), full: T_full() }; });
    check('橫著：左邊條件、右邊名單，兩邊都到底', /spk-land/.test(h1.cls) && h1.w === h1.vw && h1.conds[2] <= h1.list[0] + 1 && h1.conds[3] === h1.vh && h1.list[3] === h1.vh && !h1.hs && h1.full >= 4, h1);
    await B.page.locator('.phn-lc').tap(); await B.page.waitForTimeout(200); const h2 = await B.ev(() => ({ conds: T_vis(document.getElementById('spkConds')), list: T_vis(document.getElementById('spkList')) })); check('橫著收起條件：名單整個寬', (!h2.conds || h2.conds[2] <= 1) && h2.list[0] <= 1, h2);
    await B.page.locator('.phn-lc').tap(); await B.page.setViewportSize({ width: 390, height: 664 }); await B.page.waitForTimeout(500); const h3 = await B.ev(() => ({ cls: document.getElementById('spkPage').className, conds: T_vis(document.getElementById('spkConds')), list: T_vis(document.getElementById('spkList')), full: T_full() })); check('轉回直的：自己換回上下排', !/spk-land/.test(h3.cls) && h3.conds[3] < h3.list[1] && h3.full >= 5, h3);
    for (const [w, h] of [[320, 568], [360, 740], [375, 667], [430, 800]]){ await B.page.setViewportSize({ width: w, height: h }); await B.page.waitForTimeout(350); await B.shot('phone_' + w); const z = await B.ev(() => { const hd = document.querySelector('.spk-head'), k = [...hd.children].filter((x) => T_vis(x)).map((x) => T_vis(x)); return { w: document.documentElement.scrollWidth, hh: hd.getBoundingClientRect().height, over: k.some((x, i) => x[2] > innerWidth || (i && x[0] < k[i - 1][2])), full: T_full(), bar: T_vis(document.getElementById('phnCb')) }; }); check('寬 ' + w + '：最上面一列排得下、不重疊，名單看得到 ' + (h < 600 ? 3 : 5) + ' 檔以上', z.w === w && z.hh === 46 && !z.over && z.full >= (h < 600 ? 3 : 5) && z.bar[2] <= w, z); }
    await B.page.setViewportSize({ width: 932, height: 430 }); await B.page.waitForTimeout(500); await B.ev(() => document.querySelector('#spkList tr.spk-r').click()); await B.page.waitForTimeout(400); const h4 = await B.ev(() => { const e = document.elementFromPoint(400, 200); return { ms: mShell.stock && mShell.stock.code, over: !!(e && e.closest('#mStock')), back: getComputedStyle(document.querySelector('#mStock [data-ms="back"]')).visibility }; }); await B.page.evaluate(() => { history.back(); }); await B.page.waitForTimeout(400); const h5 = await B.ev(() => { const e = document.elementFromPoint(700, 200); return { ms: mShell.stock, pick: !!(e && e.closest('#spkPage')) }; }); check('大手機橫著（寬 932）：個股頁蓋得住選股頁、有返回鈕，回來是名單', !!h4.ms && h4.over && h4.back === 'visible' && !h5.ms && h5.pick, { h4, h5 });
    await B.ctx.close(); }
  // ===== I. 照著用一遍找到的（2026-12-31）：字被切、上一頁跳太遠、轉方向 =====
  { const s3 = { errs }, B = await open(browser, s3, { vp: { width: 390, height: 664 } }), pg = B.page; pg.on('dialog', (d) => d.accept('我的測試'));
    // 我的條件：刪一組，選單不要自己收起來
    if (!(await B.ev(() => SPK.sel.b.length))) await B.ev(() => spkToggle('主力連買3天')); await pg.locator('.phn-more').tap(); await pg.waitForTimeout(250); await B.ev(() => document.querySelector('#phnMore [data-spk-save]').click()); await pg.waitForTimeout(300);
    const i0 = await B.ev(() => ({ n: condList().length, open: PHN.open })); await B.ev(() => document.querySelector('#phnMenu [data-spk-del]').click()); await pg.waitForTimeout(300); const i1 = await B.ev(() => ({ n: condList().length, open: PHN.open }));
    check('我的條件：在「⋯」裡存一組、按 × 刪掉，選單都還開著', i0.n >= 1 && i0.open === 'more' && i1.n === i0.n - 1 && i1.open === 'more', [i0, i1]);
    // 教學、自動同步蓋在上面：上一頁先關它，選股頁不可以跟著關
    const st = () => B.ev(() => ({ on: SPK.on, more: PHN.open, top: phoTop() && phoTop().id, path: location.pathname, x: T_vis(document.getElementById('guideClose')) })), bk = async () => { await pg.evaluate(() => { history.back(); }); await pg.waitForTimeout(350); return st(); }, r2 = {};
    await B.ev(() => document.querySelector('#phnMore [data-spk-guide]').click()); await pg.waitForTimeout(350); r2.gd = await st(); r2.b1 = await bk(); r2.b2 = await bk(); await B.shot('phone_guideback');
    check('「⋯」裡打開教學：✕ 看得到；上一頁先關教學、再關選單，選股頁還在', r2.gd.top === 'guideModal' && !!r2.gd.x && r2.gd.x[1] >= 0 && r2.gd.x[2] <= 390 && r2.b1.on && !r2.b1.top && r2.b1.more === 'more' && r2.b2.on && !r2.b2.more && r2.b2.path === '/pick', r2);
    await pg.locator('.phn-more').tap(); await pg.waitForTimeout(250); await B.ev(() => synOpen()); await pg.waitForTimeout(250); const y0 = await st(), y1 = await bk(); await B.ev(() => phnShut()); await pg.waitForTimeout(250);
    check('自動同步那一張：上一頁只關它', y0.top === 'synDlg' && y1.on && !y1.top && y1.more === 'more', [y0, y1]);
    // 提示的字太長：換行、整塊在畫面裡（直、橫）
    await pg.addStyleTag({ content: '#toastBox.toast{display:block !important;opacity:1 !important;transition:none !important}' }); const toast = () => B.ev(() => { showToast('買盤、賣盤竭盡今天先不跳，明天照常；資金關注焦點那個視窗照跳'); return { r: T_vis(document.getElementById('toastBox')), w: innerWidth, h: innerHeight }; }), t0 = await toast();
    // 拖過中間那條線再橫過來：條件那一塊要到底，不可以只剩一小條
    await B.ev(() => { spkHSplitSet(document.querySelector('#spkPage .spk-rcol'), 164); }); await pg.setViewportSize({ width: 750, height: 342 }); await pg.waitForTimeout(500); await pg.waitForTimeout(120); const t1 = await toast(), ld = await B.ev(() => ({ c: T_vis(document.getElementById('spkConds')), vh: innerHeight, vs: !!document.querySelector('.spk-vs') })); await B.shot('phone_landvs');
    const inS = (t) => t.r[0] >= 0 && t.r[2] <= t.w && t.r[1] >= 0 && t.r[3] <= t.h; check('長的提示：直著、橫著都整塊在畫面裡', inS(t0) && inS(t1), [t0, t1]); check('拖過條件和名單中間那條線，再橫過來：條件照樣到底', ld.vs && ld.c[3] === ld.vh && ld.c[1] < 100, ld);
    await pg.setViewportSize({ width: 390, height: 664 }); await pg.waitForTimeout(400);
    // 條件裡的下拉：現在選的那一個看得到整個字（檔數只寫在打開的清單裡）；分頁選到哪，那一顆整個看得到
    const dd = await B.ev(async () => { const bad = [], c = document.createElement('canvas').getContext('2d'); let n = 0; for (const t of ['pv', 'ind', 'ma', 'k']){ const b = document.querySelector('#sptTabs [data-spk-tab="' + t + '"]'); if (!b) continue; b.click(); await T_nap(250); const T = document.getElementById('sptTabs').getBoundingClientRect(), o = document.querySelector('#sptTabs .on').getBoundingClientRect(); if (o.left < T.left - 1 || o.right > T.right + 1) bad.push(t + ' 分頁沒捲到'); document.querySelectorAll('#sptBody select.spt-kr').forEach((x) => { n++; const cs = getComputedStyle(x), w = x.selectedOptions[0].textContent.trim(); c.font = cs.font; if (c.measureText(w).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 12 > x.offsetWidth + 1) bad.push(w); }); } return { n, bad }; });
    check('條件裡的下拉、分頁：現在選的字都沒被切', dd.n > 3 && !dd.bad.length, dd);
    // ETF 名字長：折兩行，不要切掉；說明不要叫人用滑鼠
    await pg.locator('#phnEtf').tap(); await B.wait(() => SPK.rows.length && /^00/.test(SPK.rows[0].code)); await pg.waitForTimeout(200); const en = await B.ev(() => { const L = [...document.querySelectorAll('#spkList .phn-nm b')].slice(0, 12); return { n: L.length, bad: L.filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent), row: document.querySelector('#spkList tr.spk-r').offsetHeight }; }); await pg.locator('#phnEtf').tap();
    check('ETF 的長名字：折行、沒被切，一列還是 46 高', en.n > 5 && !en.bad.length && en.row <= 47, en); const pp = await B.ev(() => phnP('滑鼠停在數字上看是哪幾個。在下面「② 條件組合」的「量門檻」可以改')); check('說明裡沒有「滑鼠」「② 條件組合」這種電腦的講法', !/滑鼠|② 條件組合/.test(pp) && /長按/.test(pp), pp);
    // 個股頁：從一檔股票換到指數，圖還沒換好以前不可以寫上一檔的價
    const px = await B.ev(async () => { mOpenStock('9101', '測試股9101', 'd1', []); await T_nap(150); mOpenStock('IDX_TAIEX', '加權指數', 'd1', []); await T_nap(150); const w = document.getElementById('msFrame').contentWindow, P = (bc) => { w.chartStateForParent = () => ({ code: 'IDX_TAIEX', bc, close: 456, ref: 450, tf: 'daily' }); mStockPaintQuote(); return document.getElementById('msPx').textContent; }, o = { old: P('9101'), now: P('IDX_TAIEX'), nm: document.getElementById('msName').textContent }; mStockAct('back'); return o; });
    check('個股頁：圖上還是上一檔的時候先寫「—」，換好了才寫價；名字不重複寫「指數」', px.old === '—' && /^456/.test(px.now) && px.nm === '加權指數', px);
    await B.ctx.close(); }
  check('整個過程網頁沒有錯誤', !errs.length, errs);
  await browser.close(); const bad = results.filter((x) => !x).length; console.log('\n' + (results.length - bad) + ' 項過、' + bad + ' 項沒過（' + Math.round((Date.now() - t0) / 1000) + ' 秒）'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
