// Gedeelde regels voor alle games in games/<naam>/.
// Elke map is één Cloudflare Worker met dezelfde naam, op <naam>.grienberger.net.
import fs from "node:fs";
import path from "node:path";

export const DOMAIN = "grienberger.net";
export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
export const GAMES_DIR = path.join(ROOT, "games");
export const NAME_RE = /^[a-z0-9]([a-z0-9-]{0,40}[a-z0-9])?$/;

export function listGames() {
  return fs
    .readdirSync(GAMES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith(".") && !d.name.startsWith("_"))
    .map((d) => d.name)
    .sort();
}

// Simpele JSONC-lezer: haalt // en /* */ commentaar weg buiten strings, en losse komma's.
export function readJsonc(file) {
  const src = fs.readFileSync(file, "utf8");
  let out = "", inStr = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i], n = src[i + 1];
    if (inStr) {
      out += c;
      if (c === "\\") out += src[++i];
      else if (c === '"') inStr = false;
    } else if (c === '"') { inStr = true; out += c; }
    else if (c === "/" && n === "/") { while (i < src.length && src[i] !== "\n") i++; out += "\n"; }
    else if (c === "/" && n === "*") { i += 2; while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) i++; i++; }
    else out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

// Geeft een lijst met problemen terug (leeg = goed).
export function validateGame(name) {
  const dir = path.join(GAMES_DIR, name);
  const problems = [];
  if (!NAME_RE.test(name)) problems.push(`mapnaam '${name}' mag alleen kleine letters, cijfers en '-' bevatten`);
  const cfgFile = path.join(dir, "wrangler.jsonc");
  if (!fs.existsSync(cfgFile)) return [...problems, "wrangler.jsonc ontbreekt"];
  let cfg;
  try { cfg = readJsonc(cfgFile); } catch (e) { return [...problems, `wrangler.jsonc is ongeldig: ${e.message}`]; }
  if (cfg.name !== name) problems.push(`"name" moet "${name}" zijn (nu "${cfg.name}")`);
  const host = `${name}.${DOMAIN}`;
  const routes = cfg.routes || [];
  if (routes.length !== 1 || routes[0].pattern !== host || routes[0].custom_domain !== true)
    problems.push(`"routes" moet precies [{ "pattern": "${host}", "custom_domain": true }] zijn`);
  if (!cfg.main && !cfg.assets?.directory) problems.push(`geen "main" en geen "assets.directory": er valt niets te deployen`);
  return problems;
}
