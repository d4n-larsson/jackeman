// Skiers: a round photo (or initials) beside each skier, and the card that opens with their facts:
// photo and its credit, age and club, World Cup standings, career record, and how the bets on the race
// picked them once betting has closed.
import { api, h, put, t } from "./ui.js";
import { nation } from "./flags.js";
import { icon } from "./icons.js";

const initials = (name) => name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

// A stable color for a name: a hash spread over the color wheel by the golden angle, so names that
// differ in one letter still get clearly different colors.
function hue(text) {
  let n = 0;
  for (const c of text) n = (n * 31 + c.codePointAt(0)) % 1000003;
  return Math.round((n * 137.508) % 360);
}

// A skier's photo as a small circle, or their initials when there is none (teams get no avatar).
export function avatar(entry, size = "small") {
  if (!entry.fis_code) return null;
  if (entry.photo) {
    return h("img", { class: `avatar ${size}`, src: entry.photo, alt: "", loading: "lazy", decoding: "async" });
  }
  return h("span", { class: `avatar ${size} initials`, style: null, "aria-hidden": "true", "data-hue": hue(entry.name) },
    initials(entry.name));
}

// Colors the initials avatars in a subtree (their hue is data, so no inline style is needed in markup).
export function paint(root) {
  root.querySelectorAll(".avatar.initials[data-hue]").forEach((el) => {
    el.style.setProperty("--hue", el.dataset.hue);
  });
}

function age(birth) {
  if (!birth) return null;
  const [y, m, d] = birth.split("-").map(Number);
  const now = new Date();
  return now.getFullYear() - y - (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d) ? 1 : 0);
}

function medals(g, s, b) {
  if (g === null && s === null && b === null) return null;
  const part = (n, label, cls) => (n === null ? null : h("span", { class: `medal ${cls}`, title: label }, `${n}`));
  return h("span", { class: "medals" }, part(g, t("gold"), "gold"), part(s, t("silver"), "silver"), part(b, t("bronze"), "bronze"));
}

function fact(label, value) {
  return value === null || value === undefined || value === "" ? null
    : h("div", { class: "fact" }, h("span", { class: "muted small" }, t(label)), h("strong", {}, value));
}

const dialog = h("dialog", { class: "skier-card", "aria-labelledby": "skier-name" });
document.body.append(dialog);
dialog.addEventListener("click", (ev) => { if (ev.target === dialog) dialog.close(); });

// Opens the card of the skier with this FIS code; in a race, with its picks. actions: buttons to add.
export async function openCard(fisCode, raceId, actions) {
  dialog.replaceChildren(h("p", { class: "muted" }, t("Loading…")));
  if (!dialog.open) dialog.showModal();
  let c;
  try {
    c = await api("GET", `/api/skiers/${encodeURIComponent(fisCode)}` + (raceId ? `?race=${raceId}` : ""));
  } catch (e) {
    dialog.replaceChildren(h("p", { class: "notice error" }, e.message), h("button", { type: "button", onclick: () => dialog.close() }, t("Close")));
    return;
  }
  const career = c.career;
  const years = age(c.birth_date);
  const standings = c.standings.map((s) => fact(t("World Cup {kind}", { kind: t(s.discipline) }), t("#{rank} · {points} pts", { rank: s.rank, points: s.points })));
  const picks = c.picks && c.picks.bets
    ? h("div", { class: "picks-bar" },
      h("span", { class: "muted small" }, t("Picked by jackeman users")),
      h("strong", {}, t("{n} of {bets} bets", { n: c.picks.first + c.picks.second + c.picks.third, bets: c.picks.bets })),
      h("span", { class: "small" }, `${t("1st")} ${c.picks.first} · ${t("2nd")} ${c.picks.second} · ${t("3rd")} ${c.picks.third}`))
    : null;
  const careerFacts = career ? [
    fact("World Cup wins", career.wc_wins),
    fact("World Cup podiums", career.wc_podiums),
    (() => { const m = medals(career.wch_gold, career.wch_silver, career.wch_bronze); return m ? h("div", { class: "fact" }, h("span", { class: "muted small" }, t("World Championships")), m) : null; })(),
    (() => { const m = medals(career.oly_gold, career.oly_silver, career.oly_bronze); return m ? h("div", { class: "fact" }, h("span", { class: "muted small" }, t("Olympics")), m) : null; })(),
  ].filter(Boolean) : [];
  const photo = c.photo
    ? h("figure", { class: "card-photo" }, h("img", { src: c.photo.url, alt: `${c.name}` }),
      c.photo.credit ? h("figcaption", { class: "muted small" },
        /^https?:\/\//i.test(c.photo.source_url) ? h("a", { href: c.photo.source_url, target: "_blank", rel: "noopener noreferrer" }, c.photo.credit) : c.photo.credit) : null)
    : h("div", { class: "card-photo none" }, avatar({ fis_code: c.fis_code, name: c.name, photo: null }, "large"));
  put(dialog,
    h("div", { class: "card-head" },
      photo,
      h("div", {},
        h("h2", { id: "skier-name" }, c.name),
        h("div", {}, nation(c.nation)),
        h("div", { class: "muted small" }, [years !== null ? t("{n} years", { n: years }) : null, c.club].filter(Boolean).join(" · ")))),
    standings.length ? h("div", { class: "facts" }, standings) : null,
    picks,
    careerFacts.length ? [h("h3", {}, t("Career")), h("div", { class: "facts" }, careerFacts),
      career.as_of ? h("p", { class: "muted small" }, t("Career record as of {date} (FIS and Wikipedia).", { date: career.as_of })) : null] : null,
    h("div", { class: "row card-actions" }, actions || null, h("button", { type: "button", class: "quiet", onclick: () => dialog.close() }, icon("close"), t("Close"))));
  paint(dialog);
}

// Closes the card (after an action in it).
export function closeCard() {
  if (dialog.open) dialog.close();
}
