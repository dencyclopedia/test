"""T05: convert every corpus file under four configurations on one runner (Ubuntu), one run per file.
Configs: full ([all], ffmpeg and ExifTool present), no-ffmpeg, no-exiftool, bare (no extras, tools present).
Writes results/t05/<config>/results.jsonl and outputs/ (outputs identical to `full` are dropped to save space)."""
import json, os, re, shutil, subprocess, sys, time, hashlib, platform
from pathlib import Path

corpus = Path("corpus"); res = Path("results/t05"); res.mkdir(parents=True, exist_ok=True)
VENVS = {"full": "venv_all", "no-ffmpeg": "venv_all", "no-exiftool": "venv_all", "bare": "venv_bare"}
HIDE = {"full": [], "no-ffmpeg": ["ffmpeg", "ffprobe", "avconv"], "no-exiftool": ["exiftool"], "bare": []}

def farm(hide, name):
    d = Path("/tmp/pathfarm") / name; shutil.rmtree(d, ignore_errors=True); d.mkdir(parents=True)
    for src in ("/usr/local/bin", "/usr/bin", "/bin"):
        for f in os.listdir(src) if os.path.isdir(src) else []:
            if f in hide or (d / f).exists(): continue
            try: os.symlink(os.path.join(src, f), d / f)
            except OSError: pass
    return str(d)

meta = {"machine": platform.platform(), "python": platform.python_version(), "tools": {t: (shutil.which(t) or "") for t in ("ffmpeg", "exiftool")}}
exif = subprocess.run(["exiftool", "-ver"], capture_output=True, text=True); meta["exiftool_version"] = exif.stdout.strip()
ff = subprocess.run(["ffmpeg", "-version"], capture_output=True, text=True); meta["ffmpeg_version"] = ff.stdout.splitlines()[0] if ff.stdout else ""
json.dump(meta, open(res / "meta.json", "w"), indent=1)
files = sorted(f for f in corpus.rglob("*") if f.is_file())
full_hashes = {}
for cfg in ("full", "no-ffmpeg", "no-exiftool", "bare"):
    venv = VENVS[cfg]; exe = str(Path(venv).resolve() / "bin" / "markitdown")
    env = dict(os.environ)
    if HIDE[cfg]:   # only the hiding configurations use a symlink farm; MarkItDown only trusts ExifTool found in well-known directories, so the others keep the real PATH
        env["PATH"] = farm(HIDE[cfg], cfg)
        if cfg == "no-ffmpeg": env["EXIFTOOL_PATH"] = "/usr/bin/exiftool"
    out = res / cfg / "outputs"; out.mkdir(parents=True, exist_ok=True)
    rows = []
    for src in files:
        rel = src.relative_to(corpus).as_posix(); safe = re.sub(r"[^A-Za-z0-9._-]", "_", rel); dst = out / (safe + ".md")
        t = time.time()
        try:
            p = subprocess.run([exe, str(src), "-o", str(dst)], capture_output=True, env=env, timeout=600); code, err = p.returncode, p.stderr.decode("utf-8", "replace")
        except subprocess.TimeoutExpired: code, err = -9, "TIMEOUT"
        dt = round(time.time() - t, 2); data = dst.read_bytes() if dst.exists() else b""
        lines = [l for l in err.splitlines() if l.strip() and "onnxruntime" not in l and "device_discovery" not in l]
        exc = re.findall(r"(\w*Exception|\w+Error)\b", " ".join(lines[-6:]))
        extra = re.findall(r"markitdown\[([a-z\-,]+)\]", err)
        h = hashlib.sha256(data).hexdigest()[:16]
        rows.append({"file": rel, "config": cfg, "exit_code": code, "seconds": dt, "bytes": len(data), "sha256": h, "exceptions": sorted(set(exc))[:4], "extra_hint": sorted(set(extra)), "message": (lines[-1] if lines else "")[:400]})
        if cfg == "full": full_hashes[rel] = h
        elif full_hashes.get(rel) == h and dst.exists(): dst.unlink()
    with open(res / cfg / "results.jsonl", "w", encoding="utf-8") as f:
        for r in rows: f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(cfg, sum(r["exit_code"] == 0 for r in rows), "of", len(rows), flush=True)
