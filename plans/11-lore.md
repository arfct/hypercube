# Lore and worldbuilding

Rewritten 2026-11-08 with a premise: the setting is an alternate history in which the Library of Alexandria never burned, chemistry never replaced alchemy, and the Art reached space early and without theory. The first draft decided only where lore may come from; its licensing survey is kept below under Sources, and its five proposals under Kept from the first draft. The lore itself, first pass, is in [`lore/`](../lore/README.md); this plan is the frame and the work.

## Summary

The game needs a setting that explains what the plans already decided, gives quests and Records something to be about, and stays out of the player's way. The proposal: the Library of Alexandria survived Caesar's fire in 48 BCE and made itself unburnable with a rule of copies; with nothing lost, the Art (alchemy fused with the fire-drug, numerals and metallurgy of the East) became exact without ever becoming chemistry, reached orbit in 1206 CE by extending a firing table, and in 1488 found a cube at Saturn that opens one way onto the Reach, a region of stars where the Art's promises come true. Players are Foundings: crews landed on the Reach's rim with a rover and seven recipes, who must prove the Art again on their own world.

The setting is built to fit the game, not the other way round. Every rule it explains is already in a plan: the ground start (22), research by firsts, samples and Records (56), Gold from Lead in the Alembic (36), the three exotics and their regions (49), fixed trade rates with no cash (33), polyhedral worlds with ranges on their edges (10, 54), the climb from the rim inward (41), the threat drawn to worked matter (40), the catalog voice (this plan, first draft). The lore changes none of them.

## The premise and why it is credible

The Library in our history was not destroyed by one fire. It declined over three centuries through purges (145 BCE), lost patronage, wars in the palace quarter and riots; ancient accounts of Caesar's fire disagree about whether it reached the Library at all. A credible divergence therefore needs an institution, not luck: the Rule of Copies turns one building under one king into a network under none, extending the real practice of copying the books of every ship in the harbour. The rest follows from four documented things the Library already had or could reach: Hipparchus's catalogue and the geared engine of the heavens (the Antikythera mechanism), Ctesibius's pumps, the Indo-Greek road to Taxila, and contact with Han China. Chemistry's split from alchemy needed a generation willing to discard the old frame; a Library whose method is commentary never produces one. That is the "less scientific path": nothing lost, no theory, orbit by tables.

Two choices keep it credible and still strange. On Earth nothing happens that our physics forbids: rockets run on nitric acid and turpentine (a real hypergolic pair), the Engines are gear computers, and transmutation never works. Past the Passage the Art works as written. The history is checkable; the fantasy has a border.

## Settled

- Every named thing in the world is a catalog entry in Landroid's format; species are recurring FAUNA entries and factions are NPC bases' names and wants (first draft, proposal 1; plan 49 relies on it).
- Item names are modern and each item has one alchemical symbol (plan 37). The lore keeps both: modern names are the in-world Common Names, symbols the Art's own hand.
- No magic in the rules: every recipe is deterministic and every rate a number (plan 37). The lore keeps it in the world: nothing depends on will, words or virtue.
- Names of people appear in repo documents only as document authors ([AGENTS.md](../AGENTS.md)). In-world characters are fiction and are not covered by that rule; real historical people appear only before 48 BCE ([lore/style.md](../lore/style.md)).

## What the setting explains

| Game rule | Plan | In the world |
|---|---|---|
| Ground start: a rover, no hub | 22 | The Passage carries a rover and three people a season; the Ledger lands Foundings on the rim. |
| Blocks known from the start | 56 | The Founder's Book, seven recipes every Founding carries. |
| Data from firsts, samples and Records | 56 | The Rule of Proof: nothing is built with until proven on the House's own matter. Firsts are provings, samples are specimens, Records are copies. |
| Data and known blocks per crew | 57 | A Founding's record is what the Readers copy. |
| Computer and Core tiers | 36, 50 | The Engine, descended from the geared engine of the heavens; each Mark adds rings. |
| Lead to Gold with Vitriol | 36 | The Theban books' recipe, which works for the first time in the Reach. |
| Isotope, Lattice, Culture by region | 49 | Quintessence from the rim (the Ledger), philosophers' sulfur from the Works (the Furnace), Spirit from the Archives (the Readers). |
| Depot, Works, Archive | 49 | The three powers' houses. |
| Fixed rates, goods for goods, standing | 33 | The Ledger's Tables: a rate is written once and never changed; no coin crosses the Passage; standing is a crew's line in the Ledger. |
| NPC bases cannot be damaged | 49 | The Truce of the Houses. |
| Bodies are polyhedra; ranges on every edge | 10, 54 | The Reach's worlds are the solids of the *Timaeus* and Archimedes. |
| Home on the rim, the climb inward | 41 | Foundings land on the frontier; the Archives and the Passage's mouth are at the core. |
| Threat drawn to ore, beams, growing bases | 40 | Smoke-eaters, drawn to the fumes of the Art. |
| Ruins, signals, nests | 10, 34 | Houses in no catalogue; lamps in a code nobody holds; smoke-eaters' gathering places. |
| Wreck and loaner | 40 | The Ledger lends a hull. |
| Landroid's whimsical names | 11, `sim/namer.ts` | Surveyors hold naming rights and are tired. |

## Foundations: the worldbuilding work

Six pieces, in order. Each ends in something in the repo or the game, per the index's rule that a plan ends in something runnable or diffable.

1. **Canon (this plan's first round).** `lore/` with the premise, the Chronicle, the Art, the Reach, the powers and the style guide; the noun table above. *Exit:* every row of the table has a home in a lore file, and every contradiction with a plan is in Open below.
2. **Word bags.** `lore/bags/` per culture of [lore/style.md](../lore/style.md): Reader, Furnace and Ledger personal names, House names, Depot factors, Record titles, and a `SOLID:` field for body entries from plan 10's table. The Namer reads them; Landroid's bags stay for sectors, bodies, FAUNA and FLORA. *Exit:* a seed generates a sector whose NPC base entry carries a `FACTION:` line and a House name from the bags, with no hand-written text.
3. **Factions in the sim.** Each NPC base kind gets its power's name in the catalog entry and trade sheet. Standing stays per crew per base (plan 33) until a job string needs a power's standing across bases (gap in plan 90). *Exit:* `trade-path.mjs` reads the faction line on all three kinds.
4. **Records as texts.** Each Record (plan 56) carries a title and one to three lines in the Chronicle voice, from a culled library in `lore/records.md`: 20 for wrecks, 20 for ruins, 20 for Archives, generated by a model from the style guide and culled by a person (first draft, proposal 2). The away log prints the text when the Record is read. *Exit:* a scripted climb reads one Record of each source and the log shows its text.
5. **The reveal schedule.** Which evidence for the mysteries appears at which stage of plan 36, so the climb inward reads as a return toward the Library. Proposed below. *Exit:* each stage has at least one Record or entry that carries its beat.
6. **The page.** When the group takes the premise, one card on the page states it and the lede gains a clause, paid for by cutting words elsewhere (page section 05's rule). A page PR of its own, not this one.

### The reveal schedule (proposed)

| Stage (plan 36) | Reach | What the player meets |
|---|---|---|
| 1 Landfall | the landing face | The Founder's Book; the home Depot and the Ledger's Tables; the first provings. |
| 2 The planet | its other faces | The first ruin, behind a range: a House in no catalogue, its Records in symbols with no Common Names. |
| 3 Orbit | the planet's space and moon | A signal on the moon that repeats the crew's own first Catalogue entry back. |
| 4 The system | the home sector | Smoke-eater nests; the Works' blueprint chains and the Furnace's want of quintessence. |
| 5 The galaxy | other sectors | The Archives: Records of the second House's poisoning, the Furnace's two failed Stones, and the Ledger's blank price for the return crossing. |

## Open

1. Whether the group takes the premise at all.
2. Whether the Art works in the Reach (transmutation is real there) or is only notation and culture everywhere.
3. Whether the Reach's worlds are literally solids in the fiction, or the solids are only how the game draws bodies.
4. Whether a body's solid should follow its type (cube for terran, tetrahedron for volcanic, icosahedron for ocean, octahedron for gas, dodecahedron for the rim's quintessence worlds), as the *Timaeus* assigns them. Today plan 10 picks the solid from the seed by weight, independent of type.
5. The Isotope's name. "Isotope" is a 1913 word with no place in a world without atoms, and its symbol is already Quintessence 🜀 (plan 37).
6. The UI word "Data". In the world it is proofs.
7. Whether Landroid's whimsical bags stay as they are, now that the setting is not a joke.
8. Whether `lore/` is published on Pages with the plans. Today Pages serves `index.html`, `demos/` and `plans/` only.
9. Whether any mystery in [lore/the-reach.md](../lore/the-reach.md) is ever answered.
10. The present year, W1800 (1752 CE), and whether the Stone's discovery should fall later, closer to our own history, to keep the head start smaller.

## Proposed

1. Take it. It changes no rule and explains sixteen (the table above).
2. The Art works in the Reach and never on Earth. That keeps the history checkable and makes the Reach's strangeness the reason anyone goes.
3. Literally solids. It is the most visible thing in the game and the setting's best evidence that the Art is true out there.
4. Not yet. It would change plan 10's generator and every seed's bodies; worth a playtest of how often terran homes would be cubes. Keep it as a reserved idea.
5. Rename Isotope to Quintessence in the next catalog PR (plan 46, `game/sim/catalog.ts`, plans 37 and 49). Lattice and Culture stay.
6. Keep `DATA` on screen; it is short and clear. The lore calls it proofs.
7. Keep them, as Surveyors' names (the lore explains them). Add the culture bags for people, Houses and Records only.
8. Yes, once taken: `scripts/build-plans.mjs` gains a second source folder.
9. No. Records add evidence; the group decides if a later chapter answers one.
10. Keep W1800. A smaller head start loses the point that twenty centuries without a loss beat theory to orbit.

## Kept from the first draft

These were the first draft's proposals; the premise sits on top of them.

1. **The spine is the catalog.** Every named thing is a catalog entry in Landroid's format. Lore is what the catalog implies, written down after the fact.
2. **Bulk text is generated and culled.** A model generates candidates from the style guide; a person culls. Nothing may be a proper noun from an owned setting.
3. **Endless Sky as a style reference** for how much a player needs about a faction to take its job (one paragraph). Nothing borrowed by name.
4. **Public-domain works for flavour,** listed in `lore/sources.md` with what was quoted.
5. **The group's own names stay:** Homecube, Tesseract-9, the ship Pico.

## Sources

The premise adds ancient sources to the first draft's survey. Ancient texts are public domain; translations carry their own copyright, so quotations come from translations published through 1930 or are made fresh.

| Work | Used for |
|---|---|
| Plato, *Timaeus* | The elements as solids; the Reach's worlds. |
| Pappus, *Collection*, Book V | Archimedes's thirteen semi-regular solids. |
| Ptolemy, *Almagest* (preserves Hipparchus's catalogue) | The Catalogue's ancestry. |
| Vitruvius, *De architectura* | The aeolipile; Ctesibius's machines. |
| Hero of Alexandria, *Pneumatica* | Breath engines; automata, the ancestors of drones. Hero lived after the Wind, so his works appear under an invented maker. |
| The Leiden and Stockholm papyri (Greco-Egyptian, c. 300 CE) | The Theban recipe books: imitation gold and silver, dyes. |
| Galen; Seneca quoting Livy; Plutarch; Cassius Dio | The ships' books; the fire of 48 BCE and its 40,000 scrolls. |
| Pliny, *Natural History* | Pergamon and parchment. |
| Ge Hong, *Baopuzi* (4th c. CE) | The elixir masters of the Daqin House. |
| Lucian, *A True History* | Moon voyages, for Records' flavour. |

### What "safe" means here

- **Public domain**: copyright expired or waived. Usable for anything, no attribution owed (attribution is still given).
- **Open licence**: CC-BY, CC-BY-SA, CC0, GPL for code. Usable with the licence's conditions. ShareAlike means derived lore text carries the same licence, which is fine for a repo that is already open but binds the lore files.
- **Fan policy**: a rights holder's statement that fans may make non-commercial things. Not a licence; usually excludes games sold or distributed widely, and can be withdrawn.
- **Unclear**: the holder is defunct or the rights are fragmented. Not usable until cleared.

The game may be given away, so "non-commercial" policies are a gray area, labeled gray below. Nothing here was checked by a lawyer; it is a reading of the licences and policies as published.

### Candidates

| Setting | Status | Known? | Verdict |
|---|---|---|---|
| Real astronomy: star classes O to M, catalog names (HD, Gliese, HIP), IAU exoplanet names, constellation lore | Public domain facts; IAU names are published for free use | Yes, to anyone who looks up | **Spine.** Landroid already generates class and orbit from it. |
| Landroid's Namer: system names, TYPE, ATMO, FAUNA, FLORA, JOB lines | Apache 2.0 (AOSP) | Yes, to anyone with Android 14 or 15 | **Spine.** Already the page's voice. Extend the word bags; keep the format. |
| Public-domain fiction (see the list below) | US public domain for works published through 1930 as of 2026; check per work and per country | Yes | Usable for flavour and names of things, not as the setting. |
| Endless Sky (2015, open-source EV successor): the Hai, Quarg, Korath, Remnant, the human Republic and Free Worlds | Code GPL-3+, data and art CC-BY-SA 3.0/4.0 | Among EV players, yes; widely, no | Usable under ShareAlike. The closest living relative of EV's lore and legally clean. Its names would make this game read as an Endless Sky mod. **Style reference, not source.** |
| Naev (open-source, EV-inspired) | Licence file says code and data are under mixed terms; not read in full | Niche | Unverified; not pursued. |
| Orion's Arm | CC-BY-NC-SA | Niche | NC. Gray for a free game; not pursued. |
| Traveller (Mongoose) | Copyrighted; a 2024 Fair Use Policy for fan material | Yes, among RPG players | Fan policy, not a licence; excludes a distributed game. Not usable. |
| Stars Without Number | Rules under OGL in the free edition; the setting is the publisher's | Among OSR players | Rules only. Not a lore source. |
| Open Lore (CC0 multiverse on GitHub) | CC0 | No | Usable; too small and unknown to anchor anything. |

### Public-domain fiction worth considering

Works published through 1930 are in the US public domain as of 2026-01-01. In life-plus-70 countries the author's death year decides; those where the author died after 1955 are marked, and a translation has its own copyright. Ranked by fit with a game of cubes, catalogs and things in the dark.

| Work | Why it fits | Caveat |
|---|---|---|
| Edwin Abbott, *Flatland* (1884) | A Square, the Sphere, a world of regular polygons and the terror of a third dimension. The page's rule that squares and cubes are unusually present has its text here. | None. |
| H. G. Wells, *The First Men in the Moon* (1901); *The War of the Worlds* (1898) | Cavorite as the launch material; Selenites as a catalogued species with castes; the Grand Lunar. Martians as the thing that comes out of the dark. | None in the US; PD worldwide. |
| H. P. Lovecraft, *The Colour Out of Space* (1927), *The Call of Cthulhu* (1928) | The threat as something that arrives on a meteorite and blights a farm; Yuggoth; the catalog voice of a scientist reporting. | Fine through 1930; later stories (*At the Mountains of Madness*, 1936) are not yet PD everywhere. |
| Olaf Stapledon, *Last and First Men* (1930) | Eighteen successive species of humanity, each a catalog entry; migration to Venus and Neptune. The FAUNA table's grandfather. | PD in the US only as of 2026; author died 1950, so PD in life-plus-70 countries since 2021. *Star Maker* (1937) is not PD. |
| David Lindsay, *A Voyage to Arcturus* (1920) | Tormance, Crystalman, new organs grown for new senses; names with the right strangeness. | Author died 1945. |
| E. E. Smith, *The Skylark of Space* (1928) | The first space opera: a ship named for a bird, Osnome, inertialess flight. Ship and module names. | Author died 1965: not PD in life-plus-70 countries until 2036. US only. |
| Lord Dunsany, *The Gods of Pegāna* (1905) | A pantheon invented in one short book, with the names to match. Faction and star names. | Author died 1957: life-plus-70 countries 2028. |
| Jules Verne, *From the Earth to the Moon* (1865), *Off on a Comet* (1877) | The Columbiad, Gallia the comet; the engineering-club voice. | Translations vary; use the old ones. |
| Garrett P. Serviss, *Edison's Conquest of Mars* (1898) | Disintegrators, a fleet built in a hurry, asteroid gold mines. Mining lore. | None. |
| Percy Greg, *Across the Zodiac* (1880) | The Astronaut (the word's first use for a ship), apergy. | None. |
| Voltaire, *Micromégas* (1752); Lucian, *A True History* (2nd century); Kepler, *Somnium* (1634) | The oldest moon voyages; scale jokes; the Moon's inhabitants at war with the Sun's. Flavour for JOB lines. | Translations. |
| Philip Francis Nowlan, *Armageddon 2419 A.D.* (1928) | Anthony Rogers in the text is PD; the name Buck Rogers is a trademark. | Trademark on the character name; avoid. |

Not recommended: Burroughs' Barsoom (1912 onward; tone of swords and princesses), Flash Gordon (1934, not PD), Hamilton's and Williamson's early stories (US PD only; authors died 1977 and 2006).

## Depends on

- Plans 10, 36, 40, 41, 49, 54, 56 and 57: the rules the setting explains.
- Plan 34 for jobs and Records' strings; plan 15 for the away log's voice.

## Exit test

- `lore/` committed with the premise, history, the Art, the Reach, the powers and `lore/style.md` (foundations step 1; first pass in this round).
- `lore/bags/` committed and read by the Namer: a sector generated from a seed whose NPC base entry reads as lore without hand-written text (step 2).
- `lore/records.md` with 60 culled Records, one read in a scripted climb (step 4).
- `lore/sources.md` listing every outside source quoted and its licence.
