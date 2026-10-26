# exo*space — Research Companion

### All the research behind the design: Dan Sandler's four game-idea documents and the Landroid source code, source by source

**Companion to:** the exo\*space synthesis document (`Spacecube-Basecamp-synthesis.md`) and the exo\*space web page (web artifact slug: `spacecube-basecamp`).

**Scope note:** This file is built only from the sources listed in §11. Where a source is silent on a point — a date, an author, a number — this file says so rather than filling the gap. Short direct quotations are reproduced verbatim from the exported document text and are attributed to the document they came from. Code claims are verified against the vendored files in `~/workspace/spacecube-basecamp/landroid/`.

---

## Contents

1. Purpose and how this file relates to the synthesis and the web page
2. The research questions this project started from
3. Source-by-source research notes: Dan's four documents
4. The lineage: Spacecube Ho! → Stardle → dans' galaxy → exo\*planets
5. Landroid deep-dive
6. Synthesis mapping: every exo\*space element traced to its source
7. Decision log
8. What was cut and why
9. Open questions / feature agenda
10. Build plan recap
11. Bibliography and further reading
12. Appendix: glossary

---

## 1. Purpose and how this file relates to the synthesis and the web page

This file is the **research layer**. It exists so that anyone — Dan included — can check every design claim in exo\*space back to the document or the code it came from.

There are three artefacts, and they do different jobs:

| Artefact | Job | Relationship to this file |
|---|---|---|
| **This research companion** (`exo-space-research.md`) | Record what the sources actually say: inventories, quotations, constants, open problems, and the trace from source to design. Comprehensive; completeness over brevity. | The evidence base. |
| **The synthesis document** (`~/workspace/your_files/spacecube-basecamp/Spacecube-Basecamp-synthesis.md`) | State the resulting game design — exo\*space as a playable proposal: the daily loop, the systems, the seasons, the build plan, and the open questions for Dan. | The design that this research supports. §6 of this file maps each synthesis element back to its source. |
| **The web page** (artifact slug `spacecube-basecamp`) | Present the same design in shareable HTML, in Landroid's visual language, with imagery. | A presentation of the synthesis, not a separate source. Where the page and this file differ in detail, the synthesis document and the primary sources govern. |

Reading order, if you are new to the project: start with §2 for the question, §3–§4 for what Dan wrote and how it evolved, §5 for the code that already exists, then §6 for how the synthesis was assembled.

A note on provenance: the four Google Docs were exported as plain text to `~/workspace/spacecube-basecamp/sources/`. The exports preserve the documents' body text and, for exo\*planets and the post-its, their comment threads (marked `[a]`, `[b]`, etc. in the exports). Formatting, doodles, and images referenced in the text do not survive the export; where a document refers to an image (for example the post-its' promise of "a stupid doodle" for a suggested game, and a "Reference image" under the IKEA trolley problem), this file notes the reference but cannot reproduce the image — the source export is silent on its content.


---

## 2. The research questions this project started from

The project did not start from the four documents. It started from a meta-idea supplied by Nicholas, in his own words:

> "here is my project meta-idea: our little group loves basebuilding. is it possible to make a thing that we can basebuild?"
>
> "what I would do is a lunatic fringe / escape velocity esque server — 2d space engineers, a little"

Three research questions follow from that brief, and they organise everything after this section:

1. **Is there a basebuilding game hiding in Dan's drafts?** Dan's documents are about ships, fleets, planets, and empires. None of them centres basebuilding (see §3, source by source). The question is whether the systems in the drafts — resource stockpiles, structures in slots, daily turns — can be re-centred on a single built place without inventing a new game from nothing.
2. **Can the daily-turn form survive the re-centring?** Every draft in the lineage converges on the same rhythm: one turn per day, checked over morning coffee, then forgotten (see §3.2, §3.4, §4). The question is whether basebuilding — normally a real-time, hands-on genre — works at one decision per day.
3. **Does any of this already exist as code?** Yes, in part. Dan's Android 14/15 spaceship easter egg, **Landroid**, is cited inside Stardle itself as the origin of the daily-reset idea, and its source implements seeded universe generation, a physics simulator, procedural naming, and an autopilot (see §5). The question is which parts of that code are load-bearing for a daily-turn multiplayer design, and which are specific to a real-time, single-player flyer.

Two follow-up decisions were also posed as research inputs during the work, and both are recorded in the decision log (§7):

- the name should lean into Dan's **exo** naming (settled as **exo\*space**, 2026-10-25); and
- the design should plan for **many bases**, with collaboration on a base as the common case (revised 2026-10-25).

---

## 3. Source-by-source research notes: Dan's four documents

The four documents, in the order this section treats them:

| # | Document | Export file | Google Doc |
|---|---|---|---|
| 3.1 | Spacecube Ho! | `spacecube-ho.txt` (833 bytes) | https://docs.google.com/document/d/1TYbpZTrnk4IjLO9EZceCsybeXhj5LtgmlvTyIzUoWVE/edit |
| 3.2 | Stardle ☄ | `stardle.txt` (5,720 bytes) | https://docs.google.com/document/d/1PRHy-AAxl6Ta1XvF5OKombRL3wkz9rHD9C5LyAPraFQ/edit |
| 3.3 | game idea post-its | `game-idea-postits.txt` (8,155 bytes) | https://docs.google.com/document/d/1v8lkuRKuEQicAm5uDBa14Q3at-dNFbfLEUUNYT9jERw/edit |
| 3.4 | exo\*planets | `exoplanets.txt` (4,537 bytes) | https://docs.google.com/document/d/1rh4j1nz06kwKwIDqwlPEy59CDo8FJyu1r7FGiVenVZc/edit |

Authorship: the synthesis attributes all four to Dan Sandler. Internal signals support this for the post-its — its header reads "(if you suggest a game I will supply a stupid doodle for it. —dsandler)" and a comment in the export is signed "Dan Sandler reacted with 👍 at 03/25/2025, 3:13 AM UTC" — and for the lineage as a whole, since the post-its describe Stardle and Spacecube Ho! as "older versions of this idea" under the heading "dans' galaxy". The exports carry no bylines or creation dates for Spacecube Ho!, Stardle, or exo\*planets themselves; where this file needs a date signal, it uses only the signals inside the text, and says so.


### 3.1 Spacecube Ho!

**What it is.** The shortest document in the set — a single page of pitch and bullet points. Its tagline and framing, verbatim:

> "Like Minecraft for Dave's Galaxy"
>
> "(Maybe more Escape Velocity esque than DG actually, depending on whether you have one ship or fleets.)"
>
> "Probably should be on Android not PC or Web"

**Date/version signals.** None inside the export: no date, no version marker, no comments. Its position as the earliest draft is established by the post-its (§3.3), which list it as an "older version" of dans' galaxy, alongside Stardle.

**Complete system inventory** (everything the document proposes):

- Build (craft) a ship out of resources — the document notes "shades of FTL here".
- Fly to new worlds; conquer them.
- Harvest resources from worlds.
- Trade with other players and NPCs.
- Explore new planets and strange regions of space.
- Combat: "Probably turn-and-roll-based, not action", in two forms — ship-to-ship and ship-to-world.

**The fleet question — the document's one open problem, stated by the document itself:**

> "Fleets — More than one ship takes the game more in the direction of DG, but allows you to generate more resources, create macro-structures (Downside: less of the lonely-explorer vibe that makes Minecraft so engaging)."
>
> "Fleets would probably need programmable exploration rules to reduce the tedium of running a large empire."

So the document poses a binary — one ship (lonely explorer) or fleets (empire, with programmable rules as the proposed mitigation for tedium) — and resolves neither side. This is the earliest appearance of the sprawl problem that every later document, and then the synthesis, keeps returning to.

**What the document does not contain.** No turn structure, no timing, no resources named, no planet or ship statistics, no map model, no interface discussion, and no mention of basebuilding as such: building appears only as crafting a *ship*, and "macro-structures" appear only as a consequence of fleets. The source is silent on bases, stations, and shared construction.


### 3.2 Stardle ☄

**What it is.** Subtitled, verbatim: "A shared game of space exploration played one turn per day". Stardle is where the lineage acquires its defining rhythm and its design philosophy. It opens with the Wordle analogy and — importantly for §5 — with the Android easter egg:

> "I love Wordle. I like sitting down with it over coffee in the morning, puzzling out my moves, and then looking forward to what's there tomorrow. This is why the Android 14/15 easter egg resets daily: creating anticipation for each day's discovery."

It then reaches back to an earlier daily-turn game:

> "Back in the 201x's a friend of (Travis? Adam Haberlach? someone) created 'Dave's Galaxy', a daily-turn multiplayer 4x game. It was like Spaceward Ho! but with a crude web UI and API access. It ruled. So I kind of want to revisit that concept."

The attribution of Dave's Galaxy's creator is left uncertain by the document itself — "(Travis? Adam Haberlach? someone)" — and this file does not resolve it; the source is silent beyond that parenthesis.

**The Spaceward Ho! design rule.** Stardle's "Considerations" section retells the making of Spaceward Ho! as a lesson in subtraction. The key passage, verbatim:

> "Every time a feature would threaten to sneak in that would make the game more complicated (Complexity good; complication bad), I would insist that the game be made less complicated in some other way to compensate."

The document attributes this push to Joe Williams of Delta Tao ("Joe Williams pushed Delta Tao's space game the other way"), and pairs it with a preference for games that are "small enough to understand quickly (and if there was complexity, it revealed itself slowly and satisfyingly)", citing *Gnorps* [sic — the document spells it "Gnorps"] as an example: "it seems almost too dumb to be a game at first".

**Complete system inventory:**

*The universe*

- Void space is divided into **sectors**. "A sector's contents are randomly generated by the first ship to enter the sector." An alternative is floated in the same breath: "Or could we do this like Slipways: you go to (x,y) and you have a scan radius of r?"
- A **star system** contains planets, all considered local: "travel between them is instantaneous and not modeled."
- A system has its own stats that modify play: **Speed** (boost/drag for passing ships) and **Defense** (harder to assault). The document lists these under "Systems" as system-level modifiers.

*Planets*

- **Minerals** — "exhaustible, like SWH's 'Metal'; decrease as 1-smoothstep".
- **Atmosphere** — "permanent, influences colony size which increases with smoothstep, and then probably decays long-term based on something or other". Immediately second-guessed: "Oh wait maybe the atmosphere is exhaustible, if you fuck it up with buildings."
- Open resource question, verbatim: "Do we want to make a few different types of resources? Not 100, but, like, a half dozen. H, C, O, Al, Au, Ag, Ti, Pt, W, Ar, U?"

*Buildings* — one building per planet:

- **Factory** — "(commercial) generates $ automatically"
- **Shipyard** — "(industrial) generates Ships on demand"
- **Capital** — "(residential) something"

*Ships* — five size classes:

| Class | Role as written |
|---|---|
| XS | scout [required for scanning] |
| S | light fighter / miner [required for extracting resources] |
| M | frigate |
| L | corvette / light colony [colonization] / hauler [how does this work with mining?] |
| XL | battlecruiser / generation ship [colonization] |

- Per-ship randomly rolled stats, within ranges per size class: **trade, atk, def, spd**, and a hidden stat, **luck**.
- Temporary attributes: **fuel, hull, crew**.
- Weapon types — flagged by the document itself as doubtful: "[maybe too much. does range matter if we're not modeling distance inside a system?]" — **energy** (low damage, high range, high rate of fire), **PDC** (low damage, low range, high rate of fire), **railgun** (high damage, high range, low rate of fire).

*Turns*

- "At noon GMT (???), all pending orders from all players are executed in a single global 'turn'. Afterward, everyone can check in, see what happened, and plan their next moves."
- Duration model: "all operations have a duration, and we're going to simulate some amount of time during the 'turn' that allows meaningful gameplay to ensue."
- Enqueued logic — the document's proposed answer to fleet tedium, carried over from Spacecube Ho!: "What would be interesting is if you were able to enqueue some small amount of logic in your orders: 'travel along this vector until you see something', 'attack any ship that enters the system', etc. This would allow turns to run longer and more could happen in a day."

*Interface*

- The section is deliberately evasive: "Is there even a UI? No. Well, maybe. It's classified."
- Two options are then given: (1) "Interactive point-and-click in the map to assign units destinations, build structures, etc. Basic Ho-UI."; (2) "API. I think the way this works is that you can POST an order: a data structure that represents all the instructions you want to happen in a turn. You can revise it at any point during the day, but when the turn runs, the order is locked and executed simultaneously with everyone else's turns."

*The map*

- "There is no global view. You have a map of the systems you've discovered/encountered. If you don't have a ship in a system anymore, that information gets old; you don't know if that system's been built up, or what." Fog of war plus *staleness*: known information decays in reliability once you leave.

**Open problems the document itself flags:**

- Sector generation vs. Slipways-style scan radius (unresolved either/or).
- One resource vs. roughly a half-dozen element types (unresolved).
- Atmosphere: permanent or exhaustible-by-buildings (both positions appear, neither chosen).
- How hauling works with mining for the L class (parenthetical question, unanswered).
- Whether weapon types/range matter at all without intra-system distance (author's own doubt).
- Turn time: "noon GMT (???)" — the question marks are in the document.
- Interface: point-and-click vs. API orders (both kept open).
- The parenthetical uncertainty over who created Dave's Galaxy (above).

**References list.** Stardle ends with a references section, reproduced in full as further reading in §11.3. In summary: computer/video games "Obviously" — Spaceward Ho!, Dave's Galaxy, Nexus 5X, Wordle; "But also" — Lunatic Fringe / Escape Velocity, No Man's Sky (frigates), Gnorp Apologue / Sixty Four / "highly abstract weird things", Starcom: Unknown Space, and ancient 4X games Stars! and VGA Planets; and a board-game list introduced as "mostly just a list of short, abstract space games I kind of want to look into".

Note for §2: Nicholas's brief names "lunatic fringe / escape velocity" — both appear, as a single combined entry, in Stardle's own references. The synthesis did not import them from outside the lineage.


### 3.3 game idea post-its

**What it is.** A parking-lot document: a set of short game pitches ("no idea too dumb, no idea too smart"), each with inspirations and, for two of them, long comment threads, followed by a section headed "Assorted vibes" — "(Not an idea itself, just a parking lot for thoughts and mechanics we like and don't)". Its importance to this project is double: it contains the **dans' galaxy** entry that explicitly orders the lineage, and the "Assorted vibes" section states the house rules that the synthesis treated as constraints.

The pitches, for the record: *tanks for nothing* (network-multiplayer tanks on a large 2D map; inspirations: bolo, xtank, Herzog Zwei?); *couch pillow fight* (couch-multiplayer side-view brawler; towerfall, smash, baribariball, waldorf's 2p); *party foul* (deck/bag building after *party house*); *dans' galaxy* (treated below); *ikea trolley problem* (non-holonomic IKEA flatbed carts; inspirations: wilmot's warehouse, QWOP, Andromeda Delivery Service — with a 2025 update noting "the PEAK people basically made this shit! Crashout Crew on Steam", and the document's longest comment thread); *cape suzette* (2D air pirates, with a link to a separate design document and the note that what is there "would need to be simplified a lot"); *consolation prize* (a 2D belt-scrolling beat-'em-up about hunting for a just-launched game machine; river city ransom, streets of rage, scott pilgrim).

**The dans' galaxy entry — complete, verbatim:**

> "pitch: play-by-mail style space conquest. wake up, have some coffee, plan your fleets."
>
> "inspirations: spaceward ho, Dave's Galaxy"
>
> "older versions of this idea: Stardle ☄ (kind of complex) and also Spacecube Ho!"
>
> "2025 insights: simplify, simplify, simplify. Stardle above is way too complicated. can we reduce the number of systems by an order of magnitude? what's the smallest thing that could possibly work?"
>
> "2025 updated draft: exo\*planets"

This is the only place in the four documents where the lineage is stated as a lineage, and the only place with explicit 2025 dating for this line of work. It is also the source of the project's governing instruction: *simplify, simplify, simplify* — with two test questions attached: can the number of systems be reduced "by an order of magnitude", and "what's the smallest thing that could possibly work?"


**The "Assorted vibes" house rules — verbatim, because the synthesis treats them as design law:**

- On balance: "Multiplayer is fun, balancing is hard. What sorts of ideas can thrive on an intentional 'spiky' or uneven tuning/balance?" — with the example "Risk of Rain: break the game before it breaks you".
- Nintendo lessons: "get the player movement and controls right first; if it's fun to simply exist in the game world you're on a good track. Introduce a mechanic, riff on it, then build to an expectation of mastery." TowerFall is given as the example of a game that became something different once the basic tech existed — followed by the working rule: "Optimize our own dev time for working toys that we can play with."
- Sessions: "Sessions. A time boxed game with a beginning, middle and end that you can experience as a complete unit."
- No homework — in full:

> "No homework. Grinding and persistence create homework when it means friends can no longer play together. High skill ceilings do the same. Party games are quick to learn but also have catch-up mechanics. Co-op is another cheat to achieve this; allow large backpacks to carry inexperienced players."

- "That doesn't scale" is a compliment. (Standing alone as its own line; a comment thread hangs off it, including the joke spin-off "SRE: The Game" and a tower-defense-about-infrastructure reply answered with "I think that's factorio".)
- Designing with simple/traditional/common components (playing cards) is listed as a liked approach.
- A tools list follows: love2d.org, cursor.com, aseprite.org — each with a one-line endorsement in the document. A linked video (a YouTube URL, reproduced in §11) appears in the vibes section without a caption in the export; the export is silent on what it contains.

**Date/version signals.** The 2025 insights and the "2025 updated draft" pointer in dans' galaxy; the "update 2025" in ikea trolley problem; a comment reaction timestamped 03/25/2025. The export carries no earlier dates, so no chronology inside the post-its beyond "2025" can be established from the source.

**What the post-its do not contain.** No systems for dans' galaxy itself — by design: the entry is a pitch plus a pointer to exo\*planets as the current draft. Any mechanic attributed to "the post-its version" beyond the pitch line, the inspirations, and the vibes would be an invention; the document is a signpost, not a spec.


### 3.4 exo*planets

**What it is.** The current draft of the lineage, per the post-its. The export has two tabs and a comment thread. The document gives its own former name and abstract:

> "exo✳planets — (fka dans’ galaxy 2: back to that good shit)"
>
> "abstract — This is a daily-turn game, something to add to your coffee routine alongside Wordle."
>
> "It is heavily inspired by Dave's Galaxy at the macro level and Spaceward Ho! at the systems level."

(The title glyph in the export is ✳; Dan's naming elsewhere — and the name Nicholas leaned into — uses the asterisk form, exo\*planets. This file uses exo\*planets except in direct quotation.)

**The human play loop, verbatim:**

> "1. put on coffee, check the results of last night's turn
> 2. make choices: build buildings/ships, launch ships, adjust mining rates, decide whether you're going to war
> 3. submit plans to the server
> 4. goto 1"

The comment thread states the same loop in prose (see below): "you look at last night's turn, see how your fleets and planets did, issue a set of orders, and then don't think about it the rest of the day."

**Complete system inventory (Tab 1 — "systems"):**

*Planets* — stats that affect production:

- **RICHNESS (0–15)**: affects METAL yield from MINES.
- **HABITABILITY (0–15)**: affects CASH yield from SETTLEMENTS.
- A placeholder for future stats, as written: "[ARBITRARY FUTURE IV 0–15 that affects some thing]".
- Planets have **SLOTS** in which STRUCTURES can be created, using CASH, as a PLAYER ACTION.

*Structures* — built on planets; cost MONEY; have ACTIONS that may require POPULATION or CASH or METAL:

- **MINES**: continuously produce METAL (affected by the planet's RICHNESS).
- **SETTLEMENTS**: continuously produce CASH (affected by HABITABILITY — with the document's own aside: "or do they produce POPULATION?").
- **SHIPYARDS**: can be directed to produce SHIPS (using METAL + CASH).

*Ships:*

- A **SPEED** that dictates movement along **SPACELANES** between planets — "(it would be cooler to simulate accel/decel burns but let's KISS for now)".
- **HP** (hull points) for combat; **ATK**.
- May carry **COLONISTS**; colonists are consumed on arrival at a planet and deposited as POPULATION — followed immediately by "(TBD: how does this work with settlements)".

*Turn phase breakdown* — all player orders executed simultaneously, in this order:

1. **Production phase** — generate METAL ("player has a single global amount of metal. keep it simple."); generate CASH (also a single global amount); generate POPULATION ("somehow, TBD").
2. **Construction phase** — all SHIPS or STRUCTURES under construction advance.
3. **Flight phase** — all SHIPS along a SPACELANE move toward their destination at a speed determined by ship stats.
4. **Combat phase** — all SHIPS attack HOSTILE SHIPS and then a HOSTILE PLANET, in that order — followed by "(how do you select what you're HOSTILE to?)".
5. **Colonization phase** — SHIPS with COLONISTS in orbit around an UNINHABITED or DECIMATED planet can take ownership of it.


**Things to build (Tab 1 — "things to build"):** a *game server* (hold all game state; run turns; accept orders); a *site* (show current map — "maybe? maybe this is secret?"; register players, "probably some dumb 'we'll send an api token to your email' thing"); *frontends* (get game state for a player; let the player enter orders; show the map as you can see it); and *wire protocols (json blobs)* — orders, and player-visible game state.

**Tab 2 — "IDEAS", complete:**

> "draw more on games I love.
> * trash should be a thing. battles leave space trash and you can harvest mats from it
> * lots more mats. different planets have different things. encourage exploration for more than just increasing military or tax base."

Two ideas only: **salvage** (battle trash as a harvestable resource) and **material diversity** as an exploration motive beyond military/tax growth. Both are recorded here because both matter to the synthesis mapping in §6 — one was adopted, one was deferred.

**The comment thread — what it settles and what it leaves open.** The export's comments [a]–[f] form a short exchange:

- [a] asks what kind of turn-based this is: player "end turn", time tick, or roguelike "world moves when you do".
- [b] answers: "yeah that is deeply unclear. this is meant to be a daily-turn game, like a game-by-mail or BBS door" — and gives the coffee-routine description quoted above. The same comment makes the project's central architectural claim:

> "in my mind the most important thing that we need to build centrally is the game simulator and wire-format data structures (json schemas probably). then everyone can write their own frontends in whatever they want: rust TUI, KMP mobile/desktop app, NES…?"

- [c] is "ohhhhh".
- [d] asks: "is play-by-activitypub a great or awful idea?"
- [e] answers that transport was deliberately unspecified ("I haven't said anything about the transport, and assumed it would just be some REST endpoint"), does not claim ActivityPub adds anything, and floats one concrete use: "you could definitely have a bot that posts the day's updates, at least, the public parts; presumably there is some fog of war / radio range here".
- [f] replies on ActivityPub's nature — "It's pub/subby with mentions and links and attachments and such" — and wonders what genres its constraints would spawn, by analogy with play-by-email.

The commenters are not named in the export beyond the footnote letters; the source is silent on who wrote [a], [c], [d], and [f], and this file does not attribute them.

**Open problems the document itself flags (collected):**

- Population: how it is generated ("somehow, TBD"); how colonist-deposited population interacts with settlements ("TBD: how does this work with settlements"); whether settlements produce CASH or POPULATION.
- Hostility: "(how do you select what you're HOSTILE to?)"
- Map visibility: whether the site shows a map at all ("maybe? maybe this is secret?").
- Transport: REST assumed, ActivityPub proposed and left undecided.
- Movement model: spacelanes with a SPEED stat, with simulated accel/decel burns explicitly deferred under "let's KISS for now".

**What exo\*planets removed, relative to Stardle** (detailed in §4): five ship classes became ships with SPEED/HP/ATK; the element list became two global stockpiles (METAL, CASH); per-planet minerals and atmosphere became two 0–15 stats; three weapon types disappeared entirely. What it did *not* remove is empire structure: planets are still owned, colonised, and administered — which is precisely the part Nicholas's brief (§2) takes aim at.


---

## 4. The lineage: Spacecube Ho! → Stardle → dans' galaxy (post-its) → exo*planets

The ordering is not this file's inference; it is stated in the post-its: dans' galaxy lists "older versions of this idea: Stardle ☄ (kind of complex) and also Spacecube Ho!", and names exo\*planets its "2025 updated draft". Spacecube Ho! and Stardle are listed in that order there; which of the two was written first is not established beyond that listing, and both predate the 2025 revision note.

| Dimension | Spacecube Ho! | Stardle ☄ | dans' galaxy (post-its entry) | exo\*planets |
|---|---|---|---|---|
| **Form** | Pitch + bullets, one page | Full design exploration | A pitch line + redirection | Systems spec, two tabs + comments |
| **Turn rhythm** | Not specified | One turn per day; global turn at "noon GMT (???)" | "play-by-mail style"; "wake up, have some coffee, plan your fleets" | Daily turn; coffee routine, "goto 1" loop |
| **Core fantasy** | Minecraft for Dave's Galaxy; Escape Velocity depending on ship count | Wordle-over-coffee space exploration | Space conquest, play-by-mail | Dave's Galaxy at macro level, Spaceward Ho! at systems level |
| **Ships** | One ship or fleets — unresolved | 5 size classes (XS–XL), rolled stats incl. hidden luck, 3 weapon types | Fleets, in the pitch line only | Ships with SPEED, HP, ATK, optional colonists; no classes, no weapons list |
| **Planets** | Worlds to fly to, conquer, harvest | Minerals (exhaustible, 1-smoothstep), atmosphere, system Speed/Defense modifiers | Not specified | RICHNESS 0–15, HABITABILITY 0–15, structure slots |
| **Buildings** | Craft a ship; "macro-structures" via fleets | One per planet: Factory, Shipyard, Capital | Not specified | In slots, for CASH: MINES, SETTLEMENTS, SHIPYARDS |
| **Resources** | Unnamed "resources" | Minerals; maybe ~6 element types (H, C, O, Al, Au, Ag, Ti, Pt, W, Ar, U listed as candidates) | Not specified | Two global stockpiles: METAL, CASH — "keep it simple" — plus POPULATION (TBD) |
| **Combat** | Turn-and-roll; ship-to-ship, ship-to-world | Stats and weapons defined; resolution not specified | Not specified | Combat phase: ships attack hostile ships, then a hostile planet |
| **Map / knowledge** | Exploration of "strange regions" | No global view; discovered-systems map; intel goes stale | Not specified | Map display itself questioned ("maybe this is secret?") |
| **Interface** | "Probably Android not PC or Web" | Point-and-click *or* API POSTed orders | Not specified | Server + site + fungible frontends over JSON blobs — simulator and wire format are the central build |
| **Generation** | Not specified | Sector contents generated by the first ship to enter | Not specified | Not specified in the spec (generation returns via Landroid — §5) |
| **Self-critique** | Flags fleet tedium; proposes programmable rules | Flags its own doubts inline (weapons, atmosphere, resources) | "simplify, simplify, simplify. Stardle above is way too complicated" | KISS notes inline; population and hostility left TBD |

**What each iteration kept, changed, and simplified — in prose:**

- **Spacecube Ho! → Stardle.** Kept: build-from-resources, harvest, trade, exploration, turn-and-roll combat, and the one-ship-vs-fleets tension. Changed: the pitch becomes a *daily* game — the Wordle rhythm, anticipation as the product, and Spaceward Ho!'s subtraction rule as the stated philosophy. Complicated, by its own later verdict: stats, classes, weapons, and elements multiplied. Stardle is the lineage's maximal draft.
- **Stardle → dans' galaxy (the post-its entry).** Nothing is added; the entry is an act of criticism. It re-describes the game in one line ("play-by-mail style space conquest"), judges Stardle "way too complicated", and issues the reduction order: fewer systems "by an order of magnitude", "what's the smallest thing that could possibly work?" The vibes section around it supplies the social constraints (no homework; sessions; spiky balance; working toys) that any successor must satisfy.
- **dans' galaxy → exo\*planets.** The reduction, executed. Kept from Stardle: the daily turn, simultaneous orders, global stockpiles (now exactly two), structures on planets, ships on lanes, combat as a phase. Changed: planet modelling collapses to two 0–15 stats plus slots; ship modelling collapses to SPEED/HP/ATK (+ colonists); execution becomes a fixed five-phase pipeline; architecture becomes the headline (simulator + JSON wire format central, frontends fungible). Left knowingly unfinished: population, hostility selection, transport.
- **The constant across all four:** Dave's Galaxy and Spaceward Ho! are cited as inspirations in all three documents that name inspirations (Spacecube Ho! by its tagline; Stardle in its considerations and references; the post-its and exo\*planets in their pitch/abstract lines). The coffee-and-one-turn rhythm appears in Stardle, the post-its, and exo\*planets. Empire sprawl is present in every draft and solved in none — the point where the synthesis departs (§6).


---

## 5. Landroid deep-dive

### 5.1 What Landroid is, and its history across Android 14 / 15 / 16

**Landroid** is the spaceship easter egg shipped with Android 14 and continued in Android 15 (VanillaIceCream) and Android 16 (Baklava): a small, self-contained game in which a single spacecraft flies a procedurally generated star system under Newtonian-ish gravity, lands on planets, and catalogues what it finds. Stardle (§3.2) identifies it from the inside: "This is why the Android 14/15 easter egg resets daily: creating anticipation for each day's discovery" — and the code bears that out literally (§5.9).

The vendored reference copies live in `~/workspace/spacecube-basecamp/landroid/`. They are the **Android 15 / VanillaIceCream** versions of the game files (package `com.android_v.egg.landroid`), plus one **Baklava** file, `UniverseProgressNotifier.kt` (package `com.android_baklava.egg.landroid`, copyright header 2025), and the Apache-2.0 licence text. Upstream, the complete code for all Android easter eggs is collected in https://github.com/hushenghao/AndroidEasterEggs, synced from AOSP and distributed under the Apache License 2.0 (see §11). Every game file carries the header "Copyright (C) 2023 The Android Open Source Project" (Autopilot: 2024; the Baklava notifier: 2025) under that licence.

What each Android version added, as established by the task's verified facts and the vendored files:

| Version | What was added | Evidence in the vendored set |
|---|---|---|
| **Android 14** | The game itself: seeded universe generation, gravity/flight, landing, the console-catalog HUD, the Namer. | The core files (Universe, Physics, VisibleUniverse, MainActivity, Namer, Vec2, Maths, Randomness, Colors, PathTools, ComposeTools) carry 2023 copyright headers. |
| **Android 15 (VanillaIceCream)** | **Autopilot** (a strategy state machine that flies the ship unaided); **flag-planting** on landed bodies (a chartreuse flag, gated by `com.android_v.egg.flags.Flags.flagFlag()`); the **Dream screensaver** (`DreamUniverse`, an Android DreamService that runs the universe non-interactively with autopilot engaged). | `Autopilot.kt` (2024 header); `VisibleUniverse.kt` imports `flagFlag` and draws the flag in `drawLanding`; `DreamUniverse.kt` sets `isInteractive = false`, enables the autopilot, and turns `DYNAMIC_ZOOM` on. |
| **Android 16 (Baklava)** | **Voyage progress notifications**: `UniverseProgressNotifier.kt` posts a Live Updates–style progress notification (notification channel "Spacecraft progress", updated at 1-second frequency) tracking the ship's voyage — title/text for landed, en-route (with distance and ETA), and manual-control states. | `UniverseProgressNotifier.kt`: `CHANNEL_NAME = "Spacecraft progress"`, `UPDATE_FREQUENCY_SEC = 1f`, `Notification.ProgressStyle`, and a request for promoted-ongoing status on Baklava. |

External coverage of the 14 and 15 releases is cited in the bibliography (§11.2): Android Authority on the Android 14 egg, and 9to5Google on the Android 15 Landroid screensaver. This file makes no claims about those articles' contents beyond what their citation here requires; the code claims below rest on the vendored files alone.

### 5.2 Architecture

Landroid is a **simulation core with a Compose rendering layer bolted on top**, and the seam is clean — which is exactly why the synthesis proposes lifting the core (§6, §10):

- `Physics.kt` — a generic position-based-dynamics simulator: `Simulator` owns entities and constraints and steps them in three beats; it knows nothing about space.
- `Universe.kt` — the game rules on top of the simulator: seeded system generation, gravity, landing/impact resolution, the spacecraft, landings, sparks, and the track.
- `Namer.kt` + `Randomness.kt` + `landroid_strings.xml` — procedural names and flavour, driven entirely by weighted word-bags (§5.7).
- `VisibleUniverse.kt` — all drawing: a `Universe` subclass that exposes a Compose `triggerDraw` state so each simulation step triggers a redraw.
- `MainActivity.kt` — the Activity, camera, touch flight stick, and the `Telemetry` HUD composable (§5.6).
- `Autopilot.kt` — an `Entity` that steers the ship by writing its thrust and angle (§5.8).
- `DreamUniverse.kt` — the same universe and autopilot hosted in a DreamService as a screensaver.
- `UniverseProgressNotifier.kt` (Baklava) — a simulation-step listener that mirrors voyage state into a system notification.

Package structure: a single flat package per release — `com.android_v.egg.landroid` for the VanillaIceCream files, `com.android_baklava.egg.landroid` for the Baklava notifier — with no subpackages. Total vendored Kotlin: 14 files, 2,695 lines by `wc -l` (including licence headers and blank lines).


### 5.3 File-by-file inventory

Line counts are `wc -l` on the vendored copies (they agree with the counts supplied as known-verified for the seven files listed there). Roles are taken from the files' own declarations.

| File | Lines | Role |
|---|---:|---|
| `Universe.kt` | 520 | Seeded generation (`initRandom`, `initTest`), gravity, landing/impact resolution; declares `Planet`, `Star`, `StarClass`, `Universe`, `Landing`, `Spark`, `Track`, `Spacecraft`, and the game's tuning constants (§5.4). |
| `MainActivity.kt` | 619 | Activity and UI host: `RandomSeedType` and seed logic (§5.9), `Telemetry` HUD composable (§5.6), flight stick input, camera/zoom, the `Spaaaace` canvas composable, debug text. |
| `VisibleUniverse.kt` | 373 | All rendering: `drawUniverse`, planets, star, spacecraft, track, sparks, landing flag, gravitational fields, autopilot overlay; the `ZoomedDrawScope` hairline technique (§5.5). |
| `UniverseProgressNotifier.kt` | 268 | Baklava only: Live Updates–style progress notification; channel "Spacecraft progress", 1 s update frequency. (Package differs: `com.android_baklava.egg.landroid`.) |
| `Physics.kt` | 173 | The simulator: `Entity`, `Body`, `Constraint`, `Container`, `Fuse`, `Removable`, and `Simulator` with its three-beat step (§5.8 covers the step order; the interfaces are detailed there and in §5.4 notes). |
| `Autopilot.kt` | 165 | The autopilot `Entity`: target selection, lead/brake/sightsee/launch strategy state machine, telemetry string (§5.8). |
| `Namer.kt` | 126 | Procedural naming and description: `describePlanet`, `describeLife`, `describeAtmo`, `nameSystem`, `describeActivity` (§5.7). |
| `DreamUniverse.kt` | 125 | Android 15 DreamService screensaver: non-interactive universe, autopilot enabled, `DYNAMIC_ZOOM` on. |
| `Randomness.kt` | 70 | `Bag` (draw without replacement, reshuffle when exhausted) and `RandomTable` (weighted selection), plus `Random` helpers (§5.7). |
| `PathTools.kt` | 70 | Compose `Path` helpers: `createPolygon`, `createStar`, and a small SVG path-data parser used for the ship outline. |
| `Vec2.kt` | 65 | `Vec2` as a typealias for Compose `Offset`, with `mag`, `distance`, `angle`, `dot`, `makeWithAngleMag`, `rotate`, and the constants `PIf` / `PI2f`. |
| `ComposeTools.kt` | 41 | The `flickerFadeIn` animation (a 1-second fade with a random flicker easing) and small Compose utilities. |
| `Colors.kt` | 40 | The palette: `Colors.Eigengrau*`, `Colors.Console`, and the Android accent colours (§5.5). |
| `Maths.kt` | 40 | `smooth` (Perlin smoothstep), `invsmoothish`, `lexp`, `expSmooth`. |
| `landroid_strings.xml` | — (362 `<item>` entries across its arrays) | The Namer's word-bags as Android string-array resources (§5.7). |
| `LICENSE-Apache-2.0.txt` | — | The Apache License 2.0 text under which the code is vendored. |

### 5.4 Constants and tuning

All values below are declared at the top of `Universe.kt` unless noted. Units are the game's own (pixels/sim-seconds); the source does not assign real-world units, and neither does this file.

| Constant | Value | Meaning in code |
|---|---|---|
| `UNIVERSE_RANGE` | 200,000 | Radius of the universe; also the radius of the `ringfence` `Container` that constrains the ship. |
| `NUM_PLANETS_RANGE` | 1..10 | Planets generated per system in `initRandom`. |
| `STAR_RADIUS_RANGE` | 1,000–8,000 | Star radius, rolled per system. |
| `PLANET_RADIUS_RANGE` | 50–2,000 | Planet radius, rolled per planet. |
| `PLANET_ORBIT_RANGE` | (2 × star-radius max) .. (0.75 × `UNIVERSE_RANGE`) | Planet orbit radius range, as written: `STAR_RADIUS_RANGE.endInclusive * 2f .. UNIVERSE_RANGE * 0.75f`. |
| `GRAVITATION` | 1e-2 (0.01) | Gravitational constant in the ship-gravity calculation (§5.8). |
| `KEPLER_CONSTANT` | 50 | Multiplier in the Kepler period formula (§5.8). The code comments it `// * 4f * PIf * PIf / GRAVITATION`. |
| `PLANETARY_DENSITY` | 2.5 | Planet mass = 4/3 · π · radius³ · density. |
| `STELLAR_DENSITY` | 0.5 | Same formula for the star. |
| `SPACECRAFT_MASS` | 10 | The ship's mass. |
| `CRAFT_SPEED_LIMIT` | 5,000 | Hard cap applied to ship velocity each update. |
| `MAIN_ENGINE_ACCEL` | 1,000 | Thrust acceleration, "pixels per second squared" per the code comment. |
| `LAUNCH_MECO` | 2 (seconds) | Gravity is suspended while `now` is within this long after launch (MECO — see glossary, §12). |
| `LANDING_REMOVAL_TIME` | 60 × 15 (15 min of simulation time) | Fuse lifetime of a `Landing` constraint. |
| `TIME_SCALE` (`Physics.kt`) | 1 | "simulation seconds per wall clock second" per the code comment. |
| `MAX_VALID_DT` (`Physics.kt`) | 1 (second) | Longer frame gaps are not simulated — the sim effectively pauses across them. |
| `TRACK_LENGTH` (`Universe.kt`) | 10,000 | Points retained in the ship's drawn track. |

Related tuning in other files: camera zoom in `MainActivity.kt` runs from `MIN_CAMERA_ZOOM = 250f / UNIVERSE_RANGE` (0.0025) to `MAX_CAMERA_ZOOM = 5f`, default 1; the fixed seed for `RandomSeedType.Fixed` is `FIXED_RANDOM_SEED = 5038`. Autopilot timing constants are in §5.8; Namer probabilities are in §5.7.


### 5.5 The style spec

Landroid's look is specified entirely in `Colors.kt` and `VisibleUniverse.kt`. It is the style the exo\*space web page adopts (§6).

**Palette (`Colors.kt`, verbatim hex):**

| Name | Hex | Used for |
|---|---|---|
| `Eigengrau` | `#16161D` | The void background; planet fill ("eigengrau" is the colour seen in total darkness — see §12). |
| `Eigengrau2` | `#292936` | Grid lines on the canvas; notifier colour (Baklava). |
| `Eigengrau3` | `#3C3C4F` | Dark UI grey (declared in the palette). |
| `Eigengrau4` | `#A7A7CA` | Planet outline colour in generated universes. |
| `Console` | `#B7B7FF` | All HUD text — a light lavender. |
| Android Green | `#34A853` | `Colors.Track` — the ship's track line. |
| Android Blue | `#4285F4` | `Colors.Autopilot` — autopilot telemetry and its targeting overlay. |
| Android Chartreuse | `#C6FF00` | `Colors.Flag` — the planted flag. |
| Android Mint | `#E8F5E9` | Declared in the palette (Android object). |

Star colours are computed separately by class in `Universe.kt` (`starColor`): **O `#6666FF`, B `#CCCCFF`, A `#EEEEFF`, F white (`#FFFFFF`), G `#FFFF66`, K `#FFCC33`, M `#FF8800`**.

**Drawing rules (`VisibleUniverse.kt`):**

- **Hairlines at any zoom.** A `ZoomedDrawScope` remembers the camera zoom, and strokes are specified as `width = 1f / zoom` (or `2f / zoom`, `3f / zoom`), so orbit circles, planet outlines, and the track stay one pixel wide however far you zoom.
- **Planets** are filled with `Eigengrau` and stroked with their colour at `2f / zoom` — dark discs with bright outlines, never solid fills.
- **Orbits** are circles in cyan at 50% alpha (`#8000FFFF`), drawn when `DRAW_ORBITS` is on.
- **Gravitational fields** are drawn as 8 concentric red rings per body, radii derived from the gravity formula, alpha fading outward (`DRAW_GRAVITATIONAL_FIELDS`, and separately for the star).
- **The star** is drawn as two counter-rotating spiky polygons (`createStar`, rotating at `anim / 23f` and `anim / -19f` of a full turn) over a filled disc; the point count is `STAR_POINTS = Build.VERSION.SDK_INT` — the running Android API level, clamped in code by a `takeIf { it in 1..99 } ?: 31` guard.
- **The ship** is an SVG-parsed outline path, filled eigengrau and stroked white (black when in transit across the star), with little landing legs drawn when a `Landing` exists, an orange thrust triangle when thrusting, and its **track**: up to 10,000 past positions drawn as connected line segments in track green (`SIMPLE_TRACK_DRAWING` selects the simple renderer).
- **The ringfence** — the `Container` at `UNIVERSE_RANGE` — is drawn as a dashed red circle (dash `8f / zoom` on, `8f / zoom` off, colour `#800000`).
- **The flag** (Android 15): when `flagFlag()` is on, `drawLanding` draws a small chartreuse flag outline at the landing site, rotated to the landing angle.
- **The autopilot overlay** is drawn in autopilot blue at 50% alpha: a rotating 15-sided polygon around the target at braking distance, a lead line from ship to predicted intercept point, and a small circle at the lead point. (15 sides — the code comments: "Autopilot introduced in Android 15".)

**Typography and motion (`MainActivity.kt`, `ComposeTools.kt`):** all HUD text is `FontFamily.Monospace`, `FontWeight.Medium`, letter spacing 1sp. Telemetry is 12sp; the top-left catalogue starts at 9sp and shrinks to 8sp if it overflows. Both HUD blocks appear via `flickerFadeIn` — a 1,000 ms fade whose easing is composed with a random flicker function (`flickerFadeEasing`: output is 1 once a random draw falls below the fraction, else 0). Bottom text fades in after a 1-second delay, top text after a further second.

### 5.6 The HUD: `Telemetry` in MainActivity.kt

The HUD is two blocks of plain console text over the canvas. There are no panels, icons, or buttons in it.

**Top-left — the catalogue** (built in the `Telemetry` composable):

```
  STAR: <system name> (<dessert code>-<randomSeed % 100000>)
 CLASS: <O|B|A|F|G|K|M>
RADIUS: <star radius, integer>
  MASS: <star mass, %.3g>
BODIES: <explored count> / <total planets>

  BODY: <planet name>          ← one block per explored planet
  TYPE: <description, capitalised>
  ATMO: <atmosphere, capitalised>
 FAUNA: <fauna, capitalised>
 FLORA: <flora, capitalised>
```

Only **explored** planets appear — `universe.planets.filter { it.explored }` — and `BODIES` is the explored/total count. Unexplored bodies are invisible in the catalogue even though they are visible in space: discovery, not sight, earns a catalogue entry. (A TODO comment in the code reads: "different colors, highlight latest discovery" — not implemented in the vendored file.)

**Bottom — ship telemetry** (bottom-start on portrait, bottom-end on wide layouts):

- If landed: `LND: <planet name, uppercased>` and `JOB: <landing activity text>`; otherwise, if the nearest body is within 10,000 units, `ALT: <distance to its surface>`.
- `THR: <thrust magnitude as a percentage>`; `POS: <x, y formatted %+7.0f>`; `VEL: <speed>`.
- If the autopilot is enabled, its three-line telemetry (§5.8) appears above the ship telemetry, in autopilot blue.

A separate debug overlay (`DebugText`, `SHOW_DEBUG_TEXT = false` by default) can show simulation diagnostics — entity count, zoom, fps, and per-planet orbital data marking unexplored planets "(Unexplored)".


### 5.7 The Namer system

`Namer.kt` generates every name and description in the game from weighted word-bags defined as string arrays in `landroid_strings.xml`. Two primitives from `Randomness.kt` do all the work:

- **`Bag`** — "A bag of stones. Each time you pull one out it is not replaced, preventing duplicates. When the bag is exhausted, all the stones are replaced and reshuffled." (Code comment, verbatim.) Pulls are without replacement within a cycle.
- **`RandomTable`** — a weighted loot table: pairs of (weight, value); weights "need not add up to 1f (we will do that for you, free of charge)".

**Word-bags** (arrays in `landroid_strings.xml`): planet descriptors; life descriptors; "any" descriptors (a shared pool of general adjectives); atmosphere descriptors; planet types; constellations; rare constellations; star suffixes; rare star suffixes; fauna/flora/atmo generic plurals; and landing activities. The vendored XML holds 362 `<item>` entries across all arrays.

**Composition rules (`Namer.kt`):**

- Planet description: a `RandomTable` roll picks planet descriptors with weight 0.75 vs. "any" descriptors 0.25, pulls one word, and appends a planet type — e.g. descriptor + "planet".
- Life (used for both fauna and flora) and atmosphere use the same 0.75/0.25 table shape against their own pools.
- **System names** (`nameSystem`) assemble a constellation plus optional parts, governed by constants at the top of the file: `SUFFIX_PROB = 0.75` (a suffix is appended), `LETTER_PROB = 0.3` (a letter A–Z), `NUMBER_PROB = 0.3` (a number, drawn 2–5038), `RARE_PROB = 0.05` (rare constellation/suffix pools, and rare second suffixes/delimiters). Parts are joined by a delimiter rolled from a weighted table: space (15), `-` (3), `_` (1), `/` (1), `.` (1), `*` (1), `^` (1), `#` (1), and, at weight 0.1, the literal string `(^*!%@##!!`.
- Planets are named after their system: once sorted by distance from the star, they become `<system name> 1`, `<system name> 2`, and so on.

**Sample vocabulary** (from `landroid_strings.xml`, quoted exactly):

| Pool | Examples |
|---|---|
| Planet descriptors | earthy, swamp, frozen, grassy, arid, tessellated, hollow, burned-out, hemispherical, plastic, bucolic |
| Planet types | planet, planetoid, moon, centaur, asteroid, space garbage, detritus, planemo, ploonet, exoplanet |
| Life descriptors | passive-aggressive, yodeling, cattywampus, spatchcocked, rotisserie, shy, nasty, brutish, cubic, higher-order, cantankerous, bonsai, psychic, farm-to-table |
| "Any" descriptors | silly, dangerous, fungible, bespoke, artisanal, milquetoast, heliotrope, low-carb, 100% cotton, boot-cut, sous-vide, overengineered, inexplicable |
| Atmosphere descriptors | toxic, breathable, radioactive, stormy, soup, minty, clammy, breezy, contaminated, temperate |
| Constellations | the twelve zodiac names, Andromeda, Cygnus, Draco, Alcor, Calamari, Cuckoo, Neko, plus Android dessert names (Donut, Eclair, Froyo, … Vanillaicecream) |
| Rare constellations (5%) | Jandycane, Zombiegingerbread, Bender, Untitled-1, Petit Four, Frogblast, Exo, Keylimepie |
| Star suffixes | Greek letters, Prime, Secundo, Major, Minor, Diminished, Augmented, Ultima, Penultima, Proxima, Plus |
| Rare suffixes (5%) | Serif, Sans, Grotesque, Handtooled, III "Trey", Alfredo, 2.0, (Final), (Final (Final)), (Draft), Con Carne |

**Landing activities and the JOB line** (`describeActivity`): on landing, an activity template is pulled from the activities bag — plain entries include "refueling", "sightseeing", "spelunking", "reticulating space splines", "taking up space" — and a regex, `TEMPLATE_REGEX = \{(flora|fauna|planet|atmo)\}`, substitutes the landed planet's own descriptors plus a generic plural (e.g. "herding {fauna}" becomes "HERDING PASSIVE-AGGRESSIVE CRITTERS"). The result is uppercased, stored as the `Landing`'s text, and displayed as the HUD's `JOB:` line (§5.6). The screensaver's description string in the XML is itself `"---- AUTOPILOT ENGAGED ----"`.

### 5.8 Physics, generation, landing, and autopilot

**The simulator (`Physics.kt`).** `Simulator.step()` is textbook position-based dynamics, and the file comments the three beats explicitly:

> "1. apply acceleration to velocity, save positions, apply velocity to position" → `updateAll`
> "2. solve all constraints" → `solveAll`
> "3. compute new velocities from updated positions and saved positions" → `postUpdateAll`

The vocabulary: an **`Entity`** has `update` (integrate) and `postUpdate`; a **`Body`** is an entity with pos/opos, velocity, mass, angle, radius, and a `collides` flag, whose `postUpdate` re-derives velocity from `(pos − opos) / dt`; a **`Constraint`** has `solve`; a **`Container`** is a constraint that pushes listed bodies back inside a radius (softness 0.0 — a hard wall); a **`Fuse`** is a countdown that makes its owner `Removable` when it expires. `Simulator` is seeded (`Random(randomSeed)`), tracks `now`/`dt`, and skips simulation when a frame gap exceeds `MAX_VALID_DT`.

**Seeded generation (`Universe.initRandom`).** Given one `randomSeed`:

1. A system name is rolled from the Namer (§5.7).
2. A star is created: class chosen uniformly at random from `StarClass` (O, B, A, F, G, K, M), radius rolled in `STAR_RADIUS_RANGE`, colour from `starColor`, mass from the stellar-density formula.
3. A planet count is rolled in `NUM_PLANETS_RANGE` (1–10). Each planet rolls a radius and an orbit radius; its orbital period follows Kepler's third law as coded — `period = sqrt(orbitRadius³ / star.mass) * KEPLER_CONSTANT` — and its speed is `2π · orbitRadius / period`. Planets move at constant linear velocity on circular orbits (position re-projected onto the orbit circle each `postUpdate`).
4. Each planet receives Namer flavour: description, atmosphere, flora, fauna.
5. Planets are sorted by distance from the star and numbered; the ship is placed at a random angle and orbit-range distance; the ringfence `Container` is added around the ship.

The same seed therefore regenerates the identical system — name, star, planets, flavours — on any client. `initTest` builds a deterministic A-class test system instead (10 planets spanning the radius/orbit ranges, labelled "TEST PLANET #n" with their data as flavour text).

**Gravity and flight (`Universe.updateAll`, `Spacecraft.update`).** Gravity is applied **to the ship only**, from every planet and the star: acceleration toward the body of `GRAVITATION · (ship.mass · body.mass) / d²`, accumulated per step. Two exceptions: if the ship is inside a body's radius, a star sets `ship.transit = true` (rendered black) instead of pulling; and gravity is suspended entirely while `now < launchClock + LAUNCH_MECO` — the 2-second post-launch window (a 1-second launch clock in `Spacecraft` first detaches the ship from its `Landing`). Thrust accelerates the ship along its facing at `MAIN_ENGINE_ACCEL`, scaled by thrust magnitude when `SCALED_THRUST` is on, and velocity is clamped to `CRAFT_SPEED_LIMIT`. Exhaust sparks are emitted probabilistically while thrusting.

**Landing (`Universe.solveAll`).** Each step, if the ship is not landed, the closest planet is tested for overlap (distance gap `d < 0` after subtracting both radii). Landing vs. impact turns on one criterion in the vendored code: the **angle difference** between the ship's facing and the surface normal must be `< PIf / 4` (the relative-speed check exists only as a commented-out condition). On landing: thrust is zeroed, a `Landing` constraint is created whose text is `namer.describeActivity(rng, planet)`, the ship adopts the planet's velocity, `planet.explored = true`, and `latestDiscovery` is set. On impact: the ship is pushed out to the surface and a burst of 10 white dot sparks is spawned. A `Landing` holds the ship on the surface (position lerped halfway to the ideal landing point each solve) until the player thrusts away or its 15-minute fuse expires.

**Autopilot (`Autopilot.kt`).** An `Entity` with timing constants `BRAKING_TIME = 5`, `SIGHTSEEING_TIME = 15`, `LAUNCH_THRUST_TIME = 5`, `STRATEGY_MIN_TIME = 0.5` (seconds). Its behaviour:

- If landed with a target just reached: strategy **LANDED**, target cleared, wait out `SIGHTSEEING_TIME`. If landed with no target: **LAUNCHING** — full thrust for `LAUNCH_THRUST_TIME`.
- Otherwise, if it has no target, it selects the **nearest unexplored planet** (by ship distance); if all are explored, one at random.
- It **leads the target**: the aim point is the target's position advanced along its velocity by `min(altitude / 2, target velocity)`. In the target's moving frame it computes relative speed, time-to-target, and an exponentially smoothed braking distance, then picks **CHASING** (falling behind or beyond braking distance: face the lead point, full thrust), **APPROACHING** (inside braking distance: face retrograde and thrust at `relativeSpeed / timeToTarget / MAIN_ENGINE_ACCEL × 0.9`), or **LANDING** (below landing altitude: thrust cut, nose pointed away from the ground).
- Its telemetry, shown in the HUD (§5.6), is exactly three lines: `---- AUTOPILOT ENGAGED ----`, `TGT: <target name or SELECTING...>`, `EXE: <strategy>` plus an optional debug suffix `(DV=… D=… T…)`.

`DreamUniverse.kt` reuses all of this unchanged: it builds a random universe (re-rolling the ship's start position with true randomness "to keep things interesting"), attaches an enabled autopilot, sets `DYNAMIC_ZOOM = true` ("much more visually interesting in a screensaver context"), and renders the same `Spaaaace` canvas plus telemetry, non-interactively.

### 5.9 The daily seed — and why it matters to Stardle's thesis

`MainActivity.kt` defines `enum class RandomSeedType { Fixed, Daily, Evergreen }` and sets the game's mode in a single constant: `val RANDOM_SEED_TYPE = RandomSeedType.Daily`. `randomSeed()` therefore returns `dailySeed()`:

```
fun dailySeed(): Long {
    val today = GregorianCalendar()
    return today.get(Calendar.YEAR) * 10_000L +
        today.get(Calendar.MONTH) * 100L +
        today.get(Calendar.DAY_OF_MONTH)
}
```

That is: the date itself, packed as a number, is the universe seed. Everyone who opens the egg on the same calendar day gets the **same star system** — same star, same planets, same Namer flavours — and a different one tomorrow. `Fixed` substitutes the constant 5038; `Evergreen` falls through to a random long.

This closes the loop with Stardle (§3.2): Dan's document says the easter egg "resets daily: creating anticipation for each day's discovery", and the mechanism is not a content rotation or a server — it is one line of seed selection. For exo\*space, the implication recorded in the synthesis is the mirror image: if a *day* can be a seed, a *sector* can be a seed too, and a server can store and transmit seeds + orders instead of world state (§6, §10).


---

## 6. Synthesis mapping: every exo*space element traced to its source

Each row traces one element of the synthesis design (as stated in the synthesis document) to the source it came from, and states what the synthesis changed. "Source silent" rows mark elements with no antecedent in Dan's documents — they come from Nicholas's brief (§2) or were created by the synthesis itself, and are labelled as such so they are not mistaken for Dan's ideas.

| exo\*space element | Source | What changed in synthesis |
|---|---|---|
| Daily turn, resolved overnight, checked over coffee | Stardle ("one turn per day"; noon GMT turn); exo\*planets play loop ("put on coffee, check the results of last night's turn… goto 1"); post-its ("wake up, have some coffee, plan your fleets") | Kept. Turn time moved from Stardle's "noon GMT (???)" to overnight Pacific, so the reveal lands at the group's morning coffee. |
| Anticipation as the core pleasure | Stardle's Wordle opening; the daily easter-egg reset | Kept as the stated product thesis of the morning report. |
| Simultaneous orders, locked at the turn | Stardle's API option (POST an order, revisable until the turn runs, then locked and simultaneous); exo\*planets ("all player orders… executed simultaneously") | Kept; input surface reduced to three orders per player per day (build vote, scout order, wild card — see the synthesis document for the loop). |
| Fixed turn phases | exo\*planets' five phases: production → construction → flight → combat → colonization | Kept for the first four; colonization replaced by **Report** (the night log). Phase order unchanged. |
| Planets as stat blocks, 0–15 | exo\*planets: RICHNESS 0–15, HABITABILITY 0–15 | Kept — both stats, same range. |
| Structures in slots | exo\*planets: planets have SLOTS; MINES / SETTLEMENTS / SHIPYARDS built for CASH | Moved: slots now live on the **base**, not on planets; the structure set became the six base modules (below). Planets keep one extractor slot each. |
| Global resource stockpiles | exo\*planets: "player has a single global amount of metal. keep it simple." + a global CASH | Scoped: the stockpile is **per base** rather than per player (consequence of the many-bases revision, §7). CASH cut for v1 (§8); METAL kept. |
| Metal from mines/extraction, yield scaled by Richness | exo\*planets: MINES produce METAL affected by RICHNESS; Stardle: minerals like SWH's "Metal" | Kept as the Extractor Dock: one extractor per discovered planet, yield = its Richness. Stardle's exhaustible 1-smoothstep decline was not carried over (§8). |
| Shipyard brought home | exo\*planets: SHIPYARDS produce ships from METAL + CASH; Stardle: Shipyard building | Became the base's **Workshop** module: builds/refits scout ships and components at the base instead of on a planet. |
| One scout per player | Spacecube Ho!'s unresolved question (one ship vs. fleets); Stardle's XS scout class | The binary is answered with a third option: exactly one ship per player — the lonely-explorer ship individually, a small fleet only in aggregate across the crew. Created by the synthesis as a resolution; the question is Dan's, the answer is not in any source. |
| Scout fitting slots (scanner / cargo / gun) | Spacecube Ho! (build/craft a ship from resources, "shades of FTL"); Stardle's rolled ship stats | Simplified: three fitting slots replace classes, rolled stats, and weapon types. |
| Sectors generated on first entry | Stardle: "A sector's contents are randomly generated by the first ship to enter the sector." | Kept — and given a mechanism by Landroid: a sector is a seed (§5.8–§5.9). |
| No global map; intel goes stale | Stardle's Map section | Kept: each base's discovered-sector map is its own; unvisited intel goes stale. |
| Salvage from battles | exo\*planets Tab 2: "trash should be a thing. battles leave space trash and you can harvest mats from it" | Kept, and placed in the Encounter phase: even a bad night yields some Metal. |
| Turn-and-roll encounters; environmental threat | Spacecube Ho!: "Probably turn-and-roll-based, not action"; post-its: spiky/uneven tuning thrives in co-op | Kept as turn-and-roll; threat made environmental (things in the dark attracted to a rich base) rather than PvP — the synthesis' choice, made to avoid the arms-race homework the post-its warn against. No source specifies exo\*space's threat model. |
| Simulator + JSON wire format first; frontends fungible | exo\*planets comment [b]: "the most important thing that we need to build centrally is the game simulator and wire-format data structures (json schemas probably). then everyone can write their own frontends" | Kept as the build plan's architecture (§10), almost verbatim. |
| Report channel as a bot posting public updates | exo\*planets comment [e] (ActivityPub exchange, [d]–[f]) | Kept as an option for v1: ActivityPub as a *report* channel for the public parts of the night log, not as the transport — matching comment [e]'s own framing. |
| Standing orders / a scout that flies itself | Spacecube Ho! (programmable exploration rules for fleets); Stardle (enqueue "some small amount of logic" in orders); Landroid's `Autopilot.kt` | Realised from code: a scout whose player did not check in flies Landroid's autopilot strategy (nearest unexplored → lead → brake → sightsee → launch). The enqueued-logic wish in the docs; the implementation already shipped in the egg. |
| Morning report as a console catalogue | Landroid `Telemetry`: STAR/CLASS/BODIES catalogue + per-body BODY/TYPE/ATMO/FAUNA/FLORA; bottom THR/POS/VEL/ALT/LND/JOB | Format kept, content re-based: `BASE: … / MODULES: … / POWER: …`, discovered bodies in BODY/TYPE/ATMO/FAUNA/FLORA form, then each scout's telemetry and JOB line. |
| Visual style: eigengrau void, outline planets, hairlines, chartreuse flags | Landroid `Colors.kt` + `VisibleUniverse.kt` (§5.5) | Adopted wholesale for the web page and the rendered morning report; a claimed extractor site gets the chartreuse flag (`#C6FF00`). |
| Procedural names and flavour on top of stats | Landroid `Namer.kt` + `landroid_strings.xml` (§5.7) | Kept: planets carry Richness/Habitability as stats and Namer flavour (type/atmo/fauna/flora, landing JOB text) as voice. |
| Ambient "base at night" view | Landroid `DreamUniverse.kt` (DreamService screensaver, autopilot on) | Proposed as a zero-gameplay-cost extra: the same sim with autopilot enabled, for a kitchen tablet. |
| Midday voyage glance (possible, later) | Baklava `UniverseProgressNotifier.kt` (Live Updates progress notification) | Listed as a later option only, and only if it never becomes a nag — the no-homework constraint applied to notifications. |
| Seasons: ~30 daily turns, one shared goal, then a fresh start | Post-its: "Sessions. A time boxed game with a beginning, middle and end" | Applied at universe scale: a season is a time-boxed session; artifacts and stories persist, the base does not. Length (~30) and the Season 1 example goal ("Light the Gate") are the synthesis' specifics, not in any source. |
| Co-op carrying: a latecomer is never behind | Post-its: "Co-op is another cheat… allow large backpacks to carry inexperienced players"; "No homework" | Made structural: because the base is shared, a returning player's contribution counts from turn one. |
| **Basebuilding as the centre of the game** | **Nicholas's meta-idea (§2)** — *source silent in Dan's docs*: building appears only as ship-crafting (Spacecube Ho!), one-building-per-planet (Stardle), and slotted structures (exo\*planets) | The synthesis' core move: the base — a station growing module-by-module on a 2D grid ("2D Space Engineers, a little", in Nicholas's words) — becomes the persistent, shared object of play; planets become destinations that feed it rather than possessions to administer. |
| **Many bases, typically built by a collaborating crew** | **Nicholas's revision, 2026-10-25 (§7)** — *source silent in Dan's docs*, which assume one player's empire | Data model keyed by base from v0; membership many-to-many; bases share one universe and one season clock. Full consequences in §7. |
| **The build vote** (one vote per collaborator per day; top-voted affordable proposal builds) | *Source silent* — no voting mechanism appears in any of the four documents or in Landroid | Created by the synthesis to make basebuilding the *social* game: deliberation in the crew chat replaces five separate optimisations. Flagged here as an invention to be tested (open question 1, §9). |
| **Six base modules, exactly** (Solar Wing, Habitat, Workshop, Extractor Dock, Lab, Turret) | Structure antecedents: exo\*planets' MINES/SETTLEMENTS/SHIPYARDS; Stardle's Factory/Shipyard/Capital | A synthesis composition under the simplify rule (§8): Solar Wing and Turret have no direct antecedent; Habitat absorbs Settlement/population questions by making crew a capacity, not a resource — which dissolves exo\*planets' population TBD rather than answering it. |
| **Two resources** (Metal stockpile; Power as generated-vs-used) | exo\*planets' global METAL (kept); power as a balance has *no antecedent* in the docs | Power replaces CASH as the second constraint for v1; if demand exceeds supply the newest module goes dark. Synthesis invention, listed in §9 as an open question (hard cap vs. brownouts). |
| **The name exo\*space** | Dan's exo\*planets naming (lowercase, asterisk as star/wildcard); Nicholas directed leaning into "exo" | Decided 2026-10-25 (§7). Names the medium — planets, bases, scouts — rather than one object in it. |


---

## 7. Decision log

Dated decisions made during the synthesis work. Only decisions are logged here — the reasoning traces live in §6 and §8.

| Date | Decision | Consequences recorded at the time |
|---|---|---|
| 2026-10-25 | **Name decided: exo\*space.** Nicholas directed leaning into Dan's exo naming; exo\*space was chosen and the earlier working title (Spacecube: Basecamp) was retired to a single historical mention. | The asterisk is a star and a wildcard, as in exo\*planets; lowercase throughout. |
| 2026-10-25 | **Naming alternates dropped.** At Nicholas's direction, the candidate-name list was removed from the synthesis document and the web page, and the page's tap-to-pick name interaction was removed with it. Focus moves to features. | The alternates are deliberately **not** listed in this file. The name is presented as settled, not as a shortlist outcome. |
| 2026-10-25 | **Many bases, collaboration as the common case.** Nicholas: plan for there to be many bases, but often people collaborate on one. The design was revised from one shared base to a universe of bases, each typically built by a collaborating crew of 3–6. | Model consequences, worked through in the synthesis: (1) **everything scopes per-base** — stockpile, build queue, build votes, discovered-sector map, season progress are keyed by base, never global; (2) **membership is many-to-many** — a player can collaborate on more than one base, with one home base as the intended rhythm; (3) the **build vote adapts** — collaborators vote, a solo founder's proposal *is* the queue; (4) **bases share one universe** — scouts cross paths in the same seeded sectors and can dock at another crew's base; for v1 that is presence, not diplomacy; (5) **threat stays environmental, not PvP**, so more bases does not recreate an arms race; (6) **seasons become universe-wide** — same ~30-turn clock and same goal for every crew, so bases can compare notes, help, or quietly race; (7) many-bases is a **data shape from v0**, not a later rewrite — state is keyed by base from the first version even if a playtest fields only one base. |
| 2026-10-25 | **Incorporate Landroid directly — style and code.** Dan's Android 14/15 easter egg is adopted as exo\*space's visual language and as the starting codebase for generation, simulation, naming, and autopilot behaviour. | Attribution: the code is AOSP, distributed under the **Apache License 2.0** via the collection repository (https://github.com/hushenghao/AndroidEasterEggs); reference copies, including the licence text, are vendored at `~/workspace/spacecube-basecamp/landroid/`. What is *not* taken: real-time thrust-and-gravity piloting as the main input — input stays daily orders; the physics runs under the hood (simulation and turn replay), the autopilot flies, the players direct. |
| 2026-10-25 | **Focus on features.** With the name settled and alternates dropped, the open design questions (§9) become the working agenda. | — |

---

## 8. What was cut and why

Every cut below is charged against the same authority: the post-its' 2025 note — "simplify, simplify, simplify. Stardle above is way too complicated. can we reduce the number of systems by an order of magnitude? what's the smallest thing that could possibly work?" — executed under Spaceward Ho!'s rule as quoted in Stardle (§3.2): a feature that adds complication must be paid for by removing complication elsewhere. Each cut item can earn its way back in a later season, one system at a time.

| Cut | Where it came from | Why it was cut |
|---|---|---|
| Five ship size-classes (XS–XL) | Stardle | One scout per player makes classes meaningless in v1; roles collapse into fitting slots. |
| Three weapon types (energy / PDC / railgun) | Stardle — whose own text already asks "[maybe too much…?]" | Encounters resolve turn-and-roll from the base's and scout's state; weapon taxonomy is complication without a decision attached. |
| Rolled ship stats (trade/atk/def/spd) and hidden luck | Stardle | Hidden stats cannot be deliberated over in a build vote or a morning report; visible, legible state only. |
| Fuel, hull, crew as per-ship temporary attributes | Stardle | Crew becomes a base-level capacity (Habitat); hull becomes repair via the wild-card order; fuel disappears with lane-based movement. |
| Exhaustible minerals with 1-smoothstep decline; atmosphere dynamics | Stardle | Per-planet resource bookkeeping is the homework pattern; extractor yield = Richness keeps one legible number. |
| A half-dozen element resources (H, C, O, Al, Au, Ag, Ti, Pt, W, Ar, U) | Stardle's open question; echoed in exo\*planets Tab 2 ("lots more mats") | Deferred, not denied: material diversity is a named later-season candidate (§6). v1 has Metal + Power. |
| Per-planet buildings (Factory / Shipyard / Capital) | Stardle | Buildings moved to the base; planets keep one extractor slot. |
| Colonization and per-planet population | exo\*planets (colonization phase; colonist ships; population generation) | The empire model itself is what the synthesis removes (§6). Population — exo\*planets' own unresolved TBD — is dissolved by making crew a Habitat capacity rather than a produced quantity. |
| CASH / trade / NPC factions (for v1) | Spacecube Ho! (trade with players and NPCs); exo\*planets (CASH stockpile, settlements) | A second currency plus a market is a whole economy before the core loop is proven. Merchants may return if a season wants them; Tab 2's exploration-for-more-than-tax-base motive is meanwhile served by artifacts and the Lab. |
| Programmable fleet rules / enqueued order logic as a player-facing system | Spacecube Ho!; Stardle | Replaced by a single built-in behaviour — the Landroid autopilot as standing orders (§5.8, §6) — so no player ever has to write or debug rules to avoid homework. |
| Real-time piloting as the main input | Landroid (the game itself) | Landroid is a lonely, skill-based flyer; exo\*space's contract is daily orders for a group. Physics is retained for simulation and replay; piloting is not the input. Whether a live-fly bonus can exist is open question 6 (§9). |

---

## 9. Open questions / feature agenda

These are the six open questions recorded at the end of the synthesis document, reproduced in full. They are the feature agenda now that the name is settled (§7).

1. Build **vote** vs. anyone-can-spend-from-the-pot — vote is more social, pot is more Minecraft. Which instinct is right?
2. Is **one scout per player** enough agency, or does someone in this group *need* a second ship?
3. Power as a hard cap vs. brownouts (modules flickering) — spiky-funny or just annoying?
4. Season length: 14 turns to learn, 30 to live in?
5. Combat: pure turn-and-roll report, or one meaningful defensive choice per day (e.g., Turrets' stance)?
6. Landroid's realtime piloting stays under the hood (sim + replay) in this draft — is there a version where a player *can* grab their scout and fly it live, as a bonus, without breaking the daily-turn contract for everyone else?

To these, the research adds the open problems inherited from the sources themselves (§3), which the synthesis either dissolved or still owes an answer to: exo\*planets' hostility selection ("how do you select what you're HOSTILE to?") — reframed but not eliminated by environmental threat; the ActivityPub transport question (comments [d]–[f]) — parked at "report channel, not transport"; and Stardle's generation alternative (seeded sectors vs. Slipways-style scan radius) — provisionally settled for seeded sectors by the Landroid mechanism, but the scan-radius idea is not refuted anywhere in the sources.

---

## 10. Build plan recap

From the synthesis document, following exo\*planets' own architecture — simulator + JSON first, frontends fungible (§3.4, comment [b]):

- **v0 — the toy (one weekend).** Start from the vendored Landroid code, not from zero (§5.3): its `Simulator` / `Universe` / `Namer` become the sector generator and flight sim. Wrap them in a turn-resolver holding state in one JSON file — **state keyed by base from the very first version**, even if the playtest fields one base, so many-bases is a data shape, not a rewrite. Orders are JSON blobs submitted by chat/email/form; a nightly run resolves the five phases per base; the morning report is a rendered 2D view of the base grid plus the discovered-sector map (one static web page, Landroid visual language) alongside a text night log in Landroid catalogue format. No accounts, no realtime, no app.
- **v0.5 — playtest.** 3–5 players, a 14-day mini-season, hand-tuned encounters. The experiment: learn whether the build vote and the morning reveal actually sing.
- **v1 — the real frontend.** One simple web UI: click the base grid to propose/vote; click the map to order your scout. ActivityPub stays on the table as a *report* channel (a bot posting the public parts of the night log), not as transport. Platform follows Spacecube Ho!'s instinct (phones, at coffee) — but as a web page first, not a native Android build.

Vendored-code starting points, by file: `Physics.kt` (the three-beat step maps onto turn phases), `Universe.kt` (seeded generation — a sector is a seed), `Namer.kt` + `landroid_strings.xml` (names and flavour), `Autopilot.kt` (standing orders), `DreamUniverse.kt` (ambient mode), `UniverseProgressNotifier.kt` (a possible later glance). Full roles in §5.3.


---

## 11. Bibliography and further reading

### 11.1 Primary sources — the four documents

- Dan Sandler, **Spacecube Ho!** — Google Doc: https://docs.google.com/document/d/1TYbpZTrnk4IjLO9EZceCsybeXhj5LtgmlvTyIzUoWVE/edit — exported text: `~/workspace/spacecube-basecamp/sources/spacecube-ho.txt`
- Dan Sandler, **game idea post-its** — Google Doc: https://docs.google.com/document/d/1v8lkuRKuEQicAm5uDBa14Q3at-dNFbfLEUUNYT9jERw/edit — exported text: `~/workspace/spacecube-basecamp/sources/game-idea-postits.txt`
- Dan Sandler, **exo\*planets** — Google Doc: https://docs.google.com/document/d/1rh4j1nz06kwKwIDqwlPEy59CDo8FJyu1r7FGiVenVZc/edit — exported text: `~/workspace/spacecube-basecamp/sources/exoplanets.txt`
- Dan Sandler, **Stardle ☄** — Google Doc: https://docs.google.com/document/d/1PRHy-AAxl6Ta1XvF5OKombRL3wkz9rHD9C5LyAPraFQ/edit — exported text: `~/workspace/spacecube-basecamp/sources/stardle.txt`

Related document referenced from inside the post-its (cape suzette): the post-its link a separate design document and note it "would need to be simplified a lot". It was not part of this project's source set and is not summarised here.

The post-its also contain one bare video link in the vibes section — https://youtu.be/7fP-QLtWQZs — with no caption in the export; its content is not described in the source and is not characterised here.

### 11.2 Landroid — code and coverage

- **Code (upstream collection):** https://github.com/hushenghao/AndroidEasterEggs — the complete code for all Android easter eggs, synced from AOSP; the Landroid files are distributed under the Apache License 2.0. Vendored reference copies (Android 15 / VanillaIceCream set, plus Baklava's `UniverseProgressNotifier.kt` and the licence text): `~/workspace/spacecube-basecamp/landroid/`
- **Android Authority** on the Android 14 easter egg: https://www.androidauthority.com/android-14-easter-egg-3344423/
- **9to5Google** on the Android 15 Landroid screensaver: https://9to5google.com/2024/07/19/android-15-landroid/

### 11.3 Further reading — the reference lists inside Stardle, reproduced

Stardle's references section (§3.2), reproduced in full so the lineage's own reading list survives intact:

*Computer/video games — "Obviously":* Spaceward Ho!; Dave's Galaxy; Nexus 5X; Wordle.

*Computer/video games — "But also":* Lunatic Fringe / Escape Velocity; No Man's Sky (frigates); Gnorp Apologue / Sixty Four / "highly abstract weird things"; Starcom: Unknown Space; and ancient 4X games — Stars! (https://en.wikipedia.org/wiki/Stars!) and VGA Planets (https://en.wikipedia.org/wiki/VGA_Planets, "revived as https://planets.nu/").

*Board games* — introduced in the document as "mostly just a list of short, abstract space games I kind of want to look into", via "this really great BGG thread": Quantum; Small Star Empires; Pocket Imperium; Tiny Epic Galaxies (https://boardgamegeek.com/boardgame/163967/tiny-epic-galaxies); Helios Expanse (https://boardgamegeek.com/boardgame/228889/helios-expanse); Horizons (https://boardgamegeek.com/boardgame/195194/horizons); Impulse (https://boardgamegeek.com/boardgame/144239/impulse).

Inspirations named elsewhere in the sources: Spacecube Ho! names Minecraft and FTL; the post-its' other pitches name their own inspirations (§3.3), and its vibes section names Risk of Rain, TowerFall, Zelda II (with a comment-thread dispute about whether "Zelda II owns bones" — recorded in the export, unresolved there), Wilmot's Warehouse, QWOP, and Andromeda Delivery Service (ikea trolley problem), and Factorio (in a comment). exo\*planets' abstract names Dave's Galaxy and Spaceward Ho! only.

### 11.4 This project's own artefacts

- Synthesis document: `~/workspace/your_files/spacecube-basecamp/Spacecube-Basecamp-synthesis.md`
- Web page: artifact slug `spacecube-basecamp` (titled exo\*space)
- This research companion: `~/workspace/your_files/exo-space-research/exo-space-research.md`

---

## 12. Appendix: glossary

Terms as used across the documents and the code. Where a definition is the code's or a document's own, it is theirs; glosses written for this file are marked as such.

| Term | Meaning |
|---|---|
| **MECO** | In `Universe.kt`, the post-launch gravity-suspension window: `LAUNCH_MECO = 2` — "how long to suspend gravity when launching" (code comment). In real rocketry, Main Engine Cut-Off; in Landroid it names the brief grace period in which a just-launched ship is not pulled back down. |
| **Eigengrau** | The dark grey `#16161D` (`Colors.Eigengrau`) used as Landroid's void background and planet fill. The word names the intrinsic colour perceived in total darkness; the palette extends it as Eigengrau2/3/4 (`#292936`, `#3C3C4F`, `#A7A7CA`). |
| **Ringfence** | `Universe.ringfence`: the `Container` constraint of radius `UNIVERSE_RANGE` (200,000) that keeps the ship inside the system; drawn as a dashed red circle (§5.5). |
| **JOB** | HUD label (`MainActivity.kt` Telemetry): the landed activity text generated by `Namer.describeActivity` for the current `Landing` — displayed as `JOB: <text>` next to `LND: <planet>`. |
| **BODIES** | HUD label: the count of explored planets over the system's total planets (`BODIES: <explored> / <total>`). Also the catalogue's per-planet entry label, `BODY:`. |
| **Catalogue** | The top-left HUD block (§5.6): STAR/CLASS/RADIUS/MASS/BODIES, then one BODY/TYPE/ATMO/FAUNA/FLORA block per explored planet. In exo\*space, the morning report's format model. |
| **Telemetry** | The bottom HUD block (THR/POS/VEL/ALT/LND/JOB), and the `Telemetry` composable that renders both HUD blocks. The autopilot has its own three-line telemetry (§5.8). |
| **Daily seed** | `dailySeed()` in `MainActivity.kt`: the calendar date packed as YEAR×10,000 + MONTH×100 + DAY, used as the universe seed when `RANDOM_SEED_TYPE = Daily` (§5.9). |
| **Bag / RandomTable** | The Namer's randomness primitives (`Randomness.kt`): a Bag draws without replacement and reshuffles when empty; a RandomTable selects by weight (§5.7). |
| **Landing** (constraint) | In code, a `Constraint` object binding ship to planet for the duration of a landing, carrying the JOB text and a 15-minute `Fuse`. Not to be confused with landing as an event — the event creates the constraint (§5.8). |
| **Fuse** | A countdown (`Physics.kt`) that makes its owner `Removable` on expiry; used for Landings and Sparks. |
| **Spacelane** | exo\*planets' movement abstraction: ships travel spacelanes between planets at their SPEED stat; intra-system distance is not modelled. |
| **Smoothstep** | A smooth 0→1 interpolation curve. Stardle uses "1-smoothstep" for mineral decline and "smoothstep" for colony growth; `Maths.kt` implements Perlin's version as `smooth`. |
| **Dave's Galaxy (DG)** | The daily-turn multiplayer 4X game cited as an inspiration in Spacecube Ho!, Stardle, the post-its, and exo\*planets (§3, §4). Stardle describes it as "like Spaceward Ho! but with a crude web UI and API access". |
| **SWH** | Spaceward Ho!, as abbreviated inside Stardle ("exhaustible, like SWH's 'Metal'"). The lineage's systems-level model and the source of the subtraction rule (§3.2). |
| **Dans' galaxy** | The post-its' name for the project line that runs Spacecube Ho! → Stardle → exo\*planets; exo\*planets gives its former name as "dans' galaxy 2". |
| **Sector** | Stardle: a division of void space whose contents are generated by the first ship to enter it. In the synthesis, a sector is identified with a seed (§5.9, §6). |
| **Turn phase** | One step of exo\*planets' fixed simultaneous-resolution pipeline (production, construction, flight, combat, colonization) — adapted by the synthesis as production, construction, flight, encounter, report. |
| **Homework** | The post-its' term of art (§3.3): any persistence/grind/skill-gap dynamic that prevents friends from continuing to play together. A design constraint, not a difficulty setting. |
| **Backpacks** | From the same passage: co-op carry capacity — "allow large backpacks to carry inexperienced players". In exo\*space, the shared base is the backpack (§6). |

---

*Compiled 2026-10-25 from the sources in §11. Quotes are verbatim from the exported document texts; code values are as read from the vendored files. Where a source was silent, this file says so in place.*
