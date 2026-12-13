// Optional: Belege per KI auslesen und Bankumsätze kontieren – mit eigenem Anthropic-API-Schlüssel.
// Es wird nur der jeweilige Beleg bzw. Umsatz gesendet, und nur nach ausdrücklichem Klick.
import { b64 } from './crypto.js';

async function call(settings, content, maxTokens = 1500) {
  if (!settings.aiKey) throw new Error('Kein API-Schlüssel hinterlegt (Einstellungen → KI).');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': settings.aiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: settings.aiModel || 'claude-haiku-5-5', max_tokens: maxTokens, messages: [{ role: 'user', content }] })
  });
  if (!res.ok) throw new Error('KI-Anfrage fehlgeschlagen (' + res.status + '): ' + (await res.text()).slice(0, 200));
  const j = await res.json();
  const txt = j.content.map(c => c.text || '').join('');
  const m = txt.match(/\{[\s\S]*\}/); if (!m) throw new Error('KI-Antwort ohne Ergebnis.');
  return JSON.parse(m[0]);
}

// Liest einen Beleg (Bild oder PDF) und schlägt Datum, Betrag, Händler und Aufteilung auf Ausgabenkonten vor
export async function readReceipt(settings, blob, accounts) {
  const data = b64.enc(await blob.arrayBuffer());
  const isPdf = blob.type === 'application/pdf';
  const list = accounts.map(a => `${a.id}: ${a.name}`).join('\n');
  return call(settings, [
    isPdf ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
          : { type: 'image', source: { type: 'base64', media_type: blob.type || 'image/jpeg', data } },
    { type: 'text', text: `Das ist ein Kassenbon oder eine Rechnung. Antworte NUR mit JSON:
{"date":"JJJJ-MM-TT","total":Zahl,"merchant":"Händler kurz","split":[{"acc":Konto-ID,"amount":Zahl,"why":"kurz"}]}
Ordne die Positionen diesen Ausgabenkonten zu (nur IDs aus der Liste, Summe = total; wenn unklar alles auf ein passendes Konto):
${list}` }
  ]);
}

// Kontiert offene Bankumsätze, für die es keine Regel und keine Historie gibt
export async function categorize(settings, rows, accounts) {
  const list = accounts.map(a => `${a.id}: ${a.name}`).join('\n');
  const items = rows.map((r, i) => `${i}|${r.d}|${r.amt}|${r.payee}|${r.purpose}`.slice(0, 220)).join('\n');
  const res = await call(settings, [{ type: 'text', text: `Ordne jeden Bankumsatz (Index|Datum|Betrag|Empfänger|Zweck) einem Konto aus der Liste zu. Antworte NUR mit JSON {"r":[{"i":Index,"acc":Konto-ID,"text":"kurzer Buchungstext"}]}.
Konten:
${list}
Umsätze:
${items}` }], 3000);
  return res.r || [];
}

// Ordnet unbekannte Artikelnamen Ausgabenkonten zu (nur die Artikelnamen werden gesendet)
export async function classifyItems(settings, names, accounts) {
  const list = accounts.map(a => `${a.id}: ${a.name}`).join('\n');
  const res = await call(settings, [{ type: 'text', text: `Ordne jeden Artikel von einem deutschen Kassenbon einem Ausgabenkonto zu. Antworte NUR mit JSON {"r":[{"i":Index,"acc":Konto-ID}]}.
Konten:
${list}
Artikel:
${names.map((n, i) => i + '|' + n).join('\n')}` }], 2000);
  const out = {}; for (const x of res.r || []) if (names[x.i] != null) out[names[x.i]] = +x.acc; return out;
}
