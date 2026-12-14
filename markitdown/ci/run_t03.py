"""T03: install markitdown[all] on this runner, then convert the whole corpus and record everything.

Env: LABEL (cell name), CORPUS (corpus folder, default 'corpus'), SAVE_OUTPUTS=1 to keep the Markdown files.
Writes results/<LABEL>/t03.json (+ outputs/ when SAVE_OUTPUTS=1). Three runs for timings that are short (median reported).
"""
import subprocess, sys, os, time, json, platform, hashlib, shutil, re, sysconfig, statistics, locale
from pathlib import Path

label = os.environ.get("LABEL", "local"); corpus = Path(os.environ.get("CORPUS", "corpus"))
res = Path("results") / label; out_dir = res / "outputs"; res.mkdir(parents=True, exist_ok=True)
if os.environ.get("SAVE_OUTPUTS") == "1": out_dir.mkdir(exist_ok=True)
R = {"label": label, "test_id": "T03", "platform": platform.platform(), "machine": platform.machine(), "python": platform.python_version(),
     "cpu_count": os.cpu_count(), "runner_os": os.environ.get("RUNNER_OS"), "image": os.environ.get("ImageOS"), "image_version": os.environ.get("ImageVersion"),
     "stdout_encoding": sys.stdout.encoding, "fs_encoding": sys.getfilesystemencoding(), "preferred_encoding": locale.getpreferredencoding(False)}

def sh(cmd, timeout=900, **kw):
    t = time.time()
    try: p = subprocess.run(cmd, capture_output=True, timeout=timeout, **kw)
    except subprocess.TimeoutExpired: return None, round(time.time() - t, 2)
    return p, round(time.time() - t, 2)

spec = os.environ.get("SPEC", "markitdown[all]")
p, dt = sh([sys.executable, "-m", "pip", "install", "--no-cache-dir", "--disable-pip-version-check", spec])
R["install"] = {"spec": spec, "exit_code": p.returncode, "seconds": dt, "tail": p.stderr.decode("utf-8", "replace").strip().splitlines()[-6:] if p.returncode else []}
p, _ = sh([sys.executable, "-m", "pip", "list", "--format=json", "--disable-pip-version-check"])
try: R["packages"] = {d["name"]: d["version"] for d in json.loads(p.stdout)}
except Exception: R["packages"] = {}
sp = sysconfig.get_paths()["purelib"]
R["site_packages_mb"] = round(sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(sp) for f in fs if not os.path.islink(os.path.join(r, f))) / 1e6, 1)
exe = shutil.which("markitdown"); R["markitdown_on_path"] = exe
R["tools_on_path"] = {t: bool(shutil.which(t)) for t in ("ffmpeg", "exiftool", "soffice", "pandoc")}
if R["install"]["exit_code"] == 0 and exe:
    runs = []
    for _ in range(3):
        p, d = sh([exe, "--version"]); runs.append(d)
    R["version_output"] = p.stdout.decode().strip(); R["startup_seconds_runs"] = runs; R["startup_seconds"] = statistics.median(runs)
    imps = []
    for _ in range(3):
        p, _ = sh([sys.executable, "-X", "importtime", "-c", "import markitdown"])
        lines = p.stderr.decode("utf-8", "replace").strip().splitlines()
        try: imps.append(int(lines[-1].split("|")[1].strip()))
        except Exception: pass
    R["import_total_us_runs"] = imps; R["import_total_us"] = int(statistics.median(imps)) if imps else None
    rows = []
    files = sorted(f for f in corpus.rglob("*") if f.is_file())
    for src in files:
        rel = src.relative_to(corpus).as_posix()
        safe = re.sub(r"[^A-Za-z0-9._-]", "_", rel)
        dst = out_dir / (safe + ".md") if out_dir.exists() else res / "_tmp.md"
        secs, code, err, data = [], None, "", b""
        for i in range(3):
            if dst.exists(): dst.unlink()
            p, dt = sh([exe, str(src), "-o", str(dst)], timeout=600)
            if p is None: code, err = -9, "TIMEOUT"; secs.append(dt); break
            code, err = p.returncode, p.stderr.decode("utf-8", "replace"); secs.append(dt)
            data = dst.read_bytes() if dst.exists() else b""
            if dt > 8: break      # long conversions are timed once
        lines = [l for l in err.strip().splitlines() if l.strip()]
        ib = src.read_bytes()
        rows.append({"file": rel, "input_bytes": len(ib), "input_sha256": hashlib.sha256(ib).hexdigest()[:16], "exit_code": code, "seconds_runs": secs, "seconds": statistics.median(secs), "bytes": len(data),
                     "sha256_lf": hashlib.sha256(data.replace(b"\r\n", b"\n")).hexdigest()[:16], "crlf_count": data.count(b"\r\n"),
                     "last_message": (lines[-1] if lines else "")[:300]})
    R["conversions"] = rows
    if not out_dir.exists() or True:
        (res / "_tmp.md").unlink(missing_ok=True)
json.dump(R, open(res / "t03.json", "w", encoding="utf-8"), indent=1, ensure_ascii=False)
print(json.dumps({k: v for k, v in R.items() if k not in ("packages", "conversions")}, indent=1, ensure_ascii=True))
print("converted ok:", sum(1 for r in R.get("conversions", []) if r["exit_code"] == 0), "of", len(R.get("conversions", [])))
