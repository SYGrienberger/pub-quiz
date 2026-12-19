// Monsters: tegenstanders die geen mens zijn. Zelfde vorm als een tegenstander in verhaal.js
// (naam, titel, stats, intro, beloning …), maar zonder uitrusting:
//   monster      welk model (spel/monsters.js); kleur: de hoofdkleur van het model
//   W            zijn "wapen" (klauwen, tanden): dezelfde velden als WAPENS in spel/regels.js
//   stukken      zijn huid (schubben, vacht): stukken zoals pantser, meestal vast (houdt altijd)
//   vaardigheden, fases, brein, niet, grootte (vakken): zie maakStrijder in spel/regels.js
// Een nieuw monster = een regel hier (en een model in spel/monsters.js als het er nog geen heeft).
import { stuk } from "../spel/regels.js";

const schubben = (weer) => stuk("schubben", { naam: "Drakenschubben", plek: "huid", vast: true, dekt: { romp: 1, hoofd: 0.7, armen: 0.9, benen: 0.9 }, weer });

export const MONSTERS = {
  draak: {
    naam: "Nidhögg", titel: "De draak van de Veluwe", monster: "draak", kleur: "#7a2a24", baas: true, grootte: 3,
    stats: { hp: 400, sta: 90, kracht: 6, beh: 2, charisma: 0, blok: 0.6 },
    W: { naam: "Klauwen en tanden", cat: "klauw", schade: [9, 15], bereik: 1, soort: "slag", delen: { snij: 0.6, doorboor: 0.4 }, door: 0.15, breek: 3, schild: 0.3, krit: 0.06, verdoof: 0.08 },
    // snijden glijdt van de schubben af, een speerpunt gaat ertussen: hier telt je wapenkeuze
    stukken: [schubben({ snij: 5, doorboor: 1.8, stomp: 2.5, vuur: 20 })],
    vaardigheden: ["vuuradem", "staartzwaai", "brul"],
    fases: [
      { onder: 0.5, naam: "DE DRAAK RIJST OP", tekst: "Nidhögg spreidt zijn vleugels. De grond trilt.", stats: { kracht: 2 }, herstel: true },
      { onder: 0.2, naam: "LAATSTE VUUR", tekst: "Gewond en woedend spuwt de draak alles wat hij heeft!", herstel: true, brein: "beest" },
    ],
    brein: "beest", niet: ["schop", "uitdagen", "renvooruit", "renterug"],
    beloning: 400,
    intro: ["Uit de rook stapt iets wat niemand ooit heeft gezien.", "Schubben als schilden. Ogen als gloeiende kolen.", "Nidhögg. De draak van de Veluwe."],
  },
};
