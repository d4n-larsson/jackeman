// #/rules: every rule of the game on one page, as the server scores it (docs/SPEC.md, "Bets and scores" and
// "Leaderboards"): change it when the scoring changes.
import { h, show, t } from "./ui.js";

const list = (...items) => h("ul", {}, items.map((text) => h("li", {}, text)));

// A table of what scores what: [what, points] rows.
const points = (rows) => h("table", { class: "rules-points" },
  h("tbody", {}, rows.map(([what, pts]) => h("tr", {}, h("td", {}, what), h("td", { class: "num" }, pts)))));

export function viewRules() {
  show(h("article", { class: "prose rules" },
    h("h1", {}, t("The rules")),
    h("p", { class: "lede" }, t("Pick who finishes first, second and third in every race of the championship. The more you get right, the more points you score. There's no money involved, just glory.")),

    h("h2", {}, t("How betting works")),
    list(
      t("In each race you pick who finishes first, second and third. In relays and team sprints you pick teams."),
      t("You can bet as soon as the start list is out. Betting closes the moment the race starts."),
      t("Until the start you can change your bet or remove it."),
      t("Once the race has started, you can see what everyone in your groups picked."),
    ),

    h("h2", {}, t("Points for a race")),
    p(t("Each skier you pick scores on their own:")),
    points([
      [t("Right skier, right place"), "5"],
      [t("Right skier on the podium, wrong place"), "2"],
      [t("Missed the podium, didn't finish, didn't start or was disqualified"), "0"],
    ]),
    p(t("That's at most 15 points a race, plus the bonuses below.")),

    h("h3", {}, t("Example")),
    p(t("You pick 1 Svahn, 2 Karlsson, 3 Andersson. The race ends 1 Karlsson, 2 Svahn, 3 Andersson.")),
    p(t("Svahn and Karlsson made the podium but swapped places, so they score 2 each. Andersson finished exactly where you picked and scores 5. That's 9 points.")),

    h("h2", {}, t("Bonuses")),
    points([
      [t("All three in the right place (a perfect podium)"), "+5"],
      [t("Each longshot you picked who makes the podium (an upset)"), "+3"],
      [t("You pick the Swede who finishes best"), "+3"],
    ]),
    list(
      t("A longshot is a skier outside the top 15 of the World Cup: in the sprint standings for sprints, the distance standings for everything else. The standings from when the championship's first race started are the ones that count. Relays and team sprints have no longshots."),
      t("The best-Swede question comes up in individual races with at least two Swedes. You don't have to answer it, and it closes along with your bet. If two Swedes share the best place, either one counts."),
    ),
    p(t("The most a race can give is 32 points: 15 for the podium, 5 for a perfect podium, 9 for three upsets and 3 for the best Swede.")),

    h("h2", {}, t("Championship questions")),
    p(t("Three questions about the whole championship. Answer the ones you like, and change your mind as often as you want until the first race starts. They are scored when the last race is over.")),
    points([
      [t("Who wins the most individual golds"), "10"],
      [t("Sweden's number of medals, relays included: exactly right"), "10"],
      [t("Sweden's number of medals: one off"), "5"],
      [t("Which nation tops the medal table (most golds, then silvers, then bronzes)"), "10"],
    ]),
    p(t("If several share the top, in golds or in the medal table, they all count as right. In all, the questions can give 30 points.")),

    h("h2", {}, t("Standings")),
    list(
      t("Most points leads. On equal points, whoever has more skiers in the right place goes ahead, then whoever has more on the podium. If that's equal too, you share the place."),
      t("Bonuses and the championship questions count toward your points."),
      t("In a group, every race of the season counts, even those run before you joined."),
      t("You show up in the standings once your first bet has been scored."),
    ),

    h("h2", {}, t("If something changes")),
    list(
      t("If a race is cancelled, nobody gets points for it."),
      t("If a result is corrected, every bet on that race is scored again."),
      t("Start lists can change before the start. If a skier you picked is dropped, the race page tells you, and you can change your bet until the start. A pick left on a dropped skier scores 0."),
      t("If two skiers share a place after a photo finish, both get that place and the next one is skipped. So if two share second, nobody is third."),
    ),
  ));
}

function p(text) {
  return h("p", {}, text);
}
