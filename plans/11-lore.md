# Lore and worldbuilding

Rewritten 2026-11-08 with a premise: the setting is an alternate history in which the Library of Alexandria never burned, chemistry never replaced alchemy, and the Art reached space without theory. Revised the same day: the Art works on Earth as well as off it (Open 2 decided), the Earth is a solid of 1002 faces that passes for a sphere, quintessence is the only fuel between stars, the voyages to the heavens are the age of exploration from 1488 CE, the goal at the centre of the region of stars is the Athanor, a glow visible from every world in it, the spheres are geocentric, and the region's name is open. The first draft decided only where lore may come from; its licensing survey is kept below under Sources. The lore itself is in [`lore/`](../lore/README.md); this plan is the frame and the work.

![Fig. L4. The Firmament: Foundings land on the rim and climb inward toward the Archives and the Athanor](img/lore-firmament.svg)

## Summary

The game needs a setting that explains what the plans already decided, gives quests and Records something to be about, and stays out of the player's way. The proposal: the Library of Alexandria survived Caesar's fire in 48 BCE and made itself unburnable with a rule of copies. In this world the ancients were right, and Eratosthenes was right in the number and wrong in the shape: the Earth is a solid of 1002 flat faces, the *Timaeus* and Aristotle's spheres hold, and the Art works, so gold made from lead ended gold coin in the third century and trade has run on fixed tables of goods since. With nothing lost and no theory, the Art reached orbit by extending a firing table. The age of exploration happened in the sky: the last face of the Earth was charted in 1472 CE, the first person orbited in 1492, quintessence was found above the Moon's sphere in 1497, and in 1532 quintessence burned in a vessel of the Art threw a ship to the stars. Nothing else crosses between stars. Players are Foundings, crews thrown to the rim of that region of stars with a rover and seven recipes, who must prove the Art again on their own world, and whose climb inward leads toward the Archives and toward the Athanor: a red-gold glow at the centre of every sky, where the Records say the Great Work completes itself, which no one has reached.

The setting is built to fit the game, not the other way round. Every rule it explains is already in a plan; the lore changes none of them.

## The premise and why it is credible

The Library in our history was not destroyed by one fire. It declined over three centuries through purges (145 BCE), lost patronage, wars in the palace quarter and riots; ancient accounts of Caesar's fire disagree about whether it reached the Library at all. A credible divergence therefore needs an institution, not luck: the Rule of Copies turns one building under one king into a network under none, extending the real practice of copying the books of every ship in the harbour. The rest follows from documented things the Library had or could reach: Hipparchus's catalogue and the geared engine of the heavens (the Antikythera mechanism), Ctesibius's pumps, Bolos of Mendes's books on making gold, the Indo-Greek road to Taxila, and contact with Han China.

The world's physics is the ancients' (Open 2, decided): Eratosthenes's two gnomons straddle one fold and read it as a curve, Bolos's gold assays as gold, quintessence is where Aristotle put it. The credibility then rests on two things. The history is ours up to 48 BCE, with its people, works and dates checkable in the table at the end of [lore/history.md](../lore/history.md), and each later event follows from a cause the text names. And every consequence of the true Art is followed through: cheap gold ends gold coin, which is why trade is goods for goods; a faceted Earth would look round to two observers, which is why it took a road of gnomons to find the folds; tables without theory reach orbit, which is why it took until 1488. The Library annotates rather than discards, so the Art never becomes a science even though it works. That is the "less scientific path".

## The age of exploration

The voyages that in our history crossed oceans cross the sky here, with the same charters, companies and losses ([lore/history.md](../lore/history.md), New shores, and Fig. L3). The Earth had been fully charted by 1472 because nothing was lost; the next shore was up. 1488 the first object in orbit, 1492 the first person, 1497 the Moon and quintessence above its sphere, 1519 to 1522 five ships round the planets and one returns with eighteen crew (the numbers of our circumnavigation), 1532 the first throw to the stars. The Ledger is the chartered company of that age, the Furnace its shipwrights, the Readers its cartographers.

![Fig. L3. New shores](img/lore-spheres.svg)

## The Earth

The Earth is the Goldberg polyhedron GP(10,0): 1002 flat faces, 990 hexagons and 12 pentagons, each about 5,000 stadia (roughly 800 km) across ([lore/history.md](../lore/history.md), The faces). Down is square to the face, so a face is level and the Sun's noon height is constant across it. Adjacent faces differ in tilt by 5.4° to 7.6°, 6.9° on average (`node plans/img/lore.mjs` prints the range). That is what makes it credible as a sphere: Eratosthenes's two places, Alexandria and Syene, sit on neighbouring faces whose fold is 7.2°, a fiftieth of a circle, which is the figure he reported in our history, so his girth comes out the same. Only a gnomon at every milestone shows the steps, and the Library's Road Survey did that about 850 CE. The twelve pentagons are the Atlas's fixed points, each with a House. The Earth is never visited in the game; it is why the Firmament's solid worlds look familiar to the people in it.

Other many-faced solids considered: the 120-face disdyakis triacontahedron (folds of 15°, too coarse to pass for round), the snub dodecahedron (92 faces, chiral, coarser still), and a geodesic sphere of triangles (passes for round equally well, but triangles tile less like land than hexagons, and it has no twelve odd faces to build on).

![Fig. L2. The Earth](img/lore-earth.svg)

## Settled

- Every named thing in the world is a catalog entry in Landroid's format; species are recurring FAUNA entries and factions are NPC bases' names and wants (first draft; plan 49 relies on it).
- Item names are modern and each item has one alchemical symbol (plan 37). The lore keeps both: modern names are the in-world Common Names, symbols the Art's own hand.
- No magic in the rules: every recipe is deterministic and every rate a number (plan 37). The lore keeps it in the world: the Art is true and it is recipes; nothing depends on will, words or virtue.
- The Art works on Earth and in the Firmament (decided 2026-11-08).
- Quintessence, or aether, is required to travel between stars (decided 2026-11-08). The game rule it implies is Proposed 10.
- The Earth is a solid of many faces that can be taken for round (decided 2026-11-08); the solid chosen is in The Earth.
- The goal at the centre is the Athanor, and the spheres are geocentric (decided 2026-11-08).
- The Earth goes quiet: the home supply of quintessence ran out, the last throw from the Sun landed in W1760 and the Earth's lamp has not answered since W1790 (decided 2026-11-08).
- Names of people appear in repo documents only as document authors ([AGENTS.md](../AGENTS.md)). In-world characters are fiction and not covered by that rule; real historical people appear only before 48 BCE ([lore/style.md](../lore/style.md)).

## What the setting explains

| Game rule | Plan | In the world |
|---|---|---|
| Ground start: a rover, no hub | 22 | The throw carries a small ship only: a rover, three people and their hold. The Ledger lands Foundings on the rim. |
| Blocks known from the start | 56 | The Founder's Book, seven recipes every Founding carries. |
| Data from firsts, samples and Records | 56 | The Rule of Proof: nothing is built with until proven on the House's own matter. Firsts are provings, samples are specimens, Records are copies. |
| Data and known blocks per crew | 57 | A Founding's record is what the Readers copy. |
| Computer and Core tiers | 36, 50 | The Engine, descended from the geared engine of the heavens; each Mark adds rings. |
| Lead to Gold with Vitriol | 36 | Bolos of Mendes's recipe, worked since the second century BCE. |
| Isotope, Lattice, Culture by region | 49 | Quintessence, thickest on the rim (the Ledger); philosophers' sulfur from the Works (the Furnace); Spirit from the Archives (the Readers). |
| Depot, Works, Archive | 49 | The three powers' houses. |
| Fixed rates, goods for goods, standing | 33 | Gold coin failed when gold could be made; the Ledger's Tables write a rate once and never change it; standing is a crew's line in the Ledger. |
| NPC bases cannot be damaged | 49 | The Truce of the Houses. |
| Bodies are polyhedra; ranges on every edge | 10, 54 | Every world is a solid of the *Timaeus* or Archimedes. The Earth is a larger solid, 1002 faces, outside the game's range of 4 to 120; its folds are shallow enough to pass unseen, and the small worlds' sharp folds stand up as ranges. |
| Crossing a face's edge turns the heading | 55 | Crossing a fold turns the sky, at home as out there; down is square to the face. |
| Warp drive, and its fuel | 41, 13 | A throw-vessel a House builds for itself. Quintessence (the Isotope) is the only thing that carries a ship between stars, so a warp burns it by the lane (Proposed 10). |
| Home on the rim, the climb inward | 41 | Foundings land on the frontier; the Archives are at the core; the Athanor glows at the centre. |
| Threat drawn to ore, beams, growing bases | 40 | Smoke-eaters, drawn to the fumes of the Art. |
| Ruins, signals, nests | 10, 34 | Houses in no catalogue, whose Records describe the Athanor; lamps in a code nobody holds; smoke-eaters' gathering places. |
| Wreck and loaner | 40 | The Ledger lends a hull. |
| Landroid's whimsical names | 11, `sim/namer.ts` | Surveyors hold naming rights and are tired. |

## Foundations: the worldbuilding work

Seven pieces, in order. Each ends in something in the repo or the game, per the index's rule that a plan ends in something runnable or diffable.

1. **Canon (this plan's first round).** `lore/` with the premise, the Chronicle, the Art, the Firmament, the powers and the style guide; the noun table above; the four figures, generated by `plans/img/lore.mjs`. *Exit:* every row of the table has a home in a lore file, every contradiction with a plan is in Open below, and `node plans/img/lore.mjs` reproduces the figures.
2. **The name of the region.** Open 1, then one rename across `lore/`, this plan, the figures and the page.
3. **Word bags.** `lore/bags/` per culture of [lore/style.md](../lore/style.md): Reader, Furnace and Ledger personal names, House names, Depot factors, Record titles, and a `SOLID:` field for body entries from plan 10's table. The Namer reads them; Landroid's bags stay for sectors, bodies, FAUNA and FLORA. *Exit:* a seed generates a sector whose NPC base entry carries a `FACTION:` line and a House name from the bags, with no hand-written text.
4. **Factions in the sim.** Each NPC base kind gets its power's name in the catalog entry and trade sheet. Standing stays per crew per base (plan 33) until a job string needs a power's standing across bases (gap in plan 90). *Exit:* `trade-path.mjs` reads the faction line on all three kinds. *Built 2026-11-09:* `sim/npc.ts` names the Quiet Ledger on every Depot, the Cinnabar Furnace on every Works and the Readers on every Archive, names Archives by ordinal, and the entry carries `FACTION:` and `REGION:` in plan 49's order; the six placeholder factions are gone.
5. **Records as texts.** Each Record (plan 56) carries a title and one to three lines in the Chronicle voice, from a culled library in `lore/records.md`: 20 for wrecks, 20 for ruins, 20 for Archives, generated by a model from the style guide and culled by a person. The away log prints the text when the Record is read. *Exit:* a scripted climb reads one Record of each source and the log shows its text. Started 2026-11-22 (plan 71, workstream G): 20 texts, not yet sorted by source or culled by a person, in [lore/records.md](../lore/records.md); the log prints one when a base's Computer reads a Record.
6. **The reveal schedule.** Which evidence for the mysteries appears at which stage of plan 36, so the climb inward reads as a voyage toward the Athanor. Proposed below. *Exit:* each stage has at least one Record or entry that carries its beat.
7. **The page.** A setting block in the page's section 10 with the figures (this round, as a proposal), and a clause in the lede once the group takes the premise.

### The reveal schedule (proposed)

| Stage (plan 36) | Where | What the player meets |
|---|---|---|
| 1 Landfall | the landing face | The Founder's Book; the home Depot and the Ledger's Tables; the first provings. |
| 2 The planet | its other faces | The first ruin, behind a range: a House in no catalogue, its Records in symbols with no Common Names. |
| 3 Orbit | the planet's space and moon | A signal on the moon that repeats the crew's own first Catalogue entry back. |
| 4 The system | the home sector | Smoke-eater nests; the Works' blueprint chains and the Furnace's want of quintessence for its expeditions. |
| 5 The galaxy | other sectors | The Archives: the Record of W1690 that says what is in the Athanor, the two expeditions that did not come back, and the Ledger's charts toward the centre. |

## Open

1. **The name of the region of stars.** "The Reach" was rejected. Candidates, each in the setting's own vocabulary:
   - *The Firmament* (working name): the old word for the vault of the fixed stars; short, said aloud easily.
   - *The Eighth Sphere*: the sphere of the fixed stars in the cosmos of the spheres, the one past Saturn's; exact to the setting, longer to say.
   - *The New Shores*: the age of exploration's name for what it found; a frontier name, and the lore already uses it for the voyages of 1488 to 1532.
   - *The Empyrean*: the outermost heaven; grand, and it suggests the place at the centre more than the region round it.
   - *The Further Sea*: the sky as the ocean the voyages crossed; plain, and it matches the age of exploration framing.
2. ~~Whether the Art works on Earth.~~ Decided 2026-11-08: it does, everywhere.
3. Whether a body's solid should follow its type (cube for terran, tetrahedron for volcanic, icosahedron for ocean, octahedron for gas, dodecahedron for the quintessence-rich rim), as the *Timaeus* assigns them. Today plan 10 picks the solid from the seed by weight, independent of type.
4. The Isotope's name. "Isotope" is a 1913 word with no place in a world without atoms, and its symbol is already Quintessence 🜀 (plan 37).
5. The UI word "Data". In the world it is proofs.
6. Whether Landroid's whimsical bags stay as they are, now that the setting is not a joke.
7. Whether `lore/` is rendered on Pages with the plans. Today Pages serves `index.html`, `demos/` and `plans/` only, so the lore's links from the page go to GitHub.
8. Whether the Athanor is ever reached in the game, and what is there.
9. The present year, W1800 (1752 CE).
10. Warp fuel. Plan 41 takes a warp's fuel from plan 13's fuel, which is Carbon. The lore requires quintessence between stars.
11. ~~The goal at the centre.~~ Decided 2026-11-08: the Athanor, a furnace-glow at the centre visible from every sector.
12. ~~Geocentric or heliocentric spheres.~~ Decided 2026-11-08: geocentric, the Earth at the centre of nested spheres.
13. ~~What becomes of the Earth.~~ Decided 2026-11-08: the Earth goes quiet (Proposed 13).

## Proposed

1. The Firmament, unless the group prefers the Eighth Sphere's precision.
2. Decided.
3. Not yet. It would change plan 10's generator and every seed's bodies; worth a playtest of how often terran homes would be cubes. Keep it as a reserved idea.
4. Rename Isotope to Quintessence in the next catalog PR (plan 46, `game/sim/catalog.ts`, plans 37 and 49). Lattice and Culture stay.
5. Keep `DATA` on screen; it is short and clear. The lore calls it proofs.
6. Keep them, as Surveyors' names (the lore explains them). Add the culture bags for people, Houses and Records only.
7. Yes, once taken: `scripts/build-plans.mjs` gains `lore/` as a second source folder.
8. Not in v1. The galaxy level marks the centre with a `?` and nothing more; reaching it is a later chapter the group decides.
9. Keep W1800. The voyages of 1488 to 1532 are recent history to a crew landing then, the way the first circumnavigation was to the eighteenth century.
10. A warp burns the Isotope (quintessence) by the lane's length, and Carbon stays the fuel within a sector. The rate per lane unit is plan 41's to set, against the Depot's Isotope price in plan 49.
11. Decided.
12. Decided.
13. The Earth goes quiet. The quintessence above the Moon was thin to begin with (history, W1550), and the throw-yards used it up: the last throw from the Sun landed in W1760, and the Earth's lamp has not answered since W1790. Nobody in the Firmament knows whether the Earth is fine and out of fuel, or something else. The long throw home needs more quintessence than any House has gathered, so the Earth is a goal past the Athanor, not a sector. The alternatives: the Earth carries on as the distant capital and signals each year (no tension); the Earth is reachable as a far sector of 1002 faces, outside plan 10's 4 to 120 (a renderer and generator change); or the Earth is gone (closes the question the setting would rather keep).

## Kept from the first draft

1. **The spine is the catalog.** Every named thing is a catalog entry in Landroid's format. Lore is what the catalog implies, written down after the fact.
2. **Bulk text is generated and culled.** A model generates candidates from the style guide; a person culls. Nothing may be a proper noun from an owned setting.
3. **Endless Sky as a style reference** for how much a player needs about a faction to take its job (one paragraph). Nothing borrowed by name.
4. **Public-domain works for flavour,** listed in `lore/sources.md` with what was quoted.
5. **The group's own names stay:** Homecube, Tesseract-9, the ship Pico.

## Sources

The premise adds ancient sources to the first draft's survey. Ancient texts are public domain; translations carry their own copyright, so quotations come from translations published through 1930 or are made fresh.

| Work | Used for |
|---|---|
| Plato, *Timaeus* | The elements as solids; the worlds. |
| Aristotle, *On the Heavens* | Quintessence above the Moon's sphere. |
| Pappus, *Collection*, Book V | Archimedes's thirteen semi-regular solids. |
| Cleomedes, *On the Circular Motions of the Heavenly Bodies* | Eratosthenes's measurement, here a fold. |
| Callimachus, *Pinakes* (fragments); Ptolemy, *Almagest* (preserves Hipparchus's catalogue) | The Catalogue's ancestry: a name, then fields. |
| Vitruvius, *De architectura* | The aeolipile; Ctesibius's machines. |
| Pseudo-Democritus (Bolos of Mendes), *Physika kai Mystika* | Making gold, silver and purple. |
| The Leiden and Stockholm papyri (Greco-Egyptian, c. 300 CE) | The Theban recipe books. |
| Galen; Seneca quoting Livy; Plutarch; Cassius Dio | The ships' books; the fire of 48 BCE and its 40,000 scrolls. |
| Pliny, *Natural History* | Pergamon and parchment. |
| Ge Hong, *Baopuzi* (4th c. CE) | The elixir masters of the Daqin House. |
| Antonio Pigafetta's account of the 1519 to 1522 voyage | The voyage round the spheres: five ships out, one back with eighteen. |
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

- Plans 10, 36, 40, 41, 49, 54, 55, 56 and 57: the rules the setting explains.
- Plan 34 for jobs and Records' strings; plan 15 for the away log's voice.

## Exit test

- `lore/` committed with the premise, history, the Art, the Firmament, the powers, `lore/style.md` and the figures (foundations step 1, this round).
- `lore/bags/` committed and read by the Namer: a sector generated from a seed whose NPC base entry reads as lore without hand-written text (step 3).
- `lore/records.md` with 60 culled Records, one read in a scripted climb (step 5).
- `lore/sources.md` listing every outside source quoted and its licence.
