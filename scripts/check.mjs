// Controleert alle games (of alleen de genoemde) en draait per game scripts/check.js als die bestaat.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { GAMES_DIR, DOMAIN, listGames, validateGame } from "./games.mjs";
import { readShowcase } from "./showcase.mjs";

const games = process.argv.slice(2).length ? process.argv.slice(2) : listGames();
let failed = 0;
for (const g of games) {
  const problems = fs.existsSync(path.join(GAMES_DIR, g)) ? validateGame(g) : ["map bestaat niet"];
  if (!problems.length) problems.push(...readShowcase(g).problems);
  const own = path.join(GAMES_DIR, g, "scripts", "check.js");
  if (!problems.length && fs.existsSync(own)) {
    try { execFileSync(process.execPath, [own], { stdio: "inherit" }); }
    catch { problems.push("eigen check (scripts/check.js) faalt"); }
  }
  if (problems.length) { failed++; console.error(`✗ ${g}\n  - ${problems.join("\n  - ")}`); }
  else console.log(`✓ ${g} → https://${g}.${DOMAIN}`);
}
process.exit(failed ? 1 : 0);
