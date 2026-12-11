// Je eigen quizzen: bewaard op dit apparaat én in je grienberger.net-account,
// zodat je ze ook op de tv (of een ander apparaat) terugziet.
import { parseQuiz, countQuestions } from "/quizformat.js";

const KEY = "pubquiz-quizzes";
const SEL = "pubquiz-selected";
const TOMBSTONE_DAYS = 90;
export const STANDARD_ID = "standaard";

const listeners = new Set();
export const onQuizzesChange = (f) => listeners.add(f);
const notify = () => listeners.forEach((f) => { try { f(); } catch (e) { console.error(e); } });

// alles, inclusief verwijderde (die onthouden we even, zodat ze niet terugkomen vanaf een ander apparaat)
function loadAll() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(a) ? a.filter((q) => q && typeof q.id === "string") : [];
  } catch { return []; }
}
function saveAll(all, { quiet = false } = {}) {
  localStorage.setItem(KEY, JSON.stringify(all));
  if (!quiet) window.GGAccount?.changed();
  notify();
}

export function listQuizzes() {
  return loadAll().filter((q) => !q.deleted).sort((a, b) => b.updated - a.updated);
}
export function getQuiz(id) {
  return loadAll().find((q) => q.id === id && !q.deleted) || null;
}
export function saveQuiz(id, text) {
  const all = loadAll();
  const now = Date.now();
  const i = all.findIndex((q) => q.id === id);
  const item = { id, text, updated: now, created: i >= 0 ? all[i].created || now : now };
  if (i >= 0) all[i] = item; else all.push(item);
  saveAll(all);
  return item;
}
export function newQuiz(text) {
  return saveQuiz(Math.random().toString(36).slice(2, 10), text);
}
export function deleteQuiz(id) {
  const all = loadAll().map((q) => (q.id === id ? { id, deleted: true, updated: Date.now() } : q));
  saveAll(all);
  if (selectedId() === id) selectQuiz(STANDARD_ID);
}

export function selectedId() {
  const id = localStorage.getItem(SEL) || STANDARD_ID;
  return id === STANDARD_ID || getQuiz(id) ? id : STANDARD_ID;
}
export function selectQuiz(id) {
  localStorage.setItem(SEL, id);
  notify();
}

// Titel, aantallen en fouten van een opgeslagen quiz.
export function describe(item) {
  const { quiz, errors } = parseQuiz(item.text);
  return { title: quiz.title, rounds: quiz.rounds.length, questions: countQuestions(quiz), errors, quiz };
}

// Samenvoegen met de versie in je account: per quiz wint de laatst gewijzigde.
function merge(server) {
  const byId = new Map(loadAll().map((q) => [q.id, q]));
  for (const q of Array.isArray(server?.quizzes) ? server.quizzes : []) {
    if (!q || typeof q.id !== "string") continue;
    const mine = byId.get(q.id);
    if (!mine || (q.updated || 0) > (mine.updated || 0)) byId.set(q.id, q);
  }
  const cutoff = Date.now() - TOMBSTONE_DAYS * 86400000;
  const all = [...byId.values()].filter((q) => !q.deleted || q.updated > cutoff);
  saveAll(all, { quiet: true });
  return { quizzes: all };
}

let started = false;
export function initAccount() {
  if (started) return;
  started = true;
  const go = () => window.GGAccount.init({ game: "pubquiz", snapshot: () => ({ quizzes: loadAll() }), merge, badge: false });
  if (window.GGAccount) go(); else addEventListener("ggaccount:ready", go, { once: true });
}

// een ander tabblad (bijv. de tv) ziet wijzigingen meteen
addEventListener("storage", (e) => { if (e.key === KEY || e.key === SEL) notify(); });
