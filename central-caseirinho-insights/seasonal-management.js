/* Gestão sazonal: leitura das fontes existentes, sem lançamentos financeiros duplicados. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),S=x=>String(x??''),esc=x=>S(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=x=>x==null||x===''||!Number.isFinite(Number(x))?null:Number(x),sum=(a,f)=>a.reduce((s,x)=>s+(f(x)??0),0),money=x=>x==null?'Não disponível':x.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),num=x=>x==null?'—':x.toLocaleString('pt-BR',{maximumFractionDigits:3});
const rejected=o=>['CANCELADO','CANCELLED','REJEITADO','RECUSADO','REJECTED','ESTORNADO'].includes(S(o.status).toUpperCase()),finished=o=>['ENTREGUE','RETIRADO','CONCLUIDO','CONCLUÍDO','FINALIZADO','COMPLETED','DELIVERED'].includes(S(o.status).toUpperCase()),active=o=>!rejected(o)&&!finished(o),paid=o=>o.seasonal?.depositRequired===false||['PAID','NOT_REQUIRED'].includes(o.seasonal?.depositStatus),released=o=>paid(o)||o.seasonal?.creditAuthorized===true,received=o=>(N(o.seasonal?.depositPaid)??0)+(N(o.seasonal?.balancePaid)??0),due=o=>Math.max(0,(N(o.total)??0)-received(o)),items=o=>Array.isArray(o.items)?o.items:Array.isArray(o.itens)?o.itens:[],pid=i=>S(i.produtoId||i.productId||i.id),name=i=>S(i.name||i.nome||i.descricao||pid(i)),qty=i=>N(i.quantity??i.quantidade??i.qty),date=o=>/^\d{4}-\d{2}-\d{2}$/.test(S(o.deliveryDate))?o.deliveryDate:'A confirmar';
let orders=[],bonifications=null,products=new Map(),recipes=new Map(),capacity=0,extra=null,loaded=false,busy=false,section='dashboard',checked=new Set(),stock=new Map();
const bridge=()=>window.CaseirinhoSeasonMerchBridge;
const table=(headers,rows)=>'<div style="overflow:auto"><table style="width:100%;min-width:650px"><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'">Sem registros.</td></tr>')+'</tbody></table></div>';
const kpi=(label,value)=>'<div class="stat"><strong>'+esc(label)+'</strong><div class="n">'+esc(value)+'</div></div>';
const text=x=>'<p class="notice">'+esc(x)+'</p>';
const selected=()=>orders.filter(o=>!$('sgCampaign').value||S(o.seasonal?.campaignId)===$('sgCampaign').value);
const selectedBonus=()=>bonifications?.filter(o=>!$('sgCampaign').value||S(o.campaignId)===$('sgCampaign').value).filter(o=>!rejected(o)&&['AUTORIZADA','CONCLUIDA'].includes(o.bonusStatus))??null;
const bonusAmount=list=>list&&list.every(o=>o.costCents!=null)?sum(list,o=>N(o.costCents))/100:null;
function aggregate(list){
 const groups=new Map(),warnings=[];
 for(const o of list){
  if(!items(o).length)warnings.push('Pedido #'+o.code+' sem itens.');
  for(const i of items(o)){
   const q=qty(i),id=pid(i),p=products.get(id);
   if(q==null||q<=0||!id){warnings.push('Pedido #'+o.code+' com item inválido.');continue;}
   if(!groups.has(id))groups.set(id,{id,name:name(i),q:0,revenue:0,revenueKnown:true,cost:0,costKnown:true});
   const g=groups.get(id),v=N(i.total)??(N(i.unitPrice)==null?null:N(i.unitPrice)*q);
   const c=p&&(p.costStatus==='CUSTO_CALCULADO'||(!p.hasFicha&&(p.types||[]).join(' ').includes('REVENDA')))?N(p.unitCost):null;
   g.q+=q;if(v==null)g.revenueKnown=false;else g.revenue+=v;
   if(c==null||c<=0){g.costKnown=false;warnings.push(name(i)+' sem custo confiável.');}else g.cost+=c*q;
  }
 }
 return {groups:[...groups.values()],warnings:[...new Set(warnings)]};
}
function mrp(list){
 const rows=new Map(),warnings=[];
 function expand(id,q,confirmed,path,source){
  if(path.includes(id)){warnings.push('Ciclo de fichas: '+path.concat(id).join(' → '));return;}
  const f=recipes.get(id),p=products.get(id);
  if(f){
   const y=N(f.yield);if(!(y>0)||!f.components?.length){warnings.push(source+': ficha inválida.');return;}
   if(f.yieldValidated===false)warnings.push(source+': rendimento não validado.');
   for(const c of f.components){const cid=S(c.produtoId||c.productId),v=N(c.quantidade??c.quantity);if(!cid||!(v>0)){warnings.push(source+': componente inválido.');continue;}expand(cid,q*v/y,confirmed,path.concat(id),source);}
   return;
  }
  if(!p||p.hasFicha||/SUBPRODUTO|ACABADO/.test((p.types||[]).join(' '))||(!path.length&&!/REVENDA/.test((p.types||[]).join(' ')))){warnings.push(source+': ficha ou cadastro ausente ('+id+').');return;}
  if(!rows.has(id))rows.set(id,{id,name:p.name,unit:p.unit,q:0,confirmed:0,cost:N(p.unitCost),origins:new Set()});
  const r=rows.get(id);r.q+=q;if(confirmed)r.confirmed+=q;r.origins.add(source);
 }
 for(const o of list){if(!items(o).length)warnings.push('Pedido #'+o.code+' sem itens.');for(const i of items(o)){const q=qty(i);if(q>0&&pid(i))expand(pid(i),q,released(o),[],name(i));else warnings.push('Item inválido no pedido #'+o.code);}}
 return {rows:[...rows.values()].sort((a,b)=>S(a.name).localeCompare(S(b.name),'pt-BR')),warnings:[...new Set(warnings)]};
}
function render(){
 if(!loaded)return;const all=selected(),valid=all.filter(o=>!rejected(o)),open=valid.filter(active),done=valid.filter(finished),a=aggregate(valid),m=mrp(open),g=a.groups,known=g.length>0&&g.every(x=>x.costKnown)&&!a.warnings.length,rev=sum(valid,o=>N(o.total)),cost=known?sum(g,x=>x.cost):null,rec=sum(valid,received),balance=sum(valid,due),bonuses=selectedBonus(),bonusCost=bonusAmount(bonuses),afterBonus=cost==null||bonusCost==null?null:rev-cost-bonusCost,partialAfterBonus=bonusCost==null?null:rev-sum(g,x=>x.cost)-bonusCost;
 let html='';
 if(section==='dashboard')html='<div class="grid stats">'+kpi('Encomendas ativas',open.length)+kpi('Concluídas',done.length)+kpi('Total contratado',money(rev))+kpi('Recebido',money(rec))+kpi('A receber',money(balance))+kpi('Custo estimado das vendas',money(cost))+kpi('Custo bonificado (−)',money(bonusCost))+kpi(cost==null?'Resultado parcial após bonificações':'Resultado após bonificações',money(cost==null?partialAfterBonus:afterBonus))+kpi('Sinal pendente',open.filter(o=>!paid(o)).length)+kpi('Sem data',open.filter(o=>date(o)==='A confirmar').length)+'</div><h3>Ranking de produtos</h3>'+table(['Produto','Quantidade'],g.sort((x,y)=>y.q-x.q).map(x=>[esc(x.name),num(x.q)]));
 if(section==='finance')html='<div class="grid stats">'+kpi('Sinais recebidos',money(sum(valid,o=>N(o.seasonal?.depositPaid))))+kpi('Complementos recebidos',money(sum(valid,o=>N(o.seasonal?.balancePaid))))+kpi('Saldo a receber',money(balance))+kpi('Sinal mínimo faltante',money(sum(open,o=>Math.max(0,(N(o.seasonal?.depositDue)??0)-(N(o.seasonal?.depositPaid)??0)))))+'</div>'+table(['Pedido','Cliente','Total','Recebido','Saldo','Sinal'],valid.map(o=>[esc(o.code),esc(o.name),money(N(o.total)),money(received(o)),money(due(o)),o.seasonal?.depositRequired===false||o.seasonal?.depositStatus==='NOT_REQUIRED'?'Não exigido':paid(o)?'Confirmado':o.seasonal?.creditAuthorized?'Fiado autorizado':'Pendente']))+text('Confirmações reais continuam em Pedidos e sinais. Nenhum lançamento é criado nesta visão.');
 if(section==='mrp')html=table(['Insumo','Unidade','Demanda','Confirmada','Potencial','Saldo disponível','Comprar','Custo bruto','Origem'],m.rows.map(r=>{const v=stock.get(r.id)??null;return [esc(r.name),esc(r.unit),num(r.q),num(r.confirmed),num(r.q-r.confirmed),num(v),num(v==null?null:Math.max(0,r.q-v)),money(r.cost>0?r.q*r.cost:null),esc([...r.origins].join(', '))]}))+text('Demanda teórica inclui pedidos sem sinal. Saldo ausente não é zero. Não há abatimento de subprodutos em estoque nem validação automática de conversões; confira antes da compra.')+m.warnings.map(text).join('');
 if(section==='capacity'||section==='schedule'){
  const dates=new Map();for(const o of open){const d=date(o);if(!dates.has(d))dates.set(d,[]);dates.get(d).push(o);}
  html=section==='capacity'?'<label>Limite de apresentações por dia (simulação local) <input id="sgCapacity" type="number" min="0" value="'+capacity+'"></label>'+table(['Entrega','Pedidos','Apresentações','Ocupação','Situação'],[...dates].sort().map(([d,os])=>{const q=sum(os,o=>sum(items(o),qty));return [esc(d),os.length,num(q),capacity>0&&d!=='A confirmar'?num(q/capacity*100)+'%':'—',capacity>0&&q>capacity?'Acima do limite':'Conferir capacidade']}))+text('Proxy por quantidade de apresentações, não por horas de cozinha. Não bloqueia vendas.'):table(['Entrega','Pedido','Produto','Quantidade','Liberação'],open.slice().sort((x,y)=>date(x).localeCompare(date(y))).flatMap(o=>items(o).map(i=>[esc(date(o)),esc(o.code),esc(name(i)),num(qty(i)),released(o)?(paid(o)?'Planejar produção':'Fiado autorizado · planejar produção'):'Aguardando sinal'])))+text('Agenda por entrega; datas de preparo, validade e dependências devem ser conferidas no PCP. Segunda-feira sem produção.');
 }
 if(section==='dispatch')html=table(['Pedido / cliente','Data','Modalidade','Produção','Saldo','Conferência local','Ação'],open.map(o=>[esc(o.code)+' · '+esc(o.name),esc(date(o)),esc(o.mode),esc(o.seasonal?.productionStatus||'Pendente'),money(due(o)),'<input type="checkbox" data-sg-check="'+esc(o.id)+'" '+(o.seasonal?.dispatchCheck?.checked===true?'checked':'')+'>','<button class="btn small" data-sg-print="'+esc(o.id)+'">Ficha</button>']))+text('Conferência salva no pedido e auditada; não efetua baixa ou entrega.');
 if(section==='alerts')html=[...m.warnings,...a.warnings,...open.flatMap(o=>[!paid(o)?'Pedido #'+o.code+' com sinal pendente.':'',date(o)==='A confirmar'?'Pedido #'+o.code+' sem data de entrega.':'',...(!items(o).length?['Pedido #'+o.code+' sem itens.']:[])].filter(Boolean)),...m.rows.filter(r=>stock.has(r.id)&&stock.get(r.id)<r.q).map(r=>r.name+': estoque insuficiente.'),...g.filter(x=>x.costKnown&&x.revenueKnown&&x.revenue>0&&(x.revenue-x.cost)/x.revenue<.3).map(x=>x.name+': margem estimada abaixo de 30%.')].map(text).join('')||text('Nenhuma ressalva identificada nos dados retornados.');
 if(section==='margin')html=table(['Produto','Qtd','Venda dos itens','Custo atual estimado','Resultado bruto','Margem'],g.map(x=>[esc(x.name),num(x.q),money(x.revenueKnown?x.revenue:null),money(x.costKnown?x.cost:null),money(x.costKnown&&x.revenueKnown?x.revenue-x.cost:null),x.costKnown&&x.revenueKnown&&x.revenue>0?num((x.revenue-x.cost)/x.revenue*100)+'%':'—']))+text('Custo atual de referência, não custo histórico realizado. Descontos de pedido e frete não rateados.');
 if(section==='dre')html=table(['Indicador','Valor'],[['Valor contratado (inclui frete e descontos)',money(rev)],['Valor de pedidos concluídos',money(sum(done,o=>N(o.total)))],['Custo estimado dos produtos vendidos',money(cost)],['Resultado antes de bonificações',money(cost==null?null:rev-cost)],['(−) Custo das bonificações',money(bonusCost)],['Resultado após bonificações',money(afterBonus)],['Despesas adicionais informadas na simulação',money(extra)],['Resultado projetado',money(afterBonus==null||extra==null?null:afterBonus-extra)]])+ '<label>Despesas adicionais (simulação, não contabilizada)<input id="sgExtra" type="number" min="0" step=".01" value="'+(extra??'')+'"></label>'+text('Projeção gerencial, não DRE contábil. Não lança valores no financeiro nem representa lucro realizado.');
 if(section==='communication')html=table(['Pedido','Cliente','Saldo','Mensagem'],open.map(o=>[esc(o.code),esc(o.name),money(due(o)),'<button class="btn small" data-sg-msg="'+esc(o.id)+'">Preparar WhatsApp</button>']))+text('Mensagem para revisão e envio manual pelo WhatsApp.');
 if(section==='history'){const map=new Map();for(const o of orders.filter(o=>!rejected(o))){const id=S(o.seasonal.campaignId);if(!map.has(id))map.set(id,[]);map.get(id).push(o);}html=table(['Campanha','Pedidos','Concluídos','Total contratado','Recebido','Saldo'],[...map.values()].map(os=>[esc(os[0].seasonal.campaignTitle||os[0].seasonal.campaignId),os.length,os.filter(finished).length,money(sum(os,o=>N(o.total))),money(sum(os,received)),money(sum(os,due))]))+text('Comparativo limitado aos pedidos retornados pela API; sem extrapolação histórica.');}
 if(['dashboard','dre'].includes(section)&&cost==null&&g.length)html+=text('Resultado parcial: deduz os custos conhecidos e as bonificações. Existem produtos sem custo confiável; não representa o resultado completo.');
 if(['dashboard','finance','dre','margin'].includes(section)&&bonuses?.length)html+='<h3>Bonificações – consumo próprio</h3>'+table(['Pedido','Produto','Qtd','Custo unitário','Custo total','Situação'],bonuses.flatMap(o=>(o.items?.length?o.items:[{name:'Custos a apurar'}]).map(i=>[esc(o.code),esc(i.name),num(N(i.quantity)),money(N(i.unitCost)),money(i.amountCents==null?null:i.amountCents/100),o.costBasis==='REAL'?'Realizado · quitado':'Estimado · quitado sem cobrança'])))+text('O valor bonificado reduz o resultado gerencial da campanha uma única vez. Não é venda, recebimento ou nova despesa de caixa.');
 $('sgBody').innerHTML=html;
 $('sgCapacity')?.addEventListener('change',e=>{capacity=Math.max(0,N(e.target.value)??0);render()});
 $('sgExtra')?.addEventListener('change',e=>{extra=N(e.target.value);render()});
}
async function load(){
 if(busy)return;const b=bridge();if(!b?.st?.token){$('sgStatus').textContent='Entre na Central para consultar.';return;}
 busy=true;$('sgRefresh').disabled=true;$('sgStatus').textContent='Consultando encomendas e fichas...';
 try{
  const [o,f]=await Promise.all([b.api('seasonal-orders'),b.api('fichas')]);
  if(!o?.ok||!Array.isArray(o.orders)||!f?.ok||!Array.isArray(f.products)||!Array.isArray(f.fichas))throw Error('Retorno incompleto da API');
  bonifications=Array.isArray(o.bonifications)?o.bonifications:null;orders=[...new Map(o.orders.filter(x=>x.seasonal?.campaignId).map(x=>[S(x.id),x])).values()];products=new Map(f.products.map(p=>[S(p.id),p]));recipes=new Map();
  for(const r of f.fichas.filter(r=>S(r.status||'ATIVO').toUpperCase()!=='INATIVO').sort((a,b)=>S(a.updatedAt).localeCompare(S(b.updatedAt))))recipes.set(S(r.productId),r);
  stock=new Map();for(const p of f.products){const v=N(p.stockAvailable);if(v!=null)stock.set(S(p.id),v);}
  const prev=$('sgCampaign').value,campaigns=new Map([...orders.map(o=>[S(o.seasonal.campaignId),S(o.seasonal.campaignTitle||o.seasonal.campaignId)]),...(bonifications||[]).map(o=>[S(o.campaignId),S(o.campaignTitle||o.campaignId)])]);
  $('sgCampaign').innerHTML='<option value="">Todas as campanhas</option>'+[...campaigns].map(([id,n])=>'<option value="'+esc(id)+'">'+esc(n)+'</option>').join('');
  if(campaigns.has(prev))$('sgCampaign').value=prev;
  loaded=true;$('sgStatus').textContent='Consulta: '+new Date().toLocaleString('pt-BR')+' · '+orders.length+' pedidos'+(o.orders.length>=400?' · possível limite de 400 registros':'')+' · '+stock.size+' saldos disponíveis';render();
 }catch(e){loaded=false;$('sgBody').textContent='';$('sgStatus').textContent='Falha na consulta: '+e.message;}finally{busy=false;$('sgRefresh').disabled=false;}
}
function mount(){
 const root=$('seasonOrdersPanel');if(!root||$('seasonManagement'))return;
 const el=document.createElement('article');el.id='seasonManagement';el.className='card';el.style.display='none';
 el.innerHTML='<h3>Gestão integrada de encomendas</h3><div class="toolbar"><label>Campanha <select id="sgCampaign"><option value="">Todas</option></select></label><button class="btn primary" id="sgRefresh">Atualizar dados</button></div><p id="sgStatus" role="status">Aguardando consulta.</p><div class="toolbar" style="flex-wrap:wrap">'+[['dashboard','Dashboard'],['mrp','Compras MRP'],['finance','Financeiro'],['capacity','Capacidade'],['schedule','Cronograma'],['dispatch','Expedição'],['alerts','Alertas'],['margin','Rentabilidade'],['dre','DRE projetada'],['communication','Clientes'],['history','Histórico']].map(([id,n])=>'<button class="btn small" data-sg-tab="'+id+'">'+n+'</button>').join('')+'</div><div id="sgBody"></div>';
 root.append(el);$('sgRefresh').onclick=load;$('sgCampaign').onchange=render;
 el.addEventListener('change',async e=>{const input=e.target;if(!input.matches('[data-sg-check]'))return;const id=input.dataset.sgCheck,o=orders.find(o=>S(o.id)===id),value=input.checked;if(!o)return;if(!confirm('Salvar conferência do pedido #'+o.code+'?')){input.checked=!value;return;}input.disabled=true;try{const r=await bridge().api('seasonal-orders/'+encodeURIComponent(id)+'/dispatch-check',{method:'PUT',body:{checked:value,confirm:true}});if(!r?.ok||!r.dispatchCheck)throw Error('Conferência não confirmada pelo servidor');o.seasonal.dispatchCheck=r.dispatchCheck;render();}catch(err){input.checked=!value;alert(err.message);}finally{input.disabled=false;}});
 el.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.sgTab){section=b.dataset.sgTab;render();return;}
  const o=orders.find(o=>S(o.id)===(b.dataset.sgMsg||b.dataset.sgPrint));if(!o)return;
  const lines=items(o).map(i=>num(qty(i))+' × '+name(i));
  if(b.dataset.sgMsg){const msg='Olá, '+S(o.name)+'! Aqui é o Caseirinho.\nPedido #'+o.code+'\n'+lines.join('\n')+'\nEntrega/retirada: '+date(o)+'\nTotal: '+money(N(o.total))+'\nRecebido: '+money(received(o))+'\nSaldo: '+money(due(o))+'\n'+(o.seasonal?.depositRequired===false||o.seasonal?.depositStatus==='NOT_REQUIRED'?'Pagamento na entrega ou retirada.':paid(o)?'Sinal confirmado. Obrigado!':o.seasonal?.creditAuthorized?'Fiado autorizado pela loja. Saldo permanece a receber.':'Aguardamos confirmação do sinal para liberar a produção.');window.prompt('Revise e copie a mensagem para o cliente:',msg);}
  if(b.dataset.sgPrint){const w=window.open('','_blank');if(!w)return alert('Permita pop-ups para imprimir.');w.document.write('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Ficha Caseirinho</title><body><h1>Caseirinho — Pedido #'+esc(o.code)+'</h1><p>'+esc(o.name)+' · '+esc(date(o))+' · '+esc(o.mode)+'</p><ul>'+lines.map(x=>'<li>☐ '+esc(x)+'</li>').join('')+'</ul><p>Saldo: '+money(due(o))+'</p><p>Conferido por: ___________________</p><p>Não autoriza entrega ou baixa.</p></body></html>');w.document.close();w.focus();w.print();}
 });
 window.CaseirinhoSeasonManagement={open:()=>{if(!loaded)load();}};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
