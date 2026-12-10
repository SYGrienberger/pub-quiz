// Controleert of er precies 10 rondes van 10 vragen zijn, elk met vraag, antwoord en uitleg.
import { ROUNDS } from "../src/questions.js";

let errors = 0;
if (ROUNDS.length !== 10) { console.error(`Verwacht 10 rondes, gevonden ${ROUNDS.length}`); errors++; }
ROUNDS.forEach((r, i) => {
  if (r.questions.length !== 10) { console.error(`Ronde ${i + 1} (${r.topic}) heeft ${r.questions.length} vragen`); errors++; }
  r.questions.forEach((q, j) => {
    for (const k of ["q", "a", "e"]) if (!q[k]?.trim()) { console.error(`Ronde ${i + 1} vraag ${j + 1} mist '${k}'`); errors++; }
  });
});
if (errors) process.exit(1);
console.log(`OK: ${ROUNDS.length} rondes, ${ROUNDS.reduce((n, r) => n + r.questions.length, 0)} vragen`);
