"""選股頁（/pick）2026-12 新功能的影片：多方統計、ETF 專區、籌碼12訊號、技術四個分頁、日週月共振、上榜次數和盤中跳窗。

規則照 build/client_body.html：stsBuild（多方統計）、etf*（ETF 專區）、sptSigRows＋HB_K（籌碼12訊號、千張大戶）、SPT_V／SPT_IND／SPT_MA／SPT_K（四個分頁）、
sptRz（共振）、dual_on（雙助漲）、twk*／slv*（上榜次數、預估名單）、SPX／FPP／EST（盤中跳窗）；那邊改了這裡要一起改。
小工具沿用 videos_pickb.py 的 window.__sp，這裡再加 window.__pn：
  tab(分頁)  換分頁        tf('d'|'w'|'m'|'x')  日、週、月、共振        row(名稱)  條件區那一排（名稱要一模一樣）
  sel(選單, 值)  換下拉    vol(張數)  填量門檻                          top(元素)  把那一塊捲到條件區最上面
  est()、pop()  用真的資料把預估名單、盤中跳窗叫出來（錄影不一定剛好碰到跳的時間；record.js 平常會把小視窗藏起來，這裡放出來）
"""
from __future__ import annotations

import json

from videos_pickb import CONDS, FIG_W, LIST, FIGS, BLUE, GREY, INK, RED, _text, do, grp, init, one, video

# ---------------------------------------------------------------- 示意圖：雙助漲（月線、季線兩張，指數均線和簡單均線的差距越來越大）


def fig_dual() -> list[tuple]:
    out: list[tuple] = [_text(24, 40, "示意圖：雙助漲＝兩個差距都比昨天大", 22)]
    for top, name, base in ((62, "月線（20 日）", 30), (306, "季線（50 日）", 22)):
        n, x0, dx = 8, 40, 66
        slow = [top + 176 - i * 3.2 for i in range(n)]
        fast = [slow[i] - (base * 0.25 + (i / (n - 1)) ** 2.1 * base * 2.6) for i in range(n)]
        out += [("rect", 14, top, 672, 230, "#f9fafb", 12, "#d1d5db"), _text(34, top + 34, name, 21)]
        for ys, color in ((slow, BLUE), (fast, RED)):
            out += [("line", x0 + i * dx, ys[i], x0 + (i + 1) * dx, ys[i + 1], color, 4, "") for i in range(n - 1)]
        for i, word, color in ((n - 2, "昨天", GREY), (n - 1, "今天", INK)):
            out += [("line", x0 + i * dx, fast[i] + 3, x0 + i * dx, slow[i] - 3, color, 3, "4 3"), _text(x0 + i * dx, slow[i] + 28, word, 17, color, "middle")]
        out += [_text(x0 + (n - 1) * dx + 16, fast[-1] + 8, "指數均線", 20, RED), _text(x0 + (n - 1) * dx + 16, slow[-1] + 8, "簡單均線", 20, BLUE)]
    return out


# svg() 只認得 videos_pickb 的 FIGS：把這一張也放進去，init(figs=("dual",)) 就拿得到
FIGS["dual"] = fig_dual()

# ---------------------------------------------------------------- 再加的小工具
_MORE = r"""(() => {
  if (window.top !== window) return;
  const all = (s, r) => [...(r || document).querySelectorAll(s)];
  const safe = (f) => (...a) => { try { return f(...a); } catch (e) { console.error('__pn', e); return null; } };
  const put = (el, v) => { if (!el) return; el.value = String(v); ['input', 'change'].forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true }))); };
  const show = () => { if (document.getElementById('tutPop')) return; const s = document.createElement('style'); s.id = 'tutPop'; s.textContent = 'body #spkXpop.pk-alert,body #spkEpop.pk-alert{display:block!important;}'; document.head.appendChild(s); };
  // 錄影是「畫面有變才送一張」，電腦很忙的時候最後一張會漏掉：紅框、小視窗就整段停在移到一半的地方。左下角放一個看不出來的小點一直換顏色，漏掉的那一張馬上補送
  document.addEventListener('DOMContentLoaded', () => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;z-index:2147483000;pointer-events:none;background:#f3f4f6'; document.documentElement.appendChild(d); let k = 0; setInterval(() => { k ^= 1; d.style.background = k ? '#f3f4f7' : '#f3f4f6'; }, 250); });
  const at = (id, x, y) => setTimeout(() => { const e = document.getElementById(id); if (e) Object.assign(e.style, { left: x + 'px', top: y + 'px', transform: 'none' }); }, 250);   // 視窗自己會先放到上次的位置，等它放好再移
  window.__pn = {
    // 框條件區裡的東西：先捲到分頁列下面，只框看得到的那一塊（條件區自己會捲，直接框會框到下面的名單去）
    box: safe((els, pad) => {
      const a = (els || []).filter((e) => e && e.getClientRects().length), C = document.getElementById('spkConds'); if (!a.length || !C) return null;
      const stk = C.querySelector('.spt-stk'), y0 = () => (stk ? stk.getBoundingClientRect().bottom : C.getBoundingClientRect().top);
      C.scrollTop += a[0].getBoundingClientRect().top - y0() - (pad || 10);
      const c = C.getBoundingClientRect(), t = y0() + 9, b = c.bottom - 9, rs = a.map((e) => e.getBoundingClientRect()).filter((x) => x.bottom > t && x.top < b); if (!rs.length) return null;
      const L = Math.max(c.left + 9, Math.min(...rs.map((x) => x.left))), R = Math.min(c.right - 9, Math.max(...rs.map((x) => x.right))), T = Math.max(t, Math.min(...rs.map((x) => x.top))), B = Math.min(b, Math.max(...rs.map((x) => x.bottom)));
      let p = document.getElementById('pnBox'); if (!p) { p = document.createElement('div'); p.id = 'pnBox'; document.body.appendChild(p); }
      Object.assign(p.style, { position: 'fixed', pointerEvents: 'none', left: L + 'px', top: T + 'px', width: R - L + 'px', height: B - T + 'px' });
      return p;
    }),
    ch: safe((h) => { try { if (h) localStorage.setItem('spkCH', String(h)); else localStorage.removeItem('spkCH'); } catch (_) {} spkHSplitApply(); }),
    day: safe(() => { const c = SPK.code; SPK.tfGo = 'daily'; const f = document.getElementById('spkFrame'); if (f && f._spkCode === c) f._spkCode = ''; spkPick(c); }),
    tab: safe((k) => { const b = document.querySelector('#sptTabs [data-spk-tab="' + k + '"]'); if (b && !b.classList.contains('on')) b.click(); const c = document.getElementById('spkConds'); if (c) c.scrollTop = 0; }),
    tf: safe((k) => { const b = document.querySelector('#sptTech [data-spk-tfall="' + k + '"]'); if (b && !b.classList.contains('on')) b.click(); }),
    row: safe((...ns) => { const a = all('#spkConds .spk-grp').filter((g) => ns.includes(g.querySelector('.spk-gl').textContent.trim())); return a.length ? a : null; }),
    sel: safe((q, v) => put(document.querySelector('#spkPage ' + q), v)),
    vol: safe((v) => put(document.getElementById('spkVol'), v)),
    volBox: safe(() => { const v = document.getElementById('spkVol'), b = v && v.parentElement.querySelector('[data-spk-volby="a"]'); return v ? [v, b].filter(Boolean) : null; }),
    hb: safe((k, v) => put(document.querySelector('#spkConds [data-spk-hb="' + k + '"]'), v)),
    hbOne: safe((...ks) => { const n = ks.map((k) => document.querySelector('#spkConds .spk-c [data-spk-hb="' + k + '"]')).filter(Boolean).map((e) => e.closest('.spk-c').dataset.spkC); window.__sp.one(...n); }),
    clear: safe(() => { SPK.sel[SPK.side] = []; SPK.x.op[SPK.side] = {}; spkRender(); }),
    chips: safe((f) => { const a = all('#sptBody .spk-c').filter(f); return a.length ? a : null; }),
    est: safe((side) => {   // 標題的時間：存檔的價格已經過了那個時間才寫，沒到就不寫（不要標題寫 12:00、價格卻是 11:33 的）
      show(); const D = SLV.data; if (!D || D.none) return;
      const L = (sg) => D.rows.filter((r) => slvHit(r) && slvWho(r, sg, 0));
      EST.show = { d: twTodayStr(), s: EST_AT.filter((x) => x <= String(D.asOf || '').slice(0, 5)).pop() || '', at: D.asOf, prev: '', now: { b: L(1), s: L(-1) }, add: { b: [], s: [] }, gone: { b: [], s: [] }, nm: {} }; EST.side = side || 'b'; estDraw(); at('spkEpop', 120, 170);
    }),
    pop: safe(() => {   // 今天的竭盡裡，找 5 分鐘內最多筆的那一段（跟視窗平常一樣只留 5 分鐘）
      show(); const K = TKR.now; if (!K) return;
      spxFeed = estKick = fppTick = () => {}; FPP.data = null; fppDraw();   // 示範的時候先不接新的：不然背景一更新，視窗會自己收掉、混進別的時間的，或 12:00 那個自己跳出來蓋住（後面沒有別段了，不用接回去）
      EST.show = null; estDraw();
      const L = [...K.rows].map(([code, k]) => ({ code, at: spxSec(k.xt), xs: k.xs, xt: k.xt, xp: k.xp, xn: k.xn, xl: k.xl, xa: k.xa })).filter((x) => x.xs && x.at !== null && x.xa >= spxMin());
      const in5 = (n) => L.filter((x) => x.at <= n && n - x.at <= SPX_KEEP), best = L.map((x) => x.at).sort((a, b) => in5(b).length - in5(a).length || b - a)[0]; if (best === undefined) return;
      SPX.rows = in5(best).slice(0, 7); SPX.now = best; spxDraw(); at('spkXpop', 120, 170);
    }),
    popOff: safe(() => { EST.show = null; estDraw(); SPX.rows = []; spxDraw(); }),
  };
})();"""


SUB_REF = "(() => { try { localStorage.setItem('chartSubpPickRef', '%s'); } catch (_) {} })();"   # 樓梯版（電腦內定）左邊圖下面放哪幾格


def start(bull: str, bear: str = "主投賣出股", sub: str = "tower,kcT,stM", figs: tuple = ()) -> str:
    return init(bull, bear, sub, figs) + "\n" + SUB_REF % sub + "\n" + _MORE


def row(*names: str) -> str:
    return "__pn.box(__pn.row(" + ", ".join(json.dumps(n, ensure_ascii=False) for n in names) + ")) || " + CONDS


def tabs(*keys: str) -> str:
    return "[" + ", ".join(f"document.querySelector('#sptTabs [data-spk-tab=\"{k}\"]')" for k in keys) + "]"


def chip(*names: str) -> str:
    return "__pn.box([" + ", ".join("__sp.chip(" + json.dumps(n, ensure_ascii=False) + ")" for n in names) + "], 40) || " + CONDS


ETF_BTN = "document.querySelector('#spkAct [data-etf-on]')"
TF_BAR = "document.querySelector('#sptTech .spt-tf')"
STS_HEAD = "document.querySelector('#sptBody .sts-b')"
AWAY = "[1010, 660]"   # 滑鼠移到名單的空白處，前一段叫出來的說明才會收起來
STS_CELL = "document.querySelectorAll('#spkList td[data-sts-n]')[2]"

VIDEOS_PICKNEW = [
    video("pick-stats", "選股頁：多方統計、空方統計", start("量價・多方爆量"), [
        {"say": "在首頁那排按鈕按選股，打開選股頁。右邊分頁列的第一個，就是多方統計。",
         "cap": "🎯 選股 → 分頁列第一個「多方統計」", "eval": do("__sp.side('b'); __pn.clear()"), "pick": tabs("sts"), "settle": 6000},
        {"say": "它把全市場的股票，照當天成立幾個多方條件，由多排到少，最多列三百檔。",
         "cap": "照「成立幾個多方條件」由多到少", "eval": do("__pn.tab('sts')"), "pick": LIST, "settle": 15000},
        {"say": "怎麼數呢？其他分頁裡的多方條件，每一顆按鈕算一個。量價、指標、均線、K線、萬紫千紅這五頁，日線、週線、月線各算一次；籌碼、營收這些，只算一次。",
         "cap": "一顆算一個；技術五頁的日、週、月各算一次", "eval": do(), "pick": STS_HEAD + ".children[1]", "settle": 900},
        {"say": "滑鼠停在符合的數字上，會列出是哪幾個條件，日線、週線、月線分開寫。",
         "cap": "滑鼠停在數字上：列出是哪幾個條件", "eval": do(), "hover": STS_CELL, "pick": "document.getElementById('stsTip')", "settle": 900},
        {"say": "籌碼要晚上公布以後才算進去，還沒公布的先不算。所以剛收盤和晚上看，數字會不一樣。盤中看到的，是前一個交易日的條件。",
         "cap": "籌碼晚上公布以後才算進去", "eval": do("stsTipHide()"), "hover": AWAY, "pick": STS_HEAD, "settle": 900},
        {"say": "沒有特別設定，就只列當天成交量五百張以上的。要改，在量門檻打數字；打零，就是不限。",
         "cap": "量門檻：沒填＝500 張，打 0＝不限", "eval": do(), "pick": "__pn.volBox()", "settle": 900},
        {"say": "想再縮小範圍，按別的分頁，點裡面的條件。名單只留兩邊都符合的，還是照符合幾個，由多排到少。",
         "cap": "再點別頁的條件＝只留兩邊都符合的", "eval": do("__pn.tab('main'); " + one("外資買超"), ("外資買超",)), "pick": "document.querySelector('#spkSel')", "settle": 5000},
        {"say": "多方統計那一頁有淡藍底和打勾，就是還開著。不要統計了，按名單上面的關掉統計，點過的條件都會留著。",
         "cap": "✓＝統計還開著；不要了按「✕ 關掉統計」", "eval": do(), "pick": "document.querySelector('#spkSel [data-sts-off]')", "settle": 900},
        {"say": "左上角按空方，第一個分頁就換成空方統計，數的是成立幾個空方條件。",
         "cap": "左上角按「空方」→ 空方統計", "eval": do("__pn.clear(); __pn.tab('sts'); __sp.side('s'); __pn.clear()"), "pick": "document.querySelector('#spkSide')", "settle": 6000},
        {"say": "熱門股、當沖率百大、注意股，在量價分頁，熱門・注意那一排。這三個不分多空，也不算進統計。後面兩個，交易所晚上才公布；寫一橫，就是還沒有資料。",
         "cap": "分頁「量價」→「熱門・注意」那一排", "eval": do("(() => { const b = document.querySelector('[data-sts-off]'); if (b) b.click(); })(); __sp.side('b'); __pn.tab('pv')"), "pick": row("熱門・注意"), "settle": 5000},
        {"say": "熱門股，是成交值全市場前一百名，而且成交量是前二十天平均的一點五倍以上，也就是今天錢最多、又突然放量的。點一下，下面就列出來。",
         "cap": "熱門股：成交值前 100，量是平均 1.5 倍以上", "eval": do(one("量價・熱門股"), ("量價・熱門股",)), "pick": LIST, "settle": 2500},
        {"say": "回到多方統計，點一列，左邊就換成那一檔的圖。數字多，只代表同時成立的條件多，不是買賣指令。",
         "cap": "點一列換圖；數字多不是買賣指令", "eval": do("__pn.clear(); __pn.tab('sts')"), "clickPick": "document.querySelectorAll('#spkList tr.spk-r')[1]", "pick": "document.querySelectorAll('#spkList tr.spk-r')[1]", "settle": 8000},
    ]),
    video("pick-etf", "選股頁：ETF 專區", start("量價・多方爆量"), [
        {"say": "想只看 ETF，打開選股頁，右邊一鍵清空那一排的最後一顆，就是 ETF 專區。",
         "cap": "🎯 選股 → 右邊的「ETF 專區」", "eval": do("__sp.side('b')"), "pick": ETF_BTN, "settle": 6000},
        {"say": "按下去變成黃色，下面的名單就換成掛牌中的 ETF，上市、上櫃都有。還沒點條件的時候，每一檔都列，照成交值由大到小。",
         "cap": "按下去變黃色：名單換成 ETF，照成交值排", "clickPick": ETF_BTN, "pick": LIST, "settle": 9000},
        {"say": "名單看得到是哪一型、漲跌、成交量，還有外資、投信、自營商當天買賣幾張。",
         "cap": "名單：類型、漲跌、成交量、三大法人", "eval": do("(() => { const L = document.getElementById('spkList'); if (L) L.scrollLeft = 999; })()"), "pick": "[...document.querySelectorAll('#spkList thead th')].filter((t) => !/^(代號|名稱)?$/.test(t.textContent.trim())).reverse()", "settle": 900},
        {"say": "分頁只剩六個：多方統計、量價、指標、均線、K線、萬紫千紅。主力、融資、營收這些條件，ETF 沒有，就不會出現。",
         "cap": "ETF 能用的分頁：剩下這六個", "eval": do("document.getElementById('spkList').scrollLeft = 0; __pn.tab('ma')"), "pick": "document.querySelector('#sptTabs')", "settle": 2500},
        {"say": "點條件，就只在 ETF 裡面篩。例如均線分頁點站上月線，名單就只留收盤在月線上面的 ETF。算法跟股票一樣，也可以換成週線、月線。",
         "cap": "例：均線分頁點「站上月線」", "eval": do("__sp.set(['均線・站上月線'])", ("均線・站上月線",)), "pick": row("在上面"), "settle": 2500},
        {"say": "上面這一排是 ETF 類型，照代號最後一個字分。沒有字是股票型，A 是主動式，B 是債券，L 是槓桿，R 是反向。可以一次選好幾種。",
         "cap": "ETF 類型：看代號最後一個字，可以選好幾種", "eval": do("(() => { const b = document.querySelector('#spkIcBar [data-etf-kd=\"股票型\"]'); if (b) b.click(); })()"), "pick": "document.querySelector('#spkIcBar')", "settle": 2500},
        {"say": "量門檻，在 ETF 專區一開始是不限。有的 ETF 一天只成交幾張，想避開，就打個數字，例如五百。",
         "cap": "量門檻：ETF 專區內定不限，可以自己打 500", "eval": do("__pn.vol(500)"), "pick": "__pn.volBox()", "settle": 3000},
        {"say": "再按一次 ETF 專區，就回到股票。兩邊點的條件、量門檻各記各的，切來切去都還在。",
         "cap": "再按一次＝回到股票；兩邊各記各的", "eval": do(), "clickPick": ETF_BTN, "pick": ETF_BTN, "settle": 4000},
        {"say": "資料收盤後算一次，盤中看到的是前一個交易日的。槓桿型、反向型每天重新計算倍數，放久了跟指數會差很多。名單只是符合條件，不是買賣指令。",
         "cap": "槓桿、反向型放久了，跟指數差很多", "eval": do(), "clickPick": ETF_BTN, "pick": LIST, "settle": 5000},
    ]),
    video("pick-chip12", "選股頁：籌碼12訊號、集中度、千張大戶", start("籌碼・12訊號12取3以上", "籌碼・12訊號12取3以上"), [
        {"say": "打開選股頁，右邊的分頁按主力籌碼，最上面三排，就是籌碼12訊號、主力集中度、連三買。",
         "cap": "🎯 選股 →「主力籌碼」最上面三排", "eval": do("__sp.side('b'); __pn.tab('main'); __pn.ch(390)"), "pick": row("籌碼12訊號", "主力集中度", "連三買"), "settle": 6000},
        {"say": "十二個訊號，是主力、外資、融資、權證四種身份，各看三個：連續買三天、連續買五天、當天買超金額全市場前一百名。四乘三，一共十二個。",
         "cap": "4 種身份 × 3 個訊號＝12 個", "eval": do(one("籌碼・12訊號12取3以上"), ("籌碼・12訊號12取1以上", "籌碼・12訊號12取3以上", "籌碼・12訊號12取5以上", "籌碼・12訊號4種身份到齊")), "pick": row("籌碼12訊號"), "settle": 1500},
        {"say": "十二取三，是中三個以上。四種身份到齊，是每一種都至少中一個。融資看的是餘額增加，代表借錢買的人變多，不一定是好事。",
         "cap": "12取3＝中 3 個以上", "eval": do(one("籌碼・12訊號4種身份到齊", "籌碼・12訊號12取5以上"), ("籌碼・12訊號12取3以上", "籌碼・12訊號4種身份到齊")), "pick": row("籌碼12訊號"), "settle": 2500},
        {"say": "主力集中度，是主力買超除以同一段時間的成交量，看十日、二十日、五十日三期。小蝌蚪，是三期都是買超，而且越近買得越兇。",
         "cap": "集中度＝主力買超 ÷ 成交量", "eval": do(one("大主力・小蝌蚪"), ("大主力・小蝌蚪",)), "pick": row("主力集中度"), "settle": 2500},
        {"say": "旁邊這顆也叫集中三增，三期都比前一個交易日高。任一，是有一期超過百分之十；全部，是三期都超過；短期，只看最近十日。",
         "cap": "三期都比前一天高；超過 10% 的三種", "eval": do(one("大主力・集中三增"), ("大主力・集中三增", "大主力・集中任一10%以上", "大主力・集中全部10%以上", "大主力・集中短期10%以上")), "pick": row("主力集中度"), "settle": 2500},
        {"say": "連三買這一排，看主力、外資、融資、權證、投信，誰連續買了三天。",
         "cap": "連三買：五種身份各看連續 3 天", "eval": do(one("大主力・主連3"), ("大主力・主連3", "內部・外資連三買", "內部・融資連三買", "內部・權證連三買", "外部・投信連三買")), "pick": row("連三買"), "settle": 2500},
        {"say": "想看得更細，按分頁大主力。連買幾天，可以選三天、五天、十天；還有買超占股本、買超金額的前一百名。",
         "cap": "分頁「大主力」：主連3、主連5、主連10…", "eval": do("__pn.tab('big')", ("大主力・主連3", "大主力・主連5", "大主力・主連10")), "pick": row("連買", "主本比前百大", "主額前百大"), "settle": 3000},
        {"say": "大主力拉到最下面，是千張大戶。資料一週公布一次，先選大戶張數，再選跟幾週前比，下面幾排會一起換。",
         "cap": "千張大戶：先選張數和統計週期", "eval": do(), "pick": row("千張大戶", "大戶持股", "大戶戶數", "大戶連增週數"), "settle": 4000},
        {"say": "大戶持股，看持股比例增加幾個百分點；大戶戶數，看大戶多了幾戶；連增週數，是連續幾週都在增加。數字可以自己換。",
         "cap": "持股比例、戶數、連增週數", "eval": do("__pn.hb('w', 4); __pn.hbOne('ra', 'pa', 'na')"), "pick": row("大戶持股", "大戶戶數", "大戶連增週數"), "settle": 3000},
        {"say": "切到空方，就全部反過來看賣超。名單只是符合條件，不是買賣指令。",
         "cap": "空方＝反過來看賣超；不是買賣指令", "eval": do("__pn.tab('main'); __sp.side('s')"), "pick": row("籌碼12訊號", "主力集中度", "連三賣"), "settle": 4000},
    ]),
    video("pick-tech", "選股頁：量價、指標、均線、K線", start("量價・多方爆量"), [
        {"say": "選股頁右邊的分頁，量價、指標、均線、K線，只看價格和成交量，收盤後算一次。",
         "cap": "🎯 選股 → 量價、指標、均線、K線", "eval": do("__sp.side('b'); __pn.tab('pv')"), "pick": tabs("pv", "ind", "ma", "k"), "settle": 6000},
        {"say": "先看量價。多方爆量，是收紅K、短中期均線由上往下排好，而且量夠大。旁邊寫量比大於的，是看成交量有沒有超過前二十天平均的幾倍。",
         "cap": "多方爆量＝收紅K、均線排好、量夠大", "eval": do(one("量價・多方爆量"), ("量價・多方爆量",)), "pick": row("量"), "settle": 2500},
        {"say": "按鈕裡面有小下拉的，數字可以自己換。例如連續四天燈，從兩根改成三根以上，點著的條件會跟著換，不用重點。",
         "cap": "按鈕裡的小下拉：換數字，不用重點", "eval": do("__sp.set(['量價・連續4天燈2根以上']); __pn.sel('[data-spk-adj=\"lr\"]', 3)", ("量價・連續4天燈3根以上",)), "pick": chip("量價・連續4天燈3根以上"), "settle": 2500},
        {"say": "指標分頁，有大龍門、三布林開花、九尾狐，還有KD、MACD這些。例如九尾狐，是二十、五十、一百天三種趨勢都偏多，而且力道都在變強。",
         "cap": "指標：大龍門、九尾狐、KD、MACD…", "eval": do("__pn.tab('ind'); __sp.set(['指標・目前九尾狐'])", ("指標・目前九尾狐",)), "pick": row("九尾狐", "KD", "MACD"), "settle": 3500},
        {"say": "均線分頁，要比哪兩條自己選。例如 EMA 十大於五十，把後面的五十改成二十，數字跟著換。",
         "cap": "均線：EMA 要比哪兩條，用下拉自己選", "eval": do("__pn.tab('ma'); __sp.set(['均線・EMA10高於EMA50']); __pn.sel('[data-spk-fm=\"xo\"][data-i=\"1\"]', 20)", ("均線・EMA10高於EMA20",)), "pick": chip("均線・EMA10高於EMA20"), "settle": 3500},
        {"say": "K線分頁。平均K線翻紅，是今天剛變紅，前面綠幾根可以自己選：三根以內，是只跌一小段就轉回來；八根以上，是跌了一段才轉。",
         "cap": "K線：平均K翻紅，前面綠幾根自己選", "eval": do("__pn.tab('k'); __sp.set(['K線・平均K翻紅・3根綠以內'])", ("K線・平均K翻紅・3根綠以內", "K線・平均K翻紅・8根綠以上")), "pick": row("平均K線"), "settle": 3500},
        {"say": "這幾頁沒有特別設定，就只算當天成交量五百張以上的。要改，在下面的量門檻打數字，打零是不限；也可以換成二十日均量。",
         "cap": "量門檻：內定當日量 500 張，打 0＝不限", "eval": do(), "pick": "__pn.volBox()", "settle": 900},
        {"say": "同一排裡的綠字，是反方向的條件，例如平均K線呈綠、翻綠，用來看誰在轉弱。",
         "cap": "同一排的綠字＝反方向的條件", "eval": do("", ("K線・平均K線呈綠K", "K線・平均K線翻綠K")), "pick": row("平均K線"), "settle": 900},
        {"say": "想把這種股票剔除，按分頁空方訊號，點一下就直接是排除。例如點在季線下，收盤在季線下面的，名單就不列。",
         "cap": "分頁「空方訊號」：點了直接是排除", "eval": do("__pn.tab('opp')"), "clickPick": "__sp.chip('均線・在季線下')", "pick": "document.querySelector('#spkSel')", "settle": 3000},
        {"say": "每一顆怎麼算，看最下面的主條件那一行，滑鼠停在哪一顆，就寫哪一顆。名單只是符合條件，不是買賣指令。",
         "cap": "怎麼算：看「主條件」那一行", "eval": do("__pn.tab('k')"), "hover": "__sp.chip('K線・長紅5%以上')", "pick": "document.querySelector('#sptWhy')", "settle": 3000},
    ]),
    video("pick-reso", "選股頁：日週月共振、雙助漲", start("量價・多方爆量", sub="fox3,td,stM", figs=("dual",)), [
        {"say": "打開選股頁，按量價、指標、均線、K線其中一個分頁，右上角有四顆：日、週、月、共振。",
         "cap": "分頁列下面右邊：日｜週｜月｜共振", "eval": do("__sp.side('b'); __pn.tab('pv')"), "pick": TF_BAR, "settle": 6000},
        {"say": "日、週、月，是換成用哪一種K線算。共振，是同一個條件，日線、週線、月線同一天都成立，檔數會少很多。",
         "cap": "共振＝日線、週線、月線同一天都成立", "eval": do("__pn.tf('x'); __sp.set(['日週月・量價・多方爆量'])", ("日週月・量價・多方爆量",)), "pick": row("量"), "settle": 9000},
        {"say": "有的寫一橫，是月線的根數還不夠算。可以改成日線點一顆、週線再點一顆。",
         "cap": "寫「—」＝月線的根數還不夠算", "eval": do(), "pick": row("價"), "settle": 900},
        {"say": "雙助漲，在均線分頁。先認識兩種均線：指數均線，越近的收盤算得越重，所以轉得比較快；簡單均線，每一天都一樣重。",
         "cap": "均線分頁 → 均線助漲 →「雙助漲」", "eval": do("__pn.tab('ma'); __pn.tf('d'); " + one("均線・雙助漲"), ("均線・雙助漲",)), "pick": row("均線助漲"), "settle": 4000},
        {"say": "雙助漲，就是月線、季線這兩組，指數均線減掉簡單均線的差距，今天都比昨天大，兩個一起往上張開；而且四樓梯也偏多方。",
         "cap": "兩個差距都比昨天大，一起往上張開", "eval": do(fig="dual"), "pick": "document.getElementById('tutFig')", "settle": 900},
        {"say": "旁邊的雙助漲而且為正，再嚴一點：兩組的指數均線，都要已經在簡單均線上面。剛剛雙助漲，是今天才開始的第一天。",
         "cap": "為正＝指數均線已經在簡單均線上面", "eval": do("__pn.day(); " + one("均線・雙助漲而且為正"), ("均線・雙助漲而且為正", "均線・剛剛雙助漲")), "pick": row("均線助漲"), "settle": 2500},
        {"say": "在圖上看，切到日線，副圖選九尾狐，最下面的紅色箭頭，就是雙助漲。",
         "cap": "副圖「九尾狐」最下面的紅色 ↑", "eval": do("__pn.day()"), "pick": "__sp.sub('fox3') || document.querySelector('#spkPage .spk-fw')", "settle": 5000},
        {"say": "最上面那一排快選，第八顆是雙助漲共振，切到哪一頁都點得到。它找的是日線、週線、月線，都是雙助漲的；月線的根數還不夠，先只看二十根那一組。寫一橫，就是資料還沒有。",
         "cap": "快選第 8 顆「雙助漲共振（日週月）」", "eval": do("__pn.tab('ma')"), "pick": "document.querySelector('#spkQr [data-spk-c=\"日週月・均線・雙助漲\"]')", "settle": 1500},
        {"say": "想跟共振一起看，先點日線的雙助漲，再按共振，點站上月線，就是三種K線，收盤都在二十根的均線上面。兩個都符合的，短的在張開，長的也站穩。",
         "cap": "日線「雙助漲」＋共振「站上月線」", "eval": do("__pn.tf('x'); __sp.set(['均線・雙助漲', '日週月・均線・站上月線'])", ("日週月・均線・站上月線",)), "pick": "document.querySelector('#spkSel')", "settle": 5000},
        {"say": "週線、月線還沒走完的這一根也算，所以月中看和月底看，可能不一樣。名單只是符合條件，不是買賣指令。",
         "cap": "還沒走完的這一週、這個月也算", "eval": do(), "pick": LIST, "settle": 900},
    ]),
    video("pick-pop", "選股頁：上榜次數、預估名單、盤中跳窗", start("主力＋投信同時買"), [
        {"say": "上榜次數、預估名單，在選股頁的分頁主力籌碼，籌碼連買那一排的最後兩顆，藍色虛線框的就是。",
         "cap": "🎯 選股 → 主力籌碼 → 籌碼連買最後兩顆", "eval": do("__sp.side('b'); __pn.tab('main')"), "pick": "__pn.box([document.querySelector('#spkConds [data-twk-open]'), document.querySelector('#spkConds [data-slv-open]')], 60)", "settle": 6000},
        {"say": "按上榜次數，下面的名單換成排行：最近一週，每一檔上榜幾天、是哪幾天。上榜，是四樓梯多方，外資或主力到前一天為止連買三天以上，而且當天量五百張以上。",
         "cap": "上榜次數：最近一週上榜幾天、是哪幾天", "clickPick": "document.querySelector('#spkConds [data-twk-open]')", "pick": LIST, "settle": 9000},
        {"say": "上面可以切上一週，也可以只看外資，或主力加外資這幾類。名單收盤後才更新，盤中看到的是前一個交易日的。",
         "cap": "切上一週、分類看；收盤後才更新", "eval": do(), "pick": "document.querySelector('#spkSel')", "settle": 900},
        {"say": "名單往右看，上榜後這一欄，是這週第一次上榜那天的收盤，到最新收盤漲跌多少。上榜當天的漲跌不算。",
         "cap": "上榜後：第一次上榜的收盤 → 最新收盤", "eval": do(), "pick": "((t) => t ? [t, ...[...document.querySelectorAll('#spkList tr.spk-r')].slice(0, 6).map((r) => r.cells[t.cellIndex])] : document.querySelector('#spkList'))(document.querySelector('#spkList th[data-twk-sort=\"since\"]'))", "settle": 900},
        {"say": "預估名單，是盤中用的。用現在的價格先算，收盤如果停在這裡，今天會有誰上榜。大約十秒更新一次，收盤才算數。",
         "cap": "預估名單：用現在的價格，先算今天誰會上榜", "clickPick": "document.querySelector('#spkConds [data-slv-open]')", "pick": LIST, "settle": 6000},
        {"say": "關鍵價，寫的是跌破多少會掉出去，或再漲過多少才上榜。往下拉，還有量不到五百張的、差百分之三以內的。",
         "cap": "關鍵價：跌破會掉出去，或漲過才上榜", "eval": do(), "pick": "((t) => t ? [t, ...[...document.querySelectorAll('#spkList tr.spk-r')].slice(0, 6).map((r) => r.cells[t.cellIndex])] : document.querySelector('#spkList'))(document.querySelector('#spkList th[data-slv-sort=\"gap\"]'))", "settle": 900},
        {"say": "再來是盤中跳窗，在右上角，按一下就關。關掉只管今天，明天照常會開。",
         "cap": "右上角「盤中跳窗：開／關」，關掉只管今天", "eval": do(), "pick": "document.querySelector('#spkPage [data-spk-xpop]')", "settle": 900},
        {"say": "旁邊的選項，可以勾要跳哪幾種：資金關注焦點、大量換手高危、紅線兩種、買盤賣盤竭盡、預估名單。竭盡還可以選多少錢以上才跳，一開始是五千萬。",
         "cap": "「選項」：勾要跳哪幾種", "eval": do("(() => { const m = document.getElementById('spxMenu'); if (m) m.hidden = false; })()"), "pick": "[document.querySelector('[data-spx-opt]'), document.getElementById('spxMenu')]", "settle": 1200},
        {"say": "焦點、高危、紅線，一符合就跳，整天留著。竭盡是另一個視窗，像這個，只留最近五分鐘；點一列，左邊就開那一檔的五分K。",
         "cap": "焦點、高危、紅線整天留著；竭盡另一個視窗，留 5 分鐘", "eval": do("(() => { const m = document.getElementById('spxMenu'); if (m) m.hidden = true; })(); __pn.pop()"), "pick": "document.getElementById('spkXpop')", "settle": 1500},
        {"say": "預估名單，中午十二點跳一次整份；十二點半、一點、一點二十，名單有變才再跳。這些都是提醒，不是買賣指令。",
         "cap": "12:00 整份；12:30、13:00、13:20 有變才跳", "eval": do("__pn.popOff(); __pn.est('b')"), "pick": "document.getElementById('spkEpop')", "settle": 1500},
    ]),
]
