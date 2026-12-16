# Pocket tools

Little apps for game night and the shop counter.

Pocket tools is a small collection of single-purpose web apps that run entirely in the browser. There is no build step, no framework, and no backend: each tool is a self-contained HTML file with its CSS and JavaScript inline. The collection is installable as a Progressive Web App (PWA) and the core tools work offline after the first visit.

## Tools

| Tool | File | What it does |
| --- | --- | --- |
| **Scoreboard** | [`scoreboard.html`](scoreboard.html) | A general-purpose scoreboard for any game, with odometer-style score wheels, sliders, 6 themes, and presets. |
| **Snooker scorer** | [`snooker.html`](snooker.html) | Ball-by-ball snooker scoring with breaks, fouls, free ball, undo, frame history, sound, and a screen wake lock. Supports best-of matches and 6, 10, or 15 reds. |
| **Matchmaker** | [`matchmaker.html`](matchmaker.html) | Draws pairs and teams, and runs round-robin leagues and knockout brackets with live animated draws. Fixtures, tables, brackets, and match cards can be printed or shared as images. |
| **Group builder** | [`groups.html`](groups.html) | Splits players into skill-balanced groups using 1–10 ratings, with together/apart rules and an animated live draw. Groups can be sent on to Matchmaker for a league or knockout. |
| **Menu poster maker** | [`menu-poster.html`](menu-poster.html) | Designs printable menu boards for cafés and restaurants: 14 templates, colour themes, deals, custom fonts and layouts, with PNG (1×/2×/3×) and print/PDF export. Best used on a laptop. |

The home page ([`index.html`](index.html)) lists all five tools with search and a "Recent" row of the tools you opened last.

## Using it

Open the deployed site in a browser, pick a tool, and start using it — there is nothing to sign up for.

To install it like a native app, open a tool and choose **Share → Add to Home Screen** (iOS) or **Install app** (Android/Chrome). Installed tools keep working offline.

Your data stays on your device. Player lists, ratings, scores, match state, and menu projects are saved in the browser's `localStorage`, so they survive reloads but are not synced between devices or browsers. Clearing site data resets them.

One exception: the Menu poster maker loads Google Fonts, and its optional background-removal feature downloads a library from a CDN the first time you use it. Those two features need an internet connection; everything else runs locally.

## Running locally

No dependencies and no build step. Serve the folder with any static file server, for example:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

Serving over HTTP (rather than opening the files directly with `file://`) is recommended: the service worker that provides offline support only registers on `http(s)` pages, and some browsers restrict `localStorage` on `file://` pages.

## Tests

The test suite is a single Node.js script with no dependencies. It validates the manifest, service worker, and the syntax of every inline script, then exercises the core logic of Matchmaker, Group builder, Scoreboard, and Snooker scorer in a stubbed DOM environment:

```sh
node test.js
```

All checks should print `OK` and the script should exit with status 0.

## Project structure

```text
.
├── index.html              # Home page: tool list, search, recent tools
├── scoreboard.html         # Scoreboard
├── snooker.html            # Snooker scorer
├── matchmaker.html         # Pairs, teams, leagues, knockout brackets
├── groups.html             # Skill-balanced group builder
├── menu-poster.html        # Menu poster maker
├── menu-templates/         # Thumbnail images for the menu templates
├── icon-*.png              # Home-screen / PWA icons, one per tool
├── manifest.webmanifest    # PWA manifest
├── sw.js                   # Service worker (offline cache)
├── test.js                 # Node.js test suite
└── LICENSE                 # MIT License
```

Each tool is deliberately one self-contained HTML file, so it can be copied, shared, or hosted on its own. Tools hand data to each other through `localStorage` keys and URL hashes (for example, Group builder can send its groups to Matchmaker, and Scoreboard/Snooker accept player names via `#p1=…&p2=…`).

## Deployment

The site is plain static files, so it can be hosted anywhere that serves a folder — GitHub Pages, Netlify, Vercel, or any web server. Deploy the repository root as-is; there is nothing to compile.

## Contributing

- Keep each tool in its single HTML file, with no build step and no runtime dependencies.
- Run `node test.js` before committing, and add tests there for new logic.
- If you add or rename a page or asset, update the `ASSETS` list in [`sw.js`](sw.js) and bump the `CACHE` version string so installed copies pick up the change.
- Remember that state is stored in `localStorage`: changing a stored shape should not break existing users' saved data.

## License

This project is licensed under the [MIT License](LICENSE).
