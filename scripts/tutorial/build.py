"""教學影片：旁白（gTTS 女聲）→ 錄影（record.js）→ ffmpeg 合成 → public/tut-assets/<key>.mp4、index.json。
用法：python3 scripts/tutorial/build.py [key ...]（不給就全部）。
試拍：python3 scripts/tutorial/build.py --check key …（不配音、不錄影，每段一張圖在 .cache/dry/<key>/，拼成 .cache/dry/<key>.jpg）。"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = ROOT / "public" / "tut-assets"
CACHE = HERE / ".cache"
sys.path.insert(0, str(HERE))
from videos import VIDEOS  # noqa: E402

FPS = 25   # record.js 錄影的格數
TEMPO = 1.4   # Google 語音預設偏慢（一秒不到三個字），加快到一般講話的速度


def duration(path: Path) -> float:
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)])
    return float(out.decode().strip())


def tts(text: str) -> Path:
    key = hashlib.sha1(f"{TEMPO}|{text}".encode()).hexdigest()[:16]
    final = CACHE / f"{key}.mp3"
    if final.exists() and final.stat().st_size > 0:
        return final
    from gtts import gTTS

    raw = CACHE / f"{key}_raw.mp3"
    gTTS(text, lang="zh-TW").save(str(raw))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(raw), "-filter:a", f"atempo={TEMPO}", str(final)], check=True)
    raw.unlink(missing_ok=True)
    return final


def spec_of(video: dict, scenes: list[dict], out: Path) -> dict:
    return {"key": video["key"], "title": video["title"], "subtitle": video.get("subtitle"), "shots": video.get("shots"), "out": str(out),
            "page": video.get("page"), "vp": video.get("vp"), "phone": video.get("phone"), "init": video.get("init"), "scenes": scenes}


def check(video: dict) -> None:
    out = CACHE / "dry" / video["key"]
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    spec = CACHE / f"{video['key']}.dry.json"
    spec.write_text(json.dumps(spec_of(video, [{**sc, "dur": 0} for sc in video["scenes"]], out), ensure_ascii=False))
    res = subprocess.run(["node", str(HERE / "record.js"), str(spec)], capture_output=True, text=True, timeout=600, env={**os.environ, "TUT_DRY": "1"})
    print((res.stdout.strip().splitlines() or [res.stderr[-1500:]])[-1], flush=True)
    n = len(list(out.glob("*.jpg")))
    if n:
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(out / "%02d.jpg"), "-vf", f"scale=900:-1,tile=2x{(n + 1) // 2}:padding=6", "-frames:v", "1", "-q:v", "4", str(CACHE / "dry" / f"{video['key']}.jpg")])


def build(video: dict) -> dict:
    scenes = []
    for sc in video["scenes"]:
        audio = tts(sc["say"])
        scenes.append({**sc, "audio": str(audio), "dur": duration(audio)})
    raw_dir = CACHE / "raw"
    raw_dir.mkdir(parents=True, exist_ok=True)
    spec_path = CACHE / f"{video['key']}.spec.json"
    out_base = raw_dir / video["key"]
    spec_path.write_text(json.dumps(spec_of(video, scenes, out_base), ensure_ascii=False))
    res = subprocess.run(["node", str(HERE / "record.js"), str(spec_path)], capture_output=True, text=True, timeout=900)
    if res.returncode != 0:
        raise RuntimeError(res.stderr[-2000:])
    print(res.stdout.strip().splitlines()[-1])
    return compose(video)


def compose(video: dict) -> dict:
    """錄好的原始檔（.cache/raw/<key>.raw.mp4＋timeline.json）→ 剪掉空白、配上旁白。"""
    out_base = CACHE / "raw" / video["key"]
    tl = json.loads(Path(str(out_base) + ".timeline.json").read_text())
    # 2026-12-25：換畫面、等資料的時間剪掉（原本 127 秒的影片有快 50 秒沒聲音，舊的字幕和紅框還留在新畫面上）——
    #   只留片頭、每一段「字幕和紅框換好 → 旁白講完」、片尾。用影格算（錄影固定 25 格），聲音才對得準
    segs = [(tl["startAt"] + 0.1, 2.0)] + [(it["at"] + 0.12, it["dur"] + 0.65) for it in tl["timeline"]] + [(tl["total"] - 1.55, 1.5)]
    cuts = [(round(at * FPS), round(sec * FPS)) for at, sec in segs]
    inputs = ["-i", tl["raw"]]
    filters = ["[0:v]select='" + "+".join(f"between(n,{f},{f + n - 1})" for f, n in cuts) + f"',setpts=N/({FPS}*TB)[vout]"]
    done = cuts[0][1]
    for i, item in enumerate(tl["timeline"]):
        inputs += ["-i", item["audio"]]
        delay = int(done / FPS * 1000) + 300   # 畫面先出來 0.3 秒再開口
        filters.append(f"[{i + 1}:a]adelay={delay}|{delay}[a{i}]")
        done += cuts[i + 1][1]
    mix = "".join(f"[a{i}]" for i in range(len(tl["timeline"])))
    filters.append(f"{mix}amix=inputs={len(tl['timeline'])}:normalize=0,apad=whole_dur={done / FPS:.2f}[aout]")
    OUT.mkdir(parents=True, exist_ok=True)
    dest = OUT / f"{video['key']}.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(filters), "-map", "[vout]", "-map", "[aout]",
                    "-c:v", "libx264", "-preset", "medium", "-tune", "stillimage", "-crf", "27", "-pix_fmt", "yuv420p", "-r", "25",
                    "-c:a", "aac", "-b:a", "80k", "-frames:v", str(done), "-movflags", "+faststart", str(dest)], check=True)
    shrink_to_limit(dest)
    Path(tl["raw"]).unlink(missing_ok=True)
    return {"key": video["key"], "title": video["title"], "section": video["section"], "file": dest.name,
            "duration": round(duration(dest), 1), "tab": video.get("tab"), "warnings": tl["warnings"]}


MAX_BYTES = 24 * 1024 * 1024   # Cloudflare Workers 靜態檔案一個最多 25 MiB，超過整次部署會失敗（2026-11-15 首頁影片 25.6 MiB）


def shrink_to_limit(dest: Path) -> None:
    """影片超過 MAX_BYTES 就把畫質再壓一點（音訊照抄），直到放得進去。"""
    for crf in (31, 34, 37):
        if dest.stat().st_size <= MAX_BYTES:
            return
        tmp = dest.with_suffix(".tmp.mp4")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(dest), "-c:v", "libx264", "-preset", "medium", "-crf", str(crf), "-pix_fmt", "yuv420p",
                        "-r", "25", "-c:a", "copy", "-movflags", "+faststart", str(tmp)], check=True)
        tmp.replace(dest)
        print(f"  {dest.name} 太大，壓成 crf {crf}：{dest.stat().st_size / 1048576:.1f} MiB", flush=True)
    if dest.stat().st_size > MAX_BYTES:
        print(f"  注意： {dest.name} 還是超過 {MAX_BYTES / 1048576:.0f} MiB，部署會失敗", flush=True)


def write_index(entries: dict) -> int:
    order = [v["key"] for v in VIDEOS]
    videos = [entries[k] for k in order if k in entries]
    (OUT / "index.json").write_text(json.dumps({"videos": videos}, ensure_ascii=False, indent=1) + "\n")
    return len(videos)


def main(args: list[str]) -> None:
    """不給 key＝全部重錄；--index＝不錄影，把 public/tut-assets 裡已經有的 mp4 登記進清單（容器重啟後補清單用）。"""
    CACHE.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    index_path = OUT / "index.json"
    existing = {v["key"]: v for v in json.loads(index_path.read_text()).get("videos", [])} if index_path.exists() else {}
    if "--check" in args:
        for video in VIDEOS:
            if video["key"] in args:
                check(video)
        return
    if "--index" in args:
        for video in VIDEOS:
            mp4 = OUT / f"{video['key']}.mp4"
            if mp4.exists():
                existing[video["key"]] = {"key": video["key"], "title": video["title"], "section": video["section"], "file": mp4.name,
                                          "duration": round(duration(mp4), 1), "tab": video.get("tab")}
        print("index.json:", write_index(existing), "支")
        return
    if "--cut" in args:   # 不重錄，只把上次錄好、還沒合成的原始檔重新合成
        for video in VIDEOS:
            if video["key"] in args:
                entry = compose(video)
                print(entry["key"], entry["duration"], "秒", entry["warnings"] or "", flush=True)
        return
    for video in VIDEOS:
        if args and video["key"] not in args:
            continue
        info = None
        for attempt in (1, 2):   # 偶爾瀏覽器卡住（逾時）就再錄一次，兩次都失敗才跳過這支、繼續錄下一支
            try:
                info = build(video)
                break
            except Exception as exc:  # noqa: BLE001
                print("  失敗（第", attempt, "次）：", video["key"], str(exc)[-300:], flush=True)
        if info is None:
            print("  跳過：", video["key"], flush=True)
            continue
        if info.pop("warnings"):
            print("  注意：", video["key"], "有找不到的元素，看 .cache/raw/*.timeline.json")
        existing[video["key"]] = info
        print("index.json:", write_index(existing), "支")   # 每錄完一支就寫，錄到一半中斷也不會白錄


if __name__ == "__main__":
    main(sys.argv[1:])
