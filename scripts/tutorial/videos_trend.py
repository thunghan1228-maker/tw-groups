"""走勢圖、看盤版面的影片：2026-12-25 使用者「文字教學跟影片教學都要做」（旁白跟文字卡片講同一件事）。

電腦上點股票，K 線圖是開在「看盤版面」的格子裡（不是浮動視窗），所以 record.js 的 __tutIn／__tutBoxIn 找不到，
這裡自己寫找格子裡元素的運算式（_all／_one）。格子裡的元素一定要用陣列回傳，紅框才會換算位置。
"""

TREND = "走勢圖"

CLOSE_ALL = "document.querySelectorAll('.chips-modal').forEach((m) => { m.hidden = true; }); try { closeSignalCenter(); } catch (_) {} window.scrollTo(0, 0)"


def _doc(pane=0):
    """第 pane 格那張圖的文件（還沒載入＝null）"""
    return f"((document.querySelector('#xqbGrid [data-xqb-pane=\"{pane}\"] iframe') || {{}}).contentDocument)"


def _all(sel, pane=0):
    """格子裡看得到的元素（陣列）：給 pick 用；一個都沒有就是空陣列，錄影工具會記警告"""
    return f"[...{_doc(pane)}.querySelectorAll('{sel}')].filter((e) => e.getClientRects().length)"


def _one(sel, pane=0):
    """格子裡的一個元素：給 clickPick、hover 用"""
    return f"{_doc(pane)}.querySelector('{sel}')"


def _at(sel, fx, fy, pane=0):
    """格子裡某個元素上面的一點（左上角算起的比例）換成整頁的座標：給 hover 用"""
    return (f"(() => {{ const e = {_one(sel, pane)}, r = e.getBoundingClientRect(), f = e.ownerDocument.defaultView.frameElement.getBoundingClientRect(); "
            f"return [f.left + r.left + r.width * {fx}, f.top + r.top + r.height * {fy}]; }})()")


def _steps(*steps):
    """一步一步做（字串＝要跑的程式、數字＝等幾毫秒），全部做完才往下錄"""
    body = "".join(f"await new Promise((r) => setTimeout(r, {s})); " if isinstance(s, int) else f"{s}; " for s in steps)
    return "(async () => { " + body + "})()"


def _tvReady(pane=0):
    """等到那一格的走勢圖有報價（最多 40 秒）：第一次抓資料比較慢，不等的話會錄到空的圖"""
    return (f"await (async () => {{ for (let i = 0; i < 80; i++) {{ const q = {_one('#tvQuote', pane)}; if (q && /\\d,?\\d/.test(q.innerText)) break; "
            "await new Promise((r) => setTimeout(r, 500)); } })()")


def _type(pane, code):
    """在第 pane 格上面的「打代號」格子打代號、按 Enter"""
    return (f"(() => {{ const i = document.querySelector('#xqbGrid [data-xqb-input=\"{pane}\"]'); i.value = '{code}'; "
            f"i.dispatchEvent(new KeyboardEvent('keydown', {{ key: 'Enter', bubbles: true }})); }})()")


def _init(cfg):
    """開頁前先放好看盤版面的設定；格子裡的圖也會跑到這段，已經有就不蓋掉（不然會洗掉影片中途換的股票）"""
    return "try { if (!localStorage.getItem('xqBoardCfg')) localStorage.setItem('xqBoardCfg', JSON.stringify(" + cfg + ")); } catch (_) {}"


# 六格放的股票：前四格＝2×2 那四格
_PANES = ("[{ code: '2330', name: '台積電', tf: 'm5' }, { code: '2603', name: '長榮', tf: 'm5' }, { code: 'IDX_TXF', name: '台指期近月', tf: 'm5' }, "
          "{ code: 'IDX_TAIEX', name: '加權指數', tf: 'm5' }, { code: 'IDX_SOXX', name: 'SOXX', tf: 'm5' }, { code: 'IDX_OTC', name: '櫃買指數', tf: 'm5' }]")
# leftW：左邊那欄窄一點，右邊的圖才夠寬（跟自己把中間那條線往左拖一樣）
_CFG = "{ layout: '2x2', active: 0, leftW: 430, panes: " + _PANES + " }"

# 疊圖的開關：格子裡那張圖自己的函式（跟按那顆按鈕一樣）
def _ov(**kw):
    w = f"(document.querySelector('#xqbGrid [data-xqb-pane=\"0\"] iframe').contentWindow)"
    return "; ".join(f"{w}.tvOvSet('{k}', {v})" for k, v in kw.items())


def _ovbtn(*keys):
    """上面那排的某幾顆（連旁邊的下拉）"""
    return _all(", ".join(f'#tvOvBar [data-ov-i=\"{k}\"]' for k in keys))


# 畫線面板（看盤版面的格子：面板開在外面那一頁的左邊）
_CDP = "(document.querySelector('#xqbGrid [data-xqb-pane=\"0\"] iframe').contentWindow.cdPanelEl())"

# 小 K 線設定裡的天燈樓梯、大龍門兩列
_MKSET = "#tvMkSet .tv-mks-st, #tvMkSet .tv-mks-gt"

VIDEOS_TREND = [
    {
        "key": "trend-basic", "title": "走勢圖怎麼看", "section": TREND, "tab": None, "vp": [1440, 810], "init": _init(_CFG),
        "scenes": [
            {"say": "先點一檔股票打開K線圖，這裡用二三三零台積電。圖上面那排週期鈕，最右邊有一顆走勢。",
             "cap": "K 線圖上面那排週期鈕，最右邊的「走勢」",
             "eval": CLOSE_ALL + "; openStockChart('2330', '台積電', 'm5')", "settle": 12000,
             "pick": _all("#cmTvTab")},
            {"say": "按下去，就換成今天的走勢圖。左邊是走勢，右邊由上往下，是報價、內外盤、五檔和明細。",
             "cap": "左邊走勢，右邊報價、內外盤、五檔、明細",
             "eval": _steps(_one("#cmTvTab") + ".click()", 1500, _tvReady(), 3000), "settle": 1500,
             "pick": _all("#tvRoot")},
            {"say": "左邊這張圖，黃線是成交價，粗的綠線是均價。藍色橫線是昨天收盤價，暗紅色橫線是今天開盤價。",
             "cap": "黃線＝成交價，粗綠線＝均價",
             "pick": _all("#tvCvWrap"), "settle": 1200},
            {"say": "最上面紅底的是漲停價，最下面綠底的是跌停價。底下洋紅色的直條，是每一分鐘的成交量。",
             "cap": "上面漲停價、下面跌停價、底下是量",
             "pick": _all("#tvCvWrap"), "settle": 900},
            {"say": "滑鼠移到圖上，會寫出那一分鐘的價位、漲跌、均價和量。",
             "cap": "滑鼠移過去，看那一分鐘",
             "mouse": [["move", _at("#tvCanvas", 0.25, 0.45), 20], ["wait", 900], ["move", _at("#tvCanvas", 0.42, 0.45), 30], ["shot"]],
             "pick": _all("#tvCvWrap"), "settle": 900},
            {"say": "滾輪往上滾，走勢就放大，線也看得更清楚。按住左鍵不放，左右拖，可以看前面、後面的時間。連點兩下，回到整天。",
             "cap": "滾輪放大、按住左鍵左右拖、連點兩下還原",
             "mouse": [["move", _at("#tvCanvas", 0.3, 0.5), 12], ["wheel", -220, 5], ["shot"], ["wait", 1200], ["down"], ["move", _at("#tvCanvas", 0.55, 0.5), 30], ["wait", 500],
                       ["move", _at("#tvCanvas", 0.2, 0.5), 40], ["shot"], ["up"], ["wait", 1500], ["dbl"], ["wait", 300]],
             "pick": _all("#tvCvWrap"), "settle": 900},
            {"say": "圖下面這一格，是主力從開盤累計到現在的買賣超金額，紅色買超，綠色賣超。左上角可以換成別的；按叉叉就收起來。",
             "cap": "主力(累)・金額：紅買超、綠賣超",
             "pick": _all("#tvSubs"), "settle": 1200},
            {"say": "右上是報價。下面這條是內外盤：綠色是內盤，賣方主動；紅色是外盤，買方主動。",
             "cap": "綠＝內盤（賣方主動），紅＝外盤（買方主動）",
             "pick": _all("#tvQuote, #tvIo"), "settle": 900},
            {"say": "再下面是五檔，最前面的五個買價和賣價，旁邊是掛了幾張。底色越長，掛得越多。",
             "cap": "五檔＝前五個買價、賣價和張數",
             "pick": _all("#tvBook"), "settle": 900},
            {"say": "最下面是明細，新的在上面。盤中大約五秒記一次，不是每一筆成交都有。",
             "cap": "明細：約每 5 秒記一次，不是逐筆",
             "eval": _one('[data-tv-low="detail"]') + ".click()",
             "pick": _all("#tvLow, #tvLowTabs"), "settle": 1500},
            {"say": "中間這條線可以左右拖，往左拖，右邊就變寬。上面那排開關、星星和畫線，請看下一支影片。",
             "cap": "中間的線左右拖，連點兩下還原",
             "mouse": [["move", _at("#tvSplit", 0.5, 0.45), 12], ["wait", 300], ["down"], ["move", _at("#tvSplit", -18, 0.45), 45], ["shot"], ["up"], ["wait", 2200], ["dbl"]],
             "pick": _all("#tvRoot"), "settle": 900},
        ],
    },
    {
        "key": "trend-tools", "title": "走勢圖的開關、★、畫線、小 K 線", "section": TREND, "tab": None, "vp": [1440, 810], "init": _init(_CFG),
        "scenes": [
            {"say": "走勢圖上面這一排，是畫線和開關，手機和 iPad 也有開關。亮藍色是有畫，放不下的收在圖層裡。先關掉幾個，一個一個看。",
             "cap": "上面那排：亮藍色＝有畫，其他在「圖層 ▾」",
             "eval": _steps(CLOSE_ALL, "openStockChart('2330', '台積電', 'm5')", 9000, "document.querySelector('#xqbGrid [data-xqb-max=\"0\"]').click()", 1500,
                            _one("#cmTvTab") + ".click()", 1500, _tvReady(), 3000), "settle": 1500,
             "pick": _all("#tvOvBar")},
            {"say": "按三日，把前兩天接在左邊一起看。多空趨勢，是淡淡的底色：紅色多方，綠色空方，沒塗就是沒方向。",
             "cap": "多空趨勢：紅＝多方、綠＝空方、沒塗＝沒方向",
             "eval": _ov(days=3, gate=0, sig=0, base=0, reg=0, sub="'dir'"), "settle": 5000,
             "pick": _ovbtn("days", "trend")},
            {"say": "大龍門，是成交價後面的直柱：黃色是多方，水藍色是空方。",
             "cap": "大龍門：黃柱＝多方、水藍柱＝空方",
             "eval": _ov(trend=0, gate=1), "settle": 1500,
             "pick": _ovbtn("gate")},
            {"say": "當沖訊號是星星。四盞天燈剛亮齊的那一分鐘，畫在線的上面，偏多；四盞地燈，畫在下面，偏空。下面那格是天燈數。",
             "cap": "★＝首 4 天燈剛出現：上面偏多、下面偏空",
             "eval": _ov(gate=0, sig=1), "settle": 1500,
             "pick": _ovbtn("sig")},
            {"say": "大星星，是那時候已經站上昨天最高價，空方是跌破昨天最低價；小星星就是還沒。空心的還沒走完，可能會消失。星星不是買賣建議。",
             "cap": "大★＝已過昨高（空方破昨低）、小★＝還沒",
             "mouse": [["move", _at("#tvCanvas", 0.46, 0.4), 14], ["wait", 900], ["wheel", -220, 4], ["wait", 300], ["move", _at("#tvCanvas", 0.7, 0.7), 14], ["shot"], ["wait", 7000], ["dbl"]],
             "pick": _all("#tvCvWrap"), "settle": 900},
            {"say": "迴歸通道是三條虛線，拿前幾天的走勢，照同樣的斜度延伸到今天。可以選一、二、三天，不是預測。",
             "cap": "迴歸通道：前 1／2／3 日的走勢延伸到今天",
             "eval": _ov(sig=0, reg=1, regN=1), "settle": 1500,
             "mouse": [["wait", 6000], ["js", _ov(regN=2)], ["wait", 1200], ["js", _ov(regN=3)]],
             "pick": _ovbtn("reg")},
            {"say": "天燈樓梯要自己打開。紅色一階一階是多方的防守線，藍色是空方的壓力線。",
             "cap": "天燈樓梯：紅＝多方防守線、藍＝空方壓力線",
             "eval": _ov(reg=0, stair=1), "settle": 1500,
             "mouse": [["move", _at("#tvCanvas", 0.5, 0.35), 14], ["wait", 500], ["wheel", -220, 4], ["shot"], ["wait", 6000], ["dbl"]],
             "pick": _all('#tvOvBar [data-ov-i=\"stair\"], #tvCvWrap')},
            {"say": "按顏色，可以換白底，每一種線的顏色和粗細也能改。",
             "cap": "顏色：黑底／白底、每種線的顏色和粗細",
             "eval": _ov(trend=1, gate=1, sig=1, base=1, reg=1, regN=2, stair=0) + "; " + _one('#tvOvBar [data-ov-pop=\"col\"]') + ".click()", "settle": 1800,
             "pick": _all('#tvOvBar [data-ov-pop=\"col\"], #tvOvPop')},
            {"say": "按最左邊的畫線，選趨勢線，在圖上按住左鍵拖一段就好。隔天再看也還在。",
             "cap": "✏ 畫線：選一種，按住拖一段",
             "eval": _steps(_one('#tvOvPop [data-ov-x]') + "?.click()", _ov(days=1, sub="'amt'"), 1200, _one("#tvDrawBtn") + ".click()", 800, _CDP + "?.querySelector('[data-cd-tool=\"trend\"]')?.click()"), "settle": 900,
             "mouse": [["wait", 1500], ["move", _at("#tvCanvas", 0.48, 0.6), 14], ["down"], ["move", _at("#tvCanvas", 0.78, 0.36), 40], ["up"], ["wait", 200], ["shot"]],
             "pick": "[" + _CDP + "].filter(Boolean)"},
            {"say": "右下角按K線圖，明細就換成小K線，可以切一分、五分和日線。",
             "cap": "小 K 線：1分／5分／日",
             "eval": _steps(_CDP + "?.querySelector('[data-cd-del]')?.click()", 300, _one("#tvDrawBtn") + ".click()", 300, _one('[data-tv-low="k"]') + ".click()", 4000), "settle": 1500,
             "pick": _all("#tvLow, #tvLowTabs")},
            {"say": "按均線設定，天燈樓梯、大龍門、布林這些都可以打勾開關，後面換顏色。一分、五分、日線各記各的。",
             "cap": "⚙均線：天燈樓梯、大龍門可開關、換顏色",
             "eval": _one("#tvLow [data-tv-mkset]") + ".click()", "settle": 1500,
             "pick": _all(_MKSET)},
        ],
    },
    {
        "key": "trend-layout", "title": "看盤版面：一次看好幾檔", "section": TREND, "tab": None, "vp": [1440, 810], "init": _init(_CFG),
        "scenes": [
            {"say": "想一次看好幾檔股票，按首頁行情下面那排按鈕，紅色的看盤版面。",
             "cap": "首頁那排按鈕：🖥 看盤版面",
             "eval": CLOSE_ALL, "target": "#xqBoardBtn", "settle": 1500},
            {"say": "打開以後，左邊是報價和股票清單，右邊是K線圖。最上面這排按鈕，選右邊要放幾張圖。",
             "cap": "最上面選版面：1×1、2×1、2×2、3×2",
             "eval": "openXqBoard()", "settle": 9000,
             "pick": "document.querySelectorAll('#xqBoard [data-xqb-layout]')"},
            {"say": "二乘二是四格，一次看四檔。剛打開每一格都是五分K，要看日線，就在那一格自己換。",
             "cap": "2×2：四格，每格各自換週期",
             "pick": "document.querySelector('#xqbGrid')", "settle": 900},
            {"say": "要換股票，先點那一格的標題，它會出現紫色的框。再點左邊清單裡的股票，或是在這裡打代號，按Enter。",
             "cap": "點格子 → 點左邊的股票，或打代號",
             "eval": _steps("document.querySelector('#xqbGrid [data-xqb-sel=\"2\"]').click()", 900, _type(2, "2313")), "settle": 6000,
             "pick": "document.querySelector('#xqbGrid [data-xqb-sel=\"2\"]')"},
            {"say": "三乘二是六格，一次看最多檔，但是每一格比較小。按格子右上角的放大，會放到整個右邊，再按一次就縮回來。",
             "cap": "3×2：六格，按 ⛶ 放大其中一格",
             "click": '#xqBoard [data-xqb-layout="3x2"]', "settle": 10000,
             "pick": "document.querySelector('#xqbGrid [data-xqb-max=\"2\"]')"},
            {"say": "二乘一是左右兩格。左邊看K線，右邊會自動打開同一檔的走勢圖。",
             "cap": "2×1：左邊 K 線，右邊走勢圖",
             "click": '#xqBoard [data-xqb-layout="2x1"]', "settle": 10000,
             "pick": "document.querySelector('#xqbGrid [data-xqb-pane=\"1\"]')"},
            {"say": "換股票的時候，左邊換成二六零三長榮，右邊也跟著換成長榮的走勢圖。",
             "cap": "左格換 2603，右格跟著換",
             "eval": _type(0, "2603"), "settle": 8000,
             "pick": "document.querySelectorAll('#xqbGrid .xqb-ph')"},
            {"say": "不想連在一起，就按上面這顆，右格等於左格走勢。關掉以後，兩格各自換股票。",
             "cap": "「右格＝左格走勢」可以關掉",
             "pick": "document.querySelector('#xqBoard [data-xqb-link21]')", "settle": 900},
            {"say": "格子中間的線可以拖，調整大小。版面、每格的股票和大小，都記在這台裝置。關掉再打開，還是原來的樣子，只有K線週期會先回到五分K。",
             "cap": "版面、股票、大小都會記住",
             "eval": _steps("closeXqBoard()", 1500, "openXqBoard()"), "settle": 8000,
             "pick": "document.querySelector('#xqbGrid')"},
        ],
    },
    {
        "key": "trend-multi", "title": "一頁同時看 2、3、4 檔走勢", "section": TREND, "tab": None, "vp": [1440, 810],
        "init": _init(_CFG) + " try { if (!localStorage.getItem('tvMulti')) localStorage.setItem('tvMulti', JSON.stringify({ n: 2, sel: 0, codes: [{ c: '2330', n: '台積電' }, { c: '2603', n: '長榮' }, { c: '2313', n: '華通' }, { c: 'IDX_TAIEX', n: '加權指數' }], rec: [] })); } catch (_) {}",
        "scenes": [
            {"say": "想把好幾檔的走勢圖排在一起看，打開看盤版面，按上面這顆多檔走勢。選股頁查個股那一排也有同一顆。",
             "cap": "⊞ 多檔走勢：看盤版面、選股頁都有",
             "eval": CLOSE_ALL + "; openXqBoard()", "settle": 5000,
             "pick": "document.querySelector('#xqBoard [data-tvm-open]')"},
            {"say": "打開先是兩檔並排。上面可以換成三檔或四檔。",
             "cap": "2檔、3檔、4檔",
             "click": '#xqBoard [data-tvm-open]', "settle": 9000,
             "pick": "document.querySelectorAll('#tvmBox [data-tvm-n]')"},
            {"say": "這是四檔，排成兩排。藍色的框，是現在選取的那一格。",
             "cap": "4 檔：兩排。藍框＝選取的那一格",
             "click": '#tvmBox [data-tvm-n="4"]', "settle": 9000,
             "pick": "document.querySelector('#tvmBox .tvm-p.on')"},
            {"say": "換股票，先點一格，再點左邊清單裡的股票。也可以點格子左上角的代號，打代號或名稱，下面還有最近看過的和大盤、期貨。",
             "cap": "點代號也能搜尋換股票",
             "click": '#tvmBox [data-tvm-i="1"] [data-tvm-q]', "settle": 1500,
             "pick": "document.querySelector('#tvmPop')"},
            {"say": "上面這排開關，是每一格一起換的。按三日，四檔都變成三日走勢。",
             "cap": "開關、3日：每一格一起換",
             "eval": _steps("tvmPopClose()", 400, "document.querySelector('#tvmBox [data-ov-days=\"3\"]').click()"), "settle": 5000,
             "pick": "document.querySelector('#tvmBox .tvm-grid')"},
            {"say": "按放大，只看那一檔。右邊多了報價、五檔和明細，下面是主力累計買賣超。再按縮回，就回到四檔。",
             "cap": "⛶ 放大：多報價明細和主力累計",
             "eval": "document.querySelector('#tvmBox [data-ov-days=\"1\"]').click()", "click": '#tvmBox [data-tvm-i="0"] [data-tvm-max]', "settle": 5000, "capTop": True,
             "pick": "document.querySelector('#tvmBox .tvm-p.mx')"},
            {"say": "看完按這裡，回到原本的K線圖。放幾檔、哪幾檔，下次打開都還記得。",
             "cap": "✕ 回 K 線圖",
             "eval": _steps("tvmMax(-1)", 600), "settle": 1500,
             "pick": "document.querySelector('#tvmBox [data-tvm-x]')"},
        ],
    },
]
