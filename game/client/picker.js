// The piece picker: one row of thumbnail buttons for kind, profile, low side, colour and layer,
// each a rendered preview (render/thumbs.js) of what that choice would give with the rest of the
// pick as it is. The row is redrawn when a pick changes. Shared by the map's edit mode and the
// standalone builder.
import { C } from "./render/palette.js";
import { renderThumb } from "./render/thumbs.js";

export const KINDS = ["cube", "slope", "corner", "inner"], PROFILES = ["straight", "convex", "concave"], DIRS = ["N", "E", "S", "W"];
export const COLORS = [[C.LAV, "Lavender"], [C.CYAN, "Cyan"], [C.PEACH, "Peach"], [C.PINK, "Pink"]];
export const LAYERS = 3;

// Corners take two low sides; the chosen compass point names the first and the next clockwise.
export function pieceDir(kind, d) { return kind === "cube" ? "" : kind === "slope" ? d : { N: "NE", E: "SE", S: "SW", W: "NW" }[d]; }
const piece = (kind, profile, dir, color) => ({ kind: kind === "cube" ? "box" : kind, dir: pieceDir(kind, dir), profile, x: 0, y: 0, z: 0, w: 1, d: 1, h: 1, color });

const layerGlyph = (lit) => [0, 1, 2].map((z) => ({ kind: "box", x: 0, y: 0, z: z * 0.55, w: 1, d: 1, h: 0.18, color: z === lit ? C.FLAG : C.DIM, frame: z !== lit }));

export function createPicker(container, pick, onChange) {
  const groups = [
    { prop: "kind", items: KINDS.map((k) => [k, k[0].toUpperCase() + k.slice(1)]), thumb: (k) => renderThumb([piece(k, pick.profile, pick.dir, pick.color)]) },
    { prop: "profile", items: PROFILES.map((p) => [p, p[0].toUpperCase() + p.slice(1)]), thumb: (p) => renderThumb([piece(pick.kind, p, pick.dir, pick.color)]) },
    { prop: "dir", items: DIRS.map((d) => [d, `Low side ${d}`]), thumb: (d) => renderThumb([piece(pick.kind, pick.profile, d, pick.color)]) },
    { prop: "color", items: COLORS, thumb: (c) => renderThumb([piece(pick.kind, pick.profile, pick.dir, c)]) },
    { prop: "layer", items: [0, 1, 2].map((z) => [z, `Layer ${z + 1}`]), thumb: (z) => renderThumb(layerGlyph(z), { centre: { x: 0.5, y: 0.5, z: 0.65 }, halfH: 1.25 }) },
  ];
  container.innerHTML = "";
  const buttons = [];
  for (const g of groups) {
    const span = document.createElement("span"); span.dataset.group = g.prop;
    for (const [value, name] of g.items) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "pk"; b.dataset[g.prop] = String(value); b.title = name; b.setAttribute("aria-label", name);
      const img = document.createElement("img"); img.alt = ""; img.draggable = false; b.append(img);
      b.addEventListener("click", () => { pick[g.prop] = value; refresh(); onChange?.(g.prop, value); });
      span.append(b); buttons.push({ b, img, g, value });
    }
    container.append(span);
  }
  function refresh() {
    for (const { b, img, g, value } of buttons) {
      img.src = g.thumb(value);
      b.classList.toggle("on", pick[g.prop] === value);
    }
  }
  refresh();
  return { refresh };
}
