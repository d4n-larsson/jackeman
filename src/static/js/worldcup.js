// #/worldcup: the FIS World Cup this season, as the server last read it from fis-ski.com: each race's top
// ten, newest first, and the overall, distance and sprint standings, for men or women.
import { api, h, locale, put, raceName, show, t } from "./ui.js";
import { nation } from "./flags.js";
import { icon } from "./icons.js";

// A FIS name as people write it: "ANDERSSON Ebba" is "Ebba Andersson", "DEL RIO Gina" is "Gina Del Rio";
// a team, "SWEDEN 1", is "Sweden 1".
const cap = (w) => w.toLowerCase().replace(/(^|[-'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
export function fisName(name) {
  const words = name.split(/\s+/).filter(Boolean);
  const upper = (w) => /\p{L}/u.test(w) && w === w.toUpperCase();
  if (words.every((w) => upper(w) || !/\p{L}/u.test(w))) return words.map(cap).join(" ");
  return [...words.filter((w) => !upper(w)), ...words.filter(upper).map(cap)].join(" ");
}

const KINDS = [["overall", "Overall"], ["distance", "Distance"], ["sprint", "Sprint"]];
const day = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" });

function raceCardOf(race) {
  const name = raceName({ name: `${race.place}, ${race.title.replace(/ Final\b/, "").replace(" Classic/Free", "")}` });
  const row = (p) => h("tr", {}, h("td", { class: "num" }, p.rank), h("td", {}, fisName(p.name)),
    h("td", {}, nation(p.nation)), h("td", { class: "num muted" }, p.time));
  return h("div", { class: "card" },
    h("strong", {}, name),
    h("div", { class: "muted small" }, day.format(new Date(race.start))),
    h("table", {}, h("tbody", {}, race.top.slice(0, 3).map(row))),
    race.top.length > 3 ? h("details", {}, h("summary", { class: "small" }, t("Top {n}", { n: race.top.length })),
      h("table", {}, h("tbody", {}, race.top.slice(3).map(row)))) : null);
}

// FIS's "After Men's 5km ... (11/41)" as "After 11 of 41 races"; as it is when it says otherwise.
function afterRaces(asOf) {
  const m = asOf.match(/\((\d+)\/(\d+)\)\s*$/);
  return m ? t("After {n} of {total} races", { n: m[1], total: m[2] }) : asOf;
}

function standingsTable(s, kind, all) {
  const rows = s.rows.filter((r) => r[kind] !== null).sort((a, b) => a[kind] - b[kind]);
  if (!rows.length) return h("p", { class: "muted" }, t("No standings yet."));
  const shown = all ? rows : rows.slice(0, 30);
  return h("div", { class: "scroll" }, h("table", {},
    h("thead", {}, h("tr", {}, h("th", { class: "num" }, "#"), h("th", {}, t("Name")), h("th", {}, t("Nation")),
      h("th", { class: "num" }, t("Points")))),
    h("tbody", {}, shown.map((r) => h("tr", { class: r.nation === "SWE" ? "mine" : null },
      h("td", { class: "num" }, r[kind]), h("td", {}, fisName(r.name)), h("td", {}, nation(r.nation)),
      h("td", { class: "num" }, r[`${kind}_points`]))))));
}

export async function viewWorldCup() {
  const wc = await api("GET", "/api/worldcup");
  let gender = sessionStorage.getItem("jackeman-wc-gender") || "men";
  let kind = sessionStorage.getItem("jackeman-wc-kind") || "overall";
  let all = false;
  const body = h("div", {});
  const chips = (label, options, current, set) => h("div", { class: "chips", role: "group", "aria-label": t(label) },
    options.map(([v, text]) => h("button", {
      type: "button", class: v === current ? "on" : null, "aria-pressed": String(v === current), onclick: () => set(v),
    }, t(text))));
  const draw = () => {
    const s = wc[gender];
    const races = wc.races.filter((r) => r.title.startsWith(gender === "men" ? "Men's" : "Women's"));
    put(body,
      chips("Show", [["men", "Men"], ["women", "Women"]], gender, (v) => {
        gender = v; all = false; sessionStorage.setItem("jackeman-wc-gender", v); draw();
      }),
      h("h2", {}, icon("standings"), " ", t("Standings")),
      chips("Standings", KINDS, kind, (v) => { kind = v; sessionStorage.setItem("jackeman-wc-kind", v); draw(); }),
      s.as_of ? h("p", { class: "muted small" }, afterRaces(s.as_of)) : null,
      h("div", { class: "card" }, standingsTable(s, kind, all),
        !all && s.rows.filter((r) => r[kind] !== null).length > 30
          ? h("button", { type: "button", class: "quiet", onclick: () => { all = true; draw(); } }, t("Show all")) : null),
      h("h2", {}, icon("trophy"), " ", t("Results")),
      races.length ? races.map(raceCardOf) : h("p", { class: "muted" }, t("No results yet.")));
  };
  draw();
  show(h("h1", {}, t("World Cup")),
    body,
    h("p", { class: "muted small" }, t("From FIS, read every half hour: "),
      h("a", { href: "https://www.fis-ski.com/DB/cross-country/calendar-results.html?sectorcode=CC&categorycode=WC" }, "fis-ski.com")));
}
