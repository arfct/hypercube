# Universes

Written 2026-11-21, from Nicholas's request in the exo-space thread: support several universes, let people join one or start a fresh one, give each a name drawn from its home universe, and put it in the URL so a link is an invitation. No protection for now. Amended the same day: a universe is joined by a six-letter code, with a title before it in the URL. Builds on plan 03 (one Durable Object per world) and plan 45 (a handle is the ship's name in every world).

## Settled

1. **A universe is a world.** `/w/<segment>` serves the client, which opens `/parties/world/<name>`; the Worker routes that to the Durable Object named `<name>`, and `createWorld(name)` seeds the galaxy from it. This was true before this plan; what it adds is the code, the title and the way in. `/` still redirects to `/w/home`.
2. **The name rule is unchanged.** `WORLD_NAME_RE` (`sim/inbound.ts`), 1 to 32 of `A-Z a-z 0-9 _ -`, holds on the page, the socket and the agent tools.
3. **Accounts carry across.** A handle is the ship's name in every universe; each universe gives an account its own ship, crew and progress the first time it connects (plan 45, plan 57). Nothing in storage moves.

## Decided here

1. **A universe is named by a join code: six letters.** The code is the world's name, so it is the Durable Object and the seed. Codes are lower case in URLs and storage and shown in capitals; typed codes ignore case and spaces. 26^6 is 308,915,776 codes.
2. **The URL puts a title before the code.** `/w/<title>-<code>`, as `/w/cuckoo-upsilon-s-826-abcdef`. The title is the universe's own home star's name as a slug (`worldTitle`, `sim/worldname.ts`: lower case, every run of other characters one dash, cut at a dash to 25 characters), so it is computed from the code and needs no storage. The Worker redirects a code with no title or the wrong one to its title, keeping the query (`/w/ABCDEF?join=q` goes to `/w/cuckoo-upsilon-s-826-abcdef?join=q`); the client reads the world from the segment's last part (`worldFromPath`).
3. **Worlds named before codes keep their names.** A segment whose last dash-separated part is not six letters is a world name as it is: `home`, `mcp-live`, the test worlds. A legacy name ending in a six-letter word (`red-planet`) now reads as the code `planet`.
4. **The way in is Settings.** Settings opens on a Universe section: the link to this universe with a copy button, its join code, a field that takes a code, a title-code or a whole pasted link with Join (the row shows the universe it opens, or `NOT A CODE`), New universe with the title and code it will make (a fresh random code each time Settings opens), and the universes this device has opened, newest first (`localStorage` `exo.universes`, six at most). Joining or starting reloads the page at the new URL. Crew invite links (plan 57) use the titled URL.
5. **A link says where it leads.** The sign-in gate shows `UNIVERSE <title> · CODE <CODE>` under the wordmark, and the tab's title is the universe's title everywhere but `home`.
6. **No protection.** Anyone with a code can join that universe; there is no listing, password or owner. Codes are drawn at random in the browser and are not checked for words.

## Open

1. Whether a public list of active universes (a D1 row per world with its last save and player count) is wanted, to find a universe without a code.
2. Whether crew invites should offer New universe beside the link, for a group that wants to start together.
3. Whether codes should leave out letters that read alike or spell words.

## Verified

`scripts/worldname-path.mjs` checks titles, paths, reading a segment back, finding a code in typed text and links, and that 5000 random codes are six letters, mostly distinct and give paths of 32 characters or fewer that read back as the code. `scripts/client-live.mjs` checks on the desktop and the phone that Settings shows the link and a title and code for a new universe, that the gate names the universe, that a typed code and a pasted link show the universe they join and a bad one shows `NOT A CODE`, that a code with no title or the wrong one redirects to its title, and that the code field's touch target is 44 px or more.
