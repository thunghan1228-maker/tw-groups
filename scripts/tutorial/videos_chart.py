"""K 線圖三支影片（布林版／蔡老師版／RSI 版和綜合版）；下面的 INIT（找元素、框元素、示範畫線的小函式）videos_chartnew.py 也用同一份。

在電腦寬度的首頁搜尋股票，K 線圖是開在「看盤版面 1×1」的 iframe（#xqbGrid iframe），不是浮動視窗，
videos.py 用的 __tutIn／__tutBoxIn 只找浮動視窗，所以這裡用 init 自己放一組小函式（都是 __c 開頭）：
  __cOpen(代號, 不放大, 不切日線)  搜尋開圖 → 放大這一格 → 切日線，等圖畫好才往下（寫在 eval 最後一句，record.js 會等它）
  __cTf('m5')  換分鐘（2026-12-31：分鐘收在 #cmMinBtn 的下拉裡，日、週、月是三顆）；__cRange('3M')  看最近多久
  __cIn(選擇器, 字)  圖裡看得到的元素（點它用、滑鼠移過去用）
  __cEl(選擇器…)  給 pick 用：依序找，第一個看得到的；__cEls 是全部一起框
  __cPlot(左, 上, 右, 下)  主圖裡的一塊（0～1 的比例）；__cPx 是像素
  __cEv(種類)  畫面上最近一個記號在第幾根（找不到回 null）；__cNear／__cAt 把那幾根換成紅框／滑鼠位置
  __cSpan([[種類, 方向]…])  蔡老師版：每一種最近的那一個一起框
  __cRef(種類…)  樓梯版畫面上最近一個記號在第幾根；__cRefBox 把它附近框起來
  __cWhen(做什麼)  字幕換好、旁白開始以後才做（示範動作要讓人看到；前面等畫面的時間會被剪掉）。試拍（片頭只閃一下）就馬上做，拍到的是做完的樣子
  __cDraw(工具, [哪一根, 價位], [哪一根, 價位])  在圖上畫一條；__cTap 點一下
記號有沒有出現要看當天的 K 棒，所以每一段都有備用的框法（|| 後面）。
"""

CHART = "K線圖"
VP = [1600, 900]   # 2026-12-31：1440×810 的格子不到 720 高，樓梯版的標題列（開高低收、狀態標）和範圍鈕會縮成小的，放大一點才看得到

INIT = r"""
(() => {
  if (window.top !== window) return;
  const live = (e) => !!e && e.getClientRects().length > 0;
  const F = window.__cF = () => {
    const a = [...document.querySelectorAll('#xqbGrid iframe, #chartWindows iframe')].filter(live);
    return a.find((f) => f.closest('.xqb-pane.active')) || a[a.length - 1] || null;
  };
  const D = window.__cD = () => { const f = F(); return f ? f.contentDocument : null; };
  window.__cIn = (sel, text) => { const d = D(); return d ? [...d.querySelectorAll(sel)].find((e) => live(e) && (!text || (e.textContent || '').includes(text))) || null : null; };
  window.__cEl = (...sels) => { for (const s of sels){ const e = __cIn(s); if (e) return [e]; } return null; };
  window.__cEls = (...sels) => { const a = sels.map((s) => __cIn(s)).filter(Boolean); return a.length ? a : null; };
  window.__cMax = () => { const b = document.querySelector('#xqbGrid [data-xqb-max="0"]'); if (b && !b.closest('.xqb-pane').classList.contains('xqb-max')) b.click(); };
  window.__cNap = (ms) => new Promise((ok) => setTimeout(ok, ms));
  window.__cOpen = async (code, keep, stay) => {   // 打代號、按放大鏡，等圖畫好（最多約 30 秒，等的時間剪掉）；keep＝不放大，stay＝不切日線
    const i = document.getElementById('stockSearchInput'); i.value = code; document.getElementById('stockSearchGoBtn').click();
    const tab = () => __cIn('#chartTabs .chart-tab[data-tf="daily"]'), ok = (tf) => { const o = __cG(); return !!o && o.cc.bars.length > 0 && !o.cc.loadingToken && (!tf || (o.cc.tfSel || o.cc.tf) === tf); };
    await __cNap(2500); for (let k = 0; k < 50 && !(tab() && ok()); k++) await __cNap(400);
    if (!keep) __cMax(); if (!stay && tab()) tab().click();
    await __cNap(900); for (let k = 0; k < 30 && !ok(stay ? '' : 'daily'); k++) await __cNap(400);
  };
  window.__cRange = (k) => { const b = __cIn('#cmRange [data-rg="' + k + '"]'); if (b) b.click(); };   // 1M、3M、6M、1Y、YTD、ALL
  window.__cOff = () => { const o = __cG(); if (o) o.W.document.getElementById('klineCanvas').dispatchEvent(new o.W.MouseEvent('mouseleave')); };   // 滑鼠離開主圖：提示框收起來、標題列回到最新一根
  window.__cTf = (k) => { const b = __cIn('#cmMinBtn'), d = D(); if (!b) return; b.click(); const m = d.querySelector('#cmMinPop [data-mtf="' + k + '"]'); if (m) m.click(); };
  window.__cVer = (i) => { const d = D(), b = d && d.querySelector('#xqCtxMenu [data-i="' + i + '"]'); return b || null; };
  const G = window.__cG = () => {
    const f = F(); if (!f) return null;
    try {
      const W = f.contentWindow, cc = W.eval('currentChart'), cv = W.document.getElementById('klineCanvas'), g = cc && cc.geom;
      if (!g || !cv || !cc.bars) return null;
      const a = f.getBoundingClientRect(), b = cv.getBoundingClientRect(), n = W.visibleRange(cc.bars.length).count;
      return { W, cc, g, ox: a.left + b.left, oy: a.top + b.top, kx: b.width / g.cssW, ky: b.height / g.cssH,   // kx、ky：畫布放進格子會縮一點點（格子有 4 像素邊），畫的座標要乘這個才是畫面上的位置
        v0: g.vStart, v1: Math.min(cc.bars.length, g.vStart + n) - 1, x: (gi) => g.padLeft + g.plotW * (gi - g.vStart + 0.5) / g.slots };
    } catch (_){ return null; }
  };
  window.__cPx = (x0, y0, x1, y1) => {   // 主圖畫布上的座標 → 外面蓋一個一樣大的透明框
    const o = G(); if (!o || !(x1 > x0) || !(y1 > y0)) return null;
    let p = document.getElementById('tutChartBox');
    if (!p){ p = document.createElement('div'); p.id = 'tutChartBox'; document.body.appendChild(p); }
    Object.assign(p.style, { position: 'fixed', pointerEvents: 'none', left: (o.ox + x0 * o.kx) + 'px', top: (o.oy + y0 * o.ky) + 'px', width: (x1 - x0) * o.kx + 'px', height: (y1 - y0) * o.ky + 'px' });
    return p;
  };
  window.__cPlot = (l, t, r, b) => { const o = G(); if (!o) return __cEl('#klineCanvas'); const g = o.g; return __cPx(g.padLeft + g.plotW * l, g.padTop + g.plotH * t, g.padLeft + g.plotW * r, g.padTop + g.plotH * b); };
  window.__cBars = (a, b, up, dn) => {   // 第 a～b 根 K 棒，上面多留 up、下面多留 dn 像素（放標籤的位置）
    const o = G(); if (!o || a === null || a === undefined) return null;
    const s = Math.max(o.v0, a), e = Math.min(o.v1, b); if (e < s) return null;
    const g = o.g, bs = o.cc.bars.slice(s, e + 1), half = g.plotW / g.slots / 2;
    const y0 = Math.max(g.padTop, g.yAt(Math.max(...bs.map((q) => +q.high))) - up), y1 = Math.min(g.padTop + g.plotH, g.yAt(Math.min(...bs.map((q) => +q.low))) + dn);
    return __cPx(Math.max(g.padLeft, o.x(s) - half), y0, Math.min(g.padLeft + g.plotW, o.x(e) + half), y1);
  };
  window.__cNear = (k, l, r, up, dn) => { const i = __cEv(k); return i === null ? null : __cBars(i - l, i + r, up, dn); };   // 最近一個記號前後幾根
  window.__cAt = (gi) => { const o = G(); if (!o || gi === null || gi === undefined) return null; return [o.ox + o.x(gi) * o.kx, o.oy + o.g.yAt(+o.cc.bars[gi].close) * o.ky]; };
  window.__cBand = (n) => {   // 最近 n 根的布林上軌到下軌
    const o = G(); if (!o) return null;
    try {
      const m = o.W.bbwModel(), g = o.g, a = Math.max(o.v0, o.v1 - n + 1), U = m.U.slice(a, o.v1 + 1).filter((v) => v !== null), L = m.D.slice(a, o.v1 + 1).filter((v) => v !== null);
      return __cPx(o.x(a), Math.max(g.padTop, g.yAt(Math.max(...U)) - 4), Math.min(g.padLeft + g.plotW, o.x(o.v1) + 6), Math.min(g.padTop + g.plotH, g.yAt(Math.min(...L)) + 4));
    } catch (_){ return null; }
  };
  window.__cEv = (k) => {
    const o = G(); if (!o) return null;
    try {
      const W = o.W, inV = (i) => i >= o.v0 && i <= o.v1, last = (a) => { const b = a.filter(inV); return b.length ? Math.max(...b) : null; };
      const scan = (fn) => { for (let i = o.v1; i >= o.v0; i--) if (fn(i)) return i; return null; };
      if (k === 'sq') return last(W.bbwModel().sqb.filter((q) => q.real).map((q) => q.i));
      if (k === 'fake'){ const m = W.bbwModel(); return last(m.sqb.filter((q) => !q.real).map((q) => q.i).concat(m.nov.map((q) => q.i))); }
      if (k === 'reso'){ const r = W.rsiModel().reso; return last(r.fullStart.map((q) => q.i)) ?? last(r.triStart.map((q) => q.i)); }
      if (k === 'mid50') return last(W.rsiModel().ev2.map((q) => q.i));
      const kit = W.chartKitData();
      if (k === 'lamp') return scan((i) => kit.stStep[i] === 1 && kit.tdLamp[i]);
      if (k === 'line') return scan((i) => kit.tdSub && (kit.tdSub.step[i] === 2 || kit.tdSub.first[i]));
      if (k === 'ring'){ const kp = W.kitEff(); return scan((i) => W.kitRingAt(kp, kit, i)); }
    } catch (_){}
    return null;
  };
  window.__cSpan = (list, l, r, up, dn) => {   // 蔡老師版：每一種記號各找最近一個（1 多、-1 空），從最早那個到最晚那個一起框；少一種、離太遠就回 null
    const o = G(); if (!o) return null;
    try {
      const W = o.W, kit = W.chartKitData(), kp = W.kitEff(), at = ([k, d]) => { for (let i = o.v1; i >= o.v0; i--) if ((k === 'lamp' ? (kit.stStep[i] === 1 ? kit.tdLamp[i] : 0) : k === 'boom' ? W.kitBoomAt(kp, kit, i) : kp.five && kit.five ? kit.five[i] : 0) === d) return i; return null; };
      const a = list.map(at); if (a.includes(null)) return null;
      const s = Math.min(...a), e = Math.max(...a); return e - s > 75 ? null : __cBars(s - l, e + r, up, dn);
    } catch (_){ return null; }
  };
  // ── 樓梯版的記號 ──
  window.__cRefAt = (kind, i) => {   // 第 i 根有沒有這種記號（1 多、-1 空、0 沒有）
    const W = F().contentWindow, k = W.chartKitData(), d = W.refData(k), T = k.tdA;
    return ({ flip: () => (T.step[i] === 2 ? T.dir[i] : 0), lamp: () => (T.step[i] === 1 ? T.dir[i] : 0), first: () => d.first[i], gate: () => (k.gold[i] ? 1 : k.crash[i] ? -1 : 0), boom: () => d.boom[i], five: () => d.god5[i] })[kind]() || 0;
  };
  window.__cRef = (kind, dir) => { const o = G(); if (!o) return null; try { for (let i = o.v1; i >= o.v0; i--){ const s = __cRefAt(kind, i); if (s && (!dir || s === dir)) return i; } } catch (_){} return null; };
  window.__cRefBox = (a, b, up, dn) => {   // 第 a～b 根：K 棒和樓梯線都框進去
    const o = G(); if (!o || a === null || b === null || a === undefined || b === undefined) return null;
    const s = Math.max(o.v0, Math.min(a, b)), e = Math.min(o.v1, Math.max(a, b)), g = o.g, half = g.plotW / g.slots / 2, T = o.W.chartKitData().tdA, ys = [];
    for (let i = s; i <= e; i++){ ys.push(g.yAt(+o.cc.bars[i].high), g.yAt(+o.cc.bars[i].low)); if (T && T.line[i] !== null) ys.push(g.yAt(T.line[i])); }
    return __cPx(Math.max(g.padLeft, o.x(s) - half), Math.max(g.padTop, Math.min(...ys) - (up || 0)), Math.min(g.padLeft + g.plotW, o.x(e) + half), Math.min(g.padTop + g.plotH, Math.max(...ys) + (dn || 0)));
  };
  // ── 示範動作 ──
  window.__cDry = false;
  document.addEventListener('DOMContentLoaded', () => { let t0 = 0; new MutationObserver((ms) => ms.forEach((m) => { m.addedNodes.forEach((n) => { if (n.id === 'tutTitle') t0 = Date.now(); }); m.removedNodes.forEach((n) => { if (n.id === 'tutTitle' && t0) window.__cDry = Date.now() - t0 < 1200; }); })).observe(document.body, { childList: true }); });
  window.__cWhen = (fn, ms) => {   // 等字幕換成這一段的
    const cap = () => (document.getElementById('tutCap') || {}).textContent || '', old = cap(), t0 = Date.now();
    const go = () => { if (cap() === old && Date.now() - t0 < 30000){ setTimeout(go, 40); return; } setTimeout(fn, __cDry ? 0 : 900 + (ms || 0)); };
    go();
  };
  const cur = (x, y) => { let c = document.getElementById('tutCur'); if (!c){ c = document.createElement('div'); c.id = 'tutCur'; c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 11-7 1 4 7-3 1-4-7-5 5z" fill="#fff" stroke="#111" stroke-width="1.6"/></svg>'; document.body.appendChild(c); } c.style.transition = 'none'; c.style.left = x + 'px'; c.style.top = y + 'px'; };
  const at = (a) => { const o = G(), f = F().getBoundingClientRect(), x = o.ox - f.left + o.x(a[0]) * o.kx, y = o.oy - f.top + o.g.yAt(a[1]) * o.ky; return { o, x, y, X: f.left + x, Y: f.top + y }; };
  const fire = (type, q, down) => { const W = q.o.W, cv = W.document.getElementById('klineCanvas'); cv.dispatchEvent(new W.PointerEvent(type, { bubbles: true, cancelable: true, view: W, pointerType: 'mouse', pointerId: 1, isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: down ? 1 : 0, clientX: q.x, clientY: q.y })); };
  window.__cTap = (a) => { const q = at(a); cur(q.X, q.Y); fire('pointermove', q); fire('pointerdown', q, 1); fire('pointerup', q); };
  window.__cDrag = (a, b, ms) => new Promise((ok) => {   // 從 a 按住拖到 b（慢慢拖，錄得到）
    const n = __cDry ? 3 : Math.max(8, Math.round((ms || 1300) / 40)), p = at(a), z = at(b), k = (t) => Object.assign({}, p, { x: p.x + (z.x - p.x) * t, y: p.y + (z.y - p.y) * t, X: p.X + (z.X - p.X) * t, Y: p.Y + (z.Y - p.Y) * t });
    cur(p.X, p.Y); fire('pointermove', p); let i = 0;
    const step = () => { i += 1; const q = i < n ? k(i / n) : z; cur(q.X, q.Y); fire('pointermove', q, 1); if (i < n) setTimeout(step, __cDry ? 0 : 40); else { fire('pointerup', q); ok(); } };
    setTimeout(() => { fire('pointerdown', p, 1); step(); }, __cDry ? 0 : 500);
  });
  window.__cTool = (k) => { const b = document.querySelector('.cd-panel-in:not([hidden]) [data-cd-tool="' + k + '"]') || __cIn('.cd-panel [data-cd-tool="' + k + '"]'); if (b) b.click(); return b; };
  window.__cDraw = (k, a, b, ms) => { __cTool(k); return b ? __cDrag(a, b, ms) : Promise.resolve(__cTap(a)); };
  window.__cWipe = () => { const W = F().contentWindow; W.eval('cdw.items = []; cdw.sel = null; cdw.tool = null; cdw.pts = []; cdSave(); cdToolChanged(); chartRedrawSoon(); cdRepaintSoon();'); };
  window.__cUnsel = () => { F().contentWindow.eval('cdw.sel = null; cdToolChanged(); cdRepaintSoon();'); };
  window.__cHiLo = (a, b) => {   // 畫面上第 a～b 成（0～1）那一段的最高、最低那一根：{ hi: [哪一根, 價位], lo: […] }
    const o = G(), n = o.v1 - o.v0, s = Math.round(o.v0 + n * a), e = Math.round(o.v0 + n * b), B = o.cc.bars; let h = s, l = s;
    for (let i = s; i <= e; i++){ if (+B[i].high > +B[h].high) h = i; if (+B[i].low < +B[l].low) l = i; }
    return { hi: [h, +B[h].high], lo: [l, +B[l].low] };
  };
  window.__cVert = (gi, w) => { const o = G(); if (!o || gi === null || gi === undefined) return null; const g = o.g; return __cPx(o.x(gi) - w, g.padTop, o.x(gi) + w, g.padTop + g.plotH); };   // 一整條直的（翻轉直線）
  window.__cFloor = () => { const o = G(); if (!o) return null; const g = o.g; return __cPx(g.padLeft, g.padTop + g.plotH - 7, g.padLeft + g.plotW, g.padTop + g.plotH + 2); };   // 主圖最下面那條紅／灰／綠橫條
  window.__cBadge = () => { const o = G(), r = o && o.cc._badgeRect; return r ? __cPx(r[0], r[1], r[2], r[3]) : __cEl('#cmMrlStatus') || __cPlot(0, 0.88, 0.6, 1); };   // 左下角最小阻力線那一行
  window.__cTags = () => {   // 右邊的關鍵點、停損說明框
    const o = G(), a = o ? (o.cc._mrlBoxes || []).filter((q) => q && q.w > 0) : [];
    return a.length ? __cPx(Math.min(...a.map((q) => q.x)), Math.min(...a.map((q) => q.y)), Math.max(...a.map((q) => q.x + q.w)), Math.max(...a.map((q) => q.y + q.h))) : __cPlot(0.76, 0, 1, 1);
  };
})();
"""

CLOSE_ALL = ("document.querySelectorAll('.chips-modal').forEach((m) => { m.hidden = true; }); try { closeSignalCenter(); } catch (_) {}"
             " try { if (document.body.classList.contains('xqb-open')) closeXqBoard(); } catch (_) {} window.scrollTo(0, 0)")
SEARCH = "header .stock-search-bar"
OPEN = "__cOpen('2330')"
VER_BTN = "__cIn('.kit-ver-btn')"
MENU = "__cEl('#xqCtxMenu', '.kit-ver-btn')"

VIDEOS_CHART = [
    {
        "key": "chart-boll", "title": "K 線圖・布林版", "section": CHART, "tab": None, "page": "/", "vp": VP, "init": INIT,
        "scenes": [
            {"say": "在左上角搜尋框打代號，例如二三三零，按放大鏡，打開K線圖。", "cap": "左上角打 2330 → 放大鏡 → K 線圖",
             "eval": CLOSE_ALL, "target": SEARCH, "settle": 1200},
            {"say": "按右上角的放大，再切到日線。紫色按鈕寫的是現在這一版，電腦一打開是樓梯版。", "cap": "⛶ 放大 → 日線；紫色按鈕＝現在哪一版",
             "eval": OPEN, "pick": "__cEl('#chartTabs', '#maLegend')", "settle": 2500},
            {"say": "按紫色按鈕打開選單，選布林版。", "cap": "選「布林版」",
             "clickPick": VER_BTN, "pick": MENU, "settle": 1200},
            {"say": "兩條深藍線是上軌和下軌，中間的藍線是中軌，也就是二十根均線。上下軌是中軌加減兩倍標準差，漲跌越大，軌道越寬。", "cap": "上軌、中軌（20 根均線）、下軌",
             "clickPick": "__cIn('#xqCtxMenu button', '布林版') || __cVer(4)", "settle": 7000, "pick": "__cBand(70) || __cPlot(0.45, 0.05, 1, 0.95)"},
            {"say": "軌道會變色。土黃色是收縮，在醞釀；紅色是往上擴張，叫急漲區；綠色是往下擴張，叫急跌區；都不是，就是平常區。現在是哪一種，圖上面這裡會寫。", "cap": "土黃＝收縮、紅＝急漲區、綠＝急跌區",
             "pick": "__cEl('#regStrip .rg-bb', '#regStrip')"},
            {"say": "收縮以後，第一次碰到上軌，上下軌又一起張開，會寫擠壓突破。後面三根，繼續張開寫開，縮回去寫縮。", "cap": "①擠壓突破↑，後面 3 根寫「開」或「縮」",
             "pick": "(() => { const i = __cEv('sq'), o = __cG(); return i === null ? null : __cPx(Math.max(o.g.padLeft, o.x(i) - 40), o.g.padTop, Math.min(o.g.padLeft + o.g.plotW, o.x(i) + 280), o.g.yAt(+o.cc.bars[i].low) + 24); })() || __cBand(70) || __cPlot(0.45, 0.05, 1, 0.95)"},
            {"say": "碰到軌道，兩軌卻沒有一起張開，寫假突破；收盤站出軌道，量卻不到前二十根平均的八成，寫無量突破。滑鼠移到那根K棒，左上角會寫原因。", "cap": "假突破？無量突破？滑鼠移過去看原因",
             "hover": "__cAt(__cEv('fake')) || __cAt(__cEv('sq')) || __cIn('#klineCanvas')", "pick": "__cEl('#kitHoverTipBox', '#klineCanvas')"},
            {"say": "這排是多週期燈號，從一分鐘到週線。紅色在中軌上面，綠色在中軌下面，箭頭是中軌的方向。大週期看方向，小週期找進場。", "cap": "紅＝中軌上、綠＝中軌下、箭頭＝中軌方向",
             "hover": "__cIn('#regStrip .mtf-row') || __cIn('#regStrip')", "pick": "__cEl('#regStrip .mtf-row', '#regStrip')"},
            {"say": "圖最下面這條橫條，是每一根當時的盤別：紅色多頭趨勢，綠色空頭趨勢，灰色震盪。左上角的大字，寫現在是哪一種。", "cap": "底部橫條：紅＝多頭、綠＝空頭、灰＝震盪",
             "pick": "__cFloor() || __cEl('#regStrip .rg-pill', '#regStrip')"},
            {"say": "右邊的框，寫關鍵點和參考停損的價位。參考停損是先算給你看的，日線用最近十五天的最低或最高點，每天跟著移。", "cap": "右邊：關鍵點、參考停損（最近 15 天高低點）",
             "pick": "__cTags()"},
            {"say": "左下角這一行，寫現在是做多中、做空中，還是空手，等突破或跌破哪個價位。這些只是符合條件，不是買賣指令。", "cap": "左下角：做多中／做空中／空手",
             "pick": "__cBadge()"},
        ],
    },
    {
        "key": "chart-tsai", "title": "K 線圖・蔡老師版", "section": CHART, "tab": None, "page": "/", "vp": VP, "init": INIT,
        "scenes": [
            {"say": "先在左上角的搜尋框，打二三三零，打開台積電的K線圖。", "cap": "左上角打 2330 → 放大鏡",
             "eval": CLOSE_ALL, "target": SEARCH, "settle": 1200},
            {"say": "放大、切到日線以後，按圖上面這顆紫色按鈕，就能換版本。", "cap": "紫色按鈕：換版本",
             "eval": OPEN, "pick": "__cEl('.kit-ver-btn', '#chartTabs')", "settle": 2500},
            {"say": "選單裡有六個版本，打勾的是現在這一版。這裡選蔡老師版。", "cap": "選「蔡老師版」",
             "clickPick": VER_BTN, "pick": MENU, "settle": 1200},
            {"say": "先看紅藍色的階梯線，叫天燈線。收盤站上前十三根最高價，翻成紅線；跌破前十三根最低價，翻成藍線。", "cap": "天燈線：站上前 13 根最高翻紅、跌破最低翻藍",
             "clickPick": "__cIn('#xqCtxMenu button', '蔡老師版') || __cVer(2)", "pick": "__cPlot(0.02, 0.02, 0.98, 0.98)", "settle": 7000},
            {"say": "紅線上的紅圈燈是天燈，代表收盤創這一波新高；藍線上的藍圈燈是地燈，代表收盤創這一波新低。圈裡是向上箭頭，表示剛翻多；向下箭頭，表示剛翻空。", "cap": "紅「燈」＝天燈、藍「燈」＝地燈、↑翻多 ↓翻空",
             "pick": "__cSpan([['lamp', 1], ['lamp', -1]], 4, 4, 44, 44) || __cNear('lamp', 5, 5, 24, 60) || __cPlot(0.3, 0.02, 0.98, 0.98)"},
            {"say": "整條粗的直線，紅色是長線翻多，或隔很久第一次亮天燈；綠色是長線翻空，或隔很久第一次亮地燈。長線看的是前五十五根的新高、新低。", "cap": "粗直線：紅＝長線翻多、綠＝長線翻空",
             "pick": "__cVert(__cEv('line'), 14) || __cPlot(0.02, 0.02, 0.98, 0.98)"},
            {"say": "K棒旁邊的圈圈：爆，是帶量衝出去，紅的往上、藍的往下。五，是收盤突破前五根最高，或跌破前五根最低，同方向只標第一次。另外B是站上波段壓力，S是跌破波段支撐。", "cap": "爆＝帶量衝出、5＝突破前 5 根高低、B／S",
             "pick": "__cSpan([['boom', 1], ['boom', -1], ['five', 1], ['five', -1]], 3, 4, 44, 66) || __cNear('ring', 4, 4, 40, 40) || __cPlot(0.3, 0.02, 0.98, 0.98)"},
            {"say": "最上面八排小點，一排看一個條件。上面四排是站上布林上緣，偏強；下面四排是跌破布林下緣，偏弱。用的是二十根和兩百四十根的布林。", "cap": "最上面 8 排點：上 4 排偏強、下 4 排偏弱",
             "pick": "(() => { const o = __cG(); return o ? __cPx(o.g.padLeft, o.g.padTop, o.g.padLeft + o.g.plotW, o.g.padTop + 8 * (o.W.KIT_TOPDOT_GAP || 10) + 4) : null; })() || __cPlot(0, 0, 1, 0.25)"},
            {"say": "其他的線：粉紅色、淡綠色那一片是雲帶，粉紅偏多、淡綠偏空；天燈線下面長長的黃色直條叫大龍門，表示短、中、長的布林上緣都衝出去了，很強；水藍色的就是反過來，很弱。", "cap": "雲帶：粉紅多、淡綠空；黃柱、藍柱＝大龍門",
             "pick": "__cPlot(0.02, 0.2, 0.98, 1)"},
            {"say": "下面的副圖，內定是量能柱、階梯防守線和大單淨買力。覺得線太多，按上面的設定，不想看的把勾拿掉。", "cap": "副圖可以換；線太多到 ⚙ 設定關掉",
             "pick": "__cEls('#kitTowerBlock', '#kitTrendBlock', '#forcePanelWrap') || __cEl('[data-kit-settings]')"},
        ],
    },
    {
        "key": "chart-rsi", "title": "K 線圖・RSI 版和綜合版", "section": CHART, "tab": None, "page": "/", "vp": VP, "init": INIT,
        "scenes": [
            {"say": "先在左上角的搜尋框，打二三三零，打開台積電的K線圖。", "cap": "左上角打 2330 → 放大鏡",
             "eval": CLOSE_ALL, "target": SEARCH, "settle": 1200},
            {"say": "放大、切到日線以後，按紫色的版本按鈕。", "cap": "紫色按鈕：換版本",
             "eval": OPEN, "pick": "__cEl('.kit-ver-btn', '#chartTabs')", "settle": 2500},
            {"say": "先選RSI版。RSI是看漲跌力道的數字，零到一百，五十是中間：五十以上偏多，五十以下偏空。", "cap": "RSI：50 以上偏多、50 以下偏空",
             "clickPick": VER_BTN, "pick": MENU, "settle": 1200},
            {"say": "圖最上面有九顆燈，從一分鐘到月線。紅色是RSI在五十以上，綠色是五十以下，後面寫幾個多、幾個空。", "cap": "9 顆燈：1 分～月，紅＝50 以上、綠＝50 以下",
             "clickPick": "__cIn('#xqCtxMenu button', 'RSI版') || __cVer(3)", "settle": 8000,
             "pick": "(() => { const o = __cG(); return o ? __cPx(o.g.padLeft, o.g.padTop, o.g.padLeft + Math.min(o.g.plotW, 700), o.g.padTop + 21) : null; })() || __cPlot(0, 0, 0.7, 0.1)"},
            {"say": "按3M放大來看。藍線是五十根均線，棕線是兩百根。價格在棕線上面、藍線往上，算多頭；RSI拉回五十附近再轉上，標五十中軸進多。空頭反過來，標進空。", "cap": "50 中軸：RSI 回到 50 再轉向，才標進多／進空",
             "eval": "__cRange('3M')", "settle": 2500, "pick": "__cPlot(0.01, 0.01, 0.99, 0.99)"},
            {"say": "大、中、小三個週期的RSI，同時站到五十的同一邊，那根K棒會加框，叫三週期共振；九顆燈有資料的全部同色，會多一顆星，叫全週期共振。", "cap": "加框＝三週期共振；粗框＋★＝全週期共振",
             "pick": "__cNear('reso', 6, 6, 50, 60) || __cPlot(0.02, 0.1, 0.98, 0.98)"},
            {"say": "下面三格就是大、中、小週期的RSI。看日線的時候，是週線、日線和六十分。大週期定方向，小週期抓進場。", "cap": "副圖 3 格：大週期定方向、小週期抓進場",
             "pick": "__cEls('#kitRsi1Block', '#kitRsi2Block', '#kitRsi3Block') || __cPlot(0, 0.8, 1, 1)"},
            {"say": "最下面的決策表，把三個週期、共振、停損和最新訊號寫成文字，右邊是圖例，看不懂的記號來這裡對。", "cap": "決策表：結論用文字寫，右邊有圖例",
             "pick": "__cEl('#kitRsimapBlock', '#kitRsi3Block')"},
            {"say": "再換成綜合版，它把四個版本裡，回測有贏過隨便買的條件放在一起。上面這排綜合燈號，日線有六顆，亮到四顆，圖上會標進。", "cap": "綜合版：日線 6 顆燈，亮 4 顆標「進」",
             "eval": "(async () => { __cRange('1Y'); await __cNap(1200); const b = " + VER_BTN + "; if (b) b.click(); await __cNap(400); })()", "clickPick": "__cIn('#xqCtxMenu button', '綜合版') || __cVer(5)",
             "pick": "[...__cEl('#allScoreStrip'), __cPlot(0, 0, 1, 1)]", "settle": 8000},
            {"say": "下面這行寫停損價。碰到停損，也就是進場那根往前十根的最低點，或收盤連三根跌破二十根均線，圖上就標出。它只看做多，回測過也不保證以後會賺。", "cap": "出場：碰停損，或收盤破 20 根均線連 3 根",
             "pick": "[...__cEl('#allScoreStrip .as-exit', '#allScoreStrip'), __cPlot(0, 0, 1, 1)]"},
        ],
    },
]
