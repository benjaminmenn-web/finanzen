// Service Worker: App-Dateien für schnellen Start und Offline-Ansicht zwischenspeichern.
// Daten (verschlüsselt) kommen immer direkt aus Supabase und werden nicht hier gecacht.
const C = 'finanzen-__BUILD__';
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'index.html', 'app.css', 'app.js', 'config.js', 'manifest.webmanifest', 'icon.svg', 'pdf.worker.min.mjs']))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x))))); self.clients.claim(); });
// „Teilen → Finanzen“: geteilte Belege (PDF/Bild) zwischenspeichern, die App übernimmt sie nach dem Entsperren verschlüsselt
function shareDb() { return new Promise((res, rej) => { const r = indexedDB.open('finanzapp-share', 1); r.onupgradeneeded = () => r.result.createObjectStore('files', { autoIncrement: true }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function receiveShare(req) {
  const fd = await req.formData(); const files = fd.getAll('files').filter(f => f && f.size);
  const db = await shareDb();
  await new Promise((res, rej) => { const t = db.transaction('files', 'readwrite'); for (const f of files) t.objectStore('files').add({ blob: f, name: f.name, type: f.type }); t.oncomplete = res; t.onerror = () => rej(t.error); });
  return Response.redirect('./#belege', 303);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'POST' && u.pathname.endsWith('/share-target')) { e.respondWith(receiveShare(e.request)); return; }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Netzwerk zuerst (immer aktuelle Version, am Browser-Cache vorbei geprüft), Cache als Rückfall
  e.respondWith(fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' }).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
