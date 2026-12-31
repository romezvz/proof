<p align="center">
  <a href="https://proof.romezvz.com"><img src="docs/cover.png" alt="proof. — runs turned into typographic designs: a stamp, a headline, an echo. Every effort deserves proof." width="100%"></a>
</p>

<p align="center">
  <strong>Your run, turned into artwork.</strong><br>
  <a href="https://proof.romezvz.com">proof.romezvz.com</a>
</p>

PROOF turns the numbers of a run (distance, time, pace) into a typographic design and exports it as a transparent 1080 × 1080 PNG, ready to lay over a photo or a story. It is a free, installable web app: no account, no backend, and your activity never leaves the browser.

<p align="center">
  <img src="docs/screenshots/desktop.png" alt="PROOF editor on desktop: the artwork between its neighbouring templates, with the colours, the data and Export below" width="600">
  <img src="docs/screenshots/mobile.png" alt="PROOF editor on a phone" width="173">
</p>

<p align="center">
  <img src="docs/screenshots/mobile-template.png" alt="All fifteen templates in a window, each one drawn with your own data" width="200">
  <img src="docs/screenshots/mobile-style.png" alt="A stamp template in a custom orange" width="200">
  <img src="docs/screenshots/mobile-dark.png" alt="PROOF editor in the dark theme" width="200">
</p>

## Features

- **15 templates**, from wide headlines to handwriting, a stamp, a race bib or a running track whose thick lane shows where your last lap ended.
- **Activity data:** distance (`.` or `,` as decimal separator), and either the time (`mm:ss` or `h:mm:ss`) or the pace (`m:ss`): the other one is worked out. The day can be the weekday or your own text, such as a race name.
- **Style:** preset colours or any HEX value, and artwork opacity. Day, distance, time and pace can each be hidden.
- **Export:** a transparent PNG named `proof-YYYY-MM-DD-HHMMSS.png`, downloaded the same way on every device, phones included.
- **One screen:** the artwork takes it almost whole. Slide it sideways to change its template, or see all fifteen at once in a window. Under it, a dock shows the data, the colours and Export at a glance; tap a value to edit or hide it, one at a time. While you type on a phone, only the artwork, the field and the data stay on screen.
- **Preview:** drawn by the same code as the export, on a dark or light card, whichever contrasts with the artwork.
- **Light and dark themes** (light by default), and Spanish (the default), English and Catalan.
- **PWA:** installable (from the footer on phones and tablets, with the steps on iPhone), and works offline after the first visit. The installed app opens with a two-second animation of its own; a tap skips it.

## Privacy

Everything happens in your browser. There is no account, no server-side code, no analytics, no cookies and no third-party requests: fonts and icons are self-hosted. Activity data and designs are never stored; only the theme and language preferences are kept in `localStorage` (`proof-theme`, `proof-lang`). The end-to-end suite checks this.

## How it works

- **One composition engine.** [`artwork.ts`](src/app/editor/artwork.ts) holds the template catalogue and draws the artwork for the preview, the thumbnails and the export alike, so they can never drift apart.
- **Measured in reference pixels.** Each template is laid out in the pixels of its design: a 1080 square, or a 1016 × 326 strip centred in it. The square is then scaled to the target canvas.
- **Typography by ink, not by box.** Text is placed by its ink bounds and cap height, scaled down as a block when it does not fit, and rows close up when a metric is missing. Artwork numbers always use a decimal point; pace is written `5’10”`.
- **Honest transparency.** Below 100 % opacity the artwork is drawn opaque on its own layer and the opacity is applied once, so overlapping letters do not stack alpha.
- **Export waits for the fonts** before drawing, so the PNG never falls back to a system font.
- **Two pages, no router, no zone.js.** The landing lives at `/`, in its own lazy chunk, and the editor at `/create`, where the installed app always starts; `main.ts` picks one by path, and [`_redirects`](public/_redirects) serves the same shell for both. The landing draws the real templates with the same engine. Angular standalone components and signals. The stored language is applied before the first paint, so the default never flashes.

## Stack

- [Angular 22](https://angular.dev): standalone components, signals, zoneless, client-side only; `@angular/service-worker` for offline support.
- TypeScript in strict mode with strict templates.
- [Tailwind CSS 3.4](https://tailwindcss.com) with the `forms` and `container-queries` plugins.
- [Vitest](https://vitest.dev) unit tests, [Prettier](https://prettier.io), and a [Puppeteer](https://pptr.dev) end-to-end suite.
- Hosted as static assets on [Cloudflare Workers](https://developers.cloudflare.com/workers/static-assets/).

## Getting started

Requirements: Node.js 24 (see [`.nvmrc`](.nvmrc)) and npm 11.

```bash
git clone https://github.com/romezvz/proof.git
cd proof
npm ci
npm start          # http://localhost:4200
```

## Commands

```bash
npm start          # dev server at http://localhost:4200
npm run start:lan  # same, reachable from a phone on your network
npm run build      # production build in dist/proof/browser (with service worker)
npm test           # unit tests, single run
npm run lint       # Prettier check + strict type check of app and specs
npm run format     # format src with Prettier
npm run preview    # production build served by Wrangler at http://localhost:8787
```

The service worker only runs in production builds: use `npm run preview` to try the PWA locally.

## Project structure

```text
src/app/
├── editor/
│   ├── artwork.ts        # template catalogue and composition engine
│   ├── export.ts         # PNG export with alpha channel
│   ├── editor.store.ts   # editor state (signals)
│   └── activity.ts       # input validation and formatting
├── core/                 # typed EN / ES / CA dictionaries, theme, install
├── landing/              # home page at /
└── ui/                   # header, template carousel and window, dock (data, colours, export), canvas, footer
public/
├── fonts/                # self-hosted Inter, Anybody and Material Symbols
├── _headers              # security and caching headers for Cloudflare
└── _redirects            # serves the editor at /create
e2e/                      # end-to-end suite (Puppeteer + installed Chrome)
```

## Quality

- **CI:** every push and pull request runs the Prettier check, the strict type check, the unit tests and a production build ([workflow](.github/workflows/ci.yml)).
- **End-to-end:** 121 checks in a real Chrome, including a real PNG export, validation, the template carousel and window, the editing panel and the phone keyboard, persistence, privacy, the landing, the install action, the opening of the installed app, the 404 page, layouts from 320 to 1920 px, accessible names and focus, and a clean console and network. See [`e2e/`](e2e/).
- **Security:** a strict Content Security Policy limited to the app's own origin, HSTS, COOP and the usual hardening headers in [`public/_headers`](public/_headers). No runtime dependencies beyond Angular.
- **Dependencies:** Dependabot opens grouped monthly updates.

## Deployment

The app is a static build. Production runs on Cloudflare Workers static assets ([`wrangler.jsonc`](wrangler.jsonc)) and deploys on every push to `main` through Workers Builds. Unknown paths return `404.html` with a 404 status. To deploy your own copy, change the Worker `name` and remove the `routes` block in `wrangler.jsonc`.

For a few minutes after publishing, some servers may not have the new files yet. `reloadSoon` in [`src/index.html`](src/index.html) then reloads the page, four times at most and never offline; [`missing-file.ts`](src/app/core/missing-file.ts) calls it for parts loaded on demand. Only the time of those reloads is kept, in `sessionStorage` (`proof-reload`), until the tab closes.

## Contributing

Issues and suggestions are welcome. Pull requests are not being accepted for now. To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

The code is released under the [MIT License](LICENSE). The PROOF name, logo, wordmark and icons are not covered by it: see [BRAND.md](BRAND.md). Bundled fonts and icons keep their own licences, listed in [public/licenses.txt](public/licenses.txt).

---

<p align="center"><sub>Built by <a href="https://romezvz.com">ROMEZVZ</a> · part of a small family of free, private apps with <a href="https://github.com/romezvz/axis">AXIS</a> and <a href="https://github.com/romezvz/lore">LORE</a>.</sub></p>
