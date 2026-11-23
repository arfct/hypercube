// The Records' texts (plan 11, step 5; plan 71, workstream G): what the log prints when a base's Computer reads a
// Record (sim/research.ts). Each is a title and one to three lines in the Chronicle's voice, under 240 characters.
// The source is lore/records.md; scripts/check-catalog.mjs fails when the two differ, so change both together.
import { hashSeed } from "./rng.js";

export type RecordText = { title: string; text: string };
export const RECORDS: RecordText[] = [
  { title: "FROM THE SHIPS", text: "Every ship that docked at Alexandria was searched for books. The books were copied, and the owner sailed on with the copy. The shelf-mark on each original reads FROM THE SHIPS." },
  { title: "THE RULE OF COPIES", text: "The Keeper of W1 wrote: \"No work shall be held in fewer than three houses, and no two of the three under one king.\" The Catalogue's entry for that Keeper reads NAME: NOT RECORDED." },
  { title: "THE ROLL OF MASTERS", text: "The Daqin House keeps the roll of its masters who took their own elixir, with the age at death written beside each name. The Third Archive's copy runs to W1790. Nobody has lived longer for drinking anything." },
  { title: "RIGHT IN THE NUMBER", text: "Eratosthenes wrote the Earth's girth as two hundred and fifty thousand stadia. The Road Survey set a gnomon at every milestone and found the folds. The margin of his book reads: right in the number, wrong in the shape." },
  { title: "THE FIRE-DRUG", text: "In about W690 Lu of the Red Hill and Dorotheos of Alexandria ground saltpetre with sulfur and charcoal. The mixture burned the workshop to the ground. The entry reads: BURNS WITH ITS OWN AIR. BURNS UNDER WATER." },
  { title: "THE BOOK OF FALLS", text: "The Book of Falls was opened in W720, and every shot since is written in it. Rohini of the Taxila House is the thirty-second entry under CREWS. The Taxila House reads the thirty-one names above hers aloud each year." },
  { title: "MATTER: EARTH", text: "In W1545 a Furnace crew of three landed on the Moon. Two of them walked on it and the third kept the ship. They came home with a hold of rock, and the Readers filed it as MATTER: EARTH." },
  { title: "THE EMPTY TANKS", text: "On the way home from the Moon in W1545 the crew opened their empty tanks to the sky above the Moon's sphere. The tanks held a pale vapour the assay could not place. The vapour was quintessence." },
  { title: "FIVE SHIPS", text: "In W1567 five ships left to round the spheres, out past Saturn and home by the far side of the Sun. One came back, in W1570, with eighteen of the crew that had sailed." },
  { title: "THE FIRST THROW", text: "In W1580 the Furnace burned quintessence in a vessel of the Art with a ship inside it, and the ship was gone. Forty days later the ship's lamp was seen beside a star of the eighth sphere." },
  { title: "THE FIRST HOUSE", text: "The first House beyond the Sun was founded in W1600. Its first report came home by lamp and reads in full: MATTER: AS AT HOME. NOTE: THE ART WORKS. WORLDS ARE SOLIDS." },
  { title: "THE RULE OF PROOF", text: "In W1624 a glass recipe proven at home was worked at the second House, and its vapour killed forty of the sixty people there. The Readers wrote: \"Nothing is shelved in a House that has not been proven on that House's matter.\"" },
  { title: "THE GLOW", text: "From every world in the Firmament a red-gold glow stands in the sky toward the centre. The first House saw it the night it landed and named it the Athanor. The Readers' entry for the place reads STATUS: NOT VISITED." },
  { title: "FOUR EXPEDITIONS", text: "The Furnace has sent four expeditions toward the Athanor. Two of the four came back. The Furnace has not published what they found, and the Readers keep all four in the Book of Falls." },
  { title: "THE BLANK ROW", text: "The Ledger writes a rate once and does not change it. Its Tables have a row for the throw home to the Sun, which would take more quintessence than any House has gathered. The row reads ROW: THROW, TO THE SUN. RATE:" },
  { title: "THE LAMP", text: "The last throw from the Sun landed in W1760. Lamp signals came through the sighting tubes for thirty years after, a Catalogue entry at a time. In W1790 the Earth's lamp did not answer. The Readers filed it." },
  { title: "LOG OF A FOUNDING", text: "The Furnace stood on day 40 and the copper recipe was proven on day 52. On day 212 two of the crew flew over the range at the face's edge for ore, and one came back. The log ends on day 214." },
  { title: "A PLATE FROM A RUIN", text: "The plate is in the Art's symbols, with no Common Names beside them. By the concordance it is a recipe: lead, vitriol and weeks of heat. Every House works the same recipe. The ruin is in no catalogue." },
  { title: "THE SIGNAL", text: "A lamp on a moon's face flashes in a code the Ledger does not hold. A Surveyor showed it her first Catalogue entry. The lamp sent the entry back, field for field. The Readers filed both under SIGNALS." },
  { title: "REPORT ANY USE OF A TOOL", text: "Smoke-eaters come to loose ore, to a running Extractor and to a House that is growing. None has been seen to use a tool. The note under every FAUNA entry reads NOTE: REPORT ANY USE OF A TOOL." },
];

// The Record a read gives: one of the library, chosen from the world's seed, the base and the second of the read, so
// every player in the world reads the same one and a save replays it. Nothing is stored, so a Record can come twice.
export function recordFor(seed: string, base: string, t: number): RecordText {
  return RECORDS[hashSeed(`${seed}:record:${base}:${Math.floor(t)}`) % RECORDS.length];
}
// The log's line for it: the title, then the text.
export function recordLine(r: RecordText): string { return `${r.title}. ${r.text}`; }
