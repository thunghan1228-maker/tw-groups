// 個股營收卡＋營收獵股的本機檢查（2026-12-17）。
// 使用者：照「先探 VIP 營收獵股班｜④ 個股營收圖」做個股營收卡（#rcModal 預設畫面），營收成長榜最上面加「營收獵股」（篩選、排序、點一列看營收卡、上一檔／下一檔）。
// 做法：載入 src/index.js 那個 Worker 產生首頁，用 Playwright 把它當成 https://tw-groups.judystock.workers.dev/ 打開；
// /api/revenue-chart、/api/revenue-hunt、/api/revenue-stock 回假資料（4916 的月營收是 2026-12-17 從正式站抓下來存的 fixtures/revenue_chart_4916.json，
// card 照規格手寫：連續 15 個月、25/09 轉正、近 3 月年增 70.3／112.4／69.4、12 月低標 4.03 億…），其他 API 照樣問正式站。
// 檢查：卡片每一列的數字跟顏色、轉正箭頭、3 根深藍＋3 根金黃、三行文字照規則寫、「詳細圖表」切換、◀ ▶／鍵盤／手機滑動翻頁、
// 舊後端沒有 card 時前端自己算、手機 390×844 上下排而且蓋在個股頁上面、iPad 820×1180、營收獵股的條件／排序／點一列開卡片、後端 404 的提示、沒有程式錯誤。
// 2026-12-17 審查後加：圖跟表一樣高、上千億營收的數字不出圖、後端 502 不記 30 分鐘＋「再試一次」、按住 → 不會一路問後端、記住的族群不在了不會整張表變空、
// 手機營收獵股左右捲時股票欄固定、手機營收卡開著按上一頁只關營收卡、iPad 圖在上表在下。
// 跑法：node build/assemble.js && node scripts/revenue_card_check.js      （要有 Playwright＋Chromium，要連得到正式站）
// 要留截圖：SHOTS=/某個資料夾 node scripts/revenue_card_check.js
'use strict';
const fs = require('fs');
const path = require('path');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const U = 'https://tw-groups.judystock.workers.dev/';
const SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}
async function shot(page, name, opt){
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  // 正式站盤中跳出來的提醒視窗、小提示跟這次的功能無關，截圖時先藏起來（不影響檢查）
  await page.evaluate(() => { if (!document.getElementById('__rccShot')){ const st = document.createElement('style'); st.id = '__rccShot'; st.textContent = '.pk-alert,.launch-alert,.toast{display:none !important;}'; document.head.appendChild(st); } }).catch(() => {});
  const file = path.join(SHOTS, name + '.png');
  if (opt && opt.el){   // 細產業（ic-chain）載好時卡片會整個重畫一次，抓到舊的那份就再抓一次
    for (let k = 0; k < 4; k++){ try { const el = await page.$(opt.el); if (el){ await el.screenshot({ path: file }); return; } } catch (e){ if (k === 3) throw e; await page.waitForTimeout(400); } }
  }
  await page.screenshot({ path: file });
}

// ---- 假資料 ----
const BASE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'revenue_chart_4916.json'), 'utf8'));
const CARD_4916 = { ym: '2026-11', revYi: 6.0, yoy: 69.4, y3: [{ ym: '2026-09', yoy: 70.3 }, { ym: '2026-10', yoy: 112.4 }, { ym: '2026-11', yoy: 69.4 }], mom: -14.5, cumYoy: 68.9,
  streak: 15, turnYm: '2025-09', nextLow: { ym: '2026-12', yi: 4.03 }, gm: 22.0, gmLY: 20.0, om: 13.1, omLY: 8.4, season: '2026Q3', seasonLY: '2025Q3', close: 109.5, closeDate: '2026-12-16',
  ma20Pct: 13.2, ma240Pct: 36.4, score2: 9, chip: 100, val5: 3.2, revScore: 4.2, revParts: { yoy: 1, streak: 1, cum: 1, accel: 0.16, margin: 1 }, group: '低軌衛星', industry: '電腦及週邊設備業',
  note: null, groupMedYoy: 26.0, groupN: 12 };
const HUNT_FIELDS = ['code', 'name', 'market', 'industry', 'group', 'ym', 'revYi', 'yoy', 'mom', 'cumYoy', 'y1', 'y2', 'y3', 'streak', 'turnYm', 'gm', 'gmLY', 'om', 'omLY', 'close',
  'ma20Pct', 'ma240Pct', 'score2', 'chip', 'revScore', 'nextLowYi', 'val5', 'groupMedYoy'];
function huntRows(){
  const rows = [
    { code: '4916', name: '事欣科', market: '上市', industry: '電腦及週邊設備業', group: '低軌衛星', ym: '2026-11', revYi: 6.0, yoy: 69.4, mom: -14.5, cumYoy: 68.9, y1: 70.3, y2: 112.4, y3: 69.4,
      streak: 15, turnYm: '2025-09', gm: 22.0, gmLY: 20.0, om: 13.1, omLY: 8.4, close: 109.5, ma20Pct: 13.2, ma240Pct: 36.4, score2: 9, chip: 100, revScore: 4.2, nextLowYi: 4.03, val5: 3.2, groupMedYoy: 26.0 },
    { code: '7717', name: '萊德光電-KY', market: '上櫃', industry: '通信網路業', group: '低軌衛星', ym: '2026-11', revYi: 1.22, yoy: 104.4, mom: -9.1, cumYoy: 50.2, y1: 80.3, y2: 168.8, y3: 104.4,
      streak: 7, turnYm: '2026-05', gm: 68.6, gmLY: 58.1, om: 22.4, omLY: 20.5, close: 611, ma20Pct: 25.0, ma240Pct: 32.0, score2: 13, chip: 78, revScore: 3.8, nextLowYi: 0.75, val5: 5.1, groupMedYoy: 26.0 },
    { code: '2801', name: '彰銀', market: '上市', industry: '金融保險業', group: '', ym: '2026-11', revYi: 45.1, yoy: 8.2, mom: 1.2, cumYoy: 6.5, y1: 5.1, y2: 7.0, y3: 8.2,
      streak: 4, turnYm: '2026-08', gm: null, gmLY: null, om: null, omLY: null, close: 21.3, ma20Pct: 1.1, ma240Pct: 5.2, score2: 11, chip: 55, revScore: 2.1, nextLowYi: 41.0, val5: 2.4, groupMedYoy: 4.0 },
    { code: '9958', name: '缺資料', market: '上市', industry: '其他業', group: '', ym: '2026-10', revYi: null, yoy: null, mom: null, cumYoy: null, y1: null, y2: null, y3: null,
      streak: 0, turnYm: null, gm: null, gmLY: null, om: null, omLY: null, close: null, ma20Pct: null, ma240Pct: null, score2: null, chip: null, revScore: null, nextLowYi: null, val5: null, groupMedYoy: null },
  ];
  const groups = ['AI伺服器', '低軌衛星', 'PCB', '散熱', ''], streaks = [0, 1, 2, 3, 5, 6, 8, 12, 14, 20];
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const r1 = (v) => Math.round(v * 10) / 10;
  for (let i = 0; i < 32; i++){
    const streak = streaks[i % 10], y1 = r1(rnd() * 140 - 40), y2 = r1(rnd() * 140 - 40), y3 = streak ? r1(5 + rnd() * 120) : r1(-rnd() * 30);
    const omLY = i % 7 === 3 ? null : r1(rnd() * 20), om = i % 7 === 3 ? null : r1(rnd() * 20);
    rows.push({ code: String(3100 + i * 7), name: '測試' + (i + 1) + (i % 9 === 4 ? '-KY' : ''), market: i % 2 ? '上櫃' : '上市', industry: i % 4 ? '電子零組件業' : '半導體業', group: groups[i % 5],
      ym: i % 6 === 5 ? '2026-10' : '2026-11', revYi: r1(rnd() * 30) || 0.1, yoy: y3, mom: r1(rnd() * 60 - 30), cumYoy: i % 12 === 11 ? null : r1(rnd() * 100 - 20), y1, y2, y3,
      streak, turnYm: null, gm: om === null ? null : r1(om + 10 + rnd() * 10), gmLY: omLY === null ? null : r1(omLY + 10 + rnd() * 10), om, omLY, close: r1(20 + rnd() * 500),
      ma20Pct: r1(rnd() * 40 - 15), ma240Pct: i % 10 === 8 ? null : r1(rnd() * 90 - 20), score2: i % 11 === 3 ? null : Math.round(rnd() * 15), chip: i % 8 === 6 ? null : Math.round(rnd() * 100),
      revScore: i % 13 === 7 ? null : r1(rnd() * 5), nextLowYi: r1(rnd() * 20), val5: i % 10 === 9 ? null : Math.round(rnd() * 300) / 100, groupMedYoy: r1(rnd() * 40) });
  }
  return rows;
}
const HUNT = huntRows();
const HUNT_BODY = JSON.stringify({ status: 'ok', asOf: '2026-12-17T11:20+08:00', latestYm: '2026-11', months: ['2026-11', '2026-10'], fields: HUNT_FIELDS, rows: HUNT.map((o) => HUNT_FIELDS.map((k) => o[k])), count: HUNT.length });
// 營收獵股的條件（照規格另外寫一次，用來對畫面上的檔數）
const n = (v) => typeof v === 'number' && Number.isFinite(v);
function huntExpect(f, group, q){
  return HUNT.filter((o) => (!f.val || (n(o.val5) && o.val5 >= 0.5)) && (!f.st || (n(o.streak) && o.streak >= f.st)) && (!f.all3 || [o.y1, o.y2, o.y3].every((v) => n(v) && v > 0))
    && (!f.fresh || o.streak === 1 || o.streak === 2) && (!f.accel || (n(o.y3) && n(o.y2) && o.y3 > o.y2)) && (!f.omUp || (n(o.om) && n(o.omLY) && o.om > o.omLY))
    && (!f.ma10 || (n(o.score2) && o.score2 >= 10)) && (!f.chip60 || (n(o.chip) && o.chip >= 60)) && (!group || o.group === group)
    && (!q || o.code.toLowerCase().includes(q.toLowerCase()) || o.name.toLowerCase().includes(q.toLowerCase())));
}
function topBy(rows, k){
  const key = (o, kk) => (n(o[kk]) ? o[kk] : -Infinity);
  return rows.slice().sort((a, b) => key(b, k) - key(a, k) || key(b, 'revScore') - key(a, 'revScore') || key(b, 'yoy') - key(a, 'yoy') || (a.code < b.code ? -1 : 1))[0];
}
function chartFor(code, withCard){   // 4916 用正式站抓的月營收；名單裡其他檔換代號、名稱，card 用營收獵股那一列的數字
  const d = JSON.parse(JSON.stringify(BASE));
  const row = HUNT.find((o) => o.code === code);
  d.code = code; d.name = code === '4916' ? '事欣科' : (row ? row.name : code);
  if (withCard){
    if (code === '4916') d.card = JSON.parse(JSON.stringify(CARD_4916));
    else if (row){
      const c = {};
      Object.keys(CARD_4916).forEach((k) => { c[k] = Object.prototype.hasOwnProperty.call(row, k) ? row[k] : null; });
      c.y3 = [{ ym: '2026-09', yoy: row.y1 }, { ym: '2026-10', yoy: row.y2 }, { ym: '2026-11', yoy: row.y3 }];
      c.ym = '2026-11'; c.nextLow = n(row.nextLowYi) ? { ym: '2026-12', yi: row.nextLowYi } : null; c.closeDate = '2026-12-16'; c.revParts = null; c.groupN = 5; c.season = '2026Q3'; c.seasonLY = '2025Q3';
      d.card = c;
    }
  }
  return JSON.stringify(d);
}
const STOCK_BODY = JSON.stringify({ status: 'ok', code: '4916', name: '事欣科', market: '上市', industry: '電腦及週邊設備業', close: 109.5,
  months: [{ month: '2026-11', yoy: 69.43, accel: -43.0, mom: -14.53, cumYoy: 68.9, revYi: 6.0, announce: '2026-12-08', known: true, next: 1.2, note: null }] });

let pageHtml = '', stamp = '';
const mode = { card: true, hunt: 'ok', chartFail: '' };   // card=false：舊後端（revenue-chart 沒有 card）；hunt='404'／'502'：後端還沒有營收獵股；chartFail＝這一檔的 revenue-chart 回 502
const chartReqs = [];   // 問過哪些檔的 revenue-chart（看翻頁有沒有一次問太多）
async function newContext(browser, opt){
  const context = await browser.newContext(Object.assign({ deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, opt));
  await context.route('**/*', (route) => {
    let u;
    try { u = new URL(route.request().url()); } catch (_){ return route.continue(); }
    if (u.hostname !== 'tw-groups.judystock.workers.dev') return route.continue();
    const json = (body, status) => route.fulfill({ status: status || 200, contentType: 'application/json; charset=utf-8', headers: { 'cache-control': 'no-store' }, body });   // 不讓瀏覽器快取（同一檔要換「有／沒有 card」）
    if (u.pathname === '/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: pageHtml });
    if (u.pathname === '/api/version') return json(JSON.stringify({ build: stamp }));
    if (u.pathname === '/api/revenue-chart'){
      const code = String(u.searchParams.get('code') || '').toUpperCase();
      chartReqs.push(code);
      if (mode.chartFail && code === mode.chartFail) return json(JSON.stringify({ status: 'error', error: 'bad gateway' }), 502);
      return json(chartFor(code, mode.card));
    }
    if (u.pathname === '/api/revenue-stock') return json(STOCK_BODY);
    if (u.pathname === '/api/revenue-hunt'){
      if (mode.hunt === '404') return json(JSON.stringify({ status: 'error', error: 'not found' }), 404);
      if (mode.hunt === '502') return json(JSON.stringify({ status: 'error', error: 'bad gateway' }), 502);
      return json(HUNT_BODY);
    }
    return route.continue();
  });
  // 首頁「今日提醒」每天第一次打開會自己跳出來蓋住畫面：先記成今天已經跳過
  await context.addInitScript(() => { try { localStorage.setItem('remindAutoDay', new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)); } catch (_){} });
  return context;
}
async function openPage(context, query, ready){
  // 測試當下線上真的有訊號時，提醒視窗（例：台指期夜盤 5 分K）會跳出來蓋住表格，害「股票欄在最上層」誤判沒過（2026-12-22 19:30）；跟這支檢查無關，一律藏起來
  await context.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.pk-alert,.launch-alert,.toast{display:none !important;}'; document.head.appendChild(st); }); });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 400)));
  await page.goto(U + (query || ''), { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(ready || (() => typeof openRevChart === 'function' && typeof openRevenuePanel === 'function'), null, { timeout: 90000 });
  await page.waitForTimeout(800);
  return { page, errors };
}
const waitCard = (page, code) => page.waitForFunction((c) => { const el = document.querySelector('#rcBody .rcc[data-rc-card]'); return !!el && el.dataset.rcCard === c && !!el.querySelector('.rcc-tbl'); }, code, { timeout: 20000 });
async function readCard(page){
  return page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const rows = {};
    document.querySelectorAll('#rcBody .rcc-tbl tr').forEach((tr) => {
      const td = tr.querySelector('td'), up = td.querySelector('.rc-up'), dn = td.querySelector('.rc-dn');
      rows[tr.dataset.rcRow] = { label: tr.querySelector('th').textContent, val: td.textContent.replace(/\s+/g, ' ').trim(), sh: tr.classList.contains('sh'),
        ups: td.querySelectorAll('.rc-up').length, dns: td.querySelectorAll('.rc-dn').length,
        upColor: up ? getComputedStyle(up).color : null, dnColor: dn ? getComputedStyle(dn).color : null, bg: getComputedStyle(tr).backgroundColor };
    });
    const bars = {}; document.querySelectorAll('#rcBody svg.rcc-svg rect[data-rc-bar]').forEach((r) => { bars[r.dataset.rcBar] = (bars[r.dataset.rcBar] || 0) + 1; });
    const fill = (k) => { const r = q('#rcBody svg.rcc-svg rect[data-rc-bar="' + k + '"]'); return r ? r.getAttribute('fill') : null; };
    const turn = q('#rcBody .rcc-turn text');
    return { code: (q('#rcBody .rcc') || {}).dataset ? q('#rcBody .rcc').dataset.rcCard : null,
      name: (q('#rcBody .rcc-name') || {}).textContent, tag: (q('#rcBody .rcc-tag') || {}).textContent || '', close: (q('#rcBody .rcc-close') || {}).textContent || '',
      headBg: q('#rcBody .rcc-head') ? getComputedStyle(q('#rcBody .rcc-head')).backgroundColor : null,
      rows, bars, fills: { recent: fill('recent'), ly: fill('ly'), base: fill('base') }, turn: turn ? turn.textContent : null,
      lastRev: (q('#rcBody .rcc-lastrev') || {}).textContent, lastPx: (q('#rcBody .rcc-lastpx') || {}).textContent, pxLine: !!q('#rcBody .rcc-px'),
      axis: [...document.querySelectorAll('#rcBody .rcc-ax')].map((t) => t.textContent),
      theme: (q('#rcBody .rcc-theme span') || {}).textContent || '', why: (q('#rcBody .rcc-why span') || {}).textContent || '', watch: (q('#rcBody .rcc-watch span') || {}).textContent || '',
      foot: (q('#rcBody .rcc-foot') || {}).textContent || '', flipShown: !q('#rcFlip').hidden, count: q('#rcCount').textContent, toggle: q('#rcToggle').textContent };
  });
}
const RED = 'rgb(211, 47, 47)', GREEN = 'rgb(15, 138, 76)';

async function desktop(browser){
  const context = await newContext(browser, { viewport: { width: 1280, height: 900 } });
  const { page, errors } = await openPage(context, '');
  try {
    // ---- 營收卡：後端有 card ----
    mode.card = true;
    await page.evaluate(() => openRevChart('4916', '事欣科'));   // 舊的兩個參數呼叫
    await waitCard(page, '4916');
    await page.waitForTimeout(300);
    const c = await readCard(page);
    await shot(page, 'desktop_card');
    await shot(page, 'desktop_card_only', { el: '#rcBody .rcc' });
    const R = c.rows;
    check('卡片：標題列「4916 事欣科」＋黃底族群＋「12/16 收 109.5」（深藍底）', c.name === '4916 事欣科' && c.tag === '低軌衛星' && c.close === '12/16 收 109.5' && c.headBg === 'rgb(31, 42, 68)', { name: c.name, tag: c.tag, close: c.close, headBg: c.headBg });
    check('卡片：表格 12 列、順序照目標圖', Object.keys(R).join(',') === 'score,rev,y3,streak,mom,cum,gm,om,ma,chip,score2,low', Object.keys(R));
    check('卡片：營收分數 4.2 / 5（小字「我們的算法」）', R.score && R.score.val === '4.2 / 5我們的算法', R.score);
    check('卡片：11 月營收 6.00 億', R.rev && R.rev.label === '11 月營收' && R.rev.val === '6.00 億', R.rev);
    check('卡片：近 3 月年增 +70% / +112% / +69%（三個都紅）', R.y3 && R.y3.val === '+70% / +112% / +69%' && R.y3.ups === 3 && R.y3.upColor === RED, R.y3);
    check('卡片：連續成長 第 15 個月', R.streak && R.streak.val === '第 15 個月', R.streak);
    check('卡片：月增 −14%（綠）', R.mom && R.mom.val === '−14%' && R.mom.dns === 1 && R.mom.dnColor === GREEN, R.mom);
    check('卡片：今年累計 +69%（紅）', R.cum && R.cum.val === '+69%' && R.cum.ups === 1, R.cum);
    check('卡片：毛利率 22.0%（去年 20.0%）、營益率 13.1%（去年 8.4%）', R.gm && R.gm.val === '22.0%（去年 20.0%）' && R.om && R.om.val === '13.1%（去年 8.4%）', [R.gm, R.om]);
    check('卡片：離月線・年線 +13% • +36%（紅）', R.ma && R.ma.val === '+13% • +36%' && R.ma.ups === 2, R.ma);
    check('卡片：籌碼分數 100 / 100、均線分數 9 / 15', R.chip && R.chip.val === '100 / 100' && R.score2 && R.score2.val === '9 / 15', [R.chip, R.score2]);
    check('卡片：12 月低標 4.03 億（小字「贏去年 12 月才年增」）', R.low && R.low.label === '12 月低標' && R.low.val === '4.03 億贏去年 12 月才年增', R.low);
    const shaded = Object.keys(R).filter((k) => R[k].sh).join(',');
    check('卡片：米色底的列＝營收分數、離月線・年線、籌碼、均線、低標，其他白底', shaded === 'score,ma,chip,score2,low' && R.score.bg !== R.rev.bg && R.rev.bg === 'rgba(0, 0, 0, 0)', { shaded, bgScore: R.score.bg, bgRev: R.rev.bg });
    check('卡片圖：23 根柱子＝3 根深藍（最近 3 個月）＋3 根金黃（去年同期）＋17 根灰藍', c.bars.recent === 3 && c.bars.ly === 3 && c.bars.base === 17 && c.fills.recent === '#1f2a44' && c.fills.ly === '#e0a526', { bars: c.bars, fills: c.fills });
    check('卡片圖：紅色箭頭「25/09 轉正」、最後一根寫 6.00', c.turn === '25/09 轉正' && c.lastRev === '6.00', { turn: c.turn, lastRev: c.lastRev });
    check('卡片圖：月底股價藍線＋最後一點 110、x 軸 25/01 25/07 26/01 26/07 26/11', c.pxLine && c.lastPx === '110' && c.axis.join(' ') === '25/01 25/07 26/01 26/07 26/11', { lastPx: c.lastPx, axis: c.axis });
    check('卡片文字：題材（族群＋產業別、沒有備註就寫沒有另外說明）', c.theme.indexOf('低軌衛星') === 0 && c.theme.indexOf('電腦及週邊設備業') > 0 && c.theme.indexOf('（公司沒有另外說明營收變動的原因）') > 0, c.theme);
    check('卡片文字：入選原因照數字寫', c.why === '11 月營收年增 +69%（上月 +112%）；年增已經連續 15 個月；今年累計年增 +69%；同族群年增中位數 +26%（12 檔），整族都在成長。', c.why);
    check('卡片文字：未來觀察＝月減 14%＋年增放緩（離年線 36% 不到 40% 不寫）', c.watch === '這個月月減 14%，看 12 月接不接得上；年增從 +112% 降到 +69%，成長在放緩。', c.watch);
    check('卡片：下面一行小字（我們的算法／同網站其他地方）', c.foot.indexOf('營收分數、下月低標是我們的算法；籌碼分數、均線分數同網站其他地方。') === 0 && c.foot.indexOf('後端還沒給') < 0, c.foot);
    check('卡片：只開一檔（舊的兩個參數）時沒有上一檔／下一檔', !c.flipShown && c.toggle === '詳細圖表', { flip: c.flipShown, toggle: c.toggle });
    const lay = await page.evaluate(() => { const ch = document.querySelector('#rcBody .rcc-chart svg').getBoundingClientRect(), tb = document.querySelector('#rcBody .rcc-tbl').getBoundingClientRect(); return { chartH: Math.round(ch.height), tblH: Math.round(tb.height), side: ch.right <= tb.left + 1 }; });
    check('卡片：電腦版圖在左、表在右，兩邊差不多高（差 40px 以內）', lay.side && Math.abs(lay.chartH - lay.tblH) <= 40, lay);
    const tip = await page.evaluate(() => document.querySelector('#rcBody tr[data-rc-row="score"]').getAttribute('title') || '');
    check('卡片：滑鼠移到營收分數看得到 5 項分數', tip.indexOf('年增幅度 1.00') >= 0 && tip.indexOf('加速 0.16') >= 0, tip);
    // 詳細圖表
    await page.click('#rcToggle');
    const det = await page.evaluate(() => ({ svg: !!document.querySelector('#rcBody svg.rc-svg'), head: !document.getElementById('rcHead').hidden, title: document.getElementById('rcTitle').textContent, btn: document.getElementById('rcToggle').textContent }));
    await shot(page, 'desktop_detail');
    check('「詳細圖表」切到原本四層圖，再按回營收卡', det.svg && det.head && det.title.indexOf('4916 事欣科') === 0 && det.btn === '營收卡', det);
    await page.click('#rcToggle');
    check('「營收卡」切回卡片', await page.evaluate(() => !!document.querySelector('#rcBody .rcc-tbl') && document.getElementById('rcHead').hidden));
    // 台積電這種上千億的營收：最後一根的數字不能跑出圖外
    const big = await page.evaluate(() => {
      const d = JSON.parse(JSON.stringify(rcState.data['4916'].d));
      d.code = '2330'; d.name = '台積電'; delete d.card; d.months.forEach((m) => { if (typeof m.rev === 'number') m.rev *= 936.5; });
      rcState.data['2330'] = { at: Date.now(), d };
      openRevChart('2330', '台積電');
      const t = document.querySelector('#rcBody .rcc-lastrev'), b = t.getBBox(), vb = document.querySelector('#rcBody svg.rcc-svg').viewBox.baseVal;
      return { txt: t.textContent, right: Math.round(b.x + b.width), w: vb.width };
    });
    check('卡片圖：營收上千億時最後一根寫整數、沒有超出圖', /^[0-9]{4}$/.test(big.txt) && big.right <= big.w, big);
    // 後端一時失敗：不能記 30 分鐘，「再試一次」就出來
    mode.chartFail = '1101';
    await page.evaluate(() => openRevChart('1101', '台泥'));
    await page.waitForSelector('#rcBody [data-rc-retry]', { timeout: 15000 });
    const fail = await page.evaluate(() => ({ msg: document.querySelector('#rcBody .rcc-wait').textContent, ageMin: (Date.now() - rcState.data['1101'].at) / 60e3 }));
    check('卡片：後端 502 → 寫讀取失敗＋「再試一次」，只記 1 分鐘', fail.msg.indexOf('讀取失敗') >= 0 && fail.ageMin >= 28.5, fail);
    mode.chartFail = '';
    await page.click('#rcBody [data-rc-retry]');
    await waitCard(page, '1101');
    check('卡片：後端好了按「再試一次」就出來', true);
    // ---- 舊後端：沒有 card，前端用 months 自己算 ----
    // 網頁自己有「同一個網址 60 秒內用剛剛那份」的快取（省 Cloudflare 請求數），所以換一個新分頁再問
    mode.card = false;
    const p2 = await openPage(context, '');
    await p2.page.evaluate(() => openRevChart('4916', '事欣科'));
    await waitCard(p2.page, '4916');
    const k = await readCard(p2.page);
    await shot(p2.page, 'desktop_card_nocard', { el: '#rcBody .rcc' });
    errors.push(...p2.errors);
    await p2.page.close();
    const K = k.rows;
    check('沒有 card：月營收、近 3 月年增、連續成長、月增、今年累計、低標照 months 算', K.rev.val === '6.00 億' && K.y3.val === '+70% / +112% / +69%' && K.streak.val === '第 15 個月' && K.mom.val === '−14%' && K.cum.val === '+69%' && K.low.val === '4.03 億贏去年 12 月才年增',
      [K.rev.val, K.y3.val, K.streak.val, K.mom.val, K.cum.val, K.low.val]);
    check('沒有 card：其他欄位寫「—」', ['gm', 'om', 'ma', 'chip', 'score2'].every((x) => K[x].val === '—') && K.score.val === '—我們的算法', ['score', 'gm', 'om', 'ma', 'chip', 'score2'].map((x) => K[x].val));
    check('沒有 card：轉正箭頭照畫（25/09）、標題列沒有收盤、小字說明後端還沒給', k.turn === '25/09 轉正' && k.close === '' && k.foot.indexOf('後端還沒給完整卡片資料') > 0 && k.tag === 'D電腦', { turn: k.turn, close: k.close, tag: k.tag, foot: k.foot });
    check('沒有 card：入選原因、未來觀察照規則寫', k.why.indexOf('11 月營收年增 +69%（上月 +112%）；年增已經連續 15 個月；今年累計年增 +69%') === 0 && k.watch.indexOf('這個月月減 14%') === 0, [k.why, k.watch]);
    mode.card = true;
    await page.evaluate(() => { document.getElementById('rcModal').hidden = true; });
    // ---- 營收成長榜 → 營收獵股 ----
    await page.evaluate(() => openRevenuePanel());
    await page.waitForSelector('#revBody .rv-view button[data-rv-view="hunt"]', { timeout: 20000 });
    await page.waitForFunction(() => !!rvState.data && rvState.data.status === 'ok' && !!document.getElementById('rvResult'), null, { timeout: 60000 })
      .catch(async () => { throw new Error('營收成長榜（正式站 /api/revenue）沒有載入：' + JSON.stringify(await page.evaluate(() => ({ loading: rvState.loading, error: rvState.error, data: !!rvState.data })))); });
    // 查個股營收旁邊的「📊 營收卡」
    await page.evaluate(() => rvQuery('4916'));
    await page.waitForSelector('#rvResult [data-rv-card="4916"]', { timeout: 20000 });
    await page.click('#rvResult [data-rv-card="4916"]');
    await waitCard(page, '4916');
    check('營收成長榜「查個股營收」旁邊的「📊 營收卡」打開這檔的卡片', await page.evaluate(() => !document.getElementById('rcModal').hidden && rcState.code === '4916' && rcState.list.length === 0));
    await page.click('#rcClose');
    await page.click('#revBody [data-rv-view="hunt"]');
    await page.waitForSelector('#rhCount', { timeout: 20000 });
    const title = await page.evaluate(() => document.getElementById('revTitle').textContent);
    const cnt = () => page.evaluate(() => ({ count: Number(document.getElementById('rhCount').textContent.replace(/,/g, '')), rows: document.querySelectorAll('#rhRes tr[data-rh-code]').length,
      first: (document.querySelector('#rhRes tr[data-rh-code]') || { dataset: {} }).dataset.rhCode }));
    const F = { val: true, st: 0, all3: false, fresh: false, accel: false, omUp: false, ma10: false, chip60: false };
    let got = await cnt(), want = huntExpect(F, '', '');
    await shot(page, 'desktop_hunt');
    check('營收獵股：切換鈕＋標題「營收獵股」，預設只開「成交值 ≥ 0.5 億」', title === '營收獵股' && got.count === want.length && got.rows === want.length && got.first === topBy(want, 'revScore').code, { title, got, want: want.length, top: topBy(want, 'revScore').code });
    await page.click('[data-rh-f="val"]'); F.val = false;
    got = await cnt(); want = huntExpect(F, '', '');
    check('營收獵股：關掉成交值條件 → 全部 ' + HUNT.length + ' 檔（含沒有資料的、KY、金融股）', got.count === HUNT.length && want.length === HUNT.length && got.rows === HUNT.length, got);
    await page.click('[data-rh-f="val"]'); F.val = true;
    for (const [sel, key, val, label] of [['[data-rh-st="6"]', 'st', 6, '連續成長 ≥ 6 月'], ['[data-rh-st="12"]', 'st', 12, '連續成長 ≥ 12 月'], ['[data-rh-st="0"]', 'st', 0, '連續成長 不限'],
      ['[data-rh-f="all3"]', 'all3', true, '近 3 月年增都 > 0'], ['[data-rh-f="all3"]', 'all3', false, ''], ['[data-rh-f="fresh"]', 'fresh', true, '本月剛轉正'], ['[data-rh-f="fresh"]', 'fresh', false, ''],
      ['[data-rh-f="accel"]', 'accel', true, '年增加速'], ['[data-rh-f="accel"]', 'accel', false, ''], ['[data-rh-f="omUp"]', 'omUp', true, '營益率比去年高'], ['[data-rh-f="omUp"]', 'omUp', false, ''],
      ['[data-rh-f="ma10"]', 'ma10', true, '均線分數 ≥ 10'], ['[data-rh-f="ma10"]', 'ma10', false, ''], ['[data-rh-f="chip60"]', 'chip60', true, '籌碼分數 ≥ 60']]){
      await page.click(sel); F[key] = val;
      if (!label) continue;
      got = await cnt(); want = huntExpect(F, '', '');
      check('營收獵股：' + label + ' → ' + want.length + ' 檔', got.count === want.length && got.rows === want.length && (want.length === 0 || got.first === topBy(want, 'revScore').code), { got, want: want.length });
    }
    await page.click('[data-rh-f="chip60"]'); F.chip60 = false;
    await page.selectOption('#rhGroup', '低軌衛星');
    got = await cnt(); want = huntExpect(F, '低軌衛星', '');
    check('營收獵股：族群下拉「低軌衛星」→ ' + want.length + ' 檔', got.count === want.length && want.length > 1, { got, want: want.length });
    await page.selectOption('#rhGroup', '');
    await page.fill('#rhQ', 'ky');
    got = await cnt(); want = huntExpect(F, '', 'ky');
    check('營收獵股：搜尋「ky」→ ' + want.length + ' 檔（輸入框沒有跳掉）', got.count === want.length && await page.evaluate(() => document.activeElement && document.activeElement.id === 'rhQ'), { got, want: want.length });
    await page.fill('#rhQ', '');
    for (const [k2, label] of [['yoy', '年增'], ['streak', '連續成長'], ['chip', '籌碼分數']]){
      await page.click('[data-rh-sort="' + k2 + '"]');
      got = await cnt(); want = huntExpect(F, '', '');
      check('營收獵股：照' + label + '排 → 第 1 名 ' + topBy(want, k2).code, got.first === topBy(want, k2).code, { got, want: topBy(want, k2).code });
    }
    // 點一列 → 營收卡＋名單；翻頁
    const order = await page.evaluate(() => [...document.querySelectorAll('#rhRes tr[data-rh-code]')].map((tr) => tr.dataset.rhCode));
    await page.click('#rhRes tr[data-rh-code="' + order[1] + '"]');
    await waitCard(page, order[1]);
    let f1 = await page.evaluate(() => ({ count: document.getElementById('rcCount').textContent, flip: !document.getElementById('rcFlip').hidden, list: rcState.list.map((x) => x.code) }));
    check('營收獵股：點第 2 列 → 營收卡「2 / ' + order.length + '」，名單＝篩完的順序', f1.flip && f1.count === '2 / ' + order.length && f1.list.join(',') === order.join(','), f1);
    await page.waitForFunction((c) => !!rcState.data[c] || !!rcState.loading[c], order[2], { timeout: 5000 }).catch(() => {});
    check('翻頁：下一檔的資料先抓好', await page.evaluate((c) => !!rcState.data[c] || !!rcState.loading[c], order[2]));
    await page.click('#rcNext'); await waitCard(page, order[2]);
    check('翻頁：▶ → 3 / ' + order.length + '（' + order[2] + '）', await page.evaluate(() => document.getElementById('rcCount').textContent) === '3 / ' + order.length);
    await shot(page, 'desktop_card_flip');
    await page.keyboard.press('ArrowRight'); await waitCard(page, order[3]);
    check('翻頁：鍵盤 → 下一檔（4 / ' + order.length + '）', await page.evaluate(() => document.getElementById('rcCount').textContent) === '4 / ' + order.length);
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await waitCard(page, order[0]);
    check('翻頁：鍵盤 ← 三次 → 1 / ' + order.length, await page.evaluate(() => document.getElementById('rcCount').textContent) === '1 / ' + order.length);
    await page.click('#rcPrev'); await waitCard(page, order[order.length - 1]);
    check('翻頁：第 1 檔再按 ◀ → 繞到最後一檔', await page.evaluate(() => document.getElementById('rcCount').textContent) === order.length + ' / ' + order.length);
    // 按住 → 不放（自動重複，約 1 秒 30 下）：不能每翻一檔就問一次後端；放開後只抓停下來那一檔＋預抓下一檔
    await page.waitForTimeout(800);
    chartReqs.length = 0;
    for (let k = 0; k < 30; k++){ await page.evaluate(() => document.getElementById('rcInner').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', repeat: true, bubbles: true, cancelable: true }))); await page.waitForTimeout(33); }
    const during = chartReqs.length;
    await page.waitForTimeout(1500);
    const held = await page.evaluate(() => ({ code: rcState.code, count: document.getElementById('rcCount').textContent }));
    check('翻頁：按住 → 不放，按著的時候不問後端，放開後最多問 2 檔（停下來那檔＋下一檔）', during === 0 && chartReqs.length <= 2 && held.code !== order[order.length - 1], { during, after: chartReqs.slice(), held });
    await page.click('#rcClose');
    // 卡片模式
    await page.click('[data-rh-cards]');
    await waitCard(page, order[0]);
    check('「卡片模式」從第 1 檔開始翻（1 / ' + order.length + '）', await page.evaluate(() => document.getElementById('rcCount').textContent) === '1 / ' + order.length);
    await page.click('#rcClose');
    // 條件記在這台：重新整理後還在
    await page.click('[data-rh-f="chip60"]');
    await page.click('[data-rh-sort="streak"]');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof openRevenuePanel === 'function', null, { timeout: 90000 });
    await page.evaluate(() => openRevenuePanel());
    await page.waitForSelector('#rhCount', { timeout: 20000 });
    const kept = await page.evaluate(() => ({ view: rvState.view, chip: document.querySelector('[data-rh-f="chip60"]').classList.contains('on'), sort: document.querySelector('[data-rh-sort="streak"]').classList.contains('on') }));
    check('營收獵股：重新整理後還是營收獵股、條件跟排序都記得', kept.view === 'hunt' && kept.chip && kept.sort, kept);
    // 這台記的東西壞掉／族群已經不在：不能整張表變空
    await page.evaluate(() => localStorage.setItem('rhState', JSON.stringify({ f: { val: true, st: 99, chip60: 'x' }, sort: 'bogus', group: '不存在的族群' })));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof openRevenuePanel === 'function', null, { timeout: 90000 });
    await page.evaluate(() => openRevenuePanel());
    await page.waitForSelector('#rhCount', { timeout: 20000 });
    const stale = await page.evaluate(() => ({ group: rhState.group, sel: document.getElementById('rhGroup').value, st: rhState.f.st, chip: rhState.f.chip60, sort: rhState.sort, count: Number(document.getElementById('rhCount').textContent.replace(/,/g, '')) }));
    check('營收獵股：記住的族群不在了／條件壞掉 → 回到全部族群、預設條件', stale.group === '' && stale.sel === '' && stale.st === 0 && stale.chip === false && stale.sort === 'revScore' && stale.count === huntExpect(F, '', '').length, stale);
    await page.evaluate(() => { rhState.f = Object.assign({}, RH_DEF_F); rhState.sort = 'revScore'; rhSave(); rhRender(true); });
    // 後端還沒有這個端點（新分頁：營收獵股那頁是記住的，打開就會問）
    mode.hunt = '404';
    const p3 = await openPage(context, '');
    await p3.page.evaluate(() => openRevenuePanel());
    const msgOf = () => p3.page.waitForFunction(() => { const m = document.querySelector('#rhSec .rh-msg'); return !!m && m.textContent.indexOf('讀取中') < 0 && m.textContent; }, null, { timeout: 15000 }).then((h) => h.jsonValue());
    let msg = await msgOf();
    await shot(p3.page, 'desktop_hunt_404');
    check('營收獵股：後端 404 → 「後端還沒更新，稍後再看」', String(msg).indexOf('後端還沒更新，稍後再看') === 0, msg);
    mode.hunt = '502';
    await p3.page.evaluate(() => { rhState.err = ''; rhLoad(true); });
    msg = await msgOf();
    check('營收獵股：後端 502 → 「後端還沒更新，稍後再看」', String(msg).indexOf('後端還沒更新，稍後再看') === 0, msg);
    mode.hunt = 'ok';
    await p3.page.click('[data-rh-retry]');
    await p3.page.waitForSelector('#rhCount', { timeout: 15000 });
    check('營收獵股：後端好了按「再試一次」就出來', await p3.page.evaluate(() => Number(document.getElementById('rhCount').textContent) > 0));
    errors.push(...p3.errors);
    await p3.page.close();
    await page.evaluate(() => rvSetView('rank'));
    check('切回「營收成長榜」', await page.evaluate(() => document.getElementById('revTitle').textContent === '每月營收成長榜' && !!document.querySelector('#revBody [data-rv-view="rank"].on')));
    await page.waitForTimeout(500);
    check('電腦版：沒有程式錯誤', errors.length === 0, errors);
  } catch (err){
    check('電腦版（整段跑不完）', false, String((err && err.stack) || err).split('\n').slice(0, 3).join(' | '));
    await shot(page, 'desktop_fail');
  } finally { await context.close(); }
}

async function compactPane(browser){
  // 看盤版面：點股票會開 1×1 的小格子（compact=1，另一個頁面），格子裡看不到「📊 營收」鈕 → 右鍵選單「📊 營收卡」，卡片要開在主畫面、蓋在看盤版面上面
  const context = await newContext(browser, { viewport: { width: 1280, height: 800 } });
  const { page, errors } = await openPage(context, '', () => typeof xqbQuickOpen === 'function' && typeof openRevChart === 'function');
  try {
    await page.evaluate(() => xqbQuickOpen('4916', '事欣科', 'daily'));
    let frame = null;
    for (let k = 0; k < 120 && !frame; k++){
      for (const f of page.frames()){
        if (f === page.mainFrame() || f.url().indexOf('embed=chart') < 0) continue;
        const ok = await f.evaluate(() => typeof currentChart === 'object' && currentChart && currentChart.code === '4916' && Array.isArray(currentChart.bars) && currentChart.bars.length > 20).catch(() => false);
        if (ok){ frame = f; break; }
      }
      if (!frame) await page.waitForTimeout(500);
    }
    if (!frame) throw new Error('看盤版面的格子沒有畫出 4916');
    const info = await frame.evaluate(() => ({ url: location.search, compact: document.body.classList.contains('chart-compact'), btnHidden: (() => { const b = document.getElementById('cmRevBtn'); return !b || b.offsetWidth === 0; })() }));
    await frame.evaluate(() => document.getElementById('chartModalInner').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 300, clientY: 260 })));
    await frame.waitForSelector('#xqCtxMenu:not([hidden]) button', { timeout: 5000 });
    const first = await frame.evaluate(() => document.querySelector('#xqCtxMenu button').textContent);
    await shot(page, 'board_menu');
    await frame.click('#xqCtxMenu button');
    await waitCard(page, '4916');
    await page.waitForTimeout(300);
    const top = await page.evaluate(() => {
      const m = document.getElementById('rcModal'), r = document.querySelector('#rcBody .rcc').getBoundingClientRect(), el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { open: !m.hidden, code: rcState.code, onTop: !!(el && el.closest('#rcModal')), board: !document.getElementById('xqBoard').hidden, zRc: getComputedStyle(m).zIndex };
    });
    await shot(page, 'board_card');
    check('看盤版面小格子：「📊 營收」鈕看不到，右鍵選單第一項是「📊 營收卡」', info.compact && info.btnHidden && first === '📊 營收卡', { info, first });
    check('看盤版面小格子：按了在主畫面打開這檔的營收卡，蓋在看盤版面上面', top.open && top.code === '4916' && top.board && top.onTop, top);
    await page.keyboard.press('Escape');   // 鍵盤要送到主畫面（卡片打開時把焦點拉過來）；Esc 只關營收卡，看盤版面留著
    const esc = await page.evaluate(() => ({ rc: document.getElementById('rcModal').hidden, board: !document.getElementById('xqBoard').hidden }));
    check('看盤版面：Esc 先關營收卡（看盤版面還在）', esc.rc && esc.board, esc);
    check('看盤版面：沒有程式錯誤', errors.length === 0, errors);
  } catch (err){
    check('看盤版面（整段跑不完）', false, String((err && err.stack) || err).split('\n').slice(0, 3).join(' | '));
    await shot(page, 'board_fail');
  } finally { await context.close(); }
}

async function phone(browser){
  const context = await newContext(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  const { page, errors } = await openPage(context, '?shell=1', () => typeof mShell !== 'undefined' && mShell.on && mShell.built && typeof openRevChart === 'function');
  try {
    // 選股頁「營收獵股」
    await page.evaluate(() => { mShell.tab = 'intel'; mShell.view = null; mRender(); });
    await page.waitForSelector('[data-mstk="tab:revhunt"]', { timeout: 10000 });
    await page.click('[data-mstk="tab:revhunt"]');
    await page.waitForSelector('#rhCount', { timeout: 20000 });
    const h = await page.evaluate(() => ({ open: !document.getElementById('revModal').hidden, title: document.getElementById('revTitle').textContent, w: document.getElementById('revInner').getBoundingClientRect().width }));
    await shot(page, 'phone_hunt');
    check('手機：選股頁「營收獵股」打開營收獵股', h.open && h.title === '營收獵股' && h.w > 340, h);
    const stick = await page.evaluate(() => {
      const sc = document.querySelector('#rhRes .rv-scroll'), td = document.querySelector('#rhRes tr[data-rh-code] td.rh-stk'), x0 = td.getBoundingClientRect().left;
      sc.scrollLeft = 260;
      const r = td.getBoundingClientRect(), el = document.elementFromPoint(r.left + 10, r.top + r.height / 2);
      const out = { scrolled: sc.scrollLeft, x0: Math.round(x0), x1: Math.round(r.left), nameOnTop: !!(el && el.closest('td.rh-stk')), rank: (td.querySelector('.rh-rk2') || {}).textContent || '' };
      sc.scrollLeft = 0;
      return out;
    });
    check('手機：營收獵股表格左右捲動時股票欄固定在左邊（名次併在股票欄）', stick.scrolled > 0 && Math.abs(stick.x1 - stick.x0) <= 1 && stick.nameOnTop && stick.rank === '1', stick);
    const order = await page.evaluate(() => [...document.querySelectorAll('#rhRes tr[data-rh-code]')].map((tr) => tr.dataset.rhCode));
    await page.tap('#rhRes tr[data-rh-code="' + order[0] + '"] td.rh-stk');
    await waitCard(page, order[0]);
    // 左滑＝下一檔
    const swipe = (dx) => page.evaluate((d) => {
      const m = document.getElementById('rcModal'), mk = (x) => new Touch({ identifier: 1, target: m, clientX: x, clientY: 420 });
      m.dispatchEvent(new TouchEvent('touchstart', { touches: [mk(200)], changedTouches: [mk(200)], bubbles: true }));
      m.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [mk(200 + d)], bubbles: true }));
    }, dx);
    await swipe(-140); await waitCard(page, order[1]);
    check('手機：往左滑 → 下一檔（2 / ' + order.length + '）', await page.evaluate(() => document.getElementById('rcCount').textContent) === '2 / ' + order.length);
    await swipe(140); await waitCard(page, order[0]);
    check('手機：往右滑 → 上一檔（1 / ' + order.length + '）', await page.evaluate(() => document.getElementById('rcCount').textContent) === '1 / ' + order.length);
    await page.evaluate(() => { document.getElementById('rcModal').hidden = true; closeRevenuePanel(); mShell.tab = 'home'; mRender(); });
    // 個股頁「資料」→「月營收」
    await page.evaluate(() => openStockChart('4916', '事欣科'));
    await page.waitForFunction(() => mShell.stock && mShell.stock.code === '4916' && !document.getElementById('mStock').hidden, null, { timeout: 10000 });
    await page.click('#msTabs button[data-mst="info"]');
    await page.waitForSelector('[data-mrev]', { timeout: 10000 });
    await page.click('[data-mrev]');
    await waitCard(page, '4916');
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const m = document.getElementById('rcModal'), top = document.elementFromPoint(195, 420);
      const ch = document.querySelector('#rcBody .rcc-chart').getBoundingClientRect(), tb = document.querySelector('#rcBody .rcc-tbl').getBoundingClientRect();
      const inner = document.getElementById('rcInner');
      return { code: rcState.code, zRc: Number(getComputedStyle(m).zIndex), zStock: Number(getComputedStyle(document.getElementById('mStock')).zIndex), topInRc: !!(top && top.closest('#rcModal')),
        stacked: ch.bottom <= tb.top + 1 && Math.abs(ch.left - tb.left) < 30, chartW: Math.round(ch.width), tblFont: parseFloat(getComputedStyle(document.querySelector('#rcBody .rcc-tbl td')).fontSize),
        txtFont: parseFloat(getComputedStyle(document.querySelector('#rcBody .rcc-txt')).fontSize), noHScroll: inner.scrollWidth <= inner.clientWidth + 1, flip: !document.getElementById('rcFlip').hidden };
    });
    await shot(page, 'phone_card');
    await page.evaluate(() => { const el = document.getElementById('rcInner'); el.scrollTop = el.scrollHeight; });
    await shot(page, 'phone_card_bottom');   // 捲到下面：題材、入選原因、未來觀察
    await page.evaluate(() => { document.getElementById('rcInner').scrollTop = 0; });
    check('手機：個股頁「月營收」直接開這一檔的營收卡，蓋在個股頁上面', r.code === '4916' && r.topInRc && r.zRc > r.zStock, r);
    check('手機：圖在上、表在下（字不小於 14px、沒有左右捲動）', r.stacked && r.chartW > 300 && r.tblFont >= 14 && r.txtFont >= 14 && r.noHScroll, r);
    check('手機：從個股頁開（單一檔）沒有翻頁鈕', !r.flip, r);
    // 上一頁：先只關營收卡，個股頁留著；再按一次上一頁才關個股頁
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => document.getElementById('rcModal').hidden, null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);
    const b1 = await page.evaluate(() => ({ rc: !document.getElementById('rcModal').hidden, stock: !!mShell.stock && !document.getElementById('mStock').hidden }));
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => !mShell.stock || document.getElementById('mStock').hidden, null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(300);
    const b2 = await page.evaluate(() => ({ rc: !document.getElementById('rcModal').hidden, stock: !!mShell.stock && !document.getElementById('mStock').hidden }));
    check('手機：營收卡開著按上一頁只關營收卡（個股頁還在），再按一次才關個股頁', !b1.rc && b1.stock && !b2.rc && !b2.stock, { b1, b2 });
    check('手機：沒有程式錯誤', errors.length === 0, errors);
  } catch (err){
    check('手機（整段跑不完）', false, String((err && err.stack) || err).split('\n').slice(0, 3).join(' | '));
    await shot(page, 'phone_fail');
  } finally { await context.close(); }
}

async function ipad(browser){
  const context = await newContext(browser, { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  const { page, errors } = await openPage(context, '');
  try {
    await page.evaluate(() => { rvState.view = 'hunt'; openRevenuePanel(); });
    await page.waitForSelector('#rhCount', { timeout: 20000 });
    await shot(page, 'ipad_hunt');
    const order = await page.evaluate(() => [...document.querySelectorAll('#rhRes tr[data-rh-code]')].map((tr) => tr.dataset.rhCode));
    await page.evaluate((c) => openRevChart(c, '', [...document.querySelectorAll('#rhRes tr[data-rh-code]')].map((tr) => ({ code: tr.dataset.rhCode, name: tr.dataset.rhName }))), '4916');
    await waitCard(page, '4916');
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const inner = document.getElementById('rcInner'), card = document.querySelector('#rcBody .rcc').getBoundingClientRect();
      return { w: innerWidth, cardW: Math.round(card.width), noHScroll: inner.scrollWidth <= inner.clientWidth + 1, count: document.getElementById('rcCount').textContent,
        cols: getComputedStyle(document.querySelector('#rcBody .rcc-grid')).gridTemplateColumns.split(' ').length,
        chartW: Math.round(document.querySelector('#rcBody .rcc-chart').getBoundingClientRect().width),
        axFont: Math.round(parseFloat(getComputedStyle(document.querySelector('#rcBody .rcc-ax')).fontSize) * document.querySelector('#rcBody .rcc-chart').getBoundingClientRect().width / 380 * 10) / 10,
        y3OneLine: (() => { const td = document.querySelector('#rcBody tr[data-rc-row="y3"] td'), lh = parseFloat(getComputedStyle(td).lineHeight) || 20; return td.getBoundingClientRect().height < lh * 1.6 + 8; })() };
    });
    await shot(page, 'ipad_card');
    check('iPad：營收卡放得下（沒有左右捲動）、圖在上表在下（圖最寬 460、x 軸字 ≥ 12px）、有名單可以翻', r.noHScroll && r.cardW > 300 && r.cols === 1 && r.chartW <= 461 && r.chartW >= 400 && r.axFont >= 12 && r.count === (order.indexOf('4916') + 1) + ' / ' + order.length, r);
    check('iPad：近 3 月年增一行放得下', r.y3OneLine, r);
    check('iPad：沒有程式錯誤', errors.length === 0, errors);
  } catch (err){
    check('iPad（整段跑不完）', false, String((err && err.stack) || err).split('\n').slice(0, 3).join(' | '));
  } finally { await context.close(); }
}

async function main(){
  pageHtml = await renderHome();
  stamp = (/const BUILD_STAMP = '([^']+)'/.exec(pageHtml) || ['', ''])[1];
  const browser = await chromium.launch();
  try {
    await desktop(browser);
    await compactPane(browser);
    await phone(browser);
    await ipad(browser);
  } finally { await browser.close(); }
  const bad = results.filter((r) => !r.ok);
  console.log('\n' + (bad.length ? '沒過：' + bad.length + ' 項（共 ' + results.length + ' 項）' : '全部通過（' + results.length + ' 項）') + (SHOTS ? '；截圖在 ' + SHOTS : ''));
  return bad.length ? 1 : 0;
}
if (require.main === module){
  main().then((code) => process.exit(code), (err) => { console.error('檢查跑不起來：' + String((err && err.stack) || err)); process.exit(1); });
}
