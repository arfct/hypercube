// A Cloudflare Worker that computes the fixture. Used by worker/check.sh to prove the sim runs
// under workerd. Request /?seed=N for one seed, or / for all 50.
import { buildFixture, seedRecord } from "../src/fixture.ts";

export default {
  fetch(request: Request): Response {
    const seed = new URL(request.url).searchParams.get("seed");
    const body = seed === null ? { ...buildFixture(), generator: "workerd" } : seedRecord(Number(seed));
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  },
};
