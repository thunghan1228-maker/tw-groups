// 機器人代碼名單每天存一份（2026-12-23 使用者：選股頁切「前一天」時，每一組都要有前一天的）。
//
// 機器人名單（193、32、123、強中強、動能…）是網頁用當時的報價現算的，過去的算不回來。這支收盤後在 GitHub 開一個看不見的瀏覽器，
// 打開選股頁、讓網頁自己算好（stkBotCompute，跟畫面上看到的同一份），存成 tpex/bot-lists/YYYY-MM-DD.json（日期＝報價那一天）。
// 股期黑龍這類要剛收盤才讀得到、融資和隔日沖要晚上才更新，所以一天排好幾班，每一份名單留最後一次讀到的。
// 沒讀到的（來源擋住、還在讀）不當成 0 檔：用當天稍早存的那一份，都沒有就不列。
// 只存到半夜 12 點以前：過了半夜網站的報價換成「上一個交易日收盤」那份，沒有開高低，空方那幾份會少一大半。
// 隔日沖買超(811)、疑似主力融資買進(14) 的資料常常半夜以後才到，當天晚上讀到的其實是前一個交易日的（2026-12-27 例行檢查：12/23、12/24 都存錯）
// → late()：每一班最後（過了半夜也做）直接拿「那一天」的資料補這兩份；那天的還沒到就先不列，不要拿前一天的充數。
// 只讀網站：不送任何寫入，也擋掉會讓後端去抓行情的請求。
//
// 改了名單規則以後（2026-12-26）：最近一個交易日那份還是舊規則算的，下一個交易日「前一天」會跟網頁看到的對不起來。
// 週末用環境變數 REDO=名單名稱,名單名稱… 只重算那幾份（那一天要已經有存檔；其他份、讀不到的都不動）。平日開盤前、平日休市不行：
// 那時候網頁的「昨天、前天」已經往後挪一天（bladeRolled），刀劍空這幾份算出來不是收盤那天的。
//
// 用法：node scripts/bot_lists_mirror.js <data 分支的資料夾>；環境變數 SITE（網址）、REDO
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const SITE = process.env.SITE || 'https://tw-groups.judystock.workers.dev', KEEP = 15, WAIT_MS = 3 * 60e3;
const HEAVY = /^\/api\/(bars|bars1m|bars5range|bars1mrange|bars5ext|force-backfill|force5range|force1range|revenue-chart|warrant-mf|open-volume|hub|river-hit|extra-holder|chart-prefs)(\/|$)/;
const tpe = () => new Date(Date.now() + 8 * 3600e3).toISOString();

// 0 檔的名單，畫面上寫的字是「沒讀到」還是「真的沒有」（真的沒有寫「目前沒有」「這天沒有」）
const UNREAD = /讀取|載入|失敗|連不上|抓不到|查不到|擋住|看不出|才看得出|再試|還沒|四份名單/;
// 這一份能不能存：要是今天的報價、過了 14:00；held＝報價已經換成「上一個交易日收盤」那份（過了半夜、休市日）
function problem(got, now){
  if (!got || !/^\d{4}-\d{2}-\d{2}$/.test(got.date || '')) return '還沒有報價';
  const today = now.slice(0, 10), hm = now.slice(11, 16);
  if (got.held || got.date !== today) return '不是今天的報價（過了半夜或休市）';
  if (hm < '14:00') return '還沒收盤';
  if (!['b', 's'].every((k) => Array.isArray(got[k]) && got[k].filter((x) => x[1]).length >= 5)) return '讀到的名單太少';
  if (!got.b.concat(got.s).some((x) => x[1] && x[1].length)) return '全部都是 0 檔';
  return '';
}
function save(dir, got, now){
  const out = path.join(dir, 'tpex', 'bot-lists');
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, got.date + '.json'), lost = [];
  let old = {};
  try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_){}
  const side = (k) => got[k].map(([n, l]) => { if (l) return [n, l]; const was = (old[k] || []).find((x) => x[0] === n); lost.push(n + (was ? '（用稍早那份）' : '')); return was || null; }).filter(Boolean);
  fs.writeFileSync(file, JSON.stringify({ status: 'ok', date: got.date, at: now.slice(0, 16).replace('T', ' '), b: side('b'), s: side('s') }));
  fs.readdirSync(out).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().slice(0, -KEEP).forEach((f) => fs.unlinkSync(path.join(out, f)));
  return lost;
}
// 只重算 names 那幾份：回重算了幾份；報價不是「暫留上一個交易日收盤」、那一天沒有存檔 → 丟例外
function redo(dir, got, now, names){
  if (!got || !got.held || got.rolled || !/^\d{4}-\d{2}-\d{2}$/.test(got.date || '')) throw new Error('只有週末（報價停在上一個交易日收盤、名單基準還沒挪）才能重算');
  const file = path.join(dir, 'tpex', 'bot-lists', got.date + '.json'), old = JSON.parse(fs.readFileSync(file, 'utf8')), done = [];
  ['b', 's'].forEach((k) => {
    old[k] = (old[k] || []).map(([n, l]) => { const x = names.includes(n) && got[k].find((y) => y[0] === n); if (!x || !x[1]) return [n, l]; done.push(n + ' ' + l.length + '→' + x[1].length); return [n, x[1]]; });
  });
  old.redo = now.slice(0, 16).replace('T', ' ');
  if (done.length) fs.writeFileSync(file, JSON.stringify(old));
  return done;
}
const L811 = '隔日沖買超(811)', L14 = '疑似主力融資買進(14)';
async function late(dir, get, last = 3){
  const out = path.join(dir, 'tpex', 'bot-lists'), done = [];
  const put = (day, a, n, rows) => {   // rows：陣列＝換上去、null＝那天的還沒到（拿掉）、undefined＝這次讀不到（不動）
    const i = a.findIndex((x) => x[0] === n), was = i < 0 ? null : a[i][1].map((x) => x[0]).sort().join();
    if (rows === undefined || (rows ? was === rows.map((x) => x[0]).sort().join() : i < 0)) return;
    done.push(day + ' ' + n + ' ' + (i < 0 ? '沒有' : a[i][1].length) + '→' + (rows ? rows.length : '先不列'));
    if (!rows) a.splice(i, 1); else if (i < 0) a.push([n, rows]); else a[i] = [n, rows];
  };
  for (const f of (fs.existsSync(out) ? fs.readdirSync(out) : []).filter((x) => /^\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort().slice(-last)){
    const day = f.slice(0, 10), j = JSON.parse(fs.readFileSync(path.join(out, f), 'utf8')), n = done.length, list = (r) => r.map((x) => [String(x.code), String(x.name || '')]);
    let dt = null; try { dt = JSON.parse(fs.readFileSync(path.join(dir, 'tpex', 'daytrade', f), 'utf8')); } catch (_){}
    put(day, j.s, L811, dt && dt.date === day && Array.isArray(dt.rows) ? list(dt.rows) : null);
    const sc = await get('/api/screener?mup=500&mf=300&date=' + day).catch(() => null);   // 條件跟網頁的 HOME_MF_QS 一樣
    put(day, j.b, L14, !sc || sc.status !== 'ok' || sc.date !== day || !Array.isArray(sc.rows) || !sc.params || Number(sc.params.mf) !== 300 || Number(sc.params.mup) !== 500 ? undefined : sc.marginReady ? list(sc.rows) : null);
    if (done.length > n) fs.writeFileSync(path.join(out, f), JSON.stringify(j));
  }
  return done;
}
module.exports = { problem, save, redo, late, KEEP, UNREAD };

async function main(dir){
  const hm = tpe().slice(11, 16), names = String(process.env.REDO || '').split(',').map((x) => x.trim()).filter(Boolean);
  const fill = async () => console.log('補 811、14：' + ((await late(dir, async (u) => { const r = await fetch(SITE + u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; tw-groups)' }, signal: AbortSignal.timeout(30e3) }); return r.ok ? r.json() : null; })).join('、') || '不用補'));
  if (!names.length && hm < '14:00') { console.log('只在收盤後到半夜前存（現在 ' + hm + '）'); await fill(); return; }
  const browser = await chromium.launch(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {});
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await ctx.addInitScript(() => { try { localStorage.setItem('guideSeen', '1'); } catch (_){} });
  await ctx.route((u) => u.pathname.startsWith('/api/'), (r) => (r.request().method() !== 'GET' || HEAVY.test(new URL(r.request().url()).pathname) ? r.abort() : r.continue()));
  const page = await ctx.newPage();
  await page.goto(SITE + '/pick', { waitUntil: 'domcontentloaded', timeout: 90e3 });
  const until = Date.now() + WAIT_MS;
  let got = null, why = '還沒有報價', was = '';
  while (Date.now() < until){
    await page.waitForTimeout(5e3);
    got = await page.evaluate((unread) => {
      if (typeof lastData === 'undefined' || !lastData || !lastData.groups || lastData.mock) return null;
      STK.a.botAt = 0; STK.botLite = true;   // 跟選股頁同一份（不含要即時開盤量的那個）
      let o; try { o = stkBotCompute(); } finally { STK.botLite = false; }
      const cmd = {}; ['b', 's'].forEach((k) => STK_BOT_DEF[k].forEach(([n, c]) => { cmd[n] = c; }));
      const read = (n) => { const t = document.createElement('template'); t.innerHTML = cmd[n] ? botAnswerRaw(cmd[n]) || '' : ''; return !cmd[n] || !new RegExp(unread).test(t.content.textContent || ''); };
      const side = (a) => a.map(([n, m]) => [n, m && (m.size || read(n)) ? [...m].map(([c, nm]) => [c, nm]) : null]);   // null＝沒讀到
      return { date: String(lastData.quoteDate || ''), held: !!lastData.heldClose, rolled: bladeRolled(), b: side(o.b), s: side(o.s) };
    }, UNREAD.source).catch(() => null);
    why = names.length ? (got && names.every((n) => got.b.concat(got.s).some((x) => x[0] === n && x[1])) ? '' : '要重算的還沒讀到') : problem(got, tpe());
    if (names.length){   // 重算：同樣的內容讀到兩次才算數（資料一份一份進來，第一次可能還沒到齊）
      const now = why ? '' : JSON.stringify(got.b.concat(got.s).filter((x) => names.includes(x[0])));
      if (now && now === was) break;
      if (!why) why = '還沒有連續兩次讀到一樣的';
      was = now;
    }
    if (!why && got.b.concat(got.s).every((x) => x[1])) break;   // 全部讀到就不用再等
  }
  await browser.close();
  if (why){ console.log('這一班不存：' + why); if (!names.length) await fill(); return; }
  if (names.length){ console.log(got.date + ' 重算：' + redo(dir, got, tpe(), names).join('、')); return; }
  const lost = save(dir, got, tpe());
  console.log(got.date + ' 存好了：' + got.b.concat(got.s).filter((x) => x[1]).map(([n, l]) => n + ' ' + l.length).join('、') + (lost.length ? '；這次沒讀到：' + lost.join('、') : ''));
  await fill();
}
if (require.main === module) main(process.argv[2] || 'data').catch((e) => { console.error(e); process.exit(1); });
