// Compares fixture/kotlin.json with fixture/ts.json key by key.
// Ints and strings must be equal; floats must agree to 1e-6 (absolute, or relative for |v| > 1).
// Run: node --test test/
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, "..", "..", "fixture");
const TOLERANCE = 1e-6;
const SHOWN_MISMATCHES = 20;

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

interface Mismatch {
  path: string;
  kotlin: Json | undefined;
  ts: Json | undefined;
}

interface Report {
  matched: number;
  mismatched: number;
  floatsCompared: number;
  floatsBitExact: number;
  mismatches: Mismatch[];
}

const isInteger = (v: number): boolean => Number.isInteger(v);

const floatsAgree = (a: number, b: number): boolean => {
  if (a === b) return true;
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= TOLERANCE * scale;
};

const compare = (kotlin: Json | undefined, ts: Json | undefined, path: string, report: Report): void => {
  const leaf = (ok: boolean): void => {
    if (ok) report.matched++;
    else {
      report.mismatched++;
      report.mismatches.push({ path, kotlin, ts });
    }
  };

  if (kotlin === undefined || ts === undefined) return leaf(false);
  if (Array.isArray(kotlin) || Array.isArray(ts)) {
    if (!Array.isArray(kotlin) || !Array.isArray(ts)) return leaf(false);
    leaf(kotlin.length === ts.length);
    const n = Math.max(kotlin.length, ts.length);
    for (let i = 0; i < n; i++) compare(kotlin[i], ts[i], `${path}[${i}]`, report);
    return;
  }
  if (kotlin !== null && typeof kotlin === "object") {
    if (ts === null || typeof ts !== "object") return leaf(false);
    const keys = new Set([...Object.keys(kotlin), ...Object.keys(ts)]);
    for (const key of keys) compare(kotlin[key], ts[key], `${path}.${key}`, report);
    return;
  }
  if (typeof kotlin === "number" && typeof ts === "number") {
    if (isInteger(kotlin) && isInteger(ts)) return leaf(kotlin === ts);
    report.floatsCompared++;
    if (kotlin === ts) report.floatsBitExact++;
    return leaf(floatsAgree(kotlin, ts));
  }
  leaf(kotlin === ts);
};

export const compareFixtures = (kotlinPath: string, tsPath: string): Report => {
  const kotlin = JSON.parse(readFileSync(kotlinPath, "utf8")) as { [key: string]: Json };
  const ts = JSON.parse(readFileSync(tsPath, "utf8")) as { [key: string]: Json };
  const report: Report = { matched: 0, mismatched: 0, floatsCompared: 0, floatsBitExact: 0, mismatches: [] };
  for (const key of ["dtNanos", "steps", "seeds"]) compare(kotlin[key], ts[key], key, report);
  return report;
};

const sectionCounts = (report: Report): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const m of report.mismatches) {
    const section = m.path.replace(/^seeds\[\d+\]\./, "").split(/[.[]/)[0];
    counts.set(section, (counts.get(section) ?? 0) + 1);
  }
  return counts;
};

test("the TypeScript fixture matches the Kotlin fixture", () => {
  const report = compareFixtures(join(fixtureDir, "kotlin.json"), join(fixtureDir, "ts.json"));
  console.log(`fields matched: ${report.matched}`);
  console.log(`fields mismatched: ${report.mismatched}`);
  console.log(`floats compared: ${report.floatsCompared}, bit-exact after parsing: ${report.floatsBitExact}`);
  for (const [section, count] of sectionCounts(report)) console.log(`  mismatches in ${section}: ${count}`);
  for (const m of report.mismatches.slice(0, SHOWN_MISMATCHES)) {
    console.log(`  ${m.path}: kotlin=${JSON.stringify(m.kotlin)} ts=${JSON.stringify(m.ts)}`);
  }
  assert.equal(report.mismatched, 0, `${report.mismatched} fields differ`);
});

test("the fixtures serialise to the same bytes once numbers are parsed", () => {
  const canonical = (path: string): string => {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as { [key: string]: Json };
    delete parsed.generator;
    return JSON.stringify(parsed);
  };
  const kotlin = canonical(join(fixtureDir, "kotlin.json"));
  const ts = canonical(join(fixtureDir, "ts.json"));
  console.log(`canonical bytes: kotlin ${kotlin.length}, ts ${ts.length}, identical: ${kotlin === ts}`);
  assert.equal(kotlin, ts);
});
