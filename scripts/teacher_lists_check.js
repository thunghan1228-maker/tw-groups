// 老師名單校正檢查（2026-12-17）：新刀劍空(32)、空族群必殺(193)、1️⃣2️⃣空(123)、股期黑龍(75) 拿老師 12/17 中午的四份名單對。
// 不連線上：載入 src/index.js 產生的首頁，/api/* 全部用 scripts/fixtures/teacher_1217.json 回（12:10:00 的族群報價是用當天 1 分K 重建的，
// 沒有 1 分K 的用 12:12:57 擷取值；kill12 是 12:10 的重播；股期報價是 11:55 的期交所 1 分K；老師名單是 teacher_1217.txt 原文解析），
// 時鐘固定在 2026-12-17 12:10（台灣），在網頁裡直接跑 race333Model／kill193Model／tdLiveSnap／dtModel75 跟老師比，
// 再加幾個以前校正過的小例子（族群明細 🔪⚔️🔰、123 的漲幅上限、報價沿用、沒報價不算跑）。
// 跑法：node build/assemble.js && node scripts/teacher_lists_check.js      （要有 Playwright＋Chromium）
//       HTML=某個.html node scripts/teacher_lists_check.js                  （拿別的首頁檔來比，例如改之前的版本；只印對到幾檔）
// 改 32／193／123／75 的規則以後要跑；數字變差就是把老師對得上的弄壞了。
'use strict';
const fs = require('fs');
const path = require('path');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

// 老師名單是付費群組的內容，repo 是公開的 → fixture 不進 git（.gitignore），只放在本機；沒有就跳過（TEACHER_FIXTURE 可指定別的路徑）
const FX_PATH = process.env.TEACHER_FIXTURE || path.join(__dirname, 'fixtures', 'teacher_1217.json');
if (!fs.existsSync(FX_PATH)){ console.log('略過：沒有老師名單 fixture（' + FX_PATH + '；不放 git，請向使用者要）'); process.exit(0); }
const FX = JSON.parse(fs.readFileSync(FX_PATH, 'utf8'));
const BASE = 'https://tw-groups.judystock.workers.dev';
const results = [];
function check(name, ok, detail){
  results.push({ name, ok: !!ok });
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}

async function openPage(browser, html, api){
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Taipei' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 300)));
  page.on('dialog', (dlg) => dlg.dismiss().catch(() => {}));
  await page.clock.setFixedTime(new Date(FX.clock));   // 時間不走：快取不會過期，每次算的結果一樣
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== BASE) return route.abort();
    if (u.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (u.pathname.startsWith('/api/')){
      const body = Object.prototype.hasOwnProperty.call(api, u.pathname) ? api[u.pathname] : { status: 'empty' };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    }
    return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
  });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof lastData !== 'undefined' && lastData && !lastData.mock && Array.isArray(lastData.groups) && lastData.groups.length > 10 &&
    groupDailyChanges && otcStrengthLatest && stockFlags && Object.keys(stockFlags).length > 0, null, { timeout: 60000 });
  // 12空 名單、股期報價：先叫一次讓它去抓（機器人快取），等抓回來
  await page.evaluate(() => { botFetchCache('kill12', '/api/kill12', 15e3); try { dtModel75(); } catch (_){} });
  await page.waitForFunction(() => botState.cache.kill12 && botState.cache.kill12.data && !botState.cache.kill12.loading, null, { timeout: 20000 });
  await page.waitForFunction(() => { try { const m = dtModel75(); return !!m && !/讀取/.test(m.wait || ''); } catch (_){ return true; } }, null, { timeout: 20000 }).catch(() => {});
  // 2026-12-21 起今天的 5 分鐘紀錄（/api/homework-snapshots）第一次還沒抓回來時，機器人 32／123／777／999 先寫「讀取中」：
  // 這裡先叫它抓一次、等抓完（fixture 沒有這支 → 回 empty，就照舊只看最新那份）
  await page.evaluate(() => { try { bladeTrackRefresh(); } catch (_){} });
  await page.waitForFunction(() => { try { return bladeTrack.at > 0 && !bladeTrack.loading; } catch (_){ return true; } }, null, { timeout: 20000 }).catch(() => {});
  return { context, page, errors };
}

// 網頁裡現在的四份名單
function collect(page){
  return page.evaluate(() => {
    const m = race333Model();
    const sec = (l, s) => (l || []).map((r) => ({ code: r.code, name: r.name, mark: r.bladeMark || '', pct: r.pct, gr: r.groupRank, g: r.groupName, sec: s }));
    const rows32 = [].concat(sec(m.bladeUpper, 'upper'), sec(m.bladeMiddle, 'middle'), sec(m.bladeLower, 'lower'), sec(m.bladeHarvest, 'harvest'));
    const k = kill193Model();
    const g = (r) => ({ name: r.name, rank: r.rank, drop: r.drop, mark: r.swordMark, members: r.members.map((s) => s.code) });
    const snap = tdLiveSnap(m);
    let m75 = null;
    try { m75 = dtModel75(); } catch (e){ m75 = { wait: 'error ' + e.message }; }
    return {
      otcPct: m.otcPct, rows32, g193: { upper: k.upper.map(g), lower: k.lower.map(g) }, tail: kill193OtcTail(),
      k12: snap.k12.map((r) => ({ code: r.code, name: r.name, mk: r.mk, g: r.g, gr: r.gr, pct: r.pct })),
      m75: m75 && m75.rows ? { rows: m75.rows.map((r) => ({ code: r.code, name: r.name, chg: r.chg, mini: !!r.mini || /^小型/.test(r.name || ''), jailed: r.jailed })) } : { wait: m75 && m75.wait },
    };
  });
}

// 跟老師比：回傳對到幾檔、多幾檔、記號對幾個
function compare(got){
  const T = FX.teacher;
  const set = (a) => new Set(a);
  const t32 = T.l32, ours32 = new Map(got.rows32.map((r) => [r.code, r]));
  const hit32 = t32.filter((r) => ours32.has(r.code));
  const extra32 = got.rows32.filter((r) => !t32.some((t) => t.code === r.code));
  const markOk32 = hit32.filter((r) => ours32.get(r.code).mark === r.mark);
  const t193 = [].concat(T.l193.upper, T.l193.lower), o193 = [].concat(got.g193.upper, got.g193.lower);
  const hit193 = t193.filter((t) => o193.some((o) => o.name === t.name)), extra193 = o193.filter((o) => !t193.some((t) => t.name === o.name));
  const t123 = set(T.l123.map((r) => r.code)), o123 = set(got.k12.map((r) => r.code));
  const hit123 = [...t123].filter((c) => o123.has(c)), extra123 = got.k12.filter((r) => !t123.has(r.code));
  const t75 = T.l75, o75 = got.m75.rows || [];
  const hit75 = t75.filter((t) => o75.some((o) => o.code === t.code)), extra75 = o75.filter((o) => !t75.some((t) => t.code === o.code));
  return {
    l32: { teacher: t32.length, hit: hit32.length, extra: extra32.map((r) => r.code + r.name + r.mark), missing: t32.filter((r) => !ours32.has(r.code)).map((r) => r.code + r.name + r.mark),
      marksOk: markOk32.length, markDiff: hit32.filter((r) => ours32.get(r.code).mark !== r.mark).map((r) => r.code + r.name + ' 老師' + r.mark + ' 我們' + ours32.get(r.code).mark) },
    l193: { teacher: t193.length, hit: hit193.length, extra: extra193.map((r) => r.name), missing: t193.filter((t) => !o193.some((o) => o.name === t.name)).map((t) => t.name),
      knives: o193.filter((o) => /🔪/u.test(o.mark)).map((o) => o.name), tail: got.tail },
    l123: { teacher: t123.size, hit: hit123.length, extra: extra123.map((r) => r.code + r.name), missing: [...t123].filter((c) => !o123.has(c)) },
    l75: got.m75.rows ? { teacher: t75.length, hit: hit75.length, extra: extra75.map((r) => r.code + r.name), missing: t75.filter((t) => !o75.some((o) => o.code === t.code)).map((t) => t.code + t.name),
      mini: o75.filter((o) => o.mini).map((o) => o.code) } : { wait: got.m75.wait },
  };
}

// 以前校正過的小例子（在網頁裡用假的族群跑函式，跑完把動過的全域資料還原）
function smallCases(page){
  return page.evaluate(() => {
    const out = {};
    // 族群明細 🔪⚔️🔰：8 檔的族群，測試那檔今天最弱（倒數第 1）、昨天族裡第 1 名
    const blade = (today, yday) => {
      const sd = groupDailyChanges.stocks, keep = {};
      const codes = ['TT01', 'TT02', 'TT03', 'TT04', 'TT05', 'TT06', 'TT07', 'TT08'];
      codes.forEach((c) => { keep[c] = sd[c]; });
      const stocks = codes.map((c, i) => ({ code: c, name: c, price: 10, changePercent: i === 7 ? today : 9 - i, volume: 100 }));
      codes.forEach((c, i) => { sd[c] = { pct: [i === 7 ? yday : 2 - i * 0.1, 0], close: [10, 10] }; });
      try { const x = groupBladeMarks({ name: '測試族', stocks }).get('TT08'); return x ? x.mk : ''; }
      finally { codes.forEach((c) => { if (keep[c] === undefined) delete sd[c]; else sd[c] = keep[c]; }); }
    };
    out.blade198 = blade(1.98, 4.48);   // 10/16 台表科 +1.98% 🔪⚔️（昨天 +4.48% 族裡第 1）
    out.blade228 = blade(2.28, 5.5);    // 12/17 尼克森 +2.28% 只標 🔰（前一兩天漲過 5%）
    out.blade250 = blade(2.5, 3.96);    // 漲 2% 以上、前一兩天沒漲過 5%：不標
    // 🔽N（2026-12-22）：12 檔的族群（空方段 4 檔），昨天族裡第 1 名那檔今天排第 t 名
    const fall = (lead, yday, base, noPrice, n) => {
      const sd = groupDailyChanges.stocks, keep = {};
      const codes = Array.from({ length: n || 12 }, (_, i) => 'TF' + String(i + 1).padStart(2, '0'));
      codes.forEach((c) => { keep[c] = sd[c]; });
      const stocks = codes.map((c, i) => ({ code: c, name: c, price: 10, changePercent: base - i, volume: 100 }));
      codes.forEach((c, i) => { sd[c] = { pct: [c === noPrice ? 9 : c === lead ? yday : 2 - i * 0.1, 0], close: [10, 10] }; });
      stocks.forEach((s) => { if (s.code === noPrice){ s.price = null; s.changePercent = 0; } });
      try {
        const g = { name: '測試族', stocks }, x = groupBladeMarks(g).get(lead), f = groupLeaderFalls(g).get(lead);
        return { bm: x ? x.mk : '', drop: x ? x.drop : 0, fall: f ? f.mk : '' };
      } finally { codes.forEach((c) => { if (keep[c] === undefined) delete sd[c]; else sd[c] = keep[c]; }); }
    };
    out.fallOut = fall('TF05', 6, 6);      // 不在空方段（第 5 名、倒數第 8、今天漲 2%）→ 🔽4
    out.fallZone = fall('TF09', 6, 9);     // 倒數第 4（🔰）→ 32 寫 🔽8🔰（drop 8）
    out.fallBottom = fall('TF11', 6, 12.5);  // 倒數第 2、今天還漲 2.5%（只標 🔰）→ 不寫 🔽（12/17 那三檔）
    out.fallSmall = fall('TF05', 2.5, 6);  // 昨天第 1 名但只漲 2.5% → 不寫
    out.fallUp = fall('TF05', 6, 8);       // 今天第 5 名、還漲 4% → 不寫（12/17 IP 那檔）
    out.fallUpZone = fall('TF09', 6, 13);  // 倒數第 4、今天還漲 5% → 只標 🔰（12/17 散熱那檔）
    out.fallFifth = fall('TF10', 6, 12.5, '', 14);   // 14 檔的族群（空方段 5 檔）、倒數第 5、今天還漲 3.5% → 只標 🔰（原本倒數第 5 那條也不能套）
    out.fallNoTrade = fall('TF05', 6, 6, 'TF01');   // 昨天第 1 名是今天還沒報價的 TF01 → 第 2 名不算第 1 名、不寫
    // 123 的漲幅上限（族群第 20 名＝不是 🔺）
    const otc0 = otcStrengthLatest;
    const pctOk = (pct, avg, otc) => { otcStrengthLatest = Object.assign({}, otc0, { changePct: otc }); try { return k12PctOk(pct, 20, 67, avg); } finally { otcStrengthLatest = otc0; } };
    out.k12 = {
      kangquan1113: pctOk(5.78, 2.01, 1.99), jingce1113: pctOk(4.38, 2.09, 1.99), zhongyang1113: pctOk(4.24, 2.53, 1.99), huajing1109: pctOk(5.15, 2.46, 5.9),
      zhonghua1124: pctOk(6.85, NaN, 8.2), shengda1217: pctOk(5.78, 5.07, 4.24), chuangyi1217: pctOk(4.16, 3.09, 4.24),
    };
    // 報價沿用：同一天 10 分鐘前抓到過的照樣用（標 stale），換一天就不用
    const mk = (day, price) => ({ quoteDate: day, groups: [{ name: '測試族', avgChange: 0, stocks: [{ code: 'TQ01', name: 'TQ01', price, changePercent: price ? 1.5 : 0, volume: 5 }] }] });
    carryMissingQuotes(mk('2026-12-17', 10.15));
    const prev = lastGoodQuotes.get('TQ01'); if (prev) prev.at -= 10 * 60e3;
    const a = carryMissingQuotes(mk('2026-12-17', null)).groups[0].stocks[0];
    const b = carryMissingQuotes(mk('2026-12-18', null)).groups[0].stocks[0];
    lastGoodQuotes.delete('TQ01');
    out.carry = { sameDay: { price: a.price, stale: !!a.stale }, nextDay: { price: b.price, stale: !!b.stale } };
    // 盤前試撮（preopen、08:59）的價只沿用 3 分鐘，不沿用一整天
    const mkp = (price, preopen, qt) => Object.assign(mk('2026-12-17', price), { preopen, quoteTime: qt });
    carryMissingQuotes(mkp(10.15, true, '08:59:50'));
    const prevP = lastGoodQuotes.get('TQ01'); if (prevP) prevP.at -= 10 * 60e3;
    const c0 = carryMissingQuotes(mkp(null, false, '09:10:00')).groups[0].stocks[0];
    lastGoodQuotes.delete('TQ01');
    carryMissingQuotes(mkp(10.15, true, '08:59:50'));
    const c1 = carryMissingQuotes(mkp(null, false, '09:00:30')).groups[0].stocks[0];
    lastGoodQuotes.delete('TQ01');
    out.carryPre = { after10m: c0.price, after1m: c1.price };
    // 缺報價提醒：多於 10 檔才寫
    const ld = lastData;
    try {
      lastData = Object.assign({}, ld, { quoteMissing: 1, quoteCarried: 1 }); out.gap1 = quoteGapNote();
      lastData = Object.assign({}, ld, { quoteMissing: 15, quoteCarried: 12 }); out.gap15 = quoteGapNote();
    } finally { lastData = ld; }
    // 記錄時：這一輪沒報價、上一份紀錄有的照上一份那列記下去；有報價掉出去的照樣不記
    const nqRows = tdNqCarry([{ code: 'TR03' }], [{ code: 'TR01', name: 'TR01', zone: 'lower' }, { code: 'TR02', name: 'TR02', zone: 'lower' }], new Set(['TR01']));
    out.nqCarry = nqRows.map((r) => r.code).join(',');
    // 沒報價（nq）的不算跑
    const seq = [['12:05', { rows: [{ code: 'TR01', name: 'TR01' }, { code: 'TR02', name: 'TR02' }], k12: [] }], ['12:10', { live: true, rows: [], k12: [], nq: new Set(['TR01']) }]];
    const bc = new Map(tdBroadcast(seq, 'blade').map((x) => [x.code, x]));
    out.nq = { TR01: bc.get('TR01') && bc.get('TR01').inNow, TR02: bc.get('TR02') && bc.get('TR02').inNow, TR02out: bc.get('TR02') && bc.get('TR02').out };
    return out;
  });
}

async function run(htmlArg){
  const html = htmlArg ? fs.readFileSync(htmlArg, 'utf8') : await renderHome();
  const browser = await chromium.launch();
  try {
    const { context, page, errors } = await openPage(browser, html, FX.api);
    const got = await collect(page);
    const cmp = compare(got);
    if (htmlArg){ console.log(JSON.stringify(cmp, null, 1)); await context.close(); return cmp; }
    console.log('對老師 12/17：32 對到 ' + cmp.l32.hit + '/' + cmp.l32.teacher + '（多 ' + cmp.l32.extra.length + '，記號對 ' + cmp.l32.marksOk + '）、193 族群 ' + cmp.l193.hit + '/' + cmp.l193.teacher + '（多 ' + cmp.l193.extra.length + '）、123 ' +
      cmp.l123.hit + '/' + cmp.l123.teacher + '（多 ' + cmp.l123.extra.length + '）、75 ' + (cmp.l75.wait ? cmp.l75.wait : cmp.l75.hit + '/' + cmp.l75.teacher + '（多 ' + cmp.l75.extra.length + '）'));
    // ---- 32 ----
    const c32 = cmp.l32, by32 = new Map(got.rows32.map((r) => [r.code, r]));
    check('32：老師 35 檔至少對到 33 檔', c32.hit >= 33, c32);
    check('32：多列的最多 3 檔', c32.extra.length <= 3, c32.extra);
    check('32：對到的記號至少 32 個一樣', c32.marksOk >= 32, c32.markDiff);
    const beginner = { 6488: '環球晶', 3317: '尼克森', 2363: '矽統', 8064: '東捷', 6781: 'AES-KY', 6218: '豪勉' };
    const notBeg = Object.keys(beginner).filter((c) => !by32.has(c) || !/🔰$/u.test(by32.get(c).mark) || /[🔪⚔]/u.test(by32.get(c).mark));
    check('32：漲 2% 以上的環球晶、尼克森、矽統、東捷、AES-KY、豪勉都只標 🔰', !notBeg.length, notBeg.map((c) => c + beginner[c] + ':' + (by32.get(c) ? by32.get(c).mark : '沒列')));
    check('32：虎門科技（12:09 才成交 7 張）有列', by32.has('6791'));
    const gone = { 3042: '晶技', 6683: '雍智', 6510: '精測', 3504: '揚明光', 3673: 'TPK-KY', 5439: '高技' };
    const stillIn = Object.keys(gone).filter((c) => by32.has(c));
    check('32：晶技、雍智、精測、揚明光、TPK-KY、高技（今天漲 2% 以上、前一兩天沒漲過 5%）不列', !stillIn.length, stillIn.map((c) => c + gone[c] + by32.get(c).mark));
    // ---- 193 ----
    const c193 = cmp.l193;
    check('193：記憶體、矽晶圓、二極體、IP、化學二、面板都有', !c193.missing.length, c193.missing);
    check('193：多列的最多 1 族（AI眼鏡）', c193.extra.length <= 1 && c193.extra.every((n) => n === 'AI眼鏡'), c193.extra);
    check('193：🔪 只在 IP、面板', c193.knives.slice().sort().join(',') === ['IP', '面板'].sort().join(','), c193.knives);
    check('193／32／123：最後一行櫃買寫「⚠️強多🔥🔥」', got.tail === '⚠️強多🔥🔥', got.tail);
    // ---- 123 ----
    const c123 = cmp.l123;
    check('123：老師 8 檔全對', c123.hit === 8, c123.missing);
    check('123：多列的最多 6 檔', c123.extra.length <= 6, c123.extra);
    const mk123 = new Map(got.k12.map((r) => [r.code, r.mk]));
    check('123：昇達科後面標族群明細的 🔺、萊德光電 🔪', /^🔺/u.test(mk123.get('3491') || '') && /^🔪/u.test(mk123.get('7717') || ''), { 3491: mk123.get('3491'), 7717: mk123.get('7717') });
    check('123：族群前 10 名的協易機不寫 🔺（老師沒寫）', mk123.has('4533') && !mk123.get('4533'), { 4533: mk123.get('4533') });
    // 777、999 的 12空 也照顯示 🔺（跟機器人 123 一樣）
    const b79 = await page.evaluate(() => { const t = (h) => { const d = document.createElement('div'); d.innerHTML = h || ''; return d.textContent; }; return { b777: t(botAnswerRaw('777')), b999: t(botAnswerRaw('999')) }; });
    check('777／999：12空 的昇達科也寫 🔺', /3491 昇達科🔺/u.test(b79.b777) && /3491 昇達科🔺/u.test(b79.b999), { b777: (b79.b777.match(/3491[^%]{0,30}/u) || [])[0], b999: (b79.b999.match(/3491[^%]{0,30}/u) || [])[0] });
    // 後端回備份（restored）、5 分K 停在 10:25：機器人 123、功課廣播 12空 都要寫出來
    const warn = await page.evaluate(() => {
      const c = botState.cache.kill12, keep = c.data;
      const at1025 = Date.parse('2026-12-17T10:25:00+08:00');
      const textOf = (h) => { const d = document.createElement('div'); d.innerHTML = h || ''; return d.textContent; };
      try {
        c.data = Object.assign({}, keep, { restored: true, lastBarTs: at1025 });
        const bot = textOf(botAnswerRaw('123'));
        const m = race333Model(), snap = tdLiveSnap(m);
        const side = textOf(tdBroadcastHtml([[snap.slot, snap]], snap, 'k12'));
        c.data = Object.assign({}, keep, { restored: false, lastBarTs: at1025 });
        const lagOnly = textOf(botAnswerRaw('123'));
        c.data = keep;
        const fresh = textOf(botAnswerRaw('123'));
        return { bot: /後端 5 分K 停在 10:25/.test(bot), side: /後端 5 分K 停在 10:25/.test(side), lagOnly: /後端 5 分K 停在 10:25/.test(lagOnly), fresh: /後端 5 分K 停在/.test(fresh) };
      } finally { c.data = keep; }
    });
    check('123：後端回備份（restored）時機器人 123、功課廣播 12空 都寫「後端 5 分K 停在 10:25」', warn.bot && warn.side, warn);
    check('123：5 分K 落後報價 10 分鐘以上也寫；正常的時候不寫', warn.lagOnly && !warn.fresh, warn);
    // ---- 75 ----
    const c75 = cmp.l75;
    check('75：老師 18 檔全對', !c75.wait && c75.hit === 18, c75);
    check('75：小型只有台光電、世芯-KY、力旺', !c75.wait && c75.mini.slice().sort().join(',') === ['2383', '3529', '3661'].join(','), c75.mini);
    const no75 = ((got.m75.rows || []).filter((r) => ['2412', '3045', '2474'].includes(r.code))).map((r) => r.code + r.name);
    check('75：中華電、台灣大、可成（不在族群排名裡）不列', !c75.wait && !no75.length, no75);
    // 2026-12-22：75 只看刀劍空(32) 的族群＋AI（dt75Group）；12/17 多列從 16 檔變 9 檔、老師 18 檔照樣全對
    const out75 = await page.evaluate(() => {
      const m = dtModel75(), gs = rankedGroupsOf(lastData.groups);
      return (m.rows || []).filter((r) => !gs.some((g) => dt75Group(g.name) && g.stocks.some((s) => s.code === r.code))).map((r) => r.code + r.name);
    });
    check('75：只列刀劍空(32) 的族群＋AI 族裡的股票', !c75.wait && !out75.length, out75);
    check('75：12/17 多列不超過 9 檔（範圍縮小前 16 檔）', !c75.wait && c75.extra.length <= 9, c75.extra);
    // 期交所擋住／改問 Yahoo（沒有開盤價）：開盤價記在這台（sf75Mem）、補不齊就沿用最後一份完整的或寫警告（2026-12-17 檢查：14:07 161 個商品 131 個沒開盤價，名單剩 1 檔還寫「即時」）
    const sf = await page.evaluate(() => {
      const key = Object.keys(botState.cache).find((k) => k.startsWith('sf75|'));
      if (!key) return { noKey: true };
      const c = botState.cache[key], keep = c.data;
      const memKeep = { open: new Map(sf75Mem.open), mini: new Map(sf75Mem.mini), last: sf75Mem.last };
      const textOf = (h) => { const d = document.createElement('div'); d.innerHTML = h || ''; return d.textContent; };
      const codesOf = (m) => (m.rows || []).map((r) => r.code).sort().join(',');
      // frac＝拿掉開盤價的比例（照商品代號排，前面那幾成）、noVol＝連量也拿掉（Yahoo 備援沒有量）
      const strip = (frac, noVol) => {
        const ids = Object.keys(keep.quotes || {}).sort(), cut = Math.round(ids.length * frac), qs = {};
        ids.forEach((cid, i) => { const q = keep.quotes[cid]; qs[cid] = Object.assign({}, q, { day: q.day && i < cut ? Object.assign({}, q.day, { open: null }, noVol ? { volume: undefined } : {}) : q.day }); });
        return Object.assign({}, keep, { quotes: qs });
      };
      const reset = () => { sf75Mem.open = new Map(); sf75Mem.mini = new Map(); sf75Mem.last = null; };
      const out = {};
      try {
        const full = dtModel75();
        out.fullCodes = codesOf(full);
        out.fullLive = full.isLive;
        // 1) 全部沒開盤價、這台也沒記過：寫原因
        reset(); c.data = strip(1, true);
        const m1 = dtModel75(); out.blockedWait = m1.wait || null;
        // 2) 全部沒開盤價（也沒有量）、這台記過：用記著的開盤價、小型照記著的判斷，名單一樣、照樣即時
        reset(); c.data = keep; dtModel75(); c.data = strip(1, true);
        const m2 = dtModel75(); out.memoSame = codesOf(m2) === out.fullCodes; out.memoLive = m2.isLive; out.memoMini = (m2.rows || []).filter((r) => r.mini).map((r) => r.code).sort().join(',');
        // 3) 八成沒開盤價、這台沒記開盤價但有最後一份完整名單：沿用，不寫即時
        sf75Mem.open = new Map(); c.data = strip(0.8, true);
        const m3 = dtModel75(); out.carry = { same: codesOf(m3) === out.fullCodes, live: !!m3.isLive, label: m3.label || '', note: m3.note || '' };
        out.carryBot = textOf(botAnswerRaw('75')).slice(0, 220);
        // 4) 八成沒開盤價、什麼都沒記：照算剩下的，寫警告、不完整
        reset(); c.data = strip(0.8, true);
        const m4 = dtModel75(); out.partial = { n: (m4.rows || []).length, live: !!m4.isLive, label: m4.label || '', note: m4.note || '', wait: m4.wait || '' };
        out.partialHome = textOf(homeDaytradeColsHtml('75')).slice(0, 160);
        // 5) 網路錯誤：寫真正的錯誤（不是「期交所擋住」）；有最後一份完整的就沿用
        reset(); c.data = { status: 'error', message: '抓不到資料（Failed to fetch）' };
        const m5 = dtModel75(); out.errWait = m5.wait || '';
        reset(); c.data = keep; dtModel75(); c.data = { status: 'error', message: '抓不到資料（Failed to fetch）' };
        const m6 = dtModel75(); out.errCarry = { same: codesOf(m6) === out.fullCodes, note: m6.note || '' };
        // 6) 一成以內沒開盤價：照算，不算不完整
        reset(); c.data = strip(0.05, false);
        const m7 = dtModel75(); out.fewMissing = { live: !!m7.isLive, note: m7.note || '', n: (m7.rows || []).length };
        // 7) 「小型台光電」點了開 K 線圖用股名本身
        reset(); c.data = keep;
        const bot = botAnswerRaw('75'), home = homeDaytradeColsHtml('75');
        const pick = (h, attr) => { const d = document.createElement('div'); d.innerHTML = h; const el = d.querySelector('[' + attr + '="2383"]'); return el ? [el.getAttribute(attr.replace('code', 'name')), el.textContent.replace(/\s+/g, ' ').slice(0, 30)] : null; };
        out.botName = pick(bot, 'data-bot-code'); out.homeName = pick(home, 'data-code');
        return out;
      } finally { c.data = keep; sf75Mem.open = memKeep.open; sf75Mem.mini = memKeep.mini; sf75Mem.last = memKeep.last; }
    });
    check('75：期交所擋住（股期都沒有開盤價、這台也沒記過）時寫原因，不是空名單', sf.blockedWait === '期交所擋住，沒有股期開盤價，看不出股期黑K', sf);
    check('75：這次沒給開盤價（Yahoo 備援）但這台記過：用記著的開盤價，名單一樣、小型照舊', sf.memoSame && sf.memoLive && sf.memoMini === '2383,3529,3661', sf);
    check('75：八成沒開盤價時沿用最後一份完整名單、寫「沿用」跟原因、不寫即時', sf.carry.same && !sf.carry.live && /沿用/.test(sf.carry.label) && /只給/.test(sf.carry.note) && /沿用/.test(sf.carryBot) && !/即時/.test(sf.carryBot), sf.carry);
    check('75：八成沒開盤價、沒有完整名單可沿用：照算但寫警告、不完整、不寫即時', !sf.partial.wait && !sf.partial.live && /不完整/.test(sf.partial.label) && /名單不完整/.test(sf.partial.note) && /名單不完整/.test(sf.partialHome), sf.partial);
    check('75：網路錯誤寫真正的錯誤；有完整名單就沿用', /Failed to fetch/.test(sf.errWait) && !/期交所擋住/.test(sf.errWait) && sf.errCarry.same && /Failed to fetch/.test(sf.errCarry.note), { errWait: sf.errWait, errCarry: sf.errCarry });
    check('75：只缺一成以內的開盤價照算、照樣即時', sf.fewMissing.live && !sf.fewMissing.note && sf.fewMissing.n > 0, sf.fewMissing);
    check('75：小型台光電點了開 K 線圖用「台光電」（機器人、首頁）', sf.botName && sf.botName[0] === '台光電' && /小型台光電/.test(sf.botName[1]) && sf.homeName && sf.homeName[0] === '台光電' && /小型台光電/.test(sf.homeName[1]), { bot: sf.botName, home: sf.homeName });
    // 平日 08:45 開盤前：看前一個交易日的（12/18 08:00 看 12/17），寫「12/17 收盤」不寫「08:45 開盤後才看得出」
    await page.clock.setFixedTime(new Date('2026-12-18T08:00:00+08:00'));
    const pre = await page.evaluate(() => {
      const keepLD = lastData, key = Object.keys(botState.cache).find((k) => k.startsWith('sf75|')), c = botState.cache[key], keep = c.data;
      const memKeep = { open: new Map(sf75Mem.open), mini: new Map(sf75Mem.mini), last: sf75Mem.last };
      const textOf = (h) => { const d = document.createElement('div'); d.innerHTML = h || ''; return d.textContent; };
      try {
        lastData = Object.assign({}, keepLD, { heldClose: { session: '2026-12-17', today: '2026-12-18' }, quoteDate: '2026-12-17' });
        const m = dtModel75();
        const out = { wait: m.wait || '', n: (m.rows || []).length, live: !!m.isLive, latest: m.latest, bot: textOf(botAnswerRaw('75')).slice(0, 60) };
        // 前一天的報價沒有開盤價（Yahoo）、這台也沒記：寫要等 08:45
        sf75Mem.open = new Map(); sf75Mem.last = null;
        const qs = {};
        Object.entries(keep.quotes || {}).forEach(([cid, q]) => { qs[cid] = Object.assign({}, q, { day: q.day ? Object.assign({}, q.day, { open: null }) : null }); });
        botState.cache[key] = { at: Date.now(), data: Object.assign({}, keep, { quotes: qs }) };   // 上面那次過期重抓換了一個新的快取物件
        out.noOpenWait = dtModel75().wait || '';
        return out;
      } finally { lastData = keepLD; botState.cache[key] = c; c.data = keep; sf75Mem.open = memKeep.open; sf75Mem.mini = memKeep.mini; sf75Mem.last = memKeep.last; }
    }).catch((e) => ({ err: String(e) }));
    await page.clock.setFixedTime(new Date(FX.clock));
    check('75：平日開盤前看前一個交易日的股期黑K（12/18 08:00 寫「12/17 收盤」）', !pre.wait && pre.n > 0 && !pre.live && pre.latest === '2026-12-17' && /12\/17 收盤/.test(pre.bot), pre);
    check('75：開盤前前一天沒有開盤價也沒記過：寫要等 08:45 開盤', /08:45 開盤後/.test(pre.noOpenWait || ''), pre);
    // ---- 以前校正過的 ----
    const sc = await smallCases(page);
    check('族群明細：今天 +1.98%、昨天 +4.48% 族裡第 1、今天最弱 → 🔪（10/16 台表科）', /^🔪/u.test(sc.blade198), sc.blade198);
    check('族群明細：今天 +2.28%、昨天 +5.5% → 只標 🔰（12/17 尼克森）', sc.blade228 === '🔰', sc.blade228);
    check('族群明細：今天 +2.5%、昨天 +3.96% → 不標', sc.blade250 === '', sc.blade250);
    check('🔽N：昨天族裡第 1 名、今天第 5 名（不在空方段）→ 🔽4（12/22 老師 123）', sc.fallOut.fall === '🔽4' && sc.fallOut.bm === '', sc.fallOut);
    check('🔽N：昨天第 1 名掉到倒數第 4、標 🔰 → drop 8（32 寫 🔽8🔰，12/22 老師 32）', sc.fallZone.bm === '🔰' && sc.fallZone.drop === 8 && sc.fallZone.fall === '🔽8', sc.fallZone);
    check('🔽N：倒數 3 檔今天還漲、只標 🔰 → 不寫 🔽（12/17 老師 32）', sc.fallBottom.bm === '🔰' && sc.fallBottom.drop === 0 && sc.fallBottom.fall === '', sc.fallBottom);
    check('🔽N：昨天第 1 名今天第 5 名、還漲 4% → 不寫（12/17 老師 123）', sc.fallUp.fall === '' && sc.fallUp.bm === '', sc.fallUp);
    check('🔽N：昨天第 1 名今天倒數第 4、還漲 5% → 只標 🔰（12/17 老師 32）', sc.fallUpZone.bm === '🔰' && sc.fallUpZone.drop === 0 && sc.fallUpZone.fall === '', sc.fallUpZone);
    check('🔽N：昨天第 1 名今天倒數第 5、還漲 3.5% → 只標 🔰', sc.fallFifth.bm === '🔰' && sc.fallFifth.drop === 0 && sc.fallFifth.fall === '', sc.fallFifth);
    check('🔽N：昨天第 1 名今天還沒成交 → 第 2 名不寫', sc.fallNoTrade.fall === '' && sc.fallNoTrade.drop === 0, sc.fallNoTrade);
    check('🔽N：昨天第 1 名只漲 2.5%（不到 3%）→ 不寫', sc.fallSmall.fall === '' && sc.fallSmall.drop === 0, sc.fallSmall);
    const k = sc.k12;
    check('123 漲幅上限：11/13 康全電訊、精測、中揚光、11/09 華經 照樣擋', !k.kangquan1113 && !k.jingce1113 && !k.zhongyang1113 && !k.huajing1109, k);
    check('123 漲幅上限：11/24 中華資安（櫃買 +8.2%）、12/17 昇達科、創意 放過', k.zhonghua1124 && k.shengda1217 && k.chuangyi1217, k);
    check('報價沿用：同一天 10 分鐘前抓到的照用（stale），換一天不用', sc.carry.sameDay.price === 10.15 && sc.carry.sameDay.stale && sc.carry.nextDay.price === null, sc.carry);
    check('功課廣播：這一輪沒報價的不算跑，有報價掉出去的照算跑', sc.nq.TR01 === true && sc.nq.TR02 === false && sc.nq.TR02out === '12:10', sc.nq);
    check('報價沿用：盤前試撮的價只沿用 3 分鐘（09:10 不用 08:59 的試算價）', sc.carryPre.after10m === null && sc.carryPre.after1m === 10.15, sc.carryPre);
    check('缺報價提醒：缺 1 檔不寫、缺 15 檔才寫', sc.gap1 === '' && /15 檔沒即時報價/.test(sc.gap15), { gap1: sc.gap1, gap15: sc.gap15 });
    check('功課紀錄：沒報價的照上一份記（TR01），有報價掉出去的不補（TR02）', sc.nqCarry === 'TR03,TR01', sc.nqCarry);
    check('網頁沒有跳出錯誤', !errors.length, errors.slice(0, 5));
    await context.close();
    return cmp;
  } finally { await browser.close(); }
}

if (require.main === module){
  run(process.env.HTML || '').then(() => {
    if (process.env.HTML) return process.exit(0);
    const fail = results.filter((r) => !r.ok).length;
    console.log((fail ? '沒過：' : '全部通過：') + (results.length - fail) + ' 項通過、' + fail + ' 項沒過');
    process.exit(fail ? 1 : 0);
  }, (err) => { console.error('老師名單檢查跑不起來：' + String((err && err.stack) || err)); process.exit(1); });
}
module.exports = { run, compare, openPage, collect, FX };
