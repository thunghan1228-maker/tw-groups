"""教學影片內容（2026-10-13 使用者：訊號教學的文字之外，每個功能一支影音教學）。

每支：key（檔名）、title、section（清單分組）、tab（對應的訊號中心分頁，訊號教學裡的「▶ 看影片」用）、scenes。
每段 scene：
  say    旁白（女聲唸的，照「? 訊號教學」的規則寫；規則改了兩邊一起改）
  cap    字幕（畫面下方大字，比旁白短，抓重點）
  tab    先切到訊號中心這個分頁（signalCenterState.activeTab）
  eval   先在網頁裡執行這段 JS
  clickPick 先點這個元素（JS 運算式，回傳元素；例如 __tutFind('#swingModal .chart-tab', '籌碼面')）
  click  先點這個元素（CSS 選擇器）
  pick   紅框框住這個元素（JS 運算式，回傳元素，會捲過去）
  scroll 捲到這個元素
  target 紅框框住這個元素（沒有就不框）
  settle 動作後等幾毫秒再上字幕（預設 900）
__tutFind(sel, text)：sel 裡面看得到、文字含 text 的元素，取文字最短的（record.js 注入）。
"""

SC = "盤中訊號中心"
ROW = "#signalBody .signal-row:not(.signal-col-labels)"
LABELS = "#signalBody .signal-col-labels"
TAB = '#signalTabsBar .signal-tab[data-kind="{}"]'

TB = "下方工具列"
# 905 突破名單是「盤中開著網頁才記得到」（存在這台瀏覽器），收盤後錄影是空的：錄影時照收盤那一刻符合條件的股票，用跟盤中記錄一樣的算法補進去（不阻塞，背景補）
SEED905 = "setTimeout(async () => { for (let k = 0; k < 12; k++) { try { const h = new Date(Date.now() + 288e5).toISOString().slice(11, 16); td905Run(h > '09:05' && h < '13:30' ? h : '13:30', true); } catch (e) {} await new Promise((r) => setTimeout(r, 1500)); } }, 0)"
# 自動同步那幾段只示範畫面：先把送資料到雲端的函式換成空的，六個數字用 ● 遮掉（真的數字、同步碼都不會產生、不會送出）
SYNC_OFF = "wlPost = async () => ({ res: { ok: false }, body: {} }); wlApplyKey = async () => false"
CLOSE_ALL = "document.querySelectorAll('.chips-modal').forEach((m) => { m.hidden = true; }); try { closeSignalCenter(); } catch (_) {} window.scrollTo(0, 0)"


def tb_btn(label: str) -> str:
    return f'.toolbar-bottom .tb-btn[data-label="{label}"]'


def tb_intro(label: str, say: str, cap: str) -> dict:
    """第一段：關掉所有視窗，紅框框住下方工具列那顆按鈕。"""
    return {"say": say, "cap": cap, "eval": CLOSE_ALL, "target": tb_btn(label), "settle": 1200}


def tb_open(fn: str, say: str, cap: str, settle: int = 5000, **kw) -> dict:
    """第二段：打開面板（跟按下工具列那顆一樣）。"""
    return {"say": say, "cap": cap, "eval": f"{CLOSE_ALL}; {fn}()", "settle": settle, **kw}


def find(sel: str, text: str) -> str:
    return f"__tutFind({sel!r}, {text!r})"


def visible(sel: str) -> str:
    return f"[...document.querySelectorAll({sel!r})].find((e) => e.offsetParent !== null)"

VIDEOS = [
    {
        "key": "sc-overview", "title": "盤中訊號中心怎麼用", "section": SC, "tab": None,
        "scenes": [
            {"say": "首頁那排按鈕最左邊，紫色的盤中訊號，可以打開盤中訊號中心，旁邊的數字是今天的訊號總數。",
             "cap": "紫色「盤中訊號」：打開盤中訊號中心", "eval": "closeSignalCenter(); document.getElementById('signalBadgeBtn').scrollIntoView({ block: 'center' })", "target": "#signalBadgeBtn"},
            {"say": "上面這一排是各種訊號的分頁。紅色字偏多，綠色字偏空，紫色字是選股和綜合的名單；分頁旁邊的數字是目前的檔數或筆數。",
             "cap": "紅色＝偏多、綠色＝偏空、紫色＝選股和綜合名單", "tab": "now", "target": "#signalTabsBar", "settle": 2200},
            {"say": "每個分頁的詳細規則，按訊號教學可以看文字說明；按影片教學，就是現在看的這種影片。",
             "cap": "「? 訊號教學」看文字、「🎬 影片教學」看影片", "target": "#smHelp"},
            {"say": "按全螢幕可以把視窗放大到整個畫面。拉住標題可以移動視窗，四邊和四角都可以拉大縮小。",
             "cap": "「全螢幕」放大；拉標題移動、拉四邊四角改大小", "target": "#smMaximize"},
            {"say": "很多分頁上面有今天、昨天、前天，可以回頭看前兩個交易日的訊號，成交價和漲跌幅會換成那一天的收盤。",
             "cap": "今天／昨天／前天：回頭看前兩個交易日", "target": "#signalBody .combo-filter-bar"},
            {"say": "點任何一列股票，就會打開那一檔的K線圖，看完關掉就回到訊號中心。",
             "cap": "點一列股票 → 打開K線圖", "target": ROW},
            {"say": "示範一下，點了以後會跳出K線圖。", "cap": "點了以後跳出K線圖", "pick": "document.querySelector('#xqbGrid .xqb-cell, #xqbGrid > *')",
             "eval": "(() => { const r = document.querySelector('#signalBody .signal-row[data-code]:not(.signal-col-labels)'); if (r) r.click(); })()", "settle": 3500},
            {"say": "看完按右上角的關閉，就回到訊號中心。", "cap": "✕ 關閉 → 回到訊號中心",
             "pick": "[...document.querySelectorAll('[data-xqb-close]')].find((e) => e.offsetParent)", "settle": 500},
        ],
    },
    {
        "key": "sc-now", "title": "今日即時多／今日即時空", "section": SC, "tab": "now",
        "scenes": [
            {"say": "今日即時多，把所有偏多的訊號集中在一頁。", "cap": "今日即時多：偏多的訊號集中在一頁", "tab": "now", "target": TAB.format("now"), "settle": 2500},
            {"say": "最上面這一塊是盤中大戶力多：大戶力超過正百分之十的股票。第一欄是第一次進名單的時間，早進的在上面，新進的往下排；大戶力超過百分之十是紅底。",
             "cap": "最上面：盤中大戶力多（≥ +10%，早進名單的在上面）", "target": "#signalBody .now-bull-holder"},
            {"say": "下面是其他偏多的訊號，像四項精選強多、一加二多、創高黑龍、主力翻多、盤中特大買單、發動，還有十大多族群和今日強勢股裡大戶力夠強的，依照發生的時間排，最新的在最上面。",
             "cap": "下面：其他偏多訊號，最新的在最上面", "scroll": "#signalBody .now-bull-holder ~ .signal-col-labels", "target": "#signalBody .now-bull-holder ~ .signal-col-labels"},
            {"say": "每一列從左到右是時間、股票、族群、均線分數、訊號名稱、盤中大戶力、漲跌幅、漲跌和成交價。漲停的漲跌幅是紅底白字，跌停是綠底白字。",
             "cap": "時間、股票、族群、均線分數、訊號、大戶力、漲跌幅…", "target": "#signalBody .now-bull-holder ~ .signal-list .signal-row"},
            {"say": "今日即時空是偏空的訊號，最上面是新刀劍空三十二的即時名單，排法跟機器人代碼三十二一樣：一檔一列，時間在左，跑和回的標籤在右。",
             "cap": "今日即時空：最上面是新刀劍空(32)", "tab": "nowBear", "target": "#signalBody .now-bear-blade", "settle": 2500},
            {"say": "新刀劍空下面是盤中大戶力空、四項精選強空、主力翻空、盤中特大賣單，還有十大空族群和今日弱勢股裡大戶力夠弱的，一樣依照時間排，最新的在上面。",
             "cap": "下面：其他偏空訊號，最新的在最上面", "scroll": "#signalBody .now-bear-blade ~ .signal-col-labels", "target": "#signalBody .now-bear-blade ~ .signal-col-labels"},
        ],
    },
    {
        "key": "sc-strong", "title": "今日強勢股／今日弱勢股", "section": SC, "tab": "strongStocks",
        "scenes": [
            {"say": "今日強勢股，挑的是族群分數前十大的族群裡，均線分數十二分以上、而且今天沒有下跌的股票。族群分數就是族群裡每一檔均線分數的平均。",
             "cap": "族群分數前十大裡、均線分數 ≥12 的股票", "tab": "strongStocks", "target": TAB.format("strongStocks"), "settle": 2500},
            {"say": "每一組標出族群的名次和平均分數；後面有星星，代表這個族群今天也有股票出現在強勢黑K選股。",
             "cap": "族群名次、平均分數；⭐＝也在強勢黑K選股", "target": "#signalBody .st-ghead"},
            {"say": "第一欄時間，是這一次盤中大戶力站上百分之十的時間；還沒站上的寫一槓。均線分數是昨天收盤算好的，現價和大戶力是即時的。",
             "cap": "時間＝這一次大戶力站上 +10% 的時間", "target": "#signalBody .signal-col-labels.st-row"},
            {"say": "按盤中大戶力大於等於百分之十，只看大戶正在買的股票；再按一次就全部顯示。",
             "cap": "「盤中大戶力 ≥ +10%」：只看大戶在買的", "click": "#signalBody .st-hf-btn", "target": "#signalBody .st-hf-btn", "settle": 1500},
            {"say": "今日弱勢股是倒過來，族群分數倒數十名、均線分數三分以下、而且今天沒有上漲的股票；可以按大戶力小於等於負百分之十，只看大戶在賣的。",
             "cap": "今日弱勢股：倒數十名族群、均線分數 ≤3", "eval": "(() => { const b = document.querySelector('#signalBody .st-hf-btn.active'); if (b) b.click(); })()",
             "tab": "weakStocks", "target": TAB.format("weakStocks"), "settle": 2500},
        ],
    },
    {
        "key": "sc-ghf", "title": "十大多族群／十大空族群", "section": SC, "tab": "groupHolderBull",
        "scenes": [
            {"say": "十大多族群：今天漲幅前十大的族群，每個族群挑盤中大戶力最強的前五檔股票。",
             "cap": "漲幅前十大族群，各挑大戶力最強的前 5 檔", "tab": "groupHolderBull", "target": TAB.format("groupHolderBull"), "settle": 2500},
            {"say": "一個族群一塊，標出族群名次和今天的平均漲幅，下面是大戶力最強的股票。",
             "cap": "一個族群一塊：名次、平均漲幅、大戶力最強的股票", "target": "#signalBody .race-block"},
            {"say": "按大戶力大於等於百分之十，只留大戶力夠強的股票。",
             "cap": "「大戶力≥10%」：只留大戶力夠強的", "target": "#signalBody .hf-filter-btn"},
            {"say": "十大空族群倒過來：今天跌幅前十大的族群，各挑大戶力最負、也就是大戶在賣的前五檔。",
             "cap": "十大空族群：跌幅前十大，各挑大戶在賣的前 5 檔", "tab": "groupHolderBear", "target": TAB.format("groupHolderBear"), "settle": 2500},
        ],
    },
    {
        "key": "sc-bigorder", "title": "盤中特大買單／特大賣單", "section": SC, "tab": "bigBuy",
        "scenes": [
            {"say": "盤中特大買單：同一秒內大單連續買進，合計一百張以上、或三千萬以上，而且大戶力也偏買，才會出現。合計三百張或五千萬以上，標瞬間特大。",
             "cap": "同一秒大單連續買進：≥100 張或 ≥3,000 萬", "tab": "bigBuy", "target": TAB.format("bigBuy"), "settle": 2500},
            {"say": "訊號很多的時候，用上面的篩選按鈕：只看特大單、金額一億以上、族群前十名，或每檔只留最大一筆、最新一筆，可以同時開好幾個。",
             "cap": "篩選：只看特大單、金額≥1億、族群前10名…", "pick": "document.querySelector('#signalBody .bigorder-filter-btn').parentElement"},
            {"say": "每一列下面一行，寫同一秒幾筆、合計多少張、大約多少金額、成交價範圍，還有這個族群今天的名次。",
             "cap": "第二行：同秒幾筆、合計張數、金額、族群名次", "target": "#signalBody .sig-note"},
            {"say": "盤中特大賣單是反過來，大單連續賣出。", "cap": "特大賣單：大單連續賣出",
             "tab": "bigSell", "target": TAB.format("bigSell"), "settle": 2500},
        ],
    },
    {
        "key": "sc-holder", "title": "盤中大戶力多／大戶力空", "section": SC, "tab": "bigHolderForceBull",
        "scenes": [
            {"say": "盤中大戶力多：大戶力超過正百分之十的股票。大戶力是照老師的算法：同一秒、同方向的成交先併成一筆，滿七張就算大戶，大戶買進金額減掉賣出金額，再除以近五日平均成交值，整天累加；開盤第一筆一律算大戶賣。",
             "cap": "大戶力 ≥ +10%（同秒同向併單 ≥7 張算大戶）", "tab": "bigHolderForceBull", "target": TAB.format("bigHolderForceBull"), "settle": 2500},
            {"say": "第一欄是第一次進名單的時間，最新進名單的在最上面。", "cap": "第一欄：第一次進名單的時間", "target": LABELS},
            {"say": "大戶力超過正百分之十是紅底，低於負百分之十是綠底。當天成交額一億以上、大戶淨額三千萬以上時，正負百分之五以上標偏買或偏賣，正負百分之十以上標強力買進或強力賣出。",
             "cap": "≥ +10% 紅底、≤ −10% 綠底；偏買／偏賣、強力買進／賣出", "target": ROW + " .sig-hold"},
            {"say": "第二行小字寫累計淨買幾張、大約多少錢、今天最高到多少，還有能不能融資融券、當沖。",
             "cap": "第二行：累計淨買張數、金額、今天最高", "target": "#signalBody .sig-note"},
            {"say": "早上進過名單、後來掉出名單的，列在最下面的曾進名單。",
             "cap": "最下面：曾進名單、後來掉出去的", "scroll": "#signalBody .hf-faded-head", "target": "#signalBody .hf-faded-head"},
            {"say": "盤中大戶力空就是反過來，大戶力低於負百分之十的股票，也就是老師說的倒貨重點股。",
             "cap": "大戶力空：大戶力 ≤ −10%", "tab": "bigHolderForceBear", "target": TAB.format("bigHolderForceBear"), "settle": 2500},
        ],
    },
    {
        "key": "sc-fourgate", "title": "四項精選強多／強空", "section": SC, "tab": "fourGateBuy",
        "scenes": [
            {"say": "四項精選強多，要四個條件同時成立才會出現，所以數量不多，但很精準。",
             "cap": "四個條件同時成立才出現", "tab": "fourGateBuy", "target": TAB.format("fourGateBuy"), "settle": 2500},
            {"say": "第一，分時資金強度：盤中累計大單買進金額，達到昨天大單淨買超的一定比例，越晚門檻越高，昨天淨買超也要超過一億。第二，主力淨額比：這一分鐘大單淨額比例超過正百分之五十，而且前一分鐘也是買方。",
             "cap": "①分時資金強度 ②主力淨額比 ≥ +50%", "target": "#signalBody .sig-note"},
            {"say": "第三，現價站上平均成本線 VWAP。第四，突破開盤前五分鐘K棒的高點。同一檔股票一天只提示一次，時間是九點到一點半。",
             "cap": "③站上 VWAP ④突破開盤前 5 分鐘高點", "target": "#signalBody .sig-note"},
            {"say": "四項精選強空就是反過來：大單賣出、淨額比負百分之五十、跌破 VWAP、跌破開盤前五分鐘的低點。",
             "cap": "強空：四個條件反過來", "tab": "fourGateSell", "target": TAB.format("fourGateSell"), "settle": 2500},
        ],
    },
    {
        "key": "sc-flip", "title": "主力翻多／主力翻空", "section": SC, "tab": "mainForceFlipBull",
        "scenes": [
            {"say": "主力翻多：每一根一分鐘K棒收完就檢查一次，四個條件都成立才出現。",
             "cap": "每根 1 分K收完檢查，四個條件都要成立", "tab": "mainForceFlipBull", "target": TAB.format("mainForceFlipBull"), "settle": 2500},
            {"say": "第一，今天主力累計淨額由負翻正。第二，一分鐘K棒收盤站上 VWAP，這兩件事要在五分鐘內一起發生。第三，累計淨額除以大單總張數，達到正百分之二十。第四，今天的量換算成整天，是前五天平均的一點五倍以上。",
             "cap": "①主力累計翻正 ②站上VWAP ③淨額率≥20% ④量比≥1.5倍", "target": "#signalBody .sig-note"},
            {"say": "淨額率和量比都達到強勢門檻，會標強勢。每一檔每天多空各一次，明細寫零軸和 VWAP 穿越的時間、淨額率、量比。",
             "cap": "淨額率≥40%、量比≥3倍標「強勢」", "target": ROW},
            {"say": "主力翻空是反過來：主力累計由正翻負、跌破 VWAP。", "cap": "主力翻空：累計翻負、跌破 VWAP",
             "tab": "mainForceFlipBear", "target": TAB.format("mainForceFlipBear"), "settle": 2500},
        ],
    },
    {
        "key": "sc-obs", "title": "強勢黑K選股", "section": SC, "tab": "obsWatch",
        "scenes": [
            {"say": "強勢黑K選股：六十七個族群裡，最近十個交易日被創高黑龍選過至少兩次、均線分數十五分的股票，用即時報價分成五類。",
             "cap": "近 10 天黑龍 ≥2 次、均線分數 15 的股票，分五類", "tab": "obsWatch", "target": TAB.format("obsWatch"), "settle": 3500},
            {"say": "第一類黑K出現，黑龍系統符合，可以小量布局；第二類今天噴出，等黑再加碼；第三類已經噴在高檔，等黑；第四類右肩打底，觀察分批；第五類跌比較深，慢慢來。",
             "cap": "【1】黑K出現 【2】今天噴出 【3】已噴高檔 【4】右肩打底 【5】有點深", "target": "#signalBody .obs-panel"},
            {"say": "上面可以切昨天、前天，看那天收盤的選股結果，也可以按複製文字。盤中會在固定時間自動跳出來提醒。",
             "cap": "昨天／前天、複製文字；盤中定時自動跳出", "target": "#signalBody [data-obs-day]"},
        ],
    },
    {
        "key": "sc-launch", "title": "發動", "section": SC, "tab": "launchOnly",
        "scenes": [
            {"say": "發動是這套選股法的第二步，突破。盤中即時判斷三個條件：價格衝過箱頂，也就是近十天最高價；均線分數大於十；周轉率五趴以上，或量是五日均量的一點五倍。",
             "cap": "過箱頂（近10天最高）＋均線分數>10＋周轉高", "tab": "launchOnly", "target": TAB.format("launchOnly"), "settle": 3000},
            {"say": "上面是現在還站在箱頂上的發動，最新發動的在最上面。發動過、又跌回箱頂下的，列在下面的曾發動。",
             "cap": "發動中在上；跌回箱頂下的列「曾發動」", "target": "#signalBody .bl-section"},
            {"say": "按盤中大戶力大於等於百分之十，只看大戶力夠強的；沒過的不會消失，會列在其他發動中，並寫出原因。",
             "cap": "「盤中大戶力≥10%」：沒過的列在「其他發動中」", "target": "#signalBody .brew-hf-btn"},
            {"say": "有新的發動時，畫面會跳出提醒卡片，列出今天全部發動過的股票，剛發動的標新。",
             "cap": "新發動會跳提醒，列出今天全部發動過的", "target": "#signalBody .bl-day-bar"},
        ],
    },
    {
        "key": "sc-brew", "title": "醞釀", "section": SC, "tab": "brewOnly",
        "scenes": [
            {"say": "醞釀是這套選股法的第一步，整理形態，用前一個交易日收盤來算。條件是均線分數十分以上、收盤站上月線、近十天最高到最低相差兩成以內，五日、十日、二十日均線糾結在百分之四以內。",
             "cap": "均線分數≥10、站上月線、箱子≤20%、均線糾結≤4%", "tab": "brewOnly", "target": TAB.format("brewOnly"), "settle": 3000},
            {"say": "一個族群一塊，同族群照均線分數排，星號是族群裡分數最高的；距箱頂寫還差多少才突破。",
             "cap": "同族群照均線分數排；「距箱頂」＝還差多少突破", "target": "#signalBody .bl-block"},
            {"say": "醞釀的股票壓力多，但突破會很強，適合不盯盤，每天買一點分批加碼，站穩月線快突破時再積極加碼。",
             "cap": "適合不盯盤、分批加碼；快突破再積極"},
        ],
    },
    {
        "key": "sc-race333", "title": "盤中333", "section": SC, "tab": "race333",
        "scenes": [
            {"say": "盤中三三三，是馬火多、賽馬多、河流多這幾個多方條件篩出來的名單。",
             "cap": "馬火多(30)、賽馬多(33)、河流多(34)", "tab": "race333", "target": TAB.format("race333"), "settle": 3000},
            {"say": "最上面的續抱勿追高，是賽馬多裡已經漲超過百分之七的，不是進場名單，已經漲多了；這一區早出現的在上面。",
             "cap": "續抱勿追高：漲超過 7%，不追", "target": "#signalBody .race-block"},
            {"say": "下面依序是三邊都有的、賽馬多加河流多、賽馬多、河流多、馬火多。每一列最前面是第一次進這個名單的時間，新出現的在上面；名次欄是盤中大戶力的排名。",
             "cap": "出現時間（新的在上）；名次＝大戶力排名", "pick": "document.querySelector('#signalBody .race-block ~ .race-block .race-col-labels')"},
            {"say": "每一列下面一行列出門檻：族群排名、族內排名、距櫃買、昨天和前天的漲跌。上面的按鈕可以只看大戶力大於等於百分之十，或小於等於負百分之十。",
             "cap": "第二行：族排、族內、距櫃買、昨／前天％", "pick": "document.querySelector('#signalBody .race-block ~ .race-block .race-row')"},
        ],
    },
    {
        "key": "sc-board", "title": "所有族群綜合表", "section": SC, "tab": "groupCombinedBoard",
        "scenes": [
            {"say": "所有族群綜合表，一個族群一個表格，把盤中大戶力跟處置、注意的狀態放在一起看。",
             "cap": "一個族群一個表：大戶力＋處置／注意", "tab": "groupCombinedBoard", "target": TAB.format("groupCombinedBoard"), "settle": 3000},
            {"say": "只列出大戶力大於等於正百分之十、或小於等於負百分之十，或是有處置、注意資料的股票。處置中是官方處置股，藍色注意股是交易所公布的注意股。",
             "cap": "只列大戶力 ≥+10% 或 ≤−10%、或處置／注意的", "target": "#signalBody .combo-table"},
        ],
    },
    {
        "key": "sc-combo12", "title": "1+2多", "section": SC, "tab": "combo12Bull",
        "scenes": [
            {"say": "一加二多：五分鐘K棒收盤，同時站上九零五高，也就是開盤第一根五分K的最高價，和昨天的最高價，就成立。一天一次，沒有時間限制。",
             "cap": "5分K收盤同時站上「905高」和昨日最高", "tab": "combo12Bull", "target": TAB.format("combo12Bull"), "settle": 2500},
            {"say": "每一列是成立的時間和股票，點一下可以打開K線圖確認。", "cap": "點一列打開K線圖確認", "target": ROW},
        ],
    },
    {
        "key": "sc-dragon", "title": "創高黑龍", "section": SC, "tab": "blackDragon",
        "scenes": [
            {"say": "創高黑龍：五分鐘K棒的最高價，突破前五個交易日的最高價，但這根收盤低於今天開盤價，而且均線分數十分以上。九點到一點半都算，一天一次。",
             "cap": "5分K創前5日新高、但收盤低於開盤（收黑）", "tab": "blackDragon", "target": TAB.format("blackDragon"), "settle": 2500},
            {"say": "每一列後面標一二三黑龍：圈圈裡的數字是這一波第幾次進場；紅色區一可以積極加碼，黃色區二等突破再加碼。K線圖的日線，也會在進場那根K棒上畫同樣的圈圈。",
             "cap": "①②③＝這一波第幾次進場；區1紅、區2黃", "target": ROW},
        ],
    },
    {
        "key": "sc-blade", "title": "刀劍空(32)", "section": SC, "tab": "bladeShort",
        "scenes": [
            {"say": "新刀劍空，原名刀劍空，是馬火多的鏡像，抓弱勢股。只看固定的族群，處置股不算，每個族群只看族內最弱的空方段，今天漲跌不限。",
             "cap": "新刀劍空(32)：固定族群、族內空方段、處置股不算", "tab": "bladeShort", "target": TAB.format("bladeShort"), "settle": 3000},
            {"say": "要嘛昨天漲三趴以上、今天殺下來，是刀；要嘛前天漲三趴以上、現價已經跌破前天收盤，是劍。族裡最弱的三檔標刀或劍，其他標新手符號。",
             "cap": "🔪刀＝昨天漲 ≥3%、🗡劍＝前天漲 ≥3% 且跌破前天收盤", "pick": "document.querySelector('#signalBody .race-sub')"},
            {"say": "排法跟機器人代碼三十二一樣：一檔一列，時間在左，股名下面接族群名次，右邊是漲跌幅和大戶力；掉出名單的標跑，又回來的標回，最近發生的在上面。",
             "cap": "一檔一列：時間、族群名次、漲跌幅、大戶力；跑／回", "pick": "document.querySelector('#signalBody .b32-tabwrap')"},
            {"say": "族群名次後面的符號：三角形是多方打少，倒三角是中間段，新手符號是強空積極，梅花是已經跌超過五趴的收割區域，不追空。",
             "cap": "🔺多方打少・🔽中間段・🔰強空積極・♣收割區域", "pick": "document.querySelector('#signalBody .b32-tabwrap')"},
            {"say": "點股號或股名，直接打開K線圖，確認位置再決定。",
             "cap": "點股號／股名 → K 線圖", "pick": "document.querySelector('#signalBody .b32-tabwrap')"},
        ],
    },
    {
        "key": "sc-kill193", "title": "空族群必殺(193)", "section": SC, "tab": "kill193",
        "scenes": [
            {"say": "空族群必殺一九三：找名次比昨天掉下來的族群，再看族裡有哪些刀劍空的股票。",
             "cap": "空族群必殺(193)：名次掉下來的族群＋刀劍空股票", "tab": "kill193", "target": TAB.format("kill193"), "settle": 3000},
            {"say": "只看固定的二十四個族群。族群後面括號是今天的名次，倒三角形加數字是比昨天掉了幾名；空方線以下的排在最上面，用綠色分隔線標出來。",
             "cap": "族群名次、🔽比昨天掉幾名；空方線以下排最上面", "pick": "document.querySelector('#signalBody .k193-sep-bear')"},
            {"say": "族群底下的警示符號，是族裡正在新刀劍空名單上的股票，後面寫大戶力；點股票打開K線圖，右上角的複製按鈕，可以把整份名單複製成文字。",
             "cap": "⚠️＝族裡在新刀劍空名單上的股票；📋 複製名單", "pick": "document.querySelector('#signalBody .k193-s')"},
            {"say": "空方線以上、名次往下掉的族群，接在多方漲的分隔線下面，參考就好。",
             "cap": "↓(多方漲)↓：名次掉但還在多方線上的族群", "pick": "[...document.querySelectorAll('#signalBody .race-sep')].find((e) => e.textContent.includes('多方漲'))"},
        ],
    },
    {
        "key": "sc-history", "title": "歷史查詢", "section": SC, "tab": "history",
        "scenes": [
            {"say": "歷史查詢可以選一個日期，看那一天的訊號紀錄。", "cap": "選日期，看那一天的訊號紀錄",
             "tab": "history", "target": "#signalHistoryDate", "settle": 3000},
            {"say": "如果只是要看昨天或前天，很多分頁上面就有今天、昨天、前天可以直接切，成交價和漲跌幅會換成那一天的收盤。",
             "cap": "看昨天、前天：各分頁上方直接切", "tab": "fourGateBuy", "target": "#signalBody .combo-filter-bar", "settle": 2000},
        ],
    },
]

# 下方工具列 15 顆（2026-10-13 使用者：接著做下方工具列的影片）；旁白照各面板上方的說明、新手教學 GUIDE_TOOLS 寫
VIDEOS += [
    {
        "key": "tb-homework", "title": "每日功課", "section": TB, "tab": None,
        "scenes": [
            tb_intro("每日功課", "下方工具列的每日功課，是系統自動幫你做好的盯盤功課。", "下方工具列「每日功課」：自動做好的盯盤功課"),
            tb_open("openHomeworkPanel", "裡面有四個分頁：空觀察、當沖多、多觀察和強勢黑K選股。系統自己把刀劍空、即將入獄、出獄、賽馬多、河流多、馬火多、族群名次這幾份清單交叉比對，只留下該盯的那幾檔，盤中每二十秒跟著首頁報價重算。",
                    "四份功課：自動交叉比對清單，盤中每 20 秒重算", target="#hwBody .hw-tabs"),
            {"say": "空觀察是今日功課，照老師的刀劍空流程：最上面一行寫今天要盯的有幾檔、分佈在幾個族群，再依多方、中間、強空、收割區四個段位，標出部位多少，收割區不追空。",
             "cap": "空觀察：今天要盯幾檔、分幾個族群、各段位部位", "eval": SEED905, "click": '#hwBody [data-hw-tab="today"]', "pick": "document.querySelector('#hwBody .td-sum')", "settle": 2000},
            {"say": "下面這一排是統計：名單有幾個族群、幾檔，刀劍空幾檔、十二空幾檔，各段位幾檔，還有名單外的刀劍空、今天出獄股和即將入獄的股票。",
             "cap": "統計：族群數、刀劍空、12空、各段位、出獄股、即將入獄", "pick": "document.querySelector('#hwBody .td-counts')"},
            {"say": "有按鈕可以只留某個段位、只看隔日沖，也可以改看段位分區。回放那一排，可以回頭看每五分鐘的功課，灰色是這個時段還沒記到。",
             "cap": "段位按鈕、只看隔日沖；回放：回頭看每 5 分鐘的功課", "pick": "document.querySelector('#hwBody .td-rbtn.live').parentElement"},
            {"say": "右邊是功課廣播，分四個分頁：刀功課、一加二突破、九零五突破和持股停損。先看刀功課：左邊是刀劍空三十二，右邊是十二空一二三，各自一檔一列，左邊是進榜時間，右邊是漲跌幅和大戶力，紅色刪除線的是已經跑掉的。上面的參數按鈕，只篩選下面的族群卡，右邊的廣播不受影響。",
             "cap": "功課廣播四個分頁：刀功課｜1+2 突破｜905 突破｜持股停損；刀功課＝刀劍空(32)＋12空(123)", "click": '#hwBody [data-td-side="blade"]', "pick": "document.querySelector('#hwBody .td-sidecol')", "settle": 1500},
            {"say": "一加二突破：全市場今天第一次五分K收盤，同時站上九零五高和昨天最高價的股票，系統自動算，不用自己貼名單。左邊是第一次發生的時間，狀態的之上是紅底，現在還站在線上；之下是綠底，突破後又收回線下。上面可以開關提示音、突破通知和跌破通知。",
             "cap": "1+2 突破：全市場自動算；紅底之上、綠底之下；可開提示音／突破／跌破通知", "click": '#hwBody [data-td-side="b12"]', "pick": "document.querySelector('#hwBody .td-sidecol')", "settle": 3500},
            {"say": "九零五突破：五分K收盤站上九零五高，就先列一筆突破，時間就是突破的那一刻，只列漲幅二趴以上、族群在多方區的。等大戶力也到正十以上，四個條件齊全，再列一筆條件齊全。名單照時間排，新的在上面。盤中網頁要開著才記得到。",
             "cap": "905 突破：突破就列一筆；大戶力也 ≥+10（四個條件齊全）再列一筆「條件齊全」", "click": '#hwBody [data-td-side="b905"]', "pick": "document.querySelector('#hwBody .td-sidecol')", "settle": 3500},
            {"say": "持股停損：自動帶入你自選股裡自己的分組，最多二十檔，盤中一分K收盤跌破九零五低或三日低，就跳通知。",
             "cap": "持股停損：自選股分組自動帶入，1 分K 收盤跌破 905 低／三日低就通知", "click": '#hwBody [data-td-side="stop"]', "pick": "document.querySelector('#hwBody .td-sidecol')", "settle": 3000},
            {"say": "下面是一個一個的族群卡，每一檔前面的紫色時間，是這檔訊號第一次出現的時間。點族群名字可以看這個族群的成分股，點股號股名開K線圖。",
             "cap": "族群卡：每檔前面的紫色時間＝訊號第一次出現；點族群看成分股、點股票開K線", "pick": "document.querySelector('#hwBody .td-card')"},
            {"say": "再往下是十二空，跟機器人一二三同一份，分兩個階段：藍色的剛轉弱，是剛跌破二十均線、還沒反彈；綠色的不過前高可空，是破了以後反彈出現二、沒過一高，可以空，停損放一高。",
             "cap": "12空兩階段：① 剛轉弱（藍）｜② 不過前高可空（綠）", "pick": "document.querySelector('#hwBody .td-k12legend')"},
            {"say": "盤中有新的刀劍空或十二空，符合上面勾的參數，右下角就會跳出那一族的卡片，新進榜的標新，一檔一天只跳一次；選項列可以關掉，也可以打開提示音。",
             "cap": "新訊號跳出卡片（符合上面勾的參數才跳）；選項列：跳出卡片／提示音",
             "eval": "document.body.classList.add('tut-show-td'); (() => { try { const m = race333Model(); const sn = tdLiveSnap(m, 2); const pass = sn.rows.filter(tdPass); const t = pass.find((r) => r.g === '記憶體') || pass[0]; if (!t) return; tdAlert.on = true; tdAlert.date = twTodayStr(); tdAlert.sig = TD_PARAMS.map(([k]) => (tdState.params[k] ? 1 : 0)).join(''); tdAlert.seeded = { blade: true, k12: true }; tdAlert.seen = { blade: new Set(pass.filter((r) => r.code !== t.code).map((r) => r.code)), k12: new Set((sn.k12 || []).map((r) => r.code)) }; localStorage.removeItem('tdAlertSeen'); tdAlertTick(); } catch (e) {} })()",
             "pick": "document.querySelector('#tdAlertBox') || document.querySelector('#hwBody .td-opts')", "settle": 2500},
            {"say": "當沖多交叉四個來源：多功課、賽馬多、河流多，還有族群在多方區。有兩個以上點名才列，分成中四個、中三個、中兩個；空方的族群已經濾掉。",
             "cap": "當沖多：4 個來源有 2 個以上點名；分中四／三／二個", "eval": "document.body.classList.remove('tut-show-td'); (() => { try { tdAlert.cards = []; tdAlertRender(); } catch (e) {} })()", "click": '#hwBody [data-hw-tab="long"]', "pick": "document.querySelector('#hwBody .lg-summary')", "settle": 2000},
            {"say": "上面的按鈕可以只留均線分數七分以上、濾掉續抱不追，或只留漲二到六趴的進場帶。",
             "cap": "篩選：均線 ≥7、濾掉續抱不追、只留 2～6%", "pick": "[...document.querySelectorAll('#hwBody .td-params')].pop()"},
            {"say": "多觀察是前一個交易日收盤的觀察股，挑三個重點族群，每一檔對照三日低和月線這兩條防守價，看現價有沒有跌破：紅色是跌破三日低，橘色是跌破月線。",
             "cap": "多觀察：收盤觀察股，對照三日低／月線防守價", "click": '#hwBody [data-hw-tab="watch"]', "pick": "document.querySelector('#hwBody .mw-legend')", "settle": 3000},
            {"say": "族群那一列會標打法：噴出等黑、收盤分批買黑、拉回分批買黑，旁邊標族群在多方區、中間還是空方區。",
             "cap": "🔥噴出等黑・🛒收盤分批買黑・🛒拉回分批買黑", "pick": "document.querySelector('#hwBody .mw-table')"},
            {"say": "強勢黑K選股跟盤中訊號中心裡的是同一份，分成五類，訊號中心的影片有詳細介紹。",
             "cap": "強勢黑K選股：跟訊號中心同一份", "click": '#hwBody [data-hw-tab="obs"]', "target": "#hwBody .hw-tabs", "settle": 9000},
        ],
    },
    {
        "key": "tb-swing", "title": "籌碼日報", "section": TB, "tab": None,
        "scenes": [
            tb_intro("籌碼日報", "籌碼日報，照老師的波段精選日報做成一樣的版面，是收盤後的一份整理，適合隔天盤前讀。", "「籌碼日報」：波段精選日報，收盤後整理、隔天盤前讀"),
            tb_open("openSwingPanel", "上面有三個分頁：波段精選日報、主動式ETF持股雷達和營收面。",
                    "分頁：波段精選日報、主動式ETF持股雷達、營收面", pick="document.querySelector('#swingModal [data-section=\"page\"]').parentElement"),
            {"say": "最上面寫這份是哪一天的盤前讀、用哪一天收盤的資料。收盤後整理，交易日晚上九點後、隔天早上七點半再更新一次，因為法人、集保、ETF持股公告比較晚。",
             "cap": "盤前讀日期、資料基準；晚上 9 點後、早上 7:30 再更新", "pick": "document.querySelector('#swingBody .sp-sub')"},
            {"say": "標題正下方有三顆按鈕：自選觀察股週分析，只算你自己的分組，預設是自選三和多觀察，之後新建的分組會自動加進來；季報EPS，看族群和多觀察股的單季EPS年增和毛利率；還有收盤觀察股週分析，看名單異動、族群總覽、功課重點、高檔和危險個股。",
             "cap": "三顆按鈕：自選觀察股 週分析、季報 EPS、收盤觀察股 週分析", "pick": "document.querySelector('#swingBody .sp-wkbar')", "settle": 1500},
            {"say": "下面這一排是目錄，點了就跳到那一段：法人期貨、處置動態、ETF、今日摘要、產業觀察、籌碼面、技術面、體質轉強、均線轉強。",
             "cap": "目錄：點了跳到那一段", "pick": "document.querySelector('#swingBody .sp-nav')"},
            {"say": "法人期貨快報：外資台指期淨未平倉、散戶小台微台多空比、三大法人現貨買賣超、融資，還有加權和櫃買指數；按看完整圖表，打開研究室的外資空單。",
             "cap": "法人期貨快報：外資淨空單、散戶多空比、三大法人、融資", "pick": find("#swingBody .sp-h2", "法人期貨快報"), "settle": 1500},
            {"say": "處置動態是全市場的：明天開始處置、明天出獄、處置中、剛出獄五個交易日內的觀察名單，還有明天再觸發就會被關的高機率處置股。",
             "cap": "處置動態（全市場）：入獄、出獄、處置中、觀察、高機率處置", "pick": find("#swingBody .sp-h2", "處置動態")},
            {"say": "今日摘要先講資金主軸在哪些族群，下面三個大數字：今天真正穿過月線的、明天入獄和出獄的、問診判強勢的。",
             "cap": "今日摘要：資金主軸；真穿月線、入獄／出獄、判強勢", "pick": "document.querySelector('#swingBody .sp-sumtiles')"},
            {"say": "產業觀察把每個族群的籌碼週增減、收盤排名、站上月線檔數、法人五日買賣超、營收年增放在同一張卡片，冷色的是法人還沒跟的。",
             "cap": "產業觀察：族群卡片（籌碼、排名、月線、法人、營收）", "pick": "document.querySelector('#swingBody .sp-gcard')"},
            {"say": "籌碼面、技術面、體質轉強、均線轉強，各挑最多幾檔，每一列寫收盤價、漲幅、籌碼暴增和法人，附防守價和風險提示。點股票可以開K線圖。",
             "cap": "籌碼／技術／體質／均線：每列收盤、漲幅、籌碼、防守價", "pick": "document.querySelector('#swingBody .sp-srow')"},
            {"say": "主動式ETF持股雷達，看五檔主動式ETF每天買賣什麼、哪幾檔被同步加碼、連續同向，還有資金潮汐。",
             "cap": "主動式ETF雷達：五檔主動式ETF每天買賣什麼", "clickPick": "document.querySelector('#swingModal [data-section=\"etf\"]')", "pick": "document.querySelector('#swingModal [data-section=\"etf\"]')", "settle": 3000},
            {"say": "營收面先列前一個交易日之後新公布的那批，下面是整個月累計、營收大增、均線分數和成交值都夠的前十檔。",
             "cap": "營收面：先看新公布的，再看整月累計前 10 檔", "clickPick": "document.querySelector('#swingModal [data-section=\"revenue\"]')", "pick": "document.querySelector('#swingModal [data-section=\"revenue\"]')", "settle": 2500},
        ],
    },
    {
        "key": "tb-checkup", "title": "每日持股健診", "section": TB, "tab": None,
        "scenes": [
            tb_intro("健診", "每日持股健診，把手上的股票貼進來，看每一檔的體質和明天要守的價位。", "「每日持股健診」：持股體質＋明天防守價"),
            tb_open("openCheckupPanel", "第一步，貼上你的股票清單。股號用斜線、逗號、空白或換行隔開都可以，族群表裡的股票打名字也行。",
                    "① 貼上股票清單（斜線、逗號、空白、換行都可以）", settle=3000, pick=find("#checkupModal *", "① 貼上你的股票清單")),
            {"say": "示範一下，按範例帶入幾檔股票，再按開始健診。每一檔會算基本面、籌碼面、技術面三個零到一百分，再合成綜合分數。",
             "cap": "每檔算基本面／籌碼面／技術面 0～100 分，再合成綜合", "eval": "document.getElementById('ckExample').click()", "click": "#ckRun", "settle": 6000,
             "pick": visible("#checkupModal table")},
            {"say": "第二步，勾選要用的面向，勾起來的才算進綜合分數；權重可以自己調，點方塊可以改用那一項排序。",
             "cap": "② 勾選面向、調權重；點方塊改排序", "pick": find("#checkupModal *", "② 勾選要用的面向")},
            {"say": "結果每一檔附上明天的防守價：三日低、月線、紅半，還有判定。資料是收盤後跟籌碼日報一起更新，不是即時報價。",
             "cap": "附明天防守價：三日低、月線、紅半＋判定", "pick": visible("#checkupModal table")},
            {"say": "清單可以存起來，下次直接選；換裝置的話按複製清單，把整串代號帶過去。",
             "cap": "💾 存成清單；換裝置按 📋 複製清單", "pick": "document.getElementById('ckSave').parentElement"},
        ],
    },
    {
        "key": "tb-grail", "title": "飆股雷達", "section": TB, "tab": None,
        "scenes": [
            tb_intro("K棒組合選股", "飆股雷達在最下面的工具列，每日持股健診的右邊。", "「飆股雷達」：最下面工具列，每日持股健診右邊"),
            tb_open("openGrailPanel", "它會在固定的時間自動掃全市場，把符合條件的股票列出來。現在有十五個選股邏輯，再加兩個自選條件。",
                    "固定時間自動掃全市場：15 個邏輯＋2 個自選條件", settle=6000, pick="document.querySelector('#grailModal .gr-latest') || document.querySelector('#grailModal .gr-controls')"),
            {"say": "波段的時間是下午一點和三點，隔日沖是十二點、一點二十和一點四十五。點一個時間，下面全部換成那一輪。",
             "cap": "波段13、15點；隔日沖12:00、13:20、13:45", "pick": "document.querySelector('#grailModal .gr-alltimes')"},
            {"say": "最新一輪，把每個邏輯剛抓到的股票排成一列。點股票，就開K線圖。",
             "cap": "最新一輪：每個邏輯剛抓到的；點股票開 K 線圖", "pick": "document.querySelector('#grailModal .gr-latest') || document.querySelector('#grailModal .gr-alltimes')"},
            {"say": "下面分兩大類：波段，是抱得久一點的；隔日沖，是隔天就處理的。一個邏輯一張卡片。",
             "cap": "波段＝抱得久一點；隔日沖＝隔天就處理", "pick": "[document.querySelector('#grailModal .gr-sec.swing') || document.querySelector('#grailModal .gr-sec')]"},
            {"say": "卡片上的問號，按了看條件。進榜寫的是第一次出現的時間，剛進來的標新，掉出去的會劃線。",
             "cap": "「?」看條件；進榜＝第一次出現；劃線＝掉出去了",
             "clickPick": "document.querySelector('#grailModal .gr-card:not(.fold) .gr-info') || document.querySelector('#grailModal .gr-card .gr-info')",
             "pick": "[document.querySelector('#grailModal .gr-card:not(.fold)') || document.querySelector('#grailModal .gr-card')]", "settle": 1200},
            {"say": "這兩張是自選條件：月線回測長紅站回，偏多；月線反彈長黑跌回，偏空。回測結果直接寫在卡片上：多方沒有優勢，空方只有小優勢。",
             "cap": "自選條件：月線回測站回（多）、月線反彈跌回（空）",
             "eval": "(() => { try { ['ma20pbred', 'ma20bkblack'].forEach((k) => { grState.fold[k] = false; }); renderGrail(); } catch (_) {} })()",
             "pick": "[document.getElementById('gr-card-ma20pbred'), document.getElementById('gr-card-ma20bkblack')]", "settle": 1200},
            {"say": "上面可以選日期往回看，也能照均線分數、成交量篩選。",
             "cap": "選日期往回看；用族群、均線分數、成交量篩選", "pick": "document.querySelector('#grailModal .gr-controls')"},
            {"say": "處置中是已經被關的，嫌疑犯是快被關的。名單只是符合條件，不是買賣指令。",
             "cap": "🔒處置中、⚠嫌疑犯；名單不是買賣指令", "pick": "document.querySelector('#grailModal .gr-legend')"},
        ],
    },
    {
        "key": "tb-chips", "title": "籌碼暴增雷達", "section": TB, "tab": None,
        "scenes": [
            tb_intro("籌碼暴增雷達", "籌碼暴增雷達，照老師雷達頁的版面，看大戶手上的股票是變多還是變少，再把我們的籌碼週報合在同一頁。", "「籌碼暴增雷達」：大戶手上的股票變多還變少"),
            tb_open("openChipsPanel", "分頁有籌碼暴增雷達、主力大單、外資、投信、自營商、三大法人，還有法人連買、主力大單跟醞釀發動的交叉，以及放空籌碼。",
                    "籌碼暴增雷達、主力大單、三大法人、∩醞釀發動、放空籌碼", pick=find("#chipsModal .chart-tab", "籌碼暴增雷達") + ".parentElement"),
            {"say": "籌碼週報用集保的週資料：四百張以上的大戶，這週持股比上週多了總股數的幾趴。每週五結算、週六公布，整個下一週看到的都是同一份。",
             "cap": "集保 400 張以上大戶的週增減（每週五結算）", "pick": find("#chipsModal .rd-sec-title", "本週籌碼暴增榜")},
            {"say": "籌碼暴增代表主力在收貨。紅色是增加、綠色是減少，星星是連續兩週上榜；每一列最後的方塊是均線分數，十二分以上是實心金色。",
             "cap": "紅＝增加、綠＝減少；⭐連兩週上榜；方塊＝均線分數", "pick": visible("#chipsModal .rd-grid2")},
            {"say": "往下還有上榜累積榜、族群排名比較、連續增排行，和熱門股籌碼分析。",
             "cap": "往下：累積榜、族群比較、連續增排行、熱門股", "pick": find("#chipsModal .rd-sec-title", "連續增排行")},
            {"say": "上面的輸入框打股號，可以查那一檔的籌碼軌跡和同族群。", "cap": "打股號：查籌碼軌跡＋族群",
             "pick": "document.getElementById('rdInput').parentElement"},
            {"say": "族群排名比較：前十族群用長條排好，前三名深紅色；點族群，右邊列出族內每一檔，紅色虛線是前五名平均。",
             "cap": "族群排名：前 3 深紅；族內前 5 名平均虛線", "pick": "document.querySelector('#chipsBody .rd-groups')", "settle": 1500},
            {"say": "查一檔股票，例如華新科：近九週籌碼用直條圖，紅色增加、綠色減少，最右邊是最新一週，上面寫連幾週增加；下面是同族群裡排第幾名。",
             "cap": "個股：近 9 週直條圖、連幾週增加、族內第幾名", "eval": "radarShowStock('2492')", "settle": 5000,
             "pick": "document.getElementById('rdStockCard') && document.querySelector('#rdStockCard .rd-trail-chart')"},
            {"say": "其他分頁是每個交易日收盤後更新的主力大單和三大法人買賣超，只列六十七個族群的股票，點股票可以開K線圖。",
             "cap": "主力大單、三大法人：每個交易日收盤後更新", "clickPick": find("#chipsModal .chart-tab", "主力大單"), "settle": 8000,
             "pick": "document.querySelector('#chipsBody .bl-section') || document.querySelector('#chipsBody .signal-empty') || document.querySelector('#chipsBody')"},
        ],
    },
    {
        "key": "tb-watch", "title": "自選股", "section": TB, "tab": None,
        "scenes": [
            tb_intro("自選股", "自選股在最下面的工具列，把常看的股票收起來，分組追蹤。", "最下面工具列的「自選股」"),
            tb_open("openWatchPanel", "在這裡輸入股號或名稱，可以一次貼好幾檔。別的名單上，點星星也能加進來。",
                    "輸入股號加入；別的名單點 ☆ 也能加", settle=2500, pick="document.getElementById('wlAddInput').parentElement"),
            {"say": "加進來就看得到均線分數、大戶力和漲跌幅。營收分數滿分五分，點一下會開營收卡。",
             "cap": "均線分數、大戶力、營收分數、漲跌幅",
             "eval": "(() => { const i = document.getElementById('wlAddInput'); i.value = '2330 2603 2313'; document.getElementById('wlAddBtn').click(); })()",
             "settle": 3500, "pick": visible("#watchModal table") + " || document.getElementById('wlAddInput').parentElement"},
            {"say": "最想盯的，按圖釘置頂，就固定在最上面，不會跟著排序跑。",
             "cap": "📌 置頂：固定在最上面，不跟著排序跑",
             "clickPick": "document.querySelector('#wlTable tr[data-code=\"2313\"] .wl-pinb')", "settle": 1200,
             "pick": "document.querySelector('#wlTable tr.wl-pinned') || document.getElementById('wlTable')"},
            {"say": "上面是分組，可以新增、改名、換順序。個股分數前二十名這幾組，是系統整理的，盤中每分鐘更新。",
             "cap": "分組：可新增、改名；📊＝系統整理", "pick": "document.getElementById('wlGroupAdd').parentElement"},
            {"say": "這兩顆，一次匯入熱門股票期貨四十四檔、小型股票期貨二十五檔。",
             "cap": "匯入熱門股期 44 檔、小型股期 25 檔", "pick": "[document.getElementById('wlImportFut'), document.getElementById('wlImportSmall')]"},
            {"say": "這一排換看法：即時報價、持股損益、盤後籌碼、一頁看完。現在按融資斷頭，看每一檔離斷頭價還差幾趴。",
             "cap": "五種看法；融資斷頭＝離斷頭價還差幾 %",
             "clickPick": "document.querySelector('#watchBody .wl-view[data-view=\"mcl\"]')", "settle": 5000,
             "pick": "[document.querySelector('#watchBody .wl-views'), document.querySelector('#wlTable .hl-scroll') || document.getElementById('wlTable')]"},
            {"say": "排序可以照漲跌幅、大戶力、均線或營收分數，再按就反過來。置頂的還是在最上面。",
             "cap": "排序：再按一次就反過來；置頂的不動",
             "eval": "(() => { const b = document.querySelector('#watchBody .wl-view[data-view=\"live\"]'); if (b) b.click(); })()",
             "clickPick": "document.querySelector('#watchBody .wl-sort[data-sort=\"rv\"]')", "settle": 1500,
             "pick": "[document.querySelector('#watchBody .wl-sorts'), document.getElementById('wlTable')]"},
            {"say": "最上面這條是自動同步，讓電腦、手機、iPad的自選股都一樣。每台連一次就好，之後都自動。",
             "cap": "自動同步：每台裝置連一次就好",
             "pick": "document.querySelector('#watchBody .wl-sync')"},
            {"say": "先在這台按它，選給其他裝置用，就會出現六個數字，十分鐘內有效。這裡把數字遮起來了，你的也不要給別人看。",
             "cap": "① 這台：「給其他裝置用」→ 出現 6 個數字",
             "eval": SYNC_OFF + "; synOpen(); SYN.code = '●●●●●●'; SYN.until = Date.now() + 9 * 60e3 + 50e3; SYN.step = 'code'; synPaint()", "settle": 1200,
             "pick": "document.querySelector('#synDlg .syn-box')"},
            {"say": "另一台也打開自動同步，手機、iPad在更多那一頁。按輸入六個數字，打進去，按連線。以後哪一台最後改就照那一台，其他台三十秒內跟著變。",
             "cap": "② 另一台：打 6 個數字 → 連線",
             "eval": "synAct('join')", "settle": 1200,
             "pick": "document.querySelector('#synDlg .syn-box')"},
        ],
    },
    {
        "key": "tb-jail", "title": "處置監獄", "section": TB, "tab": None,
        "scenes": [
            tb_intro("處置監獄", "處置監獄，看哪些股票被處置、什麼時候出獄、哪些快被關。", "「處置監獄」：被關、出獄、快被關"),
            tb_open("openJailPanel", "一檔股票短期漲跌太兇、週轉太高，交易所會列注意股，累積多次就會被處置，改成分盤集合競價，大約兩分鐘撮合一次，進出很不順。處置期間五個營業日，期滿下一個交易日出獄。",
                    "處置＝分盤集合競價（約 2 分鐘撮合一次），關 5 個營業日", pick=find("#jailModal *", "什麼是處置")),
            {"say": "一週出獄時間表，列出每天有哪些股票處置期滿、恢復正常交易，可以看到下週、下下週。", "cap": "🗓 一週出獄時間表",
             "pick": find("#jailModal .jl-h", "一週出獄時間表")},
            {"say": "犯罪集團：同一個族群兩檔以上被關、或快被關，代表資金集中在這個題材，整族可能一起關、也一起出獄。", "cap": "🏴 犯罪集團：同族群 ≥2 檔被關＝資金熱區",
             "pick": find("#jailModal .jl-h", "犯罪集團")},
            {"say": "今日入獄是今天剛被處置的；嫌疑名單是明天可能被關的，每天更新，寫出明天的門檻。", "cap": "🔒 今日入獄、🔍 嫌疑名單（明天門檻）",
             "pick": find("#jailModal .jl-h", "嫌疑名單")},
            {"say": "最上面打股號按查前科，看它以前被關過幾次、最近一次是什麼時候，還有明天會不會達到處置門檻。", "cap": "🔎 查前科：被關幾次、明天判定",
             "pick": find("#jailModal .jl-h", "個股前科查詢")},
        ],
    },
    {
        "key": "tb-revenue", "title": "營收成長榜", "section": TB, "tab": None,
        "scenes": [
            tb_intro("營收成長榜", "營收成長榜。每個月十號以前，公司會陸續公布上個月的營收，這裡把全市場排好。", "「營收成長榜」：每月營收公布後的全市場排行"),
            tb_open("openRevenuePanel", "上面可以切月份，寫出已經公布幾檔、年增為正的有幾檔，一天更新三次。",
                    "切月份；已公布幾檔、年增為正幾檔", pick=find("#revModal .rv-mbtn", "營收") + ".parentElement"),
            {"say": "火箭是年增比上個月加速十個百分點以上，烏龜是放緩十個百分點以上；按這兩顆可以只看火箭或只看烏龜。",
             "cap": "🚀＝年增加速、🐢＝年增放緩（10 點以上）", "pick": find("#revModal .rv-mark", "火箭") + ".parentElement"},
            {"say": "族群分析把每個族群年增的中位數排出來，只列年增三成以上的上榜成員。顏色是年增幅度，隔日是公布後下一個交易日的漲跌。",
             "cap": "🧭 族群分析：族群年增中位數排行；隔日＝公布後隔天漲跌", "pick": "[...document.querySelectorAll('#revModal .rv-h')].find((e) => e.offsetParent !== null && e.textContent.includes('族群分析'))"},
            {"say": "往下還有多觀察分析、火箭烏龜數據分析、懸賞榜和全部公司總表。", "cap": "往下：多觀察、火箭烏龜、懸賞榜、全部公司",
             "pick": find("#revModal .rv-h", "懸賞榜")},
            {"say": "查個股營收，打股號就看到這一檔每個月的年增、月增、累計年增、公布日和公布隔日的漲跌。", "cap": "🔎 查個股營收：每月年增、月增、公布隔日漲跌",
             "pick": find("#revModal .rv-h", "查個股營收")},
        ],
    },
    {
        "key": "tb-ma", "title": "均線分數排行", "section": TB, "tab": None,
        "scenes": [
            tb_intro("均線分數排行", "均線分數排行，幫每一檔股票打分數，滿分十五分。", "「均線分數排行」：每一檔打分數，滿分 15"),
            tb_open("openMaPanel", "分數越高，代表這檔股票的位置越強、均線排得越整齊；分數低多半是還在整理、或已經走弱。分數講的是位置強不強，不是買賣點。每個交易日收盤後更新。",
                    "分數高＝位置強、均線排列整齊；不是買賣點", pick=find("#maModal *", "這頁幫每一檔股票打分數")),
            {"say": "個股分數前六十名，看總分、昨天名次、連續上榜幾天；這一排可以改成名次進步、連續上榜、新進榜，或站上全部均線來排。",
             "cap": "前 60 名：依總分／名次進步／連續上榜／新進榜", "pick": find("#maModal .ma-vbtn", "依總分") + ".parentElement"},
            {"say": "表格裡的小方塊是站上了哪幾條均線、創了哪幾個天期的新高，選股日期可以回看之前的排行。",
             "cap": "方塊：站上哪幾條均線、創哪幾個天期新高", "pick": visible("#maModal table")},
            {"say": "下面還有前十名常客，看最近誰最常擠進前十名；還有族群分數前十大，看哪一整群的底子最硬。",
             "cap": "前十名常客、族群分數前十大", "pick": find("#maModal *", "族群分數前十大")},
            {"say": "上面輸入股號，會列出那一檔所屬族群的全部成員；輸入族群名，就列出那個族群。",
             "cap": "查詢：打股號或族群名", "pick": "document.getElementById('maQ').parentElement"},
        ],
    },
    {
        "key": "tb-heilong", "title": "創高黑龍（自動）", "section": TB, "tab": None,
        "scenes": [
            tb_intro("創高黑龍", "創高黑龍自動版，收盤後依均線分數加上收黑K挑出名單，附上過去的績效回測；中午十二點會先給一份暫定名單。", "「創高黑龍（自動）」：收盤後名單＋績效回測"),
            tb_open("openHeilongPanel", "第一步是選股參數。官網創高黑龍的預設是均線分數十分以上、收黑K、漲跌幅負十趴到三趴、族群表內；還可以加上週籌碼、族群平均分、成交值這些條件。",
                    "① 選股參數：預設＝均線分數≥10、黑K、漲跌 −10%～3%", pick=find("#heilongModal *", "① 選股參數")),
            {"say": "下面設定出場方式：停利三、五、八趴或自訂，跌破黑K最低價停損；回測可以選近十天、二十天、六十天，改完按重新計算。",
             "cap": "停利、破黑低停損；回測近 10／20／60 天", "pick": "document.getElementById('hlRun').parentElement"},
            {"say": "按官網創高黑龍預設，就回到原本的參數；調好的參數可以存成我的參數。",
             "cap": "「官網創高黑龍預設」還原；💾 存成我的參數", "pick": "document.getElementById('hlReset')"},
            {"say": "下面是回測結果：選股日收盤進場，之後一到三個交易日的盤中最高，還有各種出場方式的勝率和報酬。",
             "cap": "② 爆發力＋各種出場方式的勝率、報酬", "pick": find("#heilongModal *", "② 爆發力")},
        ],
    },
    {
        "key": "tb-picker", "title": "創高黑選股（手動）", "section": TB, "tab": None,
        "scenes": [
            tb_intro("創高黑選股", "創高黑選股手動版，自己設定模組規則挑股，模擬帳戶照規則分批加減碼，看實際跑起來的績效。", "「創高黑選股（手動）」：自己設規則，模擬帳戶跑績效"),
            tb_open("openPickerPanel", "使用順序是：先在模組設規則，再到選股勾名單，最後在今天看模組照規則怎麼進出。全部是試算，不是買賣建議。",
                    "① 模組設規則 → ② 選股勾名單 → ③ 今天照規則進出", pick=find("#pickerModal .pk-step", "模組") + ".parentElement"),
            {"say": "今天這一頁是模擬帳戶：額度、投入、現金、市值和損益，還會跟同樣額度買零零五零比較。",
             "cap": "模擬帳戶：額度、投入、市值、損益（對照 0050）", "clickPick": find("#pickerModal .chart-tab", "今天"), "pick": find("#pickerModal *", "模組損益"), "settle": 2500},
            {"say": "已進場的股票列出批數、進場日、報酬，還有減碼線和出場線；觀察中的股票等收黑才買第一批，再收黑加碼，破五日線、十日線減碼出場。",
             "cap": "① 已進場：減碼線、出場線　② 觀察中：等收黑", "pick": find("#pickerModal *", "① 已進場的股票")},
            {"say": "每天一點會提醒今天要做的動作，可以按這顆先模擬看看。",
             "cap": "🔔 下午提醒今天要做的動作", "pick": find("#pickerModal .pk-btn-big", "模擬")},
            {"say": "選股分頁看每週名單、每日新進和條件池；實績分頁比較各種出場方式的績效。",
             "cap": "選股：每週名單、每日新進　實績：比較出場方式", "clickPick": find("#pickerModal .chart-tab", "選股"), "pick": find("#pickerModal .chart-tab", "選股") + ".parentElement", "settle": 3000},
        ],
    },
    {
        "key": "tb-diag", "title": "個股問診", "section": TB, "tab": None,
        "scenes": [
            tb_intro("問診", "個股問診，打一個股號，一次看那一檔的強弱、體檢、防守價和融資斷頭線。", "「個股問診」：打股號，一頁看完這一檔"),
            tb_open("openDiagPanel", "最上面的搜尋列，打股號按問診。沒有打股號的時候，下面預設是融資斷頭線追蹤。",
                    "打股號按「問診」；預設頁＝融資斷頭線追蹤", settle=5000, pick="document.querySelector('#diagModal .dg-search')"),
            {"say": "融資斷頭線追蹤：借錢買股票的人，股價跌到某條線、融資維持率不夠，就會被斷頭。A是從最高點追進去的人的斷頭價，B是從五日平均價線追進去的人的斷頭價。盤中用即時價，算現價離斷頭價差幾趴。",
             "cap": "融資斷頭線追蹤：A＝月高追、B＝五日線追；盤中即時算離斷頭價差", "pick": find("#diagModal .bl-section", "融資斷頭線追蹤")},
            {"say": "賣壓狀態分四種：賣壓未釋放、略減還在觀察、釋放中、已洗掉一大半，按一下只看那一種。",
             "cap": "賣壓狀態四種：未釋放／略減／釋放中／已洗掉一大半", "pick": "document.querySelector('#diagModal .mcl-pfilters')"},
            {"say": "快速篩選可以只看今天才跌破A、今天才跌破B的，或已經破很多天的、離A離B很近的，還有落底訊號、回檔警示，以及盤中大戶力大於等於正十的股票。",
             "cap": "快速篩選：今日破 A／B、前幾天已破、離 A／B、落底、回檔警示、大戶力 ≥ +10%", "pick": "document.querySelector('#diagModal .mcl-filters')"},
            {"say": "每一列有現價、漲跌幅、離斷頭價差、賣壓狀態、落底訊號、回檔警示、大戶力和均線分數；欄位標題可以按，由大到小或由小到大排序。",
             "cap": "每列：現價、漲跌幅、離斷頭價、賣壓、落底、回檔、大戶力、均線分數", "pick": "document.querySelector('#diagModal .hl-scroll')"},
            {"say": "打股號問診，一頁看完這一檔的強弱、七科體檢、三日低月線紅半這些防守線、日線圖、同族群對照、族群強度榜，還有一句結論。",
             "cap": "個股問診：強弱、七科體檢、防守線、同族對照、結論",
             "eval": "(() => { const i = document.getElementById('dgInput'); i.value = '2330'; const b = document.getElementById('dgRun'); if (b) b.click(); })()", "pick": "document.getElementById('dgInput').parentElement", "settle": 6000},
            {"say": "下面還有這家公司在做什麼的白話說明、近八季的財報，盤中十點以後還會整理今天在漲跌什麼。",
             "cap": "公司在做什麼、近 8 季財報、盤中今天在漲跌什麼", "pick": find("#diagModal *", "在做什麼")},
        ],
    },
    {
        "key": "tb-screener", "title": "系統選股", "section": TB, "tab": None,
        "scenes": [
            tb_intro("系統選股", "系統選股，勾條件、拉門檻，一次篩出同時符合的名單。", "「系統選股」：勾條件，篩出同時符合的名單"),
            tb_open("openScreenerPanel", "條件有均線分數、籌碼暴增、主動式ETF持有、法人買超、處置股倒數、河流位置、融資融券今天增減，還有融資斷頭線、賣壓狀態和形態；勾要用的、拉一下門檻。條件勾越多，名單越少，也越嚴格。",
                    "勾條件、拉門檻：條件越多名單越少", settle=4000, pick="document.querySelector('#screenerModal .scr-grid')"),
            {"say": "融資融券的今天增減也能當條件：融資今天增加或減少多少張、融券今天增加或減少多少張，門檻直接按按鈕選，像五百、一千、一千五百、五千張。名單會照增減的張數排，融資增加最多、融券增加最多的在最上面。證交所的融資融券要晚上九點左右才公布，白天篩不到。",
             "cap": "💰 融資／融券今天增減：按門檻鈕選 ≥1,000、1,500、5,000 張…",
             "pick": find("#screenerModal .scr-ct", "融資今天增加") + ".parentElement"},
            {"say": "懶得自己勾，可以直接按這一排的範本，像創高黑龍、強勢紅K、法人認養、籌碼暴增、河流便宜，還有融資大增、融資大減、融券大增、融券大減，和VCP收斂、W底、頭肩底這些形態，一鍵帶入條件。",
             "cap": "範本一鍵帶入：創高黑龍、融資大增、籌碼暴增、形態…", "pick": find("#screenerModal .scr-pre", "創高黑龍") + ".parentElement"},
            {"say": "按開始篩選，下面就列出符合的股票；點名單任一列，會打開個股問診，帶出那一檔。",
             "cap": "開始篩選 → 點一列開個股問診", "clickPick": find("#screenerModal .scr-pre", "創高黑龍"), "click": "#screenerModal .scr-go", "pick": visible("#screenerModal table") + " || document.querySelector('#screenerModal .scr-go')", "settle": 4000},
        ],
    },
    {
        "key": "tb-dyn", "title": "動能選股", "section": TB, "tab": None,
        "scenes": [
            tb_intro("動能選股", "下方工具列最後一顆動能選股，照券商App的動能選股和動能節奏做的五份名單。", "下方工具列「動能選股」：五份動能名單"),
            tb_open("openDynPanel", "上面五個分頁：熱門趨勢概念股、動能排行、日動能、週動能和法人動能。寫即時的，盤中用現價重算、名單跟著行情換；寫盤後的，名單收盤後才更新。",
                    "五個分頁：（即時）盤中跟著行情換、（盤後）收盤後更新", settle=5000, target="#dynBody .hw-tabs"),
            {"say": "熱門趨勢概念股：在二百四十日最高收盤附近、二百四十日漲幅大的股票。上面三排門檻可以點：離二百四十日高幾趴、二百四十日漲幅多少、五日均成交值多少。",
             "cap": "熱門趨勢概念股：240 日新高附近＋240 日漲幅大；三排門檻可以點", "pick": "document.querySelector('#dynBody .dyn-params')", "settle": 1500},
            {"say": "每檔有價格、漲跌幅、二百四十日最高和漲幅、離高多少、族群、均線、成交值和大戶力，創新高的標新高。欄位名稱點一下排序，再點一下大小顛倒；閃黃紅色的，是同時在強勢股觀察中、強勢紅K、二四零、二六零兩份以上的股票。",
             "cap": "欄位點一下排序；閃黃紅＝四份名單重複兩份以上", "pick": "document.querySelector('#dynBody .dyn-table')"},
            {"say": "動能排行是盤後的：本週、本月、本季、今年以來的漲幅都在全市場前五趴，而且收盤創二百四十日新高。上面可以改前幾趴，也可以把差一個的列出來；每個漲幅底下寫全市場第幾名。",
             "cap": "動能排行（盤後）：週／月／季／年漲幅都在前 5%＋創高", "click": "#dynBody [data-dyn-tab=\"rank\"]", "pick": "document.querySelector('#dynBody .dyn-meta')", "settle": 3000},
            {"say": "日動能是即時的：動能是價格跟八日指數平均線的乖離乘一點四，強勢是正六以上，弱勢是負六以下，照今天成交金額排。上榜寫連續幾天，新就是今天剛上榜；動能底下的小字是跟前一天比。",
             "cap": "日動能（即時）：強勢 ≥+6／弱勢 ≤−6，照成交金額排；新＝今天剛上榜", "click": "#dynBody [data-dyn-tab=\"day\"]", "pick": "document.querySelector('#dynBody .dyn-table')", "settle": 3500},
            {"say": "週動能一樣的算法換成週K，照這週累計成交金額排；整排都是新，就是這些股票這週才轉強。",
             "cap": "週動能（即時）：週K、這週成交金額；新＝這週才轉強", "click": "#dynBody [data-dyn-tab=\"week\"]", "pick": "document.querySelector('#dynBody .dyn-meta')", "settle": 3000},
            {"say": "法人動能有四張名單：價量創新高、投信剛買準突破、投信動能連買、外資動能連買。外資投信是收盤後公布的，盤中看到的是前一個交易日的名單。",
             "cap": "法人動能：價量創新高／投信剛買準突破／投信動能連買／外資動能連買", "click": "#dynBody [data-dyn-tab=\"inst\"]", "pick": "document.querySelector('#dynBody .dyn-side')", "settle": 3000},
            {"say": "機器人代碼二四零、二五零、二六零、二七零、二八零，跟這裡是同一份；首頁也有熱門趨勢概念股、日動能、週動能三欄。",
             "cap": "機器人 240／250／260／270／280 同一份；首頁也有 240、260、270", "target": "#dynBody .hw-tabs"},
        ],
    },
    {
        "key": "tb-track", "title": "個股訊號追蹤", "section": TB, "tab": None,
        "scenes": [
            tb_intro("個股盤中訊號追蹤", "個股訊號追蹤，只看你的自選股今天出現了哪些訊號，不用在一堆名單裡找。", "「個股訊號追蹤」：只看自選股今天的訊號"),
            {"say": "上面一排是自選股的分組，跟自選股面板同一份，選一組就只看那一組。", "cap": "分組：跟自選股同一份",
             # 錄影的瀏覽器是空的自選股：先加幾檔今天有訊號的（只存在錄影的瀏覽器，沒設同步碼不會上傳）
             "eval": CLOSE_ALL + "; openWatchPanel(); document.getElementById('wlAddInput').value = '1303 6505 2480 3287 3406 6834 1301 8046';"
                     " document.getElementById('wlAddBtn').click(); document.getElementById('watchModal').hidden = true; openTrackPanel()",
             "settle": 9000, "pick": find("#trackModal .wl-gtab", "全部") + ".parentElement"},
            {"say": "現況表列出每一檔的漲跌幅、狀態，像發動中、漲停、盤中大戶偏買、處置股，還有今天出了幾個訊號、最新是哪一個。",
             "cap": "① 現況：漲跌幅、狀態、今天訊號數、最新訊號", "pick": visible("#trackModal table")},
            {"say": "今日訊號照時間列出：發動、特大買賣單、四項精選、主力翻多翻空、創高黑龍、一加二多，上面的按鈕可以只看其中一種。",
             "cap": "② 今日訊號：照時間列，可只看一種", "pick": find("#trackModal .wl-sort", "特大買單") + ".parentElement"},
            {"say": "提醒可以設到價、跌破均線，自選股一出現新訊號，就跳通知加響聲。網頁要開著才收得到。",
             "cap": "🔔 提醒：到價、跌破均線、出現訊號（網頁要開著）", "clickPick": find("#trackModal .wl-sort", "提醒"), "pick": find("#trackModal .wl-sort", "提醒"), "settle": 2000},
        ],
    },
    {
        "key": "tb-river", "title": "估值河流圖", "section": TB, "tab": None,
        "scenes": [
            tb_intro("估值河流圖", "估值河流圖，把股價放進本益比河道裡，看現在是便宜、合理還是貴。", "「估值河流圖」：現在便宜還是貴"),
            tb_open("openRiverPanel", "輸入股號或股名，或按下面的範例，就畫出這一檔的河流圖。",
                    "輸入股號或股名，畫出河流圖", settle=3000, pick="document.getElementById('rivQ').parentElement"),
            {"say": "紅線是股價，彩色河道由下而上是特價、便宜、貴、昂貴；中間的虛線是分水嶺，等於近四季EPS乘上同族群本益比的中位數。股價在分水嶺下面，代表相對同族群偏便宜。",
             "cap": "紅線＝股價；河道：特價→便宜→貴→昂貴；虛線＝分水嶺",
             "clickPick": find("#rivModal .scr-pre", "2492"), "pick": visible("#rivModal svg") + " || " + visible("#rivModal canvas"), "settle": 5000},
            {"say": "河道會隨公司每季的體質上下移動，同樣的股價，體質變好時會從貴變便宜。虧損或本益比超過兩百倍的不畫。",
             "cap": "河道跟著每季 EPS 移動；虧損、本益比 >200 不畫", "pick": find("#rivModal *", "這張圖怎麼看")},
            {"say": "最下面這張清單，是均線分數十分以上、又落在便宜區以下的股票：位置強，價格又不貴。",
             "cap": "⭐ 均線分數 ≥10 × 便宜區：位置強又不貴", "pick": find("#rivModal *", "均線分數 ≥10 × 便宜區")},
        ],
    },
    {
        "key": "tb-lab", "title": "研究室", "section": TB, "tab": None,
        "scenes": [
            tb_intro("研究室", "研究室看的是盤勢以外的大方向，有六個分頁。", "「研究室」：盤勢以外的大方向"),
            tb_open("openLabPanel", "國際大事行事曆：非農、CPI、聯準會這些數據，台灣時間幾點公布，前值、預期和公布值；最上面寫下一件大事是什麼時候。",
                    "🌐 國際大事行事曆：台灣時間幾點公布、前值／預期／公布值", pick=find("#labModal *", "下一件大事")),
            {"say": "行事曆依週排列，紅底是三顆星的大事，數字公布後大約一小時內補上；法說會每天一筆，紫色是你的自選股。名詞看不懂，點書本符號到小學堂。",
             "cap": "紅底＝★★★大事；紫色＝你的自選股；📖 小學堂", "pick": find("#labModal .mc-h", "① 行事曆"),
             "eval": "try { ipoLoad(); } catch (_) {}"},   # 抽籤股資料先抓（要好幾秒），錄到那一頁時已經好了
            {"say": "資金保護傘看融資水位、加權指數和櫃買指數有沒有跌破月線、季線，合成收傘、備傘、半開、全開四種狀態。",
             "cap": "🛡 資金保護傘：收傘／備傘／半開／全開", "clickPick": find("#labModal .chart-tab", "資金保護傘"), "pick": find("#labModal .chart-tab", "資金保護傘") + ".parentElement", "settle": 4000},
            {"say": "外資空單看期貨籌碼：上面是加權、櫃買、融資、三大法人、外資台指淨空單、外資買權賣權、散戶小台微台和 P/C 的最新數字，每一項都標資料日期，融資晚上九點四十分以後才更新",
             "cap": "📉 外資空單：最新數字＋資料日期（融資 21:40 後更新）", "clickPick": find("#labModal .chart-tab", "外資空單"), "pick": "document.querySelector('#labModal .fp-cards')", "settle": 4000},
            {"say": "下面九張圖可以切三個月、六個月、一年，滑鼠移到圖上，手機就點一下，看那一天的數字；最下面的關係統計，算這些籌碼跟指數漲跌有沒有關係",
             "cap": "切 3 個月／6 個月／1 年；移到圖上看當天數字", "pick": "document.getElementById('fcTx')",
             "eval": "(() => { const w = document.querySelector('[data-fc-chart=\\'tx\\']'); if (w){ const b = w.querySelector('svg').getBoundingClientRect(); fcTipShow(w, b.left + b.width * 0.93); } })()"},
            {"say": "內部人看董監事、經理人每個月加碼還是減碼，疊上四百張大戶的持股比例。",
             "cap": "👥 內部人：董監、經理人每月加減碼＋400 張大戶比", "clickPick": find("#labModal .chart-tab", "內部人"), "pick": find("#labModal .chart-tab", "內部人") + ".parentElement", "settle": 4000},
            {"say": "抽籤股列出最近可以抽籤的新股和增資股：承銷價、今天收盤、抽中的獲利空間、承銷張數、申購期間和抽籤日；下面是最近兩週的抽籤結果和中籤率。",
             "cap": "🎫 抽籤股：承銷價、收盤、獲利空間、抽籤日、中籤率", "clickPick": find("#labModal .chart-tab", "抽籤股"), "pick": "document.querySelector('#labBody .ipo-scroll') || document.getElementById('labBody')", "settle": 8000},
            {"say": "K棒道場是看K棒型態的練習場：五堂型態課，紅劍、黑豹、黑飛舞、三角收斂、穿山惡龍，每一堂還有語音課程，再加十題真實日K的考試，答完可以跑圖看後面十天。首頁今日提醒旁邊也有一顆K棒道場的按鈕。",
             "cap": "🕯️ K棒道場：五堂型態課（含語音）＋10 題日K考試＋跑圖", "clickPick": find("#labModal .chart-tab", "K棒道場"), "pick": find("#labModal .chart-tab", "K棒道場") + ".parentElement", "settle": 4000},
        ],
    },
]

# 新手入門（2026-10-13 使用者：首頁、K線圖，還有怎麼放到 iPhone／iPad／Android／電腦桌面）；放在清單最前面
BASIC = "新手入門"
CLOSE_CHARTS = "try { while (chartWindows.size && closeTopChartWindow()) {} } catch (_) {} try { closeStockChart(); } catch (_) {} try { closeGroupDetail(); } catch (_) {}"
BOT_COL = "[...document.querySelectorAll('#botBody .bot-col')]"
RM_SEC = "[...document.querySelectorAll('#remindBody .rm-sec')].find((e) => e.textContent.trim().slice(0, 14).includes('%s'))"   # 用標題找，不用第幾塊（加新的一塊就會框錯）
MB_CARD = "[...document.querySelectorAll('#mbBody .bf-card')].find((e) => (e.querySelector('.bf-ct') || e).textContent.includes('%s'))"
BOT_CHIP = "document.querySelector('#botBody .bot-chip[data-bot-run=\\'{}\\']')"
BASIC_VIDEOS = [
    {
        "key": "basic-home", "title": "首頁怎麼看", "section": BASIC, "tab": None,
        "scenes": [
            {"say": "打開網站就是首頁，盤中每十五秒更新。最上面是加權、櫃買、盤勢監控和台指期，點價位開K線圖。", "cap": "最上面看大盤：加權、櫃買、盤勢監控、台指期",
             "eval": CLOSE_ALL + "; " + CLOSE_CHARTS + "; " + SEED905, "pick": "document.querySelector('header .mkt-row1')", "settle": 1200},
            {"say": "這一排是國際行情，點一下也會開圖。SOXX和台積電ADR，台灣白天也會跳。",
             "cap": "國際行情：SOXX、台積電 ADR 台灣白天也會跳", "pick": "document.getElementById('mktWorld')", "settle": 500},
            {"say": "這顆選股是獨立的一頁：左邊看圖，右邊點條件、看名單。",
             "cap": "🎯 選股：左邊看圖，右邊點條件、看名單", "pick": "document.getElementById('spkBtn')", "settle": 500},
            {"say": "旁邊還有盤中訊號、機器人代碼、看盤版面和教學。",
             "cap": "盤中訊號、機器人代碼、看盤版面、今日提醒、教學", "pick": "document.getElementById('guideBtn').parentElement", "settle": 500},
            {"say": "這裡切換強勢、弱勢，旁邊是前六大族群，點了看每一檔。",
             "cap": "強勢／弱勢切換、前六大族群；點族群看每一檔", "pick": "[document.getElementById('tabStrong'), document.getElementById('tabWeak'), document.getElementById('top6Strip')]", "settle": 500},
            {"say": "下面一欄一欄是名單。最左邊是融資增減、股期成交量、週轉率和營收。",
             "cap": "最左邊：融資增減、股期成交量、週轉率、營收", "pick": "[...document.querySelectorAll('#app .home-rank4 > *')].slice(0, 2)", "settle": 500},
            {"say": "接著是偏空名單，像三十二是新刀劍空，一二三是十二空。九九九，是三十二、一二三、七七七裡重複兩份以上的。",
             "cap": "偏空：32、123、193、194、777；999＝重複的", "pick": "[...document.querySelectorAll('#app .home-rank4 > [data-hx-key=\"32\"], #app .home-rank4 > [data-hx-key=\"123\"]')]", "settle": 500},
            {"say": "今日即時多、今日即時空，把盤中訊號收在一起；個股訊號追蹤，只看你的自選股。",
             "cap": "今日即時多／空：盤中訊號；個股訊號追蹤：自選股", "pick": "['.htk-col', '.hnow-col.bull'].map((s) => document.querySelector('#app ' + s)?.closest('.home-rank4 > *')).filter(Boolean)", "settle": 500},
            {"say": "九零五突破，是五分K收盤站上開盤第一根的最高價；一加二，是連昨天最高價也站上。",
             "cap": "905：站上開盤第一根高點；1+2：昨高也站上",
             "pick": "[" + find("#app .home-rank4 .hr-title", "905 突破廣播") + ", " + find("#app .home-rank4 .hr-title", "1+2 突破廣播") + "].map((e) => e && e.closest('.home-rank4 > *')).filter(Boolean)", "settle": 500},
            {"say": "強中強，是四份強勢名單裡重複兩份以上的；右邊還有火多多、當沖多這些。",
             "cap": "強中強：四份強勢名單裡重複兩份以上的",
             "pick": "[" + find("#app .home-rank4 .hr-title", "強中強") + ", document.querySelector('#app .home-rank4 > [data-hx-key=\"23\"]')].map((e) => e && e.closest('.home-rank4 > *')).filter(Boolean)", "settle": 500},
            {"say": "想多加一欄，在這裡輸入機器人代碼，按加入。",
             "cap": "➕ 首頁加欄位：輸入代碼，最多加 10 欄", "pick": "document.querySelector('#app .hx-bar')", "settle": 500},
            {"say": "最下面這排有二十一個工具；每一欄的意思，寫在首頁最底下的表格。", "cap": "最下面 21 個工具（可以左右滑）；各欄說明在最底下", "target": "#toolbarBottom", "settle": 500},
        ],
    },
    {
        # 2026-12-25 重寫：點股票現在開的是「看盤版面」1×1，K 線圖在 #xqbGrid 的 iframe 裡（不是 #chartWindows 的浮動視窗），__tutIn／__tutBoxIn 找不到它；
        # iframe 裡的元素 pick 要回傳陣列（[元素]），record.js 才會換算位置
        "key": "basic-chart", "title": "K線圖怎麼用", "section": BASIC, "tab": None, "vp": [1440, 810],
        "scenes": [
            {"say": "首頁左上角這個框，輸入股票代號或名稱，例如二六零三，或長榮，按Enter或放大鏡，就會打開這一檔的K線圖。",
             "cap": "輸入代號或名稱 → Enter 開 K 線圖", "eval": CLOSE_ALL + "; " + CLOSE_CHARTS + "; try { closeXqBoard(); } catch (_) {}", "target": "header .stock-search-bar", "settle": 1200},
            {"say": "圖會開在看盤版面裡。左邊是報價、股票清單和盤勢監控，右邊這一大格就是K線圖；點左邊清單的股票，右邊就換成那一檔。", "cap": "左邊報價和清單，右邊是 K 線圖",
             "eval": "(() => { const i = document.getElementById('stockSearchInput'); i.value = '2603'; document.getElementById('stockSearchGoBtn').click(); })()",
             "pick": "document.querySelector('#xqbGrid .xqb-pane')", "settle": 8000},
            {"say": "圖上面這一條，空白框打代號按Enter，也可以換一檔；加號是加進自選股，鉛筆是畫線，折線圖那顆換成走勢圖，最右邊是放大。", "cap": "打代號換股、＋自選股、✏ 畫線、⛶ 放大",
             "pick": "document.querySelector('#xqbGrid .xqb-ph')"},
            {"say": "按放大，圖會蓋滿整個看盤版面，再按一次縮回。股名旁邊紫色的是所屬族群；再來是K棒的時間、開高低收、量和漲跌，滑鼠移到哪一根，就換成那一根。", "cap": "紫色＝所屬族群；K 棒的開高低收、量、漲跌",
             "clickPick": "document.querySelector('#xqbGrid [data-xqb-max=\"0\"]')",
             "hover": "(() => { const f = document.querySelector('#xqbGrid iframe'), a = f.getBoundingClientRect(), r = f.contentDocument.getElementById('klineCanvas').getBoundingClientRect(); return [a.left + r.left + r.width * 0.45, a.top + r.top + r.height * 0.5]; })()",
             "pick": "[...document.querySelector('#xqbGrid iframe').contentDocument.querySelectorAll('#chartModalHead > div:first-child, #chartInfoBar')]", "settle": 1800},
            {"say": "這一排切週期：一、五、十、十五、三十、六十是分鐘，再來是日、週、月，最後的走勢是走勢圖。打開時是五分K；盤中分K每十五秒自己更新。", "cap": "切週期：預設 5 分K，盤中每 15 秒更新",
             "hover": "document.querySelector('#xqbGrid iframe').contentDocument.querySelector('#chartTabs .chart-tab[data-tf=\"m5\"]')",
             "pick": "[...document.querySelector('#xqbGrid iframe').contentDocument.querySelectorAll('#chartTabs .chart-tab')]"},
            {"say": "後面的樓梯版是版本，點了可以換成布林版、K線第一版、蔡老師版、RSI版、綜合版，畫的線和記號不一樣。設定最上面可以直接選K棒的畫法、選原始值或還原值，下面可以開關均線、VWAP和各種記號。樓梯版的紅線在下面是支撐，藍線在上面是壓力，線上的燈是又創新高或新低。", "cap": "版本可以換；⚙ 設定：K 棒畫法、原始值／還原值、均線、記號",
             "pick": "[...document.querySelector('#xqbGrid iframe').contentDocument.querySelectorAll('#maLegend [data-kit-ver], #maLegend [data-kit-settings]')]"},
            {"say": "五分K上，粗的黑色虛線是每天開盤的第一根，紫色直線是最近一天的十點半。九零五高和九零五低，是最近一天第一根的最高和最低，畫到十點半，旁邊寫價位。", "cap": "5 分K：開盤虛線、10:30 紫線、905 高低",
             "pick": "[document.querySelector('#xqbGrid iframe').contentDocument.getElementById('klineCanvas')]"},
            {"say": "按日，切到日線。黑色粗線是最小阻力線，時間軸下面的三角形是扣底；出現紅色的W、藍色的M，就是W底和M頭。這些記號，另外有一支影片說明。", "cap": "日線：最小阻力線、扣底、W 底 M 頭",
             "clickPick": "document.querySelector('#xqbGrid iframe').contentDocument.querySelector('#chartTabs .chart-tab[data-tf=\"daily\"]')",
             "pick": "[document.querySelector('#xqbGrid iframe').contentDocument.getElementById('klineCanvas')]", "settle": 6000},
            {"say": "主圖下面是副圖，一開始是多空趨勢加首四天燈、主力買賣超、九尾狐、連買天數主力。點左上角的名稱，就能換成外資、投信、融資、千張大戶。這也另外有一支影片說明。", "cap": "副圖：點左上角的名稱就能換",
             "pick": "[...document.querySelector('#xqbGrid iframe').contentDocument.querySelectorAll('.slot-on:not([hidden])')]"},
            {"say": "看完按右上角的關閉，就回到首頁。列表裡點股票，也會打開K線圖；加權指數、櫃買指數、台指期、國際指數，點一下也能開。", "cap": "✕ 關閉；列表點股票、點指數也能開圖",
             "pick": "document.querySelector('#xqBoard [data-xqb-close]')"},
        ],
    },
    {
        "key": "basic-bot", "title": "機器人代碼怎麼用", "section": BASIC, "tab": None,
        "scenes": [
            {"say": "首頁那排按鈕的機器人代碼：打一個代碼，就回一份名單。",
             "cap": "🤖 機器人代碼：打代碼就回名單", "eval": CLOSE_ALL + "; " + CLOSE_CHARTS + "; try { botState.cols = []; } catch (_) {}", "pick": "document.getElementById('botBtn')", "settle": 1200},
            {"say": "上面一排是全部代碼，點一下就查；也可以在框裡打代碼、股號或族群名。", "cap": "點代碼就查；也能打代碼、股號、族群名",
             "eval": "openBotPanel()", "pick": "[...document.querySelectorAll('#botBody .bot-q-row, #botBody .bot-chips')]", "settle": 1500},
            {"say": "例如點十二，就列出今天漲百分之二以上的族群，和每族漲最多的三檔。",
             "cap": "12：今天漲 2% 以上的族群＋漲最多的 3 檔", "clickPick": BOT_CHIP.format("12"), "pick": "botColEl('12')", "settle": 1500},
            {"say": "再點一九三，會排在右邊，一格一格往右排，最多開二十格。",
             "cap": "一格一格往右排，最多 20 格", "clickPick": BOT_CHIP.format("193"), "pick": "botColEl('193')", "settle": 1500},
            {"say": "一二三是十二空：今天最高漲過三趴，後來跌破五分K的二十均線。藍字剛轉弱，還不到可空；綠字是反彈沒過前高。",
             "cap": "123：①剛轉弱 ②反彈沒過前高", "clickPick": BOT_CHIP.format("123"), "pick": "botColEl('123')", "settle": 3000},
            {"say": "打股號也行，像華通，二三一三：會列出同族群漲幅排行，再附籌碼圖和問診卡。",
             "cap": "打股號：同族群漲幅排行＋籌碼圖＋問診卡", "eval": "botRun('2313')", "pick": "botColEl('2313')", "settle": 5000},
            {"say": "八八八強中強，是強勢名單重複兩份以上的；九九九空中空，是偏空名單重複兩份以上的。",
             "cap": "888 強中強、999 空中空：重複兩份以上的", "eval": "botRun('888'); botRun('999')", "settle": 4000,
             "pick": "['888', '999'].map((k) => botColEl(k)).filter(Boolean)"},
            {"say": "上面紫色的，就是開著的代碼，再點一次就收掉。最後面那顆設定同步，連一次，電腦、手機開的格子就會一樣。",
             "cap": "紫色＝開著，再點收掉；🔄 連一次就同步", "pick": "document.querySelector('#botBody .bot-chips')"},
            {"say": "右上角可以把視窗移到另一個螢幕、縮小或放大。",
             "cap": "⧉ 移到另一螢幕、－ 縮小、▢ 放大、✕ 關閉", "pick": "document.querySelector('#botHead .bot-win-acts')"},
            {"say": "每個代碼是什麼，最下面都有說明。關掉再打開，會回到上次的畫面。", "cap": "最下面：全部代碼的說明，點代碼直接查",
             "pick": "[document.querySelector('#botBody .bot-help')]"},
        ],
    },
    {
        "key": "basic-sgt", "title": "盤中訊號分頁（一格一格看）", "section": BASIC, "tab": None,
        "scenes": [
            {"say": "首頁那排按鈕的盤中訊號分頁，把盤中訊號的每一個分頁，做成一格一格，像機器人代碼一樣往右排，可以同時看好幾個分頁。",
             "cap": "📶 盤中訊號分頁：一個分頁一格，同時看好幾個", "eval": CLOSE_ALL + "; " + CLOSE_CHARTS + "; try { closeSgt(); } catch (_) {}" + "; document.getElementById('sgtBtn').scrollIntoView({ block: 'center' })", "target": "#sgtBtn", "settle": 1200},
            {"say": "上面這一排是全部的分頁名稱，紅色是偏多，綠色是偏空，紫色是選股和綜合名單。點一下開一格，再點一次收掉。",
             "cap": "點分頁名稱開一格，再點收掉；紅＝多、綠＝空、紫＝選股", "eval": "openSgtPanel()", "pick": "document.querySelector('#sgtBody .bot-chips')", "settle": 2000},
            {"say": "例如點今日即時多、新刀劍空三十二、空族群必殺一九三，三個分頁就一格一格排開，內容跟盤中訊號一樣，盤中自動更新。",
             "cap": "同時開今日即時多、新刀劍空(32)、空族群必殺(193)", "eval": "['now', 'bladeShort', 'kill193'].forEach((k) => sgtRun(k))", "pick": "document.querySelector('#sgtBody .sgt-pane')", "settle": 4000},
            {"say": "上下兩排各自開分頁，每排最多十格，點一下哪一排，新的格子就開在哪一排；兩排中間的把手可以拉高度。",
             "cap": "上下兩排各自開（每排最多 10 格）；中間把手拉高度", "pick": "document.querySelector('#sgtBody .sgt-pane')"},
            {"say": "每一格的上下左右四邊和右下角，都可以拉大拉小；按住格子上面的名稱，可以拖到別的位置或另一排。",
             "cap": "每格四邊／右下角拉大小；拖名稱換位置或換排", "pick": "document.querySelector('#sgtBody .sgt-pane-head')"},
            {"say": "你捲到哪裡，那一格就停在哪裡：新的訊號進來，不會把你正在看的那幾筆往下擠；你還在捲的時候，這一格先不換內容，停下來才補上。捲在最上面的話，新訊號就從最上面冒出來。",
             "cap": "捲到哪停在哪：新訊號不會把正在看的擠走；捲動中先不換內容", "pick": "document.querySelector('#sgtBody .sgt-cell')"},
            {"say": "右上角的按鈕，跟機器人代碼一樣：移到另一螢幕、最小化、最大化和關閉，下次打開會回到上次最後看的畫面。",
             "cap": "⧉ 移到另一螢幕、－ 最小化、▢ 最大化、✕ 關閉", "pick": "document.querySelector('#sgtHead .bot-win-acts')"},
        ],
    },
    {
        "key": "basic-remind", "title": "今日提醒（警示股）", "section": BASIC, "tab": None,
        "scenes": [
            {"say": "首頁那排按鈕的今日提醒，整理每天的警示股。每天早上八點以後，第一次打開網頁才會自動跳出來；其他時候，按這裡再開。",
             "cap": "🔔 今日提醒：每天早上 8 點後第一次打開才自動跳出", "eval": CLOSE_ALL + "; " + CLOSE_CHARTS + "; document.getElementById('remindBtn').scrollIntoView({ block: 'center' })", "target": "#remindBtn", "settle": 1200},
            {"say": "最上面是融資斷頭線：容易回檔的，還有接近底部的，是用融資成本算出來的。", "cap": "💥 融資斷頭線：容易回檔／接近底部",
             "eval": "openRemindPanel()", "pick": RM_SEC % "融資斷頭線", "settle": 1500},
            {"say": "第二塊是形態候選：紅色是已經站上觸發價，灰色是離觸發價三趴以內。這只是候選，不是買進訊號。", "cap": "📐 形態候選：紅＝已站上觸發價、灰＝差 3% 以內",
             "pick": RM_SEC % "形態候選"},
            {"say": "再下面是今天入獄：今天新公告、下一個交易日起進處置的股票，寫處置期間、幾分鐘撮合一次和解鎖日。", "cap": "🚨 今天入獄：處置期間、撮合、解鎖日",
             "pick": RM_SEC % "🚨"},
            {"say": "解鎖，是接下來兩個交易日出關、恢復正常交易的股票。", "cap": "🔓 解鎖：接下來兩個交易日恢復正常交易", "pick": RM_SEC % "🔓"},
            {"say": "連續警告：明天再被警告，就可能分盤或延長處置，持有的要留意。", "cap": "⚠️ 連續警告：明天再被警告可能分盤或延長處置", "pick": RM_SEC % "⚠️ 連續警告"},
            {"say": "點代號會打開那一檔的K線圖。看完按叉叉關掉。", "cap": "點代號 → K 線圖", "pick": "(" + RM_SEC % "⚠️ 連續警告" + ").querySelector('.rm-code')"},
        ],
    },
    {
        "key": "basic-ios", "title": "iPhone／iPad 放到主畫面", "section": BASIC, "tab": None, "shots": True,
        "scenes": [
            {"say": "把網站放到主畫面，以後像App一樣一點就開，不用再找網址。先看iPhone：用Safari打開我們的網站。", "cap": "iPhone：用 Safari 打開網站",
             "eval": "tutIllus('iphone', 'site')", "target": "#ilUrl", "settle": 1500},
            {"say": "點下方的分享按鈕，就是一個方框加上向上的箭頭。", "cap": "② 點下方「分享」（方框＋向上箭頭）", "eval": "tutIllus('iphone', 'share')", "target": "#ilShare"},
            {"say": "選單往下滑，找到加入主畫面，點它。", "cap": "③ 往下滑，點「加入主畫面」", "eval": "tutIllus('iphone', 'sheet')", "target": "#ilAddHome"},
            {"say": "名字可以改短一點，例如族群強弱，再點右上角的新增。", "cap": "④ 名字可以改短，點右上角「新增」", "eval": "tutIllus('iphone', 'add')", "target": "#ilAddBtn"},
            {"say": "主畫面就會多一個族群強弱的圖示，以後點它就直接打開網站。", "cap": "⑤ 主畫面多一個圖示，一點就開", "eval": "tutIllus('iphone', 'home')", "target": "#ilIcon"},
            {"say": "iPad也一樣用Safari，分享按鈕在上面網址列的右邊。", "cap": "iPad：「分享」在網址列右邊", "eval": "tutIllus('ipad', 'share')", "target": "#ilShare"},
            {"say": "點了以後選加入主畫面，再按新增，就完成了。", "cap": "點「加入主畫面」→「新增」", "eval": "tutIllus('ipad', 'sheet')", "target": "#ilAddHome"},
            {"say": "iPad的主畫面一樣會多一個圖示。", "cap": "iPad 主畫面多一個圖示", "eval": "tutIllus('ipad', 'home')", "target": "#ilIcon"},
            {"say": "如果是從LINE點連結進來的，網頁是開在LINE裡面，沒辦法加到主畫面。先點右上角的選單，選用瀏覽器開啟，再照前面的步驟做。",
             "cap": "從 LINE 進來：先「用瀏覽器開啟」", "eval": "tutIllus('line')", "target": "#ilOpen"},
            {"say": "用iPhone的Chrome也可以：點網址列右邊的分享，選加入主畫面；找不到的話往下滑，點編輯動作把它加進來。手機版本不同，按鈕的字可能差一點，位置都差不多。",
             "cap": "iPhone Chrome：分享 →「加入主畫面」", "eval": "tutIllus('ioschrome', 'share')", "target": "#ilShare"},
        ],
    },
    {
        "key": "basic-android", "title": "Android 放到主畫面", "section": BASIC, "tab": None, "shots": True,
        "scenes": [
            {"say": "Android手機用Chrome打開我們的網站，可以放到桌面，以後像App一樣一點就開。", "cap": "Android：用 Chrome 打開網站",
             "eval": "tutIllus('android', 'site')", "target": "#ilUrl", "settle": 1500},
            {"say": "點右上角三個點的選單。", "cap": "② 點右上角「⋮」", "eval": "tutIllus('android', 'menu')", "target": "#ilMenu"},
            {"say": "點加到主畫面；有的手機寫的是安裝應用程式，點那個也可以。", "cap": "③ 點「加到主畫面」（或「安裝應用程式」）", "eval": "tutIllus('android', 'sheet')", "target": "#ilAddHome"},
            {"say": "名字可以改短，點新增；如果又問要不要加到主畫面，點自動新增，或新增。", "cap": "④ 點「新增」", "eval": "tutIllus('android', 'add')", "target": "#ilAddBtn"},
            {"say": "桌面就會多一個族群強弱的圖示，一點就開。手機品牌不同，選單的字可能差一點，位置都差不多。", "cap": "⑤ 桌面多一個圖示，一點就開",
             "eval": "tutIllus('android', 'home')", "target": "#ilIcon"},
        ],
    },
    {
        "key": "basic-pc", "title": "電腦建立桌面捷徑", "section": BASIC, "tab": None, "shots": True,
        "scenes": [
            {"say": "電腦用Chrome打開我們的網站，可以在桌面建立捷徑，以後點兩下就開。", "cap": "電腦：用 Chrome 打開網站",
             "eval": "tutIllus('pc', 'site')", "target": "#ilUrl", "settle": 1500},
            {"say": "點右上角三個點的選單。", "cap": "② 點右上角「⋮」", "eval": "tutIllus('pc', 'menu')", "target": "#ilMenu"},
            {"say": "選投放、儲存及分享，右邊再點建立捷徑。", "cap": "③「投放、儲存及分享」→「建立捷徑…」", "eval": "tutIllus('pc', 'sheet')", "target": "#ilShortcut"},
            {"say": "名字可以改，勾在視窗中開啟，打開時就像一個獨立的程式，再按建立。", "cap": "④ 勾「在視窗中開啟」→「建立」", "eval": "tutIllus('pc', 'create')", "target": "#ilWindow"},
            {"say": "桌面就會多一個族群強弱的圖示，點兩下就開。", "cap": "⑤ 桌面多一個圖示，點兩下就開", "eval": "tutIllus('pc', 'desk')", "target": "#ilIcon"},
            {"say": "打開以後，在下面工作列的圖示按右鍵，選釘選到工作列，以後點一下就開。", "cap": "工作列圖示按右鍵 →「釘選到工作列」", "target": "#ilTask"},
            {"say": "用Edge的話，點右上角三個點，選應用程式，再點將此網站安裝為應用程式。", "cap": "Edge：「⋯」→「應用程式」→「安裝為應用程式」",
             "eval": "tutIllus('pc', 'edge')", "target": "#ilShortcut"},
            {"say": "如果只想存書籤，按鍵盤的Ctrl加D，Mac是Command加D，就會存到書籤列。瀏覽器版本不同，選單的字可能差一點，位置都差不多。",
             "cap": "存書籤：Ctrl＋D（Mac ⌘＋D）", "eval": "tutIllus('pc', 'keys')", "target": "#ilKeys"},
        ],
    },
]

# 2026-11-02 使用者：有更新、漏掉說明的影片都補上——新增觀察股簡報、融資簡報、自選族群個股、籌碼日報三頁週分析
_NEW_BASIC = [
    {
        "key": "basic-brief", "title": "觀察股簡報（本週誰最強、營收誰在加速）", "section": BASIC, "tab": None,
        "scenes": [
            {"say": "首頁那排按鈕的觀察股簡報，分兩張：熱門族群，本週誰最強；還有營收，觀察股誰在加速。",
             "cap": "📋 觀察股簡報：本週誰最強＋營收誰在加速", "eval": CLOSE_ALL + "; " + CLOSE_CHARTS + "; document.getElementById('briefBtn').scrollIntoView({ block: 'center' })", "target": "#briefBtn", "settle": 1200},
            {"say": "上面這一張是熱門族群，本週誰最強。全部族群，從上週收盤到最新收盤的平均漲跌，排前十名，左邊是長條圖。",
             "cap": "族群：本週（上週收盤→最新收盤）平均漲跌前 10 名", "eval": "openBriefPanel()", "pick": "document.querySelector('#briefBody .bf-slide .bf-card')", "settle": 4500},
            {"say": "每個族群再抓強勢股：本週漲最多的，加上本週曾亮燈的；紅點就是本週有收盤漲停。點任何一檔，會打開K線圖。",
             "cap": "每族強勢股；● ＝本週曾亮燈（收盤漲停）；點股票開 K 線", "pick": "document.querySelector('#briefBody .bf-gcard')"},
            {"say": "再往下是本週發動股票：本週有發動，而且收盤還站在箱頂上的；盤中發動後收盤跌回箱頂下的不列。前面的時間是那天第一次發動，數字是本週漲跌。",
             "cap": "本週發動股票：收盤還站在箱頂上的；時間＝第一次發動", "pick": find("#briefBody .bf-ct", "本週發動股票")},
            {"say": "下面這一張是營收，觀察股誰在加速。全部族群照當月營收年增的中位數排前十名；每個族群的強勢股，是年增三成以上的，標出加速、放緩或年增為負，還有公布隔日的漲跌。",
             "cap": "營收：族群年增中位數前 10；強勢股年增 ≥30%，加速／放緩、公布隔日漲跌", "eval": "document.querySelectorAll('#briefBody .bf-slide')[1].scrollIntoView({ block: 'start' })", "pick": "[...document.querySelectorAll('#briefBody .bf-slide')[1].querySelectorAll('.bf-card, .bf-gcard')].slice(0, 3)", "settle": 1500},
            {"say": "簡報開著的時候，每分鐘用最新的資料重畫。這只整理位置和強弱，不是買賣建議。看完按叉叉關掉。",
             "cap": "每分鐘自動更新；不是買賣建議", "pick": "document.getElementById('briefClose')"},
        ],
    },
    {
        "key": "basic-mb", "title": "融資簡報（融資還沒殺完？）", "section": BASIC, "tab": None,
        "scenes": [
            {"say": "首頁那排按鈕的融資簡報，看借錢買股票的人退了沒有，資料是上市的融資餘額。",
             "cap": "💰 融資簡報：借錢買股票的人退了沒有", "eval": CLOSE_ALL + "; " + CLOSE_CHARTS + "; document.getElementById('mbBtn').scrollIntoView({ block: 'center' })", "target": "#mbBtn", "settle": 1200},
            {"say": "最上面是大盤融資維持率：一百六以上正常，一百五到一百六偏低，一百四到一百五警戒，一百四以下危險。",
             "cap": "維持率：≥160% 正常、150～160% 偏低、<140% 危險", "eval": "openMbPanel()", "pick": MB_CARD % "收盤", "settle": 5000},
            {"say": "旁邊是加權指數和維持率的走勢，日期上下對齊。", "cap": "加權指數和維持率走勢，日期上下對齊",
             "pick": MB_CARD % "加權指數 日K"},
            {"say": "往下是這次跟上一次比：上一次大跌融資退了多少，這次退了多少，算出這次退到上一次的幾趴。",
             "cap": "這次 vs 上一次：融資退了多少", "pick": MB_CARD % "這次 vs 上一次"},
            {"say": "這是融資餘額每天的增減，看融資是在退還是又在加。", "cap": "每天融資增減（億）長條圖", "pick": MB_CARD % "單日增減"},
            {"say": "指數和融資的走勢放在一起，看誰先見頂、差幾天。", "cap": "指數 vs 融資：誰先見頂、差幾天", "pick": MB_CARD % "指數 vs 融資"},
            {"say": "最後是加權指數在均線的哪裡：月線、季線、半年線，還有離收盤幾趴。", "cap": "加權離月線／季線／半年線幾 %", "pick": MB_CARD % "加權在均線的哪裡"},
            {"say": "這些數字都是用資料自己算出來的事實，每天晚上更新，不是買賣建議。看完按叉叉關掉。",
             "cap": "資料每天晚上更新；不是買賣建議", "pick": "document.getElementById('mbClose')"},
        ],
    },
    {
        "key": "basic-wg", "title": "自選族群個股（一檔看整個族群）", "section": BASIC, "tab": None,
        "scenes": [
            {"say": "首頁那排按鈕的自選族群個股，輸入一檔股票，就開一格這檔所屬的族群排行。",
             "cap": "⭐ 自選族群個股：輸入一檔，開出它所屬族群的排行", "eval": CLOSE_ALL + "; " + CLOSE_CHARTS + "; document.getElementById('wgBtn').scrollIntoView({ block: 'center' })", "target": "#wgBtn", "settle": 1200},
            {"say": "在這裡輸入股號或名稱，按加入。例如二六零三，就會開出長榮所屬族群的漲幅排行，有多方線和空方線。",
             "cap": "輸入股號或名稱 → 加入，開一格族群排行",
             "eval": "openWgPanel(); setTimeout(() => { const i = document.getElementById('wgQ'); i.value = '2603'; document.querySelector('#wgBody [data-wg-go]').click(); }, 800)",
             "pick": "document.querySelector('#wgBody .bot-q-row')", "settle": 5000},
            {"say": "再輸入二三一三，又開一格；最多十格，一格一格往右排，每一格自己上下捲，開了哪幾格會記在這台電腦。",
             "cap": "最多 10 格，一格一格往右排；開了哪幾格會記住",
             "eval": "(() => { const i = document.getElementById('wgQ'); i.value = '2313'; document.querySelector('#wgBody [data-wg-go]').click(); })()",
             "pick": "document.getElementById('wgColsBox')", "settle": 4500},
            {"say": "每一檔後面多兩欄融資斷頭價：A是最高點追的，B是五日平均價線追的；下面小字是離現價差幾趴，已經跌破就標紅。欄位標題可以按，用來排序。",
             "cap": "A／B 融資斷頭價＋離現價 %（已破標紅）；點欄位標題排序", "pick": "document.getElementById('wgColsBox')"},
            {"say": "右上角的按鈕跟機器人代碼一樣：移到另一螢幕、最小化、最大化和關閉。",
             "cap": "⧉ 移到另一螢幕、－ 最小化、▢ 最大化、✕ 關閉", "pick": "document.querySelector('#wgHead .bot-win-acts')"},
        ],
    },
]
_NEW_TB = [
    {
        "key": "tb-weekly", "title": "籌碼日報：三頁週分析（自選／季報EPS／收盤觀察股）", "section": TB, "tab": None,
        "scenes": [
            tb_open("openSwingPanel", "籌碼日報標題下面有三顆週分析按鈕：自選觀察股週分析、季報EPS，和收盤觀察股週分析。這支影片依序看一下。",
                    "籌碼日報標題下面：三顆週分析按鈕", settle=4500, pick="document.querySelector('#swingBody .sp-wkbar')"),
            {"say": "第一個是自選觀察股週分析，只算你自己的分組：預設是自選三和多觀察，之後新建的分組會自動加進來，上面可以勾選要算哪幾組。",
             "cap": "自選觀察股 週分析：只算自己的分組（預設自選三＋多觀察）", "eval": "(() => { wlMutate((d) => { let g = d.groups.find((x) => x.name === '自選三'); if (!g){ g = { id: wlNewGroupId(d), name: '自選三', items: [] }; d.groups.push(g); } ['2330', '2317', '2454', '3017', '6505', '2603', '3231', '2382', '3037', '2308'].forEach((c) => { if (!g.items.some((it) => it.code === c)) g.items.push({ code: c, addedAt: twTodayStr() }); }); }); wkState.open = true; wkState.page = 'mine'; renderSwing(); document.getElementById('swingInner').scrollTop = 0; })()",
             "pick": "document.querySelector('#swingBody .wk-h1')", "settle": 16000},
            {"say": "下面依序是族群總覽、功課重點、高檔、月線下、危險個股，和近四週表現；近四週表現，最接近今天的那一週排在最上面。上面的目錄點了就跳過去。",
             "cap": "族群總覽、功課重點、高檔、月線下、危險個股、近四週表現", "pick": "document.querySelector('#swingBody .wk-nav')"},
            {"say": "第二個是季報EPS，分族群分析和多觀察分析：看單季EPS年增、毛利率往上幾個百分點，還有三率三升，和公布隔日的漲跌。",
             "cap": "季報 EPS：單季 EPS 年增、毛利率▲、三率三升、公布隔日漲跌", "eval": "wkState.open = true; wkState.page = 'eps'; renderSwing(); document.getElementById('swingInner').scrollTop = 0",
             "pick": "document.querySelector('#swingBody .wk-h1')", "settle": 5000},
            {"say": "第三個是收盤觀察股週分析，名單來源是老師的：看名單異動、族群總覽，功課重點是一檔一張卡，還有高檔、月線下、危險個股和四週表現。",
             "cap": "收盤觀察股 週分析：名單異動、族群總覽、功課重點、高檔、危險個股", "eval": "wkState.open = true; wkState.page = 'week'; renderSwing(); document.getElementById('swingInner').scrollTop = 0",
             "pick": "document.querySelector('#swingBody .wk-h1')", "settle": 5000},
            {"say": "按左上角的箭頭，就回到波段精選日報。",
             "cap": "← 回到波段精選日報", "pick": "document.querySelector('#swingBody [data-wk-back]')"},
        ],
    },
]
_i = next(i for i, v in enumerate(BASIC_VIDEOS) if v["key"] == "basic-remind")
BASIC_VIDEOS[_i + 1:_i + 1] = _NEW_BASIC
_j = next(i for i, v in enumerate(VIDEOS) if v["key"] == "tb-swing")
VIDEOS[_j + 1:_j + 1] = _NEW_TB
VIDEOS = BASIC_VIDEOS + VIDEOS


# 2026-12-25 使用者：選股頁、K 線圖、走勢圖…新做的功能都要有影片（內容在各自的檔案，順序就是影片清單的順序）
from videos_chart import VIDEOS_CHART  # noqa: E402
from videos_chartb import VIDEOS_CHARTB  # noqa: E402
from videos_cols import VIDEOS_COLS  # noqa: E402
from videos_more import VIDEOS_MORE  # noqa: E402
from videos_pick import VIDEOS_PICK  # noqa: E402
from videos_pickb import VIDEOS_PICKB  # noqa: E402
from videos_trend import VIDEOS_TREND  # noqa: E402

VIDEOS += VIDEOS_PICK[:2] + VIDEOS_PICKB + VIDEOS_PICK[2:] + VIDEOS_CHART + VIDEOS_CHARTB + VIDEOS_TREND + VIDEOS_MORE
_c = next(i for i, v in enumerate(VIDEOS) if v["key"] == "basic-home")
VIDEOS[_c + 1:_c + 1] = VIDEOS_COLS   # 首頁每一欄：排在「首頁怎麼看」後面
