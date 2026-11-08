# Alchemy: the symbols

Amended 2026-11-07: [36-tech-tree.md](36-tech-tree.md), Alchemy, adds Lead ♄ (Saturn, reserved here for it), Silver 🜛 (reserved here), Stone 🝌 (Rock's Calx, Compound's Rock salt freed), Vitriol 🜖 and Gold 🜚 (taken from the Solar panel's reserved row), renames the Chemistry Lab the Alchemic fabricator (Retort 🝭) and adds its Mk.2 (Alembic 🝪). The set below changes with the code.

Revised 2026-10-28: names are modern, and the alchemy is the symbols alone. The earlier draft gave every raw ore an archaic name (Alum earth, Blende, Bloodstone), counted in drams and ounces, and marked machines with zodiac signs; all three are dropped as too whimsical for a game whose names players will say aloud. One assignment was wrong for its meaning (Glass and Quartz had U+1F755, the symbol for urine), and the rest are reassigned to fit the modern names. What stays is one alchemical symbol beside each material, composite and machine, from Unicode, drawn in Noto Sans Symbols.

![Fig. A1. The symbol set, from Noto Sans Symbols](img/alchemy/sheet.svg)

## Settled

- Symbols mark items only (ores, materials, composites). Blocks, machines included, carry no symbol: each is drawn as its own simple model (plan 47), in the world and in the picker. The block rows of the set below are kept as reserved code points.

- Every item and machine has a modern name (plans 46 and 47) and one symbol. The symbol sits to the left of the name wherever the name appears, in the text's colour, at the text's cap height. A symbol is never shown alone except in the picker's drawer, where the name is the tooltip and the label beneath.
- A raw ore shows its material's symbol in the lavender line colour; the material shows the same symbol in the text colour. One symbol per family keeps the set small; the colour says which stage it is.
- Symbols come from Unicode's Alchemical Symbols block (U+1F700 to U+1F77F) and the planet signs in Miscellaneous Symbols, so every symbol is a character. The library is Noto Sans Symbols (SIL Open Font License 1.1). `scripts/alchemy-glyphs.py` extracts the glyphs in its `SYMBOLS` list to `plans/img/alchemy/` as SVGs with `currentColor` fill, plus the contact sheet above, and reports any code point the font lacks.
- Quantities are plain counts. Power is in U and U/s (plan 48).
- No magic. The symbols are a style; every recipe is deterministic and every rate a number.

## Rules for choosing a symbol

1. Use the classical symbol where the thing has one: Copper ingot ♀ and Iron ingot ♂, from their planets.
2. Otherwise use an alchemical symbol for a substance that is the same thing or its close relative: Alum for Aluminum ingot, Tutty (zinc oxide) for Zinc ingot, Brick for Ceramic, Borax (a glassmaker's flux) for Glass, Ashes for Carbon, Regulus of iron for Steel, Amalgam for Alloy, Wax for Plastic, Alkali for Lithium ingot (an alkali metal), Caput mortuum (worthless residue) for Scrap, Earth for Regolith.
3. Where nothing fits, assign a free symbol by shape and say so: the Trident for Tungsten ingot, the Starred trident for Carbide (Tungsten ingot's own compound), the Scepter of Jove for Titanium ingot.
4. Machines take the symbol of their vessel or operation: Crucible for the Furnace, the second Crucible for the Kit in the Cockpit, Purify for the Refinery, Retort for the Chemistry Lab, Fire for the Generator.
5. Never use a symbol whose name a player would laugh at. The Unicode name is in the table so this can be checked.

## The set

| Thing | Symbol | Code point | Unicode name | Rule |
|---|---|---|---|---|
| Aluminum ingot, Aluminum ore | 🝅 | 1F745 | Alum | 2 |
| Ceramic, Clay | 🝙 | 1F759 | Brick | 2 |
| Glass, Quartz | 🝂 | 1F742 | Borax | 2 |
| Carbon, Graphite | 🝗 | 1F757 | Ashes | 2 |
| Compound | 🜘 | 1F718 | Rock salt | 3 |
| Resin | 🝉 | 1F749 | Gum | 2 |
| Zinc ingot, Zinc ore | 🝍 | 1F74D | Tutty | 2 |
| Copper ingot, Copper ore | ♀ | 2640 | Venus | 1 |
| Tungsten ingot, Tungsten ore | 🝑 | 1F751 | Trident | 3 |
| Iron ingot, Iron ore | ♂ | 2642 | Mars | 1 |
| Titanium ingot, Titanium ore | 🝏 | 1F74F | Scepter of Jove | 3 |
| Lithium ingot | 🜶 | 1F736 | Alkali | 2 |
| Regolith | 🜃 | 1F703 | Earth | 2 |
| Scrap | 🝎 | 1F74E | Caput mortuum | 2 |
| Steel | 🜟 | 1F71F | Regulus of iron | 2 |
| Alloy | 🝛 | 1F75B | Amalgam | 2 |
| Carbide | 🝒 | 1F752 | Starred trident | 3 |
| Plastic | 🝊 | 1F74A | Wax | 2 |
| Rubber (reserved) | 🜿 | 1F73F | Tartar | 3 |
| Cockpit and Kit | 🝦 | 1F766 | Crucible-2 | 4 |
| Furnace | 🝥 | 1F765 | Crucible | 4 |
| Refinery | 🝣 | 1F763 | Purify | 4 |
| Chemistry Lab | 🝭 | 1F76D | Retort | 4 |
| Generator | 🜂 | 1F702 | Fire | 4 |
| Reactor | 🜏 | 1F70F | Black sulfur | 3 |
| Solar panel | 🜚 | 1F71A | Gold (the sun's sign) | 1 |
| Battery, Large battery | 🝓 | 1F753 | Lodestone | 3 |
| Storage | 🝜 | 1F75C | Stratum super stratum | 3 |
| Cargo | 🝝 | 1F75D | Stratum super stratum-2 | 3 |
| Thruster | 🝞 | 1F75E | Sublimation | 4 |
| Extractor | 🝤 | 1F764 | Putrefaction | 4 |
| Drill | 🝋 | 1F74B | Powder | 4 |
| Foundry (planned) | 🝧 | 1F767 | Crucible-3 | 4 |
| Isotope (planned) | 🜀 | 1F700 | Quintessence | 3 |
| Lattice (planned) | 🜎 | 1F70E | Philosophers sulfur | 3 |
| Culture (planned) | 🝇 | 1F747 | Spirit | 3 |

The Solar panel takes the alchemical sign for gold, which is the sun's; Noto Sans Symbols has no ☉ (U+2609). Silver 🜛, tin ♃, lead ♄ and mercury ☿ are reserved for ores a later rung adds, so a rung that brings tin brings its planet's sign.

## Where the symbols appear

- Telemetry: before every item in a cargo or pool line, and before a machine's name.
- The picker's drawer: every block, greyed with its reason when locked or unaffordable (plan 47).
- The map's body labels: the symbols of the planet's two type ores under its name.
- The away log, before an item or machine named in a line.

## Open

1. Whether the assigned symbols (rule 3) stay once seen in play, or five glyphs are drawn in the block's manner.
2. Whether the page's resource cards take the symbols.

## Proposed

1. Keep them unless a playtest finds two that are confused at telemetry size.
2. Yes, in the page rewrite plan 90 describes.

## Depends on

- Plans 46 and 47 for the items and machines; plan 20 and AGENTS.md for type and colour.

## Exit test

- Every row of plans 46 and 47 has a symbol here, and `scripts/alchemy-glyphs.py` reports none missing.
- The telemetry of a ship holding Zinc ore reads `🝍 Zinc ore 4` with the symbol in lavender; after a Furnace, the pool reads `🝍 Zinc ingot 2` in the text colour.
- The contact sheet renders every symbol as a glyph, none as a box, in Chrome, Safari and Firefox.
