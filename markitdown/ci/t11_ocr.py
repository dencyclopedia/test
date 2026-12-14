#!/usr/bin/env python3
"""T11: OCR routes on generated scans with known text. Routes: plain MarkItDown; markitdown-ocr with local vision models (Ollama); OCRmyPDF/Tesseract then MarkItDown.
usage: t11_ocr.py <models comma separated> -> results/t11/ocr-results.json, t11.log, corpus (small), outputs/*.md"""
import io, json, os, random, subprocess, sys, time, platform, shutil, importlib.metadata as m
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from rapidfuzz.distance import Levenshtein
from openai import OpenAI
from markitdown import MarkItDown
R = Path("results/t11"); (R / "outputs").mkdir(parents=True, exist_ok=True); (R / "corpus").mkdir(exist_ok=True); log = open(R / "t11.log", "w", encoding="utf-8")
def say(s): print(s, flush=True); log.write(s + "\n"); log.flush()
random.seed(7)
TEXTS = {
 "en": "Field Station Alpha reported steady rainfall across the three sites during spring. Sensors logged readings every ten minutes and the data were averaged per day. Two stations need new batteries before the summer survey begins.",
 "es": "La estación Alfa registró lluvias constantes en los tres sitios durante la primavera. Los sensores midieron cada diez minutos y los datos se promediaron por día. Dos estaciones necesitan baterías nuevas antes del estudio de verano.",
 "de": "Die Station Alpha meldete im Frühling gleichmäßigen Regen an allen drei Standorten. Die Sensoren zeichneten alle zehn Minuten Messwerte auf, und die Daten wurden täglich gemittelt. Zwei Stationen brauchen neue Batterien.",
 "ru": "Станция Альфа сообщила о ровных дождях на трёх участках весной. Датчики записывали показания каждые десять минут, а данные усреднялись по дням. Двум станциям нужны новые батареи до летнего обследования.",
 "zh": "阿尔法观测站报告春季三个站点降雨稳定。传感器每十分钟记录一次读数，数据按天平均。两个站点在夏季调查开始前需要更换电池。",
}
FONTS = {"latin": ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"], "zh": ["/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc"]}
def font(lang, size):
    for p in FONTS["zh" if lang == "zh" else "latin"]:
        if Path(p).exists(): return ImageFont.truetype(p, size)
    return ImageFont.load_default()
def wrap(draw, text, f, width):
    lines, cur = [], ""
    units = list(text) if any(ord(c) > 0x2E80 for c in text) else text.split(" ")
    sep = "" if units and len(units[0]) == 1 and any(ord(c) > 0x2E80 for c in text) else " "
    for u in units:
        t = (cur + sep + u) if cur else u
        if draw.textlength(t, font=f) <= width: cur = t
        else: lines.append(cur); cur = u
    if cur: lines.append(cur)
    return lines
def page_image(lang, dpi=300, photo=False, table=False):
    scale = dpi / 150; W, H = int(1240 * scale), int(1754 * scale); img = Image.new("L", (W, H), 255); d = ImageDraw.Draw(img); f = font(lang, int(34 * scale)); y = int(120 * scale)
    d.text((int(100 * scale), y), {"zh": "试点报告", "ru": "Пилотный отчёт"}.get(lang, "Pilot Report"), font=font(lang, int(52 * scale)), fill=0); y += int(110 * scale)
    if table:
        for r in (("Station", "Rainfall", "Uptime"), ("Alpha", "412.5", "99.2"), ("Bravo", "388.0", "97.8"), ("Charlie", "451.3", "99.9")):
            for j, v in enumerate(r): d.text((int(100 * scale) + j * int(330 * scale), y), v, font=f, fill=0)
            y += int(60 * scale)
        gt = "Station Rainfall Uptime Alpha 412.5 99.2 Bravo 388.0 97.8 Charlie 451.3 99.9"
    else:
        for ln in wrap(d, TEXTS[lang], f, W - int(200 * scale)): d.text((int(100 * scale), y), ln, font=f, fill=0); y += int(52 * scale)
        gt = TEXTS[lang]
    if photo:
        img = img.rotate(2.5, expand=False, fillcolor=235, resample=Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.1))
        px = img.load()
        for _ in range(int(W * H * 0.02)): px[random.randrange(W), random.randrange(H)] = random.randint(120, 255)
    return img, gt
def to_pdf(img, path, dpi): img.convert("RGB").save(path, "PDF", resolution=dpi)
files = {}  # name -> (path, ground truth, language)
for lang in TEXTS:
    img, gt = page_image(lang, 300); p = R / "corpus" / f"scan-{lang}-300dpi.pdf"; to_pdf(img, p, 300); files[p.name] = (p, gt, lang)
img, gt = page_image("en", 100); p = R / "corpus" / "scan-en-100dpi.pdf"; to_pdf(img, p, 100); files[p.name] = (p, gt, "en")
img, gt = page_image("en", 200, photo=True); p = R / "corpus" / "photo-en.pdf"; to_pdf(img, p, 200); files[p.name] = (p, gt, "en")
img, gt = page_image("en", 300, table=True); p = R / "corpus" / "scan-table-300dpi.pdf"; to_pdf(img, p, 300); files[p.name] = (p, gt, "en")
# mixed: page 1 real text, page 2 a scan
mixed = R / "corpus" / "mixed.pdf"; cv = canvas.Canvas(str(mixed), pagesize=A4); cv.setFont("Helvetica", 12); cv.drawString(60, 780, "Page one has real text that needs no OCR."); cv.showPage()
im2, gt2 = page_image("en", 150); tmp = R / "corpus" / "_p2.png"; im2.save(tmp); cv.drawImage(str(tmp), 0, 0, width=A4[0], height=A4[1]); cv.showPage(); cv.save(); tmp.unlink()
files["mixed.pdf"] = (mixed, "Page one has real text that needs no OCR. " + gt2, "en")
def norm(s): return " ".join(s.lower().replace("*[image ocr]*", " ").replace("[end ocr]", " ").replace("#", " ").replace("|", " ").replace("-", " ").split())
def cer(gt, out):
    a, b = norm(gt).replace(" ", ""), norm(out).replace(" ", "")
    return round(Levenshtein.distance(a, b) / max(1, len(a)), 3), len(b)
rows = []
def record(route, name, text, secs, err="", pages=1):
    gt = files[name][1]; c, n = cer(gt, text) if text.strip() else (1.0, 0)
    pipe = "yes" if text.count("| ---") else "no"
    (R / "outputs" / f"{route.replace(' ', '-').replace(':', '')}__{name}.md").write_text(text if not err else err, encoding="utf-8")
    r = {"route": route, "file": name, "language": files[name][2], "cer": c, "output_characters": n, "seconds_per_page": round(secs / pages, 1), "table_pipes": pipe, "error": err[:200], "sample": text.strip()[:240].replace("\n", " ")}
    rows.append(r); say(f"{route} | {name} | CER {c} | {r['seconds_per_page']} s | {err[:80] or r['sample'][:70]!r}")
# route 0: plain
md0 = MarkItDown()
for name, (p, gt, lang) in files.items():
    t = time.time(); txt = md0.convert(str(p)).markdown; record("plain MarkItDown", name, txt, time.time() - t, pages=2 if name == "mixed.pdf" else 1)
# route 3: OCRmyPDF + Tesseract
langs = {"en": "eng", "es": "spa", "de": "deu", "ru": "rus", "zh": "chi_sim"}
for name, (p, gt, lang) in files.items():
    out = R / "corpus" / f"ocr-{name}"; t = time.time()
    proc = subprocess.run(["ocrmypdf", "--force-ocr", "-l", langs[lang], "--output-type", "pdf", str(p), str(out)], capture_output=True, text=True)
    if proc.returncode: record("OCRmyPDF + Tesseract, then MarkItDown", name, "", time.time() - t, err=(proc.stderr.strip().splitlines() or ["ocrmypdf failed"])[-1]); continue
    ocr_secs = time.time() - t; txt = md0.convert(str(out)).markdown; record("OCRmyPDF + Tesseract, then MarkItDown", name, txt, ocr_secs + 0.3, pages=2 if name == "mixed.pdf" else 1)
# routes 1/2: plugin with local vision models
for model in sys.argv[1].split(","):
    client = OpenAI(base_url="http://localhost:11434/v1", api_key="ollama", timeout=1200)
    mdo = MarkItDown(enable_plugins=True, llm_client=client, llm_model=model)
    for name, (p, gt, lang) in files.items():
        if lang not in ("en", "es", "zh") and name != "scan-de-300dpi.pdf": continue
        t = time.time(); err = ""; txt = ""
        try: txt = mdo.convert(str(p)).markdown
        except Exception as e:
            att = getattr(e, "attempts", None); err = (f"{type(att[0].exc_info[1]).__name__}: {att[0].exc_info[1]}" if att else f"{type(e).__name__}: {e}")
        record(f"markitdown-ocr plugin + {model}", name, txt, time.time() - t, err=err, pages=2 if name == "mixed.pdf" else 1)
# silent skip trap: plugin enabled, no client
t = time.time(); txt = MarkItDown(enable_plugins=True).convert(str(files["scan-en-300dpi.pdf"][0])).markdown; record("markitdown-ocr plugin without an LLM client", "scan-en-300dpi.pdf", txt, time.time() - t)
lp = subprocess.run(["markitdown", "--list-plugins"], capture_output=True, text=True); say("list-plugins: " + (lp.stdout + lp.stderr).strip()[:200])
json.dump({"date": time.strftime("%Y-%m-%d"), "machine": platform.platform(), "markitdown": m.version("markitdown"), "markitdown_ocr": m.version("markitdown-ocr"), "tesseract": subprocess.run(["tesseract", "--version"], capture_output=True, text=True).stdout.splitlines()[0], "ocrmypdf": subprocess.run(["ocrmypdf", "--version"], capture_output=True, text=True).stdout.strip(), "models": sys.argv[1].split(","), "list_plugins": (lp.stdout + lp.stderr).strip()[:300], "rows": rows, "ground_truth": {k: v[1] for k, v in files.items()}}, open(R / "ocr-results.json", "w"), indent=1, ensure_ascii=False)
