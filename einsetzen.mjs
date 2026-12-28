// Setzt die Änderungen aus der Verwaltung in die fertigen Seiten ein. Läuft bei GitHub nach jedem Speichern, siehe veroeffentlichen.yml.
// Aufruf: node einsetzen.mjs <zielordner>. Braucht nur Node, keine Pakete. Bei einem Fehler bricht es ab: Dann bleibt der Shop, wie er war.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const datum = (t) => t.split('-').reverse().join('.');
const sicher = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const istText = (x, max) => typeof x === 'string' && x.trim() !== '' && [...x].length <= max && !/\p{Cc}/u.test(x);

/** Ersetzt jedes Element mit diesem Attribut, samt allem darin. */
export function tauschen(html, attribut, neu = '') {
  const anfang = new RegExp(`<([a-z][a-z0-9]*)\\b[^<>]*\\s${attribut}(?=[\\s>])[^<>]*>`);
  for (let m; (m = anfang.exec(html));) {
    const teile = new RegExp(`<(/?)${m[1]}\\b[^<>]*>`, 'g');
    teile.lastIndex = m.index;
    let tiefe = 0, t;
    while ((t = teile.exec(html))) if (!(tiefe += t[1] ? -1 : 1)) break;
    if (!t) throw new Error(`Kein Ende gefunden: ${attribut}`);
    html = html.slice(0, m.index) + neu + html.slice(teile.lastIndex);
  }
  return html;
}

/** Nimmt nur, was die Verwaltung auch schreiben würde. Die Datei könnte jemand von Hand geändert haben. */
export function pruefen(a) {
  const falsch = (was) => { throw new Error(`aenderungen.json: ${was} stimmt nicht.`); };
  if (!a || typeof a !== 'object' || Array.isArray(a)) falsch('Der Aufbau');
  const { nr = 0, texte = {}, aus = [], meldung = null, korrekturen = [] } = a;
  if (!Number.isSafeInteger(nr) || nr < 0) falsch('nr');
  if (!texte || typeof texte !== 'object' || Object.entries(texte).some(([k, t]) => !/^[0-9a-f]{10}$/.test(k) || !istText(t, 1000))) falsch('Ein Text');
  if (!Array.isArray(aus) || aus.some((s) => !/^[a-z0-9-]+$/.test(s))) falsch('Ein Blatt');
  if (meldung !== null && !istText(meldung, 300)) falsch('Die Meldung');
  if (!Array.isArray(korrekturen) || korrekturen.some((k) => !/^\d{4}-\d\d-\d\d$/.test(k?.tag) || !istText(k.blatt, 100) || !istText(k.text, 600))) falsch('Eine Korrektur');
  return { nr, texte, aus, meldung, korrekturen };
}

export function einsetzen({ ordner = import.meta.dirname, ziel }) {
  const quelle = join(ordner, 'seiten'), datei = join(ordner, 'aenderungen.json');
  const a = pruefen(existsSync(datei) ? JSON.parse(readFileSync(datei, 'utf8')) : {});
  const daten = JSON.parse(readFileSync(join(quelle, 'verwaltung/daten.json'), 'utf8'));
  rmSync(ziel, { recursive: true, force: true }); mkdirSync(ziel, { recursive: true });
  cpSync(quelle, ziel, { recursive: true });
  const aus = a.aus.filter((s) => Object.hasOwn(daten.blaetter, s)), pause = readFileSync(join(quelle, 'schlicht/pause.html'), 'utf8');
  const korrekturen = [...a.korrekturen].sort((x, y) => (x.tag < y.tag ? 1 : x.tag > y.tag ? -1 : 0));
  for (const n of readdirSync(ziel, { recursive: true }).map(String).filter((x) => x.endsWith('.html') && !/^(?:verwaltung|schlicht)\/|^404\.html$/.test(x))) {
    let s = readFileSync(join(ziel, n), 'utf8');
    for (const slug of aus) s = tauschen(s, `data-blatt="${slug}"`);
    s = s.replace(/ data-t="([0-9a-f]{10})">([^<]*)/g, (_, id, alt) => `>${Object.hasOwn(a.texte, id) ? sicher(a.texte[id]) : alt}`);
    if (korrekturen.length) s = tauschen(s, 'data-korrekturen', `<dl class="daten">${korrekturen.map((k) => `<div><dt>${datum(k.tag)}<br>${sicher(k.blatt)}</dt><dd>${sicher(k.text)}</dd></div>`).join('')}</dl>`);
    if (a.meldung) s = s.replace(/<main\b/, () => `<p class="meldung" role="note"><span class="innen">${sicher(a.meldung)}</span></p><main`);
    writeFileSync(join(ziel, n), s);
  }
  // Ein ausgeblendetes Blatt ist wirklich weg: Die Dateien fehlen, statt der Seite steht ein kurzer Hinweis da.
  let karte = readFileSync(join(ziel, 'sitemap.xml'), 'utf8');
  for (const slug of aus) {
    writeFileSync(join(ziel, `gratis-regal/${slug}.html`), pause);
    for (const [weg, d] of Object.entries(daten.dateien)) if (d.blatt === slug) rmSync(join(ziel, weg));
    karte = karte.replace(new RegExp(`\\s*<url>\\s*<loc>[^<]*/gratis-regal/${slug}\\.html</loc>[\\s\\S]*?</url>`), '');
  }
  writeFileSync(join(ziel, 'sitemap.xml'), karte);
  // Daran sieht die Verwaltung, dass die Änderung im Shop angekommen ist.
  writeFileSync(join(ziel, 'verwaltung/stand.json'), JSON.stringify({ nr: a.nr }));
  return a;
}
if (process.argv[1] === import.meta.filename) {
  if (!process.argv[2]) throw new Error('Aufruf: node einsetzen.mjs <zielordner>');
  const a = einsetzen({ ziel: process.argv[2] });
  console.log(`Fertig, Stand ${a.nr}: ${Object.keys(a.texte).length} geänderte Texte, ${a.aus.length} Blätter ausgeblendet, ${a.korrekturen.length} Korrekturen${a.meldung ? ', eine Meldung' : ''}.`);
}
