# André Clérigo CV website

This repository contains the generator and presentation source for
[andreclerigo.com](https://andreclerigo.com).

The CV content is not stored here. GitHub Actions clones the private Overleaf
project for each deployment, parses its shared LaTeX records, builds
`website/dist`, and publishes that directory as a GitHub Pages artifact. The
same live source is fetched before Docker images are built.

## Local development

Clone the Overleaf project outside this repository (or into the ignored
`.cv-source` directory), then point the generator to it:

```bash
CV_SOURCE_DIR=../path-to-overleaf npm run build
npm run serve
```

Use `npm run build:legacy-pages` only if you intentionally need a repository-root
copy for branch-based Pages hosting. Normal GitHub Pages deployment uses
`.github/workflows/deploy-pages.yml` and does not commit generated output.

The public evidence links and media mapping live in
`website/data/evidence.json`. Visual assets live in `website/src/media`.
