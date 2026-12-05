'use strict';
const cheerio=require('cheerio');
const hosts=new Set(['www.nfce.fazenda.sp.gov.br','nfce.fazenda.sp.gov.br']);
const paths=/^\/(?:qrcode\/?|NFCeConsultaPublica\/Paginas\/ConsultaQRCode\.aspx)$/i;
function allowed(raw){
 const u=new URL(raw);
 if(!['https:','http:'].includes(u.protocol)||!hosts.has(u.hostname)||u.username||u.password||u.port||!paths.test(u.pathname))throw Error('Somente QR Code de NFC-e da SEFAZ-SP é consultado automaticamente.');
 u.protocol='https:';u.hash='';return u;
}
function keyFrom(u){const p=u.searchParams.get('p')||u.searchParams.get('chNFe')||'';const key=p.split('|')[0];if(!/^35\d{42}$/.test(key)||key.slice(20,22)!=='65')throw Error('O QR não contém uma chave de NFC-e paulista válida.');const parts=p.split('|');if((parts.length>2&&parts[2]!=='1')||(u.searchParams.has('tpAmb')&&u.searchParams.get('tpAmb')!=='1'))throw Error('Nota de teste não pode ser lançada por este leitor.');return key;}
const clean=x=>String(x||'').replace(/\s+/g,' ').trim();
const norm=x=>clean(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function parseAmount(x){const m=clean(x).match(/^(?:R\$\s*)?(\d[\d.]*,\d{2}|\d+(?:\.\d{2})?)$/);if(!m)return null;const v=Number(m[1].includes(',')?m[1].replace(/\./g,'').replace(',','.'):m[1]);return v>0&&v<=10000000?v:null;}
function extract(html,key){
 const $=cheerio.load(html);$('script,style,noscript').remove();
 const cnpj=key.slice(6,20);
 const issuer=$('#u20, #emitente .txtTopo, #emitente .xNome, .txtTopo').first();
 let supplier=clean(issuer.text());
 function labelValue(pattern){let out='';$('label,span,th,td,strong,b').each((_,e)=>{if(out||!pattern.test(norm($(e).text()).replace(/:$/,'')))return;const next=$(e).next();if(next.length)out=clean(next.text());if(!out){const p=$(e).parent();const other=p.find('span,td,strong').filter((_,n)=>n!==e&&clean($(n).text())!==clean($(e).text())).last();out=clean(other.text());}});return out;}
 if(!supplier)supplier=labelValue(/^(?:razao social(?: do emitente)?|nome empresarial|nome do emitente)$/);
 if(supplier.length>140||/^(?:cnpj|consulta|nota fiscal|documento auxiliar)/i.test(supplier))supplier='';
 let amount=null;
 for(const sel of ['#valorTotalNota','#vNF']){amount=parseAmount($(sel).first().text());if(amount!==null)break;}
 if(amount===null)amount=parseAmount(labelValue(/^valor (?:a pagar|total a pagar)(?:\s*\(?r\$\)?)?$/));
 if(amount===null)amount=parseAmount(labelValue(/^(?:valor total da (?:nota|nfce|nfc-e))(?:\s*\(?r\$\)?)?$/));
 if(amount===null){$('#totalNota .txtMax,#totalNota label,#totalNota span').each((_,e)=>{if(amount!==null)return;if(/valor (?:a pagar|total a pagar|total da nota)/.test(norm($(e).text())))amount=parseAmount($(e).parent().find('.totalNumb').last().text());});}
 const body=clean($('body').text());const digits=body.replace(/\D/g,'');
 const matched=digits.includes(cnpj);
 if(!matched||/nota fiscal cancelada|nfc-e cancelada|documento fiscal cancelado/i.test(body))return {supplier:'',amount:null,date:'',cnpj,key,warning:'Não foi possível confirmar os dados do emitente na consulta. Confira a nota no portal.'};
 const dateMatch=body.match(/(?:Data de Emiss[aã]o|Emiss[aã]o)\s*:\s*(\d{2})\/(\d{2})\/(\d{4})/i);
 const date=dateMatch?dateMatch[3]+'-'+dateMatch[2]+'-'+dateMatch[1]:'';
 const payment=labelValue(/^(?:forma de pagamento|meio de pagamento|formas de pagamento)$/);
 return {supplier,amount,date,cnpj,key,payment:payment.length<=100?payment:'',warning:!supplier||amount===null?'A SEFAZ retornou dados incompletos. Complete e confira antes de salvar.':''};
}
const requests=new Map();
async function handle(req,res){
 const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
 if(req.method!=='POST')return send(405,{error:'Método inválido.'});
 if(req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&req.headers.origin!==('https://'+req.headers.host)&&req.headers.origin!==('http://'+req.headers.host)))return send(403,{error:'Origem inválida.'});
 const now=Date.now(),ip=req.socket.remoteAddress||'unknown';
 for(const [k,v] of requests)if(now-v.start>60000)requests.delete(k);
 const rate=requests.get(ip)||{start:now,count:0};if(++rate.count>30)return send(429,{error:'Muitas consultas. Aguarde um minuto.'});requests.set(ip,rate);
 try{
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>4096)return send(413,{error:'QR Code muito longo.'});}
 let u=allowed(JSON.parse(raw).url);const key=keyFrom(u);let response;
 for(let i=0;i<4;i++){
  response=await fetch(u,{redirect:'manual',signal:AbortSignal.timeout(8000),headers:{Accept:'text/html','User-Agent':'Mozilla/5.0 CentralCaseirinho/1.0'}});
  if(response.status>=300&&response.status<400){const to=response.headers.get('location');if(!to)throw Error('Redirecionamento inválido.');u=allowed(new URL(to,u).href);await response.body?.cancel();continue;}break;
 }
 if(!response?.ok)throw Error('Portal SEFAZ indisponível ou consulta bloqueada. Abra o cupom no portal e preencha manualmente.');
 const reader=response.body.getReader();let size=0;const chunks=[];
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){await reader.cancel();throw Error('Resposta do portal muito extensa.');}chunks.push(Buffer.from(value));}
 const buffer=Buffer.concat(chunks);const charset=(response.headers.get('content-type')||'').toLowerCase();const html=new TextDecoder(/iso-8859-1|windows-1252/.test(charset)?'windows-1252':'utf-8').decode(buffer);
 return send(200,extract(html,key));
 }catch(e){return send(422,{error:e.name==='TimeoutError'?'A SEFAZ demorou a responder. Consulte no portal ou preencha manualmente.':String(e.message||'Falha ao consultar nota.').slice(0,250)});}
}
module.exports={handle,extract,allowed,keyFrom,parseAmount};
