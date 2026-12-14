#!/usr/bin/env bash
# T02 (non-Linux-lab part): shell quoting of extras, activation, PATH and pip --user behaviour, per runner OS.
set +e
L="results/$LABEL/routes.log"; mkdir -p "results/$LABEL"
run() { echo "\$ $*" >> "$L"; ( eval "$*" ) >> "$L" 2>&1; echo "[exit $?]" >> "$L"; echo >> "$L"; }
echo "uname: $(uname -a)" >> "$L"; python --version >> "$L" 2>&1; pip --version >> "$L" 2>&1; uv --version >> "$L" 2>&1
python -m venv venv1
case "$RUNNER_OS" in Windows) ACT="venv1/Scripts/activate"; PYV="venv1/Scripts/python";; *) ACT="venv1/bin/activate"; PYV="venv1/bin/python";; esac
run "$PYV -m pip install --dry-run markitdown[all] | tail -2"
run "$PYV -m pip install --dry-run 'markitdown[all]' | tail -2"
if [ "$RUNNER_OS" = "macOS" ] || [ "$RUNNER_OS" = "Linux" ]; then
  [ "$RUNNER_OS" = "Linux" ] && sudo apt-get install -y -qq zsh fish >/dev/null 2>&1
  for sh in zsh fish; do
    if command -v $sh >/dev/null; then
      run "$sh --version"
      run "$sh -c '$PYV -m pip install --dry-run markitdown[all]' 2>&1 | tail -3"
      run "$sh -c '$PYV -m pip install --dry-run \"markitdown[all]\"' 2>&1 | tail -2"
      run "$sh -c '$PYV -m pip install --dry-run markitdown\\[all\\]' 2>&1 | tail -2"
    fi
  done
fi
# pip --user: is the script directory on PATH?
run "python -m pip install --user --no-cache-dir markitdown 2>&1 | grep -iE 'WARNING|Successfully|ERROR' | cut -c1-300"
run "python -c 'import site,sysconfig;print(site.getuserbase());print(sysconfig.get_path(\"scripts\",\"nt_user\" if __import__(\"os\").name==\"nt\" else \"posix_user\"))'"
run "command -v markitdown || where markitdown || echo 'markitdown not on PATH in this shell'"
run "python -m markitdown --version"
# uv routes on this OS (current uv)
run "uv tool install 'markitdown[all]' 2>&1 | tail -3"
run "uvx --from 'markitdown[all]' markitdown --version 2>&1 | tail -2"
# pipx
run "python -m pip install -q pipx && python -m pipx install 'markitdown[all]' 2>&1 | tail -3"
# Python 3.9 placeholder is covered in the docker job of the pilot (python39.log); upgrade/uninstall:
run "$PYV -m pip install -q 'markitdown==0.1.8' && $PYV -m markitdown --version && $PYV -m pip install -U markitdown | tail -1 && $PYV -m markitdown --version && $PYV -m pip uninstall -y markitdown | tail -1"
cat "$L" | cut -c1-300
