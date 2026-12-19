// Raids: gevechten met meer echte spelers samen (2 tot 4) tegen een sterke vijand. Om de beurt,
// zoals altijd; de server (worker/raid.js) houdt het gevecht bij en stuurt elke zet naar iedereen.
// Ze staan op het missiebord van hun gebied.
//
// Een raid:
//   naam, tekst          op het missiebord
//   gebied               in welk kamp hij hangt (achtergrond en publiek van het gevecht)
//   min, max             hoeveel spelers
//   open(save)           vanaf wanneer je mee mag doen
//   baan                 aantal vakken
//   vijanden(n)          de vijanden bij n spelers (sterker met meer spelers)
//   intro                regels voor de verteller aan het begin
//   beloning             { goud } per speler (de eerste overwinning; daarna de helft)
// Een nieuwe raid = een regel hier. Missiebord, lobby, server en beloning volgen vanzelf.
import { MONSTERS } from "./monsters.js";
import { legionair } from "./missies.js";

export const RAIDS = {
  cohort: {
    naam: "De zevende cohort", gebied: "noviomagus", min: 2, max: 4, baan: 13,
    tekst: "Een afdeling legionairs wil de Bataven een lesje leren. Samen met andere Bataven ga je de arena in.",
    open: (save) => (save.voortgang.noviomagus ?? 0) >= 1,
    vijanden: (n) => Array.from({ length: n + 1 }, (_, i) => legionair(["Marcus", "Titus", "Gaius", "Lucius", "Servius"][i], ["gladius", "pilum", "gladius", "spatha", "pilum"][i])),
    intro: ["De poort gaat open. Tegenover jullie staat een rij schilden.", "\"Voor de keizer!\" roepen de legionairs. Het publiek joelt."],
    beloning: { goud: 160 },
  },
  draak: {
    naam: "Nidhögg ontwaakt", gebied: "noviomagus", min: 2, max: 4, baan: 15,
    tekst: "De draak is terug, groter en bozer. Alleen met andere Bataven samen heb je een kans.",
    open: (save) => (save.voortgang.noviomagus ?? 0) >= 4,
    // de draak groeit mee met het aantal spelers
    vijanden: (n) => {
      const D = MONSTERS.draak;
      return [{ ...D, stats: { ...D.stats, hp: Math.round(D.stats.hp * 0.4 * n), kracht: D.stats.kracht + Math.max(0, n - 2) * 2 } }];
    },
    intro: ["De grond trilt. Uit de heide komt Nidhögg, groter dan ooit.", "Vandaag vecht niemand alleen."],
    beloning: { goud: 420 },
  },
};

// Het tweegevecht: twee spelers tegen elkaar, live. Je daagt iemand uit vanaf de ranglijst
// (worker/index.js: /api/uitdaging); daarna loopt het als een raid met twee teams van één.
export const DUEL = {
  naam: "Tweegevecht", gebied: "noviomagus", min: 2, max: 2, baan: 9, duel: true,
  tekst: "Batavier tegen Batavier, live. Telt niet voor je overwinningen in het verhaal, wel voor je tweegevechten.",
  open: (save) => (save.voortgang.noviomagus ?? 0) >= 4,    // zoals de ranglijst: Noviomagus uitgespeeld
  intro: ["Twee Bataven, één arena. Het publiek kiest geen kant."],
  beloning: { goud: 25 },
};
// Alles wat op een raidtafel gespeeld wordt (worker/raid.js): de raids en het tweegevecht.
export const TAFELS = { ...RAIDS, duel: DUEL };
