// Handelingen: alles wat je buiten een gevecht met je spullen doet. Puur (geen beeld, geen
// netwerk), zodat het spel en de server precies hetzelfde doen:
//   spel    kern/handel.js voert de handeling meteen uit en stuurt hem dan naar de server
//   server  worker/index.js (POST /api/handeling) voert hem uit op het grootboek
//
//   handel(save, soort, args) → wat het opleverde (prijs …), of gooit Nee met de reden
//
//   koop      { basis, gebied }     kopen bij de smid of kleermaakster (en meteen aantrekken)
//   verkoop   { uid }
//   verf      { uid, veld, waarde } een kleur of patroon (gratis)
//   draag     { slot, ref }         aantrekken: een uid uit je inventaris, of "niks" (LEEG)
//             (kopen en aantrekken alleen als je skills hoog genoeg zijn voor de eis van het item)
//   moves     { gekozen: [ids] }    welke geleerde moves je meeneemt (hoogstens MAX_GEKOZEN)
//
// Een nieuwe handeling = een functie in HANDELINGEN; controleer alles wat de speler meestuurt.
import { ITEM, VERF } from "../data/items.js";
import { REGELS } from "../data/gevechten.js";
import { geef, verkoop, kanVerkopen, isLeeg, heeft, STANDAARD_VERF } from "./inventaris.js";
import { PATTERNS } from "./kleuren.js";
import { vulMoves, MAX_GEKOZEN } from "./moves.js";
import { eisMist } from "./skills.js";

export class Nee extends Error {}
const nee = (tekst) => { throw new Nee(tekst); };
// uitrusting met een eis (ITEMS: eis: { verdediging: 10 }): pas vanaf dat level (spel/skills.js)
const eisOk = (save, it) => { const m = eisMist(save, it?.eis); if (m.length) nee(`Daarvoor heb je ${m.map((x) => `${x.naam} ${x.nodig}`).join(" en ")} nodig.`); };
const exemplaarVan = (save, uid) => save.inventaris.find((x) => x.uid === uid) ?? nee("Dat heb je niet.");

// een save zonder voortgang (nieuw of half) is gewoon dicht
const isOpen = (save, gebied) => { try { return Object.hasOwn(REGELS, gebied) && !!REGELS[gebied].open(save); } catch { return false; } };

export const HANDELINGEN = {
  koop(save, { basis, gebied }) {
    const it = ITEM[basis];
    if (!it?.winkel || it.buit || !(it.prijs > 0)) nee("Dat is niet te koop.");
    if (!isOpen(save, gebied)) nee("Daar kun je nog niet komen.");
    if (!it.waar.includes(gebied) && !heeft(save, basis)) nee("Dat verkopen ze hier niet.");
    eisOk(save, it);
    if (save.goud < it.prijs) nee("Te duur.");
    save.goud -= it.prijs;
    save.aan[it.slot] = geef(save, basis).uid;
    return { prijs: it.prijs };
  },
  verkoop(save, { uid }) {
    const x = exemplaarVan(save, uid);
    if (!kanVerkopen(x)) nee("Dat kun je niet verkopen.");
    return { prijs: verkoop(save, uid) };
  },
  verf(save, { uid, veld, waarde }) {
    const x = exemplaarVan(save, uid), soort = ITEM[x.basis]?.kleur;
    if (!soort || !Object.hasOwn(STANDAARD_VERF[soort], veld)) nee("Dat kun je niet verven.");
    if (!(veld === "patroon" ? PATTERNS : VERF).includes(waarde)) nee("Die kleur hebben ze niet.");
    x.verf = { ...STANDAARD_VERF[soort], ...x.verf, [veld]: waarde };
    return {};
  },
  draag(save, { slot, ref }) {
    const ok = isLeeg(ref) ? ITEM[ref]?.slot === slot : ITEM[save.inventaris.find((x) => x.uid === ref)?.basis]?.slot === slot;
    if (!ok) nee("Dat past daar niet.");
    if (!isLeeg(ref) && save.aan[slot] !== ref) eisOk(save, ITEM[save.inventaris.find((x) => x.uid === ref).basis]);
    save.aan[slot] = ref;
    return {};
  },
  moves(save, { gekozen }) {
    vulMoves(save);
    if (!Array.isArray(gekozen) || gekozen.length > MAX_GEKOZEN || new Set(gekozen).size !== gekozen.length) nee(`Kies hoogstens ${MAX_GEKOZEN} moves.`);
    if (!gekozen.every((id) => save.moves.geleerd.includes(id))) nee("Die move ken je nog niet.");
    save.moves.gekozen = [...gekozen];
    return {};
  },
};

export function handel(save, soort, args = {}) {
  if (!Object.hasOwn(HANDELINGEN, soort)) nee("Onbekende handeling.");
  return HANDELINGEN[soort](save, args && typeof args === "object" ? args : {});
}
