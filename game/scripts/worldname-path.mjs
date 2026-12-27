// Universes (plan 70): join codes are six letters, a code's URL is /w/<title>-<code> with its home
// star's name as the title, any title or none reads back as the code, and the Join field finds a
// code in a code, a title-code or a whole link.
//   node scripts/worldname-path.mjs
import { codeFromText, randomCode, worldFromPath, worldPath, worldTitle, isJoinCode, HOME_WORLD } from "../client/sim/worldname.js";
import { starOf } from "../client/sim/universe.js";
import { validWorldName } from "../client/sim/inbound.js";
import { makeRng } from "../client/sim/rng.js";

let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail === "" ? "" : `: ${JSON.stringify(detail)}`}`); };

check("abcdef's title is its home star's name as a slug", worldTitle("abcdef") === "cuckoo-upsilon-s-826", [starOf("abcdef").name, worldTitle("abcdef")]);
check("abcdef's path is title-code", worldPath("abcdef") === "cuckoo-upsilon-s-826-abcdef", worldPath("abcdef"));
check("home keeps its path", worldPath(HOME_WORLD) === HOME_WORLD);
for (const [seg, want] of [["cuckoo-upsilon-s-826-abcdef", "abcdef"], ["anything-ABCDEF", "abcdef"], ["abcdef", "abcdef"], ["home", "home"], ["mcp-live", "mcp-live"], ["live-desktop-dd64s", "live-desktop-dd64s"]])
  check(`worldFromPath(${seg}) is ${want}`, worldFromPath(seg) === want, worldFromPath(seg));
for (const [text, want] of [["ABCDEF", "abcdef"], [" abc def ", "abcdef"], ["cuckoo-upsilon-s-826-abcdef", "abcdef"], ["https://hypercube.fyi/w/cuckoo-upsilon-s-826-abcdef?join=x", "abcdef"], ["home", "home"], ["abcde", null], ["abc123", null], ["", null]])
  check(`codeFromText(${JSON.stringify(text)}) is ${JSON.stringify(want)}`, codeFromText(text) === want, codeFromText(text));

const rng = makeRng(7), codes = [];
for (let i = 0; i < 5000; i++) codes.push(randomCode(() => rng.next()));
check("5000 random codes are six lower-case letters", codes.every(isJoinCode), codes.find((c) => !isJoinCode(c)));
const paths = codes.map(worldPath);
const bad = paths.filter((p, i) => !validWorldName(p) || worldFromPath(p) !== codes[i] || p.length > 32);
check("every code's path is a valid world name of 32 or fewer and reads back as the code", bad.length === 0, bad.slice(0, 3));
check("5000 random codes are at least 4990 distinct", new Set(codes).size >= 4990, new Set(codes).size);
console.log(`examples: ${paths.slice(0, 5).join(", ")}`);

process.exit(failed ? 1 : 0);
