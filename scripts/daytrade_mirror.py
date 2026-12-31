"""隔日沖券商籌碼鏡像（2026-10-17 使用者：機器人代碼 81／811／813、2359m 要隔日沖分點的買賣超）。

資料：富邦證券「主力進出」公開網頁（MoneyDJ，zco.djhtm，不用登入、沒有驗證碼），每檔一天的前 15 名買超、前 15 名賣超分點。
隔日沖分點組合是拿 10/01～10/16 對方的 811 名單（241 檔）反推的：下面 18 個分點「當天淨買超」加起來，
百分比、張數幾乎都對得上（一般 154 檔 153 檔誤差 10% 內；連兩日入榜 42 檔全對）。

811 算法（照對方名單反推）：
- 候選：當天漲 9% 以上的普通股（4 碼，不含 ETF），隔日沖分點有淨買超的。
  （原本只看我們族群＋處置前科名單，會少掉對方有的時碩工業、昇貿、鎂友益…；2026-10-17 使用者：範圍放寬，可能會多出對方沒列的）
- 隔日沖買超＝18 個分點裡「淨買超」的張數加總（淨賣超的不扣）。
- 一般：% ＝ 隔日沖買超 ÷ 當天成交量；(張數) ＝ 2 × 隔日沖買超。
- 前一個交易日也在榜（⁻連兩日入榜）：% ＝ (昨＋今隔日沖買超) ÷ (昨＋今成交量)；(張數) ＝ 昨＋今隔日沖買超。
  今天隔日沖分點沒買也照列（今天算 0）：對過 37 檔「昨天在榜、今天又漲 9% 以上」老師全部有列（3441、3597、2466 今天都沒買）。
- 證交所標 X（不比價：除權息、減資恢復交易…）的漲跌價差給 0：用前一個交易日收盤補算（6834 天二 10/02 其實鎖漲停）。
- 排序照「今天單日」的 %；% 不到 8 的不寫張數。

每天一份 data 分支 tpex/daytrade/YYYY-MM-DD.json，清單 tpex/daytrade-index.json。
2026-12-31 多一份 gap（選股頁「隔日沖」分頁，使用者給的參考版面）：跟 811 分開算，811 的 rows 一個字都沒動。
- 範圍：當天漲 7% 以上的普通股（漲停的、沒鎖住的都算），隔日沖沒買的也列（張數 0），網頁要挑「漲停但隔日沖很少」。
- 分點換成 GAP_BRANCHES：用實際進出找出來的（當天買超、隔天賣掉一半以上），跟 811 那 18 個不一樣。
- 隔佔比＝這些分點淨買超的張數合計 ÷ 當天成交量；lock＝1 收盤就是漲停價。連兩天、隔天有沒有倒貨由網頁拿前後兩天的檔案自己比。

用法：python3 daytrade_mirror.py MAIN_DIR DATA_DIR [YYYY-MM-DD[:YYYY-MM-DD]]（不給日期＝今天）
"""

from __future__ import annotations

import gzip
import json
import os
import re
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tpex_quotes_mirror import QUOTES_URL, get_json, parse_day  # noqa: E402

TW = timezone(timedelta(hours=8))
UA = {"User-Agent": "Mozilla/5.0 (compatible; HanStock-mirror/1.0)", "Accept-Language": "zh-TW,zh;q=0.9"}
# 「主力進出」這一套公開網頁很多家券商的網站都有，資料是同一份（2026-12-30 對過：日期、張數都一樣）。
# 2026-12-30 晚上富邦整個網站（連首頁）都回 410，那天的分點主力整批抓不到 → 每一班開始先挑一家讀得到的（照順序試），整班都問同一家，中途不換。
BROKER_SITES = ["fubon-ebrokerdj.fbs.com.tw", "just.honsec.com.tw", "newjust.masterlink.com.tw"]
BCD_URL = "https://{site}/Z/ZC/ZCO/CZCO.DJBCD?A={code}"
ZCO_URL = "https://{site}/z/zc/zco/zco.djhtm?a={code}&e={d}&f={d}"
SITE = {"now": ""}   # 這一班用哪一家
TWSE_URL = "https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?date={d}&type=ALLBUT0999&response=json"
# 分點代號（網址 b= 的值）→ 名稱
BRANCHES = {
    "9268": "凱基-台北", "5850": "統一", "1560": "港商野村", "9600": "富邦證券", "9100": "群益金鼎", "9227": "凱基-城中",
    "0037003700390063": "國票-敦北法人", "003700370039005a": "國票-安和", "9200": "凱基", "9300": "華南永昌", "5854": "統一-城中",
    "9666": "富邦-南屯", "9692": "富邦-嘉義", "0039003600310043": "富邦-南京", "9676": "富邦-仁愛", "9812": "元大-台中",
    "9672": "富邦-員林", "9658": "富邦-建國",
}
MIN_CHANGE = 9.0
GAP_MIN = 7.0
# 選股頁「隔日沖」分頁用的分點（2026-12-31）：看實際進出挑的，不是照名氣。
# 上櫃漲 7% 以上的股票 1,087 個「股票日」（32 個交易日），買超占當天量 2% 以上才算一次；出現 8 次以上、而且隔天把買的張數賣掉一半以上的才放進來。
# 前半段挑的拿後半段驗：這些分點隔天平均賣掉 73%，其他分點 43%（反過來 52% 比 31%）。之後要重挑就照同一個算法
GAP_BRANCHES = {
    "9898": "元大-新莊", "003900360033004c": "富邦-豐原", "9326": "華南永昌-南京", "003900380030004b": "元大-竹科",
    "9300": "華南永昌", "0039004100390052": "永豐金-信義", "0039004100380039": "永豐金-敦北", "0039004200310038": "台新-建北",
    "9867": "元大-內湖民權", "0039003600310043": "富邦-南京", "9692": "富邦-嘉義", "9339": "華南永昌-竹北",
    "9623": "富邦-台北", "6162": "中國信託-忠孝", "9852": "元大-永春", "0039003200300041": "凱基-板橋",
    "0039003800300068": "元大-台北", "9237": "凱基-敦北", "0039003100330059": "群益金鼎-館前", "5850": "統一",
    "9325": "華南永昌-忠孝", "9816": "元大-新竹", "0039004200320048": "台新-信義", "9801": "元大-松江",
    "9239": "凱基-市政", "9227": "凱基-城中", "003900410039004a": "永豐金-板新", "5854": "統一-城中",
    "9205": "凱基-三重", "9661": "富邦-新店", "8842": "玉山-新莊", "9667": "富邦-台南",
    "003700370039005a": "國票-安和", "0039004100390044": "永豐金-忠孝", "9859": "元大-新竹經國", "003800340035004a": "康和-高雄",
    "9202": "凱基-中港", "0039003100380064": "群益金鼎-內湖", "0039004200320061": "台新-松德", "0039004200320030": "台新-台北",
    "9600": "富邦證券", "0039003200300046": "凱基-站前",
}
GAP_FIELDS = ["code", "name", "mkt", "close", "chg", "vol", "net", "pct", "lock", "brokers"]
LOTS_FROM_PCT = 8
KEEP_DAYS = 60
ROW = re.compile(r'<a href="/z/zc/zco/zco0/zco0\.djhtm\?a=\w+&b=(\w+)&BHID=\w+">([^<]+)</a></TD>\s*<TD[^>]*>([\d,]+)</TD>\s*'
                 r'<TD[^>]*>([\d,]+)</TD>\s*<TD[^>]*>([\d,]+)</TD>\s*<TD[^>]*>([\d.]+)%</TD>', re.S)


def fetch_text(url: str, encoding: str = "utf-8", attempts: int = 4) -> str:
    last: Exception | None = None
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:  # noqa: S310
                return r.read().decode(encoding, "replace")
        except Exception as exc:  # noqa: BLE001
            last = exc
            time.sleep(4 * (attempt + 1))
    raise last if last else RuntimeError(url)


def broker_site(get=None) -> str:
    """這一班用哪一家：照順序各問一檔圖表（日期、收盤、主力三段都有才算），第一家讀得到的就用它；都讀不到就用第一家（後面自己會報錯）。"""
    if not SITE["now"]:
        for site in BROKER_SITES:
            url = BCD_URL.format(site=site, code="2330")
            try:
                text = get(url) if get else fetch_text(url, "big5", attempts=2)
                parts = text.split()
                if len(parts) == 3 and re.fullmatch(r"\d{4}(,\d{4})+", parts[0]):
                    SITE["now"] = site
                    break
                print("這一家的格式不對：", site, file=sys.stderr)
            except Exception as exc:  # noqa: BLE001
                print("這一家讀不到：", site, exc, file=sys.stderr)
        SITE["now"] = SITE["now"] or BROKER_SITES[0]
        print("分點資料這一班用", SITE["now"], flush=True)
    return SITE["now"]


def num(text) -> float | None:
    try:
        return float(str(text).replace(",", "").strip())
    except ValueError:
        return None


def twse_quotes(day: date) -> dict[str, dict]:
    """上市：{代號: {name, close, chg(%), vol(張)}}；休市回空。不比價（漲跌欄 X）的 chg＝None，build 再用前一天收盤補。"""
    payload = json.loads(fetch_text(TWSE_URL.format(d=day.strftime("%Y%m%d"))))
    out = {}
    for t in payload.get("tables") or []:
        if "每日收盤行情" not in str(t.get("title") or ""):
            continue
        f = t.get("fields") or []
        ic, iname, ivol, iclose, isign, idiff = (f.index(x) for x in ("證券代號", "證券名稱", "成交股數", "收盤價", "漲跌(+/-)", "漲跌價差"))
        for r in t.get("data") or []:
            close, diff, vol = num(r[iclose]), num(r[idiff]), num(r[ivol])
            if close is None or not vol:
                continue
            if "X" in str(r[isign]):
                out[str(r[ic]).strip()] = {"name": str(r[iname]).strip(), "close": close, "chg": None, "vol": round(vol / 1000), "mkt": "TSE"}
                continue
            if diff is None:
                continue
            sign = -1 if "-" in str(r[isign]) else 1
            prev = close - sign * diff
            if prev > 0:
                out[str(r[ic]).strip()] = {"name": str(r[iname]).strip(), "close": close, "chg": round(sign * diff / prev * 100, 2),
                                          "vol": round(vol / 1000), "mkt": "TSE", "prev": round(prev, 2)}
    return out


def tpex_quotes(data_dir: str, day: date) -> dict[str, dict]:
    """上櫃：先看 tpex-quotes 鏡像（每天 16:50 寫），沒有再直接抓櫃買。"""
    rows = None
    path = os.path.join(data_dir, "tpex", "quotes", f"{day:%Y-%m}.json.gz")
    if os.path.exists(path):
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            rows = (json.load(fh).get("days") or {}).get(day.isoformat())
    if not rows:
        rows = parse_day(get_json(QUOTES_URL.format(d=day.strftime("%Y/%m/%d"))), day)
    out = {}
    for code, name, _o, _h, _l, close, change, volume in rows or []:
        # 除權息那天櫃買的漲跌欄寫「除息」「除權」，解析成 None：不是 0%，交給 build 用前一天的收盤補（跟上市那邊一樣；2026-12-26）
        prev = close - (change or 0)
        if prev > 0 and volume:
            out[code] = {"name": name.rstrip("*"), "close": close, "chg": None if change is None else round(change / prev * 100, 2),
                         "vol": round(volume / 1000), "mkt": "OTC", **({} if change is None else {"prev": round(prev, 2)})}
    return out


def zco(code: str, day: date) -> list[dict]:
    """這檔這天的前 15 買超（side=1）、前 15 賣超（side=-1）分點。"""
    text = fetch_text(ZCO_URL.format(site=broker_site(), code=code, d=day.isoformat()), "big5")
    rows = []
    for i, (b, name, buy, sell, net, _ratio) in enumerate(ROW.findall(text)):
        rows.append({"b": b, "name": name.strip(), "buy": int(buy.replace(",", "")), "sell": int(sell.replace(",", "")),
                     "net": int(net.replace(",", "")) * (1 if i % 2 == 0 else -1)})
    return rows


def limit_up(prev: float) -> float:
    """漲停價：昨收 × 1.1，往下對到跳動點。昨收 9.1 以下要用 1 分、不是 5 分，所以跳動點看漲停價落在哪一段。"""
    top = prev * 1.1 + 1e-9
    tick = 0.01 if top < 10 else 0.05 if top < 50 else 0.1 if top < 100 else 0.5 if top < 500 else 1 if top < 1000 else 5
    return round(int(top / tick + 1e-6) * tick, 2)


def gap_row(code: str, q: dict, brokers: list[dict]) -> list:
    mine = sorted(((x["name"], x["net"]) for x in brokers if x["b"] in GAP_BRANCHES and x["net"] > 0), key=lambda x: -x[1])
    net = sum(n for _, n in mine)
    lock = int(bool(q.get("prev")) and q["close"] >= limit_up(q["prev"]) - 1e-6)
    return [code, q["name"], q["mkt"], q["close"], q["chg"], q["vol"], net, round(net / q["vol"] * 100, 1) if q["vol"] else 0, lock, [list(x) for x in mine]]


def load_day(data_dir: str, day: str) -> dict | None:
    path = os.path.join(data_dir, "tpex", "daytrade", f"{day}.json")
    return json.load(open(path, encoding="utf-8")) if os.path.exists(path) else None


def build(data_dir: str, day: date, prev_day: str | None) -> dict | None:
    tw = twse_quotes(day)
    if prev_day and any(q["chg"] is None for q in tw.values()):
        before = twse_quotes(date.fromisoformat(prev_day))
        for c, q in tw.items():
            if q["chg"] is None and (before.get(c) or {}).get("close"):
                q["chg"] = round((q["close"] / before[c]["close"] - 1) * 100, 2)
    otc = tpex_quotes(data_dir, day)
    if prev_day and any(q["chg"] is None for q in otc.values()):
        before = tpex_quotes(data_dir, date.fromisoformat(prev_day))
        for c, q in otc.items():
            if q["chg"] is None and (before.get(c) or {}).get("close"):
                q["chg"] = round((q["close"] / before[c]["close"] - 1) * 100, 2)
    quotes = {c: q for c, q in {**otc, **tw}.items() if q["chg"] is not None}
    if len(quotes) < 500:
        return None   # 休市
    prev = load_day(data_dir, prev_day) if prev_day else None
    prev_rows = {r["code"]: r for r in (prev or {}).get("rows") or []}
    # 存託憑證（美德醫療-DR 這種，代號也是 4 碼）不算：對方名單從來沒列過
    cands = sorted(c for c, q in quotes.items() if re.fullmatch(r"[1-9]\d{3}", c) and q["chg"] >= GAP_MIN and not q["name"].endswith("DR"))
    rows, gap, miss = [], [], 0
    for code in cands:
        q = quotes[code]
        try:
            brokers = zco(code, day)
        except Exception as exc:  # noqa: BLE001
            print("zco 失敗", code, exc, file=sys.stderr)
            miss += 1
            continue
        time.sleep(1.2)
        if brokers and q["vol"]:
            gap.append(gap_row(code, q, brokers))
        else:   # 還沒有那一天的分點＝不知道，不是 0
            miss += 1
        if q["chg"] < MIN_CHANGE:   # 811 只看漲 9% 以上的
            continue
        mine = [(x["name"], x["net"]) for x in brokers if x["b"] in BRANCHES and x["net"] > 0]
        net = sum(n for _, n in mine)
        p = prev_rows.get(code)
        if not q["vol"] or (net <= 0 and not p):   # 昨天在榜的今天沒買也照列（連兩日入榜）
            continue
        today_pct = net / q["vol"] * 100
        if p:
            pct, lots = (net + p["net"]) / (q["vol"] + p["vol"]) * 100, net + p["net"]
        else:
            pct, lots = today_pct, 2 * net
        # hold＝隔日沖手上的張數（連兩日入榜＝昨＋今），813 隔天開盤比例用
        rows.append({"code": code, "name": q["name"], "mkt": q["mkt"], "close": q["close"], "chg": q["chg"], "vol": q["vol"], "net": net,
                     "hold": net + (p["net"] if p else 0), "todayPct": round(today_pct, 1), "pct": round(pct),
                     "lots": lots if round(pct) >= LOTS_FROM_PCT else None, "two": bool(p), "brokers": sorted(mine, key=lambda x: -x[1])})
    rows.sort(key=lambda r: -r["todayPct"])
    gap.sort(key=lambda r: (-r[7], r[0]))
    return {"date": day.isoformat(), "prev": prev_day, "updated": datetime.now(TW).isoformat(timespec="seconds"),
            "branches": list(BRANCHES.values()), "candidates": sum(quotes[c]["chg"] >= MIN_CHANGE for c in cands), "rows": rows,
            "gap": {"v": 1, "min": GAP_MIN, "names": list(GAP_BRANCHES.values()), "fields": GAP_FIELDS, "rows": gap, "miss": miss}}


def main() -> None:
    _main_dir, data_dir = sys.argv[1], sys.argv[2]   # 第一個參數（main 分支目錄）放寬範圍後用不到，保留給排程的呼叫方式
    today = datetime.now(TW).date()
    catch_up = False
    if len(sys.argv) > 3:
        a, _, b = sys.argv[3].partition(":")
        start, end = date.fromisoformat(a), date.fromisoformat(b or a)
    else:
        # 2026-10-30：GitHub 排程常常晚好幾個小時（10/28、10/29 兩班都過了台北午夜才跑，「今天」已經是隔天、那天還沒有資料 → 算出「沒資料」，
        # 前一天的名單就永遠沒算，老師 10/30 的隔日沖黑龍(80) 拿 10/28、10/29 的名單，我們只有 10/27 以前）。
        # 沒指定範圍時往前看最近 3 天，沒有檔案的工作日補算（今天一定算）
        start, end = today - timedelta(days=3), today
        catch_up = True
    os.makedirs(os.path.join(data_dir, "tpex", "daytrade"), exist_ok=True)
    index_path = os.path.join(data_dir, "tpex", "daytrade-index.json")
    index = json.load(open(index_path, encoding="utf-8")) if os.path.exists(index_path) else {"dates": []}
    dates = set(index.get("dates") or [])
    day = start
    while day <= end:
        if catch_up and day != today and day.isoformat() in dates:
            day += timedelta(days=1)
            continue
        if day.weekday() < 5:
            prev_day = max((d for d in dates if d < day.isoformat()), default=None)
            try:
                out = build(data_dir, day, prev_day)
            except Exception as exc:  # noqa: BLE001
                print("失敗", day, exc, file=sys.stderr)
                out = None
            if out:
                json.dump(out, open(os.path.join(data_dir, "tpex", "daytrade", f"{day}.json"), "w", encoding="utf-8"),
                          ensure_ascii=False, separators=(",", ":"))
                dates.add(day.isoformat())
                print(day, "候選", out["candidates"], "入榜", len(out["rows"]))
            else:
                print(day, "休市或沒資料")
        day += timedelta(days=1)
    keep = sorted(dates, reverse=True)[:KEEP_DAYS]
    for old in dates - set(keep):
        try:
            os.remove(os.path.join(data_dir, "tpex", "daytrade", f"{old}.json"))
        except OSError:
            pass
    json.dump({"updated": datetime.now(TW).isoformat(timespec="seconds"), "dates": keep}, open(index_path, "w", encoding="utf-8"),
              ensure_ascii=False)


if __name__ == "__main__":
    main()
