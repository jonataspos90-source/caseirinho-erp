'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../central-caseirinho-insights/app.js'),'utf8');
const excerpt=src.slice(src.indexOf('function bonusCostSummary('),src.indexOf('function paymentBadgeBase('));
const ctx={brl:n=>'R$ '+n.toFixed(2).replace('.',','),badge:(key,label)=>label};
vm.runInNewContext(excerpt,ctx);
test('card mostra custo estimado antes da autorização, sem alterar total a cobrar',()=>{
 const p={total:0,bonificacao:{status:'PENDENTE'},bonificationCost:{costCents:313,costBasis:'FICHA_TECNICA'}};
 const out=ctx.paymentBadge(p);assert.match(out,/Custo estimado da bonificação/);assert.match(out,/R\$ 3,13/);assert.match(out,/Sem cobrança/);assert.equal(p.total,0);
});
test('custo registrado tem precedência após conclusão; ausência de custo não vira zero',()=>{
 assert.match(ctx.bonusCostSummary({bonificacao:{status:'CONCLUIDA',costCents:410},bonificationCost:{costCents:313}}),/R\$ 4,10/);
 const missing=ctx.bonusCostSummary({bonificacao:{status:'PENDENTE'},bonificationCost:{costCents:null}});assert.match(missing,/A apurar/);assert.doesNotMatch(missing,/R\$ 0,00/);
});
