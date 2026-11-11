# Face crossing

Stage 2 of [plan 36](36-tech-tree.md) is the home planet's other faces, reached over the mountain ranges by a ship with a Flight engine Mk2 (this plan's "Flight thruster"; its "T1 Thruster" is the Flight engine, and the refusal reads `NEEDS A FLIGHT ENGINE MK2`; plan 36 has the names). [Plan 54](54-face-surfaces.md) left the face's edge a wall "until crossing exists". This plan sets the crossing: what may cross, where it comes out, and how an order reaches a field on another face.

## Summary

A ship flying with a Flight thruster (or any thruster above it) that reaches its face's edge comes out on the face across that edge, at the same point of the body, keeping its heading across the fold. Nothing else crosses: driving, T1 flight and the figures stop at the edge as today. An order to a target on another face of the same body flies to the shared edge and crosses, one face at a time. Every surface is already filed by body and face, so a crossing changes the ship's `face` and its position and nothing else.

## Settled

1. **Who crosses.** A ship in `fly` mode whose best thruster is a Flight thruster or above (plan 36, Reach). A ship on Wheels or T1 Thrusters is refused range cells with `NEEDS A FLIGHT THRUSTER` before it gets near the edge.
2. **Where it comes out.** The sim maps the point just past the edge to the body's surface direction (`cellDirection`, extended past the polygon) and back to the face that direction meets (`faceCellAlong`); the ship lands in that face's cells on the nearest cell open to flight, at least one cell inside the polygon. Plan 54's ranges agree on both sides of an edge, so the ship comes out over the matching range.
3. **Heading.** The ship's heading is turned by the angle between the two faces' frames along the shared edge, so a ship flying straight at the edge flies straight away from it on the other side. Speed is kept.
4. **Which face.** The face across edge k is `across[k]` (`sim/faces.ts`); the mapping in 2 gives the same face and is the one used, so an edge's corner never puts a ship on a third face it does not touch.
5. **Orders across faces.** `canGo` to a field, base or the body on another face of the same body (the ship on the surface, flying) is allowed for a crossing ship and refused for others with `NEEDS A FLIGHT THRUSTER`. The autopilot flies to the point of the shared edge nearest the target and crosses; from a face not adjacent to the target's, it takes the adjacent face whose centroid is nearest the target's face and repeats. The client's existing goto is the interface; no new control is drawn.
6. **The message.** `{ type: "cross", edge: k }` crosses edge k when the ship is a crossing ship in `fly` mode within 2 cells of that edge; otherwise it is refused with `NEEDS A FLIGHT THRUSTER`, `ONLY WHILE FLYING` or `NOT AT THE EDGE`. Flying into the edge under manual control sends nothing: the tick crosses. The message exists for scripts, agents (plan 53) and the autopilot.
7. **What a crossing touches.** `ship.face`, `ship.x`, `ship.y`, `ship.heading` and its Bolo-tank state (`brad`, `speed`). Fog is revealed on the new face by the usual band. A log line, `<SHIP> crossed to face <n> of <BODY>`, only the first time a crew reaches a face.
8. **Bases and fields** stay where they are. Found works on any face as it does on the landing face (plan 54's spacing applies per surface).
9. **Passes** (plan 54) are closed: the range is unbroken on every edge (amended 2026-11-08), so a driving ship never reaches the edge and only flight crosses.

## Depends on

- Plan 54 for faces, cells, ranges and passes.
- Plan 36 for the thruster that crosses.
- Plan 12 for the surface flight model; plan 53 for agents' messages.

## Exit test

- On a seed's home planet, a ship with a Flight thruster flying straight at an edge comes out on `across[k]`, inside the polygon, within one cell of the point the mapping gives, with its heading continuous across the fold (the angle to the edge's normal the same on both sides).
- A ship with T1 Thrusters is refused the range with `NEEDS A FLIGHT THRUSTER`; a ship on Wheels stops at the range.
- `cross` from 10 cells inside the edge is refused with `NOT AT THE EDGE`; from 1 cell it crosses.
- An order to a Lead ore field two faces away arrives with a crossing ship and is refused for a T1 ship.
- `scripts/crossing-path.mjs` runs these and is in `npm test`.

## Built

Built as written; `scripts/crossing-path.mjs` passes in the fast tier (plan 64's runner finds it by name, so it runs in CI too). Nothing is open.
