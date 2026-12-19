// De gevechtsmotor: beurten, acties en wat daaruit volgt. Puur en voorspelbaar: geen graphics,
// geen Math.random. Hetzelfde begin (opzet + seed) met dezelfde acties geeft precies hetzelfde
// gevecht; daarom kan naspel.js een gevecht nadoen (server, raids, tests).
//
// Een gevecht heeft twee teams ("a" links, "b" rechts) met elk één of meer strijders (maakStrijder in
// regels.js) op een baan van vakken. Om de beurt doet één strijder één actie: de teams wisselen elkaar
// af en binnen een team is steeds de volgende aan de beurt; wie knock-out is, slaat over. Een ronde is
// om als iedereen één keer is geweest. Het team dat als laatste nog iemand overeind heeft, wint.
//
// Een actie is { type, doel? }: type uit opties() (vooruit, snel, schop …), doel het id van een
// vijand (standaard de dichtstbijzijnde). Een tekst ("snel") mag ook. doe() geeft een lijst
// gebeurtenissen terug voor animaties en tekst, elk met wie (id) en waar nodig doel:
//   herstel { wie, hp, sta }   lopen { van, naar, ren }   schop { raak, schade, van, naar, muur }   aanval { soort, raak, graad, schade,
//   zone, stuk, crit, geblokt, deuk } (graad: mis, schampt, raak of voltreffer; raak is waar bij alles behalve mis)   pantserweg { plek, id, naam }   verdoofd   suf   verdedig
//   uitdagen   rust { erbij }   publiek { publiek, delta, tekst }   ko { door, winnaar? }
//   vaardigheid { id, naam } (daarna de klappen die hij geeft)   fase { naam, tekst } (een baas verandert)
//   moe { schade } (uithouding kwijt)   tegenaanval { wie, doel } (daarna de klap die hij geeft)
//
// Een actie mag ook een zone hebben (hoofd, romp, armen, benen: ZONES in regels.js): daar mik je op.
// Pantser vangt een klap daar stevig op, maar maar één of twee keer; daarna ligt het eraf.
// Verdedigen geeft alleen uithouding (ADEM) als niemand je raakt voor je weer aan de beurt bent.
// Ritme (RITME): drie treffers op rij en je volgende aanval is een combo (telt als zwaar); afwisselen
// tussen snel, normaal en zwaar geeft wat trefkans, steeds hetzelfde verveelt het publiek.
//
// Missen is niet alleen een verloren beurt. Wie mist, bouwt focus op (strijder.focus, tot FOCUS.max):
// elk punt geeft meer trefkans en kritiekkans, en de volgende treffer verbruikt alles. Maar wie mist
// met een klap staat ook open (strijder.open, tot zijn volgende beurt): de ander raakt hem makkelijker
// en harder, en wie stond te verdedigen slaat meteen terug (een tegenaanval, gratis).
//
// Het publiek is de derde partij: een meter van -100 (voor team b) tot +100 (voor team a).
// Spektakel trekt het publiek naar je toe, saai of laf spel duwt het weg. Wie het publiek mee
// heeft, slaat harder; bij een volle meter volgt een kritieke treffer.
//
// Uitrusting en skills veranderen een strijder via strijder.aanp (spel/kenmerken.js): wat acties
// met een kenmerk kosten (kostVan), hoe vaak ze raken (kansErbij) en hoe hard (schadeMaal).
//
// Een nieuwe actie: een regel in opties() (wanneer mag het) en een tak in ACTIES (wat doet het);
// de HUD (ui/hud.js, ui/pult.js) laat hem zien. Iets dat maar sommige strijders kunnen, is een
// vaardigheid (vaardigheden.js): die hoeft hier niet bij.
import { BAAN, AANVALLEN, REN, SCHOP, GRADEN, ZONES, BREEKT, graadVan, raaktStuk, kiesZone, vangtOp } from "./regels.js";
import { VAARDIGHEDEN, bereikVan } from "./vaardigheden.js";
import { haak } from "./mods.js";
import { kenmerkenVan, kostVan, kansErbij, schadeMaal } from "./kenmerken.js";
import { toeval, afgeleid, nieuwSeed } from "./toeval.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const LOOP = 3;               // uithouding voor één vak lopen
// focus per misser: + trefkans en + kritiekkans per punt, tot max punten
export const FOCUS = { max: 3, kans: 0.08, krit: 0.05 };
// open na een misser: de ander krijgt + trefkans en × schade; een tegenaanval slaat met maal × wapenschade
export const OPEN = { kans: 0.15, schade: 1.25, tegen: 0.8 };
// ritme: na combo treffers op rij telt je volgende aanval als zware klap (zonder extra uithouding);
// een andere aanval dan de vorige geeft wissel trefkans erbij, saai keer hetzelfde verveelt het publiek
export const RITME = { combo: 3, wissel: 0.05, saai: 3 };
// verdedigen: zoveel uithouding als niemand je raakte voor je weer aan de beurt bent
export const ADEM = 10;
// Een computerstrijder kiest na zijn beurt al wat hij de volgende keer doet (ik.plan, zie ai.js), zodat
// de ander het kan zien aankomen. ai.js meldt zich hier aan (geen kringverwijzing).
let planner = null;
export const zetPlanner = (f) => { planner = f; };
function plan(g, ik) {
  if (planner && ik.besturing === "ai" && overeind(ik) && !g.klaar) ik.plan = planner(g, ik.id);
  else delete ik.plan;
}

// ---- een gevecht beginnen
// opzet: { strijders: [maakStrijder …], baan?, seed? }. De opzet wordt bewaard (g.opzet) om het
// gevecht later na te spelen; de strijders in het gevecht zijn kopieën.
export function maakGevecht({ strijders, baan = BAAN, seed = nieuwSeed() }) {
  const opzet = structuredClone({ strijders, baan, seed });
  const lijst = structuredClone(strijders), s = {};
  for (const x of lijst) { if (s[x.id]) throw new Error(`dubbel id in gevecht: ${x.id}`); s[x.id] = x; }
  const volgorde = rits(lijst);
  return {
    s, volgorde, baan, seed, opzet,
    log: [],                    // alle acties, in volgorde: [{ wie, type, doel? }]
    publiek: 0, beurt: volgorde[0], ronde: 1, klaar: null,
    rnd: toeval(seed),          // de worpen van het gevecht
    rndAi: afgeleid(seed, 1),   // de keuzes van computerstrijders (ai.js), apart van de worpen
  };
}
// Beurtvolgorde: de teams om en om (a1, b1, a2, b2 …); een groter team gaat aan het eind verder.
function rits(lijst) {
  const teams = [...new Set(lijst.map((x) => x.team))].map((t) => lijst.filter((x) => x.team === t));
  const uit = [];
  for (let i = 0; uit.length < lijst.length; i++) for (const t of teams) if (t[i]) uit.push(t[i].id);
  return uit;
}

// ---- wie, waar, wie tegen wie
export const strijders = (g) => Object.values(g.s);
export const overeind = (x) => x.hp > 0;
export const vijanden = (g, ik) => strijders(g).filter((x) => x.team !== ik.team && overeind(x));
export const bondgenoten = (g, ik) => strijders(g).filter((x) => x.team === ik.team && x !== ik && overeind(x));
export const aanZet = (g) => g.s[g.beurt];
// Team a loopt naar rechts, team b naar links.
export const richting = (ik) => (ik.team === "a" ? 1 : -1);
// Afstand in vakken tussen twee strijders (de vakken die ze innemen: x … x+grootte-1). 1 = ernaast.
export function afstand(ik, hij) {
  const a1 = ik.x, a2 = ik.x + (ik.grootte ?? 1) - 1, b1 = hij.x, b2 = hij.x + (hij.grootte ?? 1) - 1;
  return Math.max(b1 - a2, a1 - b2);
}
// De dichtstbijzijnde vijand (bij gelijke afstand: de zwakste).
export function dichtste(g, ik) {
  return vijanden(g, ik).sort((p, q) => afstand(ik, p) - afstand(ik, q) || p.hp - q.hp)[0] ?? null;
}
// Het doel van een actie: de genoemde vijand als die nog overeind staat, anders de dichtstbijzijnde.
export function doelVan(g, ik, doel) {
  const d = g.s[doel];
  return d && d.team !== ik.team && overeind(d) ? d : dichtste(g, ik);
}
// Hoeveel vakken ruimte je achter je hebt (tot de muur).
const ruimteAchter = (g, ik) => (richting(ik) > 0 ? ik.x : g.baan - (ik.grootte ?? 1) - ik.x);
// Hoeveel vakken je naar voren kunt (tot je naast de dichtstbijzijnde vijand staat).
const ruimteVoor = (g, ik) => { const d = dichtste(g, ik); return d ? afstand(ik, d) - 1 : 0; };
// gunst van het publiek voor een strijder, van -1 tot 1
export const gunst = (g, ik) => (ik.team === "a" ? g.publiek : -g.publiek) / 100;
const teken = (ik) => (ik.team === "a" ? 1 : -1);

function schuifPubliek(g, ik, n, ev, tekst) {
  const voor = g.publiek;
  g.publiek = clamp(g.publiek + teken(ik) * n, -100, 100);
  if (g.publiek !== voor) ev.push({ type: "publiek", publiek: g.publiek, delta: g.publiek - voor, tekst });
}

// zone: waar je op mikt (ZONES in regels.js: het hoofd is lastiger te raken)
export function trefkans(g, ik, hij, soort, zone = null) {
  let k = AANVALLEN[soort].kans + (ik.beh - hij.beh) * 0.02 + kansErbij(ik, kenmerkenVan(soort)) + bijKans(ik, hij) + (ZONES[zone]?.mik ?? 0)
    + (ik.vorige && ik.vorige !== soort ? RITME.wissel : 0);
  if (hij.verdedigt) k -= 0.15;
  if (ik.sta < ik.maxSta * 0.2) k -= 0.1;
  return clamp(k, 0.1, 0.95);
}
export function schopkans(g, ik, hij) {
  return clamp(SCHOP.kans + (ik.beh - hij.beh) * 0.02 + kansErbij(ik, ["schop"]) + bijKans(ik, hij) - (ik.sta < ik.maxSta * 0.2 ? 0.1 : 0), 0.2, 0.95);
}
// wat missers opleveren: jouw focus, en de ander die open staat
const bijKans = (ik, hij) => (ik.focus ?? 0) * FOCUS.kans + (hij.open ? OPEN.kans : 0);
const meerFocus = (ik) => { ik.focus = Math.min(FOCUS.max, (ik.focus ?? 0) + 1); return ik.focus; };

// ---- wat mag er?
// Welke acties mag strijder id nu doen, tegen doel (standaard de dichtstbijzijnde vijand)?
// Geeft per actie { mag, waarom, kans? }. zone: waar je op mikt (verandert de trefkans van aanvallen).
export function opties(g, id, doel, zone = null) {
  const ik = g.s[id], hij = doelVan(g, ik, doel), o = {};
  const d = hij ? afstand(ik, hij) : Infinity, voor = ruimteVoor(g, ik), achter = ruimteAchter(g, ik);
  const bereik = d <= ik.W.bereik, k = (type, basis) => kostVan(ik, type, basis);
  o.vooruit = { mag: voor > 0 && ik.sta >= k("vooruit", LOOP), kost: k("vooruit", LOOP), waarom: voor <= 0 ? "Je staat er al tegenaan" : "Te moe" };
  o.terug = { mag: achter > 0 && ik.sta >= k("terug", LOOP), kost: k("terug", LOOP), waarom: achter ? "Te moe" : "Je staat tegen de muur" };
  o.renvooruit = { mag: voor > 1 && ik.sta >= k("renvooruit", REN.kost), kost: k("renvooruit", REN.kost), waarom: voor <= 1 ? "Te dichtbij om te rennen" : "Te moe" };
  o.renterug = { mag: achter > 1 && ik.sta >= k("renterug", REN.kost), kost: k("renterug", REN.kost), waarom: achter > 1 ? "Te moe" : "Geen ruimte" };
  o.schop = { mag: !!hij && d === 1 && ik.sta >= k("schop", SCHOP.kost), kost: k("schop", SCHOP.kost), waarom: d > 1 ? "Te ver weg" : "Te moe", kans: hij ? schopkans(g, ik, hij) : 0 };
  for (const s of Object.keys(AANVALLEN)) o[s] = { mag: !!hij && bereik && ik.sta >= k(s, AANVALLEN[s].kost), kost: k(s, AANVALLEN[s].kost), waarom: !bereik ? "Te ver weg" : "Te moe", kans: hij ? trefkans(g, ik, hij, s, zone) : 0, combo: (ik.reeks ?? 0) >= RITME.combo };
  o.verdedig = { mag: true }; o.uitdagen = { mag: true }; o.rust = { mag: true };
  for (const n of ik.niet ?? []) if (o[n]) o[n] = { mag: false, waarom: "Kan dit niet" };
  // vaardigheden: genoeg uithouding, niet aan het afkoelen, en het doelwit dichtbij genoeg
  for (const v of ik.vaardigheden ?? []) {
    const V = VAARDIGHEDEN[v]; if (!V) continue;
    const br = bereikVan(V, ik), over = ik.afkoel?.[v] ?? 0, dichtbij = br === null || (!!hij && d <= br);
    const kost = kostVan(ik, v, V.kost);
    const mag = !over && ik.sta >= kost && dichtbij && (V.mag?.(motorVoor(g, ik, hij, [])) ?? true);
    o[v] = { mag, vaardigheid: true, naam: V.naam, kort: V.kort ?? V.naam, icoon: V.icoon, kost, over, uitleg: V.uitleg,
      waarom: over ? `Nog ${over} ${over === 1 ? "beurt" : "beurten"}` : ik.sta < kost ? "Te moe" : !dichtbij ? "Te ver weg" : "Kan nu niet" };
  }
  return o;
}

// ---- een actie uitvoeren
// Doet de actie van wie er aan zet is en geeft de gebeurtenissen terug. Mag de actie niet (te moe,
// te ver weg), dan verdedigt de strijder. Daarna is de volgende aan de beurt.
export function doe(g, actie) {
  if (g.klaar) return [];
  const a = typeof actie === "string" ? { type: actie } : { ...actie };
  const ik = aanZet(g), ev = [];
  const zone = ZONES[a.zone] ? a.zone : null;
  g.log.push({ wie: ik.id, type: a.type, ...(a.doel ? { doel: a.doel } : {}), ...(zone ? { zone } : {}) });
  // verdedigd en niemand raakte je (ook geen blok): dan kwam je op adem
  if (ik.verdedigt && !ik.gestoord) {
    const voor = ik.sta; ik.sta = Math.min(ik.maxSta, ik.sta + ADEM);
    if (ik.sta > voor) ev.push({ type: "herstel", wie: ik.id, hp: 0, sta: ik.sta - voor, adem: true });
  }
  ik.verdedigt = false; ik.gestoord = false;
  if (ik.verdoofd) {
    // verdoofd: deze beurt sla je over (wel wat op adem komen)
    ik.verdoofd = false; ik.sta = Math.min(ik.maxSta, ik.sta + 5);
    ev.push({ type: "suf", wie: ik.id });
    plan(g, ik);
    volgende(g);
    return ev;
  }
  // elke beurt een beetje op adem komen; het publiek mee hebben geeft vleugels
  ik.sta = Math.min(ik.maxSta, ik.sta + 5 + (gunst(g, ik) > 0.5 ? 3 : 0));
  haak(g, ik, "beurt", { ev });
  const hij = doelVan(g, ik, a.doel);
  const type = opties(g, ik.id, hij?.id)[a.type]?.mag ? a.type : "verdedig";
  g.mik = zone; g.treffers = 0; g.missers = 0;          // alleen voor deze actie (zie klap)
  if (VAARDIGHEDEN[type]) vaardigheid(g, ik, hij, ev, type);
  else (ACTIES[type] ?? ACTIES[AANVALLEN[type] ? "aanval" : "verdedig"])(g, ik, hij, ev, type);
  // treffers op rij (een combo): een misser breekt de reeks, lopen of verdedigen niet
  if (g.missers) ik.reeks = 0; else if (g.treffers) ik.reeks = (ik.reeks ?? 0) + 1;
  delete g.mik; delete g.treffers; delete g.missers;
  plan(g, ik);
  if (!g.klaar) volgende(g);
  return ev;
}

function vaardigheid(g, ik, hij, ev, id) {
  const V = VAARDIGHEDEN[id];
  ik.sta -= kostVan(ik, id, V.kost); ik.afkoel ??= {}; ik.afkoel[id] = V.afkoel + 1;    // afkoel = zoveel eigen beurten moet je wachten
  ev.push({ type: "vaardigheid", wie: ik.id, id, naam: V.naam, ...(hij ? { doel: hij.id } : {}) });
  V.doe(motorVoor(g, ik, hij, ev, V.anim, kenmerkenVan(id)));
}
// Wat een vaardigheid mag gebruiken (zie vaardigheden.js). Alles loopt via de motor, zodat
// gebeurtenissen, publiek, fases en knock-outs overal hetzelfde gaan.
function motorVoor(g, ik, hij, ev, anim = "normaal", kenmerken = ["vaardigheid"]) {
  return {
    g, ik, hij, R: g.rnd,
    klap: (doel, o = {}) => klap(g, ik, doel, ev, { anim, kenmerken, ...o }),
    duw: (doel, n) => duw(g, ik, doel, n, ev),
    moe: (doel, n) => { const voor = doel.sta; doel.sta = Math.max(0, doel.sta - n); ev.push({ type: "moe", wie: doel.id, door: ik.id, schade: voor - doel.sta }); },
    publiek: (n, tekst) => schuifPubliek(g, ik, n, ev, tekst),
    herstel: (doel, { hp = 0, sta = 0 } = {}) => {
      const h = Math.min(doel.maxHp - doel.hp, Math.max(0, Math.round(hp))), s = Math.min(doel.maxSta - doel.sta, Math.max(0, Math.round(sta)));
      doel.hp += h; doel.sta += s; ev.push({ type: "herstel", wie: doel.id, hp: h, sta: s });
    },
    vijanden: (bereik = Infinity) => vijanden(g, ik).filter((v) => afstand(ik, v) <= bereik),
    afstand: (doel) => afstand(ik, doel),
  };
}

// Schade: leven eraf, en kijk of een baas daardoor van fase wisselt (de knock-out komt apart, valt()).
function verlies(g, hij, n, ev) {
  hij.hp = Math.max(0, hij.hp - n);
  const F = hij.fases?.[hij.fase ?? 0];
  if (F && hij.hp > 0 && hij.hp <= hij.maxHp * F.onder) {
    hij.fase = (hij.fase ?? 0) + 1;
    for (const [k, v] of Object.entries(F.stats ?? {})) hij[k] += v;
    if (F.vaardigheden) hij.vaardigheden = [...new Set([...hij.vaardigheden, ...F.vaardigheden])];
    if (F.brein) hij.brein = F.brein;
    if (F.herstel) { hij.sta = hij.maxSta; hij.afkoel = {}; }
    hij.verdoofd = false;
    ev.push({ type: "fase", wie: hij.id, naam: F.naam, tekst: F.tekst });
  }
}

// Wegduwen, niet verder dan de muur; wie tegen de muur vliegt, krijgt een tik extra.
function duw(g, ik, hij, n, ev) {
  const van = hij.x, naar = clamp(hij.x + richting(ik) * n, 0, g.baan - (hij.grootte ?? 1)), muur = Math.abs(naar - hij.x) < n;
  hij.x = naar;
  const schade = muur ? 3 : 0;
  if (schade) verlies(g, hij, schade, ev);
  ev.push({ type: "duw", wie: hij.id, door: ik.id, van, naar, muur, schade });
  valt(g, ik, hij, ev);
}

// Eén klap van ik op hij: mis, schampt, raak of voltreffer (graadVan in regels.js), waar, welk pantser, hoeveel schade, slijtage, publiek.
// o: maal (× wapenschade), kans (trefkans), W (wapenwaarden, standaard die van ik), zwaar (telt als
// zware klap), verdoof (× kans op verdoven), breek (× pantser breken), geenBlok (schild helpt niet), zone (waar),
// soort/anim (voor het scherm), kenmerken (voor de aanpassingen van ik), tegen (dit is zelf een
// tegenaanval: daar volgt er geen op). Geeft de gebeurtenis terug.
function klap(g, ik, hij, ev, o) {
  const W = o.W ?? ik.W, R = g.rnd, maal = o.maal ?? 1, zwaar = !!o.zwaar;
  const e = { type: "aanval", wie: ik.id, doel: hij.id, soort: o.anim ?? o.soort ?? "normaal", wapen: W.soort, raak: false, graad: "mis", schade: 0, crit: false, geblokt: false };
  if (o.tegen) e.tegen = true;
  if (!overeind(ik) || !overeind(hij)) return e;          // neergegaan (bv. door een tegenaanval): niets meer
  // waar je op mikt: de zone van je actie (niet bij een tegenaanval: die valt waar hij valt)
  const eigen = !o.tegen && ik.id === g.beurt, mik = o.zone ?? (eigen ? g.mik : null);
  const kans = clamp((o.kans ?? trefkans(g, ik, hij, "normaal")) + (ZONES[mik]?.mik ?? 0), 0.05, 0.95);
  const graad = graadVan(R(), kans), G = GRADEN[graad];
  e.graad = graad; e.raak = graad !== "mis";
  if (eigen) { if (e.raak) g.treffers++; else g.missers++; }
  if (!e.raak) {
    // mis: focus erbij, maar je staat open
    e.focus = meerFocus(ik); ik.open = true;
    ev.push(e);
    if (zwaar) schuifPubliek(g, ik, -6, ev, "Mis! Het publiek lacht.");
    tegenaanval(g, hij, ik, ev, o);
    return e;
  }
  // raak: de opgebouwde focus is op (de kritiekkans telt hem nog mee)
  const focus = ik.focus ?? 0; ik.focus = 0;
  if (focus) e.metFocus = focus;
  if (hij.open) e.open = true;
  hij.gestoord = true;                                    // geraakt (of geblokt): geen adem als hij verdedigt
  let s = ((W.schade[0] + R() * (W.schade[1] - W.schade[0])) * maal + ik.kracht * 0.5) * schadeMaal(ik, o.kenmerken ?? [], W.delen);
  // waar valt de klap (waar je op mikte, anders toeval), en welk stuk pantser (of kleding) vangt hem op?
  e.zone = mik ?? kiesZone(R);
  if (mik) e.gemikt = true;
  const st = raaktStuk(hij.stukken, e.zone, W, R);
  s -= hij.pantser + (st ? vangtOp(st, W, 1 / (hij.slijt ?? 1)) * (G?.pantser ?? 1) : 0);
  s *= ZONES[e.zone].maal;
  s *= (1 + 0.3 * Math.max(0, gunst(g, ik))) * (G?.maal ?? 1);
  if (e.open) s *= OPEN.schade;
  // een schampende klap is nooit kritiek (een volle meter wacht dan op de volgende echte treffer)
  let volMeter = false;
  if (graad !== "schampt" && gunst(g, ik) >= 1) { e.crit = volMeter = true; g.publiek = teken(ik) * 50; }
  else if (R() < W.krit + focus * FOCUS.krit && graad !== "schampt") e.crit = true;
  if (e.crit) s *= 1.6;
  // een schild vangt een deel op; knotsen en bijlen slaan er beter doorheen
  if (hij.verdedigt && !o.geenBlok) { e.geblokt = true; s *= 1 - (1 - hij.blok) * (1 - W.schild); }
  e.schade = Math.max(1, Math.round(s));
  // eigenschappen van de uitrusting mogen de schade nog aanpassen (e.schade) of iets extra's doen
  haak(g, ik, "bijRaak", { e, ev, doel: hij });
  haak(g, hij, "bijGeraakt", { e, ev, aanvaller: ik });
  const naVerlies = [];
  verlies(g, hij, e.schade, naVerlies);
  if (st && !st.vast) {
    // pantser vangt maar 1 of 2 klappen op; knotsen, hamers, bijlen en voltreffers slaan het meteen stuk
    e.stuk = st.id;
    st.over = Math.max(0, st.over - (W.breek * (o.breek ?? 1) >= BREEKT || graad === "voltreffer" ? 2 : 1));
    if (st.over > 0) e.deuk = { id: st.id, plek: st.plek, naam: st.naam, over: st.over / st.houdt };
  }
  ev.push(e, ...naVerlies);
  if (st && !st.vast && st.over <= 0) {
    hij.stukken = hij.stukken.filter((p) => p !== st);
    ev.push({ type: "pantserweg", wie: hij.id, plek: st.plek, id: st.id, naam: st.naam });
    schuifPubliek(g, ik, 8, ev, `${hij.naam} verliest zijn ${st.naam.toLowerCase()}!`);
  }
  if (!e.geblokt && graad !== "schampt" && hij.hp > 0 && R() < W.verdoof * (o.verdoof ?? (zwaar ? 1.5 : 1))) {
    hij.verdoofd = true; ev.push({ type: "verdoofd", wie: hij.id });
  }
  if (volMeter) ev.push({ type: "publiek", publiek: g.publiek, delta: 0, tekst: "Kritieke treffer! Het publiek ontploft!" });
  else if (e.crit) schuifPubliek(g, ik, Math.round(e.schade * 1.6) + 10, ev, "Kritieke treffer! Het publiek ontploft!");
  else if (e.geblokt) schuifPubliek(g, hij, 4, ev, `${hij.naam} vangt de klap op!`);
  else if (graad === "schampt") schuifPubliek(g, ik, Math.round(e.schade), ev, "Geschampt! Het publiek houdt de adem in.");
  else if (graad === "voltreffer") schuifPubliek(g, ik, Math.round(e.schade * 1.8 + (zwaar ? 8 : 0)) + 4, ev, "Voltreffer! Recht tussen de naden!");
  else schuifPubliek(g, ik, Math.round(e.schade * 1.6 + (zwaar ? 8 : 0)), ev, zwaar ? "Wat een klap! Het publiek brult!" : "Raak! Het publiek juicht.");
  valt(g, ik, hij, ev);
  return e;
}

// Wie verdedigt en de misser kan raken, slaat meteen terug: één keer per beurt, niet als hij verdoofd
// is, en niet op een tegenaanval.
function tegenaanval(g, hij, ik, ev, o) {
  if (o.tegen || !hij.verdedigt || hij.verdoofd || !overeind(hij) || !overeind(ik) || g.klaar) return;
  if ((hij.niet ?? []).includes("normaal") || afstand(hij, ik) > hij.W.bereik || hij.tegenBeurt === g.log.length) return;
  hij.tegenBeurt = g.log.length;
  ev.push({ type: "tegenaanval", wie: hij.id, doel: ik.id });
  klap(g, hij, ik, ev, { soort: "normaal", maal: OPEN.tegen, kans: trefkans(g, hij, ik, "normaal"), kenmerken: kenmerkenVan("normaal"), tegen: true });
}

// De volgende in de beurtvolgorde die nog overeind staat; na de laatste begint een nieuwe ronde.
function volgende(g) {
  let i = g.volgorde.indexOf(g.beurt);
  for (let n = 0; n < g.volgorde.length; n++) {
    if (++i >= g.volgorde.length) { i = 0; g.ronde++; }
    const x = g.s[g.volgorde[i]];
    if (!overeind(x)) continue;
    g.beurt = x.id;
    x.open = false;            // je opening is voorbij zodra je weer aan de beurt bent
    // afkoelen: als je aan de beurt komt een tel minder (zodat de knoppen meteen kloppen)
    for (const v of Object.keys(x.afkoel ?? {})) if (--x.afkoel[v] <= 0) delete x.afkoel[v];
    return;
  }
}

// Iemand gaat neer: knock-out, en als zijn hele team ligt, is het gevecht voorbij.
function valt(g, door, hij, ev) {
  if (hij.hp > 0 || hij.neer) return;
  hij.neer = true; hij.verdedigt = false; hij.verdoofd = false;
  const e = { type: "ko", wie: hij.id, door: door.id };
  if (!strijders(g).some((x) => x.team === hij.team && overeind(x))) { g.klaar = door.team; e.winnaar = door.team; }
  ev.push(e);
  schuifPubliek(g, door, e.winnaar ? 30 : 15, ev, e.winnaar ? `${door.naam} wint! Het publiek staat op de banken!` : `${hij.naam} gaat neer!`);
}

// Per actie: (g, ik, hij, ev, type) → schrijft gebeurtenissen in ev.
const ACTIES = {
  vooruit: lopen, terug: lopen,
  renvooruit: rennen, renterug: rennen,
  schop(g, ik, hij, ev) {
    ik.sta -= kostVan(ik, "schop", SCHOP.kost);
    const R = g.rnd, dir = richting(ik);
    const raak = R() < schopkans(g, ik, hij);
    const e = { type: "schop", wie: ik.id, doel: hij.id, raak, schade: 0, van: hij.x, naar: hij.x, muur: false };
    // een misse schop geeft focus, maar zet je niet open (je wapen blijft voor je)
    if (!raak) { e.focus = meerFocus(ik); ev.push(e); return; }
    if (ik.focus) { e.metFocus = ik.focus; ik.focus = 0; }
    // een schop gaat door een verdediging heen, maar duwt dan minder ver
    const duw = hij.verdedigt ? 1 : SCHOP.duw;
    const naar = clamp(hij.x + dir * duw, 0, g.baan - (hij.grootte ?? 1));
    e.muur = Math.abs(naar - hij.x) < duw;              // tegen de muur aan geschopt
    hij.x = naar; hij.verdedigt = false; hij.gestoord = true; e.naar = naar;
    e.schade = Math.max(1, Math.round((SCHOP.schade[0] + R() * (SCHOP.schade[1] - SCHOP.schade[0]) + ik.kracht * 0.25 + (e.muur ? 4 : 0)) * schadeMaal(ik, ["schop"], { stomp: 1 })));
    const na = []; verlies(g, hij, e.schade, na);
    ev.push(e, ...na);
    schuifPubliek(g, ik, e.muur ? 12 : 6, ev, e.muur ? "Tegen de muur! Het publiek gaat uit z'n dak!" : "Wat een trap!");
    valt(g, ik, hij, ev);
  },
  aanval(g, ik, hij, ev, soort) {
    const A = AANVALLEN[soort], Z = AANVALLEN.zwaar;
    ik.sta -= kostVan(ik, soort, A.kost);
    // een combo (treffers op rij): deze klap telt als een zware, voor de prijs van wat je koos
    const combo = (ik.reeks ?? 0) >= RITME.combo;
    if (combo) ik.reeks = 0;
    const kans = trefkans(g, ik, hij, soort);
    // afwisselen: dezelfde aanval te vaak achter elkaar verveelt het publiek
    ik.zelfde = ik.vorige === soort ? (ik.zelfde ?? 1) + 1 : 1; ik.vorige = soort;
    const e = klap(g, ik, hij, ev, { soort, maal: combo ? Math.max(A.maal, Z.maal) : A.maal, kans, zwaar: combo || soort === "zwaar", kenmerken: kenmerkenVan(soort) });
    if (combo) { e.combo = true; if (e.raak) schuifPubliek(g, ik, 12, ev, "Combo! Het publiek gaat los!"); }
    if (ik.zelfde >= RITME.saai) schuifPubliek(g, ik, -4, ev, "Steeds hetzelfde… het publiek gaapt.");
  },
  // verdedigen: je schild omhoog; raakt niemand je voor je weer aan de beurt bent, dan kom je op adem (doe)
  verdedig(g, ik, hij, ev) {
    ik.verdedigt = true; ik.gestoord = false;
    ev.push({ type: "verdedig", wie: ik.id });
  },
  uitdagen(g, ik, hij, ev) {
    ev.push({ type: "uitdagen", wie: ik.id });
    schuifPubliek(g, ik, 10 + ik.charisma * 2 + Math.round(g.rnd() * 6), ev, `${ik.naam} zweept het publiek op!`);
  },
  rust(g, ik, hij, ev) {
    const voor = ik.sta; ik.sta = Math.min(ik.maxSta, ik.sta + 25);
    ev.push({ type: "rust", wie: ik.id, erbij: ik.sta - voor });
    schuifPubliek(g, ik, -8, ev, "Het publiek verveelt zich…");
  },
};

function lopen(g, ik, hij, ev, type) {
  const van = ik.x;
  ik.x = clamp(ik.x + (type === "vooruit" ? 1 : -1) * richting(ik), 0, g.baan - (ik.grootte ?? 1)); ik.sta -= kostVan(ik, type, LOOP);
  ev.push({ type: "lopen", wie: ik.id, van, naar: ik.x });
  if (type === "terug") schuifPubliek(g, ik, -4, ev, "Het publiek fluit: niet weglopen!");
}
// rennen: tot 3 vakken in één keer, maar niet tegen een vijand aan of door de muur
function rennen(g, ik, hij, ev, type) {
  const van = ik.x, vooruit = type === "renvooruit";
  const n = Math.min(REN.vakken, vooruit ? ruimteVoor(g, ik) : ruimteAchter(g, ik));
  ik.x += (vooruit ? 1 : -1) * richting(ik) * n; ik.sta -= kostVan(ik, type, REN.kost);
  ev.push({ type: "lopen", wie: ik.id, van, naar: ik.x, ren: true });
  if (vooruit) schuifPubliek(g, ik, 5, ev, `${ik.naam} stormt naar voren!`);
  else schuifPubliek(g, ik, -6, ev, "Het publiek joelt: rent hij weg?");
}
