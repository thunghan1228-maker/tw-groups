"""隔日沖分點買超：全市場每一檔（2027-01-01 使用者：選股頁名單的「隔佔比、隔日沖(張)」只有當天漲 7% 以上的有數字，
「沒有漲 7% 以上的，隔日沖有時候它也會跌下來」→ 每一檔都要有，沒有買的寫 0）。

跟 daytrade_mirror.py 的 gap 同一批分點（GAP_BRANCHES）、同一個算法，只是範圍換成全部的普通股；
漲 7% 以上那幾檔已經在 tpex/daytrade/<日期>.json 裡，直接拿來用、不重問。
分開一支、分開存：全市場一天約 1,900 頁、十分鐘左右，不能讓每天晚上的隔日沖名單跟著等。

data 分支 tpex/daytrade-all/<日期>.json：
  {v, date, updated, names: [分點名稱…], rows: {代號: [買超張數, 隔佔比%, 那天成交量, [[第幾個分點, 張數]…]]}, left: [還沒問到的代號], total, tries}
清單 tpex/daytrade-all-index.json：{updated, dates: [新到舊], left: {日期: 還差幾檔}}。Worker /api/daytrade?all=N 直接接起來給網頁。
那天沒有成交的股票＝[0, 0, 0, []]；網頁讀不到的放 left（網頁寫「—」，不是 0）。

用法：python3 gap_all_mirror.py DATA_DIR
  一次只做一天：daytrade-index.json 最近 DAYS 天裡，最新的、還沒做完的那一天。做了一天回 0，沒有要做的回 3，那天的分點還沒公布、或網站問不到回 4。
"""

from __future__ import annotations

import concurrent.futures as cf
import json
import os
import re
import sys
import time
from datetime import date, datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import daytrade_mirror as dm  # noqa: E402

WORKERS, PAUSE = 4, 0.25   # 跟分點主力那一支一樣慢慢問
DAYS = 4                   # 網頁最多看到「前一天的前一天的前一天」
KEEP_DAYS = 30
BUDGET = 25 * 60           # 一天最多花這麼多秒；問不完的（成交量小的排在後面）下一班接著問
MAX_MISS = 12              # 連續這麼多檔問不到就停
MAX_TRIES = 4              # 同一天最多做幾次；剩下的那幾檔多半是網頁本來就沒有
CODE = re.compile(r"[1-9]\d{3}")
NAMES = list(dm.GAP_BRANCHES.values())
INDEX_OF = {b: i for i, b in enumerate(dm.GAP_BRANCHES)}


def read(path: str, empty):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return empty


def write(path: str, data) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".tmp", "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    os.replace(path + ".tmp", path)


def row(net: int, vol: int, brokers: list[list[int]]) -> list:
    return [net, round(net / vol * 100, 1) if vol else 0, vol, brokers]


def from_page(rows: list[dict], vol: int) -> list:
    mine = sorted(([INDEX_OF[x["b"]], x["net"]] for x in rows if x["b"] in INDEX_OF and x["net"] > 0), key=lambda x: -x[1])
    return row(sum(n for _, n in mine), vol, mine)


def from_gap(day_file: dict | None) -> dict[str, list]:
    """當天漲 7% 以上的那幾檔（daytrade_mirror 已經問過）。"""
    gap = (day_file or {}).get("gap") or {}
    if gap.get("names") != NAMES or gap.get("fields") != dm.GAP_FIELDS:
        return {}   # 分點名單換過＝舊的那幾檔不能混著用，重問
    at = {n: i for i, n in enumerate(NAMES)}
    out = {}
    for r in gap.get("rows") or []:
        q = dict(zip(dm.GAP_FIELDS, r))
        out[q["code"]] = row(q["net"], q["vol"], [[at[n], lots] for n, lots in q["brokers"]])
    return out


def build(day: str, quotes: dict[str, dict], got: dict[str, list], ask=dm.zco, budget: float = BUDGET, pause: float = PAUSE, clock=time.monotonic) -> tuple[dict[str, list], list[str]] | None:
    """quotes＝那天全市場的行情（vol 張），got＝已經有的。回 (每一檔, 還沒問到的)；那天還沒公布回 None。"""
    want = sorted((c for c in quotes if CODE.fullmatch(c)), key=lambda c: (-quotes[c]["vol"], c))
    out = {c: r for c, r in got.items() if c in quotes}
    for c in want:
        if not quotes[c]["vol"]:   # 只有零股：沒有整張可以算
            out.setdefault(c, row(0, 0, []))
    todo, t0, miss, said = [c for c in want if c not in out], clock(), [0], [0]
    the_day = date.fromisoformat(day)
    for c in todo[:3]:   # 先問量最大的三檔：都是空的＝那天的分點還沒公布
        try:
            rows = ask(c, the_day)
        except Exception as exc:  # noqa: BLE001
            print("沒問到", day, c, exc, file=sys.stderr)
            continue
        if rows:
            out[c] = from_page(rows, quotes[c]["vol"])
    if len(todo) >= 3 and not any(c in out for c in todo[:3]):
        return None

    def one(code: str):
        if miss[0] >= MAX_MISS or clock() - t0 > budget:
            return None
        try:
            rows = ask(code, the_day)
            time.sleep(pause)
        except Exception as exc:  # noqa: BLE001
            miss[0] += 1
            print("沒問到", day, code, exc, file=sys.stderr)
            return None
        miss[0] = 0
        said[0] += 1
        if said[0] % 300 == 0:
            print(day, "問了", said[0], "／", len(todo), f"{clock() - t0:.0f} 秒", flush=True)
        return (code, from_page(rows, quotes[code]["vol"])) if rows else None   # 有成交、網頁卻是空的＝不知道，不是 0

    for _ in range(2):
        left = [c for c in todo if c not in out]
        if not left or miss[0] >= MAX_MISS or clock() - t0 > budget:
            break
        with cf.ThreadPoolExecutor(WORKERS) as pool:
            out.update(r for r in pool.map(one, left) if r)
    return out, [c for c in want if c not in out]


def pick_day(data_dir: str) -> tuple[str, dict] | None:
    """最近幾天裡最新的、還沒做完的那一天 → (日期, 已經存的那一份)。"""
    dates = sorted(read(os.path.join(data_dir, "tpex", "daytrade-index.json"), {}).get("dates") or [], reverse=True)[:DAYS]
    for day in dates:
        old = read(os.path.join(data_dir, "tpex", "daytrade-all", f"{day}.json"), {})
        if old.get("names") != NAMES:
            return day, {}
        if old.get("left") and int(old.get("tries") or 0) < MAX_TRIES:
            return day, old
    return None


def quotes_of(data_dir: str, day: str) -> dict[str, dict]:
    tw, otc = dm.twse_quotes(date.fromisoformat(day)), dm.tpex_quotes(data_dir, date.fromisoformat(day))
    if len(tw) < 800 or len(otc) < 600:
        raise RuntimeError(f"行情不齊 上市 {len(tw)}、上櫃 {len(otc)}")
    return {**otc, **tw}


def main(data_dir: str, quotes=quotes_of, ask=dm.zco, pause: float = PAUSE) -> int:
    picked = pick_day(data_dir)
    if not picked:
        print("最近", DAYS, "天都做完了")
        return 3
    day, old = picked
    folder = os.path.join(data_dir, "tpex", "daytrade-all")
    try:
        q = quotes(data_dir, day)
        got = {**(old.get("rows") or {}), **from_gap(dm.load_day(data_dir, day))}
        made = build(day, q, got, ask, pause=pause)
    except Exception as exc:  # noqa: BLE001
        print("失敗", day, exc, file=sys.stderr)
        return 4
    if not made:
        print(day, "的分點還沒公布")
        return 4
    rows, left = made
    now = datetime.now(dm.TW).isoformat(timespec="seconds")
    write(os.path.join(folder, f"{day}.json"), {"v": 1, "date": day, "updated": now, "names": NAMES, "rows": dict(sorted(rows.items())),
                                                "left": left, "total": len(rows) + len(left), "tries": int(old.get("tries") or 0) + 1})
    have = sorted((f[:10] for f in os.listdir(folder) if re.fullmatch(r"\d{4}-\d\d-\d\d\.json", f)), reverse=True)
    for gone in have[KEEP_DAYS:]:
        os.remove(os.path.join(folder, f"{gone}.json"))
    index_path = os.path.join(data_dir, "tpex", "daytrade-all-index.json")
    was = read(index_path, {}).get("left") or {}
    write(index_path, {"updated": now, "dates": have[:KEEP_DAYS], "left": {d: n for d, n in {**was, day: len(left)}.items() if n and d in have[:KEEP_DAYS]}})
    print(day, "有", len(rows), "檔，還差", len(left), "檔，隔日沖有買的", sum(r[0] > 0 for r in rows.values()), "檔", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
