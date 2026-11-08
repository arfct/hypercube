import { crewOf } from "./crew.js";
import * as K from "./catalog.js";
// Starter set known from the start (plan 56, Settled 4)
const STARTER_KNOWN = ["cockpit", "cargo", "wheels", "armor", "pad", "computer", "storage", "furnace", "generator"];
// Per-ship research record (pools across crew)
const recordOf = (state, shipId) => {
    const crew = crewOf(state, shipId);
    if (!crew)
        return { data: 0, known: [...STARTER_KNOWN], firsts: [] };
    return { data: crew.data, known: [...crew.known], firsts: [...crew.firsts] };
};
// Pool of Data across crewmates (plan 56, Settled 2)
export function poolOf(state, shipId) {
    const crew = crewOf(state, shipId);
    if (!crew)
        return 0;
    return crew.data;
}
// Known blocks for a ship (union of its own and crewmates')
export function knownFor(state, shipId) {
    const crew = crewOf(state, shipId);
    if (!crew)
        return new Set(STARTER_KNOWN);
    return new Set(crew.known);
}
// Learn a block: spends Data from the pool and adds to known
export function learn(state, ship, blockId) {
    const crew = crewOf(state, ship.id);
    if (!crew)
        return "NO CREW";
    const block = K.blockOf(blockId);
    if (!block.price)
        return `${block.name} IS ALREADY KNOWN`;
    const price = block.price;
    if (crew.data < price)
        return `NEEDS ${price - crew.data} MORE DATA`;
    if (crew.known.includes(blockId))
        return `${block.name} IS ALREADY KNOWN`;
    crew.data -= price;
    crew.known.push(blockId);
    return null;
}
// Credit Data to a crew (from firsts, samples, or Records)
export function credit(state, shipId, amount, reason) {
    const crew = crewOf(state, shipId);
    if (!crew)
        return;
    crew.data += amount;
    if (reason)
        state.log.push(`${reason}: +${amount} DATA`);
}
// Record a first (first time making/taking something)
export function noteFirst(state, shipId, itemName) {
    const crew = crewOf(state, shipId);
    if (!crew)
        return;
    const key = `FIRST ${itemName.toUpperCase()}`;
    if (crew.firsts.includes(key))
        return;
    crew.firsts.push(key);
}
// Check if a block is known for a ship
export function isKnown(state, shipId, blockId) {
    return knownFor(state, shipId).has(blockId);
}
// Get the price for learning a block (0 if already known or starter)
export function learnPrice(blockId) {
    const block = K.blockOf(blockId);
    if (!block.price)
        return 0;
    return block.price;
}
// Migration: seed known from unlocked (old world) or starter set
export function migrateResearch(state) {
    if (!state.crews || state.crews.length === 0)
        return;
    const crew = state.crews[0]; // default crew
    if (state.unlocked && state.unlocked.length > 0) {
        crew.known = [...new Set([...STARTER_KNOWN, ...state.unlocked])];
    }
    else {
        crew.known = [...STARTER_KNOWN];
    }
}
