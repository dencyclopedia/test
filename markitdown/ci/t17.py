"""T17 Windows output encoding. Modes: `variants` (shell x encoding x output method on the installed markitdown) and `versions`
(which release first stopped raising UnicodeEncodeError). Results: results/t17/<mode>.jsonl.
Note: the runner's system code page is cp1252. Other legacy code pages are EMULATED with PYTHONIOENCODING; a real Windows
installation with a Japanese or Chinese system locale was not available."""
import json, os, shutil, subprocess, sys, tempfile, locale
from pathlib import Path

mode = sys.argv[1]; res = Path("results/t17"); res.mkdir(parents=True, exist_ok=True)
SRC = Path("corpus/synthetic/report.docx").resolve()
TOK = {"tokyo": "東京", "emoji": "🙂", "cafe": "café"}

def analyse(path, emulate=None):
    p = Path(path)
    if not p.exists(): return {"file": "missing"}
    b = p.read_bytes(); info = {"bytes": len(b), "first_bytes_hex": b[:6].hex(" "), "crlf": b.count(b"\r\n")}
    info["bom"] = "utf-16-le" if b[:2] == b"\xff\xfe" else "utf-8" if b[:3] == b"\xef\xbb\xbf" else "none"
    text = None; codec = None
    for c in (("utf-16",) if info["bom"] == "utf-16-le" else ()) + ("utf-8-sig", "cp1252"):
        try: text = b.decode(c); codec = c; break
        except Exception: pass
    info["decoded_as"] = codec
    if text is not None:
        for k, v in TOK.items(): info["has_" + k] = v in text
        info["question_marks"] = text.count("?"); info["replacement_chars"] = text.count("�")
    return info

def run(cmd_list, env, shell_cmd=None):
    e = dict(os.environ); e.update(env)
    if cmd_list[:2] == ["cmd", "/c"]:   # pass ONE command line string so cmd.exe sees the quotes exactly as typed
        cmd_list = 'cmd /c "' + cmd_list[2] + '"'
    p = subprocess.run(cmd_list, capture_output=True, env=e, timeout=300)
    err = "\n".join(l for l in p.stderr.decode("utf-8", "replace").splitlines() if "onnxruntime" not in l and "warn" not in l.lower())
    return p.returncode, err.strip().splitlines()[-1][:300] if err.strip() else ""

if mode == "variants":
    md = shutil.which("markitdown"); f = str(SRC); out = Path(tempfile.mkdtemp()); rows = []
    ENVS = {"default": {}, "PYTHONUTF8=1": {"PYTHONUTF8": "1"}, "PYTHONIOENCODING=utf-8": {"PYTHONIOENCODING": "utf-8"},
            "PYTHONIOENCODING=cp437 (emulated)": {"PYTHONIOENCODING": "cp437"}, "PYTHONIOENCODING=cp932 (emulated)": {"PYTHONIOENCODING": "cp932"},
            "PYTHONIOENCODING=cp936 (emulated)": {"PYTHONIOENCODING": "cp936"}}
    UTF8FIX = "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $OutputEncoding=[System.Text.Encoding]::UTF8; "
    SHELLS = {
        "cmd": (["cmd", "/c"], [("> out", f'"{md}" "{f}" > "{{o}}"'), ("-o", f'"{md}" "{f}" -o "{{o}}"')]),
        "pwsh 7": (["pwsh", "-NoProfile", "-Command"], [("> out", f"& '{md}' '{f}' > '{{o}}'"), ("| Out-File", f"& '{md}' '{f}' | Out-File '{{o}}'"), ("| Out-File -Encoding utf8", f"& '{md}' '{f}' | Out-File -Encoding utf8 '{{o}}'"),
                    ("| Set-Content", f"& '{md}' '{f}' | Set-Content '{{o}}'"), ("-o", f"& '{md}' '{f}' -o '{{o}}'"), ("> out after setting OutputEncoding to UTF-8", UTF8FIX + f"& '{md}' '{f}' > '{{o}}'")]),
        "Windows PowerShell 5.1": (["powershell", "-NoProfile", "-Command"], [("> out", f"& '{md}' '{f}' > '{{o}}'"), ("| Out-File", f"& '{md}' '{f}' | Out-File '{{o}}'"), ("| Out-File -Encoding utf8", f"& '{md}' '{f}' | Out-File -Encoding utf8 '{{o}}'"),
                    ("| Set-Content", f"& '{md}' '{f}' | Set-Content '{{o}}'"), ("-o", f"& '{md}' '{f}' -o '{{o}}'"), ("> out after setting OutputEncoding to UTF-8", UTF8FIX + f"& '{md}' '{f}' > '{{o}}'")]),
    }
    n = 0
    for sh, (prefix, methods) in SHELLS.items():
        if shutil.which(prefix[0]) is None: continue
        for envname, env in ENVS.items():
            for mname, tmpl in methods:
                n += 1; o = out / f"o{n}.md"
                rc, err = run(prefix + [tmpl.replace("{o}", str(o))], env)
                row = {"shell": sh, "environment": envname, "method": mname, "exit_code": rc, "stderr_last_line": err, **analyse(o)}
                rows.append(row); print(sh, envname, mname, rc, row.get("has_tokyo"), flush=True)
    info = {}
    for sh, (prefix, _) in SHELLS.items():
        if shutil.which(prefix[0]):
            probe = "import sys,locale;print(sys.stdout.encoding, locale.getpreferredencoding(False))"
            o = out / "probe.txt"
            tmpl = f'python -c "{probe}" > "{o}"' if sh == "cmd" else f"python -c \"{probe}\" > '{o}'"
            run(prefix + [tmpl], {}); info[sh + " redirected stdout encoding, locale"] = o.read_bytes().decode("utf-16" if o.read_bytes()[:2] == b"\xff\xfe" else "utf-8", "replace").strip() if o.exists() else "n/a"
    with open(res / "variants.jsonl", "w", encoding="utf-8") as fh:
        fh.write(json.dumps({"meta": info, "acp": locale.getpreferredencoding(False)}) + "\n")
        for r in rows: fh.write(json.dumps(r, ensure_ascii=False) + "\n")
elif mode == "versions":
    rows = []; f = str(SRC)
    for v in ["0.0.1a5", "0.0.1", "0.0.2", "0.1.0", "0.1.1", "0.1.2", "0.1.3", "0.1.4", "0.1.5", "0.1.6", "0.1.7", "0.1.8", "0.1.9", "0.1.10"]:
        d = Path(tempfile.mkdtemp()) / "v"; subprocess.run([sys.executable, "-m", "venv", str(d)], check=True)
        py = str(d / "Scripts" / "python.exe"); md = str(d / "Scripts" / "markitdown.exe")
        p = subprocess.run([py, "-m", "pip", "install", "-q", "--disable-pip-version-check", f"markitdown[docx]=={v}"], capture_output=True)
        row = {"version": v, "install_exit": p.returncode}
        if p.returncode == 0:
            for name, tmpl in (("cmd >", f'"{md}" "{f}" > "{{o}}"'), ("-o", f'"{md}" "{f}" -o "{{o}}"')):
                o = Path(tempfile.mkdtemp()) / "o.md"
                rc, err = run(["cmd", "/c", tmpl.replace("{o}", str(o))], {})
                row[name] = {"exit_code": rc, "stderr_last_line": err, **analyse(o)}
        rows.append(row); print(v, row.get("cmd >", {}).get("exit_code"), flush=True)
    with open(res / "versions.jsonl", "w", encoding="utf-8") as fh:
        for r in rows: fh.write(json.dumps(r, ensure_ascii=False) + "\n")
