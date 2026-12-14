#!/usr/bin/env python3
"""T01 install footprint (testing guide §4).

For each spec: fresh venv -> pip install --compile --no-cache-dir (cold; --compile so a pip config with compile=false cannot drop the bytecode) -> measure; pip download for the wheel download size;
second install from a private cache (warm). Per-distribution sizes come from each package's own RECORD files.

Usage: t01_install_footprint.py <python-exe> <out-dir> [--quick]   (--quick = bare, pdf, [all] only)
Writes <out-dir>/footprint.jsonl (one JSON object per spec), <out-dir>/packages.json, raw pip output in <out-dir>/logs/.
"""
import sys, os, json, time, shutil, subprocess, platform, tempfile
BIN, PYX = ("Scripts", "python.exe") if os.name == "nt" else ("bin", "python")
OSLABEL = os.environ.get("OSLABEL", "ubuntu-24.04-container")
from pathlib import Path

py, out = sys.argv[1], Path(sys.argv[2]); quick = "--quick" in sys.argv
(out / "logs").mkdir(parents=True, exist_ok=True)
EXTRAS = ["pdf", "docx", "pptx", "xlsx", "xls", "outlook", "audio-transcription", "youtube-transcription", "az-doc-intel", "az-content-understanding"]
SPECS = ["markitdown"] + [f"markitdown[{e}]" for e in EXTRAS] + [
    "markitdown[pdf,docx,pptx,xlsx]", "markitdown[pdf,docx]", "markitdown[docx,pptx,xlsx]", "markitdown[pdf,docx,pptx]",
    "markitdown[xlsx,xls]", "markitdown[audio-transcription,youtube-transcription]", "markitdown[pdf,docx,pptx,xlsx,outlook]",
    "markitdown[pdf,audio-transcription]", "markitdown[all]", "markitdown-mcp", "markitdown-ocr"]
if quick: SPECS = ["markitdown", "markitdown[pdf]", "markitdown[all]"]
PROBE = r'''
import importlib.metadata as m, json, os
out = {}; compiled = []
for d in m.distributions():
    n = d.metadata["Name"]
    if n.lower() in ("pip", "setuptools", "wheel"): continue
    size = 0; so = False
    for f in d.files or []:
        p = d.locate_file(f)
        try:
            if os.path.isfile(p) and not os.path.islink(p): size += os.path.getsize(p)
        except OSError: pass
        if str(f).endswith((".so", ".pyd", ".dylib")): so = True
    out[n] = {"version": d.version, "bytes": size, "compiled": so}
print(json.dumps(out))
'''
def run(cmd, log, **kw):
    t0 = time.time(); p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", **kw); dt = time.time() - t0
    Path(out / "logs" / log).write_text(encoding="utf-8", data=f"$ {' '.join(map(str, cmd))}\nexit={p.returncode} seconds={dt:.1f}\n--- stdout\n{p.stdout}\n--- stderr\n{p.stderr}\n")
    return p, dt
def du(path):
    return sum(f.stat().st_size for f in Path(path).rglob("*") if f.is_file() and not f.is_symlink())

pyver = subprocess.run([py, "-c", "import platform;print(platform.python_version())"], capture_output=True, text=True, encoding="utf-8").stdout.strip()
pipver = subprocess.run([py, "-m", "pip", "--version"], capture_output=True, text=True).stdout.split()[1] if subprocess.run([py, "-m", "pip", "--version"], capture_output=True).returncode == 0 else "?"
packages = json.loads((out / "packages.json").read_text()) if (out / "packages.json").exists() else {}
work = Path(tempfile.mkdtemp(prefix="t01-"))
with open(out / "footprint.jsonl", "w", encoding="utf-8") as jl:
    for spec in SPECS:
        tag = spec.replace("[", "_").replace("]", "").replace(",", "+").replace("-", "")
        venv = work / "venv"; shutil.rmtree(venv, ignore_errors=True)
        subprocess.run([py, "-m", "venv", str(venv)], check=True)
        vpy = str(venv / BIN / PYX)
        p, cold = run([vpy, "-m", "pip", "install", "--compile", "--no-cache-dir", "--disable-pip-version-check", spec], f"{tag}-install.log")
        row = {"spec": spec, "os": OSLABEL, "python": pyver, "pip": pipver, "exit_code": p.returncode, "seconds_cold": round(cold, 1)}
        if p.returncode == 0:
            pk = json.loads(subprocess.run([vpy, "-c", PROBE], capture_output=True, text=True, encoding="utf-8").stdout)
            row["distributions"] = len(pk); row["size_mb"] = round(sum(v["bytes"] for v in pk.values()) / 1e6, 1)  # excludes pip/setuptools
            row["compiled_distributions"] = sorted(n for n, v in pk.items() if v["compiled"])
            row["markitdown_version"] = pk.get("markitdown", {}).get("version")
            for n in ("markitdown-mcp", "markitdown-ocr"):
                if n in pk: row[n.replace("-", "_") + "_version"] = pk[n]["version"]
            packages.setdefault(spec, {})[pyver] = pk
            w = work / "wheels"; shutil.rmtree(w, ignore_errors=True); w.mkdir()
            dp, _ = run([vpy, "-m", "pip", "download", "--no-cache-dir", "--disable-pip-version-check", "-d", str(w), spec], f"{tag}-download.log")
            row["download_mb"] = round(du(w) / 1e6, 1) if dp.returncode == 0 else None
            cache = work / "cache"; shutil.rmtree(cache, ignore_errors=True)
            venv2 = work / "venv2"; shutil.rmtree(venv2, ignore_errors=True); subprocess.run([py, "-m", "venv", str(venv2)], check=True)
            run([str(venv2 / BIN / PYX), "-m", "pip", "install", "--compile", "--cache-dir", str(cache), "--disable-pip-version-check", "-q", spec], f"{tag}-prime.log")
            shutil.rmtree(venv2); subprocess.run([py, "-m", "venv", str(venv2)], check=True)
            _, warm = run([str(venv2 / BIN / PYX), "-m", "pip", "install", "--compile", "--cache-dir", str(cache), "--disable-pip-version-check", "-q", spec], f"{tag}-warm.log")
            row["seconds_warm"] = round(warm, 1); shutil.rmtree(venv2)
        else:
            row["error_tail"] = p.stderr.strip().splitlines()[-3:]
        jl.write(json.dumps(row) + "\n"); jl.flush(); print(spec, row.get("size_mb"), row["exit_code"], flush=True)
        (out / "packages.json").write_text(json.dumps(packages, indent=0, sort_keys=True), encoding="utf-8")
shutil.rmtree(work, ignore_errors=True)
