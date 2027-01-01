"""以前的法人、融資（chips_old_mirror.py）的本機檢查：不連線，表格全部用假的數字。
跑法：python3 scripts/chips_old_mirror_check.py     改 chips_old_mirror.py 要跑，全部通過才推。"""

from __future__ import annotations

import os
import re
import sys
import tempfile
from datetime import date
from urllib.error import HTTPError

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import chips_old_mirror as m  # noqa: E402

bad = []


def check(name, ok, detail=""):
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f"\n        → {detail}"))
    if not ok:
        bad.append(name)


def boom(f):
    try:
        f()
    except Exception as e:  # noqa: BLE001
        return f"{type(e).__name__}: {e}"
    return ""


TI = ["證券代號", "證券名稱", "外陸資買進股數(不含外資自營商)", "外陸資賣出股數(不含外資自營商)", "外陸資買賣超股數(不含外資自營商)", "外資自營商買進股數", "外資自營商賣出股數", "外資自營商買賣超股數",
      "投信買進股數", "投信賣出股數", "投信買賣超股數", "自營商買賣超股數", "自營商買進股數(自行買賣)", "自營商賣出股數(自行買賣)", "自營商買賣超股數(自行買賣)", "自營商買進股數(避險)", "自營商賣出股數(避險)", "自營商買賣超股數(避險)", "三大法人買賣超股數"]
OI = ["代號", "名稱"] + ["買進股數", "賣出股數", "買賣超股數"] * 7 + ["三大法人買賣超股數合計"]
TM = ["代號", "名稱", "買進", "賣出", "現金償還", "前日餘額", "今日餘額", "次一營業日限額", "買進", "賣出", "現券償還", "前日餘額", "今日餘額", "次一營業日限額", "資券互抵", "註記"]
OM = ["代號", "名稱", "前資餘額(張)", "資買", "資賣", "現償", "資餘額", "資屬證金", "資使用率(%)", "資限額", "前券餘額(張)", "券賣", "券買", "券償", "券餘額", "券屬證金", "券使用率(%)", "券限額", "資券相抵(張)", "備註"]
CLOSED = {"2026-02-27"}
ASKED = []


def fake(url, drop=None, short=None):
    ASKED.append(url)
    d = re.sub(r"\D", "", re.search(r"date=([\d/]+)", url).group(1))
    day = f"{d[:4]}-{d[4:6]}-{d[6:]}"
    kind = "ti" if "T86" in url else "tm" if "MI_MARGN" in url else "oi" if "dailyTrade" in url else "om"
    if drop and (day, kind) == drop:
        raise OSError("斷線")
    if day in CLOSED:
        return {"stat": "很抱歉，沒有符合條件的資料!"} if kind in ("ti", "tm") else {"stat": "ok", "date": d, "tables": [{"fields": OI if kind == "oi" else OM, "data": []}]}
    n = 3 if short == (day, kind) else 1100
    if kind == "ti":
        return {"stat": "OK", "date": d, "fields": TI, "data": [["0091", "假基金"] + ["9"] * 17] + [[str(1000 + i), "甲", "0", "0", "-1,000", "0", "0", "300", "0", "0", "2,000", "-50"] + ["0"] * 7 for i in range(n)]}
    if kind == "oi":
        return {"stat": "ok", "date": d, "tables": [{"fields": OI, "data": [[str(3000 + i), "乙"] + ["1"] * 8 + ["5,000", "1", "1", "-700", "1", "1", "1", "1", "1", "1", "1", "1", "80", "9"] for i in range(n)]}, {"fields": [], "data": []}]}
    if kind == "tm":
        return {"stat": "OK", "date": d, "tables": [{}, {"fields": TM, "data": [[str(1000 + i), "甲", "1", "1", "1", "1", "1,234", "1", "1", "1", "1", "1", "56", "1", "0", ""] for i in range(n)]}]}
    return {"stat": "ok", "date": d, "tables": [{"fields": OM, "data": [[str(3000 + i), "乙", "1", "1", "1", "1", "777", "1", "1", "1", "1", "1", "1", "1", "8", "1", "1", "1", "0", ""] for i in range(n)]}]}


D = date(2026, 3, 10)
got = m.one_day(D, fake, lambda s: None)
check("四張表：外資＝外陸資＋外資自營商，上櫃照位置拿合計，只留四碼的股票", got["inst"]["1001"] == [-700, 2000, -50] and got["inst"]["3001"] == [5000, -700, 80] and "0091" not in got["inst"], [got["inst"].get("1001"), got["inst"].get("3001")])
check("融資、融券餘額", got["margin"]["1001"] == [1234, 56] and got["margin"]["3001"] == [777, 8] and got["n"] == [1100, 1100, 1100, 1100], [got["margin"].get("3001"), got["n"]])
ASKED.clear()
check("沒開盤的日子回 None，而且不會再去問融資", m.one_day(date(2026, 2, 27), fake, lambda s: None) is None and len(ASKED) == 2, ASKED)
check("只有一部分（一張表太少檔）不收", "不完整" in boom(lambda: m.one_day(D, lambda u: fake(u, short=("2026-03-10", "om")), lambda s: None)))
check("斷線：問三次還是不行就丟錯", "斷線" in boom(lambda: m.one_day(D, lambda u: fake(u, drop=("2026-03-10", "tm")), lambda s: None)))
check("回的日期不一樣、欄位換了都丟錯，不猜", "不是 2026-03-11" in boom(lambda: m.parse("ti", fake("T86?date=20260310"), "2026-03-11")) and "欄位不符" in boom(lambda: m.parse("oi", {"stat": "ok", "date": "20260310", "tables": [{"fields": OI[:-1], "data": [["1"] * 23]}]}, "2026-03-10")) and "stat" in boom(lambda: m.parse("ti", {"stat": "系統忙碌"}, "2026-03-10")))
with tempfile.TemporaryDirectory() as tmp:
    kw = {"sleep": lambda s: None, "first": date(2026, 2, 26), "last": date(2026, 3, 4)}
    a = m.run(tmp, 3, 45, get=fake, **kw)
    check("一班只做幾天：從新的開始", a["days"] == ["2026-03-02", "2026-03-03", "2026-03-04"] and a["left"] == 2 and not a["done"], a)
    b = m.run(tmp, 99, 45, get=lambda u: fake(u, drop=("2026-02-26", "ti")), **kw)
    check("下一班接著補；假日記下來；失敗的那天留著下次再試", b["off"] == ["2026-02-27"] and b["left"] == 1 and len(b["bad"]) == 1 and not b["done"], b)
    c = m.run(tmp, 99, 45, get=fake, **kw)
    check("補完：done，兩個月份各一個檔", c["done"] and sorted(os.listdir(os.path.join(tmp, m.OUT))) == ["2026-02.json.gz", "2026-03.json.gz", "index.json"] and sorted(m.read(os.path.join(tmp, m.OUT, "2026-03.json.gz"))["days"]) == ["2026-03-02", "2026-03-03", "2026-03-04"], c)
    ASKED.clear()
    p = os.path.join(tmp, m.OUT, "index.json")
    was = open(p).read()
    d = m.run(tmp, 99, 45, get=fake, **kw)
    check("都補完以後再跑：不送請求、檔案不動", not ASKED and d["asked"] == 0 and d["done"] and open(p).read() == was, [len(ASKED), d["asked"]])
with tempfile.TemporaryDirectory() as tmp:
    tries = []

    def stop(url):                                       # 第三天起證交所不讓問
        tries.append(url)
        if "20260302" in url:
            raise HTTPError(url, 307, "Temporary Redirect", None, None)
        return fake(url)
    f = m.run(tmp, 99, 45, get=stop, **kw)
    check("網站不讓問了：不重試、這班就停，前面抓到的照存", f["days"] == ["2026-03-03", "2026-03-04"] and f["asked"] == 3 and "307" in f["bad"][0] and sum("20260302" in u for u in tries) == 1, [f["days"], f["asked"], f["bad"]])
with tempfile.TemporaryDirectory() as tmp:
    t = iter(range(0, 10 ** 6, 100))
    e = m.run(tmp, 99, 5, get=fake, clock=lambda: next(t), **kw)
    check("時間到就先存", 0 < e["asked"] < 4 and len(e["days"]) == e["asked"], e["asked"])
print("\n" + (f"有 {len(bad)} 項沒過" if bad else "全部通過"))
sys.exit(1 if bad else 0)
