// HUD en besturing tijdens een gevecht, in twee stijlen:
//  - "hout"    (het woud): houten borden, hartjes (1 hartje = 10 leven) en een duim-meter
//  - "vaandel" (de arena): rode vaandels, een amfora met wijn als leven en gezichtjes als publiek
// Leven en uithouding staan er altijd als getal bij (bv. 44/60).
// De knoppen staan óp het podium (640×360), zodat het op een liggende telefoon past. Geef je een
// knoplaag mee (de balk onder het podium op een computer), dan komen ze daar.
// Links rennen en lopen, rechts AANVAL (klapt snel/normaal/zwaar open, met daaronder je
// vaardigheden) en OVERIG (schop/verdedig/uitdagen/rust). Vaardigheden komen uit de opties van de
// motor (o[id].vaardigheid), dus een nieuwe vaardigheid staat er vanzelf.

import { AANVALLEN, ZONES } from "../spel/regels.js";
import { px, ICON, AMFORA } from "./pixel.js";
import { toonToets } from "../kern/toetsen.js";

// de toetsen van het gevecht (schermen/gevecht.js: TOETSEN), klein op de knoppen (alleen te zien op een computer)
const TOETS = { renterug: "Q", terug: "A", vooruit: "D", renvooruit: "E", snel: "1", normaal: "2", zwaar: "3", schop: "F", verdedig: "S", uitdagen: "W", rust: "R" };

const LEEG = { R: "#4a2e28", r: "#2f1e1a", W: "#6a4a40" };
const HALF = ICON.hart.map((r) => [...r].map((c, x) => (x >= 5 && "RrW".includes(c) ? { R: "E", r: "e", W: "E" }[c] : c)).join(""));
function hart(v, k) { return v >= 0.75 ? px("hart", k) : v >= 0.25 ? px("hart", k, { rows: HALF }) : px("hart", k, { map: LEEG }); }
// Een icoon per 10 punten, maar nooit meer dan 10 (sterke strijders): dan is elk icoon meer waard.
const MAXIKOON = 10;
const verdeel = (max) => { const n = Math.min(MAXIKOON, Math.ceil(max / 10)); return [n, max / n]; };
export const harten = (hp, max, k) => { const [n, per] = verdeel(max); return Array.from({ length: n }, (_, i) => hart((hp - i * per) / per, k)).join(""); };
export const bliksems = (sta, max, k) => { const [n, per] = verdeel(max); return Array.from({ length: n }, (_, i) => px("bliksem", k, sta - i * per >= per / 2 ? {} : { map: { Y: "#5a4a2a" }, cls: "dof" })).join(""); };
export function amfora(level, k) {
  const top = 3, bodem = AMFORA.length - 2, grens = Math.round(bodem - (bodem - top) * Math.max(0, Math.min(1, level)));
  const rows = AMFORA.map((r, y) => r.replace(/L/g, y >= grens ? (y === grens ? "H" : "L") : "D"));
  return px("", k, { rows, map: { L: "#c8323a", H: "#ff8a7a", D: "#3a2420", w: "#c9b48e" } });
}
export const kosten = (n, k = 0.8) => Array.from({ length: n }, () => px("bliksem", k)).join("");

// Woede (een ster per misser, zie FOCUS in spel/strijd.js), COMBO (drie keer raak: je volgende aanval
// telt als zwaar) en OPEN (hij miste: raak hem nu).
export function staat(s, hout) {
  const f = s.focus ?? 0, o = hout ? ' class="o"' : "";
  return (f ? `<span class="focus" title="Woede: +${f * 8}% trefkans en meer kans op kritiek bij je volgende klap">${Array.from({ length: f }, () => px("ster", 0.8)).join("")}<b${o}>WOEDE</b></span>` : "")
    + ((s.reeks ?? 0) >= 3 ? `<span class="combo" title="Drie keer raak: je volgende aanval telt als een zware klap"><b${o}>COMBO</b></span>` : (s.reeks ?? 0) > 0 ? `<span class="reeks" title="Treffers op rij (bij 3: combo)"><b${o}>${s.reeks}×</b></span>` : "")
    + (s.open ? `<span class="open" title="Open na een misser: makkelijker en harder te raken"><b${o}>OPEN</b></span>` : "");
}
// Waar je op mikt: een rij met de zones (kies({ mik })); de gekozen staat aan.
export function mikRij(kies, cls = "mik") {
  const rij = el("div", cls);
  const knoppen = Object.entries(ZONES).map(([id, Z]) => { const b = el("button", "mikz", Z.naam.toUpperCase()); b.dataset.zone = id;
    b.title = `Mik op ${Z.naam.toLowerCase()}: ${Z.mik > 0 ? `+${Math.round(Z.mik * 100)}% raak` : Z.mik < 0 ? `${Math.round(Z.mik * 100)}% raak` : "gewone kans"}, ${Z.maal > 1 ? `×${Z.maal} schade` : Z.maal < 1 ? `×${Z.maal} schade` : "gewone schade"} (toets Z wisselt)`;
    b.onclick = (e) => { e.stopPropagation(); kies({ mik: id }); }; return b; });
  rij.append(...knoppen);
  return { rij, zet: (zone) => knoppen.forEach((b) => b.classList.toggle("aan", b.dataset.zone === zone)) };
}

// ---------------------------------------------------------------- HUD + knoppen
const el = (tag, cls, html = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
export const OVERIG = [["schop", "SCHOP", "voet", "duw 2 vakken"], ["verdedig", "VERDEDIG", "schild", `+10${px("bliksem", 0.8)} als niemand je raakt`], ["uitdagen", "UITDAGEN", "roep", px("duim", 0.8)], ["rust", "RUST", "rust", `+25${px("bliksem", 0.8)}`]];
export const SNELHEID = { snel: 1, normaal: 2, zwaar: 3 };
// De vaardigheden in de opties van de motor, in volgorde: [[id, o], …]
export const vaardigheden = (o) => Object.entries(o ?? {}).filter(([, x]) => x.vaardigheid);

export function maakHud(stage, { thema, publiekNaam = "PUBLIEK", kies, knoplaag = null }) {
  const laag = el("div", `spelhud t-${thema}`);
  stage.append(laag);
  // waar de knoppen komen: op het podium, of in een eigen laag in de balk eronder
  const kl = knoplaag ? el("div", `spelhud t-${thema} knoplaag`) : laag;
  if (knoplaag) knoplaag.append(kl);
  const hout = thema === "hout";

  // per kant: portret (hout) of vaandel met amfora
  const kant = (w) => {
    const h = el("div", `zij ${w} ${hout ? "plank" : "vaandel"}`);
    h.innerHTML = hout
      ? `<div class="kader"><canvas class="portret"></canvas></div><div class="info"><div class="naam o"></div><div class="rij hp"><span class="tekens"></span><b class="nr o"></b></div><div class="rij sta"><span class="tekens"></span><b class="nr o"></b></div><div class="rij staat"></div></div>`
      : `<div class="naam o"></div><div class="vrij"><div class="kruik"></div><div class="info"><div class="rij hp"><span class="tekens">${px("hart", 1)}</span><b class="nr dik o"></b></div><div class="rij sta"><span class="tekens"></span><b class="nr o"></b></div><div class="rij staat"></div></div></div>`;
    laag.append(h); return h;
  };
  const Z = { a: kant("a"), b: kant("b") };
  const pub = el("div", `pub ${hout ? "plank" : ""}`, hout
    ? `<small class="o">${publiekNaam}</small><div class="schaal">${px("duim", 1.1, { style: "transform:rotate(180deg)", map: { S: "#d8846a" } })}<div class="balk"><i></i></div>${px("duim", 1.1)}</div>`
    : `<span class="o">${publiekNaam}</span><div class="gezichten">${px("boos", 1.4)}${px("boos", 1.4, { map: { R: "#e87a3a" } })}${px("stil", 1.4)}${px("blij", 1.4, { map: { Y: "#9ccf5a" } })}${px("blij", 1.4)}</div>`);
  laag.append(pub);

  // knoppen
  const knop = (cls, html, id) => { const b = el("button", `kn ${cls}`, html); b.dataset.id = id ?? ""; kl.append(b); return b; };
  const pijl = (flip) => px("links", 2.2, { flip, map: hout ? {} : { W: "#c8323a" } });
  const K = {
    renterug: knop("loop ren rl", `<span class="dubbel">${pijl(false)}${pijl(false)}</span>`, "renterug"),
    terug: knop("loop l", pijl(false), "terug"),
    vooruit: knop("loop r", pijl(true), "vooruit"),
    renvooruit: knop("loop ren rr", `<span class="dubbel">${pijl(true)}${pijl(true)}</span>`, "renvooruit"),
    overig: knop("meer", `${px("meer", 2.2, { map: hout ? {} : { W: "#c8323a" } })}<span${hout ? ' class="o"' : ""}>OVERIG</span>`),
    aanval: knop("aanval", `${px("vuist", 2.2)}<span class="o">AANVAL</span>`),
  };
  const lijst = (naam) => { const l = el("div", `lijst lijst-${naam} ${hout ? "" : "rol"}`); kl.append(l); return l; };
  const L = { aanval: lijst("aanval"), overig: lijst("overig") };
  let open = null, magKiezen = false, opties = {};
  const toon = (m) => { open = open === m ? null : m; for (const k of ["aanval", "overig"]) { L[k].classList.toggle("open", open === k); K[k].classList.toggle("on", open === k); } };
  K.aanval.onclick = () => magKiezen && toon("aanval");
  K.overig.onclick = () => magKiezen && toon("overig");
  K.terug.onclick = () => magKiezen && opties.terug?.mag && kies("terug");
  K.vooruit.onclick = () => magKiezen && opties.vooruit?.mag && kies("vooruit");
  K.renterug.onclick = () => magKiezen && opties.renterug?.mag && kies("renterug");
  K.renvooruit.onclick = () => magKiezen && opties.renvooruit?.mag && kies("renvooruit");
  K.renterug.title = "Rennen (Q): tot 3 vakken terug"; K.renvooruit.title = "Rennen (E): tot 3 vakken vooruit";
  K.terug.title = "Een stap terug (A of ←)"; K.vooruit.title = "Een stap vooruit (D of →)";
  for (const k of ["renterug", "terug", "vooruit", "renvooruit"]) toonToets(K[k], TOETS[k]);

  function regel(id, naam, icoon, rechts, o) {
    const b = el("button", `optie${o.mag ? "" : " uit"}`, `${icoon}<b${hout ? ' class="o"' : ""}>${naam}</b><span${hout ? ' class="o"' : ""}>${o.mag ? rechts : o.waarom ?? ""}</span>`);
    b.disabled = !o.mag;
    b.onclick = () => { if (!magKiezen || !o.mag) return; toon(null); kies(id); };
    if (TOETS[id]) { toonToets(b, TOETS[id]); b.title ||= `Toets ${TOETS[id]}`; }
    return b;
  }
  const M = mikRij(kies);
  function vulLijsten() {
    M.zet(opties.mik);
    L.aanval.replaceChildren(M.rij, ...Object.entries(AANVALLEN).map(([id, A]) =>
      regel(id, A.naam.toUpperCase() + (opties[id].combo ? " · COMBO" : ""), hout ? "" : px("vuist", 1.1), `${Math.round(opties[id].kans * 100)}% ${kosten(SNELHEID[id])}`, opties[id])),
      ...vaardigheden(opties).map(([id, o], i) => {
        const b = regel(id, o.naam.toUpperCase(), px(o.icoon ?? "bliksem", 1.1), `${o.kost}${px("bliksem", 0.8)}`, o);
        b.classList.add("vaardig"); b.title = `${o.uitleg ?? ""} (toets ${4 + i})`; if (i < 6) toonToets(b, String(4 + i)); return b;
      }));
    L.overig.replaceChildren(...OVERIG.map(([id, naam, icoon, rechts]) => regel(id, naam, px(icoon, 1.1), id === "schop" ? `${Math.round(opties.schop.kans * 100)}% ${kosten(1)}` : rechts, opties[id])));
  }

  // het getal (44/60) met een korte flits als het verandert: rood omlaag, groen omhoog
  function zetGetal(e, nu, max, voor) {
    e.innerHTML = `${nu}<small>/${max}</small>`;
    e.classList.toggle("laag", nu <= max * 0.25);
    if (voor == null || voor === nu) return;
    e.classList.remove("min", "plus"); void e.offsetWidth; e.classList.add(nu < voor ? "min" : "plus");
  }
  let laatst = {};
  laag.classList.add("wacht"); kl.classList.add("wacht");
  return {
    laag,
    // portretten: een canvas per kant dat main.js vult
    portret: (w) => Z[w].querySelector("canvas.portret"),
    bij(g) {
      for (const w of ["a", "b"]) {
        const s = g[w], z = Z[w];
        const sleutel = `${s.naam}|${s.hp}|${s.maxHp}|${s.sta}|${s.maxSta}|${s.focus ?? 0}|${s.open ? 1 : 0}|${s.reeks ?? 0}`;
        if (laatst[w] === sleutel) continue;
        const voor = laatst[w]?.split("|").map(Number);
        laatst[w] = sleutel;
        z.querySelector(".naam").textContent = s.naam.toUpperCase();
        // hout: een hartje per 10 leven; vaandel: de amfora loopt leeg
        if (hout) z.querySelector(".hp .tekens").innerHTML = harten(s.hp, s.maxHp, 1.2);
        else z.querySelector(".kruik").innerHTML = amfora(s.hp / s.maxHp, 2);
        z.querySelector(".sta .tekens").innerHTML = bliksems(s.sta, s.maxSta, hout ? 0.9 : 0.8);
        zetGetal(z.querySelector(".hp .nr"), s.hp, s.maxHp, voor?.[1]);
        zetGetal(z.querySelector(".sta .nr"), s.sta, s.maxSta, voor?.[3]);
        z.querySelector(".staat").innerHTML = staat(s, hout);
      }
      const p = g.publiek;
      if (hout) {
        const m = pub.querySelector(".balk i");
        Object.assign(m.style, p >= 0 ? { left: "50%", right: `${50 - p / 2}%`, background: "" } : { right: "50%", left: `${50 + p / 2}%`, background: "#d8454a" });
      } else {
        const i = Math.max(0, Math.min(4, Math.round((p + 100) / 50)));
        pub.querySelectorAll(".gezichten .px").forEach((f, j) => f.classList.toggle("aan", j === i));
      }
      pub.classList.toggle("vol", Math.abs(p) >= 100);
    },
    knoppen(aan, o) {
      magKiezen = aan; opties = o ?? opties;
      laag.classList.toggle("wacht", !aan); kl.classList.toggle("wacht", !aan);
      if (!aan) toon(null);
      if (o) vulLijsten();
      for (const k of ["terug", "vooruit", "renterug", "renvooruit"]) K[k].disabled = !aan || !o?.[k]?.mag;
      K.aanval.disabled = K.overig.disabled = !aan;
    },
    sluit: () => toon(null),
  };
}
