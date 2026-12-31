// 「個股資訊」小視窗、K 線圖標題列的標籤（權證、可轉債、主動ETF、連N天燈）本機檢查（2026-12-31 使用者：參考版面有、我們沒有）。
// 查：Worker 那一份原封不動轉出去；標籤只標「有」的、數字照資料另外算一份來比；連N天燈照定義一根一根慢慢數；標題列多了這些還是放得下；
//     選股頁股名旁邊、K 線圖上面一排都打得開，圖在外框裡的時候開在外面那一頁；每一塊都寫日期、沒有資料的那一塊不出現；換股票跟著換；手機、iPad 跟以前一樣。
// 不連線上：載入 src/index.js 那個 Worker，用本機小伺服器開頁面，後端全回假資料（代號 94xx 是編的）。
// 跑法：node build/assemble.js && node scripts/stock_info_check.js [檢查名稱的一部分]      （要有 Playwright＋Chromium；約 40 秒；SHOT=/某個/資料夾 會另外存圖）
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const http = require('http'), path = require('path');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1100)));
}
const mkRnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, r2 = (x) => Math.round(x * 100) / 100;
const LAST = '2026-12-30', NOW = '2026-12-30T21:00:00+08:00';
function tradeDates(n){ const day = new Date(LAST + 'T00:00:00Z'), out = []; while (out.length < n){ const wd = day.getUTCDay(); if (wd !== 0 && wd !== 6) out.unshift(day.toISOString().slice(0, 10)); day.setUTCDate(day.getUTCDate() - 1); } return out; }
// 走勢：一段一直漲、一段一直跌、中間來回，連著亮燈的和斷掉的都有
const DAILY = (() => { const rnd = mkRnd(23); let p = 100; return tradeDates(300).map((ts, i) => { const f = Math.floor(i / 25) % 4, open = p, close = r2(Math.max(5, p * (1 + (f === 0 ? 0.012 : f === 2 ? -0.012 : 0) + (rnd() - 0.5) * 0.02))); p = close; return { ts, open, high: r2(Math.max(open, close) * (1 + rnd() * 0.004)), low: r2(Math.min(open, close) * (1 - rnd() * 0.004)), close, volume: 2000 + Math.round(rnd() * 3000) }; }); })();

// ---- 假資料 ----
const TAGS = { status: 'ok', updated: '2026-12-30T23:12:00+08:00',
  war: { TSE: { date: '2026-12-29', m: { 9401: [120, 8], 9402: [0, 3] } }, OTC: { date: '2026-12-30', m: { 9401: [2, 0] } } },
  cb: { date: '2026-12-30', m: { 9401: [['94011', '測試一一', '2025-03-03', '2030-03-03', 10, 7.5, 88.8, '2025-06-04', '2030-02-21', '2028-03-03'], ['94012', '測試一二', '2026-05-05', '2031-05-05', 20, 20, null, null, null, null]], 9405: [['94051', '測試五一', '2026-01-05', '2031-01-05', 5, 5, 50, '2026-04-06', '2030-12-26', null]] } },
  etf: { date: '2026-12-30', funds: [['94A1', '測試主動甲', '2026-12-30', '2026-12-29'], ['94A2', '測試主動乙', '2026-12-29', null], ['94A3', '測試主動丙', '2026-12-30', '2026-12-29']], m: { 9401: [[1, 800, 1.5, null], [0, 1500, 3.21, 200], [2, 90, 0.4, -10]] } } };
const YM = Array.from({ length: 13 }, (_, k) => { const d = new Date(Date.UTC(2026, 10 - k, 1)); return d.toISOString().slice(0, 7); });   // 2026-11 往回 13 個月
const revOf = (base) => YM.map((month, k) => ({ month, revYi: r2(base * (1 + 0.1 * Math.sin(k)) ), yoy: k === 12 ? null : r2(25 - k * 4), mom: r2(6 * Math.cos(k)), cumYoy: r2(18.4 - k), announce: k ? null : '2026-12-10', known: !k, note: null }));
const REV = { 9401: revOf(1234.5), 9402: revOf(0.62), 9404: null, 9405: revOf(35).filter((m) => m.month !== '2026-03').concat([{ month: '2025-10', revYi: 30, yoy: 1, mom: 1, cumYoy: 1, announce: null, known: false, note: null }]) };   // 9405 缺 2026-03 那個月（最舊那根是 2025-10，不是去年同一個月）
const INS = { 9401: { status: 'ok', history: [{ month: '2026-11', dirPct: 12.34, dirPctChg: -0.21, dirHold: 24680000, mgrHold: 1230000, bigHold: 0, issued: 200000000, netLots: -420 }, { month: '2026-10', dirPct: 12.55, dirPctChg: 0, dirHold: 25100000, mgrHold: 1230000, bigHold: 0, issued: 200000000, netLots: 0 }, { month: '2026-09', dirPct: 12.55, dirPctChg: 0.05, dirHold: 25100000, mgrHold: 1230000, bigHold: 0, issued: 200000000, netLots: 100 }] } };
const RH_F = ['code', 'name', 'market', 'industry', 'group', 'ym', 'close', 'maDate', 'epsQ', 'eps', 'epsLY', 'eps4', 'pe', 'dy', 'pbr'];
const HUNT = { status: 'ok', asOf: '2026-12-30T20:00+08:00', latestYm: '2026-11', months: [], priceDate: '2026-12-30', peDate: '2026-12-29', peDates: { 上市: '2026-12-30', 上櫃: '2026-12-29' }, fields: RH_F, count: 3,
  rows: [['9401', '測試一', '上市', '測試工業', '', '2026-11', 250.5, '2026-12-30', '2026Q3', 3.21, 2.1, 11.07, 22.63, 1.85, 4.02], ['9402', '測試二', '上櫃', '測試電子', '', '2026-11', 12.3, '2026-12-30', '2026Q3', -0.4, -0.1, -1.2, null, 0, 0.88], ['9405', '測試五', '上市', '測試工業', '', '2026-11', 60, '2026-12-30', null, null, null, null, 15.2, null, null]] };
const FUT = { status: 'ok', source: 'yahoo', quotes: { ZZF: { last: 251, ref: 248.5, diff: 2.5, pct: 1.01, volume: null, time: '13:44:58', date: '2026-12-30', source: 'yahoo' }, ZYF: { last: 250.8, ref: 249, diff: 1.8, pct: 0.72, volume: null, time: '13:44:50', date: '2026-12-30', source: 'yahoo' } } };
const CHAIN = { source: '測試', updated: '2026-12-03', names: { 9401: '測試一' }, industries: [{ id: 'T000', name: '測試產業', nodes: [{ id: 'T100', name: '測試細項', pos: '上游', codes: ['9401'] }] }] };
const FLAGS = { status: 'ok', infoDate: '2026-12-30', total: 5, unknown: 0, rows: Object.fromEntries(['9401', '9402', '9403', '9404', '9405'].map((c) => [c, [1, 1, 'yes', 0, 0, 0, null]])) };

let html = '', base = '', log = [], tagMode = 'ok';
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost'), J = (x, c) => { res.writeHead(c || 200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); }, p = u.pathname, code = u.searchParams.get('code');
  log.push(p + u.search);
  if (p === '/' || p === '/pick'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); return res.end(html); }
  if (p === '/ic-chain.json') return J(CHAIN);
  if (p === '/api/stock-tags') return tagMode === 'ok' ? J(TAGS) : tagMode === 'part' ? J(Object.assign({}, TAGS, { war: { OTC: TAGS.war.OTC }, etf: null })) : tagMode === 'empty' ? J({ status: 'empty' }) : J({ status: 'error' }, 502);
  if (p === '/api/stock-flags-all') return J(FLAGS);
  if (p === '/api/revenue-hunt') return J(HUNT);
  if (p === '/api/revenue-stock') return code === '9403' ? J({ status: 'error' }, 502) : REV[code] ? J({ status: 'ok', code, name: '', market: '上市', industry: '', close: 1, months: REV[code] }) : J({ status: 'empty', message: '查無資料' });
  if (p === '/api/insider-stock') return code === '9403' ? J({ status: 'error' }, 502) : J(INS[code] || { status: 'empty', message: '查無資料' });
  if (p === '/api/stock-futures-live') return J(FUT);
  if (p.startsWith('/api/bars1d/')) return J({ status: 'ok', bars: DAILY });
  if (p.startsWith('/api/')) return J({});
  res.writeHead(404); res.end('');
});
async function open(br, opt, url){
  const cx = await br.newContext({ timezoneId: 'Asia/Taipei', locale: 'zh-TW', serviceWorkers: 'block', deviceScaleFactor: 1, ...opt }), page = await cx.newPage(), errors = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 400)));
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await cx.addInitScript(() => { window.Z_sf = () => { SF_OF_STOCK['9401'] = { s: 'ZZF', m: 'ZYF' }; SF_OF_STOCK['9405'] = { s: 'ZXF' }; }; });
  await page.clock.install({ time: new Date(NOW) });
  log = [];
  await page.goto(base + url, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  return { cx, page, errors };
}
const PC = (w, h) => ({ viewport: { width: w, height: h } });
const bars = (f, code) => f.waitForFunction((c) => { try { return currentChart.code === c && currentChart.isRealBars && currentChart.bars.length > 100 && !currentChart.loadingToken && !!currentChart.geom; } catch (_){ return false; } }, code);
async function chart(br, opt, code, q){ const K = await open(br, opt, '/?embed=chart&code=' + code + '&name=' + encodeURIComponent('測試') + '&tf=daily&kver=ref' + (q || '')); await bars(K.page, code); await K.page.evaluate(() => Z_sf()); await K.page.waitForTimeout(500); return K; }
async function pick(br, w, h, code){
  const K = await open(br, PC(w, h), '/pick'), p = K.page;
  await p.waitForFunction(() => { try { return SPK.on && !!document.getElementById('spkStock') && !!document.getElementById('spkFrame'); } catch (_){ return false; } });
  await p.evaluate(() => { Z_sf(); ['一', '二', '三', '四', '五'].forEach((x, i) => { STOCK_NAME_CACHE['940' + (i + 1)] = '測試' + x; }); });
  await p.evaluate((c) => spkFindGo(c), code || '9401');
  await p.waitForFunction((c) => { const f = document.getElementById('spkFrame'); return f && f._spkReady && f._spkCode === c; }, code || '9401');
  K.fr = p.frames().find((x) => /embed=chart/.test(x.url())); await bars(K.fr, code || '9401'); await p.waitForTimeout(500);
  return K;
}
const pills = (f, sel) => f.evaluate((sel) => [...document.querySelectorAll(sel + ' .flag-pill')].map((x) => [x.textContent, x.title, x.dataset.sinf || '']), sel);
const win = (p) => p.evaluate(() => {   // 小視窗裡看得到的東西
  const el = document.getElementById('sinfPop'); if (!el || el.hidden) return null;
  const tx = (x) => (x ? x.textContent.replace(/\s+/g, ' ').trim() : null), b = el.getBoundingClientRect();
  return { cls: el.className, head: tx(el.querySelector('.sinf-h')), foot: tx(el.querySelector('.sinf-ft')), box: [b.left, b.top, b.right, b.bottom].map(Math.round), z: +getComputedStyle(el).zIndex,
    s: Object.fromEntries([...el.querySelectorAll('[data-sinf-sec]')].map((x) => [x.dataset.sinfSec, { h: tx(x.querySelector('h4')), t: tx(x), hgt: Math.round(x.getBoundingClientRect().height), rows: [...x.querySelectorAll('tbody tr')].map((r) => [...r.children].map(tx)), over: x.scrollWidth - x.clientWidth }])) };
});
const shot = async (p, n) => { if (process.env.SHOT) await p.screenshot({ path: path.join(process.env.SHOT, n + '.png') }); };
const yi = (s) => +String(s).replace(/−/g, '-').replace(/[^0-9.\-]/g, '');

const T = {
  'Worker：標籤那一份': async (br, n) => {
    const mod = await import(path.resolve(__dirname, '../src/index.js')), f0 = globalThis.fetch, out = [], urls = [];
    for (const m of ['ok', '404', '500', 'throw']){
      globalThis.fetch = async (x) => { urls.push(String(x.url || x)); if (m === 'throw') throw new Error('x'); return new Response(m === 'ok' ? JSON.stringify(TAGS) : 'no', { status: m === 'ok' ? 200 : +m }); };
      try { const r = await mod.default.fetch(new Request('http://localhost/api/stock-tags'), {}, { waitUntil(){}, passThroughOnException(){} }); out.push([r.status, r.headers.get('cache-control'), await r.text()]); } finally { globalThis.fetch = f0; }
    }
    check(n + '：讀 data 分支那份原封不動轉出去；還沒有檔案回 empty、讀不到回 502，都不快取', urls.length === 4 && urls.every((u) => /\/data\/tpex\/stock-tags\.json$/.test(u)) && out[0][2] === JSON.stringify(TAGS) && /max-age=300/.test(out[0][1]) && out[1][0] === 200 && out[1][2].includes('"empty"') && out[1][1] === 'no-store' && [2, 3].every((i) => out[i][0] === 502 && out[i][1] === 'no-store'), out);
  },
  '標籤': async (br, n) => {
    const K = await chart(br, PC(1700, 900), '9401'), p = K.page, W = TAGS.war, call = W.TSE.m[9401][0] + W.OTC.m[9401][0], put = W.TSE.m[9401][1] + W.OTC.m[9401][1];
    await p.waitForFunction(() => document.querySelectorAll('#cmFlags .sinf-p').length > 0).catch(() => {});
    const a = await pills(p, '#cmFlags'), t = a.map((x) => x[0]), of = (s) => a.find((x) => x[0].indexOf(s) === 0) || ['', '', ''];
    check(n + '：大張圖接在原本那幾顆後面：權證 ' + (call + put) + ' 檔、可轉債 2 檔、主動ETF 3 檔', t.slice(-3).join() === '權證 ' + (call + put) + ' 檔,可轉債 2 檔,主動ETF 3 檔' && t.indexOf('可融資') === 0, t);
    check(n + '：滑鼠停著：權證分認購 ' + call + '、認售 ' + put + ' 和日期；可轉債列每一檔；ETF 寫清楚只有收的這幾檔', of('權證')[1].includes('認購 ' + call + ' 檔') && of('權證')[1].includes('認售 ' + put + ' 檔') && of('權證')[1].includes('12/29') && ['測試一一', '測試一二'].every((x) => of('可轉債')[1].includes(x)) && ['測試主動甲', '測試主動乙', '測試主動丙', '主動式'].every((x) => of('主動ETF')[1].includes(x)), a.slice(-3));
    const x = await p.evaluate(() => ['9402', '9403', '9405', '0050', 'TXF'].map((c) => chartFlagsPills(c).concat(sinfPills(c)).filter((h, i, A) => A.indexOf(h) === i).map((h) => h.replace(/<[^>]+>/g, '')).filter((s) => /權證|可轉債|ETF/.test(s)).join()));
    check(n + '：只標有的：9402 只有權證、9403 都沒有、9405 只有一檔可轉債（不寫檔數）；ETF、期貨不標', x.join('|') === '權證 3 檔||可轉債||', x);
    const e5 = await p.evaluate(() => { const m = sinfTagsGet().war.TSE.m; m['0050'] = [30, 5]; const h = sinfPills('0050').join(''); delete m['0050']; return h; });
    check(n + '：4 碼的 ETF（例：0050）也有權證 → 照標檔數，可是沒有「個股資訊」可以開：不做成按鈕、不寫「點一下」', />權證 35 檔</.test(e5) && !/<button|data-sinf|點一下/.test(e5), e5);
    check(n + '：三個標籤只問一次資料；沒有程式錯誤', log.filter((u) => u.indexOf('/api/stock-tags') === 0).length === 1 && !K.errors.length, { l: log.filter((u) => /tags/.test(u)), e: K.errors });
    await K.cx.close();
    for (const m of ['empty', 'bad']){ tagMode = m; const Q = await chart(br, PC(1700, 900), '9401'), b = await pills(Q.page, '#cmFlags'); tagMode = 'ok';
      check(n + '：資料' + (m === 'empty' ? '還沒產生' : '讀不到') + '時照舊（一顆都不多、不寫「沒有權證」），也不會一直重問', b.length >= 4 && !b.some((q) => /權證|可轉債|ETF/.test(q[0])) && log.filter((u) => /stock-tags/.test(u)).length === 1 && !Q.errors.length, { b: b.map((q) => q[0]), n: log.filter((u) => /stock-tags/.test(u)).length, e: Q.errors }); await Q.cx.close(); }
  },
  '連N天燈': async (br, n) => {
    const K = await chart(br, PC(1890, 900), '9401'), p = K.page;
    // 照定義另外算一份：收盤突破前 13 根最高＝亮天燈（跌破最低＝地燈）；換邊那一根是翻轉、不算；一根接一根同一邊都亮才算連
    const C = DAILY.map((b) => b.close), H = DAILY.map((b) => b.high), L = DAILY.map((b) => b.low), side = C.map((c, i) => (i < 13 ? 0 : c > Math.max(...H.slice(i - 13, i)) ? 1 : c < Math.min(...L.slice(i - 13, i)) ? -1 : 0));
    let d = 0; const lit = side.map((s) => { if (!s) return 0; const flip = s !== d; d = s; return flip ? 0 : s; }), want = lit.map((s, i) => { let k = 0; while (s && lit[i - k] === s) k++; return s * k; });
    const got = await p.evaluate(() => { const o = []; for (let i = 0; i < currentChart.bars.length; i++){ refTitle(i); const x = [...document.querySelectorAll('#regStrip .rt-t')].map((e) => e.textContent).filter((t) => /^連\d+[天地]燈/.test(t)); o.push(x.join()); } refTitle(null); return o; });
    const exp = want.map((v) => (Math.abs(v) >= 2 ? '連' + Math.abs(v) + (v > 0 ? '天燈' : '地燈') : '')), bad = exp.map((x, i) => [i, x, got[i]]).filter((q) => q[1] !== q[2]);
    check(n + '：每一根都跟照定義慢慢數的一樣（連 2 根以上才標）；天燈、地燈、連 5 根以上都有出現', got.length === exp.length && !bad.length && exp.some((x) => /天燈/.test(x)) && exp.some((x) => /地燈/.test(x)) && want.some((v) => Math.abs(v) >= 5), { bad: bad.slice(0, 5), hit: exp.filter(Boolean).length });
    const run4 = await p.evaluate(() => { const D = refData(chartKitData()); return D.run.map((r) => (r ? 1 : 0)).join(''); }), my4 = want.map((v, i) => { if (!(lit[i] > 0)) return 0; let e = i; while (lit[e + 1] === lit[i]) e++; return want[e] >= 4 ? 1 : 0; }).join('');
    check(n + '：跟圖上的淡紫（連續 4 根以上）是同一個算法', run4 === my4 && /1/.test(my4), { a: run4.slice(-60), b: my4.slice(-60) });
    const bm = await p.evaluate(() => { const D = refData(chartKitData()), o = []; for (let i = 0; i < currentChart.bars.length; i++){ refTitle(i); o.push([D.boom[i], D.turn[i], [...document.querySelectorAll('#regStrip .rt-t')].map((e) => e.textContent).filter((t) => /爆量|轉強點|轉弱點/.test(t)).join()]); } refTitle(null); return o; });
    let br0 = 0; const bx = bm.map(([b, t], i) => { br0 = b ? (i && bm[i - 1][0] === b ? br0 + 1 : 1) : 0; return !b ? '' : t ? (t > 0 ? '轉強點' : '轉弱點') : br0 > 1 ? '連' + br0 + '爆量' : '爆量'; }), bd = bx.map((x, i) => [i, x, bm[i][2]]).filter((q) => q[1] !== q[2]);
    check(n + '：連續幾根都是同一邊的爆量：寫「連2爆量」（只有一根寫「爆量」、換邊那根寫轉強／轉弱點）', !bd.length && bx.some((x) => /^連\d/.test(x)) && bx.includes('爆量'), { bd: bd.slice(0, 5), hit: bx.filter((x) => /^連/.test(x)).length });
    check(n + '：沒有程式錯誤', !K.errors.length, K.errors); await K.cx.close();
  },
  '標題列放得下': async (br, n) => {
    for (const w of [760, 888, 1240, 1890]){
      const K = await chart(br, PC(w, 800), '9401', '&compact=1&lite=1'), p = K.page;
      const r = await p.evaluate(() => {
        const D = refData(chartKitData()), k0 = chartKitData().n - 1; ['ybl', 'tri', 'fox', 'glue', 'one', 'dual', 'zone', 'boom', 'turn'].forEach((k) => { D[k][k0] = 1; }); D.cnt[k0] = 4; chartKitData().gold[k0] = true; for (let i = k0; i > k0 - 12; i--){ D.st.step[i] = 1; D.st.lamp[i] = 1; D.boom[i] = 1; D.turn[i] = 0; } D.st.step[k0 - 12] = 2;
        stockFlags['9401'] = { marginable: true, shortable: true, dayTrade: 'yes', attention: true, disposition: false };
        refTitle(null); const e = document.getElementById('regStrip'), b = e.getBoundingClientRect(), k = [...e.querySelectorAll('.rt-c,.rt-t,.rt-n,.flag-pill')], q = k.map((x) => x.getBoundingClientRect()), bw = e.querySelector('.rt-b');
        return { cls: e.className, h: Math.round(b.height), t: k.map((x) => x.textContent), bad: k.filter((x, i) => q[i].top < b.top || q[i].bottom > b.bottom || q[i].right > b.right + 0.5 || q[i].left < b.left).map((x) => x.textContent), wide: Math.round(bw.scrollWidth * (e.classList.contains('cmp') ? 1.16 : 1)), tagw: REF_TAGW };
      });
      if (w === 760 || w === 1240) await shot(p, 'ttl-' + w);
      check(n + '：寬 ' + w + '：狀態標全亮' + (w < 820 ? '（窄的圖跟「4天燈」一樣不寫連幾根）' : '、連12天燈') + '、交易條件＋三個新標籤都在，沒有一顆被切掉', r.t.includes('連12天燈') === (w >= 820) && r.t.filter((x) => /^(權證|可轉債|主動ETF)/.test(x)).length === 3 && !r.bad.length && !K.errors.length, { r, e: K.errors });
      if (w === 1890) check(n + '：預留的寬度（REF_TAGW）夠放全亮的狀態標，標題列高度才不會跳', r.wide <= r.tagw && r.t.includes('連12爆量'), r);
      await K.cx.close();
    }
  },
  '滑鼠移動高度不變': async (br, n) => {   // 比較窄的圖：標籤放不下會另外一行。那一行要不要多，只在滑鼠沒指著的時候決定（價位的字變長變短，不可以害整張圖跳上跳下）
    const K = await chart(br, PC(700, 800), '9402', '&compact=1&lite=1'), p = K.page;
    await p.waitForFunction(() => !!document.querySelector('#regStrip .sinf-p')).catch(() => {});
    const m = await p.evaluate(() => { const e = document.getElementById('regStrip'), A = []; for (let i = 60; i < currentChart.bars.length; i++){ refTitle(i); A.push(e.querySelector('.rt-a').scrollWidth); } refTitle(null); return { a: [Math.min(...A), Math.max(...A)], fw: sinfFlagsW(e.querySelector('.rg-flags')), pad: innerWidth - e.clientWidth }; });
    const w = m.a[0] + 430 + m.fw + m.pad + Math.round((m.a[1] - m.a[0]) / 2); await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const e = document.getElementById('regStrip'), h = () => Math.round(e.getBoundingClientRect().height), h0 = (refTitle(null), h()), v = visibleRange(currentChart.bars.length), S = new Set(); for (let k = 0; k < v.count; k++){ currentChart.hoverIndex = k; refTitle(null); S.add(h()); } currentChart.hoverIndex = null; refTitle(null); return { h0, hs: [...S], end: h(), cls: e.className, iw: innerWidth }; });
    check(n + '：寬 ' + w + '，一根一根指過去，標題列高度都跟沒指著的時候一樣', m.a[1] > m.a[0] && r.hs.length === 1 && r.hs[0] === r.h0 && r.end === r.h0 && !K.errors.length, { m, r, e: K.errors }); await K.cx.close();
  },
  '選股頁小視窗': async (br, n) => {
    const K = await pick(br, 1536, 864), p = K.page;
    const b0 = await p.evaluate(() => { const b = document.querySelector('#spkStock [data-sinf-open]'), nm = document.querySelector('#spkStock .nm'); if (!b) return null; const x = b.getBoundingClientRect(), y = nm.getBoundingClientRect(); return { t: b.textContent, next: nm.nextElementSibling === b, same: Math.abs((x.top + x.bottom) / 2 - (y.top + y.bottom) / 2) < 6 }; });
    check(n + '：股名右邊緊接著一顆「個股資訊」', b0 && b0.t === '個股資訊' && b0.next && b0.same, b0);
    check(n + '：還沒打開之前不問營收、內部人、股期', !log.some((u) => /revenue-stock|insider-stock|stock-futures-live/.test(u)), log.filter((u) => /revenue-stock|insider|futures-live/.test(u)));
    if (!b0) { await K.cx.close(); return; }
    await p.click('#spkStock [data-sinf-open]'); await p.waitForTimeout(400); await p.waitForFunction(() => ['val', 'rev', 'fut', 'etf', 'cb', 'war', 'ins', 'co'].every((k) => document.querySelector('#sinfPop [data-sinf-sec="' + k + '"]'))).catch(() => {});
    const w = await win(p), S = (w && w.s) || {}, g = (k) => (S[k] || { t: '', h: '', rows: [] }); await shot(p, 'pick-1536');
    check(n + '：八塊都有、順序照 估值、營收、股期、ETF、可轉債、權證、內部人、公司；每一塊標題都寫日期', w && Object.keys(S).join() === 'val,rev,fut,etf,cb,war,ins,co' && Object.values(S).every((x) => /\d+\/\d+/.test(x.h)), w && Object.entries(S).map(([k, x]) => k + ':' + x.h));
    check(n + '：蓋在選股頁上面、class 有 cd-ui、整個在畫面裡、沒有橫的捲軸', w && /\bcd-ui\b/.test(w.cls) && w.z > 1200 && w.z < 1250 && w.box[0] >= 0 && w.box[1] >= 0 && w.box[2] <= 1536 && w.box[3] <= 864 && Object.values(S).every((x) => x.over <= 1), w);
    check(n + '：估值：本益比 22.63、淨值比 4.02、殖利率 1.85%、近四季 EPS 11.07、最新一季和去年同季', ['22.63', '4.02', '1.85%', '11.07', '2026Q3', '3.21', '2.1'].every((x) => g('val').t.includes(x)) && /12\/30/.test(g('val').h), g('val'));
    const R = REV[9401], ytd = R.filter((m) => m.month.slice(0, 4) === '2026').reduce((s, m) => s + m.revYi, 0), rows = g('rev').rows;
    check(n + '：月營收：12 個月、新的在上面，營收、月增、年增都跟資料一樣', rows.length === 12 && rows.every((r, i) => r[0].replace(/\//, '-') === R[i].month && Math.abs(yi(r[1]) - R[i].revYi) <= 0.51 && Math.abs(yi(r[2]) - R[i].mom) < 0.051 && Math.abs(yi(r[3]) - R[i].yoy) < 0.051), rows);
    const y = /2026 年累計（1～11 月）\s*([\d,.]+)/.exec(g('rev').t); check(n + '：寫清楚是哪一年、幾月到幾月的累計（一月看到的還是去年的，不可以寫「今年」）＝那 11 個月加起來（' + ytd.toFixed(2) + ' 億）、年增 +18.4%；寫公布日', y && Math.abs(yi(y[1]) - ytd) <= 0.51 && g('rev').t.includes('+18.4%') && /12\/10/.test(g('rev').h + g('rev').t), g('rev').t.slice(0, 200));
    const bar = await p.evaluate(() => { const s = document.querySelector('#sinfPop [data-sinf-sec="rev"] svg'); if (!s) return null; const H = [...s.querySelectorAll('rect[data-m]')].map((r) => [r.dataset.m, +r.getAttribute('height'), r.getAttribute('fill')]); return H; });
    const mx = Math.max(...R.map((m) => m.revYi)), top = bar && Math.max(...bar.map((x) => x[1])); check(n + '：營收圖：13 根、舊的在左邊、高度照營收比例', bar && bar[0][2] === '#d99a0b' && bar.length === 13 && bar.map((x) => x[0]).join() === YM.slice().reverse().join() && bar.every((x) => Math.abs(x[1] / top - R.find((m) => m.month === x[0]).revYi / mx) < 0.02), bar);
    check(n + '：股期近月：大型 251 ▲2.5（+1.01%）、小型 250.8，寫時間和來源', ['251', '2.5', '1.01%', '250.8', '13:44', 'Yahoo'].every((x) => (g('fut').h + g('fut').t).includes(x)), g('fut'));
    check(n + '：ETF 照權重排、列張數和增減，沒有前一份的寫「—」；寫清楚只收這幾檔主動式', g('etf').rows.map((r) => r.join('/')).join('|') === '測試主動甲94A1/3.21%/1,500/+200|測試主動乙94A2・12/29/1.50%/800/—|測試主動丙94A3/0.40%/90/−10' && /主動式/.test(g('etf').t), g('etf').rows);
    check(n + '：可轉債：每檔還沒轉換／發行（億）、已轉換 %、發行時轉換價、到期日；沒有轉換價寫「—」', g('cb').rows.length === 2 && g('cb').rows[0].join('/').includes('7.5') && g('cb').rows[0].join('/').includes('25%') && g('cb').rows[0].join('/').includes('88.8') && g('cb').rows[0].join('/').includes('2030/03/03') && g('cb').rows[1].join('/').includes('—') && /發行時/.test(g('cb').t), g('cb'));
    check(n + '：權證 130 檔（認購 122、認售 8）；上市、上櫃日期不同就寫舊的那天', /130/.test(g('war').t) && /認購 122/.test(g('war').t) && /認售 8/.test(g('war').t) && /12\/29/.test(g('war').h), g('war'));
    check(n + '：內部人：董監 24,680 張（12.34%）比上月 −0.21、經理人 1,230 張、大股東 0 不寫；最近三個月增減', ['24,680', '12.34%', '−0.21', '1,230', '−420', '+100'].every((x) => g('ins').t.includes(x)) && !/大股東/.test(g('ins').t) && /2026\/11/.test(g('ins').h), g('ins'));
    check(n + '：公司：上市、測試工業、細項、發行 200,000 張、市值 501 億（張數 × 收盤 250.5）', ['上市', '測試工業', '測試細項', '200,000', '501'].every((x) => g('co').t.includes(x)), g('co'));
    check(n + '：每一樣只問一次', ['/api/revenue-stock?code=9401', '/api/insider-stock?code=9401'].every((x) => log.filter((u) => u === x).length === 1) && log.filter((u) => /stock-futures-live/.test(u)).length === 1 && log.filter((u) => /stock-tags/.test(u)).length === 1 && !log.some((u) => /stock-profile|revenue-chart|warrant/.test(u)), log.filter((u) => /revenue-|insider|futures-live|tags|profile/.test(u)));
    // ── 換股票跟著換；沒有的那一塊不出現 ──
    await p.evaluate(() => spkFindGo('9402')); await p.waitForTimeout(100); const q0 = await win(p); await p.waitForTimeout(900); const q = await win(p);
    check(n + '：換到 9402 馬上跟著換（先畫手上有的，不會留著上一檔的營收）', q0 && /9402/.test(q0.head) && !/24,680/.test(JSON.stringify(q0.s)) && !(q0.s.rev && /1,2\d\d/.test(q0.s.rev.t)), q0 && [q0.head, Object.keys(q0.s)]);
    check(n + '：9402 只剩 估值、營收、權證、公司；沒有的不出現空框，下面寫一行「沒有」', q && Object.keys(q.s).join() === 'val,rev,war,co' && Object.values(q.s).every((x) => x.hgt > 40) && ['股期', '可轉債', 'ETF', '內部人'].every((x) => q.foot.includes(x)), q && [Object.keys(q.s), q.foot]);
    check(n + '：近四季虧損：本益比寫「虧損」，不寫 0 也不寫 null；小公司營收留兩位小數', q && /虧損/.test(q.s.val.t) && !/null|NaN|undefined/.test(JSON.stringify(q)) && q.s.rev.rows.every((r, i) => yi(r[1]) === REV[9402][i].revYi), q && [q.s.val.t, q.s.rev.rows[0]]);
    await p.evaluate(() => spkFindGo('9403')); await p.waitForTimeout(1000); const e3 = await win(p);
    check(n + '：9403 讀不到：寫「讀不到」，跟「沒有」分開，也沒有空框', e3 && !e3.s.rev && !e3.s.ins && /讀不到/.test(e3.foot) && /月營收/.test(e3.foot) && Object.values(e3.s).every((x) => x.hgt > 40), e3 && [Object.keys(e3.s), e3.foot]);
    await p.evaluate(() => spkFindGo('9405')); await p.waitForTimeout(1000); const e5 = await win(p);
    const g5 = await p.evaluate(() => [...document.querySelectorAll('#sinfPop [data-sinf-sec="rev"] rect[data-m]')].map((r) => [r.dataset.m, r.getAttribute('fill')]));
    check(n + '：中間少一個月的：最左邊那根不是去年同一個月，不可以塗成金黃色', g5.length === 13 && g5[0][0] === '2025-10' && !g5.some((x) => x[1] === '#d99a0b'), g5);
    check(n + '：9405 有發行股期、可是現在沒有報價：不畫那一塊，下面照實寫', e5 && !e5.s.fut && /股期/.test(e5.foot) && /報價/.test(e5.foot) && e5.s.cb && e5.s.val, e5 && [Object.keys(e5.s), e5.foot]);
    // ── 一直換股票不會每檔都去問 ──
    const l0 = log.length; for (const c of ['9401', '9402', '9404', '9405', '9404']) { await p.evaluate((c) => spkFindGo(c), c); await p.waitForTimeout(60); } await p.waitForTimeout(900);
    check(n + '：連著換 5 檔只問停下來的那一檔', log.slice(l0).filter((u) => /revenue-stock|insider-stock/.test(u)).join() === '/api/revenue-stock?code=9404,/api/insider-stock?code=9404', log.slice(l0).filter((u) => /revenue-stock|insider-stock/.test(u)));
    const e4 = await win(p); check(n + '：9404 什麼都沒有：不留空框，寫一句沒有資料', e4 && !Object.keys(e4.s).length && /沒有/.test(e4.foot), e4);
    // ── 拖、Esc、✕ ──
    const h = await p.evaluate(() => { const r = document.querySelector('#sinfPop .sinf-h').getBoundingClientRect(); return [r.left + 60, r.top + 12]; });
    await p.mouse.move(h[0], h[1]); await p.mouse.down(); await p.mouse.move(h[0] - 500, h[1] + 60, { steps: 6 }); await p.mouse.up(); const m = await win(p);
    check(n + '：抓標題可以拖（經過 K 線圖那個外框也不會斷）', m && Math.abs(m.box[0] - (e4.box[0] - 500)) <= 2 && Math.abs(m.box[1] - (e4.box[1] + 60)) <= 2, [e4 && e4.box, m && m.box]);
    await p.keyboard.press('Escape'); const c1 = await win(p); await p.evaluate(() => spkFindGo('9401')); await p.waitForTimeout(300); await p.click('#spkStock [data-sinf-open]'); await p.waitForTimeout(200); const c2 = await win(p);
    check(n + '：Esc 關掉、選股頁還在；再打開還在剛剛拖到的位置', c1 === null && await p.evaluate(() => SPK.on) && c2 && Math.abs(c2.box[0] - m.box[0]) <= 1, [c1, c2 && c2.box, m && m.box]);
    await p.click('#spkStock [data-sinf-open]'); const c3 = await win(p); check(n + '：再按一次同一顆＝關掉', c3 === null, c3);
    // ── 從圖上面那一排、標籤打開（圖在外框裡 → 開在外面這一頁） ──
    const row = await K.fr.evaluate(() => { const r = document.querySelector('#maLegend [data-kit-rev]'), s = document.querySelector('#maLegend [data-sinf-open]'); return s ? { t: s.textContent, next: r && r.nextElementSibling === s, same: Math.abs(r.getBoundingClientRect().top - s.getBoundingClientRect().top) < 3 } : null; });
    check(n + '：K 線圖上面一排：「營收卡」右邊也有「個股資訊」，同一排', row && row.t === '個股資訊' && row.next && row.same, row);
    await K.fr.evaluate(() => document.querySelector('#maLegend [data-sinf-open]').click()); await p.waitForTimeout(300); const f1 = await win(p), in1 = await K.fr.evaluate(() => !!document.getElementById('sinfPop'));
    check(n + '：圖裡面按：開在選股頁這一頁，圖裡面不另外開', f1 && /9401/.test(f1.head) && !in1, [f1 && f1.head, in1]);
    const ip = await pills(K.fr, '#regStrip'); await K.fr.evaluate(() => { const x = document.querySelector('#regStrip [data-sinf="cb"]'); if (x) x.click(); }); await p.waitForTimeout(300);
    const sc = await p.evaluate(() => { const b = document.querySelector('#sinfPop .sinf-b'), s = document.querySelector('#sinfPop [data-sinf-sec="cb"]'); if (!b || !s) return null; const x = s.getBoundingClientRect(), y = b.getBoundingClientRect(); return { on: s.classList.contains('on'), see: x.top >= y.top - 2 && x.top < y.bottom - 30 }; });
    check(n + '：圖上的「可轉債」標籤點了，捲到可轉債那一塊；外面、裡面合起來只問一次標籤', sc && sc.on && sc.see && ip.some((x) => x[2] === 'cb') && log.filter((u) => /stock-tags/.test(u)).length === 1, { sc, ip: ip.map((x) => x[0]), l: log.filter((u) => /stock-tags/.test(u)) });
    await p.evaluate(() => { document.getElementById('sinfPop').style.height = '300px'; SINF.sec = 'cb'; sinfDraw(true); }); await p.focus('#sinfPop .sinf-b'); await p.keyboard.press('Home'); await p.waitForTimeout(500);
    const kb = await p.evaluate(() => { const b = document.querySelector('#sinfPop .sinf-b'), a = b.scrollTop; sinfDraw(true); const c = b.scrollTop; document.getElementById('sinfPop').style.height = ''; return [a, c, b.scrollHeight - b.clientHeight]; });
    check(n + '：用鍵盤自己捲過以後，資料更新重畫不會又被拉回標籤那一塊', kb[2] > 50 && kb[0] === kb[1] && kb[0] === 0, kb);
    await K.fr.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))); check(n + '：游標在圖裡面按 Esc 也關得掉', await win(p) === null);
    // 從圖裡面打開、很快換兩檔：圖比名單慢一步才換，小視窗不可以又跳回中間那一檔
    await p.evaluate(() => { spkFindGo('9401'); }); await p.waitForTimeout(700); await K.fr.evaluate(() => document.querySelector('#maLegend [data-sinf-open]').click()); await p.waitForTimeout(150);
    const seq = []; await p.evaluate(() => spkFindGo('9402')); await p.waitForTimeout(120); await p.evaluate(() => spkFindGo('9405')); for (let i = 0; i < 12; i++){ await p.waitForTimeout(100); seq.push(((await win(p)) || { head: '' }).head); }
    check(n + '：從圖裡面打開再連著換兩檔：停在最後那一檔，不會跳回去', seq.every((x) => /9405/.test(x)), [...new Set(seq)]); await p.keyboard.press('Escape'); await p.evaluate(() => spkFindGo('9401')); await p.waitForTimeout(500);
    // 營收卡從小視窗打開：蓋在上面，Esc 先關營收卡
    await p.click('#spkStock [data-sinf-open]'); await p.waitForTimeout(200); await p.click('#sinfPop [data-sinf-rev]'); await p.waitForTimeout(200); const rv = await p.evaluate(() => { const r = document.getElementById('rcModal'); return [r.hidden, +getComputedStyle(r).zIndex, rcState.code]; });
    await p.keyboard.press('Escape'); const a1 = await p.evaluate(() => document.getElementById('rcModal').hidden), a2 = await win(p); await p.click('#sinfPop [data-sinf-x]'); const a3 = await win(p);
    check(n + '：「看營收卡」開這一檔的營收卡、蓋在小視窗上面；Esc 先關營收卡；✕ 關掉小視窗', !rv[0] && rv[1] > (a2 ? a2.z : 9e9) && rv[2] === '9401' && a1 && a2 && a3 === null, [rv, a1, !!a2, a3]);
    await p.evaluate(() => localStorage.setItem('sinfPos', '[]')); await p.evaluate(() => { SINF.pos = null; }); await p.click('#spkStock [data-sinf-open]'); await p.waitForTimeout(200); const z1 = await win(p);
    check(n + '：記住的位置是壞的（空的）：照內定放右上角，不會跑到畫面外面', z1 && z1.box[0] > 1536 - 396 - 40 && z1.box[1] >= 0 && z1.box[1] < 120, z1 && z1.box);
    await p.evaluate(() => spkClose()); await p.waitForTimeout(400); check(n + '：離開選股頁，小視窗一起關（不會留在首頁上面）', await win(p) === null && await p.evaluate(() => !SPK.on));
    check(n + '：沒有程式錯誤', !K.errors.length, K.errors); await K.cx.close();
  },
  '單獨一張圖': async (br, n) => {
    const K = await chart(br, PC(1400, 860), '9401'), p = K.page;
    await p.click('#maLegend [data-sinf-open]').catch(() => {}); await p.waitForTimeout(900); const w = await win(p); await shot(p, 'chart-1400');
    check(n + '：沒有外面那一頁就開在自己這頁，看得到內容', w && /9401/.test(w.head) && w.s.rev && w.s.cb && w.box[2] <= 1400 && w.box[3] <= 860, w && [w.head, Object.keys(w.s), w.box]);
    const eb = await p.evaluate(() => chartEscBusy()); await p.keyboard.press('Escape'); const x = await p.evaluate(() => ({ open: !document.getElementById('chartModal').hidden, busy: chartEscBusy() })), w2 = await win(p);
    check(n + '：開著的時候 Esc 只關它，K 線圖不會一起關', eb === true && w2 === null && x.open && !x.busy, { eb, x, w2 });
    await p.click('#maLegend [data-sinf-open]'); await p.waitForTimeout(200); await p.evaluate(() => openStockChart('9405', '測試五', 'daily')); await bars(p, '9405'); await p.waitForTimeout(700); const w5 = await win(p);
    check(n + '：從這張圖打開的，圖換到別檔就跟著換（不會圖是 9405、小視窗還是 9401）', w5 && /9405/.test(w5.head) && w5.s.cb && /測試五一/.test(w5.s.cb.t), w5 && [w5.head, Object.keys(w5.s)]);
    await p.evaluate(() => { SINF.src = null; sinfOpen('9402', '測試二'); openStockChart('9401', '測試一', 'daily'); }); await bars(p, '9401'); await p.waitForTimeout(400); const w6 = await win(p); check(n + '：在別的地方打開的不會被這張圖帶走', w6 && /9402/.test(w6.head), w6 && w6.head); await p.keyboard.press('Escape');
    const no = await p.evaluate(async () => { const o = []; for (const c of ['0050', '00991', '9105A', '091234', 'TXF', 'IDX_TAIEX']){ currentChart.code = c; o.push(kitLegendToggleHtml().includes('data-sinf-open')); } return o; });
    check(n + '：ETF、特別股、權證、期貨、指數沒有這顆鈕', no.every((q) => !q), no); check(n + '：沒有程式錯誤', !K.errors.length, K.errors);
    const gd = await p.evaluate(() => { const c = GUIDE_MORE.find((x) => x.id === 'chart').cards.filter((x) => /個股資訊/.test(x.t)), T = GUIDE_TERMS.flatMap((g) => g[1]).map((x) => x[0]); return { c: c.length, b: c.length && c[0].b.length, t: ['借券', '連N天燈、連N地燈', '權證 N 檔', '可轉債', '主動ETF N 檔'].map((x) => T.filter((y) => y === x).length) }; });
    check(n + '：教學有「個股資訊」一張、名詞解釋有借券、連N天燈、權證、可轉債、主動ETF', gd.c === 1 && gd.b >= 5 && gd.t.every((x) => x === 1), gd); await K.cx.close();
    tagMode = 'part'; const Q = await chart(br, PC(1400, 860), '9404'); await Q.page.click('#maLegend [data-sinf-open]'); await Q.page.waitForTimeout(900); const q = await win(Q.page); tagMode = 'ok';
    check(n + '：上市權證、ETF 那一段還沒抓到：寫「還沒抓到」，不可以說這一檔沒有；可轉債有抓到才說沒有', q && /權證：資料還沒抓到/.test(q.foot) && /ETF 持有：資料還沒抓到/.test(q.foot) && /這一檔沒有：[^：]*可轉債/.test(q.foot) && !/這一檔沒有：[^：]*(權證|ETF)/.test(q.foot) && !Q.errors.length, [q && q.foot, Q.errors]); await Q.cx.close();
    tagMode = 'bad'; const B = await chart(br, PC(1400, 860), '9401'); await B.page.click('#maLegend [data-sinf-open]'); await B.page.waitForTimeout(700); const b1 = await win(B.page); tagMode = 'ok'; await B.page.keyboard.press('Escape'); await B.page.clock.fastForward(65e3); await B.page.click('#maLegend [data-sinf-open]'); await B.page.waitForTimeout(700); const b2 = await win(B.page);
    check(n + '：權證那一份讀不到：下面寫「過一分鐘再打開看看」，過一分鐘再打開真的會再問一次', b1 && /讀不到[^：]*：[^：]*權證/.test(b1.foot) && b2 && b2.s.war && b2.s.cb && !/讀不到/.test(b2.foot), [b1 && b1.foot, b2 && b2.foot]); await B.cx.close();
  },
  '看盤版面': async (br, n) => {
    const K = await open(br, PC(1700, 950), '/'), p = K.page; await p.waitForFunction(() => { try { return typeof openXqBoard === 'function' && typeof xqb === 'object'; } catch (_){ return false; } });
    await p.evaluate(() => { Z_sf(); openXqBoard(); xqbSetPane(xqb.active, '9401', '測試一', false, 'daily'); });
    let f = null; for (let i = 0; i < 60 && !f; i++){ await p.waitForTimeout(200); for (const x of p.frames()) if (/embed=chart/.test(x.url()) && await x.evaluate(() => currentChart.code === '9401' && !!document.querySelector('#maLegend [data-sinf-open]')).catch(() => false)){ f = x; break; } }
    if (f) await f.evaluate(() => document.querySelector('#maLegend [data-sinf-open]').click()); await p.waitForTimeout(900); const w = await win(p); await p.keyboard.press('Escape'); const w2 = await win(p), on = await p.evaluate(() => document.body.classList.contains('xqb-open'));
    if (f){ await f.evaluate(() => document.querySelector('#maLegend [data-sinf-open]').click()); await p.waitForTimeout(200); await p.evaluate(() => xqbSetPane(xqb.active, '9405', '測試五', false, 'daily')); await p.waitForTimeout(1500); const w3 = await win(p); check(n + '：格子換股票，從那一格打開的小視窗跟著換', w3 && /9405/.test(w3.head), w3 && w3.head); await p.evaluate(() => closeXqBoard()); await p.waitForTimeout(300); check(n + '：關掉看盤版面，小視窗一起關', await win(p) === null); }
    check(n + '：格子裡按「個股資訊」開在外面、蓋在看盤版面上面；Esc 只關它，看盤版面還在', !!f && w && /9401/.test(w.head) && w.s.val && w.z > 1200 && w.z < 1250 && w2 === null && on && !K.errors.length, { f: !!f, w: w && [w.head, w.z, Object.keys(w.s)], w2, on, e: K.errors }); await K.cx.close();
  },
  '首頁的浮動 K 線圖視窗': async (br, n) => {   // 首頁有些地方點一檔會開成可以拖的 K 線圖小視窗（圖在外框裡）
    const K = await open(br, PC(1536, 860), '/'), p = K.page; await p.waitForFunction(() => { try { return typeof openChartWindow === 'function' && !!SINF; } catch (_){ return false; } });
    await p.evaluate(() => { localStorage.setItem('chartKitVer', 'ref'); openChartWindow('9401', '測試一', 'daily'); openChartWindow('9402', '測試二', 'daily'); }); await p.waitForTimeout(1500);
    const f = (c) => p.frames().find((x) => x.url().includes('embed=chart') && x.url().includes('code=' + c)), f1 = f('9401'), f2 = f('9402'); await bars(f1, '9401'); await bars(f2, '9402'); await p.waitForTimeout(400);
    await f1.evaluate(() => document.querySelector('#maLegend [data-sinf-open]').click()); await p.waitForTimeout(500); const w = await win(p);
    check(n + '：打得開、蓋在圖上面', w && /9401/.test(w.head) && await p.evaluate(() => { const r = document.getElementById('sinfPop').getBoundingClientRect(), e = document.elementFromPoint(r.left + 40, r.top + 80); return !!(e && e.closest('#sinfPop')); }), w && w.head);
    const shut = (c) => p.evaluate((c) => { const x = [...chartWindows.values()].find((v) => v.code === c); closeChartWindow(x.id); }, c);
    await shut('9402'); await p.waitForTimeout(200); const a = await win(p); await shut('9401'); await p.waitForTimeout(200);
    check(n + '：關別張圖不影響；打開它的那張圖關掉，小視窗一起關；沒有程式錯誤', a && /9401/.test(a.head) && await win(p) === null && !K.errors.length, [a && a.head, K.errors]); await K.cx.close();
  },
  '手機、iPad 不變': async (br, n) => {
    for (const [nm, dev] of [['iPhone', devices['iPhone 13']], ['iPad', devices['iPad Pro 11 landscape']]]){
      const o = Object.assign({}, dev); delete o.defaultBrowserType; const K = await chart(br, o, '9401', nm === 'iPhone' ? '&mobile=1' : ''), p = K.page;
      const r = await p.evaluate(() => { stockFlags['9401'] = { marginable: true, shortable: true, dayTrade: 'yes', attention: false, disposition: false }; renderChartFlags('9401'); return { btn: document.querySelectorAll('[data-sinf-open],[data-sinf]').length, pill: /權證|可轉債|主動ETF/.test(document.getElementById('cmFlags') ? document.getElementById('cmFlags').textContent : ''), pop: !!document.getElementById('sinfPop'), tag: /連\d+[天地]燈/.test(document.getElementById('regStrip') ? document.getElementById('regStrip').textContent : '') }; });
      await p.waitForTimeout(400);
      check(n + '・' + nm + '：沒有新鈕、沒有新標籤、不問標籤資料、沒有程式錯誤', !r.btn && !r.pill && !r.pop && !r.tag && !log.some((u) => /stock-tags/.test(u)) && !K.errors.length, { r, l: log.filter((u) => /stock-tags/.test(u)), e: K.errors }); await K.cx.close();
    }
  },
};
(async () => {
  html = await renderHome();
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port;
  const br = await chromium.launch(), only = process.argv[2];
  try { for (const k of Object.keys(T)) if (!only || k.includes(only)){ try { await T[k](br, k); } catch (e){ check(k + '：跑完', false, String((e && e.stack) || e).slice(0, 700)); } } } finally { await br.close(); server.close(); }
  const bad = results.filter((r) => !r.ok).length;
  console.log(bad ? '\n沒過 ' + bad + '／' + results.length + ' 項' : '\n全部通過（' + results.length + ' 項）');
  process.exit(bad ? 1 : 0);
})();
