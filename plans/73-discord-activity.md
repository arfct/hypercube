# Hypercube as a Discord Activity

Written 2026-12-26, from Nicholas's request in the hypercube thread: support Discord the way Wildcard does. Follows Wildcard's plan (`arfct/wildcard`, `docs/plans/2026-12-09-discord-activity.md`). Builds on plan 45 (accounts) and plan 70 (universes). It has run against a local stand-in for Discord, not inside Discord.

## What it does

Discord loads the game in an iframe inside a call, at `<client id>.discordsays.com`, through a URL mapping of `/` to the Worker. Everyone who launches it in the same voice channel or call plays in that channel's universe, and the channel keeps its universe between launches. Each player flies under their Discord display name, with no sign-in.

## Decided here

1. **The channel is the universe.** The world is `discord-` and 24 hex digits of the SHA-256 of Discord's location id: 32 characters, a world name's limit. With no bot token set, the world comes from the launch's instance id instead, and each launch starts a new universe.
2. **A ticket stands in for the cookie.** The page runs in a third-party iframe and gets no session cookie. `POST /api/discord/session` trades Discord's OAuth code for the player's identity, asks Discord's activity instance API where the instance runs and whether it lists the player, and returns a ticket. The ticket is an HMAC over world, user id and expiry, keyed from `BETTER_AUTH_SECRET`, and lasts 12 hours. The socket carries it as `?ticket=`, the account routes as `x-exo-ticket`.
3. **A Discord universe opens only with its ticket.** A socket to a `discord-` world without one gets a 403, and agents are refused.
4. **A Discord player has an account row.** Its id is `discord:<id>` and its address is at `discord.invalid`, which no code can be mailed to. The handle is the display name in the handle's characters, cut to 16; a taken one gets a number. It can be changed in Settings. It is not linked to an Hypercube account with the same person behind it.
5. **What leaves the page.** Inside Discord there are no universe links, invite links, sign-out, Agent access or feedback form. Picture-in-picture and the call's grid hide the controls and keep the view.
6. **Fonts are relayed.** Discord's proxy reaches only the mapped origin, so a launch's page takes its Google Fonts from `/discord-fonts/`, which relays Google Fonts' stylesheet and woff2 files and nothing else.
7. **Framing.** Only a launch's page may be framed, and only by Discord. Every other page keeps `frame-ancestors 'none'`.
8. **Off until set up.** With `DISCORD_CLIENT_ID` unset, a launch redirects to `/w/home` as before and the session route answers 404.

## Setting it up in Discord

1. At https://discord.com/developers/applications, create an application named Hypercube, owned by a developer team if others will test it.
2. Installation: select User Install and Guild Install.
3. OAuth2: add the redirect `https://127.0.0.1`, a placeholder Discord requires.
4. Activities, URL Mappings: map `/` to `hypercube.fyi`.
5. Activities, Settings: turn on Enable Activities.
6. In `game/`, set three secrets with `npx wrangler secret put`: `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` and `DISCORD_BOT_TOKEN`. The bot needs no intents and no invitation; its token is used only for the activity instance API.
7. Add the app to a test server, turn on Developer Mode in Discord, and launch it from a voice channel's App Launcher.

## Open

- Discord itself: the proxy, the real SDK handshake, and the mobile app's layout are unverified.
- Whether a Discord identity links to an existing Hypercube account.
