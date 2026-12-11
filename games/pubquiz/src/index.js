import { DurableObject } from "cloudflare:workers";
import { ROUNDS } from "./questions.js";
import { parseQuiz, quizToText, DEFAULTS, LIMITS } from "../public/quizformat.js";

const ROOM_TTL_MS = 8 * 60 * 60 * 1000; // room verdwijnt na 8 uur zonder activiteit

// De ingebouwde quiz (src/questions.js), voor wie geen eigen quiz kiest.
const STANDARD = { title: DEFAULTS.title, maxTeams: DEFAULTS.maxTeams, wait: DEFAULTS.wait, rounds: ROUNDS };
const STANDARD_TEXT = quizToText(STANDARD);

// Tekst van een eigen quiz -> quiz, of een foutmelding. Lege tekst = de standaardquiz.
function quizFromText(text) {
  if (text == null || text === "") return { quiz: STANDARD };
  if (typeof text !== "string" || text.length > LIMITS.text) return { error: "De quiz is te lang." };
  const { quiz, errors } = parseQuiz(text);
  if (errors.length) {
    const e = errors[0];
    return { error: `Je quiz heeft nog ${errors.length === 1 ? "een fout" : `${errors.length} fouten`}${e.line ? ` (regel ${e.line}: ${e.msg})` : `: ${e.msg}`}` };
  }
  return { quiz };
}

// ---------------------------------------------------------------- Worker

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/standaard.txt") {
      return new Response(STANDARD_TEXT, { headers: { "content-type": "text/plain; charset=utf-8" } });
    }

    if (path === "/api/rooms" && request.method === "POST") {
      let body = {};
      try {
        const text = await request.text();
        if (text.length > LIMITS.text * 2) return json({ error: "De quiz is te lang." }, 413);
        body = text ? JSON.parse(text) : {};
      } catch {
        return json({ error: "Ongeldig verzoek" }, 400);
      }
      const { quiz, error } = quizFromText(body.text);
      if (error) return json({ error }, 400);
      const tvKey = crypto.randomUUID();
      const payload = JSON.stringify({ quiz, quizRef: String(body.ref || "standaard").slice(0, 80), tvKey });
      for (let i = 0; i < 40; i++) {
        const code = String(Math.floor(Math.random() * 10000)).padStart(4, "0");
        const res = await roomStub(env, code).fetch(`https://room/create?code=${code}`, { method: "POST", body: payload });
        if (res.ok) return json({ code, tvKey });
      }
      return json({ error: "Geen vrije roomcode gevonden" }, 503);
    }

    const m = path.match(/^\/api\/rooms\/(\d{4})(\/ws)?$/);
    if (m) {
      const stub = roomStub(env, m[1]);
      if (m[2]) {
        if (request.headers.get("Upgrade") !== "websocket") return new Response("Verwacht websocket", { status: 426 });
        return stub.fetch(request);
      }
      return stub.fetch("https://room/exists");
    }

    if (path.startsWith("/api/")) return json({ error: "Niet gevonden" }, 404);
    return env.ASSETS.fetch(request);
  },
};

function roomStub(env, code) {
  return env.ROOMS.get(env.ROOMS.idFromName(code));
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

// ---------------------------------------------------------------- Durable Object: één quiz-room

function emptyGrid(quiz) {
  return quiz.rounds.map((r) => Array(r.questions.length).fill(null));
}

function resetTeam(t, quiz) {
  t.score = 0;
  t.lastRoundScore = 0;
  t.answers = emptyGrid(quiz);
  t.marks = emptyGrid(quiz);
  t.reviewDone = quiz.rounds.map(() => false);
}

export class QuizRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.state = null;
    this.quiz = STANDARD;
    ctx.blockConcurrencyWhile(async () => {
      this.state = (await ctx.storage.get("state")) || null;
      this.quiz = (await ctx.storage.get("quiz")) || STANDARD;
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  isAlive() {
    return this.state && Date.now() - this.state.updated < ROOM_TTL_MS;
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/create") {
      if (this.isAlive()) return new Response("bezet", { status: 409 });
      const { quiz, quizRef, tvKey } = await request.json();
      await this.ctx.storage.deleteAll();
      this.quiz = quiz;
      await this.ctx.storage.put("quiz", quiz);
      this.state = {
        code: url.searchParams.get("code"),
        tvKey,
        quizRef,
        phase: "lobby", // lobby | question | review | scores | end
        round: 0,
        q: 0,
        teams: [],
        advanceAt: null,
        updated: Date.now(),
      };
      await this.save();
      return new Response("ok");
    }

    if (url.pathname === "/exists") {
      return json({ exists: !!this.isAlive() }, this.isAlive() ? 200 : 404);
    }

    // WebSocket
    if (!this.isAlive()) return new Response("Room bestaat niet", { status: 404 });
    const role = url.searchParams.get("role") === "tv" ? "tv" : "player";
    // alleen de tv die de room maakte (met de geheime sleutel) mag de quiz besturen
    if (role === "tv" && this.state.tvKey && url.searchParams.get("key") !== this.state.tvKey) {
      return new Response("Geen toegang", { status: 403 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role, teamId: null });
    this.sendView(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  // ------------------------------------------------------------ berichten

  async webSocketMessage(ws, raw) {
    if (!this.isAlive()) {
      ws.close(4004, "Room bestaat niet meer");
      return;
    }
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const att = ws.deserializeAttachment() || {};
    const s = this.state;
    const team = att.teamId ? s.teams.find((t) => t.id === att.teamId) : null;
    const err = (text) => ws.send(JSON.stringify({ type: "error", text }));

    switch (msg.type) {
      case "hello": {
        // telefoon die terugkomt met zijn token
        const t = s.teams.find((t) => t.token === msg.token);
        if (t) {
          ws.serializeAttachment({ ...att, teamId: t.id });
          ws.send(JSON.stringify({ type: "joined", token: t.token }));
          this.sendView(ws);
        } else {
          ws.send(JSON.stringify({ type: "unknown-token" }));
        }
        return;
      }

      case "join": {
        if (att.role !== "player") return;
        const name = String(msg.name || "").trim().slice(0, 24);
        if (!name) return err("Kies een teamnaam");
        if (s.phase !== "lobby") return err("De quiz is al begonnen");
        const max = this.quiz.maxTeams;
        if (s.teams.length >= max) return err(max === 1 ? "Er kan maar één team meedoen" : `Er kunnen maximaal ${max} teams meedoen`);
        if (s.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) return err("Die teamnaam is al bezet");
        const t = {
          id: crypto.randomUUID().slice(0, 8),
          token: crypto.randomUUID(),
          name,
        };
        resetTeam(t, this.quiz);
        s.teams.push(t);
        ws.serializeAttachment({ ...att, teamId: t.id });
        ws.send(JSON.stringify({ type: "joined", token: t.token }));
        break;
      }

      case "leave": {
        if (!team || s.phase !== "lobby") return;
        s.teams = s.teams.filter((t) => t.id !== team.id);
        ws.serializeAttachment({ ...att, teamId: null });
        break;
      }

      case "kick": {
        if (att.role !== "tv" || s.phase !== "lobby") return;
        s.teams = s.teams.filter((t) => t.id !== msg.teamId);
        break;
      }

      case "start": {
        if (s.phase !== "lobby") return;
        if (att.role !== "tv" && !team) return;
        if (s.teams.length < 1) return err("Er moet minstens één team zijn");
        s.phase = "question";
        s.round = 0;
        s.q = 0;
        break;
      }

      case "answer": {
        if (!team || s.phase !== "question") return;
        if (msg.round !== s.round || msg.q !== s.q) return err("Te laat, de volgende vraag is al begonnen");
        const text = String(msg.text || "").trim().slice(0, 120);
        if (!text) return err("Vul een antwoord in");
        team.answers[s.round][s.q] = text;
        if (this.quiz.wait > 0 && s.teams.every((t) => t.answers[s.round][s.q] != null)) {
          s.advanceAt = Date.now() + this.quiz.wait * 1000;
        }
        break;
      }

      case "mark": {
        if (!team || s.phase !== "review" || team.reviewDone[s.round]) return;
        const i = Number(msg.q);
        if (!(i >= 0 && i < team.marks[s.round].length)) return;
        team.marks[s.round][i] = msg.correct === true ? true : msg.correct === false ? false : null;
        break;
      }

      case "reviewDone": {
        if (!team || s.phase !== "review") return;
        if (team.marks[s.round].some((m) => m == null)) return err("Geef bij elke vraag aan of het goed of fout was");
        team.reviewDone[s.round] = true;
        if (s.teams.every((t) => t.reviewDone[s.round])) this.finishRound();
        break;
      }

      case "reviewEdit": {
        if (!team || s.phase !== "review") return;
        team.reviewDone[s.round] = false;
        break;
      }

      case "next": {
        // TV-knop of telefoonknop "verder"
        if (att.role !== "tv" && !team) return;
        if (s.phase === "question") this.nextQuestion();
        else if (s.phase === "review") {
          if (att.role !== "tv") return; // alleen de TV mag het nakijken forceren
          this.finishRound();
        } else if (s.phase === "scores") {
          if (s.round + 1 >= this.quiz.rounds.length) s.phase = "end";
          else {
            s.round++;
            s.q = 0;
            s.phase = "question";
          }
        } else return;
        break;
      }

      case "setQuiz": {
        // de tv kiest een (andere) quiz; kan alleen zolang de quiz nog niet begonnen is
        if (att.role !== "tv") return;
        if (s.phase !== "lobby") return err("De quiz is al begonnen. Kies een andere quiz na afloop.");
        const { quiz, error } = quizFromText(msg.text);
        if (error) {
          s.quizRef = String(msg.ref || "").slice(0, 80); // niet steeds opnieuw proberen
          ws.send(JSON.stringify({ type: "error", text: error }));
          break;
        }
        this.quiz = quiz;
        await this.ctx.storage.put("quiz", quiz);
        s.quizRef = String(msg.ref || "standaard").slice(0, 80);
        if (s.teams.length > quiz.maxTeams) s.teams = s.teams.slice(0, quiz.maxTeams);
        for (const t of s.teams) resetTeam(t, quiz);
        break;
      }

      case "close": {
        // tv sluit de room: iedereen eruit en alles wissen
        if (att.role !== "tv") return;
        for (const other of this.ctx.getWebSockets()) {
          try {
            other.close(4004, "Room gesloten");
          } catch {}
        }
        await this.ctx.storage.deleteAll();
        this.state = null;
        return;
      }

      case "restart": {
        if (att.role !== "tv") return;
        s.phase = "lobby";
        s.round = 0;
        s.q = 0;
        s.advanceAt = null;
        for (const t of s.teams) resetTeam(t, this.quiz);
        break;
      }

      default:
        return;
    }

    await this.save();
    this.broadcast();
  }

  async webSocketClose(ws, code) {
    try {
      ws.close(code === 1005 ? 1000 : code, "bye");
    } catch {}
  }

  nextQuestion() {
    const s = this.state;
    s.advanceAt = null;
    if (s.q + 1 >= this.quiz.rounds[s.round].questions.length) {
      s.phase = "review";
    } else {
      s.q++;
    }
  }

  finishRound() {
    const s = this.state;
    for (const t of s.teams) {
      // onbeoordeelde vragen tellen als fout
      t.marks[s.round] = t.marks[s.round].map((m) => m === true);
      t.reviewDone[s.round] = true;
      t.lastRoundScore = t.marks[s.round].filter(Boolean).length;
      t.score = t.marks.reduce((sum, r) => sum + r.filter((m) => m === true).length, 0);
    }
    s.phase = "scores";
  }

  async alarm() {
    const s = this.state;
    if (!s) return;
    if (s.advanceAt && Date.now() >= s.advanceAt - 50) {
      if (s.phase === "question") this.nextQuestion();
      s.advanceAt = null;
      await this.save();
      this.broadcast();
      return;
    }
    if (!this.isAlive()) {
      for (const ws of this.ctx.getWebSockets()) {
        try {
          ws.close(4004, "Room verlopen");
        } catch {}
      }
      this.state = null;
      await this.ctx.storage.deleteAll();
      return;
    }
    await this.scheduleAlarm();
  }

  async save() {
    this.state.updated = Date.now();
    await this.ctx.storage.put("state", this.state);
    await this.scheduleAlarm();
  }

  async scheduleAlarm() {
    const s = this.state;
    const at = s.advanceAt || s.updated + ROOM_TTL_MS + 1000;
    await this.ctx.storage.setAlarm(at);
  }

  // ------------------------------------------------------------ views

  view(att) {
    const s = this.state;
    const isTV = att.role === "tv";
    const quiz = this.quiz;
    const roundData = quiz.rounds[s.round];
    const showAnswers = s.phase === "review" || s.phase === "scores" || s.phase === "end";

    const teams = s.teams.map((t) => {
      const own = t.id === att.teamId;
      const canSee = own || (isTV && showAnswers);
      return {
        id: t.id,
        name: t.name,
        score: t.score,
        lastRoundScore: t.lastRoundScore,
        answered: s.phase === "question" ? t.answers[s.round][s.q] != null : null,
        reviewDone: t.reviewDone[s.round],
        markedCount: t.marks[s.round].filter((m) => m != null).length,
        answers: canSee ? t.answers[s.round] : null,
        marks: canSee ? t.marks[s.round] : null,
        currentAnswer: own && s.phase === "question" ? t.answers[s.round][s.q] : null,
      };
    });

    return {
      type: "state",
      code: s.code,
      phase: s.phase,
      round: s.round,
      q: s.q,
      title: quiz.title,
      quizRef: s.quizRef || "standaard",
      totalRounds: quiz.rounds.length,
      perRound: roundData.questions.length,
      totalQuestions: quiz.rounds.reduce((n, r) => n + r.questions.length, 0),
      maxTeams: quiz.maxTeams,
      topic: roundData.topic,
      nextTopic: quiz.rounds[s.round + 1]?.topic || null,
      topics: quiz.rounds.map((r) => r.topic),
      question: s.phase === "question" ? roundData.questions[s.q].q : null,
      advanceAt: s.advanceAt,
      review: showAnswers ? roundData.questions : null,
      teams,
      you: att.teamId,
    };
  }

  sendView(ws) {
    try {
      ws.send(JSON.stringify(this.view(ws.deserializeAttachment() || { role: "player" })));
    } catch {}
  }

  broadcast() {
    for (const ws of this.ctx.getWebSockets()) this.sendView(ws);
  }
}
