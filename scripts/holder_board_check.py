"""大戶每週變化（holder_board.py）的本機檢查：不連線，全部用編造的代號（91xx～99xx）。答案用另一種寫法（直接從原始列加總、逐週倒著數）重算來比。
跑法：python3 scripts/holder_board_check.py     改 holder_board.py 要跑。"""

import json
import os
import random
import sys
import tempfile
from datetime import date, timedelta

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import holder_board as b  # noqa: E402

bad = 0


def check(name: str, ok: bool, detail=None) -> None:
    global bad
    bad += not ok
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok or detail is None else f"\n        → {str(detail)[:600]}"))


rnd, b.MIN_ROWS = random.Random(5), 10
codes = [str(c) for c in range(9101, 9131)]
weeks = [(date(2026, 12, 25) - timedelta(days=7 * i)).isoformat() for i in range(14)]
raw = {}
for d in weeks:
    rows = []
    for c in codes + ["00999", "910101"]:   # ETF、五位數以上的不列
        for lv in (12, 13, 14, 15):
            rows.append([c, lv, rnd.randint(0, 40), 1, round(rnd.uniform(0, 20), 2)])
        rows.append([c, 17, 9999, 1, 100.0])
    raw[d] = rows
raw[weeks[2]] = [r for r in raw[weeks[2]] if r[0] != "9102"]      # 兩週前沒有這一檔
for d in weeks[:2]:
    raw[d] = [r for r in raw[d] if r[0] != "9130"]                 # 三週前還在、後來下市
for d in weeks[9:]:
    raw[d] = [r for r in raw[d] if r[0] != "9129"]                 # 九週前才上市
for i, d in enumerate(weeks):                                      # 9103 千張以上：連增 5 週；9104：連減 3 週；9105：跟上週一樣
    for r in raw[d]:
        if r[1] == 15 and r[0] in ("9103", "9104", "9105"):
            r[4], r[2] = ({"9103": 50 - i if i < 6 else 60, "9104": 30 + i if i < 4 else 5, "9105": 40}[r[0]]), ({"9103": 9 - i if i < 3 else 20, "9104": 7, "9105": 3 + i}[r[0]])
for lv, n, pct in ((12, 0, 0.0), (13, 0, 0.0), (14, 0, 0.0), (15, 1, 100.0), (17, 1, 100.0)):   # 9106：上週減資換發新股，全部記在一個帳戶
    raw[weeks[1]] = [[*r[:2], n, 1, pct] if r[0] == "9106" and r[1] == lv else r for r in raw[weeks[1]]]
SWAP = (weeks[1], "9106")
with tempfile.TemporaryDirectory() as folder:
    os.makedirs(os.path.join(folder, "tpex"))
    for d, rows in raw.items():
        json.dump({"date": d, "rows": rows}, open(os.path.join(folder, "tpex", f"tdcc-{d}.json"), "w", encoding="utf-8"))
    json.dump(weeks, open(os.path.join(folder, "tpex", "tdcc-index.json"), "w", encoding="utf-8"))
    sys.argv = ["x", folder]
    b.main()
    out = {lv: json.load(open(os.path.join(folder, "tpex", "holder", f"{lv}.json"), encoding="utf-8")) for lv in (400, 600, 800, 1000)}
    hist = {lv: json.load(open(os.path.join(folder, "tpex", "holder", f"hist-{lv}.json"), encoding="utf-8")) for lv in (400, 600, 800, 1000)}


def total(d: str, code: str, frm: int, col: int):
    got = [r[col] for r in raw[d] if r[0] == code and frm <= r[1] <= 15 and (d, code) != SWAP]
    return round(sum(got), 2) if got else None


def count(code: str, frm: int, col: int) -> int:
    seq = [total(d, code, frm, col) for d in weeks]
    up = 0
    while up + 1 < len(seq) and None not in (seq[up], seq[up + 1]) and seq[up] > seq[up + 1]:
        up += 1
    dn = 0
    while dn + 1 < len(seq) and None not in (seq[dn], seq[dn + 1]) and seq[dn] < seq[dn + 1]:
        dn += 1
    return up or -dn


now = [c for c in codes if c != "9130"]
wrong = []
for lv, frm in ((400, 12), (600, 13), (800, 14), (1000, 15)):
    o, ix = out[lv], {k: i for i, k in enumerate(out[lv]["cols"])}
    for c in now:
        r = o["rows"][c]
        want = {"pct": total(weeks[0], c, frm, 4), "n": total(weeks[0], c, frm, 2), "pp": total(weeks[1], c, frm, 4), "rp": count(c, frm, 4), "rn": count(c, frm, 2)}
        for s in (1, 2, 3, 4, 8, 12):
            p, h = total(weeks[s], c, frm, 4), total(weeks[s], c, frm, 2)
            want[f"d{s}"], want[f"h{s}"] = (None, None) if p is None else (round(want["pct"] - p, 2), want["n"] - h)
        wrong += [(lv, c, k, r[ix[k]], v) for k, v in want.items() if (r[ix[k]] is None) != (v is None) or (v is not None and abs(r[ix[k]] - v) > 0.006)]
check("四種張數 × 30 檔：比例、戶數、六種週期的增減、連增週數都跟另外算的一樣", not wrong, wrong[:4])
o, ix = out[1000], {k: i for i, k in enumerate(out[1000]["cols"])}
check("連增 5 週＝5、連減 3 週＝-3、跟上週一樣＝0", [o["rows"][c][ix["rp"]] for c in ("9103", "9104", "9105")] == [5, -3, 0], [o["rows"][c][ix["rp"]] for c in ("9103", "9104", "9105")])
check("戶數連續幾週分開數", [o["rows"][c][ix["rn"]] for c in ("9103", "9104", "9105")] == [2, 0, -13], [o["rows"][c][ix["rn"]] for c in ("9103", "9104", "9105")])
check("兩週前沒有這一檔：2 週的增減是 null（不當成 0），1 週、3 週照算", o["rows"]["9102"][ix["d2"]] is None and o["rows"]["9102"][ix["h2"]] is None and None not in (o["rows"]["9102"][ix["d1"]], o["rows"]["9102"][ix["d3"]]))
check("只列四碼股票（ETF、權證那種代號不列），日期是最新一週，每個週期對到哪一週都寫著", list(o["rows"]) == now and o["date"] == weeks[0] and o["weeks"] == [weeks[s] for s in (1, 2, 3, 4, 8, 12)])
bad_h = []
for lv, frm in ((400, 12), (600, 13), (800, 14), (1000, 15)):
    h = hist[lv]
    for c in codes:
        for i, d in enumerate(weeks):
            got = [x[i] if i < len(x) else None for x in h["rows"][c]]
            want = [total(d, c, frm, 4), total(d, c, frm, 2)]
            if (got[0] is None) != (want[0] is None) or got[1] != want[1] or (want[0] is not None and abs(got[0] - want[0]) > 0.006):
                bad_h.append((lv, c, d, got, want))
check("每一週的歷史（排行圖表用）：四種張數 × 30 檔 × 14 週都跟原始資料一樣，日期最新的在前面", not bad_h and all(hist[lv]["weeks"] == weeks and hist[lv]["lv"] == lv for lv in hist), bad_h[:3])
h = hist[1000]["rows"]
check("歷史：九週前才上市的只寫 9 週；這兩週已經沒有的照樣列，前面兩週是 null；中間少一週的那一週是 null", [len(x) for x in h["9129"]] == [9, 9] and h["9130"][0][:2] == [None, None] and h["9130"][0][2] is not None and h["9102"][0][2] is None and list(h) == codes)
check("減資換發新股那一週（全部記在一個帳戶、千張以上 100%）當成沒有資料：不會排成大增、大減，連週數也停在那裡",
      h["9106"][0][1] is None and h["9106"][1][1] is None and h["9106"][0][2] is not None and [o["rows"]["9106"][ix[k]] for k in ("pp", "d1", "h1", "rp", "rn")] == [None, None, None, 0, 0] and o["rows"]["9106"][ix["d2"]] is not None, [h["9106"][0][:4], o["rows"]["9106"]])
check("這一支不連線", not any(x in open(b.__file__, encoding="utf-8").read() for x in ("urllib", "http://", "https://")))
print("失敗", bad)
raise SystemExit(1 if bad else 0)
