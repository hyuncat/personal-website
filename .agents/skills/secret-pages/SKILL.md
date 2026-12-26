---
name: secret-pages
description: How the gated /secret/* pages work and how to add or change one. Use when touching secret/hidden pages, the secret access-code flow, the /secret middleware, the /api/secret endpoint, or the SECRET_SALT / SECRET_ROUTES env vars.
---

# Gated secret pages — auth flow

The `/secret/*` pages (`src/pages/secret/s1.astro`, `s2.astro`, plus `secrets.astro` as
the code-entry page) are hidden behind a code. Without a valid cookie, a direct visit
returns the site's normal **404**, so the routes look nonexistent rather than "locked".

These run **only on Cloudflare** (Pages Functions), not under `astro dev`.

## The pieces

- `functions/secret/_middleware.ts` — gates every `/secret/*` request. Reads the
  `secret_access` cookie and calls `verifyToken`. If invalid/missing, it fetches `/404`
  and relays it with a 404 status. Otherwise `next()`.
- `functions/api/secret.ts` (`POST /api/secret`) — validates a submitted code. Hashes
  `sha256("<SECRET_SALT>|<code>")` (code trimmed + lowercased), looks it up in
  `SECRET_ROUTES`, and on a match sets a signed access cookie and returns `{ dest }`.
- `functions/_lib/secretToken.ts` — shared HMAC helpers (underscore dir = import-only,
  not a route). Token format:
  `base64url("<exp>|<path>") + "." + base64url(HMAC_SHA256(SECRET_SALT, "<exp>|<path>"))`.
  Path-bound and expiring; grants the bound page **and** its nested assets
  (`/secret/x` plus `/secret/x/img.png`), nothing else.

## Cookie / token rules

- Cookie name: `secret_access`. Scoped `Path=/secret/`, `HttpOnly; Secure; SameSite=Lax`.
- The cookie and signed token expire **24 hours** after a successful code entry (`ACCESS_TTL` in `api/secret.ts`).
- Verification is constant-time (`crypto.subtle.verify`); paths are normalized so a
  trailing slash doesn't cause a false mismatch.

## Env vars (Cloudflare project settings — never sent to the browser)

- `SECRET_SALT` — random string; the HMAC key and the code-hash salt.
- `SECRET_ROUTES` — JSON map of `sha256("<SECRET_SALT>|<code>")` → destination path.
  e.g. `{"ab12…":"/secret/aurora","cd34…":"/secret/eva"}`.

## Adding / changing a secret

1. Create the page at `src/pages/secret/<name>.astro` (and any colocated assets).
2. Pick a code. Compute `sha256Hex("<SECRET_SALT>|<code-trimmed-lowercased>")`.
3. Add `"<that-hash>": "/secret/<name>"` to the `SECRET_ROUTES` JSON in the Cloudflare
   env. Codes are case-insensitive (normalized to lowercase) by design.
4. The page is auto-gated by the middleware — no per-page wiring needed.

## Sitemap

`astro.config.ts` excludes `/secret/` from the sitemap so the slugs aren't disclosed.
Keep that filter intact when adding secret routes.
