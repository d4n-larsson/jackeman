// Groups: the welcome, the Friends page with the owner's tools, and invites.
import { api, guarded, h, locale, notice, put, rerender, session, show, t } from "./ui.js";
import { connect } from "./live.js";
import { icon } from "./icons.js";

// The welcome screen of a user in no group: jackeman is played in a group, so they create one or join one.
export function viewWelcome() {
  const name = h("input", { name: "name", minlength: "3", maxlength: "40", required: true, placeholder: t("Group name"), "aria-label": t("Group name") });
  const create = h("form", { class: "card stack" },
    h("strong", {}, icon("plus"), " ", t("Create your group")),
    h("p", { class: "muted small" }, t("You will be its owner, and invite your friends with a link.")),
    h("div", { class: "row" }, name, h("button", { type: "submit" }, t("Create"))));
  create.addEventListener("submit", guarded(create, async () => {
    const g = await api("POST", "/api/groups", { name: name.value });
    session.me.group_id = g.id;
    connect();
    location.hash = "#/";
    rerender();
  }));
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
  show(h("h1", {}, t("Welcome, {name}", { name: session.me.nickname })),
    h("p", {}, t("jackeman is played in a group: you bet against your friends, see each other's picks once a race "
      + "has started, and chat. Create a group and invite them, or join the group you were invited to.")),
    create, join);
}

// #/friends: the people of the user's group. Its standings, chat and picks have their own tabs.
export async function viewGroup(id) {
  const group = await api("GET", `/api/groups/${id}`);
  const owner = group.owner.user_id === session.me.id;
  const parts = [h("h1", {}, t("Friends")), h("p", { class: "muted" }, t("{group} · owner {name}", { group: group.name, name: group.owner.nickname }))];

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
      session.me.group_id = null;
      location.hash = "#/";
      rerender();
    }) }, icon("logout"), t("Leave the group")));
    parts.push(h("h2", {}, icon("logout"), " ", t("Leave")), leave);
  }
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
      list.map((inv) => h("div", { class: "row spread" },
        h("input", { value: inv.url, readonly: true, "aria-label": t("Invite link"), onfocus: (ev) => ev.target.select() }),
        h("span", { class: "muted small" }, t("until {date}", { date: new Date(inv.expires_ms).toLocaleDateString(locale) })),
        h("button", { type: "button", class: "link", onclick: guarded(invites, async () => {
          await api("DELETE", `/api/invites/${encodeURIComponent(inv.code)}`);
          await drawInvites();
        }) }, t("revoke")))),
      h("button", { type: "button", onclick: guarded(invites, async () => {
        await api("POST", `/api/groups/${id}/invites`);
        await drawInvites();
      }) }, icon("link"), t("New invite link")));
  };
  await drawInvites();
  const name = h("input", { value: group.name, minlength: "3", maxlength: "40", required: true, "aria-label": t("Group name") });
  const rename = h("form", { class: "card row" }, name, h("button", { type: "submit" }, t("Rename")));
  rename.addEventListener("submit", guarded(rename, async () => {
    await api("PATCH", `/api/groups/${id}`, { name: name.value });
    rerender();
  }));
  const del = h("div", { class: "card" });
  del.append(h("button", { type: "button", class: "danger", onclick: guarded(del, async () => {
    if (!confirm(t("Delete {group} with its chat? This cannot be undone.", { group: group.name }))) return;
    await api("DELETE", `/api/groups/${id}`);
    session.me.group_id = null;
    location.hash = "#/";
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
    h("p", { class: "muted small" }, t("The invite is valid until {date}.", { date: new Date(inv.expires_ms).toLocaleString(locale) })));
  if (session.me.group_id === inv.group.id) {
    box.append(h("p", {}, t("You are in this group already.")), h("a", { class: "button", href: "/#/" }, t("Open it")));
  } else if (session.me.group_id) {
    box.append(notice(t("You are in another group. A user is in one group at a time: leave yours first (an owner deletes it), then open this link again.")),
      h("a", { class: "button", href: "/#/friends" }, t("Your group")));
  } else {
    box.append(h("button", { type: "button", onclick: guarded(box, async () => {
      await api("POST", `/api/invites/${encodeURIComponent(code)}/accept`);
      session.me.group_id = inv.group.id;
      location.href = "/#/";
    }) }, icon("plus"), t("Join the group")));
  }
  show(h("h1", {}, t("Join a group")), box);
}
