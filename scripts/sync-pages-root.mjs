#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const distDir = path.join(root, "website", "dist");
const rootAssetsDir = path.join(root, "assets");

await fs.copyFile(path.join(distDir, "index.html"), path.join(root, "index.html"));
await fs.copyFile(path.join(distDir, "styles.css"), path.join(root, "styles.css"));
await fs.copyFile(path.join(distDir, "site.js"), path.join(root, "site.js"));
await fs.copyFile(path.join(distDir, "favicon.svg"), path.join(root, "favicon.svg"));
await fs.copyFile(path.join(distDir, "site.webmanifest"), path.join(root, "site.webmanifest"));
await fs.rm(rootAssetsDir, { recursive: true, force: true });
await fs.cp(path.join(distDir, "assets"), rootAssetsDir, { recursive: true });

console.log("Synced website/dist to repository root for GitHub Pages branch publishing");
