// Gedeelde helpers voor TV en telefoon

export function connect(code, role, { onState, onMessage, onStatus }, key = "") {
  let ws;
  let closedByUs = false;
  let retry = 0;
  let pingTimer;

  function open() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    ws = new WebSocket(`${proto}://${location.host}/api/rooms/${code}/ws?role=${role}${key ? `&key=${encodeURIComponent(key)}` : ""}`);
    ws.onopen = () => {
      retry = 0;
      onStatus?.("open");
      clearInterval(pingTimer);
      pingTimer = setInterval(() => ws.readyState === 1 && ws.send("ping"), 25000);
    };
    ws.onmessage = (ev) => {
      if (ev.data === "pong") return;
      const msg = JSON.parse(ev.data);
      if (msg.type === "state") onState(msg);
      else onMessage?.(msg);
    };
    ws.onclose = (ev) => {
      clearInterval(pingTimer);
      if (closedByUs) return;
      if (ev.code === 4004) {
        onStatus?.("gone");
        return;
      }
      onStatus?.("reconnecting");
      retry++;
      setTimeout(open, Math.min(1000 * retry, 5000));
    };
  }
  open();

  return {
    send(obj) {
      if (ws.readyState === 1) ws.send(JSON.stringify(obj));
    },
    close() {
      closedByUs = true;
      ws.close();
    },
  };
}

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function $(sel) {
  return document.querySelector(sel);
}

export async function roomExists(code) {
  try {
    const res = await fetch(`/api/rooms/${code}`);
    return res.ok;
  } catch {
    return false;
  }
}
