"""K 線圖五支新影片（2026-12-31）：樓梯版怎麼看、在 K 線圖上畫線、籌碼副圖、K 線圖設定、個股資訊（含標題列標籤、借券副圖）。

找元素、框元素、示範畫線的小函式都用 videos_chart.py 的 INIT（__c 開頭那些）。
畫線、換 K 棒那種「要看到它動」的，用 __cWhen 等旁白開始才做；記號在哪一根每天不一樣，都是現找，找不到就框整張主圖。
"""
from videos_chart import CLOSE_ALL, INIT, SEARCH, VP

CHART = "K線圖"
BASE = {"section": CHART, "tab": None, "page": "/", "vp": VP, "init": INIT}
PLOT = "__cPlot(0.01, 0.01, 0.99, 0.99)"
SLOT = ".slot-on:not([hidden]) > .subp-chip"


def near(kind: str, left: int, right: int, up: int, dn: int, d: int = 0) -> str:
    """樓梯版某一種記號（最近一個）前後幾根；畫面上沒有就框整張主圖。d＝1 只找多方、-1 只找空方。"""
    at = f"__cRef('{kind}', {d})"
    return f"({at} === null ? null : __cRefBox({at} - {left}, {at} + {right}, {up}, {dn})) || {PLOT}"


def both(kind: str, pad: int, up: int, dn: int) -> str:
    """最近一個多方、最近一個空方，兩個一起框（隔太遠、少一邊就只框最近那一個）。"""
    return (f"(() => {{ const a = __cRef('{kind}', 1), b = __cRef('{kind}', -1); return a === null || b === null || Math.abs(a - b) > 70 ? null"
            f" : __cRefBox(Math.min(a, b) - {pad}, Math.max(a, b) + {pad}, {up}, {dn}); }})() || " + near(kind, 14, 3, up, dn))


# ── 樓梯版怎麼看 ──
REF = {
    "key": "chart-ref", "title": "K 線圖・樓梯版怎麼看", **BASE,
    "scenes": [
        {"say": "在首頁左上角打代號，例如二六零三，按放大鏡，打開K線圖。", "cap": "左上角打 2603 → 放大鏡 → K 線圖",
         "eval": CLOSE_ALL, "target": SEARCH, "settle": 1200},
        {"say": "按放大，切到日線。電腦一打開就是樓梯版；紫色按鈕寫的，是現在哪一版。", "cap": "紫色按鈕寫「樓梯版」：電腦一打開就是",
         "eval": "__cOpen('2603')", "pick": "__cEl('.kit-ver-btn')", "settle": 2000},
        {"say": "先看紅藍樓梯線。收盤高過前十三根最高價，翻成紅線，在價格下面當支撐；低過前十三根最低價，翻成藍線，在上面當壓力。剛翻的那根，畫圓圈箭頭。",
         "cap": "紅線在下＝支撐、藍線在上＝壓力；↑ 翻多、↓ 翻空", "pick": PLOT},
        {"say": "線上的燈：紅燈，是收盤又過前十三根最高，支撐往上移；藍燈，是又破前十三根最低，壓力往下移。",
         "cap": "紅「燈」：支撐上移；藍「燈」：壓力下移", "pick": both("lamp", 3, 30, 40)},
        {"say": "四天燈，是十三、二十一、三十四、五十五根，四組第一次一起突破，整條塗底色。紅標在下面是多方，藍標在上面是空方。",
         "cap": "4天燈：13、21、34、55 根第一次一起突破", "pick": near("first", 6, 6, 60, 60)},
        {"say": "黃柱和水藍柱叫大龍門：短、中、長期的布林一起衝出去。黃柱是多方；水藍柱是空方，很弱，別急著抄底。",
         "cap": "大龍門：黃柱多方、水藍柱空方", "pick": near("gate", 14, 6, 20, 400)},
        {"say": "爆是爆量：紅的在上面是多方，綠的在下面是空方，外面多一圈是力道換邊。還有一種五，是突破前五根，到設定打勾才有。",
         "cap": "爆＝爆量：紅多、綠空；「5」到 ⚙ 設定打勾", "pick": both("boom", 3, 46, 46)},
        {"say": "最上面四排點，由上到下是三布林、黃布林、黃妖、魚魚。都是看價格有沒有衝出布林通道；藍點、黑點是空方。",
         "cap": "四排點：三布林、黃布林、黃妖、魚魚",
         "pick": "(() => { const o = __cG(); return o ? __cPx(o.g.padLeft, o.g.padTop, o.g.padLeft + o.g.plotW, o.g.padTop + 3.5 + 4 * o.W.refDotGap(o.g.plotH)) : null; })() || " + PLOT},
        {"say": "小框寫的是畫面裡的最高價、最低價；下面的柱子是成交量，也寫出最大量有幾張。",
         "cap": "小框：畫面裡的最高、最低價和最大量",
         "pick": "(() => { const q = __cHiLo(0, 1); return __cRefBox(Math.min(q.hi[0], q.lo[0]) - 14, Math.max(q.hi[0], q.lo[0]) + 6, 26, 400); })() || " + PLOT},
        {"say": "滑鼠移到哪一根，上面這排就換成那一根的價格和狀態，紅底偏多，綠底偏空。K棒畫的是平均K，真正的開高低收要看這裡。",
         "cap": "標題列：真正的開高低收；紅底＝多、綠底＝空", "hover": "__cAt(__cRef('first') === null ? __cG().v1 - 12 : __cRef('first'))", "pick": "__cEl('#regStrip')"},
        {"say": "下面第一格副圖，紅柱是天燈幾盞，綠柱是地燈幾盞；底色粉紅偏多，淡綠偏空。這些只是符合條件，不是買賣指令。",
         "cap": "副圖：天燈幾盞；底色粉紅＝偏多、淡綠＝偏空", "eval": "__cOff()",
         "pick": f"(() => {{ const c = __cIn('{SLOT}[data-subp=\"td4\"]'); return c ? [c.parentElement] : null; }})() || __cEl('{SLOT}')"},
    ],
}

# ── 在 K 線圖上畫線 ──
PANEL = "document.querySelector('.cd-panel-in:not([hidden])') || __cEl('.cd-panel:not([hidden])')"


def draw(js: str, say: str, cap: str, before: str = "", **kw) -> dict:
    """先把上一段畫的擦掉（剪掉的時間裡做；before＝順便先畫好什麼），等旁白開始再示範。"""
    return {"say": say, "cap": cap, "eval": "(async () => { __cWipe(); " + before + " __cWhen(async () => { " + js + " }); })()", "pick": PLOT, "settle": 900, **kw}


SWING = "const p = __cHiLo({}, {}), up = p.lo[0] < p.hi[0], a = up ? p.lo : p.hi, b = up ? p.hi : p.lo; "   # 那一段的高低點，先發生的當起點
LOWS = "const p = __cHiLo(0.05, 0.45), q = __cHiLo(0.5, 0.95); "
DRAW = {
    "key": "chart-draw", "title": "在 K 線圖上畫線", **BASE,
    "scenes": [
        {"say": "先在首頁左上角打股票代號，例如二三三零，打開K線圖。要畫線，按圖上面這顆藍色的畫線。", "cap": "K 線圖上面藍色的「✏ 畫線」",
         "eval": CLOSE_ALL + "; __cOpen('2330', true)", "pick": "document.querySelector('#xqbGrid .xqb-drawbtn')", "settle": 2500},
        {"say": "面板開在最左邊，不會擋到K棒。上面十二種，選一種，在圖上按住拖一段就好。顏色可以先選；更多工具裡，還有平行線、橡皮擦這些。", "cap": "面板在最左邊：選一種 → 在圖上按住拖一段",
         "clickPick": "document.querySelector('#xqbGrid .xqb-drawbtn')", "pick": PANEL, "settle": 1500},
        draw(LOWS + "await __cDraw('trend', p.lo, q.lo, 1800);",
             "趨勢線：從一個低點，拖到另一個低點。靠近最高價、最低價，會自動吸過去。線會往右延伸；旁邊跳出來的小條，可以換顏色、改延伸。",
             "趨勢線：低點拖到低點，會自動吸到高低價"),
        draw(SWING.format(0.5, 0.95) + "await __cDraw('arr1', a, b, 1500); await __cNap(__cDry ? 0 : 3500); __cDraw('hline', p.hi);",
             "單箭頭、雙箭頭，也是拖一段，拿來標方向。水平線、垂直線，點一下就有；水平線右邊會寫價位。", "箭頭拖一段；水平線、垂直線點一下"),
        draw(SWING.format(0.4, 0.98) + "await __cDraw('range', a, b, 2200);",
             "測漲跌幅：從起點拖到終點，會寫差幾塊、漲跌幾趴，中間有幾根K棒。紅色是漲，綠色是跌。", "測漲跌幅：差幾塊、幾 %、幾根"),
        draw(SWING.format(0.2, 0.98) + "await __cDraw('fib', a, b, 2200);",
             "黃金切割率：在一波的高點和低點中間拖一段，會畫出百分之三十八點二、五十、六十一點八這些價位，看反彈或拉回有沒有停在附近。", "黃金切割率：38.2%、50%、61.8%…"),
        draw("const o = __cG(), b = o.v1 - 2, a = b - Math.round((o.v1 - o.v0) * 0.4), B = o.cc.bars; await __cDraw('reg', [a, +B[a].close], [b, +B[b].close], 2200); await __cNap(__cDry ? 300 : 2500); __cUnsel();",
             "迴歸通道：從起點那根，拖到終點那根。中間是這段收盤價的平均走勢，上下兩條虛線是正負兩倍標準差，再往右延伸十根，寫出價位。", "迴歸通道：中線＋上下 2 倍標準差，往右延伸 10 根"),
        draw("const p = __cHiLo(0.3, 0.98), o = __cG(), d = __cD(); __cDraw('note', [p.hi[0] - 14, p.hi[1]]); await __cNap(__cDry ? 60 : 600); const t = d.getElementById('cdText'); if (!t) return;"
             " for (const c of '前高在這裡'){ t.value += c; if (!__cDry) await __cNap(180); } if (!__cDry) await __cNap(700); t.dispatchEvent(new o.W.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));",
             "文字：點一下要寫的地方，直接打字，按Enter。", "文字：點一下 → 打字 → Enter"),
        draw("const n = Math.round((p.lo[0] + q.lo[0]) / 2), v = p.lo[1] + (q.lo[1] - p.lo[1]) * (n - p.lo[0]) / (q.lo[0] - p.lo[0]); __cTap([n, v]); const nap = (ms) => __cNap(__cDry ? 0 : ms); await nap(1800);"
             " await __cDrag(q.lo, [q.lo[0] - 12, q.lo[1] * 1.12], 1500); if (__cDry) return; await nap(2600); const b = document.querySelector('.cd-panel-in:not([hidden]) [data-cd-del]'); if (b) b.click();",
             "要改，點一下那條線就選取：拖圓點改端點，拖線整條搬。不要了，按刪除，或鍵盤的Delete。", "點一下線＝選取；拖圓點改、按 Delete 刪",
             before=LOWS + "await __cDraw('trend', p.lo, q.lo); __cUnsel();"),
        {"say": "線會記住，每一檔分開；分鐘一組，日、週、月另外一組。最下面這顆，把這一檔現在這一組的線一次清掉，會先問一次。手機和iPad不能選取、改線。", "cap": "清除這檔我畫的線；線會記住，每一檔分開",
         "eval": "(async () => { __cWipe(); " + LOWS + "await __cDraw('trend', p.lo, q.lo); await __cDraw('hline', q.hi); __cUnsel(); })()",
         "pick": "document.querySelector('.cd-panel-in:not([hidden]) [data-cd-clear]')", "settle": 1200},
    ],
}


# ── 籌碼副圖 ──
def sub_open(kind: str) -> str:
    """點某一格副圖左上角的名稱，打開選單。"""
    return f"(__cIn('{SLOT}[data-subp=\"{kind}\"] .subp-name') || __cIn('{SLOT} .subp-name')).click()"


def sub_pick(kind: str) -> str:
    return f"__cD().querySelector('#subpPop button[data-k=\"{kind}\"]')"


def sub_box(kind: str) -> str:
    return f"(() => {{ const c = __cIn('{SLOT}[data-subp=\"{kind}\"]'); return c ? [c.parentElement] : null; }})()"


def swap(old: str, new: str, say: str, cap: str, **kw) -> dict:
    """把 old 那一格換成 new，紅框框那一格。"""
    return {"say": say, "cap": cap, "eval": sub_open(old), "clickPick": sub_pick(new), "pick": sub_box(new), "settle": 3000, **kw}


CHIP = {
    "key": "chart-chip", "title": "籌碼副圖：主力集中度、燈號、連買", **BASE,
    "scenes": [
        {"say": "籌碼看K線圖下面的副圖。先打開日線，按3M，看最近三個月比較清楚。副圖左上角寫著名稱，點一下名稱，就能換成別的。", "cap": "副圖左上角的名稱：點一下就能換",
         "eval": "(async () => { " + CLOSE_ALL + "; await __cOpen('2603'); __cRange('3M'); })()", "pick": f"[...__cD().querySelectorAll('{SLOT}')].filter((e) => e.getClientRects().length)", "settle": 2500},
        {"say": "選單分籌碼、指標兩組。滑鼠停在名稱上，會寫怎麼算。先選主力集中度。", "cap": "選單分兩組：籌碼、指標",
         "eval": sub_open("bm"), "pick": "__cEl('#subpPop:not([hidden])')", "settle": 1200},
        {"say": "主力集中度，是最近十天、二十天、五十天，主力買賣超合計佔成交量幾趴。橘線十天、紫線二十天、藍線五十天，天數長的，資料存得還不夠久，線會比較短。零線上面是買，下面是賣。", "cap": "主力集中度：橘 10 日、紫 20 日、藍 50 日",
         "clickPick": sub_pick("cc3"), "pick": sub_box("cc3"), "settle": 3500},
        swap("cc3", "ccl", "集中度燈號，把它變成五排點。前三排是短、中、長期：超過百分之十，亮紅、紫、桃紅；低於負百分之十，亮綠、藍、黑。後兩排看三條有沒有排好、有沒有一起往上。",
             "集中度燈號：短、中、長期、排列、同步"),
        swap("ccl", "sigc", "主力籌碼訊號，數當天成立幾個。主力、外資、投信、融資各看三條：買超、連買三天、買超佔成交量百分之五以上，最多十二個。紅柱往上是買，綠柱往下是賣。", "主力籌碼訊號：一天最多 12 個，紅買、綠賣"),
        swap("sigc", "runm", "籌碼連買標記，由上到下是主力、外資、投信、融資。連買滿三天亮淺紅，滿五天變深紅；連賣是淺綠、深綠；中斷就不亮。", "籌碼連買標記：滿 3 天淺色、滿 5 天深色"),
        swap("runm", "twr", "指標那一組，再講兩種。寶塔線：收盤過前三根最高的收盤翻紅，破前三根最低的收盤翻綠；名稱旁邊會寫下一根的翻色價。", "寶塔線：過前 3 根收盤翻紅、破了翻綠"),
        {"say": "九尾狐看趨勢強不強。黃柱往上偏多，藍柱往下偏空；灰線越高，趨勢越強；上面的點越多排，力道越在增強。最下面的紅箭頭是雙助漲，黑箭頭是雙助跌。", "cap": "九尾狐：黃柱多、藍柱空；灰線越高越強",
         "pick": sub_box("fox3"), "settle": 800},
        {"say": "大盤也看得到。打開加權或櫃買指數的日線，選單換成指數用的，第一個就是主力進出：整個市場的主力那天買超、賣超幾億元，紫線是累計。外資現貨買賣超也在這裡。", "cap": "加權、櫃買日線：主力進出、外資現貨（億元）",
         "eval": "(async () => { xqbSetPane(0, 'IDX_TAIEX', '加權指數'); const ok = () => { const o = __cG(); return !!o && o.cc.code === 'IDX_TAIEX' && o.cc.bars.length > 0 && !o.cc.loadingToken; }; await __cNap(1500); for (let k = 0; k < 40 && !ok(); k++) await __cNap(400); __cRange('3M'); await __cNap(1500); " + sub_open("twr") + "; })()",
         "clickPick": sub_pick("ixf"), "pick": "['ixp', 'ixf'].map((k) => __cIn('" + SLOT + "[data-subp=\"' + k + '\"]')).filter(Boolean).map((c) => c.parentElement)", "settle": 3000},
        {"say": "這幾種籌碼一天一筆，日線、週線、月線才有，當天的要等晚上才會到齊。這些只是符合條件，不是買賣指令。", "cap": "這幾種一天一筆：日、週、月線才有，晚上到齊",
         "pick": "__cEl('#cmSegTf')", "settle": 600},
    ],
}

# ── K 線圖設定 ──
RIGHT = "__cPlot(0.45, 0, 1, 1)"   # 設定視窗開在左半邊，右半邊的主圖還看得到


def cset(k: str, v: str) -> str:
    return f"__cIn('#maControls [data-cset=\"{k}\"][data-v=\"{v}\"]').click();"


def tick(k: str) -> str:
    return f"__cIn('#maControls input[data-kind=\"cset-{k}\"]').click();"


TOP = f"(() => {{ const e = __cIn('#maControls .cset'); return e ? [e, {RIGHT}].filter(Boolean) : null; }})()"   # 設定最上面那一塊，跟右邊的主圖一起框
SCROLL = "const box = __cD().getElementById('maControls'); "
EXDIV = ("const o = __cG(), c = o.cc, i = c.bars.findIndex((b) => +new Date(b.ts) >= Date.UTC(2026, 5, 17));"   # 長榮 2026/6/17 除息：把那一天移到設定視窗右邊看得到的地方
         " if (i > 60){ c.viewCount = 90; c.viewStart = i - 62; o.W.eval('redrawAll()'); }")


def show(js: str, before: str = "") -> str:
    """before 先做（剪掉的時間），旁白開始再做 js。"""
    return "(async () => { const nap = (ms) => __cNap(__cDry ? 0 : ms); " + before + " __cWhen(async () => { " + js + " }); })()"


CSET = {
    "key": "chart-set", "title": "K 線圖設定", **BASE,
    "scenes": [
        {"say": "打開K線圖，例如長榮。圖上面紫色按鈕是換版本，旁邊這顆設定，可以改K棒、價格和各種線。", "cap": "紫色按鈕換版本，旁邊是「⚙ 設定」",
         "eval": "(async () => { " + CLOSE_ALL + "; await __cOpen('2603'); })()", "pick": "__cEls('#maLegend [data-kit-ver]', '#maLegend [data-kit-settings]')", "settle": 2500},
        {"say": "按下去，最上面這幾列最常用：主圖K線、價格、兩種很長期的線，還有全部恢復預設。", "cap": "最上面：主圖 K 線、價格、長期的線、恢復預設",
         "clickPick": "__cIn('#maLegend [data-kit-settings]')", "pick": "__cEl('#maControls .cset')", "settle": 1500},
        {"say": "主圖K線有四種。傳統K線，是真正的開高低收。寶塔線，是收盤到收盤的方塊，紅的偏多、綠的偏空。美國線，左邊短橫是開盤，右邊是收盤。平均K線把每根平均過，看趨勢比較清楚，但不是真的成交價；樓梯版一開始就是這種。",
         "cap": "主圖 K 線：傳統、平均、寶塔、美國線，點了就換",
         "eval": show("await nap(1500); " + cset("bar", "candle") + " if (__cDry) return; await nap(5500); " + cset("bar", "tower") + " await nap(6500); " + cset("bar", "ohlc") + " await nap(5500); " + cset("bar", "ha")),
         "pick": TOP},
        {"say": "價格可以選原始值或還原值。原始值是當時真的成交的價格，像長榮六月除息那天，就往下跳空；還原值把股利扣回去，前後接得起來，均線才不會歪。日線、週線、月線一起換，分鐘另外記。",
         "cap": "原始值：除權息會跳空；還原值：前後接起來",
         "eval": show("await nap(3500); " + cset("adj", "0") + " if (__cDry) return; await nap(8000); " + cset("adj", "1"), cset("bar", "candle") + EXDIV + " await __cNap(900);"),
         "pick": TOP},
        {"say": "二百四十日三層布林，打勾才會畫。中間是二百四十根均線，上下各三條：紫色一點五倍，紅色兩倍，深灰色三倍標準差，看長期漲到多高、跌到多低。",
         "cap": "240 日三層布林：紫 1.5、紅 2、深灰 3 倍",
         "eval": show("await nap(1500); " + tick("b240"), "if (__cIn('#maControls [data-cset=\"adj\"][data-v=\"1\"]').getAttribute('aria-pressed') !== 'true'){ " + cset("adj", "1") + " await __cNap(4000); } " + cset("bar", "ha") + " __cG().W.eval('currentChart.viewCount = null; currentChart.viewStart = 0; redrawAll()'); await __cNap(900);"),
         "pick": TOP},
        {"say": "EMA五百，是五百根的指數均線，紅色點線，看很長的趨勢。線離現價太遠，會跑到圖外面，看不到是正常的。",
         "cap": "EMA 500：紅色點線，看很長的趨勢",
         "eval": show("await nap(1500); " + tick("ema500"), tick("b240") + " await __cNap(2500);"),
         "pick": TOP},
        {"say": "再往下，均線可以改週期、顏色、粗細；其他的線和記號，打勾就畫，拿掉勾就不畫。想看才勾，圖才不會亂。", "cap": "下面：均線改週期、顏色；其他打勾就畫",
         "eval": show(SCROLL + "for (let k = 0; k < 260; k++){ if (__cDry && k > 5) break; box.scrollTop += __cDry ? 60 : 3; await nap(40); }",
                      "const e = __cIn('#maControls input[data-kind=\"cset-ema500\"]'); if (e.checked) e.click(); await __cNap(2500); " + SCROLL + "box.scrollTop = 300;"), "pick": "__cEl('#maControls')"},
        {"say": "改亂了，按全部恢復預設，會先問。只恢復現在這一版，畫線和自選股不會動；後悔了，這裡會多一顆復原剛剛那一次。", "cap": "全部恢復預設：先問一次，後悔可以復原",
         "eval": show("await nap(6500); if (__cDry) return; __cIn('#maControls [data-cset=\"reset-yes\"]').click();", SCROLL + "box.scrollTop = 0; __cIn('#maControls [data-cset=\"reset\"]').click(); await __cNap(500); box.scrollTop = 0;"),
         "pick": "__cEl('#maControls .cset-ask')"},
        {"say": "改好了，點設定視窗外面，或按右上角的叉叉，就收起來，下次打開還在。", "cap": "✕ 關掉；改過的會記住",
         "eval": "(() => { const b = __cIn('#maControls [data-cset=\"reset-no\"]'); if (b) b.click(); })()", "pick": "__cEl('[data-set-close]')", "settle": 1200},
    ],
}

# ── 個股資訊、標題列的標籤、借券副圖 ──
POP = "document.getElementById('sinfPop')"


def sec(*keys: str) -> str:
    """小視窗裡的某幾塊（先捲到那裡再框）"""
    q = ", ".join(f'[data-sinf-sec="{k}"]' for k in keys)
    return f"(() => {{ const a = [...document.querySelectorAll('#sinfPop :is({q})')]; return a.length ? a : null; }})()"


def to_sec(key: str) -> str:
    """小視窗慢慢捲到某一塊（旁白開始才捲，看得到它在動）"""
    return (f"(() => {{ const b = document.querySelector('#sinfPop .sinf-b'), s = b.querySelector('[data-sinf-sec=\"{key}\"]'); if (!s) return;"
            " const a = b.scrollTop, to = a + s.getBoundingClientRect().top - b.getBoundingClientRect().top - 4; let i = 0; const f = () => { i += 1; const k = i / 24; b.scrollTop = a + (to - a) * k * k * (3 - 2 * k); if (i < 24) setTimeout(f, 25); }; f(); })()")


RUN_TAGS = ("(() => { const a = [...__cD().querySelectorAll('#regStrip .rt-t')].filter((e) => e.getClientRects().length && /連\\d+(天燈|地燈|爆量)/.test(e.textContent)); return a.length ? a : null; })()")
LEND_VIEW = "const o = __cG(), c = o.cc; c.viewCount = 20; c.viewStart = c.bars.length - 20; o.W.eval('redrawAll()');"
INFO = {
    "key": "stock-info", "title": "個股資訊、標題列標籤、借券副圖", **BASE,
    "scenes": [
        {"say": "想一次看完一檔股票的資料，就用個股資訊。選股頁的按鈕，在左邊股名旁邊。", "cap": "選股頁：股名旁邊的「個股資訊」",
         "eval": "(async () => { " + CLOSE_ALL + "; spkOpen(); await __cNap(9000); spkFindGo('2330', '台積電'); await __cNap(7000); })()", "pick": "[...document.querySelectorAll('.sinf-pb')].filter((e) => e.getClientRects().length)", "settle": 1500},
        {"say": "K線圖上面那排也有：營收卡右邊，綠色這一顆。只有電腦版的個股才有，ETF、期貨、指數沒有。", "cap": "K 線圖：「營收卡」右邊綠色的「個股資訊」",
         "eval": "(async () => { spkClose(); await __cNap(1500); await __cOpen('2330'); })()", "pick": "__cEl('.sinf-btn')", "settle": 2500},
        {"say": "按一下，跳出小視窗。最上面是估值：本益比、股價淨值比、殖利率，還有最近四季每股賺多少。", "cap": "按一下打開：最上面是估值與獲利",
         "eval": "(async () => { __cIn('.sinf-btn').click(); for (let i = 0; i < 40 && !document.querySelector('#sinfPop [data-sinf-sec=\"rev\"]'); i++) await __cNap(400); })()", "pick": f"[document.querySelector('#sinfPop .sinf-h'), document.querySelector('#sinfPop [data-sinf-sec=\"val\"]')]", "settle": 2500},
        {"say": "再來是月營收：深藍色是最新一個月，金黃色是去年同一個月，底下小柱是年增率。下面的表，列最近十二個月。", "cap": "月營收：深藍＝最新、金黃＝去年同月",
         "pick": sec("rev"), "settle": 900},
        {"say": "往下捲，是股票期貨的報價，還有哪幾檔主動式ETF持有、各幾張。有發可轉債的，也會列出來。", "cap": "往下：股期報價、主動式 ETF 持有",
         "pick": f"{POP}", "settle": 900, "mouse": [["wait", 700], ["js", to_sec("fut")]]},
        {"say": "再來是權證幾檔、內部人持股、公司資料。這一檔沒有的就不列，最下面會寫沒有哪些。", "cap": "權證、內部人持股、公司資料",
         "pick": f"{POP}", "settle": 900, "mouse": [["wait", 700], ["js", to_sec("war")]]},
        {"say": "抓著綠色標題，可以拖到不擋圖的地方。這張圖換股票，小視窗也跟著換。", "cap": "抓綠色標題可以拖；換股票會跟著換",
         "eval": "document.querySelector('#sinfPop .sinf-b').scrollTop = 0", "settle": 900,
         "mouse": [["wait", 500], ["move", "(() => { const r = document.querySelector('#sinfPop .sinf-h').getBoundingClientRect(); return [r.left + 210, r.top + 20]; })()", 14], ["down"], ["move", "[700, 210]", 40], ["up"], ["wait", 1500],
                   ["js", "(() => { const i = document.querySelector('#xqbGrid [data-xqb-input=\"0\"]'); i.value = '2603'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()"], ["wait", 3500]]},
        {"say": "不看了，按右上角的叉叉，或鍵盤的Esc，就關掉。", "cap": "✕ 或 Esc 關掉",
         "pick": "document.querySelector('#sinfPop [data-sinf-x]')", "settle": 1500,
         "mouse": [["wait", 2200], ["move", "document.querySelector('#sinfPop [data-sinf-x]')", 14], ["shot"], ["down"], ["up"], ["js", "(() => { const b = document.getElementById('tutBox'); if (b) b.remove(); })()"]]},
        {"say": "K線圖的標題列，也多了標籤：權證幾檔、主動ETF幾檔，有可轉債的會多一顆。按下去，就打開那一塊。", "cap": "標題列標籤：權證、可轉債、主動ETF，按下去看明細",
         "eval": "(() => { try { sinfClose(); localStorage.removeItem('sinfPos'); SINF.pos = null; } catch (_) {} __cOff(); })()",
         "pick": "[...__cD().querySelectorAll('#regStrip .sinf-p')].filter((e) => e.getClientRects().length)", "settle": 2500,
         "mouse": [["wait", 6800], ["move", "__cIn('#regStrip .sinf-p[data-sinf=\"war\"]')", 14], ["shot"], ["down"], ["up"], ["js", "document.getElementById('tutBox')?.remove()"], ["wait", 900],
                   ["js", "(() => { const r = document.querySelector('#sinfPop [data-sinf-sec=\"war\"]').getBoundingClientRect(), b = document.createElement('div'); b.id = 'tutBox'; Object.assign(b.style, { left: r.left - 8 + 'px', top: r.top - 8 + 'px', width: r.width + 16 + 'px', height: r.height + 16 + 'px' }); document.body.appendChild(b); })()"], ["wait", 900]]},
        {"say": "左邊的連幾天燈，是連續幾根K棒都亮天燈；連幾爆量，是連續幾根都爆量。紅底多方，綠底空方。", "cap": "連N天燈、連N爆量：紅底多方、綠底空方",
         "eval": "(() => { try { sinfClose(); } catch (_) {} __cOff(); })()", "settle": 1500,
         "pick": RUN_TAGS},
        {"say": "最後是借券。點副圖左上角的名稱，選籌碼那一組的借券。", "cap": "副圖名稱 → 籌碼 → 借券",
         "eval": "(() => { " + LEND_VIEW + " })(); " + sub_open("bm"), "settle": 1500, "pick": "__cEl('#subpPop:not([hidden])')",
         "mouse": [["wait", 4200], ["move", sub_pick("lend"), 16], ["shot"], ["wait", 500], ["down"], ["up"], ["js", "(() => { const b = document.getElementById('tutBox'); if (b) b.remove(); })()"]]},
        {"say": "藍線是借股票來放空、還沒還的張數；柱子是比前一天多或少幾張，紅色增加，綠色減少。一直增加，放空的人變多；一直減少，是在還券。", "cap": "藍線＝還沒還的張數；紅柱增加、綠柱減少",
         "eval": "(() => { __cOff(); if (!__cIn('" + SLOT + "[data-subp=\"lend\"]')){ " + sub_open("bm") + "; " + sub_pick("lend") + ".click(); } })()", "pick": sub_box("lend"), "settle": 2000},
        {"say": "借券當天的要等晚上，日線、週線、月線才有。這些都是參考資料，不是買賣指令。", "cap": "借券：當天的晚上才有；日、週、月線才看得到",
         "pick": sub_box("lend"), "settle": 600},
    ],
}

VIDEOS_CHARTNEW = [REF, DRAW, CHIP, CSET, INFO]
