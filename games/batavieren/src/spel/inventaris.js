// De inventaris: wat je bezit, als losse exemplaren. Een exemplaar is één echt ding met een eigen
// staat; de soort ervan (naam, prijs, look, waarden) staat in de catalogus (data/items.js).
//
//   { uid, basis, verf?, niveau?, zeldzaam?, mods? }
//     uid       uniek in je inventaris. Het eerste exemplaar van een soort heet zoals de soort
//               ("leer"), een volgend krijgt een volgnummer ("leer~3"): basisVan(uid) werkt altijd.
//     basis     het item-id uit de catalogus
//     verf      eigen kleuren (alleen wat je kunt verven), zie STANDAARD_VERF
//     niveau    0..MAX_NIVEAU: opgewaardeerd bij de smid (later), maakt het sterker (zie waarden)
//     zeldzaam  zie ZELDZAAM (later: gevonden of uniek spul)
//     mods      [{ id, ... }] eigenschappen uit spel/mods.js (betoverd, elementen …)
//
// save.inventaris  alle exemplaren
// save.aan         per slot de uid van wat je draagt. "Niks" (geen helm, blootsvoets …) is geen
//                  exemplaar: daar staat het item-id uit de catalogus (LEEG).
// Gratis spul (prijs 0) heb je altijd: als je het verkoopt of weggooit, krijg je het terug.
import { ITEMS, ITEM } from "../data/items.js";
import { WAPENS, PANTSER } from "./regels.js";
import { MODS } from "./mods.js";

// Hoe bijzonder een exemplaar is: de kleur van de naam en hoeveel mods erop passen (voor later).
export const ZELDZAAM = {
  gewoon: { naam: "Gewoon", kleur: "#e4dcc6", mods: 0 },
  goed: { naam: "Goed", kleur: "#7fc96b", mods: 1 },
  zeldzaam: { naam: "Zeldzaam", kleur: "#5fa8e8", mods: 2 },
  legendarisch: { naam: "Legendarisch", kleur: "#e0a33a", mods: 3 },
  uniek: { naam: "Uniek", kleur: "#e8604f", mods: 3 },
};
export const MAX_NIVEAU = 5;

// Per slot het "niks": geen exemplaar, altijd beschikbaar.
export const LEEG = { wapen: "geen-wapen", schild: "geen-schild", pantser: "geen-pantser", helm: "geen-helm", armen: "geen-armen", benen: "geen-benen", boven: "bloot", schoenen: "blootsvoets", mantel: "geen-mantel", sieraad: "geen-sieraad" };
const LEEGSET = new Set(Object.values(LEEG));
export const isLeeg = (id) => LEEGSET.has(id);
export const SLOTS = ["wapen", "schild", "helm", "pantser", "armen", "benen", "boven", "onder", "schoenen", "mantel", "sieraad"];
// Wat je draagt als je iets uittrekt of verkoopt.
export const standaardVoor = (slot) => LEEG[slot] ?? ITEMS.find((i) => i.slot === slot && i.prijs === 0)?.id;
export const STANDAARD_AAN = { wapen: "framea", schild: "rond", pantser: "geen-pantser", helm: "geen-helm", armen: "geen-armen", benen: "geen-benen", boven: "tuniek", onder: "ruit", schoenen: "sandalen", mantel: "geen-mantel", sieraad: "geen-sieraad" };

// Kleuren per soort verfbaar ding (item.kleur), en hoe die heetten in de oude save.verf.
export const STANDAARD_VERF = {
  boven: { kleur: "#3f8f46", trim: "#d9b44a" },
  onder: { kleur: "#d9b44a" },
  mantel: { kleur: "#7a4a26" },
  schild: { kleur: "#3f8f46", kleur2: "#d9b44a", patroon: "half" },
};
const OUDE_VERF = { boven: ["boven", "kleur"], trim: ["boven", "trim"], onder: ["onder", "kleur"], mantel: ["mantel", "kleur"], schild: ["schild", "kleur"], schild2: ["schild", "kleur2"], patroon: ["schild", "patroon"] };

export const basisVan = (ref) => String(ref ?? "").split("~")[0];
// Een volgend exemplaar krijgt een volgnummer (save.teller), geen toeval: de server doet elke
// handeling na (spel/handelingen.js) en moet precies dezelfde uid uitkomen.
const nieuweUid = (save, basis) => {
  if (!save.inventaris.some((x) => x.uid === basis)) return basis;
  let uid; do { save.teller = (save.teller ?? 0) + 1; uid = `${basis}~${save.teller.toString(36)}`; } while (save.inventaris.some((x) => x.uid === uid));
  return uid;
};

// Een nieuw exemplaar (nog niet in je inventaris; zie geef).
export function maakExemplaar(save, basis, extra = {}) {
  const it = ITEM[basis];
  const x = { uid: nieuweUid(save, basis), basis };
  if (it.kleur) x.verf = { ...STANDAARD_VERF[it.kleur] };
  return Object.assign(x, extra);
}
// Het exemplaar bij een ref (uid). Voor "niks" en voor een los item-id dat je niet hebt (de
// winkel, tegenstanders) een tijdelijk exemplaar dat nergens bewaard wordt.
export function exemplaar(save, ref) {
  const x = save?.inventaris?.find((x) => x.uid === ref);
  if (x) return x;
  const basis = basisVan(ref); if (!ITEM[basis]) return null;
  return { uid: ref, basis, los: true, ...(ITEM[basis].kleur ? { verf: { ...STANDAARD_VERF[ITEM[basis].kleur] } } : {}) };
}
export const itemVan = (x) => ITEM[x?.basis];
// Hoe bijzonder een exemplaar is: van zichzelf (gevonden, uniek) of van zijn soort.
export const zeldzaamVan = (x) => ZELDZAAM[x?.zeldzaam ?? itemVan(x)?.zeldzaam] ?? ZELDZAAM.gewoon;
export const exemplarenVan = (save, basis) => save.inventaris.filter((x) => x.basis === basis);
export const heeft = (save, basis) => isLeeg(basis) || save.inventaris.some((x) => x.basis === basis);
export const draagt = (save, x) => save.aan[itemVan(x)?.slot] === x.uid;

export function geef(save, basis, extra) { const x = maakExemplaar(save, basis, extra); save.inventaris.push(x); return x; }
// Weg uit je inventaris (verkocht); droeg je het, dan draag je nu het standaardding.
export function neem(save, uid) {
  const i = save.inventaris.findIndex((x) => x.uid === uid); if (i < 0) return null;
  const [x] = save.inventaris.splice(i, 1), slot = ITEM[x.basis].slot;
  if (save.aan[slot] === uid) save.aan[slot] = standaardVoor(slot);
  zorgGratis(save);
  return x;
}
// Gratis spul heb je altijd.
function zorgGratis(save) {
  for (const i of ITEMS) if (i.prijs === 0 && !isLeeg(i.id) && !heeft(save, i.id)) geef(save, i.id);
}

// ---- verkopen: een derde van de prijs, minder als het beschadigd is; gratis spul is niks waard
export const kanVerkopen = (x) => !x.los && (itemVan(x)?.prijs ?? 0) > 0;
export function verkoopPrijs(x) {
  const it = itemVan(x); if (!it?.prijs) return 0;
  return Math.max(1, Math.round(it.prijs * 0.33 * (1 + (x.niveau ?? 0) * 0.25)));
}
export function verkoop(save, uid) {
  const x = save.inventaris.find((x) => x.uid === uid); if (!x || !kanVerkopen(x)) return 0;
  const prijs = verkoopPrijs(x);
  neem(save, uid); save.goud += prijs;
  return prijs;
}

// ---- de waarden van een exemplaar: catalogus + niveau + mods. Hier komen upgrades en
// betoveringen samen; de rest van het spel kijkt alleen hiernaar.
//   bonus   statbonussen      blok   schild: deel dat doorkomt
//   aanpassingen   per kenmerk (spel/kenmerken.js); een mod mag er een bij doen
//   wapen   kopie van WAPENS  pantser kopie van PANTSER (of null)   mods  de mods van het ding
export function waarden(x) {
  const it = itemVan(x); if (!it) return null;
  const w = { bonus: { ...it.bonus }, aanpassingen: [...(it.aanpassingen ?? [])], blok: it.blok, wapen: null, pantser: null, mods: x.mods ?? [] };
  if (it.slot === "wapen") { const W = WAPENS[it.look.id] ?? WAPENS.geen; w.wapen = { ...W, schade: [...W.schade], delen: { ...W.delen } }; }
  const P = it.slot !== "wapen" && PANTSER[it.look.id];
  if (P) w.pantser = { ...P, weer: { ...P.weer }, dekt: { ...P.dekt } };
  const n = Math.min(MAX_NIVEAU, x.niveau ?? 0);
  if (n) {
    if (w.wapen) w.wapen.schade = w.wapen.schade.map((v) => Math.round(v * (1 + 0.08 * n)));
    if (w.pantser) { for (const k in w.pantser.weer) w.pantser.weer[k] = Math.round(w.pantser.weer[k] * (1 + 0.08 * n) * 10) / 10}
  }
  for (const m of w.mods) MODS[m.id]?.pas?.(w, m);
  return w;
}

// ---- verf
// Het oude verf-object ({ boven, trim, onder, mantel, schild, schild2, patroon }) van wat je
// aan hebt: voor de ranglijst en voor uitrustingLook.
export function verfVan(save, aan = save.aan) {
  const v = { boven: "#3f8f46", trim: "#d9b44a", onder: "#d9b44a", mantel: "#7a4a26", schild: "#3f8f46", schild2: "#d9b44a", patroon: "half" };
  for (const ref of Object.values(aan)) {
    const x = exemplaar(save, ref), k = itemVan(x)?.kleur; if (!k || !x.verf) continue;
    for (const [oud, [cat, veld]] of Object.entries(OUDE_VERF)) if (cat === k && x.verf[veld]) v[oud] = x.verf[veld];
  }
  return v;
}

// ---- oude saves: bezit (item-ids), slijt (id → duur) en één verf voor alles → exemplaren
export function naarExemplaren(save) {
  if (save.inventaris) return save;
  save.inventaris = [];
  const oudeVerf = save.verf ?? {};
  for (const id of new Set(save.bezit ?? [])) {
    if (!ITEM[id] || isLeeg(id)) continue;
    const x = geef(save, id);
    if (x.verf) for (const [oud, [cat, veld]] of Object.entries(OUDE_VERF)) if (cat === ITEM[id].kleur && oudeVerf[oud]) x.verf[veld] = oudeVerf[oud];
  }
  delete save.bezit; delete save.slijt; delete save.verf;
  return save;
}

// De inventaris aanvullen en wat je draagt nakijken (na laden, migratie of een save van de server).
export function vulInventaris(save) {
  naarExemplaren(save);
  for (const x of save.inventaris) delete x.duur;      // slijtage bestaat niet meer: pantser is na elk gevecht weer heel
  zorgGratis(save);
  save.aan ??= { ...STANDAARD_AAN };
  for (const slot of SLOTS) {
    const ref = save.aan[slot];
    const ok = ref && (isLeeg(ref) ? ITEM[ref]?.slot === slot : save.inventaris.some((x) => x.uid === ref && ITEM[x.basis].slot === slot));
    if (!ok) save.aan[slot] = save.inventaris.find((x) => x.uid === ref)?.uid ?? STANDAARD_AAN[slot];
    if (!isLeeg(save.aan[slot]) && !save.inventaris.some((x) => x.uid === save.aan[slot])) save.aan[slot] = standaardVoor(slot);
  }
  return save;
}
