# Session and the away log

## Settled

- A tab left open does not keep the world alive: the server cuts a connection idle for 10 minutes (no input; pings do not count) and the client leaves after 8 minutes idle or 2 minutes hidden, showing a rejoin; the world stops ticking with its last connection and fast-forwards on the next wake.

- Drop in, send a ship, come home, drop out. No turn, no deadline (page sections 01 and 04).
- The away log on drop-in: who was on, what they built, what scratched the hull; your ship's order and result; what happened in the dark. Written in Landroid's catalog format, uppercase `KEY:` lines, lavender on eigengrau, flicker on load (section 04; [AGENTS.md](../AGENTS.md)).
- The Namer writes the JOB line and the planet descriptions, so the log writes itself (section 06).
- An order can outlast a session; nothing you built goes anywhere (section 04).
- The screensaver becomes the spectator view: the base at night, whoever is on flying around it (section 06). Spectator view is v1 (section 08).
- No progress notifications: a nag in a drop-in game (section 06).

Standing orders, the kind that outlast every session, are [17-drones-and-standing-orders.md](17-drones-and-standing-orders.md), with their log lines.

## Open

1. Which events make a log line, and which are noise. The sample has eight kinds: welded, laid frames, claimed, extractor online, ore drifting, landed with a JOB, ship order and result, turret logged.
2. How long the log is: since your last visit, or the last N lines, or both.
3. Whether the log is per base (the page: your home base) or per player across bases.
4. Whether the log is generated from the event stream at read time or written as events happen.
5. What the spectator view shows when nobody is on and whether it is a client mode or a page.

## Proposed

1. The eight kinds in the sample, and no more until one is missed in play. Each is a sim event with a template; the Namer fills the flavour.
2. Since your last visit, capped at 40 lines, oldest dropped first with a `+N MORE` line.
3. Per home base, with one section per other base you have welded on.
4. Generated at read time from the event stream in the state (plan 03), so the format can change without rewriting history.
5. A client mode: the map zoom with the camera on the home base, orders hidden, following any ship that moves. The same thing on a page is the group's Discord embed later, not v1.

## Depends on

- Plan 03 for the event stream.
- Plans 30, 22, 23 and 40 for the events themselves.

## Exit test

- The S2 world producing the page's sample log, line for line, from a scripted session of two players.
- A third player who was away for 19 hours sees the log on connect, in the catalog style, with the flicker.
- The spectator mode running on a Mac with nobody else on, showing the base and an Autopilot ship on an order.
