"""K 線圖三支影片（布林版／蔡老師版／RSI 版和綜合版）。

在電腦寬度的首頁搜尋股票，K 線圖是開在「看盤版面 1×1」的 iframe（#xqbGrid iframe），不是浮動視窗，
videos.py 用的 __tutIn／__tutBoxIn 只找浮動視窗，所以這裡用 init 自己放一組小函式（都是 __c 開頭）：
  __cOpen(代號)  搜尋開圖 → 放大這一格 → 切日線
  __cIn(選擇器, 字)  圖裡看得到的元素（點它用、滑鼠移過去用）
  __cEl(選擇器…)  給 pick 用：依序找，第一個看得到的；__cEls 是全部一起框
  __cPlot(左, 上, 右, 下)  主圖裡的一塊（0～1 的比例）；__cPx 是像素
  __cEv(種類)  畫面上最近一個記號在第幾根（找不到回 null）；__cNear／__cAt 把那幾根換成紅框／滑鼠位置
記號有沒有出現要看當天的 K 棒，所以每一段都有備用的框法（|| 後面）。
"""

CHART = "K線圖"
VP = [1440, 810]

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
  window.__cOpen = (code) => {
    const i = document.getElementById('stockSearchInput'); i.value = code; document.getElementById('stockSearchGoBtn').click();
    let k = 0;   // 圖還沒畫好就再等一下（最多約 10 秒），畫好才放大、切日線
    const go = () => { const t = __cIn('#chartTabs .chart-tab[data-tf="daily"]'); if (!(t && __cG()) && ++k < 20){ setTimeout(go, 400); return; } __cMax(); if (t) t.click(); };
    setTimeout(go, 2500);
  };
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
            {"say": "在左上角的搜尋框，打股票代號，例如二三三零台積電，按放大鏡，就會打開K線圖。", "cap": "左上角打 2330 → 放大鏡 → K 線圖",
             "eval": CLOSE_ALL, "target": SEARCH, "settle": 1200},
            {"say": "先按這一格右上角的放大，再切到日線。紫色按鈕寫的是現在這一版，電腦一打開是樓梯版。", "cap": "⛶ 放大 → 日線；紫色按鈕＝現在哪一版",
             "eval": OPEN, "pick": "__cEl('#chartTabs', '#maLegend')", "settle": 12000},
            {"say": "按紫色按鈕打開選單，選布林版。", "cap": "選「布林版」",
             "clickPick": VER_BTN, "pick": MENU, "settle": 1200},
            {"say": "兩條深藍線是上軌和下軌，中間的藍線是中軌，也就是二十根均線。上下軌就是中軌加減兩倍標準差，漲跌越大，軌道越寬。", "cap": "上軌、中軌（20 根均線）、下軌",
             "clickPick": "__cIn('#xqCtxMenu button', '布林版') || __cVer(4)", "settle": 7000, "pick": "__cBand(70) || __cPlot(0.45, 0.05, 1, 0.95)"},
            {"say": "軌道會變色。土黃色是收縮，軌道很窄，在醞釀。紅色是往上擴張，叫急漲區；綠色是往下擴張，叫急跌區。現在是哪一種，圖上面這裡也會寫。", "cap": "土黃＝收縮、紅＝急漲區、綠＝急跌區",
             "pick": "__cEl('#regStrip .rg-bb', '#regStrip')"},
            {"say": "收縮以後，第一次碰到上軌，上下軌又一起張開，會寫擠壓突破。後面三根，軌道繼續張開寫開，縮回去寫縮。", "cap": "①擠壓突破↑，後面 3 根寫「開」或「縮」",
             "pick": "__cNear('sq', 1, 4, 60, 60) || __cBand(70) || __cPlot(0.45, 0.05, 1, 0.95)"},
            {"say": "收縮後碰到軌道，兩軌卻沒有一起張開，寫假突破；收盤站出軌道，量卻不到前二十根平均的八成，寫無量突破，都要小心。滑鼠移到那根K棒，左上角會寫原因。", "cap": "假突破？無量突破？滑鼠移過去看原因",
             "hover": "__cAt(__cEv('fake')) || __cAt(__cEv('sq')) || __cIn('#klineCanvas')", "pick": "__cEl('#kitHoverTipBox', '#klineCanvas')"},
            {"say": "上面這排是多週期燈號，從一分鐘到週線。紅色是在中軌上面，綠色是在中軌下面，箭頭是中軌的方向。大週期看方向，小週期找進場，只當參考。", "cap": "紅＝中軌上、綠＝中軌下、箭頭＝中軌方向",
             "hover": "__cIn('#regStrip .mtf-row') || __cIn('#regStrip')", "pick": "__cEl('#regStrip .mtf-row', '#regStrip')"},
            {"say": "最左邊的大字寫趨勢盤還是震盪盤。圖最下面這條橫條，是每一根當時的盤別：紅色多頭趨勢，綠色空頭趨勢，灰色震盪。", "cap": "底部橫條：紅＝多頭、綠＝空頭、灰＝震盪",
             "pick": "__cFloor() || __cEl('#regStrip .rg-pill', '#regStrip')"},
            {"say": "右邊的框，寫關鍵點和參考停損的價位。參考停損是還沒進場時先算給你看的，日線用最近十五天的最低點或最高點，每天跟著移。", "cap": "右邊：關鍵點、參考停損（最近 15 天高低點）",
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
             "eval": OPEN, "pick": "__cEl('.kit-ver-btn', '#chartTabs')", "settle": 12000},
            {"say": "選單裡有六個版本，打勾的是現在這一版。這裡選蔡老師版。", "cap": "選「蔡老師版」",
             "clickPick": VER_BTN, "pick": MENU, "settle": 1200},
            {"say": "先看紅藍色的階梯線，叫天燈線。收盤站上前十三根最高價，翻成紅線；跌破前十三根最低價，翻成藍線。", "cap": "天燈線：站上前 13 根最高翻紅、跌破最低翻藍",
             "clickPick": "__cIn('#xqCtxMenu button', '蔡老師版') || __cVer(2)", "pick": "__cPlot(0.02, 0.02, 0.98, 0.98)", "settle": 7000},
            {"say": "紅線上的紅圈燈是天燈，代表收盤創這一波新高；藍線上的藍圈燈是地燈，代表收盤創這一波新低。圈裡是向上箭頭，表示剛翻多；向下箭頭，表示剛翻空。", "cap": "紅「燈」＝天燈、藍「燈」＝地燈、↑翻多 ↓翻空",
             "pick": "__cNear('lamp', 5, 5, 24, 60) || __cPlot(0.3, 0.02, 0.98, 0.98)"},
            {"say": "整條粗的直線，紅色是長線翻多，或隔很久第一次亮天燈；綠色是長線翻空，或隔很久第一次亮地燈。長線看的是前五十五根的新高、新低。", "cap": "粗直線：紅＝長線翻多、綠＝長線翻空",
             "pick": "__cVert(__cEv('line'), 14) || __cPlot(0.02, 0.02, 0.98, 0.98)"},
            {"say": "K棒旁邊的圈圈：爆，是帶量衝出去，紅的往上、藍的往下。五，是收盤突破前五根最高，或跌破前五根最低。另外B是站上波段壓力，S是跌破波段支撐。", "cap": "爆＝帶量衝出、5＝突破前 5 根高低、B／S",
             "pick": "__cNear('ring', 4, 4, 40, 40) || __cPlot(0.3, 0.02, 0.98, 0.98)"},
            {"say": "最上面八排小點，一排看一個條件。上面四排是站上布林上緣，偏強；下面四排是跌破布林下緣，偏弱。用的是二十根和兩百四十根的布林。", "cap": "最上面 8 排點：上 4 排偏強、下 4 排偏弱",
             "pick": "(() => { const o = __cG(); return o ? __cPx(o.g.padLeft, o.g.padTop, o.g.padLeft + o.g.plotW, o.g.padTop + 8 * (o.W.KIT_TOPDOT_GAP || 10) + 4) : null; })() || __cPlot(0, 0, 1, 0.25)"},
            {"say": "其他的線：直條紋是雲帶，粉紅偏多、淺藍偏空；天燈線下面長長的黃色直條叫大龍門，表示短、中、長的布林上緣都衝出去了，很強；水藍色的就是反過來，很弱。", "cap": "雲帶：粉紅多、淺藍空；黃柱、藍柱＝大龍門",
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
             "eval": OPEN, "pick": "__cEl('.kit-ver-btn', '#chartTabs')", "settle": 12000},
            {"say": "先選RSI版。RSI是看漲跌力道的數字，零到一百，五十是中間：五十以上偏多，五十以下偏空。", "cap": "RSI：50 以上偏多、50 以下偏空",
             "clickPick": VER_BTN, "pick": MENU, "settle": 1200},
            {"say": "圖最上面有九顆燈，從一分鐘到月線。紅色是RSI在五十以上，綠色是五十以下，後面寫幾個多、幾個空。", "cap": "9 顆燈：1 分～月，紅＝50 以上、綠＝50 以下",
             "clickPick": "__cIn('#xqCtxMenu button', 'RSI版') || __cVer(3)", "settle": 8000,
             "pick": "(() => { const o = __cG(); return o ? __cPx(o.g.padLeft, o.g.padTop, o.g.padLeft + Math.min(o.g.plotW, 700), o.g.padTop + 21) : null; })() || __cPlot(0, 0, 0.7, 0.1)"},
            {"say": "藍線是五十根均線，棕線是兩百根。價格在棕線上面、藍線往上，算多頭；RSI拉回五十附近再轉上，會標五十中軸進多。空頭就反過來。", "cap": "50 中軸進多：多頭時 RSI 回到 50 再轉上",
             "pick": "__cNear('mid50', 6, 6, 50, 50) || __cPlot(0.02, 0.1, 0.98, 0.98)"},
            {"say": "大、中、小三個週期的RSI，同時站到五十的同一邊，那根K棒會加框，叫三週期共振；九顆燈有資料的全部同色，會多一顆星，叫全週期共振。", "cap": "加框＝三週期共振；粗框＋★＝全週期共振",
             "pick": "__cNear('reso', 5, 5, 50, 50) || __cPlot(0.02, 0.1, 0.98, 0.98)"},
            {"say": "下面三格就是大、中、小週期的RSI。看日線的時候，是週線、日線和六十分。大週期定方向，小週期抓進場。", "cap": "副圖 3 格：大週期定方向、小週期抓進場",
             "pick": "__cEls('#kitRsi1Block', '#kitRsi2Block', '#kitRsi3Block') || __cPlot(0, 0.8, 1, 1)"},
            {"say": "最下面的決策表，把三個週期、共振、停損和最新訊號寫成文字，右邊是圖例，看不懂的記號來這裡對。", "cap": "決策表：結論用文字寫，右邊有圖例",
             "pick": "__cEl('#kitRsimapBlock', '#kitRsi3Block')"},
            {"say": "再換成綜合版。它把四個版本裡，回測有贏過隨便買的條件放在一起。上面這排綜合燈號，日線有六顆，亮到四顆，圖上會標進。", "cap": "綜合版：日線 6 顆燈，亮 4 顆標「進」",
             "eval": "(() => { const b = " + VER_BTN + "; if (b) b.click(); })()", "clickPick": "__cIn('#xqCtxMenu button', '綜合版') || __cVer(5)",
             "pick": "__cEl('#allScoreStrip')", "settle": 8000},
            {"say": "這排最後面寫出場怎麼看：盤中碰到停損，也就是進場那根往前十根的最低點，或收盤連三根跌破二十根均線，就標出。它只看做多，回測過也不保證以後會賺。", "cap": "出場：碰停損，或收盤破 20 根均線連 3 根",
             "pick": "__cEl('#allScoreStrip .as-exit', '#allScoreStrip')"},
        ],
    },
]
