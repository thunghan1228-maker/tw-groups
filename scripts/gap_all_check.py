"""檢查 gap_all_mirror.py（不連線，假資料）：python3 scripts/gap_all_check.py"""
import json
import os
import sys
import tempfile

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import daytrade_mirror as dm  # noqa: E402
import gap_all_mirror as g  # noqa: E402

bad = 0


def check(name, ok, why=""):
    global bad
    bad += not ok
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f"\n      → {why}"))


B = list(dm.GAP_BRANCHES)
DAY, D0 = "2026-12-31", "2026-12-30"
Q = {str(c): {"name": "測試", "vol": v, "chg": 1.0, "close": 50} for c, v in zip(range(9101, 9113), (900, 800, 700, 600, 500, 400, 300, 200, 100, 50, 7, 0))}
Q["009110"] = {"name": "測試 ETF", "vol": 9999, "chg": 0, "close": 20}
asked = []


def page(code, day):
    asked.append((code, str(day)))
    if code == "9105":
        raise RuntimeError("連不上")
    if code == "9106":
        return []
    return [{"b": B[3], "name": "x", "net": 20}, {"b": "0000", "name": "別家", "net": 500}, {"b": B[0], "name": "y", "net": 30}, {"b": B[1], "name": "z", "net": -40}] if code == "9102" else [{"b": "0000", "name": "別家", "net": 5}]


with tempfile.TemporaryDirectory() as d:
    os.makedirs(os.path.join(d, "tpex", "daytrade"))
    json.dump({"dates": [DAY, D0]}, open(os.path.join(d, "tpex", "daytrade-index.json"), "w"))
    gap = {"names": g.NAMES, "fields": dm.GAP_FIELDS, "rows": [["9101", "測試", "TSE", 55, 10, 900, 90, 10.0, 1, [[g.NAMES[5], 60], [g.NAMES[2], 30]]]]}
    json.dump({"gap": gap}, open(os.path.join(d, "tpex", "daytrade", f"{DAY}.json"), "w"))
    load = lambda day: json.load(open(os.path.join(d, "tpex", "daytrade-all", f"{day}.json")))  # noqa: E731
    run = lambda ask=page: g.main(d, quotes=lambda *_: Q, ask=ask, pause=0)  # noqa: E731
    check("先做最新的一天", run() == 0 and {x[1] for x in asked} == {DAY})
    j = load(DAY)
    check("漲 7% 以上的拿現成的，不重問", j["rows"]["9101"] == [90, 10.0, 900, [[5, 60], [2, 30]]] and "9101" not in {x[0] for x in asked}, j["rows"].get("9101"))
    check("只加名單上的分點、只加買超的，張數多的在前", j["rows"]["9102"] == [50, 6.2, 800, [[0, 30], [3, 20]]], j["rows"].get("9102"))
    check("隔日沖沒買＝0，不是沒有", j["rows"]["9103"] == [0, 0.0, 700, []], j["rows"].get("9103"))
    check("沒有整張成交＝0，不用問", j["rows"]["9112"] == [0, 0, 0, []] and "9112" not in {x[0] for x in asked})
    check("連不上的、網頁是空的＝還沒問到，不寫 0", j["left"] == ["9105", "9106"] and j["total"] == 12, j["left"])
    check("ETF 不算", "009110" not in j["rows"])
    ix = json.load(open(os.path.join(d, "tpex", "daytrade-all-index.json")))
    check("清單：日期、還差幾檔", ix["dates"] == [DAY] and ix["left"] == {DAY: 2}, ix)
    asked.clear()
    check("下一班只問還沒問到的", run() == 0 and {x[0] for x in asked} == {"9105", "9106"}, asked)
    asked.clear()
    run(lambda c, day: [{"b": B[0], "name": "y", "net": 1}])
    check("問齊了就換前一天", not load(DAY)["left"] and run() == 0 and len(load(D0)["rows"]) == 10, load(DAY)["left"])
    for _ in range(6):
        last = run()
    check("一直問不到的那幾檔，試幾次就不再問", last == 3 and load(D0)["tries"] == g.MAX_TRIES, (last, load(D0)["tries"]))
    json.dump({"dates": ["2027-01-04", DAY, D0]}, open(os.path.join(d, "tpex", "daytrade-index.json"), "w"))
    check("新的一天還沒公布：不存、下次再來", run(lambda c, day: []) == 4 and not os.path.exists(os.path.join(d, "tpex", "daytrade-all", "2027-01-04.json")))
    n = []

    def down(c, day):
        n.append(c)
        if len(n) > 3:
            raise RuntimeError("連不上")
        return [{"b": B[0], "name": "y", "net": 1}]
    big = {str(c): {"name": "測試", "vol": 9999 - c, "chg": 0, "close": 9} for c in range(2000, 2200)}
    made = g.build(DAY, big, {}, down, pause=0)
    check("網站中途掛掉：停下來，問到的留著", len(made[0]) == 3 and len(made[1]) == 197 and len(n) < 30, len(n))
    t = iter(range(0, 99999, 100))
    made = g.build(DAY, big, {}, lambda c, day: [{"b": B[0], "name": "y", "net": 1}], budget=500, pause=0, clock=lambda: next(t))
    check("時間到就停，量大的先問到", 3 <= len(made[0]) < 200 and "2000" in made[0] and "2199" in made[1], len(made[0]))
print("\n" + (f"✗ {bad} 項沒過" if bad else "✓ 全部通過（15 項）"))
sys.exit(1 if bad else 0)
