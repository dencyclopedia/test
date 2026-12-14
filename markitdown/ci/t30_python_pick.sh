#!/bin/bash
# T30: which Python do uv and pipx pick when several are installed (no setup-python), and what fixes it. Also Intel macOS + Python 3.14.
LABEL="${1:-x}"; OUT="results/$LABEL"; mkdir -p "$OUT"; LOG="$OUT/t30.log"
run() { local name="$1" cmd="$2"; local o; o=$(bash -c "$cmd" 2>&1); local c=$?; printf '### %s\n$ %s\n%s\n[exit %s]\n\n' "$name" "$cmd" "$(printf '%s' "$o" | grep -v 'SyntaxWarning\|re.match\|elif re.match' | tail -${3:-14})" "$c" >> "$LOG"; }
echo "date: $(date +%F)" > "$LOG"; echo "label: $LABEL" >> "$LOG"; echo >> "$LOG"
export PATH="$HOME/.local/bin:$PATH"
PY=python3; command -v python3 >/dev/null || PY=python
run os "uname -sm; $PY --version; which -a $PY | head -5"
run uv-version "uv --version"
run uv-pythons "uv python list --only-installed 2>&1 | head -8"
run uv-default "uv tool install \"markitdown[all]\" 2>&1 | tail -4; markitdown --version; ls \$(uv tool dir)/markitdown/bin/python* | head -1; \$(uv tool dir)/markitdown/bin/python --version; uv tool uninstall markitdown"
run uv-python313 "uv tool install --python 3.13 \"markitdown[all]\" 2>&1 | tail -3; markitdown --version; \$(uv tool dir)/markitdown/bin/python --version; uv tool uninstall markitdown"
run uvx-default "uvx --from \"markitdown[all]\" markitdown --version 2>&1 | tail -3"
run uvx-python313 "uvx --python 3.13 --from \"markitdown[all]\" markitdown --version 2>&1 | tail -3"
run uvx-python313-convert "uvx --python 3.13 --from \"markitdown[all]\" markitdown corpus/synthetic/report.docx 2>&1 | head -3"
run pip-default-python "$PY -m venv dv && (dv/bin/pip install \"markitdown[all]\" || dv/Scripts/pip install \"markitdown[all]\") 2>&1 | tail -2; (dv/bin/markitdown --version || dv/Scripts/markitdown --version) 2>&1 | tail -1"
run pip-why-0.0.2 "$PY -m venv wv && (wv/bin/pip install --dry-run \"markitdown[all]==0.1.10\" || wv/Scripts/pip install --dry-run \"markitdown[all]==0.1.10\") 2>&1 | tail -12" 14
run pip-why-0.0.2-bare "(wv/bin/pip install --dry-run \"markitdown==0.1.10\" || wv/Scripts/pip install --dry-run \"markitdown==0.1.10\") 2>&1 | tail -10" 12
if command -v pipx >/dev/null; then PIPX=pipx; else $PY -m pip install --user pipx >/dev/null 2>&1; PIPX="$PY -m pipx"; fi
run pipx-install "$PIPX --version; which pipx; $PIPX run --version 2>&1 | head -1"
run pipx-default "$PIPX install \"markitdown[all]\" 2>&1 | tail -4; markitdown --version; $PIPX uninstall markitdown 2>&1 | tail -1"
run pipx-fetch-python313 "$PIPX install --fetch-missing-python --python 3.13 \"markitdown[all]\" 2>&1 | tail -5; markitdown --version; $PIPX uninstall markitdown 2>&1 | tail -1"
run pipx-python-path "for p in python3.13 python3.12; do command -v \$p && $PIPX install --python \$p \"markitdown[all]\" 2>&1 | tail -3 && markitdown --version && break; done; $PIPX uninstall markitdown 2>&1 | tail -1"

run pip-resolver-detail "wv/bin/pip install --dry-run -v \"markitdown[all]\" 2>&1 | grep -i \"skipping\|incompatible\|no matching\|looking at\|Ignored\|ERROR\" | head -14 || true" 16
run pip-pyver "wv/bin/python --version; wv/bin/pip debug 2>/dev/null | grep -i \"compatible tags\" -A3 | head -6"
