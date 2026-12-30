"""分點主力鏡像（2026-12-22 使用者：盤後選股的「主力」改成跟老師的選股系統同一種算法）。

算法（跟老師那邊對過，張數、5 日、20 日、連買天數都一樣）：
- 當天分點主力＝當天買超最多的 15 個券商分點合計 － 賣超最多的 15 個分點合計（張）。
- 5／10／20 日＝每天的數字直接加總（不是整段區間重新排前 15 名）；連買天數＝連續幾天是正的，當天沒有成交算 0、會中斷。
資料：券商網站「主力進出」公開網頁的圖表資料（平常用富邦證券；富邦整個讀不到就換另一家有同一套網頁的，見 daytrade_mirror.BROKER_SITES。CZCO.DJBCD，不用登入、沒有驗證碼），一檔一次請求就有最近 45 個交易日的
日期、收盤價、分點主力。這是券商的網頁、不是正式的資料服務：慢慢抓（4 條同時、每條之間停一下），版面改了就會抓不到。

跟我們自己的「主力大單」（永豐逐筆，盤中就有、只有約 680 檔）是兩種不同的東西，不要混在一起。

每天寫兩種檔（data 分支）：
- tpex/broker-main.json：最新一天整理好的一份，Worker /api/broker-main 直接轉給網頁。
    {status, date, updated, days, minAvgVol, pagesLeft, pagesTry, cols, rows: {代號: [照 cols 的順序]}}
    pagesLeft＝單日頁這一班還有幾檔要再問（時間用完、連不上而沒問完的，加上最近兩天重問沒問成、先用存的那幾檔）；不是 0 的話，同一晚下一班會接著問，不會因為「已經有今天的」就結束。
    pagesTry＝同一天已經接著問了幾班：到 PAGE_TRIES 班就不再接；接著問的那一班沒有比上一班少（那幾頁多半是壞的）也直接記滿，後面幾班只試問 12 檔就結束。
- tpex/broker-main/prev.json：同樣格式、算到前一個交易日的那一份（2026-12-23 使用者：選股頁切「前一天」主力也要跟著變），Worker /api/broker-main?day=prev。
- tpex/broker-main/hist.json：每檔每天的分點主力（張），最近 HIST_DAYS 個交易日（2026-12-24 使用者：K 線圖副圖要有「連買天數（主力）」）。
    {status, date, days: [日期…], rows: {代號: [跟 days 對齊的張數；那天沒有＝null]}}。Worker /api/broker-main?code=2330 直接從字串裡切那一檔出來，所以一定要是沒有空白的 JSON。
- tpex/broker-main/YYYY-MM.json.gz：每天每檔的 [分點主力, 成交量(張), 收盤]，留著以後算更長的天數。
    分點主力是 null＝那天只存了量和收盤（還沒有那檔的主力）；volAll＝哪幾天已經把全市場每一檔的量都存過了。

圖表的主力那一段偶爾會比日期少一兩個數字（全市場約 90 檔，多半是冷門股；富邦漏的是哪一天沒有規則、也沒有記號，
0 有時寫 0、有時寫 -、有時空白、有時整格不見）。這種股票不去猜缺哪天，整檔改用同一個網頁的「單日」版，每天最下面的
「合計買超張數 − 合計賣超張數」；問過的存進每月檔，之後每班只再問最近兩天（富邦晚一點補資料時跟得上）。

大部分股票還停在前一天（富邦還沒更新）就不寫，等下一班——這時也不去問單日頁、不補舊日子的行情（問了存不下來）。
圖表夠齊以後每月檔一律先存；最後齊的檔數還是不到九成就先不發表 broker-main.json，不會拿殘缺的蓋掉好的。
少數幾檔已經跳到下一天、多數還沒有的時候，整份只算到多數那一天（cap），不把兩天混在一起。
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
from daytrade_mirror import BCD_URL, UA, broker_site, tpex_quotes, twse_quotes  # noqa: E402

TW = timezone(timedelta(hours=8))
DAY_URL = "https://{site}/z/zc/zco/zco.djhtm?a={code}&e={day}&f={day}"   # 同一個網頁的「單日」版，下面有合計買超、合計賣超
SHARES_URL = "https://tw-groups.judystock.workers.dev/api/turnover-watch?codes={codes}"
WORKERS = 4
PAUSE = 0.25
PROBE = ["2330", "2317", "2454", "2303", "2603", "3231", "2382", "3481", "2409", "5347", "6488", "8069"]   # 先問這幾檔有沒有新的一天
MIN_COVER = 0.9          # 抓到、而且已經更新到最新一天的檔數要有這個比例才寫
MIN_AVG_VOL = 500        # 老師名單的內定量門檻：20 日均量 500 張（網頁端用）
MIN_DAY_ROWS = 1000      # 一天至少要有這麼多檔才存進每月檔
MIN_VOL_ROWS = 1500      # 每月檔裡那天有這麼多檔的成交量＝兩個市場都存過了，不用再問
KEEP_MONTHS = 14
HIST_DAYS = 120          # K 線圖副圖用的每檔每天分點主力留幾個交易日
PAGE_BUDGET = 20 * 60    # 問單日頁最多花這麼多秒（第一次約四千次請求、十分鐘出頭）；超過的那幾檔這班先不列，問到的先存，同一晚下一班接著問（pagesLeft），問到的存著，下一班接著問
PAGE_ERRORS = 6          # 單日頁「連續」連不上這麼多次就整段停掉，不要一直等到整班逾時（中間有一次問到就重算）
PAGE_TRIES = 3           # 同一天「接著問」最多再跑這麼多班；而且接著問的那一班沒有比上一班少，後面幾班就不再跑（那幾頁多半是壞的，不要每班整份重抓）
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


def site_now() -> str:
    """這一班用哪一家券商的網頁（daytrade_mirror.BROKER_SITES）：第一次問到的時候挑，之後整班同一家。"""
    return broker_site(lambda url: fetch(url, attempts=2).decode("big5", "replace"))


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


def split_bcd(text: str, today: date) -> tuple[list[str], list[float | None], list[int]] | None:
    """三段用空白隔開：日期 MMDD、收盤價、分點主力（張）。「-」或空的＝當天沒有成交或剛好 0。格式不對回 None；主力那段可能比日期短（見 align）。"""
    parts = text.strip().split()
    if len(parts) != 3:
        return None
    marks, closes, mains = (p.split(",") for p in parts)
    if not marks or len(marks) != len(closes) or not all(re.fullmatch(r"\d{4}", m) for m in marks):
        return None
    try:
        return (full_dates(marks, today), [None if c in ("-", "") else float(c) for c in closes], [0 if m in ("-", "") else int(round(float(m))) for m in mains])
    except ValueError:
        return None


def parse_bcd(text: str, today: date) -> dict[str, tuple[int, float | None]] | None:
    """三段一樣長才收：{日期: (分點主力, 收盤)}。"""
    got = split_bcd(text, today)
    if not got or len(got[0]) != len(got[2]):
        return None
    return {d: (m, c) for d, c, m in zip(*got)}


TOTALS = re.compile(r"合計買超張數</td>\s*<td[^>]*>\s*([\d,]*)\s*</td>.*?合計賣超張數</td>\s*<td[^>]*>\s*([\d,]*)\s*</td>", re.S | re.I)


def day_main(code: str, day: str) -> int | None:
    """單日頁最下面的「合計買超張數 − 合計賣超張數」＝那天的分點主力（買賣家數不到 15 家也對）。版面不對回 None。"""
    got = TOTALS.search(fetch(DAY_URL.format(site=site_now(), code=code, day=day), attempts=2, timeout=20.0).decode("big5", "replace"))
    if not got:
        return None
    buy, sell = (int(x.replace(",", "") or 0) for x in got.groups())
    return buy - sell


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


def load_months(data_dir: str) -> tuple[dict[str, dict[str, list]], set[str]]:
    """回（每天每檔的 [分點主力, 成交量, 收盤]，已經存過全市場每一檔成交量的那幾天）。"""
    folder = os.path.join(data_dir, "tpex", "broker-main")
    days: dict[str, dict[str, list]] = {}
    vol_all: set[str] = set()
    for name in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        if name.endswith(".json.gz"):
            with gzip.open(os.path.join(folder, name), "rt", encoding="utf-8") as fh:
                payload = json.load(fh)
            days.update(payload.get("days") or {})
            vol_all.update(payload.get("volAll") or [])
    return days, vol_all


def hist_of(months: dict[str, dict[str, list]], newest: str) -> dict:
    """每月檔 → K 線圖副圖要的「每檔每天的分點主力」。只有量、沒有主力的日子不算一天；整段都沒有主力的股票不列。"""
    days = [d for d in sorted(months) if d <= newest and any(row[0] is not None for row in months[d].values())][-HIST_DAYS:]
    codes = sorted({c for d in days for c, row in months[d].items() if row[0] is not None})
    return {"status": "ok", "date": newest, "days": days, "rows": {c: [(months[d].get(c) or [None])[0] for d in days] for c in codes}}


def write_gz(path: str, payload) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
    tmp = path + ".tmp"
    with open(tmp, "wb") as raw, gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as fh:   # 內容一樣就一個位元都不變，git 才不會每次都算有改
        fh.write(body)
    os.replace(tmp, path)


def write_json(path: str, payload) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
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
              name: str, shares: int | None, quote: dict | None, whole: set | None = None) -> list | None:
    """一檔最新一天的整理。dates＝全市場的交易日（舊到新）；這檔最新一天沒資料回 None。
    whole＝成交量是「全市場行情」存的那幾天（那天沒有這檔＝沒成交＝0）；不在裡面的日子只存了當時有圖表的股票，沒有這檔＝不知道，量就不給。"""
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
        if len(dates) < n or any(not volumes.get(d) or (v is None and whole is not None and d not in whole) for d, v in zip(dates[-n:], vols[-n:])):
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
            text = fetch(BCD_URL.format(site=site_now(), code=code)).decode("big5", "replace")
            series = parse_bcd(text, today) or {}
            if not series and (cut := split_bcd(text, today)):
                print(code, "圖表的主力比日期少", len(cut[0]) - len(cut[2]), "個數字：整檔改用單日頁。最新一天", cut[0][-1], "單日頁", day_main(code, cut[0][-1]))
                continue
            days = sorted(series)
            values = [series[d][0] for d in days]
            print(code, days[-1] if days else "沒資料", "當天", values[-1:], "5日", sum(values[-5:]), "20日", sum(values[-20:]), "連", streak_of(values))
        return 0

    out_path = os.path.join(args.data_dir, "tpex", "broker-main.json")
    old = json.load(open(out_path, encoding="utf-8")) if os.path.exists(out_path) else {}

    short: dict[str, tuple[list[str], list[float | None], list[int]]] = {}

    def one(code: str):
        series = None
        try:
            text = fetch(BCD_URL.format(site=site_now(), code=code)).decode("big5", "replace")
            series = parse_bcd(text, today)
            if series is None and (got := split_bcd(text, today)):
                short[code] = got   # 主力那段少一兩個數字，等一下再對
        except Exception as exc:  # noqa: BLE001
            print("沒抓到", code, exc, file=sys.stderr)
        time.sleep(PAUSE)
        return code, series

    probe = {c: s for c, s in map(one, PROBE) if s}
    if len(probe) < len(PROBE) // 2:
        print("試抓的幾檔大半沒有資料：網頁可能改版或擋掉了", file=sys.stderr)
        return 1
    newest = Counter(max(s) for s in probe.values()).most_common(1)[0][0]
    old_date, old_left, tries = str(old.get("date") or ""), int(old.get("pagesLeft") or 0), int(old.get("pagesTry") or 0)
    left_over = old_left if tries < PAGE_TRIES else 0
    if newest < old_date or (not args.force and newest == old_date and not left_over):   # 倒退回前一天：加了 --force 也不拿舊的蓋掉新的
        print("富邦最新還是", newest, "，已經有了，這班不用抓")
        return 0
    if newest == old_date and left_over:
        print("同一天，上一班還有", left_over, "檔的單日頁沒問完，這班接著問")

    def cap(series: dict) -> dict:   # 少數幾檔已經跳到下一天、多數還沒有的時候：一律只算到 newest，不把兩天混在一起
        return {d: v for d, v in series.items() if d <= newest}

    # 全市場交易日＝試抓那幾檔的日期聯集；成交量一天一份，存過全市場每一檔的那幾天不再問
    probe = {c: cap(s) for c, s in probe.items()}
    dates = sorted(set().union(*(set(s) for s in probe.values())))
    months, vol_all = load_months(args.data_dir)
    volumes: dict[str, dict[str, int]] = {d: {c: r[1] for c, r in rows.items() if r[1] is not None} for d, rows in months.items()}
    day_quotes: dict[str, dict] = {}   # 這一班問到全市場行情的那幾天

    def ask_quotes(day: str) -> dict:
        got: dict[str, dict] = {}
        try:
            tse, otc = twse_quotes(date.fromisoformat(day)), tpex_quotes(args.data_dir, date.fromisoformat(day))
            if len(tse) > 800 and len(otc) > 600:   # 少一個市場就當沒有，不能只存一半
                got = {**otc, **tse}
        except Exception as exc:  # noqa: BLE001
            print("成交量沒抓到", day, exc, file=sys.stderr)
        if got:
            volumes[day] = {c: q["vol"] for c, q in got.items()}
            day_quotes[day] = got
        elif len(volumes.get(day) or {}) < MIN_VOL_ROWS:
            volumes.pop(day, None)
        time.sleep(3)
        return got

    quotes = ask_quotes(dates[-1])
    if not quotes:
        print("最新一天的全市場行情沒抓到，等下一班", file=sys.stderr)
        return 1

    codes = sorted(c for c, q in quotes.items() if re.fullmatch(r"[1-9]\d{3}", c) and not q["name"].endswith("DR"))
    started = time.time()
    series_of = dict(probe)
    with cf.ThreadPoolExecutor(WORKERS) as pool:
        for i, (code, series) in enumerate(pool.map(one, [c for c in codes if c not in probe]), 1):
            if series:
                series_of[code] = cap(series)
            if i % 300 == 0:
                print(i, "檔", round(time.time() - started), "秒", flush=True)
    # 富邦還在更新（圖表到最新一天的還不到九成）：這班到這裡就停，不去問單日頁、也不補舊日子的行情（問了也存不下來，下一班又要重問）
    traded = [c for c in codes if quotes[c]["vol"] > 0]
    on_chart = sum(1 for c in traded if newest in (series_of.get(c) or {}) or (c in short and newest in short[c][0]))
    print("有成交", len(traded), "檔，圖表更新到", newest, "的", on_chart, "檔，", round(time.time() - started), "秒", flush=True)
    if on_chart < len(traded) * MIN_COVER:
        print("更新到", newest, "的還不到", f"{MIN_COVER:.0%}", "，這班不寫，等下一班")   # 富邦還在更新是正常的，不算失敗（不然 GitHub 會寄失敗信）
        return 0
    for day in dates[:-1]:
        if day not in vol_all or len(volumes.get(day) or {}) < MIN_VOL_ROWS:
            ask_quotes(day)
    print("成交量有", sum(1 for d in dates if volumes.get(d)), "／", len(dates), "天，這班問了", len(day_quotes), "天", flush=True)

    # 圖表的主力少數字的：整檔改用單日頁（說明在檔頭）。存過的日子不再問（最近兩天每班重問一次）；成交量大的先問
    deadline = [time.time() + PAGE_BUDGET]
    asked, errors, stale = Counter(), Counter(), set()

    def from_pages(code: str):
        """回 (代號, {日期: (主力, 收盤)}, 結果)。結果：done＝每天都有；cut＝時間用完或連不上（同一晚下一班接著問）；
        bad＝有成交卻沒有合計（不猜，先不列；這一晚不再問，隔天那一班照例重問最近兩天）。
        最近兩天要重問卻沒問成（連不上、時間用完）而用存的：照樣算 done，另外記進 stale，下一班再問一次。"""
        days, closes, _ = short[code]
        pairs = [(d, c) for d, c in zip(days, closes) if d <= newest]
        recheck = {d for d, _ in pairs[-2:]}   # 最近兩天不沿用存的：富邦晚一點補資料時跟得上（圖表完整的股票本來就每班整份重算）
        got: dict[str, tuple[int, float | None]] = {}
        for day, close in pairs:
            row = (months.get(day) or {}).get(code)
            stored = row[0] if row else None
            value = None if day in recheck else stored
            if value is None:
                if time.time() > deadline[0]:
                    if stored is None:
                        return code, got, "cut"
                    stale.add(code)   # 時間用完或整段停掉：重問不了，用存的（不能因為重問不了就把已經有的股票拿掉）
                    got[day] = (stored, close)
                    continue
                asked[code] += 1
                try:
                    value = day_main(code, day)
                    errors["n"] = 0
                except Exception as exc:  # noqa: BLE001
                    print("單日頁沒問到", code, day, exc, file=sys.stderr)
                    errors["n"] += 1
                    if errors["n"] >= PAGE_ERRORS:
                        deadline[0] = 0
                    if stored is None:
                        return code, got, "cut"
                    stale.add(code)
                time.sleep(PAUSE)
                if value is None and stored is not None:
                    value = stored   # 重問沒問到：用存的
                if value is None and day in volumes and not volumes[day].get(code) and (day in vol_all or day in day_quotes):
                    value = 0   # 單日頁沒有合計、那天全市場行情裡這檔也沒有成交量：沒有分點進出
                if value is None:
                    return code, got, "bad"   # 版面不對又有成交：不猜，這檔先不列（最近兩天的隔天那班會重問；更早的要等那一天滾出 45 天）
            got[day] = (value, close)
        return code, got, "done"

    todo = sorted((c for c in short if quotes.get(c, {}).get("vol")), key=lambda c: (-quotes[c]["vol"], c))
    partial: dict[str, dict[str, tuple[int, float | None]]] = {}
    cut: list[str] = []
    with cf.ThreadPoolExecutor(WORKERS) as pool:
        for code, got, result in pool.map(from_pages, todo):
            if result == "done":
                series_of[code] = got
            else:
                if got:
                    partial[code] = got
                if result == "cut":
                    cut.append(code)
    if todo:
        left = sorted(set(todo) - set(series_of))
        print("圖表的主力少數字的", len(todo), "檔，改用單日頁補齊", len(todo) - len(left), "檔（問了", sum(asked.values()), "次）",
              ("還沒齊的：" + " ".join(left)) if left else "", flush=True)
    # 每月檔先存（不管這班發不發表）：問到的單日頁、全市場的量都留著，下一班才接得下去
    for day in dates:
        rows_of = {c: [series_of[c][day][0], (volumes.get(day) or {}).get(c), series_of[c][day][1]] for c in series_of if day in series_of[c]}
        merged = {**(months.get(day) or {}), **rows_of}
        for code, got in partial.items():   # 單日頁問到一半的：問到的先存，下一班接著問剩下的
            if day in got:
                merged[code] = [got[day][0], (volumes.get(day) or {}).get(code), got[day][1]]
        asked_day = day_quotes.get(day)
        if asked_day:   # 這一班問到那天的全市場行情：還沒有分點主力的股票也把量、收盤存起來（補回來時才算得出均量）
            for code, q in asked_day.items():   # 那一天有成交的每一檔（不是只看今天有成交的：今天沒成交的股票，前幾天的量一樣要存）
                if not re.fullmatch(r"[1-9]\d{3}", code) or q["name"].endswith("DR"):
                    continue
                row = merged.get(code)
                if row is None:
                    merged[code] = [None, q["vol"], q.get("close")]
                elif row[1] is None:
                    merged[code] = [row[0], q["vol"], row[2] if row[2] is not None else q.get("close")]
        if len(merged) < MIN_DAY_ROWS:   # 合起來（存過的＋這班的圖表、單日頁、全市場的量）還是太少：這一天先不存
            continue
        if asked_day:
            vol_all.add(day)
        months[day] = merged
    for month in sorted({d[:7] for d in months}):
        write_gz(month_path(args.data_dir, month), {"month": month, "fields": ["分點主力", "成交量", "收盤"],
                                                    "volAll": sorted(d for d in vol_all if d[:7] == month and d in months),
                                                    "days": {d: dict(sorted(months[d].items())) for d in sorted(months) if d[:7] == month}})
    keep = sorted({d[:7] for d in months})[-KEEP_MONTHS:]
    for month in {d[:7] for d in months} - set(keep):
        os.remove(month_path(args.data_dir, month))
    fresh = [c for c in traded if newest in (series_of.get(c) or {})]
    print("有成交", len(traded), "檔，抓到最新一天", len(fresh), "檔，", round(time.time() - started), "秒")
    if len(fresh) < len(traded) * MIN_COVER:
        print("更新到", newest, "的還不到", f"{MIN_COVER:.0%}", "，這班先不發表（問到的已經存進每月檔），等下一班")
        return 0

    old_cols = old.get("cols") or []
    old_shares = {c: r[old_cols.index("shares")] for c, r in (old.get("rows") or {}).items() if "shares" in old_cols and r[old_cols.index("shares")]}
    shares = shares_of(fresh, old_shares)
    rows = {}
    for code in fresh:
        row = summarize(code, dates, series_of[code], volumes, quotes[code]["name"], shares.get(code), quotes[code], vol_all | set(day_quotes))
        if row:
            rows[code] = row
    left_now = len(set(cut) | (stale & set(series_of)))   # 還要再問的：沒問完的＋最近兩天重問沒問成的
    payload = {"status": "ok", "date": newest, "updated": datetime.now(TW).isoformat(timespec="seconds"), "days": len(dates), "minAvgVol": MIN_AVG_VOL,
               "pagesLeft": left_now, "pagesTry": 0 if newest != old_date else PAGE_TRIES if old_left and left_now >= old_left else tries + 1,
               "source": "富邦證券主力進出（買超前 15 大分點合計 − 賣超前 15 大分點合計）", "cols": COLS, "rows": rows}

    # 前一個交易日的那一份：同一批資料少算最後一天。今天沒成交、昨天有的也算進來；漲跌％只有上一份剛好是那一天時才有（網頁先用法人那份的）
    if len(dates) > 1:
        prev = dates[-2]
        old_rows = old.get("rows") or {}
        old_pct = {c: r[old_cols.index("pct")] for c, r in old_rows.items()} if old_date == prev and "pct" in old_cols else {}
        if not old_pct:   # 同一天晚上又跑一班：上一份已經是今天的了，漲跌％沿用前一份 prev.json 裡同一天的（2026-12-26 例行檢查：原本整欄變空的）
            prev_path = os.path.join(args.data_dir, "tpex", "broker-main", "prev.json")
            kept = json.load(open(prev_path, encoding="utf-8")) if os.path.exists(prev_path) else {}
            kept_cols = kept.get("cols") or []
            if kept.get("date") == prev and "pct" in kept_cols:
                old_pct = {c: r[kept_cols.index("pct")] for c, r in (kept.get("rows") or {}).items()}
        prev_rows = {}
        for code in sorted(set(codes) & set(series_of)):
            row = summarize(code, dates[:-1], series_of[code], volumes, quotes[code]["name"], shares.get(code), {"chg": old_pct.get(code)}, vol_all | set(day_quotes))
            if row:
                prev_rows[code] = row
        write_json(os.path.join(args.data_dir, "tpex", "broker-main", "prev.json"), {**payload, "date": prev, "days": len(dates) - 1, "rows": prev_rows})
    write_json(os.path.join(args.data_dir, "tpex", "broker-main", "hist.json"), hist_of(months, newest))
    write_json(out_path, payload)
    print(newest, "寫好", len(rows), "檔，連買 3 天以上", sum(1 for r in rows.values() if r[1] >= 3), "檔")
    return 0


if __name__ == "__main__":
    sys.exit(main())
