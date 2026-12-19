// Een gevecht, in welk gebied dan ook. Het gebied (data/gebied/<id>.js) bepaalt de tegenstander,
// de achtergrond, de stijl van de HUD, de opening (intro) en wat er na afloop gebeurt (uitslag).
// Die krijgen een ctx mee met alles wat ze nodig hebben: zie ctx onderaan.
//
// Het scherm volgt de motor (spel/strijd.js): elke strijder heeft een id (g.s[id]) en een figuur
// (F[id]); wie aan de beurt is, kiest via de knoppen (besturing "speler") of de AI (spel/ai.js).
// Animaties werken per gebeurtenis met wie en doel, dus ook voor meer strijders per team. Jij bent
// "a"; staan er meer vijanden, dan kies je je doelwit door erop te tikken (of met Tab).
import { el, esc, wait, tween, ease, rnd, app } from "../kern/dom.js";
import { registreer, hier, ga, bijVertrek } from "../kern/schermen.js";
import { save, bewaar } from "../kern/opslag.js";
import { tril } from "../kern/instellingen.js";
import { isApp } from "../kern/app.js";
import { podium, figuur, startLoop, naarPose, loop_, lookVan, lookSpeler, lookTegen, portret, knoppenOnder, wisselLook, GROND } from "../kern/podium.js";
import { verteller } from "../kern/verteller.js";
import { POSES, blendPose } from "../spel/figuur.js";
import { BAAN, AANVALLEN, ZONES } from "../spel/regels.js";
import { VAARDIGHEDEN } from "../spel/vaardigheden.js";
import { bouwOpzet, uitkomstVan, geefOp } from "../data/gevechten.js";
import { scheidsrechter } from "../kern/scheidsrechter.js";
import { maakGevecht, doe, opties, aanZet, vijanden, doelVan, richting } from "../spel/strijd.js";
import { kiesActie, voornemenTekst } from "../spel/ai.js";
import { heelAan } from "../spel/winkel.js";
import { neemOver } from "../kern/handel.js";
import { xpVan, geefXp, SKILLS } from "../spel/skills.js";
import { GEBIED } from "../data/gebieden.js";
import { modusVan } from "../data/modi/index.js";
import { maakHud, vaardigheden } from "../ui/hud.js";
import { maakPult, samen } from "../ui/pult.js";
import * as S from "../kern/geluid.js";
import { metToets } from "../kern/toetsen.js";

// vak → x op het podium; elke strijder staat een stukje terug in zijn vak, zodat ze elkaar niet
// overlappen. team: "a" of "b"; grootte: een groot monster staat midden in zijn vakken.
const vakX = (v, team = "a", grootte = 1) => 64 + (v + (grootte - 1) / 2) * 64 + (team === "a" ? -14 : 14);
const ROEP = ["Kom maar op!", "Voor de Bataven!", "Is dat alles, Romein?", "Hoor ze juichen!", "Noviomagus kijkt mee!"];
// 20 verschillende kreten als jij geraakt wordt (public/audio/auw/1..20.mp3), nooit twee keer dezelfde achter elkaar
const AUW = 20;
let vorigeAuw = 0;
const auw = () => { let i; do i = 1 + rnd(AUW); while (i === vorigeAuw); vorigeAuw = i; return `auw/${i}`; };
const TOETSEN = { q: "renterug", e: "renvooruit", f: "schop", a: "terug", arrowleft: "terug", d: "vooruit", arrowright: "vooruit", 1: "snel", 2: "normaal", 3: "zwaar", s: "verdedig", w: "uitdagen", r: "rust" };

// vooraf (alleen bij een raid): { opzet, bron, ik, verbinding } van de raid-server. Dan komen alle
// zetten (ook die van jezelf en de computer) in volgorde over de verbinding binnen.
// De opzet van een raid zoals de server hem stuurt, voor dit scherm: jij bestuurt je eigen strijder,
// alle anderen (spelers en computer) komen via de verbinding ("afstand").
function alsRaid({ opzet, bron, ik }) {
  return { bron, opzet: { ...opzet, strijders: opzet.strijders.map((x) => ({ ...x, besturing: x.id === ik ? "speler" : "afstand" })) } };
}

registreer("gevecht", async (gebiedId, n, vooraf = null) => {
  const actief = hier();
  n ??= GEBIED[gebiedId].volgende(save) ?? 0;
  // G: het gebied, of een spelmodus eroverheen (missie, overleven: data/modi/)
  const G = modusVan(GEBIED[gebiedId], n);
  const echt = G.echtPubliek;
  save.plek = gebiedId;
  // wie er vechten en waar (data/gevechten.js). Is er verbinding, dan deelt de server het gevecht
  // uit (kern/scheidsrechter.js) en speelt hij het na afloop na; anders zetten we het zelf op, met
  // precies dezelfde code. bron[id]: de tegenstander-data van een strijder (voor zijn uiterlijk).
  const lokaal = vooraf ? null : bouwOpzet(save, gebiedId, n), aan = lokaal?.aan ?? heelAan(save);
  const scheids = vooraf ? null : await scheidsrechter.start(gebiedId, n);
  if (!actief()) return;
  const { opzet, bron } = vooraf ? alsRaid(vooraf) : scheids ?? lokaal;
  // wie jij bent (in een tweegevecht kan dat ook rechts zijn: "b") en wie je tegenstanders zijn
  const IK = vooraf?.ik ?? "a", mijnTeam = opzet.strijders.find((x) => x.id === IK)?.team ?? "a";
  const tegenIds = opzet.strijders.filter((x) => x.team !== mijnTeam).map((x) => x.id);
  const T = bron[tegenIds[0]] ?? bron.b, ploeg = { vijanden: tegenIds.map((id) => bron[id]).filter(Boolean) };
  // de baan: standaard 9 vakken (precies het beeld), grotere arena's meer (dan zoomt de camera uit)
  const baan = opzet.baan ?? BAAN;
  const BREED_W = 64 * (baan + 1);                    // breedte van de wereld in podiumpixels
  const g = maakGevecht(opzet);
  const ik = g.s[IK];
  // twee bondgenoten mogen op hetzelfde vak staan: de latere schuift dan een stukje naar achteren
  // (alleen in beeld; de motor rekent gewoon met het vak)
  const plek = (id, v = g.s[id].x) => {
    const ik_ = g.s[id], voor = Object.keys(g.s).filter((j) => j !== id && g.s[j].team === ik_.team && g.s[j].hp > 0 && g.s[j].x === v);
    const rang = voor.filter((j) => Object.keys(g.s).indexOf(j) < Object.keys(g.s).indexOf(id)).length;
    return vakX(v, ik_.team, ik_.grootte) + rang * 48 * (ik_.team === "a" ? -1 : 1);
  };
  const onder = knoppenOnder();
  // menu (☰): opgeven telt als verlies en brengt je terug naar het kamp (niet in de proloog)
  const opgeven = () => {
    // een raid verlaat je alleen (je strijder blijft staan en verdedigt; de uitslag telt gewoon)
    // (een tweegevecht: weglopen is opgeven, dat telt als verlies)
    if (vooraf) { vooraf.verbinding.weg(); G.opgeven?.(save); return ga("kamp", gebiedId); }
    geefOp(save, gebiedId, n); bewaar();
    scheidsrechter.klaar(scheids?.id, g.log, { opgegeven: true }).then((r) => neemOver(r?.boek));
    ga("kamp", gebiedId); };
  const { wrap, stage, onder: balk, scherm, zicht } = podium(G.bg(n), { onder, ui: false, smal: 480,
    balk: { titel: G.titel?.(save, n, T) ?? (T.baas ? (G.baasTitel ?? "DE BAAS") : n === "vrij" ? "VRIJ SPEL" : `GEVECHT ${n + 1}`), sub: `tegen ${ploeg.vijanden.map((v) => v.naam).join(" en ")}` }, menu: () => [save.verhaal === "klaar" && !g.klaar ? ["🏳 Opgeven", opgeven, true] : null] });
  wrap.classList.add(`thema-${G.thema}`);
  // de wereld (achtergrond + figuren + vonken) hangt onder een camera
  const wereld = el("div", { className: "wereld" }); wereld.style.width = `${BREED_W}px`;
  const bg = stage.querySelector("img.bg"), k = BREED_W / 640;
  Object.assign(bg.style, { inset: "auto", left: "0px", top: `${GROND - GROND * k}px`, width: `${BREED_W}px`, height: `${360 * k}px` });
  wereld.append(bg); stage.prepend(wereld);
  // een figuur per strijder; team a komt van links, team b van rechts het beeld in
  const F = {};
  for (const x of Object.values(g.s)) F[x.id] = figuur(wereld, x.id === IK ? (T.naakt ? lookVan(save.ch, {}) : lookSpeler()) : lookTegen(bron[x.id]), x.team === "a" ? -60 : BREED_W + 60, x.team === "a" ? 62 : -62);
  // hoe een strijder er nu bij staat: afgevallen stukken weg, gehavende stukken gedeukt
  const weg = Object.fromEntries(Object.keys(F).map((id) => [id, []]));
  // jij: per exemplaar (ref), de rest: per look-id
  const schade = (id) => (sleutel) => { const st = g.s[id].stukken.find((p) => (id === IK ? p.ref : p.id) === sleutel && !p.vast); return st ? 1 - st.over / st.houdt : 0; };
  const lookNu = (id) => {
    if (id === IK) return T.naakt ? lookVan(save.ch, {}) : lookSpeler(save, { ...aan, ...Object.fromEntries(weg[id].map((p) => [p, `geen-${p}`])) }, schade(id));
    const l = lookTegen(bron[id]); for (const p of weg[id]) delete l[p];
    for (const [slot, v] of Object.entries(l)) if (v?.id && slot !== "ch") { const k = schade(id)(v.id); if (k > 0) l[slot] = { ...v, schade: k }; }
    return l;
  };
  const figs = Object.values(F);
  // je doelwit: wie je aanvalt of schopt (standaard de dichtstbijzijnde vijand)
  let doel = doelVan(g, ik)?.id;
  const pijl = el("div", { className: "doelpijl", textContent: "▼" });
  wereld.append(pijl);
  // wat een tegenstander van plan is (spel/ai.js: plan), boven zijn hoofd als jij aan de beurt bent
  const voornemens = {};
  let toonPlannen = false;
  for (const x of Object.values(g.s)) if (x.team !== ik.team) { voornemens[x.id] = el("div", { className: "voornemen" }); voornemens[x.id].style.display = "none"; wereld.append(voornemens[x.id]); }
  const cam = { s: 640 / BREED_W, x: BREED_W / 2 };
  // de camera houdt alle strijders in beeld en zoomt in als ze dichtbij staan. Staand op een
  // telefoon is het beeld smaller (zicht() < 640): dan zie je ze groter (en staan ze aan het begin
  // net niet helemaal in beeld).
  function camera() {
    const Z = zicht(), sMin = 640 / BREED_W,   // nooit verder uit dan de achtergrond hoog is
    xs = Object.values(F).map((f) => Math.max(0, Math.min(BREED_W, f.x))), xa = Math.min(...xs), xb = Math.max(...xs);
    const doelS = Math.max(sMin, Math.min(Z < 640 ? 1.15 : 1, (Z - 80) / (Math.abs(xb - xa) + 230)));
    cam.s += (doelS - cam.s) * 0.06;
    const half = Z / 2 / cam.s;
    cam.x += (Math.max(half, Math.min(BREED_W - half, (xa + xb) / 2)) - cam.x) * 0.08;
    const x = Math.max(half, Math.min(BREED_W - half, cam.x));
    wereld.style.transform = `translate(${Z / 2 - x * cam.s}px, ${GROND - GROND * cam.s}px) scale(${cam.s})`;
    // de pijl boven je doelwit (alleen als er iets te kiezen is)
    const d = F[doel], toon = !!d && vijanden(g, ik).length > 1;
    pijl.style.display = toon ? "" : "none";
    if (toon) { pijl.style.left = `${d.x - 6}px`; pijl.style.top = `${GROND - 250}px`; }
    for (const [id, v] of Object.entries(voornemens)) {
      const x = g.s[id], t = toonPlannen && x.hp > 0 ? voornemenTekst(x.plan) : null;
      v.style.display = t ? "" : "none"; if (!t) continue;
      if (v.textContent !== t) { v.textContent = t; v.classList.toggle("dreig", ["zwaar", "schop"].includes(x.plan.toon) || !!VAARDIGHEDEN[x.plan.toon]); }
      v.style.left = `${F[id].x}px`; v.style.top = `${GROND - (x.grootte > 1 ? 300 : 222) - (toon && id === doel ? 30 : 0)}px`;
    }
  }
  startLoop(() => figs, camera);
  const V = verteller(stage, scherm);
  S.sfeer(G.sfeer);
  S.vooraf(["zwaai", "vuist", "snee", "blok", ...Array.from({ length: AUW }, (_, i) => `auw/${i + 1}`), "grom", "ko", "ritsel", "juich", "boe", "ooh", "winst", "verlies"]);

  // HUD (ui/hud.js): op een computer staan de knoppen in de balk onder het beeld
  let wachten = null;
  // staand op een telefoon staat alles onder het beeld (ui/pult.js); CSS laat de juiste zien
  // waar je op mikt (spel/regels.js: ZONES); de rij bovenin de aanvallen zet hem (kies({ mik }))
  let mik = "romp";
  const kies = (a) => { if (a?.mik) { mik = a.mik; if (wachten) knoppen(true); return; } wachten?.(a); };
  const H = samen(maakHud(stage, { thema: G.thema, publiekNaam: G.publiek, kies, knoplaag: balk }), maakPult(scherm, { thema: G.thema, publiekNaam: G.publiek, kies }));
  const ticker = el("div", { className: "ticker" }), banner = el("div", { className: "banner" }), groot = el("div", { className: "groot" });
  const menu = el("div", { className: "stagemenu" }), overslaan = metToets(el("button", { className: "overslaan", textContent: "Overslaan ⏭", onclick: () => V.slaOver() }), "o");
  stage.append(ticker, banner, groot, menu);
  // de HUD toont jou (a) en je doelwit (b)
  let portretVan = null;
  const hudBij = () => {
    if (!g.s[doel] || g.s[doel].hp <= 0) doel = doelVan(g, ik)?.id ?? doel;
    if (portretVan !== doel) { portretVan = doel; for (const c of H.portretten("b")) portret(c, F[doel].look, -28); }
    H.bij({ a: ik, b: g.s[doel], publiek: g.publiek });
  };
  for (const c of H.portretten("a")) portret(c, F[IK].look, 28);
  let tickerT;
  const roep = (tekst) => { ticker.textContent = tekst; ticker.classList.add("aan"); clearTimeout(tickerT); tickerT = setTimeout(() => ticker.classList.remove("aan"), 1800); };
  const fx = (x, y, tekst, kleur) => { const e = el("div", { className: `fx ${kleur}`, textContent: tekst }); e.style.left = `${x}px`; e.style.top = `${y}px`; wereld.append(e); setTimeout(() => e.remove(), 950); };
  function vonken(x, y, kleuren, aantal = 10, kracht = 1) {
    for (let i = 0; i < aantal; i++) {
      const v = el("div", { className: "vonk" }); v.style.background = kleuren[i % kleuren.length]; wereld.append(v);
      const a = Math.random() * Math.PI * 2, s = (20 + Math.random() * 30) * kracht;
      tween(380 + Math.random() * 200, (t) => { v.style.left = `${x + Math.cos(a) * s * t}px`; v.style.top = `${y + Math.sin(a) * s * t + 30 * t * t}px`; v.style.opacity = 1 - t; }).then(() => v.remove());
    }
  }
  function confetti(aantal) {
    const kleuren = G.thema === "hout" ? ["#5f8f3a", "#8ab04a", "#a8742a", "#c9a040"] : ["#e8b830", "#e4dcc6", "#b8323a", "#5fbf5a"];
    for (let i = 0; i < aantal; i++) {
      const v = el("div", { className: "vonk" }); v.style.background = kleuren[i % 4]; stage.append(v);
      const x = 30 + Math.random() * 580, y0 = 40 + Math.random() * 40, dx = (Math.random() - 0.5) * 30;
      tween(1200 + Math.random() * 800, (t) => { v.style.left = `${x + dx * t + Math.sin(t * 9 + i) * 4}px`; v.style.top = `${y0 + t * 190}px`; v.style.opacity = t > 0.8 ? (1 - t) * 5 : 1; }).then(() => v.remove());
    }
  }
  const schud = () => { stage.classList.remove("schud"); void stage.offsetWidth; stage.classList.add("schud"); };
  const rustPose = (id) => (g.s[id].verdedigt ? "verdedig" : g.s[id].sta < g.s[id].maxSta * 0.2 ? "uitpuffen" : "staan");
  // ben ik dat (geluid en trillen als jij geraakt wordt)?
  const benIk = (id) => g.s[id]?.besturing === "speler";

  // knoppen en toetsen
  app().replaceChildren(wrap);
  const knoppen = (aan) => H.knoppen(aan, { ...opties(g, IK, doel, mik), mik });
  const zoneBij = (a) => (AANVALLEN[a] || VAARDIGHEDEN[a] ? { zone: mik } : {});
  // een ander doelwit: tikken op een vijand, of Tab
  const kiesDoel = (id) => { if (!wachten || g.s[id]?.team === ik.team || !(g.s[id]?.hp > 0)) return; doel = id; hudBij(); knoppen(true); };
  for (const [id, f] of Object.entries(F)) f.canvas.addEventListener("pointerdown", () => kiesDoel(id));
  const opToets = (e) => {
    if (e.key.toLowerCase() === "z" && wachten) { const z = Object.keys(ZONES); kies({ mik: z[(z.indexOf(mik) + 1) % z.length] }); return; }
    if (e.key === "Tab" && wachten) { const v = vijanden(g, ik); if (v.length > 1) { e.preventDefault(); kiesDoel(v[(v.findIndex((x) => x.id === doel) + 1) % v.length].id); } return; }
    // 4, 5, 6 …: je vaardigheden, in de volgorde van de knoppen
    const o = opties(g, IK, doel), v = /^[4-9]$/.test(e.key) ? vaardigheden(o)[+e.key - 4]?.[0] : null;
    // de pijltjes in de richting van het scherm (sta je rechts, dan is links vooruit)
    const pijl_ = ik.team === "b" && { arrowleft: "vooruit", arrowright: "terug" }[e.key.toLowerCase()];
    const a = v ?? (pijl_ || TOETSEN[e.key.toLowerCase()]); if (a && wachten && o[a]?.mag) { e.preventDefault(); wachten(a); }
  };
  addEventListener("keydown", opToets);
  bijVertrek(() => removeEventListener("keydown", opToets));
  const kiesSpeler = () => new Promise((res) => { knoppen(true); wachten = (a) => { wachten = null; knoppen(false); res(a); }; });

  // ---- het verloop (alleen op de computer): wat er precies gebeurde, in woorden. Klik = in- of uitklappen.
  const verloop = isApp ? null : el("div", { className: "verloop" + (localStorage.getItem("batavieren-verloop") === "dicht" ? " dicht" : ""), title: "Wat er gebeurde (klik om in of uit te klappen)" },
    el("b", { textContent: "VERLOOP" }), el("ol"));
  if (verloop) {
    verloop.onclick = () => { verloop.classList.toggle("dicht"); localStorage.setItem("batavieren-verloop", verloop.classList.contains("dicht") ? "dicht" : "open"); };
    stage.append(verloop);
  }
  const naamVan = (id) => esc(g.s[id]?.naam ?? "?");   // namen van andere spelers: altijd escapen (innerHTML)
  function regelVan(e) {
    const A = naamVan(e.wie), B = naamVan(e.doel), zone = e.zone ? ` (${e.zone})` : "";
    switch (e.type) {
      case "aanval": return e.raak ? `${A} ${{ schampt: "schampt", voltreffer: "treft vol" }[e.graad] ?? "raakt"} ${B}${zone}: <b>-${e.schade}</b>${e.graad === "voltreffer" ? " voltreffer!" : ""}${e.crit ? " kritiek!" : ""}${e.combo ? " · combo" : ""}${e.open ? " · open" : ""}${e.geblokt ? " · geblokt" : ""}` : `${A} mist ${B}${e.focus ? ` · woede ${e.focus}` : ""}`;
      case "schop": return e.raak ? `${A} schopt ${B}: <b>-${e.schade}</b>${e.muur ? " · tegen de muur" : ""}` : `${A} schopt mis${e.focus ? ` · woede ${e.focus}` : ""}`;
      case "tegenaanval": return `<b>${A} slaat terug!</b>`;
      case "vaardigheid": return `${A}: <i>${esc(e.naam)}</i>`;
      case "lopen": { const n = Math.abs(e.naar - e.van); return n ? `${A} ${e.ren ? "rent" : "loopt"} ${n} ${n === 1 ? "vak" : "vakken"}` : null; }
      case "verdedig": return `${A} verdedigt`;
      case "rust": return `${A} rust: +${e.erbij} uithouding`;
      case "uitdagen": return `${A} zweept het publiek op`;
      case "herstel": return e.adem ? `${A} werd niet geraakt en komt op adem: +${e.sta} uithouding` : `${A} komt op adem: ${[e.hp && `+${e.hp} leven`, e.sta && `+${e.sta} uithouding`].filter(Boolean).join(", ")}`;
      case "moe": return e.schade ? `${A} verliest ${e.schade} uithouding` : null;
      case "verdoofd": return `${A} is verdoofd`;
      case "suf": return `${A} slaat een beurt over`;
      case "pantserweg": return `${A}: ${esc(e.naam)} is kapot`;
      case "fase": return `${A}: <i>${esc(e.naam)}</i>`;
      case "ko": return `<b>${A} gaat neer!</b>`;
      default: return null;
    }
  }
  function schrijf(e) {
    const t = verloop && regelVan(e); if (!t) return;
    const lijst = verloop.querySelector("ol"), team = g.s[e.wie]?.team === ik.team ? "wij" : "zij";
    lijst.append(el("li", { className: team, innerHTML: t }));
    while (lijst.children.length > 7) lijst.firstChild.remove();
  }

  // ---- animaties per gebeurtenis (zie spel/regels.js: doe)
  async function speel(ev) {
    for (const e of ev) {
      if (!actief()) return;
      schrijf(e);
      if (e.type === "lopen") {
        const f = F[e.wie], vakken = Math.abs(e.naar - e.van);
        if (e.ren) { S.speel("zwaai", { vol: 0.3, toon: 0.7 }); vonken(f.x, GROND - 4, ["#c9a77a", "#a8875a"], 6, 0.6); }
        await loop_(f, plek(e.wie, e.naar), e.ren ? 150 + vakken * 170 : 380 * Math.max(1, vakken)); f.x = plek(e.wie, e.naar);
      }
      else if (e.type === "schop") await schop(e);
      else if (e.type === "aanval") await aanval(e);
      else if (e.type === "verdedig") { const f = F[e.wie]; await naarPose(f, "verdedig", 240); vonken(f.x + Math.sign(f.yaw) * 24, GROND - 110, ["#fff", "#e8e8f0"], 5, 0.4); fx(f.x, GROND - 175, "VERDEDIGT", "grijs"); }
      else if (e.type === "uitdagen") {
        const f = F[e.wie]; fx(f.x, GROND - 190, `"${ROEP[rnd(ROEP.length)]}"`, "geel");
        S.speel(echt ? "ooh" : "ritsel", { vol: echt ? 0.6 : 0.5 });
        await naarPose(f, Math.random() < 0.5 ? "juich" : "borst", 260);
        for (let i = 0; i < 2; i++) { await tween(160, (t) => { f.dy = Math.sin(t * Math.PI) * 0.07; }); }
        await wait(200); await naarPose(f, rustPose(e.wie), 260);
      }
      else if (e.type === "rust") { const f = F[e.wie]; await naarPose(f, "uitpuffen", 300); fx(f.x, GROND - 170, `+${e.erbij} ⚡`, "groen"); await wait(350); await naarPose(f, rustPose(e.wie), 300); }
      else if (e.type === "publiek") { publiekGeluid(e); roep(G.publiekTekst?.() ?? e.tekst); if (Math.abs(e.delta) >= 10 || e.tekst.includes("Kritieke")) confetti(Math.min(60, 10 + Math.abs(e.delta) * 2)); }
      else if (e.type === "ko") await ko(e);
      else if (e.type === "vaardigheid") { const f = F[e.wie]; fx(f.x, GROND - 230, `${e.naam.toUpperCase()}!`, "geel"); vonken(f.x, GROND - 120, ["#ffd84a", "#fff"], 10, 0.8); await naarPose(f, "borst", 200); }
      else if (e.type === "fase") await fase(e);
      else if (e.type === "duw") await duw(e);
      else if (e.type === "herstel") { const f = F[e.wie]; await naarPose(f, "uitpuffen", 260); if (e.sta) fx(f.x, GROND - 170, `+${e.sta} ⚡`, "groen"); if (e.hp) fx(f.x, GROND - 195, `+${e.hp} ♥`, "groen"); vonken(f.x, GROND - 110, ["#bfe8ff", "#fff"], 8, 0.5); await wait(350); await naarPose(f, rustPose(e.wie), 300); }
      else if (e.type === "moe") { const f = F[e.wie]; fx(f.x, GROND - 190, `-${e.schade} ⚡`, "grijs"); await naarPose(f, "uitpuffen", 200); await naarPose(f, rustPose(e.wie), 200); }
      else if (e.type === "pantserweg") await pantserWeg(e);
      else if (e.type === "tegenaanval") { const f = F[e.wie]; fx(f.x, GROND - 230, "TEGENAANVAL!", "geel"); vonken(f.x, GROND - 120, ["#fff", "#ffd84a"], 8, 0.6); S.speel("blok", { vol: 0.7, toon: 1.3 }); await wait(200); }
      else if (e.type === "verdoofd") { const f = F[e.wie]; fx(f.x, GROND - 215, "VERDOOFD!", "geel"); sterretjes(f); await wait(250); }
      else if (e.type === "suf") { const f = F[e.wie]; sterretjes(f); fx(f.x, GROND - 190, "SLAAT EEN BEURT OVER", "grijs"); await tween(700, (t) => { f.pose = blendPose(POSES.staan, POSES.uitpuffen, Math.sin(t * Math.PI)); f.dy = 0; }); await naarPose(f, rustPose(e.wie), 200); }
      hudBij();
    }
  }
  function publiekGeluid(e) {
    if (!echt) { if (Math.random() < 0.5) S.speel("ritsel", { vol: 0.45 }); return; }
    const sterk = Math.min(1, 0.35 + Math.abs(e.delta) / 25);
    if (e.tekst.includes("Kritieke") || e.delta > 0) S.speel("juich", { vol: sterk });
    else if (e.delta < 0) S.speel(Math.random() < 0.5 ? "boe" : "ooh", { vol: sterk * 0.8 });
  }
  async function aanval(e) {
    const f = F[e.wie], d = F[e.doel], dir = richting(g.s[e.wie]);
    const snel = { snel: 0.6, normaal: 1, zwaar: 1.6, vuur: 1.3 }[e.soort] ?? 1;
    if (e.soort === "vuur") return vuur(e);
    const [aan, slag] = e.soort === "schop" ? [rustPose(e.wie), "schop"] : e.wapen === "slag" ? ["klap", "slag"] : ["stoot_aan", "stoot"];
    f.canvas.style.zIndex = 3; d.canvas.style.zIndex = 2;
    const x0 = f.x;
    await naarPose(f, aan, 230 * snel);
    if (e.soort === "zwaar") await wait(120);
    S.speel("zwaai", { vol: 0.5, toon: 1.25 / snel ** 0.4 });
    const lunge = 26 + (e.soort === "zwaar" ? 10 : 0);
    await tween(110 * Math.sqrt(snel), (t) => { f.pose = blendPose(POSES[aan], POSES[slag], ease(t)); f.x = x0 + dir * lunge * t; });
    const hx = d.x - dir * 14, hy = GROND - 120;
    if (e.raak && !e.geblokt) {
      d.flits = 1; tween(260, (t) => { d.flits = 1 - t; });
      const vuist = g.s[e.wie].wapen === "geen";
      const schampt = e.graad === "schampt", vol = e.graad === "voltreffer";
      S.speel(vuist ? "vuist" : "snee", { vol: e.crit || vol || e.soort === "zwaar" ? 1 : schampt ? 0.55 : 0.8, toon: schampt ? 1.2 : e.soort === "zwaar" ? 0.85 : 1 });
      // auw als jij geraakt wordt, een grom als de tegenstander geraakt wordt
      wait(90).then(() => S.speel(benIk(e.doel) ? auw() : "grom", { vol: 0.9, toon: benIk(e.doel) ? 1 : 0.9 + Math.random() * 0.25 }));
      if (benIk(e.doel)) tril(e.crit || vol || e.soort === "zwaar" ? 120 : schampt ? 30 : 60);
      fx(d.x, GROND - 185, `-${e.schade}`, e.crit || vol ? "geel" : "rood");
      if (e.crit) fx(d.x, GROND - 215, "KRITIEK!", "geel");
      if (e.combo) fx(f.x, GROND - 230, "COMBO!", "geel");
      if (vol) fx(d.x, GROND - (e.crit ? 240 : 215), "VOLTREFFER!", "geel");
      else if (e.open && !e.crit) fx(d.x, GROND - 215, "IN DE OPENING!", "geel");
      if (schampt) fx(d.x, GROND - 205, "SCHAMPT", "grijs");
      vonken(hx, hy, schampt ? ["#fff", "#c3cbd4"] : ["#fff", "#ffd84a", "#ff8a4a"], e.crit ? 22 : vol ? 18 : schampt ? 6 : 12, e.crit ? 1.6 : vol ? 1.3 : schampt ? 0.7 : 1);
      if (e.soort === "zwaar" || e.crit || vol) schud();
      if (e.deuk) deuk(e.doel, e);
      const dx0 = d.x;
      naarPose(d, "raak", 90);
      await tween(160, (t) => { d.x = dx0 + dir * 14 * Math.sin(t * Math.PI * 0.5); });
      await wait(120);
      tween(220, (t) => { d.x = dx0 + dir * 14 * (1 - t); });
    } else if (e.geblokt) {
      naarPose(d, "verdedig", 80);
      S.speel("blok", { vol: 0.9 });
      if (benIk(e.doel)) tril(30);
      vonken(hx, hy, ["#fff", "#c3cbd4", "#ffd84a"], 10, 0.8);
      fx(d.x, GROND - 185, `-${e.schade}`, "rood"); fx(d.x, GROND - 205, "GEBLOKT", "grijs");
      if (e.deuk) deuk(e.doel, e);
      await wait(200);
    } else {
      fx(d.x, GROND - 185, "MIS", "grijs");
      if (e.focus) fx(f.x, GROND - 205, `WOEDE ${e.focus}`, "geel");
      const dx0 = d.x;
      await tween(140, (t) => { d.x = dx0 + dir * 18 * Math.sin(t * Math.PI * 0.5); d.pose = blendPose(POSES[rustPose(e.doel)], POSES.raak, 0.4 * t); });
      tween(240, (t) => { d.x = dx0 + dir * 18 * (1 - t); });
    }
    hudBij();
    await tween(240, (t) => { f.x = x0 + dir * lunge * (1 - ease(t)); });
    f.x = x0;
    await Promise.all([naarPose(f, rustPose(e.wie), 220), g.s[e.doel].hp > 0 ? naarPose(d, rustPose(e.doel), 260) : null]);
  }
  // vuur: de bek gaat open en er rolt een vlammenzee naar het doelwit
  async function vuur(e) {
    const f = F[e.wie], d = F[e.doel], dir = richting(g.s[e.wie]);
    await naarPose(f, "stoot", 260);
    S.speel("zwaai", { vol: 0.7, toon: 0.5 });
    const x0 = f.x + dir * 120, y0 = GROND - 150;
    await tween(380, (t) => { if (Math.random() < 0.7) vonken(x0 + (d.x - x0) * t, y0 + (GROND - 110 - y0) * t, ["#ff8a2a", "#ffd84a", "#c8323c"], 3, 0.6); });
    if (e.raak) {
      d.flits = 1; tween(300, (t) => { d.flits = 1 - t; });
      vonken(d.x, GROND - 100, ["#ff8a2a", "#ffd84a", "#c8323c", "#fff"], 18, 1.3);
      fx(d.x, GROND - 185, `-${e.schade}`, e.crit ? "geel" : "rood");
      if (e.graad === "voltreffer") fx(d.x, GROND - 215, "VOLTREFFER!", "geel");
      else if (e.graad === "schampt") fx(d.x, GROND - 205, "SCHAMPT", "grijs");
      if (benIk(e.doel)) { S.speel(auw(), { vol: 0.9 }); tril(90); }
      if (e.deuk) deuk(e.doel, e);
      await naarPose(d, "raak", 120);
    } else { fx(d.x, GROND - 185, "ONTWIJKT", "grijs"); if (e.focus) fx(f.x, GROND - 205, `WOEDE ${e.focus}`, "geel"); }
    hudBij();
    await Promise.all([naarPose(f, rustPose(e.wie), 300), g.s[e.doel].hp > 0 ? naarPose(d, rustPose(e.doel), 300) : null]);
  }
  // een baas verandert: grote tekst, en hij laat zien wie hij is
  async function fase(e) {
    const f = F[e.wie];
    schud(); S.speel(echt ? "ooh" : "grom", { vol: 1, toon: 0.7 });
    vonken(f.x, GROND - 120, ["#c8323c", "#ffd84a", "#fff"], 24, 1.5);
    naarPose(f, "juich", 300);
    roep(e.tekst ?? "");
    await ctx.aankondiging(esc(e.naam), "", 1300, 0, "14px");
    await naarPose(f, rustPose(e.wie), 300);
  }
  // weggeduwd (staartzwaai): zoals een schop, maar los van wie het doet
  async function duw(e) {
    const d = F[e.wie], naar = plek(e.wie, e.naar), dx0 = d.x;
    await tween(300 + Math.abs(naar - dx0) * 1.5, (t) => { d.x = dx0 + (naar - dx0) * ease(t); d.dy = Math.sin(t * Math.PI) * 0.12; });
    d.x = naar; d.dy = 0;
    vonken(d.x, GROND - 4, ["#c9a77a", "#a8875a"], 8, 0.7);
    if (e.muur) { schud(); fx(d.x, GROND - 210, "TEGEN DE MUUR!", "geel"); }
    if (g.s[e.wie].hp > 0) await naarPose(d, rustPose(e.wie), 200);
  }
  // schop: de ander vliegt een paar vakken naar achteren (en misschien tegen de muur)
  async function schop(e) {
    const f = F[e.wie], dw = e.doel, d = F[dw], dir = richting(g.s[e.wie]), x0 = f.x;
    f.canvas.style.zIndex = 3; d.canvas.style.zIndex = 2;
    await tween(180, (t) => { f.pose = blendPose(POSES[rustPose(e.wie)], POSES.schop, ease(t)); f.x = x0 + dir * 14 * t; });
    if (e.raak) {
      S.speel("vuist", { vol: 1, toon: 0.75 });
      if (benIk(dw)) { wait(90).then(() => S.speel(auw(), { vol: 0.9 })); tril(e.muur ? 120 : 70); } else wait(90).then(() => S.speel("grom", { vol: 0.9, toon: 0.9 }));
      d.flits = 1; tween(260, (t) => { d.flits = 1 - t; });
      vonken(d.x - dir * 10, GROND - 70, ["#fff", "#ffd84a"], 10, 1);
      fx(d.x, GROND - 185, `-${e.schade}`, "rood");
      const dx0 = d.x, naar = plek(dw, e.naar);
      naarPose(d, "raak", 90);
      await tween(320 + Math.abs(naar - dx0) * 1.5, (t) => { d.x = dx0 + (naar - dx0) * ease(t); d.dy = Math.sin(t * Math.PI) * 0.12; });
      d.x = naar; d.dy = 0;
      vonken(d.x, GROND - 4, ["#c9a77a", "#a8875a"], 10, 0.8);
      if (e.muur) { schud(); S.speel("blok", { vol: 1, toon: 0.6 }); fx(d.x, GROND - 210, "TEGEN DE MUUR!", "geel"); }
    } else { fx(d.x, GROND - 185, "MIS", "grijs"); if (e.focus) fx(f.x, GROND - 205, `WOEDE ${e.focus}`, "geel"); }
    hudBij();
    await tween(220, (t) => { f.x = x0 + dir * 14 * (1 - t); f.pose = blendPose(POSES.schop, POSES[rustPose(e.wie)], ease(t)); });
    f.x = x0;
    if (g.s[dw].hp > 0) await naarPose(d, rustPose(dw), 240);
  }
  // een stuk pantser valt eraf: van het figuur af, met wat vonken en een klap op de grond
  async function pantserWeg(e) {
    const f = F[e.wie];
    weg[e.wie].push(e.plek);
    wisselLook(f, lookNu(e.wie));
    S.speel("blok", { vol: 1, toon: 0.7 }); schud();
    vonken(f.x, GROND - (e.plek === "helm" ? 170 : 110), ["#c3cbd4", "#7d8794", "#fff"], 18, 1.2);
    fx(f.x, GROND - 230, `${e.naam.toUpperCase()} KAPOT!`, "rood");
    await wait(350);
  }
  // een stuk pantser vangt een klap op en houdt het nog één keer: je ziet het deuken
  function deuk(id, e) {
    const f = F[id];
    wisselLook(f, lookNu(id));
    S.speel("blok", { vol: 0.7, toon: 0.8 });
    vonken(f.x, GROND - ({ helm: 170, benen: 40, armen: 110 }[e.deuk.plek] ?? 110), ["#c3cbd4", "#7d8794"], 8, 0.8);
    fx(f.x, GROND - 240, `${e.deuk.naam.toUpperCase()} DEUKT!`, "grijs");
  }
  function sterretjes(f) {
    for (let i = 0; i < 5; i++) {
      const v = el("div", { className: "ster", textContent: "★" }); wereld.append(v);
      tween(900, (t) => { const a = t * Math.PI * 3 + (i / 5) * Math.PI * 2; v.style.left = `${f.x + Math.cos(a) * 22 - 4}px`; v.style.top = `${GROND - 180 + Math.sin(a) * 6}px`; v.style.opacity = 1 - t * t; }).then(() => v.remove());
    }
  }
  async function ko(e) {
    const f = F[e.wie], w = F[e.door];
    f.adem = false;
    await naarPose(f, "raak", 120);
    if (benIk(e.wie)) { S.speel(auw(), { toon: 0.85 }); tril([80, 60, 160]); }
    await tween(700, (t) => { const b = t < 0.75 ? (t / 0.75) ** 2 : 1 - Math.sin(((t - 0.75) / 0.25) * Math.PI) * 0.06; f.val = b; });
    S.speel("ko");
    if (echt && e.winnaar) S.speel(e.winnaar === ik.team ? "juich" : "boe", { vol: 1 });
    vonken(f.x - Math.sign(f.yaw) * 40, GROND - 6, ["#d9b46a", "#b8955a"], 16, 1);
    await wait(300);
    if (!e.winnaar) return;                 // er staan er nog: door
    await naarPose(w, "juich", 300);
    for (let i = 0; i < 3; i++) await tween(260, (t) => { w.dy = Math.sin(t * Math.PI) * 0.1; });
  }

  // ---- wat een gebied kan gebruiken
  const ctx = {
    save, gebied: G, n, T, g, F, V, stage, vakX, plek, overslaan, verbinding: vooraf?.verbinding ?? null,
    wacht: wait, loop: loop_, naarPose, vonken, confetti, roep,
    figuur: (look, x, yaw) => { const f = figuur(wereld, look, x, yaw); figs.push(f); return f; },
    wereld, breed: BREED_W,
    // de HUD wegschuiven voor een stukje verhaal (met een knop om het over te slaan), en weer terug
    verberg() { stage.classList.add("verborgen"); stage.append(overslaan); },
    toon() { V.weg(); stage.classList.remove("verborgen"); overslaan.remove(); },
    groot(html, grootte = "") { groot.innerHTML = html; groot.style.fontSize = grootte; },
    async aankondiging(titel, sub, ms, feest = 20, grootte = "") {
      ctx.groot(`${titel}${sub ? `<small>${sub}</small>` : ""}`, grootte); confetti(feest);
      await wait(ms); ctx.groot("");
    },
    // de standaard opening: beiden lopen het beeld in, de verteller leest de intro van de tegenstander
    async standaardIntro() {
      ctx.verberg();
      const binnen = Promise.all(Object.keys(F).map((id) => wait(g.s[id].team === "a" ? 0 : 900).then(() => loop_(F[id], plek(id), g.s[id].team === "a" ? 1300 : 1500))));
      for (const r of T.intro ?? []) await V.zeg(r);
      await binnen; for (const id of Object.keys(F)) F[id].x = plek(id);
      ctx.toon();
      await ctx.aankondiging(T.baas ? (G.baasTitel ?? "DE BAAS") : "VECHT!", `${esc(T.naam)} · ${esc(T.titel)}`, 1400, 20, T.baas ? "16px" : "");
    },
    // het eindscherm: titel, ondertitel en knoppen [tekst, actie, hoofdknop?]
    uitslag({ titel, sub, feest = 0, knoppen = [] }) {
      if (titel) ctx.groot(`${titel}${sub ? `<small>${sub}</small>` : ""}`);
      if (feest) confetti(feest);
      // sneltoetsen: Enter voor de hoofdknop, K naar de kaart, H naar het kamp, de rest 1, 2, 3 …
      let nr = 0;
      const toets = (tekst, hoofd) => [hoofd && "enter", /kaart/i.test(tekst) ? "k" : /kamp/i.test(tekst) ? "h" : String(++nr)].filter(Boolean).join(" ");
      menu.replaceChildren(...knoppen.filter(Boolean).map(([tekst, actie, hoofd]) => metToets(el("button", { className: hoofd ? "hoofd" : "", textContent: tekst, onclick: actie }), toets(tekst, hoofd))));
      H.uitslag(knoppen.filter(Boolean));
      // de xp pas nu, onder de knoppen: niet over de verteller heen
      if (xpBalkje) { stage.append(xpBalkje); if (xpBalkje.classList.contains("metlevel")) wait(400).then(() => S.speel("juich", { vol: 0.5 })); xpBalkje = null; }
    },
  };

  // ---- verloop
  hudBij();
  await (G.intro ? G.intro(ctx) : ctx.standaardIntro());
  // wie aan de beurt is, kiest: jij met de knoppen, de rest met de AI. (Een speler op afstand, in
  // een raid, komt hier later bij: dan wacht dit op de server.)
  const KIEZERS = {
    async speler(x) {
      if (vooraf) return raidZet(x);
      banner.textContent = x.verdoofd ? "JE BENT VERDOOFD" : "JOUW BEURT";
      toonPlannen = true;
      const a = x.verdoofd ? (await wait(500), "rust") : await kiesSpeler();
      toonPlannen = false;
      banner.textContent = "";
      return { type: a, doel, ...zoneBij(a) };
    },
    async ai(x) {
      banner.textContent = `${x.naam.toUpperCase()} IS AAN ZET`;
      await wait(450);
      return kiesActie(g, x.id);
    },
    // een andere speler (of de computer) in een raid: de zet komt van de server
    async afstand(x) {
      banner.textContent = `${x.naam.toUpperCase()} IS AAN ZET`;
      const a = await vooraf.verbinding.volgende();
      banner.textContent = "";
      return a;
    },
  };
  // de xp die je kreeg (en een level erbij: goud, een mijlpaal: ★). Hij komt in beeld met de
  // uitslag (ctx.uitslag), onder de knoppen, zodat hij niet over de verteller valt.
  let xpBalkje = null;
  function toonXp(xp, op) {
    const r = Object.entries(xp).filter(([id, n]) => n > 0 && SKILLS[id]); if (!r.length) return;
    // één chip per skill; de levels eerst, dan de meeste xp
    const naar = Object.fromEntries(op.map((l) => [l.id, l]));
    r.sort(([a, x], [b, y]) => (b in naar) - (a in naar) || y - x);
    xpBalkje = el("div", { className: `xpuit${op.length ? " metlevel" : ""}` }, ...r.map(([id, n], i) => el("span", {
      className: naar[id]?.mijlpaal ? "op mijl" : id in naar ? "op" : "", style: `animation-delay:${0.3 + i * 0.1}s`,
      textContent: `${SKILLS[id].naam} +${n}${id in naar ? ` · level ${naar[id].naar}${naar[id].mijlpaal ? " ★" : "!"}` : ""}`,
      title: naar[id]?.mijlpaal ? `Mijlpaal ${naar[id].mijlpaal}: kijk bij training in het kamp` : "",
    })));
  }
  // jouw zet in een raid: je kiest, de server zet hem in de log en stuurt hem terug. Is je tijd om,
  // dan stuurt de server zelf "verdedig" en stoppen we met wachten op de knoppen.
  async function raidZet(x) {
    banner.textContent = x.verdoofd ? "JE BENT VERDOOFD" : "JOUW BEURT";
    const komt = vooraf.verbinding.volgende();
    let binnen = false;
    komt.then(() => { binnen = true; wachten?.(null); });
    toonPlannen = true;
    const a = x.verdoofd ? (await wait(500), "rust") : await kiesSpeler();
    toonPlannen = false;
    if (a && !binnen) vooraf.verbinding.zet({ type: a, doel, ...zoneBij(a) });
    const zet_ = await komt;
    banner.textContent = "";
    return zet_;
  }
  while (!g.klaar && actief()) {
    const x = aanZet(g), a = await (KIEZERS[x.besturing] ?? KIEZERS.ai)(x);
    if (!actief()) return;
    // je tegenstander in een tweegevecht gaf op: jij wint
    if (a?.opgegeven) { g.klaar = a.winnaar; roep(`${a.opgegeven} geeft op!`); break; }
    // in een raid moet de zet van de server bij wie er aan zet is horen (anders lopen we uit de pas)
    if (vooraf && a.wie && a.wie !== x.id) { banner.textContent = "VERBINDING KWIJT"; return; }
    await speel(doe(g, a));
  }
  if (!actief()) return;
  banner.textContent = "";
  const gewonnen = g.klaar === ik.team;
  // xp: uit wat er echt gebeurde (spel/skills.js); de server telt hetzelfde na
  const xp = xpVan(g.opzet, g.log, IK), op = geefXp(save, xp); bewaar();
  toonXp(xp, op);
  // de uitkomst voor de beloning (G.verwerk); de server rekent hetzelfde na en houdt het bij
  ctx.uit = uitkomstVan(g, IK);
  const melding = scheidsrechter.klaar(scheids?.id, g.log);
  wait(900).then(() => S.speel(gewonnen ? "winst" : "verlies", { vol: 0.8 }));
  await G.uitslag(ctx, gewonnen);
  // de server heeft het gevecht nagespeeld: zijn stand overnemen (ook een uniek item dat iemand
  // anders al had, is dan weer weg). Pas nu: de uitslag is hier ook verwerkt.
  neemOver((await melding)?.boek);
});
