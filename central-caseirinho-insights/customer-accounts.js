/* Conta corrente: histórico e fiado baseado nos recebimentos já registrados. */
(()=>{
'use strict';
const $=x=>document.getElementById(x),S=x=>String(x??''),A=x=>Array.isArray(x)?x:[],N=x=>Number(x)||0;
const esc=x=>S(x).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const money=x=>(N(x)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const date=x=>x&&!Number.isNaN(Date.parse(x))?new Date(x).toLocaleDateString('pt-BR'):'—';
const bridge=()=>window.CaseirinhoInsightsReceivablesBridge,session=()=>window.CaseirinhoSeasonMerchBridge?.st?.token||'';
let customers=[],token='',busy=false,seq=0,filter='all';
function card(l,v,t){return '<div class="stat ctrl-stat" data-tone="'+t+'"><strong>'+esc(l)+'</strong><div class="n">'+esc(v)+'</div></div>'}
function note(s,err=false){$('caNotice').textContent=s;$('caNotice').className='notice'+(err?' error':'');}
function render(){
 const q=S($('caSearch').value).toLowerCase().trim(),rows=customers.filter(x=>(!q||(x.name+' '+x.phone).toLowerCase().includes(q))&&(filter!=='debt'||x.debtCents>0));
 $('caList').innerHTML=rows.length?rows.slice(0,150).map(x=>'<article class="mobile-record"><div class="mobile-record-head"><b>'+esc(x.name)+'</b><span class="badge '+(x.debtCents?'warn':'good')+'">'+(x.rank?'#'+x.rank+' ranking':'Sem compra concluída')+'</span></div><p>'+esc(x.phone)+' · '+x.purchases+' compra(s) · Última: '+esc(date(x.lastPurchase))+'</p><div class="grid stats">'+card('Total comprado',money(x.totalCents),'green')+card('Saldo fiado',money(x.debtCents),x.debtCents?'coral':'green')+card('Ticket médio',money(x.averageCents),'blue')+'</div><button type="button" class="btn primary" data-ca-phone="'+esc(x.phone)+'">📋 Abrir conta corrente</button></article>').join(''):'<p class="notice">Nenhum cliente neste filtro.</p>';
 if(rows.length>150)$('caList').insertAdjacentHTML('beforeend','<p class="notice">150 de '+rows.length+' clientes. Utilize a busca.</p>');
}
async function load(){
 if(!session()||busy)return;const t=session();if(t!==token){customers=[];token=t;$('caList').replaceChildren();$('caStats').replaceChildren();}
 busy=true;const run=++seq;$('caRefresh').disabled=true;note('Consultando contas correntes…');
 try{const r=await bridge().api('customer-accounts');if(run!==seq||t!==session())return;customers=A(r.customers);$('caStats').innerHTML=card('Clientes',String(r.summary.customers),'blue')+card('Total comprado',money(r.summary.totalCents),'green')+card('Saldo fiado',money(r.summary.debtCents),'coral');render();note('Compras concluídas e saldos fiados de pedidos aceitos, por WhatsApp. Cancelados e testes não compõem os totais.'+(r.truncated?' Atenção: limite do histórico atingido.':''));}
 catch(e){note(e.message,true)}finally{busy=false;$('caRefresh').disabled=false;}
}
async function detail(phone){
 const t=session();if(!t)return;bridge().modal('Conta corrente','<p>Consultando histórico…</p>');
 try{const r=await bridge().api('customer-accounts?phone='+encodeURIComponent(phone));if(t!==session())return;const x=r.customer;
 const orders=A(x.orders).map(o=>'<article class="mobile-record"><div class="mobile-record-head"><b>Pedido #'+esc(o.code)+'</b><span class="badge">'+esc(o.status)+'</span></div><p>'+esc(date(o.createdAt))+' · Total '+esc(money(o.totalCents))+' · '+esc(o.paymentStatus)+'</p>'+(o.fiado?'<p><span class="badge warn">Fiado</span> '+esc(money(o.balanceCents))+' em aberto</p>':'')+(o.luckyNumber?'<p>🍀 Número da sorte: '+esc(o.luckyNumber)+'</p>':'')+'<p>Recebido: '+esc(money(o.receivedCents))+'</p><div class="record-actions"><button type="button" class="btn" data-ca-order="'+esc(o.code)+'">Extrato / recebimentos</button>'+(o.eligible&&!o.seasonal&&(o.completed||['ACEITO','ABERTO','PRONTO'].includes(o.status))&&o.fiado&&o.balanceCents>0&&!o.onlinePending?'<button type="button" class="btn primary" data-ca-pay="'+esc(o.code)+'">Registrar recebimento</button>':'')+'</div></article>').join('');
 bridge().modal('💳 '+x.name,'<p>'+esc(x.phone)+' · Ranking '+esc(x.rank||'—')+' · Última compra '+esc(date(x.lastPurchase))+'</p><div class="grid stats">'+card('Total comprado',money(x.totalCents),'green')+card('Saldo fiado',money(x.debtCents),'coral')+card('Ticket médio',money(x.averageCents),'blue')+card('Compras',String(x.purchases),'purple')+card('Recebido',money(x.receivedCents),'green')+card('Outros saldos',money(x.otherBalanceCents),'orange')+'</div><p>Pedidos em andamento: '+esc(x.pendingOrders)+'. Totais de vendas consideram compras concluídas; saldo fiado inclui pedidos aceitos.</p><h3>Histórico de pedidos</h3>'+orders+(r.truncated?'<p>Histórico limitado pela consulta.</p>':''));
 }catch(e){bridge().modal('Conta corrente','<p class="notice error">'+esc(e.message)+'</p>')}
}
async function flag(btn){
 const code=btn.dataset.caFlag,t=session();if(!t)return;
 const active=btn.dataset.active!=='true';
 if(!confirm(active?'Marcar este pedido como fiado? Apenas o saldo sem recebimento confirmado será devido. Pagamentos reais não serão estornados.':'Retirar a marcação de fiado? O saldo deve estar quitado.'))return;
 btn.disabled=true;
 try{const r=await bridge().api('receivables/'+encodeURIComponent(code)+'/credit-flag',{method:'POST',body:{active,confirm:true}});if(!r.ok||t!==session())return;const o=r.order;window.CaseirinhoCreditBridge?.update?.(code,o);alert('Classificação atualizada. Saldo em aberto: '+money(o.balanceCents)+'.');}
 catch(e){alert(e.message)}finally{btn.disabled=false}
}
function bind(){
 if(!$('caList'))return;
 $('caRefresh').onclick=load;$('caSearch').oninput=render;$('caFilter').onchange=()=>{filter=$('caFilter').value;render()};
 document.addEventListener('click',e=>{const b=e.target.closest('[data-ca-flag],[data-ca-phone],[data-ca-order],[data-ca-pay]');if(!b||b.disabled)return;if(b.dataset.caFlag)return flag(b);if(b.dataset.caPhone)return detail(b.dataset.caPhone);if(b.dataset.caOrder)return window.CaseirinhoReceivables?.detail?.(b.dataset.caOrder);if(b.dataset.caPay)return window.CaseirinhoReceivables?.detail?.(b.dataset.caPay,true);});
}
window.CaseirinhoCustomerAccounts={load,detail};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();