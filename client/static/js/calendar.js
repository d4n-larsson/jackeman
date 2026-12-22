// The races as a month calendar: weeks from Monday, days in the browser's own time zone. A day with races
// shows a marker per race (its format, colored by gender, with a dot for the user's bet); tapping the day
// lists its races below.
import { h, isOpen, locale, put, raceName, t } from "./ui.js";
import { raceCard } from "./races.js";

const SHORT = {
  sprint: "SP", distance: "D", mass_start: "MS", pursuit: "PU", skiathlon: "SA", relay: "R", team_sprint: "TS",
};

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

// The state of the user's bet on a race, for its marker's dot.
function betState(r) {
  if (r.status === "finished") return r.my_points === null ? "none" : "scored";
  if (r.status === "cancelled") return "cancelled";
  if (r.my_bet) return "placed";
  return isOpen(r) ? "open" : "none";
}

const STATE_TEXT = { placed: t("bet placed"), open: t("open for betting, no bet yet"), scored: t("scored"), cancelled: t("cancelled"), none: "" };

// A calendar of these races; it starts on the month of the next race still to come (else the latest).
export function calendar(races) {
  const byDay = new Map();
  for (const r of races) {
    const k = dayKey(new Date(r.start_ms));
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(r);
  }
  const now = Date.now();
  const next = races.find((r) => r.start_ms >= now) || races[races.length - 1];
  const first = next ? new Date(next.start_ms) : new Date();
  let month = new Date(first.getFullYear(), first.getMonth(), 1);
  let selected = next ? dayKey(new Date(next.start_ms)) : null;

  const box = h("div", { class: "calendar" });
  const monthName = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
  const longDay = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" });
  // 1 January 2024 was a Monday.
  const weekdays = Array.from({ length: 7 }, (_, i) => weekday.format(new Date(2024, 0, 1 + i)));
  const go = (y, m) => {
    month = new Date(y, m, 1);
    const k = [...byDay.keys()].filter((x) => x.startsWith(`${month.getFullYear()}-${month.getMonth()}-`))
      .sort((a, b) => +a.split("-")[2] - +b.split("-")[2])[0];
    selected = k || null;
    draw();
  };

  const draw = () => {
    const y = month.getFullYear();
    const m = month.getMonth();
    const lead = (new Date(y, m, 1).getDay() + 6) % 7;
    const days = new Date(y, m + 1, 0).getDate();
    const today = dayKey(new Date());
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(h("div", { class: "cal-day empty", "aria-hidden": "true" }));
    for (let d = 1; d <= days; d++) {
      const date = new Date(y, m, d);
      const k = dayKey(date);
      const list = byDay.get(k) || [];
      const label = `${longDay.format(date)}: ${list.length ? t(list.length === 1 ? "{n} race" : "{n} races", { n: list.length }) : t("no race")}`;
      const markers = list.slice(0, 3).map((r) => h("span", {
        class: `cal-race ${r.gender} ${betState(r)}`, title: `${raceName(r)}${STATE_TEXT[betState(r)] ? ` · ${STATE_TEXT[betState(r)]}` : ""}`,
      }, SHORT[r.format] || "•"));
      if (list.length > 3) markers.push(h("span", { class: "cal-more" }, `+${list.length - 3}`));
      const cls = ["cal-day", list.length ? "has" : "", k === today ? "today" : "", k === selected ? "on" : ""].join(" ").trim();
      cells.push(list.length
        ? h("button", { type: "button", class: cls, "aria-label": label, "aria-pressed": String(k === selected),
          onclick: () => { selected = k; draw(); } }, h("span", { class: "cal-num" }, d), h("span", { class: "cal-marks" }, markers))
        : h("div", { class: cls, "aria-label": label }, h("span", { class: "cal-num" }, d)));
    }
    const chosen = selected ? byDay.get(selected) || [] : [];
    const chosenDate = chosen.length ? new Date(chosen[0].start_ms) : null;
    const inMonth = [...byDay.keys()].some((k) => k.startsWith(`${y}-${m}-`));
    put(box,
      h("div", { class: "cal-head" },
        h("button", { type: "button", class: "quiet cal-nav", "aria-label": t("Previous month"), onclick: () => go(y, m - 1) }, "‹"),
        h("strong", { "aria-live": "polite" }, monthName.format(month)),
        h("button", { type: "button", class: "quiet cal-nav", "aria-label": t("Next month"), onclick: () => go(y, m + 1) }, "›")),
      h("div", { class: "cal-grid", role: "grid" },
        weekdays.map((w) => h("div", { class: "cal-weekday", "aria-hidden": "true" }, w)), cells),
      h("div", { class: "cal-legend muted small" },
        h("span", {}, h("span", { class: "cal-race men" }, "D"), " ", t("men")), h("span", {}, h("span", { class: "cal-race women" }, "D"), " ", t("women")),
        h("span", {}, h("span", { class: "cal-dot placed" }), " ", t("bet placed")), h("span", {}, h("span", { class: "cal-dot open" }), " ", t("no bet yet"))),
      chosen.length
        ? [h("h2", {}, longDay.format(chosenDate)), chosen.map(raceCard)]
        : h("p", { class: "muted" }, t(inMonth ? "Tap a day with races." : "No races this month.")));
  };
  draw();
  return box;
}
