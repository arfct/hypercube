// The D-pad inside a sheet (client/padnav.js): the next button by where the buttons are drawn, on
// the inventory sheet's shape (two columns of rows, a button or two a row) and on a single column
// (the trade rows). Usage: node scripts/padnav-path.mjs
import { nextInDirection } from "../client/padnav.js";

let failures = 0;
const check = (label, ok, extra = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra !== "" ? ` (${extra})` : ""}`); };
const r = (x, y, w = 28, h = 28) => ({ x, y, w, h });

// The inventory: chips and close along the top, the ship's rows (move, jettison) on the left, the
// base's rows (take) on the right, Unload all under the ship's rows.
const inv = [
  r(540, 10), r(580, 10), r(620, 10), r(690, 10),          // 0-3: 1, 10, ALL, close
  r(290, 100), r(330, 100),                               // 4-5: ship row 1: move, jettison
  r(290, 140), r(330, 140),                               // 6-7: ship row 2
  r(20, 180, 120, 36),                                    // 8: Unload all
  r(690, 100),                                            // 9: base row 1: take
  r(690, 140),                                            // 10: base row 2: take
];
check("with nothing lit the first button lights", nextInDirection(inv, -1, 1, 0) === 0);
check("down from a ship row reaches the row under it, same button", nextInDirection(inv, 4, 0, 1) === 6);
check("right from move reaches jettison", nextInDirection(inv, 4, 1, 0) === 5);
check("right from jettison crosses to the base's take on the same row", nextInDirection(inv, 5, 1, 0) === 9);
check("left from the base's second take returns to the ship's second row", nextInDirection(inv, 10, -1, 0) === 7);
check("down from the last ship row reaches Unload all", nextInDirection(inv, 6, 0, 1) === 8);
check("up from a ship row reaches the chips", [0, 1, 2, 3].includes(nextInDirection(inv, 4, 0, -1)));
check("at an edge the lit button stays", nextInDirection(inv, 3, 1, 0) === 3 && nextInDirection(inv, 8, 0, 1) === 8);
// The trade sheet: a column of rows, then Close.
const trade = [r(10, 60, 400, 30), r(10, 94, 400, 30), r(10, 128, 400, 30), r(360, 170, 60, 28)];
check("down walks the trade rows in order, then Close", nextInDirection(trade, 0, 0, 1) === 1 && nextInDirection(trade, 1, 0, 1) === 2 && nextInDirection(trade, 2, 0, 1) === 3);
check("up from Close returns to the last row", nextInDirection(trade, 3, 0, -1) === 2);
check("no buttons: nothing to light", nextInDirection([], -1, 0, 1) === -1);

if (failures) { console.log(`${failures} failed`); process.exit(1); }
console.log("padnav path: all passed");
