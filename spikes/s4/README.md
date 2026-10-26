# S4: does the line renderer hold 60 fps on a phone?

Status: partial. Desktop Chrome measured; the Galaxy Z Fold8 is reachable over adb but locked, so the phone run is set up for the morning. No iPhone yet.

## Question

Plan 02 proposes the page's `Iso()` renderer on Canvas 2D for every client. Its assumption is that a WebView draws a 500-block isometric scene at 60 fps on a phone. This spike measures the renderer as it is, with nothing cached, at three zooms and three station sizes, first on desktop and then on the Fold8.

## What was built

- `iso.js`: the renderer copied out of `index.html` by `extract-iso.mjs` (lines 507 to 740 of the page: palette, `topSurface`, `Iso`, `ring`, `star`, `planetCube`, `roof`), unchanged, exposed as `window.ExoIso`. Rerun the script after a renderer change.
- `index.html`: a full-window canvas. Per configuration it draws a station of about N blocks (a square footprint, two cube layers, a roof of slopes and corners, straight on one half and convex on the other, with a flag), four ships at the page's small scale (one with the roof lifted), one planet body with a ring on three square orbits, a trail, and the ground grid, at zoom 1, 0.5 and 0.25 (tile width 36, 18, 9 px; hairlines stay 1 px). Every animation frame builds a new `Iso()` (which also resets the canvas), queues the scene with a small sinusoidal camera drift and flushes it, so nothing is cached between frames. After 0.5 s of warm-up it records 5 s of `requestAnimationFrame` timestamps and the draw time of each frame, then prints a row into a table in the DOM, to `console`, and to `window.S4_RESULT` as text. Query parameters: `?n=100,500,2000&zoom=1,0.5,0.25&s=5`.
- `run-chrome.mjs`: opens the page in Chrome over CDP, waits for `S4_RESULT`, prints the table, saves a screenshot. `HEADED=1` opens a real window; headless Chrome throttles `requestAnimationFrame` (frame p95 of 100 to 133 ms with 12 ms of drawing), so its fps column is meaningless and only its draw times are comparable.

## How to run

```
node spikes/s4/extract-iso.mjs
cd spikes/s4
HEADED=1 node run-chrome.mjs shots/desktop-headed.png 1200 800
node /Users/nj/.hermes/skills/software-development/artifact-projects/scripts/local-shot.mjs "file://" "$PWD/index.html" shots/out.png 1200 800 "new Promise(r=>{const f=()=>window.S4_RESULT?r(window.S4_RESULT):setTimeout(f,500);f()})"
```

Phone, from the Mac on the same Wi-Fi (the Fold8 appears in `adb devices` as `adb-R5GL93Q24KE-XKCN4g._adb-tls-connect._tcp`; if not, `~/Library/Android/sdk/platform-tools/adb mdns services` then `adb connect <ip:port>`):

```
cd spikes/s4 && python3 -m http.server 8765 --bind 0.0.0.0
adb -s adb-R5GL93Q24KE-XKCN4g._adb-tls-connect._tcp logcat -c
adb -s adb-R5GL93Q24KE-XKCN4g._adb-tls-connect._tcp shell am start -a android.intent.action.VIEW -d "http://$(ipconfig getifaddr en0):8765/index.html" com.android.chrome
sleep 70
adb -s adb-R5GL93Q24KE-XKCN4g._adb-tls-connect._tcp logcat -d -s chromium:I | grep -A 12 S4_RESULT
adb -s adb-R5GL93Q24KE-XKCN4g._adb-tls-connect._tcp shell screencap -d 4630947123231501204 -p /sdcard/s4.png && adb -s adb-R5GL93Q24KE-XKCN4g._adb-tls-connect._tcp pull /sdcard/s4.png shots/fold8.png
```

The phone must be unlocked with the screen on; Chrome on it has not completed its first-run screen, so the first launch needs a tap through that. The display id is the cover screen; the inner screen is `4630947004648141459`.

## Result

Machine: Apple M4, macOS 27.0.1, Google Chrome 156.0.8078.47. Canvas 2400 x 1600 device pixels (1200 x 800 CSS px, devicePixelRatio 2, the renderer's cap). The Mac was also running the S2 driver and a wrangler tail. `blocks` counts the station plus the four ships (39 each); `items` is what `flush()` drew (blocks plus the body, the trail, the flag and the ship trail). Draw ms is the time inside `scene()` per frame; frame ms is the `requestAnimationFrame` interval.

Headed Chrome, 2026-10-26 06:08 to 06:10 UTC (`shots/desktop-headed.png`):

| Station | Blocks | Zoom | Items | Frames in 5 s | fps | Draw ms mean | Draw ms p95 | Frame ms p95 |
|---|---|---|---|---|---|---|---|---|
| 108 | 264 | 1 | 288 | 300 | 60.0 | 7.05 | 12.5 | 18.5 |
| 108 | 264 | 0.5 | 288 | 297 | 59.4 | 11.05 | 17.3 | 18.6 |
| 108 | 264 | 0.25 | 288 | 276 | 55.2 | 13.01 | 26.4 | 33.1 |
| 507 | 663 | 1 | 687 | 170 | 34.0 | 26.93 | 47.7 | 51.0 |
| 507 | 663 | 0.5 | 687 | 177 | 35.5 | 25.67 | 41.2 | 50.1 |
| 507 | 663 | 0.25 | 687 | 188 | 37.5 | 24.62 | 40.8 | 50.0 |
| 2028 | 2184 | 1 | 2208 | 53 | 10.7 | 88.13 | 125.9 | 134.1 |
| 2028 | 2184 | 0.5 | 2208 | 58 | 11.6 | 80.93 | 124.2 | 134.3 |
| 2028 | 2184 | 0.25 | 2208 | 59 | 11.6 | 81.56 | 107.5 | 116.6 |

Two earlier headed runs at 05:44 and 06:03 UTC with the planet placed off-screen gave the same shape: 108 blocks at 54 to 60 fps, 507 at 29 to 60 fps (one zoom-0.5 run hit 60 with a 10 ms draw), 2028 at 11 to 13 fps with 71 to 87 ms draws. One headed run at devicePixelRatio 1 (05:58 UTC) came out slower than at 2 (176 ms draws at 2028 blocks) and is not understood; it ran while another Chrome from a hung attempt may still have been alive. Rerun before citing it.

Draw time scales with block count, not with zoom: at zoom 0.25 the station covers a tenth of the pixels and costs the same. The cost is per piece in JavaScript: `solid()` building walls from the top surface, `newell()` normals per face, the edge map with string keys, the sort and the painter's order, and a `beginPath`/`stroke` pair per face per kind of line. With a 12 ms draw at 108 blocks, each block costs about 0.04 ms on an M4; a phone two to four times slower puts 500 blocks at 50 to 100 ms a frame.

Headless Chrome (same page, `local-shot.mjs`, 05:43 UTC, `shots/desktop.png`): draw ms 11 to 12 at 108 blocks, 24 to 25 at 507, 71 to 83 at 2028; frames throttled to 10 to 28 fps by headless itself.

Phone: not measured. At 05:45 UTC the Fold8 (`SM-F971U1`, Android 17, Chrome 155.0.8059.84) was connected over Wi-Fi adb, the page was served from the Mac (`10.0.1.227:8765`, confirmed with a 200 from the phone), and the intent opened Chrome, but the device was locked (`isKeyguardShowing=true`, `deviceLocked=1`) with the screen off, Chrome stopped at its first-run activity, and screenshots came back black. No credential is typed by an agent; the commands above are ready for the morning.

## Answer

On an M4 in Chrome, the renderer as written holds 60 fps at about 100 blocks plus four ships, 34 to 38 fps at 500, and 11 fps at 2,000, at every zoom. The page's own hero (446 blocks) is near the limit on desktop. The cause is per-piece geometry rebuilt every frame in JavaScript, not fill rate; the fixes that follow from that are caching each piece's solid and edge classification between frames (the scene is static between edits), batching strokes by colour, and skipping pieces whose every face is hidden by a neighbour. Plan 02's assumption (500 blocks at 60 fps on a phone) is not met by the renderer as it stands and will not be met on a phone without one of those changes. Whether the change is in the renderer (caching) or in the layer (WebGL) is the question the phone number answers.

## Not verified

- Any phone or WebView number. The Fold8 run is one unlock away; the iPhone needs a simulator or a device with the page served over the LAN (Safari's `devicePixelRatio` is 3 on recent iPhones, capped to 2 by the renderer).
- Variance between runs on the Mac, which had other load; the three headed runs agree within about 20%.
- The devicePixelRatio 1 run.
- The cost split between geometry and canvas calls; a profile (`Performance` panel, or `performance.mark` around `solid()` and the stroke loop) would give it.
- Plan 20's overhead perspective camera and its depth-dependent hairlines, which the renderer does not have yet.
