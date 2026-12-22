// The live events of /ws: the global board and the user's groups. Views subscribe with onLive (until the
// view changes); the navigation subscribes for good with onLiveAlways.
import { onCleanup, session } from "./ui.js";

const live = new Set();

export function onLive(fn) {
  live.add(fn);
  onCleanup(() => live.delete(fn));
}

export function onLiveAlways(fn) {
  live.add(fn);
}

let backoff = 1000;
let socket = null;

// Opens the live events once the user is in a group (the server refuses the socket before); a second
// call while one is open does nothing.
export function connect() {
  if (!session.me || !session.me.group_id || socket) return;
  socket = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");
  socket.addEventListener("open", () => { backoff = 1000; });
  socket.addEventListener("message", (ev) => {
    let data;
    try { data = JSON.parse(ev.data); } catch (e) { return; }
    for (const fn of [...live]) fn(data);
  });
  socket.addEventListener("close", () => {
    socket = null;
    setTimeout(connect, backoff);
    backoff = Math.min(backoff * 2, 30000);
  });
}
