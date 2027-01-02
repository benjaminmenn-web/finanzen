// Ordnet frei eingetippte Zeiträume („Januar 2027“, „März und April 2027“, „Frühjahr 2027“, „Q2 2027“) nach der Zeit.
const MONTHS = [/\b(jan)/, /\b(feb)/, /\b(mär|maer|mar)/, /\b(apr)/, /\b(mai|may)\b/, /\b(jun)/, /\b(jul)/, /\b(aug)/, /\b(sep)/, /\b(okt|oct)/, /\b(nov)/, /\b(dez|dec)/];
const SEASONS = [[/frühjahr|frühling|spring/, 2, 4], [/sommer|summer/, 5, 7], [/herbst|autumn/, 8, 10], [/winter/, 11, 13]];
// → [erster, letzter Monat] fortlaufend gezählt (Jahr * 12 + Monat) oder null. Ohne Jahr gilt das laufende oder nächste Mal.
export function span(text, now = new Date()) {
  const s = String(text || '').toLowerCase(), cur = now.getFullYear() * 12 + now.getMonth(), year = +(s.match(/\b(20\d\d)\b/)?.[1] || 0);
  const ms = MONTHS.flatMap((r, i) => r.test(s) ? [i] : []), se = SEASONS.find(([r]) => r.test(s)), q = +(s.match(/\bq([1-4])\b/)?.[1] || s.match(/\b([1-4])\. ?quartal/)?.[1] || 0);
  let a, b;
  if (ms.length) { a = ms[0]; b = ms[ms.length - 1]; } else if (q) { a = q * 3 - 3; b = q * 3 - 1; } else if (se) { a = se[1]; b = se[2]; } else if (year) { a = 0; b = 11; } else return null;
  let y = year || now.getFullYear() - 1; if (!year) while (y * 12 + b < cur) y++;
  return [y * 12 + a, y * 12 + b];
}
// Reihenfolge: aktueller Monat und danach, dann ohne Datum, dann Vergangenes (neuestes zuerst), zuletzt Erledigtes ohne Datum
export function sortPeriods(groups, allDone = () => false, now = new Date()) {
  const cur = now.getFullYear() * 12 + now.getMonth();
  const key = g => { const p = span(g, now); return !p ? [allDone(g) ? 3 : 1, 0, 0] : p[1] >= cur ? [0, p[1], p[0]] : [2, -p[1], -p[0]]; };
  return groups.map((g, i) => [g, key(g), i]).sort((a, b) => a[1][0] - b[1][0] || a[1][1] - b[1][1] || a[1][2] - b[1][2] || a[2] - b[2]).map(x => x[0]);
}
