// Een raid op de server: één Durable Object per lobbycode, met een WebSocket per speler
// (hibernation: tussen de zetten door kost hij niets). Het verloop zelf staat in de raidtafel
// (src/spel/raidtafel.js); hier alleen de verbindingen, opslag en de klok.
//
// Berichten van een speler:   { type: "hallo", code }       eerste bericht: wie je bent (je exportcode)
//                             { type: "start" }              de host begint
//                             { type: "zet", actie }         je zet als je aan de beurt bent
//                             { type: "weg" }                je verlaat de lobby
// Berichten naar de spelers:  { type: "lobby", tafel }       wie er zijn (bij elke wijziging)
//                             { type: "start", tafel, opzet, bron, ik }   het gevecht begint (ook bij terugkomen)
//                             { type: "acties", vanaf, acties, tafel }    nieuwe zetten, in volgorde
//                             { type: "klaar", winnaar, opgegeven? }  het gevecht is voorbij
//                                                            (opgegeven: de naam van wie wegliep, in een tweegevecht)
//
// Een tweegevecht (raid "duel") komt van een uitdaging op de ranglijst (worker/index.js): alleen
// die twee mogen erin, het begint vanzelf zodra ze er allebei zijn, en weglopen is opgeven.
//                             { type: "fout", tekst }
import { DurableObject } from "cloudflare:workers";
import { nieuweTafel, erbij, eraf, begin, gevechtVan, zet, tijdOm, openbaar, uitkomstVoor, isDuel, klaarVoorStart, Nee, WEG_MS } from "../src/spel/raidtafel.js";
import { tafelRegels } from "../src/data/modi/raid.regels.js";
import { xpVan } from "../src/spel/skills.js";
import { metGrootboek } from "./scheidsrechter.js";
import { leesCode, pidVan, roep, Fout } from "./gemeen.js";

const OPRUIMEN = 3 * 3600_000;      // een raid zonder activiteit verdwijnt na een paar uur

export class Raid extends DurableObject {
  // het gevecht houden we in het geheugen zolang hij wakker is (anders opnieuw uit de log)
  async tafel() { return (this.T ??= await this.ctx.storage.get("tafel")); }
  async bewaar() { await this.ctx.storage.put("tafel", this.T); }
  gevecht() { return (this.g ??= this.T.fase === "lobby" ? null : gevechtVan(this.T)); }

  // RPC van worker/index.js: een nieuwe raid maken
  // (opties.alleen: wie erin mogen, bij een tweegevecht)
  async maak(raid, lobby, opties = {}) {
    if (await this.tafel()) return false;
    this.T = nieuweTafel(raid, lobby, opties);
    await this.bewaar();
    await this.ctx.storage.setAlarm(Date.now() + OPRUIMEN);
    return true;
  }

  async fetch(req) {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Alleen WebSocket.", { status: 426 });
    if (!(await this.tafel())) return new Response("Deze raid bestaat niet.", { status: 404 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({});
    return new Response(null, { status: 101, webSocket: client });
  }

  stuur(ws, m) { try { ws.send(JSON.stringify(m)); } catch { /* verbinding al weg */ } }
  iedereen(m) { for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment()?.pid) this.stuur(ws, m); }

  async webSocketMessage(ws, tekst) {
    let m; try { m = JSON.parse(tekst); } catch { return; }
    const T = await this.tafel(); if (!T) return this.stuur(ws, { type: "fout", tekst: "Deze raid bestaat niet meer." });
    const wie = ws.deserializeAttachment() ?? {};
    try {
      if (m.type === "hallo") return await this.hallo(ws, m.code);
      if (!wie.pid) return this.stuur(ws, { type: "fout", tekst: "Zeg eerst hallo." });
      if (m.type === "start") return await this.start(wie.pid);
      if (m.type === "zet") return await this.zet(wie.pid, m.actie);
      if (m.type === "weg") return await this.weg(ws, wie.pid);
    } catch (e) {
      if (e instanceof Nee) return this.stuur(ws, { type: "fout", tekst: e.message });
      throw e;
    }
  }

  async webSocketClose(ws, code, reason) {
    try { ws.close(code, reason); } catch { /* al dicht */ }
    // weg tijdens het gevecht: je beurten worden sneller overgeslagen
    const T = await this.tafel(), pid = ws.deserializeAttachment()?.pid;
    if (T?.fase === "gevecht" && pid && T.ids?.[pid] && T.tot) { T.tot = Math.min(T.tot, Date.now() + WEG_MS); await this.bewaar(); await this.ctx.storage.setAlarm(T.tot); }
  }

  async weg(ws, pid) {
    const T = this.T;
    ws.close(1000, "weg");
    // weglopen uit een tweegevecht is opgeven: de ander wint
    if (isDuel(T) && T.fase === "gevecht" && T.ids?.[pid]) {
      const mijn = T.opzet.strijders.find((x) => x.id === T.ids[pid]).team;
      Object.assign(T, { fase: "klaar", tot: null, uitkomst: { winnaar: mijn === "a" ? "b" : "a", opgegeven: T.spelers.find((s) => s.pid === pid)?.naam ?? "?", opgever: pid } });
      await this.bewaar();
      return this.einde();
    }
    // de uitdager gaat weg voor het begon: de uitdaging vervalt (en de tafel ook)
    if (isDuel(T) && T.fase === "lobby") { await this.afgelopen(); return this.afgewezen("Je tegenstander is weggegaan."); }
    eraf(T, pid);
    await this.bewaar();
    this.iedereen({ type: "lobby", tafel: openbaar(T) });
  }

  // RPC van worker/index.js: de uitgedaagde wil niet. Iedereen hoort het, en de tafel verdwijnt.
  async afgewezen(tekst) {
    const T = await this.tafel(); if (!T || T.fase !== "lobby") return false;
    this.iedereen({ type: "fout", tekst, einde: true });
    for (const ws of this.ctx.getWebSockets()) try { ws.close(1000, "afgewezen"); } catch { /* */ }
    await this.ctx.storage.deleteAll();
    this.T = null; this.g = null;
    return true;
  }
  // een tweegevecht dat begint of niet doorgaat: de uitdaging van de ranglijst halen
  async afgelopen() {
    if (this.env.RANGLIJST) await this.env.RANGLIJST.get(this.env.RANGLIJST.idFromName("ranglijst")).uitdagingWeg(this.T.lobby).catch(() => {});
  }

  // wie ben je: de exportcode (zoals bij /api/spel); de save komt van de server zelf
  async hallo(ws, code) {
    const T = this.T, c = leesCode(code);
    if (!c) throw new Nee("Geen geldige code.");
    let data, boek;
    try { ({ data, boek } = await roep(this.env, c.id, "raidSpeler", c.token)); }
    catch (e) { if (e instanceof Fout) throw new Nee(e.message); throw e; }
    if (!data?.ch) throw new Nee("Bij deze code hoort nog geen strijder.");
    const pid = await pidVan(c.id);
    if (T.fase === "lobby" && !tafelRegels(T.raid).magMee(metGrootboek(data, boek ?? {}))) throw new Nee("Zover ben je nog niet: deze raid is nog dicht voor jou.");
    erbij(T, pid, data.ch.naam);
    ws.serializeAttachment({ pid });
    await this.ctx.storage.put(`speler:${pid}`, { id: c.id, data });
    await this.bewaar();
    if (T.fase === "lobby") {
      this.iedereen({ type: "lobby", tafel: openbaar(T) });
      // een tweegevecht: zodra ze er allebei zijn, begint het (de uitdager is de "host")
      if (klaarVoorStart(T)) { await this.afgelopen(); await this.start(T.host); }
      return;
    }
    // terug in een lopend gevecht: alles vanaf het begin
    this.stuur(ws, { type: "start", tafel: openbaar(T), opzet: T.opzet, bron: T.bron, ik: T.ids[pid] ?? null });
    this.stuur(ws, { type: "acties", vanaf: 0, acties: T.log, tafel: openbaar(T) });
    if (T.fase === "klaar") this.stuur(ws, { type: "klaar", winnaar: T.uitkomst?.winnaar ?? null, opgegeven: T.uitkomst?.opgegeven });
  }

  async start(pid) {
    const T = this.T, saves = {};
    for (const s of T.spelers) saves[s.pid] = (await this.ctx.storage.get(`speler:${s.pid}`))?.data;
    this.g = begin(T, pid, saves, crypto.getRandomValues(new Uint32Array(1))[0]);
    await this.bewaar();
    for (const ws of this.ctx.getWebSockets()) {
      const p = ws.deserializeAttachment()?.pid; if (!p) continue;
      this.stuur(ws, { type: "start", tafel: openbaar(T), opzet: T.opzet, bron: T.bron, ik: T.ids[p] ?? null });
    }
    await this.verder(0);
  }

  async zet(pid, actie) {
    const g = this.gevecht(), vanaf = g.log.length;
    zet(this.T, g, pid, actie);
    await this.bewaar();
    await this.verder(vanaf);
  }

  // nieuwe acties naar iedereen, de klok opnieuw, en aan het eind de beloning
  async verder(vanaf) {
    const T = this.T;
    this.iedereen({ type: "acties", vanaf, acties: T.log.slice(vanaf), tafel: openbaar(T) });
    if (T.fase === "klaar") return this.einde();
    await this.ctx.storage.setAlarm(T.tot);
  }

  async einde() {
    const T = this.T;
    this.iedereen({ type: "klaar", winnaar: T.uitkomst.winnaar, opgegeven: T.uitkomst.opgegeven });
    // elke speler: het grootboek bij (en de ranglijst), met xp zoals het spel die ook
    // rekent. Wie opgaf, krijgt niets (zijn spel deed dat ook niet).
    const g = this.gevecht();
    for (const s of T.spelers) {
      const sp = await this.ctx.storage.get(`speler:${s.pid}`); if (!sp) continue;
      const sid = T.ids[s.pid], weg = T.uitkomst.opgever === s.pid;
      const extra = weg ? {} : { xp: xpVan(T.opzet, T.log, sid), strijder: g?.s?.[sid] ?? null };
      await roep(this.env, sp.id, "raidKlaar", sp.id, T.raid, uitkomstVoor(T, s.pid), extra).catch(() => {});
    }
    await this.ctx.storage.setAlarm(Date.now() + OPRUIMEN);
  }

  async alarm() {
    const T = await this.tafel(); if (!T) return;
    if (T.fase === "gevecht") {
      if (Date.now() >= (T.tot ?? 0)) {
        const g = this.gevecht(), vanaf = g.log.length;
        tijdOm(T, g);
        await this.bewaar();
        return this.verder(vanaf);
      }
      return this.ctx.storage.setAlarm(T.tot);
    }
    // lobby of klaar en lang niets gebeurd: opruimen
    for (const ws of this.ctx.getWebSockets()) try { ws.close(1000, "opgeruimd"); } catch { /* */ }
    await this.ctx.storage.deleteAll();
    this.T = null; this.g = null;
  }
}
