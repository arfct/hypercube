# Alchemy: the symbols

Amended 2026-11-08, later: the tile draws each symbol from a 24 px outline, visually centred, filling the tile instead of a font glyph at 75% of it.

Amended 2026-11-08: one symbol per family, drawn in a square tile of the family's colour (the Palette, below), in Noto Sans Symbols at weight 600. Aluminum takes Regulus 🜲 (Alum dropped), Clay and Ceramic take Earth 🜃 (Brick freed), Quartz and Glass take Pot ashes 🝘 (Borax freed), Regolith takes Powder 🝋. The tile's colour replaces the lavender-raw, white-material cue. Reservations for later materials are listed below; the working board is the Figma file's Alchemy page.

Amended 2026-11-07: [36-tech-tree.md](36-tech-tree.md), Alchemy, adds Lead ♄ (Saturn, reserved here for it), Silver 🜛 (reserved here), Stone 🝌 (Rock's Calx, Compound's Rock salt freed), Vitriol 🜖 and Gold 🜚 (taken from the Solar panel's reserved row), renames the Chemistry Lab the Alembic and adds the Fabricator, neither with a symbol.

Revised 2026-10-28: names are modern, and the alchemy is the symbols alone. The earlier draft gave every raw ore an archaic name, counted in drams and ounces, and marked machines with zodiac signs; all three are dropped as too whimsical for a game whose names players will say aloud. What stays is one alchemical symbol beside each item, from Unicode, drawn in Noto Sans Symbols.

![Fig. A1. The symbol set, from Noto Sans Symbols](img/alchemy/sheet.svg)

## Settled

- Symbols mark items only (ores, materials, composites, exotics). Blocks, machines included, carry no symbol anywhere: not in the picker, the telemetry, the inventory or the away log. Each block is drawn as its own simple model (plan 47) and named in words.
- Every item has a modern name (plans 46 and 47) and one symbol. An ore and its ingot, a raw and its material, share the symbol and the colour. The symbol sits to the left of the name wherever the name appears. A symbol is never shown alone except as a field's mark on a surface (plan 54).
- The symbol is drawn as a tile: a square two cells wide, centred on the line, in the family's colour, with the symbol's outline in the world colour. The outline sits in a 24 px box the same size as the tile, and the two scale together; the box's 2 px margin (a 20 px live area) is the tile's padding. In the consoles, `client/ascii.js` paints it over the system's canvas (`itemRun`, `itemMark`).
- The outlines are `game/client/glyphs.js` and `plans/img/alchemy/24/`, made by `scripts/alchemy-glyphs-24.py` from the 600 instance: overlapping contours merged into one path, every glyph at one scale (22.5 px per em) so stroke weights match, and each visually centred, its ink centroid on the box centre, kept 1 px inside the box. Gold, Isotope and Culture are wider than the live area at that scale and are reduced to fit (97%, 83%, 66%). The Figma file's Glyphs 24 page holds them as components (`glyph/<name>`).
- Symbols come from Unicode's Alchemical Symbols block (U+1F700 to U+1F77F) and the planet signs in Miscellaneous Symbols, so every symbol is a character. The font is Noto Sans Symbols (SIL Open Font License 1.1) at weight 600, which holds up at the 15 px line better than the default 400; it has every symbol here. `scripts/alchemy-glyphs.py` extracts the glyphs in its `SYMBOLS` list to `plans/img/alchemy/` as SVGs with `currentColor` fill, plus the contact sheet above, and reports any code point the font lacks.
- Quantities are plain counts. Power is in U and U/s (plan 48).
- No magic. The symbols are a style; every recipe is deterministic and every rate a number.

## Rules for choosing a symbol

1. Use the classical symbol where the thing has one: Copper ♀ and Iron ♂, from their planets.
2. Otherwise use an alchemical symbol for a substance that is the same thing or its close relative: Earth for Clay (an earth of old chemistry), Pot ashes for Glass (sand fused with potash), Tutty (zinc oxide) for Zinc, Ashes for Carbon, Regulus of iron for Steel, Amalgam for Alloy, Wax for Plastic, Alkali for Lithium, Caput mortuum (worthless residue) for Scrap, Powder for Regolith (loose dust).
3. Where nothing fits, assign a free symbol by shape and say so: Regulus for Aluminum (isolated in 1825, after alchemy; the plain sign for a refined metal), the Trident for Tungsten, the Starred trident for Carbide, the Scepter of Jove for Titanium.
4. Blocks and machines take no symbol. The vessel and operation symbols are free for items.
5. Never use a symbol whose name a player would laugh at. The Unicode name is in the table so this can be checked.

## The set

| Family | Symbol | Code point | Unicode name | Rule | Colour |
|---|---|---|---|---|---|
| Aluminum ore, Aluminum ingot | 🜲 | 1F732 | Regulus | 3 | #D2D8DF cool gray |
| Clay, Ceramic | 🜃 | 1F703 | Earth | 2 | #E5B099 terracotta |
| Quartz, Glass | 🝘 | 1F758 | Pot ashes | 2 | #8DDFDE glass cyan |
| Graphite, Carbon | 🝗 | 1F757 | Ashes | 2 | #B0A9A5 warm gray |
| Resin | 🝉 | 1F749 | Gum | 2 | #F1C17F amber |
| Stone | 🝌 | 1F74C | Calx | 2 | #CAC3B9 warm gray |
| Copper ore, Copper ingot | ♀ | 2640 | Venus | 1 | #F5B488 copper |
| Iron ore, Iron ingot | ♂ | 2642 | Mars | 1 | #D4A498 rust |
| Zinc ore, Zinc ingot | 🝍 | 1F74D | Tutty | 2 | #B0C9D3 cool gray |
| Lead ore, Lead ingot | ♄ | 2644 | Saturn | 1 | #A9B1C5 cool gray |
| Tungsten ore, Tungsten ingot | 🝑 | 1F751 | Trident | 3 | #C1B5A9 warm gray |
| Silver ore, Silver ingot | 🜛 | 1F71B | Silver | 1 | #D9DFE5 cool gray |
| Titanium ore, Titanium ingot | 🝏 | 1F74F | Scepter of Jove | 3 | #BDBAD3 cool gray |
| Regolith | 🝋 | 1F74B | Powder | 2 | #C7BCAA warm gray |
| Lithium ore, Lithium ingot | 🜶 | 1F736 | Alkali | 2 | #EFAFC7 crimson pink |
| Scrap | 🝎 | 1F74E | Caput mortuum | 2 | #9EA6AB cool gray |
| Vitriol | 🜖 | 1F716 | Vitriol | 1 | #A6DBA7 green |
| Gold | 🜚 | 1F71A | Gold | 1 | #F0D777 gold |
| Steel | 🜟 | 1F71F | Regulus of iron | 2 | #ACC1D3 steel |
| Alloy | 🝛 | 1F75B | Amalgam | 2 | #D5B89D bronze |
| Carbide | 🝒 | 1F752 | Starred trident | 3 | #A5AAB9 cool gray |
| Plastic | 🝊 | 1F74A | Wax | 2 | #C3BBFB lavender |
| Isotope | 🜀 | 1F700 | Quintessence | 3 | #85E9B6 mint |
| Lattice | 🜎 | 1F70E | Philosophers sulfur | 3 | #CEACF7 violet |
| Culture | 🝇 | 1F747 | Spirit | 3 | #F1A9E0 rose |

## Palette

The colours are `FAMILY_COLOURS` in `game/sim/catalog.ts`. They are derived from the Landroid tokens: tiles sit in the band of the line colours (lavender, cyan, peach and pink are OKLCH L 0.80 to 0.86), at L 0.72 to 0.92 and chroma 0.12 at most. Grays carry chroma 0.035 at most, on a warm hue (75) or a cool one (255). The world-colour symbol clears 7:1 contrast on every tile. Chartreuse stays reserved for flags and stars. Two pairs share a gray band and are told apart by shape alone: Silver and Aluminum, and, when they arrive, Silicon and Silicone.

## Reserved and proposed

Reserved symbols are held for a named item. Proposed ones are picks for materials a later stage may add, after Astroneer's gases and composites and Space Engineers' ores; none is in the catalog.

| Item | Symbol | Unicode name | Hold | Colour |
|---|---|---|---|---|
| Tin ore, Tin ingot | ♃ | Jupiter | reserved | #C4D4D8 |
| Mercury | ☿ | Mercury | reserved | #BBD7DA |
| Rubber | 🜿 | Tartar | reserved | #ADA29C |
| Salt | 🜘 | Rock salt | reserved (plan 36) | #E7E4DD |
| Nickel ore, Nickel ingot | 🜠 | Copper ore (nickel is named for Kupfernickel) | proposed | #CBCCBA |
| Cobalt ore, Cobalt ingot | 🜺 | Arsenic (cobalt ores are arsenides) | proposed | #95B0EB |
| Silicon ore, Silicon wafer | 🝂 | Borax | proposed | #ABC2CE |
| Magnesium | 🝁 | Quick lime | proposed | #E1DED3 |
| Uranium | ♅ | Uranus | proposed | #AFE392 |
| Platinum | ⛢ | Uranus (astronomical; drawn from platinum's sign) | proposed | #D4D8DD |
| Hydrogen | 🜂 | Fire | proposed | #FBB7B0 |
| Oxygen | 🜁 | Air | proposed | #A9D9F1 |
| Nitrogen | 🜕 | Nitre | proposed | #B8CCEC |
| Sulfur | 🜍 | Sulfur | proposed | #EAE381 |
| Ammonia | 🜹 | Sal-ammoniac | proposed | #B6DAD2 |
| Methane | 🝬 | Bath of vapours | proposed | #EEB2B5 |
| Argon | 🝣 | Purify | proposed | #CCB9F1 |
| Helium | 🝞 | Sublimation | proposed | #F7C790 |
| Ice, Water | 🜄 | Water | proposed | #A5DBEC |
| Oil | 🝆 | Oil | proposed | #B7A58C |
| Hydrazine | 🜈 | Aqua vitae | proposed | #C4D29F |
| Silicone | 🝃 | Borax-2 | proposed | #B3D9DB |
| Bronze | 🜢 | Sublimate of copper | proposed | #D9AF7F |
| Black powder | 🜏 | Black sulfur | proposed | #B3A8A4 |
| Graphene | 🝜 | Stratum super stratum | proposed | #AFB8C4 |
| Titanium alloy | 🝐 | Caduceus | proposed | #C3BFE3 |

Gases need a condenser block first; plan 35 left atmosphere mining out of v1.

## Where the symbols appear

- Telemetry: before every item in a cargo or pool line, and the body's two type ores.
- The inventory and trade sheets, before every item.
- The away log, before an item named in a line.
- A field's mark on a surface, drawn alone in the ore's surface colour (`oreColour`, unchanged here).

## Open

1. Whether the assigned symbols (rule 3) stay once seen in play, or five glyphs are drawn in the block's manner.
2. Whether a field's mark takes the tile and the family colour, replacing the brighter surface colours.

## Proposed

1. Keep them unless a playtest finds two that are confused at telemetry size.
2. No for now: the surface colours are chosen to stand apart on the map, and the tiles' muted band would not.

## Depends on

- Plans 46 and 47 for the items and machines; plan 20 and AGENTS.md for type and colour.

## Exit test

- Every row of plans 46 and 47 has a symbol and a colour here, and `scripts/alchemy-glyphs.py` reports none missing.
- The telemetry of a ship holding Zinc ore shows the Tutty tile in #B0C9D3 before `ZINC ORE`; after a Furnace, the pool shows the same tile before `ZINC INGOT`.
- The contact sheet renders every symbol as a glyph, none as a box, in Chrome, Safari and Firefox.
