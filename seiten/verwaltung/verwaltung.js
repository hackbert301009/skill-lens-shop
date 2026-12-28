// Oberfläche der Verwaltung. Alle Texte kommen als Text auf die Seite, nie als HTML.
import { anmelden, hatZugang, lesen, schreiben, verlauf, vergessen } from './ablage.js';
import { aendern, leer as nichtsGeaendert } from './aendern.js';

const alles = document.getElementById('alles'), ansage = document.getElementById('ansage');
let D, A = null, ort = location.hash.slice(1), seite = '/index.html', suche = '', liste = null, online = null;

function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, w] of Object.entries(attr ?? {})) {
    if (w === undefined || w === null || w === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), w); else if (k === 'value') e.value = w; else e.setAttribute(k, w === true ? '' : w);
  }
  e.append(...kinder.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const datum = (t) => t.split('-').reverse().join('.');
const zeit = (s) => new Date(s).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
const heute = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const nameVon = (weg) => (weg === '/index.html' ? 'Startseite' : D.seiten[weg] ?? weg);

let uhr;
function sag(text, schlecht = false) { ansage.textContent = text; ansage.className = schlecht ? 'da schlecht' : 'da'; clearTimeout(uhr); uhr = setTimeout(() => { ansage.className = ''; }, schlecht ? 9000 : 4000); }

/** Speichert eine Änderung und zeichnet neu. Es läuft immer nur ein Speichern. */
let laeuft = false;
async function tun(was, e, fertig, knopf) {
  if (laeuft) return sag('Einen Moment, ich speichere noch.', true);
  laeuft = true; if (knopf) knopf.disabled = true;
  try {
    const { a, notiz } = aendern(A, was, e, D);
    await schreiben(a, notiz);
    A = a; liste = null; zeichnen(); sag(fertig); warten();
  } catch (f) {
    if (f.status === 409) { await laden().catch(() => {}); sag('Auf einem anderen Gerät wurde gerade etwas geändert. Ich habe neu geladen. Mach deine Änderung bitte noch einmal.', true); }
    else { sag(f.message, true); if (f.status === 401) tor(); }
  } finally { laeuft = false; if (knopf) knopf.disabled = false; }
}

/* ---------- Ist es schon im Shop? ---------- */
const TAKT = 8000, GEDULD = 10 * 60e3;
let wecker, seit = 0;
const standHolen = async () => { try { return (await (await fetch(`stand.json?${Date.now()}`, { cache: 'no-store' })).json()).nr; } catch { return online; } };
const standZeile = () => (A.nr <= (online ?? 0)
  ? el('p', { class: 'stand', id: 'stand' }, 'Alles ist im Shop.')
  : el('p', { class: 'stand wartet', id: 'stand' }, Date.now() - seit > GEDULD
    ? ['Gespeichert, aber noch nicht im Shop. Das dauert zu lange. ', el('a', { href: `https://github.com/${D.projekt}/actions`, target: '_blank', rel: 'noopener' }, 'Bei GitHub nachsehen')]
    : 'Gespeichert. GitHub baut den Shop gerade neu. Das dauert meist ein paar Minuten.'));
function warten() {
  clearTimeout(wecker); seit = Date.now();
  const runde = async () => {
    if (!A) return;
    online = await standHolen(); document.getElementById('stand')?.replaceWith(standZeile());
    if (A && A.nr > (online ?? 0) && Date.now() - seit < 3 * GEDULD) wecker = setTimeout(runde, TAKT);
  };
  return runde();
}

/* ---------- Anmeldung ---------- */
function tor() {
  A = null; clearTimeout(wecker);
  const feld = el('input', { id: 'schluessel', type: 'password', autocomplete: 'current-password', required: true });
  const neu = `https://github.com/settings/personal-access-tokens/new?name=Skill-Lens+Shop&target_name=${D.projekt.split('/')[0]}&expires_in=366&contents=write`;
  alles.replaceChildren(el('main', { class: 'tor' }, el('p', { class: 'marke' }, 'Skill-Lens'), el('h1', {}, 'Verwaltung'),
    el('form', { onsubmit: async (e) => { e.preventDefault(); const k = e.target.querySelector('button'); k.disabled = true; try { await anmelden(D.projekt, feld.value.trim()); feld.value = ''; await laden(); } catch (f) { sag(f.message, true); } k.disabled = false; } },
      // Mit Namen und Passwortfeld bietet der Passwortmanager an, den Schlüssel zu merken. Er öffnet ihn dann mit Fingerabdruck.
      el('input', { type: 'text', name: 'username', autocomplete: 'username', value: 'Skill-Lens Shop', hidden: true }),
      el('label', { for: 'schluessel' }, 'Dein Zugangsschlüssel'), feld, el('button', { class: 'knopf' }, 'Anmelden')),
    el('details', {}, el('summary', {}, 'Noch keinen Schlüssel oder abgelaufen?'), el('ol', { class: 'schritte' },
      el('li', {}, el('a', { href: neu, target: '_blank', rel: 'noopener' }, 'Neuen Schlüssel bei GitHub anlegen')),
      el('li', {}, 'Bei „Repository access“ nur ', el('b', {}, D.projekt.split('/')[1]), ' auswählen.'),
      el('li', {}, 'Bei „Permissions“ muss „Contents: Read and write“ stehen. Mehr nicht.'),
      el('li', {}, 'Den Schlüssel hier einfügen und im Passwortmanager speichern. Schick ihn niemandem.'))),
    el('a', { href: '../index.html' }, 'Zum Shop')));
}

/* ---------- Bausteine ---------- */
const kasten = (titel, ...k) => el('section', { class: 'kasten' }, el('h2', {}, titel), ...k);
const leer = (t) => el('p', { class: 'leer' }, t);
const sicher = (frage) => confirm(frage);
let nr = 0;
function formular(felder, knopf, ab) {
  const f = {}, k = el('button', { class: 'knopf' }, knopf);
  return el('form', { onsubmit: (e) => { e.preventDefault(); ab(Object.fromEntries(Object.entries(f).map(([n, x]) => [n, x.value])), k); } }, felder.map(([n, t, { gross, ...a }]) => {
    const id = `f${++nr}`;
    f[n] = el(gross ? 'textarea' : 'input', { id, ...(gross ? { rows: 3 } : {}), ...a });
    return [el('label', { for: id }, t), f[n]];
  }), k);
}

/* ---------- Seiten ---------- */
const ARTEN = { h1: 'Große Überschrift', h2: 'Überschrift', h3: 'Kleine Überschrift', h4: 'Frage', a: 'Link', button: 'Knopf' };
const SEITEN = {
  texte: ['Texte', () => {
    const q = suche.trim().toLowerCase(), eigen = A.texte, hat = (id) => Object.hasOwn(eigen, id);
    const treffer = Object.entries(D.texte).filter(([id, t]) => (q ? `${t.text} ${eigen[id] ?? ''}`.toLowerCase().includes(q) : seite === 'eigene' ? hat(id) : t.seiten.includes(seite)));
    const verwaist = Object.entries(eigen).filter(([id]) => !D.texte[id]);
    const eintrag = ([id, t]) => {
      const f = el('textarea', { id: `t-${id}`, rows: Math.min(6, Math.ceil(t.text.length / 60)), maxlength: 1000, value: eigen[id] ?? t.text }), jetzt = f.value;
      const k = el('button', { class: 'knopf', disabled: true, onclick: () => tun('text', { id, wert: f.value }, 'Gespeichert.', k) }, 'Speichern');
      f.addEventListener('input', () => { k.disabled = f.value.trim() === jetzt || !f.value.trim(); });
      return el('li', { class: hat(id) ? 'geaendert' : null }, el('label', { for: f.id }, ARTEN[t.art] ?? 'Satz'), f,
        t.seiten.length > 1 && el('p', { class: 'leise' }, `Steht auf ${t.seiten.length} Seiten: ${t.seiten.map(nameVon).join(', ')}`), hat(id) && el('p', { class: 'leise' }, `Vorher: ${t.text}`),
        el('div', { class: 'reihe' }, k, hat(id) && el('button', { class: 'wort', onclick: (e) => tun('text', { id, wert: null }, 'Der alte Text ist wieder da.', e.target) }, 'Alten Text zurückholen')));
    };
    const s = el('input', { id: 'suche', type: 'search', value: suche, onchange: (e) => { suche = e.target.value; zeichnen(); } });
    const w = el('select', { id: 'seite', onchange: (e) => { seite = e.target.value; suche = ''; zeichnen(); } }, Object.keys(D.seiten).filter((x) => Object.values(D.texte).some((t) => t.seiten.includes(x))).map((x) => el('option', { value: x }, nameVon(x))), el('option', { value: 'eigene' }, `Nur geänderte (${Object.keys(eigen).length})`));
    w.value = seite;
    return [
      el('p', {}, 'Ändere einen Satz und speichere ihn. Den alten Text kannst du immer zurückholen. Impressum und Datenschutz lassen sich hier mit Absicht nicht ändern.'),
      el('div', { class: 'filter' }, el('div', {}, el('label', { for: 'seite' }, 'Seite'), w), el('div', {}, el('label', { for: 'suche' }, 'Oder im ganzen Shop suchen'), s), seite !== 'eigene' && !q && el('a', { href: `..${seite}`, target: '_blank', rel: 'noopener' }, 'Seite ansehen')),
      treffer.length ? el('ul', { class: 'texte' }, treffer.map(eintrag)) : leer('Hier ist nichts.'),
      verwaist.length > 0 && kasten('Passen nicht mehr', el('p', {}, 'Der Satz davor hat sich im Shop geändert. Diese Texte sind darum nicht mehr zu sehen.'), el('ul', { class: 'liste' }, verwaist.map(([id, x]) => el('li', {}, x, el('button', { class: 'wort', onclick: (e) => tun('text', { id, wert: null }, 'Weg.', e.target) }, 'Löschen'))))),
    ];
  }],
  blaetter: ['Blätter', () => [
    el('p', {}, 'Stimmt etwas an einem Blatt nicht? Blende es aus. Nach ein paar Minuten sind Seite und Dateien nicht mehr im Shop.'),
    el('ul', { class: 'karten' }, Object.entries(D.blaetter).map(([slug, titel]) => {
      const aus = A.aus.includes(slug);
      return el('li', { class: aus ? 'geaendert' : null }, el('h2', {}, titel), el('p', {}, aus ? 'Ausgeblendet' : 'Im Regal'), el('button', { class: aus ? 'knopf' : 'knopf zwei', onclick: (e) => (aus || sicher(`„${titel}“ wirklich ausblenden?`)) && tun('blatt', { slug, an: aus }, aus ? 'Kommt wieder ins Regal.' : 'Wird ausgeblendet.', e.target) }, aus ? 'Wieder zeigen' : 'Ausblenden'));
    })),
    kasten('Korrektur aufschreiben', el('p', {}, 'Sie steht dann auf der Seite „Korrekturen“. Diese Adresse ist auf jedem Blatt gedruckt.'), formular([['tag', 'Tag', { type: 'date', value: heute(), required: true }], ['blatt', 'Welches Blatt, welche Version?', { maxlength: 100, required: true, placeholder: 'Leere Vorlage, Version 1.0' }], ['text', 'Was war falsch, was ist jetzt richtig?', { maxlength: 600, required: true, gross: true }]], 'Veröffentlichen', (d, k) => tun('korrektur', d, 'Die Korrektur ist gespeichert.', k)),
      A.korrekturen.length ? el('ul', { class: 'liste' }, A.korrekturen.map((k, stelle) => el('li', {}, el('div', {}, el('b', {}, `${datum(k.tag)}, ${k.blatt}`), el('p', {}, k.text)), el('button', { class: 'wort', onclick: (e) => sicher('Diese Korrektur löschen?') && tun('korrekturWeg', { stelle }, 'Gelöscht.', e.target) }, 'Löschen')))) : leer('Noch keine Korrekturen.')),
  ]],
  meldung: ['Meldung', () => [
    el('p', {}, 'Eine Meldung steht ganz oben auf jeder Seite. Zum Beispiel: Ich bin bis 12. Januar im Urlaub.'),
    kasten(A.meldung ? 'Diese Meldung ist eingestellt' : 'Gerade gibt es keine Meldung', formular([['text', 'Text', { maxlength: 300, required: true, gross: true, value: A.meldung ?? '' }]], A.meldung ? 'Ändern' : 'Anzeigen', (d, k) => tun('meldung', d, 'Die Meldung ist gespeichert.', k)), A.meldung && el('button', { class: 'wort', onclick: (e) => tun('meldung', { text: null }, 'Die Meldung kommt weg.', e.target) }, 'Meldung wegnehmen')),
  ]],
  verlauf: ['Verlauf', () => {
    if (!liste) { verlauf().then((l) => { liste = l; if (A && ort === 'verlauf') zeichnen(); }).catch((f) => { sag(f.message, true); if (f.status === 401) tor(); }); return [leer('Ich hole die Liste.')]; }
    return [
      el('p', {}, 'Hier steht jede Änderung. Ging etwas schief? Hol einen früheren Stand zurück. Das gilt dann für alle Texte, Blätter, Korrekturen und die Meldung zusammen.'),
      kasten('Letzte Änderungen', liste.length ? el('ul', { class: 'liste' }, liste.map((c, i) => el('li', {}, el('div', {}, el('b', {}, c.was), el('p', { class: 'leise' }, i ? zeit(c.wann) : `${zeit(c.wann)}, jetziger Stand`)), i > 0 && el('button', { class: 'wort', onclick: async (e) => {
        if (!sicher(`Alles so machen wie am ${zeit(c.wann)}?`)) return;
        try { await tun('zurueck', { alt: await lesen(c.id), wann: zeit(c.wann) }, 'Der frühere Stand ist gespeichert.', e.target); } catch (f) { sag(f.message, true); }
      } }, 'Zurückholen')))) : leer('Noch nichts geändert.')),
      kasten('Gut zu wissen', el('p', {}, 'Das Projekt bei GitHub ist öffentlich. Andere können dort auch alte Texte lesen. Schreib darum nirgends etwas Privates hinein.'), el('a', { href: `https://github.com/${D.projekt}/commits/main`, target: '_blank', rel: 'noopener' }, 'Alles bei GitHub ansehen')),
    ];
  }],
};
function zeichnen() {
  if (!Object.hasOwn(SEITEN, ort)) ort = 'texte';
  const [titel, bauen] = SEITEN[ort];
  document.title = `${titel}, Verwaltung Skill-Lens`;
  alles.replaceChildren(
    el('header', {}, el('div', {}, el('a', { class: 'marke', href: '#texte' }, 'Skill-Lens ', el('span', {}, 'Verwaltung')), el('div', { class: 'reihe' }, el('a', { href: '../index.html', target: '_blank', rel: 'noopener' }, 'Shop ansehen'), el('button', { class: 'wort', onclick: () => { vergessen(); tor(); sag('Abgemeldet.'); } }, 'Abmelden'))),
      el('nav', { 'aria-label': 'Verwaltung' }, el('ul', {}, Object.entries(SEITEN).map(([k, [t]]) => el('li', {}, el('a', { href: `#${k}`, 'aria-current': k === ort ? 'page' : null }, t)))))),
    el('main', { tabindex: '-1' }, el('h1', {}, titel), standZeile(), bauen()));
}
async function laden() { A = { ...nichtsGeaendert(), ...(await lesen()) }; liste = null; online = await standHolen(); zeichnen(); if (A.nr > (online ?? 0)) warten(); }
addEventListener('hashchange', () => { ort = location.hash.slice(1); if (A) { zeichnen(); scrollTo(0, 0); document.querySelector('main').focus(); } });

// In einer fremden Seite eingebettet zeigt sich die Verwaltung nicht.
if (window.top !== window.self) alles.textContent = 'Bitte direkt öffnen.';
else {
  D = await (await fetch('daten.json', { cache: 'no-store' })).json();
  if (hatZugang()) await anmelden(D.projekt).then(laden).catch((f) => { tor(); sag(f.message, true); }); else tor();
}
