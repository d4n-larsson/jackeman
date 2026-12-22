// A chat board, with its live events and the messages' reactions.
import { api, guarded, h, locale, notice, onCleanup, put, session, show, t } from "./ui.js";
import { onLive } from "./live.js";
import { icon } from "./icons.js";

// The emojis of the picker: the winter and the race first, then faces, hands and hearts.
const EMOJIS = [
  "⛷️", "🎿", "❄️", "☃️", "🏔️", "🥇", "🥈", "🥉", "🏆", "🏅", "⏱️", "🔥", "💪", "🚀",
  "😀", "😂", "🤣", "😅", "😍", "😎", "🤔", "😮", "😬", "😢", "😭", "😡", "🙈", "🥳",
  "🤞", "👏", "🙌", "👍", "👎", "🙏", "❤️", "💙", "💛", "🎉", "🍀", "☕",
];

// The reactions a message can get: the server takes only these.
const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "🎉", "🥇"];

export function chatBox(board, ownerId) {
  const list = h("div", { class: "chat-list", "aria-live": "polite" });
  const older = h("button", { type: "button", class: "quiet" }, t("Load older messages"));
  const input = h("input", { name: "text", maxlength: "500", placeholder: t("Write a message"), "aria-label": t("Message"), autocomplete: "off" });
  // The emoji picker: a panel above the field; an emoji goes in where the cursor is.
  const panel = h("div", { class: "emoji-panel", role: "group", "aria-label": t("Emojis"), hidden: true });
  const toggle = h("button", { type: "button", class: "quiet emoji-toggle", "aria-label": t("Add an emoji"), "aria-expanded": "false" }, "🙂");
  const openPanel = (on) => {
    panel.hidden = !on;
    toggle.setAttribute("aria-expanded", String(on));
  };
  const insert = (emoji) => {
    const at = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? at;
    const text = input.value.slice(0, at) + emoji + input.value.slice(end);
    if (text.length > 500) return;
    input.value = text;
    input.focus();
    input.setSelectionRange(at + emoji.length, at + emoji.length);
  };
  panel.append(...EMOJIS.map((emoji) => h("button", { type: "button", onclick: () => insert(emoji) }, emoji)));
  panel.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") { openPanel(false); toggle.focus(); }
  });
  const outside = (ev) => { if (!panel.hidden && !panel.contains(ev.target) && !toggle.contains(ev.target)) openPanel(false); };
  document.addEventListener("click", outside);
  onCleanup(() => document.removeEventListener("click", outside));
  const form = h("form", {}, input, toggle, h("button", { type: "submit" }, icon("send"), h("span", { class: "button-label" }, t("Send"))));
  const box = h("div", { class: "chat" }, older, list, panel, form);
  toggle.addEventListener("click", () => {
    openPanel(panel.hidden);
    // the field under the panel stays in view (above the tab bar on a phone)
    if (!panel.hidden) form.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
  session.viewing = board;
  onCleanup(() => { if (session.viewing === board) session.viewing = null; });
  let oldest = null;
  const seen = new Set();
  // id of each message on the page → a function that takes its new reactions and draws them
  const redraw = new Map();
  const mineOf = (m, emoji) => (m.reactions || []).some((r) => r.emoji === emoji && r.users.some((u) => u.user_id === session.me.id));
  const react = (m, emoji) => guarded(box, async () => {
    const res = await api("PUT", `/api/messages/${m.id}/reactions`, { emoji, on: !mineOf(m, emoji) });
    redraw.get(m.id)?.(res.reactions);
  });
  // A message's reactions: a pill per emoji with its count (yours marked, who gave it on hover), set on the
  // message's lower edge, and a button for the header that opens the eight to choose from under the text.
  const reactionsOf = (m) => {
    const row = h("div", { class: "reactions" });
    const pick = h("div", { class: "reaction-pick", role: "group", "aria-label": t("Add a reaction"), hidden: true });
    const open = h("button", { type: "button", class: "link react-open", "aria-label": t("Add a reaction"), "aria-expanded": "false" }, icon("smile"));
    const show = (on) => {
      pick.hidden = !on;
      open.setAttribute("aria-expanded", String(on));
    };
    open.addEventListener("click", () => show(pick.hidden));
    const draw = () => {
      put(pick, REACTIONS.map((emoji) => h("button", {
        type: "button", "aria-pressed": String(mineOf(m, emoji)), onclick: () => { show(false); react(m, emoji)(); },
      }, emoji)));
      put(row, (m.reactions || []).map((r) => {
        const mine = r.users.some((u) => u.user_id === session.me.id);
        const names = r.users.map((u) => u.nickname).join(", ");
        return h("button", { type: "button", class: "reaction" + (mine ? " on" : ""), "aria-pressed": String(mine), title: names,
          "aria-label": `${r.emoji} ${r.users.length}: ${names}`, onclick: react(m, r.emoji) }, r.emoji, h("span", { class: "n" }, r.users.length));
      }));
    };
    redraw.set(m.id, (reactions) => { m.reactions = reactions; draw(); });
    draw();
    return { open, row, pick };
  };
  const canDelete = (m) => m.author.user_id === session.me.id || session.me.admin || ownerId === session.me.id;
  // A message: name and time, the text, its reactions on the lower edge, and its actions (react, delete) in
  // a small toolbar on the upper edge that shows on hover, or on a touch screen when the message is tapped.
  const item = (m) => {
    const reactions = reactionsOf(m);
    const remove = canDelete(m) ? h("button", { type: "button", class: "link", "aria-label": t("Delete message") }, icon("trash")) : null;
    const el = h("div", { class: "msg" + (m.author.user_id === session.me.id ? " mine" : ""), "data-id": m.id },
      h("div", { class: "row spread" },
        h("span", { class: "who" }, m.author.nickname),
        h("span", { class: "muted small" }, new Date(m.at_ms).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" }))),
      h("div", { class: "text" }, m.text),
      reactions.pick,
      reactions.row,
      h("div", { class: "msg-actions" }, reactions.open, remove));
    if (remove) {
      remove.addEventListener("click", guarded(box, async () => {
        if (!confirm(t("Delete this message?"))) return;
        await api("DELETE", `/api/messages/${m.id}`);
        el.remove();
      }));
    }
    return el;
  };
  const add = (msgs, atTop) => {
    const fresh = msgs.filter((m) => !seen.has(m.id));
    fresh.forEach((m) => seen.add(m.id));
    const els = fresh.map(item);
    if (atTop) list.prepend(...els);
    else list.append(...els);
  };
  const load = async () => {
    const page = await api("GET", `/api/boards/${board}/messages` + (oldest ? `?before=${oldest}` : ""));
    if (page.length) oldest = page[page.length - 1].id;
    const first = !list.childElementCount;
    add(page.slice().reverse(), true);
    older.hidden = page.length < 50;
    if (first) list.scrollTop = list.scrollHeight;
  };
  older.addEventListener("click", guarded(box, load));
  // Tapping a message (not one of its buttons) shows its actions, and hides those of the one tapped before.
  list.addEventListener("click", (ev) => {
    const msg = ev.target.closest(".msg");
    if (!msg || ev.target.closest("button")) return;
    list.querySelectorAll(".msg.active").forEach((other) => { if (other !== msg) other.classList.remove("active"); });
    msg.classList.toggle("active");
  });
  form.addEventListener("submit", guarded(box, async () => {
    const text = input.value.trim();
    if (!text) return;
    const m = await api("POST", `/api/boards/${board}/messages`, { text });
    input.value = "";
    openPanel(false);
    add([m], false);
    list.scrollTop = list.scrollHeight;
  }));
  onLive((ev) => {
    if (ev.kind === "message" && ev.message && ev.message.board === board) {
      const atEnd = list.scrollTop + list.clientHeight >= list.scrollHeight - 20;
      add([ev.message], false);
      if (atEnd) list.scrollTop = list.scrollHeight;
    } else if (ev.kind === "reactions" && ev.board === board && redraw.has(ev.id)) {
      redraw.get(ev.id)(ev.reactions);
    } else if (ev.kind === "deleted" && ev.board === board) {
      const el = list.querySelector(`[data-id="${Number(ev.id)}"]`);
      if (el) el.remove();
    }
  });
  load().catch((e) => box.append(notice(e.message, "error")));
  return box;
}

// #/chat (the board of the group last seen, else the first), #/chat/{id} (a group's) and #/chat/everyone.
export async function viewChat(wanted) {
  const groups = await api("GET", "/api/groups");
  const remembered = Number(sessionStorage.getItem("jackeman-chat"));
  const group = wanted === "everyone" ? null
    : groups.find((g) => g.id === wanted) || groups.find((g) => g.id === remembered) || groups[0];
  if (group) sessionStorage.setItem("jackeman-chat", String(group.id));
  const chip = (href, on, text) => h("a", { class: "chip" + (on ? " on" : ""), href, "aria-current": on ? "page" : null }, text);
  const tabs = h("div", { class: "chips scroll", role: "group", "aria-label": t("Board") },
    groups.map((g) => chip(`/#/chat/${g.id}`, group && g.id === group.id, g.name)),
    chip("/#/chat/everyone", !group, t("Everyone")));
  show(h("h1", {}, t("Chat")), tabs,
    h("p", { class: "muted small" }, group ? t("Only the members of {group} read this.", { group: group.name }) : t("Everyone's board. Be nice.")),
    group ? chatBox(`group-${group.id}`, group.owner.user_id) : chatBox("global", null));
}

