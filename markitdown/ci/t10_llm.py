#!/usr/bin/env python3
"""T10: image descriptions through two local vision models served by Ollama's OpenAI-compatible endpoint. No keys, no hosted services.
usage: t10_llm.py <model1,model2>   -> results/t10/llm-providers.json + .log"""
import json, sys, time, platform, subprocess, importlib.metadata as m
from pathlib import Path
from openai import OpenAI
from markitdown import MarkItDown
out = Path("results/t10"); out.mkdir(parents=True, exist_ok=True); rows = []
models = sys.argv[1].split(","); corpus = Path("corpus/synthetic"); log = open(out / "t10.log", "w", encoding="utf-8")
def say(s): print(s, flush=True); log.write(s + "\n"); log.flush()
base = "http://localhost:11434/v1"
def run(case, model, path, client=None, prompt=None, kwargs=None):
    client = client or OpenAI(base_url=base, api_key="ollama", timeout=900)
    md = MarkItDown(llm_client=client, llm_model=model, **({"llm_prompt": prompt} if prompt else {}))
    t = time.time(); err = ""; text = ""
    try: text = md.convert(str(path)).markdown
    except Exception as e:
        att = getattr(e, "attempts", None); err = (f"{type(att[0].exc_info[1]).__name__}: {att[0].exc_info[1]}" if att else f"{type(e).__name__}: {e}")[:400]
    dt = round(time.time() - t, 1)
    r = {"model": model, "case": case, "file": Path(path).name, "prompt": prompt or "(default)", "seconds": dt, "worked": bool(text.strip()) and not err, "output": text.strip()[:900], "error": err}
    rows.append(r); say(f"{model} | {case} | {Path(path).name} | {dt}s | worked={r['worked']} | {(err or text.strip())[:120]!r}")
for model in models:
    run("default prompt", model, corpus / "chart.png")
    run("default prompt", model, corpus / "photo-exif.jpg")
    run("default prompt", model, corpus / "scan-page.png")
    run("custom prompt", model, corpus / "chart.png", prompt="Describe the image in one short sentence for a screen reader.")
    run("Spanish prompt", model, corpus / "chart.png", prompt="Describe esta imagen en español en una frase.")
    run("pptx with a picture", model, corpus / "pptx-nested-hidden-picture.pptx")
# failure modes with the first model
m0 = models[0]
run("wrong model name", "no-such-model", corpus / "chart.png")
run("nothing listening", m0, corpus / "chart.png", client=OpenAI(base_url="http://localhost:9/v1", api_key="x", timeout=20, max_retries=0))
run("timeout of 1 ms", m0, corpus / "chart.png", client=OpenAI(base_url=base, api_key="ollama", timeout=0.001, max_retries=0))
json.dump({"date": time.strftime("%Y-%m-%d"), "machine": platform.platform(), "markitdown": m.version("markitdown"), "openai": m.version("openai"), "ollama": subprocess.run(["ollama", "--version"], capture_output=True, text=True).stdout.strip() + subprocess.run(["ollama", "--version"], capture_output=True, text=True).stderr.strip(), "models": models, "rows": rows}, open(out / "llm-providers.json", "w"), indent=1, ensure_ascii=False)
