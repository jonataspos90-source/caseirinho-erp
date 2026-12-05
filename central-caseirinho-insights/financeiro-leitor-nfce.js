(function(){
'use strict';
const E=id=>document.getElementById(id), form=E('finEntryForm');if(!form)return;
const block=document.createElement('section');block.className='notice';block.style.cssText='margin:12px 0;padding:14px;border:1px solid #97b9a4;background:#f1f8f3;border-radius:12px';
block.innerHTML='<h3 style="margin:0 0 8px">📷 Ler cupom fiscal ou código de barras</h3><p style="margin:0 0 10px">Fotografe o cupom inteiro para ler razão social, CNPJ, valor, data e pagamento diretamente da imagem, sem depender da SEFAZ. O QR é uma opção complementar.</p><div class="toolbar"><button type="button" class="btn primary" id="nfTakePhoto">📸 Fotografar cupom inteiro</button><button type="button" class="btn" id="nfPhoto">🖼️ Escolher foto do cupom</button><button type="button" class="btn" id="nfCamera">📷 Ler somente QR / código de barras</button><button type="button" class="btn" id="nfXmlBtn">📄 Importar XML</button></div><input id="nfPhotoFile" type="file" accept="image/*" hidden><input id="nfCaptureFile" type="file" accept="image/*" capture="environment" hidden><input id="nfXmlFile" type="file" accept=".xml,text/xml,application/xml" hidden><div id="nfPreview" hidden><video id="nfVideo" muted playsinline style="width:100%;max-width:420px;max-height:340px;background:#15251d;border-radius:8px"></video><button type="button" class="btn" id="nfSnapshot">📸 Capturar cupom inteiro</button><button type="button" class="btn" id="nfStop">Fechar câmera</button></div><label style="display:block;margin-top:10px">Ou cole o link fiscal ou a chave de 44 dígitos (leitor USB/Bluetooth)<input id="nfLink" type="text" placeholder="Cole o QR ou a chave de 44 dígitos" autocomplete="off" autocapitalize="off" spellcheck="false" style="width:100%"></label><div class="toolbar"><button type="button" class="btn" id="nfLookup">Consultar nota</button><a id="nfPortal" target="_blank" rel="noopener noreferrer" hidden>Abrir consulta no portal oficial</a></div><label style="display:block">Classificação do lançamento<select id="nfClassification" style="width:100%"><option value="">Selecione a classificação</option><option value="COMPRA_REVENDA|PRODUTOS_REVENDA">Mercadorias para revenda</option><option value="CUSTO_PRODUCAO|INGREDIENTES">Matéria-prima / ingredientes</option><option value="CUSTO_PRODUCAO|EMBALAGENS_PRODUCAO">Embalagens</option><option value="CUSTO_PRODUCAO|OUTROS_CUSTOS">Outros custos de produção</option><option value="DESPESA_VARIAVEL|OUTRAS_VARIAVEIS">Despesa operacional / outros</option><option value="DESPESA_VARIAVEL|MANUTENCAO">Manutenção</option><option value="DESPESA_VARIAVEL|FRETE_ENTREGAS">Fretes / entregas</option><option value="DESPESA_FIXA|OUTRAS_FIXAS">Outras despesas fixas</option><option value="TRIBUTO|IMPOSTOS">Impostos e taxas</option></select></label><div id="nfStatus" role="status" aria-live="polite" style="margin-top:8px">Nenhuma nota lida.</div><div id="nfMissing" hidden style="margin-top:12px;padding:12px;background:#fff;border:1px solid #ddd;border-radius:10px"><strong>Complete automaticamente com a foto do cupom</strong><p>O QR não contém todos os dados ou a SEFAZ não respondeu. Enquadre todo o papel, inclusive o cabeçalho e o total.</p><button type="button" id="nfRetryPhoto" class="btn primary">📸 Fotografar agora</button><button type="button" id="nfRetryGallery" class="btn">Escolher foto</button></div><button type="button" id="nfApply" class="btn primary" disabled style="margin-top:10px">Preencher lançamento</button>';
const details=document.createElement('details');details.className='fin-import-details';details.hidden=true;
const summary=document.createElement('summary');summary.textContent='📷 Ler nota fiscal (QR, código de barras, foto ou XML)';details.append(summary,block);form.before(details);
const classifications=[...E('nfClassification').options].map(o=>({value:o.value,label:o.textContent}));
let contextKind=null;
window.addEventListener('caseirinho:finance-entry-context',event=>{
 contextKind=event.detail?.kind||null;stop();record=null;details.open=false;E('nfLink').value='';E('nfPortal').hidden=true;status('Nenhuma nota lida.');
 const allowed=classifications.filter(o=>!o.value||o.value.split('|')[0]===contextKind);
 details.hidden=allowed.length<=1;
 const select=E('nfClassification');select.replaceChildren(...allowed.map(o=>new Option(o.label,o.value)));
 if(allowed.length===2)select.value=allowed[1].value;
 refresh();
});
details.addEventListener('toggle',()=>{if(!details.open)stop();});
const status=t=>{E('nfStatus').textContent=t;};
let stream=null,run=0,record=null,busy=false;
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
function stop(){run++;if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;E('nfVideo').srcObject=null;E('nfPreview').hidden=true;}
let nativeDetector=null;
async function prepareDecoder(){
 if(!nativeDetector&&window.BarcodeDetector){try{const supported=await BarcodeDetector.getSupportedFormats();const formats=['qr_code','code_128','itf'].filter(f=>supported.includes(f));if(formats.length)nativeDetector=new BarcodeDetector({formats});}catch(_){}}
 try{await ensureQr();}catch(e){if(!nativeDetector)throw e;}
}
async function decodeAny(source,w,h){if(nativeDetector){try{const codes=await nativeDetector.detect(source);const match=codes.find(c=>{try{parseFiscalInput(c.rawValue);return true;}catch(_){return false;}});if(match)return match.rawValue;}catch(_){}}
 return decoder(source,w,h);}
function validKey(key){if(!/^\d{44}$/.test(key)||!['55','65'].includes(key.slice(20,22)))return false;let sum=0,weight=2;for(let i=42;i>=0;i--){sum+=Number(key[i])*weight;weight=weight===9?2:weight+1;}const digit=11-sum%11;return Number(key[43])===(digit>=10?0:digit);}
function localRecord(key,parts=[]){const data={key,cnpj:key.slice(6,20),number:String(Number(key.slice(25,34))),warning:'Dados da chave/QR, sem confirmação de autorização fiscal. Confira com o cupom.'};if(key.slice(20,22)==='65'&&parts.length>=8&&parts[2]==='1'&&['2','3'].includes(parts[1])&&/^\d{2}$/.test(parts[3]||'')&&/^\d+\.\d{2}$/.test(parts[4]||'')){const date='20'+key.slice(2,4)+'-'+key.slice(4,6)+'-'+parts[3];const parsed=new Date(date+'T00:00:00Z');if(!isNaN(parsed)&&parsed.toISOString().slice(0,10)===date)data.date=date;const amount=Number(parts[4]);if(amount>0&&amount<=10000000)data.amount=amount;}return data;}
let qrPromise=null;
function ensureQr(){
 if(typeof window.jsQR==='function')return Promise.resolve();
 if(qrPromise)return qrPromise;
 qrPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='./vendor/jsqr.js?v=1.4.0';script.onload=()=>typeof window.jsQR==='function'?resolve():reject(Error('Leitor QR indisponível'));script.onerror=()=>{script.remove();reject(Error('Não foi possível carregar o leitor QR. Tente novamente.'))};document.head.appendChild(script)}).catch(e=>{qrPromise=null;throw e});
 return qrPromise;
}
function decoder(source,w,h){if(!w||!h||typeof window.jsQR!=='function')return '';const ratio=Math.min(1,1200/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));ctx.drawImage(source,0,0,canvas.width,canvas.height);const data=ctx.getImageData(0,0,canvas.width,canvas.height);return window.jsQR(data.data,data.width,data.height,{inversionAttempts:'attemptBoth'})?.data||'';}
function refresh(){E('nfApply').disabled=busy||!record||!E('nfClassification').value;E('nfMissing').hidden=busy||!record||Boolean(record.supplier&&record.amount&&record.date);for(const id of ['nfCamera','nfTakePhoto','nfPhoto','nfXmlBtn','nfRetryPhoto','nfRetryGallery'])E(id).disabled=busy;}
function showRecord(data){record=data;status([data.supplier?'Fornecedor: '+data.supplier:'Razão social não identificada',data.amount?'Total: '+Number(data.amount).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'Valor não identificado',data.date?'Emissão: '+data.date.split('-').reverse().join('/'):'',data.cnpj?'CNPJ: '+data.cnpj:'',data.payment?'Pagamento: '+data.payment:'',data.number?'NFC-e: '+data.number:'',data.itemCount?'Itens: '+data.itemCount:'',data.warning||'', 'Se faltar algum dado, fotografe o cupom inteiro. Confira os campos antes de salvar.'].filter(Boolean).join(' • '));refresh();}
function fiscalUrl(raw){let u;try{u=new URL(raw);}catch(_){throw Error('Código fiscal não reconhecido. Leia novamente o QR ou informe a chave de acesso de 44 dígitos.');}if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port||!['www.nfce.fazenda.sp.gov.br','nfce.fazenda.sp.gov.br'].includes(u.hostname)||!/^\/(?:qrcode\/?|NFCeConsultaPublica\/Paginas\/ConsultaQRCode\.aspx)$/i.test(u.pathname))throw Error('Endereço fora do portal de NFC-e de São Paulo. Use a chave fiscal ou importe o XML.');u.protocol='https:';return u;}
function parseFiscalInput(raw){
 let input=String(raw||'').replace(/[\uFEFF\u200B-\u200D\u2060]/g,'').trim();
 if(!input)throw Error('Leia o QR Code ou informe a chave de acesso de 44 dígitos antes de consultar.');
 const digits=input.replace(/[\s.-]/g,'');
 if(/^\d+$/.test(digits)){
  if(!validKey(digits))throw Error('Chave fiscal inválida. Confira os 44 dígitos e tente novamente.');
  return {key:digits,parts:[],u:null};
 }
 input=input.replace(/&amp;/gi,'&');
 if(/^(?:p=|\?p=)?\d{44}(?:\||%7c)/i.test(input)){
  input='https://www.nfce.fazenda.sp.gov.br/qrcode?p='+input.replace(/^\??p=/i,'');
 }else if(/^(?:\/\/)?(?:www\.)?nfce\.fazenda\.sp\.gov\.br\//i.test(input)){
  input='https://'+input.replace(/^\/\//,'');
 }
 const u=fiscalUrl(input);
 const params=u.searchParams;const rawP=u.search.match(/[?&]p=([^&]*)/i);
 let payload='';
 if(rawP){try{payload=decodeURIComponent(rawP[1]);}catch(_){throw Error('QR fiscal com codificação inválida.');}}
 const parts=payload.split('|');const key=(parts[0]||params.get('chNFe')||'').trim();
 if(!validKey(key)||!key.startsWith('35')||key.slice(20,22)!=='65')throw Error('QR fiscal sem chave válida de NFC-e paulista. Confira a chave impressa no cupom.');
 if((parts.length>2&&parts[2]!=='1')||(params.has('tpAmb')&&params.get('tpAmb')!=='1'))throw Error('QR de ambiente de teste não pode ser lançado.');
 if(params.has('P')&&!params.has('p')){params.delete('P');params.set('p',payload);}
 return {u,key,parts};
}
async function lookup(raw){
 if(busy)return;stop();record=null;E('nfPortal').hidden=true;refresh();
 let u,key,parts;try{({u,key,parts}=parseFiscalInput(raw));if(!u){E('nfLink').value=key;showRecord({...localRecord(key),warning:'Chave fiscal identificada. O código de barras não contém valor nem razão social; complete esses dados pelo cupom ou use o QR/XML.'});return;}}catch(e){status(e.message);return;}
 E('nfLink').value=u.href;E('nfPortal').href=u.href;E('nfPortal').hidden=false;busy=true;refresh();E('nfLookup').disabled=true;status('Consultando SEFAZ-SP…');
 try{const r=await fetch('./api/fiscal/nfce',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:u.href}),cache:'no-store',signal:AbortSignal.timeout(35000)});const data=await r.json();if(!r.ok)throw Error(data.error||'Consulta indisponível.');const local=localRecord(key,parts);showRecord({...data,key,cnpj:data.cnpj||local.cnpj,amount:data.amount||local.amount,date:data.date||local.date,warning:data.warning||(data.amount?'' :local.warning)});}
 catch(e){showRecord({...localRecord(key,parts),warning:'Consulta automática indisponível. Dados do QR, quando presentes, não comprovam autorização. Use a foto do cupom inteiro para preencher os dados. '+(e.message==='fetch failed'?'Portal fiscal indisponível.':e.message)});}
 finally{busy=false;E('nfLookup').disabled=false;refresh();}
}
E('nfCamera').onclick=async()=>{
 if(busy)return;stop();const id=run;try{status('Preparando leitor QR…');await prepareDecoder();if(id!==run)return;if(!navigator.mediaDevices?.getUserMedia)throw Error('Câmera indisponível. Use a foto ou cole o link.');const current=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(id!==run){current.getTracks().forEach(t=>t.stop());return;}stream=current;const v=E('nfVideo');v.srcObject=stream;E('nfPreview').hidden=false;await v.play();status('Aponte a câmera para o QR Code ou código de barras fiscal.');const tick=async()=>{if(id!==run)return;try{const raw=await decodeAny(v,v.videoWidth,v.videoHeight);if(id!==run)return;if(raw){try{parseFiscalInput(raw);}catch(err){status(err.message+' Continue apontando para o QR fiscal.');setTimeout(tick,350);return;}stop();void lookup(raw);return;}}catch(_){}setTimeout(tick,180);};tick();}catch(e){stop();status('Não foi possível abrir a câmera. Autorize a câmera, use uma foto ou cole o link. '+e.message);}
};
E('nfStop').onclick=stop;window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
document.addEventListener('click',e=>{if(e.target.closest?.('[data-view],[data-fin-tab]'))stop();});

function parseReceiptText(raw,base={}){
 const lines=String(raw||'').split(/\r?\n/).map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean);
 const normalize=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 const money=x=>{const m=String(x).match(/(?:\d{1,3}(?:[.,]\d{3})+|\d+)[,.]\d{2}\b/g);if(!m)return null;const t=m[m.length-1];const v=Number(t.slice(0,-3).replace(/[.,]/g,'')+'.'+t.slice(-2));return v>0&&v<=10000000?v:null;};
 let key='',cnpj='',supplier='',amount=null,date='',payment='',itemCount='',number='';
 for(const l of lines){const d=l.replace(/[\s.-]/g,'');if(validKey(d)){key=d;break;}}
 for(let i=0;i<lines.length;i++){
  const l=lines[i],n=normalize(l);
  if(!cnpj&&!/CONSUMIDOR|DESTINAT|CLIENTE/.test(n)&&/CNPJ/.test(n)){
   const m=l.match(/CNPJ\s*[:.-]?\s*((?:\d[\s./-]*){14})/i);
   if(m){cnpj=m[1].replace(/\D/g,'');const tail=l.slice(m.index+m[0].length).replace(/^[\s:|-]+/,'').trim();if(/[A-Za-zÀ-ÿ]{3}/.test(tail))supplier=tail;else if(i>0&&/[A-Za-zÀ-ÿ]{3}/.test(lines[i-1])&&!/DANFE|DOCUMENTO|NFC.E|CUPOM/i.test(lines[i-1]))supplier=lines[i-1];else if(lines[i+1]&&/\b(LTDA|EIRELI|ME|S\.?A\.?)\b/i.test(lines[i+1]))supplier=lines[i+1];}
  }
  if(/^(?:VALOR\s+)?TOTAL(?:\s+(?:R\s*\$|DA\s+NOTA|A\s+PAGAR|GERAL|LIQUIDO|R\$))?\s*[:=]?\s*(?:R\s*\$)?\s*[\d.,\s]*$/.test(n)||/^(?:VALOR\s+)?TOTAL\s+A\s+PAGAR/.test(n)){
   const candidate=money(l)||money(lines[i+1]||'');if(candidate)amount=candidate;
  }
  if(!date&&/EMIS|\bEMI\b|DATA|^\d{2}[\/.-]\d{2}[\/.-]\d{2,4}\s+\d{2}:/.test(n)){
   const d=n.match(/\b(\d{2})[\/.:-](\d{2})[\/.:-](\d{4}|\d{2})\b/);if(d){const iso=(d[3].length===2?'20'+d[3]:d[3])+'-'+d[2]+'-'+d[1];const dt=new Date(iso+'T00:00:00Z');if(!isNaN(dt)&&dt.toISOString().slice(0,10)===iso)date=iso;}
  }
  if(/CART[AÃ]O\s+(?:DE\s+)?CR[EÉ]DITO/.test(n))payment='Cartão de crédito';
  else if(/CART[AÃ]O\s+(?:DE\s+)?D[EÉ]BITO/.test(n))payment='Cartão de débito';
  else if(/^(?:PAGAMENTO\s*[: -]*)?PIX\b/.test(n))payment='Pix';
  else if(/^DINHEIRO\b/.test(n))payment='Dinheiro';
  const ic=n.match(/(?:QTDE?\.?|QUANTIDADE)\s*(?:TOTAL\s*)?(?:DE\s*)?ITENS\s*[:.]?\s*(\d+)/);if(ic)itemCount=ic[1];
  const no=n.match(/(?:NUM\.?\s*)?NFC[- .]?E\s*[:Nº.\s]*\s*(\d{1,9})\b/);if(no)number=no[1];
 }
 const expected=base.key?base.key.slice(6,20):base.cnpj||'';
 if(key&&base.key&&key!==base.key)throw Error('A foto pertence a outra nota. Abra um novo lançamento antes de importar.');
 if(cnpj&&expected&&cnpj!==expected)throw Error('O CNPJ da foto é diferente do QR lido. Confira se fotografou o mesmo cupom.');
 if(!key)key=base.key||'';
 if(!cnpj)cnpj=key?key.slice(6,20):expected;
 if(!number&&key)number=String(Number(key.slice(25,34)));
 if(!supplier&&!amount&&!date)throw Error('Não foi possível reconhecer o texto do cupom. Fotografe de perto, com boa luz e sem cortar o total.');
 return {...base,key,cnpj,supplier:base.supplier||supplier,amount:base.amount||amount,date:base.date||date,payment:base.payment||payment,itemCount:itemCount||base.itemCount,number:number||base.number,warning:'Dados complementados pela foto do cupom. Confira os valores e a autorização fiscal antes de salvar.'};
}
let ocrLoader=null;
function ensureOcr(){
 if(window.Tesseract?.createWorker)return Promise.resolve();
 if(!ocrLoader)ocrLoader=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='./vendor/ocr/tesseract.min.js';script.onload=()=>window.Tesseract?.createWorker?resolve():reject(Error('Leitor de texto indisponível.'));script.onerror=()=>{script.remove();reject(Error('Não foi possível carregar o leitor de texto.'))};document.head.appendChild(script)}).catch(e=>{ocrLoader=null;throw e});
 return ocrLoader;
}
async function recognizeReceipt(source,base){
 const session=contextKind;const token=run;busy=true;refresh();let worker;
 try{
  status('Preparando leitura do texto do cupom…');await ensureOcr();
  const dir=new URL('./vendor/ocr/',document.baseURI).href;
  worker=await window.Tesseract.createWorker('por',1,{workerPath:dir+'worker.min.js',corePath:dir,langPath:dir.replace(/\/$/,''),workerBlobURL:false,logger:m=>{if(contextKind===session&&run===token&&m.status==='recognizing text')status('Lendo texto do cupom… '+Math.round(m.progress*100)+'%');}});
  await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});
  const result=await worker.recognize(source);
  if(contextKind!==session||run!==token)return;
  const parsed=parseReceiptText(result.data.text,base||{});
  showRecord(parsed);
 }catch(err){if(contextKind===session&&run===token){if(base)showRecord({...base,warning:'Não foi possível completar pela foto. '+err.message});else status(err.message);}}
 finally{if(worker)try{await worker.terminate();}catch(_){}busy=false;refresh();}
}
async function readFullPhoto(file){
 if(!file||busy)return;stop();const base=record;const context=contextKind;let url;
 try{
  if(file.size>20000000)throw Error('Foto muito grande. Limite de 20 MB.');
  status('Preparando foto do cupom…');url=URL.createObjectURL(file);const img=new Image();img.src=url;await img.decode();
  const shot=document.createElement('canvas');const factor=Math.min(1,2500/Math.max(img.naturalWidth,img.naturalHeight));shot.width=Math.round(img.naturalWidth*factor);shot.height=Math.round(img.naturalHeight*factor);
  shot.getContext('2d').drawImage(img,0,0,shot.width,shot.height);
  let raw='';try{await prepareDecoder();raw=await decodeAny(img,img.naturalWidth,img.naturalHeight);}catch(_){}
  if(context!==contextKind)return;
  let seed=base||{};
  if(raw){try{const found=parseFiscalInput(raw);if(base?.key&&base.key!==found.key)throw Error('A foto pertence a outra nota.');seed={...localRecord(found.key,found.parts),...Object.fromEntries(Object.entries(seed).filter(([,v])=>v!==undefined&&v!==null&&v!==''))};E('nfLink').value=found.u?found.u.href:found.key;if(found.u){E('nfPortal').href=found.u.href;E('nfPortal').hidden=false;}}catch(e){if(e.message.includes('outra nota')){status(e.message);return;}}}
  if(context!==contextKind)return;
  await recognizeReceipt(shot,seed.key||seed.supplier||seed.amount?seed:null);
 }catch(err){status(err.message);}finally{if(url)URL.revokeObjectURL(url);}
}

E('nfPhoto').onclick=()=>{if(!busy){stop();E('nfPhotoFile').click();}};
E('nfTakePhoto').onclick=()=>{if(!busy){stop();E('nfCaptureFile').click();}};E('nfRetryPhoto').onclick=E('nfTakePhoto').onclick;E('nfRetryGallery').onclick=E('nfPhoto').onclick;
E('nfSnapshot').onclick=()=>{if(busy)return;const v=E('nfVideo');if(!v.videoWidth)return;const shot=document.createElement('canvas');shot.width=v.videoWidth;shot.height=v.videoHeight;shot.getContext('2d').drawImage(v,0,0);stop();void recognizeReceipt(shot,record);};
for(const id of ['nfPhotoFile','nfCaptureFile'])E(id).onchange=e=>{const f=e.target.files[0];e.target.value='';void readFullPhoto(f);};
E('nfLookup').onclick=()=>lookup(E('nfLink').value);E('nfLink').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void lookup(E('nfLink').value);}});
E('nfXmlBtn').onclick=()=>{if(!busy){stop();E('nfXmlFile').click();}};
E('nfXmlFile').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;record=null;E('nfPortal').hidden=true;refresh();try{if(file.size>5000000)throw Error('XML muito grande.');const xml=await file.text();if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('XML inválido.');const doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.querySelector('parsererror'))throw Error('XML inválido.');const first=(n,tag)=>n?.getElementsByTagNameNS('*',tag)[0],val=(n,tag)=>first(n,tag)?.textContent?.trim()||'';const inf=first(doc,'infNFe'),emit=first(inf,'emit'),ide=first(inf,'ide'),total=first(inf,'ICMSTot'),key=(inf?.getAttribute('Id')||'').replace(/^NFe/,'');const amount=Number(val(total,'vNF')),cnpj=val(emit,'CNPJ'),supplier=val(emit,'xNome'),date=(val(ide,'dhEmi')||val(ide,'dEmi')).slice(0,10);if(!/^\d{44}$/.test(key)||!['55','65'].includes(val(ide,'mod'))||val(ide,'tpAmb')!=='1'||!supplier||!Number.isFinite(amount)||amount<=0||amount>10000000)throw Error('XML de NF-e/NFC-e de produção incompleto ou inválido.');const paymentCodes={'01':'Dinheiro','02':'Cheque','03':'Cartão de crédito','04':'Cartão de débito','17':'Pix','20':'Pix estático','15':'Boleto bancário'};const payment=[...inf.getElementsByTagNameNS('*','detPag')].map(n=>paymentCodes[val(n,'tPag')]||'Outro').join(', ');showRecord({key,cnpj,supplier,amount,date,payment,warning:'Dados do XML local, sem validação de autorização na SEFAZ.'});}catch(err){status(err.message);}};
E('nfClassification').onchange=refresh;
E('nfApply').onclick=()=>{
 if(!record||busy||!E('nfClassification').value)return;
 if(E('finSave').textContent.includes('Atualizar')){status('Conclua ou cancele a edição existente antes de importar uma nova nota.');return;}
 const [kind,category]=E('nfClassification').value.split('|');
 if(kind!==contextKind||kind!==E('finKind').value){status('Selecione a classificação correspondente ao módulo atual.');return;}
 E('finKind').value=kind;E('finKind').dispatchEvent(new Event('change',{bubbles:true}));E('finCategory').value=category;E('finCategory').dispatchEvent(new Event('change',{bubbles:true}));
 E('finSupplier').value=(record.supplier||'').slice(0,140);E('finAmount').value=record.amount?Number(record.amount).toFixed(2):'';
 E('finDescription').value=('Compra fiscal'+(record.supplier?' — '+record.supplier:'')).slice(0,180);
 if(/^\d{4}-\d{2}-\d{2}$/.test(record.date||''))E('finDate').value=record.date;
 E('finRepeat').checked=false;E('finStatus').value=record.payment&&record.amount&&record.date?'PAGO':'PENDENTE';if(E('finStatus').value==='PAGO')E('finPaidAt').value=record.date;E('finStatus').dispatchEvent(new Event('change',{bubbles:true}));
 const ref=(record.key?'Chave fiscal: '+record.key:'Cupom sem chave reconhecida')+(record.cnpj?' | CNPJ: '+record.cnpj:'')+(record.number?' | NFC-e: '+record.number:'')+(record.itemCount?' | Itens: '+record.itemCount:'')+(record.payment?' | Pagamento informado: '+record.payment:'')+(record.warning?' | Conferência fiscal pendente':'');E('finNotes').value=ref.slice(0,500);
 status('Lançamento preenchido. Confira a razão social, valor, competência e situação de pagamento. Nada foi salvo.');
 record=null;refresh();details.open=false;form.scrollIntoView({behavior:'smooth',block:'start'});(E('finAmount').value?E('finSupplier'):E('finAmount')).focus({preventScroll:true});
};
})();
