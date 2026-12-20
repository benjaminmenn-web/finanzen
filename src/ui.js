// Kleine UI-Helfer: Escaping, Formatierung, Dialoge, Meldungen, Kontoauswahl.
export const h = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const nf0 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
export const eur = (x, round) => (round ? nf0 : nf).format(x || 0).replace('-', '−');
export const num2 = x => (x || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const parseNum = s => { s = String(s ?? '').trim().replace(/\s|€/g, ''); if (!s) return 0; if (/,/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); const n = Number(s); return isNaN(n) ? NaN : Math.round(n * 100) / 100; };
export const dDE = d => d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : '';
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
export const monDE = (m, long) => long ? new Date(m + '-15').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }) : MON[+m.slice(5) - 1] + ' ' + m.slice(2, 4);
export const cls = x => x < -0.004 ? 'neg' : x > 0.004 ? 'pos' : '';
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function toast(msg, kind = '') {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, kind === 'err' ? 6000 : 3000);
}

// Modaler Dialog. html = Inhalt; gibt das <dialog>-Element zurück. close() schließt.
export function modal(html, { wide = false, onClose } = {}) {
  const d = document.createElement('dialog'); d.className = wide ? 'wide' : '';
  d.innerHTML = `<button class="x" aria-label="Schließen" data-close>×</button>${html}`;
  document.body.appendChild(d);
  d.addEventListener('click', e => { if (e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => { d.remove(); onClose && onClose(); });
  d.showModal();
  // Suchfeld nicht automatisch fokussieren – sonst springt am Handy sofort die Tastatur auf
  const fa = document.activeElement; if (fa?.classList?.contains('pickq') || (fa?.matches?.('input,textarea') && !fa.autofocus && matchMedia('(pointer:coarse)').matches)) fa.blur();
  return d;
}
export function confirmBox(text, { ok = 'OK', danger = false } = {}) {
  return new Promise(res => {
    let v = false;
    const d = modal(`<p class="lead">${h(text)}</p><div class="row end"><button data-close>Abbrechen</button><button class="${danger ? 'danger' : 'primary'}" id="cbok">${h(ok)}</button></div>`, { onClose: () => res(v) });
    $('#cbok', d).onclick = () => { v = true; d.close(); };
  });
}
export function progressBox(title) {
  const d = modal(`<h2>${h(title)}</h2><div class="bar big"><i style="width:0%"></i></div><p class="muted" id="pmsg"> </p>`);
  d.querySelector('.x').remove(); d.addEventListener('cancel', e => e.preventDefault());
  return {
    set(p, msg) { $('i', d).style.width = Math.round(p * 100) + '%'; if (msg != null) $('#pmsg', d).textContent = msg; },
    close() { d.close(); }
  };
}

// Kontoauswahl (native select mit Gruppen nach Klasse/Kategorie)
export function accOptions(model, selected, { filter = () => true, empty = '— Konto wählen —', includeInactive = false } = {}) {
  const groups = new Map();
  for (const a of model.meta.accounts) {
    if ((a.inactive && !includeInactive && a.id !== selected) || !filter(a)) continue;
    const cat = model.catMap().get(a.cat); const cl = model.meta.classes.find(c => c.id === cat?.cls);
    const g = (cl?.name || '') + ' · ' + (cat?.name || '');
    if (!groups.has(g)) groups.set(g, { order: (cat?.cls ?? 9) * 1000 + (cat?.id ?? 0), list: [] });
    groups.get(g).list.push(a);
  }
  const clsOrder = { 2: 0, 4: 1, 1: 2, 3: 3, 7: 4, 5: 5, 8: 6, 6: 7 };
  return `<option value="">${h(empty)}</option>` + [...groups].sort((a, b) => (clsOrder[Math.floor(a[1].order / 1000)] - clsOrder[Math.floor(b[1].order / 1000)]) || a[0].localeCompare(b[0], 'de'))
    .map(([g, { list }]) => `<optgroup label="${h(g)}">${list.sort((a, b) => a.name.localeCompare(b.name, 'de')).map(a => `<option value="${a.id}"${a.id === selected ? ' selected' : ''}>${h(a.name)}${a.inactive ? ' (inaktiv)' : ''}</option>`).join('')}</optgroup>`).join('');
}

// Kontoauswahl mit Suchfeld: Tippen kürzt die Liste (Konto- oder Gruppenname), bei genau einem Treffer
// wird er gleich gewählt, Enter wählt den ersten Treffer.
export const pickHtml = selectHtml => `<div class="pick"><input type="search" class="pickq" placeholder="Konto suchen …" autocomplete="off" enterkeyhint="done" aria-label="Konto suchen">${selectHtml}</div>`;
export function bindPick(root) {
  if (root._pick) return; root._pick = true;
  const choose = (sel, opt) => { if (!opt || sel.value === opt.value) return; sel.value = opt.value; sel.dispatchEvent(new Event('change', { bubbles: true })); };
  root.addEventListener('input', e => {
    const q = e.target.closest?.('.pickq'); if (!q) return;
    const sel = q.nextElementSibling; if (!sel || sel.tagName !== 'SELECT') return;
    if (sel._all == null) sel._all = sel.innerHTML;
    const cur = sel.value, term = q.value.trim().toLowerCase();
    if (!term) { sel.innerHTML = sel._all; sel.value = cur; return; }
    const tmp = document.createElement('select'); tmp.innerHTML = sel._all;
    let html = ''; const hits = [];
    for (const g of tmp.children) {
      if (g.tagName !== 'OPTGROUP') continue;
      const inGroup = g.label.toLowerCase().includes(term);
      const opts = [...g.children].filter(o => inGroup || o.textContent.toLowerCase().includes(term));
      if (opts.length) { html += `<optgroup label="${h(g.label)}">${opts.map(o => o.outerHTML).join('')}</optgroup>`; hits.push(...opts); }
    }
    sel.innerHTML = `<option value="">${hits.length ? hits.length + ' Treffer – bitte wählen' : 'Kein Treffer'}</option>` + html;
    sel.value = hits.some(o => o.value === cur) ? cur : '';
    if (hits.length === 1) choose(sel, sel.options[1]);
  });
  root.addEventListener('keydown', e => {
    const q = e.target.closest?.('.pickq'); if (!q || e.key !== 'Enter') return;
    e.preventDefault(); const sel = q.nextElementSibling;
    if (sel && !sel.value) choose(sel, [...sel.options].find(o => o.value));
  });
}

export function bars(rows, { max, fmt = eur } = {}) { // rows: [{label, value, sub?, cls?}]
  const m = max || Math.max(1, ...rows.map(r => Math.abs(r.value)));
  return `<div class="bars">${rows.map(r => `<div class="brow"><span class="bl">${h(r.label)}</span><span class="bt"><i class="${r.cls || ''}" style="width:${Math.min(100, Math.abs(r.value) / m * 100).toFixed(1)}%"></i></span><span class="bv">${fmt(r.value)}</span>${r.sub ? `<span class="bs">${r.sub}</span>` : ''}</div>`).join('')}</div>`;
}

// Säulendiagramm (SVG) für Monatswerte: series = [{name, cls, values[]}], labels[]
export function columns(labels, series, { height = 180 } = {}) {
  const n = labels.length, k = series.length;
  const max = Math.max(1, ...series.flatMap(s => s.values.map(Math.abs)));
  const W = 100 / n;
  return `<svg class="cols" viewBox="0 0 100 ${height / 3}" preserveAspectRatio="none" role="img">${labels.map((l, i) => series.map((s, j) => {
    const v = Math.abs(s.values[i] || 0), hh = v / max * (height / 3 - 2);
    return `<rect class="${s.cls}" x="${(i * W + W * 0.15 + j * W * 0.7 / k).toFixed(2)}" y="${(height / 3 - hh).toFixed(2)}" width="${(W * 0.7 / k - 0.3).toFixed(2)}" height="${hh.toFixed(2)}"><title>${h(l)} · ${h(s.name)}: ${eur(s.values[i])}</title></rect>`;
  }).join('')).join('')}</svg><div class="collabels">${labels.map(l => `<span>${h(l)}</span>`).join('')}</div>`;
}
// Linie (SVG) für Zeitreihe
export function line(points, { height = 160 } = {}) {
  if (points.length < 2) return '';
  const vs = points.map(p => p.v), min = Math.min(0, ...vs), max = Math.max(...vs), H = height / 3;
  const x = i => (i / (points.length - 1) * 100).toFixed(2), y = v => (H - 2 - (v - min) / (max - min || 1) * (H - 4)).toFixed(2);
  return `<svg class="line" viewBox="0 0 100 ${H}" preserveAspectRatio="none"><polyline points="${points.map((p, i) => x(i) + ',' + y(p.v)).join(' ')}"/>${min < 0 ? `<line class="zero" x1="0" x2="100" y1="${y(0)}" y2="${y(0)}"/>` : ''}</svg><div class="collabels sparse">${points.map((p, i) => `<span>${i % Math.ceil(points.length / 6) === 0 ? h(p.l) : ''}</span>`).join('')}</div>`;
}
