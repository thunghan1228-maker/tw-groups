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

# ── 日期下拉：系統自己畫的下拉清單錄不到，打開的時候照同一份選項畫一個一樣的清單（__tList），選好再真的換過去（__tGo） ──
_DAY = _one("[data-tvd-day]")
_LIST_JS = r"""
 (() => { if (window.top !== window) return;
  window.__tList = (s, k) => {   // s＝格子裡的下拉，k＝反白第幾個
    let d = document.getElementById('tutSel'); if (d) d.remove(); if (!s) return;
    const f = s.ownerDocument.defaultView.frameElement.getBoundingClientRect(), r = s.getBoundingClientRect(); d = document.createElement('div'); d.id = 'tutSel';
    Object.assign(d.style, { position: 'fixed', zIndex: 2147483001, left: (f.left + r.left) + 'px', top: (f.top + r.bottom + 2) + 'px', minWidth: (r.width + 14) + 'px', background: '#fff', color: '#111', border: '1px solid #767676', boxShadow: '0 6px 20px rgba(0,0,0,.4)', font: '600 15px/21px "Noto Sans CJK TC","Noto Sans TC",sans-serif' });
    [...s.options].forEach((o, i) => { const e = document.createElement('div'); e.textContent = o.textContent; e.style.padding = '0 10px'; if (i === k){ e.style.background = '#1a73e8'; e.style.color = '#fff'; e.id = 'tutSelOn'; } d.appendChild(e); });
    document.body.appendChild(d);
  };
  window.__tGo = (s, k) => { window.__tList(null); s.value = s.options[k].value; s.dispatchEvent(new (s.ownerDocument.defaultView.Event)('change', { bubbles: true })); };
 })();"""


def _choose(k, shot=True):
    """滑鼠點下拉、移到第 k 個、選下去（給 mouse 用）"""
    return [["move", _DAY, 12], ["wait", 300], ["js", f"__tList({_DAY}, 0)"], ["wait", 1300], ["js", f"__tList({_DAY}, {k})"], ["move", "document.getElementById('tutSelOn')", 14], *([["shot"]] if shot else []), ["wait", 900],
            ["js", f"__tGo({_DAY}, {k})"]]


def _code(code):
    """在放大的那一格換股票，等走勢圖有資料"""
    return _steps(_type(0, code), 6000, _tvReady(), 2500)


_SUB = _one("#tvSubs .tv-sub-c")
_PLAIN = _ov(trend=0, gate=0, sig=0, base=0, reg=0)   # 先把幾個疊圖關掉，圖才看得清楚（一個一個怎麼看在「走勢圖的開關」那一支）

# ── 手機尺寸（record.js 的 phone）：網頁在 #ph 這個框裡，圖又在框裡的框，所以自己換算位置 ──
PHONE_INIT = r"""
(() => {
  if (window.top !== window) return;
  const P = window.__p = () => document.getElementById('ph').contentWindow, live = (e) => !!e && e.getClientRects().length > 0;
  window.__pq = (sel, text) => [...P().document.querySelectorAll(sel)].filter((e) => live(e) && (!text || (e.textContent || '').includes(text))).sort((a, b) => a.textContent.length - b.textContent.length)[0] || null;   // 手機畫面裡看得到的
  window.__pc = (sel) => { const f = P().document.querySelector('#xqbGrid [data-xqb-pane="0"] iframe'), d = f && f.contentDocument; return d ? [...d.querySelectorAll(sel)].find(live) || null : null; };   // 第一格圖裡面的
  const R = (e) => { const r = e.getBoundingClientRect(); let q = [r.left, r.top, r.right, r.bottom], w = e.ownerDocument.defaultView; while (w !== window){ const fe = w.frameElement, f = fe.getBoundingClientRect(), k = f.width / fe.offsetWidth; q = [q[0] * k + f.left, q[1] * k + f.top, q[2] * k + f.left, q[3] * k + f.top]; w = w.parent; } return q; };   // 手機那一框放大兩倍，一起換算
  window.__pAt = (e) => { if (!e) return null; const r = R(e); return [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; };
  window.__pBox = (...els) => {   // 給 pick 用：好幾個一起框，超出手機畫面的切掉
    const a = els.flat().filter(Boolean).map(R); if (!a.length) return null;
    let p = document.getElementById('tutProxy'); if (!p){ p = document.createElement('div'); p.id = 'tutProxy'; document.body.appendChild(p); }
    const l = Math.max(14, Math.min(...a.map((r) => r[0]))), t = Math.max(14, Math.min(...a.map((r) => r[1]))), q = Math.min(766, Math.max(...a.map((r) => r[2]))), b = Math.min(1314, Math.max(...a.map((r) => r[3])));
    Object.assign(p.style, { position: 'fixed', pointerEvents: 'none', left: l + 'px', top: t + 'px', width: (q - l) + 'px', height: (b - t) + 'px' }); return p;
  };
  window.__pMark = (...els) => {   // 旁白講到一半才框（滑下去、按下去以後）；不給＝把紅框拿掉
    let b = document.getElementById('tutBox'); const p = els.length ? window.__pBox(...els) : null; if (!p){ if (b) b.remove(); return; }
    if (!b){ b = document.createElement('div'); b.id = 'tutBox'; document.body.appendChild(b); }
    const r = p.getBoundingClientRect(); Object.assign(b.style, { left: r.left - 10 + 'px', top: r.top - 10 + 'px', width: r.width + 20 + 'px', height: r.height + 20 + 'px' });
  };
  window.__pNap = (ms) => new Promise((ok) => setTimeout(ok, ms));
  window.__pHome = async () => { for (let i = 0; i < 120; i++){ let ok = false; try { ok = P().document.readyState === 'complete' && P().eval('typeof lastData !== "undefined" && !!lastData && !!lastData.groups && !lastData.mock'); } catch (_){} if (ok) break; await window.__pNap(500); } await window.__pNap(2500); };   // 等手機那一頁有資料
  window.__pChart = async () => { for (let i = 0; i < 80; i++){ let ok = false; try { const w = P().document.querySelector('#xqbGrid [data-xqb-pane="0"] iframe').contentWindow; ok = w.eval('(currentChart.bars || []).length > 0 && !currentChart.loadingToken'); } catch (_){} if (ok) break; await window.__pNap(400); } await window.__pNap(2500); };
  // 個股頁（下面有週期列的那一頁）裡面的圖：__pf 找圖裡的元素、__pTrend 等走勢圖有資料、__pOn 圖裡某一點（左上角算起的比例）
  const F = () => { const f = P().document.getElementById('msFrame'); return f && f.contentDocument; };
  window.__pf = (sel, text) => { const d = F(); return d ? [...d.querySelectorAll(sel)].find((e) => live(e) && (!text || (e.textContent || '').includes(text))) || null : null; };
  window.__pReady = async (win, test) => { for (let i = 0; i < 100; i++){ let ok = false; try { ok = win().eval(test); } catch (_){} if (ok) break; await window.__pNap(400); } await window.__pNap(2500); };
  window.__pTrend = (win) => window.__pReady(win || (() => P().document.getElementById('msFrame').contentWindow), 'tvOn() && !!tvState.daily && !!tvState.ov && tvState.ov.st !== "load" && !!tvState.m && tvState.m.bars.length > 200');
  window.__pOn = (e, fx, fy) => { const r = R(e); return [r[0] + (r[2] - r[0]) * fx, r[1] + (r[3] - r[1]) * fy]; };
  window.__pList = (s, k) => {   // 手機系統自己跳出來的選單錄不到：照同一份選項畫一個，選好再真的換過去（__pGo）
    let d = document.getElementById('tutSel'); if (d) d.remove(); if (!s) return;
    const r = R(s); d = document.createElement('div'); d.id = 'tutSel';
    Object.assign(d.style, { position: 'fixed', zIndex: 2147483001, left: r[0] + 'px', top: (r[3] + 8) + 'px', minWidth: (r[2] - r[0] + 40) + 'px', background: '#fff', color: '#111', borderRadius: '20px', overflow: 'hidden', boxShadow: '0 12px 40px rgba(0,0,0,.5)', font: '600 34px/76px "Noto Sans CJK TC","Noto Sans TC",sans-serif' });
    [...s.options].forEach((o, i) => { const e = document.createElement('div'); e.textContent = (i === k ? '✓ ' : '　') + o.textContent; e.style.cssText = 'padding:0 26px;border-top:' + (i ? 1 : 0) + 'px solid #d1d5db;'; if (i === k) e.style.background = '#dbeafe'; e.dataset.i = i; d.appendChild(e); });
    document.body.appendChild(d);
  };
  window.__pGo = (s, k) => { window.__pList(null); s.value = s.options[k].value; s.dispatchEvent(new (s.ownerDocument.defaultView.Event)('change', { bubbles: true })); };
  window.__pSlide = (el, to, ms) => { const a = el.scrollTop, n = Math.max(1, Math.round(ms / 25)); let i = 0; const step = () => { i += 1; const k = i / n; el.scrollTop = a + (to - a) * k * k * (3 - 2 * k); if (i < n) setTimeout(step, 25); }; step(); };   // 慢慢滑
  // 手機側過來：tilt＝圖已經轉 90 度，把整支手機轉過去（看到的就是正的）；side＝手機自己橫過來（畫面真的變寬）
  window.__pTurn = (how) => {
    const e = document.getElementById('ph'); e.style.transition = how === 'side' || !how ? 'none' : 'transform .9s ease';
    const frame = how ? { outline: '16px solid #cbd5e1', borderRadius: '6px' } : { outline: '', borderRadius: '' };
    Object.assign(e.style, frame, how === 'side' ? { width: '664px', height: '390px', left: '58px', top: '469px', transform: 'scale(1.11)' } : { width: '', height: '', left: '', top: '', transform: how === 'tilt' ? 'rotate(-90deg) scale(1.11)' : '' });
  };
})();
"""
_PHONE_CFG = "{ layout: '2x1', active: 0, panes: " + _PANES + " }"
_ZOOM, _DIR = "__pq('#xqbGrid [data-xqb-max=\"0\"]')", "__pq('#xqbGrid [data-xqb-dir=\"0\"]')"
_BD = "__p().document.getElementById('xqBoard')"

PHONE = {
    "key": "board-phone", "title": "手機看盤版面：放大到整個螢幕、切橫向", "section": TREND, "tab": None, "phone": True, "init": PHONE_INIT + _init(_PHONE_CFG),
    "scenes": [
        {"say": "手機也能開看盤版面，把K線圖放大到整個螢幕。先按最下面的更多。", "cap": "手機最下面 → 更多",
         "pick": "__pBox(__pq('#mNav button', '更多'))", "settle": 1500,
         "mouse": [["wait", 3600], ["tap", "__pAt(__pq('#mNav button', '更多'))"], ["wait", 300]]},
        {"say": "看盤版面放在舊版裡面，所以按這一列，切回舊版版面。", "cap": "切回舊版版面",
         "pick": "__pBox(__pq('[data-mact=\"classic\"]'))", "settle": 900},
        {"say": "回到舊版首頁，往下滑一點，找到紅色的看盤版面，按下去。", "cap": "往下滑 → 紅色「看盤版面」",
         "eval": "(async () => { __pq('[data-mact=\"classic\"]').click(); await __pNap(2500); await __pHome(); __p().scrollTo(0, 0); })()", "settle": 1200,
         "mouse": [["wait", 900], ["js", "(() => { const d = __p().document, b = d.getElementById('xqBoardBtn'), y = b.getBoundingClientRect().top + __p().scrollY - 190; __pSlide(d.scrollingElement, y, 2200); })()"], ["wait", 3300], ["js", "__pMark(__pq('#xqBoardBtn'))"], ["wait", 900]]},
        {"say": "打開以後，最上面可以選版面。這裡選二乘一，左邊是K線，右邊是走勢。圖在下面，手指往上推，就看得到。", "cap": "手指往上推，圖在下面",
         "eval": "(async () => { __pq('#xqBoardBtn').click(); await __pNap(4000); await __pChart(); await __pNap(4000); " + _BD + ".scrollTop = 0; })()", "settle": 1200,
         "pick": "__pBox([...__p().document.querySelectorAll('#xqBoard [data-xqb-layout]')])",
         "mouse": [["wait", 5200], ["js", "__pMark(); __pSlide(" + _BD + ", 9999, 2000)"], ["wait", 2300], ["js", "__pMark(__pq('#xqbGrid'))"]]},
        {"say": "每一格上面，都有一顆藍色的放大。按下去，這張圖就佔滿整個手機畫面。", "cap": "⛶ 放大：佔滿整個手機畫面",
         "pick": "__pBox(" + _ZOOM + ")", "settle": 1200,
         "mouse": [["wait", 3300], ["shot"], ["tap", "__pAt(" + _ZOOM + ")"], ["js", "__pMark()"], ["wait", 500]]},
        {"say": "放大以後，一樣可以換週期，例如按日，就變成日線。上面打代號可以換股票，鉛筆那顆是畫線。", "cap": "換週期、打代號、畫線都在",
         "pick": "__pBox(__pq('#xqbGrid .xqb-pane.xqb-max .xqb-ph'), __pc('#chartTabs'))", "settle": 1200,
         "mouse": [["wait", 2400], ["tap", "__pAt(__pc('#chartTabs .chart-tab[data-tf=\"daily\"]'))"], ["wait", 1200]]},
        {"say": "旁邊多了一顆綠色的橫向。按下去，圖就轉成橫的。把手機側過來看，圖比較寬，看得比較清楚。", "cap": "↻ 橫向：手機側過來看",
         "pick": "__pBox(" + _DIR + ")", "settle": 1200,
         "mouse": [["wait", 2300], ["tap", "__pAt(" + _DIR + ")"], ["js", "__pMark()"], ["wait", 1700], ["shot"], ["js", "__pTurn('tilt')"], ["wait", 1200]]},
        {"say": "橫向只留K線和成交量，打代號、畫線先收起來。按直向，就轉回直的，那些也回來了。", "cap": "↺ 直向：轉回直的",
         "eval": "__pTurn(null)", "pick": "__pBox(" + _DIR + ")", "settle": 1500,
         "mouse": [["wait", 5200], ["shot"], ["tap", "__pAt(" + _DIR + ")"], ["js", "__pMark()"], ["wait", 700]]},
        {"say": "手機沒有鎖定方向的話更簡單，放大以後直接把手機橫過來，圖就會自己鋪滿，不用按橫向。", "cap": "手機橫過來，圖自己鋪滿",
         "settle": 900,
         "mouse": [["wait", 2600], ["js", "__pTurn('side')"], ["wait", 1200]]},
        {"say": "看完按縮回，就回到看盤版面，停在剛剛滑到的地方。按手機的上一頁也可以。", "cap": "↙ 縮回：回到看盤版面",
         "eval": "(async () => { __pTurn(null); await __pNap(1500); })()", "pick": "__pBox(" + _ZOOM + ")", "settle": 900,
         "mouse": [["wait", 1800], ["shot"], ["tap", "__pAt(" + _ZOOM + ")"], ["js", "__pMark()"], ["wait", 700]]},
        {"say": "想回到新版畫面，先關掉看盤版面，再按首頁最上面這一條，切換新版看盤。", "cap": "回新版：首頁最上面那一條",
         "eval": "(async () => { __p().eval('closeXqBoard()'); await __pNap(1200); __p().scrollTo(0, 0); await __pNap(500); })()", "pick": "__pBox(__pq('#mClassicBar'))", "settle": 900},
    ],
}

# ── 手機的走勢圖（2026-12-31）：個股頁＝#msFrame 裡的圖（__pf），看盤版面＝第一格（__pc） ──
def _pov(**kw):
    """手機個股頁那張走勢圖的開關（跟按那顆鈕一樣）"""
    return "; ".join(f"__p().document.getElementById('msFrame').contentWindow.tvOvSet('{k}', {v})" for k, v in kw.items())


_MT = "__pq('#msPer [data-mtf=\"mtrend\"]')"
_REGS = "__pf('#tvOvBar [data-ov-sel=\"regN\"]')"
_PCV = "__pf('#tvCanvas')"
_LAYER = "__pf('#tvOvBar [data-ov-more]')"
_LANDX = "__pq('#msLandX')"
_PANE0 = "(() => __p().document.querySelector('#xqbGrid [data-xqb-pane=\"0\"] iframe').contentWindow)"
PHONE_TREND = {
    "key": "trend-phone", "title": "手機、iPad：走勢圖和迴歸通道", "section": TREND, "tab": None, "phone": True, "init": PHONE_INIT + _init(_PHONE_CFG.replace("'2330', name: '台積電'", "'2313', name: '華通'")),
    "scenes": [
        {"say": "手機也能看走勢圖。點一檔股票，再按最下面那一排的走勢。", "cap": "點股票 → 最下面「走勢」",
         "eval": "(async () => { __p().eval(\"mOpenStock('2313', '華通', 'm5')\"); await __pReady(() => __p().document.getElementById('msFrame').contentWindow, '(currentChart.bars || []).length > 0 && !currentChart.loadingToken'); })()", "settle": 1500,
         "pick": "__pBox(" + _MT + ")",
         "mouse": [["wait", 3200], ["shot"], ["js", "__pMark()"], ["tap", "__pAt(" + _MT + ")"], ["js", "__pTrend()"]]},
        {"say": "圖上面有一排鈕，藍色的是打開的。想看大一點，按右上角的全螢幕。", "cap": "藍色＝打開。想看大：「全螢幕」",
         "eval": "__pTrend()", "pick": "__pBox(__pf('#tvOvBar'))", "settle": 1200,
         "mouse": [["wait", 3300], ["js", "__pMark(__pq('#msFullTop'))"], ["shot"], ["wait", 1300], ["js", "__pMark()"], ["tap", "__pAt(__pq('#msFullTop'))"], ["wait", 400]]},
        {"say": "按三日，把前兩天接在左邊。三條粉紅色的斜線，是迴歸通道：前兩天是實線，延到今天就變虛線。", "cap": "迴歸通道\n前兩天實線、今天虛線",
         "pick": "__pBox(__pf('#tvOvBar [data-ov-i=\"days\"]'))", "settle": 1500,
         "mouse": [["wait", 900], ["tap", "__pAt(__pf('#tvOvBar [data-ov-days=\"3\"]'))"], ["wait", 1500], ["js", "__pMark(" + _PCV + ")"]]},
        {"say": "碰到上面那條，是比前幾天的走法偏高；碰到下面那條，是偏低。這不是買賣訊號。", "cap": "上面＝偏高、下面＝偏低\n不是買賣訊號",
         "eval": "(async () => { __pf('#tvOvBar [data-ov-days=\"1\"]').click(); await __pNap(1500); })()", "pick": "__pBox(" + _PCV + ")", "settle": 1200},
        {"say": "旁邊可以選，用前一日、二日或三日來畫。按一下迴歸通道就關掉，再按一下又打開。", "cap": "選用前 1、2 或 3 日來畫",
         "pick": "__pBox(__pf('#tvOvBar [data-ov-i=\"reg\"]'))", "settle": 900,
         "mouse": [["wait", 500], ["js", "__pList(" + _REGS + ", 1)"], ["wait", 1500], ["js", "__pList(" + _REGS + ", 2)"], ["shot"], ["wait", 900], ["js", "__pGo(" + _REGS + ", 2)"], ["wait", 1900],
                   ["tap", "__pAt(__pf('#tvOvBar [data-ov=\"reg\"]'))"], ["shot"], ["wait", 900], ["tap", "__pAt(__pf('#tvOvBar [data-ov=\"reg\"]'))"]]},
        {"say": "天燈樓梯是一階一階的線。價格在紅色樓梯上面，線變粉紅色；在藍色樓梯下面，線變深綠色。", "cap": "紅樓梯上面：粉紅線\n藍樓梯下面：深綠線",
         "eval": _pov(regN=2), "pick": "__pBox(__pf('#tvOvBar [data-ov-i=\"stair\"]'))", "settle": 1200,
         "mouse": [["wait", 2300], ["js", "__pMark(" + _PCV + ")"]]},
        {"say": "手指點一下圖，或按著左右滑，會寫那一分鐘的價位，還有通道的上軌、下軌多少錢。", "cap": "手指點一下，或按著左右滑",
         "settle": 900,
         "mouse": [["wait", 300], ["slide", "[__pOn(" + _PCV + ", .4, .62), __pOn(" + _PCV + ", .75, .62), __pOn(" + _PCV + ", .56, .62)]", 2100], ["js", "__pMark(__pf('#tvTip'))"], ["shot"], ["wait", 1600], ["js", "__pMark()"]]},
        {"say": "看完按還原就回來。其他的收在圖層：按下去，從下面出來一塊，每一列點一下開，再點一下關。", "cap": "圖層 ▾：一列一列點開、點關",
         "pick": "__pBox(" + _LANDX + ")", "settle": 900,
         "mouse": [["wait", 900], ["js", "__pMark()"], ["tap", "__pAt(" + _LANDX + ")"], ["wait", 700], ["js", "__pMark(" + _LAYER + ")"], ["shot"], ["wait", 700], ["js", "__pMark()"], ["tap", "__pAt(" + _LAYER + ")"], ["wait", 1700], ["shot"],
                   ["tap", "__pAt(__pf('#tvOvPop [data-ov=\"gate\"]'))"], ["wait", 900], ["shot"], ["tap", "__pAt(__pf('#tvOvPop [data-ov=\"gate\"]'))"]]},
        {"say": "想看前幾天的走勢，選看哪一天。線的顏色和粗細，也在這裡換。按叉叉就收起來。", "cap": "看哪一天、顏色、粗細",
         "pick": "__pBox(__pf('#tvOvPop [data-tvd-day]').closest('.r'))", "settle": 900,
         "mouse": [["wait", 3000], ["js", "__pMark(__pf('#tvOvPop [data-ov-pop=\"col\"]'))"], ["shot"], ["wait", 2200], ["js", "__pMark(__pf('#tvOvPop [data-ov-x]'))"], ["wait", 400], ["js", "__pMark()"], ["tap", "__pAt(__pf('#tvOvPop [data-ov-x]'))"]]},
        {"say": "按橫向，圖就轉成橫的，手機側過來看。手機直接橫著拿也可以，位置會留給圖。", "cap": "「橫向」，或手機直接橫著拿",
         "pick": "__pBox(__pq('#msLandBtn'))", "settle": 900,
         "mouse": [["wait", 700], ["js", "__pMark()"], ["tap", "__pAt(__pq('#msLandBtn'))"], ["wait", 800], ["js", "__pTurn('tilt')"], ["wait", 2400], ["shot"], ["js", _LANDX + ".click()"], ["js", "__pTurn('side')"]]},
        {"say": "看盤版面選二乘一，右邊那格就是走勢圖。iPad 也一樣，而且圖上面直接就有鈕可以按。", "cap": "看盤版面 2×1：右邊＝走勢圖",
         "eval": "(async () => { __pTurn(null); await __pNap(600); __p().eval(\"mStockAct('back')\"); __pq('#mNav button', '更多').click(); await __pNap(900); __pq('[data-mact=\"classic\"]').click(); await __pNap(2500); await __pHome(); __pq('#xqBoardBtn').click(); await __pNap(4000); await __pChart(); await __pNap(4000); " + _BD + ".scrollTop = 9999; })()", "settle": 1200,
         "pick": "__pBox(__pq('#xqbGrid [data-xqb-pane=\"1\"]'))"},
        {"say": "手機的格子小，先按放大，再按走勢，上面就有這排鈕。", "cap": "先按「⛶」放大，再按「走勢」",
         "pick": "__pBox(" + _ZOOM + ")", "settle": 1200,
         "mouse": [["wait", 1200], ["js", "__pMark()"], ["tap", "__pAt(" + _ZOOM + ")"], ["wait", 500], ["js", "__pMark(__pc('#cmTvTab'))"], ["shot"], ["wait", 200], ["js", "__pMark()"], ["tap", "__pAt(__pc('#cmTvTab'))"], ["wait", 600], ["js", "__pMark(__pc('#tvOvBar'))"]]},
        {"say": "在走勢圖上畫線，還有多檔走勢，只有電腦有。通道只是把前幾天的走法往後延，不是預測。", "cap": "走勢圖上畫線、多檔走勢\n只有電腦有",
         "eval": "__pTrend(" + _PANE0 + ")", "settle": 900},
    ],
}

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
            {"say": "小K線想看大一點，五檔下面有一條橫條，按住往上拖，小K線就變高。按收起報價、五檔，小K線佔滿整個右邊；再按一次就回來。多檔走勢每一格都有，各調各的。",
             "cap": "橫條上下拖；「▲ 收起報價、五檔」",
             "eval": _one('[data-tv-low="k"]') + ".click()",
             "mouse": [["wait", 1500], ["move", _at("#tvVsG", 0.5, 0.5), 12], ["wait", 300], ["down"], ["move", _at("#tvVsG", 0.5, -7), 45], ["shot"], ["up"], ["wait", 2200], ["move", _at("#tvVsB", 0.5, 0.5), 12], ["down"], ["up"], ["wait", 2600], ["move", _at("#tvVsB", 0.5, 0.5), 12], ["down"], ["up"], ["wait", 1200], ["move", _at("#tvVsG", 0.5, 0.5), 12], ["dbl"]],
             "pick": _all("#tvTop, #tvVs, #tvLow, #tvLowTabs"), "settle": 900},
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
             "eval": _steps(CLOSE_ALL, "openStockChart('2313', '華通', 'm5')", 9000, "document.querySelector('#xqbGrid [data-xqb-max=\"0\"]').click()", 1500,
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
            {"say": "迴歸通道是三條斜線，拿前幾天的走勢，照同樣的斜度，用虛線延伸到今天。可以選一、二、三天，不是預測。",
             "cap": "迴歸通道：前 1／2／3 日的走勢延伸到今天",
             "eval": _ov(sig=0, reg=1, regN=1), "settle": 1500,
             "mouse": [["wait", 6000], ["js", _ov(regN=2)], ["wait", 1200], ["js", _ov(regN=3)]],
             "pick": _ovbtn("reg")},
            {"say": "天燈樓梯，電腦要自己打開。紅色一階一階是多方的防守線，藍色是空方的壓力線。",
             "cap": "天燈樓梯：紅＝多方防守線、藍＝空方壓力線",
             "eval": _ov(reg=0, stair=1), "settle": 1500,
             "mouse": [["move", _at("#tvCanvas", 0.5, 0.35), 14], ["wait", 500], ["wheel", -220, 4], ["shot"], ["wait", 6000], ["dbl"]],
             "pick": _all('#tvOvBar [data-ov-i=\"stair\"], #tvCvWrap')},
            {"say": "按顏色，可以換白底，每一種線的顏色和粗細也能改。",
             "cap": "顏色：黑底／白底、每種線的顏色和粗細", "capTop": True,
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
             "cap": "⚙均線：天燈樓梯、大龍門可開關、換顏色", "capTop": True,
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
            {"say": "國際指數也可以。回到首頁，點國際行情那一排的日經或道瓊，再按二乘一，一樣左邊K線、右邊走勢。韓國、恒生、那斯達克、費半、美債殖利率和國際期貨都有。",
             "cap": "首頁點日經、道瓊，再按 2×1：右邊走勢圖",
             "eval": _steps("closeXqBoard()", 900, "document.getElementById('mkN225').click()", 2500, "document.querySelector('#xqBoard [data-xqb-layout=\"2x1\"]').click()"), "settle": 9000,
             "pick": "document.querySelector('#xqbGrid')"},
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
    {
        "key": "trend-days", "title": "走勢圖：看前幾天、台指期全盤、副圖畫線", "section": TREND, "tab": None, "vp": [1440, 810],
        "init": _init(_CFG) + " try { if (!localStorage.getItem('tvSplit')) localStorage.setItem('tvSplit', '0.36'); } catch (_) {}" + _LIST_JS,
        "scenes": [
            {"say": "走勢圖平常看今天。想看前幾天，上面這排，當日、三日的右邊，有一個日期下拉。手機、iPad 沒看到的話，按圖層，選看哪一天。",
             "cap": "「當日｜3日」右邊選日期；手機、iPad 也可以按「圖層 ▾」",
             "eval": _steps(CLOSE_ALL, "openStockChart('2313', '華通', 'm5')", 9000, "document.querySelector('#xqbGrid [data-xqb-max=\"0\"]').click()", 1500,
                            _one("#cmTvTab") + ".click()", 1500, _tvReady(), 3000, _PLAIN + "; " + _ov(sub="'dir'"), 1500), "settle": 1500,
             "pick": _ovbtn("days", "day")},
            {"say": "點開來，個股可以挑前二十個交易日。選好，就換成那一天的走勢，昨收、最高最低、總量，也都是那一天的。",
             "cap": "個股：可以挑前 20 個交易日",
             "mouse": [["wait", 1200], *_choose(2), ["wait", 400]],
             "pick": _ovbtn("day"), "settle": 900},
            {"say": "以前的日子用五分K來畫，比今天粗一點，圖的下面會寫是哪一天。右邊的五檔和小K線，還是現在的。",
             "cap": "以前的日子用 5 分K 畫；右邊的五檔還是現在的",
             "pick": _all("#tvNote"), "settle": 900},
            {"say": "再按三日，左邊接的是那一天的前兩天。換一檔股票，就自動回到今天。",
             "cap": "3日：接那天的前兩天；換股票＝回到今天",
             "mouse": [["wait", 900], ["move", _one('[data-ov-days=\"3\"]'), 12], ["down"], ["up"], ["shot"], ["wait", 4200], ["js", _type(0, "2603")], ["wait", 2500]],
             "pick": _all("#tvOvBar, #tvCvWrap"), "settle": 900},
            {"say": "台指期多一組單盤、全盤，微型台指、股票期貨也有。單盤，只看日盤，或只看夜盤。",
             "cap": "台指期：單盤＝只看日盤或夜盤",
             "eval": _steps(_ov(days=1, ses="'one'"), "xqbSetPane(0, 'IDX_TXF', '台指期近月')", 9000, _tvReady(), 3000), "settle": 1500,
             "pick": _ovbtn("ses")},
            {"say": "按全盤，前一晚十五點開始的夜盤，會接到今天的日盤，算同一個交易日。日期也能挑，大約三到五天。",
             "cap": "全盤：前一晚 15:00 的夜盤，接到今天 13:45",
             "mouse": [["wait", 900], ["move", _one('[data-ov-ses=\"full\"]'), 12], ["down"], ["up"], ["wait", 600]],
             "pick": _all("#tvCvWrap"), "settle": 900},
            {"say": "用滾輪放大，或左右拖過以後，圖上會多一顆重設，按一下，回到整張圖。",
             "cap": "放大、拖過以後：按「↺ 重設」回到整張圖",
             "mouse": [["move", _at("#tvCanvas", 0.55, 0.45), 12], ["wheel", -220, 5], ["wait", 2200], ["move", _one("#tvdRst"), 22], ["shot"], ["wait", 1500], ["down"], ["up"], ["wait", 300]],
             "pick": _all("#tvCvWrap"), "settle": 900},
            {"say": "再看成交價的顏色。先打開天燈樓梯：紅色是多方防守線，藍色是空方壓力線。這裡換成白底，比較好認。",
             "cap": "打開「天燈樓梯」，成交價就會分顏色",
             "eval": _steps(_ov(ses="'one'", th="'wh'", stair=1, sub="'amt'"), _code("2313")), "settle": 1500,
             "pick": _ovbtn("stair")},
            {"say": "成交價在紅樓梯上面，是粉紅色；在藍樓梯下面，是深綠色；都不是，就維持原本的顏色，白底是藍色，黑底是黃色。",
             "cap": "紅樓梯上面粉紅、藍樓梯下面深綠、其他原色",
             "pick": _all("#tvCvWrap"), "settle": 900},
            {"say": "下面主力累計這種副圖，也能畫線。按畫線，選趨勢線，直接在副圖上按住拖一段。",
             "cap": "副圖上也能畫線：選一種，按住拖一段",
             "eval": _steps(_one("#tvDrawBtn") + ".click()", 800, _CDP + "?.querySelector('[data-cd-tool=\"trend\"]')?.click()"), "settle": 900,
             "mouse": [["wait", 3200], ["move", _at("#tvSubs .tv-sub-c", 0.2, 0.75), 14], ["down"], ["move", _at("#tvSubs .tv-sub-c", 0.62, 0.3), 40], ["up"], ["wait", 200], ["shot"]],
             "pick": "[" + _CDP + ", ..." + _all("#tvSubs") + "].filter(Boolean)", "capTop": True},
            {"say": "線記在這一種副圖上，換成別種就看不到，換回來又有。這些只是幫你看走勢，不是買賣指令。",
             "cap": "線記在那一種副圖上，換回來又有",
             "eval": _one("#tvDrawBtn") + ".click()", "settle": 1200,
             "mouse": [["wait", 1500], ["js", _ov(sub="'lot'")], ["wait", 2200], ["js", _ov(sub="'amt'")], ["wait", 300]],
             "pick": _all("#tvSubs")},
        ],
    },
    PHONE,
    PHONE_TREND,
]
