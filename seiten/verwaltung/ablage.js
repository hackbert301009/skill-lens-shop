// Liest und schreibt die eine Datei mit den Änderungen bei GitHub. Der Schlüssel geht nur an api.github.com.
const DATEI = 'aenderungen.json', MERK = 'zugang';
let schluessel = sessionStorage.getItem(MERK), projekt, sha;
export const hatZugang = () => !!schluessel;
export const vergessen = () => { schluessel = null; sha = undefined; sessionStorage.removeItem(MERK); };

const zu64 = (s) => { let r = ''; for (const b of new TextEncoder().encode(s)) r += String.fromCharCode(b); return btoa(r); };
const von64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
class Fehler extends Error { constructor(text, status) { super(text); this.status = status; } }

async function ruf(weg, daten) {
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${projekt}${weg}`, { method: daten ? 'PUT' : 'GET', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000),
      headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${schluessel}`, 'x-github-api-version': '2022-11-28' }, body: daten && JSON.stringify(daten) });
  } catch { throw new Fehler(daten ? 'Keine Antwort von GitHub. Lade die Seite neu und sieh nach, ob es gespeichert ist.' : 'Keine Verbindung zu GitHub.'); }
  if (r.status === 401) { vergessen(); throw new Fehler('GitHub nimmt den Schlüssel nicht an. Vielleicht ist er abgelaufen.', 401); }
  if (r.status === 409 || r.status === 422) throw new Fehler('konflikt', 409);
  if ((r.status === 403 || r.status === 429) && r.headers.get('x-ratelimit-remaining') === '0') throw new Fehler('GitHub macht gerade Pause. Versuch es in einer Stunde noch einmal.', 429);
  if (daten && (r.status === 403 || r.status === 404)) throw new Fehler('Der Schlüssel darf hier nichts speichern. Er braucht für dieses Projekt „Contents: Read and write“.', 403);
  if (r.status === 404) return null;
  if (!r.ok) throw new Fehler(`GitHub meldet einen Fehler (${r.status}). Versuch es gleich noch einmal.`, r.status);
  return r.json();
}
export async function anmelden(name, neu) {
  projekt = name;
  if (neu) {
    // Ein alter „classic“-Schlüssel dürfte an alle Projekte. Den will diese Seite nicht haben.
    if (!/^github_pat_\w{20,}$/.test(neu)) throw new Error('Das ist kein passender Schlüssel. Er fängt mit github_pat_ an.');
    schluessel = neu;
  }
  try { if (!(await ruf(''))) throw new Error('Dieser Schlüssel gilt nicht für das Projekt vom Shop.'); } catch (f) { if (neu) vergessen(); throw f; }
  sessionStorage.setItem(MERK, schluessel);
}
export async function lesen(stand) {
  const x = await ruf(`/contents/${DATEI}${stand ? `?ref=${stand}` : '?ref=main'}`);
  if (!stand) sha = x?.sha;
  return x ? JSON.parse(von64(x.content)) : null;
}
export async function schreiben(a, notiz) {
  // Ohne diese Angabe stünde vielleicht deine private E-Mail-Adresse öffentlich an der Änderung.
  const wer = { name: 'Skill-Lens Verwaltung', email: `${projekt.split('/')[0]}@users.noreply.github.com` };
  const x = await ruf(`/contents/${DATEI}`, { message: notiz, content: zu64(`${JSON.stringify(a, null, 2)}\n`), branch: 'main', ...(sha ? { sha } : {}), author: wer, committer: wer });
  sha = x.content.sha;
}
export const verlauf = async () => ((await ruf(`/commits?path=${DATEI}&sha=main&per_page=30`)) ?? []).map((c) => ({ id: c.sha, wann: c.commit.committer.date, was: c.commit.message.split('\n')[0] }));
