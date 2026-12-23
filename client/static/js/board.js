// Standings: the global ones and each group's.
import { api, guarded, h, put, session, show, t } from "./ui.js";

// A standings table, the points last and largest. members (a group's, optional) adds how many bets each has placed this season.
export function boardTable(board, members) {
  if (!board.rows.length) return h("p", { class: "muted" }, t("Nobody has a scored bet this season yet."));
  const placed = members ? new Map(members.map((m) => [m.user_id, m.placed])) : null;
  const mine = board.me ? board.me.user_id : (session.me ? session.me.id : null);
  const row = (r) => h("tr", { class: r.user_id === mine ? "mine" : null },
    h("td", { class: "num" }, r.rank), h("td", {}, r.nickname),
    h("td", { class: "num" }, r.exact), h("td", { class: "num" }, r.podium), h("td", { class: "num" }, r.bonus),
    placed ? h("td", { class: "num" }, placed.get(r.user_id) ?? "–") : null, h("td", { class: "num" }, r.bets),
    h("td", { class: "num points" }, r.points));
  const rows = board.rows.map(row);
  if (board.me && !board.rows.some((r) => r.user_id === board.me.user_id)) rows.push(row(board.me));
  const table = h("table", {},
    h("thead", {}, h("tr", {}, h("th", { class: "num" }, "#"), h("th", {}, t("Name")),
      h("th", { class: "num", title: t("exact picks: 5 points each") }, t("Exact")),
      h("th", { class: "num", title: t("on the podium in another place: 2 points each") }, t("Podium")),
      h("th", { class: "num", title: t("points from perfect podiums, upsets, the best Swede and the championship questions") }, t("Bonus")),
      placed ? h("th", { class: "num", title: t("bets placed this season, races still to come included") }, t("Placed")) : null,
      h("th", { class: "num", title: t("bets on finished races") }, t("Scored")),
      h("th", { class: "num points" }, t("Points")))),
    h("tbody", {}, rows));
  const none = board.rows.every((r) => r.bets === 0);
  const placedNote = placed ? t("Placed: bets this season, races still to come included.") + " " : "";
  return h("div", { class: "scroll" }, table, h("p", { class: "muted small" }, placedNote + t(none
    ? "Scored: none yet, bets count there once their race is finished."
    : "Scored: bets on finished races.")));
}

// #/standings: the global standings and each of the user's groups, one tap apart.
export async function viewStandings() {
  const groups = await api("GET", "/api/groups");
  let pick = sessionStorage.getItem("jackeman-standings") || String(session.me.group_id);
  if (pick !== "global" && !groups.some((g) => String(g.id) === pick)) pick = groups.length ? String(groups[0].id) : "global";
  const chips = h("div", { class: "chips scroll", role: "group", "aria-label": t("Standings") });
  const out = h("div", {});
  const draw = guarded(out, async () => {
    chips.replaceChildren(...[...groups.map((g) => [String(g.id), g.name]), ["global", t("Everyone")]].map(([v, text]) =>
      h("button", {
        type: "button", class: v === pick ? "on" : null, "aria-pressed": String(v === pick),
        onclick: () => { pick = v; sessionStorage.setItem("jackeman-standings", v); draw(); },
      }, text)));
    const [board, group] = await Promise.all([
      api("GET", pick === "global" ? "/api/leaderboard" : `/api/groups/${pick}/leaderboard`),
      pick === "global" ? null : api("GET", `/api/groups/${pick}`),
    ]);
    put(out,
      board.me && board.me.bets ? h("p", {}, t("You are number {rank} with {points} points.", { rank: board.me.rank, points: board.me.points }))
        : h("p", { class: "muted" }, t("You are in the standings once one of your bets is scored.")),
      h("div", { class: "card" }, boardTable(board, group ? group.members : null)));
  });
  show(h("h1", {}, t("Standings")), chips, out, h("p", {}, h("a", { href: "/#/worldcup" }, t("The World Cup: results and standings →"))));
  await draw();
}
