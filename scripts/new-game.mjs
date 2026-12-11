// Maakt een nieuwe game aan: npm run new-game -- <naam>
// Resultaat: games/<naam>/ met een statische startpagina, die na een push naar main
// vanzelf live komt op https://<naam>.grienberger.net
import fs from "node:fs";
import path from "node:path";
import { GAMES_DIR, DOMAIN, NAME_RE } from "./games.mjs";

const name = process.argv[2];
if (!name || !NAME_RE.test(name)) {
  console.error("Gebruik: npm run new-game -- <naam>   (kleine letters, cijfers en '-')");
  process.exit(1);
}
const dir = path.join(GAMES_DIR, name);
if (fs.existsSync(dir)) { console.error(`games/${name} bestaat al`); process.exit(1); }

fs.mkdirSync(path.join(dir, "public"), { recursive: true });
fs.writeFileSync(path.join(dir, "wrangler.jsonc"), `{
  "$schema": "../../node_modules/wrangler/config-schema.json",
  // Moet gelijk zijn aan de mapnaam: de game komt op ${name}.${DOMAIN}
  "name": "${name}",
  "compatibility_date": "2025-11-01",
  "assets": { "directory": "./public" },
  // Wil je server-code? Voeg "main": "src/index.js" toe (zie games/pubquiz).
  "routes": [{ "pattern": "${name}.${DOMAIN}", "custom_domain": true }],
  "observability": { "enabled": true }
}
`);
fs.writeFileSync(path.join(dir, "public", "index.html"), `<!doctype html>
<html lang="nl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${name}</title>
  <style>
    html, body { height: 100%; margin: 0; }
    body { display: grid; place-items: center; background: #14121f; color: #f2f1fa; font-family: system-ui, sans-serif; }
    h1 { font-size: clamp(2.5rem, 10vw, 6rem); margin: 0; color: #f6c453; }
    p { color: #9c99b5; text-align: center; }
  </style>
</head>
<body>
  <div>
    <h1>${name}</h1>
    <p>Binnenkort te spelen.</p>
  </div>
</body>
</html>
`);
fs.mkdirSync(path.join(dir, "showcase"));
fs.writeFileSync(path.join(dir, "showcase", "game.json"), `{
  // Hoe deze game op games.${DOMAIN} staat. Zet foto's (jpg/png/webp) in deze map
  // en noem ze hieronder in "photos" met een onderschrift (niet genoemde foto's komen er achteraan bij).
  "title": "${name}",
  "emoji": "🎲",
  "tagline": "Binnenkort te spelen.",
  "soon": true,
  "photos": []
}
`);
console.log(`games/${name} aangemaakt. Push naar main en hij komt op https://${name}.${DOMAIN}`);
