// 營收分數（第三批，2026-12-20 使用者「也加」）：機器人條列（機器人視窗、首頁機器人欄）、盤中訊號條列（訊號中心、訊號分頁視窗）、
// 個股訊號追蹤（視窗＋首頁那一欄）、手機殼自選股分頁／個股排行。
// 每一處都查：分數對、≥4 紅底／<2.5 灰、點分數只開營收卡（不開 K 線、不選那檔）、← → 名單＝畫面順序、資料晚到會自己補上、版面不溢出／不錯位。
// 用法：node scripts/rev_score_more_check.js（全部用編的代號 9101～9107，不打線上 API）
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const U = 'https://tw-groups.judystock.workers.dev/';
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok ? '' : '\n        -> ' + JSON.stringify(detail).slice(0, 900)));
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const HUNT = { status: 'ok', fields: ['code', 'name', 'group', 'revScore', 'yoy'], rows: [['9101', '測一', '甲', 4.5, 30], ['9102', '測二', '甲', 2.0, 5], ['9103', '測三', '乙', 3.2, 12], ['9104', '測四', '乙', null, null], ['9105', '測五', '丙', 5.0, 80], ['9106', '測六', '丙', 0.0, -20]], count: 6 };
const SCORES = { 9101: '4.5', 9102: '2.0', 9103: '3.2', 9104: '—', 9105: '5.0', 9106: '0.0' };
const NM = { 9101: '測一', 9102: '測二科技', 9103: '測三', 9104: '測四', 9105: '測五精密', 9106: '測六', 9107: '測七' };
const quotes = { 9101: { price: 10, changePercent: 1 }, 9102: { price: 20, changePercent: 5 }, 9103: { price: 30, changePercent: -2 }, 9104: { price: 40, changePercent: 3 }, 9105: { price: 50, changePercent: 0.5 }, 9106: { price: 60, changePercent: 9 } };
const mk = (code) => ({ code, name: NM[code] || undefined, addedAt: '2026-12-01' });
const seedW = () => ({ groups: [{ id: 'g1', name: '自選', items: ['9101', '9102', '9103', '9104', '9105', '9106'].map(mk) }, { id: 'g2', name: '雜', items: ['IDX_TAIEX', '0050', '9101'].map(mk) }], settings: { sfMig: 2 } });
const T = (hm) => Date.parse('2026-12-17T' + hm + ':00+08:00');
const LOG = [['09:05', '9101'], ['09:20', '9103'], ['10:01', '9101'], ['10:30', '0050'], ['11:11', '9106']].map(([hm, c]) => ({ ts: T(hm), time: hm, code: c, name: NM[c] || '', label: '🔔 站上 10', bull: true, note: '提醒' }));
const lsW = () => ({ watchData: JSON.stringify({ data: seedW(), version: 0 }), watchSort: 'manual', watchView: 'live', watchActive: 'g1', mWlGrp: 'g1',
  trackState: JSON.stringify({ date: '2026-12-17', seen: [], fired: [], log: LOG, sigCodes: [], launchCodes: [] }) });
// 機器人 200（均20 轉彎）用的盤中訊號：9107 不在營收獵股表
const SIG200 = { status: 'ok', signals: ['9101', '9102', '9103', '9104', '9105', '9106', '9107'].map((c, i) => ({ ticker: c, name: NM[c], groupName: i % 2 ? '測試很長的族群名稱ABCDEFG' : '甲', barTs: Date.UTC(2026, 11, 17, 1, 5 + i * 5), price: 10 + i })) };
const ST = (side) => ({ status: 'ok', date: '2026-12-17', rule: { min: 12, max: 3 }, groupCount: 60, count: 4,
  groups: [{ rank: side === 'strong' ? 1 : 60, name: '甲族群', avg: 12.3, n: 5, rows: ['9101', '9102', '9104', '9107'].map((c, i) => ({ code: c, name: NM[c], sum: 13 - i, close: 10 + i })) }] });

async function newPage(browser, opt){
  opt = opt || {};
  const ctx = await browser.newContext(Object.assign({ viewport: { width: opt.vw || 1366, height: opt.vh || 900 }, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, opt.mobile ? { isMobile: true, hasTouch: true } : {}));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('__seeded')){ Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('__seeded', '1'); } } catch (_) {} },
    Object.assign({ chipAsof: 'day', mStkMin: '3' }, opt.ls || {}));
  await ctx.clock.install({ time: new Date('2026-12-17T10:30:00Z') });   // 固定時鐘（18:30 台北、盤後）
  const page = await ctx.newPage();
  const errs = [], hunt = { n: 0 };
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  const html = await renderHome();
  await page.route((u) => u.origin + u.pathname === U, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  await page.route('**/api/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await page.route('**/api/watch-quotes**', (r) => {
    const codes = (new URL(r.request().url()).searchParams.get('codes') || '').split(',');
    const q = {};
    codes.forEach((c) => { if (quotes[c]) q[c] = Object.assign({ name: NM[c], change: 0, volume: 1000, limitUp: false, limitDown: false }, quotes[c]); });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ quotes: q }) });
  });
  await page.route('**/api/intraday-signals**', (r) => { const k = new URL(r.request().url()).searchParams.get('kind'); r.fulfill({ contentType: 'application/json', body: JSON.stringify(k === 'ma20turnDown' ? SIG200 : { status: 'ok', signals: [] }) }); });
  await page.route('**/api/ma-strength**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(ST(new URL(r.request().url()).searchParams.get('side'))) }));
  await page.route('**/api/revenue-hunt**', async (r) => { hunt.n += 1; if (opt.huntDelay) await new Promise((x) => setTimeout(x, opt.huntDelay)); r.fulfill({ contentType: 'application/json', body: JSON.stringify(HUNT) }); });
  await page.goto(U, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal{display:none !important}' });
  await page.waitForFunction(() => typeof botRun === 'function' && typeof openTrackPanel === 'function' && typeof openSignalCenter === 'function' && typeof rvsOf === 'function' && typeof mShell === 'object', null, { timeout: 20000 });
  await page.evaluate(() => { window.__oc = []; window.openStockChart = function(c, n){ window.__oc.push(c + ',' + n); }; });   // 記下「開 K 線」，不真的開
  return { ctx, page, errs, hunt };
}
// 營收卡開了沒、開的是哪檔、← → 名單、有沒有誤開 K 線
const rcInfo = (page) => page.evaluate(() => {
  const m = document.getElementById('rcModal');
  const b = m.querySelector('.chips-inner').getBoundingClientRect(), el = document.elementFromPoint(b.left + b.width / 2, b.top + 20);
  return { open: !m.hidden, code: rcState.code, name: rcState.name, list: (rcState.list || []).map((x) => x.code), names: (rcState.list || []).map((x) => x.name), oc: window.__oc.slice(), top: !!(el && el.closest('#rcModal')) };
});
const rcClose = (page) => page.evaluate(() => { document.getElementById('rcModal').hidden = true; window.__oc = []; });
const tagOf = (el) => el ? el.textContent + (el.dataset.rvCell ? '' : '(不能點)') + (el.classList.contains('rvs-hi') || el.querySelector('.rvs-hi') ? '[紅]' : el.classList.contains('rvs-lo') || el.querySelector('.rvs-lo') ? '[灰]' : '') : 'NOTAG';
const WANT = { 9101: '營4.5[紅]', 9102: '營2.0[灰]', 9103: '營3.2', 9104: '營—', 9105: '營5.0[紅]', 9106: '營0.0[灰]' };

(async () => {
  const browser = await chromium.launch();
  const allErrs = [];

  // ── B. 機器人視窗：機器人 200（一檔一列 b32-row），資料晚到 ──
  {
    const { ctx, page, errs, hunt } = await newPage(browser, { vw: 1700, huntDelay: 1200 });
    await page.evaluate(() => {
      window.__br = []; const o = window.botRerunCols; window.botRerunCols = function(){ window.__br.push(new Error().stack || ''); return o.apply(this, arguments); };
      openBotPanel(); botRun('200');
    });
    await page.waitForSelector('#botBody .b32-row[data-bot-code="9101"]', { timeout: 10000 });
    const pre = await page.evaluate(() => ({ tags: document.querySelectorAll('#botBody .bot-rv').length, h: Math.round(document.querySelector('#botBody .b32-row[data-bot-code="9101"]').getBoundingClientRect().height) }));
    check('機器人 200：獵股資料還沒到，先不畫標籤', pre.tags === 0, pre);
    await page.waitForFunction(() => document.querySelectorAll('#botBody .b32-row .b32-grp > .bot-rv:first-child').length >= 6, null, { timeout: 8000 }).catch(() => {});
    const r = await page.evaluate((tagSrc) => {
      const tagOf = new Function('return ' + tagSrc)();
      const rows = [...document.querySelectorAll('#botBody .b32-row[data-bot-code]')];
      return {
        tags: Object.fromEntries(rows.map((x) => [x.dataset.botCode, tagOf(x.querySelector('.b32-grp > .bot-rv:first-child'))])),
        names: rows.filter((x) => x.querySelector('.bot-rv[data-rv-cell]')).every((x) => x.querySelector('.bot-rv').dataset.name === x.dataset.botName && x.querySelector('.bot-rv').dataset.rvCell === x.dataset.botCode),
        h: Math.round(rows[0].getBoundingClientRect().height),
        list: !!document.querySelector('#botBody .bot-msg[data-rv-list]'),
        inside: rows.every((x) => { const t = x.querySelector('.bot-rv'); if (!t) return true; const a = t.getBoundingClientRect(), g = x.querySelector('.b32-grp').getBoundingClientRect(); return a.left >= g.left - 0.5 && a.right <= g.right + 0.5 && a.top >= g.top - 1 && a.bottom <= g.bottom + 1; }),
        colOver: [...document.querySelectorAll('#botBody .bot-col')].map((c) => c.scrollWidth - c.clientWidth),
        bg: getComputedStyle(document.querySelector('#botBody .b32-row[data-bot-code="9101"] .bot-rv')).backgroundColor,
        via: window.__br.some((s) => /rvsRefresh/.test(s)),
      };
    }, tagOf.toString());
    check('機器人 200：資料到了 rvsRefresh 自己重畫', r.via, null);
    check('機器人 200：族群那行最前面「營x.x」，分數對、≥4 紅底、<2.5 灰，9107（獵股表沒有）不畫', same(Object.fromEntries(Object.keys(WANT).map((c) => [c, r.tags[c]])), WANT) && r.tags['9107'] === 'NOTAG' && /220, 38, 38/.test(r.bg), r);
    check('機器人 200：標籤帶代號＋股名、整格是 ← → 名單、列高不變、標籤在族群那格裡、格子不左右捲', r.names && r.list && Math.abs(r.h - pre.h) <= 1 && r.inside && r.colOver.every((v) => v <= 0), r);
    const order = await page.evaluate(() => [...document.querySelector('#botBody .bot-col[data-col-key="200"]').querySelectorAll('.bot-rv[data-rv-cell]')].map((e) => e.dataset.rvCell));
    await page.click('#botBody .b32-row[data-bot-code="9103"] .bot-rv');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 }).catch(() => {});
    let rc = await rcInfo(page);
    check('機器人 200：點 9103 標籤 → 開 9103 營收卡、名單＝這格順序、有股名、不開 K 線、營收卡在最上層', rc.open && rc.code === '9103' && rc.name === NM[9103] && same(rc.list, order) && rc.names.every(Boolean) && rc.oc.length === 0 && rc.top, { rc, order });
    await rcClose(page);
    await page.click('#botBody .b32-row[data-bot-code="9103"] .bot-stk');
    rc = await rcInfo(page);
    check('機器人 200：點股名照樣開 K 線、不開營收卡', !rc.open && rc.oc.length === 1 && /^9103,/.test(rc.oc[0]), rc);
    // 共用的 botStk：約 30 種機器人的行內股名
    const inl = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = botStk('9105', '測五精密', ' x') + botStk('0050', 'E', '') + botStk('9104', '測四', '') + botStk('9107', '測七', ''); return [...d.querySelectorAll('.bot-stk')].map((s) => { const n = s.nextElementSibling; return s.dataset.botCode + ':' + (n && n.classList.contains('bot-rv') ? n.textContent + (n.dataset.rvCell ? '' : '(不能點)') : 'NOTAG'); }); });
    check('行內股名（botStk）：股名後面接「營x.x」；ETF、獵股表沒有的不畫；資料不夠的「營—」可點', same(inl, ['9105:營5.0', '0050:NOTAG', '9104:營—', '9107:NOTAG']), inl);
    // 240：表頭多一顆「營收」排序（不加欄）
    await page.evaluate(() => {
      lastData = { groups: [{ name: '甲', avgChange: 1, stocks: ['9101', '9102', '9103', '9104', '9105', '9106'].map((c, i) => ({ code: c, name: '測' + c.slice(3), changePercent: i - 2, price: 10 + i })) }] };
      window.trendModel = () => ({ live: false, date: '2026-12-17', rows: ['9104', '9101', '9102', '9103', '9105', '9106', '9107'].map((c, i) => ({ code: c, name: '測' + c.slice(3), dist: -1, hiNow: 20, group: '甲', val5: 3, px: 10 + i, chgNow: 1, gainNow: 50 - i, score: 5 })) });
      try { localStorage.removeItem('botSort'); } catch (_){}
      botRun('240');
    });
    await page.waitForSelector('#botBody [data-bsort="240:rvs"]', { timeout: 5000, state: 'attached' }).catch(() => {});
    const ord240 = () => page.evaluate(() => { const col = document.querySelector('#botBody .bot-col[data-col-key="240"]'); return col ? [...col.querySelectorAll('.t240-row:not(.t240-head) .bot-stk')].map((e) => e.dataset.botCode) : []; });
    const cells240 = await page.evaluate(() => { const col = document.querySelector('#botBody .bot-col[data-col-key="240"]'); const head = col && col.querySelector('.t240-head'); const row = col && col.querySelector('.t240-row:not(.t240-head)'); return { head: head ? head.children.length : -1, row: row ? row.children.length : -1 }; });
    await page.evaluate(() => document.querySelector('#botBody [data-bsort="240:rvs"]').click());
    await page.waitForTimeout(300);
    const d1 = await ord240();
    await page.evaluate(() => document.querySelector('#botBody [data-bsort="240:rvs"]').click());
    await page.waitForTimeout(300);
    const d2 = await ord240();
    check('機器人 240：表頭「營收」排序：大到小、再按小到大，沒分數的都排最後；表頭格數＝列格數', same(d1, ['9105', '9101', '9103', '9102', '9106', '9104', '9107']) && same(d2, ['9106', '9102', '9103', '9101', '9105', '9104', '9107']) && cells240.head === cells240.row && cells240.head > 0, { d1, d2, cells240 });
    check('機器人：全市場表只抓一次', hunt.n === 1, hunt.n);
    allErrs.push(...errs); await ctx.close();
  }

  // ── B2. 首頁機器人欄（homeFixedBotColHtml）各寬度：列高不變、不溢出 ──
  {
    const { ctx, page, errs } = await newPage(browser, { vw: 1700 });
    await page.evaluate(async () => { await rhLoad(true); botAnswer('200'); });   // 先問一次 200，讓它去抓均20 轉彎的訊號
    await page.waitForFunction(() => /data-bot-code="9101"/.test(botAnswer('200') || ''), null, { timeout: 8000 }).catch(() => {});
    const r = await page.evaluate(() => {
      const out = [];
      for (const light of [false, true]){
        document.body.classList.toggle('home-light', light);
        for (const w of [310, 358, 440]){
          const box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0;width:' + w + 'px;z-index:1'; box.id = 'hxTest';
          const keep = rhState.data; rhState.data = null; rvsMapRef = null;
          box.innerHTML = homeFixedBotColHtml('200', true); document.body.appendChild(box);
          const h0 = [...box.querySelectorAll('.b32-row[data-bot-code]')].map((x) => Math.round(x.getBoundingClientRect().height));
          box.remove();
          rhState.data = keep; rhState.at = Date.now(); rvsMapRef = null;
          box.innerHTML = homeFixedBotColHtml('200', true); document.body.appendChild(box);
          const rows = [...box.querySelectorAll('.b32-row[data-bot-code]')];
          const bc = box.querySelector('.home-botcol');
          out.push({ light, w, rows: rows.length, tags: box.querySelectorAll('.b32-grp > .bot-rv').length, grow: rows.map((x, i) => Math.round(x.getBoundingClientRect().height) - h0[i]).filter((d) => d > 1).length, over: bc.scrollWidth - bc.clientWidth,
            out: [...box.querySelectorAll('.bot-rv')].filter((t) => t.getBoundingClientRect().right > box.getBoundingClientRect().right + 0.5).length });
          box.remove();
        }
      }
      return out;
    });
    check('首頁機器人欄（200）：310／358／440 寬、深淺兩種底：每列都有標籤、列高不變、不溢出', r.length === 6 && r.every((x) => x.rows >= 6 && x.tags === 6 && x.grow === 0 && x.over <= 0 && x.out === 0), r);
    allErrs.push(...errs); await ctx.close();
  }

  // ── S. 盤中訊號條列：訊號中心（特大買單、今日即時多、強勢股、大戶力）、資料晚到、點分數 ──
  const sigSeed = (page) => page.evaluate((NM) => {
    signalRefreshInFlight = true;   // 不讓背景輪詢把編的訊號換掉
    const T = (hm) => Date.parse('2026-12-17T' + hm + ':00+08:00');
    const ev = (code, kind, tabs, hm, label, isBuy) => ({ kind, tabs, time: hm, ts: T(hm), code, name: NM[code], label, isBuy, note: '同秒 3 筆｜合計 500 張｜約 1.2 億' });
    todaySignalEvents = [
      ev('9101', 'instantLargeBuy', ['now', 'bigBuy'], '09:05', '瞬間特大買單敲進', true),
      ev('9102', 'instantLargeBuy', ['now', 'bigBuy'], '09:15', '瞬間大單連續敲進', true),
      ev('9103', 'fourGateBuy', ['now', 'fourGateBuy'], '10:05', '四項精選強多', true),
      ev('9104', 'instantLargeBuy', ['now', 'bigBuy'], '11:05', '瞬間特大買單敲進', true),
      ev('9107', 'instantLargeBuy', ['now', 'bigBuy'], '11:15', '瞬間特大買單敲進', true),
      ev('9105', 'instantLargeSell', ['nowBear', 'bigSell'], '09:35', '瞬間特大賣單倒出', false),
      ev('9106', 'instantLargeSell', ['nowBear', 'bigSell'], '12:35', '瞬間特大賣單倒出', false),
      ev('9101', 'instantLargeBuy', ['now', 'bigBuy'], '12:45', '瞬間特大買單敲進', true),
    ];
    const rk = (code, pct, hm) => ({ code, name: NM[code], strengthPct: pct, netVolume: pct * 100, netAmount: pct * 1e7, holderAlgo: 'teacher', lastTs: T(hm) });
    mainForceRanking = [rk('9101', 12.3, '10:00'), rk('9103', 15.1, '10:10'), rk('9105', -11.2, '10:20'), rk('9106', -13.4, '10:30'), rk('9102', 3.2, '10:40')];
    mainForceRankingLoaded = true; signalDataIsReal = true;
    mainForceRankingInfo = { tradeDate: '2026-12-17', heldFrom: null };
  }, NM);
  // 標題列跟資料列：同一個欄位的中心點差多少（y＝一個在第一行、一個被擠到第二行）
  const sigAlign = (page, sel) => page.evaluate((sel) => {
    const lab = document.querySelector('#signalBody .signal-col-labels'); if (!lab) return null;
    const lc = lab.querySelector(sel); if (!lc) return null;
    const lr = lc.getBoundingClientRect();
    const rows = [...document.querySelectorAll('#signalBody .signal-row[data-code]')];
    return [...new Set(rows.map((r) => { const c = r.querySelector(sel); if (!c) return 'NOCELL'; const rr = c.getBoundingClientRect(); return String(Math.round(Math.abs((rr.left + rr.width / 2) - (lr.left + lr.width / 2)))) + ((rr.top - r.getBoundingClientRect().top > 28) !== (lr.top - lab.getBoundingClientRect().top > 28) ? 'y' : ''); }))];
  }, sel);
  for (const vw of [1280, 390]){
    const { ctx, page, errs, hunt } = await newPage(browser, { vw, vh: 900, mobile: vw <= 400, ls: vw <= 400 ? { mShellOff: '1' } : {}, huntDelay: vw === 1280 ? 1200 : 0 });
    await sigSeed(page);
    await page.evaluate(() => { window.__sr = []; const o = window.sigRefreshViews; window.sigRefreshViews = function(){ window.__sr.push(new Error().stack || ''); return o.apply(this, arguments); }; signalCenterState.activeTab = 'bigBuy'; openSignalCenter(); renderSignalCenter(); });
    await page.waitForSelector('#signalBody .signal-row[data-code="9101"] .sig-rv', { timeout: 8000 });
    if (vw === 1280){
      const pre = await page.evaluate(() => document.querySelector('#signalBody .signal-row[data-code="9101"] .sig-rv').textContent);
      const ok = await page.waitForFunction(() => document.querySelector('#signalBody .signal-row[data-code="9101"] .sig-rv').textContent === '4.5', null, { timeout: 8000 }).then(() => true, () => false);
      const via = await page.evaluate(() => window.__sr.some((s) => /rvsRefresh/.test(s)));
      check('訊號中心：獵股資料晚到，先「—」、到了 rvsRefresh 自己補上分數', pre === '—' && ok && via, { pre, ok, via });
    } else await page.waitForFunction(() => document.querySelector('#signalBody .signal-row[data-code="9101"] .sig-rv').textContent === '4.5', null, { timeout: 8000 }).catch(() => {});
    const r = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#signalBody .signal-row[data-code]')];
      const lab = document.querySelector('#signalBody .signal-col-labels');
      return { cells: rows.map((x) => { const c = x.querySelector('.sig-rv'); return x.dataset.code + ':' + (c ? c.textContent + (c.dataset.rvCell ? '' : '(不能點)') + (c.querySelector('.rvs-hi') ? '[紅]' : c.querySelector('.rvs-lo') ? '[灰]' : '') : 'NOCELL'); }),
        afterMa: rows.every((x) => { const c = x.querySelector('.sig-rv'); return c && c.previousElementSibling && c.previousElementSibling.classList.contains('sig-ma'); }),
        head: lab ? [...lab.children].map((s) => s.textContent.trim()) : [], over: (() => { const b = document.getElementById('signalBody'); return b.scrollWidth - b.clientWidth; })(),
        list: document.getElementById('signalBody').hasAttribute('data-rv-list') };
    });
    check(vw + ' 訊號中心（特大買單）：均線分數右邊一格營收分數，分數／顏色對，9107 不能點；標題列有「營收分數」；不左右捲', same(r.cells, ['9101:4.5[紅]', '9102:2.0[灰]', '9104:—', '9107:—(不能點)', '9101:4.5[紅]']) && r.afterMa && r.head.indexOf('營收分數') === r.head.indexOf('均線分數') + 1 && r.over <= 0 && r.list, r);
    const al = {};
    for (const sel of ['.sig-name', '.sig-ma', '.sig-rv']) al[sel] = await sigAlign(page, sel);   // 族群：編的代號沒有族群，那格是空的（高度 0），不比
    check(vw + ' 訊號中心：標題列跟每一列對齊（名稱、均線分數、營收分數，差 ≤ 3px、同一行）', Object.values(al).every((a) => a && a.every((d) => /^\d+$/.test(d) && Number(d) <= 3)), al);
    if (vw === 1280){
      const order = await page.evaluate(() => [...new Set([...document.querySelectorAll('#signalBody [data-rv-cell]')].map((e) => e.dataset.rvCell))]);
      await page.click('#signalBody .signal-row[data-code="9102"] .sig-rv');
      await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 }).catch(() => {});
      let rc = await rcInfo(page);
      check('訊號中心：點 9102 分數 → 開營收卡、名單＝畫面順序（同檔去重）、有股名、不開 K 線、營收卡在最上層', rc.open && rc.code === '9102' && same(rc.list, order) && rc.names.every(Boolean) && rc.oc.length === 0 && rc.top, { rc, order });
      await rcClose(page);
      await page.click('#signalBody .signal-row[data-code="9102"] .sig-name');
      await page.waitForTimeout(200);
      rc = await rcInfo(page);
      check('訊號中心：點股名照樣開 K 線', !rc.open && rc.oc.length === 1 && /^9102,/.test(rc.oc[0]), rc);
      await page.evaluate(() => { document.getElementById('signalModal').classList.remove('behind-chart'); window.__oc = []; });
      // 大戶力分頁、今日即時多（混了大戶力列）、強勢股
      for (const tab of ['bigHolderForceBull', 'now', 'strongStocks']){
        await page.evaluate((t) => { signalCenterState.activeTab = t; renderSignalCenter(); }, tab);
        await page.waitForTimeout(250);
        const t = await page.evaluate(() => { const rows = [...document.querySelectorAll('#signalBody [data-code]')].filter((x) => x.matches('.signal-row, .st-row')); return { n: rows.length, cells: rows.filter((x) => x.querySelector('.sig-rv')).length, ok: rows.filter((x) => x.querySelector('.sig-rv')).every((x) => { const c = x.querySelector('.sig-rv'); const want = { 9101: '4.5', 9102: '2.0', 9103: '3.2', 9104: '—', 9105: '5.0', 9106: '0.0', 9107: '—' }[x.dataset.code]; return c.textContent === want; }), labs: [...document.querySelectorAll('#signalBody .signal-col-labels')].map((l) => !!l.querySelector('.sig-rv')) }; });
        check('訊號中心「' + tab + '」：每列都有營收分數且數字對、每個標題列都有', t.n > 0 && t.cells === t.n && t.ok && t.labs.length > 0 && t.labs.every(Boolean), t);
      }
      // 盤中333（舊分段畫面）的列：均線分數右邊一格
      const race = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = raceColLabelsHtml({}) + raceStockRowHtml({ code: '9105', name: '測五精密', groupName: '甲', groupRank: 1, inGroupRank: 1, pct: 1.2, price: 100, strengthPct: null }, 0, {});
        return [...d.children].map((x) => { const c = x.querySelector('.race-rv'); return c ? c.textContent + '|' + (c.previousElementSibling && c.previousElementSibling.classList.contains('race-ma-score')) + '|' + (c.dataset.rvCell || '') : 'NOCELL'; }); });
      check('盤中333 列：均線分數右邊一格營收分數（標題、資料列）', same(race, ['營收分數|true|', '5.0|true|9105']), race);
      // 訊號分頁視窗（兩行排法：分數放第二行最前面）
      await page.evaluate(() => { document.getElementById('signalModal').hidden = true; sgtState.restored = true; sgtState.panes = [{ cols: [{ key: 'bigBuy', html: '' }] }, { cols: [] }]; sgtState.active = 0; openSgtPanel(); });
      await page.waitForSelector('#sgtBody .bot-col[data-col-key="bigBuy"] .signal-row[data-code="9101"] .sig-rv', { timeout: 5000 }).catch(() => {});
      const sg = await page.evaluate(() => { const col = document.querySelector('#sgtBody .bot-col[data-col-key="bigBuy"]'); if (!col) return null; const rows = [...col.querySelectorAll('.signal-row[data-code]')];
        return { list: col.hasAttribute('data-rv-list'), n: rows.length, cells: rows.map((x) => (x.querySelector('.sig-rv') || {}).textContent || 'NOCELL'), over: col.scrollWidth - col.clientWidth,
          line2: rows.every((x) => { const c = x.querySelector('.sig-rv'), l = x.querySelector('.sig-label'); if (!c || !l) return false; const a = c.getBoundingClientRect(), b = l.getBoundingClientRect(); return Math.abs((a.top + a.height / 2) - (b.top + b.height / 2)) < 6 && a.right <= b.left + 1; }) }; });
      check('訊號分頁視窗：每格是自己的 ← → 名單、分數在第二行訊號左邊、不左右捲', sg && sg.list && sg.n === 5 && same(sg.cells, ['4.5', '2.0', '—', '—', '4.5']) && sg.line2 && sg.over <= 0, sg);
      check('訊號中心：全市場表只抓一次', hunt.n === 1, hunt.n);
    }
    allErrs.push(...errs); await ctx.close();
  }

  // ── T. 個股訊號追蹤視窗：現況、今日訊號兩張表；提醒設定那張不動 ──
  const trkT = (page) => page.evaluate(() => {
    const colOf = (td) => { let n = 0, p = td.previousElementSibling; while (p){ n += p.colSpan || 1; p = p.previousElementSibling; } return n; };
    return [...document.querySelectorAll('#trackBody table.trk-table')].map((tb) => {
      const heads = [...tb.querySelectorAll('thead th')].map((th) => th.textContent.trim());
      const rows = [...tb.querySelectorAll('tbody tr')].map((tr) => { const td = tr.querySelector('td.rvs-td'); return { code: tr.dataset.code, span: [...tr.children].reduce((a, c) => a + (c.colSpan || 1), 0), rvCol: td ? colOf(td) : -1, rv: td ? td.textContent : 'NOCELL', click: !!(td && td.dataset.rvCell), cls: td && td.querySelector('.rvs-chip') ? td.querySelector('.rvs-chip').className : '' }; });
      return { heads, idx: heads.indexOf('營收分數'), rows };
    });
  });
  {
    const { ctx, page, errs, hunt } = await newPage(browser, { ls: lsW(), huntDelay: 1200 });
    await page.evaluate(() => { window.__rt = []; const o = window.renderTrack; window.renderTrack = function(){ window.__rt.push(new Error().stack || ''); return o.apply(this, arguments); }; openTrackPanel(); });
    await page.waitForSelector('#trackBody table.trk-table tr[data-code="9101"]', { timeout: 10000 });
    const pre = await page.evaluate(() => (document.querySelector('#trackBody table.trk-table tr[data-code="9101"] td.rvs-td') || {}).textContent || 'NOCELL');
    await page.waitForFunction(() => (document.querySelector('#trackBody table.trk-table tr[data-code="9101"] td.rvs-td') || {}).textContent === '4.5', null, { timeout: 8000 }).catch(() => {});
    const via = await page.evaluate(() => window.__rt.some((s) => /rvsRefresh/.test(s)));
    check('追蹤視窗：獵股資料晚到，先「—」、到了 rvsRefresh 自己重畫', pre === '—' && via, { pre, via });
    let t = await trkT(page);
    const [st, tl, al] = t;
    const cells = Object.fromEntries(st.rows.map((r) => [r.code, r.rv + (r.click ? '' : '(不能點)')]));
    check('追蹤「現況」：營收分數在漲跌幅、狀態中間，8 欄、每列 8 格、分數同一欄', st.heads[st.idx - 1] === '漲跌幅' && st.heads[st.idx + 1] === '狀態' && st.heads.length === 8 && st.rows.length === 8 && st.rows.every((r) => r.span === 8 && r.rvCol === st.idx), st);
    check('追蹤「現況」：分數對；指數、ETF「—」不能點；≥4 紅底、<2.5 灰', same(Object.fromEntries(Object.keys(SCORES).map((c) => [c, cells[c]])), SCORES) && cells.IDX_TAIEX === '—(不能點)' && cells['0050'] === '—(不能點)' &&
      /rvs-hi/.test(st.rows.find((r) => r.code === '9105').cls) && /rvs-lo/.test(st.rows.find((r) => r.code === '9106').cls), cells);
    check('追蹤「今日訊號」：營收分數在名稱、訊號中間，6 欄、每列 6 格', tl && tl.heads[tl.idx - 1] === '名稱' && tl.heads[tl.idx + 1] === '訊號' && tl.heads.length === 6 && tl.rows.length >= 5 && tl.rows.every((r) => r.span === 6 && r.rvCol === tl.idx), tl);
    check('追蹤「提醒設定」：不變（7 欄、沒有分數格）', al && al.heads.length === 7 && al.idx === -1 && al.rows.every((r) => r.span === 7 && r.rv === 'NOCELL'), al);
    const order = st.rows.filter((r) => r.click).map((r) => r.code);
    await page.click('#trackBody table.trk-table tr[data-code="9103"] td.rvs-td');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 }).catch(() => {});
    let rc = await rcInfo(page);
    check('追蹤「現況」：點 9103 分數 → 開營收卡、名單＝表順序、有股名、不開 K 線、營收卡在最上層', rc.open && rc.code === '9103' && same(rc.list, order) && rc.names.every(Boolean) && rc.oc.length === 0 && rc.top, { rc, order });
    await rcClose(page);
    await page.click('#trackBody table.trk-table >> nth=1 >> tr[data-code="9101"] >> nth=0 >> td.rvs-td');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 }).catch(() => {});
    rc = await rcInfo(page);
    const tlOrder = [...new Set(tl.rows.filter((r) => r.click).map((r) => r.code))];
    check('追蹤「今日訊號」：點分數 → 開營收卡、名單去重＝表順序、不開 K 線', rc.open && rc.code === '9101' && same(rc.list, tlOrder) && rc.oc.length === 0, { rc, tlOrder });
    await rcClose(page);
    await page.click('#trackBody table.trk-table tr[data-code="9106"] td.wl-stock');
    rc = await rcInfo(page);
    check('追蹤：點代號照樣開 K 線', !rc.open && rc.oc.length === 1 && /^9106,/.test(rc.oc[0]), rc);
    await page.evaluate(() => { document.getElementById('trackModal').classList.remove('behind-chart'); trkSetMuted(['9102'], true); renderTrack(true); });
    t = await trkT(page);
    const m2 = t[0].rows.find((r) => r.code === '9102');
    check('追蹤：關閉訊號的列也是 8 格、分數照樣顯示', m2 && m2.span === 8 && m2.rv === '2.0', m2);
    check('追蹤：全市場表只抓一次', hunt.n === 1, hunt.n);
    allErrs.push(...errs); await ctx.close();
  }
  for (const vw of [390, 1024]){
    const { ctx, page, errs } = await newPage(browser, { vw, vh: 844, mobile: vw <= 640, ls: Object.assign(lsW(), vw <= 640 ? { mShellOff: '1' } : {}) });
    await page.evaluate(async () => { await rhLoad(true); openTrackPanel(); });
    await page.waitForFunction(() => document.querySelector('#trackBody tr[data-code="9102"] td.rvs-td .rvs-chip'), null, { timeout: 8000 }).catch(() => {});
    const m = await page.evaluate(() => {
      const inner = document.getElementById('trackInner'), td = document.querySelector('#trackBody tr[data-code="9102"] td.rvs-td');
      if (!td) return { missing: true };
      td.scrollIntoView({ block: 'center', inline: 'center' });
      const b = td.getBoundingClientRect(), el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, inner: inner.scrollWidth - inner.clientWidth, hit: !!(el && (el === td || td.contains(el))) };
    });
    check(vw + ' 追蹤視窗：頁面、視窗不左右捲（表在自己的框裡捲）、分數格點得到', m.page <= 0 && m.inner <= 0 && m.hit, m);
    allErrs.push(...errs); await ctx.close();
  }

  // ── H. 首頁「個股訊號追蹤」那一欄：分數放在「狀態」格最前面（不另加欄，窄的時候狀態標籤才不會被擠掉） ──
  {
    const { ctx, page, errs } = await newPage(browser, { vw: 1700, ls: lsW() });
    await page.evaluate(async () => { await rhLoad(true); wlLoad && wlLoad(); });
    await page.waitForFunction(() => wl && wl.data && wl.data.groups && wl.data.groups.length >= 2, null, { timeout: 8000 }).catch(() => {});
    const r = await page.evaluate(() => {
      const out = [];
      for (const w of [500, 560, 760]){
        const box = document.createElement('div'); box.id = 'app2'; box.style.cssText = 'position:absolute;left:0;top:0;width:' + w + 'px;background:#fff;z-index:9';
        box.innerHTML = homeTrkColHtml(); document.body.appendChild(box);
        const col = box.querySelector('.htk-col'), hd = box.querySelector('.htk-hd');
        const rows = [...box.querySelectorAll('.hr-row.htk-g[data-code]')];
        out.push({ w, list: col.hasAttribute('data-rv-list'), head: [...hd.children].map((s) => s.textContent), tracks: getComputedStyle(hd).gridTemplateColumns.split(' ').length, kids: rows.map((x) => x.children.length),
          tags: Object.fromEntries(rows.map((x) => { const t = x.querySelector('.htk-st > .bot-rv:first-child'); return [x.dataset.code, t ? t.textContent + (t.dataset.rvCell ? '' : '(不能點)') : 'NOTAG']; })),
          align: rows.every((x) => { const a = x.querySelector('.htk-st').getBoundingClientRect(), b = hd.children[6].getBoundingClientRect(); return Math.abs(a.left - b.left) <= 1 && Math.abs(a.width - b.width) <= 1; }),
          stW: Math.min(...rows.map((x) => x.querySelector('.htk-st').getBoundingClientRect().width)),
          clip: rows.some((x) => { const st = x.querySelector('.htk-st').getBoundingClientRect(); return [...x.querySelectorAll('.htk-st > *')].some((e) => { const q = e.getBoundingClientRect(); return q.right > st.right + 0.5 || q.left < st.left - 0.5; }); }),
          over: col.scrollWidth - col.clientWidth });
        if (w === 760) window.__htkOrder = [...box.querySelectorAll('[data-rv-cell]')].map((e) => e.dataset.rvCell); else box.remove();
      }
      return out;
    });
    const ok = r.every((x) => x.list && x.head[5] === '大戶力' && x.head[6] === '營收・狀態' && x.head.length === 7 && x.tracks === 7 && x.kids.every((k) => k === 7) && x.align && x.stW >= 60 && !x.clip && x.over <= 0 &&
      ['9101', '9102', '9103', '9105', '9106'].every((c) => x.tags[c] === WANT[c].replace(/\[.\]/, '')) && x.tags['9104'] === '營—' && (x.tags['0050'] === undefined || x.tags['0050'] === 'NOTAG'));
    check('首頁個股訊號追蹤欄：「營收・狀態」格最前面是分數（7 欄、每列 7 格、跟標題對齊、狀態格夠寬、標籤沒被切）、分數對、ETF 不畫、不溢出', ok, r);
    const order = await page.evaluate(() => window.__htkOrder);
    await page.click('#app2 .hr-row.htk-g[data-code="9105"] .htk-st > .bot-rv');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 }).catch(() => {});
    const rc = await rcInfo(page);
    check('首頁個股訊號追蹤欄：點分數開營收卡、名單＝這欄順序、不開 K 線', rc.open && rc.code === '9105' && same(rc.list, [...new Set(order)]) && rc.oc.length === 0, { rc, order });
    allErrs.push(...errs); await ctx.close();
  }

  // ── M. 手機殼自選股分頁：代號旁「營x.x」；行情→個股排行也有 ──
  const mInfo = (page) => page.evaluate(() => {
    const rows = [...document.querySelectorAll('#mBody .m-row[data-mwl]')], b = document.getElementById('mBody');
    return {
      tags: Object.fromEntries(rows.map((r) => { const i = r.querySelector('.m-code i.m-rv'); return [r.dataset.mcode, i ? i.textContent + (i.dataset.rvCell ? '' : '(不能點)') + (i.classList.contains('rvs-hi') ? '[紅]' : i.classList.contains('rvs-lo') ? '[灰]' : '') : 'NOTAG']; })),
      cols: rows.map((r) => getComputedStyle(r.querySelector('.m-r1')).gridTemplateColumns.split(' ').length), head: document.querySelector('#mBody .m-colhead') ? getComputedStyle(document.querySelector('#mBody .m-colhead')).gridTemplateColumns.split(' ').length : 0,
      over: b.scrollWidth - b.clientWidth, docOver: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      fit: rows.every((r) => { const i = r.querySelector('i.m-rv'); if (!i) return true; const ir = i.getBoundingClientRect(), bar = r.querySelector('.m-bar').getBoundingClientRect(), row = r.getBoundingClientRect(); return ir.right <= bar.left + 0.5 && ir.left >= row.left; }),
      oneLine: rows.every((r) => { const i = r.querySelector('i.m-rv'); if (!i) return true; return i.getBoundingClientRect().top - r.querySelector('.m-code').getBoundingClientRect().top <= 5; }),
      order: [...b.querySelectorAll('[data-rv-cell]')].map((e) => e.dataset.rvCell), bad: /NaN|undefined/.test(b.innerHTML) };
  });
  {
    const { ctx, page, errs, hunt } = await newPage(browser, { vw: 390, vh: 844, mobile: true, ls: lsW(), huntDelay: 1200 });
    await page.waitForFunction(() => mShell.built, null, { timeout: 10000 }).catch(() => {});
    await page.evaluate(() => { window.__mr = []; const o = window.mRender; window.mRender = function(){ window.__mr.push(new Error().stack || ''); return o.apply(this, arguments); }; mShell.tab = 'wl'; mShell.view = null; mShell.wlGrp = 'g1'; mRender(); });
    await page.waitForSelector('#mBody .m-row[data-mwl] i.m-rv', { timeout: 10000 });
    const pre = (await mInfo(page)).tags;
    await page.waitForFunction(() => { const t = document.querySelector('#mBody .m-row[data-mcode="9101"] i.m-rv'); return t && t.textContent === '營4.5'; }, null, { timeout: 8000 }).catch(() => {});
    const via = await page.evaluate(() => window.__mr.some((s) => /rvsRefresh/.test(s)));
    check('手機自選股：資料還沒到先「營—」（不能點），到了 rvsRefresh 自己補上', Object.values(pre).every((v) => v === '營—(不能點)') && via, { pre, via });
    const m = await mInfo(page);
    check('手機自選股：代號旁「營x.x」分數對、≥4 紅底、<2.5 灰；格子還是 4 欄', same(m.tags, WANT) && m.cols.every((c) => c === 4) && m.head === 4 && !m.bad, m);
    for (const vw of [360, 390, 430]){
      await page.setViewportSize({ width: vw, height: 844 });
      await page.evaluate(() => mRender());
      await page.waitForTimeout(150);
      const x = await mInfo(page);
      check('手機自選股 ' + vw + '：不左右捲、標籤在代號那格（不壓到價格條）、不換行', x.over <= 0 && x.docOver <= 0 && x.fit && x.oneLine, x);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { mRender(); window.__rowClick = 0; document.getElementById('mApp').addEventListener('click', () => { window.__rowClick += 1; }); });
    await page.tap('#mBody .m-row[data-mcode="9103"] i.m-rv');
    await page.waitForFunction(() => !document.getElementById('rcModal').hidden, null, { timeout: 5000 }).catch(() => {});
    const t = await page.evaluate(() => ({ open: !document.getElementById('rcModal').hidden, code: rcState.code, list: rcState.list.map((x) => x.code), names: rcState.list.map((x) => x.name), stock: mShell.stock, rowClick: window.__rowClick }));
    check('手機自選股：點標籤開 9103 營收卡、名單＝自選股順序、有股名、沒有開個股頁', t.open && t.code === '9103' && same(t.list, ['9101', '9102', '9103', '9104', '9105', '9106']) && t.names.every(Boolean) && !t.stock && t.rowClick === 0, t);
    await page.evaluate(() => { document.getElementById('rcModal').hidden = true; });
    await page.tap('#mBody .m-row[data-mcode="9103"] .m-nm');
    await page.waitForTimeout(400);
    const s = await page.evaluate(() => ({ stock: mShell.stock && mShell.stock.code, rc: document.getElementById('rcModal').hidden }));
    check('手機自選股：點股名照樣開個股頁', s.stock === '9103' && s.rc, s);
    await page.evaluate(() => { mStockAct('back'); mShell.wlGrp = 'g2'; mRender(); });
    await page.waitForTimeout(200);
    const g2 = (await mInfo(page)).tags;
    check('手機自選股：指數不畫、ETF「營—」不能點', g2.IDX_TAIEX === 'NOTAG' && g2['0050'] === '營—(不能點)' && g2['9101'] === '營4.5[紅]', g2);
    await page.evaluate(() => {
      lastData = { groups: [{ name: '甲', avgChange: 1, stocks: ['9101', '9102', '9103'].map((c, i) => ({ code: c, name: '測' + c.slice(3), changePercent: 3 - i, price: 10 + i, value: 1e8 })) }] };
      mShell.tab = 'mk'; mShell.mkSub = 'rank'; mRender();
    });
    await page.waitForTimeout(200);
    const rk = await page.evaluate(() => ({ rows: document.querySelectorAll('#mBody .m-row').length, tags: [...document.querySelectorAll('#mBody .m-row')].map((r) => { const i = r.querySelector('i.m-rv'); return r.dataset.mcode + ':' + (i ? i.textContent : 'NOTAG'); }) }));
    check('手機行情→個股排行：每列代號旁也有「營x.x」', rk.rows > 0 && rk.tags.every((x) => /:營/.test(x)), rk);
    check('手機：全市場表只抓一次', hunt.n === 1, hunt.n);
    allErrs.push(...errs); await ctx.close();
  }

  check('沒有 pageerror', allErrs.length === 0, allErrs);
  await browser.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log('\n' + (results.length - bad) + '／' + results.length + ' 通過');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
