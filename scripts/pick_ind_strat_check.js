// 選股頁「大盤產業」族群表的 總量、策略多、策略空、成分股 四欄，成員表「策略」，泡泡圖「成交值前 15、量比前 15、量比＋成交值」，產業鏈每一段的指數圖 本機檢查（2026-12-31）。
// 不連線上：本機小伺服器開 /pick，全部是假資料（代號 91xx、92xx 是編的）。
// 答案都在這支自己算：策略數＝編好的每個條件名單裡有幾份有這一檔（量不到 500 張的不算），不從頁面抄。
// 跑法：node build/assemble.js && node scripts/pick_ind_strat_check.js      （要有 Playwright＋Chromium；約半分鐘）
//   SHOT=/某個/資料夾 會另外存幾張圖
'use strict';
require('./lib/net_guard');   // 這支沒有自己擋掉的請求，一律不送到正式站
const http = require('http');
const { chromium } = require('playwright');
const { renderHome } = require('./page_syntax_check.js');

const results = [];
function check(name, ok, detail){
  results.push(!!ok);
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 1200)));
}
const DATE = '2026-12-24', NOW = '2026-12-27T20:00:00+08:00', r2 = (x) => Math.round(x * 100) / 100;
const back = (n) => { const o = [], d = new Date(DATE + 'T00:00:00Z'); while (o.length < n){ const w = d.getUTCDay(); if (w && w !== 6) o.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1); } return o; };
// ── 假的股票 120 檔（9101～9220）：天燈、位階都放中性的，符合幾個條件只看下面編的名單 ──
const S = Array.from({ length: 120 }, (_, i) => { const px = 50 + (i % 20) * 3, vol = i % 10 === 7 ? 80 + i : 700 + ((i * 137) % 97) * 100; return { i, c: String(9101 + i), n: '測試' + i, px, pct: r2(Math.sin(i * 1.7) * 4), vol, av: i % 10 === 7 ? 200 : 900 }; });
const by = {}; S.forEach((s) => { by[s.c] = s; });
const val = (s) => s.px * s.vol / 1e5;
// 條件名單：每個 key 多方 _u、空方 _d 各一份（第幾檔）。最後兩個是不分多空的（母子線、沒有空方名稱），不算
const KEYS = ['k_gap', 'k_shadow', 'k_engulf', 'k_star', 'k_big5', 'k_top', 'k_eat', 'k_run3', 'k_ha_on', 'k_ha_turn', 'tw_on', 'tw_turn', 'k3_on', 'k3_flat', 'gate_on', 'gate_new'], FLAT = ['k_inside'];
const hitOf = (k, e, i) => ((i * 31 + KEYS.concat(FLAT).indexOf(k) * 17 + (e === 'd' ? 7 : 0)) % 11) < (e === 'u' ? 1 + (Math.floor(i / 5) % 5) * 2 : 9 - (Math.floor(i / 5) % 5) * 2);
const lists = (tf) => { const o = {}; KEYS.concat(FLAT).forEach((k) => ['u', 'd'].forEach((e) => { o[k + '_' + e] = S.filter((s) => mode !== 'zero' && (tf !== 'd' || hitOf(k, e, s.i))).map((s) => s.i); })); return o; };   // 週線、月線故意每一檔都符合：算進來就會對不上
const cnt = (s, e) => (s.vol >= 500 ? KEYS.filter((k) => hitOf(k, e, s.i)).length : 0);   // 量門檻內定 500 張
const PC = (tf) => ({ status: 'ok', v: 1, date: DATE, tf, complete: true, asOf: { price: DATE, inst: DATE, margin: DATE, lend: DATE, holder: DATE, hedge: DATE }, codes: S.map((s) => s.c), conds: lists(tf), none: {} });
const BF = ['code', 'name', 'close', 'chg', 'vol', 'av', 'vr', 'pos', 'pos1', 'slope', 'bw', 'bwx', 'edge', 'ssr', 'mur', 'src', 'brk', 'oc', 'vol1', 'chg1', 'chg5'];
const BAND = { status: 'ok', date: DATE, prevDate: '2026-12-23', live: false, session: false, asOf: null, fields: BF, rows: S.map((s) => [s.c, s.n, s.px, s.pct, s.vol, s.av, r2(s.vol / s.av), 0, 0, 0, 10, 1, 0, 0, 0, 'k', null, 0, s.vol, 0, 1]) };
const LAMP = { status: 'ok', date: DATE, count: 120, total: 120, complete: true, final: true, windows: [13, 21, 34, 55], fields: ['code', 'name', 'close', 'chg', 'v20', 'n', 'prev', 'run', 'c5', 'st', 'vol'], rows: S.map((s) => [s.c, s.n, s.px, s.pct, s.av, 0, 0, 0, [0, 0, 0, 0, 0], [3, -4, 5, -6], s.vol]) };
// ── 族群 24 個，每個 5 檔（第 0 個多放一檔沒有任何資料的 9299）；其中一個 8 檔 ──
const GN = Array.from({ length: 24 }, (_, i) => '測試族' + '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥天地'[i]), GM = GN.map((n, g) => (g === 3 ? [20, 21, 22, 23, 24, 25, 26, 27] : [0, 1, 2, 3, 4].map((k) => (g * 5 + k) % 120)).map((i) => S[i].c)); GM[0].push('9299');
const XQ = { source: '測試', updated: '2026-12-05', indices: GN.map((n, i) => ({ name: n + '指標', code: 'I9000' + (10 + i), members: GM[i].map((c) => ({ code: c, name: by[c] ? by[c].n : '沒資料' })), own: i === 1 ? undefined : GM[i].map((c) => ({ code: c, name: by[c] ? by[c].n : '沒資料' })), ref: { date: '2026-12-04', close: 5000 + i, prev: 4990 } })) };
const CHAIN = { source: '測試', updated: '2026-12-03', names: Object.fromEntries(S.map((s) => [s.c, s.n])), industries: [{ id: 'T000', name: '測試半導體', nodes: [{ id: 'T100', name: '測試設計', pos: '上游', codes: S.slice(0, 8).map((s) => s.c), subs: [{ id: '01', name: '測試類比', codes: S.slice(0, 3).map((s) => s.c) }, { id: '02', name: '測試記憶體', codes: S.slice(3, 8).map((s) => s.c) }] }, { id: 'T200', name: '測試封裝', pos: '中游', codes: S.slice(8, 14).map((s) => s.c) }, { id: 'T300', name: '測試通路', pos: '下游', codes: S.slice(14, 20).map((s) => s.c) }] }] };
// [漲跌%, 量比, 成交值(億)]：第 23 個量比最大、可是成交值不到 1 億
const GV = GN.map((n, i) => (i === 23 ? [1, 9, 0.4] : [r2(Math.sin(i) * 3), r2(0.5 + ((i * 7) % 24) / 8), r2(900 - ((i * 11) % 24) * 35)]));
const K5 = (i) => 0.5 + ((i * 5) % 24) / 12, lv = (v, i) => { const c = 1000, close = r2(c * (1 + v[0] / 100)), v20 = v[2] / v[1]; return [DATE, close, c, v[2], v20, 0, c, c, v20 * 4, v20 * 5 * K5(i)]; }, LV = {};
XQ.indices.forEach((it, i) => { LV['cap:' + it.code] = LV['xq:' + it.code] = lv(GV[i], i); }); ['ind:T000', 'node:T100', 'node:T200', 'node:T300', 'sub:T100:01', 'sub:T100:02'].forEach((k, i) => { LV[k] = lv(GV[i], i); });
const OLD = back(5)[3], BARS = back(200).reverse().map((t, i) => { const c = r2(100 + 10 * Math.sin(i / 9)), o = r2(c - Math.cos(i)); return { ts: t + 'T00:00:00+08:00', open: o, high: Math.max(o, c) + 1, low: Math.min(o, c) - 1, close: c, volume: 5000 + i, value: 100, members: 4 }; });

// 上中下游的順序是亂的（上、中、上），還有一段沒寫是哪一游的
const MIX = Object.assign({}, CHAIN, { industries: [{ id: 'T000', name: '測試半導體', nodes: [['T110', '甲段', '上游', 0], ['T120', '乙段', '中游', 5], ['T130', '丙段', '上游', 10], ['T140', '丁段', '', 15]].map(([id, name, pos, i]) => ({ id, name, pos, codes: S.slice(i, i + 5).map((s) => s.c), subs: [] })) }] });
let html = '', base = '', log = [], mode = '';   // zero＝名單全部是空的（看原本就符合幾個）、pcfail＝技術條件那一份讀不到、mix＝上中下游順序亂的分類
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost'), J = (x) => { res.writeHead(200, { 'content-type': 'application/json; charset=UTF-8' }); res.end(JSON.stringify(x)); }, p = u.pathname, day = u.searchParams.get('date') || u.searchParams.get('day'), tf = u.searchParams.get('tf') || 'd';
  log.push(p + u.search);
  if (p === '/' || p === '/pick'){ res.writeHead(200, { 'content-type': 'text/html; charset=UTF-8' }); return res.end(html); }
  if (p === '/ic-chain.json') return J(mode === 'mix' ? MIX : CHAIN);
  if (p === '/xq-ic.json') return J(XQ);
  if (p === '/api/ic-index') return J({ status: 'ok', date: day || DATE, building: false, levels: day ? Object.fromEntries(Object.entries(LV).map(([k, v]) => [k, [day].concat(v.slice(1))])) : LV, extra: [], dates: back(5) });
  if (p === '/api/ic-index-bars') return J({ status: 'ok', key: u.searchParams.get('key'), bars: BARS, members: [] });
  if (p === '/api/band-board') return J(day ? { status: 'none' } : BAND);
  if (p === '/api/lamp4') return J(day ? { status: 'none' } : LAMP);
  if (p === '/api/pick-conds' && mode === 'pcfail'){ res.writeHead(500); return res.end('x'); }
  if (p === '/api/pick-conds') return J(day || u.searchParams.get('u') ? { status: 'none' } : PC(tf));
  if (p === '/api/stock-models') return J({ status: 'ok', asOf: DATE, date: DATE, models: [], coverage: { instLast: DATE } });
  if (p.startsWith('/api/bars1d/') || /idx-bars|bars/.test(p)) return J({ status: 'ok', bars: BARS });
  if (p.startsWith('/api/')) return J({});
  res.writeHead(404); res.end('');
});
async function open(br, w, h, init){
  const cx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, timezoneId: 'Asia/Taipei', locale: 'zh-TW' }), page = await cx.newPage(), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', (e) => errors.push(String((e && (e.stack || e.message)) || e).slice(0, 400)));
  await page.route('**/*', (r) => (r.request().url().startsWith(base) ? r.continue() : r.abort()));
  await cx.addInitScript((x) => { try { localStorage.setItem('condsIn', '1'); if (x && !sessionStorage.getItem('sd')) localStorage.setItem('spkInd', JSON.stringify(x)); sessionStorage.setItem('sd', '1'); } catch (_){} }, init || null);
  await page.clock.install({ time: new Date(NOW) }); log = [];
  await page.goto(base + '/pick', { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: '#remindModal,.pk-alert,.launch-alert,.toast{display:none !important}' });
  await page.waitForFunction(() => { try { return SPK.on && !!document.querySelector('[data-sdx-on]'); } catch (_){ return false; } });
  if (!init || !init.on) await page.click('[data-sdx-on]');
  await page.waitForFunction(() => SDX.bub.length > 0 && BND.now && LMP.data && (PCF.d.now || PCF.d.err) && document.querySelector('#sdxList tr[data-sdx-key]'), null, { timeout: 12000 });
  await page.waitForTimeout(500);
  const K = { cx, page, errors, E: (f, a) => page.evaluate(f, a), click: async (s) => { await page.click(s); await page.waitForTimeout(150); }, shot: async (n) => { if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/' + n + '.png' }); } };
  // 族群表：照表頭的字找欄位（不寫死第幾欄）→ { hd, rows: [{ key, 表頭: 字 }] }
  K.tbl = () => K.E(() => { const tx = (x) => x.textContent.replace(/[▲▼]/g, '').trim(), hd = [...document.querySelectorAll('#sdxList th')].map(tx); return { hd, rows: [...document.querySelectorAll('#sdxList tr[data-sdx-key]')].map((tr) => { const o = { key: tr.dataset.sdxKey, nm: (tr.querySelector('.nm b') || {}).textContent }; [...tr.children].forEach((td, i) => { o[hd[i]] = td.innerText.replace(/\s+/g, ' ').trim(); o['tip' + hd[i]] = (td.getAttribute('title') || '') + ((td.querySelector('[title]') || { title: '' }).title || ''); }); return o; }) }; });
  K.fl = async (v) => { await page.selectOption('[data-sdx-sel="fl"]', v); await page.waitForTimeout(150); return K.E(() => ({ n: SDX.bub.map((b) => b.nm).sort(), lab: SDX.lab.length, t: document.getElementById('sdxCnt').textContent })); };
  K.code = (want) => page.waitForFunction((c) => { const f = document.getElementById('spkFrame'); return f && f._spkReady && f._spkCode === c; }, want, { timeout: 12000 }).then(() => true, () => false);
  return K;
}
const num = (t) => (/^[-0-9.,]+$/.test(t) ? Number(t.replace(/,/g, '')) : NaN), desc = (a) => a.every((v, i) => !i || a[i - 1] >= v - 1e-9), avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const mem = (g) => GM[g].filter((c) => by[c]).map((c) => by[c]);   // 沒有任何資料的那一檔不算

(async () => {
  html = await renderHome();
  await new Promise((r) => server.listen(0, r));
  base = 'http://localhost:' + server.address().port;
  const br = await chromium.launch();

  // ── 1. 名單全部是空的：看這批假股票原本就符合幾個（算出來要加回去）──
  mode = 'zero'; let K = await open(br, 1920, 1000);
  const T0 = await K.tbl(), has = ['總量', '策略多', '策略空', '成分股'].every((x) => T0.hd.includes(x));
  check('族群表多了 總量、策略多、策略空、成分股 四欄', has, T0.hd);
  if (!has){ await br.close(); server.close(); console.log('\n沒有這幾欄，後面不用跑'); process.exit(1); }
  const base0 = await K.E(() => { const o = {}; ['b', 's'].forEach((sd) => { o[sd] = {}; for (let i = 0; i < 120; i++){ const c = String(9101 + i); o[sd][c] = sdxCnt(sd, c); } }); return o; });
  check('名單是空的時候，每一檔原本就符合的很少（假資料是中性的）', Object.values(base0.b).concat(Object.values(base0.s)).every((v) => v !== null && v >= 0 && v <= 12), [Object.values(base0.b).slice(0, 12), Object.values(base0.s).slice(0, 12)]);
  await K.cx.close();

  // ── 2. 放進名單：每一格都跟自己算的一樣 ──
  mode = ''; K = await open(br, 1920, 1000);
  const want = GN.map((n, g) => { const M = mem(g), f = (e, sd) => avg(M.map((s) => cnt(s, e) + base0[sd][s.c])); return { n, tv: M.reduce((a, s) => a + s.vol, 0), b: f('u', 'b'), s: f('d', 's'), top: M.slice().sort((x, y) => val(y) - val(x)).slice(0, 4).map((s) => s.n), k: GM[g].length }; }), W = Object.fromEntries(want.map((x) => [x.n, x]));
  let T = await K.tbl();
  const bad = (f) => T.rows.filter((r) => !f(r, W[r.nm])).map((r) => [r, W[r.nm]]).slice(0, 3);
  check('總量＝成分股的張數加起來', T.rows.length === 24 && !bad((r, w) => num(r['總量']) === w.tv).length, bad((r, w) => num(r['總量']) === w.tv));
  check('策略多、策略空＝成分股「符合幾個日線條件」的平均（四捨五入）；沒有資料的那一檔不算進去', !bad((r, w) => num(r['策略多']) === Math.round(w.b + 1e-9) && num(r['策略空']) === Math.round(w.s + 1e-9)).length, bad((r, w) => num(r['策略多']) === Math.round(w.b + 1e-9) && num(r['策略空']) === Math.round(w.s + 1e-9)));
  const hf = await K.E(() => [sdxMix({ codes: ['9101', '9297', '9298', '9299'] }), sdxMix({ codes: ['9101', '9102', '9298', '9299'] })].map((x) => [x.tv !== null, x.sb !== null, x.ss !== null]));
  check('一半以上的成分股沒有資料：總量、策略多、策略空都寫「—」（剛好一半有就照寫）', JSON.stringify(hf) === '[[false,false,false],[true,true,true]]', hf);
  check('編的數字有大有小（不是整排一樣）', new Set(T.rows.map((r) => r['策略多'])).size >= 4 && new Set(T.rows.map((r) => r['策略空'])).size >= 4, T.rows.map((r) => [r['策略多'], r['策略空']]));
  check('滑鼠停在策略多上：寫平均到小數一位、合計、幾檔', !bad((r, w) => r['tip策略多'].includes('平均 ' + w.b.toFixed(1) + ' 個') && r['tip策略多'].includes('加起來 ' + Math.round(w.b * mem(GN.indexOf(r.nm)).length) + ' 個')).length, bad((r, w) => r['tip策略多'].includes('平均 ' + w.b.toFixed(1) + ' 個')));
  check('成分股：照成交值列前 4 檔的名字，後面寫幾檔', !bad((r, w) => r['成分股'].split(/\s*等\s*/)[0].split(/[、\s]+/).filter(Boolean).join() === w.top.join() && r['成分股'].endsWith('等 ' + w.k + ' 檔')).length, bad((r, w) => r['成分股'].endsWith('等 ' + w.k + ' 檔')));
  check('只有還沒整理過主要公司的那一個標「XQ 名單」', T.rows.filter((r) => /XQ 名單/.test(r['名稱'])).map((r) => r.nm).join() === GN[1], T.rows.slice(0, 3).map((r) => r['名稱']));
  check('原本的欄位都還在', ['代碼', '名稱', '指數', '漲跌', '漲幅%', '量比', '成交值(億)', '比重%', '漲／跌', '4樓梯'].every((x) => T.hd.includes(x)), T.hd);

  // ── 3. 排序 ──
  const so = {};
  for (const [k, h, f] of [['tv', '總量', (w) => w.tv], ['sb', '策略多', (w) => w.b], ['ss', '策略空', (w) => w.s], ['n', '成分股', (w) => w.k]]){
    await K.click('#sdxList th[data-sdx-sort="' + k + '"]'); const a = (await K.tbl()).rows.map((r) => f(W[r.nm])); await K.click('#sdxList th[data-sdx-sort="' + k + '"]'); const b = (await K.tbl()).rows.map((r) => f(W[r.nm])); so[h] = [desc(a), desc(b.slice().reverse()), a.slice(0, 4)];
  }
  check('四欄都能排（照沒有四捨五入的數字），再點一下反過來', Object.values(so).every((x) => x[0] && x[1]), so);
  await K.click('#sdxList th[data-sdx-sort="sb"]');
  const kp = await K.E(() => JSON.parse(localStorage.getItem('spkInd')).k); await K.page.reload({ waitUntil: 'domcontentloaded' }); await K.page.waitForFunction(() => SDX.bub.length > 0 && BND.now && PCF.d.now && document.querySelector('#sdxList tr[data-sdx-key]')); await K.page.waitForTimeout(500);
  T = await K.tbl(); check('照哪一欄排記得住，重開網頁還是照它排', kp === 'sb' && await K.E(() => SDX.k === 'sb') && T.rows.length === 24 && desc(T.rows.map((r) => W[r.nm].b)), [kp, T.rows.map((r) => r['策略多'])]);
  check('沒有為了這幾欄多問資料：週線、月線、換參數的原料都沒讀', log.some((x) => /^\/api\/pick-conds/.test(x)) && !log.some((x) => /pick-ma|pick-conds.*tf=[wm]/.test(x)), log.filter((x) => /pick-/.test(x)));

  // ── 4. 成員表「策略」、個股排行「策略數」是同一個數字 ──
  await K.click('#sdxList tr[data-sdx-key="cap:I900013"] .nm'); await K.page.waitForTimeout(200);
  const mm = await K.E(() => { const hd = [...document.querySelectorAll('#sdxMemL th')].map((x) => x.textContent.replace(/[▲▼]/g, '').trim()), i = hd.indexOf('策略'); return { hd, r: [...document.querySelectorAll('#sdxMemL tr[data-sdx-stk]')].map((tr) => [tr.dataset.sdxStk, Number(tr.children[i].textContent)]) }; });
  check('成員表的「策略」＝那一檔符合幾個日線多方條件，平均起來就是族群表的策略多', mm.r.length === 8 && mm.r.every(([c, v]) => v === cnt(by[c], 'u') + base0.b[c]), mm);
  check('成員表的欄位都有：收盤、漲跌、成交、策略、量比、主力、連買、收集派發、投信', ['收盤', '漲跌%', '成交(億)', '策略', '量比', '主力', '連買', '收集派發', '投信'].every((x) => mm.hd.includes(x)), mm.hd);
  // 成分股的名字點得到：開那一檔，族群還是選著；點同一格的其他地方是開族群
  const nmC = mem(5).sort((x, y) => val(y) - val(x))[1].c; await K.click('#sdxList tr[data-sdx-key="cap:I900015"] [data-sdx-stk="' + nmC + '"]');
  check('點成分股的名字：左邊開那一檔的 K 線圖，那一族也選起來、成員表標那一檔', await K.code(nmC) && await K.E((c) => SPK.code === c && SDX.key === 'cap:I900015' && !!document.querySelector('#sdxMemL tr.on[data-sdx-stk="' + c + '"]') && document.querySelector('#sdxList tr.on').dataset.sdxKey === 'cap:I900015', nmC), await K.E(() => [SPK.code, SDX.key, SDX.show]));

  // ── 5. 泡泡圖的三種「前 15」──
  const rk = (f, ok) => GV.map((v, i) => [f(v), i, v[2]]).filter((x) => !ok || ok(x)).sort((a, b) => b[0] - a[0]).slice(0, 15).map((x) => x[1]), byV = rk((v) => v[2]), byR = rk((v) => v[1], (x) => x[2] >= 1), both = byV.filter((i) => byR.includes(i)), nm = (a) => a.map((i) => GN[i]).sort().join();
  const f1 = await K.fl('top'), f2 = await K.fl('vrt'), f3 = await K.fl('vrv');
  check('「成交值前 15」：成交值最大的 15 個，只寫前 10 名的名字', f1.n.join() === nm(byV) && f1.t === '15 個' && f1.lab <= 10 && f1.lab > 0, [f1, nm(byV)]);
  check('「量比前 15」：量比最大的 15 個，成交值不到 1 億的不排', f2.n.join() === nm(byR) && f2.t === '15 個' && !f2.n.includes(GN[23]), [f2, nm(byR)]);
  check('「量比＋成交值」：兩個前 15 都有的', both.length > 2 && both.length < 15 && f3.n.join() === nm(both), [f3, nm(both)]);
  await K.click('[data-sdx-z="1"]'); const v5 = GV.map((v, i) => v[2] / v[1] * K5(i)), pk = (f, ok) => GV.map((v, i) => i).filter((i) => !ok || ok(i)).sort((a, b) => f(b) - f(a)).slice(0, 15), z1 = pk((i) => v5[i]), z2 = pk(K5, (i) => v5[i] >= 1), h1 = await K.fl('top'), h2 = await K.fl('vrt'), h3 = await K.fl('vrv'); await K.click('[data-sdx-z="0"]');
  check('切到「5 日」：三種都改用 5 天平均的成交值、量比', h1.n.join() === nm(z1) && h2.n.join() === nm(z2) && h3.n.join() === nm(z1.filter((i) => z2.includes(i))) && nm(z1) !== nm(byV), [h1, nm(z1), h2, nm(z2)]);
  const opt = await K.E(() => [...document.querySelectorAll('[data-sdx-sel="fl"] option')].map((x) => x.textContent.trim()));
  check('下拉裡三種都有，字跟規則一樣', ['成交值前 15', '量比前 15', '量比＋成交值'].every((x) => opt.some((y) => y.indexOf(x) === 0)), opt);
  check('篩選不影響下面的表', (await K.tbl()).rows.length === 24); await K.fl('all');

  // ── 6. 看前幾天：這幾欄只有最新那一天有 ──
  await K.page.selectOption('#sdxDay', OLD); await K.page.waitForTimeout(400); T = await K.tbl();
  check('看前幾天：總量、策略多、策略空寫 —（只有最新那一天有），成分股照列', T.rows.length === 24 && T.rows.every((r) => r['總量'] === '—' && r['策略多'] === '—' && r['策略空'] === '—' && /等 \d+ 檔$/.test(r['成分股'])), T.rows.slice(0, 2));
  await K.page.selectOption('#sdxDay', ''); await K.page.waitForTimeout(300);
  check('回到最新又有了', (await K.tbl()).rows.every((r) => num(r['策略多']) >= 0));

  // 量門檻改成不限：成交不到 500 張的那幾檔也算進來，馬上重算（不用等一分鐘）
  const low = mem(1).find((s) => s.vol < 500), n0 = await K.E((c) => sdxCnt('b', c), low.c); await K.click('[data-spk-side="b"]'); await K.page.fill('#spkVol', '0'); await K.page.press('#spkVol', 'Enter'); await K.page.waitForTimeout(200); await K.click('[data-sdx-on]');
  const n1 = await K.E((c) => sdxCnt('b', c), low.c), up = KEYS.filter((k) => hitOf(k, 'u', low.i)).length; check('量門檻改成不限：量不夠的那一檔也開始算，馬上換', up > 0 && n1 - n0 === up, [low, n0, n1, up]);
  await K.click('[data-spk-side="b"]'); await K.page.fill('#spkVol', '500'); await K.page.press('#spkVol', 'Enter'); await K.page.waitForTimeout(200); await K.click('[data-sdx-on]');

  // ── 7. 產業鏈：每一段都開得了指數圖 ──
  await K.click('[data-sdx-tab="node"]'); T = await K.tbl();
  const seen = []; for (const k of ['node:T100', 'node:T200', 'node:T300']){ await K.click('#sdxList tr[data-sdx-key="' + k + '"] .nm'); seen.push([k, await K.code('ICX_' + k.replace(':', '_')), await K.E(() => document.querySelector('#sdxMemH [data-sdx-open]').textContent)]); }
  check('產業鏈三段（上、中、下游）點了都開那一段的指數圖，成員表也有「看技術圖」', T.rows.length === 3 && seen.every((x) => x[1] && x[2] === '看技術圖'), [T.rows.length, seen]);
  // 成員表上面那一排：同一個產業的每一段（整個族群、上中下游、子分類），點了就換過去
  const seg = () => K.E(() => ({ t: (document.querySelector('#sdxMemH > b') || {}).textContent, c: [...document.querySelectorAll('#sdxMem [data-sdx-go]')].map((x) => x.textContent.replace(/\s+/g, ' ').trim() + (x.classList.contains('on') ? '*' : '')), tab: document.querySelector('#sdxTabs .on').textContent, row: (document.querySelector('#sdxList tr.on') || { dataset: {} }).dataset.sdxKey || '', n: document.querySelectorAll('#sdxMemL tr[data-sdx-stk]').length, head: document.getElementById('spkStock').innerText })), go = async (k) => { await K.click('#sdxMem [data-sdx-go="' + k + '"]'); return [await K.code('ICX_' + k.split(':').join('_')), await seg()]; };
  const s0 = await seg(); check('成員表標題寫「產業 › 哪一段」，下面列同一個產業的每一段和檔數，現在這一段標起來', s0.t === '測試半導體 › 測試通路' && s0.c.join() === '整個族群 20,測試設計 8,測試封裝 6,測試通路 6*', s0);
  const g1 = await go('ind:T000'); check('點「整個族群」：換成整個產業的指數圖和成員，上面的分頁跟著換到「產業」', g1[0] && g1[1].tab === '產業' && g1[1].row === 'ind:T000' && g1[1].n === 20 && g1[1].t === '測試半導體' && g1[1].c[0] === '整個族群 20*', g1);
  const g2 = await go('node:T100'); check('點其中一段：換回「產業鏈」，那一列標起來；有再細分的多列子分類', g2[0] && g2[1].tab === '產業鏈' && g2[1].row === 'node:T100' && g2[1].n === 8 && g2[1].c.join() === '整個族群 20,測試設計 8*,測試封裝 6,測試通路 6,測試類比 3,測試記憶體 5', g2);
  const g3 = await go('sub:T100:01'); check('點子分類：開那一小段的指數圖和成員', g3[0] && g3[1].n === 3 && g3[1].t === '測試半導體 › 測試設計 › 測試類比' && g3[1].c.includes('測試類比 3*') && /族群指數・測試半導體/.test(g3[1].head), g3);
  await K.E(() => document.activeElement && document.activeElement.blur()); await K.page.keyboard.press('ArrowDown'); check('子分類按 ↓：換同一段的下一個子分類', await K.code('ICX_sub_T100_02'));
  await K.click('[data-sdx-tab="xq"]'); await K.click('#sdxList tr[data-sdx-key="cap:I900013"] .nm'); check('細產業指標沒有上中下游，不列這一排', (await seg()).c.length === 0);
  check('整段沒有程式錯誤', !K.errors.length, K.errors);
  await K.shot('ind-1920'); await K.cx.close();

  // ── 8. 三種寬度：整頁不會變寬；表比框寬時在自己裡面左右捲，名稱那一欄留在左邊 ──
  for (const [w, h] of [[1366, 768], [1536, 864], [1920, 1000]]){
    K = await open(br, w, h, { on: true, tab: 'xq', eq: false });
    const g = await K.E(async () => { const L = document.getElementById('sdxList'), sc = document.getElementById('sdxSc'), nm = document.querySelector('#sdxList tr[data-sdx-key] .nm'), hd = [...document.querySelectorAll('#sdxList th')], b = L.getBoundingClientRect(), see = hd.filter((x) => x.getBoundingClientRect().right <= b.right + 1).map((x) => x.textContent.replace(/[▲▼]/g, '')); L.scrollLeft = 9999; await new Promise((r) => setTimeout(r, 60)); const n = nm.getBoundingClientRect(), last = hd[hd.length - 1].getBoundingClientRect(); const o = { doc: document.documentElement.scrollWidth - innerWidth, sc: sc.scrollWidth - sc.clientWidth, over: L.scrollWidth - L.clientWidth, name: n.left >= b.left - 1 && n.right <= b.right, last: last.right <= b.right + 2, see, rows: L.clientHeight / nm.parentElement.getBoundingClientRect().height, cut: hd.filter((x) => x.scrollWidth > x.clientWidth + 1).length }; L.scrollLeft = 0; return o; });
    check(w + ' 寬：整頁不變寬、捲到最右邊名稱還在、最後一欄看得到；不捲就看得到策略多、策略空', g.doc <= 0 && g.sc <= 0 && g.name && g.last && !g.cut && g.see.includes('策略多') && g.see.includes('策略空') && g.rows > 9 && !K.errors.length, [g, K.errors]);
    await K.shot('ind-' + w); await K.cx.close();
  }

  // ── 9. 技術條件那一份讀不到／很晚才回來 ──
  mode = 'pcfail'; K = await open(br, 1536, 864, { on: true, tab: 'xq', eq: false, key: 'cap:I900013', nm: '測試族丁', mem: true });
  const ck = async () => { const t = await K.tbl(), m = await K.E(() => [...document.querySelectorAll('#sdxMemL tr[data-sdx-stk]')].map((tr) => tr.children[5].textContent)); return { b: [...new Set(t.rows.map((r) => r['策略多']))], s: [...new Set(t.rows.map((r) => r['策略空']))], tv: t.rows.every((r) => num(r['總量']) === W[r.nm].tv), m: [...new Set(m)], ok: t.rows.every((r) => num(r['策略多']) === Math.round(W[r.nm].b + 1e-9) && num(r['策略空']) === Math.round(W[r.nm].s + 1e-9)) }; };
  await K.page.clock.runFor(27000); await K.page.waitForTimeout(300); const e0 = await ck();
  check('技術條件讀不到（大部分的條件都在那一份）：策略多、策略空、成員表的策略寫「—」，不寫少算很多的數字；總量照寫', e0.b.join() === '—' && e0.s.join() === '—' && e0.m.join() === '—' && e0.tv, e0);
  await K.E(() => { SDX.stk = true; SDX.rk = 'sb'; sdxRender(); }); const e1 = await K.E(() => document.getElementById('sdxList').innerText); check('個股排行「策略數」這時候寫「讀不到，等一下會再試」', /選股條件讀不到，等一下會再試/.test(e1), e1); await K.E(() => { SDX.stk = false; sdxRender(); });
  mode = ''; await K.page.clock.runFor(27000); await K.page.waitForTimeout(400); const e2 = await ck();
  check('讀得到以後自己補上，數字跟自己算的一樣', e2.ok && !K.errors.length, [e2, K.errors]); await K.cx.close();
  mode = ''; K = await open(br, 1536, 864, { on: true, tab: 'xq', eq: false }); await K.page.clock.runFor(30000); await K.page.waitForTimeout(200);
  const e3 = await K.E(() => { SDX.ofc = {}; PCF.d.now = null; PCF.d.at = Date.now(); const a = sdxOf('b'); PCF.d.nil = true; SDX.ofc.b.at -= 6e3; const b = sdxOf('b'); return [a === null, b !== null && b.size > 0]; });   // 其他的都沒有換新，只有這一份從「還在讀」變成「後端還沒有」，過了 6 秒
  check('後端還沒有那一份（別的都讀好了、最後才知道）：5 秒後就照其他條件算，不會一直停在「—」', e3.join() === 'true,true' && !K.errors.length, [e3, K.errors]); await K.cx.close();

  // ── 10. 打了搜尋字再點上面那一排；上中下游的順序亂的產業 ──
  mode = ''; K = await open(br, 1536, 864, { on: true, tab: 'ind', tab0: 'ind', eq: false });
  await K.page.fill('#sdxQ', '測試半導體'); await K.page.waitForTimeout(150); await K.click('#sdxList tr[data-sdx-key="ind:T000"] .nm'); await K.click('#sdxMem [data-sdx-go="node:T200"]');
  const q1 = await K.E(() => ({ tab: SDX.tab, q: document.getElementById('sdxQ').value, n: SDX.keys.length, on: (document.querySelector('#sdxList tr.on') || { dataset: {} }).dataset.sdxKey, t: document.getElementById('sdxList').innerText.slice(0, 40) }));
  check('有打搜尋字的時候點其中一段：那一列看得到（被搜尋濾掉就清掉搜尋），不會寫「找不到」', q1.tab === 'node' && q1.on === 'node:T200' && q1.q === '' && q1.n === 3, q1);
  await K.page.fill('#sdxQ', by[S[1].c].n); await K.page.waitForTimeout(150); await K.click('#sdxMem [data-sdx-go="ind:T000"]'); await K.click('#sdxMem [data-sdx-go="node:T100"]');
  const q2 = await K.E(() => ({ q: document.getElementById('sdxQ').value, on: (document.querySelector('#sdxList tr.on') || { dataset: {} }).dataset.sdxKey })); check('那一段本來就找得到（裡面有那一檔）：搜尋字留著', q2.q === S[1].n && q2.on === 'node:T100', q2); await K.cx.close();
  mode = 'mix'; K = await open(br, 1536, 864, { on: true, tab: 'xq', eq: false, key: 'node:T130', nm: '丙段', mem: true });
  const px = await K.E(() => [...document.querySelectorAll('#sdxMemH .sdx-pt > *')].map((x) => (x.tagName === 'I' ? '[' + x.textContent + ']' : x.firstChild.textContent.trim()))); check('上游、中游各只寫一次，同一游的排在一起；沒寫是哪一游的歸到「其他」', px.join() === '整個族群,[上游],甲段,丙段,[中游],乙段,[其他],丁段', px); await K.cx.close();

  await br.close(); server.close();
  const no = results.filter((x) => !x).length;
  console.log('\n共 ' + results.length + ' 項，' + (no ? no + ' 項沒過' : '全部通過'));
  process.exit(no ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
