// Writes src/strings.ts from the vendored landroid_strings.xml so the sim has no file access.
// Run: node scripts/strings-from-xml.ts
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const xmlPath = join(here, "..", "..", "kotlin", "src", "landroid_strings.xml");
const outPath = join(here, "..", "src", "strings.ts");

const xml = readFileSync(xmlPath, "utf8");
const arrays: Record<string, string[]> = {};
const arrayPattern = /<string-array name="([^"]+)"[^>]*>([\s\S]*?)<\/string-array>/g;
for (const match of xml.matchAll(arrayPattern)) {
  const body = match[2].replace(/<!--[\s\S]*?-->/g, "");
  arrays[match[1]] = [...body.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => decodeXml(m[1]));
}

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

const lines = [
  "// Generated from kotlin/src/landroid_strings.xml by scripts/strings-from-xml.ts. Do not edit.",
  "",
  "export const strings = {",
];
for (const [name, items] of Object.entries(arrays)) {
  lines.push(`  ${name}: ${JSON.stringify(items)},`);
}
lines.push("} as const;", "");
writeFileSync(outPath, lines.join("\n"));
const total = Object.values(arrays).reduce((n, items) => n + items.length, 0);
console.log(`wrote ${Object.keys(arrays).length} arrays, ${total} items`);
