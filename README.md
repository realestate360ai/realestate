# Real Estate 360 — MVP

Photoreal 3D property tours (Gaussian Splatting) + a behavior-driven
lead engine, packaged as a static site that deploys straight to Vercel.

The tour is the hook. The lead engine is the product.

## What this repo contains

- `index.html` — the property listing page, with the 3D tour as hero.
- `dashboard.html` — the broker-side CRM mockup that reads the live
  visitor session (cross-tab via `localStorage`).
- `css/` — `styles.css` (listing) + `dashboard.css`.
- `js/`
  - `config.js` — property + splat + viewer tunables.
  - `viewer.js` — self-hosted Gaussian Splat viewer (Path A). Ready
    to activate; not wired to the listing while we run Path B.
  - `analytics.js` — session tracking, scoring, and the `localStorage`
    bridge that powers the live pane on the dashboard.

## Two architectures, one codebase

The brief describes two paths:

**Path A — self-hosted viewer.** Loads a `.ply` from `assets/splat/`
inside a Three.js scene. Gives us access to the camera every frame,
so we can measure dwell time by zone. `js/viewer.js` implements it.

**Path B — embedded iframe.** Uses SuperSplat's public embed. Better
visual quality out of the gate (any published scan works), but we
can NOT read anything inside the iframe. `index.html` runs this path
today. In-tour analytics reduce to contour signals (time in viewport,
tab focus, zone-click intent, scroll depth).

To flip from Path B to Path A, the toggle is documented at the bottom
of `index.html` inside a comment block.

## Behavior analytics (Path B)

Even without in-splat camera access we track:

- `tour_start`, `tour_ready`
- Time with the tour visible in the viewport (`IntersectionObserver`)
- Time with the tab focused AND the tour visible
- Clicks on "Explore by Zone" (intent signal)
- Scroll depth (25 / 50 / 75 / 100)
- `session_end` on `pagehide`

Score is derived from those signals with caps (see `SCORING` in
`analytics.js`). Buckets: `hot >= 180`, `warm >= 100`, `cold < 100`.

## Run locally

```bash
python3 -m http.server 8000
```

Open http://localhost:8000 for the listing and
http://localhost:8000/dashboard.html for the CRM view. Open both in
different tabs to demo the live session flowing from listing to
dashboard.

## Deploy on Vercel

This is a plain static site — no build step. Import the repo into
Vercel and deploy with defaults. The site root is the repo root.

Splat binaries are gitignored. When Path A is enabled, host the
`.ply` on Vercel Blob or a CDN and update `js/config.js`.

## Roadmap

- [ ] Wire the CTA + lead capture (name, email, phone).
- [ ] Persist analytics via Google Apps Script webhook.
- [ ] Path A production splat (capture or purchase).
- [ ] Watermark plane inside the splat with the broker brand.
- [ ] Dashboard powered by the real Sheet, not localStorage.
