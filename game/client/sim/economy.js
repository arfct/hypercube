// Inventories by kind, capacity, costs, the machines that refine on their own and the Power that
// runs them (plans 46, 47, 48). Pure over the pieces and inventories it is handed; world.ts builds
// the grids (a base with its docked ships, or a ship alone) and calls tickGrid each tick.
import { blockOf, machineOf, itemOf, RECIPES, ALCHEMY_ONLY, FIXED_BATCHES, LAB_RESERVE, RAW_ORDER, KIT_FUEL, CONDENSER_SECONDS, BASE_HOLDS, BASE_HOLDS_PER_STORAGE, SHIP_HOLDS_PER_CARGO, SHIP_HOLDS_PER_COCKPIT } from "./catalog.js";
import { isBaseCore, isShipCore, tierNeeded, tierOfCore } from "./cores.js";
export function totalOf(items) { let n = 0; for (const k in items ?? {})
    n += items[k]; return n; }
export function addItem(items, name, n = 1) { if (n > 0)
    items[name] = (items[name] || 0) + n; }
export function takeItem(items, name, n = 1) {
    const take = Math.min(n, items[name] || 0);
    if (take > 0) {
        items[name] -= take;
        if (items[name] <= 0)
            delete items[name];
    }
    return take;
}
export function countIn(reach, name) { return reach.reduce((a, i) => a + (i[name] || 0), 0); }
// What a burner can take fuel from now: its fuel item, else its second one (the Generator burns Coal, else Carbon).
export function fuelIn(reach, fuel) {
    if (countIn(reach, fuel.item) >= 1)
        return fuel.item;
    return fuel.alt && countIn(reach, fuel.alt) >= 1 ? fuel.alt : null;
}
// The seconds of full draw one unit of this item gives a burner.
export function fuelSeconds(fuel, item) { return item === fuel.alt ? fuel.altSeconds ?? fuel.seconds : fuel.seconds; }
// Takes n of an item across the inventories in order (cargo first); false, taking nothing, when they do not hold it.
export function takeFrom(reach, name, n) {
    if (countIn(reach, name) < n)
        return false;
    for (const items of reach) {
        n -= takeItem(items, name, n);
        if (n <= 0)
            break;
    }
    return true;
}
// The first missing item of a cost, as the reason a weld is refused with: NEED 2 CERAMIC, HAVE 0.
export function costShortfall(reach, cost) {
    for (const [name, n] of Object.entries(cost)) {
        const have = countIn(reach, name);
        if (have < n)
            return `NEED ${n} ${name.toUpperCase()}, HAVE ${have}`;
    }
    return null;
}
export function spendCost(reach, cost) {
    if (costShortfall(reach, cost))
        return false;
    for (const [name, n] of Object.entries(cost))
        takeFrom(reach, name, n);
    return true;
}
export function weldedCount(pieces, block) { return pieces.reduce((a, q) => a + (q.welded && q.block === block ? 1 : 0), 0); }
// Plan 47, Capacity.
export function shipCapacity(pieces) { return pieces.filter((q) => q.welded && isShipCore(q.block)).length * SHIP_HOLDS_PER_COCKPIT + weldedCount(pieces, "cargo") * SHIP_HOLDS_PER_CARGO; }
// An NPC base (id npc-<sector>, plan 49) holds nothing a crew can leave there: its stock is its table.
export function structureCapacity(s) { return s.id.startsWith("npc-") ? 0 : BASE_HOLDS + weldedCount(s.pieces, "storage") * BASE_HOLDS_PER_STORAGE; }
// Room for n more: an inventory over capacity takes nothing, and keeps what it holds.
export function roomIn(items, cap) { return Math.max(0, cap - totalOf(items)); }
// The inventories of reach whose process switch for a raw is on (issue #274).
export function openReach(reach, allow, raw) { return allow ? reach.filter((_, i) => allow[i]?.includes(raw)) : reach; }
// wants (plan 72, Decision 2a): given, a Crucible starts a batch only for a product it names as wanted;
// the emergency fuel above needs no one's asking.
export function planBatch(m, reach, outs, fuelShort = false, on, wants, allow) {
    let best = null, bestCount = Infinity;
    // Emergency fuel (plan 46, The Kit): a Crucible whose ship is nearly dry (under FUEL_LOW) makes Carbon
    // first, from Coal when it holds 3, else from 3 of whatever raw it holds most of, so a ship
    // that ran out with ore aboard can still get home. The process switches do not hold it back.
    if (fuelShort && m.id === "kit") {
        const raw = countIn(reach, "Coal") >= m.batchIn ? "Coal"
            : RAW_ORDER.filter((r) => itemOf(r).stage === "raw" && countIn(reach, r) >= m.batchIn).sort((a, b) => countIn(reach, b) - countIn(reach, a))[0];
        if (raw)
            best = { take: [[raw, m.batchIn]], out: KIT_FUEL, n: m.batchOut };
    }
    if (!best && m.kind === "refiner") {
        let asked;
        for (const raw of RAW_ORDER) {
            const mat = itemOf(raw).refinesTo;
            if (!mat || ALCHEMY_ONLY.includes(raw) || (m.takes && !m.takes.includes(raw)))
                continue;
            const b = FIXED_BATCHES[raw] ?? { in: m.batchIn, out: m.batchOut };
            const from = openReach(reach, allow, raw);
            if (countIn(from, raw) < b.in)
                continue;
            if (m.id === "kit" && wants) {
                asked ??= typeof wants === "function" ? wants() : wants;
                if (!((asked[mat] || 0) > 0))
                    continue;
            }
            const have = countIn(reach, mat);
            if (have < bestCount) {
                bestCount = have;
                best = { take: [[raw, b.in]], out: mat, n: b.out, from };
            }
        }
    }
    else {
        for (const c of RECIPES) {
            if (!c.machines.includes(m.id) || !on?.includes(c.name))
                continue;
            const have = countIn(reach, c.name);
            if (have >= LAB_RESERVE || c.inputs.some((i) => countIn(reach, i) < 1))
                continue;
            if (have < bestCount) {
                bestCount = have;
                best = { take: c.inputs.map((i) => [i, m.batchIn]), out: c.name, n: m.batchOut };
            }
        }
    }
    if (!best)
        return null;
    // Refining never grows an inventory, so an inventory already over capacity may still refine down.
    const taken = best.take.reduce((a, [, n]) => a + n, 0);
    return outs.some((d, i) => totalOf(d.items) - (i === 0 ? taken : 0) + best.n <= Math.max(d.cap, i === 0 ? totalOf(d.items) : 0)) ? best : null;
}
function deliver(outs, name, n) {
    const d = outs.find((o) => totalOf(o.items) + n <= o.cap);
    if (!d)
        return false;
    addItem(d.items, name, n);
    return true;
}
// A Crucible's ship is nearly out of fuel: it has a thruster that burns Carbon and under FUEL_LOW in reach.
// The Crucible makes only Carbon, so a ship dry of Propellant waits for an Alembic.
export const FUEL_LOW = 2;
export function fuelShortOf(m, mem) {
    return m.id === "kit" && countIn(mem.reach, KIT_FUEL) < FUEL_LOW && mem.pieces.some((q) => q.welded && blockOf(q.block).burns?.item === KIT_FUEL);
}
// Runs a machine for dt seconds: starts a batch when idle, finishes it, starts the next. A batch
// whose output has nowhere to go waits finished; a finished batch an over-full inventory admitted
// lands in the first inventory, so nothing is lost.
function runMachine(m, q, mem, dt, onFull) {
    let time = dt;
    for (let guard = 0; guard < 1000 && time > 1e-9; guard++) {
        if (!q.batch) {
            delete q.stalled;
            const plan = planBatch(m, mem.reach, mem.outs, fuelShortOf(m, mem), q.recipes, mem.wants, mem.allow), before = mem.outs[0] ? totalOf(mem.outs[0].items) : 0;
            if (!plan || !plan.take.every(([name, n]) => takeFrom(plan.from ?? mem.reach, name, n)))
                return;
            if (plan.out === "Stone")
                q.rocks = (q.rocks ?? 0) + 1;
            q.batch = { out: plan.out, n: plan.n, left: m.seconds, took: mem.outs[0] ? before - totalOf(mem.outs[0].items) : 0 };
        }
        const use = Math.min(time, q.batch.left);
        q.batch.left -= use;
        time -= use;
        if (q.batch.left > 1e-9)
            return;
        if (!deliver(mem.outs, q.batch.out, q.batch.n)) {
            if (mem.outs.every((o) => totalOf(o.items) > o.cap)) {
                addItem(mem.outs[0].items, q.batch.out, q.batch.n);
                q.batch = null;
                continue;
            }
            // The batch's own inputs made room in the first inventory when it started; a scoop that has
            // filled it since does not strand the output (a Crucible mining to a full hold stalled for good).
            const first = mem.outs[0];
            if (first && (q.batch.took ?? 0) >= q.batch.n && totalOf(first.items) + q.batch.n <= first.cap + (q.batch.took ?? 0)) {
                addItem(first.items, q.batch.out, q.batch.n);
                q.batch = null;
                continue;
            }
            // Stopped for room: told once, until it delivers (plan 72, bug 9).
            if (!q.stalled) {
                q.stalled = true;
                onFull?.(q, mem, q.batch.out, q.batch.n);
            }
            q.batch.left = 0;
            return;
        }
        q.batch = null;
    }
}
// Whether a consumer draws Power this tick: a machine with a batch to finish or one it can start, a Drill while its ship mines.
function wantsPower(q, mem) {
    if (q.paused || mem.halted)
        return false;
    // A base Core above Mk.1 draws while it stands (plan 50); with none of its crew online, only
    // while something else on the base draws (plan 64), so an idle base burns nothing while away.
    if (isBaseCore(q.block))
        return !mem.away || mem.pieces.some((o) => o !== q && o.welded && !isBaseCore(o.block) && !!blockOf(o.block).draws && wantsPower(o, mem));
    if (q.block === "drill")
        return mem.mining;
    if (q.block === "ion")
        return !!mem.thrusting;
    if (q.block === "condenser")
        return !!mem.gas && mem.outs.some((o) => totalOf(o.items) + 1 <= o.cap);
    const m = machineOf(q.block);
    if (!m)
        return false;
    if (q.batch)
        return q.batch.left > 1e-9 || mem.outs.some((o) => totalOf(o.items) + q.batch.n <= o.cap);
    return !!planBatch(m, mem.reach, mem.outs, fuelShortOf(m, mem), q.recipes, mem.wants, mem.allow);
}
const byWeld = (a, b) => (a.q.weldedAt ?? 0) - (b.q.weldedAt ?? 0) || a.i - b.i;
export function tickGrid(g, dt, onDark, onFull) {
    const all = [];
    let i = 0;
    for (const mem of g.members)
        for (const q of mem.pieces)
            if (q.welded && q.block !== "armor")
                all.push({ q, mem, i: i++ });
    all.sort(byWeld);
    // The Core is served first, so it is the last consumer to go dark (plan 50): the blocks above Mk.1 depend on it.
    const consumers = all.filter((e) => blockOf(e.q.block).draws && wantsPower(e.q, e.mem)).sort((a, b) => Number(isBaseCore(b.q.block)) - Number(isBaseCore(a.q.block)));
    const stores = all.filter((e) => blockOf(e.q.block).store);
    const burners = [...all.filter((e) => e.q.block === "generator"), ...all.filter((e) => e.q.block === "reactor")];
    const solar = all.reduce((a, e) => a + (blockOf(e.q.block).solar ? blockOf(e.q.block).makes * g.light : 0), 0);
    const demand = consumers.reduce((a, e) => a + blockOf(e.q.block).draws, 0);
    const storeAvail = stores.reduce((a, e) => a + Math.min(blockOf(e.q.block).rate, (e.q.charge ?? 0) / dt), 0);
    // A burner's fuel: what each inventory holds over what it keeps back, the first that has a unit.
    const spare = (item) => g.fuel.reduce((a, items, k) => a + Math.max(0, (items[item] || 0) - (g.keep?.[k]?.[item] ?? 0)), 0);
    const fuelNow = (fuel) => (spare(fuel.item) >= 1 ? fuel.item : fuel.alt && spare(fuel.alt) >= 1 ? fuel.alt : null);
    const burnOne = (item) => g.fuel.some((items, k) => (items[item] || 0) - (g.keep?.[k]?.[item] ?? 0) >= 1 && takeItem(items, item, 1) === 1);
    const burnAvail = burners.reduce((a, e) => { const b = blockOf(e.q.block); return a + ((e.q.fuelLeft ?? 0) > 1e-9 || fuelNow(b.fuel) ? b.makes : 0); }, 0);
    const lit = new Set(consumers.map((e) => e.q));
    let served = demand;
    for (let k = consumers.length - 1; k >= 0 && served > solar + storeAvail + burnAvail + 1e-9; k--) {
        lit.delete(consumers[k].q);
        served -= blockOf(consumers[k].q.block).draws;
    }
    // A base works at its Core's tier, Mk.1 while the Core is dark (plan 50): its consumers above that tier go dark.
    for (const core of all.filter((e) => isBaseCore(e.q.block))) {
        const tier = consumers.some((e) => e.q === core.q) && !lit.has(core.q) ? 1 : tierOfCore(core.q.block);
        for (const e of consumers)
            if (e.mem === core.mem && e.q !== core.q && lit.has(e.q) && tierNeeded(e.q.block) > tier) {
                lit.delete(e.q);
                served -= blockOf(e.q.block).draws;
            }
    }
    // Commit: solar first, its surplus charging the stores in weld order; then the stores; then the burners.
    let need = served - Math.min(served, solar), surplus = Math.max(0, solar - served) * dt;
    for (const { q } of stores) {
        const b = blockOf(q.block), charge = q.charge ?? 0;
        if (surplus > 0) {
            const add = Math.min(b.rate * dt, b.store - charge, surplus);
            q.charge = charge + add;
            surplus -= add;
        }
        else if (need > 1e-9) {
            const give = Math.min(b.rate * dt, charge, need * dt);
            q.charge = charge - give;
            need -= give / dt;
        }
    }
    for (const { q } of burners) {
        if (need <= 1e-9)
            break;
        const b = blockOf(q.block), want = Math.min(b.makes, need) * dt;
        for (let item = fuelNow(b.fuel); (q.fuelLeft ?? 0) < want - 1e-9 && item && burnOne(item); item = fuelNow(b.fuel))
            q.fuelLeft = (q.fuelLeft ?? 0) + b.makes * fuelSeconds(b.fuel, item);
        const give = Math.min(want, q.fuelLeft ?? 0);
        q.fuelLeft = (q.fuelLeft ?? 0) - give;
        need -= give / dt;
    }
    for (const { q, mem } of all) {
        const b = blockOf(q.block);
        if (!b.draws)
            continue;
        const dark = consumers.some((e) => e.q === q) && !lit.has(q);
        if (dark && !q.dark)
            onDark?.(q, mem);
        q.dark = dark;
    }
    // A lit Condenser draws one unit of its planet's gas every CONDENSER_SECONDS into the base's pool.
    for (const { q, mem } of all) {
        if (q.block !== "condenser" || !lit.has(q) || !mem.gas)
            continue;
        q.acc = (q.acc ?? 0) + dt;
        while (q.acc >= CONDENSER_SECONDS - 1e-9) {
            if (!deliver(mem.outs, mem.gas, 1)) {
                q.acc = CONDENSER_SECONDS;
                if (!q.stalled) {
                    q.stalled = true;
                    onFull?.(q, mem, mem.gas, 1);
                }
                break;
            }
            q.acc -= CONDENSER_SECONDS;
            delete q.stalled;
        }
    }
    for (const { q, mem } of all) {
        const m = machineOf(q.block);
        if (m && !q.paused && !mem.halted && (m.power === 0 || lit.has(q)))
            runMachine(m, q, mem, dt, onFull);
    }
    const stored = stores.reduce((a, e) => a + (e.q.charge ?? 0), 0), cap = stores.reduce((a, e) => a + blockOf(e.q.block).store, 0);
    return { supply: served, demand, stored, cap };
}
