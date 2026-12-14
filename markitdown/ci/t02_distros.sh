#!/bin/bash
# T02 (Linux distributions): the install routes of the Linux page inside clean distribution containers.
# usage: t02_distros.sh  (from the folder that holds corpus/; needs docker) -> results/t02-distros/<image>.log
OUT=$PWD/results/t02-distros; mkdir -p $OUT
cat > /tmp/inner.sh <<'EOF'
#!/bin/bash
export PATH=$HOME/.local/bin:$PATH
run() { echo "### $1"; echo "\$ $2"; bash -c "$2" 2>&1; echo "[exit $?]"; echo; }
if command -v apt-get >/dev/null; then PM=apt; export DEBIAN_FRONTEND=noninteractive; apt-get update -qq >/dev/null; apt-get install -y -qq python3 python3-pip python3-venv curl ca-certificates >/dev/null 2>&1
else PM=dnf; dnf install -y -q python3 python3-pip curl >/dev/null 2>&1; fi
echo "os: $(. /etc/os-release; echo $PRETTY_NAME)"; echo "date: $(date +%F)"; echo
run python "python3 --version; which python3; ls /usr/lib/python3*/EXTERNALLY-MANAGED 2>&1 | head -2"
run pip-system "python3 -m pip install \"markitdown[all]\" 2>&1 | tail -12; echo; command -v markitdown || echo 'markitdown: not on PATH'"
run pip-user "python3 -m pip install --user \"markitdown[all]\" 2>&1 | tail -5; echo; command -v markitdown || echo 'markitdown: not on PATH'"
if [ $PM = apt ]; then run pipx-install "apt-get install -y -qq pipx 2>&1 | tail -2; pipx --version"
else run pipx-install "python3 -m pip install --user pipx 2>&1 | tail -1; python3 -m pipx --version"; fi
run pipx-markitdown "pipx install \"markitdown[all]\" 2>&1 | tail -5; markitdown --version; du -sh \$(pipx environment --value PIPX_LOCAL_VENVS 2>/dev/null || echo ~/.local/share/pipx/venvs)/markitdown 2>/dev/null; pipx uninstall markitdown 2>&1 | tail -1"
run venv "python3 -m venv /tmp/v && /tmp/v/bin/pip install -q \"markitdown[all]\" 2>&1 | tail -2; /tmp/v/bin/markitdown --version; /tmp/v/bin/markitdown /w/corpus/synthetic/report.docx | head -3; du -sh /tmp/v"
run uv-install "curl -LsSf https://astral.sh/uv/install.sh | sh 2>&1 | tail -2; uv --version"
run uv-tool "uv tool install --python 3.13 \"markitdown[all]\" 2>&1 | tail -3; markitdown --version; markitdown /w/corpus/synthetic/report.docx | head -3"
run mp3-without-ffmpeg "/tmp/v/bin/markitdown /w/corpus/synthetic/test.mp3 2>&1 | tail -4"
if [ $PM = apt ]; then run ffmpeg-exiftool "apt-get install -y -qq ffmpeg libimage-exiftool-perl >/dev/null 2>&1; ffmpeg -version | head -1; exiftool -ver"
else run ffmpeg-exiftool "dnf install -y -q perl-Image-ExifTool 2>&1 | tail -1; exiftool -ver; dnf install -y -q ffmpeg-free 2>&1 | tail -1; ffmpeg -version | head -1"; fi
run mp3-with-ffmpeg "/tmp/v/bin/markitdown /w/corpus/synthetic/test.mp3 2>&1 | tail -4"
run image-exif "/tmp/v/bin/markitdown /w/corpus/synthetic/photo-exif.jpg 2>&1 | head -6"
EOF
for img in debian:12 debian:13 ubuntu:22.04 ubuntu:24.04 fedora:42; do
  docker run --rm -v $PWD:/w:ro -v /tmp/inner.sh:/inner.sh:ro $img bash /inner.sh > $OUT/$(echo $img | tr : -).log 2>&1
  echo "$img done"
done
