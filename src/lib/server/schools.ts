import { loadSchool, SCHOOLS } from '#schools';
import type { School } from '#schools/school.ts';

/** What every page says about all universities, so that it needs the files of none but its own. */
export type SchoolEntry = Pick<School, 'id' | 'name' | 'logo' | 'colours' | 'graduation'>;

export const listSchools = (): Promise<SchoolEntry[]> => Promise.all(SCHOOLS.map(async (school) => {
	const { id, name, logo, colours, graduation } = await loadSchool(school);
	return { id, name, logo, colours, graduation };
}));
