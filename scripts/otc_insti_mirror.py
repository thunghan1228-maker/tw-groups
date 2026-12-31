"""上櫃三大法人買賣金額（每天一筆）鏡像：櫃買指數 K 線圖的副圖「外資現貨買賣超」「投信現貨買賣超」用（2026-12-31 使用者）。

來源＝櫃買中心公開的「三大法人買賣金額彙總表」（免費，一天一個請求，可以指定日期 → 歷史補得回來）。
正式站主機連不到櫃買中心，所以跟其他上櫃資料一樣，由 GitHub 的 runner 抓、存在 data 分支（.github/workflows/otc-insti.yml）。
輸出 <data>/tpex/otc-insti.json：
  { status, updated, source, days: [舊到新的日期], f: [外資及陸資], t: [投信], d: [自營商], off: [確認過沒開盤的平日] }
  單位＝億元（小數兩位），買超正、賣超負。
第一次會往回補 KEEP 個平日（分幾班補完，每次最多 PER_RUN 天、每天隔 PAUSE 秒），之後一班只多問一兩天。
跑法：python3 scripts/otc_insti_mirror.py <data 資料夾>      （--limit N 這次最多問幾天；--print 只印出來不寫檔）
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
URL = "https://www.tpex.org.tw/www/zh-tw/insti/summary?type=Daily&date={d:%Y/%m/%d}&response=json"
HEADERS = {"Accept": "application/json", "Accept-Language": "zh-TW,zh;q=0.9", "Referer": "https://www.tpex.org.tw/",
           "User-Agent": "Mozilla/5.0 (compatible; HanStock-mirror/1.0)"}
KEEP = 260        # 留幾個交易日（約一年，跟加權那邊差不多長）
PER_RUN = 90      # 一次最多問幾天：第一次分三班補滿一年，不一口氣問太多
PAUSE = 3
OUT = os.path.join("tpex", "otc-insti.json")
NAMES = {"f": "外資及陸資合計", "t": "投信", "d": "自營商合計"}
SOURCE = "櫃買中心三大法人買賣金額彙總表（上櫃股票，億元；外資含陸資）"


def fetch(day: date, attempts: int = 2):
    err: Exception | None = None
    for i in range(attempts):
        try:
            with urllib.request.urlopen(urllib.request.Request(URL.format(d=day), headers=HEADERS), timeout=40) as r:
                return json.load(r)
        except Exception as exc:  # noqa: BLE001
            err = exc
            time.sleep(PAUSE * (i + 1))
    raise RuntimeError(f"{day} 沒抓到：{err}")


def table_day(table: dict) -> str:
    """表上寫的日期（民國 115/12/30）→ 2026-12-30；看不懂回空字串。"""
    m = re.match(r"^(\d{2,3})/(\d{1,2})/(\d{1,2})$", str(table.get("date") or "").strip())
    return f"{int(m[1]) + 1911:04d}-{int(m[2]):02d}-{int(m[3]):02d}" if m else ""


def parse(payload, day: str) -> dict | None:
    """某一天的彙總表 → {f, t, d}（億元）。那天沒開盤（沒有表、表是空的）回 None；日期不是問的那一天、少一列、數字看不懂就丟錯，不硬算。"""
    tables = [t for t in (payload or {}).get("tables") or [] if t.get("data")]
    if not tables:
        return None
    table = tables[0]
    if table_day(table) != day:
        raise ValueError(f"問 {day}，表上是 {table.get('date')}")
    if [str(x).strip() for x in table.get("fields") or []][-1:] != ["買賣超(元)"]:
        raise ValueError(f"欄位改了：{table.get('fields')}")
    rows = {str(r[0]).strip().strip("　"): str(r[-1]) for r in table["data"]}
    out = {}
    for key, name in NAMES.items():
        text = rows.get(name, "").replace(",", "").strip()
        if not re.match(r"^-?\d+$", text):
            raise ValueError(f"{name} 看不懂：{rows.get(name)!r}")
        out[key] = round(int(text) / 1e8, 2)
    return out


def load(path: str) -> tuple[dict[str, dict], set[str]]:
    try:
        with open(path, encoding="utf-8") as fh:
            old = json.load(fh)
        return {d: {k: old[k][i] for k in NAMES} for i, d in enumerate(old["days"])}, set(old.get("off") or [])
    except (OSError, ValueError, KeyError, IndexError):
        return {}, set()


def todo(have: set[str], off: set[str], today: date, limit: int) -> list[date]:
    """還要問哪幾天：從今天往回數，平日、沒有資料、也沒確認過休市的（新的先問）。"""
    out, day, seen = [], today, 0
    first = min(have) if len(have) >= KEEP else ""      # 已經存滿一年：比最舊那天更早的不再問（存了也會被剪掉，不然休市日少的那一年每一班都會重抓同樣幾天）
    while seen < KEEP + 15 and len(out) < limit and day.isoformat() >= first:
        if day.weekday() < 5:
            seen += 1
            iso = day.isoformat()
            if iso not in have and iso not in off:
                out.append(day)
        day -= timedelta(days=1)
    return out


def dump(days: dict[str, dict], off: set[str], now: datetime) -> dict:
    keep = sorted(days)[-KEEP:]
    return {"status": "ok", "updated": now.isoformat(timespec="seconds"), "source": SOURCE, "days": keep,
            **{k: [days[d][k] for d in keep] for k in NAMES}, "off": sorted(d for d in off if keep and d >= keep[0])}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("data_dir")
    ap.add_argument("--limit", type=int, default=PER_RUN)
    ap.add_argument("--print", action="store_true", dest="show")
    args = ap.parse_args()
    path, now = os.path.join(args.data_dir, OUT), datetime.now(TW)
    days, off = load(path)
    before, fails = (len(days), len(off)), 0
    for day in todo(set(days), off, now.date(), args.limit):
        iso = day.isoformat()
        try:
            got = parse(fetch(day), iso)
        except (RuntimeError, ValueError) as exc:
            print("跳過", iso, exc, file=sys.stderr)
            fails += 1
            if fails >= 5:      # 連續不行就是對方不給或版面改了：停下來，已經抓到的照存
                print("失敗太多次，這一班先停", file=sys.stderr)
                break
            time.sleep(PAUSE)
            continue
        fails = 0
        if got:
            days[iso] = got
        elif (now.date() - day).days >= 3:      # 過了三天還是空的＝那天沒開盤；當天、昨天可能只是還沒公布，下一班再問
            off.add(iso)
        time.sleep(PAUSE)
    print("現在有", len(days), "天，這次多", len(days) - before[0], "天，沒開盤的平日", len(off))
    if args.show:
        print(json.dumps(dump(days, off, now), ensure_ascii=False))
        return 0
    if not days or (len(days), len(off)) == before:
        return 1 if fails and not days else 0
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(dump(days, off, now), fh, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
