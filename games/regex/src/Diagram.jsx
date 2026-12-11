// Tekent een regex als spoorlijn: wagons op een spoor, wissels voor |, lussen voor herhalingen,
// stations voor ^ $ \b. Met een "show" laat hij zien welke wagon welke letters pakte.
import { describe, times } from "./engine.js";

const FONT = '600 15px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
let ctx;
function textW(t) {
  if (typeof document === "undefined") return t.length * 9.2;
  ctx ??= document.createElement("canvas").getContext("2d");
  ctx.font = FONT;
  return ctx.measureText(t).width;
}

const G = 18;      // spoor tussen wagons
const WAG = 17;    // halve hoogte van een wagon
const BELOW = 24;  // ruimte onder een wagon voor de gepakte letters

// Past de gepakte tekst onder de wagon? Anders inkorten met …
const fit = (t, w) => { const max = Math.max(3, Math.floor((w + 10) / 8.6)); return t.length > max ? t.slice(0, max - 1) + "…" : t; };
const visible = (t) => t.replace(/ /g, "␣").replace(/\n/g, "↵").replace(/\t/g, "⇥");

function label(n) {
  switch (n.type) {
    case "lit": return visible(n.text);
    case "any": return "•";
    case "class": return n.label;
    case "backref": return `\\${n.index}`;
    case "anchor": return { start: "^", end: "$", word: "\\b", notword: "\\B" }[n.kind];
  }
  return "";
}

// Elke layout: { w, up, down, draw(x, y, out) } met y = hoogte van het spoor.
function layout(n) {
  switch (n.type) {
    case "lit": case "any": case "class": case "backref": {
      const t = label(n);
      const w = Math.max(44, textW(t) + 26);
      return { w, up: WAG + 4, down: WAG + BELOW, draw: (x, y, out) => out.push({ kind: "wagon", n, x, y, w, t }) };
    }
    case "anchor": {
      const t = label(n);
      const w = Math.max(40, textW(t) + 22);
      return { w, up: 40, down: BELOW + 4, draw: (x, y, out) => out.push({ kind: "station", n, x, y, w, t }) };
    }
    case "seq": {
      if (!n.items.length) return { w: 30, up: 4, down: 4, draw: (x, y, out) => out.push({ kind: "track", d: `M${x} ${y}H${x + 30}` }) };
      const ls = n.items.map(layout);
      const w = ls.reduce((s, l) => s + l.w, 0) + G * (ls.length - 1);
      return {
        w, up: Math.max(...ls.map((l) => l.up)), down: Math.max(...ls.map((l) => l.down)),
        draw: (x, y, out) => {
          let cx = x;
          ls.forEach((l, i) => {
            if (i) out.push({ kind: "track", d: `M${cx - G} ${y}H${cx}` });
            l.draw(cx, y, out);
            cx += l.w + G;
          });
        },
      };
    }
    case "alt": {
      const A = 30, GAP = 14;
      const ls = n.options.map(layout);
      const W = Math.max(...ls.map((l) => l.w));
      const ys = [0];
      for (let i = 1; i < ls.length; i++) ys.push(ys[i - 1] + ls[i - 1].down + GAP + ls[i].up);
      return {
        w: W + 2 * A, up: ls[0].up, down: ys[ys.length - 1] + ls[ls.length - 1].down,
        draw: (x, y, out) => {
          ls.forEach((l, i) => {
            const yy = y + ys[i], xr = x + A + W + A;
            out.push({ kind: "track", d: i === 0
              ? `M${x} ${y}H${x + A}`
              : `M${x} ${y}C${x + A * 0.7} ${y} ${x + A * 0.3} ${yy} ${x + A} ${yy}` });
            l.draw(x + A, yy, out);
            out.push({ kind: "track", d: `M${x + A + l.w} ${yy}H${x + A + W}` + (i === 0
              ? `H${xr}`
              : `C${xr - A * 0.3} ${yy} ${xr - A * 0.7} ${y} ${xr} ${y}`) });
          });
          out.push({ kind: "switch", x: x + 6, y, n });
        },
      };
    }
    case "repeat": {
      const A = 26;
      const c = layout(n.child);
      const loop = n.max > 1, bypass = n.min === 0;
      const up = c.up + (bypass ? 16 : 0) + (!loop ? 18 : 0);
      const down = c.down + (loop ? 30 : 0);
      return {
        w: c.w + 2 * A, up, down,
        draw: (x, y, out) => {
          const xl = x + A, xr = x + A + c.w, xe = x + c.w + 2 * A;
          out.push({ kind: "track", d: `M${x} ${y}H${xl}M${xr} ${y}H${xe}` });
          c.draw(xl, y, out);
          const txt = times(n) + (n.lazy ? " (lui)" : "");
          if (loop) {
            const ly = y + c.down + 12;
            out.push({ kind: "loop", n, d: `M${xr} ${y}C${xe} ${y} ${xe} ${ly} ${xr} ${ly}H${xl}C${x} ${ly} ${x} ${y} ${xl} ${y}` });
            out.push({ kind: "arrow", x: (xl + xr) / 2, y: ly, n });
            out.push({ kind: "note", x: (xl + xr) / 2, y: ly + 18, t: txt, n });
          }
          if (bypass) {
            const by = y - c.up - 10;
            out.push({ kind: "bypass", n, d: `M${x} ${y}C${x + A} ${y} ${x} ${by} ${xl} ${by}H${xr}C${xe} ${by} ${xr + A - A} ${y} ${xe} ${y}` });
            if (!loop) out.push({ kind: "note", x: (xl + xr) / 2, y: by - 6, t: txt, n });
          }
        },
      };
    }
    case "group": case "look": {
      const P = 10, H = 20;
      const c = layout(n.child);
      return {
        w: c.w + 2 * P + 8, up: c.up + P + H, down: c.down + P,
        draw: (x, y, out) => {
          out.push({ kind: "frame", n, x, y: y - c.up - P - H, w: c.w + 2 * P + 8, h: c.up + c.down + 2 * P + H });
          out.push({ kind: "track", d: `M${x} ${y}H${x + P + 4}M${x + P + 4 + c.w} ${y}H${x + c.w + 2 * P + 8}` });
          c.draw(x + P + 4, y, out);
        },
      };
    }
  }
  return { w: 0, up: 0, down: 0, draw: () => {} };
}

// show: { s, spans, failId, failPos, activeId, activeSpan }
export default function Diagram({ ast, show }) {
  if (!ast) return null;
  const L = layout(ast);
  const S = 74, E = 64, PAD = 14;
  const W = S + L.w + E + 2 * PAD;
  const y = PAD + Math.max(L.up, 44);
  const H = y + L.down + PAD;
  const parts = [];
  L.draw(PAD + S, y, parts);

  const s = show?.s ?? "";
  const spanOf = (id) => show?.spans?.[id];
  const taken = (id) => { const sp = spanOf(id); return sp ? s.slice(sp[0], sp[1]) : null; };
  const state = (id) => (show?.activeId === id ? "active" : show?.failId === id ? "fail" : spanOf(id) ? "hit" : "");
  const pos = {};
  for (const p of parts) if (p.n && (p.kind === "wagon" || p.kind === "station" || p.kind === "frame")) pos[p.n.id] ??= p;
  const act = show?.activeId != null ? pos[show.activeId] : null;
  const failAt = show?.failId != null ? (show.failPos >= s.length ? "einde" : visible(s[show.failPos])) : null;
  const trainX = act ? act.x + (act.w ?? 0) / 2 - 14 : PAD + 6;
  const trainY = act && act.kind !== "frame" ? act.y : y;

  return (
    <svg className="diagram" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="De regex als spoorlijn">

      {/* frames eerst, zodat de rest erover valt */}
      {parts.filter((p) => p.kind === "frame").map((p) => {
        const capt = p.n.type === "group" && p.n.index && taken(p.n.id);
        const title = p.n.type === "look" ? (p.n.negate ? "kijk vooruit: mag níet" : "kijk vooruit: moet") : p.n.index ? `groep ${p.n.index}` : "groep";
        return (
          <g key={`f${p.n.id}`} className={`frame ${p.n.type} ${p.n.negate ? "neg" : ""} ${state(p.n.id)}`}>
            <title>{describe(p.n)}</title>
            <rect x={p.x} y={p.y} width={p.w} height={p.h} rx="12" />
            <text x={p.x + 10} y={p.y + 15} className="ftitle">{title}{capt != null && capt !== false ? ` = “${fit(visible(capt), p.w - 90)}”` : ""}</text>
          </g>
        );
      })}

      {/* start en eind */}
      <path className="track" d={`M${PAD + 34} ${y}H${PAD + S}`} />
      <path className="track" d={`M${PAD + S + L.w} ${y}H${W - PAD - 24}`} />
      <g className="terminal"><rect x={PAD} y={y - 14} width="36" height="28" rx="6" /><text x={PAD + 18} y={y + 5}>start</text></g>
      <text x={W - PAD - 12} y={y + 8} className="finish">🏁</text>

      {parts.map((p, i) => {
        switch (p.kind) {
          case "track": return <path key={i} className="track" d={p.d} />;
          case "loop": return <path key={i} className={`track loop ${state(p.n.id)}`} d={p.d} />;
          case "arrow": return <path key={i} className={`arrow ${state(p.n.id)}`} d={`M${p.x + 5} ${p.y - 6}L${p.x - 3} ${p.y}L${p.x + 5} ${p.y + 6}`} />;
          case "bypass": return <path key={i} className={`track bypass ${state(p.n.id)}`} d={p.d} />;
          case "note": return <text key={i} className="note" x={p.x} y={p.y}>{p.t}</text>;
          case "switch": return null;
          case "wagon": {
            const st = state(p.n.id), got = taken(p.n.id);
            return (
              <g key={i} className={`wagon ${p.n.type} ${st}`}>
                <title>{describe(p.n)}</title>
                <rect x={p.x} y={p.y - WAG} width={p.w} height={WAG * 2} rx="7" />
                <circle cx={p.x + 11} cy={p.y + WAG + 1} r="4" className="wheel" />
                <circle cx={p.x + p.w - 11} cy={p.y + WAG + 1} r="4" className="wheel" />
                <text x={p.x + p.w / 2} y={p.y + 5} className="wl">{p.t}</text>
                {got != null && <text x={p.x + p.w / 2} y={p.y + WAG + 20} className="got">{fit(visible(got), p.w) || "∅"}<title>{got}</title></text>}
                {st === "fail" && <text x={p.x + p.w / 2} y={p.y + WAG + 20} className="miss">✗ {failAt}</text>}
              </g>
            );
          }
          case "station": {
            const st = state(p.n.id);
            return (
              <g key={i} className={`station ${st}`}>
                <title>{describe(p.n)}</title>
                <line x1={p.x + p.w / 2} x2={p.x + p.w / 2} y1={p.y - 14} y2={p.y} />
                <rect x={p.x + 2} y={p.y - 40} width={p.w - 4} height="26" rx="5" />
                <text x={p.x + p.w / 2} y={p.y - 22} className="wl">{p.t}</text>
                <path className="track" d={`M${p.x} ${p.y}H${p.x + p.w}`} />
                {st === "hit" && <text x={p.x + p.w / 2} y={p.y + 20} className="got">✓</text>}
                {st === "fail" && <text x={p.x + p.w / 2} y={p.y + 20} className="miss">✗</text>}
              </g>
            );
          }
        }
        return null;
      })}

      <text className="train" style={{ transform: `translate(${trainX}px, ${trainY - 22}px)` }} x="0" y="0">🚂</text>
    </svg>
  );
}
