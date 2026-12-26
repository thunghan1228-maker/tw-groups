// 在 GitHub runner 用 Playwright（預設 WebKit＋iPhone 模擬）對線上頁面做「盤後籌碼排行點列開K線圖」的實機檢查。
// 沙盒裡沒有 WebKit，也連不到線上網址，所以用 mobile-check.yml 在 runner 上跑，結果印在 log 裡讀回來。
const { webkit, chromium, devices } = require('playwright');
const url = process.env.TARGET_URL || 'https://tw-groups.judystock.workers.dev/';
const deviceName = process.env.DEVICE || 'iPhone 13';
const engine = process.env.ENGINE || 'webkit';
const log = (label, obj) => console.log('## ' + label + ' ' + (obj === undefined ? '' : JSON.stringify(obj)));

(async () => {
  const browserType = engine === 'chromium' ? chromium : webkit;
  const browser = await browserType.launch();
  const context = await browser.newContext({ ...devices[deviceName], timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push('console.' + m.type() + ': ' + m.text()); });
  log('config', { engine, deviceName, url, ua: devices[deviceName].userAgent });
  // MODE=load（2026-12-26 網頁的程式改成另外一個檔 /app.<版本>.js）：只看「真的 Safari 核心開得起來嗎」——首頁、選股頁、只有 K 線圖那一頁各開一次，
  // 報程式有沒有跑起來（BUILD_STAMP）、程式檔抓了幾次、有沒有錯誤。不點任何東西；會讓後端去訂閱、回補的那幾條先擋掉（回空的），非 GET 一律不送。
  if (process.env.MODE === 'load'){
    const never = /^\/api\/(bars|bars1m|bars5range|bars1mrange|bars5ext|force-backfill|force5range|force1range|revenue-chart|warrant-mf|open-volume|hub|river-hit|extra-holder|chart-prefs|usage)(\/|$)/;
    await context.route('**/*', (r) => { const q = r.request(), u = new URL(q.url());
      if (q.method() !== 'GET') return r.abort();
      if (never.test(u.pathname)) return r.fulfill({ contentType: 'application/json', body: '{"status":"stub","bars":[],"rows":[]}' });
      return r.continue(); });
    const app = [];
    page.on('response', (res) => { try { const u = new URL(res.url()); if (/^\/app\.[^/]*\.js$/.test(u.pathname)) app.push({ path: u.pathname, status: res.status(), cc: res.headers()['cache-control'] || '', enc: res.headers()['content-encoding'] || '' }); } catch (_){} });
    const base = new URL(url).origin;
    for (const p of ['/', '/pick', '/?embed=chart&code=2330&name=%E5%8F%B0%E7%A9%8D%E9%9B%BB&tf=daily']){
      app.length = 0; errors.length = 0;
      const t0 = Date.now();
      await page.goto(base + p, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const ok = await page.waitForFunction(() => { try { return typeof BUILD_STAMP === 'string'; } catch (_){ return false; } }, null, { timeout: 45000 }).then(() => true, () => false);
      await page.waitForTimeout(3000);
      log('load ' + p, { ok, ms: Date.now() - t0, build: await page.evaluate(() => { try { return BUILD_STAMP; } catch (_){ return null; } }),
        retryMsg: await page.evaluate(() => !!document.getElementById('appRetryMsg')), bodyText: await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 80)),
        app: app.slice(), errors: errors.filter((e) => /pageerror/.test(e)).slice(0, 5) });
    }
    await browser.close();
    return;
  }
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => typeof openChipsPanel === 'function' && !!document.querySelector('[data-label="籌碼暴增雷達"]'), null, { timeout: 30000 });
  await page.waitForTimeout(2500);

  const state = () => page.evaluate(() => {
    const z = (id) => { const el = document.getElementById(id); return el ? getComputedStyle(el).zIndex : null; };
    const cm = document.getElementById('chartModal');
    const inner = document.getElementById('chartModalInner');
    const r = inner ? inner.getBoundingClientRect() : null;
    let topAtChart = null;
    if (r && !cm.hidden){
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      topAtChart = el ? (el.id || el.className || el.tagName) : null;
    }
    return {
      innerWidth: window.innerWidth, innerHeight: window.innerHeight, floating: useFloatingCharts(),
      chartHidden: cm.hidden, chartZ: z('chartModal'),
      chartRect: r && !cm.hidden ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] : null,
      topAtChart,
      code: currentChart.code, tf: currentChart.tf, bars: currentChart.bars ? currentChart.bars.length : null,
      chipsHidden: document.getElementById('chipsModal').hidden, chipsZ: z('chipsModal'),
      chipsBehind: document.getElementById('chipsModal').classList.contains('behind-chart'),
      signalHidden: document.getElementById('signalModal').hidden, signalZ: z('signalModal'),
      signalBehind: document.getElementById('signalModal').classList.contains('behind-chart'),
      chartWindows: document.querySelectorAll('#chartWindows .chart-float').length,
      bodyOverflow: document.body.style.overflow,
    };
  });
  log('initial', await state());

  await page.tap('[data-label="籌碼暴增雷達"]');
  await page.waitForFunction(() => !document.getElementById('chipsModal').hidden, null, { timeout: 10000 });
  const gotRows = await page.waitForFunction(() => document.querySelectorAll('#chipsBody .chips-row[data-code]').length > 0, null, { timeout: 45000 }).then(() => true).catch(() => false);
  log('panel', {
    gotRows,
    rows: await page.evaluate(() => document.querySelectorAll('#chipsBody .chips-row[data-code]').length),
    text: await page.evaluate(() => document.getElementById('chipsBody').innerText.replace(/\s+/g, ' ').slice(0, 240)),
  });
  const shot = async (name) => {
    const buf = await page.screenshot({ type: 'jpeg', quality: 55 });
    console.log('## screenshot ' + name + ' base64 ' + buf.length);
    console.log('SHOT:' + name + ':' + buf.toString('base64'));
  };
  await shot('panel');

  if (gotRows){
    await page.evaluate(() => {
      window.__tapLog = [];
      const rec = (ev) => window.__tapLog.push(ev.type + '@' + (ev.target.id || ev.target.className || ev.target.tagName));
      ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'].forEach((t) => document.getElementById('chipsBody').addEventListener(t, rec, true));
      const orig = window.openStockChart;
      window.openStockChart = function(){ window.__tapLog.push('openStockChart(' + [].slice.call(arguments).join(',') + ')'); return orig.apply(this, arguments); };
      window.addEventListener('error', (e) => window.__tapLog.push('error:' + e.message));
    });
    log('first row', await page.evaluate(() => { const r = document.querySelector('#chipsBody .chips-row[data-code]'); return { code: r.dataset.code, name: r.dataset.name }; }));

    await page.tap('#chipsBody .chips-row[data-code] td.combo-code');
    await page.waitForTimeout(3000);
    log('after tap code cell', await state());
    log('tapLog', await page.evaluate(() => window.__tapLog));
    await shot('after-tap-code');

    await page.evaluate(() => { closeStockChart(); window.__tapLog = []; });
    await page.waitForTimeout(400);
    await page.tap('#chipsBody .chips-row[data-code] td.combo-name');
    await page.waitForTimeout(3000);
    log('after tap name cell', await state());
    log('tapLog', await page.evaluate(() => window.__tapLog));
    await shot('after-tap-name');

    // 使用者截圖是在「法人連買∩醞釀發動」分頁點的，也在那個分頁點一列
    await page.evaluate(() => { closeStockChart(); window.__tapLog = []; });
    await page.tap('#chipsTabs [data-measure="brewx"]');
    const gotBrewRows = await page.waitForFunction(() => document.querySelectorAll('#chipsBody .chips-row[data-code]').length > 0 && document.getElementById('chipsBody').innerText.includes('醞釀'), null, { timeout: 45000 }).then(() => true).catch(() => false);
    log('brewx panel', { gotBrewRows, rows: await page.evaluate(() => document.querySelectorAll('#chipsBody .chips-row[data-code]').length) });
    if (gotBrewRows){
      await page.tap('#chipsBody .chips-row[data-code] td.combo-code');
      await page.waitForTimeout(3000);
      log('after tap brewx code cell', await state());
      log('tapLog', await page.evaluate(() => window.__tapLog));
      await shot('after-tap-brewx');
    }
    log('build stamp', await page.evaluate(() => ({ stamp: typeof BUILD_STAMP === 'string' ? BUILD_STAMP : null, label: (document.getElementById('buildStamp') || {}).textContent || null })));
  }
  log('errors', errors);
  await browser.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
