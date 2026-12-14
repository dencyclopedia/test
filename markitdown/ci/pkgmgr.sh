#!/usr/bin/env bash
# Which package managers offer something called markitdown? Run on each OS; every command's output is kept.
set +e; mkdir -p results; L="results/pkgmgr-$1.log"; : > "$L"
run() { echo "### $*" >> "$L"; ( eval "$*" ) >> "$L" 2>&1; echo "[exit $?]" >> "$L"; echo >> "$L"; }
echo "date: $(date -u +%F)" >> "$L"
case "$1" in
  windows)
    run "winget --version"; run "winget search markitdown --accept-source-agreements"; run "winget search \"mark it down\" --accept-source-agreements"
    run "choco --version"; run "choco search markitdown"
    run "scoop --version" ;;
  macos)
    run "brew --version"; run "brew search markitdown"; run "brew info markitdown"; run "brew search --casks markitdown" ;;
  linux)
    run "snap --version"; run "snap info markitdown"; run "snap find markitdown"; run "apt-cache search markitdown"; run "apt-cache policy python3-markitdown" ;;
esac
run "conda --version"; run "conda search -c conda-forge markitdown"; run "conda search -c defaults markitdown"; run "conda search -c anaconda markitdown"
run "python -m pip index versions markitdown"
case "$1" in
  windows) run "py -0p"; run "where python"; run "python --version" ;;
  *) run "which -a python3"; run "python3 --version" ;;
esac
cat "$L" | cut -c1-200
