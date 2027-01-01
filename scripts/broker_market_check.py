"""整個市場的主力進出（broker_market.py）的本機檢查：不連線，全部用編造的代號（91xx～99xx）。
跑法：python3 scripts/broker_market_check.py     改 broker_market.py 要跑。"""

import contextlib
import io
import json
import os
import random
import sys
import tempfile

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import broker_main_mirror as m  # noqa: E402
import broker_market as b  # noqa: E402

bad = 0
RND = random.Random(7)
TSE = [str(9100 + i) for i in range(1, 900) if 9100 + i not in (9906, 9908)][:850]
OTC = [str(1000 + i) for i in range(700)]
DAYS = ["2026-09-29", "2026-09-30", "2026-10-15", "2026-10-16", "2026-10-19", "2026-10-20"]   # 前四天只有上櫃行情（要往前補），後兩天全市場都有


def check(name: str, ok: bool, detail=None) -> None:
    global bad
    bad += not ok
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok or detail is None else f"\n        → {str(detail)[:600]}"))


def load(path: str):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def seed(folder: str) -> dict:
    """後兩天：全市場每檔 [主力, 量, 收盤]；六天的上櫃行情。"""
    full = {d: {c: [RND.randint(-900, 900), RND.randint(1, 9000), round(RND.uniform(10, 900), 2)] for c in TSE + OTC} for d in DAYS[4:]}
    full[DAYS[5]][TSE[3]][0] = None   # 那天這一檔只有量
    full[DAYS[5]][OTC[3]][2] = None   # 沒有收盤價
    m.write_gz(m.month_path(folder, "2026-10"), {"days": {**full, "2026-10-14": {c: [None, 5, 10.0] for c in TSE + OTC}}, "volAll": []})
    for month in ("2026-09", "2026-10"):
        m.write_gz(os.path.join(folder, "tpex", "quotes", f"{month}.json.gz"), {"month": month, "days": {d: [[c, "櫃" + c, 1, 1, 1, 10.0, 0.1, 5000] for c in OTC] for d in DAYS if d[:7] == month}})
    return full


def quotes(codes: list[str], mkt: str) -> dict:
    return {c: {"name": "測" + c + ("-DR" if i == 0 else ""), "close": 10.0 + i % 7, "vol": 0 if i == 1 else 100 + i * 3, "mkt": mkt} for i, c in enumerate(codes)}


def main() -> int:
    quiet = contextlib.redirect_stderr(io.StringIO())
    with tempfile.TemporaryDirectory() as tmp, quiet:
        folder = os.path.join(tmp, "tpex", "broker-main")
        os.makedirs(folder)
        check("還沒有每月檔：不寫、不當掉", b.build(tmp) is None and b.fill_old(tmp, 3) == 0 and not os.listdir(folder))
        full, out = seed(tmp), b.build(tmp)
        want = {mk: [round(sum(r[0] * r[2] for c, r in full[d].items() if r[0] is not None and r[2] and (c in set(OTC)) == (mk == "otc")) / 1e5, 2) for d in DAYS[4:]] for mk in ("tse", "otc")}
        check("只列全市場有主力的那幾天，只有量的日子不算", out["days"] == DAYS[4:] and out["date"] == DAYS[5], out["days"])
        check("上市、上櫃各自＝每一檔 主力張數 × 收盤價 加起來（億元）；沒有主力、沒有收盤的那一檔不加", out["tse"] == want["tse"] and out["otc"] == want["otc"], (out["tse"], want["tse"]))
        check("一張一百元＝十萬元：1,000 張 × 100 元＝1 億", b.amount({"9101": [1000, 9, 100.0], "9102": [-500, 9, 10.0]}, {"9102"}) == (1.0, -0.05))

        check("要補的舊日子：從上櫃行情看哪幾天有開盤，新到舊，不含全市場已經有的", b.todo_days(tmp, set(), DAYS[4]) == DAYS[3::-1], b.todo_days(tmp, set(), DAYS[4]))
        top = b.pick(quotes(TSE, "TSE"), 120)
        q = quotes(TSE, "TSE")
        by = sorted((c for i, c in enumerate(TSE) if i > 1), key=lambda c: (q[c]["vol"] * q[c]["close"], c), reverse=True)[:120]
        check("每天問成交值最大的那幾檔；存託憑證、沒有成交的不問", top == by and TSE[0] not in top and TSE[1] not in top)

        asked: list = []

        def ask(code: str, day: str) -> int:
            asked.append((day, code))
            return int(code) % 50 - 20

        def day_of(day: str, f=ask, have=None):
            return b.ask_day(tmp, day, have, ask=f, tse=lambda d: quotes(TSE, "TSE"), otc=lambda p, d: quotes(OTC, "OTC"), pause=0)

        got, left = day_of(DAYS[3])
        check("一個舊日子問 180 檔（上市 120、上櫃 60），存 [主力, 量, 收盤, 市場]", not left and len(got) == 180 and len(asked) == 180 and all(len(v) == 4 and v[0] == int(c) % 50 - 20 for c, v in got.items()) and sum(v[3] == "OTC" for v in got.values()) == 60)
        check("行情只有一個市場 → 這天先不算，一檔都不問", b.ask_day(tmp, DAYS[3], ask=lambda *a: 1 / 0, tse=lambda d: {}, otc=lambda p, d: quotes(OTC, "OTC"), pause=0) is None)
        worth = {c: r[1] * r[2] for c, r in got.items()}
        rank = sorted(worth, key=worth.get, reverse=True)

        def lack(codes, times: int = 9):   # 這幾檔前 times 次都問不到
            seen: dict = {}

            def f(code: str, day: str):
                seen[code] = seen.get(code, 0) + 1
                return None if code in codes and seen[code] <= times else 5
            return f, seen
        f, seen = lack({rank[0]})
        check("成交值最大的那一檔問不到（再問一次也沒有）→ 這天不算，下一班再問", day_of(DAYS[3], f) is None and seen[rank[0]] == 2 and seen[rank[1]] == 1, seen.get(rank[0]))
        f, seen = lack({rank[0]}, 1)
        check("第一次沒問到、再問一次就有 → 算數，一檔都沒少", [len(x) for x in day_of(DAYS[3], f) or ()] == [180, 0])
        f, seen = lack({rank[-1]})
        check("只少成交值最小的那一檔（不到 1%）→ 算數，記下少了哪一檔", (day_of(DAYS[3], f) or (0, 0))[1] == [rank[-1]])
        few = set(rank[20:26])
        f, seen = lack(few)
        check("少的加起來超過成交值 1% → 不算", sum(worth[c] for c in few) / sum(worth.values()) > 0.01 and day_of(DAYS[3], f) is None)
        f, seen = lack(set())
        half = {c: r for c, r in got.items() if c not in rank[:3]}
        check("以前存過一部分 → 只問少的那幾檔", len((day_of(DAYS[3], f, half) or ({}, 0))[0]) == 180 and set(seen) == set(rank[:3]), len(seen))
        n = [0]

        def dead(code: str, day: str):
            n[0] += 1
            raise OSError("410")
        try:
            day_of(DAYS[3], dead)
            gone = False
        except b.Gone:
            gone = True
        check("連續問不到就整個停，不會把 180 檔都敲一遍", gone and n[0] <= b.MAX_MISS + b.WORKERS, n[0])

        real, calls, wait = b.ask_day, [], b.time.sleep
        first_site = b.dm.BROKER_SITES[0]
        try:
            b.time.sleep = lambda s: None
            two = {"9101": [1000, 9, 100.0, "TSE"], "1001": [-300, 9, 50.0, "OTC"]}
            b.ask_day = lambda d, day, have=None: (calls.append(day), None if day == DAYS[2] else (two, ["9103"]))[1]
            b.fill_old(tmp, 3)
            old = load(os.path.join(folder, "market-old.json"))
            check("從最近的往前補、一班最多補幾天照參數；沒補成的那天不寫", calls == DAYS[3:0:-1] and old["days"] == [DAYS[1], DAYS[3]] and old["tse"] == [1.0, 1.0] and old["otc"] == [-0.15, -0.15], (calls, old))
            check("補舊日子問的第一家，不是每晚那一支平常用的那一家", b.dm.BROKER_SITES[0] != first_site and first_site in b.dm.BROKER_SITES)
            calls.clear()
            b.fill_old(tmp, 9)
            check("下一班只問還沒補的", calls == [DAYS[2], DAYS[0]], calls)
            b.ask_day = lambda d, day, have=None: ({"9101": [1000, 9, 100.0, "TSE"]}, ["1001"])
            b.fill_old(tmp, 9)
            calls.clear()
            b.ask_day = lambda d, day, have=None: calls.append(day)
            os.remove(os.path.join(folder, "market-old.json"))
            b.fill_old(tmp, 9)
            check("都補完了：一個請求都不送，合起來的那一份不見了也照存好的重算；每月檔分月存", not calls and sorted(os.listdir(os.path.join(folder, "old"))) == ["2026-09.json.gz", "2026-10.json.gz"] and load(os.path.join(folder, "market-old.json"))["days"] == DAYS[:4])
            path = b.old_path(tmp, "2026-10")
            raw = b.read_gz(path, {})
            b.write_gz(path, {"month": "2026-10", "days": raw["days"]})   # 以前存的格式：沒滿 180 檔、沒寫少了哪幾檔
            b.ask_day = lambda d, day, have=None: calls.append((day, have))
            b.fill_old(tmp, 9)
            check("沒滿 180 檔、又沒記少了哪幾檔的那天 → 下一班帶著存好的去補問", calls == [(DAYS[3], raw["days"][DAYS[3]]), (DAYS[2], raw["days"][DAYS[2]])], [c[0] for c in calls])
            b.write_gz(path, raw)
        finally:
            b.ask_day, b.time.sleep = real, wait
        check("舊日子放在自己的資料夾：每晚那一支讀每月檔時讀不到，不會混進去", set(m.load_months(tmp)[0]) == {"2026-10-14", *DAYS[4:]})
        argv, sys.argv = sys.argv, ["x", tmp]
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                b.main()
            now = load(os.path.join(folder, "market.json"))
            check("不加 --old：只重算全市場那一份，舊的那份不動", now["days"] == DAYS[4:] and now["tse"] == want["tse"] and load(os.path.join(folder, "market-old.json"))["days"] == DAYS[:4])
        finally:
            sys.argv = argv
    print("\n" + ("全部通過" if not bad else f"{bad} 項沒過"))
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
