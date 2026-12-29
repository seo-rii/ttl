import { error } from '@sveltejs/kit';

export async function load({ parent }) {
	const { school } = await parent();
	if (!school.graduation) error(404);
}
