/* Central Caseirinho 2.0 — painel gerencial, consultas autenticadas sem gravação. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
const A=x=>Array.isArray(x)?x:[];
const S=x=>String(x??'');
const num=x=>x!==null&&x!==undefined&&x!==''&&Number.isFinite(Number(x))?Number(x):null;
const qty=x=>num(x)===null?'—':Number(x).toLocaleString('pt-BR',{maximumFractionDigits:3});
const money=x=>num(x)===null?'—':Number(x).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const cents=x=>num(x)===null?'—':money(Number(x)/100);
const esc=x=>S(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const bridge=()=>window.CaseirinhoSeasonMerchBridge;
const biCache=new Map(),biInFlight=new Map();const BI_TTL=180000;
const terminal=new Set(['CANCELADO','CANCELLED','RECUSADO','REJEITADO','REJECTED','ENTREGUE','RETIRADO','FINALIZADO','CONCLUIDO','CONCLUÍDO']);
const cancelled=new Set(['CANCELADO','CANCELLED','RECUSADO','REJEITADO','REJECTED']);
let busy=false,last=0,session='',generation=0,results={},loadedMonth='',pendingKeys=new Set(),failedKeys=new Set();
function today(){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day}
function monthRange(month){const [y,m]=month.split('-').map(Number);const end=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);return [month+'-01',end>today()?today():end]}
function card(label,value,note,target,sub='',warn=false){
 const appearance={
 'Receita gerencial':['💰','green'],'Resultado gerencial':['↗','teal'],'Margem gerencial':['%','purple'],'Gastos a pagar':['↘','coral'],'Pedidos em andamento':['🛍','blue'],
 'Total encomendado':['🎁','purple'],'Recebido registrado':['✓','green'],'Saldo em aberto':['◷','orange'],'Sinais pendentes':['!','coral'],'Produção ativa':['🍝','blue'],'Prontas':['📦','teal'],
 'Acabados sem ficha':['📋','orange'],'Fichas com custo incompleto':['🧮','purple'],'Abaixo do mínimo':['📦','coral'],'Margem estimada abaixo de 40%':['%','blue'],'Publicação pendente':['🏷','teal']
 };
 const [icon,tone]=appearance[label]||(/fiado|excluídos|cancelados/i.test(label)?['◷','coral']:/cliente|ticket|pedidos/i.test(label)?['↗','blue']:/despesas|custos|gastos|parcelas/i.test(label)?['↘','orange']:['↗','green']);
 return '<button type="button" class="stat" style="text-align:left;cursor:pointer;min-width:0" data-tone="'+tone+'" data-alert="'+Boolean(warn)+'" data-cc2-go="'+esc(target)+'" data-cc2-sub="'+esc(sub)+'"><span class="cc2-icon" aria-hidden="true">'+icon+'</span><strong>'+esc(label)+'</strong><div class="n" style="overflow-wrap:anywhere">'+esc(value)+'</div><small>'+esc(note)+'</small><small class="cc2-open">Ver detalhes →</small></button>'
}
function chart(data){
 const days=A(data?.days).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(S(d.day))&&num(d.completedCents)!==null).sort((a,b)=>S(a.day).localeCompare(S(b.day)));
 if(!days.length)return '';
 const values=days.map(d=>Number(d.completedCents)+(num(d.manualCents)??0));
 if(values.some(v=>v<0))return '';
 const max=Math.max(1,...values);
 return '<div class="cc2-chart"><h4>📈 Evolução das vendas realizadas</h4><p>Vendas concluídas e receitas avulsas do período, conforme registros diários disponíveis.</p><div class="cc2-bars" role="list" aria-label="Vendas por dia">'+days.map((d,i)=>'<div class="cc2-bar" role="listitem" title="'+esc(d.day.split('-').reverse().join('/')+' — '+cents(values[i]))+'" aria-label="'+esc(d.day.split('-').reverse().join('/')+' — '+cents(values[i]))+'"><i style="height:'+Math.max(0,Math.min(100,values[i]/max*100))+'%"></i></div>').join('')+'</div><div class="cc2-chart-axis"><span>'+esc(days[0].day.split('-').reverse().slice(0,2).join('/'))+'</span><span>'+esc(days[days.length-1].day.split('-').reverse().slice(0,2).join('/'))+'</span></div></div>';
}
function table(headers,rows){return rows.length?'<div style="overflow:auto"><table style="width:100%;min-width:420px"><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="notice">Nenhum registro para exibir nesta consulta.</p>'}
function go(target,sub){
 const sel='[data-view="'+target+'"]'+(target==='financeiro'&&sub?'[data-fin-tab="'+sub+'"]':'');
 const button=document.querySelector('.side .nav '+sel)||document.querySelector(sel);if(!button){$('cc2Status').textContent='Atalho indisponível. Utilize o menu de módulos.';return;}button.click();
 if(target==='fichas'&&sub){const input=$('fichaFilter');if(input){input.value=sub;input.dispatchEvent(new Event('change',{bubbles:true}));}}
 if(target==='receivables'&&sub)document.querySelector('#receivables button[data-area="'+sub+'"]')?.click();
 if(target==='sales'&&sub)document.querySelector('#sales button[data-area="'+sub+'"]')?.click();
 if(target==='sazonais'&&sub)document.querySelector('[data-workspace="'+sub+'"]')?.click();
}
let biArea='overview',biRangeOverride=null,biCategory='all',biCampaign='all';
const biShift=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const biRange=m=>biRangeOverride||monthRange(m);
const biPrev=(from,to)=>[biShift(from,-(Math.round((Date.parse(to)-Date.parse(from))/86400000)+1)),biShift(from,-1)];
const biMonth=m=>biShift(m+'-01',-1).slice(0,7);
const biGet=(k,def=null)=>{try{return JSON.parse(localStorage.getItem('caseirinho-bi-'+k)||'null')??def}catch(_){return def}};
const biSet=(k,v)=>{try{localStorage.setItem('caseirinho-bi-'+k,JSON.stringify(v));return true}catch(_){return false}};
const biPct=x=>num(x)===null?'—':qty(x)+'%';
function biMetric(l,v,d='',detail=''){return '<div class="bi-metric"><small>'+esc(l)+'</small><b>'+esc(v)+'</b>'+d+'<small>'+esc(detail)+'</small></div>'}
function biDelta(a,b,points=false){if(num(a)===null||num(b)===null||(!points&&Number(b)<=0))return '<small>Sem base comparável</small>';const d=points?Number(a)-Number(b):(Number(a)-Number(b))/Number(b)*100;return '<small class="'+(d>0?'bi-up':d<0?'bi-down':'')+'">'+(d>0?'↑ +':d<0?'↓ ':'→ ')+esc(qty(d))+(points?' p.p.':'%')+'</small>'}
const biGrid=a=>'<div class="bi-metrics">'+a.join('')+'</div>';
function biBox(title,body,desc=''){return '<div class="bi-box"><h4>'+esc(title)+'</h4>'+(desc?'<p class="subtitle">'+esc(desc)+'</p>':'')+body+'</div>'}
function biSync(){const [a,b]=biRange($('cc2Month').value);$('biFrom').value=a;$('biTo').value=b;$('biFrom').max=today();$('biTo').max=today()}
function biExport(pdf){
 if(!bridge()?.st?.token||busy||!last){$('cc2Status').textContent='Conclua a consulta antes de exportar.';return}
 const pane=document.querySelector('[data-dash-pane="'+biArea+'"]');if(!pane)return;
 const title=pane.getAttribute('aria-label'),month=$('cc2Month').value,period=biRange(month).join(' a ');
 const rows=[['Caseirinho Insights BI',title],['Competência',month],['Período comercial',period],['Consulta',$('cc2Status').textContent],['Indicador','Valor','Detalhes']];
 pane.querySelectorAll('.stat,.bi-metric,.cp-tile,.cp-result').forEach(e=>{const label=e.querySelector('.n')?e.querySelector('strong'):e.querySelector('small'),v=e.querySelector('.n')||e.querySelector('b');rows.push([label?.textContent,v?.textContent,[...e.querySelectorAll('small')].map(x=>x.textContent).join(' | ')])});
 pane.querySelectorAll('table tr').forEach(tr=>rows.push([...tr.cells].map(x=>x.textContent)));
 pane.querySelectorAll('.cc2-chart div[style*="justify-content:space-between"]').forEach(e=>rows.push([e.querySelector('b')?.textContent,e.querySelector('strong')?.textContent]));
 if(biArea==='overview')A(results.finance?.days).forEach(d=>rows.push([d.day,cents(num(d.completedCents)===null?null:Number(d.completedCents)+(num(d.manualCents)??0))]));
 if(!pdf){const safe=x=>{let v=S(x);if(/^[\s]*[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(safe).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='caseirinho-bi-'+biArea+'-'+month+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return}
 const w=window.open('','_blank');if(!w){$('cc2Status').textContent='Permita janelas para imprimir.';return}
 const clone=pane.cloneNode(true);clone.querySelectorAll('form,input,select,.bi-filter,.cc2-open,.bi-alert button').forEach(x=>x.remove());clone.hidden=false;clone.style.display='block';
 w.document.write('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Caseirinho BI</title><style>body{font:13px Arial;color:#17263e;margin:24px}h1{font-size:24px}.grid,.bi-metrics,.cp-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.stat,.bi-metric,.bi-box,.cc2-chart,.cp-tile,.cp-result{display:block;text-align:left;border:1px solid #dbe4f0;border-radius:10px;padding:12px;break-inside:avoid;margin:5px 0;background:white;color:#17263e}.stat .n,.bi-metric>b,.cp-tile>b,.cp-result>b{display:block;font-size:20px;font-weight:bold}small{display:block;color:#526782}table{width:100%;border-collapse:collapse;font-size:11px}td,th{padding:6px;border-bottom:1px solid #ddd;text-align:left;white-space:normal!important}button{font:inherit}button:not(.stat){display:none}.cc2-bars,.bi-daychart{display:none}@page{margin:12mm}</style><body><h1>Caseirinho Insights BI</h1><h2>'+esc(title)+'</h2><p>Competência: '+esc(month)+' · Comercial: '+esc(period)+'</p><p>'+esc($('cc2Status').textContent)+'</p>'+clone.outerHTML+'</body></html>');w.document.close();w.focus();w.print();
}
function biMount(panel){
 panel.querySelector('.cc2-filter').insertAdjacentHTML('beforeend','<button class="btn" type="button" id="biCSV">↓ Excel (CSV)</button><button class="btn" type="button" id="biPDF">▤ Imprimir / PDF</button><button class="btn" type="button" id="biTheme" aria-pressed="false">◐ Tema</button><button class="btn" type="button" id="biFull">⛶ Tela cheia</button>');
 $('cc2Dash-overview').insertAdjacentHTML('afterend','<div id="biCompare"></div><div id="biTrend"></div>');
 $('cc2Dash-commercial').insertAdjacentHTML('beforebegin','<div class="bi-box bi-filter"><h4>Período comercial • independente do DRE mensal</h4><div class="toolbar" id="biRange"><button class="btn small" type="button" data-bi-range="today">Hoje</button><button class="btn small" type="button" data-bi-range="yesterday">Ontem</button><button class="btn small" type="button" data-bi-range="7">7 dias</button><button class="btn small" type="button" data-bi-range="30">30 dias</button><button class="btn small" type="button" data-bi-range="month">Competência</button></div><div class="toolbar"><label>De <input type="date" id="biFrom"></label><label>Até <input type="date" id="biTo"></label><button type="button" class="btn primary" id="biApply">Consultar</button></div></div>');
 $('cc2Dash-commercial').insertAdjacentHTML('afterend','<div id="biCommercial"></div>');
 $('cc2Dash-profit').insertAdjacentHTML('beforebegin','<div class="toolbar bi-filter"><label>Categoria <select id="biCategory"><option value="all">Todas</option></select></label></div>');
 $('cc2Season').insertAdjacentHTML('beforebegin','<div class="toolbar bi-filter"><label>Campanha <select id="biCampaign"><option value="all">Todas</option></select></label></div>');
 $('cc2Dates').insertAdjacentHTML('beforebegin','<div id="biSeason"></div>');
 $('cc2Dash-customers').insertAdjacentHTML('afterend','<div id="biCRM"></div>');
 $('cc2Dash-intelligence').insertAdjacentHTML('beforebegin','<div class="bi-box"><h4>Meta de receita mensal</h4><p class="subtitle">Meta por competência, salva neste dispositivo.</p><form class="toolbar" id="biGoalForm"><label>Meta (R$) <input type="number" step="0.01" min="0.01" id="biGoal" required></label><button type="submit" class="btn primary">Salvar meta</button><button type="button" class="btn" id="biClearGoal">Limpar</button></form><div id="biGoalResult"></div></div>');
 const theme=()=>{panel.classList.toggle('bi-dark',!!biGet('theme',false));$('biTheme').setAttribute('aria-pressed',String(panel.classList.contains('bi-dark')))};theme();
 $('biTheme').onclick=()=>{if(biSet('theme',!panel.classList.contains('bi-dark')))theme();else panel.classList.toggle('bi-dark')};
 $('biFull').onclick=async()=>{try{if(document.fullscreenElement===panel)await document.exitFullscreen();else await panel.requestFullscreen()}catch(_){$('cc2Status').textContent='Tela cheia indisponível neste navegador.'}};
 $('biCSV').onclick=()=>biExport(false);$('biPDF').onclick=()=>biExport(true);
 $('biRange').onclick=e=>{const b=e.target.closest('[data-bi-range]');if(!b||busy)return;const k=b.dataset.biRange,n=today();biRangeOverride=k==='month'?null:k==='today'?[n,n]:k==='yesterday'?[biShift(n,-1),biShift(n,-1)]:[biShift(n,1-Number(k)),n];biSync();load(true)};
 $('biApply').onclick=()=>{if(busy)return;const a=$('biFrom').value,b=$('biTo').value;if(!a||!b||a>b||b>today()||Date.parse(b)-Date.parse(a)>366*86400000){$('cc2Status').textContent='Período inválido (máximo 367 dias, sem datas futuras).';return}biRangeOverride=[a,b];load(true)};
 $('biCategory').onchange=()=>{biCategory=$('biCategory').value;render()};
 $('biCampaign').onchange=()=>{biCampaign=$('biCampaign').value;render()};
 $('biGoalForm').onsubmit=e=>{e.preventDefault();const v=Number($('biGoal').value);if(!Number.isFinite(v)||v<=0)return;if(!biSet('goal-'+$('cc2Month').value,v)){$('cc2Status').textContent='Meta não salva neste dispositivo.';return}render()};
 $('biClearGoal').onclick=()=>{biSet('goal-'+$('cc2Month').value,null);$('biGoal').value='';render()};
 biSync();
}
function soldMarginBox(report,title,period,state,details=false,stable=false){
 if(!report&&!stable)return biBox(title,'<p class="notice">'+esc(state)+'</p>');
 const all=A(report?.products),valid=all.filter(x=>num(x.unitCost)>0&&num(x.estimatedTotalCost)!==null&&num(x.estimatedTotalCost)>0&&num(x.revenue)>0);
 const revenue=valid.reduce((a,x)=>a+Number(x.revenue),0),cost=valid.reduce((a,x)=>a+Number(x.estimatedTotalCost),0),margin=revenue-cost,total=all.reduce((a,x)=>a+(num(x.revenue)||0),0);
 return biBox(title,biGrid([
 biMetric('Receita dos produtos vendidos',report?money(total):'—','','Receita de itens do relatório comercial'),
 biMetric('CMV estimado',valid.length?money(cost):'—','','Quantidade vendida × custo atual'),
 biMetric('Lucro bruto estimado',valid.length?money(margin):'—','','Receita com custo conhecido menos CMV'),
 biMetric('Margem bruta dos vendidos',revenue>0?biPct(margin/revenue*100):'—','','Margem ponderada pela receita'),
 biMetric('Cobertura de custos',total>0?biPct(revenue/total*100):'—','',report?all.length-valid.length+' produto(s) sem custo válido':state)
 ])+(details?table(['Produto','Qtd. vendida','Receita','CMV','Lucro bruto','Margem %'],valid.slice().sort((a,b)=>(Number(b.revenue)-Number(b.estimatedTotalCost))-(Number(a.revenue)-Number(a.estimatedTotalCost))).map(x=>[x.name,qty(x.quantity),money(x.revenue),money(x.estimatedTotalCost),money(Number(x.revenue)-Number(x.estimatedTotalCost)),biPct((Number(x.revenue)-Number(x.estimatedTotalCost))/Number(x.revenue)*100)])):''),
 period+' • Custos atuais aplicados às vendas do período; não é lucro líquido nem margem histórica congelada. Receita sem frete ou rateio de cupons, conforme relatório comercial.');
}
function renderBI(stateText){
 const f=results.finance?.summary,p=results.previousFinance?.summary,t=results.sales?.totals,pt=results.previousSales?.totals,m=$('cc2Month').value,complete=m!==today().slice(0,7),pm=biMonth(m);
 const days=A(results.finance?.days),prior=A(results.previousFinance?.days),old=new Map(prior.map(x=>[S(x.day).slice(-2),x]));
 const daily=x=>num(x?.completedCents)===null||num(x?.manualCents)===null?null:Number(x.completedCents)+Number(x.manualCents);
 const pairs=days.filter(x=>daily(x)!==null&&daily(old.get(S(x.day).slice(-2)))!==null),nowSum=pairs.length?pairs.reduce((a,x)=>a+daily(x),0):null,prevSum=pairs.length?pairs.reduce((a,x)=>a+daily(old.get(S(x.day).slice(-2))),0):null;
 if(biArea==='overview'){
 renderStableTrend(m,stateText);
 $('cc2Finance').innerHTML='';
 $('cc2Chart').innerHTML='';
 }
 const [from,to]=biRange(m),[pf,pe]=biPrev(from,to);
 $('biCommercial').innerHTML='';
 const products=A(results.sales?.products),cats=[...new Set(products.map(x=>S(x.category||'Sem categoria')))].sort();if(!cats.includes(biCategory))biCategory='all';
 if(biArea==='profit')$('biCategory').innerHTML='<option value="all">Todas</option>'+cats.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');if(biArea==='profit')$('biCategory').value=biCategory;
 const chosen=products.filter(x=>biCategory==='all'||S(x.category||'Sem categoria')===biCategory);
 const valid=chosen.filter(x=>num(x.unitCost)!==null&&num(x.estimatedTotalCost)!==null&&num(x.estimatedMargin)!==null&&num(x.revenue)>0),sum=(a,k)=>a.reduce((v,x)=>v+(num(x[k])??0),0),r=sum(valid,'revenue'),cost=sum(valid,'estimatedTotalCost'),profit=sum(valid,'estimatedMargin'),total=sum(chosen,'revenue'),negative=valid.filter(x=>Number(x.estimatedMargin)<0);
 if(biArea==='profit')$('cc2Dash-profit').innerHTML=results.sales?biBox('Rentabilidade dos produtos',biGrid([biMetric('Receita com custo conhecido',valid.length?money(r):'—'),biMetric('Custo estimado',valid.length?money(cost):'—'),biMetric('Resultado bruto estimado',valid.length?money(profit):'—'),biMetric('Margem bruta',r>0?biPct(profit/r*100):'—'),biMetric('Cobertura de receita',total>0?biPct(r/total*100):'—','',chosen.length-valid.length+' itens sem margem confiável'),biMetric('Itens abaixo do custo',qty(negative.length))])+table(['Produto','Receita','Custo','Resultado bruto','Margem %'],valid.slice().sort((a,b)=>Number(b.estimatedMargin)-Number(a.estimatedMargin)).map(x=>[x.name,money(x.revenue),money(x.estimatedTotalCost),money(x.estimatedMargin),biPct(Number(x.estimatedMargin)/Number(x.revenue)*100)])),'Período '+from+' a '+to+'. Margem estimada pelas fichas técnicas, antes de taxas, fretes e despesas; não é lucro líquido nem margem de contribuição.'):'<p class="notice">'+esc(stateText('sales'))+'</p>';
 if(biArea==='profit')$('cc2Dash-profit').innerHTML+=soldMarginBox(results.monthlySales,'Rentabilidade mensal dos produtos vendidos',monthRange(m).join(' a '),stateText('monthlySales'),true);
 if(biArea==='commercial')$('biCommercial').innerHTML=soldMarginBox(results.sales,'Margem dos produtos vendidos no período',from+' a '+to,stateText('sales'),true)+soldMarginBox(results.monthlySales,'Margem dos produtos vendidos no mês',monthRange(m).join(' a '),stateText('monthlySales'));
 const cust=results.customers?.customers,cb=results.cashbacks?.totals,dated=A(cust).filter(x=>num(x.purchases)>0&&Number.isFinite(Date.parse(x.lastPurchase))),inactive=dated.filter(x=>Date.parse(x.lastPurchase)<Date.parse(biShift(today(),-15)+'T00:00:00-03:00'));
 if(biArea==='customers')$('biCRM').innerHTML=Array.isArray(cust)?biBox('Relacionamento e recompra',biGrid([biMetric('Sem compra há mais de 15 dias',qty(inactive.length),'','Última compra conhecida'),biMetric('Cashback disponível',cb?money(cb.available):'—')])+'<button class="btn" type="button" data-cc2-go="contacts">Abrir clientes</button> <button class="btn" type="button" data-cc2-go="cashbacks">Consultar cashback</button>','Histórico atual, independente da competência.'):'';
 if(biArea!=='intelligence')return;
 const goal=biGet('goal-'+m),actual=num(f?.revenueCents)===null?null:Number(f.revenueCents)/100;
 if(document.activeElement!==$('biGoal'))$('biGoal').value=goal??'';
 $('biGoalResult').innerHTML=num(goal)>0&&actual!==null?biGrid([biMetric('Realizado',money(actual)),biMetric('Meta',money(goal)),biMetric('Atingimento',biPct(actual/goal*100),'','Falta: '+money(Math.max(0,goal-actual)))])+'<div class="bi-track"><i style="width:'+Math.min(100,Math.max(0,actual/goal*100))+'%"></i></div>':'<p class="notice">'+(num(goal)>0?'Receita indisponível.':'Cadastre uma meta mensal.')+'</p>';
 const active=A(results.orders?.orders).filter(o=>o.seasonal?.campaignId&&!terminal.has(S(o.status).toUpperCase())),low=products.filter(x=>num(x.stockAvailable)!==null&&num(x.stockMinimum)>0&&Number(x.stockAvailable)<Number(x.stockMinimum)),bad=valid.filter(x=>Number(x.estimatedMargin)/Number(x.revenue)<.4),debt=results.customers?.summary?.debtCents,alerts=[];
 const add=(condition,title,detail,target,sub='')=>{if(condition)alerts.push([title,detail,target,sub])};
 add(num(f?.netCents)<0,'Resultado gerencial negativo',cents(f?.netCents),'financeiro','dre');
 add(num(debt)>0,'Saldo fiado em aberto',cents(debt),'receivables','debts');
 add(low.length,'Estoque abaixo do mínimo',low.length+' itens do relatório comercial','sales','stock');
 add(negative.length,'Itens abaixo do custo',negative.length+' produtos com margem negativa','sales','profit');
 add(bad.length,'Margem abaixo de 40%',bad.length+' itens da categoria selecionada','sales','profit');
 const pending=active.filter(o=>o.seasonal.depositStatus!=='PAID'),prod=active.filter(o=>o.seasonal.depositStatus==='PAID'&&S(o.seasonal.productionStatus).toUpperCase()!=='PRONTO');
 add(pending.length,'Sinais pendentes',pending.length+' encomendas','sazonais','orders');
 add(prod.length,'Produção pendente',prod.length+' encomendas com sinal','sazonais','production');
 add(inactive.length,'Oportunidade de recompra',inactive.length+' clientes','contacts');
 add(num(t?.itemRevenue)!==null&&num(pt?.itemRevenue)>0&&Number(t.itemRevenue)<Number(pt.itemRevenue),'Receita comercial em queda','Frente ao período anterior equivalente','sales','performance');
 $('cc2Dash-intelligence').innerHTML=biBox('Alertas e oportunidades',alerts.length?alerts.map(([a,b,c,d])=>'<div class="bi-alert"><div><b>'+esc(a)+'</b><small>'+esc(b)+'</small></div><button class="btn small" type="button" data-cc2-go="'+esc(c)+'" data-cc2-sub="'+esc(d)+'">Analisar →</button></div>').join(''):'<p class="notice">Nenhum alerta nos dados disponíveis. Confira o estado das consultas.</p>','Regras automáticas sobre dados consultados; não modifica cadastros ou pedidos.');
}
function dashboardTabs(panel){
 const body=panel.querySelector('.cc2-body'),tabs=document.createElement('nav');tabs.className='cw-tabs';tabs.setAttribute('aria-label','Dashboards gerenciais');
 const groups=[
 ['overview','📊 Visão geral',['cc2Finance','cc2Chart']],
 ['commercial','🛒 Comercial',[]],
 ['profit','📈 Rentabilidade',[]],
 ['finance','💰 Financeiro',[]],
 ['customers','👥 Clientes e CRM',[]],
 ['credit','💳 Conta cliente / fiados',[]],
 ['season','🎁 Encomendas',['cc2Season','cc2Dates']],
 ['stock','📦 Estoque e fichas',['cc2Alerts','cc2Details']],
 ['intelligence','⚡ Metas e ações',[]],
 ['digital','📱 Loja digital',[]]
 ];
 const panes=new Map();
 for(const [key,label,ids] of groups){
  const button=document.createElement('button');button.type='button';button.className='cw-tab';button.dataset.dashArea=key;button.textContent=label;tabs.append(button);
  const pane=document.createElement('section');pane.dataset.dashPane=key;pane.setAttribute('aria-label',label);pane.style.minWidth='0';
  const first=ids.length?$(ids[0]):null;
  if(first){let before=first.previousElementSibling;const move=[];while(before&&(/^(H3|P)$/.test(before.tagName))){move.unshift(before);before=before.previousElementSibling;}move.forEach(el=>pane.append(el));ids.forEach(id=>pane.append($(id)));}
  else{const heading=document.createElement('h3');heading.className='cc2-section-title';heading.textContent=label;pane.append(heading);const content=document.createElement('div');content.id='cc2Dash-'+key;pane.append(content);}
  if(key==='overview'){const extra=document.createElement('div');extra.id='cc2Dash-overview';pane.insertBefore(extra,$('cc2Chart'));}
  body.insertBefore(pane,body.lastElementChild);panes.set(key,pane);
 }
 $('cc2Status').insertAdjacentElement('afterend',tabs);
 function choose(key){biArea=key;const range=$('biRange')?.closest('.bi-filter');if(range&&['commercial','profit'].includes(key))$('cc2Dash-'+key)?.before(range);const month=$('cc2Month');if(month?.parentElement)month.parentElement.hidden=!['overview','finance','intelligence','commercial','profit','stock'].includes(key);for(const [name,pane] of panes){pane.hidden=name!==key;pane.style.display=name===key?'':'none';}for(const b of tabs.children){const active=b.dataset.dashArea===key;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));}}
 tabs.addEventListener('click',e=>{const b=e.target.closest('button[data-dash-area]');if(b&&b.dataset.dashArea!==biArea){choose(b.dataset.dashArea);window.dispatchEvent(new CustomEvent('caseirinho:bi-area',{detail:{area:biArea}}));void load(false);}});
 choose('overview');
 // Preserve original operational widgets, but show them only in their dedicated dashboard.
 const digital=$('cc2Dash-digital'),root=$('dashboard');
 for(const el of [...root.children])if(el!==panel)digital.append(el);
}
function bars(title,rows,get,format){
 const valid=A(rows).filter(x=>num(get(x))!==null&&Number(get(x))>=0).slice(0,8),max=Math.max(1,...valid.map(x=>Number(get(x))));
 return '<div class="cc2-chart" style="min-width:0"><h4>'+esc(title)+'</h4>'+ (valid.length?valid.map(x=>'<div style="margin:12px 0"><div style="display:flex;justify-content:space-between;gap:8px"><b style="overflow-wrap:anywhere">'+esc(x.name||x.abc||'Sem identificação')+'</b><strong style="white-space:nowrap">'+esc(format(get(x)))+'</strong></div><div style="height:8px;background:#e5e7eb;border-radius:8px;overflow:hidden;margin-top:5px"><div style="height:100%;background:#16856b;width:'+Math.min(100,Number(get(x))/max*100)+'%"></div></div></div>').join(''):'<p class="notice">Sem registros para exibir.</p>')+'</div>';
}

function contributionPremium(data,month,state){
 const x=data?.contribution||{},available=!!data?.contribution;
 const val=k=>num(x[k]),fmt=k=>cents(val(k)),result=val('netCents'),margin=val('margin'),target=val('targetCents'),remaining=val('remainingCents');
 const revised=x.version>=2;
  const forecast=!available?state:!revised?'Projeção anterior • atualização pendente':x.complete?'CMV apurado pelos custos atuais':'Estimativa • há custos pendentes';
 const end=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
 let sellingDays=0;for(let d=biShift(today(),1);d<=end&&d.startsWith(month);d=biShift(d,1)){const w=new Date(d+'T12:00:00Z').getUTCDay();if(w>=2&&w<=6)sellingDays++;}
 const progress=target>0?Math.max(0,Math.min(100,x.revenueCents/target*100)):target===0?100:0;
 const tile=(tone,icon,label,value,detail,link='')=>'<div class="cp-tile cp-'+tone+'"><span class="cp-icon" aria-hidden="true">'+icon+'</span><small>'+esc(label)+'</small><b>'+esc(value)+'</b><small>'+esc(detail)+'</small>'+link+'</div>';
 const detail=(label,target,sub)=>'<button type="button" class="cp-link" data-cc2-go="'+target+'" data-cc2-sub="'+sub+'">'+label+' →</button>';
 const pct=v=>v===null?'—':biPct(v*100);
 const note=!available?'Aguardando dados financeiros da competência. Nenhum valor é presumido como zero.':!x.reconciled?'Receitas não conciliadas: resultado e metas indisponíveis.':x.complete?'Todos os itens possuem custo informado; valores históricos ainda usam o custo atual.':x.missingLines+' item(ns) sem custo e '+x.externalMissing+' lançamento(s) avulso(s) sem custo. Receita sem custo: '+fmt('uncoveredRevenueCents')+'. Complemento estimado: '+fmt('estimatedUncoveredCostCents')+'. Não representa resultado definitivo.';
 const model=(p)=>result!==null&&margin>0?Math.max(0,Math.ceil((p*100-result)/margin)):null;
 const goal=biGet('profit-goal-'+month,1000);
 return '<section class="cp-panel"><header class="cp-header"><div><small>CASEIRINHO • CONTROLADORIA INTELIGENTE</small><h3>Performance financeira</h3><p>Faturamento não é lucro. Cada venda recupera o resultado pela contribuição após custos e taxas.</p></div><span class="cp-status">'+esc(forecast)+'</span></header>'+
 '<div class="cp-grid">'+
 tile('green','↗','Receita realizada',fmt('revenueCents'),qty(results.finance?.summary?.orders)+' pedidos concluídos • inclui avulsas',detail('Detalhar','financeiro','dre'))+
 tile('amber','◈','CMV '+(x.complete?'apurado':'estimado'),fmt('estimatedCostCents'),'Custo conhecido: '+fmt('knownCostCents'),detail('Fichas e custos','fichas',''))+
 tile('blue','↗','Lucro bruto',fmt('grossCents'),'Receita menos CMV')+
 tile('purple','%','Margem de contribuição',pct(margin),revised?'Após CMV e despesas vinculadas à venda':'Após CMV, despesas variáveis e tributos')+
 tile('purple','▤',revised?'Despesas e obrigações do mês':'Despesas fixas e obrigações',fmt('fixedCents'),revised?'Inclui '+fmt('periodNonProportionalCents')+' de gastos não proporcionais; perdas e parcelas':'Pessoal, perdas e parcelas',detail('Detalhar despesas','financeiro','dre'))+
 tile('amber','−',revised?'Despesas proporcionais à venda':'Despesas variáveis e tributos',fmt('variableCents'),revised?'Taxas, comissões, frete e tributos de venda registrados':'Deduzidos da contribuição')+
 tile('blue','＋','Contribuição das vendas',fmt('contributionCents'),'Valor disponível para cobrir as obrigações do mês')+
 tile('teal','✓','Cobertura do CMV',x.revenueCents>0?pct(x.coveredRevenueCents/x.revenueCents):'—','Receita com custo: '+fmt('coveredRevenueCents'))+
 '</div><div class="cp-result cp-'+(result===null?'blue':result<0?'red':'green')+'"><small>RESULTADO GERENCIAL '+(x.complete?'':'ESTIMADO')+'</small><b>'+esc(cents(result))+'</b><small>'+esc(result===null?'Aguardando custos e conciliação':result<0?'Abaixo do ponto de equilíbrio':'Ponto de equilíbrio atingido')+'</small></div>'+
 '<div class="cp-heading"><h4>Metas e ponto de equilíbrio</h4><p>'+esc(revised?'Projeção com o mix atual de vendas. Gastos do mês são cobertos uma vez, sem repetir despesas pontuais a cada venda.':'Projeção pela margem de contribuição atual; novas vendas usam o CMV dos itens vendidos.')+'</p></div><div class="cp-grid">'+
 tile('blue','◎','Faturamento mínimo do mês',cents(target),'Despesas e obrigações ÷ margem de contribuição')+
 tile('amber','↗','Falta faturar',cents(remaining),'Prejuízo a recuperar ÷ margem de contribuição')+
 tile('teal','▦','Meta por dia de venda',remaining!==null&&sellingDays>0?cents(Math.ceil(remaining/sellingDays)):'—',sellingDays+' dias restantes (terça a sábado)')+
 tile('teal','★','Meta para lucrar R$ 1.000',result!==null&&margin>0?cents(x.revenueCents+model(1000)):'—','Faturamento total projetado')+
 '</div><div class="cp-progress"><div><strong>Progresso da meta</strong><b>'+esc(target===null?'—':biPct(progress))+'</b></div><div class="cp-track" role="progressbar" aria-label="Meta atingida" aria-valuenow="'+Math.round(progress)+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+progress+'%"></i></div><small>'+esc(fmt('revenueCents')+' realizados de '+cents(target))+'</small></div>'+
 '<div class="cp-sim"><label for="cpProfit">Simulador • lucro desejado (R$)</label><input id="cpProfit" type="number" min="0" max="1000000" step="100" value="'+esc(goal)+'"><div><small>Faturamento adicional necessário</small><strong id="cpSimResult">'+esc(result!==null?cents(model(goal)):'—')+'</strong></div></div>'+
 '<div class="cp-heading"><h4>Qualidade dos custos</h4><p>Valores pendentes não são tratados como lucro.</p></div><div class="cp-grid cp-quality">'+tile('blue','✓','CMV conhecido',fmt('knownCostCents'),'Custo calculado ou informado')+tile('amber','!','Receita sem custo informado',fmt('uncoveredRevenueCents'),qty(x.externalMissing)+' lançamento(s) avulso(s) sem custo')+tile('amber','≈','CMV complementar estimado',fmt('estimatedUncoveredCostCents'),qty(x.missingLines)+' item(ns) sem custo')+tile('purple','▤','Compras excluídas do resultado',fmt('purchasesExcludedCents'),'Evita dupla dedução')+'</div><p class="cp-note">'+esc(note)+' Compras de estoque excluídas desta visão: '+esc(fmt('purchasesExcludedCents'))+'. '+esc(revised?'A meta considera apenas lançamentos registrados: contas recorrentes ou gastos futuros ainda não lançados podem aumentá-la. Gás, utensílios, internet, telefone e outros gastos sem vínculo direto com a venda ficam na competência e não são replicados como percentual.':'')+' Valores não substituem DRE contábil nem fluxo de caixa.</p></section>';
}
function wireContribution(data,month){
 const input=$('cpProfit'),out=$('cpSimResult'),x=data?.contribution;
 if(!input||!out)return;
 if(!x){input.oninput=()=>{const v=Number(input.value);if(input.value!==''&&Number.isFinite(v)&&v>=0&&v<=1000000)biSet('profit-goal-'+month,v);out.textContent='—';};return;}
 input.oninput=()=>{const v=Number(input.value);if(input.value===''||!Number.isFinite(v)||v<0||v>1000000){out.textContent='—';return;}biSet('profit-goal-'+month,v);out.textContent=x.netCents!==null&&x.margin>0?cents(Math.max(0,Math.ceil((v*100-x.netCents)/x.margin))):'—';};
}


/* The overview is mounted once. Reconcile text and attributes without replacing
   existing cards, chart bars, inputs or event targets on each response. */
function patchOverviewNode(current,next){
 if(current.nodeType!==next.nodeType||current.nodeName!==next.nodeName){current.replaceWith(next.cloneNode(true));return;}
 if(current.nodeType===3||current.nodeType===8){if(current.nodeValue!==next.nodeValue)current.nodeValue=next.nodeValue;return;}
 if(current.nodeType!==1)return;
 for(const attr of [...current.attributes])if(!next.hasAttribute(attr.name))current.removeAttribute(attr.name);
 for(const attr of [...next.attributes]){
  if(current.tagName==='INPUT'&&attr.name==='value'){
   if(current.getAttribute('value')!==attr.value)current.setAttribute('value',attr.value);
   continue;
  }
  if(current.getAttribute(attr.name)!==attr.value)current.setAttribute(attr.name,attr.value);
 }
 const before=[...current.childNodes],after=[...next.childNodes];
 for(let i=0;i<after.length;i++){if(before[i])patchOverviewNode(before[i],after[i]);else current.append(after[i].cloneNode(true));}
 for(let i=after.length;i<before.length;i++)before[i].remove();
}
function patchOverviewHTML(root,html){
 if(!root)return;
 const template=document.createElement('template');template.innerHTML=html;
 const before=[...root.childNodes],after=[...template.content.childNodes];
 for(let i=0;i<after.length;i++){if(before[i])patchOverviewNode(before[i],after[i]);else root.append(after[i].cloneNode(true));}
 for(let i=after.length;i<before.length;i++)before[i].remove();
}
function renderStableOverview(month,stateText){
 const root=$('cc2Dash-overview');if(!root)return;
 const changed=root.dataset.month!==month;
 patchOverviewHTML(root,contributionPremium(results.contribution,month,stateText('contribution'))+soldMarginBox(results.monthlySales,'Relatório comercial • inclui pedidos aceitos',monthRange(month).join(' a '),stateText('monthlySales'),false,true));
 root.dataset.month=month;
 const input=$('cpProfit');if(changed&&input)input.value=biGet('profit-goal-'+month,1000);
 wireContribution(results.contribution,month);
}
function renderStableTrend(month,stateText){
 const current=new Map(A(results.finance?.days).map(x=>[S(x.day).slice(-2),x])),previous=new Map(A(results.previousFinance?.days).map(x=>[S(x.day).slice(-2),x]));
 const daily=x=>num(x?.completedCents)===null||num(x?.manualCents)===null?null:Number(x.completedCents)+Number(x.manualCents);
 const max=Math.max(1,...[...current.values(),...previous.values()].map(x=>daily(x)||0));
 const count=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).getUTCDate();
 const bars=Array.from({length:31},(_,i)=>{
  const day=String(i+1).padStart(2,'0'),v=daily(current.get(day)),p=daily(previous.get(day));
  return '<div class="bi-day" '+(i>=count?'style="visibility:hidden" ':'')+'title="'+esc(month+'-'+day+' | Atual '+cents(v)+' | Anterior '+cents(p))+'"><i style="height:'+Math.max(0,(v||0)/max*100)+'%"></i><i style="height:'+Math.max(0,(p||0)/max*100)+'%"></i></div>';
 }).join('');
 patchOverviewHTML($('biTrend'),biBox('Evolução diária da receita','<p><span style="color:#2864d7">■ Atual</span>　<span style="color:#879bbd">■ Anterior</span></p><div class="bi-daychart">'+bars+'</div><p class="subtitle bi-trend-state">'+esc(results.finance?'Compare os dias equivalentes. Passe o cursor para consultar os valores.':stateText('finance'))+'</p>','Receita por dia da competência selecionada.'));
}

function renderDashboards(stateText){
 const f=results.finance?.summary,sales=results.sales,t=sales?.totals,c=results.customers?.summary,customers=results.customers?.customers,m=$('cc2Month').value;
 const wrap=cards=>'<div class="grid stats">'+cards.join('')+'</div>';
 const missing=key=>'<p class="notice">'+esc(stateText(key))+'</p>';
 const ticket=(v,n,fmt)=>num(v)!==null&&num(n)>0?fmt(Number(v)/Number(n)):'—';
 const sumKnown=(...v)=>v.some(x=>num(x)===null)?null:v.reduce((a,b)=>a+Number(b),0);
 const link=(label,target,sub='')=>'<button class="btn" type="button" data-cc2-go="'+esc(target)+'" data-cc2-sub="'+esc(sub)+'">'+esc(label)+' →</button>';
 if(biArea==='overview')renderStableOverview(m,stateText);
 const pt=results.previousSales?.totals;
 const [from,to]=biRange(m),[pf,pe]=biPrev(from,to);
 if(biArea==='commercial')$('cc2Dash-commercial').innerHTML=t?'<p class="subtitle">E-commerce: pedidos confirmados de '+esc(from)+' a '+esc(to)+'. Comparação com '+esc(pf)+' a '+esc(pe)+' (mesma duração).</p>'+biGrid([
 biMetric('Pedidos confirmados',qty(t.orders),biDelta(t.orders,pt?.orders),'Volume de pedidos'),
 biMetric('Ticket médio',ticket(t.ordersTotal,t.orders,money),biDelta(num(t.ordersTotal)!==null&&num(t.orders)>0?Number(t.ordersTotal)/Number(t.orders):null,num(pt?.ordersTotal)!==null&&num(pt?.orders)>0?Number(pt.ordersTotal)/Number(pt.orders):null),'Total dos pedidos ÷ pedidos'),
 biMetric('Receita de itens',money(t.itemRevenue),biDelta(t.itemRevenue,pt?.itemRevenue),'Sem frete ou rateio de cupons'),
 biMetric('Quantidade vendida',qty(t.quantity),biDelta(t.quantity,pt?.quantity),'Soma das unidades de venda'),
 biMetric('Mix com saída',qty(t.products),'','SKUs distintos'),
 biMetric('Cancelados / rejeitados',qty(t.canceledExcluded),'','Excluídos do relatório')
 ])+'<div class="grid two">'+bars('Produtos líderes em receita',sales.topRevenue,x=>x.revenue,money)+bars('Produtos líderes em quantidade',sales.topQuantity,x=>x.quantity,qty)+bars('Participação por categoria',sales.categories,x=>x.revenue,money)+bars('Curva ABC • concentração da receita',A(sales.abcSummary).map(x=>({...x,name:'Classe '+x.abc})),x=>x.revenue,money)+'</div>'+link('Consultar vendas e curva ABC','sales','analysis'):missing('sales');
 const entries=results.finance?.entries,operating=A(entries).filter(x=>!['RECEITA_AVULSA','ATIVO'].includes(S(x.kind))&&x.status==='PENDENTE'),overdue=operating.filter(x=>x.dueDate&&S(x.dueDate).slice(0,10)<today());
 const overdueTotal=Array.isArray(entries)&&overdue.every(x=>num(x.amountCents)!==null)?overdue.reduce((a,x)=>a+Number(x.amountCents),0):null;
 const dre=[['Receita operacional',f?.revenueCents],['(-) Custos de produção',f?.productionCents],['(-) Compras para revenda',f?.resaleCents],['(=) Resultado bruto',f?.grossCents],['(-) Despesas fixas',f?.fixedCents],['(-) Despesas variáveis',f?.variableCents],['(-) Pessoal',sumKnown(f?.payrollCents,f?.employeeExpensesCents)],['(-) Tributos',f?.taxesCents],['(-) Parcelas de ativos',f?.assetInstallmentExpenseCents],['(=) Resultado gerencial',f?.netCents]];
 if(biArea==='finance')$('cc2Dash-finance').innerHTML=f?'<p class="subtitle">Competência '+esc(m)+' • despesas, obrigações e composição do DRE. Não deduza os gastos a pagar novamente do resultado.</p>'+wrap([
 card('Gastos a pagar',cents(f.unpaidOperatingCents),'Obrigações da competência','financeiro','entries',num(f.unpaidOperatingCents)>0),
 card('Despesas vencidas',cents(overdueTotal),'Lançamentos operacionais pendentes da competência','financeiro','entries',num(overdueTotal)>0),
 card('Gastos com pessoal',cents(sumKnown(f.payrollCents,f.employeeExpensesCents)),'Pagamentos e despesas de funcionários','financeiro','payroll'),
 card('Parcelas de ativos',cents(f.assetInstallmentExpenseCents),'Despesa gerencial da competência','financeiro','assets')
 ])+'<div class="grid two">'+biBox('DRE gerencial resumido',table(['Composição','Valor'],dre.map(([l,v])=>[l,cents(v)])),'Resultado gerencial, não lucro contábil.')+bars('Estrutura dos gastos',[
 {name:'Produção e revenda',v:f.costCents},{name:'Despesas fixas',v:f.fixedCents},{name:'Despesas variáveis',v:f.variableCents},{name:'Pessoal',v:sumKnown(f.payrollCents,f.employeeExpensesCents)},{name:'Tributos',v:f.taxesCents},{name:'Parcelas de ativos',v:f.assetInstallmentExpenseCents}
 ],x=>x.v,cents)+'</div>'+link('Abrir DRE completo','financeiro','dre'):missing('finance');
 const recurring=A(customers).filter(x=>num(x.purchases)>1),one=A(customers).filter(x=>num(x.purchases)===1),buyers=A(customers).filter(x=>num(x.purchases)>0);
 if(biArea==='customers')$('cc2Dash-customers').innerHTML=c&&Array.isArray(customers)?'<p class="subtitle">Relacionamento, frequência e fidelização • histórico atual. '+esc(results.customers.truncated?'Histórico limitado pela API.':'')+'</p>'+wrap([
 card('Clientes com compras',qty(buyers.length),'Pelo menos uma compra concluída','receivables','accounts'),
 card('Clientes recorrentes',qty(recurring.length),'Duas ou mais compras concluídas','contacts'),
 card('Taxa de recompra',buyers.length?biPct(recurring.length/buyers.length*100):'—','Recorrentes ÷ clientes compradores','contacts'),
 card('Clientes de compra única',qty(one.length),'Oportunidade de segunda compra','contacts')
 ])+bars('Clientes por frequência de compra',buyers.slice().sort((a,b)=>Number(b.purchases)-Number(a.purchases)),x=>x.purchases,qty):missing('customers');
 const debtors=A(customers).filter(x=>num(x.debtCents)>0).sort((a,b)=>Number(b.debtCents)-Number(a.debtCents));
 if(biArea==='credit')$('cc2Dash-credit').innerHTML=c&&Array.isArray(customers)?'<p class="subtitle">Conta corrente de clientes • posição atual de todas as datas. '+esc(results.customers.truncated?'Histórico limitado pela API.':'')+'</p>'+wrap([
 card('Saldo fiado total',cents(c.debtCents),'Saldo a receber conforme conta corrente','receivables','debts',num(c.debtCents)>0),
 card('Clientes com saldo devedor',qty(debtors.length),'Contas com saldo positivo','receivables','debts'),
 card('Saldo médio por devedor',ticket(c.debtCents,debtors.length,cents),'Saldo total ÷ devedores','receivables','debts'),
 card('Maior saldo individual',debtors.length?cents(debtors[0].debtCents):cents(0),'Prioridade de cobrança','receivables','debts')
 ])+bars('Maiores saldos a receber',debtors,x=>x.debtCents,cents)+link('Consultar conta corrente e recebimentos','receivables','accounts'):missing('customers');
}
function mount(){
 const root=$('dashboard');if(!root||$('caseirinhoTodayOps'))return;
 const panel=document.createElement('article');panel.id='caseirinhoTodayOps';panel.className='card';panel.style.cssText='margin-bottom:16px;border:1px solid #b8d6be';
 panel.innerHTML='<div class="cc2-hero"><div><span class="cc2-kicker">Business Intelligence • Gestão estratégica</span><h2>Caseirinho Insights BI</h2><p>Desempenho, rentabilidade e decisões em um único painel executivo.</p></div><img class="cc2-hero-mark" src="./icons/icon-192.png?v=20261201-brand108" alt="Caseirinho"></div><div class="cc2-body"><div class="toolbar cc2-filter"><label>Competência DRE <input id="cc2Month" type="month" aria-label="Competência gerencial"></label><button class="btn primary" id="cc2Refresh" type="button">↻ Atualizar indicadores</button></div><div class="notice cc2-status" id="cc2Status" role="status">Entre na Central para consultar.</div><h3 class="cc2-section-title"><span aria-hidden="true">💰</span> Visão executiva</h3><div class="grid stats" id="cc2Finance"></div><div id="cc2Chart"></div><h3 class="cc2-section-title cc2-season-title"><span aria-hidden="true">🎁</span> Encomendas e logística</h3><p class="subtitle">Encomendas de todas as datas de entrega, exceto canceladas; não somar ao DRE.</p><div class="grid stats" id="cc2Season"></div><div id="cc2Dates"></div><h3 class="cc2-section-title cc2-alert-title"><span aria-hidden="true">⚡</span> Estoque e qualidade das fichas</h3><div class="grid stats" id="cc2Alerts"></div><div id="cc2Details"></div><div class="toolbar"><button class="btn primary" data-cc2-go="sazonais" data-cc2-sub="production" type="button">👩‍🍳 Produção e insumos</button><button class="btn" data-cc2-go="operations" type="button">🩺 Integração da loja</button><button class="btn" data-cc2-go="receivables" type="button">💳 Conta Cliente</button></div></div>';
 root.prepend(panel);dashboardTabs(panel);
 $('cc2Month').value=today().slice(0,7);$('cc2Month').max=today().slice(0,7);
 $('cc2Refresh').onclick=()=>load(true);
 $('cc2Month').onchange=()=>{biRangeOverride=null;biCategory='all';biSync();$('biGoal').value='';load(true)};
 biMount(panel);
 renderStableOverview($('cc2Month').value,()=> 'Aguardando consulta');renderStableTrend($('cc2Month').value,()=> 'Aguardando consulta');
 panel.addEventListener('click',e=>{const b=e.target.closest('[data-cc2-go]');if(b)go(b.dataset.cc2Go,b.dataset.cc2Sub||'')});
}
function clear(){results={};last=0;busy=false;loadedMonth='';biCache.clear();biInFlight.clear();pendingKeys.clear();failedKeys.clear();for(const id of ['cc2Finance','cc2Chart','cc2Season','cc2Dates','cc2Alerts','cc2Details','cc2Dash-commercial','cc2Dash-finance','cc2Dash-customers','cc2Dash-credit','cc2Dash-profit','cc2Dash-intelligence','biCompare','biCommercial','biSeason','biCRM','biGoalResult'])$(id)?.replaceChildren();if($('cc2Month')?.value){renderStableOverview($('cc2Month').value,()=> 'Aguardando consulta');renderStableTrend($('cc2Month').value,()=> 'Aguardando consulta');}if($('cc2Status'))$('cc2Status').textContent='Entre na Central para consultar.'}
function render(){
 const f=results.finance?.summary,orders=results.orders?.orders,health=results.health,fp=results.fichas?.products,sales=results.sales?.products;
 const stateText=key=>pendingKeys.has(key)?'Carregando…':failedKeys.has(key)?'Tente atualizar':'A consultar';
 renderDashboards(stateText);renderBI(stateText);
 const statusMsg=key=>pendingKeys.has(key)?'Carregando indicadores…':failedKeys.has(key)?'Consulta indisponível. Toque em atualizar para tentar novamente.':'Aguardando consulta.';
 // Executive summary is rendered by renderBI; no second set of financial cards or chart.
 if(biArea==='season'){
 const campaigns=new Map(A(orders).filter(o=>o.seasonal?.campaignId).map(o=>[S(o.seasonal.campaignId),o.seasonal.campaignTitle||o.seasonal.campaignId]));if(!campaigns.has(biCampaign))biCampaign='all';$('biCampaign').innerHTML='<option value="all">Todas as campanhas</option>'+[...campaigns].map(([id,label])=>'<option value="'+esc(id)+'">'+esc(label)+'</option>').join('');$('biCampaign').value=biCampaign;
 const valid=A(orders).filter(o=>o.seasonal?.campaignId&&!cancelled.has(S(o.status).toUpperCase())&&(biCampaign==='all'||S(o.seasonal.campaignId)===biCampaign));
 const open=valid.filter(o=>!terminal.has(S(o.status).toUpperCase()));
 const paid=o=>{const a=num(o.seasonal?.depositPaid),b=num(o.seasonal?.balancePaid);return a===null||b===null?null:a+b};
 const sum=(arr,get)=>{const values=arr.map(get);return values.some(v=>v===null)?null:values.reduce((a,b)=>a+b,0)};
 const due=o=>num(o.total)===null||paid(o)===null?null:Math.max(0,Number(o.total)-paid(o));
 $('cc2Season').innerHTML=Array.isArray(orders)?[
 card('Total encomendado',money(sum(valid,o=>num(o.total))),'Inclui encomendas concluídas','sazonais','orders'),
 card('Recebido registrado',money(sum(valid,paid)),'Sinal e saldo registrados, não extrato bancário','sazonais','orders'),
 card('Saldo em aberto',money(sum(valid,due)),'Total menos pagamentos registrados','sazonais','orders'),
 card('Sinais pendentes',qty(open.filter(o=>o.seasonal.depositStatus!=='PAID').length),'Pedidos ativos sem sinal confirmado','sazonais','orders',true),
 card('A preparar',qty(open.filter(o=>o.seasonal.depositStatus==='PAID'&&!['PRONTO'].includes(S(o.seasonal.productionStatus).toUpperCase())).length),'Encomendas com sinal, ainda em preparação','sazonais','production'),
 card('Prontas',qty(open.filter(o=>o.seasonal.productionStatus==='PRONTO').length),'Aguardam entrega/retirada','sazonais','production')
 ].join(''):'<p class="notice">'+statusMsg('orders')+'</p>';
 $('biSeason').innerHTML=Array.isArray(orders)?biBox('Operação e campanha',biGrid([biMetric('Concluídas',qty(valid.filter(o=>terminal.has(S(o.status).toUpperCase())).length),'','Entregues ou retiradas'),biMetric('Números da sorte registrados',qty(valid.filter(o=>Number.isInteger(o.seasonal.numeroSorte)&&o.seasonal.numeroSorte>=1&&o.seasonal.numeroSorte<=100).length),'','Não substitui a apuração oficial'),biMetric('Entregas pendentes',qty(open.filter(o=>o.mode==='ENTREGA').length)),biMetric('Retiradas pendentes',qty(open.filter(o=>o.mode==='RETIRADA').length)),biMetric('Publicação pendente',health?.products?qty(health.products.pending):'—','','Produtos sazonais')])+'<button class="btn" type="button" data-cc2-go="sazonais" data-cc2-sub="production">Planejamento de produção →</button>'):'';
 const byDate=new Map();for(const o of open){const d=/^\d{4}-\d{2}-\d{2}/.test(S(o.deliveryDate))?S(o.deliveryDate).slice(0,10):'Sem data';const a=byDate.get(d)||[];a.push(o);byDate.set(d,a)}
 $('cc2Dates').innerHTML=Array.isArray(orders)&&open.length?'<h4>Agenda de entregas e retiradas</h4>'+table(['Data','Pedidos ativos','Sinal pendente','Saldo a receber'],[...byDate].sort((a,b)=>a[0].localeCompare(b[0])).map(([d,a])=>[/^\d/.test(d)?d.split('-').reverse().join('/'):d,qty(a.length),qty(a.filter(o=>o.seasonal.depositStatus!=='PAID').length),money(sum(a,due))])):'';
 }
 if(biArea!=='stock')return;
 const missing=A(fp).filter(p=>A(p.types).some(t=>S(t).toLowerCase().includes('produto acabado'))&&p.costStatus==='SEM_FICHA_TECNICA');
 const incomplete=A(fp).filter(p=>p.hasFicha&&p.costStatus!=='CUSTO_CALCULADO');
 const low=A(sales).filter(p=>num(p.stockAvailable)!==null&&num(p.stockMinimum)>0&&Number(p.stockAvailable)<Number(p.stockMinimum));
 const rows=A(sales),without=rows.filter(x=>num(x.stockAvailable)===null),zero=rows.filter(x=>num(x.stockAvailable)!==null&&Number(x.stockAvailable)<=0),excess=rows.filter(x=>num(x.stockAvailable)!==null&&num(x.stockMaximum)>0&&Number(x.stockAvailable)>Number(x.stockMaximum));
 const coverage=rows.filter(x=>num(x.stockAvailable)!==null&&num(x.quantity42d)>0).map(x=>({...x,days:Number(x.stockAvailable)/(Number(x.quantity42d)/42)})).sort((a,b)=>a.days-b.days);
 $('cc2Alerts').innerHTML=[
 card('Sem estoque ou negativo',Array.isArray(sales)?qty(zero.length):stateText('sales'),'Itens do relatório com saldo informado','sales','stock',zero.length>0),
 card('Abaixo do mínimo',Array.isArray(sales)?qty(low.length):stateText('sales'),'Mínimo cadastrado no ERP','sales','stock',low.length>0),
 card('Acima do máximo',Array.isArray(sales)?qty(excess.length):stateText('sales'),'Máximo cadastrado no ERP','sales','stock'),
 card('Saldo indisponível',Array.isArray(sales)?qty(without.length):stateText('sales'),'Sem saldo no relatório','sales','stock'),
 card('Acabados sem ficha',Array.isArray(fp)?qty(missing.length):stateText('fichas'),'Produtos acabados sem receita técnica','fichas','sem_ficha',missing.length>0),
 card('Fichas com custo incompleto',Array.isArray(fp)?qty(incomplete.length):stateText('fichas'),'Conferir rendimento e insumos','fichas','incomplete',incomplete.length>0)
 ].join('');
 $('cc2Details').innerHTML=biBox('Reposição e cobertura de estoque',table(['Produto','Saldo','Mínimo','Déficit'],low.slice(0,20).map(p=>[p.name,qty(p.stockAvailable),qty(p.stockMinimum),qty(Number(p.stockMinimum)-Number(p.stockAvailable))]))+table(['Produto','Saldo','Cobertura estimada (dias)'],coverage.slice(0,12).map(p=>[p.name,qty(p.stockAvailable),qty(Math.max(0,p.days))])),'A cobertura usa o giro histórico de 42 dias. A análise abrange apenas produtos retornados pelo relatório; não representa todo o estoque.');

}
const BI_AREAS={
 overview:['contribution','finance','previousFinance','monthlySales'],commercial:['sales','previousSales','monthlySales'],profit:['sales','monthlySales'],finance:['finance'],
 customers:['customers','cashbacks'],credit:['customers'],season:['orders','health'],stock:['sales','fichas'],
 intelligence:['finance','customers','orders','sales','previousSales'],digital:[]
};
const BI_LABELS={contribution:'resultado com CMV',monthlySales:'margem mensal dos produtos',finance:'financeiro',orders:'encomendas',health:'publicação',fichas:'fichas técnicas',sales:'vendas/estoque',customers:'contas de clientes',previousFinance:'comparativo financeiro',previousSales:'comparativo comercial',cashbacks:'cashback'};
function biTasks(month){
 const [from,to]=biRange(month),[pf,pe]=biPrev(from,to),pm=biMonth(month);
 return {
 finance:['finance/overview?month='+encodeURIComponent(month),x=>x?.month===month&&!!x.summary],
  contribution:['finance/contribution?month='+encodeURIComponent(month),x=>x?.month===month&&[1,2].includes(x?.contribution?.version)],
 orders:['seasonal-orders',x=>x?.ok&&Array.isArray(x.orders)],
 health:['seasonal-operation-health',x=>x?.ok&&!!x.products],
 fichas:['fichas',x=>x?.ok&&Array.isArray(x.products)],
 monthlySales:['product-sales-abc?from='+encodeURIComponent(monthRange(month)[0])+'&to='+encodeURIComponent(monthRange(month)[1]),x=>Array.isArray(x?.products)],
 sales:['product-sales-abc?from='+encodeURIComponent(from)+'&to='+encodeURIComponent(to),x=>Array.isArray(x?.products)],
 customers:['customer-accounts',x=>!!x?.summary&&Array.isArray(x.customers)],
 previousFinance:['finance/overview?month='+encodeURIComponent(pm),x=>x?.month===pm&&!!x.summary],
 previousSales:['product-sales-abc?from='+encodeURIComponent(pf)+'&to='+encodeURIComponent(pe),x=>Array.isArray(x?.products)],
 cashbacks:['cashback-customers',x=>!!x?.totals]
 };
}
function biReadRequest(b,token,path,check){
 const existing=biInFlight.get(path);if(existing)return existing;
 // Time budget for the dashboard UI; existing API networking/retry logic is unchanged.
 let timer;const remote=Promise.resolve().then(()=>b.api(path)).then(data=>{
  if(!check(data))throw Error('Resposta incompleta');
  if(bridge()?.st?.token===token){biCache.set(path,{value:data,at:Date.now()});if(biCache.size>40)biCache.delete(biCache.keys().next().value);}
  return data;
 });
 const timed=Promise.race([remote,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tempo limite da consulta')),18000)})]).finally(()=>{clearTimeout(timer);if(biInFlight.get(path)===timed)biInFlight.delete(path);});
 biInFlight.set(path,timed);return timed;
}
function biButtons(loading){
 busy=loading;$('cc2Refresh').disabled=loading;$('cc2Month').disabled=loading;
 for(const e of document.querySelectorAll('#biRange button,#biApply,#biFrom,#biTo'))e.disabled=loading;
}
async function load(force=false){
 mount();const b=bridge(),token=b?.st?.token;if(!token){clear();biButtons(false);return}
 if(token!==session){session=token;generation++;clear();}
 const month=$('cc2Month').value;
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||month>today().slice(0,7)){$('cc2Status').textContent='Selecione uma competência válida.';return}
 const area=biArea,run=++generation,all=biTasks(month),keys=BI_AREAS[area]||[],active=()=>run===generation&&bridge()?.st?.token===token;
 // Rebind all known cached results to the exact selected date range, never display another period.
 results={};for(const [key,[path]] of Object.entries(all)){const cached=biCache.get(path);if(cached)results[key]=cached.value}
 const todo=keys.filter(key=>{const cached=biCache.get(all[key][0]);return force||!cached||Date.now()-cached.at>=BI_TTL});
 pendingKeys=new Set(todo);failedKeys.clear();last=0;biButtons(todo.length>0);
 let renderError=false;
 const paint=()=>{if(!$('dashboard')?.classList.contains('active'))return;try{render()}catch(e){renderError=true;console.error('BI: falha de apresentação',e)}};
 $('cc2Status').textContent=todo.length?'Consultando somente esta aba… ('+todo.length+' consulta(s))':'Indicadores disponíveis nesta sessão.';
 paint();
 if(!todo.length){last=Date.now();$('cc2Status').textContent=renderError?'Falha ao exibir indicadores. Toque em atualizar.':area==='digital'?'Loja digital • utiliza a sincronização principal da Central.':'Indicadores da sessão • toque em atualizar para consultar novamente.';return}
 let cursor=0;
 async function worker(){
  while(active()&&cursor<todo.length){
   const key=todo[cursor++],[path,check]=all[key];
   try{const value=await biReadRequest(b,token,path,check);if(!active())return;results[key]=value;if(key==='fichas'&&!b.st.fichasData)b.st.fichasData=value}
   catch(e){if(!active())return;failedKeys.add(key)}
   if(!active())return;
   pendingKeys.delete(key);paint();
   $('cc2Status').textContent='Esta aba: '+(todo.length-pendingKeys.size)+' de '+todo.length+' consultas concluídas'+(failedKeys.size?' • '+failedKeys.size+' indisponível(is)':'')+'…';
  }
 }
 try{
  // The opening dashboard prioritizes its main financial result; comparison follows.
  await Promise.all(Array.from({length:Math.min(area==='overview'?1:2,todo.length)},worker));
 }finally{
  if(active()){
   biButtons(false);last=Date.now();
   $('cc2Status').textContent=renderError?'Falha ao exibir parte dos indicadores. Atualize para tentar novamente.':failedKeys.size?'Consulta parcial: '+[...failedKeys].map(k=>BI_LABELS[k]).join(', ')+'. Dados anteriores, quando existentes, foram mantidos. Toque em atualizar.':'Atualizado às '+new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'})+' • somente esta aba.';
  }
 }
}
function start(){
 window.addEventListener('caseirinho:write-completed',()=>{for(const value of biCache.values())value.at=0;last=0;});
 window.addEventListener('caseirinho:seasonal-closed',e=>{
  const id=String(e.detail?.id||'');
  if(!id)return;
  if(Array.isArray(results.orders?.orders)){
   results.orders={...results.orders,orders:results.orders.orders.map(o=>String(o.id)===id?{...o,status:e.detail.status}:o)};
   if($('caseirinhoTodayOps'))render();
  }
  biCache.delete('seasonal-orders');last=0;
 });
 mount();
 document.addEventListener('click',e=>{if(e.target.closest('[data-view="dashboard"]')&&!busy)load();else if(e.target.closest('#refreshBtn')&&$('dashboard')?.classList.contains('active'))load(true)});
 // Observe only the existing auth state; no repeated API calls while logged in.
 setInterval(()=>{const token=bridge()?.st?.token||'';if(token!==session){session=token;generation++;clear();if(token&&$('dashboard')?.classList.contains('active'))load(true)}else if(token&&!busy&&!last&&$('dashboard')?.classList.contains('active')&&document.visibilityState!=='hidden')load()},1500);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();