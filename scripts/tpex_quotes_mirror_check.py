"""上櫃日K鏡像（tpex_quotes_mirror.py）的本機檢查：不連線，代號、數字全部是編的。
跑法：python3 scripts/tpex_quotes_mirror_check.py     改 tpex_quotes_mirror.py 要跑，全部通過才推。"""

import io
import os
import sys
import tempfile
from contextlib import redirect_stdout
from datetime import date

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tpex_quotes_mirror as m  # noqa: E402

bad = 0


def check(name: str, ok: bool, detail=None) -> None:
    global bad
    bad += not ok
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok or detail is None else f"\n        → {str(detail)[:700]}"))


FIELDS = ["代號", "名稱", "收盤 ", "漲跌", "開盤 ", "最高 ", "最低", "成交股數  "]
ROWS = [["9201", "編的甲", "10.50", "+0.50", "10.00", "10.60", "9.90", "1,234,567"], ["009201", "編的基金", "20.00", "0.00", "20.00", "20.10", "19.90", "5,000"],
        ["92011", "編的權證", "1.00", "0.00", "1.00", "1.00", "1.00", "1,000"], ["9202", "沒成交", "----", "---", "----", "----", "----", "0"]]


def page(day: date, rows=ROWS, fields=FIELDS, shown=None):
    """假的行情表：休市那天是同一個日期、空的表（2026-12-31 看過 2022-02-01 真的回什麼）。"""
    return {"stat": "ok", "tables": [{"title": "上櫃股票行情", "date": m.roc(shown or day), "fields": fields, "data": rows}, {"title": "管理股票", "data": []}]}


def raises(payload) -> bool:
    try:
        m.parse_day(payload, D)
    except ValueError:
        return True
    return False


D = date(2021, 3, 15)
got = m.parse_day(page(D), D)
check("解析：只留四位數股票和 00 開頭的 ETF，沒成交的不收", got == [["9201", "編的甲", 10.0, 10.6, 9.9, 10.5, 0.5, 1234567], ["009201", "編的基金", 20.0, 20.1, 19.9, 20.0, 0.0, 5000]], got)
check("休市：空的表、別天的表都回 None", m.parse_day(page(D, []), D) is None and m.parse_day(page(D, shown=date(2021, 3, 12)), D) is None)
check("沒有表、欄位換了：丟錯，不可以當成休市", raises({"stat": "error"}) and raises({"tables": []}) and raises([]) and raises(page(D, fields=["別的欄位"] * 8)))


class FakeSite:
    """假的櫃買中心：closed 休市、broken 回看不懂的東西。"""

    def __init__(self, closed=(), broken=()):
        self.closed, self.broken, self.asked = set(closed), set(broken), []

    def __call__(self, url, **_kw):
        if "dailyQuotes" not in url:
            return {"tables": [{"fields": ["代號"], "data": [["9201"]]}]}
        day = date(*map(int, url.split("date=")[1].split("&")[0].split("/")))
        self.asked.append(day.isoformat())
        return {"stat": "請稍後再試"} if day.isoformat() in self.broken else page(day, [] if day.isoformat() in self.closed else ROWS)


def run(root: str, site: FakeSite, *args: str) -> str:
    old, m.get_json, sys.argv, m.time.sleep = (m.get_json, sys.argv, m.time.sleep), site, ["x", "--root", root, "--push-every", "0", "--refresh-recent", "0", "--sleep", "0", *args], lambda _s: None
    out = io.StringIO()
    try:
        with redirect_stdout(out):
            m.main()
    finally:
        m.get_json, sys.argv, m.time.sleep = old
    return out.getvalue()


with tempfile.TemporaryDirectory() as root:
    log = run(root, FakeSite(closed=["2021-02-10"], broken=["2021-02-17"]), "--months", "2021-02:2021-02")
    month = m.load_month(root, "2021-02")
    check("回補一個月：休市記在 closed，看不懂的那天算失敗、兩邊都不記", month["closed"] == ["2021-02-10"] and "2021-02-17" not in month["days"] and len(month["days"]) == 18 and "failed 1" in log, (month["closed"], len(month["days"]), log))
    again = FakeSite()
    run(root, again, "--months", "2021-02:2021-02")
    month = m.load_month(root, "2021-02")
    check("同樣的範圍再跑：只問缺的和記成休市的，抓錯的休市會補回來", again.asked == ["2021-02-10", "2021-02-17"] and month["closed"] == [] and len(month["days"]) == 20, (again.asked, month["closed"], len(month["days"])))
    files = sorted(os.listdir(os.path.join(root, "tpex", "actions")))
    check("2021 年的減資、除權息檔一起抓", {"revivt-2021.json", "exdiv-2021.json"} <= set(files), files)

with tempfile.TemporaryDirectory() as root:
    ym = m.months_between("", date.today())[0]
    first = m.weekdays(ym, date.today())[0].isoformat()
    m.save_month(root, ym, {"days": {}, "closed": [first]})
    daily = FakeSite()
    run(root, daily)
    check("每天排程（沒給範圍）：記成休市的不重問", first not in daily.asked and len(daily.asked) > 15, daily.asked[:3])

print("全部通過" if not bad else f"{bad} 項沒過")
sys.exit(1 if bad else 0)
