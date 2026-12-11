// Handmatig deployen (normaal doet GitHub Actions dit): npm run deploy -- <naam> [<naam> ...]
import { spawnSync } from "node:child_process";
import { listGames, validateGame } from "./games.mjs";
const names = process.argv.slice(2);
if (!names.length) { console.error(`Gebruik: npm run deploy -- <naam>   (${listGames().join(", ")})`); process.exit(1); }
for (const n of names) {
  const p = validateGame(n);
  if (p.length) { console.error(`${n}: ${p.join("; ")}`); process.exit(1); }
  const r = spawnSync("npx", ["wrangler", "deploy", "-c", `games/${n}/wrangler.jsonc`], { stdio: "inherit" });
  if (r.status) process.exit(r.status);
}
