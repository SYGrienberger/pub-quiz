// De levels van Regex Express. Elk level leert één nieuw stukje.
//
// match: woorden die je regex moet vinden
// skip:  woorden die je regex juist níet mag vinden
// solution: een (korte) oplossing; de lengte daarvan is de "par" voor 3 sterren.
// `code` in intro en hint wordt als code getoond.
// scripts/check.js controleert dat elke oplossing echt werkt.

export const TIERS = [
  { id: "basis", title: "Basis", sub: "Van losse letters tot postcodes" },
  { id: "expert", title: "Expert", sub: "Woordgrenzen, terugverwijzen en vooruitkijken" },
  { id: "advanced", title: "Advanced", sub: "Echte patronen uit de praktijk" },
];

export const LEVELS = [
  // ------------------------------------------------------------ basis
  {
    tier: "basis", title: "Gewoon letters", concept: "abc",
    intro: [
      "Een regex is een zoekpatroon. Het simpelste patroon is gewoon tekst: `kat` vindt elk woord waar “kat” ergens in staat.",
      "Elke wagon van de trein pakt een stukje van het woord. Lukt dat voor de hele trein, dan is het een match.",
    ],
    match: ["kat", "kater", "plakkat"],
    skip: ["hond", "kast", "maat"],
    solution: "kat",
    hint: "Welke drie letters zitten in alle groene woorden, en in geen enkel rood woord?",
  },
  {
    tier: "basis", title: "De joker", concept: ".",
    intro: [
      "Een punt `.` is een joker: hij pakt precies één teken, maakt niet uit welk.",
      "`b.l` vindt dus bal, bel en bol, maar ook b3l of b!l.",
    ],
    match: ["bal", "bel", "bil", "bol"],
    skip: ["blik", "lob", "bloem"],
    solution: "b.l",
    hint: "Alle groene woorden zijn b, iets, l. Dat “iets” is een punt.",
  },
  {
    tier: "basis", title: "Aan het begin", concept: "^",
    intro: [
      "Een `^` aan het begin betekent: hier moet de tekst beginnen. Het is een station, geen wagon: hij pakt zelf geen letter.",
      "`^st` vindt “start”, maar niet “kast”.",
    ],
    match: ["start", "stoel", "sterk"],
    skip: ["kast", "post", "soep", "sap"],
    solution: "^st",
    hint: "Ze beginnen allemaal met dezelfde twee letters. Zet `^` ervoor.",
  },
  {
    tier: "basis", title: "Aan het eind", concept: "$",
    intro: [
      "`$` is het eindstation: na `$` mag er niets meer komen.",
      "`er$` vindt “bakker”, maar niet “erwt”.",
    ],
    match: ["bakker", "slager", "visser"],
    skip: ["erwt", "herfst", "kermis", "vuur"],
    solution: "er$",
    hint: "Hoe eindigen de groene woorden allemaal?",
  },
  {
    tier: "basis", title: "Keuzevakje", concept: "[ ]",
    intro: [
      "Tussen blokhaken zet je een keuze: `[aei]` pakt één teken, en dat moet een a, e of i zijn.",
      "`p[aeo]t` vindt pat, pet en pot.",
    ],
    match: ["pak", "pek", "pik"],
    skip: ["pok", "puk", "pk"],
    solution: "[aei]k",
    hint: "Welke letters mogen er vóór de k staan? Zet die tussen `[ ]`.",
  },
  {
    tier: "basis", title: "Van tot", concept: "[0-9]",
    intro: [
      "In een keuzevakje kun je een bereik zetten met een streepje: `[a-z]` is elke kleine letter, `[0-9]` elk cijfer.",
      "Je mag ze combineren: `[a-zA-Z]` is elke letter.",
    ],
    match: ["kamer1", "kamer7", "kamer4"],
    skip: ["kamerA", "kamer", "kamerx"],
    solution: "[0-9]",
    hint: "Alleen de groene woorden hebben een cijfer.",
  },
  {
    tier: "basis", title: "Alles behalve", concept: "[^ ]",
    intro: [
      "Met een `^` direct na `[` draai je het keuzevakje om: `[^e]` pakt één teken dat géén e is.",
      "Let op: buiten blokhaken betekent `^` iets heel anders (het beginstation).",
    ],
    match: ["hok", "rot", "sop", "mol"],
    skip: ["hoek", "roet", "soep", "moer"],
    solution: "o[^e]",
    hint: "In de rode woorden staat na de o steeds een e. Vraag om een o, gevolgd door iets wat géén e is.",
  },
  {
    tier: "basis", title: "Snelkoppelingen", concept: "\\d \\w \\s",
    intro: [
      "Sommige keuzevakjes heb je zo vaak nodig dat ze een afkorting hebben:",
      "`\\d` is een cijfer (zelfde als `[0-9]`), `\\w` is een letter, cijfer of _, en `\\s` is een spatie.",
    ],
    match: ["kamer 12", "bus 7", "lijn 3"],
    skip: ["kamer twaalf", "bus zeven", "lijn"],
    solution: "\\d",
    hint: "Je zoekt een cijfer. Daar is een afkorting van twee tekens voor.",
  },
  {
    tier: "basis", title: "Eén of meer", concept: "+",
    intro: [
      "Een `+` achter iets betekent: dit één of meer keer. `m+` pakt m, mm, mmm, …",
      "Op het spoor zie je dat als een lus terug: de trein mag die wagon vaker nemen.",
    ],
    match: ["hm", "hmm", "hmmmm"],
    skip: ["h", "hum", "mmm", "hmmh"],
    solution: "^hm+$",
    hint: "Begin met h, dan een of meer m'en, en dan klaar. Gebruik `^`, `+` en `$`.",
  },
  {
    tier: "basis", title: "Nul of meer", concept: "*",
    intro: [
      "Een `*` betekent: nul of meer keer. Het mag dus ook helemaal ontbreken.",
      "Op het spoor zie je een lus terug én een omleiding eromheen.",
    ],
    match: ["bk", "bok", "book", "booook"],
    skip: ["bak", "boek", "boka"],
    solution: "^bo*k$",
    hint: "b, dan zoveel o's als je wilt (ook nul), dan k. Vergeet begin en eind niet.",
  },
  {
    tier: "basis", title: "Misschien", concept: "?",
    intro: [
      "Een `?` maakt iets optioneel: nul of één keer.",
      "`kleurs?` vindt “kleur” en “kleurs”.",
    ],
    match: ["mail", "email", "e-mail"],
    skip: ["gmail", "mails", "e-mails", "ee-mail"],
    solution: "^e?-?mail$",
    hint: "De e mag er staan, het streepje ook. Daarna altijd “mail”.",
  },
  {
    tier: "basis", title: "Precies zoveel", concept: "{n}",
    intro: [
      "Met accolades zeg je precies hoe vaak: `\\d{4}` is vier cijfers. `{2,3}` is twee tot drie keer, `{2,}` twee of meer.",
    ],
    match: ["1999", "2024", "1066"],
    skip: ["99", "12345", "20x4"],
    solution: "^\\d{4}$",
    hint: "Vier cijfers, en niets anders ervoor of erachter.",
  },
  {
    tier: "basis", title: "Groepjes", concept: "( )",
    intro: [
      "Met haakjes maak je van een paar wagons één groep. Een herhaling achter de haakjes geldt dan voor de hele groep.",
      "`(ha)+` is ha, haha, hahaha, …",
    ],
    match: ["ha", "haha", "hahaha"],
    skip: ["hah", "a", "hahah", "ah"],
    solution: "^(ha)+$",
    hint: "Zet “ha” tussen haakjes en herhaal de groep.",
  },
  {
    tier: "basis", title: "Wissels", concept: "|",
    intro: [
      "Een `|` is een wissel: het ene spoor óf het andere. `kat|hond` vindt kat of hond.",
      "Zet er haakjes omheen als de rest van je patroon voor alle sporen moet gelden: `^(kat|hond)$`.",
    ],
    match: ["kat", "hond", "vis"],
    skip: ["kater", "honden", "visser", "paard", "kip", "hand"],
    solution: "^(kat|hond|vis)$",
    hint: "Drie sporen tussen haakjes, met begin- en eindstation eromheen.",
  },
  {
    tier: "basis", title: "Postcode", concept: "alles samen",
    intro: [
      "Tijd om alles te combineren. Een Nederlandse postcode is vier cijfers, misschien een spatie, en twee hoofdletters.",
    ],
    match: ["1234 AB", "3512JK", "9999 ZZ"],
    skip: ["123 AB", "1234 ab", "12345AB", "1234 ABC"],
    solution: "^\\d{4} ?[A-Z]{2}$",
    hint: "`\\d{4}`, dan een optionele spatie, dan `[A-Z]` twee keer.",
  },
  {
    tier: "basis", title: "Mobiel nummer", concept: "alles samen",
    intro: [
      "Een mobiel nummer begint met 06, soms een streepje, en dan precies acht cijfers.",
    ],
    match: ["06-12345678", "0612345678", "06-98765432"],
    skip: ["06-1234567", "07-12345678", "06 12345678", "006-12345678"],
    solution: "^06-?\\d{8}$",
    hint: "Begin met 06, een optioneel streepje, en dan acht cijfers.",
  },

  // ------------------------------------------------------------ expert
  {
    tier: "expert", title: "Woordgrens", concept: "\\b",
    intro: [
      "`\\b` is een woordgrens: de plek tussen een letter en iets wat geen letter is (een spatie, leesteken, begin of eind).",
      "`\\bkat\\b` vindt “kat” als los woord, maar niet in “kater”.",
    ],
    match: ["de kat slaapt", "kat!", "een kat"],
    skip: ["kater", "plakkat", "katten"],
    solution: "\\bkat\\b",
    hint: "Zet aan beide kanten van “kat” een woordgrens.",
  },
  {
    tier: "expert", title: "Dubbelop", concept: "\\1",
    intro: [
      "Een groep onthoudt wat hij gepakt heeft. Met `\\1` vraag je: nog een keer precies hetzelfde als groep 1.",
      "`(.)\\1` vindt dus twee keer dezelfde letter achter elkaar.",
    ],
    match: ["boot", "kaas", "appel", "zee"],
    skip: ["bot", "kas", "apel", "ze"],
    solution: "(.)\\1",
    hint: "Pak een willekeurige letter in een groep, en vraag hem daarna nog een keer.",
  },
  {
    tier: "expert", title: "Spiegelwoord", concept: "\\1",
    intro: [
      "Een woord van drie letters dat achterstevoren hetzelfde is: de eerste en laatste letter zijn gelijk.",
    ],
    match: ["pap", "mam", "lol", "kok"],
    skip: ["pak", "map", "lot", "kook"],
    solution: "^(.).\\1$",
    hint: "Groep met één letter, dan een joker, dan dezelfde letter als de groep.",
  },
  {
    tier: "expert", title: "Vooruitkijken", concept: "(?= )",
    intro: [
      "`(?=…)` kijkt vooruit zonder iets te pakken: daarna moet dit komen. De trein staat stil terwijl hij kijkt.",
      "Zo kun je meerdere eisen stellen aan dezelfde tekst: `^(?=.*\\d)` betekent “er zit ergens een cijfer in”.",
    ],
    match: ["wacht1Woord", "Abc12345", "Fiets2025"],
    skip: ["wachtwoord", "WACHTWOORD", "abc12345", "Ab1"],
    solution: "^(?=.*\\d)(?=.*[A-Z]).{8,}$",
    hint: "Kijk vooruit naar een cijfer, kijk vooruit naar een hoofdletter, en eis dan minstens 8 tekens.",
  },
  {
    tier: "expert", title: "Alles behalve", concept: "(?! )",
    intro: [
      "`(?!…)` kijkt vooruit en eist dat iets er níet komt.",
      "`^(?!.*test)` betekent: in deze hele tekst komt “test” nergens voor.",
    ],
    match: ["app.js", "main.js", "chat.js", "jquery.min.js"],
    skip: ["app.test.js", "main.test.js", "style.css"],
    solution: "^(?!.*test).*\\.js$",
    hint: "Eerst: er mag nergens “test” in staan. Daarna: het eindigt op `\\.js` (met een backslash, want een losse punt is een joker).",
  },

  // ------------------------------------------------------------ advanced
  {
    tier: "advanced", title: "Klokkijken", concept: "uu:mm",
    intro: [
      "Een tijd op de 24-uursklok: uren van 0 tot 23 (met of zonder voorloopnul), minuten van 00 tot 59.",
    ],
    match: ["00:00", "09:45", "23:59", "7:05", "13:30"],
    skip: ["24:00", "12:60", "9:5", "12-30", "123:00"],
    solution: "^([01]?\\d|2[0-3]):[0-5]\\d$",
    hint: "Uren: `[01]?\\d` óf `2[0-3]`. Minuten: `[0-5]\\d`.",
  },
  {
    tier: "advanced", title: "Datum", concept: "dd-mm-jjjj",
    intro: [
      "Een datum als dd-mm-jjjj. Dagen 01 t/m 31, maanden 01 t/m 12. (Dat 31 februari niet bestaat, mag je vergeten.)",
    ],
    match: ["01-01-2024", "31-12-1999", "15-06-2025", "20-10-2020"],
    skip: ["32-01-2024", "00-05-2020", "12-13-2020", "1-1-2024", "12-00-2020"],
    solution: "^(0[1-9]|[12]\\d|3[01])-(0[1-9]|1[0-2])-\\d{4}$",
    hint: "Dag: `0[1-9]`, `[12]\\d` of `3[01]`. Maand: `0[1-9]` of `1[0-2]`.",
  },
  {
    tier: "advanced", title: "E-mailadres", concept: "naam@domein",
    intro: [
      "Een (simpel) e-mailadres: iets zonder spaties of @, dan één @, dan een domein met een punt erin.",
    ],
    match: ["jan@voorbeeld.nl", "a.b@c.nl", "info@pubquiz.nl"],
    skip: ["jan@", "@voorbeeld.nl", "jan de vries@x.nl", "jan@@x.nl", "jan@x"],
    solution: "^[^@\\s]+@[^@\\s]+\\.[a-z]+$",
    hint: "`[^@\\s]+` is “tekens die geen @ of spatie zijn”. Gebruik dat voor en na de @.",
  },
  {
    tier: "advanced", title: "Stotteraar", concept: "\\b(\\w+) \\1\\b",
    intro: [
      "Vind zinnen waarin per ongeluk hetzelfde woord twee keer achter elkaar staat.",
    ],
    match: ["de de kat", "het is is waar", "nou nou"],
    skip: ["de kat", "is het waar", "nou nouja", "de dek"],
    solution: "\\b(\\w+) \\1\\b",
    hint: "Een heel woord in een groep, een spatie, en dan dezelfde groep. Woordgrenzen eromheen.",
  },
  {
    tier: "advanced", title: "Kleurcode", concept: "#rrggbb",
    intro: [
      "Een kleurcode voor websites: een # en dan 3 of 6 tekens uit 0-9 en a-f (klein of groot).",
    ],
    match: ["#fff", "#00FF7f", "#c0ffee", "#ABC"],
    skip: ["fff", "#ffff", "#ggg", "#12345", "#1234567"],
    solution: "^#([\\da-fA-F]{3}){1,2}$",
    hint: "Een groep van drie hex-tekens, en die groep één of twee keer.",
  },
];

LEVELS.forEach((l, i) => (l.n = i + 1));
export const par = (l) => l.solution.length;

// Sterren: opgelost = 1, binnen 1,5× par = 2, op of onder par = 3.
export function stars(level, length) {
  if (length == null) return 0;
  const p = par(level);
  return length <= p ? 3 : length <= Math.ceil(p * 1.5) ? 2 : 1;
}

// Controleert een patroon tegen een level met de echte RegExp.
export function judge(level, pattern) {
  let re;
  try { re = new RegExp(pattern); } catch (e) { return { error: e.message }; }
  const res = (w) => { const m = re.exec(w); return m ? { start: m.index, end: m.index + m[0].length } : null; };
  const match = level.match.map((w) => ({ w, m: res(w), want: true }));
  const skip = level.skip.map((w) => ({ w, m: res(w), want: false }));
  const ok = pattern.length > 0 && match.every((x) => x.m) && skip.every((x) => !x.m);
  return { match, skip, ok };
}
