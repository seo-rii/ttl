/** The catalogs the site shows now, for builds that cannot reach KAIST. */
import { siteUrl } from '../src/lib/core/links.ts';
import type { Catalog, Lecture } from '../src/lib/core/types.ts';
import { retry } from './retry.ts';

const TIMEOUT = 30_000;

/** Returns null for a file the site does not have. It answers such an address with a page. */
function read<T>(path: string) {
	return retry(path, async (): Promise<T | null> => {
		const response = await fetch(`${siteUrl()}/${path}`, { signal: AbortSignal.timeout(TIMEOUT) });
		if (response.status === 404) return null;
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		return response.headers.get('content-type')?.includes('json') ? response.json() : null;
	});
}

/** One term as `fetchCatalog` returned it for the site: without the courses added by hand, which stand last. */
export async function fetchLiveCatalog(term: string, lang: string): Promise<Catalog | null> {
	const [catalog, added] = await Promise.all([
		read<Catalog>(`${lang}/result_${term}.json`),
		read<Lecture[]>(`${lang}/add_${term}.json`)
	]);
	return catalog && { ...catalog, data: catalog.data.slice(0, catalog.data.length - (added?.length ?? 0)) };
}
