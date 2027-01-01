"""盤中跳窗：會跳哪些、怎麼移動拉大小（2027-01-01 使用者：「隔日沖賣壓…單獨的跳出來」「所有的訊號都要能左右移動、視窗可以拉伸」）。

跳窗只有盤中才有，所以四個視窗都用示範資料（編造代號 92xx、名稱寫「示範」，字幕寫「示範畫面」），交給網頁自己的畫法畫；拖、拉是真的滑鼠（電腦）、真的手指（手機）。
手機那幾段：在同一頁上面放一個 390×664 的框開選股頁（寬度不到 768 就是手機的排法），所以一支影片裡電腦、手機都看得到。
"""
from __future__ import annotations

from videos_picknew import SHOT, click, js, start

VP = [1440, 810]

_POPS = r"""
(() => {
  if (window.top !== window) return;
  // 在電腦這一頁、手機那個框裡各跑一次：停掉網頁自己的檢查（錄影時才不會有真的訊號插進來），備好四種示範資料
  const PREP = `(() => {
    if (window.__popReady) return; window.__popReady = true;
    spxFeed = () => {}; estKick = () => {}; fppTick = () => {}; gppTick = () => {}; gppWhere = fppWhere = () => 'pick';
    const NM = { 9201: '示範一', 9202: '示範二', 9203: '示範三', 9204: '示範四', 9205: '示範五', 9206: '示範六', 9207: '示範七' }, d = twTodayStr();
    const now = { rows: new Map([['9201', 5.33], ['9202', 2.06], ['9203', 1.17], ['9204', -1.64], ['9205', 4.02]].map((x) => [x[0], { pct: x[1], name: NM[x[0]] }])) }, o = spxDraw;
    spxDraw = () => { const a = BND.now; BND.now = now; try { o(); } finally { BND.now = a; } };
    const P = window.__pops = {
      f: () => { const r = (code, k, t, px, x) => Object.assign({ key: code + k, code, name: NM[code], k, t, late: false, px, on: true, now: px, pct: null, vol: null, tr: null, v1: null, p1: null }, x);
        FPP.x = null; FPP.day = d; FPP.man = true; FPP.got = null; fppTake({ date: d, asOf: '10:41:40', rows: [r('9201', 'f', '10:41:30', 118, { now: 118.5, pct: 5.33, tr: 11.8, vol: 41000, v1: 15200 }), r('9202', 'u', '10:32:10', 64.2, { now: 64.5, pct: 2.06 }), r('9203', 'v', '10:05:10', 215, { now: 216.5, pct: 1.17 }),
          r('9204', 'h', '09:40:40', 48.5, { now: 48.1, pct: -1.64, tr: 10.4, vol: 26000, v1: 14100, p1: 9.6 }), r('9205', 'f', '09:22:15', 92, { now: 93.1, pct: 4.02, tr: 10.9, vol: 33800, v1: 12600 })] }); },
      x: () => { SPX.now = 38500; const r = (code, at, xs, xt, xn, xl, xp) => ({ code, at, xs, xt, xp, xn, xl, xa: Math.round(xl * xp / 10) }); SPX.rows = [r('9202', 38480, 1, '10:41:20', 14, 1060, 64.5), r('9201', 38431, -1, '10:40:31', 17, 468, 118.5), r('9203', 38366, -1, '10:39:26', 12, 350, 216.5)]; spxDraw(); },
      e: () => { const r = (code, pct, price, was, m, t) => ({ code, name: NM[code], price, pct, vol: 9000, m, t: 0, k: m, src: 'k', hasX: true, x: m * t, was: was && t === 1, wasX: was && t === 2, need: t === 1 ? null : -1, keep: t === 1 ? Math.round(price * (m > 0 ? 0.97 : 1.03) * 10) / 10 : null, needT: t === 2 ? null : -1, keepT: t === 2 ? Math.round(price * (m > 0 ? 0.96 : 1.04) * 10) / 10 : null });
        EST.show = { d, s: '12:30', at: '12:30:05', prev: '12:00', now: { b: [r('9201', 5.33, 118.5, false, 1, 1), r('9203', 1.17, 216.5, true, 1, 2), r('9205', 4.02, 93.1, true, 1, 1)], s: [r('9204', -1.64, 48.1, true, -1, 1)] }, add: { b: ['9201'], s: [] }, gone: { b: [], s: [] }, nm: {} }; EST.side = 'b'; estDraw(); },
      g: () => { GPP.x = null; GPP.got = null; GPP.data = null; GPP.day = d; GPP.man = true; gppTake(gppParse({ status: 'ok', date: d, from: '2026-12-31', asOf: '09:21:40', rules: { up: 2, fall: 1, dump: 50 }, fields: ['code', 'name', 'kind', 'time', 'late', 'price', 'on'],
          rows: [['9207', NM[9207], 'c', '09:21:35', 0, 71.2, 1], ['9206', NM[9206], 'a', '09:12:20', 0, 154.5, 1], ['9207', NM[9207], 'a', '09:08:05', 0, 73.1, 1], ['9204', NM[9204], 'b', '09:04:50', 0, 48.6, 1]],
          wfields: ['code', 'name', 'pct', 'net', 'vol0', 'lock', 'price', 'chg', 'open', 'ochg', 'oc', 'sold', 'bought'], watch: [['9207', NM[9207], 28.4, 3120, 11000, 1, 71.2, -0.84, 74.4, 3.62, -4.3, 1180, 210], ['9206', NM[9206], 21.6, 1460, 6760, 1, 154, 0.65, 157.5, 2.94, -2.22, 390, 120], ['9204', NM[9204], 16.3, 2210, 13560, 0, 48.1, -1.64, 48.9, 0, -1.64, 1240, 90], ['9205', NM[9205], 11.9, 980, 8240, 1, 93.1, 4.02, 90.4, 1.01, 2.99, 110, 260]] })); gppDraw(); },
      off: () => { SPX.rows = []; spxDraw(); FPP.man = false; FPP.data = null; fppDraw(); EST.show = null; estDraw(); GPP.man = GPP.open = false; GPP.data = null; gppDraw(); },
      only: (...k) => { P.off(); k.forEach((x) => P[x]()); },
    };
  })()`;
  // 錄影時提醒小視窗平常都藏起來：這一支要看的就是它們
  const show = (doc) => doc.querySelectorAll('style').forEach((s) => { if (/tutCap|#obsAlertBox/.test(s.textContent)) s.textContent = s.textContent.replaceAll('.pk-alert,', '.pk-alert:not(#spkFpop,#spkXpop,#spkEpop,#spkGpop),'); });
  window.__pwPrep = () => { show(document); (0, eval)(PREP); };
  const F = () => document.getElementById('ph');
  window.__ph = (sel) => { const w = F() && F().contentWindow; return w ? [...w.document.querySelectorAll(sel)].find((e) => e.getClientRects().length) || null : null; };
  window.__phEv = (code) => F().contentWindow.eval(code);
  // 手指從 sel 的某一點開始，照 (dx, dy) 一段一段滑。fx＝從左邊算幾成的地方按
  window.__phGo = (sel, moves, fx) => { const e = window.__ph(sel); if (!e) return null; const r = e.getBoundingClientRect(), f = F().getBoundingClientRect(), a = [[f.left + r.left + r.width * (fx || .5), f.top + r.top + r.height / 2]]; moves.forEach((m) => a.push([a[a.length - 1][0] + m[0], a[a.length - 1][1] + m[1]])); return a; };
  // 手指點一下（這一頁沒有開觸控，用看得到的圓點＋直接按）
  window.__phTap = async (sel) => { const e = window.__ph(sel); if (!e) return; const r = e.getBoundingClientRect(), f = F().getBoundingClientRect(), c = document.createElement('div'); c.id = 'tutTap'; document.body.appendChild(c); Object.assign(c.style, { left: f.left + r.left + r.width / 2 + 'px', top: f.top + r.top + r.height / 2 + 'px', transform: 'scale(1.4)' });
    await new Promise((k) => setTimeout(k, 600)); c.style.transform = 'scale(.8)'; await new Promise((k) => setTimeout(k, 200)); e.click(); await new Promise((k) => setTimeout(k, 350)); c.remove(); };
  window.__phOpen = async () => {
    const bg = document.createElement('div'); bg.id = 'tutPh'; bg.style.cssText = 'position:fixed;inset:0;z-index:2147480000;background:#1e1b2e';
    bg.innerHTML = '<iframe id="ph" title="手機畫面" src="/pick" style="position:absolute;left:525px;top:20px;width:390px;height:664px;border:0;border-radius:10px;background:#fff;box-shadow:0 0 0 9px #0b0a12,0 0 0 12px #6b7280"></iframe>';
    document.body.appendChild(bg);
    for (let i = 0; i < 160; i++){ let ok = false; try { ok = window.__phEv("typeof SPK !== 'undefined' && SPK.on && !!SPK.P && !!BMF.data && !!STK.a.chips && !!BND.now && SPK.rows.length > 3 && !SPK.P.conds.some((o) => !o.no && !o.m)"); } catch (_) {} if (ok) break; await new Promise((r) => setTimeout(r, 400)); }
    await new Promise((r) => setTimeout(r, 2500)); window.__phEv(PREP);
  };
  // 手機框裡的東西：在這一頁同一個位置放一塊看不見的，紅框框它
  window.__phBox = (sel) => { const e = window.__ph(sel); if (!e) return null; let d = document.getElementById('tutPhB'); if (!d){ d = document.createElement('div'); d.id = 'tutPhB'; document.body.appendChild(d); } const r = e.getBoundingClientRect(), f = F().getBoundingClientRect(); d.style.cssText = 'position:fixed;pointer-events:none;left:' + (f.left + r.left) + 'px;top:' + (f.top + r.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px'; return d; };
  // 視窗跟著滑鼠走的時候，紅框也跟著（不然框留在原地）。sel 給空的＝不跟了
  let tm = 0; window.__follow = (sel) => { clearInterval(tm); const b = document.getElementById('tutBox'); if (!sel || !b) return; b.style.transition = 'none'; const go = () => { const e = document.querySelector(sel) || window.__ph(sel), k = document.getElementById('tutBox'); if (!e || !k){ clearInterval(tm); return; } const r = e.getBoundingClientRect(), f = e.ownerDocument !== document ? F().getBoundingClientRect() : { left: 0, top: 0 };
    Object.assign(k.style, { left: f.left + r.left - 8 + 'px', top: f.top + r.top - 8 + 'px', width: r.width + 16 + 'px', height: r.height + 16 + 'px' }); }; go(); tm = setInterval(go, 30); };
})();
"""


def head(box: str) -> str:
    """標題列上不是按鈕的地方（左邊算起一成五）。"""
    return ("(() => { const r = document.querySelector('#" + box + " .pk-alert-head').getBoundingClientRect(); return [r.left + Math.min(70, r.width * .15), r.top + 14]; })()")


def off(box: str, dx: int, dy: int) -> str:
    return "(() => { const a = " + head(box) + "; return [a[0] + " + str(dx) + ", a[1] + " + str(dy) + "]; })()"


def grip(box: str, d: str, dx: int = 0, dy: int = 0) -> str:
    """右下角（br）、右邊（r）…那一條把手的中間，再加位移。"""
    return ("(() => { const r = document.querySelector('#" + box + " > .pk-rz-" + d + "').getBoundingClientRect(); return [r.left + r.width / 2 + " + str(dx) + ", r.top + r.height / 2 + " + str(dy) + "]; })()")


def box(i: str) -> str:
    return "document.getElementById('" + i + "')"


def hold(frm: str, to: str, wait: int = 0, steps: int = 34) -> list:
    """按住 → 拖過去 → 放開。"""
    return ([["wait", wait]] if wait else []) + [["move", frm, 12], ["wait", 250], ["down"], ["move", to, steps], ["wait", 150], ["up"]]


VIDEOS_POPWIN = [
    {
        "key": "pop-win", "title": "盤中跳窗：會跳哪些、怎麼移動拉大小", "section": "選股與提醒", "tab": None, "page": "/pick", "vp": VP,
        "init": start("主力＋投信同時買") + "\n" + _POPS,
        "scenes": [
            {"say": "盤中有訊號，會自己跳出小視窗。開關在選股頁右上角：盤中跳窗，關掉只管今天；隔日沖另外有一顆，關了就一直關著。",
             "cap": "🎯 選股 → 右上角「⚡ 隔日沖警示」「盤中跳窗」", "eval": "__pwPrep()", "pick": "[document.querySelector('#spkPage .spk-head [data-gpp-sw]'), document.querySelector('#spkPage [data-spk-xpop]')]", "settle": 1500},
            {"say": "旁邊的選項，勾要跳哪幾種。一共四個視窗，各跳各的。",
             "cap": "「選項」：勾要跳哪幾種", "clickPick": "document.querySelector('#spkPage [data-spx-opt]')", "pick": "[document.querySelector('[data-spx-opt]'), document.getElementById('spxMenu')]", "settle": 1200},
            {"say": "第一個，盤中選股，有四種：資金關注焦點、大量換手高危、首次天燈、長線翻多。一符合就跳，整天留著。",
             "cap": "示範畫面｜盤中選股：整天留著", "eval": "document.getElementById('spxMenu').hidden = true; __pops.only('f')", "pick": box("spkFpop"), "settle": 1500},
            {"say": "第二個，竭盡：一大串同方向的單突然停了。綠字偏空，紅字偏多，五分鐘後自己不見。",
             "cap": "示範畫面｜買盤・賣盤竭盡：只留 5 分鐘", "eval": "__pops.only('x')", "pick": box("spkXpop"), "capTop": True, "settle": 1500},
            {"say": "第三個，預估名單：十二點跳整份，十二點半、一點、一點二十，有變動才再跳。",
             "cap": "示範畫面｜預估名單：12:00 起跳，有變動再跳", "eval": "__pops.only('e')", "pick": box("spkEpop"), "capTop": True, "settle": 1500},
            {"say": "第四個，隔日沖賣壓：早上八點半左右就自己打開，昨天隔日沖買的，今天有在倒的，排最上面。",
             "cap": "示範畫面｜隔日沖賣壓：早上 8:30 左右自己打開", "eval": "__pops.only('g')", "pick": box("spkGpop"), "capTop": True, "settle": 1500},
            {"say": "好幾個疊在一起，點哪一個，哪一個就到最上面。",
             "cap": "示範畫面｜疊在一起：點哪一個，哪一個到最上面", "eval": "__pops.only('f', 'e', 'g')", "pick": "[" + box("spkFpop") + ", " + box("spkEpop") + ", " + box("spkGpop") + "]", "settle": 1500,
             "mouse": click(head("spkEpop"), 1200) + [["wait", 500]] + SHOT + click(head("spkFpop"), 900) + [["wait", 400]] + SHOT},
            {"say": "擋到畫面，就按住最上面標題那一列，拖到別的地方。",
             "cap": "示範畫面｜移動：按住標題那一列拖", "eval": "__pops.only('f')", "pick": box("spkFpop"), "settle": 1200,
             "mouse": js("__follow('#spkFpop')") + hold(head("spkFpop"), off("spkFpop", 480, 60), 1300) + js("__follow('')") + SHOT},
            {"say": "改大小，拉右下角的斜線。四個邊也拉得動。",
             "cap": "示範畫面｜改大小：拉右下角的斜線", "eval": "void 0", "pick": box("spkFpop"), "settle": 900,
             "mouse": js("__follow('#spkFpop')") + hold(grip("spkFpop", "br"), grip("spkFpop", "br", 130, 90), 500, 28) + SHOT + hold(grip("spkFpop", "r"), grip("spkFpop", "r", -200, 0), 200, 22) + js("__follow('')") + SHOT},
            {"say": "標題那一列快快點兩下，就回到預設大小。右上角三顆，是收起來、放大、關掉。",
             "cap": "示範畫面｜標題點兩下＝預設大小", "eval": "void 0", "pick": box("spkFpop"), "settle": 900,
             "mouse": js("__follow('#spkFpop')") + [["wait", 900], ["move", head("spkFpop"), 12], ["dbl"], ["wait", 500]] + SHOT + [["wait", 2200]] + js("__follow('#spkFpop .pk-alert-ctl')") + [["wait", 300]] + SHOT},
            {"say": "關掉以後再跳出來，還在你放的地方，還是你拉的大小。每一台各記各的。",
             "cap": "示範畫面｜位置和大小會記住", "eval": "void 0", "pick": box("spkFpop"), "settle": 900,
             "mouse": js("__follow('')") + hold(grip("spkFpop", "br"), grip("spkFpop", "br", 60, 70), 100, 14) + js("document.getElementById('tutBox').style.opacity = 0", 100) + click("document.querySelector('#spkFpop .pk-alert-close')", 100, 10)
             + [["wait", 900]] + js("__pops.f(); document.getElementById('tutBox').style.opacity = 1; __follow('#spkFpop')") + [["wait", 300]] + js("__follow('')") + SHOT},
            {"say": "手機的選股頁，跳窗貼在最下面，點上面的名字切換。按住上緣那條紅色短線，往上拉就變高。",
             "cap": "示範畫面｜手機：拉紅色短線，改高度", "eval": "(async () => { __pops.off(); await __phOpen(); __phEv(\"__pops.only('f', 'x', 'e')\"); })()", "pick": "__phBox('#spkDock')", "settle": 1800,
             "mouse": js("__follow('#spkDock')") + [["wait", 2600], ["js", "__phTap('[data-sdk=\"x\"]')"], ["wait", 2400]] + SHOT + [["slide", "__phGo('.sdk-top', [[0, -150]])", 1700], ["wait", 200]] + js("__follow('')") + SHOT},
            {"say": "按住標題往上拖，就變成小視窗，右下角一樣能拉。拖到最下面放開，就貼回去。",
             "cap": "示範畫面｜手機：標題往上拖，變成小視窗", "eval": "void 0", "pick": "__phBox('#spkDock')", "settle": 900,
             "mouse": js("__follow('#spkDock')") + [["wait", 300], ["slide", "__phGo('.sdk-h', [[14, -170]], .2)", 1500]] + SHOT + [["wait", 900], ["slide", "__phGo('.sdk-rz', [[24, 60]])", 1200]] + SHOT + [["wait", 900], ["slide", "__phGo('.sdk-h', [[0, 520]], .2)", 1400], ["wait", 200]] + js("__follow('')") + SHOT},
            {"say": "隔日沖賣壓在手機上，本來就是小視窗，一樣按住標題拖。",
             "cap": "示範畫面｜手機：隔日沖賣壓自己一個小視窗", "eval": "__phEv(\"__pops.only('g')\")", "pick": "__phBox('#spkGpop')", "settle": 1200,
             "mouse": js("__follow('#spkGpop')") + [["wait", 2200], ["slide", "__phGo('#spkGpop .pk-alert-head', [[0, 190]], .25)", 1500], ["wait", 200]] + js("__follow('')") + SHOT},
            {"say": "這些跳窗都只是提醒，不是買賣指令。",
             "cap": "都只是提醒，不是買賣指令", "eval": "void 0", "settle": 900},
        ],
    },
]
