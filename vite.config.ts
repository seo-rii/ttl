import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

/**
 * One codebase, two Cloudflare deploy targets:
 *
 * - `workers`: Cloudflare Workers, rendering every request on the server (adapter-cloudflare).
 * - `pages`: Cloudflare Pages, which runs no server. Pages are prerendered at build time and
 *   written to `.svelte-kit/cloudflare`, the directory the Pages project serves.
 *
 * Pages builds set CF_PAGES; TTL_TARGET=workers|pages overrides the choice.
 */
const target = process.env.TTL_TARGET ?? (process.env.CF_PAGES ? 'pages' : 'workers');
if (target !== 'workers' && target !== 'pages') throw new Error(`Unknown TTL_TARGET: ${target}`);

async function adapter() {
	if (target === 'pages') {
		const { default: adapterStatic } = await import('@sveltejs/adapter-static');
		const output = '.svelte-kit/cloudflare';
		return adapterStatic({ pages: output, assets: output });
	}
	const { default: adapterCloudflare } = await import('@sveltejs/adapter-cloudflare');
	return adapterCloudflare();
}

export default defineConfig(async () => ({
	define: { __PRERENDER__: JSON.stringify(target === 'pages') },
	plugins: [sveltekit({ adapter: await adapter() })]
}));
