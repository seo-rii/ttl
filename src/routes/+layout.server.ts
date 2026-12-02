import { building } from '$app/env';

export function load({ locals }) {
	return { preferences: locals.preferences, detected: !building };
}
