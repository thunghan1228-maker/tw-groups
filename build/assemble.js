const fs = require('fs');
const path = require('path');

const draft = fs.readFileSync(path.join(__dirname, 'tw-groups-draft.html'), 'utf8');

const groupsMatch = draft.match(/const GROUPS = (\[[\s\S]*?\]);\nconst ALL_CODES/);
if (!groupsMatch) throw new Error('GROUPS literal not found in draft');
const groupsLiteral = groupsMatch[1];

let clientBody = fs.readFileSync(path.join(__dirname, 'client_body.html'), 'utf8');

// 版本戳記（台北時間，組裝當下）：頁面右上角顯示，/api/version 也回同一個字串；
// 前端切回頁面時比對，不一樣就重新載入（2026-09-25 使用者：iPhone 加到主畫面的網頁一直跑舊版）。
const BUILD_STAMP = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Taipei' });
if (!clientBody.includes('__BUILD_STAMP__')) throw new Error('__BUILD_STAMP__ placeholder not found in client_body.html');
clientBody = clientBody.split('__BUILD_STAMP__').join(BUILD_STAMP);

// 休市日（2026-12-25）：網頁、Worker 用同一份
const TW_HOLIDAY_LIST = require('./tw_holidays.js');
if (!clientBody.includes('__TW_HOLIDAYS__')) throw new Error('__TW_HOLIDAYS__ placeholder not found in client_body.html');
clientBody = clientBody.split('__TW_HOLIDAYS__').join(JSON.stringify(TW_HOLIDAY_LIST));

// 組成完整 HTML 文件：在 <style> 結束後補上 </head><body>，並在檔案最前面補齊 doctype/head 開頭
const styleCloseTag = '</style>';
const styleCloseIdx = clientBody.indexOf(styleCloseTag);
if (styleCloseIdx === -1) throw new Error('</style> not found');
const headPart = clientBody.slice(0, styleCloseIdx + styleCloseTag.length);
const bodyPart = clientBody.slice(styleCloseIdx + styleCloseTag.length);

const fullHtml =
  '<!DOCTYPE html>\n<html lang="zh-Hant">\n<head>\n' +
  '<meta charset="UTF-8">\n' +
  '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
  // 2026-10-24 使用者：iPad 字太小（整頁比例跟 iPhone 差不多）。平板上把 viewport 寬度縮成「螢幕寬 ÷ 倍率」，瀏覽器就會整頁等比放大
  // （視窗、下方導覽列、K線圖一起放大，media query／vw／vh 也都跟著新寬度算，不像 CSS zoom 會讓 vh 跑掉）。倍率存在這台裝置（localStorage tabletScale），
  // 預設 1.25；在「自訂」的列上用 ＋／－ 調。電腦、手機不動。
  '<script>(function(){var KEY="tabletScale",LV=[1,1.15,1.25,1.4,1.6],DEF=1.25;\n' +
  'function tablet(){try{if(Math.min(screen.width,screen.height)<700)return false;return matchMedia("(pointer:coarse)").matches||(navigator.maxTouchPoints>1&&/Macintosh/.test(navigator.userAgent));}catch(e){return false;}}\n' +
  'function get(){var v=NaN;try{v=parseFloat(localStorage.getItem(KEY));}catch(e){}return LV.indexOf(v)>=0?v:DEF;}\n' +
  'function apply(){var m=document.querySelector("meta[name=viewport]");if(!m)return;var sc=tablet()?get():1,c;\n' +
  'if(sc<=1)c="width=device-width, initial-scale=1";else{var a=Math.min(screen.width,screen.height),b=Math.max(screen.width,screen.height),land=matchMedia("(orientation: landscape)").matches;c="width="+Math.round((land?b:a)/sc);}\n' +
  'if(m.getAttribute("content")!==c)m.setAttribute("content",c);}\n' +
  'window.tabletScale={isTablet:tablet,get:get,step:function(d){var i=LV.indexOf(get())+d;i=Math.max(0,Math.min(LV.length-1,i));try{localStorage.setItem(KEY,String(LV[i]));}catch(e){}apply();}};\n' +
  // 2027-01-01：iPad 的 Safari 轉方向時先說「方向變了」，「寬度變了」（resize）有時慢很多才到、整頁就停在舊的排法。轉方向後 0.4 秒、1.2 秒各看一次：大小已經跟上次 resize 的時候不一樣，就自己補一個 resize（有收到的話大小一樣，什麼都不做）。
  'function size(){return innerWidth+"x"+innerHeight;}var seen=size();function late(){if(size()!==seen)window.dispatchEvent(new Event("resize"));}\n' +
  'apply();window.addEventListener("orientationchange",function(){setTimeout(apply,50);setTimeout(late,400);setTimeout(late,1200);});window.addEventListener("resize",function(){apply();seen=size();});})();</script>\n' +
  headPart +
  '\n</head>\n<body>' +
  bodyPart +
  '\n</body>\n</html>';

// 2026-12-26：Worker 把最後那一大段程式另外當檔案送（下面 serverTail 的 appSplit）。切的位置＝</style> 後面第一個 <script>，一直到最後一個 </script>。
// 樣式和那段程式中間（畫面那 5 萬多字）如果又多出一段 <script…>，會被一起切走、網頁就壞了 → 打包時先擋下來。
{
  const se = fullHtml.indexOf('</style>'), so = se < 0 ? -1 : fullHtml.indexOf('<script>', se);
  if (so < 0 || fullHtml.indexOf('<script', se) !== so || fullHtml.lastIndexOf('</script>') <= so) {
    throw new Error('網頁的樣式後面要直接接那一大段 <script>（中間的畫面不能再有別的 <script…>）；不然 Worker 切不出 /app.<版本>.js。');
  }
}

// HTML_PAGE 模板字面值裡面唯一需要保留的插值是 ${JSON.stringify(GROUPS)}；
// 先用佔位字串保護它，其餘內容全部視為純文字寫進模板字面值。
const PLACEHOLDER = '@@GROUPS_JSON@@';
// 送出去的網頁不帶註解（2026-12-26）：原始檔的說明照舊留著，見 build/strip_comments.js
const protectedHtml = require('./strip_comments.js').stripPage(fullHtml.split('${JSON.stringify(GROUPS)}').join(PLACEHOLDER), PLACEHOLDER);

// 模板字面值本體不含反引號或 ${，前面已驗證過；反斜線要跳脫，不然前端程式碼裡的正規表達式
// （\s、\d）放進模板字面值後會被當成跳脫序列吃掉，到了瀏覽器變成 s、d。
const templateBody = protectedHtml.replace(/\\/g, '\\\\').split(PLACEHOLDER).join('${JSON.stringify(GROUPS)}');

const serverPrelude = 'const BUILD_STAMP = ' + JSON.stringify(BUILD_STAMP) + ';\n' +
  'const TW_HOLIDAYS = new Set(' + JSON.stringify(TW_HOLIDAY_LIST) + ');\n' +
  'const GROUPS = ' + groupsLiteral + ';\n' +
  'const ALL_CODES = [...new Set(GROUPS.flatMap((g) => g.stocks.map((s) => s.code)))];\n\n' +
  'const HTML_PAGE = `' + templateBody + '`;\n\n';

const serverTail = `// 2026-12-26 再優化：網頁裡那一大段程式（4.5 MB）另外當一個檔案送：/app.<版本>.js，瀏覽器記一年（immutable）。
// 網頁本身（樣式＋畫面，約 190 KB）照舊每次都重新要、不快取（no-store），所以「看到的是不是最新版」跟以前完全一樣：
// 新版的網頁只會指到新版的程式檔。以前每開一個 K 線圖的小視窗、每開一次選股頁、看盤版面每一格，都是整份 1.5 MB 重抓一次。
// 規矩：(1) 程式檔的網址一定帶這一版的版本；別的版本的網址（剛部署那幾秒，網頁跟程式落在新舊不同的機器）不能回別版的程式，
// 回一小段「重新整理」的（no-store）。(2) 網頁原始檔 build/client_body.html 不用改，還是只有一段大程式；HTML_PAGE 也還是完整的一整頁
// （檢查腳本、教學錄影用）。(3) 拆不出來（找不到那一段）就照舊整頁送。
const APP_VER = BUILD_STAMP.split("-").join("").split(":").join("").split(" ").join("");
const APP_JS_PATH = "/app." + APP_VER + ".js";
// 程式檔沒載到（網路斷、剛好卡在換版）時：同一個視窗最多自己重新整理 3 次（隔 1、3、9 秒），還是不行就在最上面寫一行字，不要整頁沒反應。
// 記在 sessionStorage，鍵帶網址和「我是上一層的第幾個小視窗」——看盤版面好幾格同時載，各算各的。
const APP_RETRY_JS = "window.__appRetry=function(){var say=function(){try{var d=document.createElement('div');d.id='appRetryMsg';d.textContent='網頁程式沒有載到，請重新整理這一頁';d.style.cssText='position:fixed;left:0;right:0;top:0;z-index:2147483647;padding:14px;background:#b91c1c;color:#fff;font:16px sans-serif;text-align:center';(document.body||document.documentElement).appendChild(d);}catch(e){}};try{var fi='';try{var p=window.parent;if(p&&p!==window){for(var i=0;i<p.frames.length;i++){if(p.frames[i]===window){fi=String(i);break;}}}}catch(e){}var s=window.sessionStorage,k='appRetry|'+location.pathname+location.search+'|'+fi,now=Date.now(),n=+(s.getItem(k)||0),t=+(s.getItem(k+'|t')||0);if(!(now-t<60000))n=0;if(n>=3){say();return;}s.setItem(k,String(n+1));s.setItem(k+'|t',String(now));setTimeout(function(){location.reload();},[1000,3000,9000][n]);}catch(e){say();}};";
let appSplitMemo = null;
function appSplit() {
  if (appSplitMemo) return appSplitMemo;
  const styleEnd = HTML_PAGE.indexOf("</style>");
  const open = styleEnd < 0 ? -1 : HTML_PAGE.indexOf("<script>", styleEnd);
  const close = HTML_PAGE.lastIndexOf("</script>");
  if (open < 0 || close <= open) { appSplitMemo = { shell: HTML_PAGE, js: null, shellBytes: null, jsBytes: null }; return appSplitMemo; }
  let head = HTML_PAGE.slice(0, open);
  // 先講一聲等一下要用這個檔，瀏覽器一邊讀樣式一邊就開始抓
  const preload = '<link rel="preload" as="script" href="' + APP_JS_PATH + '">';
  const vp = head.indexOf('<meta name="viewport"'), vpEnd = vp < 0 ? -1 : head.indexOf(">", vp);
  if (vpEnd > 0) head = head.slice(0, vpEnd + 1) + "\\n" + preload + head.slice(vpEnd + 1);
  const tag = "<script>" + APP_RETRY_JS + "</script>\\n" + '<script src="' + APP_JS_PATH + '" onerror="__appRetry()"></script>';
  appSplitMemo = { shell: head + tag + HTML_PAGE.slice(close + 9), js: HTML_PAGE.slice(open + 8, close), shellBytes: null, jsBytes: null };
  return appSplitMemo;
}
// 轉成位元組只做一次記著（以前每開一次網頁就把四百多萬個字重轉一次，約 10～18 毫秒）。兩份分開轉：要網頁時只轉網頁那一份，程式檔等有人要才轉
function appShellBytes() { const s = appSplit(); if (!s.shellBytes) s.shellBytes = new TextEncoder().encode(s.shell); return s.shellBytes; }
function appJsBytes() { const s = appSplit(); if (s.js === null) return null; if (!s.jsBytes) s.jsBytes = new TextEncoder().encode(s.js); return s.jsBytes; }
function appJsResponse(request, url) {
  const bytes = url.pathname === APP_JS_PATH ? appJsBytes() : null;
  if (bytes === null) {
    // 別的版本的網址：不給別版的程式，叫網頁自己重新整理（拿到同一版的網頁和程式）
    return new Response("window.__appRetry&&window.__appRetry();", { headers: { "content-type": "text/javascript; charset=UTF-8", "cache-control": "no-store" } });
  }
  const headers = { "content-type": "text/javascript; charset=UTF-8", "cache-control": "public, max-age=31536000, immutable", "etag": '"' + APP_VER + '"' };
  const inm = request.headers.get("if-none-match") || "";
  if (inm.indexOf('"' + APP_VER + '"') >= 0) return new Response(null, { status: 304, headers });
  return new Response(bytes, { headers });
}

// 交易日（2026-12-25 例行檢查：好幾個地方只看星期幾，平日的休市日被當成有開盤）。ymd＝台北日期 YYYY-MM-DD
function twYmd(ms) { return new Date((ms === undefined ? Date.now() : ms) + 8 * 3600000).toISOString().slice(0, 10); }
function twIsTradingDay(ymd) { const wd = new Date(ymd + "T00:00:00Z").getUTCDay(); return wd !== 0 && wd !== 6 && !TW_HOLIDAYS.has(ymd); }
function twStepTradingDay(ymd, step) {   // step 1＝下一個交易日、-1＝前一個交易日（都不含 ymd）
  let t = Date.parse(ymd + "T00:00:00Z");
  do { t += step * 86400000; } while (!twIsTradingDay(new Date(t).toISOString().slice(0, 10)));
  return new Date(t).toISOString().slice(0, 10);
}
function twOnOrBeforeTradingDay(ymd) { return twIsTradingDay(ymd) ? ymd : twStepTradingDay(ymd, -1); }
const CHUNK_SIZE = 80;

// /api/groups 最近一份結果（2026-10-06 使用者：開盤時首頁報價要 10 幾秒，刀劍空、盤中333 一直顯示「還沒載入」）：
// 同一個 worker 執行環境裡 8 秒內再有人要（主畫面、釘選視窗、另一個螢幕、另一台電腦），直接給這一份，
// 不用每個視窗各自再去證交所抓一次。只存抓成功的結果；失敗不存。
// 2026-10-12（週一盤中實測）：每個請求幾乎都落在不同的執行環境，8 秒共用幾乎沒命中，/api/groups 每次都直接打證交所
// 499 檔（7 段），盤中要 2～15 秒。改成「先給舊的、背景抓新的」：30 秒內的結果直接回，超過 8 秒就在背景重抓
// （同一時間只抓一份）；首頁每 15 秒輪詢，拿到的報價最多晚一輪，但不用每次等證交所。
let groupsMemo = null;
let groupsInflight = null;
const GROUPS_MEMO_MS = 8000;
const GROUPS_STALE_MS = 30000;   // 超過 30 秒的舊資料就不給了，等這次抓完（首頁 15 秒輪詢，報價最多晚一輪）

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function fetchQuoteChunk(codes, timeoutMs) {
  const exCh = codes.flatMap((c) => [\`tse_\${c}.tw\`, \`otc_\${c}.tw\`]).join("|");
  const url = \`https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=\${exCh}&json=1&delay=0\`;
  // timeoutMs：重抓時才給（重抓有總時間上限，不能卡在一段一直不回的請求上）
  const ctrl = timeoutMs ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    // 2026-12-21：12/18 試過先拿證交所首頁 cookie 再問（?ck=1 A/B），週一 09:30 早盤各 120 次都失敗 3 次、帶 cookie 的反而慢一點 → 拿掉。
    // 早盤五檔偶爾空白是證交所擋，五檔路由已有重抓＋保留上一份
    const resp = await fetch(url, {
      headers: { Referer: "https://mis.twse.com.tw/stock/index.jsp", "User-Agent": "Mozilla/5.0 (compatible; tw-groups/1.0)" },
      signal: ctrl ? ctrl.signal : undefined
    });
    if (!resp.ok) throw new Error(\`TWSE API 回應錯誤: \${resp.status}\`);
    const data = await resp.json();
    return data.msgArray || [];
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// 證交所報價：先自己從 Cloudflare 打證交所；整批失敗（2026-10-06 使用者那邊整個早上首頁都抓不到）就改問
// HanStock 後端代抓（/api/hub/group-quotes，從 Railway 那台主機抓證交所），並且 20 秒內不再直接打證交所，
// 省得每個視窗每 4 秒重試又把證交所打得更兇。抓到的不到一半時，缺的也拿後端補。
let misDownUntil = 0;
const MIS_DOWN_MS = 20000;
async function fetchQuotes(codes) {
  return await useOfficialClose(await fetchLiveQuotes(codes));
}
async function fetchLiveQuotes(codes) {
  if (Date.now() >= misDownUntil) {
    let quotes;
    try {
      quotes = await fetchQuotesFromMis(codes);
    } catch (err) {
      misDownUntil = Date.now() + MIS_DOWN_MS;
      try { return await fetchQuotesFromBackend(codes); } catch (backendErr) { throw err; }
    }
    const meta = quotes.__meta || {};
    if ((meta.missing || 0) > codes.length / 2) {
      try { return mergeBackendQuotes(quotes, await fetchQuotesFromBackend(codes), codes); } catch (backendErr) { /* 後端也沒有就照原本的回 */ }
    }
    return quotes;
  }
  return await fetchQuotesFromBackend(codes);
}

// ---- 後端（HanStock／Railway）連不上時別讓 Worker 跟著慢（2026-11-10 後端掛了：Railway 每個請求空等 15 秒才回 502，
// 首頁 /api/groups 因為等後端的 session-close 變成 15 秒才回、首頁一直「資料讀取中」；台指期近月走後端代打也超過 live-bundle 的 7 秒上限，一直「暫時抓不到」）。
// 這幾個「後端只是備援／附加」的呼叫改成短逾時，失敗後 30 秒內直接略過（斷路器），Worker 自己的資料照常回。純轉送後端的路由（K 線、選股…）不受影響、照舊。
const HS_BASE = "https://hanstock-production-b872.up.railway.app";
const HS_BREAKER_MS = 30000;
// noBreaker：期貨報價／分K（2026-11-30）不看也不設「後端掛了 30 秒內略過」——後端代打期交所被擋回 502 是期交所的事，
// 別的後端路由出錯也不該把台指期、股期的永豐 Kbars 一起擋掉
async function hsFetchShort(path, init, timeoutMs, noBreaker) {
  if (!noBreaker && Date.now() < (globalThis.__hsDownUntil || 0)) throw new Error("後端暫時連不上（30 秒內略過）");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 4000);
  try {
    const r = await fetch(HS_BASE + path, Object.assign({}, init || {}, { signal: ctrl.signal }));
    if (noBreaker) return r;
    if (r.status === 502 || r.status === 503 || r.status === 504) globalThis.__hsDownUntil = Date.now() + HS_BREAKER_MS;
    else globalThis.__hsDownUntil = 0;
    return r;
  } catch (e) {
    if (!noBreaker) globalThis.__hsDownUntil = Date.now() + HS_BREAKER_MS;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// ---- 收盤後用官方收盤價（2026-12-22 使用者：例行檢查發現大約 700 檔有 4 檔收盤價差 0.07～0.65%）----
// 最後一盤沒有成交的冷門股，證交所即時報價沒有成交價，只能拿委買委賣中間價；官方收盤其實是最後一筆成交價。
// 官方日K 14:00～15:00 進後端後，「估的」價格（est：不是真的成交價）換成官方收盤（/api/hub/official-close，後端只讀資料庫）；
// 有真實成交價的一律不動（那就是收盤價），官方那份萬一有錯也不會動到大部分股票。
// 只換價格、漲跌、漲跌停旗標，加 off＝1；昨收（除權息參考價）、開高低、量照報價那份。後端沒有這個端點、連不上、還停在前一天：照原本的報價。
const OFFICIAL_CLOSE_MS = 2 * 60 * 1000, OFFICIAL_CLOSE_FAIL_MS = 30 * 1000;
let officialCloseMemo = { at: 0, ok: false, data: null };
async function fetchOfficialClose() {
  const memo = officialCloseMemo;
  if (Date.now() - memo.at < (memo.ok ? OFFICIAL_CLOSE_MS : OFFICIAL_CLOSE_FAIL_MS)) return memo.data;
  let data = null;
  try {
    if (Date.now() >= (globalThis.__hsDownUntil || 0)) {   // 後端剛連不上過就不等；自己逾時不算後端掛掉
      const resp = await fetch(HS_BASE + "/api/hub/official-close", {
        headers: { Accept: "application/json", "User-Agent": "tw-groups/1.0 (+https://tw-groups.judystock.workers.dev)" },
        cf: { cacheTtlByStatus: { "200-299": 120, "300-599": 0 }, cacheEverything: true },
        signal: AbortSignal.timeout(2000)   // 連內容一起算最多等 2 秒，卡住也不拖報價
      });
      const d = resp.ok ? await resp.json() : null;
      if (d && d.status === "ok" && d.date && d.closes) data = d;
    }
  } catch (e) { /* 拿不到就照原本的報價 */ }
  // 這次沒拿到：上一份好的留著用（日期不對的 useOfficialClose 會擋），不然價格會跳回中間價
  if (data || officialCloseMemo.at === memo.at) officialCloseMemo = { at: Date.now(), ok: !!data, data: data || memo.data };
  return officialCloseMemo.data;
}
// 2027-01-02 例行檢查：收盤後證交所即時那份的量停在 13:30，沒有盤後定價、零股，比官方日K 少 1%～8%（同一檔在清單、K 線圖、左上角報價三個數字）。
// 官方日K 進後端以後，看盤版面報價、自選股、大盤產業（只拿來看的那幾個）換成官方總量；首頁機器人的名單照舊不動
async function useOfficialVolume(quotes, day) {
  const tw = new Date(Date.now() + 8 * 3600000), today = tw.toISOString().slice(0, 10), d8 = String(day || "").replace(/-/g, "");
  const d = d8.length === 8 ? d8.slice(0, 4) + "-" + d8.slice(4, 6) + "-" + d8.slice(6, 8) : "";
  if (!d || d > today || (d === today && tw.getUTCHours() * 60 + tw.getUTCMinutes() < 13 * 60 + 35)) return quotes;
  const oc = await fetchOfficialClose();
  if (!oc || oc.date !== d || !oc.volumes) return quotes;
  for (const code of Object.keys(quotes)) {
    const q = quotes[code], v = Number(oc.volumes[code]);
    if (q && typeof q === "object" && v > 0 && !(q.day && q.day !== d)) q.volume = v;
  }
  return quotes;
}
// 2027-01-02 例行檢查：股票期貨收盤後的總量，期交所即時那份讀不到時是 Yahoo 的，比期交所每日行情少（最多少兩成）。
// 後端收到當天的每日行情（13:50 以後）才換成近月、日盤的官方口數；夜盤、盤中照舊。只有自選股、看盤版面那幾列帶 off=1，機器人 75 比量的照舊
async function useOfficialSfVolume(quotes) {
  const ymd = Object.keys(quotes).map((c) => (quotes[c].day && quotes[c].day.date) || "").sort().pop() || "";   // 最新那個日盤（YYYYMMDD）
  const tw = new Date(Date.now() + 8 * 3600000), today = tw.toISOString().slice(0, 10).replace(/-/g, "");
  if (ymd.length !== 8 || ymd > today || (ymd === today && tw.getUTCHours() * 60 + tw.getUTCMinutes() < 13 * 60 + 50)) return;
  const memo = (globalThis.__sfqOff = globalThis.__sfqOff || { at: 0, ms: 0, d: null });
  if (Date.now() - memo.at >= memo.ms) {
    memo.at = Date.now(); memo.ms = 60000;   // 還沒公布、讀不到：一分鐘後再問；已經有那天的：10 分鐘
    try {
      const r = await hsFetchShort("/api/hub/stock-futures-volumes", { headers: { Accept: "application/json", "User-Agent": "tw-groups/1.0" } }, 2500, true);
      const j = r.ok ? await r.json() : null;
      if (j && j.status === "ok" && j.date && j.volumes) { memo.d = j; if (j.date.replace(/-/g, "") === ymd) memo.ms = 600000; }
    } catch (e) { /* 讀不到就照原本的量 */ }
  }
  const d = memo.d;
  if (!d) return;
  const d8 = d.date.replace(/-/g, ""), mid = new Date(Date.parse(d.date.slice(0, 8) + "15T00:00:00Z")), wed = 15 + (3 - mid.getUTCDay() + 7) % 7;   // 第三個星期三＝結算日
  for (const cid of Object.keys(quotes)) {
    const q = quotes[cid].day, v = d.volumes[cid], sym = /^[A-Z]{3}([A-L])([0-9])-/.exec(String((q && q.symbol) || ""));
    if (!q || !v || !(v[1] > 0) || q.date !== d8) continue;
    const ym = String(v[0]);
    // 同一個月份才換：期交所的代號看得出月份；Yahoo 近一看不出來，結算日那天可能已經換到下個月，不換
    if (sym ? !(Number(ym.slice(4)) === sym[1].charCodeAt(0) - 64 && ym[3] === sym[2]) : ym === d8.slice(0, 6) && Number(d8.slice(6)) >= wed) continue;
    quotes[cid].day = Object.assign({}, q, { volume: v[1] });   // 另外複製一份：Yahoo 那份幾秒內大家共用，機器人 75 要看原本的量
  }
}
function twLimitPrices(prev) {   // 昨收推算漲停、跌停（±10% 後往內靠到升降單位），後端那條沒給漲跌停價時才用（只限一般股票）
  const tick = (p) => (p < 10 ? 0.01 : p < 50 ? 0.05 : p < 100 ? 0.1 : p < 500 ? 0.5 : p < 1000 ? 1 : 5);
  const up = prev * 1.1, down = prev * 0.9;
  return { up: Math.floor(up / tick(up) + 1e-9) * tick(up), down: Math.ceil(down / tick(down) - 1e-9) * tick(down) };
}
async function useOfficialClose(quotes) {
  const day = quotes && quotes.__meta ? quotes.__meta.quoteDate : null;
  const tw = new Date(Date.now() + 8 * 3600000), today = tw.toISOString().slice(0, 10);
  // 報價那天已經收盤：以前的日子（隔天凌晨、週末），或今天 13:35 以後
  if (!day || day > today || (day === today && tw.getUTCHours() * 60 + tw.getUTCMinutes() < 13 * 60 + 35)) return quotes;
  // 那一檔的報價也要是同一天的（停在前一天的，昨收不是今天的昨收）
  const est = Object.keys(quotes).filter((c) => quotes[c] && quotes[c].est && quotes[c].price !== null && quotes[c].day === day);
  if (!est.length) return quotes;
  const oc = await fetchOfficialClose();
  if (!oc || oc.date !== day) return quotes;
  for (const code of est) {
    const q = quotes[code], close = oc.closes[code], prev = q.prevClose > 0 ? q.prevClose : q.price - q.change;
    if (!(close > 0) || !(prev > 0)) continue;
    // 不在當天高低之間：官方那筆不可信。只看證交所那條的高低；後端那條可能是收盤撮合前的最後一盤，收盤價創新高、新低是正常的
    if ("limUp" in q && ((q.high > 0 && close > q.high + 1e-6) || (q.low > 0 && close < q.low - 1e-6))) continue;
    // 證交所那條有漲跌停價（沒有漲跌幅限制的是 NaN → 不標）；後端那條沒給，一般股票（4 碼、不是 0 開頭）才用 ±10% 算
    const lim = "limUp" in q ? { up: q.limUp, down: q.limDown } : /^[1-9]\\d{3}$/.test(code) ? twLimitPrices(prev) : { up: NaN, down: NaN };
    quotes[code] = Object.assign({}, q, {
      price: close, change: close - prev, changePercent: (close - prev) / prev * 100,
      high: q.high > 0 ? Math.max(q.high, close) : q.high, low: q.low > 0 ? Math.min(q.low, close) : q.low,
      limitUp: lim.up > 0 && close >= lim.up - 1e-6, limitDown: lim.down > 0 && close <= lim.down + 1e-6, off: 1, mid: null
    });
  }
  return quotes;
}

// 後端報價中心一次最多 600 檔（2026-10-12 族群表加「其他」後變 650 檔）：每 400 檔一批同時問，批次切法固定，後端各批各自共用快取
const BACKEND_QUOTE_BATCH = 400;
async function fetchBackendQuoteBatch(codes, signal) {
  const resp = await fetch("https://hanstock-production-b872.up.railway.app/api/hub/group-quotes?codes=" + encodeURIComponent(codes.join(",")), {
    headers: { Accept: "application/json", "User-Agent": "tw-groups/1.0 (+https://tw-groups.judystock.workers.dev)" },
    signal
  });
  if (!resp.ok) throw new Error("後端代抓 HTTP " + resp.status);
  const data = await resp.json();
  if (!data || data.status !== "ok" || !data.quotes) throw new Error("後端代抓格式不對");
  return data;
}

async function fetchQuotesFromBackend(codes, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 15000);
  let data = null;
  try {
    const batches = [];
    for (let i = 0; i < codes.length; i += BACKEND_QUOTE_BATCH) batches.push(codes.slice(i, i + BACKEND_QUOTE_BATCH));
    const parts = await Promise.all(batches.map((b) => fetchBackendQuoteBatch(b, ctrl.signal)));
    data = { status: "ok", quotes: {}, quoteDate: null, quoteTime: null, preopen: false };
    for (const part of parts) {
      Object.assign(data.quotes, part.quotes);
      if (part.preopen) data.preopen = true;   // 盤前撮合（08:30～09:00，2026-11-02 起；原本 08:40）：後端把 Shioaji 試撮價蓋上去的
      const stamp = (part.quoteDate || "") + " " + (part.quoteTime || "");
      if (stamp > (data.quoteDate || "") + " " + (data.quoteTime || "")) { data.quoteDate = part.quoteDate; data.quoteTime = part.quoteTime; }
    }
  } finally {
    clearTimeout(timer);
  }
  if (!data || data.status !== "ok" || !data.quotes) throw new Error("後端代抓格式不對");
  const quotes = {};
  for (const code of codes) {
    const q = data.quotes[code];
    quotes[code] = q && q.price > 0
      ? { name: q.name || undefined, price: q.price, open: q.open, high: q.high, low: q.low, prevClose: q.prevClose, change: q.change, changePercent: q.changePercent,
          limitUp: !!q.limitUp, limitDown: !!q.limitDown, volume: Number.isFinite(q.volume) ? q.volume : null,
          day: q.quoteDate || null, est: !!q.priceSource && q.priceSource !== "trade" && q.priceSource !== "tick" }   // est＝不是真的成交價（中間價、委買、漲跌停、開盤價…）
      : { price: null, change: 0, changePercent: 0 };
  }
  const missing = codes.filter((c) => quotes[c].price === null).length;
  Object.defineProperty(quotes, "__meta", {
    value: { quoteDate: data.quoteDate || null, quoteTime: data.quoteTime || null, missing, retried: 0, source: "backend", preopen: !!data.preopen },
    enumerable: false
  });
  return quotes;
}

// /api/groups 專用（2026-10-12 週一盤中實測）：Worker 自己打證交所 499 檔要 2～15 秒、偶爾一段整段缺（缺 161 檔），
// 證交所舊主機還會回落後 40～100 秒的資料。後端報價中心（HanStock #258）每檔留最新一筆、5 秒共用、30 秒內先給舊的
// 背景再抓，各執行環境都拿同一份。先問後端（4 秒），後端失敗或缺超過一成才走原本的（自己打證交所、再拿後端補）。
// 自選股、創高黑提醒要開高低，照舊用 fetchQuotes。
const GROUPS_FILL_MS = 2500;
async function fetchGroupQuotes(codes) {
  // 收盤後／盤前（台北時間平日 08:25～13:45 以外、週末）：後端快取放長了，但冷的時候重抓要 10 秒左右，
  // 晚上自己打證交所又常抓不回來（2026-10-12 晚上首頁報價一直等 20 秒），所以多等後端一點（12 秒）
  const tw = new Date(Date.now() + 8 * 3600000), minutes = tw.getUTCHours() * 60 + tw.getUTCMinutes();
  const inSession = twIsTradingDay(twYmd()) && minutes >= 8 * 60 + 25 && minutes <= 13 * 60 + 45;
  try {
    const quotes = await fetchQuotesFromBackend(codes, inSession ? 4000 : 12000);
    const lack = codes.filter((c) => quotes[c].price === null);
    // 2026-12-28（週一開盤實測）：證交所塞車（502、整段不回），後端手上有八成多的即時成交價、只缺沒訂逐筆的那一成多，
    // 以前缺超過一成就整批改打證交所，每次要等 13 秒多、抓回來的還是兩分鐘前的。盤中改成：手上有的先用，
    // 只拿缺的去問證交所、最多等 GROUPS_FILL_MS，等不到就先空著（檔數照樣交給前端標示），下一輪再補。
    if (lack.length > codes.length / 10 && lack.length <= codes.length / 2 && inSession && quotes.__meta.quoteDate === twYmd()) {
      let timer = null;
      const extra = await Promise.race([
        fetchQuotesFromMis(lack).catch(() => null),
        new Promise((resolve) => { timer = setTimeout(() => resolve(null), GROUPS_FILL_MS); })
      ]);
      clearTimeout(timer);
      const sameDay = extra && (extra.__meta || {}).quoteDate === quotes.__meta.quoteDate;   // 證交所那份還停在前一天的不混進來
      if (sameDay) for (const c of lack) if (extra[c].price !== null) quotes[c] = extra[c];
      quotes.__meta.missing = codes.filter((c) => quotes[c].price === null).length;
      quotes.__meta.source = "hub";
      return await useOfficialClose(quotes);
    }
    if (lack.length <= codes.length / 10) {
      quotes.__meta.source = "hub";      // 正常來源（前端不標示）；"backend" 留給證交所直連失敗時的備援
      return await useOfficialClose(quotes);
    }
  } catch (err) { /* 後端不行就自己打證交所 */ }
  return await fetchQuotes(codes);
}

function mergeBackendQuotes(quotes, backup, codes) {
  for (const code of codes) {
    if (quotes[code].price === null && backup[code] && backup[code].price !== null) quotes[code] = backup[code];
  }
  const meta = quotes.__meta || {};
  meta.missing = codes.filter((c) => quotes[c].price === null).length;
  meta.source = "mis+backend";
  // 證交所整批回空的（沒有日期）、全部由後端補：日期時間也用後端的
  if (!meta.quoteDate && backup.__meta && backup.__meta.quoteDate) { meta.quoteDate = backup.__meta.quoteDate; meta.quoteTime = backup.__meta.quoteTime; }
  return quotes;
}

async function fetchQuotesFromMis(codes) {
  const quotes = {};
  for (const code of codes) quotes[code] = { price: null, change: 0, changePercent: 0 };
  const chunks = chunk(codes, CHUNK_SIZE);
  // 2026-10-02 使用者回報某台電腦/api/groups一直502、其他台正常：查出來是TWSE那個公開查詢
  // API偶爾某一段（chunk）會failed，原本Promise.all只要有一段掛了就整個請求502，其他段明明
  // 有抓到的資料也一起被丟掉。改成允許個別段失敗：只要還有至少一段抓到，就用抓到的那些正常
  // 回（失敗那幾段的股票價格維持null，前端本來就會跳過不計入族群平均漲跌幅）；真的整批都失敗
  // 才維持原本502（連不上後端的提示要照舊出現）。
  // 2026-10-05：證交所偶爾整段不回（實測 /api/groups 60 秒都沒回應），第一輪每段最多等 8 秒，沒回的交給下面重抓
  const settled = await Promise.allSettled(chunks.map((c) => fetchQuoteChunk(c, 8000)));
  // 2026-10-05 使用者：兩台電腦「今天曾發動」一台 2 檔、一台 35 檔。35 檔那台列出來的全是族群表後半段
  // （第 4、5 段：光電、光學鏡頭、面板…）的股票：那兩段報價整段沒抓到，沒有價格就判斷不了還在不在發動，
  // 全被當成「已回落」。5 段同時打偶爾後面幾段會失敗或回空的；沒抓到的段落一段一段重抓（隔 0.3 秒、
  // 每段最多再 2 次、全部重抓最多 5 秒），還是沒有的才維持 null，並把沒價格的檔數交給前端標示。
  const results = settled.map((r) => (r.status === "fulfilled" ? r.value : null));
  const retryUntil = Date.now() + 5000;
  let retried = 0;
  for (let i = 0; i < chunks.length; i++) {
    for (let attempt = 0; attempt < 2 && !(results[i] && results[i].length) && Date.now() < retryUntil - 500; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      retried++;
      try {
        const again = await fetchQuoteChunk(chunks[i], Math.max(1000, retryUntil - Date.now()));
        if (again.length || !results[i]) results[i] = again;
      } catch (e) { /* 這段再試一次，還是不行就算了 */ }
    }
  }
  if (!results.some((r) => r !== null)) throw settled[0].reason;
  let quoteDate = "", quoteTime = "";
  for (const msgArray of results) {
    if (!msgArray) continue;
    for (const item of msgArray) {
      const code = item.c;
      // d／t＝這筆報價的日期（YYYYMMDD）／時間（HH:MM:SS）；取最新的一筆，讓頁面知道行情是不是今天盤中的
      // （醞釀／發動用來把盤中累積量換算成全天預估量；週末、假日行情停在上一個交易日就不換算）。
      const d = String(item.d || ""), t = String(item.t || "");
      if (/^\\d{8}$/.test(d) && (d > quoteDate || (d === quoteDate && t > quoteTime))) { quoteDate = d; quoteTime = t; }
      if (!code || !(code in quotes)) continue;
      // 股名（2026-10-05 自選股：族群表以外的股票也要有中文股名）；/api/groups 不會帶出去
      if (item.n) quotes[code].name = String(item.n).trim();
      // 價格一定要是正數才算有效：2026-10-04（週日）TWSE 回了一批 z／委買委賣是 0 的資料
      // （週末測試盤），0 被當成有效成交價算出 -100%、前端再推算漲跌就變 NaN。
      const pos = (v) => (Number.isFinite(v) && v > 0 ? v : NaN);
      const price = pos(parseFloat(item.z));
      const prevClose = pos(parseFloat(item.y));
      // z 是「這一盤」的成交價，這一盤沒成交就是 "-"；漲停鎖死的股票常常好幾盤沒成交，
      // 以前退回開盤價會讓漲停的股票一直顯示開盤那個漲幅（2026-09-23 尼克森漲停卻顯示 +4.79%）。
      // 沒成交時改用委買／委賣推算：漲停鎖死只剩委買（＝漲停價）、跌停鎖死只剩委賣（＝跌停價）、
      // 兩邊都有就取中價；開盤前 b/a 也都是 "-" 時才退回開盤價／昨收。
      const bids = String(item.b || "").split("_").map((v) => pos(parseFloat(v))).filter(Number.isFinite);
      const asks = String(item.a || "").split("_").map((v) => pos(parseFloat(v))).filter(Number.isFinite);
      const quotePrice = bids.length && !asks.length ? bids[0]
        : asks.length && !bids.length ? asks[0]
        : bids.length && asks.length ? (bids[0] + asks[0]) / 2
        : NaN;
      // 2026-10-15 天二科技跌停鎖死整個早上：這盤沒成交、委買委賣也全是 "-"，以前退回開盤價 156 顯示成 -4%（其實 146.5 跌停）。
      // 沒成交也沒委買委賣、但今天最低＝跌停價（或最高＝漲停價），幾乎一定是鎖在那個價，就用跌停／漲停價。
      const dayLow = pos(parseFloat(item.l)), dayHigh = pos(parseFloat(item.h));
      const upPx = pos(parseFloat(item.u)), downPx = pos(parseFloat(item.w));
      const lockedPrice = Number.isFinite(downPx) && Number.isFinite(dayLow) && Math.abs(dayLow - downPx) < 1e-6 ? downPx
        : Number.isFinite(upPx) && Number.isFinite(dayHigh) && Math.abs(dayHigh - upPx) < 1e-6 ? upPx : NaN;
      const fallbackPrice = Number.isFinite(lockedPrice) ? lockedPrice : (pos(parseFloat(item.o)) || pos(parseFloat(item.h)) || pos(parseFloat(item.l)) || prevClose);
      const finalPrice = Number.isFinite(price) ? price : Number.isFinite(quotePrice) ? quotePrice : fallbackPrice;
      if (Number.isFinite(finalPrice) && Number.isFinite(prevClose) && prevClose > 0) {
        // u／w＝當天漲停價／跌停價、v＝累積成交量（張）：盤中333 用來排除已經漲停買不到的股票、
        // 跌停放不到空的股票，以及成交量太小的冷門股。
        const limitUpPrice = parseFloat(item.u);
        const limitDownPrice = parseFloat(item.w);
        const volume = parseInt(item.v, 10);
        quotes[code] = {
          name: quotes[code].name,
          price: finalPrice,
          // 開盤價：創高黑選股 13:20 提醒用來判斷「收黑」（現價 < 開盤）；/api/groups 不會帶出去
          open: pos(parseFloat(item.o)),
          // 今天到目前的最高／最低、昨收（2026-10-06 日線圖盤中接上今天那根K棒用）；/api/groups 不會帶出去
          high: pos(parseFloat(item.h)),
          low: pos(parseFloat(item.l)),
          prevClose,
          change: finalPrice - prevClose,
          changePercent: (finalPrice - prevClose) / prevClose * 100,
          limitUp: Number.isFinite(limitUpPrice) && finalPrice >= limitUpPrice - 1e-6,
          limitDown: Number.isFinite(limitDownPrice) && finalPrice <= limitDownPrice + 1e-6,
          volume: Number.isFinite(volume) ? volume : null,
          // 這一檔的報價日、漲跌停價：收盤後換官方收盤用（useOfficialClose），各 API 不會帶出去
          day: /^\\d{8}$/.test(d) ? d.slice(0, 4) + "-" + d.slice(4, 6) + "-" + d.slice(6, 8) : null,
          limUp: limitUpPrice, limDown: limitDownPrice, est: !Number.isFinite(price),
          mid: !Number.isFinite(price) && bids.length && asks.length ? [bids[0], asks[0]] : null   // 價格是委買委賣取中間的（只有 /api/ic-quotes 帶出去）
        };
      }
    }
  }
  const missing = codes.filter((c) => quotes[c].price === null).length;
  Object.defineProperty(quotes, "__meta", {
    value: { quoteDate: quoteDate ? quoteDate.slice(0, 4) + "-" + quoteDate.slice(4, 6) + "-" + quoteDate.slice(6, 8) : null, quoteTime: quoteTime || null,
      missing, retried },
    enumerable: false
  });
  return quotes;
}

async function fetchSessionClose() {
  // 後端的「該不該顯示上一個交易日收盤」快照（休市日整天、交易日 08:45 前 held=true，附族群成員那天的
  // 日K收盤／漲跌／成交量／漲跌停）。邊緣快取 2 分鐘；抓不到或格式不對就回 null，/api/groups 照舊用即時報價。
  const resp = await hsFetchShort("/api/hub/session-close", {
    headers: { Accept: "application/json", "User-Agent": "tw-groups/1.0 (+https://tw-groups.judystock.workers.dev)" },
    cf: { cacheTtl: 120, cacheEverything: true }
  }, 4000);
  if (!resp.ok) return null;
  const data = await resp.json();
  return data && data.status === "ok" ? data : null;
}

async function buildGroupsBody() {
  // 休市日（週末、假日）與交易日 08:45 前，後端 session-close 說要暫留（held）時，用上一個交易日的
  // 日K收盤取代 TWSE 即時報價：2026-10-04（週日）TWSE 跑測試盤，即時報價不是 0 就是測試用的假價
  // （鴻海 276 漲停），首頁跟盤中333／刀劍空／醞釀發動全跟著亂。快照裡沒有的股票照舊用即時報價；
  // 快照抓不到就整個照舊；TWSE 整批失敗但有暫留快照時照樣回資料。
  const [quotesResult, sessionResult] = await Promise.allSettled([fetchGroupQuotes(ALL_CODES), fetchSessionClose()]);
  const sessionClose = sessionResult.status === "fulfilled" ? sessionResult.value : null;
  const held = !!(sessionClose && sessionClose.held && sessionClose.session && sessionClose.stocks);
  const closedToday = !!(sessionClose && sessionClose.tradingDay === false && sessionClose.today);
  if (closedToday) TW_HOLIDAYS.add(sessionClose.today);   // 表上沒有的颱風假：後端補了就跟著當休市日
  if (quotesResult.status === "rejected" && !held) throw quotesResult.reason;
  const quotes = quotesResult.status === "fulfilled" ? quotesResult.value : {};
  const closeOf = (code) => {
    const c = held ? sessionClose.stocks[code] : null;
    return c && Number.isFinite(c.close) && c.close > 0 && Number.isFinite(c.pct) ? c : null;
  };
  // 盤前撮合（09:00 以前）：證交所／後端給的量是 0（還沒有成交），當成不知道（null），各名單的成交量門檻才不會把所有股票擋掉
  const metaEarly = (quotes && quotes.__meta) || {};
  const preOpenClock = !held && !!metaEarly.quoteTime && String(metaEarly.quoteTime) < "09:00:00";
  const volOf = (v) => (preOpenClock && !v ? null : (v ?? null));
  const groups = GROUPS.map((g) => {
    const stocks = g.stocks.map((s) => {
      const c = closeOf(s.code);
      if (c) {
        // 漲跌幅自己算、不用 c.pct（只有兩位小數）：網頁的「漲跌」是用現價和漲跌幅反推的，兩位小數會差 0.01～0.03 元
        // 開高低（2026-12-26 後端 session-close 補的）：休市日空族群必殺(193) 的 ⚔️（現價不高於開盤價的比例）、終點戰法空(283) 的盤中最高才算得出來，跟收盤當天看到的一樣；舊快取沒有就是 null
        const px = (v) => (Number.isFinite(v) && v > 0 ? v : null);
        return { code: s.code, name: s.name, price: c.close, changePercent: c.prevClose > 0 ? (c.close / c.prevClose - 1) * 100 : c.pct, limitUp: !!c.limitUp, limitDown: !!c.limitDown, volume: Number.isFinite(c.volume) ? c.volume : null,
          high: px(c.high), open: px(c.open), low: px(c.low) };
      }
      return {
        code: s.code,
        name: s.name,
        price: quotes[s.code]?.price ?? null,
        changePercent: quotes[s.code]?.changePercent ?? 0,
        limitUp: quotes[s.code]?.limitUp ?? false,
        limitDown: quotes[s.code]?.limitDown ?? false,
        volume: volOf(quotes[s.code]?.volume),
        // 今天到目前的最高價（2026-10-16 首頁終點戰法空(283)：盤中曾漲到 5% 以上的才列）；後端代抓那條 2026-12-26 起也有，盤前是 null
        high: Number.isFinite(quotes[s.code]?.high) ? quotes[s.code].high : null,
        // 開盤價、今天到目前的最低價（2026-10-23 使用者：盤中落底訊號／回檔警示要用今天那根暫時的日K：開高低現價＋累計量）
        open: Number.isFinite(quotes[s.code]?.open) ? quotes[s.code].open : null,
        low: Number.isFinite(quotes[s.code]?.low) ? quotes[s.code].low : null,
        off: quotes[s.code]?.off   // 1＝收盤後換成官方收盤價的（前端：鎖漲跌停沿用、發動提醒不套用）；其他沒有這一欄
      };
    });
    const valid = stocks.filter((s) => s.price !== null);
    const avgChange = valid.length ? valid.reduce((sum, s) => sum + s.changePercent, 0) / valid.length : 0;
    return { name: g.name, avgChange, stocks };
  });
  const meta = (quotes && quotes.__meta) || {};
  const body = JSON.stringify({
    groups,
    quoteDate: held ? sessionClose.session : (meta.quoteDate || null),
    quoteTime: held ? "13:30:00" : (meta.quoteTime || null),
    heldClose: held ? { session: sessionClose.session, today: sessionClose.today || null, closed: closedToday } : null,
    // 這次重抓後還是沒有報價的檔數（休市暫留收盤時不算）；前端多到不正常會標示
    quoteMissing: held ? 0 : (meta.missing || 0),
    // 報價來源：hub＝後端報價中心（正常）、mis＝這裡直接抓證交所、backend＝直連失敗改後端代抓、mis+backend＝缺的拿後端補
    quoteSource: held ? "close" : (meta.source || "mis"),
    // 盤前撮合（2026-10-22 使用者：用即時價選股的功能從盤前試撮（08:30 起，原本 08:40）就開始算）：後端試撮資料夠多時不再暫留昨收（held=false），
    // 報價是試算價（沒有成交量），前端各名單照盤中的邏輯算；用前一天收盤資料選股的功能不受影響
    preopen: !held && !!meta.preopen
  });
  return body;
}

// 2026-11-12 使用者：手機收盤後打開首頁一直「資料讀取中」——邊緣快取每個機房各一份、只放 10 分鐘，過期後第一個打開的人要等
// Worker 重抓證交所（晚上常 15 秒以上）。收盤後（平日 08:25～13:50 以外）另外把整份存進 KV（全球共用一份），
// 排程每 15 分鐘在收盤後重抓一次放進去；首頁邊緣快取沒中就先拿 KV 這份（20 分鐘內的才算），不用等證交所。
const GROUPS_KV_KEY = "groups-offhours";
const GROUPS_KV_MAX_AGE_MS = 20 * 60 * 1000;
function groupsOffHoursNow() {
  const tw = new Date(Date.now() + 8 * 3600000), hm = tw.getUTCHours() * 100 + tw.getUTCMinutes();
  return !(twIsTradingDay(twYmd()) && hm >= 825 && hm <= 1350);
}
async function groupsKvGet(env) {
  if (!env || !env.USAGE_KV || !env.USAGE_KV.getWithMetadata) return null;
  const r = await env.USAGE_KV.getWithMetadata(GROUPS_KV_KEY);
  const at = r && r.metadata ? Number(r.metadata.at) : 0;
  if (!r || !r.value || !at || Date.now() - at > GROUPS_KV_MAX_AGE_MS) return null;
  return { body: r.value, at };
}
async function groupsKvPut(env, body) {
  if (!env || !env.USAGE_KV || !body) return;
  await env.USAGE_KV.put(GROUPS_KV_KEY, body, { metadata: { at: Date.now() }, expirationTtl: 86400 });
}

function refreshGroups() {
  if (!groupsInflight) {
    groupsInflight = buildGroupsBody()
      .then((body) => { groupsMemo = { at: Date.now(), body }; return body; })
      .finally(() => { groupsInflight = null; });
  }
  return groupsInflight;
}

// 個股問診「今天在漲／跌什麼」（2026-10-12 使用者：照老師問診的「今天在漲什麼」，盤中十點後大漲大跌的股票問診有新的資料）：
// Yahoo 股市個股新聞 RSS（各家媒體轉載）＋鉅亨（代號、股名兩種關鍵字：新聞、公司公告；「盤中速報」只是報價不列）＋Google 新聞
// （近 2 天；Google 常擋 Cloudflare 回 503，抓不到就算了）。都只留標題有股名的（公告除外）。
// 同一則新聞多家轉載只留一則；每檔 10 分鐘快取（同一個執行環境）。
const moveNewsCache = new Map();
const MOVE_NEWS_MS = 10 * 60 * 1000;
function xmlText(v) {
  return String(v || "").replace(/<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
}
function rssItems(xml) {
  const out = [];
  for (const m of xml.matchAll(/<item>([\\s\\S]*?)<\\/item>/g)) {
    const pick = (tag) => { const r = m[1].match(new RegExp("<" + tag + "[^>]*>([\\\\s\\\\S]*?)</" + tag + ">")); return r ? xmlText(r[1]) : ""; };
    out.push({ title: pick("title"), link: pick("link"), time: Date.parse(pick("pubDate")), source: pick("source") });
  }
  return out;
}
// 2026-12-11 例行檢查：沒開過的執行環境要等最慢的那一家（Google 新聞常 503、要等 5～10 秒）→ 每一家最多等 2.5 秒、
// 組好的結果放 Cloudflare 機房共用快取（10 分鐘；有哪一家沒抓到就 60 秒），別的執行環境不用再等一次
const MOVE_NEWS_ERR_MS = 60 * 1000;
const MOVE_NEWS_UPSTREAM_MS = 2500;
async function fetchMoveNews(code, name, ctx, origin) {
  const key = code + "|" + name;
  const hit = moveNewsCache.get(key);
  if (hit && Date.now() - hit.at < (hit.ttl || MOVE_NEWS_MS)) return hit.data;
  const edgeOn = typeof caches !== "undefined" && caches.default && origin;
  const edgeKey = new Request((origin || "https://edge-cache.local") + "/__edge/move-news/" + encodeURIComponent(code) + "?name=" + encodeURIComponent(name));   // 用自己網域當鑰匙（跟 groups 一樣，正式站實測會中）
  if (edgeOn) {
    try {
      const hitE = await caches.default.match(edgeKey);
      const ttlE = hitE ? Number(hitE.headers.get("x-ttl-ms") || 0) : 0;
      if (hitE && Date.now() - Number(hitE.headers.get("x-built-at") || 0) < ttlE) {
        const dataE = await hitE.json();
        if (dataE && dataE.status === "ok") return dataE;
      }
    } catch (eE) { /* 讀不到快取就照常抓 */ }
  }
  const since = Date.now() - 3 * 86400000;
  const base = name.replace(/-(KY|創|DR)$/i, "");
  const items = [], errors = [];
  const named = (title) => !!base && title.includes(base);
  const yahoo = async () => {
    const res = await fetch("https://tw.stock.yahoo.com/rss?s=" + encodeURIComponent(code), { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(MOVE_NEWS_UPSTREAM_MS) });
    if (!res.ok) throw new Error("Yahoo 股市 HTTP " + res.status);
    for (const x of rssItems(await res.text())) {
      if (!named(x.title) || !(x.time >= since)) continue;
      items.push({ title: x.title, source: "Yahoo股市", time: new Date(x.time).toISOString(), url: x.link, kind: "news" });
    }
  };
  const google = async () => {
    const q = encodeURIComponent('"' + base + '" when:2d');
    const res = await fetch("https://news.google.com/rss/search?q=" + q + "&hl=zh-TW&gl=TW&ceid=TW:zh-Hant", { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(MOVE_NEWS_UPSTREAM_MS) });
    if (!res.ok) throw new Error("Google 新聞 HTTP " + res.status);
    for (const x of rssItems(await res.text())) {
      let title = x.title;
      if (x.source && title.endsWith(" - " + x.source)) title = title.slice(0, -(x.source.length + 3));
      if (!named(title) || !(x.time >= since)) continue;
      items.push({ title, source: x.source || "Google 新聞", time: new Date(x.time).toISOString(), url: x.link, kind: "news" });
    }
  };
  const seenIds = new Set();
  const cnyes = async (q, needName) => {
    const res = await fetch("https://ess.api.cnyes.com/ess/api/v1/news/keyword?q=" + encodeURIComponent(q) + "&limit=30&page=1", { signal: AbortSignal.timeout(MOVE_NEWS_UPSTREAM_MS) });
    if (!res.ok) throw new Error("鉅亨 HTTP " + res.status);
    const body = await res.json();
    for (const it of (body && body.data && body.data.items) || []) {
      const t = Number(it.publishAt) * 1000;
      const title = String(it.title || "").replace(/<\\/?mark>/g, "");
      if (!(t >= since) || /^盤中速報/.test(title) || seenIds.has(it.newsId)) continue;
      const notice = (it.category || []).some((c) => c && c.name === "台股公告");
      if (needName && !notice && !named(title)) continue;
      seenIds.add(it.newsId);
      items.push({ title, source: notice ? "公司公告" : "鉅亨", time: new Date(t).toISOString(), url: "https://news.cnyes.com/news/id/" + it.newsId, kind: notice ? "notice" : "news" });
    }
  };
  const jobs = [["Yahoo 股市", yahoo], ["Google 新聞", google], ["鉅亨", () => cnyes(code, false)]];
  if (base) jobs.push(["鉅亨", () => cnyes(base, true)]);
  // 2026-12-11 例行檢查：哪一家逾時（2.5 秒）或失敗就記在 errors，其他家照用
  const settled = await Promise.allSettled(jobs.map(([, fn]) => fn()));
  settled.forEach((r, i) => {
    if (r.status !== "rejected") return;
    const e = r.reason;
    errors.push(e && (e.name === "TimeoutError" || e.name === "AbortError") ? jobs[i][0] + " 逾時" : String((e && e.message) || e));
  });
  const seen = new Set();
  // 同一則公告 Yahoo 也會轉載：先看公告，留公告那一則
  const out = items.sort((a, b) => ((a.kind === "notice") !== (b.kind === "notice") ? (a.kind === "notice" ? -1 : 1) : a.time < b.time ? 1 : -1)).filter((x) => {
    const k = x.title.replace(/[\\s\\p{P}\\p{S}]/gu, "").slice(0, 24);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  // 公司公告一定留（澄清報導、重大訊息）；新聞最多 12 則
  const kept = out.filter((x) => x.kind === "notice").slice(0, 5).concat(out.filter((x) => x.kind !== "notice").slice(0, 12))
    .sort((a, b) => (a.time < b.time ? 1 : -1));
  const data = { status: "ok", code, name, items: kept, errors, at: new Date().toISOString() };
  const ttl = errors.length ? MOVE_NEWS_ERR_MS : MOVE_NEWS_MS;   // 2026-12-11 例行檢查：有哪一家沒抓到，1 分鐘後再試
  if (moveNewsCache.size > 300) moveNewsCache.delete(moveNewsCache.keys().next().value);
  moveNewsCache.set(key, { at: Date.now(), ttl, data });
  if (edgeOn) {
    const put = caches.default.put(edgeKey, new Response(JSON.stringify(data), { headers: { "content-type": "application/json", "x-built-at": String(Date.now()), "x-ttl-ms": String(ttl), "cache-control": "public, max-age=" + Math.round(ttl / 1000) } })).catch(() => {});
    if (ctx && ctx.waitUntil) ctx.waitUntil(put);
  }
  return data;
}

// 均線分數排行／前二十名常客的快取秒數：沒指定日期、或指定的是今天（台北）＝可能是盤中即時，30 秒；回看舊日期的歷史資料 5 分鐘
function maLiveTtl(url) {
  const date = url.searchParams.get("date");
  return !date || date === new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10) ? 30 : 300;
}

// 期交所 MIS（臺指期）：2026-10-29 使用者要台指期近月的 K 線圖（日線、5 分、1 分）。getQuoteList 找近月合約、getChartData1M 給今天日盤的 1 分K；
// 同一份資料短時間內共用（globalThis 存活在同一個 isolate 裡），不每個瀏覽器都打一次期交所
async function txfMis(endpoint, body, ttlMs, opts) {
  const cache = (globalThis.__txfMis = globalThis.__txfMis || {});
  const key = endpoint + JSON.stringify(body);
  const hit = cache[key];
  if (hit && Date.now() - hit.at < ttlMs) return hit.data;
  // 2026-12-21 使用者（台指期近月 5 分K、走勢圖的 K 線圖開很慢）：呼叫端給 staleMs 的（K 線圖找近月合約代號那一次），手上那份還沒舊過 staleMs 就先用、
  // 背景再抓新的（同一份同時只抓一次），整張圖不用先多等一趟後端；沒有那份、或太舊才照常等
  //（背景更新要靠 ctx.waitUntil 才會做完，沒有 ctx 就照常等；記開始時間，萬一那一趟被取消，20 秒後還能再開）
  if (opts && opts.staleMs && opts.ctx && opts.ctx.waitUntil && hit && Date.now() - hit.at < opts.staleMs) {
    const bg = (globalThis.__txfMisBg = globalThis.__txfMisBg || {});
    if (!(bg[key] && Date.now() - bg[key] < 20000)) {
      const tok = bg[key] = Date.now();
      opts.ctx.waitUntil(txfMis(endpoint, body, 0, Object.assign({}, opts, { staleMs: 0 })).catch(() => {}).then(() => { if (bg[key] === tok) delete bg[key]; }));
    }
    return hit.data;
  }
  // 2026-11-30 使用者：台積電期 5 分／1 分切不過去——其實是太慢（每個 Worker 都先直打期交所被擋 3 次才換後端，5～8 秒）。
  // backendFirst：先請後端代打（期交所從 10/30 起一直擋 Worker），後端也不行才直打
  // 2026-12-03 使用者：台指期近月報價慢。期交所連後端也擋（後端回 502／520）時，每次都先白等後端失敗兩次（1～3 秒、也白吃 Railway）才走 Yahoo／永豐備援：
  // 後端回 5xx 就 60 秒內不再請後端代打期交所，直接讓呼叫端走備援
  const beBad = Date.now() < (globalThis.__txfMisBeBadUntil || 0);
  const markBe = (r) => { if (r && r.status >= 500) globalThis.__txfMisBeBadUntil = Date.now() + 60000; };
  let beNo = 0;   // 2026-12-11：後端回 4xx（不代打這個商品，例：微型台指在後端新版上線前回 422）→ 下面不再用同一個網址問第二次
  if (opts && opts.backendFirst && !beBad && (endpoint === "getQuoteList" || endpoint === "getChartData1M")) {
    try {
      const hsPath0 = endpoint === "getChartData1M"
        ? "/api/hub/txf-mis-chart?symbol=" + encodeURIComponent(String(body.SymbolID || ""))
        : "/api/hub/txf-mis?market=" + encodeURIComponent(String(body.MarketType || "0")) + (body.CID && body.CID !== "TXF" ? "&cid=" + encodeURIComponent(String(body.CID)) + (body.KindID ? "&kind=" + encodeURIComponent(String(body.KindID)) : "") : "");
      // 2026-11-30：cf.cacheTtl 0 會讓 Cloudflare 把回應存起來、後端出錯（502）時回存著的舊那份（17:57 卡住）；不設 cf、網址加時間戳，保證每次都是新的
      const r0 = await hsFetchShort(hsPath0 + "&_=" + Date.now(), { headers: { Accept: "application/json", "User-Agent": "tw-groups/1.0" } }, 5000, true);
      markBe(r0);
      if (r0.ok) {
        const data0 = await r0.json();
        cache[key] = { at: Date.now(), data: data0 };
        return data0;
      }
      if (r0.status >= 400 && r0.status < 500) beNo = r0.status;
    } catch (e0) { /* 後端也不行才往下直打 */ }
  }
  // 2026-10-30 09:13 使用者截圖：日盤開盤後 Worker 打期交所一直回 HTTP 520（同一時間從別的地方打都正常）——換兩種標頭輪流試最多 3 次，
  // 還是失敗就用 2 分鐘內的舊資料；錯誤訊息帶上期交所回的前 80 個字，方便看是被擋還是掛了
  const heads = [
    { "content-type": "application/json", origin: "https://mis.taifex.com.tw", referer: "https://mis.taifex.com.tw/futures/", "user-agent": "Mozilla/5.0" },
    { "content-type": "application/json;charset=UTF-8", accept: "application/json, text/plain, */*", "accept-language": "zh-TW,zh;q=0.9", origin: "https://mis.taifex.com.tw", referer: "https://mis.taifex.com.tw/futures/",
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36" }
  ];
  let lastErr = null;
  // 2026-11-05：期交所直打從 10/30 起一直回 520，每次都白白試 3 次（含等待約 3 秒）才換後端代打，txf-live 一次要 9 秒、還多吃好幾個子請求。
  // 3 次都失敗後 10 分鐘內先不直打、直接走後端代打；過了 10 分鐘再試一輪（直打恢復了就用回直打）
  // 2026-11-30 18:00：後端也被期交所擋了以後，Worker 直打期交所回 200、內容卻卡在 17:57（舊資料當新的，台指期、三檔股期都不動）。
  // 直打從 10/30 起本來就不能用，關掉；後端代打失敗就讓呼叫端走 Yahoo 備援（2026-12-11 起期貨不再用永豐 Kbars）
  const directOk = false && Date.now() >= (globalThis.__txfDirectBadUntil || 0);
  for (let i = 0; directOk && i < 3; i++) {
    try {
      const r = await fetch("https://mis.taifex.com.tw/futures/api/" + endpoint, { method: "POST", headers: heads[i % 2], body: JSON.stringify(body), cf: { cacheTtl: 0 } });
      if (!r.ok) {
        const t = (await r.text().catch(() => "")).split(String.fromCharCode(10)).join(" ").slice(0, 80);
        throw new Error("期交所 HTTP " + r.status + (t ? "：" + t : ""));
      }
      const data = await r.json();
      cache[key] = { at: Date.now(), data };
      globalThis.__txfDirectBadUntil = 0;
      return data;
    } catch (e) {
      lastErr = e;
      await new Promise((res) => setTimeout(res, 350));
    }
  }
  if (directOk) globalThis.__txfDirectBadUntil = Date.now() + 600000;   // 走到這裡＝直打 3 次都失敗
  // 直接打期交所失敗（2026-10-30 起被回 520）就請後端（Railway）代打同一支 getQuoteList，回來的 JSON 跟期交所原樣一樣
  if (beNo) lastErr = new Error("後端不代打（HTTP " + beNo + "）");
  if ((endpoint === "getQuoteList" || endpoint === "getChartData1M") && !beNo && Date.now() >= (globalThis.__txfMisBeBadUntil || 0)) {
    try {
      // 2026-11-30：台積電期、聯電期、台灣50期也走這裡（cid），分K（getChartData1M）也請後端代打
      const hsPath = endpoint === "getChartData1M"
        ? "/api/hub/txf-mis-chart?symbol=" + encodeURIComponent(String(body.SymbolID || ""))
        : "/api/hub/txf-mis?market=" + encodeURIComponent(String(body.MarketType || "0")) + (body.CID && body.CID !== "TXF" ? "&cid=" + encodeURIComponent(String(body.CID)) + (body.KindID ? "&kind=" + encodeURIComponent(String(body.KindID)) : "") : "");
      const r2 = await hsFetchShort(hsPath + "&_=" + Date.now(),
        { headers: { Accept: "application/json", "User-Agent": "tw-groups/1.0" } }, 4000, true);
      markBe(r2);
      if (r2.ok) {
        const data = await r2.json();
        cache[key] = { at: Date.now(), data };
        return data;
      }
      lastErr = new Error("期交所 520、後端代打也失敗 HTTP " + r2.status);
    } catch (e2) {
      lastErr = new Error("期交所失敗、後端代打也失敗：" + String(e2));
    }
  }
  if (hit && Date.now() - hit.at < 120000) return hit.data;
  throw lastErr || new Error("期交所擋後端（60 秒內先不代打）");
}
// 2026-11-05 使用者提供的行情網站 TradingView：它網頁自己用的公開行情掃描介面（不用登入，一次問全部）。
// 日經 TVC:NI225、韓國 TVC:KOSPI、那斯達克 TVC:IXIC、費半 TVC:SOX 是即時（streaming）；道瓊 DJ:DJI 匿名只有延遲 10 分、台積電 ADR NYSE:TSM 延遲 15 分，
// 所以每個指數把 Yahoo 和 TradingView 的「最新價時間」比，誰新用誰（延遲的那個時間舊，自然輸給 Yahoo）。TradingView 沒有官方免費資料 API，這是非官方介面，失敗就回空、照用 Yahoo。
const TV_SYMS = { n225: "TVC:NI225", kospi: "TVC:KOSPI", dji: "DJ:DJI", ixic: "TVC:IXIC", sox: "TVC:SOX", tsm: "NYSE:TSM", hsi: "TVC:HSI", tnx: "TVC:US10Y" };   // 美國 10 年期公債殖利率：TVC:US10Y 即時（債券市場幾乎 24 小時），Yahoo ^TNX 只有芝加哥選擇權交易所的時段
async function tvQuotes() {
  const cache = (globalThis.__tvQ = globalThis.__tvQ || {});
  if (cache.at && Date.now() - cache.at < 3000 && cache.data) return cache.data;   // 同一個 isolate 3 秒內共用，不是每個瀏覽器都打一次
  try {
    const r = await fetch("https://scanner.tradingview.com/global/scan", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://tw.tradingview.com", "user-agent": "Mozilla/5.0" },
      body: JSON.stringify({ symbols: { tickers: Object.values(TV_SYMS) }, columns: ["close", "open", "high", "low", "change_abs", "update_mode", "update_time", "last_bar_update_time"] })
    });
    if (!r.ok) throw new Error("TradingView HTTP " + r.status);
    const j = await r.json();
    const out = {};
    for (const row of (j.data || [])) {
      const id = Object.keys(TV_SYMS).find((k) => TV_SYMS[k] === row.s);
      const d = row.d || [];
      if (id && Number.isFinite(d[0]) && d[5] === "streaming") out[id] = { price: d[0], open: d[1], high: d[2], low: d[3], chg: d[4], mode: d[5], time: Math.max(Number(d[6]) || 0, Number(d[7]) || 0) };
    }
    cache.at = Date.now(); cache.data = out;   // 只收 update_mode＝streaming（即時）的；delayed_streaming（延遲 10／15 分）的不用，免得把延遲價當最新價
    return out;
  } catch (e) {
    if (cache.data && Date.now() - cache.at < 60000) return cache.data;
    return {};
  }
}
const TV_TZ = { n225: "Asia/Tokyo", kospi: "Asia/Seoul", dji: "America/New_York", ixic: "America/New_York", sox: "America/New_York", soxx: "America/New_York", tsm: "America/New_York", hsi: "Asia/Hong_Kong", tnx: "America/New_York" };
function tvExDay(sec, id) {   // 這個市場自己的日期 YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: TV_TZ[id] || (usStkSym(id) ? "America/New_York" : "Asia/Taipei"), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(sec * 1000));
}
// 2026-11-05 使用者：道瓊、那斯達克要看「期貨」（幾乎 24 小時在交易），日經、恒生有期貨也要。實測 Yahoo、TradingView 的 CME 期貨固定延遲 10 分鐘、
// 大阪／港交所延遲 15 分鐘（交易所收費才即時）；新浪財經的外盤期貨報價（hf_ 開頭）和分K 跟交易時間只差幾秒，所以期貨用新浪（非官方公開介面，失敗就退回 Yahoo 延遲價）。
// 欄位：0 現價、4 最高、5 最低、6 時間（台北）、7 昨結算、8 開盤、12 日期、14 成交量。韓國 KOSPI 期貨、費半、台積電 ADR 沒有可用的免費期貨資料。
const FUT_SINA = { ym: "YM", nq: "NQ", nk: "NK", hsi: "HSI" };
const FUT_YAHOO = { ym: "YM=F", nq: "NQ=F", nk: "NKD=F" };
const FUT_NAME = { ym: "道瓊期貨", nq: "那斯達克期貨", nk: "日經期貨", hsi: "恒生期貨", ks: "韓國 KOSPI 200 期貨" };
// 韓國 KOSPI 200 期貨（2026-11-05 使用者問韓國有沒有期貨——有，韓國交易所日盤 09:00～15:35 韓國時間＝台北 08:00～14:35）：TradingView 的 KRX:K2I1! 延遲 20 分鐘、新浪沒有，
// Naver Finance（韓國入口網站）的行情是即時（delayTime 0）：報價 polling API、1 分K、日K。沒有夜盤資料，收盤後就停在收盤價（前端寫休市）
const NAVER_HEAD = { "User-Agent": "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/120 Mobile", Referer: "https://m.stock.naver.com/" };
const naverNum = (v) => Number(String(v == null ? "" : v).split(",").join(""));
// 2026-12-22 使用者：首頁費半旁邊加 SOXX（美股半導體 ETF），要即時。Naver 的美股即時行情（免費、不用帳號）：正常時段＝成交價，
// 盤前／盤後（夜盤有開也一樣）＝overMarketPriceInfo 那個價，漲跌跟最近一個正常時段的收盤比；都沒開就是最近收盤。抓不到退回 Yahoo（只有正常時段）
const NAVER_US = { soxx: "SOXX.O", tsm: "TSM" };   // 同一天使用者：台積電 ADR 也要白天盤，改成同一套
function naverUsParse(d) {   // Naver 一檔的行情 → 我們的格式；缺東西就丟錯
  const close = naverNum(d.closePrice), chg = naverNum(d.compareToPreviousClosePrice), t = Date.parse(d.localTradedAt) / 1000;
  if (!(close > 0) || !Number.isFinite(chg) || !Number.isFinite(t)) throw new Error("Naver 資料不完整");
  // 開高低量是正常時段的（跟 closePrice 同一天）；下面換成盤前／盤後／夜盤的價時整個換掉、不帶這四個（那段的高低由網頁用 5 分K 算）
  let out = { price: close, prev: close - chg, time: t, day: String(d.localTradedAt).slice(0, 10), live: d.marketStatus === "OPEN", session: "", open: naverNum(d.openPrice), high: naverNum(d.highPrice), low: naverNum(d.lowPrice), volume: naverNum(d.accumulatedTradingVolume) };
  const o = d.overMarketPriceInfo || {}, op = naverNum(o.overPrice), ot = Date.parse(o.localTradedAt) / 1000;
  if (!out.live && o.overMarketStatus === "OPEN" && op > 0 && ot >= t) {
    const kind = String(o.tradingSessionType || "");
    out = { price: op, prev: close, time: ot, day: String(o.localTradedAt).slice(0, 10), live: true, session: kind === "PRE_MARKET" ? "pre" : kind === "AFTER_MARKET" ? "post" : "night" };
  }
  return out;
}
async function naverUsQuote(id) {
  const all = (globalThis.__naverUs = globalThis.__naverUs || {}), cache = (all[id] = all[id] || {});
  if (cache.at && Date.now() - cache.at < 2500 && cache.data) return cache.data;
  try {
    const r = await fetch("https://polling.finance.naver.com/api/realtime/worldstock/stock/" + NAVER_US[id], { headers: NAVER_HEAD, signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error("Naver HTTP " + r.status);
    const d = (((await r.json()) || {}).datas || [])[0] || {}, out = naverUsParse(d);
    cache.at = Date.now(); cache.data = out; cache.pc = naverNum(d.closePrice) - naverNum(d.compareToPreviousClosePrice);
    return out;
  } catch (e) {
    if (cache.data && Date.now() - cache.at < 60000) return cache.data;
    return null;
  }
}
// 2027-01-01 使用者：「打美股代號可以找到美股嗎」→ NVDA、AAPL…每一檔都跟 SOXX、台積電 ADR 走同一套（日K、分K、盤前盤後、白天盤、報價），不另外做一份。
// 網址上的 id＝us0＋小寫代號，點換成 0（us0nvda、us0brk0b；美股代號沒有數字，不會混）。SOXX、TSM 就是原本那兩檔，不可以多出第二份。
// 代號一律先過 US_STK_RE 才放進對外的網址。Workers 不能等別的請求發出去的那一趟（會卡住），所以「同一檔不要重複問」靠記憶體＋邊緣快取，不共用 Promise
const US_STK_RE = /^[A-Z]{1,5}([.][A-Z])?$/;
const US_EXCH = { NMS: "NASDAQ", NGM: "NASDAQ", NCM: "NASDAQ", NYQ: "NYSE", PCX: "AMEX", ASE: "AMEX", BTS: "CBOE" };   // Yahoo 的交易所代碼 → TradingView 的名字；不在裡面的（店頭、基金、外國）當沒有
const usStkId = (sym) => sym === "SOXX" ? "soxx" : sym === "TSM" ? "tsm" : "us0" + sym.toLowerCase().replace(".", "0");
function usStkSym(id) {   // us0brk0b → BRK.B；不是美股個股回空字串
  const m = /^us0([a-z]{1,5})(?:0([a-z]))?$/.exec(String(id || ""));
  return m ? (m[1] + (m[2] ? "." + m[2] : "")).toUpperCase() : "";
}
const usPx = (v) => v < 1 ? Math.round(v * 10000) / 10000 : Math.round(v * 100) / 100;   // 不到 1 美元的股票跳動單位是 0.0001，只留兩位會變成一條直線
const usMetaMap = () => (globalThis.__usMeta = globalThis.__usMeta || new Map());   // 代號 → { at, name, exch, nv（Naver 的代號）}；查無的記 { at, none }
const usTvSyms = (id) => { const s = usStkSym(id); return US_NIGHT[id] || [usMetaMap().get(s).exch + ":" + s, "BOATS:" + s]; };   // 先 usStkMeta 過才可以用
async function usSpark(syms, ttl) {   // Yahoo 一次問好幾檔：名字、交易所、最新價、近 5 天收盤 → { NVDA: { meta, … } }；沒有的那一檔不在裡面，來源壞掉丟錯
  const ask = async (path) => {
    const r = await fetch("https://query1.finance.yahoo.com/" + path, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" }, signal: AbortSignal.timeout(4000), cf: { cacheTtlByStatus: { "200-299": ttl, "300-403": 0, "404": Math.min(ttl, 3600), "405-599": 0 }, cacheEverything: true } });
    const j = r.ok || r.status === 404 ? await r.json() : null, v = (j && (j.spark || j.chart)) || null;
    if (!v || (r.ok && !Array.isArray(v.result))) throw new Error("Yahoo 報價 HTTP " + r.status);
    return v.result || [];
  };
  const out = {}, ys = (s) => s.replace(".", "-");
  try {
    for (const x of await ask("v7/finance/spark?interval=1d&range=5d&symbols=" + syms.map(ys).join(","))) { const v = (x.response || [])[0]; if (v && v.meta) out[String(x.symbol).replace("-", ".")] = v; }
  } catch (e) {   // 這個介面不給問，就一檔一檔問 K 線圖本來在用的那個（回來的格式一樣）
    await Promise.all(syms.map(async (s) => { const v = (await ask("v8/finance/chart/" + ys(s) + "?interval=1d&range=5d"))[0]; if (v && v.meta) out[s] = v; }));
  }
  return out;
}
async function usStkMeta(syms) {   // 有沒有這一檔、英文名、在哪個交易所：記一天，查無的記 1 小時 → { NVDA: {…}, ZZZZZ: null }；這次問不到的不在裡面
  const all = usMetaMap(), now = Date.now(), out = {};
  const miss = syms.filter((s) => { const m = all.get(s); return !m || now - m.at > (m.none ? 3600000 : 86400000); }).sort();
  if (miss.length) {
    try {
      const got = await usSpark(miss, miss.length > 1 ? 3600 : 86400);   // 好幾檔一起問的裡面可能有查無的，不要在邊緣記一整天
      for (const s of miss) {
        const m = (got[s] || {}).meta || {}, exch = (m.instrumentType === "EQUITY" || m.instrumentType === "ETF") && m.currency === "USD" ? US_EXCH[m.exchangeName] : "";
        const was = all.get(s);
        if (!got[s] && was && !was.none) { was.at = now - 82800000; continue; }   // 昨天還有、今天說沒有：多半是 Yahoo 漏回，照用，1 小時後再問
        all.delete(s);
        all.set(s, exch ? { at: now, name: String(m.longName || m.shortName || s).replace(/[<>]/g, "").slice(0, 80), exch } : { at: now, none: true });
      }
      while (all.size > 600) all.delete(all.keys().next().value);   // 最久以前問的先丟
    } catch (e) { /* 舊的照用；從來沒問到過的下面就不會有 */ }
  }
  for (const s of syms) { const m = all.get(s); if (m) out[s] = m.none ? null : m; }
  return out;
}
async function naverUsMany(ids) {   // 好幾檔一起問 Naver（跟 naverUsQuote 共用同一份快取）→ { id: 報價 }；Naver 沒有、抓不到的不在裡面
  const all = (globalThis.__naverUs = globalThis.__naverUs || {}), now = Date.now(), out = {}, ask = {};
  for (const id of ids) {
    const c = (all[id] = all[id] || {});
    if (c.at && now - c.at < 2500 && c.data) continue;
    const s = usStkSym(id), m = usMetaMap().get(s) || {}, rs = s.indexOf(".") > 0 ? s.replace(/[.](.)$/, (x, k) => k.toLowerCase()) : s;
    // 路透代號不能只看交易所猜：NVDA.O、JPM、UBER.K、SPY、SOXL.K、BRKb。第一次三種一起問，認得的記起來；都沒有的 10 分鐘內不再問
    const cand = NAVER_US[id] ? [NAVER_US[id]] : m.nv ? [m.nv] : now - (m.nvNo || 0) < 600000 ? [] : [rs + ".O", rs, rs + ".K"];
    if (cand.length) ask[id] = cand;
  }
  const want = Object.keys(ask);
  if (want.length) {
    try {
      const r = await fetch("https://polling.finance.naver.com/api/realtime/worldstock/stock/" + [].concat.apply([], want.map((id) => ask[id])).join(","), { headers: NAVER_HEAD, signal: AbortSignal.timeout(4000), cf: { cacheTtlByStatus: { "200-299": 2, "300-599": 0 }, cacheEverything: true } });
      if (!r.ok) throw new Error("Naver HTTP " + r.status);
      const datas = ((await r.json()) || {}).datas || [];
      for (const id of want) {
        const s = usStkSym(id) || id.toUpperCase(), m = usMetaMap().get(s), d = datas.find((x) => ask[id].indexOf(x.reutersCode) >= 0 && String(x.symbolCode || "").replace(" ", ".") === s);
        if (m && !NAVER_US[id]) { m.nv = d ? d.reutersCode : ""; m.nvNo = d ? 0 : now; }
        if (!d) continue;
        try { all[id].data = naverUsParse(d); all[id].pc = naverNum(d.closePrice) - naverNum(d.compareToPreviousClosePrice); all[id].at = Date.now(); } catch (e) { /* 這一檔缺資料，用 Yahoo 的 */ }   // pc＝closePrice 前一天的官方收盤（盤前盤後時 data 裡沒有），只給下面 usAllDay 用，不放進回應
      }
    } catch (e) { /* 用一分鐘內的，再舊就走 Yahoo */ }
  }
  for (const id of ids) { const c = all[id]; if (c.data && Date.now() - c.at < 60000) out[id] = c.data; }
  return out;
}
function usSparkQuote(v) {   // Naver 沒有的那一檔：Yahoo 的最新價（只有正常時段），欄位跟 naverUsParse 一樣（少開盤價）
  const m = (v && v.meta) || {}, price = Number(m.regularMarketPrice), t = Number(m.regularMarketTime), off = (Number(m.gmtoffset) || 0) * 1000, now = Date.now();
  if (!(price > 0) || !(t > 0)) return null;
  const dayOf = (ms) => new Date(ms + off).toISOString().slice(0, 10), day = dayOf(t * 1000), q = (((v.indicators || {}).quote || [])[0] || {}).close || [];
  const old = (v.timestamp || []).map((x, i) => [dayOf(x * 1000), q[i]]).filter((x) => x[1] > 0 && x[0] < day);   // 那天以前的收盤
  const prev = old.length ? old[old.length - 1][1] : Number(m.chartPreviousClose), reg = (m.currentTradingPeriod || {}).regular || {};
  const out = { price, prev, time: t, day, live: now / 1000 >= reg.start && now / 1000 <= reg.end && dayOf(now) === day, session: "", src: "intl" };   // 休市日 Yahoo 的時段照樣寫著，要看最新價是不是今天的
  for (const [k, x] of [["high", m.regularMarketDayHigh], ["low", m.regularMarketDayLow], ["volume", m.regularMarketVolume]]) if (Number.isFinite(x)) out[k] = x;
  return out;
}
async function usStkQuotes(syms) {   // /api/us-quote：欄位、意思跟 /api/world-idx 的 soxx 一樣，多帶 exch。20 檔也只多四個對外請求（免費方案一個請求最多 50 個）
  const meta = await usStkMeta(syms), ok = syms.filter((s) => meta[s]), base = {}, items = {};
  const nv = ok.length ? await naverUsMany(ok.map(usStkId)) : {}, lack = ok.filter((s) => !nv[usStkId(s)]);
  let yq = {};
  if (lack.length) { try { yq = await usSpark(lack, 5); } catch (e) { /* 下面寫暫時抓不到 */ } }
  for (const s of ok) { const q = nv[usStkId(s)]; base[s] = q ? Object.assign({ src: "naver" }, q) : usSparkQuote(yq[s]); }
  const shut = ok.filter((s) => base[s] && !base[s].live), night = shut.length ? await usNightQuotes(shut.map(usStkId)) : {};
  for (const s of syms) {
    if (!meta[s] || !base[s]) { items[s] = meta[s] === null ? { error: "找不到美股「" + s + "」", none: true } : { error: "暫時抓不到" }; continue; }
    const q = base[s], n = night[usStkId(s)];
    // 正常時段、盤前、盤後都沒開（＝台灣白天）：用夜盤的，漲跌跟最近收盤比
    const u = n && n.time > q.time ? { price: n.price, prev: q.price, time: n.time, day: q.day, live: true, session: "night", src: "tv:boats" } : q;
    const change = u.prev > 0 ? u.price - u.prev : null;
    items[s] = Object.assign({ name: meta[s].name, exch: meta[s].exch }, u, { change, pct: change !== null ? change / u.prev * 100 : null });
  }
  return items;
}
async function usFind(q) {   // /api/us-find：台灣版 Yahoo 的代號建議，只留美國交易所的股票、ETF（q 先在路由驗過格式）；一天內同一個字不再問，查無的 1 小時
  const all = (globalThis.__usFind = globalThis.__usFind || new Map()), key = q.toUpperCase(), hit = all.get(key);
  if (hit && Date.now() - hit.at < (hit.items.length ? 86400000 : 3600000)) return hit.items;
  const r = await fetch("https://tw.stock.yahoo.com/_td-stock/api/resource/AutocompleteService;query=" + encodeURIComponent(US_STK_RE.test(key) ? key.replace(".", "-") : key) + ";limit=20", {
    headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" }, signal: AbortSignal.timeout(5000), cf: { cacheTtlByStatus: { "200-299": 86400, "300-599": 0 }, cacheEverything: true }
  });
  const list = r.ok ? (((await r.json()) || {}).ResultSet || {}).Result : null;
  if (!Array.isArray(list)) throw new Error("Yahoo 查詢 HTTP " + r.status);
  const items = [], seen = new Set();
  for (const x of list) {
    const sym = String(x.symbol || "").replace("-", "."), exch = US_EXCH[x.exch];
    if (!exch || (x.type !== "S" && x.type !== "E") || !US_STK_RE.test(sym) || seen.has(sym)) continue;
    seen.add(sym); items.push({ sym, name: String(x.name || sym).replace(/[<>]/g, "").slice(0, 80), exch, kind: x.type });
  }
  items.sort((x, y) => (y.sym === key) - (x.sym === key));   // 代號完全一樣的排最前面，其他照 Yahoo 的順序
  all.delete(key); all.set(key, { at: Date.now(), items: items.slice(0, 8) });
  while (all.size > 300) all.delete(all.keys().next().value);
  return all.get(key).items;
}
// 2026-12-22 使用者：台灣白天 SOXX 也有盤（XQ 看得到），K 線圖要有那一段。美股夜盤交易所 Blue Ocean（紐約 20:00～04:00＝台灣 09:00～17:00，夏令早一小時）
// 和盤前盤後（紐約 04:00～20:00）的即時 K 棒，TradingView 網頁自己用的公開 WebSocket 有（不用登入、不延遲；一條連線可以同時要好幾檔）。
// 非官方介面：接不上就退回原本的（圖只有正常時段、首頁寫最近收盤）。[盤前＋正常＋盤後, 夜盤]
const US_NIGHT = { soxx: ["NASDAQ:SOXX", "BOATS:SOXX"], tsm: ["NYSE:TSM", "BOATS:TSM"] };
const US_NIGHT_FULL = { "5m": [1400, 700], "1m": [1950, 970] };   // 第一次抓幾根（5 分K 約 7 個交易日、1 分K 約 2 天）；之後只問上次抓到現在這段。免費方案每個請求只有 10 毫秒 CPU，不要再加
async function tvWsSeries(list, ms, graceMs) {   // list：[[代號, 週期, 幾根]…] → 每檔 [[時間毫秒, 開, 高, 低, 收, 量]…]，沒拿到的是 null；out.bad[i]＝對方說沒有這個代號、或一根都沒有（不是逾時）
  const frame = (m, p) => { const t = JSON.stringify({ m, p }); return "~m~" + t.length + "~m~" + t; };
  let late = 0;
  const conn = fetch("https://data.tradingview.com/socket.io/websocket", { headers: { Upgrade: "websocket", Origin: "https://www.tradingview.com", "User-Agent": "Mozilla/5.0" } });
  conn.then((r) => { if (late && r.webSocket) { try { r.webSocket.accept(); r.webSocket.close(1000, "late"); } catch (e) { /* 已經關了 */ } } }, () => {});
  const t0 = Date.now(), resp = await Promise.race([conn, new Promise((res, rej) => setTimeout(() => { late = 1; rej(new Error("TradingView 連線逾時")); }, ms))]);
  const ws = resp.webSocket;
  if (!ws) throw new Error("TradingView 接不上 HTTP " + resp.status);
  ws.accept();
  return new Promise((resolve) => {
    const got = list.map(() => []), out = list.map(() => null);
    out.bad = [];
    const doneF = list.map(() => false);
    let left = list.length, ended = false, grace = null;
    const end = () => { if (ended) return; ended = true; clearTimeout(timer); clearTimeout(grace); try { ws.close(1000, "done"); } catch (e) { /* 已經關了 */ } resolve(out); };
    const timer = setTimeout(end, Math.max(500, ms - (Date.now() - t0)));
    const fin = (i, ok) => {
      if (doneF[i]) return;   // 同一檔可能連回兩則錯誤，只算一次，不然另一檔還沒到就關線
      doneF[i] = true; left -= 1;
      if (ok && got[i].length) out[i] = got[i].sort((a, b) => a[0] - b[0]);
      if (left <= 0) end(); else if (!grace) grace = setTimeout(end, graceMs || 1500);   // 有一檔好了，其他的最多再等 1.5 秒（美股個股一次好幾檔，冷門的第一次比較慢，等久一點）
    };
    const one = (t) => {
      if (t.slice(0, 3) === "~h~") { ws.send("~m~" + t.length + "~m~" + t); return; }   // 心跳原樣回去
      if (t.charAt(0) !== "{") return;
      const j = JSON.parse(t), p = j.p || [], i = Number(String(p[0]).slice(4));
      if (!got[i]) return;
      if (j.m === "timescale_update") {
        for (const x of ((p[1] || {}).sr || {}).s || []) { const v = x.v || []; if (v.length >= 5 && v.slice(0, 5).every((n) => Number.isFinite(n) && n > 0)) got[i].push([v[0] * 1000, v[1], v[2], v[3], v[4], Number(v[5]) || 0]); }
      } else if (j.m === "series_completed") { if (!got[i].length) out.bad[i] = true; fin(i, true); }
      else if (j.m === "symbol_error" || j.m === "series_error" || j.m === "critical_error") { if (j.m === "symbol_error") out.bad[i] = true; fin(i, false); }
    };
    ws.addEventListener("message", (ev) => {
      try {
        let d = String(ev.data);
        while (d.slice(0, 3) === "~m~") {   // 一包裡面可能黏好幾則：~m~長度~m~內容
          const k = d.indexOf("~m~", 3), len = Number(d.slice(3, k));
          if (k < 0 || !Number.isFinite(len)) break;
          one(d.slice(k + 3, k + 3 + len)); d = d.slice(k + 3 + len);
        }
      } catch (e) { end(); }
    });
    ws.addEventListener("close", end); ws.addEventListener("error", end);
    ws.send(frame("set_auth_token", ["unauthorized_user_token"]));
    list.forEach((x, i) => {
      const cs = "cs_t" + i;
      ws.send(frame("chart_create_session", [cs, ""]));
      ws.send(frame("resolve_symbol", [cs, "s1", "=" + JSON.stringify({ symbol: x[0], adjustment: "splits", session: "extended" })]));
      ws.send(frame("create_series", [cs, "sr", "sr1", "s1", x[1], x[2], ""]));
    });
  });
}
// 兩段（盤前＋正常＋盤後、夜盤）各記各的：哪一段接不上就只停那一段 30 秒，不拖累另一段，也不會讓圖忽然少一段
async function usNightBars(id, tf, ctx, origin) {   // → { rows: [盤前＋正常＋盤後, 夜盤]（格式同 tvWsSeries）, fresh: 第一段是不是剛抓的 }；一點都沒有就丟錯
  const all = (globalThis.__usNight = globalThis.__usNight || {}), key = id + "-" + tf, m = (all[key] = all[key] || { seg: [{}, {}] });
  const now = Date.now(), step = tf === "1m" ? 60000 : 300000, cap = US_NIGHT_FULL[tf], stk = !US_NIGHT[id];
  if (stk) {   // 個股每開一檔就多一份（約 0.3 MB），只留最近看的 40 份
    m.used = now;
    const ks = Object.keys(all).filter((k) => all[k].used);
    if (ks.length > 40) delete all[ks.sort((a, b) => all[a].used - all[b].used)[0]];
  }
  const edgeKey = typeof caches !== "undefined" && caches.default && origin ? new Request(origin + "/__edge/us-night2/" + key) : null;
  if (edgeKey && m.seg.some((g) => !g.rows) && now - (m.edgeAt || 0) > 30000) {
    m.edgeAt = now;
    try {
      const h = await caches.default.match(edgeKey), j = h ? await h.json() : null;
      if (j && Number.isFinite(j.at) && Array.isArray(j.rows)) { m.putAt = Math.max(m.putAt || 0, j.at); m.seg.forEach((g, i) => { if (!g.rows && j.rows[i] && j.rows[i].length) { g.rows = j.rows[i]; g.at = j.at; } }); }
    } catch (e) { /* 讀不到就整份重抓 */ }
  }
  const ask = [];
  m.seg.forEach((g, i) => {
    if (now - (g.failAt || 0) < 30000 || (g.rows && now - g.at < (g.none ? 600000 : 4000))) return;
    ask.push([i, g.rows && !g.none ? Math.min(cap[i], Math.ceil((now - g.at) / step) + 5) : cap[i]]);   // 從上次抓到現在最多幾根，再多拿 5 根接得上
  });
  if (ask.length) {
    let got = [];
    try { got = await tvWsSeries(ask.map((x) => [usTvSyms(id)[x[0]], tf === "1m" ? "1" : "5", x[1]]), 5000, stk ? 2500 : 0); } catch (e) { /* 下面當沒拿到 */ }
    ask.forEach((x, k) => {
      const g = m.seg[x[0]], t = got[k];
      if (stk && got.bad && got.bad[k] && (!g.rows || g.none)) { g.rows = []; g.none = true; g.at = now; return; }   // 這一檔沒有夜盤：當成空的一段，10 分鐘後再問，另一段照常
      if (!t || !t.length) { g.failAt = now; return; }
      if (now < (g.at || 0)) return;   // 同時有兩個請求在抓，比較早問的那個後回來：不要蓋掉新的
      const was = stk && g.rows ? g.rows.find((r) => r[0] === t[0][0]) : null;
      if (was && Math.abs(was[4] / t[0][4] - 1) > 0.25) { g.rows = null; m.edgeAt = now + 21600000; return; }   // 同一根差這麼多＝剛分割、合併（槓桿 ETF 常有）：以前存的是舊價位，整份丟掉，下一次重抓
      const j = g.rows ? g.rows.filter((r) => r[0] < t[0][0]).concat(t) : t;
      g.none = false;
      g.rows = j.length > cap[x[0]] + 300 ? j.slice(-cap[x[0]]) : j; g.at = now; g.failAt = 0;
    });
    if (edgeKey && m.seg.every((g) => g.rows) && now - (m.putAt || 0) > 600000) {
      m.putAt = now;
      const put = caches.default.put(edgeKey, new Response(JSON.stringify({ at: Math.min(m.seg[0].at, m.seg[1].at), rows: m.seg.map((g) => g.rows) }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=21600" } })).catch(() => {});
      if (ctx && ctx.waitUntil) ctx.waitUntil(put);
    }
  }
  if (m.seg.every((g) => !g.rows || !g.rows.length)) throw new Error("TradingView 沒有資料");
  return { rows: m.seg.map((g) => g.rows || []), fresh: Date.now() - (m.seg[0].at || 0) < 15000 };
}
const nyOffC = {};
function nyLocal(ms) {   // 換成紐約當地的毫秒數；時差一天只算一次（每根 K 棒都用 Intl 太慢；換夏令時間在週日凌晨，沒有盤）
  const d = Math.floor(ms / 86400000);
  if (nyOffC[d] === undefined) { const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(new Date(d * 86400000 + 43200000)); nyOffC[d] = (Number(p) - 12) * 3600000; }
  return ms + nyOffC[d];
}
const nyMin = (ms) => Math.floor((nyLocal(ms) % 86400000) / 60000), nyDay = (ms) => Math.floor(nyLocal(ms) / 86400000);
function usNightFrom(ms) {   // 現在這一段夜盤的起點（紐約 20:00）；週五、週六晚上沒有夜盤 → 0
  const L = nyLocal(ms), from = Math.floor((L - 72000000) / 86400000) * 86400000 + 72000000, dow = (Math.floor(from / 86400000) + 4) % 7;
  return dow >= 5 ? 0 : ms - (L - from);
}
// 正常時段用 Yahoo 的（量是全市場的），其他時間用 TradingView 的。nq＝Naver 報價（可能沒有）：拿最近一個收完的正常時段的官方收盤，當那之後每根 K 棒漲跌的基準；
// 更早的盤前、盤後、夜盤跟它前面那次收盤比（Yahoo 當天最後一根），更早的正常時段不帶，網頁自己拿日線的官方收盤比
// 2027-01-01：Yahoo 美股的 1 分K 偶爾把一大包量塞在某一分鐘（NVDA 12/31 11:28 一根 9,471 萬股，前後都三十幾萬），走勢圖的總量變兩倍、量柱只看得到那一根。
// 比前後 5 根裡最大的還多 8 倍＝塞進來的，換成前後的中位數（換完 1 分K 加總跟 5 分K 對得上）；開盤頭兩根、最後三根（收盤競價本來就大）不動。只用在正常時段那份，跨日不比
function usVolFix(bars) {
  const far = (a, b) => !a || !b || Math.abs(a.ts - b.ts) > 3600000;
  return bars.map((b, i) => {
    if (!(b.volume > 0) || far(bars[i - 2], b) || far(bars[i + 3], b)) return b;
    const nb = [];
    for (let k = i - 5; k <= i + 5; k++) if (k !== i && !far(bars[k], b)) nb.push(bars[k].volume);
    nb.sort((x, y) => x - y);
    return nb[nb.length - 1] > 0 && b.volume > 8 * nb[nb.length - 1] ? Object.assign({}, b, { volume: nb[nb.length >> 1] }) : b;
  });
}
function usAllDay(yh, night, tf, nq, stk, pc) {   // stk＝美股個股（SOXX、台積電 ADR 不帶，照原本的）；pc＝Naver 那個收盤的前一個交易日的官方收盤
  const step = tf === "5m" ? 300000 : 60000, r2 = stk ? usPx : (v) => Math.round(v * 100) / 100, A = night.rows[0], B = night.rows[1], S = B.length ? B : A, map = new Map();
  let from = Math.max(A.length ? A[0][0] : 0, B.length ? B[0][0] : 0);
  if (stk) {   // 個股的夜盤常常好幾天才一筆、或早就停了（SOXL），不能拿「隔 4 小時」找起點，會少掉好幾天：只有抓滿上限（前面被切掉）的才往後對齊到下一個紐約 20:00，沒抓滿的整份都要
    const cap = US_NIGHT_FULL[tf], lo = Math.max(A.length >= cap[0] * 0.9 ? A[0][0] : 0, B.length >= cap[1] * 0.9 ? B[0][0] : 0), L = lo ? nyLocal(lo) : 0;
    from = lo ? lo + Math.ceil((L - 72000000) / 86400000) * 86400000 + 72000000 - L : 0;
  } else for (let i = 1; i < S.length; i++) if (S[i][0] >= from && S[i][0] - S[i - 1][0] > 4 * 3600000) { from = S[i][0]; break; }   // 從一個完整的夜盤開始：每台機房回來的第一根才會一樣，往前捲著看的時候圖不會跳
  const add = (x) => { if (x[0] >= from) map.set(x[0], { ts: x[0], open: r2(x[1]), high: r2(x[2]), low: r2(x[3]), close: r2(x[4]), volume: x[5] }); };
  A.forEach(add); B.forEach(add);
  const reg = new Map(), days = [], y = yh.filter((b) => b.ts > from - 6 * 86400000);   // days：每個正常時段的最後一根時間、收盤
  y.forEach((b, i) => {
    const k = Math.floor(b.ts / step) * step, day = nyDay(k), min = nyMin(k), nx = y[i + 1];
    let d = days[days.length - 1];
    if (!d || d.day !== day) days.push(d = { day, end: k, close: b.close, shut: false });
    d.close = b.close;
    // 收盤那根平的（官方收盤價，量 0）：16:00，半天市 13:00。只拿來當收盤價，位子讓給盤後第一根；TradingView 沒有那根才放
    if ((min === 960 || (min === 780 && Date.now() - k > 600000)) && !(b.volume > 0) && b.high === b.low && (!nx || nyDay(nx.ts) !== day)) { d.shut = true; if (map.has(k)) return; }
    else d.end = k;
    const g = reg.get(k);
    if (g) { g.high = Math.max(g.high, b.high); g.low = Math.min(g.low, b.low); g.close = b.close; g.volume += b.volume; }
    else reg.set(k, { ts: k, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume });
  });
  const endX = A.length ? A[A.length - 1][0] : 0;
  reg.forEach((g, k) => {
    if (k < from) return;
    const had = map.get(k);
    if (had && night.fresh && k >= endX - step) {   // 正在走的那一兩根：Yahoo 會慢，收盤用即時的（剛抓的才算）；Yahoo 還沒有量的就整根用即時的
      if (!(g.volume > 0)) return;
      g.close = had.close; g.high = Math.max(g.high, had.high); g.low = Math.min(g.low, had.low);
    }
    map.set(k, g);
  });
  const out = Array.from(map.values()).sort((a, b) => a.ts - b.ts), last = days[days.length - 1];
  const live = nq ? nq.live && !nq.session : !!last && !last.shut && Date.now() - last.end < 900000;   // 現在是不是正常時段
  if (live && last && nyDay(Date.now()) === last.day) days.pop();
  // 2027-01-01 合併後用真資料看到：NVDA 12/30 官方收 136.67，分K 最後一根是 136.57，收盤後到隔天早上、整個假日，走勢圖的漲跌（跟前一天收盤比）就跟日K、報價差一點。
  // Naver 的報價本來就帶前一天的官方收盤，拿來換；正常時段正在走的時候它是昨天的（上面已經在用），不能拿來當前天的。差超過 1% ＝對不上同一天，不換
  const p2 = days[days.length - 2];
  if (nq && p2 && !live && pc > 0 && Math.abs(pc / p2.close - 1) < 0.01) p2.close = r2(pc);
  let j = -1;
  for (const b of out) {
    while (j + 1 < days.length && days[j + 1].end < b.ts) j += 1;
    if (j < 0) continue;
    if (j === days.length - 1) b.ref = r2(nq ? (nq.live ? nq.prev : nq.price) : days[j].close);
    else if (!reg.has(b.ts)) b.ref = days[j].close;
  }
  return out;
}
async function usNightQuotes(list) {   // 台灣白天那段每一檔的最新價（夜盤 1 分K 最後一根；一條連線一起問）→ { soxx: { price, time }, tsm: … }；沒開、休市、接不上的就沒有那一項。list：美股個股的 id，不帶＝SOXX、台積電 ADR
  const now = Date.now(), min = nyMin(now), out = {};
  if (min >= 240 && min < 1200) return out;   // 紐約 04:00～20:00 是 Naver 的
  const all = (globalThis.__usNightQ = globalThis.__usNightQ || {}), ids = list || Object.keys(US_NIGHT), from = list ? usNightFrom(now) : 0;
  if (list && !from) return out;   // 週末沒有夜盤，不用連
  const ask = ids.filter((id) => now - ((all[id] = all[id] || {}).at || 0) >= 5000);
  if (ask.length) {
    let got = [];
    try { got = await tvWsSeries(ask.map((id) => [usTvSyms(id)[1], "1", 2]), 3000, list ? 3000 : 0); } catch (e) { /* 用上一次的，太舊下面會擋掉 */ }
    ask.forEach((id, i) => { const r = got[i], c = all[id]; if (r && r.length) { c.bar = r[r.length - 1]; c.at = now; } else c.at = now + (list && got.bad && got.bad[i] && !US_NIGHT[id] ? 600000 : 25000); });   // 沒拿到的那檔 30 秒後再試；沒有夜盤的個股 10 分鐘
  }
  // 個股夜盤很少成交（福特隔一小時才一筆），不能用「30 分鐘內」判斷有沒有開：這一晚有成交過就算
  ids.forEach((id) => { const bar = all[id].bar; if (bar && (US_NIGHT[id] ? now - bar[0] <= 30 * 60000 : bar[0] >= from)) out[id] = { price: bar[4], time: Math.min(Math.floor(Date.now() / 1000), bar[0] / 1000 + 59) }; });
  return out;
}
async function naverKospiFut() {
  const cache = (globalThis.__naverF = globalThis.__naverF || {});
  if (cache.at && Date.now() - cache.at < 2000 && cache.data) return cache.data;
  try {
    const r = await fetch("https://polling.finance.naver.com/api/realtime/domestic/index/FUT", { headers: NAVER_HEAD });
    if (!r.ok) throw new Error("Naver HTTP " + r.status);
    const d = (((await r.json()) || {}).datas || [])[0] || {};
    const price = naverNum(d.closePrice), chg = naverNum(d.compareToPreviousClosePrice), t = Date.parse(d.localTradedAt) / 1000;
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(chg) || !Number.isFinite(t)) throw new Error("Naver 資料不完整");
    const out = { price, prev: price - chg, open: naverNum(d.openPrice), high: naverNum(d.highPrice), low: naverNum(d.lowPrice), volume: naverNum(d.accumulatedTradingVolume) || 0, time: t, date: String(d.localTradedAt || "").slice(0, 10), status: d.marketStatus };
    cache.at = Date.now(); cache.data = out;
    return out;
  } catch (e) {
    if (cache.data && Date.now() - cache.at < 60000) return cache.data;
    return null;
  }
}
async function naverKospiFutBars(tf) {   // Naver 的 K 棒時間是起算時間（韓國時間），1 分K 約 395 根一天；5 分K 由 1 分K 合併
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (ms) => { const d = new Date(ms + 9 * 3600000); return String(d.getUTCFullYear()) + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()); };
  const iso = (s) => s.slice(0, 4) + "-" + s.slice(4, 6) + "-" + s.slice(6, 8);
  if (tf === "1d") {
    const r = await fetch("https://api.stock.naver.com/chart/domestic/index/FUT/day?startDateTime=" + ymd(Date.now() - 420 * 86400000) + "&endDateTime=" + ymd(Date.now()), { headers: NAVER_HEAD, cf: { cacheTtlByStatus: { "200-299": 20, "300-599": 0 }, cacheEverything: true } });
    if (!r.ok) throw new Error("Naver 日K HTTP " + r.status);
    const rows = await r.json();
    const out = [];
    for (const x of rows || []) { const o = Number(x.openPrice), h = Number(x.highPrice), l = Number(x.lowPrice), c = Number(x.closePrice); if ([o, h, l, c].every((n) => Number.isFinite(n) && n > 0)) out.push({ ts: iso(String(x.localDate)) + "T00:00:00+00:00", open: o, high: h, low: l, close: c, volume: Number(x.accumulatedTradingVolume) || 0, closeTime: "收盤" }); }
    return out.slice(-300);
  }
  const r = await fetch("https://api.stock.naver.com/chart/domestic/index/FUT/minute?startDateTime=" + ymd(Date.now() - 8 * 86400000) + "0800&endDateTime=" + ymd(Date.now()) + "1700", { headers: NAVER_HEAD, cf: { cacheTtlByStatus: { "200-299": 2, "300-599": 0 }, cacheEverything: true } });
  if (!r.ok) throw new Error("Naver 分K HTTP " + r.status);
  const rows = await r.json();
  const m1 = [];
  for (const x of rows || []) {
    const s = String(x.localDateTime), o = Number(x.openPrice), h = Number(x.highPrice), l = Number(x.lowPrice), c = Number(x.currentPrice);
    const t = Date.parse(iso(s) + "T" + s.slice(8, 10) + ":" + s.slice(10, 12) + ":" + s.slice(12, 14) + "+09:00");
    if (Number.isFinite(t) && [o, h, l, c].every((n) => Number.isFinite(n) && n > 0)) m1.push({ ts: t, open: o, high: h, low: l, close: c, volume: Number(x.accumulatedTradingVolume) || 0 });
  }
  if (tf === "1m") return m1;
  const bucket = new Map();
  for (const b of m1) {
    const k = Math.floor(b.ts / 300000) * 300000, g = bucket.get(k);
    if (!g) bucket.set(k, { ts: k, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume });
    else { g.high = Math.max(g.high, b.high); g.low = Math.min(g.low, b.low); g.close = b.close; g.volume += b.volume; }
  }
  return Array.from(bucket.values()).sort((a, c) => a.ts - c.ts);
}
const SINA_HEAD = { Referer: "https://finance.sina.com.cn", "User-Agent": "Mozilla/5.0" };
async function sinaFutQuotes() {
  const cache = (globalThis.__sinaF = globalThis.__sinaF || {});
  if (cache.at && Date.now() - cache.at < 2000 && cache.data) return cache.data;   // 同一個 isolate 2 秒內共用
  try {
    const r = await fetch("https://hq.sinajs.cn/list=" + Object.values(FUT_SINA).map((x) => "hf_" + x).join(","), { headers: SINA_HEAD });
    if (!r.ok) throw new Error("Sina HTTP " + r.status);
    const text = await r.text();
    const out = {};
    for (const id of Object.keys(FUT_SINA)) {
      const part = text.split("hq_str_hf_" + FUT_SINA[id] + '="')[1];
      if (!part) continue;
      const f = part.split('"')[0].split(",");
      const price = Number(f[0]), prev = Number(f[7]), t = Date.parse(f[12] + "T" + f[6] + "+08:00") / 1000;
      if (!Number.isFinite(price) || price <= 0 || f.length < 13 || !Number.isFinite(t)) continue;
      out[id] = { price, prev: Number.isFinite(prev) && prev > 0 ? prev : null, open: Number(f[8]), high: Number(f[4]), low: Number(f[5]), volume: Number(f[14]) || 0, time: t, date: f[12], src: "sina" };
    }
    cache.at = Date.now(); cache.data = out;
    return out;
  } catch (e) {
    if (cache.data && Date.now() - cache.at < 60000) return cache.data;
    return {};
  }
}
async function sinaFutBars(sym, tf) {   // 新浪外盤期貨 K 線：1 分／5 分（約最近 1000 根）、日線；K 棒時間是台北時間（收盤時間）
  const url = tf === "1d" ? "https://stock2.finance.sina.com.cn/futures/api/jsonp.php/var%20t=/GlobalFuturesService.getGlobalFuturesDailyKLine?symbol=" + sym
    : "https://gu.sina.cn/ft/api/jsonp.php/var%20t=/GlobalService.getMink?symbol=" + sym + "&type=" + (tf === "5m" ? "5" : "1");
  const r = await fetch(url, { headers: SINA_HEAD, cf: { cacheTtlByStatus: { "200-299": tf === "1d" ? 30 : 2, "300-599": 0 }, cacheEverything: true } });
  if (!r.ok) throw new Error("Sina K線 HTTP " + r.status);
  const text = await r.text();
  const a = text.indexOf("["), b = text.lastIndexOf("]");
  if (a < 0 || b < a) return [];
  const rows = JSON.parse(text.slice(a, b + 1));
  const out = [];
  for (const x of rows) {
    const o = Number(tf === "1d" ? x.open : x.o), h = Number(tf === "1d" ? x.high : x.h), l = Number(tf === "1d" ? x.low : x.l), c = Number(tf === "1d" ? x.close : x.c), v = Number(tf === "1d" ? x.volume : x.v) || 0;
    if (![o, h, l, c].every((n) => Number.isFinite(n) && n > 0)) continue;
    const clamp = (n) => Math.min(Math.max(n, l), h);   // 新浪日經期貨日線的開盤價有時跑出當天高低之外，夾回去，K 棒才不會畫壞
    if (tf === "1d") out.push({ ts: String(x.date) + "T00:00:00+00:00", open: clamp(o), high: h, low: l, close: clamp(c), volume: v, closeTime: "收盤" });
    else {
      // 新浪分K 的時間是「收盤時間」（5 分K 17:30 那根，17:26 就已經在走了），K 線圖的 ts 要是開始時間，往前推一根
      const t = Date.parse(String(x.d).replace(" ", "T") + "+08:00") - (tf === "5m" ? 300000 : 60000);
      if (Number.isFinite(t)) out.push({ ts: t, open: o, high: h, low: l, close: c, volume: v });
    }
  }
  return tf === "1d" ? out.slice(-300) : out;
}
async function txfNearQuote(staleOpt) {   // staleOpt＝{ staleMs, ctx }：K 線圖只要合約代號、日期、參考價，可以先用稍舊的那份（見 txfMis）
  const j = await txfMis("getQuoteList", { MarketType: "0", SymbolType: "F", KindID: "1", CID: "TXF", ExpireMonth: "", RowSize: "全部", PageNo: "", SortColumn: "", AscDesc: "A" }, 8000, Object.assign({ backendFirst: true }, staleOpt || {}));
  const list = (j && j.RtData && j.RtData.QuoteList) || [];
  const months = list.filter((x) => /^TXF[A-L][0-9]-F$/.test(String(x.SymbolID || "")));
  // 有日盤成交價的第一檔月合約；開盤前（夜盤收盤 05:00～日盤 08:45）期交所把日盤報價清空，沒有成交價也要回近月那一檔（合約代號、昨結算價還在），
  // 呼叫端看 CLastPrice 空白就改用官方每日行情的最後一個交易日日盤收盤（2026-10-30 使用者：開盤前停在昨天日盤收盤價，不要一直「讀取中」）
  const q = months.find((x) => String(x.CLastPrice == null ? "" : x.CLastPrice).trim() !== "") || months[0];
  if (!q) throw new Error("期交所沒有臺指期近月資料");
  return q;
}
// 2026-10-30 使用者：台指期近月一直抓不到。Worker 直接打期交所被回 520、後端代打還沒上線時，退到台灣版 Yahoo 的「台指期近一」（WTX&）：
// 即時報價（price、previousClose＝昨結算、volume）加夜盤＋日盤接在一起的 1 分K（時間標籤是那根的結束時間，減 60 秒才是開始）。回 { price, ref, sec, volume, month, bars }
function txfNearMonthOf(tp) {   // tp＝台北時間（UTC 方法讀出來的 Date）；近月＝這個月，過了第三個週三 13:45 結算就是下個月
  const y = tp.getUTCFullYear(), mo = tp.getUTCMonth();
  const dow = new Date(Date.UTC(y, mo, 1)).getUTCDay();
  const thirdWed = 1 + ((3 - dow + 7) % 7) + 14;
  const day = tp.getUTCDate(), mins = tp.getUTCHours() * 60 + tp.getUTCMinutes();
  const rolled = day > thirdWed || (day === thirdWed && mins >= 13 * 60 + 45);
  return (rolled ? mo + 1 : mo) % 12 + 1;
}
// 台指期近月最近幾天（日盤＋夜盤）的 1 分K（4 天，遇到假日 3 天會只剩今天）／5 分K（7 天）：後端 /api/hub/futures-bars 算好，同一盤歷史不會變，Worker 留 2 分鐘。
// 每根帶 ref（漲跌用）：那一盤前一盤的最後收盤（近似昨結算）；第一盤用自己的開盤
async function txfHistoryBars(tf, ctx, origin, opt) { return futHistoryBars("TXFR1", tf, ctx, origin, opt); }
// 2026-11-30：台積電期（CDFR1）、聯電期（CCFR1）、台灣50期（NYFR1）也一樣接前幾天（後端 PR #428 才有，沒有就只有今天）
// 2026-12-11 使用者：永豐期貨 API 可能因為這個帳號期貨交易量少被限制、每天查詢流量（500 MB，股票期貨共用）也快用完 → 期貨全部不再問永豐：
//   後端 /api/hub/futures-bars 改成期交所 MIS 存下來的分K（source taifex_mis_store，格式不變），不再帶 live=1（那是後端每 60 秒問永豐 Kbars）；
//   後端剛開始存、只有幾天，所以 5 分K 再接台灣版 Yahoo 近一的 5 分K（台指期約 3 天、股期 4～10 天）補前面的日子和中間缺的，1 分K 也接 Yahoo 這個交易日的 1 分K（補前一盤）。
//   同一個時間兩邊都有就用後端的；後端讀不到時只有 Yahoo 那份，30 秒後再試後端
// 2026-12-21 使用者：台指期近月的 5 分K、走勢圖裡的 K 線圖都要等很久。實測正式站一次 0.5～2.3 秒、沒快取時約 5 秒，
// 大半是在等這一份（後端分K、Yahoo、期交所結算價 CSV 最多等 4 秒）。這一份只拿來接「當盤以前」的 K 棒，那幾盤收完就不會再變，
// 所以不必每次都等：先看同一個執行環境的快取，沒有再看整個機房共用的快取（用自己網域當鑰匙，換了新的執行環境也拿得到）；
// 過了原本的 2 分鐘（後端、Yahoo 或結算價沒抓齊是 30 秒）照樣先給手上那份、背景再抓新的，舊到 15 分鐘以上才讓請求等。
// 盤跟盤之間至少隔 75 分鐘（13:45→15:00、05:00→08:45），15 分鐘內抓的那份一定已經含「當盤以前」那幾盤。
// 例外：日K 要拿「正在走的那個夜盤」組最新一根（nightBetween／nightAgg），還有期交所讀不到、只靠這一份的時候（histOnly），呼叫端帶 { fresh: true }，過了 2 分鐘就照舊等新的。
// 2026-12-21 審查：背景更新一定要有 ctx.waitUntil（沒有的話回應送出後抓的動作會被取消）；正在等的請求一律自己抓，不去等別的請求發出去的那一趟
// （Workers 上一個請求等另一個請求的 I/O 不可靠，那個請求結束就可能永遠等不到）。
const FUT_HIST_STALE_MS = 15 * 60000;
async function futHistoryBars(code, tf, ctx, origin, opt) {
  const cache = (globalThis.__txfHist = globalThis.__txfHist || {});
  const ck = code + ":" + tf;
  let hit = cache[ck];
  const edgeKey = typeof caches !== "undefined" && caches.default && origin ? new Request(origin + "/__edge/fut-hist1/" + encodeURIComponent(code) + "/" + tf) : null;
  if (!hit && edgeKey) {
    try {
      const hitE = await caches.default.match(edgeKey);
      const j = hitE ? await hitE.json() : null;
      if (j && Array.isArray(j.bars) && j.bars.length && Number.isFinite(j.at)) hit = cache[ck] = { at: j.at, bars: j.bars, ttl: j.ttl };
    } catch (eE) { /* 機房快取讀不到就照舊去抓 */ }
  }
  const age = hit ? Date.now() - hit.at : Infinity;
  if (hit && age < (hit.ttl || 120000)) return hit.bars;
  const canBg = !!(ctx && ctx.waitUntil);
  if (canBg && !(opt && opt.fresh) && hit && hit.bars.length && age < FUT_HIST_STALE_MS) {
    const bg = (globalThis.__futHistBg = globalThis.__futHistBg || {});
    if (!(bg[ck] && Date.now() - bg[ck] < 30000)) {   // 同一份 30 秒內只開一次背景更新（記開始時間：萬一那一趟被取消，30 秒後還能再開）
      const tok = bg[ck] = Date.now();
      ctx.waitUntil(futHistoryFetch(code, tf, ctx, edgeKey, false).catch(() => {}).then(() => { if (bg[ck] === tok) delete bg[ck]; }));
    }
    return hit.bars;
  }
  return futHistoryFetch(code, tf, ctx, edgeKey, canBg);   // 這次請求自己抓；能在背景做完的（有 waitUntil）才少等結算價、Yahoo
}
async function futHistoryFetch(code, tf, ctx, edgeKey, quick) {
  const cache = (globalThis.__txfHist = globalThis.__txfHist || {});
  const ck = code + ":" + tf;
  const beP = (async () => {
    const r = await hsFetchShort("/api/hub/futures-bars/" + code + "?interval=" + tf + "&days=" + (tf === "1m" ? 4 : 7), { headers: { accept: "application/json" } }, 8000, true);
    if (!r.ok) throw new Error("後端期貨分K HTTP " + r.status);
    const j = await r.json();
    return j && Array.isArray(j.bars) ? j.bars : [];
  })();
  // 最多等幾秒：等不到就先用手上有的（快取只留 30 秒），抓的動作在背景做完（waitUntil），回來後整份重算一次存起來（見下面 late）
  const capP = (pr, ms) => Promise.race([pr, new Promise((res) => setTimeout(() => res(null), ms))]);
  // 2026-12-11 例行檢查：台指期各盤的 ref 改用期交所官方結算價（日盤＝前一個交易日的、夜盤＝當天的），同時抓；抓不到照舊用前一盤收盤。
  // 2026-12-21：有請求在等的時候（quick）結算價最多等 1.2 秒、Yahoo 最多等 2 秒；背景更新（沒人在等）照舊結算價 4 秒、Yahoo 等到它自己逾時（7 秒）
  const stFull = code === "TXFR1" ? txfSettleMap(2, ctx, false) : null;
  const yFull = yahooFutChart(code, tf === "5m" ? "5m" : "tick", 60000);
  if (ctx && ctx.waitUntil) { if (stFull) ctx.waitUntil(stFull.catch(() => {})); ctx.waitUntil(yFull.catch(() => {})); }
  const [be, yb, st] = await Promise.allSettled([beP, capP(yFull, quick ? 2000 : 8000), stFull ? capP(stFull, quick ? 1200 : 4000) : Promise.resolve(null)]);
  const build = (ybR, stR) => {
    const settleMap = stR.status === "fulfilled" && stR.value && stR.value.size ? stR.value : null;
    const yLate = ybR.status === "fulfilled" && !ybR.value;   // Yahoo 還沒回來（不是失敗）
    const byTs = new Map();
    for (const b of (ybR.status === "fulfilled" && ybR.value ? ybR.value.bars : [])) byTs.set(b.ts, b);
    for (const b of (be.status === "fulfilled" ? be.value : [])) {
      const ts = Number(b.ts), o = Number(b.open), h = Number(b.high), l = Number(b.low), c = Number(b.close);
      if (!Number.isFinite(ts) || !(o > 0) || !(h > 0) || !(l > 0) || !(c > 0)) continue;
      byTs.set(ts, { ts, open: o, high: h, low: l, close: c, volume: Number(b.volume) || 0 });
    }
    if (!byTs.size && be.status === "rejected") throw be.reason;
    const bars = futSessRefs(Array.from(byTs.values()).sort((a, c) => a.ts - c.ts), settleMap ? txfSessSettle(settleMap) : null);
    return { at: Date.now(), bars, ttl: be.status === "fulfilled" && !yLate && (code !== "TXFR1" || (settleMap && !settleMap.incomplete)) ? 120000 : 30000 };
  };
  const store = (entry) => {
    cache[ck] = entry;
    if (edgeKey && entry.bars.length && entry.ttl >= 120000) {   // 機房快取只放抓齊的那份
      const put = caches.default.put(edgeKey, new Response(JSON.stringify(entry), { headers: { "content-type": "application/json", "cache-control": "public, max-age=" + Math.round(FUT_HIST_STALE_MS / 1000) } })).catch(() => {});
      if (ctx && ctx.waitUntil) ctx.waitUntil(put);
    }
  };
  const entry = build(yb, st);
  store(entry);
  // 2026-12-21 審查：結算價或 Yahoo 超過等的時間才回來（late）：背景等它們回來、整份重算一次存起來，下一次（包括收盤後沒在更新、重開圖）就是齊的，不用等 30 秒快取過期
  const late = (yb.status === "fulfilled" && !yb.value) || (stFull && st.status === "fulfilled" && !st.value);
  if (quick && late && be.status === "fulfilled" && ctx && ctx.waitUntil) {
    ctx.waitUntil(Promise.allSettled([yFull, stFull || Promise.resolve(null)]).then(([y2, s2]) => {
      if (cache[ck] !== entry) return;   // 這段時間已經有更新的那份
      store(build(y2, s2));
    }).catch(() => {}));
  }
  return entry.bars;
}
// 期貨分K 的「盤」：日盤＝偶數、夜盤（含隔天凌晨）＝奇數
function futSessionOf(ts) { const mm = (Math.floor(ts / 60000) + 480) % 1440; const day = Math.floor((ts + 8 * 3600000 - (mm < 300 ? 86400000 : 0)) / 86400000); return mm >= 525 && mm < 825 ? day * 2 : day * 2 + 1; }
// 每根帶 ref：前一盤的最後收盤（近似昨結算）；第一盤用自己的開盤
// 2026-12-11 例行檢查：有官方結算價（settleOf(盤) 回得出數字，目前只有台指期）就用它，期交所的漲跌就是這樣算：
//   日盤＝前一個交易日的結算價、夜盤＝當天（夜盤開始那天）的結算價；查不到（例：今天的結算價還沒公布）才用前一盤收盤
function futSessRefs(bars, settleOf) {
  let curSess = null, ref = null, lastClose = null;
  return bars.map((b) => {
    const sess = futSessionOf(b.ts);
    if (sess !== curSess) {
      const st = settleOf ? settleOf(sess, curSess) : null;   // curSess 這時還是前一盤（第一盤是 null）
      ref = st > 0 ? st : lastClose !== null ? lastClose : b.open; curSess = sess;
    }
    lastClose = b.close;
    return Object.assign({}, b, { ref });
  });
}
// 2026-12-11 例行檢查：期交所官方每日行情（台指期 TX，CSV、Big5，一次一個月）的「一般」（日盤）列，含結算價 settle、漲跌價 change（對前一日結算價）。
// 日線（/api/idx-bars/txf?tf=1d）跟 5 分K／1 分K 各盤的 ref（昨結算價）都用它。整個機房共用快取（歷史月 6 小時、當月 5 分鐘），單月最多等 7 秒。
// 快取鑰匙換成 txf-daily2（舊的那份沒有結算價）；2026-12-12 換 txf-daily3：一般列多帶同一天同一合約「盤後」（前一晚夜盤）的開高低量 nOpen／nHigh／nLow／nVolume
function txfDailyMonths(n) {
  const today = new Date(Date.now() + 8 * 3600000);
  const f = (d) => d.getUTCFullYear() + "/" + String(d.getUTCMonth() + 1).padStart(2, "0") + "/" + String(d.getUTCDate()).padStart(2, "0");
  const months = [];
  for (let i = 0; i < n; i++) {
    const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    const last = i === 0 ? today : new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    months.push({ key: first.getUTCFullYear() + "-" + (first.getUTCMonth() + 1), start: f(first), end: f(last), current: i === 0 });
  }
  return months;
}
// 2026-12-25 例行檢查：期交所對 Worker（跟後端）回 403，台指期、台積電期、微台的日線整張空白——過去的月份也只暫存 6 小時、每次都回去跟期交所要。
// 改成先問後端存好的（/api/hub/futures-daily，FinMind 公開資料、欄位跟期交所同一份、永久留著），期交所只剩補「今天還沒進存檔」那一段；兩邊都沒有才會是空的
async function futDailyStore(cid) {
  const all = (globalThis.__futStore = globalThis.__futStore || {}), hit = all[cid] || (all[cid] = { at: 0, rows: [] });
  if (hit.rows.length && Date.now() - hit.at < 300000) return hit.rows;
  if (Date.now() < (globalThis.__hsDownUntil || 0)) return hit.rows;
  try {
    const r = await hsFetchShort("/api/hub/futures-daily?cid=" + cid, { headers: { Accept: "application/json" }, cf: { cacheTtlByStatus: { "200-299": 120, "300-599": 0 }, cacheEverything: true } }, 8000, true);
    const j = r.ok ? await r.json() : null;
    if (j && Array.isArray(j.rows) && j.rows.length) { hit.rows = j.rows; hit.at = Date.now(); }
  } catch (e) { /* 後端連不上：手上有舊的就用舊的，沒有就直接問期交所 */ }
  return hit.rows;
}
function futStoreMonth(st, ym) {   // 存檔裡那個月的列；null＝存檔沒收到那麼早（照舊直接問期交所）
  return st && st.length && st[0].day.slice(0, 7) <= ym ? st.filter((r) => r.day.slice(0, 7) === ym) : null;
}
function futStoreFresh(st) {   // 該有的那天進來了沒：交易日 13:50 以後＝今天，其他＝前一個交易日
  const now = new Date(Date.now() + 8 * 3600000), today = twYmd(), done = twIsTradingDay(today) && now.getUTCHours() * 60 + now.getUTCMinutes() >= 13 * 60 + 50;
  return !!(st && st.length) && st[st.length - 1].day >= (done ? today : twStepTradingDay(today, -1));
}
function taifexCsvAsk(cid, start, end) {   // 期交所每日行情下載；它回錯誤（擋）就十分鐘內不再去要
  if (Date.now() < (globalThis.__taifexCsvNo || 0)) return Promise.reject(new Error("期交所每日行情剛剛被擋"));
  return fetch("https://www.taifex.com.tw/cht/3/futDataDown", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", referer: "https://www.taifex.com.tw/cht/3/dlFutDailyMarketView", "user-agent": "Mozilla/5.0" },
    body: "down_type=1&commodity_id=" + cid + "&commodity_id2=&queryStartDate=" + encodeURIComponent(start) + "&queryEndDate=" + encodeURIComponent(end),
    signal: AbortSignal.timeout(7000)
  }).then((r) => {
    if (!r.ok) { globalThis.__taifexCsvNo = Date.now() + 600000; throw new Error("期交所每日行情 HTTP " + r.status); }
    return r;
  });
}
// 一段 5 分K 裡某一天的日盤（08:45～13:45）合成一根：官方那天還沒進來、報價又已經換到下一盤的時候用
function futDayFromBars(bars, day) {
  const a = Date.parse(day + "T08:45:00+08:00"), g = (bars || []).filter((x) => typeof x.ts === "number" && x.ts >= a && x.ts < a + 5 * 3600000 && x.open > 0 && x.high > 0 && x.low > 0 && x.close > 0);
  return g.length ? { open: g[0].open, high: Math.max.apply(null, g.map((x) => x.high)), low: Math.min.apply(null, g.map((x) => x.low)), close: g[g.length - 1].close, volume: g.reduce((t, x) => t + (x.volume || 0), 0) } : null;
}
async function txfDailyMonthRows(m, ctx, st) {   // st＝futDailyStore("TX") 的列
  const mine = futStoreMonth(st, m.start.slice(0, 4) + "-" + m.start.slice(5, 7));
  if (!mine) return txfDailyMonthDirect(m, ctx);
  if (!m.current || futStoreFresh(st)) return mine;
  const direct = await txfDailyMonthDirect(m, ctx).catch(() => []);   // 今天的還沒進存檔：問期交所，問不到就先用存檔的
  return direct.length ? direct : mine;
}
async function txfDailyMonthDirect(m, ctx) {
  const cache = (globalThis.__txfDaily3 = globalThis.__txfDaily3 || {});
  const hit = cache[m.key];
  const age = hit ? Date.now() - hit.at : Infinity;
  if (hit && age < (m.current ? 300000 : 6 * 3600000)) return hit.rows;
  // 2026-12-21 使用者（台指期近月 K 線開很慢；正式站沒快取時 5 分K 約 5 秒，多半在等期交所這份 CSV）：過期了但不太舊（當月 30 分鐘、以前的月份 1 天內）
  // 先給手上那份、背景再抓新的（同一個月同時只抓一次）。今天的日K 本來就用即時報價補，當月晚一點拿到官方那列沒關係
  //（背景更新要靠 ctx.waitUntil 才會做完，沒有 ctx 就照常等；記開始時間，萬一那一趟被取消，20 秒後還能再開）
  if (ctx && ctx.waitUntil && hit && hit.rows.length && age < (m.current ? 30 * 60000 : 86400000)) {
    const bg = (globalThis.__txfDailyBg = globalThis.__txfDailyBg || {});
    if (!(bg[m.key] && Date.now() - bg[m.key] < 20000)) {
      const tok = bg[m.key] = Date.now();
      ctx.waitUntil(txfDailyMonthFetch(m, ctx).catch(() => {}).then(() => { if (bg[m.key] === tok) delete bg[m.key]; }));
    }
    return hit.rows;
  }
  return txfDailyMonthFetch(m, ctx);
}
async function txfDailyMonthFetch(m, ctx) {
  const cache = (globalThis.__txfDaily3 = globalThis.__txfDaily3 || {});
  // 2026-12-04 使用者：台指期日線開圖很慢（有時好幾秒）。Worker 每開一個新的執行環境就要重抓 6 個月的期交所 CSV，期交所一慢整張圖就卡。
  // 改成：整個機房共用的快取（歷史月 6 小時、當月 5 分鐘）＋期交所單月最多等 7 秒，不再無限等
  const edgeOn = typeof caches !== "undefined" && caches.default;
  const edgeKeyM = new Request("https://edge-cache.local/txf-daily3/" + m.key + (m.current ? "/" + m.end : ""));
  if (edgeOn) {
    try {
      const hitE = await caches.default.match(edgeKeyM);
      if (hitE) { const rowsE = await hitE.json(); if (Array.isArray(rowsE)) { cache[m.key] = { at: Date.now(), rows: rowsE }; return rowsE; } }
    } catch (eE) { /* 讀不到快取就照舊去抓 */ }
  }
  const num = (v) => { const n = Number(String(v == null ? "" : v).replace(/,/g, "")); return Number.isFinite(n) && String(v).trim() !== "" ? n : null; };
  const r = await taifexCsvAsk("TX", m.start, m.end);
  const text = new TextDecoder("big5").decode(await r.arrayBuffer());
  const rows = [], nightOf = new Map();
  for (const line of text.split(String.fromCharCode(10))) {
    const c = line.split(",");
    if (c.length < 10 || !/^[0-9]{4}[/][0-9]{2}[/][0-9]{2}$/.test(c[0])) continue;
    const month = String(c[2]).trim(), sess = String(c[17]).trim();
    if (!/^[0-9]{6}$/.test(month) || (sess !== "一般" && sess !== "盤後")) continue;
    const b = { open: num(c[3]), high: num(c[4]), low: num(c[5]), close: num(c[6]) };
    if (![b.open, b.high, b.low, b.close].every(Number.isFinite)) continue;
    const day = c[0].replace(/[/]/g, "-");
    // 2026-12-12 使用者（日K 要日盤夜盤連續）：「盤後」列＝那個交易日前一晚的夜盤（例：12/11 盤後＝12/10 15:00～12/11 05:00，參考價是 12/10 結算價）
    if (sess === "盤後") { if (b.open > 0 && b.high > 0 && b.low > 0) nightOf.set(day + "|" + month, { nOpen: b.open, nHigh: b.high, nLow: b.low, nVolume: num(c[9]) || 0 }); continue; }
    rows.push({ day, month, open: b.open, high: b.high, low: b.low, close: b.close, volume: num(c[9]) || 0, change: num(c[7]), settle: num(c[10]) });
  }
  for (const row of rows) { const n = nightOf.get(row.day + "|" + row.month); if (n) Object.assign(row, n); }
  cache[m.key] = { at: Date.now(), rows };
  if (edgeOn && rows.length) {
    const put = caches.default.put(edgeKeyM, new Response(JSON.stringify(rows), { headers: { "content-type": "application/json", "cache-control": "public, max-age=" + (m.current ? 300 : 21600) } })).catch(() => {});
    if (ctx && ctx.waitUntil) ctx.waitUntil(put);
  }
  return rows;
}
// 「日期|到期月份」→ 結算價（只有日盤列有結算價）；retry＝單月失敗再試一次
async function txfSettleMap(nMonths, ctx, retry) {
  let failed = 0;
  const st = await futDailyStore("TX");
  const results = await Promise.all(txfDailyMonths(nMonths).map((m) => {
    const p = txfDailyMonthRows(m, ctx, st);
    return (retry ? p.catch(() => txfDailyMonthRows(m, ctx, st)) : p).then((rows) => { if (!m.current && !rows.length) failed += 1; return rows; }, () => { failed += 1; return []; });
  }));
  const map = new Map();
  for (const row of [].concat.apply([], results)) if (row.settle > 0) map.set(row.day + "|" + row.month, row.settle);
  map.incomplete = failed > 0;   // 2026-12-11 例行檢查（審查）：有哪個月沒抓到（或過去的月份是空的）→ 分K 快取只留 30 秒，早點再試
  return map;
}
// 到期月份 YYYYMM：那個時間（台北）的台指期近月（結算日 13:45 以後換下個月，見 txfNearMonthOf）
function txfNearYm(ms) {
  const tp = new Date(ms + 8 * 3600000), mo = txfNearMonthOf(tp);
  return String(tp.getUTCFullYear() + (mo < tp.getUTCMonth() + 1 ? 1 : 0)) + String(mo).padStart(2, "0");
}
// 給 futSessRefs 用：一盤（futSessionOf 的編號）→ 那一盤的參考價（官方結算價）
//   日盤（D 那天 08:45 開始）＝D 之前最後一個交易日、那一盤合約的結算價；夜盤（D 那天 15:00 開始）＝D 那天、夜盤合約的結算價（結算日當晚已經換下個月）
// 2026-12-11 例行檢查（審查）：這個月的 CSV 沒抓到、只有上個月時，往前找會找到上個月最後一天 → 月初十天的日盤全用錯的結算價。
//   prevSess＝分K 裡的前一盤：找到的那天比前一盤那天還早（分K 看得到中間還有交易日）＝結算價表缺資料，不用（改用前一盤收盤）；
//   第一盤沒有前一盤：跨月找到的，要 D 那個月在表裡有資料才用
function txfSessSettle(map) {
  const days = Array.from(new Set(Array.from(map.keys()).map((k) => k.slice(0, 10)))).sort();
  const monthsHave = new Set(days.map((d) => d.slice(0, 7)));
  return (sess, prevSess) => {
    const night = sess % 2 === 1, D = new Date(Math.floor(sess / 2) * 86400000).toISOString().slice(0, 10);
    const ym = txfNearYm(Date.parse(D + (night ? "T15:00:00+08:00" : "T08:45:00+08:00")));
    let sd = night ? D : null;
    if (!night) for (let i = days.length - 1; i >= 0; i--) { if (days[i] < D) { sd = days[i]; break; } }
    if (!night && sd && prevSess != null && sd < new Date(Math.floor(prevSess / 2) * 86400000).toISOString().slice(0, 10)) return null;
    if (!night && sd && prevSess == null && sd.slice(0, 7) !== D.slice(0, 7) && !monthsHave.has(D.slice(0, 7))) return null;
    if (!sd || Date.parse(D) - Date.parse(sd) > 10 * 86400000) return null;   // 中間缺資料（那個月沒抓到）就不用
    return map.get(sd + "|" + ym) || null;
  };
}
// 2026-12-11：台灣版 Yahoo 的期貨「近一」（非官方介面，實測是即時價）：台指期 WTX&、小台 WMT&、微台 WTM&、股期／ETF 期 W<商品代號>&（例 WCDF& 台積電期、WQFF& 小型台積電期）
function yahooFutSym(cid) {
  const c = String(cid || "").toUpperCase().replace(/R1$/, "");
  return c === "TXF" ? "WTX&" : c === "MXF" ? "WMT&" : c === "TMF" ? "WTM&" : "W" + c + "&";
}
// 最新成交時間（台北）在 08:00～14:00 之間＝日盤那一盤，其他＝夜盤（15:00～隔天 05:00）：夜盤時段還沒有夜盤成交的（例：台光電期晚上沒人交易）就還是日盤收盤
function yahooFutSession(sec) { const mm = (Math.floor(sec / 60) + 480) % 1440; return mm >= 480 && mm < 840 ? "day" : "night"; }
// 期交所讀不到時的報價備援：整批問（StockServices.stockList），同一批 4 秒內共用；回 { 商品代號: { symbol, price, ref, change, pct, open, high, low, volume, date, time, session, src } }
// （Yahoo 只有最新那一盤的價：ref＝那一盤的參考價）
// 2026-12-11 審查：Yahoo 一次超過 70 檔就回 HTTP 400（實測 70 檔 200、71 檔 400），自選股的股期全部一次送會整批落空 →
//   每 50 檔一批、同時問再合起來；哪一批失敗只少那幾檔（1 分鐘內有上一份就先用上一份的那幾檔）
// 2026-12-11 審查：Yahoo 的開高低、量是整個「交易日」的（從前一晚夜盤開始算：日盤時段的開盤＝前一晚夜盤開盤、量＝夜盤＋日盤），
//   不是日盤那一盤；夜盤時段那份就是這個夜盤的，照給。
// 2027-01-02 使用者：自選股的股期沒有總量、最高、最低。原本日盤時段一律不給開高低、量，其實只有「有夜盤的」才會混到夜盤
//   （329 個契約全部看過交易時段：股期只有 YFUT_NIGHT 裡那六個有夜盤）→ 沒有夜盤的，Yahoo 那份就是日盤自己的，直接給；
//   有夜盤的用它日盤的分K 自己算（yahooFutDayOwn）。算不出來的照舊：開高低 null、不帶量，畫面寫「—」。
//   opt.plain＝只要價、參考價、時間（有夜盤的不另外問分K）；opt.ctx＝分K 太慢時背景繼續等，下一次就有
const YFUT_NIGHT = new Set(["CCF", "CDF", "NYF", "QFF", "RZF", "SRF", "TXF", "MXF", "TMF"]);   // 以後多了新的：Yahoo 一給夜盤的價就自己加進來（見 yahooFutRows）
async function yahooFutQuotes(cids, opt) {
  const data = await yahooFutRows(cids);
  return opt && opt.plain ? data : await yahooFutDayOwn(data, opt && opt.ctx);
}
// 有夜盤的契約、最新成交在日盤：那一天 08:45～13:45 的 1 分K 合成日盤自己的開高低、量（30 秒內共用；夜盤開了以後 1 分K 會換成下一個交易日，改用 5 分K）。
// 收盤以後算過的不會再變，不重問；分K 壞掉或超過 2.5 秒＝先用 2 分鐘內算過的，也沒有就留空，20 秒後才再問
async function yahooFutDayOwn(data, ctx) {
  const need = Object.keys(data).filter((c) => data[c].session === "day" && YFUT_NIGHT.has(c));
  if (!need.length) return data;
  const mem = (globalThis.__yfDay = globalThis.__yfDay || {}), no = (globalThis.__yfDayNo = globalThis.__yfDayNo || {}), out = Object.assign({}, data);
  let cal = null, left = 12;   // 交易日曆（台指期 5 分K）這一批只問一次；一批最多 12 個契約去問分K（有夜盤的目前九個），再多的先留空，不會一次打出去一大串
  const days = () => (cal = cal || yahooFutDayDates());
  await Promise.all(need.map(async (c) => {
    const q = data[c], from = Date.parse(q.date.slice(0, 4) + "-" + q.date.slice(4, 6) + "-" + q.date.slice(6, 8) + "T08:45:00+08:00"), to = from + 5 * 3600000;
    const m0 = mem[c] && mem[c].date === q.date ? mem[c] : null;
    let m = m0 && m0.at > to + 300000 ? m0 : null;
    if (!m && !(Date.now() < (no[c] || 0)) && left-- > 0) {
      const run = (async () => {
        for (const kind of ["tick", "5m"]) {
          const g = (await yahooFutChart(c, kind, 30000, days)).bars.filter((b) => b.ts >= from && b.ts < to);
          if (g.length) return (mem[c] = { date: q.date, at: Date.now(), open: g[0].open, high: Math.max.apply(null, g.map((b) => b.high)), low: Math.min.apply(null, g.map((b) => b.low)), volume: g.reduce((t, b) => t + (b.volume || 0), 0) });
        }
        return null;
      })().catch(() => { no[c] = Date.now() + 20000; return null; });
      if (ctx && ctx.waitUntil) ctx.waitUntil(run);
      let timer = 0;
      m = await Promise.race([run, new Promise((res) => { timer = setTimeout(() => { no[c] = Date.now() + 20000; res(null); }, 2500); })]);
      clearTimeout(timer);
    }
    if (!m && m0 && Date.now() - m0.at < 120000) m = m0;
    if (m) out[c] = Object.assign({}, q, { open: m.open, high: Math.max(m.high, q.price), low: Math.min(m.low, q.price), volume: m.volume });
  }));
  return out;
}
async function yahooFutRows(cids) {
  const list = Array.from(new Set((cids || []).map((c) => String(c).toUpperCase()))).sort();
  if (!list.length) return {};
  const cache = (globalThis.__yfQ = globalThis.__yfQ || {}), key = list.join(","), hit = cache[key];
  if (hit && Date.now() - hit.at < 4000) return hit.data;
  const symOf = {};
  for (const c of list) symOf[yahooFutSym(c)] = c;
  const syms = Object.keys(symOf), chunks = [];
  for (let i = 0; i < syms.length; i += 50) chunks.push(syms.slice(i, i + 50));
  const res = await Promise.allSettled(chunks.map(async (ch) => {
    const r = await fetch("https://tw.stock.yahoo.com/_td-stock/api/resource/StockServices.stockList;symbols=" + ch.map(encodeURIComponent).join(","),
      { headers: { "user-agent": "Mozilla/5.0", accept: "application/json" }, signal: AbortSignal.timeout(6000), cf: { cacheTtlByStatus: { "200-299": 3, "300-599": 0 }, cacheEverything: true } });
    if (!r.ok) throw new Error("Yahoo 期貨報價 HTTP " + r.status);
    const rows = await r.json();
    return Array.isArray(rows) ? rows : [];
  }));
  const stale = hit && Date.now() - hit.at < 60000 ? hit.data : null;
  if (!res.some((x) => x.status === "fulfilled")) { if (stale) return stale; throw res[0].reason; }
  const out = {};
  const raw = (v) => { const x0 = v && typeof v === "object" ? v.raw : v; if (x0 === null || x0 === undefined || x0 === "" || x0 === "-") return null; const n = Number(String(x0).replace(/,/g, "")); return Number.isFinite(n) ? n : null; };
  for (const x of [].concat.apply([], res.map((x0) => (x0.status === "fulfilled" ? x0.value : [])))) {
    const cid = x && symOf[x.symbol], price = x ? raw(x.price) : null, sec = x ? Date.parse(x.regularMarketTime) / 1000 : NaN;
    if (!cid || !(price > 0) || !Number.isFinite(sec)) continue;
    const ref = raw(x.regularMarketPreviousClose), chg = raw(x.change) !== null ? raw(x.change) : ref ? Math.round((price - ref) * 100) / 100 : null;
    const tp = new Date((sec + 8 * 3600) * 1000).toISOString(), session = yahooFutSession(sec), night = session === "night";
    if (night) YFUT_NIGHT.add(cid);
    const own = !night && !YFUT_NIGHT.has(cid), pos = (v) => { const n = raw(v); return own && n > 0 ? n : null; }, hi = pos(x.regularMarketDayHigh), lo = pos(x.regularMarketDayLow), dv = own ? raw(x.volume) : null;   // 沒有夜盤的：日盤自己的
    out[cid] = { symbol: x.symbol, price, ref, change: chg, pct: ref && chg !== null ? Math.round(chg / ref * 10000) / 100 : null,
      open: night ? raw(x.regularMarketOpen) : pos(x.regularMarketOpen), high: night ? raw(x.regularMarketDayHigh) : hi && Math.max(hi, price), low: night ? raw(x.regularMarketDayLow) : lo && Math.min(lo, price),
      volume: night ? raw(x.volume) || 0 : dv === null ? undefined : dv, date: tp.slice(0, 10).split("-").join(""), time: tp.slice(11, 16), session, src: "yahoo" };
  }
  if (res.every((x) => x.status === "fulfilled")) cache[key] = { at: Date.now(), data: out };
  else if (stale) for (const c of list) if (!out[c] && stale[c]) out[c] = stale[c];
  return out;
}
// Yahoo 近一的分K：kind "tick"＝這個交易日的 1 分K（夜盤＋日盤，還沒走到的是空的）、"5m"＝最近幾天的 5 分K。回 { bars, ref（最新那一盤的參考價）, price }
// 時間標籤是那根的「結束」時間 → 減一根變開始時間（跟個股一樣）；5 分K 的量單位是千口 → ×1000
async function yahooFutChart(cid, kind, ttlMs, calOf) {   // calOf：一次問好幾個契約時共用的交易日曆（沒給就自己問）
  const sym = yahooFutSym(cid), cache = (globalThis.__yfC = globalThis.__yfC || {}), ck = sym + ":" + kind, hit = cache[ck];
  if (hit && Date.now() - hit.at < (ttlMs || 10000)) return hit.data;
  const knownP = kind === "5m" ? null : (calOf || yahooFutDayDates)();   // 1 分K 的夜盤要交易日曆才放得對（同時問，不會失敗）
  try {
    const r = await fetch("https://tw.stock.yahoo.com/_td-stock/api/resource/FinanceChartService.ApacLibraCharts;symbols=" + encodeURIComponent(JSON.stringify([sym])) + ";" + (kind === "5m" ? "period=5m" : "type=tick"),
      { headers: { "user-agent": "Mozilla/5.0", accept: "application/json" }, signal: AbortSignal.timeout(7000), cf: { cacheTtlByStatus: { "200-299": kind === "5m" ? 30 : 5, "300-599": 0 }, cacheEverything: true } });   // 同一個機房的 Worker 共用，Yahoo 被問得更少
    if (!r.ok) throw new Error("Yahoo " + sym + " 分K HTTP " + r.status);
    const j = await r.json();
    const c = j && j[0] && j[0].chart, m = (c && c.meta) || {};
    const tq = (c && c.indicators && c.indicators.quote && c.indicators.quote[0]) || {}, stamps = (c && c.timestamp) || [];
    const step = kind === "5m" ? 300 : 60, raw = [];
    for (let i = 0; i < stamps.length; i++) {
      const v = [tq.open, tq.high, tq.low, tq.close].map((a) => (a && a[i] !== null && a[i] !== undefined ? Number(a[i]) : NaN));
      if (!v.every((n) => Number.isFinite(n) && n > 0) || !Number.isFinite(Number(stamps[i]))) continue;
      const vol = Number(tq.volume && tq.volume[i]) || 0;
      raw.push({ ts: (Number(stamps[i]) - step) * 1000, open: v[0], high: v[1], low: v[2], close: v[3], volume: kind === "5m" ? Math.round(vol * 1000) : vol });
    }
    const ref = Number(m.previousClose);
    const fixed = yahooFutFixNight(raw, step * 1000, knownP ? await knownP : null);
    // days：5 分K 裡有日盤（08:45～13:45）K 棒的日子（台北日期編號），給 1 分K 的夜盤找真的那個晚上用（見 yahooFutDayDates）
    const days = kind === "5m" ? Array.from(new Set(fixed.filter((b) => { const mm = (Math.floor(b.ts / 60000) + 480) % 1440; return mm >= 525 && mm < 825; }).map((b) => Math.floor((b.ts + 8 * 3600000) / 86400000)))).sort((a, c) => a - c) : null;
    const data = { bars: fixed, ref: Number.isFinite(ref) && ref > 0 ? ref : null, price: Number(m.regularMarketPrice) || null, days };
    cache[ck] = { at: Date.now(), data };
    return data;
  } catch (e) {
    if (hit && Date.now() - hit.at < 120000) return hit.data;
    throw e;
  }
}
// 2026-12-11 審查：1 分K（tick，只有這個交易日）裡沒有前一個交易日的日盤，夜盤只能「跳過週末」猜日期 → 星期一放假時星期五晚上被放到星期六／日／一，
//   星期三放假時星期二晚上整個星期四都被放到星期三（K 線圖上同一個夜盤出現兩次）。
//   改成拿台指期近一 5 分K（約 3 天，台指期每個交易日都有成交、假日沒有）裡有日盤的日子當交易日曆，1 分鐘內共用；讀不到回 []（照舊跳過週末）
async function yahooFutDayDates() {
  try { return (await yahooFutChart("TXF", "5m", 60000)).days || []; } catch (e) { return []; }
}
// Yahoo 夜盤的日期標成「交易日的前一天」：週一～週四晚上剛好對，星期五晚上（交易日是下週一）被標成星期日、過午夜的標成星期一，放假前一晚也一樣往後跑。
// 改回真的那個晚上：同一個夜盤往前挪到「標記那天或之前最後一個有日盤的日子」（資料裡的日盤＋knownDays＝yahooFutDayDates 的交易日曆）；都找不到（最前面那一盤、日曆讀不到）就跳過週末；
// 挪完還在未來的（放假前一晚的當盤）整段再往前挪整天；最後開始時間還超過現在的不要
function yahooFutFixNight(bars, stepMs, knownDays) {
  const D = 86400000, now = Date.now();
  const mmOf = (ts) => (Math.floor(ts / 60000) + 480) % 1440, dayOf = (ts) => Math.floor((ts + 8 * 3600000) / D);
  const isDay = (ts) => { const mm = mmOf(ts); return mm >= 480 && mm < 840; };   // 08:00～14:00 開始的＝日盤（含 08:44 那根試撮）
  const dayDates = Array.from(new Set(bars.filter((b) => isDay(b.ts)).map((b) => dayOf(b.ts)).concat(knownDays || []))).sort((a, c) => a - c);
  const out = [], nights = new Map();   // 標記的那個晚上（台北日期編號）→ 那一盤的 K 棒
  for (const b of bars) {
    if (isDay(b.ts)) { out.push(b); continue; }
    const lab = dayOf(b.ts) - (mmOf(b.ts) < 480 ? 1 : 0);   // 過午夜（00:00～05:00）算前一個晚上
    if (!nights.has(lab)) nights.set(lab, []);
    nights.get(lab).push(b);
  }
  for (const [lab, g] of nights) {
    let real = null;
    for (const d of dayDates) if (d <= lab && lab - d <= 10) real = d;
    if (real === null) { real = lab; while (new Date(real * D).getUTCDay() === 0 || new Date(real * D).getUTCDay() === 6) real--; }
    let shift = (lab - real) * D;
    const last = Math.max.apply(null, g.map((b) => b.ts)) - shift;
    if (last > now + stepMs) shift += Math.min(10, Math.ceil((last - now) / D)) * D;
    for (const b of g) if (b.ts - shift <= now) out.push(Object.assign({}, b, { ts: b.ts - shift }));
  }
  return out.filter((b) => b.ts <= now).sort((a, c) => a.ts - c.ts);
}
// 2026-11-30 使用者：首頁加台積電期、聯電期、元大台灣50ETF期（近月，日盤 08:45～13:45＋夜盤 17:25～隔天 05:00），點進去 K 線圖。
// 報價、分K：期交所 MIS（Worker 被擋就後端代打）；日K：期交所官方每日行情（一般交易時段＝日盤）的近月。
const STOCK_FUT = { cdf: { cid: "CDF", kind: "4", name: "台積電期" }, ccf: { cid: "CCF", kind: "4", name: "聯電期" }, nyf: { cid: "NYF", kind: "5", name: "台灣50期" } };
// 2026-12-03 使用者：自選股「熱門股票期貨」「小型股票期貨」放真的股期近月（照 XQ：FIPJF*1 台光電期近月、FISFF*1 小型台光電期近月）。
// 上面三個以外的股期：代號＝兩個英文字母＋F，前端在網址帶 k＝期交所 KindID（4 股票期貨、5 ETF 期貨、8 小型股票期貨、9 小型 ETF 期貨）
function stockFutCfg(id, kind) {
  if (STOCK_FUT[id]) return STOCK_FUT[id];
  if (id === "tmf") return { cid: "TMF", kind: "1", name: "微型台指期" };   // 2026-12-03 使用者：微型台指近月也放自選股（照 XQ），走同一套（2026-12-11 起分K＝期交所 MIS／Yahoo，不再用永豐）
  const k = String(kind || "");
  if (!/^[a-z]{2}f$/.test(String(id || "")) || !/^[4589]$/.test(k)) return null;
  return { cid: String(id).toUpperCase(), kind: k, name: String(id).toUpperCase() + "期" };
}
const sfNum = (v) => { const n = Number(String(v == null ? "" : v).replace(/,/g, "")); return Number.isFinite(n) && String(v).trim() !== "" ? n : null; };
async function stockFutNear(cfg, marketType, staleOpt) {   // marketType "0" 日盤（…-F）、"1" 夜盤（…-M）；回近月那一列，沒有就 null；staleOpt 見 txfNearQuote
  const j = await txfMis("getQuoteList", { MarketType: marketType, SymbolType: "F", KindID: cfg.kind, CID: cfg.cid, ExpireMonth: "", RowSize: "全部", PageNo: "", SortColumn: "", AscDesc: "A" }, 8000, Object.assign({ backendFirst: true }, staleOpt || {}));
  const re = new RegExp("^" + cfg.cid + "[A-L][0-9]-" + (marketType === "1" ? "M" : "F") + "$");
  return ((j && j.RtData && j.RtData.QuoteList) || []).find((x) => re.test(String(x.SymbolID || ""))) || null;
}
function stockFutQuoteOut(q) {
  if (!q) return null;
  const price = sfNum(q.CLastPrice), ref = sfNum(q.CRefPrice);
  if (price === null || !(price > 0)) return null;
  const chg = ref ? Math.round((price - ref) * 100) / 100 : null;
  return { symbol: q.SymbolID, price, ref, change: chg, pct: ref ? Math.round(chg / ref * 10000) / 100 : null, open: sfNum(q.COpenPrice), high: sfNum(q.CHighPrice), low: sfNum(q.CLowPrice),
    volume: sfNum(q.CTotalVolume) || 0, date: String(q.CDate || ""), time: String(q.CTime || "").replace(/^([0-9]{2})([0-9]{2}).*$/, "$1:$2") };
}
async function stockFutIntraday(cfg, tf, ctx, origin) {
  // 期交所（後端代打）讀不到時：整張圖改用別的來源，不要整張圖空白。
  // 2026-12-11 起不再用後端永豐 Kbars（live=1，期貨 API 會被限制）→ 當盤用台灣版 Yahoo 近一（5 分K＝Yahoo 5 分K 好幾天、1 分K＝這個交易日的 1 分K，10 秒內共用），
  // 前面再接 futHistoryBars 比它還早的；最新那一盤的漲跌照 Yahoo 的參考價
  // 2026-12-21（台指期 K 線開很慢，股期同一套）：前幾天的 K 棒一開始就去拿、找近月可以先用 1 分鐘內那份、日盤夜盤分K 同時抓，不再一趟等一趟
  const histP = futHistoryBars(cfg.cid + "R1", tf, ctx, origin).catch(() => null);
  const histOnly = async (why) => {
    let y = null;
    try { y = await yahooFutChart(cfg.cid, tf === "5m" ? "5m" : "tick", 10000); } catch (eY) { /* Yahoo 也讀不到就只剩前幾天 */ }
    const cur = y ? y.bars : [];
    // 當盤 Yahoo 也沒有：整張圖只靠這一份（含正在走的那一盤），要新的（見 futHistoryBars 的 fresh）
    const hist = (cur.length ? await histP : await futHistoryBars(cfg.cid + "R1", tf, ctx, origin, { fresh: true }).catch(() => null)) || [];
    const firstCur = cur.length ? cur[0].ts : Infinity;
    const bars = futSessRefs(hist.filter((b) => b.ts < firstCur).concat(cur));
    if (bars.length && y && y.ref && cur.length) {
      const lastSess = futSessionOf(bars[bars.length - 1].ts);
      for (const b of bars) if (futSessionOf(b.ts) === lastSess) b.ref = y.ref;
    }
    if (bars.length) return bars;
    throw new Error(cfg.name + "：" + why);
  };
  let day = null;
  try { day = await stockFutNear(cfg, "0", { staleMs: 60000, ctx }); } catch (eQ) { return histOnly("期交所讀不到（" + String(eQ).slice(0, 60) + "）"); }
  if (!day) return histOnly("期交所沒有近月報價");
  const toBars = (rt, dateOf, ref) => {
    const out = [];
    for (const t of ((rt && rt.Ticks) || [])) {
      const hh = Number(String(t[0]).slice(0, 2)), mm = Number(String(t[0]).slice(2, 4));
      const b = { open: sfNum(t[1]), high: sfNum(t[2]), low: sfNum(t[3]), close: sfNum(t[4]), volume: sfNum(t[5]) || 0, ref };
      const base = dateOf(hh);
      if (!(b.open > 0) || !(b.high > 0) || !(b.low > 0) || !(b.close > 0) || !base || !Number.isFinite(hh)) continue;
      b.ts = base + (hh * 60 + mm) * 60000 - 8 * 3600000 - 60000;   // Ticks 是收盤時間，K 棒用開始時間
      out.push(b);
    }
    return out;
  };
  let dj = null;
  const njP = txfMis("getChartData1M", { SymbolID: day.SymbolID.replace(/-F$/, "-M"), CID: cfg.cid, MarketType: "1", SymbolType: "F", KindID: cfg.kind }, 8000, { backendFirst: true });
  njP.catch(() => {});   // 日盤失敗改走 histOnly 時用不到夜盤這份
  try { dj = await txfMis("getChartData1M", { SymbolID: day.SymbolID, CID: cfg.cid, MarketType: "0", SymbolType: "F", KindID: cfg.kind }, 8000, { backendFirst: true }); }
  catch (eC) { return histOnly("期交所分K讀不到"); }
  const drt = (dj && dj.RtData) || {};
  const cd = String((drt.Quote && drt.Quote.CDate) || day.CDate || "");
  const dayBase = Date.UTC(Number(cd.slice(0, 4)), Number(cd.slice(4, 6)) - 1, Number(cd.slice(6, 8)));
  let bars = toBars(drt, () => (Number.isFinite(dayBase) ? dayBase : null), sfNum(day.CRefPrice));
  try {   // 夜盤 17:25～隔天 05:00：Ticks 沒有日期，用現在台北時間推開始那天（15:00 以前＝前一個晚上；週末、休市日往前找到最近的交易日）
    const nj = await njP;   // 上面跟日盤同時發出去的那一趟
    const nrt = (nj && nj.RtData) || {};
    const nowT = new Date(Date.now() + 8 * 3600000);
    const sd = new Date(Date.parse(twOnOrBeforeTradingDay(twYmd(nowT.getUTCHours() < 15 ? Date.now() - 86400000 : undefined)) + "T00:00:00Z"));
    let night = toBars(nrt, (hh) => (hh >= 15 ? sd.getTime() : sd.getTime() + 86400000), sfNum(nrt.Quote && nrt.Quote.CRefPrice));
    const lastN = night.length ? night[night.length - 1].ts : 0;
    // 日期推錯就不放；太舊的也不放（那是期交所還沒換掉的上一盤），但緊接在最近那個日盤後面的（週日、連假）要留
    if (lastN > Date.now() + 120000 || (lastN && Date.now() - lastN > 30 * 3600000 && dayBase !== sd.getTime())) night = [];
    bars = bars.concat(night).sort((a, c) => a.ts - c.ts);
  } catch (eN) { /* 沒有夜盤就只有日盤 */ }
  try {   // 前面接前幾天的日盤＋夜盤（2026-12-11 起：後端存的期交所分K＋Yahoo 5 分K，不再是永豐 Kbars）：只拿比今天第一根還早的
    const hist = await histP;   // 一開始就發出去的那一趟（抓不到是 null）
    if (!hist) throw new Error("沒有前幾天的 K 棒");
    const firstCur = bars.length ? bars[0].ts : Infinity;
    const older = hist.filter((b) => b.ts < firstCur);
    if (older.length) bars = older.concat(bars);
  } catch (eH) { /* 後端沒有就只有今天 */ }
  if (tf === "1m") return bars;
  const bucket = new Map();
  for (const b of bars) {
    const k = Math.floor(b.ts / 300000), g = bucket.get(k);
    if (!g) bucket.set(k, { ts: k * 300000, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume, ref: b.ref });
    else { g.high = Math.max(g.high, b.high); g.low = Math.min(g.low, b.low); g.close = b.close; g.volume += b.volume; }
  }
  return Array.from(bucket.keys()).sort((a, c) => a - c).map((k) => bucket.get(k));
}
async function stockFutDaily(cfg, ctx, origin) {   // 期交所每日行情 CSV（Big5），最近 6 個月「一般」交易時段、到期月份最小那檔＝近月；今天還沒進官方資料就用即時報價補一根
  // 2026-12-12 使用者（日K 日盤夜盤要連續）：跟台指期一樣改全盤——一般列併同一天同一合約的「盤後」列（前一晚夜盤）；最新的夜盤先長成下一個交易日那根
  const cache = (globalThis.__sfDaily2 = globalThis.__sfDaily2 || {});
  const today = new Date(Date.now() + 8 * 3600000);
  const f = (d) => d.getUTCFullYear() + "/" + String(d.getUTCMonth() + 1).padStart(2, "0") + "/" + String(d.getUTCDate()).padStart(2, "0");
  const st = await futDailyStore(cfg.cid), fresh = futStoreFresh(st);
  const withNight = (r) => (r.nOpen > 0 ? { day: r.day, month: r.month, open: r.nOpen, high: Math.max(r.high, r.nHigh), low: Math.min(r.low, r.nLow), close: r.close, volume: r.volume + (r.nVolume || 0), change: r.change, settle: r.settle, hasNight: true } : r);
  // 6 個月同時抓（原本一個月一個月等，日K 要 8 秒）
  const monthRows = await Promise.all([5, 4, 3, 2, 1, 0].map(async (i) => {
    const first = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    const last = i === 0 ? today : new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    const key = cfg.cid + ":" + first.getUTCFullYear() + "-" + (first.getUTCMonth() + 1);
    const mine = futStoreMonth(st, first.toISOString().slice(0, 7));
    if (mine && (i > 0 || fresh)) return mine.map(withNight);
    const hit = cache[key];
    if (hit && Date.now() - hit.at < (i === 0 ? 300000 : 6 * 3600000)) return hit.rows;
    try {
      const r = await taifexCsvAsk(cfg.cid, f(first), f(last));
      const text = new TextDecoder("big5").decode(await r.arrayBuffer());
      const mrows = [], nightOf = new Map();
      for (const line of text.split(String.fromCharCode(10))) {
        const c = line.split(",");
        if (c.length < 10 || !/^[0-9]{4}[/][0-9]{2}[/][0-9]{2}$/.test(c[0])) continue;
        const month = String(c[2]).trim(), sess = String(c[17]).trim();
        if (!/^[0-9]{6}$/.test(month) || (sess !== "一般" && sess !== "盤後")) continue;
        const b = { open: sfNum(c[3]), high: sfNum(c[4]), low: sfNum(c[5]), close: sfNum(c[6]) };
        if (!(b.open > 0) || !(b.high > 0) || !(b.low > 0) || !(b.close > 0)) continue;
        const day = c[0].replace(/[/]/g, "-");
        if (sess === "盤後") { nightOf.set(day + "|" + month, { open: b.open, high: b.high, low: b.low, volume: sfNum(c[9]) || 0 }); continue; }
        mrows.push({ day, month, open: b.open, high: b.high, low: b.low, close: b.close, volume: sfNum(c[9]) || 0, change: sfNum(c[7]), settle: sfNum(c[10]) });
      }
      for (const row of mrows) {
        const n = nightOf.get(row.day + "|" + row.month);
        if (n) Object.assign(row, { open: n.open, high: Math.max(row.high, n.high), low: Math.min(row.low, n.low), volume: row.volume + n.volume, hasNight: true });
      }
      if (!mrows.length && mine) return mine.map(withNight);
      cache[key] = { at: Date.now(), rows: mrows };
      return mrows;
    } catch (e) { return mine ? mine.map(withNight) : []; }   // 期交所抓不到：用存檔的，存檔也沒有就少這個月
  }));
  const rows = [].concat.apply([], monthRows);
  const nearOf = new Map();
  for (const row of rows) { const cur = nearOf.get(row.day); if (!cur || row.month < cur.month) nearOf.set(row.day, row); }
  const bars = Array.from(nearOf.keys()).sort().map((d) => { const r = nearOf.get(d), b = { ts: d + "T00:00:00+00:00", open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume, closeTime: "13:45", noNight: !r.hasNight };
    if (Number.isFinite(r.change) && r.close - r.change > 0) b.ref = Math.round((r.close - r.change) * 100) / 100;   // 2027-01-02 例行檢查：漲跌跟官方、自選股一樣對「前一個交易日的結算價」算（原本拿前一根收盤，換月那天還拿兩個月份比，差到 4%）
    return b; });
  // 夜盤 5 分K（後端存的期交所分K＋Yahoo 近一），最多等 4 秒；官方最後幾根還沒有盤後列、補上去的那一根都用它
  let hist5 = null;
  const nightAgg = async (fromDay, toDay) => {
    if (hist5 === null) {
      try { hist5 = await Promise.race([futHistoryBars(cfg.cid + "R1", "5m", ctx, origin, { fresh: true }), new Promise((res) => setTimeout(() => res([]), 4000))]); } catch (eH) { hist5 = []; }
      if (!Array.isArray(hist5)) hist5 = [];
    }
    const openAt = Date.parse(toDay + "T08:45:00+08:00");
    let cut = Date.parse(fromDay + "T15:00:00+08:00");
    // 官方資料還沒更新的空檔中間夾著日盤的 K 棒 → 只拿最後一個日盤之後的夜盤
    for (const x of hist5) { const mm = (Math.floor(x.ts / 60000) + 480) % 1440; if (typeof x.ts === "number" && x.ts >= cut && x.ts < openAt && mm >= 525 && mm < 825) cut = x.ts + 1; }
    const nb = hist5.filter((x) => typeof x.ts === "number" && x.ts >= cut && x.ts < openAt && x.open > 0 && x.high > 0 && x.low > 0 && x.close > 0);
    return nb.length ? { open: nb[0].open, high: Math.max.apply(null, nb.map((x) => x.high)), low: Math.min.apply(null, nb.map((x) => x.low)), close: nb[nb.length - 1].close, volume: nb.reduce((t, x) => t + (x.volume || 0), 0), endTs: nb[nb.length - 1].ts + 300000 } : null;
  };
  try {
    for (let i = Math.max(1, bars.length - 3); i < bars.length; i++) {
      if (!bars[i].noNight) continue;
      const nA = await nightAgg(bars[i - 1].ts.slice(0, 10), bars[i].ts.slice(0, 10));
      if (nA) Object.assign(bars[i], { open: nA.open, high: Math.max(bars[i].high, nA.high), low: Math.min(bars[i].low, nA.low), volume: bars[i].volume + nA.volume });
    }
  } catch (eF) { /* 補不到就是日盤那根 */ }
  bars.forEach((b) => { delete b.noNight; });
  try {
    // 2026-12-03：期交所擋後端時補今天日盤那根（所有股期近月、微型台指都有）。2026-12-11 起不再用永豐 Kbars（期貨 API 會被限制）→ 改用台灣版 Yahoo 近一。
    // 2026-12-11 審查：Yahoo 報價的開高低、量是整個交易日的（含前一晚夜盤，12/11 台指期夜盤開 39017、日盤開 37500），不能當日盤那根 →
    //   用 Yahoo 5 分K 裡最後一個日盤（08:45～13:45）的 K 棒合成：開＝第一根開、高低＝最高最低、收＝最後一根收、量＝加總
    //   （5 分K 白天晚上都有今天的日盤；1 分K 晚上就換成下一個交易日、沒有今天日盤）。報價最新成交還在同一天的日盤時，收盤價、參考價用報價的（比 5 分K 即時）
    let q = stockFutQuoteOut(await stockFutNear(cfg, "0").catch(() => null));
    if (!q) {
      const [yc, yq] = await Promise.all([yahooFutChart(cfg.cid, "5m", 30000).catch(() => null), yahooFutQuotes([cfg.cid], { plain: true }).catch(() => ({}))]);
      const dayOf = (ts) => Math.floor((ts + 8 * 3600000) / 86400000);
      const dayB = ((yc && yc.bars) || []).filter((b) => { const mm = (Math.floor(b.ts / 60000) + 480) % 1440; return mm >= 525 && mm < 825; });
      if (dayB.length) {
        const dn = dayOf(dayB[dayB.length - 1].ts), g = dayB.filter((b) => dayOf(b.ts) === dn), date = new Date(dn * 86400000).toISOString().slice(0, 10).split("-").join("");
        const y = yq[cfg.cid], live = y && y.session === "day" && y.date === date ? y : null, price = live ? live.price : g[g.length - 1].close;
        q = { open: g[0].open, high: Math.max.apply(null, g.map((b) => b.high).concat(price)), low: Math.min.apply(null, g.map((b) => b.low).concat(price)), price,
          volume: g.reduce((a, b) => a + (b.volume || 0), 0), date, ref: live ? live.ref : undefined };
      }
    }
    const qd = q && q.date ? q.date.slice(0, 4) + "-" + q.date.slice(4, 6) + "-" + q.date.slice(6, 8) : "";
    const lastDay = bars.length ? bars[bars.length - 1].ts.slice(0, 10) : "";
    if (q && qd > lastDay && q.open > 0 && q.high > 0 && q.low > 0) {
      const nA = lastDay ? await nightAgg(lastDay, qd) : null;
      bars.push(nA ? { ts: qd + "T00:00:00+00:00", open: nA.open, high: Math.max(q.high, nA.high), low: Math.min(q.low, nA.low), close: q.price, volume: (q.volume || 0) + nA.volume, closeTime: "13:45", ref: q.ref }
        : { ts: qd + "T00:00:00+00:00", open: q.open, high: q.high, low: q.low, close: q.price, volume: q.volume, closeTime: "13:45", ref: q.ref });
    } else if (lastDay) {
      // 日盤還沒開（夜盤時間、週末、假日）：官方最後一天之後的夜盤組成下一個交易日那根（星期五夜盤＝下週一；放假前一晚＝假期後第一天）
      const nd = qd > lastDay ? qd : twStepTradingDay(lastDay, 1);
      const nA = await nightAgg(lastDay, nd);
      if (nA) {
        const last = bars[bars.length - 1], lastRow = nearOf.get(lastDay);
        // 參考價：官方最後一天那個合約的結算價（夜盤的參考價），沒有才用最後一天日盤收盤
        bars.push({ ts: nd + "T00:00:00+00:00", open: nA.open, high: nA.high, low: nA.low, close: nA.close, volume: nA.volume, closeTime: "夜盤 " + new Date(Math.min(nA.endTs, Date.now()) + 8 * 3600000).toISOString().slice(11, 16), ref: lastRow && lastRow.settle > 0 ? lastRow.settle : last.close });
      }
    }
  } catch (e) { /* 即時報價抓不到就停在官方最後一天 */ }
  return bars;
}
async function txfYahooTw() {
  const cache = (globalThis.__txfYahoo = globalThis.__txfYahoo || {});
  if (cache.at && Date.now() - cache.at < 3000 && cache.data) return cache.data;   // 2026-12-03 使用者：台指期報價要快一點（6 秒 → 3 秒）
  const knownP = yahooFutDayDates();   // 2026-12-11 審查：夜盤放回真的那個晚上要交易日曆（假日），同時問、1 分鐘內共用
  const r = await fetch("https://tw.stock.yahoo.com/_td-stock/api/resource/FinanceChartService.ApacLibraCharts;symbols=%5B%22WTX%26%22%5D;type=tick", {
    headers: { "user-agent": "Mozilla/5.0", accept: "application/json" },
    cf: { cacheTtlByStatus: { "200-299": 3, "300-599": 0 }, cacheEverything: true }
  });
  if (!r.ok) throw new Error("Yahoo 台指期 HTTP " + r.status);
  const j = await r.json();
  const c = j && j[0] && j[0].chart, m = c && c.meta, qt = (c && c.quote) || {};
  const price = Number(qt.price !== undefined ? qt.price : (m && m.regularMarketPrice)), ref = Number(m && m.previousClose), sec = Number(m && m.regularMarketTime);
  if (!c || !Number.isFinite(price) || !Number.isFinite(ref) || ref <= 0 || !Number.isFinite(sec)) throw new Error("Yahoo 台指期資料不完整");
  const tq = (c.indicators && c.indicators.quote && c.indicators.quote[0]) || {}, stamps = c.timestamp || [], bars = [];
  for (let i = 0; i < stamps.length; i++) {
    const b = { open: tq.open && tq.open[i], high: tq.high && tq.high[i], low: tq.low && tq.low[i], close: tq.close && tq.close[i] };
    if (!Number.isFinite(b.open) || !Number.isFinite(b.high) || !Number.isFinite(b.low) || !Number.isFinite(b.close)) continue;
    bars.push({ ts: (stamps[i] - 60) * 1000, open: b.open, high: b.high, low: b.low, close: b.close, volume: (tq.volume && tq.volume[i]) || 0, ref });
  }
  // 2026-12-11：星期五晚上的夜盤 Yahoo 標成星期日（未來的時間、K 線圖會跑到右邊外面），改回真的那個晚上（見 yahooFutFixNight）；
  // 最新成交時間（regularMarketTime）也一樣：sec 跟最後一根 K 棒挪一樣多，改回真的時間（首頁台指期那格的日期、時間用它）。
  // tradeDay＝日線用的「交易日」：Yahoo 標的時間在 15:00 以前（過午夜～開盤前、日盤）照它標的日期（＝下一個交易日，跟期交所夜盤 CDate 一樣，星期五夜盤過午夜＝下週一）；
  // 晚上 15:00 以後用真的那天（還不換日），不會跑出星期日的日K
  const fixed = yahooFutFixNight(bars, 60000, await knownP);
  const lagSec = bars.length && fixed.length ? Math.round((bars[bars.length - 1].ts - fixed[fixed.length - 1].ts) / 1000) : 0;
  const rawT = new Date((sec + 8 * 3600) * 1000), sec0 = sec - lagSec;
  const realSec = sec0 - Math.max(0, Math.ceil((sec0 * 1000 - Date.now() - 120000) / 86400000)) * 86400;
  const tradeDay = (rawT.getUTCHours() < 15 ? rawT : new Date((realSec + 8 * 3600) * 1000)).toISOString().slice(0, 10).split("-").join("");
  const data = { price, ref, sec: realSec, tradeDay, volume: Number(qt.volume) || 0, month: txfNearMonthOf(new Date((realSec + 8 * 3600) * 1000)), bars: fixed };
  cache.at = Date.now(); cache.data = data;
  return data;
}
// 期交所官方每日行情（CSV、Big5）最近 20 天的日盤（一般交易時段），每天取到期月份最小的那一檔＝近月；回最後一個交易日：
// { day, month(6 碼), open, high, low, close, change(漲跌價，對前一日結算價), pct, volume, settle }
async function txfLastDayClose() {
  const cache = (globalThis.__txfLastDay = globalThis.__txfLastDay || {});
  if (cache.at && Date.now() - cache.at < 300000 && cache.row) return cache.row;
  const st = await futDailyStore("TX"), sl = st.length ? st.find((r) => r.day === st[st.length - 1].day) : null;   // 同一天第一列＝近月
  const kept = sl ? Object.assign({ pct: Number.isFinite(sl.change) && sl.close !== sl.change ? Math.round(sl.change / (sl.close - sl.change) * 10000) / 100 : null }, sl) : null;
  if (kept && futStoreFresh(st)) { cache.at = Date.now(); cache.row = kept; return kept; }
  const today = new Date(Date.now() + 8 * 3600000);
  const from = new Date(today.getTime() - 20 * 86400000);
  const f = (d) => d.getUTCFullYear() + "/" + String(d.getUTCMonth() + 1).padStart(2, "0") + "/" + String(d.getUTCDate()).padStart(2, "0");
  const r = await taifexCsvAsk("TX", f(from), f(today)).catch((e) => { if (kept) return null; throw e; });
  if (!r) return kept;
  const text = new TextDecoder("big5").decode(await r.arrayBuffer());
  const num = (v) => { const n = Number(String(v == null ? "" : v).replace(/,/g, "")); return Number.isFinite(n) && String(v).trim() !== "" ? n : null; };
  const nearOf = new Map();
  for (const line of text.split(String.fromCharCode(10))) {
    const c = line.split(",");
    if (c.length < 11 || !/^[0-9]{4}[/][0-9]{2}[/][0-9]{2}$/.test(c[0])) continue;
    const month = String(c[2]).trim();
    if (!/^[0-9]{6}$/.test(month) || String(c[17]).trim() !== "一般") continue;
    const close = num(c[6]);
    if (close === null || close <= 0) continue;
    const day = c[0].replace(/[/]/g, "-");
    const cur = nearOf.get(day);
    if (!cur || month < cur.month) nearOf.set(day, { day, month, open: num(c[3]), high: num(c[4]), low: num(c[5]), close, change: num(c[7]), pct: num(String(c[8]).replace("%", "")), volume: num(c[9]) || 0, settle: num(c[10]) });
  }
  const days = Array.from(nearOf.keys()).sort();
  if (!days.length) throw new Error("期交所每日行情沒有日盤資料");
  const row = nearOf.get(days[days.length - 1]);
  cache.at = Date.now(); cache.row = row;
  return row;
}

function pickListsCacheSeconds(nowMs) {
  // 每日名單那支 API 要快取幾秒：平常 120；台北時間 13:09～13:31（尾盤預告出來那一段）20
  const t = new Date(nowMs + 8 * 3600000), hm = t.getUTCHours() * 60 + t.getUTCMinutes();
  return hm >= 13 * 60 + 9 && hm < 13 * 60 + 31 ? 20 : 120;
}

function dayQuery(url) {   // 只放行 ?date=YYYY-MM-DD（選股頁切「前一天」）：別的參數不轉，免得每個人各快取一份
  const d = url.searchParams.get("date") || "";
  return /^\\d{4}-\\d{2}-\\d{2}$/.test(d) ? "?date=" + d : "";
}
function pickQuery(url) {   // 選股頁條件那兩份：日期＋週、月線＋ETF 專區（u=etf）
  const tf = url.searchParams.get("tf") || "", q = dayQuery(url), more = [tf === "w" || tf === "m" ? "tf=" + tf : "", url.searchParams.get("u") === "etf" ? "u=etf" : ""].filter(Boolean).join("&");
  return more ? (q ? q + "&" : "?") + more : q;
}
async function proxyHanstockBars(pathname, cacheSeconds = 20) {
  // 代理到 Railway 上 HanStock 主要服務自己的 Hub API（用 Railway 專屬網址，
  // 不依賴 hanstock.xyz 這個要續約的自訂網域，到期也不受影響）。
  // 歷史/K棒類做短暫快取，避免 tw-groups 流量直接反映成後端服務的負載；
  // 盤中訊號類傳 cacheSeconds=0：Cloudflare 跟瀏覽器各快取 20 秒，加上頁面
  // 15 秒輪詢，使用者實際看到訊號會比另一台直接推播的電腦慢將近 30 秒。
  const upstream = "https://hanstock-production-b872.up.railway.app" + pathname;
  const live = !(cacheSeconds > 0);
  const resp = await fetch(upstream, {
    headers: { Accept: "application/json", "User-Agent": "tw-groups/1.0 (+https://tw-groups.judystock.workers.dev)" },
    // 只快取成功的回應：2026-10-09 後端重新部署那兩分鐘回錯誤，原本錯誤也照樣在 Cloudflare 跟瀏覽器
    // 各快取 10 分鐘，醞釀／發動前端每分鐘重試都拿到快取的錯誤，一直卡在「讀取中」。
    cf: live ? { cacheTtl: 0, cacheEverything: false } : { cacheTtlByStatus: { "200-299": cacheSeconds, "300-599": 0 }, cacheEverything: true }
  });
  const body = await resp.text();
  // 「歷史回補處理中」的空 K 棒不讓瀏覽器快取：後端幾十秒內就補好，快取住的話使用者再按也還是空的（2026-11-27 6782 切不到 5 分K）
  const pendingEmpty = /"bars":\\s*\\[\\]/.test(body) && /"history_ok":\\s*false/.test(body);
  return new Response(body, {
    status: resp.status,
    headers: {
      "content-type": "application/json; charset=UTF-8",
      "cache-control": live || !resp.ok || pendingEmpty ? "no-store" : "public, max-age=" + cacheSeconds
    }
  });
}

async function proxyHanstockPost(pathname, request) {
  // 自選股（2026-10-05 使用者）：同步碼放在 POST 內容裡原樣轉給後端，不放網址、不快取
  const body = await request.text();
  if (body.length > 270000) return Response.json({ status: "error", error: "清單太大了" }, { status: 413 });
  const resp = await fetch("https://hanstock-production-b872.up.railway.app" + pathname, {
    method: "POST",
    headers: { "content-type": "application/json", Accept: "application/json", "User-Agent": "tw-groups/1.0 (+https://tw-groups.judystock.workers.dev)" },
    body
  });
  return new Response(await resp.text(), {
    status: resp.status,
    headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store" }
  });
}

// 每500個請求抽樣寫入1次KV（KV 免費方案一天只能寫 1,000 次）。0.05 時 2026-10-11 收到 Cloudflare 警告信改 0.01；
// 2026-10-15 一天約 5 萬次請求又用到寫入上限的一半，再降到 0.002（一天 10 萬次請求也只寫 200 次）。
const USAGE_SAMPLE_RATE = 0.002;
const USAGE_BUCKET_MINUTES = 15;
// 2026-11-10 使用者：5000 比平常開盤時段（09:00～11:00，5～9 個分頁／裝置同時開）的用量還低，每天早上都響 → 調高到 8000，另外加「全天累計」警報。
// 2026-12-30 使用者已經是付費方案（每月含 1,000 萬次，平均一天約 33 萬次），原本照免費方案設的門檻平常日就會響 → 15 分鐘 20,000、全天 300,000。
const DEFAULT_USAGE_ANOMALY_THRESHOLD = 20000; // 每15分鐘估計請求數超過這個值才發警報；可用環境變數USAGE_ANOMALY_THRESHOLD覆蓋
// 全天累計警報：照 UTC 日（台灣 08:00 起算）加總；超過門檻發一次（當天不再重複）。可用環境變數USAGE_DAILY_THRESHOLD覆蓋
const DEFAULT_USAGE_DAILY_THRESHOLD = 300000;

function usageBucketKey(date) {
  const d = new Date(date);
  const minute = d.getUTCMinutes() - (d.getUTCMinutes() % USAGE_BUCKET_MINUTES);
  const bucketStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), minute));
  return "reqcount:" + bucketStart.toISOString().slice(0, 16);
}

function recordSampledRequest(env, ctx) {
  // KV沒有原子遞增、抽樣寫入本身也有競態，估計值本來就是概算，用來抓
  // 「暴增好幾倍」這種明顯異常已經足夠，不追求精確計數。
  if (!env || !env.USAGE_KV || !ctx || Math.random() >= USAGE_SAMPLE_RATE) return;
  ctx.waitUntil((async () => {
    try {
      const key = usageBucketKey(new Date());
      const current = parseInt((await env.USAGE_KV.get(key)) || "0", 10) || 0;
      const increment = Math.round(1 / USAGE_SAMPLE_RATE);
      await env.USAGE_KV.put(key, String(current + increment), { expirationTtl: 172800 });
    } catch (err) {
      // 計數失敗不影響正常請求處理，靜默略過。
    }
  })());
}

async function checkUsageAnomaly(env) {
  if (!env.USAGE_KV) return null;
  // Cron觸發當下「現在」已經跨進下一個bucket，往前退幾分鐘才會落在剛結束
  // 的那個完整bucket裡，不會查到還沒收滿的當前bucket。
  const key = usageBucketKey(new Date(Date.now() - 5 * 60 * 1000));
  const raw = await env.USAGE_KV.get(key);
  const estimatedRequests = parseInt(raw || "0", 10) || 0;
  const threshold = parseInt(env.USAGE_ANOMALY_THRESHOLD, 10) || DEFAULT_USAGE_ANOMALY_THRESHOLD;
  return { key: key, estimatedRequests: estimatedRequests, threshold: threshold, anomalous: estimatedRequests > threshold };
}

// /api/usage（2026-10-12 使用者：今天開盤要檢查流量）：讀用量監控的抽樣計數，算台灣時間今天每小時的估計請求數。
// 只讀一天的 bucket（最多 96 個 KV 讀取），結果在同一個執行環境裡留 5 分鐘，不會把 KV 免費讀取額度用掉。
// ?date=YYYY-MM-DD 看前一天（2026-10-15 KV 警告信：要看昨天到底多少請求）；bucket 只留 2 天。
let usageMemo = {};
let ipoMemo = null;   // 抽籤股：同一個 isolate 10 分鐘內直接回（2026-10-17：原本一次要 25～39 秒）
async function usageToday(env, date) {
  const twNow = new Date(Date.now() + 8 * 3600000);
  const twDate = date || twNow.toISOString().slice(0, 10);
  const memo = usageMemo[twDate];
  if (memo && Date.now() - memo.at < 300000) return memo.body;
  const startUtc = Date.parse(twDate + "T00:00:00Z") - 8 * 3600000;
  const endUtc = Math.min(Date.now(), startUtc + 24 * 3600000 - 1);
  const keys = [];
  for (let t = startUtc; t <= endUtc; t += USAGE_BUCKET_MINUTES * 60000) keys.push(usageBucketKey(new Date(t)));
  const values = await Promise.all(keys.map((k) => env.USAGE_KV.get(k).catch(() => null)));
  const byHour = {};
  let total = 0, peak = { at: null, requests: 0 };
  keys.forEach((k, i) => {
    const n = parseInt(values[i] || "0", 10) || 0;
    if (!n) return;
    const tw = new Date(Date.parse(k.slice(9) + ":00Z") + 8 * 3600000).toISOString();
    const hour = tw.slice(11, 13);
    byHour[hour] = (byHour[hour] || 0) + n;
    total += n;
    if (n > peak.requests) peak = { at: tw.slice(11, 16), requests: n };
  });
  const body = {
    status: "ok", date: twDate, asOf: date ? null : twNow.toISOString().slice(11, 16), estimatedRequests: total, byHour, peak15m: peak,
    sampleRate: USAGE_SAMPLE_RATE, alertThreshold15m: parseInt(env.USAGE_ANOMALY_THRESHOLD, 10) || DEFAULT_USAGE_ANOMALY_THRESHOLD,
    alertThresholdDaily: parseInt(env.USAGE_DAILY_THRESHOLD, 10) || DEFAULT_USAGE_DAILY_THRESHOLD,
    planMonthlyLimit: 10000000,
    note: "每 " + Math.round(1 / USAGE_SAMPLE_RATE) + " 個請求抽樣記 1 次再乘回去，是估計值；時間是台灣時間；5 分鐘更新一次"
  };
  usageMemo[twDate] = { at: Date.now(), body };
  return body;
}

// 全天累計（UTC 日）：把今天 00:00 UTC 到現在的 15 分鐘 bucket 加起來（最多 96 次 KV 讀取，排程每 15 分鐘一次）。
// 超過門檻時在 KV 記一個旗標（USAGE_KV 一天只多寫這 1 次），當天不再重複通知。
async function checkDailyUsage(env, nowMs) {
  if (!env.USAGE_KV) return null;
  const now = nowMs === undefined ? Date.now() : nowMs;
  const day = new Date(now).toISOString().slice(0, 10);
  const startUtc = Date.parse(day + "T00:00:00Z");
  const keys = [];
  for (let t = startUtc; t <= now; t += USAGE_BUCKET_MINUTES * 60000) keys.push(usageBucketKey(new Date(t)));
  const values = await Promise.all(keys.map((k) => env.USAGE_KV.get(k).catch(() => null)));
  const total = values.reduce((a, v) => a + (parseInt(v || "0", 10) || 0), 0);
  const threshold = parseInt(env.USAGE_DAILY_THRESHOLD, 10) || DEFAULT_USAGE_DAILY_THRESHOLD;
  const flagKey = "reqalert-day:" + day;
  let alreadyNotified = false;
  if (total > threshold) alreadyNotified = !!(await env.USAGE_KV.get(flagKey).catch(() => null));
  return { day: day, flagKey: flagKey, estimatedRequests: total, threshold: threshold, anomalous: total > threshold && !alreadyNotified };
}

async function notifyDiscordDailyUsage(env, result) {
  if (!env.DISCORD_WEBHOOK_URL) return;
  const message = "⚠️ tw-groups 全天請求量偏高｜UTC 日 " + result.day + "（台灣時間 08:00 起算）" +
    "｜累計估計 " + result.estimatedRequests + "（抽樣估算，非精確值）" +
    "｜門檻 " + result.threshold + "（付費方案每月含 1,000 萬次，平均一天約 33 萬次）";
  await fetch(env.DISCORD_WEBHOOK_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ content: message })
  });
  await env.USAGE_KV.put(result.flagKey, "1", { expirationTtl: 172800 }).catch(() => {});
}

async function notifyDiscordUsageAnomaly(env, result) {
  if (!env.DISCORD_WEBHOOK_URL) return;
  const windowLabel = result.key.replace("reqcount:", "");
  const message = "⚠️ tw-groups 請求量異常｜時段 " + windowLabel +
    "｜估計請求數 " + result.estimatedRequests + "（抽樣估算，非精確值）" +
    "｜門檻 " + result.threshold;
  await fetch(env.DISCORD_WEBHOOK_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ content: message })
  });
}

// 教學影片（2026-10-13 使用者：訊號教學、下方工具列各功能做影音教學）：mp4 放在 Workers 靜態檔案 public/tut-assets/，
// 網址用 /videos/<名字>.mp4 經過這裡：iPhone／iPad 的 Safari 播影片一定要 Range（206 分段），靜態檔案有沒有支援文件沒寫，這裡自己切。
// 2026-10-30 使用者：K 棒道場每堂課的「語音課程」mp3 放在 public/tut-assets/dj/，網址 /dojo-voice/<型態>.mp3，同樣要 Range（iPhone 播音檔也要）
async function serveTutorialVideo(request, env, url) {
  const isVoice = url.pathname.indexOf("/dojo-voice/") === 0;
  const name = url.pathname.slice((isVoice ? "/dojo-voice/" : "/videos/").length);
  const nameOk = isVoice ? /^[a-z0-9_-]{1,60}[.]mp3$/.test(name) : /^[a-z0-9_-]{1,60}[.]mp4$/.test(name);
  if (!nameOk || !env.ASSETS) return new Response("not found", { status: 404 });
  const res = await env.ASSETS.fetch(new Request(new URL((isVoice ? "/tut-assets/dj/" : "/tut-assets/") + name, url.origin).toString()));
  if (!res.ok) return new Response("not found", { status: 404 });
  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  const headers = { "content-type": isVoice ? "audio/mpeg" : "video/mp4", "accept-ranges": "bytes", "cache-control": "public, max-age=600" };
  const head = request.method === "HEAD";
  const m = /^bytes=([0-9]*)-([0-9]*)$/.exec(String(request.headers.get("range") || "").trim());
  if (m && (m[1] !== "" || m[2] !== "")) {
    let start, end;
    if (m[1] === "") { start = Math.max(0, size - parseInt(m[2], 10)); end = size - 1; }
    else { start = parseInt(m[1], 10); end = m[2] === "" ? size - 1 : Math.min(parseInt(m[2], 10), size - 1); }
    if (!(start <= end) || start >= size) return new Response(null, { status: 416, headers: { "content-range": "bytes */" + size } });
    return new Response(head ? null : buf.slice(start, end + 1), { status: 206,
      headers: Object.assign({}, headers, { "content-range": "bytes " + start + "-" + end + "/" + size, "content-length": String(end - start + 1) }) });
  }
  return new Response(head ? null : buf, { headers: Object.assign({}, headers, { "content-length": String(size) }) });
}

// 2026-11-05 使用者：Worker 自己記錄每 10 秒的即時價。美債 10 年期殖利率幾乎 24 小時在交易，但 Yahoo ^TNX 的分K 只有芝加哥選擇權交易所那段時間，亞洲時段是空的。
// 這個 Durable Object 用 alarm 每 10 秒向 TradingView 問一次即時價（TVC:US10Y），合成 1 分K，存在自己的儲存空間（每小時一個 key、留 4 天）；
// 圖表的 5 分／1 分把 Yahoo 最後一根之後的接上記錄的 K 棒（見 /api/idx-bars/tnx）。只記有即時價、而且最新價 3 分鐘內有更新的時候。
// 2026-11-06 使用者要日經、韓國、恒生的 1 分／5 分 K 圖也即時：Yahoo 這三個指數的分K 慢約 15 分鐘（報價是即時的、圖慢），一起記錄（TradingView 即時價，休市／暫停交易時沒有新價就不記）
const REC_SYMS = ["tnx", "n225", "kospi", "hsi"];
// 2026-11-06 例行檢查：日經收盤（台北 14:30）後 TradingView 偶爾還會更新時間（結算價之類），記錄器就記出一排平的 K 棒（14:45、18:31…）。
// 日經／韓國／恒生只在開盤時段才記、才接即時價（台北時間分鐘數：日經、韓國 08:00～14:35，恒生 09:30～16:10，週一到週五）；美債殖利率幾乎 24 小時，不限
const REC_SESSION = { n225: [480, 875], kospi: [480, 875], hsi: [570, 970] };
function recInSession(sym, ms) {
  const w = REC_SESSION[sym];
  if (!w) return true;
  const t = new Date(ms + 8 * 3600000), day = t.getUTCDay(), m = t.getUTCHours() * 60 + t.getUTCMinutes();
  return day >= 1 && day <= 5 && m >= w[0] && m <= w[1];
}
export class Recorder {
  constructor(state, env) { this.state = state; this.env = env; }
  async fetch(request) {
    const url = new URL(request.url);
    const al = await this.state.storage.getAlarm();
    if (al === null) await this.state.storage.setAlarm(Date.now() + 500);   // 鬧鐘沒在跑就叫起來（第一次、或中斷過）
    if (url.pathname === "/bars") return Response.json({ status: "ok", bars: await this.allBars(url.searchParams.get("sym") || "tnx") });
    return Response.json({ status: "ok", alarm: al });
  }
  async alarm() {
    try { await this.sample(); } catch (e) { /* 這次沒取到就算了，下一個 10 秒再取 */ }
    await this.state.storage.setAlarm(Date.now() + 10000);
  }
  async sample() {
    const tv = await tvQuotes();
    const nowMs = Date.now();
    for (const sym of REC_SYMS) {
      const q = tv[sym];
      if (!q || !Number.isFinite(q.price) || nowMs / 1000 - q.time > 180 || !recInSession(sym, nowMs)) continue;   // 沒有即時價（休市）、不在開盤時段就不記
      const key = Math.floor(nowMs / 60000) * 60000;
      let cur = await this.state.storage.get("cur:" + sym);
      if (cur && cur.ts !== key) { await this.saveBar(sym, cur); cur = null; }   // 上一分鐘結束：存進那個小時的 key
      if (!cur) cur = { ts: key, open: q.price, high: q.price, low: q.price, close: q.price, n: 1 };
      else { cur.high = Math.max(cur.high, q.price); cur.low = Math.min(cur.low, q.price); cur.close = q.price; cur.n += 1; }
      await this.state.storage.put("cur:" + sym, cur);
    }
  }
  async saveBar(sym, bar) {
    const hk = "bars:" + sym + ":" + new Date(bar.ts).toISOString().slice(0, 13);
    const arr = (await this.state.storage.get(hk)) || [];
    if (!arr.length || arr[arr.length - 1].ts < bar.ts) arr.push({ ts: bar.ts, open: bar.open, high: bar.high, low: bar.low, close: bar.close });
    await this.state.storage.put(hk, arr);
    if (new Date(bar.ts).getUTCMinutes() === 0) {   // 每小時清一次 4 天前的
      const old = await this.state.storage.list({ prefix: "bars:" + sym + ":", end: "bars:" + sym + ":" + new Date(bar.ts - 4 * 86400000).toISOString().slice(0, 13) });
      for (const k of old.keys()) await this.state.storage.delete(k);
    }
  }
  async allBars(sym) {
    const m = await this.state.storage.list({ prefix: "bars:" + sym + ":", limit: 120 });
    const out = [];
    for (const arr of m.values()) for (const b of arr) out.push(b);
    const cur = await this.state.storage.get("cur:" + sym);
    if (cur && (!out.length || out[out.length - 1].ts < cur.ts)) out.push({ ts: cur.ts, open: cur.open, high: cur.high, low: cur.low, close: cur.close });
    return out;
  }
}
let recPingAt = 0;
function recorderStub(env) { return env && env.RECORDER ? env.RECORDER.get(env.RECORDER.idFromName("main")) : null; }
async function recorderBars(env, sym) {   // 記錄的 1 分K（沒有綁定或失敗就是空的，圖照用 Yahoo）
  try {
    const stub = recorderStub(env);
    if (!stub) return [];
    const r = await stub.fetch("https://recorder/bars?sym=" + sym);
    const j = await r.json();
    return Array.isArray(j.bars) ? j.bars : [];
  } catch (e) { return []; }
}
function recorderPing(env, ctx) {   // 確認鬧鐘有在跑；同一個 isolate 一分鐘最多叫一次
  if (!env || !env.RECORDER || Date.now() - recPingAt < 60000) return;
  recPingAt = Date.now();
  const p = (async () => { try { await recorderStub(env).fetch("https://recorder/ping"); } catch (e) { /* 下次再叫 */ } })();
  if (ctx && ctx.waitUntil) ctx.waitUntil(p);
}
const WORKER_ENTRY = {
  async fetch(request, env, ctx) {
    if (!request.headers.get("x-internal")) recordSampledRequest(env, ctx);   // /api/live-bundle 裡面呼叫的子請求不重複計數
    const url = new URL(request.url);
    if (url.pathname.indexOf("/app.") === 0 && url.pathname.slice(-3) === ".js") return appJsResponse(request, url);
    if (url.pathname.indexOf("/videos/") === 0 || url.pathname.indexOf("/dojo-voice/") === 0) return await serveTutorialVideo(request, env, url);
    let barsRequest = null;
    if (url.pathname.indexOf("/api/bars1m/") === 0) {
      barsRequest = { isOneMin: true, code: url.pathname.slice("/api/bars1m/".length) };
    } else if (url.pathname.indexOf("/api/bars/") === 0) {
      barsRequest = { isOneMin: false, code: url.pathname.slice("/api/bars/".length) };
    }
    const codePattern = new RegExp("^[0-9A-Za-z]{1,10}$");
    if (barsRequest && codePattern.test(barsRequest.code)) {
      const isOneMin = barsRequest.isOneMin;
      const code = barsRequest.code;
      try {
        const upstreamPath = (isOneMin ? "/api/hub/bars1m/" : "/api/hub/bars/") + encodeURIComponent(code);
        return await proxyHanstockBars(upstreamPath);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), bars: [] }, { status: 502 });
      }
    }
    if (url.pathname.indexOf("/api/bars5range/") === 0) {
      const code = url.pathname.slice("/api/bars5range/".length);
      if (codePattern.test(code)) {
        try {
          // 5分K 多日歷史（今日以外的天沒有主力逐筆資料，前端會另外補今日主力數字）。
          const upstreamPath = "/api/hub/history5m/" + encodeURIComponent(code) + "?calendar_days=7";
          // fresh=1：前端在等後端回補（歷史回補處理中）時的重抓，不走 Cloudflare 快取（2026-11-27 6782 切不到 5 分K）
          return await proxyHanstockBars(upstreamPath, url.searchParams.get("fresh") === "1" ? 0 : 20);
        } catch (err) {
          return Response.json({ status: "error", error: String(err), bars: [] }, { status: 502 });
        }
      }
    }
    if (url.pathname.indexOf("/api/bars1mrange/") === 0) {
      const code = url.pathname.slice("/api/bars1mrange/".length);
      if (codePattern.test(code)) {
        try {
          // 1分K 多日歷史（至少3天，含今天）。
          const upstreamPath = "/api/hub/history1m/" + encodeURIComponent(code) + "?calendar_days=5";
          return await proxyHanstockBars(upstreamPath, url.searchParams.get("fresh") === "1" ? 0 : 20);
        } catch (err) {
          return Response.json({ status: "error", error: String(err), bars: [] }, { status: 502 });
        }
      }
    }
    if (url.pathname.indexOf("/api/bars5ext/") === 0) {
      // 2026-12-05 使用者：K 線圖 5 分K 只有 5 天、往左滑沒資料。後端一次最多給 300 根（約 5 個交易日），更早的用 Yahoo 的 5 分K（最多 60 天）接在前面。
      // 上市 .TW、上櫃 .TWO 都試，試過哪個有資料就記起來；Yahoo 的量是股數 → 換成張；13:30 收盤撮合那根併進 13:25（跟後端一樣 54 根一天）；沒成交的空根不給
      const code = url.pathname.slice("/api/bars5ext/".length);
      if (codePattern.test(code)) {
        try {
          const cache = (globalThis.__y5ext = globalThis.__y5ext || {}), sufMemo = (globalThis.__y5suf = globalThis.__y5suf || {});
          const hit = cache[code];
          if (hit && Date.now() - hit.at < 600000) return Response.json(hit.data, { headers: { "cache-control": "public, max-age=300" } });
          const sufs = sufMemo[code] ? [sufMemo[code]] : [".TW", ".TWO"];
          let data = null, lastErr = "";
          for (const suf of sufs) {
            const r = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(code.toUpperCase() + suf) + "?interval=5m&range=60d", { headers: { "user-agent": "Mozilla/5.0", accept: "application/json" }, cf: { cacheTtl: 300, cacheEverything: true } });
            if (!r.ok) { lastErr = "Yahoo HTTP " + r.status; continue; }
            const j = await r.json().catch(() => null);
            const r0 = j && j.chart && j.chart.result && j.chart.result[0];
            const stamps = (r0 && r0.timestamp) || [];
            const q = (r0 && r0.indicators && r0.indicators.quote && r0.indicators.quote[0]) || {};
            if (!stamps.length) { lastErr = "Yahoo 沒有這檔的 5 分K"; continue; }
            const bars = [];
            for (let i = 0; i < stamps.length; i++) {
              const o = q.open && q.open[i], h = q.high && q.high[i], l = q.low && q.low[i], c = q.close && q.close[i], v = q.volume && q.volume[i];
              if (![o, h, l, c].every((n) => Number.isFinite(n) && n > 0)) continue;
              const minOfDay = (Math.floor(stamps[i] / 60) + 480) % 1440;
              if (minOfDay < 9 * 60) continue;
              const day = new Date((stamps[i] + 8 * 3600) * 1000).toISOString().slice(0, 10);
              const lots = Math.round((Number(v) || 0) / 1000);
              const prev = bars[bars.length - 1];
              if (minOfDay >= 13 * 60 + 30 && prev && prev.day === day) {   // 13:30 收盤撮合那根併進前一根
                prev.high = Math.max(prev.high, h); prev.low = Math.min(prev.low, l); prev.close = c; prev.volume += lots;
                continue;
              }
              bars.push({ ts: stamps[i] * 1000, open: o, high: h, low: l, close: c, volume: lots, day });
            }
            bars.forEach((b) => { delete b.day; });
            if (bars.length) { data = { status: "ok", code, interval: "5m", source: "yahoo" + suf, bar_count: bars.length, bars }; sufMemo[code] = suf; break; }
          }
          if (!data) return Response.json({ status: "error", error: lastErr || "Yahoo 沒有這檔的 5 分K", bars: [] }, { status: 404 });
          cache[code] = { at: Date.now(), data };
          return Response.json(data, { headers: { "cache-control": "public, max-age=300" } });
        } catch (err) {
          return Response.json({ status: "error", error: String(err), bars: [] }, { status: 502 });
        }
      }
    }
    if (url.pathname.indexOf("/api/bars1d/") === 0) {
      const code = url.pathname.slice("/api/bars1d/".length);
      if (codePattern.test(code)) {
        try {
          // 2026-12-02 ?adj=1：還原日線（分割減資＋除息），給 K 線圖溫老師版；拿一年多（365 根，年線才畫得出來）
          // 2026-12-03 ?long=1：週線、月線多抓（約 3 年，780 根）
          // 2026-12-26 再優化 ?n=20：首頁幾欄只讀最後 1～3 根，不用整份 260 根（只認 20 這一個值，快取才不會散成很多份）
          const lim = url.searchParams.get("long") === "1" ? 780 : url.searchParams.get("adj") === "1" ? 365 : url.searchParams.get("n") === "20" ? 20 : 260;
          const upstreamPath = "/api/hub/bars1d/" + encodeURIComponent(code) + "?limit=" + lim + (url.searchParams.get("adj") === "1" ? "&adjusted=1" : "");
          // 2026-12-03 使用者：開 K 線圖會卡——還原日K後端每次要算 2～3 秒，日K一天才變一次（今天那根前端用即時報價接），快取 20 秒改 5 分鐘
          return await proxyHanstockBars(upstreamPath, 300);
        } catch (err) {
          return Response.json({ status: "error", error: String(err), bars: [] }, { status: 502 });
        }
      }
    }
    if (url.pathname.indexOf("/api/warrant-mf/") === 0) {
      const code = url.pathname.slice("/api/warrant-mf/".length);
      if (codePattern.test(code)) {
        try {
          // 2026-12-02 權證主力（K 線圖溫老師版第 4 格箭頭）：後端第一次查會在背景補約 3 個月
          return await proxyHanstockBars("/api/hub/warrant-main-force/" + encodeURIComponent(code) + "?days=200");
        } catch (err) {
          return Response.json({ status: "error", error: String(err), rows: [] }, { status: 502 });
        }
      }
    }
    if (url.pathname.indexOf("/api/force5range/") === 0) {
      const code = url.pathname.slice("/api/force5range/".length);
      if (codePattern.test(code)) {
        try {
          // 永久保存的5分K主力進出副圖，多日歷史（不是只有今天）。
          const upstreamPath = "/api/hub/force/bars/" + encodeURIComponent(code) + "?interval=5m&days=10&backfill=false";
          return await proxyHanstockBars(upstreamPath);
        } catch (err) {
          return Response.json({ status: "error", error: String(err), bars: [] }, { status: 502 });
        }
      }
    }
    if (url.pathname.indexOf("/api/force1range/") === 0) {
      const code = url.pathname.slice("/api/force1range/".length);
      if (codePattern.test(code)) {
        try {
          // 永久保存的1分K主力進出副圖，多日歷史（不是只有今天）。
          const upstreamPath = "/api/hub/force/bars/" + encodeURIComponent(code) + "?interval=1m&days=10&backfill=false";
          return await proxyHanstockBars(upstreamPath);
        } catch (err) {
          return Response.json({ status: "error", error: String(err), bars: [] }, { status: 502 });
        }
      }
    }
    if (url.pathname.indexOf("/api/force-backfill/") === 0) {
      const code = url.pathname.slice("/api/force-backfill/".length);
      if (codePattern.test(code)) {
        try {
          // 觸發指定交易日的主力副圖背景回補(用Shioaji api.ticks()重建)；
          // limit=1是因為呼叫端只要側效果，不需要真的把K棒資料拉回來。
          const interval = url.searchParams.get("interval") === "1m" ? "1m" : "5m";
          const tradeDate = url.searchParams.get("trade_date") || "";
          const upstreamPath = "/api/hub/force/bars/" + encodeURIComponent(code) +
            "?interval=" + interval + "&trade_date=" + encodeURIComponent(tradeDate) +
            "&backfill=true&limit=1";
          return await proxyHanstockBars(upstreamPath);
        } catch (err) {
          return Response.json({ status: "error", error: String(err) }, { status: 502 });
        }
      }
    }
    if (url.pathname === "/api/signal-bundle") {
      // 2026-10-16 Cloudflare 免費方案一天 10 萬次請求：網頁每 5 秒要盤中訊號＋大戶力排行，原本兩支請求合成這一支。
      // Worker 去後端抓兩份（跟 /api/intraday-signals、/api/main-force-ranking 一樣不快取），原樣拼成 {"signals":…,"ranking":…}，
      // 不解析 JSON、不轉字串，省 Worker 的 CPU 時間。
      const day = url.searchParams.get("trade_date") || "";
      const limit = parseInt(url.searchParams.get("limit") || "5000", 10);
      const rankLimit = parseInt(url.searchParams.get("rank_limit") || "1000", 10);
      if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(day) || !(limit > 0) || !(rankLimit > 0)) return Response.json({ status: "error", error: "參數不對" }, { status: 422 });
      try {
        const opts = { headers: { Accept: "application/json", "User-Agent": "tw-groups/1.0 (+https://tw-groups.judystock.workers.dev)" }, cf: { cacheTtl: 0, cacheEverything: false } };
        const base = "https://hanstock-production-b872.up.railway.app";
        const [sig, rank] = await Promise.all([
          fetch(base + "/api/hub/intraday-signals?trade_date=" + day + "&limit=" + limit, opts),
          fetch(base + "/api/hub/main-force/ranking?limit=" + rankLimit, opts)
        ]);
        if (!sig.ok || !rank.ok) return Response.json({ status: "error", error: "後端回 " + sig.status + "／" + rank.status }, { status: 502 });
        const parts = [new TextEncoder().encode('{"signals":'), new Uint8Array(await sig.arrayBuffer()), new TextEncoder().encode(',"ranking":'), new Uint8Array(await rank.arrayBuffer()), new TextEncoder().encode("}")];
        const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
        let at = 0;
        for (const p of parts) { out.set(p, at); at += p.length; }
        return new Response(out, { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store" } });
      } catch (err) {
        return Response.json({ status: "error", error: String(err) }, { status: 502 });
      }
    }
    if (url.pathname === "/api/main-force-ranking") {
      try {
        return await proxyHanstockBars("/api/hub/main-force/ranking" + url.search, 0);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), ranking: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/holder-timeline") {
      // 盤中大戶力每檔第一次進名單的時間（2026-10-13 使用者：早上進過名單、後來掉出去的要補回來），60 秒快取
      try {
        return await proxyHanstockBars("/api/hub/main-force/holder-timeline" + url.search, 60);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), stocks: {} }, { status: 502 });
      }
    }
    if (url.pathname === "/api/kline-backfill-status") {
      // 收盤後校正（用歷史K棒重算今天的12空／1+2多／創高黑龍）的狀態，給訊號中心那三個分頁顯示。
      try {
        return await proxyHanstockBars("/api/hub/kline-signals/backfill-today/status", 0);
      } catch (err) {
        return Response.json({ status: "error", error: String(err) }, { status: 502 });
      }
    }
    if (url.pathname === "/api/kill12") {
      // 1️⃣2️⃣空（機器人 123，2026-10-18）：後端 5 分K引擎算好的「今天衝高 3% 以上、收在 20MA 下、20MA 往下彎」名單；2026-10-21 使用者：123 比綠卡片慢，快取 30 秒（瀏覽器再 30 秒）→ 10 秒
      try {
        return await proxyHanstockBars("/api/hub/kill12", 10);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), items: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/kbar-dojo/quiz" || url.pathname === "/api/kbar-dojo/lessons") {
      // K 棒型態道場（2026-10-30）：後端用日K歷史掃出五種型態的真實案例出題；題目每次隨機、案例池剛建好前會回 building，都不快取
      try {
        const lessons = url.pathname.endsWith("/lessons");
        return await proxyHanstockBars("/api/hub/kbar-dojo/" + (lessons ? "lessons" : "quiz" + url.search), 0);
      } catch (err) {
        return Response.json({ status: "error", error: String(err) }, { status: 502 });
      }
    }
    if (url.pathname === "/api/big-holder") {
      // 老師版大戶%（2026-10-18：同秒同方向併單 ≥7 張、開盤第一筆算賣、÷ 近 5 日平均成交值），今日功課用，20 秒快取
      try {
        return await proxyHanstockBars("/api/hub/big-holder" + url.search, 20);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), items: {} }, { status: 502 });
      }
    }
    if (url.pathname === "/api/homework-snapshot") {
      // 今日功課盤中紀錄（2026-10-18）：網站每 5 分鐘把刀劍空名單送後端存一份，回放、刀功課廣播用
      if (request.method !== "POST") return Response.json({ status: "error", error: "要用 POST" }, { status: 405 });
      try {
        return await proxyHanstockPost("/api/hub/homework-snapshot", request);
      } catch (err) {
        return Response.json({ status: "error", error: String(err) }, { status: 502 });
      }
    }
    if (url.pathname === "/api/homework-snapshots") {
      // 今日功課某一天的全部 5 分鐘紀錄，30 秒快取
      try {
        return await proxyHanstockBars("/api/hub/homework-snapshots" + url.search, 30);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), slots: {} }, { status: 502 });
      }
    }
    if (url.pathname === "/api/group-rank-checkpoints") {
      // 67 族今天每半小時的族群名次（2026-10-16，老師族群明細最下面「今天23-3-11-24」那排；馬火多(30) 用），60 秒快取
      try {
        return await proxyHanstockBars("/api/hub/group-rank-checkpoints" + url.search, 60);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), times: [], groups: {} }, { status: 502 });
      }
    }
    if (url.pathname === "/api/stock-futures-board") {
      // 股票期貨價格板（2026-10-16，首頁股票期貨排名(155) 照老師用股期價格算、空方線照台指期）：後端永豐 Snapshot，60 秒快取
      try {
        // 2026-12-11 使用者：永豐期貨 API 會依期貨交易量限制、每天流量也快用完 → 後端改期交所之前，日盤以外（看的是日盤收盤）30 分鐘才問一次
        const tpb = new Date(Date.now() + 8 * 3600000), hmb = tpb.getUTCHours() * 100 + tpb.getUTCMinutes();
        const dayB = twIsTradingDay(twYmd()) && hmb >= 830 && hmb < 1350;
        return await proxyHanstockBars("/api/hub/stock-futures-board", dayB ? 60 : 1800);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), quotes: {}, tx: null }, { status: 502 });
      }
    }
    if (url.pathname === "/api/group-daily-changes") {
      try {
        // 族群昨天／前天的平均漲跌幅（盤中打 333 用）：來自日K，收盤後才會變，快取 10 分鐘。
        // 前端要 days=4（週末、收盤後要剪掉報價那一天，剩下的還要有昨天、前天）
        const days = /^[1-9]$/.test(url.searchParams.get("days") || "") ? "?days=" + url.searchParams.get("days") : "";
        return await proxyHanstockBars("/api/hub/group-daily-changes" + days, 600);
      } catch (err) {
        return Response.json({ status: "error", error: String(err) }, { status: 502 });
      }
    }
    if (url.pathname === "/api/eps-board") {
      // 季報 EPS 榜（2026-10-29 使用者）：財報鏡像一天抓一次，5 分鐘快取
      return await proxyHanstockBars("/api/hub/eps-board" + url.search, 300);
    }
    if (url.pathname === "/api/obs-weekly") {
      // 收盤觀察股 週分析（2026-10-29 使用者）：名單、回測都是收盤後才變，同一個日期 5 分鐘快取（沒指定日期的 2 分鐘）
      return await proxyHanstockBars("/api/hub/obs-weekly" + url.search, url.searchParams.get("date") ? 300 : 120);
    }
    if (url.pathname === "/api/obs-weekly-mine") {
      // 自選觀察股 週分析（2026-11-01 使用者）：自選股只存在使用者的瀏覽器，名單（分組＋代號）用 POST 送後端算，不快取
      if (request.method !== "POST") return Response.json({ status: "error", error: "要用 POST" }, { status: 405 });
      try {
        return await proxyHanstockPost("/api/hub/obs-weekly-custom", request);
      } catch (err) {
        return Response.json({ status: "error", error: String(err) }, { status: 502 });
      }
    }
    if (url.pathname === "/api/swing-report") {
      // 波段日報（2026-09-26 使用者）：後端每日保存，60 秒快取
      return await proxyHanstockBars("/api/hub/swing-report" + url.search, 60);
    }
    if (url.pathname === "/api/heilong") {
      // 下午報・黑龍回測（2026-09-28 使用者）：參數帶給後端算，60 秒快取
      return await proxyHanstockBars("/api/hub/heilong" + url.search, 60);
    }
    if (url.pathname === "/api/chip-radar") {
      // 籌碼暴增雷達（2026-10-04 使用者：照老師 zhuang.tw/radar 做，放在盤後籌碼排行）：集保週資料，5 分鐘快取
      return await proxyHanstockBars("/api/hub/chip-radar" + url.search, 300);
    }
    if (url.pathname === "/api/grail-radar") {
      // 飆股雷達（2026-10-07 使用者：照老師 App 的飆股雷達做）：紫殺四個聖杯 15 個邏輯照時間點的名單，30 秒快取
      return await proxyHanstockBars("/api/hub/grail-radar" + url.search, 30);
    }
    if (url.pathname === "/api/jail") {
      // 處置監獄（2026-10-09 使用者：照老師「處置股・出獄與嫌疑名單」做）：證交所／櫃買注意、處置公告，2 分鐘快取
      return await proxyHanstockBars("/api/hub/jail" + url.search, 120);
    }
    if (url.pathname === "/api/jail-stock") {
      // 處置監獄的個股前科查詢，60 秒快取
      return await proxyHanstockBars("/api/hub/jail/stock" + url.search, 60);
    }
    if (url.pathname === "/api/revenue") {
      // 營收成長榜（2026-10-09 使用者：照老師「每月營收成長榜」做）：觀測站每月營收彙總表＋公布日＋隔日漲跌，2 分鐘快取
      return await proxyHanstockBars("/api/hub/revenue" + url.search, 120);
    }
    if (url.pathname === "/api/revenue-stock") {
      // 營收成長榜的查個股營收（每個月的年增、公布日、隔日漲跌），60 秒快取
      return await proxyHanstockBars("/api/hub/revenue/stock" + url.search, 60);
    }
    if (url.pathname === "/api/ma-rank") {
      // 均線分數排行（2026-10-10 使用者：照老師 zhuang.tw/ma 做）：個股分數前 60＋族群分數前十大。
      // 2026-10-24 使用者：盤中也要即時——沒指定日期（或選到今天）時後端用現價當今天收盤重算（回 live＝true），所以快取 30 秒；回看舊日期的歷史資料照舊 5 分鐘（選到今天＝還是即時，也 30 秒）
      return await proxyHanstockBars("/api/hub/ma-rank" + url.search, maLiveTtl(url));
    }
    if (url.pathname === "/api/ma-strength") {
      // 今日強勢股／弱勢股（2026-10-12 使用者）：族群分數前十大（倒數十名）裡均線分數高（低）的股票。
      // 2026-10-19 使用者：盤中也要即時——沒指定日期時後端用現價當今天收盤重算分數（回 live＝true），所以只快取 30 秒；指定日期的歷史資料照舊 5 分鐘
      return await proxyHanstockBars("/api/hub/ma-rank/strength" + url.search, url.searchParams.get("date") ? 300 : 30);
    }
    if (url.pathname === "/api/ma-rank-hits") {
      // 均線分數排行的前十名常客（近 N 天每天取前 K 名，同分全算）。2026-10-24：沒指定日期時最後一天盤中用現價即時算，快取 30 秒；指定日期照舊 5 分鐘
      return await proxyHanstockBars("/api/hub/ma-rank/hits" + url.search, maLiveTtl(url));
    }
    if (url.pathname === "/api/index-score") {
      // 指數均線分數（2026-10-24 使用者：櫃買分數、加權分數）：收盤後才變，5 分鐘快取
      return await proxyHanstockBars("/api/hub/index-score", 300);
    }
    if (url.pathname === "/api/ma-rank-q") {
      // 均線分數查詢（股號→所屬族群全部成員；或族群名），60 秒快取
      return await proxyHanstockBars("/api/hub/ma-rank/q" + url.search, 60);
    }
    if (url.pathname === "/api/screener") {
      // 系統選股・條件選股（2026-10-10 使用者：照老師選股系統做，併進個股研究）：收盤後才變，3 分鐘快取（不同條件各自快取）
      return await proxyHanstockBars("/api/hub/screener" + url.search, 180);
    }
    if (url.pathname === "/api/screener-stock") {
      // 選股系統的個股完整彙整，3 分鐘快取
      return await proxyHanstockBars("/api/hub/screener/stock" + url.search, 180);
    }
    if (url.pathname === "/api/river") {
      // 估值河流圖（2026-10-10 使用者：照老師 zhuang.tw/river 做，先做本站版）：查個股位置＋河道歷史，收盤後才變，5 分鐘快取
      return await proxyHanstockBars("/api/hub/river" + url.search, 300);
    }
    if (url.pathname === "/api/river-list") {
      // 估值河流圖的股票清單（查詢建議用），5 分鐘快取
      return await proxyHanstockBars("/api/hub/river/list" + url.search, 300);
    }
    if (url.pathname === "/api/rec-status") {
      // 看記錄器有沒有在跑：記了幾根 1 分K、最後一根的時間
      const rec = await recorderBars(env, url.searchParams.get("sym") || "tnx");
      recorderPing(env, ctx);
      return Response.json({ status: env.RECORDER ? "ok" : "no-binding", n: rec.length, first: rec[0] ? new Date(rec[0].ts).toISOString() : null, last: rec.length ? new Date(rec[rec.length - 1].ts).toISOString() : null, lastBar: rec[rec.length - 1] || null },
        { headers: { "cache-control": "no-store" } });
    }
    if (url.pathname === "/api/live-bundle") {
      // 首頁右上角四份即時行情（國際指數、期貨、加權、台指期）合成一個請求（2026-11-05：Cloudflare 免費方案每天只有 10 萬個請求，
      // 原本四份各自輪詢，一個分頁每分鐘 21 個）。裡面直接呼叫原本四條路由（函式呼叫，不是對外請求），子回應的文字原樣接起來，不再解析一次，省 CPU；
      // 哪一份失敗就是 null，前端各自判斷。
      const sub = async (path) => {
        try {
          const r = await WORKER_ENTRY.fetch(new Request(url.origin + path, { headers: { "x-internal": "1" } }), env, ctx);
          const t = await r.text();
          return t.charCodeAt(0) === 123 ? t : "null";
        } catch (e) { return "null"; }
      };
      const limited = (p) => Promise.race([p, new Promise((res) => setTimeout(() => res("null"), 7000))]);   // 哪一份超過 7 秒就當這次沒有，不拖住其他三份
      const mini = url.searchParams.get("mini") === "1";   // 2026-12-27：選股頁「大盤產業」開著時多要大台、小台、微台的日盤／夜盤報價（期交所 MIS，跟自選股的股期同一條路由），接在同一個請求裡，不另外輪詢
      const parts = await Promise.all([limited(sub("/api/world-idx")), limited(sub("/api/fut-live")), limited(sub("/api/taiex-live")), limited(sub("/api/txf-live"))].concat(mini ? [limited(sub("/api/sf-quotes?ids=TXF:1,MXF:1,TMF:1"))] : []));
      return new Response('{"status":"ok","world":' + parts[0] + ',"fut":' + parts[1] + ',"taiex":' + parts[2] + ',"txf":' + parts[3] + (mini ? ',"mini":' + parts[4] : '') + '}',
        { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store" } });
    }
    if (url.pathname === "/api/fut-live") {
      // 首頁國際行情框裡的「期貨」那行（2026-11-05 使用者）：道瓊 YM、那斯達克 NQ、日經 NK、恒生 HSI。新浪即時；新浪抓不到的退回 Yahoo（慢 10 分，delayMin 會標）
      const sina = await sinaFutQuotes();
      const items = {};
      const nv = await naverKospiFut();
      if (nv) { const change = nv.price - nv.prev; items.ks = { name: FUT_NAME.ks, price: nv.price, prev: nv.prev, change, pct: nv.prev > 0 ? (change / nv.prev) * 100 : null, open: nv.open, high: nv.high, low: nv.low, time: nv.time, date: nv.date, src: "naver", delayMin: 0, status: nv.status }; }
      else items.ks = { name: FUT_NAME.ks, error: "暫時抓不到" };
      await Promise.all(Object.keys(FUT_SINA).map(async (id) => {
        const q = sina[id];
        if (q) { const change = q.prev ? q.price - q.prev : null; items[id] = { name: FUT_NAME[id], price: q.price, prev: q.prev, change, pct: change !== null ? (change / q.prev) * 100 : null, open: q.open, high: q.high, low: q.low, time: q.time, date: q.date, src: "sina", delayMin: 0 }; return; }
        if (!FUT_YAHOO[id]) { items[id] = { name: FUT_NAME[id], error: "沒有報價" }; return; }
        try {
          const r = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(FUT_YAHOO[id]) + "?interval=5m&range=1d", {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; tw-groups/1.0)", Accept: "application/json" }, cf: { cacheTtlByStatus: { "200-299": 5, "300-599": 0 }, cacheEverything: true }
          });
          const m = ((((await r.json()) || {}).chart || {}).result || [])[0], meta = (m && m.meta) || {};
          const price = Number(meta.regularMarketPrice), prev = Number(meta.previousClose), rm = Number(meta.regularMarketTime);
          if (!Number.isFinite(price) || !Number.isFinite(rm)) throw new Error("沒有報價");
          const change = Number.isFinite(prev) && prev > 0 ? price - prev : null;
          items[id] = { name: FUT_NAME[id], price, prev: change !== null ? prev : null, change, pct: change !== null ? (change / prev) * 100 : null, time: rm, date: "", src: "yahoo", delayMin: 10 };
        } catch (e) { items[id] = { name: FUT_NAME[id], error: String((e && e.message) || e).slice(0, 60) }; }
      }));
      return new Response(JSON.stringify({ status: Object.values(items).some((x) => !x.error) ? "ok" : "error", items, generatedAt: new Date().toISOString() }),
        { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=2" } });
    }
    if (url.pathname === "/api/world-idx") {
      // 首頁右上角國際指數框（2026-11-05 使用者）：日經 225、韓國 KOSPI、道瓊、那斯達克、費城半導體。Yahoo 圖表 API 的日線（近 5 天）取最新價、前一日收盤，Cloudflare 快取 15 秒。
      // live＝現在在這個市場的正常交易時段內、而且最新價是 30 分鐘內的；不是就當收盤（前端寫「11/05 收盤」）
      const LIST = [["n225", "^N225", "日經 225"], ["kospi", "^KS11", "韓國 KOSPI"], ["dji", "^DJI", "道瓊工業"], ["ixic", "^IXIC", "那斯達克"], ["sox", "^SOX", "費城半導體"], ["soxx", "SOXX", "SOXX 半導體 ETF"], ["tsm", "TSM", "台積電 ADR"], ["hsi", "^HSI", "恒生指數"], ["tnx", "^TNX", "美國10年期公債殖利率"]];
      // 2026-11-05 使用者：這幾個都要即時行情（有開盤、有在交易就要一直跳）。國際版 Yahoo 和台灣版 Yahoo（同一個來源、不同快取）一起問，取「最新價時間」較新的那個；
      // 快取只留 5 秒（Cloudflare 不快取失敗的）。日經、韓國的行情 Yahoo 可能被交易所限制延遲，所以回傳 time（最新價的時間），前端會寫資料時間、落後就標「慢 N 分」
      const twTick = async (sym) => {
        try {
          const r = await fetch("https://tw.stock.yahoo.com/_td-stock/api/resource/FinanceChartService.ApacLibraCharts;symbols=" + encodeURIComponent(JSON.stringify([sym])) + ";type=tick", {
            headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" }, cf: { cacheTtlByStatus: { "200-299": 5, "300-599": 0 }, cacheEverything: true }
          });
          if (!r.ok) return null;
          const c = (((await r.json()) || [])[0] || {}).chart || {};
          const price = Number(c.quote && c.quote.price), rm = Number(c.meta && c.meta.regularMarketTime);
          return Number.isFinite(price) && Number.isFinite(rm) ? { price, rm } : null;
        } catch (e) { return null; }
      };
      recorderPing(env, ctx);
      const tvAll = await tvQuotes();
      let nightP = null;   // 這個請求裡 SOXX、台積電 ADR 共用同一次
      const one = async ([id, sym, name]) => {
        try {
          const nv = NAVER_US[id] ? await naverUsQuote(id) : null;
          if (nv && !nv.live && US_NIGHT[id]) {   // 正常時段、盤前、盤後都沒開（＝台灣白天）：用夜盤的，漲跌跟最近收盤比
            const nq = (await (nightP = nightP || usNightQuotes()))[id];
            if (nq && nq.time > nv.time) return [id, { name, price: nq.price, prev: nv.price, change: nq.price - nv.price, pct: (nq.price - nv.price) / nv.price * 100, time: nq.time, day: nv.day, live: true, session: "night", src: "tv:boats" }];
          }
          if (nv) return [id, { name, price: nv.price, prev: nv.prev, change: nv.price - nv.prev, pct: (nv.price - nv.prev) / nv.prev * 100, time: nv.time, day: nv.day, live: nv.live, session: nv.session, src: "naver", open: nv.open, high: nv.high, low: nv.low, volume: nv.volume }];
          const [r, tw] = await Promise.all([fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) + "?interval=1d&range=5d", {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; tw-groups/1.0)", Accept: "application/json" },
            cf: { cacheTtlByStatus: { "200-299": 5, "300-599": 0 }, cacheEverything: true }
          }), twTick(sym)]);
          if (!r.ok) return [id, { name, error: "HTTP " + r.status }];
          const m = ((((await r.json()) || {}).chart || {}).result || [])[0];
          const meta = (m && m.meta) || {}, q = (m && m.indicators && m.indicators.quote && m.indicators.quote[0]) || {}, stamps = (m && m.timestamp) || [];
          let price = Number(meta.regularMarketPrice), rm = Number(meta.regularMarketTime);
          const off = Number(meta.gmtoffset) || 0;
          let src = "intl", tvPrev = null;
          if (tw && (!Number.isFinite(rm) || tw.rm > rm)) { price = tw.price; rm = tw.rm; src = "tw"; }   // 台灣版比較新就用台灣版
          const tv = tvAll[id];
          if (tv && tv.time > (Number.isFinite(rm) ? rm : 0)) { price = tv.price; rm = tv.time; src = "tv:" + String(tv.mode || ""); if (Number.isFinite(tv.chg)) tvPrev = tv.price - tv.chg; }   // TradingView 比較新就用它（它的 change_abs 反推前一日收盤）
          if (!Number.isFinite(price) || !Number.isFinite(rm)) return [id, { name, error: "沒有報價" }];
          const closes = [];
          for (let i = 0; i < stamps.length; i++) { const c = q.close && q.close[i]; if (Number.isFinite(c)) closes.push({ day: new Date((stamps[i] + off) * 1000).toISOString().slice(0, 10), close: c }); }
          const rmDay = new Date((rm + off) * 1000).toISOString().slice(0, 10);
          const n = closes.length;
          // 最後一根日K跟最新報價同一天（正常）→ 前一日收盤＝倒數第二根；日K還沒接上今天（報價比較新）→ 前一日收盤＝最後一根
          const prev = n >= 2 && closes[n - 1].day === rmDay ? closes[n - 2].close : n >= 1 && closes[n - 1].day < rmDay ? closes[n - 1].close : Number(meta.chartPreviousClose);
          const reg = (meta.currentTradingPeriod && meta.currentTradingPeriod.regular) || {};
          const nowS = Math.floor(Date.now() / 1000);
          const tvFresh = src.indexOf("tv:") === 0 && nowS - rm < 120;   // TradingView 即時價 2 分鐘內有更新＝正在交易（公債殖利率不在 Yahoo 的時段裡也在跳）
          const live = tvFresh || (Number.isFinite(reg.start) && Number.isFinite(reg.end) && nowS >= reg.start && nowS <= reg.end);   // 正常交易時段內就算盤中；最新價落後多久由前端看 time 自己標
          // 那天沒開盤（例：韓國耶誕節）：行情源的「更新時間」照樣走到那天，但日K 沒有那一天、價位也還是最後一根的收盤 → 日期寫最後一根那天、不算即時
          const shut = !tvFresh && n >= 1 && closes[n - 1].day < rmDay && Math.abs(price - closes[n - 1].close) <= price * 1e-4;
          const prevUse = Number.isFinite(tvPrev) && tvPrev > 0 ? tvPrev : shut && n >= 2 ? closes[n - 2].close : prev;
          const change = Number.isFinite(prevUse) && prevUse > 0 ? price - prevUse : null;
          return [id, { name, price, prev: prevUse, change, pct: change !== null ? (change / prevUse) * 100 : null, time: rm, day: shut ? closes[n - 1].day : rmDay, live: live && !shut, src }];
        } catch (e) { return [id, { name, error: String((e && e.message) || e).slice(0, 80) }]; }
      };
      const rows = await Promise.all(LIST.map(one));
      const items = {};
      rows.forEach(([id, v]) => { items[id] = v; });
      return new Response(JSON.stringify({ status: rows.some(([, v]) => !v.error) ? "ok" : "error", items, generatedAt: new Date().toISOString() }),
        { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=3" } });
    }
    if (url.pathname === "/api/us-quote") {
      // 2027-01-01 使用者：美股個股報價，一次最多 20 檔（畫面上開著的圖＋正在看的自選股分組）。好幾個分頁、好幾個人看同一組：4 秒內共用邊緣那一份
      const codes = [...new Set(String(url.searchParams.get("codes") || "").slice(0, 400).toUpperCase().split(",").map((c) => c.trim()).filter(Boolean))].sort();
      if (!codes.length || codes.length > 20 || codes.some((c) => c.length > 12) || !codes.some((c) => US_STK_RE.test(c))) return Response.json({ status: "error", error: "代號格式不對，或一次超過 20 檔", items: {} }, { status: 400, headers: { "cache-control": "no-store" } });
      const head = { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=3" };
      const edgeKey = typeof caches !== "undefined" && caches.default ? new Request(url.origin + "/__edge/us-quote?codes=" + codes.map(encodeURIComponent).join(",")) : null;
      if (edgeKey) { try { const h = await caches.default.match(edgeKey); if (h) return new Response(h.body, { headers: head }); } catch (e) { /* 讀不到就重抓 */ } }
      const items = await usStkQuotes(codes.filter((c) => US_STK_RE.test(c)));
      for (const c of codes) if (!items[c]) items[c] = { error: "代號格式不對", none: true };
      const bad = Object.values(items).filter((x) => x.error && !x.none).length;   // 來源暫時壞掉的幾檔
      const text = JSON.stringify({ status: bad && bad === codes.length ? "error" : "ok", items, generatedAt: new Date().toISOString() });
      if (edgeKey && !bad) { const put = caches.default.put(edgeKey, new Response(text, { headers: { "content-type": "application/json", "cache-control": "public, max-age=4" } })).catch(() => {}); if (ctx && ctx.waitUntil) ctx.waitUntil(put); }
      return new Response(text, { headers: bad ? Object.assign({}, head, { "cache-control": "no-store" }) : head });
    }
    if (url.pathname === "/api/us-find") {
      // 2027-01-01：打一半的美股代號、英文名找得到哪幾檔（建議清單用）。只收英文、數字和名稱裡會有的幾個符號，至少一個英文字（2330 不用拿去問）
      const q = String(url.searchParams.get("q") || "").trim().replace(/ +/g, " ");
      if (!/^[A-Za-z0-9][A-Za-z0-9 .&'-]{0,23}$/.test(q) || !/[A-Za-z]/.test(q)) return Response.json({ status: "error", error: "只能用英文代號或名稱找", items: [] }, { status: 400, headers: { "cache-control": "no-store" } });
      try {
        const items = await usFind(q);
        return Response.json({ status: "ok", items }, { headers: { "cache-control": "public, max-age=" + (items.length ? 3600 : 300) } });
      } catch (e) { return Response.json({ status: "error", error: "暫時查不到", items: [] }, { headers: { "cache-control": "no-store" } }); }
    }
    if (url.pathname === "/api/world-indices") {
      // 機器人代碼 70／71（2026-10-17 使用者：照對方機器人「亞洲股市／美國股市」）：Yahoo Finance 公開圖表 API，每檔一個請求、Cloudflare 快取 2 分鐘
      const LIST = [
        ["asia", "^TWII", "台股加權"], ["asia", "^N225", "日經 225"], ["asia", "^KS11", "韓國綜合"], ["asia", "^HSI", "香港恒生"],
        ["asia", "000001.SS", "上證指數"], ["asia", "399001.SZ", "深證成指"], ["asia", "^STI", "新加坡海峽"], ["asia", "^AXJO", "澳洲 200"],
        ["us", "^DJI", "道瓊工業"], ["us", "^GSPC", "標普 500"], ["us", "^IXIC", "那斯達克"], ["us", "^SOX", "費城半導體"], ["us", "^VIX", "VIX 恐慌指數"],
        ["us", "YM=F", "道瓊期貨"], ["us", "NQ=F", "那斯達克期貨"], ["us", "ES=F", "標普期貨"],
      ];
      const one = async ([zone, sym, name]) => {
        try {
          const r = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(sym) + "?range=1d&interval=1d", {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; tw-groups/1.0)", Accept: "application/json" },
            cf: { cacheTtl: 120, cacheEverything: true }
          });
          if (!r.ok) return { zone, sym, name, error: "HTTP " + r.status };
          const m = ((((await r.json()) || {}).chart || {}).result || [])[0];
          const meta = m && m.meta ? m.meta : {};
          const price = Number(meta.regularMarketPrice), prev = Number(meta.chartPreviousClose ?? meta.previousClose);
          if (!Number.isFinite(price)) return { zone, sym, name, error: "沒有報價" };
          const change = Number.isFinite(prev) && prev > 0 ? price - prev : null;
          return { zone, sym, name, price, change, changePct: change !== null ? (change / prev) * 100 : null,
            time: Number.isFinite(meta.regularMarketTime) ? new Date(meta.regularMarketTime * 1000).toISOString() : null };
        } catch (e) { return { zone, sym, name, error: String(e && e.message || e).slice(0, 80) }; }
      };
      const rows = await Promise.all(LIST.map(one));
      return new Response(JSON.stringify({ status: rows.some((x) => !x.error) ? "ok" : "error", rows, generatedAt: new Date().toISOString() }),
        { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=60" } });
    }
    if (url.pathname === "/api/daytrade") {
      // 隔日沖分點（機器人 81／811／813，2026-10-17 使用者）：GitHub 排程 daytrade-brokers 每天算好放 data 分支，這裡直接讀；?date= 指定哪天
      const RAW = "https://raw.githubusercontent.com/thunghan1228-maker/tw-groups/data/tpex/";
      // 只快取成功的：cacheTtl 連 404、429 都會記，往日那份一記就是一天（2026-12-24：黑龍(80) 少一天就整份出不來）
      const raw = (name, ttl) => fetch(RAW + name, { cf: { cacheTtlByStatus: { "200-299": ttl, "300-599": 0 }, cacheEverything: true } });
      const get = async (name, ttl) => { const r = await raw(name, ttl); return r.ok ? r.json() : null; };
      // ?all=4：全市場每一檔的隔日沖買超（2027-01-01 使用者：名單的隔佔比每一檔都要有數字；scripts/gap_all_mirror.py 存的），最近幾天原樣接起來、不解析
      const every = Math.min(6, Math.floor(Number(url.searchParams.get("all")) || 0));
      if (every > 0){
        try {
          const ix = await get("daytrade-all-index.json", 300), want = ((ix && ix.dates) || []).slice(0, every);
          if (!want.length) return Response.json({ status: "empty", message: "還沒有資料" }, { headers: { "cache-control": "no-store" } });
          const texts = await Promise.all(want.map(async (d) => { try { const r = await raw("daytrade-all/" + d + ".json?u=" + encodeURIComponent(ix.updated || ""), 3600), t = r.ok ? (await r.text()).trim() : ""; return t.startsWith("{") && t.endsWith("}") ? t : "null"; } catch (e) { return "null"; } }));
          return new Response('{"status":"ok","days":{' + want.map((d, i) => JSON.stringify(d) + ":" + texts[i]).join(",") + "}}", { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=" + (texts.includes("null") ? 30 : 600) } });
        } catch (e) { return Response.json({ status: "error", message: String(e && e.message || e).slice(0, 120) }, { status: 502, headers: { "cache-control": "no-store" } }); }
      }
      try {
        const index = await get("daytrade-index.json", 300);
        const dates = (index && index.dates) || [];
        // 往日那幾份也會重算（最近 7 天、後來多加的欄位）：網址帶清單的更新時間，重算過就抓新的，不會一直拿到記著的舊版（2026-12-31 加「隔日沖」欄位，前幾天的要等一天才看得到）
        const ver = index && index.updated ? "?u=" + encodeURIComponent(index.updated) : "";
        // ?days=31：最近幾天一次給（黑龍(80) 要看 30 天，以前一天問一次、問 29 次）。每天的檔案原樣接起來、不解析（省 CPU）；讀不到的那天給 null
        const many = Math.min(40, Math.floor(Number(url.searchParams.get("days")) || 0));
        if (many > 0 && dates.length){
          const want = dates.slice(0, many);
          const texts = await Promise.all(want.map(async (d, i) => {
            try { const r = await raw("daytrade/" + d + ".json" + ver, !i ? 300 : i < 8 ? 3600 : 86400), t = r.ok ? (await r.text()).trim() : ""; return t.startsWith("{") && t.endsWith("}") ? t : "null"; } catch (e) { return "null"; }
          }));
          return new Response('{"status":"ok","dates":' + JSON.stringify(dates) + ',"days":{' + want.map((d, i) => JSON.stringify(d) + ":" + texts[i]).join(",") + "}}",
            { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=" + (texts.includes("null") ? 30 : 600) } });
        }
        const want = String(url.searchParams.get("date") || "");
        const day = dates.includes(want) ? want : dates[0];
        if (!day) return Response.json({ status: "empty", message: "隔日沖資料還沒算好" });
        const data = await get("daytrade/" + day + ".json" + ver, day === dates[0] ? 300 : 3600);
        return new Response(JSON.stringify({ status: data ? "ok" : "error", dates, day: data }),
          { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=120" } });
      } catch (e) { return Response.json({ status: "error", message: String(e && e.message || e).slice(0, 120) }, { status: 502 }); }
    }
    if (url.pathname === "/api/broker-main") {
      // 分點主力（2026-12-22 使用者：盤後選股的「主力」改成跟老師同一種算法）：每檔買超前 15 大分點合計 − 賣超前 15 大分點合計，
      // GitHub 排程 broker-main 每晚抓全市場、整理好放 data 分支（scripts/broker_main_mirror.py），這裡原封不動轉出去（不解析，省 CPU）
      // ?day=prev＝前一個交易日的那一份（2026-12-23：選股頁切「前一天」）
      // ?code=2330＝這一檔每天的分點主力（2026-12-24：K 線圖副圖「主力買賣超」「連買天數（主力）」）：全市場那份約 50 萬字，從字串裡切這一檔就好，不整份解析
      const one = url.searchParams.get("code");
      if (one !== null){
        const code = one.trim(), J = (x, age) => new Response(JSON.stringify(x), { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": age ? "public, max-age=" + age : "no-store" } });
        if (!/^[1-9][0-9]{3}$/.test(code)) return J({ status: "none", code: code.slice(0, 12) }, 3600);
        // 2026-12-25：同一個回應多帶收集派發（cdays、c1，每天幾家；scripts/broker_count_mirror.py 存的），K 線圖副圖「收集派發」用；那一份讀不到、沒有這一檔就不帶，主力照給
        const raw = (name) => fetch("https://raw.githubusercontent.com/thunghan1228-maker/tw-groups/data/tpex/" + name + "/hist.json", { cf: { cacheTtlByStatus: { "200-299": 300, "300-599": 0 }, cacheEverything: true } }).then((r) => (r.ok ? r.text() : "")).catch(() => "");
        const [t, tc] = await Promise.all([raw("broker-main"), raw("broker-count")]), cut = (s, key) => { const a = s.indexOf(key), b = a < 0 ? -1 : s.indexOf("]", a); return b < 0 ? null : s.slice(a + key.length - 1, b + 1); };
        const days = cut(t, '"days":['), d1 = cut(t, '"' + code + '":['), cdays = cut(tc, '"days":['), c1 = cdays ? cut(tc, '"' + code + '":[') : null;
        if (!days) return J({ status: "error", code }, 0);
        if (!d1) return J({ status: "none", code }, 300);
        return new Response('{"status":"ok","code":"' + code + '","days":' + days + ',"d1":' + d1 + (c1 ? ',"cdays":' + cdays + ',"c1":' + c1 : '') + '}', { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=300" } });
      }
      if (url.searchParams.get("conc") === "1"){   // 2026-12-31：10、20、50 日主力集中度（scripts/broker_conc.py 從每月檔算好的，當天和前一個交易日都在同一份）；還沒有這一份＝empty，網頁照舊用 5、10、20 日
        const q = await fetch("https://raw.githubusercontent.com/thunghan1228-maker/tw-groups/data/tpex/broker-main/conc.json", { cf: { cacheTtlByStatus: { "200-299": 300, "300-599": 0 }, cacheEverything: true } }).catch(() => null);
        if (!q || !q.ok) return Response.json({ status: "empty", message: "主力集中度還沒有資料" }, { status: 200, headers: { "cache-control": "no-store" } });
        return new Response(q.body, { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=300" } });
      }
      if (url.searchParams.get("mkt") === "1"){   // 2027-01-01：整個市場的主力進出（億元，加權、櫃買 K 線圖的副圖）。scripts/broker_market.py 算好的兩份：now＝全市場、old＝更早的日子（只加成交值大的）；哪一份還沒有就是 null
        const get = (name) => fetch("https://raw.githubusercontent.com/thunghan1228-maker/tw-groups/data/tpex/broker-main/" + name + ".json", { cf: { cacheTtlByStatus: { "200-299": 300, "300-599": 0 }, cacheEverything: true } }).then((q) => (q.ok ? q.text() : q.status === 404 ? "" : null)).catch(() => null);
        const [now, old] = await Promise.all([get("market"), get("market-old")]);
        if (now === null || old === null) return Response.json({ status: "error" }, { status: 502, headers: { "cache-control": "no-store" } });   // 有一份這次讀不到（不是還沒有）：不給半份，網頁會再問
        if (!now && !old) return Response.json({ status: "empty", message: "整個市場的主力進出還沒有資料" }, { status: 200, headers: { "cache-control": "no-store" } });
        return new Response('{"status":"ok","now":' + (now || "null") + ',"old":' + (old || "null") + '}', { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=" + (now && old ? 300 : 60) } });
      }
      const r = await fetch("https://raw.githubusercontent.com/thunghan1228-maker/tw-groups/data/tpex/broker-main" + (url.searchParams.get("day") === "prev" ? "/prev" : "") + ".json", { cf: { cacheTtl: 300, cacheEverything: true } });
      if (!r.ok) return Response.json({ status: "empty", message: "分點主力還沒有資料" }, { status: 200, headers: { "cache-control": "no-store" } });
      return new Response(r.body, { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=300" } });
    }
    if (url.pathname === "/api/broker-count") {
      // 收集派發（2026-12-25 使用者：參考版面上的「收集派發」要有）：每檔當天賣出的分點家數 − 買進的分點家數，
      // GitHub 排程 broker-count 每晚抓全市場、整理好放 data 分支（scripts/broker_count_mirror.py），這裡原封不動轉出去。?day=prev＝前一個交易日的那一份
      const r = await fetch("https://raw.githubusercontent.com/thunghan1228-maker/tw-groups/data/tpex/broker-count" + (url.searchParams.get("day") === "prev" ? "/prev" : "") + ".json", { cf: { cacheTtlByStatus: { "200-299": 300, "300-599": 0 }, cacheEverything: true } }).catch(() => null);
      if (!r || !r.ok) return Response.json({ status: "empty", message: "收集派發還沒有資料" }, { status: 200, headers: { "cache-control": "no-store" } });
      return new Response(r.body, { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=300" } });
    }
    if (url.pathname === "/api/holder-board") {
      // 大戶每週變化（2026-12-31 使用者：選股「大主力」要有千張大戶的持股、戶數、連增週數）：?lv=400|600|800|1000 張以上。scripts/holder_board.py 從集保每週資料算好、放 data 分支，這裡原封不動轉出去
      // &hist=1＝每一檔每一週的持股比例和戶數（2027-01-02 選股頁「排行圖表」：看以前哪一週的排行、走勢小圖）
      const lv = url.searchParams.get("lv") || "1000", hist = url.searchParams.get("hist") === "1" ? "hist-" : "", q = ["400", "600", "800", "1000"].includes(lv) ? await fetch("https://raw.githubusercontent.com/thunghan1228-maker/tw-groups/data/tpex/holder/" + hist + lv + ".json", { cf: { cacheTtlByStatus: { "200-299": 900, "300-599": 0 }, cacheEverything: true } }).catch(() => null) : null;
      if (!q || !q.ok) return Response.json({ status: "empty", message: "大戶每週變化還沒有資料" }, { status: 200, headers: { "cache-control": "no-store" } });
      return new Response(q.body, { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=900" } });
    }
    if (url.pathname === "/api/day-closes") {
      // 指定幾天的全市場還原收盤、總量（2027-01-02 選股頁「排行圖表」的週漲跌、量門檻、上榜後漲跌）：?dates=last,2026-12-31,2026-12-24，最多 6 天。
      // 後端從記憶體裡的日K組出來；只放行日期（重複的拿掉、照新到舊排，大家問的是同一份快取），5 分鐘；錯誤不快取（proxyHanstockBars）
      const want = [...new Set((url.searchParams.get("dates") || "").split(",").filter((d) => d === "last" || /^\\d{4}-\\d{2}-\\d{2}$/.test(d)))].sort().reverse().slice(0, 6);
      if (!want.length) return Response.json({ status: "error", error: "dates" }, { status: 400, headers: { "cache-control": "no-store" } });
      try {
        return await proxyHanstockBars("/api/hub/day-closes?dates=" + want.join(","), 300);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), rows: {} }, { status: 502 });
      }
    }
    if (url.pathname === "/api/otc-insti") {
      // 上櫃三大法人每天的買賣超（億元；2026-12-31：櫃買指數 K 線圖的副圖「外資現貨買賣超」「投信現貨買賣超」）：
      // GitHub 排程 otc-insti 每天收盤後抓、放 data 分支（scripts/otc_insti_mirror.py），這裡原封不動轉出去；還沒有那一份就回 empty，圖上寫「還沒有資料」
      const r = await fetch("https://raw.githubusercontent.com/thunghan1228-maker/tw-groups/data/tpex/otc-insti.json", { cf: { cacheTtlByStatus: { "200-299": 300, "300-599": 0 }, cacheEverything: true } }).catch(() => null);
      if (r && r.status === 404) return Response.json({ status: "empty", message: "上櫃法人買賣金額還沒有資料" }, { status: 200, headers: { "cache-control": "no-store" } });
      if (!r || !r.ok) return Response.json({ status: "error" }, { status: 502, headers: { "cache-control": "no-store" } });
      return new Response(r.body, { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=300" } });
    }
    if (url.pathname === "/api/stock-tags") {
      // 個股標籤（2026-12-31：K 線圖標題列「權證 N 檔」「可轉債」「主動ETF N 檔」和「個股資訊」小視窗）：GitHub 排程 stock-tags 每天抓、放 data 分支（scripts/stock_tags_mirror.py），這裡原封不動轉出去
      const r = await fetch("https://raw.githubusercontent.com/thunghan1228-maker/tw-groups/data/tpex/stock-tags.json", { cf: { cacheTtlByStatus: { "200-299": 300, "300-599": 0 }, cacheEverything: true } }).catch(() => null);
      if (r && r.status === 404) return Response.json({ status: "empty", message: "權證、可轉債、ETF 持股還沒有資料" }, { status: 200, headers: { "cache-control": "no-store" } });
      if (!r || !r.ok) return Response.json({ status: "error" }, { status: 502, headers: { "cache-control": "no-store" } });
      return new Response(r.body, { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=300" } });
    }
    if (url.pathname === "/api/bot-lists") {
      // 機器人代碼名單某一天收盤後的那一份（2026-12-23 使用者：選股頁切「前一天」每一組都要有）：scripts/bot_lists_mirror.js 每晚存到 data 分支
      const day = dayQuery(url).slice(6), r = day ? await fetch("https://raw.githubusercontent.com/thunghan1228-maker/tw-groups/data/tpex/bot-lists/" + day + ".json", { cf: { cacheTtlByStatus: { "200-299": 300, "300-599": 0 }, cacheEverything: true } }) : null;
      if (!r || !r.ok) return Response.json({ status: "none", date: day }, { status: 200, headers: { "cache-control": "no-store" } });
      return new Response(r.body, { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=300" } });
    }
    if (url.pathname === "/api/zco") {
      // 機器人 2359m／m1／m9：某檔某天前 15 名買超、前 15 名賣超分點（券商網站的主力進出公開頁，平常用富邦；2026-12-30 富邦整個網站回 410，改成讀不到就換下一家，資料是同一份），標出隔日沖分點（組合跟 scripts/daytrade_mirror.py 同一份）
      const DT = { "9268": "凱基-台北", "5850": "統一", "1560": "港商野村", "9600": "富邦證券", "9100": "群益金鼎", "9227": "凱基-城中",
        "0037003700390063": "國票-敦北法人", "003700370039005a": "國票-安和", "9200": "凱基", "9300": "華南永昌", "5854": "統一-城中",
        "9666": "富邦-南屯", "9692": "富邦-嘉義", "0039003600310043": "富邦-南京", "9676": "富邦-仁愛", "9812": "元大-台中",
        "9672": "富邦-員林", "9658": "富邦-建國" };
      const code = String(url.searchParams.get("code") || "").trim().toUpperCase();
      const date = String(url.searchParams.get("date") || "");
      if (!/^[0-9A-Z]{4,6}$/.test(code) || !/^\\d{4}-\\d{2}-\\d{2}$/.test(date)) return Response.json({ status: "error", message: "代號或日期不對" }, { status: 422 });
      const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
      try {
        let r = null;
        for (const site of ["fubon-ebrokerdj.fbs.com.tw", "just.honsec.com.tw", "newjust.masterlink.com.tw"]) {
          r = await fetch("https://" + site + "/z/zc/zco/zco.djhtm?a=" + code + "&e=" + date + "&f=" + date, {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; tw-groups/1.0)", "Accept-Language": "zh-TW,zh;q=0.9" },
            cf: { cacheTtlByStatus: { "200-299": date >= today ? 600 : 43200, "300-599": 300 }, cacheEverything: true }
          }).catch(() => null);
          if (r && r.ok) break;
        }
        if (!r || !r.ok) return Response.json({ status: "error", message: "HTTP " + (r ? r.status : "連不上") }, { status: 502 });
        const buf = await r.arrayBuffer();
        let text, named = true;
        try { text = new TextDecoder("big5").decode(buf); } catch (_) { text = new TextDecoder("utf-8").decode(buf); named = false; }
        const re = /<a href="\\/z\\/zc\\/zco\\/zco0\\/zco0\\.djhtm\\?a=\\w+&b=(\\w+)&BHID=\\w+">([^<]+)<\\/a><\\/TD>\\s*<TD[^>]*>([\\d,]+)<\\/TD>\\s*<TD[^>]*>([\\d,]+)<\\/TD>\\s*<TD[^>]*>([\\d,]+)<\\/TD>\\s*<TD[^>]*>([\\d.]+)%<\\/TD>/g;
        const n = (x) => Number(String(x).replace(/,/g, ""));
        const buy = [], sell = [];
        let m, i = 0, vol = 0;
        while ((m = re.exec(text))) {
          const row = { b: m[1], name: DT[m[1]] || (named ? m[2].trim() : m[1]), buy: n(m[3]), sell: n(m[4]), net: n(m[5]), dt: !!DT[m[1]] };
          if (!vol && n(m[6]) > 0) vol = Math.round(row.net / (n(m[6]) / 100));
          (i++ % 2 === 0 ? buy : sell).push(row);
        }
        const upd = /最後更新日：\\s*(\\d{4})\\/(\\d{2})\\/(\\d{2})/.exec(text);
        return new Response(JSON.stringify({ status: buy.length || sell.length ? "ok" : "empty", code, date, vol, buy, sell,
          updated: upd ? upd[1] + "-" + upd[2] + "-" + upd[3] : null }),
          { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=300" } });
      } catch (e) { return Response.json({ status: "error", message: String(e && e.message || e).slice(0, 120) }, { status: 502 }); }
    }
    if (url.pathname === "/api/open-vol") {
      // 機器人 813（隔日沖必殺）：今天開盤第一分鐘的成交量（Yahoo 1 分 K 第一根），?syms=2359.TW,6533.TWO（最多 40 檔）
      const syms = String(url.searchParams.get("syms") || "").split(",").map((x) => x.trim().toUpperCase()).filter((x) => /^[0-9A-Z]{4,6}\\.(TW|TWO)$/.test(x)).slice(0, 40);
      const one = async (sym) => {
        try {
          const r = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + sym + "?range=1d&interval=1m", {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; tw-groups/1.0)", Accept: "application/json" },
            cf: { cacheTtl: 120, cacheEverything: true }
          });
          if (!r.ok) return { sym, error: "HTTP " + r.status };
          const res = ((((await r.json()) || {}).chart || {}).result || [])[0] || {};
          const ts = res.timestamp || [], q = ((res.indicators || {}).quote || [])[0] || {};
          const k = (q.volume || []).findIndex((v) => Number.isFinite(v) && v > 0);
          if (k < 0) return { sym, error: "還沒有成交" };
          return { sym, time: new Date(ts[k] * 1000).toISOString(), vol: Math.round(q.volume[k] / 1000), open: q.open ? q.open[k] : null };
        } catch (e) { return { sym, error: String(e && e.message || e).slice(0, 80) }; }
      };
      const rows = await Promise.all(syms.map(one));
      return new Response(JSON.stringify({ status: "ok", rows }), { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=60" } });
    }
    if (url.pathname === "/api/ipo") {
      // 研究室「抽籤股」（2026-10-17 使用者：照「警示股與抽籤股整理」的抽籤股那段放研究室）：證交所公開申購公告＋現價算獲利空間；
      // 新上市櫃（初上市／初上櫃）還沒掛牌，用櫃買興櫃最後成交價，增資用 Yahoo 現價
      const UA = { "User-Agent": "Mozilla/5.0 (compatible; tw-groups/1.0)", Accept: "application/json" };
      const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
      const recentCut = new Date(Date.now() + 8 * 3600e3 - 14 * 86400e3).toISOString().slice(0, 10);
      const iso = (roc) => { const m = /^(\\d{2,3})\\/(\\d{2})\\/(\\d{2})$/.exec(String(roc || "").trim()); return m ? (Number(m[1]) + 1911) + "-" + m[2] + "-" + m[3] : null; };
      const num = (v) => { const t = String(v ?? "").replace(/,/g, "").trim(); const x = Number(t); return t && Number.isFinite(x) ? x : null; };
      const KINDS = ["初上市", "初上櫃", "上市增資", "上櫃增資"];
      if (ipoMemo && Date.now() - ipoMemo.at < 600e3) return new Response(ipoMemo.body, { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=300" } });
      try {
        const r = await fetch("https://www.twse.com.tw/rwd/zh/announcement/publicForm?response=json", { headers: UA, cf: { cacheTtl: 1800, cacheEverything: true }, signal: AbortSignal.timeout(15000) });
        if (!r.ok) throw new Error("證交所 HTTP " + r.status);
        const j = await r.json();
        const f = (j.fields || []).map((x) => String(x).trim());
        const at = (d, name) => d[f.indexOf(name)];
        let rows = (j.data || []).map((d) => ({
          code: String(at(d, "證券代號") || "").trim(), name: String(at(d, "證券名稱") || "").trim(), kind: String(at(d, "發行市場") || "").trim(),
          draw: iso(at(d, "抽籤日期")), start: iso(at(d, "申購開始日")), end: iso(at(d, "申購結束日")),
          lots: Math.round((num(at(d, "承銷股數")) || 0) / 1000), price: num(at(d, "承銷價(元)")), actual: num(at(d, "實際承銷價(元)")),
          list: iso(at(d, "撥券日期(上市、上櫃日期)")), broker: String(at(d, "主辦券商") || "").trim(),
          qualified: num(at(d, "總合格件")), rate: num(at(d, "中籤率(%)")), cancel: String(at(d, "取消公開抽籤") || "").trim()
        })).filter((x) => /^\\d{4}$/.test(x.code) && KINDS.includes(x.kind) && ((x.end && x.end >= today) || (x.draw && x.draw >= recentCut)));
        const yahoo = async (sym) => {
          try {
            const y = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/" + sym + "?range=1d&interval=1d", { headers: UA, cf: { cacheTtl: 600, cacheEverything: true }, signal: AbortSignal.timeout(5000) });
            if (!y.ok) return null;
            const m = ((((await y.json()) || {}).chart || {}).result || [])[0];
            const p = m && m.meta ? Number(m.meta.regularMarketPrice) : NaN;
            return Number.isFinite(p) ? p : null;
          } catch (_) { return null; }
        };
        rows = await Promise.all(rows.map(async (x) => {
          let ref = null, refSrc = "";
          if (x.kind.startsWith("初")) {
            // 興櫃價：Yahoo 的 .TWO 跟櫃買興櫃最後成交價一樣（10/17 對過 8 檔），櫃買從 Cloudflare 抓要等 25 秒以上，改用 Yahoo
            ref = await yahoo(x.code + ".TWO");
            refSrc = ref ? "興櫃" : "";
          } else if ((x.draw || "") >= today) {
            ref = await yahoo(x.code + (x.kind === "上市增資" ? ".TW" : ".TWO"));
            refSrc = ref ? "收盤" : "";
          }
          const base = x.actual || x.price;
          return { ...x, ref, refSrc, profit: ref && base ? Math.round((ref - base) / base * 1000) / 10 : null };
        }));
        rows.sort((a, b) => (a.draw || "").localeCompare(b.draw || "") || a.code.localeCompare(b.code));
        const body = JSON.stringify({ status: "ok", today, rows, generatedAt: new Date().toISOString() });
        ipoMemo = { at: Date.now(), body };
        return new Response(body, { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=300" } });
      } catch (e) { return Response.json({ status: "error", message: String(e && e.message || e).slice(0, 120) }, { status: 502 }); }
    }
    if (url.pathname === "/api/river-hit") {
      // 估值河流圖每查一檔記一筆（本週查詢排行，2026-10-16 使用者）：/api/river 有快取，後端看不到每一次；不快取
      const code = String(url.searchParams.get("code") || "").trim().toUpperCase();
      if (!/^[0-9A-Z]{4,6}$/.test(code)) return Response.json({ status: "error" }, { status: 422 });
      return await proxyHanstockBars("/api/hub/river/hit?code=" + encodeURIComponent(code), 0);
    }
    if (url.pathname === "/api/river-top") {
      // 估值河流圖的本週查詢排行，1 分鐘快取
      return await proxyHanstockBars("/api/hub/river/top", 60);
    }
    if (url.pathname === "/api/river-ma10") {
      // 估值河流圖的「均線≥10 × 便宜區」清單，5 分鐘快取
      return await proxyHanstockBars("/api/hub/river/ma10" + url.search, 300);
    }
    if (url.pathname === "/api/etf-radar") {
      // 主動式ETF持股雷達（2026-10-10 使用者：照老師 zhuang.tw/etf 做，併進籌碼日報）：五檔合計、共同持有、資金潮汐；投信晚上公告後才變，5 分鐘快取
      return await proxyHanstockBars("/api/hub/etf-radar" + url.search, 300);
    }
    if (url.pathname === "/api/etf-radar-fund") {
      // 主動式ETF持股雷達的單一檔：最新一日、近 5 日、連續同向、權重榜，5 分鐘快取
      return await proxyHanstockBars("/api/hub/etf-radar/fund" + url.search, 300);
    }
    if (url.pathname === "/api/etf-radar-stock") {
      // 個股 × 全部主動式 ETF 的進出紀錄，5 分鐘快取
      return await proxyHanstockBars("/api/hub/etf-radar/stock" + url.search, 300);
    }
    if (url.pathname === "/api/macro-calendar") {
      // 國際大事行事曆（2026-10-10 使用者：照老師 zhuang.tw/calendar 做，放進「研究室」）：後端每小時更新公布值，10 分鐘快取
      return await proxyHanstockBars("/api/hub/macro-calendar", 600);
    }
    if (url.pathname === "/api/fund-umbrella") {
      // 資金保護傘（2026-10-10 使用者，放進「研究室」）：融資水位＋加權／櫃買多空轉折，後端每天晚上更新，10 分鐘快取
      return await proxyHanstockBars("/api/hub/fund-umbrella", 600);
    }
    if (url.pathname === "/api/futures-chips") {
      // 外資空單（2026-10-15 使用者，放進「研究室」）：期交所三大法人期貨／選擇權未平倉、散戶多空比、P/C、三大法人現貨，後端每個交易日 15:40 更新，10 分鐘快取
      return await proxyHanstockBars("/api/hub/futures-chips", 600);
    }
    if (url.pathname === "/api/insider") {
      // 內部人研究室（2026-10-10 使用者，放進「研究室」）：觀測站內部人持股異動月報，每月更新一次，30 分鐘快取
      return await proxyHanstockBars("/api/hub/insider" + url.search, 1800);
    }
    if (url.pathname === "/api/insider-stock") {
      // 個股內部人逐月紀錄，30 分鐘快取
      return await proxyHanstockBars("/api/hub/insider/stock" + url.search, 1800);
    }
    if (url.pathname === "/api/watch-digest") {
      // 自選股一頁看完（2026-10-10 使用者）：內部人、下次法說、季報摘要；季報補抓中會帶 r= 時間戳避開快取
      return await proxyHanstockBars("/api/hub/watch-digest" + url.search, 120);
    }
    if (url.pathname === "/api/stock-profile") {
      // 個股研究補強（2026-10-10 使用者）：產業白話、同業、季報；季報一季才變一次，1 小時快取
      return await proxyHanstockBars("/api/hub/stock-profile" + url.search, 3600);
    }
    if (url.pathname === "/api/chip-weekly") {
      // 籌碼週報（2026-10-10 使用者：照老師雷達頁的「籌碼週報・可回看 4 週」做）：每週一份摘要，5 分鐘快取
      return await proxyHanstockBars("/api/hub/chip-radar/weekly" + url.search, 300);
    }
    if (url.pathname === "/api/chip-radar-latest") {
      // 最新一週每檔籌碼%（2026-10-15 使用者：首頁族群成分股視窗加「本週籌碼%」），集保一週才更新一次，10 分鐘快取
      return await proxyHanstockBars("/api/hub/chip-radar/latest", 600);
    }
    if (url.pathname === "/api/chip-radar-stock") {
      // 籌碼暴增雷達的個股查詢（九週軌跡、同族群、三大法人），60 秒快取
      return await proxyHanstockBars("/api/hub/chip-radar/stock" + url.search, 60);
    }
    if (url.pathname === "/api/picker") {
      // 創高黑選股（2026-10-04 使用者：照老師 App「創高黑」做）：模組參數帶給後端算，60 秒快取
      return await proxyHanstockBars("/api/hub/picker" + url.search, 60);
    }
    if (url.pathname === "/api/picker-live") {
      // 創高黑選股 13:20 提醒：持股＋觀察中的即時報價（含開盤價，判斷收黑）；一次最多 150 檔，不快取
      const codes = [...new Set(String(url.searchParams.get("codes") || "").split(",").map((c) => c.trim().toUpperCase()).filter((c) => /^[0-9A-Z]{4,6}$/.test(c)))].slice(0, 150);
      const headers = { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store" };
      if (!codes.length) return new Response(JSON.stringify({ quotes: {}, quoteDate: null, quoteTime: null }), { headers });
      try {
        const quotes = await fetchQuotes(codes);
        const out = {};
        for (const code of codes) {
          const q = quotes[code];
          if (q && Number.isFinite(q.price)) out[code] = { price: q.price, open: Number.isFinite(q.open) ? q.open : null, changePercent: q.changePercent, limitUp: !!q.limitUp, limitDown: !!q.limitDown, volume: q.volume };
        }
        return new Response(JSON.stringify({ quotes: out, quoteDate: quotes.__meta.quoteDate, quoteTime: quotes.__meta.quoteTime }), { headers });
      } catch (e) {
        return new Response(JSON.stringify({ error: String(e && e.message || e) }), { status: 502, headers });
      }
    }
    if (url.pathname === "/api/mail-picks") {
      // 盤後選股 email（2026-12-11 使用者：「我勾什麼就寄什麼」）：在「盤後選股」那一頁勾的策略清單，存在 KV（鑰匙＝寄信代碼，網址 ?mailid= 帶進來的）；
      // 每天收盤後寄信的排程用同一個代碼來讀。只存策略名稱和那一頁的三個篩選數字，不存別的。
      const id = String(url.searchParams.get("id") || "").trim();
      const headers = { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store" };
      if (!/^[A-Za-z0-9_-]{16,64}$/.test(id)) return new Response(JSON.stringify({ status: "error", error: "bad id" }), { status: 400, headers });
      if (!env || !env.USAGE_KV) return new Response(JSON.stringify({ status: "error", error: "no storage" }), { status: 503, headers });
      const key = "mailPicks:" + id;
      if (request.method === "POST") {
        let body = null;
        try { body = await request.json(); } catch (_) { body = null; }
        const pick = (v, allow, dflt) => (allow.includes(Number(v)) ? Number(v) : dflt);
        const val = {
          picks: (Array.isArray(body && body.picks) ? body.picks : []).filter((x) => typeof x === "string" && x.length > 0 && x.length <= 40).slice(0, 120),
          min: pick(body && body.min, [0, 1, 2, 3, 4], 2), cdays: pick(body && body.cdays, [0, 3, 4, 5], 3), cpct: pick(body && body.cpct, [0, 3, 5, 10], 0), at: Date.now()
        };
        await env.USAGE_KV.put(key, JSON.stringify(val));
        return new Response(JSON.stringify(Object.assign({ status: "ok" }, val)), { headers });
      }
      const raw = await env.USAGE_KV.get(key);
      let val = null;
      try { val = raw ? JSON.parse(raw) : null; } catch (_) { val = null; }
      return new Response(JSON.stringify(val ? Object.assign({ status: "ok" }, val) : { status: "empty" }), { headers });
    }
    if (url.pathname === "/api/chart-prefs") {
      // 指標設定跨裝置同步（2026-12-10 使用者：布林版調好了，iPhone、另一台筆電不想再調一次；哪一台最後改就以那台為準，要不要同步每台自己勾）：
      // 鑰匙＝自選股同步碼的 SHA-256（KV 裡不放同步碼本身）；只收 chart 開頭的設定名字和 kitLineStyle，值是短字串。
      // op=save：整份存起來，時間用 Worker 的鐘（各台的鐘不準沒關係）；其他＝讀，帶 have（這台手上那份的時間）一樣就只回 same。
      const headers = { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store" };
      if (request.method !== "POST") return new Response(JSON.stringify({ status: "error", error: "要用 POST" }), { status: 405, headers });
      if (!env || !env.USAGE_KV) return new Response(JSON.stringify({ status: "error", error: "no storage" }), { status: 503, headers });
      let body = null;
      try { body = await request.json(); } catch (_) { body = null; }
      const code = String((body && body.key) || "").trim();
      if (code.length < 6 || code.length > 40) return new Response(JSON.stringify({ status: "error", error: "bad key" }), { status: 400, headers });
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("chartPrefs|" + code));
      const key = "chartPrefs:" + [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, "0")).join("");
      if (body.op === "clear") {   // 整份刪掉（測試收尾用；知道同步碼的人本來就能整份改掉）
        await env.USAGE_KV.delete(key);
        return new Response(JSON.stringify({ status: "ok", cleared: true }), { headers });
      }
      if (body.op === "save") {
        const kv = {};
        let n = 0, bytes = 0;
        for (const [k, v] of Object.entries(body.kv && typeof body.kv === "object" ? body.kv : {})) {
          if (!/^(chart[A-Za-z0-9_]{1,40}|kitLineStyle)$/.test(k) || typeof v !== "string" || v.length > 2000) continue;
          if (n >= 600 || bytes + k.length + v.length > 60000) break;
          n++; bytes += k.length + v.length; kv[k] = v;
        }
        const val = { at: Date.now(), dev: String(body.dev || "").replace(/[^A-Za-z0-9_一-鿿 -]/g, "").slice(0, 40), kv };
        await env.USAGE_KV.put(key, JSON.stringify(val));
        return new Response(JSON.stringify({ status: "ok", at: val.at, dev: val.dev, count: n }), { headers });
      }
      const raw = await env.USAGE_KV.get(key);
      let val = null;
      try { val = raw ? JSON.parse(raw) : null; } catch (_) { val = null; }
      if (!val || !val.kv) return new Response(JSON.stringify({ status: "empty" }), { headers });
      if (Number(body.have) === val.at) return new Response(JSON.stringify({ status: "same", at: val.at, dev: val.dev }), { headers });
      return new Response(JSON.stringify({ status: "ok", at: val.at, dev: val.dev, kv: val.kv }), { headers });
    }
    if (["load", "save", "pair", "join"].some((k) => url.pathname === "/api/watchlist/" + k)) {
      // 自選股（2026-10-05 使用者）：兩台電腦＋手機用同一個同步碼看到同一份清單；pair／join（2026-12-27）：6 個數字連一次，不用看到同步碼
      if (request.method !== "POST") return Response.json({ status: "error", error: "要用 POST" }, { status: 405 });
      try {
        return await proxyHanstockPost("/api/hub" + url.pathname.slice(4), request);
      } catch (err) {
        return Response.json({ status: "error", error: String(err) }, { status: 502 });
      }
    }
    if (url.pathname === "/api/open-volume") {
      // 隔日沖必殺(813)（2026-10-19）：今天的開盤量＝後端 1 分K 第一根（09:00，永豐逐筆，含開盤集合競價），一次最多 45 檔。
      // 以前用 Yahoo 1 分K 第一根：沒算集合競價（友威科 146 對 662、大眾控 778 對 2056）、又慢約 20 分鐘，09:15 還顯示「沒開盤」
      const codes = [...new Set(String(url.searchParams.get("codes") || "").split(",").map((c) => c.trim().toUpperCase()).filter((c) => /^[0-9A-Z]{4,6}$/.test(c)))].slice(0, 45);
      const headers = { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=60" };
      const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
      const rows = {};
      await Promise.all(codes.map(async (code) => {
        try {
          // 每檔最多等 8 秒，慢的略過（一檔卡住不要拖住整批）
          const r = await Promise.race([proxyHanstockBars("/api/hub/bars1m/" + encodeURIComponent(code), 120), new Promise((resolve) => setTimeout(() => resolve(null), 8000))]);
          if (!r || !r.ok) return;
          const first = (((await r.json()) || {}).bars || [])[0];
          if (!first) return;
          const tw = new Date(Number(first.ts) + 8 * 3600e3).toISOString();
          if (tw.slice(0, 10) === today && tw.slice(11, 16) === "09:00") rows[code] = { vol: Math.round(Number(first.volume) || 0) };
        } catch (e) { /* 這檔先略過 */ }
      }));
      return new Response(JSON.stringify({ rows, date: today }), { headers });
    }
    if (url.pathname === "/api/open-quotes") {
      // 隔日沖黑龍(80)、股期黑龍(75)（2026-10-19）：要開盤價判斷今天收黑（現價 < 開盤）。首頁 /api/groups 的族群股沒有開盤價，
      // 名單裡還有不在族群裡的股票；這裡只問 HanStock 後端報價中心（各處共用快取，不直接打證交所），一次最多 200 檔
      const codes = [...new Set(String(url.searchParams.get("codes") || "").split(",").map((c) => c.trim().toUpperCase()).filter((c) => /^[0-9A-Z]{4,6}$/.test(c)))].slice(0, 200);
      const headers = { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store" };
      if (!codes.length) return new Response(JSON.stringify({ quotes: {} }), { headers });
      try {
        // 2026-12-04 例行檢查：後端報價中心問證交所整批失敗時這裡整個 502（隔日沖黑龍、股期黑龍拿不到開盤價）——後端不行就 Worker 自己問證交所
        let quotes;
        try { quotes = await useOfficialClose(await fetchQuotesFromBackend(codes, 8000)); } catch (eB) { quotes = await fetchQuotes(codes); }
        const out = {};
        for (const code of codes) {
          const q = quotes[code];
          if (q && Number.isFinite(q.price)) out[code] = { name: q.name || null, price: q.price, open: Number.isFinite(q.open) ? q.open : null, prevClose: Number.isFinite(q.prevClose) ? q.prevClose : null, changePercent: q.changePercent };
        }
        return new Response(JSON.stringify({ quotes: out, quoteDate: quotes.__meta.quoteDate, quoteTime: quotes.__meta.quoteTime }), { headers });
      } catch (e) {
        return new Response(JSON.stringify({ error: "報價中心抓不到（" + String(e && e.message || e).slice(0, 40) + "）" }), { status: 502, headers });
      }
    }
    if (url.pathname === "/api/watch-quotes") {
      // 自選股：族群表以外的股票報價（族群股前端直接用首頁那份 /api/groups）；上市、上櫃都問，附股名；
      // 一次最多 200 檔，不快取
      const codes = [...new Set(String(url.searchParams.get("codes") || "").split(",").map((c) => c.trim().toUpperCase()).filter((c) => /^[0-9A-Z]{4,6}$/.test(c)))].slice(0, 200);
      const headers = { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store" };
      if (!codes.length) return new Response(JSON.stringify({ quotes: {} }), { headers });
      try {
        // 收盤後、假日價格不會變：同一組代號 60 秒內共用（盤中照舊不留）
        const wqOff = groupsOffHoursNow(), wqKey = codes.slice().sort().join(","), wqMemo = (globalThis.__wqOff = globalThis.__wqOff || new Map()), wqHit = wqOff ? wqMemo.get(wqKey) : null;
        if (wqHit && Date.now() - wqHit.at < 60000) return new Response(wqHit.body, { headers });
        const quotes = await fetchQuotes(codes);
        await useOfficialVolume(quotes, quotes.__meta && quotes.__meta.quoteDate);
        const out = {};
        for (const code of codes) {
          const q = quotes[code];
          if (!q) continue;
          if (Number.isFinite(q.price)) {
            // 開高低／昨收：日線圖盤中用即時報價接上今天那根K棒（2026-10-06）；後端代抓的備援沒有高低就是 null
            const num = (v) => (Number.isFinite(v) ? v : null);
            out[code] = { name: q.name || null, price: q.price, change: q.change, changePercent: q.changePercent, limitUp: !!q.limitUp, limitDown: !!q.limitDown, volume: q.volume,
              open: num(q.open), high: num(q.high), low: num(q.low), prevClose: num(q.prevClose) };
          } else if (q.name) {
            out[code] = { name: q.name, price: null };
          }
        }
        const wqBody = JSON.stringify({ quotes: out, quoteDate: quotes.__meta.quoteDate, quoteTime: quotes.__meta.quoteTime });
        if (wqOff && Object.keys(out).length) { if (wqMemo.size > 200) wqMemo.clear(); wqMemo.set(wqKey, { at: Date.now(), body: wqBody }); }
        return new Response(wqBody, { headers });
      } catch (e) {
        return new Response(JSON.stringify({ error: String(e && e.message || e) }), { status: 502, headers });
      }
    }
    if (url.pathname === "/api/move-news") {
      // 個股問診「今天在漲／跌什麼」的新聞（2026-10-12 使用者）
      const code = String(url.searchParams.get("code") || "").trim().toUpperCase();
      const name = String(url.searchParams.get("name") || "").trim().slice(0, 20);
      const headers = { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store" };
      if (!/^[0-9A-Z]{4,6}$/.test(code)) return new Response(JSON.stringify({ status: "error", error: "代號不對" }), { status: 400, headers });
      try {
        return new Response(JSON.stringify(await fetchMoveNews(code, name, ctx, url.origin)), { headers });
      } catch (e) {
        return new Response(JSON.stringify({ status: "error", error: String((e && e.message) || e) }), { status: 502, headers });
      }
    }
    if (url.pathname === "/api/checkup") {
      // 每日持股健診（2026-09-28 使用者）：股號清單帶給後端，60 秒快取
      return await proxyHanstockBars("/api/hub/checkup" + url.search, 60);
    }
    if (url.pathname === "/api/dragon123") {
      // 123 黑龍戰法（2026-10-12 使用者）：K線圖日線標進場點，後端每天收盤後才會變，快取 5 分鐘
      return await proxyHanstockBars("/api/hub/dragon123" + url.search, 300);
    }
    if (url.pathname === "/api/diag") {
      // 個股問診（2026-09-28 使用者）：股號帶給後端，60 秒快取
      return await proxyHanstockBars("/api/hub/diag" + url.search, 60);
    }
    if (url.pathname === "/api/margin-call") {
      // 融資斷頭線名單（2026-10-23 使用者貼老師「斷頭線就在腳下」）：後端每天收盤後才會變，快取 5 分鐘（後端算一次要一秒多）
      return await proxyHanstockBars("/api/hub/margin-call" + url.search, 300);
    }
    if (url.pathname === "/api/day-bars") {
      // 一天、很多檔的 5 分K＋前幾根日K 一次給（2026-12-26：首頁 905／1+2 那幾欄），後端只讀資料庫（盤中只會拿到日K），快取 5 分鐘
      const day = String(url.searchParams.get("date") || ""), codes = [...new Set(String(url.searchParams.get("codes") || "").split(",").filter((c) => codePattern.test(c)))].slice(0, 200);
      if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(day) || !codes.length) return Response.json({ status: "error", error: "date、codes 不對" }, { status: 400, headers: { "cache-control": "no-store" } });
      return await proxyHanstockBars("/api/hub/day-bars?date=" + day + "&codes=" + codes.join(","), 300);
    }
    if (url.pathname === "/api/patterns") {
      // 形態選股（2026-10-23 使用者：VCP 收斂、C 不破 A 的低、W 底、頭肩底）：日K算的，收盤後才變，快取 5 分鐘
      return await proxyHanstockBars("/api/hub/patterns" + url.search, 300);
    }
    if (url.pathname === "/api/margin-history") {
      // 單檔融資餘額每日序列（2026-10-23 使用者：K線圖融資副圖：每天增減、累計、使用率），每天晚上才更新，快取 5 分鐘
      return await proxyHanstockBars("/api/hub/margin-history" + url.search, 300);
    }
    if (url.pathname === "/api/margin-line") {
      // 單檔斷頭價 A／B（2026-10-23 使用者：K線圖日線畫線、5 分K 離線近才畫），每天收盤後才會變，快取 5 分鐘
      return await proxyHanstockBars("/api/hub/margin-line" + url.search, 300);
    }
    if (url.pathname === "/api/extra-holder") {
      // 族群表以外股票的收盤後大戶力（2026-11-15 使用者：精材、敬鵬…盤中沒訂逐筆，後端收盤後用歷史逐筆補算），快取 1 分鐘
      return await proxyHanstockBars("/api/hub/extra-holder" + url.search, 60);
    }
    if (url.pathname === "/api/momentum-pulse") {
      // 日動能／週動能／法人動能（2026-11-14 使用者：照 App「動能節奏測驗」，本站規則）：收盤後才變（盤中由網頁用即時價重算），快取 2 分鐘
      return await proxyHanstockBars("/api/hub/momentum-pulse", 120);
    }
    if (url.pathname === "/api/momentum-rank") {
      // 動能排行（2026-11-14 使用者：照券商 App「動能選股 → 動能排行」）：週／月／季／年漲幅前 N%＋創高，收盤後才變，快取 5 分鐘
      return await proxyHanstockBars("/api/hub/momentum-rank" + url.search, 300);
    }
    if (url.pathname === "/api/trend-high") {
      // 熱門趨勢概念股（2026-11-14 使用者：照券商 App「動能選股 → 熱門趨勢概念股」做機器人代碼）：240 日最高收盤、240 日漲幅，收盤後才變，快取 5 分鐘
      return await proxyHanstockBars("/api/hub/trend-high", 300);
    }
    if (url.pathname === "/api/turnover-rank") {
      // 首頁「週轉率高」（2026-11-19 使用者）：今天成交量 ÷ 已發行股數前幾名；後端盤中 3 分鐘、盤外 15 分鐘快取，這裡再快取 1 分鐘
      return await proxyHanstockBars("/api/hub/turnover-rank" + url.search, 60);
    }
    if (url.pathname === "/api/stock-futures-live") {
      // 首頁股期那欄的即時近月（2026-11-23 使用者：期貨那欄也沒動）：後端代打期交所 MIS（Worker 直接打常被回 520），快取 10 秒
      // 2026-12-11 例行檢查：後端回錯誤（期交所擋住時要等 3～8 秒才回）也留 30 秒（整個機房共用），不要每個請求都再等一次；備援在後端做
      const edgeOnSf = typeof caches !== "undefined" && caches.default;
      const edgeKeySf = new Request(url.origin + "/__edge/stock-futures-live-error");   // 跟 groups／ic-quotes 一樣用自己網域當鑰匙（正式站實測會中）
      const sfHeaders = (ok) => ({ "content-type": "application/json; charset=UTF-8", "cache-control": ok ? "public, max-age=10" : "public, max-age=30" });
      if (edgeOnSf) {
        try {
          const hitSf = await caches.default.match(edgeKeySf);
          if (hitSf && Date.now() - Number(hitSf.headers.get("x-built-at") || 0) < 30000) {
            return new Response(await hitSf.text(), { status: Number(hitSf.headers.get("x-status")) || 200, headers: Object.assign(sfHeaders(false), { "x-error-memo": "edge" }) });
          }
        } catch (eSf) { /* 讀不到快取就照常問後端 */ }
      }
      let sfStatus = 502, sfBody = "";
      try {
        const rSf = await proxyHanstockBars("/api/hub/stock-futures-live", 10);
        sfStatus = rSf.status; sfBody = await rSf.text();
      } catch (err) {
        sfBody = JSON.stringify({ status: "error", message: "期交所即時報價暫時抓不到", error: String(err), quotes: {} });
      }
      let sfOk = sfStatus >= 200 && sfStatus < 300;
      if (sfOk) { try { const jSf = JSON.parse(sfBody); sfOk = !!jSf && jSf.status !== "error"; } catch (eJ) { sfOk = false; } }
      if (!sfOk && edgeOnSf) {
        const putSf = caches.default.put(edgeKeySf, new Response(sfBody, { headers: { "content-type": "application/json", "x-status": String(sfStatus), "x-built-at": String(Date.now()), "cache-control": "public, max-age=30" } })).catch(() => {});
        if (ctx && ctx.waitUntil) ctx.waitUntil(putSf);
      }
      return new Response(sfBody, { status: sfStatus, headers: sfHeaders(sfOk) });
    }
    if (url.pathname === "/api/stock-futures-rank") {
      // 首頁股期成交量前 30（2026-11-22 使用者）：收盤後一天換一次，快取 5 分鐘
      return await proxyHanstockBars("/api/hub/stock-futures-rank" + url.search, 300);
    }
    if (url.pathname === "/api/revenue-chart") {
      // 個股月營收圖（2026-11-23 使用者）：後端點開才抓 FinMind、存 6 小時，這裡快取 10 分鐘
      return await proxyHanstockBars("/api/hub/revenue-chart" + url.search, 600);
    }
    if (url.pathname === "/api/stock-models") {
      // 首頁選股模型（2026-11-26 使用者）：後端收盤後算好存快取，一天只變一次，快取 10 分鐘
      return await proxyHanstockBars("/api/hub/stock-models" + dayQuery(url), 120);   // 2026-11-27：快取 2 分鐘（「計算中」不要卡 10 分鐘）
    }
    if (url.pathname === "/api/pick-lists") {
      // 每日名單（2026-12-04 使用者：做多名單、做空名單＋回測＋定案後不能改的實盤成績）：後端收盤後跟選股模型一起算好存快取，
      // 一天只變一兩次（等加權指數收盤那段會先回「等資料」），快取 2 分鐘。
      // 2026-12-05 使用者要加 13:10 的尾盤預告：預告一算好就要看得到，13:09～13:31（台北）這一段縮成 20 秒，其他時間照舊。
      return await proxyHanstockBars("/api/hub/pick-lists", pickListsCacheSeconds(Date.now()));
    }
    if (url.pathname === "/api/revenue-tech") {
      // 首頁營收＋技術面（2026-11-22 使用者）：收盤後／營收公布才變，快取 5 分鐘
      return await proxyHanstockBars("/api/hub/revenue-tech" + url.search, 300);
    }
    if (url.pathname === "/api/revenue-hunt") {
      // 營收獵股（2026-12-17 使用者：照先探營收獵股班做營收排行＋選股）：全市場每檔一列，後端快取 10 分鐘、資料變了才重算，這裡快取 5 分鐘。
      // 後端還沒有這個端點時回 404／502，前端寫「後端還沒更新，稍後再看」
      try {
        return await proxyHanstockBars("/api/hub/revenue-hunt" + url.search, 300);
      } catch (err) {
        return Response.json({ status: "error", error: String(err) }, { status: 502 });
      }
    }
    if (url.pathname === "/api/trust-big") {
      // 首頁大戶＋投信同買／同賣（2026-11-22 使用者）：收盤後才變，快取 2 分鐘
      return await proxyHanstockBars("/api/hub/trust-big" + url.search, 120);
    }
    if (url.pathname === "/api/margin-maintenance") {
      // 首頁大盤融資維持率（2026-11-21 使用者）：一天只變一次（證交所 21:00 後），快取 5 分鐘
      return await proxyHanstockBars("/api/hub/margin-maintenance" + url.search, 300);
    }
    if (url.pathname === "/api/ic-quotes") {
      // 細產業（2026-12-03 使用者）：產業鏈全部上市櫃約 1,960 檔，前端固定 400 檔一批來問（批次切法固定）。
      // 後端報價中心只有族群那 570 檔、其他的它問證交所會被擋，所以這裡 Worker 自己問證交所即時報價（跟首頁同一套，失敗才找後端）；
      // 結果放 Cloudflare 邊緣快取：盤中 30 秒、收盤後 10 分鐘，同一個機房大家共用，不會每個人都去打證交所
      const codes = [...new Set(String(url.searchParams.get("codes") || "").split(",").map((c) => c.trim().toUpperCase()).filter((c) => /^[0-9A-Z]{4,6}$/.test(c)))].slice(0, 400);
      const ttlIc = groupsOffHoursNow() ? 600 : 30;
      const headersIc = { "content-type": "application/json; charset=UTF-8", "cache-control": "public, max-age=" + ttlIc };
      if (!codes.length) return new Response(JSON.stringify({ status: "empty", quotes: {} }), { headers: headersIc });
      const edgeKeyIc = new Request(url.origin + "/__edge/ic-quotes?codes=" + codes.join(","));
      const hasEdge = typeof caches !== "undefined" && caches.default;
      if (hasEdge) {
        try {
          const hitIc = await caches.default.match(edgeKeyIc);
          if (hitIc) return new Response(await hitIc.text(), { headers: headersIc });
        } catch (e) { /* 讀不到就照常抓 */ }
      }
      try {
        const quotes = await fetchQuotes(codes);
        const meta = quotes.__meta || {};
        // 2026-12-04 使用者：細產業清單（資通訊安全…）一大片「—」——證交所某一段沒回、或剛好在「證交所 20 秒內不打、改問後端」的期間
        // （後端只有族群那 570 檔），族群外的就全空。缺的超過 3% 就不管那個開關，直接再問證交所一次（只問缺的那些）
        const missIc = codes.filter((c) => !(quotes[c] && Number.isFinite(quotes[c].price) && quotes[c].price > 0));
        if (missIc.length > codes.length * 0.03) {
          try {
            const again = await fetchQuotesFromMis(missIc);
            for (const c of missIc) { const q = again[c]; if (q && Number.isFinite(q.price) && q.price > 0) quotes[c] = q; }
            const am = again.__meta || {};
            if (!meta.quoteDate && am.quoteDate) { meta.quoteDate = am.quoteDate; meta.quoteTime = am.quoteTime; }
            meta.source = (meta.source || "mis") + "+mis2";
            await useOfficialClose(quotes);   // 補問到的這些收盤後也要換成官方收盤
          } catch (e) { /* 證交所這次也不行就照原本的回 */ }
        }
        await useOfficialVolume(quotes, meta.quoteDate);
        const out = {};
        for (const code of codes) {
          const q = quotes[code];
          // 開高低、昨收：後端週轉率／飆股雷達在 Railway 問不到證交所時拿這裡的補（2026-12-03）；沒成交過的開盤價是 null
          const numIc = (v) => (Number.isFinite(v) && v > 0 ? v : null);
          if (q && Number.isFinite(q.price) && q.price > 0) out[code] = { price: q.price, changePercent: Number.isFinite(q.changePercent) ? q.changePercent : 0, volume: Number.isFinite(q.volume) ? q.volume : null,
            open: numIc(q.open), high: numIc(q.high), low: numIc(q.low), prevClose: numIc(q.prevClose),
            mid: q.mid || undefined };   // mid＝這一盤沒成交、價格是委買委賣取中間的：[委買, 委賣]（後端判斷「剛起漲」用）
        }
        const d8 = String(meta.quoteDate || "");
        const quoteDate = /^[0-9]{8}$/.test(d8) ? d8.slice(0, 4) + "-" + d8.slice(4, 6) + "-" + d8.slice(6, 8) : (d8 || null);
        const bodyIc = JSON.stringify({ status: "ok", quotes: out, quoteDate, quoteTime: meta.quoteTime || null, source: meta.source || "mis", missing: codes.length - Object.keys(out).length });
        // 抓不到一半（證交所即時介面不穩）只快取 10 秒，很快再試
        const ttlPut = Object.keys(out).length < codes.length * 0.9 ? Math.min(10, ttlIc) : ttlIc;   // 缺超過一成只快取 10 秒
        if (hasEdge && ctx && ctx.waitUntil && Object.keys(out).length) {
          ctx.waitUntil(caches.default.put(edgeKeyIc, new Response(bodyIc, { headers: { "content-type": "application/json", "cache-control": "public, max-age=" + ttlPut } })).catch(() => {}));
        }
        return new Response(bodyIc, { headers: Object.assign({}, headersIc, { "cache-control": "public, max-age=" + ttlPut }) });
      } catch (e) {
        return new Response(JSON.stringify({ status: "error", error: String((e && e.message) || e), quotes: {} }), { status: 502, headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store" } });
      }
    }
    if (url.pathname === "/api/ic-index") {
      // 細產業指數（2026-12-03 使用者）：每個細產業最近兩天收盤點數；後端收盤後重算，快取 5 分鐘
      // 2026-12-27 選股頁「大盤產業」：?date=YYYY-MM-DD 看前幾天的（往日的不太會變，快取 30 分鐘）
      const dIc = String(url.searchParams.get("date") || ""), okIc = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dIc);
      if (dIc && !okIc) return new Response(JSON.stringify({ status: "error", error: "date 格式不對", levels: {} }), { status: 422, headers: { "content-type": "application/json; charset=UTF-8" } });
      return await proxyHanstockBars("/api/hub/industry-index" + (dIc ? "?date=" + dIc : ""), dIc ? 1800 : 300);
    }
    if (url.pathname === "/api/ic-index-bars") {
      // 細產業指數 K 線：日K＋成分股股本（前端盤中接今天那根）；快取 5 分鐘
      const keyIc = String(url.searchParams.get("key") || "");
      if (!/^(ind|node|sub|xq|cap|grp):[0-9A-Z:]{2,30}$/.test(keyIc)) return new Response(JSON.stringify({ status: "error", error: "key 格式不對" }), { status: 422, headers: { "content-type": "application/json; charset=UTF-8" } });
      return await proxyHanstockBars("/api/hub/industry-index/bars?key=" + encodeURIComponent(keyIc) + "&limit=800", 300);
    }
    if (url.pathname === "/api/turnover-watch") {
      // 首頁第一欄「週轉率觀察」（2026-11-21 使用者）：自己報價組合那份股票的即時週轉率、成交值、股期、當沖占比；後端盤中 3 分鐘快取，這裡再 1 分鐘
      return await proxyHanstockBars("/api/hub/turnover-watch" + url.search, 60);
    }
    if (url.pathname === "/api/daytrade-rank") {
      // 首頁「現股當沖」（2026-11-19 使用者）：最近一個收盤日當沖張數前幾名＋當沖占比；晚上才公布，快取 2 分鐘
      return await proxyHanstockBars("/api/hub/daytrade-rank" + url.search, 120);
    }
    if (url.pathname === "/api/inst-rank") {
      // 研究室「外資買賣超」「投信買賣超」（2026-11-05 使用者）：全市場一般股票的外資、投信買賣超（張）；沒指定日期＝最新一天（收盤後上櫃常晚進來，快取 1 分鐘），往日不會再變，快取 5 分鐘
      return await proxyHanstockBars("/api/hub/inst-rank" + url.search, url.searchParams.get("date") ? 300 : 60);
    }
    if (url.pathname === "/api/chips-daily") {
      // 盤後籌碼排行（2026-09-25 使用者）：主力大單、三大法人買賣超，後端每天收盤後收好，快取 1 分鐘。
      // 2026-12-24 後端現算一次要 1.7～5 秒：往日的不會再變，快取 30 分鐘；最新那份在台北 00:00～13:59 也不會變，快取 15 分鐘
      const nowTp = new Date(Date.now() + 8 * 3600e3), askD = url.searchParams.get("date");
      return await proxyHanstockBars("/api/hub/chips/daily" + url.search, askD ? (askD < nowTp.toISOString().slice(0, 10) ? 1800 : 60) : (!twIsTradingDay(twYmd()) || nowTp.getUTCHours() < 14) ? 900 : 60);
    }
    if (url.pathname === "/api/brew-launch-history") {
      try {
        // 醞釀／發動每日保存（昨天／前天的醞釀名單、盤中曾發動的紀錄）：快取 1 分鐘。
        return await proxyHanstockBars("/api/hub/brew-launch/history" + url.search, 60);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), dates: [], days: {} }, { status: 502 });
      }
    }
    if (url.pathname === "/api/brew-launch") {
      try {
        // 醞釀／發動選股：箱子、均線、5日均量等都是日K算的，收盤後才會變，快取 10 分鐘；發動用即時價由前端判斷。
        return await proxyHanstockBars("/api/hub/brew-launch", 600);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), stocks: {} }, { status: 502 });
      }
    }
    if (url.pathname === "/api/stock-flags-all") {   // 2026-12-26 全市場每一檔的可交易條件（精簡版；K 線圖右上的標籤，族群以外的股票用這一份）
      try {
        return await proxyHanstockBars("/api/hub/stock-flags/market", 120);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), rows: {} }, { status: 502 });
      }
    }
    if (url.pathname === "/api/stock-flags") {
      try {
        return await proxyHanstockBars("/api/hub/stock-flags", 120);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), stocks: {} }, { status: 502 });
      }
    }
    if (url.pathname === "/api/intraday-signals") {
      try {
        // 2026-11-24 機器人 200（均20 轉彎）一次撈一整天的 ma20turnDown／ma20turnUp，後端查一次要幾秒：這兩種共用快取 30 秒（其他訊號照舊不快取）
        const k = url.searchParams.get("kind") || "";
        return await proxyHanstockBars("/api/hub/intraday-signals" + url.search, k === "ma20turnDown" || k === "ma20turnUp" ? 30 : 0);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), signals: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/mrl-signals") {
      // 最小阻力線 5 分K 盤中即時訊號（2026-12-06 使用者：Trading Mind 影片的方法；後端 mrl_intraday.py 每根 5 分K 收完偵測，這裡讀已存的）。30 秒快取
      try {
        return await proxyHanstockBars("/api/hub/mrl-signals" + url.search, 30);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), signals: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/flip-signals") {
      // 翻轉直線（K 線圖蔡老師版日K上的紅／綠粗直線）・自選股盤中提醒（2026-12-12 使用者）：後端 flip_live.py 用最小阻力線那份報價每 30 秒算好、
      // 收盤後用官方日K確認，存起來；這裡讀已存的。回全部股票（前端自己挑自選股），每個人同一份快取 30 秒；錯誤不快取（proxyHanstockBars）
      try {
        return await proxyHanstockBars("/api/hub/flip-signals" + url.search, 30);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), signals: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/band-board" || url.pathname === "/api/tick-runs") {
      // 選股頁的盤中名單（2026-12-24 使用者）：band-board＝全市場位階、月斜、均量比、帶寬、券資比；tick-runs＝連次連量和最後一次買賣盤竭盡（約 780 檔）。
      // 後端盤中即時算（用現成的報價和逐筆，不問永豐）。最新的快取 5 秒、帶日期的（前幾天，不會再變）60 秒；錯誤不快取。後端還沒有這個端點時回 404，選股頁就整組不列
      try {
        const q = dayQuery(url);
        return await proxyHanstockBars("/api/hub" + url.pathname.slice(4) + q, q ? 60 : url.pathname === "/api/tick-runs" ? 3 : 5);   // tick-runs 3 秒：竭盡當下就要跳出來（2026-12-28 使用者）
      } catch (err) {
        return Response.json({ status: "error", error: String(err), rows: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/pick-pops") {
      // 盤中選股跳窗（2026-12-31 使用者）：資金關注焦點、大量換手高危、紅線兩種，今天幾點第一次符合。後端 pick_pops.py 自己記，這裡只轉。
      // 今天的快取 5 秒、帶日期的 60 秒；錯誤不快取。後端還沒有這個端點時回 404，網頁就不跳
      try {
        const q = dayQuery(url);
        return await proxyHanstockBars("/api/hub/pick-pops" + q, q ? 60 : 5);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), rows: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/gap-pops") {
      // 隔日沖賣壓（2026-12-31 使用者）：前一個交易日隔日沖買的那幾檔，今天開高走低、翻黑、大單在倒幾點第一次出現，加上每一檔現在怎樣。後端 gap_pops.py 自己記，這裡只轉。
      // 今天的快取 3 秒（開盤那半小時網頁 5 秒問一次）、帶日期的 60 秒；錯誤不快取。後端還沒有這個端點時回 404，網頁就不跳
      try {
        const q = dayQuery(url);
        return await proxyHanstockBars("/api/hub/gap-pops" + q, q ? 60 : 3);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), rows: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/lamp4") {
      // 四組天燈（2026-12-23 使用者：選股頁先加 4 天燈）：全市場每檔最新一根日K亮幾盞（收盤站上／跌破前 13／21／34／55 根高低點）。
      // 後端 lamp4.py 收盤後用翻轉直線那份還原日K算好放在記憶體，這裡只讀；一天只變一兩次，每個人同一份快取 60 秒；錯誤不快取（proxyHanstockBars）。
      // 後端還沒有這個端點時回 404，照樣轉給前端（選股頁看到 404 就整組不列）
      try {
        return await proxyHanstockBars("/api/hub/lamp4" + dayQuery(url), 60);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), rows: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/pick-conds") {
      // 選股頁條件分頁（2026-12-27）：均線、K線、指標、萬紫千紅、量、外資、投信、融資、權證、借券、大戶各有哪些股票，後端 pick_conds.py 收盤後算一次、存起來，這裡只轉。
      // 只放行 date（前一天）、tf（d 日、w 週、m 月）、u=etf（ETF 專區那一份）；快取跟 /api/lamp4 一樣 60 秒、錯誤不快取。後端還沒有這個端點時回 404，照樣轉（網頁那些顆顯示「—」）
      try {
        return await proxyHanstockBars("/api/hub/pick-conds" + pickQuery(url), 60);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), codes: [], conds: {} }, { status: 502 });
      }
    }
    if (url.pathname === "/api/pick-ma") {
      // 選股頁「均線」分頁換參數的原料（2026-12-27）：每一檔這一根、前一根的收盤、指數均線、均線、標準差、轉換線、樞紐線，網頁拿去自己比（EMA 哪兩條、期布林幾倍）。
      // 後端 pick_conds.py 跟條件名單一起算好、存起來，這裡只轉；放行的參數、快取 60 秒、錯誤不快取、後端還沒有時照樣轉 404，都跟 /api/pick-conds 一樣。開均線那一頁、或點的條件用得到才會問
      try {
        return await proxyHanstockBars("/api/hub/pick-ma" + pickQuery(url), 60);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), codes: [], rows: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/pick-extra") {
      // 選股頁「當沖率百大」「注意股」（2026-12-31）：全市場每一檔的當沖率、交易所和櫃買中心公布的注意股（第幾款、原文），後端 pick_extra.py 讀已經存好的，這裡只轉。只放行 date，快取 60 秒、錯誤不快取、後端還沒有時照樣轉 404（網頁寫「—」）
      try {
        return await proxyHanstockBars("/api/hub/pick-extra" + dayQuery(url), 60);
      } catch (err) {
        return Response.json({ status: "error", error: String(err) }, { status: 502 });
      }
    }
    if (url.pathname === "/api/etf-list") {
      // 選股頁「ETF 專區」（2026-12-30）：每一檔 ETF 的類型、收盤、漲跌、量、成交值、三大法人，後端 etf_list.py 收盤後的日K算的，這裡只轉。只放行 date，快取 60 秒、錯誤不快取、後端還沒有時照樣轉 404
      try {
        return await proxyHanstockBars("/api/hub/etf-list" + dayQuery(url), 60);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), rows: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/stair-live") {
      // 老師連三買／連三賣的預估名單（2026-12-28 使用者）：後端 stair_live.py 用盤中現價先算，這裡只轉；每個人同一份快取 8 秒，錯誤不快取。打開預估名單、或 12:00 起四個時間點才會問
      try {
        return await proxyHanstockBars("/api/hub/stair-live", 8);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), rows: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/stair-streak") {
      // 老師連三買／連三賣的上榜次數（2026-12-27 使用者）：最近十個交易日每一天的名單，後端 stair_streak.py 算好，這裡只轉。
      // 「老師連三買」那顆按鈕的名單也是這一份（欄位 x）。一天只變幾次，每個人同一份快取 60 秒；錯誤不快取。選股頁一打開、看盤版面開了盤後選股會問
      try {
        return await proxyHanstockBars("/api/hub/stair-streak", 60);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), rows: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/intraday-signals-dates") {
      try {
        return await proxyHanstockBars("/api/hub/intraday-signals/dates" + url.search);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), dates: [] }, { status: 502 });
      }
    }
    if (url.pathname.indexOf("/api/kline-signals/") === 0) {
      const code = url.pathname.slice("/api/kline-signals/".length);
      if (codePattern.test(code)) {
        try {
          const upstreamPath = "/api/hub/intraday-signals/stock/" + encodeURIComponent(code) + url.search;
          return await proxyHanstockBars(upstreamPath);
        } catch (err) {
          return Response.json({ status: "error", error: String(err), signals: [] }, { status: 502 });
        }
      }
    }
    if (url.pathname.indexOf("/api/idx-bars/") === 0) {
      // 2026-10-29 使用者：加權指數、櫃買指數各點開 K 線圖（日線、5 分、1 分），即時行情；沒有即時就停在最後交易日收盤。
      // 加權：Yahoo ^TWII（日、5 分、1 分都有，盤中即時）；櫃買：5 分、1 分用後端櫃買 Hub（Shioaji，含前幾天），日線用 FinMind TPEx 日K＋今天用 Hub 的 5 分K 組一根。
      // 輸出格式跟個股 K 線圖用的 /api/bars* 一樣：{ status, bars: [{ ts, open, high, low, close, volume }] }（日線 ts 是 YYYY-MM-DDT00:00:00+00:00）
      const idx0 = url.pathname.slice("/api/idx-bars/".length), idxId = usStkSym(idx0) ? usStkId(usStkSym(idx0)) : idx0;   // us0soxx、us0tsm＝原本那兩檔
      const usS = usStkSym(idxId);   // 美股個股（2027-01-01）：NVDA、BRK.B…；指數、SOXX、TSM 是空的
      const tf = url.searchParams.get("tf") || "5m";
      // 2026-12-21：各段花了幾毫秒放進回應的 server-timing 標頭（瀏覽器開發者工具、curl -D - 看得到），K 線圖慢的時候查是哪一段
      const tm0 = Date.now(), tmS = [];
      const tmk = (name, t) => { tmS.push(name + ";dur=" + (Date.now() - t)); };
      try {
        // 2026-11-05 使用者：右上角加日經 225、韓國 KOSPI、道瓊、那斯達克、費城半導體，點開也要有 K 線圖（日線、5 分、1 分）→ 都用 Yahoo（跟加權一樣的格式）
        const WORLD_IDX = { n225: "^N225", kospi: "^KS11", dji: "^DJI", ixic: "^IXIC", sox: "^SOX", soxx: "SOXX", tsm: "TSM", hsi: "^HSI", tnx: "^TNX" };   // tnx＝美國 10 年期公債殖利率（%）
        const FUT_NAVER = idxId === "futks";   // 韓國 KOSPI 200 期貨（Naver）
        const FUT_BAR = idxId.indexOf("fut") === 0 ? FUT_SINA[idxId.slice(3)] : null;   // futym／futnq／futnk／futhsi：期貨 K 線（新浪）   // tsm＝台積電在美國掛牌的 ADR（紐約證交所 TSM，1 ADR＝5 股）
        const sfCfg = stockFutCfg(idxId, url.searchParams.get("k"));
        if ((idxId !== "taiex" && idxId !== "otc" && idxId !== "txf" && !WORLD_IDX[idxId] && !usS && !FUT_BAR && !FUT_NAVER && !sfCfg) || (tf !== "1d" && tf !== "5m" && tf !== "1m")) return Response.json({ status: "error", error: "不支援的指數或週期" }, { status: 400 });
        const usM = usS ? (await usStkMeta([usS]))[usS] : null, wSym = usS ? usS.replace(".", "-") : WORLD_IDX[idxId];   // wSym＝Yahoo 的代號（BRK.B 是 BRK-B）
        if (usS && usM === undefined) throw new Error("美股資料暫時抓不到");
        if (usS && !usM) return Response.json({ status: "none", message: "找不到美股「" + usS + "」", bars: [] }, { headers: { "cache-control": "public, max-age=60" } });
        const taipeiDay = (sec) => new Date((sec + 8 * 3600) * 1000).toISOString().slice(0, 10);
        const okBar = (b) => b && Number.isFinite(b.open) && Number.isFinite(b.high) && Number.isFinite(b.low) && Number.isFinite(b.close);
        const r2 = (v) => Math.round(v * 100) / 100;
        const upstreamJson = async (u, ttl) => {
          const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0", accept: "application/json" }, cf: { cacheTtlByStatus: { "200-299": ttl, "300-599": 0 }, cacheEverything: true } });
          if (!r.ok) throw new Error(u.slice(8, 40) + " HTTP " + r.status);
          return r.json();
        };
        // 加權、櫃買每天的官方成交量（千股）：{日期: 量}。FinMind（一天才變一次、留 1 小時），加權最近一個月再用證交所公開資料蓋過去（收盤後先出來）；
        //   抓到過的存進 KV，免費來源額度用完、連不上時照樣有以前的（不會整排量不見）
        const officialVol = async (id) => {
          const all = (globalThis.__idxVol = globalThis.__idxVol || {}), keep = all[id] || (all[id] = new Map());
          const kv = env && env.USAGE_KV && env.USAGE_KV.get && env.USAGE_KV.put ? env.USAGE_KV : null, kk = "idxvol:" + id;
          if (kv) await (keep.kv = keep.kv || (async () => { try { const old = JSON.parse((await kv.get(kk)) || "{}"); for (const d of Object.keys(old)) if (!keep.has(d)) keep.set(d, old[d]); } catch (e) { /* 讀不到就重新累積 */ } })());   // 同時進來的幾個請求等同一次
          const had = keep.size;
          const since = new Date(Date.now() + 8 * 3600000 - 400 * 86400000).toISOString().slice(0, 8) + "01";
          const late = (p) => Promise.race([p, new Promise((res) => setTimeout(() => res(null), 4000))]).catch(() => null);
          const [fm, tq] = await Promise.all([
            late(upstreamJson("https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice&data_id=" + id + "&start_date=" + since, 3600)),
            id === "TAIEX" ? late(upstreamJson("https://openapi.twse.com.tw/v1/exchangeReport/FMTQIK", 600)) : null
          ]);
          for (const row of (fm && Array.isArray(fm.data) ? fm.data : [])) { const v = Math.round((Number(row.Trading_Volume) || 0) / 1000); if (v > 0) keep.set(String(row.date), v); }
          for (const row of (Array.isArray(tq) ? tq : [])) {
            const d = String(row.Date || ""), v = Math.round((Number(row.TradeVolume) || 0) / 1000);
            if (d.length === 7 && v > 0) keep.set((Number(d.slice(0, 3)) + 1911) + "-" + d.slice(3, 5) + "-" + d.slice(5, 7), v);
          }
          if (kv && keep.size > had && ctx && ctx.waitUntil) ctx.waitUntil(kv.put(kk, JSON.stringify(Object.fromEntries(keep))).catch(() => {}));   // 一天多一筆才寫一次
          return keep;
        };
        // 櫃買分K 的量（券商指數報價那個數字）大約是官方成交量的兩倍（2027-01-02 例行檢查：四天 1.95～2.15 倍，不是張數）→ 每天照官方的總量等比縮回來；
        //   還沒公布的那天（今天盤中）先用最近一天的比例，晚上官方出來就剛好一樣。沒有官方可以對就不動
        const otcVolFit = (rows, ov) => {
          const sum = {}, cnt = {}; let k = 0;
          for (const b of rows) { const d = taipeiDay(b.ts / 1000); sum[d] = (sum[d] || 0) + (b.volume || 0); cnt[d] = (cnt[d] || 0) + 1; }
          const kOf = {}, full = Math.max(0, ...Object.values(cnt)) * 0.9;   // 少了一截的那天（後端斷線、只存到半天）不拿來算比例：拿整天的量去分，每根會多一倍
          for (const d of Object.keys(sum).sort()) { const v = ov.get(d); if (v > 0 && sum[d] > 0 && cnt[d] >= full){ const q = v / sum[d]; if (q > 0.2 && q < 1.5) k = q; } kOf[d] = k; }
          const first = Object.keys(kOf).sort().map((d) => kOf[d]).find((v) => v > 0) || 1;
          for (const b of rows) b.volume = Math.round((b.volume || 0) * (kOf[taipeiDay(b.ts / 1000)] || first));
          return rows;
        };
        let bars = [];
        if (idxId === "taiex") {
          const spec = tf === "1d" ? "interval=1d&range=1y" : tf === "5m" ? "interval=5m&range=1mo" : "interval=1m&range=5d";
          const y = await upstreamJson("https://query1.finance.yahoo.com/v8/finance/chart/%5ETWII?" + spec, tf === "1d" ? 30 : 15);
          const r0 = y && y.chart && y.chart.result && y.chart.result[0];
          if (!r0) throw new Error("Yahoo 沒有 ^TWII 資料");
          const q = (r0.indicators && r0.indicators.quote && r0.indicators.quote[0]) || {};
          const stamps = r0.timestamp || [];
          for (let i = 0; i < stamps.length; i++) {
            const b = { open: q.open && q.open[i], high: q.high && q.high[i], low: q.low && q.low[i], close: q.close && q.close[i] };
            if (!okBar(b)) continue;
            const bar = { ts: tf === "1d" ? taipeiDay(stamps[i]) + "T00:00:00+00:00" : stamps[i] * 1000, open: r2(b.open), high: r2(b.high), low: r2(b.low), close: r2(b.close), volume: (q.volume && q.volume[i]) || 0 };
            // 13:30 收盤集合競價那根（Yahoo 單獨一根平的）併進前一根：5 分K 最後一根 13:25～13:30 的收盤＝官方收盤，不多出一根
            const minOfDay = (Math.floor(stamps[i] / 60) + 480) % 1440;
            const prev = bars[bars.length - 1];
            if (tf !== "1d" && minOfDay >= 13 * 60 + 30 && prev && typeof prev.ts === "number" && taipeiDay(prev.ts / 1000) === taipeiDay(stamps[i])) {
              prev.high = Math.max(prev.high, bar.high); prev.low = Math.min(prev.low, bar.low); prev.close = bar.close;
              continue;
            }
            bars.push(bar);
          }
          // 2027-01-02 例行檢查：^TWII 的量只有官方的三到四成、每天比例還不一樣 → 日K 的量換成證交所官方的（officialVol）；還沒公布的那天（今天盤中）寫 0，畫面上是「—」，不放錯的數字
          if (tf === "1d") { const ov = await officialVol("TAIEX"); for (const b of bars) b.volume = ov.get(b.ts.slice(0, 10)) || 0; }
          // 2026-10-30 使用者：加權指數沒有及時更新。國際版 Yahoo 的分K慢約 20 分鐘，今天這一天的 K 棒改用台灣版 Yahoo 的 1 分K（跟盤；時間標籤是「那根的結束時間」，減 60 秒才是開始）蓋掉，5 分K 由 1 分K 合併；抓不到就維持國際版
          if (tf !== "1d") {
            try {
              const tw = await upstreamJson("https://tw.stock.yahoo.com/_td-stock/api/resource/FinanceChartService.ApacLibraCharts;symbols=%5B%22%5ETWII%22%5D;type=tick", 8);
              const c0 = tw && tw[0] && tw[0].chart;
              const tq = c0 && c0.indicators && c0.indicators.quote && c0.indicators.quote[0];
              const tst = (c0 && c0.timestamp) || [];
              if (tq && tst.length) {
                const step = tf === "5m" ? 300 : 60, merged = [];
                let twDay = null;
                for (let i = 0; i < tst.length; i++) {
                  const b = { open: tq.open && tq.open[i], high: tq.high && tq.high[i], low: tq.low && tq.low[i], close: tq.close && tq.close[i] };
                  if (!okBar(b)) continue;
                  let start = tst[i] - 60;
                  if ((Math.floor(start / 60) + 480) % 1440 >= 13 * 60 + 30) start -= 60;   // 13:30 收盤集合競價併進前一根
                  twDay = taipeiDay(start);
                  const key = Math.floor(start / step) * step * 1000;
                  const last = merged[merged.length - 1];
                  if (last && last.ts === key) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; }
                  else merged.push({ ts: key, open: b.open, high: b.high, low: b.low, close: b.close, volume: 0 });
                }
                if (merged.length && twDay) {
                  bars = bars.filter((x) => !(typeof x.ts === "number" && taipeiDay(x.ts / 1000) === twDay));
                  merged.forEach((x) => bars.push({ ts: x.ts, open: r2(x.open), high: r2(x.high), low: r2(x.low), close: r2(x.close), volume: 0 }));
                  bars.sort((x, y) => x.ts - y.ts);
                }
              }
            } catch (twErr) { /* 台灣版抓不到就用國際版 */ }
          }
        } else if (FUT_NAVER) {
          bars = await naverKospiFutBars(tf);
          const nq = await naverKospiFut();
          if (nq && bars.length) {
            if (tf !== "1d") bars.forEach((b) => { if (b.ts > Date.now() - 24 * 3600000) b.ref = nq.prev; });
            else { const last = bars[bars.length - 1]; if (String(last.ts).slice(0, 10) === nq.date) last.ref = nq.prev; }
          }
        } else if (FUT_BAR) {
          // 期貨 K 線：新浪 1 分／5 分／日線（幾乎即時，最後一根就是正在走的）；新浪日線沒有的（日經）改用 Yahoo 的 NKD=F 日線。近 20 小時內的 K 棒帶 ref＝昨結算價，K 線圖標題的漲跌拿它算
          const fid = idxId.slice(3);
          try { bars = await sinaFutBars(FUT_BAR, tf); } catch (eS) { bars = []; }
          if (!bars.length && tf === "1d" && FUT_YAHOO[fid]) {
            const y = await upstreamJson("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(FUT_YAHOO[fid]) + "?interval=1d&range=1y", 30);
            const r0 = y && y.chart && y.chart.result && y.chart.result[0], q = (r0 && r0.indicators && r0.indicators.quote && r0.indicators.quote[0]) || {}, st = (r0 && r0.timestamp) || [];
            for (let i = 0; i < st.length; i++) { const b = { open: q.open && q.open[i], high: q.high && q.high[i], low: q.low && q.low[i], close: q.close && q.close[i] }; if (okBar(b)) bars.push({ ts: taipeiDay(st[i]) + "T00:00:00+00:00", open: r2(b.open), high: r2(b.high), low: r2(b.low), close: r2(b.close), volume: (q.volume && q.volume[i]) || 0, closeTime: "收盤" }); }
          }
          if (bars.length) {
            const qf = (await sinaFutQuotes())[fid];
            if (qf && tf !== "1d" && qf.prev) bars.forEach((b) => { if (b.ts > Date.now() - 20 * 3600000) b.ref = qf.prev; });
            if (qf && tf === "1d") {   // 日線最後一根（目前交易日）的開高低收換成即時報價的：新浪日經日線的開盤價不準
              const last = bars[bars.length - 1];
              if (Math.abs(last.close - qf.price) / qf.price < 0.03 && Number.isFinite(qf.open) && qf.open > 0 && Number.isFinite(qf.high) && qf.high > 0 && Number.isFinite(qf.low) && qf.low > 0) { last.open = qf.open; last.high = Math.max(qf.high, qf.price); last.low = Math.min(qf.low, qf.price); last.close = qf.price; if (qf.prev) last.ref = qf.prev; }
            }
          }
        } else if (wSym) {
          // 日經／韓國／道瓊／那斯達克／費半：Yahoo 公開圖表 API，日線一年、5 分 1 個月、1 分 5 天（沒有台股那套 13:30 集合競價併根、台灣版 Yahoo 覆蓋）。
          // 日線的 ts 用「台北時間的日期」：亞股、美股的日K開始時間換成台北都還在同一個日曆日
          const rw = idxId === "tnx" ? (v) => Math.round(v * 1000) / 1000 : usS ? usPx : r2;   // 殖利率留 3 位小數（圖上、首頁都寫 3 位），其他兩位
          const spec = tf === "1d" ? "interval=1d&range=1y" : tf === "5m" ? "interval=5m&range=1mo" : "interval=1m&range=5d";
          const tU = Date.now(), nightU = (US_NIGHT[idxId] || usS) && tf !== "1d" ? Promise.all([usNightBars(idxId, tf, ctx, url.origin), Promise.race([usS ? naverUsMany([idxId]).then((o) => o[idxId] || null) : naverUsQuote(idxId), new Promise((res) => setTimeout(() => res(null), 1500))])]).then((v) => { tmk("night", tU); return v; }, () => { tmk("night", tU); return null; }) : null;   // 跟 Yahoo 同時抓
          const y = await upstreamJson("https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(wSym) + "?" + spec, tf === "1d" ? 30 : 5);
          const r0 = y && y.chart && y.chart.result && y.chart.result[0];
          if (!r0) throw new Error("Yahoo 沒有 " + wSym + " 資料");
          const q = (r0.indicators && r0.indicators.quote && r0.indicators.quote[0]) || {};
          const stamps = r0.timestamp || [];
          for (let i = 0; i < stamps.length; i++) {
            const b = { open: q.open && q.open[i], high: q.high && q.high[i], low: q.low && q.low[i], close: q.close && q.close[i] };
            if (!okBar(b)) continue;
            const nb = { ts: tf === "1d" ? taipeiDay(stamps[i]) + "T00:00:00+00:00" : stamps[i] * 1000, open: rw(b.open), high: rw(b.high), low: rw(b.low), close: rw(b.close), volume: (q.volume && q.volume[i]) || 0 };
            if (tf === "1d") nb.closeTime = "收盤";   // 日K 資訊列寫「2026/11/5 收盤」，不要套台股的 13:30
            bars.push(nb);   // 每天最後那根平的（收盤集合競價的官方收盤價）要留著，不然圖上的收盤跟官方差一截（韓國 5341 對 5383.8）
          }
          // 2026-11-05 使用者：要即時行情。分K 再問一次台灣版 Yahoo 的 1 分K（最近一個交易日），它的最後一根比國際版新的話，從它第一根開始換成台灣版的（5 分K 由 1 分K 合併）
          if (tf !== "1d" && bars.length) {
            try {
              const tw = await upstreamJson("https://tw.stock.yahoo.com/_td-stock/api/resource/FinanceChartService.ApacLibraCharts;symbols=" + encodeURIComponent(JSON.stringify([wSym])) + ";type=tick", 5);
              const c0 = tw && tw[0] && tw[0].chart, tq = c0 && c0.indicators && c0.indicators.quote && c0.indicators.quote[0], tst = (c0 && c0.timestamp) || [];
              if (tq && tst.length) {
                const step = tf === "5m" ? 300000 : 60000, merged = [];
                for (let i = 0; i < tst.length; i++) {
                  const b = { open: tq.open && tq.open[i], high: tq.high && tq.high[i], low: tq.low && tq.low[i], close: tq.close && tq.close[i] };
                  if (!okBar(b)) continue;
                  const key = Math.floor(tst[i] * 1000 / step) * step, last = merged[merged.length - 1], vol = Number(tq.volume && tq.volume[i]) || 0;
                  if (last && last.ts === key) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; last.volume += vol; }
                  else merged.push({ ts: key, open: b.open, high: b.high, low: b.low, close: b.close, volume: vol });
                }
                if (merged.length && merged[merged.length - 1].ts > bars[bars.length - 1].ts) {
                  const first = merged[0].ts;
                  bars = bars.filter((x) => x.ts < first).concat(merged.map((x) => ({ ts: x.ts, open: rw(x.open), high: rw(x.high), low: rw(x.low), close: rw(x.close), volume: x.volume })));
                }
              }
            } catch (twErr) { /* 台灣版抓不到就用國際版 */ }
          }
          // 美債 10 年期：Yahoo ^TNX 只有芝加哥選擇權交易所時段的分K；日經／韓國／恒生：Yahoo 分K 慢約 15 分鐘。
          // 把 Worker 自己每 10 秒記錄的 1 分K（Durable Object）接在 Yahoo 最後一根後面
          if (REC_SYMS.indexOf(idxId) >= 0 && tf !== "1d") {
            const rec = (await recorderBars(env, idxId)).filter((b) => recInSession(idxId, b.ts));   // 收盤後記下的平 K 棒不要
            if (rec.length) {
              const step = tf === "5m" ? 300000 : 60000, bucket = new Map();
              for (const b of rec) {
                const k = Math.floor(b.ts / step) * step, g = bucket.get(k);
                if (!g) bucket.set(k, { ts: k, open: b.open, high: b.high, low: b.low, close: b.close, volume: 0 });
                else { g.high = Math.max(g.high, b.high); g.low = Math.min(g.low, b.low); g.close = b.close; }
              }
              const lastY = bars.length ? bars[bars.length - 1].ts : 0;
              const add = Array.from(bucket.values()).sort((x, y) => x.ts - y.ts).filter((b) => b.ts > lastY).map((b) => ({ ts: b.ts, open: rw(b.open), high: rw(b.high), low: rw(b.low), close: rw(b.close), volume: 0 }));
              bars = bars.concat(add);
            }
          }
          // TradingView 即時價（2 分鐘內有更新才算盤中）：分K 最後一根的收盤／高低換成它，過了這根的時間就接一根新的；日線今天那根的開高低收換成它的
          try {
            const tv = usS ? null : (await tvQuotes())[idxId];   // 那份只有指數，個股不用問
            if (tv && Number.isFinite(tv.price) && bars.length && Date.now() / 1000 - tv.time < 120 && (tf === "1d" || recInSession(idxId, Date.now()))) {
              const p = rw(tv.price), last = bars[bars.length - 1];
              if (tf === "1d") {
                const lastDay = String(last.ts).slice(0, 10), day = tvExDay(tv.time, idxId);
                if (day === lastDay) { last.close = p; if (Number.isFinite(tv.high)) last.high = rw(tv.high); if (Number.isFinite(tv.low)) last.low = rw(tv.low); if (Number.isFinite(tv.open)) last.open = rw(tv.open); }
                else if (day > lastDay) bars.push({ ts: day + "T00:00:00+00:00", open: rw(Number.isFinite(tv.open) ? tv.open : p), high: rw(Number.isFinite(tv.high) ? tv.high : p), low: rw(Number.isFinite(tv.low) ? tv.low : p), close: p, volume: 0, closeTime: "收盤" });
              } else {
                const step = tf === "5m" ? 300 : 60, bk = Math.floor(tv.time / step) * step * 1000;
                if (bk === last.ts) { last.close = p; last.high = Math.max(last.high, p); last.low = Math.min(last.low, p); }
                else if (bk > last.ts && bk - last.ts <= step * 6000) bars.push({ ts: bk, open: last.close, high: Math.max(last.close, p), low: Math.min(last.close, p), close: p, volume: 0 });
              }
            }
            // 2027-01-01 走勢圖：美債這一盤（紐約 18:00 換日）的昨收＝TradingView 現價－漲跌，跟首頁那一格同一個（日K 的收盤是另一個口徑，差 0.01 左右）
            if (idxId === "tnx" && tf !== "1d" && tv && Number.isFinite(tv.chg) && bars.length) {
              const td = (ms) => tvExDay(ms / 1000 + 6 * 3600, idxId), prev = Math.round((tv.price - tv.chg) * 10000) / 10000, cur = td(tv.time * 1000);
              if (prev > 0) for (let i = bars.length - 1; i >= 0 && td(bars[i].ts) === cur; i--) bars[i].ref = prev;
            }
          } catch (tvErr) { /* 抓不到就維持 Yahoo 的 */ }
          if ((US_NIGHT[idxId] || usS) && tf !== "1d") bars = usVolFix(bars);
          const nu = nightU && bars.length ? await nightU : null;   // SOXX、台積電 ADR、美股個股：接上台灣白天盤、盤前盤後
          if (nu) bars = usAllDay(bars, nu[0], tf, nu[1], !!usS, ((globalThis.__naverUs || {})[idxId] || {}).pc);
        } else if (sfCfg) {
          // 2026-11-30 台積電期／聯電期／台灣50期近月：日K＝期交所官方日盤；5 分K／1 分K＝今天日盤＋最近一個夜盤（期交所只給當盤）；2026-12-03 起其他股期也一樣
          bars = tf === "1d" ? await stockFutDaily(sfCfg, ctx, url.origin) : await stockFutIntraday(sfCfg, tf, ctx, url.origin);
        } else if (idxId === "txf") {
          // 台指期近月（2026-10-29 使用者）：近月合約自己會換（期交所 getQuoteList 的第一檔月合約，到期日收盤後下個月就變近月）。
          // 1 分K／5 分K＝今天日盤（08:45～13:45，沒開盤就是最後一個交易日）：期交所只給當天；日線＝期交所官方每日行情的日盤（一般交易時段）近月，今天還沒進官方資料就用即時報價補一根
          // 期交所抓不到（Worker 被擋 520、後端代打也失敗）就改用台灣版 Yahoo 的台指期近月：報價、夜盤＋日盤的 1 分K
          let yTx = null, near = null;
          const intraTf = tf === "1m" || tf === "5m";
          // 2026-12-21 使用者（台指期近月 5 分K、走勢圖的 K 線圖開很慢）：原本找近月→抓今天日盤→抓夜盤→抓前幾天，四趟一趟等一趟。
          // 前幾天的 K 棒（只接當盤以前的）一開始就去拿，跟其他幾趟同時進行；找近月合約代號可以先用 1 分鐘內的那份（背景更新）；日盤、夜盤分K 同時抓
          const tH = Date.now();
          const histP = intraTf ? txfHistoryBars(tf, ctx, url.origin).then((v) => { tmk("hist", tH); return v; }, () => { tmk("hist", tH); return null; }) : null;
          const tQ = Date.now();
          try { near = await txfNearQuote(intraTf ? { staleMs: 60000, ctx } : null); } catch (e0) {
            yTx = await txfYahooTw();
            const tyd = yTx.tradeDay;   // 2026-12-11：不用 sec 推（星期五夜盤 Yahoo 標成星期日，會多一根星期日的日K）
            const dayBars = yTx.bars.filter((x) => { const mm = (Math.floor(x.ts / 60000) + 480) % 1440; return mm >= 8 * 60 + 45 && mm < 13 * 60 + 45; });
            // 2026-12-11 審查：Yahoo 的量（yTx.volume）是整個交易日的（夜盤＋日盤），日K 那根的量改用日盤 1 分K 加總（開高低本來就只拿日盤的 K 棒）
            near = { CDate: tyd, COpenPrice: dayBars.length ? dayBars[0].open : null, CHighPrice: dayBars.length ? Math.max.apply(null, dayBars.map((x) => x.high)) : null, CLowPrice: dayBars.length ? Math.min.apply(null, dayBars.map((x) => x.low)) : null, CLastPrice: yTx.price, CTotalVolume: dayBars.length ? dayBars.reduce((t, x) => t + (Number(x.volume) || 0), 0) : yTx.volume, CRefPrice: yTx.ref };
          }
          tmk("quote", tQ);
          const num = (v) => { const n = Number(String(v == null ? "" : v).replace(/,/g, "")); return Number.isFinite(n) && String(v).trim() !== "" ? n : null; };
          const qd = String(near.CDate || "");
          const qDay = qd.slice(0, 4) + "-" + qd.slice(4, 6) + "-" + qd.slice(6, 8);
          // 2026-11-05 使用者：台指期近月 5 分K 變示範資料。getQuoteList 有後端代打、getChartData1M 沒有，期交所對 Worker 一直回 520 →
          // 抓分K 失敗（報價成功也一樣）就改用台灣版 Yahoo 的台指期近月 1 分K（跟期交所沒資料時同一條路）
          let chartJ = null, nightP = null;
          if (!yTx && intraTf) {
            const tN = Date.now();
            nightP = txfMis("getChartData1M", { SymbolID: near.SymbolID.replace("-F", "-M"), CID: "TXF", MarketType: "1", SymbolType: "F", KindID: "1" }, 8000, { backendFirst: true })
              .then((j) => { tmk("night", tN); return j; }, (eN) => { tmk("night", tN); throw eN; });
            nightP.catch(() => {});   // 日盤失敗改走 Yahoo 時用不到夜盤這份，不要變成沒人接的錯誤
            const tD = Date.now();
            try { chartJ = await txfMis("getChartData1M", { SymbolID: near.SymbolID, CID: "TXF", MarketType: "0", SymbolType: "F", KindID: "1" }, 8000, { backendFirst: true }); } catch (eC) { yTx = await txfYahooTw(); }
            tmk("day", tD);
          }
          if (yTx && (tf === "1m" || tf === "5m")) {
            if (tf === "1m") bars = yTx.bars;
            else {
              const bucket5 = new Map();
              for (const b of yTx.bars) {
                const k = Math.floor(b.ts / 300000), g = bucket5.get(k);
                if (!g) bucket5.set(k, { ts: k * 300000, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume, ref: b.ref });
                else { g.high = Math.max(g.high, b.high); g.low = Math.min(g.low, b.low); g.close = b.close; g.volume += b.volume; }
              }
              bars = Array.from(bucket5.keys()).sort((x, y) => x - y).map((k) => bucket5.get(k));
            }
          } else if (tf === "1m" || tf === "5m") {
            // 日盤（08:45～13:45）＋夜盤（15:00～隔天 05:00）接在一起，照時間排；期交所只給「最近一個」日盤、「最近一個」夜盤
            // （夜盤開著時：今天日盤＋今晚到現在；隔天早上 08:45 前：昨天日盤＋昨晚整個夜盤；08:45 後：今天日盤＋昨晚夜盤）。
            // 每根 K 棒帶 ref＝昨結算價（日盤＝日盤的參考價，夜盤＝夜盤的參考價＝當天日盤結算價），K 線圖標題的漲跌用它算（使用者 2026-10-29）
            const ticksToBars = (rt, dateOf) => {
              const out = [];
              for (const t of (rt.Ticks || [])) {
                const hh = Number(String(t[0]).slice(0, 2)), mm = Number(String(t[0]).slice(2, 4));
                const b = { open: num(t[1]), high: num(t[2]), low: num(t[3]), close: num(t[4]), volume: num(t[5]) || 0 };
                const base = dateOf(hh, mm);
                if (!okBar(b) || !base || !Number.isFinite(hh)) continue;
                // Ticks 的時間是那根 1 分K 的收盤時間（084600＝08:45～08:46），K 棒時間（ts）用開始時間，跟個股一樣
                b.ts = base + (hh * 60 + mm) * 60000 - 8 * 3600000 - 60000;
                // 2026-12-12：夜盤最後會多一筆「046000」（跟 050000 同一分鐘、是暫時的那份；量加總只有拿掉它才等於總量）→ 同一個時間後面那筆蓋前面的
                if (out.length && out[out.length - 1].ts === b.ts) out[out.length - 1] = b; else out.push(b);
              }
              return out;
            };
            const cj = chartJ;
            const rt = (cj && cj.RtData) || {};
            const cd = String((rt.Quote && rt.Quote.CDate) || near.CDate || "");
            const dayBase = Date.UTC(Number(cd.slice(0, 4)), Number(cd.slice(4, 6)) - 1, Number(cd.slice(6, 8)));
            const dayRef = num(rt.Quote && rt.Quote.CRefPrice) !== null ? num(rt.Quote.CRefPrice) : num(near.CRefPrice);
            const dayBars = ticksToBars(rt, () => (Number.isFinite(dayBase) ? dayBase : null)).map((b) => Object.assign(b, { ref: dayRef }));
            let nightBars = [];
            try {
              if (!nightP) throw new Error("沒有夜盤請求");
              const nj = await nightP;   // 上面跟日盤同時發出去的那一趟
              const nrt = (nj && nj.RtData) || {};
              // 夜盤 15:00 開始、隔天 05:00 結束：Ticks 只有時間沒有日期，開始那天用現在的台北時間推（15:00 以前＝前一個晚上開始的；週末、休市日往前找到最近的交易日），
              // 15:00 以後的 K 棒算開始那天、凌晨的算隔天
              const nowT = new Date(Date.now() + 8 * 3600000);
              const sd = new Date(Date.parse(twOnOrBeforeTradingDay(twYmd(nowT.getUTCHours() < 15 ? Date.now() - 86400000 : undefined)) + "T00:00:00Z"));
              const nightRef = num(nrt.Quote && nrt.Quote.CRefPrice);
              nightBars = ticksToBars(nrt, (hh) => (hh >= 15 ? sd.getTime() : sd.getTime() + 86400000)).map((b) => Object.assign(b, { ref: nightRef }));
              const lastN = nightBars.length ? nightBars[nightBars.length - 1].ts : 0;
              if (lastN > Date.now() + 120000 || (lastN && Date.now() - lastN > 30 * 3600000 && dayBase !== sd.getTime())) nightBars = [];   // 日期推錯（還沒開始的新夜盤、或太舊）就不放；緊接在最近那個日盤後面的（週日、連假）要留
            } catch (e) { nightBars = []; }
            const m1 = dayBars.concat(nightBars).sort((a, c) => a.ts - c.ts);
            if (tf === "1m") bars = m1;
            else {
              const bucket = new Map();
              for (const b of m1) {
                const k = Math.floor(b.ts / 300000);   // 台北時間跟 UTC 差整數小時，5 分鐘的邊界一樣（日盤 08:45、夜盤 15:00 都對得上）
                const g = bucket.get(k);
                if (!g) bucket.set(k, { ts: k * 300000, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume, ref: b.ref });
                else { g.high = Math.max(g.high, b.high); g.low = Math.min(g.low, b.low); g.close = b.close; g.volume += b.volume; }
              }
              bars = Array.from(bucket.keys()).sort((a, c) => a - c).map((k) => bucket.get(k));
            }
          } else {
            // 期交所官方每日行情（CSV、Big5，一次最多查一個月）：每天的「一般」（日盤）列裡，到期月份最小的那一檔＝近月
            // 2026-12-11 例行檢查：抓月資料搬到 txfDailyMonthRows（分K 的 ref 也要用結算價）。每根日K 帶 ref＝前一個交易日「同一個合約」的結算價
            // （期交所的漲跌就是這樣算；原本只有最後一根有 ref，而且 15:00 以後拿到的是夜盤的參考價＝當天的結算價，12-11 寫成 +32，官方是 −2414）
            const st = await futDailyStore("TX");
            const results = await Promise.all(txfDailyMonths(6).map((m) => txfDailyMonthRows(m, ctx, st).catch(() => txfDailyMonthRows(m, ctx, st)).catch(() => [])));   // 期交所偶爾單月失敗，重試一次
            const nearOf = new Map(), settleOf = new Map();
            for (const row of [].concat.apply([], results)) {
              if (row.settle > 0) settleOf.set(row.day + "|" + row.month, row.settle);
              const cur = nearOf.get(row.day);
              if (!cur || row.month < cur.month) nearOf.set(row.day, row);
            }
            const dayList = Array.from(nearOf.keys()).sort();
            bars = dayList.map((d, i) => {
              const r = nearOf.get(d);
              // 前一個交易日同一個合約的結算價；中間缺資料（隔超過 10 天，那個月沒抓到）或查不到就用「收盤 − 漲跌價」（漲跌價也是對前一日結算價）
              let ref = i > 0 && Date.parse(d) - Date.parse(dayList[i - 1]) <= 10 * 86400000 ? settleOf.get(dayList[i - 1] + "|" + r.month) || null : null;
              if (!(ref > 0) && Number.isFinite(r.change)) ref = Math.round((r.close - r.change) * 100) / 100;
              // 2026-12-12 使用者：「早上日盤跟晚上夜盤都要一直接續下去…你不要分日盤跟夜盤」→ 日K＝全盤：前一晚夜盤＋當天日盤合成一根
              //   （開＝夜盤開盤、高低＝兩盤最高最低、收＝日盤收盤、量＝兩盤加總；漲跌照舊對前一個交易日結算價）
              const bar = r.nOpen > 0
                ? { ts: d + "T00:00:00+00:00", open: r.nOpen, high: Math.max(r.high, r.nHigh), low: Math.min(r.low, r.nLow), close: r.close, volume: r.volume + (r.nVolume || 0) }
                : { ts: d + "T00:00:00+00:00", open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume };
              if (!(r.nOpen > 0)) bar.noNight = true;
              if (ref > 0) bar.ref = ref;
              return bar;
            });
            // 官方資料收盤後才有：今天還沒進來就用即時報價補今天這一根（日盤開高低現價、累計量）
            let lastDay = bars.length ? bars[bars.length - 1].ts.slice(0, 10) : "";
            const todayBar = { open: num(near.COpenPrice), high: num(near.CHighPrice), low: num(near.CLowPrice), close: num(near.CLastPrice) };
            // 2026-12-04 使用者：台指期日線最後一根開高低是 0、價格軸拉到負的、K 棒比例壞掉。原因：15:00 夜盤開了以後期交所報價的日期換成下一個交易日，日盤開高低還是 0，現價是夜盤價。
            // 開高低收都要大於 0 才補；日盤還沒開就照 XQ：把前一個夜盤（日盤收盤 13:45 之後）組成下一個交易日的日線（開＝夜盤第一根、高低＝夜盤最高最低、收＝夜盤最新）。
            const posBar = (x) => okBar(x) && x.open > 0 && x.high > 0 && x.low > 0 && x.close > 0;
            let pushed = "";   // 2026-12-11 例行檢查：補上去的那一根是 live（即時報價的日盤）還是 night（夜盤組的）
            // 2026-12-12 使用者（日K 日盤夜盤要連續）：補上去的那一根也是全盤＝前一晚夜盤＋日盤（日盤還沒開就只有夜盤）。
            //   下一個交易日：報價的日期比官方最後一天新就用它；週末、假日報價還停在官方最後一天（週六早上＝星期五）→ 官方最後一天之後的下一個平日（星期五夜盤＝下週一那根）
            //   夜盤 K 棒＝txfHistoryBars 的 5 分K（後端存的期交所分K＋Yahoo WTX&），最多等 4 秒，抓不到就只有日盤
            let pendDay = qDay > lastDay && twIsTradingDay(qDay) ? qDay : lastDay ? twStepTradingDay(lastDay, 1) : "";
            let hist5 = null;
            const nightBetween = async (fromDay, toDay) => {
              if (hist5 === null) {
                try { hist5 = await Promise.race([txfHistoryBars("5m", ctx, url.origin, { fresh: true }), new Promise((res) => setTimeout(() => res([]), 4000))]); } catch (eN) { hist5 = []; }
                if (!Array.isArray(hist5)) hist5 = [];
              }
              const openAt = Date.parse(toDay + "T08:45:00+08:00");
              let cut = Date.parse(fromDay + "T15:00:00+08:00");
              // 官方資料還沒更新的空檔（例：官方最後一天是星期四、報價已經換到下週一）中間夾著日盤的 K 棒 → 只拿最後一個日盤之後的夜盤
              for (const x of hist5) { const mm = (Math.floor(x.ts / 60000) + 480) % 1440; if (typeof x.ts === "number" && x.ts >= cut && x.ts < openAt && mm >= 525 && mm < 825) cut = x.ts + 1; }
              return hist5.filter((x) => typeof x.ts === "number" && x.ts >= cut && x.ts < openAt && posBar(x));
            };
            const nightAgg = (nb) => (nb.length ? { open: nb[0].open, high: Math.max.apply(null, nb.map((x) => x.high)), low: Math.min.apply(null, nb.map((x) => x.low)), close: nb[nb.length - 1].close, volume: nb.reduce((t, x) => t + (x.volume || 0), 0), endTs: nb[nb.length - 1].ts + 300000 } : null);
            const nightLabel = (endTs) => "夜盤 " + new Date(Math.min(endTs, Date.now()) + 8 * 3600000).toISOString().slice(11, 16);   // 只有夜盤的那根，K 線圖標題寫「夜盤 05:00」不寫 13:45
            // 2026-12-25：官方少了已經收盤的那幾天（存檔還沒更新、期交所又擋），而且報價已經換到下一盤（15:00 以後）：用 5 分K 的日盤補那一根
            for (let n = 0; n < 3 && lastDay; n++) {
              const d = twStepTradingDay(lastDay, 1);
              if (d === qDay || Date.now() < Date.parse(d + "T13:45:00+08:00")) break;
              await nightBetween(lastDay, d);   // 只是要讓 hist5 讀進來
              const b = futDayFromBars(hist5, d);
              if (!b) break;
              const ref = settleOf.get(lastDay + "|" + txfNearYm(Date.parse(d + "T08:45:00+08:00")));
              bars.push(Object.assign({ ts: d + "T00:00:00+00:00", noNight: true }, b, ref > 0 ? { ref } : {}));
              lastDay = d;
              pendDay = qDay > lastDay && twIsTradingDay(qDay) ? qDay : twStepTradingDay(lastDay, 1);
            }
            // 官方最後幾根沒有「盤後」列（期交所還沒放上去）：用 5 分K 的夜盤補成全盤
            for (let i = Math.max(1, bars.length - 3); i < bars.length; i++) {
              if (!bars[i].noNight) continue;
              const nA = nightAgg(await nightBetween(bars[i - 1].ts.slice(0, 10), bars[i].ts.slice(0, 10)));
              if (nA) Object.assign(bars[i], { open: nA.open, high: Math.max(bars[i].high, nA.high), low: Math.min(bars[i].low, nA.low), volume: bars[i].volume + nA.volume });
            }
            bars.forEach((b) => { delete b.noNight; });
            if (pendDay && lastDay) {
              const nA = nightAgg(await nightBetween(lastDay, pendDay));
              if (qDay === pendDay && posBar(todayBar)) {
                const dv = num(near.CTotalVolume) || 0;
                bars.push(nA ? { ts: pendDay + "T00:00:00+00:00", open: nA.open, high: Math.max(todayBar.high, nA.high), low: Math.min(todayBar.low, nA.low), close: todayBar.close, volume: dv + nA.volume }
                  : { ts: pendDay + "T00:00:00+00:00", open: todayBar.open, high: todayBar.high, low: todayBar.low, close: todayBar.close, volume: dv });
                pushed = "live";
              } else if (nA) {
                // 日盤還沒開：只有夜盤那段（開＝夜盤第一根、高低＝夜盤最高最低、收＝夜盤最新），日盤一開就接著長
                // 夜盤開著時期交所近月報價的日期已經換成下一個交易日、現價是夜盤價：收盤用它（5 分K 可能慢一點）
                const lp = qDay === pendDay ? num(near.CLastPrice) : null;
                const cl = lp > 0 ? lp : nA.close;
                bars.push({ ts: pendDay + "T00:00:00+00:00", open: nA.open, high: Math.max(nA.high, cl), low: Math.min(nA.low, cl), close: cl, volume: nA.volume, closeTime: nightLabel(nA.endTs) });
                pushed = "night";
              }
            }
            // 日K 的收盤時間是 13:45
            bars.forEach((b) => { if (!b.closeTime) b.closeTime = "13:45"; });
            // 2026-12-11 例行檢查：官方那幾根的 ref 上面已經用結算價算好，不再拿即時報價的參考價蓋掉（15:00 以後那是夜盤的參考價＝當天的結算價）。
            // 只有補上去的那一根（官方資料還沒有的交易日）才看即時報價：報價是那一天的日盤（期交所報價；Yahoo 最新成交在 15:00 以前）→ 用報價的參考價；
            // 夜盤組的、或 Yahoo 15:00 以後的報價（參考價已經是下一盤的）→ 先用官方最後一天、那一天近月合約的結算價，查不到才用報價的參考價
            if (pushed) {
              const quoteSameDay = !yTx || new Date((yTx.sec + 8 * 3600) * 1000).getUTCHours() < 15;
              const liveRef = quoteSameDay ? num(near.CRefPrice) : null;
              const csvRef = settleOf.get(lastDay + "|" + txfNearYm(Date.parse(pendDay + "T08:45:00+08:00"))) || null;
              const ref = pushed === "live" ? (liveRef || csvRef) : (csvRef || liveRef);
              if (ref > 0) bars[bars.length - 1].ref = ref;
            }
          }
          if (tf === "1m" || tf === "5m") {
            // 2026-11-30 使用者：台指期 5 分K 只有當盤十幾根 → 前面接最近幾天的日盤＋夜盤（2026-12-11 起：後端存的期交所分K＋Yahoo WTX& 5 分K，不再是永豐 kbars）；
            // 當盤照舊用期交所／Yahoo（比較即時），只拿後端「比當盤第一根還早」的 K 棒接在前面。後端沒這個端點或掛了就跟以前一樣只有當盤。
            try {
              const hist = await histP;   // 一開始就發出去的那一趟（抓不到是 null）
              if (!hist) throw new Error("沒有前幾天的 K 棒");
              const firstCur = bars.length ? bars[0].ts : Infinity;
              const older = hist.filter((b) => b.ts < firstCur);
              if (older.length) bars = older.concat(bars);
            } catch (eH) { /* 沒有歷史就只有當盤 */ }
          }
        } else {
          const hub = "https://hanstock-production-b872.up.railway.app/api/hub/index/otc/";
          if (tf === "5m" || tf === "1m") {
            const ovP = officialVol("TPEx");   // 跟分K 同時問
            const d = await upstreamJson(hub + (tf === "5m" ? "bars?include_current=true" : "bars1m?include_current=true"), 10);
            bars = (d.bars || []).filter(okBar).map((b) => ({ ts: Number(b.ts), open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 }));
            bars = otcVolFit(bars, await ovP);
          } else {
            const since = new Date(Date.now() + 8 * 3600000 - 400 * 86400000).toISOString().slice(0, 10);
            const otcVol = new Map(), lastOk = new Request(url.origin + "/__edge/otc-daily"), edge = typeof caches !== "undefined" && caches.default ? caches.default : null;
            let f = null;
            try {
              f = await upstreamJson("https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice&data_id=TPEx&start_date=" + since, 600);
              if (!(f && Array.isArray(f.data) && f.data.length)) throw new Error("FinMind 沒有櫃買日K");
              if (edge && ctx && ctx.waitUntil) ctx.waitUntil(edge.put(lastOk, new Response(JSON.stringify(f), { headers: { "content-type": "application/json", "cache-control": "public, max-age=604800" } })).catch(() => {}));
              globalThis.__otcDaily = f;
            } catch (eF) {   // 免費額度用完、連不上：用上一份好的（最近幾天下面會用櫃買 Hub 補），不要整張圖空白
              f = globalThis.__otcDaily || null;
              if (!f && edge) { const h = await edge.match(lastOk).catch(() => null); if (h) f = await h.json().catch(() => null); }
              if (!f) throw eF;
            }
            for (const row of (f && f.data) || []) {
              const b = { open: Number(row.open), high: Number(row.max), low: Number(row.min), close: Number(row.close) };
              const bv = Math.round((Number(row.Trading_Volume) || 0) / 1000); if (bv > 0) otcVol.set(String(row.date), bv);
              if (okBar(b)) bars.push({ ts: String(row.date) + "T00:00:00+00:00", open: b.open, high: b.high, low: b.low, close: b.close, volume: bv });
            }
            // 今天還沒有 FinMind 日K（晚上才有）：用櫃買 Hub 的 5 分K 組今天這根
            try {
              const d5 = await upstreamJson(hub + "bars?include_current=true", 10);
              const m5 = otcVolFit((d5.bars || []).filter(okBar).map((b) => Object.assign({}, b, { ts: Number(b.ts) })), otcVol);
              const lastDay = bars.length ? bars[bars.length - 1].ts.slice(0, 10) : "";
              const byDay = {};
              for (const b of m5) { const k = taipeiDay(Number(b.ts) / 1000); (byDay[k] = byDay[k] || []).push(b); }
              for (const d of Object.keys(byDay).sort()) {   // 平常只差今天；用舊的那份時把中間缺的幾天一起補上
                if (d <= lastDay) continue;
                const g = byDay[d];
                bars.push({ ts: d + "T00:00:00+00:00", open: g[0].open, high: Math.max.apply(null, g.map((x) => x.high)), low: Math.min.apply(null, g.map((x) => x.low)), close: g[g.length - 1].close, volume: g.reduce((a, x) => a + (x.volume || 0), 0), live: true });
              }
            } catch (e) { /* 沒有今天的就算了，日K停在最後一個有資料的交易日 */ }
          }
        }
        if (!bars.length) return Response.json({ status: "empty", error: "沒有資料", bars: [] }, { status: 200, headers: { "cache-control": "no-store" } });
        tmk("total", tm0);
        return Response.json(Object.assign({ status: "ok", id: idxId, interval: tf, bars }, usS ? { name: usM.name, exch: usM.exch } : {}), { headers: { "cache-control": "public, max-age=" + (FUT_BAR || FUT_NAVER ? 2 : wSym ? 3 : tf === "1d" ? 30 : 10), "server-timing": tmS.join(", ") } });   // 國際指數要即時：瀏覽器只留 3 秒
      } catch (err) {
        return Response.json({ status: "error", error: String(err), bars: [] }, { status: 502, headers: { "cache-control": "no-store" } });
      }
    }
    if (url.pathname === "/api/bidask") {
      // 2026-12-04 使用者：手機版族群頁成分股要有買進、賣出、總量、最高、最低。證交所即時報價一段 20 檔一起問，同一組 4 秒內共用
      const codes = [...new Set(String(url.searchParams.get("codes") || "").split(",").map((c) => c.trim().toUpperCase()).filter((c) => codePattern.test(c)))].slice(0, 120);
      if (!codes.length) return Response.json({ status: "empty", quotes: {} });
      const key = codes.slice().sort().join(","), cache = (globalThis.__bidask = globalThis.__bidask || {});
      const hit = cache[key];
      if (hit && Date.now() - hit.at < 4000) return Response.json(hit.data, { headers: { "cache-control": "no-store" } });
      const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : null; };
      const first = (s) => num(String(s || "").split("_")[0]);
      const quotes = {};
      const parts = [];
      for (let i = 0; i < codes.length; i += 20) parts.push(codes.slice(i, i + 20));
      const settled = await Promise.allSettled(parts.map((c) => fetchQuoteChunk(c, 6000)));
      for (const r of settled) {
        if (r.status !== "fulfilled") continue;
        for (const row of r.value || []) {
          if (!row || !row.c || quotes[row.c] && quotes[row.c].bid != null) continue;
          quotes[row.c] = { bid: first(row.b), ask: first(row.a), high: num(row.h), low: num(row.l), open: num(row.o), volume: Number.isFinite(parseInt(row.v, 10)) ? parseInt(row.v, 10) : null, price: num(row.z) };
        }
      }
      const data = { status: Object.keys(quotes).length ? "ok" : "empty", quotes };
      if (Object.keys(quotes).length) cache[key] = { at: Date.now(), data };
      return Response.json(data, { headers: { "cache-control": "no-store" } });
    }
    if (url.pathname === "/api/quote-book") {
      // 2026-12-02 使用者：看盤版面左上照 XQ 放個股報價（成交、漲跌、高低、昨收、量、五檔）。證交所即時報價本來就有五檔（a／f 賣、b／g 買），同一檔 3 秒內共用
      const code = String(url.searchParams.get("code") || "").trim().toUpperCase();
      if (!codePattern.test(code)) return Response.json({ status: "error", error: "代號不對" }, { status: 400 });
      const cache = (globalThis.__qbook = globalThis.__qbook || {});
      const hit = cache[code];
      if (hit && Date.now() - hit.at < 3000) return Response.json(hit.data, { headers: { "cache-control": "no-store" } });
      // 2026-12-17 使用者（2355 五檔整片「—」）：證交所即時報價盤中常擋 Cloudflare——回 520／525、幾秒不回、JSON 回一半；
      //   有時四到六成失敗（一次一次隨機），有時整段全擋（525）。同一時間從 Railway（HanStock 後端）問得到 →
      //   1) 20 秒內證交所擋過：先問後端代抓（/api/hub/quote-book，同一個格式）；
      //   2) 自己問證交所最多 2 次（520 很快回來就馬上再問；卡住的 2.5 秒放棄），總共不超過 4 秒（後端還不能問時 3 次、7 秒）；
      //   3) 還是沒有、也還沒問過後端：問後端；
      //   4) 都沒有：這台（或同一個機房，edge 快取）記著的上一份 2 分鐘內照給，標 stale＋age（幾秒前），畫面上寫「x 秒前」。
      //   後端還沒有這個端點（404）就 10 分鐘內不問
      const lastKey = new Request(url.origin + "/__edge/qbook-last/" + code);
      const now0 = Date.now();
      const misDown = now0 < (globalThis.__qbMisDownUntil || 0);
      // 2026-12-17 10:45 實測：證交所連 Railway 也擋（後端回 502）→ 後端失敗過 30 秒內不先問它，證交所照樣多試幾次
      const backendUsable = () => Date.now() >= (globalThis.__qbBackendMissUntil || 0) && Date.now() >= (globalThis.__qbBackendDownUntil || 0);
      const viaBackend = async (ms) => {
        const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), ms);
        let miss = false;
        try {
          const r = await fetch("https://hanstock-production-b872.up.railway.app/api/hub/quote-book?code=" + encodeURIComponent(code), {
            headers: { Accept: "application/json", "User-Agent": "tw-groups/1.0 (+https://tw-groups.judystock.workers.dev)" }, signal: ctrl.signal });
          if (r.status === 404) { miss = true; globalThis.__qbBackendMissUntil = Date.now() + 600000; throw new Error("後端還沒有五檔代抓"); }
          if (!r.ok) throw new Error("後端五檔 HTTP " + r.status);
          const j = await r.json();
          if (!j || j.status !== "ok" || !Array.isArray(j.bids) || !Array.isArray(j.asks)) throw new Error("後端五檔 " + (j && j.status));
          globalThis.__qbBackendDownUntil = 0;
          return j;
        } catch (eB) {
          if (!miss) globalThis.__qbBackendDownUntil = Date.now() + 30000;
          throw eB;
        } finally { clearTimeout(timer); }
      };
      const fromRows = (rows) => {
        const row = rows.find((r) => r && (r.z && r.z !== "-" || r.b || r.a)) || rows[0];
        if (!row) return null;
        const nums = (s) => String(s || "").split("_").filter((x) => x !== "").map(Number).filter((x) => Number.isFinite(x));
        const num = (v) => { const n = Number(v); return Number.isFinite(n) && String(v) !== "-" ? n : null; };
        return { status: "ok", code, name: row.n || "", market: row.ex || "", price: num(row.z), prevClose: num(row.y), open: num(row.o), high: num(row.h), low: num(row.l),
          volume: num(row.v), tickVol: num(row.tv), time: row.t || "", date: row.d || "", limitUp: num(row.u), limitDown: num(row.w),
          asks: nums(row.a).slice(0, 5).map((p, i) => ({ p, v: nums(row.f)[i] ?? null })), bids: nums(row.b).slice(0, 5).map((p, i) => ({ p, v: nums(row.g)[i] ?? null })) };
      };
      let data = null, rows = null, lastErr = null, tries = 0, askedBackend = false, via = "mis";
      if (misDown && backendUsable()) {
        askedBackend = true;
        try { data = await viaBackend(4500); via = "backend"; } catch (eB) { lastErr = eB; }
      }
      if (!data) {
        // 2026-12-18 盤中實測（09:05、09:07 各 60 次）：Worker 每 60 次有 3～4 次整個失敗（約 5～7%）——證交所一次失敗後只再問 1 次、後端那邊證交所也擋（全部 502）。
        //   改成「賽跑」：第一次 1.2 秒還沒回就同時再發一次（不等它卡到逾時），第三次 2.4 秒；後端還能問時 1.2 秒那一刻也一起問它；
        //   誰先拿到五檔就用誰；某一次很快失敗（520）就馬上發下一個。總共不超過 5.5 秒（前面已先問過後端：4.5 秒）
        const t0 = Date.now(), total = askedBackend ? 4500 : 5500;
        const racers = [{ at: 0, kind: "mis" }, { at: 1200, kind: "mis" }];
        if (!askedBackend && backendUsable()) racers.push({ at: 1200, kind: "backend" });
        racers.push({ at: 2400, kind: "mis" }, { at: 3000, kind: "mis" }, { at: 3600, kind: "mis" });   // 09:33 實測：證交所連回 520（很快就回、不是卡住）三次都失敗、5.5 秒只用了不到 2 秒 → 最多 5 次
        let misFailed = 0, misOk = false;
        const won = await new Promise((resolve) => {
          let fin = false, active = 0, next = 0, timer = null;
          const done = (w) => { if (fin) return; fin = true; clearTimeout(timer); resolve(w); };
          const arm = () => {   // 下一個排定的發出時間
            clearTimeout(timer);
            if (fin || next >= racers.length) return;
            timer = setTimeout(launch, Math.max(0, racers[next].at - (Date.now() - t0)));
          };
          const launch = () => {
            if (fin) return;
            const left = total - (Date.now() - t0);
            if (next >= racers.length || left < 800) { if (!active) done(null); return; }
            const r = racers[next++];
            active++;
            let run;
            if (r.kind === "mis") {
              tries++;
              run = fetchQuoteChunk([code], Math.min(2500, left)).then((rs) => {
                if (rs && rs.length) { misOk = true; return { data: fromRows(rs), via: "mis" }; }
                rows = rs || rows; const e = new Error("證交所回空的"); e.empty = true; throw e;   // 回空的不算被擋，也不算贏
              });
            } else { askedBackend = true; run = viaBackend(Math.min(4500, left)).then((j) => ({ data: j, via: "backend" })); }
            run.then((w) => { active--; done(w); }, (e) => {
              active--; lastErr = e;
              if (r.kind === "mis" && !e.empty) misFailed++;
              launch();   // 失敗了：馬上換下一個（沒有下一個、時間也到了、也沒有還在跑的就收工）
            });
            arm();
          };
          launch();
        });
        if (won) {
          data = won.data; via = won.via;
          if (via === "mis") globalThis.__qbMisDownUntil = 0;
          else if (misFailed && !misOk) globalThis.__qbMisDownUntil = Date.now() + 20000;
        } else if (!rows) globalThis.__qbMisDownUntil = Date.now() + 20000;
      }
      if (!data) {   // 問不到，或證交所回空的（被擋時偶爾這樣）：有上一份就給上一份
        let last = hit && hit.data && hit.data.status === "ok" ? { data: hit.data, at: hit.at } : null;
        if (typeof caches !== "undefined" && caches.default) {
          try {
            const e = await caches.default.match(lastKey);
            const at = e ? Number(e.headers.get("x-built-at") || 0) : 0;
            if (e && at > (last ? last.at : 0)) last = { data: await e.json(), at };
          } catch (eQ) { /* 讀不到快取就算了 */ }
        }
        if (last && Date.now() - last.at < 120000) {
          return Response.json(Object.assign({}, last.data, { stale: true, age: Math.round((Date.now() - last.at) / 1000), tries }), { headers: { "cache-control": "no-store" } });
        }
        if (rows) return Response.json({ status: "empty", code }, { headers: { "cache-control": "no-store" } });
        return Response.json({ status: "error", error: String(lastErr), tries }, { status: 502, headers: { "cache-control": "no-store" } });
      }
      // 後端那份如果自己也是舊的（stale＋age）：照實轉給畫面（記快取時也算成那個時間）
      const bAge = via === "backend" && data.stale && Number(data.age) >= 0 ? Number(data.age) * 1000 : 0;
      const out = Object.assign({}, data);
      await useOfficialVolume({ [code]: out }, out.date);
      delete out.source;
      if (via === "backend") out.via = "backend";
      cache[code] = { at: Date.now() - bAge, data: Object.assign({}, out, { stale: undefined, age: undefined }) };
      if (!bAge && typeof caches !== "undefined" && caches.default && ((out.bids || []).length || (out.asks || []).length)) {
        const put = caches.default.put(lastKey, new Response(JSON.stringify(out), { headers: { "content-type": "application/json", "x-built-at": String(Date.now()), "cache-control": "public, max-age=180" } })).catch(() => {});
        if (ctx && ctx.waitUntil) ctx.waitUntil(put);
      }
      return Response.json(tries > 1 ? Object.assign({ tries }, out) : out, { headers: { "cache-control": "no-store" } });
    }
    if (url.pathname === "/api/sf-quotes") {
      // 2026-12-03 使用者：自選股的股期近月要有報價（照 XQ 的成交、漲跌、量、高、低）。ids＝CDF:4,QFF:8,…（商品代號:KindID）
      // 後端整類代打（cid=ALL，每個商品只回近月一列）一類問一次，日盤＋夜盤；後端還不支援整類時，名單內的三個（台積電／聯電／台灣50期）一檔一檔問
      const want = new Map();
      for (const part of String(url.searchParams.get("ids") || "").split(",")) {
        const m = /^([A-Z]{2}F):([4589])$/.exec(part.trim().toUpperCase()) || /^(TMF|MXF|TXF):(1)$/.exec(part.trim().toUpperCase());
        if (m && want.size < 300) want.set(m[1], m[2]);
      }
      if (!want.size) return Response.json({ status: "empty", quotes: {} });
      // 2026-12-11 使用者：永豐期貨 API 會依期貨交易量限制（每天流量也共用）→ 期貨報價全部改期交所 MIS（後端代打），不再問永豐 Snapshot（/api/hub/sf-snapshots）：
      //   股期一類問一次（cid=ALL）；微型台指（TMF，KindID 1）單問 cid=TMF（後端這一版才收這個商品，還沒上線前回 422 → 當沒有、10 分鐘內先不問）。
      //   期交所沒給的（擋後端、422、沒那一列；夜盤時段讀不到期交所夜盤也算），一次整批問台灣版 Yahoo 近一（W<商品代號>&、微台 WTM&）：
      //   最新成交在日盤時段放 day、其他放 night（src: "yahoo"）
      const tpq = new Date(Date.now() + 8 * 3600000), hmq = tpq.getUTCHours() * 100 + tpq.getUTCMinutes();
      // 15:00 以後到下一個日盤開盤前都看夜盤（17:25 開）。2026-12-12 使用者：原本週六 08:45 以後、週日、週一開盤前不問夜盤，週末停在星期五日盤 →
      //   改成平日 08:45～15:00 以外都問夜盤（自選股有夜盤就用夜盤）
      const nightQ = !(twIsTradingDay(twYmd()) && hmq >= 845 && hmq < 1500);
      const markets = nightQ ? ["0", "1"] : ["0"];
      const srcOf = (cid, k) => k + ":" + (k === "1" ? cid : "ALL");   // 期交所問法："KindID:商品代號或 ALL"
      const srcs = [...new Set([...want].map(([cid, k]) => srcOf(cid, k)))];
      const rowsOf = {};   // "kind:cid:market" → QuoteList
      const sfqCache = (globalThis.__sfqAll = globalThis.__sfqAll || {});   // 同一個 isolate 8 秒內共用（自選股每 20 秒問一次，好幾個分頁一起開也只問後端一次）
      const sfqNo = (globalThis.__sfqNo = globalThis.__sfqNo || {});   // 後端不代打的（422）：到這個時間以前先不問
      await Promise.all(srcs.flatMap((s) => markets.map(async (mk) => {
        const ck = s + ":" + mk, hit = sfqCache[ck];
        if (hit && Date.now() - hit.at < 8000) { rowsOf[ck] = hit.rows; return; }
        if (Date.now() < (globalThis.__txfMisBeBadUntil || 0) || Date.now() < (sfqNo[s] || 0)) return;   // 期交所正在擋後端／後端不收這個商品：不白打
        const k = s.split(":")[0], c = s.split(":")[1];
        try {
          const r = await hsFetchShort("/api/hub/txf-mis?market=" + mk + "&cid=" + c + "&kind=" + k + "&_=" + Math.floor(Date.now() / 5000), { headers: { Accept: "application/json", "User-Agent": "tw-groups/1.0" } }, 6000, true);
          if (r.ok) { const j = await r.json(); rowsOf[ck] = (j && j.RtData && j.RtData.QuoteList) || []; sfqCache[ck] = { at: Date.now(), rows: rowsOf[ck] }; }
          else if (r.status === 422 || r.status === 400 || r.status === 404) sfqNo[s] = Date.now() + 600000;
          else if (r.status >= 500) globalThis.__txfMisBeBadUntil = Date.now() + 60000;   // 期交所擋後端（502）：跟 txfMis 一樣 60 秒內不再請後端代打，下面一檔一檔問的也直接跳過、改問 Yahoo
        } catch (e) { /* 這一類讀不到就空著 */ }
      })));
      const quotes = {}, needY = [];
      for (const [cid, k] of want) {
        const s = srcOf(cid, k);
        const pick = (mk) => {
          const re = new RegExp("^" + cid + "[A-L][0-9]-" + (mk === "1" ? "M" : "F") + "$");
          return (rowsOf[s + ":" + mk] || []).find((x) => re.test(String(x.SymbolID || ""))) || null;
        };
        let d = pick("0"), n = nightQ ? pick("1") : null;
        if (!rowsOf[s + ":0"] && STOCK_FUT[cid.toLowerCase()]) {   // 後端還沒整類代打：名單內的照舊一檔一檔問
          const cfg = STOCK_FUT[cid.toLowerCase()];
          d = await stockFutNear(cfg, "0").catch(() => null);
          if (nightQ) n = await stockFutNear(cfg, "1").catch(() => null);
        }
        const day = stockFutQuoteOut(d), night = stockFutQuoteOut(n);
        // 2026-12-11：期交所擋後端時不再改用永豐 Kbars 算（期貨 API 會被限制）
        if (day || night) quotes[cid] = { symbol: ((d || n) || {}).SymbolID || "", day, night };
        if (!(day || night) || (nightQ && !night && !rowsOf[s + ":1"])) needY.push(cid);
      }
      if (needY.length) {
        const yq = await yahooFutQuotes(needY, { ctx }).catch(() => ({}));
        for (const cid of needY) {
          const y = yq[cid];
          if (!y) continue;
          const cur = quotes[cid] || { symbol: y.symbol, day: null, night: null };
          if (y.session === "day") cur.day = cur.day || y; else cur.night = cur.night || y;
          quotes[cid] = cur;
        }
      }
      const okQ = Object.keys(quotes).length > 0;
      if (okQ && url.searchParams.get("off") === "1") await useOfficialSfVolume(quotes);
      return Response.json({ status: okQ ? "ok" : "empty", quotes, at: Date.now() }, { headers: { "cache-control": "public, max-age=" + (okQ ? 10 : 5) } });
    }
    if (url.pathname === "/api/fut-trio") {
      // 2026-11-30 使用者：首頁三格（台積電期、聯電期、台灣50期近月）：日盤報價＋夜盤報價（夜盤 17:25 才開，沒開就 null）
      try {
        const rows = await Promise.all(Object.keys(STOCK_FUT).map(async (key) => {
          const cfg = STOCK_FUT[key];
          let misErr = false;
          const [d, n] = await Promise.all([stockFutNear(cfg, "0").catch(() => { misErr = true; return null; }), stockFutNear(cfg, "1").catch(() => { misErr = true; return null; })]);
          return { key, cfg, misErr, sym: (d || n || {}).SymbolID || "", day: stockFutQuoteOut(d), night: stockFutQuoteOut(n) };
        }));
        // 2026-11-30 18:00 起期交所擋後端時原本改用後端永豐 Kbars 算；2026-12-11 起不再用永豐（期貨 API 會被限制）→
        // 缺的那幾檔一次整批問台灣版 Yahoo 近一（只有最新那一盤：最新成交在日盤時段放日盤、其他放夜盤）
        const needY = rows.filter((x) => x.misErr && (!x.day || !x.night)).map((x) => x.cfg.cid);
        const yq = needY.length ? await yahooFutQuotes(needY, { ctx }).catch(() => ({})) : {};
        const tpn = new Date(Date.now() + 8 * 3600000), hmn = tpn.getUTCHours() * 100 + tpn.getUTCMinutes();
        const nightOpen = (hmn >= 1725 && twIsTradingDay(twYmd())) || (hmn < 500 && twIsTradingDay(twYmd(Date.now() - 86400000)));
        const items = rows.map((x) => {
          const y = x.misErr ? yq[x.cfg.cid] : null;
          let day = x.day, night = x.night;
          if (y && y.session === "day") day = day || y;
          else if (y) night = night || y;
          return { key: x.key, code: "IDX_" + x.key.toUpperCase(), name: x.cfg.name, symbol: x.sym || (y && y.symbol) || "", day, night, nightNote: x.misErr && !night && nightOpen ? "暫時讀不到" : undefined };
        });
        const ok = items.some((x) => x.day || x.night);
        return Response.json({ status: ok ? "ok" : "empty", items, at: Date.now() }, { headers: { "cache-control": "public, max-age=" + (ok ? 10 : 5) } });
      } catch (err) {
        return Response.json({ status: "error", error: String(err), items: [] }, { status: 502, headers: { "cache-control": "no-store" } });
      }
    }
    if (url.pathname === "/api/txf-live") {
      // 2026-10-29 使用者：首頁加「台指期近月」的價位、漲跌點數、漲跌幅。期交所 MIS 近月合約（TXF 後面接月份代碼的第一檔）。
      // 2026-10-30 使用者：日盤時間顯示日盤、夜盤時間（15:00～隔天 08:45）切成夜盤價（標籤跟著換）；夜盤收盤後（05:00～08:45）停在夜盤最後一筆，
      // 週末也停在週五夜盤收盤；期交所日盤報價在 05:00 會清空，兩個盤都沒有價才退回官方每日行情最後一個交易日的日盤收盤。
      try {
        const num = (v) => { const n = Number(String(v == null ? "" : v).replace(/,/g, "")); return Number.isFinite(n) && String(v).trim() !== "" ? n : null; };
        const quotes = async (marketType) => {
          // 2026-11-30 使用者：手機／iPad 台指期價位更新太慢——每次都先直打期交所（被擋）等滿 3.5 秒才退 Yahoo，一次要 4 秒；改成先走後端代打（約 0.3 秒、期交所官方價），快取 3 秒
          const j = await txfMis("getQuoteList", { MarketType: marketType, SymbolType: "F", KindID: "1", CID: "TXF", ExpireMonth: "", RowSize: "全部", PageNo: "", SortColumn: "", AscDesc: "A" }, 3000, { backendFirst: true });
          return (j && j.RtData && j.RtData.QuoteList) || [];
        };
        const tp = new Date(Date.now() + 8 * 3600000);
        const hm = tp.getUTCHours() * 100 + tp.getUTCMinutes();
        // 2026-12-12 使用者：週六早上首頁還是星期五日盤 36,554（−2414），沒接上星期五夜盤（37,301，+779）。原本只看時鐘（15:00～隔天 08:45 才看夜盤），
        //   週六 08:45 以後、週日、週一開盤前都被當成日盤時間 → 平日 08:45～15:00 以外都問夜盤，兩盤都有就看「最後成交時間」比較新的那一盤
        const tdNow = twIsTradingDay(twYmd());
        const wantNight = !(tdNow && hm >= 845 && hm < 1500);
        // 2026-11-10 期交所直打一直回 520、後端又掛掉時，這一段加起來要 8 秒以上，超過首頁 live-bundle 每份 7 秒的上限，台指期近月就一直「暫時抓不到」：
        // 期交所這段整體最多等 3.5 秒，超過就當失敗、直接走下面的 Yahoo 備援（約 2～3 秒）
        const pickQ = async () => {
          const dayQ0 = (await quotes("0")).find((x) => /^TXF[A-L][0-9]-F$/.test(String(x.SymbolID || "")) && num(x.CLastPrice) !== null) || null;
          const nightQ0 = (wantNight || !dayQ0) ? ((await quotes("1")).find((x) => /^TXF[A-L][0-9]-M$/.test(String(x.SymbolID || "")) && num(x.CLastPrice) !== null) || null) : null;
          return { dayQ: dayQ0, nightQ: nightQ0 };
        };
        const picked = await Promise.race([pickQ(), new Promise((resolve, reject) => setTimeout(() => reject(new Error("期交所報價太慢（超過 3.5 秒）")), 3500))]);
        const dayQ = picked.dayQ, nightQ = picked.nightQ;
        // 最後成交的真正時間：日盤＝CDate＋CTime；夜盤的 CDate 是開盤那天，過了午夜（00:00～05:00）的成交是隔天
        const qAt = (x, isNight) => {
          if (!x) return -1;
          const cd = String(x.CDate || ""), ct = String(x.CTime || "").padStart(6, "0");
          const base = Date.UTC(Number(cd.slice(0, 4)), Number(cd.slice(4, 6)) - 1, Number(cd.slice(6, 8)), Number(ct.slice(0, 2)), Number(ct.slice(2, 4)), Number(ct.slice(4, 6)));
          if (!Number.isFinite(base)) return -1;
          return base + (isNight && ct < "060000" ? 86400000 : 0);
        };
        const q = dayQ && nightQ ? (qAt(nightQ, true) > qAt(dayQ, false) ? nightQ : dayQ) : (dayQ || nightQ);
        // 2026-11-30 18:00 起期交所把後端也擋了（520），Worker 拿到的是卡在 17:57 的舊報價、還標「即時」。台指期交易中幾乎每秒都有成交：
        // 開盤中（日盤 08:46～13:45、夜盤 15:01～05:00）最新成交時間比現在慢 3 分鐘以上＝舊資料，當作失敗、改用 Yahoo
        if (q && q.CTime) {
          const ct = String(q.CTime), ctMin = Number(ct.slice(0, 2)) * 60 + Number(ct.slice(2, 4)), nowMin = Math.floor(hm / 100) * 60 + (hm % 100);
          // 2026-12-12：開盤中要看星期（週六 08:46 以後、週日不算開盤中，週五夜盤最後一筆是正常的收盤，不要誤判成舊資料去改用 Yahoo）
          const inDay = tdNow && hm >= 846 && hm < 1345, inNight = (tdNow && hm >= 1501) || (hm < 500 && twIsTradingDay(twYmd(Date.now() - 86400000)));
          const lag = (nowMin - ctMin + 1440) % 1440;
          if ((inDay || inNight) && lag > 3 && lag < 720) throw new Error("期交所報價停在 " + ct + "（舊資料）");
        }
        if (!q) {
          const last = await txfLastDayClose();
          const chg = last.change !== null ? last.change : (last.settle !== null ? Math.round((last.close - last.settle) * 100) / 100 : 0);
          const pc = last.pct !== null ? last.pct : (last.close - chg ? Math.round(chg / (last.close - chg) * 10000) / 100 : 0);
          return Response.json({ status: "ok", session: "day", symbol: null, name: "臺指期", month: Number(last.month.slice(4)), price: last.close, ref: Math.round((last.close - chg) * 100) / 100, change: chg, pct: pc,
            open: last.open, high: last.high, low: last.low, volume: last.volume, date: last.day, time: "13:45", closed: true },
            { headers: { "cache-control": "public, max-age=30" } });
        }
        const night = String(q.SymbolID).endsWith("-M");
        const MONTHS = "ABCDEFGHIJKL";
        const price = num(q.CLastPrice), ref = num(q.CRefPrice);
        const change = num(q.CDiff) !== null ? num(q.CDiff) : (ref !== null ? Math.round((price - ref) * 100) / 100 : null);
        const pct = num(q.CDiffRate) !== null ? num(q.CDiffRate) : (ref ? Math.round(change / ref * 10000) / 100 : null);
        let d = String(q.CDate || "");
        const t = String(q.CTime || "");
        let date = d.slice(0, 4) + "-" + d.slice(4, 6) + "-" + d.slice(6, 8);
        // 夜盤的 CDate 是那個交易日（15:00 開盤那天），過了午夜的成交（00:00～05:00）日曆日期要加一天
        if (night && t && t < "060000") date = new Date(Date.parse(date + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
        return Response.json({ status: "ok", session: night ? "night" : "day", symbol: q.SymbolID, name: q.DispCName, month: MONTHS.indexOf(q.SymbolID.charAt(3)) + 1, price, ref, change, pct,
          open: num(q.COpenPrice), high: num(q.CHighPrice), low: num(q.CLowPrice), volume: num(q.CTotalVolume), date, time: t.slice(0, 2) + ":" + t.slice(2, 4) + (t.length >= 6 ? ":" + t.slice(4, 6) : "") },
          { headers: { "cache-control": "public, max-age=3" } });
      } catch (err) {
        // 期交所直打（520）、後端代打都失敗：退台灣版 Yahoo 的台指期近月（即時價、昨結算、成交量）
        try {
          const y = await txfYahooTw();
          const ty = new Date((y.sec + 8 * 3600) * 1000);
          const change = Math.round((y.price - y.ref) * 100) / 100;
          // 2026-12-12：盤別看 Yahoo 最後成交的時間（日盤 08:45～13:45），不看現在幾點（週末、假日停在夜盤收盤）
          const tyHm = ty.getUTCHours() * 100 + ty.getUTCMinutes();
          return Response.json({ status: "ok", session: (tyHm >= 845 && tyHm <= 1345) ? "day" : "night", symbol: null, name: "台指期近月", month: y.month, price: y.price, ref: y.ref, change, pct: Math.round(change / y.ref * 10000) / 100,
            open: null, high: null, low: null, volume: y.volume, date: ty.toISOString().slice(0, 10), time: ty.toISOString().slice(11, 16), source: "yahoo tw WTX&" },
            { headers: { "cache-control": "public, max-age=3" } });
        } catch (err2) { /* 兩邊都失敗，下面回錯誤 */ }
        return Response.json({ status: "error", error: String(err) }, { status: 502, headers: { "cache-control": "no-store" } });
      }
    }
    if (url.pathname === "/api/taiex-live") {
      // 2026-10-29 使用者：首頁加權指數那格要顯示今天（後端加權日資料晚上才更新）。用 Yahoo ^TWII：盤中即時、收盤後就是收盤價，快取 15 秒
      try {
        // 2026-10-30 使用者：加權指數沒有跟著盤走。國際版 Yahoo 的 ^TWII 慢約 20 分鐘，先抓台灣版 Yahoo（1 分K、跟盤，meta 的價格、時間就是最新一分鐘），抓不到才退回國際版
        try {
          const twres = await fetch("https://tw.stock.yahoo.com/_td-stock/api/resource/FinanceChartService.ApacLibraCharts;symbols=%5B%22%5ETWII%22%5D;type=tick", {
            headers: { "user-agent": "Mozilla/5.0", accept: "application/json" },
            cf: { cacheTtlByStatus: { "200-299": 8, "300-599": 0 }, cacheEverything: true }
          });
          if (twres.ok) {
            const twbody = await twres.json();
            const tm = twbody && twbody[0] && twbody[0].chart && twbody[0].chart.meta;
            const tprice = tm ? Number(tm.regularMarketPrice) : NaN, tprev = tm ? Number(tm.previousClose) : NaN, tsec = tm ? Number(tm.regularMarketTime) : NaN;
            if (Number.isFinite(tprice) && Number.isFinite(tprev) && tprev > 0 && Number.isFinite(tsec)) {
              const tchange = Math.round((tprice - tprev) * 100) / 100;
              return Response.json({ status: "ok", date: new Date((tsec + 8 * 3600) * 1000).toISOString().slice(0, 10), price: tprice, prevClose: tprev, change: tchange, pct: Math.round(tchange / tprev * 10000) / 100, time: new Date(tsec * 1000).toISOString(), source: "yahoo tw ^TWII" },
                { headers: { "cache-control": "public, max-age=8" } });
            }
          }
        } catch (twErr) { /* 台灣版抓不到就用下面國際版 */ }
        const yres = await fetch("https://query1.finance.yahoo.com/v8/finance/chart/%5ETWII?interval=1d&range=5d", {
          headers: { "user-agent": "Mozilla/5.0", accept: "application/json" },
          cf: { cacheTtlByStatus: { "200-299": 15, "300-599": 0 }, cacheEverything: true }
        });
        if (!yres.ok) throw new Error("Yahoo HTTP " + yres.status);
        const ybody = await yres.json();
        const r0 = ybody && ybody.chart && ybody.chart.result && ybody.chart.result[0];
        if (!r0 || !r0.meta) throw new Error("Yahoo 沒有 ^TWII 資料");
        const meta = r0.meta;
        const stamps = r0.timestamp || [];
        const closes = (r0.indicators && r0.indicators.quote && r0.indicators.quote[0] && r0.indicators.quote[0].close) || [];
        const day = (t) => new Date((t + 8 * 3600) * 1000).toISOString().slice(0, 10);
        const bars = [];
        for (let i = 0; i < stamps.length; i++) if (Number.isFinite(closes[i])) bars.push({ date: day(stamps[i]), close: closes[i] });
        const price = Number(meta.regularMarketPrice);
        const date = day(Number(meta.regularMarketTime));
        // 昨收：最後一根日K就是今天的話取它前一根，不是（還沒有今天的）就取最後一根
        let prevClose = null;
        if (bars.length) prevClose = bars[bars.length - 1].date === date ? (bars.length > 1 ? bars[bars.length - 2].close : null) : bars[bars.length - 1].close;
        if (!Number.isFinite(prevClose) && Number.isFinite(meta.fulldayChange)) prevClose = price - meta.fulldayChange;
        if (!Number.isFinite(price) || !Number.isFinite(prevClose)) throw new Error("Yahoo ^TWII 資料不完整");
        prevClose = Math.round(prevClose * 100) / 100;
        const change = Math.round((price - prevClose) * 100) / 100;
        return Response.json({ status: "ok", date, price, prevClose, change, pct: Math.round(change / prevClose * 10000) / 100, time: new Date(Number(meta.regularMarketTime) * 1000).toISOString(), source: "yahoo ^TWII" },
          { headers: { "cache-control": "public, max-age=15" } });
      } catch (err) {
        return Response.json({ status: "error", error: String(err) }, { status: 502, headers: { "cache-control": "no-store" } });
      }
    }
    if (url.pathname === "/api/otc-strength") {
      try {
        return await proxyHanstockBars("/api/hub/index/otc/strength", 0);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), ready: false }, { status: 502 });
      }
    }
    if (url.pathname === "/api/after-hours-fixed-price") {
      try {
        return await proxyHanstockBars("/api/hub/after-hours-fixed-price" + url.search);
      } catch (err) {
        return Response.json({ status: "error", error: String(err), entries: [] }, { status: 502 });
      }
    }
    if (url.pathname === "/api/usage") {
      if (!env || !env.USAGE_KV) return Response.json({ status: "missing", message: "沒有綁定 USAGE_KV" });
      const day = url.searchParams.get("date");
      if (day && !/^\\d{4}-\\d{2}-\\d{2}$/.test(day)) return Response.json({ status: "error", error: "date 要 YYYY-MM-DD" }, { status: 422 });
      try {
        return new Response(JSON.stringify(await usageToday(env, day)), { headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store" } });
      } catch (err) {
        return Response.json({ status: "error", error: String(err) }, { status: 502 });
      }
    }
    if (url.pathname === "/api/version") {
      return new Response(JSON.stringify({ build: BUILD_STAMP }), {
        headers: { "content-type": "application/json; charset=UTF-8", "cache-control": "no-store, must-revalidate" }
      });
    }
    if (url.pathname === "/api/groups") {
      // 2026-11-10 使用者：半夜打開首頁一直「資料讀取中」——收盤後證交所即時報價介面常整段很慢（第一輪每段等 8 秒＋重抓，整份要 15 秒），
      // 而且這時候報價早就不會動。平日 08:25～13:50 以外（收盤後、夜裡、週末）把算好的整份放進 Cloudflare 邊緣快取 10 分鐘，同一個機房的下一個人直接拿，不用再等一輪。
      const offHoursG = groupsOffHoursNow();
      const edgeKeyG = new Request(url.origin + "/__edge/groups-offhours");
      if (offHoursG && typeof caches !== "undefined" && caches.default) {
        try {
          const hitG = await caches.default.match(edgeKeyG);
          if (hitG && Date.now() - Number(hitG.headers.get("x-built-at") || 0) < 600000) {
            return new Response(await hitG.text(), { headers: { "content-type": "application/json", "x-groups-memo": "edge" } });
          }
        } catch (e) { /* 邊緣快取讀不到就照常算 */ }
      }
      const putEdgeG = (body, builtAt) => {
        if (!offHoursG || typeof caches === "undefined" || !caches.default || !ctx || !ctx.waitUntil) return;
        ctx.waitUntil(caches.default.put(edgeKeyG, new Response(body, { headers: { "content-type": "application/json", "x-built-at": String(builtAt || Date.now()), "cache-control": "public, max-age=600" } })).catch(() => {}));
      };
      // 收盤後邊緣快取沒中：先拿 KV 那份（全球共用、排程每 15 分鐘更新），不用等證交所
      if (offHoursG && !(groupsMemo && Date.now() - groupsMemo.at < GROUPS_STALE_MS)) {
        try {
          const kvG = await groupsKvGet(env);
          if (kvG) {
            putEdgeG(kvG.body, kvG.at);
            return new Response(kvG.body, { headers: { "content-type": "application/json", "x-groups-memo": "kv", "x-groups-age": String(Math.round((Date.now() - kvG.at) / 1000)) } });
          }
        } catch (e) { /* KV 讀不到就照常算 */ }
      }
      const age = groupsMemo ? Date.now() - groupsMemo.at : Infinity;
      const memoResp = (state) => new Response(groupsMemo.body, { headers: { "content-type": "application/json", "x-groups-memo": state, "x-groups-age": String(Math.round(age / 1000)) } });
      if (age < GROUPS_MEMO_MS) return memoResp("hit");
      if (age < GROUPS_STALE_MS) {
        ctx.waitUntil(refreshGroups().catch(() => {}));   // 背景抓新的；失敗就下次再抓，舊的照給
        return memoResp("stale");
      }
      try {
        const body = await refreshGroups();
        putEdgeG(body);
        if (offHoursG && ctx && ctx.waitUntil) ctx.waitUntil(groupsKvPut(env, body).catch(() => {}));   // KV 那份過期了（少見）才會走到這裡，順便補一份
        return new Response(body, { headers: { "content-type": "application/json", "x-groups-memo": "miss" } });
      } catch (err) {
        return Response.json({ error: String(err) }, { status: 502 });
      }
    }
    // 2026-12-11 例行檢查：上面沒有一條路接的 /api/…（打錯的路徑、代號不收的 /api/bars/IDX_TMF 之類）回 404 JSON，
    // 不要回整頁網頁（4 MB、而且 200，前端會一直重抓）；瀏覽器、Cloudflare 留 5 分鐘
    if (url.pathname.indexOf("/api/") === 0) {
      return Response.json({ status: "error", error: "not found" }, { status: 404, headers: { "cache-control": "public, max-age=300" } });
    }
    return new Response(appShellBytes(), {
      headers: { "content-type": "text/html; charset=UTF-8", "cache-control": "no-store, must-revalidate" }
    });
  },
  async scheduled(event, env, ctx) {
    try { recPingAt = 0; recorderPing(env, ctx); } catch (err) { /* 叫醒記錄器失敗不影響下面的檢查 */ }
    if (groupsOffHoursNow()) {
      try { await groupsKvPut(env, await refreshGroups()); } catch (err) { /* 收盤後首頁快照抓不到就等下一輪，首頁照舊自己算 */ }
    }
    try {
      const result = await checkUsageAnomaly(env);
      if (result && result.anomalous) {
        await notifyDiscordUsageAnomaly(env, result);
      }
    } catch (err) {
      // 排程檢查本身失敗時不重試；靠Cloudflare自己的Cron執行記錄追蹤即可。
    }
    try {
      const daily = await checkDailyUsage(env);   // 2026-11-10 全天累計超過 8 萬次發一次警報（兩個檢查各自 try，互不影響）
      if (daily && daily.anomalous) await notifyDiscordDailyUsage(env, daily);
    } catch (err) {
      // 同上：失敗就等下一輪。
    }
  }
};
export default WORKER_ENTRY;
`;

const finalSource = serverPrelude + serverTail;
const outPath = path.join(__dirname, '..', 'src', 'index.js');
fs.writeFileSync(outPath, finalSource, 'utf8');
console.log('Wrote', outPath, 'length', finalSource.length);
console.log('Contains stray backtick issues?', (finalSource.match(/`/g) || []).length, 'backticks total');
