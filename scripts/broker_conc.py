"""主力集中度 10／20／50 日（2026-12-31 使用者：選股「主力籌碼」「大主力」要有 10、20、50 日的集中度）。

集中度＝最近 n 個交易日分點主力買賣超合計 ÷ 同一段時間的成交量合計 × 100（%）。
只讀 data 分支已經存好的每月檔（tpex/broker-main/YYYY-MM.json.gz）重算，幾秒就好，一次都不問券商、不連線——
這是跟 broker_main_mirror.py 分開的原因：那一支改了推上 main 會整批重抓。

寫 tpex/broker-main/conc.json（Worker /api/broker-main?conc=1 原封不動轉給網頁）：
  {status, date, prev, need, used, usedPrev, cols, rows: {代號: [c10, c20, c50, up, p10, p20, p50, pup]}}
- date＝broker-main.json 的那一天；prev＝它的前一個交易日。p 開頭＝算到前一個交易日的同樣幾個數字（選股頁切「前一天」用）。
- up＝三期都比前一個交易日的同一期高 1、都比較低 -1、其他 0。前一天的 50 日湊不滿時，兩天用一樣長的窗來比（一邊 48 天一邊 47 天不公平）。
- used、usedPrev＝50 日那一期實際用了幾天：每月檔 2026-10-19 才開始存，不到 50 天就用現有的全部，滿了自己會是 50。
- null＝算不出來：那段時間裡有一天只知道量、不知道主力，或那天沒存全市場的量又沒有這一檔。
用法：python3 broker_conc.py DATA_DIR
"""

from __future__ import annotations

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from broker_main_mirror import load_months, write_json  # noqa: E402

SPANS = (10, 20, 50)
COLS = ["c10", "c20", "c50", "up", "p10", "p20", "p50", "pup"]


def main_days(months: dict[str, dict[str, list]], newest: str) -> list[str]:
    """有分點主力的交易日（只存了量的日子不算），舊到新。"""
    return [d for d in sorted(months) if d <= newest and any(row[0] is not None for row in months[d].values())]


def ratio(code: str, days: list[str], months: dict, whole: set[str]) -> float | None:
    """這幾天的集中度（%，沒有四捨五入）。沒有這一檔（或沒有量）的日子：那天全市場都存了＝沒成交（0），不然就是不知道。"""
    net = vol = 0
    for d in days:
        row = months[d].get(code)
        if d not in whole and (row is None or row[1] is None):
            return None
        if row is None:
            continue
        if row[0] is None:
            return None
        net += row[0]
        vol += row[1] or 0   # 全市場的量都存過、這一檔是空的＝那天沒成交（跟 broker_main_mirror.summarize 同一個算法）
    return net / vol * 100 if vol > 0 else None


def day_of(code: str, days: list[str], at: int, months: dict, whole: set[str]) -> list:
    """算到 days[at] 那一天：[10 日, 20 日, 50 日, 三增]。"""
    if at < 0 or code not in months[days[at]]:
        return [None, None, None, None]
    now = [ratio(code, days[max(0, at - n + 1):at + 1], months, whole) for n in SPANS]
    if at < 1:
        return now + [None]
    up = down = True
    for n in SPANS:
        k = min(n, at)   # 前一天最多只有 at 天可以用：兩天取一樣長
        a, b = ratio(code, days[at - k + 1:at + 1], months, whole), ratio(code, days[at - k:at], months, whole)
        if a is None or b is None:
            return now + [None]
        up, down = up and a > b, down and a < b
    return now + [1 if up else -1 if down else 0]


def build(months: dict, whole: set[str], newest: str) -> dict | None:
    days = main_days(months, newest)
    if not days or days[-1] != newest:
        return None
    at = len(days) - 1
    rows = {}
    for code in sorted(c for c, row in months[newest].items() if row[0] is not None):
        got = day_of(code, days, at, months, whole) + day_of(code, days, at - 1, months, whole)
        if any(v is not None for v in got):
            rows[code] = [round(v, 4) if isinstance(v, float) else v for v in got]
    return {"status": "ok", "date": newest, "prev": days[at - 1] if at else None, "need": SPANS[-1],
            "used": min(SPANS[-1], at + 1), "usedPrev": min(SPANS[-1], at), "cols": COLS, "rows": rows}


def main() -> int:
    data_dir = sys.argv[1]
    try:
        with open(os.path.join(data_dir, "tpex", "broker-main.json"), encoding="utf-8") as fh:
            newest = str(json.load(fh)["date"])
    except (OSError, ValueError, KeyError) as exc:
        print("還沒有 broker-main.json，先不算", exc)
        return 0
    out = build(*load_months(data_dir), newest)
    if not out:
        print("每月檔裡沒有", newest, "的主力，先不算")
        return 0
    write_json(os.path.join(data_dir, "tpex", "broker-main", "conc.json"), out)
    print("主力集中度", out["date"], "檔數", len(out["rows"]), "50 日實際用", out["used"], "天")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
