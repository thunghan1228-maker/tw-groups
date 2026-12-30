'use strict';
// 收盤後的報價用官方收盤價（2026-12-22 使用者）。離線：直接載 src/index.js 的 Worker，假的 fetch／時間，不連任何網站。
// 用法：node scripts/official_close_check.js（先 node build/assemble.js）
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const SRC = pathToFileURL(path.join(__dirname, '..', 'src', 'index.js')).href;
const realNow = Date.now, realFetch = globalThis.fetch, RealDate = Date;
let pass = 0, fail = 0, seq = 0;
function check(name, ok, detail){
  if (ok){ pass++; console.log('PASS  ' + name); } else { fail++; console.log('FAIL  ' + name + '\n        → ' + JSON.stringify(detail)); }
}
const J = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'content-type': 'application/json' } });
const DAY = '2026-12-22', at = (hm, day) => RealDate.parse((day || DAY) + 'T' + hm + ':00+08:00');
const OTC = '9101', EST = '9102', LOCK = '9103', OLD = '9104';   // 假代號：有成交、中間價、收在漲停、報價停在前一天

// opt：now、quoteDay（報價日）、official（官方收盤端點的回應；'404'／'throw'／'stall'＝標頭回了、內容卡住）、mis（true＝報價中心壞掉、走證交所）、
// misEmpty（證交所回空的）、mod（接著用同一個模組，看記在記憶體的那份）
async function run(opt, url){
  const calls = { official: 0, hub: 0, mis: 0 };
  const misAsked = new Set();
  Date.now = () => opt.now;
  globalThis.__hsDownUntil = 0;
  const day = opt.quoteDay || DAY, ymd = day.replace(/-/g, '');
  const special = opt.special || {};
  globalThis.fetch = async (input, init) => {
    const u = String(input && input.url || input);
    if (u.includes('/api/hub/official-close')){
      calls.official++;
      if (opt.official === '404') return J({ detail: 'Not Found' }, 404);
      if (opt.official === 'throw') throw new Error('連不上');
      if (opt.official === 'stall'){
        const sig = init && init.signal;
        return new Response(new ReadableStream({ start(c){ c.enqueue(new TextEncoder().encode('{"status":')); if (sig) sig.addEventListener('abort', () => c.error(new Error('逾時'))); } }), { status: 200 });
      }
      return J(opt.official);
    }
    if (u.includes('/api/hub/session-close')) return J(opt.session || { status: 'ok', held: false, session: '2026-12-21', stocks: {} });
    if (u.includes('/api/hub/group-quotes')){
      calls.hub++;
      if (opt.mis) return J({ status: 'error' }, 502);
      const quotes = {};
      for (const c of new URL(u).searchParams.get('codes').split(',')){
        if (opt.lack && opt.lack.has(c)) continue;   // 後端沒有這一檔的即時報價
        const s = Object.assign({ price: 10.05, prev: 10, date: day }, special[c] || {});
        quotes[c] = { price: s.price, prevClose: s.prev, change: s.price - s.prev, changePercent: (s.price - s.prev) / s.prev * 100, open: 10, limitUp: false, limitDown: false, volume: 77, name: '甲', priceSource: s.src || 'mid', quoteDate: s.date };
      }
      return J({ status: 'ok', quotes, quoteDate: day, quoteTime: '13:30:00' });
    }
    if (u.includes('mis.twse.com.tw')){
      calls.mis++;
      if (opt.misEmpty) return J({ msgArray: [] });
      if (opt.misHang) return new Promise((ok, no) => { const sig = init && init.signal; if (sig) sig.addEventListener('abort', () => no(new Error('逾時'))); });
      const codes = [...new Set([...decodeURIComponent(u).matchAll(/(?:tse|otc)_([0-9A-Z]+)\.tw/g)].map((m) => m[1]))];
      for (const x of codes) misAsked.add(x);
      return J({ msgArray: codes.map((c) => { const s = Object.assign({ prev: 10, date: day }, special[c] || {});
        return { c, n: '甲', d: s.date.replace(/-/g, ''), t: '13:30:00', z: s.z || '-', b: '10.00_9.99_', a: '10.10_10.15_', y: String(s.prev), o: '10', h: s.h || '11', l: '9.9', u: s.u || '11', w: s.w || '9', v: '77' }; }) });
    }
    return J({}, 404);
  };
  try {
    const mod = opt.mod || await import(SRC + '?t=' + (++seq));   // 每次都用新的模組：Worker 記在記憶體的那幾份不會互相影響
    const res = await mod.default.fetch(new Request('http://localhost' + url), {}, { waitUntil(){} });
    return { body: await res.json(), calls, status: res.status, mod, misAsked };
  } finally { Date.now = realNow; globalThis.fetch = realFetch; }
}
const stockOf = (r, code) => { for (const g of r.body.groups || []) for (const s of g.stocks) if (s.code === code) return s; return null; };
const near = (a, b) => Math.abs(a - b) < 1e-9;

const alive = setInterval(() => {}, 1000);   // AbortSignal.timeout 的計時器不會讓 node 繼續跑：沒有這個，等逾時那項會提早結束
process.on('exit', (c) => { if (!c && !done){ console.log('FAIL  檢查沒跑完就結束了'); process.exitCode = 1; } });
let done = false;
(async () => {
  // 先拿族群表裡實際的前幾檔代號（不寫死）
  const base = await run({ now: at('10:00'), official: '404' }, '/api/groups');
  const codes = [...new Set(base.body.groups.flatMap((g) => g.stocks.map((s) => s.code)))];
  const [A, B, C, D, E, F] = codes;
  const closes = (o) => ({ status: 'ok', date: DAY, count: 3, closes: o });
  check('首頁：盤中不問官方收盤、價格照舊', base.calls.official === 0 && stockOf(base, A).price === 10.05, base.calls);

  // 2026-12-28 開盤：證交所塞車，後端缺一成多（沒訂逐筆的）→ 手上有的先用，只拿缺的去問、最多等 2.5 秒
  const part = (n) => new Set(codes.filter((x, i) => i % n === 0)), l6 = part(6), l20 = part(20);
  const t1 = realNow(), hang = await run({ now: at('09:12'), official: '404', lack: l6, misHang: true }, '/api/groups'), tookHang = realNow() - t1;
  const lackC = [...l6][0], haveC = codes.find((x) => !l6.has(x));
  check('首頁盤中：後端缺一成多、證交所整段不回 → 3 秒多內回，手上有的照樣有價格、缺的留空',
    hang.status === 200 && tookHang < 3500 && stockOf(hang, haveC).price === 10.05 && !(stockOf(hang, lackC).price > 0) && hang.body.quoteMissing === l6.size, [tookHang, hang.body.quoteMissing, l6.size]);
  check('首頁盤中：不標成「備援」來源', hang.body.quoteSource !== 'backend' && hang.body.quoteSource !== 'mis+backend', hang.body.quoteSource);
  const fill = await run({ now: at('09:12'), official: '404', lack: l6 }, '/api/groups');
  check('首頁盤中：證交所有回 → 只問缺的那幾檔、補得回來', fill.body.quoteMissing === 0 && fill.misAsked.size === l6.size && [...fill.misAsked].every((x) => l6.has(x)) && stockOf(fill, lackC).price === 10.05, [fill.body.quoteMissing, fill.misAsked.size]);
  const oldMis = await run({ now: at('09:12'), official: '404', lack: l6, special: Object.fromEntries([...l6].map((x) => [x, { date: '2026-12-21' }])) }, '/api/groups');
  check('首頁盤中：證交所那份還停在前一天 → 不混進來', oldMis.body.quoteMissing === l6.size && !(stockOf(oldMis, lackC).price > 0), oldMis.body.quoteMissing);
  const few = await run({ now: at('09:12'), official: '404', lack: l20 }, '/api/groups');
  check('首頁盤中：缺不到一成的照舊不問證交所', few.calls.mis === 0 && few.body.quoteMissing === l20.size, few.calls);
  const most = await run({ now: at('09:12'), official: '404', lack: new Set(codes.filter((x, i) => i % 4)) }, '/api/groups');
  check('首頁盤中：後端缺一半以上 → 照舊整批問證交所', most.misAsked.size === codes.length && most.body.quoteMissing === 0, [most.misAsked.size, codes.length]);

  const ok = await run({ now: at('15:00'), official: closes({ [A]: 10.1, [B]: 11, [C]: 10.05, [E]: 9.5, [F]: 9.5 }), special: { [D]: { date: '2026-12-21' }, [E]: { src: 'trade' }, [F]: { src: 'tick' } } }, '/api/groups');
  const a = stockOf(ok, A), b = stockOf(ok, B), c = stockOf(ok, C), d = stockOf(ok, D);
  check('首頁收盤後：中間價 10.05 換成官方收盤 10.1、漲跌幅跟著算', a.price === 10.1 && near(a.changePercent, 1) && !a.limitUp, a);
  check('首頁收盤後：官方收在漲停 → 漲停旗標', b.price === 11 && b.limitUp && !b.limitDown, b);
  check('首頁收盤後：價格一樣的不動、量照舊', c.price === 10.05 && near(c.changePercent, 0.5) && c.volume === 77 && a.volume === 77, c);
  check('首頁收盤後：官方還沒有的照舊', d.price === 10.05, d);
  check('首頁：族群平均用換過的價格算', (() => { const g = ok.body.groups.find((x) => x.stocks.some((s) => s.code === A)); const v = g.stocks.map((s) => s.changePercent); return near(g.avgChange, v.reduce((x, y) => x + y, 0) / v.length); })(), null);
  check('首頁收盤後：有真實成交價的（trade／tick）不被官方那份蓋掉', stockOf(ok, E).price === 10.05 && stockOf(ok, F).price === 10.05 && !stockOf(ok, E).off, stockOf(ok, E));
  check('首頁收盤後：換過的標 off＝1，沒換的沒有這一欄', a.off === 1 && !('off' in d), [a, d]);
  check('首頁：只問一次官方收盤', ok.calls.official === 1, ok.calls);

  const early = await run({ now: at('13:34'), official: closes({ [A]: 10.1 }) }, '/api/groups');
  check('首頁 13:34：還沒收盤不套用', early.calls.official === 0 && stockOf(early, A).price === 10.05, early.calls);
  const prevDay = await run({ now: at('14:00'), official: { status: 'ok', date: '2026-12-21', closes: { [A]: 9.5 } } }, '/api/groups');
  check('首頁 14:00：官方還停在昨天那份 → 不套用', stockOf(prevDay, A).price === 10.05, stockOf(prevDay, A));
  const oldQuote = await run({ now: at('15:00'), official: closes({ [A]: 10.1 }), special: { [A]: { date: '2026-12-21' } } }, '/api/groups');
  check('首頁：那一檔的報價停在前一天（昨收不是今天的）→ 不套用', stockOf(oldQuote, A).price === 10.05, stockOf(oldQuote, A));
  for (const bad of ['404', 'throw', { status: 'empty', date: null, closes: {} }, { status: 'ok', date: DAY }]){
    const r = await run({ now: at('15:00'), official: bad }, '/api/groups');
    check('首頁：官方收盤拿不到（' + (typeof bad === 'string' ? bad : JSON.stringify(bad)) + '）→ 照原本的報價', r.status === 200 && stockOf(r, A).price === 10.05, r.status);
  }
  const night = await run({ now: at('02:00', '2026-12-23'), official: closes({ [A]: 10.1 }) }, '/api/groups');
  check('隔天凌晨：報價日是昨天 → 照樣用官方收盤', stockOf(night, A).price === 10.1, stockOf(night, A));

  const held = await run({ now: at('10:00', '2026-12-26'), official: '404', session: { status: 'ok', held: true, tradingDay: false, today: '2026-12-26', session: DAY, stocks: { [A]: { close: 1185, prevClose: 1230, pct: -3.66 }, [B]: { close: 50, prevClose: null, pct: 1.5 } } } }, '/api/groups');
  const ha = stockOf(held, A), hb = stockOf(held, B);
  check('休市日：漲跌幅用收盤和昨收算、不是兩位小數的那個（反推的「漲跌」才不會差 0.01～0.03）；沒有昨收才用現成的', near(ha.price - ha.price / (1 + ha.changePercent / 100), -45) && hb.changePercent === 1.5, [ha, hb]);

  // 記在記憶體的那份：2 分鐘後再問失敗，也不能把好的丟掉、價格跳回中間價
  for (const [bad, hm] of [['404', '15:03'], ['throw', '15:06']]){
    const again = await run({ now: at(hm), official: bad, mod: ok.mod }, '/api/groups?_=' + bad);
    check('首頁：後來那次官方收盤拿不到（' + bad + '）→ 沿用同一天上一份，不跳回中間價', again.calls.official === 1 && stockOf(again, A).price === 10.1, [again.calls, stockOf(again, A)]);
  }
  const t0 = realNow(), stall = await run({ now: at('15:00'), official: 'stall' }, '/api/groups'), took = realNow() - t0;
  check('首頁：官方收盤內容卡住 → 最多等 2 秒多、照原本的報價', stall.status === 200 && stockOf(stall, A).price === 10.05 && took < 4000, took);

  // 走證交所那條（自選股、細產業、創高黑選股；黑龍名單是報價中心壞掉才走）
  const special = { [OTC]: { z: '10.20' }, [LOCK]: { u: '10.90' }, [OLD]: { date: '2026-12-21' } };
  const off = closes({ [OTC]: 10.2, [EST]: 10.05 + 0.1, [LOCK]: 10.9, [OLD]: 9 });
  const list = [OTC, EST, LOCK, OLD].join(',');
  const w = (await run({ now: at('15:00'), official: off, special }, '/api/watch-quotes?codes=' + list)).body.quotes;
  check('自選股：有成交價的不變、中間價換成官方、昨收照舊', w[OTC].price === 10.2 && near(w[EST].price, 10.15) && near(w[EST].change, 0.15) && near(w[EST].changePercent, 1.5) && w[EST].prevClose === 10, w[EST]);
  check('自選股：漲停價用證交所給的（10.90 不是照 10% 算的 11）', w[LOCK].limitUp === true, w[LOCK]);
  check('自選股：報價停在前一天的不套用', near(w[OLD].price, 10.05), w[OLD]);
  const odd = (await run({ now: at('15:00'), official: closes({ [OTC]: 9, [EST]: 11.5, [LOCK]: 12 }), special: { [OTC]: { z: '10.20' }, [LOCK]: { u: '-', w: '-', h: '12' } } }, '/api/watch-quotes?codes=' + list)).body.quotes;
  check('自選股：有成交價的不被官方蓋掉；官方超出當天最高的不採用', odd[OTC].price === 10.2 && near(odd[EST].price, 10.05), [odd[OTC], odd[EST]]);
  check('自選股：沒有漲跌幅限制的（漲停價是「-」）漲 20% 也不標漲停', odd[LOCK].price === 12 && odd[LOCK].limitUp === false, odd[LOCK]);
  const empty = await run({ now: at('15:00'), official: off, misEmpty: true }, '/api/watch-quotes?codes=' + EST);
  check('自選股：證交所回空的、由報價中心補 → 照樣換成官方、日期用報價中心的', near(empty.body.quotes[EST].price, 10.15) && empty.calls.official === 1, [empty.body, empty.calls]);
  const w0 = (await run({ now: at('11:00'), official: off, special }, '/api/watch-quotes?codes=' + list));
  check('自選股：盤中不問、照舊用中間價', w0.calls.official === 0 && near(w0.body.quotes[EST].price, 10.05), w0.calls);
  const p = (await run({ now: at('15:00'), official: off, special }, '/api/picker-live?codes=' + list)).body.quotes;
  check('創高黑選股：中間價換成官方', near(p[EST].price, 10.15), p[EST]);
  const s1 = (await run({ now: at('15:00'), official: off }, '/api/open-quotes?codes=' + EST)).body.quotes;
  const s2 = (await run({ now: at('15:00'), official: off, mis: true }, '/api/open-quotes?codes=' + EST)).body.quotes;
  check('黑龍名單（隔日沖／股期）現價：報價中心、證交所兩條路都換成官方', near(s1[EST].price, 10.15) && near(s2[EST].price, 10.15), [s1[EST], s2[EST]]);
  const ic = (await run({ now: at('15:00'), official: off, special }, '/api/ic-quotes?codes=' + list)).body.quotes;
  check('細產業：中間價換成官方、漲跌幅跟著算', near(ic[EST].price, 10.15) && near(ic[EST].changePercent, 1.5) && ic[OTC].price === 10.2, ic[EST]);
  // 盤中這一盤沒成交、價格是委買委賣取中間的：多帶一個 mid＝[委買, 委賣]，後端判斷「剛起漲」要用；有成交的、收盤後換成官方的都沒有，別的 API 也不帶
  const icL = (await run({ now: at('11:00'), official: off, special }, '/api/ic-quotes?codes=' + list)).body.quotes, md = icL[EST].mid;
  check('細產業盤中：中間價的帶委買委賣，有成交價的、收盤後換成官方的不帶', Array.isArray(md) && md.length === 2 && near((md[0] + md[1]) / 2, icL[EST].price) && !('mid' in icL[OTC]) && !('mid' in ic[EST]), [icL[EST], icL[OTC], ic[EST]]);
  check('委買委賣只有細產業那支帶', !/"mid"/.test(JSON.stringify([ok.body, base.body, w, w0.body, p, s1, s2])));
  const leak = JSON.stringify([ok.body, w, p, s1, ic]);
  check('內部用的欄位沒有跟著送出去', !/"(day|limUp|limDown|est)"/.test(leak), (leak.match(/"(day|limUp|limDown|est)"/) || [])[0]);
  // 首頁一直開著：收盤後換成官方收盤（off）的，不能被「量沒變就沿用漲停價」蓋回去；沒有 off 的照舊沿用
  const html = fs.readFileSync(path.join(__dirname, '..', 'build', 'client_body.html'), 'utf8');
  const cut = (from, to) => { const i = html.indexOf(from), j = html.indexOf(to, i); if (i < 0 || j < 0) throw new Error('找不到 ' + from); return html.slice(i, j); };
  const carry = (off) => {
    const f = new Function('QUOTE_CARRY_MS', 'const lastGoodQuotes = new Map();' + cut('function carryMissingQuotes(data){', '\nfunction ') + '; return carryMissingQuotes;')(180000);
    const poll = (st) => { const data = { quoteDate: DAY, quoteTime: '13:30:00', groups: [{ name: '甲族', avgChange: 0, stocks: [Object.assign({ code: OTC, volume: 77 }, st)] }] }; f(data); return data.groups[0].stocks[0]; };
    poll({ price: 11, changePercent: 10, limitUp: true, limitDown: false });
    return poll(Object.assign({ price: 10.9, changePercent: 9, limitUp: false, limitDown: false }, off ? { off: 1 } : {}));
  };
  check('首頁開著：官方收盤 10.90 不被漲停價 11 蓋回去', carry(true).price === 10.9 && !carry(true).limitUp, carry(true));
  check('首頁開著：盤中沒有 off 的，量沒變照舊沿用漲停價', carry(false).price === 11 && carry(false).limitUp, carry(false));
  const after = (now, qt) => new Function('lastData', 'Date', 'twTodayStr', cut('function afterSession(){', '\nfunction ') + '; return afterSession();')({ quoteDate: DAY, quoteTime: qt }, class extends RealDate { static now(){ return now; } constructor(...a){ super(...(a.length ? a : [now])); } }, () => new RealDate(now + 8 * 3600e3).toISOString().slice(0, 10));
  check('收盤後（14:10、報價時間還是 13:30）算收盤後；13:30 盤中不算', after(at('14:10'), '13:30:00') && !after(at('13:30'), '13:30:00') && !after(at('13:35'), '13:33:00') && after(at('14:31'), '14:30:00'), null);
  // 2026-12-26 再優化：首頁幾欄只要最後幾根日K（?n=20，只認這一個值）；沒開盤的日子 chips-daily 下午也快取 15 分鐘
  const probe = async (now, url) => {
    const seen = []; Date.now = () => now;
    globalThis.fetch = async (input, init) => { seen.push({ u: String(input && input.url || input), cf: init && init.cf }); return J({ status: 'ok', bars: [{ ts: '2026-12-22', close: 1 }], rows: [] }); };
    try { const mod = await import(SRC + '?t=' + (++seq)); const res = await mod.default.fetch(new Request('http://localhost' + url), {}, { waitUntil(){} }); return { u: seen.map((x) => x.u.replace(/^https:\/\/[^/]+/, '')).join(' '), cc: res.headers.get('cache-control') }; }
    finally { Date.now = realNow; globalThis.fetch = realFetch; }
  };
  const b20 = await probe(at('10:00'), '/api/bars1d/9101?n=20'), b0 = await probe(at('10:00'), '/api/bars1d/9101'), b5 = await probe(at('10:00'), '/api/bars1d/9101?n=5'), bAdj = await probe(at('10:00'), '/api/bars1d/9101?adj=1&n=20'), bLong = await probe(at('10:00'), '/api/bars1d/9101?long=1');
  check('日K ?n=20 只跟後端要 20 根；不帶、帶別的數字＝260 根；還原 365、週月線 780 照舊',
    b20.u === '/api/hub/bars1d/9101?limit=20' && b0.u === '/api/hub/bars1d/9101?limit=260' && b5.u === '/api/hub/bars1d/9101?limit=260' && bAdj.u === '/api/hub/bars1d/9101?limit=365&adjusted=1' && bLong.u === '/api/hub/bars1d/9101?limit=780' && b20.cc === 'public, max-age=300', { b20, b0, b5, bAdj, bLong });
  const cSat = await probe(at('15:00', '2026-12-26'), '/api/chips-daily'), cSatAm = await probe(at('10:00', '2026-12-26'), '/api/chips-daily'), cTr = await probe(at('15:00'), '/api/chips-daily'), cTrAm = await probe(at('10:00'), '/api/chips-daily'), cPast = await probe(at('15:00'), '/api/chips-daily?date=2026-12-18');
  check('chips-daily：沒開盤的日子整天快取 15 分鐘（以前下午 2 點以後變 1 分鐘）；開盤日下午 1 分鐘、上午 15 分鐘、往日 30 分鐘照舊',
    cSat.cc === 'public, max-age=900' && cSatAm.cc === 'public, max-age=900' && cTr.cc === 'public, max-age=60' && cTrAm.cc === 'public, max-age=900' && cPast.cc === 'public, max-age=1800', { cSat, cSatAm, cTr, cTrAm, cPast });
  // 首頁那幾欄的日K 快取多久：手上那份已經到「那一天的前一個交易日」才放 6 小時
  const d1Ttl = (bars, date) => new Function('tdJCache', 'TW_HOLIDAYS', cut('function twTradingDay(ms){', '\nfunction ') + cut('function tdDayMs(date){', '\n') + '\n' + cut('function tdD1Ttl(code, date){', '\n}') + '\n}; return tdD1Ttl("9101", ' + JSON.stringify(date) + ');')(bars === null ? {} : { 'd1|9101': { at: 1, data: bars === 'err' ? { status: 'error', bars: [] } : { status: 'ok', bars: bars.map((d) => ({ ts: d, high: 1, low: 1, close: 1 })) } } }, new Set(['2026-12-25']));
  const H6 = 21600e3, M30 = 1800e3;
  check('日K 快取：還沒抓過、讀失敗＝30 分鐘；最後一根到前一個交易日（跨週末＋12/25 休市也算對）＝6 小時；少了前一天那根＝30 分鐘',
    d1Ttl(null, '2026-12-28') === M30 && d1Ttl('err', '2026-12-28') === M30 && d1Ttl(['2026-12-23', '2026-12-24'], '2026-12-28') === H6 && d1Ttl(['2026-12-22', '2026-12-23'], '2026-12-28') === M30
    && d1Ttl(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'], '2026-12-22') === H6 && d1Ttl(['2026-12-22', '2026-12-23'], '2026-12-22') === M30 && d1Ttl(['2026-12-24', '2026-12-28'], '2026-12-28') === H6 && d1Ttl(['2026-12-24'], '') === M30,
    [d1Ttl(null, '2026-12-28'), d1Ttl(['2026-12-23', '2026-12-24'], '2026-12-28'), d1Ttl(['2026-12-22', '2026-12-23'], '2026-12-28'), d1Ttl(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'], '2026-12-22')]);
  // 沒開盤的日子，自選股均價線那一段不問 /api/bars（後面的東西都沒給：有往下跑就會丟錯）
  const vwap = (open) => { try { return new Function('twTradingDay', cut('function trkVwapEvents(){', '\nfunction ') + '; return trkVwapEvents();')(() => open); } catch (e){ return 'ran'; } };
  check('沒開盤的日子：自選股均價線那一段直接回空的、不問後端；開盤日照舊往下跑', Array.isArray(vwap(false)) && vwap(false).length === 0 && vwap(true) === 'ran', [vwap(false), vwap(true)]);
  // 圖上的大戶力：排行已經載好（這一頁或開圖的那一頁）就不再抓一次同一份
  const holder = (own, hostReady, hostHas) => { let n = 0; const host = hostReady === null ? null : { wlHolderMap: () => (hostHas ? { 9101: { code: '9101', strengthPct: 5 } } : {}), mfRankingReady: () => hostReady };
    const r = new Function('mainForceRanking', 'mainForceRankingLoaded', 'chartHolderCache', 'chartHolderFetch', 'window', cut('function chartHolderRow(code){', '\nasync function ') + '; return chartHolderRow("9101");')([], own, { rows: null }, () => { n++; }, { parent: host || undefined, opener: null });
    return [n, r ? r.strengthPct : null]; };
  const selfWin = (own) => { let n = 0; const w = {}; w.parent = w; w.opener = null; new Function('mainForceRanking', 'mainForceRankingLoaded', 'chartHolderCache', 'chartHolderFetch', 'window', cut('function chartHolderRow(code){', '\nasync function ') + '; return chartHolderRow("9101");')([], own, { rows: null }, () => { n++; }, w); return n; };
  check('圖上的大戶力：自己那份排行載好了、或開圖的那一頁載好了→不再抓整份排行；都還沒載好才抓；開圖那一頁有這一檔就直接用',
    selfWin(true) === 0 && selfWin(false) === 1 && holder(false, true, false).join() === '0,' && holder(false, false, false).join() === '1,' && holder(false, true, true).join() === '0,5' && holder(true, null, false).join() === '0,',
    [selfWin(true), selfWin(false), holder(false, true, false), holder(false, false, false), holder(false, true, true), holder(true, null, false)]);
  console.log((fail ? '沒過' : '全部通過') + '：' + pass + ' 項通過、' + fail + ' 項沒過');
  done = true; clearInterval(alive);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
