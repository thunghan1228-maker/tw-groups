// 教學影片錄影：node record.js <spec.json>
// spec＝{ key, out, scenes:[{ say, cap, tab, eval, click, scroll, target, settle, audio, dur }] }（build.py 產生，dur＝這段旁白秒數）
// 2026-12-25 使用者：新的選股頁、K 線圖、走勢圖都要有影片 → 加：
//   spec.page＝要錄哪一頁（預設 '/'，選股頁是 '/pick'）；spec.vp＝[寬, 高]（預設 1280×720）；畫面用 CDP 擷取、1.5 倍解析度（字密的表格才看得清楚）。
//   scene.keys＝按鍵（['ArrowDown', …]）；scene.hover＝JS 運算式，回傳元素或 [x, y]：滑鼠移過去（畫面上畫一個箭頭）；pick 可以回傳好幾個元素（框住全部）。
//   scene.mouse＝字幕出來以後，用真的滑鼠邊講邊做（拖曳、滾輪、畫線）：[['move', JS 運算式(回傳元素或 [x, y]), 幾步], ['down'], ['up'], ['wheel', 每次多少, 幾次], ['dbl'], ['wait', 毫秒], ['js', 要跑的程式], ['shot']（試拍時這裡多拍一張 03-1.jpeg）]；
//     hover、eval 是字幕出來「以前」做的，那一段會剪掉，觀眾看不到動作；要讓人看到怎麼拖就用這個。試拍時等動作做完才拍那張圖。
//   scene.capTop＝字幕固定放上面（框很大、要看的東西在最下面的時候）。
//   spec.phone＝手機尺寸（2026-12-31）：整張 390×844，上面 390×664 是手機畫面（iPhone 看得到的大小，網頁放在 #ph 這個框裡，用手機的瀏覽器名稱打開），下面留給字幕，不會蓋住手機畫面。
//     只能點、不能滑鼠移過去：mouse 裡用 ['tap', JS 運算式]，畫面上點一個圓點、真的用手指點下去；['slide', JS 運算式(回傳一串點), 每段毫秒]＝手指按著滑。找元素、框元素的小函式（__p 開頭）在 videos_trend.py 的 PHONE_INIT。
//   TUT_DRY=1＝試拍：不錄影、不配音，每段拍一張圖到 .cache/dry/<key>/，改腳本時先看這個。
//   後端的資料存在 .cache/api（6 小時內重錄不重複問）；會用到永豐額度、會寫東西進後端的網址一律擋掉（BLOCK）。
// 每段：做動作 → 等畫面穩定 → 字幕＋紅框 → 停旁白那麼久；記下每段旁白開始的秒數（timeline），build.py 用 ffmpeg 對齊配音。
const fs = require('fs'); const path = require('path'); const http = require('http'); const https = require('https'); const crypto = require('crypto'); const { spawn } = require('child_process');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/opt/node22/lib/node_modules/playwright');
const ROOT = path.resolve(__dirname, '..', '..');
const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const SITE = process.env.TUT_SITE || 'https://tw-groups.judystock.workers.dev';
const SHOTS = path.join(__dirname, '.cache', 'shots');
const code = fs.readFileSync(path.join(ROOT, 'src', 'index.js'), 'utf8');
const { HTML_PAGE } = new Function(code.slice(0, code.indexOf('const CHUNK_SIZE')) + '\nreturn { GROUPS, HTML_PAGE };')();
const live = (p, method = 'GET', payload = null) => new Promise((resolve, reject) => {
  const r = https.request(SITE + p, { method, headers: Object.assign({ 'user-agent': 'Mozilla/5.0 tutorial-recorder' }, payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {}) }, (res) => {
    const cs = []; res.on('data', (c) => cs.push(c)); res.on('end', () => resolve([res.statusCode, res.headers['content-type'] || 'application/json', Buffer.concat(cs)]));
  });
  r.on('error', reject); if (payload) r.write(payload); r.end();
});   // 2026-11-02：自選觀察股 週分析是 POST（把自選分組送到後端算），錄影用的小伺服器也要轉 POST
const DRY = !!process.env.TUT_DRY, API = path.join(__dirname, '.cache', 'api'), TTL = Number(process.env.TUT_TTL || 6) * 3600e3, PHONE = !!spec.phone, DSF = PHONE ? 2 : 1.5;
const [VW, VH] = spec.vp || (PHONE ? [780, 1688] : [1280, 720]);   // 手機：錄下來只有一倍大小，所以整頁開兩倍、手機那一框（390×664）再放大兩倍，字才清楚
const PHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const PHONE_HTML = '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><style>*{box-sizing:border-box;}html,body{margin:0;height:100%;background:#1e1b2e;overflow:hidden;}#ph{position:absolute;left:195px;top:332px;width:390px;height:664px;transform:scale(2);border:0;background:#fff;}</style><body><iframe id="ph" name="ph" title="手機畫面" src="/"></iframe></body></html>';
const BLOCK = /^\/api\/(force-backfill|force5range|force1range|bars5range|bars1mrange|bars5ext|extra-holder|warrant-mf|river-hit|mail-picks|open-volume|usage|hub\/(bars1m|history1m))/;
// GET：.cache/api 有新的就用，沒有才問正式站（同一個網址同時只問一次）；問失敗的不存
const asking = new Map();
function cached(p){
  const f = path.join(API, crypto.createHash('sha1').update(p).digest('hex'));
  try { if (Date.now() - fs.statSync(f).mtimeMs < TTL){ const b = fs.readFileSync(f), n = b.indexOf(10); return Promise.resolve([200, b.slice(0, n).toString(), b.slice(n + 1)]); } } catch (_){}
  if (!asking.has(p)) asking.set(p, live(p).then((x) => { if (x[0] === 200){ fs.mkdirSync(API, { recursive: true }); fs.writeFileSync(f + '.' + process.pid, Buffer.concat([Buffer.from(x[1] + '\n'), x[2]])); fs.renameSync(f + '.' + process.pid, f); } return x; }).finally(() => asking.delete(p)));
  return asking.get(p);
}
// 前幾天的 5 分K：直接問 Yahoo（跟正式站 /api/bars5ext 同一個來源、同一種格式），RSI 版的 30、60 分燈號才有東西；後端的歷史（會用到永豐額度）照樣擋掉
async function yahoo5(id){
  const f = path.join(API, 'y5_' + id + '.json');
  try { if (Date.now() - fs.statSync(f).mtimeMs < TTL) return fs.readFileSync(f); } catch (_){}
  const j = await new Promise((ok, no) => https.get('https://query1.finance.yahoo.com/v8/finance/chart/' + id + '.TW?interval=5m&range=60d', { headers: { 'user-agent': 'Mozilla/5.0' } }, (r) => { const cs = []; r.on('data', (c) => cs.push(c)); r.on('end', () => { try { ok(JSON.parse(Buffer.concat(cs))); } catch (e){ no(e); } }); }).on('error', no));
  const r0 = j.chart.result[0], q = r0.indicators.quote[0], bars = [];
  r0.timestamp.forEach((t, i) => {
    const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i], m = (Math.floor(t / 60) + 480) % 1440, day = new Date((t + 28800) * 1000).toISOString().slice(0, 10), lots = Math.round((q.volume[i] || 0) / 1000), p = bars[bars.length - 1];
    if (![o, h, l, c].every((n) => Number.isFinite(n) && n > 0) || m < 540) return;
    if (m >= 810 && p && p.day === day){ p.high = Math.max(p.high, h); p.low = Math.min(p.low, l); p.close = c; p.volume += lots; return; }   // 13:30 收盤撮合併進 13:25
    bars.push({ ts: t * 1000, open: o, high: h, low: l, close: c, volume: lots, day });
  });
  const out = JSON.stringify({ status: 'ok', code: id, interval: '5m', source: 'yahoo.TW', bar_count: bars.length, bars });
  fs.mkdirSync(API, { recursive: true }); fs.writeFileSync(f, out);
  return out;
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/' || url.pathname === '/pick'){ res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(HTML_PAGE); }
  if (PHONE && url.pathname === '/__tut/phone'){ res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(PHONE_HTML); }
  // 圖解（illus.js）跟錄影前拍的網站截圖（放到主畫面那幾支用）
  if (/^\/__tut\/illus[a-z_]*\.js$/.test(url.pathname)){ const f = path.join(__dirname, path.basename(url.pathname)); if (!fs.existsSync(f)){ res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }); return res.end(fs.readFileSync(f)); }
  const y5 = url.pathname.match(/^\/api\/bars5ext\/(\d{4})$/);
  if (y5){ let b = '{}'; try { b = await yahoo5(y5[1]); } catch (_){} res.writeHead(200, { 'content-type': 'application/json' }); return res.end(b); }
  if (BLOCK.test(url.pathname) || (req.method !== 'GET' && !/^\/api\/(obs-weekly-mine|homework-)/.test(url.pathname))){ res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{}'); }
  const shot = url.pathname.match(/^\/__tut\/shots\/([a-z]+)\.png$/);
  if (shot){ const f = path.join(SHOTS, shot[1] + '.png'); if (fs.existsSync(f)){ res.writeHead(200, { 'content-type': 'image/png' }); return res.end(fs.readFileSync(f)); } res.writeHead(404); return res.end(); }
  const chunks = []; req.on('data', (c) => chunks.push(c));
  req.on('end', async () => {
    try { const [st, ct, body] = req.method === 'GET' ? await cached(req.url) : await live(req.url, req.method, chunks.length ? Buffer.concat(chunks).toString() : null); res.writeHead(st, { 'content-type': ct }); res.end(body); } catch (e) { res.writeHead(502); res.end('{}'); }
  });
});
const CSS = `
  #tutCap{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483000;max-width:90vw;background:rgba(15,15,22,.88);color:#fff;
    font:800 30px/1.4 "Noto Sans CJK TC","Noto Sans TC","PingFang TC",sans-serif;padding:12px 24px;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.45);text-align:center;}
  #tutBox{position:fixed;z-index:2147482999;border:5px solid #ff2d2d;border-radius:12px;box-shadow:0 0 0 9999px rgba(0,0,0,.25);pointer-events:none;transition:all .35s ease;}
  #tutTitle{position:fixed;inset:0;z-index:2147483001;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
    background:linear-gradient(135deg,#3b0764,#7c3aed);color:#fff;font-family:"Noto Sans CJK TC","Noto Sans TC",sans-serif;}
  #tutTitle .t1{font-size:54px;font-weight:900;} #tutTitle .t2{font-size:26px;opacity:.9;}
  #tutTap{position:fixed;z-index:2147483002;width:38px;height:38px;margin:-19px 0 0 -19px;border-radius:50%;background:rgba(255,45,45,.35);border:3px solid #ff2d2d;box-sizing:border-box;pointer-events:none;transition:transform .18s;}
  #tutCur{position:fixed;z-index:2147483002;width:26px;height:26px;pointer-events:none;transition:left .3s,top .3s;}
  .toast,#toastBox,#obsAlertBox,#launchAlertBox,#tutModal{display:none!important;}
  .pk-alert,.launch-alert{display:none!important;}
  body:not(.tut-show-td) #tdAlertBox{display:none!important;}`;   // 2026-11-02：盤中提醒小視窗（形態突破、落底回檔、融資斷頭價、自選股提醒）盤中會自己跳出來蓋住畫面，錄影時藏起來；每日功課的新訊號卡片（#tdAlertBox）只有那一段（加 tut-show-td）才顯示，其他影片藏起來
const HIDE = '.toast,#toastBox,#obsAlertBox,#launchAlertBox,#tutModal,.pk-alert,.launch-alert,#tdAlertBox{display:none!important;}';   // 手機那一框裡面也要藏（上面那段只管最外面這一頁）
const PHONE_CSS = `
  #tutCap{white-space:pre-line;left:0;bottom:0;transform:none;width:100vw;max-width:none;height:360px;display:flex;align-items:center;justify-content:center;font-size:50px;padding:20px 40px 44px;border-radius:0;background:#1e1b2e;box-shadow:none;}
  #tutBox{border-width:8px;border-radius:20px;} #tutTap{width:76px;height:76px;margin:-38px 0 0 -38px;border-width:6px;} #tutTitle{text-align:center;padding:0 48px;gap:28px;} #tutTitle .t1{font-size:76px;line-height:1.35;} #tutTitle .t2{font-size:40px;}`;
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch();
  const readyPick = (p) => p.waitForFunction(() => typeof SPK !== 'undefined' && SPK.on && SPK.P && BMF.data && STK.a.chips && BND.now && LMP.data && !SPK.P.conds.some((o) => !o.no && !o.m), null, { timeout: 90000 }).catch(() => {});   // 有一組名單一直讀不到也照錄（檢查會看到）
  const ready = (p) => p.waitForFunction(() => typeof lastData !== 'undefined' && lastData && lastData.groups && !lastData.mock && typeof mainForceRanking !== 'undefined' && mainForceRanking && mainForceRanking.length, null, { timeout: 90000 });
  if (spec.shots){   // 放到主畫面那幾支：先拍手機、iPad、電腦大小的網站截圖，圖解裡用
    fs.mkdirSync(SHOTS, { recursive: true });
    for (const [name, vp, mobile] of [['phone', { width: 390, height: 844 }, true], ['ipad', { width: 820, height: 1180 }, true], ['pc', { width: 1280, height: 980 }, false]]){
      const c = await browser.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
      const p = await c.newPage();
      await p.addInitScript(() => { try { localStorage.setItem('guideSeen', '1'); } catch (_){} });
      await p.goto('http://127.0.0.1:' + port + '/');
      await ready(p);
      await p.addStyleTag({ content: '.toast,#toastBox,#obsAlertBox,#launchAlertBox,#tutModal{display:none!important;}' });
      await p.evaluate(() => { try { closeSignalCenter(); } catch (_){} window.scrollTo(0, 0); });
      await p.waitForTimeout(2500);
      await p.screenshot({ path: path.join(SHOTS, name + '.png') });
      await c.close();
    }
  }
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DSF, timezoneId: 'Asia/Taipei', locale: 'zh-TW', ...(PHONE ? { userAgent: PHONE_UA, hasTouch: true, screen: { width: 390, height: 844 } } : {}) });
  const t0 = Date.now();
  const page = await ctx.newPage();
  const warnings = [];
  page.on('pageerror', (e) => warnings.push('pageerror: ' + String(e).slice(0, 200)));
  // 用文字找元素：sel 裡面、看得到、文字含 text 的，取文字最短的那個（最貼近那顆按鈕／那個標題）
  await page.addInitScript(() => {
    window.__tutFind = (sel, text) => {
      const all = [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null && (e.textContent || '').includes(text));
      all.sort((a, b) => a.textContent.length - b.textContent.length);
      return all[0] || null;
    };
    // pick 回傳好幾個元素（陣列、NodeList）：蓋一個透明框把它們全部包起來，紅框框它；iframe 裡的元素會換算位置。單一元素原樣回傳
    window.__tutUnion = (v) => {
      if (!v || v instanceof Element) { if (!v || v.ownerDocument === document) return v; v = [v]; }
      const a = [...v].filter((e) => e && e.getClientRects && e.getClientRects().length); if (!a.length) return null;
      try { if (a[0].ownerDocument === document) a[0].scrollIntoView({ block: 'nearest' }); } catch (_){}
      const rs = a.map((e) => { const r = e.getBoundingClientRect(), f = e.ownerDocument !== document ? e.ownerDocument.defaultView.frameElement : null, q = f ? f.getBoundingClientRect() : { left: 0, top: 0 }, x = q.left + (f ? f.clientLeft : 0), y = q.top + (f ? f.clientTop : 0); return [x + r.left, y + r.top, x + r.right, y + r.bottom]; });   // clientLeft／Top＝iframe 自己的邊框
      const l = Math.min(...rs.map((r) => r[0])), t = Math.min(...rs.map((r) => r[1])), R = Math.max(...rs.map((r) => r[2])), B = Math.max(...rs.map((r) => r[3]));
      let p = document.getElementById('tutProxy');
      if (!p){ p = document.createElement('div'); p.id = 'tutProxy'; document.body.appendChild(p); }
      Object.assign(p.style, { position: 'fixed', pointerEvents: 'none', left: l + 'px', top: t + 'px', width: (R - l) + 'px', height: (B - t) + 'px' });
      return p;
    };
    // K線圖是開在視窗裡的 iframe：__tutIn 找 iframe 裡的元素（點它用）；__tutBoxIn 在外面蓋一個一樣大的透明框（紅框框它用）
    window.__tutIn = (sel, text) => {
      const frames = [...document.querySelectorAll('#chartWindows iframe')];
      const f = frames[frames.length - 1];
      const doc = f && f.contentDocument;
      if (!doc) return null;
      if (!text) return doc.querySelector(sel);
      const all = [...doc.querySelectorAll(sel)].filter((e) => (e.textContent || '').includes(text));
      all.sort((a, b) => a.textContent.length - b.textContent.length);
      return all[0] || null;
    };
    window.__tutBoxIn = (sel, text) => {
      const el = window.__tutIn(sel, text);
      if (!el) return null;
      el.scrollIntoView({ block: 'nearest' });
      const fr = el.ownerDocument.defaultView.frameElement.getBoundingClientRect(), r = el.getBoundingClientRect();
      let p = document.getElementById('tutProxy');
      if (!p){ p = document.createElement('div'); p.id = 'tutProxy'; document.body.appendChild(p); }
      Object.assign(p.style, { position: 'fixed', pointerEvents: 'none', left: (fr.left + r.left) + 'px', top: (fr.top + r.top) + 'px', width: r.width + 'px', height: r.height + 'px' });
      return p;
    };
  });
  await page.addInitScript(() => { try { localStorage.setItem('guideSeen', '1'); localStorage.setItem('brewHf', '{}'); localStorage.setItem('ghfHf', '{}'); localStorage.setItem('stHfOnly', '{}'); localStorage.setItem('bigOrderFilters', '{}'); localStorage.setItem('remindAutoDay', new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)); } catch (_){} });
  if (PHONE) await page.addInitScript(() => { try { ['requestFullscreen', 'webkitRequestFullscreen'].forEach((k) => { delete Element.prototype[k]; }); } catch (_){} });   // iPhone 的 Safari 沒有網頁全螢幕（影片除外）：不拿掉的話，按「全螢幕」整張都是手機畫面，字幕會不見
  if (PHONE) await page.addInitScript((css) => { if (window.top !== window) document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }); }, HIDE);
  if (spec.init) await page.addInitScript(spec.init);   // 開頁前要先放好的設定（localStorage）
  const pagePath = PHONE ? '/__tut/phone' : spec.page || '/';
  await page.goto('http://127.0.0.1:' + port + pagePath);
  await (pagePath === '/pick' ? readyPick(page) : ready(PHONE ? page.frame('ph') : page));
  await page.addStyleTag({ content: CSS + (PHONE ? PHONE_CSS : '') });
  for (const f of fs.readdirSync(__dirname).filter((x) => /^illus[a-z_]*\.js$/.test(x)).sort()) await page.addScriptTag({ url: '/__tut/' + f });
  // 今日提醒每天第一次會自己跳出來：錄影時不要跳（今日提醒那支自己打開）
  await page.evaluate(() => { try { window.remindUnseen = () => false; closeRemindPanel(); } catch (_){} try { closeSignalCenter(); } catch (_){} window.scrollTo(0, 0); });
  await page.waitForTimeout(2500);   // 讓訊號、族群資料都進來
  // 滑鼠：JS 運算式 → 整頁座標（格子裡的元素會換算）；畫面上的箭頭跟著走
  const spotOf = (js) => page.evaluate((js) => { let v = null; try { v = eval(js); } catch (_){} if (!v) return null; if (Array.isArray(v)) return v; const b = v.getBoundingClientRect(), fr = v.ownerDocument !== document ? v.ownerDocument.defaultView.frameElement.getBoundingClientRect() : { left: 0, top: 0 }; return [fr.left + b.left + b.width / 2, fr.top + b.top + b.height / 2]; }, js);
  const cursorAt = (x, y, now) => page.evaluate(([x, y, now]) => { let c = document.getElementById('tutCur'); if (!c){ c = document.createElement('div'); c.id = 'tutCur'; c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 11-7 1 4 7-3 1-4-7-5 5z" fill="#fff" stroke="#111" stroke-width="1.6"/></svg>'; document.body.appendChild(c); } c.style.transition = now ? 'none' : ''; c.style.left = x + 'px'; c.style.top = y + 'px'; }, [x, y, !!now]);
  let mouseAt = null;
  async function mouseRun(steps, i){
    let shots = 0;
    for (const [k, a, b] of steps){
      if (k === 'move'){
        const p = await spotOf(a); if (!p){ warnings.push('scene ' + i + ' mouse not found: ' + a); return; }
        const n = b || 14, q = mouseAt || [p[0] - 40, p[1] - 40];
        for (let j = 1; j <= n; j++){ const x = q[0] + (p[0] - q[0]) * j / n, y = q[1] + (p[1] - q[1]) * j / n; await page.mouse.move(x, y); await cursorAt(x, y, true); await page.waitForTimeout(35); }
        mouseAt = p;
      } else if (k === 'tap'){   // 手機：先看到圓點，再真的點下去
        const p = await spotOf(a); if (!p){ warnings.push('scene ' + i + ' tap not found: ' + a); return; }
        await page.evaluate(([x, y]) => { let c = document.getElementById('tutTap'); if (!c){ c = document.createElement('div'); c.id = 'tutTap'; document.body.appendChild(c); } Object.assign(c.style, { left: x + 'px', top: y + 'px', transform: 'scale(1.5)' }); }, p);
        await page.waitForTimeout(DRY ? 50 : 650); await page.evaluate(() => { document.getElementById('tutTap').style.transform = 'scale(.8)'; }); await page.waitForTimeout(200);
        await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(350); await page.evaluate(() => { const c = document.getElementById('tutTap'); if (c) c.remove(); });
      } else if (k === 'slide'){   // 手機：手指按著慢慢滑（圓點跟著走），再放開。a＝JS 運算式，回傳一串點 [[x, y], …]；b＝每兩點之間滑幾毫秒
        const pts = await page.evaluate((js) => { try { return eval(js); } catch (_){ return null; } }, a); if (!pts || pts.length < 2 || pts.some((q) => !q)){ warnings.push('scene ' + i + ' slide not found: ' + a); return; }
        const cd = await ctx.newCDPSession(page), dot = (x, y) => page.evaluate(([x, y]) => { let c = document.getElementById('tutTap'); if (!c){ c = document.createElement('div'); c.id = 'tutTap'; document.body.appendChild(c); } Object.assign(c.style, { left: x + 'px', top: y + 'px', transform: 'scale(.8)' }); }, [x, y]);
        const send = (type, q) => cd.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q[0], y: q[1] }] : [] });
        await dot(...pts[0]); await page.waitForTimeout(DRY ? 50 : 400); await send('touchStart', pts[0]);
        for (let j = 1; j < pts.length; j++){ const n = DRY ? 6 : Math.max(4, Math.round((b || 1200) / 60)); for (let z = 1; z <= n; z++){ const q = [0, 1].map((d) => pts[j - 1][d] + (pts[j][d] - pts[j - 1][d]) * z / n); await send('touchMove', q); await dot(...q); await page.waitForTimeout(DRY ? 15 : 45); } }
        await send('touchEnd', null); await cd.detach(); await page.evaluate(() => { const c = document.getElementById('tutTap'); if (c) c.remove(); });
      } else if (k === 'down') await page.mouse.down();
      else if (k === 'up') await page.mouse.up();
      else if (k === 'rclick'){ if (mouseAt) await page.mouse.click(mouseAt[0], mouseAt[1], { button: 'right' }); }   // 滑鼠右鍵（先 move 過去）
      else if (k === 'dbl'){ if (mouseAt) await page.mouse.dblclick(mouseAt[0], mouseAt[1]); }
      else if (k === 'wheel'){ for (let j = 0; j < (b || 1); j++){ await page.mouse.wheel(0, a); await page.waitForTimeout(160); } }
      else if (k === 'wait') await page.waitForTimeout(a);
      else if (k === 'js') await page.evaluate(a);
      else if (k === 'shot' && DRY){ await page.waitForTimeout(300); await page.screenshot({ path: path.join(spec.out, String(i + 1).padStart(2, '0') + '-' + (++shots) + '.jpeg'), type: 'jpeg', quality: 80, scale: 'css' }); }
    }
  }
  const timeline = [];
  // 錄影：CDP 畫面有變就送一張 JPEG 過來，照時間接給 ffmpeg（固定 25 fps，沒變就重複上一張）
  const raw = spec.out + '.raw.mp4', FPS = 25;
  let ff = null, cdp = null, last = null, sent = 0, got = 0, recT = 0, pump = 0, recAt = 0;
  if (!DRY){
    fs.mkdirSync(path.dirname(spec.out), { recursive: true });
    ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '14', '-pix_fmt', 'yuv420p', raw], { stdio: ['pipe', 'inherit', 'inherit'] });
    cdp = await ctx.newCDPSession(page);
    cdp.on('Page.screencastFrame', (f) => { got += 1; last = Buffer.from(f.data, 'base64'); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: Math.round(VW * DSF), maxHeight: Math.round(VH * DSF), everyNthFrame: 1 });
    for (let k = 0; k < 50 && !last; k++) await page.waitForTimeout(100);
    recT = Date.now(); recAt = (recT - t0) / 1000;
    pump = setInterval(() => { const want = Math.floor((Date.now() - recT) / 1000 * FPS); while (last && sent < want){ ff.stdin.write(last); sent += 1; } }, 40);
  }
  // 片頭（標題卡）
  await page.evaluate(({ title, sub }) => {
    const d = document.createElement('div'); d.id = 'tutTitle'; d.innerHTML = '<div class="t1"></div><div class="t2"></div>';
    d.querySelector('.t1').textContent = title; d.querySelector('.t2').textContent = sub; document.body.appendChild(d);
  }, { title: spec.title, sub: spec.subtitle || '台股族群強弱排行・影片教學' });
  const startAt = (Date.now() - t0) / 1000;
  await page.waitForTimeout(DRY ? 50 : 2200);
  await page.evaluate(() => { const d = document.getElementById('tutTitle'); if (d) d.remove(); });
  for (const [i, sc] of spec.scenes.entries()){
    if (process.env.TUT_DEBUG) console.error('[scene ' + i + '] ' + Math.round((Date.now() - t0) / 1000) + 's');
    if (sc.tab) await page.evaluate((k) => { openSignalCenter(); signalCenterState.activeTab = k; renderSignalCenter(); }, sc.tab);
    if (sc.eval) await page.evaluate(sc.eval);
    if (sc.clickPick){   // JS 運算式，回傳要點的元素（例如 __tutFind('#swingTabs .signal-tab', '籌碼面')）
      const ok = await page.evaluate((js) => { let el = null; try { el = eval(js); } catch (_){} if (!el) return false; el.click(); return true; }, sc.clickPick);
      if (!ok) warnings.push('scene ' + i + ' clickPick not found: ' + sc.clickPick);
    }
    if (sc.click){
      const ok = await page.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return false; el.click(); return true; }, sc.click);
      if (!ok) warnings.push('scene ' + i + ' click not found: ' + sc.click);
    }
    for (const k of sc.keys || []){ await page.keyboard.press(k); await page.waitForTimeout(sc.keyGap || 700); }
    await page.waitForTimeout(sc.settle || 900);
    if (sc.hover){
      const at = await page.evaluate((js) => { let v = null; try { v = eval(js); } catch (_){} if (!v) return null; if (Array.isArray(v)) return v; const b = v.getBoundingClientRect(), fr = v.ownerDocument !== document ? v.ownerDocument.defaultView.frameElement.getBoundingClientRect() : { left: 0, top: 0 }; return [fr.left + b.left + b.width / 2, fr.top + b.top + b.height / 2]; }, sc.hover);
      if (!at) warnings.push('scene ' + i + ' hover not found: ' + sc.hover);
      else { await page.mouse.move(at[0] - 3, at[1] - 3); await page.mouse.move(at[0], at[1]);
        await page.evaluate(([x, y]) => { let c = document.getElementById('tutCur'); if (!c){ c = document.createElement('div'); c.id = 'tutCur'; c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 11-7 1 4 7-3 1-4-7-5 5z" fill="#fff" stroke="#111" stroke-width="1.6"/></svg>'; document.body.appendChild(c); } c.style.left = x + 'px'; c.style.top = y + 'px'; }, at);
        await page.waitForTimeout(700); }
    } else { await page.evaluate(() => { const c = document.getElementById('tutCur'); if (c) c.remove(); }); if (mouseAt){ await page.mouse.move(2, 2); mouseAt = null; } }   // 上一段用滑鼠做過動作：移開，提示框才不會留在圖上
    if (sc.pick){   // JS 運算式，回傳要框的元素：標上 data-tutmark，紅框框它（也會捲過去）
      const ok = await page.evaluate((js) => {
        document.querySelectorAll('[data-tutmark]').forEach((e) => e.removeAttribute('data-tutmark'));
        let el = null; try { el = window.__tutUnion(eval(js)); } catch (_){}   // 找不到（例如 null.parentElement）當作沒找到，記警告，不要整支中斷
        if (!el) return false;
        el.setAttribute('data-tutmark', '1'); el.scrollIntoView({ block: 'center' }); return true;
      }, sc.pick);
      if (!ok) warnings.push('scene ' + i + ' pick not found: ' + sc.pick);
      else {
        sc.target = '[data-tutmark="1"]'; await page.waitForTimeout(500);
        // 每日功課這類面板每 15～20 秒會整塊重畫，標記跟著不見：框之前確認標記還在，不在就重標一次
        const still = await page.evaluate(() => !!document.querySelector('[data-tutmark="1"]'));
        if (!still){
          await page.evaluate((js) => { let el = null; try { el = window.__tutUnion(eval(js)); } catch (_){} if (el){ el.setAttribute('data-tutmark', '1'); el.scrollIntoView({ block: 'center' }); } }, sc.pick);
          await page.waitForTimeout(300);
        }
      }
    }
    if (sc.scroll){
      const ok = await page.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return false; el.scrollIntoView({ block: 'center' }); return true; }, sc.scroll);
      if (!ok) warnings.push('scene ' + i + ' scroll not found: ' + sc.scroll);
      await page.waitForTimeout(500);
    }
    if (sc.pick){   // 首頁那幾欄每 15 秒整塊重畫，標記可能在這一刻剛好被洗掉：框之前再確認一次，不在就重標
      await page.evaluate((js) => { if (document.querySelector('[data-tutmark="1"]')) return; let el = null; try { el = window.__tutUnion(eval(js)); } catch (_){} if (el) el.setAttribute('data-tutmark', '1'); }, sc.pick);
    }
    const found = await page.evaluate(({ cap, target, pick, capTop }) => {
      let c = document.getElementById('tutCap'); if (!c){ c = document.createElement('div'); c.id = 'tutCap'; document.body.appendChild(c); }
      c.textContent = cap;
      Object.assign(c.style, { top: '', bottom: '' });   // 預設在下方
      let b = document.getElementById('tutBox');
      let el = target ? document.querySelector(target) : null;
      // 首頁每 15 秒整塊重畫，標記可能剛好在上一步之後被洗掉：畫框這一刻再照 pick 找一次
      if (!el && pick){ try { el = window.__tutUnion(eval(pick)); } catch (_){ el = null; } if (el) el.setAttribute('data-tutmark', '1'); }
      if (!el){ if (b) b.remove(); return !target; }
      if (!b){ b = document.createElement('div'); b.id = 'tutBox'; document.body.appendChild(b); }
      const r = el.getBoundingClientRect();
      const top = Math.max(4, r.top - 8), bottom = Math.min(window.innerHeight - 4, r.bottom + 8);
      Object.assign(b.style, { left: Math.max(4, r.left - 8) + 'px', top: top + 'px', width: Math.min(window.innerWidth - 8, r.width + 16) + 'px', height: Math.max(20, bottom - top) + 'px' });
      // 字幕會蓋住框起來的東西（例如下方工具列中間那幾顆按鈕）：字幕改放上方。大區塊（表格）本來就蓋不完，照舊放下方
      const cr = c.getBoundingClientRect();
      const overlap = r.right > cr.left && r.left < cr.right && r.bottom > cr.top && r.top < cr.bottom;
      if (capTop || (overlap && r.height < window.innerHeight * 0.4)) Object.assign(c.style, { top: '18px', bottom: 'auto' });
      return true;
    }, { cap: sc.cap, target: sc.target || null, pick: sc.pick || null, capTop: !!sc.capTop });
    if (!found) warnings.push('scene ' + i + ' target not found: ' + sc.target);
    if (!DRY){   // 電腦忙的時候擷取會落後半秒多：等到字幕換好以後的畫面真的送來、紅框也停好了，才開始算這一段（前面這段 build.py 會剪掉）
      const g0 = got; await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      for (let k = 0; k < 40 && got < g0 + 2; k++) await page.waitForTimeout(50);
      await page.waitForTimeout(600);
      // 擷取是「畫面有變才送」，忙的時候會漏掉紅框停好的那最後一張，紅框就停在半路整段不動：左上角放一個看不見的 2px 小點一直換透明度，畫面就會一直補送；再等兩張新的才開始算
      await page.evaluate(() => { if (document.getElementById('tutBeat')) return; const d = document.createElement('div'); d.id = 'tutBeat'; d.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;z-index:2147483003;pointer-events:none;'; document.body.appendChild(d); let n = 0; setInterval(() => { n ^= 1; d.style.background = n ? 'rgba(0,0,0,.04)' : 'rgba(0,0,0,.02)'; }, 400); });
      const g1 = got; for (let k = 0; k < 60 && got < g1 + 2; k++) await page.waitForTimeout(50);
    }
    timeline.push({ at: (Date.now() - t0) / 1000 - recAt, dur: sc.dur, audio: sc.audio });
    if (sc.mouse && DRY) await mouseRun(sc.mouse, i);
    if (DRY){ await page.waitForTimeout(450); fs.mkdirSync(spec.out, { recursive: true }); await page.screenshot({ path: path.join(spec.out, String(i + 1).padStart(2, '0') + '.jpg'), type: 'jpeg', quality: 80, scale: 'css' }); continue; }
    await Promise.all([page.waitForTimeout(Math.round(sc.dur * 1000) + 800), sc.mouse ? mouseRun(sc.mouse, i) : null]);
  }
  await page.evaluate(() => { const c = document.getElementById('tutCap'); if (c){ c.textContent = '影片裡的數字是錄影那時候的行情，以實際畫面為準'; Object.assign(c.style, { top: '', bottom: '' }); } const b = document.getElementById('tutBox'); if (b) b.remove(); });
  if (DRY){ await browser.close(); server.close(); console.log(JSON.stringify({ key: spec.key, shots: timeline.length, dir: spec.out, warnings })); return; }
  await page.waitForTimeout(1600);
  const total = (Date.now() - t0) / 1000 - recAt;
  clearInterval(pump); await cdp.send('Page.stopScreencast').catch(() => {});
  await new Promise((res, rej) => { ff.on('close', (c) => (c ? rej(new Error('ffmpeg ' + c)) : res())); ff.stdin.end(); });
  await ctx.close(); await browser.close(); server.close();
  const startRel = startAt - recAt;
  fs.writeFileSync(spec.out + '.timeline.json', JSON.stringify({ raw, startAt: startRel, total, timeline, warnings }, null, 1));
  console.log(JSON.stringify({ key: spec.key, total: +(total - startRel).toFixed(1), warnings }));
})().catch((e) => { console.error(e); process.exit(1); });
