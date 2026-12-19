// "Meer": je strijder, je exportcode (verder spelen op een ander apparaat), instellingen,
// uitleg en opnieuw beginnen. Romeinse stijl: rode vaandels met gouden randen.
import { el, esc, app } from "../kern/dom.js";
import { registreer, registreerPaneel, ga } from "../kern/schermen.js";
import { save, wolk, wis, leesCode } from "../kern/opslag.js";
import { instelling, zet, tril } from "../kern/instellingen.js";
import { portret, lookSpeler } from "../kern/podium.js";
import { GEBIEDEN, ranglijstOpen } from "../data/gebieden.js";
import { PLEKKEN } from "../data/kaart.js";
import { kopbalk } from "../ui/kopbalk.js";
import { knop, lijstrij, schakelaar, icoon } from "../ui/onderdelen.js";
import { SNELTOETSEN } from "../kern/toetsen.js";
import { isApp } from "../kern/app.js";

const UITLEG = [
  ["Gebieden en kampen", "Elk gebied op de kaart heeft een eigen kamp met een smid, een kleermaakster, een restaurant (nog dicht) en training, en een verhaal van vier mensen: drie uitdagers en een baas. Versla de baas en er gaat een nieuw gebied open."],
  ["Winkels", "Klik in het kamp op een bordje om een winkel in te gaan. Elke winkel heeft een eigen verkoper. In het woud is het spul eenvoudig, in de stad koop je echte Romeinse wapens en pantser."],
  ["Wapens", "Speren raken van 2 vakken ver. Zwaarden en messen doen meer schade, maar pantser houdt snijwerk goed tegen. Knotsen doen minder schade, maar gaan door pantser heen, slopen het en slaan beter door een schild. Elk wapen heeft een kans op een kritieke treffer en op verdoven: dan slaat de ander een beurt over."],
  ["Pantser", "Een klap valt op je hoofd, romp, armen of benen. Pantser dekt een deel daarvan en houdt elke soort schade apart tegen: snijden (zwaarden, bijlen), doorboren (speren, dolken) en stomp (knotsen). IJzer is goed tegen zwaarden, een speer prikt beter door maliën, een gewatteerd wambuis vangt knotsen op. Kleding beschermt altijd een beetje. Pantser vangt een klap stevig op, maar houdt dat maar één of twee klappen vol (zwaar pantser twee); daarna ligt het eraf, tot het gevecht voorbij is. Knotsen, hamers en bijlen slaan het in één keer stuk. Je kiest zelf waar je op mikt: het hoofd is lastiger te raken maar doet meer pijn, zeker als de helm eraf is. Klik in het kamp op Strijder voor al je getallen."],
  ["Uitrusting", "Alles wat je koopt is een eigen exemplaar, met zijn eigen kleur. Je kunt hetzelfde vaker kopen en spullen verkopen voor ongeveer een derde. Met de kist in het kamp zie je al je spullen en trek je ze aan of uit."],
  ["Vrij spel", "Na je eerste overwinning in een gebied kun je daar eindeloos vrij vechten, tegen steeds andere tegenstanders. Ze zijn ongeveer zo sterk als de baas van het vorige gebied en worden met elke overwinning iets sterker. Goed om geld te verdienen en te trainen."],
  ["Lopen en rennen", "Met de pijlen loop je een vak naar voren of achteren. Met de dubbele pijlen ren je tot 3 vakken in één beurt, maar dat kost meer uithouding. Een speer (framea) raakt van 2 vakken ver, een zwaard of vuist alleen van dichtbij. In grotere arena's is de baan langer."],
  ["Schoppen", "Sta je vlak bij de ander, dan trap je hem 2 vakken weg (1 als hij verdedigt). Handig met een speer: dan heb je weer afstand. Tegen de muur doet het extra pijn."],
  ["Aanvallen", "Snel kost weinig uithouding en raakt vaak. Zwaar doet veel schade, maar mist vaker. Elke aanval kost bliksems (uithouding)."],
  ["Overig", "Verdedigen blokt de volgende klap en geeft wat uithouding terug. Rusten geeft veel uithouding. Uitdagen maakt het publiek wild."],
  ["Het publiek", "Hoe meer het publiek van je houdt, hoe vaker je kritiek raakt en hoe meer sestertii je na afloop krijgt."],
  ["Toetsen", "Alles kan ook met het toetsenbord: zie Sneltoetsen hierboven, of druk ergens in het spel op ?."],
];

// Als los scherm (vanaf titel en kamp) of als venster over het spel heen (vanuit het menu ☰).
// naar: "toetsen" = meteen bij de sneltoetsen (de toets ?)
registreer("meer", (terug = "titel", naar = null) => { app().replaceChildren(maakMeer({ terug: () => ga(save?.ch || terug === "titel" ? terug : "titel"), naar })); });
registreerPaneel("meer", ({ sluit }, naar = null) => maakMeer({ terug: sluit, venster: true, naar }));

// Het overzicht van de sneltoetsen (kern/toetsen.js). Op een computer staat het open; op een
// telefoon of tablet klapt het open (met een toetsenbord werken ze daar ook).
function toetsenBlok(open) {
  const lijst = el("div", { className: `toetsenlijst${open ? "" : " verborgen"}` }, ...SNELTOETSEN.map(([groep, rijen]) =>
    el("div", { className: "toetsgroep" }, el("b", { textContent: groep }),
      ...rijen.map(([t, wat]) => el("div", { className: "toetsrij" }, el("span", { className: "toetsen" }, ...t.split(" ").map((k) => el("kbd", { textContent: k }))), el("span", { textContent: wat }))))));
  return el("section", { className: "romeins sneltoetsen" }, el("h2", { textContent: "SNELTOETSEN" }),
    el("p", { className: "toetsuitleg", textContent: isApp
      ? "Met een toetsenbord kan alles in het spel ook met toetsen."
      : "Alles in het spel kan met het toetsenbord. Het kleine teken in de hoek van een knop is zijn toets. Druk overal op ? om dit overzicht te openen." }),
    open ? null : lijstrij({ voor: icoon("rol", 2), tekst: "Alle sneltoetsen", sub: "Lopen, vechten, winkelen, kaart …", na: "›", klas: "meerrij", onclick: () => lijst.classList.toggle("verborgen") }),
    lijst);
}

function maakMeer({ terug, venster = false, naar = null }) {
  const pagina = el("div", { className: "meer" });
  const kop = el("div", { className: "meerkop" },
    knop("Terug", terug, { icoon: "terug", klas: "terugknop", toets: "backspace" }),
    el("div", { className: "vaandelkop", textContent: "MEER" }));
  pagina.append(...[venster ? null : kopbalk({ terug, titel: "MEER" }), kop].filter(Boolean));
  const blok = (titel, ...k) => el("section", { className: "romeins" }, titel ? el("h2", { textContent: titel }) : null, ...k);
  const rij = (ic, tekst, sub, actie) => lijstrij({ voor: icoon(ic, 2), tekst, sub, na: "›", onclick: actie, klas: "meerrij" });

  // ---- je strijder
  if (save?.ch) {
    const gezicht = el("canvas", { className: "portret" });
    portret(gezicht, lookSpeler(), 20);
    const gebieden = GEBIEDEN.filter((g) => !g.later && g.open(save)).map((g) => PLEKKEN[g.id].naam).join(", ");
    pagina.append(blok(null, el("div", { className: "strijder" },
      el("div", { className: "medaillon" }, gezicht),
      el("div", {}, el("b", { textContent: save.ch.naam }),
        el("div", { innerHTML: `<span class="goud">${save.goud}</span> sestertii · ${save.winst} gewonnen · ${save.verlies} verloren` }),
        el("small", { textContent: `Gebieden: ${gebieden}` }))),
      venster ? null : rij("gezicht", "Uiterlijk aanpassen", "Naam, lichaam, haar en baard", () => ga("maker"))));
  }

  // ---- sneltoetsen: op een computer meteen in beeld
  const toetsen = toetsenBlok(!isApp || naar === "toetsen");
  pagina.append(toetsen);
  if (naar === "toetsen") requestAnimationFrame(() => toetsen.scrollIntoView({ block: "start" }));

  // ---- exportcode
  const codeVak = el("div", { className: "code" }), melding = el("div", { className: "melding" });
  const meld = (t, fout = false) => { melding.textContent = t; melding.classList.toggle("fout", fout); };
  const toonCode = () => {
    const c = wolk.code();
    if (c) codeVak.replaceChildren(el("code", { textContent: c }), knop("Kopiëren", async () => { try { await navigator.clipboard.writeText(c); meld("Gekopieerd! Bewaar hem goed."); } catch { meld("Selecteer de code en kopieer hem zelf."); } }, { hoofd: true, icoon: "kopie", toets: "c" }));
    else if (save?.ch) codeVak.replaceChildren(knop("Maak mijn code", async (e) => { const b = e.currentTarget; b.disabled = true; try { await wolk.maakCode(); toonCode(); meld("Je voortgang wordt nu ook online bewaard."); } catch { b.disabled = false; meld("Geen verbinding. Probeer het later nog eens.", true); } }, { hoofd: true }));
    else codeVak.replaceChildren(el("p", { textContent: "Begin eerst een verhaal; daarna krijg je hier je code." }));
  };
  toonCode();
  const invoer = el("input", { className: "codeinvoer", placeholder: "Plak hier je code", spellcheck: false, autocomplete: "off" });
  const invoeren = el("div", { className: "invoeren verborgen" }, invoer, knop("Laden", async (e) => {
    const b = e.currentTarget;
    if (!leesCode(invoer.value)) return meld("Dat is geen geldige code.", true);
    if (save?.ch && !confirm(`Je huidige strijder (${save.ch.naam}) wordt vervangen. Doorgaan?`)) return;
    b.disabled = true;
    try { const s = await wolk.importeer(invoer.value); meld(`Welkom terug, ${s.ch.naam}!`); setTimeout(() => ga("kamp"), 700); }
    catch (err) { b.disabled = false; meld(err.message, true); }
  }, { hoofd: true }));
  pagina.append(blok("EXPORTCODE",
    el("p", { textContent: "Je voortgang staat op dit apparaat en online. Met deze code speel je verder op een ander apparaat." }),
    codeVak,
    el("button", { className: "link", textContent: "Code van een ander apparaat invoeren", onclick: () => { invoeren.classList.toggle("verborgen"); invoer.focus(); } }),
    invoeren, melding));

  // ---- instellingen
  const schakel = (k, ic, tekst, sub) => lijstrij({ voor: icoon(ic, 2), tekst, sub, klas: "meerrij",
    na: schakelaar(() => instelling(k), (v) => { zet(k, v); if (k === "trillen") tril(40); if (k === "ranglijst") wolk.later(); }) });
  pagina.append(blok("INSTELLINGEN",
    schakel("geluid", "geluid", "Geluid", "Klappen, publiek en sfeer"),
    schakel("stemmen", "roep", "Stemmen", "De verteller en de personages"),
    schakel("trillen", "tril", "Trillen", "Als je geraakt wordt (telefoon)"),
    ranglijstOpen(save) ? schakel("ranglijst", "lauwer", "Op de ranglijst", "Anderen zien je naam, je strijder en je overwinningen") : null));

  // ---- uitleg en opnieuw beginnen
  const uitleg = el("div", { className: "uitleg verborgen", innerHTML: UITLEG.map(([t, u]) => `<p><b>${esc(t)}</b>${esc(u)}</p>`).join("") });
  pagina.append(blok("SPEL",
    rij("rol", "Uitleg", "Hoe werkt een gevecht?", () => uitleg.classList.toggle("verborgen")), uitleg,
    save?.ch ? rij("vuur", "Opnieuw beginnen", "Nieuwe strijder op dit apparaat", () => {
      if (!confirm("Weet je het zeker? Je strijder op dit apparaat verdwijnt. Heb je je exportcode bewaard, dan kun je hem later nog terughalen.")) return;
      wis(); ga("titel");
    }) : null));

  return pagina;
}
