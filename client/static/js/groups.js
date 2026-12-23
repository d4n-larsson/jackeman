// Groups: the welcome, the Friends page with the owner's tools, and invites.
import { api, guarded, h, locale, notice, put, rerender, session, show, t } from "./ui.js";
import { connect } from "./live.js";
import { icon } from "./icons.js";

// The field for a group's own text: a welcome, what the group is, its house rules. Optional.
const describe = (value) => h("label", {}, t("Description (optional)"),
  h("textarea", { name: "description", maxlength: "500", rows: "3", placeholder: t("A welcome, who the group is for, your own rules…") }, value));

// The form to create the user's own group (one at most); after(group) runs once it is made.
function createForm(after) {
  const name = h("input", { name: "name", minlength: "3", maxlength: "40", required: true, placeholder: t("Group name"), "aria-label": t("Group name") });
  const create = h("form", { class: "card stack" },
    h("strong", {}, icon("plus"), " ", t("Create your group")),
    h("p", { class: "muted small" }, t("You will be its owner, and invite your friends with a link.")),
    name, describe(""),
    h("div", {}, h("button", { type: "submit" }, t("Create"))));
  create.addEventListener("submit", guarded(create, async () => after(await api("POST", "/api/groups",
    { name: name.value, description: create.querySelector("textarea").value }))));
  return create;
}

// The form to join a group by its invite link.
function joinForm() {
  const link = h("input", { name: "invite", required: true, placeholder: t("Paste the invite link"), "aria-label": t("Invite link") });
  const join = h("form", { class: "card stack" },
    h("strong", {}, icon("link"), " ", t("Join a group")),
    h("p", { class: "muted small" }, t("Open the invite link a friend sent you, or paste it here.")),
    h("div", { class: "row" }, link, h("button", { type: "submit" }, t("Continue"))));
  join.addEventListener("submit", guarded(join, async () => {
    const code = link.value.trim().replace(/[?#].*$/, "").split("/").filter(Boolean).pop() || "";
    if (!code) throw new Error(t("That is not an invite link."));
    location.href = `/invite/${encodeURIComponent(code)}`;
  }));
  return join;
}

// The groups changed: the user's first group (what lets them in) may have too.
async function refreshMe() {
  session.me = await api("GET", "/api/me");
}

// The welcome screen of a user in no group: jackeman is played in a group, so they create one or join one.
export function viewWelcome() {
  const create = createForm(async (g) => {
    session.me.group_id = g.id;
    connect();
    location.hash = "#/";
    rerender();
  });
  show(h("h1", {}, t("Welcome, {name}", { name: session.me.nickname })),
    h("p", {}, t("jackeman is played in a group: you bet against your friends, see each other's picks once a race "
      + "has started, and chat. Create a group and invite them, or join the group you were invited to.")),
    create, joinForm());
}

// #/friends and #/friends/{id}: the people of one of the user's groups (the last one seen, else the first),
// one tap from the others, and a way into another group. Standings, chat and picks have their own tabs.
export async function viewGroup(wanted) {
  const groups = await api("GET", "/api/groups");
  const known = (id) => groups.some((g) => g.id === id);
  const remembered = Number(sessionStorage.getItem("jackeman-group"));
  const id = known(wanted) ? wanted : known(remembered) ? remembered : groups[0].id;
  sessionStorage.setItem("jackeman-group", String(id));
  const group = await api("GET", `/api/groups/${id}`);
  const owner = group.owner.user_id === session.me.id;
  const parts = [h("h1", {}, t("Friends")),
    groups.length > 1 ? h("div", { class: "chips scroll", role: "group", "aria-label": t("Your groups") }, groups.map((g) =>
      h("a", { class: "chip" + (g.id === id ? " on" : ""), href: `/#/friends/${g.id}`, "aria-current": g.id === id ? "page" : null }, g.name))) : null,
    h("p", { class: "muted" }, t("{group} · owner {name}", { group: group.name, name: group.owner.nickname })),
    group.description ? h("p", { class: "group-description" }, group.description) : null];

  const memberList = h("div", { class: "card" });
  memberList.append(h("table", {}, h("tbody", {}, group.members.map((m) => h("tr", {},
    h("td", {},
      h("div", {}, m.nickname, m.user_id === group.owner.user_id ? h("span", { class: "badge" }, t("owner")) : null),
      h("div", { class: "muted small" }, t(m.placed === 1 ? "{n} bet placed · joined {date}" : "{n} bets placed · joined {date}",
        { n: m.placed, date: new Date(m.joined_ms).toLocaleDateString(locale) }))),
    h("td", { class: "num" }, owner && m.user_id !== session.me.id ? h("button", { type: "button", class: "link", onclick: guarded(memberList, async () => {
      if (!confirm(t("Remove {name} from the group? Your invite links stop working too; make a new one for the others.", { name: m.nickname }))) return;
      await api("DELETE", `/api/groups/${id}/members/${m.user_id}`);
      rerender();
    }) }, t("remove")) : null))))));
  parts.push(h("h2", {}, icon("groups"), " ", t("Members ({n})", { n: group.members.length })), memberList);

  if (owner) parts.push(await ownerTools(group));
  else {
    const leave = h("div", { class: "card" });
    leave.append(h("button", { type: "button", class: "danger", onclick: guarded(leave, async () => {
      if (!confirm(t("Leave {group}?", { group: group.name }))) return;
      await api("DELETE", `/api/groups/${id}/members/${session.me.id}`);
      await refreshMe();
      location.hash = "#/friends";
      rerender();
    }) }, icon("logout"), t("Leave the group")));
    parts.push(h("h2", {}, icon("logout"), " ", t("Leave")), leave);
  }
  const ownsOne = groups.some((g) => g.my_role === "owner");
  parts.push(h("h2", {}, icon("plus"), " ", t("Another group")),
    h("p", { class: "muted small" }, t(ownsOne ? "You can be in up to 20 groups. Join another with its invite link."
      : "You can be in up to 20 groups and own one of them. Join another with its invite link, or create your own.")),
    joinForm(), ownsOne ? null : createForm((g) => { location.hash = `#/friends/${g.id}`; }));
  show(parts);
}

export async function ownerTools(group) {
  const id = group.id;
  const box = h("div", {});
  const invites = h("div", { class: "card stack" });
  const drawInvites = async () => {
    const list = await api("GET", `/api/groups/${id}/invites`);
    put(invites,
      h("p", { class: "small muted" }, t("An invite link works for anyone signed in, for 7 days.")),
      list.map((inv) => {
        const url = h("input", { class: "invite-url", value: inv.url, readonly: true, "aria-label": t("Invite link"), onfocus: (ev) => ev.target.select() });
        // Copied to the clipboard; where the browser refuses, the link is selected to copy by hand.
        const copy = h("button", { type: "button", class: "quiet", onclick: async () => {
          try {
            await navigator.clipboard.writeText(inv.url);
            copy.replaceChildren(icon("check"), t("Copied"));
            setTimeout(() => copy.replaceChildren(icon("copy"), t("Copy")), 2000);
          } catch (e) {
            url.focus();
          }
        } }, icon("copy"), t("Copy"));
        return h("div", { class: "row spread" }, url, copy,
          h("span", { class: "muted small" }, t("until {date}", { date: new Date(inv.expires_ms).toLocaleDateString(locale) })),
          h("button", { type: "button", class: "link", onclick: guarded(invites, async () => {
            await api("DELETE", `/api/invites/${encodeURIComponent(inv.code)}`);
            await drawInvites();
          }) }, t("revoke")));
      }),
      h("button", { type: "button", onclick: guarded(invites, async () => {
        await api("POST", `/api/groups/${id}/invites`);
        await drawInvites();
      }) }, icon("link"), t("New invite link")));
  };
  await drawInvites();
  const name = h("input", { value: group.name, minlength: "3", maxlength: "40", required: true, "aria-label": t("Group name") });
  const rename = h("form", { class: "card stack" }, h("label", {}, t("Group name"), name), describe(group.description),
    h("div", {}, h("button", { type: "submit" }, t("Save"))));
  rename.addEventListener("submit", guarded(rename, async () => {
    await api("PATCH", `/api/groups/${id}`, { name: name.value, description: rename.querySelector("textarea").value });
    rerender();
  }));
  const del = h("div", { class: "card" });
  del.append(h("button", { type: "button", class: "danger", onclick: guarded(del, async () => {
    if (!confirm(t("Delete {group} with its chat? This cannot be undone.", { group: group.name }))) return;
    await api("DELETE", `/api/groups/${id}`);
    await refreshMe();
    location.hash = "#/friends";
    rerender();
  }) }, icon("trash"), t("Delete the group")));
  box.append(h("h2", {}, icon("link"), " ", t("Invites")), invites, h("h2", {}, icon("edit"), " ", t("Settings")), rename, del);
  return box;
}

export async function viewInvite(code) {
  localStorage.removeItem("jackeman-invite");
  let inv;
  try {
    inv = await api("GET", `/api/invites/${encodeURIComponent(code)}`);
  } catch (e) {
    show(h("h1", {}, t("Invite")), notice(e.status === 404 ? t("This invite is unknown, revoked or expired.") : e.message, "error"),
      h("p", {}, h("a", { href: "/#/" }, t(session.me.group_id ? "Back to your group" : "Create a group instead"))));
    return;
  }
  const box = h("div", { class: "card stack" },
    h("p", {}, t("{name} invites you to the group", { name: inv.group.owner.nickname }), " ", h("strong", {}, inv.group.name), "."),
    inv.group.description ? h("p", { class: "group-description" }, inv.group.description) : null,
    h("p", { class: "muted small" }, t("The invite is valid until {date}.", { date: new Date(inv.expires_ms).toLocaleString(locale) })));
  const mine = await api("GET", "/api/groups");
  if (mine.some((g) => g.id === inv.group.id)) {
    box.append(h("p", {}, t("You are in this group already.")), h("a", { class: "button", href: `/#/friends/${inv.group.id}` }, t("Open it")));
  } else {
    box.append(h("button", { type: "button", onclick: guarded(box, async () => {
      await api("POST", `/api/invites/${encodeURIComponent(code)}/accept`);
      location.href = session.me.group_id ? `/#/friends/${inv.group.id}` : "/#/";
    }) }, icon("plus"), t("Join the group")));
  }
  show(h("h1", {}, t("Join a group")), box);
}
