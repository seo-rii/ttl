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

SvelteKit is configured in `vite.config.ts`; `src/lib` is imported through the `#lib/*` subpath import declared in
`package.json`.
