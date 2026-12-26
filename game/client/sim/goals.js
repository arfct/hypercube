// The goals track (plan 52): a short first-session ladder from the first ore to the first warp,
// each step with one line of how, completed from the sim's state. It starts on the ground (plan 22,
// The ground start): a rover mines, smelts, founds, and builds its way to a Thruster and orbit.
// Each player has one checklist (amended 2026-11-11), kept by ship id. A base step counts at any
// base the ship is at (in its area, on its pad, or in its planet's space for an orbital base) or
// belongs to (founded, or crew), so visiting a crewmate's base completes what that base has.
// Types only from world.ts, so this module has no runtime cycle with it.
import { priceOf, isKnown, dataOf, researchOf } from "./research.js";
import { itemOf, blockOf, bedOf, ALCHEMY_ONLY, RECIPES, MACHINES } from "./catalog.js";
import { builtTier, isBaseCore } from "./cores.js";
import { reachOfBlock as reach } from "./reach.js";
import { isNpcId } from "./npc.js";
const welded = (s, block) => !!s && s.pieces.some((q) => q.welded && q.block === block);
const own = (s) => !!s;
const holdsStage = (items, stage, except) => Object.keys(items).some((k) => k !== except && items[k] > 0 && itemOf(k)?.stage === stage);
// The body a base stands at, and the planet whose space that is (a moon's planet).
function bodyOf(state, id) {
    for (const s of Object.values(state.sectors)) {
        const p = s.planets.find((q) => q.id === id) ?? s.moons?.find((q) => q.id === id);
        if (p)
            return p;
    }
    return undefined;
}
// A block's cost as the panel says it, read from the catalog so a retuned cost reads right.
// The ladder, in order. A step done out of order (a crewmate's Furnace) still counts.
export const GOALS = [
    // The first step: a Material sensor of Stone on your ship, which shows the ore fields of its face (amended 2026-11-15).
    { id: "sensor", title: "Add a sensor to your vehicle", how: "Weld it on your ship, then Scan", why: "to find ore fields", block: "sensor", done: ({ ship, base }) => ship.pieces.some((q) => q.welded && q.block === "sensor") || welded(base, "sensor") },
    // Stage 1, the landing face (plan 36).
    { id: "mine", title: "Mine ore", how: "Mine a Quartz or Clay field", why: "ore for Glass and Ceramic", items: ["Quartz", "Clay"], done: ({ ship }) => holdsStage(ship.items, "raw", "Stone") || ship.pieces.some((q) => !!q.batch) },
    { id: "smelt", title: "Smelt at the Crucible", how: "Turn on an ore's processing", why: "materials to build with", use: "Wait for the Crucible", after: "mine", items: ["Glass", "Ceramic"], done: ({ ship }) => holdsStage(ship.items, "material") },
    { id: "found", title: "Place a base", how: "Place base, away from rock", why: "a house for the Furnace", found: true, done: ({ base }) => own(base) },
    { id: "power", title: "Power it", how: "Weld it on the base; burns Coal", why: "to run the base's machines", block: "generator", done: ({ base }) => own(base) && ["solar", "generator", "reactor"].some((b) => welded(base, b)) },
    { id: "furnace", title: "Weld a Furnace", how: "Weld it in the base", why: "to smelt Copper and Iron", block: "furnace", done: ({ base }) => own(base) && welded(base, "furnace") },
    { id: "refine", title: "Refine at the base", how: "Haul ore in; turn on processing", why: "ingots for the Antigravity field", use: "Haul ore into the base", items: ["Coal"], done: ({ base }) => own(base) && base.pieces.some((q) => q.welded && (q.block === "furnace" || q.block === "refinery" || q.block === "foundry") && !!q.batch && !q.dark) },
    { id: "learn", title: "Learn the Antigravity field", how: `Learn it: ${priceOf("thruster")} Data`, why: "to fly over rock", block: "thruster", done: ({ state, ship }) => isKnown(state, ship, "thruster") },
    { id: "thruster", title: "Weld an Antigravity field", how: "Weld it; carry Carbon for fuel", why: "to fly over rock", block: "thruster", done: ({ ship }) => ship.pieces.some((q) => q.welded && !!blockOf(q.block).thrust) },
    { id: "lab", title: "Weld an Alembic", how: "Weld it on the base", why: "to make Propellant", block: "alembic", done: ({ base }) => own(base) && welded(base, "alembic") },
    { id: "mk2", title: "Computer Mk.2", how: "Place it on the base", why: "to run stage 2 machines", block: "computer2", done: ({ base }) => own(base) && builtTier(base) >= 2 },
    // Stage 2, the home planet's faces.
    { id: "flight", title: "Weld a Flight engine", how: "Weld it; it flies over ranges", why: "to fly over the ranges", block: "flightThruster", done: ({ ship }) => ship.pieces.some((q) => q.welded && reach(q.block) >= 2) },
    { id: "cross", title: "Cross to another face", how: "Fly into the face's edge", why: "Aluminum ore lies past the range", go: "Fly across the face's edge", items: ["Aluminum ore"], done: ({ ship }) => !!ship.crossed },
    { id: "propellant", title: "Make Propellant", how: "The Alembic: Resin + Carbon", why: "fuel for the launch", items: ["Propellant"], done: ({ ship, base }) => (ship.items.Propellant ?? 0) > 0 || (!!base && (base.items.Propellant ?? 0) > 0) },
    { id: "mk3", title: "Computer Mk.3", how: "Place it on the base", why: "to run stage 3 machines", block: "computer3", done: ({ base }) => own(base) && builtTier(base) >= 3 },
    // Stage 3, orbit.
    { id: "orbit", title: "Reach orbit", how: "Weld, load Propellant, Launch", why: "to leave the ground", go: "Launch", block: "launchThruster", done: ({ ship }) => !ship.surface && !ship.warp },
    { id: "moon", title: "Land on the moon", how: "Fly to the moon and land", why: "Tungsten ore lies there", go: "Fly to the moon and land", items: ["Tungsten ore"], done: ({ state, ship }) => !!ship.surface && !!bodyOf(state, ship.surface)?.parent },
    { id: "fabricator", title: "Weld a Fabricator", how: "Weld it; it makes Titanium ingot", why: "to make Titanium ingot", block: "fabricator", done: ({ base }) => own(base) && welded(base, "fabricator") },
    { id: "mk4", title: "Computer Mk.4", how: "Place it on the base", why: "to run stage 4 machines", block: "computer4", done: ({ base }) => own(base) && builtTier(base) >= 4 },
    // Stage 4, the system.
    { id: "leave", title: "Leave the well", how: "Weld them; fly out on Propellant", why: "to reach the other planets", go: "Fly out of the well", block: "thrusterMk3", done: ({ state, ship, base }) => {
            // Out of the well of the base it counts at, else of the home planet.
            const from = base?.planet ?? state.sectors[state.galaxy.home]?.planets.find((p) => p.home)?.id ?? null;
            if (!from)
                return false;
            const home = bodyOf(state, from), space = home?.parent ?? home?.id;
            const body = bodyOf(state, ship.surface ?? ship.holding);
            return !!body && (body.parent ?? body.id) !== space;
        } },
    { id: "trade", title: "Trade at the depot", how: "Dock at the Depot: Trade", why: "to sell what the crew makes", go: "Dock at the Depot and trade", done: ({ state, ship }) => { const crewId = ship.crew?.crewId ?? "unknown"; return Object.values(state.trade?.standing ?? {}).some((by) => (by[crewId] ?? 0) > 0); } },
    { id: "drone", title: "Build a drone", how: "Base Computer: Build drone", why: "to haul while you fly", use: "Build a drone at the Computer", done: ({ state, base }) => own(base) && (state.drones ?? []).some((d) => d.base === base.id) },
    { id: "mk5", title: "Computer Mk.5", how: "Place it on the base", why: "to run stage 5 machines", block: "computer5", done: ({ base }) => own(base) && builtTier(base) >= 5 },
    // Stage 5, the galaxy.
    { id: "warp", title: "Fold", how: "Weld it, load Quintessence, Fold", why: "to leave this system", go: "Fold", block: "warpDrive", done: ({ state, ship }) => !!ship.warp || ship.sectorIndex !== state.galaxy.home },
];
export function emptyGoals() { return { tracks: {}, of: {} }; }
// A ship's checklist: its own, by ship id.
export function trackOf(_state, ship) { return ship.id; }
// The bases whose steps count for a ship: those it is at (near, as the sim decides) and those it
// founded or is crew at.
function basesOf(state, ship, near) {
    return state.structures.filter((s) => !isNpcId(s.id) && (s.by === ship.name || s.access?.members?.[ship.id]?.role === "crew" || near(ship, s)));
}
// A ship that followed a base's track before keeps every step that track had (the earlier time wins).
function mergeOld(g, ship) {
    const from = g.of?.[ship.name];
    if (from === undefined)
        return;
    const mine = (g.tracks[ship.id] ??= {});
    for (const [id, t] of Object.entries(g.tracks[from] ?? {}))
        if (mine[id] === undefined || t < mine[id])
            mine[id] = t;
    delete g.of[ship.name];
}
// Checks every ship's checklist once (the server's tick calls it about once a second) and returns the
// log lines for the steps done: `GOAL 3/11: FOUND A BASE (SHOT)`. near: whether a ship is at a base
// (world.ts's nearStructure, passed in so this module needs nothing at run time from world.ts).
export function tickGoals(state, near = () => false) {
    const g = (state.goals ??= emptyGoals()), lines = [];
    g.of ??= {};
    for (const ship of state.ships) {
        mergeOld(g, ship);
        const done = (g.tracks[ship.id] ??= {});
        const bases = basesOf(state, ship, near);
        if (!bases.length)
            bases.push(null);
        for (const goal of GOALS) {
            if (done[goal.id] !== undefined || (goal.after && done[goal.after] === undefined) || !bases.some((base) => goal.done({ state, ship, base })))
                continue;
            done[goal.id] = state.t;
            lines.push(`GOAL ${Object.keys(done).length}/${GOALS.length}: ${goal.title.toUpperCase()} (${ship.name})`);
        }
    }
    // Base tracks from before have been merged into every ship that followed them.
    for (const id of Object.keys(g.tracks))
        if (!state.ships.some((s) => s.id === id) && Object.values(g.of).every((t) => t !== id))
            delete g.tracks[id];
    return lines;
}
export function goalsFor(state, ship) {
    const done = state.goals?.tracks[ship.id] ?? {};
    const steps = GOALS.map((g) => ({ id: g.id, title: g.title, how: g.how, done: done[g.id] !== undefined }));
    return { base: ship.name, count: steps.filter((s) => s.done).length, total: steps.length, steps, next: steps.findIndex((s) => !s.done) };
}
const REFINERS = ["furnace", "refinery", "foundry"];
// near: whether a ship is at a base (world.ts's nearStructure, passed in as tickGoals takes it). Without it a ship is
// at a base only on its pad.
export function guideFor(state, ship, near = (sh, s) => sh.pad?.structure === s.id) {
    const done = state.goals?.tracks[ship.id] ?? {}, i = GOALS.findIndex((g) => done[g.id] === undefined);
    if (i < 0)
        return null;
    const g = GOALS[i], held = { ...ship.items };
    const mine = basesOf(state, ship, () => false), here = mine.filter((s) => near(ship, s));
    for (const s of mine)
        for (const [k, n] of Object.entries(s.items ?? {}))
            held[k] = (held[k] ?? 0) + n;
    const count = (k) => held[k] ?? 0, has = (k, n = 1) => count(k) >= n;
    // Whether a raw's process switch is on in an inventory of the crew's that holds some (issue #274), and the act that turns it on.
    const isOn = (raw, from = [ship, ...mine]) => from.some((o) => (o.items?.[raw] ?? 0) > 0 && !!o.process?.includes(raw));
    const allow = (raw, rest = {}) => ({ ...rest, kind: "refine", allow: raw, text: `Turn on ${raw} processing` });
    const want = [];
    const add = (k, depth) => {
        if (want.includes(k) || !itemOf(k))
            return;
        want.push(k);
        if (depth >= 3 || has(k))
            return;
        // What it is made from: the raw that refines to it, else a two-input recipe's inputs.
        const raw = itemOf(k)?.stage === "raw" ? null : bedOf(k);
        if (raw) {
            add(raw, depth + 1);
            return;
        }
        const rec = RECIPES.find((r) => r.name === k);
        if (rec)
            for (const inp of rec.inputs)
                add(inp, depth + 1);
    };
    for (const k of g.items ?? [])
        if (!has(k))
            add(k, 1);
    const block = g.block ? blockOf(g.block) : null;
    if (block)
        for (const [k, n] of Object.entries(block.cost))
            if (!has(k, n))
                add(k, 1);
    const needs = [...Object.entries(block?.cost ?? {}).map(([item, n]) => ({ item, have: count(item), want: n })), ...(g.items ?? []).filter((k) => !block?.cost[k]).map((item) => ({ item, have: count(item), want: 1 }))];
    const base = { step: g.id, how: g.how, block: g.block ?? null, items: want, needs, found: !!g.found, index: i, total: GOALS.length };
    // Data in the way of the block (Decision 5): a step of its own.
    // A block under research is paid for (plan 72, Decision 1): Data is not in its way, and the act is the wait.
    const researching = !!g.block && researchOf(state, ship)?.block === g.block;
    const price = g.block && !isKnown(state, ship, g.block) ? priceOf(g.block) : 0, data = dataOf(state, ship);
    if (g.block && block && price > data && !researching) {
        const short = price - data, unread = ship.unread ?? 0, reader = mine.find((s) => s.pieces.some((q) => q.welded && isBaseCore(q.block)));
        const act = unread <= 0 ? { kind: "collect", item: "Sample", text: `Need ${short} Data: collect samples` }
            : !reader ? { kind: "place", found: true, text: `Need ${short} Data: place a base to read ${unread}` }
                : { kind: "go", to: reader.id, text: `Need ${short} Data: read ${unread} at a base with a Computer${short > unread ? `, ${short - unread} more from samples` : ""}` };
        return { ...base, title: unread > 0 ? "Read samples" : "Gather samples", why: `Data to learn ${block.name}`, act, data: { need: short, have: data, unread, block: g.block } };
    }
    return { ...base, title: g.title, why: g.why, act: actFor(g), data: null };
    // The first thing short on the way to n of item k: the ore to collect, or the thing a machine can make now.
    function short(k, n, depth = 1) {
        if (has(k, n))
            return null;
        const it = itemOf(k), miss = n - count(k);
        const raw = it?.stage === "raw" ? null : bedOf(k);
        if (raw && depth < 3) {
            // The best refiner the crew has welded, else the Crucible for what it takes, else the Furnace's 2 to 1.
            const built = MACHINES.filter((m) => REFINERS.includes(m.block) && mine.some((s) => welded(s, m.block))).sort((a, b) => a.batchIn / a.batchOut - b.batchIn / b.batchOut)[0];
            const kit = MACHINES.find((m) => m.id === "kit"), m = built ?? (kit?.takes?.includes(raw) ? kit : MACHINES.find((x) => x.id === "furnace"));
            const rawWant = m ? Math.ceil(miss / m.batchOut) * m.batchIn : miss;
            if (has(raw, rawWant) && !isOn(raw))
                return allow(raw, { item: k, have: count(k), want: n });
            return has(raw, rawWant) ? { kind: "refine", item: k, have: count(k), want: n, text: `Refine ${k} ${count(k)}/${n}` } : { kind: "collect", item: raw, have: count(raw), want: rawWant, text: `Collect ${raw} ${count(raw)}/${rawWant}` };
        }
        const rec = depth < 3 ? RECIPES.find((r) => r.name === k) : undefined;
        if (rec) {
            for (const inp of rec.inputs) {
                const a = short(inp, miss, depth + 1);
                if (a)
                    return a;
            }
            return { kind: "refine", item: k, have: count(k), want: n, text: `Make ${k} ${count(k)}/${n}` };
        }
        return { kind: "collect", item: k, have: count(k), want: n, text: `Collect ${k} ${count(k)}/${n}` };
    }
    function actFor(g) {
        if (g.found)
            return { kind: "place", found: true, text: "Place a base" };
        const home = mine[0];
        if (g.block && block) {
            const id = g.block, name = block.name, onShip = block.grid === "S" || block.grid === "both";
            // A base's own core is laid when it is founded; the higher ones replace it.
            const grids = onShip ? [ship.pieces] : here.map((s) => s.pieces);
            const isIt = (q) => q.block === id || (!!block.thrust && !!g.go && !!blockOf(q.block).thrust && reach(q.block) >= reach(id));
            // Welded already: the journey is left, with what the block burns aboard first.
            if ((onShip ? [ship.pieces, ...here.map((s) => s.pieces)] : grids).some((ps) => ps.some((q) => q.welded && isIt(q)))) {
                const fuel = block.burns?.item ?? block.jump?.item;
                return (g.go && fuel ? short(fuel, 1) : null) ?? then(g);
            }
            if (researching)
                return { kind: "learn", block: id, price, data, text: `Researching ${name}` };
            if (!isKnown(state, ship, id))
                return { kind: "learn", block: id, price, data, text: `Learn ${name}: ${price} Data, ${data} held` };
            for (const [k, n] of Object.entries(block.cost)) {
                const a = short(k, n);
                if (a)
                    return a;
            }
            if (!onShip && !here.length)
                return home ? { kind: "go", to: home.id, text: `Go to ${home.name ?? "the base"}` } : { kind: "place", found: true, text: "Place a base" };
            if (grids.some((ps) => ps.some((q) => !q.welded && q.block === id)))
                return { kind: "weld", block: id, text: `Weld the ${name}` };
            return { kind: "place", block: id, text: `Place a ${name}` };
        }
        for (const k of g.items ?? [])
            if (has(k))
                return then(g);
        // Mine ore: either field does. The Crucible's step: the ore it takes, then the wait.
        if (g.id === "mine")
            return { kind: "collect", item: "Quartz", have: 0, want: 1, text: "Collect Quartz or Clay" };
        if (g.id === "smelt") {
            const kit = MACHINES.find((m) => m.id === "kit"), ready = (kit?.takes ?? []).filter((k) => has(k, kit.batchIn));
            if (ready.length)
                return ready.some((k) => isOn(k)) ? then(g) : allow(ready[0]);
            return { kind: "collect", item: "Quartz", have: count("Quartz"), want: kit?.batchIn ?? 3, text: `Collect Quartz or Clay ${Math.max(count("Quartz"), count("Clay"))}/${kit?.batchIn ?? 3}` };
        }
        if (g.id === "propellant")
            return short("Propellant", 1) ?? then(g);
        return then(g);
    }
    // What ends a step once its block stands or its items are held: the journey, or the act at the base.
    function then(g) {
        if (g.go)
            return { kind: "go", text: g.go };
        const home = mine[0];
        if (g.use && g.id !== "smelt" && !here.length)
            return home ? { kind: "go", to: home.id, text: `Go to ${home.name ?? "the base"}` } : { kind: "place", found: true, text: "Place a base" };
        if (g.id === "refine") {
            const held = Object.keys(here[0]?.items ?? {}).filter((k) => itemOf(k)?.stage === "raw" && itemOf(k)?.refinesTo && !ALCHEMY_ONLY.includes(k) && here[0].items[k] >= 2);
            if (held.length && !held.some((k) => isOn(k, here)))
                return allow(held.includes("Coal") ? "Coal" : held[0]);
        }
        if (g.use)
            return { kind: g.id === "drone" ? "place" : "refine", text: g.use };
        return { kind: "go", text: g.how };
    }
}
