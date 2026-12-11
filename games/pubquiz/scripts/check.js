// Controleert de standaardquiz (10 rondes van 10 vragen, elk met vraag, antwoord en uitleg)
// en het tekstformaat voor eigen quizzen.
import { ROUNDS } from "../src/questions.js";
import { parseQuiz, quizToText, TEMPLATE } from "../public/quizformat.js";

let errors = 0;
const fail = (m) => { console.error(m); errors++; };

if (ROUNDS.length !== 10) fail(`Verwacht 10 rondes, gevonden ${ROUNDS.length}`);
ROUNDS.forEach((r, i) => {
  if (r.questions.length !== 10) fail(`Ronde ${i + 1} (${r.topic}) heeft ${r.questions.length} vragen`);
  r.questions.forEach((q, j) => {
    for (const k of ["q", "a", "e"]) if (!q[k]?.trim()) fail(`Ronde ${i + 1} vraag ${j + 1} mist '${k}'`);
  });
});

// standaardquiz -> tekst -> quiz moet precies hetzelfde opleveren
const std = { title: "Pubquiz", maxTeams: 2, wait: 3, rounds: ROUNDS };
const back = parseQuiz(quizToText(std));
if (back.errors.length) fail(`Standaardquiz als tekst geeft fouten: ${JSON.stringify(back.errors.slice(0, 3))}`);
else if (JSON.stringify(back.quiz) !== JSON.stringify(std)) fail("Standaardquiz komt niet hetzelfde terug uit het tekstformaat");

if (parseQuiz(TEMPLATE).errors.length) fail(`Het voorbeeld voor een nieuwe quiz heeft fouten: ${JSON.stringify(parseQuiz(TEMPLATE).errors)}`);

// een paar gevallen van het formaat
const cases = [
  ["V: Vraag\nA: Antwoord", 0, (q) => q.rounds[0].topic === "Ronde 1" && q.rounds[0].questions[0].a === "Antwoord"],
  ["Titel: X\nTeams: 4\nWachttijd: 0\nRonde: R\nVraag: lange\nvraag over twee regels\nAntwoord: ja\nUitleg: omdat", 0,
    (q) => q.title === "X" && q.maxTeams === 4 && q.wait === 0 && q.rounds[0].questions[0].q === "lange vraag over twee regels" && q.rounds[0].questions[0].e === "omdat"],
  ["﻿ronde: r\r\nv: a?\r\na: b\r\n", 0, (q) => q.rounds[0].questions.length === 1],
  ["Ronde: R\nV: zonder antwoord\n\nV: tweede\nA: x", 1],
  ["Ronde: R\nA: los antwoord", 2], // los antwoord + lege ronde
  ["Teams: 9\nV: a\nA: b", 1],
  ["Hallo daar\nV: a\nA: b", 1],
  ["Ronde: leeg\nRonde: R\nV: a\nA: b", 1],
  ["", 1],
  ["Ronde: R\nV: a\nA: b\nA: c", 1],
];
cases.forEach(([text, nErr, ok], i) => {
  const { quiz, errors: es } = parseQuiz(text);
  if (es.length !== nErr) fail(`Formaat-test ${i + 1}: verwacht ${nErr} fouten, kreeg ${es.length}: ${JSON.stringify(es)}`);
  if (ok && !ok(quiz)) fail(`Formaat-test ${i + 1}: verkeerde uitkomst ${JSON.stringify(quiz)}`);
});

if (errors) process.exit(1);
console.log(`OK: ${ROUNDS.length} rondes, ${ROUNDS.reduce((n, r) => n + r.questions.length, 0)} vragen, tekstformaat klopt`);
