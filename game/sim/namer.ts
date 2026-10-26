// A small word-bag namer in the style of Landroid's Namer.kt: system names from a constellation
// plus optional suffix, letter and number; planets as TYPE, ATMO, FAUNA, FLORA lines.
import { Bag, type Rng } from "./rng.js";

const PLANET_DESCRIPTORS = ["earthy", "swamp", "frozen", "grassy", "arid", "tessellated", "hollow", "burned-out", "hemispherical", "plastic", "bucolic", "volcanic", "tidal", "glassy", "mossy", "salt", "cratered", "ringed"];
const ANY_DESCRIPTORS = ["silly", "dangerous", "fungible", "bespoke", "artisanal", "milquetoast", "heliotrope", "low-carb", "100% cotton", "boot-cut", "sous-vide", "overengineered", "inexplicable", "unlicensed", "quilted", "load-bearing"];
const LIFE_DESCRIPTORS = ["passive-aggressive", "yodeling", "cattywampus", "spatchcocked", "rotisserie", "shy", "nasty", "brutish", "cubic", "higher-order", "cantankerous", "bonsai", "psychic", "farm-to-table", "migratory", "nocturnal", "luminous"];
const ATMO_DESCRIPTORS = ["toxic", "breathable", "radioactive", "stormy", "soup", "minty", "clammy", "breezy", "contaminated", "temperate", "thin", "humid", "static"];
const PLANET_TYPES = ["planet", "planetoid", "moon", "centaur", "asteroid", "space garbage", "detritus", "planemo", "ploonet", "exoplanet"];
const CONSTELLATIONS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces", "Andromeda", "Cygnus", "Draco", "Alcor", "Calamari", "Cuckoo", "Neko", "Donut", "Eclair", "Froyo", "Honeycomb", "Nougat", "Oreo", "Tiramisu"];
const CONSTELLATIONS_RARE = ["Jandycane", "Zombiegingerbread", "Bender", "Untitled-1", "Petit Four", "Frogblast", "Exo", "Keylimepie"];
const SUFFIXES = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta", "Prime", "Secundo", "Major", "Minor", "Diminished", "Augmented", "Ultima", "Penultima", "Proxima", "Plus"];
const SUFFIXES_RARE = ["Serif", "Sans", "Grotesque", "Handtooled", "Alfredo", "2.0", "(Final)", "(Final (Final))", "(Draft)", "Con Carne"];
const DELIMITERS: [number, string][] = [[15, " "], [3, "-"], [1, "_"], [1, "/"], [1, "."], [1, "*"], [1, "^"], [1, "#"]];

const SUFFIX_PROB = 0.75, LETTER_PROB = 0.3, NUMBER_PROB = 0.3, RARE_PROB = 0.05;

export class Namer {
  private planet = new Bag(PLANET_DESCRIPTORS);
  private any = new Bag(ANY_DESCRIPTORS);
  private life = new Bag(LIFE_DESCRIPTORS);
  private atmo = new Bag(ATMO_DESCRIPTORS);
  private types = new Bag(PLANET_TYPES);
  private constellations = new Bag(CONSTELLATIONS);
  private constellationsRare = new Bag(CONSTELLATIONS_RARE);
  private suffixes = new Bag(SUFFIXES);
  private suffixesRare = new Bag(SUFFIXES_RARE);

  private table(rng: Rng, main: Bag<string>): string {
    return (rng.next() < 0.75 ? main : this.any).pull(rng);
  }
  private delimiter(rng: Rng): string {
    const total = DELIMITERS.reduce((s, d) => s + d[0], 0);
    let roll = rng.next() * total;
    for (const [w, d] of DELIMITERS) { roll -= w; if (roll <= 0) return d; }
    return " ";
  }
  describePlanet(rng: Rng): string { return `${this.table(rng, this.planet)} ${this.types.pull(rng)}`; }
  describeLife(rng: Rng): string { return this.table(rng, this.life); }
  describeAtmo(rng: Rng): string { return this.table(rng, this.atmo); }
  nameSystem(rng: Rng): string {
    let name = (rng.next() < RARE_PROB ? this.constellationsRare : this.constellations).pull(rng);
    if (rng.next() <= SUFFIX_PROB) {
      name += this.delimiter(rng) + (rng.next() < RARE_PROB ? this.suffixesRare : this.suffixes).pull(rng);
    }
    if (rng.next() <= LETTER_PROB) name += this.delimiter(rng) + String.fromCharCode(65 + rng.int(0, 25));
    if (rng.next() <= NUMBER_PROB) name += this.delimiter(rng) + rng.int(2, 5038);
    return name;
  }
}
