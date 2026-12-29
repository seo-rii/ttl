import { visibleLectures } from '../core/catalog.ts';
import type { Catalog } from '../core/types.ts';
import { catalogsOf } from '../../schools/index.ts';
import type { School } from '../../schools/school.ts';

/**
 * Loads a semester's course catalog, without the courses that are never planned.
 * Pass SvelteKit's `fetch` from a load function so the response is inlined into the
 * server-rendered page and reused during hydration.
 */
export async function fetchCatalog(
	school: School,
	locale: string,
	semester: string,
	{ fetch = globalThis.fetch, signal }: { fetch?: typeof globalThis.fetch; signal?: AbortSignal } = {}
): Promise<Catalog> {
	const response = await fetch(`${catalogsOf(school.id)}/${locale}/result_${semester}.json`, { signal });
	if (!response.ok) throw new Error(`Catalog ${locale}/${semester}: HTTP ${response.status}`);
	const catalog: Catalog = await response.json();
	return { ...catalog, data: visibleLectures(catalog.data, school) };
}
