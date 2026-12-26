---
name: dev-server
description: How to run, build, preview, and format Sarah's blog (Astro). Use when starting a dev server, building the site, running astro check, previewing a production build, or formatting code with Prettier.
---

# Dev server & build commands

Astro project. Package manager: **npm**. Node **22** (pinned in `.nvmrc`).

## Commands

- `npm run dev` / `npm start` — dev server. **Port 1234, host: true** (set in `astro.config.ts`).
- `npm run build` — `astro check && astro build` (type-checks, then static build).
- `npm run preview` — preview the built static site.
- `npm run prettier` — format `**/*.{ts,tsx,css,astro}`. Style: **no semicolons, single quotes**;
  plugins for astro + tailwind + organize-imports (config in `package.json`).

## Important: don't start a competing dev server

The user runs their **own** dev server on **port 1234**. Don't spin up another one
that competes for the port. If you need to verify something in the browser, prefer the
existing server, or use the `preview_*` tools. Stop any dev server you do start when done.

## Output / deploy notes

- Static output (no Astro SSR adapter). Built to be deployed on **Cloudflare Pages**.
- Dynamic API routes are **not** Astro routes — they live in `functions/` as Cloudflare
  Pages Functions and only run on Cloudflare (or via `wrangler pages dev`), not `astro dev`.
