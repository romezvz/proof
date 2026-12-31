# PROOF — end-to-end checks

121 checks in an installed Chrome, driven by [puppeteer-core](https://pptr.dev): page load and the accessible description of the artwork, distance and time validation, calculated pace, more stats and a custom day, rows shown or hidden, the data and the colours always in sight, the editing panel (one at a time, how it closes, room for the keyboard), the template carousel (swipe, mouse, trackpad, arrows, no ends, no gaps at any width) and the window with all of them (focus, Escape), the fifteen templates (none offers data it does not draw), colours and custom HEX, zero opacity blocking export, a real 1080 × 1080 PNG export with alpha, persisted language and theme, privacy (only `proof-*` keys), the 404 page with a 404 status, the landing (rotation, pause, reduced motion, no template cut in any language, preferences carried to the editor), the installed app starting on the editor, the footer and its install action (iPhone steps, Android dialog), the opening of the installed app, no horizontal scroll from 320 to 1920 px, accessible names and focus, the service worker, and a clean console and network.

[`serve.cjs`](serve.cjs) is a small local stand-in for Cloudflare Workers static assets. It serves the production build with the rules from [`public/_headers`](../public/_headers) (Content Security Policy included) and [`public/_redirects`](../public/_redirects), compression and the app's not-found mode, so a local run tests the same thing as production.

```bash
# from the repository root
npm run build

# in this folder
npm install
npm run serve                     # serves dist/proof/browser at http://localhost:4320
node e2e.cjs http://localhost:4320  # in a second terminal
node e2e.cjs https://proof.romezvz.com
```

- Chrome is found in its default location on Windows, macOS and Linux. Set `CHROME_PATH` to use another browser, and `CHROME_ARGS` to pass flags separated by `|`.
- Expected result: `121/121 passed`.
- The suite is not part of CI because it needs a real browser and timing; run it before releasing a change.
