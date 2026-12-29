import { loadSchool, SCHOOLS } from '#schools';

/** The universities that have a graduation planner. */
export async function entries() {
	const schools = await Promise.all(SCHOOLS.map(loadSchool));
	return schools.filter(({ graduation }) => graduation).map(({ id }) => ({ school: id }));
}
