// Admin, in three tabs: races (editing a race, its entries and results, cancelling, the import), users and
// groups in numbers, and the news headlines Home shows.
import { api, dropdown, fmtLocal, guarded, h, label, locale, notice, raceKind, rerender, show, t } from "./ui.js";
import { nation } from "./flags.js";
import { avatar, paint } from "./skier.js";
import { icon } from "./icons.js";

// The admin area's tabs, the page's own marked.
function tabs(on) {
  return h("nav", { class: "chips admin-tabs", "aria-label": t("Admin") },
    [["races", "#/admin", t("Races")], ["stats", "#/admin/stats", t("Users and groups")], ["news", "#/admin/news", t("News")]]
      .map(([key, href, text]) => h("a", { class: key === on ? "chip on" : "chip", href: "/" + href, "aria-current": key === on ? "page" : null }, text)));
}

export async function viewAdmin() {
  const season = new URLSearchParams(location.search).get("season") || "";
  const races = await api("GET", "/api/races" + (season ? `?season=${encodeURIComponent(season)}` : ""));
  const imp = h("textarea", { "aria-label": t("Season JSON"), placeholder: '{"season": "2026-27", "races": [...]}' });
  const importForm = h("form", { class: "card stack" }, h("strong", {}, t("Import a season")),
    h("p", { class: "muted small" }, t("Creates or updates races by key, all or nothing.")), imp,
    h("button", { type: "submit" }, t("Import")));
  importForm.addEventListener("submit", guarded(importForm, async () => {
    let body;
    try { body = JSON.parse(imp.value); } catch (e) { throw new Error(t("That is not JSON: {error}", { error: e.message })); }
    const r = await api("POST", "/api/admin/import", body);
    alert(t("Imported: {created} created, {updated} updated.", { created: r.created, updated: r.updated }));
    rerender();
  }));
  show(h("h1", {}, t("Admin")), tabs("races"),
    races.length ? races.map((r) => h("a", { class: "card", href: `/#/admin/race/${r.id}` },
      h("div", { class: "row spread" }, h("strong", {}, r.name), h("span", { class: "badge" }, t(r.status))),
      h("div", { class: "muted small" }, `${fmtLocal(r.start_ms)} · ${t("{n} entries", { n: r.entries })} · ${raceKind(r)}`)))
      : h("p", { class: "muted" }, t("No races in the current season.")),
    importForm);
}

const fmtDate = (ms) => (ms ? new Date(ms).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "–");

// A table: headers (a "#" first marks a number column) and rows of cells.
function table(headers, rows) {
  const num = headers.map((x) => x.startsWith("#"));
  return h("div", { class: "card scroll" }, h("table", { class: "admin-table" },
    h("thead", {}, h("tr", {}, headers.map((x, i) => h("th", { class: num[i] ? "num" : null }, num[i] ? x.slice(1) : x)))),
    h("tbody", {}, rows.map((cells) => h("tr", {}, cells.map((c, i) => h("td", { class: num[i] ? "num" : null }, c)))))));
}

// A new temporary password for an account with a username, shown once for the admin to pass on.
function resetButton(u) {
  return h("button", { type: "button", class: "quiet small", onclick: async () => {
    if (!confirm(t("Give {name} a new temporary password? They are signed out everywhere.", { name: u.nickname }))) return;
    try {
      const r = await api("POST", `/api/admin/users/${u.id}/password`);
      prompt(t("The temporary password for {name}. Pass it on: they sign in with it and change it on their profile.", { name: u.nickname }), r.password);
    } catch (e) {
      alert(e.message);
    }
  } }, t("New password"));
}

// #/admin/stats: how many use jackeman, each user and each group, in numbers.
export async function viewAdminStats() {
  const s = await api("GET", "/api/admin/stats");
  const n = s.totals;
  const figure = (value, text, extra) => h("div", {}, h("b", {}, value), h("span", { class: "muted small" }, text),
    extra ? h("span", { class: "muted small" }, extra) : null);
  show(h("h1", {}, t("Admin")), tabs("stats"),
    h("div", { class: "card admin-figures" },
      figure(n.users, t("users"), t("{n} new this week", { n: n.new_this_week })),
      figure(n.signed_in_this_week, t("signed in this week")),
      figure(n.groups, t("groups")),
      figure(n.bets, t("bets in {season}", { season: s.season || "–" })),
      figure(n.messages, t("messages"))),
    h("h2", {}, t("Users")),
    table([t("Nickname"), t("Signs in with"), t("Email"), t("Joined"), t("Last signed in"), "#" + t("Groups"), "#" + t("Bets"), "#" + t("Messages"), "#" + t("Points"), ""],
      s.users.map((u) => [u.nickname, u.login || "Google", u.email || "–", fmtDate(u.joined_ms), fmtDate(u.last_sign_in_ms),
        u.groups, u.bets, u.messages, u.points, u.login ? resetButton(u) : ""])),
    h("p", { class: "muted small" }, t("Last signed in is when their newest session began. A dash means they have no session: they signed out, or have not signed in for 30 days.")),
    h("h2", {}, t("Groups")),
    table([t("Name"), t("Owner"), t("Created"), "#" + t("Members"), "#" + t("Messages")],
      s.groups.map((g) => [g.name, g.owner, fmtDate(g.created_ms), g.members, g.messages])),
  );
}

// #/admin/news: every kept headline, the ones Home shows marked, each to hide from Home or show again.
export async function viewAdminNews() {
  const items = await api("GET", "/api/admin/news");
  let onHome = 0;
  const row = (n) => {
    const home = !n.hidden && onHome++ < 8;
    const toggle = h("button", { type: "button", class: "quiet" }, t(n.hidden ? "Show" : "Hide"));
    const line = h("div", { class: "news-admin" + (n.hidden ? " is-hidden" : "") },
      h("div", {}, h("a", { href: n.url, target: "_blank", rel: "noopener" }, n.title),
        h("div", { class: "muted small" }, `${n.source} · ${fmtLocal(n.published_ms)}`,
          n.hidden ? h("span", { class: "badge" }, t("hidden")) : home ? h("span", { class: "badge good" }, t("on Home")) : null)),
      toggle);
    toggle.addEventListener("click", guarded(line, async () => {
      await api("PATCH", "/api/admin/news", { url: n.url, hidden: !n.hidden });
      rerender();
    }));
    return line;
  };
  show(h("h1", {}, t("Admin")), tabs("news"),
    h("p", { class: "muted" }, t("Home shows the 8 newest headlines from Längd.se and SVT Sport. Hide one that does not belong there: it stays hidden when its feed gives it again.")),
    items.length ? h("div", { class: "card rows" }, items.map(row))
      : h("p", { class: "muted" }, t("No headlines yet. The feeds are read every half hour.")));
}

export function choice(name, value, options) {
  return dropdown(options.map((o) => [o, label(o)]), value, { name });
}

export async function viewAdminRace(id) {
  const race = await api("GET", `/api/races/${id}`);
  const fields = {
    name: h("input", { value: race.name }), venue: h("input", { value: race.venue }),
    country: h("input", { value: race.country }), zone: h("input", { value: race.zone }),
    start: h("input", { value: new Date(race.start_ms).toISOString().replace(".000Z", "Z") }),
    gender: choice("gender", race.gender, ["men", "women"]),
    format: choice("format", race.format, ["sprint", "distance", "mass_start", "pursuit", "skiathlon", "relay", "team_sprint"]),
    technique: choice("technique", race.technique, ["classic", "free", "both"]),
  };
  const edit = h("form", { class: "card stack" }, h("strong", {}, t("Race")),
    h("div", { class: "grid2" }, Object.entries(fields).map(([k, el]) =>
      h("label", {}, k === "start" ? t("Start (ISO 8601, with Z or an offset)") : label(k), el))),
    h("button", { type: "submit" }, t("Save race")));
  edit.addEventListener("submit", guarded(edit, async () => {
    const body = {};
    for (const [k, el] of Object.entries(fields)) body[k] = el.value;
    await api("PATCH", `/api/admin/races/${id}`, body);
    rerender();
  }));

  const lines = race.entries.map((e) => [e.name, e.nation, e.bib === null ? "" : e.bib, e.fis_code || ""].join("; ")).join("\n");
  const ta = h("textarea", { value: lines, "aria-label": t("Entries") });
  const entries = h("form", { class: "card stack" }, h("strong", {}, t("Entries")),
    h("p", { class: "muted small" }, t("One per line: name; nation; bib; FIS code (bib and code may be empty). "
      + "An entry with the same FIS code, or without one the same name and nation, keeps its bets.")), ta,
    h("button", { type: "submit" }, t("Replace entries")));
  entries.addEventListener("submit", guarded(entries, async () => {
    const list = ta.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
      const [name, nation, bib, code] = l.split(";").map((s) => (s || "").trim());
      return { name, nation, bib: bib ? Number(bib) : null, fis_code: code || null };
    });
    await api("PUT", `/api/admin/races/${id}/entries`, list);
    rerender();
  }));

  const ranks = new Map((race.results || []).map((x) => [x.entry_id, String(x.rank)]));
  const inputs = race.entries.map((e) => [e, h("input", { value: ranks.get(e.id) || "", size: "4", "aria-label": t("Rank of {name}", { name: e.name }), placeholder: "1, dnf…" })]);
  const results = h("form", { class: "card stack" }, h("strong", {}, t(race.status === "finished" ? "Correct the results" : "Enter the results")),
    h("p", { class: "muted small" }, t("A rank from 1 for every entry, or dnf, dns or dsq. Equal ranks share a place.")),
    h("table", {}, h("tbody", {}, inputs.map(([e, input]) => h("tr", {}, h("td", {}, input), h("td", {}, e.name), h("td", {}, nation(e.nation)))))),
    h("button", { type: "submit" }, t("Save results")));
  // The results as fis-ski.com has them, put in the form for the admin to check before saving.
  const fisId = h("input", { inputmode: "numeric", size: "8", placeholder: t("found by itself"), "aria-label": t("FIS race id") });
  const fisOut = h("div", {});
  const fis = h("div", { class: "stack" },
    h("div", { class: "row" }, h("button", { type: "button", class: "quiet", onclick: guarded(fisOut, async () => {
      const q = fisId.value.trim() ? `?fis_race_id=${encodeURIComponent(fisId.value.trim())}` : "";
      const got = await api("GET", `/api/admin/races/${id}/fis${q}`);
      const byEntry = new Map(got.results.map((x) => [x.entry_id, x.rank]));
      for (const [e, input] of inputs) input.value = byEntry.get(e.id) || "";
      fisId.value = got.fis_race_id;
      fisOut.replaceChildren(...[
        notice(t("{n} of {all} ranks filled in from FIS race {id}. Check them, then save.", { n: got.results.length, all: inputs.length, id: got.fis_race_id })),
        got.missing.length ? notice(t("Not in FIS's results, so left empty: {names}", { names: got.missing.join(", ") }), "error") : null,
        got.not_entered.length ? notice(t("In FIS's top ten but not an entry here, so no bet could pick them: {names}", { names: got.not_entered.join(", ") }), "error") : null].filter(Boolean));
    }) }, t("Fetch from FIS")), h("label", { class: "muted small" }, t("FIS race id"), " ", fisId)),
    fisOut);
  results.querySelector("table").before(fis);
  results.addEventListener("submit", guarded(results, async () => {
    const body = inputs.map(([e, input]) => {
      const v = input.value.trim().toLowerCase();
      return { entry_id: e.id, rank: /^\d+$/.test(v) ? Number(v) : v };
    });
    await api("PUT", `/api/admin/races/${id}/results`, body);
    rerender();
  }));

  const cancel = h("div", { class: "card" });
  cancel.append(h("button", { type: "button", class: "danger", disabled: race.status === "cancelled", onclick: guarded(cancel, async () => {
    if (!confirm(t("Cancel {race}? Its bets will count as not placed.", { race: race.name }))) return;
    await api("POST", `/api/admin/races/${id}/cancel`);
    rerender();
  }) }, t("Cancel the race")));

  show(h("p", {}, h("a", { href: "/#/admin" }, "← " + t("Admin"))), h("h1", {}, race.name),
    h("p", {}, h("span", { class: "badge" }, t(race.status)), " ", h("a", { href: `/#/race/${id}` }, t("the race page"))),
    edit, entries, courseForm(race), results, photos(race), cancel);
  paint(document.getElementById("main"));
}

// Photos of the race's skiers: a JPEG or PNG each, with the credit line its licence asks for.
function photos(race) {
  const skiers = race.entries.filter((e) => e.fis_code);
  const box = h("div", { class: "card stack" }, h("strong", {}, t("Photos")),
    h("p", { class: "muted small" }, t("Upload only photos you may use, and give the credit their licence asks for. "
      + "jackeman shrinks them to 480 pixels and removes their metadata.")));
  if (!skiers.length) box.append(h("p", { class: "muted" }, t("No skier with a FIS code in this race.")));
  for (const e of skiers) {
    const file = h("input", { type: "file", accept: "image/jpeg,image/png", "aria-label": t("Photo of {name}", { name: e.name }) });
    const credit = h("input", { placeholder: t("Credit, e.g. Photo: Jane Doe, CC BY 4.0"), "aria-label": t("Credit for {name}", { name: e.name }) });
    const row = h("div", { class: "photo-row" });
    row.append(avatar(e, "medium"), h("div", { class: "stack" }, h("strong", {}, e.name), file, credit,
      h("div", { class: "row" },
        h("button", { type: "button", onclick: guarded(row, async () => {
          if (!file.files.length) throw new Error(t("Choose a picture first."));
          const r = await fetch(`/api/admin/skiers/${encodeURIComponent(e.fis_code)}/photo?credit=${encodeURIComponent(credit.value)}`,
            { method: "PUT", body: file.files[0], credentials: "same-origin" });
          if (!r.ok) throw new Error(t(((await r.json().catch(() => null)) || {}).detail || r.statusText));
          rerender();
        }) }, icon("image"), t(e.photo ? "Replace photo" : "Upload photo")),
        e.photo ? h("button", { type: "button", class: "quiet", onclick: guarded(row, async () => {
          await api("DELETE", `/api/admin/skiers/${encodeURIComponent(e.fis_code)}/photo`);
          rerender();
        }) }, icon("trash"), t("Remove")) : null)));
    box.append(row);
  }
  return box;
}

// The race's course from the official documents: its figures, and its profile as "km height" lines.
function courseForm(race) {
  const c = race.course || { name: "", lap_m: null, laps: null, height_difference_m: null, max_climb_m: null, total_climb_m: null, points: [], segments: [], source: "" };
  const field = (label, value, attrs) => {
    const input = h("input", Object.assign({ value: value === null || value === undefined ? "" : String(value) }, attrs || {}));
    return [h("label", {}, t(label), input), input];
  };
  const [nameL, name] = field("Loop", c.name, { placeholder: t("e.g. Black loop") });
  const [lapL, lap] = field("Lap length (m)", c.lap_m, { inputmode: "numeric" });
  const [lapsL, laps] = field("Laps", c.laps, { inputmode: "numeric" });
  const [hdL, hd] = field("Height difference (m)", c.height_difference_m, { inputmode: "numeric" });
  const [mcL, mc] = field("Max climb (m)", c.max_climb_m, { inputmode: "numeric" });
  const [tcL, tc] = field("Total climb (m)", c.total_climb_m, { inputmode: "numeric" });
  const [srcL, src] = field("Source", c.source, { placeholder: t("e.g. FIS homologation certificate 12345") });
  const segs = h("textarea", { value: (c.segments || []).map((g) => `${g.laps ? `${g.laps} × ` : ""}${g.km} ${g.loop}${g.technique ? ` ${g.technique}` : ""}`).join("\n"),
    "aria-label": t("Segments"), placeholder: "3 × 3.3 red classic\n2 × 5 blue free" });
  const pts = h("textarea", { value: c.points.map((p) => `${p.km} ${p.m}`).join("\n"), "aria-label": t("Profile points"),
    placeholder: "0 210\n0.25 214\n0.5 222" });
  const form = h("form", { class: "card stack" }, h("strong", {}, icon("mountain"), " ", t("Course")),
    h("p", { class: "muted small" }, t("From the official course documents. The profile: one point per line, the distance from the start "
      + "in km and the height in m (\"0.5 222\"). Every field may stay empty.")),
    h("div", { class: "grid2" }, nameL, srcL, lapL, lapsL, hdL, mcL, tcL),
    h("label", {}, t("Segments: the race's loops in order, one per line: laps × km loop technique (laps may be left out when not published)")), segs,
    h("label", {}, t("Profile")), pts,
    h("div", { class: "row" }, h("button", { type: "submit" }, t("Save course")),
      race.course ? h("button", { type: "button", class: "quiet" }, t("Remove")) : null));
  const num = (input) => (input.value.trim() === "" ? null : Number(input.value));
  form.addEventListener("submit", guarded(form, async () => {
    const points = pts.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l, i) => {
      const [d, m] = l.split(/[\s,;]+/).map(Number);
      if (!Number.isFinite(d) || !Number.isFinite(m)) throw new Error(t("Profile line {n} is not \"km height\".", { n: i + 1 }));
      return { km: d, m };
    });
    for (const [label, input] of [["Lap length", lap], ["Laps", laps], ["Height difference", hd], ["Max climb", mc], ["Total climb", tc]]) {
      if (input.value.trim() !== "" && !Number.isInteger(Number(input.value))) throw new Error(t("{field} is a whole number.", { field: t(label) }));
    }
    const segments = segs.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l, i) => {
      const m = l.match(/^(?:(\d+)\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(?:km)?\s+(\S+)(?:\s+(classic|free))?$/i);
      if (!m) throw new Error(t("Segment line {n} is not \"laps × km loop technique\".", { n: i + 1 }));
      return { loop: m[3].toLowerCase(), km: Number(m[2].replace(",", ".")), laps: m[1] ? Number(m[1]) : null, technique: (m[4] || "").toLowerCase() };
    });
    await api("PUT", `/api/admin/races/${race.id}/course`, {
      name: name.value, lap_m: num(lap), laps: num(laps), height_difference_m: num(hd), max_climb_m: num(mc),
      total_climb_m: num(tc), points, segments, source: src.value,
    });
    rerender();
  }));
  const remove = form.querySelector("button.quiet");
  if (remove) {
    remove.addEventListener("click", guarded(form, async () => {
      if (!confirm(t("Remove this race's course?"))) return;
      await api("DELETE", `/api/admin/races/${race.id}/course`);
      rerender();
    }));
  }
  return form;
}
