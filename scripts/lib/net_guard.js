// 檢查腳本的「不打正式站」保險（2026-12-25 使用者收到 Discord「請求量異常」的通知：一查是整套檢查每跑一次，
// 就對正式站送八千多個請求，其中兩支把 /api/bars/<代號> 當真的去問，一天跑十幾次就把一天的請求量吃掉大半）。
//
// 做法：每個 browser context 一開就先掛一條「全部都比對得到」的 route——Playwright 是後掛的先比對，所以腳本自己
// 有擋的照舊，只有「腳本沒擋、要送去正式站或後端」的才會掉到這裡。
//   NET_GUARD=block（內定）：在本機回空的（/api/ 回 {}，其他回 404），一個都不送出去。
//   NET_GUARD=cache：GET 先看本機存的那一份（內定 12 小時內有效），沒有才真的去問一次、存起來；
//                    會讓後端去訂閱、回補、花永豐額度的那幾條（bars、bars1m、force-backfill…）和所有非 GET 照樣擋。
//   NET_GUARD=count：照送、只記數（要量某一支到底送了多少時用）。NET_GUARD=off：完全不管。
// 結束時在 stderr 印一行：擋了幾個、真的送出去幾個、最多的是哪幾條。
// 用法：檢查腳本最上面 require('./lib/net_guard')；或 NODE_OPTIONS="--require <這個檔>" 掛在別的腳本上。
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const MODE = process.env.NET_GUARD || 'block';
const HOSTS = ['tw-groups.judystock.workers.dev', 'hanstock-production-b872.up.railway.app'];
const NEVER = /^\/api\/(bars|bars1m|bars5range|bars1mrange|bars5ext|force-backfill|force5range|force1range|revenue-chart|warrant-mf|open-volume|hub|river-hit|extra-holder|chart-prefs|usage)(\/|$)/;   // 有副作用或花額度的：cache 模式也不送（bars1d 是 /api/bars1d，不在這裡面）
const TTL = (+process.env.NET_GUARD_TTL_H || 12) * 3600e3, DIR = process.env.NET_GUARD_CACHE || path.join(os.tmpdir(), 'tw-groups-net-cache');
const blocked = {}, sent = {};
const keyOf = (u) => u.pathname.replace(/\/[0-9]{4}[0-9A-Z]{0,2}$/, '/<代號>').replace(/\/[^/]*\.(mp4|png|jpg|json|js|css|woff2?)$/, '/*.$1');
const note = (o, r, u) => { const k = r.request().method() + ' ' + keyOf(u); o[k] = (o[k] || 0) + 1; };
const empty = (u) => (u.pathname.startsWith('/api/') ? { status: 200, contentType: 'application/json', body: '{}' } : { status: 404, contentType: 'text/plain', body: '' });
const fileOf = (u) => { const q = [...u.searchParams.entries()].filter(([k, v]) => !(/^(_|t|ts|cb|v)$/.test(k) && /^\d{6,}$/.test(v))).sort().map((x) => x.join('=')).join('&');
  return path.join(DIR, crypto.createHash('sha1').update(u.host + u.pathname + '?' + q).digest('hex') + '.json'); };
async function onRoute(r){
  let u; try { u = new URL(r.request().url()); } catch (_){ return r.continue(); }
  if (!/^https?:$/.test(u.protocol) || !HOSTS.includes(u.host)) return r.continue();
  if (MODE === 'count'){ note(sent, r, u); return r.continue(); }
  if (MODE !== 'cache' || r.request().method() !== 'GET' || NEVER.test(u.pathname)){ note(blocked, r, u); return r.fulfill(empty(u)); }
  const f = fileOf(u);
  try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (Date.now() - j.at < TTL) return r.fulfill({ status: j.status, contentType: j.type, body: Buffer.from(j.body, 'base64') }); } catch (_){}
  note(sent, r, u);
  try { const res = await r.fetch(), body = await res.body(), type = res.headers()['content-type'] || 'application/json';
    if (res.status() === 200){ try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(f, JSON.stringify({ at: Date.now(), status: 200, type, body: body.toString('base64') })); } catch (_){} }
    return r.fulfill({ status: res.status(), contentType: type, body });
  } catch (_){ return r.fulfill(empty(u)); }
}
function patch(pw){
  for (const t of ['chromium', 'webkit', 'firefox']){
    const bt = pw && pw[t]; if (!bt || bt.__netGuard) continue; bt.__netGuard = 1;
    const launch = bt.launch.bind(bt);
    bt.launch = async (...a) => { const br = await launch(...a), nc = br.newContext.bind(br);
      br.newContext = async (...b) => { const c = await nc(...b); await c.route(() => true, onRoute); return c; };
      br.newPage = async (...b) => (await br.newContext(...b)).newPage();
      return br; };
  }
}
if (MODE !== 'off'){
  const seen = new Set();
  for (const from of [process.cwd(), path.join(__dirname, '..'), __dirname]){ let p = ''; try { p = require.resolve('playwright', { paths: [from] }); } catch (_){} if (p && !seen.has(p)){ seen.add(p); try { patch(require(p)); } catch (_){} } }
  try { patch(require('playwright')); } catch (_){}
  process.on('exit', () => { const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0] + ' ×' + x[1]).join('、');
    const nb = sum(blocked), ns = sum(sent); if (!nb && !ns && !process.env.NET_GUARD_OUT) return;
    const line = '[net_guard ' + MODE + '] ' + path.basename(process.argv[1] || '') + '：擋在本機 ' + nb + ' 個、送到正式站 ' + ns + ' 個' + (nb ? '｜擋：' + top(blocked) : '') + (ns ? '｜送：' + top(sent) : '');
    try { if (process.env.NET_GUARD_OUT) fs.appendFileSync(process.env.NET_GUARD_OUT, JSON.stringify({ script: path.basename(process.argv[1] || ''), part: process.env.PART || process.env.SECT || '', mode: MODE, blocked: nb, sent: ns, topBlocked: top(blocked), topSent: top(sent) }) + '\n'); else console.error(line); } catch (_){} });
}
module.exports = { MODE, HOSTS };
