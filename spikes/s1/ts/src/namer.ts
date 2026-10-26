// Namer.kt: names and flavour text drawn from the word bags in strings.ts.
import type { Random } from "./kotlinRandom.ts";
import { Bag, RandomTable } from "./randomness.ts";
import { strings } from "./strings.ts";
import { f } from "./vec2.ts";

export const SUFFIX_PROB = f(0.75);
export const LETTER_PROB = f(0.3);
export const NUMBER_PROB = f(0.3);
export const RARE_PROB = f(0.05);

export interface Describable {
  description: string;
  atmosphere: string;
  flora: string;
  fauna: string;
}

const TEMPLATE_REGEX = /\{(flora|fauna|planet|atmo)\}/g;

export class Namer {
  private readonly planetDescriptors = new Bag(strings.baklava_planet_descriptors);
  private readonly lifeDescriptors = new Bag(strings.baklava_life_descriptors);
  private readonly anyDescriptors = new Bag(strings.baklava_any_descriptors);
  private readonly atmoDescriptors = new Bag(strings.baklava_atmo_descriptors);

  private readonly planetTypes = new Bag(strings.baklava_planet_types);
  private readonly constellations = new Bag(strings.baklava_constellations);
  private readonly constellationsRare = new Bag(strings.baklava_constellations_rare);
  private readonly suffixes = new Bag(strings.baklava_star_suffixes);
  private readonly suffixesRare = new Bag(strings.baklava_star_suffixes_rare);

  private readonly planetTable = new RandomTable<Bag<string>>([
    [f(0.75), this.planetDescriptors],
    [f(0.25), this.anyDescriptors],
  ]);
  private readonly lifeTable = new RandomTable<Bag<string>>([
    [f(0.75), this.lifeDescriptors],
    [f(0.25), this.anyDescriptors],
  ]);
  private readonly constellationsTable = new RandomTable<Bag<string>>([
    [RARE_PROB, this.constellationsRare],
    [f(1 - RARE_PROB), this.constellations],
  ]);
  private readonly suffixesTable = new RandomTable<Bag<string>>([
    [RARE_PROB, this.suffixesRare],
    [f(1 - RARE_PROB), this.suffixes],
  ]);
  private readonly atmoTable = new RandomTable<Bag<string>>([
    [f(0.75), this.atmoDescriptors],
    [f(0.25), this.anyDescriptors],
  ]);
  private readonly delimiterTable = new RandomTable<string>([
    [15, " "],
    [3, "-"],
    [1, "_"],
    [1, "/"],
    [1, "."],
    [1, "*"],
    [1, "^"],
    [1, "#"],
    [f(0.1), "(^*!%@##!!"],
  ]);

  private readonly activities = new Bag(strings.baklava_activities);
  private readonly floraGenericPlurals = new Bag(strings.baklava_flora_generic_plurals);
  private readonly faunaGenericPlurals = new Bag(strings.baklava_fauna_generic_plurals);
  private readonly atmoGenericPlurals = new Bag(strings.baklava_atmo_generic_plurals);

  describePlanet(rng: Random): string {
    return this.planetTable.roll(rng).pull(rng) + " " + this.planetTypes.pull(rng);
  }

  describeLife(rng: Random): string {
    return this.lifeTable.roll(rng).pull(rng);
  }

  nameSystem(rng: Random): string {
    let parts = this.constellationsTable.roll(rng).pull(rng);
    if (rng.nextFloat() <= SUFFIX_PROB) {
      parts += this.delimiterTable.roll(rng);
      parts += this.suffixesTable.roll(rng).pull(rng);
      if (rng.nextFloat() <= RARE_PROB) parts += " " + this.suffixesRare.pull(rng);
    }
    if (rng.nextFloat() <= LETTER_PROB) {
      parts += this.delimiterTable.roll(rng);
      parts += String.fromCharCode(65 + rng.nextIntRange(0, 26));
      if (rng.nextFloat() <= RARE_PROB) parts += this.delimiterTable.roll(rng);
    }
    if (rng.nextFloat() <= NUMBER_PROB) {
      parts += this.delimiterTable.roll(rng);
      parts += String(rng.nextIntRange(2, 5039));
    }
    return parts;
  }

  describeAtmo(rng: Random): string {
    return this.atmoTable.roll(rng).pull(rng);
  }

  floraPlural(rng: Random): string {
    return this.floraGenericPlurals.pull(rng);
  }

  faunaPlural(rng: Random): string {
    return this.faunaGenericPlurals.pull(rng);
  }

  atmoPlural(rng: Random): string {
    return this.atmoGenericPlurals.pull(rng);
  }

  describeActivity(rng: Random, target: Describable | null): string {
    return this.activities.pull(rng).replace(TEMPLATE_REGEX, (whole, tag: string) => {
      switch (tag) {
        case "flora":
          return (target?.flora ?? "SOME") + " " + this.floraPlural(rng);
        case "fauna":
          return (target?.fauna ?? "SOME") + " " + this.faunaPlural(rng);
        case "atmo":
          return (target?.atmosphere ?? "SOME") + " " + this.atmoPlural(rng);
        case "planet":
          return target?.description ?? "SOME BODY";
        default:
          return `unknown template tag: ${whole}`;
      }
    });
  }
}
