'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const raw=fs.readFileSync('central-caseirinho-insights/app.js','utf8');
const start=raw.indexOf('function openSeasonFinancial('),end=raw.indexOf('const seasonalReceiptPending',start);
assert.ok(start>=0&&end>start);
function harness({review={ok:true,required:true,approval:'PENDENTE',canApprove:true,estimate:3,reasons:[]},received=100}={}){
 const el={},requests=[],order={id:'test',code:'100TEST',name:'Teste',total:100,status:'ACEITO',seasonal:{depositPaid:Math.min(50,received),balancePaid:Math.max(0,received-50),creditAuthorized:false}};
 const element=(extra={})=>({innerHTML:'',textContent:'',checked:false,hidden:false,disabled:false,value:'',scrollIntoView(){},...extra});
 let selected=null,closed=false;
 const modal=(_title,html)=>{for(const name of [...html.matchAll(/id="([^"]+)"/g)].map(x=>x[1]))el[name]=element();el.seasonFinancialAmount.value=String(received);Object.defineProperty(el.seasonFinancialAmount,'valueAsNumber',{get(){return Number(this.value)}});el.seasonFinancialReason.value='Pagamento conferido';el.seasonFinancialVerified.checked=true;el.seasonFinancialForm.querySelector=()=>selected?{value:selected}:null;};
 const api=async(path,opt)=>{requests.push({path,opt});if(path.endsWith('/cashback-review'))return review;return{ok:true,status:'RETIRADO',seasonal:order.seasonal,fiado:false,receivables:{}}};
 const context={st:{seasonOrders:{orders:[order]},orders:[]},s:x=>String(x??''),n:x=>Number(x)||0,esc:x=>String(x??''),brl:x=>'R$ '+x,seasonRejected:()=>false,seasonCompleted:()=>false,isMercadoPagoOrder:()=>false,orderLookup:()=>null,modal,E:id=>el[id],api,hideModal:()=>{closed=true},toast(){},renderSeasonOrders(){},renderSeasonAdmin(){},seasonLoadOrders:async()=>{},loadAll:async()=>{},window:{}};
 vm.runInNewContext(raw.slice(start,end)+'\nopenSeasonFinancial("test");',context);
 const delivery=async()=>{el.seasonFinancialDelivered.checked=true;el.seasonFinancialDelivered.onchange();await new Promise(resolve=>setImmediate(resolve));};
 const submit=()=>el.seasonFinancialForm.onsubmit({preventDefault(){}});
 return{el,requests,delivery,submit,select:v=>{selected=v},closed:()=>closed};
}
test('entrega consulta o cashback no mesmo formulário e exige escolha explícita',async()=>{
 const h=harness();await h.delivery();
 assert.match(h.el.seasonFinancialCashback.innerHTML,/Aprovar R\$ 3/);
 assert.match(h.el.seasonFinancialCashback.innerHTML,/Não liberar cashback/);
 assert.doesNotMatch(h.el.seasonFinancialCashback.innerHTML,/ checked/);
 await h.submit();assert.match(h.el.seasonFinancialFeedback.textContent,/Escolha aprovar/);
 assert.equal(h.requests.length,1);
 h.select('REJEITADO');await h.submit();
 const body=h.requests[1].opt.body;assert.equal(body.cashbackDecision,'REJEITADO');assert.equal(body.receivedCents,10000);assert.equal(body.expectedReceivedCents,10000);assert.equal(body.delivered,true);assert.equal(h.closed(),true);
});
test('encomenda fiado não permite aprovar cashback',async()=>{
 const h=harness({received:50});await h.delivery();h.el.seasonFinancialCredit.checked=true;h.select('APROVADO');await h.submit();
 assert.match(h.el.seasonFinancialFeedback.textContent,/quitação integral/);assert.equal(h.requests.length,1);
 h.select('REJEITADO');await h.submit();assert.equal(h.requests[1].opt.body.fiado,true);
});
test('ajuste financeiro sem entrega não consulta nem exige cashback',async()=>{
 const h=harness();await h.submit();assert.equal(h.requests.length,1);assert.equal(h.requests[0].opt.body.delivered,false);assert.equal(h.requests[0].opt.body.cashbackDecision,undefined);
});
test('pedido sem política não precisa de escolha',async()=>{
 const h=harness({review:{ok:true,required:false,approval:'NAO_APLICAVEL'}});await h.delivery();await h.submit();assert.equal(h.requests[1].opt.body.expectedCashbackApproval,'NAO_APLICAVEL');assert.equal(h.closed(),true);
});
