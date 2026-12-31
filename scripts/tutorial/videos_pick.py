"""選股頁（/pick）的影片：2026-12-25 使用者「多一些新的選股…都把它做成影片，還有文字的都要做教學」。

三支：選股頁怎麼用、查個股＋加入自選股、老師主力（分點）＋名單每一欄。都從 /pick 開（record.js 會等每一組名單讀好），
第一段先關掉選股頁回首頁，紅框框入口按鈕，第二段再按開——選股頁關掉再開，左邊那張圖會重新載入，settle 要給夠。
旁白長度：用快取裡兩段配音量過，一秒大約唸 3.3 個字（不是 5～6 個字），每支抓 370 字以內。
"""
import json

PICK = "選股頁"

# 回首頁（給「在哪裡打開」那一段用）
HOME = "(() => { if (typeof SPK !== 'undefined' && SPK.on) spkClose(); window.scrollTo(0, 0); })()"


def pick_intro(say: str, cap: str) -> dict:
    return {"say": say, "cap": cap, "eval": HOME, "target": "#spkBtn", "settle": 4000}


def pick_open(say: str, cap: str, pick: str) -> dict:
    return {"say": say, "cap": cap, "click": "#spkBtn", "settle": 8000, "pick": pick}


def group(name: str) -> str:
    """條件區裡的某一排（左邊寫著這一排的名字）。"""
    return ("[...document.querySelectorAll('#spkConds .spk-grp')].find((e) => e.querySelector('.spk-gl').textContent.trim().startsWith('" + name + "'))")


def show_group(name: str) -> str:
    """把那一排捲到條件區中間（一次框好幾顆條件時，先讓它們都看得到）。"""
    return "(() => { const g = " + group(name) + "; if (g) g.scrollIntoView({ block: 'center' }); })()"


def chips(*names: str) -> str:
    """框好幾個條件。"""
    return "[...document.querySelectorAll('#spkConds .spk-c')].filter((e) => " + json.dumps(list(names), ensure_ascii=False) + ".includes(e.dataset.spkC))"


def cols(*keys: str, rows: int = 6) -> str:
    """框名單的某幾欄：欄位標題＋前幾列的格子（藏起來的欄不算）。"""
    return ("((ths) => ths.length ? [...ths, ...[...document.querySelectorAll('#spkList tr.spk-r')].slice(0, " + str(rows) + ").flatMap((tr) => ths.map((th) => tr.cells[th.cellIndex]))]"
            " : document.querySelector('#spkList'))(" + json.dumps(list(keys)) + ".map((k) => document.querySelector('#spkList th[data-spk-sort=\"' + k + '\"]')).filter(Boolean))")


# 左邊那張圖是 iframe：框裡面開著的副圖；圖還沒好就框整張圖
SUBCHARTS = ("((a) => a.length ? a : document.querySelector('#spkPage .spk-fw'))"
             "([...((document.getElementById('spkFrame') || {}).contentDocument || document.createElement('div')).querySelectorAll('.slot-on')].filter((e) => e.getClientRects().length))")

# 左邊那張圖上面「盤別」那一排右邊的交易條件標籤（可融資、停券、有股期…）；還沒畫出來就框整張圖
FLAGS = ("((a) => a.length ? a : document.querySelector('#spkPage .spk-fw'))"
         "([...((document.getElementById('spkFrame') || {}).contentDocument || document.createElement('div')).querySelectorAll('#regStrip .rg-flags .flag-pill')].filter((e) => e.getClientRects().length))")

# 存過的條件：錄影時不能真的跳出「取名字」的視窗，先放一組當例子
SAVED = json.dumps([{"n": "主力投信一起買", "side": "b", "c": ["主力連買3天", "主力＋投信同時買"]}], ensure_ascii=False)

VIDEOS_PICK = [
    {
        "key": "pick-basic", "title": "選股頁怎麼用", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        "scenes": [
            pick_intro("選股頁，是用條件把股票挑出來。從首頁行情下面那排按鈕，按藍色的選股進去。", "首頁那排按鈕：🎯 選股（電腦才有）"),
            pick_open("左邊是K線圖，右邊上面是條件，下面是名單。名單只是符合條件，不是叫你買賣。",
                      "左邊 K 線圖；右上條件、右下名單（不是買賣指令）", "document.querySelector('#spkPage .spk-rcol')"),
            {"say": "左上角切多方或空方，兩邊的條件不一樣。", "cap": "左上角：多方／空方",
             "click": "#spkSide [data-spk-side=\"s\"]", "target": "#spkSide", "settle": 3000},
            {"say": "點一個條件，就列出股票。點好幾個，只留每一個都符合的，最多八個。", "cap": "點好幾個＝只留每個都符合的（最多 8 個）",
             "clickPick": "document.querySelector('#spkSide [data-spk-side=\"b\"]')", "click": "#spkConds [data-spk-c=\"主力＋投信同時買\"]", "target": "#spkSel", "settle": 3000},
            {"say": "條件後面的數字，是符合的檔數。剩幾，是再加這個條件，還剩幾檔。", "cap": "藍色數字＝符合幾檔；「剩」＝再加這個還剩幾檔",
             "pick": "((a) => a.find((e) => e.closest('.spk-grp').textContent.includes('外資・投信')) || a[0] || document.querySelector('#spkConds'))"
                     "([...document.querySelectorAll('#spkConds .spk-c:not(.on):not(.zero)')].filter((e) => e.querySelector('small')))", "settle": 900},
            {"say": "點名單的一列，或按鍵盤上下鍵，左邊就換成那一檔。", "cap": "點一列，或按 ↑ ↓ 鍵換股票",
             "keys": ["ArrowDown", "ArrowDown"], "keyGap": 1600, "target": "#spkList", "settle": 2500},
            {"say": "主力有兩種算法。老師分點，晚上六點半以後才有當天的。逐筆大單收盤就有，但檔數比較少。", "cap": "主力用：老師分點（18:30 後有當天）／逐筆大單",
             "pick": "[...document.querySelectorAll('#spkOpts [data-spk-main]')]"},
            {"say": "名單算到，可以從當天退回前一天。收盤、漲跌和籌碼，都換成那一天的。", "cap": "名單算到：當天／前一天",
             # 盤中和剛收盤有三顆（當天、前一天、前兩天）：前一天是 cd、prev 是前兩天；平常只有兩顆，prev 就是前一天
             "clickPick": "document.querySelector('#spkOpts [data-spk-asof=\"cd\"]') || document.querySelector('#spkOpts [data-spk-asof=\"prev\"]')",
             "pick": "[...document.querySelectorAll('#spkOpts [data-spk-asof]')]", "settle": 6000},
            {"say": "常用的條件，按名單上面的存成我的條件。下次在右上角的我的條件，一點就回來。開了自動同步，手機和 iPad 也有。", "cap": "「存成我的條件」→ 右上角「我的條件 ▾」；手機、iPad 也有",
             "eval": "(() => { try { condMerge(wl.data, " + SAVED + "); } catch (_){} const b = document.querySelector('#spkOpts [data-spk-asof=\"day\"]'); if (b) b.click(); })()",
             "click": "[data-spk-menu]", "pick": "[document.querySelector('[data-spk-menu]'), document.getElementById('spkMenu')]", "settle": 2500},
            {"say": "中間這條線可以左右拖，點兩下就還原。盤中名單會自己更新，不用重新整理。", "cap": "中間的線左右拖；盤中名單自己更新",
             "eval": "(() => { SPK.menu = false; try { localStorage.setItem('spkRW', '870'); } catch (_){} spkSplitApply(); spkRender(); })()", "target": "#spkSplit", "settle": 2500},
            {"say": "條件和名單中間這條橫線，可以上下拖。往上拖，下面的名單變高，可以多看幾檔。點兩下就還原。", "cap": "條件和名單中間的橫線：上下拖，點兩下還原",
             "eval": "(() => { try { localStorage.setItem('spkCH', '170'); } catch (_){} spkHSplitApply(); })()", "target": "#spkHSplit", "settle": 2500},
            {"say": "分頁列的第一個，是多方統計。它把全市場的股票，照當天成立幾個多方條件，從多排到少；日線、週線、月線各算一次。滑鼠停在數字上，看得到是哪幾個條件。", "cap": "第一個分頁「多方統計」：當天成立幾個條件，由多到少",
             "click": "#sptTabs [data-spk-tab=\"sts\"]", "target": "#spkList", "settle": 9000},
        ],
    },
    {
        "key": "pick-find", "title": "查個股、加入自選股", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        # 左邊那張圖的副圖先放主力、外資、投信買賣超（看得到幾格照圖的高度）
        "init": "try { localStorage.setItem('chartSubpPickBoll', 'bm,fi,tr'); } catch (_){}",
        "scenes": [
            pick_intro("想查一檔股票的主力和法人，也在選股頁。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股"),
            pick_open("左邊，股名下面這一格，就是查個股。代號或名稱都可以打。", "左邊股名下面：查個股（代號或名稱）", "document.querySelector('#spkPage .spk-find')"),
            {"say": "例如打華通，下面會跳出符合的股票。按Enter，或直接點它。", "cap": "打「華通」或「2313」→ 按 Enter 或點清單",
             "eval": "(() => { const q = document.getElementById('spkQ'); q.focus(); q.value = '華通'; q.dispatchEvent(new Event('input', { bubbles: true })); })()",
             "pick": "[document.getElementById('spkQ'), document.getElementById('spkQl')]", "settle": 1800},
            {"say": "上面就列出這一檔的收盤，還有主力、外資、投信、散戶各買賣超幾張。紅色是買超，綠色是賣超。旁邊的小字，是連買或連賣幾天。",
             "cap": "收盤、主力、外資、投信、散戶（紅買超、綠賣超）",
             "eval": "document.getElementById('spkQ').focus()", "keys": ["Enter"], "target": "#spkStock", "settle": 6000},
            {"say": "下面的K線圖和副圖也跟著換。點副圖左上角的名稱，可以換成外資、投信這些指標。", "cap": "副圖：點左上角的名稱換指標",
             "pick": SUBCHARTS, "settle": 2500},
            {"say": "也可以按麥克風，用講的。瀏覽器問能不能用麥克風，要按允許。", "cap": "🎤 按一下，講股票名稱或代號",
             "pick": "document.querySelector('#spkPage [data-vmic=\"spkQ\"]')"},
            {"say": "想留著看，按加入自選股，再選要放進哪一組。", "cap": "☆ 加入自選股 → 選分組",
             "click": "#spkWl .wl-star", "pick": "[document.querySelector('#spkWl .wl-star'), document.getElementById('wlPick')]", "settle": 1500},
            {"say": "加好會變成已在自選股。再按一次，就從自選股拿掉。", "cap": "★ 已在自選股（再按一次＝移除）",
             "clickPick": "document.querySelector('#wlPick [data-wlpick]')", "pick": "document.querySelector('#spkWl .wl-star')", "settle": 1500},
            {"say": "查完按下鍵，或點右邊的名單，就回到名單繼續看。", "cap": "按 ↓ 或點名單 → 回到名單",
             "keys": ["ArrowDown"], "target": "#spkList", "settle": 5000},
        ],
    },
    {
        "key": "pick-main", "title": "老師主力（分點）和名單每一欄", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        "scenes": [
            pick_intro("這支講老師主力，和名單每一欄。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股"),
            pick_open("老師主力，是買超最多的十五個分點，減掉賣超最多的十五個。二十日均量不到五百張的不列。",
                      "老師主力＝買超前 15 大分點 − 賣超前 15 大分點", group("老師主力")),
            {"say": "主力籌碼這一頁，最上面三排先看。籌碼十二訊號，數的是主力、外資、融資、權證，中了幾個。主力集中度那一排的小蝌蚪，是最近十天、二十天、五十天主力都買超，而且越近買得越兇。",
             "cap": "最上面三排：籌碼12訊號、主力集中度（小蝌蚪）、連三買", "eval": show_group("籌碼12訊號"), "pick": group("主力集中度"), "settle": 1500},
            {"say": "主力連買三天，就是連續三天以上都買超。五天、十天也一樣。", "cap": "主力連買 3 天／5 天／10 天",
             "eval": show_group("老師主力"), "pick": chips("主力連買3天", "主力連買5天", "主力連買10天")},
            {"say": "占股本，是買超張數除以股本；金額，是買超多少錢。各取全市場前一百名。", "cap": "占股本、金額：1／5／10 日，全市場前 100 名",
             "eval": show_group("老師主力"), "pick": chips("主力占股本1日", "主力占股本5日", "主力占股本10日", "主力占股本三個都進", "主力金額1日", "主力金額5日", "主力金額10日", "主力金額三個都進")},
            {"say": "集中度，是十日或二十日的主力買超，占成交量超過百分之十。", "cap": "集中度 10 日／20 日：占成交量超過 10%",
             "eval": show_group("老師主力"), "pick": chips("主力集中度10日", "主力集中度20日")},
            {"say": "大主力前二十，是把集中度、連買天數、占股本、金額，各排一次名次，加起來最前面的二十檔。跟量價那一頁的四樓梯皆呈多方一起點，就是籌碼最集中、走勢也往上的那幾檔。",
             "cap": "大主力前20：四個名次加起來最前面的 20 檔", "eval": show_group("老師主力"), "pick": chips("大主力前20")},
            {"say": "收集派發，是當天賣出的券商分點家數，減掉買進的家數。正的，是很多家在賣、少數幾家在收，叫收集。收集連三天，是連續三天以上都是正的；收集前二十，是當天家數最多的二十檔。名單上也多一欄收集。",
             "cap": "收集派發＝賣出的分點家數 − 買進的分點家數（正＝收集）", "eval": show_group("老師主力"), "pick": chips("收集連3天", "收集前20")},
            {"say": "籌碼連買那一排，後面有四顆同時買：主力加投信、主力加外資、三方一起，還有外資加投信。都是同一天一起買超就列，不用連三天。", "cap": "同時買：同一天一起買超就列，不用連三天",
             "eval": show_group("籌碼連買"), "pick": chips("主力＋投信同時買", "主力＋外資同時買", "主力＋外資＋投信同時買", "外資＋投信同時買")},
            {"say": "最後面的老師連三買，是四樓梯多方，加上外資到前一個交易日為止，連買三天以上。", "cap": "老師連三買＝四樓梯多方＋外資連買 3 天",
             "eval": show_group("籌碼連買"), "pick": chips("老師連三買")},
            {"say": "旁邊這顆上榜次數，不是條件。按一下，下面的名單會換成排行：這一週，每一檔上榜幾天、是哪幾天，還有上榜以後漲跌多少。上面可以看全部，也可以只看外資、主力加外資、主力，或是主力加投信。",
             "cap": "上榜次數：這一週上榜幾天、哪幾天、上榜後漲跌（可以只看外資、主力＋外資、主力、主力＋投信）", "eval": show_group("籌碼連買"), "pick": "[...document.querySelectorAll('#spkConds [data-twk-open]')]"},
            {"say": "再看右下的名單。值是成交值，單位億元。點標題就照那一欄排，再點一下反過來。", "cap": "收盤、漲跌%、值（億）；點標題排序",
             "click": "#spkList th[data-spk-sort=\"pct\"]", "pick": cols("price", "pct", "val"), "settle": 1500},
            {"say": "主力、外資、投信，單位是張。旁邊寫買三，就是連買三天；賣三，就是連賣三天。", "cap": "紅＝買超、綠＝賣超；買3＝連買 3 天",
             "click": "#spkList th[data-spk-sort=\"val\"]", "pick": cols("mf", "m5", "fi", "ti"), "settle": 1500},
            {"say": "散戶是近似值，等於外資加投信，再把正負號反過來。", "cap": "散戶（近似）＝ −（外資＋投信）", "pick": cols("rt")},
            {"say": "主力二十日，五日占股本，每一個條件都有。最後一欄符合，是它一共出現在幾個條件裡。", "cap": "主力20日、5日占%、符合（幾個條件）",
             "eval": "(() => { try { localStorage.setItem('spkRW', '880'); } catch (_){} spkSplitApply(); spkRender(); })()", "pick": cols("m20", "msh", "n"), "settle": 2000},
            {"say": "改點強勢股這一排，欄位會換成位階、月斜、連次連量、券資比、均量比。券資比二十以上是紅字，放空的人多。點竭盡訊號，會多一欄時間，盤中有大單時才會有資料。", "cap": "強勢股那幾排：位階、月斜%、連次／連量、券資比、均量比",
             "eval": "(() => { const b = document.querySelector('#spkSel [data-spk-clear]'); if (b) b.click(); })()",
             "clickPick": "((a) => a.find((e) => e.dataset.spkC === '飆風向上股') || a[0])([...(" + group("強勢股") + ").querySelectorAll('.spk-c:not(.zero)')])",
             "pick": cols("pos", "slope", "lots", "ssr", "vr"), "settle": 5000},
        ],
    },
    {
        "key": "pick-rev", "title": "營收・基本面那一排", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        "scenes": [
            pick_intro("這支講選股頁的營收、基本面條件。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股"),
            pick_open("營收、基本面這一排，用每個月的營收，和最新一季的毛利率、營業利益率來挑。只看近五日平均成交值零點五億以上的股票。",
                      "營收・基本面：月營收＋最新一季毛利率、營益率", group("營收")),
            {"say": "營收分數滿分五分，四分以上才列。年增大於百分之二十、五十，是最新一個月營收，比去年同月多這麼多。", "cap": "營收分數 ≥ 4、年增 ≥ 20%／50%",
             "eval": show_group("營收"), "pick": chips("營收分數≥4", "年增≥20%", "年增≥50%")},
            {"say": "近三個月年增都正、連續成長六個月以上，看的是成長有沒有持續。年增加速，是這個月的年增是正的，而且比上個月更高。剛轉正，是年增由負轉正的頭一兩個月。",
             "cap": "持續：近 3 月都正、連續 6 個月；轉強：年增加速、剛轉正", "eval": show_group("營收"), "pick": chips("近3月年增都正", "年增加速", "營收剛轉正", "連續成長≥6月")},
            {"say": "毛利率升、營益率升，是最新一季比去年同一季高。", "cap": "毛利率升、營益率升：最新一季比去年同季高",
             "eval": show_group("營收"), "pick": chips("毛利率升", "營益率升")},
            {"say": "點了這一排，名單多一欄年增百分比，旁邊小字是營收分數，照年增大到小排。可以再加主力連買三天這種條件，只留兩個都符合的。", "cap": "名單多一欄「年增%」（旁邊＝營收分數）",
             "eval": "(() => { try { localStorage.setItem('spkRW', '880'); } catch (_){} spkSplitApply(); const b = document.querySelector('#spkSel [data-spk-clear]'); if (b) b.click(); })()",   # 右邊拉寬一點：營收分數那個小字才列得下
             "clickPick": "((a) => a.find((e) => e.dataset.spkC === '年增加速') || a[0])([...(" + group("營收") + ").querySelectorAll('.spk-c:not(.zero)')])",
             "pick": cols("rv"), "settle": 4000},
            {"say": "切到空方，同一排換成營收年減、近三月年增都負、衰退擴大、剛轉負、毛利率降、營益率降。", "cap": "空方：年減、都負、衰退擴大、剛轉負、毛利率降、營益率降",
             "click": "#spkSide [data-spk-side=\"s\"]", "eval": show_group("營收"), "pick": group("營收"), "settle": 3000},
        ],
    },
    {
        "key": "pick-eps", "title": "EPS・本益比那一排", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        "scenes": [
            pick_intro("這支講選股頁的 EPS、本益比條件。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股"),
            pick_open("EPS、本益比這一排，在營收、基本面的下面。EPS 是每一股賺幾元，看每一季的財報。本益比、殖利率、股價淨值比，是交易所每天收盤後公布的。",
                      "EPS・本益比：每季財報的 EPS＋交易所每天公布的本益比、殖利率、淨值比", group("EPS")),
            {"say": "EPS 年增，是最新一季賺錢，而且比去年同一季多。後面有百分之五十的，是去年同季的一點五倍以上。創八季新高，是最新一季的 EPS，是最近兩年裡最高的。由虧轉盈，是去年同季虧損，這一季賺錢。",
             "cap": "EPS年增、年增≥50%、創8季新高、由虧轉盈", "eval": show_group("EPS"), "pick": chips("EPS年增", "EPS年增≥50%", "EPS創8季新高", "由虧轉盈")},
            {"say": "近四季 EPS 大於五元、十元，是最近四季加起來，等於最近一年每股賺幾元。", "cap": "近4季EPS ≥ 5 元／10 元：最近一年每股賺幾元",
             "eval": show_group("EPS"), "pick": chips("近4季EPS≥5", "近4季EPS≥10")},
            {"say": "本益比，是股價除以近四季 EPS，越低代表越便宜。這裡列十五倍以下、十倍以下的。虧損的公司沒有本益比，不會列進來。殖利率大於百分之五，是現金股利除以股價。股價低於淨值，是股價淨值比小於一。",
             "cap": "本益比 ≤ 15／10、殖利率 ≥ 5%、股價低於淨值", "eval": show_group("EPS"), "pick": chips("本益比≤15", "本益比≤10", "殖利率≥5%", "股價低於淨值")},
            {"say": "點了這一排，名單多一欄 EPS，是近四季合計，賺錢紅色、虧損綠色，旁邊小字是本益比，照 EPS 大到小排。可以再加營收年增、主力連買這些條件，只留每一個都符合的。", "cap": "名單多一欄「EPS」（旁邊小字＝本益比）",
             "eval": "(() => { try { localStorage.setItem('spkRW', '880'); } catch (_){} spkSplitApply(); const b = document.querySelector('#spkSel [data-spk-clear]'); if (b) b.click(); })()",   # 右邊拉寬一點：本益比那個小字才列得下
             "clickPick": "((a) => a.find((e) => e.dataset.spkC === 'EPS年增') || a[0])([...(" + group("EPS") + ").querySelectorAll('.spk-c:not(.zero)')])",
             "pick": cols("ep"), "settle": 4000},
            {"say": "切到空方，同一排換成 EPS 年減、創八季新低、由盈轉虧、單季虧損、近四季虧損，還有本益比四十倍以上、淨值比五倍以上。", "cap": "空方：EPS年減、創新低、轉虧、虧損、本益比 ≥ 40、淨值比 ≥ 5",
             "click": "#spkSide [data-spk-side=\"s\"]", "eval": show_group("EPS"), "pick": group("EPS"), "settle": 3000},
        ],
    },
    {
        "key": "pick-ic", "title": "XQ 細產業：先選細產業再篩", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        "scenes": [
            pick_intro("這支講選股頁的 XQ 細產業。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股"),
            pick_open("右邊上面，名單算到的下面，有一排 XQ 細產業。XQ 把股票分成九十三個細產業，像 IC 基板、散熱模組、機器人。",
                      "「XQ 細產業」那一排：93 個細產業", "document.getElementById('spkIc')"),
            {"say": "按選細產業，打開清單。每一格寫今天的漲跌，是成分股直接平均；小字是幾檔、漲幾檔、跌幾檔。多方，漲最多的排前面。", "cap": "清單：每個細產業今天漲跌、漲跌家數",
             "eval": "(() => { const b = document.querySelector('#spkSel [data-spk-clear]'); if (b) b.click(); })()",   # 第一次打開內定點著一個條件：先清掉，後面才示範「再點條件」
             "click": "[data-spk-icpop]", "pick": "document.getElementById('spkIcPop')", "settle": 3000},
            {"say": "點一個細產業，那一排就多一個標籤，名單只剩這個細產業的股票。", "cap": "點一個細產業 → 多一個標籤，名單只剩它的成分股",
             "clickPick": "((a) => a.find((e) => e.querySelector('.n').textContent === '機器人') || a[0])([...document.querySelectorAll('#spkIcPop .spk-ici')])",
             "pick": "document.getElementById('spkIcBar')", "settle": 3000},
            {"say": "關掉清單。還沒點條件的時候，先列全部成分股，照漲跌幅排。", "cap": "還沒點條件：先列全部成分股，照漲跌幅排",
             "eval": "(() => { const b = document.querySelector('[data-spk-icx]'); if (b) b.click(); })()", "pick": "document.getElementById('spkList')", "settle": 3000},
            {"say": "再點下面的條件，像主力連買，就只在這個細產業裡篩。已選那一行，會寫全市場有幾檔，方便比較。", "cap": "再點條件：只在這個細產業裡篩（旁邊寫全市場幾檔）",
             "eval": show_group("老師主力"),
             "clickPick": "((a) => a.find((e) => e.dataset.spkC === '主力連買3天') || a[0])([...(" + group("老師主力") + ").querySelectorAll('.spk-c:not(.zero)')])",
             "pick": "document.getElementById('spkSel')", "settle": 3500},
            {"say": "點了條件再打開清單，每一格多寫符合幾檔，也可以照符合檔數排，一眼看出哪個細產業符合的最多。", "cap": "清單多寫「符合 幾／幾 檔」，可以照符合檔數排",
             "eval": "(() => { const b = document.querySelector('[data-spk-icpop]'); if (b && !SPK.icOpen) b.click(); })()", "click": "[data-spk-icsort=\"ok\"]",
             "pick": "document.getElementById('spkIcPop')", "settle": 3000},
            {"say": "可以選好幾個，合起來算，最多五個。標籤上的叉拿掉一個，按不限回到全市場。選的細產業會記住，切空方也在。", "cap": "可選好幾個（最多 5 個）；× 拿掉、「不限」回全市場；會記住",
             "eval": "(() => { const b = document.querySelector('[data-spk-icx]'); if (b) b.click(); })()", "target": "#spkIcBar", "settle": 2500},
        ],
    },
    {
        "key": "pick-max", "title": "K 線圖右上：交易條件標籤和放大鈕", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        "scenes": [
            pick_intro("這支講選股頁K線圖右上角的兩個東西：交易條件的標籤，和放大鈕。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股"),
            pick_open("左邊K線圖上面，寫盤別的那一塊，右邊有一排小標籤，寫這一檔的交易條件。",
                      "K 線圖上面那一塊的右邊：交易條件的標籤", FLAGS),
            {"say": "用台積電當例子。標籤寫能不能融資、融券、現股當沖。不行的會用橘色底標出來，寫停資、停券、不可當沖。當沖限先買，是只能先買後賣。",
             "cap": "可融資／停資、可融券／停券、可現股當沖／當沖限先買／不可當沖",
             "eval": "spkFindGo('2330', '台積電')", "pick": FLAGS, "settle": 6000},
            {"say": "桃紅色的有股期、有小型股期，是這一檔有發行股票期貨。處置股是土黃色，會寫處置到哪一天。全市場的股票都有標，滑鼠移上去有說明。",
             "cap": "有股期、有小型股期（桃紅）；處置股（土黃）；全市場都有標", "pick": FLAGS, "settle": 2500},
            {"say": "圖的右上角，有一顆放大鈕。", "cap": "K 線圖右上角：「⛶ 放大」", "target": "[data-spk-max]", "settle": 2500},
            {"say": "按一下，K線圖放大到整頁，右邊的條件和名單先收起來，股名那一排還在。", "cap": "按一下：K 線圖放大到整頁",
             "click": "[data-spk-max]", "pick": "document.querySelector('#spkPage .spk-fw')", "settle": 4000},
            {"say": "放大的時候照樣可以換股。按鍵盤的上下鍵，或股名那一排的上一檔、下一檔。", "cap": "放大時照樣換股：↑ ↓ 鍵，或 ◀ 上一檔、下一檔 ▶",
             "eval": "(() => { SPK.find = ''; if (SPK.rows.length) spkPick(SPK.rows[0].code, false); })()", "pick": "document.querySelector('#spkStock .spk-nav')", "settle": 5000},
            {"say": "再按一次還原，或按 Esc，就回到左邊K線圖、右邊名單的樣子。", "cap": "再按一次「⛶ 還原」或按 Esc：回到原本的樣子",
             "click": "[data-spk-max]", "pick": "document.querySelector('#spkPage .spk-rcol')", "settle": 3500},
        ],
    },
]
