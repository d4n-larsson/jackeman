// A race's course: its figures (lap, height difference, max climb, total climb) and its height profile as
// a chart. Moving a finger or the mouse along the chart shows the distance and height there.
import { h, locale, t } from "./ui.js";
import { icon } from "./icons.js";

const SVG = "http://www.w3.org/2000/svg";
const W = 600;
const H = 180;

function svg(tag, attrs) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

const km = (m) => `${(m / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} km`;

function figure(label, value, explain) {
  return value === null || value === undefined ? null
    : h("div", { class: "fact", title: t(explain) }, h("span", { class: "muted small" }, t(label)), h("strong", {}, value));
}

// The height at distance d along the profile, between its points.
function heightAt(points, d) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (d <= b.km) return b.km === a.km ? b.m : a.m + ((d - a.km) / (b.km - a.km)) * (b.m - a.m);
  }
  return points[points.length - 1].m;
}

function chart(points) {
  const minKm = points[0].km, maxKm = points[points.length - 1].km || 1;
  let lo = Math.min(...points.map((p) => p.m)), hi = Math.max(...points.map((p) => p.m));
  const pad = Math.max(5, (hi - lo) * 0.1);
  lo -= pad; hi += pad;
  const x = (d) => ((d - minKm) / (maxKm - minKm || 1)) * W;
  const y = (m) => H - ((m - lo) / (hi - lo || 1)) * H;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.km).toFixed(1)},${y(p.m).toFixed(1)}`).join(" ");
  const plot = svg("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", class: "profile-svg", "aria-hidden": "true" });
  plot.append(svg("path", { d: `${line} L${W},${H} L0,${H} Z`, class: "profile-area" }),
    svg("path", { d: line, class: "profile-line", "vector-effect": "non-scaling-stroke" }));
  const marker = h("div", { class: "profile-marker", hidden: true });
  const readout = h("div", { class: "profile-readout", hidden: true });
  const top = Math.round(Math.max(...points.map((p) => p.m)));
  const bottom = Math.round(Math.min(...points.map((p) => p.m)));
  const ticks = [];
  const step = maxKm - minKm > 12 ? 5 : maxKm - minKm > 4 ? 1 : 0.5;
  const tickAt = [];
  for (let d = Math.ceil(minKm / step) * step; d <= maxKm + 1e-9; d += step) tickAt.push(d);
  if (maxKm - tickAt[tickAt.length - 1] > step * 0.6) tickAt.push(maxKm);
  tickAt.forEach((d, i) => {
    const last = i === tickAt.length - 1;
    ticks.push(h("span", { class: "profile-tick" + (last ? " last" : i === 0 ? " first" : ""), "data-left": (x(d) / W) * 100 },
      `${+d.toFixed(1)}${last ? " km" : ""}`));
  });
  // the plot, the marker, the readout and the distances share one box exactly as wide as the plot
  const area = h("div", { class: "profile-plot" }, plot, marker, readout, h("div", { class: "profile-ticks muted small" }, ticks));
  const box = h("div", { class: "profile", role: "img",
    "aria-label": t("Height profile: {km} km, from {low} to {high} m above sea level", { km: +(maxKm - minKm).toFixed(2), low: bottom, high: top }) },
  h("span", { class: "profile-max muted small" }, `${top} m`),
  h("span", { class: "profile-min muted small" }, `${bottom} m`),
  area);
  // positions are data, set through the CSSOM (no inline style in markup)
  box.querySelectorAll("[data-left]").forEach((el) => el.style.setProperty("left", `${el.dataset.left}%`));
  const show = (ev) => {
    const r = plot.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
    const d = minKm + f * (maxKm - minKm);
    const m = heightAt(points, d);
    marker.hidden = readout.hidden = false;
    marker.style.setProperty("left", `${f * 100}%`);
    readout.style.setProperty("left", `${f * 100}%`);
    readout.classList.toggle("flip", f > 0.6);
    readout.textContent = `${d.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km · ${Math.round(m)} m`;
  };
  box.addEventListener("pointermove", show);
  box.addEventListener("pointerdown", show);
  box.addEventListener("pointerleave", () => { marker.hidden = readout.hidden = true; });
  return box;
}

const LOOP_COLORS = { red: "loop-red", blue: "loop-blue", green: "loop-green", black: "loop-black" };
const kmText = (k) => `${k.toLocaleString(locale, { maximumFractionDigits: 2 })} km`;

// The race as a bar of its laps: each lap a block as long as its loop, colored by the loop, in order; a
// segment whose laps are not published is one hatched block. Labels below say loop, length and technique.
function diagram(segments) {
  const known = segments.every((g) => g.laps !== null && g.laps !== undefined);
  const blocks = [];
  for (const [i, g] of segments.entries()) {
    for (let n = 0; n < (g.laps || 1); n++) blocks.push({ g, i, unknown: g.laps === null || g.laps === undefined });
  }
  const gap = 0.012;
  const total = blocks.reduce((t, b) => t + b.g.km, 0);
  const free = 1 - gap * (blocks.length - 1);
  const bar = svg("svg", { viewBox: "0 0 1000 40", preserveAspectRatio: "none", class: "course-bar", "aria-hidden": "true" });
  const defs = svg("defs", {});
  const hatch = svg("pattern", { id: "hatch", width: "8", height: "8", patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
  hatch.append(svg("rect", { width: "4", height: "8", class: "hatch-line" }));
  defs.append(hatch);
  bar.append(defs);
  let x = 0;
  for (const b of blocks) {
    const w = (b.g.km / total) * free * 1000;
    const cls = `seg ${LOOP_COLORS[b.g.loop.toLowerCase()] || "loop-other"}${b.unknown ? " unknown" : ""}`;
    bar.append(svg("rect", { x: x.toFixed(1), y: "4", width: Math.max(1, w).toFixed(1), height: "32", rx: "5", class: cls }));
    if (b.unknown) bar.append(svg("rect", { x: x.toFixed(1), y: "4", width: Math.max(1, w).toFixed(1), height: "32", rx: "5", fill: "url(#hatch)" }));
    x += w + gap * 1000;
  }
  const legend = segments.map((g) => h("div", { class: "seg-label" },
    h("span", { class: `seg-swatch ${LOOP_COLORS[g.loop.toLowerCase()] || "loop-other"}` }),
    h("span", {}, `${g.laps ? `${g.laps} × ` : ""}${kmText(g.km)} ${t(g.loop)}`,
      g.technique ? h("span", { class: "muted" }, ` · ${t(g.technique)}`) : null,
      g.laps ? null : h("span", { class: "muted" }, " · " + t("laps not published")))));
  const sum = segments.reduce((t, g) => t + g.km * (g.laps || 0), 0);
  return h("div", { class: "course-diagram", role: "img",
    "aria-label": segments.map((g) => `${g.laps ? t(g.laps === 1 ? "{n} lap of" : "{n} laps of", { n: g.laps }) + " " : ""}${kmText(g.km)} ${t(g.loop)}${g.technique ? `, ${t(g.technique)}` : ""}`).join(t(", then ")) },
  known ? h("div", { class: "course-ends muted small" }, h("span", {}, t("Start")), h("span", {}, `${t("Finish")} · ${kmText(Math.round(sum * 100) / 100)}`)) : null,
  bar,
  h("div", { class: "seg-labels small" }, legend),
  h("p", { class: "muted small" }, t("Colours are the organisers' loop names.")),
  known ? null : h("p", { class: "muted small" }, t("The loops used, as published; the laps of each are not published yet.")));
}

// The course section of a race page, or null when the race has no course.
export function courseSection(course) {
  if (!course) return null;
  const lap = course.lap_m === null ? null : (course.laps && course.laps > 1 ? `${km(course.lap_m)} × ${course.laps}` : km(course.lap_m));
  const facts = [
    figure("Lap", lap, "The length of one lap, and how many laps the race has"),
    figure("Height difference", course.height_difference_m === null ? null : `${course.height_difference_m} m`, "Between the highest and the lowest point of the course"),
    figure("Max climb", course.max_climb_m === null ? null : `${course.max_climb_m} m`, "The biggest single climb, without a break"),
    figure("Total climb", course.total_climb_m === null ? null : `${course.total_climb_m} m`, "All the climbing in one lap"),
  ].filter(Boolean);
  return [
    h("h2", {}, icon("mountain"), " ", t("Course"), course.name ? h("span", { class: "muted" }, ` · ${course.name}`) : null),
    facts.length ? h("div", { class: "facts" }, facts) : null,
    course.segments && course.segments.length ? diagram(course.segments) : null,
    course.points.length >= 2 ? chart(course.points) : null,
    course.source ? h("p", { class: "muted small" }, t("Source: {source}", { source: course.source })) : null,
  ];
}
