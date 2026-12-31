"""權證、可轉債、主動式 ETF 持股鏡像（stock_tags_mirror.py）的本機檢查：不連線，資料全部是編的。
上市權證那張表從開發環境連不到，格式照後端 warrant_main_force.py 正式站在用的同一張表編（欄位：證券代號、證券名稱、成交金額、標的代號）。
跑法：python3 scripts/stock_tags_mirror_check.py     改 stock_tags_mirror.py 要跑，全部通過才推。"""

import inspect
import io
import json
import os
import re
import sys
import tempfile
from collections import Counter
from contextlib import redirect_stderr, redirect_stdout
from datetime import date, datetime

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import stock_tags_mirror as m  # noqa: E402

bad = 0


def check(name: str, ok: bool, detail=None) -> None:
    global bad
    bad += not ok
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok or detail is None else f"\n        → {str(detail)[:700]}"))


def raises(call) -> bool:
    try:
        call()
    except Exception:  # noqa: BLE001
        return True
    return False


def tse(day: str, unders: list[str], **over):
    """證交所那張表：前面還有一張沒有代號的大盤統計表。"""
    fields = ["證券代號", "證券名稱", "成交股數", "成交金額", "標的代號", "標的證券"]
    data = [[f"0{i:04d}{'P' if over.get('put') else ''}", "甲乙丙", "0", "0" if i % 2 else "1,000", u, "甲"] for i, u in enumerate(unders)]
    return {"stat": "OK", "date": day.replace("-", ""), "tables": [{"title": "大盤統計資訊", "fields": ["項目", "數值"], "data": [["甲", "1"]]}, {"fields": over.get("fields", fields), "data": data}]}


def otc(rows):
    """rows＝[(權證代號, 標的, 認購／認售, 到期日)]"""
    return [{"Date": "1151230", "Code": c, "Name": "甲", "ListedDate": "20260101", "ExpiryDate": e, "UnderlyingStockCode": u, "Type": t} for c, u, t, e in rows]


def cb(code, **over):
    return {"Date": "20261230", "IssuerCode": code[:4], "IssuerName": "甲", "BondCode": code, "ShortName": "甲" + code[4:], "MaturityDate": "20291210", "IssueAmount": "800000000", "OutstandingAmount": "612300000",
            "ListingDate": "20250610", "ListingStatus": "2", "PutOptionDate": "20271210", "Conversion/ExchangePriceAtIssuance": "36.5000", "Conversion/ExchangePeriodStartDate": "20250911",
            "Conversion/ExchangePeriodEndDate": "20291210", **over}


m.LEAST = {"TSE": 4, "OTC": 3, "cb": 2}
D = "2026-12-30"
CALL, PUT = ["9101", "9101", "9102", "9101", " 9103 ", "指數"], ["9102", "9101"]

# 上市權證
got = m.twse_warrants(tse(D, CALL), D)
check("上市權證：照列數算，沒成交的也算；標的不是代號的不要", Counter(got) == {"9101": 3, "9102": 1, "9103": 1}, got)
check("上市權證：沒有表（休市、還沒公布）回空的", m.twse_warrants({"stat": "很抱歉，沒有符合條件的資料!"}, D) == [] and m.twse_warrants({"tables": [{"fields": ["證券代號", "標的代號"], "data": []}]}, D) == [])
check("上市權證：日期不是問的那天、少了標的代號那一欄就丟錯", raises(lambda: m.twse_warrants(tse("2026-12-29", CALL), D)) and raises(lambda: m.twse_warrants(tse(D, CALL, fields=["證券代號", "證券名稱", "a", "b", "c", "d"]), D)))
asked: list[str] = []


def fake_tse(url):
    asked.append(url)
    ymd, kind = url.split("date=")[1][:8], url.split("type=")[1].split("&")[0]
    return tse(D, PUT if kind == "0999P" else CALL, put=kind == "0999P") if ymd == "20261230" else {"stat": "很抱歉"}


waits: list[float] = []
got = m.warrants_tse(date(2027, 1, 3), fake_tse, waits.append)      # 週日：往回找到 12/30（中間 1/1、12/31 沒資料）
check("上市權證：往回找到最近有資料的那一天，認購、認售分開算", got == {"date": D, "m": {"9101": [3, 1], "9102": [1, 1], "9103": [1, 0]}}, got)
check("不問週末、沒有資料的那天只問一次、每次之間有停", [u.split("date=")[1][:8] for u in asked] == ["20270101", "20261231", "20261230", "20261230"] and len(waits) == 3 and min(waits) >= 3, [asked, waits])
check("上市權證：檔數少得不合理就不用", raises(lambda: m.warrants_tse(date(2026, 12, 30), lambda u: tse(D, ["9101"]) if u.endswith("0999&response=json") else tse(D, ["9102"]), lambda s: None)))

# 上櫃權證
rows = otc([("72001U", "9201", "認購", "20270201"), ("72002U", "9201", "認購", "20261230"), ("72003P", "9201", "認售", "20270201"), ("72004U", "9202", "認購", "20261229"), ("72001U", "9201", "認購", "20270201"), ("72005U", "00999B", "認購", "20270301")])
check("上櫃權證：過期的、重複的不算；當天到期還算", m.warrants_otc(rows) == {"date": D, "m": {"00999B": [1, 0], "9201": [2, 1]}}, m.warrants_otc(rows))
check("上櫃權證：種類看不懂就丟錯", raises(lambda: m.warrants_otc(otc([("1", "9201", "牛證", "20270101")] * 5))))

# 可轉債
rows = [cb("91012"), cb("91011", OutstandingAmount="800000000"), cb("920101", **{"Conversion/ExchangePriceAtIssuance": "", "PutOptionDate": " "}), cb("93011", ListingStatus="5"), cb("93021", OutstandingAmount="0"), cb("93031", MaturityDate="20261229"), cb("93041", ListingDate="")]
got = m.bonds(rows)
check("可轉債：只留掛牌中、還有餘額、沒到期的；同一檔的照債券代號排", got["date"] == D and {k: [x[0] for x in v] for k, v in got["m"].items()} == {"9101": ["91011", "91012"], "9201": ["920101"]}, got)
check("可轉債：金額換成億、日期換成西元，沒有的是空的", got["m"]["9101"][1] == ["91012", "甲2", "2025-06-10", "2029-12-10", 8.0, 6.123, 36.5, "2025-09-11", "2029-12-10", "2027-12-10"] and got["m"]["9201"][0][6] is None and got["m"]["9201"][0][9] == "", got["m"])

# ETF 和整份
with tempfile.TemporaryDirectory() as tmp:
    folder = os.path.join(tmp, "tpex")
    os.makedirs(folder)
    book = {"2026-12-30": {"0091A": [["9101", "甲", 2_000_000, 5.126], ["9102", "乙", 30_400, 0.4], ["US123", "外", 9, 1]]},
            "2026-12-29": {"0091A": [["9101", "甲", 1_500_000, 4], ["9103", "丙", 1000, 1]], "0092A": [["9101", "甲", 800_000, 1.2]]},
            "2026-12-28": {"0091A": [["9101", "甲", 9, 4]]}}
    for d, e in book.items():
        with open(os.path.join(folder, f"etf-{d}.json"), "w", encoding="utf-8") as fh:
            json.dump({"date": d, "etfs": {k: {"name": "主動" + k, "rows": v} for k, v in e.items()}}, fh)
    with open(os.path.join(folder, "etf-index.json"), "w", encoding="utf-8") as fh:
        json.dump(sorted(book, reverse=True), fh)
    got = m.etfs(folder)
    check("主動式 ETF：每一檔用自己最近的一份、寫自己的日期；股數換張，跟前一份比增減；前一份沒有這檔 ETF 就不寫增減；賣光的不列",
          got["funds"] == [["0091A", "主動0091A", "2026-12-30", "2026-12-29"], ["0092A", "主動0092A", "2026-12-29", None]]
          and got["m"] == {"9101": [[0, 2000, 5.13, 500], [1, 800, 1.2, None]], "9102": [[0, 30, 0.4, 30]]}, got)
    NOW, path = datetime(2026, 12, 30, 23, 10, tzinfo=m.TW), os.path.join(folder, "stock-tags.json")

    def run(get, now=NOW):
        with redirect_stdout(io.StringIO()) as out, redirect_stderr(io.StringIO()) as err:
            code = m.main([tmp], now, get, lambda s: None)
        return code, out.getvalue() + err.getvalue()

    OTC = otc([(f"7200{i}U", "9201", "認購", "20270201") for i in range(5)])

    def fine(url):
        return OTC if url == m.OTC_URL else rows if url == m.CB_URL else fake_tse(url)

    code, _ = run(fine)
    with open(path, encoding="utf-8") as fh:
        first = json.load(fh)
    check("整份：四段都有、各寫各的日期", code == 0 and first["status"] == "ok" and set(first["war"]) == {"TSE", "OTC"} and first["war"]["OTC"]["m"] == {"9201": [5, 0]} and first["cb"]["date"] == D and first["etf"]["date"] == D, first)
    before = os.stat(path).st_mtime_ns
    code, text = run(fine, NOW.replace(minute=30))
    check("內容沒變就不重寫（不會多一個 commit）", code == 0 and os.stat(path).st_mtime_ns == before and "一樣" in text, text)

    def broken(url):
        if url == m.OTC_URL or "twse" in url:
            raise OSError("斷線")
        return [cb("91011"), cb("94011")]

    code, text = run(broken, NOW.replace(day=31))
    with open(path, encoding="utf-8") as fh:
        second = json.load(fh)
    check("兩個來源壞掉：那兩段留著上一次的，抓得到的照樣更新，訊息寫清楚哪幾段沒更新", code == 0 and second["war"] == first["war"] and list(second["cb"]["m"]) == ["9101", "9401"] and "上市權證" in text and "上櫃權證" in text, text)
    os.remove(os.path.join(folder, "etf-index.json"))
    keep = open(path, encoding="utf-8").read()

    def dead(url):
        raise OSError("斷線")

    code, _ = run(dead)
    check("四段都抓不到：不寫檔、回錯誤碼（工作流程會變紅）", code == 1 and open(path, encoding="utf-8").read() == keep)
    asked.clear()
    run(fine, datetime(2026, 12, 31, 7, 35, tzinfo=m.TW))
    check("早上那一班從前一天看起（當天的還沒有）", "20261231" not in asked[0] and "20261230" in asked[0], asked[:2])

spec = inspect.signature(m.fetch).parameters
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".github", "workflows", "stock-tags.yml"), encoding="utf-8") as fh:
    limit = int(re.search(r"timeout-minutes: (\d+)", fh.read()).group(1))
worst = 3 * (spec["attempts"].default * spec["timeout"].default + sum(m.PAUSE * (i + 2) for i in range(spec["attempts"].default - 1))) / 60
check(f"三個來源全部卡住到逾時（{worst:.1f} 分），還是趕得上工作流程的 {limit} 分鐘（留 4 分鐘給取檔、存檔）：不會一份都沒寫就被砍掉", worst <= limit - 4, worst)

print("\n" + (f"❌ {bad} 項沒過" if bad else "✅ 全部通過"))
sys.exit(1 if bad else 0)
