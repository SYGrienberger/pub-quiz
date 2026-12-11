// Controleert de levels van Regex Express:
// - elke oplossing lost zijn level op (met de echte RegExp),
// - de engine voor de uitleg is het eens met RegExp (zelfde match-plek) voor alle woorden,
//   voor de oplossingen en voor een reeks lastige testpatronen.
import { LEVELS, judge } from "../src/levels.js";
import { parse, run } from "../src/engine.js";

let errors = 0;
const bad = (msg) => { console.error("✗ " + msg); errors++; };

function agree(pattern, s) {
  const re = new RegExp(pattern);
  const m = re.exec(s);
  const r = run(parse(pattern), s);
  if (r.ok === null) return;
  const native = m ? `${m.index}-${m.index + m[0].length}` : "geen";
  const ours = r.ok ? `${r.start}-${r.end}` : "geen";
  if (native !== ours) bad(`engine wijkt af bij /${pattern}/ op "${s}": RegExp ${native}, engine ${ours}`);
}

for (const l of LEVELS) {
  const j = judge(l, l.solution);
  if (j.error) bad(`level ${l.n}: oplossing is geen geldige regex: ${j.error}`);
  else if (!j.ok) bad(`level ${l.n} (${l.title}): oplossing /${l.solution}/ lost het level niet op`);
  if (!l.match.length || !l.skip.length) bad(`level ${l.n}: match en skip mogen niet leeg zijn`);
  for (const w of [...l.match, ...l.skip]) agree(l.solution, w);
}

const extra = [
  ["a*?b", ["aaab", "b", "x"]], ["(a|ab)(c|bcd)(d*)", ["abcd", "abc"]], ["^(a+)+$", ["aaaa", "aaab"]],
  ["(?=a)a|b", ["ab", "ba"]], ["(?!ab)a.", ["ab", "ac"]], ["(a)|b\\1", ["b", "ba"]], ["[^]", ["x", ""]],
  ["[]", ["x"]], ["x{2,}y{0,1}", ["xxy", "xy", "xxxx"]], ["\\bis\\b", ["dit is het", "ijs is", "kist"]],
  ["\\Bis", ["kist", "is"]], ["a{,2}", ["a{,2}", "aa"]], ["[a-c\\d-]+", ["--b9", "z"]], ["(a*)*b", ["aab", "c"]],
  ["(?:ab)+?c", ["ababc"]], ["\\.", ["a.b"]], ["[\\]]", ["]"]], ["(x)?\\1y", ["y", "xxy"]],
];
for (const [p, ws] of extra) for (const w of ws) agree(p, w);

for (const p of ["(", "a)", "[a", "*a", "a**", "\\", "a{3,1}", "\\2(a)", "(?<x>a)"]) {
  try { parse(p); bad(`parse("${p}") had een fout moeten geven`); } catch (e) { if (!e.pos && e.pos !== 0) bad(`parse("${p}"): fout zonder positie`); }
}

if (errors) process.exit(1);
console.log(`OK: ${LEVELS.length} levels, engine stemt overeen met RegExp`);
