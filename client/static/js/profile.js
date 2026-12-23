// The user's profile: nickname, language and snowfall, signing out, the password of an account with a
// username, deleting the account.
import { api, dropdown, guarded, h, lang, notice, session, setSnow, show, snowOn, t } from "./ui.js";
import { icon } from "./icons.js";

export function viewProfile() {
  const nick = h("input", { value: session.me.nickname, minlength: "2", maxlength: "24", required: true, "aria-label": t("Nickname") });
  const form = h("form", { class: "card stack" }, h("label", {}, t("Nickname"), nick),
    h("p", { class: "muted small" }, t("2 to 24 letters, digits, spaces, - and _. You can change it once a day.")),
    h("button", { type: "submit" }, t("Save")));
  form.addEventListener("submit", guarded(form, async () => {
    session.me = await api("PATCH", "/api/me", { nickname: nick.value });
    form.append(notice(t("Saved.")));
  }));
  // The language is kept in this browser; the page reloads in it.
  const language = dropdown([["sv", "Svenska"], ["en", "English"]], lang, { "aria-label": "Språk / Language", onchange: (ev) => {
    localStorage.setItem("jackeman-lang", ev.target.value);
    location.reload();
  } });
  const snow = h("input", { type: "checkbox", checked: snowOn(), onchange: (ev) => setSnow(ev.target.checked) });
  const languageCard = h("div", { class: "card stack" }, h("label", {}, "Språk / Language", language),
    h("label", { class: "check" }, snow, t("Show falling snow")));
  const out = h("div", { class: "card stack" });
  out.append(
    h("p", {}, t("Signed in as"), " ", h("strong", {}, session.me.login || session.me.email), session.me.admin ? t(" (admin)") : ""),
    h("button", { type: "button", class: "quiet", onclick: guarded(out, async () => {
      await api("POST", "/auth/sign-out");
      location.href = "/";
    }) }, icon("logout"), t("Sign out")));
  // An account with a username changes its own password (a temporary one from an admin, say).
  let password = null;
  if (session.me.login) {
    const current = h("input", { type: "password", autocomplete: "current-password", required: true });
    const next = h("input", { type: "password", autocomplete: "new-password", minlength: "8", required: true });
    password = h("form", { class: "card stack" }, h("label", {}, t("Current password"), current),
      h("label", {}, t("New password"), next), h("p", { class: "muted small" }, t("At least 8 characters.")),
      h("button", { type: "submit" }, t("Change password")));
    password.addEventListener("submit", guarded(password, async () => {
      await api("PUT", "/api/me/password", { current: current.value, password: next.value });
      current.value = next.value = "";
      password.append(notice(t("Your password is changed.")));
    }));
  }
  const del = h("div", { class: "card stack" });
  del.append(
    h("p", { class: "small muted" }, t("Deleting your account removes your bets and memberships and deletes the group you own. "
      + "Your chat messages stay, shown as from a deleted user.")),
    h("button", { type: "button", class: "danger", onclick: guarded(del, async () => {
      if (!confirm(t("Delete your account for good?"))) return;
      await api("DELETE", "/api/me");
      location.href = "/";
    }) }, icon("trash"), t("Delete my account")));
  show(h("h1", {}, t("Profile")), form, languageCard, out, password ? [h("h2", {}, t("Password")), password] : null,
    h("h2", {}, t("Delete account")), del,
    h("p", { class: "small" }, h("a", { href: "/privacy" }, t("Privacy"))));
}
