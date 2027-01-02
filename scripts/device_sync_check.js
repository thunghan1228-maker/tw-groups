// 自動同步的本機檢查（2026-12-27）。
// 使用者（語音）：「自選股、選股頁的我的條件，兩台電腦、iPad、iPhone 都要自動同步，不要再弄什麼同步碼；哪一台最後改就照那一台；
// 網站連結給別人的話，他存他自己的，不要混在一起。」
// 做法：wl.data.conds 放「我的條件」，跟自選股同一份；有清單的那台要 6 個數字（/api/watchlist/pair），新的那台打了（/join）就連上，之後 wlPoll 每 30 秒對一次。
// 檢查：舊的「我的條件」搬進來、6 個數字連線（電腦→電腦、手機、iPad）、合併不丟、改／刪會到別台、最後改的為準、沒送出去就關掉、連線中換碼、
// 後端還是舊版（不認得 conds）時不會弄丟、別人那台完全不受影響、沒連的不會打雲端、沒變不重畫、手機「我的條件」列得出股票、可以新增、改、刪。
// 假雲端照 HanStock watchlist_store.py（版本號、409、have→same、6 個數字）；股票代號 9101～ 是編的。跑法：node build/assemble.js && node scripts/device_sync_check.js
'use strict';
require('./lib/net_guard');
const { chromium, devices } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');
const U = 'https://tw-groups.judystock.workers.dev/';
const T0 = new Date('2026-12-17T10:30:00Z');   // 固定時鐘（18:30 台北、盤後）
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}
const clone = (o) => JSON.parse(JSON.stringify(o));
function sanitize(d, old){   // 後端 watchlist_store.sanitize 跟這裡有關的部分；old＝還沒有 conds 的舊後端
  const F = ['name', 'note', 'above', 'below', 'cost', 'lots', 'ma'];   // 個股的欄位：有填的才留
  const out = { groups: (d.groups || []).slice(0, 60).map((g, i) => ({ id: String(g.id || 'g' + (i + 1)), name: String(g.name || '自選').slice(0, 20), items: (g.items || []).filter((x, k, a) => x && /^([0-9A-Z]{4,6}|IDX_[0-9A-Z]{2,12})$/.test(x.code) && a.findIndex((y) => y.code === x.code) === k).slice(0, 400).map((x) => Object.assign({ code: x.code, addedAt: x.addedAt || '' }, Object.fromEntries(F.filter((k) => x[k]).map((k) => [k, x[k]])))) })), settings: {} };
  Object.entries(d.settings || {}).slice(0, 80).forEach(([k, v]) => { if (['string', 'number', 'boolean'].includes(typeof v)) out.settings[k] = typeof v === 'string' ? v.slice(0, 50) : v; else if (!old && Array.isArray(v)) out.settings[k] = [...new Set(v.map(String))].slice(0, 2000); });
  if (!old && Array.isArray(d.conds)) out.conds = d.conds.filter((x) => x && x.n && Array.isArray(x.c) && x.c.length).slice(0, 60).map((x) => Object.assign({ n: x.n, side: x.side === 's' ? 's' : 'b', c: [...new Set(x.c.map((s) => String(s).trim().slice(0, 40)).filter(Boolean))].slice(0, 8) }, x.at ? { at: x.at } : {}));
  return out;
}
function cloud(){
  const C = { rows: {}, codes: {}, log: [], old: false, down: false, slow: 0, next: 100000, busy: false, lost: 0 };   // lost＝存進去了、但回覆沒送到（幾次）
  C.handle = async (route) => {
    const path = new URL(route.request().url()).pathname.split('/').pop(), b = JSON.parse(route.request().postData() || '{}');
    const json = (o, status) => route.fulfill({ status: status || 200, contentType: 'application/json', body: JSON.stringify(o) });
    C.log.push({ path, key: b.key, have: b.have });
    if (C.down) return route.abort();
    if (C.slow) await new Promise((r) => setTimeout(r, C.slow));
    if (path === 'pair'){ if (C.old) return json({ detail: 'Not Found' }, 404); const code = String(++C.next); Object.keys(C.codes).forEach((k) => { if (C.codes[k] === b.key) delete C.codes[k]; }); C.codes[code] = b.key; return json({ status: 'ok', code, seconds: 600 }); }
    if (path === 'join'){ if (C.busy) return json({ status: 'error', error: '打錯的人太多，先停 10 分鐘，等一下再試' }, 429); return C.codes[b.code] ? json({ status: 'ok', key: C.codes[b.code] }) : json({ status: 'error', error: '沒有這組數字：可能打錯，或超過 10 分鐘了，請在原本那台重新拿一組' }, 400); }
    const r = C.rows[b.key];
    if (path === 'load'){ if (!C.old && r && b.have === r.v) return json({ status: 'ok', same: true, version: r.v }); return json({ status: 'ok', data: r ? r.d : { groups: [], settings: {} }, version: r ? r.v : 0 }); }
    if (Number(b.baseVersion) !== (r ? r.v : 0)) return json({ status: 'conflict', data: r ? r.d : { groups: [], settings: {} }, version: r ? r.v : 0 }, 409);
    C.rows[b.key] = { d: sanitize(b.data, C.old), v: (r ? r.v : 0) + 1 };
    if (C.lost > 0){ C.lost--; return route.abort(); }
    return json({ status: 'ok', data: C.rows[b.key].d, version: C.rows[b.key].v });
  };
  return C;
}
const CHIPS = (() => {   // 手機「我的條件」用的籌碼：9201 外資投信都買、9202 只有外資買、9203 外資賣
  const mk = (n, f, t, close, vol) => ({ name: n, foreign: f, trust: t, dealer: 0, total: f + t, close, changePct: 1.5, volume: vol, streak: { foreign: f > 0 ? 3 : -3, trust: t > 0 ? 2 : 0, mf: 0, dealer: 0, total: 0, retail: 0 }, mf: null });
  return { status: 'ok', date: '2026-12-17', institutionalDates: ['2026-12-15', '2026-12-16', '2026-12-17'], sources: { twse: 1 }, stocks: { 9201: mk('測甲', 1200, 300, 50, 9000), 9202: mk('測乙', 800, 0, 80, 5000), 9203: mk('測丙', -700, 0, 30, 4000) } };
})();
let html = '', browser = null;
const errs = [];
async function device(name, C, ls, opt){
  const phone = opt && opt.phone, ctx = await browser.newContext(Object.assign({}, phone ? devices[phone] : { viewport: { width: 1500, height: 900 } }, { timezoneId: 'Asia/Taipei', locale: 'zh-TW' }));
  await ctx.addInitScript((kv) => { try { if (!localStorage.getItem('__seeded')){ Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); localStorage.setItem('__seeded', '1'); } } catch (_) {} }, ls || {});
  await ctx.clock.install({ time: T0 });
  const D = { name, ctx, C, page: null, dialogs: [], reply: null };
  D.open = async () => {
    const page = await ctx.newPage(); D.page = page;
    page.on('pageerror', (e) => errs.push(name + ' ' + String(e).slice(0, 200)));
    page.on('dialog', (d) => { D.dialogs.push(d.message()); d.accept(D.reply === null ? undefined : D.reply); });
    await page.route((u) => u.origin + '/' === U && !u.pathname.startsWith('/api/') && !/\.\w+$/.test(u.pathname), (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    await page.route('**/api/**', (r) => { const p = new URL(r.request().url()).pathname; r.fulfill({ contentType: 'application/json', body: JSON.stringify(p === '/api/chips-daily' ? CHIPS : p === '/api/stock-models' ? { status: 'ok', date: '2026-12-17', models: [] } : p === '/api/tick-runs' ? { status: 'none' } : {}) }); });
    await page.route('**/api/watchlist/*', C.handle);
    await page.goto(U, { waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert{display:none !important}' });
    await page.waitForFunction(() => typeof openWatchPanel === 'function' && typeof condList === 'function', null, { timeout: 20000 });
    await page.clock.runFor(1700);   // 開頁 1.5 秒後才讀雲端、搬舊的條件
    await D.settle();
  };
  D.settle = async () => { const t0 = Date.now(); for (let i = 0; i < 60 || Date.now() - t0 < 8000; i++){ if (await D.page.evaluate(() => !wl.busy && !wl.loading && !wl.dirty && !SYN.busy)) return; await D.page.clock.runFor(i < 60 ? 120 : 10); await new Promise((r) => setTimeout(r, 15)); } };   // 機器忙的時候回應會晚到：等到真的存好、讀好為止，最多 8 秒
  // 一口氣快轉 31 秒的話，網頁 25 秒的逾時會比真的回應先到（機器忙時就變成「沒讀到」）→ 一秒一秒走，有請求在路上就先停錶等它回來
  D.poll = async () => { for (let i = 0; i < 31; i++){ await D.page.clock.runFor(1000); for (let j = 0; j < 400 && await D.page.evaluate(() => wl.busy || wl.loading); j++) await new Promise((r) => setTimeout(r, 10)); } await D.settle(); };
  D.st = () => D.page.evaluate(() => ({ key: wl.key, v: wl.base ? wl.base.v : 0, codes: [...new Set(wl.data.groups.flatMap((g) => g.items.map((x) => x.code)))].filter((c) => !c.startsWith('IDX_')).sort(), conds: condList().map((x) => condSide(x) + ':' + x.n + '=' + x.c.join('+')), dirty: wl.dirty }));
  D.add = (code) => D.page.evaluate((c) => wlAddCodes([{ code: c }], wl.data.groups[0].id), code);
  D.del = (code) => D.page.evaluate((c) => wlRemoveEverywhere(c), code);
  D.g = () => D.page.evaluate(() => wl.data.groups.map((g) => [g.id, g.name, g.items.length]));
  D.make = async () => { await D.page.evaluate(() => synOpen()); await D.page.locator('[data-syn="make"]').click(); await D.settle(); return D.page.evaluate(() => ((document.querySelector('.syn-code') || {}).textContent || '').replace(/\s/g, '')); };
  D.join = async (code, rep) => { await D.page.evaluate(() => synOpen()); await D.page.locator('[data-syn="join"]').click(); if (rep) await D.page.locator('#synRep').check(); await D.page.locator('#synIn').fill(code); if (await D.page.locator('#synRep').count()) await D.page.locator('[data-syn="go"]').click(); await D.settle(); return D.page.evaluate(() => ({ step: SYN.step, txt: document.querySelector('#synDlg .syn-box').innerText })); };
  await D.open();
  return D;
}
const LS = (codes, conds, extra) => Object.assign({ watchData: JSON.stringify({ data: { groups: [{ id: 'g1', name: '自選', items: codes.map((c) => ({ code: c, addedAt: '2026-12-01' })) }], settings: {} }, version: 0 }) }, conds ? { spkSaved: JSON.stringify(conds) } : {}, extra || {});
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function partA(){   // 電腦甲、電腦乙、別人
  const C = cloud();
  const a = await device('甲', C, LS(['9101', '9102'], [{ n: '外投', side: 'b', c: ['外資買超', '投信買超'] }, { n: '空一', side: 's', c: ['外資賣超'] }]));
  let s = await a.st();
  check('以前存的「我的條件」搬進來（還沒連：不打雲端）', eq(s.conds, ['b:外投=外資買超+投信買超', 's:空一=外資賣超']) && !s.key && C.log.length === 0, { s, log: C.log });
  await a.page.evaluate(() => openWatchPanel());
  const row = () => a.page.evaluate(() => ({ t: document.querySelector('#watchBody .wl-sync').innerText, inp: !!document.getElementById('wlKeyInput') }));
  const r0 = await row(); await a.page.locator('#wlAdv').click(); const r1 = await row(); await a.page.locator('#wlAdv').click();
  check('自選股最上面：只有「自動同步」一顆，同步碼收在「進階」裡', /讓我的電腦、手機、iPad 都一樣/.test(r0.t) && !/同步碼/.test(r0.t) && !r0.inp && r1.inp && /同步碼/.test(r1.t), { r0, r1 });
  await a.page.locator('#watchBody [data-syn-open]').click();
  const h0 = await a.page.evaluate(() => document.querySelector('.syn-box').innerText);
  await a.page.locator('[data-syn="make"]').click(); await a.settle();
  const code = await a.page.evaluate(() => document.querySelector('.syn-code').textContent.replace(/\s/g, ''));
  s = await a.st();
  const row1 = C.rows[s.key];
  check('按「給其他裝置用」：出現 6 個數字，清單和條件已經送上雲端，自動產生的碼很長、畫面上看不到', /^[0-9]{6}$/.test(code) && /^hs-[a-z0-9]{20}$/.test(s.key) && row1 && row1.d.conds.length === 2 && row1.d.groups[0].items.length === 2 && !(await a.page.evaluate(() => document.querySelector('.syn-box').innerText)).includes(s.key) && /別人用這個網站，存的是他自己的/.test(h0), { code, s, row1, h0 });
  // 複查抓到的：鍵盤和焦點、拖著選數字、視窗模式、K 線圖格子裡按
  await a.page.locator('.syn-b [data-syn="x"]').click(); await a.page.evaluate(() => synOpen()); await a.page.locator('[data-syn="make"]').click(); await a.settle();
  const code1 = await a.page.evaluate(() => document.querySelector('.syn-code').textContent.replace(/\s/g, ''));   // 再拿一次就是新的一組，原本那組作廢
  const k1 = await a.page.evaluate(() => ({ inn: !!document.activeElement.closest('#synDlg'), box: document.querySelector('.syn-code').getBoundingClientRect().toJSON() }));
  await a.page.mouse.move(k1.box.x + 20, k1.box.y + 10); await a.page.mouse.down(); await a.page.mouse.move(5, k1.box.y + 10, { steps: 3 }); await a.page.mouse.up();
  k1.drag = await a.page.evaluate(() => SYN.on); await a.page.evaluate(() => document.activeElement.blur()); await a.page.keyboard.press('Escape');
  k1.after = await a.page.evaluate(() => ({ on: SYN.on, watch: !document.getElementById('watchModal').hidden }));
  check('數字出現以後：焦點留在小視窗、拖著選數字放開在外面不會關掉；按 Esc 只關小視窗，後面的自選股視窗還開著', k1.inn && k1.drag && !k1.after.on && k1.after.watch, k1);
  const md = await a.page.evaluate(() => ['chart', 'wg', 'sigtabs', 'bot', 'hw', 'signal'].filter((m) => { document.body.classList.add(m + '-window-mode'); synOpen(); const no = getComputedStyle(document.getElementById('synDlg')).display === 'none'; synClose(); document.body.classList.remove(m + '-window-mode'); return no; }));
  await a.page.evaluate(() => { const f = document.createElement('iframe'); f.id = 'tFrame'; f.src = '/?embed=chart&code=9101'; document.body.appendChild(f); });
  await a.page.waitForFunction(() => { const w = document.getElementById('tFrame').contentWindow; try { return !!w.synOpen; } catch (_) { return false; } }, null, { timeout: 20000 });
  const fr = await a.page.evaluate(() => { const w = document.getElementById('tFrame').contentWindow; w.synOpen(); const o = { top: SYN.on, inner: w.eval('SYN.on') }; synClose(); document.getElementById('tFrame').remove(); return o; });
  check('彈出去的視窗裡按「自動同步」也看得到；K 線圖的格子裡按，開在外面那一頁', md.length === 0 && fr.top === true && fr.inner !== true, { md, fr });

  const other = await device('別人', C, LS(['9901'], [{ n: '他的', side: 'b', c: ['外資買超'] }]));
  const b = await device('乙', C, LS(['9102', '9103'], [{ n: '外投', side: 'b', c: ['舊的'] }, { n: '乙的', side: 'b', c: ['投信買超'] }]));
  const bad = await b.join('999999');
  const b0 = await b.st();
  check('打錯：說清楚、可以重打，這台的清單不動', bad.step === 'join' && /沒有這組數字/.test(bad.txt) && eq(b0.codes, ['9102', '9103']), { bad, b0 });
  C.busy = true; const lock = await b.join('999998'); C.busy = false;
  check('打錯太多次被擋：照實寫', /先停 10 分鐘/.test(lock.txt), lock);
  const ok = await b.join(code1); s = await b.st();
  check('電腦乙打 6 個數字：兩台合起來、都不丟；同名但內容不一樣的舊條件兩組都留', ok.step === 'done' && eq(s.codes, ['9101', '9102', '9103']) && eq(s.conds, ['b:外投=外資買超+投信買超', 's:空一=外資賣超', 'b:外投（2）=舊的', 'b:乙的=投信買超']) && /自選股 3 檔、我的條件 4 組/.test(ok.txt), { ok, s });
  await b.page.keyboard.press('Escape');
  await a.poll(); s = await a.st();
  check('電腦甲不用按：30 秒內自動有乙的股票和條件', eq(s.codes, ['9101', '9102', '9103']) && s.conds.length === 4, s);
  await a.page.evaluate(() => { condDel('b', '乙的'); condDel('b', '外投（2）'); }); await a.del('9103'); await a.add('9104'); await a.settle();
  await b.poll(); s = await b.st();
  check('甲刪條件、刪股票、加股票：乙跟著一樣（刪掉的不會跑回來）', eq(s.codes, ['9101', '9102', '9104']) && eq(s.conds, ['b:外投=外資買超+投信買超', 's:空一=外資賣超']), s);
  await b.page.evaluate(() => condPut('b', '外投', ['投信買超'])); await b.settle(); await a.page.evaluate(() => condPut('b', '外投', ['外資連買3天'])); await a.settle();
  await b.poll(); await a.poll();
  const sa = await a.st(), sb = await b.st();
  check('兩台都改同一組：最後改的（甲）為準，兩台一樣', eq(sa.conds, sb.conds) && sa.conds[0] === 'b:外投=外資連買3天' && eq(sa.codes, sb.codes), { sa, sb });
  await a.page.evaluate(() => { window.__n = 0; const f = renderWatch; renderWatch = function(){ window.__n++; return f.apply(this, arguments); }; openWatchPanel(); window.__n = 0; });
  await a.settle(); await a.page.evaluate(() => { window.__n = 0; });
  C.log.length = 0; await a.poll(); await a.poll(); await a.poll();
  const quiet = C.log.filter((x) => x.path === 'load'), n = await a.page.evaluate(() => window.__n);
  check('沒人改：每 30 秒只問一次版本，不重畫自選股視窗', quiet.length >= 2 && quiet.length <= 3 && C.log.every((x) => x.path === 'load') && quiet.every((x) => x.have > 0) && n === 0, { log: C.log, n });
  s = await other.st();
  check('別人用同一個網站：看到的是他自己的，雲端也沒有他的東西；打過去的請求 0 個', eq(s.codes, ['9901']) && eq(s.conds, ['b:他的=外資買超']) && !s.key && Object.keys(C.rows).length === 1, { s, rows: Object.keys(C.rows) });
  const oc = await other.make(), os = await other.st(); await a.poll();
  check('別人自己也開同步：另外一份，跟你的不相干', /^[0-9]{6}$/.test(oc) && os.key !== sa.key && Object.keys(C.rows).length === 2 && eq((await a.st()).codes, ['9101', '9102', '9104']), { os });

  // 沒送出去就關掉
  C.down = true; await b.add('9105'); await b.page.clock.runFor(500); await new Promise((r) => setTimeout(r, 150)); await b.page.close(); C.down = false;
  await b.open(); await a.poll(); s = await a.st();
  check('改完網路斷了、網頁又關掉：下次打開自己補送，別台也有', s.codes.includes('9105') && (await b.st()).codes.includes('9105') && !(await b.st()).dirty, { s, b: await b.st() });
  C.down = true; await a.page.evaluate(() => { closeWatchPanel(); synOpen(); }); await a.page.locator('[data-syn="make"]').click(); await a.settle();
  const off = await a.page.evaluate(() => document.querySelector('.syn-box').innerText); C.down = false;
  check('沒有網路時按「再加一台」：寫連不上，不會卡住', /連不上/.test(off) && !/\[object|TypeError/.test(off), off);
  await a.page.evaluate(() => synClose()); await a.page.clock.runFor(31000); await a.settle();

  // 換人使用：不帶上一個人的股票和條件
  await a.page.evaluate(() => { window.confirm = () => true; wlApplyKey('someone-else-1', true); }); await a.settle(); s = await a.st();
  check('「換人使用」：不帶上一個人的股票和「我的條件」', s.codes.length === 0 && s.conds.length === 0, s);
  await Promise.all([a, b, other].map((d) => d.ctx.close()));
}

async function partB(){   // 時間差、舊後端
  const C = cloud();
  const a = await device('丙', C, LS(['9101'], [{ n: '甲組', side: 'b', c: ['外資買超'] }]));
  const code = await a.make(), key = (await a.st()).key;
  // 連線的那一刻，這台正在讀自己原本那份：等讀完再換，不會漏掉合併
  C.rows['old-code-1'] = { d: sanitize({ groups: [{ id: 'g1', name: '自選', items: [{ code: '9201' }] }], settings: {}, conds: [] }), v: 5 };
  const b = await device('丁', C, LS([], null, { watchKey: 'old-code-1' }));
  C.slow = 250;
  await b.page.evaluate(() => { wlLoad(); }); const j = await b.join(code); C.slow = 0; await b.settle();
  const s = await b.st();
  check('原本連的是別組：正在讀的時候改連過來，原本的股票一起帶過來', j.step === 'done' && s.key === key && eq(s.codes, ['9101', '9201']) && ['9101', '9201'].every((c) => C.rows[key].d.groups[0].items.some((x) => x.code === c)), { j, s });
  // 剛連上那次讀取失敗：之後補讀時仍然是「合併」
  const c = await device('戊', C, LS(['9301'], [{ n: '戊組', side: 's', c: ['外資賣超'] }]));
  const code2 = await a.make();
  await c.page.evaluate(() => { const f = wlPost; let n = 0; wlPost = function(p){ if (/load$/.test(p) && n++ < 1) return Promise.reject(new TypeError('Failed to fetch')); return f.apply(this, arguments); }; });
  await c.join(code2); await c.poll(); const sc = await c.st();
  check('剛連上那一次剛好斷線：補讀時照樣合併，這台原本的不會不見', eq(sc.codes, ['9101', '9201', '9301']) && sc.conds.includes('s:戊組=外資賣超') && sc.conds.includes('b:甲組=外資買超'), sc);
  // 兩台同時送第一份
  const C2 = cloud(), d = await device('己', C2, LS(['9401'], null, { watchKey: 'same-code-1' })), e = await device('庚', C2, LS(['9402'], null, {}));
  C2.rows = {}; await Promise.all([d.page.evaluate(() => wlApplyKey('same-code-1', false)), e.page.evaluate(() => wlApplyKey('same-code-1', false))]);
  await d.settle(); await e.settle(); await d.poll(); await e.poll();
  check('兩台同時第一次送：兩邊的股票都在', eq((await d.st()).codes, ['9401', '9402']) && eq((await e.st()).codes, ['9401', '9402']), { d: await d.st(), e: await e.st() });
  // 後端還沒換新版（不認得 conds、沒有 pair）
  const C3 = cloud(); C3.old = true;
  const g = await device('辛', C3, LS(['9501'], [{ n: '辛組', side: 'b', c: ['外資買超'] }], { watchKey: 'old-back-1' }));
  await g.add('9502'); await g.settle(); await g.poll(); await g.page.reload(); await g.page.waitForFunction(() => typeof condList === 'function'); await g.page.clock.runFor(1700); await g.settle();
  const sg = await g.st(), mk = await g.make().catch(() => ''), gt = await g.page.evaluate(() => document.querySelector('.syn-box').innerText);
  check('後端還是舊版：「我的條件」不會不見，要數字會寫連不上', eq(sg.conds, ['b:辛組=外資買超']) && eq(sg.codes, ['9501', '9502']) && !mk && /連不上雲端/.test(gt), { sg, mk, gt });
  C3.old = false; await g.page.evaluate(() => { synClose(); condPut('s', '新的', ['外資賣超']); }); await g.settle();
  check('後端換新版之後：下一次存就把條件送上去', (C3.rows['old-back-1'].d.conds || []).length === 2, C3.rows['old-back-1']);
  await Promise.all([a, b, c, d, e, g].map((x) => x.ctx.close()));
}

// 複查抓到的「會掉資料」：每一種一個檢查（2026-12-27）
const LD = (groups, settings, extra) => Object.assign({ watchData: JSON.stringify({ data: { groups, settings: settings || {} }, version: 0 }), condsIn: '1' }, extra || {});
const it = (c, x) => Object.assign({ code: c, addedAt: '2026-12-01' }, x || {});
const cl = (C, key) => C.rows[key].d, names = (gs) => gs.filter((g) => !/股票期貨/.test(g[1])).map((g) => g[1] + g[2]);
async function partD(){
  const C = cloud(), done = { rmGroups1125: 1, sfMig: 2 };
  // 4. 第一台按「給其他裝置用」：設定、空的分組、編號、關閉訊號都原封不動
  const a = await device('壬', C, LD([{ id: 'g1', name: '自選', items: [it('9101'), it('9102', { cost: 55, lots: 2 })] }, { id: 'g7', name: '空的', items: [] }], Object.assign({ feeDisc: 0.28, trkOn: true, pnlFee: 1, trkMuted: ['9102'], mineGroups: ['g1', 'g7'] }, done)));
  const code = await a.make(), key = (await a.st()).key, d0 = cl(C, key);
  check('第一台送上去：設定、空的分組、編號、關閉訊號、分析範圍都一樣，刪過的股票期貨分組沒有自己又長出來', eq(d0.groups.map((g) => [g.id, g.name, g.items.length]), [['g1', '自選', 2], ['g7', '空的', 0]]) && d0.settings.feeDisc === 0.28 && d0.settings.trkOn === true && eq(d0.settings.trkMuted, ['9102']) && eq(d0.settings.mineGroups, ['g1', 'g7']), d0);
  // 5、8. 新手機（自動建了兩組股票期貨）＋同一檔這台有備註、那邊有成本
  const b = await device('癸', C, LD([{ id: 'g1', name: '自選', items: [it('9102', { note: '長抱', cost: 99 }), it('9103')] }, { id: 'g7', name: '短線', items: [it('9104')] }], { trkMuted: ['9103'] }, { botSyncStr: '123', botSyncAt: String(T0.getTime()) }));
  const b0 = await b.g(); await b.join(code); const sb = await b.page.evaluate(() => ({ g: wl.data.groups, s: wl.data.settings })), i2 = sb.g[0].items.find((x) => x.code === '9102');
  check('這台自己建的兩組股票期貨不會跑回使用者刪掉的那份；兩台同一個編號、不同名字的分組各自留著', b0.some((g) => g[1] === '熱門股票期貨' && g[2] > 5) && eq(sb.g.map((g) => [g.name, g.items.length]), [['自選', 3], ['空的', 0], ['短線', 1]]) && new Set(sb.g.map((g) => g.id)).size === 3, { b0, g: sb.g.map((g) => [g.id, g.name, g.items.length]) });
  check('同一檔兩邊都有：成本照原本那台，備註補上去；關閉訊號兩邊合起來', i2.cost === 55 && i2.lots === 2 && i2.note === '長抱' && eq(sb.s.trkMuted, ['9102', '9103']), { i2, s: sb.s });
  // 1. 剛連上的那一刻不會先存（以前機器人的格子先送、把這台原本的蓋掉）
  const first = C.log.filter((x) => x.key === key).map((x) => x.path); await a.poll();
  check('連上以後先讀、併好才存；電腦上看得到手機帶來的', first.indexOf('save', 2) > first.indexOf('load', 2) && (await a.st()).codes.includes('9104'), first);
  // 3. 兩台都斷線各改各的（加、刪、改成本、換名字、調順序），重開後都在
  C.down = true;
  await a.add('9105'); await a.page.evaluate(() => wlMutate((d) => { d.groups[0].items.find((x) => x.code === '9102').cost = 60; d.groups.find((g) => g.name === '空的').name = '觀察'; }));
  await b.del('9103'); await b.page.evaluate(() => { wlMutate((d) => { d.groups.push({ id: wlNewGroupId(d), name: '手機組', items: [{ code: '9106' }] }); d.settings.feeDisc = 0.5; }); condPut('b', '手機的', ['外資買超']); });
  for (const D of [a, b]){ await D.page.clock.runFor(400); await new Promise((r) => setTimeout(r, 150)); await D.page.close(); }
  C.down = false; await a.open(); await b.open(); await a.poll(); await b.poll();
  const f = [await a.page.evaluate(() => JSON.stringify([wl.data.groups, wl.data.settings, wl.data.conds])), await b.page.evaluate(() => JSON.stringify([wl.data.groups, wl.data.settings, wl.data.conds]))], v = cl(C, key), sa = await a.st();
  check('兩台都斷線各改各的、都關掉再打開：兩邊的修改都在，兩台一樣', f[0] === f[1] && eq(sa.codes, ['9101', '9102', '9104', '9105', '9106']) && v.groups[0].items.find((x) => x.code === '9102').cost === 60 && eq(v.groups.map((g) => g.name), ['自選', '觀察', '短線', '手機組']) && v.settings.feeDisc === 0.5 && eq(sa.conds, ['b:手機的=外資買超']), { same: f[0] === f[1], sa, v });
  // 12. 早改的不會蓋掉晚改的條件
  C.down = true; await a.page.evaluate(() => condPut('b', '手機的', ['早改的'])); await a.page.clock.runFor(300); C.down = false;
  await b.page.clock.runFor(60000); await b.page.evaluate(() => condPut('b', '手機的', ['晚改的'])); await b.settle(); await a.page.evaluate(() => { wl.error = ''; wlFlush(); }); await a.settle(); await a.poll(); await b.poll();
  check('同一組條件：斷線時早改的，連上後不會蓋掉別台比較晚改的', eq((await a.st()).conds, ['b:手機的=晚改的']) && eq((await b.st()).conds, ['b:手機的=晚改的']), [await a.st(), await b.st()]);
  // 10. 關閉訊號、分析範圍：按了留得住、別台跟著
  await a.page.evaluate(() => { trkSetMuted(['9105'], true); mineToggleGroup(wl.data.groups[1].id, false); }); await a.settle(); await b.page.evaluate(() => trkSetMuted(['9103'], false)); await b.settle(); await a.poll(); await b.poll();
  const mu = [await a.page.evaluate(() => [[...trkMutedSet()], wl.data.settings.mineGroups]), await b.page.evaluate(() => [[...trkMutedSet()], wl.data.settings.mineGroups])];
  check('「關閉訊號」「分析範圍」連上以後照樣有用，兩台一樣', eq(mu[0], mu[1]) && eq(mu[0][0], ['9102', '9105']) && !mu[0][1].includes('g7'), mu);
  // 6. 同一台開兩個視窗：一個沒送出去、另一個又改
  const w1 = a.page; await a.open(); const w2 = a.page;
  C.down = true; await w1.evaluate(() => wlAddCodes([{ code: '9107' }], wl.data.groups[0].id)); await w1.clock.runFor(300); await w2.evaluate(() => wlAddCodes([{ code: '9108' }], wl.data.groups[0].id)); await w2.clock.runFor(300); await new Promise((r) => setTimeout(r, 200)); C.down = false;
  const two = await Promise.all([w1, w2].map((p) => p.evaluate(() => wl.data.groups[0].items.map((x) => x.code)))); await w2.clock.runFor(31000); await new Promise((r) => setTimeout(r, 300)); await w1.clock.runFor(31000); await new Promise((r) => setTimeout(r, 300));
  const cc = cl(C, key).groups[0].items.map((x) => x.code); C.log.length = 0; await w1.clock.runFor(62000); await w2.clock.runFor(62000); await new Promise((r) => setTimeout(r, 300));
  check('同一台開兩個視窗、網路斷著各加一檔：兩個視窗都有兩檔，網路好了雲端也有；之後不會一直互相存', two.every((x) => x.includes('9107') && x.includes('9108')) && cc.includes('9107') && cc.includes('9108') && !C.log.some((x) => x.path === 'save'), { two, cc, log: C.log.slice(0, 6) });
  // 7. 另一個人的裝置打了 6 個數字、選「整份換成那一台的」；再換回來
  await w1.close();
  const o = await device('家人', C, LD([{ id: 'g1', name: '自選', items: [it('9901')] }], done, { botSyncStr: '813', botSyncAt: String(T0.getTime() - 5000) })), n0 = cl(C, key).groups.flatMap((g) => g.items.map((x) => x.code)), okey = await a.make();
  const jt = await o.join(okey, true), so = await o.st();
  check('打 6 個數字時選「整份換成那一台的」：原本那個人的股票、機器人格子都沒有混進去', jt.step === 'done' && so.key === key && !so.codes.includes('9901') && eq(cl(C, key).groups.flatMap((g) => g.items.map((x) => x.code)), n0) && !Object.keys(cl(C, key).settings).some((k) => /^botCols\d/.test(k) && cl(C, key).settings[k] === '813'), { jt, so });
  await o.page.evaluate(() => { synClose(); openWatchPanel(); }); await o.page.locator('#wlAdv').click(); const pb = await o.page.locator('#wlPrevBack').count(); await o.page.evaluate(() => { closeWatchPanel(); synOpen(); }); await o.page.locator('[data-syn="prev"]').click(); await o.settle(); const back = await o.st();
  check('按「換回上一個人」：整份換回原本那個人的（不會混在一起、也不在雲端上）', pb === 1 && eq(back.codes, ['9901']) && !back.key && eq(cl(C, key).groups.flatMap((g) => g.items.map((x) => x.code)), n0), back);
  // 2. 剛連上那次讀取失敗、又馬上改了一檔：原本的、改的都在
  const e = await device('子', C, LD([{ id: 'g1', name: '自選', items: [it('9111'), it('9112')] }], done)), code3 = await a.make();
  await e.page.evaluate(() => { const f = wlPost; let n = 0; wlPost = function(p){ if (/load$/.test(p) && n++ < 1) return Promise.reject(new TypeError('Failed to fetch')); return f.apply(this, arguments); }; });
  await e.join(code3); await e.add('9113'); await e.settle(); await e.poll(); const se = await e.st();
  check('剛連上那次讀取失敗、馬上又加一檔：原本的、新加的、雲端的都在', ['9111', '9112', '9113', '9101', '9107'].every((c) => se.codes.includes(c)) && ['9111', '9112', '9113', '9101'].every((c) => cl(C, key).groups[0].items.some((x) => x.code === c)), se);
  // 9. 比以前的上限多（21 組、一組 250 檔）：都放得下
  await e.page.evaluate(() => wlMutate((d) => { for (let i = 0; i < 18; i++) d.groups.push({ id: wlNewGroupId(d), name: '組' + i, items: [{ code: String(9500 + i) }] }); d.groups[0].items.push(...Array.from({ length: 250 }, (_, i) => ({ code: String(8000 + i) }))); })); await e.settle(); await a.poll();
  const big = await a.g(); check('分組超過 20 組、一組超過 200 檔：不會被切掉', big.length >= 22 && big[0][2] >= 250 && !(await e.page.evaluate(() => wl.error)), big.slice(0, 3).concat([big.length]));
  await Promise.all([a, b, o, e].map((x) => x.ctx.close()));
}

// 第二輪複查抓到的（2026-12-27）：同一台兩個視窗、讀取失敗之後、換人又換人
const zz = (ms) => new Promise((r) => setTimeout(r, ms));
const seed = (C, key, codes, x) => { C.rows[key] = { v: 5, d: sanitize(Object.assign({ groups: [{ id: 'g1', name: '自選', items: codes.map((c) => it(c)) }], settings: { rmGroups1125: 1, sfMig: 2 }, conds: [] }, x || {})) }; return C.rows[key].d; };
const synced = (C, key) => ({ watchKey: key, condsIn: '1', watchData: JSON.stringify({ data: C.rows[key].d, version: C.rows[key].v }) });
const idle = async (...ps) => { let ok = 0; for (let i = 0; i < 200 && ok < 3; i++){ const b = await Promise.all(ps.map((p) => p.evaluate(() => wl.busy || wl.loading || wl.dirty))); ok = b.some(Boolean) ? 0 : ok + 1; await zz(40); } };
const has = (C, key) => cl(C, key).groups.flatMap((g) => g.items.map((x) => x.code)).filter((c) => !c.startsWith('IDX_')).sort();
async function partE(){   // 兩個視窗
  const C = cloud(), K = 'two-win-1', add = (p, c) => p.evaluate((x) => wlAddCodes([{ code: x }], wl.data.groups[0].id), c), codes = (p) => p.evaluate(() => wl.data.groups[0].items.map((x) => x.code).sort());
  seed(C, K, ['9101']);
  const a = await device('兩窗', C, synced(C, K)), w1 = a.page; await a.open(); const w2 = a.page;
  // 別台剛加一檔、這兩個視窗還不知道，雲端又慢：先後各加一檔
  C.rows[K] = { v: C.rows[K].v + 1, d: sanitize(Object.assign(clone(cl(C, K)), { groups: [{ id: 'g1', name: '自選', items: ['9101', '9102'].map((c) => it(c)) }] })) };
  C.slow = 700; await add(w1, '9103'); await zz(1000); await add(w2, '9104'); await idle(w1, w2); C.slow = 0;
  const four = ['9101', '9102', '9103', '9104'];
  check('兩個視窗先後各加一檔、別台剛好也加了一檔、雲端又慢：三檔都在', eq(has(C, K), four) && eq(await codes(w1), four) && eq(await codes(w2), four), { cloud: has(C, K), w1: await codes(w1), w2: await codes(w2) });
  // 沒有網路：兩個視窗改同一格備註、一個加另一個刪
  C.down = true;
  for (const p of [w1, w2]) await p.evaluate(() => { window.__w = 0; const f = wlSaveLocal; wlSaveLocal = function(){ window.__w++; return f.apply(this, arguments); }; });
  const note = (p, t) => p.evaluate((x) => wlMutate((d) => { d.groups[0].items.find((y) => y.code === '9101').note = x; }), t), nt = (p) => p.evaluate(() => wl.data.groups[0].items.find((y) => y.code === '9101').note);
  await note(w1, '甲寫的'); await zz(250); await note(w2, '乙寫的'); await zz(600);
  const wr = await Promise.all([w1, w2].map((p) => p.evaluate(() => window.__w))), ns = [await nt(w1), await nt(w2)];
  check('沒有網路、兩個視窗改同一格：照後面改的那個，不會兩邊一直互相改', ns[0] === '乙寫的' && ns[1] === '乙寫的' && wr[0] + wr[1] < 20, { ns, wr });
  await add(w1, '9105'); await zz(250); await w2.evaluate(() => wlRemoveEverywhere('9105')); await zz(300);
  const gone = [await codes(w1), await codes(w2)]; C.down = false; for (const p of [w1, w2]) await p.clock.runFor(31000); await idle(w1, w2);
  check('一個視窗加、另一個視窗馬上刪：刪了就是刪了，連上網以後也不會跑回來', eq(gone, [four, four]) && eq(has(C, K), four) && cl(C, K).groups[0].items[0].note === '乙寫的', { gone, cloud: cl(C, K).groups[0] });
  // 同一個視窗加了馬上又刪，底下開著 K 線圖的小視窗（手機個股頁、選股頁都是）、剛好沒跟上中間那一筆：刪掉的不能跑回來（2027-01-02；原本小視窗會把它手上舊的那份併回去）
  await w1.evaluate(() => { const f = document.createElement('iframe'); f.id = 'tFrame'; f.src = '/?embed=chart&code=9101'; document.body.appendChild(f); });
  await w1.waitForFunction(() => { const w = document.getElementById('tFrame').contentWindow; try { return !!w.synOpen && w.eval('wl.data.groups.length') > 0; } catch (_) { return false; } }, null, { timeout: 20000 }); await zz(800);
  { const o = [], inF = () => w1.evaluate(() => document.getElementById('tFrame').contentWindow.eval('wlHas("9106")')); C.slow = 300;
    for (const gap of [60, 120, 250]){ await add(w1, '9106'); await zz(gap); const on = await inF(); await w1.evaluate(() => { wlRemoveEverywhere('9106'); wlSaveLocal(); }); await zz(150); const a1 = await codes(w1); await idle(w1, w2); o.push([gap, on, eq(a1, four), eq([await codes(w1), await codes(w2), has(C, K)], [four, four, four]), await inF()]); }
    C.slow = 0; await w1.evaluate(() => document.getElementById('tFrame').remove());
    check('加一檔馬上又刪、底下開著 K 線圖小視窗：刪掉的不會跑回來（小視窗、另一個視窗、雲端都沒有）', o.every((x) => x[1] && x[2] && x[3] && !x[4]), o); }
  // 關閉訊號一次關很多檔
  const v0 = C.rows[K].v; await w1.evaluate(() => trkSetMuted(Array.from({ length: 230 }, (_, i) => String(4000 + i)), true)); await idle(w1, w2); const v1 = C.rows[K].v;
  for (const p of [w1, w2]) await p.clock.runFor(95000); await idle(w1, w2);
  check('一次關掉 230 檔的訊號：都留得住，兩個視窗不會一直互相重存', (await w2.evaluate(() => trkMutedSet().size)) === 230 && v1 > v0 && C.rows[K].v === v1, [v0, v1, C.rows[K].v]);
  await a.ctx.close();

  // 讀取失敗一次，後面照樣會自己補送
  const C2 = cloud(); seed(C2, K, ['9101']);
  const p = await device('讀失敗', C2, synced(C2, K), { phone: 'iPhone 13' });
  C2.down = true; await p.add('9102'); await p.page.clock.runFor(300); await zz(150); await p.page.close(); await p.open(); C2.down = false;
  const errd = await p.page.evaluate(() => [wl.dirty, !!wl.error]); await p.page.clock.runFor(62000); await p.settle();
  check('斷線時加一檔、關掉重開還是斷線，網路好了以後：一分鐘內自己補送', eq(errd, [true, true]) && eq(has(C2, K), ['9101', '9102']) && !(await p.page.evaluate(() => wl.error)), { errd, cloud: has(C2, K) });
  await p.page.evaluate(() => { window.__p = wlPost; wlPost = () => new Promise((_, no) => { window.__no = no; }); wlLoad({ quiet: true }); }); await p.add('9103'); await p.page.evaluate(() => { wlPost = window.__p; window.__no(new Error('斷線')); }); await zz(100); await p.page.clock.runFor(62000); await p.settle();
  check('正在對雲端的時候加一檔、那一次剛好失敗：也會自己補送', eq(has(C2, K), ['9101', '9102', '9103']), has(C2, K));
  // 雲端存到了、回覆沒送到，使用者又把它刪掉
  C2.lost = 1; await p.add('9104'); await p.page.waitForFunction(() => !wl.busy && !!wl.error); const mid = has(C2, K); await p.del('9104'); await p.settle(); await p.poll();
  check('存到了但回覆沒送到、馬上又刪掉：刪了就是刪了', mid.includes('9104') && eq(has(C2, K), ['9101', '9102', '9103']) && eq((await p.st()).codes, ['9101', '9102', '9103']), { mid, cloud: has(C2, K) });
  // 連線卡住不回：25 秒後算失敗，之後還會再試
  const stuck = await p.page.evaluate(() => { const f = window.fetch; window.fetch = (u, o) => (String(u).includes('/api/watchlist/') ? new Promise((_, no) => { o.signal.addEventListener('abort', () => no(new DOMException('x', 'AbortError'))); }) : f(u, o)); wlLoad(); window.__f = f; return wl.loading; });
  await p.page.clock.runFor(26000); await zz(60); const st1 = await p.page.evaluate(() => { window.fetch = window.__f; return [wl.loading, wl.error]; }); await p.page.clock.runFor(31000); await p.settle();
  check('連線卡住一直不回：25 秒後當作失敗，下一輪照樣對', stuck && !st1[0] && /等太久/.test(st1[1]) && !(await p.page.evaluate(() => wl.error)), st1);
  await p.ctx.close();
}
async function partF(){   // 換人、換回來、停止同步
  const C = cloud(), done = { rmGroups1125: 1, sfMig: 2 }; let d0;
  seed(C, 'dad-list-1', ['9201', '9202']); seed(C, 'son-list-1', ['9301']);
  C.codes['555001'] = 'dad-list-1'; C.codes['555002'] = 'son-list-1';
  const m = await device('媽媽', C, LD([{ id: 'g1', name: '自選', items: ['9101', '9102', '9103'].map((c) => it(c)) }], done, { watchData: JSON.stringify({ data: { groups: [{ id: 'g1', name: '自選', items: ['9101', '9102', '9103'].map((c) => it(c)) }], settings: done, conds: [{ n: '媽的', side: 'b', c: ['外資買超'], at: 1 }] }, version: 0 }), botSyncStr: '12|193|34', botSyncAt: String(T0.getTime() - 9000) }));
  // 有自己的清單：打滿 6 個數字先不送，讓人選
  await m.page.evaluate(() => synOpen('join')); await m.page.locator('#synIn').pressSequentially('555001'); await zz(120);
  const w = await m.page.evaluate(() => [SYN.step, SYN.busy, wl.key]); check('這台有自己的清單：打滿 6 個數字不會自己連，先看清楚「併進去」還是「整份換掉」再按連線', eq(w, ['join', false, '']), w);
  await m.join('555001', true); const s1 = await m.st(); await m.join('555002', true); const s2 = await m.st();
  await m.page.evaluate(() => synOpen()); const btns = await m.page.evaluate(() => [...document.querySelectorAll('[data-syn^="prev"]')].map((x) => x.innerText));
  check('先換成爸爸的、又換成兒子的：兩份都換得回來，看得到各有幾檔', eq(s1.codes, ['9201', '9202']) && eq(s2.codes, ['9301']) && btns.length === 2 && /2 檔/.test(btns[0]) && /3 檔/.test(btns[1]), { s1, s2, btns });
  await m.page.evaluate(() => synClose()); await m.page.evaluate(() => { openWatchPanel(); wl.adv = true; renderWatch(); }); await m.page.locator('#wlKeyStop').click(); const s3 = await m.st();
  const after = await m.page.evaluate(() => { const o = [document.querySelectorAll('#wlPrevBack').length, document.querySelectorAll('#wlSwitchUser').length]; closeWatchPanel(); synOpen(); return o.concat(document.querySelectorAll('[data-syn^="prev"]').length); });
  check('按「這台停止同步」以後：還是找得到「換回上一個人」和「換人使用」', !s3.key && eq(s3.codes, ['9301']) && eq(after, [1, 1, 2]), { s3, after });
  await m.page.locator('[data-syn^="prev"]', { hasText: '3 檔' }).click(); await m.settle(); const s4 = await m.st(), bot4 = await m.page.evaluate(() => localStorage.getItem('botSyncStr'));
  check('換回媽媽原本那份（從來沒上過雲端）：股票、條件、機器人的格子都回來', eq(s4.codes, ['9101', '9102', '9103']) && eq(s4.conds, ['b:媽的=外資買超']) && !s4.key && bot4 === '12|193|34' && eq(has(C, 'dad-list-1'), ['9201', '9202']) && eq(has(C, 'son-list-1'), ['9301']), { s4, bot4 });
  // 沒連的時候也能「換人使用」：打別人的碼，不會混在一起
  await m.page.evaluate(() => { synClose(); openWatchPanel(); wl.adv = true; renderWatch(); }); await m.page.locator('#wlSwitchUser').click(); await m.page.locator('#wlSwitchInput').fill('dad-list-1'); await m.page.locator('#wlSwitchGo').click(); await m.page.locator('#wlKeyMine').click(); await m.settle();
  check('沒連過的電腦按「換人使用」：整份換成那個人的，雲端那份沒有混到', eq((await m.st()).codes, ['9201', '9202']) && eq(has(C, 'dad-list-1'), ['9201', '9202']), { s: await m.st(), c: has(C, 'dad-list-1') });
  // 改到一半換人：不能把上一個人打的數字存進去
  await m.page.evaluate(() => { wl.editing = { gid: 'g1', code: '9201' }; wl.editDraft = { cost: '77', lots: '3' }; wl.addNote = 'x'; Object.assign(mCnd, { edit: true, was: '外投', cur: 'b|外投', sel: { b: ['投信買超'], s: [] } }); closeWatchPanel(); synOpen(); });
  await m.page.locator('[data-syn^="prev"]', { hasText: '3 檔' }).click(); await m.settle();
  const ed = await m.page.evaluate(() => [wl.editing, wl.editDraft, wl.addNote, mCnd.edit, mCnd.was, mCnd.sel.b.length]); check('改到一半就換人：打到一半的成本、條件不會留到下一個人', eq(ed, [null, null, '', false, '', 0]), ed);
  // 按「給其他裝置用」時沒網路、網路一好就去換別份：先併好、送上去才換
  C.down = true; await m.make(); C.down = false; await m.page.evaluate(() => synClose()); const j = await m.join('555001', true); const key = (await m.st()).key; await m.poll();
  check('這台的還沒送上雲端就要換別人的：先擋下來、送上去再換', j.step === 'join' && /等幾秒/.test(j.txt) && key !== 'dad-list-1' && eq(has(C, key), ['9101', '9102', '9103']), { j, key });
  await m.join('555001', true); await m.page.evaluate(() => synClose());
  // 慢的時候連按兩次「換回上一個人」
  C.slow = 400; await m.page.evaluate(() => { wlLoad({ quiet: true }); wlBackToPrev(); setTimeout(() => wlBackToPrev(), 120); }); for (let i = 0; i < 12; i++){ await m.page.clock.runFor(200); await zz(120); } C.slow = 0; await m.settle();
  const s5 = await m.st(), pv = await m.page.evaluate(() => wlPrevs().map((x) => x.key));
  check('雲端慢、連按兩次「換回上一個人」：換回原本那份，另一份也還找得到', s5.key === key && eq(s5.codes, ['9101', '9102', '9103']) && pv.includes('dad-list-1'), { s5, pv, key });
  // 雲端讀不到的時候換回來、又按停止同步
  C.down = true; await m.page.evaluate(() => wlBackToPrev(wlPrevs().findIndex((x) => x.key === 'dad-list-1'))); await zz(200); const e0 = await m.st(); await m.page.evaluate(() => { window.__c = 0; wlStopSync(); }); const e1 = await m.st(); C.down = false; await m.page.clock.runFor(62000); await m.settle();
  check('清單還沒讀到就按「這台停止同步」：先不停，不會變成空的', e0.codes.length === 0 && e1.key === 'dad-list-1' && eq((await m.st()).codes, ['9201', '9202']), { e0, e1, s: await m.st() });
  // 改連（併過去）：原本那份的碼記著
  await m.join('555002'); const s6 = await m.st(), p6 = await m.page.evaluate(() => [wlPrevs()[0].key, document.querySelector('.syn-ok').innerText]);
  check('改連到另一份（合在一起）：寫明其他裝置不會跟過來；原本那份換得回來', eq(s6.codes, ['9201', '9202', '9301']) && p6[0] === 'dad-list-1' && /不會跟過來/.test(p6[1]), { s6, p6 });
  await m.ctx.close();

  // 兩台舊同步碼、同名的舊條件（都沒有存的時間）；存同名的先問；成本張數不拆開
  const C3 = cloud(); d0 = seed(C3, 'old-hand-1', ['9101']); delete d0.conds;
  const oldLs = (c) => ({ watchKey: 'old-hand-1', watchData: JSON.stringify({ data: d0, version: 5 }), spkSaved: JSON.stringify([{ n: '我的', side: 'b', c }, { n: '一樣的', side: 'b', c: ['外資買超'] }]) });
  const [q1, q2] = await Promise.all([device('舊一', C3, oldLs(['外資買超', '投信買超'])), device('舊二', C3, oldLs(['外資連買3天']))]);
  await q1.settle(); await q2.settle(); await q1.poll(); await q2.poll(); await q1.poll();
  const c1 = (await q1.st()).conds, c2 = (await q2.st()).conds, mineC = c1.filter((x) => x.startsWith('b:我的'));
  check('兩台電腦本來就用同一組同步碼、各有一組同名的「我的條件」：兩組都留（第二組加（2）），一樣的不會變兩份', eq(c1.slice().sort(), c2.slice().sort()) && c1.length === 3 && mineC.some((x) => x.endsWith('=外資買超+投信買超')) && mineC.some((x) => x.endsWith('=外資連買3天')), { c1, c2 });
  const ask = await q1.page.evaluate(() => { const r = [], f = window.confirm; window.confirm = (t) => { r.push(t); return false; }; const x = [condAsk('b', '我的'), condAsk('b', '我的', '我的'), condAsk('b', '沒用過的'), condAsk('s', '我的'), condFree('b', '我的')]; window.confirm = f; return [x, r.length]; });
  check('存一組已經用過的名字：先問要不要換掉；預設的名字給一個沒用過的', eq(ask, [[false, true, true, true, '我的（3）'], 1]), ask);
  await q2.ctx.close(); await q1.ctx.close();
  const C4 = cloud(); seed(C4, 'cost-one-1', [], { groups: [{ id: 'g1', name: '自選', items: [it('9101', { cost: 55 })] }] }); C4.codes['555003'] = 'cost-one-1';
  const h = await device('成本', C4, LD([{ id: 'g1', name: '自選', items: [it('9101', { cost: 99, lots: 2 })] }], done)); await h.join('555003'); const ci = cl(C4, 'cost-one-1').groups[0].items[0];
  check('同一檔：那邊只填成本、這邊成本張數都有：成本和張數一起照完整的那份，不會兩邊各拿一半', ci.cost === 99 && ci.lots === 2, ci);
  // 別台的時鐘快幾分鐘
  const C5 = cloud(); seed(C5, 'clock-one-1', ['9101'], { conds: [{ n: '甲', side: 'b', c: ['外資買超'], at: T0.getTime() + 180e3 }] }); const t = await device('時鐘', C5, synced(C5, 'clock-one-1'));
  C5.rows['clock-one-1'] = { v: 9, d: Object.assign(clone(cl(C5, 'clock-one-1')), { groups: [{ id: 'g1', name: '自選', items: [it('9101'), it('9102')] }] }) };
  await t.page.evaluate(() => condPut('b', '甲', ['投信買超'])); await t.settle();
  check('別台的時鐘快幾分鐘：這台後來改的條件不會被丟掉', eq((await t.st()).conds, ['b:甲=投信買超']) && cl(C5, 'clock-one-1').groups[0].items.length === 2, await t.st());
  await h.ctx.close(); await t.ctx.close();
}

async function partC(phone, tag){   // 手機、iPad
  const C = cloud();
  const a = await device('電腦', C, LS(['9101'], [{ n: '外投', side: 'b', c: ['外資買超', '投信買超'] }]));
  const code = await a.make();
  const p = await device(tag, C, LS(['9102']), { phone }), pg = p.page;
  const go = async (t) => { await pg.evaluate((x) => { mShell.tab = x; mShell.view = null; mRender(); }, t); };
  check(tag + '：是手機版面', await pg.evaluate(() => mShell.on));
  await go('wl'); const w0 = await pg.evaluate(() => document.getElementById('mBody').innerText);
  await go('more'); await pg.locator('[data-mact="sync"]').click();
  await pg.locator('[data-syn="join"]').click(); await pg.locator('#synIn').pressSequentially(code.slice(0, 3) + ' ' + code.slice(3)); const wait6 = await pg.evaluate(() => SYN.step); await pg.locator('[data-syn="go"]').click(); await p.settle();
  const t1 = await pg.evaluate(() => ({ step: SYN.step, w: document.querySelector('.syn-box').getBoundingClientRect().width, vw: innerWidth, sw: document.documentElement.scrollWidth, top: document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest('#synDlg') !== null }));
  let s = await p.st();
  check(tag + '：自選股頁提醒還沒連；「更多」→「自動同步」打 6 個數字就連上（視窗在最上面、沒有超出畫面）', /跟電腦還沒連/.test(w0) && wait6 === 'join' && t1.step === 'done' && t1.top && t1.w <= t1.vw && eq(s.codes, ['9101', '9102']) && s.conds.length === 1, { w0: w0.slice(0, 80), t1, s });
  await pg.locator('.syn-b [data-syn="x"]').click();
  await go('intel'); await pg.locator('[data-mstk="tab:cond"]').click(); await pg.clock.runFor(6000); await p.settle(); await pg.clock.runFor(6000);
  const body = () => pg.evaluate(() => ({ t: document.getElementById('mBody').innerText, rows: [...document.querySelectorAll('#mBody .m-st[data-mcode]')].map((x) => x.dataset.mcode), sw: document.getElementById('mBody').scrollWidth - document.getElementById('mBody').clientWidth }));
  let v = await body();
  check(tag + '：選股 →「我的條件」列出電腦存的那一組和股票（只有 9201 兩個條件都符合）', eq(v.rows, ['9201']) && /外投/.test(v.t) && /1 檔/.test(v.t) && /連過的裝置都是這一份/.test(v.t) && v.sw <= 1, v);
  // 複查抓到的：新增時換到空方又取消，要回到原本那一組（以前名字是原本的、名單卻是空方的）；改條件時不能換邊；那一排滑到哪留在哪
  await pg.locator('[data-mstk="cndn"]').click(); await pg.locator('[data-mstk="cnds:s"]').click(); await pg.evaluate(() => { [...document.querySelectorAll('.m-cndg')].filter((x) => x.textContent.includes('外資・投信') && x.getAttribute('aria-expanded') === 'false').forEach((x) => x.click()); });
  await pg.locator('[data-mstk="cndc:外資賣超"]').first().click(); const z1 = await body(); await pg.locator('[data-mstk="cndx"]').click(); const z2 = await body(); await pg.locator('[data-mstk="cnde"]').click(); const z3 = await pg.locator('[data-mstk^="cnds:"]').count(); await pg.locator('[data-mstk="cndx"]').click();
  check(tag + '：新增時換到空方又取消，回到原本那一組和它的名單；改條件時沒有多方／空方可以誤點', eq(z1.rows, ['9203']) && eq(z2.rows, ['9201']) && z3 === 0, { z1: z1.rows, z2: z2.rows, z3 });
  const zs = await pg.evaluate(() => { const c0 = wl.data.conds; wl.data.conds = c0.concat(Array.from({ length: 12 }, (_, i) => ({ n: '第' + i + '組的條件', side: 'b', c: ['外資買超'] }))); mRender(); const q = () => document.querySelector('#mBody .m-cnd'); q().scrollLeft = 300; const x0 = q().scrollLeft; document.getElementById('mBody')._html = ''; mRender(); const x1 = q().scrollLeft; wl.data.conds = c0; mRender(); return [x0, x1]; });
  check(tag + '：存了很多組、往右滑，重畫後留在原處', zs[0] > 0 && zs[1] === zs[0], zs);
  await pg.locator('[data-mstk="cndn"]').click();
  await pg.evaluate(() => { [...document.querySelectorAll('.m-cndg')].filter((x) => x.textContent.includes('外資・投信') && x.getAttribute('aria-expanded') === 'false').forEach((x) => x.click()); });
  await pg.locator('[data-mstk="cndc:外資買超"]').first().click(); v = await body();
  check(tag + '：「＋ 新增」點「外資買超」：馬上列出 2 檔，成交值大的在前', eq(v.rows, ['9201', '9202']), v);
  p.reply = '手機存的'; await pg.locator('[data-mstk="cndok"]').click(); await p.settle(); await a.poll();
  check(tag + '：手機存的，電腦自動有', (await a.st()).conds.includes('b:手機存的=外資買超'), await a.st());
  await a.page.evaluate(() => condPut('b', '手機存的', ['外資買超', '投信買超'])); await a.settle(); await p.poll(); await pg.clock.runFor(6000); v = await body();
  check(tag + '：電腦改了那一組，手機開著的名單跟著換', eq(v.rows, ['9201']) && /手機存的/.test(v.t), v);
  await pg.locator('[data-mstk="cndd"]').click(); await p.settle(); await a.poll(); s = await a.st();
  check(tag + '：手機刪掉（先問過），電腦也沒有了', p.dialogs.some((x) => /刪除「手機存的」/.test(x)) && eq(s.conds, ['b:外投=外資買超+投信買超']), { d: p.dialogs, s });
  // 2026-12-27 條件分頁：且／或／排除、技術篩選、量門檻塞在同一欄（後端每組最多 8 個字串、每個 40 字）：存上去再拿回來一字不差，手機照樣算、也能改
  const mix = await a.page.evaluate(() => { const x = sptNewX(); x.op.b = { '投信買超': 'x', '外資連買3天': 'o', '均線・多頭排列': 'o', '有地燈（1盞↑）': 'x', '大主力・主力連買10日': 'o' }; x.orN.b = 2; x.vol = 1; const s = ['外資買超', '投信買超']; condPut('b', '混合的', condPack(s, x, 'b')); const y = sptNewX(); y.op.b = x.op.b; y.orN.b = 2; y.tech = 'stu'; y.vol = 800; y.volBy = 'a'; const all = ['外資買超', '投信買超', '外資連買3天', '均線・多頭排列', '有地燈（1盞↑）', '大主力・主力連買10日', '投信連買3天', '主力連買3天', '指標・目前九尾狐']; const c = condPack(all, y, 'b'); condPut('b', '很多的', c); return { c, all: all.slice().sort(), x: JSON.stringify([Object.entries(y.op.b).sort(), y.orN.b, y.tech, y.vol, y.volBy]) }; });
  await a.settle(); await p.poll(); const pk = await pg.evaluate(() => { const x = condList().find((q) => q.n === '很多的'), u = condUnpack(x.c, 'b'); return { c: x.c, all: u.sel.slice().sort(), x: JSON.stringify([Object.entries(u.x.op.b).sort(), u.x.orN.b, u.x.tech, u.x.vol, u.x.volBy]) }; });
  check(tag + '：九個條件＋且或排除＋技術篩選＋量門檻：同步過去一字不差，每組不超過 8 個、每個 40 字', eq(pk.c, mix.c) && eq(pk.all, mix.all) && pk.x === mix.x && mix.c.length <= 8 && mix.c.every((s) => s.length <= 40), { mix, pk });
  await pg.evaluate(() => { mCnd.edit = false; mCndPick(condList().find((q) => q.n === '混合的')); mRender(); }); await pg.clock.runFor(400); v = await body();
  check(tag + '：電腦存的「外資買超、排除投信買超」：手機列的是扣掉投信買超的，上面寫「排除」和量門檻', eq(v.rows, ['9202']) && /排除/.test(v.t) && /當日量 1 張以上/.test(v.t) && v.sw <= 1, v);
  await pg.locator('[data-mstk="cnde"]').click(); await pg.locator('[data-mstk="cndo:投信買超"]').click(); v = await body(); const o1 = v.rows; await pg.locator('[data-mstk="cndv"]').click(); p.reply = '混合的'; await pg.locator('[data-mstk="cndok"]').click(); await p.settle(); await a.poll();
  check(tag + '：手機上按一下「排除」換回「且」、拿掉量門檻、存起來：名單馬上換，電腦也跟著（變回舊的存法，舊網頁看得懂）', eq(o1, ['9201']) && (await a.st()).conds.includes('b:混合的=外資買超+投信買超'), { o1, s: await a.st() });
  await a.page.evaluate(() => { condDel('b', '混合的'); condDel('b', '很多的'); }); await a.settle(); await p.poll();
  // 複查抓到的：資料還沒有不能寫成 0 檔、主力用哪一種看得到也切得動、竭盡照時間排、籌碼第一次沒讀到一分鐘後會再讀
  await a.page.evaluate(() => { condPut('b', '竭盡的', ['賣盤竭盡']); condPut('b', '外資', ['外資買超']); }); await a.settle(); await p.poll();
  const pickC = async (t) => { await pg.locator('.m-cnd [data-mstk^="cndl:"]', { hasText: t }).click(); await pg.clock.runFor(400); return body(); };
  const n0 = await pickC('竭盡的');
  check(tag + '：竭盡訊號還沒有資料：寫「還沒有資料、要等開盤」，不是 0 檔', /還沒有資料/.test(n0.t) && /要等開盤/.test(n0.t) && !/ 0 檔|沒有「每個條件都符合」/.test(n0.t), n0.t.slice(0, 400));
  const tk = await pg.evaluate(() => { const f = spkRows; spkRows = function(){ const R = f.apply(this, arguments); return Object.assign(R, { total: 2, k: 'xt', xc: true, no: [], pend: false, rows: [['9201', '10:29:01'], ['9202', '09:15:00']].map(([code, xt]) => ({ code, name: '測' + code, price: 50, pct: 1, mf: null, fi: 1, fst: 0, ti: 1, tst: 0, names: [], k: { xs: -1, xt } })) }); }; mRender(); const t = document.getElementById('mBody').innerText; spkRows = f; mRender(); return t; });
  check(tag + '：竭盡那幾個條件：每一檔寫幾點幾分、上面寫照時間排', /10:29 賣盤竭盡/.test(tk) && /剛發生的在最上面/.test(tk), tk.slice(0, 400));
  const m0 = await pickC('外資'); await pg.locator('[data-mstk="smain:mf"]').click(); await pg.clock.runFor(6000); const m1 = await pg.evaluate(() => ({ m: CHIP_MAIN, on: document.querySelector('[data-mstk="smain:mf"]').className, sort: /照成交值排/.test(document.getElementById('mBody').innerText) })); await pg.locator('[data-mstk="smain:bm"]').click();
  check(tag + '：主力用老師分點還是逐筆大單：這一頁看得到、切得動', /主力用/.test(m0.t) && m1.m === 'mf' && /on/.test(m1.on) && m1.sort, m1);
  const ag = await pg.evaluate(() => { const c = STK.a.chips, at = STK.a.at; STK.a.chips = null; STK.a.at = Date.now() - 61e3; const g = stkLoad; let seen = -1; stkLoad = function(){ seen = STK.a.at; }; mCndKick(); stkLoad = g; STK.a.chips = c; STK.a.at = at; return seen; });
  check(tag + '：籌碼那份第一次沒讀到：一分鐘後會再讀，不用等十分鐘', ag === 0, ag);
  if (process.env.SHOT){ await pg.screenshot({ path: process.env.SHOT + '/cond-' + phone.replace(/\W/g, '') + '.png' }); await pg.locator('[data-mstk="cnde"]').click(); await pg.screenshot({ path: process.env.SHOT + '/edit-' + phone.replace(/\W/g, '') + '.png' }); await pg.evaluate(() => synOpen()); await pg.screenshot({ path: process.env.SHOT + '/syn-' + phone.replace(/\W/g, '') + '.png' }); await pg.evaluate(() => synClose()); await pg.locator('[data-mstk="cndx"]').click(); }
  // 2026-12-27 手機、iPad 小地方：三個法人都看得到、盤勢監控不切字、搜尋的提示字不壓在麥克風下面、「更多」的名稱不折行、個股頁小表格不變成 …、☆ 選完馬上變 ★
  const cl = await pg.evaluate(() => { const f = spkRows; spkRows = function(){ return Object.assign(f.apply(this, arguments), { total: 1, no: [], pend: false, rows: [{ code: '9201', name: '測試', price: 50, pct: 1, mf: -23456, mst: -12, fi: -23456, fst: -12, ti: -12345, tst: -12, names: [], k: {} }] }); }; mRender(); const e = document.querySelector('#mBody .m-cndw'), o = { t: e.innerText, cut: e.scrollHeight - e.clientHeight }; spkRows = f; mRender(); return o; });
  check(tag + '：「我的條件」每一列的主力、外資、投信都看得到（沒有被 … 切掉）', /投信 -12,345（連賣12）$/.test(cl.t) && cl.cut <= 1, cl);
  await go('home'); const hm = await pg.evaluate(() => { otcStrengthLatest = { status: 'ok', ready: true, aboveMa20: false, aboveRefLow: false, tradeDate: '2026-12-16', price: 266.12, changePct: -1.23, ma20: 267.45, refLow: 266.88 }; mRender(); const c = document.querySelector('.m-pm'), i = document.getElementById('mSearchIn'), r = i.getBoundingClientRect(), z = r.width / i.offsetWidth; return { v: c.innerText.includes('第三根低點 266.88'), over: c.scrollWidth - c.clientWidth, txt: Math.round(r.right - parseFloat(getComputedStyle(i).paddingRight) * z), mic: Math.round(document.querySelector('.m-search .vmic').getBoundingClientRect().left) }; });
  check(tag + '：盤勢監控的字沒有超出右邊；搜尋框的字不會跑到 🎤 下面', hm.v && hm.over <= 0 && hm.txt <= hm.mic, hm);
  await go('more'); const mr = await pg.evaluate(() => [...document.querySelectorAll('.m-list button')].map((b) => [b.querySelector('span').getClientRects().length && Math.round(b.querySelector('span').offsetHeight / parseFloat(getComputedStyle(b.querySelector('span')).fontSize) * 10) / 10, b.scrollWidth - b.clientWidth]));
  check(tag + '：「更多」每一列的名稱只有一行、沒有超出去', mr.length >= 5 && mr.every((x) => x[0] < 2 && x[1] <= 0), mr);
  const vp = pg.viewportSize(), gd = {};
  await pg.evaluate(() => mOpenStock('9401', '測試股', 'daily'));
  for (const w of phone.startsWith('iPhone') ? [360, vp.width] : [vp.width]){ await pg.setViewportSize({ width: w, height: vp.height }); gd[w] = await pg.evaluate(() => [[885.5, 805], [1185, 1245]].map(([p, y]) => { mShell.stock.book = { status: 'ok', price: p, prevClose: y, open: y, high: p, low: y, volume: 123456, bids: [{ p }], asks: [{ p }] }; mStockPaintQuote(); return [...document.querySelectorAll('#msGrid b')].map((b) => b.textContent + (b.scrollWidth > b.clientWidth ? '…' : '')).join(' '); })); }
  check(tag + '：個股頁小表格每一格都放得下（漲跌、漲幅、六位數的總量）', Object.values(gd).every((x) => x[0] === '885.50 885.50 885.50 ▲80.50 +10.00 123,456 805.00 885.50 805.00 805.00' && x[1] === '1185 1185 1185 ▼60 -4.82 123,456 1245 1185 1245 1245'), gd);
  const stq = () => pg.evaluate(() => document.getElementById('msStar').textContent + (wlHas('9401') ? 1 : 0)), sr = [await stq()], star = () => pg.evaluate(() => mStockAct('star'));
  const calm = async () => { await p.settle(); await pg.waitForTimeout(250); };   // 等存好、裡面那張 K 線圖也讀到了，再做下一步
  const choose = async (q) => { for (let i = 0; i < 5; i++){ await star(); await pg.clock.runFor(1500); if (await pg.evaluate((x) => { const e = document.querySelector('#wlPick ' + x); if (e) e.click(); return !!e; }, q)) return; await pg.waitForTimeout(200); } };   // 選單開一陣子才選；機器忙的時候，前一頁捲動的事件晚到會把選單收掉，重開一次
  await choose('[data-wlpick]'); sr.push(await stq()); await calm();
  await star(); sr.push(await stq()); await calm(); await star(); await pg.evaluate(() => document.body.click()); sr.push(await stq());   // 再按＝移除；打開又取消
  p.reply = '新的組'; await choose('[data-wlpick="__new"]'); sr.push(await stq()); p.reply = null; await calm();
  await a.poll(); await a.page.evaluate(() => wlRemoveEverywhere('9401')); await a.settle(); await p.poll(); sr.push(await stq());   // 電腦那邊移除
  check(tag + '：個股頁的 ☆：選好分組馬上變 ★、再按移除變 ☆、取消不變、加到新分組也變 ★、電腦移除了跟著變 ☆', eq(sr, ['☆0', '★1', '☆0', '☆0', '★1', '☆0']), sr);
  await a.ctx.close(); await p.ctx.close();
}

(async () => {
  html = await renderHome();
  browser = await chromium.launch();
  const run = (n, f) => f().catch((e) => check(n + ' 跑完', false, String((e && e.stack) || e).slice(0, 700)));
  await Promise.all([run('甲乙', partA), run('時間差', partB), run('不掉資料', partD), run('兩個視窗', partE), run('換人', partF), run('iPhone', () => partC('iPhone 13', 'iPhone')), run('iPad', () => partC('iPad (gen 7)', 'iPad'))]);
  check('沒有網頁錯誤', errs.length === 0, errs);
  await browser.close();
  const bad = results.filter((r) => !r.ok);
  console.log('\n' + (results.length - bad.length) + '/' + results.length + ' 通過');
  process.exit(bad.length ? 1 : 0);
})();
