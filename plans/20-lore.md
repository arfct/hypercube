# Lore

## Summary

The game needs names and a backdrop: species, places, factions, the things quests are about. Writing a setting from nothing is slow and the result is nobody's; borrowing one that players already know is fast but most known settings are owned. This plan surveys what can be used safely as an anchor and proposes the answer: real astronomy plus Landroid's generated catalog as the spine (both free to use), with one open-licensed setting as a style reference, not a source of names. Escape Velocity is evaluated on its own in [20a-escape-velocity-as-anchor.md](20a-escape-velocity-as-anchor.md) and is not usable as found.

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
| Pre-1929 fiction: Wells, Verne, Burroughs' Barsoom, early Flash Gordon strips (partly), Lovecraft (mostly) | Public domain in the US; check per work | Yes | Usable for flavour and names of things, not as the setting. Barsoom's tone is wrong for this game. |
| Endless Sky (2015, open-source EV successor): the Hai, Quarg, Korath, Remnant, the human Republic and Free Worlds | Code GPL-3+, data and art CC-BY-SA 3.0/4.0 | Among EV players, yes; widely, no | Usable under ShareAlike. The closest living relative of EV's lore and legally clean. Its names would make this game read as an Endless Sky mod. **Style reference, not source.** |
| Naev (open-source, EV-inspired) | Licence file says code and data are under mixed terms; not read in full | Niche | Unverified; not pursued. |
| Orion's Arm | CC-BY-NC-SA | Niche | NC. Gray for a free game; not pursued. |
| Traveller (Mongoose) | Copyrighted; a 2024 Fair Use Policy for fan material | Yes, among RPG players | Fan policy, not a licence; excludes a distributed game. Not usable. |
| Stars Without Number | Rules under OGL in the free edition; the setting is the publisher's | Among OSR players | Rules only. Not a lore source. |
| Open Lore (CC0 multiverse on GitHub) | CC0 | No | Usable; too small and unknown to anchor anything. |
| Escape Velocity (1996), Override, Nova | Unclear; see 20a | Yes, to the group | Not usable as found. |

## Proposed

1. **The spine is the catalog.** Every named thing in the world is a catalog entry in Landroid's format: a star with a class and a catalog-style designation, a planet with TYPE, ATMO, FAUNA, FLORA and a JOB line, a base with a name from the same bags. Species and factions are catalog entries too: a FAUNA entry that recurs across sectors with the same name is a species; an NPC base's name and what it wants is a faction. Lore is what the catalog implies, written down after the fact.
2. **One lore document, generated with help.** A `lore/` folder with a style guide (the catalog voice, uppercase keys, dry) and word bags for the Namer. A model generates candidate entries in bulk from the style guide; a person culls. Same approach as the quest library (plan 15). Nothing in the bags may be a proper noun from an owned setting.
3. **Endless Sky as the style reference.** Read its species and government write-ups for shape (how much a player needs to know about a faction to take its quest: one paragraph). Borrow nothing by name.
4. **Public-domain fiction for flavour.** Names of ships, modules and exotics may quote pre-1929 works where the phrase is good. A list of what was quoted is kept in `lore/sources.md`.
5. **The group's own names stay.** "Homecube", "Tesseract-9", the ship "Pico" from the page are the first entries.

## Open

1. Whether species exist at all, or only FAUNA that is never met. The page's threat is "something" in the dark (plan 09).
2. Whether factions are per world (from the seed) or shared across worlds (a fixed cast).
3. Whether lore files are CC-BY-SA (if anything is taken from Endless Sky beyond shape) or the repo's own terms.
4. Whether to ask the Escape Velocity rights holders (20a names who that might be) for a licence to names only.

## Depends on

- Plan 03 for what a sector generates.
- Plan 15 for quest offerers and strings.
- Plan 10 for the away log's voice.

## Exit test

- `lore/style.md` and `lore/bags/` committed, with a generated-and-culled first set: 20 system name parts, 12 FAUNA, 12 FLORA, 8 base names, 4 faction entries of one paragraph each.
- A sector generated from a seed whose catalog reads as lore without any hand-written text.
- `lore/sources.md` listing every outside source quoted and its licence.
