// The page's palette (AGENTS.md, Visual system). Faces take the three dark shades; everything
// else is a line colour.
export const C = {
  BG: "#16161D", LEFT: "#1C1C26", TOP: "#232330", GRID: "#2C2C3C",
  LAV: "#B7B7FF", CYAN: "#6FE3E0", PEACH: "#FFC79A", PINK: "#FFB7D5", FLAG: "#C6FF00", DIM: "#8A8AA8",
};

// The page's shade rule: tops take TOP, faces turned toward +y take LEFT, the rest the background.
// Fixed in world space, so a turn of the camera moves the shaded side like a fixed light would.
export function shadeOf(n) { return n[2] >= 0.6 ? 0 : n[1] > n[0] ? 1 : 2; }
export const SHADES = [C.TOP, C.LEFT, C.BG];
