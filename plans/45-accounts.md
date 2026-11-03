# Accounts

A player signs in with an emailed code and chooses a handle, which is their ship's name in every world; per-player settings live with the account instead of in one browser. Every player signs in; there are no guests. This answers plan 03's open question 5 (a shared link and a name, or accounts) with accounts. The game's README (Accounts) has the routes, tables and local test.

## Settled

- An account's first ship in a world is the starter rover, set down at the home planet's landing site beside the others (plan 22, The ground start); its agent ship (plan 53) sets down beside it.

- Sign-in is a six-digit code by email, valid 10 minutes; no passwords. Better Auth's email OTP plugin on D1, mailed through Cloudflare Email Sending, the stack Artifact's other Workers already use.
- A handle is a valid ship name (1 to 16 letters, digits, space, - or _, stored trimmed and uppercase) and unique regardless of case. `sim/account.ts` is the one copy of the rule.
- A signed-in socket's identity comes from the session cookie, verified by the Worker before the request reaches the world's Durable Object; the name a signed-in client sends is ignored.
- Per-account settings are a whitelist of keys with defaults (steering `turn | direct`, damping on or off). Unknown keys are never stored; a new setting is one entry in `sim/account.ts`. Signed in, the server's values win on load.
- No guests. A socket without a verified session is refused at hello (`SIGN IN TO PLAY`); a name stored by a tab from before accounts only prefills the handle.

## Open

1. What happens to a ship on a handle change.
2. How a tester's existing ship passes to an account.
3. The sender address and domain for the code mails.
4. Whether settings beyond steering and damping move to the account (the Go menu's recent destinations, the View choices).
5. Account deletion and what it does to the account's ships.

## Proposed

1. The account's ship is renamed in each world on the account's next connect there, found by the user id the world keeps beside its state (`owners`, never broadcast). Another account's ship still carrying the new name takes its owner's current handle then. An unowned ship with that name is left as it is.
2. The first time an account connects to a world it claims an unowned ship already named its handle, which is how ships from before accounts pass to their testers. Anyone who takes a tester's name as a handle first gets that ship; the group may want a claim window or a check instead.
3. A domain of the game's own, onboarded for Email Sending; the config holds a placeholder until then.
4. Not yet: only settings that change how the ship flies move to the account.
5. Better Auth's delete with a cascade to `profile` and `settings`; ships stay in their worlds, unowned and renamed by nobody.

## Depends on

- [03-server-and-state.md](03-server-and-state.md): one Durable Object per world, the identity question this answers.
- [38-input.md](38-input.md): the steering and damping settings.

## Exit test

On a local `wrangler dev`: the migrate call creates Better Auth's tables; a code read from the dev log signs in; `PUT /api/me/handle` takes a valid handle, refuses an invalid one with 400 and another account's with 409; `PUT /api/me/settings` merges and refuses an invalid value; over sockets, an unowned ship is claimed by the account whose handle matches, a socket without a session (or with forged identity headers) is refused at hello, and a handle change renames the ship on the next connect. Deployed, the same with a real mail.
