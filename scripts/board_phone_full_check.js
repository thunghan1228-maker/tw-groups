// 手機看盤版面：格子「放大」＝佔滿整個手機畫面＋「橫向／直向」 本機檢查（2026-12-31 使用者：iPhone 看盤版面下面左右兩張圖按放大，要能放大到整個手機畫面，還要能切橫向、直向）。約 30 秒。
// 不連線上：本機小伺服器，K 棒全部是編的（代號 9911、9912…）。
// 跑法：node build/assemble.js && node scripts/board_phone_full_check.js      只跑一段：PART=phone,others,unchanged,touch      留截圖：SHOTS=/某個資料夾
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium, webkit, devices } = require('playwright');   // ENGINE=webkit：用 Safari 核心跑（只有 GitHub 的 mobile-check.yml 有裝，MODE=local）
const { renderHome } = require('./page_syntax_check.js');
const SHOTS = process.env.SHOTS || '', results = [];
function check(name, ok, detail){ results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 900))); }
const rnd0 = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
function daily(seed){ const r = rnd0(seed), out = []; let p = 100, t = Date.parse('2026-01-02T00:00:00Z'); while (out.length < 245){ const w = new Date(t).getUTCDay(); if (w && w < 6){ const o = p, c = Math.max(20, Math.round((p * (1 + (r() - 0.49) * 0.04)) * 10) / 10); p = c; out.push({ ts: new Date(t).toISOString().slice(0, 10), open: o, high: Math.max(o, c) + 1, low: Math.min(o, c) - 1, close: c, volume: 900 + Math.round(r() * 4000) }); } t += 864e5; } return out; }
const D1 = { 9911: daily(11), 9912: daily(29), 9913: daily(47), '0050': daily(61) };
let html = '', base = '';
const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname, j = (o) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(o)); };
  if (p === '/'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); return res.end(html); }
  const m = /^\/api\/bars1d\/(99\d\d|0050)$/.exec(p); if (m && D1[m[1]]) return j({ status: 'ok', bars: D1[m[1]] });
  if (p.startsWith('/api/')) return j({});
  res.writeHead(404); res.end('');
});
const IPHONE = Object.assign({}, devices['iPhone 13'], { deviceScaleFactor: 1 }), IPAD = Object.assign({}, devices['iPad Pro 11'], { deviceScaleFactor: 1 });
async function open(browser, dev, layout, kver){
  const ctx = await browser.newContext(Object.assign({ timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, dev, { defaultBrowserType: undefined })), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400))); page.on('dialog', (d) => d.dismiss());
  await ctx.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await ctx.addInitScript((sc) => { try { localStorage.setItem('guideSeen', '1'); } catch (_){} if (sc) ['width', 'height'].forEach((k) => Object.defineProperty(Screen.prototype, k, { configurable: true, get: () => sc[k] })); }, dev.screen || null);   // 螢幕大小固定：改視窗高度＝鍵盤跳出來，真的手機 screen 不會跟著變（測試用的瀏覽器會）
  await page.clock.setFixedTime(new Date('2026-12-17T14:30:00+08:00'));
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  const nap = (n) => page.waitForTimeout(n), till = async (f, a, n) => { for (let i = 0; i < (n || 120); i++){ if (await page.evaluate(f, a).catch(() => false)) return true; await nap(60); } return false; };
  const x = { ctx, page, errors, nap, till, ev: (f, a) => page.evaluate(f, a), shot: async (n) => { if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); } } };
  await x.ev(([L, kv]) => { openXqBoard(); xqb.link21 = false; xqb.layout = L; xqb.panes = ['9911', '9912', '9913', '9911', '9912', '9913'].map((c, i) => ({ code: c, name: '測試' + '甲乙丙丁戊己'[i], tf: 'daily', kver: kv })); xqbSave(); xqbRenderGrid(); }, [layout, kver || 'boll']);
  x.ready = (i) => till((k) => { const w = document.querySelector('[data-xqb-pane="' + k + '"] iframe').contentWindow; return w.eval('(currentChart.bars || []).length') > 200 && w.document.readyState === 'complete'; }, i || 0);
  await x.ready(0); return x;
}
const PMOV = () => { const p = document.getElementById('xqbPm'), a = p.getBoundingClientRect(), g = document.getElementById('xqbGrid').getBoundingClientRect(); return { h: Math.round(a.height), over: a.top < g.bottom - 1 && a.bottom > g.top + 1 && a.left < g.right - 1 && a.right > g.left + 1, below: a.top >= g.bottom - 1, cut: p.scrollHeight > p.clientHeight + 1 }; };
const state = (x) => x.ev(() => {
  const bd = document.getElementById('xqBoard'), e = document.querySelector('#xqbGrid .xqb-pane.xqb-max'), vis = (q) => { const n = document.querySelector(q); return !!n && !!n.getClientRects().length; };
  const o = { open: !!bd && !bd.hidden, cls: bd.className, vw: innerWidth, vh: innerHeight, head: vis('#xqBoard .xqb-head'), list: vis('#xqbRows') && document.getElementById('xqbRows').clientHeight > (innerHeight < 560 ? 30 : 90), panes: [...document.querySelectorAll('#xqbGrid .xqb-pane')].filter((n) => n.getClientRects().length).length, dirs: [...document.querySelectorAll('.xqb-dirbtn')].filter((n) => n.getClientRects().length).length };
  if (!e) return o;
  const r = e.getBoundingClientRect(), f = e.querySelector('iframe'), w = f.contentWindow, d = w.document, inn = d.getElementById('chartModalInner'), pw = d.querySelector('.price-wrap');
  o.rect = [r.left, r.top, r.width, r.height].map(Math.round); o.frame = [w.innerWidth, w.innerHeight]; o.side = d.body.classList.contains('chart-side'); o.strip = !!d.getElementById('regStrip').getClientRects().length;
  o.over = inn.scrollHeight - w.innerHeight; o.main = pw.clientHeight / w.innerHeight; o.css = e.style.width + '|' + e.style.height;
  { const a = e.querySelector('.xqb-tlbtn'), b = e.querySelector('.xqb-dirbtn').getClientRects().length ? e.querySelector('.xqb-dirbtn') : e.querySelector('.xqb-maxbtn'), p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); o.gap = Math.round(o.cls.includes('xqb-rot') ? q.top - p.bottom : q.left - p.right); }
  o.rev = [...d.querySelectorAll('[data-kit-rev]')].some((n) => n.getClientRects().length); o.stripH = d.getElementById('regStrip').offsetHeight;
  // 2027-01-02 使用者：每張 K 線圖都要 8 格副圖 → 圖下面多出自己挑的那幾格。room＝主圖加副圖可以用多高（固定高度的那幾塊、翻頁那一條先扣掉）；n＝現在看得到幾格，bar＝翻頁那一條寫什麼
  const gen = [...inn.querySelectorAll(':scope > .sbm.slot-on')].filter((n) => n.getClientRects().length), fixed = [...inn.children].filter((n) => n.offsetHeight && n.getClientRects().length && n.getBoundingClientRect().top >= pw.getBoundingClientRect().bottom - 1 && !gen.includes(n) && !(parseFloat(w.getComputedStyle(n).flexGrow) > 0) && w.getComputedStyle(n).position !== 'absolute').reduce((a, n) => a + n.offsetHeight, 0), bar = inn.querySelector(':scope > .subp-add.pg:not([hidden]) .subp-pg b');
  o.k8 = { main: pw.offsetHeight, room: Math.round(w.innerHeight - pw.getBoundingClientRect().top - fixed), n: gen.length, h: gen.map((n) => n.offsetHeight), bar: bar ? bar.textContent : '', cut: Math.round(Math.max(0, ...gen.map((n) => n.getBoundingClientRect().bottom)) - w.innerHeight) };
  o.btns = [...e.querySelectorAll('.xqb-ph button')].filter((b) => b.getClientRects().length).map((b) => { const q = b.getBoundingClientRect(); return [b.innerText.trim(), q.left >= -1 && q.top >= -1 && q.right <= innerWidth + 1 && q.bottom <= innerHeight + 1]; }); o.input = !!e.querySelector('input').getClientRects().length;
  return o;
});
const full = (s) => s.rect && s.rect[0] === 0 && s.rect[1] === 0 && Math.abs(s.rect[2] - s.vw) <= 1 && Math.abs(s.rect[3] - s.vh) <= 1 && !s.head && !s.list && s.panes === 1;
// 主圖夠不夠高：可以用的四成五以上、不矮過 170（真的太矮就整組先收成「副圖 8 格 ▼ 打開」那一條）、比每一格副圖高兩倍半以上；副圖每格至少 50、總共 8 格、最下面沒有切掉
const k8ok = (s) => { const k = s.k8; return !!k && k.main >= k.room * 0.45 - 1 && (k.n ? k.main >= 170 && k.h.every((v) => v >= 50 && k.main >= v * 2.5) && /^副圖 1(–\d)?／8$/.test(k.bar) : k.bar === '副圖 8 格') && k.cut <= 1; };
const has = (s, t) => (s.btns || []).some((b) => b[0].includes(t) && b[1]);
const tap = (x, q) => x.page.tap(q);
const top = (x) => x.ev(() => [document.getElementById('xqBoard').scrollTop, document.getElementById('xqbGrid').getBoundingClientRect().top].map(Math.round));   // [滑到哪裡, 圖在畫面上的位置]
const stay = (a, b) => a[0] > 20 && b[0] > 20 && (a[0] === b[0] || Math.abs(a[1] - b[1]) <= 1);   // 左上報價的資料晚到會長高 64，瀏覽器跟著捲 64、圖留在原處：看起來沒有動，也算停在原處
const size = (x, w, h) => x.page.setViewportSize({ width: w, height: h });

async function phone(browser){
  const x = await open(browser, IPHONE, '2x1'), s0 = await state(x);
  { const o = await x.ev(PMOV); check('（iPhone）盤勢監控整塊排在圖下面，不會被圖蓋住、也不用在小格子裡捲', o.h > 60 && !o.over && o.below && !o.cut, o); }
  check('（iPhone）沒放大時：上面那排、清單、兩格都在，沒有「橫向」鈕', s0.head && s0.list && s0.panes === 2 && s0.dirs === 0 && !/xqb-full/.test(s0.cls), s0);
  const sc = await x.ev(() => { const b = document.getElementById('xqBoard'), g = document.getElementById('xqbGrid').getBoundingClientRect(); return { max: b.scrollHeight - b.clientHeight, need: Math.round(g.bottom - innerHeight) }; });
  check('螢幕放不下時看盤版面可以往下滑，滑得到兩張圖的最下面', sc.need > 0 && sc.max >= sc.need - 1, sc);
  await x.ev(() => document.getElementById('xqbGrid').scrollIntoView({ block: 'end' })); const t0 = await top(x);
  await tap(x, '[data-xqb-max="0"]'); await x.nap(500); const s1 = await state(x); await x.shot('1_直向');
  check('按左邊那張的放大：佔滿整個手機畫面（0,0 到底），其他都收起來', full(s1), s1);
  check('放大後看得到「↻ 橫向」「↙ 縮回」兩顆（有字），打代號那格也在', has(s1, '橫向') && has(s1, '縮回') && s1.input && !s1.side && s1.btns.every((b) => b[1]), s1.btns);
  check('直向放大：圖上面的說明框收成一行，主圖至少 170 高（可以用的四成五以上）、下面四格副圖、不用捲', s1.stripH > 0 && s1.stripH < 60 && k8ok(s1) && s1.k8.n >= 4 && s1.over <= 1, s1);
  const pg = await x.ev(async () => { const d = document.querySelector('.xqb-pane.xqb-max iframe').contentDocument, names = new Set(), look = () => d.querySelectorAll('.sbm.slot-on:not([hidden]) .subp-name').forEach((e) => names.add(e.textContent)), b = d.querySelector('.subp-add.pg [data-subp-pg="1"]'), t0 = b.closest('.subp-pg').querySelector('b').textContent; look(); const r = b.getBoundingClientRect(); b.click(); await new Promise((k) => setTimeout(k, 200)); look(); const t1 = d.querySelector('.subp-pg b').textContent; d.querySelector('[data-subp-pg="1"]').click(); await new Promise((k) => setTimeout(k, 200)); return { t0, t1, t2: d.querySelector('.subp-pg b').textContent, n: names.size, w: Math.round(r.width), h: Math.round(r.height) }; });
  check('直向放大：按「▼ 換下面幾格」看得到另外幾格，八格翻一輪都看得到、再按回到最前面', pg.n === 8 && pg.t1 !== pg.t0 && /／8$/.test(pg.t1) && pg.t2 === pg.t0, pg);
  await tap(x, '.xqb-pane.xqb-max input'); await size(x, 390, 328); await x.nap(500); const sk = await state(x);
  check('打代號時鍵盤跳出來（高度變小）：不會被當成手機橫過來', !/xqb-side/.test(sk.cls) && !sk.side && sk.input && has(sk, '橫向') && await x.ev(() => document.activeElement && document.activeElement.tagName === 'INPUT'), sk);
  await x.ev(() => document.activeElement.blur()); await size(x, 390, 664); await x.nap(400);
  await tap(x, '[data-xqb-dir="0"]'); await x.nap(700); const s2 = await state(x); await x.shot('2_橫向');
  check('按「橫向」：轉 90 度，還是剛好佔滿；圖的寬＝手機的高', full(s2) && Math.abs(s2.frame[0] - s2.vh) <= 1 && s2.frame[1] > s2.vw * 0.8 && s2.frame[1] < s2.vw, s2);
  check('橫向：說明框收起來、圖不用捲、主圖佔一半以上', s2.side && !s2.strip && s2.over <= 1 && s2.main > 0.5, s2);
  check('橫向：按鈕換成「↺ 直向」，每一顆都在畫面裡；打代號、營收卡（會跳出直的視窗）先收起來', has(s2, '直向') && has(s2, '縮回') && !s2.input && s1.rev && !s2.rev && s2.btns.every((b) => b[1]), s2.btns);
  // 手指點的位置：在圖裡面挑幾個點，照「轉 90 度」換算成螢幕座標（自己算，不靠頁面）點下去。左右每多走兩成，選到的那一根要多走一樣多；只有上下不同＝同一根（兩個方向沒有對調、沒有歪掉）
  const at = async (fx, fy) => { const h = await x.ev(([a, b]) => { const e = document.querySelector('.xqb-pane.xqb-max'), f = e.querySelector('iframe'), r = f.contentWindow.document.querySelector('.price-wrap canvas').getBoundingClientRect(); return { px: innerWidth - (f.offsetTop + r.top + r.height * b), py: f.offsetLeft + r.left + r.width * a }; }, [fx, fy]); await x.page.touchscreen.tap(h.px, h.py); await x.nap(200); return x.ev(() => document.querySelector('.xqb-pane.xqb-max iframe').contentWindow.eval('currentChart.hoverIndex')); };
  const hv = [await at(0.2, 0.5), await at(0.4, 0.5), await at(0.6, 0.5), await at(0.4, 0.25)];
  check('橫向時手指點圖：點哪裡就是哪一根（沒有歪掉、兩個方向沒有對調）', hv.every((v) => v != null) && hv[1] - hv[0] > 5 && Math.abs((hv[2] - hv[1]) - (hv[1] - hv[0])) <= 1 && hv[3] === hv[1], hv);
  await x.ev(() => { const d = document.querySelector('.xqb-pane.xqb-max iframe').contentDocument, n = d.createElement('input'); n.id = 'kbTest'; d.body.appendChild(n); n.focus(); }); await size(x, 390, 328); await x.nap(400); const skr = await state(x); await size(x, 390, 664); await x.nap(400); const sk2 = await state(x);
  check('橫向時在圖裡面的格子打字（設定改數字），鍵盤跳出來、收起來：一直都是橫向', /xqb-rot/.test(skr.cls) && !/xqb-side/.test(skr.cls) && full(sk2) && /xqb-rot/.test(sk2.cls) && sk2.side, [skr, sk2]);
  await x.ev(() => { document.querySelector('.xqb-pane.xqb-max iframe').contentDocument.getElementById('kbTest').remove(); });
  await x.ev(() => xqbSetPane(0, '9913', '測試丙')); await x.nap(900); await x.ready(0); await x.nap(300); const s3 = await state(x);
  check('橫向時換股票：還是橫向、佔滿、只留圖', full(s3) && s3.side && /xqb-rot/.test(s3.cls), s3);
  await x.ev(() => { const f = document.querySelector('.xqb-pane.xqb-max iframe'); f.contentWindow.location.replace(f.src.replace(/kver=\w+/, 'kver=wen')); }); await x.nap(700); await x.ready(0); await x.nap(400); const s3b = await state(x);
  check('橫向時整張圖重新載入（換版本）：一樣只留圖', full(s3b) && s3b.side && !s3b.strip && s3b.over <= 1 && s3b.main > 0.5, s3b);
  await tap(x, '[data-xqb-dir="0"]'); await x.nap(600); const s4 = await state(x);
  check('按「直向」：回直的、說明框回來、寬高還原', full(s4) && !s4.side && s4.strip && s4.css === '|' && has(s4, '橫向'), s4);
  await tap(x, '[data-xqb-dir="0"]'); await x.nap(300); await x.page.setViewportSize({ width: 664, height: 390 }); await x.nap(700); const s5 = await state(x); await x.shot('3_手機自己橫過來');
  check('手機自己橫過來：不再轉、直接佔滿、不用「橫向」鈕', full(s5) && !/xqb-rot/.test(s5.cls) && s5.side && s5.dirs === 0 && has(s5, '縮回') && s5.over <= 1 && s5.main > 0.5, s5);
  await x.page.setViewportSize({ width: 390, height: 664 }); await x.nap(700); const s6 = await state(x);
  check('手機轉回直的：圖也是直的', full(s6) && !/xqb-rot/.test(s6.cls) && !s6.side && s6.css === '|', s6);
  await x.ev(() => history.back()); await x.nap(500); const s7 = await state(x);
  check('縮回後停在原本滑到的地方', stay(t0, await top(x)), [t0, await top(x)]);
  check('放大時按上一頁：先縮回看盤版面，不是整個關掉', s7.open && s7.head && s7.list && s7.panes === 2 && !/xqb-full/.test(s7.cls), s7);
  await tap(x, '[data-xqb-max="1"]'); await x.nap(500); const s8 = await state(x);
  check('右邊那張也能放大到整個畫面，一開始是直的', full(s8) && !/xqb-rot/.test(s8.cls), s8);
  await tap(x, '[data-xqb-dir="1"]'); await x.nap(400); await tap(x, '[data-xqb-max="1"]'); await x.nap(500); const s9 = await state(x);
  check('橫向時按「縮回」：回到兩張並排，格子大小跟原本一樣', s9.head && s9.panes === 2 && !/xqb-(full|rot|side)/.test(s9.cls) && await x.ev(() => [...document.querySelectorAll('.xqb-pane')].every((e) => !e.style.width && !e.style.height && !e.querySelector('iframe').contentDocument.body.classList.contains('chart-side'))), s9);
  { const it = await x.ev(() => [...document.querySelectorAll('#xqbGrid .xqb-pane iframe')].map((f) => { const n = f.contentDocument.getElementById('chartModalInner'); return n ? n.scrollTop : 0; }));
    check('縮回後圖裡面沒有自己往下捲：最上面那行（代號、價格）沒有被切掉', it.length >= 2 && it.every((v) => v === 0), it); }
  await tap(x, '[data-xqb-max="0"]'); await x.nap(300); await x.ev(() => { closeXqBoard(); }); await x.nap(400); await x.ev(() => openXqBoard()); await x.nap(400); const s10 = await state(x);
  check('放大時關掉再打開看盤版面：是原本的樣子', s10.open && s10.head && !/xqb-(full|rot)/.test(s10.cls), s10);
  { const h0 = await x.ev(() => [history.state, history.length]), t1 = Date.now(); await x.ev(() => history.back()); const ok = await x.till(() => document.getElementById('xqBoard').hidden, null, 80);   // Safari 核心在慢的機器上，上一頁要多等一下才到；最多等 5 秒，真的關不掉還是會紅
    check('沒放大時按上一頁：照舊關掉看盤版面', ok, { 按之前: h0, 等了幾毫秒: Date.now() - t1, 現在: await x.ev(() => [history.state, history.length]).catch(String) }); }
  { const u0 = await x.ev(() => location.href); await x.ev(async () => { openXqBoard(); await new Promise((r) => setTimeout(r, 300)); closeXqBoard(); openXqBoard(); closeXqBoard(); openXqBoard(); }); await x.nap(900);
    const o = await x.ev(() => !document.getElementById('xqBoard').hidden); await x.ev(() => history.back()); const ok = await x.till(() => document.getElementById('xqBoard').hidden, null, 80); await x.nap(400);
    check('關掉馬上再打開看盤版面（連按幾次），再按上一頁：只關看盤版面，不會離開網站', o && ok && await x.ev(() => location.href) === u0, { o, ok, u0, 現在: await x.ev(() => [location.href, history.state]).catch(String) }); }
  check('（iPhone）沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
}
async function others(browser){
  for (const [L, kv] of [['1x1', 'rsi'], ['2x2', 'ref'], ['3x2', 'v1']]){
    const x = await open(browser, IPHONE, L, kv); await x.ev(() => document.querySelector('[data-xqb-max="0"]').click()); await x.nap(500); const a = await state(x); await x.ev(() => document.querySelector('[data-xqb-dir="0"]').click()); await x.nap(700); const b = await state(x); await x.shot('4_' + L + '_' + kv);
    check('（iPhone ' + L.replace('x', '×') + '，' + kv + '）放大佔滿、橫向佔滿、主圖在直的橫的都夠高（至少 170、可以用的四成五以上）', full(a) && full(b) && b.side && a.over <= 1 && b.over <= 1 && k8ok(a) && k8ok(b) && !x.errors.length, { a: a.k8, b: b.k8, a1: a, b1: b, e: x.errors }); await x.ctx.close();
  }
  for (const [w, h] of [[320, 460], [375, 547], [360, 560], [430, 739]]){
    const sm = await open(browser, Object.assign({}, IPHONE, { viewport: { width: w, height: h }, screen: { width: w, height: h + 100 } }), '2x1'); await sm.ev(() => document.querySelector('[data-xqb-max="0"]').click()); await sm.nap(500); const s = await state(sm); await sm.shot('5_' + w);
    check('（' + w + '×' + h + ' 的手機）放大佔滿、每一顆按鈕都在畫面裡、主圖至少 170 高（可以用的四成五以上）、最下面沒有被切掉', full(s) && s.btns.every((b) => b[1]) && has(s, '橫向') && has(s, '縮回') && k8ok(s) && s.over <= 1, s); await sm.ctx.close();
  }
  for (const [w, h] of [[375, 547], [390, 664]]){   // K線第一版：副圖標題收成一行，圖看得到
    const x = await open(browser, Object.assign({}, IPHONE, { viewport: { width: w, height: h }, screen: { width: w, height: h + 100 } }), '2x1', 'v1'); await x.ev(() => document.querySelector('[data-xqb-max="0"]').click()); await x.nap(600); const s = await state(x);
    const hs = await x.ev(() => { const d = document.querySelector('.xqb-pane.xqb-max iframe').contentDocument; return ['kitLampBlock', 'kitTrendBlock', 'forcePanelWrap', 'kitPowerBlock'].map((k) => d.getElementById(k)).filter((e) => e && e.getClientRects().length).map((e) => { const c = e.querySelector('canvas'); return c ? c.clientHeight : 0; }); });
    check('（' + w + '×' + h + '，K線第一版）每一塊副圖都看得到圖、主圖至少 170 高、最下面沒有被切掉', full(s) && s.over <= 1 && k8ok(s) && hs.length >= 3 && hs.every((v) => v >= 12), { hs, k: s.k8, s }); await x.ctx.close();
  }
  for (const [L, n] of [['1x1', 0], ['2x2', 3], ['3x2', 5]]){
    const x = await open(browser, IPHONE, L); for (let i = 0, h = -1, same = 0; i < 40 && same < 4; i++){ const v = await x.ev(() => { const b = document.getElementById('xqBoard'); b.scrollTop = 9999; return b.scrollHeight; }); same = v === h ? same + 1 : 0; h = v; await x.nap(150); }   /* 等左欄的資料都進來、高度不再變 */ const a = await top(x); await x.ev((k) => document.querySelector('[data-xqb-max="' + k + '"]').click(), n); await x.nap(400); const f = await state(x); await x.ev((k) => document.querySelector('[data-xqb-max="' + k + '"]').click(), n); await x.nap(300);
    check('（' + L.replace('x', '×') + ' 第 ' + (n + 1) + ' 格）放大再縮回：停在原本滑到的地方', full(f) && stay(a, await top(x)), [a, await top(x)]); await x.ctx.close();
  }
  const wd = await open(browser, Object.assign({}, IPHONE, { viewport: { width: 932, height: 430 }, screen: { width: 932, height: 430 } }), '2x1');
  const wh = await wd.ev(() => { const b = document.getElementById('xqBoard'); return { h: b.scrollHeight, f: Math.round(document.querySelector('.xqb-pane iframe').getBoundingClientRect().height) }; }); await wd.ev(() => document.querySelector('[data-xqb-max="0"]').click()); await wd.nap(500); const ws = await state(wd);
  check('（橫著拿、很寬的手機）沒放大時版面不會被撐得很長；放大佔滿', wh.f < 430 && full(ws) && ws.side, { wh, ws }); await wd.ctx.close();
}
async function unchanged(browser){
  for (const [tag, dev] of [['iPad 直', IPAD], ['iPad 橫', Object.assign({}, IPAD, { viewport: { width: 1194, height: 760 }, screen: { width: 1194, height: 834 } })], ['iPad 10.2 吋橫', Object.assign({}, IPAD, { viewport: { width: 1080, height: 716 }, screen: { width: 1080, height: 810 } })], ['iPad mini 直', Object.assign({}, IPAD, { viewport: { width: 744, height: 1040 }, screen: { width: 744, height: 1133 } })], ['iPad 橫，鍵盤開著', Object.assign({}, IPAD, { viewport: { width: 1194, height: 390 }, screen: { width: 1194, height: 834 } })], ['電腦', { viewport: { width: 1400, height: 900 } }], ['電腦小視窗', { viewport: { width: 560, height: 520 } }]]){
    const x = await open(browser, dev, '2x1'); const g0 = await x.ev(() => { const r = document.getElementById('xqbGrid').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
    const pv = await x.ev(PMOV), rw = await x.ev(() => document.getElementById('xqbRows').clientHeight); check('（' + tag + '）沒放大時：清單看得到幾列、盤勢監控沒有被圖蓋住、圖不會只剩一條', rw > (tag === '電腦小視窗' ? 50 : 60) && pv.h >= 60 && !pv.over && g0[3] > 170, { rw, pv, g0 });   // 電腦小視窗（560×520）：Safari 的字寬，分頁列多一排
    await x.ev(() => document.querySelector('[data-xqb-max="0"]').click()); await x.nap(400); const s = await state(x);
    check('（' + tag + '）照舊：放大只到右邊那一塊，上面那排和清單還在，沒有「橫向」鈕，走勢圖鈕貼著「縮回」', s.gap <= 14 && !/xqb-(full|rot|side|hand)/.test(s.cls) && s.head && s.list && s.dirs === 0 && !s.side && s.css === '|' && Math.abs(s.rect[2] - (g0[2] - 8)) <= 2 && s.rect[0] >= g0[0] && !x.errors.length, { s, g0, e: x.errors }); await x.ctx.close();
  }
}
// 2027-01-02 例行檢查（手機、iPad）：iPad 2×2 的 K 線不會被擠到看不見、提醒開關排成一列；手機個股頁很矮的時候打開副圖主圖還在、小按鈕好按、ETF 第一格不是空的
const HEAD = () => { const h = document.querySelector('#xqBoard .xqb-head'), hr = h.getBoundingClientRect(), on = (b) => { const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (t === b || b.contains(t)); }, A = [...h.querySelectorAll('.xqb-alert-sub')], box = A[0].parentElement;
  const o = { h: Math.round(hr.height), n: A.length, lay: [...h.querySelectorAll('[data-xqb-layout]')].every(on), x: on(h.querySelector('.xqb-close')), row: new Set(A.map((b) => Math.round(b.getBoundingClientRect().top))).size, first: on(A[0]), wide: document.documentElement.scrollWidth - innerWidth }; box.scrollLeft = 99999; o.last = on(A[A.length - 1]); box.scrollLeft = 0; return o; };
const HIT = (list) => list.map((q) => { const e = [...document.querySelectorAll(q)].find((x) => x.getClientRects().length); if (!e) return [q, 0, 0]; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + Math.min(r.height, 21) / 2, ok = (a, b) => { const t = document.elementFromPoint(a, b); return !!t && (t === e || e.contains(t)); }; if (!ok(x, y)) return [q, 0, 0]; let u = y, d = y, l = x, g = x; while (y - u < 50 && ok(x, u - 1)) u--; while (d - y < 50 && ok(x, d + 1)) d++; while (x - l < 150 && ok(l - 1, y)) l--; while (g - x < 150 && ok(g + 1, y)) g++; return [q, Math.round(g - l + 1), Math.round(d - u + 1)]; });
async function touch(browser){
  for (const [tag, dev] of [['iPad 直', IPAD], ['iPad 橫', Object.assign({}, IPAD, { viewport: { width: 1194, height: 760 }, screen: { width: 1194, height: 834 } })]]){
    const x = await open(browser, dev, '2x2'); for (let i = 0; i < 4; i++) await x.ready(i); await x.nap(900); await x.shot('6_' + tag);
    const K = () => x.ev(() => { const g = document.getElementById('xqbGrid'), b = document.getElementById('xqBoard'); return { k: [...document.querySelectorAll('#xqbGrid iframe')].map((f) => f.contentDocument.getElementById('klineCanvas').clientHeight), strip: [...document.querySelectorAll('#xqbGrid iframe')].map((f) => f.contentDocument.getElementById('regStrip').offsetHeight), pane: [...document.querySelectorAll('#xqbGrid .xqb-pane')].map((e) => Math.round(e.getBoundingClientRect().height)), slide: Math.max(g.scrollHeight - g.clientHeight, b.scrollHeight - b.clientHeight) }; });
    const a = await K(); check('（' + tag + ' 2×2）四格的 K 線主圖都看得到（140 高以上）、說明列一行，放不下可以往下滑', a.k.length === 4 && a.k.every((v) => v >= 140) && a.strip.every((v) => v < 60) && a.slide > 50, a);
    const hd = await x.ev(HEAD); check('（' + tag + '）看盤版面最上面：提醒開關排成一列左右滑、每一顆都滑得到，版面鈕和「✕ 關閉」一直看得到', hd.h <= 135 && hd.n >= 7 && hd.row === 1 && hd.lay && hd.x && hd.first && hd.last && hd.wide <= 0, hd);
    const sm = (await x.ev(HIT, ['.xqb-ph .vmic', '.xqb-ph .xqb-drawbtn', '.xqb-ph .xqb-maxbtn'])).filter((v) => v[2] < 32); check('（' + tag + '）格子上面那排小圖示手指好按（32 高以上）', !sm.length, sm);
    { const w = () => x.ev(() => document.getElementById('xqBoard').scrollTop + document.getElementById('xqbGrid').scrollTop), mx = (n) => x.ev((n) => document.querySelector('[data-xqb-max="' + n + '"]').click(), n); await x.ev(() => { document.getElementById('xqBoard').scrollTop = document.getElementById('xqbGrid').scrollTop = 200; }); await x.nap(200); const b0 = await w(); await mx(3); await x.nap(500); const mid = await w(); await mx(3); await x.nap(500); const b1 = await w();
      check('（' + tag + '）滑到下面按「放大」再縮回：停在原本滑到的地方，不會跳回最上面', b0 > 100 && mid === 0 && Math.abs(b1 - b0) <= 1, { b0, mid, b1 }); await x.ev(() => { document.getElementById('xqBoard').scrollTop = document.getElementById('xqbGrid').scrollTop = 0; }); }
    await x.ev(() => { xqb.sizes['2x2'] = { c: [1, 1], r: [1.4, 0.6] }; xqbApplySizes(); }); await x.nap(300); const c = await K(); check('（' + tag + '）自己拖過的上下比例照舊（1.4：0.6）', Math.abs(c.pane[0] / c.pane[2] - 1.4 / 0.6) < 0.05 && c.pane[0] + c.pane[2] >= a.pane[0] + a.pane[2] - 4, c);
    check('（' + tag + '）沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  }
  { const x = await open(browser, IPHONE, '2x1'), hd = await x.ev(HEAD); check('（iPhone）看盤版面最上面：提醒開關排成一列左右滑、每一顆都滑得到，版面鈕和「✕ 關閉」一直看得到', hd.h <= 135 && hd.n >= 7 && hd.row === 1 && hd.lay && hd.x && hd.first && hd.last && hd.wide <= 0, hd); await x.ctx.close(); }
  const LAND = devices['iPhone 13 landscape'], SE = devices['iPhone SE'];
  for (const [tag, dev, least] of [['iPhone 13 橫', Object.assign({}, LAND, { deviceScaleFactor: 1 }), 95], ['320 寬的手機', Object.assign({}, SE, { deviceScaleFactor: 1 }), 110], ['iPhone 13', IPHONE, 110]]){
    const x = await open(browser, dev, '1x1'); await x.ev(() => { closeXqBoard(); wl.data = { groups: [{ id: 'g1', name: '我的觀察名單很長很長的名字', items: [{ code: '9911', name: '測試甲' }] }], settings: {} }; wl.loaded = true; mShell.grp = null; mShell.tab = 'wl'; mRender(); }); await x.nap(300);
    const tt = await x.ev(() => { const b = document.querySelector('.m-top .m-tt').getBoundingClientRect(), i = (q) => { const e = document.querySelector(q), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.left >= b.left - 1 && r.right <= b.right + 1 && !!t && (t === e || e.contains(t)); }; return { l: i('[data-mact="wlprev"]'), n: i('.m-tt [data-mact="wlpick"]'), r: i('[data-mact="wlnext"]'), t: document.querySelector('.m-tt [data-mact="wlpick"]').textContent }; });
    if (tag !== 'iPhone 13 橫') check('（' + tag + '）自選股分組名字很長：◀ ▾ ▶ 都還看得到、按得到', tt.l && tt.n && tt.r && /很長/.test(tt.t) && /▾/.test(tt.t), tt);
    const stock = async (c) => { await x.ev((c) => mOpenStock(c, '測試', 'daily'), c); let fr = null; await x.till((c) => [...document.querySelectorAll('#mStock iframe')].some((f) => { try { const w = f.contentWindow; return f.src.includes('code=' + c) && w.eval('(currentChart.bars || []).length') > 200 && w.document.readyState === 'complete'; } catch (_){ return false; } }), c); await x.nap(900); fr = x.page.frames().find((f) => f.url().includes('mobile=1')); return fr; };
    const S = (fr) => fr.evaluate(() => { const H = (q) => { const e = document.querySelector(q); return e && e.getClientRects().length ? e.offsetHeight : 0; }, inn = document.getElementById('chartModalInner'), g = [...document.querySelectorAll('.sbm.slot-on')].filter((e) => e.getClientRects().length); return { k: H('#klineCanvas'), strip: H('#regStrip'), vol: H('#kitTowerBlock'), n: g.length, over: inn.scrollHeight - innerHeight, w: inn.offsetWidth - innerWidth, kind: g.map((e) => e.querySelector('.subp-chip').dataset.subp), bar: (document.querySelector('.subp-pg b') || {}).textContent }; });
    const fr = await stock('9911'), s0 = await S(fr); await x.shot('7_' + tag);
    check('（' + tag + '）個股頁 K 線圖沒有比畫面寬（右邊的價格、「關閉」不會被切掉）', s0.w <= 0, s0);
    if (!s0.n){ await fr.evaluate(() => document.querySelector('.subp-add.pg [data-subp-pg="1"]').click()); await x.nap(700); } const s1 = await S(fr); await x.shot('7_' + tag + '_開');
    check('（' + tag + '）打開副圖：主圖還有 ' + least + ' 高以上、比沒打開時不會矮一大截，最下面沒有被切掉', s1.n >= 1 && s1.k >= least && s1.k >= s0.k * 0.8 && s1.over <= 1, { s0, s1 });
    const hit = (await fr.evaluate(HIT, ['.sbm .subp-name', '.sbm [data-subp-x]'].concat(s1.vol > 20 ? ['#kitTowerLineBtn', '#kitTowerBlock [data-kit-panel]'] : []))).filter((v) => v[2] < 32), pg = (await fr.evaluate(HIT, ['.subp-pg [data-subp-pg="-1"]', '.subp-pg [data-subp-pg="1"]'])).filter((v) => v[2] < 27);
    check('（' + tag + '）副圖名字、✕、寶塔線、關閉手指好按（32 高以上），沒有搶到上面那條 ▲▼ 的位置', !hit.length && !pg.length, [hit, pg]);
    if (!s0.n){ await fr.evaluate(() => document.querySelector('.subp-add.pg [data-subp-pg="-1"]').click()); await x.nap(700); const s2 = await S(fr); check('（' + tag + '）▲ 收起來：說明列、量能柱都回來，跟沒打開時一樣', s2.n === 0 && s2.k === s0.k && s2.strip === s0.strip && s2.vol === s0.vol, { s0, s2 }); }
    if (tag === 'iPhone 13'){
      const ax = await fr.evaluate(() => { const P = CanvasRenderingContext2D.prototype, f = P.fillText, out = []; let c = null; P.fillText = function (t, a, b){ if (this.canvas === c && this.textAlign === 'left' && this.textBaseline === 'middle' && a > chartCvW(c) - PAD.right) out.push([t, b, parseFloat(this.font)]); return f.apply(this, arguments); }; const el = [...document.querySelectorAll('.sbm.slot-on')].find((e) => e.getClientRects().length); c = el.querySelector('canvas'); const got = []; for (const h of [28, 60]){ const o = chartCvH(c), w = el.querySelector('.subp-wrap'); c.style.height = h + 'px'; w.style.flex = '0 0 ' + h + 'px'; out.length = 0; try { window.T_b = currentChart.bars.map((b) => Object.assign({}, b)); currentChart.bars.forEach((b, i) => { b.foreignNet = (i % 2 ? 1 : -1) * 1000; }); currentChart.subpCache = null; subpDrawGen(el, 'fi'); } finally { currentChart.bars.forEach((b, i) => { if (T_b[i].foreignNet === undefined) delete b.foreignNet; else b.foreignNet = T_b[i].foreignNet; }); currentChart.subpCache = null; } const ys = out.map((v) => v[1]).sort((p, q) => p - q); got.push({ h: chartCvH(c), t: out.map((v) => v[0]), gap: Math.min(...ys.map((y, i) => (i ? y - ys[i - 1] : 99))), fs: out[0] && out[0][2] }); c.style.height = ''; w.style.flex = ''; } P.fillText = f; return got; });
      check('（iPhone 13）副圖很矮的時候刻度不寫中間的 0（不會跟上下兩個數字碰在一起），夠高才寫', ax[0].h < 32 && !ax[0].t.includes('0') && ax[0].t.length === 2 && ax[0].gap >= ax[0].fs && ax[1].t.includes('0') && ax[1].t.length === 3 && ax[1].gap >= ax[1].fs, ax);
      const e1 = await stock('0050'), a1 = await e1.evaluate(() => ({ all: subpAll(), no: subpAll().filter(subpNoData), shown: subpShown(), saved: localStorage.getItem('chartSubpMob') })); check('（iPhone 13）ETF 沒有資料的那幾種副圖不佔格（真的要放也排到最後），第一格不是空的；順序沒有記起來', a1.all.length === 8 && a1.no.join() === a1.all.slice(8 - a1.no.length).join() && !a1.no.includes(a1.shown[0]) && a1.saved === null, a1);
      await e1.evaluate(() => localStorage.setItem('chartSubpMob', 'bm,fi,tr,+8')); await x.ev(() => mOpenStock('9912', '測試', 'daily')); await x.nap(300); await x.page.reload({ waitUntil: 'domcontentloaded' }); await x.page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' }); const e2 = await stock('0050'), a2 = await e2.evaluate(() => subpAll().join()); check('（iPhone 13）副圖自己排過的：ETF 也照自己排的', a2 === 'bm,fi,tr', a2);
    }
    check('（' + tag + '）個股頁沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  }
  // 別的版本、iPad 的個股頁：上面那些改法不可以動到它們
  const OWN = (fr) => fr.evaluate(() => { const B = [...document.querySelectorAll('.macd-toggle:not(#kitTowerLineBtn)')].filter((e) => e.getClientRects().length), at = (x, y) => { const t = document.elementFromPoint(x, y); return t && t.closest('button'); };
    return { n: B.length, strip: document.getElementById('regStrip').offsetHeight, wrong: B.filter((b, i) => { const r = b.getBoundingClientRect(), nx = B[i + 1] && B[i + 1].getBoundingClientRect(), y = Math.min(r.top + r.height / 2, nx && nx.top > r.top ? nx.top - 2 : 1e4); return at(r.left + r.width / 2, y) !== b; }).length,   // 自己那顆的中間（很擠時是沒被下一顆壓到的地方）按到的是不是自己
      far: B.filter((b) => { const r = b.getBoundingClientRect(), y = r.top + r.height / 2; return at(r.left - 20, y) === b || at(innerWidth * 0.45, y) === b || at(innerWidth * 0.45, r.bottom + 6) === b; }).length }; });   // 圖上面、離那顆很遠的地方不可以按到它
  for (const [tag, dev] of [['iPhone 13', IPHONE], ['iPad 直', IPAD]]){
    for (const [code, ver, name] of [['9911', 'wen', '蔡老師版'], ['9912', 'v1', 'K線第一版'], ['9913', 'boll', '布林版']]){
      if (tag === 'iPhone 13' && ver === 'boll') continue;
      const x = await open(browser, dev, '1x1'); await x.ev(([c, v]) => { closeXqBoard(); localStorage.setItem('mKver', v); mOpenStock(c, '測試', 'daily'); }, [code, ver]);
      let fr = null; for (let i = 0; i < 60 && !fr; i++){ await x.nap(200); for (const f of x.page.frames()) if (f.url().includes('mobile=1') && await f.evaluate(([c, v]) => currentChart.code === c && (currentChart.bars || []).length > 200 && kitVerKey() === v && document.readyState === 'complete', [code, ver]).catch(() => false)) fr = f; }
      await x.nap(900); const o0 = await OWN(fr); await x.shot('8_' + tag + '_' + ver);
      if (ver !== 'boll') check('（' + tag + ' ' + name + '）每一格的「關閉」只管自己：按到的是自己那顆、點在圖上不會把副圖關掉', o0.n >= 3 && !o0.wrong && !o0.far, o0);
      if (tag === 'iPhone 13' && ver !== 'boll'){ await fr.evaluate(() => { const b = document.querySelector('.subp-add.pg [data-subp-pg="1"]'); if (b && /打開/.test(b.textContent)) b.click(); }); await x.nap(700); const o1 = await OWN(fr), sb = await fr.evaluate(() => subpShown().length); check('（iPhone 13 ' + name + '）打開自己選的副圖：這一版本來就有的那幾格、說明列都還在', sb >= 1 && o1.n === o0.n && o1.strip > 0 && !o1.wrong && !o1.far, { o0, o1, sb }); }
      if (tag !== 'iPhone 13' && ver === 'boll'){ const c = await fr.evaluate(() => { const e = document.getElementById('regStrip'), r = e.getBoundingClientRect(), k = [...e.querySelectorAll('.rg-play,.mtf-sum,.rg-c')].filter((v) => v.getClientRects().length); return { h: Math.round(r.height), n: k.length, out: k.filter((v) => v.getBoundingClientRect().right > r.right + 1).map((v) => v.textContent) }; }); check('（iPad 直）個股頁的說明列夠高就整段看得到，不用滑（只有看盤版面的小格子、手機橫拿才收成一行）', c.n >= 3 && !c.out.length, c); }
      check('（' + tag + ' ' + name + '）沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    }
  }
}
(async () => {
  html = await renderHome(); await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port;
  const browser = await (process.env.ENGINE === 'webkit' ? webkit : chromium).launch();
  try { await Promise.all([phone, others, unchanged, touch].filter((f) => !process.env.PART || process.env.PART.split(',').includes(f.name)).map((f) => f(browser).catch((e) => check(f.name + ' 跑到一半停住', false, String(e.stack || e).slice(0, 600))))); }
  finally { await browser.close(); server.close(); }
  const bad = results.filter((r) => !r).length; console.log('\n' + (results.length - bad) + '/' + results.length + ' 通過'); process.exit(bad ? 1 : 0);
})();
