// Line icons, drawn on a 24×24 grid as inline SVG (no images to load, so the Content-Security-Policy stays
// as it is). They inherit the text color. icon(name) is decorative; icon(name, label) is announced.

const SVG = "http://www.w3.org/2000/svg";

// Each icon: a list of shapes, a path's "d" or ["circle", cx, cy, r].
const ICONS = {
  home: ["M3 10.5 12 3l9 7.5", "M5 9.5V21h5v-6h4v6h5V9.5"],
  races: ["M5 21V3.5", "M5 4h12l-2.5 4.5L17 13H5"],
  standings: ["M3 21h18", "M4.5 21v-7h5v7", "M9.5 21V8h5v13", "M14.5 21v-4.5h5V21"],
  groups: [["circle", 9, 8, 3.5], "M2.5 20a6.5 6.5 0 0 1 13 0", ["circle", 17, 9, 2.6], "M16.5 14.2A5 5 0 0 1 21.5 19.5"],
  chat: ["M4 4.5h16v11.5H9.5L4 20.5z"],
  smile: [["circle", 12, 12, 9], "M8.5 14.5a4.2 4.2 0 0 0 7 0", "M9 9.5v.5", "M15 9.5v.5"],
  user: [["circle", 12, 8, 4], "M4 21a8 8 0 0 1 16 0"],
  shield: ["M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"],
  info: [["circle", 12, 12, 9], "M12 11v6", "M12 7.5v.01"],
  send: ["M3.5 11.5 20.5 4l-6 17-3.5-7.5z", "M11 13.5 20.5 4"],
  trash: ["M4 7h16", "M9.5 7V4h5v3", "M6 7l1 14h10l1-14", "M10 11v6", "M14 11v6"],
  close: ["M6 6l12 12", "M18 6 6 18"],
  clock: [["circle", 12, 12, 9], "M12 7v5l3.5 2"],
  check: ["M4.5 12.5l5 5 10-11"],
  trophy: ["M7.5 4h9v5a4.5 4.5 0 0 1-9 0z", "M7.5 6H4.5v1a3.5 3.5 0 0 0 3.5 3.5", "M16.5 6h3v1a3.5 3.5 0 0 1-3.5 3.5",
    "M12 13.5V17", "M8 21h8", "M9.5 17h5v4h-5z"],
  link: ["M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1", "M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"],
  logout: ["M10 4H5v16h5", "M15 8l4 4-4 4", "M19 12H9"],
  image: ["M4 5h16v14H4z", "M4 16l5-5 4 4 2-2 5 5", ["circle", 15.5, 9, 1.5]],
  plus: ["M12 5v14", "M5 12h14"],
  search: [["circle", 11, 11, 6.5], "M16 16l4.5 4.5"],
  chevron: ["M6.5 9.5 12 15l5.5-5.5"],
  copy: ["M9 9h11v11H9z", "M15 9V4H4v11h5"],
  edit: ["M4 20h4L19 9l-4-4L4 16z", "M13.5 6.5l4 4"],
  mountain: ["M2.5 19.5 9 8.5l4 6 3-4 5.5 9z", "M9 8.5l2 3.2"],
  calendar: ["M4 6h16v14H4z", "M4 10.5h16", "M8.5 3.5v5", "M15.5 3.5v5"],
  medal: [["circle", 12, 15, 5.5], "M8.5 3h7l-2 6.5h-3z", "M12 12.5v5"],
};

// The icon called name, sized to the text; with a label, screen readers announce it.
export function icon(name, label) {
  const el = document.createElementNS(SVG, "svg");
  el.setAttribute("viewBox", "0 0 24 24");
  el.setAttribute("class", `icon icon-${name}`);
  el.setAttribute("fill", "none");
  el.setAttribute("stroke", "currentColor");
  el.setAttribute("stroke-width", "2");
  el.setAttribute("stroke-linecap", "round");
  el.setAttribute("stroke-linejoin", "round");
  if (label) {
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", label);
  } else {
    el.setAttribute("aria-hidden", "true");
  }
  for (const shape of ICONS[name] || []) {
    let part;
    if (typeof shape === "string") {
      part = document.createElementNS(SVG, "path");
      part.setAttribute("d", shape);
    } else {
      part = document.createElementNS(SVG, "circle");
      part.setAttribute("cx", shape[1]);
      part.setAttribute("cy", shape[2]);
      part.setAttribute("r", shape[3]);
    }
    el.append(part);
  }
  return el;
}

// The names there are icons for (for a test page).
export const iconNames = Object.keys(ICONS);
