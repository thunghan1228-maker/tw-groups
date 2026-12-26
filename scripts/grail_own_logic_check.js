// 飆股雷達「自選條件」（月線攻防 多／空）的本機檢查（2026-12-18）。
// 不連線上：直接載入 src/index.js 那個 Worker，首頁 HTML 用本機小伺服器開起來，/api/grail-radar 回假資料（股票代號都是 91xx 假的），
// 用 Playwright 實際點一輪：標籤、回測說明、時間點按鈕、未定版標示、不套老師的均線分數篩選、老師的卡不受影響、HTML 字串不會變成標籤。
// 跑法：node build/assemble.js && node scripts/grail_own_logic_check.js      （要有 Playwright＋Chromium；Claude 雲端環境內建）
// 要留截圖：SHOTS=/某個資料夾 node scripts/grail_own_logic_check.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700)));
}

// ---- 假資料 ----
const BT_LONG = '回測（近 3 年全市場、6,127 次訊號、隔天開盤進、扣成本）：抱 1／3／5／10 天平均 −0.7／−0.8／−0.6／−0.2%，沒有優勢。是型態清單，不是勝率條件。';
const BT_SHORT = '回測（近 3 年全市場、4,698 次訊號）：小優勢。當避開／減碼警示，不是放空建議。';
const row = (c, n, extra) => Object.assign({ c, n, g: '', px: 100, chg: 2.5, vol: 5000, m: null, mcap: 100 }, extra || {});
function fixture(){
  const logics = [
    { key: 'rsword', saintId: 32, name: '假的老師邏輯', kind: '波段', times: ['13:00', '15:00'], desc: '老師的', calibration: { recall: 90, precision: 80 } },
    { key: 'ma20pbred', saintId: 901, name: '月線回測長紅站回（多）', kind: '波段', times: ['13:00', '15:00'], desc: '多方條件說明', calibration: null, own: true, side: 'long', bt: BT_LONG },
    { key: 'ma20bkblack', saintId: 901, name: '月線反彈長黑跌回（空）', kind: '波段', times: ['13:00', '15:00'], desc: '空方條件說明', calibration: null, own: true, side: 'short', bt: BT_SHORT },
  ];
  const run = (slot, source, stocks) => ({ slot, at: slot === '收盤' ? '14:41:00' : slot + ':20', source, n: stocks.length, stocks });
  return {
    status: 'ok', date: '2026-12-18', dates: ['2026-12-18', '2026-12-17'], updated: '2026-12-18T14:41:00+08:00',
    saints: [{ id: 32, name: '黑龍短沖' }, { id: 901, name: '自選・月線攻防（我們自己的條件，不是老師的）' }],
    logics, closeSlot: '收盤', nextSlot: null, note: 'x',
    runs: {
      rsword: { '13:00': run('13:00', 'mis', [row('9190', '老師的低分股', { m: 5 }), row('9191', '老師的高分股', { m: 14 })]), '15:00': run('15:00', 'mis', [row('9190', '老師的低分股', { m: 5 }), row('9191', '老師的高分股', { m: 14 })]) },
      ma20pbred: {
        '13:00': run('13:00', 'mis', [row('9101', '假多方', { m: 3, chg: 4.2 }), row('9103', '<img src=x onerror="window.__xss=1">', { chg: 3.1 })]),
        '15:00': run('15:00', 'mis', [row('9101', '假多方', { m: 3, chg: 4.4 })]),
        '收盤': run('收盤', 'official', [row('9101', '假多方', { m: 3, chg: 4.4 }), row('9104', '另一檔多', { m: null, chg: 2.2 })]),
      },
      ma20bkblack: {
        '13:00': run('13:00', 'mis', []), '15:00': run('15:00', 'mis', [row('9102', '假空方', { m: 1, chg: -4.6 })]),
        '收盤': run('收盤', 'official', [row('9102', '假空方', { m: 1, chg: -4.6 })]),
      },
    },
  };
}

let pageHtml = '', base = '', api = { body: JSON.stringify(fixture()) };
function startServer(){
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); res.end(pageHtml); return; }
    if (u.pathname === '/api/grail-radar'){ res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(api.body); return; }
    if (u.pathname.startsWith('/api/')){ res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end('{}'); return; }
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found');
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; resolve(server); }));
}
async function openPage(browser, opts){
  const context = await browser.newContext({ viewport: opts.viewport, deviceScaleFactor: 1, hasTouch: !!opts.touch, isMobile: !!opts.touch, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 500)));
  page.on('dialog', (dlg) => { errors.push('dialog: ' + dlg.message()); dlg.dismiss().catch(() => {}); });
  await page.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
  await page.clock.setFixedTime(new Date('2026-12-18T16:00:00+08:00'));   // 收盤後（沒有自動彈出時間點）
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof openGrailPanel === 'function' && !!document.getElementById('grailBody'), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.evaluate(() => openGrailPanel());
  await page.waitForFunction(() => document.querySelectorAll('#grailBody .gr-card').length > 0, null, { timeout: 8000 });
  return { context, page, errors };
}
const card = (page, key) => page.evaluate((k) => {
  const el = document.getElementById('gr-card-' + k);
  if (!el) return null;
  return { text: el.innerText, own: !!el.querySelector('.gr-own'), ownText: (el.querySelector('.gr-own') || {}).textContent || '', prov: !!el.querySelector('.gr-prov'), bt: (el.querySelector('.gr-bt') || {}).textContent || '',
    pills: [...el.querySelectorAll('.gr-slot')].map((b) => b.dataset.grSlot), sel: (el.querySelector('.gr-slot.sel') || {}).dataset ? el.querySelector('.gr-slot.sel').dataset.grSlot : null,
    codes: [...el.querySelectorAll('tr.gr-row')].map((r) => r.dataset.code), cal: (el.querySelector('.gr-cal') || {}).textContent || '' };
}, key);
async function shot(page, name){ if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } }

async function main(){
  const mod = await import(path.join(ROOT, 'src', 'index.js'));
  const ctx = { waitUntil(){}, passThroughOnException(){} };
  pageHtml = await require('./page_syntax_check.js').renderHome();   // 一整頁（程式放回網頁裡；Worker 現在把它另外當 /app.<版本>.js 送）
  const server = await startServer();
  const browser = await chromium.launch();
  try {
    // ── 桌機：預設看「收盤」（官方日K定版）
    {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 900 } });
      try {
        const L = await card(page, 'ma20pbred'), S = await card(page, 'ma20bkblack'), T = await card(page, 'rsword');
        check('自選條件：多、空兩張卡都在、標「自選・多」「自選・空」', !!L && !!S && L.ownText === '自選・多' && S.ownText === '自選・空', { L: L && L.ownText, S: S && S.ownText });
        check('老師的卡不受影響：沒有自選標籤、還是顯示對答案', !!T && !T.own && /對答案/.test(T.cal), T && { own: T.own, cal: T.cal });
        check('聖杯標題：「自選・月線攻防」那一組有出現（兩個邏輯）', await page.evaluate(() => /自選・月線攻防/.test(document.getElementById('grailBody').innerText) && /2 個邏輯/.test(document.getElementById('grailBody').innerText)));
        check('時間點按鈕：自選條件有 13:00、15:00、收盤；老師的只有 13:00、15:00', JSON.stringify(L.pills) === '["13:00","15:00","收盤"]' && JSON.stringify(S.pills) === '["13:00","15:00","收盤"]' && JSON.stringify(T.pills) === '["13:00","15:00"]', { L: L.pills, S: S.pills, T: T.pills });
        check('預設停在「收盤」（定版）：多 2 檔、空 1 檔，沒有「盤中・未定版」', L.sel === '收盤' && JSON.stringify(L.codes) === '["9101","9104"]' && S.sel === '收盤' && JSON.stringify(S.codes) === '["9102"]' && !L.prov && !S.prov, { L, S });
        check('回測說明一直看得到（不用按 ?）：兩張卡都有；老師的卡沒有', /沒有優勢/.test(L.bt) && /避開／減碼/.test(S.bt) && T.bt === '', { L: L.bt, S: S.bt, T: T.bt });
        // 13:00 那一輪：標未定版；15:00（收盤後最後報價）不標
        await page.click('#gr-card-ma20pbred [data-gr-slot="13:00"]');
        const L13 = await card(page, 'ma20pbred');
        check('點 13:00：標「盤中・未定版」、名單換成那一輪', L13.prov && L13.sel === '13:00' && L13.codes.includes('9101') && L13.codes.includes('9103'), L13);
        await page.click('#gr-card-ma20pbred [data-gr-slot="15:00"]');
        const L15 = await card(page, 'ma20pbred');
        check('點 15:00：不標未定版（15:00 是收盤後的最後報價）；上一輪有、這一輪掉出去的標「消失」', !L15.prov && L15.sel === '15:00' && L15.codes[0] === '9101' && /9103[\s\S]*15:00 消失/.test(L15.text), L15);
        await page.click('#gr-card-ma20pbred [data-gr-slot="收盤"]');
        // 老師的均線分數篩選（波段 ≥12）：老師那張只剩高分股；自選條件的不受影響（分數 3、1、沒有的都還在）
        await page.selectOption('[data-gr-filter="maSwing"]', '12');
        const T12 = await card(page, 'rsword'), L12 = await card(page, 'ma20pbred'), S12 = await card(page, 'ma20bkblack');
        check('波段均線 ≥12：老師的卡只剩高分股；自選條件（含空方弱勢股）不套這個篩選', JSON.stringify(T12.codes) === '["9191"]' && JSON.stringify(L12.codes) === '["9101","9104"]' && JSON.stringify(S12.codes) === '["9102"]', { T: T12.codes, L: L12.codes, S: S12.codes });
        await page.selectOption('[data-gr-filter="maSwing"]', '0');
        // 成交量篩選照樣套用（所有卡一視同仁）
        await page.selectOption('[data-gr-filter="vol"]', '10000');
        const Lv = await card(page, 'ma20pbred');
        check('成交量 ≥10000：自選條件也照篩（量 5000 的都不見）', !Lv || Lv.codes.length === 0, Lv && Lv.codes);
        await page.selectOption('[data-gr-filter="vol"]', '0');
        // 惡意股名：當成字顯示
        await page.click('#gr-card-ma20pbred [data-gr-slot="13:00"]');
        const xss = await page.evaluate(() => ({ x: window.__xss || 0, imgs: document.querySelectorAll('#grailBody img').length, shown: /<img src=x/.test(document.getElementById('gr-card-ma20pbred').innerText) }));
        check('股名裡的 HTML 當成字顯示、不會變成標籤', xss.x === 0 && xss.imgs === 0 && xss.shown, xss);
        await shot(page, 'grail_own_desktop');
        // 條件說明：按 ? 才出現
        await page.click('#gr-card-ma20bkblack [data-gr-info]');
        check('按 ?：看得到空方條件說明', await page.evaluate(() => /空方條件說明/.test(document.getElementById('gr-card-ma20bkblack').innerText)));
        check('桌機：沒有 pageerror', errors.length === 0, errors);
      } finally { await context.close(); }
    }
    // ── 手機：不爆版
    {
      const { context, page, errors } = await openPage(browser, { viewport: { width: 390, height: 844 }, touch: true });
      try {
        const m = await page.evaluate(() => { const el = document.getElementById('grailInner'); return { sw: el.scrollWidth, cw: el.clientWidth, tags: document.querySelectorAll('#grailBody .gr-own').length }; });
        check('手機：自選條件兩張卡的標籤都在、版面沒有橫向捲動', m.tags === 2 && m.sw <= m.cw + 1, m);
        await shot(page, 'grail_own_phone');
        check('手機：沒有 pageerror', errors.length === 0, errors);
      } finally { await context.close(); }
    }
    // ── 後端還沒有自選條件（舊資料）：頁面照常，沒有自選那一組
    {
      const old = fixture();
      old.logics = old.logics.filter((l) => !l.own); old.saints = old.saints.filter((s) => s.id !== 901); delete old.runs.ma20pbred; delete old.runs.ma20bkblack;
      api.body = JSON.stringify(old);
      const { context, page, errors } = await openPage(browser, { viewport: { width: 1280, height: 900 } });
      try {
        const n = await page.evaluate(() => ({ own: document.querySelectorAll('#grailBody .gr-own').length, cards: document.querySelectorAll('#grailBody .gr-card').length }));
        check('舊資料（沒有自選條件）：只剩老師的卡、沒有錯誤', n.own === 0 && n.cards === 1 && errors.length === 0, { n, errors });
      } finally { await context.close(); api.body = JSON.stringify(fixture()); }
    }
  } finally { await browser.close(); server.close(); }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length ? '有 ' + failed.length + ' 項失敗（共 ' + results.length + ' 項）' : '全部通過（' + results.length + ' 項）');
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
