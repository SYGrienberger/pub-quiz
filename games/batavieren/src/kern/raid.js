// De verbinding met een raid op de server (worker/raid.js): een WebSocket per lobby.
//
//   const v = await maakRaid(id)            -> lobbycode (en dan verbind(lobby))
//   const v = verbind(lobby, { bij })      bij(m): elk bericht (lobby, start, klaar, fout); v.bij = f vervangt hem
//   v.start()                              de host begint
//   v.zet(actie)                           jouw zet ({ type, doel, zone? })
//   await v.volgende()                     de volgende actie in het gevecht (van wie dan ook, in volgorde)
//   v.weg()                                de lobby verlaten / de verbinding sluiten (in een tweegevecht: opgeven)
//
// Geeft je tegenstander in een tweegevecht op, dan komt er in plaats van een actie
// { opgegeven: naam, winnaar } uit volgende(): het gevecht is dan voorbij.
//
// Valt de verbinding weg, dan verbinden we opnieuw; de server stuurt dan de hele log en we slaan
// over wat we al hadden (vanaf).
import { api, wolk } from "./opslag.js";

export async function maakRaid(raid) {
  await wolk.upload().catch(() => {});          // de server bouwt je strijder uit je save daar
  const { lobby } = await api("raid", { methode: "POST", code: wolk.code(), data: { raid } });
  return lobby;
}

export function verbind(lobby, { bij = () => {} } = {}) {
  const V = { bij };
  let ws = null, dicht = false, poging = 0;
  const acties = [], wachters = [];
  let gehad = 0;                      // hoeveel acties van de log we al hebben
  const verder = () => { while (wachters.length && acties.length) wachters.shift()(acties.shift()); };

  function open() {
    const url = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/raid/${lobby}`;
    ws = new WebSocket(url);
    ws.onopen = () => { poging = 0; ws.send(JSON.stringify({ type: "hallo", code: wolk.code() })); };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === "acties") {
        // alleen wat nieuw is (na terugkomen stuurt de server alles opnieuw)
        for (let i = Math.max(0, gehad - m.vanaf); i < m.acties.length; i++) acties.push(m.acties[i]);
        gehad = Math.max(gehad, m.vanaf + m.acties.length);
        verder();
      }
      // de server sluit de tafel (afgewezen, opgeruimd): niet opnieuw verbinden
      if (m.type === "fout" && m.einde) dicht = true;
      if (m.type === "klaar" && m.opgegeven) { acties.push({ opgegeven: m.opgegeven, winnaar: m.winnaar }); verder(); }
      V.bij(m);
    };
    ws.onclose = () => {
      if (dicht) return;
      if (poging > 6) return V.bij({ type: "fout", tekst: "Geen verbinding met de raid.", einde: true });
      V.bij({ type: "verbinding", weg: true });
      setTimeout(open, Math.min(8000, 500 * 2 ** poging++));
    };
  }
  open();

  const stuur = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
  return Object.assign(V, {
    lobby,
    start: () => stuur({ type: "start" }),
    zet: (actie) => stuur({ type: "zet", actie }),
    volgende: () => new Promise((res) => { wachters.push(res); verder(); }),
    weg() { dicht = true; stuur({ type: "weg" }); ws?.close(); },
  });
}
