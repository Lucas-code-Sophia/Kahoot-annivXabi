import { readdirSync, writeFileSync, readFileSync } from "node:fs";
const assets = readdirSync("dist/assets").map((s) => "/assets/" + s);
writeFileSync(
  "dist/sw.js",
  `const cache='phare-'+${Date.now()},files=${JSON.stringify([...assets, "/toit-v1.mp3", "/fete-v1.mp3", "/alerte-v1.mp3", "/", "/192.png", "/512.png", "/manifest.webmanifest"])}
self.oninstall=e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(files)))
self.onmessage=e=>{if(e.data==='activate')self.skipWaiting()}
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('phare-')&&k!==cache).map(k=>caches.delete(k)))))
self.onfetch=e=>{const url=new URL(e.request.url)
if(url.origin!==location.origin||url.pathname.startsWith('/api'))return
const path=e.request.mode==='navigate'?'/':url.pathname
if(files.includes(path))e.respondWith(caches.open(cache).then(c=>c.match(path)).then(r=>r||fetch(e.request)))}
`,
);
for (const f of ["inter", "fredoka"])
  writeFileSync(
    "dist/" + f + "-LICENSE.txt",
    readFileSync("node_modules/@fontsource-variable/" + f + "/LICENSE"),
  );
