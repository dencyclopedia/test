#!/bin/bash
# T31 (Linux/macOS): reproduce "command not found" causes and the exact messages in bash, zsh and fish.
LABEL="${1:-x}"; OUT="results/$LABEL"; mkdir -p "$OUT"; LOG="$OUT/t31.log"
PYDIR="$(dirname "$(command -v python3)")"; CLEAN="$PYDIR:/usr/bin:/bin:/usr/sbin:/sbin"
run() { local name="$1" sh="$2" cmd="$3"; local o; o=$(env -i HOME="$HOME" PATH="$CLEAN" TERM=dumb $sh -c "$cmd" 2>&1); local c=$?; printf '### %s [%s]\n$ %s\n%s\n[exit %s]\n\n' "$name" "$sh" "$cmd" "$(printf '%s' "$o" | grep -v 'SyntaxWarning\|re.match\|elif re.match' | tail -${4:-12})" "$c" >> "$LOG"; }
echo "date: $(date +%F)" > "$LOG"; echo "label: $LABEL" >> "$LOG"; echo "user: $(id -un) uid=$(id -u)" >> "$LOG"; echo >> "$LOG"
if [ "$(uname)" = Linux ]; then sudo apt-get install -y -qq zsh fish >/dev/null 2>&1; else brew install fish >/dev/null 2>&1; fi
run python bash 'python3 --version; command -v python3; echo "$PATH" | tr ":" "\n" | head -8'
run user-install bash 'python3 -m pip install --user markitdown 2>&1 | grep -i "warning\|Successfully installed" | cut -c1-300'
run where-installed bash 'python3 -m pip show -f markitdown | grep -i "^Version\|^Location\|bin/markitdown\|Scripts/markitdown"; python3 -c "import sysconfig;print(sysconfig.get_path(\"scripts\",\"posix_user\"))"'
run not-found-bash bash 'markitdown --version; echo; type markitdown'
run not-found-zsh zsh 'markitdown --version'
run not-found-fish fish 'markitdown --version'
run python-m bash 'python3 -m markitdown --version'
run python-m-convert bash 'python3 -m markitdown corpus/synthetic/csv-semicolon.csv | head -4' 
run fix-path bash 'python3 -m site --user-base; export PATH="$(python3 -m site --user-base)/bin:$PATH"; markitdown --version; command -v markitdown; markitdown corpus/synthetic/csv-semicolon.csv | head -4'
run venv-not-active bash 'python3 -m venv v >/dev/null && v/bin/pip install -q markitdown 2>&1 | tail -1; markitdown --version; echo "--- by path:"; v/bin/markitdown --version; echo "--- active:"; . v/bin/activate; markitdown --version; command -v markitdown'
run pip-python-mismatch bash 'v/bin/pip --version; python3 -m pip --version; command -v pip pip3'
run python39 bash 'true'
