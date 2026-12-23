// jackeman's pages: one script per view, hash routes (#/race/7), the JSON API and the /ws events.
// Everything a user typed is put on the page as text (textContent), never as HTML.
import { api, h, lang, notice, put, rerender, runCleanups, session, setRouter, show, t } from "./ui.js";
import { connect, onLiveAlways } from "./live.js";
import { viewHome } from "./home.js";
import { viewRace, viewSchedule } from "./races.js";
import { viewStandings } from "./board.js";
import { viewWorldCup } from "./worldcup.js";
import { viewChat } from "./chat.js";
import { viewChampionship } from "./championship.js";
import { viewGroup, viewInvite, viewWelcome } from "./groups.js";
import { viewProfile } from "./profile.js";
import { viewPrivacy } from "./privacy.js";
import { viewRules } from "./rules.js";
import { viewAdmin, viewAdminNews, viewAdminRace, viewAdminStats } from "./admin.js";
import { icon } from "./icons.js";

const nav = document.getElementById("nav");

// The season's event logo beside the name, shown once it has loaded: a season without one has none.
const logo = h("img", { class: "event-logo", alt: t("The event's logo"), hidden: true, onload: () => { logo.hidden = false; }, src: "/api/logo" });
document.querySelector(".brand").after(logo);
const account = document.getElementById("account");

// The tabs, in the order of the journey: what to do now, the races, how it stands, friends, talk.
// The user's groups are the whole app, so they have no tab of their own: Friends is their people.
function tabs() {
  return [
    ["#/", "Home", (hash) => hash === "#/" || hash === "", "home"],
    ["#/races", "Races", (hash) => hash.startsWith("#/race"), "races"],
    ["#/standings", "Standings", (hash) => hash.startsWith("#/standings") || hash.startsWith("#/worldcup"), "standings"],
    ["#/friends", "Friends", (hash) => hash.startsWith("#/friends"), "groups"],
    ["#/chat", "Chat", (hash) => hash.startsWith("#/chat"), "chat"],
  ];
}

// A message on a board the user is not looking at puts a dot on Chat.
let unread = false;

function drawNav() {
  const hash = location.hash;
  if (hash.startsWith("#/chat")) unread = false;
  const inGroup = session.me && session.me.group_id;
  put(nav, inGroup ? tabs().map(([href, text, on, name]) => {
    const dot = unread && name === "chat";
    return h("a", {
      href: "/" + href, class: [on(hash) ? "on" : "", dot ? "dot" : ""].join(" ").trim() || null,
      "aria-current": on(hash) ? "page" : null,
    }, icon(name), h("span", { class: "tab-label" }, t(text)), dot ? h("span", { class: "sr" }, t(" (new messages)")) : null);
  }) : []);
  put(account, session.me ? [
    session.me.admin ? h("a", { href: "/#/admin", class: hash.startsWith("#/admin") ? "on" : null }, icon("shield"), h("span", { class: "account-label" }, t("Admin"))) : null,
    h("a", { href: "/#/profile", class: hash.startsWith("#/profile") ? "on" : null, "aria-label": t("Profile") }, icon("user"), h("span", { class: "account-label" }, session.me.nickname)),
  ] : []);
}

function noticeMessages(ev) {
  if (ev.kind !== "message" || !ev.message || ev.message.author.user_id === session.me.id) return;
  if (ev.message.board !== session.viewing) {
    unread = true;
    drawNav();
  }
}

const routes = [
  [/^#?\/?$/, () => viewHome()],
  [/^#\/races$/, () => viewSchedule()],
  [/^#\/race\/(\d+)$/, (m) => viewRace(+m[1])],
  [/^#\/standings$/, () => viewStandings()],
  [/^#\/worldcup$/, () => viewWorldCup()],
  [/^#\/championship$/, () => viewChampionship()],
  [/^#\/rules$/, () => viewRules()],
  [/^#\/friends(?:\/(\d+))?$/, (m) => viewGroup(Number(m[1]))],
  [/^#\/groups?(\/\d+)?$/, () => location.replace("/#/friends")],
  [/^#\/chat(?:\/(\d+))?$/, (m) => viewChat(Number(m[1]))],
  [/^#\/chat\/everyone$/, () => viewChat("everyone")],
  [/^#\/profile$/, () => viewProfile()],
  [/^#\/admin$/, () => viewAdmin()],
  [/^#\/admin\/stats$/, () => viewAdminStats()],
  [/^#\/admin\/news$/, () => viewAdminNews()],
  [/^#\/admin\/race\/(\d+)$/, (m) => viewAdminRace(+m[1])],
];

async function route() {
  runCleanups();
  drawNav();
  window.scrollTo(0, 0);
  if (location.pathname === "/privacy") return viewPrivacy();
  if (!session.me) return viewSignedOut();
  if (location.pathname.startsWith("/invite/")) {
    let code = "";
    try { code = decodeURIComponent(location.pathname.slice("/invite/".length)); } catch (e) { /* a broken link: an unknown invite */ }
    return viewInvite(code);
  }
  const hash = location.hash;
  if (!session.me.group_id && !hash.startsWith("#/profile") && !(session.me.admin && hash.startsWith("#/admin"))) {
    return viewWelcome();
  }
  for (const [re, fn] of routes) {
    const m = hash.match(re);
    if (m) {
      try {
        await fn(m);
      } catch (e) {
        if (e.status === 401) location.reload();
        else if (e.status === 403 && /group/.test(e.message)) {
          session.me = await api("GET", "/api/me");
          rerender();
        }
        else show(h("h1", {}, t(e.status === 404 ? "Not found" : "Something went wrong")), notice(e.message, "error"));
      }
      return;
    }
  }
  show(h("h1", {}, t("Not found")), h("p", {}, h("a", { href: "/#/" }, t("Home"))));
}

// ---------------------------------------------------------------- signed out

function viewSignedOut() {
  if (location.pathname.startsWith("/invite/")) {
    localStorage.setItem("jackeman-invite", location.pathname);
  }
  show(h("section", { class: "hero" },
    h("h1", {}, t("Bet on the podium of every cross-country race.")),
    h("p", {}, t("Pick first, second and third before the start. Exact picks score 5 points, a skier on the podium "
      + "in another place 2. No money, only glory: one leaderboard for everyone, private groups with your "
      + "friends, and a chat.")),
    h("a", { class: "button google", href: "/auth/google" }, t("Sign in with Google")),
    h("p", { class: "small" }, h("a", { href: "/privacy" }, t("Privacy")))));
}

// ---------------------------------------------------------------- start

async function start() {
  if (lang === "en") {
    document.title = "jackeman · cross-country betting";
    nav.setAttribute("aria-label", "Main");
  }
  try {
    session.me = await api("GET", "/api/me");
  } catch (e) {
    session.me = null;
  }
  if (session.me) {
    const pending = localStorage.getItem("jackeman-invite");
    if (pending && !location.pathname.startsWith("/invite/")) {
      localStorage.removeItem("jackeman-invite");
      location.replace(pending);
      return;
    }
    connect();
    onLiveAlways(noticeMessages);
  }
  setRouter(route);
  window.addEventListener("hashchange", route);
  rerender();
}

start();
