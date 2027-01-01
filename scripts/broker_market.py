"""整個市場的「主力進出」（億元）：加權、櫃買 K 線圖的副圖用（2027-01-01 使用者：加權指數下面要有主力進出）。

算法：每一檔當天的分點主力（買超前 15 大分點 − 賣超前 15 大分點，張）× 當天收盤價，上市的全部加起來＝加權那條、上櫃的加起來＝櫃買那條。
跟使用者給的參考版面對過：金額加總最像，用張數加總差很多。ETF、存託憑證不算（分點主力那份本來就沒有）。

兩段資料，兩支排程各寫各的檔（同時推也不會互相蓋掉），Worker /api/broker-main?mkt=1 合在一起給網頁：
1. tpex/broker-main/market.json：每月檔有全市場主力的日子（2026-10-19 起），只讀已經存好的檔重算、不連線。broker-main.yml 每晚跑完接著算。
     {status, date, days: [日期…], tse: [億元…], otc: [億元…]}
2. tpex/broker-main/market-old.json：更早的日子（--old N，broker-market-old.yml）。全市場每天一千九百檔、每檔一頁，舊日子太多，
   所以每天只問成交值最大的上市 TOP_TSE 檔、上櫃 TOP_OTC 檔（拿 51 天有全市場的日子比過：跟全部加起來的相關 0.998 以上，平均差不到一成）。
     {status, days, tse, otc, topTse, topOtc}；問到的每一檔另外存在 tpex/broker-main/old/YYYY-MM.json.gz（算法要改的時候不用重問，下一班會照新算法重寫）。
   那個檔的 miss＝這天少了哪幾檔但不影響的；沒滿 180 檔又沒有 miss 的那天，下一班只補問少的。
   從最近的日子往前補，補到 OLD_START 為止；補完以後一個請求都不會再送。
   問的是平常每晚那一家以外的券商網站（同一套公開網頁、同一份資料），4 條同時、每條之間停一下，連續問不到就停。
用法：python3 broker_market.py DATA_DIR [--old 幾天]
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
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import daytrade_mirror as dm  # noqa: E402
from broker_main_mirror import PAUSE, WORKERS, day_main, load_months, write_gz, write_json  # noqa: E402

OLD_START = "2026-01-02"
TOP_TSE, TOP_OTC = 120, 60
MAX_LOST = 0.01          # 沒問到的那幾檔，成交值加起來不能超過要問的 1%；
TOP_MUST = 20            # 成交值前 20 大一檔都不能少（一檔就可能是那天整個市場的一大塊）。不合就下一班再問
MAX_MISS = 12            # 連續這麼多檔問不到就整個停掉
CODE = re.compile(r"[1-9]\d{3}")
MIN_ROWS = 1000          # 一天有這麼多檔的主力才算「全市場」


def folder(data_dir: str) -> str:
    return os.path.join(data_dir, "tpex", "broker-main")


def read_json(path: str, empty):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return empty


def read_gz(path: str, empty):
    try:
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return empty


def otc_codes(data_dir: str, days: list[str]) -> dict[str, set[str]]:
    """每天的上櫃代號（tpex/quotes 每月檔）；那天沒有就不給，不拿別天的猜。"""
    out: dict[str, set[str]] = {}
    for month in sorted({d[:7] for d in days}):
        rows = read_gz(os.path.join(data_dir, "tpex", "quotes", f"{month}.json.gz"), {}).get("days") or {}
        out.update({d: {str(r[0]) for r in rows[d]} for d in days if d[:7] == month and rows.get(d)})
    return out


def amount(rows: dict[str, list], otc: set[str]) -> tuple[float, float]:
    """一天的 {代號: [主力張數, 量, 收盤]} → (上市, 上櫃) 億元。"""
    tse_sum = otc_sum = 0.0
    for code, (net, _vol, close, *_rest) in rows.items():
        if net is None or not close:
            continue
        if code in otc:
            otc_sum += net * close
        else:
            tse_sum += net * close
    return round(tse_sum / 1e5, 2), round(otc_sum / 1e5, 2)


def build(data_dir: str) -> dict | None:
    months, _ = load_months(data_dir)
    days = [d for d in sorted(months) if sum(1 for r in months[d].values() if r[0] is not None) >= MIN_ROWS]
    otc = otc_codes(data_dir, days)
    days = [d for d in days if d in otc]
    if not days:
        return None
    got = [amount(months[d], otc[d]) for d in days]
    return {"status": "ok", "date": days[-1], "days": days, "tse": [g[0] for g in got], "otc": [g[1] for g in got]}


def old_path(data_dir: str, month: str) -> str:
    return os.path.join(folder(data_dir), "old", f"{month}.json.gz")


def old_days(data_dir: str) -> tuple[dict[str, dict], dict[str, list]]:
    """存好的舊日子：({日期: {代號: [主力, 量, 收盤, 市場]}}, {日期: [少了不影響的代號]})。"""
    out: dict[str, dict] = {}
    miss: dict[str, list] = {}
    path = os.path.join(folder(data_dir), "old")
    for name in sorted(os.listdir(path)) if os.path.isdir(path) else []:
        if name.endswith(".json.gz"):
            got = read_gz(os.path.join(path, name), {})
            out.update(got.get("days") or {})
            miss.update(got.get("miss") or {})
    return out, miss


def write_old(data_dir: str, old: dict[str, dict]) -> None:
    days = sorted(old)
    got = [amount(old[d], {c for c, r in old[d].items() if r[3] == "OTC"}) for d in days]
    write_json(os.path.join(folder(data_dir), "market-old.json"), {
        "status": "ok", "days": days, "tse": [g[0] for g in got], "otc": [g[1] for g in got], "topTse": TOP_TSE, "topOtc": TOP_OTC})


def todo_days(data_dir: str, have: set[str], first: str) -> list[str]:
    """還沒補的交易日（新到舊）：從上櫃行情每月檔看哪幾天有開盤。"""
    out: list[str] = []
    path = os.path.join(data_dir, "tpex", "quotes")
    for name in sorted(os.listdir(path), reverse=True) if os.path.isdir(path) else []:
        if name.endswith(".json.gz") and OLD_START[:7] <= name[:7] <= first[:7]:
            out += [d for d, rows in (read_gz(os.path.join(path, name), {}).get("days") or {}).items() if rows and OLD_START <= d < first and d not in have]
    return sorted(out, reverse=True)


def pick(quotes: dict[str, dict], top: int) -> list[str]:
    """那一天成交值最大的幾檔（四碼股票，存託憑證不算）。"""
    rows = [(q["vol"] * q["close"], c) for c, q in quotes.items() if CODE.fullmatch(c) and not q["name"].endswith("DR") and q["vol"] and q["close"]]
    return [c for _, c in sorted(rows, reverse=True)[:top]]


class Gone(RuntimeError):
    pass


def ask_day(data_dir: str, day: str, got: dict | None = None, ask=day_main, tse=dm.twse_quotes, otc=dm.tpex_quotes, pause: float = PAUSE) -> tuple[dict, list[str]] | None:
    """一個舊日子：先問那天的行情，挑成交值最大的，再一檔一檔問分點主力（got＝以前問到的，不重問），沒問到的最後再問一次。
    回 (每一檔, 少了不影響的代號)；少的會影響回 None；連續問不到就丟 Gone。"""
    both = {"TSE": tse(date.fromisoformat(day)), "OTC": otc(data_dir, date.fromisoformat(day))}
    if len(both["TSE"]) < 800 or len(both["OTC"]) < 600:
        print(day, "行情不齊", len(both["TSE"]), len(both["OTC"]), file=sys.stderr)
        return None
    want = {c: m for m, top in (("TSE", TOP_TSE), ("OTC", TOP_OTC)) for c in pick(both[m], top)}
    worth = {c: both[m][c]["vol"] * both[m][c]["close"] for c, m in want.items()}
    out = {c: r for c, r in (got or {}).items() if c in want}
    miss = [0]

    def one(code: str):
        if miss[0] >= MAX_MISS:
            return None
        try:
            net = ask(code, day)
        except Exception as exc:  # noqa: BLE001
            print("沒問到", day, code, exc, file=sys.stderr)
            net = None
        miss[0] = miss[0] + 1 if net is None else 0
        time.sleep(pause)
        q = both[want[code]][code]
        return None if net is None else (code, [net, q["vol"], q["close"], want[code]])

    for _ in range(2):
        left = [c for c in want if c not in out]
        if not left:
            break
        with cf.ThreadPoolExecutor(WORKERS) as pool:
            out.update(r for r in pool.map(one, left) if r)
        if miss[0] >= MAX_MISS:
            raise Gone(f"{day} 連續 {MAX_MISS} 檔問不到，這班先停")
    left = [c for c in want if c not in out]
    lost, big = sum(worth[c] for c in left) / sum(worth.values()), set(sorted(worth, key=worth.get, reverse=True)[:TOP_MUST])
    print(day, "問到", len(out), "／", len(want), f"，少的占成交值 {lost:.2%}" if left else "", flush=True)
    return None if lost > MAX_LOST or big & set(left) else (out, sorted(left))


def fill_old(data_dir: str, limit: int) -> int:
    full = (build(data_dir) or {}).get("days") or []
    if not full:
        print("還沒有全市場的主力，不知道要從哪一天往前補")
        return 0
    old, miss = old_days(data_dir)
    old = {d: r for d, r in old.items() if d < full[0]}
    if old:
        write_old(data_dir, old)   # 不連線：算法改過、那一份不見了，照存好的每一檔重算（內容一樣就等於沒動）
    todo = todo_days(data_dir, {d for d, r in old.items() if len(r) >= TOP_TSE + TOP_OTC or d in miss}, full[0])
    print("舊日子補好", len(old), "天，還要問", len(todo), "天", flush=True)
    if not todo:
        return 0
    # 平常每晚問的是第一家；補舊日子量大，改從第二家開始，不要拖到每晚那一支
    dm.BROKER_SITES = dm.BROKER_SITES[1:] + dm.BROKER_SITES[:1]
    done = 0
    for day in todo[:limit]:
        try:
            res = ask_day(data_dir, day, old.get(day))
        except Gone as exc:
            print(exc, file=sys.stderr)
            break
        except Exception as exc:  # noqa: BLE001
            print(day, "這天沒補成", exc, file=sys.stderr)
            continue
        if res:
            old[day] = res[0]
            if res[1]:
                miss[day] = res[1]
            done += 1
            month = day[:7]
            write_gz(old_path(data_dir, month), {"month": month, "days": {d: old[d] for d in sorted(old) if d[:7] == month}, "miss": {d: miss[d] for d in sorted(miss) if d[:7] == month}})
            write_old(data_dir, old)   # 一天存一次：中間停掉，前面補好的也在
        time.sleep(2)
    print("這班補了", done, "天，還剩", len(todo) - done, "天")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("data_dir")
    ap.add_argument("--old", type=int, default=0, help="補舊日子，最多幾天")
    args = ap.parse_args()
    path = os.path.join(folder(args.data_dir), "market.json")
    if args.old:
        if not os.path.exists(path) and (first := build(args.data_dir)):   # 每晚那一支還沒寫過
            write_json(path, first)
        return fill_old(args.data_dir, args.old)
    out = build(args.data_dir)
    if not out:
        print("每月檔裡還沒有全市場的主力，先不算")
        return 0
    write_json(path, out)
    print("整個市場的主力進出", out["date"], len(out["days"]), "天，上市", out["tse"][-1], "億、上櫃", out["otc"][-1], "億")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
