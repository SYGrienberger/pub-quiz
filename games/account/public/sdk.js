/* grienberger.net accounts: je voortgang van alle games, op al je apparaten.
 *
 * Geen inloggen: bij je eerste bezoek aan een game krijg je vanzelf een account. Je code
 * (bijv. 3f9a1c22b0.9d4e…) kopieer je naar een ander apparaat om daar verder te spelen.
 *
 * Gebruik in een game:
 *   <script async src="https://account.grienberger.net/sdk.js"></script>
 *   GGAccount.init({
 *     game: "prik",                        // naam van de game (map in games/)
 *     snapshot: () => voortgang,           // alles wat bewaard moet worden (JSON)
 *     merge: (vanServer) => samengevoegd,  // voeg serverdata samen met de lokale en geef het resultaat terug
 *     badge: true,                         // knopje linksonder; false als je zelf een knop maakt (GGAccount.open())
 *   });
 *   GGAccount.changed();                   // roep aan als de voortgang veranderd is
 *   GGAccount.onStatus(s => ...);          // { id, code, syncing, lastSync, error }
 * De SDK laadt async: wacht zo nodig op het event "ggaccount:ready".
 *
 * Samenvoegen: bij het laden, bij terugkomen in het tabblad, na het plakken van een code en vóór
 * elke upload haalt de SDK eerst de serverversie op en laat de game die samenvoegen. Zo raak je
 * nooit voortgang kwijt als je op twee apparaten speelt.
 */
(() => {
  if (window.GGAccount) return;
  const BASE = new URL(document.currentScript?.src || "https://account.grienberger.net/sdk.js").origin;

  let cfg = null, lastPushed = null, timer = null, busy = null, joining = null;
  const status = { id: null, code: null, checking: true, syncing: false, lastSync: null, error: null };
  const listeners = new Set();
  const emit = () => { listeners.forEach((f) => { try { f({ ...status }); } catch (e) { console.error(e); } }); render(); };

  async function call(path, opts = {}) {
    const res = await fetch(BASE + path, {
      credentials: "include",
      headers: opts.body ? { "Content-Type": "application/json" } : {},
      ...opts,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || "Er ging iets mis."), { status: res.status });
    return data;
  }

  async function refresh() {
    try { const me = await call("/api/me"); status.id = me.id; status.code = me.code ?? null; status.error = null; }
    catch { status.error = "Opslaan lukt nu niet (geen verbinding)"; }
    status.checking = false;
    emit();
  }

  // Een account maken als dit apparaat er nog geen heeft.
  function ensureAccount() {
    if (status.id) return Promise.resolve(true);
    joining ??= call("/api/join", { method: "POST" })
      .then((r) => { status.id = r.code.split(".")[0]; status.code = r.code; status.error = null; emit(); return true; })
      .catch(() => { status.error = "Opslaan lukt nu niet (geen verbinding)"; emit(); return false; })
      .finally(() => { joining = null; });
    return joining;
  }

  // haal op -> voeg samen -> stuur terug als er iets veranderd is
  function sync() {
    if (!cfg) return Promise.resolve();
    if (busy) return busy.then(() => sync());
    busy = (async () => {
      if (!(await ensureAccount())) return;
      status.syncing = true; emit();
      try {
        const server = await call(`/api/progress/${cfg.game}`);
        let data;
        if (server.data != null) {
          const merged = await cfg.merge(server.data);
          data = merged !== undefined ? merged : cfg.snapshot();
        } else data = cfg.snapshot();
        const json = JSON.stringify(data ?? null);
        if (json !== JSON.stringify(server.data ?? null)) await call(`/api/progress/${cfg.game}`, { method: "PUT", body: { data } });
        lastPushed = json;
        status.lastSync = new Date();
        status.error = null;
      } catch (e) {
        if (e.status === 401) { status.id = null; status.code = null; } // account weg: volgende keer een nieuwe
        status.error = "Opslaan lukt nu niet, ik probeer het later opnieuw";
      } finally {
        status.syncing = false; emit();
      }
    })().finally(() => { busy = null; });
    return busy;
  }

  function changed() {
    if (!cfg) return;
    let json;
    try { json = JSON.stringify(cfg.snapshot() ?? null); } catch { return; }
    if (json === lastPushed) return;
    clearTimeout(timer);
    timer = setTimeout(sync, 1500);
  }

  // Dit apparaat koppelen aan het account achter een code (van een ander apparaat).
  async function importCode(code) {
    const r = await call("/api/import", { method: "POST", body: { code } });
    status.id = r.code.split(".")[0]; status.code = r.code; lastPushed = null; emit();
    await sync();
  }

  addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && status.id) sync(); });
  addEventListener("pagehide", () => {
    // laatste wijzigingen nog snel versturen
    if (!cfg || !status.id) return;
    try {
      const data = cfg.snapshot();
      if (JSON.stringify(data ?? null) !== lastPushed) fetch(`${BASE}/api/progress/${cfg.game}`, {
        method: "PUT", credentials: "include", keepalive: true,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data }),
      });
    } catch {}
  });

  // ---------------------------------------------------------------- UI (in een shadow root)

  let host, root, dialogOpen = false, entering = false, msg = "", msgOk = false, copied = false, badgeOn = true;

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    .badge { position: fixed; left: 12px; bottom: 12px; z-index: 2147483000; display: inline-flex; align-items: center; gap: 6px;
      background: #1f2430; color: #fff; border: 0; border-radius: 999px; padding: 8px 14px 8px 10px; font-size: 14px; font-weight: 600;
      box-shadow: 0 4px 14px #0004; cursor: pointer; }
    .badge:hover { background: #343b4d; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #3fc172; display: inline-block; }
    .dot.sync { background: #f2b01e; } .dot.err { background: #ff6b5b; } .dot.wait { background: #9aa0ad; }
    .back { position: fixed; inset: 0; z-index: 2147483001; background: #0b0d14aa; display: grid; place-items: center; padding: 16px; }
    .card { width: min(460px, 100%); max-height: calc(100vh - 32px); overflow: auto; background: #fffdf8; color: #1f2430; border-radius: 18px;
      padding: 22px 22px 18px; box-shadow: 0 20px 60px #0006; position: relative; }
    h2 { margin: 0 28px 6px 0; font-size: 21px; line-height: 1.25; }
    h3 { margin: 18px 0 6px; font-size: 15px; }
    p { margin: 0 0 12px; color: #5b6070; font-size: 15px; line-height: 1.5; }
    .x { position: absolute; top: 10px; right: 12px; background: none; border: 0; font-size: 24px; cursor: pointer; color: #6b6f7b; line-height: 1; }
    .state { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; color: #3a3f4c; margin: 0 0 14px; }
    .codebox { display: flex; gap: 8px; align-items: stretch; }
    .code { flex: 1; min-width: 0; font: 700 14px/1.45 ui-monospace, Menlo, Consolas, monospace; word-break: break-all; background: #1f2430; color: #f2b01e;
      border-radius: 10px; padding: 10px 12px; user-select: all; }
    .btn { border: 0; border-radius: 10px; padding: 10px 14px; font-size: 15px; font-weight: 700; background: #d8452f; color: #fff; cursor: pointer; white-space: nowrap; }
    .btn:hover { background: #a83322; } .btn:disabled { opacity: .6; cursor: default; }
    .btn.ok { background: #1f8a4c; }
    .warn { font-size: 13px; color: #8a5a00; background: #fff4d6; border-radius: 8px; padding: 6px 10px; margin: 8px 0 0; }
    .link { background: none; border: 0; padding: 0; color: #d8452f; font-weight: 700; font-size: 15px; cursor: pointer; text-decoration: underline; }
    .row { display: flex; gap: 8px; }
    input { flex: 1; min-width: 0; font: 600 14px ui-monospace, Menlo, Consolas, monospace; padding: 10px 12px; border: 2px solid #ddd3bf; border-radius: 10px; background: #fff; color: #1f2430; }
    input:focus { outline: none; border-color: #1f2430; }
    .msg { font-size: 14px; font-weight: 600; margin: 8px 0 0; color: #c8372d; } .msg.ok { color: #1f8a4c; }
    .foot { font-size: 13px; color: #6b6f7b; margin: 16px 0 0; }
    a { color: #d8452f; font-weight: 600; }
    button:focus-visible, a:focus-visible { outline: 3px solid #f2b01e; outline-offset: 2px; }
    @media (prefers-color-scheme: dark) {
      .card { background: #20242e; color: #ece8df; } p, .foot { color: #a4a8b4; } .state { color: #d5d8e0; }
      input { background: #171a21; color: #ece8df; border-color: #3a4152; } input:focus { border-color: #ece8df; }
      .warn { background: #3a2f12; color: #f2d48a; }
    }`;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const time = (d) => d ? d.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" }) : "";
  const dotCls = () => (status.error ? "err" : status.syncing || status.checking ? "sync" : status.id ? "" : "wait");
  const stateText = () => status.checking ? "Even kijken…" : status.error ? status.error
    : status.syncing ? "Bezig met opslaan…" : status.lastSync ? `Opgeslagen om ${time(status.lastSync)}` : status.id ? "Je voortgang wordt opgeslagen" : "Nog niets opgeslagen";

  function mount() {
    if (host) return;
    host = document.createElement("div");
    host.id = "gg-account";
    root = host.attachShadow({ mode: "open" });
    document.body.appendChild(host);
    root.addEventListener("click", onClick);
    root.addEventListener("submit", onSubmit);
    root.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    render();
  }

  function dialogHtml() {
    if (!dialogOpen) return "";
    return `<div class="back" data-act="backdrop"><div class="card" role="dialog" aria-modal="true" aria-labelledby="gg-t">
      <button class="x" data-act="close" aria-label="Sluiten">×</button>
      <h2 id="gg-t">Verder spelen op een ander apparaat</h2>
      <p>Je voortgang wordt vanzelf opgeslagen, voor alle games op grienberger.net. Met je code speel je verder op een andere telefoon of computer.</p>
      <div class="state"><span class="dot ${dotCls()}"></span>${esc(stateText())}</div>
      <h3>Jouw code</h3>
      ${status.code ? `<div class="codebox"><div class="code" id="gg-code">${esc(status.code)}</div>
          <button class="btn ${copied ? "ok" : ""}" data-act="copy">${copied ? "Gekopieerd ✓" : "Kopiëren"}</button></div>
          <p class="warn">Deel hem met niemand: wie de code heeft, speelt als jou.</p>`
        : `<p>${status.checking ? "Even geduld…" : "Je krijgt een code zodra je spel online staat."}</p>`}
      <h3>Code van een ander apparaat</h3>
      ${entering ? `<form data-form="import" class="row">
          <input name="code" placeholder="Plak hier je code" aria-label="Code van je andere apparaat" autocomplete="off" autocapitalize="off" spellcheck="false" required>
          <button class="btn">Overzetten</button></form>`
        : `<button class="link" data-act="enter">Code van een ander apparaat invoeren</button>`}
      <p class="msg ${msgOk ? "ok" : ""}" aria-live="polite">${esc(msg)}</p>
      <p class="foot">Alle opgeslagen games zie je op <a href="${BASE}" target="_blank" rel="noopener">${esc(new URL(BASE).host)}</a>.</p>
    </div></div>`;
  }

  function render() {
    if (!root) return;
    const focused = root.activeElement?.name;
    const vals = {};
    root.querySelectorAll("input").forEach((i) => (vals[i.name] = i.value));
    const badge = badgeOn && cfg ? `<button class="badge" data-act="open" title="${esc(stateText())}"><span class="dot ${dotCls()}"></span>💾 Voortgang</button>` : "";
    root.innerHTML = `<style>${CSS}</style>${badge}${dialogHtml()}`;
    root.querySelectorAll("input").forEach((i) => { if (vals[i.name]) i.value = vals[i.name]; });
    const f = focused ? root.querySelector(`input[name="${focused}"]`) : null;
    if (f) f.focus();
  }

  function open() {
    mount();
    dialogOpen = true; entering = false; msg = ""; copied = false;
    render();
    if (!status.id && !status.checking) ensureAccount();
    setTimeout(() => root.querySelector(".btn, .link")?.focus(), 30);
  }
  function close() { dialogOpen = false; render(); }

  async function onClick(e) {
    const t = e.target.closest("[data-act]");
    if (!t) return;
    const a = t.dataset.act;
    if (a === "backdrop" && e.target !== t) return;
    if (a === "open") open();
    else if (a === "close" || a === "backdrop") close();
    else if (a === "enter") { entering = true; msg = ""; render(); setTimeout(() => root.querySelector("input")?.focus(), 0); }
    else if (a === "copy") {
      try { await navigator.clipboard.writeText(status.code); copied = true; msg = ""; }
      catch {
        const r = document.createRange(); r.selectNodeContents(root.getElementById("gg-code"));
        const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
        msg = "Geselecteerd: kopieer met Ctrl+C (of lang drukken)."; msgOk = true;
      }
      render();
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    const f = e.target, btn = f.querySelector(".btn");
    btn.disabled = true; msg = "";
    try {
      await importCode(new FormData(f).get("code"));
      entering = false; msgOk = true; msg = "Gelukt! Je speelt nu verder met die voortgang, samengevoegd met wat je hier al had.";
    } catch (ex) {
      msgOk = false; msg = ex.message; btn.disabled = false;
    }
    render();
  }

  // ---------------------------------------------------------------- publiek

  const ready = refresh();

  window.GGAccount = {
    init(options) {
      cfg = { merge: () => undefined, ...options };
      badgeOn = options.badge !== false;
      if (document.body) mount(); else addEventListener("DOMContentLoaded", mount);
      return ready.then(() => sync());
    },
    changed,
    sync,
    open,
    importCode,
    onStatus(cb) { listeners.add(cb); cb({ ...status }); return () => listeners.delete(cb); },
    get status() { return { ...status }; },
  };
  dispatchEvent(new Event("ggaccount:ready"));
})();
