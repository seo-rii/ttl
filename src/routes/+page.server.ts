import { readFileSync } from 'node:fs';
import type { Catalog } from '#lib/core/types.ts';
import { visibleLectures } from '#lib/core/catalog.ts';
import { catalogsOf, loadSchool, SCHOOLS } from '#schools';

// Also for the Workers target, as this reads the files of all universities.
export const prerender = true;

export async function load() {
	const cards = await Promise.all(SCHOOLS.map(async (id) => {
		const school = await loadSchool(id);
		const { default: term, selectable } = school.semesters;
		const { data }: Catalog = JSON.parse(readFileSync(`static${catalogsOf(id)}/ko/result_${term}.json`, 'utf8'));
		return { id, courses: visibleLectures(data, school).length, semesters: selectable.length };
	}));
	return { cards };
}
