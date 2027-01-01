"""選股頁的影片：隔日沖（分頁）、隔日沖賣壓（盤中跳窗）、只看有股期。

規則照 build/client_body.html：gap*（分頁「隔日沖」，門檻是 SPT_GAP_… 那一排）、gpp*（隔日沖賣壓跳窗，三種警示的門檻由後端給）、fuf*（只看有股期）；那邊改了這裡要一起改。
小工具沿用 videos_pickb.py 的 window.__sp、videos_picknew.py 的 window.__pn，這裡再加 window.__pg：
  grp(開頭幾個字)  條件區那一排（名稱後面有日期的那種）      at(條件)  那顆按鈕左邊的字上面（中間可能是下拉）
"""
from __future__ import annotations

from videos_pickb import FIGS, BLUE, GREEN, GREY, INK, LIST, RED, _text, do, one, video
from videos_picknew import ETF_BTN, SHOT, click, js, q, start, tabs
from videos_trend import PHONE_INIT

# ---------------------------------------------------------------- 示意圖：隔日沖是什麼、隔佔比怎麼算


def fig_ovn() -> list[tuple]:
    a: list[tuple] = [("rect", 14, 58, 672, 268, "#f9fafb", 12, "#d1d5db"), ("line", 350, 74, 350, 312, "#9ca3af", 2, "6 5")]
    # 第一天：開低走高，收在漲停；第二天：開高，一路被賣下來
    a += [_text(34, 92, "第一天（大漲、漲停）", 20), ("rect", 106, 128, 48, 168, RED, 2, ""), ("line", 130, 296, 130, 310, RED, 4, ""), ("line", 84, 128, 214, 128, RED, 3, "7 5"), _text(166, 120, "漲停", 20, RED),
          _text(182, 196, "隔日沖分點", 22, RED), _text(182, 226, "大買", 30, RED),
          _text(370, 92, "第二天", 20), ("line", 444, 108, 444, 118, GREEN, 4, ""), ("rect", 420, 118, 48, 128, GREEN, 2, ""), ("line", 444, 246, 444, 262, GREEN, 4, ""),
          _text(496, 176, "同一批人", 22, GREEN), _text(496, 210, "賣掉", 30, GREEN), _text(496, 246, "股價有壓力", 20, GREEN)]
    b: list[tuple] = [("rect", 14, 342, 672, 200, "#f9fafb", 12, "#d1d5db"), _text(34, 378, "隔佔比＝它們買超的張數 ÷ 那天成交量", 22),
                      ("rect", 34, 398, 632, 50, "#d1d5db", 6, ""), ("rect", 34, 398, 126.4, 50, RED, 6, ""), _text(97, 431, "200 張", 21, "#ffffff", "middle"), _text(420, 431, "那天一共成交 1,000 張", 21, INK, "middle"),
                      _text(34, 500, "200 ÷ 1,000 ＝", 26), _text(226, 502, "隔佔比 20%", 34, RED)]
    return [_text(24, 40, "示意圖：隔日沖＝今天買，隔天就賣", 22), ("g", "tutFigA", a), ("g", "tutFigB", b)]


FIGS["ovn"] = fig_ovn()

# ---------------------------------------------------------------- 再加的小工具
_MORE = r"""(() => {
  if (window.top !== window) return;
  const all = (s) => [...document.querySelectorAll(s)], safe = (f) => (...a) => { try { return f(...a); } catch (e) { console.error('__pg', e); return null; } };
  window.__pg = {
    grp: safe((...ns) => { const a = all('#spkConds .spk-grp').filter((g) => ns.some((n) => g.querySelector('.spk-gl').textContent.trim().startsWith(n))); return a.length ? __pn.box(a) : null; }),
    chips: safe((...ns) => __pn.box(ns.map((n) => __sp.chip(n)), 40)),
    at: safe((n) => { const r = __sp.chip(n).getBoundingClientRect(); return [r.left + 34, r.top + r.height / 2]; }),
  };
})();"""

GAP_IN = "隔日沖・進場10%以上"
GAP_TIP = "document.getElementById('gapPop')"


def gap_grp(*names: str) -> str:
    return "__pg.grp(" + ", ".join(f"'{n}'" for n in names) + ")"


def chips(*names: str) -> str:
    return "__pg.chips(" + ", ".join(f"'{n}'" for n in names) + ")"


NOBOX = "(() => { const b = document.getElementById('tutBox'); if (b) b.remove(); })()"   # 換畫面之前先拿掉紅框
BOXON = "(() => { if (!document.getElementById('tutBox')){ const b = document.createElement('div'); b.id = 'tutBox'; document.body.appendChild(b); } })()"

PICK_GAP = video("pick-gap", "選股頁：隔日沖，昨天誰買漲停", start("量價・多方爆量", sub="tower,kcT,stM", figs=("ovn",)) + "\n" + _MORE, [
    {"say": "打開選股頁，右邊的分頁按隔日沖，就在主力籌碼右邊。這一頁，看哪些股票被隔日沖買走。",
     "cap": "🎯 選股 → 分頁「隔日沖」（主力籌碼右邊）", "eval": do("__sp.side('b'); __pn.ch(330)"), "pick": tabs("gap"), "settle": 6000,
     "mouse": click(tabs("gap") + "[0]", 2600) + [["wait", 1500]] + SHOT},
    {"say": "隔日沖，是今天買、隔天就賣的券商分點，專門買漲停、大漲的股票。昨天買越多，今天要賣的可能就越多。",
     "cap": "隔日沖＝今天買，隔天就賣的券商分點", "eval": do("__pn.tab('gap'); __sp.set(['" + GAP_IN + "']); __pn.day()", fig="ovn"), "pick": "document.getElementById('tutFigA')", "settle": 2500},
    {"say": "隔佔比，是它們買超的張數，除以那天成交量。成交一千張，它們買兩百張，就是百分之二十。每一檔股票都會算，它們沒買的，就是零。",
     "cap": "隔佔比＝它們買超的張數 ÷ 那天成交量", "eval": do(fig="ovn"), "pick": "document.getElementById('tutFigB')", "settle": 900},
    {"say": "最上面寫現在看的是哪一天。當天的，晚上八點左右公布。旁邊的下拉，可以改成只看漲百分之七以上的股票。多方、空方是同一份。",
     "cap": "當天的晚上 8 點左右公布；多方、空方同一份", "eval": do(), "pick": "__pn.box([" + q("#sptBody .gp-ln") + "])", "settle": 900},
    {"say": "上面這一排，是被隔日沖買的。隔日沖進場，是隔佔比百分之十以上，這個十可以改，例如改成二十。",
     "cap": "隔日沖進場：隔佔比 10% 以上，10 可以改", "capTop": True, "eval": do("", (GAP_IN,)), "pick": gap_grp("隔日沖買進"), "settle": 900,
     "mouse": [["wait", 5600], ["move", q('#sptBody [data-spk-adj="gp"]'), 14]] + js("__pn.sel('[data-spk-adj=\"gp\"]', 20); __sp.mark('隔日沖・進場20%以上')", 900) + SHOT},
    {"say": "重壓，是百分之二十以上。漲停鎖住，是鎖在漲停，隔佔比百分之十以上。連兩天，是連著兩天，隔佔比都有百分之五以上。",
     "cap": "重壓 20%、漲停鎖住 10%、連兩天都 5%", "capTop": True, "eval": do("__pn.sel('[data-spk-adj=\"gp\"]', 10)", ("隔日沖・重壓", "隔日沖・漲停鎖住", "隔日沖・連兩天")), "pick": gap_grp("隔日沖買進"), "settle": 900},
    {"say": "漲停很少隔日沖，剛好相反：鎖在漲停，隔佔比不到百分之三，隔天的短線賣壓比較小。",
     "cap": "漲停很少隔日沖：隔佔比不到 3%，賣壓較小", "capTop": True, "eval": do("", ("隔日沖・漲停很少隔日沖",)), "pick": gap_grp("隔日沖買進"), "settle": 900},
    {"say": "下面這一排，是昨天隔佔比百分之十以上的，看今天怎麼走。倒貨，是收黑，或跌破昨天收盤價。撐住，是比昨天漲，也沒跌破開盤價。",
     "cap": "倒貨＝收黑或跌破昨收；撐住＝漲，沒破開盤價", "capTop": True, "eval": do("", ("隔日沖・倒貨", "隔日沖・撐住")), "pick": gap_grp("昨天的隔日沖"), "settle": 900},
    {"say": "名單多三欄：隔佔比、隔日沖買幾張、週轉率。點隔佔比的數字，會列出是哪幾家分點買的。",
     "cap": "點隔佔比的數字：哪幾家分點買的", "capTop": True, "eval": do("__sp.set(['" + GAP_IN + "']); __pn.ch()"), "pick": "__sp.cols('gp', 'tr')", "settle": 2500,
     "mouse": [["wait", 4300], ["shot"]] + js(NOBOX) + click("document.querySelectorAll('#spkList td[data-gap]')[1]") + js(BOXON + "; __pn.go(" + GAP_TIP + ")", 500) + SHOT},
    {"say": "也可以再點別頁的條件，例如主力連三買，就只留兩邊都符合的。這只是統計，分點隔天也可能不賣，不是買賣指令。",
     "cap": "再點別頁的條件＝只留兩邊都符合的", "eval": do("gapClose(); __pn.tab('main'); __pn.ch(330)", ("大主力・主連3",)), "pick": "__pg.chips('大主力・主連3')", "settle": 1500,
     "mouse": click("__sp.chip('大主力・主連3')", 2600) + js("__pn.go([" + q("#spkSel") + ", " + LIST + "])", 900) + SHOT},
])

# ---------------------------------------------------------------- 隔日沖賣壓：盤中才會跳 → 編造的代號（92xx，沒有這些股票）、編造的數字，字幕寫「示範畫面」

# 三種警示的示意圖：上兩格是當天走勢（虛線＝昨收），最下面是「手上幾張、賣了幾張」
ORANGE = "#c2410c"


def _walk(x0: float, y0: float, pts: list[tuple], color: str) -> list[tuple]:
    return [("line", x0 + a[0], y0 - a[1], x0 + b[0], y0 - b[1], color, 4, "") for a, b in zip(pts, pts[1:])]


def fig_sell() -> list[tuple]:
    def panel(key: str, top: int, name: str, color: str, body: list[tuple], words: list[str]) -> tuple:
        return ("g", key, [("rect", 14, top, 672, 160, "#f9fafb", 12, "#d1d5db"), ("rect", 372, top + 16, 22 + 24 * len(name), 38, color, 8, ""), _text(383 + 12 * len(name), top + 43, name, 24, "#ffffff", "middle"), *body,
                          *[_text(372, top + 84 + i * 30, w, 20) for i, w in enumerate(words)]])

    def price(top: int, pts: list[tuple], color: str) -> list[tuple]:
        y0, x0 = top + 122, 96
        return [("line", 84, y0, 350, y0, GREY, 2.5, "8 6"), _text(30, y0 + 7, "昨收", 19, GREY), *_walk(x0, y0, pts, color), ("circle", x0 + pts[0][0], y0 - pts[0][1], 7, INK, INK, 1), _text(x0 - 12, y0 - pts[0][1] + 7, "開盤", 19, INK, "end")]
    c: list[tuple] = [("rect", 34, 446, 310, 44, "#d1d5db", 6, ""), ("rect", 34, 446, 170, 44, "#4b5563", 6, ""), _text(119, 475, "大單已賣", 19, "#ffffff", "middle"),
                      _text(34, 432, "它們手上的張數", 19), ("line", 189, 440, 189, 502, RED, 3, "5 4"), _text(189, 522, "一半", 18, RED, "middle")]
    return [_text(24, 40, "示意圖：三種警示", 22),
            panel("tutFigA", 54, "開高走低", ORANGE, price(54, [(0, 74), (26, 90), (58, 70), (92, 78), (134, 44), (170, 54), (214, 24), (246, 30)], ORANGE), ["開盤比昨收高 2% 以上", "後來比開盤價跌 1% 以上"]),
            panel("tutFigB", 222, "翻黑", GREEN, price(222, [(0, 70), (28, 80), (70, 42), (104, 50), (150, 4), (176, 12), (214, -20), (246, -14)], GREEN), ["一樣開高 2% 以上", "後來跌破昨收"]),
            panel("tutFigC", 390, "大單在倒", "#4b5563", c, ["賣到手上張數的一半", "而且跌破開盤價"])]


FIGS["sell"] = fig_sell()

_GP = r"""(() => {
  // 92xx 是編造的代號：每一格（含左邊的圖）要它的 K 棒就給編造的，不去問正式站。9202：昨天漲停收 50，今天開高，後來跌破昨收
  const D5 = ['2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'], at = (d, i) => Date.parse(d + 'T09:00:00+08:00') + i * 300000;
  const r2 = (v) => Math.round(v * 20) / 20, b5 = [];
  const day = (d, n, f, vol) => { let p = f(0); for (let i = 0; i < n; i++){ const o = p, c = f(i + 1), w = Math.abs(c - o) * 0.5 + 0.05; b5.push({ ts: at(d, i), open: r2(o), high: r2(Math.max(o, c) + w), low: r2(Math.min(o, c) - w), close: r2(c), volume: Math.round(vol * (1 + 2.4 * Math.exp(-i / 4)) * (1 + 0.4 * Math.sin(i * 1.7))) }); p = c; } };
  day(D5[0], 54, (i) => 43.6 + i * 0.012 + 0.22 * Math.sin(i / 4), 40); day(D5[1], 54, (i) => 44.3 + i * 0.008 + 0.25 * Math.sin(i / 5), 42); day(D5[2], 54, (i) => 44.6 + i * 0.016 + 0.2 * Math.sin(i / 3), 46);
  day(D5[3], 54, (i) => (i < 30 ? 45.8 + 4.2 * Math.pow(i / 30, 1.3) : 50), 130); b5.slice(-24).forEach((b) => { b.open = b.high = b.low = b.close = 50; b.volume = 60; });
  const T = [51.6, 51.2, 50.4, 49.8, 49.9, 49.6], t0 = b5.length; day(D5[4], 5, (i) => T[i], 260);
  [[51.9, 51.05], [51.3, 50.3], [50.5, 49.65], [50.1, 49.7], [50, 49.45]].forEach((x, i) => { b5[t0 + i].high = x[0]; b5[t0 + i].low = x[1]; });
  const d1 = []; for (let t = Date.parse('2026-09-01T00:00:00Z'), i = 0, p = 41; t < Date.parse('2026-12-31T00:00:00Z'); t += 864e5){ const g = new Date(t), w = g.getUTCDay(); if (w === 0 || w === 6) continue; i += 1; const k = g.toISOString().slice(0, 10), c = k === '2026-12-30' ? 50 : k === '2026-12-29' ? 45.5 : 41 + i * 0.045 + 0.7 * Math.sin(i / 6), o = k === '2026-12-30' ? 45.8 : p; d1.push({ ts: k + 'T00:00:00+00:00', open: r2(o), high: r2(k === '2026-12-30' ? 50 : Math.max(o, c) + 0.35), low: r2(Math.min(o, c) - 0.35), close: r2(c), volume: k === '2026-12-30' ? 8900 : 1500 + Math.round(600 * Math.sin(i)) }); p = c; }
  const two = b5.filter((b) => b.ts >= at(D5[3], 0)), F = window.fetch, J = (o) => Promise.resolve(new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } }));
  window.fetch = function (u, o){
    const s = String((u && u.url) || u), m = s.match(/\/api\/([a-z0-9-]+)\/92\d\d/); if (!m) return F.apply(this, arguments);
    const k = m[1]; return J(k === 'bars5range' || k === 'bars5ext' ? { status: 'ok', bars: two } : k === 'bars' ? { status: 'ok', bars: b5.slice(t0) } : k === 'bars1d' ? { status: 'ok', bars: d1 } : { status: 'ok', bars: [] });
  };
  if (window.top !== window) return;
  // 昨天（12/30）隔日沖買的五檔：[代號, 名稱, 隔佔比, 手上幾張, 那天成交量, 鎖漲停, 現在, 漲跌, 開盤, 開盤漲跌, 比開盤, 大單賣, 大單買]
  const WF = ['code', 'name', 'pct', 'net', 'vol0', 'lock', 'price', 'chg', 'open', 'ochg', 'oc', 'sold', 'bought'], pc = (a, b) => Math.round((a / b - 1) * 10000) / 100;
  const W = [['9201', '示範甲', 34.2, 5210, 15234, 1, 100, 104, 102.5, 900], ['9202', '示範乙', 26.4, 2350, 8902, 1, 50, 51.6, 49.6, 640], ['9203', '示範丙', 18.8, 3456, 18383, 1, 30, 30.3, 30.1, 1900], ['9204', '示範丁', 12.3, 876, 7122, 1, 80, 80.5, 82, 60], ['9205', '示範戊', 6.2, 410, 6613, 0, 60, 60.2, 60.6, 10]]
    .map((x) => [x[0], x[1], x[2], x[3], x[4], x[5], x[8], pc(x[8], x[6]), x[7], pc(x[7], x[6]), pc(x[8], x[7]), x[9], 50]);
  const R = [['9202', 'a', '09:03:10', 51.05], ['9201', 'a', '09:05:30', 102.5], ['9202', 'c', '09:11:45', 49.9], ['9203', 'b', '09:24:25', 30.1]];
  const css = (d, t) => { const s = d.createElement('style'); s.textContent = t; d.head.appendChild(s); };
  const setup = (w) => {   // w＝這一頁或手機那一框：停掉真的那一份，日子當成資料最新的那天（放假錄也像盤中）
    w.eval("gppLoad = () => Promise.resolve(); gppLive = () => true; gppStale = () => false; twTodayStr = () => '2026-12-31'; spxFeed = () => {}; estKick = () => {}; fppTick = () => {}; Object.assign(GPP, { day: twTodayStr(), data: null, last: null, man: false, open: false, exp: false, got: null, x: null, seen: null }); try { ['spkGpX', 'spkGpSeen', 'spkGpPct', 'spkGpWatch', 'spkGPos', 'spkGPosWin', 'spkGPosPick', 'spkGPosPickWin', 'spkGPosT'].forEach((k) => localStorage.removeItem(k)); } catch (_) {} gppDraw(); 0");
    if (!w.__gpd){ w.__gpd = 1; w.eval("(() => { const g = gppDraw; gppDraw = () => { const t = twTradingDay; twTradingDay = () => true; try { g(); } finally { twTradingDay = t; } }; })(); gppMin = () => 564; 0"); css(w.document, 'body #spkGpop.pk-alert{display:flex!important;}'); }
  };
  // 每一次更新時的現價、大單賣幾張：跟那時候跳出來的警示對得起來（第 4 次＝W 原本的數字）
  const WN = { 1: { 9201: [103.5, 300], 9202: [51, 280], 9203: [30.9, 700] }, 2: { 9201: [102.5, 620], 9202: [50.8, 390], 9203: [30.7, 980] }, 3: { 9202: [49.85, 610], 9203: [30.5, 1420] } }, P0 = { 9201: 100, 9202: 50, 9203: 30 };
  const wAt = (n) => W.map((x) => { const v = (WN[n] || {})[x[0]]; if (!v) return x; const y = x.slice(); y[6] = v[0]; y[7] = pc(v[0], P0[x[0]]); y[10] = pc(v[0], x[8]); y[11] = v[1]; return y; });
  const take = (w, n, asOf) => { w.eval('gppMin = () => 564; GPP.x = null; 0'); try { localStorage.removeItem('spkGpX'); } catch (_) {} w.__gpj = { status: 'ok', date: '2026-12-31', from: '2026-12-30', live: true, asOf, rules: { up: 2, fall: 1, dump: 50 }, fields: ['code', 'name', 'kind', 'time', 'late', 'price', 'on'], rows: R.slice(0, n).map((r) => [r[0], W.find((x) => x[0] === r[0])[1], r[1], r[2], 0, r[3], 1]), wfields: WF, watch: wAt(n) }; w.eval('gppTake(gppParse(__gpj)); gppDraw(); 0'); };
  const pre = (w) => { w.eval('gppMin = () => 515; 0'); w.__gpj = { status: 'ok', date: '2026-12-31', from: '2026-12-30', live: true, asOf: null, rules: { up: 2, fall: 1, dump: 50 }, fields: ['code', 'name', 'kind', 'time', 'late', 'price', 'on'], rows: [], wfields: WF, watch: W.map((x) => x.slice(0, 6).concat([null, null, null, null, null, null, null])) }; w.eval('gppTake(gppParse(__gpj)); gppDraw(); 0'); };
  const pop = (w) => (w || window).document.getElementById('spkGpop');
  window.__gp = {
    setup: () => setup(window), take: (n, t) => take(window, n, t), pre: () => pre(window), pop: () => pop(),
    put: (...a) => { __gp.at(...a); setTimeout(() => __gp.at(...a), 60); setTimeout(() => __gp.at(...a), 250); },   // 剛畫出來的時候，視窗自己會再放一次位置
    hot: () => { __gp.shut(); take(window, 3, '09:24:20'); take(window, 4, '09:24:30'); __gp.top(); setTimeout(__gp.top, 100); },   // 最後一筆剛跳出來（黃底只有一分鐘）
    top: () => { const e = pop(); if (e) e.querySelector('.mt-scroll').scrollTop = 0; },
    pick: (v) => { const s = pop().querySelector('select'); s.value = String(v); s.dispatchEvent(new Event('change', { bubbles: true })); },
    box: (els) => { if (!document.getElementById('tutBox')){ const b = document.createElement('div'); b.id = 'tutBox'; document.body.appendChild(b); } __pn.go([...(Array.isArray(els) ? els : [els])].map((e) => (e && e.ownerDocument !== document ? __tutUnion([e]) : e))); },
    nobox: () => { const b = document.getElementById('tutBox'); if (b) b.remove(); },
    at: (l, t, wd, h) => { const e = pop(); if (!e) return; e.style.transform = 'none'; e.style.right = e.style.bottom = 'auto'; e.style.left = l + 'px'; e.style.top = t + 'px'; if (wd) e.style.width = wd + 'px'; if (h){ e.classList.add('sized'); e.style.height = h + 'px'; } },
    shut: () => { GPP.man = false; GPP.open = false; GPP.data = null; GPP.last = null; GPP.got = null; gppDraw(); },
    row: (k) => { const e = pop(); return e && e.querySelector('.gpp-a > [data-k="' + k + '"]'); },
    q: (s) => { const e = pop(); return e && e.querySelector(s); },
    sc: (v) => { const s = pop().querySelector('.mt-scroll'); s.scrollTo({ top: v, behavior: 'smooth' }); },
    // 手機：另外開一框 390×664 的網頁（寬度夠窄，網頁自己就是手機的排法），先放在畫面外面載好
    phone: () => { const f = document.createElement('iframe'); f.id = 'gpPh'; f.src = '/'; f.style.cssText = 'position:fixed;left:-3000px;top:18px;box-sizing:content-box;width:390px;height:664px;border:12px solid #111827;border-radius:30px;background:#fff;z-index:2147482000;box-shadow:0 0 0 2000px rgba(17,24,39,.72);'; document.body.appendChild(f); },
    ph: () => document.getElementById('gpPh').contentWindow,
    phReady: async () => { const w = window.__gp.ph(); for (let i = 0; i < 120; i++){ let ok = false; try { ok = w.document.readyState === 'complete' && w.eval('typeof lastData !== "undefined" && !!lastData && !!lastData.groups && !lastData.mock'); } catch (_) {} if (ok) break; await new Promise((r) => setTimeout(r, 500)); }
      w.eval("window.remindUnseen = () => false; try { closeRemindPanel(); } catch (_) {} gppWhere = () => (SPK.on ? 'pick' : 'home'); mOpenStock('2330', '台積電', 'daily'); 0"); css(w.document, '.toast,#toastBox,#obsAlertBox,#launchAlertBox,#tutModal,.launch-alert,#tdAlertBox,.pk-alert{display:none!important;}'); await new Promise((r) => setTimeout(r, 9000)); w.eval("mStockAct('back'); 0"); setup(w); },   // 先開過一次 2330，等一下再開，圖就是好的
    phShow: (x) => { const f = document.getElementById('gpPh'); f.style.left = x + 'px'; },
    phTake: (n, t) => { const w = window.__gp.ph(); if (n === 3){ try { localStorage.removeItem('spkGpSeen'); } catch (_) {} w.eval('GPP.seen = null; 0'); } take(w, n, t); }, phPop: () => pop(window.__gp.ph()),
    tap: async (e) => { const r = e.getBoundingClientRect(), f = document.getElementById('gpPh').getBoundingClientRect(), d = document.createElement('div'); d.id = 'tutTap'; d.style.left = f.left + 12 + r.left + r.width / 2 + 'px'; d.style.top = f.top + 12 + r.top + r.height / 2 + 'px'; d.style.transform = 'scale(1.5)'; document.body.appendChild(d); await new Promise((ok) => setTimeout(ok, 500)); d.style.transform = 'scale(.8)'; await new Promise((ok) => setTimeout(ok, 250)); e.click(); setTimeout(() => d.remove(), 300); },
  };
})();"""

GPOP = "__gp.pop()"
GP_POS = "40, 212"   # 視窗放在左邊的圖上
GP_RIGHT = "782, 212"   # 視窗放在右邊的條件上（左邊要看圖的時候）


def gbox(x: str, wait: int = 0) -> list:
    return js("__gp.box(" + x + ")", wait)


PICK_GAPWIN = video("pick-gapwin", "隔日沖賣壓：盤中自己跳出來", start("隔日沖・進場10%以上", sub="tower,kcT", figs=("sell",)) + "\n" + _MORE + "\n" + _GP, [
    {"say": "昨天被隔日沖買走的股票，今天有沒有在倒？交易日早上八點半左右，這個小視窗自己打開，不用按，先列今天要盯的。",
     "cap": "示範畫面｜隔日沖賣壓：早上 8:30 左右自己打開", "eval": do("__sp.side('b'); __sp.tf('daily'); __pn.tab('gap'); __pn.ch(330); __gp.setup(); __gp.phone(); __gp.phReady()"), "settle": 9000,
     "mouse": js("__gp.shut(); __gp.pre(); __gp.put(" + GP_POS + ")", 1500) + gbox(GPOP, 500) + SHOT},
    {"say": "九點開盤以後，有在倒的，就排到最上面。大多在開盤後半小時內出現。",
     "cap": "示範畫面｜有在倒的，排到最上面", "eval": do(), "pick": GPOP, "settle": 900,
     "mouse": js("__gp.take(1, '09:03:14'); __gp.top()", 2600) + gbox(GPOP, 300) + [["shot"]] + js("__gp.take(2, '09:05:34'); __gp.top()", 2200) + gbox(GPOP, 300) + js("__gp.take(3, '09:11:50'); __gp.top()", 1600) + gbox(GPOP, 300) + SHOT},
    {"say": "按叉叉，是先收起來，有新的會再跳。完全不想看，按隔日沖警示，變成關，就一直關著；再按一次，又打開。",
     "cap": "示範畫面｜開關：「⚡ 隔日沖警示：開／關」", "eval": do(), "pick": "[__gp.q('.pk-alert-close')]", "settle": 900,
     "mouse": [["wait", 900], ["shot"]] + click("__gp.q('.pk-alert-close')", 700) + js("__gp.nobox()", 2400) + gbox("[document.querySelector('#spkPage .spk-head [data-gpp-sw]'), " + q("#sptBody [data-gpp-sw]") + "]", 1500) + click(q("#sptBody [data-gpp-sw]"), 300) + [["shot"], ["wait", 3600]] + click(q("#sptBody [data-gpp-sw]"), 300) + js("__gp.put(" + GP_POS + ")") + gbox(GPOP, 500) + SHOT},
    {"say": "警示有三種。開高走低，是開盤比昨收高百分之二以上，後來比開盤價跌百分之一以上。",
     "cap": "示範畫面｜開高走低：開高 2%，再比開盤跌 1%", "eval": do("__gp.hot(); __gp.put(" + GP_RIGHT + ")", fig="sell"), "pick": "document.getElementById('tutFigA')", "settle": 900,
     "mouse": [["shot"]] + gbox("__gp.row('9201a')", 8200) + SHOT},
    {"say": "翻黑最重：一樣開高百分之二以上，後來跌破昨天的收盤價。",
     "cap": "示範畫面｜翻黑：開高 2%，後來跌破昨收", "eval": do(fig="sell"), "pick": "document.getElementById('tutFigB')", "settle": 900,
     "mouse": gbox("__gp.row('9202c')", 5200) + SHOT},
    {"say": "大單在倒，是大單賣到它們手上張數的一半，而且跌破開盤價。盤中看不到是哪一家在賣，是用大單估的，只當參考。",
     "cap": "示範畫面｜大單在倒：賣到手上的一半，只當參考", "eval": do(fig="sell"), "pick": "document.getElementById('tutFigC')", "settle": 900,
     "mouse": gbox("__gp.row('9203b')", 7600) + SHOT},
    {"say": "每一列，寫幾點跳的、那時多少錢、現在漲跌。小字是隔佔比、手上幾張、大單賣了幾張。黃底是剛跳出來的。",
     "cap": "示範畫面｜幾點跳的、那時多少錢、現在漲跌", "eval": do("__gp.hot(); __gp.put(" + GP_POS + ")"), "pick": "[__gp.row('9203b'), __gp.row('9202c')]", "settle": 900,
     "mouse": [["wait", 2200]] + js("__gp.top()", 3500) + [["shot"]] + gbox("__gp.row('9203b')", 2600) + SHOT},
    {"say": "上面的隔佔比，選百分之幾以上的才列、才跳，一開始是百分之十。",
     "cap": "示範畫面｜隔佔比幾 % 以上才列、才跳", "eval": do(), "pick": "__gp.q('.gpp-b label')", "settle": 900,
     "mouse": [["wait", 1800], ["move", "__gp.q('select')", 14]] + js("__gp.pick(20)", 500) + SHOT + js("__gp.pick(10)", 2200)},
    {"say": "往下捲，是今天盯的每一檔：現在漲跌、開盤漲跌，還有大單賣了手上的幾張。",
     "cap": "示範畫面｜往下捲：今天盯的每一檔", "eval": do(), "pick": "__gp.q('.mt-scroll')", "settle": 900,
     "mouse": js("__gp.sc(9999)", 500) + gbox("__gp.q('.mt-scroll')", 900) + SHOT},
    {"say": "點一列，就開那一檔的K線圖。這一檔開高，後來跌破昨天的收盤價，就是翻黑。",
     "cap": "示範畫面｜點一列，開那一檔的 K 線圖", "eval": do("__gp.sc(0); __gp.put(" + GP_RIGHT + ")"), "pick": "[__gp.row('9202c')]", "settle": 900,
     "mouse": click("__gp.row('9202c').querySelector('.n')", 500) + [["wait", 2500]] + gbox(q("#spkPage .spk-fw")) + SHOT},
    {"say": "按住標題可以移動，拉右下角可以改大小，都會記住。",
     "cap": "示範畫面｜拖標題移動，拉右下角改大小", "eval": do(), "settle": 900,
     "mouse": [["move", "__gp.q('.gpp-t')", 14], ["down"], ["move", "[300, 262]", 24], ["up"], ["shot"], ["wait", 300], ["move", "(() => { const r = __gp.pop().getBoundingClientRect(); return [r.right - 7, r.bottom - 7]; })()", 14], ["down"], ["move", "(() => { const r = __gp.pop().getBoundingClientRect(); return [r.right + 120, r.bottom + 60]; })()", 22], ["up"], ["wait", 600], ["shot"]]},
    {"say": "手機也會跳。打開個股頁的時候，會收成右上角一小條，點一下才展開。",
     "cap": "示範畫面｜手機：開著個股頁，收成右上角一小條", "eval": do("__gp.phTake(3, '09:11:50'); __gp.phShow(513)"), "pick": "[__gp.phPop()]", "settle": 1500,
     "mouse": js("__gp.nobox(); __gp.ph().eval(\"mOpenStock('2330', '台積電', 'daily'); gppDraw(); 0\")", 1500) + js("__gp.phTake(4, '09:24:30')", 300) + gbox("[__gp.phPop()]", 300) + [["shot"], ["wait", 700]] + js("__gp.nobox(); __gp.tap(__gp.phPop())", 600) + [["shot"]]},
    {"say": "最後提醒：跳出來不代表一定會跌，這是提醒，不是買賣指令。",
     "cap": "示範畫面｜這是提醒，不是買賣指令", "eval": do("__gp.phShow(-3000); __gp.hot(); __gp.put(" + GP_POS + ")"), "pick": GPOP, "settle": 900},
])

# ---------------------------------------------------------------- 只看有股期（fuf*）：名單只留有股票期貨的
FUF = q("#spkSel button.fuf")
CLEAR = "[...document.querySelectorAll('#spkPage [data-spk-clear]')].find((e) => e.offsetParent)"
CNT = q("#spkSel .spk-cnt")
FUF_LINE = "[" + ", ".join((CNT, FUF, q("#spkSel .fuf-all"))) + "]"
SEL = q("#spkSel")
PV_CHIP = '__sp.chip("量價・多方爆量")'

PICK_FUT = video("pick-fut", "只看有股期：名單只留有股票期貨的", start("量價・多方爆量", sub="tower,kcT,stM"), [
    {"say": "想做股票期貨，不用一檔一檔查。選股頁的名單，可以只留有股票期貨的。",
     "cap": "☐ 只看有股期：名單只留有股票期貨的", "eval": "__sp.side('b'); __sp.tf('daily'); __pn.tab('pv'); __pn.ch(330); try { if (fufOn()) fufSet(false); } catch (_) {}", "pick": "[" + SEL + ", " + LIST + "]", "settle": 6000},
    {"say": "先點一個條件，例如量價分頁的多方爆量。名單上面，檔數的旁邊，就是只看有股期。",
     "cap": "條件點好 → 名單上面、檔數旁邊", "eval": do(), "pick": PV_CHIP, "settle": 900,
     "mouse": js("__pn.go([" + FUF + "])", 5000) + SHOT},
    {"say": "還沒打勾，也看得到數字：多方爆量有一百五十二檔，其中三十六檔有股期。",
     "cap": "還沒打勾：152 檔裡面，36 檔有股期", "eval": do(), "pick": "[" + CNT + ", " + FUF + "]", "settle": 900},
    {"say": "打勾，就寫三十六檔，共一百五十二檔。意思是符合條件的一共一百五十二檔，下面只列有股期的三十六檔。一般的、小型的，有一種就算。",
     "cap": "36 檔（共 152 檔）：只列有股期的 36 檔", "capTop": True, "eval": do(), "pick": "[" + FUF + "]", "settle": 900,
     "mouse": click(FUF, 300) + js("__pn.go(" + FUF_LINE + ")", 900) + SHOT + js("__pn.go([" + LIST + "])", 6200) + SHOT},
    {"say": "上面條件按鈕的數字不會變，還是全部的檔數。它不算條件，按清除也不會動到它。",
     "cap": "條件按鈕的檔數不變；按「清除」不會動到它", "eval": do(), "pick": "[" + PV_CHIP + "]", "settle": 900,
     "mouse": js("__pn.go([" + CLEAR + "])", 5200) + SHOT},
    {"say": "每一份名單共用這個設定。換成外資買超，也是只留有股期的。多方統計、上榜次數、看盤版面，都一樣。",
     "cap": "每一份名單共用：換條件也一樣只留有股期的", "eval": do("__pn.tab('sts'); setTimeout(() => { const b = document.querySelector('[data-sts-off]'); if (b) b.click(); __pn.tab('main'); " + one("外資買超") + "; __sp.mark('外資買超'); }, 9000)"), "pick": FUF_LINE, "settle": 13000,
     "mouse": [["shot"]] + js(NOBOX + "; __sp.mark(null); __pn.tab('sts')", 5200) + js(BOXON + "; __pn.go(" + FUF_LINE + ")", 900) + js("__pn.go(" + FUF_LINE + ")", 600) + SHOT},
    {"say": "切到 ETF 專區，這一顆會變成只看有期貨，只留有期貨的 ETF。",
     "cap": "ETF 專區：變成「只看有期貨」", "eval": do("(() => { const b = document.querySelector('[data-sts-off]'); if (b) b.click(); })(); __pn.clear(); " + ETF_BTN + ".click()"), "pick": ETF_BTN, "settle": 6000,
     "mouse": js("__pn.go(" + FUF_LINE + ")", 2600) + SHOT},
    {"say": "要看全部，再按一下，就全部列回來。",
     "cap": "再按一下：全部列回來", "capTop": True, "eval": do(), "pick": "[" + FUF + "]", "settle": 900,
     "mouse": click(FUF, 900) + js("__pn.go([" + SEL + ", " + LIST + "])", 900) + SHOT},
    {"say": "最後提醒：有股期，只代表買賣得到股票期貨，不是買賣指令。",
     "cap": "有股期≠該買，這不是買賣指令", "eval": do(ETF_BTN + ".click(); __pn.tab('pv'); __sp.set(['量價・多方爆量'])"), "pick": "[" + SEL + ", " + LIST + "]", "settle": 4000},
])

# ── 手機的選股頁（手機尺寸，做法跟 trend-phone 一樣：網頁在 #ph 裡，位置用 __p 開頭那幾個小函式換算） ──
_PH = "__p().document"
_PROWS = f"[...{_PH}.querySelectorAll('#spkList tr.spk-r')]"
_PCHIP = f"[...{_PH}.querySelectorAll('#sptBody .spk-c')].find((c) => c.dataset.spkC === '均線・2線貼合或雙助漲')"
_PTABS = f"{_PH}.getElementById('sptTabs')"
_PEVER = f"{_PROWS}.find((r) => r.dataset.spkCode === '2603')"
_PREADY = ("__pReady(() => __p(), 'typeof SPK !== \"undefined\" && SPK.on && !!SPK.P && !!BMF.data && !!STK.a.chips && !!BND.now && !!LMP.data && !SPK.P.conds.some((o) => !o.no && !o.m) && SPK.rows.length > 50')")
_SWIPE = ["slide", f"(() => {{ const y = __pAt({_PTABS})[1]; return [[690, y], [150, y]]; }})()", 700]


def _glide(el, left):
    """手指放開以後：等它停下來，再慢慢滑到要講的那一段（放開的慣性每次不一樣，不這樣會滑過頭）"""
    return (f"(async () => {{ const e = {el}; let x = -1; for (let i = 0; i < 40 && e.scrollLeft !== x; i++){{ x = e.scrollLeft; await __pNap(90); }} "
            f"if (Math.abs(e.scrollLeft - {left}) > 20){{ e.scrollTo({{ left: {left}, behavior: 'smooth' }}); await __pNap(600); }} }})()")


# 名單往左滑停在哪：剛好從「主力5日」整欄開始（停在半欄的話，加號被股名欄蓋住一半，看起來像減號）
_PCOL = f"(() => {{ const h = [...{_PH}.querySelectorAll('#spkList thead th')], t = h.find((e) => e.textContent.includes('主力5日')); return Math.round(t.offsetLeft - h[0].offsetWidth); }})()"
# 先開過一次長榮再回來（這一段不會錄到），等一下點下去圖就是好的，不會先閃一片白
_PWARM = (f"(async () => {{ const L = {_PH}.getElementById('spkList'), x = L.scrollLeft; {_PEVER}.cells[0].click(); await __pNap(9000); __pq('#mStock [data-ms=\"back\"]').click(); await __pNap(1500); {_PH}.getElementById('spkList').scrollLeft = x; "
          f"{_PROWS}.forEach((r) => r.classList.remove('on')); await __pNap(400); }})()")


PICK_PHONE = {
    "key": "pick-phone", "title": "手機的選股頁怎麼按", "section": "選股頁", "tab": None, "phone": True, "init": PHONE_INIT,
    "scenes": [
        {"say": "手機也能選股。首頁搜尋框下面有兩顆大鈕，藍色的是新版選股，旁邊是隔日沖，按一下就到。", "cap": "首頁搜尋框下面：兩顆大鈕",
         "pick": "__pBox(__pq('.m-qgo'))", "settle": 1200,
         "mouse": [["shot"], ["wait", 5200]]},
        {"say": "按最下面那一排的選股，也進得去。現在按藍色這一顆。", "cap": "按藍色的「🎯 新版選股」",
         "pick": "__pBox(__pq('#mNav button', '🎯'))", "settle": 600,
         "mouse": [["wait", 2300], ["js", "__pMark(__pq('.m-qgo [data-mstk=\"npk\"]'))"], ["wait", 1300], ["js", "__pMark()"], ["tap", "__pAt(__pq('.m-qgo [data-mstk=\"npk\"]'))"]]},
        {"say": "上面點條件，下面看名單。第一次打開，已經先點好主力連買三天，有一百一十五檔。", "cap": "上面點條件，下面看名單",
         "eval": _PREADY, "settle": 1200, "pick": f"__pBox({_PH}.querySelector('.spk-conds'))",
         "mouse": [["shot"], ["wait", 1500], ["js", f"__pMark({_PH}.getElementById('spkList'))"], ["wait", 1700], ["shot"], ["js", f"__pMark({_PH}.querySelector('#spkList').previousElementSibling)"], ["shot"]]},
        {"say": "條件分成很多頁。手指按著這一排往左滑，後面還有量價、指標、均線、K線。上面快捷那一排，也是這樣滑。", "cap": "分頁：手指左右滑",
         "pick": f"__pBox({_PTABS})", "settle": 900,
         "mouse": [["wait", 1000], ["js", "__pMark()"], _SWIPE, ["wait", 150], _SWIPE, ["js", _glide(_PTABS, 560)], ["js", f"__pMark({_PTABS})"], ["shot"], ["wait", 3300], ["js", f"__pMark({_PH}.getElementById('spkQk'))"], ["shot"], ["wait", 900], ["js", "__pMark()"],
                   ["slide", f"(() => {{ const y = __pAt({_PH}.getElementById('spkQk'))[1]; return [[690, y], [330, y]]; }})()", 600]]},
        {"say": "先點均線這一頁。再點一個條件，變成藍色就是選到了。兩個條件都符合的才留下來，剩幾檔寫在這裡。再點一次就取消。", "cap": "變藍色＝選到，再點一次取消",
         "pick": "__pBox(__pq('#sptTabs button', '均線'))", "settle": 900,
         "mouse": [["wait", 400], ["js", "__pMark()"], ["tap", "__pAt(__pq('#sptTabs button', '均線'))"], ["js", f"__pMark({_PCHIP})"], ["wait", 900], ["js", "__pMark()"], ["tap", f"__pAt({_PCHIP})"], ["wait", 200], ["js", f"__pMark({_PCHIP})"], ["shot"], ["wait", 1700],
                   ["js", f"__pMark({_PH}.querySelector('#spkList').previousElementSibling)"], ["shot"], ["wait", 4300], ["js", f"__pMark({_PCHIP})"]]},
        {"say": "看不懂條件的意思，手指按住不放，就會跳出說明。", "cap": "按住不放：跳出說明",
         "pick": f"__pBox({_PCHIP})", "settle": 900,
         "mouse": [["wait", 900], ["js", "__pMark()"], ["slide", f"Array(9).fill(__pAt({_PCHIP}))", 120], ["wait", 200], ["shot"]]},
        {"say": "想多看幾檔，按收起條件，名單就佔滿。再按展開條件，又回來。", "cap": "「收起條件 ▴」：名單佔滿",
         "eval": f"(async () => {{ const x = __pq('#phnInfo [data-phn=\"x\"]'); if (x) x.click(); await __pNap(600); }})()", "pick": "__pBox(__pq('#phnCb'))", "settle": 900,
         "mouse": [["wait", 800], ["js", "__pMark()"], ["tap", "__pAt(__pq('#phnCb'))"], ["wait", 2000], ["js", "__pMark(__pq('#phnCb'))"], ["shot"]]},
        {"say": "名單也可以往左滑，看主力五日、外資、投信這些欄。股名固定在最左邊。點欄位名稱，可以換排序。", "cap": "名單往左滑：看其他欄",
         "pick": f"__pBox({_PH}.getElementById('spkList'))", "settle": 900,
         "mouse": [["wait", 400], ["js", "__pMark()"], ["slide", "[[690, 900], [190, 900]]", 1100], ["js", _glide(f"{_PH}.getElementById('spkList')", _PCOL)], ["wait", 2400], ["js", f"__pMark({_PROWS}.map((r) => r.cells[0]))"], ["shot"], ["wait", 2000], ["js", f"__pMark({_PH}.querySelector('#spkList thead'))"], ["shot"]]},
        {"say": "點一檔，就開那一檔的K線圖。上面左右兩個箭頭，照名單一檔一檔換。", "cap": "點一檔＝開 K 線圖\n◀ ▶ 照名單一檔一檔換",
         "eval": _PWARM,
         "pick": f"__pBox({_PEVER})", "settle": 900,
         "mouse": [["wait", 300], ["js", "__pMark()"], ["tap", f"__pAt({_PEVER}.cells[0])"], ["wait", 1900], ["js", "__pMark(__pq('#mStock [data-ms=\"prev\"]'), __pq('#mStock [data-ms=\"next\"]'))"], ["shot"]]},
        {"say": "按左上角的箭頭，或手機的上一頁，就回到名單剛剛的位置。剛看的那一檔，會標起來。", "cap": "回到名單剛剛的位置\n剛看的那一檔會標起來",
         "pick": "__pBox(__pq('#mStock [data-ms=\"back\"]'))", "settle": 900,
         "mouse": [["shot"], ["wait", 1800], ["js", "__pMark()"], ["tap", "__pAt(__pq('#mStock [data-ms=\"back\"]'))"], ["wait", 2500], ["js", f"__pMark({_PEVER})"], ["shot"]]},
        {"say": "其他設定，都收在右上角三個點裡。名單是幫你挑出來看圖的，不是買賣指令。", "cap": "其他設定：右上角「⋯」",
         "pick": "__pBox(__pq('#spkPage button', '⋯'))", "settle": 900,
         "mouse": [["shot"], ["wait", 3700], ["js", "__pMark()"], ["js", "document.getElementById('tutCap').textContent = '名單是挑出來看圖的\\n不是買賣指令'"], ["shot"]]},
    ],
}

VIDEOS_PICKGAP = [PICK_GAP, PICK_GAPWIN, PICK_FUT, PICK_PHONE]
