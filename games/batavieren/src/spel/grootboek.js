// Het grootboek: de delen van de save die de server zelf bijhoudt, omdat ze je sterker maken of
// op de ranglijst staan. De server past ze alleen aan met dezelfde code als het spel:
//   gevechten   worker/scheidsrechter.js (naspelen, beloning, xp)
//   handelingen spel/handelingen.js (kopen, verkopen, verven, aantrekken)
//   raids       worker/raid.js
// De rest van de save (naam en uiterlijk, waar je bent, wat je al zag) is van de speler zelf.
//
// Het spel past alles eerst zelf toe (dan hoef je nergens op te wachten) en neemt daarna de stand
// van de server over (kern/handel.js: neemOver). Wat je offline of met de hand verandert, telt
// dus niet: de server wint.
import { vulAan } from "./winkel.js";
import { leeg } from "./moves.js";

export const GROOTBOEK = [
  "winst", "verlies", "voortgang", "verhaal", "vlaggen", "overleven", "vrij", "duel",   // gevechten
  "goud", "inventaris", "aan", "teller", "xp", "moves",                                 // spullen, skills en moves
];

const kopie = (x) => (x === undefined ? undefined : structuredClone(x));
export const grootboekVan = (save) => Object.fromEntries(GROOTBOEK.map((k) => [k, kopie(save[k])]));
// De save van de speler, met daarover wat de server zelf weet.
export function metGrootboek(data, boek) {
  const s = vulAan(structuredClone(data));
  for (const k of GROOTBOEK) if (boek?.[k] !== undefined) s[k] = kopie(boek[k]);
  s.voortgang ??= {}; s.vlaggen ??= {}; s.vrij ??= {};
  return vulAan(s);
}
// Velden die nooit uit de save komen, ook niet de eerste keer: die geeft alleen de server.
const VAN_SERVER = { moves: leeg };
// Een grootboek van vóór een nieuw veld: één keer aanvullen uit de save (de beginstand).
export function aangevuld(boek, data) {
  if (!data) return boek;
  const s = vulAan(structuredClone(data));
  let nieuw = false;
  for (const k of GROOTBOEK) if (boek[k] === undefined && s[k] !== undefined) { boek[k] = VAN_SERVER[k] ? VAN_SERVER[k]() : kopie(s[k]); nieuw = true; }
  return nieuw;
}
