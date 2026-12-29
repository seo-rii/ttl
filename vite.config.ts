import { sveltekit } from '@sveltejs/kit/vite';
import { defaultClientConditions, defaultServerConditions, defineConfig } from 'vite';
import { SCHOOL } from './src/schools/build.ts';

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

/** The catalogs of KAIST are in `static`, and those of any other university in a folder of it, which is then all that is published. */
const kaist = SCHOOL === 'kaist';

async function adapter() {
	if (target === 'pages') {
		const { default: adapterStatic } = await import('@sveltejs/adapter-static');
		const output = '.svelte-kit/cloudflare';
		return adapterStatic({ pages: output, assets: output, strict: kaist });
	}
	const { default: adapterCloudflare } = await import('@sveltejs/adapter-cloudflare');
	return adapterCloudflare();
}

export default defineConfig(async () => ({
	define: { __PRERENDER__: JSON.stringify(target === 'pages') },
	// `#school` in package.json leads to the folder of this university.
	resolve: { conditions: [SCHOOL, ...defaultClientConditions] },
	ssr: { resolve: { conditions: [SCHOOL, ...defaultServerConditions] } },
	plugins: [sveltekit({ adapter: await adapter(), ...(kaist ? {} : { files: { assets: `static/${SCHOOL}` } }) })]
}));
