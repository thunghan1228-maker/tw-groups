"""隔日沖鏡像（daytrade_mirror.py）的本機檢查：不連線，全部用編造的代號（91xx～99xx）、編造的價格和分點張數。
看三件事：811 的 rows 跟加 gap 以前一樣；gap（選股頁「隔日沖」分頁）的範圍、張數、隔佔比、漲停；讀不到、還沒有分點的不能當成 0。
跑法：python3 scripts/daytrade_mirror_check.py     改 daytrade_mirror.py 要跑。"""

import json
import os
import sys
import tempfile
from datetime import date

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import daytrade_mirror as m  # noqa: E402

bad = 0


def check(name: str, ok: bool, detail=None) -> None:
    global bad
    bad += not ok
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok or detail is None else f"\n        → {str(detail)[:700]}"))


up = {9.09: 9.99, 9.1: 10.0, 9.5: 10.45, 45.4: 49.9, 45.5: 50.0, 90.9: 99.9, 91.0: 100.0, 159.0: 174.5, 454.5: 499.5, 455.0: 500.0, 909.0: 999.0, 910.0: 1000.0, 1235.0: 1355.0, 69.7: 76.6, 237.5: 261.0}
got = {k: m.limit_up(k) for k in up}
check("漲停價：每一段的跳動點、剛好跨段的（9.1→10、45.5→50、91→100、910→1000）", got == up, {k: (up[k], v) for k, v in got.items() if v != up[k]})

OLD, NEW = [b for b in m.BRANCHES][:2], [b for b in m.GAP_BRANCHES if b not in m.BRANCHES][:1]
IN811 = [b for b in m.BRANCHES if b not in m.GAP_BRANCHES][:1]


def q(name, prev, close, vol, mkt="OTC"):
    return {"name": name, "close": close, "chg": round((close / prev - 1) * 100, 2), "vol": vol, "mkt": mkt, "prev": prev}


TSE = {"9101": q("甲", 100, 110, 1000, "TSE"), "9102": q("乙", 100, 107, 2000, "TSE"), "9103": q("丙", 100, 106.9, 900, "TSE"), "009110": q("某檔ETF", 100, 110, 900, "TSE"), "9104": q("丁-DR", 100, 110, 900, "TSE")}
OTC = {"9201": q("戊", 50, 55, 800), "9202": q("己", 50, 54.9, 800), "9203": q("庚", 50, 55, 700), "9204": q("辛", 50, 55, 600), "9205": q("壬", 50, 55, 0)}
for i in range(600):
    OTC.setdefault(str(9300 + i) if i < 600 else "", q("x", 100, 100, 10))
row = lambda b, net: {"b": b, "name": m.GAP_BRANCHES.get(b) or m.BRANCHES.get(b) or "別家", "buy": max(net, 0), "sell": max(-net, 0), "net": net}
ZCO = {
    "9101": [row(OLD[0], 200), row(OLD[1], -50), row("zz", 400)] + [row(b, 100) for b in NEW] + [row(b, 60) for b in IN811],
    "9102": [row(OLD[0], 100), row("zz", 5)],
    "9201": [row("zz", 300)],
    "9202": [row(OLD[1], 24)],
    "9203": [],
}
asked = []


def zco(code, day):
    asked.append(code)
    if code == "9204":
        raise RuntimeError("連不上")
    return ZCO.get(code, [])


m.twse_quotes, m.tpex_quotes, m.zco, m.time.sleep = lambda d: dict(TSE), lambda dd, d: dict(OTC), zco, lambda s: None
day = date(2026, 12, 3)
with tempfile.TemporaryDirectory() as tmp:
    os.makedirs(os.path.join(tmp, "tpex", "daytrade"))
    out = m.build(tmp, day, None)
    json.dump({"date": "2026-12-02", "rows": [{"code": "9201", "net": 90, "vol": 900}]}, open(os.path.join(tmp, "tpex", "daytrade", "2026-12-02.json"), "w"))
    out2 = m.build(tmp, day, "2026-12-02")
g = {r[0]: dict(zip(out["gap"]["fields"], r)) for r in out["gap"]["rows"]}
check("gap 的範圍：漲 7% 以上的普通股，剛好 7% 的在、6.9% 的不在；ETF、存託憑證不算", set(g) == {"9101", "9102", "9201", "9202"} and not {"9103", "009110", "9104"} & set(asked), [sorted(g), asked])
inn = [b for b in (OLD + NEW) if b in m.GAP_BRANCHES]
want = (200 if OLD[0] in m.GAP_BRANCHES else 0) + 100 * len(NEW)
check("張數＝只加名單裡的分點、只加淨買超的（淨賣超不扣、別家不算、只在 811 名單的不算）", g["9101"]["net"] == want and all(b[1] > 0 and b[0] != "別家" for b in g["9101"]["brokers"]), g["9101"])
check("隔佔比＝張數 ÷ 當天成交量，一位小數；沒買的列 0", g["9101"]["pct"] == round(want / 10, 1) and g["9201"]["net"] == 0 and g["9201"]["pct"] == 0 and g["9201"]["brokers"] == [], [g["9101"], g["9201"]])
check("漲停：收在漲停價＝1，差一檔、沒漲停＝0", [g[c]["lock"] for c in ("9101", "9102", "9201", "9202")] == [1, 0, 1, 0], {c: g[c]["lock"] for c in g})
check("分點還沒有、連不上、沒有量的不列（不能當成隔日沖沒買），數進 miss", out["gap"]["miss"] == 3 and not {"9203", "9204", "9205"} & set(g), out["gap"]["miss"])
check("照隔佔比由大到小", [r[7] for r in out["gap"]["rows"]] == sorted((r[7] for r in out["gap"]["rows"]), reverse=True))
r1 = {r["code"]: r for r in out["rows"]}
o1 = 200 + sum(60 for _ in IN811)
check("811 照舊：只看漲 9% 以上、18 個分點，張數、% 沒變（7% 的不會跑進來）", set(r1) == {"9101", "9202"} and r1["9101"]["net"] == o1 and r1["9101"]["pct"] == round(o1 / 10) and r1["9101"]["lots"] == 2 * o1 and out["candidates"] == 6 and out["branches"] == list(m.BRANCHES.values()), [r1, out["candidates"]])
r2 = {r["code"]: r for r in out2["rows"]}
check("811 連兩日入榜照舊：昨天在榜、今天沒買也列", r2["9201"]["two"] and r2["9201"]["hold"] == 90 and r2["9201"]["pct"] == round(90 / 1700 * 100), r2.get("9201"))
check("分點代號沒有重複、每一個都有名字", len(set(m.GAP_BRANCHES)) == len(m.GAP_BRANCHES) and all(m.GAP_BRANCHES.values()))
print("\n" + ("全部通過" if not bad else f"有 {bad} 項沒過"))
sys.exit(1 if bad else 0)
