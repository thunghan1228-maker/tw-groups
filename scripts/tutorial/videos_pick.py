"""選股頁（/pick）的影片：2026-12-25 使用者「多一些新的選股…都把它做成影片，還有文字的都要做教學」。

三支：選股頁怎麼用、查個股＋加入自選股、老師主力（分點）＋名單每一欄。都從 /pick 開（record.js 會等每一組名單讀好），
第一段先關掉選股頁回首頁，紅框框入口按鈕，第二段再按開——選股頁關掉再開，左邊那張圖會重新載入，settle 要給夠。
旁白長度：用快取裡兩段配音量過，一秒大約唸 3.3 個字（不是 5～6 個字），每支抓 370 字以內。
"""
import json

PICK = "選股頁"

# 回首頁（給「在哪裡打開」那一段用）
HOME = "(() => { if (typeof SPK !== 'undefined' && SPK.on) spkClose(); window.scrollTo(0, 0); })()"


def pick_intro(say: str, cap: str, tab_key: str = "main") -> dict:
    """第一段：先換到這支要講的分頁（關掉再開會記住），再回首頁框入口按鈕。"""
    return {"say": say, "cap": cap, "eval": tab(tab_key) + HOME, "target": "#spkBtn", "settle": 4000}


def pick_open(say: str, cap: str, pick: str) -> dict:
    return {"say": say, "cap": cap, "click": "#spkBtn", "settle": 8000, "pick": pick}


def group(name: str) -> str:
    """條件區裡的某一排（左邊寫著這一排的名字）。"""
    return ("[...document.querySelectorAll('#spkConds .spk-grp')].find((e) => e.querySelector('.spk-gl').textContent.trim().startsWith('" + name + "'))")


def show_group(name: str) -> str:
    """把那一排捲到「技術篩選」那一條的下面（一次框好幾顆條件時，先讓它們都看得到）。"""
    return ("(() => { const g = " + group(name) + ", box = document.getElementById('spkConds'), bar = document.getElementById('sptTech'); if (g) box.scrollTop += g.getBoundingClientRect().top"
            " - Math.max(box.getBoundingClientRect().top, bar ? bar.getBoundingClientRect().bottom : 0) - 4; })();")


# 看得到的才框：條件要在「技術篩選」那一條下面、名單要在標題列下面（捲到外面的不算，不然紅框會跑出去）
VIS = ("((a, box, bar) => { const b = document.getElementById(box).getBoundingClientRect(), t = bar ? Math.max(b.top, bar.getBoundingClientRect().bottom) : b.top;"
       " const v = a.filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= t - 2 && r.bottom <= b.bottom + 2; }); return v.length ? v : a.slice(0, 1); })")


def row(name: str) -> str:
    """框某一排：左邊的名字＋看得到的每一顆條件。"""
    return ("(() => { " + show_group(name) + " return " + VIS + "(((g) => [g.querySelector('.spk-gl'), ...g.querySelectorAll('.spk-c')])(" + group(name) + "), 'spkConds', document.getElementById('sptTech')); })()")


def mark(*names: str) -> str:
    """把講到的那幾顆塗黃、加紅邊（好幾顆擠在一起時，光看紅框分不出是哪幾顆）；不給名字＝拿掉。跟 videos_pickb.py 的 __sp.mark 一樣。"""
    return mark_css(*[f'#spkConds .spk-c[data-spk-c="{n}"]' for n in names])


def mark_css(*q: str) -> str:
    """同一種塗黃、紅邊，直接給 CSS 選擇器（例如標出哪一個分頁）。"""
    css = (",".join(q) + "{outline:3px solid #ff2d2d!important;outline-offset:1px;background:#fff3a3!important;color:#111827!important;opacity:1!important;}"
           + ",".join(x + " *" for x in q) + "{color:#111827!important;opacity:1!important;}") if q else ""
    return ("(() => { let s = document.getElementById('tutHi'); if (!s) { s = document.createElement('style'); s.id = 'tutHi'; document.head.appendChild(s); } s.textContent = " + json.dumps(css, ensure_ascii=False) + "; })();")


def talk(name: str, *names: str) -> dict:
    """講某一排裡的某幾顆：捲到那一排、塗黃、框起來。"""
    return {"eval": show_group(name) + mark(*names), "pick": chips(*names)}


def tab(key: str) -> str:
    """換到條件的哪一個分頁（按那顆分頁，跟使用者自己按一樣）。"""
    return "(() => { const b = document.querySelector('#sptTabs [data-spk-tab=\"" + key + "\"]'); if (b && !b.classList.contains('on')) b.click(); })();"


STS_OFF = "(() => { const b = document.querySelector('#spkSel [data-sts-off]'); if (b) b.click(); })();"   # 名單上面的「✕ 關掉統計」：不關，後面的名單會一直是統計
CLEAR = "(() => { const b = document.querySelector('#spkSel [data-spk-clear]'); if (b) b.click(); })();"   # 「② 條件組合」的「清除」


def wide(px: int = 880) -> str:
    """右邊（條件、名單）拉寬一點：名單後面那幾欄才看得到。"""
    return "(() => { try { localStorage.setItem('spkRW', '" + str(px) + "'); } catch (_){} spkSplitApply(); spkRender(); })();"


def chips(*names: str) -> str:
    """框好幾個條件。"""
    return VIS + "([...document.querySelectorAll('#spkConds .spk-c')].filter((e) => " + json.dumps(list(names), ensure_ascii=False) + ".includes(e.dataset.spkC)), 'spkConds', document.getElementById('sptTech'))"


def tall(px: int) -> str:
    """條件那一塊拉高或拉矮（跟使用者拖那條橫線一樣）：講條件時拉高、講名單時拉矮。"""
    return "(() => { try { localStorage.setItem('spkCH', '" + str(px) + "'); } catch (_){} spkHSplitApply(); })();"


# 一打開右邊就先拉寬：條件折的行比較少，一排放得下
WIDE = "try { localStorage.setItem('spkRW', '820'); } catch (_){}"


def cols(*keys: str, rows: int = 6) -> str:
    """框名單的某幾欄：欄位標題＋前幾列的格子（藏起來的欄不算）。"""
    return ("((ths) => ths.length ? [...ths, ...[...document.querySelectorAll('#spkList tr.spk-r')].filter((tr) => { const l = document.getElementById('spkList').getBoundingClientRect(), h = ths[0].getBoundingClientRect(), r = tr.getBoundingClientRect(); return r.top >= h.bottom - 2 && r.bottom <= l.bottom + 2; }).slice(0, " + str(rows) + ").flatMap((tr) => ths.map((th) => tr.cells[th.cellIndex]))]"
            " : document.querySelector('#spkList'))(" + json.dumps(list(keys)) + ".map((k) => document.querySelector('#spkList th[data-spk-sort=\"' + k + '\"]')).filter(Boolean))")


# 左邊那張圖是 iframe：框裡面開著的副圖；圖還沒好就框整張圖
SUBCHARTS = ("((a) => a.length ? a : document.querySelector('#spkPage .spk-fw'))"
             "([...((document.getElementById('spkFrame') || {}).contentDocument || document.createElement('div')).querySelectorAll('.slot-on')].filter((e) => e.getClientRects().length))")

FRAME = "document.getElementById('spkFrame').contentDocument"   # 左邊那張圖（iframe）裡面

# 左邊那張圖上面「支撐、壓力」那一排右邊的交易條件標籤（可融資、停券、有股期…）；還沒畫出來就框整張圖
FLAGS = ("((a) => a.length ? a : document.querySelector('#spkPage .spk-fw'))"
         "([...((document.getElementById('spkFrame') || {}).contentDocument || document.createElement('div')).querySelectorAll('#regStrip .rg-flags .flag-pill')].filter((e) => e.getClientRects().length))")

# 存過的條件：錄影時不能真的跳出「取名字」的視窗，先放一組當例子
SAVED = json.dumps([{"n": "主力投信一起買", "side": "b", "c": ["主力連買3天", "主力＋投信同時買"]}], ensure_ascii=False)

VIDEOS_PICK = [
    {
        "key": "pick-basic", "title": "選股頁怎麼用", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        "scenes": [
            pick_intro("選股頁，用條件把股票挑出來。電腦，按首頁那排藍色的選股。手機，按最下面的選股，再按新版選股。", "電腦：🎯 選股｜手機：🎯 選股 → 🎯 新版選股"),
            pick_open("左邊是K線圖，右邊上面是條件，下面是名單。",
                      "左邊 K 線圖、右上條件、右下名單", "document.querySelector('#spkPage .spk-rcol')"),
            {"say": "左上角切多方或空方，兩邊的條件不一樣。", "cap": "左上角：多方／空方",
             "click": "#spkSide [data-spk-side=\"s\"]", "target": "#spkSide", "settle": 3000},
            {"say": "條件分成十五頁，點名稱換頁。第一頁多方統計，把股票照當天成立幾個多方條件，由多排到少；再點別頁的條件，就只留兩邊都符合的。", "cap": "多方統計：照成立幾個排，還能跟別頁的條件交集",
             "clickPick": "document.querySelector('#spkSide [data-spk-side=\"b\"]')", "click": "#sptTabs [data-spk-tab=\"sts\"]", "target": "#sptTabs", "settle": 7000},
            {"say": "其他頁都是一顆一顆的條件，點一個就列出股票。點好幾個，只留每一個都符合的，最多十二個。點過的排在中間這一塊，可以拿掉。", "cap": "點好幾個＝只留每個都符合的（最多 12 個）",
             "eval": STS_OFF + tab("main"), "click": "#spkConds [data-spk-c=\"主力＋投信同時買\"]", "target": "#spkSel", "settle": 3000},
            {"say": "條件後面的數字，是符合幾檔。滑鼠停上去，中間會寫這個條件怎麼算。", "cap": "後面的數字＝符合幾檔；滑鼠停上去看怎麼算",
             "eval": show_group("外資・投信"), "hover": chips("外資連買3天") + "[0]", "pick": "[..." + chips("外資連買3天") + ", document.getElementById('sptWhy')]", "settle": 900},
            {"say": "點名單的一列，或按鍵盤上下鍵，左邊就換成那一檔。", "cap": "點一列，或按 ↑ ↓ 鍵換股票",
             "keys": ["ArrowDown", "ArrowDown"], "keyGap": 1600, "target": "#spkList", "settle": 2500},
            {"say": "主力有兩種算法。老師分點，晚上七點多才有當天的。逐筆大單收盤就有，但檔數比較少。", "cap": "老師分點：晚上七點多｜逐筆大單：收盤就有",
             "pick": "[...document.querySelectorAll('#spkOpts [data-spk-main]')]"},
            {"say": "名單算到，可以退回前一天。收盤、漲跌和籌碼，都換成那一天的。", "cap": "名單算到：當天／前一天",
             # 盤中和剛收盤有三顆（當天、前一天、前兩天）：前一天是 cd、prev 是前兩天；平常只有兩顆，prev 就是前一天
             "clickPick": "document.querySelector('#spkOpts [data-spk-asof=\"cd\"]') || document.querySelector('#spkOpts [data-spk-asof=\"prev\"]')",
             "pick": "[...document.querySelectorAll('#spkOpts [data-spk-asof]')]", "settle": 6000},
            {"say": "常用的條件，按中間這顆藍色的，存成我的條件。", "cap": "藍色大鈕「存成我的條件」",
             "eval": "(() => { const b = document.querySelector('#spkOpts [data-spk-asof=\"day\"]'); if (b) b.click(); })()", "hover": "[1010, 660]", "pick": "[...document.querySelectorAll('#spkPage [data-spk-save]')].find((e) => e.getClientRects().length)", "settle": 2500},
            {"say": "下次在分頁上面的我的條件，一點就回來。開了自動同步，手機和 iPad 也有。", "cap": "下次按「★ 我的條件」，一點就回來",
             "eval": "(() => { try { condMerge(wl.data, " + SAVED + "); } catch (_){} const b = document.querySelector('#spkOpts [data-spk-asof=\"day\"]'); if (b) b.click(); })()",
             "click": "#spkAct [data-spk-menu]", "pick": "[document.querySelector('#spkAct [data-spk-menu]'), document.getElementById('spkMenu')]", "settle": 2500, "hover": "[1010, 660]"},
            {"say": "左右中間這條線可以拖，調圖和名單的寬度。", "cap": "直的線：左右拖，調寬度",
             "eval": "SPK.menu = false; " + wide(820), "target": "#spkSplit", "settle": 2500},
            {"say": "條件和名單中間這條橫線，往上拖，名單就多看幾檔，點兩下還原。名單只是符合條件，不是買賣指令。", "cap": "橫的線：上下拖，調高度；點兩下還原",
             "eval": tall(120), "target": "#spkHSplit", "settle": 2000},
        ],
    },
    {
        "key": "pick-find", "title": "查個股、加入自選股", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        # 左邊那張圖的副圖先放主力、外資、投信買賣超（樓梯版那一份；這三種日線才有；內定就是日線）
        "init": "try { localStorage.setItem('chartSubpPickRef', 'bm,fi,tr'); } catch (_){}",
        "scenes": [
            pick_intro("想查一檔股票的主力和法人，也在選股頁。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股"),
            pick_open("左邊，股名下面這一格，就是查個股。代號或名稱都可以打。", "左邊股名下面：查個股（代號或名稱）", "document.querySelector('#spkPage .spk-find')"),
            {"say": "例如打華通，下面會跳出符合的股票。按Enter，或直接點它。", "cap": "打「華通」或「2313」→ 按 Enter 或點清單",
             "eval": "(() => { const q = document.getElementById('spkQ'); q.focus(); q.value = '華通'; q.dispatchEvent(new Event('input', { bubbles: true })); })()",
             "pick": "[document.getElementById('spkQ'), document.getElementById('spkQl')]", "settle": 1800},
            {"say": "上面就列出這一檔的價位，還有主力、外資、投信、散戶各買賣超幾張。紅色是買超，綠色是賣超。旁邊的小字，是連買或連賣幾天。",
             "cap": "主力、外資、投信、散戶：紅買超、綠賣超",
             "eval": "document.getElementById('spkQ').focus()", "keys": ["Enter"], "target": "#spkStock", "settle": 6000},
            {"say": "下面的K線圖也跟著換，一開始是日線。圖的下面，就看得到主力、外資每天買賣幾張。", "cap": "K 線圖（日線）下面：主力、外資每天買賣幾張",
             "eval": "void 0", "pick": SUBCHARTS, "settle": 3000},
            {"say": "點副圖左上角的名稱，可以換成投信、散戶這些指標。", "cap": "副圖：點左上角的名稱換指標",
             "clickPick": "[..." + FRAME + ".querySelectorAll('.slot-on .subp-name')].find((e) => e.getClientRects().length)",
             "pick": "((d) => [d.querySelector('#subpPop'), ...[...d.querySelectorAll('.slot-on .subp-name')].filter((e) => e.getClientRects().length).slice(0, 1)])(" + FRAME + ")", "settle": 2000},
            {"say": "也可以按麥克風，用講的。瀏覽器問能不能用麥克風，要按允許。", "cap": "🎤 按一下，講股票名稱或代號",
             "eval": "(() => { const w = document.getElementById('spkFrame').contentWindow; if (w.subpPickClose) w.subpPickClose(); })()",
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
        "key": "us-stock", "title": "打美股代號，也能看 K 線", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        "scenes": [
            pick_intro("美股的個股，現在也能看。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股"),
            pick_open("左邊，股名下面這一格，平常打台股代號，美股代號也打在這裡。", "左邊股名下面：查個股", "document.querySelector('#spkPage .spk-find')"),
            {"say": "例如打NVDA。下面會跳出輝達，旁邊寫著美股。打中文名字，像輝達、蘋果，也找得到。", "cap": "打「NVDA」或「輝達」",
             "eval": "(() => { const q = document.getElementById('spkQ'); q.focus(); q.value = 'NVDA'; q.dispatchEvent(new Event('input', { bubbles: true })); })()",
             "pick": "[document.getElementById('spkQ'), document.getElementById('spkQl')]", "settle": 1800},
            {"say": "按Enter，K線圖就換成輝達，一開始是日線。上面是價格和漲跌，單位是美元。", "cap": "按 Enter → 日線，價格是美元",
             "eval": "document.getElementById('spkQ').focus()", "keys": ["Enter"], "target": "#spkFrame", "settle": 7000},
            {"say": "美股沒有主力、外資、投信這些籌碼，那幾格是空的，這是正常的。", "cap": "美股沒有主力、外資、投信的資料",
             "eval": "void 0", "target": "#spkStock", "settle": 900},
            # 看盤版面
            {"say": "看盤版面也可以。每一格上面都有打代號，打AAPL，按Enter，就是蘋果。", "cap": "看盤版面：格子上面「打代號」",
             "eval": "(async () => { if (SPK.on) spkClose(); await new Promise((r) => setTimeout(r, 1500)); openXqBoard(); setTimeout(() => { const b = document.querySelector('#xqBoard [data-xqb-layout=\"2x1\"]'); if (b) b.click(); setTimeout(() => { const i = document.querySelector('#xqbGrid [data-xqb-input=\"0\"]'); i.value = 'AAPL'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, 1500); }, 1500); })()", "settle": 11000, "pick": "document.querySelector('#xqbGrid')"},
            {"say": "排成二乘一，左邊看K線，右邊自動打開同一檔的走勢圖。盤前、盤後，還有台灣白天的夜盤，都接在一起。", "cap": "2×1：左 K 線、右走勢圖（含盤前盤後）",
             "eval": "void 0", "settle": 2000, "pick": "document.querySelector('#xqbGrid [data-xqb-pane=\"1\"]')"},
            {"say": "也能放進自選股。在自選股分頁的那一格打代號，按Enter，選要加到哪一組，成交、漲跌就會跟著更新。這些只是幫你看盤，不是買賣指令。", "cap": "自選股也能加美股",
             "eval": "(() => { const t = document.querySelector('#xqbQuote [data-xqb-qtab=\"wl\"]'); if (t) t.click(); setTimeout(() => { const i = document.getElementById('xqbWlAdd'); i.focus(); i.value = 'NVDA'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); setTimeout(() => { const b = document.querySelector('#xqCtxMenu [data-i=\"1\"]'); if (b) b.click(); }, 2600); }, 1200); })()", "settle": 8000, "pick": "document.querySelector('#xqbQuote')"},
        ],
    },
    {
        "key": "pick-main", "title": "老師主力（分點）和名單每一欄", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810], "init": WIDE,
        "scenes": [
            pick_intro("這支講老師主力，和名單每一欄。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股"),
            pick_open("分頁主力籌碼，往下找老師主力。它是買超最多的十五個分點，減掉賣超最多的十五個。",
                      "老師主力＝買超前 15 大 − 賣超前 15 大分點", row("老師主力")),
            {"say": "主力連買三天、五天、十天，是連續這麼多天以上都買超。", "cap": "主力連買 3 天／5 天／10 天",
             **talk("老師主力", "主力連買3天", "主力連買5天", "主力連買10天")},
            {"say": "占股本，是買超張數除以股本；金額，是買超多少錢，各取全市場前一百名。三個都進，是一日、五日、十日都在裡面。", "cap": "占股本、金額：1／5／10 日，全市場前 100 名",
             **talk("老師主力", "主力占股本1日", "主力占股本5日", "主力占股本10日", "主力占股本三個都進", "主力金額1日", "主力金額5日", "主力金額10日", "主力金額三個都進")},
            {"say": "集中度，是主力買超占成交量超過百分之十。大主力前二十，是四種名次加起來，最前面的二十檔。", "cap": "集中度：超過成交量 10%；大主力前20",
             **talk("老師主力", "主力集中度10日", "主力集中度20日", "大主力前20")},
            {"say": "再往下，收集，是很多家分點在賣、少數幾家在買。", "cap": "收集：很多家在賣、少數幾家在買",
             **talk("收集派發", "收集連3天", "收集前20")},
            {"say": "籌碼連買那一排的同時買，是同一天一起買超就列。最後的老師連三買，是主力和外資，或主力和投信，都連買三天以上，而且當天也還在買。", "cap": "同時買：同一天一起買超；老師連三買",
             **talk("籌碼連買", "主力＋投信同時買", "主力＋外資同時買", "主力＋外資＋投信同時買", "外資＋投信同時買", "老師連三買")},
            {"say": "虛線框的不是條件。上榜次數，看這一週每一檔上榜幾天。預估名單，用現在的價格先算今天會有誰。", "cap": "虛線框不是條件：上榜次數、預估名單",
             "eval": show_group("籌碼連買") + mark(), "click": "#spkConds [data-twk-open]", "pick": "[...document.querySelectorAll('#spkConds [data-twk-open], #spkConds [data-slv-open]')]", "settle": 3000},
            {"say": "再看右下的名單。點標題，就照那一欄排。名稱旁邊的策略，是它一共符合幾個條件。", "cap": "點標題排序；「策略」＝一共符合幾個條件",
             "eval": "(() => { if (SPK.tw) document.querySelector('#spkConds [data-twk-open]').click(); })();" + tall(140),
             "click": "#spkList th[data-spk-sort=\"n\"]", "pick": cols("n"), "settle": 1800},
            {"say": "主力、外資、投信的單位是張，紅色買超、綠色賣超，小字是連買幾天。散戶是近似值，外資加投信，正負反過來。", "cap": "紅＝買超、綠＝賣超；散戶是近似值",
             "eval": wide(), "click": "#spkList th[data-spk-sort=\"mf\"]", "pick": cols("mf", "m5", "fi", "ti", "rt"), "settle": 1800},
            {"say": "換到分頁強勢股，點一個條件，會多出位階、月斜、連次連量、券資比、均量比這幾欄。名單只是符合條件，不是買賣指令。", "cap": "分頁「強勢股」：多位階、月斜這幾欄",
             "eval": CLEAR + tab("st"),
             "clickPick": "((a) => a.find((e) => e.dataset.spkC === '飆風向上股') || a[0])([...(" + group("強勢股") + ").querySelectorAll('.spk-c:not(.zero)')])",
             "pick": cols("pos", "slope", "lots", "ssr", "vr"), "settle": 5000},
        ],
    },
    {
        "key": "pick-rev", "title": "營收・基本面那一排", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        "scenes": [
            pick_intro("這支講選股頁的營收、基本面條件。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股", "rev"),
            pick_open("右邊點分頁營收、EPS，第一排就是。用每個月的營收，和最新一季的毛利率、營業利益率來挑，只看近五日平均成交值零點五億以上的股票。",
                      "分頁「營收・EPS」→ 第一排「營收・基本面」", "[document.querySelector('#sptTabs [data-spk-tab=\"rev\"]'), ..." + row("營收") + "]"),
            {"say": "營收分數滿分五分，四分以上才列。年增百分之二十、五十，是最新一個月營收，比去年同月多這麼多以上。", "cap": "營收分數 ≥ 4、年增 ≥ 20%／50%",
             **talk("營收", "營收分數≥4", "年增≥20%", "年增≥50%")},
            {"say": "近三個月年增都正、連續成長六個月以上，看的是成長有沒有持續。年增加速，是這個月的年增是正的，而且比上個月更高。剛轉正，是年增由負轉正的頭一兩個月。",
             "cap": "持續：近3月、連續6月；轉強：加速、剛轉正", **talk("營收", "近3月年增都正", "年增加速", "營收剛轉正", "連續成長≥6月")},
            {"say": "毛利率升、營益率升，是最新一季比去年同一季高。", "cap": "毛利率升、營益率升：最新一季比去年同季高",
             **talk("營收", "毛利率升", "營益率升")},
            {"say": "點了這一排，名單多一欄年增百分比，旁邊小字是營收分數，照年增大到小排。可以再加主力連買三天這種條件，只留兩個都符合的。", "cap": "名單多一欄「年增%」（旁邊＝營收分數）",
             "eval": wide() + CLEAR + mark(),   # 右邊拉寬一點：營收分數那個小字才列得下
             "clickPick": "((a) => a.find((e) => e.dataset.spkC === '年增加速') || a[0])([...(" + group("營收") + ").querySelectorAll('.spk-c:not(.zero)')])",
             "pick": cols("rv"), "settle": 4000},
            {"say": "切到空方，同一排換成年減、衰退擴大、剛轉負、毛利率降、營益率降。名單只是符合條件，不是買賣指令。", "cap": "空方：年減、衰退擴大、剛轉負、毛利率降",
             "click": "#spkSide [data-spk-side=\"s\"]", "eval": show_group("營收"), "pick": row("營收"), "settle": 3000},
        ],
    },
    {
        "key": "pick-eps", "title": "EPS・本益比那一排", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        "scenes": [
            pick_intro("這支講選股頁的 EPS、本益比條件。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股", "rev"),
            pick_open("右邊點分頁營收、EPS，第二排就是。EPS 是每一股賺幾元，看每一季的財報。本益比、殖利率、淨值比，是交易所每天收盤後公布的。",
                      "分頁「營收・EPS」→ 第二排「EPS・本益比」", "(() => { " + mark_css("#sptTabs [data-spk-tab='rev']") + " return " + row("EPS") + "; })()"),   # 分頁用紅邊標，紅框只框第二排（不然會框到第一排捲掉一半的）
            {"say": "EPS 年增，是最新一季賺錢，而且比去年同一季多；寫百分之五十的，是一點五倍以上。創八季新高，是最近兩年裡最高的。由虧轉盈，是去年同季虧損，這一季賺錢。",
             "cap": "EPS年增、年增≥50%、創8季新高、由虧轉盈", **talk("EPS", "EPS年增", "EPS年增≥50%", "EPS創8季新高", "由虧轉盈")},
            {"say": "近四季 EPS 五元、十元以上，是最近一年每股一共賺幾元。", "cap": "近4季EPS ≥ 5 元／10 元：最近一年每股賺幾元",
             **talk("EPS", "近4季EPS≥5", "近4季EPS≥10")},
            {"say": "本益比，是股價除以近四季 EPS，越低越便宜；虧損的公司沒有本益比，不會列。殖利率，是現金股利除以股價，百分之五以上才列。股價低於淨值，是淨值比小於一。",
             "cap": "本益比 ≤ 15／10、殖利率 ≥ 5%、股價低於淨值", **talk("EPS", "本益比≤15", "本益比≤10", "殖利率≥5%", "股價低於淨值")},
            {"say": "點了這一排，名單多一欄 EPS，是近四季合計，旁邊小字是本益比，照 EPS 大到小排。可以再加營收年增這些條件，只留每一個都符合的。", "cap": "名單多一欄「EPS」（旁邊小字＝本益比）",
             "eval": wide() + CLEAR + mark(),   # 右邊拉寬一點：本益比那個小字才列得下
             "clickPick": "((a) => a.find((e) => e.dataset.spkC === 'EPS年增') || a[0])([...(" + group("EPS") + ").querySelectorAll('.spk-c:not(.zero)')])",
             "pick": cols("ep"), "settle": 4000},
            {"say": "切到空方，換成 EPS 年減、創新低、虧損，還有本益比四十倍以上、淨值比五倍以上。名單只是符合條件，不是買賣指令。", "cap": "空方：EPS年減、虧損、本益比 ≥ 40",
             "click": "#spkSide [data-spk-side=\"s\"]", "eval": show_group("EPS"), "pick": row("EPS"), "settle": 3000},
        ],
    },
    {
        "key": "pick-ic", "title": "XQ 細產業：先選細產業再篩", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        "scenes": [
            pick_intro("這支講選股頁的 XQ 細產業。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股"),
            pick_open("右邊上面，名單算到的下面，有一排 XQ 細產業。XQ 把股票分成九十三個細產業，像 IC 基板、散熱模組、機器人。",
                      "「XQ 細產業」那一排：93 個細產業", "document.getElementById('spkIc')"),
            {"say": "按選細產業，打開清單。每一格寫今天的漲跌，是成分股直接平均；小字是幾檔、漲幾檔、跌幾檔。多方，漲最多的排前面。", "cap": "清單：每個細產業今天漲跌、漲跌家數",
             "eval": CLEAR,   # 第一次打開內定點著一個條件：先清掉，後面才示範「再點條件」
             "click": "[data-spk-icpop]", "pick": "document.getElementById('spkIcPop')", "settle": 3000},
            {"say": "點一個細產業，那一排就多一個標籤，名單只剩這個細產業的股票。", "cap": "點一個 → 多一個標籤，只剩它的股票",
             "clickPick": "((a) => a.find((e) => e.querySelector('.n').textContent === '機器人') || a[0])([...document.querySelectorAll('#spkIcPop .spk-ici')])",
             "pick": "document.getElementById('spkIcBar')", "settle": 3000},
            {"say": "關掉清單。還沒點條件的時候，先列全部成分股，照漲跌幅排。", "cap": "還沒點條件：先列全部成分股，照漲跌幅排",
             "eval": "(() => { const b = document.querySelector('[data-spk-icx]'); if (b) b.click(); })()", "pick": "document.getElementById('spkList')", "settle": 3000},
            {"say": "再點下面的條件，像主力連買三天，就只在這個細產業裡篩。已選那一行，會寫全市場有幾檔，方便比較。", "cap": "再點條件：只在這個細產業裡篩",
             "eval": show_group("老師主力"),
             "clickPick": "((a) => a.find((e) => e.dataset.spkC === '主力連買3天') || a[0])([...(" + group("老師主力") + ").querySelectorAll('.spk-c:not(.zero)')])",
             "pick": "document.getElementById('spkSel')", "settle": 3500},
            {"say": "點了條件再打開清單，每一格多寫符合幾檔，也可以照符合檔數排，一眼看出哪個細產業符合的最多。", "cap": "清單多寫「符合 幾／幾 檔」，可以照符合檔數排",
             "eval": "(() => { const b = document.querySelector('[data-spk-icpop]'); if (b && !SPK.icOpen) b.click(); })()", "click": "[data-spk-icsort=\"ok\"]",
             "pick": "document.getElementById('spkIcPop')", "settle": 3000},
            {"say": "可以選好幾個，合起來算，最多五個。標籤上的叉拿掉一個，按不限回到全市場。選的細產業會記住，切空方也在。名單只是符合條件，不是買賣指令。", "cap": "最多 5 個；× 拿掉、「不限」回全市場",
             "eval": "(() => { const b = document.querySelector('[data-spk-icx]'); if (b) b.click(); })()", "target": "#spkIcBar", "settle": 2500},
        ],
    },
    {
        "key": "pick-max", "title": "K 線圖右上：交易條件標籤和放大鈕", "section": PICK, "tab": None, "page": "/pick", "vp": [1440, 810],
        "scenes": [
            pick_intro("這支講選股頁K線圖右上角的兩個東西：交易條件的標籤，和放大鈕。先按首頁那排按鈕裡，藍色的選股。", "首頁那排按鈕：🎯 選股"),
            pick_open("左邊K線圖上面，寫支撐、壓力的那一排，最右邊有幾個小標籤，寫這一檔的交易條件。",
                      "K 線圖上面，寫支撐、壓力那一排的最右邊", FLAGS),
            {"say": "用台積電當例子。標籤寫能不能融資、融券、現股當沖。不行的會用橘色底標出來，寫停資、停券、不可當沖。當沖限先買，是只能先買後賣。",
             "cap": "能不能融資、融券、現股當沖",
             "eval": "spkFindGo('2330', '台積電')", "pick": FLAGS, "settle": 6000},
            {"say": "桃紅色的有股期、有小型股期，是這一檔有發行股票期貨。處置股是土黃色，會寫處置到哪一天。全市場的股票都有標，滑鼠移上去有說明。",
             "cap": "桃紅＝有股期、小型股期；土黃＝處置股", "pick": FLAGS, "settle": 2500},
            {"say": "圖的右上角，有一顆放大鈕。", "cap": "K 線圖右上角：「⛶ 放大」", "target": "[data-spk-max]", "settle": 2500},
            {"say": "按一下，K線圖放大到整頁，右邊的條件和名單先收起來，股名那一排還在。", "cap": "按一下：K 線圖放大到整頁",
             "click": "[data-spk-max]", "pick": "document.querySelector('#spkPage .spk-fw')", "settle": 4000},
            {"say": "放大的時候照樣可以換股。按鍵盤的上下鍵，或股名那一排的上一檔、下一檔。", "cap": "放大時照樣換股：↑ ↓ 鍵、上一檔、下一檔",
             "eval": "(() => { SPK.find = ''; if (SPK.rows.length) spkPick(SPK.rows[0].code, false); })()", "pick": "document.querySelector('#spkStock .spk-nav')", "settle": 5000},
            {"say": "再按一次還原，或按 Esc，就回到左邊K線圖、右邊名單的樣子。", "cap": "再按一次「⛶ 還原」或按 Esc：回到原本的樣子",
             "click": "[data-spk-max]", "pick": "document.querySelector('#spkPage .spk-rcol')", "settle": 3500},
        ],
    },
]
