"""收集派發鏡像（2026-12-25 使用者：參考版面上的「收集派發」要有，免費的來源就抓）。

收集派發（家）＝當天有賣出的券商分點家數 − 有買進的分點家數（同一家有買也有賣，兩邊各算一家）：
正＝很多家在賣、少數幾家在收（收集，紅），負＝少數幾家在倒、很多家在接（派發，綠）。
拿使用者給的參考版面對過：當天的家數一樣。
資料：CMoney 股市爆料同學會個股「主力進出」公開網頁（不用登入、沒有驗證碼、robots.txt 沒有擋），網頁原始碼裡就有最近 80 個交易日
每天的「買賣家數差」（＝買進家數 − 賣出家數，跟收集派發差一個負號；這裡存的是已經反過來的收集派發）。
一檔一次請求，一頁壓縮後約 230 KB——慢慢抓（4 條同時、每條之間停一下）。這是別人的網頁、不是正式的資料服務，版面改了就會抓不到。
只把網頁當文字解析，不執行裡面的程式。

那個網頁的資料在對方主機上會留最多一天才換新的，所以熱門股常常慢一天（2026-12-25 試跑：1,955 檔裡 85 檔）：
慢的那幾檔改問第二個來源（ALT_URL，見下面常數旁的說明），再沒有的下一班接著問。每一班只問「還沒到最新一天」的那幾檔，
問到的先存；最新那份只列已經到那一天的股票。

第一個來源整天都沒有（2027-01-01 元旦：12/31 的到隔天中午還沒出來）：分點主力那份已經是新的一天、而且過了那天半夜 1:30，
就整天改問第二個來源，一班最多 ALT_DAY_MAX 檔、一次一檔、每檔停 1 秒，兩班問完；過半就發表。第一個來源後來有了，照平常用它的。

每天寫三個檔（data 分支）：
- tpex/broker-count.json：最新一天整理好的一份，Worker /api/broker-count 直接轉給網頁。
    {status, date, updated, count, late, tries, cols, rows: {代號: [照 cols 的順序]}}
    只列資料已經到 date 那天的股票；late＝還沒到的檔數；tries＝同一天已經接著問了幾班（到 TRIES 就不再問）。
- tpex/broker-count/prev.json：同樣格式、算到前一個交易日的那一份（選股頁切「前一天」），Worker /api/broker-count?day=prev。
- tpex/broker-count/hist.json：每檔每天的收集派發（家），最近 HIST_DAYS 個交易日（K 線圖副圖用，也是下一班接著補的底）。
    {status, date, days: [日期…], rows: {代號: [跟 days 對齊；那天沒有＝null]}}。Worker /api/broker-main?code=2330 的回應會多帶這一檔（cdays、c1），是直接從字串裡切的，所以一定要是沒有空白的 JSON。

要抓哪些股票：照分點主力那份（tpex/broker-main.json）的代號，加上這邊已經存過的。
用法：python3 broker_count_mirror.py DATA_DIR [--force] [--no-alt（不問第二個來源）] [--codes 2330,2317（只試幾檔、不寫檔）]
"""

from __future__ import annotations

import argparse
import concurrent.futures as cf
import gzip
import json
import os
import re
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

TW = timezone(timedelta(hours=8))
PAGE_URL = "https://www.cmoney.tw/forum/stock/{code}?s=main-force"
UA = {"User-Agent": "Mozilla/5.0 (compatible; data-mirror/1.0)", "Accept-Language": "zh-TW,zh;q=0.9", "Accept-Encoding": "gzip"}
WORKERS = 4
PAUSE = 0.25
PROBE = ["2317", "2454", "2303", "2382", "3481", "2409", "1101", "2002", "5347", "6488", "3231", "2330"]   # 先問這幾檔有沒有新的一天（熱門股常慢一天，所以取最新的那個日期）
HIST_DAYS = 120          # 每檔留幾個交易日
MIN_DAY_ROWS = 300       # 一個日期至少要有這麼多檔才算一個交易日（少數幾檔自己多出來的日期不算）
MIN_COVER = 0.5          # 到最新一天的檔數不到這個比例，就先不把那天當成「最新一天」發表（等下一班）
TRIES = 6                # 同一天「接著問還沒到的」最多再跑這麼多班
BUDGET = 40 * 60         # 一班最多抓這麼多秒，沒問完的下一班接著問
ERRORS = 25              # 「連續」讀不到這麼多檔就整段停掉（中間有一次問到就重算）
# 第二個來源：只拿來補「第一個來源還沒換新」的那幾檔（它的網頁有一天的快取，熱門股最常慢一天）。
# 嘉實資訊給券商網站用的公開資料（不用登入）：一檔最新一天、全部分點的買進股數、賣出股數，自己數「有賣出的家數 − 有買進的家數」。
# 2026-12-25 抽 27 檔（上市、上櫃、大小都有）跟第一個來源的數字完全一樣。只在慢的檔數不多時才問、一次一檔、每檔停 1 秒；問不到就照舊等下一班。
ALT_URL = "https://kgiweb.moneydj.com/b2brwdCommon/jsondata/00/00/00/twstockdata.xdjjson?x=stock-chip0002-1&a={code}&b=D&f=1&e=2000"
ALT_MAX = 400            # 慢的超過這麼多檔就不問第二個來源（那是第一個來源整個還沒更新，等它）
ALT_PAUSE = 1.0
ALT_DAY_MAX = 1000       # 整天改問的時候，一班最多這麼多檔（約二十幾分鐘；隔天 06:30、08:40 兩班剛好問完）
ALT_AFTER = timedelta(days=1, hours=1, minutes=30)   # 那一天的半夜 1:30 還沒有，才整天改問第二個來源（平常半夜 12 點多就有）
ALT_ERRORS = 8           # 連續讀不到這麼多檔就不再問
COLS = ["streak", "c1", "c5", "c10", "c20"]   # 連續收集（正）／派發（負）幾天、當天、5／10／20 日合計（家）

ROW = re.compile(r"\{formattedDate:([^,]+),price:([^,]+),buyerSellerDifference:([^,]+),netBuySell:([^,]+),fiveDayConcentration:([^,]+),twentyDayConcentration:([^,}]+)\}")
NUM = re.compile(r"-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$", re.I)
DAY = re.compile(r"\d{4}/\d{2}/\d{2}$")


def fetch(url: str, attempts: int = 3, timeout: float = 40.0) -> bytes:
    last: Exception | None = None
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:  # noqa: S310
                body = r.read()
            return gzip.decompress(body) if body[:2] == b"\x1f\x8b" else body
        except Exception as exc:  # noqa: BLE001
            last = exc
            time.sleep(3 * (attempt + 1))
    raise last if last else RuntimeError(url)


def split_args(src: str) -> list[str]:
    """最外層用逗號切開（字串、括號裡的逗號不算）。"""
    out, depth, start, i, n = [], 0, 0, 0, len(src)
    while i < n:
        ch = src[i]
        if ch in "\"'":
            i += 1
            while i < n and src[i] != ch:
                i += 2 if src[i] == "\\" else 1
        elif ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
        elif ch == "," and depth == 0:
            out.append(src[start:i])
            start = i + 1
        i += 1
    out.append(src[start:])
    return out


def literal(token: str):
    """一個常數：數字或字串；其他（null、看不懂的）回 None。"""
    token = token.strip()
    if NUM.match(token):
        return float(token) if re.search(r"[.e]", token, re.I) else int(token)
    if len(token) >= 2 and token[0] == '"' and token[-1] == '"':
        try:
            return json.loads(token)
        except ValueError:
            return None
    return None


def parse_page(html: str) -> dict[str, int] | None:
    """網頁原始碼 → {日期: 收集派發（家）}。版面不對回 None（不能硬算）；那天沒有數字的不列。

    那一頁把資料寫成 (function(a,b,…){…tableData:[{formattedDate:"2026/12/24",…,buyerSellerDifference:a,…}]…}(-274,…))，
    重複出現的值換成參數名字，所以要先把參數對回去。"""
    i = html.find("window.__NUXT__=(function(")
    if i < 0:
        return None
    j = html.find("</script>", i)
    js = html[i:j] if j > 0 else html[i:]
    p0 = js.find("(function(") + 10
    p1 = js.find(")", p0)
    k, e = js.rfind("}("), js.rfind("))")
    if p1 < 0 or k < p1 or e < k:
        return None
    names, values = js[p0:p1].split(","), split_args(js[k + 2:e])
    if len(names) != len(values):
        return None
    env = dict(zip(names, values))
    a = js.find("tableData:[")
    if a < 0:
        return None
    b = js.find("]", a)
    if b == a + 11:
        return {}   # 這一檔沒有分點資料（表格是空的）：不是版面壞掉
    out: dict[str, int] = {}
    found = 0
    for m in ROW.finditer(js, a, b):
        found += 1
        day, diff = (literal(env.get(t.strip(), t)) for t in (m.group(1), m.group(3)))
        if not isinstance(day, str) or not DAY.match(day):
            return None
        if isinstance(diff, (int, float)) and not isinstance(diff, bool) and diff == diff and abs(diff) < 100000:
            out[day.replace("/", "-")] = -int(round(diff))   # 買進家數 − 賣出家數 → 反過來＝收集派發
    if not found or js.count("{formattedDate:", a, b) != found:
        return None
    return out


def page_of(code: str) -> dict[str, int] | None:
    """一檔的那一頁：{日期: 收集派發}；連不上、版面不對回 None。"""
    try:
        return parse_page(fetch(PAGE_URL.format(code=code)).decode("utf-8", "replace"))
    except Exception:  # noqa: BLE001
        return None


def parse_alt(text: str) -> dict[str, int] | None:
    """第二個來源的回應 → {日期: 收集派發}（只有一天）。沒有成交＝空的 {}；格式不對（版面改了）＝None。"""
    try:
        rs = json.loads(text)["ResultSet"]
        rows = rs["Result"]
    except (ValueError, KeyError, TypeError):
        return None
    if not isinstance(rows, list) or str(rs.get("StatusCode")) != "0":
        return None
    if not rows:
        return {}
    buy = sell = 0
    days = set()
    for r in rows:
        try:
            day, b, v = str(r["V1"]), int(r["V4"]), int(r["V5"])
        except (KeyError, TypeError, ValueError):
            return None
        if not DAY.match(day) or b < 0 or v < 0:
            return None
        days.add(day)
        buy += b > 0      # 同一家有買也有賣：兩邊各算一家（跟第一個來源同一個算法）
        sell += v > 0
    if len(days) != 1:
        return None
    return {days.pop().replace("/", "-"): sell - buy}


def fill_late(codes: list[str], store: dict[str, dict[str, int]], target: str) -> int:
    """慢的那幾檔改問第二個來源；它給的日期就是 target 才收。→ 補到幾檔"""
    got = bad = 0
    for code in codes:
        try:
            page = parse_alt(fetch(ALT_URL.format(code=code), attempts=2).decode("utf-8-sig", "replace"))
        except Exception:   # noqa: BLE001
            page = None
        if page is None:
            bad += 1
            if bad >= ALT_ERRORS:
                print(f"第二個來源連續 {bad} 檔讀不到，不再問")
                break
        else:
            bad = 0
            if target in page:
                store.setdefault(code, {})[target] = page[target]
                got += 1
        time.sleep(ALT_PAUSE)
    return got


def streak_of(values: list[int | None]) -> int:
    """最後一天往回連續幾天同方向：正＝連續收集、負＝連續派發；最後一天是 0 或沒有就是 0，中間沒有的那天也算中斷。"""
    if not values or not values[-1]:
        return 0
    sign = 1 if values[-1] > 0 else -1
    n = 0
    for v in reversed(values):
        if not v or v * sign <= 0:
            break
        n += 1
    return sign * n


def trading_days(store: dict[str, dict[str, int]]) -> list[str]:
    """存的資料裡夠多檔都有的日期（舊到新，最多 HIST_DAYS 天）。"""
    count: dict[str, int] = {}
    for series in store.values():
        for d in series:
            count[d] = count.get(d, 0) + 1
    need = min(MIN_DAY_ROWS, max(1, len(store) // 3))
    return sorted(d for d, n in count.items() if n >= need)[-HIST_DAYS:]


def newest_day(store: dict[str, dict[str, int]], days: list[str]) -> str | None:
    """要發表的最新一天：最後一個「到那天的檔數夠多」的日期。"""
    for d in reversed(days):
        if sum(1 for s in store.values() if d in s) >= MIN_COVER * len(store):
            return d
    return days[-1] if days else None


def summarize(store: dict[str, dict[str, int]], days: list[str], upto: str) -> dict[str, list]:
    """算到 upto 那天的每檔一列（只列那天有資料的）。"""
    use = [d for d in days if d <= upto]
    rows: dict[str, list] = {}
    for code in sorted(store):
        series = store[code]
        if upto not in series:
            continue
        v = [series.get(d) for d in use]
        tail = lambda n: sum(x or 0 for x in v[-n:])  # noqa: E731
        rows[code] = [streak_of(v), v[-1], tail(5), tail(10), tail(20)]
    return rows


def load_store(data_dir: str) -> tuple[dict[str, dict[str, int]], dict]:
    """上一班存的（hist.json → {代號: {日期: 家數}}）和上一班的摘要。"""
    store: dict[str, dict[str, int]] = {}
    try:
        with open(os.path.join(data_dir, "tpex", "broker-count", "hist.json"), encoding="utf-8") as fh:
            hist = json.load(fh)
        days = hist.get("days") or []
        for code, values in (hist.get("rows") or {}).items():
            store[code] = {d: v for d, v in zip(days, values) if isinstance(v, int)}
    except (OSError, ValueError):
        store = {}
    try:
        with open(os.path.join(data_dir, "tpex", "broker-count.json"), encoding="utf-8") as fh:
            last = json.load(fh)
    except (OSError, ValueError):
        last = {}
    return store, last if isinstance(last, dict) else {}


def market_codes(data_dir: str) -> list[str]:
    try:
        with open(os.path.join(data_dir, "tpex", "broker-main.json"), encoding="utf-8") as fh:
            return sorted(c for c in (json.load(fh).get("rows") or {}) if re.match(r"[1-9]\d{3}$", c))
    except (OSError, ValueError):
        return []


def market_day(data_dir: str) -> str:
    """分點主力那份是哪一天（每天晚上七點多就有，拿來看今天有沒有開盤）。沒有＝空字串。"""
    try:
        with open(os.path.join(data_dir, "tpex", "broker-main.json"), encoding="utf-8") as fh:
            day = str(json.load(fh).get("date") or "")
    except (OSError, ValueError):
        return ""
    return day if re.match(r"\d{4}-\d{2}-\d{2}$", day) else ""


def now_tw() -> datetime:
    return datetime.now(TW)


def alt_has(day: str) -> bool:
    """第二個來源有沒有這一天的（試問三檔，有一檔有就算）。"""
    for code in PROBE[-3:]:
        try:
            page = parse_alt(fetch(ALT_URL.format(code=code), attempts=2).decode("utf-8-sig", "replace"))
        except Exception:   # noqa: BLE001
            page = None
        time.sleep(ALT_PAUSE)
        if page and day in page:
            return True
    return False


def write_json(path: str, payload) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, path)


def collect(codes: list[str], store: dict[str, dict[str, int]], budget: float = BUDGET) -> tuple[int, int]:
    """把這些股票的那一頁問回來併進 store（網頁上有的日期以網頁為準）。回（問到幾檔、沒問到幾檔）。"""
    start, got, miss, streak = time.time(), 0, 0, 0
    stop = False

    def one(code: str):
        if stop or time.time() - start > budget:
            return code, False
        page = page_of(code)
        time.sleep(PAUSE)
        return code, page

    with cf.ThreadPoolExecutor(max_workers=WORKERS) as pool:
        for code, page in pool.map(one, codes):
            if page is False:
                miss += 1
            elif page is None:
                miss += 1
                streak += 1
                if streak >= ERRORS:
                    stop = True
            else:
                streak = 0
                got += 1
                if page:
                    store.setdefault(code, {}).update(page)
    return got, miss


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("data_dir")
    ap.add_argument("--force", action="store_true", help="已經有當天的也整個重抓")
    ap.add_argument("--codes", default="", help="只試這幾檔（逗號分隔），印出來、不寫檔")
    ap.add_argument("--no-alt", action="store_true", help="不問第二個來源")
    args = ap.parse_args()

    if args.codes:
        for code in [c.strip() for c in args.codes.split(",") if c.strip()]:
            page = page_of(code)
            try:
                alt = parse_alt(fetch(ALT_URL.format(code=code), attempts=2).decode("utf-8-sig", "replace"))
            except Exception as exc:   # noqa: BLE001
                alt = f"讀不到：{exc}"
            print(code, None if page is None else (len(page), sorted(page.items())[-3:]), "第二個來源：", alt)
            time.sleep(ALT_PAUSE)
        return 0

    store, last = load_store(args.data_dir)
    codes = sorted(set(market_codes(args.data_dir)) | set(store))
    if not codes:
        print("還沒有分點主力那份（tpex/broker-main.json），不知道要抓哪些股票，先不抓")
        return 0

    probe = {c: page_of(c) for c in PROBE}
    for c, page in probe.items():
        if page:
            store.setdefault(c, {}).update(page)
        time.sleep(PAUSE)
    seen = sorted({d for page in probe.values() if page for d in page})
    if not seen:
        print("試問的那幾檔都讀不到（連不上或版面改了），這班不寫")
        return 1 if not store else 0
    target = seen[-1]
    # 第一個來源整天都沒有：分點主力那份已經是更新的一天、過了那天半夜 1:30 → 這一班改問第二個來源
    day = market_day(args.data_dir)
    whole = (not args.no_alt and day > target and now_tw() >= datetime.strptime(day, "%Y-%m-%d").replace(tzinfo=TW) + ALT_AFTER
             and (any(day not in store.get(c, {}) for c in codes)) and alt_has(day))
    if whole:
        target = day
    late = [c for c in codes if target not in store.get(c, {})]
    same_day = last.get("date") == target
    tries = int(last.get("tries") or 0) if same_day else 0
    if not args.force:
        if not late:
            print(f"已經有 {target}、每一檔都到了，不用抓")
            return 0
        if same_day and tries >= TRIES:
            print(f"{target} 還有 {len(late)} 檔沒到，已經接著問了 {tries} 班，不再問")
            return 0
    if whole:
        last_day = seen[-1]   # 前一天也沒有的（停牌、很少成交）排最後，不要每一班都先卡在它們
        ask = sorted(late, key=lambda c: (last_day not in store.get(c, {}), c))[:ALT_DAY_MAX]
        got = fill_late(ask, store, target)
        print(f"第一個來源還沒有 {target}，整天改問第二個來源：這班問 {len(ask)} 檔、補到 {got} 檔，還有 {len(late) - got} 檔")
        if not got:
            print("一檔都沒補到，這班不寫")
            return 0
    else:
        ask = codes if args.force else late
        print(f"最新一天 {target}：要問 {len(ask)} 檔（全部 {len(codes)} 檔）")
        got, miss = collect(ask, store)
        print(f"問到 {got} 檔、沒問到 {miss} 檔")
        if not got and len(ask) > len(PROBE):
            print("一檔都沒問到，這班不寫")
            return 1
    slow = [] if whole else [c for c in codes if target not in store.get(c, {})]
    if slow and len(slow) <= ALT_MAX and not args.no_alt:
        print(f"還有 {len(slow)} 檔的網頁沒換新，改問第二個來源：補到 {fill_late(slow, store, target)} 檔")

    days = trading_days(store)
    newest = newest_day(store, days)
    if not newest:
        print("沒有夠多檔的日期，這班不寫")
        return 1
    keep = set(days)   # 比 newest 新、還沒到一半的那一天也留在 hist.json（下一班只補還沒到的），但不當成最新一天發表
    for code in list(store):
        store[code] = {d: v for d, v in store[code].items() if d in keep}
        if not store[code]:
            del store[code]
    rows = summarize(store, days, newest)
    still = sum(1 for c in codes if newest not in store.get(c, {}))
    stamp = now_tw().strftime("%Y-%m-%d %H:%M")
    base = os.path.join(args.data_dir, "tpex")
    write_json(os.path.join(base, "broker-count", "hist.json"),
               {"status": "ok", "date": newest, "days": days, "rows": {c: [store[c].get(d) for d in days] for c in sorted(store)}})
    write_json(os.path.join(base, "broker-count.json"),
               {"status": "ok", "date": newest, "updated": stamp, "count": len(rows), "late": still,
                "tries": tries + 1 if last.get("date") == newest else 0, "cols": COLS, "rows": rows})
    done = [d for d in days if d <= newest]
    if len(done) > 1:
        prev = done[-2]
        prows = summarize(store, days, prev)
        write_json(os.path.join(base, "broker-count", "prev.json"),
                   {"status": "ok", "date": prev, "updated": stamp, "count": len(prows), "late": 0, "tries": 0, "cols": COLS, "rows": prows})
    print(f"寫好了：{newest} 有 {len(rows)} 檔、還沒到 {still} 檔、共 {len(days)} 個交易日")
    return 0


if __name__ == "__main__":
    sys.exit(main())
