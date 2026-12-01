/* Lightweight navigation helpers; no API requests and no polling. */
(()=>{
'use strict';
const $=id=>document.getElementById(id);
function bind(){
 const input=$('centralMenuSearch'),clear=$('centralMenuClear'),nav=document.querySelector('.side .nav'),toggleMenu=$('centralMenuToggle');
 if(nav&&toggleMenu){const side=nav.closest('.side');const open=v=>{side.classList.toggle('central-menu-open',v);toggleMenu.setAttribute('aria-expanded',String(v));toggleMenu.textContent=v?'✕ Fechar menu':'☰ Módulos';};toggleMenu.onclick=()=>open(!side.classList.contains('central-menu-open'));input?.addEventListener('focus',()=>open(true));nav.addEventListener('click',e=>{if(e.target.closest('button[data-view]'))open(false)});window.addEventListener('caseirinho:view-changed',()=>open(false));}
 if(input&&clear&&nav){
  const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const apply=()=>{const q=norm(input.value);let heading=null,found=false;for(const child of nav.children){if(child.classList.contains('nav-group-title')){if(heading)heading.hidden=!found;heading=child;found=false;}else if(child.matches('button[data-view]')){child.hidden=!!q&&!norm(child.textContent).includes(q);if(!child.hidden)found=true;}}if(heading)heading.hidden=!found;clear.hidden=!q;};
  input.addEventListener('input',apply);clear.addEventListener('click',()=>{input.value='';apply();input.focus()});input.addEventListener('keydown',e=>{if(e.key==='Enter'){const first=nav.querySelector('button[data-view]:not([hidden])');if(first){e.preventDefault();first.click();}}});
 }
 const toggle=$('centralPasswordToggle'),pass=$('erpPassword');
 if(toggle&&pass){const reset=()=>{pass.type='password';toggle.textContent='Mostrar';toggle.setAttribute('aria-pressed','false')};toggle.onclick=()=>{const show=pass.type==='password';pass.type=show?'text':'password';toggle.textContent=show?'Ocultar':'Mostrar';toggle.setAttribute('aria-pressed',String(show));};$('loginForm')?.addEventListener('submit',reset);$('logoutBtn')?.addEventListener('click',reset);}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();