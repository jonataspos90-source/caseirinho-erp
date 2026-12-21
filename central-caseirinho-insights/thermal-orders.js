(function () {
'use strict';
if (window.CaseirinhoThermal) return;
const central=true;
const station=central||document.body?.dataset?.printStation==='caseirinho';
const KEY='caseirinho_thermal_v1', INBOX='john_ecommerce_cloud_inbox_v1';
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch(_){return f}};
const id=o=>String(o.id||o.codigo||o.code||'');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const orders=()=>{const a=central?(remote||[]):station&&remote!==null?remote:read(INBOX,[]);return Array.isArray(a)?a:[]};
const logged=()=>{try{return central?!!stationSession():station||!!(typeof sessao!=='undefined'&&sessao)}catch(_){return false}};
const cancelled=o=>/CANCEL|REJEIT|ENTREGUE|RETIRADO/.test(String(o.status||o.payload?.status||'').toUpperCase());
const created=o=>Date.parse(o.createdAt||o.criadoEm||o.created_at||o.savedAt||'')||0;
const initial=()=>({enabled:false,since:0,seen:{},last:''});
let busy=false, pulling=false, remote=null, lastPoll=0;
let audioContext=null;
const STATION_SESSION='caseirinho_print_station_session_v1';
function stationSession(){try{const s=JSON.parse(sessionStorage.getItem(central?'caseirinho_insights_erp_session_v6':STATION_SESSION)||'{}');return s.token&&Number(s.expiresAt)>Date.now()?s:null}catch(_){return null}}
function stationStatus(){const e=document.getElementById('stationPrintStatus');if(!e)return;const s=read(KEY,initial());e.textContent=(!navigator.locks?'Impressão automática indisponível neste navegador':s.enabled?'IMPRESSÃO AUTOMÁTICA ATIVADA':'IMPRESSÃO AUTOMÁTICA DESATIVADA')+(s.last?' · Último encaminhamento: '+s.last:'')+(s.lastError?' · '+s.lastError:'');}
async function stationLogin(ev){ev.preventDefault();const form=ev.currentTarget,btn=form.querySelector('button'),msg=document.getElementById('stationLoginStatus');btn.disabled=true;try{const res=await fetch('https://john-cloud-api-production.up.railway.app/api/v1/public/store/caseirinho/erp-login',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:form.elements.login.value.trim().toLowerCase(),senha:form.elements.senha.value})});const data=await res.json();if(!res.ok||!data.ok||!data.token)throw Error(data.error||'Login inválido');if(!['MASTER','ADMINISTRADOR','GERENTE','PLATFORM_OWNER'].includes(String(data.usuario?.perfil||'').toUpperCase()))throw Error('Acesso gerencial necessário.');const expiresAt=Number(JSON.parse(atob(data.token.split('.')[0].replace(/-/g,'+').replace(/_/g,'/'))).exp);if(!(expiresAt>Date.now()))throw Error('Sessão inválida');sessionStorage.setItem(STATION_SESSION,JSON.stringify({token:data.token,expiresAt}));remote=null;lastPoll=0;msg.textContent='Sessão iniciada. Consultando pedidos…';await pullStation();}catch(e){msg.textContent=e.message}finally{form.elements.senha.value='';btn.disabled=false}}

function isTest(o){return !!(o.test||o.isTest||o.pedidoTeste)||String(o.cliente?.telefone||o.payload?.cliente?.telefone||'').replace(/\D/g,'').endsWith('989310929')}
function dayOf(o){const t=created(o);if(!t)return '';return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t))}
function recoverTodayRows(rows,s,day){
 s.seen=s.seen||{};s.pending=Array.isArray(s.pending)?s.pending:[];
 let count=0;
 for(const o of rows){const k=id(o);if(!k||isTest(o)||dayOf(o)!==day||/CANCEL|REJEIT/.test(String(o.status||o.payload?.status||'').toUpperCase())||['encaminhado','falha'].includes(s.seen[k])||s.pending.includes(k))continue;s.pending.push(k);count++}
 s.enabled=true;if(!s.since)s.since=Date.now();return count;
}
function recoverAuthorizedToday(){
 // Recuperação solicitada pelo proprietário em 23/10/2026. Executa apenas
 // no Monitor, uma vez por navegador, preservando comprovantes já enviados.
 const k='caseirinho_recovery_20261023';
 if(!station||read(k,false))return;
 const s=read(KEY,initial());const count=recoverTodayRows(orders(),s,'2026-10-23');save(s);localStorage.setItem(k,'true');
 const e=document.getElementById('stationRecovery');if(e)e.textContent=count+' pedido(s) real(is) de 23/10 incluído(s) na fila. Pedidos de teste e já encaminhados foram ignorados.';
}
function announce(){
 const s=read(KEY,initial());if(s.sound===false)return;
 try{
 if(audioContext?.state==='running'){const osc=audioContext.createOscillator(),gain=audioContext.createGain();osc.connect(gain);gain.connect(audioContext.destination);osc.frequency.value=880;gain.gain.value=0.15;osc.start();osc.stop(audioContext.currentTime+0.2)}
 if(window.speechSynthesis&&window.SpeechSynthesisUtterance){const u=new window.SpeechSynthesisUtterance('Chegou um novo pedido, Caseirinho!');u.lang='pt-BR';u.rate=1.08;u.pitch=1.35;u.volume=1;const voices=window.speechSynthesis.getVoices().filter(v=>/^pt[-_]BR$/i.test(v.lang));const voice=voices.find(v=>/maria|francisca|luciana|female|feminina/i.test(v.name))||voices[0];if(voice)u.voice=voice;window.speechSynthesis.speak(u)}
 }catch(err){status('Aviso sonoro indisponível. Clique em Ativar e testar som.')}
}
async function enableSound(){
 const s=read(KEY,initial());s.sound=true;save(s);
 try{const Audio=window.AudioContext||window.webkitAudioContext;if(Audio){audioContext=audioContext||new Audio();await audioContext.resume()}announce();status('Teste de som solicitado: Chegou um novo pedido, Caseirinho!. Confira o volume do PC.');const e=document.getElementById('stationSoundStatus');if(e)e.textContent='Som ativado nesta sessão. Confira se ouviu a frase.'}catch(err){status('Não foi possível ativar o som: '+err.message)}
}
async function enqueueToday(){
 await exclusive(async()=>{const s=read(KEY,initial());const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const count=recoverTodayRows(orders(),s,day);save(s);status(count+' pedido(s) real(is) de hoje incluído(s) na fila.');});
}
async function pullStation(){
 if(!station)return;
 if(central&&!stationSession()){remote=null;const e=document.getElementById('stationConnection');if(e)e.textContent='Entre na Central para conectar a impressão.';return;}
 if(central&&!read(KEY,initial()).enabled&&!document.getElementById('ctDialog')){remote=null;const e=document.getElementById('stationConnection');if(e)e.textContent='Monitor em espera · ative a impressão ou abra as configurações.';return;}
 if(pulling||Date.now()-lastPoll<6000)return;
 pulling=true;lastPoll=Date.now();
 const e=document.getElementById('stationConnection');
 try{
 const cfg=read('john_cloud_config_v1',{}),session=stationSession(),token=central?session?.token:session?.token||cfg.apiKey||cfg.token;
 if(!token)throw Error('Entre com seu usuário do ERP no formulário abaixo.');
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
 let response;
 try{response=await fetch(String((session?'https://john-cloud-api-production.up.railway.app':cfg.apiUrl)||'https://john-cloud-api-production.up.railway.app').replace(/\/+$/,'')+'/api/v1/admin/store/orders?status=TODOS&limit=500',{cache:'no-store',headers:{Authorization:'Bearer '+token},signal:controller.signal})}finally{clearTimeout(timeout)}
 if(!response.ok){if(response.status===401||response.status===403){if(session&&!central)sessionStorage.removeItem(STATION_SESSION);remote=null;throw Error('Sessão inválida ou sem permissão. Entre novamente no monitor ou conecte a nuvem no ERP.')}throw Error('Servidor indisponível: '+response.status)}
 const data=await response.json();if(!Array.isArray(data.orders))throw Error('Resposta de pedidos inválida.');
 if(central&&stationSession()?.token!==token){remote=null;return}remote=data.orders;const form=document.getElementById('stationLogin');if(form)form.hidden=true;stationStatus();
 if(e)e.textContent='Conectado · última consulta '+new Date().toLocaleTimeString('pt-BR')+' · mantenha esta janela aberta ou minimizada.';
 }catch(err){remote=null;if(e)e.textContent='Sem conexão: '+err.message+' Os pedidos serão consultados novamente quando a conexão voltar.';const form=document.getElementById('stationLogin');if(form)form.hidden=false;}finally{pulling=false;stationStatus()}
}
function save(s){localStorage.setItem(KEY,JSON.stringify(s))}
// A comanda usa os recebimentos efetivamente registrados; não confunde sinal com saldo.
function isBonus(o){return !!o.bonificacao||/BONIFICACAO/i.test(String(o.formaPagamento||o.payment||''))||!!o.bonusStatus}
function isPrintTest(o){return o.test===true||o.isTest===true||o.pedidoTeste===true||(!isBonus(o)&&isTest(o))}
function receiptPaymentInfo(o){
 const total=thermalAmount(o.total??o.valorTotal??o.valores?.total),r=o.recebimentosERP||o.receivables,f=o.encomendaSazonal||o.seasonal;
 if(isBonus(o))return {label:'BONIFICADO — SEM COBRANÇA',received:0,due:0,bonus:true,seasonal:!!f};
 if(total===null||total<0)return null;
 let received=null;
 const rc=thermalAmount(r?.receivedCents);
 if(rc!==null&&rc>=0)received=thermalRound(rc/100);
 else if(f&&(thermalAmount(f.depositPaid)!==null||thermalAmount(f.balancePaid)!==null))received=thermalRound(Math.max(0,thermalAmount(f.depositPaid)??0)+Math.max(0,thermalAmount(f.balancePaid)??0));
 if(received===null)return f?{label:'ENCOMENDA — CONFERIR RECEBIMENTOS',received:null,due:null,seasonal:true}:null;
 const due=Math.max(0,thermalRound(total-received));
 return {label:due===0?'PAGO':received>0?'PAGAMENTO PARCIAL':'PENDENTE — NÃO PAGO',received,due,seasonal:!!f,deposit:thermalAmount(f?.depositDue)};
}
function paymentLabel(o){
 const info=receiptPaymentInfo(o);if(info)return info.label;
 const report=String(o.pagamentoPix?.status||o.payload?.pagamentoPix?.status||'').toUpperCase();
 if(report==='INFORMADO_PELO_CLIENTE')return 'PENDENTE — CLIENTE INFORMOU PIX; CONFERIR EXTRATO';
 const pay=o.mercadoPago||o.payload?.mercadoPago;
 const st=String(pay?.status||o.statusPagamento||o.pagamentoStatus||o.pagamento?.status||'').toUpperCase();
 if(['APROVADO','APPROVED','PAGO','PAID'].includes(st))return 'PAGO';
 if(['ESTORNADO','REFUNDED','CHARGED_BACK'].includes(st))return 'PENDENTE — PAGAMENTO ESTORNADO';
 return 'PENDENTE — NÃO PAGO';
}
function thermalAmount(v){if(v===null||v===undefined||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null}
function thermalRound(v){return Math.round((v+Number.EPSILON)*100)/100}
function thermalMoney(v){return Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}
function thermalQty(v){const n=thermalAmount(v);return n===null?'1':String(n).replace('.',',')}
function thermalLine(i){
 const q=thermalAmount(i.quantidade??i.qtd)??1;
 const unit=thermalAmount(i.precoUnitario??i.preco_unitario??i.preco??i.valorUnitario);
 const paid=thermalAmount(i.total)??(unit===null?null:thermalRound(q*unit));
 const original=thermalAmount(i.totalOriginal)??(thermalAmount(i.precoUnitarioOriginal)!==null?thermalRound(q*thermalAmount(i.precoUnitarioOriginal)):null);
 const economy=thermalAmount(i.economia);
 const gross=original??(paid!==null&&economy!==null?thermalRound(paid+Math.max(0,economy)):paid);
 return{q,unit:unit??(paid!==null&&q>0?thermalRound(paid/q):null),paid,gross,savings:paid===null?null:Math.max(0,thermalRound((gross??paid)-paid))};
}
function thermalNotes(value){
 return String(value||'')
   .replace(/\[\s*DISPONIBILIDADE A CONFIRMAR[^\]]*\]/gi,'')
   .replace(/\[\s*PRODUTO SOB ENCOMENDA[^\]]*\]/gi,'')
   .split('\n').map(s=>s.trim()).filter(Boolean).join('\n').trim();
}
function receipt(o){
 o={...(o.payload||{}),...o};
 const c=o.cliente||{}, e=o.entrega||{}, its=[...(Array.isArray(o.itens)?o.itens:[]),...(Array.isArray(o.adicionaisEcommerce)?o.adicionaisEcommerce:[])],lines=its.map(thermalLine);
 const payInfo=receiptPaymentInfo(o),test=isPrintTest(o), paid=paymentLabel(o)==='PAGO',pix=/PIX/i.test(String(o.formaPagamento||'')),pendingFreight=String(o.freteStatus||'').toUpperCase()==='COTACAO_PENDENTE';
 const forbiddenPayment=/AGUARDANDO_CLIENTE_REVISAO|REVISAO_RECUSADA|SUBSTITUIDO|CANCELADO|REJEITADO/.test(String(o.status||'').toUpperCase());
 const totalOfficial=thermalAmount(o.total??o.valorTotal??o.valores?.total);
 const freight=Math.max(0,thermalAmount(o.valorFrete??o.frete)??0);
 const originals=lines.map(x=>x.gross),priced=originals.length>0&&originals.every(x=>x!==null);
 const originalSum=priced?thermalRound(originals.reduce((a,b)=>a+b,0)):null;
 const gross=thermalAmount(o.subtotalOriginal)??originalSum??thermalAmount(o.subtotal);
 const originalProducts=gross===null?null:Math.max(0,thermalRound(gross));
 const discount=originalProducts===null||totalOfficial===null?null:Math.max(0,thermalRound(originalProducts+freight-totalOfficial));
 const observations=thermalNotes(o.observacao||o.obs);
 const showPrice=v=>v===null?'Conferir valor no ERP':thermalMoney(v);
 const items=its.map((i,n)=>{
   const l=lines[n],name=i.nome||i.produtoNome||i.descricao||i.produto?.nome||'Produto';
   return `<div class="item"><b>${esc(thermalQty(l.q))} × ${esc(name)}</b><div class="detail">Unit. original: <b>${esc(showPrice(thermalAmount(i.precoUnitarioOriginal)??(l.gross!==null&&l.q>0?thermalRound(l.gross/l.q):l.unit)))}</b> · Item: <b>${esc(showPrice(l.gross))}</b></div>${i.observacao||i.obs?`<div class="note">${esc(i.observacao||i.obs)}</div>`:''}</div>`;
 }).join('');
  // O backend é a autoridade para cobrança. A comanda não cria preços nem reaplica descontos.
  const promotionalFromItems=thermalRound(lines.reduce((sum,l)=>sum+(l.savings||0),0));
  const promoConfigured=thermalAmount(o.descontoPromocional??o.valores?.descontoPromocional);
  const promo=discount===null?0:Math.min(discount,Math.max(promotionalFromItems,promoConfigured??0));
  const coupon=discount===null?0:Math.min(Math.max(0,discount-promo),Math.max(0,thermalAmount(o.descontoCupom??o.cupom?.desconto)??0));
  const cashback=discount===null?0:Math.min(Math.max(0,thermalRound(discount-promo-coupon)),Math.max(0,thermalAmount(o.cashbackDiscount??o.cashback?.used)??0));
  const otherDiscount=discount===null?0:Math.max(0,thermalRound(discount-promo-coupon-cashback));
  const moneyRow=(label,value)=>value>0?'<div>'+label+': <b>-'+esc(thermalMoney(value))+'</b></div>':'';
  const chargeLabel=pendingFreight?'TOTAL ATUAL (FRETE PENDENTE)':forbiddenPayment?'VALOR EM REVISÃO — NÃO COBRAR':payInfo?'TOTAL DO PEDIDO':pix&&!paid?'PIX A COBRAR':pix?'VALOR DO PIX':'TOTAL DO PEDIDO';
  const paymentRows=payInfo&&!forbiddenPayment&&!pendingFreight?(payInfo.bonus?'<div><b>Bonificação / consumo próprio — não cobrar.</b></div>':payInfo.received===null?'<div><b>Conferir sinal e saldo no ERP antes de cobrar.</b></div>':'<div>Recebido: <b>'+esc(thermalMoney(payInfo.received))+'</b></div>'+(payInfo.deposit!==null&&payInfo.deposit!==undefined?'<div>Sinal previsto: <b>'+esc(thermalMoney(payInfo.deposit))+'</b></div>':'')+'<div class="charge">SALDO A RECEBER: '+esc(thermalMoney(payInfo.due))+'</div>'+(payInfo.due===0?'<div><b>Pagamento confirmado — não cobrar novamente.</b></div>':'')):'';
  const financial=`<div class="line total"><b>VALORES DO PEDIDO</b>${originalProducts!==null?`<div>Produtos (valor original): <b>${esc(thermalMoney(originalProducts))}</b></div>`:''}${moneyRow('Promoções / packs',promo)}${moneyRow('Cupom',coupon)}${moneyRow('Cashback utilizado',cashback)}${moneyRow('Outros descontos',otherDiscount)}<div>Frete: <b>${pendingFreight?'A calcular':esc(thermalMoney(freight))}</b></div><div class="charge"><b>${chargeLabel}: ${esc(showPrice(totalOfficial))}</b></div>${pix&&!payInfo?.bonus&&!paid?`<div>Chave Pix (CNPJ): <b>69.195.483/0001-23</b></div>`:''}${paymentRows}${pendingFreight||forbiddenPayment||totalOfficial===null?'<div><b>ATENÇÃO: NÃO COBRAR antes da confirmação do valor e da aprovação do pedido.</b></div>':payInfo?'':paid?'<div><b>Pagamento confirmado — não cobrar novamente.</b></div>':pix?'<div>Pagamento Pix pendente de conferência.</div>':''}</div>`;
 return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Separação ${esc(o.codigo||o.code||o.id)}</title><style>@page{size:auto;margin:0}*{box-sizing:border-box}body{width:72mm;max-width:100%;margin:0 auto;padding:2mm 1mm;color:#000;background:#fff;font:600 13px Arial,sans-serif;overflow-wrap:anywhere}h1{font-size:20px;margin:8px 0}h2{font-size:16px;margin:6px 0}.center{text-align:center}.line{border-top:1px dashed #000;margin:9px 0;padding-top:8px}.item{margin:9px 0;font-size:15px}.detail{font-size:12px;margin-top:3px}.note{white-space:pre-wrap;font-size:13px}.total{font-size:13px}.total div{padding:3px 0}.charge{font-size:17px;border:2px solid #000;padding:7px!important;margin-top:7px}small{font-size:11px}</style><body><div class="center"><b>CASEIRINHO MASSAS ARTESANAIS</b><h1>PEDIDO DO CASEIRINHO</h1><h2>COMANDA DE SEPARAÇÃO</h2>${test?'<h2>*** TESTE ***</h2>':''}</div><h1>Pedido ${esc(o.codigo||o.code||o.id)}</h1><small>${esc(new Date().toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}))}</small><h2 class="line">PAGAMENTO: ${esc(paymentLabel(o))}</h2>${String(o.pagamentoPix?.status||'').toUpperCase()==='INFORMADO_PELO_CLIENTE'?'<div class="line"><b>CLIENTE AVISOU QUE PAGOU PIX. CONFERIR NO EXTRATO ANTES DE MARCAR COMO PAGO.</b></div>':''}<div class="line"><b>Cliente:</b> ${esc(c.nome||'Não informado')}<br><b>Telefone:</b> ${esc(c.telefone||'-')}<br><b>${esc(o.modalidade||'Modalidade não informada')}</b><br>Data: ${esc(o.dataAtendimento||'-')}<br>Horário: ${esc(o.horarioEntrega||o.horario||'A combinar')}</div><div class="line">${items||'Itens não informados'}</div>${financial}${observations?`<div class="line note"><b>OBSERVAÇÕES:</b><br>${esc(observations)}</div>`:''}${String(o.modalidade).toUpperCase()==='ENTREGA'?`<div class="line"><b>Entrega:</b><br>${esc([e.logradouro||e.rua||e.endereco,e.numero,e.complemento,e.bairro,e.cidade,e.uf,e.cep].filter(Boolean).join(', ')||'Endereço não informado')}${e.referencia||e.pontoReferencia?'<br>Referência: '+esc(e.referencia||e.pontoReferencia):''}</div>`:''}<div class="line">Pagamento: ${esc(typeof o.formaPagamento==='string'?o.formaPagamento:'Consultar pedido')}<br>Status do pedido: ${esc(o.status||'-')}</div><div class="line center">Conferir itens e valores antes de embalar</div></body></html>`;
}
function send(o){return sendHtml(receipt(o))}
function sendHtml(html){return new Promise((resolve,reject)=>{
 const f=document.createElement('iframe');f.title='Comanda térmica';f.style.cssText='position:fixed;left:-10000px;top:0;width:80mm;height:200mm;border:0';
 let timer,done=false;const finish=err=>{if(done)return;done=true;clearTimeout(timer);f.remove();err?reject(err):resolve()};
 timer=setTimeout(()=>finish(Error('Navegador não confirmou o término da impressão. Confira a impressora antes de reimprimir.')),90000);
 f.onload=()=>{if(done)return;try{f.contentWindow.addEventListener('afterprint',()=>finish(),{once:true});f.contentWindow.focus();f.contentWindow.print()}catch(e){finish(e)}};
 f.srcdoc=html;document.body.appendChild(f);
})}
function status(m){const e=document.getElementById('ctStatus');if(e)e.textContent=m;const p=document.getElementById('stationDispatchStatus');if(p)p.textContent=m;stationStatus()}
async function exclusive(fn){
 if(!navigator.locks){status('Impressão automática requer Chrome atualizado.');return false}
 return navigator.locks.request('caseirinho-thermal-dispatch',{ifAvailable:true},lock=>lock?fn():false);
}
async function tick(){
 if(busy||!logged()||/Android|iPhone|iPad/i.test(navigator.userAgent||'')||(station&&remote===null))return;busy=true;
 try{await exclusive(async()=>{
 const s=read(KEY,initial());s.seen=s.seen||{};if(!s.enabled)return;
 const pending=Array.isArray(s.pending)?s.pending:[];
 const next=orders().filter(o=>id(o)&&((pending.includes(id(o))&&!['encaminhado','falha'].includes(s.seen[id(o)]))||(!s.seen[id(o)]&&!cancelled(o)&&created(o)>=s.since))).sort((a,b)=>created(a)-created(b))[0];
 if(!next)return;
 // Browser printing cannot confirm physical output. Record before dispatch to
 // prevent reloads / other tabs from automatically duplicating a receipt.
 s.seen[id(next)]='encaminhado';s.last=id(next);s.lastError='';s.pending=pending.filter(k=>k!==id(next));save(s);announce();
 status('Comanda encaminhada ao navegador. Confira a saída na POS-80.');
 try{await send(next);status('Pedido '+id(next)+' encaminhado. Confira a saída física.')}catch(e){s.seen[id(next)]='falha';s.lastError='Pedido '+id(next)+': '+e.message+' Use Reimprimir pedido.';s.enabled=false;save(s);status(s.lastError)}
 })}catch(e){status('Impressão pausada: '+e.message)}finally{busy=false}
}
function dialog(){
 if(central&&!logged()){status('Entre novamente na Central para configurar a impressão.');return;}
 document.getElementById('ctDialog')?.remove();const d=document.createElement('dialog');d.id='ctDialog';
 d.style.cssText='box-sizing:border-box;width:min(560px,94vw);max-height:85dvh;overflow:auto;border:0;border-radius:16px;padding:18px;font:15px system-ui;color:#172033;background:#fff';
 d.innerHTML=`<h2 style="margin-top:0">Impressão de comandas · POS-80</h2><p>Comanda de separação em papel de 80 mm. Use a impressora <b>POS-80 11.2.0.0 (Copiar 1)</b> como destino no Chrome.</p><ol><li>Primeiro clique em <b>Imprimir teste</b>, selecione a POS-80, papel 80 mm e desative cabeçalhos e rodapés.</li><li>Para sair sem confirmação, feche todas as janelas do Chrome e abra o Monitor pelo atalho de impressão abaixo. O atalho usa o modo de impressão automática do Chrome.</li><li>Volte aqui e ative os novos pedidos neste computador.</li></ol><p>Mantenha o computador ligado e conectado à internet. ${central?'Mantenha a Central aberta ou minimizada, mesmo ao navegar em outros módulos.':'Com o ERP fechado, mantenha o Monitor de Impressão aberto ou minimizado.'} A opção vale apenas neste navegador. Use somente um computador para imprimir.</p><p><a href="https://jonataspos90-source.github.io/caseirinho-erp/terminal-impressao.html" target="_blank" rel="noopener">Abrir Monitor de Impressão (funciona com o ERP fechado)</a></p><p><a href="https://jonataspos90-source.github.io/caseirinho-erp/Caseirinho-Impressao.cmd" download>Baixar atalho de impressão para Windows</a></p><label><input id="ctEnabled" type="checkbox"> Imprimir automaticamente os novos pedidos do app</label><p id="ctStatus" role="status"></p><div style="display:flex;gap:8px;flex-wrap:wrap"><button id="ctSound">Ativar e testar som</button><button id="ctToday">Imprimir pedidos de hoje pendentes de envio</button><button id="ctTest">Imprimir teste</button><select id="ctOrder" aria-label="Pedido para reimprimir"></select><button id="ctReprint">Reimprimir pedido</button><button id="ctClose">Fechar</button></div><p style="font-size:12px">Ao ativar, os pedidos já existentes não serão impressos. Cada novo pedido é encaminhado uma vez, inclusive pedidos de teste identificados. O navegador não confirma se saiu papel: se faltar papel ou você cancelar a janela, use Reimprimir. A comanda de separação não confirma pagamento nem aceita o pedido.</p>`;
 document.body.appendChild(d);
 const s=read(KEY,initial());d.querySelector('#ctEnabled').checked=s.enabled;const mobile=/Android|iPhone|iPad/i.test(navigator.userAgent||'');if(mobile||!navigator.locks){d.querySelector('#ctEnabled').disabled=true;d.querySelector('#ctToday').disabled=true;}
 status(/Android|iPhone|iPad/i.test(navigator.userAgent||'')?'No celular, consulte o monitor. Para impressão automática silenciosa na POS-80 USB, utilize o computador Windows.':s.enabled?'Ativado neste navegador. Aguardando novos pedidos.':'Desativado. Faça o teste antes de ativar.');
 const select=d.querySelector('#ctOrder');const refreshOrders=()=>{const previous=select.value;select.replaceChildren();orders().slice().sort((a,b)=>created(b)-created(a)).slice(0,100).forEach(o=>{const op=document.createElement('option');op.value=id(o);op.textContent=String(o.codigo||o.code||o.id)+' · '+String(o.cliente?.nome||'Cliente');select.appendChild(op)});if([...select.options].some(o=>o.value===previous))select.value=previous};refreshOrders();if(central){lastPoll=0;pullStation().then(refreshOrders);}
 d.querySelector('#ctEnabled').onchange=async ev=>{const checked=ev.target.checked;try{await exclusive(async()=>{const s=read(KEY,initial());s.enabled=checked;if(checked&&!s.since){s.since=Date.now();s.seen=s.seen||{};for(const o of orders())if(id(o)&&!s.seen[id(o)])s.seen[id(o)]='anterior'}save(s);status(checked?'Ativado para novos pedidos.':'Desativado.')})}catch(e){ev.target.checked=false;status(e.message)}};
 const manual=async(o,b)=>{if(busy)return status('Aguarde a impressão em andamento.');busy=true;b.disabled=true;try{const sent=await exclusive(()=>send(o));if(sent===false)return status('Outro monitor está imprimindo. Tente novamente.');status('Teste/comanda encaminhado. Confirme a saída na impressora.')}catch(e){status(e.message)}finally{busy=false;b.disabled=false}};
 d.querySelector('#ctSound').onclick=enableSound;
 d.querySelector('#ctToday').onclick=enqueueToday;
 d.querySelector('#ctTest').onclick=e=>manual({id:'TESTE',codigo:'TESTE DE IMPRESSÃO',test:true,cliente:{nome:'Teste Caseirinho'},modalidade:'RETIRADA',status:'TESTE — SEM VENDA',itens:[{nome:'Item de teste — não preparar',quantidade:1}],observacao:'Se esta comanda saiu legível, a impressão térmica está funcionando.'},e.target);
 d.querySelector('#ctReprint').onclick=e=>{const o=orders().find(x=>id(x)===select.value);if(o)manual(o,e.target)};
 d.querySelector('#ctClose').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());d.showModal();
}

const orderCode=o=>String(o.codigo||o.code||o.payload?.codigo||o.payload?.code||'');
const merged=o=>({...o.payload,...o});
const isRejected=o=>/CANCEL|REJEIT|RECUSAD|REJECT|ESTORNAD|SUBSTITUID/.test(String(o.status||o.payload?.status||'').toUpperCase())||!!(o.deleted_at||o.deletedAt);
const isCompleted=o=>/ENTREGUE|RETIRADO|CONCLU[IÍ]D|FINALIZADO|COMPLETED|DELIVERED/.test(String(o.status||o.payload?.status||'').toUpperCase());
function batchReceipt(rows){
 const pages=rows.map(receipt),first=pages[0];
 const style=first.split('<style>')[1].split('</style>')[0];
 const body=pages.map(page=>'<section class="ct-batch-order">'+page.split('<body>')[1].split('</body>')[0]+'</section>').join('');
 return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Comandas Caseirinho — '+rows.length+' pedido(s)</title><style>'+style+'.ct-batch-order{page-break-after:always;break-after:page}.ct-batch-order:last-child{page-break-after:auto;break-after:auto}.item,.charge{break-inside:avoid;page-break-inside:avoid}</style></head><body>'+body+'</body></html>';
}
function chooseSeasonal(data,mode,q,filter,campaign){
 const rows=Array.isArray(data.orders)?data.orders:[],bonuses=Array.isArray(data.bonifications)?data.bonifications:[];
 const match=o=>[o.code,o.name,o.phone,o.seasonal?.campaignTitle,o.campaignTitle].join(' ').toLowerCase().includes(q);
 const belongs=o=>!campaign||String(o.seasonal?.campaignId||o.campaignId||'')===campaign;
 const open=o=>!isRejected(o)&&!isCompleted(o);
 const normal=rows.filter(o=>o.seasonal?.campaignId&&match(o)&&belongs(o)&&!isRejected(o)&&(filter==='completed'?isCompleted(o):open(o)&&(filter==='all'||filter==='deposit'&&o.seasonal.depositStatus!=='PAID'||filter==='paid'&&o.seasonal.depositStatus==='PAID'||filter==='balance'&&o.seasonal.depositStatus==='PAID'&&o.seasonal.balanceStatus!=='PAID')));
 const bonus=bonuses.filter(o=>match(o)&&belongs(o)&&!isRejected(o)&&(filter==='completed'?isCompleted(o):filter==='all'&&open(o)));
 return [...normal,...bonus];
}
function chooseGeneral(rows,fulfillment,q,filter){
 return rows.filter(x=>{
  const v=fulfillment?.get?.(String(x.code)),status=String(v?.status||x.status||'').toUpperCase();
  const match=[x.code,x.name,x.phone,...(x.items||[]).map(i=>i.name)].join(' ').toLowerCase().includes(q);
  if(!match||isRejected({...x,status}))return false;
  const completed=!!v?.completed||isCompleted({...x,status});
  if(filter==='COMPLETED')return completed;
  if(completed)return false;
  return filter==='all'||x.integration_status===filter||filter==='NEW'&&['NOVO','PENDENTE','AGUARDANDO_ANALISE','AGUARDANDO_COTACAO_FRETE'].includes(status)||filter==='READY'&&['ACEITO','ABERTO','PRONTO'].includes(status)||filter==='CASHBACK_PENDING'&&v?.approval==='PENDENTE'||filter==='CASHBACK_GRANTED'&&Number(v?.credit)>0;
 });
}
async function freshPrintOrders(token){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  const res=await fetch('https://john-cloud-api-production.up.railway.app/api/v1/admin/store/orders?status=TODOS&limit=500',{cache:'no-store',headers:{Authorization:'Bearer '+token},signal:controller.signal});
  if(!res.ok)throw Error('Não foi possível consultar os pedidos ('+res.status+').');
  const data=await res.json();if(!Array.isArray(data.orders))throw Error('Resposta de pedidos incompleta.');
  if(stationSession()?.token!==token)throw Error('A sessão da Central mudou. Entre novamente.');
  return data.orders;
 }finally{clearTimeout(timer)}
}
function prepareBatch(selected,raw,completed){
 const byCode=new Map(raw.map(o=>[orderCode(o),merged(o)])),rows=[],missing=[],seen=new Set();
 for(const x of selected){
  const code=orderCode(x);if(!code||seen.has(code))continue;seen.add(code);
  const o=byCode.get(code);if(!o){missing.push(code);continue;}
  if(isRejected(o)||isCompleted(o)!==completed)continue;
  const value={...o,codigo:code,encomendaSazonal:o.encomendaSazonal||x.seasonal,recebimentosERP:o.recebimentosERP||x.receivables,bonificacao:o.bonificacao||x.bonificacao,bonusStatus:x.bonusStatus||o.bonusStatus};
  if(isPrintTest(value))continue;
  if(!Array.isArray(value.itens)||!value.itens.length){missing.push(code);continue;}
  rows.push(value);
 }
 if(missing.length)throw Error('Não foi possível validar os itens de '+missing.length+' pedido(s): '+missing.slice(0,8).join(', ')+'. Atualize a lista ou restrinja os filtros; nenhuma comanda foi enviada.');
 return rows.sort((a,b)=>String(a.dataAtendimento||'').localeCompare(String(b.dataAtendimento||''))||String(a.modalidade||'').localeCompare(String(b.modalidade||''))||orderCode(a).localeCompare(orderCode(b),undefined,{numeric:true}));
}
async function printBatch(mode,button){
 const session=stationSession(),bridge=window.CaseirinhoHoursBridge;
 if(!session||!bridge){alert('Entre na Central e atualize a lista antes de imprimir.');return;}
 if(busy){bridge.toast('Aguarde a impressão em andamento.',true);return;}
 busy=true;button.disabled=true;const original=button.textContent;button.textContent='Consultando pedidos…';
 const say=(msg,error=false)=>{status(msg);bridge.toast(msg,error)};
 try{
  let selected,filter;
  if(mode==='orders'){
   filter=document.getElementById('orderFilter')?.value||'all';
   const q=(document.getElementById('orderSearch')?.value||'').trim().toLowerCase();
   const data=await bridge.api('orders');
   if(!Array.isArray(data.orders))throw Error('Lista de pedidos indisponível.');
   selected=chooseGeneral(data.orders,bridge.st.fulfillment,q,filter);
  }else{
   filter=mode==='season-active'?'all':document.getElementById('seasonOrderFilter')?.value||'all';
   if(filter==='history'){say('Pedidos rejeitados ou excluídos não são impressos.',true);return;}
   const q=mode==='season-active'?'':(document.getElementById('seasonOrderSearch')?.value||'').trim().toLowerCase();
   const campaign=mode==='season-active'&&document.querySelector('[data-workspace="management"].active')?document.getElementById('sgCampaign')?.value||'':'';
   const data=await bridge.api('seasonal-orders');
   if(!Array.isArray(data.orders))throw Error('Lista de encomendas indisponível.');
   selected=chooseSeasonal(data,mode,q,filter,campaign);
  }
  const current=await freshPrintOrders(session.token);
  const rows=prepareBatch(selected,current,filter==='completed'||filter==='COMPLETED');
  if(!rows.length){say('Nenhum pedido válido neste filtro para impressão.',true);return;}
  if(!confirm('Imprimir '+rows.length+' comanda(s) de 80 mm? Confira se a POS-80 está selecionada. A impressão não altera status, pagamentos ou estoque.'))return;
  button.textContent='Imprimindo '+rows.length+'…';
  const html=batchReceipt(rows);
  const sent=navigator.locks?await exclusive(()=>sendHtml(html)):await sendHtml(html);
  if(sent===false){say('Outro monitor está imprimindo. Aguarde e tente novamente.',true);return;}
  say(rows.length+' comanda(s) encaminhada(s) ao navegador. Confira a saída física na POS-80.');
 }catch(e){say('Impressão em lote: '+e.message,true);}finally{busy=false;button.disabled=false;button.textContent=original}
}
document.addEventListener('click',e=>{const button=e.target.closest?.('[data-thermal-batch]');if(button)printBatch(button.dataset.thermalBatch,button)});

function mount(){
 if(central){stationStatus();const button=document.getElementById('stationSettings');if(button)button.onclick=dialog;if(!logged())document.getElementById('ctDialog')?.remove();return}
 const old=document.getElementById('ctLauncher');if(!logged()){old?.remove();document.getElementById('ctDialog')?.remove();return}if(old)return;
 const b=document.createElement('button');b.id='ctLauncher';b.type='button';b.textContent='🖨 Comandas';b.style.cssText='position:fixed;bottom:70px;left:18px;z-index:2147482501;padding:12px 16px;background:#23523c;color:white;border:0;border-radius:16px;font:700 14px system-ui;box-shadow:0 4px 16px #0003';b.onclick=dialog;document.body.appendChild(b);
}
window.CaseirinhoThermal={receipt,paymentLabel,dialog,pullStation,isTest,dayOf,recoverTodayRows,enableSound,batchReceipt,chooseSeasonal,chooseGeneral,prepareBatch};
setInterval(()=>{mount();pullStation();tick()},2000);
if(station){pullStation();stationStatus();document.getElementById('stationLogin')?.addEventListener('submit',stationLogin);const button=document.getElementById('stationSettings');if(button)button.onclick=dialog;document.getElementById('stationSound')?.addEventListener('click',enableSound);}
})();
