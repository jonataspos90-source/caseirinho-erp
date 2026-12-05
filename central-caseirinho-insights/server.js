'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const fiscal=require('./fiscal-nfce');
const root=__dirname,port=Number(process.env.PORT)||3000;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ico':'image/x-icon'};
http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');let pathname;
 try{pathname=decodeURIComponent(url.pathname)}catch{res.writeHead(400);return res.end('Bad request')}
 if(pathname==='/api/fiscal/nfce')return void fiscal.handle(req,res);
 if(pathname==='/vendor/jsqr.js'){
  res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'});
  return fs.createReadStream(require.resolve('jsqr')).pipe(res);
 }
 if(pathname.startsWith('/vendor/ocr/')){
  const asset=pathname.slice('/vendor/ocr/'.length);let source,type;
  if(['tesseract.min.js','worker.min.js'].includes(asset)){
   source=path.join(root,'node_modules','tesseract.js','dist',asset);type='text/javascript; charset=utf-8';
  }else if(asset==='por.traineddata.gz'){
   source=path.join(root,'node_modules','@tesseract.js-data','por','4.0.0_best_int',asset);type='application/octet-stream';
  }else if(/^tesseract-core(?:-simd)?(?:-lstm)?\.wasm(?:\.js)?$/.test(asset)){
   source=path.join(root,'node_modules','tesseract.js-core',asset);type=asset.endsWith('.js')?'text/javascript; charset=utf-8':'application/wasm';
  }else{res.writeHead(404);return res.end('Not found');}
  return fs.stat(source,(err,stat)=>{if(err||!stat.isFile()){res.writeHead(404);return res.end('OCR asset not found');}res.writeHead(200,{'Content-Type':type,'Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'});fs.createReadStream(source).pipe(res);});
 }
 if(pathname.startsWith('/node_modules/')||pathname.startsWith('/.')){res.writeHead(403);return res.end('Forbidden');}
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end('Forbidden')}
 fs.stat(file,(err,stat)=>{if(err||!stat.isFile()){res.writeHead(404);return res.end('Not found')}
 const ext=path.extname(file);res.setHeader('Content-Type',types[ext]||'application/octet-stream');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Cache-Control',ext==='.html'||ext==='.webmanifest'||path.basename(file)==='sw.js'?'no-store':'public, max-age=300');
 fs.createReadStream(file).pipe(res);
 });
}).listen(port,'0.0.0.0',()=>console.log('Central Caseirinho listening on '+port));
