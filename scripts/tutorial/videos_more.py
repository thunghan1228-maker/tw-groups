"""營收卡／營收獵股、盤後選股、盤中提醒的影片：2026-12-25 使用者「多一些新的選股…都把它做成影片，還有文字的都要做教學」。

旁白跟文字教學說的一樣。盤中提醒那支不是盤中也能錄：用提醒視窗自己的畫法放兩檔示範資料（2330、2603），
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
    "window.__demoLv = (c, k) => { const v = __demoPx(c) * k, t = v >= 1000 ? 5 : v >= 500 ? 1 : v >= 100 ? 0.5 : 0.1; return Math.round(v / t) * t; }; "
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
ALERT_BTNS = (
    "[...document.querySelectorAll('.signal-controls [data-alert-sub=\"mrl\"], .signal-controls [data-alert-sub=\"mrlD\"], .signal-controls [data-alert-sub=\"flip\"], "
    ".signal-controls [data-bbsq-alert]')].filter((e) => e.offsetParent !== null)"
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
            {"say": "收盤以後要找股票，用盤後選股。先按首頁那排按鈕裡，紅色的看盤版面。", "cap": "首頁那排按鈕：🖥 看盤版面",
             "eval": CLOSE_ALL, "target": "#xqBoardBtn", "settle": 1200},
            {"say": "左上角這一塊，有一排分頁，選盤後選股。右邊的放大，可以讓它佔滿整個畫面。", "cap": "左上分頁「盤後選股」，⛶ 放大",
             "eval": "openXqBoard()", "settle": 9000,
             "pick": "[document.querySelector('#xqbQuote [data-xqb-qtab=\"sta\"]'), document.getElementById('xqbZq')]"},
            {"say": "先選多方，還是空方。再選至少符合幾個。符合，就是同一檔股票，被幾組條件同時選到。", "cap": "多方／空方；至少符合幾個",
             "eval": "try { if (xqb.zoom !== 'q') xqbZoom('q'); } catch (_) {}", "clickPick": "document.querySelector('#xqbQuote [data-stk-min=\"1\"]')",
             "pick": stk_bar('[data-stk-side="b"]'), "settle": 2500},
            {"say": "主力有兩種算法。券商分點，全市場都有，晚上六點半以後才更新；逐筆大單，收盤就有，但只有約六百八十檔。下一排的連買天數，一打開是三天：主力、外資、投信，至少一個連買三天的才列。想看全部，就按不限。",
             "cap": "主力兩種算法；連買天數一打開是 3 天，想看全部按不限", "pick": "[" + stk_bar("[data-chip-main]") + ", " + stk_bar("[data-stk-cdays]") + "]"},
            {"say": "下面每顆按鈕，是一組條件。籌碼連買裡的三方共振，是主力、外資、投信，各自都連續買超三天以上。主力加投信同時買，只要同一天兩邊都買超，不用連三天。",
             "cap": "三方共振＝主力、外資、投信各自連買 3 天",
             "clickPick": stk_strat("連三買★三方共振"), "pick": stk_group("籌碼連"), "settle": 1800},
            {"say": "這一排最後面還有四顆，跟選股頁是同一份名單。主力加外資同時買，是同一天主力、外資都買超，不看投信。主力加外資加投信同時買，是同一天三方都買超。外資加投信同時買，不看主力。老師連三買，是四樓梯多方，加上外資到前一個交易日為止，連買三天以上。再後面那顆上榜次數，是這一週每一檔上榜幾天的排行。",
             "cap": "最後四顆：主力＋外資、三方、外資＋投信同時買，老師連三買",
             "clickPick": stk_strat("主力＋外資同時買"), "pick": stk_group("籌碼連"), "settle": 1800},
            {"say": "天燈直線這組，是最近一個收盤日，日線圖上剛出現紅色粗直線的股票。紅線只是提醒，不是買進訊號。", "cap": "天燈直線：最近收盤日，日線出現紅色粗直線",
             "clickPick": stk_strat("紅線・首次天燈"), "pick": stk_group("天燈直線"), "settle": 1800},
            {"say": "月線回測長紅站回，是月線往上，股價先拉回月線附近，再收一根長紅K，站回月線上面；空方正好相反。多方回測起來沒有優勢，只當型態清單看。",
             "cap": "月線往上、拉回月線、長紅站回（型態清單）",
             "clickPick": stk_strat("月線回測長紅站回"), "pick": stk_group("自選條件"), "settle": 1800},
            {"say": "選股模型這組，看的是大戶持股、法人買賣、營收和均線。機器人代碼、系統選股範本，是把網站其他地方的名單，搬過來一起看。",
             "cap": "選股模型：大戶、法人、營收、均線",
             "eval": "STK.strat = ''; xqbRenderQuote()", "pick": stk_group("選股模型"), "settle": 1800},
            {"say": "下面的表格，符合，是被選到幾組。主力、外資、投信旁邊的小字，是連買幾天，橘色代表天數有達到。點表頭可以排序。",
             "cap": "符合＝選到幾組；小字＝連買天數；點表頭排序", "pick": STK_TABLE, "settle": 1200},
            {"say": "策略按鈕的最上面，還有一組多方統計。它把全市場的股票，照當天成立幾個多方條件，從多排到少，列前一百檔；日線、週線、月線各算一次。旁邊的熱門股、當沖率百大、注意股，不分多空，多方空方是同一份名單。",
             "cap": "最上面：多方統計（前 100 檔）、熱門股、當沖率百大、注意股",
             "clickPick": "document.querySelector('#xqbQuote [data-sts-open=\"n\"]')", "pick": "[...document.querySelectorAll('#xqbQuote [data-sts-open]')]", "settle": 9000},
            {"say": "最後看這一排，寫資料是哪一天的：綠底是已更新，紅底是未更新。名單只是符合條件，不是買賣指令。",
             "cap": "綠底＝已更新、紅底＝未更新",
             "pick": "(() => { const e = document.querySelector('#xqbQuote .xqb-stk-upd'); if (e) e.scrollIntoView({ block: 'center' }); return e || document.querySelector('#xqbQuote .xqb-stk-bar'); })()"},
        ],
    },
    {
        "key": "alert-box", "title": "盤中提醒：三種小視窗", "section": MORE, "tab": None, "vp": VP,
        "scenes": [
            {"say": "盤中提醒的開關，在首頁行情下面這排按鈕裡。開著的時候，盤中有訊號，就會跳出小視窗。下面用示範資料，看它長什麼樣子。",
             "cap": "提醒開關：首頁行情下面那排按鈕", "eval": CLOSE_ALL + "; " + DEMO_STOP + "; " + ALERT_BTNS + "[0].scrollIntoView({ block: 'center' })", "pick": ALERT_BTNS, "settle": 1500},
            {"say": "第一種，最小阻力線。它盯的是關鍵點，也就是前面的波段高點或低點。股價突破、跌破、碰到，或是突破後又跌回去，都會跳。",
             "cap": "示範｜最小阻力線：突破、跌破、碰到關鍵點", "eval": DEMO_MRL, "pick": "document.getElementById('mrlSigBox')", "settle": 2000},
            {"say": "日線的，盤中先看到，收盤才算數。五分K的，是那一根走完才跳。同一檔、同一種訊號，一天只跳一次。",
             "cap": "示範｜日線收盤才算數；5 分K 收完就算",
             "pick": "document.querySelector('#mrlSigBox .mt-scroll table') || document.getElementById('mrlSigBox')"},
            {"say": "第二種，翻轉直線。日線圖上，今天出現紅色或綠色的粗直線，就會跳。首次天燈、首次地燈，約一半到收盤會消失，所以也要等收盤。",
             "cap": "示範｜翻轉直線：日線出現紅／綠粗直線", "eval": DEMO_FLIP, "pick": "document.getElementById('flipSigBox')", "settle": 2000},
            {"say": "紅線只是提醒，不是買進訊號。綠線要看今天全市場，有幾檔一起翻綠。", "cap": "示範｜紅線不是買進訊號；綠線看全市場幾檔",
             "pick": "document.querySelector('#flipSigBox .flip-foot') || document.getElementById('flipSigBox')"},
            {"say": "第三種，布林擠壓。布林通道縮得很窄以後，第一根碰到上軌或下軌，而且上下軌一起張開，才會跳。",
             "cap": "示範｜布林擠壓：縮很窄後第一根碰軌道", "eval": DEMO_BB, "pick": "document.getElementById('bbAlertBox')", "settle": 2000},
            {"say": "跳了以後，還會往後追蹤三根K棒。開，是上下軌繼續張開。縮，是縮回來了，小心是假的。", "cap": "示範｜開＝繼續張開；縮＝小心是假的",
             "pick": "document.querySelectorAll('#bbAlertBox .rsi-alert-row')[1] || document.getElementById('bbAlertBox')"},
            {"say": "視窗右上角三顆：橫線是收起來，只留標題；方框是放大；叉叉是關掉。", "cap": "示範｜－ 收起、⛶ 放大、✕ 關閉",
             "clickPick": "document.querySelector('#bbAlertBox .pk-alert-min')", "pick": "document.querySelector('#bbAlertBox .pk-alert-ctl') || document.getElementById('bbAlertBox')", "settle": 1200},
            {"say": "按住標題列，可以拖到別的地方；拉四邊，可以改大小。這台電腦會記住你放的位置和大小。", "cap": "示範｜拖標題移動、拉四邊改大小，會記住",
             "eval": "(() => { const b = document.getElementById('bbAlertBox'); if (!b) return; if (b.classList.contains('is-min')) b.querySelector('.pk-alert-min').click(); b.style.transition = 'left .8s, top .8s'; __demoShow('bbAlertBox', 90, 380); })()",
             "pick": "document.getElementById('bbAlertBox')", "settle": 2200},
            {"say": "不想看哪一種，就按那顆按鈕，按一下關，再按一下開。布林五分K這顆會輪流換：自選股加機器人名單、只跳自選股、全部都跳，和關。",
             "cap": "按一下關、再按一下開；5 分K 這顆會輪流換",
             "eval": "__demoOff()", "clickPick": "document.querySelector('.signal-controls [data-bbsq-alert=\"5\"]')", "pick": "document.querySelector('.signal-controls [data-bbsq-alert=\"5\"]')", "settle": 1200},
        ],
    },
]
