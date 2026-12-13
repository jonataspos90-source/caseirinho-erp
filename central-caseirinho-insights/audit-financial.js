/* Conciliação financeira: somente leitura, sem repetir receita do pedido no DRE. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),bridge=()=>window.CaseirinhoSeasonMerchBridge;
const esc=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const money=c=>(Number(c||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const table=(head,rows)=>'<div class="table-wrap"><table class="table"><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
let generation=0;
function clear(){generation++;for(const id of ['auditJournalRows','auditReceivablesRows','auditPriceRows','auditPaymentRows'])if($(id))$(id).textContent='Clique em Atualizar para consultar.';}
async function journal(){
 const b=bridge(),t=b?.st?.token,g=++generation,host=$('auditJournalRows'),month=$('auditJournalMonth').value;
 if(!t||!month)return;host.textContent='Consultando registros…';
 try{const r=await b.api('finance/order-journal?month='+encodeURIComponent(month));if(g!==generation||b.st.token!==t)return;
 host.innerHTML='<p><b>'+r.rows.length+' pedidos · Receita dos produtos: '+money(r.revenueCents)+'</b></p><p class="notice">'+esc(r.notice)+(r.truncated?' Consulta limitada; revise o período.':'')+'</p>'+table(['Pedido','Cliente','Forma','Venda','Recebido','A receber','Vencimento','Registro'],r.rows.map(o=>[esc(o.code),esc(o.customerName),esc(o.paymentMode),money(o.totalCents),money(o.receivedCents),money(o.balanceCents),esc(o.dueDate||'—'),esc(o.financialRecord?'Vinculado':'Histórico — origem pedido')]));
 }catch(e){if(g===generation)host.textContent='Falha: '+e.message;}
}
async function receivables(){
 const b=bridge(),t=b?.st?.token,g=++generation,host=$('auditReceivablesRows');if(!t)return;host.textContent='Consultando recebíveis…';
 try{const r=await b.api('receivables-unified');if(g!==generation||b.st.token!==t)return;
 host.innerHTML='<div class="grid stats">'+Object.entries({...r.totals,TOTAL:r.totalCents}).map(([k,v])=>'<div class="stat"><strong>'+esc(k.replaceAll('_',' '))+'</strong><div class="n">'+money(v)+'</div></div>').join('')+'</div><p class="notice">'+esc(r.notice)+(r.truncated?' Consulta limitada.':'')+'</p>'+table(['Origem','Pedido / referência','Cliente','Saldo','Vencimento','Situação','Dias vencidos'],r.rows.map(o=>[esc(o.source),esc(o.code),esc(o.customer),money(o.balanceCents),esc(o.dueDate||'A definir'),esc(o.status),o.ageDays==null?'—':esc(Math.max(0,o.ageDays))]));
 }catch(e){if(g===generation)host.textContent='Falha: '+e.message;}
}
async function prices(){
 const b=bridge(),t=b?.st?.token,g=++generation,host=$('auditPriceRows');if(!t)return;
 host.textContent='Consultando preços por canal…';
 try{const r=await b.api('price-reconciliation');if(g!==generation||b.st.token!==t)return;
  host.innerHTML='<p class="notice">'+esc(r.notice)+'</p><p><b>'+r.rows.length+' divergências</b></p>'+table(['Produto','Canal','Preço mestre','Preço divergente','Ação'],r.rows.map((x,i)=>[esc(x.name),esc(x.channel),x.master==null?'—':money(Math.round(x.master*100)),x.price==null?'—':money(Math.round(x.price*100)),x.missing?'Cadastro ERP pendente':x.master>0?'<button class="btn small" data-audit-price="'+i+'">Sincronizar</button>':'Preço mestre inválido']));
  host.onclick=async e=>{const btn=e.target.closest('[data-audit-price]');if(!btn)return;const x=r.rows[Number(btn.dataset.auditPrice)];if(!x||b.st.token!==t||!confirm('Sincronizar '+x.name+' pelo preço mestre '+money(Math.round(x.master*100))+'? Não altera pedidos anteriores.'))return;
   btn.disabled=true;try{if(x.channel==='SAZONAL')await b.api('price-reconciliation/seasonal/'+encodeURIComponent(x.id),{method:'POST',body:{confirm:true}});else await b.api('catalog/'+encodeURIComponent(x.id)+'/terms',{method:'PATCH',body:{price:x.master,minimum:x.minimum,maximum:x.maximum,expectedUpdatedAt:x.updatedAt}});await prices();}catch(err){btn.disabled=false;alert(err.message);}
  };
 }catch(e){if(g===generation)host.textContent='Falha: '+e.message;}
}
async function paymentQueue(){
 const b=bridge(),t=b?.st?.token,g=++generation,host=$('auditPaymentRows');if(!t)return;host.textContent='Consultando pagamentos pendentes…';
 try{const r=await b.api('operations-payment-queue');if(g!==generation||b.st.token!==t)return;
 host.innerHTML='<p class="notice '+(r.escalated?'warn':'success')+'"><b>'+r.escalated+' pagamento(s) pendente(s) há pelo menos 30 minutos.</b> Nenhum pedido é marcado como pago sem confirmação.</p>'+table(['Pedido','Pagamento','Status MP','Vínculo','Minutos','Prioridade'],r.rows.map(o=>[esc(o.code),esc(o.payment),esc(o.mp_status||'Sem confirmação'),esc(o.linked?'Vinculado':'Sem cobrança vinculada'),esc(o.ageMinutes),o.escalated?'⚠️ Prioritário':'Acompanhar']));
 }catch(e){if(g===generation)host.textContent='Falha: '+e.message;}
}
async function trail(code){
 const b=bridge(),t=b?.st?.token;if(!t)return;
 const dialog=document.createElement('dialog');dialog.style.cssText='width:min(94vw,720px);max-height:85vh;overflow:auto;padding:16px;border-radius:12px;background:Canvas;color:CanvasText';
 dialog.innerHTML='<h3>Histórico do pedido #'+esc(code)+'</h3><div data-trail>Consultando…</div><button class="btn" data-close>Fechar</button>';
 document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.showModal();
 try{const r=await b.api('orders/'+encodeURIComponent(code)+'/audit-trail');if(b.st.token!==t){dialog.close();return;}dialog.querySelector('[data-trail]').innerHTML=table(['Data','Evento','Responsável'],r.events.map(x=>[esc(new Date(x.created_at).toLocaleString('pt-BR')),esc(x.action),esc(x.actor||'Não registrado')]));
 }catch(e){dialog.querySelector('[data-trail]').textContent=e.message;}
}
function init(){const month=$('auditJournalMonth');if(month){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));month.value=p.year+'-'+p.month;$('auditJournalRefresh').onclick=journal;month.onchange=journal;}
 if($('auditReceivablesRefresh'))$('auditReceivablesRefresh').onclick=receivables;
 if($('auditPriceRefresh'))$('auditPriceRefresh').onclick=prices;
 if($('auditPaymentRefresh'))$('auditPaymentRefresh').onclick=paymentQueue;
 document.addEventListener('click',e=>{const a=e.target.closest('[data-audit-trail]');if(a)trail(a.dataset.auditTrail);});
 window.addEventListener('caseirinho:view-changed',e=>{clear();if(e.detail?.view==='operations')paymentQueue();});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();