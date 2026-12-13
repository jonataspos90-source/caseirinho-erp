/* Conciliação financeira: somente leitura, sem repetir receita do pedido no DRE. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),bridge=()=>window.CaseirinhoSeasonMerchBridge;
const esc=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const money=c=>(Number(c||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const table=(head,rows)=>'<div class="table-wrap"><table class="table"><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
let generation=0;
function clear(){generation++;for(const id of ['auditJournalRows','auditReceivablesRows'])if($(id))$(id).textContent='Clique em Atualizar para consultar.';}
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
function init(){const month=$('auditJournalMonth');if(month){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));month.value=p.year+'-'+p.month;$('auditJournalRefresh').onclick=journal;month.onchange=journal;}
 if($('auditReceivablesRefresh'))$('auditReceivablesRefresh').onclick=receivables;
 window.addEventListener('caseirinho:view-changed',clear);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();