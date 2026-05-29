# CV website

The website is generated from:

- `../overleaf/data/cv-info.tex`
- `../overleaf/data/cv-content.tex`
- `../overleaf/photo.jpg`
- `website/data/evidence.json`

Run `npm run build` from the repository root to rebuild `website/dist`.

Optional PDFs are copied from `../overleaf` only when `cv-short.pdf` and `cv-long.pdf` exist. They are not compiled by the website build and are intentionally omitted from the public repository.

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
