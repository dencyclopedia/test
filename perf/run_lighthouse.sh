#!/usr/bin/env bash
# Lighthouse on the live (old) and upgraded (new) versions of five pages, served with Brotli like Cloudflare does.
# usage: perf/run_lighthouse.sh [runs]   (needs node, google-chrome, npx)
set -uo pipefail
cd "$(dirname "$0")"; RUNS=${1:-3}; OUT=results; mkdir -p $OUT/raw
node serve.js old 8832 & P1=$!; node serve.js new 8831 & P2=$!; sleep 2
BLOCK=(--blocked-url-patterns='*gatekeeperconsent*' --blocked-url-patterns='*ezojs*' --blocked-url-patterns='*ezoic*' --blocked-url-patterns='*googletagmanager*' --blocked-url-patterns='*youtube*' --blocked-url-patterns='*ytimg*' --blocked-url-patterns='*doubleclick*')
for site in old new; do port=$([ $site = old ] && echo 8832 || echo 8831)
 for page in / /install/ /python/ /ocr-online/ /de/; do
  for form in mobile desktop; do
   for i in $(seq 1 $RUNS); do
    f=$OUT/raw/${site}_${form}_$(echo "$page" | tr '/' '_')_$i.json
    extra=(); [ $form = desktop ] && extra=(--preset=desktop)
    npx --yes lighthouse@12.6.1 "http://127.0.0.1:$port$page" --output=json --output-path="$f" --quiet \
      --chrome-flags="--headless=new --no-sandbox" --only-categories=performance "${extra[@]}" "${BLOCK[@]}" >/dev/null 2>&1 || echo "run failed: $f"
   done; done; done; done
kill $P1 $P2 2>/dev/null
python3 summarize.py
