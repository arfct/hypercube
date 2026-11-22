// Block status (plan 62), pure: the half-beat scheduler that a production's pulse and its tone share, the pulse's
// envelope, a running machine's breathing, the dealing of a grid's pool over its bins, and productsOf's piece ids.

import assert from "assert/strict";
import { halfBeat, nextHalfBeat, EPOCH, createScheduler, envelope, breathe, dealContents, PULSE, LEAD, batchShare, batchStep, BATCH_STEPS, symbolAt, SYMBOL } from "../client/pulse.js";
import { batchLine, unpaidParts, UNPAID_FRAME } from "../client/render/blockmodels.js";
import { pieceData, mergePieces } from "../client/render/pieces.js";
import { MACHINES } from "../client/sim/index.js";
import { productsOf } from "../client/cues.js";
import { piece } from "../client/music.js";

const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const onGrid = (t, tempo, epoch) => { const k = (t - epoch) / halfBeat(tempo); return near(k, Math.round(k), 1e-6); };

// The half beat is an eighth of the piece's tempo, 30 / tempo seconds: 0.517 s at 58 bpm, 0.682 s at 44.
{
  assert(near(halfBeat(60), 0.5) && near(halfBeat(44), 30 / 44) && near(halfBeat(58), 30 / 58));
  const P = piece("LIBRA", "G");
  assert(near(halfBeat(P.tempo), P.eighth), "the half beat is the score's eighth");
  console.log(`ok   the half beat is the eighth (LIBRA G: ${P.tempo} bpm, ${P.eighth.toFixed(3)} s)`);
}

// nextHalfBeat: on the grid, strictly after now by at least the lead, and within one half beat of it.
{
  const epoch = 1_700_000_000 - (1_700_000_000 % 86400);
  for (const tempo of [44, 50, 52, 58]) {
    const h = halfBeat(tempo);
    for (let i = 0; i < 200; i++) {
      const now = epoch + 1234.5 + i * 0.0371;
      const at = nextHalfBeat(now, tempo, epoch);
      assert(onGrid(at, tempo, epoch), `on the grid (tempo ${tempo}, now ${now})`);
      assert(at - now >= LEAD - 1e-9 && at - now < h + LEAD + 1e-9, `within one half beat after now (${at - now})`);
    }
  }
  // Worked numbers: tempo 60 (h 0.5 s), epoch 0: now 10.1 -> 10.5; now 10.49 -> 10.5; now 10.485 -> 10.5; now 10.4999 -> 11 (inside the lead).
  assert(near(nextHalfBeat(10.1, 60, 0), 10.5) && near(nextHalfBeat(10.47, 60, 0), 10.5) && near(nextHalfBeat(10.4999, 60, 0), 11) && near(nextHalfBeat(10, 60, 0), 10.5));
  // An epoch shifts the grid: epoch 0.2 puts the half beats at 10.2, 10.7.
  assert(near(nextHalfBeat(10.1, 60, 0.2), 10.2) && near(nextHalfBeat(10.19, 60, 0.2), 10.7));
  // The default epoch is the Unix epoch, plan 66's song time: the grid does not restart at a UTC midnight.
  assert(EPOCH === 0 && onGrid(nextHalfBeat(86400 * 3 + 5.01, 52), 52, 0) && onGrid(nextHalfBeat(86400 * 3 - 0.2, 52), 52, 0));
  console.log("ok   nextHalfBeat lands on the grid, after now by the lead, within one half beat");
}

// Several productions inside one half beat share one time, whether they arrive in one state or in several.
{
  const s = createScheduler(), tempo = 52, epoch = 0, h = halfBeat(tempo), t0 = 1000 * h + 0.05;
  const a = s.schedule([{ owner: "b1", piece: "f1", item: "Iron ingot" }, { owner: "b1", piece: "f2", item: "Copper ingot" }, { owner: "ship", piece: "k", item: "Glass" }], t0, tempo, epoch);
  assert(new Set(a.map((e) => e.at)).size === 1, "one state's productions share one time");
  const b = s.schedule([{ owner: "b2", piece: "r1", item: "Steel" }], t0 + h * 0.6, tempo, epoch);
  assert(near(b[0].at, a[0].at), "a later state inside the same half beat lands on the same time");
  const c = s.schedule([{ owner: "b2", piece: "r1", item: "Steel" }], a[0].at + 0.001, tempo, epoch);
  assert(near(c[0].at, a[0].at + h), "past it, the next half beat");
  console.log(`ok   productions inside one half beat share its time (${a[0].at.toFixed(3)})`);
}

// The pulse and the tone of one production share the time: the stamped `at` is what pulseOf reads and what sound.product takes.
{
  const s = createScheduler(), tempo = 47, epoch = 0, now = 5000.123;
  const [p] = s.schedule([{ owner: "b1", piece: "f1", item: "Iron ingot" }], now, tempo, epoch);
  const tone = { at: p.at };    // main.js passes { at: p.at } to sound.product, which converts it to the audio clock
  assert(s.pulseOf("b1", "f1", p.at - 0.01) && s.pulseOf("b1", "f1", p.at - 0.01).k === 0, "before its time the pulse is waiting, flat");
  const peak = s.pulseOf("b1", "f1", tone.at + PULSE.ATTACK);
  assert(near(peak.at, tone.at) && near(peak.k, 1) && near(peak.scale, 1 + PULSE.PEAK), "the pulse peaks one attack after the tone's time");
  assert(s.active(tone.at + 0.1) && s.pulseOf("b1", "f1", tone.at + PULSE.END) === null && !s.active(tone.at + PULSE.END), "gone at the end");
  console.log("ok   a production's pulse and tone share one time");
}

// The envelope: rises over the attack, falls exponentially, ends at END; reduced motion keeps the flash, no scale.
{
  assert(envelope(-0.01).k === 0 && envelope(0).k === 0 && near(envelope(PULSE.ATTACK / 2).k, 0.5));
  assert(near(envelope(PULSE.ATTACK + PULSE.FALL).k, Math.exp(-1)) && envelope(PULSE.END).k === 0 && envelope(PULSE.END).scale === 1);
  const r = envelope(PULSE.ATTACK, true);
  assert(near(r.k, 1) && r.scale === 1, "reduced motion: full flash, no scale");
  assert(PULSE.END < halfBeat(58), "a pulse ends before the shortest half beat, so pulses on one block never overlap");
  // Breathing: brightest on the beat, dimmest half a beat later, 0.25 still under reduced motion.
  assert(near(breathe(0, 60, 0), 0.35) && near(breathe(0.5, 60, 0), 0.1) && breathe(0.3, 60, 0, true) === 0.25);
  console.log("ok   the envelope and the breathing");
}

// Dealing: kinds by count, most first, over the welded bins in piece order; one cube per ninth (Cargo) or quarter of a
// Storage bin's share, ceil, so anything held shows; a full bin shows every slot.
{
  const cargo = (id, welded = true) => ({ id, block: "cargo", welded });
  const empty = dealContents({}, [cargo("c1")]);
  assert(empty.get("c1")[0].cubes.length === 0 && empty.get("c1")[0].fill === 0, "an empty bin shows nothing");
  const one = dealContents({ Stone: 1 }, [cargo("c1"), cargo("c2")]);
  assert(one.get("c1")[0].cubes.length === 1 && one.get("c2")[0].cubes.length === 0, "one item shows one cube in the first bin");
  const d = dealContents({ "Iron ore": 4, Stone: 12, Glass: 0 }, [{ id: "k", block: "cockpit", welded: true }, cargo("c1"), cargo("c2"), cargo("f", false)]);
  assert(!d.has("k") && !d.has("f"), "only welded bins draw contents");
  const [c1] = d.get("c1"), [c2] = d.get("c2");
  assert(c1.fill === 1 && c1.cubes.length === 9 && c1.cubes.every((k) => k === "Stone"), "the first bin full of the most held kind");
  assert(near(c2.fill, 0.6) && c2.cubes.length === 6 && c2.cubes.filter((k) => k === "Stone").length === 2 && c2.cubes.filter((k) => k === "Iron ore").length === 4, `the rest in the second (${c2.cubes})`);
  const st = dealContents({ Clay: 30 }, [{ id: "s", block: "storage", welded: true }]).get("s");
  assert(st.length === 4 && st[0].fill === 1 && st[1].fill === 1 && near(st[2].fill, 5 / 12.5) && st[3].fill === 0, "Storage fills its four bins in turn");
  assert(st[0].cubes.length === 4 && st[2].cubes.length === 2 && st[3].cubes.length === 0);
  const over = dealContents({ Stone: 99 }, [cargo("c1")]).get("c1")[0];
  assert(over.fill === 1 && over.cubes.length === 9, "a pool over capacity fills the bins and no more");
  console.log("ok   a pool dealt over its bins");
}

// productsOf names the piece that made the product (the block that pulses), and a Condenser's gas when its accumulator falls.
{
  const me = { id: "me", name: "ME", sectorIndex: 0, pieces: [] };
  const base = (left, acc = 10) => ({ id: 3, by: "ME", pieces: [{ id: "f1", block: "furnace", welded: true, batch: left == null ? null : { out: "Iron ingot", left } }, { id: "c1", block: "condenser", welded: true, acc }] });
  const at = (b) => ({ ships: [me], structures: [b] });
  const made = productsOf(at(base(0.2)), at(base(null)), "me");
  assert(made.length === 1 && made[0].piece === "f1" && made[0].owner === 3 && made[0].mine, "the furnace's product names its piece");
  const gas = productsOf(at(base(5, 59.9)), at(base(4.9, 0.1)), "me", () => true, () => "Argon");
  assert(gas.length === 1 && gas[0].item === "Argon" && gas[0].piece === "c1", "a Condenser's accumulator falling is a product");
  assert(productsOf(at(base(5, 10)), at(base(4.9, 10.1)), "me", () => true, () => "Argon").length === 0, "a rising accumulator is not");
  console.log("ok   productsOf names the producing piece, Condensers included");
}

// The batch line (plan 71, Proposed 6): its height is the batch's share done, from the sim's seconds left over the
// machine's seconds a batch; the band is drawn round the block's cell at that height.
{
  assert(batchShare(10, 10) === 0 && batchShare(0, 10) === 1 && near(batchShare(2.5, 10), 0.75) && near(batchShare(15, 20), 0.25));
  assert(batchShare(11, 10) === 0 && batchShare(-1, 10) === 0 && batchShare(5, 0) === 0 && batchShare(undefined, 10) === 0, "out of range reads as a batch not begun");
  for (const m of MACHINES) for (let left = m.seconds; left >= 0; left -= m.seconds / 40) {
    const share = batchShare(left, m.seconds), base = { x: 3, y: 4, z: 1, w: 1, d: 1, h: 1, color: "#fff" }, [band] = batchLine(base, share);
    assert(near(share, 1 - left / m.seconds, 1e-9), `${m.name}: the share done at ${left} s left`);
    assert(band.kind === "band" && near(band.z, base.z + share * base.h), `${m.name}: the line stands at the share done`);
    assert(band.x < base.x && band.y < base.y && band.x + band.w > base.x + base.w && band.y + band.d > base.y + base.d, "the band runs outside the cell's four sides");
    // The step drawn is within half a step of the share, and climbs with it.
    assert(Math.abs(batchStep(share) / BATCH_STEPS - share) <= 0.5 / BATCH_STEPS + 1e-9);
  }
  assert(batchStep(0) === 0 && batchStep(1) === BATCH_STEPS && batchStep(2) === BATCH_STEPS);
  // The band is the cell's outline, lines only: four edges at its floor, no faces.
  const d = pieceData("band", "", "straight");
  assert(d.lines.length === 4 * 6 && d.tris.every((t) => t.length === 0) && [...d.lines].every((v, i) => (i % 3 === 2 ? v === 0 : v === 0 || v === 1)));
  const merged = mergePieces(batchLine({ x: 0, y: 0, z: 0, w: 1, d: 1, h: 1, color: "#fff" }, 0.5));
  assert(merged.lines.length === 48 && [...merged.lines].filter((_, i) => i % 3 === 2).every((z) => z >= 0.5 - 1e-6 && z <= 0.53 + 1e-6), "merged, the line (two outlines a hair apart) lies at half the block's height");
  console.log("ok   the batch line's height is the batch's share done");
}

// The product's symbol (plan 71, Proposed 6): scheduled on the pulse's own half beat, lifting and fading over a second;
// under reduced motion it stands on the block for the second and does not move.
{
  const s = createScheduler(), epoch = 0, tempo = 60;
  const [p] = s.schedule([{ owner: 3, piece: "f1", item: "Copper ingot" }], 10.1, tempo, epoch);
  assert(near(p.at, 10.5) && near(s.pulseOf(3, "f1", 10.5).at, p.at));
  assert(s.symbolsAt(10.2).length === 0 && s.symbolsAt(10.49).length === 0, "no symbol before the half beat");
  const [y0] = s.symbolsAt(10.5);
  assert(y0 && near(y0.at, p.at) && y0.owner === 3 && y0.piece === "f1" && y0.item === "Copper ingot" && y0.rise === 0 && y0.opacity === 1, "the symbol starts on the pulse's half beat, on the block");
  const [y1] = s.symbolsAt(11), [y2] = s.symbolsAt(11.4);
  assert(y1.rise > 0 && y1.rise < SYMBOL.RISE && y1.opacity < 1 && y2.rise > y1.rise && y2.opacity < y1.opacity && y2.opacity > 0, "it lifts and fades");
  assert(s.pulseOf(3, "f1", 11.2) === null && s.symbolsAt(11.2).length === 1, "the symbol outlasts the pulse");
  assert(s.symbolsAt(11.5).length === 0, "gone a second after the half beat");
  assert(SYMBOL.END === 1 && symbolAt(0).rise === 0 && near(symbolAt(0.999).rise, SYMBOL.RISE, 1e-3) && symbolAt(1).opacity === 0 && symbolAt(-0.1).opacity === 0);
  // Two productions in one half beat: two symbols at one time.
  const two = createScheduler(); two.schedule([{ owner: 1, piece: "a", item: "Glass" }, { owner: 1, piece: "b", item: "Ceramic" }], 4.3, tempo, epoch);
  assert(two.symbolsAt(4.6).length === 2 && two.symbolsAt(4.6).every((y) => near(y.at, 4.5)));
  // Reduced motion: drawn, not moving, not fading, for the same second.
  const r = createScheduler(); r.schedule([{ owner: 3, piece: "f1", item: "Copper ingot" }], 10.1, tempo, epoch);
  for (const t of [10.5, 10.9, 11.4]) { const [y] = r.symbolsAt(t, true); assert(y.rise === 0 && y.opacity === 1, "reduced motion: the symbol appears without moving"); }
  assert(r.symbolsAt(11.5, true).length === 0);
  console.log("ok   the product's symbol is scheduled on the pulse's half beat");
}

// An unpaid frame's parts keep their shape and take the dim colour (plan 71, Decision 6).
{
  const parts = [{ kind: "box", x: 1, y: 2, z: 0, w: 1, d: 1, h: 1, color: "#C6FF00", frame: true }], dim = unpaidParts(parts);
  assert(dim.length === 1 && dim[0].color === UNPAID_FRAME && dim[0].frame === true && dim[0].x === 1 && parts[0].color === "#C6FF00");
  console.log("ok   an unpaid frame is the frame, dim");
}

console.log("pulse-path: all ok");
