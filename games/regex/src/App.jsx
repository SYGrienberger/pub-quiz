import { useEffect, useMemo, useRef, useState } from "react";
import { LEVELS, TIERS, judge, par, stars } from "./levels.js";
import { parse, run, collect, describe, RegexError } from "./engine.js";
import Diagram from "./Diagram.jsx";

// ------------------------------------------------------------------ voortgang

const KEY = "regex-express";
function loadProgress() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { best: {}, drafts: {} }; } catch { return { best: {}, drafts: {} }; }
}
// Voortgang samenvoegen met die uit je account: per level de kortste oplossing,
// en je eigen concepten gaan voor.
function mergeProgress(local, server) {
  const out = { best: { ...local.best }, drafts: { ...(server?.drafts || {}), ...local.drafts } };
  for (const [n, len] of Object.entries(server?.best || {}))
    if (Number.isFinite(len) && (out.best[n] == null || len < out.best[n])) out.best[n] = len;
  return out;
}
function useProgress() {
  const [p, setP] = useState(loadProgress);
  const ref = useRef(p);
  const save = (next) => {
    ref.current = next;
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
    setP(next);
  };
  const update = (fn) => save(fn(structuredClone(ref.current)));

  // Account (account.grienberger.net): voortgang bewaren op alle apparaten.
  useEffect(() => {
    const go = () => window.GGAccount?.init({
      game: "regex",
      badge: false,
      snapshot: () => ref.current,
      merge: (server) => { const m = mergeProgress(ref.current, server); save(m); return m; },
    });
    if (window.GGAccount) go(); else addEventListener("ggaccount:ready", go, { once: true });
  }, []);
  useEffect(() => { window.GGAccount?.changed(); }, [p]);
  return [p, update];
}

function useAccount() {
  const [st, setSt] = useState(null);
  useEffect(() => {
    let off;
    const go = () => { off = window.GGAccount?.onStatus(setSt); };
    if (window.GGAccount) go(); else addEventListener("ggaccount:ready", go, { once: true });
    return () => { off?.(); removeEventListener("ggaccount:ready", go); };
  }, []);
  return st;
}

function AccountButton() {
  const st = useAccount();
  if (!st) return null;
  const cls = st.error ? "err" : st.syncing || st.checking ? "sync" : st.id ? "in" : "";
  const tip = st.error || (st.syncing ? "Bezig met opslaan…" : st.lastSync ? "Je voortgang is online opgeslagen" : "Je voortgang wordt opgeslagen")
    + ". Klik voor je code om op een ander apparaat verder te spelen.";
  return (
    <button className={`acct ${cls}`} onClick={() => window.GGAccount.open()} title={tip}>
      <span className="dot" aria-hidden="true" />💾<span className="acct-label"> Voortgang</span>
    </button>
  );
}

const unlocked = (progress, n) => n === 1 || progress.best[n - 1] != null || progress.best[n] != null;

// ------------------------------------------------------------------ routing via #

function useHash() {
  const [h, setH] = useState(location.hash);
  useEffect(() => {
    const f = () => { setH(location.hash); window.scrollTo(0, 0); };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return h;
}

export default function App() {
  const hash = useHash();
  const [progress, update] = useProgress();
  const m = /^#\/level\/(\d+)/.exec(hash);
  if (m && LEVELS[+m[1] - 1] && unlocked(progress, +m[1]))
    return <LevelScreen key={m[1]} level={LEVELS[+m[1] - 1]} progress={progress} update={update} />;
  if (hash === "#/speeltuin") return <Playground />;
  return <MapScreen progress={progress} />;
}

// ------------------------------------------------------------------ helpers

const Code = ({ children }) => <code className="code">{children}</code>;
// `code` in teksten als code tonen
function Rich({ text }) {
  return text.split(/(`[^`]+`)/g).map((part, i) =>
    part.startsWith("`") ? <Code key={i}>{part.slice(1, -1)}</Code> : <span key={i}>{part}</span>);
}
const Stars = ({ n, size = "" }) => (
  <span className={`stars ${size}`} aria-label={`${n} van 3 sterren`}>
    {[1, 2, 3].map((i) => <span key={i} className={i <= n ? "on" : ""}>★</span>)}
  </span>
);

function Logo() {
  return <a href="#/" className="logo"><span className="loco">🚂</span> Regex <b>Express</b></a>;
}

// ------------------------------------------------------------------ levelkaart

function MapScreen({ progress }) {
  const total = LEVELS.reduce((s, l) => s + stars(l, progress.best[l.n]), 0);
  const next = LEVELS.find((l) => progress.best[l.n] == null);
  return (
    <div className="page">
      <header className="top"><Logo /><span className="top-right"><span className="total">★ {total} / {LEVELS.length * 3}</span><AccountButton /></span></header>
      <section className="hero">
        <h1>Leer reguliere expressies door treinen te bouwen</h1>
        <p>
          Een regex is een zoekpatroon. Hier is elk patroon een trein: elke wagon pakt een stukje tekst.
          Bouw in elk level een trein die alle <b className="ok">groene</b> woorden vindt en geen enkel <b className="no">rood</b> woord.
          Hoe korter je regex, hoe meer sterren.
        </p>
        <div className="hero-actions">
          {next && <a className="btn primary" href={`#/level/${next.n}`}>{next.n === 1 ? "Begin bij level 1 ▶" : `Verder met level ${next.n} ▶`}</a>}
          <a className="btn" href="#/speeltuin">Speeltuin: probeer zelf iets</a>
        </div>
      </section>

      {TIERS.map((t) => (
        <section key={t.id} className={`tier ${t.id}`}>
          <div className="tier-head"><h2>{t.title}</h2><span>{t.sub}</span></div>
          <div className="tiles">
            {LEVELS.filter((l) => l.tier === t.id).map((l) => {
              const open = unlocked(progress, l.n), best = progress.best[l.n];
              return open ? (
                <a key={l.n} href={`#/level/${l.n}`} className={`tile ${best != null ? "done" : "open"}`}>
                  <span className="num">{l.n}</span>
                  <span className="concept">{l.concept}</span>
                  <span className="ttl">{l.title}</span>
                  {best != null ? <Stars n={stars(l, best)} /> : <span className="new">nieuw</span>}
                </a>
              ) : (
                <div key={l.n} className="tile locked" aria-disabled="true">
                  <span className="num">{l.n}</span><span className="concept">🔒</span><span className="ttl">{l.title}</span>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <footer className="foot">Je voortgang wordt vanzelf opgeslagen. Via 💾 Voortgang (rechtsboven) speel je verder op een ander apparaat.</footer>
    </div>
  );
}

// ------------------------------------------------------------------ één level

function LevelScreen({ level, progress, update }) {
  const [pattern, setPattern] = useState(progress.drafts[level.n] ?? "");
  const [hint, setHint] = useState(0);
  const [selected, setSelected] = useState(null);
  const [introOpen, setIntroOpen] = useState(progress.best[level.n] == null);
  const input = useRef(null);
  useEffect(() => { input.current?.focus(); }, []);

  const result = useMemo(() => (pattern ? judge(level, pattern) : null), [level, pattern]);
  const parsed = useParsed(pattern);
  const best = progress.best[level.n];
  const solved = !!result?.ok;
  const st = solved ? stars(level, pattern.length) : 0;

  // bewaar concept en beste score
  useEffect(() => {
    const t = setTimeout(() => update((p) => {
      p.drafts[level.n] = pattern;
      if (solved && (p.best[level.n] == null || pattern.length < p.best[level.n])) p.best[level.n] = pattern.length;
      return p;
    }), 150);
    return () => clearTimeout(t);
  }, [pattern, solved]);

  const rows = result && !result.error ? [...result.match, ...result.skip] : [
    ...level.match.map((w) => ({ w, m: null, want: true })), ...level.skip.map((w) => ({ w, m: null, want: false })),
  ];
  const firstWrong = rows.find((r) => pattern && !!r.m !== r.want);
  const sel = rows.find((r) => r.w === selected) ?? firstWrong ?? rows[0];
  const next = LEVELS[level.n];

  return (
    <div className="page level">
      <header className="top">
        <Logo />
        <span className="top-right"><a href="#/" className="back">← Alle levels</a><AccountButton /></span>
      </header>

      <div className="level-head">
        <div className="badge">{level.concept}</div>
        <div>
          <div className="lvl">Level {level.n} · {TIERS.find((t) => t.id === level.tier).title}</div>
          <h1>{level.title}</h1>
        </div>
        <div className="par">
          <span>Par <b>{par(level)}</b> tekens</span>
          {best != null && <span>Jouw beste: <b>{best}</b> <Stars n={stars(level, best)} /></span>}
        </div>
      </div>

      <section className={`intro ${introOpen ? "open" : ""}`}>
        <button className="intro-toggle" onClick={() => setIntroOpen(!introOpen)} aria-expanded={introOpen}>
          {introOpen ? "▾" : "▸"} Uitleg: {level.concept}
        </button>
        {introOpen && level.intro.map((t, i) => <p key={i}><Rich text={t} /></p>)}
      </section>

      <PatternInput value={pattern} onChange={setPattern} inputRef={input} error={result?.error ?? parsed.error} parTarget={par(level)} />

      <div className={`status ${solved ? "won" : ""}`} aria-live="polite">
        {solved ? (
          <>
            <Stars n={st} size="big" />
            <div className="won-text">
              <b>{st === 3 ? (pattern.length < par(level) ? "Onder par! Knap." : "Perfect!") : "Gelukt!"}</b>{" "}
              {pattern.length} tekens{st < 3 && <> · voor {st === 1 ? "2 sterren: max " + Math.ceil(par(level) * 1.5) : "3 sterren: max " + par(level)} tekens</>}
            </div>
            {next ? <a className="btn primary" href={`#/level/${next.n}`}>Volgende level ▶</a> : <a className="btn primary" href="#/">Alle levels uitgespeeld 🎉</a>}
          </>
        ) : pattern ? (
          <span>{rows.filter((r) => !!r.m === r.want).length} van {rows.length} goed. Klik op een woord om te zien hoe de trein rijdt.</span>
        ) : (
          <span>Typ een regex. Je ziet meteen welke woorden hij vindt.</span>
        )}
      </div>

      <div className="words">
        <WordList title="Moet je vinden" kind="ok" rows={rows.filter((r) => r.want)} pattern={pattern} sel={sel} onSelect={setSelected} />
        <WordList title="Mag je niet vinden" kind="no" rows={rows.filter((r) => !r.want)} pattern={pattern} sel={sel} onSelect={setSelected} />
      </div>

      <Track parsed={parsed} word={sel?.w} want={sel?.want} pattern={pattern} />

      <div className="help">
        {hint === 0 && <button className="btn small" onClick={() => setHint(1)}>💡 Hint</button>}
        {hint >= 1 && <p className="hint">💡 <Rich text={level.hint} /></p>}
        {hint === 1 && <button className="btn small ghost" onClick={() => setHint(2)}>Laat een oplossing zien</button>}
        {hint === 2 && <p className="hint">Een oplossing: <Code>{level.solution}</Code></p>}
      </div>
    </div>
  );
}

function useParsed(pattern) {
  return useMemo(() => {
    if (!pattern) return { ast: null };
    try { return parse(pattern); } catch (e) {
      if (e instanceof RegexError) return { ast: null, error: e.message, pos: e.pos };
      return { ast: null, error: e.message };
    }
  }, [pattern]);
}

function PatternInput({ value, onChange, inputRef, error, parTarget }) {
  const n = value.length;
  return (
    <div className="pattern-wrap">
      <label className={`pattern ${error ? "err" : ""}`}>
        <span className="slash">/</span>
        <input ref={inputRef} value={value} onChange={(e) => onChange(e.target.value)} spellCheck="false"
          autoCapitalize="off" autoCorrect="off" autoComplete="off" placeholder="typ hier je regex" aria-label="Je regex" />
        <span className="slash">/</span>
        {parTarget != null && <span className={`count ${n && n <= parTarget ? "good" : ""}`}>{n} / {parTarget}</span>}
      </label>
      {error && <div className="error">⚠ {error}</div>}
    </div>
  );
}

function Word({ w, m }) {
  if (!m) return <span className="w">{w}</span>;
  return (
    <span className="w">
      {w.slice(0, m.start)}<mark>{w.slice(m.start, m.end) || "​"}</mark>{w.slice(m.end)}
    </span>
  );
}

function WordList({ title, kind, rows, pattern, sel, onSelect }) {
  return (
    <div className={`wordlist ${kind}`}>
      <h3>{kind === "ok" ? "✓" : "✗"} {title}</h3>
      <ul>
        {rows.map((r) => {
          const good = !!r.m === r.want;
          return (
            <li key={r.w}>
              <button className={`chip ${pattern ? (good ? "good" : "bad") : ""} ${sel?.w === r.w ? "sel" : ""}`} onClick={() => onSelect(r.w)}>
                <span className="icon" aria-hidden="true">{pattern ? (good ? "✓" : "✗") : "·"}</span>
                <Word w={r.w} m={r.m} />
                {pattern && <span className="sr">{good ? "goed" : "nog fout"}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------------ het spoor + uitleg

function Track({ parsed, word, want, pattern }) {
  const [step, setStep] = useState(null); // index in de trace tijdens het rijden
  const r = useMemo(() => (parsed.ast && word != null ? run(parsed, word) : null), [parsed, word]);
  useEffect(() => setStep(null), [parsed, word]);

  const trace = r?.ok ? r.trace : r?.ok === false ? r.fail.trace : [];
  const leaves = trace.filter((t) => ["lit", "any", "class", "anchor", "backref", "look"].includes(nodeType(parsed, t.id)));
  useEffect(() => {
    if (step == null) return;
    if (step >= leaves.length) { const t = setTimeout(() => setStep(null), 900); return () => clearTimeout(t); }
    const t = setTimeout(() => setStep(step + 1), 520);
    return () => clearTimeout(t);
  }, [step, leaves.length]);

  let show = null, msg = null, hi = null;
  if (r && word != null) {
    if (step != null) {
      const done = leaves.slice(0, step + 1);
      const spans = {};
      for (const t of done) spans[t.id] = spans[t.id] ? [Math.min(spans[t.id][0], t.start), Math.max(spans[t.id][1], t.end)] : [t.start, t.end];
      const cur = leaves[step];
      const finished = step >= leaves.length;
      show = { s: word, spans, activeId: cur?.id, failId: finished && r.ok === false ? r.fail.id : null, failPos: r.fail?.pos };
      hi = cur ? [cur.start, cur.end] : null;
    } else if (r.ok) {
      show = { s: word, spans: r.spans };
      hi = [r.start, r.end];
    } else if (r.ok === false) {
      const spans = {};
      for (const t of r.fail.trace) spans[t.id] = [t.start, t.end];
      show = { s: word, spans, failId: r.fail.id, failPos: r.fail.pos };
      hi = [r.fail.start, r.fail.pos];
    }
    msg = r.ok === null ? "Deze regex is te ingewikkeld om na te spelen."
      : r.ok ? <>De trein komt aan: hij vindt <mark>{word.slice(r.start, r.end) || "(niets, lengte 0)"}</mark>{r.start > 0 && <> vanaf teken {r.start + 1}</>}.{want === false && <b className="warn"> Maar dit woord had je níet mogen vinden.</b>}</>
      : <>{want === true && <b className="warn">Dit woord moet je wel vinden. </b>}De trein ontspoort. Hij probeert elk startpunt; het verst kwam hij vanaf teken {r.fail.start + 1}, en strandde bij {r.fail.pos >= word.length ? "het einde van het woord" : <>teken {r.fail.pos + 1} (<Code>{word[r.fail.pos]}</Code>)</>}.</>;
  }

  const nodes = parsed.ast ? collect(parsed.ast).filter((n) => n.type !== "seq") : [];
  return (
    <section className="track-panel">
      <div className="track-head">
        <h2>Het spoor</h2>
        {word != null && parsed.ast && (
          <div className="ride">
            <span className="letters" aria-label={`Woord: ${word}`}>
              {[...word].map((c, i) => (
                <span key={i} className={hi && i >= hi[0] && i < hi[1] ? "on" : ""}>{c === " " ? "␣" : c}</span>
              ))}
              {!word.length && <span className="muted">(leeg)</span>}
            </span>
            {r?.ok !== null && leaves.length > 0 && (
              <button className="btn small" onClick={() => setStep(step == null ? 0 : null)}>{step == null ? "▶ Laat de trein rijden" : "■ Stop"}</button>
            )}
          </div>
        )}
      </div>
      {parsed.ast ? (
        <>
          <div className="diagram-scroll"><Diagram ast={parsed.ast} show={show} /></div>
          {msg && <p className="ride-msg">{msg}</p>}
          <details className="explain" open>
            <summary>Wat betekent elk stukje?</summary>
            <ul>
              {nodes.map((n) => (
                <li key={n.id}><Code>{pattern.slice(n.from, n.to)}</Code> {describe(n)}</li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <p className="muted empty-track">{parsed.error ? "Repareer de regex, dan verschijnt het spoor weer." : "Hier verschijnt je trein zodra je iets typt."}</p>
      )}
    </section>
  );
}

function nodeType(parsed, id) {
  parsed._types ??= Object.fromEntries(collect(parsed.ast).map((n) => [n.id, n.type]));
  return parsed._types[id];
}

// ------------------------------------------------------------------ speeltuin

function Playground() {
  const [pattern, setPattern] = useState("^(\\d{4}) ?([A-Z]{2})$");
  const [text, setText] = useState("1234 AB\n3512JK\n123 AB\nhallo");
  const [selected, setSelected] = useState(null);
  const parsed = useParsed(pattern);
  let re = null, error = parsed.error;
  try { re = pattern ? new RegExp(pattern) : null; } catch (e) { error = e.message; }
  const lines = text.split("\n");
  const rows = lines.map((w) => { const m = re?.exec(w); return { w, m: m ? { start: m.index, end: m.index + m[0].length } : null }; });
  const sel = selected != null && selected < lines.length ? selected : 0;

  return (
    <div className="page level">
      <header className="top"><Logo /><span className="top-right"><a href="#/" className="back">← Alle levels</a><AccountButton /></span></header>
      <div className="level-head"><div className="badge">🛝</div><div><div className="lvl">Vrij spelen</div><h1>Speeltuin</h1></div></div>
      <p className="muted">Typ een regex en een paar regels tekst. Klik op een regel om de trein te zien rijden.</p>
      <PatternInput value={pattern} onChange={setPattern} error={error} />
      <div className="play-grid">
        <label className="textarea">
          <span>Teksten (één per regel)</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} spellCheck="false" />
        </label>
        <div className="wordlist">
          <h3>Resultaat</h3>
          <ul>
            {rows.map((r, i) => (
              <li key={i}>
                <button className={`chip ${pattern ? (r.m ? "good" : "neutral") : ""} ${sel === i ? "sel" : ""}`} onClick={() => setSelected(i)}>
                  <span className="icon">{r.m ? "✓" : "·"}</span><Word w={r.w} m={r.m} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <Track parsed={parsed} word={lines[sel]} pattern={pattern} />
    </div>
  );
}
