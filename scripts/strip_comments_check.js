// 送出去的網頁不帶註解（build/strip_comments.js，2026-12-26）的檢查。不連線上。
// 甲＝容易弄錯的寫法（字串、正規表達式裡的 //，黏在一起的字…）；乙＝真的這一版：程式逐字比、樣式和畫面用瀏覽器各解析一次再比。
// 跑法：node scripts/strip_comments_check.js（要先 node build/assemble.js）
require('./lib/net_guard');
const fs = require('fs'), path = require('path');
const { stripJs, stripCss, stripHtml, stripPage } = require('../build/strip_comments.js');
const ROOT = path.join(__dirname, '..');
let bad = 0;
function check(name, ok, detail){
  if (!ok) bad++;
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok || detail === undefined ? '' : '\n        → ' + JSON.stringify(detail).slice(0, 700)));
}
const throws = (fn) => { try { fn(); return ''; } catch (e){ return String(e.message); } };

async function main(){
  const js = [
    ['字串裡的 // 和 /* */ 不動', "const u = 'https://a.b/c'; // 說明", "const u = 'https://a.b/c';"],
    ['雙引號、跳脫的引號', 'const u = "a\\"//b"; /* x */ f();', 'const u = "a\\"//b";  f();'],
    ['正規表達式裡的 //', "const r = /[/]/.test(s) || /https?:\\/\\//.test(s); // 說明", "const r = /[/]/.test(s) || /https?:\\/\\//.test(s);"],
    ['if (…) 後面直接接正規表達式', "if (a) /'\\/\\//.test(b); // 說明", "if (a) /'\\/\\//.test(b);"],
    ['除號不是正規表達式', 'const q = (a + b) / c / d; // 說明', 'const q = (a + b) / c / d;'],
    ['夾在中間的 /* */ 換成一個空白，前後不黏在一起', 'return/* x */a', 'return a', true],
    ['跨行的 /* */ 留下換行（return 後面有沒有換行，意思不一樣）', 'function f(){ return /* 一\n二 */ 1; }', 'function f(){ return\n 1; }'],
    ['整行註解變空行（行數不變，報錯的行號才對得回去）', 'a();\n  // 說明\nb();', 'a();\n\nb();'],
    ['下一行用括號開頭', 'a = b // 說明\n(c)', 'a = b\n(c)'],
  ];
  js.forEach(([n, src, want, inFn]) => {
    const got = inFn ? stripJs('function f(){ ' + src + '; }') : stripJs(src), w = inFn ? 'function f(){ ' + want + '; }' : want;
    check('甲 程式：' + n, got === w, { got, want: w });
  });
  check('甲 程式有語法錯：停下來，不打包', throws(() => stripJs('const a = ;')) !== '');
  check('甲 樣式：引號裡的 /* */ 不動', stripCss('.a::before{content:"/* x */";} /* 說明 */\n.b{color:red;/* 說明 */}') === '.a::before{content:"/* x */";}\n.b{color:red;}', stripCss('.a::before{content:"/* x */";} /* 說明 */\n.b{color:red;/* 說明 */}'));
  check('甲 樣式：註解黏在字中間就停下來', /黏在字中間/.test(throws(() => stripCss('.a/* x */.b{color:red}'))));
  check('甲 畫面：<!-- --> 拿掉、其他不動', stripHtml('<div>\n  <!-- 說明\n  兩行 -->\n  <b>1</b></div>') === '<div>\n  <b>1</b></div>', stripHtml('<div>\n  <!-- 說明\n  兩行 -->\n  <b>1</b></div>'));
  const pg = '<style>.a{}/* s */</style><p><!-- h -->1</p><script>const G = @@X@@; // 說明\nf(G);</script>';
  check('甲 一整頁：挖空的族群表照舊', stripPage(pg, '@@X@@') === '<style>.a{}</style><p>1</p><script>const G = @@X@@;\nf(G);</script>', stripPage(pg, '@@X@@'));

  // ───────── 乙、真的這一版 ─────────
  const code = fs.readFileSync(path.join(ROOT, 'src', 'index.js'), 'utf8');
  const { HTML_PAGE, GROUPS, BUILD_STAMP } = new Function(code.slice(0, code.indexOf('const CHUNK_SIZE')) + '\nreturn { HTML_PAGE, GROUPS, BUILD_STAMP };')();
  let raw = fs.readFileSync(path.join(ROOT, 'build', 'client_body.html'), 'utf8');
  raw = raw.split('__BUILD_STAMP__').join(BUILD_STAMP).split('__TW_HOLIDAYS__').join(JSON.stringify(require('../build/tw_holidays.js'))).split('${JSON.stringify(GROUPS)}').join(JSON.stringify(GROUPS));
  const cut = (page) => { const s0 = page.indexOf('<style>') + 7, s1 = page.indexOf('</style>', s0), j0 = page.indexOf('<script>', s1), j1 = page.lastIndexOf('</script>'); return { css: page.slice(s0, s1), body: page.slice(s1 + 8, j0), js: page.slice(j0 + 8, j1) }; };
  const a = cut(raw), b = cut(HTML_PAGE);
  check('乙1 程式：原始檔拿掉註解＝送出去的那一份，行數一樣', stripJs(a.js) === b.js && a.js.split('\n').length === b.js.split('\n').length, { want: a.js.split('\n').length, got: b.js.split('\n').length });
  const acorn = require('../build/vendor/acorn/acorn.js');
  let left = 0; acorn.parse(b.js, { ecmaVersion: 2022, onComment: () => left++ });
  check('乙2 送出去的程式、樣式、畫面都沒有註解了', left === 0 && !/<!--/.test(b.body) && !/\/\*/.test(b.css.replace(/"[^"]*"/g, '')), { left });
  const kb = (s) => Math.round(Buffer.byteLength(s) / 1024);
  check('乙3 變小了：程式少一成五以上、樣式少一成以上', kb(b.js) < kb(a.js) * 0.85 && kb(b.css) < kb(a.css) * 0.9, { js: [kb(a.js), kb(b.js)], css: [kb(a.css), kb(b.css)] });
  console.log('      程式 ' + kb(a.js) + ' → ' + kb(b.js) + ' KB、樣式 ' + kb(a.css) + ' → ' + kb(b.css) + ' KB、畫面 ' + kb(a.body) + ' → ' + kb(b.body) + ' KB（壓縮前）');

  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ javaScriptEnabled: true }), pageOf = async (x) => {
      const p = await ctx.newPage();
      await p.route('**/*', (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '' }));   // 圖、外部檔一律空的
      await p.setContent('<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="UTF-8"><style>' + x.css + '</style></head><body>' + x.body.replace(/ on[a-z]+="[^"]*"/g, (m) => m.replace(' on', ' data-on')) + '</body></html>', { waitUntil: 'domcontentloaded' });
      return p.evaluate(() => {
        const rules = []; (function walk(rs){ for (const r of rs) rules.push(r.cssText); })(document.styleSheets[0].cssRules);
        const dom = []; (function walk(n){
          for (const c of n.childNodes){
            if (c.nodeType === 1){ dom.push('<' + c.tagName + ' ' + [...c.attributes].map((t) => t.name + '=' + t.value).join(' ')); walk(c); dom.push('>'); }
            else if (c.nodeType === 3 && c.data.trim()) dom.push((/^\s/.test(c.data) ? ' ' : '') + c.data.trim().replace(/\s+/g, ' ') + (/\s$/.test(c.data) ? ' ' : ''));
          }
        })(document.body);
        return { rules, dom, raw: document.querySelectorAll('body pre, body textarea').length };
      });
    };
    const A = await pageOf(a), B = await pageOf(b);
    const diff = (x, y) => { let i = 0; while (i < x.length && x[i] === y[i]) i++; return x.length === y.length && i === x.length ? null : { at: i, n: [x.length, y.length], a: (x[i] || '').slice(0, 200), b: (y[i] || '').slice(0, 200) }; };
    check('乙4 樣式：瀏覽器解析出來的每一條規則都一樣（' + A.rules.length + ' 條）', A.rules.length > 3000 && !diff(A.rules, B.rules), diff(A.rules, B.rules));
    check('乙5 畫面：每一個元素、屬性、文字都一樣（' + A.dom.length + ' 個）', A.dom.length > 1000 && !diff(A.dom, B.dom) && A.raw === B.raw, { d: diff(A.dom, B.dom), raw: [A.raw, B.raw] });
  } finally { await browser.close(); }
  console.log(bad ? '\n有 ' + bad + ' 項沒過' : '\n全部通過（ALL PASS）');
  process.exit(bad ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
