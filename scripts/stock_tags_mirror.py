"""每一檔「有幾檔權證、有哪些可轉債、哪幾檔主動式 ETF 持有」（K 線圖標題列標籤、「個股資訊」小視窗用；2026-12-31 使用者）。

三個來源都免費、一次就是全市場，由 GitHub 的 runner 抓、存在 data 分支（.github/workflows/stock-tags.yml）：
  - 權證：上市＝證交所每日收盤行情的「認購權證」「認售權證」兩張表（有「標的代號」那一欄，照列數算，當天沒成交的也算）；
    上櫃＝櫃買中心開放資料的權證發行資料（有標的代號、到期日，過期的不算）。兩個市場加起來。
  - 可轉債：櫃買中心開放資料的「轉（交）換公司債發行資料」：只留掛牌中（ListingStatus 2）、還有餘額的；私募的沒有掛牌，不列。
  - 主動式 ETF：data 分支已經有的每日持股（etf-holdings.yml 收的那五檔），不連外；跟前一份比張數增減。
輸出 <data>/tpex/stock-tags.json：
  { status, updated,
    war: { TSE: {date, m: {標的代號: [認購幾檔, 認售幾檔]}}, OTC: {date, m} },
    cb:  { date, m: {代號: [[債券代號, 簡稱, 掛牌日, 到期日, 發行額(億), 還沒轉換的(億), 發行時的轉換價, 轉換起, 轉換迄, 下一次賣回日], …]} },
    etf: { date, funds: [[ETF 代號, 名稱, 哪一天的, 前一份是哪一天], …], m: {代號: [[funds 第幾個, 張數, 權重%, 比前一份多幾張（前一份沒有這檔 ETF 就是 null）], …]} } }
哪一個來源抓不到（或檔數少得不合理）就留著上一次的那一段，不會因為一個壞掉就整份不見；每一段各寫各的日期。
跑法：python3 scripts/stock_tags_mirror.py <data 資料夾>      （--print 只印出來不寫檔）
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone

TW = timezone(timedelta(hours=8))
HEADERS = {"Accept": "application/json", "Accept-Language": "zh-TW,zh;q=0.9", "User-Agent": "Mozilla/5.0 (compatible; HanStock-mirror/1.0)"}
TWSE_URL = "https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date={ymd}&type={kind}&response=json"
TWSE_KINDS = ("0999", "0999P")                 # 認購（不含牛證）、認售（不含熊證）
OTC_URL = "https://www.tpex.org.tw/openapi/v1/tpex_warrant_issue"
CB_URL = "https://www.tpex.org.tw/openapi/v1/bond_ISSBD5_data"
OUT = os.path.join("tpex", "stock-tags.json")
CODE = re.compile(r"^\d{4,6}[A-Z]?$")
PAUSE = 5
LOOK_BACK = 6                                  # 權證：從今天往回最多問幾個平日（連假）
LEAST = {"TSE": 1000, "OTC": 1000, "cb": 100}   # 少於這麼多筆＝那一份不完整，不用


def fetch(url: str, timeout: int = 90, attempts: int = 3):      # 三個來源都卡住也要在工作流程的 20 分鐘內做完，不然抓得到的那幾段也不會存
    """櫃買開放資料有時候很慢、傳到一半斷掉：重試幾次，都不行就丟錯。"""
    err: Exception | None = None
    for i in range(attempts):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=timeout) as r:  # noqa: S310
                return json.loads(r.read().decode("utf-8-sig"))
        except Exception as exc:  # noqa: BLE001
            err = exc
            if i + 1 < attempts:
                time.sleep(PAUSE * (i + 2))
    raise RuntimeError(f"{url.split('?')[0]} 沒抓到：{type(err).__name__} {err}")


def iso(raw) -> str:
    """20261230、1151230、115/12/30 → 2026-12-30；看不懂回空字串。"""
    text = re.sub(r"\D", "", str(raw or ""))
    if len(text) == 7:
        text = str(int(text[:3]) + 1911) + text[3:]
    if len(text) != 8:
        return ""
    try:
        return date(int(text[:4]), int(text[4:6]), int(text[6:])).isoformat()
    except ValueError:
        return ""


def number(raw) -> float | None:
    try:
        return float(str(raw).replace(",", "").strip())
    except ValueError:
        return None


# ── 權證 ──

def twse_warrants(payload, day: str) -> list[str]:
    """一張表（認購或認售）→ 每一檔權證的標的代號。休市、還沒公布回空的；日期不是問的那天、沒有「標的代號」就丟錯。"""
    out: list[str] = []
    for table in (payload or {}).get("tables") or []:
        fields = [re.sub(r"<[^>]*>|\s", "", str(f)) for f in table.get("fields") or []]
        if "證券代號" not in fields or not table.get("data"):
            continue
        if "標的代號" not in fields:
            raise ValueError(f"權證那張表沒有標的代號：{fields}")
        if iso(payload.get("date")) != day:
            raise ValueError(f"問 {day}，回的是 {payload.get('date')}")
        i = fields.index("標的代號")
        out += [c for row in table["data"] if len(row) > i and CODE.match(c := str(row[i]).strip().upper())]
    return out


def warrants_tse(today: date, get=fetch, sleep=time.sleep) -> dict:
    day = today
    for k in range(LOOK_BACK):
        while day.weekday() >= 5:
            day -= timedelta(days=1)
        lists = []
        for kind in TWSE_KINDS:
            if k or lists:
                sleep(PAUSE)
            lists.append(twse_warrants(get(TWSE_URL.format(ymd=day.strftime("%Y%m%d"), kind=kind)), day.isoformat()))
            if not lists[0]:
                break                          # 認購那張是空的＝休市、還沒公布：認售不用問
        if lists[0]:
            return {"date": day.isoformat(), "m": count(lists, "TSE")}
        day -= timedelta(days=1)
    raise RuntimeError("上市權證：最近幾天都沒有資料")


def count(lists: list[list[str]], market: str) -> dict[str, list[int]]:
    if sum(len(x) for x in lists) < LEAST[market]:
        raise ValueError(f"{market} 權證只有 {sum(len(x) for x in lists)} 檔，不完整")
    out: dict[str, list[int]] = {}
    for k, codes in enumerate(lists):
        for code in codes:
            out.setdefault(code, [0, 0])[k] += 1
    return dict(sorted(out.items()))


def warrants_otc(rows) -> dict:
    day, lists = "", [[], []]
    seen = set()
    for r in rows or []:
        own, under, kind, at = str(r.get("Code") or "").strip(), str(r.get("UnderlyingStockCode") or "").strip().upper(), str(r.get("Type") or "").strip(), iso(r.get("Date"))
        if kind not in ("認購", "認售"):
            raise ValueError(f"上櫃權證種類看不懂：{kind!r}")
        if not own or own in seen or not CODE.match(under) or not at or iso(r.get("ExpiryDate")) < at:      # 重複、過期的不算
            continue
        seen.add(own)
        day = max(day, at)
        lists[kind == "認售"].append(under)
    return {"date": day, "m": count(lists, "OTC")}


# ── 可轉債 ──

def bonds(rows) -> dict:
    out: dict[str, list] = {}
    day, n = "", 0
    for r in rows or []:
        code, left, start, end = str(r.get("BondCode") or "").strip(), number(r.get("OutstandingAmount")), iso(r.get("ListingDate")), iso(r.get("MaturityDate"))
        if str(r.get("ListingStatus") or "").strip() != "2" or not re.match(r"^\d{5,6}$", code) or not start or not left or left <= 0:
            continue
        at = iso(r.get("Date"))
        if end and at and end < at:
            continue
        day, n = max(day, at), n + 1
        total, price = number(r.get("IssueAmount")), number(r.get("Conversion/ExchangePriceAtIssuance"))
        out.setdefault(code[:4], []).append([code, str(r.get("ShortName") or "").strip(), start, end, round(total / 1e8, 2) if total else None, round(left / 1e8, 4), price or None,
                                             iso(r.get("Conversion/ExchangePeriodStartDate")), iso(r.get("Conversion/ExchangePeriodEndDate")), iso(r.get("PutOptionDate"))])
    if n < LEAST["cb"]:
        raise ValueError(f"可轉債只有 {n} 檔，不完整")
    return {"date": day, "m": {k: sorted(v) for k, v in sorted(out.items())}}


# ── 主動式 ETF（data 分支已經有的每日持股）──

def etfs(folder: str) -> dict:
    with open(os.path.join(folder, "etf-index.json"), encoding="utf-8") as fh:
        days = sorted(json.load(fh), reverse=True)[:12]
    found: dict[str, list[tuple[str, dict]]] = {}      # ETF → 最近兩份（日期, 那天的）；每一檔公布的時間不一樣，各看各的
    for day in days:
        try:
            with open(os.path.join(folder, f"etf-{day}.json"), encoding="utf-8") as fh:
                got = json.load(fh).get("etfs") or {}
        except (OSError, ValueError):
            continue
        for code, one in got.items():
            if one.get("rows") and len(found.setdefault(code, [])) < 2:
                found[code].append((day, one))
    if not found:
        raise ValueError("沒有主動式 ETF 的持股")
    funds, out = [], {}
    for k, code in enumerate(sorted(found)):
        (day, now), prev = found[code][0], found[code][1] if len(found[code]) > 1 else None
        funds.append([code, now.get("name") or code, day, prev[0] if prev else None])
        before = {str(r[0]).strip().upper(): r[2] for r in prev[1]["rows"]} if prev else {}
        for r in now["rows"]:
            stock = str(r[0]).strip().upper()
            if not CODE.match(stock) or not r[2]:
                continue
            out.setdefault(stock, []).append([k, round(r[2] / 1000), round(float(r[3]), 2) if r[3] is not None else None, round((r[2] - (before.get(stock) or 0)) / 1000) if prev else None])
    return {"date": max(f[2] for f in funds), "funds": funds, "m": {c: sorted(v, key=lambda x: -(x[1] or 0)) for c, v in sorted(out.items())}}


# ── 合起來 ──

def build(folder: str, old: dict, now: datetime, get=fetch, sleep=time.sleep) -> tuple[dict, list[str]]:
    """回（整份, 哪幾段沒抓到）；沒抓到的那一段留著 old 的。"""
    war, bad = dict(old.get("war") or {}), []
    out = {"status": "ok", "updated": now.isoformat(timespec="seconds"), "war": war, "cb": old.get("cb"), "etf": old.get("etf")}
    today = now.date() if now.hour >= 15 else now.date() - timedelta(days=1)      # 收盤行情下午才有：早上跑的那一班從前一天看起

    def part(name: str, make, put) -> None:
        try:
            got = make()
        except Exception as exc:  # noqa: BLE001
            bad.append(name)
            print(f"{name} 沒更新，留著上一次的：{type(exc).__name__} {exc}", file=sys.stderr)
            return
        put(got)
        print(f"{name} {got['date']}：{len(got['m'])} 檔股票有")

    part("上市權證", lambda: warrants_tse(today, get, sleep), lambda x: war.__setitem__("TSE", x))
    part("上櫃權證", lambda: warrants_otc(get(OTC_URL)), lambda x: war.__setitem__("OTC", x))
    part("可轉債", lambda: bonds(get(CB_URL)), lambda x: out.__setitem__("cb", x))
    part("主動式 ETF", lambda: etfs(os.path.join(folder, "tpex")), lambda x: out.__setitem__("etf", x))
    return out, bad


def main(argv: list[str] | None = None, now: datetime | None = None, get=fetch, sleep=time.sleep) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("data")
    ap.add_argument("--print", action="store_true")
    args = ap.parse_args(argv)
    path = os.path.join(args.data, OUT)
    try:
        with open(path, encoding="utf-8") as fh:
            old = json.load(fh)
    except (OSError, ValueError):
        old = {}
    out, bad = build(args.data, old, now or datetime.now(TW), get, sleep)
    if len(bad) == 4:
        print("四段都沒抓到，不寫檔", file=sys.stderr)
        return 1
    text = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    if args.print:
        print(text[:3000])
        return 0
    same = {k: v for k, v in old.items() if k != "updated"} == {k: v for k, v in out.items() if k != "updated"}
    if same:
        print("內容跟上一次一樣，不寫檔")
        return 0
    with open(path + ".tmp", "w", encoding="utf-8") as fh:
        fh.write(text)
    os.replace(path + ".tmp", path)
    print(f"寫好了：{len(text.encode()) // 1024} KB" + (f"；沒更新的：{'、'.join(bad)}" if bad else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
