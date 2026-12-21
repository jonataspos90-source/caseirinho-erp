/* Central Caseirinho Insights — cache SOMENTE de arquivos públicos; nenhuma informação de clientes */
const CACHE='caseirinho-insights-app-shell-v164-resultado-bloqueado-20261221';
const SHELL=['./','./erp-production-register.js?v=20261210-labels2','./thermal-orders.js?v=20261221-batch80','./fiscal-sandbox.js?v=20261204-fiscal2','./fiscal-sandbox.css?v=20261204-fiscal2','./index.html','./styles.css?v=20261202-status119','./app.js?v=20261219-finalizacao-cashback159','./central-premium.js?v=20261201-fix106','./central-premium.css?v=20261201-fix106','./cart-recovery.js?v=20261122-3','./cart-recovery.css?v=20261122-3','./store-hours-admin.js?v=20261116-2','./store-hours-admin.css?v=20261116-1','./seasonal-merch-admin.js?v=20261117-save-verify1','./seasonal-best-deal-admin.js?v=20261116-virtual3','./seasonal-bulk-products.js?v=20261129-complete-editor-v91','./season-virtual-packs.css?v=20261116-virtual1','./category-manager.js?v=20261110-1','./sales-stock-levels.js?v=43-stock-visible','./cashback-pending-erp.js?v=1','./order-reject.js?v=20261201-orders111','./financeiro.js?v=20261216-platform-3025','./finance-closing.js?v=20261202-close118','./finance-losses.js?v=20261201-fix106','./employee-statements.js?v=20261201-brand108','./controladoria-viva.css?v=20261201-ctrl103','./vendor/jsqr.js?v=1.4.0','./financeiro-leitor-nfce.js?v=20261205-photo143','./platform-sales.js?v=20261216-platform-3025','./asset-registry.js?v=20261122-monthly-payment2','./finance-reports.js?v=20261122-month-current83','./rent-recurring.js?v=20261122-1','./conta-cliente-recebimentos.js?v=20261201-fiado112','./customer-accounts.js?v=20261201-fiado112','./financeiro.css?v=20261122-month-current83','./operations-recovery.js?v=1','./manifest.webmanifest?v=20261201-blue114','./devedores.js?v=20261201-fiado112','./convenios-receber.js?v=20261119-1','./icon.svg','./icons/icon-192.png?v=20261201-brand108','./icons/icon-512.png?v=20261201-brand108','./icons/icon-maskable-512.png?v=20261201-brand108','./icons/apple-touch-icon.png?v=20261201-brand108','./seasonal-production-report.js?v=20261119-1','./seasonal-pcp-workflow.js?v=20261119-1','./seasonal-ingredients-planning.js?v=20261119-1','./daily-ops-pulse.js?v=20261215-cmv-stable3','./executive-bi.css?v=20261215-cmv-premium2','./central-viva.css?v=20261130-fast98','./sales-margin-insights.js?v=20261201-fix106','./partner-store-directory.js?v=20261121-1','./seasonal-management.js?v=20261217-bonificacao-custo157','./seasonal-workspace.js?v=20261201-draw110','./seasonal-draw.js?v=20261221-resultado-bloqueado','./seasonal-draw.css?v=20261206-santa146','./seasonal-workspace.css?v=20261119-1','./workspace-modules.js?v=20261201-credit107','./workspace-modules.css?v=20261119-1','./home-card-images-admin.js?v=20261119-1'];
// Pré-cache mínimo; os demais arquivos públicos entram no cache sob demanda.
// O HTML permanece network-first e o conteúdo autenticado não é armazenado.
const allowedShell=new Set(SHELL.map(p=>new URL(p,self.registration.scope).href));
const essentials=SHELL.filter(p=>p==='./'||p==='./index.html'||p.startsWith('./app.js?')||p.startsWith('./thermal-orders.js?')||p.startsWith('./styles.css?')||p.startsWith('./central-viva.css?')||p.startsWith('./controladoria-viva.css?')||p.startsWith('./central-premium.')||p==='./icons/icon-192.png?v=20261201-brand108');
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);let next=0;
  async function worker(){while(next<essentials.length){const path=essentials[next++];try{const req=new Request(new URL(path,self.registration.scope),{cache:'reload'}),res=await fetch(req);if(res.ok)await cache.put(req,res);}catch(_){}}}
  await Promise.all([worker(),worker(),worker()]);await self.skipWaiting();
 })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('caseirinho-insights-app-shell-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if(request.method !== 'GET') return;
  const url = new URL(request.url);
  if(url.origin!==self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  if(/\/(?:api|auth|admin)\//i.test(url.pathname)) return;

  if(request.mode === 'navigate') {
    event.respondWith(fetch(request, {cache:'no-store'}).catch(async () =>
      (await caches.match(new URL('./index.html', self.registration.scope).href)) ||
      new Response('Sem conexão. Reconecte para acessar os dados do Caseirinho.', {status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})
    ));
    return;
  }
  // Cache-first EXCLUSIVAMENTE para ativos públicos versionados presentes no shell.
  // Cada alteração de JS/CSS deve alterar sua versão no HTML e na lista SHELL.
  // URLs não versionadas permanecem network-first para não reter conteúdo antigo.
  if(allowedShell.has(url.href)&&/\.(?:js|css|svg|png|webmanifest)$/.test(url.pathname)) {
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      if(url.searchParams.has('v')){const hit=await cache.match(request);if(hit)return hit;}
      try{
        const response=await fetch(request,{cache:'no-cache'});
        if(response.ok)await cache.put(request,response.clone());
        return response;
      }catch(_){return(await cache.match(request))||Response.error();}
    })());
  }
});
