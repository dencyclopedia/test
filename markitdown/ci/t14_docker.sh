#!/bin/bash
# T14: the upstream Dockerfiles for markitdown and markitdown-mcp, and the Docker Hub image mcp/markitdown. usage: t14_docker.sh
OUT=results/t14; mkdir -p $OUT; LOG=$OUT/t14.log; : > $LOG
run() { local name="$1" cmd="$2" n="${3:-12}"; local o t0=$(date +%s); o=$(bash -c "$cmd" 2>&1); local c=$?; printf '### %s\n$ %s\n%s\n[exit %s, %ss]\n\n' "$name" "$cmd" "$(printf '%s' "$o" | grep -v 'SyntaxWarning\|GetPciBusId' | tail -n "$n")" "$c" "$(( $(date +%s) - t0 ))" >> $LOG; }
echo "date: $(date +%F)" >> $LOG; docker --version >> $LOG; uname -m >> $LOG; echo >> $LOG
git clone -q --depth 1 ${MD_REF:+--branch $MD_REF} https://github.com/microsoft/markitdown /tmp/mdsrc; echo "upstream ref: ${MD_REF:-main}, commit: $(git -C /tmp/mdsrc log -1 --format='%h %ad' --date=short)" >> $LOG
CORP=$PWD/corpus/synthetic
run build-cli "cd /tmp/mdsrc && time docker build -q -t markitdown:latest . " 6
run image-size-cli "docker images markitdown:latest --format '{{.Size}}'; docker history markitdown:latest --no-trunc --format '{{.Size}}  {{.CreatedBy}}' | head -8 | cut -c1-110"
run stdin "docker run --rm -i markitdown:latest < $CORP/report.docx | head -5" 6
run stdin-pdf-needs-hint "docker run --rm -i markitdown:latest < $CORP/pdf-text.pdf | head -3" 6
run mounted-file "docker run --rm -v $CORP:/data:ro markitdown:latest /data/report.docx | head -3" 6
mkdir -p /tmp/outdir; chmod 755 /tmp/outdir
run output-mounted-default-user "docker run --rm -v $CORP:/data:ro -v /tmp/outdir:/out markitdown:latest /data/report.docx -o /out/report.md; ls -l /tmp/outdir" 8
run output-mounted-own-user "docker run --rm --user \$(id -u):\$(id -g) -v $CORP:/data:ro -v /tmp/outdir:/out markitdown:latest /data/report.docx -o /out/report.md; ls -l /tmp/outdir; head -2 /tmp/outdir/report.md" 8
run user-in-image "docker run --rm --entrypoint id markitdown:latest"
run mp3-in-image "docker run --rm -v $CORP:/data:ro markitdown:latest /data/test.mp3 | head -8" 8
run build-mcp "cd /tmp/mdsrc/packages/markitdown-mcp && time docker build -q -t markitdown-mcp:latest . " 6
run image-size-mcp "docker images markitdown-mcp:latest --format '{{.Size}}'"
pip install -q mcp 2>&1 | tail -1
cat > /tmp/mcp_docker.py <<'PY'
import asyncio, os, sys
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
image, corp = sys.argv[1], sys.argv[2]
async def main():
    p = StdioServerParameters(command="docker", args=["run", "--rm", "-i", "-v", f"{corp}:/workdir:ro", image])
    async with stdio_client(p) as (r, w):
        async with ClientSession(r, w) as s:
            await asyncio.wait_for(s.initialize(), 120); t = await s.list_tools(); print("tools:", [x.name for x in t.tools])
            for uri in ("file:///workdir/report.docx", "file://" + corp + "/report.docx", "data:text/plain;base64,SGVsbG8="):
                try:
                    res = await asyncio.wait_for(s.call_tool("convert_to_markdown", {"uri": uri}), 120); print(uri[:50], "->", len("".join(getattr(c, "text", "") for c in res.content)), "characters")
                except Exception as e: print(uri[:50], "-> error:", str(e)[:100])
asyncio.run(main())
PY
run mcp-stdio-local-image "python3 /tmp/mcp_docker.py markitdown-mcp:latest $CORP" 8
run pull-hub-image "docker pull -q mcp/markitdown:latest; docker images mcp/markitdown:latest --format '{{.Size}} {{.ID}}'; docker inspect mcp/markitdown:latest --format '{{.Architecture}} user={{.Config.User}} entrypoint={{.Config.Entrypoint}} created={{.Created}}'"
run mcp-stdio-hub-image "python3 /tmp/mcp_docker.py mcp/markitdown:latest $CORP" 8
run mcp-http "docker run -d --rm --name mcph -p 3001:3001 markitdown-mcp:latest --http --host 0.0.0.0 --port 3001 >/dev/null; sleep 6; curl -s -o /dev/null -w 'POST /mcp -> %{http_code}\n' -X POST http://127.0.0.1:3001/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -d '{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2025-06-18\",\"capabilities\":{},\"clientInfo\":{\"name\":\"t\",\"version\":\"0\"}}}'; docker logs mcph 2>&1 | grep -i -E 'warn|security' | head -3; docker stop mcph >/dev/null"
cat $LOG | tail -5
