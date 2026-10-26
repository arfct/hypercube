# S6: does one bundle ship to all five targets?

Status: written. Nothing installed, nothing run.

## Question

Does one TypeScript bundle (the S4 renderer plus a flight stick) install and run on a Galaxy Z Fold8 over adb, an iPhone simulator, a Mac build, and the web, with touch flight working on both phones? Plan 02 proposes Capacitor for iOS and Android and Tauri 2 for desktop; this spike is the first time either is run.

## Exit test (plan 01)

Installs and runs on a Fold8 over adb, an iPhone simulator, a Mac build, and the web. Touch flight works on both phones.

## What it settles

Plan 02's option A (TypeScript, Canvas, web shells) against option B (Kotlin Multiplatform). A shell that fails to build, or a WebView that fails S4's frame rate where the browser passed it, reopens option B. It also settles whether desktop is Tauri 2 or Electron, by whichever builds first with no change to the bundle.

## Build plan

1. `spikes/s6/app/` holds the bundle: `index.html` (S4's scene with a flight stick), `iso.js` (copied by `spikes/s4/extract-iso.mjs`), `stick.js` (Landroid's flight stick: a thumb region, direction and thrust from the touch offset), `main.js` (the loop: stick to ship velocity, re-render each frame, fps counter as in S4).
2. `spikes/s6/app/package.json` with `vite` for the web build; `npm run build` writes `dist/`. The web target is `dist/` served anywhere; the exit test for it is the page in Safari on an iPhone and Chrome on the Fold8 without any shell, which is the baseline the shells are compared against.
3. Capacitor: the checklist below, producing `spikes/s6/app/ios/` and `spikes/s6/app/android/`. Build numbers and signing follow the Primer's deployment rules; a debug build is enough here.
4. Tauri 2: the checklist below, producing `spikes/s6/app/src-tauri/`. A Mac `.app` from `npm run tauri build`.
5. `spikes/s6/results.md`: one row per target with install command, did it run, S4's fps table from inside the shell, and whether the stick worked. Fold8 over adb, iPhone simulator (16 or newer), the Mac app, the web page.
6. If any WebView fps is below the browser's by more than a third, read the WebView's flags (`WKWebView` `preferences`, Android `WebView.setLayerType`) and record the cause before touching the renderer.

## Capacitor checklist (not run)

Versions to confirm the day it is run: Capacitor 7 was current in 2026-10; check `npm view @capacitor/core version`.

```
cd spikes/s6/app
npm install @capacitor/core @capacitor/cli
npx cap init exo-space com.artifact.exospace --web-dir dist
npm install @capacitor/ios @capacitor/android
npm run build
npx cap add ios
npx cap add android
npx cap sync
npx cap open ios        # Xcode: pick a simulator, run
npx cap run android --target <Fold8 serial from adb devices>
```

Needs: Xcode with an iOS simulator runtime, Android Studio or the command line SDK with `platform-tools` (present at `~/Library/Android/sdk`), the Fold8 paired over Wi-Fi adb (`adb mdns services`, then `adb connect <ip:port>`; it appears as `adb-R5GL93Q24KE-XKCN4g._adb-tls-connect._tcp`).

Settings to check in `capacitor.config.ts`: `ios.contentInset: "never"`, `android.allowMixedContent: false`, `server.androidScheme: "https"`. The viewport meta in the page must carry `viewport-fit=cover`.

## Tauri 2 checklist (not run)

Tauri 2 needs Rust (`rustup`), which is an installer; confirm with the group before running it on the shared machine.

```
cd spikes/s6/app
npm install -D @tauri-apps/cli@^2
npx tauri init          # answers: app name exo-space, window title exo-space, dev url http://localhost:5173, frontend dist ../dist, dev command npm run dev, build command npm run build
npx tauri dev
npx tauri build         # writes src-tauri/target/release/bundle/macos/exo-space.app
```

Tauri 2 also has `npx tauri ios init` and `npx tauri android init`. They are not in this spike's exit test, but if Capacitor fails, they are the second shell to try before Kotlin Multiplatform.

## Not verified

- Whether Capacitor's Android WebView matches Chrome on the same phone for Canvas 2D at S4's load. S4's phone numbers come first.
- Whether Tauri's WKWebView on macOS keeps 60 fps at 2x; S4's desktop numbers are from Chrome.
- The stick's touch handling with `viewport-fit=cover` on the Fold8's two screens (cover screen and inner screen have different sizes; the page must handle a resize mid-session).
- Versions in the checklists.
