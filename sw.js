/* Live network first. A separate, explicitly downloaded static tourist guide is available offline. */
const SHELL = 'sfh-offline-v2';
const OFFLINE = '/pwa/sin-conexion.html';
const GUIDE = '/pwa/guia-sin-conexion.html';
const META = 'sfh-guide-meta-v1';
const MARKER = '/pwa/guide-download-status';
const PACK_PREFIX = 'sfh-guide-pack-v1-';
const LIMIT = 2 * 1024 * 1024;
const ASSETS = [
  GUIDE, '/pwa/icon-192.png',
  '/images/lugares/colegio-inmaculada-alegsa-2008.webp',
  '/images/lugares/costanera-este-bugwarp-2022.webp',
  '/images/lugares/costanera-oeste-elgurucesar-2019.webp',
  '/images/lugares/museo-constitucion-marie-tenorio-2021.webp',
  '/images/lugares/puente-colgante-titinicola-2017.webp'
];
const canonical = path => path.replace(/\.html$/, '');
async function getStatus() {
  try {
    const meta = await caches.open(META);
    const response = await meta.match(MARKER);
    if (!response) return null;
    const status = await response.json();
    if (!status.name.startsWith(PACK_PREFIX) || !(await caches.has(status.name))) return null;
    const cache = await caches.open(status.name);
    const valid = await Promise.all(ASSETS.map(path => cache.match(path)));
    return valid.every(Boolean) ? status : null;
  } catch { return null; }
}
async function saved(path) {
  const status = await getStatus();
  return status ? (await caches.open(status.name)).match(path) : undefined;
}
let downloading = null;
async function downloadPack() {
  if (downloading) return downloading;
  downloading = (async () => {
    const name = PACK_PREFIX + Date.now() + '-' + Math.random().toString(36).slice(2);
    const at = new Date().toISOString();
    const date = new Intl.DateTimeFormat('es-AR', {dateStyle:'medium',timeStyle:'short',timeZone:'America/Argentina/Buenos_Aires'}).format(new Date(at));
    const cache = await caches.open(name);
    let bytes = 0;
    try {
      for (const path of ASSETS) {
        const r = await fetch(path,{cache:'no-store',credentials:'same-origin'});
        if (!r.ok || new URL(r.url).origin !== self.location.origin) throw new Error('asset unavailable');
        const contentType = r.headers.get('content-type') || '';
        const expected = path === GUIDE ? 'text/html' : path.endsWith('.png') ? 'image/png' : 'image/webp';
        if (!contentType.includes(expected)) throw new Error('invalid asset format');
        let blob = await r.blob();
        bytes += blob.size;
        if (bytes > LIMIT) throw new Error('guide too large');
        if (path === GUIDE) {
          const html = await blob.text();
          if (!html.includes('SFH_DOWNLOAD_DATE')) throw new Error('invalid guide');
          blob = new Blob([html.replace('SFH_DOWNLOAD_DATE','Guardada el '+date+' (hora argentina).')],{type:'text/html; charset=utf-8'});
        }
        await cache.put(path,new Response(blob,{status:200,headers:{'Content-Type':contentType}}));
      }
      const status = {name,at,bytes};
      await (await caches.open(META)).put(MARKER,new Response(JSON.stringify(status),{headers:{'Content-Type':'application/json'}}));
      for (const old of await caches.keys()) if (old.startsWith(PACK_PREFIX)&&old!==name) await caches.delete(old);
      return status;
    } catch (err) { await caches.delete(name); throw err; }
  })();
  try { return await downloading; } finally { downloading = null; }
}
self.addEventListener('install', event => event.waitUntil((async () => {
  const r = await fetch(OFFLINE,{cache:'no-store'});
  if (!r.ok) throw new Error('offline page unavailable');
  await (await caches.open(SHELL)).put(OFFLINE,new Response(await r.text(),{headers:{'Content-Type':'text/html; charset=utf-8'}}));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys()) if(name.startsWith('sfh-offline-')&&name!==SHELL) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('message',event=>{
  const type=event.data?.type, port=event.ports?.[0];
  if(!port||!['SFH_GUIDE_STATUS','SFH_GUIDE_DOWNLOAD'].includes(type))return;
  event.waitUntil((async()=>{
    try {
      const status = type==='SFH_GUIDE_DOWNLOAD'?await downloadPack():await getStatus();
      port.postMessage({ok:true,status:status?{at:status.at,bytes:status.bytes}:null});
    } catch { port.postMessage({ok:false}); }
  })());
});
async function unavailable() {
  return (await caches.match(OFFLINE,{cacheName:SHELL})) || new Response('Sin conexión. Volvé a intentarlo cuando tengas internet.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
}
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin)return;
  if(req.mode==='navigate'){
    event.respondWith((async()=>{
      const path=canonical(url.pathname);
      if(path===canonical(GUIDE)){
        const copy=await saved(GUIDE);
        if(copy)return copy;
      }
      try{return await fetch(req,{cache:'no-store'});}
      catch{
        {
          const copy=await saved(GUIDE);if(copy)return copy;
        }
        return unavailable();
      }
    })());
  }else if(ASSETS.includes(url.pathname)&&url.pathname!==GUIDE){
    event.respondWith((async()=>{
      try { return await fetch(req); } catch { return (await saved(url.pathname)) || Response.error(); }
    })());
  }
});
