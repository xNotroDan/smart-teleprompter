# Notro Teleprompter custom fork

Fork: https://github.com/xNotroDan/smart-teleprompter

App: https://notro-teleprompter.pages.dev/app

Based on upstream Voumellis/smart-teleprompter v2.3.0, commit
`679f67c3394fb5e93a64425d5eba15ed073ae8b5`. The original MIT LICENSE,
copyright, attribution and visual design remain intact.

## Filming controls

| Input | Default action |
| --- | --- |
| Up / Down | Existing browser scroll behavior |
| Single R | Retake Sentence |
| Double R | Previous Sentence |
| Hold R for 700 ms | Reset entire script |
| Shift+R | Reset entire script without holding |

Press `?`, or Settings → Configure keyboard shortcuts, to change each scroll or retake
key combination and gesture. Default arrows retain native scrolling and auto-repeat;
reassigned scroll keys move the script by 40 pixels. Assign the alternative reset to any unused key
if your pedal sends only short presses. Settings persist locally in
`tp_retake_shortcuts_v1`; existing display/script settings retain their keys.
Double taps must arrive within 280 ms after release. Single taps wait for that
window. A hold never also fires a single/double tap; keyboard auto-repeat is
ignored. Losing focus, entering an editor or switching tabs cancels pending
gestures. Shortcuts never fire while typing in input, textarea, select or
contenteditable fields. Chrome must have keyboard focus to receive a pedal.
Existing letter shortcuts remain reserved to avoid collisions.

Retakes select the first display word of the sentence containing the active
speech position **at the first pedal-down**, including at the end of a script.
Previous Sentence selects the preceding sentence, clamped at the start.
Repeated retakes stay on that sentence until speech advances. Every authored
newline is treated as a paragraph boundary, matching upstream rendering.
Locale-aware Intl.Segmenter handles punctuation, quotes, decimals and CJK;
common English titles, initials and abbreviations receive an extra rule.
Unusual abbreviations and ambiguous punctuation can still need manual
positioning. A punctuation-free paragraph is one sentence.

Repositioning aborts the old browser recognition session, cancels pending
restart timers, clears speech activity state, sets an inclusive matching
anchor, and starts a fresh recognizer if voice tracking was enabled. Old
recognizer callbacks are rejected even if Chrome queued them before abort.
Start speaking again after the retake; there is no extra microphone click.
Auto-scroll pauses on repositioning to prevent drift. Display preferences,
mirroring and existing centering calculations are preserved. Keyboard reset
keeps voice tracking enabled; the original toolbar Reset stops playback and
voice tracking as before.

## Architecture and maintenance

- `src/words.js`: unchanged word splitting and normalization, shared by display,
  matcher and sentence mapping. CJK display words retain the same indices.
- `src/retakes.js`: sentence boundaries, target selection, shortcut validation,
  gesture state machine. No new runtime dependency.
- `src/App.jsx`: existing speech matcher (`findNextInLine`, `tryAdvanceByTokens`),
  word/line refs, centered scrolling, toolbar and settings remain in place.
  Retakes and word clicks share `positionAtWord`, which invokes the existing
  `centerOnWordIndex` and resets recognition safely. New lifecycle guards also
  prevent obsolete restart timers from starting the replacement recognizer twice.
- `public/manifest.json`: standalone Chrome PWA; existing upstream icons.
- `public/sw.js`, `scripts/version-sw.mjs`: each build gets a content-derived
  cache version and precaches its hashed JS/CSS alongside the app shell.
  Navigations revalidate online and use cache only when offline. Failed
  responses are not cached. Activation deletes only old teleprompter caches.
  Service-worker registration bypasses HTTP cache and checks again on focus.
  Existing filming windows never reload automatically; reopen/reload after a
  deployment to use the updated code.
- `tests/`: original suites plus sentence, gesture, recognition and worker tests.
  ESLint is development-only. Compatible security patches update the lockfile;
  happy-dom was updated to its patched major version (test-only).

Use Node 22 (`nvm use`), then:

```sh
npm ci
npm run lint
npm test
npm run build
npm run dev
```

Open http://localhost:5173/app.html. Production output is `dist/`.
CI and Cloudflare builds both lint, test and build. New upstream changes can be
merged without squashing the fork's history:

```sh
git fetch upstream
git switch main
git merge upstream/main
npm ci
npm run lint
npm test
npm run build
git push origin main
```

Review conflicts around speech lifecycle handlers, shortcut handling and word
rendering carefully. Preserve `positionAtWord`, the old-recognizer guards,
`recognitionStartRef`, and the gesture cleanup. Do not replace Chrome's Web
Speech API with another engine. Add regression fixtures for script-specific
abbreviation issues instead of rewriting the matcher.

## Cloudflare Pages

Project `notro-teleprompter` uses GitHub integration on `main`, repository root,
build command `npm run lint && npm test && npm run build`, output `dist/`.
No custom domain, paid subscription, database, AI API or new backend is needed.
HTTPS and the existing microphone Permissions-Policy are retained. Upstream's
optional share functions remain present but have no KV binding; sharing reports
that it is not configured. Local script editing, storage and prompting work
without that optional service. No existing Cloudflare project is modified.

## Install and verify with physical equipment

1. In desktop Chrome on macOS or Windows, open the live `/app` URL. Use the
   install icon in the address bar, or Chrome menu → Cast, save and share →
   Install page as app (wording varies by Chrome version). Open the installed
   app; it uses a standalone window and Chrome's speech engine.
2. Move the window to the Elgato Prompter, set mirror/size/alignment as usual,
   and select the script language. Use `V` or the microphone button and grant
   microphone permission. On macOS also allow Chrome in System Settings →
   Privacy & Security → Microphone. Speech recognition normally needs internet;
   the offline app supports editing and auto-scroll.
3. Test: `First sentence ends. Another sentence here. Last final sentence.`
   Speak into the second sentence. Tap R: “Another” should become active. Read
   it again; repeat several times. Double tap R: “First” should become active.
   Hold R: the script should reset once. Speak again without toggling the mic.
4. Repeat using the physical pedal mapped to Up, Down and R. Check Up/Down,
   short taps, deliberate double taps, holding beyond 700 ms and releasing.
   If the pedal emits isolated taps while held, use the alternative reset key
   or reconfigure the pedal; software cannot infer a hold without keydown/keyup.
5. Test while the script editor has focus: keys must type without repositioning.
   Reload/reopen and confirm preferences. Check fullscreen, mirror, auto-scroll,
   first/last sentences, abbreviations, decimals and a long real production script.
6. After a later deployment, finish filming, close/reopen the app, and verify the
   new controls/build. Keep the active recording session open until finished.

Automated tests use simulated recognition events and key transitions. They do
not prove microphone permissions, recognition accuracy, recognizer restart
latency on the actual audio device, USB pedal firmware behavior, Windows
installation, or alignment on the physical Elgato display. Those checks require
real equipment and should be completed before a production shoot.

## Initial automated validation

The fork has 68 passing automated tests, including the 33 original tests.
Lint and production build pass. Cloudflare repeats these checks before publishing.
The first production deployment also passed all checks on Node 22; local checks
were run on Node 26. Physical microphone, foot-pedal and Elgato acceptance testing
remains manual as described above.
