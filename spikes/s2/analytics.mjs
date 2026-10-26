// Pulls Durable Object request and duration counts for the exo-space-s2
// Worker from Cloudflare's GraphQL analytics API. Auth: CLOUDFLARE_API_TOKEN
// if set (needs Account Analytics read), else the wrangler OAuth token on this
// machine. Usage: node analytics.mjs [YYYY-MM-DD] [YYYY-MM-DD]
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ACCOUNT = "c0912e10eadeaa117b0067ab29b55da6";
const SCRIPT = "exo-space-s2";
const [, , fromArg, toArg] = process.argv;
const today = new Date().toISOString().slice(0, 10);
const from = fromArg ?? today;
const to = toArg ?? today;

function token() {
  if (process.env.CLOUDFLARE_API_TOKEN) return { kind: "api token", value: process.env.CLOUDFLARE_API_TOKEN };
  for (const dir of [join(homedir(), "Library/Preferences/.wrangler/config"), join(homedir(), ".config/.wrangler/config"), join(homedir(), ".wrangler/config")]) {
    const file = join(dir, "default.toml");
    if (!existsSync(file)) continue;
    const m = readFileSync(file, "utf8").match(/oauth_token\s*=\s*"([^"]+)"/);
    if (m) return { kind: "wrangler oauth token", value: m[1] };
  }
  throw new Error("no token: set CLOUDFLARE_API_TOKEN or run npx wrangler login");
}

const query = `
query ($account: String!, $from: Date!, $to: Date!, $script: String!) {
  viewer { accounts(filter: { accountTag: $account }) {
    byClass: durableObjectsInvocationsAdaptiveGroups(
      limit: 100, filter: { date_geq: $from, date_leq: $to, scriptName: $script },
      orderBy: [date_ASC]) {
      dimensions { date namespaceId objectId type }
      sum { requests responseBodySize wallTime errors }
    }
    periodic: durableObjectsPeriodicGroups(
      limit: 100, filter: { date_geq: $from, date_leq: $to },
      orderBy: [date_ASC]) {
      dimensions { date namespaceId objectId }
      sum { activeTime cpuTime duration inboundWebsocketMsgCount outboundWebsocketMsgCount storageReadUnits storageWriteUnits rowsRead rowsWritten }
    }
  } }
}`;

const auth = token();
const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${auth.value}` },
  body: JSON.stringify({ query, variables: { account: ACCOUNT, from, to, script: SCRIPT } }),
});
const body = await res.json();
console.log(`auth: ${auth.kind}; window ${from} to ${to} (UTC days); fetched ${new Date().toISOString()}`);
if (body.errors) {
  console.log("errors:", JSON.stringify(body.errors, null, 1));
  process.exit(1);
}
const account = body.data.viewer.accounts[0];
for (const row of account.byClass) {
  const s = row.sum;
  console.log(`${row.dimensions.date} ns=${row.dimensions.namespaceId} obj=${row.dimensions.objectId.slice(0, 8)} type=${row.dimensions.type} requests=${s.requests} wallTime_us=${s.wallTime} errors=${s.errors}`);
}
// The periodic dataset has no scriptName filter; keep the namespaces the
// invocation rows named. duration is already in GB-s; activeTime is in us.
const namespaces = new Set(account.byClass.map((r) => r.dimensions.namespaceId));
for (const row of account.periodic) {
  if (!namespaces.has(row.dimensions.namespaceId)) continue;
  const s = row.sum;
  console.log(`${row.dimensions.date} ns=${row.dimensions.namespaceId} obj=${row.dimensions.objectId.slice(0, 8)} duration_gbs=${s.duration.toFixed(3)} active_s=${(s.activeTime / 1e6).toFixed(1)} cpu_s=${(s.cpuTime / 1e6).toFixed(3)} ws_in=${s.inboundWebsocketMsgCount} ws_out=${s.outboundWebsocketMsgCount} rows_read=${s.rowsRead} rows_written=${s.rowsWritten}`);
}
const byNs = {};
for (const row of account.byClass) {
  const ns = (byNs[row.dimensions.namespaceId] ??= { requests: 0, errors: 0, byType: {} });
  ns.requests += row.sum.requests; ns.errors += row.sum.errors;
  ns.byType[row.dimensions.type] = (ns.byType[row.dimensions.type] ?? 0) + row.sum.requests;
}
for (const row of account.periodic) {
  const ns = byNs[row.dimensions.namespaceId]; if (!ns) continue;
  ns.gbs = (ns.gbs ?? 0) + row.sum.duration; ns.activeSeconds = (ns.activeSeconds ?? 0) + row.sum.activeTime / 1e6;
}
console.log("totals per namespace:", JSON.stringify(byNs, null, 1));
