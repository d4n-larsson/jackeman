// #/championship: three questions about the whole championship, answered before its first race starts
// and scored once every race is done. Before the close a form; after it the answers and how they stand.
import { api, closesIn, every, fmtLocal, guarded, h, notice, rerender, show, t } from "./ui.js";
import { nationName } from "./flags.js";
import { icon } from "./icons.js";

// The points of each answer, as the server scores them once the championship is settled.
function pointsOf(q) {
  const { mine, outcome } = q;
  const medals = mine.swe_medals === null ? 0
    : mine.swe_medals === outcome.swe_medals ? 10 : Math.abs(mine.swe_medals - outcome.swe_medals) === 1 ? 5 : 0;
  return {
    golds: mine.golds !== null && outcome.golds.includes(mine.golds) ? 10 : 0,
    swe_medals: medals,
    nation: mine.nation !== null && outcome.nations.includes(mine.nation) ? 10 : 0,
  };
}

export async function viewChampionship() {
  const q = await api("GET", "/api/championship");
  const head = [h("h1", {}, t("Championship questions")),
    h("p", { class: "muted" }, t("Three questions about the whole championship. Answer before the first race starts; they are scored when the last race is done."))];
  if (!q.closes_ms) return show(head, notice(t("No championship is on the calendar yet.")));
  return show(head, q.open ? form(q) : answers(q));
}

function form(q) {
  const skierName = (code) => { const s = q.skiers.find((x) => x.fis_code === code); return s ? `${s.name} (${s.nation})` : code; };
  const none = (text) => h("option", { value: "" }, text);
  const golds = h("select", { id: "q-golds" }, none(t("Not answered")),
    q.skiers.map((s) => h("option", { value: s.fis_code, selected: s.fis_code === q.mine.golds }, skierName(s.fis_code))));
  const medals = h("input", { id: "q-medals", type: "number", min: "0", inputmode: "numeric", value: q.mine.swe_medals ?? "" });
  const nations = [...q.nations].sort((a, b) => nationName(a).localeCompare(nationName(b)));
  const nation = h("select", { id: "q-nation" }, none(t("Not answered")),
    nations.map((c) => h("option", { value: c, selected: c === q.mine.nation }, nationName(c))));
  const clock = h("strong", {}, closesIn(q.closes_ms));
  every(1000, () => { if (Date.now() >= q.closes_ms) rerender(); else clock.textContent = closesIn(q.closes_ms); });
  const box = h("form", { class: "card questions" },
    h("p", { class: "banner" }, icon("clock"), " ", t("Closes in"), " ", clock, h("span", { class: "muted small" }, ` · ${fmtLocal(q.closes_ms)}`)),
    question("q-golds", t("Who wins the most individual golds?"), t("10 points. A shared most counts."), golds),
    question("q-medals", t("How many medals does Sweden take?"), t("10 points exactly right, 5 points one off. Relays count."), medals),
    question("q-nation", t("Which nation tops the medal table?"), t("10 points. Golds first, then silvers, then bronzes."), nation),
    h("div", { class: "row" }, h("button", { type: "submit" }, t("Save answers"))));
  box.addEventListener("submit", guarded(box, async () => {
    const n = medals.value.trim();
    await api("PUT", "/api/championship", {
      golds: golds.value || null, swe_medals: n === "" ? null : Number(n), nation: nation.value || null,
    });
    box.querySelector(":scope > .done")?.remove();
    box.append(h("p", { class: "notice done", role: "status" }, icon("check"), " ", t("Answers saved. You can change them until the first race starts.")));
  }));
  return box;
}

function question(id, text, hint, control) {
  return h("div", { class: "question" }, h("label", { for: id }, text), h("p", { class: "muted small" }, hint), control);
}

function answers(q) {
  const skier = (code) => { const s = q.skiers.find((x) => x.fis_code === code); return s ? `${s.name} (${s.nation})` : code; };
  const list = (codes, name) => (codes.length ? codes.map(name).join(", ") : "–");
  const pts = q.settled ? pointsOf(q) : null;
  const row = (text, mine, now, key) => h("tr", {}, h("td", {}, text), h("td", {}, mine), h("td", {}, now),
    pts ? h("td", { class: "num" }, pts[key]) : null);
  return [
    q.settled ? h("p", { class: "banner" }, icon("trophy"), " ", t("The championship is done: {n} points from these questions.", { n: q.my_points }))
      : h("p", { class: "banner" }, icon("races"), " ", t("The answers are closed. They are scored when the last race is done.")),
    h("div", { class: "card scroll" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, t("Question")), h("th", {}, t("Your answer")), h("th", {}, t(q.settled ? "Answer" : "So far")),
        pts ? h("th", { class: "num" }, t("Points")) : null)),
      h("tbody", {},
        row(t("Most individual golds"), q.mine.golds === null ? "–" : skier(q.mine.golds), list(q.outcome.golds, skier), "golds"),
        row(t("Swedish medals"), q.mine.swe_medals ?? "–", String(q.outcome.swe_medals), "swe_medals"),
        row(t("Top of the medal table"), q.mine.nation === null ? "–" : nationName(q.mine.nation), list(q.outcome.nations, nationName), "nation")))),
  ];
}
