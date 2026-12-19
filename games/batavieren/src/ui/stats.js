// Alle getallen in beeld: van een item (winkel) en van je strijder (strijderscherm, winkel).
// Een nieuwe stat? Zet hem in WAPENS/PANTSER (spel/regels.js) en voeg hier één regel toe.
import { el } from "../kern/dom.js";
import { WAPENS, ZONES, SOORTEN, TANK, BREEKT, bescherming, beschermingPerZone, vaardighedenVan } from "../spel/regels.js";
import { VAARDIGHEDEN } from "../spel/vaardigheden.js";
import { vechtwaarden, heelAan } from "../spel/winkel.js";
import { SKILLS, levels, totaalLevel, strijdniveau } from "../spel/skills.js";
import { aanpassingTekst, kenmerkenVan, kostMaal } from "../spel/kenmerken.js";
import { exemplaar, itemVan, waarden, isLeeg, zeldzaamVan } from "../spel/inventaris.js";
import { icoon } from "./pixel.js";
import { balk } from "./onderdelen.js";

export const STATNAAM = { hp: "leven", sta: "uithouding", kracht: "kracht", beh: "behendigheid", charisma: "charisma" };
export const pct = (v) => `${Math.round(v * 100)}%`;
const CAT = { speer: "speer", zwaard: "zwaard", knots: "knots", bijl: "bijl", vuist: "vuisten" };
export const bonusTekst = (b = {}) => Object.entries(b).map(([k, v]) => `${v > 0 ? "+" : "−"}${Math.abs(v)} ${STATNAAM[k]}`).join(" · ");
// hoe vol een balkje is: de hoogste weerstand die er ongeveer is, per schadesoort
const WEER_MAX = { snij: 6, doorboor: 5.5, stomp: 3.5, vuur: 2 };
const delenTekst = (delen) => Object.entries(delen).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${SOORTEN[k]?.kort.toLowerCase() ?? k} ${pct(v)}`).join(" · ");
const zonesTekst = (dekt) => Object.entries(dekt).map(([z, v]) => `${ZONES[z].naam.toLowerCase()} ${pct(v)}`).join(", ");

// De balkjes van een wapen.
export function wapenRijen(W) {
  return [
    el("div", { className: "skop", textContent: `${W.schade[0]}–${W.schade[1]} schade · ${W.bereik === 2 ? "lang bereik (2 vakken)" : "kort bereik"} · ${CAT[W.cat]}` }),
    // wat je met dit wapen extra kunt (spel/vaardigheden.js)
    ...vaardighedenVan(W).map((id) => VAARDIGHEDEN[id]).filter(Boolean).map((V) => el("div", { className: "ibonus vaardig", title: V.uitleg }, icoon(V.icoon ?? "bliksem", 1.5), el("span", { textContent: `${V.naam}: ${V.uitleg}` }))),
    ...Object.entries(SOORTEN).filter(([k]) => W.delen[k]).map(([k, S]) => balk(S.naam, W.delen[k], pct(W.delen[k]), `Deel van de klap: ${S.uitleg}`)),
    balk("Door pantser", W.door, pct(W.door), "Welk deel van het pantser van de ander niet telt."),
    balk("Pantser breken", W.breek / 6, W.breek >= BREEKT ? "in één klap" : `${W.breek}`, `Vanaf ${BREEKT} slaat een treffer pantser in één keer kapot (anders kost elke treffer het pantser één klap).`),
    balk("Door schild", W.schild / 0.5, pct(W.schild), "Hoeveel van een blok het wapen alsnog doorslaat."),
    balk("Kritiek", W.krit / 0.2, pct(W.krit), "Kans op een kritieke treffer (×1,6)."),
    balk("Verdoven", W.verdoof / 0.2, pct(W.verdoof), "Kans dat de ander een beurt overslaat."),
  ];
}
// De balkjes van pantser of kleding.
export function pantserRijen(P) {
  const r = [el("div", { className: "skop", textContent: `Dekt ${zonesTekst(P.dekt)}` }),
    // bijzondere soorten (vuur) alleen als het er iets tegen doet
    ...Object.entries(SOORTEN).filter(([k, S]) => !S.bijzonder || P.weer[k] > 0).map(([k, S]) => balk(`Tegen ${S.kort.toLowerCase()}`, (P.weer[k] ?? 0) / (WEER_MAX[k] ?? 6), `−${Math.round((P.weer[k] ?? 0) * (P.vast ? 1 : TANK) * 10) / 10}`, `Zoveel minder schade van een klap die erop valt, als die helemaal ${S.naam.toLowerCase()} is.`))];
  if (P.vast) r.push(el("div", { className: "ibonus sier", textContent: "Kleding: houdt altijd een beetje tegen" }));
  else r.push(balk("Houdt", (P.houdt ?? 1) / 2, `${P.houdt ?? 1} ${(P.houdt ?? 1) === 1 ? "klap" : "klappen"}`, `Vangt per gevecht zoveel klappen stevig op (×${TANK}), daarna ligt het eraf. Na het gevecht is het weer heel.`));
  return r;
}

// Alle getallen van een exemplaar (of een item uit de catalogus): wapen, schild, pantser of kleding.
export function itemStats(x, save) {
  if (!x?.basis) x = exemplaar(save, x?.id);           // een item uit de catalogus
  const it = itemVan(x), w = waarden(x), rijen = [];
  if (w.wapen) rijen.push(...wapenRijen(w.wapen));
  else if (it.slot === "schild") rijen.push(balk("Blokt", 1 - w.blok, pct(1 - w.blok), "Hoeveel schade het tegenhoudt als je verdedigt."));
  if (w.pantser) rijen.push(...pantserRijen(w.pantser));
  const b = bonusTekst(w.bonus);
  if (b) rijen.push(el("div", { className: "ibonus", textContent: b }));
  // aanpassingen per kenmerk (spel/kenmerken.js): "Rennen kost 15% minder"
  for (const a of w.aanpassingen ?? []) rijen.push(el("div", { className: "ibonus kenmerk", textContent: aanpassingTekst(a) }));
  if (!rijen.length && !isLeeg(it.id)) rijen.push(el("div", { className: "ibonus sier", textContent: "Alleen voor de sier" }));
  return el("div", { className: "istats" }, ...rijen);
}

// Een stukje geschiedenis bij een item (data/geschiedenis.js).
export const historie = (it) => (it?.geschiedenis ? el("p", { className: "historie" }, icoon("rol", 2), el("span", { textContent: it.geschiedenis })) : null);
// Wat het soort ding is: "Zeldzaam · Wapen (speer) · niveau 2".
const SOORTNAAM = { wapen: "Wapen", schild: "Schild", helm: "Helm", pantser: "Borstpantser", armen: "Armen", benen: "Benen", boven: "Bovenkleding", onder: "Broek", schoenen: "Schoenen", mantel: "Mantel", sieraad: "Sieraad" };
export const soortTekst = (x) => { const it = itemVan(x), w = waarden(x); return [zeldzaamVan(x).naam, `${SOORTNAAM[it.slot]}${w.wapen ? ` (${CAT[w.wapen.cat]})` : ""}`, x.niveau ? `niveau ${x.niveau}` : ""].filter(Boolean).join(" · "); };
// De belangrijkste waarde van een exemplaar, kort, met een icoontje (tegels in de inventaris).
const STATICOON = { hp: "hart", sta: "bliksem", kracht: "vuist", beh: "voet", charisma: "blij" };
export function kernWaarde(x) {
  const it = itemVan(x), w = waarden(x), r = (v) => Math.round(v * 10) / 10;
  const gem = (P) => r(Object.values(P.weer).reduce((a, b) => a + b, 0) / Object.keys(P.weer).length);
  if (w.wapen) return { icoon: "zwaard", tekst: `${w.wapen.schade[0]}-${w.wapen.schade[1]}`, uitleg: "schade" };
  if (it.slot === "schild" && !isLeeg(it.id)) return { icoon: "schild", tekst: pct(1 - w.blok), uitleg: "blokt" };
  if (w.pantser && !w.pantser.vast) return { icoon: "pantser", tekst: `${gem(w.pantser)}`, uitleg: "gemiddelde weerstand" };
  const [k, v] = Object.entries(w.bonus)[0] ?? [];
  if (k) return { icoon: STATICOON[k], tekst: `${v > 0 ? "+" : ""}${v}`, uitleg: STATNAAM[k] };
  if (w.pantser) return { icoon: "pantser", tekst: `${gem(w.pantser)}`, uitleg: "gemiddelde weerstand" };
  return null;
}

// Alles van je strijder, in blokken (lichaam, wapen, verdediging). straks: een andere uitrusting om mee te vergelijken (▲▼).
export function strijderStats(save, { aan = heelAan(save), straks = null } = {}) {
  const nu = vechtwaarden(save, aan), na = straks ? vechtwaarden(save, straks) : nu;
  const W0 = nu.W ?? WAPENS[nu.wapen], W = na.W ?? WAPENS[na.wapen], b0 = bescherming(nu.stukken), b1 = bescherming(na.stukken);
  const pijl = (a, b, omgekeerd) => { const d = (b - a) * (omgekeerd ? -1 : 1); return d ? el("span", { className: d > 0 ? "beter" : "slechter", textContent: d > 0 ? " ▲" : " ▼" }) : null; };
  const rij = (label, a, b, fmt = (v) => v, omgekeerd = false, uitleg = "") => el("tr", { title: uitleg }, el("td", { textContent: label }), el("td", {}, `${fmt(b)}`, pijl(a, b, omgekeerd)));
  // elk stuk is een eigen tabelletje, zodat ze naast elkaar kunnen staan (kolommen in de CSS)
  const sectie = (t, ...rijen) => el("table", { className: "stattabel" }, el("tr", { className: "sectie" }, el("td", { colSpan: 2, textContent: t })), ...rijen);
  const zones = beschermingPerZone(na.stukken);
  return el("div", { className: "statblokken" },
    sectie("Lichaam",
      rij("Leven", nu.hp, na.hp), rij("Uithouding", nu.sta, na.sta), rij("Kracht", nu.kracht, na.kracht, (v) => v, false, "Elke punt kracht: +0,5 schade per klap"),
      rij("Behendigheid", nu.beh, na.beh, (v) => v, false, "Elke punt: 2% vaker raak en 2% minder vaak geraakt"), rij("Charisma", nu.charisma, na.charisma, (v) => v, false, "Hoe snel het publiek je kant kiest")),
    // wat je acties kosten, met je uitrusting en skills (alleen wat afwijkt van gewoon)
    ...(() => {
      const KOST = [["Rennen", "renvooruit"], ["Lopen", "vooruit"], ["Snel", "snel"], ["Zwaar", "zwaar"], ["Schoppen", "schop"]];
      const r = KOST.filter(([, t]) => kostMaal(nu, kenmerkenVan(t)) !== 1 || kostMaal(na, kenmerkenVan(t)) !== 1)
        .map(([l, t]) => rij(`${l} kost`, kostMaal(nu, kenmerkenVan(t)), kostMaal(na, kenmerkenVan(t)), (v) => pct(v), true, "Hoeveel uithouding, vergeleken met gewoon"));
      return r.length ? [sectie("Acties", ...r)] : [];
    })(),
    sectie(`Wapen: ${W.naam}`,
      rij("Schade", W0.schade[0] + nu.kracht * 0.5, W.schade[0] + na.kracht * 0.5, () => `${W.schade[0] + na.kracht * 0.5}–${W.schade[1] + na.kracht * 0.5}`),
      rij("Bereik", W0.bereik, W.bereik, (v) => (v === 2 ? "2 vakken" : "1 vak")),
      rij("Soort", 0, 0, () => delenTekst(W.delen), false, "Uit welke schadesoorten een klap bestaat"), rij("Door pantser", W0.door, W.door, pct, false, "Welk deel van het pantser van de ander niet telt"),
      rij("Pantser breken", W0.breek, W.breek), rij("Door schild", W0.schild, W.schild, pct),
      rij("Kritiek", W0.krit, W.krit, pct), rij("Verdoven", W0.verdoof, W.verdoof, pct)),
    sectie("Verdediging",
      rij("Schild blokt", nu.blok, na.blok, (v) => pct(1 - v), true),
      ...Object.entries(SOORTEN).filter(([k, S]) => !S.bijzonder || b0[k] > 0 || b1[k] > 0).map(([k, S]) => rij(`Gem. tegen ${S.kort.toLowerCase()}`, b0[k], b1[k], (v) => `−${v}`, false, `Gemiddeld minder schade per klap die helemaal ${S.naam.toLowerCase()} is, over je hele lichaam`)),
      ...Object.entries(ZONES).map(([z, Z]) => rij(`${Z.naam} (${pct(Z.kans)} van de klappen)`, 0, 0, () => Object.keys(SOORTEN).map((k) => `−${zones[z][k]}`).join(" / "), false, `Tegen ${Object.values(SOORTEN).map((S) => S.kort.toLowerCase()).join(" / ")}`))));
}

// Je uitrusting stuk voor stuk, met hoe heel het nog is.
export function uitrustingLijst(save, plaatje) {
  return el("div", { className: "uitlijst" }, ...Object.values(save.aan).map((ref) => {
    const x = exemplaar(save, ref), it = itemVan(x); if (!it || isLeeg(it.id)) return null;
    const doek = el("canvas", { className: "iplaatje klein" });
    plaatje?.(doek, x);
    return el("div", { className: "uitrij" }, doek, el("div", {}, el("b", { textContent: it.naam }), korteStats(x)));
  }));
}
// Eén regel over een exemplaar (lijsten, inventaris).
export function korteStats(x) {
  const it = itemVan(x), w = waarden(x);
  if (w.wapen) return el("small", { textContent: `${w.wapen.schade.join("–")} schade · ${delenTekst(w.wapen.delen)} · ${w.wapen.bereik === 2 ? "lang" : "kort"}` });
  if (it.slot === "schild") return el("small", { textContent: `blokt ${pct(1 - w.blok)}` });
  if (w.pantser && !w.pantser.vast) return el("small", { textContent: `pantser · houdt ${w.pantser.houdt ?? 1} · dekt ${zonesTekst(w.pantser.dekt)}` });
  return el("small", { textContent: w.pantser ? `kleding · dekt ${zonesTekst(w.pantser.dekt)}` : bonusTekst(w.bonus) || "voor de sier" });
}

// Je skills op één regel: "Strijdniveau 9 · Aanval 12 · Kracht 4 · … (totaal 61)" (alleen wat je al kunt trainen).
export const skillsTekst = (save) => `Strijdniveau ${strijdniveau(save)} · ${Object.entries(levels(save)).filter(([id]) => !SKILLS[id].later).map(([id, L]) => `${SKILLS[id].naam} ${L}`).join(" · ")} (totaal ${totaalLevel(save)})`;
