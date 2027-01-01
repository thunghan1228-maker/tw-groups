// K 線圖副圖「籌碼」類＋指數副圖＋選單分組 本機檢查（2026-12-31）。
// 使用者：副圖要補 主力集中度（10／20／50 日）、集中度燈號、主力籌碼訊號、籌碼連買標記、「寶塔線＋多空趨勢＋首4天燈」合併的一格；
//   加權指數日線的副圖要有外資、投信現貨買賣超（億元），再加外資期貨、散戶多空比、基差、融資餘額；選單分「籌碼」「指標」兩組；沒有資料的要照實寫。
// 不連線上：載入 src/index.js 那個 Worker，用本機小伺服器開「只有 K 線圖」那一頁（?embed=chart），全部回假資料（代號是編的）。
// 跑法：node build/assemble.js && node scripts/sub_chip_check.js      （要有 Playwright＋Chromium；ONLY=文字 只跑名字裡有這幾個字的段落）
//   SUBP_HTML=/某個/舊頁面.html 可以拿別份網頁來驗（確認這支檢查真的抓得到沒做的時候）
'use strict';
const http = require('http'), fs = require('fs');
require('./lib/net_guard'); const { seed8, lsp } = require('./lib/slots8');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}
const mkRnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const r2 = (x) => Math.round(x * 100) / 100, r0 = (x) => Math.round(x) || 0, NZ = (x) => (x === 0 ? 7 : x);
function tradeDates(n){
  const day = new Date(Date.UTC(2026, 11, 4)), out = [];   // 最後一天 2026-12-04（五）
  while (out.length < n){ const wd = day.getUTCDay(); if (wd !== 0 && wd !== 6) out.unshift(day.toISOString().slice(0, 10)); day.setUTCDate(day.getUTCDate() - 1); }
  return out;
}
function series(stamps, amp, base){
  let prev = base; const rnd = mkRnd(11);
  return stamps.map((ts, i) => {
    const close = r2(base * (1 + amp * (0.18 * Math.sin(i / 19) + 0.09 * Math.sin(i / 7.1) + (rnd() - 0.5) * 0.06))), open = r2(prev * (1 + (rnd() - 0.5) * 0.015 * amp));
    const b = { ts, open, high: r2(Math.max(open, close) * (1 + rnd() * 0.016 * amp)), low: r2(Math.min(open, close) * (1 - rnd() * 0.016 * amp)), close, volume: Math.round(4000 + rnd() * 3000), ref: prev };
    prev = close; return b;
  });
}
const DAYS = tradeDates(260), DAILY = series(DAYS, 1, 100).map((b, i) => Object.assign(b, i >= 60 ? { foreignNet: NZ(r0(Math.sin(i / 5) * 700)), trustNet: NZ(r0(Math.cos(i / 4) * 260)), dealerNet: 30, marginBal: 20000 + r0(Math.sin(i / 6) * 1500), shortBal: 900 } : {}));
DAILY.forEach((b) => { if (b.foreignNet !== undefined) b.instNet = b.foreignNet + b.trustNet + b.dealerNet; });
DAILY[DAILY.length - 4].trustNet = 0;   // 剛好 0：連買要斷、訊號不算
const ETF = DAILY.map((b) => { const c = Object.assign({}, b); delete c.marginBal; delete c.shortBal; return c; });   // ETF：有外資、投信，沒有融資、沒有分點主力
const M5 = series([].concat(...DAYS.slice(-12).map((d) => Array.from({ length: 54 }, (_, k) => { const m = 9 * 60 + 5 * k; return d + 'T' + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ':00+08:00'; }))), 0.2, 100);
// 分點主力：9401 有 110 天（最後一天還沒公布、中間一天是 0、一天是空的）；9402 只有剛好 50 天
const mainOf = (i) => NZ(r0((i < 30 ? -600 : i < 76 ? (i - 30) * 65 : i < 91 ? 700 : -6500) + Math.cos(i / 2.3) * 420));   // 先慢慢越買越多、最後連著大賣：五排燈號兩個方向都會出現
const BM = { 9401: { days: DAYS.slice(-111, -1) }, 9402: { days: DAYS.slice(-51, -1) } };
Object.keys(BM).forEach((c) => { BM[c].d1 = BM[c].days.map((d, i) => (c === '9401' && i === 60 ? 0 : c === '9401' && i === 70 ? null : mainOf(i))); });
// 指數：加權、櫃買日線（最後一根＝今天盤中，沒有法人）；期交所＋證交所那份一年（從第 100 根開始有）；台指期日線半年
const TWII = series(DAYS, 0.4, 23000).map((b) => ({ ts: b.ts, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume * 1000 })), OTC = series(DAYS, 0.4, 260).map((b) => ({ ts: b.ts, open: b.open, high: b.high, low: b.low, close: b.close, volume: 0 }));
const TXF = TWII.slice(-125).map((b, i) => ({ ts: b.ts, open: b.open + 9, high: b.high + 80, low: b.low - 80, close: r0(b.close + Math.sin(i / 8) * 90), volume: 60000 + i, closeTime: '13:45' }));
const CHIPS = DAYS.slice(100, -1).map((d, k) => { const i = k + 100; return { d, t: TWII[i].close, f: -30000 + r0(Math.sin(i / 11) * 9000), fc: null, mq: r2(Math.sin(i / 6) * 30), tq: r2(Math.cos(i / 7) * 34), sf: r2(Math.sin(i / 4) * 300), st: r2(Math.cos(i / 5) * 40), m: r2(3000 + i * 1.5 + Math.sin(i) * 20), mo: r2(1000 + i * 0.7 + Math.cos(i) * 9) }; });
CHIPS.forEach((r, i) => { r.fc = i ? r.f - CHIPS[i - 1].f : 111; });
const OI = { days: DAYS.slice(150, -1) }; OI.f = OI.days.map((d, i) => r2(Math.sin(i / 3) * 60)); OI.t = OI.days.map((d, i) => r2(Math.cos(i / 3) * 12)); OI.d = OI.days.map(() => 1);

// 整個市場的主力進出（2027-01-01）：全市場那份最近 40 天；更早的那份（只加大檔）60 天，跟全市場那份重疊 2 天（重疊的要用全市場的）
const MKT = { now: { status: 'ok', date: DAYS[258], days: DAYS.slice(219, -1) }, old: { status: 'ok', days: DAYS.slice(161, 221) } };
[[MKT.now, 1], [MKT.old, 0.5]].forEach(([o, k]) => { const at = (d) => DAYS.indexOf(d); o.tse = o.days.map((d) => r2(Math.sin(at(d) / 3) * 400 * k)); o.otc = o.days.map((d) => r2(Math.cos(at(d) / 4) * 70 * k)); });
const mktOf = (f) => DAYS.map((d) => { const i = MKT.now.days.indexOf(d), j = MKT.old.days.indexOf(d); return i >= 0 ? MKT.now[f][i] : j >= 0 ? MKT.old[f][j] : null; });
let pageHtml = '', base = '', otcMode = 'ok', mktMode = 'ok';
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost'), J = (x) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); };
    if (u.pathname === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(pageHtml); return; }
    if (u.pathname.startsWith('/api/bars1d/')) return J({ status: 'ok', bars: u.pathname.endsWith('/009999') ? ETF : DAILY });
    if (/^\/api\/(bars5range|bars)\//.test(u.pathname)) return J({ status: 'ok', bars: u.pathname.includes('range') ? M5 : M5.slice(-54) });
    if (u.pathname === '/api/broker-main' && u.searchParams.get('code')){ const code = u.searchParams.get('code'); return J(BM[code] ? { status: 'ok', code, days: BM[code].days, d1: BM[code].d1 } : code === '9404' ? { status: 'error', code } : { status: 'none', code }); }
    if (u.pathname === '/api/broker-main' && u.searchParams.get('mkt') === '1') return J(mktMode === 'ok' ? { status: 'ok', now: MKT.now, old: MKT.old } : mktMode === 'now' ? { status: 'ok', now: MKT.now, old: null } : mktMode === 'empty' ? { status: 'empty' } : {});
    if (u.pathname === '/api/futures-chips') return J({ status: 'ok', series: CHIPS });
    if (u.pathname === '/api/otc-insti') return J(otcMode === 'ok' ? Object.assign({ status: 'ok' }, OI) : otcMode === 'empty' ? { status: 'empty' } : {});
    const ix = /^\/api\/idx-bars\/(\w+)/.exec(u.pathname);
    if (ix) return J({ status: 'ok', bars: u.searchParams.get('tf') !== '1d' ? M5.slice(-54).map((b) => Object.assign({}, b, { open: b.open * 230, high: b.high * 230, low: b.low * 230, close: b.close * 230 })) : ix[1] === 'taiex' ? TWII : ix[1] === 'otc' ? OTC : ix[1] === 'txf' ? TXF : TWII });
    if (u.pathname.startsWith('/api/')) return J({});   // 其他一律空的：編的代號不會跑到線上後端
    res.writeHead(404); res.end('not found');
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; ok(server); }));
}
const PC = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
async function open(browser, ctxOpts, code, query, store, min){
  const context = await browser.newContext({ ...ctxOpts, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await context.addInitScript(lsp); if (store) await context.addInitScript((kv) => { try { if (!sessionStorage.getItem('seeded')){ sessionStorage.setItem('seeded', '1'); Object.entries(kv).forEach(([k, v]) => localStorage.setItem(k, v)); } } catch (_){} }, seed8(store));
  const page = await context.newPage(), errors = []; page.asked = 0;   // asked＝這一頁問了幾次期交所那份
  page.on('request', (r) => { if (r.url().includes('/api/futures-chips')) page.asked++; });
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error' && /^subp/.test(m.text())) errors.push(m.text().slice(0, 300)); });   // 畫某一格副圖時當掉（被接住的那種）也算錯
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await page.clock.setFixedTime(new Date('2026-12-04T17:00:00+08:00'));
  await go(page, code, query, min);
  return { context, page, errors };
}
async function go(page, code, query, min){
  await page.goto(base + '/?embed=chart&code=' + code + '&name=' + encodeURIComponent('測試') + query, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.toast{display:none !important}' });
  await page.waitForFunction((min) => { try { return currentChart.isRealBars && currentChart.bars.length > min; } catch (_){ return false; } }, min || 100, { timeout: 20000 });
  await page.waitForTimeout(700);
  await page.evaluate(() => { redrawAll(); redrawAll(); });
  await page.waitForTimeout(300);
}
const slots = (page) => page.evaluate(() => [...document.querySelectorAll('#chartModalInner > .slot-on:not([hidden])')].map((e) => ({ k: e.querySelector(':scope > .subp-chip').dataset.subp, name: e.querySelector('.subp-name').textContent, val: (e.querySelector('.subp-val') || {}).textContent || '' })));
// 8 格的樣子（2027-01-02）：每格一樣高、主圖還是最高（佔四成五上下）、不超出畫面、每格左上角都有標籤、沒有「副圖 1–3／8」那一條
const geo = (page) => page.evaluate(() => { const B = (e) => e.getBoundingClientRect(), v = [...document.querySelectorAll('#chartModalInner > .slot-on:not([hidden])')], bar = document.querySelector('#chartModalInner > .subp-add'); return { main: Math.round(B(document.querySelector('#chartModalInner > .price-wrap')).height), h: v.map((e) => Math.round(B(e).height * 10) / 10), bottom: Math.round(Math.max(...v.map((e) => B(e).bottom))) <= innerHeight, over: document.documentElement.scrollWidth > innerWidth + 1, chip: v.every((e) => { const c = e.querySelector(':scope > .subp-chip'), r = B(e), q = c && B(c); return q && q.height > 10 && q.top >= r.top - 1 && q.bottom <= r.bottom + 1; }), bar: bar && !bar.hidden && bar.offsetParent ? bar.innerText.replace(/\s+/g, ' ') : '' }; });
const geoOk = (g, k) => g.h.length === k && Math.max(...g.h) - Math.min(...g.h) <= 1.5 && Math.min(...g.h) >= 36 && g.main >= Math.max(...g.h) * 3 && g.main >= (g.main + g.h.reduce((a, x) => a + x, 0)) * 0.44 && g.bottom && !g.over && g.chip && !g.bar;
const REF8 = 'td4,bm,fox3,stM,fi,tr,stF,stT', TAI8 = 'td4,ixp,fox3,ixf,ixt,ixo,ixr,ixb';   // 樓梯版一開始的 8 格：個股、加權
const BLANK = /沒有這個資料|沒有這項資料|線才有|沒有大單|還沒有資料|讀不到/;   // 格子裡寫「沒有」的那幾種字
const nameBtn = (page, i) => page.locator('#chartModalInner > .slot-on:not([hidden]) > .subp-chip .subp-name').nth(i);
async function pop(page, i){
  await nameBtn(page, i).click(); await page.waitForTimeout(150);
  const r = await page.evaluate(() => {
    const p = document.getElementById('subpPop'), out = { groups: [], cut: [], nd: [] }; let g = null;
    [...p.children].forEach((e) => { if (e.classList.contains('subp-gh')){ g = { t: e.textContent, k: [] }; out.groups.push(g); } else if (e.dataset.k){ (g || (out.groups.push(g = { t: '', k: [] }), g)).k.push(e.dataset.k); if (e.scrollWidth > e.clientWidth + 1) out.cut.push(e.textContent); if (e.classList.contains('nd') || e.classList.contains('na')) out.nd.push(e.dataset.k); } });
    const b = p.getBoundingClientRect(); out.inView = b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; return out;
  });
  await page.keyboard.press('Escape'); await page.waitForTimeout(80); return r;
}
async function pick(page, i, kind){ await nameBtn(page, i).click(); await page.waitForTimeout(120); await page.locator('#subpPop button[data-k="' + kind + '"]').click(); await page.waitForTimeout(400); }
// 攔下畫在某一格副圖上的字（canvas 上的字 DOM 讀不到）
const inked = (page, kind) => page.evaluate((kind) => {
  const el = document.querySelector('.subp-gen.slot-on[data-subp="' + kind + '"]:not([hidden])') || document.querySelector('.subp-gen[data-subp="' + kind + '"]:not([hidden])'); if (!el) return null;
  const P = CanvasRenderingContext2D.prototype, f0 = P.fillText, cv = el.querySelector('canvas'), out = [];
  P.fillText = function (t, x, y){ if (this.canvas === cv) out.push(String(t)); return f0.apply(this, arguments); };
  try { subpDrawGen(el, kind); } finally { P.fillText = f0; }
  return out.join('｜');
}, kind);
const same = (a, b, e) => Array.isArray(a) && a.length === b.length && a.every((x, i) => (x === null || x === undefined ? b[i] === null : b[i] !== null && Math.abs(x - b[i]) < (e || 1e-6)));

// ── 自己另外算一次（一根一根慢慢加，不看頁面的算法）──
function expConc(bars, bm, n){   // 最近 n 個有資料的交易日：主力合計 ÷ 成交量合計 × 100
  return bars.map((b) => {
    const k = bm.days.indexOf(b.ts.slice(0, 10)); if (k < 0 || k + 1 < n || bm.d1[k] === null) return null;
    let a = 0, v = 0; for (let j = k - n + 1; j <= k; j++){ a += bm.d1[j] || 0; const x = bars.find((y) => y.ts.slice(0, 10) === bm.days[j]); v += x ? x.volume : 0; }
    return a / v * 100;
  });
}
function expRun(vals){   // 往回數連續同方向幾根
  return vals.map((v, i) => { if (v === null) return null; if (!v) return 0; let k = 0; for (let j = i; j >= 0 && vals[j] !== null && vals[j] * v > 0; j--) k++; return v > 0 ? k : -k; });
}
const flows = (bars, bm) => { const main = bars.map((b) => { const k = bm ? bm.days.indexOf(b.ts.slice(0, 10)) : -1; return k < 0 ? null : bm.d1[k]; }), g = (f) => bars.map((b) => (b[f] === undefined ? null : b[f]));
  return [main, g('foreignNet'), g('trustNet'), bars.map((b, i) => (i && b.marginBal !== undefined && bars[i - 1].marginBal !== undefined ? b.marginBal - bars[i - 1].marginBal : null))]; };
function expSig(bars, bm){   // 四種身份 × 三條：當天買、連 3、占成交量 5%
  const F = flows(bars, bm), R = F.map(expRun);
  return bars.map((b, i) => { let up = 0, dn = 0, any = false; F.forEach((f, k) => { const v = f[i]; if (v === null) return; any = true; if (v > 0) up++; if (v < 0) dn++; if (R[k][i] >= 3) up++; if (R[k][i] <= -3) dn++; if (v / b.volume >= 0.05) up++; if (v / b.volume <= -0.05) dn++; }); return any ? [up, dn] : null; });
}
const NEW = ['cc3', 'ccl', 'sigc', 'runm', 'tt3'];

const T = {
  '個股・數字': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), '9401', '&tf=daily&kver=ref&compact=1', { chartSubpRef: NEW.join() });
    const s = await slots(page);
    check(n + '：五種新副圖都放得出來，名字看得懂', s.map((x) => x.k).join() === NEW.join() && s.map((x) => x.name).join('｜') === '主力集中度｜集中度燈號｜主力籌碼訊號｜籌碼連買標記｜寶塔線＋多空趨勢＋首4天燈', s);
    const d = await page.evaluate((ks) => ks.reduce((o, k) => { o[k] = JSON.parse(JSON.stringify(subpData(k, currentChart.bars))); return o; }, {}), NEW), bm = BM[9401], C = [10, 20, 50].map((k) => expConc(DAILY, bm, k)), N = DAILY.length;
    check(n + '：主力集中度三條線＝最近 10／20／50 個交易日主力合計 ÷ 同期成交量合計（%），不夠天數的是空的', d.cc3.c && [0, 1, 2].every((k) => same(d.cc3.c[k], C[k])) && C[2].filter((x) => x !== null).length === 60, d.cc3.c && d.cc3.c.map((x) => x.slice(-4)));
    const v = s[0] ? s[0].val : '';
    check(n + '：讀數寫三個數字，當天還沒公布就寫前一天的、前面帶日期', v.includes('12/3') && C.every((x) => v.includes(Math.abs(x[N - 2]).toFixed(1) + '%')), v);
    // 燈號：短期／中期／長期 ±10%、排列、同步
    const lamp = [[], [], [], [], []]; for (let i = 0; i < N; i++){ const c = C.map((x) => x[i]), ok = c.every((x) => x !== null); let j = i - 1; while (j > 0 && C[0][j] === null) j--; const p = C.map((x) => (j >= 0 ? x[j] : null));   // 前一個有資料的交易日
      c.forEach((x, k) => lamp[k].push(x === null ? 0 : x > 10 ? 1 : x < -10 ? -1 : 0));
      lamp[3].push(!ok ? 0 : c[0] > c[1] && c[1] > c[2] && c[2] > 0 ? 1 : c[0] < c[1] && c[1] < c[2] && c[2] < 0 ? -1 : 0);
      lamp[4].push(!ok || p.some((x) => x === null) ? 0 : c.every((x, k) => x > p[k]) ? 1 : c.every((x, k) => x < p[k]) ? -1 : 0); }
    check(n + '：集中度燈號五排（短期、中期、長期 ±10%、小蝌蚪排列、三期同步）跟自己算的一樣，而且兩個方向都出現過', d.ccl.rows && lamp.every((r, k) => same(d.ccl.rows[k], r)) && lamp.every((r) => r.includes(1) && r.includes(-1)) && same(d.ccl.v, C[0]), { cnt: lamp.map((r) => [r.filter((x) => x > 0).length, r.filter((x) => x < 0).length]) });
    const S = expSig(DAILY, bm);
    check(n + '：主力籌碼訊號＝主力、外資、投信、融資各 3 條，買的幾個、賣的幾個', same(d.sigc.v, S.map((x) => (x ? x[0] : null))) && same(d.sigc.dn, S.map((x) => (x ? x[1] : null))) && Math.max(...S.map((x) => (x ? x[0] : 0))) >= 6, { got: [d.sigc.v && d.sigc.v.slice(-5), d.sigc.dn && d.sigc.dn.slice(-5)], exp: S.slice(-5) });
    const R = flows(DAILY, bm).map(expRun);
    check(n + '：籌碼連買標記四排＝各自連續幾天（剛好 0 會斷）', d.runm.run && R.every((r, k) => same(d.runm.run[k], r)) && R[2][N - 4] === 0 && Math.abs(R[2][N - 3]) === 1, d.runm.run && d.runm.run.map((x) => x.slice(-5)));
    const tw = await page.evaluate(() => { const b = currentChart.bars, a = subpData('kcT', b), q = subpData('td4', b), t = subpData('tt3', b); return ['o', 'c', 'st', 'brk'].every((k) => JSON.stringify(a[k]) === JSON.stringify(t.tower[k])) && ['v', 'big4', 'zone'].every((k) => JSON.stringify(q[k]) === JSON.stringify(t[k])); });
    check(n + '：合併那一格的寶塔線、天燈數、首4天燈、底色，跟原本各自那一格同一份', tw);
    const b = DAILY[N - 1], tv = (s[4] || {}).val || '';
    check(n + '：合併那一格的讀數有天燈數和開高低收', /天燈數/.test(tv) && [b.open, b.high, b.low, b.close].every((x) => tv.includes(String(x))), tv);
    // 畫在圖上的東西：燈號左右兩邊的排名、三條線的顏色
    const t1 = await inked(page, 'ccl'), t2 = await inked(page, 'runm'), t3 = await inked(page, 'cc3');
    check(n + '：燈號每一排旁邊寫短期、中期、長期、排列、同步；連買標記寫主力、外資、投信、融資', ['短期', '中期', '長期', '排列', '同步'].every((x) => (t1 || '').includes(x)) && ['主力', '外資', '投信', '融資'].every((x) => (t2 || '').includes(x)), { t1, t2, t3 });
    // 顏色：把一小塊畫面讀出來，確定真的有畫（不是整格空白）
    const col = await page.evaluate(() => ['cc3', 'ccl', 'sigc', 'runm', 'tt3'].map((k) => { const c = document.querySelector('.subp-gen[data-subp="' + k + '"] canvas'), x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = {}; for (let i = 0; i < x.length; i += 4){ if (x[i + 3] < 200) continue; const r = x[i], g = x[i + 1], b = x[i + 2]; const h = r > 170 && g < 110 && b < 120 ? 'red' : g > r + 40 && g > b ? 'green' : r > g + 40 && b > g + 40 ? 'purple' : b > r + 40 && b > g + 30 ? 'blue' : r > 170 && g > 90 && b < 60 ? 'orange' : ''; if (h) s[h] = (s[h] || 0) + 1; } return s; }));
    check(n + '：真的有畫（集中度橘紫藍三條線；其他幾格紅綠都有；合併那格有寶塔紅綠和天燈柱）', col[0].orange > 40 && col[0].purple > 40 && col[0].blue > 40 && [1, 2, 3, 4].every((k) => col[k].red > 40 && col[k].green > 40), col);
    // 滑鼠指著某一根：讀數換成那一根
    const hv = await page.evaluate(() => { const vr = visibleRange(currentChart.bars.length); currentChart.hoverIndex = vr.count - 20; chartHoverOnly = false; redrawAll(); const r = [...document.querySelectorAll('.subp-gen.slot-on:not([hidden]) .subp-val')].map((e) => e.textContent), i = vr.start + vr.count - 20; currentChart.hoverIndex = null; redrawAll(); return { r, i }; });
    check(n + '：滑鼠指著哪一根就寫那一根的數字', C.every((x) => hv.r[0].includes(Math.abs(x[hv.i]).toFixed(1) + '%')) && hv.r[2].includes('買 ' + S[hv.i][0]) && hv.r[2].includes('賣 ' + S[hv.i][1]), hv);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '個股・資料不夠、沒有資料': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), '9402', '&tf=daily&kver=ref&compact=1', { chartSubpRef: NEW.join() });
    const C = [10, 20, 50].map((k) => expConc(DAILY, BM[9402], k)), d = await page.evaluate(() => JSON.parse(JSON.stringify(subpData('cc3', currentChart.bars)))), s = await slots(page), N = DAILY.length;
    check(n + '：只存了 50 天 → 50 日那條只有最後一根有，其他照樣', d.c && [0, 1, 2].every((k) => same(d.c[k], C[k])) && C[2].filter((x) => x !== null).length === 1, d.c && d.c.map((x) => x.slice(-3)));
    const t = await inked(page, 'cc3'), hv = await page.evaluate(() => { const vr = visibleRange(currentChart.bars.length); currentChart.hoverIndex = vr.count - 10; redrawAll(); const r = [...document.querySelectorAll('.subp-gen.slot-on:not([hidden]) .subp-val')].map((e) => e.textContent); currentChart.hoverIndex = null; redrawAll(); return r; });
    check(n + '：圖上寫主力從哪天開始存；50 日還沒有的那幾根寫「還不夠 50 天」，不寫 0', /2026\/09\/2/.test(t || '') && /50 ?日 還不夠 50 天/.test(hv[0]) && !/50 ?日 [+-]?0/.test(hv[0]), { t, v: hv[0] });
    for (const [code, words, what] of [['9403', '沒有', '分點那份沒有這一檔'], ['9404', '讀不到', '主力資料讀不到']]){
      await go(page, code, '&tf=daily&kver=ref&compact=1'); const a = [await inked(page, 'cc3'), await inked(page, 'ccl')], x = await slots(page);
      check(n + '：' + what + ' → 集中度兩格寫「' + words + '…」，不畫 0', a.every((y) => (y || '').includes('主力') && y.includes(words)) && !/0\.0%/.test(x[0].val + x[1].val), { a, x }); }
    // 9403：沒有主力，外資、投信、融資還是要算，讀數寫清楚少了主力
    await go(page, '9403', '&tf=daily&kver=ref&compact=1');
    const q = await page.evaluate(() => JSON.parse(JSON.stringify(subpData('sigc', currentChart.bars)))), S = expSig(DAILY, null), v = (await slots(page))[2].val, rt = await inked(page, 'runm');
    check(n + '：沒有主力的那一檔：訊號數只算外資、投信、融資，讀數寫「主力沒有資料」；連買標記那一排寫沒有資料', same(q.v, S.map((x) => (x ? x[0] : null))) && /主力沒有資料/.test(v) && /沒有這個資料/.test(rt || ''), { v, rt });
    // ETF：有外資、投信，沒有融資、主力
    await go(page, '009999', '&tf=daily&kver=ref&compact=1');
    const e = await slots(page), et = [await inked(page, 'cc3'), await inked(page, 'ccl'), await inked(page, 'runm')], eq = await page.evaluate(() => JSON.parse(JSON.stringify(subpData('sigc', currentChart.bars)))), eS = expSig(ETF, null);
    check(n + '：ETF：集中度兩格寫「沒有這個資料」，訊號數只算外資、投信，寫明少了主力、融資', et[0].includes('沒有這個資料') && et[1].includes('沒有這個資料') && same(eq.v, eS.map((x) => (x ? x[0] : null))) && /主力、融資沒有資料/.test(e[2].val), { et, v: e[2].val });
    // 分K：這四種一天才一筆
    await go(page, '9401', '&tf=m5&kver=ref&compact=1', 40); await page.evaluate((ks) => { localStorage.setItem(subpKey(), ks); subpReread(); }, NEW.join()); await page.waitForTimeout(300);
    const m = []; for (const k of NEW.slice(0, 4)) m.push(await inked(page, k)); const mt = (await slots(page))[4];
    check(n + '：分K：四種籌碼副圖寫「日線、週線、月線才有」，合併那一格照畫', m.every((x) => /日線、週線、月線才有/.test(x || '')) && !!mt && /天燈數/.test(mt.val), { m, mt });
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '週線、月線': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), '9401', '&tf=week&kver=ref&compact=1', { chartSubpRef: NEW.join() }, 40);
    const get = () => page.evaluate((ks) => ({ days: currentChart.bars.map((b) => dailyBarDay(b)), d: ks.reduce((o, k) => { o[k] = JSON.parse(JSON.stringify(subpData(k, currentChart.bars))); return o; }, {}) }), NEW.slice(0, 4));
    const bm = BM[9401], C = [10, 20, 50].map((k) => expConc(DAILY, bm, k)), last = (days, A) => days.map((d, i) => { const nx = days[i + 1] || '9999'; let v = null; DAILY.forEach((b, j) => { const x = b.ts.slice(0, 10); if (x >= d && x < nx && A[j] !== null) v = A[j]; }); return v; });
    let w = await get();
    check(n + '：週線的集中度＝用日K 算，取那一週最後一天的值（不是拿週量去算 10 週）', w.d.cc3.c && [0, 1, 2].every((k) => same(w.d.cc3.c[k], last(w.days, C[k]))) && same(w.d.ccl.v, last(w.days, C[0])), w.d.cc3.c && w.d.cc3.c.map((x) => x.slice(-3)));
    // 連買標記在週線＝連幾週（外資：每週合計同方向）
    const wk = w.days.map((d, i) => { const nx = w.days[i + 1] || '9999', xs = DAILY.filter((b) => b.ts.slice(0, 10) >= d && b.ts.slice(0, 10) < nx && b.foreignNet !== undefined); return xs.length ? xs.reduce((a, b) => a + b.foreignNet, 0) : null; }), s = await slots(page);
    check(n + '：週線的連買標記＝連幾週，讀數寫「週」', w.d.runm.run && same(w.d.runm.run[1], expRun(wk)) && /週/.test(s[3].val) && !/天/.test(s[3].val.replace('天燈', '')), { v: s[3].val, got: w.d.runm.run && w.d.runm.run[1].slice(-4) });
    await go(page, '9401', '&tf=month&kver=ref&compact=1', 8); w = await get();
    check(n + '：月線也一樣', w.d.cc3.c && [0, 1, 2].every((k) => same(w.d.cc3.c[k], last(w.days, C[k]))), w.d.cc3.c && w.d.cc3.c.map((x) => x.slice(-3)));
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '選單分組': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), '9401', '&tf=daily&kver=ref&compact=1'), s = await slots(page), g8 = await geo(page);
    check(n + '：一打開就是 8 格：前四格不變（樓梯版），後面接外資、投信和兩種連買天數；每格一樣高、有標籤有數字，主圖還是最高，不超出畫面；這樣不算自己選過（不記起來）', s.map((x) => x.k).join() === REF8 && s.every((x) => x.val) && geoOk(g8, 8) && await page.evaluate(() => localStorage.getItem('chartSubpRef') === null), { s: s.map((x) => x.k + x.val), g8 });
    const p = await pop(page, 0), g = p.groups;
    check(n + '：選單分「籌碼」「指標」兩組，標題在最前面和中間', g.length === 2 && g[0].t === '籌碼' && g[1].t === '指標', g.map((x) => x.t));
    check(n + '：籌碼那一組照參考版面的順序，我們自己多的放後面', g[0].k.join() === 'bm,cc3,ccl,sigc,runm,stM,ad,lot,fi,tr,de,mg,sh,lend,rt,stF,stT,stR,conc,force,chip', g[0] && g[0].k.join());
    check(n + '：指標那一組也是', g[1] && g[1].k.join() === 'td,dmi20,td4,fox3,kcT,kcK,kcH,power,tt3,dmi50,twr,tower,trend,lamp,mc,rsi1,rsi2,rsi3', g[1] && g[1].k.join());
    check(n + '：每個名字都放得下、選單整個在畫面裡、個股的選單沒有指數那幾種', !p.cut.length && p.inView && !g.some((x) => x.k.some((k) => /^ix/.test(k))), { cut: p.cut, inView: p.inView });
    const nm = await page.evaluate(() => { const a = SUBP_ORDER.map((k) => subpName(k)); return a.filter((x, i) => a.indexOf(x) !== i); });
    check(n + '：沒有兩種用同一個名字（以前那個「主力集中度」是逐筆大單，改名叫大單集中度）', !nm.length && await page.evaluate(() => SUBP_GEN_NAME.conc.includes('大單')), nm);
    const tip = await page.evaluate(() => ['cc3', 'ccl', 'sigc', 'runm', 'tt3'].map((k) => subpTip(k)));
    check(n + '：滑鼠說明寫清楚怎麼算（訊號那一種列出算了哪幾個）', tip.every((x) => x && x.length > 20) && ['主力', '外資', '投信', '融資', '連', '5%'].every((x) => tip[2].includes(x)), tip);
    await pick(page, 1, 'cc3'); const s2 = await slots(page);
    check(n + '：選了就換掉那一格', s2.map((x) => x.k).join() === REF8.replace('bm', 'cc3'), s2);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '加權指數': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), 'IDX_TAIEX', '&tf=daily&kver=ref&compact=1'), h0 = page.asked;
    let s = await slots(page);
    { const g8 = await geo(page); check(n + '：一打開就是 8 格，主力進出、外資現貨、投信現貨都在裡面，每格都有數字、一樣高，主圖還是最高', s.length === 8 && ['ixp', 'ixf', 'ixt'].every((k) => s.some((x) => x.k === k && /億/.test(x.val))) && s.every((x) => x.val) && geoOk(g8, 8), { s, g8 }); }
    check(n + '：個股放主力、連買天數的那兩格，加權自動換成「主力進出」「外資現貨」，其他兩格不變；個股才有的不帶過來，後面補整個市場的其他幾種；這樣不算自己選過（不記起來）', s.map((x) => x.k).join() === TAI8 && s[1].name === '主力進出（億元）' && await page.evaluate(() => LSP('chartSubpRefX') === null), s);
    { const P = mktOf('tse'), q = await page.evaluate(() => { const d = subpData('ixp', currentChart.bars); return { v: d.v, line: d.line }; }); let t = 0, on = false; const cu = P.map((x) => { if (x !== null){ t += x; on = true; } return on ? t : null; });
      check(n + '：主力進出＝上市那一份，重疊的日子用全市場的、更早的用舊的那份，線＝累計，今天還沒有是空的', same(q.v, P) && same(q.line, cu) && q.v[259] === null && q.v[160] === null && q.v[161] !== null, { tail: q.v && q.v.slice(-4) });
      check(n + '：主力進出的讀數：日期、買超或賣超幾億、累計', s[1].val.includes('12/3') && s[1].val.includes((P[258] > 0 ? '買超 ' : '賣超 ') + Math.abs(P[258]).toFixed(1) + ' 億') && /累計/.test(s[1].val), s[1].val); }
    await page.evaluate(() => { localStorage.setItem('chartSubpRefX', 'td4,de,fox3'); subpReread(); }); await page.waitForTimeout(300);
    check(n + '：自己放了指數沒有的籌碼 → 寫「指數沒有」，並且告訴人可以換成主力進出、外資現貨', /指數沒有.*主力進出、外資現貨/.test(await inked(page, 'de') || ''), await inked(page, 'de'));
    await page.evaluate(() => { localStorage.setItem('chartSubpRefX', 'td4,bm,fox3,stM'); subpReread(); }); await page.waitForTimeout(300); s = await slots(page);
    check(n + '：以前在指數自己排的那一串有主力、連買天數 → 一樣換成主力進出、外資現貨，後面湊滿 8 格，存著的那一串不改', s.map((x) => x.k).join() === TAI8 && await page.evaluate(() => localStorage.getItem('chartSubpRefX') === 'td4,bm,fox3,stM'), s);
    await page.evaluate(() => { localStorage.setItem('chartSubpRefX', 'td4,bm,fox3,stM,+8'); subpReread(); }); await page.waitForTimeout(300); s = await slots(page);
    check(n + '：改過的（最後有 +8）就照那四格，不再往後湊', s.map((x) => x.k).join() === 'td4,ixp,fox3,ixf', s);
    await page.evaluate(() => { localStorage.removeItem('chartSubpRefX'); subpReread(); }); await page.waitForTimeout(300);
    const p = await pop(page, 1), g = p.groups[0] || { k: [] };
    check(n + '：選單「籌碼」那一組最前面是指數的七種（主力進出排第一）；個股才有的（外資買賣超、融資、大戶…）不列；名字都放得下', p.groups.length === 2 && g.k.slice(0, 7).join() === 'ixp,ixf,ixt,ixo,ixr,ixb,ixm' && !['bm', 'stM', 'fi', 'tr', 'de', 'mg', 'sh', 'lot', 'cc3', 'sigc'].some((k) => g.k.includes(k)) && !p.cut.length, p);
    await pick(page, 3, 'ixt'); await page.waitForTimeout(300); await pick(page, 1, 'ixf'); s = await slots(page);
    const saved = await page.evaluate(() => [LSP('chartSubpRef'), LSP('chartSubpRefX')]);
    check(n + '：換成外資現貨、投信現貨，名字寫億元；指數自己記一串，個股的那一串沒有被動到', s.map((x) => x.k).join() === 'td4,ixf,fox3,ixt,ixp,ixo,ixr,ixb' && s[1].name === '外資現貨買賣超（億元）' && s[3].name === '投信現貨買賣超（億元）' && saved[0] === null && saved[1] === 'td4,ixf,fox3,ixt,ixp,ixo,ixr,ixb', { s, saved });
    const by = new Map(CHIPS.map((r) => [r.d, r])), N = TWII.length, get = (f) => TWII.map((b) => { const r = by.get(b.ts.slice(0, 10)); return r ? f(r) : null; });
    const all = await page.evaluate(async () => { subpNoData('ixb'); await new Promise((r) => setTimeout(r, 500)); return ['ixf', 'ixt', 'ixo', 'ixr', 'ixb', 'ixm'].reduce((o, k) => { delete currentChart.subpCache.m[k]; o[k] = JSON.parse(JSON.stringify(subpData(k, currentChart.bars))); return o; }, {}); });
    const cum = (A) => { let t = 0, on = false; return A.map((x) => { if (x !== null){ t += x; on = true; } return on ? t : null; }); };
    const F = get((r) => r.sf), I = get((r) => r.st), C1 = CHIPS[0], prev = (f) => get((r) => { const k = CHIPS.indexOf(r); return k ? f(r) - f(CHIPS[k - 1]) : null; });
    check(n + '：外資、投信現貨＝那一天的億元數，線＝累計，最早 160 天前開始有、今天還沒公布是空的', same(all.ixf.v, F) && same(all.ixt.v, I) && same(all.ixf.line, cum(F)) && all.ixf.v[N - 1] === null && all.ixf.v[99] === null && all.ixf.v[100] === C1.sf, { tail: all.ixf.v && all.ixf.v.slice(-3) });
    check(n + '：外資期貨＝淨未平倉口數（線）和每天增減（柱）', same(all.ixo.line, get((r) => r.f)) && same(all.ixo.v.slice(101), prev((r) => r.f).slice(101)), { l: all.ixo.line && all.ixo.line.slice(-3) });
    check(n + '：散戶多空比＝小台（柱）、微台（線）', same(all.ixr.v, get((r) => r.mq)) && same(all.ixr.v2, get((r) => r.tq)), { v: all.ixr.v && all.ixr.v.slice(-3) });
    const tx = new Map(TXF.map((b) => [b.ts.slice(0, 10), b.close]));
    check(n + '：基差＝台指期日盤收盤 − 加權收盤，兩邊都有的那幾天才有（台指期只有半年）', same(all.ixb.v, get((r) => (tx.has(r.d) ? tx.get(r.d) - r.t : null)), 1e-4) && all.ixb.v.filter((x) => x !== null).length === 124, { v: all.ixb.v && all.ixb.v.slice(-3) });
    check(n + '：融資餘額＝上市那一份（億元），柱＝每天增減', same(all.ixm.line, get((r) => r.m)) && same(all.ixm.v.slice(101), prev((r) => r.m).slice(101), 1e-4), { l: all.ixm.line && all.ixm.line.slice(-3) });
    const L = CHIPS[CHIPS.length - 1];
    check(n + '：讀數寫億元、買超賣超，今天還沒有就寫前一天的、帶日期', s[1].val.includes('12/3') && s[1].val.includes((L.sf > 0 ? '買超 ' : '賣超 ') + Math.abs(L.sf).toFixed(1) + ' 億') && /累計/.test(s[1].val), s[1].val);
    check(n + '：圖上寫從哪一天開始有', (await inked(page, 'ixf') || '').includes(C1.d.replace(/-/g, '/')), await inked(page, 'ixf'));
    await page.evaluate(() => { localStorage.setItem('chartSubpRefX', 'ixo,ixr,ixb,ixm'); subpReread(); }); await page.waitForTimeout(400); s = await slots(page);
    const pr = CHIPS[CHIPS.length - 2], bs = tx.get(L.d) - L.t;
    check(n + '：外資期貨寫口數、散戶多空比寫小台和微台、基差寫正（逆）價差、融資餘額寫億', s[0].val.includes(Math.abs(L.f).toLocaleString('en-US') + '</b> 口'.replace('</b>', '')) && s[0].val.includes(Math.abs(L.f - pr.f).toLocaleString('en-US')) && s[1].val.includes('小台') && s[1].val.includes(Math.abs(L.mq).toFixed(1) + '%') && s[1].val.includes('微台') && s[1].val.includes(Math.abs(L.tq).toFixed(1) + '%') && s[2].val.includes(Math.abs(bs).toFixed(1)) && s[2].val.includes(bs > 0 ? '正價差' : '逆價差') && s[3].val.includes(L.m.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })) && s[3].val.includes('億'), s.map((x) => x.val));
    // 週線：買賣超整週加起來，餘額、多空比、基差取那一週最後一天
    await go(page, 'IDX_TAIEX', '&tf=week&kver=ref&compact=1', 40);
    const w = await page.evaluate(async () => { ['ixf', 'ixb', 'ixp'].forEach((k) => subpNoData(k)); await new Promise((r) => setTimeout(r, 500)); currentChart.subpCache = null; return { days: currentChart.bars.map((b) => dailyBarDay(b)), f: subpData('ixf', currentChart.bars).v, o: subpData('ixo', currentChart.bars).line, r: subpData('ixr', currentChart.bars).v, b: subpData('ixb', currentChart.bars).v, p: subpData('ixp', currentChart.bars).v }; });
    const inWk = (i) => CHIPS.filter((r) => r.d >= w.days[i] && r.d < (w.days[i + 1] || '9999')), full = (i) => w.days[i] >= CHIPS[0].d, lastOf = (f) => w.days.map((d, i) => { const a = inWk(i).map(f).filter((x) => x !== null); return a.length ? a[a.length - 1] : null; });
    check(n + '：週線：買賣超整週加總，未平倉、多空比、基差取那一週最後一天', same(w.f, w.days.map((d, i) => (full(i) && inWk(i).length ? inWk(i).reduce((a, r) => a + r.sf, 0) : null)), 1e-4) && same(w.o, lastOf((r) => r.f)) && same(w.r, lastOf((r) => r.mq)) && same(w.b, lastOf((r) => (tx.has(r.d) ? tx.get(r.d) - r.t : null)), 1e-4), { f: w.f.slice(-3), o: w.o && w.o.slice(-3) });
    { const P = mktOf('tse'), at0 = P.findIndex((x) => x !== null), want = w.days.map((d, i) => { const a = DAYS.map((q, j) => j).filter((j) => DAYS[j] >= d && DAYS[j] < (w.days[i + 1] || '9999') && P[j] !== null); return d >= DAYS[at0] && a.length ? a.reduce((t, j) => t + P[j], 0) : null; });
      check(n + '：主力進出週線＝整週加總', same(w.p, want, 1e-4), { p: w.p.slice(-3), want: want.slice(-3) }); }
    // 換回個股：還是個股那一串；個股不會去問期交所那份
    const h1 = page.asked; await go(page, '9401', '&tf=daily&kver=ref&compact=1'); s = await slots(page); const h2 = page.asked;
    check(n + '：換回個股還是個股自己那幾格，而且不會去問指數的資料', s.map((x) => x.k).join() === REF8 && h1 === h2, { s, h1, h2 });
    // 分K：寫「日線才有」，不留白
    await go(page, 'IDX_TAIEX', '&tf=m5&kver=ref&compact=1', 40); await page.evaluate(() => { localStorage.setItem(subpKey(), 'ixf,td4'); subpReread(); }); await page.waitForTimeout(300);
    check(n + '：分K：寫日線、週線、月線才有', /日線、週線、月線才有/.test(await inked(page, 'ixf') || ''), await inked(page, 'ixf'));
    // 其他版本（沒選過的）也是 8 格，整個市場的那三種都在，沒有一格是個股才有的
    { const V = {}; for (const v of ['boll', 'wen', 'v1', 'rsi']){ await go(page, 'IDX_TAIEX', '&tf=daily&compact=1&kver=' + v); V[v] = { k: (await slots(page)).map((x) => x.k), g: await geo(page) }; }
      const own = await page.evaluate(() => SUBP_GRP[0][1].filter((k) => k !== 'ad')); check(n + '：布林版、蔡老師版、第一版、RSI 版一打開也是 8 格，都有主力進出、外資現貨、投信現貨，沒有個股才有的籌碼', Object.values(V).every((x) => x.k.length === 8 && ['ixp', 'ixf', 'ixt'].every((k) => x.k.includes(k)) && !x.k.some((k) => own.includes(k)) && geoOk(x.g, 8)), V); }
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '櫃買、台指期、國際指數': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), 'IDX_OTC', '&tf=daily&kver=ref&compact=1', { chartSubpRefO: 'ixf,ixt,ixm,ixo' });
    let s = await slots(page), p = await pop(page, 0);
    const by = new Map(OI.days.map((d, i) => [d, i])), col = (A) => OTC.map((b) => { const i = by.get(b.ts.slice(0, 10)); return i === undefined ? null : A[i]; }), cm = new Map(CHIPS.map((r) => [r.d, r.mo]));
    const d = await page.evaluate(() => ['ixf', 'ixt', 'ixm'].map((k) => subpData(k, currentChart.bars)).map((x) => ({ v: x.v, line: x.line })));
    const op = await page.evaluate(async () => { subpNoData('ixp'); await new Promise((r) => setTimeout(r, 500)); delete currentChart.subpCache.m.ixp; return subpData('ixp', currentChart.bars).v; });
    check(n + '：櫃買的主力進出＝上櫃那一份', same(op, mktOf('otc')), op && op.slice(-3));
    check(n + '：櫃買有外資、投信現貨和融資餘額，數字是上櫃那一份；沒有的（期貨、多空比、基差）不出現在選單也不佔格子', s.map((x) => x.k).join() === 'ixf,ixt,ixm' && same(d[0].v, col(OI.f)) && same(d[1].v, col(OI.t)) && same(d[2].line, OTC.map((b) => (cm.has(b.ts.slice(0, 10)) ? cm.get(b.ts.slice(0, 10)) : null))) && p.groups[0].k.filter((k) => /^ix/.test(k)).join() === 'ixp,ixf,ixt,ixm', { s, g: p.groups[0] });
    // 櫃買自己記一串（鍵尾 O）：還沒選過就照加權那一串的格數；加權有、櫃買沒有的（期貨、多空比、基差）空出來的位置補指標，不會只剩幾格
    await page.evaluate(() => { localStorage.removeItem('chartSubpRefO'); localStorage.setItem('chartSubpRefX', 'ixp,td4,fox3,ixf,ixt,ixo,ixr,ixb,+8'); }); await go(page, 'IDX_OTC', '&tf=daily&kver=ref&compact=1');
    { const o8 = (await slots(page)).map((x) => x.k); check(n + '：在加權改過 8 格 → 櫃買一樣 8 格，加權那一串不動', o8.length === 8 && ['ixp', 'td4', 'fox3', 'ixf', 'ixt'].every((k) => o8.includes(k)) && !o8.some((k) => ['ixo', 'ixr', 'ixb'].includes(k)) && await page.evaluate(() => localStorage.getItem('chartSubpRefO') === null && localStorage.getItem('chartSubpRefX') === 'ixp,td4,fox3,ixf,ixt,ixo,ixr,ixb,+8'), o8); }
    await page.evaluate(() => { localStorage.setItem('chartSubpRefO', 'ixf,ixt,ixm,ixo,+8'); localStorage.removeItem('chartSubpRefX'); });
    otcMode = 'empty'; await go(page, 'IDX_OTC', '&tf=daily&kver=ref&compact=1'); const t1 = await inked(page, 'ixf'); s = await slots(page);
    otcMode = 'bad'; await go(page, 'IDX_OTC', '&tf=daily&kver=ref&compact=1'); const t2 = await inked(page, 'ixf'); otcMode = 'ok';
    check(n + '：上櫃那份還沒開始存 → 寫「還沒有資料」；讀不到 → 寫「讀不到」；其他格照畫、選單不會壞', /還沒有/.test(t1 || '') && /讀不到/.test(t2 || '') && /億/.test(s[2].val), { t1, t2, s });
    const ms = async (m) => { mktMode = m; await page.evaluate(() => localStorage.setItem('chartSubpRefO', 'ixp,ixf')); await go(page, 'IDX_OTC', '&tf=daily&kver=ref&compact=1'); const t = await inked(page, 'ixp'), v = await page.evaluate(() => subpData('ixp', currentChart.bars).v.filter((x) => x !== null).length); return [t || '', v]; };
    const me = await ms('empty'), mb = await ms('bad'), mn = await ms('now'); mktMode = 'ok';
    check(n + '：主力進出那份還沒有 → 寫「還沒有資料」；讀不到 → 寫「讀不到」；只有全市場那份 → 照畫那 40 天、圖上寫從哪天開始', /還沒有/.test(me[0]) && /讀不到/.test(mb[0]) && mn[1] === 40 && mn[0].includes(MKT.now.days[0].replace(/-/g, '/')), { me, mb, mn });
    await go(page, 'IDX_OTC', '&tf=daily&kver=boll&compact=1'); { const o8 = (await slots(page)).map((x) => x.k), g8 = await geo(page); check(n + '：櫃買沒選過的版本一打開也是 8 格：主力進出、外資、投信現貨、融資餘額都在，沒有的（期貨、多空比、基差）不佔格子', o8.length === 8 && ['ixp', 'ixf', 'ixt', 'ixm'].every((k) => o8.includes(k)) && !o8.some((k) => ['ixo', 'ixr', 'ixb', 'bm', 'stM', 'fi', 'tr', 'mg'].includes(k)) && geoOk(g8, 8), { o8, g8 }); }
    await page.evaluate(() => localStorage.setItem('chartSubpRefX', 'ixf,ixt,ixm,ixo')); await go(page, 'IDX_TXF', '&tf=daily&kver=ref&compact=1', 60); p = await pop(page, 0);
    check(n + '：台指期近月的選單有外資期貨、散戶多空比、基差', p.groups[0].k.filter((k) => /^ix/.test(k)).join() === 'ixo,ixr,ixb', p.groups[0]);
    await go(page, 'IDX_SOX', '&tf=daily&kver=ref&compact=1'); p = await pop(page, 0); await page.evaluate((ks) => { localStorage.setItem(subpKey(), ks); subpReread(); }, NEW.join()); await page.waitForTimeout(300);
    const t = []; for (const k of NEW.slice(0, 4)) t.push(await inked(page, k)); const tt = (await slots(page))[4];
    check(n + '：國際指數：沒有指數籌碼那幾種；籌碼那四種寫「沒有這個資料」，合併那一格照畫', !p.groups.some((g) => g.k.some((k) => /^ix/.test(k))) && t.every((x) => /沒有這個資料/.test(x || '')) && !!tt && /天燈數/.test(tt.val), { t, tt });
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '沒有籌碼的：股票期貨、國際指數、美股': async (br, n) => {   // 2027-01-02：個股那一串的主力、外資…帶過來會整排空白 → 換成指標，自己另外記一串（鍵尾 U）
    const Q = '&tf=daily&kver=ref&compact=1', mine = 'bm,stM,fi,stF,tr,mg,cc3,runm', { context, page, errors } = await open(br, PC(1900, 940), 'IDX_CDF', Q, { chartSubpRef: mine }, 60), own = await page.evaluate(() => SUBP_GRP[0][1].filter((k) => k !== 'ad'));   // 收集派發沒有家數時用量價估，不算
    const raw = () => page.evaluate(() => ['', 'X', 'U', 'M', 'MU'].map((x) => localStorage.getItem('chartSubpRef' + x) || '').join('|')), ks = async () => (await slots(page)).map((x) => x.k).join(), noChip = (a) => !a.split(',').some((k) => own.includes(k) || /^ix/.test(k));
    const re = async (kv) => { await page.evaluate((kv) => { Object.entries(kv).forEach(([k, v]) => (v === null ? localStorage.removeItem('chartSubpRef' + k) : localStorage.setItem('chartSubpRef' + k, v))); subpReread(); }, kv); await page.waitForTimeout(300); return ks(); };   // 換存著的那一串、重讀
    for (const [c, nm] of [['IDX_CDF', '股票期貨'], ['IDX_SOX', '國際指數'], ['IDX_US0ZZQ', '美股']]){
      if (c !== 'IDX_CDF') await go(page, c, Q, 60); const a = await slots(page), g = await geo(page), t = []; for (const x of a) t.push(await inked(page, x.k));
      check(n + '：' + nm + '：個股那一串 8 格全是籌碼 → 這裡 8 格全換成指標，每一格都有圖有數字，沒有一格寫「沒有這個資料」；一樣高、主圖還是最高；不記起來', a.length === 8 && noChip(a.map((x) => x.k).join()) && a.every((x) => x.val) && t.every((x) => x && !BLANK.test(x)) && geoOk(g, 8) && await raw() === mine + ',+8||||', { a, t, g, raw: await raw() });
    }
    // 在這裡換一格、關一格：只記在自己那一串
    const k0 = await ks(); await pick(page, 0, 'kcK'); await page.locator('#chartModalInner > .slot-on:not([hidden]) [data-subp-x]').nth(1).click(); await page.waitForTimeout(400); const k1 = await ks(), r1 = await raw(), want = ['kcK'].concat(k0.split(',').slice(2)).join();
    await go(page, 'IDX_CDF', Q, 60); const k2 = await ks(), sy = await page.evaluate(() => [subpKey(), CSYNC.re.test('chartSubpRefU')].join()); await go(page, '9401', Q); const k3 = await ks(); await go(page, 'IDX_TAIEX', Q); const k4 = await ks();
    check(n + '：在美股換一格、關一格 → 記在自己那一串（鍵尾 U，會跨裝置同步），關掉的不會自己長回來，股票期貨也照這一串；個股、加權那兩串都沒動到', k1 === want && k1.split(',').length === 7 && r1 === mine + ',+8||' + want + ',+8||' && k2 === want && sy === 'chartSubpRefU,true' && k3 === mine && k4.split(',').length === 8 && ['ixp', 'ixf', 'ixt'].every((k) => k4.split(',').includes(k)), { k0, k1, r1, k2, sy, k3, k4 });
    await go(page, 'IDX_SOX', Q); await page.locator('#chartModalInner > .slot-on:not([hidden])').last().locator('[data-subp-plus]').click(); await page.waitForTimeout(400); const k5 = await ks();
    check(n + '：還沒滿 8 格：最下面那一格的名字旁邊有 ＋，按了多一格，加的也是指標（不是空白的籌碼）', k5.split(',').length === 8 && k5.startsWith(want + ',') && noChip(k5) && !BLANK.test(await inked(page, k5.split(',')[7]) || '') && await page.evaluate(() => [...document.querySelectorAll('.subp-chip [data-subp-plus]')].every((b) => b.hidden)), { k5 });
    const k6 = await re({ U: null, '': 'bm,kcT,stM,+8' }), k7 = await re({ '': 'bm,kcT,stM' });
    check(n + '：個股自己改成三格的 → 這裡也是三格；個股是以前存的（沒有 +8）→ 這裡也湊滿 8 格；兩種都把籌碼那兩格換成指標', k6.split(',').length === 3 && k6.startsWith('kcT,') && noChip(k6) && k7.split(',').length === 8 && k7.startsWith('kcT,') && noChip(k7), { k6, k7 });
    const V = {}; for (const v of ['boll', 'wen', 'v1', 'rsi']){ await go(page, 'IDX_SOX', '&tf=daily&compact=1&kver=' + v); V[v] = [await ks(), await geo(page)]; }
    check(n + '：其他四個版本沒選過的：一打開也是 8 格，沒有個股才有的籌碼', Object.values(V).every(([a, g]) => a.split(',').length === 8 && noChip(a) && geoOk(g, 8)), V);
    // 分K：照自己日線那一串；加權那一串怎麼排都不關它的事
    const M = '&tf=m5&kver=ref&compact=1'; await go(page, 'IDX_SOX', M, 40); const m1 = await re({ '': null, U: 'twr,kcK,dmi50,+8' }), m2 = await re({ U: null, X: 'td4,ixp,+8' });
    check(n + '：分K：照自己日線選的那三格', m1 === 'twr,kcK,dmi50', m1);
    check(n + '：分K：在加權改成兩格 → 國際指數、股票期貨、美股的分K 不跟著變，還是 8 格', m2.split(',').length === 8 && noChip(m2), m2);
    // 設定裡「恢復預設」勾了副圖：這張圖照的那一串要清掉
    await go(page, 'IDX_SOX', Q); const d0 = await re({ U: 'twr,kcK,+8' });
    await page.evaluate(() => { const p = document.getElementById('maControls'); if (p.hidden) document.getElementById('cmSettingsToggle').click(); renderSettingsPanel(); const q = (x) => document.querySelector('#maControls ' + x); q('[data-cset="reset"]').click(); q('[data-kind="cset-subp"]').click(); q('[data-cset="reset-yes"]').click(); }); await page.waitForTimeout(800); const d1 = await page.evaluate(() => subpList().join());
    check(n + '：設定的「恢復預設」勾了「副圖也一起恢復」→ 這裡也回到一開始的 8 格', d0 === 'twr,kcK' && d1.split(',').length === 8 && noChip(d1), { d0, d1, raw: await raw() });
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '分K 一打開也是 8 格': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), '9401', '&tf=m5&kver=boll&compact=1', null, 40), R = {};
    for (const [nm, c, v] of [['個股布林版', '9401', 'boll'], ['個股樓梯版', '9401', 'ref'], ['加權樓梯版', 'IDX_TAIEX', 'ref'], ['台指期布林版', 'IDX_TXF', 'boll']]){ await go(page, c, '&tf=m5&compact=1&kver=' + v, 40); const a = await slots(page), t = {}; for (const x of a) t[x.k] = await inked(page, x.k); R[nm] = { k: a.map((x) => x.k).join(), t, g: await geo(page) }; }
    for (const nm of Object.keys(R)) check(n + '：' + nm + '：8 格一樣高、主圖還是最高，沒有一格是「日線、週線、月線才有」的', R[nm].k.split(',').length === 8 && geoOk(R[nm].g, 8) && !Object.values(R[nm].t).some((x) => /線才有/.test(x || '')), R[nm]);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '手機、iPad 自己選': async (br, n) => {
    const OLD = ['tower', 'trend', 'force', 'power', 'lamp', 'chip', 'mc', 'rsi1', 'rsi2', 'rsi3'];
    const look = (page) => page.evaluate(() => { const H = (e) => Math.round(e.getBoundingClientRect().height), pw = document.querySelector('.price-wrap'); return { on: [...document.querySelectorAll('#chartModalInner > .subp-gen')].filter((e) => !e.hidden && e.offsetParent).map((e) => ({ k: e.dataset.subp, name: e.querySelector('.subp-name').textContent, val: e.querySelector('.subp-val').textContent, h: H(e), cv: H(e.querySelector('canvas')) })), main: H(pw), over: document.documentElement.scrollWidth > innerWidth + 1, bottom: Math.max(...[...document.querySelectorAll('#chartModalInner > .subp-gen, #chartModalInner > .ind-panel-block')].filter((e) => !e.hidden && e.offsetParent).map((e) => e.getBoundingClientRect().bottom)) <= innerHeight + 1 }; });
    const openSet = async (page) => { await page.evaluate(() => { const p = document.getElementById('maControls'); if (p.hidden){ renderSettingsPanel(); document.getElementById('cmSettingsToggle').click(); } }); await page.waitForTimeout(150); };
    const openPop = async (page) => { await openSet(page); await page.locator('#maControls [data-sbm-open]').click(); await page.waitForTimeout(200); };
    const tap = async (page, k) => { await page.locator('#subpPop button[data-k="' + k + '"]').click(); await page.waitForTimeout(450); };
    const menu = (page) => page.evaluate(() => { const out = []; [...document.getElementById('subpPop').children].forEach((e) => { if (e.classList.contains('subp-gh')) out.push([e.textContent]); else if (e.dataset.k) out[out.length - 1].push(e.dataset.k); }); const b = document.getElementById('subpPop').getBoundingClientRect(); return { g: out, inView: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, cut: [...document.querySelectorAll('#subpPop button')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent) }; });
    const { defaultBrowserType, ...ip } = devices['iPhone 13'], { context, page, errors } = await open(br, { ...ip, viewport: { width: 390, height: 560 } }, '9401', '&tf=daily&kver=boll&compact=1&mobile=1', { chartSubpBoll: 'fi,tr', chartSubpMob: '' });   // ''＝以前自己全部關掉的，照舊空著；一打開就 8 格的在下一段
    const before = await page.evaluate(() => document.querySelectorAll('.subp-gen,.subp-chip,#subpPop').length), m0 = await look(page);
    await openPop(page);
    const mu = await menu(page), pc = await page.evaluate(() => SUBP_GRP), fit = (ks) => ks.filter((k) => k !== 'lend').join();   // 借券只有電腦有（sub_lend_check.js 另外看手機、iPad 沒有）
    check(n + ' 手機：以前全部關掉的照舊一格都沒有，設定裡有「副圖（自己選）」，打開是跟電腦同一份、同樣順序的「籌碼」「指標」兩組', before === 0 && mu.g.length === 2 && mu.g.every((g, i) => g[0] === pc[i][0] && fit(g.slice(1)) === fit(pc[i][1])), { before, mu, pc });
    check(n + ' 手機：選單整個在畫面裡、名字沒有被切掉', mu.inView && !mu.cut.length, mu);
    await tap(page, 'cc3'); await tap(page, 'fi'); await tap(page, 'ccl');
    const m1 = await look(page), st = await page.evaluate(() => [LSP('chartSubpMob'), LSP('chartSubpBoll'), !document.getElementById('subpPop').hidden]);
    check(n + ' 手機：點三種就在下面多三格（照點的順序），有字有圖、主圖還是最大、全部不用捲；另外記一串、電腦那一串沒動；選單還開著可以繼續點', m1.on.map((x) => x.k).join() === 'cc3,fi,ccl' && m1.on.every((x) => x.val && x.cv >= 30) && m1.main > Math.max(...m1.on.map((x) => x.h)) * 1.5 && m1.bottom && !m1.over && st.join() === "cc3,fi,ccl,fi,tr,true", { m1, st });
    await tap(page, 'cc3'); await tap(page, 'tower'); const m2 = await look(page), tw = await page.evaluate(() => [kitPrefs().tower, document.getElementById('kitTowerWrap').hidden]);
    check(n + ' 手機：再點一次就拿掉；原本就有的副圖（量能柱）在同一份選單裡也能開關', m2.on.map((x) => x.k).join() === 'fi,ccl' && tw[0] === false && tw[1] === true, { m2, tw });
    const mgOf = () => page.evaluate(() => { const b = document.querySelector('#subpPop button[data-k="mg"]'); return { dis: b.disabled, t: b.title }; }), vis = []; let open7 = null;
    for (const k of ['tr', 'runm', 'bm', 'td', 'fox3', 'td4']){ if (k === 'td4') open7 = await mgOf(); await tap(page, k); vis.push((await look(page)).on.some((x) => x.k === k)); }
    const m8 = await look(page), full = Object.assign(await mgOf(), { list: await page.evaluate(() => subpList().join()), note: await page.evaluate(() => (document.querySelector('#subpPop .sbm-note') || {}).textContent || '') });
    check(n + ' 手機：最多 8 格，每點一種馬上看得到；滿了（從設定打開的）其他的點不下去、寫原因；畫面一次放不下的用翻的，不擠主圖', vis.every(Boolean) && full.list === 'fi,ccl,tr,runm,bm,td,fox3,td4' && !open7.dis && full.dis && /最多 8 格/.test(full.t) && /已經選了 8 格/.test(full.note) && m8.on.length >= 3 && m8.on.length < 8 && m8.main > Math.max(...m8.on.map((x) => x.h)) * 2 && m8.bottom, { vis, open7, full, m8 });
    await page.locator('#subpPop [data-act="done"]').click(); await page.waitForTimeout(150); const shut = m8.on[0].k, left = full.list.split(',').filter((k) => k !== shut).join(); await page.locator('#chartModalInner > .subp-gen:not([hidden]) [data-subp-x]').first().click(); await page.waitForTimeout(400);
    const x1 = await page.evaluate(() => [document.getElementById('subpPop').hidden, subpList().join(), localStorage.getItem('chartSubpMob'), [...document.querySelectorAll('#chartModalInner > .subp-gen:not([hidden])')].map((e) => e.dataset.subp).join()]); await go(page, '9401', '&tf=daily&kver=boll&compact=1&mobile=1'); const x2 = await page.evaluate(() => subpList().join());
    check(n + ' 手機：「好了」收起選單，格子上的 ✕ 關掉那一格，重開也不會自己長回來', x1[0] && x1[1] === left && x1[2] === left + ',+8' && !x1[3].split(',').includes(shut) && x2 === left, { shut, x1, x2 });
    await page.evaluate(() => { localStorage.setItem('chartSubpMob', 'fi,de,td,+8'); }); await go(page, '9401', '&tf=m5&kver=boll&compact=1&mobile=1'); const m5 = await look(page);
    check(n + ' 手機分K：只有日線才有的先收起來，補分K 也有的（一樣三格、不留空格），回日線又回來', m5.on.map((x) => x.k).join() === 'td,td4,fox3' && m5.on.every((x) => x.val), m5);
    await go(page, '9401', '&tf=week&kver=boll&compact=1&mobile=1', 40); const wk = await look(page), de = await page.evaluate(() => { const b = currentChart.bars, d = subpData('de', b); return [d.v[b.length - 2], b[b.length - 2].dealerNet]; });
    check(n + ' 手機週線：三格都在；自營商是整週加總（5 天 × 30 張），原本那一欄沒有動', wk.on.map((x) => x.k).join() === 'fi,de,td' && de[0] === 150 && de[1] === 30, { wk, de });
    check(n + ' 手機：沒有程式錯誤', !errors.length, errors);
    await go(page, 'IDX_TAIEX', '&tf=daily&kver=boll&compact=1&mobile=1'); await openPop(page); const mi = await menu(page), i0 = await look(page); await tap(page, 'ixt'); const ix = await look(page), il = await page.evaluate(() => subpList().join());
    check(n + ' 手機加權指數：個股開著外資買賣超的，這裡是外資現貨，自營商指數沒有 → 補主力進出（一樣三格）；選單有投信現貨，點了就畫出來；另外記（個股那一串沒動）', mi.g[0].slice(1, 8).join() === 'ixp,ixf,ixt,ixo,ixr,ixb,ixm' && i0.on.map((x) => x.k).join() === 'ixf,td,ixp' && ['ixp', 'ixf'].every((k) => i0.on.some((x) => x.k === k && /億/.test(x.val))) && ix.on.some((x) => x.k === 'ixt' && /億/.test(x.val)) && il === 'ixf,td,ixp,ixt' && await page.evaluate(() => LSP('chartSubpMob') === 'fi,de,td' && LSP('chartSubpMobX') === 'ixf,td,ixp,ixt'), { mi, i0, ix, il });
    const sy = await page.evaluate(async () => { const g0 = chartFullGen, w = () => new Promise((r) => setTimeout(r, 200)); localStorage.setItem('chartSubpBoll', 'mg,sh'); subpReread(); await w(); const g1 = chartFullGen; localStorage.setItem('chartSubpMobX', 'ixm,+8'); subpReread(); await w(); return { pc: g1 - g0, mob: chartFullGen - g1, on: [...document.querySelectorAll('#chartModalInner > .subp-gen:not([hidden])')].map((e) => e.dataset.subp).join() }; });
    check(n + ' 手機：別台電腦換副圖同步過來不重畫；別支手機換的才跟著換', sy.pc === 0 && sy.mob > 0 && sy.on === 'ixm', sy);
    await context.close();
    { const { defaultBrowserType: _d, ...pad } = devices['iPad Pro 11 landscape'], o = await open(br, pad, '9401', '&tf=daily&kver=wen&compact=1'), b0 = await o.page.evaluate(() => document.querySelectorAll('.subp-gen,.subp-chip,#subpPop').length);
      const p8 = await look(o.page), a8 = await o.page.evaluate(() => [subpList().join(), document.querySelector('#chartModalInner > .subp-add').innerText.replace(/\s+/g, ' '), localStorage.getItem('chartSubpMob')]);
      check(n + ' iPad：一打開就選好 8 種（原本的副圖照舊），放不下的用「副圖 1／8 ▲ ▼」翻；不超出畫面；不記起來', b0 > 0 && a8[0].split(',').length === 8 && a8[1].startsWith('副圖 1') && /／8/.test(a8[1]) && a8[2] === null && p8.on.length >= 1 && p8.on.every((x) => x.val && x.h >= 50) && p8.main > Math.max(...p8.on.map((x) => x.h)) * 2 && p8.bottom && !p8.over, { b0, a8, p8 });
      await openPop(o.page); const g = await menu(o.page), t = await o.page.evaluate(() => ['tower', 'trend', 'rsi1'].map((k) => { const b = document.querySelector('#subpPop button[data-k="' + k + '"]'); return b ? b.classList.contains('cur') : null; })); await o.page.locator('#subpPop [data-act="done"]').click(); await o.page.locator('#chartModalInner > .subp-gen:not([hidden]) .subp-name').first().click(); await o.page.waitForTimeout(200); await tap(o.page, 'tt3'); const r = await look(o.page), a9 = await o.page.evaluate(() => subpList().join());
      check(n + ' iPad：選單標出原本開著的（量能柱、天燈那格），這一版沒有的不列；從那一格的名字點開選一種 → 就換掉那一格，還是 8 種', t.join() === 'true,true,' && g.g[1].includes('tt3') && r.on.length === p8.on.length && r.on[0].k === 'tt3' && !!r.on[0].val && a9 === a8[0].replace(/^[^,]+/, 'tt3') && r.bottom && !o.errors.length, { t, r, a9, e: o.errors }); await o.context.close(); }
  },
  '手機一打開就是 8 格': async (br, n) => {   // 2027-01-02 使用者：「所有的 K 線圖都要八個欄位附圖」
    const look = (page) => page.evaluate(() => { const B = (e) => e.getBoundingClientRect(), g = [...document.querySelectorAll('#chartModalInner > .subp-gen')].filter((e) => !e.hidden && e.offsetParent), bar = document.querySelector('#chartModalInner > .subp-add'), b = bar && !bar.hidden && bar.offsetParent ? B(bar) : null, pw = B(document.querySelector('#chartModalInner > .price-wrap')); return { all: subpList().join(), raw: localStorage.getItem('chartSubpMob'), box: Math.round(pw.height), on: g.map((e) => e.dataset.subp), h: g.map((e) => Math.round(B(e).height)), val: g.map((e) => e.querySelector('.subp-val').textContent), bar: b ? bar.innerText.replace(/\s+/g, ' ').trim() : '', barOk: !b || (b.top >= pw.bottom - 1 && (!g.length || b.bottom <= B(g[0]).top + 1) && [...bar.querySelectorAll('[data-subp-pg]')].every((x) => x.hidden || (B(x).height >= 26 && B(x).width >= 36))), fit: Math.round(Math.max(b ? b.bottom : 0, ...g.map((e) => B(e).bottom))) <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1 }; });
    const { defaultBrowserType, viewport, ...ip } = devices['iPhone 13'], mob = (w, h) => ({ ...ip, viewport: { width: w, height: h } }), Q = '&tf=daily&kver=boll&compact=1&mobile=1', M8 = 'bm,fi,tr,stM,stF,stT,mg,fox3', { context, page, errors } = await open(br, mob(390, 404), '9401', Q);
    const at = async (w, h) => { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(900); return look(page); }, pg = async (d) => { await page.locator('#chartModalInner > .subp-add [data-subp-pg="' + d + '"]').click(); await page.waitForTimeout(350); return look(page); };
    const num = (x) => '副圖 ' + (x.all.split(',').indexOf(x.on[0]) + 1) + (x.on.length > 1 ? '–' + (x.all.split(',').indexOf(x.on[x.on.length - 1]) + 1) : '') + '／' + x.all.split(',').length, good = (x) => x.fit && x.barOk && x.val.every(Boolean) && Math.max(...x.h) - Math.min(...x.h) <= 1 && Math.min(...x.h) >= 50 && x.box > Math.max(...x.h) * 2 && (x.on.length === x.all.split(',').length ? !x.bar : x.bar.startsWith(num(x) + ' '));
    const a = await look(page), b = await at(390, 560), c = await at(390, 760), d = await at(390, 1150);
    check(n + '：沒選過 → 選好 8 種（個股的籌碼先放），不算自己選的（不記起來）', a.all === M8 && a.raw === null, a);
    check(n + '：畫面多高就放幾格：404 高放 1 格、560 放 3 格，越高越多，夠高就 8 格全放（翻頁那一條收起來）；每格一樣高、有數字，不超出畫面', a.on.length === 1 && b.on.length === 3 && c.on.length > 3 && c.on.length < 8 && d.on.length === 8 && [a, b, c, d].every(good), { a, b, c, d });
    check(n + '：404 高的框，主圖還有 170px 以上；高一點的框主圖也跟著變高', a.box >= 170 && b.box >= 200 && c.box > b.box && d.box > c.box, [a.box, b.box, c.box, d.box]);
    await at(390, 560); await page.evaluate(() => { subpPg = 0; redrawAll(); }); const S = [await look(page)]; for (let i = 0; i < 3; i++) S.push(await pg(1)); const up = await pg(-1), up2 = await pg(-1);
    check(n + '：按 ▼ 一頁一頁翻，8 種全部看得到，翻到底再按回到最前面；按 ▲ 往回翻；上面寫的第幾格跟看到的一樣', new Set([].concat(...S.slice(0, 3).map((x) => x.on))).size === 8 && S[2].on[S[2].on.length - 1] === 'fox3' && S[3].on.join() === S[0].on.join() && up.on.join() === S[2].on.join() && up2.on.join() === 'tr,stM,stF' && S.concat(up, up2).every(good) && S[0].raw === null, S.concat(up, up2).map((x) => [x.on.join(), x.bar]));
    // 已經 8 種：點那一格的名字打開選單，點別種＝換掉那一格；再點別種還是換同一格
    await page.evaluate(() => { subpPg = 0; redrawAll(); }); const tap = async (k) => { await page.locator('#subpPop button[data-k="' + k + '"]').click(); await page.waitForTimeout(450); }, nm = (i) => page.locator('#chartModalInner > .subp-gen:not([hidden]) .subp-name').nth(i);
    await nm(1).click(); await page.waitForTimeout(250); const q = await page.evaluate(() => { const p = document.getElementById('subpPop'); return { note: p.querySelector('.sbm-note').textContent, dis: p.querySelectorAll('button[data-k]:disabled').length, n: p.querySelectorAll('button[data-k][data-at]:not([data-old])').length }; }); await tap('cc3'); const r1 = await look(page); await tap('ccl'); const r2_ = await look(page); await page.locator('#subpPop [data-act="done"]').click(); await page.waitForTimeout(200);
    check(n + '：已經 8 種了，點第二格的名字 → 選單寫「點別種＝換掉這一格」、別種都點得下去；點了就換掉第二格，再點一種還是換同一格，一直是 8 種', /點別種＝換掉「外資買賣超」這一格/.test(q.note) && q.dis === 0 && q.n === 8 && r1.all === M8.replace('fi', 'cc3') && r1.on[1] === 'cc3' && r2_.all === M8.replace('fi', 'ccl') && r2_.on.join() === 'bm,ccl,tr' && r2_.raw === r2_.all + ',+8' && good(r2_), { q, r1, r2_ });
    // 關一格、再用 ＋ 加回來
    await page.locator('#chartModalInner > .subp-gen:not([hidden]) [data-subp-x]').first().click(); await page.waitForTimeout(400); const x7 = await look(page); await go(page, '9401', Q); const y7 = await look(page); await page.locator('#chartModalInner > .subp-gen:not([hidden])').last().locator('[data-subp-plus]').click(); await page.waitForTimeout(400); const z8 = await look(page), add = z8.all.split(',').find((k) => !y7.all.split(',').includes(k));
    check(n + '：關掉一格 → 剩 7 種，重開還是 7 種；看得到的最下面那一格有 ＋，按了多一種、馬上看得到', x7.all === M8.replace('bm,fi', 'ccl') && y7.all === x7.all && z8.all.split(',').length === 8 && z8.on.includes(add) && [x7, y7, z8].every(good), { x7, y7, z8 });
    // 以前存的（沒有 +8）：往後湊滿 8 種，原本的在最前面，存的那一串不改
    await page.evaluate(() => { subpPg = 0; localStorage.setItem('chartSubpMob', 'td,cc3'); subpReread(); }); await page.waitForTimeout(300); const o8 = await look(page); await page.evaluate(() => { localStorage.setItem('chartSubpMob', 'td,cc3,+8'); subpReread(); }); await page.waitForTimeout(300); const o2 = await look(page);
    check(n + '：以前只選兩種的 → 那兩種在最前面，後面湊滿 8 種，存著的不改；之後自己改過的（最後有 +8）就照那兩種', o8.all === 'td,cc3,bm,fi,tr,stM,stF,stT' && o8.on.join() === 'td,cc3,bm' && o8.raw === 'td,cc3' && good(o8) && o2.all === 'td,cc3' && o2.on.join() === 'td,cc3' && good(o2), { o8, o2 });
    // 加權、沒有籌碼的
    await page.evaluate(() => localStorage.removeItem('chartSubpMob')); await go(page, 'IDX_TAIEX', Q); const ix = await look(page);
    check(n + '：加權指數沒選過 → 也是 8 種，主力進出、外資現貨、投信現貨排最前面、有數字', ix.all.split(',').length === 8 && ix.on.join() === 'ixp,ixf,ixt' && ix.val.every((x) => /億/.test(x)) && good(ix), ix);
    await page.evaluate(() => localStorage.setItem('chartSubpMob', 'bm,fi,td,cc3,+8')); await go(page, 'IDX_SOX', Q); const u4 = await look(page), own = await page.evaluate(() => SUBP_GRP[0][1].filter((k) => k !== 'ad')); await nm(0).click(); await page.waitForTimeout(200); await tap('kcK'); await page.evaluate(() => subpPickClose()); const u5 = await look(page), uk = await page.evaluate(() => ['', 'X', 'U'].map((x) => localStorage.getItem('chartSubpMob' + x) || '').join('|'));
    check(n + '：國際指數 → 個股那四種裡的籌碼換成指標（一樣四種、每格都有數字）；在這裡多選一種記在自己那一串，個股那一串沒動', u4.all.split(',').length === 4 && u4.all.startsWith('td,') && !u4.all.split(',').some((k) => own.includes(k)) && good(u4) && u5.all === u4.all + ',kcK' && u5.on.includes('kcK') && uk === 'bm,fi,td,cc3,+8||' + u5.all + ',+8', { u4, u5, uk });
    await go(page, 'IDX_SOX', Q.replace('daily', 'm5'), 40); const u6 = await look(page); check(n + '：國際指數切到分K → 照這裡日線選的那一串（跟電腦一樣），不是跳回個股那一串', u6.all === u5.all, { m5: u6.all, day: u5.all });
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '手機很矮的框（橫拿）先收著': async (br, n) => {   // 664×390：主圖加原本那格副圖已經很擠 → 沒選過的先收成一條，按了才打開
    const look = (page) => page.evaluate(() => { const B = (e) => e.getBoundingClientRect(), g = [...document.querySelectorAll('#chartModalInner > .subp-gen')].filter((e) => !e.hidden && e.offsetParent), bar = document.querySelector('#chartModalInner > .subp-add'), vis = bar && !bar.hidden && bar.offsetParent; return { box: Math.round(B(document.querySelector('#chartModalInner > .price-wrap')).height), on: g.map((e) => e.dataset.subp).join(), h: g.map((e) => Math.round(B(e).height)), val: g.map((e) => e.querySelector('.subp-val').textContent), bar: vis ? bar.innerText.replace(/\s+/g, ' ').trim() : '', all: subpList().length, raw: localStorage.getItem('chartSubpMob'), fit: Math.round(Math.max(vis ? B(bar).bottom : 0, ...g.map((e) => B(e).bottom))) <= innerHeight + 1 }; });
    const { defaultBrowserType, viewport, ...ip } = devices['iPhone 13'], Q = '&tf=daily&kver=boll&compact=1&mobile=1', { context, page, errors } = await open(br, { ...ip, viewport: { width: 664, height: 390 } }, '9401', Q), pg = async (d) => { await page.locator('#chartModalInner > .subp-add [data-subp-pg="' + d + '"]').click(); await page.waitForTimeout(350); return look(page); };
    const a = await look(page); check(n + '：一打開 8 種都收著，只有「副圖 8 格 ▼ 打開」那一條，主圖留大的', a.all === 8 && a.on === '' && a.bar === '副圖 8 格 ▼ 打開' && a.box >= 130 && a.fit && a.raw === null, a);
    const S = [await pg(1)]; for (let i = 0; i < 7; i++) S.push(await pg(1)); const z = await pg(1);
    check(n + '：按「▼ 打開」→ 看得到第一種，再按一種一種往下換，8 種都看得到、都有數字；主圖還在', S.map((x) => x.on).join() === 'bm,fi,tr,stM,stF,stT,mg,fox3' && S.every((x, i) => x.bar.startsWith('副圖 ' + (i + 1) + '／8') && x.val.every(Boolean) && x.h[0] >= 50 && x.box >= 90 && x.fit), S);
    check(n + '：看完最後一種再按 → 又收起來', z.on === '' && z.bar === a.bar && z.box === a.box, z);
    await page.evaluate(() => localStorage.setItem('chartSubpMob', 'cc3,td')); await go(page, '9401', Q); const o = await look(page);
    check(n + '：以前自己選過的不收，照樣先看到自己選的那一種', o.on === 'cc3' && o.bar.startsWith('副圖 1／8') && o.raw === 'cc3,td' && o.fit, o);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '手機、iPad 實際的高度': async (br, n) => {   // 手機首頁裡，K 線圖那個框直拿約 400、橫拿約 390、全螢幕約 600 高（用真的手機首頁量過）；副圖選多了主圖不可以被擠掉
    const look = (page) => page.evaluate(() => { const H = (e) => Math.round(e.getBoundingClientRect().height), g = [...document.querySelectorAll('#chartModalInner > .subp-gen')].filter((e) => !e.hidden && e.offsetParent), bar = document.querySelector('#chartModalInner > .subp-add'); return { main: H(document.getElementById('klineCanvas')), box: H(document.querySelector('#chartModalInner > .price-wrap')), h: g.map(H), bar: bar && !bar.hidden && bar.offsetParent ? bar.innerText.replace(/\s+/g, ' ') : '', on: g.map((e) => e.dataset.subp), cv: g.map((e) => H(e.querySelector('canvas'))), over: Math.round(Math.max(0, ...g.map((e) => e.getBoundingClientRect().bottom)) - innerHeight), list: LSP('chartSubpMob') }; });
    const { defaultBrowserType, viewport, ...ip } = devices['iPhone 13'], four = { chartSubpMob: 'cc3,fi,ccl,runm' }, Q = '&tf=daily&compact=1&mobile=1&kver=', { context, page, errors } = await open(br, { ...ip, viewport: { width: 390, height: 404 } }, '9401', Q + 'boll', four);
    const at = async (w, h, ver) => { await page.setViewportSize({ width: w, height: h }); await go(page, '9401', Q + ver); return look(page); };
    const a = await look(page); check(n + '：直拿 390×404、選了 4 種 → 主圖還有 170px 以上、比每一格副圖都高很多；放不下的用翻的（寫「副圖 1／4」），不超出畫面', a.box >= 170 && a.on.length >= 1 && a.on.length < 4 && a.main > Math.max(...a.cv) * 2 && a.h.every((h) => h >= 50) && a.cv.every((h) => h >= 27) && a.over <= 1 && a.list === four.chartSubpMob && a.bar.startsWith('副圖 1') && a.bar.includes('／4'), a);
    // 選單：選了的照順序標 ①②③、有一行字說明一次看幾格；再點一種新的，馬上看得到（不會點了沒反應）
    await page.evaluate(() => { localStorage.setItem('chartSubpMob', 'cc3,fi,ccl,+8'); subpReread(); sbmOpen(); }); await page.waitForTimeout(300);
    const menu = () => page.evaluate(() => { const p = document.getElementById('subpPop'), q = p.querySelector('.sbm-note'), at = {}; p.querySelectorAll('button[data-at]').forEach((b) => { if (!b.dataset.old) at[b.dataset.k] = b.dataset.at; }); return { at, note: q && q.offsetParent ? q.textContent : '', dis: p.querySelector('button[data-k="mg"]').disabled }; });
    const m1 = await menu(); await page.locator('#subpPop button[data-k="runm"]').click(); await page.waitForTimeout(450); const b = await look(page), m2 = await menu();
    check(n + '：選單上選了的照順序標 ①②③，還寫一行說明一次看幾格、另外幾格按 ▲▼ 換著看', JSON.stringify(m1.at) === JSON.stringify({ cc3: '①', ccl: '③', fi: '②' }) && m1.note.includes('一次看 ' + a.on.length + ' 格，另外 ' + (3 - a.on.length) + ' 格') && !m1.dis, { a, m1 });
    check(n + '：畫面滿了再點一種新的 → 馬上看得到那一種，原本的沒有丟掉、順序不變；還沒滿 8 種，其他的還點得下去', b.on.includes('runm') && b.on.length === a.on.length && b.list === 'cc3,fi,ccl,runm' && b.bar.includes('4／4') && m2.at.runm === '④' && !m2.dis, { b, m2 });
    await page.locator('#subpPop button[data-k="runm"]').click(); await page.waitForTimeout(450); const c = await look(page); check(n + '：再點一次拿掉，原本的補上來', !c.on.includes('runm') && c.on.length === a.on.length && c.on[c.on.length - 1] === 'ccl' && c.list === 'cc3,fi,ccl' && c.bar.includes('3／3'), c);
    await page.evaluate(() => { subpPickClose(); localStorage.setItem('chartSubpMob', 'cc3,fi,ccl,runm,+8'); subpReread(); }); await page.setViewportSize({ width: 390, height: 607 }); await page.waitForTimeout(900); const f = await look(page);
    check(n + '：按全螢幕（390×607）→ 4 格一次都看得到（不用翻），主圖還是最大', f.on.join() === four.chartSubpMob && !f.bar && f.main >= 150 && f.main > Math.max(...f.cv) * 2 && f.over <= 1, f);
    await page.setViewportSize({ width: 390, height: 404 }); await page.waitForTimeout(900); const f2 = await look(page); check(n + '：縮回來 → 又收成放得下的格數', f2.on.length === a.on.length && f2.bar === a.bar && f2.box >= 170, f2);
    const L = await at(844, 390, 'boll'), E = await at(320, 310, 'boll'), P = await at(556, 401, 'boll'), W = await at(390, 404, 'wen');
    check(n + '：橫拿、小手機、iPad 分割畫面、蔡老師版（副圖本來就多）主圖都還在，也至少看得到一格', L.main >= 100 && E.main >= 90 && P.main >= 110 && W.main >= 70 && [L, E, P, W].every((x) => x.on.length >= 1 && x.over <= 1), { L, E, P, W });
    const crowd = await page.evaluate(() => { sbmOpen(); const q = document.querySelector('#subpPop .sbm-note'), own = document.querySelectorAll('#subpPop button.cur[data-old]').length, t = q ? q.textContent : ''; subpPickClose(); return { own, t }; });
    check(n + '：原本副圖就開很多種的版本，選單上寫會比較擠、可以點掉幾種', crowd.own >= 5 && crowd.t.includes('原本就開著 ' + crowd.own + ' 種'), crowd);
    // 矮的格子：集中度燈號下面的 10 日集中度柱還要看得出高低（攔下畫在那一格的長方形）
    await page.evaluate(() => { localStorage.setItem('chartSubpMob', 'ccl,+8'); }); const S = await at(390, 404, 'boll'), bar = await page.evaluate(() => { const el = document.querySelector('.subp-gen[data-subp="ccl"]:not([hidden])'), cv = el.querySelector('canvas'), P = CanvasRenderingContext2D.prototype, r0 = P.fillRect; let mx = 0; P.fillRect = function (x, y, w, h){ if (this.canvas === cv && w < 30) mx = Math.max(mx, h); return r0.apply(this, arguments); }; try { subpDrawGen(el, 'ccl'); } finally { P.fillRect = r0; } return Math.round(mx * 10) / 10; });
    check(n + '：矮的格子裡，集中度燈號下面的柱子最高的有 5px 以上', bar >= 5, { S, bar });
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '沒有資料的寫法照實說是什麼': async (br, n) => {   // 期貨不能寫成「指數沒有」、特別股不能寫成「ETF 沒有」（期貨、國際指數、美股：個股的籌碼不會自己帶過來，這裡是自己在那邊選了）
    const { context, page, errors } = await open(br, PC(1366, 768), 'IDX_CDF', '&tf=daily&kver=ref&compact=1', { chartSubpRef: 'cc3,runm', chartSubpRefU: 'cc3,runm' }), get = async () => [await inked(page, 'cc3'), await inked(page, 'runm')], out = {};
    out.fut = await get(); await go(page, '9405A', '&tf=daily&kver=ref&compact=1'); out.pref = [await inked(page, 'cc3')]; await go(page, '009999', '&tf=daily&kver=ref&compact=1'); out.etf = [await inked(page, 'cc3')]; await go(page, 'IDX_SOX', '&tf=daily&kver=ref&compact=1'); out.sox = await get(); await go(page, 'IDX_TSM', '&tf=daily&kver=ref&compact=1'); out.adr = await get();
    check(n + '：股票期貨寫「期貨」、特別股寫「這一檔」、ETF 寫「ETF」、國際指數寫「指數」、美股 ADR 不寫成指數', out.fut.every((t) => /期貨沒有/.test(t) && !/指數/.test(t)) && /這一檔沒有/.test(out.pref[0]) && !/ETF/.test(out.pref[0]) && /ETF沒有/.test(out.etf[0]) && out.sox.every((t) => /指數沒有/.test(t)) && out.adr.every((t) => /這一檔沒有/.test(t) && !/指數/.test(t)), out);
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
  '名詞解釋': async (br, n) => {
    const { context, page } = await open(br, PC(900, 700), '9401', '&tf=daily&kver=boll&compact=1');
    const miss = await page.evaluate(() => { const T = (GUIDE_TERMS.find((g) => g[0] === 'K 線圖・副圖') || [])[1].map((x) => x[0]).join('｜'); return ['cc3', 'ccl', 'sigc', 'runm', 'tt3', 'conc', 'ixf', 'ixt', 'ixo', 'ixr', 'ixb', 'ixm'].map((k) => SUBP_GEN_NAME[k].replace(/（.*$/, '').slice(0, 4)).filter((w) => !T.includes(w)); });
    check(n + '：每一種新的副圖都查得到', !miss.length, miss); await context.close();
  },
  'Worker：上櫃法人那一份': async (br, n) => {
    const mod = await import(require('path').join(__dirname, '..', 'src', 'index.js')), real = globalThis.fetch, out = [], urls = [];
    try {
      for (const m of [200, 404, 500, 0]){
        globalThis.fetch = async (u) => { urls.push(String(u)); if (!m) throw new Error('斷線'); return new Response(m === 200 ? '{"status":"ok","days":["2026-12-04"],"f":[1.5]}' : 'nope', { status: m }); };
        const r = await mod.default.fetch(new Request('http://localhost/api/otc-insti'), {}, { waitUntil(){}, passThroughOnException(){} }); out.push([m, r.status, r.headers.get('cache-control'), await r.text()]);
      }
    } finally { globalThis.fetch = real; }
    check(n + '：讀 data 分支那份原封不動轉出去；還沒有檔案回 empty、讀不到回 502，都不快取', urls.every((u) => /\/data\/tpex\/otc-insti\.json$/.test(u)) && out[0][3].includes('"f":[1.5]') && /max-age=300/.test(out[0][2]) && out[1][1] === 200 && out[1][3].includes('"empty"') && out[1][2] === 'no-store' && [2, 3].every((i) => out[i][1] === 502 && out[i][2] === 'no-store'), out);
  },
  'Worker：整個市場的主力進出': async (br, n) => {
    const mod = await import('../src/index.js'), real = globalThis.fetch, out = [], urls = [];
    try {
      for (const m of ['ok', 'now', 'none', 'bad', 'half']){
        globalThis.fetch = async (u) => { urls.push(String(u && u.url || u)); if (m === 'bad') throw new Error('x'); if (m === 'half' && /market-old/.test(String(u))) return new Response('', { status: 503 }); return m === 'none' || (m === 'now' && /market-old/.test(String(u))) ? new Response('', { status: 404 }) : new Response(/market-old/.test(String(u)) ? '{"days":["2026-10-16"],"tse":[1],"otc":[2]}' : '{"days":["2026-10-19"],"tse":[3],"otc":[4]}'); };
        const r = await mod.default.fetch(new Request('http://localhost/api/broker-main?mkt=1'), {}, { waitUntil(){}, passThroughOnException(){} }); out.push([m, r.status, r.headers.get('cache-control'), await r.json()]);
      }
    } finally { globalThis.fetch = real; }
    check(n + '：兩份一起回；舊的那份還沒有就是 null；兩份都沒有 → empty；有一份這次讀不到 → 502，不給半份；都不快取', urls.length === 10 && urls.every((u) => /\/data\/tpex\/broker-main\/market(-old)?\.json$/.test(u)) && out[0][3].now.tse[0] === 3 && out[0][3].old.otc[0] === 2 && /max-age=300/.test(out[0][2]) && out[1][3].old === null && out[1][3].now.otc[0] === 4 && out[2][1] === 200 && out[2][3].status === 'empty' && [3, 4].every((i) => out[i][1] === 502) && [2, 3, 4].every((i) => out[i][2] === 'no-store'), out);
  },
  '指數那一串：關掉、換掉、台指期分開記': async (br, n) => {
    const { context, page, errors } = await open(br, PC(1900, 940), 'IDX_TAIEX', '&tf=daily&kver=ref&compact=1', { chartSubpRef: 'bm,stM,fi,stF,tr,stT' }), ks = async () => (await slots(page)).map((x) => x.k).join();
    const shut = async (k) => { await page.evaluate((k) => subpApply(subpList().filter((x) => x !== k)), k); await page.waitForTimeout(250); return ks(); };
    const a0 = await ks(), a1 = await shut('ixf'), a2 = await shut('ixp'), sv = await page.evaluate(() => [LSP('chartSubpRef'), LSP('chartSubpRefX')]);
    check(n + '：個股主力、外資、投信各放兩格 → 整個市場的每一種只出現一格，空出來的補外資期貨、散戶多空比、基差（一樣 6 格）；關掉外資現貨、主力進出就真的不見，不會從別格遞補回來；個股那一串沒動', a0 === 'ixp,ixf,ixt,ixo,ixr,ixb' && a1 === 'ixp,ixt,ixo,ixr,ixb' && a2 === 'ixt,ixo,ixr,ixb' && sv.join('|') === 'bm,stM,fi,stF,tr,stT|ixt,ixo,ixr,ixb', { a0, a1, a2, sv });
    const sw = await page.evaluate(() => ['stM,bm,td4', 'bm,stM,fi', 'stF,stM,bm,fi', 'ixp,fi,stF,ixt', 'stM,stF', 'de,mg,ixm', 'td4,fox3'].map((x) => sbcIxSwap(x.split(',')).join()));
    check(n + '：不管個股排的先後：主力換主力進出、外資換外資現貨，連買天數撿剩下的，沒得換就拿掉；自營商留著', sw.join('|') === 'ixf,ixp,td4|ixp,ixf|ixp,ixf|ixp,ixf,ixt|ixp,ixf|de,ixm|td4,fox3', sw);
    await page.evaluate(() => { localStorage.removeItem('chartSubpRef'); localStorage.removeItem('chartSubpRefX'); }); await go(page, 'IDX_TXF', '&tf=daily&kver=ref&compact=1', 60);
    const t0 = await ks(), tg = await geo(page); await pick(page, 0, 'ixo'); await pick(page, 1, 'ixr'); const t1 = await ks(), tv = await page.evaluate(() => ['chartSubpRef', 'chartSubpRefX', 'chartSubpRefF'].map((k) => localStorage.getItem(k)));
    await go(page, 'IDX_TAIEX', '&tf=daily&kver=ref&compact=1'); const t2 = await ks(); await go(page, 'IDX_TXF', '&tf=daily&kver=ref&compact=1', 60); const t3 = await ks();
    check(n + '：台指期一打開 8 格：沒有主力、外資現貨可以換 → 主力、連買天數拿掉，補外資期貨、散戶多空比、基差和指標，不留空白', t0 === 'td4,fox3,ixo,ixr,ixb,kcT,td,dmi20' && geoOk(tg, 8), { t0, tg });
    check(n + '：在台指期把外資期貨、散戶多空比換到最上面 → 只記在台指期自己那一串，加權還是有主力進出、外資現貨；回到台指期還在', t1 === 'ixo,ixr,td4,fox3,ixb,kcT,td,dmi20' && tv.join('|') === '||' + t1 + ',+8' && t2 === TAI8 && t3 === t1, { t0, t1, tv, t2, t3 });
    await page.evaluate(() => { localStorage.removeItem('chartSubpRefF'); localStorage.setItem('chartSubpRefX', 'td4,ixo,ixb'); }); await go(page, 'IDX_TXF', '&tf=daily&kver=ref&compact=1', 60);
    { const a = await ks(); await page.evaluate(() => localStorage.setItem('chartSubpRefX', 'td4,ixo,ixb,+8')); await go(page, 'IDX_TXF', '&tf=daily&kver=ref&compact=1', 60); const b = await ks();
      check(n + '：以前台指期跟加權共用時選的那一串，台指期照樣看得到（以前存的後面湊滿 8 格，改過的就那三格）', a === 'td4,ixo,ixb,ixr,fox3,kcT,td,dmi20' && b === 'td4,ixo,ixb', { a, b }); }
    await page.evaluate(() => localStorage.setItem('chartSubpRefX', 'ixp,ixf')); await go(page, 'IDX_TAIEX', '&tf=daily&kver=ref&compact=1');
    const cnt = () => page.evaluate(async () => { const x = SBC_IXQ.mkt; if (x.at) { x.at = 1; sbcIxLoad('mkt'); } await new Promise((r) => setTimeout(r, 400)); if (currentChart.subpCache) delete currentChart.subpCache.m.ixp; return subpData('ixp', currentChart.bars).v.filter((v) => v !== null).length; });
    const c0 = await cnt(); mktMode = 'now'; const c1 = await cnt(); mktMode = 'bad'; const c2 = await cnt(); mktMode = 'ok';
    check(n + '：本來有舊日子，之後只拿到一份、或整份讀不到 → 已經有的日子不會少', c0 > 40 && c1 === c0 && c2 === c0, { c0, c1, c2 });
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
    const { defaultBrowserType, ...ip } = devices['iPhone 13'], m = await open(br, { ...ip, viewport: { width: 390, height: 560 } }, 'IDX_TXF', '&tf=daily&kver=boll&compact=1&mobile=1', { chartSubpMob: 'bm,fi,td' });
    const on = () => m.page.evaluate(() => [...document.querySelectorAll('#chartModalInner > .subp-gen:not([hidden])')].map((e) => e.dataset.subp).join()), all = () => m.page.evaluate(() => subpList().join()), p0 = await on();
    await m.page.evaluate(() => { subpApply(subpList().concat('ixb'), 'ixb'); }); await m.page.waitForTimeout(300); const p1 = [await all(), await on()], ps = await m.page.evaluate(() => ['chartSubpMob', 'chartSubpMobF', 'chartSubpMobX'].map((k) => localStorage.getItem(k)).join('|')); await go(m.page, 'IDX_TAIEX', '&tf=daily&kver=boll&compact=1&mobile=1'); const p2 = await on();
    check(n + '：手機在台指期多開一格基差（馬上看得到），只記在台指期；加權的主力進出、外資現貨還在', p0 === 'td,ixo,ixr' && p1[0] === 'td,ixo,ixr,ixb' && p1[1].split(',').includes('ixb') && ps === 'bm,fi,td,+8|td,ixo,ixr,ixb,+8|' && p2 === 'ixp,ixf,td' && !m.errors.length, { p0, p1, ps, p2, e: m.errors }); await m.context.close();
  },
  '選股頁的圖': async (br, n) => {
    const Q = '&tf=daily&kver=ref&compact=1&lite=1', { context, page, errors } = await open(br, PC(1000, 800), '9401', Q, { chartSubpPickRef: 'bm,cc3,td4' });
    let s = await slots(page); check(n + '：個股照自己記的那一串，新的幾種也能放', s.map((x) => x.k).join() === 'bm,cc3,td4' && /10日/.test(s[1].val), s);
    await go(page, 'IDX_TAIEX', Q); s = await slots(page); await pick(page, 0, 'ixf'); const s2 = await slots(page), L = await page.evaluate(() => [LSP('chartSubpPickRef'), LSP('chartSubpPickRefX')]);
    check(n + '：指數沒選過 → 先照個股那一串（主力換成主力進出，主力集中度指數沒有 → 補外資現貨，一樣三格）；換了只記在指數那一串', s.map((x) => x.k).join() === 'ixp,td4,ixf' && s2.map((x) => x.k).join() === 'ixf,td4,ixp' && L[0] === 'bm,cc3,td4' && L[1] === 'ixf,td4,ixp', { s, s2, L });
    await go(page, 'IDX_SOX', Q); s = await slots(page); const u1 = s.map((x) => x.k).join(), ui = await Promise.all(s.map((x) => inked(page, x.k))); await pick(page, 1, 'kcK'); const u2 = (await slots(page)).map((x) => x.k).join(), U = await page.evaluate(() => ['chartSubpPickRef', 'chartSubpPickRefX', 'chartSubpPickRefU'].map(LSP).join('|'));
    check(n + '：國際指數：籌碼那兩格換成指標（一樣三格、不留空白）；換了另外記一串，個股、加權那兩串沒動', u1 === 'td4,fox3,kcT' && !ui.some((t) => BLANK.test(t || '')) && u2 === 'td4,kcK,kcT' && U === 'bm,cc3,td4|ixf,td4,ixp|td4,kcK,kcT', { u1, ui, u2, U });
    await page.evaluate(() => Object.keys(localStorage).filter((k) => /^chartSubp/.test(k)).forEach((k) => localStorage.removeItem(k))); await go(page, '9401', Q); const f8 = (await slots(page)).map((x) => x.k).join(), g8 = await geo(page);
    check(n + '：沒選過的一打開也是 8 格，一樣高、主圖還是最高', f8 === REF8 && geoOk(g8, 8), { f8, g8 });
    check(n + '：沒有程式錯誤', !errors.length, errors); await context.close();
  },
};
(async () => {
  pageHtml = process.env.SUBP_HTML ? fs.readFileSync(process.env.SUBP_HTML, 'utf8') : await renderHome();
  const server = await startServer(), browser = await chromium.launch(), names = Object.keys(T).filter((k) => !process.env.ONLY || k.includes(process.env.ONLY));
  const solo = names.filter((k) => /(otc|mkt)Mode = /.test(String(T[k]))), work = names.filter((k) => !solo.includes(k)), lane = async () => { for (let k; (k = work.shift()); ){ try { await T[k](browser, k); } catch (e){ check(k + '（整段跑不完）', false, String((e && e.message) || e).split('\n').slice(0, 3).join(' ')); } } };
  await Promise.all([lane(), lane(), lane()]);   // 一次三段：大半時間在等畫面，全部跑完約一分半
  work.push(...solo); await lane();   // 會把假資料改成「壞掉、沒有」的那幾段最後自己跑：那個開關是共用的，跟別段同時跑，別段就會讀到壞掉的那一份
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log('\n' + (bad ? '❌ ' + bad + ' 項沒過' : '✅ 全部通過') + '（' + (results.length - bad) + '／' + results.length + '）');
  process.exit(bad ? 1 : 0);
})();
