"""上櫃三大法人買賣金額鏡像（otc_insti_mirror.py）的本機檢查：不連線，表格全部用假的數字。
跑法：python3 scripts/otc_insti_mirror_check.py     改 otc_insti_mirror.py 要跑，全部通過才推。"""

import io
import json
import os
import sys
import tempfile
from contextlib import redirect_stderr, redirect_stdout
from datetime import date, datetime

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import otc_insti_mirror as m  # noqa: E402

bad = 0


def check(name: str, ok: bool, detail=None) -> None:
    global bad
    bad += not ok
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok or detail is None else f"\n        → {str(detail)[:700]}"))


def page(day: date, f=-7_246_725_654, t=4_185_242_287, d=510_617_167, **over):
    """假的彙總表（跟真的同一個樣子）。"""
    n = lambda x: f"{x:,}"  # noqa: E731
    table = {"title": "三大法人買賣金額彙總表", "date": f"{day.year - 1911}/{day.month:02d}/{day.day:02d}", "fields": ["單位名稱", "買進金額(元)", "賣出金額(元)", "買賣超(元)"],
             "data": [["外資及陸資合計", "9", "9", n(f)], ["　外資及陸資(不含外資自營商)", "9", "9", "1"], ["　外資自營商", "0", "0", "0"], ["投信", "9", "9", n(t)], ["自營商合計", "9", "9", n(d)], ["　自營商(避險)", "9", "9", "2"], ["三大法人合計*", "9", "9", "3"]]}
    table.update(over)
    return {"tables": [table]}


D = date(2026, 12, 30)
check("解析：外資（含陸資）、投信、自營商合計，元 → 億元兩位小數，賣超是負的", m.parse(page(D), "2026-12-30") == {"f": -72.47, "t": 41.85, "d": 5.11}, m.parse(page(D), "2026-12-30"))
check("沒開盤的日子（沒有表、表是空的）回 None", m.parse({"tables": []}, "2026-12-26") is None and m.parse(page(D, data=[]), "2026-12-30") is None and m.parse({}, "2026-12-30") is None)


def raises(payload, day="2026-12-30") -> bool:
    try:
        m.parse(payload, day)
        return False
    except ValueError:
        return True


rows = page(D)["tables"][0]["data"]
check("日期不是問的那一天、欄位改名、少一列、數字看不懂：丟錯，不硬算", all(raises(x) for x in (page(date(2026, 12, 29)), page(D, fields=["單位名稱", "買賣差額"]), page(D, data=[r for r in rows if r[0] != "投信"]), page(D, data=[[r[0], "", "", "--"] for r in rows]))))
T = date(2026, 12, 31)
q = m.todo({"2026-12-30"}, {"2026-12-25"}, T, 4)
check("要問哪幾天：今天往回、只有平日、有資料的和確認休市的跳過、有上限", [x.isoformat() for x in q] == ["2026-12-31", "2026-12-29", "2026-12-28", "2026-12-24"], q)
check("一整年都有了就不再多問", m.todo({(x).isoformat() for x in m.todo(set(), set(), T, 9999)}, set(), T, 90) == [])
full, few = {x.isoformat(): {"f": 1, "t": 1, "d": 1} for x in m.todo(set(), set(), T, 9999)}, []
for _ in range(3):      # 275 個平日裡沒有休市日（最極端）：存起來只留 260 天，下一班不可以再去問被剪掉的那幾天
    kept = m.dump(full, set(), datetime(2026, 12, 31))["days"]
    few.append(len(m.todo(set(kept), set(), T, 90)))
hole = set(kept) - {kept[5], kept[200]}
check("存滿一年以後，剪掉的舊日子不會每一班重抓；中間漏掉的照樣補", few == [0, 0, 0] and [x.isoformat() for x in m.todo(hole | {"2025-12-01", "2025-12-02"}, set(), T, 90)][:2] == [kept[200], kept[5]], {"few": few})

# ---- 整支跑一次（抓資料那一步換成假的）----
asked: list[str] = []


def fake(day: date, attempts: int = 2):
    asked.append(day.isoformat())
    if day.isoformat() == "2026-12-18":
        raise RuntimeError("連不到")
    if day.isoformat() in ("2026-12-25", "2026-12-31"):      # 休市日、今天還沒公布
        return {"tables": []}
    return page(day, f=day.day * 100_000_000)


class Now(datetime):
    @classmethod
    def now(cls, tz=None):
        return datetime(2026, 12, 31, 9, 0, tzinfo=tz)


m.fetch, m.PAUSE, m.datetime = fake, 0, Now
with tempfile.TemporaryDirectory() as tmp:
    def run(*argv) -> dict:
        asked.clear()
        sys.argv = ["x", tmp, *argv]
        with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            code = m.main()
        with open(os.path.join(tmp, "tpex", "otc-insti.json"), encoding="utf-8") as fh:
            return {**json.load(fh), "code": code}

    a = run("--limit", "10")
    check("第一次：問最近 10 個平日，休市的記下來、今天空的不算休市（還沒公布）、失敗的跳過", len(asked) == 10 and a["days"] == ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-28", "2026-12-29", "2026-12-30"] and a["off"] == ["2026-12-25"] and a["f"][-1] == 30.0 and a["code"] == 0, {"a": a, "asked": asked})
    b = run("--limit", "4")
    check("下一班：先問今天、再補上次失敗的和更早的；已經有的不重問", asked == ["2026-12-31", "2026-12-18", "2026-12-17", "2026-12-16"] and b["days"][:3] == ["2026-12-16", "2026-12-17", "2026-12-21"] and len(b["days"]) == 9 and len(b["f"]) == len(b["t"]) == len(b["d"]) == 9, {"b": b["days"], "asked": asked})

print("\n" + ("全部通過" if not bad else f"{bad} 項沒過"))
sys.exit(bad > 0)
