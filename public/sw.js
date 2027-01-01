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
// Erinnerungen: Der Server schickt nur ein leeres Signal. Welcher Text dazu gehört, steht auf dem Gerät.
function devGet(k) { return new Promise(res => { const r = indexedDB.open('finanzapp-device', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = () => res(null); r.onsuccess = () => { try { const q = r.result.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => { res(q.result); r.result.close(); }; q.onerror = () => res(null); } catch { res(null); } }; }); }
async function remind() {
  const s = await devGet('push') || {}, now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  const ago = x => m - (+x.t.slice(0, 2) * 60 + +x.t.slice(3)), late = [...(s.list || []), ...(s.habits || [])].filter(x => x.on && x.d.includes(now.getDay()) && ago(x) >= 0 && ago(x) <= 70);
  const min = Math.min(...late.map(ago)), day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, all = late.filter(x => ago(x) === min), open = all.filter(x => x.done !== day), hit = open.length ? open : all, test = s.test && Date.now() - s.test < 6e5 && !(min <= 1);
  const o = b => ({ body: b, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'erinnerung', renotify: true, data: { to: !test && hit[0]?.to || 'heute' } });
  if (test) return self.registration.showNotification(s.en ? 'Reminders work' : 'Erinnerungen funktionieren', o(s.en ? 'This is your test message.' : 'Das ist deine Testnachricht.'));
  const names = hit.map(x => x.text).filter(Boolean).join(' · ');
  return self.registration.showNotification(names && !open.length ? (s.en ? 'Already done: ' : 'Schon erledigt: ') + names : names || (s.en ? 'Reminder' : 'Erinnerung'), o(s.en ? 'Tap to open.' : 'Tippen zum Öffnen.'));
}
self.addEventListener('push', e => e.waitUntil(remind()));
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = new URL('./#ziele/' + (e.notification.data?.to || 'heute'), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async cs => { const c = cs[0]; if (!c) return self.clients.openWindow(url); await c.focus(); return c.navigate(url).catch(() => {}); }));
});
