"""細產業分類（2026-12-03 使用者：細產業指標跟我們的族群分開，像 XQ 的 IC 設計、晶圓代工、IC 基板…，點進去看成分股）。

來源：櫃買中心「產業價值鏈資訊平台」ic.tpex.org.tw（公開），47 個產業，每個產業分上中下游好幾個「細產業」，
有的細產業再分子分類（例：IC 設計 → LED 驅動 IC、電源管理 IC…）。只留上市、上櫃（本國＋外國）公司，興櫃、創櫃不收。

輸出 public/ic-chain.json：
  {"source": ..., "updated": "YYYY-MM-DD",
   "industries": [{"id": "D000", "name": "半導體", "nodes": [
       {"id": "D100", "name": "IC設計", "pos": "上游", "codes": ["2454", ...],
        "subs": [{"id": "D110", "name": "LED驅動IC", "codes": [...]}, ...]}]}],
   "names": {"2454": "聯發科", ...}}

用法：python3 scripts/ic_chain_build.py [--out public/ic-chain.json] [--cache 目錄（抓過的頁面存這裡，重跑不再抓）]
分類很少變，一個月跑一次就好（.github/workflows/ic-chain.yml）。
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

TW = timezone(timedelta(hours=8))
BASE = "https://ic.tpex.org.tw/"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; tw-groups-ic-chain/1.0)", "Accept-Language": "zh-TW,zh;q=0.9"}
KEEP = ("本國上市公司", "外國上市公司", "本國上櫃公司", "外國上櫃公司")
CODE_RE = re.compile(r"^[0-9]{4}[0-9A-Z]?$")


def fetch(url: str, cache: str | None, name: str) -> str:
    path = os.path.join(cache, name) if cache else None
    if path and os.path.exists(path) and os.path.getsize(path) > 1000:
        with open(path, encoding="utf-8", errors="ignore") as fh:
            return fh.read()
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=40) as resp:
                text = resp.read().decode("utf-8", errors="ignore")
            break
        except Exception as exc:  # noqa: BLE001
            if attempt == 3:
                raise RuntimeError(f"{url} 抓不到：{exc}") from exc
            time.sleep(3 * (attempt + 1))
    if path:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text)
    return text


def industry_ids(index_html: str) -> list[tuple[str, str]]:
    """產業下拉選單：[(代號, 名稱)]。"""
    sel = re.search(r'<select id="ic_option".*?</select>', index_html, re.S)
    if not sel:
        raise RuntimeError("找不到產業清單（網頁改版？）")
    return [(i, html.unescape(n).strip()) for i, n in re.findall(r"<option value='([0-9A-Z]+)'[^>]*>([^<]+)<", sel.group(0))]


def parse_companies(table_html: str) -> list[tuple[str, str]]:
    """一個公司表格：只留上市、上櫃（本國＋外國），回 [(代號, 名稱)]。"""
    out, cat = [], None
    for m in re.finditer(r"<b>([^<]+)</b>|stk_code=([0-9A-Za-z]+)\"[^>]*title=\"([^\"]*)\"", table_html):
        if m.group(1):
            cat = re.sub(r"\(\d+家\)", "", m.group(1)).strip()
        elif cat in KEEP and CODE_RE.match(m.group(2).upper()):
            out.append((m.group(2).upper(), html.unescape(m.group(3)).strip()))
    return out


def positions(page: str) -> dict[str, str]:
    """主圖上每個細產業在上游／中游／下游哪一段（照網頁由上到下的順序）。"""
    panel = page.split('id="main_ic_panel"', 1)[-1].split('id="companyList_', 1)[0]
    pos, out = "", {}
    for m in re.finditer(r'chain-title-panel"[^>]*>\s*([^<]+?)\s*<|id="ic_link_([0-9A-Z]+)"', panel):
        if m.group(1):
            pos = m.group(1).strip()
        elif m.group(2) not in out:
            out[m.group(2)] = pos
    return out


def parse_industry(page: str) -> list[dict]:
    pos = positions(page)
    nodes, seen = [], set()
    for m in re.finditer(r'<div id="companyList_([0-9A-Z]+)" title="([^"]*)"', page):
        nid, title = m.group(1), html.unescape(m.group(2)).strip()
        if nid in seen:
            continue
        seen.add(nid)
        start = m.end()
        nxt = page.find('<div id="companyList_', start)
        body = page[start: nxt if nxt > 0 else len(page)]
        subs = []
        if "subchain-company-list" in body:
            names = {sid: re.sub(r"\s*\(\d+家\)\s*$", "", html.unescape(re.sub(r"<[^>]+>", "", nm)).replace("►", "").replace("\xa0", " ")).strip()
                     for sid, nm in re.findall(r'id="sc_link_([0-9A-Z]+)"[^>]*>(.*?)</div>', body, re.S)}
            for t in re.finditer(r'<table id="sc_company_([0-9A-Z]+)"(.*?)</table>', body, re.S):
                comps = parse_companies(t.group(2))
                if comps:
                    subs.append({"id": t.group(1), "name": names.get(t.group(1), t.group(1)), "companies": comps})
            comps = []
            for s in subs:
                comps.extend(s["companies"])
        else:
            comps = parse_companies(body.split("</table>", 1)[0])
        uniq = list(dict.fromkeys(comps))
        if not uniq:
            continue
        nodes.append({"id": nid, "name": title, "pos": pos.get(nid, ""), "companies": uniq,
                      "subs": [{"id": s["id"], "name": s["name"], "companies": list(dict.fromkeys(s["companies"]))} for s in subs]})
    return nodes


def build(cache: str | None, sleep: float) -> dict:
    ids = industry_ids(fetch(BASE + "introduce.php?ic=D000", cache, "D000.html"))
    names: dict[str, str] = {}
    industries = []
    for iid, iname in ids:
        page = fetch(BASE + f"introduce.php?ic={iid}", cache, f"{iid}.html")
        nodes = parse_industry(page)
        for n in nodes:
            for c, nm in n["companies"]:
                names.setdefault(c, nm)
            n["codes"] = [c for c, _ in n.pop("companies")]
            for s in n["subs"]:
                s["codes"] = [c for c, _ in s.pop("companies")]
            if len(n["subs"]) < 2:
                n.pop("subs")
        if nodes:
            industries.append({"id": iid, "name": iname, "nodes": nodes})
        if not cache:
            time.sleep(sleep)
    if len(industries) < 30 or len(names) < 1000:
        raise RuntimeError(f"抓到的太少（{len(industries)} 個產業、{len(names)} 檔），不覆蓋")
    return {"source": "櫃買中心 產業價值鏈資訊平台（ic.tpex.org.tw）", "updated": datetime.now(TW).date().isoformat(),
            "industries": industries, "names": dict(sorted(names.items()))}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "public", "ic-chain.json"))
    ap.add_argument("--cache")
    ap.add_argument("--sleep", type=float, default=1.0)
    a = ap.parse_args()
    data = build(a.cache, a.sleep)
    try:
        with open(a.out, encoding="utf-8") as fh:
            old = json.load(fh)
        if old.get("industries") == data["industries"] and old.get("names") == data["names"]:
            print("分類沒變，不改檔")
            return 0
    except (OSError, ValueError):
        pass
    with open(a.out, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    nodes = sum(len(i["nodes"]) for i in data["industries"])
    print(f"{len(data['industries'])} 個產業、{nodes} 個細產業、{len(data['names'])} 檔 → {a.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
