// Een winkel in het kamp: je loopt naar binnen, de verkoper staat achter de toonbank en zegt
// iets (met stem). Rechts de afdelingen, links de waren als ronddraaiende tegels; tik erop om
// het te passen en te zien wat er verandert. Wat je koopt wordt een exemplaar in je inventaris
// (spel/inventaris.js): je kunt het verkopen (voor een derde) en hetzelfde nog eens kopen. Verven
// (afdeling Verf) is gratis en per exemplaar.
// ga("winkel", gebiedId, "smid" | "kleermaker")
import { isApp } from "../kern/app.js";
import { el, tween, wait, app } from "../kern/dom.js";
import { registreer, ga, bijVertrek } from "../kern/schermen.js";
import { save, bewaar } from "../kern/opslag.js";
import { podium, figuur, startLoop, naarPose, loop_, lookSpeler, wisselLook } from "../kern/podium.js";
import { PATTERNS } from "../spel/figuur.js";
import { ITEM, TABS, VERF, inWinkel, heelAan } from "../spel/winkel.js";
import { eisMist, eisTekst } from "../spel/skills.js";
import { exemplaar, exemplarenVan, basisVan, isLeeg, kanVerkopen, verkoopPrijs, zeldzaamVan } from "../spel/inventaris.js";
import { handel, Nee } from "../kern/handel.js";
import { schermToetsen } from "../kern/toetsen.js";
import { GEBIED } from "../data/gebieden.js";
import { VERKOPERS, WINKELS, regel } from "../data/winkels.js";
import { zijpaneel, zet, knop, terugKnop, titelbord, geld, rail, chip, stalen, keuzes } from "../ui/onderdelen.js";
import { itemStats, strijderStats, historie, soortTekst } from "../ui/stats.js";
import { toonStrijder, itemPlaatje } from "../ui/strijder.js";
import * as S from "../kern/geluid.js";

registreer("winkel", (gebiedId, soort) => {
  const G = GEBIED[gebiedId], W = WINKELS[gebiedId]?.[soort];
  if (!W?.verkoper) return ga("kamp", gebiedId);
  const V = VERKOPERS[W.verkoper];
  const { wrap, stage, scherm, ui } = podium(W.bg);
  S.sfeer(G.kamp.sfeer);
  // de verkoper achter de toonbank (kleiner: verder weg), de toonbank er als stukje achtergrond overheen
  const [nx, ny, nk] = W.npc;
  const npc = figuur(stage, V.look, nx, -16, { grond: ny, schaal: nk, schaduw: false });
  const [tx, ty, tb, th] = W.toonbank;
  stage.append(el("div", { className: "toonbank", style: `left:${tx}px;top:${ty}px;width:${tb}px;height:${th}px;background-image:url(${W.bg});background-position:-${tx}px -${ty}px` }));
  const ik = figuur(stage, lookSpeler(), -40, 40);
  ik.canvas.style.zIndex = 3;
  startLoop(() => [npc, ik]);
  const ballon = el("div", { className: "ballon" });
  ballon.style.left = `${Math.min(470, Math.max(390, nx))}px`; ballon.style.top = `${Math.max(70, ny - 180 * nk)}px`;
  stage.append(ballon);
  const ikX = Math.max(330, nx - 55);                 // naast de toonbank, rechts van het paneel

  // wat de verkoper zegt: een ballon en de stem
  let ballonT, vorigePose = null;
  async function zeg(soortRegel) {
    const t = regel(W.verkoper, soortRegel);
    ballon.textContent = t; ballon.classList.add("aan"); clearTimeout(ballonT);
    const pose = { welkom: "borst", niks: "uitpuffen", gekocht: "juich", duur: "verdedig", dag: "juich" }[soortRegel];
    if (vorigePose !== pose) { vorigePose = pose; naarPose(npc, pose, 300).then(() => wait(900)).then(() => { naarPose(npc, "staan", 400); vorigePose = null; }); }
    const klaar = S.zeg(t);
    ballonT = setTimeout(() => ballon.classList.remove("aan"), 2200 + t.length * 45);
    klaar.then((ja) => { if (ja) { clearTimeout(ballonT); ballonT = setTimeout(() => ballon.classList.remove("aan"), 900); } });
    return klaar;
  }
  bijVertrek(() => clearTimeout(ballonT));

  // naar binnen lopen; wie de vorige keer niks kocht, krijgt dat te horen
  const bezoek = save.winkels[W.verkoper] ??= {};
  const nietsGekocht = bezoek.gezien && !bezoek.kocht;
  bezoek.gezien = true; bezoek.kocht = false; bewaar();
  naarPose(ik, "staan", 10);
  loop_(ik, ikX, 1500).then(() => { ik.x = ikX; if (!weggaan) zeg(nietsGekocht ? "niks" : "welkom"); });

  // De winkel volgt de vaste indeling (ui/onderdelen.js): links terug, het bord en je geld; rechts
  // de afdelingen (rail); links het paneel met de waren als tegels en daaronder wat je gekozen hebt.
  const AFD = [...TABS[soort], { id: "verf", naam: "Verven (gratis)", kort: "Verf", icoon: "kwast" }];
  let tab = AFD[0].id, kies = null, pas = null, weggaan = false, zeker = null;
  const afd = () => AFD.find((a) => a.id === tab);
  // jouw exemplaar van een item: wat je ervan draagt, anders het eerste dat je hebt
  const draagt = (it) => basisVan(save.aan[it.slot]) === it.id;
  const mijn = (it) => (draagt(it) ? exemplaar(save, save.aan[it.slot]) : exemplarenVan(save, it.id)[0]) ?? null;
  const refVan = (it) => (isLeeg(it.id) ? it.id : mijn(it)?.uid ?? it.id);
  const herbouw = () => wisselLook(ik, lookSpeler(save, pas ? heelAan(save, { ...save.aan, [pas.slot]: refVan(pas) }) : heelAan(save)));
  const P = zijpaneel(scherm, { kant: "links" });
  const plaatje = itemPlaatje(save);
  const bord = titelbord(W.titel);
  zet(ui.links, terugKnop(() => vertrek(), "Terug naar het kamp"), bord, geld(save));
  ui.rechts.prepend(knop("", () => toonStrijder(scherm, save), { icoon: "gezicht", titel: "Jouw strijder: alle getallen", toets: "j" }));
  app().replaceChildren(wrap);
  // ← → (of ↑ ↓): het vorige of volgende ding in deze afdeling
  const blader = (d) => () => { if (tab === "verf") return; const l = inWinkel(save, gebiedId, soort, tab), i = l.findIndex((x) => x.id === kies?.id); if (l.length) kiesItem(l[(i + d + l.length) % l.length]); };
  schermToetsen({ arrowleft: blader(-1), arrowup: blader(-1), arrowright: blader(1), arrowdown: blader(1) });

  async function vertrek() {
    if (weggaan) return; weggaan = true;
    bewaar();
    zeg("dag");
    await wait(700);
    ga("kamp", gebiedId);
  }
  function naarAfdeling(id) {
    tab = id; pas = null; kies = null; herbouw(); teken(); P.inhoud.scrollTop = 0;
  }

  // wat er verandert als je dit past: alleen wat beter (▲) of slechter (▼) wordt, als chips
  function verschil(it) {
    const t = strijderStats(save, { straks: heelAan(save, { ...save.aan, [it.slot]: refVan(it) }) });
    const rijen = [...t.querySelectorAll("tr")].filter((tr) => tr.querySelector(".beter, .slechter"));
    if (!rijen.length) return el("div", { className: "verschil leeg", textContent: "Verandert niks aan je getallen." });
    return el("div", { className: "verschil" }, ...rijen.map((tr) => {
      const [l, w] = tr.cells, beter = !!w.querySelector(".beter");
      return el("span", { className: beter ? "beter" : "slechter", title: tr.title }, `${beter ? "▲" : "▼"} ${l.textContent.replace(/ \(.*\)$/, "")} `, el("b", { textContent: w.firstChild.textContent }));
    }));
  }

  function teken() {
    zet(ui.rail, rail(AFD, tab, naarAfdeling));
    if (tab === "verf") { P.kop("VERVEN · GRATIS"); P.vul(verf()); return; }
    const lijst = inWinkel(save, gebiedId, soort, tab);
    kies = (kies && lijst.find((i) => i.id === kies.id)) ?? lijst.find(draagt) ?? lijst[0];
    P.kop(afd().naam.toUpperCase());
    const tegels = lijst.map((it) => {
      const x = mijn(it), n = exemplarenVan(save, it.id).length, heb = !!x || isLeeg(it.id), aan = draagt(it);
      const mist = aan ? [] : eisMist(save, it.eis);
      const doek = el("canvas", { className: "iplaatje" });
      plaatje(doek, x ?? it);                   // alleen het ding zelf, ronddraaiend
      return el("button", { className: ["tegel", aan && "aan", kies?.id === it.id && "gekozen", ((!heb && it.prijs > save.goud) || mist.length) && "duur"].filter(Boolean).join(" "), title: it.naam, style: `--z:${zeldzaamVan(x ?? exemplaar(save, it.id)).kleur}`, onclick: () => kiesItem(it) },
        doek, el("span", { className: "tnaam", textContent: it.naam }), el("small", { textContent: aan ? "aan" : mist.length ? `${mist[0].naam} ${mist[0].nodig}` : heb ? (n > 1 ? `van jou ×${n}` : "van jou") : it.prijs ? `${it.prijs}` : "gratis" }));
    });
    P.vul(el("div", { className: "tegels" }, ...tegels), kies ? detail(kies) : el("p", { className: "hint", textContent: "Hier verkopen ze niks van deze soort." }));
  }
  function kiesItem(it) {
    kies = it; pas = draagt(it) ? null : it; zeker = null;
    herbouw(); teken();
  }
  // het gekozen item: naam, wat je ermee kunt, alle getallen, het verschil en de knoppen
  function detail(it) {
    const x = mijn(it), heb = !!x || isLeeg(it.id), aan = draagt(it);
    const vp = x && kanVerkopen(x) ? verkoopPrijs(x) : 0;
    // een eis (spel/skills.js): eerst je skills omhoog, dan pas kopen of aantrekken
    const mist = aan ? [] : eisMist(save, it.eis), eerst = mist.length ? `Eerst ${mist.map((m) => `${m.naam} ${m.nodig}`).join(" en ")}` : null;
    const knoppen = [
      aan ? knop("Draag je al", null, { uit: true }) : null,
      eerst && !aan ? knop(eerst, null, { uit: true, titel: `Je hebt ${mist.map((m) => `${m.naam} ${m.heb}`).join(" en ")}. Train in gevechten (bordje training).` }) : null,
      heb && !aan && !eerst ? knop("Aantrekken", () => trekAan(it), { hoofd: true, toets: "enter" }) : null,
      !heb && !eerst ? knop(it.prijs ? `Kopen` : "Pakken", () => koop(it), { hoofd: true, icoon: it.prijs ? "munt" : null, sub: it.prijs ? `${it.prijs}` : null, klas: it.prijs > save.goud ? "teduur" : "", toets: "enter" }) : null,
      heb && it.prijs ? knop("", () => koop(it), { icoon: "munt", titel: `Nog een kopen (${it.prijs})`, sub: `+1`, klas: it.prijs > save.goud ? "teduur" : "", toets: "+" }) : null,
      vp ? knop(zeker === x.uid ? "Zeker?" : "Verkopen", () => verkoopX(x), { sub: `+${vp}`, klas: zeker === x.uid ? "teduur" : "", titel: `Verkopen voor ${vp} goud`, toets: "v" }) : null,
    ];
    return el("div", { className: "detail" },
      el("div", { className: "dkop" },
        el("div", { className: "dnaam" }, el("b", { textContent: it.naam, style: `color:${zeldzaamVan(x ?? exemplaar(save, it.id)).kleur}`, title: soortTekst(x ?? exemplaar(save, it.id)) }),
          aan ? chip("draag je", "groen") : heb ? chip("van jou") : null,
          it.eis ? chip(`vanaf ${eisTekst(it.eis)}`, mist.length ? "rood" : "groen", "Zo hoog moeten je skills zijn om dit te dragen") : null,
          it.waar.includes(gebiedId) ? null : chip("niet van hier", "", "Dit verkopen ze hier niet, maar het is wel van jou")),
        el("div", { className: "dknoppen" }, ...knoppen.filter(Boolean))),
      // past je het, dan zie je wat er verandert; anders wat het is (op de computer allebei, en het
      // verschil met wat je nu draagt ook zonder te passen)
      !aan && (pas?.id === it.id || !isApp) ? verschil(it) : null,
      it.tekst && (isApp ? pas?.id !== it.id : true) ? el("p", { className: "dtekst", textContent: it.tekst }) : null,
      itemStats(x ?? it, save), historie(it));
  }
  // gratis verven: elk ding dat je aan hebt uit deze winkel met een kleur (elk exemplaar zijn eigen kleur)
  function verf() {
    const zet = (x, veld, c) => { if (doe("verf", { uid: x.uid, veld, waarde: c })) { herbouw(); teken(); } };
    const rij = (label, x, veld, lijst = VERF) => el("div", { className: "verfrij" }, el("span", { textContent: label }), stalen(lijst, x.verf[veld], (c) => zet(x, veld, c), (c) => c));
    const slots = [...new Set(TABS[soort].flatMap((a) => (a.id === "leden" ? ["armen", "benen"] : save.aan[a.id] ? [a.id] : [])))];
    const blokken = slots.map((slot) => exemplaar(save, save.aan[slot])).filter((x) => x?.verf && !x.los).map((x) => {
      const it = ITEM[x.basis];
      const rijen = it.kleur === "boven" ? [rij("Stof", x, "kleur"), rij("Rand", x, "trim")] : it.kleur === "schild" ? [rij("Kleur 1", x, "kleur"), rij("Kleur 2", x, "kleur2"),
        el("div", { className: "verfrij" }, el("span", { textContent: "Patroon" }), keuzes(PATTERNS.map((p) => [p, p]), x.verf.patroon, (p) => zet(x, "patroon", p)))] : [rij("Kleur", x, "kleur")];
      return el("div", { className: "verf" }, el("b", { textContent: it.naam }), ...rijen);
    });
    return blokken.length ? blokken : el("p", { className: "hint", textContent: "Je draagt nog niks uit deze winkel dat je kunt verven." });
  }
  async function blij() { await naarPose(ik, "juich", 250); await tween(220, (t) => { ik.dy = Math.sin(t * Math.PI) * 0.06; }); await naarPose(ik, "staan", 300); }
  // een handeling (spel/handelingen.js): meteen hier, daarna ook op de server. Mag het niet: false.
  function doe(soort, args) {
    try { handel(soort, args); return true; }
    catch (e) { if (!(e instanceof Nee)) throw e; zeg("duur"); return false; }
  }
  async function koop(it) {
    if (save.goud < it.prijs) { zeg("duur"); return; }
    if (!doe("koop", { basis: it.id, gebied: gebiedId })) return;
    bezoek.kocht = true; pas = null; zeker = null; bewaar();
    herbouw(); teken(); S.speel("munten"); zeg("gekocht");
    await blij();
  }
  function trekAan(it) { doe("draag", { slot: it.slot, ref: refVan(it) }); pas = null; herbouw(); teken(); }
  // verkopen: eerst "Zeker?", bij de tweede tik weg (droeg je het, dan trek je het uit)
  function verkoopX(x) {
    if (zeker !== x.uid) { zeker = x.uid; teken(); return; }
    zeker = null; doe("verkoop", { uid: x.uid }); pas = null;
    herbouw(); teken(); S.speel("munten"); zeg("gekocht");
  }
  teken();
});
