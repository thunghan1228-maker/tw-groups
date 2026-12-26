// 老師主力（分點）＋「主力用：老師分點／逐筆大單」切換的本機檢查（2026-12-22 使用者：「加老師的主力」「主力三連買是不是要改成跟老師的主力一樣」）。
// 做法跟 streak_market_check.js 一樣：載入 src/index.js 產生的首頁，用 Playwright 當成正式站打開；/api/broker-main、/api/chips-daily、/api/inst-rank、
// /api/stock-models 回手寫的假資料（96xx、95xx 是編的代號，數字也是編的），其他 API 照樣問正式站，斷言只看假資料那幾檔。
// 檢查：內定用老師的算法、可以切回來而且記得；換掉的只有主力（外資投信、原資料不動）；全市場都有主力、⑤ 收起來；分點還是前一天時不混日期；
// 老師主力那一組的檔數（先排全市場前 100 再篩均量）；讀不到時退回主力大單、說清楚、會再試；電腦表格與手機頁沒有 NaN；Worker 路由。
// 另外（審查補的）：那天沒有分點資料的外資連買照樣放 ⑤、全市場法人沒併進來時不亂補、同時買的投信天數跟張數同一天、空方名稱跟多方不同、離開老師主力名單後不照看不到的欄位排、寄信固定算法。
// 跑法：node build/assemble.js && node scripts/broker_main_check.js      要留截圖：SHOTS=/某個資料夾
'use strict';
const fs = require('fs');
const path = require('path');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站（NET_GUARD=cache／count／off 可以改，見 lib/net_guard.js）
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const U = 'https://tw-groups.judystock.workers.dev/', DATE = '2026-12-17', PREV = '2026-12-16', SHOTS = process.env.SHOTS || '';
const results = [];
function check(name, ok, detail){
  results.push(!!ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)));
}
// ---- 假資料：chips-daily（主力大單、法人）、inst-rank（全市場法人）、broker-main（分點主力） ----
const uni = (name, mf, fo, tr, x) => Object.assign({ name, group: '測試族群', market: 'TSE', streak: { mf, foreign: fo, trust: tr, dealer: 0, total: 0 }, close: 100, prevClose: 99, changePct: 1.01, volume: 10000, foreign: 500, trust: 300, dealer: 0, total: 800, mf: { net: 400, pct: 4 } }, x || {});
const chips = (date) => ({ status: 'ok', date, dates: [DATE, PREV], institutionalDates: [DATE, PREV], sources: { TSE: { rows: 1 }, OTC: { rows: 1 } }, stocks: date === DATE ? {
  '9601': uni('甲一', 0, 4, 3),            // 大單沒連買、分點連買 4 天 → ★
  '9602': uni('乙二', 5, 3, 0),            // 大單連買 5 天、分點連賣 → ④僅外資
  '9603': uni('丙三', 0, 0, 0),            // 分點連買 6 天 → ③
  '9604': uni('丁四', -3, 0, -1, { trust: -50 }),   // 分點今天買、投信今天賣（連賣 1 天；前一天買 700、連買 1 天）
} : { '9601': uni('甲一', 0, 3, 3), '9602': uni('乙二', 4, 4, 0), '9603': uni('丙三', 0, 0, 0), '9604': uni('丁四', 0, 0, 1, { trust: 700, volume: 9000 }) } });
const ir = (code, name, fs0, ts, f, t) => ({ code, name, mkt: 'OTC', f, t, fs: fs0, ts, f5: 0, t5: 0, c: 20, p: 0.5, v: 5000, g: '' });
const rank = (date, more) => ({ status: 'ok', date, markets: ['OTC', 'TSE'], rows: [ir('9605', '戊五', 3, 0, 100, 0), ir('9606', '己六', 5, 0, 200, 0), ir('9607', '庚七', 0, 4, 0, 90)].concat(more ? [ir('9611', '子一', 4, 0, 300, 0)] : []) });   // 不在逐筆範圍的三檔；more＝再加一檔外資連買 4 天、分點那份沒有的
const COLS = ['name', 'streak', 'd1', 'd5', 'd10', 'd20', 'a1', 'a5', 'a10', 'v1', 'v5', 'v10', 'v20', 'av20', 'shares', 'close', 'pct'];
function broker(date){
  const row = (name, st, d1, av, sh, c) => [name, st, d1, d1 * 4, d1 * 8, d1 * 10, d1 * (c || 50) / 10, d1 * 4 * (c || 50) / 10, d1 * 8 * (c || 50) / 10, 2000, 10000, 20000, 40000, av, sh, c || 50, 1.25];
  const rows = {
    '9601': row('甲一', 4, 900, 2000, 90000), '9602': row('乙二', -3, -800, 2000, 90000), '9603': row('丙三', 6, 700, 2000, 90000), '9604': row('丁四', 1, 600, 2000, 90000),
    '9605': row('戊五', 3, 500, 2000, 90000), '9606': row('己六', -1, -10, 2000, 90000), '9608': row('辛八', 12, 1000, 2000, 90000), '9609': row('壬九', 11, 990, 80, 90000),   // 9608 法人那份沒列；9609 均量不到 500
    '9610': row('癸十', 0, 0, null, null, null) };   // 均量、股本都沒有：不能變 NaN
  for (let i = 0; i < 130; i++) rows[String(9400 + i)] = row('路人' + i, 1, 400 - i, i % 2 ? 2000 : 80, 90000);   // 130 檔路人：前 100 名先滿了再篩均量
  return { status: 'ok', date, updated: date + 'T20:20:00+08:00', days: 45, minAvgVol: 500, cols: COLS, rows };
}
const MODELS = { status: 'ok', asOf: DATE, coverage: { instLast: DATE }, mrl: null, models: [{ key: 't1', name: '測試模型', cat: 'chip', side: 'long', recent: [], picks: [{ code: '9603', name: '丙三', close: 100, pct: 1 }] }] };

async function newPage(browser, vp, errs, st, ls, opt){
  const ctx = await browser.newContext(Object.assign({ viewport: vp, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }, opt || {}));
  await ctx.addInitScript((kv) => { try { localStorage.setItem('stkPrefs', JSON.stringify({ side: 'b', min: 1, cdays: 3, cpct: 0 })); Object.keys(kv).forEach((k) => { if (!sessionStorage.getItem('seed')) localStorage.setItem(k, kv[k]); }); sessionStorage.setItem('seed', '1'); } catch (_) {} }, Object.assign({ chipAsof: 'day' }, ls || {}));
  await ctx.clock.install({ time: new Date('2026-12-17T14:30:00Z') });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  const html = await renderHome();
  const json = (o) => ({ contentType: 'application/json', body: JSON.stringify(o) });
  await page.route((u) => u.origin + u.pathname === U, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  await page.route('**/api/chips-daily**', (r) => (st.chipsDown ? (st.chipsHit = (st.chipsHit || 0) + 1, r.fulfill({ status: 500, contentType: 'application/json', body: '{"status":"error"}' })) : r.fulfill(json(chips(new URL(r.request().url()).searchParams.get('date') || DATE)))));
  await page.route('**/api/inst-rank**', (r) => (st.rankDown ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"status":"error"}' }) : r.fulfill(json(rank(new URL(r.request().url()).searchParams.get('date') || DATE, st.more)))));
  await page.route('**/api/stock-models**', (r) => r.fulfill(json(MODELS)));
  await page.route('**/api/broker-main**', (r) => { st.hits = (st.hits || 0) + 1; return st.down ? r.fulfill({ status: 502, contentType: 'application/json', body: '{"status":"error"}' }) : r.fulfill(json(st.empty ? { status: 'empty' } : broker(st.date || DATE))); });
  await page.goto(U, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal{display:none !important}' });
  await page.waitForTimeout(2500);
  return { ctx, page };
}
// 頁面裡共用的小工具：讀好資料、算某一邊的檔數
const HELP = () => {
  window.T_ready = async () => { STK.a.at = 0; STK.a.busy = false; STK.a.chips = null; await stkLoad('a'); for (let i = 0; i < 40 && CHIP_ASOF === 'prev' && STK.a.chips.prevState !== 'ok'; i++) await new Promise((x) => setTimeout(x, 100)); };
  window.T_run = (side, o) => { const k = { min: STK.min, cdays: STK.cdays, cpct: STK.cpct, strat: STK.strat }; Object.assign(STK, { min: 1, cdays: 3, cpct: 0, strat: '' }, o || {}); try { const v = stkBuild('a', side), n = {}, all = {}, g = {}; v.strats.forEach((s) => { n[s[0]] = s[1]; all[s[0]] = s[3]; g[s[0]] = s[2]; }); const own = {}; v.solo.forEach((m, nm) => { own[nm] = [...m.keys()]; }); const has = (c) => (v.hits.get(c) || { names: [] }).names.filter((x) => /^連/.test(x)); return { n, all, g, own, names: { a: has('9601'), b: has('9602'), c: has('9603'), e: has('9605'), f: has('9606'), g: has('9607'), h: has('9608') } }; } finally { Object.assign(STK, k); } };
};

// 寄信預覽的小幫手（兩個地方共用）。機器人名單有幾份在測試環境讀不到、其他要連線上即時資料的名單也跟這裡要驗的無關：還在讀的當成 0 檔，信才排得完。
const MAILH = () => {
  const bot0 = stkBotCompute; stkBotCompute = function(){ const o = bot0.apply(this, arguments), fix = (a) => (a || []).map((x) => [x[0], x[1] === null ? new Map() : x[1]]); return { b: fix(o.b), s: fix(o.s) }; };
  window.T_mail = async () => { const seen = [], orig = stkBuild; stkBuild = function(){ seen.push(CHIP_MAIN + (bmUse() ? '*' : '')); const o = orig.apply(this, arguments); o.strats = o.strats.map((x) => (x[1] === null && x[2] !== BM_GRP && !/連三買|同時/.test(x[0]) ? [x[0], 0].concat(x.slice(2)) : x)); return o; }; const pr = mailReportBuild({ local: true, pref: { min: 1, cdays: 3, cpct: 0 } }).catch((e) => ({ err: String(e) })); const got = await Promise.race([pr, new Promise((x) => setTimeout(() => x(null), 45000))]); stkBuild = orig; return { seen: [...new Set(seen)], n: seen.length, pend: got ? [] : stkBuild('a', 'b').strats.concat(stkBuild('a', 's').strats).filter((x) => x[1] === null).map((x) => x[0]), html: got && got.html ? got.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') : '', err: got && got.err }; };
};

(async () => {
  const browser = await chromium.launch(), errs = [];
  const jobs = [];

  // ===== 1. 內定用老師的算法：連三買分類、原資料不動、切換 =====
  jobs.push(async () => {
    const st = {}, { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, errs, st);
    await page.evaluate(HELP);
    const r = await page.evaluate(async () => {
      await T_ready();
      const d = STK.a.chips, v = chipsViewOf(d), out = { def: CHIP_MAIN, use: bmUse(), note: chipMainNote() };
      out.v = { a: v.stocks['9601'].streak, bnet: v.stocks['9602'].mf.net, e: [v.stocks['9605'].nomf, v.stocks['9605'].streak], g: v.stocks['9607'].nomf, h: v.stocks['9608'] };
      out.raw = d.stocks['9601'].streak.mf === 0 && d.stocks['9602'].mf.net === 400 && d.stocks['9605'].nomf === true && !d.stocks['9608'];
      out.b = T_run('b'); out.same = chipsViewOf(d) === v;
      mShell.chips = { at: Date.now(), data: d, busy: false }; openStreakPanel(); renderStreak(); await new Promise((x) => setTimeout(x, 200));
      const box = document.getElementById('streakBody');
      out.win = box.innerText; out.cards = box.querySelectorAll('.stk-card').length;
      box.querySelector('[data-chip-mainw="mf"]').click(); await new Promise((x) => setTimeout(x, 200));
      out.ls = localStorage.getItem('chipMain'); out.cards2 = box.querySelectorAll('.stk-card').length; out.old = T_run('b'); out.oldRaw = chipsViewOf(d) === d;
      box.querySelector('[data-chip-mainw="bm"]').click(); await new Promise((x) => setTimeout(x, 200));
      out.ls2 = localStorage.getItem('chipMain'); out.again = T_run('b'); closeStreakPanel();
      return out;
    });
    check('內定就是老師的分點算法，資料讀得到，寫明算到哪一天', r.def === 'bm' && r.use && /主力算到 12\/17/.test(r.note), r.note);
    check('換掉的只有主力：外資、投信天數不動；全市場都有主力（逐筆範圍外的 9605 也有）；法人沒列的 9608 補進來', r.v.a.mf === 4 && r.v.a.foreign === 4 && r.v.a.trust === 3 && r.v.bnet === -800 && r.v.e[0] === false && r.v.e[1].mf === 3 && r.v.e[1].foreign === 3 && r.v.h.streak.mf === 12 && r.v.h.close === 50, r.v);
    check('分點沒列的（9607 那天沒資料）才算沒有主力資料', r.v.g === true, r.v.g);
    check('原資料沒有被改掉、同一份只算一次', r.raw && r.same, { raw: r.raw, same: r.same });
    const N = r.b.names;
    check('連三買分類照分點主力：甲一 ★、乙二 ④（大單連買 5 天不算）、丙三 ③、戊五 ①、庚七 ⑥、辛八 ③', N.a.join() === '連三買★三方共振' && N.b.join() === '連三買④僅外資' && N.c.join() === '連三買③僅主力' && N.e.join() === '連三買①主力＋外資' && N.g.join() === '連三買⑥僅投信' && N.h.join() === '連三買③僅主力', N);
    check('⑤「沒有主力資料的外資連買」：這份資料裡一檔都沒有（統計表 0 檔）、視窗把空的那張收起來剩 6 張卡', r.b.n['連三買⑤全市場外資'] === 0 && r.cards === 6 && /主力算到 12\/17/.test(r.win) && !/NaN|undefined/.test(r.win), { cards: r.cards });
    check('切到「逐筆大單」：跟原本一模一樣（甲一不進 ★、乙二 ①、⑤ 回來 7 張卡），而且記住', r.ls === 'mf' && r.cards2 === 7 && r.oldRaw && !r.old.names.a.includes('連三買★三方共振') && r.old.names.b.join() === '連三買①主力＋外資' && r.old.n['連三買⑤全市場外資'] === 2, { ls: r.ls, c: r.cards2, o: r.old.names });
    check('切回「老師分點」：數字回到一樣，記住', r.ls2 === 'bm' && JSON.stringify(r.again.names) === JSON.stringify(N), r.again.names);
    await page.evaluate(() => chipMainSet('mf')); await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1500);
    check('重新整理後記得選過的「逐筆大單」', (await page.evaluate(() => CHIP_MAIN)) === 'mf');
    await ctx.close();
  });

  // ===== 2. 老師主力（分點）那一組的名單 =====
  jobs.push(async () => {
    const st = {}, { ctx, page } = await newPage(browser, { width: 1600, height: 950 }, errs, st);
    await page.evaluate(HELP);
    const r = await page.evaluate(async () => {
      await T_ready();
      const out = { b: T_run('b'), hi: T_run('b', { min: 4, cdays: 5 }), p: T_run('b', { cpct: 20 }), s: T_run('s'), names: { b: bmDefs('b').map((x) => x[0]), s: bmDefs('s').map((x) => x[0]) } };
      const keep = BMF.data; BMF.data = null; out.wait = T_run('b').n['主力連買3天']; BMF.data = keep;
      openXqBoard({}); xqb.qtab = 'sta'; STK.side = 'b'; STK.min = 2; STK.cdays = 3; STK.cpct = 0; STK.strat = '';
      xqbRenderQuote(); await new Promise((x) => setTimeout(x, 900));
      const box = document.getElementById('xqbQuote');
      out.grp = [...box.querySelectorAll('.xqb-stk-gl')].map((x) => x.innerText); out.main = [...box.querySelectorAll('[data-chip-main]')].map((x) => x.innerText + (x.classList.contains('on') ? '*' : ''));
      const click = async (n) => { box.querySelector('[data-stk-strat="' + n + '"]').click(); await new Promise((x) => setTimeout(x, 500)); };
      await click('主力連買10天');
      const cells = () => [...box.querySelectorAll('tr.xqb-stk-r')].map((tr) => [...tr.children].map((x) => x.innerText.trim()));
      out.head = [...box.querySelectorAll('.xqb-stk-tbl th')].map((x) => x.innerText.trim()); out.t10 = cells(); out.txt = box.innerText;
      await click('主力占股本5日'); out.t5 = cells().map((x) => x[0]); out.share = cells()[0];
      box.querySelector('[data-stk-sort="m5"]').click(); await new Promise((x) => setTimeout(x, 400)); out.srt = cells().map((x) => x[0]);
      STK.strat = ''; STK.min = 1; xqbRenderQuote(); await new Promise((x) => setTimeout(x, 500));   // 離開老師主力的名單：那三欄不見了，不能還照它排
      out.srtOff = { on: box.querySelectorAll('.xqb-stk-srt.on').length, first: (cells()[0] || [''])[0], keep: STK.sortK }; STK.sortK = null;
      return out;
    });
    const o = r.b.own;
    check('連買 3／5／10 天：均量不到 500 張的（壬九）不列', o['主力連買3天'].sort().join() === '9601,9603,9605,9608' && o['主力連買5天'].sort().join() === '9603,9608' && o['主力連買10天'].join() === '9608', { a: o['主力連買3天'], b: o['主力連買5天'], c: o['主力連買10天'] });
    // 前 100 名＝9608、9609、9601、9603、9604、9605（6 檔）＋路人 0～93；篩掉壬九和偶數路人（均量 80）→ 5＋47＝52
    check('占股本前 100：先在全市場排前 100 再篩均量（52 檔，不是篩完再補滿 100）', o['主力占股本1日'].length === 52 && o['主力占股本1日'][0] === '9608' && !o['主力占股本1日'].includes('9609') && o['主力占股本1日'].includes('9493') && !o['主力占股本1日'].includes('9495'), o['主力占股本1日'].length);
    check('金額前 100、三個都進：同樣 52 檔；股本、均量都沒有的癸十不出現、不會壞', o['主力金額1日'].length === 52 && o['主力金額三個都進'].length === 52 && o['主力占股本三個都進'].length === 52 && !Object.values(o).some((x) => x.includes('9610')), o['主力金額三個都進'].length);
    check('不受「連買天數」「至少符合」影響、也不算進別的檢視的「符合幾個」', JSON.stringify(r.hi.own['主力連買3天']) === JSON.stringify(r.b.own['主力連買3天']) && r.hi.n['主力金額5日'] === 52 && !r.b.names.a.includes('主力連買3天'), r.hi.n['主力金額5日']);
    check('占成交量 ≥20% 照套（剩 5 檔），旁邊留不限的檔數', r.p.n['主力占股本1日'] === 5 && r.p.all['主力占股本1日'] === 52 && r.p.own['主力占股本1日'].includes('9608'), { n: r.p.n['主力占股本1日'], all: r.p.all['主力占股本1日'] });
    check('空方對稱：連賣 3 天＝乙二；沒有賣超的不會湊滿 100', r.s.own['主力連賣3天'].join() === '9602' && r.s.own['主力賣超占股本1日'].sort().join() === '9602,9606', r.s.own);
    check('空方的名稱跟多方都不一樣（寄信的勾選用名稱記，同名會多空一起勾）', r.names.b.length === 13 && r.names.s.length === 13 && !r.names.b.some((n) => r.names.s.includes(n)), r.names);
    check('還沒讀到時顯示「…」不是 0', r.wait === null, r.wait);
    check('電腦表：有「老師主力（分點）」一組、上面有「老師分點／逐筆大單」', r.grp.includes('老師主力（分點）') && r.main.join() === '老師分點*,逐筆大單', { g: r.grp, m: r.main });
    const h = r.head.map((x) => x.replace(/[▲▼]/g, '')), row = r.t10[0] || [], at = (n) => row[h.indexOf(n)];
    check('電腦表：點「主力連買10天」列出辛八，主力 1,000 連買12、5 日 4,000、20 日 10,000、5 日占股本 +4.44', r.t10.length === 1 && row[0].startsWith('9608') && /^1,000\s*連買12$/.test(at('主力')) && at('主力5日') === '4,000' && at('主力20日') === '10,000' && at('5日占股本%') === '+4.44', { h, row });
    check('電腦表：說明寫清楚、沒有 NaN／undefined', /老師的分點主力：分點主力連續 10 天以上買超/.test(r.txt) && !/NaN|undefined/.test(r.txt), (r.txt.match(/.{20}(NaN|undefined).{20}/) || [''])[0]);
    check('電腦表：占股本那條照大小排、表頭也能排', r.t5[0].startsWith('9608') && r.t5[1].startsWith('9601') && r.srt[0].startsWith('9608'), { a: r.t5.slice(0, 3), b: r.srt.slice(0, 3) });
    check('離開老師主力的名單後：不照看不到的「主力5日」排（回到符合最多的在前面）、表頭沒有亮著的箭頭', r.srtOff.keep === 'm5' && r.srtOff.on === 0 && r.srtOff.first.startsWith('9603'), r.srtOff);
    if (SHOTS){ fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, 'bm_desktop.png') }); }
    await ctx.close();
  });

  // ===== 3. 分點還停在前一個交易日（晚上六點半以前）：日期不混用 =====
  jobs.push(async () => {
    const st = { date: PREV }, { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, errs, st, { chipAsof: 'prev' });
    await page.evaluate(HELP);
    const r = await page.evaluate(async () => {
      await T_ready();
      const v = chipsViewOf(STK.a.chips), out = { note: chipMainNote(), src: stkCoSrc().date, b: T_run('b'), h: v.stocks['9608'], a: v.stocks['9601'].streak };
      openXqBoard({}); xqb.qtab = 'sta'; STK.side = 'b'; STK.strat = '主力＋投信同時買'; xqbRenderQuote(); await new Promise((x) => setTimeout(x, 900));
      const box = document.getElementById('xqbQuote'), h = [...box.querySelectorAll('.xqb-stk-tbl th')].map((x) => x.innerText.replace(/[▲▼]/g, '').trim()), tr = [...box.querySelectorAll('tr.xqb-stk-r')].find((x) => x.dataset.xqbCode === '9604');
      out.h2 = h; out.row = tr ? [...tr.children].map((x) => x.innerText.trim()) : null; out.txt = box.innerText;
      // 2026-12-26：三方同時買那一條，外資欄也標那一天、散戶＝−(外資＋投信) 跟旁邊兩欄同一天
      STK.strat = SPK_CO3.b; xqbRenderQuote(); await new Promise((x) => setTimeout(x, 700));
      out.h3 = [...box.querySelectorAll('.xqb-stk-tbl th')].map((x) => x.innerText.replace(/[▲▼]/g, '').trim());
      out.rows3 = [...box.querySelectorAll('tr.xqb-stk-r')].map((x) => [x.dataset.xqbCode].concat([...x.children].map((y) => y.innerText.trim())));
      out.src3 = (() => { const src = stkCoSrc(); return src.codes.filter((c2) => stkCo3Has(src.of(c2), 1)).sort().map((c2) => [c2, src.of(c2).fn, src.of(c2).tn]); })();
      STK.strat = '主力＋投信同時買';
      CHIP_ASOF = 'day'; out.day = chipsViewOf(STK.a.chips).stocks['9601'].streak; CHIP_ASOF = 'prev'; out.back = chipsViewOf(STK.a.chips).stocks['9601'].streak;
      return out;
    });
    check('畫面寫「主力算到 12/16」', /主力算到 12\/16/.test(r.note), r.note);
    check('同時買：主力、投信都用 12/16 那天的（丁四當天投信賣 50、前一天買 700 → 要列）', r.src === '2026-12-16' && r.b.own['主力＋投信同時買'].includes('9604'), r.b.own['主力＋投信同時買']);
    check('同時買的表格：主力欄、投信欄都標 (12/16)，投信是那天的 700、旁邊的天數也是那天的「連買1」（不是今天的連賣）', r.row && r.h2.includes('主力(12/16)') && /^600/.test(r.row[r.h2.indexOf('主力(12/16)')]) && /^700\s*連買1$/.test(r.row[r.h2.indexOf('投信(12/16)')] || '') && /12\/16/.test(r.txt), { h: r.h2, row: r.row });
    {
      const num = (t) => Number(String(t || '').replace(/,/g, '').match(/^[+-]?\d+(\.\d+)?/) ? String(t).replace(/,/g, '').match(/^[+-]?\d+(\.\d+)?/)[0] : NaN), iF = r.h3.indexOf('外資(12/16)') + 1, iT = r.h3.indexOf('投信(12/16)') + 1, iR = r.h3.indexOf('散戶') + 1;
      const ok = r.src3.length > 0 && r.rows3.length === r.src3.length && iF > 0 && iT > 0 && iR > 0 && r.src3.every(([c2, fn, tn]) => { const row = r.rows3.find((x) => x[0] === c2); return row && num(row[iF]) === Math.round(fn) && num(row[iT]) === Math.round(tn) && num(row[iR]) === -Math.round(fn + tn); });
      check('三方同時買的表格：外資欄、投信欄都標 (12/16)、都是那一天的張數，散戶＝−(外資＋投信) 也是那一天的', ok, { h3: r.h3, rows3: r.rows3.slice(0, 3), src3: r.src3 });
    }
    check('只有分點有的股票：不拿前一天的收盤價當今天的', r.h && r.h.close === undefined && r.h.volume === undefined, r.h);
    check('外資投信「前一天／當天」和主力切換互不影響（切過去再切回來都對）', r.a.mf === 4 && r.a.foreign === 3 && r.day.mf === 4 && r.day.foreign === 4 && r.back.foreign === 3, { a: r.a, d: r.day, b: r.back });
    await ctx.close();
  });

  // ===== 4. 讀不到：先用主力大單、寫清楚、會再試 =====
  jobs.push(async () => {
    const st = { down: true }, { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, errs, st);
    await page.evaluate(HELP);
    const r = await page.evaluate(async () => { await T_ready(); const o = { use: bmUse(), note: chipMainNote(), b: T_run('b'), again: bmLoad() === null, v: chipsViewOf(STK.a.chips) === STK.a.chips };
      openXqBoard({}); xqb.qtab = 'sta'; STK.side = 'b'; STK.min = 2; STK.strat = '主力連買3天'; xqbRenderQuote(); await new Promise((x) => setTimeout(x, 700)); o.txt = document.getElementById('xqbQuote').innerText; STK.strat = ''; return o; });
    check('讀不到：先用主力大單（⑤ 也回來）、老師那組顯示「…」、畫面寫明', !r.use && r.v && /讀不到，先用主力大單/.test(r.note) && r.b.n['連三買⑤全市場外資'] === 2 && r.b.n['主力連買3天'] === null, { note: r.note, n: r.b.n['主力連買3天'] });
    check('讀不到時點老師主力的某一條：寫「讀不到、稍後再試」，不是叫人去調「至少符合」', /老師的分點主力讀不到，稍後自動再試/.test(r.txt) && !/把「至少符合」調小/.test(r.txt), (r.txt.match(/.{0,30}(讀不到|調小).{0,30}/g) || []).join(' | '));
    const h0 = st.hits; st.down = false;
    const r2 = await page.evaluate(async () => { const quiet = bmLoad() === null; BMF.at -= 61e3; await bmLoad(); return { quiet, use: bmUse(), n: T_run('b').n['主力連買3天'] }; });
    check('一分鐘內不重問、過了就再試，讀到就換成老師的', r2.quiet && st.hits === h0 + 1 && r2.use && r2.n === 4, { r2, hits: [h0, st.hits] });
    st.down = true;
    const r3 = await page.evaluate(async () => { BMF.at -= 11 * 60e3; await bmLoad(); return { use: bmUse(), err: BMF.err, note: chipMainNote() }; });
    check('讀到過之後才壞：沿用上一份，不會跳回去', r3.use && r3.err && /主力算到/.test(r3.note), r3);
    await ctx.close();
  });

  // ===== 5. 手機頁 =====
  jobs.push(async () => {
    const st = {}, { ctx, page } = await newPage(browser, { width: 390, height: 844 }, errs, st, {}, { isMobile: true, hasTouch: true });
    await page.evaluate(HELP);
    const r = await page.evaluate(async () => {
      await T_ready();
      const txt = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      mShell.chips = { at: Date.now(), data: STK.a.chips, busy: false }; mShell.statKind = 'a'; mShell.statStratOpen = true;
      const out = { streak: txt(mStreakHtml()), stat: mStatHtml() };
      STK.strat = '主力連買3天'; mShell.statStratOpen = false; out.list = txt(mStatHtml()); STK.strat = '';
      mStkAct('main'); out.m1 = CHIP_MAIN; out.s2 = txt(mStreakHtml()); mStkAct('smain:bm'); out.m2 = CHIP_MAIN; return out;
    });
    check('手機連三買：主力用老師的、沒有 ⑤、說明對、沒有 NaN', /主力 老師分點/.test(r.streak) && !/⑤ 外資連買/.test(r.streak) && /15 個券商分點/.test(r.streak) && /主力算到 12\/17/.test(r.streak) && !/NaN|undefined/.test(r.streak), r.streak.slice(0, 300));
    check('手機選股統計：有「主力用」兩顆、老師主力（分點）一組、點進去的名單對', /smain:bm/.test(r.stat) && /老師主力（分點）/.test(r.stat) && ['9601', '9603', '9605', '9608'].every((c) => r.list.includes(c)) && !/9609|9602/.test(r.list) && /全部/.test(r.list) && !/NaN|undefined/.test(r.list), r.list.slice(0, 700));
    check('手機切換：逐筆大單 ⇄ 老師分點', r.m1 === 'mf' && r.m2 === 'bm' && /⑤ 外資連買/.test(r.s2), { a: r.m1, b: r.m2 });
    await ctx.close();
  });

  // ===== 5b. 那天沒有分點資料的股票、全市場法人沒併進來 =====
  jobs.push(async () => {
    const st = { more: true }, { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, errs, st);
    await page.evaluate(HELP);
    const r = await page.evaluate(async () => {
      await T_ready();
      const d = STK.a.chips, out = { v: chipsViewOf(d).stocks['9611'], b: T_run('b') };
      mShell.chips = { at: Date.now(), data: d, busy: false }; openStreakPanel(); renderStreak(); await new Promise((x) => setTimeout(x, 200));
      const box = document.getElementById('streakBody'); out.cards = box.querySelectorAll('.stk-card').length;
      out.f = [...box.querySelectorAll('.stk-card')].map((c) => c.innerText.replace(/\s+/g, ' ')).find((t) => /⑤/.test(t)) || '';
      out.mob = mStreakHtml().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); closeStreakPanel();
      openXqBoard({}); xqb.qtab = 'sta'; STK.side = 'b'; STK.min = 1; STK.strat = ''; xqbRenderQuote(); await new Promise((x) => setTimeout(x, 700));
      const fb = document.querySelector('#xqbQuote [data-stk-strat="連三買⑤全市場外資"]'); out.tip = fb ? fb.title : '(沒有這顆)';
      STK.strat = '連三買⑤全市場外資'; mShell.statStratOpen = false; out.mstat = mStatHtml().replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); STK.strat = '';
      chipMainSet('mf'); xqbRenderQuote(); await new Promise((x) => setTimeout(x, 500)); const fb2 = document.querySelector('#xqbQuote [data-stk-strat="連三買⑤全市場外資"]'); out.tipMf = fb2 ? fb2.title : ''; chipMainSet('bm');
      return out;
    });
    check('統計面板的 ⑤：名稱不變（寄信用名稱記），滑鼠提示和手機點進去都寫明「只列那天沒有分點資料的」；切到逐筆大單時寫的是原本的意思', /只列那天沒有分點資料、外資連買的股票/.test(r.tip) && /只列那天沒有分點資料、外資連買的股票/.test(r.mstat) && /子一/.test(r.mstat) && /逐筆範圍外、沒有主力資料/.test(r.tipMf), { tip: r.tip, tipMf: r.tipMf, m: (r.mstat.match(/.{0,20}只列那天.{0,30}/) || [''])[0] });
    check('那天沒有分點資料、外資連買 4 天的股票：照樣列在 ⑤（不會從所有分類消失），說明寫「那天沒有分點資料」', r.v && r.v.nomf === true && r.b.n['連三買⑤全市場外資'] === 1 && r.cards === 7 && /9611/.test(r.f) && /那天沒有分點資料，只看外資/.test(r.f) && /⑤ 外資連買/.test(r.mob) && /子一/.test(r.mob), { n: r.b.n['連三買⑤全市場外資'], cards: r.cards, f: r.f.slice(0, 120) });
    await ctx.close();
    const st2 = { rankDown: true }, p2 = await newPage(browser, { width: 1500, height: 950 }, errs, st2);
    await p2.page.evaluate(HELP);
    const q = await p2.page.evaluate(async () => {
      await T_ready();
      const d = STK.a.chips, v = chipsViewOf(d), out = { err: d.mkErr, n: Object.keys(v.stocks).length, has: !!v.stocks['9608'], a: v.stocks['9601'].streak.mf, b: T_run('b'), note: chipMainNote() + chipMkNote(d) };
      mShell.chips = { at: Date.now(), data: d, busy: false }; openStreakPanel(); renderStreak(); await new Promise((x) => setTimeout(x, 200));
      out.win = document.getElementById('streakBody').innerText; out.mob = mStreakHtml().replace(/<[^>]+>/g, ' '); closeStreakPanel();
      return out;
    });
    check('全市場法人沒併進來：只有分點有的股票不補（不然外資投信當成 0，全部掉進 ③僅主力），逐筆範圍內的照常', !!q.err && q.n === 4 && !q.has && q.a === 4 && q.b.names.h.length === 0, { err: q.err, n: q.n, has: q.has, h: q.b.names.h });
    check('全市場法人沒併進來：畫面寫明只列約 680 檔、稍後再試（視窗、手機都有）；老師主力那一組不受影響', /全市場的外資、投信連買還沒讀到/.test(q.note) && /全市場的外資、投信連買還沒讀到/.test(q.win) && /全市場的外資、投信連買還沒讀到/.test(q.mob) && q.b.own['主力連買3天'].includes('9608'), { note: q.note });
    await p2.page.evaluate(MAILH);
    const b = await p2.page.evaluate(async () => { MAIL.picks = ['連三買★三方共振']; const mk = STK.a.chips && STK.a.chips.mkErr, t0 = Date.now(), r = await T_mail(); return { mk, mk2: STK.a.chips && STK.a.chips.mkErr, html: r.html, sec: Math.round((Date.now() - t0) / 1000) }; });
    check('寄信：全市場的外資、投信排行讀不到 → 信尾寫明連買名單只列約 680 檔（多等幾輪但不會卡住）', !!b.mk && /全市場的外資、投信連買沒讀到，連買名單只列約 680 檔/.test(b.html) && b.sec < 40 && true, { mk: b.mk, sec: b.sec, foot: (b.html.match(/連買的主力用.{0,80}/) || [''])[0] });
    await p2.ctx.close();
  });

  // ===== 5c. 寄信：主力用哪一種不跟這台的切換走；分點還是前一天時不混日期 =====
  jobs.push(async () => {
    const st = {}, { ctx, page } = await newPage(browser, { width: 1500, height: 950 }, errs, st, { chipMain: 'mf' });
    await page.evaluate(HELP); await page.evaluate(MAILH);
    const r = await page.evaluate(async () => {
      await T_ready();
      MAIL.picks = ['連三買★三方共振', '主力連買3天', '主力賣超占股本1日'];
      const run = T_mail;
      const out = { dev0: CHIP_MAIN, same: await run(), dev1: CHIP_MAIN };
      BMF.data = Object.assign({}, BMF.data, { date: '2026-12-16' }); out.old = await run(); out.dev2 = CHIP_MAIN;
      BMF.data = null; MAIL.picks = ['連三買★三方共振']; out.none = await run();   // 沒勾老師主力那一組：不用等它，信照樣排得出來
      return out;
    });
    // 分點主力第一次沒讀到（沒勾老師主力那一組）：信要多試幾次，不是直接退回逐筆大單
    const a = await page.evaluate(async () => { BMF.data = null; BMF.err = '分點主力讀不到'; BMF.at = Date.now(); const e0 = BMF.err; MAIL.picks = ['連三買★三方共振', '連三買⑤全市場外資', '連三賣⑤全市場外資']; const r = await T_mail(); return { e0, seen: r.seen, html: r.html, err: r.err }; });
    // 分點主力比法人籌碼新（法人那邊還沒更新）：信尾不要寫成「分點主力還停在…」
    const c = await page.evaluate(async () => { BMF.data = Object.assign({}, BMF.data, { date: '2026-12-18' }); const r = await T_mail(); return { html: r.html }; });
    check('寄信：這台選了「逐筆大單」，信還是用老師的分點算法（分點跟法人同一天時），算完這台的選擇不變', r.dev0 === 'mf' && r.same.n > 0 && r.same.seen.join() === 'bm*' && r.dev1 === 'mf', { seen: r.same.seen, n: r.same.n, dev: r.dev1 });
    check('寄信：分點還停在前一個交易日 → 改用逐筆大單，不把前一天的主力跟今天的外資投信混著算；分點讀不到也一樣', r.old.n > 0 && r.old.seen.join() === 'mf' && r.none.n > 0 && r.none.seen.join() === 'mf' && r.dev2 === 'mf', { old: r.old.seen, none: r.none.seen });
    const foot = (t) => (t.match(/連買的主力用.{0,40}/) || [''])[0], sec = (t, n) => (t.match(new RegExp('(多|空) ' + n + '[^檔]{0,90}檔', 'g')) || []).join('｜');
    check('寄信：信尾寫明主力用哪一種、哪一天（同一天＝老師分點；分點還在前一天＝逐筆大單並寫明；讀不到也寫）', /連買的主力用老師的分點算法（2026-12-17，20 日均量不到 500 張的不列）/.test(r.same.html) && /連買的主力用逐筆大單（分點主力還停在 2026-12-16）/.test(r.old.html) && /連買的主力用逐筆大單（分點主力讀不到）/.test(r.none.html), [foot(r.same.html), foot(r.old.html), foot(r.none.html), r.same.err || '', r.same.pend, r.none.pend]);
    check('寄信：三方共振那一段——同一天時是分點算的（有甲一）、分點還在前一天時是逐筆算的（沒有甲一）', /多 連三買★三方共振 1 檔/.test(r.same.html) && /甲一/.test(r.same.html) && /多 連三買★三方共振 0 檔/.test(r.old.html), [sec(r.same.html, '連三買★三方共振'), sec(r.old.html, '連三買★三方共振')]);
    check('寄信：老師主力那一段——分點還在前一天時標題寫「主力算到 12/16」；空方的「主力賣超占股本1日」只在空方出現一次', /多 主力連買3天 4 檔/.test(r.same.html) && /多 主力連買3天（主力算到 12\/16） 4 檔/.test(r.old.html) && sec(r.same.html, '主力賣超占股本1日') === '空 主力賣超占股本1日 2 檔', [sec(r.same.html, '主力連買3天'), sec(r.old.html, '主力連買3天'), sec(r.same.html, '主力賣超占股本1日')]);
    // 法人籌碼第一次整份沒讀到（幾秒後就好了）：信每 20 秒自己重讀一次，不是空等到逾時、籌碼那幾段全空
    st.chipsDown = true;
    await page.clock.fastForward(61000);   // 網頁自己會把 /api 的回應留 60 秒：先讓時間過去，重讀才真的問得到（問到的是壞掉的那份）
    await page.evaluate(async () => { const idle = async () => { for (let i = 0; i < 80 && STK.a.busy; i++) await new Promise((x) => setTimeout(x, 100)); }; await idle(); STK.a.at = 0; STK.a.chips = null; await stkLoad('a'); await idle(); });   // 先等正在讀的那一輪結束，不然它讀完會把籌碼放回來
    const none0 = await page.evaluate(() => !STK.a.chips);
    setTimeout(() => { st.chipsDown = false; }, 3000);
    const d = await page.evaluate(async () => { MAIL.picks = ['連三買★三方共振']; const t0 = Date.now(), r = await T_mail(); return { html: r.html, sec: Math.round((Date.now() - t0) / 1000), chips: !!STK.a.chips }; });
    check('寄信：法人籌碼第一次整份沒讀到 → 信自己每 20 秒重讀，讀到就照樣排（不是等到逾時、籌碼那幾段全空）', none0 && d.chips && /法人籌碼 2026-12-17/.test(d.html) && /連三買★三方共振[^檔（]*\d+ 檔/.test(d.html) && d.sec >= 15 && d.sec < 45, { none0, hit: st.chipsHit, sec: d.sec, foot: (d.html.match(/法人籌碼.{0,60}/) || [''])[0] });
    check('寄信：分點主力第一次沒讀到（沒勾老師主力那一組）→ 馬上再試、讀到就照樣用分點算法，不是直接退回逐筆大單', !!a.e0 && a.seen[a.seen.length - 1] === 'bm*' && /連買的主力用老師的分點算法（2026-12-17，20 日均量不到 500 張的不列）/.test(a.html), { e0: a.e0, seen: a.seen, foot: foot(a.html), err: a.err });
    check('寄信：⑤ 那一段用分點算法時，標題寫明「只剩那天沒有分點資料的」、其他的在 ★①④、量太小的不列；空方那一段寫的是「連賣」',
      /多 連三買⑤全市場外資（用分點主力時只剩那天沒有分點資料的；其他外資連買在 ★①④，20 日均量不到 500 張的不列） \d+ 檔/.test(a.html) && /空 連三賣⑤全市場外資（用分點主力時只剩那天沒有分點資料的；其他外資連賣在 ★①④，20 日均量不到 500 張的不列） \d+ 檔/.test(a.html),
      [sec(a.html, '連三買⑤全市場外資'), sec(a.html, '連三賣⑤全市場外資')]);
    check('寄信：分點主力比法人籌碼新 → 信尾寫「跟法人籌碼不同一天」，不寫成分點還停在舊的', /連買的主力用逐筆大單（分點主力是 2026-12-18，跟法人籌碼不同一天）/.test(c.html), foot(c.html));
    await ctx.close();
  });

  // ===== 6. Worker 路由：原封不動轉、檔案還沒有時回 empty =====
  jobs.push(async () => {
    const mod = await import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(__dirname, '..', 'src', 'index.js'))).toString('base64'));
    const old = globalThis.fetch, asked = []; let ok = true;
    globalThis.fetch = async (u) => { asked.push(String(u)); return ok ? new Response('{"status":"ok","date":"2026-12-17"}') : new Response('404', { status: 404 }); };
    try {
      const go = () => mod.default.fetch(new Request(U + 'api/broker-main'), {}, { waitUntil(){} });
      const a = await go(), ta = await a.text(); ok = false; const b = await go(), tb = await b.json();
      check('Worker /api/broker-main：讀 data 分支那份原封不動轉出去、快取 5 分鐘', ta === '{"status":"ok","date":"2026-12-17"}' && /data\/tpex\/broker-main\.json$/.test(asked[0]) && /max-age=300/.test(a.headers.get('cache-control')) && /json/.test(a.headers.get('content-type')), { ta, asked });
      check('檔案還沒有：回 empty、不快取', tb.status === 'empty' && b.headers.get('cache-control') === 'no-store', tb);
      // 收集派發（2026-12-25）：同一套，另一份檔案；?day=prev＝前一個交易日那份
      ok = true; asked.length = 0; const gc = (q) => mod.default.fetch(new Request(U + 'api/broker-count' + q), {}, { waitUntil(){} });
      const c1 = await gc(''), t1 = await c1.text(), c2 = await gc('?day=prev'); await c2.text(); ok = false; const c3 = await gc(''), t3 = await c3.json();
      check('Worker /api/broker-count：讀 data 分支那份原封不動轉出去、快取 5 分鐘；?day=prev 讀前一天那份；還沒有回 empty、不快取', t1 === '{"status":"ok","date":"2026-12-17"}' && /data\/tpex\/broker-count\.json$/.test(asked[0]) && /data\/tpex\/broker-count\/prev\.json$/.test(asked[1]) && /max-age=300/.test(c1.headers.get('cache-control')) && /json/.test(c1.headers.get('content-type')) && t3.status === 'empty' && c3.headers.get('cache-control') === 'no-store', { t1, asked, t3 });
    } finally { globalThis.fetch = old; }
  });

  for (const j of jobs.slice(0, -1).reduce((g, x, i) => { (g[Math.floor(i / 2)] = g[Math.floor(i / 2)] || []).push(x); return g; }, [])) await Promise.all(j.map((x) => x().catch((e) => check('這一段跑得完', false, String(e.stack || e)))));   // 兩段兩段一起跑
  await browser.close();
  await jobs[jobs.length - 1]();
  check('沒有網頁錯誤', !errs.length, errs);
  const bad = results.filter((x) => !x).length;
  console.log('\n' + (bad ? bad + ' 項沒過（共 ' + results.length + '）' : '全部通過（' + results.length + ' 項）'));
  process.exit(bad ? 1 : 0);
})();
