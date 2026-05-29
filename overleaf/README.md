# Overleaf source

This directory is the Overleaf-facing CV project.

Upload this directory to Overleaf, or export your Overleaf project and replace this directory with the exported contents. The website build reads from this folder by default.

Main files:

- `cv-short.tex` or `cv-llt.tex`: compact CV.
- `cv-long.tex`: detailed academic CV.
- `data/cv-info.tex`: identity, contact details, profile links, identifiers.
- `data/cv-content.tex`: education, positions, projects, publications, teaching, service, awards, and long-CV sections.
- `photo.jpg`: portrait used by the CV website.
- Optional private PDFs: `cv-short.pdf` and `cv-long.pdf` are copied into the website when present, but are intentionally omitted from the public repository.

From the repository root:

- `npm run build` generates the website from this directory and copies the photo plus any optional PDFs into `website/dist/assets`.
