// 選股頁「大盤產業」（泡泡圖＋四個分頁的族群表＋每個族群的指數 K 線圖）本機檢查（2026-12-27）。
// 使用者：網通、銅箔基板、IC設計…每一個族群都要能看到自己的 K 線圖。
// 大盤資訊、市場寬度、個股排行、縱軸、5 日、成員表的排序在 pick_bubble_check.js。
// 不連線上：本機小伺服器開 /pick，分類、指數、行情、日K 都是假的（代號 91xx、92xx、95xx、96xx 是編的）。
// 跑法：node build/assemble.js && node scripts/pick_industry_check.js      （要有 Playwright＋Chromium；約半分鐘）
//   SHOT=/某個/資料夾 會另外存幾張圖
'use strict';
const http = require('http');
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const results = [];
function check(name, ok, detail){
  results.push(!!ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 700)));
}
const DATE = '2026-12-24', NOW = '2026-12-27T20:00:00+08:00', r2 = (x) => Math.round(x * 100) / 100;
const back = (n) => { const o = [], d = new Date(DATE + 'T00:00:00Z'); while (o.length < n){ const w = d.getUTCDay(); if (w && w !== 6) o.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1); } return o; };
// 分類：XQ 14 個（每個 4 檔，隔壁兩個共用 1 檔；最後一個沒有代碼）、2 個產業各 2 個細產業、2 個概念股
const code = (i) => String(9101 + i), NAMES = {}, Q = {};
for (let i = 0; i < 48; i++){ const p = 40 + i * 3; NAMES[code(i)] = '測試' + '甲乙丙丁戊己庚辛'[i % 8] + (i >> 3); Q[code(i)] = { price: p, changePercent: r2(Math.sin(i * 1.7) * 5), volume: 1000 + i * 700, open: p, high: p + 2, low: p - 2 }; Q[code(i)].prevClose = r2(p / (1 + Q[code(i)].changePercent / 100)); }
const XN = ['網通設備', '銅箔基板', '印刷電路板', 'IC設計', '散熱模組', '連接器', '伺服器', '機器人', '重電', '軍工', '光通訊', '被動元件', '面板', '沒代碼'];
const XQ = { source: '測試', updated: '2026-12-05', indices: XN.map((n, i) => ({ name: n + '指標', ...(i < 13 ? { code: 'I9000' + String(10 + i) } : {}), members: [0, 1, 2, 3].map((k) => ({ code: code(i * 3 + k), name: NAMES[code(i * 3 + k)] })), ref: { date: '2026-12-04', close: 5000 + i, prev: 4990 } })) };
XQ.indices[0].own = [0, 1].map((k) => ({ code: code(k), name: NAMES[code(k)] }));   // 市值加權那一種用自己整理的成分股；其他沒有 own 的先用 XQ 那份
XQ.indices.push({ name: '只有自己的指標', code: 'I900099', own: [20, 21, 22].map((k) => ({ code: code(k), name: NAMES[code(k)] })) });   // XQ 沒有這一組
const pick = (a, b) => Object.keys(NAMES).slice(a, b);
const CHAIN = { source: '測試', updated: '2026-12-03', names: NAMES, industries: [{ id: 'T000', name: '測試半導體', nodes: [{ id: 'T100', name: '測試設計', pos: '上游', codes: pick(0, 8) }, { id: 'T200', name: '測試封裝', pos: '下游', codes: pick(8, 14) }] }, { id: 'U000', name: '測試通信', nodes: [{ id: 'U100', name: '測試交換器', pos: '上游', codes: pick(14, 22) }, { id: 'U200', name: '測試天線', pos: '中游', codes: pick(22, 30) }] }] };
const EXTRA = [{ key: 'grp:AB12CD01', name: '概念甲', codes: pick(3, 9) }, { key: 'grp:AB12CD02', name: '概念乙', codes: pick(30, 36) }];
// 指數：[日期, 收盤, 前收, 成交值(億), 20 日均值]。第 k 個細產業漲 k-5 %、成交值 (20-k)*30 億、量比輪流 0.1～8（8 倍、0.1 倍的要停在圖的上下邊）
const VR = [1.5, 0.5, 2.5, 1, 8, 0.1, 0.8, 1.2, 3, 0.7, 2, 0.4, 1.1, 0.9];
const lvOf = (d, c, pct, val, vr) => [d, r2(c * (1 + pct / 100)), c, val, r2(val / vr)];
const levels = (d, f) => { const L = {}; XQ.indices.forEach((it, k) => { if (it.code && it.members) L['xq:' + it.code] = lvOf(d, 1000 + k * 100, (k - 5) * f, (20 - k) * 30 * Math.abs(f), VR[k]); if (it.code) L['cap:' + it.code] = lvOf(d, 100 + k, (k - 4) * f, (20 - k) * 20 * Math.abs(f), VR[k] || 1); });
  ['ind:T000', 'ind:U000', 'node:T100', 'node:T200', 'node:U100', 'node:U200', EXTRA[0].key, EXTRA[1].key].forEach((key, k) => { L[key] = lvOf(d, 900 + k * 10, (k % 2 ? -1.5 : 2) * f, 300 - k * 20, 0.8 + k * 0.2); }); return L; };
const OLD = back(6)[4], LV = levels(DATE, 1), LV_OLD = levels(OLD, -0.5), DATES = back(60);
const BARS = (base, eq) => back(200).reverse().map((t, i) => { const c = r2(base + 40 * Math.sin(i / 9)), o = r2(c - 3 * Math.cos(i)); return { ts: t + 'T00:00:00+08:00', open: o, high: Math.max(o, c) + 4, low: Math.min(o, c) - 4, close: c, volume: 555555 + i, ...(eq ? { value: r2(120 + 60 * Math.sin(i / 5)), members: 4 } : {}) }; });

// 卡片的點數是兩位小數（20.50、昨天 20.00 → +2.50%），K 棒是四位（20.4951、昨天 20.0049 → +2.45%）：各算各的會對不起來
const NEAR = BARS(20, true).map((b, i, a) => (i === a.length - 1 ? { ...b, open: 20.1, high: 20.6, low: 20, close: 20.4951 } : i === a.length - 2 ? { ...b, close: 20.0049 } : { ...b, open: 20, high: 20.8, low: 19.2, close: i % 2 ? 20.2 : 19.8 }));
let html = '', base = '', log = [], mode = 'new';
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost'), J = (x, c) => { res.writeHead(c || 200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); }, p = u.pathname;
  log.push(p + u.search);
  if (p === '/' || p === '/pick'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); return res.end(html); }
  if (p === '/ic-chain.json') return J(CHAIN);
  if (p === '/xq-ic.json') return J(XQ);
  if (p === '/api/ic-index'){
    const d = u.searchParams.get('date');
    if (mode === 'old'){ const o = {}; Object.keys(LV).forEach((k) => { if (/^(ind|node)/.test(k)) o[k] = LV[k].slice(0, 4); }); return J({ status: 'ok', date: DATE, building: false, levels: o }); }   // 後端還沒更新：4 欄、沒有概念股、沒有日期
    if (d) return J(d === OLD ? { status: 'ok', date: d, levels: LV_OLD, extra: EXTRA, dates: DATES } : { status: 'empty', date: d, levels: {} });
    return J({ status: 'ok', date: DATE, building: false, fields: ['date', 'close', 'prevClose', 'value', 'value20'], levels: mode === 'near' ? Object.assign({}, LV, { 'ind:U000': [DATE, 20.5, 20, 100, 90] }) : LV, extra: EXTRA, dates: DATES });
  }
  if (p === '/api/ic-index-bars' && mode === 'near') return J({ status: 'ok', key: u.searchParams.get('key'), bars: NEAR, members: [] });
  if (p === '/api/ic-index-bars'){ const k = u.searchParams.get('key'); const x0 = XQ.indices.find((x) => 'xq:' + x.code === k || 'cap:' + x.code === k) || {}; return mode === 'old' && /^(xq|grp):/.test(k) ? J({ status: 'error' }, 422) : J({ status: 'ok', key: k, bars: BARS(1300, true), members: ((/^cap:/.test(k) && x0.own) || x0.members || []).map((m) => [m.code, 50000]) }); }
  if (p === '/api/ic-quotes'){ const o = {}; (u.searchParams.get('codes') || '').split(',').forEach((c) => { if (Q[c]) o[c] = Q[c]; }); return J({ status: 'ok', quotes: o, quoteDate: mode === 'live' ? '2026-12-28' : DATE, quoteTime: mode === 'live' ? '10:31:05' : '13:30:00' }); }
  if (p === '/api/turnover-watch') return J({ date: DATE, rows: (u.searchParams.get('codes') || '').split(',').filter((c) => Q[c]).map((c) => ({ code: c, name: NAMES[c], sharesLots: 50000, price: Q[c].price, chg: Q[c].changePercent, volume: Q[c].volume })) });
  if (p.startsWith('/api/bars1d/')) return J({ status: 'ok', bars: BARS(100, false) });
  if (p.startsWith('/api/')) return J({});
  res.writeHead(404); res.end('');
});
const PER_STOCK = /^\/api\/(?!groups|stock-flags|daytrade|ic-|main-force-ranking|patterns|ma-rank|client|turnover-watch)[a-z0-9-]*[\/?].*(ICX_|xq|ind%3A)/i;
async function open(br, w, h, opt){
  const o = opt || {}, cx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }), page = await cx.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 400)));
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  if (o.init) await cx.addInitScript(o.init);
  await page.clock.install({ time: new Date(o.now || NOW) });
  log = [];
  await page.goto(base + '/pick', { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  await page.waitForFunction(() => { try { return SPK.on && !!document.querySelector('[data-sdx-on]'); } catch (_){ return false; } });
  await page.waitForTimeout(400);
  return { cx, page, errors, E: (f, a) => page.evaluate(f, a), click: async (s) => { await page.click(s); await page.waitForTimeout(150); } };
}
const ready = (K) => K.page.waitForFunction(() => SDX.bub.length > 0 && icp.qAt !== 0 && document.querySelector('#sdxList tr[data-sdx-key]'), null, { timeout: 10000 });
const frame = async (K, want) => {   // 左邊那張圖開好了 → 圖裡面的狀態
  await K.page.waitForFunction((c) => { const f = document.getElementById('spkFrame'); return f && f._spkReady && f._spkCode === c; }, want, { timeout: 12000 });
  const f = K.page.frames().find((x) => /embed=chart/.test(x.url()));
  await f.waitForFunction((c) => currentChart.code === c && currentChart.isRealBars && currentChart.bars.length > 20 && !!currentChart.geom, want, { timeout: 12000 }).catch(async (e) => { console.log('圖裡面沒畫好：', want, await f.evaluate(() => [currentChart.code, currentChart.isRealBars, (currentChart.bars || []).length, !!currentChart.geom, (document.body.innerText || '').slice(0, 300)]), K.errors, log.slice(-8)); throw e; });
  await K.page.waitForTimeout(400);
  return f;
};
const names = (K) => K.E(() => [...document.querySelectorAll('#sdxList tr[data-sdx-key]')].map((x) => x.querySelector('.nm b').textContent));
const shot = async (K, n) => { if (process.env.SHOT) await K.page.screenshot({ path: process.env.SHOT + '/' + n + '.png' }); };

(async () => {
  html = await renderHome();
  await new Promise((r) => server.listen(0, r));
  base = 'http://localhost:' + server.address().port;
  const br = await chromium.launch();

  // ── 1. 開、關 ──
  let K = await open(br, 1536, 864);
  const a0 = await K.E(() => ({ n: [...document.querySelectorAll('#spkSide button')].map((x) => x.innerText.trim()), on: SDX.on, vis: getComputedStyle(document.getElementById('sdxPane')).display, cond: document.getElementById('spkConds').getBoundingClientRect().width }));
  check('上面多一顆「大盤產業」，排在多方、空方右邊；一開頁還是條件和名單', a0.n.join() === '多方,空方,大盤產業,📊 排行圖表' && !a0.on && a0.vis === 'none' && a0.cond > 200, a0);
  check('沒打開之前不讀分類、指數、族群報價', !log.some((x) => /ic-chain|\/api\/ic-/.test(x)), log.filter((x) => /ic-/.test(x)));
  await K.click('[data-sdx-on]'); await ready(K);
  await K.page.waitForFunction(() => icp.qAt && Object.keys(icp.q).length > 20 && SDX.rows[0].up !== null);
  await K.page.waitForTimeout(300);
  const a1 = await K.E(() => ({ cond: document.getElementById('spkConds').getBoundingClientRect().width, pane: document.getElementById('sdxPane').getBoundingClientRect().width, on: document.querySelector('#spkSide button.on').textContent, tab: document.querySelector('#sdxTabs .on').textContent, tabs: [...document.querySelectorAll('#sdxTabs button')].map((x) => x.textContent).join(), keep: localStorage.getItem('spkInd'), st: document.getElementById('sdxSt').textContent, hint: document.getElementById('spkHint') ? document.getElementById('spkHint').textContent : '' }));
  check('按下去：右邊換成泡泡圖和表，內定「細產業指標」，四個分頁都在', a1.cond === 0 && a1.pane > 400 && a1.on === '大盤產業' && a1.tab === '細產業指標' && a1.tabs === '產業,細產業指標,產業鏈,概念股', a1);
  check('記住打開的狀態（記的名稱不是 chart 開頭，不會跟 K 線圖的設定混在一起）', /"on":true/.test(a1.keep || ''), a1.keep);
  check('寫清楚是哪一天的收盤', /收盤 12\/24/.test(a1.st), a1.st);

  // ── 1b. 細產業指標的兩種算法：內定市值加權（自己整理的成分股），可以切成 XQ 等權 ──
  const alg = () => K.E(() => ({ b: [...document.querySelectorAll('#sdxAlg button')].map((x) => x.textContent + (x.classList.contains('on') ? '*' : '')).join(), n: SDX.rows.length, lv: [...new Set(SDX.rows.map((r) => r.g.lv))].join(), key: SDX.key, show: SDX.show, eq: JSON.parse(localStorage.getItem('spkInd')).eq, sub: Object.fromEntries([...document.querySelectorAll('#sdxList tr[data-sdx-key]')].map((x) => [x.querySelector('.nm b').textContent, x.querySelector('.nm small') ? x.querySelector('.nm small').textContent : ''])), r0: [...document.querySelector('#sdxList tr[data-sdx-key="' + (SDX.eq ? 'xq' : 'cap') + ':I900010"]').children].map((x) => x.textContent), head: document.getElementById('spkStock').innerText, mem: [...document.querySelectorAll('#sdxMemL tr.spk-r')].map((x) => x.dataset.sdxStk).sort().join() }));
  const al0 = await alg();
  check('一打開是「市值加權」：15 個，沒整理過的標「XQ 名單」，幾檔寫在最右邊「成分股」', al0.b === '市值加權*,XQ 等權' && al0.n === 15 && al0.lv === 'cap' && al0.sub['網通設備'] === '' && al0.sub['銅箔基板'] === 'XQ 名單' && al0.sub['只有自己的'] === '' && /等 2 檔$/.test(al0.r0[13]), al0);
  check('數字用後端市值加權那一份的（100 點起算）', al0.r0[2] === '96.00' && al0.r0[4] === '-4.00%' && al0.r0[6] === '400', al0.r0);
  await K.click('#sdxList tr[data-sdx-key="cap:I900010"]'); await frame(K, 'ICX_cap_I900010'); const al1 = await alg();
  check('點一列：左邊開市值加權的指數圖，成員表是自己整理的那兩檔', /族群指數・市值加權/.test(al1.head) && al1.mem === '9101,9102', al1);
  await K.click('[data-sdx-eq="1"]'); await frame(K, 'ICX_xq_I900010'); const al2 = await alg();
  check('切到「XQ 等權」：表格、成員表、左邊的圖一起換，記住；XQ 沒有的那一組不列', al2.b === '市值加權,XQ 等權*' && al2.n === 14 && al2.lv === 'xq' && al2.key === 'xq:I900010' && al2.eq === true && al2.r0[2] === '950.00' && al2.mem === '9101,9102,9103,9104' && /族群指數・XQ 等權/.test(al2.head) && al2.sub['只有自己的'] === undefined, al2);
  await K.click('[data-sdx-eq="0"]'); await frame(K, 'ICX_cap_I900010'); await K.click('#sdxList tr[data-sdx-key="cap:I900099"]'); await frame(K, 'ICX_cap_I900099'); await K.click('[data-sdx-eq="1"]'); await K.page.waitForTimeout(500);
  check('選著的那一組在另一種算法裡沒有：放掉、左邊換回股票，不會壞', await K.E(() => !SDX.key && !SDX.show && document.getElementById('sdxMem').hidden && !/族群指數/.test(document.getElementById('spkStock').innerText)) && !K.errors.length, [await K.E(() => [SDX.key, SDX.show]), K.errors]);
  await K.click('[data-sdx-tab="ind"]'); const al3 = await K.E(() => document.getElementById('sdxAlg').innerHTML); await K.click('[data-sdx-tab="xq"]');
  check('別的分頁沒有這個切換', al3 === '');
  check('首頁「🏭 細產業」和選股頁「XQ 細產業」不會多出市值加權那一份', await K.E(() => { const q = xqbIcMatcher('網通設備'), C = icp.chain.groups; return C.filter((g) => g.lv === 'cap').length === 15 && C.filter((g) => g.lv === 'xq').length === 14 && spiParse(icp.xqData).length === 14 && C.filter((g) => g.lv !== 'cap' && q(g)).length === 1; }));

  // ── 2. 表格 ──
  const n0 = await names(K), row = await K.E(() => [...document.querySelectorAll('#sdxList tr[data-sdx-key]')].slice(0, 1).map((tr) => [...tr.children].map((x) => x.textContent)));
  check('照成交值大到小排，十四個欄位', n0.length === 14 && n0[0] === '網通設備' && n0[1] === '銅箔基板' && row[0].length === 14, [n0, row]);
  check('第一列的數字：代碼、指數、漲跌、漲幅、量比、成交值、漲跌家數；後端還沒給 4 樓梯就寫 —', row[0][0] === 'I900010' && row[0][2] === '950.00' && row[0][3] === '-50.00' && row[0][4] === '-5.00%' && row[0][5] === '1.50' && row[0][6] === '600' && row[0][7] === '—' && /^\d+／\d+$/.test(row[0][10]) && row[0][11] === '—', row[0]);
  check('XQ 細產業的點數用後端那份的（不是舊日期的點數乘今天漲跌）', await K.E(() => { const v = icpLevel('xq:I900010', -5); return v && v.v === 950 && v.pts === -50; }), await K.E(() => icpLevel('xq:I900010', -5)));
  await K.click('[data-sdx-sort="pct"]'); const n1 = await names(K); await K.click('[data-sdx-sort="pct"]'); const n2 = await names(K); await K.click('[data-sdx-sort="vr"]'); const v1 = await names(K); await K.click('[data-sdx-sort="vr"]'); const v2 = await names(K);
  check('點「漲幅%」：漲最多的在上面；再點一下反過來', n1[0] === '面板' && n2[0] === '網通設備', [n1, n2]);
  check('點「量比」也一樣；沒有量比的兩種排法都在最後', v1[0] === '散熱模組' && v2[0] === '連接器' && v1[13] === '沒代碼' && v2[13] === '沒代碼', [v1, v2]);
  await K.click('[data-sdx-sort="name"]'); const n3 = await names(K); await K.click('[data-sdx-sort="val"]'); const n4 = await names(K);
  check('點「名稱」照字排，點「成交值」回到大到小', n3.join() === [...n3].sort((x, y) => x.localeCompare(y, 'zh-Hant')).join() && n4.join() === n0.join(), [n3, n4]);

  // ── 3. 泡泡圖 ──
  const look = (K) => K.E(() => { const x = document.querySelector('.sdx-c1'), s = document.getElementById('sdxSc'); s.scrollTop += x.getBoundingClientRect().top - s.getBoundingClientRect().top; });   // 右邊整欄會捲：先捲到泡泡圖
  await look(K); await K.page.waitForTimeout(100);
  const b0 = await K.E(() => { const c = document.getElementById('sdxCanvas'), r = c.getBoundingClientRect(), o = {}; SDX.bub.forEach((b) => { o[b.r.nm] = [Math.round(b.x), Math.round(b.y), b.q]; }); return { o, n: SDX.bub.length, w: r.width, h: r.height, cw: c.width, lab: SDX.lab.map((z) => [z.x0, z.x1, z.y0, z.y1]) }; }), B = b0.o;
  check('有量比的族群都畫成泡泡，大的先畫', b0.n === 13 && B['網通設備'][2] > B['面板'][2] * 1.3, b0);
  check('面積＝成交值（半徑是開根號）', Math.abs(B['網通設備'][2] / B['重電'][2] - Math.sqrt(600 / 360)) < 0.03, [B['網通設備'], B['重電']]);
  check('越右漲越多、越上面量比越大；1 倍和 2 倍、0.5 倍的間隔一樣', B['面板'][0] > B['網通設備'][0] && B['印刷電路板'][1] < B['IC設計'][1] && Math.abs((B['IC設計'][1] - B['光通訊'][1]) - (B['銅箔基板'][1] - B['IC設計'][1])) <= 2, B);
  check('量比太大、太小的停在 4 倍、1/4 倍，整顆泡泡都在圖裡', B['散熱模組'][1] - B['散熱模組'][2] >= 8 && B['連接器'][1] + B['連接器'][2] <= b0.h - 24 && B['散熱模組'][1] < B['重電'][1], [B['散熱模組'], B['連接器'], b0.h]);
  check('名字最多 10 個，互相沒有疊到', b0.lab.length <= 10 && b0.lab.length >= 8 && b0.lab.every((p, i) => b0.lab.every((q, j) => i >= j || p[0] >= q[1] || p[1] <= q[0] || p[2] >= q[3] || p[3] <= q[2])), b0.lab);
  const at = async (nm) => { await look(K); const p = await K.E((n) => { const r = document.getElementById('sdxCanvas').getBoundingClientRect(), b = SDX.bub.find((x) => x.r.nm === n); return [r.left + b.x, r.top + b.y]; }, nm); return p; };
  let p = await at('光通訊'); await K.page.mouse.move(p[0], p[1]); await K.page.waitForTimeout(120);
  const tip = await K.E(() => { const t = document.getElementById('sdxTip'), r = t.getBoundingClientRect(), c = document.getElementById('sdxCv').getBoundingClientRect(); return [t.hidden, t.innerText, r.left >= c.left && r.right <= c.right && r.top >= c.top && r.bottom <= c.bottom]; });
  check('滑鼠停在泡泡上寫名稱、漲跌、量比、成交值，不會超出框', !tip[0] && /光通訊/.test(tip[1]) && /\+5\.00%/.test(tip[1]) && /量比 2\.00・成交 300 億/.test(tip[1]) && tip[2], tip);
  await shot(K, 'ind-1');

  // ── 4. 點泡泡 → 指數 K 線圖 ──
  log = []; p = await at('面板'); await K.page.mouse.click(p[0], p[1]);
  let f = await frame(K, 'ICX_xq_I900022');
  const c1 = await K.E(() => { const tr = document.querySelector('#sdxList tr.spk-r.on'), l = document.getElementById('sdxList').getBoundingClientRect(), r = tr.getBoundingClientRect(); return { nm: tr.querySelector('.nm b').textContent, see: r.top >= l.top && r.bottom <= l.bottom + 1, head: document.getElementById('spkStock').innerText, pill: document.getElementById('sdxPill').textContent, pillOn: !document.getElementById('sdxPill').hidden, star: [...document.querySelectorAll('.spk-find [data-spk-wl], #spkWlBtn')].some((x) => x.offsetWidth > 0), mem: document.querySelectorAll('#sdxMemL tr[data-sdx-stk]').length }; });
  check('點泡泡：表格那一列標起來、表格裡捲到看得見，左邊開那個族群的指數', c1.nm === '面板' && c1.see && /面板/.test(c1.head) && /族群指數/.test(c1.head) && c1.pillOn && c1.pill === '面板 K 線圖', c1);
  const c2 = await f.evaluate(() => ({ n: currentChart.bars.length, last: currentChart.bars[currentChart.bars.length - 1], nm: currentChart.name, tf: currentChart.tfSel || currentChart.tf, sub: subpName('tower'), txt: icxVolTxt(1234.4) + '|' + icxVolTxt(12.34) }));
  check('K 線是後端那份指數，量是成交值（億）不是張數', c2.n === 200 && c2.last.volume < 500 && c2.nm === '面板 指數' && c2.sub === '成交金額（億）' && c2.txt === '1,234|12.3', c2);
  check('指數的圖不去問個股才有的資料', log.some((x) => /ic-index-bars\?key=xq%3AI900022/.test(x)) && !log.some((x) => PER_STOCK.test(x)) && !log.some((x) => /bars1d|force-backfill/.test(x)), log);
  const c3 = await f.evaluate(async () => { const o = {}; for (const t of ['week', 'month', 'daily']){ await switchTimeframe(t); await new Promise((r) => setTimeout(r, 250)); o[t] = [currentChart.bars.length, Math.round(currentChart.bars[currentChart.bars.length - 1].volume), Math.max(...currentChart.bars.map((b) => b.volume)) < 6000]; } return o; });
  check('週線、月線、日線都能切，量是成交值加起來', c3.week[0] > 30 && c3.week[0] < 50 && c3.month[0] >= 9 && c3.month[0] < 12 && c3.daily[0] === 200 && c3.week[2] && c3.month[2], c3);
  const c4 = await f.evaluate(async () => { const key = subpSpkKey(), old = SUBP_ST[key]; for (const k of SUBP_ORDER){ SUBP_ST[key] = ['tower', k]; subpNow = null; redrawAll(); await new Promise((r) => setTimeout(r, 10)); } SUBP_ST[key] = old; subpNow = null; redrawAll(); return SUBP_ORDER.length; });
  await K.page.waitForTimeout(200);
  check('每一種副圖（主力、外資、大戶…）掛在指數上都不會壞', c4 > 25 && !K.errors.length, [c4, K.errors]);
  check('不是股票：沒有「加入自選股」那顆', !c1.star, c1);

  // ── 5. 成分股、按鈕、上下鍵 ──
  check('下面換成那一族的成員表', c1.mem === 4, c1.mem);
  const m1 = await K.E(() => [...document.querySelectorAll('#sdxMemL tr[data-sdx-stk]')].map((x) => x.dataset.sdxStk));
  await K.click('#sdxMemL tr[data-sdx-stk]:nth-child(1)'); f = await frame(K, m1[0]);
  const m2 = await K.E(() => ({ head: document.getElementById('spkStock').innerText, on: document.querySelectorAll('#sdxMemL tr.on').length, sel: document.querySelector('#sdxList tr.spk-r.on .nm b').textContent }));
  check('4 檔都在，點一檔就開那一檔的 K 線圖，族群還是選著', m1.length === 4 && m2.head.indexOf(m1[0]) >= 0 && m2.on === 1 && m2.sel === '面板', [m1, m2]);
  const mo = await K.E(() => {   // 補充成分股：名單、漲跌家數算進去，漲跌平均和成交值不算；XQ 後來也有的不重複
    const old = icp.xqData, x = JSON.parse(JSON.stringify(old)), it = x.indices.find((v) => v.name === '面板指標'), key = 'xq:' + xqIcId(it), find = () => icp.chain.groups.find((g) => g.key === key), a = icpStats(find());
    it.more = [{ code: '9121', name: '補的' }, { code: it.members[0].code, name: '重複' }]; icpAttachXq(x);
    const g = find(), b = icpStats(g), s = spiParse(x).find((v) => v.full === '面板指標'), px = new Map(g.codes.map((c) => [c, icp.q[c].chg])), st = spkIcStat(s, px, new Set(['9121'])); sdxRender();
    const o = { n: [a.total, b.total, s.codes.length], chg: [a.chg, b.chg, st.pct], val: [a.val, b.val], ud: [a.up + a.dn, b.up + b.dn, st.up + st.dn], ok: st.ok, tag: [...document.querySelectorAll('#sdxMemL .xq-more')].map((e) => e.closest('tr').dataset.sdxStk).join(), rows: document.querySelectorAll('#sdxMemL tr[data-sdx-stk]').length, head: document.getElementById('sdxMemH').innerText, home: (icpMembersHtml(g, 0, null).match(/xq-more/g) || []).length };
    icpAttachXq(old); sdxRender(); o.back = document.querySelectorAll('#sdxMemL .xq-more').length; return o; });
  check('補充成分股：列在成員表、標「補」、漲跌家數也算；漲跌平均和成交值還是只算 XQ 那幾檔', mo.n.join() === '4,5,5' && Math.abs(mo.chg[0] - mo.chg[1]) < 1e-9 && Math.abs(mo.chg[0] - mo.chg[2]) < 1e-9 && mo.val[0] === mo.val[1] && mo.ud.join() === '4,5,5' && mo.ok === 1 && mo.tag === '9121' && mo.rows === 5 && /5 檔（補 1 檔）/.test(mo.head) && mo.home === 1 && mo.back === 0, mo);
  check('換回股票：副圖的量變回張數那一種', await f.evaluate(() => !icxVolOn() && subpName('tower') !== '成交金額（億）' && currentChart.bars[currentChart.bars.length - 1].volume > 1000));
  await K.click('#sdxPill'); await frame(K, 'ICX_xq_I900022');
  check('右上角「面板 K 線圖」按下去回到指數', /族群指數/.test(await K.E(() => document.getElementById('spkStock').innerText)));
  await K.E(() => document.activeElement && document.activeElement.blur()); await K.page.keyboard.press('ArrowUp'); await frame(K, 'ICX_xq_I900021');
  check('鍵盤 ↑ 換上一個族群', await K.E(() => SDX.nm) === '被動元件', await K.E(() => SDX.nm));

  // ── 6. 搜尋 ──
  await K.page.fill('#sdxQ', '銅箔'); await K.page.waitForTimeout(250); const s1 = await names(K);
  await K.page.fill('#sdxQ', '9104'); await K.page.waitForTimeout(250); const s2 = await names(K), s2t = await K.E(() => document.querySelector('#sdxList .nm small').textContent);
  await K.page.fill('#sdxQ', NAMES['9110']); await K.page.waitForTimeout(250); const s3 = await names(K);
  await K.page.fill('#sdxQ', '沒有這個'); await K.page.waitForTimeout(250); const s4 = await K.E(() => document.getElementById('sdxList').innerText);
  check('搜尋：打族群名稱、股票代號、股票名稱都找得到，找不到會說', s1.join() === '銅箔基板' && s2.join() === '網通設備,銅箔基板' && /9104/.test(s2t) && s3.length === 2 && /找不到/.test(s4), [s1, s2, s2t, s3, s4]);
  p = await at('重電'); await K.page.mouse.click(p[0], p[1]); await K.page.waitForTimeout(200);
  check('搜尋把它濾掉了，點泡泡還是選得到（搜尋清掉）', await K.E(() => document.getElementById('sdxQ').value === '' && document.querySelector('#sdxList tr.spk-r.on .nm b').textContent === '重電'));

  // ── 7. 其他分頁 ──
  await K.click('[data-sdx-tab="ind"]'); const t1 = await names(K); await K.click('[data-sdx-tab="node"]'); const t2 = [await names(K), await K.E(() => document.querySelector('#sdxList .nm small').textContent)]; await K.click('[data-sdx-tab="grp"]'); const t3 = await names(K);
  check('產業、產業鏈、概念股三個分頁各列各的', t1.join() === '測試半導體,測試通信' && t2[0].length === 4 && t2[1] === '測試半導體' && t3.join() === '概念甲,概念乙', [t1, t2, t3]);
  await K.click('#sdxList tr[data-sdx-key]:nth-child(1)'); f = await frame(K, 'ICX_grp_AB12CD01');
  check('概念股也開得了指數 K 線圖', await f.evaluate(() => currentChart.bars.length) === 200);
  await K.click('[data-sdx-tab="ind"]'); await K.click('#sdxList tr[data-sdx-key]:nth-child(2)'); await frame(K, 'ICX_ind_U000');
  await K.click('[data-sdx-tab="node"]'); await K.click('#sdxList tr[data-sdx-key]:nth-child(1)'); await frame(K, 'ICX_node_T100');
  check('產業、產業鏈的也開得了', true);

  // ── 8. 日期 ──
  await K.click('[data-sdx-tab="xq"]'); log = [];
  const d0 = await K.E(() => [...document.querySelectorAll('#sdxDay option')].map((x) => x.textContent));
  await K.page.selectOption('#sdxDay', OLD); await K.page.waitForFunction((d) => SDX.days[d] && SDX.days[d].d && SDX.bub.length > 0, OLD); await K.page.waitForTimeout(250);
  const d1 = await K.E(() => ({ st: document.getElementById('sdxSt').textContent, row: [...document.querySelectorAll('#sdxList tr[data-sdx-key]')].map((x) => [...x.children].map((y) => y.textContent))[0], n: SDX.bub.length }));
  check('日期可以選「最新」和前面 59 天', d0[0] === '最新' && d0.length === 60 && d0.includes(OLD.split('-').join('/')), d0.slice(0, 4));
  check('選前幾天：泡泡和表格都換成那一天的，漲跌家數寫 —', log.some((x) => x === '/api/ic-index?date=' + OLD) && /收盤 /.test(d1.st) && d1.row[4] === '+2.50%' && d1.row[10] === '—' && d1.n === 13, d1);
  await K.page.selectOption('#sdxDay', DATES[8]); await K.page.waitForTimeout(500);
  check('那一天沒有資料：說讀不到，不會壞', await K.E(() => /讀不到/.test(document.getElementById('sdxList').innerText) && /讀不到/.test(document.getElementById('sdxWait').innerText)));
  await K.page.selectOption('#sdxDay', ''); await K.page.waitForTimeout(250);
  check('回到「最新」', (await names(K))[0] === '網通設備' && await K.E(() => SDX.bub.length) === 13);

  // ── 9. 回到多方、空方 ──
  await K.click('[data-spk-side="b"]'); await K.page.waitForTimeout(200);
  const e1 = await K.E(() => ({ on: SDX.on, side: SPK.side, cond: document.getElementById('spkConds').getBoundingClientRect().width, pane: getComputedStyle(document.getElementById('sdxPane')).display, code: sdxCode(), head: document.getElementById('spkStock').innerText }));
  check('按「多方」回到條件和名單，左邊換回股票', !e1.on && e1.side === 'b' && e1.cond > 200 && e1.pane === 'none' && !e1.code && !/族群指數/.test(e1.head), e1);
  await K.click('[data-sdx-on]'); await K.click('[data-spk-side="s"]');
  check('回到股票再打開：算法照上次的', await K.E(() => SDX.eq === true));
  check('按「空方」也回得去', await K.E(() => !SDX.on && SPK.side === 's'));
  check('整段沒有程式錯誤', !K.errors.length, K.errors);
  await K.cx.close();

  // ── 10. 重新整理還在、1366 和 1920 都放得下 ──
  for (const [w, h, eq] of [[1366, 768, ''], [1920, 1000, 'eq:true,']]){   // 1366＝還沒有兩種算法的時候記的：換成內定的市值加權，選著的族群留著
    K = await open(br, w, h, { init: "try{localStorage.setItem('spkInd', JSON.stringify({on:true,tab:'xq'," + eq + "key:'xq:I900013',nm:'IC設計',show:'ICX_xq_I900013',k:'val',asc:false}))}catch(_){}" });
    await ready(K); await frame(K, eq ? 'ICX_xq_I900013' : 'ICX_cap_I900013');
    const g = await K.E(() => { const l = document.getElementById('sdxList'), pr = document.querySelector('.spk-rcol').getBoundingClientRect(), cv = document.getElementById('sdxCv').getBoundingClientRect(), bad = [...document.querySelectorAll('#sdxPane button, #sdxMem th, #sdxPane input, #sdxPane select')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.left < pr.left - 1 || r.right > pr.right + 1); }).length; return { doc: document.documentElement.scrollWidth - innerWidth, body: document.documentElement.scrollHeight - innerHeight, list: l.scrollWidth - l.clientWidth, bad, cvh: cv.height, lh: l.clientHeight, sel: document.querySelector('#sdxList tr.spk-r.on .nm b').textContent, in: SDX.bub.every((b) => b.x > 0 && b.x < cv.width && b.y > 0 && b.y < cv.height) }; });
    check(w + ' 寬：記得上次開著的族群，沒有東西超出去，泡泡圖和表格都有地方', g.doc <= 0 && g.body <= 0 && !g.bad && g.cvh > 180 && g.lh > 150 && g.sel === 'IC設計' && g.in && !K.errors.length, [g, K.errors]);
    await shot(K, 'ind-' + w);
    if (w === 1366){ await K.page.setViewportSize({ width: 1700, height: 900 }); await K.page.waitForTimeout(400); check('視窗拉大，泡泡圖跟著變大', await K.E((o) => document.getElementById('sdxCanvas').getBoundingClientRect().height > o && document.getElementById('sdxCanvas').width === document.getElementById('sdxCv').clientWidth, g.cvh)); }
    await K.cx.close();
  }

  // ── 11. 盤中 ──
  mode = 'live'; K = await open(br, 1536, 864, { now: '2026-12-28T10:31:20+08:00' }); await K.click('[data-sdx-on]'); await ready(K); await K.page.waitForFunction(() => SDX.live);
  const l0 = await K.E(() => { const r = SDX.rows.find((x) => x.nm === '網通設備'), q = icp.q, a = q['9101'], b = q['9102'], w = (x) => x.price / (1 + x.chg / 100), chg = (w(a) * a.chg + w(b) * b.chg) / (w(a) + w(b)); return [r.g.lv, Math.abs(r.pct - chg) < 1e-6, Math.abs(r.v - 96 * (1 + chg / 100)) < 1e-6, Math.abs(r.val - (a.value + b.value)) < 1e-9]; });
  check('盤中（市值加權）：漲跌＝成分股照昨天市值加權，點數接在昨天收盤上', l0.join() === 'cap,true,true,true', l0);
  await K.click('[data-sdx-eq="1"]'); await K.page.waitForTimeout(300);
  const l1 = await K.E(() => { const r = SDX.rows.find((x) => x.nm === '網通設備'), st = icpStats(r.g); return { st: document.getElementById('sdxSt').textContent, note: document.getElementById('sdxNote').textContent, ok: Math.abs(r.v - 950 * (1 + st.chg / 100)) < 0.01 && r.val === st.val && Math.abs(r.vr - st.val / 400) < 1e-9 }; });
  check('盤中：用成分股即時報價接上去，寫明是盤中累計', /盤中/.test(l1.st) && /盤中累計/.test(l1.st) && /偏低/.test(l1.note) && l1.ok, l1);
  await K.click('#sdxList tr[data-sdx-key="xq:I900010"]'); f = await frame(K, 'ICX_xq_I900010');
  const l2 = await f.evaluate(() => { const b = currentChart.bars; return [b.length, b[b.length - 1].volume]; }), l3 = await K.E(() => SDX.rows.find((x) => x.key === SDX.key).val);
  check('盤中的指數 K 線多一根今天的，量＝今天累計成交值', l2[0] === 201 && Math.abs(l2[1] - l3) < 0.5 && !K.errors.length, [l2, l3, K.errors]);
  await K.cx.close();

  // ── 12. 後端還沒更新的時候 ──
  mode = 'old'; K = await open(br, 1536, 864); await K.click('[data-sdx-on]'); await K.page.waitForFunction(() => document.querySelector('#sdxAlg button')); await K.click('[data-sdx-eq="1"]'); await K.page.waitForFunction(() => icp.lv && document.querySelector('#sdxList tr[data-sdx-key]')); await K.page.waitForFunction(() => SDX.rows[0].val !== null); await K.page.waitForTimeout(300);
  const o1 = await K.E(() => ({ wait: document.getElementById('sdxWait').innerText, vr: [...document.querySelectorAll('#sdxList tr[data-sdx-key]')].map((x) => x.children[5].textContent).join(''), days: document.querySelectorAll('#sdxDay option').length }));
  check('沒有量比：泡泡圖寫「量比資料準備中」，表格照樣列、量比寫 —', /量比資料準備中/.test(o1.wait) && /^—+$/.test(o1.vr) && o1.days === 1, o1);
  await K.click('#sdxList tr[data-sdx-key]:nth-child(1)'); f = await frame(K, await K.E(() => SDX.show));
  check('XQ 的指數後端還沒有：照舊用成分股日K接出來，一樣開得了', await f.evaluate(() => currentChart.bars.length) > 20 && log.some((x) => /bars1d\/91/.test(x)));
  await K.click('[data-sdx-tab="grp"]'); const o2 = await K.E(() => document.getElementById('sdxList').innerText);
  check('概念股還沒有：寫「量比資料準備中」，沒有程式錯誤', /量比資料準備中/.test(o2) && !K.errors.length, [o2, K.errors]);
  await K.cx.close();

  // ── 13. 圖上面那一行的漲跌幅，跟卡片同一份（2027-01-02 例行檢查） ──
  mode = 'near';
  for (const w of [1920, 1440]){
    K = await open(br, w, 900); await K.click('[data-sdx-on]'); await ready(K); await K.click('[data-sdx-tab="ind"]'); await K.click('#sdxList tr[data-sdx-key="ind:U000"]'); f = await frame(K, 'ICX_ind_U000');
    const rd = async (back) => f.evaluate((back) => { const b = currentChart.bars; updateChartInfoBar(b, b.length - 1 - back); const t = document.querySelector('#regStrip .rt-p'); return ((t ? t.textContent : document.getElementById('chartInfoBar').textContent).match(/[+-]?\d+\.\d\d%/) || [''])[0]; }, back), card = () => K.E(() => (document.querySelector('#spkStock .pc').textContent.match(/（(.*)）/) || [])[1]);
    const n1 = [await card(), await rd(0), await rd(1), await rd(2)];
    check(w + ' 寬：看最新那一根，圖上面的漲跌幅跟卡片一樣；滑到別根照那一根的 K 棒算', n1.join() === ['+2.50%', '+2.50%', ...[1, 2].map((k) => { const i = NEAR.length - 1 - k, v = (NEAR[i].close / NEAR[i - 1].close - 1) * 100; return (v > 0 ? '+' : '') + v.toFixed(2) + '%'; })].join(), n1);
    const n2 = await K.E(async () => { const L = icp.lv, fr = document.getElementById('spkFrame').contentWindow, g = () => ((x) => (x.match(/[+-]?\d+\.\d\d%/) || [''])[0])((fr.document.querySelector('#regStrip .rt-p') || fr.document.getElementById('chartInfoBar')).textContent), o = []; icp.lv = null; sdxHeadPut(); fr.icxChgPut && fr.icxChgPut(); o.push(g()); icp.lv = L; sdxHeadPut(); o.push(g()); icp.lv = { levels: { 'ind:U000': ['2026-12-23', 20.5, 20, 100, 90] } }; sdxHeadPut(); fr.icxChgPut && fr.icxChgPut(); o.push(g()); icp.lv = L; sdxHeadPut(); return o; });
    check(w + ' 寬：卡片比圖晚讀到，讀到以後那一行會跟著改；卡片是別天的就照 K 棒算', n2.join() === '+2.45%,+2.50%,+2.45%' && !K.errors.length, [n2, K.errors]);
    await K.cx.close();
  }

  await br.close(); server.close();
  const bad = results.filter((x) => !x).length;
  console.log('\n共 ' + results.length + ' 項，' + (bad ? bad + ' 項沒過' : '全部通過'));
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
