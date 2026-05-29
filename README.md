# Andre Clerigo CV and Website

This repository keeps the Overleaf CV project and the personal CV website together.

## Structure

- `overleaf/`: the self-contained LaTeX/Overleaf project. Replace this folder with an Overleaf export when you want to refresh the source.
- `website/data/evidence.json`: curated public links for awards, projects, publications, LinkedIn posts, demos, photos, and dissemination.
- `website/src/`: static website CSS and browser behavior.
- `scripts/build-website.mjs`: generates `website/dist` from `overleaf/` and `website/data/evidence.json`.
- `scripts/sync-pages-root.mjs`: copies the generated site to the repository root for GitHub Pages branch publishing.
- `Dockerfile` and `docker-compose.yml`: containerized static deployment.

## Local workflow

1. Edit or replace the Overleaf source in `overleaf/`.
2. Run `npm run build`.
3. Preview with `npm run serve` and open `http://localhost:4173`.

Useful commands:

- `npm run build`: generate `website/dist` and sync the same static site to the repository root.
- `npm run build:website`: generate only `website/dist`.
- `npm run serve`: serve `website/dist` locally.
- `npm run docker:up`: build the Docker image and serve the site at `http://localhost:8080`.

## PDF assets

The website no longer compiles LaTeX. For this public repository, CV PDFs are intentionally not committed because exported PDFs can contain private phone/address details from the Overleaf source.

If you want PDF buttons locally or in a private deployment, export the short and long PDFs from Overleaf into `overleaf/cv-short.pdf` and `overleaf/cv-long.pdf`, then run `npm run build`. The generator copies those files into `website/dist/assets` only when they exist.

## Build metadata

The footer uses build metadata baked into the generated HTML:

- GitHub Pages exports the latest commit timestamp, short commit, and workflow URL automatically.
- Local builds use the latest git commit timestamp when a `.git` directory exists, otherwise the current build time.
- Docker builds can receive metadata through build args:

```sh
CV_BUILD_TIMESTAMP="$(git log -1 --format=%cI)" \
CV_BUILD_COMMIT="$(git rev-parse --short=12 HEAD)" \
CV_BUILD_SOURCE="Docker image build" \
docker compose build
```

For Docker Hub, inject the publish/build timestamp before building the image. The running container serves static HTML, so it cannot update the footer from Docker Hub after the image is already published.

## Deployments

GitHub Pages:

- If Pages is configured as GitHub Actions, the workflow publishes `website/dist`.
- If Pages is configured as branch publishing from `main`, the committed root `index.html`, `styles.css`, `site.js`, and `assets/` files serve the same generated site.
- `.github/workflows/deploy-pages.yml` builds and publishes `website/dist` automatically on pushes to `main`.
- For a custom domain, use `andreclerigo.com` as the canonical public URL and configure it in GitHub Pages. The generated HTML includes `<link rel="canonical" href="https://andreclerigo.com">`.

Cloudflare Pages:

- Build command: `npm run build`
- Output directory: `website/dist`
- Connect the GitHub repository and add `andreclerigo.com` as the custom domain.

Domain strategy:

- Prefer one canonical site at `https://andreclerigo.com`.
- Keep the GitHub Pages URL as a fallback or project URL, but do not promote it as a second primary website.
- In Cloudflare DNS, point `andreclerigo.com` (and optionally `www.andreclerigo.com`) to the host you choose. If GitHub Pages is the host, configure the custom domain there too.

Docker:

```sh
docker compose up --build
```

The container builds the static site from `overleaf/` and serves it with Nginx on port `8080` locally.

For a server that should pull a published Docker Hub image instead of building locally:

```sh
CV_IMAGE=docker.io/your-dockerhub-user/andreclerigo-cv:latest docker compose -f docker-compose.deploy.yml up -d
```
