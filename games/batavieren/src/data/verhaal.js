// Het verhaal van een nieuwe strijder: wakker worden in het bos zonder kleren, je spiegelbeeld
// zien (de karaktermaker) en dan met blote vuisten je kleren terugvechten van een kale man.
// Alle teksten van de verteller staan hier bij elkaar, zodat ze later in één keer ingesproken
// kunnen worden. Regels tussen aanhalingstekens zijn van de ronselaar (een tweede stem).

export const PROLOOG = {
  donker: [
    "Germania Inferior. Het jaar 70.",
    "De opstand van de Bataven is voorbij. Rome heeft gewonnen.",
  ],
  wakker: [
    "Je wordt wakker in het bos.",
    "Je hoofd bonkt. Je mond smaakt naar Romeinse wijn.",
    "En je kleding…",
    "…ontbreekt.",
  ],
  spiegel: "Je buigt je over een plas water. Wie kijkt er terug?",
};

export const BOS = {
  opstaan: "Je krabbelt overeind. Rillend, en zo naakt als een pasgeboren kalf.",
  kaleman: "Tussen de bomen stapt een kale man tevoorschijn.",
  tuniek: "Hij draagt een tuniek. Jouw tuniek.",
  sandalen: "En jouw sandalen.",
  roep: "\"Wat moet je, naakte man?\"",
  vechten: "Teruggeven is er niet bij. Dan maar met je blote vuisten.",
  struiken: ["Ergens in de struiken ritselt iets…", "Hoorde je daar iemand fluiten?", "Er kijkt iemand mee…", "Een tak kraakt. Je bent niet alleen."],
  // gewonnen
  vlucht: "De kale man krabbelt overeind en trekt in paniek jouw kleren uit.",
  weg: "Dan rent hij het bos in. Kaler dan ooit.",
  kleren: "Je kleren zijn terug. Ze ruiken een beetje naar kale man.",
  kamp: "Een eind verderop, aan de rivier, ligt het kamp van je stam. Daar kun je op adem komen.",
  dreiging: "Maar wie heeft je eigenlijk beroofd? In het woud fluisteren ze één naam: Wolfshoofd.",
  // verloren
  zwart: "Alles wordt zwart…",
  opnieuw: "Je wordt opnieuw wakker in het bos. Je hoofd bonkt nog harder.",
};

// Elk gebied heeft een verhaal met vier mensen: drie uitdagers en een baas. Elk heeft een eigen
// stem; intro wordt voor het gevecht gezegd, na na je eerste overwinning op hem. Regels tussen
// aanhalingstekens spreekt het personage zelf (zie stem: welke ElevenLabs-stem).
// Gebied 1, het woud. De eerste (de kale man) is het gevecht uit de proloog; de laatste is de baas.
export const WOUD = [
  null,
  {
    naam: "Ansgar de Stroper", titel: "Jaagt op alles wat beweegt", stem: "Daan",
    intro: ["Op een open plek staat een stroper bij een strik. Er zit een haas in. Jouw haas, vindt hij.", "\"Wegwezen, Batavier. Dit is mijn stuk bos.\""],
    ch: { huid: 1, lengte: 0, buik: 0, schouders: 1 }, haar: { id: "lang", kleur: "#6a4a2a" }, baard: { id: "kort" },
    uitrusting: { boven: { id: "mouwloos", kleur: "#6a5a3a", trim: "#3a2a1a" }, onder: { id: "broek", kleur: "#4a3a2a" }, schoenen: { id: "windsels" }, mantel: { id: "vel" }, wapen: { id: "knots" } },
    stats: { hp: 52, sta: 55, kracht: 4, beh: 4, pantser: 0, charisma: 2, blok: 0.75 }, beloning: 20,
    na: ["\"Goed, goed! Neem die haas maar. Ik vang wel een nieuwe.\""],
  },
  {
    naam: "Lucius de Deserteur", titel: "Weggelopen uit het Romeinse leger", stem: "Reinier",
    intro: ["Langs het pad zit een Romein te eten bij een vuurtje. Zijn tuniek is gescheurd, zijn schild gedeukt.", "\"Jij hebt me niet gezien, begrepen? Niemand heeft mij gezien.\""],
    ch: { huid: 3, lengte: 1, buik: 1, schouders: 1 }, haar: { id: "kort", kleur: "#2e2624" }, baard: { id: "stoppel" },
    uitrusting: { boven: { id: "tuniek", kleur: "#8a3a3a", trim: "#9a8a6a" }, onder: { id: "lendendoek", kleur: "#c9b48e" }, schoenen: { id: "sandalen" }, helm: { id: "kap" }, wapen: { id: "gladius" }, schild: { id: "scutum", kleur: "#7a3a3a", kleur2: "#9a8a6a" } },
    stats: { hp: 56, sta: 55, kracht: 4, beh: 6, pantser: 0, charisma: 2, blok: 0.3 }, beloning: 25,
    na: ["\"Ga je me niet aangeven? Dan ben jij een betere man dan mijn centurio.\""],
  },
  {
    naam: "Gerulf Wolfshoofd", titel: "Hoofdman van de struikrovers", baas: true, stem: "Willem",
    // een baas heeft fases (spel/regels.js, maakStrijder): onder 35% leven wordt hij woest
    fases: [{ onder: 0.35, naam: "WOLFSWOEDE", tekst: "Gerulf huilt als een wolf en stort zich op je!", stats: { kracht: 1, beh: -2 }, brein: "woest" }],
    intro: ["Diep in het woud, tussen de oudste eiken, ligt het hol van de struikrovers.", "Daar zit hij. Gerulf Wolfshoofd. Hij liet je beroven en voor dood achter.", "\"Jij weer? Hrodulf zei dat je dood was. Dan maak ik het zelf wel af.\""],
    ch: { huid: 2, lengte: 2, buik: 1, schouders: 2 }, haar: { id: "vlechten", kleur: "#c9a040" }, baard: { id: "vlecht" },
    uitrusting: { boven: { id: "bloot" }, onder: { id: "broek", kleur: "#3a3a3a" }, schoenen: { id: "laarzen" }, pantser: { id: "leer" }, helm: { id: "wolf" }, mantel: { id: "vel" }, sieraad: { id: "torques" }, wapen: { id: "bijl" }, schild: { id: "rond", patroon: "ring", kleur: "#3a3a3a", kleur2: "#8a1e24" } },
    stats: { hp: 66, sta: 60, kracht: 4, beh: 4, pantser: 1, charisma: 4, blok: 0.45 }, beloning: 60,
  },
];

// De baas is verslagen: de toeschouwer in de struiken blijkt een Romeinse ronselaar.
export const BAAS = {
  dood: "Gerulf Wolfshoofd zakt in elkaar. Hij staat niet meer op.",
  stil: "Het woud is stil. De struikrovers zijn gevlucht.",
  applaus: "Dan klinkt er applaus vanachter een eik.",
  ronselaar: "Een Romeinse ronselaar. Hij volgt je al dagen. Hij was het die ritselde in de struiken.",
  bod1: "\"Wolfshoofd! Verslagen door één Batavier! Zulke vechters zoekt de arena van Noviomagus.\"",
  bod2: "\"Kom mee naar de stad. Daar valt geld te verdienen. En er kijkt een heel publiek mee.\"",
};

// De kale man draagt de kleren van de speler (zonder wapen en schild).
// look(aan): hoe die kleren eruitzien (lookUitrusting uit spel/winkel.js, met de save erbij).
export function bosman(save, look) {
  const { boven, onder, schoenen } = save.aan;
  return {
    naam: "Kale Hrodulf", titel: "Draagt jouw kleren", beloning: 15,
    ch: { huid: 5, lengte: 2, buik: 2, schouders: 2 }, haar: { id: "kaal", kleur: "#4a3226" }, baard: { id: "lang" },
    uitrusting: { ...look({ boven, onder, schoenen }), wapen: { id: "geen" } },
    stats: { hp: 18, sta: 34, kracht: 4, beh: 4, pantser: 0, charisma: 2, blok: 0.75 },
  };
}

export const RONSELAAR = {
  ch: { huid: 3, lengte: 1, buik: 1, schouders: 1 }, haar: { id: "kort", kleur: "#9a948c" }, baard: { id: "stoppel" },
  boven: { id: "tuniek", kleur: "#b8323a", trim: "#e8b830" }, onder: { id: "lendendoek", kleur: "#e4dcc6" },
  schoenen: { id: "sandalen" }, mantel: { id: "mantel", kleur: "#8a1e24" }, sieraad: { id: "armbanden" },
};

// Tegenstander n in het woud (0 = de kale man uit de proloog).
export const woudTegen = (n, save, look) => (n === 0 ? bosman(save, look) : WOUD[n]);

// Gebied 2, Noviomagus: de arena. Titus, Gaius, Marcus en de kampioen, Ursus de Beer.
export const STAD = [
  {
    naam: "Titus de Rekruut", titel: "Romeinse rekruut, eerste keer in de arena", stem: "Sil",
    intro: ["De ronselaar brengt je naar de arena. Je eerste tegenstander staat al in het zand.", "Titus, een rekruut in een veel te grote tuniek. Zijn knieën trillen.", "\"Mijn moeder denkt dat ik in Rome brood bak. Zeg het haar alsjeblieft niet.\""],
    na: ["\"Au. Misschien moet ik toch maar brood gaan bakken.\""],
    ch: { huid: 3, lengte: 0, buik: 1, schouders: 0 }, haar: { id: "kort", kleur: "#2e2624" }, baard: { id: "stoppel" },
    uitrusting: { boven: { id: "tuniek", kleur: "#b8323a", trim: "#e8b830" }, onder: { id: "lendendoek", kleur: "#e4dcc6" }, schoenen: { id: "sandalen" }, helm: { id: "kap" }, wapen: { id: "gladius" }, schild: { id: "scutum", kleur: "#c8323c", kleur2: "#e8b830" } },
    stats: { hp: 54, sta: 55, kracht: 3, beh: 4, pantser: 0, charisma: 2, blok: 0.3 }, beloning: 30,
  },
  {
    naam: "Gaius Ferox", titel: "Gladiator uit Gallië", stem: "Okafor",
    intro: ["Gaius Ferox komt uit Gallië. Hij verdient meer aan weddenschappen dan aan winnen.", "\"Ik heb tien sestertii op mezelf gezet. Dus doe me een plezier en val snel om.\""],
    na: ["\"Tien sestertii kwijt. Volgende keer zet ik op jou, Batavier.\""],
    ch: { huid: 1, lengte: 2, buik: 2, schouders: 2 }, haar: { id: "kaal", kleur: "#5a3a24" }, baard: { id: "kort" },
    uitrusting: { boven: { id: "bloot" }, onder: { id: "korte", kleur: "#2f5d8a" }, schoenen: { id: "windsels" }, pantser: { id: "leer" }, sieraad: { id: "armbanden" }, wapen: { id: "bijl" }, schild: { id: "rond", patroon: "ring", kleur: "#2f5d8a", kleur2: "#e4dcc6" } },
    stats: { hp: 74, sta: 58, kracht: 5, beh: 4, pantser: 1, charisma: 4, blok: 0.45 }, beloning: 45,
  },
  {
    naam: "Centurio Marcus Varro", titel: "Veteraan van het Tiende Legioen", stem: "John",
    intro: ["Centurio Marcus Varro vocht in de opstand tegen de Bataven. Hij is het niet vergeten.", "\"Ik heb jouw volk bij de Rijn verslagen. Vandaag doe ik het nog een keer.\""],
    na: ["\"Je vecht als een Romein, Batavier. Dat bedoel ik als compliment.\""],
    ch: { huid: 4, lengte: 1, buik: 0, schouders: 1 }, haar: { id: "kort", kleur: "#b8b4ae" }, baard: { id: "geen" },
    uitrusting: { boven: { id: "tuniek", kleur: "#b8323a", trim: "#e8b830" }, onder: { id: "lendendoek", kleur: "#e4dcc6" }, schoenen: { id: "sandalen" }, pantser: { id: "lorica" }, helm: { id: "galea" }, wapen: { id: "gladius" }, schild: { id: "scutum", kleur: "#c8323c", kleur2: "#e8b830" } },
    stats: { hp: 74, sta: 65, kracht: 5, beh: 6, pantser: 2, charisma: 3, blok: 0.3 }, beloning: 65,
  },
  {
    naam: "Ursus de Beer", titel: "Kampioen van Noviomagus", baas: true, stem: "Maikel",
    fases: [{ onder: 0.35, naam: "DE BEER ONTWAAKT", tekst: "Ursus brult. Het publiek scandeert zijn naam!", stats: { kracht: 2, beh: -1 }, vaardigheden: ["brul"], brein: "woest" }],
    intro: ["Dan gaan de grote poorten open. Het hele publiek scandeert één naam.", "Ursus de Beer. Kampioen van Noviomagus. Nog nooit verslagen.", "\"Ze komen allemaal voor mij, kleine Batavier. Niet voor jou.\""],
    ch: { huid: 6, lengte: 2, buik: 2, schouders: 2 }, haar: { id: "kaal", kleur: "#2e2624" }, baard: { id: "lang" },
    uitrusting: { boven: { id: "bloot" }, onder: { id: "rok", kleur: "#6a3f2a" }, schoenen: { id: "laarzen" }, pantser: { id: "malien" }, helm: { id: "brons" }, mantel: { id: "vel" }, sieraad: { id: "beide" }, wapen: { id: "knots" }, schild: { id: "rond", patroon: "zon", kleur: "#8a1e24", kleur2: "#e8b830" } },
    stats: { hp: 112, sta: 72, kracht: 7, beh: 6, pantser: 2, charisma: 6, blok: 0.45 }, beloning: 140,
  },
];

// Je komt voor het eerst in Noviomagus aan, met de ronselaar (zie data/gebied/noviomagus.js, aankomst).
export const AANKOMST = {
  poort: "Twee dagen loop je achter de ronselaar aan, langs de Waal. Dan zie je het liggen: Noviomagus.",
  markt: "Stenen huizen, rode daken en een markt vol Romeinen. Het ruikt er naar vis, wijn en paardenmest.",
  r1: "\"Welkom in de stad, Batavier. Hier betalen ze in zilver, niet in eikels.\"",
  r2: "\"Daar is de wapensmid, daar de kleermaakster. Met dat boerenspul overleef je de arena geen middag.\"",
  r3: "\"En daar, achter de markt, staat de arena. Titus wacht al in het zand. Kom als je klaar bent.\"",
  weg: "De ronselaar verdwijnt in de drukte. Voor het eerst sta je alleen in een Romeinse stad.",
};

// Ursus is verslagen.
export const STADEINDE = {
  val: "Ursus wankelt. Dan valt hij, zo lang als hij is, in het zand.",
  stil: "Het is even doodstil. Dan ontploft de arena.",
  ursus: "\"Goed gevochten, kleine Batavier. Ze roepen nu jouw naam.\"",
  ronselaar1: "\"Een nieuwe kampioen! Ik wist het al vanaf het woud.\"",
  ronselaar2: "\"Maar Noviomagus is pas het begin. Op de kaart wachten nog veel meer vechters.\"",
};
