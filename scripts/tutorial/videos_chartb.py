"""K 線圖的兩支影片：副圖怎麼換、圖上的記號（2026-12-25 使用者：新做的功能文字、影片兩種教學都要）。

點股票開的是「看盤版面」1×1：K 線圖在 #xqbGrid 的 iframe 裡（不是 #chartWindows 的浮動視窗），
record.js 的 __tutIn／__tutBoxIn 找不到它，所以這裡自己寫找元素、框元素的小函式。
"""
import json

SEC = "K線圖"
FR = "document.querySelector('#xqbGrid iframe')"
DOC = f"(({FR} || {{}}).contentDocument || document)"
CLOSE = ("document.querySelectorAll('.chips-modal').forEach((m) => { m.hidden = true; }); try { closeSignalCenter(); } catch (_) {}"
         " try { closeGroupDetail(); } catch (_) {} try { closeXqBoard(); } catch (_) {} window.scrollTo(0, 0)")
SLOT = ".slot-on:not([hidden])"   # 現在看得到的副圖格子（收起來的格子裡還留著舊標籤，不能框到）
DAILY = '#chartTabs .chart-tab[data-tf="daily"]'
MIN = "#cmMinBtn"   # 2026-12-31：日線、週線、月線是三顆，分鐘收在「分鐘 ▾」的下拉裡
M5 = '#cmMinPop [data-mtf="m5"]'
VP = [1600, 900]   # 跟其他 K 線圖影片一樣大：1440×810 的格子太矮，標題列和範圍鈕會縮成小的


def el(sel: str) -> str:
    """K 線圖裡的一個元素（clickPick 點它用）。"""
    return f"{DOC}.querySelector({json.dumps(sel, ensure_ascii=False)})"


def box(*sels: str) -> str:
    """框 K 線圖裡的元素：照順序找，第一個看得到的就框（同一個選擇器有好幾個就全部包起來），都沒有就框整張圖。"""
    return ("(() => { const f = " + FR + ", d = f && f.contentDocument; if (!d) return f; for (const s of " + json.dumps(sels, ensure_ascii=False) + ")"
            " { const a = [...d.querySelectorAll(s)].filter((e) => e.getClientRects().length); if (a.length) return a; } return f; })()")


def area(js: str) -> str:
    """框主圖裡的一塊：js 回傳 [左, 上, 右, 下]（主圖自己的座標），找不到就框整張主圖。
    可以用：w＝圖的視窗、c＝現在這張圖、g＝座標、k＝多空工具的記號、n＝幾根、x(i)＝第 i 根在哪裡、see(i)＝第 i 根看不看得到。"""
    return ("(() => { const f = " + FR + ", w = f && f.contentWindow, d = f && f.contentDocument, v = d && d.getElementById('klineCanvas'); if (!v) return f;"
            " const r = v.getBoundingClientRect(); let q = null;"
            " try { const c = w.eval('currentChart'), g = c.geom, k = w.chartKitData(), n = c.bars.length,"
            " x = (i) => g.padLeft + g.plotW * (i - g.vStart + 0.5) / g.slots, see = (i) => i >= g.vStart && i < n && i - g.vStart < g.slots;"
            " q = (() => { " + js + " })(); } catch (_) {}"
            " if (!q || !q.every(Number.isFinite)) return [v];"
            " const b = { left: r.left + Math.max(0, q[0]), top: r.top + Math.max(0, q[1]), right: r.left + Math.min(r.width, q[2]), bottom: r.top + Math.min(r.height, q[3]) };"
            " return [{ ownerDocument: d, getClientRects: () => [b], getBoundingClientRect: () => b }]; })()")


def open_chart(code: str, after: str = "") -> str:
    """首頁左上角打代號、按放大鏡，等 K 棒畫出來（最多 30 秒，record.js 會等這個 Promise）；after＝接著做的事。"""
    return ("(async () => { const i = document.getElementById('stockSearchInput'); i.value = '" + code + "'; document.getElementById('stockSearchGoBtn').click();"
            " const ok = () => { try { const c = " + FR + ".contentWindow.eval('currentChart'); return !!(c.bars && c.bars.length && c.geom && !c.loadingToken); } catch (_) { return false; } };"
            " await new Promise((r) => setTimeout(r, 2500)); for (let k = 0; k < 70 && !ok(); k++) await new Promise((r) => setTimeout(r, 400)); try { " + after + " } catch (_) {} })()")


def chip(kind: str, sub: str = "") -> str:
    """某一種副圖左上角的標籤（sub＝標籤裡的哪一顆）。"""
    return f'{SLOT} > .subp-chip[data-subp="{kind}"]' + (" " + sub if sub else "")


def slot(kind: str) -> str:
    """框某一種副圖整格。"""
    return ("(() => { const d = " + DOC + ", c = d.querySelector(" + json.dumps(chip(kind)) + "); return c ? [c.parentElement] : [...d.querySelectorAll('" + SLOT + "')]; })()")


def menu(kind: str, then: str = "") -> str:
    """打開某一種副圖的選單。"""
    return "(() => { const d = " + DOC + ", b = d.querySelector(" + json.dumps(chip(kind, ".subp-name")) + "); if (b) b.click(); " + then + " })()"


def ring(kind: str) -> str:
    """框畫面裡最新的「爆」或「5」圈（連那根 K 棒一起）：往上、往下各找最近一個，離 40 根以內就兩個一起框，不然只框最新那個。"""
    has = "k.five && k.five[i]" if kind == "five" else "!(k.five && k.five[i]) && k.boom && k.boom[i]"
    return area("const hit = {}; for (let i = n - 1; i >= g.vStart; i--) { const s = see(i) ? Math.sign(" + has + " || 0) : 0; if (s && hit[s] === undefined) hit[s] = i; }"
                " const a = [1, -1].filter((s) => hit[s] !== undefined).sort((p, q) => hit[q] - hit[p]); if (!a.length) return null;"
                " const m = a.filter((s) => hit[a[0]] - hit[s] <= 40).map((s) => { const i = hit[s]; return [x(i) - 32, g.yAt(k.H[i]) - (s > 0 ? 34 : 14), x(i) + 32, g.yAt(k.L[i]) + (s > 0 ? 14 : 34)]; });"
                " return [Math.min(...m.map((q) => q[0])), Math.min(...m.map((q) => q[1])), Math.max(...m.map((q) => q[2])), Math.max(...m.map((q) => q[3]))];")


ZOOM = "document.querySelector('#xqbGrid [data-xqb-max=\"0\"]').click();"
TO_DAILY = el(DAILY) + ".click();"
PAGE1 = "(() => { const w = " + FR + ".contentWindow; w.eval('subpPg = 0'); })();"   # 副圖翻回第一頁

VIDEOS_CHARTB = [
    {
        "key": "chart-subs", "title": "副圖怎麼換", "section": SEC, "tab": None, "vp": VP,
        "scenes": [
            {"say": "副圖，是K線圖下面那幾格小圖。先在首頁左上角輸入代號，例如二三三零，按Enter。",
             "cap": "首頁左上角打代號 → 開 K 線圖", "eval": CLOSE, "target": "header .stock-search-bar", "settle": 1200},
            {"say": "這幾格就是副圖，左上角寫著名稱。每張圖一打開，就是八格。",
             "cap": "每張 K 線圖都有 8 格副圖，左上角是名稱", "eval": open_chart("2330"), "pick": box(SLOT), "settle": 2500},
            {"say": "圖比較矮，一次放不下的時候，中間這一條會寫副圖一到幾。按往下的三角形，就換下面幾格來看。",
             "cap": "放不下時：按 ▼ 換下面幾格", "clickPick": el("#chartModalInner > .subp-add.pg [data-subp-pg='1']"), "pick": box("#chartModalInner > .subp-add.pg", SLOT), "settle": 1800},
            {"say": "按放大，再按日線。外資、投信、融資，一天只有一筆，日線、週線、月線才有。",
             "cap": "切到日線：一天一筆的資料才有", "eval": PAGE1 + ZOOM, "clickPick": el(DAILY), "pick": box(DAILY), "settle": 6000},
            {"say": "點一下名稱，選單就打開，分成籌碼和指標兩組。",
             "cap": "點名稱開選單：籌碼、指標兩組", "clickPick": el(f'{SLOT} > .subp-chip[data-subp="stM"] .subp-name') + " || [..." + DOC + ".querySelectorAll('" + SLOT + " > .subp-chip .subp-name')].pop()",
             "pick": box("#subpPop:not([hidden])"), "settle": 1200},
            {"say": "選主力買賣超。紅柱往上是買超，綠柱往下是賣超，晚上七點多才有當天的。紫線是累計，線往上，就是一路買進來。",
             "cap": "主力買賣超：紅＝買超、綠＝賣超；紫線＝累計", "clickPick": el('#subpPop button[data-k="bm"]'), "pick": slot("bm"), "settle": 3500},
            {"say": "換成連買天數外資。連續買超幾天，紅柱就往上長幾格；連續賣超幾天，綠柱就往下長幾格；中斷就歸零。",
             "cap": "連買天數：紅柱往上連買、綠柱往下連賣", "eval": menu("fox3"), "clickPick": el('#subpPop button[data-k="stF"]'), "pick": slot("stF"), "settle": 1800},
            {"say": "千張大戶，是一千張以上的大股東，合計佔幾趴。紅柱是比上次多，綠柱是比上次少，每週五結算。",
             "cap": "千張大戶：橘線＝持股比例，每週五結算", "eval": menu("bm"), "clickPick": el('#subpPop button[data-k="lot"]'), "pick": slot("lot"), "settle": 1800},
            {"say": "名稱旁邊的三角形，可以把這一格往上移、往下移；叉叉是關掉。選到已經在別格的，兩格會對調。",
             "cap": "▲ 上移、▼ 下移、✕ 關掉", "clickPick": el(chip("lot", '[data-subp-mv="-1"]')), "pick": box(chip("lot")), "settle": 1500},
            {"say": "關掉一格以後，最下面那一格會多一顆藍色的加號，按一下就再加一格。",
             "cap": "不到 8 格：最下面那格按藍色 ＋ 再加一格", "clickPick": el(chip("lot", "[data-subp-x]")), "pick": box(f"{SLOT} > .subp-chip [data-subp-plus]:not([hidden])", SLOT), "settle": 1800},
            {"say": "排好的會記住，換別檔也一樣；日線和分K分開記。手機和iPad也是八格，到設定最上面按選副圖。",
             "cap": "分K 沒有的標灰；排好的會記住",
             "eval": "(() => { const d = " + DOC + ", w = " + FR + ".contentWindow; w.subpPickClose(); d.querySelector('" + MIN + "').click(); d.querySelector(" + json.dumps(M5) + ").click();"
                     " setTimeout(() => { const b = [...d.querySelectorAll('" + SLOT + " > .subp-chip .subp-name')].pop(); if (b) b.click(); }, 6000); })()",
             "pick": box("#subpPop:not([hidden])", SLOT), "settle": 7500},
        ],
    },
    {
        "key": "chart-marks", "title": "圖上的記號怎麼看", "section": SEC, "tab": None, "vp": VP,
        "scenes": [
            {"say": "先在首頁左上角輸入代號，例如二六零三，按Enter，打開K線圖。",
             "cap": "首頁左上角打代號 → 開 K 線圖", "eval": CLOSE, "target": "header .stock-search-bar", "settle": 1200},
            {"say": "按放大，再按日線。先講布林版的記號：按紫色的版本按鈕，換成布林版。",
             "cap": "放大 → 日線 → 紫色按鈕換成布林版", "eval": open_chart("2603", ZOOM + " " + TO_DAILY + " await new Promise((r) => setTimeout(r, 6000));"),
             "clickPick": el("#maLegend [data-kit-ver]"), "pick": box("#xqCtxMenu:not([hidden])", "#maLegend [data-kit-ver]"), "settle": 1200},
            {"say": "時間軸下面的三角形是扣底。小顆是往前數五根，大顆是二十根，旁邊寫那一根的收盤價。現在的收盤比它高，那條均線今天就往上；比它低，就往下。",
             "cap": "▲ 扣底：往前數 5 根、20 根",
             "clickPick": "[..." + DOC + ".querySelectorAll('#xqCtxMenu button')].find((b) => b.textContent.includes('布林版'))", "settle": 7000,
             "pick": area("const p = w.chartDeductMarks(c.bars).filter((m) => see(m.idx)).map((m) => x(m.idx)); return p.length ? [Math.min(...p) - 100, g.cssH - 44, Math.max(...p) + 100, g.cssH] : [0, g.cssH - 44, g.cssW * 0.4, g.cssH];")},
            {"say": "兩次跌到差不多的低點，就先用紅線畫出W底。收盤站上頸線才算成立，跌破第二個低點就作廢；藍線的M頭剛好相反。日線真的成立的，W底大約三到四成，M頭四到五成，當預警就好。",
             "cap": "W 底站上頸線、M 頭跌破頸線，才算成立",
             "pick": area("const m = w.bbwModel(), a = m.wmPend.concat(m.wm.slice().reverse()).find((e) => see(e.a) && see(e.b)); if (!a) return null;"
                          " const z = Math.min(n - 1, (a.i || a.b) + 6); let t = Infinity, b = -Infinity; for (let i = a.a; i <= z; i++) { t = Math.min(t, g.yAt(+c.bars[i].high)); b = Math.max(b, g.yAt(+c.bars[i].low)); }"
                          " return [x(a.a) - 40, t - 46, x(z) + 40, b + 46];")},
            {"say": "黑色粗線是最小阻力線。右邊寫價位：上方、下方關鍵點，是前一波的高點和低點，創新高的時候寫前高；收盤站上或跌破會提醒。藍色是參考停損。",
             "cap": "最小阻力線：上方（前高）、下方關鍵點、參考停損",
             "pick": area("const p = c.mrlColPx > 0 ? c.mrlColPx : g.plotW * 0.35; return [g.padLeft + g.plotW - p - 12, g.padTop, g.padLeft + g.plotW + 8, g.padTop + g.plotH];")},
            {"say": "還有爆和五這兩種圈圈，換成蔡老師版來看。",
             "cap": "爆、5：換成蔡老師版來看", "clickPick": el("#maLegend [data-kit-ver]"), "pick": box("#xqCtxMenu:not([hidden])", "#maLegend [data-kit-ver]"), "settle": 1200},
            {"say": "爆，是帶量衝出去，量比最近五根平均大。紅K往上衝，紅色的爆在上面；黑K往下殺，藍色的爆在下面。樓梯版的爆，算法不一樣。",
             "cap": "爆：帶量往上衝紅色、往下殺藍色",
             "clickPick": "[..." + DOC + ".querySelectorAll('#xqCtxMenu button')].find((b) => b.textContent.includes('蔡老師版'))", "pick": ring("boom"), "settle": 7000},
            {"say": "五，看前五根。收盤突破前五根最高價，紅色的五在上面；收盤跌破前五根最低價，黑色的五在下面。同方向只標第一次。",
             "cap": "5：突破前 5 根高點紅、跌破低點黑", "pick": ring("five")},
            {"say": "在設定勾波段壓力支撐線：紫線是壓力，粉紅線是支撐。收盤站上壓力標B，跌破支撐標S。",
             "cap": "紫線＝壓力、粉紅線＝支撐",
             "eval": "(() => { const d = " + DOC + ", s = () => d.querySelector('#maLegend [data-kit-settings]').click(); s(); const b = d.querySelector('#maControls input[data-kind=\"kit-sr\"]'); if (b && !b.checked) b.click(); s(); })()",
             "pick": box("#klineCanvas"), "settle": 1800},
            {"say": "換回樓梯版，切到五分K。黑色粗虛線是每天開盤第一根；紫線是最近一天的十點半。九零五高、九零五低，是最近一天第一根的高低。記號只代表符合條件，不是買賣指令。",
             "cap": "5 分K：開盤虛線、10:30 紫線、905 高低", "eval": "(async () => { const nap = (ms) => new Promise((r) => setTimeout(r, ms)); " + el("#maLegend [data-kit-ver]") + ".click(); await nap(400);"
                     " [..." + DOC + ".querySelectorAll('#xqCtxMenu button')].find((b) => b.textContent.includes('樓梯版')).click(); await nap(6000); " + el(MIN) + ".click(); })()", "clickPick": el(M5),
             "pick": area("const day = (i) => new Date(c.bars[i].ts).toDateString(); let a = n - 1; while (a > 0 && day(a - 1) === day(n - 1)) a--; const z = Math.min(n - 1, a + 17); return see(z) ? [x(Math.max(a, g.vStart)) - 24, g.padTop, x(z) + 150, g.cssH] : null;"), "settle": 6500},
        ],
    },
]
