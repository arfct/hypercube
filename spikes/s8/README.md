# S8: how much latency can piloting hide?

Status: written. A WebSocket relay with artificial latency, checked against the S2 world; the prediction client and the measurements need the game.

## Question

With the server authoritative and the piloted ship predicted on the client (page section 06), how much added round trip can the pilot not feel? At what number does piloting stop feeling direct?

## Exit test (plan 01)

Client prediction of the piloted ship with server reconciliation, at 0, 100 and 250 ms of added round trip. A video of each, and the correction distance per second at each latency. The number at which piloting stops feeling direct.

## What it settles

With S3, page question 01 and plan 13. It also fixes the prediction model the client ships with (dead reckoning on the sim's own physics versus snapshot interpolation) and the server's send rate.

## The relay

`relay.mjs` listens on a local port and forwards every WebSocket frame to an upstream world after a one-way delay, in order, in both directions; `GET /` on the same port reports the settings and frame counts. The game is pointed at the relay instead of the world, so no server change is needed to test at any latency.

```
cd spikes/s8 && npm install
node relay.mjs wss://exo-space-s2.arfct.workers.dev 8787 50     # +50 ms each way, 100 ms round trip
node relay.mjs wss://exo-space-s2.arfct.workers.dev 8787 125    # 250 ms round trip
node relay.mjs wss://exo-space-s2.arfct.workers.dev 8787 125 25 # with 25 ms jitter
node probe.mjs                                                   # one socket through the relay to world-b; prints time to hello
```

Checked on 2026-10-26 05:50 UTC against the deployed S2 worker: the probe's hello came through the relay with the delay applied once (server to client) and the relay's counter showed the frame; the relay is not yet measured against a two-way exchange.

## Build plan

1. `spikes/s8/relay.mjs` (done) and `probe.mjs` (done).
2. `spikes/s8/index.html`: the S4 scene with one piloted ship under keyboard and touch, connected through the relay to an S2 world running S1's sim. The client applies the stick to its local copy of the sim every frame and sends the input with a sequence number; the server applies the same input in its tick and sends state with the last sequence it saw; the client rewinds to that state and replays unacknowledged inputs.
3. A correction meter on the page: distance between the predicted position and the reconciled position, summed per second, shown in the HUD and logged to `console` as a table every 5 s.
4. Three runs of two minutes each at 0, 100 and 250 ms (relay at 0, 50, 125 one-way), screen recorded (`xcrun simctl io booted recordVideo` on the simulator, `adb shell screenrecord` on the Fold8, QuickTime on the Mac); the videos go in `spikes/s8/video/` or in the PR as links if they are large.
5. `spikes/s8/results.md`: correction distance per second at each latency, the pilot's note at each, and the number at which it stopped feeling direct. Repeat once with 25 ms jitter.

## Not verified

- The relay's delay accuracy under load; it is a `setTimeout` chain and Node's timer granularity is about a millisecond.
- Whether the WebSocket frames stay ordered when the upstream closes mid-queue (the relay drops frames to a closed socket).
- Everything in the exit test: no prediction client exists yet.
