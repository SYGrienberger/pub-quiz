/* grienberger.net accounts: één account voor alle games.
 *
 * Gebruik in een game:
 *   <script src="https://account.grienberger.net/sdk.js"></script>
 *   GGAccount.init({
 *     game: "prik",                    // naam van de game (map in games/)
 *     snapshot: () => voortgang,       // alles wat bewaard moet worden (JSON)
 *     merge: (vanServer) => samengevoegd, // voeg serverdata samen met de lokale (en geef het resultaat terug)
 *     badge: true,                     // knopje linksonder; false als je zelf een knop maakt (GGAccount.open())
 *   });
 *   GGAccount.changed();               // roep aan als de voortgang veranderd is
 *   GGAccount.onStatus(s => ...);      // { name, syncing, lastSync, error }
 *
 * Samenvoegen: bij inloggen, bij terugkomen in het tabblad en vóór elke upload haalt de SDK eerst
 * de serverversie op en laat de game die samenvoegen. Zo raak je nooit voortgang kwijt als je
 * op twee apparaten speelt.
 */
(() => {
  if (window.GGAccount) return;
  const BASE = new URL(document.currentScript?.src || "https://account.grienberger.net/sdk.js").origin;

  let cfg = null, lastPushed = null, timer = null, busy = null;
  const status = { name: null, checking: true, syncing: false, lastSync: null, error: null };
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
    try { status.name = (await call("/api/me")).name; status.error = null; }
    catch { status.error = "Accountserver niet bereikbaar"; }
    status.checking = false;
    emit();
  }

  // haal op -> voeg samen -> stuur terug als er iets veranderd is
  function sync() {
    if (!cfg || !status.name) return Promise.resolve();
    if (busy) return busy.then(() => sync());
    busy = (async () => {
      status.syncing = true; emit();
      try {
        const server = await call(`/api/progress/${cfg.game}`);
        let data;
        if (server.data != null) {
          const merged = await cfg.merge(server.data);
          data = merged !== undefined ? merged : cfg.snapshot();
        } else data = cfg.snapshot();
        const json = JSON.stringify(data ?? null);
        if (json !== JSON.stringify(server.data ?? null)) {
          await call(`/api/progress/${cfg.game}`, { method: "PUT", body: { data } });
        }
        lastPushed = json;
        status.lastSync = new Date();
        status.error = null;
      } catch (e) {
        if (e.status === 401) status.name = null;
        else status.error = "Opslaan mislukt, ik probeer het later opnieuw";
      } finally {
        status.syncing = false; busy = null; emit();
      }
    })();
    return busy;
  }

  function changed() {
    if (!cfg || !status.name) return;
    let json;
    try { json = JSON.stringify(cfg.snapshot() ?? null); } catch { return; }
    if (json === lastPushed) return;
    clearTimeout(timer);
    timer = setTimeout(sync, 1500);
  }

  async function login(name, code) {
    const r = await call("/api/login", { method: "POST", body: { name, code } });
    status.name = r.name; lastPushed = null; emit();
    await sync();
  }
  async function register(name) {
    const r = await call("/api/register", { method: "POST", body: { name } });
    status.name = r.name; lastPushed = null; emit();
    await sync();
    return r.code;
  }
  async function logout() {
    try { await call("/api/logout", { method: "POST" }); } catch {}
    status.name = null; lastPushed = null; emit();
  }

  addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") sync(); });
  addEventListener("pagehide", () => {
    // laatste wijzigingen nog snel versturen
    if (!cfg || !status.name) return;
    try {
      const data = cfg.snapshot();
      const json = JSON.stringify(data ?? null);
      if (json !== lastPushed) fetch(`${BASE}/api/progress/${cfg.game}`, {
        method: "PUT", credentials: "include", keepalive: true,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data }),
      });
    } catch {}
  });

  // ---------------------------------------------------------------- UI (in een shadow root)

  let host, root, dialogOpen = false, view = "start", shownCode = null, err = "", badgeOn = true;

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    .badge { position: fixed; left: 12px; bottom: 12px; z-index: 2147483000; display: inline-flex; align-items: center; gap: 6px;
      background: #1f2430; color: #fff; border: 0; border-radius: 999px; padding: 8px 14px 8px 10px; font-size: 14px; font-weight: 600;
      box-shadow: 0 4px 14px #0004; cursor: pointer; }
    .badge:hover { background: #343b4d; }
    .badge .dot { width: 8px; height: 8px; border-radius: 50%; background: #9aa0ad; }
    .badge.in .dot { background: #3fc172; } .badge.sync .dot { background: #f2b01e; } .badge.err .dot { background: #ff6b5b; }
    .back { position: fixed; inset: 0; z-index: 2147483001; background: #0b0d14aa; display: grid; place-items: center; padding: 16px; }
    .card { width: min(420px, 100%); background: #fffdf8; color: #1f2430; border-radius: 18px; padding: 22px 22px 18px; box-shadow: 0 20px 60px #0006; position: relative; }
    h2 { margin: 0 0 6px; font-size: 21px; }
    p { margin: 0 0 14px; color: #5b6070; font-size: 15px; line-height: 1.5; }
    .x { position: absolute; top: 10px; right: 12px; background: none; border: 0; font-size: 22px; cursor: pointer; color: #6b6f7b; }
    .tabs { display: flex; gap: 6px; margin: 0 0 14px; background: #efe9dc; padding: 4px; border-radius: 12px; }
    .tabs button { flex: 1; border: 0; background: none; padding: 8px; border-radius: 9px; font-weight: 600; font-size: 14px; cursor: pointer; color: #5b6070; }
    .tabs button.on { background: #fff; color: #1f2430; box-shadow: 0 1px 3px #0002; }
    label { display: grid; gap: 4px; font-size: 13px; font-weight: 700; color: #3a3f4c; margin-bottom: 10px; }
    input { font-size: 17px; padding: 10px 12px; border: 2px solid #ddd3bf; border-radius: 10px; background: #fff; color: #1f2430; width: 100%; }
    input:focus { outline: none; border-color: #1f2430; }
    .go { width: 100%; border: 0; border-radius: 12px; padding: 12px; font-size: 16px; font-weight: 700; background: #d8452f; color: #fff; cursor: pointer; margin-top: 4px; }
    .go:hover { background: #a83322; } .go:disabled { opacity: .6; cursor: default; }
    .alt { width: 100%; border: 2px solid #ddd3bf; border-radius: 12px; padding: 10px; font-size: 15px; font-weight: 600; background: #fff; cursor: pointer; margin-top: 8px; color: #1f2430; }
    .err { color: #c8372d; font-size: 14px; font-weight: 600; min-height: 1em; margin: 6px 0 0; }
    .code { font: 800 30px ui-monospace, Menlo, Consolas, monospace; letter-spacing: 2px; text-align: center; background: #1f2430; color: #f2b01e;
      border-radius: 12px; padding: 14px; margin: 4px 0 10px; user-select: all; }
    .who { font-size: 18px; font-weight: 700; margin-bottom: 4px; }
    .small { font-size: 13px; color: #6b6f7b; }
    a { color: #d8452f; font-weight: 600; }
    button:focus-visible, a:focus-visible { outline: 3px solid #f2b01e; outline-offset: 2px; }
    @media (prefers-color-scheme: dark) {
      .card { background: #20242e; color: #ece8df; } p, .small { color: #a4a8b4; } label { color: #c9ccd5; }
      .tabs { background: #171a21; } .tabs button.on { background: #343a48; color: #fff; }
      input, .alt { background: #171a21; color: #ece8df; border-color: #3a4152; } input:focus { border-color: #ece8df; }
    }`;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const time = (d) => d ? d.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" }) : "";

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

  function badgeHtml() {
    if (!badgeOn || !cfg) return "";
    const cls = status.name ? (status.error ? "err" : status.syncing ? "sync" : "in") : "";
    const txt = status.checking ? "…" : status.name ? esc(status.name) : "Inloggen";
    const tip = status.name ? (status.error || (status.lastSync ? `Opgeslagen om ${time(status.lastSync)}` : "Ingelogd")) : "Log in om je voortgang te bewaren";
    return `<button class="badge ${cls}" data-act="open" title="${esc(tip)}"><span class="dot"></span>👤 ${txt}</button>`;
  }

  function dialogHtml() {
    if (!dialogOpen) return "";
    let inner;
    if (shownCode) {
      inner = `<h2>Je account is klaar 🎉</h2>
        <p>Dit is je code. <b>Schrijf hem op</b> of maak een screenshot: met je naam en deze code log je in op een ander apparaat. We kunnen hem niet opnieuw laten zien.</p>
        <div class="code">${esc(shownCode)}</div>
        <p class="small">Naam: <b>${esc(status.name)}</b></p>
        <button class="go" data-act="done">Opgeschreven, verder spelen</button>`;
    } else if (status.name) {
      inner = `<h2>Je account</h2>
        <div class="who">👤 ${esc(status.name)}</div>
        <p>${status.syncing ? "Bezig met opslaan…" : status.error ? esc(status.error) : status.lastSync ? `Je voortgang is opgeslagen (${time(status.lastSync)}).` : "Je voortgang wordt automatisch opgeslagen."}
        Hij geldt voor alle games op grienberger.net.</p>
        <button class="go" data-act="close">Verder spelen</button>
        <button class="alt" data-act="logout">Uitloggen</button>
        <p class="small" style="margin:12px 0 0">Beheer je account op <a href="${BASE}" target="_blank" rel="noopener">${esc(new URL(BASE).host)}</a>.</p>`;
    } else {
      const reg = view === "register";
      inner = `<h2>Bewaar je voortgang</h2>
        <p>Met een account staat je voortgang van alle games op grienberger.net veilig, en speel je verder op een ander apparaat.</p>
        <div class="tabs" role="tablist">
          <button role="tab" class="${reg ? "on" : ""}" aria-selected="${reg}" data-act="tab-register">Nieuw account</button>
          <button role="tab" class="${!reg ? "on" : ""}" aria-selected="${!reg}" data-act="tab-login">Ik heb al een account</button>
        </div>
        ${reg ? `<form data-form="register">
            <label>Kies een naam<input name="name" maxlength="24" autocomplete="username" required placeholder="bijv. Sanne"></label>
            <button class="go">Maak account</button>
            <p class="small" style="margin:10px 0 0">Je krijgt een code om mee in te loggen. Geen e-mail of wachtwoord nodig.</p>
          </form>` : `<form data-form="login">
            <label>Naam<input name="name" maxlength="24" autocomplete="username" required></label>
            <label>Code<input name="code" maxlength="20" autocomplete="current-password" autocapitalize="characters" required placeholder="bijv. MOLEN-4821"></label>
            <button class="go">Inloggen</button>
          </form>`}`;
    }
    return `<div class="back" data-act="backdrop"><div class="card" role="dialog" aria-modal="true" aria-label="Account">
      <button class="x" data-act="close" aria-label="Sluiten">×</button>${inner}<p class="err" aria-live="polite">${esc(err)}</p></div></div>`;
  }

  function render() {
    if (!root) return;
    const focused = root.activeElement?.name;
    const vals = {};
    root.querySelectorAll("input").forEach((i) => (vals[i.name] = i.value));
    root.innerHTML = `<style>${CSS}</style>${badgeHtml()}${dialogHtml()}`;
    root.querySelectorAll("input").forEach((i) => { if (vals[i.name]) i.value = vals[i.name]; });
    const f = focused ? root.querySelector(`input[name="${focused}"]`) : null;
    if (f) f.focus();
  }

  function open(which) {
    mount();
    dialogOpen = true; err = ""; shownCode = null;
    if (which) view = which;
    render();
    setTimeout(() => root.querySelector("input, .go")?.focus(), 30);
  }
  function close() { dialogOpen = false; shownCode = null; err = ""; render(); }

  function onClick(e) {
    const t = e.target.closest("[data-act]");
    if (!t) return;
    const a = t.dataset.act;
    if (a === "backdrop" && e.target !== t) return;
    if (a === "open") open();
    else if (a === "close" || a === "backdrop" || a === "done") close();
    else if (a === "tab-register" || a === "tab-login") { view = a.slice(4); err = ""; render(); setTimeout(() => root.querySelector("input")?.focus(), 0); }
    else if (a === "logout") logout().then(close);
  }

  async function onSubmit(e) {
    e.preventDefault();
    const f = e.target, btn = f.querySelector(".go");
    const data = Object.fromEntries(new FormData(f));
    btn.disabled = true; err = "";
    try {
      if (f.dataset.form === "register") { shownCode = await register(data.name); render(); }
      else { await login(data.name, data.code); close(); }
    } catch (ex) {
      err = ex.message; btn.disabled = false; render();
    }
  }

  // ---------------------------------------------------------------- publiek

  const ready = refresh().then(() => sync());

  window.GGAccount = {
    init(options) {
      cfg = { merge: (d) => d, ...options };
      badgeOn = options.badge !== false;
      if (document.body) mount(); else addEventListener("DOMContentLoaded", mount);
      ready.then(() => sync());
      return ready;
    },
    changed,
    sync,
    open: (which) => open(which),
    logout,
    onStatus(cb) { listeners.add(cb); cb({ ...status }); return () => listeners.delete(cb); },
    get status() { return { ...status }; },
  };
  dispatchEvent(new Event("ggaccount:ready"));
})();
