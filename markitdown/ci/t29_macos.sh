#!/bin/bash
# T29: macOS-specific checks for the install page. Writes results/<label>/t29.log with "### name [shell]" / "[exit n]" sections.
LABEL="${1:-mac}"; OUT="results/$LABEL"; mkdir -p "$OUT"; LOG="$OUT/t29.log"; W="$PWD"
S="$W/corpus/synthetic"
run() { # name shell command
  local name="$1" sh="$2" cmd="$3"; local o
  o=$($sh -c "$cmd" 2>&1); local c=$?
  printf '### %s [%s]\n$ %s\n%s\n[exit %s]\n\n' "$name" "$sh" "$cmd" "$o" "$c" >> "$LOG"
}
echo "date: $(date +%F)" > "$LOG"; echo "label: $LABEL" >> "$LOG"; echo >> "$LOG"
run os bash 'sw_vers; uname -m; sysctl -n machdep.cpu.brand_string; sysctl -n sysctl.proc_translated 2>/dev/null || true'
# which pythons exist
run pythons bash 'which -a python3 python pip pip3 2>&1; echo ---; for p in /usr/bin/python3 /opt/homebrew/bin/python3 /usr/local/bin/python3; do [ -x $p ] && echo "$p -> $($p --version 2>&1)"; done; ls /Library/Developer/CommandLineTools/usr/bin/python3 2>&1; xcode-select -p'
run apple-python-version bash '/usr/bin/python3 --version; /usr/bin/python3 -c "import sys;print(sys.executable, sys.version_info[:3])"'
# pip into Apple CLT python: where does the script go, is it on PATH
run apple-python-pip-user bash '/usr/bin/python3 -m pip install --user "markitdown" 2>&1 | tail -6; echo ---; ls ~/Library/Python/*/bin 2>&1 | head; echo PATH=$PATH | tr ":" "\n" | grep -c "Library/Python"; markitdown --version 2>&1 | head -2'
run apple-python-pip-venv bash '/usr/bin/python3 -m venv av && av/bin/pip install "markitdown" 2>&1 | tail -3; av/bin/markitdown --version'
# homebrew python: externally-managed-environment
run brew-version bash 'brew --version; brew --prefix'
run brew-python-install bash 'brew install python@3.13 2>&1 | tail -3; $(brew --prefix)/bin/python3.13 --version'
run brew-python-global-pip bash 'PY=$(brew --prefix)/bin/python3.13; $PY -m pip install markitdown 2>&1 | head -12'
run brew-python-venv bash 'PY=$(brew --prefix)/bin/python3.13; $PY -m venv bv && source bv/bin/activate && pip install "markitdown[all]" 2>&1 | tail -2; markitdown --version'
# zsh brackets
run zsh-unquoted zsh 'source bv/bin/activate; pip install --dry-run markitdown[all] 2>&1 | head -3'
run zsh-quoted zsh 'source bv/bin/activate; pip install --dry-run "markitdown[all]" 2>&1 | tail -2'
run zsh-escaped zsh 'source bv/bin/activate; pip install --dry-run markitdown\[all\] 2>&1 | tail -2'
# route A: uv standalone installer, and uv via brew
run uv-standalone bash 'curl -LsSf https://astral.sh/uv/install.sh | sh 2>&1 | tail -6; export PATH="$HOME/.local/bin:$PATH"; uv --version; uv tool install "markitdown[all]" 2>&1 | tail -4; markitdown --version'
run uv-python-private bash 'export PATH="$HOME/.local/bin:$PATH"; uv python list --only-installed 2>&1 | head -5; uv tool list; ls ~/.local/share/uv/tools/markitdown/bin | head -3; ~/.local/share/uv/tools/markitdown/bin/python --version'
run brew-uv bash 'brew info uv 2>&1 | head -2'
run brew-pipx bash 'brew install pipx 2>&1 | tail -2; pipx ensurepath 2>&1 | tail -3; pipx install "markitdown[all]" 2>&1 | tail -3; ~/.local/bin/markitdown --version'
# ffmpeg / exiftool
run audio-without-ffmpeg bash 'source bv/bin/activate; for f in test.wav test.mp3 test.m4a; do echo "== $f"; markitdown "'$S'/$f" 2>&1 | tail -3; done'
run brew-ffmpeg-exiftool bash 'brew install ffmpeg exiftool 2>&1 | tail -3; ffmpeg -version | head -1; exiftool -ver'
run audio-with-ffmpeg bash 'source bv/bin/activate; for f in test.wav test.mp3 test.m4a; do echo "== $f"; markitdown "'$S'/$f" 2>&1 | tail -3; done'
run exif-with-exiftool bash 'source bv/bin/activate; markitdown "'$S'/photo-exif.jpg" 2>&1 | head -8'
# wheels on this architecture
run wheels-only bash 'python3 -m venv wv && wv/bin/pip install --only-binary=:all: "markitdown[all]" 2>&1 | tail -2; wv/bin/markitdown --version; wv/bin/pip list 2>/dev/null | grep -i "onnxruntime\|numpy\|cryptography\|pillow\|pypdfium"'
run install-time bash 'python3 -m venv tv && /usr/bin/time -p tv/bin/pip install "markitdown[all]" 2>&1 | tail -4; du -sk tv/lib | cut -f1'
# folder with spaces and non-ASCII names; -o output
run spaces-output bash 'source bv/bin/activate; mkdir -p "my files"; cp "'$S'/report.docx" "my files/my report 東京.docx"; markitdown "my files/my report 東京.docx" -o "my files/out.md" && head -3 "my files/out.md"; file "my files/out.md"'
# upgrade and uninstall of the Apple-python user install
run apple-python-uninstall bash '/usr/bin/python3 -m pip uninstall -y markitdown 2>&1 | tail -2; ls ~/Library/Python/*/bin 2>&1 | head -3'
# permission prompt: reading Desktop/Documents from a CI shell (no GUI prompt possible)
run protected-folder bash 'ls ~/Desktop 2>&1 | head -2; ls ~/Documents 2>&1 | head -2; echo "tcc: no interactive prompt on a runner"'
