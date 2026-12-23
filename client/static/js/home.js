// Home: where the user stands in their group, said in the headline and shown as its podium, beside the next
// start as a timing board; the season as a trail of races; then the races to bet on, the latest results and
// the championship questions.
import { api, closesIn, every, fmtLocal, h, isOpen, locale, raceName, rerender, session, show, t } from "./ui.js";
import { betBadge } from "./races.js";
import { icon } from "./icons.js";

const fmtDay = (ms) => new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" }).format(ms);

// A race as one line: its day, its name and its badge; a finished one its points, plain.
const raceRow = (r) => h("a", { class: "race-row", href: `/#/race/${r.id}` },
  h("span", { class: "when muted small" }, fmtDay(r.start_ms)), h("strong", {}, raceName(r)),
  r.status === "finished" ? h("span", { class: "gain" + (r.my_points ? " scored" : "") }, r.my_points === null ? t("no bet") : `+${r.my_points}`)
    : betBadge(r));

function section(title, races, empty, hint) {
  if (!races.length && !empty) return null;
  return [
    h("h2", {}, t(title), races.length ? h("span", { class: "count" }, races.length) : null),
    hint && races.length ? h("p", { class: "muted small" }, t(hint)) : null,
    races.length ? h("div", { class: "card rows" }, races.map(raceRow)) : h("p", { class: "muted" }, empty),
  ];
}

function howItWorks(races) {
  if (localStorage.getItem("jackeman-howto") || races.some((r) => r.my_bet)) return null;
  const card = h("div", { class: "card howto" },
    h("strong", {}, t("How it works")),
    h("ol", {},
      h("li", {}, t("In each race, pick who finishes first, second and third. You can change your mind until the start.")),
      h("li", {}, t("The right skier in the right place gives 5 points, the right skier on the podium but in the wrong place gives 2. That's up to 15 a race.")),
      h("li", {}, t("You can score more by picking the best Swede in a race (3 points) and by answering the championship questions before the first race starts (up to 30).")),
      h("li", {}, t("Climb your group's standings. Once a race has started, you can see what the others picked."))),
    h("p", {}, h("a", { href: "/#/rules" }, t("All the rules →"))));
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
  return [h("h2", {}, t("Championship questions")),
    h("a", { class: "card", href: "/#/championship" },
      h("div", { class: "row spread" }, h("strong", {}, t("Most golds, Swedish medals, top nation")),
        q.open && answered < 3 ? h("span", { class: "badge warn" }, t("answer")) : null),
      h("div", { class: "muted small" }, line))];
}

// The group Home is about: the one the user ranks best in, on a tie their first; before any rank, their first.
function bestGroup(groups) {
  const first = groups.find((g) => g.id === session.me.group_id) || groups[0];
  return groups.reduce((best, g) => (g.my_rank && (!best.my_rank || g.my_rank < best.my_rank) ? g : best), first || null);
}

// The headline: where the user stands in their group, and how far from the one next to them.
function headline(gboard, group) {
  const me = gboard && gboard.me && gboard.me.bets ? gboard.me : null;
  if (!me) return [h("h1", {}, t("Hi {name}", { name: session.me.nickname }))];
  const rows = gboard.rows;
  const at = rows.findIndex((r) => r.user_id === me.user_id);
  const other = me.rank === 1 ? rows[at + 1] : rows[at - 1];
  const gap = other ? Math.abs(me.points - other.points) : 0;
  const line = !other ? null : gap === 0 ? t("Level on points with {name}", { name: other.nickname })
    : t(me.rank === 1 ? "{n} points ahead of {name}" : "{n} points behind {name}", { n: gap, name: other.nickname });
  return [
    h("h1", { class: "standing-line" }, t(me.rank === 1 ? "You lead {group}" : "Number {rank} in {group}", { rank: me.rank, group: group.name })),
    line ? h("p", { class: "lede" }, line) : null,
  ];
}

// The group's top three on a podium, second, first, third, the user's own place marked.
function podium(gboard, group) {
  const me = gboard && gboard.me && gboard.me.bets ? gboard.me : null;
  if (!me || gboard.rows.length < 2) return null;
  const top = gboard.rows.slice(0, 3);
  const step = (r) => h("li", { class: `step-${r.rank > 3 ? 3 : r.rank}` + (r.user_id === me.user_id ? " mine" : "") },
    h("span", { class: "who" }, r.nickname), h("span", { class: "pts" }, t("{n} points", { n: r.points })),
    h("span", { class: "block" }, r.rank));
  return h("a", { class: "podium-card", href: "/#/standings" },
    h("ol", { class: "podium" }, [top[1], top[0], top[2]].filter(Boolean).map(step)),
    h("p", { class: "muted small" }, me.rank > 3 ? t("You: number {rank} with {points} points.", { rank: me.rank, points: me.points }) + " " : "",
      t("{n} exact picks", { n: me.exact }), " · ", h("span", { class: "link-look" }, t("All of {group} →", { group: group.name }))));
}

// The next start as a timing board: the time left large, each race that starts then with its action.
function nextUp(next) {
  if (!next.length) return null;
  const start = next[0].start_ms;
  return h("div", { class: "board-clock" },
    h("p", { class: "clock-head" }, t("Next start"), h("span", {}, fmtLocal(start))),
    h("div", { class: "clock", "data-countdown": start }, closesIn(start)),
    next.map((r) => h("div", { class: "clock-race" },
      h("a", { href: `/#/race/${r.id}` }, raceName(r)),
      isOpen(r) ? h("a", { class: r.my_bet ? "button quiet" : "button", href: `/#/race/${r.id}` },
        t(r.my_bet ? "Change bet" : "Place bet")) : betBadge(r))));
}

// The trail's line runs from the first station to the last, walked to the last finished one. Set through
// the DOM: the pages' policy refuses style attributes.
function trailLine(n, done, stations) {
  const ol = h("ol", { class: "trail" }, stations);
  ol.style.setProperty("--n", n);
  ol.style.setProperty("--done", n > 1 ? Math.max(0, done - 1) / (n - 1) : 0);
  return ol;
}

// The season as a trail: one station a race, the points above it once finished, a check for a bet placed.
function trail(races, next) {
  const shown = races.filter((r) => r.status !== "cancelled");
  if (!shown.length) return null;
  const done = shown.filter((r) => r.status === "finished").length;
  return [
    h("h2", {}, t("The championship"), h("span", { class: "count" }, `${done}/${shown.length}`)),
    trailLine(shown.length, done, shown.map((r) => {
      const finished = r.status === "finished";
      const state = finished ? (r.my_points ? "done scored" : "done") : next.includes(r) ? "next" : "ahead";
      return h("li", { class: state },
        h("a", { href: `/#/race/${r.id}`, title: `${raceName(r)} · ${fmtLocal(r.start_ms)}`, "aria-label": raceName(r) },
          h("span", { class: "above" }, finished ? (r.my_points === null ? "–" : String(r.my_points)) : r.my_bet ? "✓" : ""),
          h("span", { class: "dot" }),
          h("span", { class: "below" }, new Date(r.start_ms).getDate())));
    })),
    h("p", { class: "muted small" }, t("Above each race: your points once it is finished, ✓ for a bet placed. Below: the date.")),
  ];
}

// The newest headlines from Swedish ski news sites, each opening the article on its site.
function news(items) {
  if (!items.length) return null;
  return [h("h2", {}, t("News")),
    h("div", { class: "card rows" }, items.map((n) => h("a", { class: "news-row", href: n.url, target: "_blank", rel: "noopener" },
      h("strong", {}, n.title), h("span", { class: "muted small" }, `${n.source} · ${fmtLocal(n.published_ms)} ↗`))))];
}

export async function viewHome() {
  const groupsP = api("GET", "/api/groups");
  const boardP = groupsP.then((gs) => {
    const g = bestGroup(gs);
    return g ? api("GET", `/api/groups/${g.id}/leaderboard`) : null;
  });
  const [races, groups, questions, gboard, headlines] = await Promise.all([
    api("GET", "/api/races"), groupsP, api("GET", "/api/championship"), boardP,
    api("GET", "/api/news").catch(() => []),
  ]);
  const group = bestGroup(groups);
  const now = Date.now();
  const open = races.filter(isOpen);
  const upcoming = races.filter((r) => r.status === "scheduled" && r.start_ms > now);
  const next = upcoming.filter((r) => r.start_ms === Math.min(...upcoming.map((u) => u.start_ms)));
  const toBet = open.filter((r) => !r.my_bet && !next.includes(r));
  const placed = open.filter((r) => r.my_bet && !next.includes(r));
  const running = races.filter((r) => r.status === "running");
  const latest = races.filter((r) => r.status === "finished").slice(-3).reverse();
  const nextList = races.find((r) => r.status === "scheduled" && r.start_ms > now && r.entries < 3);
  const nothingOpen = nextList ? t("No race is open yet. The next start list comes for {race}.", { race: raceName(nextList) })
    : t("No race is open for betting right now.");
  show(
    headline(group ? gboard : null, group),
    h("p", { class: "group-line" }, groups.map((g, i) => [i ? h("span", { class: "muted" }, " · ") : null,
      h("a", { href: `/#/friends/${g.id}` }, icon("groups"), ` ${g.name}`),
      groups.length === 1 ? h("span", { class: "muted" }, " · " + t(g.members === 1 ? "{n} member" : "{n} members", { n: g.members }))
        : g.my_rank ? h("span", { class: "group-rank" }, `#${g.my_rank}`) : null])),
    h("div", { class: "top-pair" }, group ? podium(gboard, group) : null, nextUp(next)),
    howItWorks(races),
    questions.open ? championshipCard(questions) : null,
    section("Bet now", toBet, open.length ? null : nothingOpen),
    section("Your bets", placed, null, "You can change them until the start."),
    section("Waiting for results", running, null),
    trail(races, next),
    section("Latest results", latest, null),
    news(headlines),
    questions.open ? null : championshipCard(questions),
    h("p", {}, h("a", { href: "/#/rules" }, t("All the rules →"))),
    h("p", {}, h("a", { href: "/#/races" }, t("The season's calendar →"))),
    h("p", {}, h("a", { href: "/#/worldcup" }, t("The World Cup: results and standings →"))),
  );
  every(30000, () => {
    if (upcoming.some((r) => r.start_ms <= Date.now())) rerender();
    document.querySelectorAll("[data-countdown]").forEach((el) => { el.textContent = closesIn(+el.dataset.countdown); });
    document.querySelectorAll("[data-closes]").forEach((el) => { el.textContent = t("closes in {time}", { time: closesIn(+el.dataset.closes) }); });
  });
}
