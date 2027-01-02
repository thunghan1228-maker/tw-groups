"""千張大戶（和 400、600、800 張以上）每週的變化，全市場一次算好（2026-12-31 使用者：選股「大主力」要有千張大戶的持股、戶數、連增週數）。

只讀 data 分支已經存好的集保股權分散表（tpex/tdcc-YYYY-MM-DD.json、tdcc-index.json，由 tpex-data.yml 每週抓）重算，不連線。
寫 tpex/holder/<400|600|800|1000>.json（Worker /api/holder-board?lv=1000 原封不動轉給網頁）：
  {status, lv, date, span, weeks, cols, rows: {代號: [照 cols 的順序]}}
- pct＝這個張數以上的大戶合計持股比例（%）、n＝合計幾戶；pp＝前一週的比例。
- d1、d2…＝持股比例比 1、2…週前多幾個百分點；h1、h2…＝戶數多幾戶（少的是負的）；那一週沒有這一檔＝null。
- rp、rn＝持股比例、戶數連續幾週增加（正）、連續幾週減少（負），跟前一週一樣就斷掉（0）。weeks＝跟 span 對齊的那幾週的日期。
- 減資、分割換發新股的那一週，集保把整間公司的股票記在同一個帳戶（合計 1 戶、千張以上 100%），不是大戶真的買賣：那一檔那一週當成沒有資料，
  不然換發那一週會變成「大增」、隔一週變成「大減」（2026-10 有一檔因此「一週少 60 個百分點」，排到減少第一名）。
另外寫 tpex/holder/hist-<400|600|800|1000>.json（2027-01-02 選股頁「排行圖表」用；Worker /api/holder-board?lv=1000&hist=1）：
  {status, lv, weeks: [日期, 最新的在前面], rows: {代號: [[每一週的持股比例 %…], [每一週幾戶…]]}}，那一週沒有這一檔＝null，最後面連續的 null 不寫。
用法：python3 holder_board.py DATA_DIR
"""

from __future__ import annotations

import json
import os
import re
import sys

LEVELS = {400: (12, 13, 14, 15), 600: (13, 14, 15), 800: (14, 15), 1000: (15,)}   # 集保的級距：12＝400–600 張、13＝600–800、14＝800–1000、15＝1000 張以上
SPANS = (1, 2, 3, 4, 8, 12)
COLS = ["pct", "n", "pp"] + [k + str(s) for s in SPANS for k in ("d", "h")] + ["rp", "rn"]
STOCK = re.compile(r"[1-9][0-9]{3}")
MIN_ROWS = 1500   # 最新一週至少要有這麼多檔才寫


def run_of(values: list) -> int:
    """values＝最新的在前面。連續幾期增加（正）、連續幾期減少（負）；一樣、沒有資料就停。"""
    n = way = 0
    for a, b in zip(values, values[1:]):
        if a is None or b is None or a == b:
            break
        now = 1 if a > b else -1
        if way and now != way:
            break
        way, n = now, n + 1
    return way * n


def series(weeks: list[tuple[str, dict]], code: str, want: tuple) -> tuple[list, list]:
    """一檔每一週的（持股比例、戶數），最新的在前面；那一週沒有這一檔＝None。"""
    pct, num = [], []
    for _, w in weeks:
        got = w.get(code)
        pct.append(round(sum(got[k][1] for k in want if k in got), 2) if got else None)
        num.append(sum(got[k][0] for k in want if k in got) if got else None)
    return pct, num


def history(weeks: list[tuple[str, dict]], level: int) -> dict:
    """每一檔每一週的原始數字：以前任何一週的排行、走勢小圖都從這裡算。這一週已經沒有的（下市）也要列：看以前那一週的排行時它還在。"""
    rows = {}
    for code in sorted(set().union(*(w for _, w in weeks))):
        pct, num = series(weeks, code, LEVELS[level])
        while pct and pct[-1] is None:
            pct.pop()
            num.pop()
        rows[code] = [pct, num]
    return {"status": "ok", "lv": level, "weeks": [d for d, _ in weeks], "rows": rows}


def board(weeks: list[tuple[str, dict]], level: int) -> dict:
    """weeks＝[(日期, {代號: {級距: (戶數, %)}})]，最新的在前面。"""
    rows = {}
    for code in sorted(weeks[0][1]):
        pct, num = series(weeks, code, LEVELS[level])
        row = [pct[0], num[0], pct[1] if len(pct) > 1 else None]
        for s in SPANS:
            old = s < len(pct) and pct[s] is not None
            row += [round(pct[0] - pct[s], 2) if old else None, num[0] - num[s] if old else None]
        rows[code] = row + [run_of(pct), run_of(num)]
    return {"status": "ok", "lv": level, "date": weeks[0][0], "span": list(SPANS), "weeks": [weeks[s][0] if s < len(weeks) else None for s in SPANS], "cols": COLS, "rows": rows}


def load(data_dir: str) -> list[tuple[str, dict]]:
    folder = os.path.join(data_dir, "tpex")
    out = []
    for name in sorted((x for x in os.listdir(folder) if re.fullmatch(r"tdcc-\d{4}-\d\d-\d\d\.json", x)), reverse=True)[:30]:
        with open(os.path.join(folder, name), encoding="utf-8") as fh:
            payload = json.load(fh)
        week: dict[str, dict] = {}
        swap = {str(code) for code, level, holders, _shares, _pct in payload["rows"] if int(level) == 17 and int(holders) == 1}   # 17＝合計。整間公司只剩一戶＝減資、分割換發新股，那一週全部先記在一個帳戶
        for code, level, holders, _shares, pct in payload["rows"]:
            if STOCK.fullmatch(str(code)) and str(code) not in swap and int(level) in LEVELS[400]:
                week.setdefault(str(code), {})[int(level)] = (int(holders), float(pct))
        out.append((payload["date"], week))
    return out


def main() -> int:
    weeks = load(sys.argv[1])
    if not weeks or len(weeks[0][1]) < MIN_ROWS:
        print("集保資料還沒有或太少，先不算")
        return 0
    folder = os.path.join(sys.argv[1], "tpex", "holder")
    os.makedirs(folder, exist_ok=True)
    for level in LEVELS:
        for name, made in ((f"{level}.json", board(weeks, level)), (f"hist-{level}.json", history(weeks, level))):
            path = os.path.join(folder, name)
            with open(path + ".tmp", "w", encoding="utf-8") as fh:
                json.dump(made, fh, ensure_ascii=False, separators=(",", ":"))
            os.replace(path + ".tmp", path)
    print("大戶每週變化", weeks[0][0], "檔數", len(weeks[0][1]), "一共", len(weeks), "週")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
