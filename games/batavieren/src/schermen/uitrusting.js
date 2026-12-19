// Je uitrusting (de inventaris), zoals in een RPG: je strijder staat in het kamp met om zich heen
// de vakken van wat hij draagt (paperdoll), en in het paneel je tas als raster van vakjes. Elk
// vakje toont meteen hoe bijzonder het ding is (kleur van de rand) en zijn belangrijkste waarde.
// Bovenin de tas filterknopjes per soort; tik een gedragen vak aan om op die plek te filteren.
// Onderin het gekozen ding: alle getallen, wat er verandert als je het aantrekt, en een stukje
// geschiedenis. Verkopen doe je bij de smid en de kleermaakster.
// De gedragen vakken staan altijd in beeld bij je strijder: liggend in twee rijen naast hem,
// staand (telefoon rechtop) staat hij in het midden met links en rechts een blokje vakken.
// ga("uitrusting", gebiedId)
import { el, app } from "../kern/dom.js";
import { registreer, ga } from "../kern/schermen.js";
import { save } from "../kern/opslag.js";
import { handel } from "../kern/handel.js";
import { schermToetsen } from "../kern/toetsen.js";
import { podium, figuur, startLoop, naarPose, lookSpeler, wisselLook } from "../kern/podium.js";
import { heelAan, lookExemplaar } from "../spel/winkel.js";
import { ITEM } from "../data/items.js";
import { eisMist, eisTekst } from "../spel/skills.js";
import { exemplaar, itemVan, isLeeg, standaardVoor, zeldzaamVan, verkoopPrijs, kanVerkopen } from "../spel/inventaris.js";
import { GEBIED, kampVan } from "../data/gebieden.js";
import { zijpaneel, zet, knop, terugKnop, titelbord, geld, chip, filterknoppen } from "../ui/onderdelen.js";
import { itemStats, strijderStats, historie, soortTekst, kernWaarde } from "../ui/stats.js";
import { toonStrijder } from "../ui/strijder.js";
import { draaitafel } from "../ui/draaitafel.js";
import { icoon } from "../ui/pixel.js";
import * as S from "../kern/geluid.js";

// De gedragen vakken: links van je strijder (bescherming en opsmuk), rechts (wapen en kleding).
const LINKS = ["helm", "pantser", "armen", "benen", "mantel", "sieraad"];
const RECHTS = ["wapen", "schild", "boven", "onder", "schoenen"];
// Het icoon van een leeg vak.
const SLOTICOON = { wapen: "zwaard", schild: "schild", helm: "helm", pantser: "pantser", armen: "leden", benen: "leden", boven: "boven", onder: "onder", schoenen: "schoenen", mantel: "mantel", sieraad: "sieraad" };
// De filterknopjes boven de tas.
const FILTERS = [
  { id: "alles", naam: "Alles", icoon: "kist", slots: null },
  { id: "wapen", naam: "Wapens", icoon: "zwaard", slots: ["wapen"] },
  { id: "schild", naam: "Schilden", icoon: "schild", slots: ["schild"] },
  { id: "helm", naam: "Helmen", icoon: "helm", slots: ["helm"] },
  { id: "pantser", naam: "Borstpantser", icoon: "pantser", slots: ["pantser"] },
  { id: "leden", naam: "Armen en benen", icoon: "leden", slots: ["armen", "benen"] },
  { id: "kleding", naam: "Kleding en schoenen", icoon: "boven", slots: ["boven", "onder", "schoenen"] },
  { id: "opsmuk", naam: "Mantels en sieraden", icoon: "mantel", slots: ["mantel", "sieraad"] },
];
const filterVan = (slot) => FILTERS.find((f) => f.slots?.includes(slot)) ?? FILTERS[0];
const VOLGORDE = [...RECHTS, ...LINKS];
// vakjes per rij in de tas (liggend breder, zie .tas in ui.css)
const rij = () => (document.documentElement.classList.contains("staand") ? 6 : 8);

registreer("uitrusting", (id = null) => {
  const G = GEBIED[id && GEBIED[id]?.kamp ? id : kampVan(save)], K = G.kamp;
  const { wrap, stage, scherm, ui } = podium(K.bg);
  S.sfeer(K.sfeer);
  const staand = document.documentElement.classList.contains("staand");
  const ik = figuur(stage, lookSpeler(), staand ? 320 : 470, staand ? 0 : -20);
  startLoop(() => [ik]);
  naarPose(ik, "borst", 10).then(() => naarPose(ik, "staan", 500));

  let filter = "alles", kies = null, pas = null;
  const P = zijpaneel(scherm, { kant: "links" });
  P.inhoud.parentElement.classList.add("kist");
  const herbouw = () => wisselLook(ik, lookSpeler(save, heelAan(save, pas ? { ...save.aan, [itemVan(pas).slot]: pas.uid } : save.aan)));
  const bord = titelbord("UITRUSTING", "");
  zet(ui.links, terugKnop(() => ga("kamp", G.id), "Terug naar het kamp"), bord, geld(save));
  ui.rechts.prepend(knop("", () => toonStrijder(scherm, save), { icoon: "gezicht", titel: "Jouw strijder: alle getallen", toets: "j" }));
  // liggend: de gedragen vakken naast je strijder, over het beeld heen
  const pop = el("div", { className: "pop" });
  scherm.append(pop);
  app().replaceChildren(wrap);

  const draagt = (x) => save.aan[itemVan(x)?.slot] === x.uid;
  const gedragen = (slot) => exemplaar(save, save.aan[slot]);
  // de tas: wat je hebt en niet draagt
  const tas = () => save.inventaris.filter((x) => !draagt(x) && (!FILTERS.find((f) => f.id === filter).slots || FILTERS.find((f) => f.id === filter).slots.includes(ITEM[x.basis].slot)))
    .sort((a, b) => VOLGORDE.indexOf(ITEM[a.basis].slot) - VOLGORDE.indexOf(ITEM[b.basis].slot) || ITEM[b.basis].prijs - ITEM[a.basis].prijs || (b.niveau ?? 0) - (a.niveau ?? 0));

  // één vakje: plaatje (stil), rand in de kleur van de zeldzaamheid, waarde en niveau erop
  function vak(x, { slot = null, klik } = {}) {
    const leeg = !x || isLeeg(itemVan(x).id), z = leeg ? null : zeldzaamVan(x);
    const k = ["cel", leeg && "leeg", kies && x && kies.uid === x.uid && "gekozen", pas && x && pas.uid === x.uid && "past"].filter(Boolean).join(" ");
    const b = el("button", { className: k, style: z ? `--z:${z.kleur}` : "", title: leeg ? `${slot ? slotNaam(slot) : ""}: niks` : `${itemVan(x).naam} (${z.naam})`, onclick: klik });
    if (leeg) { b.append(icoon(SLOTICOON[slot] ?? "kist", 3, { cls: "celleeg" })); return b; }
    const doek = el("canvas", { className: "celbeeld" });
    draaitafel(doek, itemVan(x).slot, lookExemplaar(save, x), { snel: 0, yaw: 35 });
    b.append(doek);
    const w = kernWaarde(x);
    if (w) b.append(el("span", { className: "celwaarde", title: w.uitleg }, icoon(w.icoon, 1), w.tekst));
    if (x.niveau) b.append(el("span", { className: "celniv", textContent: `+${x.niveau}` }));
    return b;
  }
  const slotNaam = (slot) => ({ wapen: "Wapen", schild: "Schild", helm: "Helm", pantser: "Borst", armen: "Armen", benen: "Benen", boven: "Boven", onder: "Broek", schoenen: "Schoenen", mantel: "Mantel", sieraad: "Sieraad" })[slot];
  const gedragenVak = (slot) => {
    const x = gedragen(slot);
    return el("div", { className: "popvak" }, vak(x, { slot, klik: () => { filter = filterVan(slot).id; kies = x && !isLeeg(itemVan(x).id) ? x : null; pas = null; herbouw(); teken(); } }), el("small", { textContent: slotNaam(slot) }));
  };

  // wat er verandert als je dit aantrekt (zoals in de winkel)
  function verschil(x) {
    const t = strijderStats(save, { straks: heelAan(save, { ...save.aan, [itemVan(x).slot]: x.uid }) });
    const rijen = [...t.querySelectorAll("tr")].filter((tr) => tr.querySelector(".beter, .slechter"));
    if (!rijen.length) return el("div", { className: "verschil leeg", textContent: "Verandert niks aan je getallen." });
    return el("div", { className: "verschil" }, ...rijen.map((tr) => {
      const [l, w] = tr.cells, beter = !!w.querySelector(".beter");
      return el("span", { className: beter ? "beter" : "slechter", title: tr.title }, `${beter ? "▲" : "▼"} ${l.textContent.replace(/ \(.*\)$/, "")} `, el("b", { textContent: w.firstChild.textContent }));
    }));
  }

  function teken() {
    const lijst = tas();
    bord.querySelector("small")?.remove();
    bord.append(el("small", { textContent: `${save.inventaris.length} spullen` }));
    zet(pop, el("div", { className: "popkolom links" }, ...LINKS.map(gedragenVak)), el("div", { className: "popkolom rechts" }, ...RECHTS.map(gedragenVak)));
    P.kop("TAS");
    const cellen = lijst.map((x) => vak(x, { klik: () => kiesX(x) }));
    const R = rij(), n = Math.max(R * 2, Math.ceil((cellen.length + 1) / R) * R);
    while (cellen.length < n) cellen.push(el("div", { className: "cel leeg" }));
    P.vul(
      filterknoppen(FILTERS, filter, (f) => { filter = f; pas = null; kies = null; herbouw(); teken(); }),
      el("div", { className: "tas" }, ...cellen),
      kies ? detail(kies) : el("p", { className: "hint", textContent: lijst.length ? "Tik iets aan om het te bekijken en te passen." : "Hier zit niks van deze soort in je tas. De smid en de kleermaakster verkopen meer." }));
  }
  // ← → (of ↑ ↓): het vorige of volgende ding in je tas
  const blader = (d) => () => { const l = tas(), i = l.findIndex((x) => x.uid === kies?.uid); if (l.length) kiesX(l[(i + d + l.length) % l.length]); };
  schermToetsen({ arrowleft: blader(-1), arrowup: blader(-1), arrowright: blader(1), arrowdown: blader(1) });
  function kiesX(x) { kies = x; pas = draagt(x) ? null : x; herbouw(); teken(); P.inhoud.querySelector(".kistdetail")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }

  // het gekozen ding (zoals een tooltip in een RPG)
  function detail(x) {
    const it = itemVan(x), aan = draagt(x), z = zeldzaamVan(x), naar = standaardVoor(it.slot);
    const doek = el("canvas", { className: "detbeeld" });
    draaitafel(doek, it.slot, lookExemplaar(save, x), { snel: 1.6 });
    // een eis (spel/skills.js): pas aantrekken als je skills hoog genoeg zijn
    const mist = aan ? [] : eisMist(save, it.eis);
    const knoppen = [
      aan && naar !== x.uid ? knop("Uittrekken", () => trekAan(exemplaar(save, naar)), { toets: "u" }) : null,
      !aan && !mist.length ? knop("Aantrekken", () => trekAan(x), { hoofd: true, toets: "enter" }) : null,
      !aan && mist.length ? knop(`Eerst ${mist.map((m) => `${m.naam} ${m.nodig}`).join(" en ")}`, null, { uit: true }) : null,
    ].filter(Boolean);
    const vp = kanVerkopen(x) ? verkoopPrijs(x) : 0;
    return el("div", { className: "detail kistdetail", style: `--z:${z.kleur}` },
      el("div", { className: "dkop" }, doek,
        el("div", { className: "dnaam" }, el("b", { textContent: it.naam, style: `color:${z.kleur}` }), el("small", { textContent: soortTekst(x) }),
          el("div", { className: "dchips" }, aan ? chip("draag je", "groen") : null,
            it.eis ? chip(`vanaf ${eisTekst(it.eis)}`, mist.length ? "rood" : "groen", "Zo hoog moeten je skills zijn om dit te dragen") : null,
            vp ? chip(`waard ${vp}`, "", `Bij de ${it.winkel === "smid" ? "smid" : "kleermaakster"} krijg je hier ${vp} sestertii voor`) : null)),
        el("div", { className: "dknoppen" }, ...knoppen)),
      pas?.uid === x.uid ? verschil(x) : it.tekst ? el("p", { className: "dtekst", textContent: it.tekst }) : null,
      itemStats(x, save),
      historie(it));
  }
  function trekAan(x) {
    handel("draag", { slot: itemVan(x).slot, ref: x.uid }); kies = isLeeg(itemVan(x).id) ? null : x; pas = null;
    S.speel("ritsel", { vol: 0.5 }); herbouw(); teken();
  }
  teken();
});
