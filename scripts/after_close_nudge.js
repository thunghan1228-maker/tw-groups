// 收盤後資料的「叫起來」（2026-12-30）。GitHub 自己的排程常常晚好幾個小時、有時整班跳過；原本靠外面另一個排程準時啟動，
// 那邊停擺就整晚沒跑（12/30 的分點主力、上櫃法人都沒抓）。改成這支自己看：哪一份「該有的那一天」還沒到，就把那個工作叫起來。
// 由 .github/workflows/after-close-nudge.yml 跑（「盤中自動開網頁記錄」跑完會叫它、自己也有排程）。下午四點以後被叫起來就一直看著：每 10 分鐘一輪，全部到齊才結束（KEEP）。
// 為什麼不靠一班一班叫：12/31 自己的排程整天沒跑，「盤中自動開網頁記錄」最後一班 21:00 就沒了，21:55 以後的上櫃融資、借券、收集派發都沒人叫。
// 只看、只叫：自己不抓任何網站的資料。測試：node scripts/after_close_nudge_check.js
'use strict';
const zlib = require('zlib');
const HOLIDAYS = new Set(require('../build/tw_holidays.js'));

const newest = (a) => (Array.isArray(a) ? a.slice().sort().pop() || '' : '');
// from＝台北時間幾點幾分以後「今天的」才該有；at(月份)＝看 data 分支的哪一個檔；day(內容)＝那份最新到哪一天（沒做完的回空字串＝還要再叫）
const JOBS = [
  { yml: 'tpex-data.yml', n: '上櫃三大法人', from: 1640, at: () => 'tpex/index.json', day: newest },
  { yml: 'tpex-quotes.yml', n: '上櫃日K', from: 1700, at: (d) => 'tpex/quotes/' + d.slice(0, 7) + '.json.gz', day: (j) => newest(Object.keys((j && j.days) || {})) },
  { yml: 'tpex-hedge.yml', n: '自營避險', from: 1730, at: () => 'tpex/dailytrade-index.json', day: newest },
  { yml: 'broker-main.yml', n: '分點主力', from: 1840, at: () => 'tpex/broker-main.json', day: (j) => (j && !j.pagesLeft && j.date) || '' },
  { yml: 'daytrade-brokers.yml', n: '隔日沖分點', from: 1850, at: () => 'tpex/daytrade-index.json', day: (j) => newest(j && j.dates), inputs: (d) => ({ days: d + ':' + d }) },
  { yml: 'gap-all.yml', n: '隔日沖全市場', from: 1910, at: () => 'tpex/daytrade-all-index.json', day: (j) => newest(((j && j.dates) || []).filter((d) => !(((j.left || {})[d] || 0) > 30))), after: 'daytrade-brokers.yml' },   // 等隔日沖名單先算好（漲 7% 以上的拿現成的）；少幾檔的不算沒到：多半是網頁本來就沒有
  { yml: 'broker-count.yml', n: '收集派發', from: 2000, at: () => 'tpex/broker-count.json', day: (j) => (j && j.date) || '', after: 'broker-main.yml', max: 12 },   // 要先有當天的分點主力（照那份的代號抓）
  { yml: 'tpex-margin.yml', n: '上櫃融資', from: 2155, at: () => 'tpex/margin-stock-index.json', day: newest },
  { yml: 'tpex-hedge.yml', n: '上櫃借券', from: 2230, at: () => 'tpex/sbl-stock-index.json', day: newest },
];
const KEEP = { from: 1600, to: 400, every: 10, hours: 5.3 };   // 幾點到幾點（台北）留著一直看、幾分鐘一輪、一次最多幾小時（GitHub 一個工作最多 6 小時；時間到還沒齊就叫下一班接著看）
const GAP = 25, MAX = 6, WINDOW = 12;   // 同一個工作：25 分鐘內跑過就先不叫；12 小時內最多叫 6 次（對方網站壞掉、颱風假臨時休市時不要一直叫）

const iso = (t) => new Date(t).toISOString().slice(0, 10);
const trading = (d) => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return w > 0 && w < 6 && !HOLIDAYS.has(d); };
function wantDay(now, from){   // 這一份現在應該要到哪一天：今天是交易日、時間也到了＝今天；不然＝前一個交易日
  const tw = now + 8 * 3600e3, d = new Date(tw), today = iso(tw), hm = d.getUTCHours() * 100 + d.getUTCMinutes();
  if (trading(today) && hm >= from) return today;
  let t = tw; do { t -= 86400e3; } while (!trading(iso(t))); return iso(t);
}
function decide(now, job, have, runs){   // → { go, why }。runs＝那個工作最近幾次的紀錄（新的在前）
  const want = wantDay(now, job.from);
  if (have >= want) return { go: false, want, why: '已經有 ' + have };
  if (runs.some((r) => r.status !== 'completed')) return { go: false, want, why: '正在跑' };
  const age = (r) => (now - Date.parse(r.run_started_at || r.created_at)) / 60e3;
  if (runs.some((r) => age(r) < GAP)) return { go: false, want, why: '剛跑過' };
  if (runs.filter((r) => r.event === 'workflow_dispatch' && age(r) < WINDOW * 60).length >= (job.max || MAX)) return { go: false, want, why: '已經叫了 ' + (job.max || MAX) + ' 次，先停' };
  return { go: true, want, why: '現在到 ' + (have || '（沒有）') + '，要 ' + want };
}
function stay(now, have){   // 還要不要留著看。have＝{ 名稱: 現在到哪一天 }：有一份還沒到、或今天晚一點才會有的，就要；四點以前、清晨四點以後不留
  const tw = now + 8 * 3600e3, d = new Date(tw), hm = d.getUTCHours() * 100 + d.getUTCMinutes();
  if (hm < KEEP.from && hm >= KEEP.to) return false;
  return JOBS.some((j) => (have[j.n] || '') < wantDay(now, j.from) || (hm >= KEEP.from && trading(iso(tw)) && hm < j.from));
}
async function round(){
  const repo = process.env.GITHUB_REPOSITORY, H = { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'after-close-nudge' }, api = 'https://api.github.com/repos/' + repo;
  const read = async (path) => { const r = await fetch(api + '/contents/' + path + '?ref=data', { headers: Object.assign({}, H, { Accept: 'application/vnd.github.raw+json' }) }); if (!r.ok) return null; const b = Buffer.from(await r.arrayBuffer()); return JSON.parse((b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b).toString('utf8')); };
  const now = Date.now(), done = {}, called = new Set(), got = {}; let bad = 0;
  for (const job of JOBS){
    try {
      const want = wantDay(now, job.from), have = job.day(await read(job.at(want))) || '';
      got[job.n] = have; if (have >= want) done[job.yml] = true;
      if (job.after && !done[job.after] && have < want){ console.log(job.n + '：等 ' + job.after + ' 先有'); continue; }
      const q = await fetch(api + '/actions/workflows/' + job.yml + '/runs?per_page=30', { headers: H }), runs = (await q.json()).workflow_runs || [], x = called.has(job.yml) ? { go: false, why: '這一輪叫過了' } : decide(now, job, have, runs);
      console.log(job.n + '：' + x.why + (x.go ? ' → 叫起來' : ''));
      if (!x.go) continue;
      const r = await fetch(api + '/actions/workflows/' + job.yml + '/dispatches', { method: 'POST', headers: H, body: JSON.stringify({ ref: 'main', inputs: job.inputs ? job.inputs(x.want) : {} }) });
      if (r.ok) called.add(job.yml); else { bad += 1; console.log('  叫不起來 HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200)); }
    } catch (e){ bad += 1; console.log(job.n + '：看不到狀態 ' + String(e).slice(0, 160)); }
  }
  return { have: got, dead: bad === JOBS.length };
}
async function main(){
  const t0 = Date.now(); let r, again;
  for (;;){
    console.log('── ' + new Date(Date.now() + 8 * 3600e3).toISOString().slice(5, 16).replace('T', ' ')); r = await round();
    again = stay(Date.now(), r.have); if (!again || !process.env.KEEP || Date.now() - t0 > KEEP.hours * 3600e3) break;
    await new Promise((ok) => setTimeout(ok, KEEP.every * 60e3));
  }
  if (again && process.env.KEEP){ const q = await fetch('https://api.github.com/repos/' + process.env.GITHUB_REPOSITORY + '/actions/workflows/after-close-nudge.yml/dispatches', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'after-close-nudge' }, body: JSON.stringify({ ref: 'main' }) }); console.log('還沒齊，叫下一班接著看 HTTP ' + q.status); }
  process.exitCode = r.dead ? 1 : 0;   // 一兩份看不到不算失敗（下一輪再看），全部看不到才算
}
module.exports = { JOBS, KEEP, wantDay, decide, newest, stay };
if (require.main === module) main();
