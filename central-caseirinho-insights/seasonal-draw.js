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
let timer=null,stageRun=0,audio=null,sound=false;
const demoRoster=['Ana Silva','Bruno Costa','Camila Santos','Daniel Oliveira','Elisa Souza','Felipe Lima','Gabriela Alves','Helena Rocha','Igor Martins','Juliana Gomes','Lucas Ribeiro','Mariana Ferreira'].map((name,i)=>({name,number:[4,12,18,21,25,31,37,42,53,67,81,96][i]}));
function publicName(name){const parts=S(name).trim().split(/\s+/).filter(Boolean);return parts.length?parts[0]+(parts.length>1?' '+parts.slice(1).map(p=>p[0]+'.').join(' '):''):'Participante';}
function stageTone(freq,duration=.12,delay=0){
 if(!sound||!audio||audio.state!=='running')return;
 try{const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+delay;o.type='sine';o.frequency.value=freq;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.11,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+duration+.02);}catch(_){}
}
function toggleSound(){
 sound=!sound;
 if(sound){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error();audio=audio||new C();audio.resume().catch(()=>{});}catch(_){sound=false;}}
 $('sdSound').textContent=sound?'🔊 Som ligado':'🔇 Ativar som';$('sdSound').setAttribute('aria-pressed',String(sound));if(sound)stageTone(523,.2);
}
function fullscreen(){const stage=$('sdStage');try{if(document.fullscreenElement===stage){document.exitFullscreen()?.catch(()=>{});}else if(stage.requestFullscreen){stage.requestFullscreen()?.catch(()=>{});}}catch(_){}}
function present(demo){
 const rec=data?.record;if(!demo&&(session!==token()||rec?.status!=='RECORDED'))return;
 const winner=demo?demoRoster[6]:rec?.result?.winner;
 if(!winner){msg('O resultado registrado não contém um ganhador para apresentação.',true);return;}
 const roster=demo?demoRoster:A(rec.roster.entries),stage=$('sdStage');
 clearTimeout(timer);const run=++stageRun;
 const alive=()=>run===stageRun&&!stage.hidden&&(demo||session===token());
 const later=(fn,ms)=>{timer=setTimeout(()=>{if(alive())fn();else if(run===stageRun)exit();},ms);};
 $('sdStageMode').textContent=demo?'DEMONSTRAÇÃO • SEM VALIDADE':'RESULTADO OFICIAL REGISTRADO • '+rec.contest;
 $('sdStageTitle').textContent=demo?'Grande Sorteio de Natal • Ensaio':rec.title;
 $('sdStageAudit').textContent=demo?'Nomes fictícios. Nenhuma encomenda será sorteada.':'Certificado '+rec.certificate+' · Lista '+rec.roster.hash.slice(0,16)+'…';
 $('sdStagePhone').textContent='';$('sdStageNum').textContent='✦';$('sdStageName').textContent='É hora de celebrar!';
 $('sdStagePhase').textContent='CASEIRINHO × JOHN COSMÉTICOS';$('sdStageDetail').textContent='Obrigado por fazer parte da nossa história.';
 $('sdStageCount').textContent=roster.length+' participações';$('sdStageRoster').replaceChildren();$('sdConfetti').replaceChildren();
 $('sdReplay').hidden=true;stage.hidden=false;stage.classList.remove('revealed','countdown','rolling');stage.classList.add('intro');$('sdExit').focus();
 const pageSize=8,pages=Math.ceil(roster.length/pageSize);
 function roll(page){
  stage.classList.remove('intro');stage.classList.add('rolling');
  if(page>=pages){countdown(5);return;}
  $('sdStagePhase').textContent='QUEM ESTÁ NA TORCIDA?';$('sdStageNum').textContent='✦';
  $('sdStageName').textContent='Boa sorte a todos!';
  $('sdStageDetail').textContent='Conheça as participações da lista '+(demo?'fictícia':'congelada')+' — sem eliminação';
  $('sdStageCount').textContent='Participações '+(page*pageSize+1)+'–'+Math.min(roster.length,(page+1)*pageSize)+' de '+roster.length;
  $('sdStageRoster').innerHTML=roster.slice(page*pageSize,(page+1)*pageSize).map((e,i)=>'<div class="sd-participant" style="--delay:'+i*70+'ms"><b>'+esc(pad(e.number))+'</b><span>'+esc(publicName(e.name))+'</span></div>').join('');
  stageTone(440,.1);later(()=>roll(page+1),2600);
 }
 function countdown(n){
  stage.classList.remove('rolling','intro');stage.classList.add('countdown');
  $('sdStageRoster').replaceChildren();$('sdStagePhase').textContent='O GRANDE MOMENTO CHEGOU';
  $('sdStageDetail').textContent='Vamos revelar o resultado '+(demo?'da demonstração':'já registrado')+'!';
  $('sdStageCount').textContent='🍀 Cruze os dedos!';
  $('sdStageName').textContent=n>0?'Quem será?':'E o número contemplado é…';
  $('sdStageNum').textContent=n>0?String(n):'••';
  stageTone(n>0?440+(5-n)*65:784,.22);
  if(n>0)later(()=>countdown(n-1),1000);else later(reveal,1800);
 }
 function reveal(){
  stage.classList.remove('countdown','rolling','intro');stage.classList.add('revealed');
  $('sdStagePhase').textContent='🏆 TEMOS UM GANHADOR!';
  $('sdStageNum').textContent=pad(winner.number);$('sdStageName').textContent=publicName(winner.name);
  $('sdStageDetail').textContent='Parabéns! Você é a estrela desta celebração.';
  $('sdStageCount').textContent='🎉 Obrigado a todos que participaram!';$('sdStagePhone').textContent=demo?'Resultado fictício — apenas ensaio.':'A equipe Caseirinho entrará em contato com o ganhador.';
  const colors=['#ffe08a','#ff5474','#78e9bc','#fff','#7ecbff','#e2aaff'];
  for(let i=0;i<54;i++){const el=document.createElement('i');el.style.cssText='--x:'+((i*37)%100)+'%;--spin:'+((i%2?1:-1)*(180+i*9))+'deg;--delay:'+((i*73)%900)+'ms;--duration:'+(2600+(i*47)%1600)+'ms;--color:'+colors[i%colors.length];$('sdConfetti').appendChild(el);}
  [523,659,784,1047].forEach((freq,i)=>stageTone(freq,.38,i*.13));
  $('sdReplay').hidden=false;$('sdReplay').onclick=()=>present(demo);
 }
 later(()=>roll(0),2400);
}
function exit(){
 clearTimeout(timer);stageRun++;const stage=$('sdStage');if(!stage)return;
 if(document.fullscreenElement===stage)document.exitFullscreen()?.catch(()=>{});
 stage.hidden=true;stage.classList.remove('revealed','rolling','countdown','intro');
 for(const id of ['sdStageName','sdStagePhone','sdStageNum','sdStageDetail','sdStageCount','sdStagePhase','sdStageAudit','sdStageTitle','sdStageMode'])$(id).textContent='';
 $('sdStageRoster').replaceChildren();$('sdConfetti').replaceChildren();$('sdReplay').hidden=true;
 if(audio&&audio.state==='running')audio.suspend().catch(()=>{});sound=false;$('sdSound').textContent='🔇 Ativar som';$('sdSound').setAttribute('aria-pressed','false');
}
function bind(){if(!$('seasonDrawPanel'))return;$('sdCampaign').onchange=load;$('sdPaid').onchange=load;$('sdRefresh').onclick=open;$('sdFreezeForm').onsubmit=e=>submit(e,'freeze');$('sdResultForm').onsubmit=e=>submit(e,'result');$('sdDemo').onclick=()=>present(true);$('sdPresent').onclick=()=>present(false);$('sdExit').onclick=exit;$('sdSound').onclick=toggleSound;$('sdFull').onclick=fullscreen;document.addEventListener('keydown',e=>{if(e.key==='Escape')exit()});window.addEventListener('caseirinho:view-changed',exit);$('logoutBtn')?.addEventListener('click',()=>{exit();data=null;session='';seq++;});}
window.CaseirinhoDraw={open};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();