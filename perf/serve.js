// static server with Brotli/gzip like Cloudflare; usage: node serve.js <old|new> <port>
const http=require('http'),fs=require('fs'),path=require('path'),zlib=require('zlib');
const root=path.join(__dirname,process.argv[2]),port=+process.argv[3];
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.avif':'image/avif','.ico':'image/x-icon'};
const comp=new Set(['.html','.css','.js','.svg','.json']); const cache=new Map();
http.createServer((req,res)=>{
  let p=decodeURIComponent(req.url.split('?')[0]); let f=path.join(root,p); if(p.endsWith('/')) f=path.join(f,'index.html');
  if(!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end('nf');}
  const ext=path.extname(f); const h={'Content-Type':types[ext]||'application/octet-stream','Cache-Control':'no-store'};
  let buf=fs.readFileSync(f); const ae=req.headers['accept-encoding']||'';
  if(comp.has(ext)){const enc=/br/.test(ae)?'br':(/gzip/.test(ae)?'gzip':null); if(enc){const k=enc+f; if(!cache.has(k)) cache.set(k,enc==='br'?zlib.brotliCompressSync(buf,{params:{[zlib.constants.BROTLI_PARAM_QUALITY]:5}}):zlib.gzipSync(buf)); buf=cache.get(k); h['Content-Encoding']=enc;}}
  h['Content-Length']=buf.length; res.writeHead(200,h); res.end(buf);
}).listen(port,'127.0.0.1');
