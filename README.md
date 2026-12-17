# kaist/TTL

KAIST timetable planner built with SvelteKit 3, Svelte 5 and [nunui](https://www.npmjs.com/package/nunui).

## Requirements

- Node.js 22.17 or newer (see `.node-version`)
- pnpm

## Development

```bash
pnpm install
pnpm dev          # start the dev server
pnpm test         # unit tests for src/lib logic (node:test)
pnpm check        # svelte-check / TypeScript
pnpm build        # crawl the selectable semesters, then build
```

`pnpm build` runs `crawler_new.js` first, which refreshes `static/{ko,en}/result_*.json` for the semesters listed in
`src/lib/config.ts`. Use `pnpm exec vite build` to build from the data already in the repository.

SvelteKit is configured in `vite.config.ts`; `src/lib` is imported through the `#lib/*` subpath import declared in
`package.json`.
