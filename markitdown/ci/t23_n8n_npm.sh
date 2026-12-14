#!/bin/bash
# T23: n8n (npm install, not Docker: the current n8n image has no package manager to add Python to) with MarkItDown reached through the Execute Command node.
OUT=results/t23; mkdir -p $OUT; LOG=$OUT/n8n.log; : > $LOG
run() { local name="$1" cmd="$2" n="${3:-25}"; local o t0=$(date +%s); o=$(bash -c "$cmd" 2>&1); local c=$?; printf '### %s\n$ %s\n%s\n[exit %s, %ss]\n\n' "$name" "$cmd" "$(printf '%s' "$o" | tail -n "$n")" "$c" "$(( $(date +%s) - t0 ))" >> $LOG; }
echo "date: $(date +%F)" >> $LOG
python -m venv /tmp/mdv && /tmp/mdv/bin/pip install -q "markitdown[pdf,docx,xlsx,pptx]==${MD_VERSION:-0.1.10}" 2>&1 | tail -1
mkdir -p /tmp/data && cp corpus/synthetic/report.docx /tmp/data/ && sed 's#/opt/mdv#/tmp/mdv#; s#/data/report.docx#/tmp/data/report.docx#' ci/n8n/workflow.json > /tmp/data/workflow.json
run install-n8n "npm install -g n8n@${N8N_TAG:-stable} 2>&1 | tail -3; n8n --version" 8
run import "n8n import:workflow --input=/tmp/data/workflow.json 2>&1 | tail -5" 8
run default-execute-command "n8n execute --id=md1 2>&1 | tail -25" 30
run execute-command-enabled "NODES_EXCLUDE='[]' n8n execute --id=md1 2>&1 | tail -40" 40
