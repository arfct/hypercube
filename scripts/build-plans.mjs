// Renders plans/*.md to _site/plans/*.html in the page's style, so the plans are readable from
// the published page. Run: npm install --no-save marked && node scripts/build-plans.mjs [outdir]
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { marked } from "marked";

const OUT = process.argv[2] ?? "_site/plans";
const SRC = "plans";
mkdirSync(join(OUT, "img"), { recursive: true });
for (const f of readdirSync(join(SRC, "img"))) if (f.endsWith(".svg")) copyFileSync(join(SRC, "img", f), join(OUT, "img", f));

const css = `
:root{color-scheme:dark;--bg:#16161D;--bg2:#1C1C26;--bg3:#232330;--line:#3A3A4D;--line-soft:#2C2C3C;--ink:#EDEDF6;--ink-dim:#C6C6D9;--muted:#9B9BB2;--lav:#B7B7FF;--cyan:#6FE3E0;--chart:#C6FF00;--peach:#FFC79A;--pink:#FFB7D5;
--mono:"IBM Plex Mono",ui-monospace,SFMono-Regular,Menlo,monospace;--sans:"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--sans);line-height:1.6;-webkit-font-smoothing:antialiased}
.topbar{position:sticky;top:0;background:rgba(22,22,29,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line-soft);z-index:5}
.topbar-inner{max-width:900px;margin:0 auto;padding:12px 20px;display:flex;gap:18px;align-items:center;font-family:var(--mono);font-size:12px;letter-spacing:.08em;text-transform:uppercase}
.topbar a{color:var(--lav);text-decoration:none}.topbar a:hover{color:var(--chart)}.topbar .here{color:var(--muted)}
main{max-width:900px;margin:0 auto;padding:36px 20px 80px}
h1{font-family:var(--mono);font-size:34px;line-height:1.15;letter-spacing:-.01em;margin:0 0 18px}h1::before{content:"EXO*SPACE PLAN";color:var(--cyan);font-size:14px;letter-spacing:.12em;display:block;margin-bottom:8px}
h2{font-family:var(--mono);font-size:20px;margin:40px 0 12px;color:var(--ink)}h3{font-family:var(--mono);font-size:16px;margin:28px 0 8px}
p,li{font-size:16px;color:var(--ink-dim)}li{margin:6px 0}strong{color:var(--ink)}a{color:var(--cyan)}a:hover{color:var(--chart)}
code{font-family:var(--mono);font-size:.92em;background:var(--bg3);padding:1px 5px;border-radius:4px;color:var(--lav)}pre{background:var(--bg2);border:1px solid var(--line);border-radius:12px;padding:16px;overflow-x:auto}pre code{background:none;padding:0}
table{border-collapse:collapse;width:100%;margin:14px 0;font-size:15px}th,td{border:1px solid var(--line-soft);padding:8px 10px;text-align:left;vertical-align:top}th{font-family:var(--mono);font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--cyan);background:var(--bg2)}
img{max-width:100%;display:block;border:1px solid var(--line);border-radius:12px;margin:18px 0}
blockquote{border-left:2px solid var(--line);margin:14px 0;padding:2px 16px;color:var(--muted)}hr{border:0;border-top:1px solid var(--line-soft);margin:32px 0}
`;

const files = readdirSync(SRC).filter((f) => f.endsWith(".md")).sort();
for (const f of files) {
  // Links out of plans/ go to GitHub first, keeping their .md; only links between plans become .html.
  const md = readFileSync(join(SRC, f), "utf8").replace(/\]\(\.\.\/(docs|demos|sources)\//g, "](https://github.com/arfct/exo-space/blob/main/$1/").replace(/\]\((?!https?:)([^)]+?)\.md(#[^)]*)?\)/g, (m, p, h) => `](${p}.html${h ?? ""})`);
  const title = (md.match(/^# (.+)$/m) ?? [, f])[1];
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title} · exo*space plans</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${css}</style></head>
<body><div class="topbar"><div class="topbar-inner"><a href="../#plans">exo*space</a><a href="00-index.html">Plans</a><span class="here">${f.replace(/\.md$/, "")}</span></div></div>
<main>${marked.parse(md)}</main></body></html>`;
  writeFileSync(join(OUT, f.replace(/\.md$/, ".html")), html);
}
console.log(`${files.length} plans → ${OUT}`);
