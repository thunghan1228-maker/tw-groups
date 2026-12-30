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


# ---- 換一家：第一家整個讀不到（2026-12-30 富邦回 410）就用下一家，整班同一家；都讀不到用第一家（後面自己會報錯）----
import daytrade_mirror as dt  # noqa: E402

GOOD, hits = "1221,1222 1,2 3,4", []


def site_get(answers: dict):
    def get(url: str) -> str:
        host = url.split("/")[2]
        hits.append(host)
        if isinstance(answers.get(host), Exception):
            raise answers[host]
        return answers.get(host, "")
    return get


A, B, C = dt.BROKER_SITES[:3]
got_sites = []
for answers in ({A: GOOD}, {A: OSError("410"), B: GOOD}, {A: "<html>維護中</html>", B: OSError("x"), C: GOOD}, {}):
    dt.SITE["now"] = ""
    got_sites.append(dt.broker_site(site_get(answers)))
n_before = len(hits)
dt.broker_site(site_get({}))
check("挑哪一家：第一家好的就用第一家；壞了、格式不對就往下一家；挑過以後整班不再問；都讀不到＝第一家", got_sites == [A, B, C, A] and len(hits) == n_before, (got_sites, n_before, len(hits)))
dt.SITE["now"] = A   # 後面的假資料不分哪一家


# ---- 主力那段比日期少一兩個數字：不猜缺哪天，整檔改用單日頁 ----
got = m.split_bcd("1218,1221,1222 27.5,-,26.8 -120,3500", T)
check("少數字的那種：split_bcd 照樣拆得開（日期 3、主力 2），parse_bcd 不收", got == (["2026-12-18", "2026-12-21", "2026-12-22"], [27.5, None, 26.8], [-120, 3500]) and m.parse_bcd("1218,1221,1222 27.5,-,26.8 -120,3500", T) is None, got)
PAGE = '<TR id="oScrollFoot">\r\n<TD class="t4t1" nowrap>合計買超張數</td>\r\n<td class="t3n1" colspan=4>{b}</td>\r\n<TD class="t4t1" nowrap>合計賣超張數</td>\r\n<td class="t3n1" colspan=4>{s}</td>\r\n</TR>'
real_fetch = m.fetch
m.fetch = lambda url, **_k: PAGE.format(b="12,345", s="2,300").encode("big5")
dm1 = m.day_main("9100", "2026-12-22")
m.fetch = lambda url, **_k: PAGE.format(b="", s="71").encode("big5")
dm2 = m.day_main("9100", "2026-12-22")
m.fetch = lambda url, **_k: "<html>查無資料</html>".encode("big5")
dm3 = m.day_main("9100", "2026-12-22")
m.fetch = real_fetch
check("單日頁：主力＝合計買超 − 合計賣超（有千分位、空的當 0），版面不對回 None", (dm1, dm2, dm3) == (10045, -71, None), (dm1, dm2, dm3))

# ---- 整份流程 ----
DAYS = [f"2026-11-{d:02d}" for d in range(9, 31) if date(2026, 11, d).weekday() < 5] + [f"2026-12-{d:02d}" for d in range(1, 23) if date(2026, 12, d).weekday() < 5]
CODES = [str(c) for c in range(9100, 9300)]
m.PROBE = CODES[:12]
m.PAUSE = 0
m.time.sleep = lambda _s: None
state = {"late": 0, "twse_down": False, "calls": 0, "shares_down": False, "last": len(DAYS), "quote_days": [], "short": {}, "day_down": set(), "day_calls": [], "day_none": set(), "zero_vol": set(), "nodata": set(), "day_fail_after": None,
         "ahead": set(), "absent": set(), "quote_fail": set(), "clock": 0, "tick": 0}
real_time = m.time.time
m.time.time = lambda: real_time() + state["clock"]   # tick＝每問一次單日頁時鐘往前跳幾秒（試「時間用完」用）
real_len = len


def fake_fetch(url: str, attempts: int = 4, timeout: float = 40.0) -> bytes:
    if "turnover-watch" in url:
        if state["shares_down"]:
            raise RuntimeError("down")
        return json.dumps({"rows": [{"code": c, "sharesLots": 100000} for c in url.split("codes=")[1].split(",")]}).encode()
    if "zco.djhtm" in url:                    # 單日頁：最下面的合計買超、合計賣超
        code, day = url.split("a=")[1].split("&")[0], url.split("e=")[1].split("&")[0]
        state["day_calls"].append(code)
        state["clock"] += state["tick"]
        if state["day_fail_after"] is not None and real_len(state["day_calls"]) > state["day_fail_after"]:
            raise RuntimeError("down")
        if code in state.get("day_raise", ()):   # 這幾檔的單日頁一問就連不上（別檔照常）
            raise RuntimeError("down")
        if code in state["day_down"] or (code, day) in state["day_none"]:
            return "<html>查無資料</html>".encode("big5")
        v = mains_of(code, DAYS)[DAYS.index(day)]
        return PAGE.format(b=f"{1000 + max(v, 0):,}", s=f"{1000 - min(v, 0):,}").encode("big5")
    state["calls"] += 1
    code = url.split("A=")[1]
    if code in state["nodata"]:
        return b""
    days = DAYS if code in state["ahead"] else DAYS[:state["last"]]   # ahead＝這幾檔已經跳到下一天
    if int(code) >= 9300 - state["late"]:
        days = days[:-1]                      # 這幾檔富邦還沒更新到最新一天
    mains = [v for i, v in enumerate(mains_of(code, days)) if i not in state["short"].get(code, ())]   # short＝富邦少給的那幾天
    return (",".join(d[5:].replace("-", "") for d in days) + " " + ",".join("50" for _ in days) + " " + ",".join(map(str, mains))).encode()


def mains_of(code: str, days: list) -> list:
    k = int(code) - 9100
    if code == "9153":
        return [(i * 37) % 23 - 11 for i in range(real_len(days))]   # 這一檔每天數字都不一樣（其他的幾乎整排一樣）
    return [(100 if i >= real_len(days) - (k % 7) else -50) for i in range(real_len(days))]   # 最後 k%7 天連買


def fake_quotes(day: date, lo: int, hi: int) -> dict:
    return {c: {"name": "測" + c, "close": 50.0, "chg": 1.5, "vol": 0 if (c, day.isoformat()) in state["zero_vol"] else 1000, "mkt": "T"}
            for c in CODES[lo:hi] if (c, day.isoformat()) not in state["absent"]}   # absent＝那天沒成交，行情裡根本沒有這檔（真的行情就是這樣）


def fake_twse(day: date) -> dict:
    state["quote_days"].append(day.isoformat())
    if state["twse_down"] or day.isoformat() in state["quote_fail"]:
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
    check("還有兩成沒更新：這班不寫（不算失敗，等下一班），也不去補舊日子的行情", run(tmp) == 0 and not os.path.exists(out) and sorted(set(state["quote_days"])) == DAYS[-1:], sorted(set(state["quote_days"])))
    state["late"] = 0
    state["twse_down"] = True
    state["quote_days"] = []
    check("證交所行情沒抓到：不寫（先問最新一天，問不到就停，不會把舊日子都問一輪）", run(tmp) == 1 and not os.path.exists(out) and state["quote_days"] == DAYS[-1:], state["quote_days"])
    state["twse_down"] = False
    state["quote_days"] = []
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
    pv = json.load(open(os.path.join(tmp, "tpex", "broker-main", "prev.json"), encoding="utf-8"))
    p, ms = pv["rows"].get("9104") or [], mains_of("9104", DAYS)[:-1]
    check("前一個交易日的那一份：日期是前一天、同樣 200 檔同樣欄位；張數、連買、均量都只算到那一天",
          pv["date"] == DAYS[-2] and pv["cols"] == j["cols"] and real_len(pv["rows"]) == 200 and [p[col[c]] for c in ("streak", "d1", "d5", "d10", "d20", "v5", "av20", "shares", "close")]
          == [m.streak_of(ms), ms[-1], sum(ms[-5:]), sum(ms[-10:]), sum(ms[-20:]), 5000, 1000, 100000, 50.0] and p[col["d5"]] != r[col["d5"]], (pv["date"], real_len(pv["rows"]), p))
    check("每月檔：十一月、十二月各一份，每天 200 檔、[主力, 成交量, 收盤]",
          sorted(nov["days"]) == [d for d in DAYS if d < "2026-12"] and sorted(dec["days"]) == [d for d in DAYS if d >= "2026-12"]
          and all(real_len(v) == 200 for v in {**nov["days"], **dec["days"]}.values()) and dec["days"]["2026-12-22"]["9104"] == [100, 1000, 50.0], dec["days"].get("2026-12-22", {}).get("9104"))
    raw_h = open(os.path.join(tmp, "tpex", "broker-main", "hist.json"), encoding="utf-8").read()
    hs = json.loads(raw_h)
    check("每檔每天的分點主力（K 線圖副圖用）：日期跟每月檔一樣、200 檔、數字對齊；最後連續幾天跟名單的連買天數一樣",
          hs["date"] == DAYS[-1] and hs["days"] == DAYS and real_len(hs["rows"]) == 200 and hs["rows"]["9104"] == mains_of("9104", DAYS)
          and all(m.streak_of(v) == j["rows"][c][col["streak"]] for c, v in hs["rows"].items()), (hs["date"], real_len(hs["days"]), hs["rows"].get("9104")))
    check("每檔每天那一份沒有空白（Worker 從字串裡切，不解析整份）", '"9104":[' in raw_h and '"days":["' in raw_h and " " not in raw_h, raw_h[:80])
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
    check("每月檔記得哪幾天存過全市場的量（volAll）", nov.get("volAll") == [d for d in DAYS if d < "2026-12"] and dec.get("volAll") == [d for d in DAYS if d >= "2026-12"], nov.get("volAll"))
    check("股本問不到：沿用上一份的", ok == 0 and j2["rows"]["9104"][col["shares"]] == 100000)

# 前一個交易日那一份的漲跌％：那天自己跑的時候留下來的；同一天晚上再跑一班也不能變空的（2026-12-26 例行檢查）
with tempfile.TemporaryDirectory() as tmp:
    os.makedirs(os.path.join(tmp, "tpex"))

    def prev_pct() -> tuple:
        pv = json.load(open(os.path.join(tmp, "tpex", "broker-main", "prev.json"), encoding="utf-8"))
        return pv["date"], {r[pv["cols"].index("pct")] for r in pv["rows"].values()}

    state["last"] = real_len(DAYS) - 1
    run(tmp)
    state["last"] = real_len(DAYS)
    run(tmp)
    first = prev_pct()
    run(tmp, "--force")
    check("前一天那份有漲跌％，同一天再跑一班還在", first == (DAYS[-2], {1.5}) and prev_pct() == first, (first, prev_pct()))

# 上櫃除權息那天的漲跌：櫃買寫「除息」解析成 None，不能當成 0%
import daytrade_mirror as dm  # noqa: E402

with tempfile.TemporaryDirectory() as tmp:
    os.makedirs(os.path.join(tmp, "tpex", "quotes"))
    with m.gzip.open(os.path.join(tmp, "tpex", "quotes", "2026-12.json.gz"), "wt", encoding="utf-8") as fh:
        json.dump({"days": {"2026-12-22": [["9901", "除息股", 95, 96, 94, 96.0, None, 5000], ["9902", "平盤股", 50, 50, 50, 50.0, 0.0, 5000], ["9903", "漲的", 50, 55, 50, 55.0, 5.0, 5000]]}}, fh)
    got = {c: q["chg"] for c, q in dm.tpex_quotes(tmp, date(2026, 12, 22)).items()}
    check("上櫃除息那天漲跌是空的（不是 0%），平盤才是 0%", got == {"9901": None, "9902": 0.0, "9903": 10.0}, got)

# 圖表的主力少一兩個數字的股票：整檔改用單日頁
def month(folder: str, name: str) -> dict:
    return json.loads(m.gzip.open(m.month_path(folder, name), "rt", encoding="utf-8").read())


m.WORKERS = 1   # 一條一條問，次數才數得準
with tempfile.TemporaryDirectory() as tmp:
    out = os.path.join(tmp, "tpex", "broker-main.json")
    os.makedirs(os.path.join(tmp, "tpex"))
    state.update(short={"9150": {10}, "9151": {3, 30}, "9152": {5}, "9153": {10}, "9154": {7}}, day_down={"9152"}, day_calls=[], shares_down=False,
                 day_none={("9154", DAYS[7])}, zero_vol={("9154", DAYS[7])}, nodata={"9160"}, quote_days=[])
    ok = run(tmp)
    j3 = json.load(open(out, encoding="utf-8")) if os.path.exists(out) else {"rows": {}}
    nov3, dec3 = (month(tmp, x) if ok == 0 else {"days": {}} for x in ("2026-11", "2026-12"))
    check("少一個、少兩個數字的都補回來，數字跟圖表完整時一模一樣；單日頁壞掉的、圖表整個沒資料的不列",
          ok == 0 and real_len(j3["rows"]) == 198 and j3.get("pagesLeft") == 0 and "9152" not in j3["rows"] and "9160" not in j3["rows"] and all(j3["rows"].get(c) == j["rows"][c] for c in ("9150", "9151", "9153")),
          (ok, real_len(j3["rows"]), j3["rows"].get("9153"), j["rows"]["9153"]))
    check("每天都是問單日頁來的（不靠圖表、不猜缺哪天）：三檔各問 32 天，壞掉的那檔問一次就停",
          {c: state["day_calls"].count(c) for c in ("9150", "9151", "9153", "9152")} == {"9150": 32, "9151": 32, "9153": 32, "9152": 1}, {c: state["day_calls"].count(c) for c in ("9150", "9151", "9152", "9153", "9154")})
    check("每月檔有補回來的那幾檔", dec3["days"].get(DAYS[30], {}).get("9151") == [100, 1000, 50.0] and nov3["days"].get(DAYS[3], {}).get("9151") == [-50, 1000, 50.0]
          and nov3["days"].get(DAYS[10], {}).get("9153") == [mains_of("9153", DAYS)[10], 1000, 50.0], nov3["days"].get(DAYS[10], {}).get("9153"))
    check("單日頁沒有合計、那天全市場行情裡也沒有成交量：算 0（有成交卻沒有合計的才不列）", "9154" in j3["rows"] and nov3["days"].get(DAYS[7], {}).get("9154") == [0, 0, 50.0], nov3["days"].get(DAYS[7], {}).get("9154"))
    check("還沒有分點主力的股票：每天的量和收盤照樣存（主力是 null），之後補回來才算得出均量",
          nov3["days"].get(DAYS[0], {}).get("9160") == [None, 1000, 50.0] and dec3["days"].get(DAYS[-1], {}).get("9160") == [None, 1000, 50.0] and dec3["days"].get(DAYS[-1], {}).get("9152") == [None, 1000, 50.0],
          nov3["days"].get(DAYS[0], {}).get("9160"))
    hs3 = json.load(open(os.path.join(tmp, "tpex", "broker-main", "hist.json"), encoding="utf-8"))
    check("每檔每天那一份：只有量、沒有主力的股票不列；補回來的照列；只有量的日子不算一天",
          "9160" not in hs3["rows"] and hs3["rows"].get("9153") == mains_of("9153", DAYS)
          and m.hist_of({"2026-12-01": {"9101": [None, 5, 1.0]}, "2026-12-02": {"9101": [3, 5, 1.0], "9102": [None, 1, 1.0]}, "2026-12-03": {"9102": [-4, 1, 1.0]}, "2026-12-04": {"9101": [9, 5, 1.0]}}, "2026-12-03")
          == {"status": "ok", "date": "2026-12-03", "days": ["2026-12-02", "2026-12-03"], "rows": {"9101": [3, None], "9102": [None, -4]}}, hs3["rows"].get("9153"))
    state["day_calls"], state["quote_days"] = [], []
    ok = run(tmp, "--force")
    j4 = json.load(open(out, encoding="utf-8"))
    n2 = {c: state["day_calls"].count(c) for c in ("9150", "9151", "9152", "9153", "9154")}
    check("再跑一次：存過的日子不再問單日頁（只有最近兩天每班重問、還沒齊的那檔再試一次）、舊日子的行情也不重問",
          ok == 0 and n2 == {"9150": 2, "9151": 2, "9152": 1, "9153": 2, "9154": 2} and sorted(set(state["quote_days"])) == DAYS[-1:] and all(j4["rows"].get(c) == j["rows"][c] for c in ("9150", "9151", "9153")), (n2, real_len(set(state["quote_days"]))))
    state["day_none"] = state["day_none"] | {("9150", DAYS[-2])}
    ok = run(tmp, "--force")
    j5 = json.load(open(out, encoding="utf-8"))
    check("最近兩天重問時單日頁剛好沒有合計：沿用存的，這檔照列、數字不變", ok == 0 and j5["rows"].get("9150") == j["rows"]["9150"], j5["rows"].get("9150"))
    state["day_none"] = state["day_none"] - {("9150", DAYS[-2])}
    # 舊格式的每月檔（沒有 volAll、沒有只有量的那幾列）：補問一次舊日子的全市場行情，之後就不再問
    for name in ("2026-11", "2026-12"):
        mj = month(tmp, name)
        mj.pop("volAll", None)
        mj["days"] = {d: {c: r for c, r in rows.items() if r[0] is not None} for d, rows in mj["days"].items()}
        m.write_gz(m.month_path(tmp, name), mj)
    state["quote_days"] = []
    state["nodata"] = {"9160", "9161"}   # 9161 之前有主力，這一班圖表剛好沒資料
    ok = run(tmp, "--force")
    first = sorted(set(state["quote_days"]))
    check("之前存過主力的股票這一班圖表沒資料：補問舊日子行情時，存的主力不會被「只有量」的那一列蓋掉",
          month(tmp, "2026-11")["days"][DAYS[0]].get("9161") == [mains_of("9161", DAYS)[0], 1000, 50.0], month(tmp, "2026-11")["days"][DAYS[0]].get("9161"))
    state["quote_days"] = []
    ok2 = run(tmp, "--force")
    check("舊格式的每月檔：每個舊日子的全市場行情補問一次、只有量的那幾列補回來，再下一班就不問了",
          ok == 0 and ok2 == 0 and first == DAYS and sorted(set(state["quote_days"])) == DAYS[-1:] and month(tmp, "2026-11")["days"][DAYS[0]].get("9160") == [None, 1000, 50.0], (real_len(first), real_len(set(state["quote_days"]))))

# 單日頁中途連不上、時間用完：問到的先存，下一班接著問；整班照樣寫得出來
with tempfile.TemporaryDirectory() as tmp:
    out = os.path.join(tmp, "tpex", "broker-main.json")
    os.makedirs(os.path.join(tmp, "tpex"))
    state.update(short={"9150": {10}, "9151": {3, 30}, "9153": {10}}, day_down=set(), day_none=set(), zero_vol=set(), nodata=set(), day_calls=[], day_fail_after=40)
    ok = run(tmp)
    j6 = json.load(open(out, encoding="utf-8")) if os.path.exists(out) else {"rows": {}}
    n1 = {c: state["day_calls"].count(c) for c in ("9150", "9151", "9153")}
    part = month(tmp, "2026-11")["days"] if ok == 0 else {}
    check("單日頁問到一半連不上：整班照樣寫（問完的那檔有列、沒問完的不列），連不上幾次就整段停、不會一直等",
          ok == 0 and "9150" in j6["rows"] and "9151" not in j6["rows"] and "9153" not in j6["rows"] and real_len(j6["rows"]) == 198 and real_len(state["day_calls"]) <= 40 + m.PAGE_ERRORS and j6.get("pagesLeft") == 2, (ok, real_len(j6["rows"]), n1, j6.get("pagesLeft")))
    check("問到一半的那檔：問到的 8 天先存進每月檔", [part.get(d, {}).get("9151", [None])[0] for d in DAYS[:9]] == mains_of("9151", DAYS)[:8] + [None], [part.get(d, {}).get("9151", [None])[0] for d in DAYS[:9]])
    state.update(day_calls=[], day_fail_after=None)
    ok = run(tmp)   # 同一天、沒加 --force：上一班記了還有 2 檔沒問完，這班要接著問（不是「已經有了」就結束）
    j7 = json.load(open(out, encoding="utf-8"))
    check("同一晚下一班接著問剩下的：前面問過的 8 天不重問（最近兩天照例重問），三檔都補齊", ok == 0 and {c: state["day_calls"].count(c) for c in ("9150", "9151", "9153")} == {"9150": 2, "9151": 24, "9153": 32}
          and j7.get("pagesLeft") == 0 and all(j7["rows"].get(c) == j["rows"][c] for c in ("9150", "9151", "9153")), ({c: state["day_calls"].count(c) for c in ("9150", "9151", "9153")}, j7.get("pagesLeft")))
    n, before = state["calls"], open(out, "rb").read()
    state["day_calls"] = []
    check("都問完了：再下一班只試問 12 檔就結束", run(tmp) == 0 and state["calls"] - n == 12 and state["day_calls"] == [] and open(out, "rb").read() == before, (state["calls"] - n, state["day_calls"][:3]))
with tempfile.TemporaryDirectory() as tmp:
    out = os.path.join(tmp, "tpex", "broker-main.json")
    os.makedirs(os.path.join(tmp, "tpex"))
    state.update(short={str(c): {4} for c in range(9150, 9162)}, day_calls=[], day_fail_after=0)
    ok = run(tmp)
    check("單日頁整個連不上：錯幾次就整段停（12 檔只試 PAGE_ERRORS 次，不會每檔都等一輪），其他股票照寫",
          ok == 0 and real_len(state["day_calls"]) == m.PAGE_ERRORS and real_len(json.load(open(out, encoding="utf-8"))["rows"]) == 188 and json.load(open(out, encoding="utf-8")).get("pagesLeft") == 12, real_len(state["day_calls"]))
    state.update(short={"9150": {10}, "9151": {3, 30}, "9153": {10}}, day_fail_after=None)
    budget = m.PAGE_BUDGET
    m.PAGE_BUDGET = -1
with tempfile.TemporaryDirectory() as tmp:
    out = os.path.join(tmp, "tpex", "broker-main.json")
    os.makedirs(os.path.join(tmp, "tpex"))
    state.update(day_calls=[])
    ok = run(tmp)
    j8 = json.load(open(out, encoding="utf-8")) if os.path.exists(out) else {"rows": {}}
    check("時間用完：一次單日頁都不問，那幾檔先不列，其他的照寫", ok == 0 and state["day_calls"] == [] and real_len(j8["rows"]) == 197 and j8.get("pagesLeft") == 3, (ok, state["day_calls"][:3], real_len(j8["rows"]), j8.get("pagesLeft")))
    m.PAGE_BUDGET = budget
    state.update(short={}, day_down=set())


def fresh_dir(tmp: str) -> str:
    os.makedirs(os.path.join(tmp, "tpex"))
    return os.path.join(tmp, "tpex", "broker-main.json")


def load(path: str) -> dict:
    return json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {"rows": {}}


# 今天沒成交的股票：前幾天的量照樣要存；圖表少數字、今天又沒成交的不去問單日頁
with tempfile.TemporaryDirectory() as tmp:
    out = fresh_dir(tmp)
    state.update(short={"9155": {4}}, absent={("9170", DAYS[-1])}, zero_vol={("9155", DAYS[-1])}, day_calls=[], quote_days=[], day_down=set(), day_none=set(), nodata=set())
    ok = run(tmp)
    jn = load(out)
    nv, dc = (month(tmp, x) if ok == 0 else {"days": {}} for x in ("2026-11", "2026-12"))
    check("今天沒成交（行情裡沒有這檔）的股票：前幾天的量、收盤照樣存進每月檔，恢復交易時才算得出均量",
          ok == 0 and real_len(jn["rows"]) == 198 and "9170" not in jn["rows"] and nv["days"].get(DAYS[0], {}).get("9170") == [None, 1000, 50.0] and "9170" not in dc["days"].get(DAYS[-1], {"9170": 1}),
          (ok, real_len(jn["rows"]), nv["days"].get(DAYS[0], {}).get("9170")))
    check("圖表少數字、今天又沒成交的：不去問單日頁（今天反正不列）", "9155" not in state["day_calls"] and "9155" not in jn["rows"], state["day_calls"][:3])
    state.update(short={}, absent=set(), zero_vol=set())

# 富邦還沒更新完：不問單日頁、不補舊日子的行情（問了也存不下來，下一班又要重問）
with tempfile.TemporaryDirectory() as tmp:
    out = fresh_dir(tmp)
    state.update(short={"9150": {10}}, late=40, day_calls=[], quote_days=[])
    ok = run(tmp)
    check("富邦還沒更新完（圖表到最新一天的不到九成）：不問單日頁、不補舊日子的行情、什麼都不寫",
          ok == 0 and state["day_calls"] == [] and sorted(set(state["quote_days"])) == DAYS[-1:] and not os.path.exists(out) and not os.path.exists(m.month_path(tmp, "2026-12")), (ok, real_len(state["day_calls"]), real_len(set(state["quote_days"]))))
    state.update(late=0, short={})

# 少數字的股票很多、單日頁又問到一半斷掉：這班齊的不到九成 → 先不發表，但問到的都存，下一班接著問
with tempfile.TemporaryDirectory() as tmp:
    out = fresh_dir(tmp)
    state.update(short={str(c): {10} for c in range(9120, 9150)}, day_calls=[], quote_days=[], day_fail_after=40)
    ok = run(tmp)
    mn = month(tmp, "2026-11") if os.path.exists(m.month_path(tmp, "2026-11")) else {"days": {}}
    check("齊的不到九成：這班先不發表，但問到的單日頁、全市場的量都先存進每月檔",
          ok == 0 and not os.path.exists(out) and mn["days"].get(DAYS[0], {}).get("9120") == [mains_of("9120", DAYS)[0], 1000, 50.0] and mn["days"].get(DAYS[7], {}).get("9121", [None])[0] == mains_of("9121", DAYS)[7]
          and mn.get("volAll") == [d for d in DAYS if d < "2026-12"], (ok, os.path.exists(out), mn["days"].get(DAYS[0], {}).get("9120"), real_len(mn.get("volAll") or [])))
    state.update(day_calls=[], quote_days=[], day_fail_after=None)
    m.WORKERS = 4
    ok = run(tmp)
    m.WORKERS = 1
    jb = load(out)
    nb = {c: state["day_calls"].count(c) for c in ("9120", "9121", "9149")}
    check("下一班接著問（四條線一起問）：問過的不重問、舊日子的行情不重問，全部補齊發表，數字跟圖表完整時一模一樣",
          ok == 0 and real_len(jb["rows"]) == 200 and jb.get("pagesLeft") == 0 and nb == {"9120": 2, "9121": 24, "9149": 32} and sorted(set(state["quote_days"])) == DAYS[-1:]
          and all(jb["rows"].get(c) == j["rows"][c] for c in ("9120", "9121", "9135", "9149")), (ok, real_len(jb["rows"]), nb, real_len(set(state["quote_days"]))))
    state.update(short={})

# 少數幾檔已經跳到下一天、多數還沒有：只算到多數那一天
with tempfile.TemporaryDirectory() as tmp:
    out = fresh_dir(tmp)
    state.update(last=real_len(DAYS) - 1, ahead=set(CODES[:3]) | set(CODES[140:]), day_calls=[], quote_days=[])
    ok = run(tmp)
    ja = load(out)
    check("少數幾檔已經跳到下一天、多數還沒有：整份只算到多數那一天（不會兩天混在一起，也不會只剩那幾檔）",
          ok == 0 and ja.get("date") == DAYS[-2] and real_len(ja["rows"]) == 200 and DAYS[-1] not in state["quote_days"] and DAYS[-1] not in month(tmp, "2026-12")["days"]
          and [ja["rows"]["9250"][col[c]] for c in ("d1", "streak")] == [100, 2] and ja["rows"]["9150"][col["d1"]] == mains_of("9150", DAYS[:-1])[-1],
          (ok, ja.get("date"), real_len(ja["rows"]), sorted(set(state["quote_days"]))[-2:]))
    state.update(last=real_len(DAYS), ahead=set())

# 單日頁沒有合計，但那天的全市場行情沒問到（不知道那天有沒有成交）：不能當 0
with tempfile.TemporaryDirectory() as tmp:
    out = fresh_dir(tmp)
    state.update(short={"9154": {7}}, day_none={("9154", DAYS[7])}, zero_vol={("9154", DAYS[7])}, day_calls=[], quote_days=[])
    first_ok = run(tmp) == 0 and "9154" in load(out)["rows"]
    for name in ("2026-11", "2026-12"):   # 改成舊格式（沒有 volAll），那一天這檔的那一列也拿掉
        mj = month(tmp, name)
        mj.pop("volAll", None)
        mj["days"] = {d: {c: r for c, r in rows.items() if r[0] is not None and not (c == "9154" and d == DAYS[7])} for d, rows in mj["days"].items()}
        m.write_gz(m.month_path(tmp, name), mj)
    state.update(quote_fail={DAYS[7]}, day_calls=[])
    ok = run(tmp, "--force")
    jz = load(out)
    check("單日頁沒有合計、那天的全市場行情又沒問到（不知道有沒有成交）：不當 0，這檔先不列", first_ok and ok == 0 and "9154" not in jz["rows"] and real_len(jz["rows"]) == 199, (first_ok, ok, real_len(jz["rows"])))
    state.update(quote_fail=set(), short={}, day_none=set(), zero_vol=set())

# 時間在一檔問到一半時用完
with tempfile.TemporaryDirectory() as tmp:
    out = fresh_dir(tmp)
    state.update(short={"9150": {10}, "9151": {3, 30}}, day_calls=[], quote_days=[], tick=100)
    ok = run(tmp)
    jt = load(out)
    n = state["day_calls"].count("9150")
    check("時間在一檔問到一半時用完：那一檔就停（不會硬問完 32 天），問到的先存，記下還有 2 檔沒問完",
          ok == 0 and 0 < n < 32 and state["day_calls"].count("9151") == 0 and jt.get("pagesLeft") == 2 and "9150" not in jt["rows"] and real_len(jt["rows"]) == 198
          and month(tmp, "2026-11")["days"][DAYS[0]].get("9150", [None])[0] == mains_of("9150", DAYS)[0], (ok, n, jt.get("pagesLeft"), real_len(jt["rows"])))
    state.update(tick=0, clock=0, short={})

# ---- 連不上、時間用完時，已經存過的股票不能被拿掉；重問沒問成的下一班再問 ----
with tempfile.TemporaryDirectory() as tmp:
    out = fresh_dir(tmp)
    state.update(short={"9150": {10}, "9151": {3, 30}, "9153": {10}}, day_calls=[], quote_days=[], day_fail_after=None, day_raise=set())
    ok1 = run(tmp) == 0
    ja = load(out)
    state.update(day_calls=[], day_fail_after=0)   # 單日頁整個連不上
    ok = run(tmp, "--force")
    jb = load(out)
    check("單日頁整個連不上、但每一天都存過了：三檔照列（數字跟上一班一樣），錯幾次就不再問，記下這 3 檔下一班要重問",
          ok1 and ok == 0 and all(c in jb["rows"] and jb["rows"][c] == ja["rows"][c] for c in ("9150", "9151", "9153")) and real_len(jb["rows"]) == 200
          and real_len(state["day_calls"]) == m.PAGE_ERRORS and jb.get("pagesLeft") == 3 and jb.get("pagesTry") == 1,
          (ok1, ok, real_len(jb["rows"]), real_len(state["day_calls"]), jb.get("pagesLeft"), jb.get("pagesTry"), [c for c in ("9150", "9151", "9153") if c not in jb["rows"]]))
    state.update(day_calls=[], day_fail_after=None)
    ok = run(tmp)   # 沒加 --force：上一班記了還有 3 檔要重問 → 接著問
    jc = load(out)
    check("下一班單日頁好了：只重問那三檔的最近兩天（6 次），問完歸零", ok == 0 and real_len(state["day_calls"]) == 6 and jc.get("pagesLeft") == 0 and real_len(jc["rows"]) == 200,
          (ok, real_len(state["day_calls"]), jc.get("pagesLeft")))
    n, before = state["calls"], open(out, "rb").read()
    check("都問完了：再下一班只試問 12 檔", run(tmp) == 0 and state["calls"] - n == 12 and open(out, "rb").read() == before, state["calls"] - n)
    budget = m.PAGE_BUDGET
    m.PAGE_BUDGET = -1
    state.update(day_calls=[])
    ok = run(tmp, "--force")
    jd = load(out)
    check("時間用完、但每一天都存過了：三檔照列（不能因為重問不了就拿掉）", ok == 0 and state["day_calls"] == [] and real_len(jd["rows"]) == 200 and jd.get("pagesLeft") == 3
          and all(jd["rows"].get(c) == ja["rows"][c] for c in ("9150", "9151", "9153")), (ok, real_len(jd["rows"]), jd.get("pagesLeft")))
    m.PAGE_BUDGET = budget

# ---- 有一檔的單日頁一直連不上：接著問一班沒有進展，後面幾班就不再整份重抓 ----
with tempfile.TemporaryDirectory() as tmp:
    out = fresh_dir(tmp)
    state.update(short={"9150": {10}}, day_raise={"9150"}, day_calls=[], quote_days=[])
    ok = run(tmp)
    j1 = load(out)
    n = state["calls"]
    ok2 = run(tmp)
    j2 = load(out)
    check("第一班有 1 檔沒問到 → 下一班接著問（整份重抓）；還是沒問到＝沒有進展，記成不用再試",
          ok == 0 and ok2 == 0 and j1.get("pagesLeft") == 1 and j1.get("pagesTry") == 0 and "9150" not in j1["rows"] and real_len(j1["rows"]) == 199
          and state["calls"] - n > 100 and j2.get("pagesLeft") == 1 and j2.get("pagesTry") == m.PAGE_TRIES, (ok, ok2, j1.get("pagesLeft"), j1.get("pagesTry"), state["calls"] - n, j2.get("pagesLeft"), j2.get("pagesTry")))
    n, before = state["calls"], open(out, "rb").read()
    check("再下一班：只試問 12 檔就結束（不會每班整份重抓）", run(tmp) == 0 and state["calls"] - n == 12 and open(out, "rb").read() == before, state["calls"] - n)
    state.update(last=real_len(DAYS) - 1)   # 富邦倒退回前一天
    n = state["calls"]
    check("富邦倒退回前一天：加了 --force 也不拿舊的蓋掉新的", run(tmp, "--force") == 0 and open(out, "rb").read() == before and state["calls"] - n == 12, state["calls"] - n)
    state.update(last=real_len(DAYS), day_raise=set())

# ---- 六檔各自連不上（中間有問到的）：不算「整個連不上」，後面的股票照問 ----
with tempfile.TemporaryDirectory() as tmp:
    out = fresh_dir(tmp)
    state.update(short={str(c): {10} for c in range(9150, 9158)}, day_raise={"9150", "9151", "9152", "9154", "9155", "9156"}, day_calls=[], quote_days=[])
    ok = run(tmp)
    j3 = load(out)
    check("六檔各自連不上、中間有問到的：不整段停，問得到的兩檔照列，記下 6 檔沒問完",
          ok == 0 and "9153" in j3["rows"] and "9157" in j3["rows"] and real_len(j3["rows"]) == 194 and j3.get("pagesLeft") == 6, (ok, real_len(j3["rows"]), j3.get("pagesLeft"), "9157" in j3["rows"]))
    state.update(short={}, day_raise=set())

# ---- 舊格式的每月檔、那一天的全市場行情又沒補到：那天沒有量的股票，量不能當 0（給空的） ----
with tempfile.TemporaryDirectory() as tmp:
    out = fresh_dir(tmp)
    state.update(short={"9154": {7}}, day_calls=[], quote_days=[])
    first_ok = run(tmp) == 0 and load(out)["rows"].get("9154", [None] * 20)[col["v5"]] is not None
    for name in ("2026-11", "2026-12"):   # 改成舊格式（沒有 volAll），倒數第三天這檔的那一列拿掉
        mj = month(tmp, name)
        mj.pop("volAll", None)
        mj["days"] = {d: {c: r for c, r in rows.items() if r[0] is not None and not (c == "9154" and d == DAYS[-3])} for d, rows in mj["days"].items()}
        m.write_gz(m.month_path(tmp, name), mj)
    state.update(quote_fail={DAYS[-3]}, day_calls=[])
    ok = run(tmp, "--force")
    jv = load(out)
    r54, r50 = jv["rows"].get("9154"), jv["rows"].get("9150")
    check("舊格式那一天沒有這檔的量、行情又沒補到：這檔照列，但 5／10／20 日的量和均量給空的（不能少算一天）；別檔照常",
          first_ok and ok == 0 and r54 is not None and [r54[col[c]] for c in ("v5", "v10", "v20", "av20")] == [None] * 4 and r54[col["v1"]] is not None
          and r50 is not None and all(r50[col[c]] is not None for c in ("v5", "v20", "av20")), (first_ok, ok, r54 and [r54[col[c]] for c in ("v1", "v5", "v10", "v20", "av20")]))
    state.update(quote_fail=set(), day_calls=[])
    ok = run(tmp, "--force")   # 下一班行情補到了
    r54 = load(out)["rows"].get("9154")
    check("下一班那天的行情補到了：量回來", ok == 0 and r54 is not None and all(r54[col[c]] is not None for c in ("v5", "v10", "v20", "av20")), r54 and [r54[col[c]] for c in ("v5", "v20", "av20")])
    state.update(short={})

# ---- 圖表完整的股票太少（大半是少數字的）：問到的單日頁、全市場的量照樣存進每月檔，下一班才接得下去 ----
with tempfile.TemporaryDirectory() as tmp:
    out = fresh_dir(tmp)
    state.update(short={str(c): {10} for c in range(9112, 9240)}, day_calls=[], quote_days=[], tick=30)   # 128 檔少數字 → 圖表完整的只剩 72 檔（不到一天最少的 100 筆）；時間只夠問一部分
    ok = run(tmp)
    md = month(tmp, "2026-12") if os.path.exists(m.month_path(tmp, "2026-12")) else {"days": {}, "volAll": []}
    asked1 = real_len(state["day_calls"])
    check("圖表完整的不到 100 檔、這班也沒發表：每月檔照樣存（全市場的量、問到的單日頁都留著）",
          ok == 0 and not os.path.exists(out) and asked1 > 0 and DAYS[-1] in md["days"] and real_len(md["days"][DAYS[-1]]) >= 200 and DAYS[-1] in md.get("volAll", []),
          (ok, os.path.exists(out), asked1, real_len(md["days"].get(DAYS[-1], {}))))
    state.update(day_calls=[], quote_days=[])
    ok = run(tmp)
    check("下一班：全市場的量不用再問舊日子（只問最新一天）", ok == 0 and sorted(set(state["quote_days"])) == DAYS[-1:], sorted(set(state["quote_days"]))[:4])
    state.update(tick=0, clock=0, short={})

print("\n" + ("全部通過" if not bad else f"{bad} 項沒過"))
sys.exit(1 if bad else 0)
