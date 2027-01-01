"""收集派發鏡像（broker_count_mirror.py）的本機檢查：不連線，網頁全部用假的（91xx～92xx 編的代號）。
跑法：python3 scripts/broker_count_mirror_check.py     改 broker_count_mirror.py 要跑，全部通過才推。"""

import io
import json
import os
import sys
import tempfile
from contextlib import redirect_stdout

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import broker_count_mirror as m  # noqa: E402

bad = 0


def check(name: str, ok: bool, detail=None) -> None:
    global bad
    bad += not ok
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok or detail is None else f"\n        → {str(detail)[:700]}"))


def page(rows, hoist=()) -> str:
    """假的個股頁：rows＝[(日期, 買賣家數差)]（新到舊，跟真的一樣）；hoist＝這幾個值改成用參數帶（真的網頁重複出現的值會這樣）。"""
    names, args, items = [], [], []

    def ref(v):
        if v in hoist:
            if v not in args:
                names.append("abcdefgh"[len(names)])
                args.append(v)
            return names[args.index(v)]
        return v

    for day, diff in rows:
        d = '"' + day.replace("-", "\\u002F") + '"'
        items.append("{formattedDate:%s,price:%s,buyerSellerDifference:%s,netBuySell:12,fiveDayConcentration:1.5,twentyDayConcentration:-.7}"
                     % (ref(d), ref("117.5"), ref("null" if diff is None else str(diff))))
    body = '{layout:"default",fetch:{"x:0":{title:"a,b)(c",tableData:[' + ",".join(items) + "],isLoading:!1}}}"
    return "<html><script>window.__NUXT__=(function(" + ",".join(names) + "){return " + body + "}(" + ",".join(args) + "));</script></html>"


# ---- 解析 ----
p = m.parse_page(page([("2026-12-24", -274), ("2026-12-23", 39), ("2026-12-22", 0)]))
check("解析：買賣家數差反過來＝收集派發（正＝收集）、0 也算有資料、日期補成橫線", p == {"2026-12-24": 274, "2026-12-23": -39, "2026-12-22": 0}, p)
p = m.parse_page(page([("2026-12-24", -274), ("2026-12-23", -274), ("2026-12-22", 5)], hoist=("-274", "117.5", '"2026\\u002F12\\u002F22"')))
check("重複的值被換成參數名字（數字、日期都會）也對得回來", p == {"2026-12-24": 274, "2026-12-23": 274, "2026-12-22": -5}, p)
p = m.parse_page(page([("2026-12-24", None), ("2026-12-23", 7)]))
check("那天沒有數字（null）：不列那天，其他天照給", p == {"2026-12-23": -7}, p)
check("表格是空的（這一檔沒有分點資料）：回空的、不是版面壞掉", m.parse_page(page([])) == {})
check("版面改了一律回 None，不能硬算：沒有那一段、沒有表格、參數個數對不上、有一列格式不對、日期不是日期",
      all(m.parse_page(x) is None for x in (
          "", "<html>登入</html>", "<script>window.__NUXT__=(function(a){return {fetch:{}}}(1));</script>",
          page([("2026-12-24", 1)]).replace("}(", "}(9,"),
          page([("2026-12-24", 1), ("2026-12-23", 2)]).replace("netBuySell:12,fiveDay", "fiveDay", 1),
          page([("2026-12-24", 1)]).replace("2026\\u002F12\\u002F24", "today"))))
check("字串裡的逗號、括號不會把參數切錯", m.split_args('1,"a,b)(c",-.5,"x\\"y,z",[1,2],{a:1,b:2}') == ["1", '"a,b)(c"', "-.5", '"x\\"y,z"', "[1,2]", "{a:1,b:2}"])
check("常數：整數、小數、負的、字串；其他回 None", [m.literal(x) for x in ("12", "-7", ".5", "-1e3", '"a\\u002Fb"', "null", "void 0", "!0", "a")] == [12, -7, 0.5, -1000.0, "a/b", None, None, None, None])
check("連續天數：正＝收集、負＝派發；0、沒有資料都會中斷；最後一天是 0 或沒有就是 0",
      [m.streak_of(x) for x in ([1, 2, 0, 3, 4], [-1, -2], [3, 0], [], [5, -1], [1, 1, 1], [2, None, 3], [4, None])] == [2, -2, 0, 0, -1, 3, 1, 0])

# ---- 整個流程（假的網頁）----
D = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"]
CODES = [str(9100 + i) for i in range(10)]
SITE: dict[str, list] = {}
asked: list[str] = []
down: set[str] = set()


ALT: dict[str, str] = {}
alt_asked: list[str] = []


def alt_page(day, rows, status=0) -> str:
    """第二個來源的假回應：rows＝[(買進股數, 賣出股數)]，一列一個分點。"""
    return json.dumps({"ResultSet": {"TAGID": "x", "StatusCode": status, "DataLength": len(rows), "Result": [
        {"V1": day.replace("-", "/"), "V2": "9A%02d" % i, "V3": "分點", "V4": str(b), "V5": str(v), "V6": "1000", "V7": "1"} for i, (b, v) in enumerate(rows)]}})


def fake_fetch(url: str, **_k) -> bytes:
    if "twstockdata" in url:
        code = url.split("&a=")[1].split("&")[0]
        alt_asked.append(code)
        if ALT.get(code) == "down":
            raise OSError("連不上")
        return ALT.get(code, alt_page("2026-01-01", [])).encode()
    code = url.split("/stock/")[1].split("?")[0]
    asked.append(code)
    if code in down:
        raise OSError("連不上")
    return page(SITE.get(code, [])).encode()


m.fetch = fake_fetch
m.PAUSE = m.ALT_PAUSE = 0
m.PROBE = ["9100", "9101"]
m.MIN_DAY_ROWS = 3

# ---- 第二個來源 ----
p = m.parse_alt(alt_page("2026-12-24", [(500, 0), (0, 300), (0, 20), (1000, 1000), (0, 5)]))
check("第二個來源：有賣出的家數 − 有買進的家數（同一家有買也有賣，兩邊各算一家；零股也算一家）", p == {"2026-12-24": 2}, p)
check("第二個來源：沒有成交＝空的；格式不對、狀態不是 0、日期不只一天、數字不是數字＝None（不硬算）",
      m.parse_alt(alt_page("2026-12-24", [])) == {} and all(m.parse_alt(x) is None for x in (
          "", "<html>", "{}", '{"ResultSet":{"StatusCode":0}}', alt_page("2026-12-24", [(1, 0)], status=9),
          alt_page("2026-12-24", [(1, 0)]).replace('"V4": "1"', '"V4": "x"'), alt_page("2026-12-24", [(1, 0)]).replace("2026/12/24", "今天"),
          alt_page("2026-12-24", [(1, 0), (0, 1)]).replace("2026/12/24", "2026/12/23", 1), alt_page("2026-12-24", [(1, 0)]).replace('"V5": "0"', '"V5": "-3"'))))


def run(folder: str, *extra: str) -> tuple[int, str]:
    asked.clear()
    alt_asked.clear()
    buf = io.StringIO()
    old = sys.argv
    sys.argv = ["x", folder, *extra]
    try:
        with redirect_stdout(buf):
            rc = m.main()
    finally:
        sys.argv = old
    return rc, buf.getvalue()


def read(folder: str, name: str):
    with open(os.path.join(folder, "tpex", name), encoding="utf-8") as fh:
        return fh.read()


with tempfile.TemporaryDirectory() as tmp:
    rc, out = run(tmp)
    check("還沒有分點主力那份（不知道要抓哪些股票）：不抓、不算失敗", rc == 0 and not asked and "不知道要抓哪些" in out, out)
    os.makedirs(os.path.join(tmp, "tpex"))
    with open(os.path.join(tmp, "tpex", "broker-main.json"), "w", encoding="utf-8") as fh:
        json.dump({"status": "ok", "rows": {c: [] for c in CODES + ["00910", "910A"]}}, fh)

    # 第一班：12/23 為止每一檔都有；9100 連續收集 3 天、9101 連續派發 2 天
    for i, c in enumerate(CODES):
        SITE[c] = [(D[2], -(i + 1)), (D[1], -(i + 1) if i != 1 else 4), (D[0], -1 if i == 0 else 9)]
    SITE["9101"] = [(D[2], 6), (D[1], 4), (D[0], -3)]
    rc, out = run(tmp)
    cur, hist = json.loads(read(tmp, "broker-count.json")), read(tmp, "broker-count/hist.json")
    check("第一班：每一檔都問（先試問的那兩檔不重複算也沒關係）、不是四碼數字的代號不問", rc == 0 and set(asked) == set(CODES) and cur["count"] == 10 and cur["late"] == 0, {"asked": asked, "out": out})
    check("摘要：日期、欄位、連續天數、當天、5 日合計", cur["date"] == D[2] and cur["cols"] == ["streak", "c1", "c5", "c10", "c20"] and cur["rows"]["9100"] == [3, 1, 3, 3, 3] and cur["rows"]["9101"] == [-2, -6, -7, -7, -7] and cur["tries"] == 0, cur["rows"])
    check("每天那份：沒有空白（Worker 直接從字串切一檔）、日期舊到新、跟日期對齊", " " not in hist and json.loads(hist)["days"] == D[:3] and json.loads(hist)["rows"]["9101"] == [3, -4, -6], hist[:200])
    prev = json.loads(read(tmp, "broker-count/prev.json"))
    check("前一天那份：算到前一個交易日", prev["date"] == D[1] and prev["rows"]["9100"] == [2, 1, 2, 2, 2] and prev["rows"]["9101"] == [-1, -4, -1, -1, -1], prev["rows"])

    rc, out = run(tmp)
    check("同一天再跑、每一檔都到了：只試問、不整個重抓", rc == 0 and asked == ["9100", "9101"] and "不用抓" in out, {"asked": asked, "out": out})

    # 新的一天 12/24：只有 4 檔的網頁換新了（不到一半）→ 先不把 12/24 當最新一天發表，但問到的留著
    for c in CODES[:4]:
        SITE[c] = [(D[3], -20)] + SITE[c]
    rc, out = run(tmp)
    cur, h = json.loads(read(tmp, "broker-count.json")), json.loads(read(tmp, "broker-count/hist.json"))
    check("新的一天只到四成：最新一天還是前一天，問到的那四檔留在每天那份", rc == 0 and cur["date"] == D[2] and cur["count"] == 10 and h["days"] == D and h["rows"]["9100"][3] == 20 and h["rows"]["9105"][3] is None, {"cur": cur["date"], "days": h["days"]})

    # 下一班：再多 4 檔換新（共 8 檔），只問還沒到的那 6 檔；9108 連不上
    for c in CODES[4:8]:
        SITE[c] = [(D[3], 15)] + SITE[c]
    down.add("9108")
    rc, out = run(tmp)
    cur = json.loads(read(tmp, "broker-count.json"))
    check("下一班只問還沒到的（已經到的不重問）", rc == 0 and sorted(set(asked) - {"9100", "9101"}) == CODES[4:], asked)
    check("過半了：最新一天換成 12/24，只列到那天的 8 檔，還沒到的算在 late", cur["date"] == D[3] and cur["count"] == 8 and cur["late"] == 2 and "9108" not in cur["rows"] and cur["rows"]["9100"] == [4, 20, 23, 23, 23] and cur["rows"]["9104"][:2] == [-1, -15], cur)
    check("前一天那份跟著往後一天，那天每一檔都有", json.loads(read(tmp, "broker-count/prev.json"))["date"] == D[2] and len(json.loads(read(tmp, "broker-count/prev.json"))["rows"]) == 10)

    # 再下一班：9108、9109 也換新了
    down.clear()
    for c in CODES[8:]:
        SITE[c] = [(D[3], 1)] + SITE[c]
    rc, out = run(tmp)
    cur = json.loads(read(tmp, "broker-count.json"))
    check("接著問：只問剩下那 2 檔、補齊、tries 加一", rc == 0 and sorted(set(asked) - {"9100", "9101"}) == CODES[8:] and cur["count"] == 10 and cur["late"] == 0 and cur["tries"] == 1, {"asked": asked, "cur": {k: cur[k] for k in ("count", "late", "tries")}})

    # 一直有一檔沒到（下市、停牌）：問到 TRIES 班就不再問
    SITE["9200"] = [(D[2], 3)]
    with open(os.path.join(tmp, "tpex", "broker-main.json"), "w", encoding="utf-8") as fh:
        json.dump({"status": "ok", "rows": {c: [] for c in CODES + ["9200"]}}, fh)
    seen, used = [], json.loads(read(tmp, "broker-count.json"))["tries"]   # 前面補齊那一班已經算一班了
    for _ in range(m.TRIES + 2):
        rc, out = run(tmp)
        seen.append("9200" in asked)
    check("一直沒到的那一檔：同一天接著問滿 TRIES 班就停", seen.count(True) == m.TRIES - used and seen[-1] is False and "不再問" in out, {"seen": seen, "used": used, "out": out})
    rc, out = run(tmp, "--force")
    check("--force：整個重抓", rc == 0 and set(asked) == set(CODES + ["9200"]), asked)

    # 第二個來源：網頁沒換新的那幾檔改問它；它是當天的才收、問不到就照舊
    SITE["9200"] = [(D[2], 3)]
    ALT["9200"] = alt_page(D[3], [(100, 0), (0, 50), (0, 60), (0, 70)])
    rc, out = run(tmp, "--no-alt")
    check("--no-alt：不問第二個來源", rc == 0 and not alt_asked, alt_asked)
    m.ALT_MAX = 0
    rc, out = run(tmp, "--force")
    check("慢的檔數超過上限（第一個來源整個還沒更新）：不問第二個來源", rc == 0 and not alt_asked and "9200" not in json.loads(read(tmp, "broker-count.json"))["rows"], alt_asked)
    m.ALT_MAX = 400
    rc, out = run(tmp, "--force")
    cur = json.loads(read(tmp, "broker-count.json"))
    check("慢的那一檔第二個來源有當天的：補上（跟前幾天的接在一起算）、late 歸零，只問慢的那一檔", rc == 0 and alt_asked == ["9200"] and cur["rows"].get("9200") == [1, 2, -1, -1, -1] and cur["late"] == 0 and cur["count"] == 11, {"alt": alt_asked, "row": cur["rows"].get("9200"), "late": cur["late"], "out": out})
    with open(os.path.join(tmp, "tpex", "broker-main.json"), "w", encoding="utf-8") as fh:
        json.dump({"status": "ok", "rows": {c: [] for c in CODES + ["9200", "9201", "9202", "9203"]}}, fh)
    SITE["9201"] = SITE["9202"] = SITE["9203"] = [(D[2], 1)]
    ALT["9201"] = alt_page(D[2], [(0, 9)])     # 第二個來源也還是前一天的：不收
    ALT["9202"] = "<html>維護中</html>"         # 格式不對：不收
    ALT["9203"] = "down"
    rc, out = run(tmp, "--force")   # 同一天已經接著問滿 TRIES 班了，這裡用整個重抓來試
    cur = json.loads(read(tmp, "broker-count.json"))
    check("第二個來源還是前一天的、格式不對、連不上：都不收，留給下一班", rc == 0 and alt_asked == ["9201", "9202", "9203"] and cur["late"] == 3 and all(c not in cur["rows"] for c in ("9201", "9202", "9203")) and "9200" in cur["rows"], {"alt": alt_asked, "late": cur["late"]})
    m.ALT_ERRORS = 2
    ALT["9201"] = "down"
    rc, out = run(tmp, "--force")
    check("第二個來源連續讀不到：停下來不再問", alt_asked == ["9201", "9202"] and "不再問" in out, {"alt": alt_asked, "out": out})
    m.ALT_ERRORS = 8

    # 第一個來源整天都沒有（元旦那次）：分點主力那份是新的一天、過了半夜 1:30 → 整天改問第二個來源，一班最多 ALT_DAY_MAX 檔
    with tempfile.TemporaryDirectory() as t2:
        os.makedirs(os.path.join(t2, "tpex"))
        SITE.clear(); ALT.clear(); down.clear()
        for i, c in enumerate(CODES):
            SITE[c] = [(D[2], -(i + 1)), (D[1], -2)]
            ALT[c] = alt_page(D[3], [(0, 9)] * (i + 1))
        SITE["9100"] = [(D[1], -2)]   # 前一天也沒有的：排到最後才問
        del ALT["9109"]               # 這一檔當天沒有成交：補不到
        put = lambda day: json.dump({"status": "ok", "date": day, "rows": {c: [] for c in CODES}}, open(os.path.join(t2, "tpex", "broker-main.json"), "w", encoding="utf-8"))  # noqa: E731
        from datetime import datetime as _dt
        at = lambda s: setattr(m, "now_tw", lambda: _dt.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=m.TW))  # noqa: E731
        m.ALT_DAY_MAX, m.PROBE = 4, ["9101", "9102", "9103"]
        put(D[2]); at("2026-12-24 01:00"); run(t2)
        put(D[3]); at("2026-12-25 01:20")
        rc, out = run(t2)
        check("整天都沒有：還沒到半夜 1:30 不問第二個來源", rc == 0 and alt_asked == ["9100"] and "整天" not in out and json.loads(read(t2, "broker-count.json"))["date"] == D[2], {"alt": alt_asked, "out": out})
        at("2026-12-25 01:40")
        rc, out = run(t2, "--no-alt")
        check("整天都沒有：--no-alt 照樣不問", not alt_asked, alt_asked)
        rc, out = run(t2)
        cur = json.loads(read(t2, "broker-count.json"))
        check("整天都沒有：第一班先試問一檔，再補 4 檔、還沒過半不發表，第一個來源只試問", rc == 0 and alt_asked == ["9101", "9101", "9102", "9103", "9104"] and cur["date"] == D[2] and asked == m.PROBE, {"alt": alt_asked, "asked": asked, "out": out})
        rc, out = run(t2)
        cur = json.loads(read(t2, "broker-count.json"))
        check("第二班：接著補還沒到的，過半了就發表，數字跟前一天接起來", alt_asked == ["9101", "9105", "9106", "9107", "9108"] and cur["date"] == D[3] and cur["count"] == 8 and cur["late"] == 2 and cur["rows"]["9104"] == [3, 5, 12, 12, 12], {"alt": alt_asked, "cur": cur})
        rc, out = run(t2)
        cur = json.loads(read(t2, "broker-count.json"))
        check("第三班：前一天也沒有的那一檔最後才補，沒有成交的那一檔留著", alt_asked == ["9101", "9109", "9100"] and cur["count"] == 9 and cur["late"] == 1 and "9109" not in cur["rows"], {"alt": alt_asked, "cur": cur})
        rc, out = run(t2)
        check("補不到的：這班沒有新的就不寫、不算失敗", rc == 0 and "不寫" in out, out)
        for i, c in enumerate(CODES):
            SITE[c] = [(D[3], -7)] + SITE[c]
        rc, out = run(t2, "--force")
        cur = json.loads(read(t2, "broker-count.json"))
        check("第一個來源後來有了：照平常用它的", rc == 0 and not alt_asked and cur["count"] == 10 and cur["rows"]["9104"][1] == 7, {"alt": alt_asked, "cur": cur})
        put(D[2]); rc, out = run(t2)
        check("分點主力那份比較舊（還沒到）：照平常走", rc == 0 and not alt_asked, out)
        put("壞掉"); rc, out = run(t2)
        check("分點主力那份的日期看不懂：照平常走", rc == 0 and not alt_asked, out)
        m.ALT_DAY_MAX, m.PROBE = 1000, ["9100", "9101"]

    # 全部連不上：不寫、原本的留著
    before = read(tmp, "broker-count.json")
    down.update(CODES + ["9200", "9201", "9202", "9203"])
    rc, out = run(tmp, "--force")
    check("試問的都讀不到：這班不寫，原本那份不動", read(tmp, "broker-count.json") == before and "不寫" in out, out)

print("\n全部通過" if not bad else f"\n{bad} 項沒過")
sys.exit(1 if bad else 0)
