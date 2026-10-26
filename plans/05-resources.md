# Resources

## Settled

- Two resources: Metal, as ore or refined, and Power. Three tiers. Complexity good, complication bad: anything added later pays by removing something (page section 05).
- The chain: an Extractor spills ore at the body's Richness per hour; a ship scoops it with Cargo; a Refiner makes Metal; Metal and Reactor power unlock the next tier. Tier 1 is built from ore, everything above from Metal; Tier 3 runs only on Reactor power (section 05).
- Power is not stockpiled. Over demand, the newest module goes dark until someone fixes it (section 05, Resource 02).
- Asteroids and wrecks also give ore; the Extractor beam breaks ore off asteroids and is also the welder (section 05).
- The first Refiner is built from ore scooped by hand (section 05, Tier 2).

## Open

1. Page question 02: does loose ore drift away? If so, scooping is urgent and Attractors matter; if not, an Extractor is a stockpile you fetch at leisure.
2. What the Attractor does. The page's card ("pulls loose ore in its radius into adjacent Storage") is listed as unreviewed in [docs/decisions.md](../docs/decisions.md). The demo at [demos/resources.html](../demos/resources.html) does something else: it accelerates airborne ore toward itself, and the Refiner and Storage beside it only raise the credit each ore pays. [demos/README.md](../demos/README.md) has the detail. The intended behaviour has not been written down.
3. Storage's tier. The page puts it in Tier 1; the notebook lists it with the sophisticated structures (decisions.md, "Proposed by the page").
4. Rates: ore per hour per Richness point, Refiner throughput, Reactor burn, Solar Wing output, module Power costs. None are on the page.

## Proposed

1. Ore drifts. An Extractor's ore spreads outward at a slow constant speed and is lost past a radius, so a base with no Attractor and no one scooping loses what it does not collect. This makes the Attractor worth Tier 3 and makes "nobody has scooped it yet" in the away log a real warning.
2. The Attractor is a field, not a point: ore inside its radius is pulled along the surface into the nearest adjacent Storage, drawn as the ore sliding, never thrown. Ore reaching Storage is counted; nothing is refined by the Attractor. The demo's arcing ore is kept as a sketch of the Extractor's spill, not of the Attractor.
3. Storage stays Tier 1; a planet base needs somewhere to put ore before a Refiner exists.
4. Rates are set in the S2 world as constants in one file and tuned in play; the first values are 1 ore per hour per Richness point, a Refiner at 10 ore to 8 Metal an hour, a Solar Wing at 1 Power, a Reactor at 4 Power for 1 ore an hour, and every Tier 2 and 3 module costing 1 Power. These are starting numbers, not measurements.

## Depends on

- Plan 04 for how ships scoop (flying through ore) and how time runs at the map.
- Plan 08 for the pile and Power budget per base.

## Exit test

- The demo rewritten, or a new one, with the Attractor as proposal 2 describes, published beside the current one so the two can be compared.
- In the S2 world: an Extractor on a planet, ore drifting, a ship scooping by order, Storage filling. The away log line "ore is drifting, nobody has scooped it yet" produced by the sim.
- The rates table in this file replaced by tuned values with the session they came from.
