// Skills: je wordt beter in wat je doet, zoals in RuneScape. Elke skill heeft xp en een level
// (1 tot 100); wat het level oplevert, zijn gewone aanpassingen (spel/kenmerken.js).
//
// Xp verdien je in gevechten, uit wat er echt gebeurde: xpVan() speelt de actielog na en kijkt
// naar de gebeurtenissen (je raakt, je ontwijkt, je rent …). De server doet precies hetzelfde
// (worker/scheidsrechter.js, worker/raid.js), dus xp is niet te vervalsen.
//
// Het grinden (zie ook de README, Skills en kenmerken):
//   - De kromme (XP_VOOR) verdubbelt elke 10 levels: level 10 haal je in het woud, level 20 rond
//     de stad, level 70 pas in het tiende gebied, en op level 89 ben je pas halverwege level 100.
//   - Xp hangt af van de schade die je doet en opvangt, dus sterkere tegenstanders in latere
//     gebieden geven vanzelf meer xp per gevecht.
//   - Elk level levert iets kleins op (aanpassingen), en op 25, 50, 75 en 100 een MIJLPAAL:
//     iets extra's dat je ziet aankomen in het kamp.
//   - Uitrusting kan een EIS hebben (ITEMS: eis: { verdediging: 15 }): pas dan mag je het kopen of
//     aantrekken (spel/handelingen.js).
//   - Hoe je vecht, bepaalt wat je traint: snelle aanvallen → aanval, zware → kracht, normaal → allebei
//     een beetje; blokken → verdediging, je wapenvaardigheden → wapenkunst, schoppen en blote
//     handen → vechtkunst. Gezondheid groeit altijd een beetje mee.
//
//   SKILLS[id] = { naam, icoon, groep, tekst, xp (waar komt het vandaan), aanpassingen(level) → [...],
//                  mijlpalen: { level: [aanpassingen] }, later? (tekst: nog niet te trainen) }
//   xp per gebeurtenis: XP_REGELS hieronder. Een nieuwe skill = een regel in SKILLS en regels in
//   XP_REGELS. De skills met `later` (afstand, bezwering, temmen, leiderschap) staan al klaar voor
//   bogen en slingers, spreuken, dieren en bondgenoten: geef ze regels als die er zijn en haal
//   `later` weg.
//
// save.xp = { kracht: 1234, …, _v: 2 }   (_v: welke kromme; zie migreerXp)
import { maakGevecht, doe, aanZet } from "./strijd.js";
import { VAARDIGHEDEN } from "./vaardigheden.js";

export const MAX_LEVEL = 100;
const per = (L, n) => Math.floor((L - 1) / n);
const r3 = (x) => Math.round(x * 1000) / 1000;

export const GROEPEN = { strijd: "Strijd", lijf: "Lijf en adem", kunst: "Kunsten", later: "Komt later" };
export const SKILLS = {
  aanval: { naam: "Aanval", icoon: "zwaard", groep: "strijd",
    tekst: "Vaker raak met je aanvallen.", xp: "snelle (en normale) aanvallen die raak zijn",
    aanpassingen: (L) => [{ kenmerk: "aanval", kans: r3((L - 1) * 0.0015) }],
    mijlpalen: { 25: [{ kenmerk: "snel", kans: 0.03 }], 50: [{ kenmerk: "aanval", schade: 1.04 }], 75: [{ kenmerk: "zwaar", kans: 0.04 }], 100: [{ kenmerk: "aanval", schade: 1.06 }] } },
  kracht: { naam: "Kracht", icoon: "vuist", groep: "strijd",
    tekst: "Harder slaan.", xp: "zware (en normale) aanvallen die raak zijn",
    aanpassingen: (L) => [{ stat: "kracht", plus: per(L, 4) }],
    mijlpalen: { 25: [{ kenmerk: "zwaar", schade: 1.05 }], 50: [{ kenmerk: "zwaar", kost: 0.9 }], 75: [{ kenmerk: "zwaar", schade: 1.05 }], 100: [{ stat: "kracht", plus: 4 }] } },
  verdediging: { naam: "Verdediging", icoon: "schild", groep: "strijd",
    tekst: "Beter blokken: er komt minder door je schild.", xp: "klappen opvangen terwijl je verdedigt",
    aanpassingen: (L) => [{ stat: "blok", plus: -r3((L - 1) * 0.0015) }, { stat: "pantser", plus: per(L, 30) }],
    mijlpalen: { 25: [{ stat: "pantser", plus: 1 }], 50: [{ stat: "blok", plus: -0.04 }], 75: [{ stat: "pantser", plus: 1 }], 100: [{ stat: "blok", plus: -0.05 }] } },
  gezondheid: { naam: "Gezondheid", icoon: "hart", groep: "lijf",
    tekst: "Meer leven.", xp: "schade doen (een beetje) en klappen incasseren",
    aanpassingen: (L) => [{ stat: "hp", plus: 2 * (L - 1) }],
    mijlpalen: { 25: [{ stat: "hp", plus: 10 }], 50: [{ stat: "hp", maal: 1.04 }], 75: [{ stat: "hp", plus: 20 }], 100: [{ stat: "hp", maal: 1.06 }] } },
  behendigheid: { naam: "Behendigheid", icoon: "bliksem", groep: "lijf",
    tekst: "Vaker raak en minder vaak geraakt.", xp: "ontwijken en je voeten gebruiken",
    aanpassingen: (L) => [{ stat: "beh", plus: per(L, 5) }],
    mijlpalen: { 25: [{ kenmerk: "lopen", kost: 0.85 }], 50: [{ kenmerk: "snel", kans: 0.03 }], 75: [{ stat: "beh", plus: 2 }], 100: [{ stat: "beh", plus: 3 }] } },
  uithouding: { naam: "Uithouding", icoon: "ren", groep: "lijf",
    tekst: "Langer volhouden; rennen en lopen kost minder.", xp: "rennen, uitrusten en vaardigheden",
    aanpassingen: (L) => [{ stat: "sta", plus: L - 1 }, { kenmerk: "ren", kost: r3(1 - (L - 1) / 400) }, { kenmerk: "lopen", kost: r3(1 - (L - 1) / 400) }],
    mijlpalen: { 25: [{ kenmerk: "ren", kost: 0.92 }], 50: [{ stat: "sta", plus: 15 }], 75: [{ kenmerk: "vaardigheid", kost: 0.92 }], 100: [{ stat: "sta", plus: 25 }] } },
  pantserdracht: { naam: "Pantserdracht", icoon: "pantser", groep: "lijf",
    tekst: "Zwaar pantser hindert minder en slijt minder snel.", xp: "klappen die je pantser opvangt",
    aanpassingen: (L) => [{ stat: "slijt", maal: r3(1 - (L - 1) * 0.003) }, { kenmerk: "ren", kost: r3(1 - (L - 1) / 400), als: "zwaarGepantserd" }],
    mijlpalen: { 25: [{ stat: "beh", plus: 1, als: "zwaarGepantserd" }], 50: [{ stat: "pantser", plus: 1, als: "zwaarGepantserd" }], 75: [{ kenmerk: "ren", kost: 0.9, als: "zwaarGepantserd" }], 100: [{ stat: "hp", plus: 30, als: "zwaarGepantserd" }] } },
  wapenkunst: { naam: "Wapenkunst", icoon: "ster", groep: "kunst",
    tekst: "De speciale aanvallen van je wapen worden sterker en goedkoper.", xp: "de vaardigheden van je wapen (doorsteek, flits, verpletter, splijt)",
    aanpassingen: (L) => [{ kenmerk: "vaardigheid", schade: r3(1 + (L - 1) * 0.003) }, { kenmerk: "vaardigheid", kost: r3(1 - (L - 1) / 400) }],
    mijlpalen: { 25: [{ kenmerk: "vaardigheid", schade: 1.05 }], 50: [{ kenmerk: "vaardigheid", kost: 0.9 }], 75: [{ kenmerk: "vaardigheid", schade: 1.05 }], 100: [{ kenmerk: "vaardigheid", kost: 0.85 }] } },
  vechtkunst: { naam: "Vechtkunst", icoon: "voet", groep: "kunst",
    tekst: "Schoppen, blote handen en vechtkunst-moves worden sterker.", xp: "schoppen, met blote handen vechten en moves",
    aanpassingen: (L) => [{ kenmerk: "schop", schade: r3(1 + (L - 1) * 0.004) }, { kenmerk: "martiaal", schade: r3(1 + (L - 1) * 0.003) }, { kenmerk: "aanval", schade: r3(1 + (L - 1) * 0.005), als: "zonderWapen" }],
    mijlpalen: { 25: [{ kenmerk: "schop", kans: 0.05 }], 50: [{ kenmerk: "martiaal", kost: 0.9 }], 75: [{ kenmerk: "schop", schade: 1.15 }], 100: [{ kenmerk: "martiaal", schade: 1.1 }] } },
  charisma: { naam: "Charisma", icoon: "lauwer", groep: "kunst",
    tekst: "Het publiek sneller mee.", xp: "het publiek opzwepen en spektakel",
    aanpassingen: (L) => [{ stat: "charisma", plus: per(L, 5) }],
    mijlpalen: { 25: [{ stat: "charisma", plus: 2 }], 50: [{ stat: "charisma", plus: 2 }], 75: [{ stat: "charisma", plus: 3 }], 100: [{ stat: "charisma", plus: 5 }] } },
  // ---- nog niet te trainen: de bouwstenen komen later
  afstand: { naam: "Afstand", icoon: "pijl", groep: "later", later: "Bogen, slingers en werpsperen.",
    tekst: "Raak van ver: bogen, slingers en werpsperen.", xp: "raak schieten en werpen", aanpassingen: () => [], mijlpalen: {} },
  bezwering: { naam: "Bezwering", icoon: "maan", groep: "later", later: "Spreuken van de zieneressen.",
    tekst: "Spreuken: vloeken, zegens en de krachten van het woud.", xp: "spreuken uitspreken", aanpassingen: () => [], mijlpalen: {} },
  temmen: { naam: "Temmen", icoon: "poot", groep: "later", later: "Wolven, honden en beren die voor je vechten.",
    tekst: "Dieren die met je meevechten en naar je luisteren.", xp: "dieren temmen en aansturen", aanpassingen: () => [], mijlpalen: {} },
  leiderschap: { naam: "Leiderschap", icoon: "vaandel", groep: "later", later: "Bondgenoten aanvoeren.",
    tekst: "Je bondgenoten vechten beter als jij erbij bent.", xp: "samen met bondgenoten vechten", aanpassingen: () => [], mijlpalen: {} },
};
export const MIJLPALEN = [25, 50, 75, 100];
export const actief = (id) => !!SKILLS[id] && !SKILLS[id].later;

// Hoeveel xp je nodig hebt voor een level: verdubbelt elke 10 levels (level 2: 70, 10: ~1.000,
// 20: ~3.600, 50: ~33.000, 70: ~120.000, 100: ~885.000).
export const XP_VOOR = [0, 0];
for (let L = 2, t = 0; L <= MAX_LEVEL; L++) { t += Math.floor((L - 1) * 6 + 60 * 2 ** ((L - 1) / 10)); XP_VOOR[L] = t; }
export function levelVan(xp = 0) { let L = 1; while (L < MAX_LEVEL && xp >= XP_VOOR[L + 1]) L++; return L; }
export const levels = (save) => Object.fromEntries(Object.keys(SKILLS).map((id) => [id, levelVan(save?.xp?.[id])]));
export const totaalLevel = (save) => Object.values(levels(save)).reduce((t, L) => t + L, 0);
// Je strijdniveau (zoals het combat level in RuneScape): wat je in een gevecht waard bent, 1 tot 100.
export function strijdniveau(save) {
  const L = levels(save), hoogste = Math.max(L.aanval + L.kracht, L.wapenkunst * 2, L.vechtkunst * 2) / 2;
  return Math.max(1, Math.floor(0.25 * (L.verdediging + L.gezondheid) + 0.35 * hoogste + 0.05 * (L.behendigheid + L.uithouding + L.pantserdracht + L.charisma)));
}
// Hoe ver je bent naar het volgende level (0..1).
export function voortgang(xp = 0) {
  const L = levelVan(xp); if (L >= MAX_LEVEL) return 1;
  return (xp - XP_VOOR[L]) / (XP_VOOR[L + 1] - XP_VOOR[L]);
}
// Wat een skill op level L oplevert: de aanpassingen per level plus de mijlpalen die je hebt gehaald.
export const aanpassingenOp = (id, L) => [...SKILLS[id].aanpassingen(L), ...Object.entries(SKILLS[id].mijlpalen ?? {}).filter(([n]) => L >= +n).flatMap(([, a]) => a)];
// Alle aanpassingen van je skills (voor vechtwaarden in winkel.js).
export const skillAanpassingen = (save) => Object.entries(levels(save)).flatMap(([id, L]) => aanpassingenOp(id, L));
// Mag je dit item gebruiken? (ITEMS: eis: { verdediging: 15 }) Geeft wat er nog ontbreekt: [{ id, naam, nodig, heb }].
export function eisMist(save, eis) {
  if (!eis) return [];
  const L = levels(save);
  return Object.entries(eis).filter(([id, n]) => (L[id] ?? 1) < n).map(([id, n]) => ({ id, naam: SKILLS[id]?.naam ?? id, nodig: n, heb: L[id] ?? 1 }));
}
export const eisTekst = (eis) => Object.entries(eis ?? {}).map(([id, n]) => `${SKILLS[id]?.naam ?? id} ${n}`).join(", ");

// ---- xp uit een gevecht
// Per gebeurtenis: (e, c) → [[skill, xp], …] of niets. c = { ik, mijn, team, actie, wapen }:
// ik is het id van de speler, mijn of het zijn beurt was, actie het type van zijn actie (snel,
// zwaar, doorsteek …) en wapen de soort (cat) van zijn wapen (vuist, speer …).
const STIJL = { snel: [["aanval", 2]], normaal: [["aanval", 1], ["kracht", 1]], zwaar: [["kracht", 2]] };
const XP_REGELS = [
  // aanvallen die raak zijn: je stijl bepaalt de skill; met blote handen ook vechtkunst
  // (een tegenaanval telt als een normale klap, ook al is het niet jouw beurt)
  (e, c, stijl = STIJL[e.tegen ? "normaal" : c.actie]) => e.type === "aanval" && e.wie === c.ik && e.raak && stijl && [
    ...stijl.map(([k, m]) => [k, e.schade * m]),
    ...(c.wapen === "vuist" ? [["vechtkunst", e.schade * 1.2]] : []),
  ],
  // je vaardigheden: die van je wapen trainen wapenkunst, moves (vechtkunst) vechtkunst
  (e, c) => e.type === "vaardigheid" && e.wie === c.ik && [[VAARDIGHEDEN[e.id]?.set ? "vechtkunst" : "wapenkunst", 6], ["uithouding", 3]],
  (e, c) => e.type === "aanval" && e.wie === c.ik && e.raak && !e.tegen && VAARDIGHEDEN[c.actie] && [[VAARDIGHEDEN[c.actie].set ? "vechtkunst" : "wapenkunst", e.schade * 1.5]],
  (e, c) => e.type === "schop" && e.wie === c.ik && [["vechtkunst", e.raak ? e.schade * 2 + 6 : 2]],
  // gezondheid groeit mee met alle schade die je doet (zoals hitpoints)
  (e, c) => (e.type === "aanval" || e.type === "schop") && e.wie === c.ik && e.raak && [["gezondheid", e.schade * 0.35]],
  // klappen op jou: ontwijken, incasseren, blokken, je pantser
  (e, c) => e.type === "aanval" && e.doel === c.ik && !e.raak && [["behendigheid", 7]],
  (e, c) => e.type === "aanval" && e.doel === c.ik && e.raak && [
    ["gezondheid", e.schade * 0.75],
    ...(e.geblokt ? [["verdediging", e.schade * 1.5 + 6]] : []),
    ...(e.stuk ? [["pantserdracht", 6 + e.schade * 0.5]] : []),
  ],
  (e, c) => e.type === "pantserweg" && e.wie === c.ik && [["pantserdracht", 10]],
  (e, c) => e.type === "verdedig" && e.wie === c.ik && [["verdediging", 2]],
  (e, c) => e.type === "tegenaanval" && e.wie === c.ik && [["verdediging", 6]],
  // bewegen
  (e, c) => e.type === "lopen" && e.wie === c.ik && (e.ren ? [["uithouding", 6]] : [["behendigheid", 2]]),
  (e, c) => e.type === "rust" && e.wie === c.ik && [["uithouding", 4]],
  // het publiek
  (e, c) => e.type === "uitdagen" && e.wie === c.ik && [["charisma", 8]],
  (e, c) => e.type === "publiek" && c.mijn && Math.sign(e.delta) === (c.team === "a" ? 1 : -1) && [["charisma", Math.abs(e.delta) * 0.25]],
];
// Speelt het gevecht na (opzet + log) en telt de xp van strijder id.
export function xpVan(opzet, log, id) {
  const g = maakGevecht(opzet), xp = {}, ik = g.s[id], team = ik?.team;
  if (!team) return xp;
  const wapen = ik.W?.cat ?? "vuist";
  for (const a of log) {
    if (g.klaar) break;
    const mijn = aanZet(g).id === id, c = { ik: id, mijn, team, actie: mijn ? a.type : null, wapen };
    for (const e of doe(g, a)) for (const r of XP_REGELS) for (const [k, n] of r(e, c) || []) if (n > 0) xp[k] = (xp[k] ?? 0) + n;
  }
  for (const k of Object.keys(xp)) xp[k] = Math.round(xp[k]);
  return xp;
}
// Xp bij je save optellen. Geeft de levels die erbij kwamen: [{ id, naam, van, naar, mijlpaal }].
export function geefXp(save, xp) {
  save.xp ??= { _v: 2 };
  const erbij = [];
  for (const [id, n] of Object.entries(xp ?? {})) {
    if (!actief(id) || !(n > 0)) continue;
    const van = levelVan(save.xp[id]);
    save.xp[id] = (save.xp[id] ?? 0) + Math.round(n);
    const naar = levelVan(save.xp[id]);
    if (naar > van) erbij.push({ id, naam: SKILLS[id].naam, van, naar, mijlpaal: MIJLPALEN.find((m) => m > van && m <= naar && SKILLS[id].mijlpalen?.[m]) ?? null });
  }
  return erbij;
}

// ---- oude saves
// De eerste kromme (tot 99, veel te snel) naar de nieuwe: je level wordt ongeveer de helft, maar
// per level levert een skill nu ook ongeveer twee keer zoveel op. Aanval begint waar kracht uitkomt.
// Draait in vulAan (spel en server), dus ook het grootboek van de server gaat zo over.
function oudLevel(xp = 0) {
  let L = 1;
  for (let n = 2, t = 0; n <= 99; n++) { t += Math.floor(n - 1 + 300 * 2 ** ((n - 1) / 7)); if (xp >= Math.floor(t / 40)) L = n; else break; }
  return L;
}
export function migreerXp(save) {
  if (!save.xp) return save;
  if (save.xp._v === 2) return save;
  const oud = save.xp, nieuw = { _v: 2 };
  for (const [id, n] of Object.entries(oud)) {
    if (!actief(id) || !(n > 0)) continue;
    nieuw[id] = XP_VOOR[Math.max(1, Math.ceil(oudLevel(n) / 2))];
  }
  if (nieuw.kracht && !nieuw.aanval) nieuw.aanval = nieuw.kracht;
  save.xp = nieuw;
  return save;
}

// Van de oude training (met geld) naar xp: je houdt wat je had.
const VAN_TRAINING = { kracht: ["kracht", 4], beh: ["behendigheid", 5], hp: ["gezondheid", 4], sta: ["uithouding", 8], charisma: ["charisma", 5] };
export function vanTraining(save) {
  if (!save.training) return save;
  save.xp ??= { _v: 2 };
  for (const [t, n] of Object.entries(save.training)) {
    const [id, per] = VAN_TRAINING[t] ?? []; if (!id || !(n > 0)) continue;
    save.xp[id] = Math.max(save.xp[id] ?? 0, XP_VOOR[Math.min(MAX_LEVEL, 1 + per * n)]);
  }
  delete save.training;
  return save;
}
