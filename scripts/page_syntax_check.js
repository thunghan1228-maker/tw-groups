// 部署前的網頁語法檢查（2026-12-04 加，「每日名單」獨立複查之後）。
// 為什麼要有：網頁的程式是包在 Worker（src/index.js）的字串裡送出去的，`node --check src/index.js` 只看得到 Worker 那一層。
// 網頁那一段只要有語法錯（最常見：同名的 const／let 宣告了兩次），那一整段 <script> 在瀏覽器就完全不會跑 →
// 整頁空白、報價也出不來，而且要等到有人打開網頁才知道。這裡把首頁每一段 <script> 拿出來解析一次（不執行），有錯就擋下部署。
// 不用瀏覽器、不用裝任何東西，所以放進 .github/workflows/deploy.yml 每次部署都跑。
// 跑法：node scripts/page_syntax_check.js            （檢查 src/index.js 送出去的首頁）
//       node scripts/page_syntax_check.js 某個.html   （檢查指定的 HTML 檔；scripts/pick_lists_check.js 用這個確認「有錯真的會擋」）
// 只檢查語法：按了沒反應、畫面跑版這種要靠 scripts/pick_lists_check.js（Playwright 實際點一輪）。
// 檢查不到的：分開兩段 <script> 之間的同名宣告（各自解析都合法，瀏覽器才會擋）；type="module" 的程式（目前網頁沒有）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// 只解析一般的程式段落：有 src（外部檔）的、type 不是 JavaScript 的（JSON 資料、樣板、module）都跳過
const JS_TYPES = new Set(['', 'text/javascript', 'application/javascript']);
function inlineScripts(html){
  const out = [];
  for (const m of String(html).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
    const attrs = m[1] || '';
    if (/\bsrc\s*=/i.test(attrs)) continue;
    const type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs) || ['', ''])[1].toLowerCase();
    if (!JS_TYPES.has(type) || !m[2].trim()) continue;
    out.push(m[2]);
  }
  return out;
}
function inlineScriptErrors(html){   // → { count: 檢查了幾段, errors: ['第 N 段：錯誤訊息', …] }
  const scripts = inlineScripts(html), errors = [];
  scripts.forEach((code, i) => {
    try { new vm.Script(code, { filename: 'inline-script-' + (i + 1) }); }
    catch (err){ errors.push('第 ' + (i + 1) + ' 段：' + String((err && err.message) || err)); }
  });
  return { count: scripts.length, errors };
}
// 2026-12-26：Worker 送出去的網頁，最後那一大段程式改成外部檔 /app.<版本>.js（瀏覽器可以記著）。
// renderShell＝Worker 真的送出去的那兩份（網頁＋程式檔）；renderHome＝把程式放回網頁裡的「一整頁」，跟拆開以前一個字都不差
// （檢查腳本都是把這一整頁塞給瀏覽器，所以不用跟著改）。不連外：Worker 如果想抓東西，一律回空的。
async function renderShell(){
  const mod = await import(path.join(__dirname, '..', 'src', 'index.js'));
  const realFetch = globalThis.fetch, ctx = { waitUntil(){}, passThroughOnException(){} };
  globalThis.fetch = async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  try {
    const shell = await (await mod.default.fetch(new Request('http://localhost/'), {}, ctx)).text();
    const m = /<script src="(\/app\.[0-9]+\.js)" onerror="__appRetry\(\)"><\/script>/.exec(shell);
    if (!m) return { shell, appPath: null, appJs: null, tag: null };
    const appJs = await (await mod.default.fetch(new Request('http://localhost' + m[1]), {}, ctx)).text();
    return { shell, appPath: m[1], appJs, tag: m[0] };
  } finally { globalThis.fetch = realFetch; }
}
async function renderHome(){
  const { shell, appPath, appJs, tag } = await renderShell();
  if (!appPath) return shell;
  const at = shell.indexOf(tag), retryAt = shell.lastIndexOf('<script>', at);   // 外部檔那個標籤前面緊接著一小段「沒載到就重試」的程式，一起換掉
  const whole = shell.slice(0, retryAt) + '<script>' + appJs + '</script>' + shell.slice(at + tag.length);
  return whole.split('\n<link rel="preload" as="script" href="' + appPath + '">').join('');
}
async function main(file){
  const html = file ? fs.readFileSync(file, 'utf8') : await renderHome();
  const found = inlineScriptErrors(html);
  // 沒指定檔案＝檢查 Worker 送出去的首頁：一定要檢查到那一大段程式（外部檔沒放回來的話，只剩開頭那 1 KB，等於沒檢查）
  if (!file && !inlineScripts(html).some((code) => code.length > 1e6)){ console.error('網頁語法檢查沒過：找不到網頁那一大段程式（/app.<版本>.js 沒有放回來檢查）。'); return 1; }
  if (!found.count){ console.error('網頁語法檢查沒過：整頁找不到任何一段程式（打包出來的網頁不對）。'); return 1; }
  if (found.errors.length){
    console.error('網頁語法檢查沒過：網頁裡的程式有語法錯，部署出去整頁會空白。\n  - ' + found.errors.join('\n  - '));
    return 1;
  }
  console.log('網頁語法檢查通過：' + found.count + ' 段程式都能解析。');
  return 0;
}
if (require.main === module){
  main(process.argv[2]).then((code) => process.exit(code), (err) => { console.error('網頁語法檢查跑不起來：' + String((err && err.stack) || err)); process.exit(1); });
}
module.exports = { inlineScripts, inlineScriptErrors, renderHome, renderShell };
