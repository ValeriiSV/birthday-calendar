const CACHE = "birthday-calendar-v18-security";
const ASSETS = ["./", "./index.html", "./styles.css", "./glass.css", "./auth-ai.css", "./wow.css", "./contact-picker.css", "./studio-theme.css", "./liquid-glass.css", "./anniversary-3d.css", "./coverflow.css", "./anniversary-3d.js", "./app.js?v=16", "./moment-studio.css?v=3", "./moment-gift-luxe.webp", "./moment-reminders.js?v=1", "./firebase-config.js", "./firebase-init.js", "./ai-features.js", "./wow-features.js", "./weather.js", "./i18n.js", "./install.js", "./manifest.webmanifest", "./icon.svg", "./moment-icon-32.png", "./moment-icon-180.png", "./moment-icon-192.png", "./moment-icon-512.png", "./moment-icon-maskable-512.png"];
const STATIC=new Set(ASSETS.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("birthday-calendar-")&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=="GET"||url.origin!==self.location.origin)return;
  if(req.mode==="navigate"){
    event.respondWith(fetch(req).catch(()=>caches.match(new URL("./index.html",self.registration.scope).href)));
    return;
  }
  if(!STATIC.has(req.url))return;
  event.respondWith(fetch(req).then(response=>{if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(cache=>cache.put(req,copy)))}return response}).catch(()=>caches.match(req)));
});
self.addEventListener("notificationclick",event=>{event.notification.close();event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(windows=>windows.find(w=>w.url.startsWith(self.registration.scope))?.focus()||clients.openWindow(self.registration.scope)))});
