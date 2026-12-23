// Shared by every view: building elements, the API, errors, cleanup between views, formatting, language.
import { sv } from "./sv.js";
import { icon } from "./icons.js";

// The language: Swedish unless the user chose English on their profile.
export const lang = localStorage.getItem("jackeman-lang") === "en" ? "en" : "sv";
export const locale = lang === "sv" ? "sv-SE" : "en-GB";
document.documentElement.lang = lang;

// Falling snow behind the page, unless the user turned it off on their profile (kept in this browser).
export const snowOn = () => localStorage.getItem("jackeman-snow") !== "off";
export function setSnow(on) {
  if (on) localStorage.removeItem("jackeman-snow");
  else localStorage.setItem("jackeman-snow", "off");
  document.documentElement.toggleAttribute("data-no-snow", !on);
}
setSnow(snowOn());

// A text in the user's language: the English text is the key, its Swedish one comes from sv.js (English
// when it has none). {name} in the text is replaced by vars.name.
//     t("Hi {name}", { name: "Anna" }) is "Hej Anna" in Swedish
export function t(text, vars) {
  const s = (lang === "sv" && sv[text]) || text;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

export const session = { me: null };
export const main = document.getElementById("main");
let cleanups = [];
let router = () => {};

export function setRouter(fn) {
  router = fn;
}

// Draws the current view again, from fresh data.
export function rerender() {
  router();
}

export function runCleanups() {
  for (const fn of cleanups) fn();
  cleanups = [];
}

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "value" || k === "checked" || k === "disabled" || k === "selected") el[k] = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : String(kid));
  }
  return el;
}

export async function api(method, path, body) {
  const opts = { method, headers: { Accept: "application/json" }, credentials: "same-origin" };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const r = await fetch(path, opts);
  if (r.status === 204) return null;
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const e = new Error(t((data && data.detail) || r.statusText || "request failed"));
    e.status = r.status;
    throw e;
  }
  return data;
}

// Sets an element's children: nested lists flattened, null and false left out.
export function put(el, ...kids) {
  el.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
}

export function show(...kids) {
  put(main, ...kids);
}

export function notice(text, kind) {
  return h("p", { class: "notice" + (kind ? " " + kind : ""), role: kind === "error" ? "alert" : null }, text);
}

// Runs an action from a button or form, showing its error next to it.
export function guarded(where, fn) {
  return async (ev) => {
    if (ev) ev.preventDefault();
    const old = where.querySelector(":scope > .error");
    if (old) old.remove();
    try {
      await fn(ev);
    } catch (e) {
      where.append(notice(e.message, "error"));
    }
  };
}

export function onCleanup(fn) {
  cleanups.push(fn);
}

export const pad = (n) => String(n).padStart(2, "0");

export function fmtLocal(ms) {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(ms);
}

export function fmtVenue(ms, zone) {
  try {
    return new Intl.DateTimeFormat(locale, {
      hour: "2-digit", minute: "2-digit", timeZone: zone, timeZoneName: "short",
    }).format(ms);
  } catch (e) {
    return "";
  }
}

export function fmtDuration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const rest = `${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return d > 0 ? `${d}d ${rest}` : rest;
}

// A race's name in the user's language. Names are stored in English ("Falun, Men's Sprint Free"); the
// Swedish one is made from it phrase by phrase, and a word not listed here stays as it is.
// ponytail: phrase rules over the stored name; store a Swedish name per race if imported names vary more.
//     raceName({ name: "Falun, Men's Relay 4 × 7.5 km" }) is "Falun, herrarnas stafett 4 × 7,5 km" in Swedish
const SV_RACE_NAME = [
  [/\bMen's /g, "herrarnas "], [/\bWomen's /g, "damernas "],
  [/\bTeam Sprint\b/g, "teamsprint"], [/\bSprint\b/g, "sprint"], [/\bSkiathlon\b/g, "skiathlon"],
  [/\bMass Start\b/g, "masstart"], [/\bRelay\b/g, "stafett"], [/\bPursuit\b/g, "jaktstart"],
  [/\bInterval Start\b/g, "intervallstart"], [/(\d) km C\b/g, "$1 km K"],
  [/ Classic(?=,)/g, " klassisk"], [/ Classic$/, ", klassisk"], [/ Free(?=,)/g, " fristil"], [/ Free$/, ", fristil"],
  [/(\d)\.(\d)/g, "$1,$2"],
];
export const raceName = (r) => (lang === "sv" ? SV_RACE_NAME.reduce((s, [re, to]) => s.replace(re, to), r.name) : r.name);

// A value such as mass_start as words in the user's language.
export const label = (s) => t(String(s).replace(/_/g, " "));
export const raceKind = (r) => `${label(r.gender)} · ${label(r.format)} · ${label(r.technique)}`;

// The points of a pick, as the server scores it.
export function pickPoints(place, rank) {
  if (typeof rank !== "number") return 0;
  if (rank === place) return 5;
  return rank >= 1 && rank <= 3 ? 2 : 0;
}

export function byBibThenName(a, b) {
  if (a.bib !== null && b.bib !== null) return a.bib - b.bib || a.name.localeCompare(b.name);
  if (a.bib !== null) return -1;
  if (b.bib !== null) return 1;
  return a.name.localeCompare(b.name);
}

// How long until ms, short: "2 d 4 h", "3 h 12 min", "4 min", "45 s".
export function closesIn(ms) {
  const s = Math.max(0, Math.floor((ms - Date.now()) / 1000));
  if (s >= 86400) return `${Math.floor(s / 86400)} d ${Math.floor((s % 86400) / 3600)} h`;
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  if (s >= 60) return `${Math.floor(s / 60)} min`;
  return `${s} s`;
}

// A burst of amber sparks from the middle of an element, gone in under a second: a small cheer when a pick
// lands (from its row's place badge). Nothing for those who ask for less motion. Positions go through the DOM: the pages' policy refuses
// style attributes.
export function sparks(el) {
  if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = el.getBoundingClientRect();
  const burst = h("div", { class: "sparks", "aria-hidden": "true" });
  burst.style.setProperty("left", `${box.left + box.width / 2}px`);
  burst.style.setProperty("top", `${box.top + box.height / 2}px`);
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * 2 * Math.PI + Math.random() * 0.5;
    const far = 44 + Math.random() * 40;
    const spark = h("i", { class: i % 3 === 0 ? "star" : null });
    spark.style.setProperty("--dx", `${Math.cos(angle) * far}px`);
    spark.style.setProperty("--dy", `${Math.sin(angle) * far + 10}px`);
    spark.style.setProperty("animation-delay", `${Math.random() * 80}ms`);
    burst.append(spark);
  }
  document.body.append(burst);
  setTimeout(() => burst.remove(), 900);
}

// Calls fn every ms until the view changes.
export function every(ms, fn) {
  const timer = setInterval(fn, ms);
  onCleanup(() => clearInterval(timer));
}

// Whether betting on a race from the list is open now.
export const isOpen = (r) => r.status === "scheduled" && r.start_ms > Date.now() && r.entries >= 3;

// Which World Cup standings a race's entries are ranked in ("" for relays and team sprints).
export const wcStandings = (raceFormat) =>
  raceFormat === "sprint" ? "sprint" : (raceFormat === "relay" || raceFormat === "team_sprint" ? "" : "distance");

// An entry's World Cup rank as a small chip, with what it means on hover; nothing without a rank.
export function wcChip(entry, race) {
  if (entry.wc_rank === null || entry.wc_rank === undefined) return h("span", { class: "wc none" });
  const kind = t(wcStandings(race.format));
  const asOf = race.wc_as_of ? t(" (as of {date})", { date: race.wc_as_of }) : "";
  return h("span", {
    class: "wc" + (entry.wc_rank <= 3 ? " wc-best" : ""),
    title: t("Number {rank} in the World Cup {kind} standings", { rank: entry.wc_rank, kind }) + asOf,
    "aria-label": t("World Cup {kind} rank {rank}", { rank: entry.wc_rank, kind }),
  }, t("WC {rank}", { rank: entry.wc_rank }));
}

// ---------------------------------------------------------------- components
// Pieces the views share, so their look changes in one place (with their rules in app.css).

// A dropdown: a select in a box with the app's chevron, as wide as its longest choice. options are
// [value, text] pairs, value the chosen one; attrs go on the select (name, id, aria-label, onchange).
// The box's value is the select's, so it reads like a select.
//     dropdown([["sv", "Svenska"], ["en", "English"]], "sv", { name: "lang" }).value is "sv"
export function dropdown(options, value, attrs) {
  const select = h("select", attrs, options.map(([v, text]) => h("option", { value: v, selected: v === value }, text)));
  const box = h("span", { class: "dropdown" }, select, icon("chevron"));
  Object.defineProperty(box, "value", { get: () => select.value, set: (v) => { select.value = v; } });
  return box;
}
