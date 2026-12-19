// Speelt duizenden gevechten tussen twee computerspelers en controleert de balans:
// elk gevecht eindigt, de eerste tegenstander is te verslaan, de laatste niet zonder meer,
// en met skill-levels en betere uitrusting uit het kamp lukt dat wel.
import fs from "node:fs";
import { maakStrijder, tegenStrijder, WAPENS, PANTSER, ZONES, bescherming } from "../src/spel/regels.js";
import { maakGevecht, doe, opties, afstand, vijanden, trefkans, FOCUS, OPEN } from "../src/spel/strijd.js";
import { kiesActie } from "../src/spel/ai.js";
import { toeval } from "../src/spel/toeval.js";
import { speelNa, stand } from "../src/spel/naspel.js";
import { bouwOpzet } from "../src/data/gevechten.js";
import { VAARDIGHEDEN } from "../src/spel/vaardigheden.js";
import { WAPENSOORTEN } from "../src/spel/regels.js";
import { MONSTERS } from "../src/data/monsters.js";
import { vrijTegen, vrijGroei } from "../src/data/vrijspel.js";
import { ITEM, ITEMS, vulAan, vechtwaarden, lookUitrusting, heelAan } from "../src/spel/winkel.js";
import { geef, verkoop, waarden, exemplaar, heeft, verfVan, basisVan } from "../src/spel/inventaris.js";
import { xpVan, geefXp, levelVan, XP_VOOR, vanTraining, totaalLevel, MAX_LEVEL, SKILLS, levels, migreerXp, eisMist, aanpassingenOp, strijdniveau } from "../src/spel/skills.js";
import { handel, Nee } from "../src/spel/handelingen.js";
import { kostVan } from "../src/spel/kenmerken.js";
import { MOVESETS, MAX_GEKOZEN, leer, gekozenMoves } from "../src/spel/moves.js";
import { MODS } from "../src/spel/mods.js";
import { bosman, WOUD, woudTegen, STAD, AANKOMST } from "../src/data/verhaal.js";
import { PLEKKEN, route } from "../src/data/kaart.js";
import { PROLOOG_SPELER } from "../src/data/gebied/woud.regels.js";

let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
let fout = 0;
const faal = (m) => { console.error("✗ " + m); fout++; };
// een speler (team a) en een gevecht tussen twee strijders, met een seed uit rnd (zelfde reeks elke keer)
const A = (o) => maakStrijder({ id: "a", team: "a", naam: "A", ...o });
// oude training (kracht n, hp n, ...) als skill-xp: het level dat die training vroeger waard was
const train = (s, t) => { s.training = t; vanTraining(s); return s; };
const duel = (a, b, baan = 9) => maakGevecht({ strijders: [a, b], baan, seed: (rnd() * 2 ** 32) >>> 0 });

function winkans(save, n, N = 1500, naakt = false, baan = 9) {
  const me = vechtwaarden(save, naakt ? {} : save.aan), t = typeof n === "object" ? n : n === "bos" ? bosman(save, (a) => lookUitrusting(save, a)) : typeof n === "string" ? woudTegen(+n.slice(5), save, (a) => lookUitrusting(save, a)) : STAD[n];
  if (n === "bos") Object.assign(me, { hp: Math.min(me.hp, PROLOOG_SPELER.hp), sta: Math.min(me.sta, PROLOOG_SPELER.sta) });
  let winst = 0, mijn = 0;
  for (let i = 0; i < N; i++) {
    const g = duel(A({ naam: "Speler", ...me, x: 1 }), tegenStrijder(t, { x: baan - 2 }), baan);
    let stappen = 0;
    while (!g.klaar && stappen++ < 600) { if (g.beurt === "a") mijn++; doe(g, kiesActie(g, g.beurt)); }
    if (!g.klaar) { faal(`gevecht tegen ${t.naam} eindigt niet`); return 0; }
    if (g.klaar === "a") winst++;
  }
  winkans.beurten = mijn / N;
  return Math.round((winst / N) * 100);
}

// elk gebied in data/gebieden.js heeft een plek op de kaart, en elke plek is bereikbaar vanaf het woud
const gebieden = fs.readFileSync(new URL("../src/data/gebieden.js", import.meta.url), "utf8");
const ids = [...gebieden.matchAll(/from "\.\/gebied\/(\w+)\.js"/g)].map((m) => m[1]).filter((id) => id !== "later");
const later = [...fs.readFileSync(new URL("../src/data/gebied/later.js", import.meta.url), "utf8").matchAll(/"(\w+)"/g)].map((m) => m[1]);
for (const id of [...ids, ...later]) if (!PLEKKEN[id]) faal(`gebied ${id} staat niet op de kaart (data/kaart.js)`);
for (const id of Object.keys(PLEKKEN)) if (id !== "woud" && !route("woud", id).length) faal(`${id} is niet bereikbaar vanaf het woud`);
for (const id of Object.keys(PLEKKEN)) if (![...ids, ...later].includes(id)) faal(`plek ${id} hoort bij geen gebied`);
// elk verhaal heeft vier mensen: drie uitdagers en (als laatste) een baas, elk met een stem
for (const [naam, lijst] of [["woud", WOUD], ["noviomagus", STAD]]) {
  if (lijst.length !== 4 || !lijst.at(-1).baas || lijst.slice(0, -1).some((t) => t?.baas)) faal(`het verhaal van ${naam} is geen 3 uitdagers + baas`);
  for (const t of lijst) if (t && !t.stem) faal(`${t.naam} heeft geen stem`);
}
// elke verhaalregel heeft een opname (public/audio/stem)
{
  const h = (t) => { let x = 5381; for (const c of t) x = ((x * 33) ^ c.codePointAt(0)) >>> 0; return x.toString(36); };
  const heb = new Set(JSON.parse(fs.readFileSync(new URL("../src/data/stemmen.json", import.meta.url), "utf8")));
  for (const t of [...WOUD, ...STAD]) for (const r of [...(t?.intro ?? []), ...(t?.na ?? [])]) if (!heb.has(h(r))) faal(`geen opname voor "${r}"`);
  for (const r of Object.values(AANKOMST)) if (!heb.has(h(r)) || !fs.existsSync(new URL(`../public/audio/stem/${h(r)}.mp3`, import.meta.url))) faal(`geen opname voor "${r}"`);
}

// alle items bestaan in de juiste lagen en de startuitrusting is gratis
for (const i of ITEMS) if (!i.slot || !i.look) faal(`item ${i.id} mist slot of look`);
const nieuw = vulAan({});
for (const id of Object.values(nieuw.aan)) if (!heeft(nieuw, id) || ITEM[id].prijs) faal(`startitem ${id} is niet in bezit of niet gratis`);

// het eerste gevecht in het bos (naakt, vuisten) moet een nieuwe strijder meestal winnen
const bos = winkans(nieuw, "bos", 1500, true);
console.log(`  naakte nieuwe strijder tegen ${bosman(nieuw, (a) => lookUitrusting(nieuw, a)).naam}: ${bos}% in ${winkans.beurten.toFixed(1)} beurten`);
if (bos < 75 || bos > 97) faal("het gevecht in het bos is niet goed in balans");
// en kort: het is het allereerste gevecht
if (winkans.beurten > 14) faal(`het gevecht in het bos duurt te lang (${winkans.beurten.toFixed(1)} beurten)`);

// gebied 1, het woud: oplopend, en de baas vraagt om wat training of uitrusting
const woud = WOUD.map((_, n) => (n ? winkans(nieuw, `woud:${n}`) : null));
WOUD.forEach((_, n) => n && console.log(`  nieuwe strijder tegen ${woudTegen(n, nieuw, (a) => lookUitrusting(nieuw, a)).naam}: ${woud[n]}%`));
if (woud[1] < 65) faal("de eerste tegenstander in het woud is te zwaar");
if (woud.at(-1) > 40) faal("de baas van het woud is te makkelijk zonder training");
const geoefend = vulAan({}); Object.assign(geoefend.aan, { helm: "kap" }); train(geoefend, { kracht: 2 });
const b = winkans(geoefend, `woud:${WOUD.length - 1}`);
console.log(`  met kap en kracht level ${levelVan(geoefend.xp.kracht)} tegen de baas: ${b}%`);
if (b < 42) faal("training en uitrusting helpen te weinig tegen de baas van het woud");

// gebied 2, Noviomagus: Titus is te doen, Ursus de kampioen vraagt flink wat training
const kansen = STAD.map((t, n) => winkans(nieuw, n));
STAD.forEach((t, n) => console.log(`  nieuwe strijder tegen ${t.naam}: ${kansen[n]}%`));
if (kansen[0] < 55) faal("Titus is te zwaar voor een nieuwe strijder");
if (kansen.at(-1) > 25) faal("Ursus is te makkelijk voor een nieuwe strijder");

// Een strijder die ~400 sestertii heeft uitgegeven moet de centurio aankunnen; voor Ursus moet meer.
const ervaren = vulAan({});
Object.assign(ervaren.aan, { pantser: "leer", helm: "kap" });
train(ervaren, { kracht: 3, hp: 2, beh: 1 });
const k = winkans(ervaren, 2);
console.log(`  ervaren strijder (leer, kap, totaal level ${totaalLevel(ervaren)}) tegen ${STAD[2].naam}: ${k}%`);
if (k < 40) faal("training en uitrusting helpen te weinig tegen Marcus");
const u = winkans(ervaren, 3);
console.log(`  ervaren strijder tegen ${STAD[3].naam}: ${u}%`);
const sterk = vulAan({});
Object.assign(sterk.aan, { pantser: "malien", helm: "galea", wapen: "bijl" });
train(sterk, { kracht: 5, hp: 4, beh: 3, sta: 2 });
const us = winkans(sterk, 3);
console.log(`  sterke strijder (maliën, galea, bijl, veel training) tegen ${STAD[3].naam}: ${us}%`);
if (us < 45) faal("ook een sterke strijder maakt te weinig kans tegen Ursus");

// vrij spel: zo sterk als de baas van het vorige gebied, voorspelbaar en langzaam sterker
const novio = { id: "noviomagus", vrij: { niveau: { hp: 72, sta: 60, kracht: 4, beh: 4, pantser: 1, charisma: 4 }, beloning: 36 } };
const vs = (w, p) => vrijTegen({ vrij: { noviomagus: { w, p } } }, novio);
if (JSON.stringify(vs(0, 5)) !== JSON.stringify(vs(0, 5))) faal("vrij spel: zelfde ronde geeft een andere tegenstander");
if (vs(0, 5).naam === vs(0, 6).naam && vs(0, 6).naam === vs(0, 7).naam) faal("vrij spel: tegenstanders verschillen niet");
const vrij0 = Math.round(Array.from({ length: 12 }, (_, p) => winkans(geoefend, vs(0, p), 200)).reduce((a, b) => a + b) / 12);
const vrij20 = Math.round(Array.from({ length: 12 }, (_, p) => winkans(ervaren, vs(20, p), 200)).reduce((a, b) => a + b) / 12);
console.log(`  vrij spel in Noviomagus: geoefende strijder ${vrij0}%, ervaren strijder na 20 vrije overwinningen (×${vrijGroei(20).toFixed(2)}) ${vrij20}%`);
if (vrij0 < 25 || vrij0 > 75) faal("vrij spel in Noviomagus is niet vergelijkbaar met de baas van het woud");

// wapens en pantser: elk wapen bestaat als plaatje, knotsen zijn beter tegen zwaar pantser dan zwaarden
{
  const fig = fs.readFileSync(new URL("../src/spel/figuur.js", import.meta.url), "utf8");
  const heeftPlaatje = (id) => new RegExp(`\\b${id}: \\{ naam:`).test(fig);
  for (const id of Object.keys(WAPENS)) if (!heeftPlaatje(id)) faal(`wapen ${id} heeft geen plaatje in spel/figuur.js`);
  for (const id of Object.keys(PANTSER)) if (!heeftPlaatje(id)) faal(`pantser ${id} heeft geen plaatje in spel/figuur.js`);
  for (const i of ITEMS) if (i.slot === "wapen" && !WAPENS[i.look.id]) faal(`item ${i.id} heeft geen wapenwaarden`);
  for (const i of ITEMS) if (!i.buit && !i.waar?.length) faal(`item ${i.id} ligt in geen enkele winkel`);
  for (const g of ["woud", "noviomagus"]) for (const w of ["smid", "kleermaker"]) if (ITEMS.filter((i) => i.winkel === w && i.waar.includes(g) && i.prijs > 0).length < 5) faal(`te weinig te koop bij de ${w} in ${g}`);
  // gemiddelde schade van een normale klap op een legionair met lorica (zonder publiek)
  const legionair = { naam: "L", uitrusting: { pantser: { id: "lorica" }, helm: { id: "galea" } }, stats: { hp: 9999, sta: 999, kracht: 4, beh: 4, charisma: 0, blok: 0.45 } };
  const gem = (wapen) => {
    let tot = 0, n = 0;
    for (let i = 0; i < 4000; i++) {
      const g = duel(A({ naam: "A", wapen, kracht: 4, beh: 30, x: 3 }), tegenStrijder(legionair, { x: 4 }));
      const ev = doe(g, "normaal").find((e) => e.type === "aanval" && e.raak); if (ev) { tot += ev.schade; n++; }
    }
    return tot / n;
  };
  const d = Object.fromEntries(["gladius", "spatha", "knots", "vleugel", "framea"].map((w) => [w, gem(w)]));
  console.log(`  gemiddelde klap op lorica + galea: ${Object.entries(d).map(([w, v]) => `${w} ${v.toFixed(1)}`).join(", ")}`);
  if (d.vleugel <= d.gladius) faal("een vleugelknots doet tegen lorica niet meer dan een gladius");
  // pantser houdt 1 of 2 klappen stevig vast en valt er dan af (gemikt op de romp, met een gladius)
  const raakRomp = (g) => { let n = 0, af = false; for (let i = 0; i < 80 && !af; i++) { g.beurt = "a"; g.s.a.sta = 99; g.s.a.reeks = 0; const ev = doe(g, { type: "normaal", zone: "romp" }); if (ev.some((e) => e.type === "aanval" && e.raak && e.stuk)) n++; af = ev.some((e) => e.type === "pantserweg"); } return [af, n]; };
  {
    const g = duel(A({ naam: "A", wapen: "gladius", kracht: 6, beh: 30, x: 3 }), tegenStrijder({ ...legionair, uitrusting: { pantser: { id: "leer" } } }, { x: 4 }));
    const [af, n] = raakRomp(g);
    if (!af || n !== 1) faal(`leer valt er niet na één klap af (${n})`);
    if (g.s.b.stukken.some((p) => !p.vast)) faal("afgevallen pantser zit er nog");
    const g2 = duel(A({ naam: "A", wapen: "gladius", kracht: 6, beh: 30, x: 3 }), tegenStrijder({ ...legionair, uitrusting: { pantser: { id: "lorica" } } }, { x: 4 }));
    const [af2, n2] = raakRomp(g2);
    if (!af2 || n2 !== 2) faal(`een lorica houdt geen twee klappen (${n2})`);
    const g3 = duel(A({ naam: "A", wapen: "hamer", kracht: 6, beh: 30, x: 3 }), tegenStrijder({ ...legionair, uitrusting: { pantser: { id: "lorica" } } }, { x: 4 }));
    const [, n3] = raakRomp(g3);
    if (n3 !== 1) faal(`een hamer slaat een lorica niet in één keer kapot (${n3})`);
  }
  // na het gevecht is alles weer heel: er is geen slijtage meer
  {
    const s = vulAan({}); s.aan.pantser = geef(s, "leer").uid;
    if (vechtwaarden(s, heelAan(s)).stukken.filter((p) => !p.vast).length !== 1) faal("pantser doet niet mee na een gevecht");
  }
  // mikken: op het hoofd is lastiger te raken maar doet meer; zonder helm nog meer
  {
    const g = duel(A({ x: 3 }), maakStrijder({ id: "b", team: "b", naam: "B", x: 4 }));
    if (!(trefkans(g, g.s.a, g.s.b, "normaal", "hoofd") < trefkans(g, g.s.a, g.s.b, "normaal", "romp"))) faal("op het hoofd mikken is niet lastiger dan op de romp");
    const gem = (helm) => { let t = 0, n = 0; for (let i = 0; i < 3000; i++) { const g = duel(A({ wapen: "gladius", beh: 30, x: 3 }), tegenStrijder({ ...legionair, uitrusting: helm ? { helm: { id: "galea" } } : {} }, { x: 4 })); const e = doe(g, { type: "normaal", zone: "hoofd" }).find((e) => e.type === "aanval" && e.raak); if (e) { t += e.schade; n++; if (e.zone !== "hoofd") faal("de klap valt niet waar je op mikt"); } } return t / n; };
    const met = gem(true), zonder = gem(false);
    console.log(`  op het hoofd: ${met.toFixed(1)} met galea, ${zonder.toFixed(1)} zonder`);
    if (zonder < met * 1.5) faal("zonder helm doet een klap op het hoofd niet veel meer");
  }
  // verdedigen geeft alleen adem als niemand je raakt
  {
    const g = duel(A({ x: 3, sta: 60 }), maakStrijder({ id: "b", team: "b", naam: "B", x: 4, beh: 30 }));
    g.s.a.sta = 20; doe(g, "verdedig"); doe(g, "uitdagen");
    const rustig = doe(g, "uitdagen").find((e) => e.type === "herstel" && e.adem);
    if (!rustig) faal("verdedigen zonder geraakt te worden geeft geen adem");
    let geraakt = 0, adem = 0;
    for (let i = 0; i < 200; i++) {
      const h = duel(A({ x: 3 }), maakStrijder({ id: "b", team: "b", naam: "B", x: 4, beh: 30 }));
      h.s.a.sta = 20; doe(h, "verdedig"); const raak = doe(h, "normaal").some((e) => e.type === "aanval" && e.raak && e.wie === "b"); const kreeg = doe(h, "uitdagen").some((e) => e.type === "herstel" && e.adem);
      if (raak) { geraakt++; if (kreeg) adem++; }
    }
    if (!geraakt || adem) faal(`wie geraakt wordt terwijl hij verdedigt, krijgt toch adem (${adem}/${geraakt})`);
  }
  // zones tellen op tot 1, elk stuk dekt een bestaande zone, en zwaar pantser deukt eerst zichtbaar voor het eraf valt
  if (Math.abs(Object.values(ZONES).reduce((t, z) => t + z.kans, 0) - 1) > 1e-9) faal("de kansen van de zones tellen niet op tot 1");
  for (const [id, P] of Object.entries(PANTSER)) for (const z of Object.keys(P.dekt)) if (!ZONES[z]) faal(`${id} dekt een onbekende zone ${z}`);
  for (const i of ITEMS) if (PANTSER[i.look.id] && !PANTSER[i.look.id].vast && !ITEM[`geen-${i.slot}`]) faal(`slot ${i.slot} heeft geen "geen-${i.slot}" (nodig als het kapot is)`);
  {
    const g2 = duel(A({ naam: "A", wapen: "gladius", kracht: 6, beh: 30, x: 3 }), tegenStrijder({ ...legionair, uitrusting: { pantser: { id: "lorica" } } }, { x: 4 }));
    let deuk = false; for (let i = 0; i < 200 && g2.s.b.stukken.length; i++) { g2.beurt = "a"; g2.s.a.sta = 99; deuk ||= doe(g2, "zwaar").some((e) => e.deuk); }
    if (!deuk) faal("pantser deukt niet zichtbaar voordat het eraf valt");
  }
  const wb = bescherming(vechtwaarden(Object.assign(vulAan({}), { aan: { ...vulAan({}).aan, pantser: "wambuis" } })).stukken), lb = bescherming(vechtwaarden(Object.assign(vulAan({}), { aan: { ...vulAan({}).aan, pantser: "leer" } })).stukken);
  console.log(`  bescherming wambuis ${wb.snij}/${wb.doorboor}/${wb.stomp}, leren borststuk ${lb.snij}/${lb.doorboor}/${lb.stomp} (snij/prik/stomp)`);
  if (wb.stomp <= lb.stomp) faal("een gewatteerd wambuis beschermt niet beter tegen stomp dan leer");
  // elk wapen bestaat uit schadesoorten die samen 1 zijn, elk pantser heeft tegen elke soort een weerstand
  for (const [id, W] of Object.entries(WAPENS)) if (Math.abs(Object.values(W.delen).reduce((a, b) => a + b, 0) - 1) > 1e-9) faal(`de delen van ${id} tellen niet op tot 1`);
  for (const [id, P] of Object.entries(PANTSER)) for (const k of ["snij", "stomp", "doorboor"]) if (!(P.weer[k] >= 0)) faal(`${id} heeft geen weerstand tegen ${k}`);
  // speren (doorboren) doen het tegen maliën beter dan zwaarden (snijden), tegen een wambuis minder dan knotsen (stomp)
  {
    const klap = (wapen, pantser) => { const T = { ...legionair, uitrusting: { pantser: { id: pantser } } }; let tot = 0, n = 0;
      for (let i = 0; i < 4000; i++) { const g = duel(A({ naam: "A", wapen, kracht: 4, beh: 30, x: 3 }), tegenStrijder(T, { x: 4 })); const e = doe(g, "normaal").find((e) => e.type === "aanval" && e.raak); if (e) { tot += e.schade / ((WAPENS[wapen].schade[0] + WAPENS[wapen].schade[1]) / 2); n++; } }
      return tot / n; };
    const sm = klap("seax", "malien"), hm = klap("hasta", "malien");
    console.log(`  tegen maliën (per gemiddelde wapenschade): seax ${sm.toFixed(2)}, hasta ${hm.toFixed(2)}`);
    if (hm <= sm) faal("een speer komt niet beter door maliën dan een snijwapen");
  }
  // oude saves (bezit, slijt, verf) worden exemplaren; wat je droeg blijft aan, met je kleuren
  {
    // opslag.js is voor de browser: een nep-localStorage zodat migreer hier ook draait
    const mem = {}; globalThis.localStorage ??= { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
    globalThis.location ??= { search: "", hostname: "localhost" };
    const { migreer, VERSIE } = await import("../src/kern/opslag.js");
    const oud = migreer({ v: 3, ch: { naam: "Oud" }, goud: 5, bezit: ["framea", "rond", "tuniek", "ruit", "sandalen", "leer", "kap", "mantel"], aan: { wapen: "framea", schild: "rond", pantser: "leer", helm: "kap", boven: "tuniek", onder: "ruit", schoenen: "sandalen", mantel: "mantel", sieraad: "geen-sieraad" },
      slijt: { leer: 12 }, verf: { boven: "#b8323a", trim: "#2e2a30", onder: "#d9b44a", mantel: "#2f5d8a", schild: "#6a3f8a", schild2: "#e4dcc6", patroon: "kruis" }, voortgang: { woud: 4 } });
    if (oud.v !== VERSIE || !oud.vlaggen || !oud.overleven || oud.bezit || oud.slijt || oud.verf) faal("migratie naar de nieuwste versie mist vlaggen/overleven of laat bezit/slijt/verf staan");
    if (exemplaar(oud, oud.aan.pantser)?.duur != null) faal("migratie: oude slijtage blijft in de save staan");
    if (oud.aan.armen !== "geen-armen" || oud.aan.helm !== "kap") faal("migratie: aan klopt niet meer");
    const v = verfVan(oud);
    if (v.boven !== "#b8323a" || v.trim !== "#2e2a30" || v.mantel !== "#2f5d8a" || v.schild2 !== "#e4dcc6" || v.patroon !== "kruis") faal("migratie: de kleuren zijn weg");
    if (migreer(JSON.parse(JSON.stringify(oud))).inventaris.length !== oud.inventaris.length) faal("nog eens migreren verandert de inventaris");
    // twee keer hetzelfde: twee exemplaren, elk met eigen kleur
    const tweede = geef(oud, "leer");
    if (tweede.uid === oud.aan.pantser || basisVan(tweede.uid) !== "leer") faal("tweede exemplaar heeft geen eigen uid");
    oud.aan.pantser = tweede.uid;
    // verkopen: een derde, wat je droeg gaat uit, gratis spul blijf je houden
    const goud = oud.goud, kreeg = verkoop(oud, tweede.uid);
    if (kreeg < 1 || kreeg > ITEM.leer.prijs / 3 || oud.goud !== goud + kreeg) faal(`verkopen geeft ${kreeg} goud`);
    if (oud.aan.pantser !== "geen-pantser") faal("verkocht pantser draag je nog");
    if (verkoop(oud, "framea") || !heeft(oud, "framea")) faal("gratis spul kun je verkopen of kwijtraken");
  }
  // niveau en mods veranderen de waarden van één exemplaar, en mods doen mee in het gevecht
  {
    const s = vulAan({}), x = geef(s, "gladius", { niveau: 3 });
    if (waarden(x).wapen.schade[1] <= WAPENS.gladius.schade[1] || WAPENS.gladius.schade[1] !== 12) faal("niveau maakt het wapen niet sterker (of verandert de catalogus)");
    MODS.test = { pas: (w) => { w.wapen.delen = { stomp: 1 }; }, bijRaak: ({ ik }) => { ik.geraakt = (ik.geraakt ?? 0) + 1; } };
    x.mods = [{ id: "test" }]; s.aan.wapen = x.uid;
    const vw = vechtwaarden(s);
    if (vw.W.delen.stomp !== 1 || vw.mods.length !== 1) faal("een mod past de wapenwaarden niet aan");
    const g = duel(A({ naam: "A", ...vw, beh: 40, x: 3 }), tegenStrijder({ ...STAD[0] }, { x: 4 }));
    for (let i = 0; i < 30 && !g.s.a.geraakt; i++) { g.beurt = "a"; g.s.a.sta = 99; doe(g, "normaal"); }
    if (!g.s.a.geraakt) faal("de haak bijRaak van een mod wordt niet aangeroepen");
    delete MODS.test;
  }
  // verdoofd: je slaat een beurt over
  const v = duel(A({ naam: "A", x: 3 }), maakStrijder({ id: "b", team: "b", naam: "B", x: 4 }));
  v.s.a.verdoofd = true; const ev = doe(v, "zwaar");
  if (ev[0]?.type !== "suf" || v.beurt !== "b") faal("verdoofd slaat geen beurt over");
}
// elke verkoper heeft 15 regels met een opname
{
  const { VERKOPERS, WINKELS } = await import("../src/data/winkels.js");
  const h = (t) => { let x = 5381; for (const c of t) x = ((x * 33) ^ c.codePointAt(0)) >>> 0; return x.toString(36); };
  const heb = new Set(JSON.parse(fs.readFileSync(new URL("../src/data/stemmen.json", import.meta.url), "utf8")));
  const alle = [];
  for (const [id, V] of Object.entries(VERKOPERS)) {
    const r = ["welkom", "niks", "gekocht", "duur", "dag"].flatMap((k) => V[k]);
    if (r.length !== 15) faal(`${V.naam} heeft ${r.length} regels in plaats van 15`);
    for (const t of r) if (!heb.has(h(t))) faal(`geen opname voor ${V.naam}: "${t}"`);
    alle.push(...r);
  }
  if (new Set(alle.map(h)).size !== alle.length) faal("twee verkopers delen een regel (en dus een opname)");
  for (const [g, W] of Object.entries(WINKELS)) for (const w of ["smid", "kleermaker"]) {
    if (!VERKOPERS[W[w]?.verkoper]) faal(`${g} heeft geen verkoper bij de ${w}`);
    if (!fs.existsSync(new URL(`../public${W[w].bg}`, import.meta.url))) faal(`achtergrond ${W[w].bg} bestaat niet`);
  }
}

// grotere arena's (11 en 13 vakken): gevechten eindigen nog steeds
for (const baan of [11, 13]) console.log(`  nieuwe strijder tegen ${STAD[1].naam} op ${baan} vakken: ${winkans(nieuw, 1, 800, false, baan)}%`);
// rennen en schoppen houden zich aan de baan
{
  const g = duel(A({ naam: "A", x: 1 }), maakStrijder({ id: "b", team: "b", naam: "B", x: 11 }), 13);
  doe(g, "renvooruit"); if (g.s.a.x !== 4) faal(`rennen gaat 3 vakken (staat op ${g.s.a.x})`);
  g.s.a.x = 10; g.s.b.x = 11; g.beurt = "a"; g.rnd = () => 0;
  doe(g, "schop"); if (g.s.b.x !== 12) faal(`schop tegen de muur blijft op de baan (staat op ${g.s.b.x})`);
  for (let i = 0; i < 500; i++) { doe(g, kiesActie(g, g.beurt)); if (g.klaar) break; if (g.s.a.x < 0 || g.s.b.x > 12 || g.s.a.x >= g.s.b.x) { faal("strijders van de baan of door elkaar heen"); break; } }
}
// dezelfde seed en dezelfde acties: precies hetzelfde gevecht (anticheat en raids rusten hierop)
{
  const me = vechtwaarden(nieuw);
  for (let i = 0; i < 50; i++) {
    const g = duel(A({ naam: "A", ...me, x: 1 }), tegenStrijder(STAD[1], { x: 7 }));
    // jij kiest met je eigen toeval (zoals een speler), de tegenstander met de AI van het gevecht
    while (!g.klaar && g.log.length < 600) doe(g, g.beurt === "a" ? kiesActie(g, "a", rnd) : kiesActie(g, "b"));
    const na = speelNa(g.opzet, g.log);
    if (na.fout || stand(na) !== stand(g)) { faal(`naspelen geeft een ander gevecht (${na.fout ?? "andere stand"})`); break; }
    // de server kiest de acties van de tegenstander zelf opnieuw: die in de log doen er niet toe
    const vals = g.log.map((a) => (a.wie === "b" ? { ...a, type: "rust" } : a));
    if (stand(speelNa(g.opzet, vals, { ai: ["b"] })) !== stand(g)) { faal("naspelen met ai volgt de log van de tegenstander"); break; }
    // een andere eigen actie geeft een ander gevecht (of een fout)
    const j = g.log.findIndex((a) => a.wie === "a"), anders = g.log.map((a, k) => (k === j ? { ...a, type: a.type === "rust" ? "uitdagen" : "rust" } : a));
    const nep = speelNa(g.opzet, anders, { ai: ["b"] });
    if (!nep.fout && stand(nep) === stand(g) && i === 0) faal("een vervalste actie valt niet op");
  }
  if (speelNa({ strijders: [A({ x: 1 }), maakStrijder({ id: "b", team: "b", naam: "B", x: 7 })], seed: 5 }, [{ wie: "b", type: "rust" }]).fout == null) faal("een actie van wie niet aan de beurt is wordt geaccepteerd");
}
// meer strijders: twee tegen twee, en een groot monster dat drie vakken inneemt
{
  let klaar = 0;
  for (let i = 0; i < 300; i++) {
    const g = maakGevecht({ baan: 11, seed: i, strijders: [
      A({ naam: "A1", x: 1 }), A({ id: "a2", naam: "A2", wapen: "seax", x: 0 }),
      maakStrijder({ id: "b", team: "b", naam: "B1", x: 9 }), maakStrijder({ id: "b2", team: "b", naam: "B2", wapen: "knots", x: 10 }),
    ] });
    if (g.volgorde.join() !== "a,b,a2,b2") { faal(`beurtvolgorde ${g.volgorde}`); break; }
    let fouten = 0; const gehad = new Set();
    while (!g.klaar && g.log.length < 1500) {
      const ik = g.s[g.beurt];
      if (ik.hp <= 0) { faal("een knock-out strijder is aan de beurt"); fouten++; break; }
      // elke strijder hoogstens één keer per ronde
      const r = `${g.ronde}:${ik.id}`; if (gehad.has(r)) { faal(`${ik.id} twee keer in ronde ${g.ronde}`); fouten++; break; } gehad.add(r);
      const ev = doe(g, kiesActie(g, g.beurt));
      if (ev.some((e) => e.doel && g.s[e.doel].team === g.s[e.wie].team)) { faal("iemand valt zijn eigen team aan"); fouten++; break; }
      const xs = (t) => Object.values(g.s).filter((x) => x.team === t && x.hp > 0).map((x) => x.x);
      const xa = Math.max(-1, ...xs("a")), xb = Math.min(99, ...xs("b"));
      if ((xa >= 0 && xb < 99 && xa >= xb) || xb > 10 && xb < 99) { faal("strijders lopen door de vijand heen of van de baan"); fouten++; break; }
    }
    if (fouten) break;
    if (g.klaar) { klaar++; if (Object.values(g.s).some((x) => x.team !== g.klaar && x.hp > 0)) faal("gewonnen terwijl de ander nog iemand overeind heeft"); }
  }
  if (klaar < 295) faal(`twee tegen twee eindigt maar ${klaar} van de 300 keer`);
  const draak = maakStrijder({ id: "draak", team: "b", naam: "Draak", x: 6, grootte: 3, hp: 400 });
  const a = A({ x: 4 });
  if (afstand(a, draak) !== 2 || afstand(draak, a) !== 2) faal("afstand tot een groot monster klopt niet");
  const g = maakGevecht({ strijders: [a, draak], baan: 9, seed: 3 });
  if (!opties(g, "a").normaal.mag) faal("een speer (bereik 2) raakt een groot monster op 2 vakken niet");
  g.beurt = "draak"; doe(g, "terug"); if (g.s.draak.x !== 6) faal(`een groot monster loopt door de muur (staat op ${g.s.draak.x})`);
}
// vaardigheden: bestaan, kosten uithouding en koelen af; bazen wisselen van fase; de draak
{
  for (const [cat, l] of Object.entries(WAPENSOORTEN)) for (const v of l) if (!VAARDIGHEDEN[v]) faal(`wapensoort ${cat} heeft een onbekende vaardigheid ${v}`);
  for (const T of [...Object.values(MONSTERS), ...STAD, ...WOUD]) for (const v of [...(T?.vaardigheden ?? []), ...(T?.fases ?? []).flatMap((f) => f.vaardigheden ?? [])]) if (!VAARDIGHEDEN[v]) faal(`${T.naam} heeft een onbekende vaardigheid ${v}`);
  const g = maakGevecht({ seed: 7, strijders: [A({ wapen: "framea", x: 2, beh: 40 }), maakStrijder({ id: "b", team: "b", naam: "B", hp: 999, x: 5 })] });
  if (!opties(g, "a").doorsteek?.mag) faal("doorsteek (bereik 3) mag niet op 3 vakken");
  const sta = g.s.a.sta, ev = doe(g, { type: "doorsteek", doel: "b" });
  if (ev[0]?.type !== "vaardigheid" || !ev.some((e) => e.type === "aanval")) faal("een vaardigheid geeft geen gebeurtenissen");
  if (g.s.a.sta >= sta) faal("een vaardigheid kost geen uithouding");
  doe(g, "verdedig");
  let n = 0; while (!opties(g, "a").doorsteek.mag && n < 10) { doe(g, "verdedig"); doe(g, "verdedig"); n++; }
  if (n !== VAARDIGHEDEN.doorsteek.afkoel) faal(`doorsteek koelt ${n} beurten af in plaats van ${VAARDIGHEDEN.doorsteek.afkoel}`);
  // Ursus: onder 35% leven één keer een nieuwe fase
  const u = maakGevecht({ seed: 1, strijders: [A({ kracht: 60, beh: 60, x: 3 }), tegenStrijder(STAD.at(-1), { x: 4 })] }), kr = u.s.b.kracht;
  let fases = 0;
  for (let i = 0; i < 60 && !u.klaar; i++) { u.beurt = "a"; u.s.a.sta = 99; fases += doe(u, "snel").filter((e) => e.type === "fase").length; if (u.s.b.hp > 0) u.s.b.hp = Math.max(u.s.b.hp, 1); }
  if (fases !== 1 || u.s.b.kracht !== kr + 2 || !u.s.b.vaardigheden.includes("brul")) faal(`Ursus wisselt ${fases} keer van fase`);
  // de draak: alleen haast niet te doen, met z'n tweeën (een raid) wel; hij schopt nooit
  const sterk = vulAan({}); Object.assign(sterk.aan, { pantser: geef(sterk, "malien").uid, helm: geef(sterk, "galea").uid, wapen: geef(sterk, "hasta").uid }); train(sterk, { kracht: 5, hp: 6, beh: 4 });
  const vw = vechtwaarden(sterk), D = MONSTERS.draak;
  let solo = 0, duo = 0, schopt = false;
  for (let i = 0; i < 400; i++) {
    for (const [team, tel] of [[[A({ ...vw, x: 1 })], "solo"], [[A({ ...vw, x: 1 }), A({ ...vw, id: "a2", x: 0 })], "duo"]]) {
      const d = maakGevecht({ baan: 11, seed: i * 2 + (tel === "duo"), strijders: [...team, tegenStrijder(D, { id: "draak", x: 7 })] });
      while (!d.klaar && d.log.length < 900) { const ev = doe(d, kiesActie(d, d.beurt)); schopt ||= ev.some((e) => e.type === "schop" && e.wie === "draak"); }
      if (d.klaar === "a") tel === "solo" ? solo++ : duo++;
    }
  }
  solo = Math.round(solo / 4); duo = Math.round(duo / 4);
  console.log(`  sterke strijder met hasta tegen ${D.naam}: alleen ${solo}%, met z'n tweeën ${duo}%`);
  if (schopt) faal("de draak schopt");
  if (solo > 35) faal("de draak is alleen te makkelijk");
  if (duo < solo + 20) faal("met z'n tweeën helpt te weinig tegen de draak");
}
// missies en overleven (data/missies.js, data/modi/)
{
  const { MISSIES } = await import("../src/data/missies.js");
  const { golfVijanden } = await import("../src/data/modi/golven.js");
  const fs2 = fs.readFileSync(new URL("../src/data/gebieden.js", import.meta.url), "utf8");
  for (const [id, M] of Object.entries(MISSIES)) {
    const p = M.ploeg(vulAan({}));
    if (!p.vijanden?.length || !fs2.includes(`gebied/${M.gebied}.js`)) faal(`missie ${id} heeft geen vijanden of geen bestaand gebied`);
    if (M.beloning?.item && !ITEM[M.beloning.item.basis]) faal(`missie ${id} geeft een onbekend item`);
    for (const m of M.beloning?.item?.mods ?? []) if (!MODS[m.id]) faal(`missie ${id} geeft een onbekende mod ${m.id}`);
  }
  const tand = waarden({ uid: "drakentand", basis: "drakentand", mods: [{ id: "drakenvuur" }] }).wapen;
  if (Math.abs((tand.delen.vuur ?? 0) - 1 / 3) > 1e-9) faal("de drakentand heeft geen vuur");
  const G = novio;
  if (golfVijanden(G, 4).length !== 2 || golfVijanden(G, 3).length !== 1) faal("elke vierde golf zijn er geen twee");
  if (golfVijanden(G, 9)[0].stats.hp <= golfVijanden(G, 1)[0].stats.hp) faal("latere golven zijn niet sterker");
  if (JSON.stringify(golfVijanden(G, 5)) !== JSON.stringify(golfVijanden(G, 5))) faal("een golf is niet elke keer dezelfde");
  // winkansen van de missies met een speler die net zover is
  const kans = (id, save, N = 400) => {
    const M = MISSIES[id]; let w = 0;
    // precies zoals het spel en de server een gevecht opzetten (data/gevechten.js)
    for (let i = 0; i < N; i++) {
      const g = maakGevecht(bouwOpzet(save, M.gebied, { modus: "missie", id }, 777 + i).opzet);
      while (!g.klaar && g.log.length < 1500) doe(g, kiesActie(g, g.beurt));
      if (g.klaar === "a") w++;
    }
    return Math.round((w / N) * 100);
  };
  const eindWoud = vulAan({ ch: { naam: "T" } }); train(eindWoud, { kracht: 2, hp: 1 }); Object.assign(eindWoud.aan, { helm: geef(eindWoud, "kap").uid, pantser: geef(eindWoud, "leer").uid });
  const kampioen = vulAan({ ch: { naam: "T" } }); train(kampioen, { kracht: 4, hp: 4, beh: 2 }); Object.assign(kampioen.aan, { helm: geef(kampioen, "galea").uid, pantser: geef(kampioen, "malien").uid, wapen: geef(kampioen, "hasta").uid });
  const r = kans("rovers", eindWoud), l = kans("legioen", kampioen), d = kans("draak", kampioen);
  console.log(`  missies: rovers ${r}% (na het woud), twee tegen twee ${l}% en de draak ${d}% (als kampioen, met bondgenoot)`);
  if (r < 25 || r > 85) faal("de missie rovers is niet in balans");
  if (l < 35 || l > 90) faal("de missie twee tegen twee is niet in balans");
  if (d < 15 || d > 70) faal("de draak (met Ursus) is niet in balans");
}
// ---- missers: focus bouwt op tot de volgende treffer, wie mist staat open, wie verdedigt slaat terug
{
  let focusOp = 0, focusWeg = 0, tegen = 0, openRaak = 0;
  for (let i = 0; i < 300; i++) {
    const g = duel(A({ hp: 60, sta: 60, x: 3 }), maakStrijder({ id: "b", team: "b", naam: "B", hp: 60, sta: 60, x: 4 }));
    while (!g.klaar && g.log.length < 400) {
      const wie = g.s[g.beurt], voor = wie.focus ?? 0;
      for (const e of doe(g, kiesActie(g, g.beurt))) {
        if (e.type === "aanval" && !e.raak && e.focus && e.wie === wie.id) { if (e.focus !== Math.min(FOCUS.max, voor + 1)) faal("focus loopt niet op na een misser"); focusOp++; }
        if (e.type === "aanval" && e.raak && e.metFocus) { if (g.s[e.wie].focus) faal("focus blijft na een treffer"); focusWeg++; }
        if (e.type === "tegenaanval") tegen++;
        if (e.type === "aanval" && e.raak && e.open) openRaak++;
      }
    }
  }
  if (!focusOp || !focusWeg || !tegen || !openRaak) faal(`missers doen niets: focus ${focusOp}/${focusWeg}, tegenaanvallen ${tegen}, raak op open ${openRaak}`);
  const g = duel(A({ x: 3 }), maakStrijder({ id: "b", team: "b", naam: "B", x: 4 })), a = g.s.a, b = g.s.b, k = trefkans(g, a, b, "normaal");
  a.focus = 2; b.open = true;
  if (Math.abs(trefkans(g, a, b, "normaal") - Math.min(0.95, k + 2 * FOCUS.kans + OPEN.kans)) > 1e-9) faal("focus en open tellen niet mee in de trefkans");
  console.log(`  missers: ${focusOp} keer focus erbij, ${focusWeg} treffers met focus, ${tegen} tegenaanvallen, ${openRaak} treffers in een opening`);
}

// ---- de server als scheidsrechter (worker/scheidsrechter.js): dezelfde opzet en beloning als het spel
{
  const { bouwOpzet: _b, soortVan, uitkomstVan } = await import("../src/data/gevechten.js");
  const { begin, beoordeel, grootboekVan, metGrootboek, Ongeldig } = await import("../worker/scheidsrechter.js");
  const nieuw = () => vulAan({ v: 5, ch: { naam: "Test" }, verhaal: "klaar", voortgang: { woud: 4, noviomagus: 2 }, vrij: {}, vlaggen: {}, overleven: { beste: 0, run: null } });
  // speel een gevecht zoals in het spel: de speler kiest met zijn eigen toeval, de AI met kiesActie
  const speel = (opzet, seed) => {
    const g = maakGevecht(opzet), r = toeval(seed);
    while (!g.klaar && g.log.length < 1500) {
      const x = g.s[g.beurt];
      doe(g, x.besturing === "speler" ? kiesActie({ ...g, rndAi: r }, x.id) : kiesActie(g, x.id));
    }
    return g;
  };
  let gelijk = 0, winsten = 0;
  for (const [gebied, n] of [["noviomagus", 1], ["noviomagus", "vrij"], ["woud", "vrij"], ["noviomagus", { modus: "overleven" }], ["noviomagus", { modus: "missie", id: "legioen" }]]) {
    for (let i = 0; i < 6; i++) {
      const data = nieuw(), boek = grootboekVan(data);
      const { lopend, antwoord } = begin(data, boek, gebied, n, 1000 + i);
      const g = speel(antwoord.opzet, 50 + i);
      // het spel rekent zelf
      const eigen = metGrootboek(data, boek);
      geefXp(eigen, xpVan(g.opzet, g.log, "a"));
      soortVan(gebied, n).verwerk(eigen, uitkomstVan(g));
      // de server speelt na
      const r = beoordeel(lopend, boek, g.log);
      // (vlaggen zijn tijdstippen: alleen welke er staan telt)
      const norm = (b) => JSON.stringify({ ...b, vlaggen: Object.keys(b.vlaggen ?? {}).sort() });
      if (norm(r.boek) === norm(grootboekVan(eigen))) gelijk++;
      else faal(`scheidsrechter rekent anders dan het spel (${gebied} ${JSON.stringify(n)})`);
      if (r.uitkomst.gewonnen) winsten++;
      if (!Object.entries(r.boek.xp ?? {}).some(([k, x]) => SKILLS[k] && x > 0)) faal("na een gevecht staat er geen xp in het grootboek");
    }
  }
  if (!winsten) faal("de scheidsrechter ziet nooit een overwinning");
  const data = nieuw(), boek = grootboekVan(data);
  const { lopend, antwoord } = begin(data, boek, "noviomagus", 1, 77);
  const g = speel(antwoord.opzet, 3);
  // vervalst: een actie van de tegenstander als speler, of acties weglaten
  const eigen = g.log.filter((a) => a.wie === "a");
  const gooi = (f, m) => { try { f(); faal(m); } catch (e) { if (!(e instanceof Ongeldig)) throw e; } };
  gooi(() => beoordeel(lopend, boek, g.log.map((a, k) => (k === g.log.findIndex((x) => x.wie === "a") ? { ...a, wie: "zz" } : a))), "de scheidsrechter accepteert een actie van wie niet aan de beurt is");
  // acties van de tegenstander in de log tellen niet: de server kiest ze zelf
  if (beoordeel(lopend, boek, g.log.map((a) => (a.wie === "b" ? { ...a, type: "rust" } : a))).uitkomst.gewonnen !== uitkomstVan(g).gewonnen) faal("de scheidsrechter volgt de log van de tegenstander");
  gooi(() => beoordeel(lopend, boek, eigen.slice(0, 2)), "de scheidsrechter accepteert een gevecht dat nog niet af is");
  gooi(() => begin(data, boek, "noviomagus", 3, 1), "de scheidsrechter laat je een gevecht spelen dat nog dicht is");
  gooi(() => begin(data, boek, "nergens", 0, 1), "de scheidsrechter kent een gebied dat niet bestaat");
  gooi(() => begin(data, boek, "noviomagus", { modus: "missie", id: "draak" }, 1), "de scheidsrechter opent een missie te vroeg");
  // een save met de hand aangepast telt niet: het grootboek beslist
  const vals = { ...nieuw(), winst: 999, voortgang: { woud: 4, noviomagus: 4 } };
  gooi(() => begin(vals, boek, "noviomagus", 3, 1), "de scheidsrechter gelooft de voortgang uit de save");
  // opgeven = verlies, en een overleefrun stopt
  const ob = { ...boek, overleven: { beste: 2, run: { golf: 5, hp: 20 } } };
  const og = begin(data, ob, "noviomagus", { modus: "overleven" }, 9);
  if (og.antwoord.opzet.strijders[0].hp !== 20) faal("overleven begint niet met het leven uit het grootboek");
  const op = beoordeel(og.lopend, ob, null, { opgegeven: true });
  if (op.boek.verlies !== ob.verlies + 1 || op.boek.overleven.run || op.boek.overleven.beste !== 4) faal("opgeven telt niet goed");
  console.log(`  scheidsrechter: ${gelijk}/30 gevechten nagespeeld met dezelfde beloning als het spel`);
}
// ---- raids (src/spel/raidtafel.js): lobby, beurten, de klok, en iedereen ziet hetzelfde gevecht
{
  const RT = await import("../src/spel/raidtafel.js");
  const { RAIDS } = await import("../src/data/raids.js");
  const { stand: st } = await import("../src/spel/naspel.js");
  const speler = (kr = 4, hp = 4) => { const s = vulAan({ ch: { naam: "S", kapsel: "kort", haarkleur: 1, baard: "geen" }, voortgang: { woud: 4, noviomagus: 4 } }); train(s, { kracht: kr, hp, beh: 2 }); Object.assign(s.aan, { helm: geef(s, "galea").uid, pantser: geef(s, "malien").uid, wapen: geef(s, "hasta").uid }); return s; };
  const nee = (f, m) => { try { f(); faal(m); } catch (e) { if (!(e instanceof RT.Nee)) throw e; } };
  const T = RT.nieuweTafel("draak", "ABCDE");
  RT.erbij(T, "p1", "Een");
  nee(() => RT.begin(T, "p1", {}, 1), "een raid begint met te weinig spelers");
  RT.erbij(T, "p2", "Twee"); RT.erbij(T, "p2", "Twee");
  if (T.spelers.length !== 2) faal("dezelfde speler telt twee keer in de lobby");
  nee(() => RT.begin(T, "p2", {}, 1), "iemand anders dan de host kan de raid beginnen");
  RT.erbij(T, "p3", "Drie"); RT.erbij(T, "p4", "Vier");
  nee(() => RT.erbij(T, "p5", "Vijf"), "een volle raid laat nog iemand toe");
  RT.eraf(T, "p4"); RT.eraf(T, "p1");
  if (T.host !== "p2" || T.spelers.length !== 2) faal("de host gaat niet over als hij weggaat");
  const saves = { p2: speler(), p3: speler() };
  let nu = 1000;
  const g = RT.begin(T, "p2", saves, 4242, nu);
  nee(() => RT.erbij(T, "p6", "Zes"), "na de start kan er nog iemand bij");
  const wie = RT.wieAanZet(T, g);
  nee(() => RT.zet(T, g, wie === "p2" ? "p3" : "p2", { type: "rust" }, nu), "een speler kan zetten als hij niet aan de beurt is");
  // spelen: de spelers kiezen met de AI (eigen toeval), soms laat iemand de tijd verlopen
  const r = toeval(9); let k = 0;
  const kijker = maakGevecht(T.opzet);       // een speler die meekijkt: past de log in volgorde toe
  let gezien = 0;
  const volg = () => { for (; gezien < T.log.length; gezien++) doe(kijker, T.log[gezien]); };
  while (T.fase === "gevecht" && k++ < 3000) {
    volg();
    const p = RT.wieAanZet(T, g);
    if (r() < 0.1) { nu = T.tot; RT.tijdOm(T, g, nu); }
    else RT.zet(T, g, p, kiesActie({ ...g, rndAi: r }, T.ids[p]), nu);
  }
  volg();
  if (T.fase !== "klaar") faal("een raid eindigt niet");
  if (st(kijker) !== st(g) || st(RT.gevechtVan(T)) !== st(g)) faal("een speler ziet een ander raidgevecht dan de server");
  if (RT.tijdOm({ ...T, fase: "gevecht" }, g, nu + 1e9).length) faal("na het einde gaat de klok nog door");
  // balans: spelers zo sterk als na het verhaal van de stad
  const kans = (id, n, N = 300) => {
    let w = 0;
    for (let i = 0; i < N; i++) {
      const sv = Object.fromEntries(Array.from({ length: n }, (_, j) => [`q${j}`, speler()]));
      const t = RT.nieuweTafel(id, "X"); for (const p of Object.keys(sv)) RT.erbij(t, p, p);
      const gg = RT.begin(t, "q0", sv, 500 + i), rr = toeval(i);
      while (t.fase === "gevecht") { const p = RT.wieAanZet(t, gg); RT.zet(t, gg, p, kiesActie({ ...gg, rndAi: rr }, t.ids[p])); }
      if (t.uitkomst.winnaar === "a") w++;
    }
    return Math.round((w / N) * 100);
  };
  const c2 = kans("cohort", 2), c4 = kans("cohort", 4), d2 = kans("draak", 2), d4 = kans("draak", 4);
  console.log(`  raids: de zevende cohort ${c2}% met twee, ${c4}% met vier; Nidhögg ${d2}% met twee, ${d4}% met vier`);
  if (c2 < 35 || c2 > 90 || c4 < 35 || c4 > 92) faal("de raid de zevende cohort is niet in balans");
  if (d2 < 20 || d2 > 75 || d4 < 20 || d4 > 80) faal("de raid Nidhögg is niet in balans");
  for (const [id, R] of Object.entries(RAIDS)) {
    if (!(R.min >= 2 && R.max <= 4 && R.min <= R.max)) faal(`raid ${id}: 2 tot 4 spelers`);
    if (!R.beloning?.goud) faal(`raid ${id} heeft geen beloning`);
  }
}
// ---- tweegevechten: een tafel met twee teams van één, alleen voor de uitgedaagde, begint vanzelf
{
  const RT = await import("../src/spel/raidtafel.js");
  const { tafelRegels } = await import("../src/data/modi/raid.regels.js");
  const { uitkomstVan } = await import("../src/data/gevechten.js");
  const nee = (f, m) => { try { f(); faal(m); } catch (e) { if (!(e instanceof RT.Nee)) throw e; } };
  const speler = (kr) => { const s = vulAan({ ch: { naam: "S", kapsel: "kort", haarkleur: 1, baard: "geen" }, voortgang: { woud: 4, noviomagus: 4 } }); train(s, { kracht: kr, hp: 3, beh: 2 }); return s; };
  let winA = 0, sterkWint = 0;
  for (let i = 0; i < 200; i++) {
    const T = RT.nieuweTafel("duel", "DUEL1", { alleen: ["u", "v"] });
    nee(() => RT.erbij(T, "w", "Derde"), "een vreemde kan in een tweegevecht");
    RT.erbij(T, "u", "Uitdager");
    if (RT.klaarVoorStart(T)) faal("een tweegevecht begint met één speler");
    RT.erbij(T, "v", "Uitgedaagde");
    if (!RT.klaarVoorStart(T)) faal("een tweegevecht begint niet als beide er zijn");
    const sterk = i % 2 ? "u" : "v", saves = { u: speler(sterk === "u" ? 7 : 2), v: speler(sterk === "v" ? 7 : 2) };
    const g = RT.begin(T, T.host, saves, 900 + i), r = toeval(i);
    if (T.ids.u !== "a" || T.ids.v !== "b" || g.s.a.team === g.s.b.team) faal("een tweegevecht heeft geen twee teams");
    if (g.s.a.besturing !== "speler" || g.s.b.besturing !== "speler") faal("in een tweegevecht zet de computer voor een speler");
    while (T.fase === "gevecht") { const p = RT.wieAanZet(T, g); if (!p) faal("in een tweegevecht is niemand aan zet"); RT.zet(T, g, p, kiesActie({ ...g, rndAi: r }, T.ids[p])); }
    const ua = RT.uitkomstVoor(T, "u"), ub = RT.uitkomstVoor(T, "v");
    if (T.uitkomst.winnaar && ua.gewonnen === ub.gewonnen) faal("in een tweegevecht winnen (of verliezen) ze allebei");
    if (uitkomstVan(g, "b").gewonnen !== ub.gewonnen) faal("het scherm van de uitgedaagde ziet een andere uitslag");
    if (ua.gewonnen) winA++;
    if (RT.uitkomstVoor(T, sterk).gewonnen) sterkWint++;
  }
  if (sterkWint < 120) faal(`in een tweegevecht wint de sterkere te weinig (${sterkWint}/200)`);
  // de beloning: apart bijgehouden, niet bij je overwinningen
  const s = speler(3), w0 = s.winst ?? 0;
  tafelRegels("duel").verwerk(s, { klaar: true, gewonnen: true }); tafelRegels("duel").verwerk(s, { klaar: true, gewonnen: false });
  if (s.duel.w !== 1 || s.duel.v !== 1 || (s.winst ?? 0) !== w0) faal("tweegevechten tellen niet apart");
  if (tafelRegels("duel").magMee(speler(3)) !== true || tafelRegels("duel").magMee({ ...speler(3), voortgang: { woud: 4, noviomagus: 2 } })) faal("tweegevechten: wie mag meedoen klopt niet");
  console.log(`  tweegevechten: de uitdager wint ${Math.round(winA / 2)}%, de sterkere ${Math.round(sterkWint / 2)}%`);
}
// ---- handelingen (spel/handelingen.js): kopen, verkopen, verven, aantrekken; spel en server gelijk
{
  const basis = () => vulAan({ ch: { naam: "H" }, voortgang: { woud: 4, noviomagus: 2 }, goud: 200 });
  const a = basis(), b = basis();
  const reeks = [["koop", { basis: "laarzen", gebied: "woud" }], ["koop", { basis: "seax", gebied: "woud" }]];
  for (const [soort, args] of reeks) { handel(a, soort, args); handel(b, soort, args); }
  if (JSON.stringify(a) !== JSON.stringify(b)) faal("handelingen: twee keer hetzelfde geeft niet dezelfde save (uids?)");
  if (a.goud !== 200 - ITEM.laarzen.prijs - ITEM.seax.prijs || ITEM[a.inventaris.find((x) => x.uid === a.aan.schoenen)?.basis]?.id !== "laarzen") faal("handelingen: kopen rekent of trekt niet goed aan");
  const nee = (f, m) => { try { f(); faal(m); } catch (e) { if (!(e instanceof Nee)) throw e; } };
  nee(() => handel(basis(), "koop", { basis: "hasta", gebied: "woud" }), "handelingen: een stadsitem is in het woud te koop");
  nee(() => handel(vulAan({ goud: 5 }), "koop", { basis: "seax", gebied: "woud" }), "handelingen: kopen zonder geld lukt");
  nee(() => handel(vulAan({ goud: 999 }), "koop", { basis: "hasta", gebied: "noviomagus" }), "handelingen: kopen in een gebied dat nog dicht is lukt");
  nee(() => handel(basis(), "verkoop", { uid: "bestaat-niet" }), "handelingen: iets verkopen dat je niet hebt lukt");
  nee(() => handel(basis(), "draag", { slot: "helm", ref: a.aan.schoenen }), "handelingen: laarzen op je hoofd lukt");
  nee(() => handel(a, "verf", { uid: a.aan.schoenen, veld: "kleur", waarde: "#ff00ff" }), "handelingen: een verf die niet bestaat lukt");
  nee(() => handel(a, "toveren", {}), "handelingen: een onbekende handeling lukt");
  const g0 = a.goud; handel(a, "verkoop", { uid: a.inventaris.find((x) => x.basis === "seax").uid });
  if (!(a.goud > g0) || heeft(a, "seax")) faal("handelingen: verkopen werkt niet");
}
// ---- skills (spel/skills.js): de xp-curve, xp uit een gevecht, de oude training
{
  if (MAX_LEVEL !== 100) faal("het hoogste level is geen 100");
  for (let L = 2; L <= MAX_LEVEL; L++) if (!(XP_VOOR[L] > XP_VOOR[L - 1])) { faal(`xp-curve loopt niet op bij level ${L}`); break; }
  if (levelVan(0) !== 1 || levelVan(XP_VOOR[50]) !== 50 || levelVan(XP_VOOR[50] - 1) !== 49 || levelVan(1e12) !== 100) faal("levelVan klopt niet");
  // zoals RuneScape: de helft van de xp voor 100 heb je pas rond level 90
  const half = levelVan(XP_VOOR[100] / 2);
  if (half < 87 || half > 93) faal(`de helft van de xp naar level 100 zit op level ${half} (hoort rond 90)`);
  // minstens 10 skills waar je nu al wat aan hebt
  const actief = Object.values(SKILLS).filter((K) => !K.later);
  if (actief.length < 10) faal(`maar ${actief.length} skills die je kunt trainen`);
  for (const [id, K] of Object.entries(SKILLS)) if (!K.later && !aanpassingenOp(id, 60).length) faal(`skill ${id} levert niets op`);
  if (geefXp(vulAan({}), { afstand: 500 }).length) faal("een skill die nog niet kan (later) krijgt xp");
  const s = vulAan({}); const op = geefXp(s, { kracht: XP_VOOR[10], onzin: 5, gezondheid: -3 });
  if (op[0]?.mijlpaal !== null || geefXp(s, { kracht: XP_VOOR[26] })[0]?.mijlpaal !== 25) faal("geefXp meldt de mijlpaal op level 25 niet (goed)");
  if (op.length !== 1 || op[0].naar !== 10 || s.xp.onzin || s.xp.gezondheid) faal("geefXp telt verkeerd");
  const oud = vulAan({ training: { kracht: 2, hp: 1, beh: 1 } });
  if (oud.training || levelVan(oud.xp.kracht) !== 9 || levelVan(oud.xp.gezondheid) !== 5 || levelVan(oud.xp.behendigheid) !== 6) faal("oude training wordt niet goed omgezet naar xp");
  // xp van de oude kromme (tot 99): ongeveer het halve level, en het grootboek van de server gaat mee
  const ouder = vulAan({ xp: { kracht: 70000, gezondheid: 40000 } });
  if (ouder.xp._v !== 2 || levels(ouder).kracht !== 35 || levels(ouder).aanval !== 35 || levels(ouder).gezondheid !== 32) faal(`oude xp wordt niet goed omgezet: ${JSON.stringify(levels(ouder))}`);
  if (JSON.stringify(migreerXp(structuredClone(ouder)).xp) !== JSON.stringify(ouder.xp)) faal("oude xp wordt twee keer omgezet");
  {
    const { metGrootboek } = await import("../src/spel/grootboek.js");
    const s2 = metGrootboek(vulAan({}), { xp: { kracht: 70000 } });
    if (levels(s2).kracht !== 35) faal("het grootboek van de server zet oude xp niet om");
  }
  // het tempo: in het woud geen sprongen, na het woud rond level 5, na honderd gevechten rond de 20
  {
    const t = vulAan({}), lv = [];
    for (let i = 0; i < 100; i++) {
      const T = i < 10 ? woudTegen(1 + (i % 3), t, (a) => lookUitrusting(t, a)) : STAD[i % 4];
      const g = duel(A({ ...vechtwaarden(t, t.aan), x: 1 }), tegenStrijder(T, { x: 7 }));
      while (!g.klaar && g.log.length < 600) doe(g, kiesActie(g, g.beurt));
      const op = geefXp(t, xpVan(g.opzet, g.log, "a"));
      if (i === 0 && op.some((l) => l.naar > 3)) faal(`na één gevecht al level ${Math.max(...op.map((l) => l.naar))}`);
      if (i === 9 || i === 99) lv.push(Math.max(...Object.values(levels(t))));
    }
    console.log(`  tempo: hoogste skill na 10 gevechten level ${lv[0]}, na 100 level ${lv[1]}`);
    if (lv[0] < 4 || lv[0] > 10) faal("na het woud zijn de levels niet rond de 5");
    if (lv[1] < 15 || lv[1] > 40) faal("na honderd gevechten zijn de levels niet rond de 20");
  }
  // eisen op uitrusting: pas kopen en aantrekken als je level hoog genoeg is
  {
    const e = vulAan({ v: 5, ch: { naam: "E" }, voortgang: { woud: 4, noviomagus: 2 }, vlaggen: {}, vrij: {}, goud: 9999 });
    const nee = (f, m) => { try { f(); faal(m); } catch (x) { if (!(x instanceof Nee)) throw x; } };
    if (!ITEM.lorica.eis || !eisMist(e, ITEM.lorica.eis).length) faal("de lorica heeft geen eis");
    nee(() => handel(e, "koop", { basis: "lorica", gebied: "noviomagus" }), "eisen: een lorica kopen zonder pantserdracht lukt");
    geefXp(e, { pantserdracht: XP_VOOR[ITEM.lorica.eis.pantserdracht] });
    handel(e, "koop", { basis: "lorica", gebied: "noviomagus" });
    if (basisVan(e.aan.pantser) !== "lorica") faal("eisen: een lorica kopen met genoeg pantserdracht lukt niet");
    for (const i of ITEMS) for (const id of Object.keys(i.eis ?? {})) if (!SKILLS[id] || SKILLS[id].later) faal(`item ${i.id} vraagt om een skill die er (nog) niet is: ${id}`);
  }
  if (strijdniveau(vulAan({})) !== 1) faal("een nieuwe strijder heeft geen strijdniveau 1");
  // xp uit een gevecht: wie raakt krijgt kracht, wie geraakt wordt gezondheid
  const g = duel(A({ hp: 60, sta: 60, kracht: 3, beh: 3, x: 1 }), tegenStrijder(STAD[0], { x: 7 }));
  while (!g.klaar && g.log.length < 600) doe(g, kiesActie(g, g.beurt));
  const xa = xpVan(g.opzet, g.log, "a");
  if (!(xa.kracht > 0) || !(xa.gezondheid > 0)) faal(`xpVan mist kracht of gezondheid: ${JSON.stringify(xa)}`);
  const sterker = vulAan({}); geefXp(sterker, { kracht: XP_VOOR[40], gezondheid: XP_VOOR[40] });
  const w0 = vechtwaarden(vulAan({}), {}), w1 = vechtwaarden(sterker, {});
  if (!(w1.kracht > w0.kracht) || !(w1.hp > w0.hp)) faal("skill-levels maken je niet sterker");
}
// ---- aanpassingen (spel/kenmerken.js): uitrusting verandert wat acties kosten en doen
{
  const met = (aan) => { const s = vulAan({}); for (const [slot, id] of Object.entries(aan)) s.aan[slot] = geef(s, id).uid; return A({ ...vechtwaarden(s, s.aan) }); };
  const kaal = A({ ...vechtwaarden(vulAan({}), {}) }), laars = met({ schoenen: "laarzen" }), lorica = met({ pantser: "lorica" });
  if (!(kostVan(laars, "renvooruit", 10) < kostVan(kaal, "renvooruit", 10))) faal("laarzen maken rennen niet goedkoper");
  if (!(kostVan(lorica, "renvooruit", 10) > kostVan(kaal, "renvooruit", 10))) faal("een lorica maakt rennen niet duurder");
  if (kostVan(laars, "aanval", 10) !== kostVan(kaal, "aanval", 10)) faal("laarzen veranderen ook de kosten van een aanval");
  const u = vulAan({}); geefXp(u, { uithouding: XP_VOOR[61] });
  if (!(kostVan(A({ ...vechtwaarden(u, {}) }), "renvooruit", 30) < kostVan(kaal, "renvooruit", 30))) faal("uithouding maakt rennen niet goedkoper");
}
// ---- moves (data/moves.js): bestaan, zijn nog nergens te krijgen, alleen de server leert ze je
{
  for (const [sid, M] of Object.entries(MOVESETS)) for (const id of M.moves) if (VAARDIGHEDEN[id]?.set !== sid) faal(`move ${id} staat niet (goed) in VAARDIGHEDEN`);
  if (vulAan({}).moves.geleerd.length) faal("een nieuwe strijder kent al moves");
  // nog niets in het spel geeft een move (dat komt met de verhaallijn)
  const lees = (d) => fs.readdirSync(new URL(d, import.meta.url), { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => [f, fs.readFileSync(new URL(d + f, import.meta.url), "utf8")]);
  for (const [f, t] of [...lees("../src/data/"), ...lees("../worker/")]) if (t.split("\n").some((r) => !r.trim().startsWith("//") && /\bleer\(/.test(r))) faal(`${f} geeft al een move (moves moeten nog onbereikbaar zijn)`);
  const s = vulAan({ voortgang: { woud: 4 } });
  const nee = (f, m) => { try { f(); faal(m); } catch (e) { if (!(e instanceof Nee)) throw e; } };
  nee(() => handel(s, "moves", { gekozen: ["handpalm"] }), "moves: een move meenemen die je niet kent lukt");
  for (const id of MOVESETS.monnik.moves) leer(s, id);
  if (s.moves.gekozen.length !== MAX_GEKOZEN || leer(s, "handpalm") || leer(s, "doorsteek")) faal("leer() klopt niet");
  nee(() => handel(s, "moves", { gekozen: MOVESETS.monnik.moves }), "moves: te veel moves meenemen lukt");
  nee(() => handel(s, "moves", { gekozen: ["handpalm", "handpalm"] }), "moves: twee keer dezelfde move lukt");
  handel(s, "moves", { gekozen: ["wervelschop", "ijzerenadem"] });
  if (gekozenMoves(s).join() !== "wervelschop,ijzerenadem" || !vechtwaarden(s, s.aan).vaardigheden.includes("wervelschop")) faal("moves: kiezen werkt niet");
  // het grootboek neemt moves nooit uit de save over: die geeft alleen de server
  const { aangevuld, grootboekVan: gv, metGrootboek: mg } = await import("../src/spel/grootboek.js");
  const boek = gv(vulAan({})); delete boek.moves; aangevuld(boek, s);
  if (boek.moves?.geleerd?.length !== 0 || mg(s, boek).moves.geleerd.length) faal("moves uit een (vervalste) save komen in het grootboek");
  // balans: een monnik met blote handen en licht gekleed is beter dan alleen vuisten, maar geen wondermiddel
  const kaal = vulAan({ ch: { naam: "M" } }); kaal.aan.wapen = "geen-wapen";
  if (!ITEM["geen-wapen"]) faal("geen-wapen bestaat niet (check.js)");
  const monnik = structuredClone(kaal); for (const id of ["handpalm", "vuistenregen", "drukpunt"]) leer(monnik, id);
  train(kaal, { kracht: 2, beh: 2 }); train(monnik, { kracht: 2, beh: 2 });
  const k0 = winkans(kaal, 1, 800), k1 = winkans(monnik, 1, 800), kf = winkans(train(vulAan({ ch: { naam: "F" } }), { kracht: 2, beh: 2 }), 1, 800);
  console.log(`  tegen ${STAD[1].naam}: blote vuisten ${k0}%, monnik (3 moves) ${k1}%, met framea ${kf}%`);
  // (ongeveer zo goed als een gewoon wapen: een andere stijl, geen betere)
  if (k1 < k0 + 8 || k1 < kf - 20) faal("de moves van de monnik helpen te weinig");
  if (k1 > kf + 20) faal("de moves van de monnik zijn te sterk");
  // de server rekent gevechten met moves precies zo uit als het spel (ook IJzeren adem: herstel)
  const { begin, beoordeel } = await import("../worker/scheidsrechter.js");
  const { soortVan, uitkomstVan } = await import("../src/data/gevechten.js");
  let gelijk = 0, gebruikt = 0;
  for (let i = 0; i < 6; i++) {
    const data = vulAan({ v: 5, ch: { naam: "M" }, verhaal: "klaar", voortgang: { woud: 4, noviomagus: 2 }, vrij: {}, vlaggen: {}, overleven: { beste: 0, run: null } });
    for (const id of ["wervelschop", "ijzerenadem", "drukpunt"]) leer(data, id);
    const bk = gv(data), { lopend, antwoord } = begin(data, bk, "noviomagus", 1, 300 + i);
    const g = maakGevecht(antwoord.opzet), r = toeval(i);
    while (!g.klaar && g.log.length < 1500) { const x = g.s[g.beurt]; doe(g, x.besturing === "speler" ? kiesActie({ ...g, rndAi: r }, x.id) : kiesActie(g, x.id)); }
    gebruikt += g.log.filter((a) => a.wie === "a" && VAARDIGHEDEN[a.type]?.set).length;
    const eigen = mg(data, bk);
    geefXp(eigen, xpVan(g.opzet, g.log, "a")); soortVan("noviomagus", 1).verwerk(eigen, uitkomstVan(g));
    const norm = (b) => JSON.stringify({ ...b, vlaggen: Object.keys(b.vlaggen ?? {}).sort() });
    if (norm(beoordeel(lopend, bk, g.log).boek) === norm(gv(eigen))) gelijk++;
  }
  if (gelijk !== 6) faal(`scheidsrechter rekent gevechten met moves anders (${gelijk}/6)`);
  if (!gebruikt) faal("in gevechten met moves worden ze nooit gebruikt");
}
if (fout) process.exit(1);
console.log("OK: gevechten eindigen, de moeilijkheid loopt op en het kamp helpt");
