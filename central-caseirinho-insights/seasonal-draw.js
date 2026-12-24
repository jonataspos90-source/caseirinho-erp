/* Apresentação da lista e do resultado definitivo registrado. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),S=x=>String(x??''),A=x=>Array.isArray(x)?x:[];
const esc=x=>S(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=(p,o)=>window.CaseirinhoSeasonMerchBridge.api('seasonal-draws'+p,o),token=()=>window.CaseirinhoSeasonMerchBridge?.st?.token||'';
let data=null,session='',seq=0,busy=false;
const msg=(x,error=false)=>{$('sdStatus').textContent=x;$('sdStatus').className='notice'+(error?' error':'');};
const card=(l,n)=>'<div class="sd-stat"><small>'+esc(l)+'</small><strong>'+esc(n)+'</strong></div>';
const pad=n=>String(n).padStart(2,'0');
function resetWinner(){ $('sdShowWinner').disabled=true;$('sdWinnerHint').textContent='Aguardando o resultado definitivo.'; }
function render(){
 const d=data;if(!d)return;const rec=d.record,r=rec?.roster||d.roster,closed=!!rec;
 $('sdStats').innerHTML=card('Encomendas',r.total)+card('Participações',r.entries.length)+card('Números distintos',r.distinct)+card('Repetições',r.duplicates.length);
 const nums=new Map();for(const e of r.entries)nums.set(e.number,(nums.get(e.number)||0)+1);
 $('sdNumbers').innerHTML=Array.from({length:100},(_,i)=>{const n=i+1,count=nums.get(n)||0;return '<span class="'+(count>1?'repeat':count?'used':'')+'" title="'+count+' participação(ões)">'+pad(n)+(count>1?'<small>×'+count+'</small>':'')+'</span>'}).join('');
 $('sdExclusions').textContent='Excluídos: '+r.excluded.cancelled+' cancelados/rejeitados · '+r.excluded.test+' testes · '+r.excluded.unpaid+' sem sinal (quando exigido) · '+(r.excluded.belowMinimum||0)+' abaixo de R$ 80 · '+r.excluded.missing+' sem dados/número válido.';
 $('sdHash').textContent=r.hash;$('sdRows').innerHTML=r.entries.map(e=>'<tr><td>'+pad(e.number)+'</td><td>'+esc(e.code)+'</td><td>'+esc(e.name)+'</td><td>•••• '+esc(e.last4)+'</td></tr>').join('');
 $('sdFreezeForm').hidden=closed;$('sdResultForm').hidden=rec?.status!=='FROZEN';$('sdPresent').disabled=!r.entries.length;$('sdPresent').textContent=rec?.status==='RECORDED'?'🎬 Apresentar participantes e revelar ganhador':'🎬 Apresentar participantes';$('sdPresentHint').textContent=rec?.status==='RECORDED'?'Resultado registrado. Pronto para apresentação.':'Apresente os participantes. A revelação depende do resultado definitivo.';$('sdPaid').disabled=closed;
 $('sdShowWinner').disabled=rec?.status!=='RECORDED'||!rec?.result?.winner;$('sdWinnerHint').textContent=rec?.status==='RECORDED'?'Resultado definitivo registrado e bloqueado para edição.':'Ainda não há ganhador registrado. A apuração exige critério autorizado.';
 if(closed)$('sdPaid').checked=rec.paidOnly;
 $('sdFreeze').disabled=busy||closed||!r.entries.length||r.duplicates.length>0||r.excluded.missing>0;
 $('sdRecordInfo').textContent=closed?'Lista congelada em '+new Date(rec.frozenAt).toLocaleString('pt-BR')+' · Extração '+rec.contest+' · Certificado '+rec.certificate+(rec.status==='RECORDED'?' · Resultado registrado':''):'Lista preliminar, ainda não congelada.';
 $('sdResultNumber').textContent=rec?.result?pad(rec.result.number):'—';
 msg(closed?(rec.status==='RECORDED'?'Resultado registrado. Utilize o modo apresentação para gravar.':'Lista congelada. Aguarde a extração prevista.'):r.duplicates.length?'Há números repetidos. A apuração por número único está bloqueada; será necessário o desempate previsto no regulamento autorizado.':r.excluded.missing?'Existem pedidos sem número ou identificação válida. Confira o regulamento antes de prosseguir.':'Conferência disponível. A apuração oficial exige regulamento autorizado.',!closed&&(r.duplicates.length>0||r.excluded.missing>0));
}
async function load(){
 const t=token(),id=$('sdCampaign').value,run=++seq;if(!t||!id){data=null;resetWinner();$('sdPresent').disabled=true;return;}data=null;session=t;resetWinner();$('sdFreeze').disabled=true;$('sdResultForm').hidden=true;$('sdPresent').disabled=true;$('sdPresentHint').textContent='Conferindo os participantes…';msg('Conferindo encomendas e números…');$('sdStats').replaceChildren();$('sdNumbers').replaceChildren();$('sdRows').replaceChildren();$('sdExclusions').textContent='';$('sdHash').textContent='';$('sdRecordInfo').textContent='';
 try{const r=await api('/'+encodeURIComponent(id)+'?paidOnly='+$('sdPaid').checked);if(run!==seq||t!==token())return;data=r;render()}catch(e){if(run===seq)msg(e.message,true)}
}
async function open(){
 const t=token();if(!t)return;const old=session===t?$('sdCampaign').value:'';session=t;data=null;resetWinner();$('sdPresent').disabled=true;$('sdPresentHint').textContent='Consultando campanhas…';msg('Consultando campanhas…');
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
let timer=null,stageRun=0,audio=null,sound=false,musicTimer=null,musicStep=0,audioNodes=new Set(),showStarted=0;
function publicName(name){const parts=S(name).trim().split(/\s+/).filter(Boolean);return parts.length?parts[0]+(parts.length>1?' '+parts.slice(1).map(p=>p[0]+'.').join(' '):''):'Participante';}
function stageTone(freq,duration=.12,delay=0,volume=.11,wave='sine'){
 if(!sound||!audio||audio.state!=='running')return;
 try{const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+delay;o.type=wave;o.frequency.value=freq;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(audio.destination);audioNodes.add(o);o.onended=()=>audioNodes.delete(o);o.start(t);o.stop(t+duration+.02);}catch(_){}
}
// Trilha sintetizada localmente, sem arquivos externos.
function stopMusic(){
 clearTimeout(musicTimer);musicTimer=null;
 for(const node of audioNodes){try{node.stop();}catch(_){}}
 audioNodes.clear();
}
// Jingle Bells (James Lord Pierpont, 1857, domínio público), arranjo instrumental sintetizado.
const jingleBells=[
 [76,1],[76,1],[76,2],[76,1],[76,1],[76,2],
 [76,1],[79,1],[72,1.5],[74,.5],[76,4],
 [77,1],[77,1],[77,1.5],[77,.5],[77,1],[76,1],[76,1],[76,.5],[76,.5],
 [76,1],[74,1],[74,1],[76,1],[74,2],[79,2],
 [76,1],[76,1],[76,2],[76,1],[76,1],[76,2],
 [76,1],[79,1],[72,1.5],[74,.5],[76,4],
 [77,1],[77,1],[77,1],[77,1],[77,1],[76,1],[76,1],[76,.5],[76,.5],
 [79,1],[79,1],[77,1],[74,1],[72,4]
];
function musicTick(){
 if(!sound||$('sdStage').hidden||performance.now()-showStarted>=30000)return;
 const elapsed=performance.now()-showStarted,hz=n=>440*Math.pow(2,(n-69)/12);
 let next=260;
 if(elapsed<20000){
  const [note,beats]=jingleBells[musicStep%jingleBells.length],beat=.32;
  const duration=Math.min(beats*beat*.92,(20000-elapsed)/1000);
  if(duration>.025){
   stageTone(hz(note),duration,0,.08,'sine');
   stageTone(hz(note+12),Math.min(.12,duration),0,.023);
   stageTone(hz(note+19),Math.min(.065,duration),0,.012);
   if(musicStep%4===0)stageTone(hz([48,53,55,48][Math.floor(musicStep/4)%4]),Math.min(.3,duration),0,.027,'triangle');
  }
  next=Math.min(beats*beat*1000,Math.max(20,20000-elapsed));
 }else if(elapsed<26800){stageTone(98+(musicStep%4)*12,.16,0,.045,'triangle');}
 musicStep++;musicTimer=setTimeout(musicTick,next);
}
function setSound(on){
 sound=on;stopMusic();
 if(sound){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error();audio=audio||new C();audio.resume().then(()=>{if(sound&&!$('sdStage').hidden){clearTimeout(musicTimer);musicTick();}}).catch(()=>{});}catch(_){sound=false;}}
 $('sdSound').textContent=sound?'🔊 Som ligado':'🔇 Ativar som';$('sdSound').setAttribute('aria-pressed',String(sound));
}
function toggleSound(){setSound(!sound);}
function santaMarkup(){
 return '<div class="sd-santa-art" aria-hidden="true"><svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><circle cx="100" cy="100" r="96" fill="#f6d98b" opacity=".13"/><path d="M30 176 Q33 128 75 126 L125 126 Q167 128 170 176Z" fill="#bc1836"/><path d="M83 142 L100 175 117 142" fill="#fff9e9"/><ellipse cx="100" cy="97" rx="54" ry="51" fill="#ffe0bf"/><path d="M45 92 Q37 103 45 119 Q46 150 74 150 Q100 179 125 150 Q156 148 157 120 Q165 101 154 92 Q140 118 100 114 Q60 118 45 92Z" fill="#fff9e9"/><path d="M46 68 Q50 15 100 17 Q144 16 168 52 L154 76Z" fill="#df3048"/><circle cx="168" cy="53" r="15" fill="#fff9e9"/><rect x="41" y="65" width="118" height="22" rx="11" fill="#fff9e9"/><circle cx="80" cy="98" r="5" fill="#302b35"/><circle cx="120" cy="98" r="5" fill="#302b35"/><ellipse cx="100" cy="108" rx="9" ry="7" fill="#ef9e88"/><ellipse cx="66" cy="109" rx="10" ry="5" fill="#f3a4a0"/><ellipse cx="134" cy="109" rx="10" ry="5" fill="#f3a4a0"/><path d="M78 121 Q100 140 122 121 Q110 146 100 146 Q88 146 78 121" fill="#692a31"/><path d="M73 118 Q84 108 100 116 Q116 108 127 118 Q115 130 100 121 Q85 130 73 118" fill="#fffdf5"/><path d="M44 171H156V185H44Z" fill="#242b35"/><rect x="91" y="169" width="18" height="18" rx="3" fill="#f5cb70"/><rect x="96" y="174" width="8" height="8" fill="#242b35"/></svg></div>';
}
function fullscreen(){const stage=$('sdStage');try{if(document.fullscreenElement===stage){document.exitFullscreen()?.catch(()=>{});}else if(stage.requestFullscreen){stage.requestFullscreen()?.catch(()=>{});}}catch(_){}}
function present(instant=false){
 const rec=data?.record;if(!data||!token()||session!==token())return;
 const r=rec?.roster||data?.roster,roster=A(r?.entries),stage=$('sdStage');
 const hasResult=rec?.status==='RECORDED',winner=hasResult?rec.result?.winner:null;
 if(instant&&!hasResult){msg('Ainda não há resultado definitivo.',true);return;}
 if(hasResult&&!winner){msg('O resultado registrado não contém um ganhador para apresentação.',true);return;}
 if(!roster.length){msg('Não há participantes para apresentar.',true);return;}
 clearTimeout(timer);stopMusic();const run=++stageRun;showStarted=performance.now();musicStep=0;
 const alive=()=>run===stageRun&&!stage.hidden&&session===token();
 const later=(fn,ms)=>{timer=setTimeout(()=>{if(alive())fn();else if(run===stageRun)exit();},ms);};
 $('sdStageMode').textContent=hasResult?'RESULTADO OFICIAL REGISTRADO • '+rec.contest:rec?'LISTA CONGELADA • AGUARDANDO APURAÇÃO':'LISTA PRELIMINAR • SEM RESULTADO';
 $('sdStageTitle').textContent=rec?.title||data?.campaign?.title||'Sorteio de Natal';
 $('sdStageAudit').textContent=rec?'Certificado '+rec.certificate+' · Lista '+rec.roster.hash.slice(0,16)+'…':'Lista da campanha consultada na Central. Nenhum ganhador foi apurado.';
 $('sdStagePhone').textContent='';$('sdStageNum').innerHTML=santaMarkup();$('sdStageName').textContent='Ho, ho, ho! Feliz Natal!';
 $('sdStagePhase').textContent='CASEIRINHO × JOHN COSMÉTICOS';$('sdStageDetail').textContent='O Papai Noel chegou com uma surpresa especial para vocês!';
 $('sdStageCount').textContent=roster.length+' participações';$('sdStageRoster').replaceChildren();$('sdConfetti').replaceChildren();
 $('sdReplay').hidden=true;stage.hidden=false;stage.classList.remove('revealed','countdown','rolling');stage.classList.add('intro');$('sdExit').focus();
 const pageSize=Math.max(8,Math.ceil(roster.length/7)),pages=Math.max(1,Math.ceil(roster.length/pageSize)),pageMs=14000/pages;
 setSound(true);
 function roll(page){
  stage.classList.remove('intro');stage.classList.add('rolling');
  if(page>=pages){if(hasResult)countdown(5);else finishRoster();return;}
  $('sdStagePhase').textContent='QUEM ESTÁ NA TORCIDA?';$('sdStageNum').textContent='✦';
  $('sdStageName').textContent='Boa sorte a todos!';
  $('sdStageDetail').textContent='Conheça as participações da lista '+(rec?'congelada':'atual')+' — sem eliminação';
  $('sdStageCount').textContent='Participações '+(page*pageSize+1)+'–'+Math.min(roster.length,(page+1)*pageSize)+' de '+roster.length;
  $('sdStageRoster').innerHTML=roster.slice(page*pageSize,(page+1)*pageSize).map((e,i)=>'<div class="sd-participant" style="--delay:'+i*70+'ms"><b>'+esc(pad(e.number))+'</b><span>'+esc(publicName(e.name))+'</span></div>').join('');
  stageTone(440,.1);later(()=>roll(page+1),pageMs);
 }
 function finishRoster(){
  stage.classList.remove('rolling','countdown','intro');stopMusic();
  $('sdStageRoster').replaceChildren();$('sdStagePhase').textContent='OBRIGADO PELA PARTICIPAÇÃO';
  $('sdStageNum').textContent='♥';$('sdStageName').textContent='Boa sorte a todos!';
  $('sdStageDetail').textContent='Aguardamos a apuração oficial para revelar o ganhador.';
  $('sdStageCount').textContent=roster.length+' participações apresentadas';
  $('sdReplay').onclick=()=>present(false);$('sdReplay').hidden=false;
 }
 function countdown(n){
  stage.classList.remove('rolling','intro');stage.classList.add('countdown');
  $('sdStageRoster').replaceChildren();$('sdStagePhase').textContent='O GRANDE MOMENTO CHEGOU';
  $('sdStageDetail').textContent='Vamos revelar o resultado definitivo registrado!';
  $('sdStageCount').textContent='🍀 Cruze os dedos!';
  $('sdStageName').textContent=n>0?'Quem será?':'E o número contemplado é…';
  $('sdStageNum').textContent=n>0?String(n):'••';
  stageTone(n>0?440+(5-n)*65:784,.22);
  if(n>0)later(()=>countdown(n-1),1000);else later(reveal,1800);
 }
 function reveal(){
  stage.classList.remove('countdown','rolling','intro');stage.classList.add('revealed');stopMusic();
  $('sdStagePhase').textContent='🏆 TEMOS UM GANHADOR!';
  $('sdStageNum').textContent=pad(winner.number);$('sdStageName').textContent=publicName(winner.name);
  $('sdStageDetail').textContent='Parabéns! Você é a estrela desta celebração.';
  $('sdStageCount').textContent='🎉 Obrigado a todos que participaram!';$('sdStagePhone').textContent='A equipe Caseirinho entrará em contato com o ganhador. Resultado definitivo.';
  const colors=['#ffe08a','#ff5474','#78e9bc','#fff','#7ecbff','#e2aaff'];
  for(let i=0;i<54;i++){const el=document.createElement('i');el.style.cssText='--x:'+((i*37)%100)+'%;--spin:'+((i%2?1:-1)*(180+i*9))+'deg;--delay:'+((i*73)%900)+'ms;--duration:'+(2600+(i*47)%1600)+'ms;--color:'+colors[i%colors.length];$('sdConfetti').appendChild(el);}
  [523,659,784,1047].forEach((freq,i)=>stageTone(freq,.38,i*.13));
  $('sdReplay').onclick=()=>present(instant);later(()=>{$('sdReplay').hidden=false;},3200);
 }
 if(instant)reveal();else later(()=>roll(0),6000);
}
function exit(){
 clearTimeout(timer);stopMusic();stageRun++;const stage=$('sdStage');if(!stage)return;
 if(document.fullscreenElement===stage)document.exitFullscreen()?.catch(()=>{});
 stage.hidden=true;stage.classList.remove('revealed','rolling','countdown','intro');
 for(const id of ['sdStageName','sdStagePhone','sdStageNum','sdStageDetail','sdStageCount','sdStagePhase','sdStageAudit','sdStageTitle','sdStageMode'])$(id).textContent='';
 $('sdStageRoster').replaceChildren();$('sdConfetti').replaceChildren();$('sdReplay').hidden=true;
 if(audio&&audio.state==='running')audio.suspend().catch(()=>{});sound=false;$('sdSound').textContent='🔇 Ativar som';$('sdSound').setAttribute('aria-pressed','false');
}

// Comunicação pós-sorteio: somente a lista de participantes autorizada pela API.
// O resultado de Natal 2026 foi informado pelo responsável após sorteio físico.
// Esta ferramenta NÃO registra, repete, altera ou oficializa a apuração.
const COMM_CAMPAIGN='sazonal-ac827625-53c5-4df7-83ed-469aa6c75c98';
const COMM_REPORTED_NUMBER=72;
let cmEntries=[],cmIndex=0,cmWinner=null,cmCampaign='',cmRun=0,cmOpened=false;
function cmPhone(value){const p=S(value).replace(/\D/g,'').replace(/^0+/,'');return /^\d{10,11}$/.test(p)?'55'+p:/^55\d{10,11}$/.test(p)?p:''}
function cmKey(e){return 'caseirinho-draw-communication-v1:'+cmCampaign+':'+S(e.id)}
function cmSent(e){try{return !!localStorage.getItem(cmKey(e))}catch(_){return false}}
function cmText(e){
 const first=S(e.name).trim().split(/\s+/)[0]||'cliente';
 if(e.id===cmWinner?.id)return '🎉 Parabéns, '+first+'!\n\nVocê foi a grande contemplada do Sorteio de Natal do Caseirinho Massas Artesanais em parceria com John Cosméticos! 🏆\n\n🍀 Seu número da sorte: '+pad(e.number)+'\n\nMuito obrigado pela confiança e por fazer parte do nosso Natal. Nossa equipe entrará em contato para combinar a entrega do prêmio.\n\nDesejamos a você e à sua família um Feliz Natal e um Ano Novo cheio de saúde, amor e prosperidade! ❤️🎄';
 return 'Olá, '+first+'! 🎄❤️\n\nO Caseirinho Massas Artesanais, em parceria com John Cosméticos, agradece de coração pela sua participação no nosso Sorteio de Natal!\n\n🍀 Seu número da sorte: '+pad(e.number)+'\n🏆 Número contemplado: '+pad(cmWinner.number)+'\n🎉 Ganhadora: '+cmWinner.name+'\n\nObrigado por escolher o Caseirinho e fazer parte deste Natal tão especial. Que sua família tenha um Natal abençoado e um Ano Novo repleto de conquistas! ✨';
}
function cmClear(){
 cmRun++;cmEntries=[];cmIndex=0;cmWinner=null;cmCampaign='';cmOpened=false;
 if($('sdCommBody')){$('sdCommLoad').disabled=false;$('sdCommBody').hidden=true;$('sdCommMessage').value='';$('sdCommPerson').textContent='';$('sdCommProgress').textContent='';$('sdCommWinner').textContent='';$('sdCommStatus').textContent='Atualize os participantes para preparar as mensagens.'}
}
function cmRender(){
 const box=$('sdCommBody');if(!box)return;
 if(!cmEntries.length||!cmWinner){box.hidden=true;return}
 box.hidden=false;cmOpened=false;
 const total=cmEntries.length,done=cmEntries.filter(cmSent).length,e=cmEntries[cmIndex];
 $('sdCommProgress').textContent=done+' confirmado(s) de '+total+' participante(s) • '+(cmIndex+1)+'/'+total;
 $('sdCommPerson').textContent='#'+e.code+' · '+e.name+' · Nº '+pad(e.number)+(e.id===cmWinner.id?' · 🎉 CONTEMPLADA':'')+(cmSent(e)?' · ✅ Envio confirmado':'');
 $('sdCommMessage').value=cmText(e);
 $('sdCommOpen').disabled=!e.phone||cmSent(e);
 $('sdCommMark').disabled=true;
 $('sdCommPrev').disabled=cmIndex<=0;$('sdCommNext').disabled=cmIndex>=total-1;
 $('sdCommStatus').textContent=!e.phone?'Telefone não confirmado: copie a mensagem e confira o contato antes de enviar.':cmSent(e)?'Envio já confirmado neste dispositivo.':'Abra o WhatsApp, confira a mensagem e envie manualmente. Ao voltar, confirme o envio para seguir.';
}
async function cmLoad(){
 const campaign=$('sdCampaign').value,t=token();
 cmClear();
 if(!campaign||!t){$('sdCommStatus').textContent='Selecione a campanha e entre na Central.';return}
 if(campaign!==COMM_CAMPAIGN){$('sdCommStatus').textContent='O resultado informado está vinculado apenas à campanha de Natal 2026.';return}
 const run=++cmRun;$('sdCommStatus').textContent='Consultando participantes qualificados…';$('sdCommLoad').disabled=true;
 try{
  const [d,orders]=await Promise.all([api('/'+encodeURIComponent(campaign)+'?paidOnly=false'),window.CaseirinhoSeasonMerchBridge.api('seasonal-orders')]);
  if(run!==cmRun||t!==token()||$('sdCampaign').value!==campaign)return;
  const record=d.record,list=A(record?.roster?.entries||d.roster?.entries);
  if(record?.status==='RECORDED'&&Number(record.result?.number)!==COMM_REPORTED_NUMBER)throw Error('O resultado registrado diverge do informado. Confira antes de comunicar.');
  const matches=list.filter(e=>Number(e.number)===COMM_REPORTED_NUMBER);
  if(matches.length!==1||S(matches[0].code)!=='100067')throw Error('O número 72 não corresponde unicamente ao pedido contemplado #100067. Confira antes de comunicar.');
  cmWinner=matches[0];cmCampaign=campaign;
  const byId=new Map(A(orders.orders).filter(o=>S(o.seasonal?.campaignId)===campaign).map(o=>[S(o.id),o]));
  const seen=new Set();
  cmEntries=list.filter(e=>{const id=S(e.id);if(seen.has(id))return false;seen.add(id);return true}).map(e=>{
    const p=cmPhone(byId.get(S(e.id))?.phone);
    return {...e,id:S(e.id),phone:p&&p.endsWith(S(e.last4))?p:''};
  });
  cmWinner=cmEntries.find(e=>S(e.id)===S(cmWinner.id));
  cmEntries.sort((a,b)=>Number(b.id===cmWinner.id)-Number(a.id===cmWinner.id)||Number(a.number)-Number(b.number));
  cmIndex=Math.max(0,cmEntries.findIndex(e=>!cmSent(e)));
  $('sdCommWinner').textContent='Resultado '+(record?.status==='RECORDED'?'registrado':'informado pelo responsável (sorteio físico)')+': nº '+pad(cmWinner.number)+' — '+cmWinner.name+' · pedido #'+cmWinner.code;
  cmRender();
 }catch(e){if(run===cmRun)$('sdCommStatus').textContent='Não foi possível preparar: '+S(e.message||e)}
 finally{if(run===cmRun)$('sdCommLoad').disabled=false}
}
function cmBind(){
 const root=$('seasonDrawPanel');if(!root||$('sdCommPanel'))return;
 const el=document.createElement('article');el.id='sdCommPanel';el.className='card sd-card';
 el.innerHTML='<h3>💬 Comunicar resultado e agradecer</h3><p>Envio individual aos participantes qualificados. O resultado informado não altera a apuração oficial.</p><div class="toolbar"><button type="button" class="btn primary" id="sdCommLoad">Carregar participantes</button></div><p class="notice" id="sdCommStatus" role="status">Atualize os participantes para preparar as mensagens.</p><div id="sdCommBody" hidden><div class="notice" id="sdCommWinner"></div><p><strong id="sdCommProgress"></strong></p><h4 id="sdCommPerson"></h4><label for="sdCommMessage">Mensagem personalizada (revise antes do envio)</label><textarea id="sdCommMessage" rows="9" style="width:100%;min-height:190px"></textarea><div class="toolbar" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn" id="sdCommPrev">Anterior</button><button type="button" class="btn primary" id="sdCommOpen">Abrir WhatsApp</button><button type="button" class="btn" id="sdCommCopy">Copiar mensagem</button><button type="button" class="btn primary" id="sdCommMark">Confirmar envio e avançar</button><button type="button" class="btn" id="sdCommNext">Próximo</button></div><small>O envio é manual no WhatsApp. A confirmação de acompanhamento fica apenas neste navegador.</small></div>';
 const firstCard=root.querySelector('article.card');if(firstCard)firstCard.insertAdjacentElement('afterend',el);else root.prepend(el);
 $('sdCommLoad').onclick=cmLoad;
 $('sdCommPrev').onclick=()=>{if(cmIndex>0){cmIndex--;cmRender()}};
 $('sdCommNext').onclick=()=>{if(cmIndex<cmEntries.length-1){cmIndex++;cmRender()}};
 $('sdCommOpen').onclick=()=>{const e=cmEntries[cmIndex];if(!e||!e.phone||cmSent(e)||!token()||$('sdCampaign').value!==cmCampaign)return;const message=$('sdCommMessage').value.trim();if(!message)return;const link=document.createElement('a');link.href='https://wa.me/'+e.phone+'?text='+encodeURIComponent(message);link.target='_blank';link.rel='noopener noreferrer';link.click();cmOpened=true;$('sdCommMark').disabled=false;$('sdCommStatus').textContent='WhatsApp aberto. Confirme somente depois de enviar a mensagem.'};
 $('sdCommCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('sdCommMessage').value);cmOpened=true;$('sdCommMark').disabled=false;$('sdCommStatus').textContent='Mensagem copiada. Confirme somente depois de enviar.'}catch(_){$('sdCommMessage').select();$('sdCommStatus').textContent='Selecione e copie manualmente a mensagem.'}};
 $('sdCommMark').onclick=()=>{const e=cmEntries[cmIndex];if(!e||!cmOpened||cmSent(e))return;if(!confirm('Confirma que enviou a mensagem para '+e.name+'?'))return;try{localStorage.setItem(cmKey(e),new Date().toISOString())}catch(_){$('sdCommStatus').textContent='Não foi possível salvar a confirmação neste navegador.';return}const next=cmEntries.findIndex((x,i)=>i>cmIndex&&!cmSent(x));const pending=cmEntries.findIndex(x=>!cmSent(x));if(next>=0)cmIndex=next;else if(pending>=0)cmIndex=pending;cmRender();if(pending<0)$('sdCommStatus').textContent='✅ Todas as mensagens foram confirmadas neste dispositivo.'};
 $('sdCampaign').addEventListener('change',cmClear);
 $('logoutBtn')?.addEventListener('click',cmClear);
}

function bind(){if(!$('seasonDrawPanel'))return;cmBind();$('sdCampaign').onchange=load;$('sdPaid').onchange=load;$('sdRefresh').onclick=open;$('sdFreezeForm').onsubmit=e=>submit(e,'freeze');$('sdResultForm').onsubmit=e=>submit(e,'result');$('sdPresent').onclick=()=>present(false);$('sdShowWinner').onclick=()=>present(true);$('sdExit').onclick=exit;$('sdSound').onclick=toggleSound;$('sdFull').onclick=fullscreen;document.addEventListener('keydown',e=>{if(e.key==='Escape')exit()});window.addEventListener('caseirinho:view-changed',exit);$('logoutBtn')?.addEventListener('click',()=>{exit();data=null;session='';seq++;resetWinner();$('sdPresent').disabled=true;});}
window.CaseirinhoDraw={open};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();