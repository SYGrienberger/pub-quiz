// Accounts voor alle games op grienberger.net.
//
// Een speler kiest een naam en krijgt een code (bijv. MOLEN-4821). Met naam + code log je
// overal in. Na inloggen staat er een cookie op .grienberger.net, zodat je in elke game
// tegelijk bent ingelogd. Elke game slaat zijn eigen voortgang op als JSON.
//
// API (alles onder /api, met CORS voor *.grienberger.net):
//   POST   /api/register        { name }          -> { name, code }   (+ cookie)
//   POST   /api/login           { name, code }    -> { name }         (+ cookie)
//   POST   /api/logout                            -> {}
//   GET    /api/me                                -> { name, games: { <game>: { updated, size } } }
//   GET    /api/progress/<game>                   -> { data, updated } (data = null als er nog niets is)
//   PUT    /api/progress/<game> { data }          -> { updated }
//   POST   /api/delete          { code }          -> {}   (account verwijderen)
import { DurableObject } from "cloudflare:workers";

const COOKIE = "gg_session";
const YEAR = 60 * 60 * 24 * 365;
const MAX_DATA = 200_000;          // bytes per game
const MAX_GAMES = 20;
const MAX_FAILS = 5;               // foute codes op rij ...
const LOCK_MS = 15 * 60 * 1000;    // ... dan 15 minuten op slot
const GAME_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{1,23}$/u;

const WORDS = [...new Set(`TREIN FIETS KAAS MOLEN TULP KLOMP DIJK POLDER GRACHT HARING STROOP DROP BEER VOS UIL MEEUW
REIGER EEND KOE SCHAAP GEIT PAARD ZEBRA TIJGER LEEUW PANDA KOALA OTTER BEVER MUIS EGEL SLAK KREEFT WALVIS ZALM PAREL
ROBIJN GOUD ZILVER KOPER STORM REGEN WOLK ZON MAAN STER KOMEET RAKET BOOT ZEIL ANKER HAVEN BRUG TOREN KASTEEL APPEL
PEER KERS BANAAN CITROEN MANGO PIZZA WAFEL KOEK TAART SOEP FRIET BOTER HONING GITAAR TROMMEL PIANO FLUIT VIOOL
DRAAK RIDDER KONING PIRAAT ROBOT NINJA TOVENAAR REUS KABOUTER ELF BOS BERG RIVIER DUIN STRAND EILAND VULKAAN IJSBERG
WOESTIJN OASE LAMP KAARS SLEUTEL KOMPAS KAART LADDER SCHEP HAMER`.split(/\s+/).filter(Boolean))];

// ------------------------------------------------------------------ hulpjes

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const randInt = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const newCode = () => `${WORDS[randInt(WORDS.length)]}-${String(randInt(10000)).padStart(4, "0")}`;
const normCode = (c) => String(c ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const keyOf = (name) => String(name ?? "").trim().replace(/\s+/g, " ").toLowerCase();

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// ------------------------------------------------------------------ één account

export class Account extends DurableObject {
  // Eén ingang voor de Worker. Fouten gaan als gewone waarde terug, want eigen
  // eigenschappen van een Error (zoals status) overleven RPC niet.
  async call(method, ...args) {
    if (!["register", "login", "logout", "me", "getProgress", "putProgress", "remove"].includes(method)) return { err: { status: 400, message: "Onbekend" } };
    try { return { ok: await this[method](...args) }; }
    catch (e) {
      if (e instanceof HttpError) return { err: { status: e.status, message: e.message } };
      throw e;
    }
  }

  async #meta() { return (await this.ctx.storage.get("meta")) ?? null; }

  async register(name) {
    if (await this.#meta()) throw new HttpError(409, "Deze naam is al bezet. Kies een andere, of log in met je code.");
    const code = newCode(), salt = randomHex(16);
    await this.ctx.storage.put("meta", { name, salt, hash: await sha256(salt + normCode(code)), created: Date.now(), fails: 0, lockedUntil: 0 });
    return { code, token: await this.#newToken() };
  }

  async login(code) {
    const meta = await this.#meta();
    if (!meta) throw new HttpError(401, "Naam of code klopt niet.");
    if (meta.lockedUntil > Date.now()) {
      const min = Math.ceil((meta.lockedUntil - Date.now()) / 60000);
      throw new HttpError(429, `Te vaak een foute code. Probeer het over ${min} ${min === 1 ? "minuut" : "minuten"} opnieuw.`);
    }
    if (!timingSafeEqual(await sha256(meta.salt + normCode(code)), meta.hash)) {
      meta.fails = (meta.fails || 0) + 1;
      if (meta.fails >= MAX_FAILS) { meta.fails = 0; meta.lockedUntil = Date.now() + LOCK_MS; }
      await this.ctx.storage.put("meta", meta);
      throw new HttpError(401, "Naam of code klopt niet.");
    }
    if (meta.fails) { meta.fails = 0; await this.ctx.storage.put("meta", meta); }
    return { name: meta.name, token: await this.#newToken() };
  }

  async #newToken() {
    const t = randomHex(24);
    await this.ctx.storage.put(`token:${await sha256(t)}`, { created: Date.now() });
    return t;
  }

  async #check(token) {
    const meta = await this.#meta();
    if (!meta || !token || !(await this.ctx.storage.get(`token:${await sha256(token)}`))) throw new HttpError(401, "Niet ingelogd.");
    return meta;
  }

  async logout(token) {
    if (token) await this.ctx.storage.delete(`token:${await sha256(token)}`);
  }

  async me(token) {
    const meta = await this.#check(token);
    const games = {};
    for (const [k, v] of await this.ctx.storage.list({ prefix: "game:" }))
      games[k.slice(5)] = { updated: v.updated, size: v.size };
    return { name: meta.name, created: meta.created, games };
  }

  async getProgress(token, game) {
    await this.#check(token);
    const g = await this.ctx.storage.get(`game:${game}`);
    return g ? { data: JSON.parse(g.json), updated: g.updated } : { data: null, updated: null };
  }

  async putProgress(token, game, json) {
    await this.#check(token);
    const key = `game:${game}`;
    if (!(await this.ctx.storage.get(key)) && (await this.ctx.storage.list({ prefix: "game:" })).size >= MAX_GAMES)
      throw new HttpError(400, "Te veel games voor één account.");
    const updated = Date.now();
    await this.ctx.storage.put(key, { json, updated, size: json.length });
    return { updated };
  }

  async remove(token, code) {
    const meta = await this.#check(token);
    if (!timingSafeEqual(await sha256(meta.salt + normCode(code)), meta.hash)) throw new HttpError(401, "Die code klopt niet.");
    await this.ctx.storage.deleteAll();
  }
}

// ------------------------------------------------------------------ HTTP

function allowedOrigin(origin) {
  if (!origin) return null;
  try {
    const u = new URL(origin);
    if (u.protocol === "https:" && (u.hostname === "grienberger.net" || u.hostname.endsWith(".grienberger.net"))) return origin;
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return origin; // lokaal ontwikkelen
  } catch {}
  return null;
}

function cookieHeader(req, value, maxAge) {
  // Lokaal (wrangler dev) zet wrangler de URL op het echte domein; kijk daarom naar de Origin.
  let host = "";
  try { host = new URL(req.headers.get("Origin") || req.url).hostname; } catch {}
  const local = host === "localhost" || host === "127.0.0.1";
  return [`${COOKIE}=${value}`, "Path=/", `Max-Age=${maxAge}`, "HttpOnly", "SameSite=Lax",
    ...(local ? [] : ["Secure", "Domain=grienberger.net"])].join("; ");
}

function readSession(req) {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers.get("Cookie") || "");
  if (!m) return null;
  const [key, token] = decodeURIComponent(m[1]).split("|");
  return key && token ? { key, token } : null;
}

// Roept een methode aan op het account met deze naam.
function stub(env, key) {
  const s = env.ACCOUNTS.get(env.ACCOUNTS.idFromName(`acct:${key}`));
  return new Proxy({}, {
    get: (_, method) => async (...args) => {
      const r = await s.call(method, ...args);
      if (r.err) throw new HttpError(r.err.status, r.err.message);
      return r.ok;
    },
  });
}

async function body(req) {
  const text = await req.text();
  if (text.length > MAX_DATA + 1000) throw new HttpError(413, "Te veel data.");
  try { return text ? JSON.parse(text) : {}; } catch { throw new HttpError(400, "Ongeldige JSON."); }
}

async function api(req, env, path) {
  const method = req.method;
  const session = readSession(req);
  const json = (data, status = 200, extra = {}) =>
    new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra } });
  const needSession = () => { if (!session) throw new HttpError(401, "Niet ingelogd."); return stub(env, session.key); };
  const setCookie = (key, token) => ({ "Set-Cookie": cookieHeader(req, encodeURIComponent(`${key}|${token}`), YEAR) });

  if (path === "/api/register" && method === "POST") {
    const { name } = await body(req);
    const clean = String(name ?? "").trim().replace(/\s+/g, " ");
    if (!NAME_RE.test(clean)) throw new HttpError(400, "Kies een naam van 2 tot 24 tekens: letters, cijfers, spaties, . _ of -.");
    const key = keyOf(clean);
    const { code, token } = await stub(env, key).register(clean);
    return json({ name: clean, code }, 200, setCookie(key, token));
  }
  if (path === "/api/login" && method === "POST") {
    const { name, code } = await body(req);
    const key = keyOf(name);
    if (!key || !code) throw new HttpError(400, "Vul je naam en je code in.");
    const r = await stub(env, key).login(code);
    return json({ name: r.name }, 200, setCookie(key, r.token));
  }
  if (path === "/api/logout" && method === "POST") {
    if (session) await stub(env, session.key).logout(session.token);
    return json({}, 200, { "Set-Cookie": cookieHeader(req, "", 0) });
  }
  if (path === "/api/me" && method === "GET") {
    if (!session) return json({ name: null }, 200);
    try { return json(await needSession().me(session.token)); }
    catch (e) { if (e.status === 401) return json({ name: null }, 200, { "Set-Cookie": cookieHeader(req, "", 0) }); throw e; }
  }
  if (path === "/api/delete" && method === "POST") {
    const { code } = await body(req);
    await needSession().remove(session.token, code);
    return json({}, 200, { "Set-Cookie": cookieHeader(req, "", 0) });
  }
  const m = /^\/api\/progress\/([^/]+)$/.exec(path);
  if (m) {
    const game = m[1];
    if (!GAME_RE.test(game)) throw new HttpError(400, "Onbekende game.");
    if (method === "GET") return json(await needSession().getProgress(session.token, game));
    if (method === "PUT") {
      const { data } = await body(req);
      const text = JSON.stringify(data ?? null);
      if (text.length > MAX_DATA) throw new HttpError(413, "Te veel data voor één game.");
      return json(await needSession().putProgress(session.token, game, text));
    }
  }
  throw new HttpError(404, "Niet gevonden.");
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);

    const origin = allowedOrigin(req.headers.get("Origin"));
    const cors = origin ? {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    } : {};
    if (req.method === "OPTIONS") return new Response(null, { status: origin ? 204 : 403, headers: cors });
    // Schrijfacties alleen vanaf onze eigen sites (bescherming tegen andere sites die het cookie meesturen).
    if (req.method !== "GET" && req.headers.get("Origin") && !origin) return new Response("Verboden", { status: 403 });

    let res;
    try { res = await api(req, env, url.pathname); }
    catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      res = new Response(JSON.stringify({ error: status === 500 ? "Er ging iets mis op de server." : e.message }), {
        status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }
    const h = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) h.set(k, v);
    return new Response(res.body, { status: res.status, headers: h });
  },
};
