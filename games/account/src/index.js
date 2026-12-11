// Accounts voor alle games op grienberger.net (zelfde idee als Geefleoneensnack).
//
// Geen inlogscherm: zodra je iets speelt, krijg je op de achtergrond een account. Dat bestaat uit
// een id (10 tekens) en een geheime token (32 tekens). Samen zijn ze je code: "3f9a1c22b0.9d4e…".
// Die code kopieer je naar een ander apparaat om daar verder te spelen. Wie de code heeft,
// speelt als jou; de server bewaart alleen een hash van de token.
//
// Het account staat in een cookie op .grienberger.net, dus het geldt meteen voor alle games.
// Elke game slaat zijn eigen voortgang op als JSON.
//
// API (alles onder /api, met CORS voor *.grienberger.net):
//   POST /api/join                    -> { code }     nieuw account (+ cookie)
//   POST /api/import  { code }        -> { code }     dit apparaat aan een bestaand account koppelen (+ cookie)
//   GET  /api/me                      -> { id, code, created, games: { <game>: { updated, size } } }  of { id: null }
//   GET  /api/progress/<game>         -> { data, updated }
//   PUT  /api/progress/<game> { data }-> { updated }
//   POST /api/forget                  -> {}           dit apparaat ontkoppelen (account blijft bestaan)
//   POST /api/delete                  -> {}           account en alle voortgang verwijderen
import { DurableObject } from "cloudflare:workers";

const COOKIE = "gg_session";
const YEAR = 60 * 60 * 24 * 365;
const MAX_DATA = 1_000_000;        // bytes per game (de pubquiz bewaart hele quizzen)
const MAX_GAMES = 20;
const GAME_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
export const CODE_RE = /^([0-9a-f]{10})\.([0-9a-f]{32})$/;

// ------------------------------------------------------------------ hulpjes

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Haalt een code uit wat iemand plakt (spaties, hoofdletters en aanhalingstekens maken niet uit).
export function parseCode(text) {
  const m = CODE_RE.exec(String(text ?? "").trim().toLowerCase().replace(/[\s"'“”]/g, ""));
  return m ? { id: m[1], token: m[2] } : null;
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// ------------------------------------------------------------------ één account

export class Account extends DurableObject {
  // Eén ingang voor de Worker. Fouten gaan als gewone waarde terug, want eigen
  // eigenschappen van een Error (zoals status) overleven RPC niet.
  async call(method, ...args) {
    if (!["create", "check", "me", "getProgress", "putProgress", "remove"].includes(method)) return { err: { status: 400, message: "Onbekend" } };
    try { return { ok: await this[method](...args) }; }
    catch (e) {
      if (e instanceof HttpError) return { err: { status: e.status, message: e.message } };
      throw e;
    }
  }

  async create(token) {
    if (await this.ctx.storage.get("meta")) throw new HttpError(409, "Bestaat al.");
    await this.ctx.storage.put("meta", { hash: await sha256(token), created: Date.now() });
    return true;
  }

  async check(token) {
    const meta = await this.ctx.storage.get("meta");
    if (!meta || typeof token !== "string" || !timingSafeEqual(await sha256(token), meta.hash))
      throw new HttpError(401, "Die code kennen we niet.");
    return meta;
  }

  async me(token) {
    const meta = await this.check(token);
    const games = {};
    for (const [k, v] of await this.ctx.storage.list({ prefix: "game:" })) games[k.slice(5)] = { updated: v.updated, size: v.size };
    return { created: meta.created, games };
  }

  async getProgress(token, game) {
    await this.check(token);
    const g = await this.ctx.storage.get(`game:${game}`);
    return g ? { data: JSON.parse(g.json), updated: g.updated } : { data: null, updated: null };
  }

  async putProgress(token, game, json) {
    await this.check(token);
    const key = `game:${game}`;
    if (!(await this.ctx.storage.get(key)) && (await this.ctx.storage.list({ prefix: "game:" })).size >= MAX_GAMES)
      throw new HttpError(400, "Te veel games voor één account.");
    const updated = Date.now();
    await this.ctx.storage.put(key, { json, updated, size: json.length });
    return { updated };
  }

  async remove(token) {
    await this.check(token);
    await this.ctx.storage.deleteAll();
    return true;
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
  return m ? parseCode(decodeURIComponent(m[1])) : null;
}

// Roept een methode aan op het account met deze id.
function stub(env, id) {
  const s = env.ACCOUNTS.get(env.ACCOUNTS.idFromName(`acct:${id}`));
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
  const code = (s) => `${s.id}.${s.token}`;
  const setCookie = (s) => ({ "Set-Cookie": cookieHeader(req, code(s), YEAR) });
  const clearCookie = { "Set-Cookie": cookieHeader(req, "", 0) };
  const need = () => { if (!session) throw new HttpError(401, "Geen account."); return stub(env, session.id); };

  if (path === "/api/join" && method === "POST") {
    for (let i = 0; i < 3; i++) {
      const s = { id: randomHex(5), token: randomHex(16) };
      try { await stub(env, s.id).create(s.token); return json({ code: code(s) }, 200, setCookie(s)); }
      catch (e) { if (e.status !== 409) throw e; }
    }
    throw new HttpError(500, "Kon geen account maken.");
  }
  if (path === "/api/import" && method === "POST") {
    const s = parseCode((await body(req)).code);
    if (!s) throw new HttpError(400, "Dat is geen geldige code. Kopieer hem in zijn geheel, met de punt in het midden.");
    await stub(env, s.id).check(s.token);
    return json({ code: code(s) }, 200, setCookie(s));
  }
  if (path === "/api/me" && method === "GET") {
    if (!session) return json({ id: null });
    try { return json({ id: session.id, code: code(session), ...(await need().me(session.token)) }); }
    catch (e) { if (e.status === 401) return json({ id: null }, 200, clearCookie); throw e; }
  }
  if (path === "/api/forget" && method === "POST") return json({}, 200, clearCookie);
  if (path === "/api/delete" && method === "POST") {
    await need().remove(session.token);
    return json({}, 200, clearCookie);
  }
  const m = /^\/api\/progress\/([^/]+)$/.exec(path);
  if (m) {
    const game = m[1];
    if (!GAME_RE.test(game)) throw new HttpError(400, "Onbekende game.");
    if (method === "GET") return json(await need().getProgress(session.token, game));
    if (method === "PUT") {
      const text = JSON.stringify((await body(req)).data ?? null);
      if (text.length > MAX_DATA) throw new HttpError(413, "Te veel data voor één game.");
      return json(await need().putProgress(session.token, game, text));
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
    // Schrijfacties alleen vanaf onze eigen sites (andere sites kunnen het cookie anders laten meesturen).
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
