(function(){
'use strict';
const E=id=>document.getElementById(id), form=E('finEntryForm');if(!form)return;
const block=document.createElement('section');block.className='notice';block.style.cssText='margin:12px 0;padding:14px;border:1px solid #97b9a4;background:#f1f8f3;border-radius:12px';
block.innerHTML='<h3 style="margin:0 0 8px">📷 Importar cupom fiscal por QR Code</h3><p style="margin:0 0 10px">Leia o QR da NFC-e, importe os dados e classifique a compra antes de salvar.</p><div class="toolbar"><button type="button" class="btn primary" id="nfCamera">📷 Ler QR Code</button><button type="button" class="btn" id="nfPhoto">🖼️ Ler foto</button><button type="button" class="btn" id="nfXmlBtn">📄 Importar XML</button></div><input id="nfPhotoFile" type="file" accept="image/*" hidden><input id="nfXmlFile" type="file" accept=".xml,text/xml,application/xml" hidden><div id="nfPreview" hidden><video id="nfVideo" muted playsinline style="width:100%;max-width:420px;max-height:340px;background:#15251d;border-radius:8px"></video><button type="button" class="btn" id="nfStop">Fechar câmera</button></div><label style="display:block;margin-top:10px">Ou cole o link do QR Code fiscal<input id="nfLink" type="url" placeholder="https://www.nfce.fazenda.sp.gov.br/qrcode?p=..." style="width:100%"></label><div class="toolbar"><button type="button" class="btn" id="nfLookup">Consultar nota</button><a id="nfPortal" target="_blank" rel="noopener noreferrer" hidden>Abrir consulta no portal oficial</a></div><label style="display:block">Classificação do lançamento<select id="nfClassification" style="width:100%"><option value="">Selecione a classificação</option><option value="COMPRA_REVENDA|PRODUTOS_REVENDA">Mercadorias para revenda</option><option value="CUSTO_PRODUCAO|INGREDIENTES">Matéria-prima / ingredientes</option><option value="CUSTO_PRODUCAO|EMBALAGENS_PRODUCAO">Embalagens</option><option value="CUSTO_PRODUCAO|OUTROS_CUSTOS">Outros custos de produção</option><option value="DESPESA_VARIAVEL|OUTRAS_VARIAVEIS">Despesa operacional / outros</option><option value="DESPESA_VARIAVEL|MANUTENCAO">Manutenção</option><option value="DESPESA_VARIAVEL|FRETE_ENTREGAS">Fretes / entregas</option><option value="DESPESA_FIXA|OUTRAS_FIXAS">Outras despesas fixas</option><option value="TRIBUTO|IMPOSTOS">Impostos e taxas</option></select></label><div id="nfStatus" role="status" aria-live="polite" style="margin-top:8px">Nenhuma nota lida.</div><button type="button" id="nfApply" class="btn primary" disabled style="margin-top:10px">Preencher lançamento</button>';
const details=document.createElement('details');details.className='fin-import-details';details.hidden=true;
const summary=document.createElement('summary');summary.textContent='📷 Importar cupom fiscal (QR Code, foto ou XML)';details.append(summary,block);form.before(details);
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
let qrPromise=null;
function ensureQr(){
 if(typeof window.jsQR==='function')return Promise.resolve();
 if(qrPromise)return qrPromise;
 qrPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='./vendor/jsqr.js?v=1.4.0';script.onload=()=>typeof window.jsQR==='function'?resolve():reject(Error('Leitor QR indisponível'));script.onerror=()=>{script.remove();reject(Error('Não foi possível carregar o leitor QR. Tente novamente.'))};document.head.appendChild(script)}).catch(e=>{qrPromise=null;throw e});
 return qrPromise;
}
function decoder(source,w,h){if(!w||!h||typeof window.jsQR!=='function')return '';const ratio=Math.min(1,1200/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));ctx.drawImage(source,0,0,canvas.width,canvas.height);const data=ctx.getImageData(0,0,canvas.width,canvas.height);return window.jsQR(data.data,data.width,data.height,{inversionAttempts:'attemptBoth'})?.data||'';}
function refresh(){E('nfApply').disabled=busy||!record||!E('nfClassification').value;}
function showRecord(data){record=data;status([data.supplier?'Fornecedor: '+data.supplier:'Razão social não identificada',data.amount?'Total: '+Number(data.amount).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}):'Valor não identificado',data.date?'Emissão: '+data.date.split('-').reverse().join('/'):'',data.cnpj?'CNPJ: '+data.cnpj:'',data.warning||'', 'Selecione a classificação e confira os campos antes de salvar.'].filter(Boolean).join(' • '));refresh();}
function fiscalUrl(raw){const u=new URL(raw);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port||!['www.nfce.fazenda.sp.gov.br','nfce.fazenda.sp.gov.br'].includes(u.hostname)||!/^\/(?:qrcode\/?|NFCeConsultaPublica\/Paginas\/ConsultaQRCode\.aspx)$/i.test(u.pathname))throw Error('Este leitor consulta automaticamente apenas NFC-e de São Paulo. Para outros documentos, importe o XML ou lance manualmente.');u.protocol='https:';return u;}
async function lookup(raw){
 if(busy)return;stop();record=null;E('nfPortal').hidden=true;refresh();
 let u,key;try{u=fiscalUrl(raw.trim());key=(u.searchParams.get('p')||u.searchParams.get('chNFe')||'').split('|')[0];if(!/^35\d{42}$/.test(key)||key.slice(20,22)!=='65')throw Error('QR fiscal sem chave válida de NFC-e.');const parts=(u.searchParams.get('p')||'').split('|');if((parts.length>2&&parts[2]!=='1')||(u.searchParams.has('tpAmb')&&u.searchParams.get('tpAmb')!=='1'))throw Error('QR de ambiente de teste não pode ser lançado.');}catch(e){status(e.message);return;}
 E('nfLink').value=u.href;E('nfPortal').href=u.href;E('nfPortal').hidden=false;busy=true;refresh();E('nfLookup').disabled=true;status('Consultando SEFAZ-SP…');
 try{const r=await fetch('./api/fiscal/nfce',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:u.href}),cache:'no-store',signal:AbortSignal.timeout(35000)});const data=await r.json();if(!r.ok)throw Error(data.error||'Consulta indisponível.');showRecord(data);}
 catch(e){showRecord({key,cnpj:key.slice(6,20),warning:'Consulta automática indisponível. Abra o portal oficial e complete os campos manualmente. '+e.message});}
 finally{busy=false;E('nfLookup').disabled=false;refresh();}
}
E('nfCamera').onclick=async()=>{
 if(busy)return;stop();const id=run;try{status('Preparando leitor QR…');await ensureQr();if(id!==run)return;if(!navigator.mediaDevices?.getUserMedia)throw Error('Câmera indisponível. Use a foto ou cole o link.');const current=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(id!==run){current.getTracks().forEach(t=>t.stop());return;}stream=current;const v=E('nfVideo');v.srcObject=stream;E('nfPreview').hidden=false;await v.play();status('Aponte a câmera para o QR Code da nota.');const tick=()=>{if(id!==run)return;try{const raw=decoder(v,v.videoWidth,v.videoHeight);if(raw){stop();void lookup(raw);return;}}catch(_){}setTimeout(tick,180);};tick();}catch(e){stop();status('Não foi possível abrir a câmera. Autorize a câmera, use uma foto ou cole o link. '+e.message);}
};
E('nfStop').onclick=stop;window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
document.addEventListener('click',e=>{if(e.target.closest?.('[data-view],[data-fin-tab]'))stop();});
E('nfPhoto').onclick=()=>{if(!busy){stop();E('nfPhotoFile').click();}};
E('nfPhotoFile').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;let url;try{if(file.size>20000000)throw Error('Foto muito grande.');status('Preparando leitor QR…');await ensureQr();url=URL.createObjectURL(file);const img=new Image();img.src=url;await img.decode();const raw=decoder(img,img.naturalWidth,img.naturalHeight);if(!raw)throw Error('QR Code não localizado. Fotografe mais perto e com boa iluminação.');await lookup(raw);}catch(err){status(err.message);}finally{if(url)URL.revokeObjectURL(url);}};
E('nfLookup').onclick=()=>lookup(E('nfLink').value);
E('nfXmlBtn').onclick=()=>{if(!busy){stop();E('nfXmlFile').click();}};
E('nfXmlFile').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;record=null;E('nfPortal').hidden=true;refresh();try{if(file.size>5000000)throw Error('XML muito grande.');const xml=await file.text();if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('XML inválido.');const doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.querySelector('parsererror'))throw Error('XML inválido.');const first=(n,tag)=>n?.getElementsByTagNameNS('*',tag)[0],val=(n,tag)=>first(n,tag)?.textContent?.trim()||'';const inf=first(doc,'infNFe'),emit=first(inf,'emit'),ide=first(inf,'ide'),total=first(inf,'ICMSTot'),key=(inf?.getAttribute('Id')||'').replace(/^NFe/,'');const amount=Number(val(total,'vNF')),cnpj=val(emit,'CNPJ'),supplier=val(emit,'xNome'),date=(val(ide,'dhEmi')||val(ide,'dEmi')).slice(0,10);if(!/^\d{44}$/.test(key)||!['55','65'].includes(val(ide,'mod'))||val(ide,'tpAmb')!=='1'||!supplier||!Number.isFinite(amount)||amount<=0||amount>10000000)throw Error('XML de NF-e/NFC-e de produção incompleto ou inválido.');showRecord({key,cnpj,supplier,amount,date,warning:'Dados do XML local, sem validação de autorização na SEFAZ.'});}catch(err){status(err.message);}};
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
 E('finRepeat').checked=false;E('finStatus').value='PENDENTE';E('finStatus').dispatchEvent(new Event('change',{bubbles:true}));
 const ref='Chave fiscal: '+record.key+(record.cnpj?' | CNPJ: '+record.cnpj:'');E('finNotes').value=ref.slice(0,500);
 status('Lançamento preenchido. Confira a razão social, valor, competência e situação de pagamento. Nada foi salvo.');
 record=null;refresh();details.open=false;form.scrollIntoView({behavior:'smooth',block:'start'});(E('finAmount').value?E('finSupplier'):E('finAmount')).focus({preventScroll:true});
};
})();
