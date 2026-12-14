#!/usr/bin/env python3
"""T15 on runners: start-up and conversion times, median of 3, same script on Linux, Windows and macOS. usage: t15_cross.py <label> -> results/t15/<label>.json"""
import json, os, platform, shutil, statistics, subprocess, sys, tempfile, time
from pathlib import Path
label = sys.argv[1]; S = Path("corpus/synthetic"); PY = sys.executable; R = Path("results/t15"); R.mkdir(parents=True, exist_ok=True)
def med(f, n=3):
    ts = []
    for _ in range(n): t = time.time(); f(); ts.append(time.time() - t)
    return round(statistics.median(ts), 2)
def run(*a): subprocess.run([PY, *a], capture_output=True)
out = {"label": label, "platform": platform.platform(), "python": platform.python_version(), "cpus": os.cpu_count(), "date": time.strftime("%Y-%m-%d")}
out["python_start"] = med(lambda: run("-c", "pass")); out["import_markitdown"] = med(lambda: run("-c", "import markitdown")); out["construct_markitdown"] = med(lambda: run("-c", "from markitdown import MarkItDown; MarkItDown()"))
tmp = Path(tempfile.mkdtemp()); 
out["cli_small_docx"] = med(lambda: run("-m", "markitdown", str(S / "report.docx"), "-o", str(tmp / "x.md")))
code = "import sys, time\nfrom markitdown import MarkItDown\nmd = MarkItDown(); t = time.time(); md.convert(sys.argv[1]); print(time.time() - t)\n"
for name in ["report.docx", "workbook.xlsx", "pptx-150-slides.pptx", "pdf-10-pages.pdf", "pdf-100-pages.pdf", "pdf-200-pages.pdf"]:
    p = S / name
    if p.exists():
        ts = []
        for _ in range(3): r = subprocess.run([PY, "-c", code, str(p)], capture_output=True, text=True); ts.append(float(r.stdout.strip().splitlines()[-1]))
        out["convert_" + name] = round(statistics.median(ts), 2)
files = []
for i in range(25):
    for n in ["report.docx", "deck.pptx", "workbook.xlsx", "pdf-text.pdf"]:
        src = Path("public/samples") / n
        if src.exists(): d = tmp / f"{i:02d}-{n}"; shutil.copy(src, d); files.append(str(d))
batch = "import sys\nfrom markitdown import MarkItDown\nmd = MarkItDown()\nfor p in sys.argv[1:]: md.convert(p)\n"
t = time.time(); subprocess.run([PY, "-c", batch, *files], capture_output=True); out["one_process_100_files"] = round(time.time() - t, 1); out["files"] = len(files)
t = time.time()
for p in files[:20]: subprocess.run([PY, "-m", "markitdown", p, "-o", str(tmp / "o.md")], capture_output=True)
out["cli_per_file_20_files_scaled_to_100"] = round((time.time() - t) * 5, 1)
json.dump(out, open(R / f"{label}.json", "w"), indent=1); print(json.dumps(out, indent=1))
