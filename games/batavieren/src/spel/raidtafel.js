// De raidtafel: het verloop van een raid, zonder netwerk. worker/raid.js zet er de verbindingen
// omheen (één Durable Object per raid); scripts/check.js test hem los.
//
// Een tafel (T) is gewone data, zodat de server hem kan bewaren:
//   { raid, lobby, fase: "lobby" | "gevecht" | "klaar", spelers: [{ pid, naam }], host,
//     opzet, bron, log, ids: { pid: strijder-id }, tot (tijd waarop de speler aan zet moet zijn), uitkomst }
// Het gevecht zelf (g) bewaren we niet: dat is altijd opnieuw te maken uit opzet en log.
//
// Elke actie, ook die van de computer, komt in de log. De spelers krijgen de log en spelen hem
// in dezelfde volgorde na: zo ziet iedereen precies hetzelfde gevecht.
import { TAFELS as RAIDS } from "../data/raids.js";
import { raidOpzet, SPELER_IDS, DUEL_IDS } from "../data/modi/raid.regels.js";
import { doe, aanZet } from "./strijd.js";
import { kiesActie } from "./ai.js";
import { speelNa, MAX_ACTIES } from "./naspel.js";

export const BEURT_MS = 30_000;          // zo lang heb je voor een zet; daarna verdedig je vanzelf
export const WEG_MS = 8_000;             // als je de verbinding kwijt bent, wachten we korter

export class Nee extends Error {}

// alleen: (optioneel) de pids die erin mogen (een tweegevecht: wie uitdaagt en wie uitgedaagd is)
export const nieuweTafel = (raid, lobby, { alleen = null } = {}) => {
  if (!RAIDS[raid]) throw new Nee("Die raid bestaat niet.");
  return { raid, lobby, fase: "lobby", spelers: [], host: null, log: [], alleen };
};
export const isDuel = (T) => !!RAIDS[T.raid]?.duel;
// een tweegevecht begint vanzelf zodra beide spelers er zijn
export const klaarVoorStart = (T) => isDuel(T) && T.fase === "lobby" && T.spelers.length === 2;

// Iemand komt erbij (in de lobby). Een speler die er al is, mag gewoon terugkomen.
export function erbij(T, pid, naam) {
  if (T.spelers.some((s) => s.pid === pid)) return;
  if (T.fase !== "lobby") throw new Nee("Deze raid is al begonnen.");
  if (T.alleen && !T.alleen.includes(pid)) throw new Nee("Deze uitdaging is niet voor jou.");
  if (T.spelers.length >= RAIDS[T.raid].max) throw new Nee("Deze raid is vol.");
  T.spelers.push({ pid, naam });
  T.host ??= pid;
}

// Iemand gaat weg (alleen in de lobby; in een gevecht blijf je meedoen, de tijd loopt dan door).
export function eraf(T, pid) {
  if (T.fase !== "lobby") return;
  T.spelers = T.spelers.filter((s) => s.pid !== pid);
  if (T.host === pid) T.host = T.spelers[0]?.pid ?? null;
}

// De host begint. saves: per pid de save van die speler.
export function begin(T, pid, saves, seed, nu = Date.now()) {
  if (T.fase !== "lobby") throw new Nee("De raid is al begonnen.");
  if (pid !== T.host) throw new Nee("Alleen wie de raid maakte, kan beginnen.");
  if (T.spelers.length < RAIDS[T.raid].min) throw new Nee(`Er zijn minstens ${RAIDS[T.raid].min} spelers nodig.`);
  const { opzet, bron } = raidOpzet(T.raid, T.spelers.map((s) => saves[s.pid]), seed);
  Object.assign(T, { fase: "gevecht", opzet, bron, log: [], ids: Object.fromEntries(T.spelers.map((s, i) => [s.pid, (isDuel(T) ? DUEL_IDS : SPELER_IDS)[i]])) });
  const g = gevechtVan(T);
  draai(T, g, nu);
  return g;
}

// Het gevecht zoals het nu staat (de log is van de server zelf: alles naspelen zoals het ging).
export function gevechtVan(T) {
  const g = speelNa(T.opzet, T.log);
  if (g.fout) throw new Error(`raidlog klopt niet: ${g.fout}`);
  return g;
}

// Wie (pid) er aan zet is, of null (de computer, of het gevecht is klaar).
export function wieAanZet(T, g) {
  if (g.klaar) return null;
  const id = aanZet(g).id;
  return Object.keys(T.ids).find((p) => T.ids[p] === id) ?? null;
}

// Laat de computer zetten tot er een speler aan zet is (of het gevecht klaar is).
function draai(T, g, nu) {
  while (!g.klaar && g.log.length < MAX_ACTIES && !wieAanZet(T, g)) doe(g, kiesActie(g, aanZet(g).id));
  T.log = g.log;
  if (g.klaar || g.log.length >= MAX_ACTIES) { T.fase = "klaar"; T.uitkomst = { winnaar: g.klaar || null }; T.tot = null; }
  else T.tot = nu + BEURT_MS;
}

// Een speler doet een zet. Geeft de acties die erbij kwamen (de zet en wat de computer daarna deed).
export function zet(T, g, pid, actie, nu = Date.now()) {
  if (T.fase !== "gevecht") throw new Nee("Er is geen gevecht bezig.");
  if (wieAanZet(T, g) !== pid) throw new Nee("Je bent niet aan de beurt.");
  const vanaf = g.log.length;
  doe(g, { type: String(actie?.type ?? "verdedig"), ...(typeof actie?.doel === "string" ? { doel: actie.doel } : {}), ...(typeof actie?.zone === "string" ? { zone: actie.zone } : {}) });
  draai(T, g, nu);
  return g.log.slice(vanaf);
}

// De tijd is om: de speler aan zet verdedigt vanzelf. Geeft de nieuwe acties (of [] als het nog niet zover is).
export function tijdOm(T, g, nu = Date.now()) {
  const pid = wieAanZet(T, g);
  if (T.fase !== "gevecht" || !pid || nu < T.tot) return [];
  return zet(T, g, pid, { type: "verdedig" }, nu);
}

// Wat iedereen mag weten (zonder de saves en de interne gegevens).
// Hoe het afliep voor speler pid (zijn team won of niet).
export const uitkomstVoor = (T, pid) => ({ klaar: true, gewonnen: !!T.uitkomst?.winnaar && T.opzet.strijders.find((x) => x.id === T.ids[pid])?.team === T.uitkomst.winnaar });

export const openbaar = (T) => ({ raid: T.raid, duel: isDuel(T), lobby: T.lobby, fase: T.fase, host: T.host, spelers: T.spelers.map((s) => ({ pid: s.pid, naam: s.naam, id: T.ids?.[s.pid] ?? null })), tot: T.tot ?? null });
