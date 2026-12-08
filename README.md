# Fantasm ad library

Every Fantasm video ad on one page, with a check button in the top left and a download button in the top right of each spot. Check marks save in the browser. Hide Checked filters the checked ads out of the wall.

Public URL: https://kiltrokills.github.io/tonysite/

- `index.html`, `styles.css`, `app.js` render the wall and read `ads.json`.
- `styles.css` and `app.js` carry a `?v=` query in `index.html` and `404.html`. Bump it when either file changes; GitHub Pages caches them and the query forces a fresh copy.
- `media/` holds the MP4s; `thumbs/` holds the poster frames.
- GitHub Pages publishes `main` on every push.

## Add an ad

Use the skill `/putfantasmadontonysite` with the video attached or its path in the invocation.
It probes the video, copies it in, extracts a poster, updates `ads.json`, commits, pushes, and
waits for the Pages build.

The manifest entry shape:

```json
{
  "id": "barista",
  "title": "Your usual",
  "src": "media/barista.mp4",
  "poster": "thumbs/barista.jpg",
  "download": "media/barista.mp4",
  "filename": "barista.mp4",
  "width": 1080,
  "height": 1080,
  "seconds": 8,
  "added": "2026-12-07"
}
```

Newest first. Paths are relative so the page works under the Pages subpath.
