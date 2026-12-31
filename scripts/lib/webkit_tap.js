// Safari 核心（Playwright 的 WebKit）手指點 iPad 的位置換算（2026-12-31）。
// 我們的 iPad 版面把 viewport 寬度縮成「螢幕寬 ÷ 1.25」（build/assemble.js 的 tabletScale），瀏覽器整頁放大 1.25 倍。
// Playwright 的 WebKit 送滑鼠時有乘上這個倍率，送手指（touchscreen.tap、page.tap）時沒有乘：叫它點 (220, 300)，頁面收到的是 (176, 240)。
// 跟我們的網頁無關——2026-12-31 在 GitHub 上用一張只有方塊、沒有我們任何程式的頁面量過，一樣歪；同一點用滑鼠點就對，手機（倍率 1）也對。
// 真的 iPad 是手指按在螢幕上，沒有這個換算。所以用 Safari 核心跑、而且頁面有放大時，先乘好倍率再送。
// 每次開瀏覽器先拿那張方塊頁量一次：哪天 Playwright 修好了（量到的是對的），就不再乘。
// page.tap 換算後照樣要過 Playwright 原本那幾關：看得到、沒停用、沒在動、捲得到、正中間沒有被別的東西擋住，
// 點下去以後再看一次手指是不是真的落在它身上，有一關沒過就報錯（擋住的是誰也寫出來）。
// 用法：開好頁面以後 await tapFix(browser, page);   Chromium、倍率 1 的頁面完全不動。
'use strict';
const memo = new WeakMap();
async function off(browser){   // 這個瀏覽器的手指點有沒有少乘倍率
  const ctx = await browser.newContext({ viewport: { width: 800, height: 1000 }, screen: { width: 800, height: 1000 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  try {
    const p = await ctx.newPage(); await p.goto('data:text/html,' + encodeURIComponent('<!doctype html><meta name="viewport" content="width=400"><body style="margin:0;height:400px"><script>addEventListener("pointerdown",function(e){window.at=[e.clientX,e.clientY];},true);</script>'));
    await p.waitForFunction(() => Math.abs(visualViewport.scale - 2) < 0.05); await p.touchscreen.tap(200, 200); await p.waitForFunction(() => !!window.at);
    const [x, y] = await p.evaluate(() => window.at), is = (v) => Math.abs(x - v) < 2 && Math.abs(y - v) < 2;
    if (is(200)) return false; if (is(100)) return true;
    throw new Error('webkit_tap：方塊頁點 (200, 200) 落在 (' + x + ', ' + y + ')，不是沒乘倍率，也不是對的，不知道怎麼換算');
  } finally { await ctx.close(); }
}
module.exports = async function tapFix(browser, page){
  if (browser.browserType().name() !== 'webkit') return;
  if (!memo.has(browser)) memo.set(browser, off(browser)); if (!await memo.get(browser)) return;
  const raw = page.touchscreen.tap.bind(page.touchscreen), tap = page.tap.bind(page), zoom = () => page.evaluate(() => visualViewport.scale);
  page.touchscreen.tap = async (x, y) => { const k = await zoom(); return raw(x * k, y * k); };
  page.tap = async (sel, opt) => {
    const k = await zoom(); if (Math.abs(k - 1) < 0.001) return tap(sel, opt);
    const el = await page.waitForSelector(sel, opt), t1 = Date.now() + ((opt && opt.timeout) || 10000); let at = null;
    for (;;){
      for (const st of ['visible', 'enabled', 'stable']) await el.waitForElementState(st, opt);
      await el.scrollIntoViewIfNeeded(opt);
      at = await el.evaluate((e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y); return { x: x, y: y, ok: !!h && e.contains(h), by: h ? h.outerHTML.slice(0, 160) : '（畫面外）' }; });
      if (at.ok) break; if (Date.now() > t1) throw new Error('page.tap ' + sel + '：正中間按不到，擋住的是 ' + at.by);
      await page.waitForTimeout(100);
    }
    await el.evaluate((e) => { window.__tapOn = null; window.addEventListener('pointerdown', (v) => { window.__tapOn = e.contains(v.target) ? 'ok' : v.target.outerHTML ? v.target.outerHTML.slice(0, 160) : String(v.target); }, { capture: true, once: true }); });
    await raw(at.x * k, at.y * k);
    const on = await page.evaluate(() => window.__tapOn); if (on !== 'ok') throw new Error('page.tap ' + sel + '：手指落在別的東西上 ' + on);
  };
};
