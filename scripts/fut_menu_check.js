// 股名、代號按右鍵列出相關的期貨（2027-01-01 使用者：「在股票名稱或代號上按滑鼠右鍵，秀出它相關的股票期貨、小型股票期貨，都是近月的；點下去就開，還可以加到自選股」）
// 檢查：列得對不對（含期貨反過來列現股、沒有發行的、近月是幾月）、報價、點了開在同一格、＋自選股（加、已加入、拿掉）；
//   看盤版面（格子標題、自選股那一列、圖上面、走勢圖）、選股頁（標題、名單、圖裡面）、多檔走勢、一般文字、「有股期」標籤、手機長按選單。
// 所有 /api/** 都是假的。跑法：node build/assemble.js && node scripts/fut_menu_check.js   （PART=a,b,c,d,e 只跑幾段；SHOTS=/資料夾 存畫面）
'use strict';
require('./lib/net_guard');
const fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const U = 'https://tw-groups.judystock.workers.dev/', SHOTS = process.env.SHOTS || '', PART = (process.env.PART || 'a,b,c,d,e').split(','), results = [];
const check = (name, ok, d) => { results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || d === undefined ? '' : '\n        → ' + JSON.stringify(d).slice(0, 900))); };
const Q = (price, pct, night) => ({ symbol: 'X', day: night ? null : { price, pct, session: 'day' }, night: night ? { price, pct, session: 'night' } : null }), QUOTES = { CDF: Q(2136, -0.79, true), QFF: Q(2137, 0.5), TXF: Q(41000, 1.2), TMF: Q(41010, 1.25) };
let html = '', asked = [];
async function open(browser, url, o){
  o = o || {}; const ctx = await browser.newContext(Object.assign({ timezoneId: 'Asia/Taipei', locale: 'zh-TW', viewport: { width: o.w || 1600, height: o.h || 950 } }, o.device || {})), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 400)));
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url()); if (u.origin + '/' !== U) return r.abort();
    if (u.pathname === '/' || u.pathname === '/pick') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    if (u.pathname === '/api/sf-quotes'){ const ids = u.searchParams.get('ids'); asked.push(ids); const q = {}; ids.split(',').forEach((v) => { const c = v.split(':')[0]; if (QUOTES[c]) q[c] = QUOTES[c]; }); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ status: 'ok', quotes: q }) }); }
    return r.fulfill({ contentType: 'application/json', body: '{}' });
  });
  await ctx.addInitScript(() => { if (window === window.top) try { localStorage.setItem('launchAlertOff', '1'); } catch (_){} });
  await page.clock.setFixedTime(new Date(o.at || '2027-01-04T14:30:00+08:00'));
  await page.goto(U + (url || ''), { waitUntil: 'domcontentloaded' }); await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  const nap = (n) => page.waitForTimeout(n), till = async (f, a, n) => { for (let i = 0; i < (n || 80); i++){ if (await page.evaluate(f, a).catch(() => false)) return true; await nap(60); } return false; };
  const menuOf = (fr) => fr.evaluate(() => { const m = document.getElementById('xqCtxMenu'); if (!m || m.hidden) return null; const r = m.getBoundingClientRect(); return { h: (m.querySelector('.sf-h') || {}).textContent || '', rows: [...m.querySelectorAll('[data-i]')].map((b) => b.textContent.trim()), q: [...m.querySelectorAll('[data-sfq]')].map((b) => b.textContent), side: [...m.querySelectorAll('[data-is]')].map((b) => b.textContent), first: m.querySelector('button') ? m.querySelector('button').textContent : '', in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
  const pick = (fr, text, side) => fr.evaluate(([t, s]) => { const b = [...document.querySelectorAll('#xqCtxMenu [data-i]')].find((x) => x.textContent.includes(t)); if (!b) return false; (s ? b.parentElement.querySelector('[data-is]') : b).click(); return true; }, [text, side]);
  return { ctx, page, errors, nap, till, ev: (f, a) => page.evaluate(f, a), menu: () => menuOf(page.mainFrame()), menuOf, pick: (t, s) => pick(page.mainFrame(), t, s), pickIn: pick, esc: () => page.keyboard.press('Escape'), shot: async (n) => { if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, n + '.png') }); } } };
}
const rc = (x, sel, pos) => x.page.click(sel, { button: 'right', position: pos });
(async () => {
  html = await renderHome(); const browser = await chromium.launch();
  const sect = async (k, fn) => { if (!PART.includes(k)) return; try { await fn(); } catch (e){ check(k + ' 這一段跑得完', false, String(e.stack || e).slice(0, 700)); } };

  await sect('a', async () => {   // 規則＋看盤版面
    const x = await open(browser);
    const rel = await x.ev(() => ['2330', 'IDX_CDF', 'IDX_QFF', '9999', '0050', 'IDX_TAIEX', 'IDX_TXF', 'IDX_DJI', 'IDX_US0NVDA'].map((c) => { const r = sfRelOf(c); return r && r.map((v) => v[0] + ' ' + v[1]).join('|'); }));
    check('2330：股票期貨、小型股票期貨兩個近月', /^IDX_CDF 台積電期近月\|IDX_QFF 小型台積電期近月$/.test(rel[0]), rel);
    check('在期貨上按：列現股和另一種期貨', rel[1] === '2330 台積電|IDX_QFF 小型台積電期近月' && rel[2] === '2330 台積電|IDX_CDF 台積電期近月', rel);
    check('沒有發行的＝空的；加權列台指期、微台；國際指數、美股不列', rel[3] === '' && /IDX_TXF/.test(rel[5]) && /IDX_TMF/.test(rel[5]) && /IDX_TAIEX/.test(rel[6]) && rel[7] === null && rel[8] === null, rel);
    const mon = []; for (const t of ['2027-01-01T10:00:00+08:00', '2027-01-20T13:40:00+08:00', '2027-01-20T13:46:00+08:00', '2027-12-16T09:00:00+08:00']){ await x.page.clock.setFixedTime(new Date(t)); mon.push(await x.ev(() => sfNearMon())); } await x.page.clock.setFixedTime(new Date('2027-01-04T14:30:00+08:00'));
    check('近月：第三個星期三收盤以前是當月，之後換下個月（12 月換成 1 月）', mon.join() === '1,1,2,1', mon);
    await x.ev(async () => { wl.data = { groups: [{ id: 'g1', name: '我的自選', items: [{ code: '2330', name: '台積電' }, { code: '9101', name: '測試甲' }] }], settings: { sfMig: 99 } }; wl.loaded = true; openXqBoard(); }); await x.till(() => !!document.querySelector('#xqbGrid .xqb-pane .xqb-ph')); await x.ev(() => { xqbSetPane(0, '2330', '台積電'); }); await x.nap(500);
    // 格子標題（使用者框的地方）
    await rc(x, '#xqbGrid [data-xqb-label="0"]'); await x.till(() => /\d/.test((document.querySelector('#xqCtxMenu [data-sfq]') || {}).textContent || '')); let m = await x.menu(); await x.shot('a_head');
    check('格子標題按右鍵：上面寫哪一檔，兩列期貨，原本的「複製、貼上」還在', /^2330 台積電　相關的期貨$/.test(m.h) && /台積電期近月近月是 1 月・一口 2,000 股/.test(m.rows[0]) && /小型台積電期近月近月是 1 月・一口 100 股/.test(m.rows[1]) && m.rows.some((t) => /複製/.test(t)) && m.in, m);
    check('每一列有現在的價格和漲跌幅', m.q[0] === '2,136 -0.79%' && m.q[1] === '2,137 +0.50%' && asked.length === 1 && asked[0] === 'CDF:4,QFF:8', [m.q, asked]);
    await x.pick('小型台積電期近月'); await x.nap(300); check('點下去：同一格換成小型台積電期近月', await x.ev(() => xqb.panes[0].code) === 'IDX_QFF', await x.ev(() => xqb.panes[0]));
    await rc(x, '#xqbGrid [data-xqb-label="0"]'); m = await x.menu(); check('期貨那一格再按右鍵：可以回現股', /小型台積電期近月　相關的期貨/.test(m.h) && /^(.*\D)?台積電現股$/.test(m.rows[0]) && asked.length === 1, [m, asked]); await x.pick('現股'); await x.nap(300); check('點現股：換回 2330', await x.ev(() => xqb.panes[0].code) === '2330');
    // 加自選股
    await rc(x, '#xqbGrid [data-xqb-label="0"]'); await x.pick('小型台積電期近月', true); await x.nap(250); let p = await x.ev(() => { const e = document.getElementById('wlPick'); return e && { t: e.querySelector('.wl-pick-h').textContent, vis: e.getBoundingClientRect().top >= 0 && e.getBoundingClientRect().bottom <= innerHeight }; }); await x.shot('a_pick');
    check('按「＋ 自選股」：問加到哪一組', p && p.t === '加入自選股：小型台積電期近月' && p.vis, p); await x.page.click('#wlPick [data-wlpick="g1"]'); await x.nap(250);
    check('選了就加進去（名稱也記著）', await x.ev(() => wlHas('IDX_QFF') && wl.data.groups[0].items.find((i) => i.code === 'IDX_QFF').name) === '小型台積電期近月', await x.ev(() => wl.data.groups[0].items));
    await rc(x, '#xqbGrid [data-xqb-label="0"]'); m = await x.menu(); check('再按一次右鍵：小型那一列寫「已在自選股」', m.side.join() === '＋ 自選股,★ 已在自選股', m.side); await x.pick('小型台積電期近月', true); await x.nap(200); check('點「已在自選股」＝拿掉', !(await x.ev(() => wlHas('IDX_QFF'))));
    // 自選股那一列
    await x.ev(async () => { xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; await xqbRenderQuote(); }); await x.nap(200);
    await rc(x, '#xqbQuote .xqb-row[data-xqb-code="2330"]', { x: 40, y: 8 }); m = await x.menu(); await x.shot('a_wl'); check('自選股那一列：期貨在上面，置頂、移除還在', /台積電期近月/.test(m.rows[0]) && m.rows.some((t) => /置頂/.test(t)) && m.rows.some((t) => /移除/.test(t)) && m.in, m); await x.esc();
    await rc(x, '#xqbQuote .xqb-row[data-xqb-code="9101"]', { x: 40, y: 8 }); m = await x.menu(); check('沒有發行股票期貨的：照實寫，下面還是原本的選單', /^9101( 測試甲)?：沒有發行股票期貨$/.test(m.h) && /置頂/.test(m.rows[0]), m); await x.esc();
    check('看盤版面：沒有程式錯誤', !x.errors.length, x.errors);
    // 圖裡面（格子是另一個頁面）
    const fr = async () => { for (let i = 0; i < 80; i++){ const h = await x.page.$('#xqbGrid .xqb-pane iframe'), f = h && await h.contentFrame(); if (f && await f.evaluate(() => typeof currentChart !== 'undefined' && currentChart.code === '2330').catch(() => 0)) return f; await x.nap(80); } return null; }, f = await fr();
    await f.evaluate(() => document.getElementById('chartModalInner').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 160 }))); await x.nap(200); m = await x.menuOf(f);
    check('在圖上按右鍵：營收卡還是第一個，接著是期貨', /營收/.test(m.first) && m.rows.some((t) => /^.*台積電期近月/.test(t)) && m.rows.some((t) => /複製/.test(t)), m); await x.pickIn(f, '小型台積電期近月', true); await x.nap(250); p = await x.ev(() => { const e = document.getElementById('wlPick'), b = e && e.getBoundingClientRect(); return e && [e.querySelector('.wl-pick-h').textContent, b.left >= 0 && b.bottom <= innerHeight]; }); check('圖裡面按「＋ 自選股」：外面那一頁跳出分組', p && /小型台積電期近月/.test(p[0]) && p[1], p); await x.esc(); await x.nap(100); check('按 Esc：只關分組選單，看盤版面還在', await x.ev(() => !document.getElementById('wlPick') && document.body.classList.contains('xqb-open')));
    await f.evaluate(() => document.getElementById('chartModalInner').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 160 }))); await x.nap(150); await x.pickIn(f, '台積電期近月'); await x.nap(300); check('圖裡面點期貨：這一格換過去', await x.ev(() => xqb.panes[0].code) === 'IDX_CDF', await x.ev(() => xqb.panes[0].code));
    check('看盤版面的圖：沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  });

  await sect('b', async () => {   // 首頁、一般文字、標籤
    const x = await open(browser); await x.ev(() => { const d = document.createElement('div'); d.id = 'zz'; d.style.cssText = 'position:fixed;left:200px;top:200px;z-index:99999;background:#fff;color:#000;padding:10px;width:360px'; d.innerHTML = '<div id="z1">2330 台積電</div><div id="z2"><b>台積電</b><i>2330.0</i></div><div id="z3">收盤 2330.5 漲 1.2%</div><div id="z4"><span data-code="2603">長榮</span></div><input id="z5" value="2330 台積電"><div id="z6">這是一段很長很長的說明文字，裡面提到 2330 台積電，不應該跳出選單，因為它是一整段話而不是股名</div><div id="z7">台積電(2330)</div><div id="z8">2331 測試</div>'; document.body.appendChild(d); });
    const r = {}; for (const k of ['z1', 'z2 b', 'z3', 'z4 span', 'z5', 'z6', 'z7', 'z8']){ await rc(x, '#' + k); await x.nap(60); const m = await x.menu(); r[k] = m && m.h; await x.esc(); }
    check('股名、代號上按右鍵都會列出來（有代號的、只有股名的、括號的）', /^2330/.test(r.z1) && /^2330/.test(r['z2 b']) && /^2603/.test(r['z4 span']) && /^2330/.test(r.z7), r);
    check('價錢、輸入框、整段文字、對不到股名的數字：不搶瀏覽器的右鍵', [r.z3, r.z5, r.z6, r.z8].every((v) => v === null), r);
    await x.ev(() => { const s = getSelection(), q = document.createRange(); q.selectNodeContents(document.getElementById('z1')); s.removeAllRanges(); s.addRange(q); }); await rc(x, '#z1'); check('先選了字（要複製）：留給瀏覽器', (await x.menu()) === null); await x.ev(() => getSelection().removeAllRanges());
    await x.page.mouse.click(260, 212, { button: 'right' }); await x.pick('小型台積電期近月'); await x.nap(600); check('首頁點下去：開它的圖', await x.ev(() => (document.body.classList.contains('xqb-open') ? xqb.panes[xqb.active].code : currentChart.code)) === 'IDX_QFF', await x.ev(() => [document.body.className, currentChart.code]));
    const pl = await x.ev(() => { window.stkFlagsOf0 = stkFlagsOf; stkFlagsOf = () => ({ hasStockFutures: true, hasMiniStockFutures: true }); const h = chartFlagsPills('2330'); stkFlagsOf = window.stkFlagsOf0; const d = document.getElementById('zz'); d.innerHTML = h.join(''); return [...d.querySelectorAll('[data-sfpill]')].map((b) => b.textContent); });
    await x.ev(() => { if (document.body.classList.contains('xqb-open')) document.getElementById('zz').style.zIndex = 2147483000; }); await x.ev(() => document.querySelector('#zz [data-sfpill]').click()); await x.nap(100); const m = await x.menu(); check('「有股期」「有小型股期」標籤點一下也會列出來', pl.join() === '有股期,有小型股期' && m && /^2330/.test(m.h) && m.rows.length === 2, [pl, m]);
    check('首頁：沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  });

  await sect('c', async () => {   // 選股頁、多檔走勢
    const x = await open(browser, 'pick'); await x.till(() => typeof SPK !== 'undefined' && SPK.on && !!document.getElementById('spkQ')); await x.ev(() => spkFindGo('2330', '台積電')); await x.till(() => SPK.code === '2330' && /台積電/.test(document.getElementById('spkPage').textContent)); await x.nap(300);
    const hd = await x.ev(() => { const w = document.createTreeWalker(document.getElementById('spkPage'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())){ const e = n.parentElement; if (/^\s*2330\s*$|^2330 台積電|^\s*台積電\s*$/.test(n.nodeValue) && e.offsetWidth && !e.closest('input,iframe')){ e.id = e.id || 'zzhd'; return e.id; } } return ''; });
    check('選股頁上面有那一檔的名字', !!hd, hd); await rc(x, '#' + hd); await x.nap(100); let m = await x.menu(); await x.shot('c_pick'); check('選股頁標題按右鍵：列出期貨', m && /^2330/.test(m.h) && m.side.length === 2 && m.in, m); await x.pick('小型台積電期近月'); await x.nap(400); check('點下去：選股頁換成那個期貨', await x.ev(() => SPK.code) === 'IDX_QFF', await x.ev(() => SPK.code));
    await x.ev(() => spkFindGo('2330', '台積電')); await x.nap(500); const f = await (async () => { for (let i = 0; i < 90; i++){ const h = await x.page.$('#spkFrame'), q = h && await h.contentFrame(); if (q && await q.evaluate(() => typeof currentChart !== 'undefined' && currentChart.code === '2330').catch(() => 0)) return q; await x.nap(80); } return null; })();
    await f.evaluate(() => document.getElementById('chartModalInner').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 160 }))); await x.nap(150); m = await x.menuOf(f); check('選股頁的圖上按右鍵：也列出期貨', m && /^2330/.test(m.h), m); await x.pickIn(f, '台積電期近月'); await x.nap(400); check('點下去：選股頁跟著換', await x.ev(() => SPK.code) === 'IDX_CDF', await x.ev(() => SPK.code));
    await x.ev(() => { localStorage.setItem('tvMulti', JSON.stringify({ n: 2, codes: [{ c: '2330', n: '台積電' }, { c: '2603', n: '長榮' }], rec: [], sel: 0 })); tvmOpen('pick'); }); await x.nap(700); await rc(x, '.tvm-p[data-tvm-i="1"] .nm'); await x.nap(100); m = await x.menu(); await x.shot('c_multi'); check('多檔走勢的格子標題按右鍵：列出那一格的期貨', m && /^2603/.test(m.h) && m.rows.length >= 1, m);
    await x.pick('長榮期近月'); await x.nap(300); const cs = await x.ev(() => TVM.codes.map((p) => p.c)); check('點下去：只換那一格', cs[0] === '2330' && /^IDX_[A-Z]{2}F$/.test(cs[1]), cs); check('選股頁：沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  });

  await sect('e', async () => {   // 2027-01-02：首頁其他視窗按 Esc 也要關得掉（原本都沒反應）；看盤版面那一格打中文給提示
    const x = await open(browser), vis = () => x.ev(() => [...document.querySelectorAll('body > [id$="Modal"]:not([hidden]),#xqBoard:not([hidden])')].map((e) => e.id).filter((i) => i !== 'remindModal').join()), press = async () => { await x.esc(); await x.nap(80); return vis(); };
    const show = (...ids) => x.ev((ids) => { const r = document.getElementById('remindModal'); if (r) r.hidden = true; if (document.activeElement) document.activeElement.blur(); ids.forEach((i) => { document.getElementById(i).hidden = false; }); }, ids);
    const all = await x.ev(() => [...document.querySelectorAll('body > .chips-modal')].map((e) => e.id).filter((i) => i !== 'remindModal')), left = []; for (const id of all){ await show(id); const v = await press(); if (v) left.push(id); await x.ev(() => document.querySelectorAll('body > .chips-modal').forEach((e) => { e.hidden = true; })); }
    check('首頁每一種視窗按一下 Esc 都關得掉', all.length > 20 && !left.length, { n: all.length, left });
    await show('icpModal', 'hwModal'); const two = [await press(), await press()]; check('疊兩個：一次只關最上面那一個', two[0].split(',').length === 1 && !!two[0] && two[1] === '', two);
    await show(); await x.ev(() => document.getElementById('botBtn').click()); await x.page.focus('#botQ'); await x.page.keyboard.type('23'); const t1 = await press(), q = await x.ev(() => document.getElementById('botQ').value); await x.ev(() => { document.getElementById('botQ').value = ''; }); const t2 = await press(); check('搜尋格裡有打字：不關、字還在；空的照樣關', t1 === 'botModal' && q === '23' && t2 === '', [t1, q, t2]);
    await x.ev(() => openXqBoard()); await show('hwModal'); const b1 = await press(), b2 = await press(); check('看盤版面蓋在上面：先關看盤版面（照舊），後面的視窗再按一下才關', b1 === 'hwModal' && b2 === '', [b1, b2]);
    await x.ev(() => { const e = document.createElement('div'); e.id = 'zzSig'; e.className = 'pk-alert'; e.style.cssText = 'position:fixed;left:20px;top:20px;width:300px;height:80px;display:block !important'; e.innerHTML = '<div class="pk-alert-head">測試</div>'; document.body.appendChild(e); makeAlertDraggable(e, '.pk-alert-head', 'zzSigPos'); makeAlertWindow(e, 'zzSigPos'); }); await show('hwModal'); await press(); await x.esc(); await x.nap(60); check('跳出來的訊號視窗：按 Esc 不會關', await x.ev(() => { const e = document.getElementById('zzSig'), on = !!e && !e.hidden; if (e) e.remove(); return on; }));
    await x.ev(() => openXqBoard()); await x.till(() => !!document.querySelector('#xqbGrid [data-xqb-input]')); const say = async (v) => { await x.ev((v) => { window.zzT = []; const f = window.zzF || (window.zzF = showToast); window.showToast = (m) => { window.zzT.push(m); return f(m); }; const i = document.querySelector('#xqbGrid [data-xqb-input]'); i.value = v; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, v); await x.nap(60); return x.ev(() => [window.zzT.join('|'), document.querySelector('#xqbGrid [data-xqb-input]').value, xqb.panes[0].code]); };
    const c0 = await x.ev(() => xqb.panes[0].code), s1 = await say('台積電'), s2 = await say('2603'); check('看盤版面那一格：貼中文股名寫一句要打代號（格子不動）；打代號照舊換、沒有多一句', /代號/.test(s1[0]) && s1[2] === c0 && s2[0].indexOf('這一格只收代號') < 0 && s2[2] === '2603', [c0, s1, s2]);
    check('Esc：沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
  });

  await sect('d', async () => {   // 手機
    const x = await open(browser, '', { device: Object.assign({}, devices['iPhone 13'], { defaultBrowserType: undefined }) }); await x.till(() => typeof mShell !== 'undefined' && mShell.built);
    await x.ev(() => { wl.data = { groups: [{ id: 'g1', name: '我的自選', items: [{ code: '2330', name: '台積電' }, { code: '9101', name: '測試甲' }] }], settings: { sfMig: 99 } }; wl.loaded = true; mWlRowMenu('2330', '台積電'); }); let t = await x.ev(() => [...document.querySelectorAll('#mSheet button')].map((b) => b.textContent)); await x.shot('d_sheet');
    check('手機自選股長按：可以看期貨、加期貨', ['📈 看 台積電期近月', '＋ 把 台積電期近月 加進自選股', '📈 看 小型台積電期近月'].every((v) => t.includes(v)), t);
    await x.ev(() => [...document.querySelectorAll('#mSheet button')].find((b) => /把 小型/.test(b.textContent)).click()); await x.nap(150); check('加進去了', await x.ev(() => wlHas('IDX_QFF')));
    await x.ev(() => mWlRowMenu('9101', '測試甲')); t = await x.ev(() => [...document.querySelectorAll('#mSheet button')].map((b) => b.textContent)); check('沒有股期的：選單跟原本一樣', !t.some((v) => /近月/.test(v)) && t.length >= 3, t); await x.ev(() => mSheetClose());
    await x.ev(() => sfMenu(300, 700, '2330', '台積電', null)); await x.nap(100); const m = await x.menu(), h = await x.ev(() => Math.min(...[...document.querySelectorAll('#xqCtxMenu button')].map((b) => b.offsetHeight))); await x.shot('d_menu'); check('手機上列出來的選單沒有跑出畫面，手指按得到', m && m.in && h >= 32, [m, h]);
    { await x.page.setViewportSize({ width: 320, height: 568 }); await x.nap(400); await x.ev(() => sfMenu(300, 250, '2330', '台積電', null)); await x.nap(200);   // 先等轉寬度的事件過去（選單遇到 resize 會自己收掉）。320 寬的手機：價格排到名字下面，不可以疊在名字上（2027-01-02）
      const ov = await x.ev(() => [...document.querySelectorAll('#xqCtxMenu [data-sfq]')].map((q) => { const w = document.createTreeWalker(q.closest('button'), 4), g = document.createRange(); let n, r = null; while ((n = w.nextNode())) if (/期近月/.test(n.data)){ g.selectNodeContents(n); r = g.getBoundingClientRect(); break; } const p = q.getBoundingClientRect(); return { t: q.textContent, w: Math.round(p.width), hit: !!r && p.width > 0 && r.right > p.left + 1 && r.left < p.right - 1 && r.bottom > p.top + 2 && r.top < p.bottom - 2, out: document.getElementById('xqCtxMenu').getBoundingClientRect().right > innerWidth }; })); await x.shot('d_320');
      check('320 寬的手機：期貨選單的價格沒有疊在名字上，選單沒有跑出畫面', ov.length === 2 && ov.every((v) => v.w > 20 && !v.hit && !v.out), ov); await x.page.setViewportSize({ width: 390, height: 664 }); await x.nap(400); await x.ev(() => sfMenu(300, 700, '2330', '台積電', null)); await x.nap(150); }
    await x.pick('台積電期近月'); await x.nap(400); check('點下去：開那個期貨的頁面', await x.ev(() => (mShell.stock || {}).code) === 'IDX_CDF', await x.ev(() => mShell.stock)); 
    check('期貨的頁面那顆寫「現股」', await x.ev(() => { const b = document.getElementById('msFut'); return !b.hidden && /^現股/.test(b.textContent); }));
    const bt = async (c, n) => { await x.ev(([c, n]) => mOpenStock(c, n), [c, n]); await x.nap(500); return x.ev(() => { mStockPaintQuote(); const b = document.getElementById('msFut'), r = b.getBoundingClientRect(); return { on: r.width > 0, t: b.textContent, sf: b.dataset.sfpill, x: r.left + r.width / 2, y: r.top + r.height / 2, h: Math.round(r.height), in: r.right <= innerWidth && r.left > document.getElementById('msChg').getBoundingClientRect().left }; }); };
    const b1 = await bt('2330', '台積電'); check('手機個股頁：報價右邊有「期貨 ▾」', b1.on && b1.t === '期貨 ▾' && b1.sf === '2330' && b1.in && b1.h >= 24, b1); await x.page.touchscreen.tap(b1.x, b1.y); await x.nap(300); const m2 = await x.menu(); await x.shot('d_btn'); check('手指點一下：列出兩種期貨', m2 && /^2330/.test(m2.h) && m2.rows.length === 2 && m2.in, m2); await x.ev(() => { document.getElementById('xqCtxMenu').hidden = true; });
    const b2 = await bt('9101', '測試甲'); check('沒有股期的：不放那一顆', !b2.on, b2);
    const nv = await x.ev(async () => { mOpenStock('2330', '台積電'); mShell.stock.book = { status: 'ok', price: 21355, prevClose: 20950, volume: 1234567, bids: [], asks: [] }; mStockPaintQuote(); const q = document.querySelector('#mStock .ms-q1'), px = document.getElementById('msPx'), one = q.offsetHeight < px.offsetHeight * 1.5; return { one, nov: q.classList.contains('nov'), grid: /1,234,567|123/.test(document.getElementById('msGrid').textContent) }; });
    check('數字很長：報價還是一行（旁邊的「量」先收起來，下面的總量看得到）', nv.one && nv.nov && nv.grid, nv);
    check('手機：沒有程式錯誤', !x.errors.length, x.errors); await x.ctx.close();
    const d2 = Object.assign({}, devices['iPad Pro 11 landscape'], { defaultBrowserType: undefined }), y = await open(browser, 'pick', { device: d2 }); await y.till(() => typeof SPK !== 'undefined' && SPK.on && !!document.getElementById('spkPage')); await y.ev(() => spkFindGo('2330', '台積電')); await y.nap(700);
    const b3 = await y.ev(() => { const b = [...document.querySelectorAll('#spkPage .sf-pb')].find((e) => e.offsetWidth); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: Math.round(r.height), t: b.textContent, top: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b }; });
    check('iPad 選股頁：股名旁邊有「期貨 ▾」', b3 && b3.t === '期貨 ▾' && b3.top && b3.h >= 24, b3); if (b3){ await y.page.touchscreen.tap(b3.x, b3.y); await y.nap(300); const m3 = await y.menu(); await y.shot('d_ipad'); check('iPad 點一下：列出來', m3 && /^2330/.test(m3.h) && m3.in, m3); await y.pick('台積電期近月'); await y.nap(400); check('iPad 點下去：選股頁的圖換過去', await y.ev(() => SPK.code) === 'IDX_CDF', await y.ev(() => SPK.code)); }
    check('iPad：沒有程式錯誤', !y.errors.length, y.errors); await y.ctx.close();
  });
  await browser.close(); const bad = results.filter((v) => !v).length; console.log('\n' + (bad ? '✗ ' + bad + ' 項沒過（共 ' : '✓ 全部通過（') + results.length + ' 項）'); process.exit(bad ? 1 : 0);
})();
