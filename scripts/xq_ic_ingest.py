#!/usr/bin/env python3
"""XQ 細產業指標成分股收錄工具（2026-12-05 使用者：我們的細產業要跟 XQ 的細產業指標一樣）

用法：把 XQ「族群排行 → 細產業指標」頁面按 Ctrl+A、Ctrl+C 複製下來的文字存成檔案（或從 stdin 餵進來）：
    python3 scripts/xq_ic_ingest.py paste.txt [--name 資安指標] [--code I023242]
- 從「成分股表現」那段讀出 股票名稱(代號)、收盤、漲跌、漲跌幅；
- 指標名稱沒給就用「成分股漲跌幅平均」去對照同一份貼文裡左邊排行表（族群、收盤價、漲跌幅）；
  XQ 細產業指標的漲跌幅＝成分股漲跌幅的算術平均（官方論壇說明，資安指標 12/04 實測：15 檔平均 7.04 ＝ XQ 7.04）。
- 合併進 public/xq-ic.json（同名指標覆蓋成分股）。
"""
import argparse, json, os, re, sys
from datetime import datetime, timedelta, timezone

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "xq-ic.json")
NUM = r"[-+]?[\d,]+(?:\.\d+)?"
ROW = re.compile(r"(?m)^\s*(\d+)\s*\n\s*([^\n(]+?)\s*\((\w{4,6})\)\s*\n\s*(\d{4}/\d{2}/\d{2})\s*\n\s*(%s)\s*\n\s*(%s)\s*\n\s*(%s)\s*\n\s*(%s)" % (NUM, NUM, NUM, NUM))
RANK = re.compile(r"(?m)^\s*(\d+)\s*\n\s*([^\n]+?)\s*\n\s*(%s)\s*\n\s*(%s)\s*\n\s*(\d{4}/\d{2}/\d{2})" % (NUM, NUM))


def f(s):
    return float(s.replace(",", ""))


def parse(text):
    i = text.find("成分股表現")
    body = text[i:] if i >= 0 else text
    members = [{"code": m.group(3), "name": m.group(2).strip(), "pct": f(m.group(7))} for m in ROW.finditer(body)]
    ranks = [{"name": m.group(2).strip(), "close": f(m.group(3)), "pct": f(m.group(4))} for m in RANK.finditer(text[: i if i >= 0 else len(text)])]
    return members, ranks


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("file", nargs="?")
    ap.add_argument("--name")
    ap.add_argument("--code")
    a = ap.parse_args()
    text = open(a.file, encoding="utf-8").read() if a.file else sys.stdin.read()
    members, ranks = parse(text)
    if not members:
        sys.exit("沒找到成分股表現那段")
    avg = round(sum(m["pct"] for m in members) / len(members), 2)
    name = a.name
    guess = [r["name"] for r in ranks if abs(r["pct"] - avg) <= 0.011]
    if not name:
        if len(guess) == 1:
            name = guess[0]
        else:
            sys.exit("無法用漲幅平均 %.2f 對到唯一指標（候選：%s），請用 --name 指定" % (avg, guess))
    chk = [r for r in ranks if r["name"] == name]
    print("指標 %s：%d 檔，漲幅平均 %.2f%s" % (name, len(members), avg, ("（XQ 排行表 %.2f）" % chk[0]["pct"]) if chk else ""))
    data = {"source": "XQ全球贏家 細產業指標（使用者手動貼上）", "updated": "", "indices": []}
    if os.path.exists(OUT):
        data = json.load(open(OUT, encoding="utf-8"))
    byname = {x["name"]: x for x in data["indices"]}
    ent = byname.get(name) or {"name": name}
    if a.code:
        ent["code"] = a.code
    ent["members"] = [{"code": m["code"], "name": m["name"]} for m in members]
    if ent.get("more"):   # 我們自己補的：XQ 後來也放進去的就拿掉，其他留著
        now = {m["code"] for m in members}
        ent["more"] = [m for m in ent["more"] if m["code"] not in now]
        if not ent["more"]:
            del ent["more"]
    byname[name] = ent
    data["indices"] = sorted(byname.values(), key=lambda x: x["name"])
    data["updated"] = datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d")
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    print("已寫入 %s（目前 %d 個指標）" % (os.path.relpath(OUT), len(data["indices"])))


if __name__ == "__main__":
    main()
