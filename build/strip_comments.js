// 送出去的網頁不帶註解（2026-12-26 再優化）：build/client_body.html 裡的說明照舊寫、照舊留著，打包（build/assemble.js）時才拿掉。
// 為什麼：程式檔 4.5 MB 裡有 0.8 MB 是註解，每次改版、每台電腦手機第一次開都要多抓；樣式的註解更是每開一次網頁就多抓一次。
// 做法：
//  (1) 程式：用正規的 JavaScript 解析器（build/vendor/acorn，MIT 授權，只有打包時用、不會送到網頁）找出每一段註解，不是用猜的，
//      所以字串、正規表達式裡的 // 不會被誤刪。換行都留著 → 行數跟原本一樣，瀏覽器報錯的行號照舊對得回 client_body.html。
//      拿掉以後再解析一次，跟原本逐個字比對（種類、內容、第幾行）；有任何一個不一樣就停下來、不打包。
//  (2) 樣式：/* … */（引號裡面的不動）。
//  (3) 畫面：<!-- … -->。
'use strict';
const acorn = require('./vendor/acorn/acorn.js');

const OPT = { ecmaVersion: 2022, sourceType: 'script' };
function jsTokens(code){
  const out = [];
  acorn.parse(code, Object.assign({}, OPT, { locations: true, onToken: (t) => out.push(t.type.label + '\u0001' + code.slice(t.start, t.end) + '\u0001' + t.loc.start.line) }));
  return out;
}
function stripJs(code){
  const cs = [];
  acorn.parse(code, Object.assign({}, OPT, { onComment: (block, text, start, end) => cs.push({ block, start, end }) }));
  let out = '', p = 0;
  for (const c of cs){
    let a = c.start;
    while (a > p && (code[a - 1] === ' ' || code[a - 1] === '\t')) a--;   // 註解前面那幾個空白一起拿掉
    out += code.slice(p, a);
    // 一行裡面的 /* */ 換成一個空白（免得前後兩個字黏在一起）；跨行的留下原本的換行數；// 的換行本來就不算在註解裡
    if (c.block) out += code.slice(c.start, c.end).replace(/[^\n]+/g, '') || ' ';
    p = c.end;
  }
  out += code.slice(p);
  const a = jsTokens(code), b = jsTokens(out);
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length || i < a.length) throw new Error('拿掉註解以後程式變了（第 ' + (i + 1) + ' 個字）：' + String(a[i]).split('\u0001').join(' ') + ' → ' + String(b[i]).split('\u0001').join(' '));
  return out;
}
function stripCss(css){
  let out = '', p = 0;
  for (const m of css.matchAll(/"(?:[^"\\\n]|\\[\s\S])*"|'(?:[^'\\\n]|\\[\s\S])*'|\/\*[\s\S]*?\*\//g)){
    if (m[0][0] !== '/') continue;
    const before = css[m.index - 1], after = css[m.index + m[0].length], edge = (ch) => ch === undefined || /[\s{};:,>]/.test(ch);
    // 註解黏在字中間：拿掉會不會變意思說不準 → 叫人把它移到旁邊去
    if (!edge(before) && !edge(after)) throw new Error('樣式的註解黏在字中間，請移開：' + css.slice(Math.max(0, m.index - 30), m.index + 40).split('\n').join(' '));
    out += css.slice(p, m.index); p = m.index + m[0].length;
  }
  return (out + css.slice(p)).replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n');
}
function stripHtml(html){ return html.replace(/<!--[\s\S]*?-->/g, '').replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n'); }

// 一整頁：第一個 <style>…</style>、後面的畫面、最後那一大段 <script>。前面那一小段（meta、平板比例）不動。
// jsHole：程式裡先挖空的那個記號（族群表，打包後面才填），解析時先換成一個合法的名字
function stripPage(page, jsHole){
  const s0 = page.indexOf('<style>') + 7, s1 = page.indexOf('</style>', s0), j0 = page.indexOf('<script>', s1), j1 = page.lastIndexOf('</script>');
  if (s0 < 7 || s1 < 0 || j0 < 0 || j1 <= j0) throw new Error('找不到樣式或那一大段程式，沒辦法拿掉註解');
  const HOLE = '__GROUPS_JSON_HOLE__', src = page.slice(j0 + 8, j1);
  if (src.includes(HOLE)) throw new Error(HOLE + ' 這個名字被用掉了');
  const js = stripJs(jsHole ? src.split(jsHole).join(HOLE) : src);
  return page.slice(0, s0) + stripCss(page.slice(s0, s1)) + stripHtml(page.slice(s1, j0)) + '<script>' + (jsHole ? js.split(HOLE).join(jsHole) : js) + page.slice(j1);
}
module.exports = { stripJs, stripCss, stripHtml, stripPage };
