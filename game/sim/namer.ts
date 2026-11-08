// A small word-bag namer in the style of Landroid's Namer.kt: system names from a constellation
// plus optional suffix, letter and number; planets as TYPE, ATMO, FAUNA, FLORA lines.
import { Bag, type Rng } from "./rng.js";

// TYPE, ATMO, FAUNA and FLORA bags: a trimmed Landroid set, kept as it was because a planet's TYPE
// words pick its surface type (surface.ts TYPE_WORDS) and so its ores.
const PLANET_DESCRIPTORS = ["earthy", "swamp", "frozen", "grassy", "arid", "tessellated", "hollow", "burned-out", "hemispherical", "plastic", "bucolic", "volcanic", "tidal", "glassy", "mossy", "salt", "cratered", "ringed"];
const ANY_DESCRIPTORS = ["silly", "dangerous", "fungible", "bespoke", "artisanal", "milquetoast", "heliotrope", "low-carb", "100% cotton", "boot-cut", "sous-vide", "overengineered", "inexplicable", "unlicensed", "quilted", "load-bearing"];
const LIFE_DESCRIPTORS = ["passive-aggressive", "yodeling", "cattywampus", "spatchcocked", "rotisserie", "shy", "nasty", "brutish", "cubic", "higher-order", "cantankerous", "bonsai", "psychic", "farm-to-table", "migratory", "nocturnal", "luminous"];
const ATMO_DESCRIPTORS = ["toxic", "breathable", "radioactive", "stormy", "soup", "minty", "clammy", "breezy", "contaminated", "temperate", "thin", "humid", "static"];
const PLANET_TYPES = ["planet", "planetoid", "moon", "centaur", "asteroid", "space garbage", "detritus", "planemo", "ploonet", "exoplanet"];
// System names: Landroid's own bags (Android 14 EasterEgg, res/values/landroid_strings.xml, Apache
// 2.0), verbatim. The LEGACY_ bags are the earlier trimmed set; their draws still pace the sector's
// generator (see Namer.nameSystem), so every seed's stars, planets and orbits stay as they were.
const CONSTELLATIONS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces", "Andromeda", "Cygnus", "Draco", "Alcor", "Calamari", "Cuckoo", "Neko", "Monoceros", "Norma", "Abnorma", "Morel", "Redlands", "Cupcake", "Donut", "Eclair", "Froyo", "Gingerbread", "Honeycomb", "Icecreamsandwich", "Jellybean", "Kitkat", "Lollipop", "Marshmallow", "Nougat", "Oreo", "Pie", "Quincetart", "Redvelvetcake", "Snowcone", "Tiramisu", "Upsidedowncake", "Vanillaicecream", "Android", "Binder", "Campanile", "Dread"];
const CONSTELLATIONS_RARE = ["Jandycane", "Zombiegingerbread", "Astro", "Bender", "Flan", "Untitled-1", "Expedit", "Petit Four", "Worcester", "Xylophone", "Yellowpeep", "Zebraball", "Hutton", "Klang", "Frogblast", "Exo", "Keylimepie", "Nat", "Nrp"];
const SUFFIXES = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta", "Iota", "Kappa", "Lambda", "Mu", "Nu", "Xi", "Omicron", "Pi", "Rho", "Sigma", "Tau", "Upsilon", "Phi", "Chi", "Psi", "Omega", "Prime", "Secundo", "Major", "Minor", "Diminished", "Augmented", "Ultima", "Penultima", "Mid", "Proxima", "Novis", "Plus"];
const SUFFIXES_RARE = ["Serif", "Sans", "Oblique", "Grotesque", "Handtooled", "III “Trey”", "Alfredo", "2.0", "(Final)", "(Final (Final))", "(Draft)", "Con Carne"];
const LEGACY_CONSTELLATIONS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces", "Andromeda", "Cygnus", "Draco", "Alcor", "Calamari", "Cuckoo", "Neko", "Donut", "Eclair", "Froyo", "Honeycomb", "Nougat", "Oreo", "Tiramisu"];
const LEGACY_CONSTELLATIONS_RARE = ["Jandycane", "Zombiegingerbread", "Bender", "Untitled-1", "Petit Four", "Frogblast", "Exo", "Keylimepie"];
const LEGACY_SUFFIXES = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta", "Prime", "Secundo", "Major", "Minor", "Diminished", "Augmented", "Ultima", "Penultima", "Proxima", "Plus"];
const LEGACY_SUFFIXES_RARE = ["Serif", "Sans", "Grotesque", "Handtooled", "Alfredo", "2.0", "(Final)", "(Final (Final))", "(Draft)", "Con Carne"];
const DELIMITERS: [number, string][] = [[15, " "], [3, "-"], [1, "_"], [1, "/"], [1, "."], [1, "*"], [1, "^"], [1, "#"]];

// Landroid's delimiters for names, with its rare curse.
const NAME_DELIMITERS: [number, string][] = [...DELIMITERS, [0.1, "(^*!%@##!!"]];

const SUFFIX_PROB = 0.75, LETTER_PROB = 0.3, NUMBER_PROB = 0.3, RARE_PROB = 0.05;

export class Namer {
  private planet = new Bag(PLANET_DESCRIPTORS);
  private any = new Bag(ANY_DESCRIPTORS);
  private life = new Bag(LIFE_DESCRIPTORS);
  private atmo = new Bag(ATMO_DESCRIPTORS);
  private types = new Bag(PLANET_TYPES);
  private names = { constellations: new Bag(CONSTELLATIONS), rare: new Bag(CONSTELLATIONS_RARE), suffixes: new Bag(SUFFIXES), suffixesRare: new Bag(SUFFIXES_RARE) };
  private legacy = { constellations: new Bag(LEGACY_CONSTELLATIONS), rare: new Bag(LEGACY_CONSTELLATIONS_RARE), suffixes: new Bag(LEGACY_SUFFIXES), suffixesRare: new Bag(LEGACY_SUFFIXES_RARE) };

  private table(rng: Rng, main: Bag<string>): string {
    return (rng.next() < 0.75 ? main : this.any).pull(rng);
  }
  private delimiter(rng: Rng, table = DELIMITERS): string {
    const total = table.reduce((s, d) => s + d[0], 0);
    let roll = rng.next() * total;
    for (const [w, d] of table) { roll -= w; if (roll <= 0) return d; }
    return " ";
  }
  describePlanet(rng: Rng): string { return `${this.table(rng, this.planet)} ${this.types.pull(rng)}`; }
  describeLife(rng: Rng): string { return this.table(rng, this.life); }
  describeAtmo(rng: Rng): string { return this.table(rng, this.atmo); }
  // A system's name, drawn from `names` (its own generator) as Landroid's Namer.nameSystem does,
  // rare second suffix and all. The sector's generator `rng` still makes the earlier namer's draws
  // with the LEGACY_ bags, so what it generates after the name is what it always was.
  nameSystem(rng: Rng, names: Rng = rng): string {
    const b = this.legacy;
    (rng.next() < RARE_PROB ? b.rare : b.constellations).pull(rng);
    if (rng.next() <= SUFFIX_PROB) { this.delimiter(rng); (rng.next() < RARE_PROB ? b.suffixesRare : b.suffixes).pull(rng); }
    if (rng.next() <= LETTER_PROB) { this.delimiter(rng); rng.int(0, 25); }
    if (rng.next() <= NUMBER_PROB) { this.delimiter(rng); rng.int(2, 5038); }
    const n = this.names, r = names;
    let name = (r.next() < RARE_PROB ? n.rare : n.constellations).pull(r);
    if (r.next() <= SUFFIX_PROB) {
      name += this.delimiter(r, NAME_DELIMITERS) + (r.next() < RARE_PROB ? n.suffixesRare : n.suffixes).pull(r);
      if (r.next() <= RARE_PROB) name += " " + n.suffixesRare.pull(r);
    }
    if (r.next() <= LETTER_PROB) { name += this.delimiter(r, NAME_DELIMITERS) + String.fromCharCode(65 + r.int(0, 25)); if (r.next() <= RARE_PROB) name += this.delimiter(r, NAME_DELIMITERS); }
    if (r.next() <= NUMBER_PROB) name += this.delimiter(r, NAME_DELIMITERS) + r.int(2, 5038);
    return name;
  }
}
