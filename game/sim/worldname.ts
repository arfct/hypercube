// Universes (plan 70): a universe is named by a join code, six letters, which is its world's name
// (the Durable Object and the seed). Its URL puts a title before the code, /w/<title>-<code>, and the
// title is the universe's own home star's name as a slug, so it needs no storage: /w/cuckoo-upsilon-s-abcdef.
// The page, the socket and the agent tools still check names with WORLD_NAME_RE (inbound.ts).
import { starOf } from "./universe.js";

/** The universe a bare visit lands in: `/` redirects here (server/index.ts). It has no code. */
export const HOME_WORLD = "home";

export const CODE_LENGTH = 6;
const CODE_RE = /^[a-z]{6}$/;
const TITLE_MAX = 25;

export const isJoinCode = (s: string): boolean => CODE_RE.test(s);

/** Text as a slug: lower case, accents dropped, every run of other characters one dash, no end dashes. */
export function slug(text: string): string {
  return String(text).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** A universe's title: its home star's name as a slug, cut at a dash to 25 characters at most. */
export function worldTitle(code: string): string {
  let s = slug(starOf(code).name);
  while (s.length > TITLE_MAX && s.includes("-")) s = s.slice(0, s.lastIndexOf("-"));
  return s.slice(0, TITLE_MAX) || "universe";
}

/** The path segment after /w/ for a world name: title-code for a join code, the name itself otherwise. */
export function worldPath(name: string): string {
  return isJoinCode(name) ? `${worldTitle(name)}-${name}` : name;
}

/**
 * The world a /w/ segment names. A segment whose last dash-separated part is six letters names
 * that code, whatever title comes before it (case ignored). Any other segment is a world named
 * before join codes (`home`, the test worlds), kept as it is.
 */
export function worldFromPath(segment: string): string {
  const last = segment.split("-").pop()!.toLowerCase();
  return CODE_RE.test(last) ? last : segment;
}

/**
 * The code in what someone typed into the Join field: a code on its own, a title-code, or a whole
 * link. Case and spaces are ignored. Null when there is none.
 */
export function codeFromText(text: string): string | null {
  const t = String(text).trim().toLowerCase();
  if (t === HOME_WORLD) return HOME_WORLD;
  const bare = t.replace(/\s+/g, "");
  if (CODE_RE.test(bare)) return bare;
  const path = /\/w\/([^/?#\s]+)/.exec(t)?.[1] ?? t;
  const m = /(?:^|[^a-z])([a-z]{6})$/.exec(path);
  return m ? m[1] : null;
}

/** A fresh join code from six random values in [0, 1). */
export function randomCode(random: () => number): string {
  let s = "";
  for (let i = 0; i < CODE_LENGTH; i++) s += String.fromCharCode(97 + Math.min(25, Math.floor(random() * 26)));
  return s;
}
