"""分點主力鏡像（broker_main_mirror.py）的本機檢查：不連線，富邦／證交所／櫃買／股本全部用假資料（91xx～99xx 編的代號）。
跑法：python3 scripts/broker_main_mirror_check.py     改 broker_main_mirror.py 要跑，全部通過才推。"""

import json
import os
import sys
import tempfile
from datetime import date

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import broker_main_mirror as m  # noqa: E402

bad = 0


def check(name: str, ok: bool, detail=None) -> None:
    global bad
    bad += not ok
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok or detail is None else f"\n        → {str(detail)[:600]}"))


T = date(2026, 12, 23)
s = m.parse_bcd("1218,1221,1222 27.5,-,26.8 -120,-,3500", T)
check("解析：日期補年份、沒成交的主力算 0、收盤空著", s == {"2026-12-18": (-120, 27.5), "2026-12-21": (0, None), "2026-12-22": (3500, 26.8)}, s)
check("跨年：12 月的算前一年", m.full_dates(["1230", "1231", "0104", "0105"], date(2027, 1, 5)) == ["2026-12-30", "2026-12-31", "2027-01-04", "2027-01-05"])
check("元旦假期（今天 1/1、最後一筆 12/31）也對", m.full_dates(["1230", "1231"], date(2027, 1, 1)) == ["2026-12-30", "2026-12-31"])
check("版面改了（段數、長度不對、日期不是四碼、數字怪）一律回 None，不能硬算",
      all(m.parse_bcd(x, T) is None for x in ("", "<html>", "1221,1222 1,2", "1221,1222 1,2 3", "12/21,12/22 1,2 3,4", "1221,1222 1,2 3,abc")))
check("連買天數：0 會中斷、最後一天 0 就是 0、連賣是負的",
      [m.streak_of(x) for x in ([1, 2, 0, 3, 4], [-1, -2], [3, 0], [], [5, -1], [1, 1, 1])] == [2, -2, 0, 0, -1, 3])

# ---- 整份流程 ----
DAYS = [f"2026-11-{d:02d}" for d in range(9, 31) if date(2026, 11, d).weekday() < 5] + [f"2026-12-{d:02d}" for d in range(1, 23) if date(2026, 12, d).weekday() < 5]
CODES = [str(c) for c in range(9100, 9300)]
m.PROBE = CODES[:12]
m.PAUSE = 0
m.time.sleep = lambda _s: None
state = {"late": 0, "twse_down": False, "calls": 0, "shares_down": False, "last": len(DAYS), "quote_days": []}
real_len = len


def fake_fetch(url: str, attempts: int = 4, timeout: float = 40.0) -> bytes:
    if "turnover-watch" in url:
        if state["shares_down"]:
            raise RuntimeError("down")
        return json.dumps({"rows": [{"code": c, "sharesLots": 100000} for c in url.split("codes=")[1].split(",")]}).encode()
    state["calls"] += 1
    code = url.split("A=")[1]
    days = DAYS[:state["last"]]
    if int(code) >= 9300 - state["late"]:
        days = days[:-1]                      # 這幾檔富邦還沒更新到最新一天
    k = int(code) - 9100
    mains = [(100 if i >= real_len(days) - (k % 7) else -50) for i in range(real_len(days))]   # 最後 k%7 天連買
    return (",".join(d[5:].replace("-", "") for d in days) + " " + ",".join("50" for _ in days) + " " + ",".join(map(str, mains))).encode()


def fake_quotes(day: date, lo: int, hi: int) -> dict:
    return {c: {"name": "測" + c, "close": 50.0, "chg": 1.5, "vol": 1000, "mkt": "T"} for c in CODES[lo:hi]}


def fake_twse(day: date) -> dict:
    state["quote_days"].append(day.isoformat())
    if state["twse_down"]:
        return {}
    pad = {f"X{i}": {"name": "x", "close": 1.0, "chg": 0.0, "vol": 1} for i in range(900)}
    return {**fake_quotes(day, 0, 100), **pad}


m.fetch = fake_fetch
m.twse_quotes = fake_twse
m.tpex_quotes = lambda _dir, day: {**fake_quotes(day, 100, 200), **{f"Y{i}": {"name": "y", "close": 1.0, "chg": 0.0, "vol": 1} for i in range(700)}}


class FakeNow(m.datetime):
    @classmethod
    def now(cls, tz=None):
        return cls(2026, 12, 22, 20, 30, tzinfo=tz)


m.datetime = FakeNow


def run(folder: str, *extra: str) -> int:
    sys.argv = ["x", folder, *extra]
    return m.main()


with tempfile.TemporaryDirectory() as tmp:
    out = os.path.join(tmp, "tpex", "broker-main.json")
    os.makedirs(os.path.join(tmp, "tpex"))
    # 富邦還有兩成沒更新到最新一天：不寫
    state["late"] = 40
    check("還有兩成沒更新：這班不寫（不算失敗，等下一班）", run(tmp) == 0 and not os.path.exists(out))
    state["late"] = 0
    state["twse_down"] = True
    check("證交所行情沒抓到：不寫", run(tmp) == 1 and not os.path.exists(out))
    state["twse_down"] = False
    m.MIN_DAY_ROWS = m.MIN_VOL_ROWS = 100
    ok = run(tmp)
    j = json.load(open(out, encoding="utf-8")) if os.path.exists(out) else {}
    col = {c: i for i, c in enumerate(j.get("cols") or [])}
    r = (j.get("rows") or {}).get("9104") or []
    check("寫出來：日期、200 檔、欄位齊", ok == 0 and j.get("date") == "2026-12-22" and real_len(j["rows"]) == 200 and j["status"] == "ok" and real_len(r) == real_len(j["cols"]), (ok, j.get("date"), r))
    check("一檔的數字：連買 4 天、當天 100、5 日 350、20 日 -400、金額（萬元）、量、股本",
          [r[col[c]] for c in ("streak", "d1", "d5", "d20", "a1", "v1", "v5", "av20", "shares", "close", "pct")] == [4, 100, 350, -400, 500, 1000, 5000, 1000, 100000, 50.0, 1.5], r)
    nov, dec = (m.gzip.open(m.month_path(tmp, x), "rt", encoding="utf-8").read() for x in ("2026-11", "2026-12"))
    nov, dec = json.loads(nov), json.loads(dec)
    check("每月檔：十一月、十二月各一份，每天 200 檔、[主力, 成交量, 收盤]",
          sorted(nov["days"]) == [d for d in DAYS if d < "2026-12"] and sorted(dec["days"]) == [d for d in DAYS if d >= "2026-12"]
          and all(real_len(v) == 200 for v in {**nov["days"], **dec["days"]}.values()) and dec["days"]["2026-12-22"]["9104"] == [100, 1000, 50.0], dec["days"].get("2026-12-22", {}).get("9104"))
    check("第一次跑：每個交易日的成交量都補", sorted(set(state["quote_days"])) == DAYS)
    gz = open(m.month_path(tmp, "2026-11"), "rb").read()
    before = open(out, "rb").read()
    n = state["calls"]
    check("已經有當天的：只試問 12 檔就結束、檔案不動", run(tmp) == 0 and state["calls"] - n == 12 and open(out, "rb").read() == before, state["calls"] - n)
    state["last"] = real_len(DAYS) - 1
    check("富邦倒退回前一天：不會拿舊的蓋掉新的", run(tmp) == 0 and open(out, "rb").read() == before)
    state["last"] = real_len(DAYS)
    state["quote_days"] = []
    state["shares_down"] = True
    ok = run(tmp, "--force")
    j2 = json.load(open(out, encoding="utf-8"))
    check("再跑一次：舊的日子成交量不重問、內容沒變的每月檔一個位元都不變", sorted(set(state["quote_days"])) == DAYS[-1:] and open(m.month_path(tmp, "2026-11"), "rb").read() == gz)
    check("股本問不到：沿用上一份的", ok == 0 and j2["rows"]["9104"][col["shares"]] == 100000)

print("\n" + ("全部通過" if not bad else f"{bad} 項沒過"))
sys.exit(1 if bad else 0)
