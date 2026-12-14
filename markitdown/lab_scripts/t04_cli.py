#!/usr/bin/env python3
"""T04 CLI behaviour: one scenario per flag, input mode and user mistake. Real exit codes (no pipes), stdout and stderr kept apart.

Usage: t04_cli.py <markitdown-exe> <corpus-dir> <out-dir> [label]
Writes <out-dir>/cli-behaviour.jsonl and <out-dir>/logs/<id>.txt. Portable: runs on Linux, macOS and Windows runners.
"""
import json, os, shutil, subprocess, sys, tempfile, time
from pathlib import Path

exe, corpus, out = sys.argv[1], Path(sys.argv[2]).resolve(), Path(sys.argv[3]).resolve(); label = sys.argv[4] if len(sys.argv) > 4 else "local"
(out / "logs").mkdir(parents=True, exist_ok=True)
S = corpus / "synthetic"; R = corpus / "real"
work = Path(tempfile.mkdtemp(prefix="t04-")); os.chdir(work)
for n in ("report.docx", "pdf-text.pdf", "data.csv", "data-cp1252.csv", "docx-images-no-alt.docx", "unsupported.gif", "pdf-encrypted.pdf", "edge-zero-bytes.docx", "notes.txt", "report.doc", "deck.pptx", "page.html"):
    if (S / n).exists(): shutil.copy(S / n, work / n)
(work / "sub dir").mkdir(); shutil.copy(S / "report.docx", work / "sub dir" / "a.docx")
IS_WIN = os.name == "nt"
DEAD = "http://127.0.0.1:9"   # refuses connections instantly
rows = []

def run(sid, desc, args, stdin=None, env=None, shell=None, posix_only=False, timeout=180, note=""):
    if posix_only and IS_WIN: return
    e = dict(os.environ); e.update(env or {}); e.pop("MARKITDOWN_DOCINTEL_ENDPOINT", None) if not (env and "MARKITDOWN_DOCINTEL_ENDPOINT" in env) else None
    cmd = shell if shell else [exe] + args
    kw = {}
    if isinstance(stdin, bytes): kw["input"] = stdin
    elif isinstance(stdin, Path): kw["stdin"] = open(stdin, "rb")
    else: kw["stdin"] = subprocess.DEVNULL
    t0 = time.time()
    try:
        p = subprocess.run(cmd, capture_output=True, env=e, timeout=timeout, shell=bool(shell) and isinstance(shell, str), **kw)
        rc, so, se = p.returncode, p.stdout, p.stderr
    except subprocess.TimeoutExpired as ex:
        rc, so, se = "timeout", ex.stdout or b"", ex.stderr or b""
    dt = time.time() - t0
    d = lambda b: b.decode("utf-8", "replace")
    se_t = "\n".join(l for l in d(se).splitlines() if "onnxruntime" not in l and "device_discovery" not in l)
    row = {"id": sid, "label": label, "description": desc, "command": " ".join(map(str, cmd)) if isinstance(cmd, list) else cmd, "stdin": ("pipe" if isinstance(stdin, bytes) else "redirect" if isinstance(stdin, Path) else "none"),
           "exit_code": rc, "seconds": round(dt, 2), "stdout_bytes": len(so), "stdout_first_line": d(so).strip().splitlines()[0][:200] if so.strip() else "", "stderr_last_line": se_t.strip().splitlines()[-1][:300] if se_t.strip() else "",
           "traceback": "Traceback" in se_t, "output_to": "stdout" if so.strip() else ("stderr" if se_t.strip() else "nothing"), "note": note}
    (out / "logs" / f"{sid}.txt").write_text(f"$ {row['command']}\n[exit {rc}] {dt:.2f}s  stdin={row['stdin']}\n--- stdout ({len(so)} bytes, first 2000)\n{d(so)[:2000]}\n--- stderr\n{se_t[-2500:]}\n", encoding="utf-8")
    rows.append(row); print(sid, rc, row["output_to"], flush=True)

docx = (work / "report.docx").read_bytes(); pdf = (work / "pdf-text.pdf").read_bytes(); csv_ = (work / "data.csv").read_bytes()
# --- information flags
run("c01", "version, long flag", ["--version"]); run("c02", "version, short flag", ["-v"]); run("c03", "help, short", ["-h"]); run("c04", "help, long", ["--help"])
run("c05", "no arguments and empty stdin", [], stdin=b"")
run("c06", "no arguments, stdin carries a DOCX (no hints)", [], stdin=docx)
# --- file argument and output
run("c10", "DOCX to stdout", ["report.docx"]); run("c11", "PDF to stdout", ["pdf-text.pdf"]); run("c12", "CSV to stdout", ["data.csv"])
run("c13", "-o writes a file", ["report.docx", "-o", "out.md"]); run("c14", "--output long form", ["report.docx", "--output", "out2.md"])
run("c15", "option after the file name", ["report.docx", "-o", "out3.md"]); run("c16", "-o into a folder that does not exist", ["report.docx", "-o", "nodir/out.md"])
run("c17", "-o with no value", ["report.docx", "-o"]); run("c18", "-o overwrites an existing file without asking", ["report.docx", "-o", "out.md"])
run("c19", "shell redirect with > (bash)", None, shell=f'"{exe}" report.docx > redirect.md', posix_only=True)
# --- stdin
run("c20", "stdin by pipe: DOCX, no hint", [], stdin=docx); run("c21", "stdin by pipe: PDF, no hint", [], stdin=pdf); run("c22", "stdin by pipe: CSV, no hint", [], stdin=csv_)
run("c23", "stdin by redirect: DOCX", [], stdin=work / "report.docx"); run("c24", "stdin CSV with -x .csv", ["-x", ".csv"], stdin=csv_); run("c25", "stdin CSV with -m text/csv", ["-m", "text/csv"], stdin=csv_)
run("c26", "stdin plain text, no hint", [], stdin=b"just some text\n"); run("c27", "stdin plain text with -x .txt", ["-x", ".txt"], stdin=b"just some text\n")
# --- hints
run("c30", "-x without a leading dot", ["-x", "csv"], stdin=csv_); run("c31", "-x upper case", ["-x", ".CSV"], stdin=csv_); run("c32", "-x empty string", ["-x", ""], stdin=csv_)
run("c33", "-m invalid (no slash)", ["-m", "foo"], stdin=csv_); run("c34", "-m invalid (two slashes)", ["-m", "a/b/c"], stdin=csv_)
run("c35", "-c invalid charset", ["-c", "nonsense"], stdin=csv_); run("c36", "cp1252 CSV with no charset hint", ["data-cp1252.csv"]); run("c37", "cp1252 CSV with -c cp1252", ["data-cp1252.csv", "-c", "cp1252"])
run("c38", "-x wrong for the content (DOCX bytes as .csv)", ["-x", ".csv"], stdin=docx)
# --- options
run("c40", "--keep-data-uris off (default) on a DOCX with images", ["docx-images-no-alt.docx"]); run("c41", "--keep-data-uris on", ["docx-images-no-alt.docx", "--keep-data-uris"])
run("c42", "--list-plugins", ["--list-plugins"]); run("c43", "-p with no plugins installed", ["-p", "report.docx"]); run("c44", "--use-plugins long form", ["--use-plugins", "report.docx"])
run("c45", "-d without an endpoint", ["-d", "report.docx"]); run("c46", "-d with endpoint and no file", ["-d", "-e", DEAD]); run("c47", "-d with an unreachable endpoint", ["-d", "-e", DEAD, "report.docx"], timeout=120)
run("c47b", "-d with an unreachable endpoint, PDF input", ["-d", "-e", DEAD, "pdf-text.pdf"], timeout=120)
run("c48", "-d endpoint from MARKITDOWN_DOCINTEL_ENDPOINT", ["-d", "report.docx"], env={"MARKITDOWN_DOCINTEL_ENDPOINT": DEAD}, timeout=120)
run("c49", "--use-cu without an endpoint", ["--use-cu", "report.docx"]); run("c50", "--use-cu with a bad --cu-file-types", ["--use-cu", "--cu-endpoint", DEAD, "--cu-file-types", "bogus", "report.docx"])
run("c51", "-d and --use-cu together (mutually exclusive)", ["-d", "--use-cu", "report.docx"]); run("c52", "-e given without -d (ignored?)", ["-e", DEAD, "report.docx"])
run("c53", "an LLM flag from the OCR plugin README", ["--llm-client", "openai", "report.docx"]); run("c54", "unknown flag", ["--nope", "report.docx"])
# --- mistakes
run("c60", "two files", ["report.docx", "data.csv"]); run("c61", "a folder", ["sub dir"]); run("c62", "a wildcard expanded by bash", None, shell=f'"{exe}" *.docx', posix_only=True)
run("c63", "a missing file", ["missing.docx"]); run("c64", "an unsupported type (.gif)", ["unsupported.gif"]); run("c65", "a legacy .doc file", ["report.doc"]); run("c66", "a zero-byte DOCX", ["edge-zero-bytes.docx"])
run("c67", "an encrypted PDF", ["pdf-encrypted.pdf"]); run("c68", "a single dash as the file name", ["-"], stdin=docx); run("c69", "a file name with spaces (quoted)", ["sub dir/a.docx"])
# --- URIs
run("c70", "file: URI as the argument", ["file:///" + (work / "report.docx").as_posix().lstrip("/")]); run("c71", "data: URI as the argument", ["data:text/plain;base64,SGVsbG8gd29ybGQ="])
run("c72", "http URL as the argument", ["https://example.com"], timeout=90)
with open(out / "cli-behaviour.jsonl", "w", encoding="utf-8") as f:
    for r in rows: f.write(json.dumps(r, ensure_ascii=False) + "\n")
shutil.copy(work / "out.md", out / "sample-out.md") if (work / "out.md").exists() else None
