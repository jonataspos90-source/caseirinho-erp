/* Apuração oficial e apresentação. Demonstração usa somente dados fictícios. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),S=x=>String(x??''),A=x=>Array.isArray(x)?x:[];
const esc=x=>S(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=(p,o)=>window.CaseirinhoSeasonMerchBridge.api('seasonal-draws'+p,o),token=()=>window.CaseirinhoSeasonMerchBridge?.st?.token||'';
let data=null,session='',seq=0,busy=false;
const msg=(x,error=false)=>{$('sdStatus').textContent=x;$('sdStatus').className='notice'+(error?' error':'');};
const card=(l,n)=>'<div class="sd-stat"><small>'+esc(l)+'</small><strong>'+esc(n)+'</strong></div>';
const pad=n=>String(n).padStart(2,'0');
function render(){
 const d=data;if(!d)return;const rec=d.record,r=rec?.roster||d.roster,closed=!!rec;
 $('sdStats').innerHTML=card('Encomendas',r.total)+card('Participações',r.entries.length)+card('Números distintos',r.distinct)+card('Repetições',r.duplicates.length);
 const nums=new Map();for(const e of r.entries)nums.set(e.number,(nums.get(e.number)||0)+1);
 $('sdNumbers').innerHTML=Array.from({length:100},(_,i)=>{const n=i+1,count=nums.get(n)||0;return '<span class="'+(count>1?'repeat':count?'used':'')+'" title="'+count+' participação(ões)">'+pad(n)+(count>1?'<small>×'+count+'</small>':'')+'</span>'}).join('');
 $('sdExclusions').textContent='Excluídos: '+r.excluded.cancelled+' cancelados/rejeitados · '+r.excluded.test+' testes · '+r.excluded.unpaid+' sem sinal (quando exigido) · '+(r.excluded.belowMinimum||0)+' abaixo de R$ 80 · '+r.excluded.missing+' sem dados/número válido.';
 $('sdHash').textContent=r.hash;$('sdRows').innerHTML=r.entries.map(e=>'<tr><td>'+pad(e.number)+'</td><td>'+esc(e.code)+'</td><td>'+esc(e.name)+'</td><td>•••• '+esc(e.last4)+'</td></tr>').join('');
 $('sdFreezeForm').hidden=closed;$('sdResultForm').hidden=rec?.status!=='FROZEN';$('sdPresent').hidden=rec?.status!=='RECORDED';$('sdPaid').disabled=closed;
 if(closed)$('sdPaid').checked=rec.paidOnly;
 $('sdFreeze').disabled=busy||closed||!r.entries.length||r.duplicates.length>0||r.excluded.missing>0;
 $('sdRecordInfo').textContent=closed?'Lista congelada em '+new Date(rec.frozenAt).toLocaleString('pt-BR')+' · Extração '+rec.contest+' · Certificado '+rec.certificate+(rec.status==='RECORDED'?' · Resultado registrado':''):'Lista preliminar, ainda não congelada.';
 $('sdResultNumber').textContent=rec?.result?pad(rec.result.number):'—';
 msg(closed?(rec.status==='RECORDED'?'Resultado registrado. Utilize o modo apresentação para gravar.':'Lista congelada. Aguarde a extração prevista.'):r.duplicates.length?'Há números repetidos. A apuração por número único está bloqueada; será necessário o desempate previsto no regulamento autorizado.':r.excluded.missing?'Existem pedidos sem número ou identificação válida. Confira o regulamento antes de prosseguir.':'Conferência disponível. A apuração oficial exige regulamento autorizado.',!closed&&(r.duplicates.length>0||r.excluded.missing>0));
}
async function load(){
 const t=token(),id=$('sdCampaign').value,run=++seq;if(!t||!id)return;data=null;session=t;$('sdFreeze').disabled=true;$('sdResultForm').hidden=true;$('sdPresent').hidden=true;msg('Conferindo encomendas e números…');$('sdStats').replaceChildren();$('sdNumbers').replaceChildren();$('sdRows').replaceChildren();$('sdExclusions').textContent='';$('sdHash').textContent='';$('sdRecordInfo').textContent='';
 try{const r=await api('/'+encodeURIComponent(id)+'?paidOnly='+$('sdPaid').checked);if(run!==seq||t!==token())return;data=r;render()}catch(e){if(run===seq)msg(e.message,true)}
}
async function open(){
 const t=token();if(!t)return;const old=session===t?$('sdCampaign').value:'';session=t;data=null;msg('Consultando campanhas…');
 try{const r=await api('');if(t!==token())return;const list=A(r.campaigns);$('sdCampaign').innerHTML='<option value="">Selecione a campanha</option>'+list.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.title)+'</option>').join('');
 if(list.some(c=>c.id===old))$('sdCampaign').value=old;else if(list.length===1)$('sdCampaign').value=list[0].id;
 if($('sdCampaign').value)await load();else msg('Escolha uma campanha para conferir os números.');
 }catch(e){msg(e.message,true)}
}
async function submit(e,action){
 e.preventDefault();if(busy||!data||session!==token())return;const d=data,t=token(),id=d.campaign.id;let body;
 if(action==='freeze'){
  const extraction=new Date($('sdExtraction').value);if(!Number.isFinite(extraction.getTime()))return msg('Informe a data da extração.',true);
  body={certificate:$('sdCertificate').value.trim(),regulation:$('sdRegulation').value.trim(),contest:$('sdContest').value.trim(),extractionAt:extraction.toISOString(),paidOnly:$('sdPaid').checked,hash:d.roster.hash,exactRule:$('sdRule').checked,confirm:true};
  if(!confirm('Congelar a lista uma única vez? Confira o regulamento autorizado e a data da extração.'))return;
 }else{
  body={number:Number($('sdOfficialNumber').value),source:$('sdSource').value.trim(),reference:$('sdReference').value.trim(),confirm:$('sdConfirmResult').checked};
  if(!confirm('Registrar o resultado informado da fonte oficial? Esta apuração não poderá ser repetida.'))return;
 }
 busy=true;const btn=action==='freeze'?$('sdFreeze'):$('sdRecord');btn.disabled=true;msg('Registrando auditoria…');
 try{const r=await api('/'+encodeURIComponent(id)+'/'+action,{method:'POST',body});if(t!==token()||$('sdCampaign').value!==id)return;if(!r.ok)throw Error('Registro não confirmado');data={...d,record:r.record};render()}catch(e){msg(e.message,true)}finally{busy=false;btn.disabled=false;if(data?.record)$('sdFreeze').disabled=true;}
}
let timer=null;
function present(demo){
 const rec=data?.record;if(!demo&&(session!==token()||rec?.status!=='RECORDED'))return;
 const winner=demo?{number:37,name:'Cliente Exemplo',last4:'1234',code:'DEMO'}:rec.result.winner;
 $('sdStageMode').textContent=demo?'DEMONSTRAÇÃO • SEM VALIDADE':'APURAÇÃO REGISTRADA • '+rec.contest;
 $('sdStageTitle').textContent=demo?'Ensaio da apresentação':rec.title;
 $('sdStageNum').textContent='••';$('sdStageName').textContent='Preparando a revelação…';$('sdStagePhone').textContent='';$('sdStageAudit').textContent=demo?'Dados fictícios. Nenhuma encomenda será sorteada.':'Certificado '+rec.certificate+' · Lista '+rec.roster.hash.slice(0,16)+'…';
 const stage=$('sdStage');stage.hidden=false;stage.classList.remove('revealed');$('sdExit').focus();
 clearTimeout(timer);timer=setTimeout(()=>{if(stage.hidden||(!demo&&session!==token()))return;$('sdStageNum').textContent=pad(winner.number);$('sdStageName').textContent=winner.name;$('sdStagePhone').textContent='Telefone final •••• '+winner.last4;stage.classList.add('revealed');},1800);
}
function exit(){clearTimeout(timer);$('sdStage').hidden=true;$('sdStageName').textContent='';$('sdStagePhone').textContent='';$('sdStageNum').textContent='';}
function bind(){if(!$('seasonDrawPanel'))return;$('sdCampaign').onchange=load;$('sdPaid').onchange=load;$('sdRefresh').onclick=open;$('sdFreezeForm').onsubmit=e=>submit(e,'freeze');$('sdResultForm').onsubmit=e=>submit(e,'result');$('sdDemo').onclick=()=>present(true);$('sdPresent').onclick=()=>present(false);$('sdExit').onclick=exit;document.addEventListener('keydown',e=>{if(e.key==='Escape')exit()});window.addEventListener('caseirinho:view-changed',exit);$('logoutBtn')?.addEventListener('click',()=>{exit();data=null;session='';seq++;});}
window.CaseirinhoDraw={open};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();