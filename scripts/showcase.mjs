// Leest games/<naam>/showcase/: de info en foto's van een game voor games.grienberger.net.
//
//   games/<naam>/showcase/game.json   titel, emoji, tagline, volgorde, foto's met onderschrift
//   games/<naam>/showcase/*.jpg|png|webp|gif   de foto's
//
// Alles is optioneel: zonder showcase-map staat de game er alsnog, met zijn naam.
// Staan er foto's in de map maar niet in "photos", dan komen ze er op alfabet achteraan bij.
import fs from "node:fs";
import path from "node:path";
import { GAMES_DIR, DOMAIN, listGames, readJsonc } from "./games.mjs";

export const HUB = "games"; // de overzichtssite zelf
export const PHOTO_RE = /\.(jpe?g|png|webp|gif|avif)$/i;

export function readShowcase(name) {
  const dir = path.join(GAMES_DIR, name, "showcase");
  const problems = [];
  let info = {};
  const jsonFile = path.join(dir, "game.json");
  if (fs.existsSync(jsonFile)) {
    try { info = readJsonc(jsonFile); } catch (e) { problems.push(`showcase/game.json is ongeldig: ${e.message}`); }
  }
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => PHOTO_RE.test(f)).sort() : [];
  const photos = [];
  for (const p of info.photos || []) {
    const file = typeof p === "string" ? p : p.file;
    if (!files.includes(file)) { problems.push(`showcase/${file} staat in game.json maar bestaat niet`); continue; }
    photos.push({ file, caption: (typeof p === "object" && p.caption) || "" });
  }
  for (const f of files) if (!photos.some((p) => p.file === f)) photos.push({ file: f, caption: "" });
  return {
    problems,
    dir,
    game: {
      name,
      url: `https://${name}.${DOMAIN}`,
      title: info.title || name,
      emoji: info.emoji || "🎲",
      tagline: info.tagline || "",
      soon: !!info.soon,
      hidden: !!info.hidden,
      order: Number.isFinite(info.order) ? info.order : 999,
      photos,
    },
  };
}

export function hubGames() {
  return listGames()
    .filter((g) => g !== HUB)
    .map((g) => readShowcase(g))
    .filter((s) => !s.game.hidden)
    .sort((a, b) => a.game.order - b.game.order || a.game.name.localeCompare(b.game.name));
}
