'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const file=name=>fs.readFileSync('central-caseirinho-insights/'+name,'utf8');
const js=file('daily-ops-pulse.js');
const start=js.indexOf('function biTasks(month)');
const end=js.indexOf('function biReadRequest',start);
assert.ok(start>=0&&end>start);
const box={biRange:()=>['2026-12-01','2026-12-29'],biPrev:()=>['2026-11-02','2026-11-30'],biMonth:()=>'2026-11',monthRange:m=>[m+'-01',m+'-29']};
vm.runInNewContext(js.slice(start,end)+';this.tasks=biTasks;',box);
const month='2026-12', [route,accept]=box.tasks(month).contribution;
test('painel aceita resposta financeira versão 2 e preserva versão 1',()=>{
 assert.equal(route,'finance/contribution?month=2026-12');
 for(const version of [1,2])assert.equal(accept({ok:true,month,contribution:{version,revenueCents:12345,estimatedCostCents:4567,grossCents:7778}}),true);
 // Custos ainda desconhecidos são apresentados como indisponíveis, não como zero.
 assert.equal(accept({ok:true,month,contribution:{version:2,estimatedCostCents:null}}),true);
});
test('painel não aceita dados de outra competência, resposta ausente ou versão desconhecida',()=>{
 assert.equal(accept({month:'2026-11',contribution:{version:2}}),false);
 assert.equal(accept({month,contribution:{version:3}}),false);
 assert.equal(accept({month}),false);
 assert.equal(accept(null),false);
});
test('PWA carrega a mesma revisão corrigida do painel no HTML e no cache público',()=>{
 const html=file('index.html'),sw=file('sw.js');
 const asset='daily-ops-pulse.js?v=20261229-contribution-v2';
 assert.ok(html.includes(asset));assert.ok(sw.includes(asset));
 assert.ok(sw.includes('caseirinho-insights-app-shell-v167-contribution-20261229'));
});
