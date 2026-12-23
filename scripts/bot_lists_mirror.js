// 機器人代碼名單每天存一份（2026-12-23 使用者：選股頁切「前一天」時，每一組都要有前一天的）。
//
// 機器人名單（193、32、123、強中強、動能…）是網頁用當時的報價現算的，過去的算不回來。這支收盤後在 GitHub 開一個看不見的瀏覽器，
// 打開選股頁、讓網頁自己算好（stkBotCompute，跟畫面上看到的同一份），存成 tpex/bot-lists/YYYY-MM-DD.json（日期＝報價那一天）。
// 股期黑龍這類要剛收盤才讀得到、融資和隔日沖要晚上才更新，所以一天排好幾班，每一份名單留最後一次讀到的。
// 沒讀到的（來源擋住、還在讀）不當成 0 檔：用當天稍早存的那一份，都沒有就不列。
// 只存到半夜 12 點以前：過了半夜網站的報價換成「上一個交易日收盤」那份，沒有開高低，空方那幾份會少一大半。
// 只讀網站：不送任何寫入，也擋掉會讓後端去抓行情的請求。
//
// 用法：node scripts/bot_lists_mirror.js <data 分支的資料夾>；環境變數 SITE（網址）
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
module.exports = { problem, save, KEEP, UNREAD };

async function main(dir){
  const hm = tpe().slice(11, 16);
  if (hm < '14:00') { console.log('只在收盤後到半夜前存（現在 ' + hm + '）'); return; }
  const browser = await chromium.launch(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {});
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, timezoneId: 'Asia/Taipei', locale: 'zh-TW' });
  await ctx.addInitScript(() => { try { localStorage.setItem('guideSeen', '1'); } catch (_){} });
  await ctx.route((u) => u.pathname.startsWith('/api/'), (r) => (r.request().method() !== 'GET' || HEAVY.test(new URL(r.request().url()).pathname) ? r.abort() : r.continue()));
  const page = await ctx.newPage();
  await page.goto(SITE + '/pick', { waitUntil: 'domcontentloaded', timeout: 90e3 });
  const until = Date.now() + WAIT_MS;
  let got = null, why = '還沒有報價';
  while (Date.now() < until){
    await page.waitForTimeout(5e3);
    got = await page.evaluate((unread) => {
      if (typeof lastData === 'undefined' || !lastData || !lastData.groups || lastData.mock) return null;
      STK.a.botAt = 0; STK.botLite = true;   // 跟選股頁同一份（不含要即時開盤量的那個）
      let o; try { o = stkBotCompute(); } finally { STK.botLite = false; }
      const cmd = {}; ['b', 's'].forEach((k) => STK_BOT_DEF[k].forEach(([n, c]) => { cmd[n] = c; }));
      const read = (n) => { const t = document.createElement('template'); t.innerHTML = cmd[n] ? botAnswerRaw(cmd[n]) || '' : ''; return !cmd[n] || !new RegExp(unread).test(t.content.textContent || ''); };
      const side = (a) => a.map(([n, m]) => [n, m && (m.size || read(n)) ? [...m].map(([c, nm]) => [c, nm]) : null]);   // null＝沒讀到
      return { date: String(lastData.quoteDate || ''), held: !!lastData.heldClose, b: side(o.b), s: side(o.s) };
    }, UNREAD.source).catch(() => null);
    why = problem(got, tpe());
    if (!why && got.b.concat(got.s).every((x) => x[1])) break;   // 全部讀到就不用再等
  }
  await browser.close();
  if (why){ console.log('這一班不存：' + why); return; }
  const lost = save(dir, got, tpe());
  console.log(got.date + ' 存好了：' + got.b.concat(got.s).filter((x) => x[1]).map(([n, l]) => n + ' ' + l.length).join('、') + (lost.length ? '；這次沒讀到：' + lost.join('、') : ''));
}
if (require.main === module) main(process.argv[2] || 'data').catch((e) => { console.error(e); process.exit(1); });
