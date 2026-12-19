// De besturing van een gevecht op een staande telefoon, als een spelcomputer in je hand: bovenin
// zie je alleen het gevecht (het podium), hieronder staat alles wat je moet weten en kunnen.
//
//   ┌ jij: portret, levensbalk, uithouding ┊ de ander ┐
//   │            het publiek: boos ─────●── blij  │
//   │   ⇇   ⇉                  (ZWAAR)            │
//   │     ◀       ▶        (NORMAAL)              │
//   │                    (SNEL)                   │
//   └ [SCHOP] [VERDEDIG] [UITDAGEN] [RUST]        ┘
//
// Elke aanval staat er in één keer, met de kans en wat hij kost. maakPult() heeft dezelfde vorm
// als maakHud() (ui/hud.js), zodat het gevecht ze allebei kan voeden: liggend zie je de HUD op het
// podium, staand dit pult (CSS kiest, dus draaien tijdens een gevecht kan gewoon).
import { el } from "../kern/dom.js";
import { AANVALLEN } from "../spel/regels.js";
import { knop } from "./onderdelen.js";
import { px } from "./pixel.js";
import { kosten, OVERIG, SNELHEID, vaardigheden, mikRij } from "./hud.js";

// De knoppen van het pult: [id, tekst, icoon, spiegel?]. Een nieuwe actie in spel/regels.js
// (opties) krijgt hier een regel en staat dan vanzelf op het pult.
const LOPEN = [["renterug", "", "ren"], ["renvooruit", "", "ren", true], ["terug", "", "links"], ["vooruit", "", "links", true]];

export function maakPult(scherm, { thema, publiekNaam = "PUBLIEK", kies }) {
  let magKiezen = false, opties = {};
  const doe = (id) => () => { if (magKiezen && opties[id]?.mag) kies(id); };

  // ---- de stand: jij links, de ander rechts
  const kant = (w) => el("div", { className: `pkant ${w}` },
    el("canvas", { className: "pportret" }),
    el("div", { className: "ptekst" },
      el("b", { className: "pnaam" }),
      el("div", { className: "pbalk2 hp", innerHTML: px("hart", 1.3) }, el("div", {}, el("i"), el("em", { className: "nr" }))),
      el("div", { className: "pbalk2 sta", innerHTML: px("bliksem", 1.3) }, el("div", {}, el("i"), el("em", { className: "nr" })))));
  const Z = { a: kant("a"), b: kant("b") };
  const meter = el("i");
  const publiek = el("div", { className: "ppubliek" }, el("small", { textContent: publiekNaam }),
    el("div", { className: "pmeter" }, el("span", { innerHTML: px("boos", 1.6) }), el("div", { className: "pbalk" }, meter), el("span", { innerHTML: px("blij", 1.6) })));

  // ---- de knoppen
  const K = {};
  const lopen = el("div", { className: "pkruis" }, ...LOPEN.map(([id, tekst, ic, spiegel]) => (K[id] = knop(tekst, doe(id), { icoon: ic, spiegel, klas: `p-${id}`, titel: { renterug: "Rennen: tot 3 vakken terug", renvooruit: "Rennen: tot 3 vakken vooruit", terug: "Een stap terug", vooruit: "Een stap vooruit" }[id] }))));
  const aanval = el("div", { className: "paanval" }, ...Object.entries(AANVALLEN).map(([id, A]) => (K[id] = knop(A.naam.toUpperCase(), doe(id), { klas: `rond p-${id}`, sub: " " }))));
  const overig = el("div", { className: "poverig" }, ...OVERIG.map(([id, naam, ic]) => (K[id] = knop(naam, doe(id), { icoon: ic, klas: "pil", sub: " " }))));
  const besturing = el("div", { className: "pbesturing" }, lopen, aanval);
  const M = mikRij(kies, "mik pmik");
  // vaardigheden: per strijder anders (en een baas kan er onderweg bij krijgen), dus steeds opnieuw
  const vaardig = el("div", { className: "pvaardig" });
  let vaardigIds = "";
  const knoppenVak = el("div", { className: "pknoppen" }, M.rij, besturing, vaardig, overig);

  const pult = el("div", { className: `pult pt-${thema} wacht` }, el("div", { className: "pstand" }, Z.a, Z.b), publiek, knoppenVak);
  for (const t of ["click", "pointerdown"]) pult.addEventListener(t, (e) => e.stopPropagation());   // niet doortikken naar de verteller
  scherm.append(pult);

  // wat er onder een knop staat: de kans en de kosten (of waarom het nu niet kan)
  function vul() {
    M.zet(opties.mik);
    const vs = vaardigheden(opties), ids = vs.map(([id]) => id).join();
    if (ids !== vaardigIds) {
      for (const id of vaardigIds.split(",").filter(Boolean)) delete K[id];
      vaardigIds = ids;
      vaardig.replaceChildren(...vs.map(([id, o]) => (K[id] = knop(o.kort ?? o.naam, doe(id), { icoon: o.icoon ?? "bliksem", klas: "pil vaardig", sub: " ", titel: o.uitleg }))));
    }
    for (const [id, b] of Object.entries(K)) {
      const o = opties[id] ?? {}, small = b.querySelector("small");
      b.dataset.titel ??= b.title;
      b.disabled = !magKiezen || !o.mag; b.title = o.mag || !magKiezen ? b.dataset.titel : `${b.dataset.titel}: ${o.waarom ?? "kan nu niet"}`;
      if (!small) continue;
      if (SNELHEID[id]) small.innerHTML = o.mag ? `${o.combo ? "COMBO " : ""}${Math.round(o.kans * 100)}% ${kosten(SNELHEID[id], 1)}` : (o.waarom ?? "");
      else if (o.vaardigheid) small.innerHTML = o.mag ? `${o.kost}${px("bliksem", 1)}` : (o.waarom ?? "");
      else { const r = OVERIG.find((x) => x[0] === id)?.[3] ?? ""; small.innerHTML = id === "schop" ? (o.mag ? `${Math.round(o.kans * 100)}% ${kosten(1, 1)}` : (o.waarom ?? "")) : r; }
    }
  }

  // het getal met een flits als het verandert (zoals in de HUD)
  function zetGetal(e, nu, max, voor) {
    e.innerHTML = `${nu}<small>/${max}</small>`;
    e.classList.toggle("laag", nu <= max * 0.25);
    if (voor == null || voor === nu) return;
    e.classList.remove("min", "plus"); void e.offsetWidth; e.classList.add(nu < voor ? "min" : "plus");
  }
  const laatst = {};
  return {
    laag: pult,
    portret: (w) => Z[w].querySelector("canvas"),
    bij(g) {
      for (const w of ["a", "b"]) {
        const s = g[w], z = Z[w], sleutel = `${s.naam}|${s.hp}|${s.maxHp}|${s.sta}|${s.maxSta}`;
        if (laatst[w] === sleutel) continue;
        const voor = laatst[w]?.split("|").map(Number); laatst[w] = sleutel;
        z.querySelector(".pnaam").textContent = s.naam.toUpperCase();
        // levensbalken zoals in een vechtspel, met het getal erin
        z.querySelector(".hp i").style.width = `${Math.max(0, (s.hp / s.maxHp) * 100)}%`;
        z.querySelector(".sta i").style.width = `${Math.max(0, (s.sta / s.maxSta) * 100)}%`;
        z.querySelector(".hp").classList.toggle("laag", s.hp <= s.maxHp * 0.25);
        zetGetal(z.querySelector(".hp .nr"), s.hp, s.maxHp, voor?.[1]);
        zetGetal(z.querySelector(".sta .nr"), s.sta, s.maxSta, voor?.[3]);
      }
      const p = Math.max(-100, Math.min(100, g.publiek));
      Object.assign(meter.style, p >= 0 ? { left: "50%", right: `${50 - p / 2}%`, background: "" } : { right: "50%", left: `${50 + p / 2}%`, background: "#d8454a" });
      publiek.classList.toggle("vol", Math.abs(p) >= 100);
    },
    knoppen(aan, o) {
      magKiezen = aan; opties = o ?? opties;
      pult.classList.toggle("wacht", !aan);
      vul();
    },
    sluit() {},
    // na afloop: de knoppen van de uitslag (naar het kamp, nog een keer …) in plaats van de besturing
    uitslag(knoppen) {
      knoppenVak.replaceChildren(el("div", { className: "puitslag" }, ...knoppen.map(([tekst, actie, hoofd]) => knop(tekst, actie, { hoofd, klas: "vol" }))));
    },
  };
}

// Meerdere HUD's tegelijk voeden (de HUD op het podium en het pult): zelfde vorm als maakHud().
export const samen = (...huds) => ({
  portretten: (w) => huds.map((h) => h.portret(w)).filter(Boolean),
  bij: (g) => huds.forEach((h) => h.bij(g)),
  knoppen: (aan, o) => huds.forEach((h) => h.knoppen(aan, o)),
  sluit: () => huds.forEach((h) => h.sluit()),
  uitslag: (k) => huds.forEach((h) => h.uitslag?.(k)),
});
