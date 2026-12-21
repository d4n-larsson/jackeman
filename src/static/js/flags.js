// Flags of the skiing nations, by FIS (IOC) code, drawn as small inline SVGs on a 30×20 box: no images to
// load, so the pages' Content-Security-Policy stays as it is. Coats of arms are left out (invisible at
// this size). A code without a flag, such as AIN for neutral athletes, shows as a plain chip.
import { t } from "./ui.js";

const box = (fill) => `<rect width="30" height="20" fill="${fill}"/>`;
const vert = (...c) => c.map((f, i) => `<rect x="${(30 / c.length) * i}" width="${30 / c.length + 0.1}" height="20" fill="${f}"/>`).join("");
const horiz = (...c) => c.map((f, i) => `<rect y="${(20 / c.length) * i}" width="30" height="${20 / c.length + 0.1}" fill="${f}"/>`).join("");
const nordic = (bg, cross, inner) => {
  const w = inner ? 5 : 3.6;
  let s = box(bg) + `<rect x="${11 - w / 2}" width="${w}" height="20" fill="${cross}"/><rect y="${10 - w / 2}" width="30" height="${w}" fill="${cross}"/>`;
  if (inner) s += `<rect x="10" width="2" height="20" fill="${inner}"/><rect y="9" width="30" height="2" fill="${inner}"/>`;
  return s;
};
const star = (cx, cy, r, fill) => {
  const p = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.4 : r;
    p.push(`${(cx + d * Math.cos(a)).toFixed(2)},${(cy + d * Math.sin(a)).toFixed(2)}`);
  }
  return `<polygon points="${p.join(" ")}" fill="${fill}"/>`;
};
const unionJack = '<rect width="30" height="20" fill="#012169"/>'
  + '<path d="M0,0 30,20M30,0 0,20" stroke="#fff" stroke-width="4"/>'
  + '<path d="M0,0 30,20M30,0 0,20" stroke="#C8102E" stroke-width="1.4"/>'
  + '<path d="M15,0V20M0,10H30" stroke="#fff" stroke-width="6"/>'
  + '<path d="M15,0V20M0,10H30" stroke="#C8102E" stroke-width="3.4"/>';
const stripes = (n, a, b) => Array.from({ length: n }, (_, i) =>
  `<rect y="${(20 / n) * i}" width="30" height="${20 / n + 0.05}" fill="${i % 2 ? b : a}"/>`).join("");
const leaf = '<polygon fill="#D80621" points="15,3.5 16.2,5.8 17.6,5.2 17.1,8 19.2,6.4 19.8,7.6 21.2,7.3 20.6,9.6 '
  + '21.6,10.1 18.4,12.8 18.8,14 15.5,13.5 15.6,16.5 14.4,16.5 14.5,13.5 11.2,14 11.6,12.8 8.4,10.1 9.4,9.6 8.8,7.3 '
  + '10.2,7.6 10.8,6.4 12.9,8 12.4,5.2 13.8,5.8"/>';

const FLAGS = {
  NOR: ["Norway", nordic("#BA0C2F", "#fff", "#00205B")],
  SWE: ["Sweden", nordic("#006AA7", "#FECC02")],
  FIN: ["Finland", nordic("#fff", "#002F6C")],
  DEN: ["Denmark", nordic("#C8102E", "#fff")],
  ISL: ["Iceland", nordic("#02529C", "#fff", "#DC1E35")],
  GER: ["Germany", horiz("#000", "#DD0000", "#FFCE00")],
  AUT: ["Austria", horiz("#C8102E", "#fff", "#C8102E")],
  SUI: ["Switzerland", box("#DA291C") + '<rect x="13" y="4" width="4" height="12" fill="#fff"/><rect x="9" y="8" width="12" height="4" fill="#fff"/>'],
  ITA: ["Italy", vert("#009246", "#fff", "#CE2B37")],
  FRA: ["France", vert("#0055A4", "#fff", "#EF4135")],
  AND: ["Andorra", '<rect width="9" height="20" fill="#10069F"/><rect x="9" width="12" height="20" fill="#FEDD00"/><rect x="21" width="9" height="20" fill="#D50032"/>'],
  ESP: ["Spain", '<rect width="30" height="20" fill="#AA151B"/><rect y="5" width="30" height="10" fill="#F1BF00"/>'],
  BEL: ["Belgium", vert("#000", "#FDDA24", "#EF3340")],
  NED: ["Netherlands", horiz("#AE1C28", "#fff", "#21468B")],
  LUX: ["Luxembourg", horiz("#ED2939", "#fff", "#00A1DE")],
  IRL: ["Ireland", vert("#169B62", "#fff", "#FF883E")],
  GBR: ["Great Britain", unionJack],
  CZE: ["Czechia", horiz("#fff", "#D7141A") + '<polygon points="0,0 15,10 0,20" fill="#11457E"/>'],
  SVK: ["Slovakia", horiz("#fff", "#0B4EA2", "#EE1C25") + '<path d="M7,4.5h7v6.5c0,2.6-1.8,4-3.5,4.8C8.8,15,7,13.6,7,11z" fill="#EE1C25" stroke="#fff" stroke-width=".7"/><path d="M10.5,6v7M9,8h3M8.5,10h4" stroke="#fff" stroke-width=".9"/>'],
  SLO: ["Slovenia", horiz("#fff", "#005DA4", "#ED1C24") + '<path d="M6.5,3h5v4.5c0,1.8-1.3,2.8-2.5,3.3c-1.2-.5-2.5-1.5-2.5-3.3z" fill="#005DA4" stroke="#ED1C24" stroke-width=".6"/>'],
  POL: ["Poland", horiz("#fff", "#DC143C")],
  EST: ["Estonia", horiz("#0072CE", "#000", "#fff")],
  LAT: ["Latvia", box("#9E3039") + '<rect y="8" width="30" height="4" fill="#fff"/>'],
  LTU: ["Lithuania", horiz("#FDB913", "#006A44", "#C1272D")],
  UKR: ["Ukraine", horiz("#0057B7", "#FFD700")],
  BUL: ["Bulgaria", horiz("#fff", "#00966E", "#D62612")],
  ROU: ["Romania", vert("#002B7F", "#FCD116", "#CE1126")],
  HUN: ["Hungary", horiz("#CD2A3E", "#fff", "#436F4D")],
  CRO: ["Croatia", horiz("#FF0000", "#fff", "#171796") + '<rect x="12" y="7" width="6" height="6" fill="#fff"/>'
    + [[12, 7], [16, 7], [14, 9], [12, 11], [16, 11]].map(([x, y]) => `<rect x="${x}" y="${y}" width="2" height="2" fill="#FF0000"/>`).join("")],
  SRB: ["Serbia", horiz("#C6363C", "#0C4076", "#fff")],
  GRE: ["Greece", stripes(9, "#0D5EAF", "#fff") + '<rect width="11.1" height="11.1" fill="#0D5EAF"/><rect x="4.45" width="2.2" height="11.1" fill="#fff"/><rect y="4.45" width="11.1" height="2.2" fill="#fff"/>'],
  TUR: ["Türkiye", box("#E30A17") + '<circle cx="11" cy="10" r="5" fill="#fff"/><circle cx="12.3" cy="10" r="4" fill="#E30A17"/>' + star(17.5, 10, 2.3, "#fff")],
  GEO: ["Georgia", box("#fff") + '<rect x="13" width="4" height="20" fill="#FF0000"/><rect y="8" width="30" height="4" fill="#FF0000"/>'
    + [[6.5, 4], [23.5, 4], [6.5, 16], [23.5, 16]].map(([x, y]) => `<path d="M${x - 1.6},${y}h3.2M${x},${y - 1.6}v3.2" stroke="#FF0000" stroke-width="1.2"/>`).join("")],
  ARM: ["Armenia", horiz("#D90012", "#0033A0", "#F2A800")],
  RUS: ["Russia", horiz("#fff", "#0039A6", "#D52B1E")],
  KAZ: ["Kazakhstan", box("#00AFCA") + '<circle cx="15" cy="9" r="3.5" fill="#FEC50C"/><rect x="2" y="2" width="1.2" height="16" fill="#FEC50C"/>'],
  MGL: ["Mongolia", vert("#DA2032", "#015197", "#DA2032")],
  CHN: ["China", box("#EE1C25") + star(5, 5, 3, "#FFFF00") + [[10, 2], [12, 4], [12, 7], [10, 9]].map(([x, y]) => star(x, y, 1, "#FFFF00")).join("")],
  JPN: ["Japan", box("#fff") + '<circle cx="15" cy="10" r="6" fill="#BC002D"/>'],
  KOR: ["Korea", box("#fff") + '<path d="M10,10a5,5 0 0,1 10,0z" fill="#CD2E3A"/><path d="M10,10a5,5 0 0,0 10,0z" fill="#0047A0"/>'
    + [[5, 4, 33], [25, 4, -33], [5, 16, -33], [25, 16, 33]].map(([x, y, a]) =>
      `<g transform="translate(${x},${y}) rotate(${a})" fill="#000"><rect x="-2" y="-1.6" width="4" height=".7"/><rect x="-2" y="-.35" width="4" height=".7"/><rect x="-2" y=".9" width="4" height=".7"/></g>`).join("")],
  USA: ["United States", stripes(13, "#B22234", "#fff") + '<rect width="12" height="10.77" fill="#3C3B6E"/>'
    + Array.from({ length: 20 }, (_, i) => `<circle cx="${1.5 + (i % 5) * 2.25}" cy="${1.4 + Math.floor(i / 5) * 2.6}" r=".55" fill="#fff"/>`).join("")],
  CAN: ["Canada", box("#fff") + '<rect width="7.5" height="20" fill="#D80621"/><rect x="22.5" width="7.5" height="20" fill="#D80621"/>' + leaf],
  AUS: ["Australia", box("#012169") + `<g transform="scale(.5)">${unionJack}</g>` + star(7.5, 15, 2.2, "#fff") + star(23, 5, 1, "#fff") + star(20, 10, 1, "#fff") + star(26, 9, 1, "#fff") + star(23, 16, 1.1, "#fff")],
  NZL: ["New Zealand", box("#012169") + `<g transform="scale(.5)">${unionJack}</g>` + [[23, 4.5], [20, 10], [26, 9], [23, 16]].map(([x, y]) => star(x, y, 1.3, "#fff") + star(x, y, 0.8, "#C8102E")).join("")],
  ARG: ["Argentina", horiz("#74ACDF", "#fff", "#74ACDF") + '<circle cx="15" cy="10" r="2" fill="#F6B40E"/>'],
  CHI: ["Chile", '<rect width="30" height="10" fill="#fff"/><rect y="10" width="30" height="10" fill="#D52B1E"/><rect width="10" height="10" fill="#0039A6"/>' + star(5, 5, 2.5, "#fff")],
  BRA: ["Brazil", box("#009C3B") + '<polygon points="15,2.5 27.5,10 15,17.5 2.5,10" fill="#FFDF00"/><circle cx="15" cy="10" r="4.5" fill="#002776"/>'],
  ISR: ["Israel", box("#fff") + '<rect y="2" width="30" height="3" fill="#0038B8"/><rect y="15" width="30" height="3" fill="#0038B8"/>'
    + '<path d="M15,6.4 18.1,11.8H11.9zM15,13.6 11.9,8.2H18.1z" fill="none" stroke="#0038B8" stroke-width=".9"/>'],
  LIE: ["Liechtenstein", horiz("#002B7F", "#CE1126")],
  MON: ["Monaco", horiz("#CE1126", "#fff")],
};

const NAMES = { AIN: "Individual Neutral Athletes" };
const parser = new DOMParser();
const cache = new Map();

// The flag of a nation code, or a chip with the code when there is none.
export function flag(code) {
  const known = FLAGS[code];
  if (!known) return chip(code);
  if (!cache.has(code)) {
    const doc = parser.parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20" preserveAspectRatio="none">${known[1]}</svg>`, "image/svg+xml");
    cache.set(code, doc.documentElement);
  }
  const el = document.importNode(cache.get(code), true);
  el.setAttribute("class", "flag");
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", t(known[0]));
  const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
  title.textContent = t(known[0]);
  el.prepend(title);
  return el;
}

function chip(code) {
  const el = document.createElement("span");
  el.className = "flag none";
  el.setAttribute("aria-hidden", "true");
  el.title = NAMES[code] ? t(NAMES[code]) : code;
  return el;
}

// A nation's name in the user's language, or its code when it has none.
export function nationName(code) {
  const name = FLAGS[code] ? FLAGS[code][0] : NAMES[code];
  return name ? t(name) : code;
}

// A nation as shown next to a skier: its flag and its code.
export function nation(code) {
  const el = document.createElement("span");
  el.className = "nation-tag";
  const text = document.createElement("span");
  text.className = "nation-code";
  text.textContent = code;
  el.append(flag(code), " ", text);
  return el;
}
