// 頁面放著不動、分頁切走時的輪詢檢查（2026-12-26 晚）。
// 量到的問題：分頁看不到時報價請求排著、20 秒放棄、整個首頁白重畫，切回來還寫「報價可能已過期」；5 分鐘紀錄在切回來那一刻一次送出好幾份、用的是切走前的舊報價；
// 週末整天每 5 分鐘重抓不會變的東西。這裡把 client_body.html 的那幾個函式抽出來，用假時鐘和編的資料跑：不碰網頁、不需要瀏覽器。
// 跑法：node scripts/idle_poll_check.js
'use strict';
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'build', 'client_body.html'), 'utf8');
const grab = (re, name) => { const m = re.exec(src); if (!m){ console.log('FAIL  找不到 ' + name); process.exit(1); } return m[0]; };
const F = {
  cal: grab(/function twTradingDay\(ms\)\{[\s\S]*?\n\}\n/, 'twTradingDay') + grab(/function twLiveSession\(\)\{[\s\S]*?\n\}\n/, 'twLiveSession'),
  poll: grab(/function marketPollActive\(\)\{[\s\S]*?\n\}\n/, 'marketPollActive') + grab(/function pollWhileMarket\(fn, ms, ok\)\{[\s\S]*?\n\}\n/, 'pollWhileMarket'),
  refresh: grab(/let refreshOwed = false;[\s\S]*?async function refresh\(\)\{\n[^\n]*\n[^\n]*\n/, 'refresh 開頭') + '  RUN.n += 1;\n}\n',
  rec: grab(/function tdSlotNow\(\)\{[\s\S]*?\n\}\n/, 'tdSlotNow') + grab(/async function tdRecordTick\(\)\{[\s\S]*?\n\}\n/, 'tdRecordTick'),
  day: grab(/const tdDay = [\s\S]*?\nfunction tdBarsBack\(\)/, 'tdDayBars').replace(/\nfunction tdBarsBack\(\)$/, '\n') + grab(/function tdDayMs\(date\)\{[^\n]*\n/, 'tdDayMs'),
  bundle: grab(/function liveBundleEvery\(\)\{[\s\S]*?\n\}\n/, 'liveBundleEvery'),
};
const results = [];
const check = (name, ok, detail) => { results.push(!!ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail))); };
// 假時鐘：T.now 自己推；setInterval 照順序跑
function world(iso){
  const T = { now: Date.parse(iso), iv: [] };
  class D extends Date { constructor(...a){ if (a.length) super(...a); else super(T.now); } static now(){ return T.now; } }
  T.Date = D; T.setInterval = (fn, ms) => { T.iv.push({ fn, ms, next: T.now + ms }); return T.iv.length; };
  T.to = (iso2) => { const end = Date.parse(iso2); for (;;){ const x = T.iv.slice().sort((a, b) => a.next - b.next)[0]; if (!x || x.next > end) break; T.now = x.next; x.next += x.ms; x.fn(); } T.now = end; };
  return T;
}
const HOL = new Set(['2026-12-25']);

(async () => {
  // ① 沒開盤的輪詢
  const poll = (iso, ok) => { const T = world(iso), hits = []; new Function('Date', 'setInterval', 'TW_HOLIDAYS', 'fn', 'ok', F.cal + F.poll + 'pollWhileMarket(fn, 15000, ok);')(T.Date, T.setInterval, HOL, () => hits.push(new Date(T.now + 8 * 3600e3).toISOString().slice(5, 16)), ok); return { T, hits }; };
  const sat = poll('2026-12-26T12:00:00+08:00', () => true); sat.T.to('2026-12-26T18:00:30+08:00');
  check('週末：上一次有抓到就 30 分鐘才再問一次', sat.hits.length === 12, sat.hits);
  const bad = poll('2026-12-26T12:00:00+08:00', () => false); bad.T.to('2026-12-26T13:00:30+08:00');
  check('週末沒抓到：照舊 5 分鐘就再試', bad.hits.length === 12, bad.hits);
  const mon = poll('2026-12-27T23:50:00+08:00', () => true); mon.T.to('2026-12-28T08:29:50+08:00'); const n0 = mon.hits.length; mon.T.to('2026-12-28T08:31:00+08:00');
  check('從週日開著到週一：半夜起恢復 5 分鐘一次，08:30 一到就每 15 秒（不會錯過開盤）', n0 >= 100 && mon.hits.slice(n0)[0] <= '12-28T08:30' && mon.hits.length - n0 >= 4, { n0, after: mon.hits.slice(n0) });
  const hol = poll('2026-12-25T09:00:00+08:00', () => true); hol.T.to('2026-12-25T10:00:30+08:00');
  check('平日休市也算沒開盤：30 分鐘一次', hol.hits.length === 2, hol.hits);

  // ② 分頁看不到
  const R = { n: 0 }, doc = { visibilityState: 'visible', cb: [], addEventListener(_, f){ this.cb.push(f); } }, set = (v) => { doc.visibilityState = v; doc.cb.forEach((f) => f()); };
  const st = { mock: false, snap: false }, refresh = new Function('document', 'RUN', 'lastData', 'CHART_WINDOW_MODE', 'refreshEmbedQuotes', F.refresh + 'return refresh;')(doc, R, st, false, () => {});
  await refresh(); const a = R.n; set('hidden'); await refresh(); await refresh(); const b = R.n; set('visible'); const c = R.n; set('hidden'); set('visible');
  check('分頁看不到：不抓也不重畫；切回來馬上補一次（只補一次）', a === 1 && b === 1 && c === 2 && R.n === 2, { a, b, c, d: R.n });
  st.snap = true; set('hidden'); await refresh();
  check('還沒拿到過真的報價（只有上次存的）：看不到時照舊去排', R.n === 3, R.n);

  // ③ 5 分鐘紀錄
  const rec = () => {
    const T = world('2026-12-24T10:01:30+08:00'), posts = [], S = { doc: { visibilityState: 'visible' }, at: new Date(T.now), hold: null };
    const tick = new Function('S', 'Date', 'document', 'posts', 'setTimeout', 'const TW_HOLIDAYS = new Set(), CHART_WINDOW_MODE = false, TD_RULES_VER = 1; const lastData = { quoteDate: "2026-12-24", quoteTime: "10:01:20" }; let groupDailyChanges = {}, brewLaunchData = {}; const tdRec = { done: new Set(), busy: false, at: 0, from: 0 }, tdState = { big: { data: {}, loading: false } }, bladeTrack = {};'
      + 'const twTodayStr = () => "2026-12-24", race333Model = () => ({ hasDaily: true }), tdLiveSnap = () => ({ total: 1, rows: [], k12: [], k12Tracked: true }), tdNqCarry = (x) => x, ssList = () => [], hot2Cache = {}, hot2Map = () => {}, fire23Model = () => null;'
      + 'const fetch = async (u, o) => { posts.push(JSON.parse(o.body).slot); if (S.hold) await S.hold; return { ok: true }; };'
      + F.rec.replace(/lastDataFetchedAt/g, 'S.at') + 'return tdRecordTick;')(S, T.Date, S.doc, posts, setTimeout);
    return { T, S, posts, tick };
  };
  const p1 = rec(); await p1.tick(); await p1.tick();
  check('5 分鐘紀錄：看得到、報價是新的 → 這個時段記一次', p1.posts.join() === '10:00', p1.posts);
  const p2 = rec(), min = async (p, n) => { for (let i = 0; i < n; i++){ p.T.now += 60e3; await p.tick(); } };
  p2.S.doc.visibilityState = 'hidden'; await p2.tick(); await min(p2, 13); p2.S.doc.visibilityState = 'visible'; await min(p2, 1);
  check('分頁看不到：不記；切回來、還是切走前的舊報價也不記（不會記到後面的時段）', p2.posts.length === 0, p2.posts);
  p2.S.at = new Date(p2.T.now); await p2.tick(); check('報價更新以後就照常記', p2.posts.join() === '10:15', p2.posts);
  const p4 = rec(); await p4.tick(); await min(p4, 14);
  check('一直看得到、只是報價來源卡住：照上一筆報價每個時段都記（錄影機靠這樣補）', p4.posts.join() === '10:00,10:05,10:10,10:15', p4.posts);
  const p5 = rec(); await p5.tick(); p5.T.now += 14 * 60e3; await p5.tick(); const s1 = p5.posts.join(); p5.S.at = new Date(p5.T.now + 1); await min(p5, 1);
  check('電腦睡了 14 分鐘醒來：先不記，報價更新以後才記', s1 === '10:00' && p5.posts.join() === '10:00,10:15', [s1, p5.posts]);
  const p3 = rec(); let go; p3.S.hold = new Promise((r) => { go = r; }); const t1 = p3.tick(); await new Promise((r) => setTimeout(r, 5)); await p3.tick(); await p3.tick(); go(); await t1;
  check('上一份還沒送完：不會重複送', p3.posts.join() === '10:00', p3.posts);

  // ④ 國際行情那份合併請求
  const every = (iso, live, fail) => { const T = world(iso); return new Function('Date', 'TW_HOLIDAYS', 'WORLDIDX', 'LIVEB', 'futLiveNow', 'worldIdxLiveNow', 'WORLD_IDX_CODES', F.cal + F.bundle + 'return liveBundleEvery();')(T.Date, HOL, { d: { items: {} } }, { fail: fail || 0 }, () => live, () => false, ['a']); };
  const e = [every('2026-12-26T12:00:00+08:00', false), every('2026-12-26T12:00:00+08:00', false, 1), every('2026-12-28T06:00:10+08:00', true), every('2026-12-28T10:00:00+08:00', true)];
  check('國際行情：全部休市 5 分鐘一次、上次失敗 1 分鐘；有市場開盤 30 秒、台股日盤 20 秒', e.join() === '300000,60000,30000,20000', e);

  // ⑤ 首頁 905／1+2 四欄：前幾根日K＋收完那天的 5 分K 一次問一批（/api/day-bars），沒給的才問單檔
  const day = (reply, iso) => {
    const T = world(iso || '2026-12-26T12:00:00+08:00'), urls = [], timers = [], back = { n: 0 };
    const f = new Function('Date', 'setTimeout', 'fetch', 'tdBarsBack', F.day + 'return tdDayBars;')(T.Date, (fn) => { timers.push(fn); return timers.length; }, async (u) => { urls.push(u); return reply(new URL('https://x' + u)); }, () => { back.n += 1; });
    return { T, urls, back, ask: (codes, over) => codes.map((c) => f(c, '2026-12-24', over !== false)), run: async () => { while (timers.length) timers.shift()(); for (let i = 0; i < 8; i++) await null; await new Promise((r) => setTimeout(r, 0)); } };
  };
  const m5 = Array.from({ length: 54 }, (_, i) => [100, 102, 99, 100 + i / 100]), codes = Array.from({ length: 130 }, (_, i) => String(9100 + i));
  const good = day((u) => ({ ok: true, json: async () => ({ status: 'ok', date: '2026-12-24', stocks: Object.fromEntries(u.searchParams.get('codes').split(',').filter((c) => c !== '9101').map((c) => [c, { m5: c === '9102' ? null : c === '9103' ? m5.map((b, i) => (i === 7 ? null : b)) : m5, d1: [['2026-12-23', 98, 101, 97, 100]] }])) }) }));
  const q1 = good.ask(codes), q2 = good.ask(codes); await good.run(); const q3 = good.ask(codes);
  check('130 檔分 3 次問、同一檔不重複問，問的時候先當「讀取中」', q1.concat(q2).every((x) => x === undefined) && good.urls.length === 3 && good.back.n === 3, { urls: good.urls.length, back: good.back.n });
  check('回來的 5 分K 時間從 09:00 起每 5 分鐘一根、日K 帶日期', q3[0].m5 && new Date(q3[0].m5.bars[0].ts + 288e5).toISOString().slice(0, 16) === '2026-12-24T09:00' && new Date(q3[0].m5.bars[53].ts + 288e5).toISOString().slice(11, 16) === '13:25' && q3[0].d1.bars[0].high === 101 && q3[0].m5.bars[0].high === 102, q3[0]);
  check('某 5 分鐘沒成交（null）：那一根跳過，後面的時間不會往前移', q3[3].m5 && q3[3].m5.bars.length === 53 && new Date(q3[3].m5.bars[7].ts + 288e5).toISOString().slice(11, 16) === '09:40', q3[3]);
  check('沒列的那檔日K、5 分K 都問單檔；只有日K 的那檔只問 5 分K（不影響其他檔）', !q3[1].d1 && !q3[1].m5 && q3[2].d1 && !q3[2].m5 && q3.filter((x) => x.m5).length === 128, [q3[1], q3[2]]);
  const nope = day(() => ({ ok: false, json: async () => ({}) })); nope.ask(codes); await nope.run(); const n1 = nope.ask(codes), u1 = nope.urls.length; await nope.run();
  nope.T.now += 6 * 60e3; const n2 = nope.ask(codes); await nope.run();
  check('整批問不到（後端換版）：全部改問單檔，5 分鐘後才再試整批', n1.every((x) => x && !x.d1 && !x.m5) && u1 === 3 && n2.every((x) => x === undefined) && nope.urls.length === 6, { u1, all: nope.urls.length });
  let over = false; const live = day(() => ({ ok: true, json: async () => ({ status: 'ok', date: '2026-12-24', stocks: { 9100: { m5: over ? m5 : null, d1: [['2026-12-23', 98, 101, 97, 100]] } } }) }), '2026-12-24T09:06:00+08:00');
  live.ask(['9100'], false); await live.run(); live.T.now += 2 * 3600e3; const l1 = live.ask(['9100'], false); await live.run(); const lu = live.urls.length;
  over = true; live.T.now = Date.parse('2026-12-24T14:40:00+08:00'); const l2 = live.ask(['9100']); await live.run(); const l3 = live.ask(['9100']);
  check('盤中只要日K：問一次就好；收完以後再問 5 分K，問的時候舊的先留著（不會閃「讀取中」）', l1[0].d1 && !l1[0].m5 && lu === 1 && l2[0] && l2[0].d1 && l3[0].m5 && live.urls.length === 2, { lu, n: live.urls.length });

  const pass = results.filter(Boolean).length;
  console.log(pass === results.length ? '\n全部通過（共 ' + pass + ' 項）' : '\n' + pass + '/' + results.length + ' 項通過');
  process.exit(pass === results.length ? 0 : 1);
})();
