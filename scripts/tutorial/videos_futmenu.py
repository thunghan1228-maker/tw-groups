"""股名按右鍵：看它的股票期貨（sf* 那一組函式，選單是 #xqCtxMenu）。

規則照 build/client_body.html：sfRelOf（列哪幾個）、sfNearMon（近月是幾月）、SF_LOT（一口幾股）；那邊改了這裡要一起改。
用看盤版面示範（一格，台積電）；格子裡的小工具沿用 videos_trend.py。
"""
from __future__ import annotations

from videos_trend import CLOSE_ALL, TREND, _all, _at, _init, _one, _steps

_CFG = ("{ layout: '1x1', active: 0, leftW: 430, panes: [{ code: '2330', name: '台積電', tf: 'daily' }] }")
_MENU = "[document.getElementById('xqCtxMenu')].filter((m) => m && !m.hidden)"
_NAME = "document.querySelector('#xqbGrid [data-xqb-label=\"0\"]')"


def _row(txt: str) -> str:
    """選單裡文字有 txt 的那一列"""
    return f"[...document.querySelectorAll('#xqCtxMenu [data-i]')].find((b) => b.textContent.includes('{txt}'))"


def _side(txt: str) -> str:
    """那一列右邊的「＋ 自選股」"""
    return f"{_row(txt)}.closest('.sf-r').querySelector('[data-is]')"


_RC = [["move", _NAME, 16], ["wait", 250], ["rclick"], ["wait", 900]]
_ESC = ("[document, " + _all("#xqCtxMenu")[4:].split(".querySelectorAll")[0] + "].forEach((d) => { const m = d && d.getElementById('xqCtxMenu'); if (m) m.hidden = true; })")   # 整頁的、格子裡那張圖的選單都收起來

# 手機：另外開一框 390×664 的網頁（寬度夠窄，網頁自己就是手機的排法），一開始就放在畫面外面載好，輪到它再移進來
_PH = ("(() => { const f = document.createElement('iframe'); f.id = 'sfPh'; f.src = '/'; f.style.cssText = 'position:fixed;left:-3000px;top:18px;box-sizing:content-box;width:390px;height:664px;border:12px solid #111827;border-radius:30px;background:#fff;z-index:2147482000;box-shadow:0 0 0 2000px rgba(17,24,39,.72);'; document.body.appendChild(f); "
       "const t = setInterval(() => { try { const w = f.contentWindow; if (w.document.readyState !== 'complete' || !w.eval('typeof lastData !== \"undefined\" && !!lastData && !!lastData.groups && !lastData.mock')) return; clearInterval(t); "
       "const c = w.document.createElement('style'); c.textContent = '.toast,#toastBox,#obsAlertBox,#launchAlertBox,#tutModal,.launch-alert,#tdAlertBox,.pk-alert{display:none!important;}'; w.document.head.appendChild(c); "
       "w.eval(\"window.remindUnseen = () => false; try { closeRemindPanel(); } catch (_) {} mOpenStock('2330', '台積電', 'daily'); 0\"); } catch (_) {} }, 500); })()")
_PH_SHOW = "(() => { document.getElementById('sfPh').style.left = '513px'; })()"
_PH_AT = "(() => { const f = document.getElementById('sfPh'), r = f.getBoundingClientRect(), b = f.contentDocument.getElementById('msFut').getBoundingClientRect(); return [r.left + 12 + b.left + b.width / 2, r.top + 12 + b.top + b.height / 2]; })()"

VIDEOS_FUTMENU = [
    {
        "key": "fut-menu", "title": "股名按右鍵：看它的股票期貨", "section": TREND, "tab": None, "vp": [1440, 810], "init": _init(_CFG),
        "scenes": [
            {"say": "想看一檔股票的股票期貨，不用另外查。把滑鼠移到股票名稱上面，按右鍵，就會列出來。",
             "cap": "股票名稱上面，按滑鼠右鍵", "eval": CLOSE_ALL + "; openXqBoard(); " + _PH, "settle": 12000, "pick": "[" + _NAME + "]"},
            {"say": "例如這一格是台積電，在名字上按右鍵。跳出來的選單，有台積電期，還有小型台積電期。",
             "cap": "台積電：股票期貨、小型股票期貨", "eval": _ESC, "settle": 500, "mouse": _RC + [["shot"]]},
            {"say": "列的都是近月，就是最近要結算的那個月。旁邊是現在的價格和漲跌幅，下面寫一口是幾股。",
             "cap": "近月：現在的價格、漲跌幅、一口幾股", "settle": 600, "pick": _MENU},
            {"say": "點一下小型台積電期，這一格就換成它的K線圖。",
             "cap": "點一下，這一格就換成它的圖", "settle": 500, "mouse": [["wait", 900], ["move", _row("小型台積電期"), 16], ["wait", 200], ["down"], ["up"], ["wait", 3200], ["shot"]]},
            {"say": "想看回股票，在期貨的名字上一樣按右鍵，第一個就是台積電現股。",
             "cap": "在期貨上按右鍵：可以回到現股", "settle": 600, "mouse": _RC + [["shot"]]},
            {"say": "右邊的加自選股，按下去，選要放在哪一組，就加好了。已經在自選股裡的會有星星，再按一下就拿掉。",
             "cap": "「＋ 自選股」：選一組就加進去", "settle": 500, "mouse": [["wait", 700], ["move", _side("現股"), 16], ["wait", 200], ["down"], ["up"], ["wait", 1100], ["shot"], ["wait", 2600], ["js", "(() => { const w = document.getElementById('wlPick'); if (w) w.remove(); })()"]]},
            {"say": "K線圖上面也可以按右鍵。左邊的清單、首頁的名單、選股頁，還有多檔走勢的每一格，都一樣。",
             "cap": "K 線圖上、清單、首頁、選股頁、多檔走勢都有", "eval": _steps(_ESC, "xqbSetPane(0, '2603', '長榮')"), "settle": 7000,
             "mouse": [["move", _at("#chartModalInner", 0.4, 0.4), 16], ["wait", 250], ["rclick"], ["wait", 1100], ["shot"]]},
            {"say": "手機和iPad沒有右鍵。打開一檔股票，點報價右邊的期貨，出來的是一樣的選單。iPad的選股頁，在股名旁邊。",
             "cap": "手機、iPad：點報價右邊的「期貨 ▾」", "eval": _steps(_ESC, _PH_SHOW), "settle": 1500,
             "mouse": [["wait", 1500], ["move", _PH_AT, 16], ["wait", 300], ["down"], ["up"], ["wait", 1500], ["shot"]]},
            {"say": "沒有發行股票期貨的，會寫沒有發行。這只是讓你找期貨比較快，不是買賣指令。",
             "cap": "沒有的會寫「沒有發行股票期貨」", "eval": _steps("document.getElementById('sfPh').remove()", 300), "settle": 500, "pick": "[document.querySelector('#xqbGrid')]"},
        ],
    },
]
