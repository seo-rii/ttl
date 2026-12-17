# kaist/TTL

KAIST timetable planner built with SvelteKit 3, Svelte 5 and [nunui](https://www.npmjs.com/package/nunui).

## Requirements

- Node.js 22.18 or newer, see `.node-version` (tests and the crawler load TypeScript natively)
- pnpm

## Development

```bash
pnpm install
pnpm dev          # start the dev server
pnpm test         # unit tests for src/lib logic (node:test)
pnpm check        # svelte-check / TypeScript
pnpm build        # crawl the current semesters, then build
```

`pnpm build` runs `crawler_new.js` first. It probes the term in session and the next three terms (dates in Korean
time), saves `static/{ko,en}/result_*.json` for each term whose catalog KAIST has published, and writes the list and
the default term to `src/lib/core/semesters.json`. The default is the latest offered term whose course registration has
roughly started (spring from Jan 15, summer from May 15, fall from Aug 1; never winter); see `src/lib/core/terms.ts`.

To pin the semesters by hand, set `TTL_TERMS` (e.g. `2026_2,2026_3`) and/or `TTL_DEFAULT_TERM` when building.
Use `pnpm exec vite build` to build from the data already in the repository.

## Deploying

The same code builds for two Cloudflare targets (see `vite.config.ts`):

| Target | When | Rendering |
| --- | --- | --- |
| Workers | default, or `TTL_TARGET=workers` | Server-side rendering per request. The locale and theme come from the `ttl-locale` / `ttl-theme` cookies or `Accept-Language`; `?semester=2026_2` picks the semester. |
| Pages | `CF_PAGES` is set (Cloudflare Pages builds), or `TTL_TARGET=pages` | Prerendered into `.svelte-kit/cloudflare`. Pages run no server, so the visitor's locale, theme and `?semester=` apply after hydration. |

`pnpm deploy` builds and runs `wrangler deploy` with `wrangler.jsonc`. A Workers build of a spring catalog
(~1.4 MB of JSON) parses the catalog on every request, which may not fit the Workers Free plan's CPU limit.

SvelteKit is configured in `vite.config.ts`; `src/lib` is imported through the `#lib/*` subpath import declared in
`package.json`.
