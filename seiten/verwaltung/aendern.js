// Was sich ändern lässt. Reine Rechnung ohne Netz und ohne Seite, darum leicht zu prüfen.
const satz = (x, max, was = 'Der Text') => {
  const s = String(x ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\p{Cc}/gu, '').trim();
  if (!s) throw new Error(`${was} ist leer.`);
  if ([...s].length > max) throw new Error(`${was} ist zu lang. Erlaubt sind ${max} Zeichen.`);
  return s;
};
export const leer = () => ({ nr: 0, texte: {}, aus: [], meldung: null, korrekturen: [] });
const TUN = {
  text(a, { id, wert }, d) {
    if (wert === null) { delete a.texte[id]; return 'Text zurückgeholt'; }
    if (!Object.hasOwn(d.texte, id)) throw new Error('Diesen Satz gibt es nicht mehr.');
    const neu = satz(wert, 1000);
    if (neu === d.texte[id].text) delete a.texte[id]; else a.texte[id] = neu;
    return 'Text geändert';
  },
  blatt(a, { slug, an }, d) {
    if (!Object.hasOwn(d.blaetter, slug)) throw new Error('Dieses Blatt gibt es nicht.');
    a.aus = a.aus.filter((s) => s !== slug); if (!an) a.aus.push(slug);
    return `Blatt ${an ? 'wieder da' : 'ausgeblendet'}: ${d.blaetter[slug]}`;
  },
  meldung(a, { text }) { a.meldung = text === null ? null : satz(text, 300, 'Die Meldung'); return text === null ? 'Meldung weggenommen' : 'Meldung geändert'; },
  korrektur(a, { tag, blatt, text }) {
    if (!/^\d{4}-\d\d-\d\d$/.test(tag)) throw new Error('Der Tag fehlt.');
    a.korrekturen.push({ tag, blatt: satz(blatt, 100, 'Der Name vom Blatt'), text: satz(text, 600) }); return 'Korrektur aufgeschrieben';
  },
  korrekturWeg(a, { stelle }) { a.korrekturen.splice(stelle, 1); return 'Korrektur gelöscht'; },
  /** Holt einen früheren Stand als neue Änderung zurück. So geht auch dieser Schritt wieder rückgängig. */
  zurueck(a, { alt, wann }) { const { nr } = a; Object.assign(a, leer(), structuredClone(alt), { nr }); return `Stand vom ${wann} zurückgeholt`; },
};
/** Gibt den neuen Stand und einen kurzen Satz für die Liste bei GitHub zurück. Der alte Stand bleibt unverändert. */
export function aendern(alt, was, e, daten) {
  const a = { ...leer(), ...structuredClone(alt) };
  const notiz = TUN[was](a, e, daten);
  a.nr++;
  return { a, notiz };
}
