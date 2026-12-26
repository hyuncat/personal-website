# Sarah's Blog — project guide

Personal website (blog + projects) built on Astro, forked from the
[merox-erudite theme](https://github.com/meroxdotdev/merox-erudite).
Deployed as a **static** site to **Cloudflare Pages**, with dynamic API routes
served by Cloudflare Pages Functions (not an Astro adapter).

Live site: https://hyuncat.com

## Stack

- **Astro 5** (static output) + **React 19** islands for interactive bits
- **Tailwind CSS 4** (via `@tailwindcss/vite`), shadcn-style UI in `src/components/ui`
- **MDX** content with **KaTeX** math (`remark-math` / `rehype-katex`)
- Code highlighting via **expressive-code** + **rehype-pretty-code** (patched, see `patches/`)
- **FlexSearch** for client-side search
- **framer-motion**, **lucide**/**simple-icons** (via `astro-icon`), **astro-og-canvas** for OG images
- Package manager: npm. Node version pinned in `.nvmrc` (**22**).

## Commands

Avoid browser preview for minor CSS tweaks - user can verify instead.
`npm` scripts: `dev`/`start` (port **1234** — don't compete with the user's server),
`build`, `preview`, `prettier`. See the **dev-server** skill for details.

## Layout

```
src/
  components/         Astro components (cards, heads, TOC, sidebars, footer…)
    react/           React islands (Newsletter, Search, InfiniteScroll, Skills…)
    ui/              shadcn-style primitives (button, dialog, dropdown, avatar…)
  content/
    blog/            Posts as `YYYY-MM-DD-slug/index.mdx` (+ colocated images)
    projects/        Project entries as `*.mdx` (images in projects/images)
    authors/         Author profiles (e.g. sarah.md)
  layouts/Layout.astro
  pages/             Routes (see below)
  lib/               data-utils.ts (collection queries), utils.ts, constants.ts
  styles/            global.css, typography.css
  scripts/           header-scroll-controller.ts
  consts.ts          SITE config, NAV/SOCIAL links, GISCUS, newsletter consent
  types.ts           Shared types (Site, SocialLink, IconMap…)
  content.config.ts  Content collection schemas (blog, authors, projects)
functions/           Cloudflare Pages Functions (runtime API, not Astro)
  api/newsletter/subscribe.ts   Brevo single opt-in signup
  api/secret.ts, secret/_middleware.ts, _lib/secretToken.ts   gated secret pages (see secret-pages skill)
public/              Static assets (fonts, favicons, images, secret image sets)
```

## Content model (`src/content.config.ts`)

Three collections, all glob-loaded:

- **blog** — `title, description, date, order?, image?, tags?, authors?, draft?`.
  IDs are derived: `2026-05-25-my-post/index.mdx` → `my-post`; date prefix is
  stripped, `/index` removed. Nested folders create **subposts** (`parent/child`).
- **projects** — `name, description, tags, image, link?, startDate?, endDate?`.
- **authors** — `name, avatar` + optional pronouns/bio/socials.

Query helpers live in `src/lib/data-utils.ts` (`getAllPosts` filters out drafts
and subposts; `getAllProjects` sorts by startDate; tags, adjacent posts, etc.).

## Pages / routes (`src/pages`)

- `index.astro` (home), `about.astro`, `privacy.astro`, `terms.astro`, `404.astro`
- `blog/[...page].astro` (paginated list), `blog/[...id].astro` (post)
- `projects/index.astro`, `projects/[...id].astro`
- `tags/index.astro`, `tags/[...id].astro`
- `authors/index.astro`, `authors/[...id].astro`
- `secret/s1.astro`, `secret/s2.astro`, `secrets.astro` — gated by an access-code flow
  (Cloudflare middleware; excluded from the sitemap). See the **secret-pages** skill.
- Endpoints: `rss.xml.ts`, `robots.txt.ts`, `api/search-index.json.ts`, `og/[...route].ts`

## Config notes (`astro.config.ts`)

- `site: 'https://hyuncat.com'`, static output.
- `markdown.syntaxHighlight: false` — highlighting handled by expressive-code / rehype-pretty-code.
- Dark mode is class/attribute driven via `[data-theme="dark|light"]` (no media query);
  expressive-code themes: `github-light` / `github-dark`.
- Sitemap excludes `/secret/` paths.
- devToolbar disabled.

## Integrations / env

- **Newsletter**: Brevo. Functions read `BREVO_API_KEY`, `BREVO_LIST_ID`
  (`BREVO_TEMPLATE_ID` in env.example). See `.env.example`.
- **Comments**: giscus (GitHub Discussions) — public IDs committed in `consts.ts`.
- **Analytics**: Google / Umami — disabled by default (empty IDs in `consts.ts`).
- `patches/rehype-pretty-code+0.14.1.patch` applied via `patch-package` on postinstall.

## Conventions

- Prefer Astro components; reach for React islands only when interactivity is needed.
- Match existing Prettier style (no semicolons, single quotes).
