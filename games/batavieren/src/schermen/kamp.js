// Het kamp van een gebied: houten bordjes naar de smid en de kleermaakster (die hebben elk een
// eigen winkel met een verkoper: schermen/winkel.js), het restaurant (nog dicht) en de training.
// Elk gebied heeft zijn eigen kamp (gebied.kamp: achtergrond, plek van de bordjes, naam).
import { el, app } from "../kern/dom.js";
import { registreer, ga } from "../kern/schermen.js";
import { save, bewaar } from "../kern/opslag.js";
import { podium, figuur, startLoop, naarPose, loop_, lookSpeler, GROND } from "../kern/podium.js";
import { verteller } from "../kern/verteller.js";
import { SKILLS, GROEPEN, levelVan, voortgang, XP_VOOR, MAX_LEVEL, totaalLevel, strijdniveau, MIJLPALEN } from "../spel/skills.js";
import { aanpassingTekst } from "../spel/kenmerken.js";
import { GEBIED, kampVan, ranglijstOpen } from "../data/gebieden.js";
import { WINKELS, VERKOPERS } from "../data/winkels.js";
import { vrijTegen } from "../data/vrijspel.js";
import { missiesIn } from "../data/missies.js";
import { missieGedaan } from "../data/modi/missie.regels.js";
import { RAIDS } from "../data/raids.js";
import { maakRaid } from "../kern/raid.js";
import { zijpaneel, bordje, tegel, zweef, knop, zet, titelbord, geld, chip } from "../ui/onderdelen.js";
import { toonStrijder } from "../ui/strijder.js";
import * as S from "../kern/geluid.js";
import { icoon } from "../ui/pixel.js";
import { MOVESETS, MAX_GEKOZEN } from "../spel/moves.js";
import { VAARDIGHEDEN } from "../spel/vaardigheden.js";
import { handel, Nee } from "../kern/handel.js";

// Alles staat in beeld (ook op een telefoon): de vaste indeling van ui/onderdelen.js, met
// training en restaurant als paneel aan de kant waar je strijder niet staat.
registreer("kamp", (id = null) => {
  const G = GEBIED[id && GEBIED[id]?.kamp && GEBIED[id].open(save) ? id : kampVan(save)], K = G.kamp;
  save.plek = G.id;
  const { wrap, stage, scherm, ui } = podium(K.bg);
  S.sfeer(K.sfeer);
  const f = figuur(stage, lookSpeler(), K.x, 28), figs = [f];
  startLoop(() => figs);
  const WK = WINKELS[G.id] ?? {};
  const kant = K.x < 320 ? "rechts" : "links";
  let open = null, P = null;

  // houten bordjes in het kamp
  const borden = {
    smid: bordje(stage, WK.smid?.bord ?? "SMID", K.borden.smid, () => kies("smid"), { icoon: "hamer", toets: "h" }),
    kleermaker: bordje(stage, WK.kleermaker?.bord ?? "KLEERMAAKSTER", K.borden.kleermaker, () => kies("kleermaker"), { icoon: "schaar", toets: "n" }),
    restaurant: K.borden.restaurant ? bordje(stage, WK.restaurant?.bord ?? "RESTAURANT", K.borden.restaurant, () => kies("restaurant")) : null,
    training: bordje(stage, "TRAINING", K.borden.training, () => kies("training"), { toets: "t" }),
  };
  if (borden.restaurant) borden.restaurant.classList.add("dicht");
  // staand (telefoon rechtop) zijn de bordjes piepklein: daar staan dezelfde plekken als grote
  // tegels onder het beeld (in landschap verborgen, zie .plekken in ui.css)
  // winkels tonen hun interieur; training en restaurant een uitsnede van het kamp rond hun bordje
  const rond = (doel) => { if (K.beeld?.[doel]) return K.beeld[doel]; const [x, y] = K.borden[doel]; return [x + 40, y + 60]; };
  const plekTegel = (doel, naam, sub, aan = false) => {
    const w = WK[doel] ?? {}, binnen = w.verkoper && w.bg;
    return tegel(naam, () => kies(doel), { beeld: binnen ? w.bg : K.bg, focus: binnen ? null : rond(doel), sub, aan, dicht: doel === "restaurant", toets: { smid: "h", kleermaker: "n", training: "t" }[doel] });
  };
  const plekken = el("div", { className: "plekken" });
  const tekenPlekken = () => plekken.replaceChildren(...[
    WK.smid?.verkoper && plekTegel("smid", WK.smid.titel, VERKOPERS[WK.smid.verkoper]?.naam),
    WK.kleermaker?.verkoper && plekTegel("kleermaker", WK.kleermaker.titel, VERKOPERS[WK.kleermaker.verkoper]?.naam),
    plekTegel("training", "TRAINING", `Skills · totaal level ${totaalLevel(save)}`, open === "training"),
    bord() && tegel("MISSIEBORD", () => kies("missies"), { beeld: K.bg, focus: rond("training"), sub: bordSub(), aan: open === "missies", toets: "b" }),
    K.borden.restaurant && plekTegel("restaurant", WK.restaurant?.titel ?? "RESTAURANT", "Komt nog"),
  ].filter(Boolean));
  ui.paneel.append(plekken);
  const fxK = (tekst, kleur, x = f.x, y = GROND - 190) => zweef(stage, x, y, tekst, kleur, 1400);
  // vaste indeling (ui/onderdelen.js): linksboven waar je bent en je geld, rechtsboven je strijder
  // en het menu, onderin wat je hier kunt doen
  zet(ui.links, titelbord(K.naam(save), `${save.winst} gewonnen · ${save.verlies} verloren`), geld(save));
  ui.rechts.prepend(ranglijstOpen(save) ? knop("", () => ga("ranglijst", "kamp"), { icoon: "lauwer", titel: "Ranglijst: de andere Batavieren", toets: "l" }) : "", knop("", () => toonStrijder(scherm, save), { icoon: "gezicht", titel: "Jouw strijder: alle getallen en je uitrusting", toets: "j" }));
  app().replaceChildren(wrap);

  function kies(doel) {
    if (doel === "kaart") return ga("reis");
    if (doel === "smid" || doel === "kleermaker") return WK[doel]?.verkoper ? ga("winkel", G.id, doel) : null;
    if (doel === "restaurant") { const [x, y] = K.borden.restaurant; S.speel("ritsel", { vol: 0.5 }); fxK("GESLOTEN", "grijs", x, y - 10); }
    open = open === doel ? null : doel; teken();
  }
  // het missiebord: eenmalige missies van dit gebied (data/missies.js) en de spelmodus overleven
  const missies = () => missiesIn(save, G.id);
  const overlevenOpen = () => G.vrijOpen?.(save);
  const raids = () => Object.entries(RAIDS).filter(([, R]) => R.gebied === G.id).map(([id, R]) => ({ id, ...R }));
  const bord = () => missies().length || overlevenOpen() || raids().some((R) => R.open(save));
  const bordSub = () => { const n = missies().filter((m) => !missieGedaan(save, m.id)).length; return n ? `${n} ${n === 1 ? "missie" : "missies"} open` : "Overleven en missies"; };
  function tekenMissies() {
    P.kop("MISSIEBORD");
    const S = save.overleven ?? {};
    let nr = 0; const cijfer = () => (++nr <= 9 ? String(nr) : null);    // sneltoetsen 1, 2, 3 … op het bord
    P.vul(el("div", { className: "missies" },
      ...missies().map((m) => {
        const gedaan = missieGedaan(save, m.id);
        return el("div", { className: `missie${gedaan ? " gedaan" : ""}` },
          el("div", { className: "inaam", textContent: m.naam }),
          el("p", { className: "itekst", textContent: m.tekst }),
          el("div", { className: "mvoet" }, gedaan ? chip("Gedaan", "groen") : chip(`+${m.beloning?.goud ?? 0}${m.beloning?.item ? " + buit" : ""}`, "goud"),
            knop(gedaan ? "Nog eens" : "Begin", () => ga("gevecht", G.id, { modus: "missie", id: m.id }), { hoofd: !gedaan, icoon: "zwaard", titel: m.naam, toets: cijfer() })));
      }),
      overlevenOpen() ? el("div", { className: "missie" },
        el("div", { className: "inaam", textContent: "Overleven" }),
        el("p", { className: "itekst", textContent: "Golf na golf, zonder te genezen. Hoe ver kom jij?" }),
        el("div", { className: "mvoet" }, chip(S.run ? `Bezig: golf ${S.run.golf}` : `Record: golf ${S.beste ?? 0}`, "goud"),
          knop(S.run ? "Verder" : "Begin", () => ga("gevecht", G.id, { modus: "overleven" }), { hoofd: true, icoon: "beker", titel: "Overleven", toets: cijfer() }))) : null,
      // raids: samen met andere spelers (2 tot 4). Maak er een, of doe mee met een code.
      ...raids().map((R) => el("div", { className: `missie raid${R.open(save) ? "" : " dicht"}` },
        el("div", { className: "inaam", textContent: `Raid: ${R.naam}` }),
        el("p", { className: "itekst", textContent: R.open(save) ? R.tekst : "Nog dicht: kom verder in het verhaal." }),
        el("div", { className: "mvoet" }, chip(`${R.min}-${R.max} spelers · +${R.beloning.goud}`, "goud"),
          R.open(save) ? knop("Nieuwe raid", () => nieuweRaid(R.id), { hoofd: true, icoon: "zwaard", titel: `Maak een raid: ${R.naam}`, toets: cijfer() }) : null))),
      raids().length ? meedoen() : null));
  }
  // meedoen aan een raid van iemand anders: de code van 5 tekens
  function meedoen() {
    const invoer = el("input", { className: "codeinvoer", placeholder: "CODE", maxLength: 5, spellcheck: false, autocomplete: "off" });
    const ga_ = () => { const c = invoer.value.trim().toUpperCase(); if (/^[A-Z0-9]{5}$/.test(c)) ga("raid", c, G.id); else invoer.focus(); };
    invoer.onkeydown = (e) => { if (e.key === "Enter") ga_(); };
    return el("div", { className: "missie" },
      el("div", { className: "inaam", textContent: "Meedoen aan een raid" }),
      el("p", { className: "itekst", textContent: "Heeft iemand je een code gegeven? Typ hem hier." }),
      el("div", { className: "mvoet" }, invoer, knop("Doe mee", ga_, { hoofd: true, icoon: "zwaard" })));
  }
  async function nieuweRaid(id) {
    try { ga("raid", await maakRaid(id), G.id); }
    catch (e) { P?.vul(el("div", { className: "missies" }, el("p", { className: "itekst", textContent: `Dat lukte niet: ${e.message}` }))); }
  }
  function tekenBalk() {
    const n = G.volgende(save), volgende = n != null ? G.tegen(save, n) : null, vrij = G.vrijOpen(save) ? vrijTegen(save, G) : null;
    zet(ui.onder,
      // alleen icoontjes: de naam staat in de tooltip, spelers klikken zelf rond
      volgende ? knop("", () => ga("gevecht", G.id, n), { hoofd: true, icoon: "zwaard", titel: `${volgende.baas ? "Baas" : "Verhaal"}: ${volgende.naam}`, toets: "enter" }) : null,
      vrij ? knop("", () => ga("gevecht", G.id, "vrij"), { hoofd: !volgende, icoon: "beker", titel: `Vrij spel: ${vrij.naam} (${vrij.beloning} sestertii)`, toets: volgende ? "v" : "v enter" }) : null,
      knop("", () => kies("training"), { icoon: "vuist", aan: open === "training", klas: "liggend", titel: "Training: je skills", toets: "t" }),
      bord() ? knop("", () => kies("missies"), { icoon: "rol", aan: open === "missies", klas: "liggend", titel: `Missiebord: ${bordSub()}`, toets: "b" }) : null,
      knop("", () => ga("uitrusting", G.id), { icoon: "kist", titel: "Uitrusting: al je spullen", toets: "i" }),
      knop("", () => ga("maker"), { icoon: "gezicht", titel: "Uiterlijk", toets: "u" }),
      knop("", () => ga("reis"), { icoon: "kaart", titel: "Kaart", toets: "k" }));
  }
  function teken() {
    for (const [k, b] of Object.entries(borden)) b?.classList.toggle("on", k === open);
    tekenBalk(); tekenPlekken();
    if (P?.voor !== open) { P?.weg(); P = null; }    // hetzelfde paneel blijft staan (en gescrold)
    if (!open) return;
    P ??= Object.assign(zijpaneel(scherm, { kant, sluit: () => { open = null; teken(); } }), { voor: open });
    if (open === "training") return tekenTraining();
    if (open === "missies") return tekenMissies();
    if (open === "restaurant") {
      P.kop(`${WK.restaurant?.titel ?? "HET RESTAURANT"} · GESLOTEN`);
      P.vul(el("div", { className: "dichtbord" }, el("p", { textContent: WK.restaurant?.dicht ?? "Hier kun je later eten." })));
    }
  }

  // Je skills (spel/skills.js): je wordt beter in wat je in gevechten doet, niet door te betalen.
  // Per groep; elke skill met zijn level, xp-balk, wat hij nu oplevert, het volgende level dat iets
  // verandert en de volgende mijlpaal. Skills die nog komen (bogen, spreuken, dieren) staan grijs.
  function tekenTraining() {
    P.kop(`SKILLS · STRIJDNIVEAU ${strijdniveau(save)} · TOTAAL ${totaalLevel(save)}`);
    const telt = (a) => (a.plus ?? 0) !== 0 || (a.maal && a.maal !== 1) || (a.kost && Math.round((1 - a.kost) * 100) !== 0) || (a.schade && Math.round((a.schade - 1) * 100) !== 0) || (a.kans && Math.round(a.kans * 100) !== 0);
    const kaart = (id, K) => {
      if (K.later) return el("div", { className: "skill later", title: K.tekst },
        el("div", { className: "skop" }, icoon(K.icoon, 2), el("b", { textContent: K.naam }), el("span", { className: "slevel", textContent: "–" })),
        el("p", { className: "itekst", textContent: K.tekst }), el("small", { textContent: "Komt later" }));
      const xp = save.xp?.[id] ?? 0, L = levelVan(xp), max = L >= MAX_LEVEL;
      const balk = el("div", { className: "xpbalk" }, el("i", { style: `width:${Math.round(voortgang(xp) * 100)}%` }));
      const effect = (n) => K.aanpassingen(n).filter(telt).map(aanpassingTekst).join(" · ");
      const wat = effect(L);
      // het eerste level waarop het effect verandert, en de volgende mijlpaal
      let volgend = null;
      for (let n = L + 1; n <= MAX_LEVEL && !volgend; n++) if (effect(n) !== wat) volgend = { n, tekst: effect(n), xp: XP_VOOR[n] - xp };
      const mp = MIJLPALEN.find((m) => m > L && K.mijlpalen?.[m]), gehaald = MIJLPALEN.filter((m) => m <= L && K.mijlpalen?.[m]).length;
      const n = (x) => x.toLocaleString("nl-NL");
      return el("div", { className: "skill", title: `${K.tekst} Xp: ${K.xp}.` },
        el("div", { className: "skop" }, icoon(K.icoon, 2), el("b", { textContent: K.naam }), el("span", { className: "slevel", textContent: `${L}` })),
        balk,
        el("small", { textContent: max ? `${n(xp)} xp · maximaal` : `${n(xp)} / ${n(XP_VOOR[L + 1])} xp` }),
        el("p", { className: "itekst", textContent: wat || K.tekst }),
        volgend ? el("p", { className: "itekst skillvolgend alleenruim", textContent: `Level ${volgend.n} (nog ${n(volgend.xp)} xp): ${volgend.tekst}` }) : null,
        mp ? el("p", { className: "itekst skillmijlpaal", textContent: `★ ${mp}: ${K.mijlpalen[mp].map(aanpassingTekst).join(" · ")}${gehaald ? ` (${gehaald} gehaald)` : ""}` })
          : gehaald ? el("p", { className: "itekst skillmijlpaal", textContent: `★ Alle mijlpalen gehaald` }) : null,
        el("p", { className: "itekst skillxp alleenruim", textContent: `Xp: ${K.xp}.` }));
    };
    const groepen = Object.entries(GROEPEN).map(([g, naam]) => {
      const lijst = Object.entries(SKILLS).filter(([, K]) => K.groep === g);
      return lijst.length ? [el("h3", { className: "skillgroep", textContent: naam.toUpperCase() }), el("div", { className: "skillgrid" }, ...lijst.map(([id, K]) => kaart(id, K)))] : [];
    }).flat();
    P.vul(el("p", { className: "itekst skilluitleg", textContent: "Je wordt beter in wat je doet. Hoe je vecht, bepaalt wat je traint: snelle aanvallen → aanval, zware → kracht, blokken → verdediging, schoppen → vechtkunst. Sterkere tegenstanders geven meer xp. Op 25, 50, 75 en 100 haal je een mijlpaal (★), en betere uitrusting vraagt om hogere levels." }),
      ...groepen,
      ...tekenMoves());
  }
  // moves (data/moves.js): alleen als je er een kent; tik om hem mee te nemen of thuis te laten
  function tekenMoves() {
    const { geleerd = [], gekozen = [] } = save.moves ?? {};
    if (!geleerd.length) return [];
    const wissel = (id) => {
      const nu = gekozen.includes(id) ? gekozen.filter((x) => x !== id) : [...gekozen, id];
      if (nu.length > MAX_GEKOZEN) return S.speel("blok", { vol: 0.5 });
      try { handel("moves", { gekozen: nu }); } catch (e) { if (!(e instanceof Nee)) throw e; }
      tekenTraining();
    };
    const sets = [...new Set(geleerd.map((id) => VAARDIGHEDEN[id].set))];
    return [
      el("h3", { className: "movekop", textContent: `MOVES · ${gekozen.length}/${MAX_GEKOZEN} MEE` }),
      ...sets.map((s) => el("p", { className: "itekst skilluitleg", textContent: `${MOVESETS[s].naam}: ${MOVESETS[s].uitleg} ${MOVESETS[s].aanpassingen.map(aanpassingTekst).join(" · ")}.` })),
      el("div", { className: "movegrid" }, ...geleerd.map((id) => {
        const V = VAARDIGHEDEN[id], mee = gekozen.includes(id);
        return knop(V.naam, () => wissel(id), { icoon: V.icoon, aan: mee, sub: `${mee ? "Mee · " : ""}${V.kost} uithouding`, titel: V.uitleg, klas: "move" });
      })),
    ];
  }
  teken();
  // de eerste keer hier: het gebied vertelt hoe je aankomt (gebied.aankomst), daarna het kamp
  save.gezien ??= {};
  if (G.aankomst && !save.gezien[G.id]) aankomst();
  async function aankomst() {
    scherm.classList.add("verhaalt");
    const V = verteller(stage, scherm);
    const overslaan = knop("Overslaan", () => { V.slaOver(); overslaan.remove(); }, { klas: "overslaan", toets: "o" });
    ui.rechts.prepend(overslaan);
    let af = false;
    const klaar = () => {
      if (af) return; af = true;
      V.stop(); V.weg(); overslaan.remove(); scherm.classList.remove("verhaalt");
      for (const x of figs.splice(1)) { x.canvas.remove(); x.schaduw.remove(); }
      f.x = K.x; f.yaw = 28; naarPose(f, "staan", 200);
      for (const b of Object.values(borden)) b?.classList.remove("on");
      save.gezien[G.id] = true; bewaar();
    };
    f.x = -60;
    const ctx = {
      V, f, stage, save,
      // lopen; na Overslaan staat iedereen meteen op zijn plek
      loop: (fig, x, ms) => (V.vlug ? Promise.resolve((fig.x = x)) : loop_(fig, x, ms)),
      figuur: (look, x, yaw) => { const n = figuur(stage, look, x, yaw); figs.push(n); return n; },
      wijs: (lijst) => { for (const [k, b] of Object.entries(borden)) b?.classList.toggle("on", lijst.includes(k)); },
    };
    await G.aankomst(ctx);
    klaar();
  }
});
