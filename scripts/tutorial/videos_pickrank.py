"""選股頁的影片：排行圖表（千張大戶週增幅前 10 大）。

規則照 build/client_body.html 的 rkc*；那邊改了這裡要一起改。
畫面裡的排行只放幾十檔大型股（window.fetch 把 /api/holder-board 的其他股票拿掉）：數字是真的，名單是示範，字幕寫「示範：只放大型股」。
"""
from __future__ import annotations

from videos_pickb import do, video
from videos_picknew import SHOT, click, js, q, start

_BIG = ("2330 2317 2454 2308 2382 2881 2882 2891 2412 3711 2886 2884 2303 1216 2885 2357 3231 2345 2892 5880 2603 3008 2002 2207 1303 2890 2883 2880 3045 2887 "
        "2327 3034 2379 4938 2395 2912 1301 1326 5871 3037 6505 2609 2615 2313 2301 2353 2356 2377 2376 2474 1101 1402 2105 2618 2610 2408 2344 2409 3481 2324 2352 2347")

_RK = r"""(() => {
  if (window.top !== window) return;
  const ok = new Set('%s'.split(' ')), f0 = window.fetch;
  window.fetch = async (u, o) => {
    const r = await f0(u, o), s = String((u && u.url) || u);
    if (!s.includes('/api/holder-board') || !s.includes('hist=1') || !r.ok) return r;
    const j = await r.json(); Object.keys(j.rows || {}).forEach((c) => { if (!ok.has(c)) delete j.rows[c]; });
    return new Response(JSON.stringify(j), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  window.__rk = {
    row: (c) => document.querySelector('#rkcLs .rkc-r[data-rkc-c="' + c + '"]'),
    cell: (s) => {   // 前六檔的某一欄：合起來的那一塊（在捲動區看得到的範圍裡）
      const c = document.getElementById('rkcSc').getBoundingClientRect(), a = [...document.querySelectorAll('#rkcLs .rkc-r[data-rkc-c]')].slice(0, 6).map((r) => r.querySelector(s)).filter(Boolean).map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.top >= c.top - 1 && r.bottom <= c.bottom);
      if (!a.length) return null; const L = Math.min(...a.map((r) => r.left)), R = Math.max(...a.map((r) => r.right)), T = Math.min(...a.map((r) => r.top)), B = Math.max(...a.map((r) => r.bottom));
      let p = document.getElementById('pnBox'); if (!p){ p = document.createElement('div'); p.id = 'pnBox'; document.body.appendChild(p); }
      Object.assign(p.style, { position: 'fixed', pointerEvents: 'none', left: L + 'px', top: T + 'px', width: R - L + 'px', height: B - T + 'px' }); return p;
    },
    stk: (c) => { SPK.find = c; SPK.code = c; spkRender(); spkChartShow(); },   // 左邊先放這一檔
    top: (y) => { const b = document.getElementById('rkcSc'); if (b) b.scrollTop = y; },
    see: (s, up) => { const b = document.getElementById('rkcSc'), e = document.querySelector(s); if (b && e) b.scrollTop += e.getBoundingClientRect().top - b.getBoundingClientRect().top - (up || 0); },   // 捲到那一塊貼著上緣（up＝上面留多少）
  };
})();""" % _BIG

BTN = q("#spkSide [data-rkc-on]")
NOBOX = "(() => { const b = document.getElementById('tutBox'); if (b) b.remove(); })()"   # 換畫面之前先拿掉紅框
BOXON = "(() => { if (!document.getElementById('tutBox')){ const b = document.createElement('div'); b.id = 'tutBox'; document.body.appendChild(b); } })()"

PICK_RANK = video("pick-rank", "選股頁：排行圖表，大戶這一週買最多的是誰", start("量價・多方爆量", sub="kcT,lot,stM") + "\n" + _RK, [
    {"say": "打開選股頁，最上面按排行圖表，就在大盤產業右邊。手機和 iPad 的按鈕，寫的是排行。",
     "cap": "🎯 選股 → 最上面「📊 排行圖表」（手機、iPad 寫「排行」）", "eval": do("__sp.side('b'); __rk.stk('2330')"), "pick": BTN, "settle": 6000,
     "mouse": click(BTN, 2400) + [["wait", 3200]] + SHOT},
    {"say": "這張排行，看的是千張大戶，就是一檔股票，持有一千張以上的大股東。誰的持股比例，這一週增加最多，就排第一名。",
     "cap": "千張大戶週增幅（示範：只放大型股）", "eval": do("rkcSet(true); __rk.top(0)"), "pick": q("#rkcHd"), "settle": 1800},
    {"say": "資料是集保每週公布一次，通常是週末更新。平常日看到的，都是上一次公布的名單。",
     "cap": "集保每週公布一次，週末更新", "eval": do(), "pick": q("#rkcWk"), "settle": 700},
    {"say": "較上週這一欄，是持股比例多了幾個百分點。例如從六十五，變六十五點五，就是多零點五。增跟總戶，是大戶多了幾戶、現在一共幾戶。",
     "cap": "較上週＝持股比例多幾個百分點", "eval": do("__rk.see('#rkcLs')"), "pick": "__rk.cell('.dd')", "settle": 900,
     "mouse": [["wait", 7600]] + js("__pn.go(__rk.cell('.hh'))", 0) + SHOT},
    {"say": "藍線，是最近十二週的持股比例。點一下藍線，下面會打開大圖，看得到每一週的比例和戶數。",
     "cap": "點藍線：打開大圖，看每一週", "eval": do("__rk.see('#rkcLs')"), "pick": "__rk.cell('.sp')", "settle": 700,
     "mouse": [["wait", 3800]] + js(NOBOX) + click(q("#rkcLs [data-rkc-big]")) + js("__rk.see('#rkcBig', 160); " + BOXON + "; __pn.go(" + q("#rkcBig") + ")", 500) + SHOT},
    {"say": "最上面這一排可以換：看八百張、六百張、四百張的大戶，看增加還是減少，前十、二十、三十名，還有成交量門檻，和只看有股期。",
     "cap": "可以換：幾張以上、增加或減少、前幾名、成交量", "eval": do("RKC.big = ''; rkcRender(); __rk.top(0)"), "pick": q("#rkcCt"), "settle": 700},
    {"say": "也可以看以前那幾週的名單。會多一欄「之後」，就是上榜那一週的收盤價，到現在漲跌多少。",
     "cap": "看以前那幾週：多一欄「之後」", "eval": do("rkcPut('wk', document.querySelectorAll('#rkcWk option')[3].value)"), "pick": q("#rkcWk"), "settle": 3000,
     "mouse": [["wait", 3200]] + js("__rk.see('#rkcLs'); __pn.go(__rk.cell('.af'))") + SHOT},
    {"say": "點股票，左邊就開它的日 K 線圖，按鍵盤的上、下，照排行換下一檔。",
     "cap": "點股票：左邊開它的日 K 線圖", "eval": do("rkcPut('wk', ''); __rk.see('#rkcLs')"), "pick": "__rk.row('2603') || document.querySelectorAll('#rkcLs .rkc-r')[1]", "settle": 1200,
     "mouse": click("__rk.row('2603') || document.querySelectorAll('#rkcLs .rkc-r')[1]", 700) + [["wait", 3400]] + SHOT},
    {"say": "按存成圖片，整張排行變成一張圖，可以下載，或是複製，到 LINE 貼上。大戶買了，股價也可能不漲，這不是買賣指令。",
     "cap": "「🖼 存成圖片」：下載或複製，貼到 LINE", "eval": do("__rk.top(0)"), "pick": q("#rkcHd [data-rkc-img]"), "settle": 700,
     "mouse": [["wait", 900]] + js(NOBOX) + click(q("#rkcHd [data-rkc-img]")) + [["wait", 900]] + SHOT},
])

VIDEOS_PICKRANK = [PICK_RANK]
