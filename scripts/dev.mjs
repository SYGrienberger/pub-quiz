// Lokaal draaien: npm run dev -- <naam>
import { spawnSync } from "node:child_process";
import { listGames } from "./games.mjs";
const name = process.argv[2];
if (!listGames().includes(name)) { console.error(`Gebruik: npm run dev -- <naam>   (${listGames().join(", ")})`); process.exit(1); }
const r = spawnSync("npx", ["wrangler", "dev", "-c", `games/${name}/wrangler.jsonc`, ...process.argv.slice(3)], { stdio: "inherit" });
process.exit(r.status ?? 1);
