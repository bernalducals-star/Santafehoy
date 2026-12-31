/* Shared install and footer behavior; no tracking, no push notifications. */
(() => {
  'use strict';
  function updateYear() {
    const year = new Intl.DateTimeFormat('es-AR', { year:'numeric', timeZone:'America/Argentina/Buenos_Aires' }).format(new Date());
    document.querySelectorAll('[data-sfh-year]').forEach(el => { el.textContent = year; });
  }
  updateYear();
  window.addEventListener('pageshow', updateYear);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) updateYear(); });
  if (document.querySelector('[data-sfh-year]')) window.setInterval(updateYear, 60000);

  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      // The regular website stays fully usable if installation isn't supported.
    });
  }
  const button = document.getElementById('sfh-install-button');
  const help = document.getElementById('sfh-install-help');
  if (!button || !help) return;
  const media = window.matchMedia('(display-mode: standalone)');
  let deferred = null;
  let installed = false;
  function sync() {
    const inApp = installed || media.matches || navigator.standalone === true;
    button.hidden = inApp;
    if (inApp) {
      help.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    }
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferred = event;
    sync();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    sync();
  });
  if (media.addEventListener) media.addEventListener('change', sync);
  else if (media.addListener) media.addListener(sync);
  function showHelp() {
    help.hidden = !help.hidden;
    button.setAttribute('aria-expanded', String(!help.hidden));
  }
  button.addEventListener('click', async () => {
    if (!deferred) return showHelp();
    const prompt = deferred;
    deferred = null;
    button.disabled = true;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice && choice.outcome === 'accepted') { installed = true; sync(); }
    } catch { showHelp(); }
    finally { button.disabled = false; }
  });
  sync();
})();

/* Opt-in offline guide. Never cache live event/weather/price data. */
(() => {
  const box=document.getElementById('sfh-guide-box');
  if(!box||!('serviceWorker' in navigator)||!window.isSecureContext||!('MessageChannel' in window))return;
  const button=document.getElementById('sfh-guide-download'),open=document.getElementById('sfh-guide-open'),status=document.getElementById('sfh-guide-status'),retry=document.getElementById('sfh-guide-retry');
  let saved=false, busy=false, stale=false, savedText="";
  const fmt = at => new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Argentina/Buenos_Aires'}).format(new Date(at));
  async function request(type, timeout=10000){
    const worker=await Promise.race([navigator.serviceWorker.ready.then(reg=>reg.active),new Promise((_,reject)=>setTimeout(()=>reject(new Error('No worker')),timeout))]);
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const timer=setTimeout(()=>{channel.port1.close();reject(new Error('No response'));},timeout);
      channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();event.data.ok?resolve(event.data.status):reject(new Error('Download failed'));};
      worker.postMessage({type},[channel.port2]);
    });
  }
  function render(copy){
    saved=Boolean(copy);
    open.hidden=!saved;
    button.textContent=saved?'↻ Actualizar guía guardada':'↓ Guardar guía sin conexión';
    if(copy){savedText='Guía guardada el '+fmt(copy.at)+' · '+Math.ceil(copy.bytes/1024)+' KB. La agenda, el clima, mapas externos y WhatsApp necesitan internet.';status.textContent=savedText;}
    else status.textContent='Menos de 2 MB. La agenda, el clima, mapas externos y WhatsApp necesitan internet.';
    sync();
  }
  async function check(){try{render(await request('SFH_GUIDE_STATUS'));}catch{
    // An already-open previous worker may not support this message yet.
    status.textContent='Si no podés guardar la guía, actualizá la página e intentá nuevamente.';
  }}
  function sync(){
    if(!navigator.onLine) stale=true;
    if(stale)document.documentElement.classList.add('sfh-offline-page');
    else document.documentElement.classList.remove('sfh-offline-page');
    retry.hidden=!stale||!navigator.onLine;
    button.disabled=busy||!navigator.onLine;
    if(!navigator.onLine&&saved&&!busy)status.textContent='Sin conexión. '+savedText;
    if(!navigator.onLine&&!saved&&!busy)status.textContent='Sin conexión. No tenés una guía guardada todavía. Conectate a internet para descargarla.';
    if(stale&&navigator.onLine)status.textContent='Conexión recuperada. Volvé a la web en vivo para consultar información actualizada.';
  }
  box.hidden=false;
  button.addEventListener('click',async()=>{
    if(busy||!navigator.onLine)return;
    busy=true;sync();status.textContent='Guardando la guía y las fotos…';
    try{render(await request('SFH_GUIDE_DOWNLOAD',90000));}
    catch{status.textContent=saved?'No se pudo actualizar. Conservamos la guía anterior.':'No se pudo guardar la guía. Revisá tu conexión y volvé a intentar.';}
    finally{busy=false;sync();}
  });
  window.addEventListener('offline',sync);window.addEventListener('online',sync);
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!busy)check();});
  sync();check();
})();
