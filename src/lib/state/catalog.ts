import { visibleLectures } from '../core/catalog.ts';
import type { Catalog } from '../core/types.ts';

/** Loads a semester's course catalog, without the courses that are never planned. */
export async function fetchCatalog(locale: string, semester: string, signal?: AbortSignal): Promise<Catalog> {
	const response = await fetch(`/${locale}/result_${semester}.json`, { signal });
	if (!response.ok) throw new Error(`Catalog ${locale}/${semester}: HTTP ${response.status}`);
	const catalog: Catalog = await response.json();
	return { ...catalog, data: visibleLectures(catalog.data) };
}
