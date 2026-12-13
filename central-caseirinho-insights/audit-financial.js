/* Conciliação financeira: somente leitura, sem repetir receita do pedido no DRE. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),bridge=()=>window.CaseirinhoSeasonMerchBridge;
const esc=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const money=c=>(Number(c||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const table=(head,rows)=>'<div class="table-wrap"><table class="table"><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
let generation=0;
function clear(){generation++;for(const id of ['auditJournalRows','auditReceivablesRows','auditPriceRows','auditPaymentRows','auditExpiryRows','auditLotsRows'])if($(id))$(id).textContent='Clique em Atualizar para consultar.';}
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
 host.innerHTML='<div class="grid stats">'+Object.entries({...r.totals,TOTAL:r.totalCents}).map(([k,v])=>'<div class="stat"><strong>'+esc(k.replaceAll('_',' '))+'</strong><div class="n">'+money(v)+'</div></div>').join('')+'</div><p class="notice">'+esc(r.notice)+(r.truncated?' Consulta limitada.':'')+'</p>'+table(['Origem','Pedido / referência','Cliente','Saldo','Vencimento','Situação','Dias vencidos','Cobrança'],r.rows.map(o=>[esc(o.source),esc(o.code),esc(o.customer),money(o.balanceCents),esc(o.dueDate||'A definir'),esc(o.status),o.ageDays==null?'—':esc(Math.max(0,o.ageDays)),o.reminderDue?'<button type="button" class="btn small" data-reminder="'+esc(o.id)+'">Preparar WhatsApp</button>':esc(o.lastReminderAt?'Último: '+new Date(o.lastReminderAt).toLocaleDateString('pt-BR'):'—')]));
 host.onclick=async e=>{const btn=e.target.closest('[data-reminder]');if(!btn)return;const row=r.rows.find(x=>x.id===btn.dataset.reminder);if(!row||b.st.token!==t)return;
 const phone=String(row.phone||'').replace(/\D/g,'');if(!/^\d{10,13}$/.test(phone))return alert('WhatsApp inválido.');
 const message='Olá, '+String(row.customer||'')+'! Aqui é do Caseirinho. Poderia conferir o saldo de '+money(row.balanceCents)+' referente ao pedido #'+row.code+'? Se já realizou o pagamento, por favor desconsidere e nos avise para conferirmos. Obrigado!';
 const dialog=document.createElement('dialog');dialog.innerHTML='<h3>Conferir mensagem de cobrança</h3><p>Confira o saldo e o destinatário antes de enviar. Nenhuma mensagem será enviada automaticamente.</p><textarea rows="6" style="width:100%"></textarea><div class="toolbar"><button type="button" class="btn" data-wa>Abrir WhatsApp</button><button type="button" class="btn primary" data-sent disabled>Confirmar que enviei</button><button type="button" class="btn" data-close>Fechar</button></div><p data-status role="status"></p>';document.body.append(dialog);dialog.querySelector('textarea').value=message;dialog.onclose=()=>dialog.remove();dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.showModal();
 const reqId=crypto.randomUUID();dialog.querySelector('[data-wa]').onclick=()=>{window.open('https://wa.me/'+(phone.length<=11?'55'+phone:phone)+'?text='+encodeURIComponent(dialog.querySelector('textarea').value),'_blank','noopener,noreferrer');dialog.querySelector('[data-sent]').disabled=false;};
 dialog.querySelector('[data-sent]').onclick=async()=>{if(b.st.token!==t||!confirm('Confirma que a mensagem foi enviada no WhatsApp?'))return;try{await b.api('receivables-unified/reminder',{method:'POST',body:{orderId:row.orderId,kind:row.source,requestId:reqId,confirmSent:true}});dialog.close();await receivables();}catch(err){dialog.querySelector('[data-status]').textContent=err.message;}};
 };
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
async function expiry(){
 const b=bridge(),host=$('auditExpiryRows'),t=b?.st?.token,g=++generation;if(!t||!host)return;
 try{const r=await b.api('cashback-expiry');if(g!==generation||t!==b.st.token)return;
 host.innerHTML='<p>'+esc(r.notice)+'</p><p>Cashback expirado: <b>'+money(Math.round(Number(r.expiredAmount)*100))+'</b></p><label>Validade em dias <input id="expiryDays" type="number" min="0" max="730" value="'+esc(r.days)+'"></label> <button class="btn primary" id="expirySave">Salvar validade</button><p id="expiryFeedback" role="status"></p>';
 $('expirySave').onclick=async()=>{const days=Number($('expiryDays').value);if(!Number.isInteger(days)||days<0||days>730)return alert('Informe 0 a 730 dias.');if(!confirm('Aplicar '+days+' dias somente para novos créditos?'))return;try{await b.api('cashback-expiry',{method:'PUT',body:{days,confirm:true}});await expiry();}catch(e){$('expiryFeedback').textContent=e.message;}};
 }catch(e){if(g===generation)host.textContent=e.message;}
}
async function lots(){
 const b=bridge(),host=$('auditLotsRows'),t=b?.st?.token,g=++generation;if(!host||!t)return;
 host.textContent='Consultando estoque e lotes…';
 try{const [r,p]=await Promise.all([b.api('stock-lots'),b.api('fichas')]);if(g!==generation||t!==b.st.token)return;
 const items=(p.products||[]).filter(x=>x.active!==false&&Number(x.stockAvailable)>0);
 host.innerHTML='<p>'+esc(r.notice)+'</p><p>'+r.rows.length+' lotes cadastrados · '+r.rows.filter(x=>x.expired&&x.remaining>0).length+' com saldo vencido.</p>'+table(['Produto','Lote','Recebimento','Validade','Saldo','Situação'],r.rows.map(x=>[esc(x.productName),esc(x.lotCode),esc(x.receivedOn),esc(x.expiresOn),esc(x.remaining)+' '+esc(x.unit),x.expired?'VENCIDO':'Válido']))+
 '<form id="auditLotForm"><h4>Identificar novo lote do estoque</h4><label>Produto<select name="productId" required><option value="">Selecione</option>'+items.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' — saldo '+esc(x.stockAvailable)+' '+esc(x.unit)+'</option>').join('')+'</select></label><label>Lote<input name="lotCode" required maxlength="80"></label><label>Recebimento<input type="date" name="receivedOn" required></label><label>Validade<input type="date" name="expiresOn" required></label><label>Quantidade física<input name="quantity" type="number" min="0.000001" step="any" required></label><label><input type="checkbox" name="confirmPhysical" required> Conferi este lote e o saldo fisicamente.</label><button type="submit" class="btn primary">Registrar lote</button><p role="status"></p></form>';
 const form=$('auditLotForm');let requestId=null,signature='';
 form.onsubmit=async e=>{e.preventDefault();if(t!==b.st.token)return;const data=Object.fromEntries(new FormData(form)),body={...data,quantity:Number(data.quantity),confirmPhysical:data.confirmPhysical==='on'},next=JSON.stringify(body),btn=form.querySelector('button'),status=form.querySelector('[role=status]');if(next!==signature){signature=next;requestId=crypto.randomUUID();}
  if(!confirm('Registrar identificação do lote conferido, sem criar estoque adicional?'))return;
  btn.disabled=true;try{await b.api('stock-lots',{method:'POST',body:{...body,requestId}});await lots();}catch(e){status.textContent=e.message;btn.disabled=false;}
 };
 }catch(e){if(g===generation)host.textContent=e.message;}
}
function init(){const month=$('auditJournalMonth');if(month){const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));month.value=p.year+'-'+p.month;$('auditJournalRefresh').onclick=journal;month.onchange=journal;}
 if($('auditReceivablesRefresh'))$('auditReceivablesRefresh').onclick=receivables;
 if($('auditPriceRefresh'))$('auditPriceRefresh').onclick=prices;
 if($('auditExpiryRefresh'))$('auditExpiryRefresh').onclick=expiry;
 if($('auditLotsRefresh'))$('auditLotsRefresh').onclick=lots;
 if($('auditPaymentRefresh'))$('auditPaymentRefresh').onclick=paymentQueue;
 document.addEventListener('click',e=>{const a=e.target.closest('[data-audit-trail]');if(a)trail(a.dataset.auditTrail);});
 window.addEventListener('caseirinho:view-changed',e=>{clear();if(e.detail?.view==='operations')paymentQueue();});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();