"""以前每一天、每一檔的外資、投信、自營商買賣超和融資、融券餘額（一次補齊）：族群指數的籌碼副圖用。

2027-01-01 使用者：細產業、XQ 細產業、自己的族群，K 線圖下面的主力、外資、投信、融資都要補回來。後端從 2026-09-09 起每天存整個市場；
更早的只補過成交值夠大的股票（一檔一檔補的），所以有一百個左右的小族群 2026 年 9 月以前會缺。官方的表一天一張、整個市場都有，可以指定日期：
- 上市：證交所「三大法人買賣超日報」T86、「融資融券彙總」MI_MARGN
- 上櫃：櫃買中心「三大法人買賣明細」insti/dailyTrade、「上櫃股票融資融券餘額」margin/balance
正式站主機連不到櫃買中心，所以由 GitHub 的 runner 抓（.github/workflows/chips-old.yml），存在 data 分支。全部補完以後，這支幾秒就結束、不送任何請求。

輸出 <data>/tpex/chips-old/：
  2026-03.json.gz  {"days": {"2026-03-10": {"inst": {代號: [外資, 投信, 自營商]（股）}, "margin": {代號: [融資餘額, 融券餘額]（張）}, "n": [上市法人, 上櫃法人, 上市融資, 上櫃融資 各幾檔]}}}
                   只留四碼的一般股票；四張表都齊的日子才放進來。表上沒有的股票＝那天法人沒有買賣（不是缺資料）
  index.json       {"first", "last", "days": [舊到新], "off": [平日但沒開盤], "done": 是不是全部補完, "updated"}
跑法：python3 scripts/chips_old_mirror.py <data 資料夾>      （--limit N 這次最多幾天；--minutes N 最多跑幾分鐘，到了先存，下次接著補）
"""

from __future__ import annotations

import argparse
import gzip
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone

FIRST, LAST = date(2025, 10, 1), date(2026, 9, 8)      # 後端的日K 大約從 2025-10 開始；2026-09-09 起後端自己每天存
PAUSE = 6.0                                             # 同一個網站兩次請求中間隔幾秒（證交所太快會擋）
REFUSED = {301, 302, 303, 307, 308, 401, 403, 429}      # 網站不讓問了：這班就停，不重試、不繞路，下一班再接著補
MIN_ROWS = {"ti": 600, "tm": 700, "oi": 400, "om": 500}   # 少於這麼多檔＝這張表不完整，那天先不收
URLS = {
    "ti": "https://www.twse.com.tw/rwd/zh/fund/T86?date={d:%Y%m%d}&selectType=ALLBUT0999&response=json",
    "tm": "https://www.twse.com.tw/rwd/zh/marginTrading/MI_MARGN?date={d:%Y%m%d}&selectType=STOCK&response=json",
    "oi": "https://www.tpex.org.tw/www/zh-tw/insti/dailyTrade?type=Daily&sect=EW&date={d:%Y/%m/%d}&response=json",
    "om": "https://www.tpex.org.tw/www/zh-tw/margin/balance?date={d:%Y/%m/%d}&response=json",
}
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/128.0 Safari/537.36", "Accept": "application/json", "Accept-Language": "zh-TW,zh;q=0.9"}
CODE = re.compile(r"[1-9]\d{3}")
OUT = os.path.join("tpex", "chips-old")


class Refused(Exception):
    """網站不讓我們繼續問。"""


def num(value) -> int:
    text = str(value if value is not None else "").strip().replace(",", "")
    return int(float(text)) if text and text not in {"-", "--"} else 0


def iso(raw) -> str:
    text = str(raw or "")
    return f"{text[:4]}-{text[4:6]}-{text[6:8]}" if re.fullmatch(r"\d{8}", text) else ""


def parse(kind: str, payload, day: str) -> dict[str, list[int]] | None:
    """一張表 → {代號: 數字}；那天沒開盤＝None；欄位跟說好的不一樣、日期不對就丟錯（不猜）。"""
    if not isinstance(payload, dict):
        raise ValueError("不是 JSON 物件")
    if str(payload.get("stat") or "").strip().lower() != "ok":
        if "沒有符合條件" in str(payload.get("stat") or ""):
            return None
        raise ValueError(f"stat＝{str(payload.get('stat'))[:60]}")
    tables = payload.get("tables") or [payload]
    table = next((t for t in tables if isinstance(t, dict) and t.get("data")), None)
    if table is None:
        return None
    if iso(payload.get("date")) != day:
        raise ValueError(f"回的日期是 {payload.get('date')}，不是 {day}")
    fields = [str(f).strip() for f in table.get("fields") or []]
    at = {f: i for i, f in enumerate(fields)}
    if kind == "ti":
        names = ("證券代號", "外陸資買賣超股數(不含外資自營商)", "外資自營商買賣超股數", "投信買賣超股數", "自營商買賣超股數")
        if any(n not in at for n in names):
            raise ValueError(f"T86 欄位不符：{fields}")
        c, a, b, t, n = (at[x] for x in names)
        take = lambda r: [num(r[a]) + num(r[b]), num(r[t]), num(r[n])]  # noqa: E731
    elif kind == "oi":                                   # 欄位名重複，只能照位置：10 外資合計、13 投信、22 自營商合計
        if len(fields) != 24 or fields[0] != "代號" or fields[23] != "三大法人買賣超股數合計":
            raise ValueError(f"櫃買三大法人欄位不符：{fields}")
        c, take = 0, lambda r: [num(r[10]), num(r[13]), num(r[22])]
    elif kind == "tm":                                   # 6 融資今日餘額、12 融券今日餘額
        if len(fields) < 14 or fields[0] != "代號" or "今日餘額" not in fields[6] or "今日餘額" not in fields[12]:
            raise ValueError(f"MI_MARGN 欄位不符：{fields}")
        c, take = 0, lambda r: [num(r[6]), num(r[12])]
    else:
        names = ("代號", "資餘額", "券餘額")
        if any(n not in at for n in names):
            raise ValueError(f"櫃買融資欄位不符：{fields}")
        c, a, b = (at[x] for x in names)
        take = lambda r: [num(r[a]), num(r[b])]  # noqa: E731
    out = {}
    for row in table["data"]:
        code = str(row[c]).strip().upper() if isinstance(row, list) and len(row) >= min(len(fields), 13) else ""
        if CODE.fullmatch(code):
            out[code] = take(row)
    return out


def ask(url: str):
    with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=40) as r:
        return json.load(r)


def fetch(kind: str, day: date, get=ask, sleep=time.sleep):
    """一張表，最多問三次；真的不行就丟錯。"""
    error: Exception | None = None
    for i in range(3):
        if i:
            sleep(6 * i)
        try:
            return parse(kind, get(URLS[kind].format(d=day)), day.isoformat())
        except urllib.error.HTTPError as e:
            if e.code in REFUSED:
                raise Refused(f"{day} {kind}：網站回 {e.code}，這班先停") from e
            error = e
        except Exception as e:  # noqa: BLE001
            error = e
    raise RuntimeError(f"{day} {kind}：{type(error).__name__}: {error}"[:220])


def one_day(day: date, get=ask, sleep=time.sleep) -> dict | None:
    """四張表都齊 → 那一天；兩個市場都沒開盤 → None；只有一部分 → 丟錯（下一班再試）。"""
    def site(kinds):
        got = []
        for i, kind in enumerate(kinds):
            if i:
                sleep(PAUSE)
            got.append(fetch(kind, day, get, sleep))
            if got[0] is None:                           # 法人表沒有＝沒開盤，不用再問融資
                return [None, None]
        return got
    with ThreadPoolExecutor(2) as pool:                  # 兩個網站各走各的
        (ti, tm), (oi, om) = pool.map(site, (("ti", "tm"), ("oi", "om")))
    got = {"ti": ti, "tm": tm, "oi": oi, "om": om}
    if all(v is None for v in got.values()):
        return None
    short = [k for k, v in got.items() if v is None or len(v) < MIN_ROWS[k]]
    if short:
        raise RuntimeError(f"{day} 不完整：" + "、".join(f"{k}={len(got[k] or {})}" for k in short))
    return {"inst": {**ti, **oi}, "margin": {**tm, **om}, "n": [len(ti), len(oi), len(tm), len(om)]}


def read(path: str) -> dict:
    if not os.path.exists(path):
        return {"days": {}}
    with gzip.open(path, "rt", encoding="utf-8") as fh:
        return json.load(fh)


def write(path: str, data: dict) -> None:
    data = {"days": {d: data["days"][d] for d in sorted(data["days"])}}
    with open(path + ".tmp", "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, filename="") as fh:   # mtime=0：內容一樣，檔案就一樣
        fh.write(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode())
    os.replace(path + ".tmp", path)


def run(root: str, limit: int, minutes: float, *, get=ask, sleep=time.sleep, clock=time.monotonic, first: date = FIRST, last: date = LAST) -> dict:
    folder = os.path.join(root, OUT)
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, "index.json")
    index = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    have, off = set(index.get("days") or []), set(index.get("off") or [])
    todo = [last - timedelta(days=i) for i in range((last - first).days + 1)]           # 新的先補
    todo = [d for d in todo if d.weekday() < 5 and d.isoformat() not in have | off]
    began, asked, bad, months = clock(), 0, [], {}
    for day in todo[:limit]:
        if clock() - began > minutes * 60 or len(bad) >= 5:
            break
        if asked:
            sleep(PAUSE)
        asked += 1
        try:
            got = one_day(day, get, sleep)
        except Refused as e:
            bad.append(str(e))
            print(e, flush=True)
            break
        except Exception as e:  # noqa: BLE001
            bad.append(str(e))
            print("沒抓到", e, flush=True)
            continue
        key = day.isoformat()
        if got is None:
            off.add(key)
            continue
        month = key[:7]
        if month not in months:
            months[month] = read(os.path.join(folder, month + ".json.gz"))
        months[month]["days"][key] = got
        have.add(key)
        print(key, got["n"], flush=True)
    for month, data in months.items():
        write(os.path.join(folder, month + ".json.gz"), data)
    left = sum(1 for d in todo if d.isoformat() not in have | off)
    out = {"first": first.isoformat(), "last": last.isoformat(), "days": sorted(have), "off": sorted(off), "done": left == 0,
           "updated": datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="seconds") if asked else index.get("updated")}
    if asked:
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"這班問了 {asked} 天、失敗 {len(bad)} 天；有 {len(have)} 天，還差 {left} 天")
    return {**out, "asked": asked, "left": left, "bad": bad}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("data")
    ap.add_argument("--limit", type=int, default=400)
    ap.add_argument("--minutes", type=float, default=45)
    a = ap.parse_args()
    got = run(a.data, a.limit, a.minutes)
    return 1 if got["asked"] and got["bad"] and len(got["bad"]) == got["asked"] else 0


if __name__ == "__main__":
    sys.exit(main())
