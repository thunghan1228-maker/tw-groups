// 「網頁的程式另外當一個檔案送」的檢查（2026-12-26 再優化）。
// Worker 以前每一個網址都回同一份 4.5 MB 的網頁（不快取）：開一張 K 線圖的小視窗、開選股頁、看盤版面每一格，都是整份 1.5 MB 重抓。
// 現在網頁（樣式＋畫面，約 190 KB）照舊每次重抓、不快取；那一大段程式改成 /app.<版本>.js，瀏覽器記一年。
// 這裡查：
//   甲、Worker（不用瀏覽器）：網頁照舊 no-store、裡面只指到「這一版」的程式檔；程式檔跟原本網頁裡那一段一個字都不差、可以記一年；
//       別的版本的網址不會拿到程式（只拿到「重新整理」那一小段、而且不快取）；把程式放回去的一整頁（renderHome）跟拆開以前一模一樣。
//   乙、「沒載到就重試」那一小段：隔 1、3、9 秒各試一次，第 4 次不再試、在最上面寫一行字；每一格小視窗各算各的。
//   丙、真的用瀏覽器開（電腦／手機／平板 × 首頁／選股頁／只有 K 線圖那一頁）：沒有錯誤、程式有跑起來；
//       同一個瀏覽器開第二頁、開 K 線圖小視窗，程式檔不會再抓第二次；剛好碰到換版（拿到「重新整理」那一段）或伺服器一時出錯，會自己好。
// 不連線上：本機小伺服器把網頁、程式檔交給 src/index.js 回答，/api/ 一律回空的。
// 跑法：node build/assemble.js && node scripts/app_split_check.js      （要有 Playwright＋Chromium）
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
require('./lib/net_guard');   // 沒擋到的請求一律不送到正式站（見 lib/net_guard.js）
const { chromium, devices } = require('playwright');
const { renderHome, renderShell, inlineScripts } = require('./page_syntax_check.js');
const ROOT = path.join(__dirname, '..');

const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main(){
  // 拆開以前的那一整頁：直接從打包好的 src/index.js 前半段拿（跟教學錄影 scripts/tutorial/record.js 同一個拿法）
  const code = fs.readFileSync(path.join(ROOT, 'src', 'index.js'), 'utf8');
  const { HTML_PAGE, BUILD_STAMP } = new Function(code.slice(0, code.indexOf('const CHUNK_SIZE')) + '\nreturn { HTML_PAGE, BUILD_STAMP };')();
  const mod = await import(path.join(ROOT, 'src', 'index.js'));
  const ctx = { waitUntil(){}, passThroughOnException(){} };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });   // Worker 想往外抓的一律回空的
  const worker = (p, headers) => mod.default.fetch(new Request('http://localhost' + p, { headers: headers || {} }), {}, ctx);
  const VER = BUILD_STAMP.replace(/[^0-9]/g, ''), APP = '/app.' + VER + '.js';

  // ───────── 甲、Worker ─────────
  const home = await worker('/'), shell = await home.text();
  const srcTags = shell.match(/<script src="[^"]*"/g) || [], inl = inlineScripts(shell);
  check('甲1 網頁照舊不快取（no-store），而且變小了（只剩樣式＋畫面）',
    home.status === 200 && home.headers.get('cache-control') === 'no-store, must-revalidate' && /^text\/html/.test(home.headers.get('content-type')) && Buffer.byteLength(shell) > 100e3 && Buffer.byteLength(shell) < 1500e3,
    { status: home.status, cc: home.headers.get('cache-control'), bytes: Buffer.byteLength(shell) });
  check('甲2 網頁只指到這一版的程式檔（一個、網址帶版本），留在網頁裡的只剩兩小段（平板比例、沒載到就重試）',
    srcTags.length === 1 && srcTags[0] === '<script src="' + APP + '"' && shell.split('<link rel="preload" as="script" href="' + APP + '">').length === 2
      && shell.indexOf('<link rel="preload"') < shell.indexOf('<style') && inl.length === 2 && inl.every((c) => c.length < 5000),
    { srcTags, inline: inl.map((c) => c.length) });
  const same = [];
  for (const p of ['/pick', '/?embed=chart&code=2330&tf=daily', '/whatever/else']) same.push((await (await worker(p)).text()) === shell);
  check('甲3 選股頁、只有 K 線圖那一頁、其他網址：拿到的網頁都一樣（照舊）', same.every(Boolean), same);

  const js = await worker(APP), jsText = await js.text();
  const o = HTML_PAGE.indexOf('<script>', HTML_PAGE.indexOf('</style>')), c = HTML_PAGE.lastIndexOf('</script>');
  let parses = true; try { new vm.Script(jsText, { filename: 'app.js' }); } catch (e){ parses = String(e.message); }
  check('甲4 程式檔＝原本網頁裡那一大段，一個字都不差；解析得過；瀏覽器可以記一年（immutable）',
    js.status === 200 && jsText === HTML_PAGE.slice(o + 8, c) && jsText.length > 1e6 && parses === true && js.headers.get('cache-control') === 'public, max-age=31536000, immutable'
      && /^text\/javascript/.test(js.headers.get('content-type')) && js.headers.get('etag') === '"' + VER + '"',
    { status: js.status, len: jsText.length, want: c - o - 8, parses, cc: js.headers.get('cache-control'), ct: js.headers.get('content-type'), etag: js.headers.get('etag') });
  check('甲5 再要一次還是一樣（記著的那一份沒有被用掉）', (await (await worker(APP)).text()) === jsText && (await (await worker('/')).text()) === shell);
  check('甲6 把程式放回去的一整頁（renderHome，檢查腳本都用這份）跟拆開以前一模一樣', (await renderHome()) === HTML_PAGE);
  const rs = await renderShell();
  check('甲7 renderShell 拿到的是 Worker 真的送出去的兩份', rs.shell === shell && rs.appPath === APP && rs.appJs === jsText);

  const n1 = await worker(APP, { 'if-none-match': '"' + VER + '"' }), n2 = await worker(APP, { 'if-none-match': 'W/"' + VER + '"' }), n3 = await worker(APP, { 'if-none-match': '"19990101000000"' });
  check('甲8 瀏覽器回頭問「還是這一版嗎」：是 → 304 不重送（Cloudflare 會把記號改成 W/ 開頭，也要認）；不是 → 整份',
    n1.status === 304 && (await n1.text()) === '' && n2.status === 304 && n3.status === 200, [n1.status, n2.status, n3.status]);

  const wrong = [];
  for (const p of ['/app.0.js', '/app.' + (BigInt(VER) + 1n) + '.js', '/app.19990101000000.js', '/app.js']){
    const r = await worker(p), t = await r.text();
    wrong.push({ p, status: r.status, cc: r.headers.get('cache-control'), ok: r.status === 200 && r.headers.get('cache-control') === 'no-store' && t === 'window.__appRetry&&window.__appRetry();' });
  }
  check('甲9 別的版本的網址（剛部署那幾秒會碰到）：不給程式、不快取，只回「重新整理」那一小段', wrong.every((w) => w.ok), wrong);
  const ver = await worker('/api/version'), nope = await worker('/api/nope');
  check('甲10 其他照舊：/api/version 回這一版、打錯的 /api/ 路徑回 404', (await ver.json()).build === BUILD_STAMP && nope.status === 404);
  globalThis.fetch = realFetch;

  // ───────── 乙、沒載到就重試那一小段（不用瀏覽器，時間用假的） ─────────
  const retryCode = inl.find((s) => s.indexOf('__appRetry') >= 0) || '';
  const mkWin = (opt) => {
    const o2 = opt || {}, store = o2.store || {}, timers = [], said = [];
    const win = { sessionStorage: o2.noStorage ? { getItem(){ throw new Error('blocked'); }, setItem(){ throw new Error('blocked'); } } : { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } };
    win.parent = o2.parent || win;
    const sb = { window: win, location: { pathname: o2.path || '/', search: o2.search || '', reload(){ sb.reloads += 1; } }, reloads: 0, now: o2.now || 1e12,
      document: { body: { appendChild: (d) => said.push(d.textContent) }, createElement: () => ({ style: {} }) }, setTimeout: (fn, ms) => { timers.push(ms); fn(); } };
    sb.Date = { now: () => sb.now };
    vm.createContext(sb); vm.runInContext(retryCode, sb);
    return { sb, win, store, timers, said, go: () => vm.runInContext('window.__appRetry()', sb) };
  };
  const a = mkWin(); a.go(); a.sb.now += 1500; a.go(); a.sb.now += 3500; a.go(); a.sb.now += 9500; a.go(); a.sb.now += 500; a.go();
  check('乙1 隔 1、3、9 秒各重新整理一次，第 4 次不再試、在最上面寫一行字', JSON.stringify(a.timers) === '[1000,3000,9000]' && a.sb.reloads === 3 && a.said.length === 2 && /重新整理/.test(a.said[0]), { timers: a.timers, reloads: a.sb.reloads, said: a.said });
  a.sb.now += 61e3; a.go();
  check('乙2 過了一分鐘再碰到，重新算（又會自己試）', a.timers.length === 4 && a.timers[3] === 1000, a.timers);
  const b = mkWin({ noStorage: true }); b.go();
  check('乙3 這個瀏覽器不給記（sessionStorage 不能用）：不會一直重新整理，直接寫那一行字', b.sb.reloads === 0 && b.said.length === 1, { reloads: b.sb.reloads, said: b.said });
  // 看盤版面：四格都是同一個網址、共用同一份 sessionStorage——每一格要各算各的（不然第四格一次都不試就放棄）
  const shared = {}, parentWin = { frames: [] }, panes = [0, 1, 2, 3].map(() => mkWin({ store: shared, parent: parentWin, path: '/', search: '?embed=chart&code=9101' }));
  panes.forEach((p) => parentWin.frames.push(p.win)); parentWin.frames.length = 4;
  panes.forEach((p) => p.go());
  check('乙4 看盤版面四格同時沒載到：每一格各自重新整理一次（各算各的）', panes.every((p) => p.sb.reloads === 1 && p.said.length === 0) && Object.keys(shared).filter((k) => !/\|t$/.test(k)).length === 4,
    { reloads: panes.map((p) => p.sb.reloads), keys: Object.keys(shared) });

  // ───────── 丙、真的用瀏覽器開 ─────────
  const hits = { app: 0, doc: 0 }, mode = { stub: 0, drop: 0 };
  const HOST4 = '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#111">' + [0, 1, 2, 3].map(() => '<iframe style="width:480px;height:330px;border:0" src="/?embed=chart&code=9101&name=%E6%B8%AC%E4%B8%80&tf=daily&kver=boll&compact=1"></iframe>').join('') + '</body>';
  const HOST1 = HOST4.replace(/(<iframe[^>]*><\/iframe>){4}/, (all, one) => one);
  globalThis.fetch = async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://localhost');
      if (u.pathname === '/host4' || u.pathname === '/host1'){ res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(u.pathname === '/host4' ? HOST4 : HOST1); }
      if (u.pathname === '/inline'){ res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(HTML_PAGE); }
      if (u.pathname.indexOf('/api/') === 0 && u.pathname !== '/api/version'){ res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end('{}'); }
      if (/\.(json|webmanifest|png|ico|mp4|svg)$/.test(u.pathname)){ res.writeHead(404); return res.end(); }
      let p = u.pathname + u.search;
      if (u.pathname.indexOf('/app.') === 0){
        hits.app += 1;
        if (mode.drop > 0){ mode.drop -= 1; res.writeHead(503, { 'cache-control': 'no-store' }); return res.end('busy'); }   // 伺服器一時出錯（斷線的話瀏覽器會自己重連，測不到）
        if (mode.stub > 0){ mode.stub -= 1; p = '/app.0.js'; }                      // 剛好換版：落在另一版的機器上
      } else if (u.pathname.indexOf('/api/') !== 0) hits.doc += 1;
      const r = await worker(p, req.headers['if-none-match'] ? { 'if-none-match': req.headers['if-none-match'] } : {});
      const h = {}; ['content-type', 'cache-control', 'etag'].forEach((k) => { if (r.headers.get(k)) h[k] = r.headers.get(k); });
      res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e){ try { res.writeHead(500); res.end(String(e)); } catch (_){} }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  // 這支有一段要拿掉 Playwright 的攔截（一攔截瀏覽器就不快取了），所以整個瀏覽器設成「除了本機，哪裡都連不到」
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  const ready = (pg) => pg.waitForFunction(() => { try { return typeof BUILD_STAMP === 'string' && !!document.getElementById('buildStamp').textContent; } catch (_){ return false; } }, null, { timeout: 30000 }).then(() => true, () => false);
  const stamp = (pg) => pg.evaluate(() => { try { return BUILD_STAMP; } catch (_){ return null; } }).catch(() => null);
  const open = async (opt, url, wait) => {
    const c = await browser.newContext(Object.assign({ locale: 'zh-TW', timezoneId: 'Asia/Taipei' }, opt)), pg = await c.newPage(), errs = [];
    pg.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 160)));
    await pg.goto(base + url, { waitUntil: 'domcontentloaded' });
    const ok = await ready(pg); await pg.waitForTimeout(wait || 1500);
    return { c, pg, errs, ok };
  };
  try {
    // 對照組：拆開以前的那一整頁，同樣的空資料會不會有錯誤（有的話不是這次改的）
    const ctl = await open({ viewport: { width: 1600, height: 900 } }, '/inline'), ctlErrs = ctl.errs.slice().sort(); await ctl.c.close();
    const views = [['電腦', { viewport: { width: 1600, height: 900 } }], ['手機', devices['iPhone 13']], ['平板', devices['iPad Mini']]];
    const pages = [['首頁', '/'], ['選股頁', '/pick'], ['只有 K 線圖', '/?embed=chart&code=9101&name=%E6%B8%AC%E4%B8%80&tf=daily&kver=boll&compact=1']];
    const matrix = [];
    for (const [vn, vo] of views) for (const [pn, pu] of pages){
      const t = await open(vo, pu, 800);
      const st = await stamp(t.pg), msg = await t.pg.evaluate(() => !!document.getElementById('appRetryMsg')), fn = await t.pg.evaluate(() => typeof window.__appRetry);
      const extra = t.errs.filter((e) => ctlErrs.indexOf(e) < 0);
      matrix.push({ at: vn + '・' + pn, ok: st === BUILD_STAMP && !msg && fn === 'function' && !extra.length, st, msg, errs: extra });
      await t.c.close();
    }
    check('丙1 電腦／手機／平板 × 首頁／選股頁／只有 K 線圖：程式都有跑起來、沒有多出錯誤、沒有出現「請重新整理」', matrix.every((m) => m.ok), { ctlErrs, bad: matrix.filter((m) => !m.ok) });

    // 瀏覽器真的記得住：同一個瀏覽器開首頁 → 選股頁 → 一張 K 線圖小視窗，程式檔只抓一次
    const c2 = await browser.newContext({ viewport: { width: 1600, height: 900 }, locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
    await c2.unrouteAll();   // 有攔截時瀏覽器不快取；這個瀏覽器本來就連不到本機以外的地方
    const p2 = await c2.newPage(); hits.app = 0; hits.doc = 0;
    await p2.goto(base + '/', { waitUntil: 'domcontentloaded' }); const r1 = await ready(p2), h1 = hits.app;
    await p2.goto(base + '/pick', { waitUntil: 'domcontentloaded' }); const r2 = await ready(p2), h2 = hits.app;
    await p2.goto(base + '/host1', { waitUntil: 'domcontentloaded' });
    await p2.waitForFunction(() => { try { return typeof window.frames[0].eval('BUILD_STAMP') === 'string'; } catch (_){ return false; } }, null, { timeout: 30000 }).catch(() => {});
    const h3 = hits.app, docs = hits.doc, fr = await p2.evaluate(() => { try { return window.frames[0].eval('BUILD_STAMP'); } catch (e){ return String(e); } });
    check('丙2 同一個瀏覽器：首頁 → 選股頁 → K 線圖小視窗，網頁各抓一次（照舊不快取），程式檔總共只抓 1 次',
      r1 && r2 && fr === BUILD_STAMP && h1 === 1 && h2 === 1 && h3 === 1 && docs === 3, { r1, r2, fr, appHits: [h1, h2, h3], docs });
    await c2.close();

    // 剛好碰到換版：第一次拿到「重新整理」那一段 → 自己重新整理一次就好
    mode.stub = 1; hits.app = 0; hits.doc = 0;
    const s1 = await open({ viewport: { width: 1600, height: 900 } }, '/', 300);
    check('丙3 剛部署那幾秒拿到別版的回答：1 秒後自己重新整理，就好了（不用使用者動手）',
      s1.ok && (await stamp(s1.pg)) === BUILD_STAMP && hits.doc === 2 && hits.app === 2 && !(await s1.pg.evaluate(() => !!document.getElementById('appRetryMsg'))), { ok: s1.ok, hits: Object.assign({}, hits) });
    await s1.c.close();

    // 程式檔那一次伺服器回錯誤（503）：走 script 標籤的 onerror，同一套
    mode.drop = 1; hits.app = 0; hits.doc = 0;
    const d1 = await open({ viewport: { width: 1600, height: 900 } }, '/', 300);
    check('丙4 程式檔那一次伺服器回錯誤：一樣自己重新整理一次就好', d1.ok && (await stamp(d1.pg)) === BUILD_STAMP && hits.doc === 2 && hits.app === 2, { ok: d1.ok, hits: Object.assign({}, hits) });
    await d1.c.close();

    // 看盤版面四格同時碰到：四格都要好（各算各的）
    mode.stub = 4; hits.app = 0; hits.doc = 0;
    const c4 = await browser.newContext({ viewport: { width: 1000, height: 700 }, locale: 'zh-TW', timezoneId: 'Asia/Taipei' }), p4 = await c4.newPage();
    await p4.goto(base + '/host4', { waitUntil: 'domcontentloaded' });
    const four = () => p4.evaluate(() => [0, 1, 2, 3].map((i) => { try { return { st: window.frames[i].eval('BUILD_STAMP'), msg: !!window.frames[i].document.getElementById('appRetryMsg') }; } catch (e){ return { st: null, msg: !!(window.frames[i].document && window.frames[i].document.getElementById('appRetryMsg')) }; } }));
    let f4 = [];
    for (let i = 0; i < 40; i++){ f4 = await four().catch(() => []); if (f4.length === 4 && f4.every((f) => f.st === BUILD_STAMP)) break; await sleep(500); }
    check('丙5 四格 K 線圖同時拿到別版的回答：四格都自己好了，沒有哪一格放棄', f4.length === 4 && f4.every((f) => f.st === BUILD_STAMP && !f.msg), { f4, hits: Object.assign({}, hits) });
    await c4.close();

    // 一直載不到：試 3 次（1＋3＋9 秒）就停，寫一行字，不會無限重新整理
    mode.stub = 1e9; hits.app = 0; hits.doc = 0;
    const cx = await browser.newContext({ viewport: { width: 1200, height: 800 }, locale: 'zh-TW', timezoneId: 'Asia/Taipei' }), px = await cx.newPage();
    await px.goto(base + '/', { waitUntil: 'domcontentloaded' });
    let msgText = '';
    for (let i = 0; i < 50; i++){ msgText = await px.evaluate(() => { const d = document.getElementById('appRetryMsg'); return d ? d.textContent : ''; }).catch(() => ''); if (msgText) break; await sleep(500); }
    const docsAtMsg = hits.doc; await sleep(2500);
    check('丙6 一直載不到：重新整理 3 次就停（網頁總共抓 4 次），最上面出現「請重新整理這一頁」，之後不再自己重抓',
      /重新整理/.test(msgText) && docsAtMsg === 4 && hits.doc === 4, { msgText, docsAtMsg, docsLater: hits.doc });
    mode.stub = 0; await cx.close();
  } finally { await browser.close(); server.close(); globalThis.fetch = realFetch; }
}

main().then(() => {
  const bad = results.filter((r) => !r.ok);
  console.log(bad.length ? '\n有 ' + bad.length + ' 項沒過。' : '\n全部通過（' + results.length + ' 項）。');
  process.exit(bad.length ? 1 : 0);
}, (err) => { console.error('檢查跑不起來：' + String((err && err.stack) || err)); process.exit(1); });
