// The bet picker, as in pick'em games: the podium on top, the start list below as tappable rows. Tapping
// a skier puts them on the next empty place; tapping a place selects it, so the next skier goes there
// (two picked skiers swap); tapping a picked skier takes them off. A save bar stays in view.
import { api, guarded, h, put, sparks, t, wcChip, wcStandings } from "./ui.js";
import { nation } from "./flags.js";
import { avatar, closeCard, openCard, paint } from "./skier.js";
import { icon } from "./icons.js";

const PLACES = [["first", 1, t("1st")], ["second", 2, t("2nd")], ["third", 3, t("3rd")]];
const PODIUM_ORDER = [PLACES[1], PLACES[0], PLACES[2]];

// The picker for an open race; onDone(text) runs after the bet is saved or withdrawn.
export function picker(race, entries, onDone) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const saved = { first: null, second: null, third: null, swede: null };
  if (race.my_bet) for (const [k] of PLACES) if (byId.has(race.my_bet[k])) saved[k] = race.my_bet[k];
  // The best Swede: an optional extra pick among the race's Swedes, in a race that asks it.
  const swedes = (race.swedes || []).map((id) => byId.get(id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  if (race.my_bet && swedes.some((e) => e.id === race.my_bet.swede)) saved.swede = race.my_bet.swede;
  // Longshots: outside the World Cup top 15, 3 more points each if they make the podium.
  const longshots = new Set(race.longshots || []);
  const chosen = { ...saved };
  let active = null;
  const ranked = entries.some((e) => e.wc_rank !== null && e.wc_rank !== undefined);
  const bibs = entries.some((e) => e.bib !== null);
  let order = ranked ? (localStorage.getItem("jackeman-order") || "start") : "start";

  const box = h("div", { class: "card picker" });
  const slots = h("div", { class: "podium" });
  const find = t(bibs ? "Find a skier, nation or bib" : "Find a skier or nation");
  const query = h("input", { type: "search", placeholder: find, "aria-label": find, autocomplete: "off" });
  const list = h("div", { class: bibs ? "pick-list" : "pick-list no-bib" });
  const sorter = h("div", { class: "chips", role: "group", "aria-label": t("Order") });
  const hint = h("span", { class: "hint" });
  const save = h("button", { type: "button" });
  const status = h("p", { class: "sr", "aria-live": "polite" });
  const swedeChips = h("div", { class: "chips swede-chips", role: "group", "aria-label": t("Best Swede") });

  const placeOf = (id) => PLACES.find(([k]) => chosen[k] === id);
  const nextEmpty = () => (PLACES.find(([k]) => chosen[k] === null) || [null])[0];
  const count = () => PLACES.filter(([k]) => chosen[k] !== null).length;
  const changed = () => PLACES.some(([k]) => chosen[k] !== saved[k]) || chosen.swede !== saved.swede;
  const say = (text) => { status.textContent = text; };

  function pick(id) {
    const at = placeOf(id);
    const name = byId.get(id).name;
    if (at && (active === null || active === at[0])) {
      chosen[at[0]] = null;
      active = null;
      say(t("{name} is off your podium.", { name }));
      return draw();
    }
    const target = active || nextEmpty();
    if (!target) {
      say(t("Your podium is full. Tap a place to change it."));
      hint.textContent = t("Tap a place on the podium to change it.");
      return;
    }
    if (at) chosen[at[0]] = chosen[target];
    chosen[target] = id;
    active = null;
    say(t("{name} is your pick for {place}.", { name, place: PLACES.find(([k]) => k === target)[2] }));
    draw();
    // Sparks where the user tapped: the row's new place badge (the podium is mostly scrolled out of sight
    // while picking from the list). The place on the podium pops too, for when it is in view.
    const badge = list.querySelector(`button.pick[data-id="${id}"] .place-badge`);
    if (badge) badge.classList.add("landed");
    sparks(badge);
    const landed = slots.querySelector(`.slot.p${PLACES.find(([k]) => k === target)[1]}`);
    if (landed) landed.classList.add("landed");
  }

  function slot([k, n, text]) {
    const e = chosen[k] === null ? null : byId.get(chosen[k]);
    const waiting = active === k || (active === null && nextEmpty() === k);
    return h("button", {
      type: "button",
      class: ["step", `p${n}`, "slot", e ? "filled" : "", active === k ? "active" : "", waiting && !e ? "next" : ""].join(" ").trim(),
      "aria-pressed": String(active === k),
      "aria-label": e ? t("{place}: {name}. Tap to change.", { place: text, name: e.name }) : t("{place}: empty", { place: text }),
      onclick: () => { active = active === k ? null : k; draw(); },
    },
      e ? avatar(e, "medium") : null,
      h("div", { class: "who" }, e ? e.name : (waiting ? t("Tap a skier") : "")),
      h("div", { class: "muted small" }, e ? nation(e.nation) : ""),
      h("div", { class: "pl" }, n));
  }

  function row(e) {
    const at = placeOf(e.id);
    const button = h("button", {
      type: "button", class: "pick" + (at ? " picked" : ""), "data-id": e.id, "aria-pressed": String(Boolean(at)),
      onclick: () => pick(e.id),
    },
      bibs ? h("span", { class: "bib" }, e.bib === null ? "" : e.bib) : null,
      h("span", { class: "name" }, avatar(e), e.name),
      ranked ? h("span", { class: "wc-cell" }, wcChip(e, race), longshots.has(e.id) ? upsetTag() : null) : h("span", {}),
      h("span", { class: "nation" }, nation(e.nation)),
      at ? h("span", { class: `place-badge p${at[1]}` }, at[2]) : h("span", { class: "add", "aria-hidden": "true" }, "+"));
    if (!e.fis_code) return button;
    const info = h("button", {
      type: "button", class: "info", "aria-label": t("About {name}", { name: e.name }), title: t("About {name}", { name: e.name }),
      onclick: () => openCard(e.fis_code, race.id, placeOf(e.id) ? null : h("button", {
        type: "button", onclick: () => { closeCard(); pick(e.id); },
      }, icon("plus"), t("Put on podium"))),
    }, icon("info"));
    return h("div", { class: "pick-row" }, button, info);
  }

  function draw() {
    put(slots, PODIUM_ORDER.map(slot));
    put(swedeChips, swedes.map((e) => h("button", {
      type: "button", class: chosen.swede === e.id ? "on" : null, "aria-pressed": String(chosen.swede === e.id),
      onclick: () => { chosen.swede = chosen.swede === e.id ? null : e.id; draw(); },
    }, avatar(e), e.name)));
    const q = query.value.trim().toLowerCase();
    const shown = entries.filter((e) => !q || e.name.toLowerCase().includes(q) || e.nation.toLowerCase() === q
      || e.nation.toLowerCase().startsWith(q) || (e.bib !== null && String(e.bib) === q));
    if (order === "wc") shown.sort((a, b) => (a.wc_rank ?? Infinity) - (b.wc_rank ?? Infinity));
    put(list, shown.length ? shown.map(row) : h("p", { class: "muted" }, t("Nobody matches.")));
    paint(box);
    put(sorter, ranked ? [["start", t(bibs ? "Start order" : "By name")], ["wc", t("World Cup {kind} rank", { kind: t(wcStandings(race.format)) })]].map(([v, text]) =>
      h("button", {
        type: "button", class: v === order ? "on" : null, "aria-pressed": String(v === order),
        onclick: () => { order = v; localStorage.setItem("jackeman-order", v); draw(); },
      }, text)) : []);
    const left = 3 - count();
    hint.textContent = active ? t("Tap a skier for {place}.", { place: PLACES.find(([k]) => k === active)[2] })
      : left ? t("Pick {n} more.", { n: left }) : t(race.my_bet && !changed() ? "Your bet is saved." : "Ready.");
    save.textContent = t(race.my_bet ? (changed() ? "Save changes" : "Saved") : "Place bet");
    save.disabled = left > 0 || (Boolean(race.my_bet) && !changed());
  }

  query.addEventListener("input", draw);
  save.addEventListener("click", guarded(box, async () => {
    await api("PUT", `/api/races/${race.id}/bet`, chosen);
    await onDone(t(race.my_bet ? "Bet changed." : "Bet placed."));
  }));
  const withdraw = race.my_bet ? h("button", { type: "button", class: "link", onclick: guarded(box, async () => {
    await api("DELETE", `/api/races/${race.id}/bet`);
    await onDone(t("Bet withdrawn."));
  }) }, t("Withdraw")) : null;

  put(box,
    h("strong", {}, t(race.my_bet ? "Your podium" : "Pick your podium")),
    h("p", { class: "muted small" }, t("Tap skiers to fill the podium; tap a place to change it. "
      + "Exact place: 5 points. On the podium, other place: 2. All three exact: 5 more.")
      + (longshots.size ? " " + t("A skier marked +3 is outside the World Cup top 15: 3 more points if they make the podium.") : "")),
    slots,
    swedes.length ? h("div", { class: "swede" },
      h("strong", {}, t("Best Swede")),
      h("p", { class: "muted small" }, t("Which Swede finishes best? 3 points if you are right. Optional.")),
      swedeChips) : null,
    query, sorter, list,
    h("div", { class: "save-bar" }, hint, withdraw, save),
    status);
  draw();
  return box;
}

// The mark of a longshot: 3 more points if they make the podium.
export function upsetTag() {
  return h("span", { class: "upset", title: t("Upset: 3 more points if on the podium") }, "+3");
}
