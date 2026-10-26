# S7: who is who on a group server?

Status: written. A decision record draft with both options argued; no decision taken.

## Question

How does a player on a shared exo*space world prove they are the same player next time, and from a second device? Plan 03 proposes a link with a secret plus a device-generated key (proposal 5). The alternative is accounts, which subpixel already has as Google sign-in plus a Registry object.

## Exit test (plan 01)

The record, with the choice. Plan 03 depends on it; its proposal 5 is replaced by this record's decision.

## What it settles

Plan 03 open item 5. Also the shape of `player` in the S5 schema (`key` or an account principal), the admission flow in the away log ("a crewmate re-admits the name"), and whether exo*planets, which reads the same server, needs a sign-in of its own.

## Option 1: link plus device key

A world is a URL with a secret in it. The first time a device opens it, the player types a name and the device generates a key pair in `crypto.subtle`, keeps the private key in IndexedDB as non-extractable, and sends the public key with the name. The world stores name to public key. Every connection after that signs a challenge. A second device is the same name again, admitted by a crewmate (anyone already in the world taps "that's them"), after which both keys map to the name. A lost device is the same path.

As its advocate would argue: there is nothing to run, no third party, no secrets on the server beyond the link itself, no email and no password. A group of friends sharing one link is the whole product, and a link can be rotated by starting a new world. Admission by a crewmate is a social rule a small group already lives by. The code is one challenge signature on connect, about fifty lines on each side. It works in a WebView and in Tauri without any OAuth redirect plumbing, which is where sign-in on packaged apps gets slow. The S5 schema already carries `player.key`.

What it costs: a name is bound to a world, not to a person; the same person is a different player on each world and on each device until admitted. Anyone with the link can join as a new name, so the link is the password and it leaks the way links do. There is no account recovery, only social recovery. exo*planets reading the world has no identity to show.

## Option 2: Google sign-in and a registry, as subpixel does

What subpixel's version involves, from `server/auth.ts` (389 lines) and `server/registry.ts` (925 lines):

- `auth.ts`: a Google ID token from the client is verified against Google's JWKS (`verifyGoogleIdToken`, RS256 over the fetched keys), then the server mints its own HS256 JWT (`mintSession`, 30 day TTL, signed with a `SESSION_SECRET` of 32 or more characters) and sets it as an `HttpOnly` cookie, `SameSite=Lax`, also accepted as a bearer token (`sessionFromRequest`). Admin principals come from an environment list. Device pairing for clients without a keyboard: `/auth/device/start` issues a short code, `/auth/device/claim` is called on the web while signed in, `/auth/device/poll` hands the device a session token. That pairing is also how "the same person on a phone and a desktop" is answered.
- `registry.ts`: one `Registry` Durable Object for the account, so handle claims are atomic. Keys `p:<principal>` (uid, handle, avatar, sprite version), `h:<handle>` (principal), `u:<uid>` (reverse index). Routes `/profile`, `/by-handle`, `/by-uid`, `/claim` with a handle policy (`^[a-z0-9][a-z0-9-]{2,14}$`, a reserved list that mirrors the site's routes), plus social edges (friends, met, places) and the pairing codes. A Google Cloud project with an OAuth client, consent screen, and for a store app, verification (the Primer's store-release notes cover that path, and it takes days).

As its advocate would argue: it is written, tested under `@cloudflare/vitest-pool-workers`, and running for another Artifact product on the same Cloudflare account, so the cost is copying two files and setting two secrets, not designing a protocol. A player is one person across every world and device from the first day; handles are claimed once and are unique; a lost phone is a sign-in, not a favour from a crewmate. Device pairing covers the TV and the console-style client. exo*planets gets the same session cookie for free, which answers page question 08's identity half. The group will want more than one world eventually (plan 03 says accounts are a v1 question for that reason), and retrofitting accounts onto device keys means a migration of every name.

What it costs: a Google Cloud project and OAuth consent screen for a game between friends; sign-in redirects inside Capacitor and Tauri WebViews, which need a native sign-in plugin or a system browser round trip; a hard dependency on Google for a product whose server the group runs on purpose; players without a Google account, or who do not want to give it, are excluded; and the Registry's 925 lines are mostly subpixel's social graph and avatars, which exo*space does not need, so the copy is a prune, not a drop-in.

## Comparison

| | Link plus device key | Google sign-in plus registry |
|---|---|---|
| Code to write | About 100 lines, both sides | Copy and prune 1,314 lines, two secrets, a Cloud project |
| Third party | None | Google |
| Same person across devices | By crewmate admission | By sign-in or device pairing |
| Lost device | Crewmate re-admits | Sign in again |
| Works in Capacitor and Tauri | Yes, no redirect | Needs a native sign-in plugin or system browser |
| More than one world | A name per world | One identity |
| exo*planets reads the world | Anonymous | Same cookie |
| Who can join | Anyone with the link | Anyone signed in whom the world admits |
| Tested | No | Yes, subpixel's suite |

## What would decide it

- Pairing a second device. If the group plays on a phone and a desktop as the same person in the first month, option 2's pairing is the feature; if everyone plays on one device, option 1 costs nothing.
- Whether the group wants a second world within v0.5.
- Whether S6's shells make a Google redirect painful. A test sign-in inside the Capacitor WebView on the Fold8 is a half-day and would retire that row of the table.

## Not decided

No choice is made here. The record is complete when the group picks a row and plan 03 proposal 5 is replaced by it.
