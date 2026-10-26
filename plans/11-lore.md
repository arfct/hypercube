# Lore

## Summary

The game needs names and a backdrop: species, places, factions, the things quests are about. Writing a setting from nothing is slow and the result is nobody's; borrowing one that players already know is fast but most known settings are owned. This plan surveys what can be used safely as an anchor and proposes the answer: real astronomy plus Landroid's generated catalog as the spine (both free to use), with one open-licensed setting as a style reference, not a source of names. Escape Velocity's setting is not a candidate: its rights are fragmented and unlicensed; its mechanics are used as ideas in plans 34 and 33.

This plan does not write any lore. It decides where lore may come from and what the first document of it is.

## What "safe" means here

- **Public domain**: copyright expired or waived. Usable for anything, no attribution owed (attribution is still given).
- **Open licence**: CC-BY, CC-BY-SA, CC0, GPL for code. Usable with the licence's conditions. ShareAlike means derived lore text carries the same licence, which is fine for a repo that is already open but binds the lore files.
- **Fan policy**: a rights holder's statement that fans may make non-commercial things. Not a licence; usually excludes games sold or distributed widely, and can be withdrawn.
- **Unclear**: the holder is defunct or the rights are fragmented. Not usable until cleared.

The game may be given away, so "non-commercial" policies are a gray area, labeled gray below. Nothing here was checked by a lawyer; it is a reading of the licences and policies as published.

## Candidates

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

## Proposed

1. **The spine is the catalog.** Every named thing in the world is a catalog entry in Landroid's format: a star with a class and a catalog-style designation, a planet with TYPE, ATMO, FAUNA, FLORA and a JOB line, a base with a name from the same bags. Species and factions are catalog entries too: a FAUNA entry that recurs across sectors with the same name is a species; an NPC base's name and what it wants is a faction. Lore is what the catalog implies, written down after the fact.
2. **One lore document, generated with help.** A `lore/` folder with a style guide (the catalog voice, uppercase keys, dry) and word bags for the Namer. A model generates candidate entries in bulk from the style guide; a person culls. Same approach as the quest library (plan 34). Nothing in the bags may be a proper noun from an owned setting.
3. **Endless Sky as the style reference.** Read its species and government write-ups for shape (how much a player needs to know about a faction to take its quest: one paragraph). Borrow nothing by name.
4. **Public-domain fiction for flavour.** Names of ships, modules and exotics may quote pre-1929 works where the phrase is good. A list of what was quoted is kept in `lore/sources.md`.
5. **The group's own names stay.** "Homecube", "Tesseract-9", the ship "Pico" from the page are the first entries.

## Public-domain fiction worth considering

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

## Open

1. Whether species exist at all, or only FAUNA that is never met. The page's threat is "something" in the dark (plan 40).
2. Whether factions are per world (from the seed) or shared across worlds (a fixed cast).
3. Whether lore files are CC-BY-SA (if anything is taken from Endless Sky beyond shape) or the repo's own terms.

## Depends on

- Plan 10 for what a sector generates.
- Plan 34 for quest offerers and strings.
- Plan 15 for the away log's voice.

## Exit test

- `lore/style.md` and `lore/bags/` committed, with a generated-and-culled first set: 20 system name parts, 12 FAUNA, 12 FLORA, 8 base names, 4 faction entries of one paragraph each.
- A sector generated from a seed whose catalog reads as lore without any hand-written text.
- `lore/sources.md` listing every outside source quoted and its licence.
