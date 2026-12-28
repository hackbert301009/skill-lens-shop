// Am Handy klappt es lange Abschnitte zu, mit data-klappen="immer" auch am großen Bildschirm. Ohne dieses Skript sind alle offen und lesbar.
(() => {
  const alle = [...document.querySelectorAll('details[data-klappen]')];
  // Wer von einem Link kommt, soll die Antwort gleich sehen.
  const zeigen = () => {
    const ziel = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    const kasten = ziel && ziel.closest('details');
    if (kasten) kasten.open = true;
    if (ziel) ziel.scrollIntoView();
  };
  const handy = matchMedia('(max-width: 47.99rem)').matches;
  const schliessen = alle.filter((d) => handy || d.dataset.klappen === 'immer');
  if (schliessen.length) {
    schliessen.forEach((d) => { d.open = false; });
    zeigen();
  }
  addEventListener('hashchange', zeigen);

  // Auf Papier steht alles.
  let zu = [];
  addEventListener('beforeprint', () => { zu = alle.filter((d) => !d.open); zu.forEach((d) => { d.open = true; }); });
  addEventListener('afterprint', () => { zu.forEach((d) => { d.open = false; }); });
})();
