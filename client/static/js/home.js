// Home: what to do next. Bets to place before they close come first, then the bets that can still change,
// races waiting for results, the latest points, and where the user stands.
import { api, closesIn, every, h, isOpen, raceName, rerender, session, show, t } from "./ui.js";
import { raceCard } from "./races.js";
import { icon } from "./icons.js";

function section(title, name, races, empty, hint) {
  if (!races.length && !empty) return null;
  return [
    h("h2", {}, icon(name), " ", t(title), races.length ? h("span", { class: "count" }, races.length) : null),
    hint && races.length ? h("p", { class: "muted small" }, t(hint)) : null,
    races.length ? races.map((r) => raceCard(r)) : (empty ? h("p", { class: "muted" }, empty) : null),
  ];
}

function howItWorks(races) {
  if (localStorage.getItem("jackeman-howto") || races.some((r) => r.my_bet)) return null;
  const card = h("div", { class: "card howto" },
    h("strong", {}, t("How it works")),
    h("ol", {},
      h("li", {}, t("Pick first, second and third for a race. You can change your picks until the start.")),
      h("li", {}, t("Exact place: 5 points. On the podium, other place: 2 points. Up to 15 a race.")),
      h("li", {}, t("Extra points: pick the best Swede in a race (3), and answer the championship questions before the first start (up to 30).")),
      h("li", {}, t("Climb your group's standings. After a race's start you see each other's picks."))));
  card.append(h("button", { type: "button", class: "quiet", onclick: () => {
    localStorage.setItem("jackeman-howto", "1");
    card.remove();
  } }, t("Got it")));
  return card;
}

// The championship questions: a nudge while they are open, then where they stand.
function championshipCard(q) {
  if (!q.closes_ms) return null;
  const answered = ["golds", "swe_medals", "nation"].filter((k) => q.mine[k] !== null).length;
  const line = q.open ? (answered === 3 ? t("All three answered. You can change them until the first race starts.")
    : t("{n} of 3 answered · closes in {time}", { n: answered, time: closesIn(q.closes_ms) }))
    : q.settled ? t("{n} points from these questions.", { n: q.my_points })
      : t("Closed. Scored when the last race is done.");
  return [h("h2", {}, icon("trophy"), " ", t("Championship questions")),
    h("a", { class: "card", href: "/#/championship" },
      h("div", { class: "row spread" }, h("strong", {}, t("Most golds, Swedish medals, top nation")),
        q.open && answered < 3 ? h("span", { class: "badge warn" }, t("answer")) : null),
      h("div", { class: "muted small" }, line))];
}

// The user's rank in each of their groups, their points and exact picks.
function standing(groups, groupBoards, board) {
  const mine = board.me && board.me.bets ? board.me : null;
  return h("a", { class: "card standing", href: "/#/standings" },
    mine ? h("div", { class: "stats" },
      groups.map((g, i) => groupBoards[i].me ? h("div", {}, h("b", {}, `#${groupBoards[i].me.rank}`),
        h("span", { class: "muted small" }, t("in {group}", { group: g.name }))) : null),
      h("div", {}, h("b", {}, mine.points), h("span", { class: "muted small" }, t("points"))),
      h("div", {}, h("b", {}, mine.exact), h("span", { class: "muted small" }, t("exact picks"))))
      : h("p", {}, t("Your first scored bet puts you in the standings.")),
    board.me ? h("p", { class: "muted small" }, t("Number {rank} of everyone.", { rank: board.me.rank })) : null);
}

export async function viewHome() {
  const [races, board, groups, questions] = await Promise.all([
    api("GET", "/api/races"), api("GET", "/api/leaderboard"), api("GET", "/api/groups"), api("GET", "/api/championship"),
  ]);
  const groupBoards = await Promise.all(groups.map((g) => api("GET", `/api/groups/${g.id}/leaderboard`)));
  const now = Date.now();
  const open = races.filter(isOpen);
  const toBet = open.filter((r) => !r.my_bet);
  const placed = open.filter((r) => r.my_bet);
  const running = races.filter((r) => r.status === "running");
  const latest = races.filter((r) => r.status === "finished").slice(-3).reverse();
  const nextList = races.find((r) => r.status === "scheduled" && r.start_ms > now && r.entries < 3);
  const nothingOpen = nextList ? t("No race is open yet. The next start list comes for {race}.", { race: raceName(nextList) })
    : t("No race is open for betting right now.");
  show(
    h("h1", {}, t("Hi {name}", { name: session.me.nickname })),
    h("p", { class: "group-line" }, groups.map((g, i) => [i ? h("span", { class: "muted" }, " · ") : null,
      h("a", { href: `/#/friends/${g.id}` }, icon("groups"), ` ${g.name}`),
      groups.length > 1 ? null : h("span", { class: "muted" }, " · " + t(g.members === 1 ? "{n} member" : "{n} members", { n: g.members }))])),
    howItWorks(races),
    questions.open ? championshipCard(questions) : null,
    section("Bet now", "clock", toBet, placed.length ? t("You have bet on every open race.") : nothingOpen),
    section("Your bets", "check", placed, null, "You can change them until the start."),
    section("Waiting for results", "races", running, null),
    section("Latest results", "trophy", latest, null),
    questions.open ? null : championshipCard(questions),
    h("h2", {}, icon("standings"), " ", t("Your standing")), standing(groups, groupBoards, board),
    h("p", {}, h("a", { href: "/#/races" }, t("The season's calendar →"))),
    h("p", {}, h("a", { href: "/#/worldcup" }, t("The World Cup: results and standings →"))),
  );
  every(30000, () => {
    if (open.some((r) => r.start_ms <= Date.now())) rerender();
    else document.querySelectorAll("[data-closes]").forEach((el) => { el.textContent = t("closes in {time}", { time: closesIn(+el.dataset.closes) }); });
  });
}
