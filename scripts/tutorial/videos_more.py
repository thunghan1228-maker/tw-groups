"""營收卡／營收獵股、盤後選股、盤中提醒的影片：2026-12-25 使用者「多一些新的選股…都把它做成影片，還有文字的都要做教學」。

旁白跟文字教學說的一樣。盤中提醒那支不是盤中也能錄：用提醒視窗自己的畫法放示範資料（2330、2603、2313），
只在錄影那一頁的記憶體裡，不寫後端、不叫聲、不發桌面通知；字幕寫「示範」。
"""

MORE = "選股與提醒"
VP = [1440, 810]

# 關掉所有視窗、K 線圖、看盤版面，回到首頁最上面
CLOSE_ALL = (
    "document.querySelectorAll('.chips-modal').forEach((m) => { m.hidden = true; }); try { closeSignalCenter(); } catch (_) {} "
    "try { while (chartWindows.size && closeTopChartWindow()) {} } catch (_) {} try { closeStockChart(); } catch (_) {} "
    "try { const b = document.getElementById('xqBoard'); if (b && !b.hidden) closeXqBoard(); } catch (_) {} window.scrollTo(0, 0)"
)
# 看盤版面先放台積電一格（預設四格會有別的股票），左上那塊直接停在「盤後選股」分頁
INIT_BOARD = (
    "try { localStorage.setItem('xqBoardCfg', JSON.stringify({ layout: '1x1', active: 0, list: 'value', qtab: '%s', "
    "panes: [{ code: '2330', name: '台積電', tf: 'daily' }] })); } catch (_) {}"
)


def in_chart(sel: str) -> str:
    """看盤版面那一格 K 線圖（iframe）裡的元素；沒有就找浮動視窗、主畫面的 K 線圖。"""
    return (
        "(() => { for (const f of document.querySelectorAll('#xqbGrid iframe, #chartWindows iframe')) { try { const e = f.contentDocument.querySelector("
        f"{sel!r}); if (e && e.getClientRects().length) return e; }} catch (_) {{}} }} return document.querySelector({sel!r}); }})()"
    )


def shown(sel: str) -> str:
    return f"[...document.querySelectorAll({sel!r})].filter((e) => e.offsetParent !== null)"


def stk_group(*names: str) -> str:
    """盤後選股的一組策略：組名那一條＋底下的按鈕（好幾個組名＝全部框起來）；先把它捲到畫面中間。"""
    return (
        "(() => { const out = []; const gl = [...document.querySelectorAll('#xqbQuote .xqb-stk-gl')]; "
        f"for (const n of {list(names)!r}) {{ const g = gl.find((e) => e.textContent.includes(n)); if (!g) continue; "
        "out.push(g); for (let e = g.nextElementSibling; e && !e.classList.contains('xqb-stk-gl'); e = e.nextElementSibling) out.push(e); } "
        "if (!out.length) return document.querySelector('#xqbQuote .xqb-stk-strats'); "
        "out[Math.floor(out.length / 2)].scrollIntoView({ block: 'center' }); return out; })()"
    )


def stk_strat(name: str) -> str:
    """點某一條策略。名稱改了就找不到：錄影會記一筆警告（這一段照樣框那一組），不要用別的按鈕代替。"""
    return f"[...document.querySelectorAll('#xqbQuote [data-stk-strat]')].find((e) => e.dataset.stkStrat === {name!r})"


def stk_bar(sel: str) -> str:
    """盤後選股上面那幾排設定：有 sel 這顆按鈕的那一排。"""
    return f"((document.querySelector('#xqbQuote ' + {sel!r}) || document.querySelector('#xqbQuote [data-stk-side]')).closest('.xqb-stk-bar'))"


# 策略按鈕最前面那一組（多方統計、熱門股、當沖率百大、注意股）、按下去換成的那張表
STS_GROUP = (
    "(() => { const b = [...document.querySelectorAll('#xqbQuote [data-sts-open]')], g = b[0] && b[0].previousElementSibling; if (!b.length) return null; "
    "b[0].scrollIntoView({ block: 'center' }); return [g, ...b].filter(Boolean); })()"
)
STS_TABLE = (
    "(() => { const h = document.querySelector('#xqbQuote .sts-bar'); if (!h) return null; const t = document.querySelector('#xqbQuote .xqb-stk-wrap table'); "
    "return t ? [h, t.querySelector('thead'), ...[...t.querySelectorAll('tbody tr')].slice(0, 6)] : [h]; })()"
)
STK_TABLE = (
    "(() => { const t = document.querySelector('#xqbQuote .xqb-stk-tbl'); if (!t) return document.querySelector('#xqbQuote .xqb-stk-strats'); "
    "t.querySelector('thead').scrollIntoView({ block: 'center' }); return [t.querySelector('thead'), ...[...t.querySelectorAll('tbody tr')].slice(0, 6)]; })()"
)

# ---- 盤中提醒：示範視窗 ----
# 先停掉這一頁自己的檢查（盤中錄影才不會有真的提醒插進來），再把示範資料交給提醒視窗的畫法。視窗平常在錄影時是藏起來的，這裡指定顯示、放到畫面中間
DEMO_STOP = (
    "try { mrlSigTick = () => {}; flipSigTick = () => {}; flipSigApply = () => {}; bbSigTick = () => {}; txfMrlTick = () => {}; } catch (_) {} "
    "window.__demoTs = (hm) => Date.parse(new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) + 'T' + hm + ':00+08:00'); "
    "window.__demoPx = (c) => { const q = getStockQuote(c); return q && q.price > 0 ? q.price : c === '2330' ? 1000 : 200; }; "
    "window.__demoTk = (v) => { const t = v >= 1000 ? 5 : v >= 500 ? 1 : v >= 100 ? 0.5 : 0.1; return Math.round(v / t) * t; }; "
    "window.__demoLv = (c, k) => __demoTk(__demoPx(c) * k); "
    "window.__demoPc = (c) => { const q = getStockQuote(c); return q && Number.isFinite(q.changePercent) ? q.changePercent : 0; }; "
    "window.__demoAt = (c, pct) => __demoTk(__demoPx(c) / (1 + __demoPc(c) / 100) * (1 + pct / 100)); "   # 示範的漲跌 % 對應的價格：從昨天收盤算，價格和 % 才對得起來
    "window.__demoOff = () => { for (const id of ['mrlSigBox', 'flipSigBox', 'bbAlertBox']) { const e = document.getElementById(id); if (e) e.remove(); } mrlSigLines = []; FLIPS.lines = []; BBS.alerts = []; }; "
    "window.__demoShow = (id, left, top) => { const go = () => { const e = document.getElementById(id); if (!e) return; e.style.setProperty('display', 'block', 'important'); e.style.transform = 'none'; "
    "e.style.left = Math.max(8, Math.min(left, innerWidth - e.offsetWidth - 8)) + 'px'; e.style.top = top + 'px'; }; go(); setTimeout(go, 200); setTimeout(go, 900); }; void 0"
)
DEMO_MRL = (
    "__demoOff(); mrlSigNotify(["
    "{ key: '2330|D|KU', code: '2330', name: '台積電', kind: 'KU', src: '日線：盤中先看到，收盤才算數', price: __demoPx('2330'), ref: __demoLv('2330', 0.995), ts: __demoTs('10:32') }, "
    "{ key: '2603|M5|HU', code: '2603', name: '長榮', kind: 'HU', src: '5 分K：這根收完就算數', price: __demoPx('2603'), ref: __demoLv('2603', 1.006), ts: __demoTs('10:20') }, "
    "{ key: '2330|M5|FU', code: '2330', name: '台積電', kind: 'FU', src: '5 分K：這根收完就算數', price: __demoPx('2330'), ref: __demoLv('2330', 1.005), ts: __demoTs('10:05') }"
    "], true); __demoShow('mrlSigBox', 260, 240)"
)
DEMO_FLIP = (
    "__demoOff(); FLIPS.rows = []; FLIPS.market = null; FLIPS.mktCut = 0; FLIPS.phase = 'intraday'; FLIPS.day = twTodayStr(); flipSigNotify(["
    "{ code: '2330', name: '台積電', kind: 'flipUp', status: 'live', firstTs: __demoTs('10:41'), price: __demoPx('2330'), liquid: true }, "
    "{ code: '2603', name: '長榮', kind: 'firstDn', status: 'live', firstTs: __demoTs('10:26'), price: __demoPx('2603'), liquid: true }"
    "], [], true); __demoShow('flipSigBox', 430, 220)"
)
DEMO_BB = (
    "__demoOff(); bbAlertShow(["
    "{ code: '2330', name: '台積電', kind: 'UD', barTs: __demoTs('10:50'), price: __demoPx('2330'), regime: 'bull', out: true }, "
    "{ code: '2603', name: '長榮', kind: 'U5F2S', barTs: __demoTs('10:35'), price: __demoPx('2603'), regime: 'range' }"
    "]); __demoShow('bbAlertBox', 430, 220)"
)
# 選股頁那三個跳窗：停掉這一頁自己的檢查，放三檔示範資料，用跳窗自己的畫法畫（週轉率、漲跌也是示範的數字，畫完就把真的報價換回來）
DEMO_PICK_STOP = (
    "spxFeed = () => {}; estKick = () => {}; fppTick = () => {}; FPP.data = null; fppDraw(); "
    "window.__demoSpx = (list, q) => { EST.show = null; estDraw(); FPP.man = false; FPP.data = null; fppDraw(); const a = BND.now; SPX.now = 38500; SPX.rows = list; "
    "BND.now = { rows: new Map(Object.entries(q)) }; try { spxDraw(); } finally { BND.now = a; } __demoShow('spkXpop', 150, 250); }; "
    "window.__demoFpp = (rows) => { SPX.rows = []; spxDraw(); EST.show = null; estDraw(); FPP.man = true; FPP.got = null; fppTake({ date: twTodayStr(), asOf: '10:41:40', rows }); __demoShow('spkFpop', 150, 250); }"
)
DEMO_X = (
    "(() => { const r = (code, at, xs, xt, xn, xl, pct) => { const xp = __demoAt(code, pct); return { code, at, xs, xt, xp, xn, xl, xa: Math.round(xl * xp / 10) }; }; "
    "__demoSpx([r('2330', 38480, -1, '10:41:20', 14, 96, -0.45), r('2603', 38431, 1, '10:40:31', 17, 468, 1.2)], { 2330: { pct: -0.45 }, 2603: { pct: 1.2 } }); })()"
)
DEMO_TURN = (   # 四種各一列；最上面那一列剛跳出來，底色是淡黃的。跳出時的價格跟現在差一點，看得出是兩個數字
    "(() => { const r = (code, name, k, t, c, o) => Object.assign({ key: code + k, code, name, k, t, late: false, px: __demoTk(__demoAt(code, o.pct) * c), on: true, now: __demoAt(code, o.pct), pct: null, vol: null, tr: null, v1: null, p1: null }, o); "
    "__demoFpp([r('2313', '華通', 'f', '10:41:30', 0.996, { pct: 5.3, tr: 11.8, vol: 141000, v1: 52000, p1: 1.1 }), r('2330', '台積電', 'u', '10:32:10', 0.995, { pct: 1.2 }), r('2330', '台積電', 'v', '10:05:10', 0.99, { pct: 1.2 }), "
    "r('2603', '長榮', 'h', '09:40:40', 1.006, { pct: -1.6, tr: 10.4, vol: 226000, v1: 121000, p1: 9.6 })]); })()"
)
# 選股頁的影片也用這幾個示範視窗：價格拿選股頁自己的（首頁的報價在選股頁不一定有）；PICK_DEMO 先跑一次，DEMO_END 把視窗都收掉
PICK_DEMO = DEMO_STOP + "; " + DEMO_PICK_STOP + "; window.__demoPx = (c) => { const r = BND.now && BND.now.rows.get(c); return r && r.price > 0 ? r.price : c === '2330' ? 1000 : 200; }; window.__demoPc = (c) => { const r = BND.now && BND.now.rows.get(c); return (r && r.price > 0 && r.pct) || 0; }"
DEMO_END = "SPX.rows = []; spxDraw(); FPP.man = false; FPP.data = null; fppDraw(); EST.show = null; estDraw()"
DEMO_EST = (
    "SPX.rows = []; spxDraw(); FPP.man = false; FPP.data = null; fppDraw(); (() => { const r = (code, name, was, sg) => ({ code, name, price: __demoAt(code, 1.2 * sg), pct: 1.2 * sg, vol: 30000, m: sg, t: 0, k: sg, was, need: null, keep: __demoTk(__demoAt(code, 1.2 * sg) * (1 - 0.02 * sg)) }); "
    "EST.show = { d: twTodayStr(), s: '12:30', at: '12:30:05', prev: '12:00', now: { b: [r('2330', '台積電', true, 1), r('2313', '華通', false, 1)], s: [r('2603', '長榮', true, -1)] }, "
    "add: { b: ['2313'], s: [] }, gone: { b: [], s: [] }, nm: {} }; EST.side = 'b'; estDraw(); __demoShow('spkEpop', 150, 250); })()"
)
ALERT_BTNS = (
    "[...document.querySelectorAll('.signal-controls [data-alert-sub=\"mrl\"], .signal-controls [data-alert-sub=\"mrlD\"], .signal-controls [data-alert-sub=\"flip\"], "
    ".signal-controls [data-bbsq-alert]')].filter((e) => e.offsetParent !== null)"
)

# 那排按鈕還有別的提醒夾在中間，一個大紅框會框到不相干的：這幾顆各自描紅邊（% 1＝描、% 0＝拿掉）
ALERT_MARK = (
    "(() => { let c = document.getElementById('tutAlertMark'); if (c) c.remove(); if (!%d) return; c = document.createElement('style'); c.id = 'tutAlertMark'; "
    "c.textContent = '.signal-controls [data-alert-sub=mrl],.signal-controls [data-alert-sub=mrlD],.signal-controls [data-alert-sub=flip],.signal-controls [data-bbsq-alert]"
    "{outline:4px solid #ff2d2d!important;outline-offset:1px;}'; document.head.appendChild(c); })()"
)


VIDEOS_MORE = [
    {
        "key": "rev-card", "title": "營收卡、營收獵股、營收分數", "section": MORE, "tab": None, "vp": VP, "init": INIT_BOARD % "ind",
        "scenes": [
            {"say": "先打開一檔個股的K線圖，這裡用二三三零台積電。圖上面那排按鈕，多空工具的右邊，有一顆深藍色的營收卡。",
             "cap": "K 線圖上面那排：多空工具右邊的「營收卡」",
             "eval": CLOSE_ALL + "; openStockChart('2330', '台積電', 'daily')", "pick": "[" + in_chart("[data-kit-rev]") + "]", "settle": 8000},
            {"say": "按下去，跳出營收卡。左邊這張圖，柱子是近二十三個月的營收：深藍是最近三個月，金黃是去年同期。下面的藍線，是月底股價。",
             "cap": "深藍＝近 3 個月、金黃＝去年同期、藍線＝月底股價",
             "eval": "openRevChart('2330', '台積電')", "pick": "document.querySelector('#rcModal .rcc-chart') || document.querySelector('#rcInner')", "settle": 7000},
            {"say": "右邊是數字：這個月營收、近三個月年增、連續成長幾個月、毛利率和營益率。最下面的下月低標，是去年同一個月的營收，贏過它，年增才是正的。",
             "cap": "下月低標＝去年同月營收，贏過它才年增",
             "pick": "document.querySelector('#rcModal .rcc-tab') || document.querySelector('#rcInner')"},
            {"say": "第一列是營收分數，滿分五分，一共看五項。年增：近三個月平均六成，拿滿分。持續：連續成長十二個月，拿滿分。累計：今年累計年增四成，拿滿分。",
             "cap": "營收分數滿分 5：年增 60%、連 12 月、累計 40%",
             "pick": "document.querySelector('#rcModal tr[data-rc-row=\"score\"]') || document.querySelector('#rcInner')"},
            {"say": "加速：近三個月平均年增，比再前三個月多二十個百分點，拿滿分。獲利：營益率比去年同一季多三個百分點，拿滿分。有算到的項目平均，再乘五，就是分數。",
             "cap": "再加：加速 +20 點、營益率 +3 點；平均 × 5",
             "pick": "document.querySelector('#rcModal tr[data-rc-row=\"score\"]') || document.querySelector('#rcInner')"},
            {"say": "卡片下面三行。題材，是族群、產業，和公司自己的營收說明；入選原因和未來觀察，是照數字寫的。", "cap": "題材＝族群和公司說明；下面兩行照數字寫",
             "pick": "document.querySelector('#rcModal .rcc-txt') || document.querySelector('#rcInner')"},
            {"say": "很多名單也有營收分數這一欄，像看盤版面左邊的清單。四分以上是紅底白字，不到二點五分是灰字；點一格，就打開那一檔的營收卡。",
             "cap": "營收分數欄：≥4 紅底、<2.5 灰字，點一格開營收卡",
             "eval": "document.getElementById('rcModal').hidden = true; try { if (xqb && xqb.zoom !== 'l') xqbZoom('l'); } catch (_) {}", "settle": 2500,
             "pick": "(() => { const h = " + shown("#xqBoard .xqb-row.hd > span") + ".find((e) => e.textContent.includes('營收')); const c = " + shown("#xqbRows [data-rv-cell]")
                     + ".slice(0, 12); return h || c.length ? [h, ...c].filter(Boolean) : document.querySelector('#xqbRows'); })()"},
            {"say": "要一次找很多檔，就用營收獵股。首頁下方工具列，按營收成長榜，再按最上面的營收獵股。", "cap": "下方工具列「營收成長榜」→「營收獵股」",
             "eval": "try { if (xqb && xqb.zoom) xqbZoom(xqb.zoom); } catch (_) {} " + CLOSE_ALL, "target": '.toolbar-bottom .tb-btn[data-label="營收成長榜"]', "settle": 2000},
            {"say": "上面按按鈕下條件，例如近三個月年增都是正的、本月剛轉正、連續成長六個月以上。可以同時按好幾個，全部符合的才會留在下面。",
             "cap": "按按鈕下條件，全部符合才留下",
             "eval": "openRevHunt(); (async () => { for (let k = 0; k < 14; k++) { await new Promise((r) => setTimeout(r, 700)); const b = document.querySelector('#rhSec [data-rh-f=\"all3\"]'); if (b) { if (!b.classList.contains('on')) b.click(); return; } } })(); void 0", "settle": 8000,
             "pick": "(() => { const a = " + shown("#rhSec .rh-ctl") + ".slice(0, 2); return a.length ? a : document.querySelector('#revBody'); })()"},
            {"say": "點表頭可以排序：點一下，大到小；再點一下，小到大。點一列，就看那檔的營收卡。名單只是符合條件，不是買賣建議。",
             "cap": "點表頭排序，再點一下反過來；點一列看營收卡",
             "clickPick": "document.querySelector('#rhRes th[data-rh-sort=\"yoy\"]') || document.querySelector('#rhSec [data-rh-sort=\"yoy\"]')", "settle": 1500,
             "pick": "document.querySelector('#rhRes .rh-table tr') || document.querySelector('#rhRes')"},
        ],
    },
    {
        "key": "after-pick", "title": "盤後選股怎麼看", "section": MORE, "tab": None, "vp": VP, "init": INIT_BOARD % "sta",
        "scenes": [
            {"say": "收盤以後找股票，用盤後選股。先按首頁那排按鈕裡，紅色的看盤版面。", "cap": "首頁那排按鈕：🖥 看盤版面",
             "eval": CLOSE_ALL, "target": "#xqBoardBtn", "settle": 1200},
            {"say": "左上角這一塊，分頁選盤後選股。右邊的放大，可以佔滿整個畫面。", "cap": "左上分頁「盤後選股」，⛶ 放大",
             "eval": "openXqBoard()", "settle": 9000,
             "pick": "[document.querySelector('#xqbQuote [data-xqb-qtab=\"sta\"]'), document.getElementById('xqbZq')]"},
            {"say": "先選多方還是空方，再選至少符合幾個。符合，就是同一檔被幾組條件同時選到。", "cap": "多方／空方；至少符合幾個",
             "eval": "try { if (xqb.zoom !== 'q') xqbZoom('q'); } catch (_) {}", "clickPick": "document.querySelector('#xqbQuote [data-stk-min=\"1\"]')",
             "pick": stk_bar('[data-stk-side="b"]'), "settle": 2500},
            {"say": "主力有兩種算法：分點，全市場都有，晚上七點多更新；逐筆大單，收盤就有，約六百八十檔。連買天數想看全部，按不限。",
             "cap": "主力兩種算法；連買天數想看全部，按不限", "pick": "[" + stk_bar("[data-chip-main]") + ", " + stk_bar("[data-stk-cdays]") + "]"},
            {"say": "下面的按鈕，第一組是多方統計：照當天成立幾個多方條件，從多排到少。旁邊熱門股、當沖率百大、注意股，不分多空。",
             "cap": "第一組：多方統計、熱門股、當沖率百大、注意股",
             "pick": STS_GROUP, "settle": 1200},
            {"say": "點下去，換成前一百檔的排行。數字越大，只是同時成立的條件越多。再按一次，回到原本的名單。",
             "cap": "符合(多)＝日、週、月線加起來成立幾個",
             "clickPick": "document.querySelector('#xqbQuote [data-sts-open=\"n\"]')", "pick": STS_TABLE, "settle": 12000},
            {"say": "籌碼連買這一組，三方共振是主力、外資、投信各自連買三天以上。後面那幾顆同時買，同一天都買超就列。",
             "cap": "三方共振＝三方各自連買 3 天；同時買＝同一天",
             "eval": "STK.sts = ''; xqbRenderQuote()",
             "pick": stk_group("籌碼連"), "settle": 1800},
            {"say": "天燈直線，是最近一個收盤日，日線剛出現紅色粗直線的股票。只是提醒，不是買進訊號。", "cap": "天燈直線：日線剛出現紅色粗直線",
             "clickPick": stk_strat("紅線・首次天燈"), "pick": stk_group("天燈直線"), "settle": 1800},
            {"say": "其他幾組：選股模型看大戶、法人、營收和均線；最下面的自選條件，是月線攻防。",
             "cap": "選股模型、機器人代碼、系統選股、自選條件",
             "eval": "STK.strat = ''; xqbRenderQuote()", "capTop": True, "settle": 1800,
             "pick": "(() => { const a = [].concat(" + stk_group("選股模型", "自選條件") + "); if (a.length) a[a.length - 1].scrollIntoView({ block: 'end' }); return a; })()"},
            {"say": "表格裡的符合，是被選到幾組。主力、外資、投信旁邊的小字，是連買幾天。",
             "cap": "符合＝選到幾組；小字＝連買天數；點表頭排序", "pick": STK_TABLE, "settle": 1200},
            {"say": "最後看這一排：綠底已更新，紅底還沒更新。名單只是符合條件，不是買賣指令。",
             "cap": "綠底＝已更新、紅底＝未更新",
             "pick": "(() => { const e = document.querySelector('#xqbQuote .xqb-stk-upd'); if (e) e.scrollIntoView({ block: 'center' }); return e || document.querySelector('#xqbQuote .xqb-stk-bar'); })()"},
        ],
    },
    {
        "key": "alert-box", "title": "盤中提醒：會跳哪些小視窗", "section": MORE, "tab": None, "vp": VP,
        "scenes": [
            {"say": "盤中有訊號，會自己跳小視窗，開關在首頁這排按鈕。先講三種：最小阻力線、翻轉直線、布林擠壓。下面是示範。",
             "cap": "行情下面那排按鈕：開、關每一種提醒", "eval": CLOSE_ALL + "; " + DEMO_STOP + "; " + ALERT_BTNS + "[0].scrollIntoView({ block: 'center' }); " + ALERT_MARK % 1, "settle": 1500},
            {"say": "最小阻力線，盯前面波段的高點和低點，突破、跌破、碰到都會跳。日線盤中先看到，收盤才算數。",
             "cap": "示範｜最小阻力線：突破、跌破、碰到關鍵點", "eval": ALERT_MARK % 0 + "; " + DEMO_MRL, "pick": "document.getElementById('mrlSigBox')", "settle": 2000},
            {"say": "翻轉直線，是日線圖上今天出現紅色或綠色粗直線，也要收盤才算數。紅線不是買進訊號。",
             "cap": "示範｜翻轉直線：日線出現紅／綠粗直線", "eval": DEMO_FLIP, "pick": "document.getElementById('flipSigBox')", "settle": 2000},
            {"say": "布林擠壓，是通道縮得很窄以後，第一根碰到上軌或下軌，兩軌一起張開才跳。之後追三根，縮，就是縮回來了，小心是假的。",
             "cap": "示範｜布林擠壓：縮很窄後第一根碰軌道", "eval": DEMO_BB, "pick": "document.getElementById('bbAlertBox')", "settle": 2000},
            {"say": "視窗右上角可以收起、放大、關掉。標題可以拖，四邊可以拉，電腦會記住。",
             "cap": "拖標題移動、拉四邊改大小，會記住",
             "mouse": [["move", "document.querySelector('#bbAlertBox .pk-alert-head')", 14], ["wait", 1200], ["down"], ["move", "[560, 470]", 36], ["up"], ["shot"]], "settle": 1200},
            {"say": "第四種，叫盤中選股，資金關注焦點、大量換手高危、紅線兩種，都放在這裡。電腦的首頁、看盤版面、選股頁都會跳，整天留著，最新的在最上面。",
             "cap": "示範｜盤中選股：四種放一起，整天留著",
             "eval": "__demoOff(); " + DEMO_PICK_STOP + "; " + DEMO_TURN, "pick": "document.getElementById('spkFpop')", "settle": 2000},
            {"say": "焦點，是突然很多人在買賣、收紅K的股票。高危，是前一天大漲，今天換手多，卻攻不上去，要小心。不想在首頁看到，按首頁不跳。",
             "cap": "示範｜焦點：很多人在買賣；高危：攻不上去", "eval": "void 0", "pick": "document.getElementById('spkFpop')", "settle": 900,
             "mouse": [["wait", 9500], ["move", "document.querySelector('#spkFpop [data-fpp-nohome]')", 14], ["shot"]]},
            {"say": "選股頁還有買盤賣盤竭盡、預估名單、隔日沖賣壓，各自一個小視窗。開關在選股頁右上角，隔日沖警示自己一顆；按選項，勾要跳哪幾種。",
             "cap": "選股頁右上角：⚡ 隔日沖警示、盤中跳窗、選項",
             "eval": DEMO_END + "; spkOpen()", "clickPick": "document.querySelector('#spkPage [data-spx-opt]')", "settle": 9000,
             "pick": "[document.querySelector('#spkPage .spk-head [data-gpp-sw]'), document.querySelector('#spkPage [data-spk-xpop]'), document.querySelector('#spkPage [data-spx-opt]'), document.getElementById('spxMenu')]"},
            {"say": "竭盡，是連續一大串同方向的單突然停下來。綠字是買盤竭盡，偏空；紅字是賣盤竭盡，偏多。只留最近五分鐘。",
             "cap": "示範｜竭盡：綠字偏空、紅字偏多，只留 5 分鐘",
             "eval": "document.getElementById('spxMenu').hidden = true; " + DEMO_X, "pick": "document.getElementById('spkXpop')", "settle": 1800},
            {"say": "預估名單，是用現在的價格先算，收盤誰會上榜。十二點跳整份，十二點半、一點、一點二十，有變動才再跳。",
             "cap": "示範｜預估名單：12:00 起跳，有變動才再跳",
             "eval": DEMO_EST, "pick": "document.getElementById('spkEpop')", "settle": 1800},
            {"say": "點視窗裡的股票，左邊就開那一檔的五分K。竭盡按叉叉，今天先不跳竭盡；盤中選股按叉叉，先收起來，有新的再跳。都只是提醒，不是買賣指令。",
             "cap": "示範｜點股票開 5 分K；竭盡按 ✕＝今天先不跳",
             "eval": DEMO_X, "clickPick": "document.querySelector('#spkXpop [data-spx-code=\"2603\"]')", "settle": 7000,
             "pick": "[document.getElementById('spkXpop')]"},
        ],
    },
]
