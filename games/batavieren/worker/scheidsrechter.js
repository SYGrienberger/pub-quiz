// De server als scheidsrechter: hij deelt elk gevecht uit (met een eigen seed), speelt het na
// afloop na met de acties van de speler en rekent zelf uit wat het oplevert. Dezelfde code als het
// spel (src/spel/ en src/data/gevechten.js), dus de uitkomst is precies dezelfde als in beeld.
//
// Wat de server zo zelf bijhoudt, staat in het grootboek (src/spel/grootboek.js): overwinningen,
// voortgang, vlaggen, geld, je spullen (en hoe heel ze zijn) en je xp. Het spel rekent hetzelfde
// uit en neemt daarna de stand van de server over.
//
// Dit bestand kent geen Durable Objects of HTTP; worker/index.js bewaart de toestand. Zo is het
// in scripts/check.js te testen.
import { bouwOpzet, soortVan, geldigeSleutel, uitkomstVan, geefOp } from "../src/data/gevechten.js";
import { speelNa } from "../src/spel/naspel.js";
import { xpVan, geefXp } from "../src/spel/skills.js";
import { GROOTBOEK, grootboekVan, metGrootboek } from "../src/spel/grootboek.js";
import { ITEM } from "../src/data/items.js";

export { GROOTBOEK, grootboekVan, metGrootboek };

export const MAX_DUUR = 2 * 3600_000;      // een gevecht dat langer open staat, telt niet meer

export class Ongeldig extends Error {}

// Een nieuw gevecht. data: de save zoals de speler hem nu heeft; boek: het grootboek. Geeft wat
// de server bewaart (lopend) en wat de speler terugkrijgt (de opzet, en wie er meedoen).
export function begin(data, boek, gebied, n, seed, nu = Date.now()) {
  if (!geldigeSleutel(gebied, n)) throw new Ongeldig("Onbekend gevecht.");
  const save = metGrootboek(data, boek);
  if (!soortVan(gebied, n).mag(save)) throw new Ongeldig("Dat gevecht heb je (volgens de server) nog niet vrijgespeeld.");
  const { opzet, bron, aan, T } = bouwOpzet(save, gebied, n, seed);
  // aan: wat je droeg; naakt: zonder uitrusting (proloog)
  return { lopend: { gebied, n, opzet, save, aan, naakt: !!T?.naakt, t: nu }, antwoord: { opzet, bron } };
}

// Het gevecht is klaar (of opgegeven): naspelen en het grootboek bijwerken.
// Geeft { boek, uitkomst, nieuw } met nieuw: de exemplaren die de speler erbij kreeg.
export function beoordeel(lopend, boek, acties, { opgegeven = false, nu = Date.now() } = {}) {
  const save = metGrootboek(lopend.save, boek);
  const voor = new Set((save.inventaris ?? []).map((x) => x.uid));
  const ai = lopend.opzet.strijders.filter((x) => x.besturing !== "speler").map((x) => x.id);
  if (opgegeven || nu - lopend.t > MAX_DUUR) {
    geefOp(save, lopend.gebied, lopend.n);
    return { boek: grootboekVan(save), uitkomst: { klaar: true, gewonnen: false, opgegeven: true }, nieuw: [] };
  }
  if (!Array.isArray(acties)) throw new Ongeldig("Geen acties.");
  const g = speelNa(lopend.opzet, acties, { ai });
  if (g.fout) throw new Ongeldig(`Dat gevecht klopt niet: ${g.fout}`);
  const uitkomst = uitkomstVan(g);
  if (!uitkomst.klaar) throw new Ongeldig("Dat gevecht is nog niet afgelopen.");
  geefXp(save, xpVan(lopend.opzet, g.log, "a"));
  soortVan(lopend.gebied, lopend.n).verwerk(save, uitkomst);
  const nieuw = (save.inventaris ?? []).filter((x) => !voor.has(x.uid));
  return { boek: grootboekVan(save), uitkomst, nieuw };
}

// Unieke items (ITEMS met uniek: true) bestaan maar één keer in de hele wereld: wie ze het
// eerst verdient, krijgt ze. worker/index.js houdt bij wie (claim); hier alleen welke het zijn.
export const uniekeIn = (nieuw) => nieuw.filter((x) => ITEM[x.basis]?.uniek).map((x) => x.basis);
