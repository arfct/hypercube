# Rendering layer for iOS, Android, desktop and the web

## Summary

The constraint that decides this is the server, not the screen: the simulation has to run inside a Cloudflare Durable Object and on every client, so it is written in a language that runs in a Worker. That rules in TypeScript and anything compiled to Wasm, and rules out JVM Kotlin on the server. Given that, the first option to test is one TypeScript codebase: the sim shared by server and clients, the page's line look drawn with Three.js on WebGL (the Canvas 2D renderer stays for the proposal page's figures only), shipped as a web app and wrapped for the stores with Capacitor on iOS and Android and Tauri 2 on desktop. Kotlin Multiplatform is the second option and keeps Landroid's code as written; it is tested only if S1's port cost or S4's WebView frame rate fails. This is a proposal until S4 and S6 report.

This plan does not cover the renderer's visual rules; [AGENTS.md](../AGENTS.md) and page section 07 do.

## What the renderer has to do

- Draw the page's block world: mitered cubes in three layers, painter's-order occlusion, 1 px hairlines at any zoom, no gradients, eigengrau fills. The reference implementation is the `Iso()` function in `index.html`, which already draws FIG. 01 (446 blocks) and FIG. 04 in Canvas 2D.
- Three zoom levels on one scene: cockpit, map, and later empire (page section 06).
- Touch flight on phones (Landroid's flight stick), mouse and keyboard on desktop, orders by click or tap at the map.
- Run the same sim as the server for prediction (spike S8).

## Options

### A. TypeScript, Three.js, web shells

Sim in TypeScript, shared by the Durable Object and the clients. Renderer in Three.js on WebGL, keeping the page's rules (flat fills, one-pixel edges, no lights) and the page's height-field pieces; the Canvas 2D renderer in `index.html` is kept for the proposal page's figures only. The Canvas path was the first build and S4 measured it at 34 to 38 fps for 507 blocks and 11 fps for 2,028 on an M4, because it rebuilt every face and edge each frame; the Three.js renderer builds geometry once per state change and holds 60 fps at 2,000 blocks on the same machine (`game/README.md`, Frames per second). The renderer first had two cameras, an orthographic one for the map levels and a perspective one for the cockpit, joined by size.fyi's dolly morph; the orthographic camera was dropped for one perspective camera standing five system radii out with the lens that frames each level (plan 20's table, plan 39's rule), because the two cameras disagreed in the morph and under the sky, which needed a perspective camera of its own to be derived from the orthographic pose: more trouble than it was worth, for a look that the elevations and a narrow lens give alike. Web first. iOS and Android through Capacitor, which runs the bundle in WKWebView and Android System WebView. Desktop through Tauri 2 (stable since 2024-10-02, with iOS and Android targets of its own) or Electron.

As its advocate would argue: one language, one renderer, one build; the sim runs unchanged in the Worker; the page's piece geometry carries over; the group can play in a browser tab before any store build exists. The Kotlin is 2,695 lines to port once (S1).

The assumption it relies on: a WebView draws a 500-block scene at 60 fps on a phone with WebGL. Verified on an M4 in Chrome only; S4 on a phone is still open.

### B. Kotlin Multiplatform with Compose Multiplatform

Keep Landroid's Kotlin as the sim. Compose Multiplatform draws on Skia: Android and desktop stable, iOS stable since 1.8.0 (2025-05), web on Kotlin/Wasm in beta since 1.9.0 (2025-09). The server sim would be the same Kotlin compiled to Kotlin/Wasm or Kotlin/JS for the Worker.

As its advocate would argue: no port, so no drift between the game and its reference; Landroid already draws with Compose `Canvas` (`Spaaaace` in `MainActivity.kt`), so the renderer starts from the original's style code; native frame rates on iOS and Android.

The assumption it relies on: Kotlin compiled for a Worker runs the sim inside a Durable Object with its storage and WebSocket APIs. A Kotlin/Wasm hello world for Workers exists ([bashor/kotlin-worker-hello-world](https://github.com/bashor/kotlin-worker-hello-world)); nothing larger has been checked. Two toolchains (Gradle for clients, wrangler for the Worker) and a web target still in beta.

### C. A game engine (Godot 4)

Exports to all five targets; headless server builds.

As its advocate would argue: input, audio, scenes and store packaging are solved.

The assumption it relies on: the server runs Godot. It does not run in a Durable Object, so the world lives on a VPS and the Cloudflare want is dropped. Also a third language (GDScript or C#) with no relation to Landroid.

### D. Native per platform

SwiftUI and Metal, Compose, a desktop toolkit. Three renderers for one look. No advocate on the team; listed to record that it was considered.

## Comparison

| | A. TypeScript | B. Kotlin MP | C. Godot | D. Native |
|---|---|---|---|---|
| Sim runs in a Durable Object | Yes | Unverified (Wasm/JS) | No | No |
| Port of Landroid needed | Yes, 2,695 lines | No | Yes | Yes, ×3 |
| Renderer starting point | `game/client/render/`, from the page's `Iso()` and size.fyi's scene | Landroid's `VisibleUniverse.kt` | None | None |
| iOS / Android | WebView via Capacitor | Native, stable | Native | Native |
| Desktop | Tauri 2 or Electron | JVM, stable | Native | Native |
| Web | Native | Wasm, beta | Single-thread export | No |
| Languages | 1 | 1 (+ Worker glue) | 2 | 4 |
| Open risk | Phone frame rate | Kotlin in Workers; web beta | No Cloudflare | Cost |

## Decision

Option A is built first, as the shell for spikes S4 and S6, with Three.js as the renderer after S4's Canvas numbers. Option B is kept as the fallback and gets its own spike only if S4 fails on a phone or S1's port diverges from the Kotlin reference in ways that cannot be fixed. Decided by this plan's author as a proposal; the group confirms or changes it when S4 and S6 report.

## What would reopen this

- S4: any zoom level under 60 fps on the Fold8 or an iPhone in the WebView, with the cause in the WebView rather than the renderer.
- S1: the TypeScript port failing the 50-seed fixture after a reasonable effort.
- The Cloudflare want being dropped (plan 01, reopen conditions), which removes the Worker constraint and puts B and C back on equal terms.
- Kotlin/Wasm in Workers being shown to run a Durable Object with storage and WebSockets, which removes B's main risk.

Until S4 and S6 report, the client is a browser tab.
