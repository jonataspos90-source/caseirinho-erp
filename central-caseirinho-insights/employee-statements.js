/* Demonstrativo gerencial mensal. PDF local, sem envio de dados a terceiros. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),S=x=>String(x??''),N=x=>Number(x)||0,A=x=>Array.isArray(x)?x:[];
const esc=x=>S(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=x=>(N(x)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const date=x=>/^\d{4}-\d{2}-\d{2}/.test(S(x))?S(x).slice(0,10).split('-').reverse().join('/'):'—';
const month=()=>$('finMonth').value,token=()=>window.CaseirinhoSeasonMerchBridge?.st?.token||'';
const api=p=>window.CaseirinhoSeasonMerchBridge.api('finance/'+p);
const labels={SALARIO:'Salário',COMISSAO:'Comissão',HORAS_EXTRAS:'Horas extras',FERIAS:'Férias',DECIMO_TERCEIRO:'13º salário',BONUS:'Bônus',BENEFICIOS:'Benefícios',ENCARGOS:'Encargos patronais',RESCISAO:'Rescisão',OUTROS_PESSOAL:'Outros pagamentos',UNIFORME:'Uniforme',TRANSPORTE:'Transporte',MATERIAL:'Material',OUTRAS_DESPESAS:'Outras despesas'};
const label=x=>x.type==='FOOD'?'Alimentação':labels[x.category]||x.category;
let data=null,auth='',seq=0,loading=false,requestMonth='';
const current=()=>data?.statements?.find(x=>x.id===$('esEmployee').value);
const addr=c=>c?[ [c.address,c.number].filter(Boolean).join(', '),c.district,[c.city,c.state].filter(Boolean).join(' - '),c.zip?'CEP '+S(c.zip).replace(/^(\d{5})(\d{3})$/,'$1-$2'):'' ].filter(Boolean).join(' · '):'Endereço não identificado no cadastro da loja';
function notice(t,error=false){$('esStatus').className='notice'+(error?' error':'');$('esStatus').textContent=t}
function draw(){
 const x=current();$('esPreview').hidden=!x;$('esPdf').disabled=!x||x.ambiguous||!data.company||auth!==token();
 if(!x)return;
 const c=data.company||{},m=data.month;
 $('esCompany').textContent=c.name||'Caseirinho Massas Artesanais';$('esAddress').textContent=addr(data.company);
 $('esName').textContent=x.name;$('esMonth').textContent=m.split('-').reverse().join('/');
 const kpis=[['Salário',x.salaryCents,'green'],['Alimentação',x.foodCents,'orange'],['Total mensal',x.totalCents,'blue'],['Saldo a receber',x.pendingCents,x.pendingCents?'coral':'green']];
 $('esKpis').innerHTML=kpis.map(([l,v,t])=>'<div class="stat ctrl-stat" data-tone="'+t+'"><strong>'+esc(l)+'</strong><div class="n">'+esc(money(v))+'</div></div>').join('');
 $('esOther').textContent='Outros pagamentos: '+money(x.otherPayCents)+' · Outras despesas/benefícios: '+money(x.otherExpenseCents)+' · Encargos patronais (fora do total): '+money(x.employerChargesCents);
 $('esPaid').textContent='Pagamentos de pessoal registrados: '+money(x.cashPaidCents)+' · Total registrado como pago/fornecido: '+money(x.paidCents);
 $('esRows').innerHTML=x.lines.map(l=>'<tr><td>'+esc(label(l))+'</td><td>'+esc(date(l.competenceDate))+'</td><td>'+esc(date(l.paidAt))+'</td><td>'+esc(l.method||'—')+'</td><td>'+esc(l.status==='PAGO'?'Pago/fornecido':'Pendente')+'</td><td>'+esc(money(l.amountCents))+'</td></tr>').join('');
 if(x.ambiguous)notice('Nome vinculado a mais de um usuário. Revise os cadastros antes de emitir.',true);
 else if(!data.company)notice('Cadastro de loja ausente ou múltiplo. Revise o endereço antes de emitir.',true);
 else notice(x.pendingCents?'Há registros pendentes. O saldo será mostrado conforme o ERP.':'Todos os lançamentos incluídos constam pagos/fornecidos. Saldo zero.');
}
async function load(){
 const m=month(),t=token();if(!t||!m)return;
 if(loading&&auth===t&&requestMonth===m)return;
 const run=++seq,prior=auth===t?$('esEmployee').value:'';
 auth=t;requestMonth=m;loading=true;data=null;$('esPreview').hidden=true;$('esPdf').disabled=true;$('esEmployee').replaceChildren();notice('Consultando pagamentos e benefícios da competência…');
 try{const r=await api('employee-statements?month='+encodeURIComponent(m));if(run!==seq||t!==token()||m!==month())return;data=r;
  for(const x of A(r.statements)){const o=document.createElement('option');o.value=x.id;o.textContent=x.name+(x.linked?' · Cadastro ERP':' · Nome do lançamento');$('esEmployee').appendChild(o)}
  if(A(r.statements).some(x=>x.id===prior))$('esEmployee').value=prior;
  else {const sim=A(r.statements).find(x=>x.name.toLowerCase()==='simone');if(sim)$('esEmployee').value=sim.id;}
  if(!A(r.statements).length){notice('Não há pagamentos ou despesas de funcionário nesta competência.');return;}draw();
 }catch(e){if(run===seq)notice(e.message,true)}finally{if(run===seq)loading=false}
}
// PDF A4 de páginas JPEG de alta resolução, geradas localmente, com logotipo original.
// Cada página possui seu próprio objeto de imagem e tabela de referências PDF válida.
function pdf(images){
 const enc=new TextEncoder(),parts=[],offsets=[0];let size=0;
 const add=x=>{const b=typeof x==='string'?enc.encode(x):x;parts.push(b);size+=b.length};
 const obj=(id,body)=>{offsets[id]=size;add(id+' 0 obj\n');add(body);add('\nendobj\n')};
 add('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 images.forEach((im,i)=>{const page=3+i*3,image=page+1,content=page+2;
 obj(page,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 '+image+' 0 R >> >> /Contents '+content+' 0 R >>');
 offsets[image]=size;add(image+' 0 obj\n<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+im.length+' >>\nstream\n');add(im);add('\nendstream\nendobj\n');
 const stream='q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';obj(content,'<< /Length '+enc.encode(stream).length+' >>\nstream\n'+stream+'\nendstream');
 });
 const start=size;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');for(let i=1;i<offsets.length;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF');
 return new Blob(parts,{type:'application/pdf'});
}
async function download(){
 const x=current(),d=data,t=token();if(!x||!d?.company||x.ambiguous||auth!==t)return;
 const btn=$('esPdf');btn.disabled=true;notice('Gerando PDF no dispositivo…');
 try{
  const logo=new Image();logo.src='./icons/icon-192.png?v=20261201-brand108';await logo.decode();
  if(t!==token()||d!==data)return;
  const groups=[];for(let i=0;i<x.lines.length;i+=17)groups.push(x.lines.slice(i,i+17));if(!groups.length)groups.push([]);
  const images=[];
  for(let i=0;i<groups.length;i++){
   const cv=document.createElement('canvas');cv.width=1240;cv.height=1754;const g=cv.getContext('2d');
   const fill=(c,a,b,w,h)=>{g.fillStyle=c;g.fillRect(a,b,w,h)};
   const txt=(v,a,b,px=25,c='#163c32',bold=false,max=1100)=>{g.fillStyle=c;g.font=(bold?'700 ':'400 ')+px+'px Arial,sans-serif';g.fillText(S(v),a,b,max)};
   const right=(v,a,b,px=25,c='#163c32',bold=false)=>{g.textAlign='right';txt(v,a,b,px,c,bold);g.textAlign='left'};
   fill('#fff',0,0,1240,1754);fill('#075b46',0,0,1240,255);fill('#f2b83c',0,255,1240,9);fill('#fff',60,42,155,155);g.drawImage(logo,68,50,139,139);
   txt('CASEIRINHO MASSAS ARTESANAIS',245,84,33,'#fff',true,930);txt('HOLERITE / DEMONSTRATIVO MENSAL',245,135,35,'#fff',true,930);txt(addr(d.company),245,178,22,'#e2fff0',false,930);
   txt('Competência '+d.month.split('-').reverse().join('/'),65,310,28,'#075b46',true);right('Emissão: '+new Date().toLocaleDateString('pt-BR'),1175,310,24);
   txt('Funcionário: '+x.name,65,360,34,'#163c32',true);
   const tiles=[['Salário',x.salaryCents,'#e2f6e9'],['Alimentação',x.foodCents,'#fff0d4'],['Total mensal',x.totalCents,'#e7efff'],['Saldo a receber',x.pendingCents,x.pendingCents?'#ffebe5':'#d8f5e5']];
   tiles.forEach(([l,v,c],k)=>{const a=65+k*280;fill(c,a,390,264,105);txt(l,a+14,425,22);txt(money(v),a+14,468,30,'#075b46',true,237)});
   txt('Pagamentos registrados: '+money(x.cashPaidCents)+'   |   Total pago/fornecido: '+money(x.paidCents),65,535,24,'#163c32',true);
   txt('Outros pagamentos: '+money(x.otherPayCents)+'   |   Outras despesas/benefícios: '+money(x.otherExpenseCents),65,570,22);
   txt('Encargos patronais (fora do total): '+money(x.employerChargesCents),65,604,22);
   txt('Extrato de lançamentos · '+(i+1)+'/'+groups.length,65,655,27,'#075b46',true);
   fill('#075b46',65,675,1110,48);txt('Descrição',80,707,22,'#fff',true);txt('Competência',440,707,20,'#fff',true);txt('Pagamento',615,707,20,'#fff',true);txt('Situação',790,707,20,'#fff',true);right('Valor',1160,707,22,'#fff',true);
   groups[i].forEach((l,k)=>{const y=723+k*45;if(k%2===0)fill('#f0f7f3',65,y,1110,45);txt(label(l),80,y+30,23,'#163c32',false,350);txt(date(l.competenceDate),440,y+30,20);txt(date(l.paidAt),615,y+30,20);txt(l.status==='PAGO'?(l.method?'Pago · '+l.method:'Pago/fornecido'):'Pendente',790,y+30,19,'#163c32',false,205);right(money(l.amountCents),1160,y+30,23,'#163c32',true)});
   fill('#dff5e9',65,1510,1110,75);txt('Saldo a receber',85,1558,27,'#075b46',true);right(money(x.pendingCents),1150,1558,36,'#075b46',true);
   txt('Demonstrativo gerencial dos registros do ERP. Alimentação inclui consumo de produtos.',65,1630,21);
   txt('Não substitui folha oficial nem comprovante bancário. Sem novos lançamentos.',65,1662,21);
   g.strokeStyle='#8baba0';g.beginPath();g.moveTo(65,1700);g.lineTo(570,1700);g.moveTo(670,1700);g.lineTo(1175,1700);g.stroke();txt('Empresa',65,1730,20);txt('Colaborador(a)',670,1730,20);
   const blob=await new Promise(resolve=>cv.toBlob(resolve,'image/jpeg',0.94));if(!blob)throw Error('Não foi possível renderizar o PDF.');images.push(new Uint8Array(await blob.arrayBuffer()));
  }
  if(t!==token()||d!==data)return;
  const blob=pdf(images),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Caseirinho-Holerite-'+x.name.replace(/[^a-zA-Z0-9_-]/g,'_')+'-'+d.month+'.pdf';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);notice('PDF gerado. Confira o arquivo no dispositivo.');
 }catch(e){notice('Não foi possível gerar o PDF: '+e.message,true)}finally{btn.disabled=!current()||!data?.company||current()?.ambiguous}
}
function bind(){if(!$('finStatementsPanel'))return;$('esEmployee').onchange=draw;$('esReload').onclick=load;$('esPdf').onclick=download;window.CaseirinhoStatements={load};}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();