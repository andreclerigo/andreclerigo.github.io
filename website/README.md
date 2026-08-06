# CV website

The website is generated from the live Overleaf project supplied through
`CV_SOURCE_DIR`. Supported source layouts are:

- `data/cv-info.tex` plus `data/cv-records.tex` (current record-based format)
- `data/cv-info.tex` plus `data/cv-content.tex` (legacy format)
- `photo.jpg`

Public evidence metadata is stored in `website/data/evidence.json`, and its
local visual assets are stored in `website/src/media`.

Run `CV_SOURCE_DIR=/path/to/overleaf npm run build` from the repository root to
rebuild `website/dist`.

Optional PDFs are copied from `CV_SOURCE_DIR` only when `cv-short.pdf` and
`cv-long.pdf` exist. They are not compiled by the website build.

The record-based parser presents compact CV text by default and preserves the
longer project, collaboration, talk, and demonstration fields in native
expandable disclosures. Training and skills are also rendered directly on the
page.

## Footer metadata

The footer timestamp comes from build metadata. Use `CV_BUILD_TIMESTAMP`, `CV_BUILD_COMMIT`, `CV_BUILD_SOURCE`, and `CV_BUILD_URL` to override it in CI or Docker builds. Without those variables, the generator uses the latest git commit timestamp when available, then falls back to the current build time.

## Evidence links

The public proof links live in `website/data/evidence.json`. Use it for:

- official project pages,
- award pages,
- publication records,
- LinkedIn posts,
- demo/news/photo links,
- community and leadership sources.

Each item can be marked with `"featured": true` to place it in the top selected-work grid.

An item may include a local image:

```json
{
  "visual": {
    "src": "./assets/media/example.jpg",
    "alt": "Concise description of the image",
    "fit": "cover"
  }
}
```

Use `"fit": "contain"` for logos. Keep the corresponding file in
`website/src/media`; the build validates both its path and alt text.

The demo showcase is backed by the `youtube-demo-playlist` evidence item. Its
`embed.playlistId` loads a privacy-enhanced YouTube player only after the
visitor selects the local poster. Updating that YouTube playlist therefore
updates the playable collection without another website change.

## Visual asset sources

The local media files identify existing CV entries and were downloaded from
their corresponding public source pages:

- `6g-path.png` — 6G-PATH
- `route25.png` — Route25
- `power.png` — POWER project page at CISUC
- `instituto-telecomunicacoes.png` — Instituto de Telecomunicações
- `cmu-portugal-visiting.png` — CMU Portugal Visiting Students Program
- `ieee-portugal.png` — IEEE Portugal Section
- `kit-guest-lecture.jpg` — the public LinkedIn post linked by its evidence item
- `cscr-brancas.jpg` — Centro Social Cultural e Recreativo das Brancas
- `movatv.png` — MovaTV
- `research-demos-youtube.jpg` — NAP IT-Av research demonstration playlist

Do not replace these with unrelated stock imagery. Update the evidence URL,
alt text, and local asset together when a source changes.
