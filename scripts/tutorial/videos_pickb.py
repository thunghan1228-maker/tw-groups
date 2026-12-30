"""選股頁（/pick）右邊條件的影片：強勢股 9 組、弱勢股 9 組、週轉率和竭盡訊號、天燈地燈。

每一組的條件照 build/client_body.html 的 bndDefs、tkrDefs、lmpDefs、bndIsBrk 寫，「看它做什麼用」照 BND_ST 的回測說明；規則改了這裡要一起改。
每支影片開頁前先放一段 JS（init）：window.__sp 是這幾支共用的小工具——
  grp(名稱…)  條件區裡的那一排（框它用）        mark(條件…)  把講到的條件塗黃、加紅邊（重畫也不會掉）
  one(條件…)  點第一個「現在有股票」的條件；都沒有就不動    set([條件…])  直接點這幾個
  side('b'|'s')  切多方、空方                    cols(起, 迄)  名單裡從哪一欄到哪一欄（表頭＋前 6 列）
  fact(字)    左邊股名那一排裡的一格              sub(種類)     左邊 K 線圖下面的那一格副圖
  fig(名稱)   左邊蓋一張示意圖；不給名稱＝拿掉    tip(條件)      把滑鼠說明的原文畫出來（瀏覽器自己跳的那種錄不到），回傳條件＋說明
示意圖是用下面幾個小函式排的 SVG（位階、竭盡、天燈這三個觀念，真實畫面看不出來才用）。
"""
from __future__ import annotations

import json
from html import escape

PICK = "選股頁"
VP = [1440, 810]
RED, GREEN, BLUE, INK, GREY = "#dc2626", "#15803d", "#1d4ed8", "#111827", "#6b7280"

# ---------------------------------------------------------------- 示意圖（寬 700、高 556，剛好蓋在左邊的 K 線圖上，不會被下面的大字蓋到）
FIG_W, FIG_H = 700, 556


def _text(x: float, y: float, s: str, size: int = 18, color: str = INK, anchor: str = "start", bold: bool = True) -> tuple:
    return ("text", x, y, s, size, color, anchor, bold)


def _candle(x: float, o: float, h: float, l: float, c: float, w: float) -> list[tuple]:
    """一根 K 棒（o、h、l、c 都是畫面上的 y，越小越高）：收比開高＝紅、低＝綠。"""
    color = RED if c <= o else GREEN
    return [("line", x, h, x, l, color, 1.6, ""), ("rect", x - w / 2, min(o, c), w, max(abs(o - c), 2), color, 1, "")]


def fig_pos(weak: bool = False) -> list[tuple]:
    """位階：上軌 10、月線 0、下軌 −10；強的一路走到上軌，弱的反過來。"""
    path = [-9, -9.5, -7, -8, -5, -3, -4, -1, 0.5, -0.5, 2, 3.5, 2.5, 4, 6, 5, 6.5, 8, 7.5, 8.5, 8.2, 9]
    if weak:
        path = [-p for p in path]
    y = lambda p: 300 - p * 15  # noqa: E731
    out: list[tuple] = [_text(24, 40, "示意圖：位階＝收盤在布林通道的哪裡", 22),
                        ("rect", 24, y(12), 520, y(8) - y(12), "#fee2e2", 0, ""), ("rect", 24, y(-8), 520, y(-12) - y(-8), "#dcfce7", 0, ""),
                        _text(34, y(12) - 10, "8 以上＝偏強", 18, RED), _text(34, y(-12) + 26, "−8 以下＝偏弱", 18, GREEN),
                        ("line", 24, y(10), 544, y(10), RED, 3, ""), ("line", 24, y(0), 544, y(0), BLUE, 3, "8 6"), ("line", 24, y(-10), 544, y(-10), GREEN, 3, ""),
                        _text(556, y(10) + 7, "上軌＝10", 22, RED), _text(556, y(0) + 7, "月線＝0", 22, BLUE), _text(556, y(-10) + 7, "下軌＝−10", 22, GREEN)]
    last = path[0] + (0.8 if weak else -0.8)
    for i, p in enumerate(path):
        o, c = y(last), y(p)
        out += _candle(44 + i * 22.5, o, min(o, c) - 8, max(o, c) + 8, c, 13)
        last = p
    x, yy = 44 + (len(path) - 1) * 22.5, y(path[-1])
    out += [("circle", x, yy, 13, "none", INK, 3), _text(x + 22, yy + (62 if not weak else -48), f"今天位階 {path[-1]:g}".replace("-", "−"), 20, INK, "end")]
    return out


def fig_tape() -> list[tuple]:
    """竭盡：連續 10 筆以上同方向，後來出現反方向的一筆。"""
    out: list[tuple] = [_text(24, 40, "示意圖：每一格是一筆成交", 22)]
    for key, top, run, stop, title, color, other in (("tutFigA", 66, "賣", "買", "賣盤竭盡（偏多）", GREEN, RED), ("tutFigB", 312, "買", "賣", "買盤竭盡（偏空）", RED, GREEN)):
        g: list[tuple] = [("rect", 14, top, 672, 224, "#f9fafb", 12, "#d1d5db"), _text(34, top + 40, title, 24, other)]
        for i in range(10):
            g += [("rect", 34 + i * 51, top + 66, 45, 45, color, 8, ""), _text(34 + i * 51 + 22.5, top + 97, run, 23, "#ffffff", "middle")]
        g += [("line", 34, top + 128, 538, top + 128, color, 3, ""), ("line", 34, top + 120, 34, top + 128, color, 3, ""), ("line", 538, top + 120, 538, top + 128, color, 3, ""),
              _text(286, top + 160, f"連續 10 筆以上的{run}單", 20, INK, "middle"), _text(286, top + 190, "合計 1,000 萬以上", 20, INK, "middle"),
              ("line", 557, top + 60, 557, top + 200, "#9ca3af", 2, "6 5"),
              ("rect", 594, top + 66, 45, 45, other, 8, ""), _text(616.5, top + 97, stop, 23, "#ffffff", "middle"),
              _text(616.5, top + 144, "出現一筆", 18, INK, "middle"), _text(616.5, top + 168, f"{stop}單，停了", 18, INK, "middle")]
        out.append(("g", key, g))
    return out


def fig_lamp() -> list[tuple]:
    """天燈：今天收盤一次站上前 13、21、34、55 根的最高價。"""
    bars = []   # k＝幾根以前（55→1）：四段各有一個高點，越近的高點越低
    last = 88.0
    for k in range(55, 0, -1):
        peak, at, slope = (100, 45, 1.3) if k > 34 else (97, 28, 1.25) if k > 21 else (94, 17, 1.5) if k > 13 else (91, 6, 1.2)
        close = peak - 0.9 - abs(k - at) * slope
        bars.append((k, last, max(last, close) + 0.8, min(last, close) - 0.8, close))
        last = close
    y = lambda p: 96 + (105 - p) * 14.2  # noqa: E731
    x = lambda k: 552 - k * 9.4  # noqa: E731
    out: list[tuple] = [_text(24, 40, "示意圖：站上前幾根的最高價，就亮幾盞", 22)]
    for k, o, h, l, c in bars:
        out += _candle(x(k), y(o), y(h), y(l), y(c), 6)
    for n, color in ((55, RED), (34, "#b45309"), (21, "#7c3aed"), (13, BLUE)):
        top = max(b[2] for b in bars if b[0] <= n)
        out += [("line", x(n), y(top), 566, y(top), color, 2.6, "7 5"), _text(572, y(top) + 7, f"前 {n} 根最高", 18, color)]
    out += _candle(x(0), y(90), y(104.2), y(89), y(103.4), 13)
    out += [("circle", 470 + i * 24, 72, 9, RED, RED, 1) for i in range(4)]
    out += [_text(572, 79, "4 盞天燈", 21, RED), _text(24, 530, "每一根 K 棒是一天；剛好等於最高價不算", 18, GREY)]
    return out


def svg(prims: list[tuple], outer: bool = True) -> str:
    s = []
    for p in prims:
        kind = p[0]
        if kind == "line":
            _, x1, y1, x2, y2, color, w, dash = p
            s.append(f'<line x1="{x1:g}" y1="{y1:g}" x2="{x2:g}" y2="{y2:g}" stroke="{color}" stroke-width="{w}"' + (f' stroke-dasharray="{dash}"' if dash else "") + "/>")
        elif kind == "rect":
            _, x, y, w, h, fill, rx, stroke = p
            s.append(f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{rx}" fill="{fill}"' + (f' stroke="{stroke}"' if stroke else "") + "/>")
        elif kind == "circle":
            _, x, y, r, fill, stroke, w = p
            s.append(f'<circle cx="{x:g}" cy="{y:g}" r="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{w}"/>')
        elif kind == "text":
            _, x, y, t, size, color, anchor, bold = p
            s.append(f'<text x="{x:g}" y="{y:g}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{800 if bold else 500}">{escape(t)}</text>')
        else:
            s.append(f'<g id="{p[1]}">{svg(p[2], False)}</g>')
    body = "".join(s)
    if not outer:
        return body
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {FIG_W} {FIG_H}" width="100%" height="100%" preserveAspectRatio="xMidYMin meet"'
            f' font-family="Noto Sans CJK TC, Noto Sans TC, sans-serif"><rect width="{FIG_W}" height="{FIG_H}" fill="#ffffff"/>{body}</svg>')


FIGS = {"pos": fig_pos(), "posWeak": fig_pos(True), "tape": fig_tape(), "lamp": fig_lamp()}

# ---------------------------------------------------------------- 開頁前先放的 JS（只在外框那一頁跑，不在圖的小框裡跑）
_INIT = r"""(() => {
  if (window.top !== window) return;
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  put('spkPrefs', JSON.stringify({ side: 'b', sel: { b: [__B__], s: [__S__] }, sortK: '', sortAsc: false }));
  put('chartSubpPickBoll', '__SUB__');
  const FIG = __FIGS__;
  const all = (s) => [...document.querySelectorAll(s)], some = (a) => (a.length ? a : null);
  const chip = (n) => all('#spkConds .spk-c').find((e) => e.dataset.spkC === n);
  const safe = (f) => (...a) => { try { return f(...a); } catch (e) { console.error('__sp', e); return null; } };
  const by = () => (SPK.P && SPK.P.by) || {};
  const set = (ns) => { const ok = ns.filter((n) => by()[n]); if (!ok.length) return; SPK.find = ''; SPK.sel[SPK.side] = ok; spkRender(); };
  window.__sp = {
    grp: safe((...ns) => some(ns.map((n) => all('#spkConds .spk-grp').find((g) => g.querySelector('.spk-gl').textContent.includes(n))).filter(Boolean))),
    chip: safe((n) => chip(n) || null),
    mark: safe((...ns) => {
      let s = document.getElementById('tutHi');
      if (!s) { s = document.createElement('style'); s.id = 'tutHi'; document.head.appendChild(s); }
      s.textContent = ns.length ? ns.map((n) => '#spkConds .spk-c[data-spk-c="' + n + '"]').join(',') + '{outline:3px solid #ff2d2d!important;outline-offset:1px;background:#fff3a3!important;color:#111827!important;opacity:1!important;}' : '';
    }),
    set: safe(set),
    one: safe((...ns) => { const n = ns.find((x) => by()[x] && by()[x].m && by()[x].m.size); if (n) set([n]); }),
    side: safe((k) => { if (SPK.side !== k) document.querySelector('#spkSide [data-spk-side="' + k + '"]').click(); }),
    cols: safe((a, b) => {
      const th = all('#spkList thead th'), i = th.findIndex((x) => x.dataset.spkSort === a), j = b ? th.findIndex((x) => x.dataset.spkSort === b) : i;
      if (i < 0 || j < 0) return null;
      return [th[i], th[j]].concat(all('#spkList tbody tr.spk-r').slice(0, 6).flatMap((r) => [r.children[i], r.children[j]]));
    }),
    fact: safe((t) => some(all('#spkStock .spk-fact').filter((x) => x.textContent.includes(t)).slice(0, 1))),
    sub: safe((k) => {
      const f = document.getElementById('spkFrame'), d = f && f.contentDocument;
      return d ? some([...d.querySelectorAll('.subp-gen.slot-on[data-subp="' + k + '"]')].filter((e) => e.getClientRects().length).slice(0, 1)) : null;
    }),
    find: safe((code, name) => { spkFindGo(code, name); }),
    tip: safe((n) => {
      const c = chip(n), old = document.getElementById('tutTip');
      if (old) old.remove();
      if (!c) return null;
      const r = c.getBoundingClientRect(), d = document.createElement('div');
      d.id = 'tutTip'; d.textContent = c.title;
      Object.assign(d.style, { position: 'fixed', zIndex: '2147482000', width: '560px', left: Math.min(r.left, window.innerWidth - 590) + 'px', top: r.bottom + 14 + 'px', boxSizing: 'border-box',
        padding: '10px 14px', background: '#fffef5', border: '1px solid #9ca3af', borderRadius: '6px', boxShadow: '0 6px 20px rgba(0,0,0,.25)', color: '#111827', font: '500 15px/1.55 "Noto Sans CJK TC","Noto Sans TC",sans-serif' });
      document.body.appendChild(d);
      return [c, d];
    }),
    fig: safe((k) => {
      const t = document.getElementById('tutTip'); if (t) t.remove();
      let d = document.getElementById('tutFig');
      if (!k) { if (d) d.remove(); return; }
      if (!d) { d = document.createElement('div'); d.id = 'tutFig'; document.body.appendChild(d); }
      const r = document.querySelector('#spkPage .spk-fw').getBoundingClientRect();
      Object.assign(d.style, { position: 'fixed', zIndex: '2147482000', overflow: 'hidden', background: '#fff', borderRadius: '10px',
        left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: Math.max(300, Math.min(r.height, 702 - r.top)) + 'px' });
      d.innerHTML = FIG[k];
    }),
  };
})();"""


def init(bull: str, bear: str, sub: str = "tower,kcT,stM", figs: tuple = ()) -> str:
    """bull、bear＝一打開先點好的條件（畫面不要是空的）；sub＝左邊圖下面放哪幾格副圖；figs＝這支會用到的示意圖。"""
    data = json.dumps({k: svg(FIGS[k]) for k in figs}, ensure_ascii=False)
    return (_INIT.replace("__B__", json.dumps(bull, ensure_ascii=False)).replace("__S__", json.dumps(bear, ensure_ascii=False))
            .replace("__SUB__", sub).replace("__FIGS__", data))


def do(js: str = "", mark: tuple = (), fig: str = "") -> str:
    """每一段開頭：換示意圖（或拿掉）、把講到的條件塗黃，再做這一段的動作。"""
    marks = ", ".join(json.dumps(m, ensure_ascii=False) for m in mark)
    return f"__sp.fig({json.dumps(fig)}); __sp.mark({marks});" + (f" {js};" if js else "")


def one(*names: str) -> str:
    return "__sp.one(" + ", ".join(json.dumps(n, ensure_ascii=False) for n in names) + ")"


CONDS = "document.querySelector('#spkConds')"
LIST = "document.querySelector('#spkList')"


def grp(*names: str) -> str:
    return "__sp.grp(" + ", ".join(json.dumps(n, ensure_ascii=False) for n in names) + ") || " + CONDS


def video(key: str, title: str, js: str, scenes: list[dict]) -> dict:
    return {"key": key, "title": title, "section": PICK, "tab": None, "page": "/pick", "vp": VP, "init": js, "scenes": scenes}


BULL, BEAR, TURN, DRY = grp("強勢股"), grp("弱勢股"), grp("週轉率"), grp("竭盡訊號")
LAMP = "[...document.querySelectorAll('#spkConds .spt-row')].find((r) => /4樓梯皆呈/.test(r.textContent)) || " + CONDS   # 量價分頁「價」那一排

VIDEOS_PICKB = [
    video("pick-strong", "選股頁：強勢股 9 組", init("飆風向上股", "主投賣出股", figs=("pos",)), [
        {"say": "在首頁那排按鈕按選股，打開選股頁。左上角先按多方，右邊點分頁強勢股，一共九組。",
         "cap": "🎯 選股 → 多方 → 右邊的分頁「強勢股」", "eval": do("__sp.side('b')"), "pick": BULL, "settle": 6000},
        {"say": "先認識位階，就是收盤在布林通道的哪裡。中間的月線是零，上軌是十，下軌是負十；八以上偏強，負八以下偏弱。",
         "cap": "位階：月線＝0、上軌＝10、下軌＝−10", "eval": do(fig="pos"), "pick": "document.getElementById('tutFig')", "settle": 900},
        {"say": "剛起漲，找剛突破盤整區的。前二十天高低差在百分之二十以內，收盤第一天站上這二十天的最高價，季線往上，離半年高點百分之五以內。",
         "cap": "剛起漲：盤整 20 天，收盤第一天站上最高價", "eval": do(one("剛起漲"), ("剛起漲",)), "pick": BULL, "settle": 2500},
        {"say": "主投買進股，主力和投信同一天都買，看大戶和法人是不是同一邊。投信買超占成交量百分之三以上，主力最近十天合計也是買超。",
         "cap": "主投買進股：主力、投信同一天都買超", "eval": do(one("主投買進股"), ("主投買進股",)), "pick": BULL, "settle": 2500},
        {"say": "飆風向上股，貼著布林上軌往上走，看現在誰最強。今天和前一天位階都在八以上，月線往上，主力買超。",
         "cap": "飆風向上股：連兩天位階 ≥8，主力買超", "eval": do(one("飆風向上股"), ("飆風向上股",)), "pick": BULL, "settle": 2500},
        {"say": "同樣的條件，再加投信也買超，是主投買沿上；再加券資比百分之二十以上，是嘎爆空單股，放空的人多，容易被軋。",
         "cap": "加投信買超＝主投買沿上；券資比 ≥20%＝嘎爆空單股", "eval": do(one("嘎爆空單股", "主投買沿上"), ("主投買沿上", "嘎爆空單股")), "pick": BULL, "settle": 2500},
        {"say": "布林多喇叭，通道突然打開、往上突破，看今天誰突然爆發。帶寬是前一天的一點二倍以上，位階十以上，當天漲百分之五以上。回測隔天追不划算。",
         "cap": "布林多喇叭：通道打開，當天漲 5% 以上", "eval": do(one("布林多喇叭"), ("布林多喇叭",)), "pick": BULL, "settle": 2500},
        {"say": "飆股回檔買、多頭回檔買，找上漲中拉回月線附近的；月線一天上揚百分之二以上是飆股，百分之一到二是多頭。下軌低接買，是跌到下軌附近、跌勢緩下來，不要看到就接。",
         "cap": "兩組回檔買：拉回月線附近；下軌低接買：跌勢緩下來", "eval": do(one("下軌低接買", "多頭回檔買", "飆股回檔買"), ("飆股回檔買", "多頭回檔買", "下軌低接買")), "pick": BULL, "settle": 2500},
        {"say": "點一組，右下就列出股票，看得到位階、月斜、券資比、均量比。點兩組以上，只留每一組都符合的。",
         "cap": "右下名單：位階、月斜、連次／連量、券資比、均量比", "eval": do("__sp.set(['飆風向上股', '主投買進股'])", ("飆風向上股", "主投買進股")), "pick": "__sp.cols('pos', 'vr') || " + LIST, "settle": 2500},
        {"say": "滑鼠停在條件上，有完整條件和回測數字。名單只是符合條件，不是買賣指令。",
         "cap": "滑鼠停在條件上：完整條件、回測數字", "eval": do(mark=("飆風向上股",)), "hover": "__sp.chip('飆風向上股')", "pick": "__sp.tip('飆風向上股') || " + BULL, "settle": 900},
    ]),
    video("pick-weak", "選股頁：弱勢股 9 組", init("飆風向上股", "反彈短空股", figs=("posWeak",)), [
        {"say": "在首頁那排按鈕按選股，打開選股頁，再按左上角的空方。",
         "cap": "🎯 選股 → 左上角按「空方」", "eval": do("__sp.side('b')"), "pick": "document.querySelector('#spkSide [data-spk-side=\"s\"]')", "settle": 6000},
        {"say": "條件就換成空方的，右邊上面第一排是弱勢股，一共九組。拿來看手上的股票有沒有在裡面。",
         "cap": "空方第一排：弱勢股 9 組", "eval": do("__sp.side('s')"), "pick": BEAR, "settle": 3000},
        {"say": "位階，就是收盤在布林通道的哪裡：月線是零，上軌是十，下軌是負十。負八以下偏弱，名單上用綠色寫。",
         "cap": "位階：−8 以下偏弱，名單上是綠色", "eval": do(fig="posWeak"), "pick": "document.getElementById('tutFig')", "settle": 900},
        {"say": "剛起跌，跟剛起漲顛倒：前二十天高低差在百分之二十以內，收盤第一天跌破這二十天的最低價，季線往下。適合提醒手上的股票，不適合看到就空。",
         "cap": "剛起跌：盤整 20 天，收盤第一天跌破最低價", "eval": do(one("剛起跌"), ("剛起跌",)), "pick": BEAR, "settle": 2500},
        {"say": "主投賣出股，主力和投信同一天都賣，看大戶和法人是不是一起走。投信賣超占當天成交量百分之五點五以上，主力最近五天、十天合計也是賣超。",
         "cap": "主投賣出股：主力、投信同一天都賣超", "eval": do(one("主投賣出股"), ("主投賣出股",)), "pick": BEAR, "settle": 2500},
        {"say": "弱勢沿下軌，貼著下軌往下走：位階負九以下，比月線低百分之十八以上，主力也在賣，適合拿來避開。布林空喇叭，通道打開往下跌破：位階到負八以下，當天跌百分之五以上，看今天誰突然轉弱。",
         "cap": "弱勢沿下軌：位階 ≤−9、比月線低 18%；布林空喇叭：當天跌 5% 以上", "eval": do(one("弱勢沿下軌", "布林空喇叭"), ("弱勢沿下軌", "布林空喇叭")), "pick": BEAR, "settle": 2500},
        {"say": "月線下彎空，今天剛跌到月線下面，月線也往下彎，用來提醒手上的股票。反彈短空股，是跌勢裡彈上來、又快碰到月線：月線一天下彎百分之一以上，收盤在月線下面不遠。",
         "cap": "月線下彎空：剛跌破月線；反彈短空股：反彈還在月線下", "eval": do(one("反彈短空股", "月線下彎空"), ("月線下彎空", "反彈短空股")), "pick": BEAR, "settle": 2500},
        {"say": "再來三組，都是股價還撐著、籌碼卻在賣。高檔出貨股，位階六以上、當天還在漲、週轉率百分之五以上，主力十天合計賣超。上軌高拋賣，位階六以上、漲勢停下來，主力和投信都賣。價籌背離空，當天漲百分之三以上，主力最近五天卻一直賣。",
         "cap": "高檔出貨股、上軌高拋賣、價籌背離空：股價撐著、主力在賣", "eval": do(one("高檔出貨股", "價籌背離空", "上軌高拋賣"), ("高檔出貨股", "上軌高拋賣", "價籌背離空")), "pick": BEAR, "settle": 2500},
        {"say": "點一組，右下就列出股票，看得到位階、月斜、券資比、均量比。券資比二十以上是紅字，放空的人已經很多，容易被軋。名單只是符合條件，不是叫你放空。",
         "cap": "右下名單：券資比紅字＝容易被軋；不是放空指令", "eval": do(one("反彈短空股", "主投賣出股", "弱勢沿下軌")), "pick": "__sp.cols('pos', 'vr') || " + LIST, "settle": 2500},
    ]),
    video("pick-turn", "選股頁：週轉率和竭盡訊號", init("大量換手高危", "大量換手高危", figs=("tape",)), [
        {"say": "在首頁那排按鈕按選股，打開選股頁。右邊的分頁主力籌碼，裡面有週轉率、竭盡訊號兩排。",
         "cap": "🎯 選股 → 右邊「週轉率」「竭盡訊號」兩排", "eval": do("__sp.side('b')"), "pick": grp("週轉率", "竭盡訊號"), "settle": 6000},
        {"say": "週轉率，是當天成交張數除以發行張數，數字越大，代表當天換手越多。這兩組的門檻都是百分之十，成交量五百張以上。",
         "cap": "週轉率＝成交張數 ÷ 發行張數；門檻 10%", "eval": do(mark=("資金關注焦點", "大量換手高危")), "pick": TURN, "settle": 900},
        {"say": "資金關注焦點，突然很多人在買賣，看錢剛跑到哪裡。成交量是前一天的兩倍以上，收盤比開盤高百分之二以上，而且前一天漲不到百分之五。",
         "cap": "資金關注焦點：量是前一天 2 倍以上，收盤比開盤高 2%", "eval": do(one("資金關注焦點"), ("資金關注焦點",)), "pick": TURN, "settle": 2500},
        {"say": "大量換手高危，大漲以後賣壓出來：前一天接近漲停、今天攻不上去；或前一天漲百分之五以上、今天接近跌停。手上有的要小心。",
         "cap": "大量換手高危：前一天接近漲停、今天攻不上去（或接近跌停）", "eval": do(one("大量換手高危"), ("大量換手高危",)), "pick": TURN, "settle": 2500},
        {"say": "點了以後，右下名單多一欄週轉率，旁邊小字是成交量是前一天的幾倍。多方、空方都有這兩組，名單一樣。",
         "cap": "名單多一欄「週轉率」；多方、空方名單一樣", "eval": do(one("大量換手高危", "資金關注焦點")), "pick": "__sp.cols('tr') || " + LIST, "settle": 1500},
        {"say": "竭盡，是連續很多筆同方向的單突然停下來。連續十筆以上、合計一千萬以上的賣單，後來出現一筆買單，就是賣盤竭盡，代表賣的人先停手，偏多。",
         "cap": "賣盤竭盡：連續大賣單停了（偏多）", "eval": do(fig="tape"), "pick": "[document.getElementById('tutFigA')]", "settle": 900},
        {"say": "反過來，連續十筆以上、一千萬以上的買單停了，出現一筆賣單，就是買盤竭盡，偏空。",
         "cap": "買盤竭盡：連續大買單停了（偏空）", "eval": do(fig="tape"), "pick": "[document.getElementById('tutFigB')]", "settle": 900},
        {"say": "多方這邊看賣盤竭盡，按空方就換成買盤竭盡，看的是每一檔今天最後一次。旁邊那一組，只留最近十分鐘內發生的。",
         "cap": "多方看賣盤竭盡、空方看買盤竭盡", "eval": do(mark=("賣盤竭盡", "賣盤竭盡（10分內）")), "pick": DRY, "settle": 900},
        {"say": "這要看逐筆成交，只有大約七百八十檔有，盤中有大單時才會有資料。鎖漲跌停和收盤那一筆不算；目前還沒有勝率，當作提醒就好。",
         "cap": "盤中有大單時才會有資料；還沒有勝率", "eval": do("__sp.set(['賣盤竭盡'])", ("賣盤竭盡",)), "pick": LIST, "settle": 1500},
    ]),
    video("pick-lamp", "選股頁：天燈、地燈", init("量價・有天燈", "量價・有地燈", sub="td,tower,stM", figs=("lamp",)), [
        {"say": "在首頁那排按鈕按選股，打開選股頁。右邊點分頁量價，寫著價的那一排，就是樓梯和天燈。",
         "cap": "🎯 選股 → 右邊的分頁「量價」→「價」那一排", "eval": do("__sp.side('b')"), "pick": LAMP, "settle": 6000},
        {"say": "天燈，就是收盤創了幾天的新高。收盤站上前十三根K棒的最高價，亮一盞；站上前二十一根、三十四根、五十五根，各再加一盞，最多四盞。一根K棒就是一天。",
         "cap": "收盤站上前 13／21／34／55 根最高價，各亮 1 盞", "eval": do(fig="lamp"), "pick": "document.getElementById('tutFig')", "settle": 900},
        {"say": "一天燈到四天燈，是今天剛好亮幾盞；有天燈，是至少亮一盞。盞數越多，創高的天數越長。",
         "cap": "1～4 天燈：今天剛好幾盞；有天燈：至少 1 盞", "eval": do(one("量價・有天燈"), ("量價・目前4天燈", "量價・3天燈", "量價・2天燈", "量價・1天燈", "量價・有天燈")), "pick": LAMP, "settle": 1500},
        {"say": "首四天燈，是今天亮四盞，而且上一次亮燈那天不是四盞，用來找剛創五十五天新高的。",
         "cap": "首4天燈：今天 4 盞，上一次亮燈不是 4 盞", "eval": do(one("量價・首4天燈"), ("量價・首4天燈",)), "pick": LAMP, "settle": 1500},
        {"say": "連續四天燈，是連續四根以上都亮四盞，看誰一直強。密集四天燈，是最近五根裡有三根以上亮四盞，今天這根也要亮。",
         "cap": "連續：4 根以上都 4 盞；密集：5 根有 3 根 4 盞", "eval": do(one("量價・連續4天燈4根以上", "量價・密集4天燈"), ("量價・連續4天燈4根以上", "量價・密集4天燈")), "pick": LAMP, "settle": 1500},
        {"say": "四樓梯皆呈多方，是十三、二十一、三十四、五十五這四組，每一組最近一次亮的都是天燈，今天不一定要亮。用來找長短天期都往上的。",
         "cap": "4樓梯皆呈多方：四組最近一次亮的都是天燈", "eval": do(one("量價・四樓梯皆多方"), ("量價・四樓梯皆多方",)), "pick": LAMP, "settle": 1500},
        {"say": "點了條件，右下列出股票；左邊股名旁邊，也會寫這一檔亮幾盞天燈。",
         "cap": "左邊股名旁邊：天燈幾盞", "eval": do(one("量價・目前4天燈", "量價・有天燈")), "pick": "__sp.fact('天燈') || document.querySelector('#spkStock')", "settle": 2500},
        {"say": "以華通為例，左邊K線圖下面的副圖，點左上角的名稱可以換成天燈數。紅柱往上是天燈，綠柱往下是地燈，最高四格。",
         "cap": "副圖「天燈數」：紅柱＝天燈、綠柱＝地燈", "eval": do("__sp.find('2313', '華通')"), "pick": "__sp.sub('td') || document.querySelector('#spkPage .spk-fw')", "settle": 7000},
        {"say": "按空方，就換成地燈，規則反過來：收盤跌破前十三、二十一、三十四、五十五根的最低價，各亮一盞，看誰一直破底。首次、連續、密集，也是一樣反過來。",
         "cap": "空方看地燈：收盤跌破前 13／21／34／55 根最低價", "eval": do("__sp.side('s')"), "pick": LAMP, "settle": 3000},
        {"say": "天燈、地燈用收盤後的日K算，盤中看到的是前一個交易日的；沒有特別設定，就只列當天成交量五百張以上的。名單只是符合條件，不是買賣指令。",
         "cap": "收盤後才算；當天成交量 500 張以上才列（可以改）", "eval": do(one("量價・有地燈")), "pick": LIST, "settle": 1500},
    ]),
]
