// Het tekstformaat van een eigen quiz. Wordt gebruikt door de browser (live controle tijdens het typen)
// én door de worker (die controleert alles nog een keer voordat een room de quiz krijgt).
//
//   Titel: Quiz bij Sanne
//   Teams: 4
//   Wachttijd: 3
//
//   Ronde: Muziek
//   V: Van welke band is 'Hotel California'?
//   A: Eagles
//   U: Uitleg die bij het nakijken op de tv verschijnt (mag je weglaten)

export const LIMITS = {
  title: 60,
  topic: 60,
  q: 400,
  a: 200,
  e: 500,
  rounds: 20,
  perRound: 30,
  total: 300,
  teams: [1, 6],
  wait: [0, 30],
  text: 100_000,
};

export const DEFAULTS = { title: "Pubquiz", maxTeams: 2, wait: 3 };

const KEYS = {
  titel: "title", title: "title",
  teams: "teams",
  wachttijd: "wait",
  ronde: "round",
  v: "q", vraag: "q",
  a: "a", antwoord: "a",
  u: "e", uitleg: "e",
};

// Zet tekst om in een quiz. Geeft { quiz, errors } terug; errors = [{ line, msg }] (regels tellen vanaf 1).
export function parseQuiz(text) {
  const errors = [];
  const quiz = { title: DEFAULTS.title, maxTeams: DEFAULTS.maxTeams, wait: DEFAULTS.wait, rounds: [] };
  if (typeof text !== "string") return { quiz, errors: [{ line: 0, msg: "Geen tekst gevonden." }] };
  if (text.length > LIMITS.text) errors.push({ line: 0, msg: `De quiz is te lang (max. ${LIMITS.text / 1000}.000 tekens).` });

  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  let round = null; // huidige ronde
  let item = null; // huidige vraag { q, a, e, line }
  let field = null; // laatst ingevuld veld, voor tekst die doorloopt op de volgende regel
  let sawRound = false;

  const err = (line, msg) => errors.push({ line, msg });
  const closeItem = () => {
    if (!item) return;
    if (!item.a) err(item.line, "Deze vraag heeft nog geen antwoord (een regel die begint met A:).");
    item = null;
  };

  lines.forEach((raw, i) => {
    const n = i + 1;
    const line = raw.trim();
    if (!line || line.startsWith("#")) { field = line ? field : null; return; }

    const m = /^([A-Za-zÀ-ÿ]+)\s*:\s*(.*)$/.exec(line);
    const key = m && KEYS[m[1].toLowerCase()];
    if (!key) {
      // geen bekend begin: dan loopt de tekst van de vorige regel door
      if (field) { field.obj[field.k] = `${field.obj[field.k]} ${line}`.trim(); return; }
      return err(n, `Ik snap deze regel niet. Begin een regel met Ronde:, V:, A: of U:.`);
    }
    const val = m[2].trim();

    if (key === "title") {
      if (sawRound) return err(n, "Zet de titel bovenaan, vóór de eerste ronde.");
      if (!val) return err(n, "Vul een titel in.");
      quiz.title = val;
      field = { obj: quiz, k: "title" };
      return;
    }
    if (key === "teams" || key === "wait") {
      if (sawRound) return err(n, `Zet '${m[1]}' bovenaan, vóór de eerste ronde.`);
      const [lo, hi] = LIMITS[key];
      const num = Number(val.replace(/[^\d]/g, "") || NaN);
      if (!/\d/.test(val) || !(num >= lo && num <= hi)) {
        return err(n, key === "teams" ? `Het aantal teams moet tussen ${lo} en ${hi} liggen.` : `De wachttijd moet tussen ${lo} en ${hi} seconden liggen (0 = niet automatisch door).`);
      }
      if (key === "teams") quiz.maxTeams = num; else quiz.wait = num;
      field = null;
      return;
    }
    if (key === "round") {
      closeItem();
      sawRound = true;
      if (!val) return err(n, "Geef de ronde een onderwerp, bijv. Ronde: Muziek");
      round = { topic: val, questions: [], line: n };
      quiz.rounds.push(round);
      field = { obj: round, k: "topic" };
      return;
    }
    if (key === "q") {
      closeItem();
      if (!round) {
        // geen Ronde:-regel: dan maken we er zelf een
        sawRound = true;
        round = { topic: `Ronde ${quiz.rounds.length + 1}`, questions: [], line: n };
        quiz.rounds.push(round);
      }
      if (!val) return err(n, "Deze vraag is leeg.");
      item = { q: val, a: "", e: "", line: n };
      round.questions.push(item);
      field = { obj: item, k: "q" };
      return;
    }
    // antwoord of uitleg
    const what = key === "a" ? "antwoord" : "uitleg";
    if (!item) return err(n, `Dit ${what} hoort niet bij een vraag. Zet er eerst een regel met V: boven.`);
    if (item[key]) return err(n, `Deze vraag heeft al een ${what}.`);
    if (!val) return err(n, `Het ${what} is leeg.`);
    item[key] = val;
    field = { obj: item, k: key };
  });
  closeItem();

  // lengtes en aantallen
  const total = quiz.rounds.reduce((s, r) => s + r.questions.length, 0);
  if (!total && !errors.length) err(0, "Er staat nog geen enkele vraag in. Begin een vraag met V: en het antwoord met A:.");
  if (quiz.title.length > LIMITS.title) err(0, `De titel is te lang (max. ${LIMITS.title} tekens).`);
  if (quiz.rounds.length > LIMITS.rounds) err(0, `Te veel rondes (max. ${LIMITS.rounds}).`);
  if (total > LIMITS.total) err(0, `Te veel vragen (max. ${LIMITS.total}).`);
  for (const r of quiz.rounds) {
    if (!r.questions.length) err(r.line, `De ronde '${r.topic}' heeft nog geen vragen.`);
    if (r.questions.length > LIMITS.perRound) err(r.line, `De ronde '${r.topic}' heeft te veel vragen (max. ${LIMITS.perRound}).`);
    if (r.topic.length > LIMITS.topic) err(r.line, `Het onderwerp van deze ronde is te lang (max. ${LIMITS.topic} tekens).`);
    for (const it of r.questions) {
      for (const k of ["q", "a", "e"]) {
        if (it[k].length > LIMITS[k]) err(it.line, `${{ q: "De vraag", a: "Het antwoord", e: "De uitleg" }[k]} is te lang (max. ${LIMITS[k]} tekens).`);
      }
    }
  }

  errors.sort((x, y) => x.line - y.line);
  quiz.rounds = quiz.rounds.map((r) => ({ topic: r.topic, questions: r.questions.map(({ q, a, e }) => ({ q, a, e })) }));
  return { quiz, errors };
}

// Een quiz terug naar tekst (voor de standaardquiz en om te exporteren).
export function quizToText(quiz, { header = true } = {}) {
  const out = [];
  if (header) out.push(HELP, "");
  out.push(`Titel: ${quiz.title}`, `Teams: ${quiz.maxTeams}`, `Wachttijd: ${quiz.wait}`);
  for (const r of quiz.rounds) {
    out.push("", "", `Ronde: ${r.topic}`);
    for (const it of r.questions) {
      out.push("", `V: ${it.q}`, `A: ${it.a}`);
      if (it.e) out.push(`U: ${it.e}`);
    }
  }
  return out.join("\n") + "\n";
}

export function countQuestions(quiz) {
  return quiz.rounds.reduce((s, r) => s + r.questions.length, 0);
}

export const HELP = `# ── Zo werkt dit bestand ─────────────────────────────────────────
# Regels die met # beginnen zijn uitleg; die slaat de quiz over.
#
# Titel:     de naam van je quiz (staat op de tv)
# Teams:     hoeveel teams er mee kunnen doen (1 t/m 6)
# Wachttijd: na hoeveel seconden de quiz doorgaat als alle teams
#            geantwoord hebben (0 = alleen met de knop)
#
# Ronde: <onderwerp>   begint een nieuwe ronde
# V: <vraag>           de vraag (zo veel vragen per ronde als je wilt)
# A: <antwoord>        het juiste antwoord
# U: <uitleg>          optioneel: uitleg bij het nakijken
# ──────────────────────────────────────────────────────────────────`;

export const TEMPLATE = `${HELP}

Titel: Mijn pubquiz
Teams: 2
Wachttijd: 3


Ronde: Opwarmertje

V: Hoeveel provincies heeft Nederland?
A: 12
U: Flevoland kwam er in 1986 als laatste bij.

V: Wat is de hoofdstad van Australië?
A: Canberra
U: Niet Sydney! Canberra werd gebouwd als compromis tussen Sydney en Melbourne.


Ronde: Muziek

V: Met welk nummer won ABBA in 1974 het Songfestival?
A: Waterloo

V: Uit welke stad kwam Golden Earring?
A: Den Haag
`;
