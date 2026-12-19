// Server van batavieren.grienberger.net: bewaart de voortgang bij een exportcode, zodat je op een
// ander apparaat verder kunt. Verder serveert Cloudflare de gebouwde site (dist/).
//
// Een code is "<id 10 hex>.<token 32 hex>". Elke speler is één Durable Object (op id); de server
// bewaart alleen een hash van de token. Wie de code heeft, speelt als jou.
//
//   POST /api/nieuw                      -> { code }
//   GET  /api/spel     (X-Code: <code>)  -> { data, t, boek }
//   PUT  /api/spel     (X-Code) { data, lijst } -> { t }   (lijst: false = niet op de ranglijst)
//   GET  /api/ranglijst?soort=sterk|actief|online&ik=<pid> -> { spelers, ik, totaal, actief, online, nu }
//   POST /api/gevecht        (X-Code) { gebied, n, data }        -> { id, opzet, bron }
//   POST /api/gevecht/klaar  (X-Code) { id, acties, opgegeven }  -> { uitkomst, weg, boek }
//   POST /api/handeling      (X-Code) { soort, args }            -> { boek, r }  (kopen, verkopen …: spel/handelingen.js)
//   POST /api/raid           (X-Code) { raid }                   -> { lobby }   (een nieuwe raid)
//   GET  /api/raid/<LOBBY>   WebSocket: meedoen aan een raid (zie worker/raid.js)
//   GET  /api/uitdagingen    (X-Code)                            -> { uitdagingen: [{ van, naam, lobby, t }] }
//                            (ook: "ik ben online"; het spel vraagt dit om de paar seconden)
//   POST /api/uitdaging      (X-Code) { naar: pid }              -> { lobby }   (een tweegevecht)
//   POST /api/uitdaging/nee  (X-Code) { lobby }                  -> { ok }
//
// Tweegevechten: op de ranglijst daag je iemand uit die nu online is. De uitdaging staat in de
// Ranglijst (tabel uitdaging); het gevecht zelf is een tafel in de Raid-server (raid "duel"),
// waar alleen jullie twee in mogen.
//
// Gevechten: de server is scheidsrechter (worker/scheidsrechter.js). Hij deelt elk gevecht uit
// met een eigen seed, speelt het na afloop na met de acties van de speler en houdt in een
// grootboek bij wat er echt gewonnen is. De ranglijst kijkt naar dat grootboek, niet naar de save.
//
// De ranglijst is één Durable Object (Ranglijst) met een SQLite-tabel: bij elke PUT zet de server
// een samenvatting van de save erin (naam, uiterlijk, uitrusting, overwinningen, laatst actief).
// Spelers staan erin onder een publiek id (pid): een hash van hun id, zodat de code geheim blijft.
//
// Tegen valsspelen (de save komt van de speler zelf, dus de server kan niet alles controleren):
// - schrijven (POST/PUT) mag alleen vanaf de eigen site (Origin);
// - per speler maximaal SCHRIJF_PER_MIN keer opslaan per minuut;
// - overwinningen en voortgang op de ranglijst komen uit het grootboek: alleen gevechten die de
//   server zelf heeft nagespeeld tellen (een oude save telt één keer mee als beginstand);
// - op de ranglijst kom je pas als je Noviomagus hebt uitgespeeld (de kampioen verslagen), en daar
//   stijg je hooguit een paar overwinningen per minuut sinds je code bestaat;
// - namen: alleen letters, cijfers en een paar leestekens, zonder scheldwoorden.
import { DurableObject } from "cloudflare:workers";
import { begin, beoordeel, grootboekVan, metGrootboek, uniekeIn, Ongeldig } from "./scheidsrechter.js";
import { aangevuld } from "../src/spel/grootboek.js";
import { handel, Nee } from "../src/spel/handelingen.js";
import { neem } from "../src/spel/inventaris.js";
import { geefXp, totaalLevel } from "../src/spel/skills.js";
import { randomHex, sha256, gelijk, leesCode, pidVan, Fout, roep } from "./gemeen.js";
import { raidRegels, tafelRegels } from "../src/data/modi/raid.regels.js";
import { RAIDS } from "../src/data/raids.js";

export { leesCode, pidVan };
export { Raid } from "./raid.js";

const MAX = 100_000;   // bytes; een save is een paar kB
const SCHRIJF_PER_MIN = 30;
const HANDEL_PER_MIN = 120;
const WINST_PER_MIN = 2, WINST_START = 3;
const STAD_KLAAR = 4;               // voortgang.noviomagus: de kampioen van de arena verslagen
const ONLINE_MS = 30_000;          // zo lang na je laatste "ik ben er" ben je online (het spel vraagt elke 8 s)
const UITDAGING_MS = 120_000;      // zo lang staat een uitdaging open   // voortgang.woud: de baas van het woud verslagen

// ------------------------------------------------------------------ één speler

export class Speler extends DurableObject {
  // Fouten gaan als waarde terug: eigen eigenschappen van een Error overleven RPC niet.
  async call(methode, ...args) {
    if (!["maak", "lees", "schrijf", "begin", "klaar", "handel", "controleer", "raidSpeler", "raidKlaar"].includes(methode)) return { err: { status: 400, bericht: "Onbekend" } };
    try { return { ok: await this[methode](...args) }; }
    catch (e) {
      if (e instanceof Fout) return { err: { status: e.status, bericht: e.message } };
      if (e instanceof Ongeldig || e instanceof Nee) return { err: { status: 422, bericht: e.message } };
      throw e;
    }
  }
  async maak(token) {
    if (await this.ctx.storage.get("meta")) throw new Fout(409, "Bestaat al.");
    await this.ctx.storage.put("meta", { hash: await sha256(token), sinds: Date.now() });
    return true;
  }
  async controleer(token) {
    const meta = await this.ctx.storage.get("meta");
    // (meta.sinds: wanneer de code gemaakt is; de ranglijst gebruikt het als maximum)
    if (!meta || !gelijk(await sha256(token), meta.hash)) throw new Fout(401, "Die code kennen we niet.");
  }
  async lees(token) {
    await this.controleer(token);
    const s = await this.ctx.storage.get("spel");
    if (!s) return { data: null, t: null, boek: null };
    const data = JSON.parse(s.json);
    return { data, t: s.t, boek: await this.boek(data) };
  }
  async schrijf(token, json) {
    await this.controleer(token);
    const t = Date.now();
    // niet eindeloos achter elkaar opslaan (het spel wacht zelf al even na elke wijziging)
    this.keer = (this.keer ?? []).filter((x) => t - x < 60_000);
    if (this.keer.length >= SCHRIJF_PER_MIN) throw new Fout(429, "Even rustig aan.");
    this.keer.push(t);
    await this.ctx.storage.put("spel", { json, t });
    const meta = await this.ctx.storage.get("meta");
    return { t, sinds: meta?.sinds ?? t, boek: await this.boek(JSON.parse(json)) };
  }

  // Het grootboek: wat de server zelf heeft zien winnen. Bestaat het nog niet (een speler van
  // voor de scheidsrechter), dan telt de save één keer als beginstand.
  // Komt er een veld bij het grootboek (goud, inventaris …), dan telt de save daarvoor ook één keer.
  async boek(data) {
    let boek = await this.ctx.storage.get("boek");
    if (!boek && data) { boek = grootboekVan(metGrootboek(data, {})); await this.ctx.storage.put("boek", boek); }
    else if (boek && aangevuld(boek, data)) await this.ctx.storage.put("boek", boek);
    return boek ?? null;
  }

  // Een handeling (kopen, verkopen, verven, aantrekken): dezelfde code als het spel,
  // op het grootboek. Mag het niet, dan 422 (en het spel neemt de stand van de server over).
  async handel(token, soort, args) {
    await this.controleer(token);
    const t = Date.now();
    this.handelingen = (this.handelingen ?? []).filter((x) => t - x < 60_000);
    if (this.handelingen.length >= HANDEL_PER_MIN) throw new Fout(429, "Even rustig aan.");
    this.handelingen.push(t);
    const spel = await this.ctx.storage.get("spel");
    if (!spel) throw new Fout(409, "Nog geen strijder op de server.");
    const data = JSON.parse(spel.json), save = metGrootboek(data, await this.boek(data));
    const r = handel(save, String(soort), args);
    const boek = grootboekVan(save);
    await this.ctx.storage.put("boek", boek);
    return { boek, r };
  }

  // Een nieuw gevecht. Staat er nog een open, dan telt dat als opgegeven (wie een verloren
  // gevecht afbreekt, verliest het toch).
  async begin(token, data, gebied, n) {
    await this.controleer(token);
    if (!data?.ch) throw new Fout(400, "Geen strijder in de data.");
    let boek = await this.boek(data);
    const oud = await this.ctx.storage.get("lopend");
    if (oud) boek = beoordeel(oud, boek, null, { opgegeven: true }).boek;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const { lopend, antwoord } = begin(data, boek, gebied, n, seed);
    const id = randomHex(8);
    await this.ctx.storage.put({ boek, lopend: { ...lopend, id } });
    return { id, ...antwoord };
  }

  // Voor een raid (worker/raid.js): je save en grootboek, na controle van je code.
  async raidSpeler(token) {
    await this.controleer(token);
    const spel = await this.ctx.storage.get("spel"), data = spel ? JSON.parse(spel.json) : null;
    return { data, boek: data ? await this.boek(data) : null };
  }
  // Een raid is voorbij (de Raid-server heeft het gevecht zelf bijgehouden): het grootboek bij.
  async raidKlaar(id, raid, uit, { xp = null, strijder = null } = {}) {
    const spel = await this.ctx.storage.get("spel"); if (!spel) return null;
    const data = JSON.parse(spel.json), boek = await this.boek(data);
    const save = metGrootboek(data, boek);
    if (xp) geefXp(save, xp);
    tafelRegels(raid).verwerk(save, uit);
    const nieuw = grootboekVan(save), meta = await this.ctx.storage.get("meta");
    await this.ctx.storage.put("boek", nieuw);
    // de ranglijst bij (met de naam en het uiterlijk uit de save)
    if (this.env.RANGLIJST) {
      await ranglijst(this.env).bij(await pidVan(id), samenvatting(data, nieuw), meta?.sinds).catch(() => {});
    }
    return true;
  }

  // Het gevecht is klaar: naspelen en het grootboek bijwerken.
  async klaar(token, id, acties, opgegeven, spelerId) {
    this.spelerId = spelerId;
    await this.controleer(token);
    const lopend = await this.ctx.storage.get("lopend");
    if (!lopend || lopend.id !== id) throw new Fout(409, "Dat gevecht loopt niet (meer).");
    const r = beoordeel(lopend, await this.boek(lopend.save), acties, { opgegeven });
    // unieke items: wie het eerst komt; wie te laat is, raakt hem weer kwijt (ook in het grootboek)
    const weg = [];
    if (this.env.RANGLIJST) {
      const pid = await pidVan(this.spelerId), L = ranglijst(this.env);
      for (const basis of uniekeIn(r.nieuw)) if (!(await L.claim(basis, pid))) weg.push(basis);
    }
    if (weg.length) {
      const save = metGrootboek(lopend.save, r.boek);
      for (const basis of weg) { const x = save.inventaris.findLast((x) => x.basis === basis); if (x) neem(save, x.uid); }
      r.boek = grootboekVan(save);
    }
    await this.ctx.storage.put("boek", r.boek);
    await this.ctx.storage.delete("lopend");
    const spel = await this.ctx.storage.get("spel"), meta = await this.ctx.storage.get("meta");
    return { uitkomst: r.uitkomst, boek: r.boek, weg, data: spel ? JSON.parse(spel.json) : lopend.save, sinds: meta?.sinds ?? Date.now() };
  }
}

// ------------------------------------------------------------------ de ranglijst

const DAG = 86_400_000;

// Alleen wat de ranglijst nodig heeft, en alleen in een veilige vorm (de save komt van de speler).
const tekst = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, n) : "");
const getal = (v, max = 1e7) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
const kleur = (v) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined);
function plat(o, maak, max = 16) {
  const r = {};
  if (o && typeof o === "object") for (const [k, v] of Object.entries(o).slice(0, max)) { const w = maak(v); if (/^[a-z0-9_-]{1,20}$/i.test(k) && w !== undefined && w !== "") r[k] = w; }
  return r;
}
// Een naam op de ranglijst: letters (ook met accenten), cijfers, spatie en ' - . en geen scheldwoorden.
// Lange scheldwoorden tellen overal in de naam, korte alleen als heel woord (anders vallen Janus,
// Sextus en Pikachu er ook onder).
const SCHELD_IN = /(kanker|klootzak|mongool|hitler|fuck|nigg|tering|tyfus|neuke|porn|hoere)/;
const SCHELD_WOORD = new Set(["kut", "lul", "hoer", "pik", "anus", "sex", "seks", "shit", "bitch", "cunt", "fag", "slut", "whore", "penis", "nazi", "neuk", "slet"]);
export function schoneNaam(v) {
  const n = tekst(v, 16).normalize("NFC").replace(/[^\p{L}\p{N} '.-]/gu, "").replace(/\s+/g, " ").trim();
  if (!n || !/\p{L}/u.test(n)) return "";
  const laag = n.toLowerCase(), woorden = laag.split(/[^\p{L}]+/u).filter(Boolean);
  const vies = SCHELD_IN.test(woorden.join("")) || woorden.some((w) => SCHELD_WOORD.has(w)) || SCHELD_WOORD.has(woorden.join(""));
  return vies ? "Batavier" : n;
}
// De kleuren van wat iemand draagt, als één verf-object (zoals verfVan in spel/inventaris.js).
// Sinds save v4 heeft elk exemplaar in data.inventaris zijn eigen verf; daarvoor stond het in data.verf.
const OUDE_VERF = { boven: ["boven", "kleur"], trim: ["boven", "trim"], onder: ["onder", "kleur"], mantel: ["mantel", "kleur"], schild: ["schild", "kleur"], schild2: ["schild", "kleur2"], patroon: ["schild", "patroon"] };
function verfVan(data) {
  if (!Array.isArray(data.inventaris)) return data.verf;
  const v = {};
  for (const [slot, uid] of Object.entries(data.aan ?? {})) {
    const x = data.inventaris.find((x) => x?.uid === uid); if (!x?.verf || typeof x.verf !== "object") continue;
    for (const [oud, [s, veld]] of Object.entries(OUDE_VERF)) if (s === slot && x.verf[veld] != null) v[oud] = x.verf[veld];
  }
  return v;
}
// boek: het grootboek van de server (worker/scheidsrechter.js); daaruit komen overwinningen en voortgang.
export function samenvatting(data, boek = null) {
  const ch = data?.ch; if (!ch || typeof ch !== "object") return null;
  const naam = schoneNaam(ch.naam); if (!naam) return null;
  if (boek) data = { ...data, winst: boek.winst, verlies: boek.verlies, voortgang: boek.voortgang };
  // pas op de lijst als je Noviomagus hebt uitgespeeld (zoals ranglijstOpen in het spel); wie er al
  // op stond maar nog niet zo ver is, gaat er bij de volgende keer opslaan af
  if (!(getal(data.voortgang?.noviomagus, 99) >= STAD_KLAAR)) return null;
  return {
    naam, winst: getal(data.winst), verlies: getal(data.verlies),
    info: {
      ch: { ...plat(ch, (v) => (typeof v === "number" ? getal(v, 99) : tekst(v, 20))), naam },
      // aan: per slot de uid van een exemplaar ("leer~k3x9"): op de lijst alleen de soort
      aan: plat(data.aan, (v) => tekst(String(v).split("~")[0], 30)),
      verf: plat(verfVan(data), (v) => kleur(v) ?? (typeof v === "string" && /^[a-z]{1,12}$/.test(v) ? v : undefined)),
      voortgang: plat(data.voortgang, (v) => getal(v, 99)),
      duel: { w: getal(boek?.duel?.w ?? 0), v: getal(boek?.duel?.v ?? 0) },
      level: getal(totaalLevel(boek ?? data), 9999),
    },
  };
}

export class Ranglijst extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS spelers (pid TEXT PRIMARY KEY, naam TEXT NOT NULL, winst INTEGER NOT NULL, verlies INTEGER NOT NULL, t INTEGER NOT NULL, info TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS op_winst ON spelers (winst DESC, t DESC);
      CREATE INDEX IF NOT EXISTS op_tijd ON spelers (t DESC);
      CREATE TABLE IF NOT EXISTS uniek (basis TEXT PRIMARY KEY, pid TEXT NOT NULL, t INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS aanwezig (pid TEXT PRIMARY KEY, t INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS uitdaging (lobby TEXT PRIMARY KEY, van TEXT NOT NULL, naam TEXT NOT NULL, naar TEXT NOT NULL, t INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS uitdaging_naar ON uitdaging (naar, t);`);
  }
  // ---- tweegevechten
  // Je bent er (het spel vraagt elke paar seconden naar uitdagingen). Geeft de open uitdagingen voor jou.
  hier(pid) {
    const nu = Date.now();
    this.sql.exec("INSERT INTO aanwezig (pid, t) VALUES (?, ?) ON CONFLICT (pid) DO UPDATE SET t = excluded.t", pid, nu);
    // af en toe opruimen
    if (Math.random() < 0.05) { this.sql.exec("DELETE FROM aanwezig WHERE t < ?", nu - DAG); this.sql.exec("DELETE FROM uitdaging WHERE t < ?", nu - UITDAGING_MS); }
    return this.sql.exec("SELECT van, naam, lobby, t FROM uitdaging WHERE naar = ? AND t > ? ORDER BY t DESC LIMIT 3", pid, nu - UITDAGING_MS).toArray();
  }
  online(pid) { return (this.sql.exec("SELECT t FROM aanwezig WHERE pid = ?", pid).toArray()[0]?.t ?? 0) > Date.now() - ONLINE_MS; }
  // Mag van naar uitdagen? Geeft een reden als het niet mag (RPC: geen Error-eigenschappen), anders null.
  magUitdagen(van, naar) {
    if (van === naar) return "Jezelf uitdagen gaat niet.";
    if (!this.sql.exec("SELECT 1 FROM spelers WHERE pid = ?", naar).toArray().length) return "Die Batavier staat niet op de ranglijst.";
    if (!this.online(naar)) return "Die Batavier is nu niet online.";
    const nu = Date.now();
    if (this.sql.exec("SELECT COUNT(*) AS n FROM uitdaging WHERE van = ? AND t > ?", van, nu - UITDAGING_MS).one().n >= 3) return "Je hebt al genoeg uitdagingen openstaan. Wacht even.";
    if (this.sql.exec("SELECT 1 FROM uitdaging WHERE van = ? AND naar = ? AND t > ?", van, naar, nu - UITDAGING_MS).toArray().length) return "Je hebt deze Batavier net al uitgedaagd.";
    return null;
  }
  uitdaag(van, naam, naar, lobby) {
    this.sql.exec("INSERT INTO uitdaging (lobby, van, naam, naar, t) VALUES (?, ?, ?, ?, ?)", lobby, van, naam, naar, Date.now());
  }
  // Een uitdaging weg (aangenomen, afgewezen of vervallen). pid: alleen als die erbij hoort. Geeft hem terug.
  uitdagingWeg(lobby, pid = null) {
    const r = this.sql.exec("SELECT * FROM uitdaging WHERE lobby = ?", lobby).toArray()[0];
    if (!r || (pid && r.naar !== pid && r.van !== pid)) return null;
    this.sql.exec("DELETE FROM uitdaging WHERE lobby = ?", lobby);
    return r;
  }
  // Een uniek item (er bestaat er maar één): wie het eerst komt, krijgt het. true = van jou.
  claim(basis, pid) {
    this.sql.exec("INSERT OR IGNORE INTO uniek (basis, pid, t) VALUES (?, ?, ?)", basis, pid, Date.now());
    return this.sql.exec("SELECT pid FROM uniek WHERE basis = ?", basis).one().pid === pid;
  }
  // Op de lijst draag je alleen unieke items die echt van jou zijn.
  eigenUniek(pid, aan) {
    const r = { ...aan };
    for (const [slot, basis] of Object.entries(r)) {
      const rij = this.sql.exec("SELECT pid FROM uniek WHERE basis = ?", basis).toArray()[0];
      if (rij && rij.pid !== pid) delete r[slot];
    }
    return r;
  }
  // s = samenvatting(save), of null om de speler van de lijst te halen; sinds = wanneer de code
  // gemaakt is
  bij(pid, s, sinds = Date.now()) {
    if (!s) return void this.sql.exec("DELETE FROM spelers WHERE pid = ?", pid);
    // De save komt van de speler zelf, dus wantrouwen: je kunt niet sneller winnen dan een paar
    // gevechten per minuut. Nieuw op de lijst: vanaf het maken van je code; daarna vanaf je
    // vorige plek op de lijst.
    const oud = this.sql.exec("SELECT winst, t FROM spelers WHERE pid = ?", pid).toArray()[0];
    const minuten = (t) => Math.max(0, Math.floor((Date.now() - t) / 60_000));
    const max = oud ? oud.winst + WINST_START + WINST_PER_MIN * minuten(oud.t) : WINST_START + WINST_PER_MIN * minuten(sinds);
    s = { ...s, winst: Math.min(s.winst, max), info: { ...s.info, aan: this.eigenUniek(pid, s.info.aan) } };
    this.sql.exec(`INSERT INTO spelers (pid, naam, winst, verlies, t, info) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (pid) DO UPDATE SET naam = excluded.naam, winst = excluded.winst, verlies = excluded.verlies, t = excluded.t, info = excluded.info`,
      pid, s.naam, s.winst, s.verlies, Date.now(), JSON.stringify(s.info));
  }
  // soort "sterk": meeste overwinningen; "actief": wie het laatst speelde (afgelopen week);
  // "online": wie het spel nu open heeft (om uit te dagen)
  lijst(soort = "sterk", ik = null, n = 50) {
    const nu = Date.now();
    const rij = (r) => ({ pid: r.pid, naam: r.naam, winst: r.winst, verlies: r.verlies, t: r.t, online: this.online(r.pid), ...JSON.parse(r.info) });
    const spelers = (soort === "actief"
      ? this.sql.exec("SELECT * FROM spelers WHERE t > ? ORDER BY t DESC LIMIT ?", nu - 7 * DAG, n)
      : soort === "online"
        ? this.sql.exec("SELECT s.* FROM spelers s JOIN aanwezig a ON a.pid = s.pid WHERE a.t > ? ORDER BY s.winst DESC LIMIT ?", nu - ONLINE_MS, n)
        : this.sql.exec("SELECT * FROM spelers ORDER BY winst DESC, t DESC LIMIT ?", n)).toArray().map(rij);
    const plek = (r) => this.sql.exec("SELECT COUNT(*) AS n FROM spelers WHERE winst > ? OR (winst = ? AND t > ?)", r.winst, r.winst, r.t).one().n + 1;
    for (const s of spelers) s.plek = plek(s);
    const mij = ik ? this.sql.exec("SELECT * FROM spelers WHERE pid = ?", ik).toArray()[0] : null;
    return {
      spelers, nu,
      ik: mij ? { ...rij(mij), plek: plek(mij) } : null,
      totaal: this.sql.exec("SELECT COUNT(*) AS n FROM spelers").one().n,
      actief: this.sql.exec("SELECT COUNT(*) AS n FROM spelers WHERE t > ?", nu - 10 * 60_000).one().n,
      online: this.sql.exec("SELECT COUNT(*) AS n FROM aanwezig WHERE t > ?", nu - ONLINE_MS).one().n,
    };
  }
}
const ranglijst = (env) => env.RANGLIJST.get(env.RANGLIJST.idFromName("ranglijst"));
const raidVan = (env, lobby) => env.RAIDS.get(env.RAIDS.idFromName(`raid:${lobby}`));
// een lobbycode: 5 tekens zonder 0/O en 1/I, zodat je hem makkelijk kunt doorgeven
const LOBBY_TEKENS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const lobbyCode = () => [...crypto.getRandomValues(new Uint8Array(5))].map((b) => LOBBY_TEKENS[b % LOBBY_TEKENS.length]).join("");

// ------------------------------------------------------------------ HTTP

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });


// Het spel heette eerst "arena": codes van toen staan in die worker (binding ARENA). Kennen we
// een code hier niet, dan halen we hem daar één keer op en bewaren hem hier, met dezelfde token.
async function haalOud(env, c, code) {
  if (!env.ARENA) return false;
  const r = await env.ARENA.fetch("https://arena.grienberger.net/api/spel", { headers: { "X-Code": code } }).catch(() => null);
  if (!r?.ok) return false;
  const { data } = await r.json().catch(() => ({}));
  try { await roep(env, c.id, "maak", c.token); }
  catch (e) { if (e instanceof Fout && e.status === 409) return false; throw e; }
  if (data) await roep(env, c.id, "schrijf", c.token, JSON.stringify(data));
  return true;
}
async function alsSpeler(env, c, code, f) {
  try { return await f(); }
  catch (e) { if (e instanceof Fout && e.status === 401 && (await haalOud(env, c, code))) return f(); throw e; }
}

// Schrijven mag alleen vanaf de site zelf (een browser stuurt bij POST/PUT altijd Origin mee).
function eigenSite(req) {
  const o = req.headers.get("Origin");
  try { return !!o && new URL(o).host === new URL(req.url).host; } catch { return false; }
}

async function api(req, env, pad, ctx) {
  if (req.method !== "GET" && !eigenSite(req)) throw new Fout(403, "Alleen vanaf de site zelf.");
  if (pad === "/api/nieuw" && req.method === "POST") {
    for (let i = 0; i < 3; i++) {
      const id = randomHex(5), token = randomHex(16);
      try { await roep(env, id, "maak", token); return json({ code: `${id}.${token}` }); }
      catch (e) { if (!(e instanceof Fout && e.status === 409)) throw e; }
    }
    throw new Fout(500, "Probeer het nog eens.");
  }
  if (pad === "/api/spel") {
    const c = leesCode(req.headers.get("X-Code"));
    if (!c) throw new Fout(401, "Geen geldige code.");
    const code = `${c.id}.${c.token}`;
    if (req.method === "GET") return json(await alsSpeler(env, c, code, () => roep(env, c.id, "lees", c.token)));
    if (req.method === "PUT") {
      const tekst = await req.text();
      if (tekst.length > MAX) throw new Fout(413, "Te veel data.");
      let data, lijst;
      try { ({ data, lijst } = JSON.parse(tekst)); } catch { throw new Fout(400, "Ongeldige JSON."); }
      if (!data || typeof data !== "object" || !data.ch) throw new Fout(400, "Geen strijder in de data.");
      const { t, sinds, boek } = await alsSpeler(env, c, code, () => roep(env, c.id, "schrijf", c.token, JSON.stringify(data)));
      // pas na een geldige code: de ranglijst bijwerken (op de achtergrond)
      if (env.RANGLIJST) ctx.waitUntil(pidVan(c.id).then((pid) => ranglijst(env).bij(pid, lijst === false ? null : samenvatting(data, boek), sinds)).catch(() => {}));
      return json({ t });
    }
  }
  if (pad === "/api/gevecht" || pad === "/api/gevecht/klaar") {
    if (req.method !== "POST") throw new Fout(405, "Alleen POST.");
    const c = leesCode(req.headers.get("X-Code"));
    if (!c) throw new Fout(401, "Geen geldige code.");
    const tekst = await req.text();
    if (tekst.length > MAX) throw new Fout(413, "Te veel data.");
    let b;
    try { b = JSON.parse(tekst); } catch { throw new Fout(400, "Ongeldige JSON."); }
    if (pad === "/api/gevecht") return json(await roep(env, c.id, "begin", c.token, b.data, b.gebied, b.n));
    const r = await roep(env, c.id, "klaar", c.token, String(b.id ?? ""), b.acties, !!b.opgegeven, c.id);
    const pid = await pidVan(c.id);
    if (env.RANGLIJST && b.lijst !== false) ctx.waitUntil(ranglijst(env).bij(pid, samenvatting(r.data, r.boek), r.sinds).catch(() => {}));
    return json({ uitkomst: r.uitkomst, weg: r.weg, boek: r.boek });
  }
  // handelingen: kopen, verkopen, verven, aantrekken (spel/handelingen.js)
  if (pad === "/api/handeling" && req.method === "POST") {
    const c = leesCode(req.headers.get("X-Code"));
    if (!c) throw new Fout(401, "Geen geldige code.");
    const tekst = await req.text();
    if (tekst.length > 4000) throw new Fout(413, "Te veel data.");
    let b; try { b = JSON.parse(tekst); } catch { throw new Fout(400, "Ongeldige JSON."); }
    return json(await roep(env, c.id, "handel", c.token, String(b?.soort ?? ""), b?.args ?? {}));
  }
  // raids: een nieuwe lobby maken, en meedoen via een WebSocket (worker/raid.js)
  if (pad === "/api/raid" && req.method === "POST") {
    const c = leesCode(req.headers.get("X-Code"));
    if (!c) throw new Fout(401, "Geen geldige code.");
    let b; try { b = JSON.parse(await req.text()); } catch { throw new Fout(400, "Ongeldige JSON."); }
    if (!Object.hasOwn(RAIDS, b?.raid)) throw new Fout(404, "Die raid bestaat niet.");
    const { data, boek } = await roep(env, c.id, "raidSpeler", c.token);
    if (!data?.ch) throw new Fout(400, "Bij deze code hoort nog geen strijder.");
    if (!raidRegels({ id: RAIDS[b.raid].gebied }, { id: b.raid }).magMee(metGrootboek(data, boek ?? {}))) throw new Fout(403, "Deze raid is nog dicht voor jou.");
    for (let i = 0; i < 5; i++) {
      const lobby = lobbyCode();
      if (await raidVan(env, lobby).maak(b.raid, lobby)) return json({ lobby });
    }
    throw new Fout(500, "Probeer het nog eens.");
  }
  const rm = /^\/api\/raid\/([A-Z0-9]{5})$/.exec(pad);
  if (rm && req.method === "GET") {
    if (!eigenSite(req)) throw new Fout(403, "Alleen vanaf de site zelf.");
    return raidVan(env, rm[1]).fetch(req);
  }
  // tweegevechten (zie boven)
  if (pad === "/api/uitdagingen" && req.method === "GET") {
    const c = leesCode(req.headers.get("X-Code"));
    if (!c) throw new Fout(401, "Geen geldige code.");
    await roep(env, c.id, "controleer", c.token);
    return json({ uitdagingen: await ranglijst(env).hier(await pidVan(c.id)) });
  }
  if (pad === "/api/uitdaging" && req.method === "POST") {
    const c = leesCode(req.headers.get("X-Code"));
    if (!c) throw new Fout(401, "Geen geldige code.");
    let b; try { b = JSON.parse(await req.text()); } catch { throw new Fout(400, "Ongeldige JSON."); }
    const naar = String(b?.naar ?? "");
    if (!/^[0-9a-f]{12}$/.test(naar)) throw new Fout(400, "Wie wil je uitdagen?");
    const { data, boek } = await roep(env, c.id, "raidSpeler", c.token);
    const naam = schoneNaam(data?.ch?.naam);
    if (!naam) throw new Fout(400, "Bij deze code hoort nog geen strijder.");
    if (!tafelRegels("duel").magMee(metGrootboek(data, boek ?? {}))) throw new Fout(403, "Tweegevechten zijn er pas als je Noviomagus hebt uitgespeeld.");
    const van = await pidVan(c.id), R = ranglijst(env);
    const nee = await R.magUitdagen(van, naar);
    if (nee) throw new Fout(409, nee);
    for (let i = 0; i < 5; i++) {
      const lobby = lobbyCode();
      if (await raidVan(env, lobby).maak("duel", lobby, { alleen: [van, naar] })) { await R.uitdaag(van, naam, naar, lobby); return json({ lobby }); }
    }
    throw new Fout(500, "Probeer het nog eens.");
  }
  if (pad === "/api/uitdaging/nee" && req.method === "POST") {
    const c = leesCode(req.headers.get("X-Code"));
    if (!c) throw new Fout(401, "Geen geldige code.");
    let b; try { b = JSON.parse(await req.text()); } catch { throw new Fout(400, "Ongeldige JSON."); }
    await roep(env, c.id, "controleer", c.token);
    const lobby = String(b?.lobby ?? "");
    if (!/^[A-Z0-9]{5}$/.test(lobby)) throw new Fout(400, "Welke uitdaging?");
    const r = await ranglijst(env).uitdagingWeg(lobby, await pidVan(c.id));
    if (r) await raidVan(env, lobby).afgewezen("Je tegenstander wil nu niet vechten.");
    return json({ ok: !!r });
  }
  if (pad === "/api/ranglijst" && req.method === "GET") {
    const q = new URL(req.url).searchParams, ik = q.get("ik");
    const r = await ranglijst(env).lijst(["actief", "online"].includes(q.get("soort")) ? q.get("soort") : "sterk", /^[0-9a-f]{12}$/.test(ik ?? "") ? ik : null);
    return json(r);
  }
  throw new Fout(404, "Niet gevonden.");
}

export default {
  async fetch(req, env, ctx) {
    const pad = new URL(req.url).pathname;
    if (pad.startsWith("/api/")) {
      try { return await api(req, env, pad, ctx); }
      catch (e) { return e instanceof Fout ? json({ fout: e.message }, e.status) : json({ fout: "Serverfout." }, 500); }
    }
    return env.ASSETS.fetch(req);
  },
};
