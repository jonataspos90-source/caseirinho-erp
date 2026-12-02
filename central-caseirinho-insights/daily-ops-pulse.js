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
function dashboardTabs(panel){
 const body=panel.querySelector('.cc2-body'),tabs=document.createElement('nav');tabs.className='cw-tabs';tabs.setAttribute('aria-label','Dashboards gerenciais');
 const groups=[
 ['overview','📊 Visão geral',['cc2Finance','cc2Chart']],
 ['commercial','🛒 Comercial',[]],
 ['finance','💰 Financeiro',[]],
 ['customers','👥 Clientes e fiados',[]],
 ['season','🎁 Encomendas',['cc2Season','cc2Dates']],
 ['stock','📦 Estoque e produção',['cc2Alerts','cc2Details']]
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
 function choose(key){for(const [name,pane] of panes){pane.hidden=name!==key;pane.style.display=name===key?'':'none';}for(const b of tabs.children){const active=b.dataset.dashArea===key;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));}}
 tabs.addEventListener('click',e=>{const b=e.target.closest('button[data-dash-area]');if(b)choose(b.dataset.dashArea);});
 choose('overview');
}
function bars(title,rows,get,format){
 const valid=A(rows).filter(x=>num(get(x))!==null&&Number(get(x))>=0).slice(0,8),max=Math.max(1,...valid.map(x=>Number(get(x))));
 return '<div class="cc2-chart" style="min-width:0"><h4>'+esc(title)+'</h4>'+ (valid.length?valid.map(x=>'<div style="margin:12px 0"><div style="display:flex;justify-content:space-between;gap:8px"><b style="overflow-wrap:anywhere">'+esc(x.name||x.abc||'Sem identificação')+'</b><strong style="white-space:nowrap">'+esc(format(get(x)))+'</strong></div><div style="height:8px;background:#e5e7eb;border-radius:8px;overflow:hidden;margin-top:5px"><div style="height:100%;background:#16856b;width:'+Math.min(100,Number(get(x))/max*100)+'%"></div></div></div>').join(''):'<p class="notice">Sem registros para exibir.</p>')+'</div>';
}
function renderDashboards(stateText){
 const f=results.finance?.summary,sales=results.sales,t=sales?.totals,c=results.customers?.summary,customers=results.customers?.customers;
 const wrap=cards=>'<div class="grid stats">'+cards.join('')+'</div>';
 const note=txt=>'<p class="subtitle">'+esc(txt)+'</p>';
 const missing=key=>'<p class="notice">'+esc(stateText(key))+'</p>';
 const ticket=(value,count,formatter)=>num(value)!==null&&num(count)>0?formatter(Number(value)/Number(count)):'—';
 const sumKnown=(...v)=>v.some(x=>num(x)===null)?null:v.reduce((a,b)=>a+Number(b),0);
 $('cc2Dash-overview').innerHTML=f?wrap([
 card('Vendas realizadas',cents(f.confirmedCents),'App + ERP; pedidos concluídos','financeiro','revenue'),
 card('Pedidos concluídos',qty(f.orders),'Competência selecionada','financeiro','revenue'),
 card('Ticket médio realizado',ticket(f.confirmedCents,f.orders,cents),'Vendas realizadas ÷ pedidos concluídos','financeiro','revenue'),
 card('Saldo fiado',c?cents(c.debtCents):stateText('customers'),'Saldo atual de todas as datas','receivables','accounts',num(c?.debtCents)>0)
 ]):missing('finance');
 $('cc2Dash-commercial').innerHTML=t?note('Competência selecionada • pedidos confirmados do e-commerce; não equivale à receita realizada do DRE.')+wrap([
 card('Receita de itens',money(t.itemRevenue),'Sem frete e sem rateio de cupons','sales','performance'),
 card('Pedidos confirmados',qty(t.orders),'Pedidos considerados no relatório','sales','performance'),
 card('Ticket médio dos pedidos',ticket(t.ordersTotal,t.orders,money),'Valor total dos pedidos ÷ quantidade','sales','performance'),
 card('Quantidade vendida',qty(t.quantity),'Soma das quantidades em suas unidades de venda','sales','performance'),
 card('Produtos com saída',qty(t.products),'Produtos distintos no período','sales','analysis'),
 card('Pendentes excluídos',qty(t.pendingExcluded),'Fora do relatório comercial','orders'),
 card('Cancelados / rejeitados',qty(t.canceledExcluded),'Fora do relatório comercial','orders')
 ])+'<div class="grid two" style="margin-top:12px">'+bars('Top produtos por receita',sales.topRevenue,x=>x.revenue,money)+bars('Top produtos por quantidade',sales.topQuantity,x=>x.quantity,qty)+bars('Receita por categoria',sales.categories,x=>x.revenue,money)+bars('Curva ABC • receita',A(sales.abcSummary).map(x=>({...x,name:'Classe '+x.abc})),x=>x.revenue,money)+'</div>':missing('sales');
 $('cc2Dash-finance').innerHTML=f?note('DRE gerencial por competência. Gastos a pagar já estão considerados no resultado; não deduzir novamente.')+wrap([
 card('Receita total',cents(f.revenueCents),'Inclui receitas avulsas e plataformas registradas','financeiro','revenue'),
 card('Custos e revenda',cents(f.costCents),'Compras lançadas na competência','financeiro','dre'),
 card('Resultado bruto',cents(f.grossCents),'Receita menos custos e revenda','financeiro','dre'),
 card('Despesas e tributos',cents(sumKnown(f.fixedCents,f.variableCents,f.taxesCents)),'Sem despesas com pessoal','financeiro','dre'),
 card('Gastos com pessoal',cents(sumKnown(f.payrollCents,f.employeeExpensesCents)),'Pagamentos e despesas de funcionários','financeiro','dre'),
 card('Parcelas de ativos',cents(f.assetInstallmentExpenseCents),'Despesa gerencial da competência','financeiro','assets'),
 card('Resultado gerencial',cents(f.netCents),'Não equivale ao lucro contábil','financeiro','dre',num(f.netCents)<0),
 card('Margem gerencial',num(f.marginPercent)===null?'—':qty(f.marginPercent)+'%','Resultado gerencial sobre receita','financeiro','dre')
 ])+bars('Composição dos gastos registrados',[
 {name:'Custos e revenda',v:f.costCents},{name:'Despesas fixas',v:f.fixedCents},{name:'Despesas variáveis',v:f.variableCents},{name:'Pessoal',v:sumKnown(f.payrollCents,f.employeeExpensesCents)},{name:'Tributos',v:f.taxesCents},{name:'Parcelas de ativos',v:f.assetInstallmentExpenseCents}
 ],x=>x.v,cents):missing('finance');
 $('cc2Dash-customers').innerHTML=c&&Array.isArray(customers)?note('Histórico de todas as datas • compras concluídas e saldo fiado atual. Não é filtrado pela competência. '+(results.customers.truncated?'Atenção: histórico limitado pela API.':''))+wrap([
 card('Clientes',qty(c.customers),'Contas correntes identificadas','receivables','accounts'),
 card('Total comprado',cents(c.totalCents),'Compras concluídas no histórico','receivables','accounts'),
 card('Clientes com saldo fiado',qty(customers.filter(x=>num(x.debtCents)>0).length),'Contas com saldo positivo','receivables','debts'),
 card('Saldo fiado total',cents(c.debtCents),'A receber, conforme conta corrente','receivables','debts',num(c.debtCents)>0),
 card('Clientes recorrentes',qty(customers.filter(x=>num(x.purchases)>1).length),'Duas ou mais compras concluídas','receivables','accounts')
 ])+'<div class="grid two" style="margin-top:12px">'+bars('Top clientes por compras',[...customers].sort((a,b)=>Number(b.totalCents||0)-Number(a.totalCents||0)),x=>x.totalCents,cents)+bars('Maiores saldos fiados',customers.filter(x=>num(x.debtCents)>0).sort((a,b)=>Number(b.debtCents)-Number(a.debtCents)),x=>x.debtCents,cents)+'</div>':missing('customers');
}
function mount(){
 const root=$('dashboard');if(!root||$('caseirinhoTodayOps'))return;
 const panel=document.createElement('article');panel.id='caseirinhoTodayOps';panel.className='card';panel.style.cssText='margin-bottom:16px;border:1px solid #b8d6be';
 panel.innerHTML='<div class="cc2-hero"><div><span class="cc2-kicker">Gestão inteligente • Central 2.0</span><h2>Seu Caseirinho,<br>em movimento.</h2><p>Tenha o controle da cozinha, das vendas e dos resultados em um único lugar.</p></div><img class="cc2-hero-mark" src="./icons/icon-192.png?v=20261201-brand108" alt="Caseirinho"></div><div class="cc2-body"><div class="toolbar cc2-filter"><label>Competência <input id="cc2Month" type="month" aria-label="Competência gerencial"></label><button class="btn primary" id="cc2Refresh" type="button">↻ Atualizar indicadores</button></div><div class="notice cc2-status" id="cc2Status" role="status">Entre na Central para consultar.</div><h3 class="cc2-section-title"><span aria-hidden="true">💰</span> Resultado do negócio</h3><div class="grid stats" id="cc2Finance"></div><div id="cc2Chart"></div><h3 class="cc2-section-title cc2-season-title"><span aria-hidden="true">🎁</span> Encomendas e produção</h3><p class="subtitle">Encomendas de todas as datas de entrega, exceto canceladas; não somar ao DRE.</p><div class="grid stats" id="cc2Season"></div><div id="cc2Dates"></div><h3 class="cc2-section-title cc2-alert-title"><span aria-hidden="true">⚡</span> Prioridades e oportunidades</h3><div class="grid stats" id="cc2Alerts"></div><div id="cc2Details"></div><div class="toolbar"><button class="btn primary" data-cc2-go="sazonais" data-cc2-sub="production" type="button">👩‍🍳 Produção e insumos</button><button class="btn" data-cc2-go="operations" type="button">🩺 Integração da loja</button><button class="btn" data-cc2-go="receivables" type="button">💳 Conta Cliente</button></div></div>';
 root.prepend(panel);dashboardTabs(panel);
 $('cc2Month').value=today().slice(0,7);$('cc2Month').max=today().slice(0,7);
 $('cc2Refresh').onclick=()=>load(true);
 $('cc2Month').onchange=()=>load(true);
 panel.addEventListener('click',e=>{const b=e.target.closest('[data-cc2-go]');if(b)go(b.dataset.cc2Go,b.dataset.cc2Sub||'')});
}
function clear(){results={};last=0;loadedMonth='';pendingKeys.clear();failedKeys.clear();for(const id of ['cc2Finance','cc2Chart','cc2Season','cc2Dates','cc2Alerts','cc2Details','cc2Dash-overview','cc2Dash-commercial','cc2Dash-finance','cc2Dash-customers'])$(id)?.replaceChildren();if($('cc2Status'))$('cc2Status').textContent='Entre na Central para consultar.'}
function render(){
 const f=results.finance?.summary,orders=results.orders?.orders,health=results.health,fp=results.fichas?.products,sales=results.sales?.products;
 const stateText=key=>pendingKeys.has(key)?'Carregando…':failedKeys.has(key)?'Tente atualizar':'A consultar';
 renderDashboards(stateText);
 const statusMsg=key=>pendingKeys.has(key)?'Carregando indicadores…':failedKeys.has(key)?'Consulta indisponível. Toque em atualizar para tentar novamente.':'Aguardando consulta.';
 $('cc2Finance').innerHTML=f?[
 card('Receita gerencial',cents(f.revenueCents),'Vendas concluídas, plataformas e receitas avulsas registradas','financeiro','revenue'),
 card('Resultado gerencial',cents(f.netCents),'Critério do DRE atual, não lucro contábil','financeiro','dre',num(f.netCents)<0),
 card('Margem gerencial',num(f.marginPercent)===null?'—':qty(f.marginPercent)+'%','Conforme competência selecionada','financeiro','dre'),
 card('Gastos a pagar',cents(f.unpaidOperatingCents),'Competência já incluída no DRE','financeiro','entries'),
 card('Pedidos em andamento',cents(f.pendingCents),'Ainda não realizados no DRE','orders')
 ].join(''):'<p class="notice">'+statusMsg('finance')+'</p>';
 $('cc2Chart').innerHTML=chart(results.finance);
 const valid=A(orders).filter(o=>o.seasonal?.campaignId&&!cancelled.has(S(o.status).toUpperCase()));
 const open=valid.filter(o=>!terminal.has(S(o.status).toUpperCase()));
 const paid=o=>{const a=num(o.seasonal?.depositPaid),b=num(o.seasonal?.balancePaid);return a===null||b===null?null:a+b};
 const sum=(arr,get)=>{const values=arr.map(get);return values.some(v=>v===null)?null:values.reduce((a,b)=>a+b,0)};
 const due=o=>num(o.total)===null||paid(o)===null?null:Math.max(0,Number(o.total)-paid(o));
 $('cc2Season').innerHTML=Array.isArray(orders)?[
 card('Total encomendado',money(sum(valid,o=>num(o.total))),'Inclui encomendas concluídas','sazonais','orders'),
 card('Recebido registrado',money(sum(valid,paid)),'Sinal e saldo registrados, não extrato bancário','sazonais','orders'),
 card('Saldo em aberto',money(sum(valid,due)),'Total menos pagamentos registrados','sazonais','orders'),
 card('Sinais pendentes',qty(open.filter(o=>o.seasonal.depositStatus!=='PAID').length),'Pedidos ativos sem sinal confirmado','sazonais','orders',true),
 card('Produção ativa',qty(open.filter(o=>o.seasonal.depositStatus==='PAID'&&!['PRONTO'].includes(S(o.seasonal.productionStatus).toUpperCase())).length),'Encomendas com sinal, ainda em preparação','sazonais','production'),
 card('Prontas',qty(open.filter(o=>o.seasonal.productionStatus==='PRONTO').length),'Aguardam entrega/retirada','sazonais','production')
 ].join(''):'<p class="notice">'+statusMsg('orders')+'</p>';
 const byDate=new Map();for(const o of open){const d=/^\d{4}-\d{2}-\d{2}/.test(S(o.deliveryDate))?S(o.deliveryDate).slice(0,10):'Sem data';const a=byDate.get(d)||[];a.push(o);byDate.set(d,a)}
 $('cc2Dates').innerHTML=Array.isArray(orders)&&open.length?'<h4>Agenda de entregas e retiradas</h4>'+table(['Data','Pedidos ativos','Sinal pendente','Saldo a receber'],[...byDate].sort((a,b)=>a[0].localeCompare(b[0])).map(([d,a])=>[/^\d/.test(d)?d.split('-').reverse().join('/'):d,qty(a.length),qty(a.filter(o=>o.seasonal.depositStatus!=='PAID').length),money(sum(a,due))])):'';
 const missing=A(fp).filter(p=>A(p.types).some(t=>S(t).toLowerCase().includes('produto acabado'))&&p.costStatus==='SEM_FICHA_TECNICA');
 const incomplete=A(fp).filter(p=>p.hasFicha&&p.costStatus!=='CUSTO_CALCULADO');
 const low=A(sales).filter(p=>num(p.stockAvailable)!==null&&num(p.stockMinimum)>0&&Number(p.stockAvailable)<Number(p.stockMinimum));
 const margin=A(sales).filter(p=>num(p.unitCost)!==null&&num(p.estimatedMargin)!==null&&num(p.revenue)>0).map(p=>({...p,marginPct:Number(p.estimatedMargin)/Number(p.revenue)*100}));
 const bad=margin.filter(p=>p.marginPct<40).sort((a,b)=>a.marginPct-b.marginPct);
 $('cc2Alerts').innerHTML=[
 card('Acabados sem ficha',Array.isArray(fp)?qty(missing.length):stateText('fichas'),'Auditoria de fichas técnicas','fichas','sem_ficha',missing.length>0),
 card('Fichas com custo incompleto',Array.isArray(fp)?qty(incomplete.length):stateText('fichas'),'Conferir rendimento e insumos','fichas','incomplete',incomplete.length>0),
 card('Abaixo do mínimo',Array.isArray(sales)?qty(low.length):stateText('sales'),'Itens do relatório com saldo e mínimo cadastrados','sales','stock',low.length>0),
 card('Margem estimada abaixo de 40%',Array.isArray(sales)?qty(bad.length):stateText('sales'),'Meta inicial; somente produtos com custo conhecido','sales','profit',bad.length>0),
 card('Publicação pendente',health?.products?qty(health.products.pending):stateText('health'),'Cadastro de produtos sazonais','sazonais','publishing',num(health?.products?.pending)>0)
 ].join('');
 $('cc2Details').innerHTML=(low.length?'<h4>Estoque a conferir</h4>'+table(['Produto','Saldo','Mínimo','Déficit'],low.slice(0,12).map(p=>[p.name,qty(p.stockAvailable),qty(p.stockMinimum),qty(Number(p.stockMinimum)-Number(p.stockAvailable))])):'')+(bad.length?'<h4>Produtos abaixo da meta de margem bruta estimada</h4>'+table(['Produto','Margem','Receita'],bad.slice(0,12).map(p=>[p.name,qty(p.marginPct)+'%',money(p.revenue)])):'')+'<p class="subtitle">Estoque e margens cobrem somente os itens retornados pelo relatório de vendas do período. A margem estimada não inclui necessariamente taxas, fretes e despesas. Dados indisponíveis aparecem como —.</p>';
}
async function load(force=false){
 mount();const b=bridge(),token=b?.st?.token;if(!token){clear();return}
 if(busy||(!force&&Date.now()-last<180000))return;
 const month=$('cc2Month').value;
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||month>today().slice(0,7)){$('cc2Status').textContent='Selecione uma competência válida.';return}
 const [from,to]=monthRange(month),run=++generation;
 busy=true;if(loadedMonth!==month){delete results.finance;delete results.sales;}loadedMonth=month;failedKeys.clear();$('cc2Refresh').disabled=true;$('cc2Month').disabled=true;$('cc2Status').textContent='Consultando indicadores reais…';
 const tasks=[
 ['finance','finance/overview?month='+encodeURIComponent(month),x=>x?.month===month&&!!x.summary],
 ['orders','seasonal-orders',x=>x?.ok&&Array.isArray(x.orders)],
 ['health','seasonal-operation-health',x=>x?.ok&&!!x.products],
 ['fichas','fichas',x=>x?.ok&&Array.isArray(x.products)],
 ['sales','product-sales-abc?from='+encodeURIComponent(from)+'&to='+encodeURIComponent(to),x=>Array.isArray(x?.products)],
 ['customers','customer-accounts',x=>!!x?.summary&&Array.isArray(x.customers)]
 ];
 pendingKeys=new Set(tasks.map(x=>x[0]));render();
 const failed=[];let next=0,framePending=false;
 function repaint(){
  if(framePending)return;framePending=true;
  requestAnimationFrame(()=>{framePending=false;if(run===generation&&bridge()?.st?.token===token)render()});
 }
 // Consultas independentes: cada resposta aparece imediatamente.
 // Aproveita dados da sessão enquanto atualiza, sem gravar dados no dispositivo.
 const ordered=[tasks[0],tasks[4],tasks[5],tasks[1],tasks[3],tasks[2]];
 async function worker(){
  while(next<ordered.length&&run===generation&&bridge()?.st?.token===token){
   const [key,path,check]=ordered[next++];
   try{
    const r=await b.api(path);
    if(!check(r))throw Error('Resposta incompleta');
    if(run!==generation||bridge()?.st?.token!==token)return;
    results[key]=r;
    if(key==='fichas'&&!b.st.fichasData)b.st.fichasData=r;
   }catch(_){if(run!==generation||bridge()?.st?.token!==token)return;failed.push(key);failedKeys.add(key);}
   pendingKeys.delete(key);repaint();
   if(run===generation&&bridge()?.st?.token===token)$('cc2Status').textContent='Atualizando indicadores • '+(tasks.length-pendingKeys.size)+' de '+tasks.length+' consultas concluídas'+(failed.length?' • '+failed.length+' falha(s)':'')+'…';
  }
 }
 await Promise.all(Array.from({length:3},worker));
 busy=false;$('cc2Refresh').disabled=false;$('cc2Month').disabled=false;
 if(run!==generation||bridge()?.st?.token!==token){clear();return}
 render();last=Date.now();const labels={finance:'financeiro',orders:'encomendas',health:'publicação',fichas:'fichas técnicas',sales:'vendas/estoque',customers:'contas de clientes'};
 $('cc2Status').textContent='Consultado em '+new Date().toLocaleString('pt-BR')+' · Competência '+month+(failed.length?' · Consulta parcial: '+failed.map(x=>labels[x]).join(', ')+'. Valores anteriores, quando disponíveis, foram mantidos; atualize para tentar novamente.':' · Todos os indicadores consultados.');
}
function start(){
 window.addEventListener('caseirinho:seasonal-closed',e=>{
  const id=String(e.detail?.id||'');
  if(!id)return;
  if(Array.isArray(results.orders?.orders)){
   results.orders={...results.orders,orders:results.orders.orders.map(o=>String(o.id)===id?{...o,status:e.detail.status}:o)};
   if($('caseirinhoTodayOps'))render();
  }
  last=0;
 });
 mount();
 document.addEventListener('click',e=>{if(e.target.closest('[data-view="dashboard"]'))load();else if(e.target.closest('#refreshBtn')&&$('dashboard')?.classList.contains('active'))load(true)});
 // Observe only the existing auth state; no repeated API calls while logged in.
 setInterval(()=>{const token=bridge()?.st?.token||'';if(token!==session){session=token;generation++;clear();if(token&&$('dashboard')?.classList.contains('active'))load(true)}else if(token&&!busy&&!last&&$('dashboard')?.classList.contains('active'))load()},1500);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();