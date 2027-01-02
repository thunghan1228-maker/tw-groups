// 自選股「置頂」的本機檢查（2026-12-18）。
// 使用者（語音）：自選股裡每個分組的個股要能置頂到最上面，置頂的固定排最前面，不要再跟著排序（漲幅等即時欄位）亂跑。
// 做法：置頂清單存在 wl.data.settings 的 pins0..pins2（逗號隔開、整個代號裝箱、每個 key ≤50 字；後端 settings 只收 bool／數字／≤50 字字串、
// 最多 30 個 key，item 欄位有白名單、陣列會被丟）；全域以股票代號為單位；沒用到的 pinsK 要刪掉（空字串也占額度）。
// 檢查：資料層（裝箱、清理、容量、衝突重放、合併）、電腦自選股視窗（即時／持股損益／盤後籌碼／一頁看完 的排序、▲▼、📌 鈕）、
// 看盤版面（左上自選股分頁、中間清單、拖曳、右鍵）、手機（列順序、長按選單）、自動分組不受影響、假雲端（後端 sanitize 的 JS 版）來回之後還在、沒有 pageerror。
// 載入 src/index.js 產生的首頁，用 Playwright 當成正式站打開；所有 /api/** 預設回 {}，只攔自選股與報價（代號 9101～ 是編的）。
// 跑法：node build/assemble.js && node scripts/watch_pin_check.js      （要有 Playwright＋Chromium）
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const U = 'https://tw-groups.judystock.workers.dev/';
const KEY = 'pin-test-key-1';
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- 後端 HanStock watchlist_store.sanitize 的 JS 版（照 watchlist_store.py）：item 白名單、settings ≤30 個 key、字串截 50 字、陣列丟掉 ----
const CODE_RE = /^(?:[0-9A-Z]{4,6}|IDX_[0-9A-Z]{2,12})$/, GID_RE = /^[A-Za-z0-9_-]{1,24}$/, SKEY_RE = /^[A-Za-z0-9_]{1,30}$/;
function sanitize(data){
  const groups = [], used = new Set();
  (data.groups || []).forEach((raw, index) => {
    if (groups.length >= 20 || !raw || typeof raw !== 'object') return;
    let gid = String(raw.id || '').trim().slice(0, 24);
    if (!GID_RE.test(gid) || used.has(gid)){ gid = 'g' + (index + 1); while (used.has(gid)) gid += 'x'; }
    used.add(gid);
    const items = [], seen = new Set();
    for (const r of raw.items || []){
      if (!r || typeof r !== 'object') continue;
      const code = String(r.code || '').trim().slice(0, 16).toUpperCase();
      if (!CODE_RE.test(code) || seen.has(code) || items.length >= 200) continue;
      seen.add(code);
      const it = { code };
      const t = (v, n) => String(v || '').trim().slice(0, n);
      if (t(r.name, 20)) it.name = t(r.name, 20);
      if (t(r.note, 200)) it.note = t(r.note, 200);
      if (t(r.addedAt, 25)) it.addedAt = t(r.addedAt, 25);
      for (const k of ['above', 'below', 'cost', 'lots']){ const n = Number(r[k]); if (n > 0 && n < 1e7) it[k] = n; }
      if ([5, 10, 20].includes(parseInt(r.ma || 0, 10))) it.ma = parseInt(r.ma, 10);
      items.push(it);
    }
    groups.push({ id: gid, name: String(raw.name || '').trim().slice(0, 20) || '自選', items });
  });
  const settings = {};
  if (data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)){
    for (const [k, v] of Object.entries(data.settings)){
      if (Object.keys(settings).length >= 30 || !SKEY_RE.test(k)) continue;
      if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) settings[k] = v;
      else if (typeof v === 'string') settings[k] = v.slice(0, 50);
    }
  }
  const out = { groups, settings };   // conds（選股頁「我的條件」）：沒帶就不寫這一欄
  if (Array.isArray(data.conds)) out.conds = data.conds.filter((x) => x && x.n && Array.isArray(x.c) && x.c.length).slice(0, 60).map((x) => Object.assign({ n: String(x.n).slice(0, 30), side: x.side === 's' ? 's' : 'b', c: x.c.slice(0, 8) }, x.at ? { at: x.at } : {}));
  return out;
}
// 假雲端：load／save／409（baseVersion 不對）；onSave＝回 409 前讓測試改「別台電腦」的資料
function fakeCloud(initial){
  const st = { data: initial ? sanitize(initial) : null, version: initial ? 1 : 0, saves: 0, conflictNext: 0, onSave: null, log: [] };
  st.handle = async (route) => {
    const url = new URL(route.request().url()), body = JSON.parse(route.request().postData() || '{}');
    const json = (o, status) => route.fulfill({ status: status || 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (url.pathname.endsWith('/load')) return json({ status: 'ok', data: st.data || { groups: [], settings: {} }, version: st.version, updatedAt: null });
    st.saves++; st.log.push({ base: body.baseVersion, data: body.data });
    if (st.conflictNext > 0 || Number(body.baseVersion) !== st.version){
      st.conflictNext = Math.max(0, st.conflictNext - 1);
      if (st.onSave){ const f = st.onSave; st.onSave = null; f(st); }
      return json({ status: 'conflict', data: st.data || { groups: [], settings: {} }, version: st.version }, 409);
    }
    st.data = sanitize(body.data); st.version = Number(body.baseVersion) + 1;
    return json({ status: 'ok', data: st.data, version: st.version, updatedAt: 'x' });
  };
  return st;
}

async function newPage(browser, opt){
  opt = opt || {};
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1400, height: 900 }, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, opt.ctx));
  await ctx.addInitScript((kv) => { try { if (!sessionStorage.getItem('__seeded')){ Object.keys(kv).forEach((k) => localStorage.setItem(k, kv[k])); sessionStorage.setItem('__seeded', '1'); } } catch (_) {} }, opt.ls || {});
  await ctx.clock.install({ time: new Date('2026-12-17T10:30:00Z') });   // 固定時鐘（18:30 台北、盤後）：不受今天是不是盤中影響
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  const html = await renderHome();
  await page.route((u) => u.origin + u.pathname === U, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  await page.route('**/api/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  if (opt.cloud) await page.route('**/api/watchlist/*', opt.cloud.handle);
  await page.route('**/api/watch-quotes**', (r) => {
    const codes = (new URL(r.request().url()).searchParams.get('codes') || '').split(',');
    const quotes = {};
    codes.forEach((c) => { const q = (opt.quotes || {})[c]; if (q) quotes[c] = Object.assign({ name: '測' + c, change: 0, volume: 1000, limitUp: false, limitDown: false }, q); });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ quotes }) });
  });
  await page.goto(U, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal{display:none !important}' });
  await page.waitForFunction(() => typeof openWatchPanel === 'function' && typeof wl === 'object' && typeof wlSetPinned === 'function', null, { timeout: 20000 });
  return { ctx, page, errs };
}
const settle = (page) => page.waitForFunction(() => !wl.busy && !wl.dirty, null, { timeout: 10000 });

(async () => {
  const browser = await chromium.launch();
  const allErrs = [];
  const mk = (code, extra) => Object.assign({ code, addedAt: '2026-12-01' }, extra || {});
  // 兩組：g1「自選」9101～9105、g2「觀察」9103、9106；自動分組 ma20（9101、9102）：自動分組不套置頂
  const seed = () => ({ groups: [{ id: 'g1', name: '自選', items: ['9101', '9102', '9103', '9104', '9105'].map((c) => mk(c)) }, { id: 'g2', name: '觀察', items: [mk('9103'), mk('9106')] }, { id: 'ma20', name: '📊 均線分數前 20 名', items: [mk('9102'), mk('9101')] }], settings: { sfMig: 2, rmGroups1125: 1 } });
  const quotes = { 9101: { price: 10, changePercent: 1 }, 9102: { price: 20, changePercent: 5 }, 9103: { price: 30, changePercent: -2 }, 9104: { price: 40, changePercent: 3 }, 9105: { price: 50, changePercent: 0.5 }, 9106: { price: 60, changePercent: 9 } };
  const lsFor = (data, extra) => Object.assign({ watchData: JSON.stringify({ data, version: 0 }), watchSort: 'manual', watchView: 'live', watchActive: 'g1' }, extra || {});
  const rows = (page) => page.evaluate(() => [...document.querySelectorAll('#wlTable tr[data-code]')].map((tr) => tr.dataset.code));
  const pinsOf = (page) => page.evaluate(() => wlPinsOf(wl.data));
  const rawPins = (page) => page.evaluate(() => Object.keys(wl.data.settings).filter((k) => /^pins/.test(k)).sort().map((k) => [k, wl.data.settings[k]]));

  // ================= A. 資料層（沒有同步碼）=================
  {
    const { ctx, page, errs } = await newPage(browser, { ls: lsFor(seed()), quotes });
    const r = await page.evaluate(() => {
      const out = {};
      out.none = wlPinsOf(wl.data);
      out.setA = wlSetPinned('9103', true); out.setB = wlSetPinned('9105', true);
      out.after2 = wlPinsOf(wl.data);                                   // 新置頂的排最前面：9105、9103
      out.raw = Object.keys(wl.data.settings).filter((k) => /^pins/.test(k)).map((k) => [k, wl.data.settings[k]]);
      out.reject = wlSetPinned('9999', true);                           // 不在任何自己的分組：不能置頂
      out.autoOnly = wlSetPinned('9101', true) && wlPinsOf(wl.data).includes('9101');   // 9101 在 g1：可以
      wlSetPinned('9101', false);
      const g1 = wl.data.groups[0];
      out.moved = (wlPinStep('9103', -1, g1), wlPinsOf(wl.data));        // 9103 往上一格（置頂清單 9105、9103 → 9103、9105）
      out.top = [wlPinStep('9103', -1, g1), wlPinsOf(wl.data)];          // 已經在最上面：回 false、沒動
      out.bottom = [wlPinStep('9105', 1, g1), wlPinsOf(wl.data)];        // 已經在最下面：回 false、沒動
      out.moved2 = (wlPinMove('9103', null), wlPinsOf(wl.data));         // 9103 放最後 → 9105、9103
      out.moved3 = (wlPinMove('9103', '9105'), wlPinsOf(wl.data));       // 9103 放到 9105 前面 → 9103、9105
      wlSetPinned('9105', true);                                         // 已經置頂：再置頂＝移到最前面，不重複 → 9105、9103
      out.noDup = wlPinsOf(wl.data);
      wlSetPinned('9103', false); wlSetPinned('9105', false);
      // 只在自動分組裡的股票（9199）不能置頂
      wl.data.groups.find((x) => x.id === 'ma20').items.push({ code: '9199' });
      out.autoOnlyWhy = wlPinCanAdd('9199'); out.autoOnlySet = wlSetPinned('9199', true); out.autoOnlyPins = wlPinsOf(wl.data);
      out.clean = Object.keys(wl.data.settings).filter((k) => /^pins/.test(k));
      return out;
    });
    check('資料層：一開始沒有置頂', same(r.none, []), r.none);
    check('資料層：新置頂的排最前面（先 9103 再 9105 → 9105、9103）、settings 存成 pins0 一個 key', r.setA && r.setB && same(r.after2, ['9105', '9103']) && same(r.raw, [['pins0', '9105,9103']]), { a: r.after2, raw: r.raw });
    check('資料層：不在任何自己分組裡的代號不能置頂', r.reject === false, r.reject);
    check('資料層：置頂清單裡調順序（往上一格、放最後、放到某檔前面），已置頂再置頂不重複', same(r.moved, ['9103', '9105']) && same(r.top, [false, ['9103', '9105']]) && same(r.bottom, [false, ['9103', '9105']]) && same(r.moved2, ['9105', '9103']) && same(r.moved3, ['9103', '9105']) && same(r.noDup, ['9105', '9103']), { m: r.moved, t: r.top, b: r.bottom, m2: r.moved2, m3: r.moved3, nd: r.noDup });
    check('資料層：全部取消後 pins 的 key 一個都不留（不是留空字串）', same(r.clean, []), r.clean);
    check('資料層：只在自動分組（📊）裡的 9199 不能置頂（wlPinCanAdd 有原因、wlSetPinned 回 false、清單沒有它）', !!r.autoOnlyWhy && r.autoOnlySet === false && same(r.autoOnlyPins, []), { why: r.autoOnlyWhy, set: r.autoOnlySet, pins: r.autoOnlyPins });
    // 讀取很寬鬆：大小寫、空白、重複、亂字、非字串的 key 都不會壞
    const tol = await page.evaluate(() => ({
      messy: wlPinsOf({ settings: { pins0: ' 9101, 9102 ,abc,9101,91,ab12', pins1: 5, pins2: '9103' } }),
      noSettings: [wlPinsOf({}), wlPinsOf(null), wlPinsOf({ settings: [] })],
      extraKey: wlPinsOf({ settings: { pins3: '9109' } }),
    }));
    check('資料層：wlPinsOf 讀得寬鬆（去空白、轉大寫、去重複、丟掉亂字與非字串、不讀 pins3）', same(tol.messy, ['9101', '9102', 'AB12', '9103']) && same(tol.noSettings, [[], [], []]) && same(tol.extraKey, []), tol);
    // 裝箱邊界：3 個 4 位數＋6 個 5 位數＝剛好 50 字放得進 1 個 key；再多 1 檔就要開第 2 個 key
    const pk = await page.evaluate(() => { const l = ['9101', '9102', '9103', '91041', '91051', '91061', '91071', '91081', '91091']; return { one: wlPinPack(l), two: wlPinPack(l.concat('9110')) }; });
    check('容量：剛好 50 字（3 個 4 位數＋6 個 5 位數）放進 1 個 key；多 1 檔就開第 2 個 key', pk.one.length === 1 && pk.one[0].length === 50 && pk.two.length === 2 && pk.two[0].length <= 50, pk);
    // ▲▼ 只算「這一組看得到的」置頂：置頂清單 9103、9106（只在觀察組）、9101；在「自選」組看得到 9103、9101 → 9103 按 ▼ 要越過 9101（不是被隱形的 9106 吃掉）
    const hid = await page.evaluate(() => {
      wlMutate((d) => { wlPinWrite(d, ['9103', '9106', '9101']); });
      const g1 = wl.data.groups[0], vis = () => wlPinsOf(wl.data).filter((c) => g1.items.some((i) => i.code === c));
      const before = vis(), ok = wlPinStep('9103', 1, g1), after = vis(), all = wlPinsOf(wl.data);
      const q = wl.dirty, none = wlPinStep('9103', 1, g1);   // 9103 已經是這組看得到的最後一檔：沒有鄰居、不能動，也不能排進同步
      return { before, ok, after, all, none, q0: q, q1: wl.dirty };
    });
    check('▲▼：只跟這一組看得到的置頂股換（隱形的別組置頂不算）；沒鄰居就不動', same(hid.before, ['9103', '9101']) && hid.ok === true && same(hid.after, ['9101', '9103']) && hid.none === false && hid.q0 === hid.q1, hid);
    // 容量：代號裝箱、每個 key ≤ 50 字、整個代號不切半、滿了拒絕
    const cap = await page.evaluate(() => {
      const codes = []; for (let i = 0; i < 40; i++) codes.push(String(9200 + i));
      wl.data.groups[0].items = codes.map((c) => ({ code: c })); wl.data.groups[1].items = [];
      const msgs = []; const orig = window.showToast; window.showToast = (m) => { msgs.push(m); };
      let ok = 0; for (const c of codes){ if (wlSetPinned(c, true)) ok++; }
      window.showToast = orig;
      const keys = Object.keys(wl.data.settings).filter((k) => /^pins/.test(k)).sort();
      return { ok, keys, lens: keys.map((k) => wl.data.settings[k].length), pins: wlPinsOf(wl.data).length, bad: wlPinsOf(wl.data).some((c) => !/^\d{4}$/.test(c)), msgs: msgs.length, msg: msgs[0] || '' };
    });
    check('容量：4 位數代號最多置頂 3 個 key（每個 ≤50 字，一個 10 檔）＝30 檔、滿了拒絕並提示、沒有半截代號', cap.ok === 30 && cap.pins === 30 && cap.keys.length === 3 && cap.lens.every((n) => n <= 50) && !cap.bad && cap.msgs === 10 && /太多/.test(cap.msg), cap);
    allErrs.push(...errs); await ctx.close();
  }

  // ================= B. 電腦自選股視窗：排序、置頂區、▲▼、📌 鈕、各檢視 =================
  {
    const data = seed(); data.settings.pins0 = '9104,9101';
    const { ctx, page, errs } = await newPage(browser, { ls: lsFor(data), quotes });
    await page.evaluate(() => openWatchPanel());
    await page.waitForSelector('#wlTable tr[data-code]');
    check('視窗（手動排序）：置頂的 9104、9101 排最前面（照置頂清單順序），其餘照原順序 9102、9103、9105', same(await rows(page), ['9104', '9101', '9102', '9103', '9105']), await rows(page));
    // 排序成漲跌幅：9102(5) 9104(3) 9101(1) 9105(.5) 9103(-2)；置頂的仍固定最前面、不跟排序跑
    await page.evaluate(() => { wlPickSort('pct'); });
    check('視窗（排序＝漲跌幅 由大到小）：置頂 9104、9101 固定最前面，其餘 9102、9105、9103 照漲幅排', same(await rows(page), ['9104', '9101', '9102', '9105', '9103']), await rows(page));
    await page.evaluate(() => { wlPickSort('pct'); });   // 再按一次＝由小到大
    check('視窗（排序＝漲跌幅 由小到大）：置頂的位置不變', same(await rows(page), ['9104', '9101', '9103', '9105', '9102']), await rows(page));
    // 報價更新（15 秒一次的重畫）：價格變了，置頂列順序不變
    await page.evaluate(() => { wl.extra = Object.assign({}, wl.extra, { 9101: { price: 99, changePercent: 9.9, change: 9 }, 9104: { price: 1, changePercent: -9, change: -1 } }); renderWatchTable(); });
    check('視窗：報價更新重畫之後置頂列順序不變', same((await rows(page)).slice(0, 2), ['9104', '9101']), await rows(page));
    // 📌 鈕
    const btn = await page.evaluate(() => ({ pinnedOn: [...document.querySelectorAll('#wlTable tr[data-code] .wl-pinb.on')].map((b) => b.closest('tr').dataset.code), all: document.querySelectorAll('#wlTable tr[data-code] .wl-pinb').length, cls: [...document.querySelectorAll('#wlTable tr.wl-pinned')].map((tr) => tr.dataset.code) }));
    check('視窗：每列名稱前有 📌 鈕；置頂的亮著、列有 wl-pinned 底色', btn.all === 5 && same(btn.pinnedOn, ['9104', '9101']) && same(btn.cls, ['9104', '9101']), btn);
    await page.evaluate(() => { wlPickSort('manual'); });
    await page.evaluate(() => { window.__oc = 0; const o = window.openStockChart; window.openStockChart = function(){ window.__oc++; return o.apply(this, arguments); }; });
    await page.click('#wlTable tr[data-code="9103"] .wl-pinb');
    await page.waitForTimeout(150);
    check('視窗：按 📌 沒有開 K 線視窗', await page.evaluate(() => window.__oc === 0), await page.evaluate(() => window.__oc));
    check('視窗：按 9103 的 📌 → 置頂在最前面（9103、9104、9101）、本機存下 pins0、沒有被當成 ▲▼ 或開 K 線', same((await rows(page)).slice(0, 3), ['9103', '9104', '9101']) && same(await pinsOf(page), ['9103', '9104', '9101']) && await page.evaluate(() => JSON.stringify(wl.data.groups[0].items.map((x) => x.code)) === '["9101","9102","9103","9104","9105"]'), { rows: await rows(page), pins: await pinsOf(page) });
    await page.click('#wlTable tr[data-code="9103"] .wl-pinb');
    await page.waitForTimeout(150);
    check('視窗：再按一次 📌 → 取消置頂', same(await pinsOf(page), ['9104', '9101']) && same((await rows(page)).slice(0, 2), ['9104', '9101']), await pinsOf(page));
    // ▲▼（手動排序）：置頂列在置頂清單裡移；沒置頂的列跳過置頂列跟沒置頂的換
    await page.click('#wlTable tr[data-code="9104"] [data-op="down"]');
    await page.waitForTimeout(150);
    check('▲▼：置頂的 9104 按 ▼ → 只在置頂清單裡往下一格（9101、9104）、這組的順序（g.items）不動', same(await pinsOf(page), ['9101', '9104']) && await page.evaluate(() => JSON.stringify(wl.data.groups[0].items.map((x) => x.code)) === '["9101","9102","9103","9104","9105"]'), { pins: await pinsOf(page) });
    await page.click('#wlTable tr[data-code="9102"] [data-op="up"]');
    await page.waitForTimeout(150);
    // 9102 在 g.items 裡的上一個是 9101（置頂）→ 跳過它，往前沒有沒置頂的 → 沒動
    check('▲▼：沒置頂的 9102 按 ▲：上一個（9101）是置頂的、跳過去、前面沒有別的沒置頂的 → 不動', await page.evaluate(() => JSON.stringify(wl.data.groups[0].items.map((x) => x.code)) === '["9101","9102","9103","9104","9105"]'), await page.evaluate(() => wl.data.groups[0].items.map((x) => x.code)));
    await page.click('#wlTable tr[data-code="9103"] [data-op="down"]');
    await page.waitForTimeout(150);
    check('▲▼：沒置頂的 9103 按 ▼：下一個（9104）是置頂的、跳過去跟 9105 換位置（g.items 變 9101、9102、9105、9104、9103）', await page.evaluate(() => JSON.stringify(wl.data.groups[0].items.map((x) => x.code)) === '["9101","9102","9105","9104","9103"]'), await page.evaluate(() => wl.data.groups[0].items.map((x) => x.code)));
    // 其他檢視：持股損益、盤後籌碼、一頁看完 都置頂的先、都有 📌 鈕
    for (const v of ['pnl', 'chips', 'digest']){
      await page.evaluate((view) => { wl.view = view; wl.sortPnl = wl.sortChips = wl.sortDigest = 'manual'; if (view === 'digest'){ wlDg = { key: wlCheckupCodes().join(','), data: { status: 'ok', rows: [], pending: [] }, at: Date.now(), loading: false, error: '', byCode: {}, round: 0, timer: null }; } renderWatch(); }, v);
      await page.waitForSelector('#wlTable tr[data-code]', { timeout: 5000 }).catch(() => {});
      const rr = await rows(page), pb = await page.evaluate(() => document.querySelectorAll('#wlTable tr[data-code] .wl-pinb').length);
      check('視窗（' + v + ' 檢視）：置頂的 9101、9104 排最前面、每列有 📌 鈕', same(rr.slice(0, 2), ['9101', '9104']) && pb === rr.length && rr.length === 5, { rr, pb });
    }
    await page.evaluate(() => { wl.view = 'live'; renderWatch(); });
    // 排序鍵＝損益（pnl 檢視）時置頂也固定
    await page.evaluate(() => { wl.view = 'pnl'; wl.sortPnl = 'pct'; renderWatch(); });
    check('視窗（持股損益 排序＝漲跌幅）：置頂的仍在最前面', same((await rows(page)).slice(0, 2), ['9101', '9104']), await rows(page));
    await page.evaluate(() => { wl.view = 'live'; wl.sortPnl = 'manual'; renderWatch(); });
    // 自動分組：不套置頂、沒有 📌 鈕、名次順序不變
    await page.evaluate(() => { wl.active = 'ma20'; renderWatch(); });
    const au = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#wlTable tr[data-code]')].map((tr) => tr.dataset.code), pb: document.querySelectorAll('#wlTable .wl-pinb').length, cls: document.querySelectorAll('#wlTable tr.wl-pinned').length }));
    check('自動分組（📊 均線分數前 20 名）：不套置頂（名次 9102、9101 不變）、沒有 📌 鈕', same(au.rows, ['9102', '9101']) && au.pb === 0 && au.cls === 0, au);
    // 融資斷頭（mcl）檢視：不會壞
    await page.evaluate(() => { wl.active = 'g1'; wl.view = 'mcl'; renderWatch(); });
    await page.waitForTimeout(200);
    const mc = await page.evaluate(() => {
      window.mclLiveRow = (r) => r; window.mclRowHtml = (r) => '<tr data-mrow="' + r.code + '"></tr>'; window.mclTheadHtml = () => ''; window.mclSortFn = () => () => 0; window.mclRowExtras = () => {}; window.wlMclFetch = () => {};
      const g = wl.data.groups[0], codes = g.items.map((i) => i.code);
      wlMcl.key = codes.slice().sort().join(','); wlMcl.data = { status: 'ok', date: '2026-12-17', rows: codes.map((c) => ({ code: c })) };
      const order = (html) => [...html.matchAll(/data-mrow="(\d+)"/g)].map((m) => m[1]);
      const own = order(wlMclHtml(g));
      const ag = { id: 'ma20', name: 'x', items: [{ code: '9102' }, { code: '9101' }, { code: '9104' }] };
      wlMcl.key = ag.items.map((i) => i.code).sort().join(','); wlMcl.data = { status: 'ok', date: '2026-12-17', rows: ag.items.map((i) => ({ code: i.code })) };
      return { own, auto: order(wlMclHtml(ag)) };
    });
    check('視窗（融資斷頭 檢視）：置頂的 9101、9104（置頂清單現在的順序）排最前面；自動分組不套置頂', same(mc.own.slice(0, 2), ['9101', '9104']) && mc.own.length === 5 && same(mc.auto, ['9102', '9101', '9104']), mc);
    // 自動分組在 持股損益／盤後籌碼／一頁看完：不套置頂、沒有 📌 鈕（置頂的 9101 在名次第 2 也不能跑到第 1）
    for (const v of ['pnl', 'chips', 'digest']){
      await page.evaluate((view) => { wl.active = 'ma20'; wl.view = view; wl.sortPnl = wl.sortChips = wl.sortDigest = 'manual'; if (view === 'digest'){ wlDg = { key: wlCheckupCodes().join(','), data: { status: 'ok', rows: [], pending: [] }, at: Date.now(), loading: false, error: '', byCode: {}, round: 0, timer: null }; } renderWatch(); }, v);
      await page.waitForSelector('#wlTable tr[data-code]', { timeout: 5000 }).catch(() => {});
      const ar = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#wlTable tr[data-code]')].map((tr) => tr.dataset.code), pb: document.querySelectorAll('#wlTable .wl-pinb').length, cls: document.querySelectorAll('#wlTable tr.wl-pinned').length }));
      check('自動分組（' + v + ' 檢視）：不套置頂（名次 9102、9101 不變）、沒有 📌 鈕', same(ar.rows, ['9102', '9101']) && ar.pb === 0 && ar.cls === 0, ar);
    }
    await page.evaluate(() => { wl.active = 'g1'; wl.view = 'live'; renderWatch(); });
    // 盤後籌碼有資料的列（第二種列樣板）：置頂的列有 wl-pinned、📌 亮著
    await page.evaluate(() => { wl.view = 'chips'; wl.sortChips = 'manual'; wlCk.byCode = { 9101: { close: 100, chgPct: 1, chip: {}, hiLen: 3, date: '2026-12-17' }, 9104: { close: 40, chgPct: 3, chip: {}, hiLen: 1, date: '2026-12-17' }, 9102: { close: 20, chgPct: 5, chip: {}, hiLen: 1, date: '2026-12-17' } }; renderWatch(); });
    await page.waitForSelector('#wlTable tr[data-code]', { timeout: 5000 }).catch(() => {});
    const cd = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#wlTable tr[data-code]')].map((tr) => tr.dataset.code), cls: [...document.querySelectorAll('#wlTable tr.wl-pinned')].map((tr) => tr.dataset.code), on: [...document.querySelectorAll('#wlTable .wl-pinb.on')].map((b) => b.closest('tr').dataset.code), wide: document.querySelectorAll('#wlTable tr[data-code="9101"] td').length > 6 }));
    check('視窗（盤後籌碼，有資料的列）：置頂的 9101、9104 在最前面、有 wl-pinned 底色、📌 亮著', same(cd.rows.slice(0, 2), ['9101', '9104']) && same(cd.cls, ['9101', '9104']) && same(cd.on, ['9101', '9104']) && cd.wide, cd);
    await page.evaluate(() => { wl.view = 'live'; wlCk.byCode = {}; renderWatch(); });
    // 持股損益：打一半的成本／張數，按 📌 之後還在（整頁重畫前先收下草稿）
    await page.evaluate(() => { wl.view = 'pnl'; wl.sortPnl = 'manual'; wl.editing = { gid: 'g1', code: '9102' }; wl.editDraft = null; renderWatch(); });
    await page.waitForSelector('#wlEditCost', { timeout: 5000 });
    await page.fill('#wlEditCost', '12.5'); await page.fill('#wlEditLots', '3');
    await page.click('#wlTable tr[data-code="9105"] .wl-pinb');
    await page.waitForTimeout(250);
    const dr = await page.evaluate(() => ({ cost: (document.getElementById('wlEditCost') || {}).value, lots: (document.getElementById('wlEditLots') || {}).value, pins: wlPinsOf(wl.data) }));
    check('視窗（持股損益）：正在打成本／張數時按別檔的 📌 → 打到一半的數字還在、置頂也成功', dr.cost === '12.5' && dr.lots === '3' && dr.pins[0] === '9105', dr);
    await page.evaluate(() => { wlSetPinned('9105', false); wl.editing = null; wl.editDraft = null; wl.view = 'live'; renderWatch(); });
    allErrs.push(...errs); await ctx.close();
  }

  // ================= C. 同步（假雲端）：存回來還在、不被截斷；取消後不留空字串；衝突重放；清理；合併 =================
  {
    const data = seed();
    const cloud = fakeCloud(data);
    const { ctx, page, errs } = await newPage(browser, { cloud, ls: lsFor(data, { watchKey: KEY }), quotes });
    await page.evaluate(() => openWatchPanel());
    await page.waitForFunction(() => wl.syncedAt, null, { timeout: 10000 });
    await page.evaluate(() => { wlSetPinned('9101', true); wlSetPinned('9102', true); wlSetPinned('9104', true); });
    await settle(page);
    check('同步：置頂存到雲端、後端 sanitize 之後還在（pins0＝9104,9102,9101）、每個 key ≤50 字、item 上沒有多出欄位', same(await pinsOf(page), ['9104', '9102', '9101']) && same(cloud.data.settings.pins0, '9104,9102,9101') && cloud.data.groups[0].items.every((it) => Object.keys(it).every((k) => ['code', 'addedAt', 'name', 'note'].includes(k))), { p: await pinsOf(page), c: cloud.data.settings });
    // 取消到剩一檔：pins1/pins2 不能留空字串
    await page.evaluate(() => { for (let i = 0; i < 0; i++); const codes = []; for (let i = 0; i < 14; i++) codes.push(String(9300 + i)); wl.data.groups[0].items.push(...codes.map((c) => ({ code: c }))); wlMutate((d) => { wlPinWrite(d, wlPinsOf(d).concat(codes)); }); });
    await settle(page);
    const many = Object.keys(cloud.data.settings).filter((k) => /^pins/.test(k)).sort();
    await page.evaluate(() => { wlMutate((d) => { wlPinWrite(d, ['9104']); }); });
    await settle(page);
    const few = Object.keys(cloud.data.settings).filter((k) => /^pins/.test(k)).sort();
    check('同步：置頂多時用到 pins0、pins1；縮到 1 檔後雲端只剩 pins0（pins1 不是空字串、是不存在）', many.length >= 2 && same(few, ['pins0']) && cloud.data.settings.pins0 === '9104', { many, few, c: cloud.data.settings });
    // 衝突重放：別台在這台送出前也置頂了 9106（g2 裡）；這台置頂 9105 → 最終兩檔都在
    await page.evaluate(() => { wlMutate((d) => { wlPinWrite(d, []); }); });
    await settle(page);
    cloud.onSave = (st) => { st.data.settings.pins0 = '9106'; st.version++; };
    cloud.conflictNext = 1;
    await page.evaluate(() => { wlSetPinned('9105', true); });
    await settle(page);
    check('同步：衝突（別台剛置頂了 9106）→ 這台的置頂在最新資料上重放，兩檔都在（9105 在前）', same(await pinsOf(page), ['9105', '9106']) && same(cloud.data.settings.pins0, '9105,9106'), { p: await pinsOf(page), c: cloud.data.settings.pins0 });
    // 刪除個股：從分組刪掉、置頂跟著清掉（沒有在任何自己的分組裡了）
    await page.evaluate(() => { wlMutate((d) => { const g = d.groups.find((x) => x.id === 'g1'); g.items = g.items.filter((it) => it.code !== '9105'); }); });
    await settle(page);
    check('刪除：從自選刪掉 9105 → 置頂也清掉（9106 還在觀察組，留著）', same(await pinsOf(page), ['9106']) && cloud.data.settings.pins0 === '9106', { p: await pinsOf(page), c: cloud.data.settings.pins0 });
    // 移到別組：仍置頂（全域以代號為單位）
    await page.evaluate(() => { wlMutate((d) => { const a = d.groups.find((x) => x.id === 'g1'), b = d.groups.find((x) => x.id === 'g2'); b.items = b.items.filter((x) => x.code !== '9106'); a.items.push({ code: '9106' }); }); });
    await settle(page);
    check('搬移：9106 從觀察組搬到自選組 → 還是置頂', same(await pinsOf(page), ['9106']), await pinsOf(page));
    // 只在自動分組裡的股票：不算（清掉）
    await page.evaluate(() => { wlMutate((d) => { d.groups.find((x) => x.id === 'ma20').items.push({ code: '9199' }); wlPinWrite(d, ['9199', '9106']); }); });
    await settle(page);
    check('清理：只在自動分組裡的股票不能置頂（9199 被清掉、9106 留著）', same(await pinsOf(page), ['9106']), await pinsOf(page));
    // 暫時沒有任何股票（空資料）時不把置頂洗光
    const keep = await page.evaluate(() => { const g = JSON.parse(JSON.stringify(wl.data)); wl.data.groups.forEach((x) => { x.items = []; }); wlNormalize(); const kept = wlPinsOf(wl.data); wl.data = g; wlNormalize(); return kept; });
    check('清理：整份暫時沒有股票（空資料）時，不會把置頂洗光', same(keep, ['9106']), keep);
    // ▲▼ 在衝突重放下不會多挪：置頂 9104、9102、9101；按 9104 ▼（先換到 9102 後面），送出前又按 9101 ▲（換到 9104 前面）；別台同時在最前面加了 9106
    await page.evaluate(() => { wlMutate((d) => { d.groups.find((x) => x.id === 'g1').items = ['9101', '9102', '9103', '9104', '9105', '9106'].map((c) => ({ code: c })); wlPinWrite(d, ['9104', '9102', '9101']); }); });
    await settle(page);
    cloud.onSave = (st) => { st.data.settings.pins0 = '9106,9104,9102,9101'; st.version++; };
    cloud.conflictNext = 1;
    await page.evaluate(() => { const g = wl.data.groups[0]; wlPinStep('9104', 1, g); wlPinStep('9101', -1, g); });   // 第一個送出去的時候，第二個排在後面
    await settle(page);
    check('同步：衝突重放下 ▲▼ 不會多挪（兩個動作各只做一次：9106、9102、9101、9104）', same(await pinsOf(page), ['9106', '9102', '9101', '9104']) && cloud.data.settings.pins0 === '9106,9102,9101,9104', { p: await pinsOf(page), c: cloud.data.settings.pins0 });
    // 拖曳（放到某檔前面）在衝突重放下也一樣
    cloud.onSave = (st) => { st.data.settings.pins0 = '9106,9102,9101,9104'; st.version++; };
    cloud.conflictNext = 1;
    await page.evaluate(() => { wlPinMove('9104', '9102'); wlPinMove('9101', '9104'); });
    await settle(page);
    check('同步：衝突重放下「放到某檔前面」也只做一次（9106、9101、9104、9102）', same(await pinsOf(page), ['9106', '9101', '9104', '9102']), await pinsOf(page));
    // 使用者自己把全部股票都刪光：置頂也一起清掉；再把同一檔加回來不會是置頂的
    await page.evaluate(() => { wlMutate((d) => { d.groups.forEach((g) => { g.items = []; }); }); });
    await settle(page);
    const emptied = await pinsOf(page), rawEmpty = await rawPins(page);
    await page.evaluate(() => { wlMutate((d) => { d.groups[0].items.push({ code: '9101' }); }); });
    await settle(page);
    check('刪光：使用者刪光所有股票 → 置頂清單清空（沒有留空字串）；再加回 9101 不會是置頂', same(emptied, []) && same(rawEmpty, []) && same(await pinsOf(page), []) && !cloud.data.settings.pins0, { emptied, rawEmpty, back: await pinsOf(page), c: cloud.data.settings });
    allErrs.push(...errs); await ctx.close();
  }

  // ================= D. 設同步碼時合併本機與雲端：本機的置頂也帶上去 =================
  {
    const local = seed(); local.settings.pins0 = '9102';
    const cloudData = { groups: [{ id: 'g1', name: '自選', items: [mk('9101'), mk('9105')] }], settings: { pins0: '9105' } };
    const cloud = fakeCloud(cloudData);
    const { ctx, page, errs } = await newPage(browser, { cloud, ls: lsFor(local), quotes });
    const r = await page.evaluate(async () => { const t = wlEmpty(); t.groups = [{ id: 'g1', name: '自選', items: [{ code: '9101' }, { code: '9105' }] }]; t.settings = { pins0: '9105' }; wlMergeInto(t, wl.data); return { pins: wlPinsOf(t), codes: t.groups.map((g) => g.items.map((x) => x.code)) }; });
    check('合併（設同步碼）：本機的置頂 9102 併進雲端的（雲端 9105 在前）', same(r.pins, ['9105', '9102']), r);
    const r2 = await page.evaluate(() => { const t = wlEmpty(); t.groups = [{ id: 'g1', name: '自選', items: [{ code: '9101' }, { code: '9102' }] }]; t.settings = { pins0: '9102,9101' }; const s = wlEmpty(); s.groups = [{ id: 'g1', name: '自選', items: [{ code: '9101' }, { code: '9102' }] }]; s.settings = { pins0: '9101,9103,9102' }; wlMergeInto(t, s); return wlPinsOf(t); });
    check('合併：兩邊都置頂的不重複（雲端 9102、9101，本機 9101、9103、9102 → 9102、9101、9103）', same(r2, ['9102', '9101', '9103']), r2);
    allErrs.push(...errs); await ctx.close();
  }

  // ================= E0. 沒有同步碼、第一次置頂就在別的畫面（這裡用 wlSetPinned，等同自選股視窗／右鍵／手機）→ 看盤版面要馬上重畫 =================
  {
    const { ctx, page, errs } = await newPage(browser, { ls: lsFor(seed()), quotes });
    await page.evaluate(async () => { openXqBoard({}); xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; xqb.wsort = null; xqb.list = 'mine'; await xqbRenderQuote(); xqbRenderList(); });
    await page.waitForSelector('#xqbQuote .xqb-row[data-xqb-code]', { timeout: 10000 });
    await page.evaluate(() => { wlSetPinned('9103', true); });
    const e0 = await page.evaluate(() => ({ q: [...document.querySelectorAll('#xqbQuote .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode), m: [...document.querySelectorAll('#xqbRows .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode) }));
    check('看盤版面：第一次置頂（還沒有任何變更過）也馬上重畫（左上分頁、中間清單都是 9103 在最前面）', e0.q[0] === '9103' && e0.m[0] === '9103', e0);
    // 重新整理之後置頂還在（存在本機）
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof wl === 'object' && typeof wlPinsOf === 'function', null, { timeout: 20000 });
    check('重新整理之後置頂還在（本機存檔）', same(await pinsOf(page), ['9103']), await pinsOf(page));
    allErrs.push(...errs); await ctx.close();
  }

  // ================= E. 看盤版面（電腦）：左上自選股分頁、中間清單 =================
  {
    const data = seed(); data.settings.pins0 = '9104,9101';
    const { ctx, page, errs } = await newPage(browser, { ls: lsFor(data), quotes });
    await page.evaluate(async () => { openXqBoard({}); xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; xqb.wsort = null; await xqbRenderQuote(); });
    await page.waitForSelector('#xqbQuote .xqb-row[data-xqb-code]', { timeout: 10000 });
    const xr = () => page.evaluate(() => [...document.querySelectorAll('#xqbQuote .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode));
    check('看盤版面（自選股分頁、手動）：置頂的 9104、9101 排最前面，其餘 9102、9103、9105', same(await xr(), ['9104', '9101', '9102', '9103', '9105']), await xr());
    await page.evaluate(async () => { xqb.wsort = { k: 'pct', asc: false }; await xqbRenderQuote(); });
    check('看盤版面（表頭排序＝漲幅% 由大到小）：置頂固定最前面，其餘 9102、9105、9103 照漲幅', same(await xr(), ['9104', '9101', '9102', '9105', '9103']), await xr());
    const mk2 = await page.evaluate(() => ({ pinned: [...document.querySelectorAll('#xqbQuote .xqb-row.xqb-pinned')].map((r) => r.dataset.xqbCode), btn: document.querySelectorAll('#xqbQuote .xqb-pinb').length, on: document.querySelectorAll('#xqbQuote .xqb-pinb.on').length, drag: [...document.querySelectorAll('#xqbQuote .xqb-row.xqb-drag-ok')].length }));
    check('看盤版面：置頂的列有底色 class、每列有 📌 鈕（置頂的亮著）', same(mk2.pinned, ['9104', '9101']) && mk2.btn === 5 && mk2.on === 2, mk2);
    // 點 📌：置頂 9103，不會被當成「點一檔換股票」
    const paneBefore = await page.evaluate(() => (xqb.panes[xqb.active] || {}).code || '');
    await page.click('#xqbQuote .xqb-row[data-xqb-code="9103"] .xqb-pinb');
    await page.waitForTimeout(250);
    const paneAfter = await page.evaluate(() => (xqb.panes[xqb.active] || {}).code || '');
    check('看盤版面：按 9103 的 📌 → 置頂（9103、9104、9101 在最前面）、沒有換掉選中那格的股票', same((await xr()).slice(0, 3), ['9103', '9104', '9101']) && same(await pinsOf(page), ['9103', '9104', '9101']) && paneBefore === paneAfter, { x: await xr(), pins: await pinsOf(page), paneBefore, paneAfter });
    // 再按一次 📌（亮著的）＝取消置頂；再按一次又置頂
    await page.click('#xqbQuote .xqb-row[data-xqb-code="9103"] .xqb-pinb');
    await page.waitForTimeout(250);
    const off1 = same(await pinsOf(page), ['9104', '9101']) && same((await xr()).slice(0, 2), ['9104', '9101']);
    await page.click('#xqbQuote .xqb-row[data-xqb-code="9103"] .xqb-pinb');
    await page.waitForTimeout(250);
    check('看盤版面：亮著的 📌 再按一次 → 取消置頂（畫面跟著變）；再按又置頂', off1 && same(await pinsOf(page), ['9103', '9104', '9101']) && same((await xr()).slice(0, 3), ['9103', '9104', '9101']), { off1, pins: await pinsOf(page), x: await xr() });
    // 拖曳：置頂區裡把 9101 拖到最前面 → 只改置頂順序，表頭排序（wsort）不動、g.items 不動
    const rowBox = async (c) => page.evaluate((code) => { const r = document.querySelector('#xqbQuote .xqb-row[data-xqb-code="' + code + '"]').getBoundingClientRect(); return { x: r.left + 60, y: r.top + r.height / 2, h: r.height }; }, c);
    const a = await rowBox('9101'), b = await rowBox('9103');
    await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x, a.y - 12, { steps: 3 }); await page.mouse.move(b.x, b.y - b.h / 2 + 2, { steps: 6 }); await page.mouse.up();
    await page.waitForTimeout(250);
    check('看盤版面（拖曳）：把置頂的 9101 拖到置頂區最前面 → 置頂順序變 9101、9103、9104；表頭排序不被重設、這組的順序不動', same(await pinsOf(page), ['9101', '9103', '9104']) && await page.evaluate(() => xqb.wsort && xqb.wsort.k === 'pct') && await page.evaluate(() => JSON.stringify(wl.data.groups[0].items.map((x) => x.code)) === '["9101","9102","9103","9104","9105"]'), { pins: await pinsOf(page), ws: await page.evaluate(() => xqb.wsort) });
    // 拖曳：沒置頂的不能拖進置頂區（9105 往最上面拖，只會停在非置頂區最前面）
    await page.evaluate(async () => { xqb.wsort = null; await xqbRenderQuote(); });
    const c = await rowBox('9105'), t0 = await rowBox('9103');
    await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.mouse.move(c.x, c.y - 12, { steps: 3 }); await page.mouse.move(t0.x, t0.y - 3, { steps: 8 }); await page.mouse.up();   // 放在置頂區「中間」（置頂的 9103 那一列的上半）
    await page.waitForTimeout(250);
    const after = await xr();
    check('看盤版面（拖曳）：沒置頂的 9105 拖進置頂區中間 → 只能排在非置頂區最前面（9101、9103、9104、9105、9102；這組的順序 9101、9105、9102、9103、9104）', same(after, ['9101', '9103', '9104', '9105', '9102']) && same(await pinsOf(page), ['9101', '9103', '9104']) && await page.evaluate(() => JSON.stringify(wl.data.groups[0].items.map((x) => x.code)) === '["9101","9105","9102","9103","9104"]'), { after, pins: await pinsOf(page), items: await page.evaluate(() => wl.data.groups[0].items.map((x) => x.code)) });
    // 手指上下滑是捲清單：滑完（瀏覽器送 pointercancel、沒有 pointerup）再點別的地方，順序、置頂都不能變（原本會被改掉）；觸控筆也一樣
    for (const kind of ['touch', 'pen']){ const r = await page.evaluate((kind) => { const J = () => JSON.stringify([wl.data.groups.map((g) => g.items.map((x) => x.code)), wl.data.settings]), a = J(), R = [...document.querySelectorAll('#xqbQuote .xqb-row.xqb-drag-ok')], el = R[R.length - 1], b = el.getBoundingClientRect(), x = b.left + 40, y = b.top + b.height / 2;
        const P = (t, e, q) => e.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 9, pointerType: kind, clientX: x, clientY: q, button: t === 'pointermove' ? -1 : 0 })); P('pointerdown', el, y); P('pointermove', el, y - 12); P('pointermove', el, y - 60); P('pointercancel', el, y - 60);
        const mid = [!!xqb.wlDrag, document.body.classList.contains('xqb-dragging-wl'), !!document.getElementById('xqbDropLine')]; P('pointermove', document.body, 5); P('pointerup', document.body, 5); return { same: J() === a, mid }; }, kind);
      check('看盤版面（' + (kind === 'touch' ? '手指' : '觸控筆') + '）：在自選股上滑動捲清單，之後點別的地方，順序不會被改', r.same && r.mid.every((v) => !v), r); }
    // iPad 首頁「今日即時多／空」：手指捲過（pointercancel）就不算還按著，那一框、整個首頁才會繼續更新
    { const r = await page.evaluate(() => { const d = document.createElement('div'); d.className = 'hnow-scroll'; d.dataset.hnow = 'bear'; document.body.appendChild(d); const P = (t) => d.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 9, pointerType: 'touch' })); P('pointerdown'); const a = homeNowHold.bear; P('pointercancel'); const b = homeNowHold.bear; d.remove(); return [a, b]; }); check('首頁今日即時多／空：手指捲完就放開（不會一直停住不更新）', r[0] === true && r[1] === false, r); }
    // 「全部」檢視：跨組套置頂；沒置頂的不能拖
    await page.evaluate(async () => { wl.data.groups.find((x) => x.id === 'ma20').items.push({ code: '9199' }); xqb.wlGrp = 'all'; await xqbRenderQuote(); });
    const allv = await page.evaluate(() => ({ no9199: !!document.querySelector('#xqbQuote [data-xqb-code="9199"]') && !document.querySelector('#xqbQuote [data-xqb-code="9199"] .xqb-pinb') && !document.querySelector('#xqbQuote [data-xqb-code="9199"].xqb-drag-ok'), rows: [...document.querySelectorAll('#xqbQuote .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode), drag: [...document.querySelectorAll('#xqbQuote .xqb-row.xqb-drag-ok')].map((r) => r.dataset.xqbCode) }));
    check('看盤版面（全部）：置頂的 9101、9103、9104 排最前面；只有置頂的能拖（沒置頂的不能）', same(allv.rows.slice(0, 3), ['9101', '9103', '9104']) && same(allv.drag, ['9101', '9103', '9104']) && allv.no9199, allv);
    await page.evaluate(() => { const g = wl.data.groups.find((x) => x.id === 'ma20'); g.items = g.items.filter((i) => i.code !== '9199'); });
    // 自動分組分頁：不套置頂、沒有 📌
    await page.evaluate(async () => { xqb.wlGrp = 'ma20'; await xqbRenderQuote(); });
    const au = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#xqbQuote .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode), btn: document.querySelectorAll('#xqbQuote .xqb-pinb').length, pin: document.querySelectorAll('#xqbQuote .xqb-pinned').length }));
    check('看盤版面（自動分組 📊）：不套置頂（9101 置頂但名次第 2：順序仍是 9102、9101）、沒有 📌 鈕', au.btn === 0 && au.pin === 0 && same(au.rows, ['9102', '9101']), au);
    // 右鍵選單
    await page.evaluate(async () => { xqb.wlGrp = 'g1'; await xqbRenderQuote(); });
    const ctxItems = () => page.evaluate(() => { const m = document.getElementById('xqCtxMenu'); return m && !m.hidden ? [...m.querySelectorAll('[data-i]')].map((b) => b.innerText.trim()) : []; });
    const rclick = async (code) => { await page.click('#xqbQuote .xqb-row[data-xqb-code="' + code + '"]', { button: 'right', position: { x: 40, y: 8 } }); await page.waitForTimeout(150); };
    await rclick('9102');
    const menu = await ctxItems();
    check('看盤版面（右鍵，沒置頂的 9102）：第一項是「📌 置頂 …」、沒有「取消置頂」', /^📌 置頂 /.test(menu[0] || '') && !menu.some((t) => /取消置頂/.test(t)), menu);
    await page.click('#xqCtxMenu [data-i="0"]'); await page.waitForTimeout(250);
    check('看盤版面（右鍵 → 置頂）：9102 進置頂清單最前面、畫面重畫', (await pinsOf(page))[0] === '9102' && (await xr())[0] === '9102', { p: await pinsOf(page), x: await xr() });
    await rclick('9102');
    const menu2 = await ctxItems();
    check('看盤版面（右鍵，已置頂的 9102）：第一項是「📌 取消置頂 …」', /^📌 取消置頂 /.test(menu2[0] || ''), menu2);
    await page.click('#xqCtxMenu [data-i="0"]'); await page.waitForTimeout(250);
    check('看盤版面（右鍵 → 取消置頂）：9102 不在置頂清單裡了', !(await pinsOf(page)).includes('9102') && same(await pinsOf(page), ['9101', '9103', '9104']), await pinsOf(page));
    await page.evaluate(async () => { xqb.wlGrp = 'ma20'; await xqbRenderQuote(); });
    await rclick('9102');
    const menu3 = await ctxItems();
    check('看盤版面（右鍵，自動分組 📊）：有選單、但沒有置頂項', menu3.length > 0 && !menu3.some((t) => /置頂/.test(t)), menu3);
    // 中間清單（⭐ 全部自選股）：置頂的先、有 📌 鈕；按下去會置頂
    await page.keyboard.press('Escape');
    await page.evaluate(() => { xqb.list = 'mine'; xqb.lsort = null; xqb.findQ = ''; xqbRenderList(); });
    await page.waitForSelector('#xqbRows .xqb-row[data-xqb-code]', { timeout: 5000 });
    const mid = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#xqbRows .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode), pinned: [...document.querySelectorAll('#xqbRows .xqb-row.xqb-pinned')].map((r) => r.dataset.xqbCode), btn: document.querySelectorAll('#xqbRows .xqb-pinb').length }));
    check('看盤版面（中間清單 ⭐ 全部自選股）：置頂的 9101、9103、9104 排最前面並有底色、每列有 📌 鈕', same(mid.rows.slice(0, 3), ['9101', '9103', '9104']) && same(mid.pinned, ['9101', '9103', '9104']) && mid.btn === mid.rows.length, mid);
    await page.evaluate(() => { xqb.lsort = { k: 'pct', asc: false }; xqbRenderList(); });
    const ms = await page.evaluate(() => [...document.querySelectorAll('#xqbRows .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode));
    check('看盤版面（中間清單，表頭排序＝漲幅% 由大到小）：置頂的 9101、9103、9104 固定最前面，其餘照漲幅 9106、9102、9105', same(ms, ['9101', '9103', '9104', '9106', '9102', '9105']), ms);
    await page.evaluate(() => { xqb.lsort = null; xqb.list = 'wl:ma20'; xqbRenderList(); });
    const wa = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#xqbRows .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode), btn: document.querySelectorAll('#xqbRows .xqb-pinb').length, pinned: document.querySelectorAll('#xqbRows .xqb-pinned').length }));
    check('看盤版面（中間清單 = 自動分組 📊）：不套置頂（9102、9101）、沒有 📌', same(wa.rows, ['9102', '9101']) && wa.btn === 0 && wa.pinned === 0, wa);
    await page.evaluate(() => { xqb.list = 'wl:g1'; xqbRenderList(); });
    const wg = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#xqbRows .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode), btn: document.querySelectorAll('#xqbRows .xqb-pinb').length, pinned: [...document.querySelectorAll('#xqbRows .xqb-pinned')].map((r) => r.dataset.xqbCode) }));
    check('看盤版面（中間清單 = 自己的分組）：置頂的 9101、9103、9104 先、有底色、每列有 📌', same(wg.rows, ['9101', '9103', '9104', '9105', '9102']) && same(wg.pinned, ['9101', '9103', '9104']) && wg.btn === 5, wg);
    await page.evaluate(() => { xqb.list = 'mine'; xqbRenderList(); });
    await page.click('#xqbRows .xqb-row[data-xqb-code="9106"] .xqb-pinb');
    await page.waitForTimeout(250);
    check('看盤版面（中間清單）：按 9106 的 📌 → 置頂在最前面（兩個畫面都更新）', same((await page.evaluate(() => [...document.querySelectorAll('#xqbRows .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode))).slice(0, 1), ['9106']) && (await pinsOf(page))[0] === '9106', await pinsOf(page));
    await page.click('#xqbRows .xqb-row[data-xqb-code="9106"] .xqb-pinb');
    await page.waitForTimeout(250);
    check('看盤版面（中間清單）：亮著的 📌 再按一次 → 取消置頂', !(await pinsOf(page)).includes('9106') && same(await pinsOf(page), ['9101', '9103', '9104']), await pinsOf(page));
    // 搜尋時不套置頂
    await page.evaluate(() => { xqb.findQ = '910'; xqbRenderList(); });
    check('看盤版面（搜尋中）：中間清單沒有 📌 鈕（搜尋的是全市場，不是自選股）', await page.evaluate(() => document.querySelectorAll('#xqbRows .xqb-pinb').length === 0), '');
    allErrs.push(...errs); await ctx.close();
  }

  // ================= F. 手機：列順序＝置頂的先、長按選單、下一檔順序 =================
  {
    const data = seed(); data.settings.pins0 = '9105,9102';
    const { ctx, page, errs } = await newPage(browser, { ls: lsFor(data), quotes, ctx: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } });
    const r = await page.evaluate(() => { mShell.on = true; mShell.tab = 'wl'; mShell.view = null; wl.active = 'g1'; mRender(); return null; });
    await page.waitForSelector('[data-mwl]', { timeout: 10000 });
    const ml = () => page.evaluate(() => [...document.querySelectorAll('[data-mwl]')].map((e) => e.dataset.mcode));
    check('手機：置頂的 9105、9102 排最前面，其餘 9101、9103、9104', same(await ml(), ['9105', '9102', '9101', '9103', '9104']), await ml());
    const mk3 = await page.evaluate(() => ({ pinned: [...document.querySelectorAll('[data-mwl].m-pinned')].map((e) => e.dataset.mcode), list: mShell.list.map((x) => x.code) }));
    check('手機：置頂的列有 m-pinned、「下一檔」的順序（mShell.list）跟畫面一樣', same(mk3.pinned, ['9105', '9102']) && same(mk3.list, ['9105', '9102', '9101', '9103', '9104']), mk3);
    // 長按選單
    const labels = await page.evaluate(() => { let got = null; const orig = window.mSheet; window.mSheet = (t, items) => { got = items.map((i) => i.label); }; mWlRowMenu('9103', '測9103'); const a = got; mWlRowMenu('9105', '測9105'); const b = got; window.mSheet = orig; return { a, b }; });
    check('手機（長按）：沒置頂的有「📌 置頂」、置頂的有「📌 取消置頂」', labels.a.some((t) => /^📌 置頂/.test(t)) && labels.b.some((t) => /取消置頂/.test(t)), labels);
    await page.evaluate(() => { let items = null; const orig = window.mSheet; window.mSheet = (t, it) => { items = it; }; mWlRowMenu('9103', '測9103'); window.mSheet = orig; items.find((i) => /置頂/.test(i.label)).fn(); });
    await page.waitForTimeout(200);
    check('手機（長按 → 置頂）：9103 排最前面', same((await ml()).slice(0, 3), ['9103', '9105', '9102']), await ml());
    // 長按已置頂的 → 「📌 取消置頂」
    await page.evaluate(() => { let items = null; const orig = window.mSheet; window.mSheet = (t, it) => { items = it; }; mWlRowMenu('9103', '測9103'); window.mSheet = orig; items.find((i) => /取消置頂/.test(i.label)).fn(); });
    await page.waitForTimeout(200);
    check('手機（長按 → 取消置頂）：9103 不再置頂（9105、9102 仍在最前面）', same((await ml()).slice(0, 2), ['9105', '9102']) && !(await pinsOf(page)).includes('9103'), { m: await ml(), p: await pinsOf(page) });
    await page.evaluate(() => { wlSetPinned('9103', true); });
    await page.waitForTimeout(150);
    // 自動分組：不套置頂（9101 置頂、在名次第 2——不能跑到第 1）、長按選單沒有置頂項
    await page.evaluate(() => { wlSetPinned('9101', true); mShell.wlGrp = 'ma20'; mRender(); });
    await page.waitForTimeout(150);
    check('手機（自動分組）：不套置頂（9101 置頂但名次第 2：順序仍是 9102、9101）、mShell.list 也一樣', same(await ml(), ['9102', '9101']) && same(await page.evaluate(() => mShell.list.map((x) => x.code)), ['9102', '9101']), { m: await ml(), l: await page.evaluate(() => mShell.list.map((x) => x.code)) });
    const alab = await page.evaluate(() => { let got = []; const orig = window.mSheet; window.mSheet = (t, items) => { got = items.map((i) => i.label); }; mWlRowMenu('9101', '測9101'); window.mSheet = orig; return got; });
    check('手機（自動分組長按）：選單沒有置頂項', alab.length > 0 && !alab.some((t) => /置頂/.test(t)), alab);
    await page.evaluate(() => { wlSetPinned('9101', false); });
    // 寬度 900 上下（iPad）：順序一樣
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.evaluate(() => { mShell.wlGrp = 'g1'; mRender(); });
    await page.waitForTimeout(200);
    check('iPad 寬度：手機版自選股列順序一樣（置頂的先）', same((await ml()).slice(0, 3), ['9103', '9105', '9102']), await ml());
    allErrs.push(...errs); await ctx.close();
  }

  // ================= G. 別台同步過來的置頂：看盤版面跟手機會自己重畫 =================
  {
    const data = seed();
    const cloud = fakeCloud(data);
    const { ctx, page, errs } = await newPage(browser, { cloud, ls: lsFor(data, { watchKey: KEY }), quotes });
    await page.evaluate(async () => { openXqBoard({}); xqb.qtab = 'wl'; xqb.wlGrp = 'g1'; await xqbRenderQuote(); });
    await page.waitForFunction(() => wl.syncedAt, null, { timeout: 10000 });
    await page.waitForSelector('#xqbQuote .xqb-row[data-xqb-code]');
    // 別台改了置頂（雲端 pins0）；這台「讀雲端」進來
    cloud.data.settings.pins0 = '9104'; cloud.version++;
    await page.evaluate(() => wlLoad({ silent: true }));
    await page.waitForFunction(() => { const r = document.querySelector('#xqbQuote .xqb-row[data-xqb-code]'); return r && r.dataset.xqbCode === '9104'; }, null, { timeout: 8000 }).catch(() => {});
    const xr = await page.evaluate(() => [...document.querySelectorAll('#xqbQuote .xqb-row[data-xqb-code]')].map((r) => r.dataset.xqbCode));
    check('同步：別台置頂 9104 → 這台看盤版面自動重畫、9104 排最前面', xr[0] === '9104', xr);
    allErrs.push(...errs); await ctx.close();
  }
  // G2. 手機：別台置頂過來，手機畫面也自己重畫
  {
    const data = seed();
    const cloud = fakeCloud(data);
    const { ctx, page, errs } = await newPage(browser, { cloud, ls: lsFor(data, { watchKey: KEY }), quotes, ctx: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } });
    await page.waitForFunction(() => wl.syncedAt, null, { timeout: 10000 });
    await page.evaluate(() => { mShell.on = true; mShell.tab = 'wl'; mShell.view = null; mShell.wlGrp = 'g1'; wl.active = 'g1'; mRender(); });
    await page.waitForSelector('[data-mwl]', { timeout: 10000 });
    cloud.data.settings.pins0 = '9104'; cloud.version++;
    await page.evaluate(() => wlLoad({ silent: true }));
    await page.waitForFunction(() => { const e = document.querySelector('[data-mwl]'); return e && e.dataset.mcode === '9104'; }, null, { timeout: 8000 }).catch(() => {});
    const mr = await page.evaluate(() => [...document.querySelectorAll('[data-mwl]')].map((e) => e.dataset.mcode));
    check('同步：別台置頂 9104 → 這台手機畫面也自動重畫、9104 排最前面', mr[0] === '9104', mr);
    allErrs.push(...errs); await ctx.close();
  }

  check('沒有 pageerror', allErrs.length === 0, allErrs);
  await browser.close();
  const bad = results.filter((x) => !x.ok);
  console.log('\n' + (bad.length ? '失敗 ' + bad.length + ' / ' + results.length + ' 項' : '全部通過（' + results.length + ' 項）'));
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
