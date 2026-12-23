// /privacy: what jackeman stores about the people who use it, who sees it, and how to have it removed. Open
// without signing in (Google's sign-in setup asks for its address). Every line here must stay true of the
// code: change it when what is stored changes.
import { api, h, locale, show, t } from "./ui.js";

// When this text last changed.
const UPDATED = Date.UTC(2026, 11, 23);

const list = (...items) => h("ul", {}, items.map((text) => h("li", {}, text)));

export async function viewPrivacy() {
  let contact = "";
  try {
    contact = (await api("GET", "/api/about")).contact;
  } catch (e) {
    // the page still says everything else
  }
  const who = contact
    ? h("p", {}, t("Questions, or a request to see or remove your data:"), " ", /^[^@\s]+@[^@\s]+$/.test(contact)
      ? h("a", { href: `mailto:${contact}` }, contact) : h("strong", {}, contact), ".")
    : h("p", {}, t("Questions, or a request to see or remove your data: ask the person who runs this site."));
  show(h("article", { class: "prose" },
    h("h1", {}, t("Privacy")),
    h("p", { class: "muted" }, t("Last updated {date}.", { date: new Date(UPDATED).toLocaleDateString(locale, { dateStyle: "long" }) })),
    h("p", {}, t("jackeman is a betting game among friends, without money. This page says what it stores about you, why, who sees it, and how you have it removed.")),

    h("h2", {}, t("What jackeman stores")),
    list(
      t("From your Google account, when you sign in: its id, your email address and your name. jackeman never sees your Google password."),
      t("If you made an account with a username instead: the username and a fingerprint (hash) of your password, never the password itself. A failed sign-in is noted with the username tried, and forgotten within an hour."),
      t("Your nickname: made from your name at first, and yours to change once a day."),
      t("What you do in the game: your bets, the groups you are in and when you joined, the invite links you make (valid for 7 days), your chat messages and your reactions."),
      t("To keep you signed in: a random key in a cookie for 30 days, or until you sign out. The server keeps only a fingerprint (hash) of it."),
    ),

    h("h2", {}, t("Cookies and your browser")),
    p(t("jackeman uses two cookies, both needed for signing in: the one that keeps you signed in, and one that lives for 10 minutes while you sign in with Google. Your browser also remembers your choices on this device (language, falling snow, how races and lists are shown, whether you have read how the game works) and an invite link you opened before signing in. There are no ads, no analytics and nothing from other sites in the pages: even the font comes from jackeman's own server.")),

    h("h2", {}, t("Who sees what")),
    list(
      t("Everyone who uses jackeman: your nickname, your points and your place in the standings, and what you write on the board for everyone."),
      t("The people in your groups: each group's chat and reactions, and your bets on a race once it has started (never before)."),
      t("Only you, and the person who runs jackeman: your email address and your name from Google."),
    ),
    p(t("Nothing is sold or given to anyone else. Google takes part only when you sign in, under Google's own privacy policy.")),

    h("h2", {}, t("Why")),
    p(t("jackeman uses your data only to run the game you signed up for: to know it is you, to score your bets, and to show the standings and the chat to the people they are for.")),

    h("h2", {}, t("How long, and how to remove it")),
    p(t("Your data stays until you delete your account, on your profile page. That removes your account, your email address and name, your bets, your group memberships, your reactions and the group you own with its chat. Your messages on other boards stay, shown as from a deleted user; ask if you want them removed too. jackeman keeps a backup copy of its data for 14 days, so deleted data is gone from the backups after 14 days at most.")),

    h("h2", {}, t("Your rights")),
    p(t("You may see the data jackeman has about you, have it corrected, and have it deleted. If you think jackeman handles your data wrongly, you can complain to the Swedish Authority for Privacy Protection (IMY, imy.se).")),
    who,
  ));
}

function p(text) {
  return h("p", {}, text);
}
