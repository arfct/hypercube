# Alchemy: the elements, their names and their symbols

The science of exo*space grew out of alchemy, not chemistry. Alchemy worked, so nobody rewrote the books: the metals keep their planets, the operations keep their zodiac signs, a raw ore is called what a furnace-keeper called it and gets its modern name only once it has been through the fire. This plan fixes the vocabulary (names and symbols for every resource, machine and operation), the symbol library, where the symbols appear, and the rule for archaic against modern names. It is a dressing on plans 16, 30 and 36: nothing here changes a rate or a recipe; it changes what they are called and how they look.

This plan does not cover lore (plan 11) or the tree (plan 36).

![Fig. A1. The symbol set, from Noto Sans Symbols](img/alchemy/sheet.svg)

## Settled

- The resources, machines and rungs of plans 16 and 36 stand. This plan names and marks them.
- Symbols come from Unicode's Alchemical Symbols block (U+1F700 to U+1F77F) and the planetary and zodiac symbols in Miscellaneous Symbols, so every symbol is a character, searchable and typeable, with a vector glyph in a font the game already loads.
- The symbol library is Noto Sans Symbols (Google, SIL Open Font License 1.1), which covers 116 of the block's 128 characters (the twelve missing are the 2023 asteroid and dwarf-planet additions, none of which we use) and the planets and zodiac. It is served from Google Fonts for text, and `scripts/alchemy-glyphs.py` extracts the glyphs we use to `plans/img/alchemy/*.svg` (one file per symbol, `currentColor` fill) for use beside names in the client and the page. The OFL allows embedding and extraction; the licence text travels with the SVGs.
- Names rule: a thing has an archaic name while raw and a modern name once processed. Ore in the ground, in a hold and in a pool is called by its old name with its old symbol; a metal out of the Smelter is called by its modern name with its planet. Telemetry, the picker, the drawer, the Constructor's recipe rows and the away log all follow this rule. A hover or long press shows the other name.
- Symbols sit to the left of names everywhere a resource, operation or machine is named, in the text colour, at the text's cap height. Never a symbol alone except in the picker's drawer, where the name is the tooltip.
- No magic. The names are a style; every recipe is deterministic, every rate is a number. The tria prima are a way of naming the three axes of plan 35, not a mechanic.

## The three principles and the four elements

Plan 35's three axes take the alchemists' three principles:

| Principle | Symbol | Axis | What it names |
|---|---|---|---|
| Salt, the body | 🜔 | materials | what a block is made of, with quality |
| Sulfur, the soul | 🜍 | parts | what a block does |
| Mercury, the spirit | ☿ | blueprints | what can be made at all |

Plan 30's resource classes take the four elements, with the fifth for what cannot be mined or made:

| Element | Symbol | Class |
|---|---|---|
| Earth | 🜃 | mined: ores, stone, the universal deposits |
| Fire | 🜂 | Power, never stored (plan 32) |
| Water | 🜄 | fuel and solvents: Aqua vitae, Aquafortis |
| Air | 🜁 | gases, when a planet's atmosphere is mined (not in v1) |
| Quintessence | 🜀 | exotics: traded or earned, never mined |

## Raw and processed: the table

| Raw (archaic name, symbol) | Modern name of the ore | Processed (modern name, symbol) | Where |
|---|---|---|---|
| Alum earth 🝅 | Laterite | Aluminum 🝅 (no planet; keeps the alum) | every surface |
| Blende 🝍 | Sphalerite | Zinc 🝍, also called Spelter | terran, terran moon |
| Verdigris ore 🜠 | Malachite | Copper ♀ | terran, arid |
| Wolfram 🝑 | Wolframite | Tungsten 🝑 (the trident, a modern assignment) | arid, terran moon |
| Bloodstone 🜜 | Hematite | Iron ♂ | tundra, exotic moon |
| Sphene 🝏 | Titanite | Titanium 🝏 (the scepter of Jove, a modern assignment) | tundra, exotic |
| Lithia 🝓 | Lithium ore | Lithium 🝓 (lodestone, a modern assignment) | exotic, exotic moon |
| Argil 🝙 | Clay | Ceramic 🝙 (brick) | every surface |
| Rock crystal 🝕 | Quartz | Glass 🝕 | every surface |
| Pitch 🝆 | Compound | Stock 🝆 (oil), the welding stock | every surface |
| Gum 🝉 | Resin | Aqua vitae 🜈, fuel (plan 36 proposal 4) | every surface but moons |
| Plumbago 🜪 | Graphite | Powder 🝋, the Refinery's flux | every surface |
| Calx 🝌 | any ore cleaned | the Refinery's output, named by its ore: Calx of blende | the Refinery |
| Regulus 🜲 | any metal of quality 2 or 3 | Regulus of iron 🜟, and so on | the Foundry |
| Caput mortuum 🝎 | waste | the Refinery's and Smelter's tailings, dumped or sold | machines |
| Quintessence 🜀 | the Isotope | the exotic that opens T6 and the Foundry's flux | NPC stock, quests |
| Philosophers' sulfur 🜎 | the Lattice | the exotic for Scanner range and the Beacon | NPC stock |
| Amalgam 🝛 | the Culture | the exotic for drone cores | quest rewards only |

Where Unicode has a classical symbol for the metal (copper, iron), the modern name takes it. Where it has none (aluminum, zinc, tungsten, titanium, lithium), the plan assigns a symbol from the block and says so; the group can reassign. Gold ☉, silver ☽, tin ♃, lead ♄, mercury ☿, antimony ♁, arsenic 🜺 and bismuth 🜾 are reserved for ores the tree adds later, so that a rung that brings tin brings its planet.

## Machines as operations

Each machine is one of the twelve operations, with its zodiac sign, and a vessel:

| Machine (plan 36) | Operation | Sign | Vessel | Symbol beside the name |
|---|---|---|---|---|
| Refinery | Solution and Separation | ♋ ♏ | the Bath of Mary 🝫 | 🝡 dissolve |
| Smelter | Calcination and Fixation | ♈ ♊ | the Crucible 🝥 | 🝥 |
| Constructor | Ceration | ♐ | the Retort 🝭 | 🝭 |
| Workshop | Conjunction (the sixth, which has no sign of its own) | | the Alembic 🝪 | 🝪 |
| Foundry | Multiplication | ♒ | the Athanor (the furnace; no symbol, drawn as 🜂 over 🝥) | 🝛 amalgam |
| Reactor | Digestion | ♌ | the Athanor | 🜂 fire |
| Assembler | Projection | ♓ | | 🝞 sublimation |
| Extractor, Miner | Putrefaction (the ground gives up its ore) | | | 🝤 |
| Dock | Fermentation | ♑ | | 🝰 day and night |
| Beacon | Distillation | ♍ | | 🝠 distill |

The signs mark the machine in the telemetry and on its block; the vessel symbol is what the picker shows. A recipe row reads as the alchemists wrote one: `🝥 Calx of bloodstone 4 ʒ → ♂ Iron 1`, the input, the vessel, the output.

## Units and time

Quantities in holds and pools are counted in drams and ounces: 1 unit of ore is a dram ʒ, 8 drams an ounce ℥, 12 ounces a pound ℔. The telemetry shows `CARGO: 7 ʒ / 20 ʒ`; the Smelter's rate is a dram in ten seconds. The day clock (plan 31) uses the block's time symbols: 🝮 hour, 🝯ʼ night, 🝰 day and night, 🝱 month; the away log's first line reads `away 🝰 3`.

## Where the symbols appear

- Telemetry: before every resource name and machine name.
- The picker's drawer: objects grouped by principle (Salt for structural pieces, Sulfur for machines and parts, Mercury for blueprints), each with its symbol; the recent five show symbol and name.
- The Constructor's recipe rows, the Go menu (a planet's ores beside its name), the map's body labels (the primary and secondary ore symbols under the name), the away log.
- The page: section 05's resource cards get the symbols once the group takes this plan.

## The symbol library

`scripts/alchemy-glyphs.py <font> <outdir>` reads Noto Sans Symbols (the woff2 Google Fonts serves, or the ttf from the notofonts repository), writes one SVG per symbol in `SYMBOLS` (73 at present: the elements, solvents, ores, operations, vessels, time, the seven planets and the twelve signs) with a tight viewBox and `currentColor`, plus `sheet.svg`, the contact sheet above. The client loads the font for text and the SVGs where a symbol must scale with a button. The set grows by adding a line to `SYMBOLS`; a name not in the font is reported, never drawn as a box.

Alternatives considered: Symbola (not free for this use since version 13), the Newton Project's LuedyTenger font (3,695 glyphs, academic licence), Wikimedia Commons SVGs (mixed licences, uneven drawing). Noto is one licence, one drawing hand, and already a web font.

## Open

1. The assigned symbols for the metals without a classical one (aluminum, zinc, tungsten, titanium, lithium): keep the assignments above or draw five glyphs in the block's manner.
2. Whether the archaic name shows alone or as "Blende (sphalerite)" the first time a crew meets an ore.
3. Whether drams and ounces replace plain counts everywhere or only in telemetry.
4. The Workshop's operation: conjunction has no zodiac sign in the twelve; whether it takes one of the signs the Reactor and Foundry share.
5. Whether planets' descriptions (plan 11, Landroid's TYPE, ATMO lines) get the same treatment (an atmosphere of 🜁 Air, a FLORA line in the old herbals' names).

## Proposed

1. Keep the assignments; draw glyphs only if the group dislikes them in play.
2. Alone, with the modern name on hover and in the log's first mention per crew.
3. Telemetry and the log only; the picker and recipes count plain.
4. The Workshop takes no sign; the alembic marks it.
5. Yes, in plan 11, as the lore plan's next edit.

## Depends on

- Plan 16 for the ores by planet type; plan 36 for the machines and rungs; plan 30 for the classes.
- Plan 20 and AGENTS.md for where a symbol may sit in the page's type (cap height, text colour, no colour of its own).
- Plan 11 for the fiction that explains why the books were never rewritten.

## Exit test

- Every resource and machine in plans 16 and 36 has a row here with a name for its raw and processed state and a symbol that renders from Noto Sans Symbols; `scripts/alchemy-glyphs.py` reports none missing.
- The telemetry of a ship holding Blende reads `CARGO: 4 ʒ (🝍 Blende)` and, after the Smelter, the pool reads `🝍 Zinc 4`.
- A recipe row in the Constructor reads in the vessel form above and the player can tell input from output without a legend.
- The contact sheet renders every symbol as a glyph, none as a box, in Chrome, Safari and Firefox.
