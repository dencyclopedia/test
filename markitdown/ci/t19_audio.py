#!/usr/bin/env python3
"""T19: audio and YouTube. usage: t19_audio.py <label> <phase: base|clips|youtube> [--no-ffmpeg]
Phase base: test.wav/mp3/m4a through the module with/without ffmpeg on PATH (all OS). Phase clips (Linux): generated speech, silence, tone, long clip, Spanish.
Phase youtube (Linux): a few video URLs from a data-centre address. Output: results/<label>/t19-<phase>[-noffmpeg].json + .log
"""
import json, os, shutil, subprocess, sys, tempfile, time, wave, struct, math, platform, re
from pathlib import Path
label, phase = sys.argv[1], sys.argv[2]; noff = "--no-ffmpeg" in sys.argv
out = Path("results") / label; out.mkdir(parents=True, exist_ok=True)
tag = f"{phase}{'-noffmpeg' if noff else ''}"; rows = []; log = open(out / f"t19-{tag}.log", "w", encoding="utf-8")
def say(s): print(s); log.write(s + "\n"); log.flush()
env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONUTF8="1")
if noff:  # PATH without any directory-level ffmpeg/ffprobe: a farm of symlinks (POSIX) or filtered dirs (Windows)
    names = {"ffmpeg", "ffprobe", "avconv", "avprobe", "ffmpeg.exe", "ffprobe.exe"}
    if os.name == "nt":
        env["PATH"] = os.pathsep.join(d for d in env["PATH"].split(os.pathsep) if not any((Path(d) / n).exists() for n in names))
    else:
        farm = Path(tempfile.mkdtemp(prefix="pathfarm-"))
        for d in env["PATH"].split(os.pathsep):
            p = Path(d)
            if not p.is_dir(): continue
            for f in p.iterdir():
                if f.name in names or (farm / f.name).exists(): continue
                try: (farm / f.name).symlink_to(f)
                except OSError: pass
        env["PATH"] = str(farm)
have = shutil.which("ffmpeg", path=env["PATH"]); say(f"phase {phase} no_ffmpeg={noff} ffmpeg_on_path={have}")
def conv(path, code=None, timeout=240, language=None, label_=None):
    t = time.time()
    if language:
        c = f'from markitdown import MarkItDown; r=MarkItDown().convert(r"{path}", language="{language}"); print(r.markdown)'
        cmd = [sys.executable, "-c", c]
    else: cmd = [sys.executable, "-m", "markitdown", str(path)]
    try: p = subprocess.run(cmd, capture_output=True, text=True, env=env, timeout=timeout, encoding="utf-8", errors="replace"); o, e, c_ = p.stdout, p.stderr, p.returncode
    except subprocess.TimeoutExpired: o, e, c_ = "", "timeout", -1
    return dict(file=str(Path(path).name), exit=c_, seconds=round(time.time() - t, 1), chars=len(o), has_transcript=bool(re.search(r'(?im)^#+\s*transcript', o)), first_heading=next((l for l in o.splitlines() if l.startswith('#')), '')[:100], stdout=o.strip()[:600], stderr=[l for l in e.strip().splitlines() if l.strip() and "SyntaxWarning" not in l and "re.match" not in l and "elif re" not in l][-6:])
def wer(ref, hyp):
    r, h = re.findall(r"\w+", ref.lower()), re.findall(r"\w+", hyp.lower())
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = d[j]; d[j] = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1])); prev = cur
    return round(d[len(h)] / max(1, len(r)), 3)
corpus = Path("corpus/synthetic")
if phase == "base":
    for f in ("test.wav", "test.mp3", "test.m4a"):
        r = conv(corpus / f); r["transcript_ok"] = "12345" in r["stdout"]; rows.append(r); say(f"{f}: exit {r['exit']} ok={r['transcript_ok']} {r['stderr'][-1:] }")
elif phase == "clips":
    d = Path(tempfile.mkdtemp()); texts = {
        "en-short": ("en-US", "The quick brown fox jumps over the lazy dog. This is a test of speech transcription for the guide."),
        "es-short": ("es-ES", "Buenos días, esto es una prueba de transcripción de voz para la guía."),
    }
    para = "Markdown is a lightweight markup language that is easy to read and easy to write. It is widely used for documentation, notes and messages on the web. "
    texts["en-long"] = ("en-US", para * 8)
    for k, (lang, t) in texts.items():
        voice = {"en-US": "en-us", "es-ES": "es"}[lang]; w = d / f"{k}.wav"
        subprocess.run(["espeak-ng", "-v", voice, "-s", "150", "-w", str(w), t], check=True)
        dur = wave.open(str(w)).getnframes() / wave.open(str(w)).getframerate()
        for ext in ("wav", "mp3"):
            f = w if ext == "wav" else d / f"{k}.mp3"
            if ext == "mp3":
                if subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(w), str(f)]).returncode: continue
            r = conv(f, language=lang); r.update(clip=k, language=lang, format=ext, duration_s=round(dur, 1), reference=t, wer=wer(t, r["stdout"]) if r["exit"] == 0 else None); rows.append(r); say(f"{k}.{ext} ({dur:.0f}s): exit {r['exit']} wer={r['wer']} {r['stdout'][:70]!r}")
    # silence and a tone
    for k, fn in (("silence-5s", lambda i: 0), ("tone-5s", lambda i: int(12000 * math.sin(2 * math.pi * 440 * i / 16000)))):
        f = d / f"{k}.wav"; w = wave.open(str(f), "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
        w.writeframes(b"".join(struct.pack("<h", fn(i)) for i in range(16000 * 5))); w.close()
        r = conv(f); r.update(clip=k, format="wav", duration_s=5, reference=""); rows.append(r); say(f"{k}: exit {r['exit']} stdout={r['stdout'][:60]!r} stderr={r['stderr'][-1:]}")
elif phase == "youtube":
    urls = {"short-video-with-captions": "https://www.youtube.com/watch?v=jNQXAC9IVRw", "popular-music-video": "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "short-url": "https://youtu.be/jNQXAC9IVRw", "nonexistent-id": "https://www.youtube.com/watch?v=aaaaaaaaaaa", "playlist-url": "https://www.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI", "shorts-url": "https://www.youtube.com/shorts/jNQXAC9IVRw", "language-es": "https://www.youtube.com/watch?v=jNQXAC9IVRw"}
    for k, u in urls.items():
        if k == "language-es":
            c = f'from markitdown import MarkItDown; print(MarkItDown().convert("{u}", youtube_transcript_languages=["es"]).markdown)'
            t = time.time(); p = subprocess.run([sys.executable, "-c", c], capture_output=True, text=True, env=env, timeout=120, encoding="utf-8", errors="replace")
            r = dict(file=k, exit=p.returncode, seconds=round(time.time() - t, 1), chars=len(p.stdout), has_transcript=bool(re.search(r'(?im)^#+\s*transcript', p.stdout)), first_heading=next((l for l in p.stdout.splitlines() if l.startswith('#')), '')[:100], stdout=p.stdout.strip()[:600], stderr=[l for l in p.stderr.strip().splitlines() if l.strip()][-4:])
        else: r = conv(u, timeout=120); r["file"] = k
        r["url"] = u; rows.append(r); say(f"{k}: exit {r['exit']} {r['stdout'][:90]!r} {r['stderr'][-1:]}")
json.dump(dict(label=label, phase=phase, no_ffmpeg=noff, date=time.strftime("%Y-%m-%d"), python=platform.python_version(), platform=platform.platform(), ffmpeg=have, rows=rows), open(out / f"t19-{tag}.json", "w"), indent=1, ensure_ascii=False)
