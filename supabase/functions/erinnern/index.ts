// Supabase Edge Function "erinnern": schickt fällige Erinnerungen als Web Push.
// Es wird kein Text verschickt. Den Text wählt der Service Worker auf dem Gerät.
// Einrichtung: siehe ERINNERUNGEN.md. „Verify JWT“ muss für diese Funktion ausgeschaltet sein,
// der Aufruf ist stattdessen durch das Geheimnis aus push_config geschützt.
const env = (k: string) => Deno.env.get(k) || '';
const base = env('SUPABASE_URL');
function adminKey(): string {
  try { const k = JSON.parse(env('SUPABASE_SECRET_KEYS')); const v = k.default || Object.values(k)[0]; if (v) return v as string; } catch { /* ältere Projekte */ }
  return env('SUPABASE_SERVICE_ROLE_KEY');
}
async function db(path: string, method = 'GET', body?: unknown) {
  const key = adminKey(), headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key; // alte Schlüssel sind JWTs
  const r = await fetch(base + '/rest/v1/' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(`Datenbank ${r.status}: ${t}`);
  return t ? JSON.parse(t) : null;
}
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const txt = (o: unknown) => b64(new TextEncoder().encode(JSON.stringify(o)));
const EC = { name: 'ECDSA', namedCurve: 'P-256' };

// Schlüsselpaar für Web Push beim ersten Aufruf selbst erzeugen
async function keys(c: { vapid_public: string | null; vapid_private: JsonWebKey | null }) {
  if (c.vapid_public && c.vapid_private) return c as { vapid_public: string; vapid_private: JsonWebKey };
  const p = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']) as CryptoKeyPair;
  await db('push_config?id=eq.1&vapid_public=is.null', 'PATCH', { vapid_public: b64(new Uint8Array(await crypto.subtle.exportKey('raw', p.publicKey))), vapid_private: await crypto.subtle.exportKey('jwk', p.privateKey) });
  return (await db('push_config?id=eq.1&select=vapid_public,vapid_private'))[0];
}
async function token(aud: string, jwk: JsonWebKey) {
  const k = await crypto.subtle.importKey('jwk', jwk, EC, false, ['sign']);
  const s = txt({ typ: 'JWT', alg: 'ES256' }) + '.' + txt({ aud, exp: Math.floor(Date.now() / 1000) + 3600, sub: base });
  return s + '.' + b64(new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, new TextEncoder().encode(s))));
}

Deno.serve(async (req: Request) => {
  try {
    const c = (await db('push_config?id=eq.1&select=secret,vapid_public,vapid_private'))[0];
    if (!c || req.headers.get('x-erinnern') !== c.secret) return new Response('Nicht erlaubt', { status: 403 });
    const k = await keys(c), due: string[] = await db('rpc/push_claim', 'POST', {});
    const res = await Promise.allSettled(due.map(async (e) => {
      const r = await fetch(e, { method: 'POST', headers: { TTL: '3600', Urgency: 'high', 'Content-Length': '0', Authorization: `vapid t=${await token(new URL(e).origin, k.vapid_private)}, k=${k.vapid_public}` } });
      await r.body?.cancel();
      if (r.status === 404 || r.status === 410) await db('push_subs?endpoint=eq.' + encodeURIComponent(e), 'DELETE'); // Gerät abgemeldet
      return r.status;
    }));
    const st = res.map((r) => r.status === 'fulfilled' ? r.value : 0), bad = st.filter((s) => s < 200 || s >= 300);
    if (bad.length) console.error('Nicht zugestellt:', bad.join(', '));
    return Response.json({ gesendet: st.length - bad.length, fehler: bad }, { status: bad.length ? 502 : 200 });
  } catch (e) { console.error(e); return new Response('Fehler', { status: 500 }); }
});
