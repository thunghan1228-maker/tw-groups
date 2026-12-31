"""主力集中度（broker_conc.py）的本機檢查：不連線，全部用編造的代號（91xx～99xx）。答案用另一種寫法（逐天累加的前綴和）重算一次來比。
跑法：python3 scripts/broker_conc_check.py     改 broker_conc.py 要跑。"""

import json
import os
import random
import sys
import tempfile
from datetime import date, timedelta

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import broker_main_mirror as m  # noqa: E402

try:
    import broker_conc as b
except ImportError:
    b = None
bad = 0


def check(name: str, ok: bool, detail=None) -> None:
    global bad
    bad += not ok
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok or detail is None else f"\n        → {str(detail)[:600]}"))


def days_of(n: int) -> list[str]:
    out, d = [], date(2026, 9, 1)
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d.isoformat())
        d += timedelta(days=1)
    return out


def write(folder: str, months: dict, whole: list[str], newest: str) -> None:
    for month in sorted({d[:7] for d in months}):
        m.write_gz(m.month_path(folder, month), {"days": {d: r for d, r in months.items() if d[:7] == month}, "volAll": [d for d in whole if d[:7] == month]})
    m.write_json(os.path.join(folder, "tpex", "broker-main.json"), {"status": "ok", "date": newest})


def run(months: dict, whole: list[str], newest: str) -> dict:
    with tempfile.TemporaryDirectory() as folder:
        write(folder, months, whole, newest)
        sys.argv = ["x", folder]
        b.main()
        path = os.path.join(folder, "tpex", "broker-main", "conc.json")
        return json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}


def answer(months: dict, days: list[str], code: str, at: int, span: int) -> float | None:
    """另一種算法：先把每天的累計主力、累計量排好，兩頭相減。"""
    net, vol = [0], [0]
    for d in days:
        row = months[d].get(code) or [0, 0]
        net.append(net[-1] + row[0])
        vol.append(vol[-1] + row[1])
    lo, hi = max(0, at + 1 - span), at + 1
    v = vol[hi] - vol[lo]
    return (net[hi] - net[lo]) * 100 / v if v else None


if b is None:
    check("broker_conc.py 還沒有", False)
    raise SystemExit(1)

rnd = random.Random(7)
codes = [str(c) for c in range(9101, 9141)]
D60 = days_of(60)
M60 = {d: {c: [rnd.randint(-900, 900), rnd.randint(500, 4000), 50.0] for c in codes} for d in D60}
got = run(M60, D60, D60[-1])
cols, rows = got["cols"], got["rows"]
near = lambda x, y: (x is None) == (y is None) and (x is None or abs(x - y) < 1e-3)  # noqa: E731
wrong = [(c, k, r, a) for c in codes for off, pre in ((0, "c"), (1, "p")) for n in (10, 20, 50)
         for k in [pre + str(n)] for r in [rows[c][cols.index(k)]] for a in [answer(M60, D60, c, 59 - off, n)] if not near(r, a)]
check(f"滿 50 天：{len(codes)} 檔的 10、20、50 日（當天和前一天）都跟另外算的一樣", not wrong, wrong[:3])
wrong = []
for c in codes:
    for off, k in ((0, "up"), (1, "pup")):
        pair = [(answer(M60, D60, c, 59 - off, n), answer(M60, D60, c, 58 - off, n)) for n in (10, 20, 50)]
        want = 1 if all(x > y for x, y in pair) else -1 if all(x < y for x, y in pair) else 0
        if rows[c][cols.index(k)] != want:
            wrong.append((c, k, rows[c][cols.index(k)], want))
check("三增＝三期都比前一個交易日的同一期高 1、都低 -1、其他 0（當天和前一天）", not wrong, wrong[:3])
check("三增、三減、都不是，三種都有出現（不是全部一樣）", {rows[c][cols.index("up")] for c in codes} == {1, -1, 0})
check("日期、前一個交易日、50 日實際用幾天", [got["date"], got["prev"], got["used"], got["usedPrev"]] == [D60[-1], D60[-2], 50, 50], got.get("used"))

D30 = D60[:30]
short = run({d: M60[d] for d in D30}, D30, D30[-1])
c = codes[0]
wrong = [x for x in codes if not near(short["rows"][x][2], answer(M60, D30, x, 29, 50))]
check("不到 50 天：用現有的 30 天算、寫明用了 30（前一天 29）", not wrong and (short["used"], short["usedPrev"]) == (30, 29), (wrong[:3], short["used"]))
wrong = []
for x in codes:   # 50 日那一期兩天都用 29 天來比，不是 30 天比 29 天
    pair = [(answer(M60, D30, x, 29, n), answer(M60, D30, x, 28, n)) for n in (10, 20, 29)]
    want = 1 if all(p > q for p, q in pair) else -1 if all(p < q for p, q in pair) else 0
    if short["rows"][x][3] != want:
        wrong.append((x, short["rows"][x][3], want))
check("不到 50 天：三增兩天用一樣長的窗比", not wrong, wrong[:3])

hole = {d: {k: list(v) for k, v in r.items()} for d, r in M60.items()}
hole[D60[45]]["9101"][0] = None          # 只知道量、不知道主力
hole[D60[30]].pop("9102")                # 那天全市場都存了、沒有這一檔＝沒成交
hole[D60[31]].pop("9103")                # 那天沒存全市場的量＝不知道
hole[D60[40]]["9106"] = [0, None, 50.0]  # 那天全市場都存了、量是空的＝沒成交
hole[D60[31]]["9107"][1] = None          # 那天沒存全市場的量、量是空的＝不知道
hole[D60[-1]].pop("9104")                # 最新一天沒有這一檔：不列
hole[D60[-1]]["9105"][0] = None
part = run(hole, [d for d in D60 if d != D60[31]], D60[-1])
r = part["rows"]
check("中間缺主力的那一檔：10 日照算、20 日和 50 日是 null（不當成 0），三增也不算", r["9101"][0] is not None and r["9101"][1:4] == [None, None, None], r["9101"])
check("全市場都存過的那天沒有這一檔＝沒成交，照算", near(r["9102"][2], answer(hole, D60, "9102", 59, 50)), r["9102"])
check("那天沒存全市場的量、又沒有這一檔＝不知道，50 日是 null；20 日沒有用到那天，照算", r["9103"][2] is None and near(r["9103"][1], answer(hole, D60, "9103", 59, 20)), r["9103"])
zero = {d: {**v, "9106": [0, 0, 50.0]} if d == D60[40] else v for d, v in hole.items()}
check("全市場都存過的那天量是空的＝沒成交，照算；沒存全市場的那天量是空的＝不知道", near(r["9106"][2], answer(zero, D60, "9106", 59, 50)) and r["9107"][2] is None, (r["9106"], r["9107"]))
check("最新一天沒有主力的不列", "9104" not in r and "9105" not in r)
only_vol = dict(M60)
extra = (date.fromisoformat(D60[-1]) + timedelta(days=3)).isoformat()
only_vol[extra] = {x: [None, 1000, 50.0] for x in codes}
check("只存了量的那一天不算交易日；broker-main.json 是哪一天就算到哪一天", run(only_vol, D60 + [extra], D60[-1])["rows"] == rows)
check("每月檔還沒有那一天：不寫檔（網頁照舊用 5、10、20 日）", run(M60, D60, extra) == {})
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "broker_conc.py"), encoding="utf-8").read()
check("這一支不連線（沒有 urllib、fetch、券商網址）", not any(x in src for x in ("urllib", "fetch(", "http://", "https://", "broker_site(")))
print("失敗", bad)
raise SystemExit(1 if bad else 0)
