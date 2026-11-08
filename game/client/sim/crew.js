const up = (s) => s.toUpperCase();
export function newCrew(id, founder, home) {
    return { id, name: founder.name.toUpperCase(), founder: founder.id, home, members: [founder.id],
        data: 0, known: [], firsts: [], standing: {}, visited: new Set(), foundedAt: 0 };
}
export function defaultCrewName(homeBody) { return up(homeBody); }
// Crew lookup
const crewsOf = (state) => {
    const m = new Map();
    for (const c of state.crews)
        m.set(c.id, { ...c, visited: new Set(c.visited) });
    return m;
};
const setCrews = (state, map) => {
    state.crews = [...map.values()].map((c) => ({ ...c, visited: new Set(c.visited) }));
};
export function crewOf(state, shipId) {
    return state.crews.find((c) => c.members.includes(shipId));
}
export function crewById(state, id) {
    return state.crews.find((c) => c.id === id);
}
// Joining a crew: ship moves to the new crew's members, and if not in reach of its home,
// is moved to the landing site. Cargo is kept.
export function joinCrew(state, ship, crew) {
    const old = crewOf(state, ship.id);
    if (old && old.id === crew.id)
        return null; // already in this crew
    // Remove from old crew
    if (old) {
        const idx = old.members.indexOf(ship.id);
        if (idx >= 0)
            old.members.splice(idx, 1);
    }
    // Add to new crew
    if (!crew.members.includes(ship.id))
        crew.members.push(ship.id);
    ship.crew = { crewId: crew.id };
    // Move to landing site if not in reach (simplified - just set surface)
    const inReach = ship.surface === `${crew.home.body}:${crew.home.face}`;
    if (!inReach) {
        ship.surface = `${crew.home.body}:${crew.home.face}`;
        ship.face = crew.home.face;
        ship.landed = null;
        ship.holding = null;
    }
    return null;
}
// Rename crew (only founder can rename)
export function renameCrew(state, ship, crew, rawName) {
    if (crew.founder !== ship.id)
        return `ONLY ${up(crew.name)} RENAME IT`;
    const name = rawName.trim().toUpperCase();
    if (!name || name.length > 20)
        return "NAME: 1 TO 20 LETTERS";
    if (name === crew.name)
        return null;
    // Check uniqueness
    if (state.crews.some((c) => c.id !== crew.id && c.name === name))
        return `${name} IS TAKEN`;
    crew.name = name;
    return null;
}
// Crewmates: all ships in the same crew
export function crewmatesOf(state, shipId) {
    const crew = crewOf(state, shipId);
    if (!crew)
        return new Set();
    const set = new Set();
    for (const id of crew.members)
        if (id !== shipId)
            set.add(id);
    return set;
}
// Migration from old world (v20 to v21): every ship into default crew, every base to that crew
export function migrateCrews(state) {
    if (state.crews && state.crews.length > 0)
        return; // already migrated
    const defaultHome = { sector: state.galaxy.home, body: "p1", face: 0, site: [64, 64] };
    const defaultCrew = newCrew("crew-default", { id: "migrate-founder", name: "WORLD" }, defaultHome);
    // Put every ship in the default crew
    for (const ship of state.ships) {
        if (!defaultCrew.members.includes(ship.id))
            defaultCrew.members.push(ship.id);
        ship.crew = { crewId: defaultCrew.id };
    }
    // Migrate standing from trade.ts (per ship name per base to per crew)
    if (state.trade?.standing) {
        for (const [shipName, baseStanding] of Object.entries(state.trade.standing)) {
            for (const [baseId, standing] of Object.entries(baseStanding)) {
                const key = `${shipName}:${baseId}`;
                defaultCrew.standing[key] = standing;
            }
        }
    }
    // Migrate fog from surfaces (per ship to per crew)
    for (const [key, surface] of Object.entries(state.surfaces)) {
        if (surface.revealed) {
            const crewRevealed = {};
            for (const [shipId, bits] of Object.entries(surface.revealed)) {
                if (crewRevealed[defaultCrew.id]) {
                    crewRevealed[defaultCrew.id] = crewRevealed[defaultCrew.id] + bits;
                }
                else {
                    crewRevealed[defaultCrew.id] = bits;
                }
            }
            surface.revealed = crewRevealed;
        }
    }
    // Migrate unlocked to known for each ship (will be converted to crew known)
    if (state.unlocked && state.unlocked.length > 0) {
        defaultCrew.known = [...state.unlocked];
    }
    state.crews = [defaultCrew];
    state.defaultCrew = defaultCrew.id;
}
// v20 to v21 migration wrapper
export function migrateWorld(state) {
    migrateCrews(state);
}
// Create the default crew for a new world (plan 57)
export function createDefaultCrew(state, seed) {
    if (state.crews && state.crews.length > 0)
        return; // already created
    const homePlanet = "p1"; // plan 22's home planet name
    const defaultHome = { sector: state.galaxy.home, body: homePlanet, face: 0, site: [64, 64] };
    const defaultCrew = newCrew("crew-default", { id: "world-founder", name: homePlanet }, defaultHome);
    // Starter known set (plan 56)
    defaultCrew.known = ["cockpit", "cargo", "wheels", "armor", "pad", "computer", "storage", "furnace", "generator"];
    state.crews = [defaultCrew];
    state.defaultCrew = defaultCrew.id;
}
