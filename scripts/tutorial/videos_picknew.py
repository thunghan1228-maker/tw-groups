"""選股頁（/pick）2026-12 新功能的影片：多方統計、ETF 專區、籌碼12訊號、技術四個分頁、日週月共振、上榜次數和盤中跳窗、大盤產業。

規則照 build/client_body.html：stsBuild（多方統計）、etf*（ETF 專區）、sptSigRows＋HB_K（籌碼12訊號、千張大戶）、SPT_V／SPT_IND／SPT_MA／SPT_K（四個分頁）、
sptRz（共振）、dual_on（雙助漲）、twk*／slv*（上榜次數、預估名單）、SPX／FPP／EST（盤中跳窗）、sdx*（大盤產業）；那邊改了這裡要一起改。
小工具沿用 videos_pickb.py 的 window.__sp，這裡再加 window.__pn：
  tab(分頁)  換分頁        tf('d'|'w'|'m'|'x')  日、週、月、共振        row(名稱)  條件區那一排（名稱要一模一樣）
  sel(選單, 值)  換下拉    vol(張數)  填量門檻                          top(元素)  把那一塊捲到條件區最上面
  est()  用真的資料把預估名單叫出來（錄影不一定剛好碰到跳的時間；record.js 平常會把小視窗藏起來，這裡放出來）；盤中選股、竭盡兩個視窗用 videos_more.py 的示範資料
  go(元素)  一段講到一半，紅框換到別的東西上（點了以後改框結果）
大盤產業兩支另外有 window.__pi：
  box(元素, 選項)  右邊那一欄（#sdxSc）、表格自己捲到看得到，只框看得到的那一塊        go(元素, 選項)  紅框移過去
  bub(名稱或第幾大)  泡泡在畫面上的位置（給滑鼠用）    row(名稱)  族群表的那一列    cols(起, 迄)  表頭那幾欄＋下面看得到的列    left(元素, 多少)  慢慢往右捲
"""
from __future__ import annotations

import json

from videos_more import DEMO_END, DEMO_TURN, DEMO_X, PICK_DEMO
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
  const show = () => { if (document.getElementById('tutPop')) return; const s = document.createElement('style'); s.id = 'tutPop'; s.textContent = 'body #spkEpop.pk-alert{display:block!important;}'; document.head.appendChild(s); };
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
    go: safe((els) => {   // 紅框移到別的東西上（位置照 record.js 畫框的算法）
      const a = (Array.isArray(els) ? els : [els]).filter((e) => e && e.getClientRects().length), b = document.getElementById('tutBox'); if (!a.length || !b) return;
      const rs = a.map((e) => e.getBoundingClientRect()), L = Math.max(4, Math.min(...rs.map((r) => r.left)) - 8), T = Math.max(4, Math.min(...rs.map((r) => r.top)) - 8), R = Math.min(innerWidth - 4, Math.max(...rs.map((r) => r.right)) + 8), B = Math.min(innerHeight - 4, Math.max(...rs.map((r) => r.bottom)) + 8);
      Object.assign(b.style, { left: L + 'px', top: T + 'px', width: R - L + 'px', height: B - T + 'px' });
    }),
  };
})();"""

# 大盤產業兩支用的：右邊整欄自己捲（#sdxSc），族群表、成員表裡面又自己捲，直接框會框到外面去
_IND = r"""(() => {
  if (window.top !== window) return;
  const $ = (q) => document.querySelector(q), all = (q) => [...document.querySelectorAll(q)];
  const safe = (f) => (...a) => { try { return f(...a); } catch (e) { console.error('__pi', e); return null; } };
  const clip = (e) => { let t = 0, b = innerHeight, l = 0, r = innerWidth; for (let p = e.parentElement; p; p = p.parentElement) if (p.matches('#sdxSc,.sdx-list,.sdx-ml')) { const x = p.getBoundingClientRect(); t = Math.max(t, x.top); b = Math.min(b, x.bottom); l = Math.max(l, x.left); r = Math.min(r, x.right); } return { t, b, l, r }; };
  const box = safe((els, o) => {
    const a = (Array.isArray(els) ? els : [els]).filter((e) => e && e.getClientRects().length), O = o || {}, sc = $('#sdxSc'); if (!a.length) return null;
    if (sc && !O.stay && sc.contains(a[0])) sc.scrollTop += (O.at || a[0]).getBoundingClientRect().top - sc.getBoundingClientRect().top - (O.pad || 12);
    const rs = a.map((e) => { const c = clip(e), x = e.getBoundingClientRect(); return { l: Math.max(c.l, x.left), r: Math.min(c.r, x.right), t: Math.max(c.t, x.top), b: Math.min(c.b, x.bottom) }; }).filter((x) => x.r > x.l && x.b > x.t); if (!rs.length) return null;
    const L = Math.min(...rs.map((x) => x.l)), T = Math.min(...rs.map((x) => x.t)), R = Math.max(...rs.map((x) => x.r)), B = Math.min(O.max || 9999, Math.max(...rs.map((x) => x.b)));
    let p = $('#piBox'); if (!p) { p = document.createElement('div'); p.id = 'piBox'; document.body.appendChild(p); }
    Object.assign(p.style, { position: 'fixed', pointerEvents: 'none', left: L + 'px', top: T + 'px', width: R - L + 'px', height: B - T + 'px' });
    return p;
  });
  window.__pi = {
    box,
    pre: safe(() => { icpLoad(); fetch('/api/live-bundle?mini=1').then((r) => r.json()).then((b) => { if (b.mini && b.mini.quotes) { SDX_FQ.d = b.mini.quotes; SDX_FQ.at = Date.now(); } }).catch(() => {}); }),   // 平常按下去才開始讀，要等一兩秒：先讀好，按下去就有數字
    go: safe((els, o) => { __pn.go(box(els, o)); }),
    sc: safe((el, pad) => { const s = $('#sdxSc'), e = typeof el === 'string' ? $(el) : el; if (s && e) s.scrollTop += e.getBoundingClientRect().top - s.getBoundingClientRect().top - (pad || 12); }),
    bub: safe((k) => {   // 找泡泡裡面、沒有被小泡泡蓋住的一點
      const b = typeof k === 'number' ? SDX.bub[k] : SDX.bub.find((x) => x.nm === k), r = $('#sdxCanvas').getBoundingClientRect(); if (!b) return null;
      for (const f of [0, 0.35, 0.6, 0.8]) for (let i = 0; i < 12; i++) { const x = b.x + Math.cos(i * Math.PI / 6) * b.q * f, y = b.y + Math.sin(i * Math.PI / 6) * b.q * f, h = sdxHit(x, y); if (h && h.id === b.id) return [r.left + x, r.top + y]; }
      return [r.left + b.x, r.top + b.y];
    }),
    row: safe((n) => all('#sdxList tr.spk-r').find((t) => (t.querySelector('td.nm b') || {}).textContent === n) || null),
    cols: safe((a, b) => { const th = all('#sdxList thead th'), i = th.findIndex((x) => x.dataset.sdxSort === a), j = b ? th.findIndex((x) => x.dataset.sdxSort === b) : i; return i < 0 || j < 0 ? null : [th[i], th[j], ...all('#sdxList tr.spk-r').flatMap((r) => [r.cells[i], r.cells[j]])]; }),
    left: safe((q, v) => { const e = $(q); if (e) e.scrollTo({ left: v, behavior: 'smooth' }); }),
    down: safe((q) => { const s = $('#sdxSc'), e = $(q); s.scrollTo({ top: s.scrollTop + e.getBoundingClientRect().top - s.getBoundingClientRect().top - 12, behavior: 'smooth' }); }),   // 慢慢往下捲過去
    open: safe((n) => { const r = SDX.rows.find((x) => x.nm === n); if (r) sdxPick(r.key, ''); }),
    warm: safe(() => { const c = SDX.rows.find((r) => r.key === SDX.key).g.codes.map(sdxS1).sort((a, b) => (b.val || 0) - (a.val || 0)).slice(0, 2).map((r) => r.c); sdxStock(c[1]); setTimeout(() => sdxStock(c[0]), 3500); setTimeout(() => $('#sdxMemH [data-sdx-open]').click(), 7000); }),   // 等一下要點的兩檔先開過一次，錄的時候圖才馬上出來
    seg: safe((t) => all('#sdxMemH .sdx-pt button').find((b) => b.textContent.trim().startsWith(t)) || null),
    reset: safe((o) => { Object.assign(SDX, { stk: false, z: false, fl: 'all', tab: 'xq', tab0: 'xq', eq: false, k: 'val', asc: false, q: '', date: '', mk: 'mf', masc: false }, o || {}); const q = $('#sdxQ'); if (q) q.value = SDX.q; sdxSwap(); }),
  };
})();"""


SUB_REF = "(() => { try { localStorage.setItem('chartSubpPickRef', '%s'); } catch (_) {} })();"   # 樓梯版（電腦內定）左邊圖下面放哪幾格


def start(bull: str, bear: str = "主投賣出股", sub: str = "tower,kcT,stM", figs: tuple = ()) -> str:
    return init(bull, bear, sub, figs) + "\n" + SUB_REF % sub + "\n" + _MORE


def ind(on: bool = False) -> str:
    """大盤產業那兩支：on＝一打開就停在大盤產業（第二支從這裡接著講）。"""
    return start("量價・多方爆量", sub="tower,kcT") + "\n" + _IND + ("\ntry { localStorage.setItem('spkInd', '{\"on\":true}'); } catch (_) {}" if on else "")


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
TWO_MARK = "document.getElementById('tutHi').textContent = '#spkConds [data-twk-open],#spkConds [data-slv-open]{outline:3px solid #ff2d2d!important;outline-offset:1px;background:#fff3a3!important;color:#111827!important;}'"   # 上榜次數、預估名單不是條件（沒有 data-spk-c），__sp.mark 塗不到；一個在行尾、一個在下一行，紅框會框到旁邊的，所以另外塗黃（下一段的 mark() 會清掉）
STS_FEED = "document.querySelector('#sptBody .sts-fd')"   # 籌碼更新狀態那一列
CAP_RIGHT = "(() => { const s = document.createElement('style'); s.id = 'tutCapR'; s.textContent = '#tutCap{left:auto!important;right:24px!important;transform:none!important}'; document.head.appendChild(s); })()"   # 說明框很高、佔滿左邊：字幕先移到右邊，不要蓋到
CAP_BACK = "(() => { const s = document.getElementById('tutCapR'); if (s) s.remove(); })()"
STS_CELL = "document.querySelectorAll('#spkList td[data-sts-n]')[2]"
CHART = "document.querySelector('#spkPage .spk-fw')"
IND_BTN = "document.querySelector('#spkSide [data-sdx-on]')"
BULL_BTN = "document.querySelector('#spkSide [data-spk-side=\"b\"]')"


def q(sel: str) -> str:
    return "document.querySelector(" + json.dumps(sel, ensure_ascii=False) + ")"


def click(js: str, wait: int = 0, steps: int = 14) -> list:
    """滑鼠移過去、按一下（mouse 用）；wait＝先等幾毫秒，講到了才動。"""
    return ([["wait", wait]] if wait else []) + [["move", js, steps], ["down"], ["up"]]


def js(code: str, wait: int = 0) -> list:
    return ([["wait", wait]] if wait else []) + [["js", code + "; 0"]]


SHOT = [["shot"]]


def pick1(name: str, wait: int = 200) -> list:
    """滑鼠點一顆條件：點下去的前一刻先清掉前一顆（兩顆一起點會變成都要符合）。"""
    chip_js = "__sp.chip(" + json.dumps(name, ensure_ascii=False) + ")"
    return [["wait", wait], ["move", chip_js, 14], ["js", "__pn.clear(); 0"], ["down"], ["up"]]



VIDEOS_PICKNEW = [
    video("pick-stats", "選股頁：多方統計、空方統計", start("量價・多方爆量"), [
        {"say": "選股頁右邊，分頁列的第一個，就是多方統計。它把全市場的股票，照當天成立幾個多方條件，由多排到少。",
         "cap": "🎯 選股 → 分頁列第一個「多方統計」", "capTop": True, "eval": do("__sp.side('b'); __pn.clear()"), "pick": tabs("sts"), "settle": 6000,
         "mouse": click(tabs("sts") + "[0]", 2600) + js("__pn.go(" + LIST + ")", 4000) + SHOT},
        {"say": "其他分頁裡的多方條件，一顆按鈕算一個。量價、指標、均線、K線、萬紫千紅這五頁，日線、週線、月線各算一次。",
         "cap": "一顆算一個；技術五頁的日、週、月各算一次", "eval": do("__pn.tab('sts')"), "pick": STS_HEAD + ".children[1]", "settle": 9000},
        {"say": "滑鼠停在符合的數字上，會列出是哪幾個條件，日線、週線、月線分開寫。",
         "cap": "滑鼠停在數字上：列出是哪幾個條件", "eval": do(CAP_RIGHT), "hover": STS_CELL, "pick": "document.getElementById('stsTip')", "settle": 900},
        {"say": "籌碼要等公布才算進去，看籌碼更新狀態這一列：綠色是已更新；黃色是還沒更新，旁邊寫大約幾點會到。",
         "cap": "籌碼更新狀態：綠＝已更新，黃＝還沒更新", "eval": do("stsTipHide(); " + CAP_BACK), "hover": AWAY, "pick": STS_FEED, "settle": 900},
        {"say": "外資、投信大約下午五點，主力分點七點十五分，借券最晚，十一點。還沒更新的先不算，到了會自己算進去，所以晚上看，數字會不一樣。",
         "cap": "還沒更新的先不算，到了會自己算進去", "eval": do(), "hover": AWAY, "pick": STS_FEED, "settle": 900},
        {"say": "沒有特別設定，只列當天五百張以上的。要改，在量門檻打數字，打零就是不限。",
         "cap": "量門檻：沒填＝500 張，打 0＝不限", "eval": do(), "pick": "__pn.volBox()", "settle": 900},
        {"say": "想再縮小範圍，按別的分頁，點裡面的條件。名單只留兩邊都符合的，還是照符合幾個，由多排到少。",
         "cap": "再點別頁的條件＝只留兩邊都符合的", "eval": do("__pn.tab('main'); " + one("外資買超"), ("外資買超",)), "pick": "document.querySelector('#spkSel')", "settle": 5000},
        {"say": "多方統計那一頁有淡藍底和打勾，就是還開著。不要統計了，按名單上面的關掉統計，點過的條件都會留著。",
         "cap": "✓＝統計還開著；不要了按「✕ 關掉統計」", "eval": do(), "pick": tabs("sts"), "settle": 900,
         "mouse": [["shot"]] + js("__pn.go(document.querySelector('#spkSel [data-sts-off]'))", 5600) + SHOT},
        {"say": "左上角按空方，就換成空方統計，數的是成立幾個空方條件。",
         "cap": "左上角按「空方」→ 空方統計", "capTop": True, "eval": do("SPK.sel.s = []; __pn.clear(); __pn.tab('sts')"), "pick": "document.querySelector('#spkSide')", "settle": 900,
         "mouse": click("document.querySelector('#spkSide [data-spk-side=\"s\"]')", 300) + js("__pn.go(" + LIST + ")", 2200) + SHOT},
        {"say": "再看熱門股、當沖率百大、注意股，在量價分頁的熱門・注意那一排。這三個不分多空，也不算進統計。",
         "cap": "分頁「量價」→「熱門・注意」那一排", "eval": do("__sp.side('b'); __sp.set(['外資買超']); (() => { const b = document.querySelector('[data-sts-off]'); if (b) b.click(); })(); __pn.tab('pv'); __pn.ch(170)"), "pick": row("熱門・注意"), "settle": 5000},
        {"say": "點熱門股，列的是成交值全市場前一百名，而且成交量是前二十天平均的一點五倍以上。錢多，又突然放量。",
         "cap": "熱門股：成交值前 100，量是平均 1.5 倍以上", "capTop": True, "eval": do(), "pick": row("熱門・注意"), "settle": 900,
         "mouse": pick1("量價・熱門股") + js("__pn.go(" + LIST + ")", 1200) + SHOT},
        {"say": "當沖率百大，是當沖的張數，除以那天總成交張數，取全市場最高的一百名，再拿掉量不到門檻的。名單多一欄當沖率。",
         "cap": "當沖率百大：當沖張數 ÷ 總成交張數", "capTop": True, "eval": do(), "pick": row("熱門・注意"), "settle": 900,
         "mouse": pick1("量價・當沖率百大") + js("__pn.go(" + LIST + ")", 1200) + SHOT + js("__pn.go(__sp.cols('sx'))", 6200) + SHOT},
        {"say": "注意股，是漲跌、成交量或週轉率有異常，交易所公布要留意的，多一欄寫第幾款。有的同時在處置中，圖的上面會標處置股。當沖率和注意股，都是晚上才公布。",
         "cap": "注意股：寫第幾款，晚上才公布", "capTop": True, "eval": do(), "pick": row("熱門・注意"), "settle": 900,
         "mouse": pick1("量價・注意股") + js("__pn.go(" + LIST + ")", 1200) + SHOT + js("__pn.go(__sp.cols('sx'))", 3800) + SHOT},
        {"say": "回到多方統計，點一列，左邊就換圖。盤中看到的，是前一個交易日的條件。數字多，只代表成立的條件多，不是買賣指令。",
         "cap": "點一列換圖；數字多不是買賣指令", "eval": do("__pn.ch(); __pn.clear(); __pn.day(); __pn.tab('sts')"), "pick": LIST, "settle": 9000,
         "mouse": click("document.querySelectorAll('#spkList tr.spk-r')[2].cells[2]", 1500) + [["wait", 2000]] + SHOT},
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
        {"say": "打開選股頁，按量價、指標、均線、K線、萬紫千紅其中一頁，右上角有四顆：日、週、月、共振。",
         "cap": "分頁列下面右邊：日｜週｜月｜共振", "eval": do("__sp.side('b'); __pn.tab('pv')"), "pick": TF_BAR, "settle": 6000},
        {"say": "日、週、月，是換成用哪一種K線算。共振，是同一個條件，日線、週線、月線同一天都成立，檔數會少很多。",
         "cap": "共振＝日線、週線、月線同一天都成立", "eval": do("__pn.tf('x'); __sp.set(['日週月・量價・多方爆量'])", ("日週月・量價・多方爆量",)), "pick": row("量"), "settle": 9000},
        {"say": "有的會寫一橫，是其中一種K線的根數還不夠算，滑鼠停上去會寫原因。可以改成日線點一顆、週線再點一顆。",
         "cap": "寫「—」＝有一種 K 線的根數還不夠算", "eval": do(), "pick": row("價"), "settle": 900},
        {"say": "雙助漲，在均線分頁。先認識兩種均線：指數均線，越近的收盤算得越重，所以轉得比較快；簡單均線，每一天都一樣重。",
         "cap": "均線分頁 → 均線助漲 →「雙助漲」", "eval": do("__pn.tab('ma'); __pn.tf('d'); " + one("均線・雙助漲"), ("均線・雙助漲",)), "pick": row("均線助漲"), "settle": 4000},
        {"say": "雙助漲，就是月線、季線這兩組，指數均線減掉簡單均線的差距，今天都比昨天大，兩個一起往上張開；而且四樓梯也偏多方。",
         "cap": "兩個差距都比昨天大，一起往上張開", "eval": do(fig="dual"), "pick": "document.getElementById('tutFig')", "settle": 900},
        {"say": "旁邊的雙助漲而且為正，再嚴一點：兩組的指數均線，都要已經在簡單均線上面。剛剛雙助漲，是今天才開始的第一天。",
         "cap": "為正＝指數均線已經在簡單均線上面", "eval": do("__pn.day(); " + one("均線・雙助漲而且為正"), ("均線・雙助漲而且為正", "均線・剛剛雙助漲")), "pick": row("均線助漲"), "settle": 2500},
        {"say": "在圖上看，切到日線，副圖選九尾狐，最下面的紅色箭頭，就是雙助漲。",
         "cap": "副圖「九尾狐」最下面的紅色 ↑", "eval": do("__pn.day()"), "pick": "__sp.sub('fox3') || document.querySelector('#spkPage .spk-fw')", "settle": 5000},
        {"say": "最上面那一排快選，最後一顆是雙助漲共振，切到哪一頁都點得到。它找的是日線、週線、月線，三種都是雙助漲的。月線的根數要是還不夠，就先只看二十根那一組，滑鼠停上去會寫。",
         "cap": "快選最後一顆「雙助漲共振（日週月）」", "eval": do("__pn.tab('ma')"), "pick": "document.querySelector('#spkQr [data-spk-c=\"日週月・均線・雙助漲\"]')", "settle": 1500},
        {"say": "想跟共振一起看，先點日線的雙助漲，再按共振，點站上月線，就是三種K線，收盤都在二十根的均線上面。兩個都符合的，短的在張開，長的也站穩。",
         "cap": "日線「雙助漲」＋共振「站上月線」", "eval": do("__pn.tf('x'); __sp.set(['均線・雙助漲', '日週月・均線・站上月線'])", ("日週月・均線・站上月線",)), "pick": "document.querySelector('#spkSel')", "settle": 5000},
        {"say": "週線、月線還沒走完的這一根也算，所以月中看和月底看，可能不一樣。名單只是符合條件，不是買賣指令。",
         "cap": "還沒走完的這一週、這個月也算", "eval": do(), "pick": LIST, "settle": 900},
    ]),
    video("pick-pop", "選股頁：上榜次數、預估名單、盤中跳窗", start("主力＋投信同時買"), [
        {"say": "上榜次數、預估名單，在選股頁的分頁主力籌碼，籌碼連買那一排的最後兩顆，藍色虛線框的就是。",
         "cap": "🎯 選股 → 主力籌碼 → 籌碼連買最後兩顆", "eval": do("__sp.side('b'); __pn.tab('main'); " + TWO_MARK), "pick": "__pn.box([document.querySelector('#spkConds [data-twk-open]'), document.querySelector('#spkConds [data-slv-open]')], 60)", "settle": 6000},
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
        {"say": "旁邊的選項，勾要跳哪幾種，還有首頁、看盤版面要不要也跳。竭盡可以選多少錢以上才跳，一開始是五千萬。收盤後想看，按看今天跳過的。",
         "cap": "「選項」：勾要跳哪幾種、看今天跳過的", "eval": do("(() => { const m = document.getElementById('spxMenu'); if (m) m.hidden = false; })()"), "pick": "[document.querySelector('[data-spx-opt]'), document.getElementById('spxMenu')]", "settle": 1200},
        {"say": "跳出來像這樣，這是示範畫面。資金關注焦點、大量換手高危、紅線兩種，都在盤中選股這個視窗。一符合就跳，整天留著，最新的在最上面。按叉叉先收起來，有新的再跳。",
         "cap": "示範畫面｜盤中選股：整天留著，最新的在最上面", "eval": do("(() => { const m = document.getElementById('spxMenu'); if (m) m.hidden = true; })(); " + PICK_DEMO + "; " + DEMO_TURN), "pick": "document.getElementById('spkFpop')", "settle": 1800},
        {"say": "買盤賣盤竭盡，自己一個視窗，只留最近五分鐘。按叉叉，今天先不跳竭盡；要再打開，到選項勾回來。點一列，左邊就開那一檔的五分K。",
         "cap": "示範畫面｜竭盡：自己一個視窗，只留 5 分鐘", "eval": do(DEMO_X), "pick": "document.getElementById('spkXpop')", "settle": 1800},
        {"say": "預估名單，中午十二點跳一次整份；十二點半、一點、一點二十，名單有變才再跳。這些都是提醒，不是買賣指令。",
         "cap": "12:00 整份；12:30、13:00、13:20 有變才跳", "eval": do(DEMO_END + "; __pn.est('b')"), "pick": "document.getElementById('spkEpop')", "settle": 1500},
    ]),
    video("pick-industry", "選股頁：大盤產業（上）大盤和泡泡圖", ind(), [
        {"say": "選股頁左上角，空方的右邊，有一顆大盤產業。按下去，右邊就換成大盤和族群。",
         "cap": "🎯 選股 → 左上角「大盤產業」", "eval": do("__sp.side('b'); __pi.pre()"), "pick": IND_BTN, "settle": 6000,
         "mouse": click(IND_BTN, 3600) + js("__pi.go(" + q("#sdxPane") + ")", 900) + SHOT},
        {"say": "最上面的卡片，是台股、台指期和美股。點一張，左邊就開它的K線圖；小台沒有圖，不能點。",
         "cap": "大盤資訊：點一張卡片，左邊開它的 K 線圖", "eval": do(), "pick": "__pi.box(" + q("#sdxIx") + ")", "settle": 2500,
         "mouse": click(q('#sdxIx [data-sdx-ix="TAIEX"]'), 3800) + js("__pi.go(" + CHART + ")", 900) + [["wait", 2500]] + SHOT},
        {"say": "大盤籌碼，是外資、投信、融資、期貨這些。點一下展開，看數值，和比前一天多多少。",
         "cap": "大盤籌碼：點一下展開，看比前一天多多少", "eval": do(), "pick": "__pi.box(" + q("#sdxChip") + ")", "settle": 900,
         "mouse": click(q("#sdxChip .sdx-cb"), 3600) + js("__pi.go(" + q("#sdxChip") + ")", 400) + SHOT},
        {"say": "市場寬度，是今天幾檔漲、幾檔跌。紅的越長，漲的越多。大盤漲、跌的卻比較多，就是少數大型股在撐。",
         "cap": "市場寬度：紅的越長，漲的股票越多", "eval": do("SDX.chip = false; sdxRender()"), "pick": "__pi.box(" + q("#sdxBr") + ")", "settle": 900},
        {"say": "再來是泡泡圖，一顆是一個族群。越右邊漲越多，越左邊跌越多；泡泡越大，成交值越高。",
         "cap": "泡泡圖：左右看漲跌，大小看成交值", "eval": do("__pi.sc('.sdx-c1')"), "pick": "__pi.box(" + q("#sdxCv") + ", { at: " + q(".sdx-c1") + " })", "settle": 900},
        {"say": "越上面，量比越大。量比一倍，是成交值跟最近二十天的平均一樣。滑鼠停在泡泡上，會寫數字。",
         "cap": "越上面量比越大；滑鼠停上去會寫數字", "eval": do(), "pick": "__pi.box(" + q("#sdxCv") + ", { at: " + q(".sdx-c1") + " })", "settle": 900,
         "mouse": [["wait", 6500], ["move", "__pi.bub(0)", 14]] + js("__pi.go(" + q("#sdxTip") + ", { stay: true })", 300) + SHOT},
        {"say": "上面的下拉，可以只留一部分：成交值前十五、量比前十五。選量比加成交值，是兩邊都排在前面的，錢多又比平常熱。",
         "cap": "下拉：成交值前 15、量比前 15、量比＋成交值", "eval": do(), "pick": "__pi.box([" + q("#sdxBh") + ", " + q("#sdxCv") + "])", "settle": 900,
         "mouse": [["wait", 2200], ["move", q('[data-sdx-sel="fl"]'), 14]] + js("__pn.sel('[data-sdx-sel=\"fl\"]', 'top')", 900) + SHOT + js("__pn.sel('[data-sdx-sel=\"fl\"]', 'vrt')", 1700) + SHOT + js("__pn.sel('[data-sdx-sel=\"fl\"]', 'vrv')", 2600) + SHOT},
        {"say": "也可以選四樓梯呈多方，只看走勢往上的；呈空方，就是往下的。",
         "cap": "下拉：4 樓梯呈多方／呈空方", "eval": do("__pn.sel('[data-sdx-sel=\"fl\"]', 'all')"), "pick": "__pi.box([" + q("#sdxBh") + ", " + q("#sdxCv") + "])", "settle": 900,
         "mouse": [["move", q('[data-sdx-sel="fl"]'), 14]] + js("__pn.sel('[data-sdx-sel=\"fl\"]', 'st4')", 800) + SHOT + js("__pn.sel('[data-sdx-sel=\"fl\"]', 'st4n')", 3800) + SHOT},
        {"say": "今日可以換五日，族群可以換概念股、個股。看個股時，上面選排行，例如主力買超前六十檔，下面選縱軸。",
         "cap": "今日｜5 日；族群｜概念股｜個股", "eval": do("__pn.sel('[data-sdx-sel=\"fl\"]', 'all')"), "pick": "__pi.box([" + q("#sdxBh") + ", " + q("#sdxCv") + "])", "settle": 900,
         "mouse": click(q('[data-sdx-z="1"]')) + SHOT + click(q('[data-sdx-seg="c"]'), 900) + SHOT + click(q('[data-sdx-seg="s"]'), 700) + [["wait", 1200], ["move", q('[data-sdx-sel="rk"]'), 14], ["wait", 2600], ["move", q('[data-sdx-sel="ax"]'), 14]] + SHOT},
        {"say": "點一顆泡泡，左邊就開那個族群的指數圖。按右上角這顆，往下捲到它的成員。",
         "cap": "點泡泡開指數圖；右上角「… 檔 ↓」看成員", "eval": do("__pi.reset(); __pi.sc('.sdx-c1')"), "pick": "__pi.box(" + q("#sdxCv") + ", { at: " + q(".sdx-c1") + " })", "settle": 900,
         "mouse": click("__pi.bub(0)", 200) + js("__pi.go(" + CHART + ")", 900) + [["wait", 2200]] + SHOT + js("__pi.go(" + q("#sdxJump") + ", { stay: true })") + click(q("#sdxJump"), 600) + js("__pi.go(" + q("#sdxMem") + ", { stay: true })", 500) + SHOT},
        {"say": "再按多方或空方，就回到選股。這是看錢往哪裡跑，不是買賣指令。",
         "cap": "再按「多方」「空方」＝回到選股", "eval": do(), "pick": "document.querySelector('#spkSide')", "settle": 900,
         "mouse": click(BULL_BTN, 900) + js("__pn.go(" + LIST + ")", 2200) + SHOT},
    ]),
    video("pick-industry2", "選股頁：大盤產業（下）族群表和成員表", ind(True), [
        {"say": "按大盤產業以後往下捲，泡泡圖下面是族群表。四個分頁是四種分法：產業、細產業指標、產業鏈、概念股。",
         "cap": "🎯 選股 → 大盤產業，往下捲是族群表", "eval": do("__pn.day()"), "pick": IND_BTN, "settle": 7000,
         "mouse": [["wait", 1500], ["move", q("#sdxBr"), 14]] + js("__pi.down('.sdx-c2')", 100) + js("__pi.go(" + q("#sdxTabs") + ", { stay: true })", 1300) + SHOT},
        {"say": "一列是一個族群。量比，是跟最近二十天比；比重，是佔全市場成交值百分之幾。點欄名，就照那一欄排。",
         "cap": "一列一個族群；點欄名就照那一欄排", "capTop": True, "eval": do("__pi.sc('.sdx-c2')"), "pick": "__pi.box(" + q("#sdxList") + ", { stay: true })", "settle": 900,
         "mouse": [["shot"]] + click(q('#sdxList th[data-sdx-sort="pct"]'), 8500) + SHOT},
        {"say": "策略多、策略空，是成分股平均符合幾個多方、空方條件。點策略多，排最上面的，就是最多方法選到的族群。",
         "cap": "策略多：成分股平均符合幾個多方條件", "capTop": True, "eval": do(), "pick": "__pi.box(__pi.cols('sb', 'ss'), { stay: true })", "settle": 900,
         "mouse": click(q('#sdxList th[data-sdx-sort="sb"]'), 5200) + SHOT},
        {"say": "往右捲，還有四樓梯，紅點多方、綠點空方；總量，是成分股成交張數加起來；最後是成分股，點名字就開那一檔。",
         "cap": "往右捲：4 樓梯、總量、成分股", "capTop": True, "eval": do(), "pick": "__pi.box(" + q("#sdxList") + ", { stay: true })", "settle": 900,
         "mouse": js("__pi.left('#sdxList', 9999)", 300) + js("__pi.go(__pi.cols('st', 'n'), { stay: true })", 1200) + SHOT},
        {"say": "點一列，左邊就開這個族群的指數圖，右邊也捲到它的成員。",
         "cap": "點一列 → 左邊是族群指數圖，右邊是成員", "eval": do("__pi.reset(); document.getElementById('sdxList').scrollLeft = 0; __pi.sc('.sdx-c2')"), "pick": "__pi.box(" + q("#sdxList") + ", { stay: true })", "settle": 1200,
         "mouse": click(q("#sdxList tr.spk-r td.nm")) + js("__pi.go(" + CHART + ")", 900) + [["wait", 2200]] + SHOT + js("__pi.go(" + q("#sdxMem") + ", { stay: true })") + SHOT},
        {"say": "成員表每一檔都列，一開始照主力買超排，點欄名可以換。點一檔，左邊換成它的K線圖，上下鍵一檔一檔換。要回族群的圖，按看技術圖。",
         "cap": "成員表：點一檔換圖，↑ ↓ 一檔一檔換", "eval": do("__pi.warm()"), "pick": "__pi.box(" + q("#sdxMem") + ")", "settle": 11000,
         "mouse": click(q('#sdxMemL th[data-sdx-msort="val"]'), 3600) + SHOT + click("document.querySelectorAll('#sdxMemL tr.spk-r')[0].cells[0]", 900) + [["wait", 1500]] + SHOT + js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))", 1500) + [["wait", 1500]] + SHOT + click(q("#sdxMemH [data-sdx-open]"), 600) + SHOT},
        {"say": "分頁按產業鏈，是把產業拆成上游、中游、下游。成員表上面多一排，每一段、子分類都在，旁邊數字是幾檔。",
         "cap": "產業鏈：上游、中游、下游，每一段都能點", "eval": do("__pi.reset(); __pi.sc('.sdx-c2')"), "pick": "__pi.box(" + q("#sdxTabs") + ", { stay: true })", "settle": 900,
         "mouse": click(q('#sdxTabs [data-sdx-tab="node"]'), 300) + js("__pi.go(" + q("#sdxList") + ", { stay: true })", 300) + SHOT + click(q("#sdxList tr.spk-r td.nm"), 1600) + js("__pi.go(" + q("#sdxMemH .sdx-pt") + ", { at: " + q("#sdxMem") + " })", 900) + SHOT},
        {"say": "點其中一段，左邊換成那一段的指數圖，下面換成它的成員，可以比較錢在上游，還是下游。",
         "cap": "點一段：指數圖和成員一起換", "eval": do(), "pick": "__pi.box(" + q("#sdxMemH .sdx-pt") + ", { at: " + q("#sdxMem") + " })", "settle": 900,
         "mouse": click("[...document.querySelectorAll('#sdxMemH .sdx-pt button')].filter((b) => !b.classList.contains('on'))[2]", 300) + js("__pi.go(" + CHART + ")", 1200) + [["wait", 2000]] + SHOT + js("__pi.go(" + q("#sdxMem") + ", { stay: true })") + SHOT},
        {"say": "細產業指標有兩種算法：市值加權，大公司影響大；XQ等權，每一檔一樣重。換了，漲跌、成員、K線圖都跟著換。",
         "cap": "市值加權｜XQ 等權：漲跌、成員都跟著換", "eval": do("__pi.reset(); __pi.open('晶圓代工'); __pi.sc('.sdx-c2')"), "pick": "__pi.box(" + q("#sdxAlg") + ", { stay: true })", "settle": 4000,
         "mouse": [["shot"]] + click(q('#sdxAlg [data-sdx-eq="1"]'), 5600) + js("__pi.go([" + q("#sdxAlg") + ", " + q("#sdxMem") + "], { stay: true })", 700) + SHOT + js("__pi.go(" + CHART + ")", 2200) + [["wait", 700]] + SHOT},
        {"say": "找族群或股票那一格，打台積電的代號，就看它在哪個族群。最上面的日期可以看前幾天；盤中的量比是累計的，早盤會偏低。",
         "cap": "打代號：看這一檔在哪個族群", "eval": do("__pi.reset({ tab: 'node' }); sdxDayLoad(icp.lv.dates[1]); __pi.sc('.sdx-c2')"), "pick": "__pi.box(" + q("#sdxQ") + ", { stay: true })", "settle": 900,
         "mouse": click(q("#sdxQ"), 300) + js("__pn.sel('#sdxQ', '2330')", 600) + js("__pi.go(" + q(".sdx-c2") + ", { stay: true })", 500) + SHOT + js("__pi.go(" + q(".sdx-h") + ")", 2600) + js("__pn.sel('#sdxDay', icp.lv.dates[1])", 900) + SHOT},
        {"say": "再按多方或空方，就回到選股。這是看錢往哪裡跑，不是買賣指令。",
         "cap": "再按「多方」「空方」＝回到選股", "eval": do("__pi.reset()"), "pick": "document.querySelector('#spkSide')", "settle": 900,
         "mouse": click(BULL_BTN, 900) + js("__pn.go(" + LIST + ")", 2200) + SHOT},
    ]),
]
