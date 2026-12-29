import { loadSchool } from '#schools';

export async function load({ params }) {
	return { school: await loadSchool(params.school) };
}
