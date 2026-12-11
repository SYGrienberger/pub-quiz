// Bouwt de data voor games.grienberger.net: public/games.json en public/photos/<game>/.
// Wrangler draait dit vanzelf (zie "build" in games/games/wrangler.jsonc).
import fs from "node:fs";
import path from "node:path";
import { GAMES_DIR } from "./games.mjs";
import { HUB, hubGames } from "./showcase.mjs";

const out = path.join(GAMES_DIR, HUB, "public");
const photosOut = path.join(out, "photos");
fs.rmSync(photosOut, { recursive: true, force: true });

const games = [];
let failed = false;
for (const { game, dir, problems } of hubGames()) {
  if (problems.length) { failed = true; console.error(`✗ ${game.name}: ${problems.join("; ")}`); }
  for (const p of game.photos) {
    fs.mkdirSync(path.join(photosOut, game.name), { recursive: true });
    fs.copyFileSync(path.join(dir, p.file), path.join(photosOut, game.name, p.file));
    p.src = `/photos/${game.name}/${encodeURIComponent(p.file)}`;
    delete p.file;
  }
  delete game.order; delete game.hidden;
  games.push(game);
}
if (failed) process.exit(1);
fs.writeFileSync(path.join(out, "games.json"), JSON.stringify({ games }, null, 2) + "\n");
console.log(`games.json: ${games.map((g) => `${g.name} (${g.photos.length} foto's)`).join(", ")}`);
