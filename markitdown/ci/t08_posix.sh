#!/usr/bin/env bash
set +e; mkdir -p results/t08; L="results/t08/$1.log"; : > "$L"
[ "$1" = "ubuntu" ] && sudo apt-get install -y -qq zsh fish >/dev/null 2>&1
run() { echo "### $*" >> "$L"; ( eval "$*" ) >> "$L" 2>&1; echo "[exit $?]" >> "$L"; echo >> "$L"; }
run "bash -c 'markitdown --version'"
command -v zsh >/dev/null && run "zsh -c 'markitdown --version'"
command -v fish >/dev/null && run "fish -c 'markitdown --version'"
python -m venv v
run "v/bin/pip install -q 'markitdown==0.1.10' && v/bin/python -c 'import markitdown;print(markitdown.__version__)'"
run "python -c 'import markitdown'"
cat "$L"
