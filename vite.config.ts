import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// The app renders entirely in the browser from static JSON, so it is prerendered
// to static files. They are written to `.svelte-kit/cloudflare`, the directory the
// Cloudflare Pages project already deploys: adapter-auto no longer detects Pages and
// adapter-cloudflare 9 only targets Workers.
const output = '.svelte-kit/cloudflare';

export default defineConfig({
	plugins: [sveltekit({ adapter: adapter({ pages: output, assets: output }) })]
});
