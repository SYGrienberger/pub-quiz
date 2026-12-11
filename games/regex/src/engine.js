// Regex Express-engine: leest een reguliere expressie in tot een boom van "wagons"
// en speelt een match stap voor stap na, zodat we kunnen laten zien welke wagon welke
// letters pakt en waar een woord ontspoort.
//
// Of iets matcht, bepaalt altijd de echte RegExp van de browser. Deze engine is alleen
// voor de uitleg; scripts/check.js controleert dat hij het met RegExp eens is.

// ------------------------------------------------------------------ parser

export class RegexError extends Error {
  constructor(message, pos) { super(message); this.pos = pos; }
}

const CLASS_ESC = {
  d: { label: "\\d", test: (c) => c >= "0" && c <= "9", desc: "een cijfer (0-9)" },
  D: { label: "\\D", test: (c) => !(c >= "0" && c <= "9"), desc: "alles behalve een cijfer" },
  w: { label: "\\w", test: (c) => /\w/.test(c), desc: "een woordteken (letter, cijfer of _)" },
  W: { label: "\\W", test: (c) => !/\w/.test(c), desc: "alles behalve een woordteken" },
  s: { label: "\\s", test: (c) => /\s/.test(c), desc: "een spatie, tab of nieuwe regel" },
  S: { label: "\\S", test: (c) => !/\s/.test(c), desc: "alles behalve een spatie" },
};
const CHAR_ESC = { n: "\n", t: "\t", r: "\r", f: "\f", v: "\v", 0: "\0" };

export function parse(src) {
  let i = 0, id = 0, groups = 0;
  const node = (type, from, extra) => ({ id: id++, type, from, to: i, ...extra });
  const peek = () => src[i];
  const eat = (c) => (src[i] === c ? (i++, true) : false);

  function alt() {
    const from = i;
    const options = [seq()];
    while (eat("|")) options.push(seq());
    return options.length === 1 ? options[0] : node("alt", from, { options });
  }

  function seq() {
    const from = i;
    const items = [];
    while (i < src.length && peek() !== "|" && peek() !== ")") {
      let a = atom();
      a = quant(a);
      items.push(a);
    }
    // Losse letters na elkaar worden één wagon: "kat" in plaats van k, a, t.
    const merged = [];
    for (const it of items) {
      const last = merged[merged.length - 1];
      if (it.type === "char" && last && (last.type === "char" || last.type === "lit")) {
        merged[merged.length - 1] = { id: last.id, type: "lit", from: last.from, to: it.to, text: (last.text ?? last.ch) + it.ch };
      } else merged.push(it);
    }
    for (const m of merged) if (m.type === "char") { m.type = "lit"; m.text = m.ch; }
    return merged.length === 1 ? merged[0] : node("seq", from, { items: merged });
  }

  function atom() {
    const from = i;
    const c = src[i++];
    if (c === "(") {
      let kind = "group", index = null;
      if (eat("?")) {
        if (eat(":")) kind = "nc";
        else if (eat("=")) kind = "ahead";
        else if (eat("!")) kind = "notahead";
        else if (src[i] === "<") throw new RegexError("Terugkijken (?<…) en namen kent Regex Express nog niet", i);
        else throw new RegexError("Onbekende groep na (?", i);
      } else index = ++groups;
      const child = alt();
      if (!eat(")")) throw new RegexError("Er mist een ) om de groep te sluiten", from);
      if (kind === "ahead" || kind === "notahead") return node("look", from, { negate: kind === "notahead", child });
      return node("group", from, { index, child });
    }
    if (c === ")") throw new RegexError("Er staat een ) zonder ( ervoor", from);
    if (c === "[") return charClass(from);
    if (c === ".") return node("any", from);
    if (c === "^") return node("anchor", from, { kind: "start" });
    if (c === "$") return node("anchor", from, { kind: "end" });
    if (c === "*" || c === "+" || c === "?") throw new RegexError(`${c} moet achter iets staan dat herhaald kan worden`, from);
    if (c === "{" && /^\{\d+(,\d*)?\}/.test(src.slice(from))) throw new RegexError("{…} moet achter iets staan dat herhaald kan worden", from);
    if (c === "\\") {
      if (i >= src.length) throw new RegexError("Een \\ aan het eind mist een teken erachter", from);
      const e = src[i++];
      if (CLASS_ESC[e]) return node("class", from, { negated: false, items: [{ esc: e }], label: CLASS_ESC[e].label });
      if (e === "b" || e === "B") return node("anchor", from, { kind: e === "b" ? "word" : "notword" });
      if (/[1-9]/.test(e)) {
        let n = e;
        while (/\d/.test(src[i] ?? "")) n += src[i++];
        return node("backref", from, { index: +n });
      }
      return node("char", from, { ch: CHAR_ESC[e] ?? e });
    }
    return node("char", from, { ch: c });
  }

  function charClass(from) {
    const negated = eat("^");
    const items = [];
    while (i < src.length && src[i] !== "]") {
      const a = classAtom();
      if (src[i] === "-" && src[i + 1] !== "]" && i + 1 < src.length && a.ch !== undefined) {
        i++;
        const b = classAtom();
        if (b.ch === undefined) throw new RegexError("Een bereik moet tussen twee tekens staan, zoals a-z", i);
        if (b.ch < a.ch) throw new RegexError(`Bereik ${a.ch}-${b.ch} loopt achteruit`, i);
        items.push({ from: a.ch, to: b.ch });
      } else items.push(a);
    }
    if (!eat("]")) throw new RegexError("Er mist een ] om de klasse te sluiten", from);
    return node("class", from, { negated, items, label: src.slice(from, i) });
  }

  function classAtom() {
    const c = src[i++];
    if (c === "\\") {
      const e = src[i++];
      if (e === undefined) throw new RegexError("Een \\ aan het eind mist een teken erachter", i - 1);
      if (CLASS_ESC[e]) return { esc: e };
      if (e === "b") return { ch: "\b" };
      return { ch: CHAR_ESC[e] ?? e };
    }
    return { ch: c };
  }

  function quant(a) {
    const from = a.from;
    let min, max;
    const c = src[i];
    if (c === "*") { min = 0; max = Infinity; i++; }
    else if (c === "+") { min = 1; max = Infinity; i++; }
    else if (c === "?") { min = 0; max = 1; i++; }
    else if (c === "{") {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(src.slice(i));
      if (!m) return a;
      min = +m[1];
      max = m[2] ? (m[3] === "" ? Infinity : +m[3]) : min;
      if (max < min) throw new RegexError(`{${min},${max}}: het maximum is kleiner dan het minimum`, i);
      i += m[0].length;
    } else return a;
    if (a.type === "anchor" || a.type === "look") throw new RegexError("Een anker of vooruitblik kun je niet herhalen", from);
    const lazy = eat("?");
    if ("*+?{".includes(src[i] ?? "x") && !(src[i] === "{" && !/^\{\d+(,\d*)?\}/.test(src.slice(i))))
      throw new RegexError("Twee herhalingen achter elkaar: zet er haakjes omheen", i);
    return node("repeat", from, { min, max, lazy, child: a });
  }

  const ast = alt();
  for (const n of collect(ast)) if (n.type === "char") { n.type = "lit"; n.text = n.ch; }
  if (i < src.length) throw new RegexError("Er staat een ) zonder ( ervoor", i);
  for (const r of collect(ast)) if (r.type === "backref" && r.index > groups)
    throw new RegexError(`\\${r.index} verwijst naar groep ${r.index}, maar die bestaat niet`, r.from);
  return { ast, groups, nodes: id };
}

export function collect(n, out = []) {
  out.push(n);
  if (n.type === "seq") n.items.forEach((c) => collect(c, out));
  if (n.options) n.options.forEach((c) => collect(c, out));
  if (n.child) collect(n.child, out);
  return out;
}

// ------------------------------------------------------------------ matcher

const isWord = (c) => c !== undefined && /\w/.test(c);

function classTest(n, c) {
  if (c === undefined) return false;
  let hit = false;
  for (const it of n.items) {
    if (it.esc ? CLASS_ESC[it.esc].test(c) : it.from !== undefined ? c >= it.from && c <= it.to : c === it.ch) { hit = true; break; }
  }
  return n.negated ? !hit : hit;
}

const LIMIT = 200000;

// Zoekt de eerste match (zoals RegExp.exec). Geeft terug:
//   { ok: true, start, end, trace, spans }   trace = wagons in de volgorde waarin ze iets pakten
//   { ok: false, fail: { pos, id, start } }  waar hij het verst kwam voor hij ontspoorde
//   { ok: null }                              te veel werk (te veel terugspoelen)
export function run(parsed, s) {
  const { ast, groups } = parsed;
  let steps = 0;
  let caps = new Array(groups + 1).fill(null);
  const trace = [];
  let far = { pos: -1, id: null, start: 0, trace: [] };
  let start = 0;

  const fail = (n, pos) => {
    if (pos > far.pos || (pos === far.pos && far.id === null)) far = { pos, id: n.id, start, trace: trace.slice() };
    return false;
  };
  const hit = (n, a, b, k) => {
    trace.push({ id: n.id, start: a, end: b });
    if (k(b)) return true;
    trace.pop();
    return false;
  };

  function m(n, i, k) {
    if (++steps > LIMIT) throw new Error("limit");
    switch (n.type) {
      case "lit":
        return s.startsWith(n.text, i) ? hit(n, i, i + n.text.length, k) : fail(n, i + commonPrefix(s, i, n.text));
      case "any":
        return i < s.length && s[i] !== "\n" && s[i] !== "\r" ? hit(n, i, i + 1, k) : fail(n, i);
      case "class":
        return classTest(n, s[i]) ? hit(n, i, i + 1, k) : fail(n, i);
      case "anchor": {
        const ok = n.kind === "start" ? i === 0
          : n.kind === "end" ? i === s.length
          : (isWord(s[i - 1]) !== isWord(s[i])) === (n.kind === "word");
        return ok ? hit(n, i, i, k) : fail(n, i);
      }
      case "backref": {
        const c = caps[n.index];
        const t = c ? s.slice(c[0], c[1]) : "";
        return s.startsWith(t, i) ? hit(n, i, i + t.length, k) : fail(n, i + commonPrefix(s, i, t));
      }
      case "seq": {
        const go = (idx, j) => (idx === n.items.length ? k(j) : m(n.items[idx], j, (e) => go(idx + 1, e)));
        return go(0, i);
      }
      case "alt":
        for (const o of n.options) if (m(o, i, k)) return true;
        return false;
      case "group":
        return m(n.child, i, (j) => {
          const old = caps[n.index];
          caps[n.index] = [i, j];
          if (hit(n, i, j, k)) return true;
          caps[n.index] = old;
          return false;
        });
      case "look": {
        const saved = caps.slice(), tlen = trace.length;
        const found = m(n.child, i, () => true);
        trace.length = tlen;
        if (n.negate) caps = saved;
        if (found !== n.negate) {
          if (hit(n, i, i, k)) return true;
          caps = saved;
          return false;
        }
        caps = saved;
        return fail(n, i);
      }
      case "repeat": {
        const rec = (count, j) => {
          const more = () => count < n.max && m(n.child, j, (e) => (e === j && count >= n.min ? false : rec(count + 1, e)));
          const stop = () => count >= n.min && hit(n, i, j, k);
          return n.lazy ? stop() || more() : more() || stop();
        };
        return rec(0, i);
      }
    }
    return false;
  }

  try {
    for (start = 0; start <= s.length; start++) {
      caps = new Array(groups + 1).fill(null);
      trace.length = 0;
      let end = -1;
      if (m(ast, start, (e) => ((end = e), true))) {
        const spans = {};
        for (const t of trace) {
          const sp = spans[t.id];
          spans[t.id] = sp ? [Math.min(sp[0], t.start), Math.max(sp[1], t.end)] : [t.start, t.end];
        }
        return { ok: true, start, end, trace: trace.slice(), spans };
      }
    }
  } catch (e) {
    if (e.message === "limit") return { ok: null };
    throw e;
  }
  return { ok: false, fail: far };
}

function commonPrefix(s, i, t) {
  let n = 0;
  while (n < t.length && s[i + n] === t[n]) n++;
  return n;
}

// ------------------------------------------------------------------ uitleg in gewone taal

const q = (s) => `“${s.replace(/\n/g, "\\n").replace(/\t/g, "\\t")}”`;

function classItemDesc(it) {
  if (it.esc) return CLASS_ESC[it.esc].desc;
  if (it.from !== undefined) return `${it.from} t/m ${it.to}`;
  return it.ch === " " ? "een spatie" : q(it.ch);
}

export function describe(n) {
  switch (n.type) {
    case "lit": return n.text.length === 1 ? `precies het teken ${q(n.text)}` : `precies de tekens ${q(n.text)}`;
    case "any": return "één willekeurig teken (behalve een nieuwe regel)";
    case "class":
      if (n.items.length === 1 && n.items[0].esc && !n.negated) return CLASS_ESC[n.items[0].esc].desc;
      return n.negated
        ? `één teken dat níet ${joinOr(n.items.map(classItemDesc))} is`
        : `één teken: ${joinOr(n.items.map(classItemDesc))}`;
    case "anchor": return {
      start: "het begin van de tekst (pakt geen teken)",
      end: "het einde van de tekst (pakt geen teken)",
      word: "een woordgrens: tussen een woordteken en iets anders (pakt geen teken)",
      notword: "géén woordgrens (pakt geen teken)",
    }[n.kind];
    case "backref": return `nog een keer precies wat groep ${n.index} pakte`;
    case "group": return n.index ? `groep ${n.index}: onthoudt wat erin past` : "groep (zonder nummer)";
    case "look": return n.negate ? "kijkt vooruit: hierna mag dit níet komen (pakt zelf niets)" : "kijkt vooruit: hierna moet dit komen (pakt zelf niets)";
    case "repeat": return `${times(n)}${n.lazy ? ", zo wéinig mogelijk" : ""}`;
    case "alt": return `één van de ${n.options.length} sporen`;
    case "seq": return "achter elkaar";
  }
  return "";
}

export function times(n) {
  const { min, max } = n;
  if (min === 0 && max === Infinity) return "0 of meer keer";
  if (min === 1 && max === Infinity) return "1 of meer keer";
  if (min === 0 && max === 1) return "optioneel (0 of 1 keer)";
  if (max === Infinity) return `${min} of meer keer`;
  if (min === max) return `precies ${min} keer`;
  return `${min} tot ${max} keer`;
}

function joinOr(parts) {
  return parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} of ${parts[parts.length - 1]}`;
}
