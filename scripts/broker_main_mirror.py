"""分點主力鏡像（2026-12-22 使用者：盤後選股的「主力」改成跟老師的選股系統同一種算法）。

算法（跟老師那邊對過，張數、5 日、20 日、連買天數都一樣）：
- 當天分點主力＝當天買超最多的 15 個券商分點合計 － 賣超最多的 15 個分點合計（張）。
- 5／10／20 日＝每天的數字直接加總（不是整段區間重新排前 15 名）；連買天數＝連續幾天是正的，當天沒有成交算 0、會中斷。
資料：富邦證券「主力進出」公開網頁的圖表資料（MoneyDJ，CZCO.DJBCD，不用登入、沒有驗證碼），一檔一次請求就有最近 45 個交易日的
日期、收盤價、分點主力。這是券商的網頁、不是正式的資料服務：慢慢抓（4 條同時、每條之間停一下），版面改了就會抓不到。

跟我們自己的「主力大單」（永豐逐筆，盤中就有、只有約 680 檔）是兩種不同的東西，不要混在一起。

每天寫兩種檔（data 分支）：
- tpex/broker-main.json：最新一天整理好的一份，Worker /api/broker-main 直接轉給網頁。
    {status, date, updated, days, minAvgVol, cols, rows: {代號: [照 cols 的順序]}}
- tpex/broker-main/YYYY-MM.json.gz：每天每檔的 [分點主力, 成交量(張), 收盤]，留著以後算更長的天數。

大部分股票還停在前一天（富邦還沒更新）就不寫，等下一班；抓到的檔數太少也不寫，不會拿殘缺的蓋掉好的。
用法：python3 broker_main_mirror.py DATA_DIR [--force] [--codes 2330,2317（只試幾檔、不寫檔）]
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
from collections import Counter
from datetime import date, datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from daytrade_mirror import UA, tpex_quotes, twse_quotes  # noqa: E402

TW = timezone(timedelta(hours=8))
BCD_URL = "https://fubon-ebrokerdj.fbs.com.tw/Z/ZC/ZCO/CZCO.DJBCD?A={code}"
SHARES_URL = "https://tw-groups.judystock.workers.dev/api/turnover-watch?codes={codes}"
WORKERS = 4
PAUSE = 0.25
PROBE = ["2330", "2317", "2454", "2303", "2603", "3231", "2382", "3481", "2409", "5347", "6488", "8069"]   # 先問這幾檔有沒有新的一天
MIN_COVER = 0.9          # 抓到、而且已經更新到最新一天的檔數要有這個比例才寫
MIN_AVG_VOL = 500        # 老師名單的內定量門檻：20 日均量 500 張（網頁端用）
MIN_DAY_ROWS = 1000      # 一天至少要有這麼多檔才存進每月檔
MIN_VOL_ROWS = 1500      # 每月檔裡那天有這麼多檔的成交量＝兩個市場都存過了，不用再問
KEEP_MONTHS = 14
COLS = ["name", "streak", "d1", "d5", "d10", "d20", "a1", "a5", "a10", "v1", "v5", "v10", "v20", "av20", "shares", "close", "pct"]


def fetch(url: str, attempts: int = 4, timeout: float = 40.0) -> bytes:
    last: Exception | None = None
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:  # noqa: S310
                return r.read()
        except Exception as exc:  # noqa: BLE001
            last = exc
            time.sleep(3 * (attempt + 1))
    raise last if last else RuntimeError(url)


def full_dates(marks: list[str], today: date) -> list[str]:
    """MMDD → YYYY-MM-DD。最後一天一定不會超過今天；往前走遇到月日變大就是跨到前一年。"""
    out: list[str] = []
    year, prev = today.year, f"{today:%m%d}"
    for mark in reversed(marks):
        if mark > prev:
            year -= 1
        prev = mark
        out.append(f"{year}-{mark[:2]}-{mark[2:]}")
    return out[::-1]


def parse_bcd(text: str, today: date) -> dict[str, tuple[int, float | None]] | None:
    """三段用空白隔開：日期 MMDD、收盤價、分點主力（張）。「-」＝當天沒有成交，主力算 0。格式不對回 None。"""
    parts = text.strip().split()
    if len(parts) != 3:
        return None
    marks, closes, mains = (p.split(",") for p in parts)
    if not marks or len(marks) != len(closes) or len(marks) != len(mains) or not all(re.fullmatch(r"\d{4}", m) for m in marks):
        return None
    out: dict[str, tuple[int, float | None]] = {}
    for day, close, main in zip(full_dates(marks, today), closes, mains):
        try:
            value = 0 if main in ("-", "") else int(round(float(main)))
            price = None if close in ("-", "") else float(close)
        except ValueError:
            return None
        out[day] = (value, price)
    return out


def streak_of(values: list[int]) -> int:
    """最後一天往回連續幾天同方向：正＝連買、負＝連賣；最後一天是 0 就是 0。"""
    if not values or not values[-1]:
        return 0
    sign = 1 if values[-1] > 0 else -1
    n = 0
    for v in reversed(values):
        if v * sign <= 0:
            break
        n += 1
    return sign * n


def month_path(data_dir: str, month: str) -> str:
    return os.path.join(data_dir, "tpex", "broker-main", f"{month}.json.gz")


def load_months(data_dir: str) -> dict[str, dict[str, list]]:
    folder = os.path.join(data_dir, "tpex", "broker-main")
    days: dict[str, dict[str, list]] = {}
    for name in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        if name.endswith(".json.gz"):
            with gzip.open(os.path.join(folder, name), "rt", encoding="utf-8") as fh:
                days.update(json.load(fh).get("days") or {})
    return days


def write_gz(path: str, payload) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
    tmp = path + ".tmp"
    with open(tmp, "wb") as raw, gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as fh:   # 內容一樣就一個位元都不變，git 才不會每次都算有改
        fh.write(body)
    os.replace(tmp, path)


def shares_of(codes: list[str], old: dict[str, int]) -> dict[str, int]:
    """已發行張數：自己網站週轉率那份（證交所、櫃買公司基本資料）；問不到就沿用上一次的。"""
    out = dict(old)
    for i in range(0, len(codes), 400):
        try:
            payload = json.loads(fetch(SHARES_URL.format(codes=",".join(codes[i:i + 400])), attempts=3))
            for row in payload.get("rows") or []:
                if row.get("sharesLots"):
                    out[str(row["code"])] = int(row["sharesLots"])
        except Exception as exc:  # noqa: BLE001
            print("發行張數沒問到", i, exc, file=sys.stderr)
    return out


def summarize(code: str, dates: list[str], series: dict[str, tuple[int, float | None]], volumes: dict[str, dict[str, int]],
              name: str, shares: int | None, quote: dict | None) -> list | None:
    """一檔最新一天的整理。dates＝全市場的交易日（舊到新）；這檔最新一天沒資料回 None。"""
    last = dates[-1]
    if last not in series:
        return None
    mains = [series[d][0] if d in series else 0 for d in dates]
    closes = [series[d][1] if d in series else None for d in dates]
    vols = [(volumes.get(d) or {}).get(code) for d in dates]

    def total(n: int) -> int:
        return sum(mains[-n:])

    def amount(n: int) -> int:   # 每天的張數 × 那天收盤，加總（萬元）
        return round(sum(m * c for m, c in zip(mains[-n:], closes[-n:]) if c) / 10)

    def volume(n: int) -> int | None:   # 期間裡有一天的全市場成交量還沒有就不給（缺一天會讓比例偏高）
        if len(dates) < n or any(not volumes.get(d) for d in dates[-n:]):
            return None
        return sum(v or 0 for v in vols[-n:])

    v20 = volume(20)
    close = closes[-1]
    return [name, streak_of(mains), total(1), total(5), total(10), total(20), amount(1), amount(5), amount(10),
            volume(1), volume(5), volume(10), v20, round(v20 / 20) if v20 is not None else None, shares, close,
            quote.get("chg") if quote else None]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("data_dir")
    ap.add_argument("--force", action="store_true", help="就算沒有新的一天也重抓")
    ap.add_argument("--codes", default="", help="只試這幾檔、印出來、不寫檔")
    args = ap.parse_args()
    today = datetime.now(TW).date()
    if args.codes:
        for code in args.codes.split(","):
            series = parse_bcd(fetch(BCD_URL.format(code=code)).decode("big5", "replace"), today) or {}
            days = sorted(series)
            values = [series[d][0] for d in days]
            print(code, days[-1] if days else "沒資料", "當天", values[-1:], "5日", sum(values[-5:]), "20日", sum(values[-20:]), "連", streak_of(values))
        return 0

    out_path = os.path.join(args.data_dir, "tpex", "broker-main.json")
    old = json.load(open(out_path, encoding="utf-8")) if os.path.exists(out_path) else {}

    def one(code: str):
        try:
            series = parse_bcd(fetch(BCD_URL.format(code=code)).decode("big5", "replace"), today)
        except Exception as exc:  # noqa: BLE001
            print("沒抓到", code, exc, file=sys.stderr)
            series = None
        time.sleep(PAUSE)
        return code, series

    probe = {c: s for c, s in map(one, PROBE) if s}
    if len(probe) < len(PROBE) // 2:
        print("試抓的幾檔大半沒有資料：網頁可能改版或擋掉了", file=sys.stderr)
        return 1
    newest = Counter(max(s) for s in probe.values()).most_common(1)[0][0]
    if newest <= str(old.get("date") or "") and not args.force:
        print("富邦最新還是", newest, "，已經有了，這班不用抓")
        return 0

    # 全市場交易日＝試抓那幾檔的日期聯集；成交量一天一份，已經存過的不再問
    dates = sorted(set().union(*(set(s) for s in probe.values())))
    months = load_months(args.data_dir)
    volumes: dict[str, dict[str, int]] = {d: {c: r[1] for c, r in rows.items() if r[1] is not None} for d, rows in months.items()}
    quotes: dict[str, dict] = {}
    for day in dates:
        if day != dates[-1] and len(volumes.get(day) or {}) >= MIN_VOL_ROWS:
            continue
        got: dict[str, dict] = {}
        try:
            tse, otc = twse_quotes(date.fromisoformat(day)), tpex_quotes(args.data_dir, date.fromisoformat(day))
            if len(tse) > 800 and len(otc) > 600:   # 少一個市場就當沒有，不能只存一半
                got = {**otc, **tse}
        except Exception as exc:  # noqa: BLE001
            print("成交量沒抓到", day, exc, file=sys.stderr)
        if got:
            volumes[day] = {c: q["vol"] for c, q in got.items()}
        else:
            volumes.pop(day, None)
        if day == dates[-1]:
            quotes = got
        time.sleep(3)
    print("成交量有", sum(1 for d in dates if volumes.get(d)), "／", len(dates), "天")
    if not quotes:
        print("最新一天的全市場行情沒抓到，等下一班", file=sys.stderr)
        return 1

    codes = sorted(c for c, q in quotes.items() if re.fullmatch(r"[1-9]\d{3}", c) and not q["name"].endswith("DR"))
    started = time.time()
    series_of = dict(probe)
    with cf.ThreadPoolExecutor(WORKERS) as pool:
        for i, (code, series) in enumerate(pool.map(one, [c for c in codes if c not in probe]), 1):
            if series:
                series_of[code] = series
            if i % 300 == 0:
                print(i, "檔", round(time.time() - started), "秒", flush=True)
    traded = [c for c in codes if quotes[c]["vol"] > 0]
    fresh = [c for c in traded if newest in (series_of.get(c) or {})]
    print("有成交", len(traded), "檔，抓到最新一天", len(fresh), "檔，", round(time.time() - started), "秒")
    if len(fresh) < len(traded) * MIN_COVER:
        print("更新到", newest, "的還不到", f"{MIN_COVER:.0%}", "，這班不寫，等下一班")   # 富邦還在更新是正常的，不算失敗（不然 GitHub 會寄失敗信）
        return 0

    old_cols = old.get("cols") or []
    old_shares = {c: r[old_cols.index("shares")] for c, r in (old.get("rows") or {}).items() if "shares" in old_cols and r[old_cols.index("shares")]}
    shares = shares_of(fresh, old_shares)
    rows = {}
    for code in fresh:
        row = summarize(code, dates, series_of[code], volumes, quotes[code]["name"], shares.get(code), quotes[code])
        if row:
            rows[code] = row
    payload = {"status": "ok", "date": newest, "updated": datetime.now(TW).isoformat(timespec="seconds"), "days": len(dates), "minAvgVol": MIN_AVG_VOL,
               "source": "富邦證券主力進出（買超前 15 大分點合計 − 賣超前 15 大分點合計）", "cols": COLS, "rows": rows}

    for day in dates:
        rows_of = {c: [series_of[c][day][0], (volumes.get(day) or {}).get(c), series_of[c][day][1]] for c in series_of if day in series_of[c]}
        if len(rows_of) >= MIN_DAY_ROWS:
            months[day] = {**(months.get(day) or {}), **rows_of}
    for month in sorted({d[:7] for d in months}):
        write_gz(month_path(args.data_dir, month), {"month": month, "fields": ["分點主力", "成交量", "收盤"],
                                                    "days": {d: dict(sorted(months[d].items())) for d in sorted(months) if d[:7] == month}})
    keep = sorted({d[:7] for d in months})[-KEEP_MONTHS:]
    for month in {d[:7] for d in months} - set(keep):
        os.remove(month_path(args.data_dir, month))
    tmp = out_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, out_path)
    print(newest, "寫好", len(rows), "檔，連買 3 天以上", sum(1 for r in rows.values() if r[1] >= 3), "檔")
    return 0


if __name__ == "__main__":
    sys.exit(main())
