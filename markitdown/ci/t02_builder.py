"""T02 builder acceptance: run every Install Command Builder case for one (os, route) in its real shell and record each step.
Usage: python ci/t02_builder.py <os> <route> <out-dir>        (cases from cases.json in the repository root)
A case passes when every step exits 0, `markitdown --version` prints 0.1.9 (or the docker image does) and the first conversion starts with the expected text."""
import json, os, re, shutil, subprocess, sys, tempfile, time
from pathlib import Path
osn, route, out = sys.argv[1], sys.argv[2], Path(sys.argv[3]); out.mkdir(parents=True, exist_ok=True)
cases = [c for c in json.load(open("cases.json"))["cases"] if c["os"] == osn and c["route"] == route]
SAMPLES = Path("corpus/synthetic"); EXPECT = {"report.docx": "Pilot Report", "pdf-text.pdf": "Pilot Report", "data.csv": "| station", "deck.pptx": "Pilot Deck"}
SHELL_BIN = {"bash": ["bash"], "zsh": ["zsh"], "fish": ["fish"], "powershell7": ["pwsh", "-NoProfile", "-File"], "powershell5": ["powershell", "-NoProfile", "-File"], "cmd": ["cmd", "/c"]}
EXT = {"bash": ".sh", "zsh": ".zsh", "fish": ".fish", "powershell7": ".ps1", "powershell5": ".ps1", "cmd": ".bat"}
CONDA_HOOK = {"bash": 'eval "$(conda shell.bash hook)"', "zsh": 'eval "$(conda shell.zsh hook)"', "fish": "conda shell.fish hook | source", "powershell7": "conda shell.powershell hook | Out-String | Invoke-Expression", "powershell5": "conda shell.powershell hook | Out-String | Invoke-Expression", "cmd": ""}
VER = re.compile(r"(?:markitdown(?::latest)?\s+|^)(\d+\.\d+\.\d+)\s*$", re.M)

def cleanup():
    for cmd in (["pipx", "uninstall", "markitdown"], ["uv", "tool", "uninstall", "markitdown"], ["conda", "env", "remove", "-n", "markitdown", "-y"]):
        try: subprocess.run(cmd, capture_output=True, timeout=180, shell=(os.name == "nt" and cmd[0] == "conda"))
        except Exception: pass
    if shutil.which("docker"): subprocess.run(["docker", "rmi", "-f", "markitdown:latest"], capture_output=True)

def script_for(case, steps):
    sh = case["shell"]; lines = []
    if sh in ("bash", "zsh"): lines.append("set +e")
    if case["route"] == "conda" and CONDA_HOOK[sh]: lines.append(CONDA_HOOK[sh])
    if sh == "cmd": lines.append("@echo off")
    for st in steps:
        c = st["command"]
        if sh in ("bash", "zsh"): lines += [c, f'echo "@@STEP {st["id"]} exit=$?"']
        elif sh == "fish": lines += [c, f'echo "@@STEP {st["id"]} exit=$status"']
        elif sh.startswith("powershell"): lines += ["$global:LASTEXITCODE = 0", c, f'$ok = $?; $code = if ($LASTEXITCODE -ne 0) {{ $LASTEXITCODE }} elseif ($ok) {{ 0 }} else {{ 1 }}; Write-Output "@@STEP {st["id"]} exit=$code"']
        else:
            call = "call " if re.match(r"^(\.venv\\Scripts\\activate\.bat|conda )", c) else ""   # harness note: inside a batch file a .bat is started with `call`; typed at a prompt it needs none
            lines += [call + c, f"echo @@STEP {st['id']} exit=%ERRORLEVEL%"]
    return "\n".join(lines) + "\n"

results = []
for case in cases:
    cleanup(); work = Path(tempfile.mkdtemp(prefix="bld-")); steps = []
    for n in ("report.docx", "pdf-text.pdf", "data.csv", "deck.pptx", "workbook.xlsx"):
        if (SAMPLES / n).exists(): shutil.copy(SAMPLES / n, work / n)
    for st in case["steps"]: steps.append({"id": st["id"], "title": st["title"], "command": st["template"].replace("{EXTRAS}", case["extras"]).replace("{SAMPLE}", case["sample"])})
    path = work / ("run" + EXT[case["shell"]]); path.write_text(script_for(case, steps), encoding="utf-8")
    t0 = time.time()
    try: p = subprocess.run(SHELL_BIN[case["shell"]] + [str(path)], capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=work, timeout=1500); text = (p.stdout or "") + (p.stderr or "")
    except subprocess.TimeoutExpired as e: text = "TIMEOUT\n" + str(e.stdout or "")
    parts = re.split(r"^@@STEP (\S+) exit=(-?\d+)\s*$", text.replace("\r\n", "\n"), flags=re.M); rec = []
    for i in range(0, len(parts) - 1, 3):
        body, sid, code = parts[i], parts[i + 1], int(parts[i + 2]); st = next(s for s in steps if s["id"] == sid)
        rec.append({"id": sid, "command": st["command"], "exit": code, "output": body.strip()[-1800:]})
    fresh = None
    if case["route"] in ("uv-tool", "pipx") and case["shell"] in ("bash", "zsh", "fish") and rec:
        try: q = subprocess.run([case["shell"], "-ic", "markitdown --version"], capture_output=True, text=True, cwd=work, timeout=120); fresh = {"command": f"{case['shell']} -ic 'markitdown --version'", "exit": q.returncode, "output": (q.stdout + q.stderr).strip()[-400:]}
        except Exception as e: fresh = {"command": "fresh shell", "exit": -1, "output": str(e)}
    vr = next((r for r in rec if r["id"] == "verify"), None); m = VER.search(vr["output"]) if vr else None; ver = m.group(1) if m else None
    conv = next((r for r in rec if r["id"] == "convert"), None); exp = EXPECT.get(case["sample"], "")
    if case.get("lifecycle"):
        ok = len(rec) == len(steps); ver = "lifecycle"
    elif case.get("diagnostic"):
        ok = len(rec) == len(steps); ver = "diagnostic"
    elif case.get("extras_syntax"):
        ok = len(rec) == len(steps) and all(r["exit"] == 0 for r in rec); ver = "syntax"
    elif case.get("addon"):
        ok = len(rec) == len(steps) and all(r["exit"] == 0 for r in rec) and vr is not None and case["verify_expect"] in vr["output"]; ver = "addon"
    else:
        ok = len(rec) == len(steps) and all(r["exit"] == 0 for r in rec) and ver == os.environ.get("EXPECT_VERSION", "0.1.10") and conv is not None and exp in conv["output"]
    extra_info = None
    if case["route"] == "docker" and shutil.which("docker"):
        q = subprocess.run(["docker", "image", "ls", "markitdown:latest", "--format", "{{.Size}}"], capture_output=True, text=True); extra_info = {"docker_image_size": q.stdout.strip()}
    results.append({"id": case["id"], "os": case["os"], "route": case["route"], "shell": case["shell"], "extras_id": case["extras_id"], "extras": case["extras"], "status": ("recorded" if (case.get("diagnostic") or case.get("lifecycle")) and ok else "pass" if ok else "fail"), "version": ver, "seconds": round(time.time() - t0, 1), "steps": rec, "fresh_terminal": fresh,
                    "extra_info": extra_info, "failed_step": next((r["id"] for r in rec if r["exit"] != 0), None if len(rec) == len(steps) else "incomplete"), "python": subprocess.run([sys.executable, "--version"], capture_output=True, text=True).stdout.strip(), "date": time.strftime("%Y-%m-%d")})
    print(case["id"], results[-1]["status"], ver, results[-1]["failed_step"] or "", flush=True)
(out / f"{osn}-{route}.json").write_text(json.dumps(results, indent=1, ensure_ascii=False), encoding="utf-8")
