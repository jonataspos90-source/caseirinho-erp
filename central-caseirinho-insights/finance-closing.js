/* Caseirinho Controladoria: fechamento gerencial, snapshots e evolução anual. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),A=x=>Array.isArray(x)?x:[],S=x=>String(x??''),N=x=>Number(x)||0;
const esc=x=>S(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=x=>x==null?'—':(N(x)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const pct=x=>x==null?'—':N(x).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%';
const month=()=>$('finMonth')?.value||'';
const auth=()=>window.CaseirinhoSeasonMerchBridge?.st?.token||'';
const api=(path,opts)=>window.CaseirinhoSeasonMerchBridge.api('finance/'+path,opts);
const labels={sales:'Vendas da loja e ERP',external:'iFood, 99Food e receitas avulsas',purchases:'Compras, ingredientes e embalagens',expenses:'Despesas fixas e variáveis',staff:'Funcionários, consumo e encargos',assets:'Ativos e parcelas',taxes:'Impostos, taxas e perdas',reconciliation:'Conciliação e valores em aberto'};
const hints={sales:'Confira pedidos concluídos, cancelados, testes e entregas em aberto.',external:'Compare faturamento, taxas e repasses com extratos; evite duplicidades.',purchases:'Revise notas de compra, estoque e embalagens. Compras não equivalem ao CMV contábil.',expenses:'Confira aluguel, energia, água, internet, fretes e outras despesas.',staff:'Confira salários, benefícios, encargos e consumo interno.',assets:'Revise parcelas e pagamentos reais, inclusive confirmações automáticas.',taxes:'Confira tributos, taxas e registros de perdas. Perdas são demonstradas pelo custo do descarte; não são nova despesa automática.',reconciliation:'Confira Pix, cartões, dinheiro, repasses, contas a pagar e a receber.'};
const months=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
let data=null,session='',seq=0,yearSeq=0,busy=false,yearData=null,draft=null,requestKey='';
function notice(message,error=false){$('fcStatus').className='notice'+(error?' error':'');$('fcStatus').textContent=message}
function finalNotice(message='',error=false){const el=$('fcSubmitStatus');if(!el)return;el.hidden=!message;el.className='notice '+(error?'error':'success');el.textContent=message;}
function closingNotes(review,checklist){const na=Object.keys(labels).filter(k=>checklist[k]==='NA');const pending=[];if(N(review.pendingOrders)>0)pending.push(N(review.pendingOrders)+' pedido(s) em andamento');if(N(review.unpaidCount)>0)pending.push(N(review.unpaidCount)+' despesa(s) pendente(s)');if(N(review.externalUnpaidCount)>0)pending.push(N(review.externalUnpaidCount)+' receita(s) avulsa(s) pendente(s)');if(N(review.summary.assetRegistry?.pendingCompetenceCents)>0)pending.push('parcelas pendentes: '+money(review.summary.assetRegistry.pendingCompetenceCents));return{na,pending};}
const fullMonths=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const monthLabel=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m)?fullMonths[Number(m.slice(5))-1]+' / '+m.slice(0,4):'Competência selecionada';
function card(l,v,options={}){
 const [tone,icon]=/custo|despesa|pendente|em andamento/i.test(l)?['coral','↘']:/margem|variação/i.test(l)?['purple','%']:/resultado|diferença/i.test(l)?['blue','↗']:/parcela/i.test(l)?['orange','◷']:['green','R$'];
 return '<div class="stat ctrl-stat" data-tone="'+(options.tone||tone)+'" data-featured="'+Boolean(options.featured)+'"><span class="ctrl-icon" aria-hidden="true">'+(options.icon||icon)+'</span><strong>'+esc(l)+'</strong><div class="n">'+esc(v)+'</div>'+(options.note?'<small>'+esc(options.note)+'</small>':'')+'</div>';
}
function metrics(s){return card('Receita total',money(s.revenueCents),{note:'Vendas e receitas avulsas',icon:'↗'})+card('Custos e despesas',money(N(s.revenueCents)-N(s.netCents)),{note:'Inclui parcelas de ativos',icon:'↘'})+card('Resultado gerencial',money(s.netCents),{featured:N(s.netCents)>=0,tone:N(s.netCents)<0?'coral':'blue',note:N(s.netCents)<0?'Resultado negativo':'Após custos e despesas'})+card('Margem gerencial',pct(s.marginPercent),{note:'Resultado sobre receita'})+card('Perdas do mês',money(s.lossCents),{tone:'coral',icon:'↘',note:s.lossCents==null?'Não apurado nesta versão fechada':N(s.lossCount)+' descarte(s) · sem dedução em duplicidade'})}
function breakdown(s){
 const root=$('fcBreakdown');
 const items=[['Produção e revenda',N(s.productionCents)+N(s.resaleCents),'#128c72'],['Despesas fixas',N(s.fixedCents),'#3f75d7'],['Pessoal',N(s.payrollCents)+N(s.employeeExpensesCents),'#9360cd'],['Variáveis e taxas',N(s.variableCents),'#d65b76'],['Tributos',N(s.taxesCents),'#e9a537'],['Parcelas de ativos',N(s.assetInstallmentExpenseCents),'#419eb0']];
 const total=items.reduce((sum,x)=>sum+x[1],0),expected=N(s.revenueCents)-N(s.netCents);
 root.hidden=total<=0||items.some(x=>x[1]<0)||Math.abs(total-expected)>1;
 if(root.hidden){root.replaceChildren();return}
 root.innerHTML='<h4>Para onde vai o dinheiro?</h4><p>Distribuição dos custos e despesas gerenciais da competência.</p><div class="fc-distribution" aria-hidden="true">'+items.filter(x=>x[1]>0).map(x=>'<span style="background:'+x[2]+';width:'+x[1]/total*100+'%"></span>').join('')+'</div><div class="fc-legend">'+items.filter(x=>x[1]>0).map(x=>'<span><i style="background:'+x[2]+'"></i>'+esc(x[0])+' · '+esc(money(x[1]))+' ('+esc(pct(x[1]/total*100))+')</span>').join('')+'</div>';
}
const stepIcons={sales:'↗',external:'↔',purchases:'▣',expenses:'R$',staff:'👥',assets:'▦',taxes:'%',reconciliation:'✓'};
function draw(){
 const d=data;if(!d)return;const r=d.review,rec=d.record,closed=rec?.status==='CLOSED',s=closed?rec.snapshot.summary:r.summary,visible=closed?rec.snapshot:r;
 $('fcKpis').innerHTML=metrics(s);$('fcPeriod').textContent=monthLabel(r.month);breakdown(s);
 const lines=[['Receita de vendas',s.confirmedCents],['Receitas avulsas',s.manualRevenueCents],['Receita total',s.revenueCents],['Compras e custos de produção',-N(s.productionCents)],['Compras para revenda',-N(s.resaleCents)],['Resultado após compras e custos',s.grossCents],['Despesas fixas',-N(s.fixedCents)],['Folha e pagamentos de funcionários',-N(s.payrollCents)],['Despesas com funcionários',-N(s.employeeExpensesCents)],['Despesas variáveis e taxas de plataforma',-N(s.variableCents)],['Tributos',-N(s.taxesCents)],['Parcelas de ativos',-N(s.assetInstallmentExpenseCents)],['Resultado gerencial',s.netCents]];
 $('fcDreRows').innerHTML=lines.map(([label,value],i)=>'<tr'+([2,5,12].includes(i)?' style="font-weight:800;background:#edf7f2"':'')+'><td>'+esc(label)+'</td><td>'+esc(money(value))+'</td></tr>').join('')+'<tr><td>Perdas por descarte (informativo, sem nova dedução)</td><td>'+esc(money(s.lossCents))+'</td></tr>';
 $('fcState').textContent=closed?'🔒 FECHADA':rec?.status==='OPEN'?'🔓 REABERTA':'🟡 EM CONFERÊNCIA';
 $('fcState').className='badge '+(closed?'good':'warn');
 $('fcResult').textContent=closed?'Resultado histórico confirmado por '+rec.snapshot.closedBy+' em '+new Date(rec.snapshot.closedAt).toLocaleString('pt-BR'):'Resultado provisório da competência. Confira antes de fechar.';
 $('fcDrift').hidden=!closed||!d.changed;
 $('fcDrift').textContent='Atenção: os registros atuais divergem da versão fechada. Resultado atual: '+money(r.summary.netCents)+'; diferença: '+money(N(r.summary.netCents)-N(s.netCents))+'. O histórico permanece intacto. Reabra para revisar se necessário.';
 $('fcPending').innerHTML=card('Pedidos em andamento (DRE)',String(visible.pendingOrders))+card('Despesas não pagas',money(visible.summary.unpaidOperatingCents))+card('Receitas avulsas pendentes',String(visible.externalUnpaidCount))+card('Parcelas pendentes',money(visible.summary.assetRegistry?.pendingCompetenceCents));
 $('fcChecks').innerHTML=Object.entries(labels).map(([k,l])=>{
  const v=visible.categories[k],noData=(v.count===null||!v.count)&&!v.amountCents;
  return '<article class="fc-check mobile-record"><span class="fc-step-icon" aria-hidden="true">'+stepIcons[k]+'</span><div class="fc-step-copy"><b>'+esc(l)+'</b><small>'+esc(hints[k])+'</small><p>'+esc(v.count===null?'':v.count+' registro(s) · ')+esc(money(v.amountCents))+'</p></div><label class="fc-choice"><span class="muted">Conferência</span><select data-fc-check="'+k+'" '+(closed?'disabled':'')+'><option value="">A conferir</option><option value="CONFIRMED">✓ Conferido</option>'+(k!=='reconciliation'&&noData?'<option value="NA">Não se aplica</option>':'')+'</select></label></article>';
 }).join('');
 const saved=!closed&&draft?.token===auth()&&draft.month===r.month&&draft.fingerprint===r.fingerprint?draft:null;
 for(const sel of $('fcChecks').querySelectorAll('select'))sel.value=closed?rec.snapshot.checklist[sel.dataset.fcCheck]:saved?.checklist?.[sel.dataset.fcCheck]||'';
 $('fcNote').value=closed?rec.snapshot.note||'':saved?.note||'';$('fcNote').disabled=closed;
 $('fcClose').hidden=closed||!d.canClose;$('fcReopen').hidden=!closed||!d.canClose;
 $('fcHistory').textContent=rec?.history?.length?'Versões anteriores preservadas: '+rec.history.length+'.':rec?.status==='OPEN'?'Reabertura: '+(rec.reopenReason||''):'';
 updateProgress();
}
function rememberDraft(){if(!data||data.record?.status==='CLOSED'||session!==auth())return;draft={token:session,month:data.review.month,fingerprint:data.review.fingerprint,checklist:Object.fromEntries([...$('fcChecks').querySelectorAll('select')].map(x=>[x.dataset.fcCheck,x.value])),note:$('fcNote').value};}
function updateProgress(){
 const rows=[...$('fcChecks').querySelectorAll('select')],checked=rows.filter(x=>x.value).length;
 const percentage=Math.round(checked/8*100);
 $('fcProgress').textContent=checked+' de 8 etapas conferidas';
 $('fcBar').style.width=percentage+'%';$('fcRing').style.setProperty('--done',percentage+'%');$('fcPercent').textContent=percentage+'%';$('fcProgressTrack').setAttribute('aria-valuenow',String(checked));
 for(const row of rows){const box=row.closest('.fc-check');if(box)box.dataset.state=row.value||'PENDING';}

 $('fcClose').disabled=busy||checked!==8||!data?.canClose;
}
async function load(){
 const m=month(),token=auth();
 if(!token||!m)return;
 const key=token+'|'+m;if(requestKey===key)return;requestKey=key;const run=++seq;
 finalNotice();$('fcPeriod').textContent=monthLabel(m);$('fcBreakdown').hidden=true;
if(session&&session!==token){draft=null;yearData=null;$('fcYearKpis').replaceChildren();$('fcYearRows').replaceChildren();$('fcCalendar').replaceChildren();$('fcYearChart').replaceChildren();$('fcYearChart').hidden=true;$('fcYearInfo').textContent='Selecione o ano para consultar.';}session=token;data=null;$('fcKpis').replaceChildren();$('fcDreRows').replaceChildren();$('fcPending').replaceChildren();$('fcChecks').replaceChildren();$('fcClose').disabled=true;$('fcClose').hidden=true;$('fcReopen').hidden=true;$('fcDrift').hidden=true;$('fcState').textContent='Consultando…';$('fcResult').textContent='';$('fcHistory').textContent='';$('fcNote').value='';$('fcNote').disabled=true;updateProgress();notice('Conferindo os registros de '+m+'…');
 try{const result=await api('closing?month='+encodeURIComponent(m));if(run!==seq||token!==auth()||m!==month())return;data=result;draw();notice(result.canClose?'Conferência carregada. Nenhum pagamento será baixado pelo fechamento.':'Consulta disponível. Somente administradores podem finalizar meses com calendário encerrado.');}
 catch(e){if(run===seq)notice(e.message,true)}finally{if(run===seq)requestKey='';}
}
async function submit(action){
 if(busy||!data||auth()!==session||month()!==data.review.month)return;
 const d=data,m=month(),token=auth(),body={action,version:d.record?.version||0};
 finalNotice();
 if(action==='close'){
  body.checklist=Object.fromEntries([...$('fcChecks').querySelectorAll('select')].map(x=>[x.dataset.fcCheck,x.value]));body.note=$('fcNote').value.trim();body.fingerprint=d.review.fingerprint;
  const {na,pending}=closingNotes(d.review,body.checklist);
  if(pending.length&&body.note.length<8){finalNotice('Informe uma observação (mínimo 8 caracteres) sobre as pendências: '+pending.join('; ')+'. Nenhum fechamento foi gravado.',true);$('fcNote').focus();return;}
  if(na.length&&!pending.length&&body.note.length<8){body.note='Não se aplica — sem registros e valores na competência: '+na.map(k=>labels[k]).join('; ')+'.';$('fcNote').value=body.note;rememberDraft();}
  if(!confirm('Fechar a competência '+m+' com os valores conferidos? O resultado será registrado como versão histórica.'+(body.note?'\n\nObservação: '+body.note:'')))return;
 }else{
  const reason=prompt('Motivo da reabertura (mínimo 8 caracteres). A versão anterior será preservada.');if(!reason||reason.trim().length<8)return;body.reason=reason.trim();
 }
 busy=true;$('fcClose').disabled=true;$('fcReopen').disabled=true;const progress='Registrando '+(action==='close'?'fechamento':'reabertura')+'…';notice(progress);finalNotice(progress);
 try{
  const response=await api('closing/'+encodeURIComponent(m),{method:'POST',body});
  if(!response.ok||response.record?.status!==(action==='close'?'CLOSED':'OPEN')||response.record?.month!==m||!(Number(response.record?.version)>0))throw Error('Operação não confirmada pelo servidor. Atualize e confira a situação antes de repetir.');
  if(token!==auth()||m!==month())return;
  draft=null;data={...d,record:response.record,changed:false};draw();const success=action==='close'?'✅ Competência '+monthLabel(m)+' fechada e gravada. Versão '+response.record.version+' do histórico preservada.':'Competência reaberta. Faça nova conferência antes de fechar.';notice(success);finalNotice(success);
  if(yearData)void loadYear();
 }catch(e){const error='Não foi possível confirmar a gravação: '+e.message;notice(error,true);finalNotice(error,true)}
 finally{busy=false;$('fcReopen').disabled=false;updateProgress()}
}
const total=(rows,k)=>rows.reduce((sum,x)=>sum+N(x.summary?.[k]),0);
function drawYear(d){
 const map=new Map(A(d.months).map(x=>[x.month,x])),year=d.year;
 const m=(y,i)=>map.get(y+'-'+String(i+1).padStart(2,'0'));
 const same=months.map((_,i)=>[m(year,i),m(year-1,i)]).filter(([a,b])=>a?.hasData&&b?.hasData&&a.status!=='CURRENT'&&b.status!=='CURRENT');
 const current=same.map(x=>x[0]),previous=same.map(x=>x[1]),r=total(current,'revenueCents'),p=total(previous,'revenueCents'),n=total(current,'netCents'),pn=total(previous,'netCents');
 $('fcYearKpis').innerHTML=card('Meses comparáveis',String(same.length))+card('Receita '+year,same.length?money(r):'—')+card('Variação da receita',same.length&&p>0?pct((r-p)/p*100):'—')+card('Diferença de resultado',same.length?money(n-pn):'—');
 const status=x=>!x?'Futuro':x.status==='CLOSED'?'Fechado':x.status==='REOPENED'?'Reaberto':x.status==='CURRENT'?'Em curso':x.hasData?'Provisório':'Sem dados';
 const line=(x,k)=>x?.hasData?money(x.summary?.[k]):'—';
 const max=Math.max(1,...A(d.months).map(x=>Math.max(0,N(x.summary?.revenueCents))));
 const bars=(x,color,y,i)=>{
  if(!x?.hasData)return '';
  const v=N(x.summary?.revenueCents);if(v<0)return '';
  const h=v/max*100;
  return '<i class="'+(v===0?'fc-zero':'')+'" style="height:'+Math.max(0,Math.min(100,h))+'%;background:'+color+'" title="'+esc(months[i]+' '+y+': '+money(v)+' ('+status(x)+')')+'" aria-label="'+esc(months[i]+' '+y+': '+money(v))+'"></i>';
 };
 const chart=$('fcYearChart');chart.hidden=!A(d.months).some(x=>x.hasData);
 chart.innerHTML='<h4>Faturamento mês a mês</h4><div class="fc-legend"><span><i style="background:#a6bbd7"></i>'+esc(year-1)+'</span><span><i style="background:#2378d6"></i>'+esc(year)+'</span></div><div class="fc-bars-wrap"><div class="fc-bars" role="img" aria-label="Comparação de receitas mensais; valores detalhados na tabela abaixo">'+months.map((name,i)=>'<div class="fc-month-bar"><div class="fc-bar-pair">'+bars(m(year-1,i),'#a6bbd7',year-1,i)+bars(m(year,i),'#2378d6',year,i)+'</div><small>'+name+'</small></div>').join('')+'</div></div><p class="fc-chart-note">Valores reais do relatório. Meses sem dados não têm barra; meses abertos são provisórios.</p>';
 $('fcCalendar').innerHTML=months.map((name,i)=>{
  const x=m(year,i),key=year+'-'+String(i+1).padStart(2,'0');
  return '<button type="button" data-fc-month="'+key+'" data-status="'+esc(x?.status||'FUTURE')+'" data-has-data="'+Boolean(x?.hasData)+'" aria-current="'+(month()===key)+'" '+(!x?'disabled':'')+'><b>'+name+'</b><small>'+esc(status(x))+'</small><strong>'+esc(line(x,'netCents'))+'</strong></button>';
 }).join('');
 $('fcYearRows').innerHTML=months.map((name,i)=>{
  const a=m(year,i),b=m(year-1,i);
  return '<tr><td><b>'+name+'</b></td><td>'+esc(line(b,'revenueCents'))+'</td><td>'+esc(line(a,'revenueCents'))+'<div style="background:#e4f2eb;border-radius:5px;height:6px"><div style="background:#07886a;width:'+Math.max(0,N(a?.summary?.revenueCents)/max*100)+'%;height:6px;border-radius:5px"></div></div></td><td>'+esc(line(b,'netCents'))+'</td><td>'+esc(line(a,'netCents'))+'</td><td>'+esc(pct(a?.summary?.marginPercent))+'</td><td><span class="badge '+(a?.status==='CLOSED'?'good':'warn')+'">'+esc(status(a))+'</span></td></tr>';
 }).join('');
 $('fcYearInfo').textContent='Comparativo acumulado utiliza apenas meses com dados nos dois anos, excluindo mês em curso. Resultados abertos são provisórios; meses fechados usam a versão registrada.';
}
async function loadYear(){
 const token=auth(),year=Number($('fcYear').value),run=++yearSeq;if(!token)return;
 $('fcYearInfo').textContent='Consultando evolução anual…';$('fcYearKpis').replaceChildren();$('fcYearRows').replaceChildren();$('fcCalendar').replaceChildren();$('fcYearChart').hidden=true;
 try{const r=await api('closing-years?year='+encodeURIComponent(year));if(run!==yearSeq||token!==auth())return;yearData=r;drawYear(r)}catch(e){if(run===yearSeq)$('fcYearInfo').textContent=e.message}
}
function bind(){
 if(!$('finClosingPanel'))return;
 $('fcReload').onclick=load;$('fcClose').onclick=()=>submit('close');$('fcReopen').onclick=()=>submit('reopen');
 $('fcChecks').addEventListener('change',()=>{finalNotice();rememberDraft();updateProgress()});$('fcNote').addEventListener('input',()=>{finalNotice();rememberDraft()});$('fcYearRun').onclick=loadYear;
 $('fcCalendar').addEventListener('click',e=>{const b=e.target.closest('[data-fc-month]');if(!b||b.disabled||busy||!auth())return;const input=$('finMonth');input.value=b.dataset.fcMonth;input.dispatchEvent(new Event('change',{bubbles:true}));for(const item of $('fcCalendar').querySelectorAll('[data-fc-month]'))item.setAttribute('aria-current',String(item===b));$('finClosingPanel').scrollIntoView({block:'start',behavior:'smooth'});});
 $('fcYear').value=(month()||new Date().toISOString()).slice(0,4);
 $('finMonth').addEventListener('change',()=>{if(!$('finClosingPanel').hidden)load()});
 $('finCurrentMonth').addEventListener('click',()=>{if(!$('finClosingPanel').hidden)load()});
 window.CaseirinhoClosing={load};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();