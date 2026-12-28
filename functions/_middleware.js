const publicPaths=new Set(["/","/index.html","/styles.css","/glass.css","/auth-ai.css","/wow.css","/contact-picker.css","/studio-theme.css","/liquid-glass.css","/anniversary-3d.css","/coverflow.css","/anniversary-3d.js","/app.js","/moment-studio.css","/moment-gift-luxe.webp","/moment-reminders.js","/firebase-config.js","/firebase-init.js","/ai-features.js","/wow-features.js","/weather.js","/i18n.js","/install.js","/manifest.webmanifest","/icon.svg","/moment-icon-32.png","/moment-icon-180.png","/moment-icon-192.png","/moment-icon-512.png","/moment-icon-maskable-512.png","/sw.js"]);
const security={
 "X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer",
 "Strict-Transport-Security":"max-age=31536000","Permissions-Policy":"camera=(self), geolocation=(self), microphone=(), payment=()",
 "Content-Security-Policy":"default-src 'self'; script-src 'self' https://www.gstatic.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://*.googleapis.com https://*.firebaseapp.com https://*.firebaseio.com wss://*.firebaseio.com https://api.bigdatacloud.net https://api.open-meteo.com; frame-src https://*.firebaseapp.com; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'"
};
export async function onRequest({request,next}){
 const url=new URL(request.url),path=url.pathname;
 if(!publicPaths.has(path)&&!["/api/assistant","/api/generate-image","/api/gift-advice"].includes(path))return new Response("Not found",{status:404,headers:security});
 const upstream=await next(),response=new Response(upstream.body,upstream);
 for(const [name,value] of Object.entries(security))response.headers.set(name,value);
 return response;
}
