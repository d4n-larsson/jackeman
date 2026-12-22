// The races. A race page leads with what the user can do at that moment: bet before the start, see their
// podium and their groups' picks while it runs, their points once it is finished. Then the full schedule.
import {
  api, byBibThenName, closesIn, every, fmtDuration, fmtLocal, fmtVenue, h, isOpen, notice, pickPoints, put, raceKind, raceName,
  rerender, show, t, wcChip,
} from "./ui.js";
import { picker, upsetTag } from "./picker.js";
import { calendar } from "./calendar.js";
import { courseSection } from "./course.js";
import { flag, nation } from "./flags.js";
import { avatar, openCard, paint } from "./skier.js";
import { icon } from "./icons.js";

// A message for the next drawing of a race page, after its bet was saved or withdrawn.
let flash = null;

export function betBadge(r) {
  if (r.status === "finished") {
    return r.my_points === null ? h("span", { class: "badge" }, t("no bet"))
      : h("span", { class: "badge good" }, icon("trophy"), t("{n} points", { n: r.my_points }));
  }
  if (r.status === "cancelled") return h("span", { class: "badge bad" }, t("cancelled"));
  if (r.status === "running") return h("span", { class: "badge" }, t(r.my_bet ? "bet placed · running" : "running"));
  if (r.my_bet) return h("span", { class: "badge good" }, icon("check"), t("bet placed"));
  if (r.entries >= 3) {
    // Orange only on the last day: a calm list until a race is about to close.
    const soon = r.start_ms - Date.now() < 86400000;
    return h("span", { class: soon ? "badge warn" : "badge" }, icon("clock"), h("span", { "data-closes": r.start_ms }, t("closes in {time}", { time: closesIn(r.start_ms) })));
  }
  return h("span", { class: "badge" }, t("start list to come"));
}

export function raceCard(r) {
  return h("a", { class: "card", href: `/#/race/${r.id}` },
    h("div", { class: "row spread" }, h("strong", {}, raceName(r)), betBadge(r)),
    h("div", { class: "muted small" }, `${r.venue} (${r.country}) · ${raceKind(r)}`),
    h("div", { class: "small" }, fmtLocal(r.start_ms), h("span", { class: "muted" }, " · " + t("{time} local", { time: fmtVenue(r.start_ms, r.zone) }))));
}

// #/races: the season as a calendar (the default) or a list, with filters for men and women.
export async function viewSchedule() {
  const races = await api("GET", "/api/races");
  let gender = localStorage.getItem("jackeman-gender") || "all";
  let view = localStorage.getItem("jackeman-races-view") || "calendar";
  const body = h("div", {});
  const views = h("div", { class: "chips", role: "group", "aria-label": t("View") });
  const genders = h("div", { class: "chips", role: "group", "aria-label": t("Show") });
  const chip = (value, current, text, set) => h("button", {
    type: "button", class: value === current ? "on" : null, "aria-pressed": String(value === current), onclick: () => set(value),
  }, text);
  const draw = () => {
    const shown = races.filter((r) => gender === "all" || r.gender === gender);
    put(views, chip("calendar", view, [icon("calendar"), t("Calendar")], (v) => { view = v; localStorage.setItem("jackeman-races-view", v); draw(); }),
      chip("list", view, [icon("races"), t("List")], (v) => { view = v; localStorage.setItem("jackeman-races-view", v); draw(); }));
    put(genders, [["all", "All"], ["men", "Men"], ["women", "Women"]].map(([v, text]) =>
      chip(v, gender, t(text), (g) => { gender = g; localStorage.setItem("jackeman-gender", g); draw(); })));
    if (view === "calendar") {
      put(body, calendar(shown));
      return;
    }
    const upcoming = shown.filter((r) => r.status === "scheduled" || r.status === "running");
    const done = shown.filter((r) => r.status === "finished" || r.status === "cancelled").reverse();
    put(body,
      h("h2", {}, icon("clock"), " ", t("Upcoming")),
      upcoming.length ? upcoming.map(raceCard) : h("p", { class: "muted" }, t("No upcoming races.")),
      done.length ? [h("h2", {}, icon("trophy"), " ", t("Finished")), done.map(raceCard)] : null);
  };
  draw();
  show(h("h1", {}, t("Races")), h("div", { class: "row spread" }, views, genders), body);
}

// #/race/{id}.
export async function viewRace(id) {
  const race = await api("GET", `/api/races/${id}`);
  const entries = [...race.entries].sort(byBibThenName);
  const byId = new Map(race.entries.map((e) => [e.id, e]));
  const started = race.status !== "scheduled" || Date.now() >= race.start_ms;
  const parts = [
    h("h1", {}, raceName(race)),
    h("p", { class: "muted" }, `${race.venue} (${race.country}) · ${raceKind(race)}`),
    h("p", {}, fmtLocal(race.start_ms), h("span", { class: "muted" }, " · " + t("{time} at the venue", { time: fmtVenue(race.start_ms, race.zone) }))),
  ];
  if (flash && flash.id === id) parts.push(flash.node);
  flash = null;
  if (!started && entries.length >= 3) {
    const clock = h("strong", { class: "countdown" }, fmtDuration(race.start_ms - Date.now()));
    every(1000, () => {
      if (Date.now() >= race.start_ms) rerender();
      else clock.textContent = fmtDuration(race.start_ms - Date.now());
    });
    parts.push(h("p", { class: "banner" }, icon("clock"), " ", t("Betting closes in"), " ", clock));
    const missing = race.my_bet ? ["first", "second", "third"].filter((k) => !byId.has(race.my_bet[k])) : [];
    if (missing.length) {
      parts.push(notice(t("Your pick for {places} is no longer in the race: change your bet.", { places: missing.map((k) => t(k)).join(t(" and ")) })));
    }
    parts.push(courseSection(race.course), picker(race, entries, (text) => afterBet(race, text)));
  } else if (!started) {
    parts.push(notice(t("Betting opens when the start list is in.")));
  } else if (race.status === "cancelled") {
    parts.push(notice(t("This race was cancelled: its bets count as not placed.")));
  } else {
    const ranks = race.status === "finished" ? new Map((race.results || []).map((x) => [x.entry_id, x.rank])) : null;
    if (race.my_bet) parts.push(podium(race, byId, ranks));
    else parts.push(h("p", { class: "muted" }, t("You did not bet on this race.")));
    if (!ranks) parts.push(h("p", { class: "banner" }, icon("races"), " ", t("The race is on. Your points come with the results.")));
    parts.push(await groupPicks(race, byId, ranks));
    if (ranks) parts.push(h("h2", {}, icon("trophy"), " ", t("Results")), h("div", { class: "card scroll" }, resultsTable(race, byId)));
  }
  if (started || entries.length < 3) parts.push(courseSection(race.course));
  const ranked = entries.some((e) => e.wc_rank !== null);
  const bibs = entries.some((e) => e.bib !== null);
  const list = entries.length ? h("div", { class: "card scroll" }, h("table", {},
    h("thead", {}, h("tr", {}, bibs ? h("th", {}, t("Bib")) : null, h("th", {}, t("Name")), h("th", {}, t("Nation")), ranked ? h("th", {}, t("World Cup rank")) : null)),
    h("tbody", {}, entries.map((e) => h("tr", {}, bibs ? h("td", {}, e.bib === null ? "" : e.bib) : null, h("td", {}, skierName(e, race)), h("td", {}, nation(e.nation)),
      ranked ? h("td", {}, wcChip(e, race)) : null)))))
    : h("p", { class: "muted" }, t("No start list yet."));
  const picking = !started && entries.length >= 3;
  const listTitle = t("Start list ({n})", { n: entries.length });
  if (started && entries.length) parts.push(h("details", {}, h("summary", {}, listTitle), list));
  else if (!picking) parts.push(h("h2", {}, listTitle), list);
  show(parts);
  paint(document.getElementById("main"));
}

// A skier's name with their photo, opening their card; a team's name as it is.
function skierName(e, race) {
  if (!e.fis_code) return e.name;
  return h("button", { type: "button", class: "skier-link", onclick: () => openCard(e.fis_code, race.id) }, avatar(e), e.name);
}

// The user's picks as a podium, with each pick's points once the race is finished.
function podium(race, byId, ranks) {
  const step = (k, place) => {
    const e = byId.get(race.my_bet[k]);
    const rank = ranks ? ranks.get(race.my_bet[k]) : null;
    const upset = longshot(race, race.my_bet[k]) && rank >= 1 && rank <= 3 ? 3 : 0;
    const pts = ranks ? pickPoints(place, rank) + upset : null;
    return h("div", { class: `step p${place}` },
      e ? avatar(e, "medium") : null,
      h("div", { class: "who" }, e ? e.name : t("no longer in the race"), longshot(race, race.my_bet[k]) ? upsetTag() : null),
      h("div", { class: "muted small" }, e ? nation(e.nation) : ""),
      pts === null ? null : h("span", { class: "badge" + (pts ? " good" : "") }, t("{n} points", { n: pts })),
      h("div", { class: "pl" }, place));
  };
  const swede = race.my_bet.swede === null ? null : byId.get(race.my_bet.swede);
  const swedePts = ranks && swede ? swedePoints(race, swede.id, ranks) : null;
  const perfect = ranks && [["first", 1], ["second", 2], ["third", 3]].every(([k, place]) => ranks.get(race.my_bet[k]) === place);
  return h("div", { class: "card" },
    h("div", { class: "row spread" }, h("strong", {}, t("Your podium")),
      race.my_points === null ? null : h("strong", { class: "score" }, icon("trophy"), " ", t("{n} points", { n: race.my_points }))),
    h("div", { class: "podium" }, step("second", 2), step("first", 1), step("third", 3)),
    perfect ? h("p", { class: "swede-line" }, icon("trophy"), " ", t("Perfect podium!"), h("span", { class: "badge good" }, t("{n} points", { n: 5 }))) : null,
    swede ? h("p", { class: "swede-line" }, h("span", { class: "muted" }, t("Best Swede") + ": "), skierName(swede, race),
      swedePts === null ? null : h("span", { class: "badge" + (swedePts ? " good" : "") }, t("{n} points", { n: swedePts }))) : null);
}

function longshot(race, id) {
  return (race.longshots || []).includes(id);
}

// The points of a best-Swede pick: 3 when the pick has the best rank among the race's Swedes.
function swedePoints(race, pick, ranks) {
  const best = Math.min(...race.swedes.map((id) => ranks.get(id)).filter((r) => typeof r === "number"));
  return ranks.get(pick) === best ? 3 : 0;
}

function resultsTable(race, byId) {
  return h("table", {},
    h("thead", {}, h("tr", {}, h("th", {}, t("Rank")), h("th", {}, t("Name")), h("th", {}, t("Nation")))),
    h("tbody", {}, (race.results || []).map((x) => {
      const e = byId.get(x.entry_id);
      return h("tr", {}, h("td", {}, typeof x.rank === "number" ? x.rank : x.rank.toUpperCase()), h("td", {}, e ? skierName(e, race) : "?"), h("td", {}, e ? nation(e.nation) : ""));
    })));
}

// What the members of the user's groups picked, once betting has closed.
async function groupPicks(race, byId, ranks) {
  const groups = await api("GET", "/api/groups");
  if (!groups.length) {
    return h("p", { class: "muted small" }, t("Make a group to see your friends' picks here."), " ", h("a", { href: "/#/friends" }, t("Friends")));
  }
  const lists = await Promise.all(groups.map((g) => api("GET", `/api/groups/${g.id}/races/${race.id}/bets`).catch(() => [])));
  const bets = [...new Map(lists.flat().map((b) => [b.user_id, b])).values()]
    .sort((a, b) => (b.points ?? -1) - (a.points ?? -1) || a.nickname.localeCompare(b.nickname));
  const n = (id) => { const e = byId.get(id); return e ? h("span", { class: "skier" }, flag(e.nation), " ", e.name) : t("(gone)"); };
  const asks = race.swedes.length > 0;
  return [h("h2", {}, icon("groups"), " ", t("Your friends' picks")), bets.length ? h("div", { class: "card scroll" }, h("table", {},
    h("thead", {}, h("tr", {}, h("th", {}, t("Who")), ranks ? h("th", { class: "num" }, t("Points")) : null,
      h("th", {}, t("1st")), h("th", {}, t("2nd")), h("th", {}, t("3rd")), asks ? h("th", {}, t("Best Swede")) : null)),
    h("tbody", {}, bets.map((b) => h("tr", {}, h("td", {}, b.nickname), ranks ? h("td", { class: "num" }, b.points ?? "–") : null,
      h("td", {}, n(b.first)), h("td", {}, n(b.second)), h("td", {}, n(b.third)),
      asks ? h("td", {}, b.swede === null ? "–" : n(b.swede)) : null)))))
    : h("p", { class: "muted" }, t("None of your friends bet on this race."))];
}

// What to do after a bet: the next open race without one.
async function afterBet(race, text) {
  const races = await api("GET", "/api/races");
  const next = races.find((r) => r.id !== race.id && isOpen(r) && !r.my_bet);
  flash = {
    id: race.id,
    node: h("div", { class: "card done", role: "status" },
      h("strong", {}, text),
      next ? h("p", {}, t("Next to bet on:"), " ", h("a", { href: `/#/race/${next.id}` }, raceName(next)),
        ` (${t("closes in {time}", { time: closesIn(next.start_ms) })})`)
        : h("p", { class: "muted small" }, t("You have bet on every open race."))),
  };
  rerender();
}
