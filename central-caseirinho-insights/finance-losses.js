/* Perdas e descartes: registro nativo do ERP e acompanhamento por competência. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),S=x=>String(x??''),A=x=>Array.isArray(x)?x:[];
const esc=x=>S(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=x=>x==null?'—':Number(x).toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:2});
const costMoney=x=>x==null?'Sem custo':Number(x).toLocaleString('pt-BR',{style:'currency',currency:'BRL',minimumFractionDigits:2,maximumFractionDigits:4});
const fmt=x=>Number(x||0).toLocaleString('pt-BR',{maximumFractionDigits:3});
const date=x=>/^\d{4}-\d{2}-\d{2}/.test(S(x))?S(x).slice(0,10).split('-').reverse().join('/'):'—';
const auth=()=>window.CaseirinhoSeasonMerchBridge?.st?.token||'';
const api=(p,o)=>window.CaseirinhoSeasonMerchBridge.api('finance/'+p,o);
const month=()=>$('finMonth').value;
let products=[],history=[],session='',today='',loadedAt=0,run=0,busy=false,loading=false,key='',requestId='',requestSignature='';
function notice(t,error=false){$('lossStatus').textContent=t;$('lossStatus').className='notice'+(error?' error':'');}
function selected(){return products.find(p=>p.id===$('lossProduct').value);}
function filterProducts(){
 const q=$('lossSearch').value.trim().toLowerCase(),type=$('lossType').value,old=$('lossProduct').value;
 const matches=products.filter(p=>(!type||A(p.types).includes(type))&&(!q||(p.name+' '+p.code).toLowerCase().includes(q)));
 $('lossProduct').innerHTML='<option value="">Selecione o produto</option>'+matches.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name+' · '+p.unit+(!p.active?' · Inativo':'')+(p.cost==null?' · Sem custo':''))+'</option>').join('');
 if(matches.some(p=>p.id===old))$('lossProduct').value=old;
 drawPreview();
}
function drawPreview(){
 const p=selected(),q=Number($('lossQty').value);
 $('lossUnit').textContent=p?p.unit:'—';$('lossCost').textContent=costMoney(p?.cost);
 $('lossValue').textContent=p?.cost>0&&q>0?money(Math.round(q*p.cost*100)/100):'—';
 $('lossProductHint').textContent=p?A(p.types).join(' / ')+' · '+(p.costSource==='ESTOQUE'?'Custo de estoque':p.costSource==='FICHA'?'Custo da ficha técnica':'Cadastre o custo ou corrija a ficha antes de lançar.'):'Escolha um produto, inclusive inativo, para descarte.';
 $('lossQty').step=p&&['UN','UND','UNIDADE','PC','PÇ'].includes(p.unit.toUpperCase())?'1':'0.001';
 $('lossSave').disabled=busy||!p?.cost||!Number.isFinite(q)||q<=0||!auth()||auth()!==session;
}
function drawHistory(summary){
 const q=$('lossHistorySearch').value.trim().toLowerCase();
 const rows=history.filter(x=>!q||(x.name+' '+x.reason+' '+A(x.types).join(' ')).toLowerCase().includes(q));
 $('lossCount').textContent=String(summary?.lossCount??0);$('lossTotal').textContent=money((summary?.lossCents??0)/100);
 $('lossUnvalued').textContent=String(summary?.lossUnvaluedCount??0);
 $('lossRows').innerHTML=rows.length?rows.map(x=>'<tr><td>'+esc(date(x.date))+'</td><td><b>'+esc(x.name)+'</b><br><small>'+esc(A(x.types).join(' / '))+'</small></td><td>'+esc(fmt(x.quantity)+' '+x.unit)+'</td><td>'+esc(costMoney(x.cost))+'</td><td>'+esc(x.valueCents==null?'—':money(x.valueCents/100))+'</td><td>'+esc(x.reason)+(x.notes?'<br><small>'+esc(x.notes)+'</small>':'')+'</td><td><span class="badge '+(['ATIVO','ATIVA'].includes(x.status)?'warn':'good')+'">'+esc(x.status)+'</span></td></tr>').join(''):'<tr><td colspan="7">Nenhuma perda registrada neste filtro.</td></tr>';
}
let summary=null;
async function load(force=false){
 const token=auth(),m=month();if(!token||!m)return;
 const k=token+'|'+m;if(loading&&key===k)return;const n=++run;key=k;loading=true;
 if(session!==token){products=[];history=[];loadedAt=0;requestId='';requestSignature='';session=token;}
 $('lossSave').disabled=true;notice('Consultando produtos e perdas de '+m+'…');
 history=[];summary=null;drawHistory(null);$('lossCount').textContent='—';$('lossTotal').textContent='—';$('lossUnvalued').textContent='—';$('lossRows').innerHTML='<tr><td colspan="7">Consultando histórico…</td></tr>';
 try{
  const valid=()=>n===run&&token===auth()&&m===month(),errors=[];
  const pPromise=(!force&&products.length&&Date.now()-loadedAt<60000)?Promise.resolve({products,today}):api('loss-products');
  const productTask=pPromise.then(p=>{
   if(!valid())return;
   if(!Array.isArray(p.products))throw Error('Lista de produtos incompleta');
   products=A(p.products);today=p.today;loadedAt=Date.now();
   const type=$('lossType').value,types=[...new Set(products.flatMap(p=>A(p.types)))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
   $('lossType').innerHTML='<option value="">Todos os tipos</option>'+types.map(t=>'<option value="'+esc(t)+'">'+esc(t)+'</option>').join('');
   if(types.includes(type))$('lossType').value=type;
   $('lossDate').max=today;if(!$('lossDate').value||!$('lossDate').value.startsWith(m))$('lossDate').value=today.startsWith(m)?today:m+'-01';
   $('lossDate').min=m+'-01';filterProducts();
   notice('Produtos disponíveis. Consultando histórico de perdas…');
  }).catch(e=>{errors.push('Produtos: '+e.message)});
  const historyTask=api('losses?month='+encodeURIComponent(m)).then(h=>{
   if(!valid())return;if(!Array.isArray(h.losses)||!h.summary)throw Error('Histórico incompleto');
   history=A(h.losses);summary=h.summary;drawHistory(summary);
  }).catch(e=>{errors.push('Histórico: '+e.message)});
  await Promise.all([productTask,historyTask]);if(!valid())return;
  notice(errors.length?'Consulta parcial: '+errors.join(' · ')+'. Toque em Atualizar para repetir.':'Selecione o produto e confirme a quantidade efetivamente descartada.',errors.length>0);

 }catch(e){if(n===run)notice(e.message,true)}finally{if(n===run)loading=false;}
}
async function save(e){
 e.preventDefault();const p=selected(),token=auth(),date=$('lossDate').value,qty=Number($('lossQty').value),reason=$('lossReason').value,notes=$('lossNotes').value.trim();
 if(busy||token!==session||!p?.cost||!date||!date.startsWith(month())||date>today||!Number.isFinite(qty)||qty<=0||!reason||!$('lossConfirm').checked)return notice('Confira os campos e confirme o descarte físico.',true);
 if(!confirm('Registrar a perda de '+fmt(qty)+' '+p.unit+' de '+p.name+' no valor de '+money(Math.round(qty*p.cost*100)/100)+'?'))return;
 const sig=JSON.stringify([p.id,date,qty,reason,notes,p.cost]);
 if(sig!==requestSignature||!requestId){requestId='loss_'+crypto.randomUUID();requestSignature=sig;}
 busy=true;drawPreview();notice('Registrando descarte no ERP…');
 try{
  const r=await api('losses',{method:'POST',body:{requestId,productId:p.id,date,quantity:qty,reason,notes,expectedCost:p.cost,confirmPhysical:true}});
  if(!r.ok)throw Error('Registro não confirmado.');
  if(token!==auth())return;
  requestId='';requestSignature='';$('lossQty').value='';$('lossConfirm').checked=false;$('lossNotes').value='';
  await load(true);notice('✅ Perda registrada. Consulte a Controladoria da competência.');
 }catch(e){notice(e.message,true)}finally{busy=false;drawPreview();}
}
function bind(){if(!$('finLossesPanel'))return;
 $('lossRefresh').onclick=()=>load(true);$('lossSearch').oninput=filterProducts;$('lossType').onchange=filterProducts;$('lossProduct').onchange=drawPreview;$('lossQty').oninput=drawPreview;$('lossHistorySearch').oninput=()=>drawHistory(summary);$('lossForm').onsubmit=save;
 window.CaseirinhoLosses={load};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();