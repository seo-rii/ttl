import type { Campus } from '../lib/campus/drawing.ts';
import type { Graduation } from '../lib/graduation/school/format.ts';
import type { School } from './school.ts';

/** The universities of the site, in the order they are listed. Each one is the folder of its name, and its pages are below `/<name>`. */
export const SCHOOLS = [
	'kaist', 'snu', 'yonsei', 'korea', 'sogang', 'gist', 'inha', 'konkuk', 'dongguk', 'uos', 'pusan',
	'ewha', 'postech', 'sejong', 'unist', 'dnue', 'kongju', 'bnue', 'snue',
	'jbu', 'koreatech', 'cnue', 'cje'
] as const;

export type SchoolId = (typeof SCHOOLS)[number];

export const isSchool = (id: string): id is SchoolId => (SCHOOLS as readonly string[]).includes(id);

/* A page only downloads the files of its own university, as the bundler makes each of these one of its own. */

export async function loadSchool(id: string): Promise<School> {
	return (await import(`./${id}/index.ts`)).default;
}

export async function loadCampus(id: string): Promise<Campus> {
	return (await import(`./${id}/campus.ts`)).default;
}

/** The graduation requirements of a university. KAIST has its own rules in `src/lib/graduation`. */
export async function loadGraduation(id: string): Promise<Graduation> {
	return (await import(`./${id}/graduation.json`)).default;
}

/**
 * KAIST had the site to itself at first. So its catalogs are at the root of `static`, and what browsers have saved of
 * it has no name in front. Those of the others are in a folder, and behind a name, of their own.
 */
const FIRST: SchoolId = 'kaist';

/** What is in front of the address of a catalog, `/ko/result_2026_3.json`. */
export const catalogsOf = (id: string) => (id === FIRST ? '' : `/${id}`);

/** What is in front of the key that something is saved under in the browser, `2026_3data`. */
export const savedAs = (id: string) => (id === FIRST ? '' : `${id}:`);
