import { building } from '$app/env';
import { listSchools } from '#lib/server/schools.ts';

export async function load({ locals, setHeaders }) {
	// The Workers response reflects the visitor's language and theme cookies.
	if (!building) setHeaders({ 'cache-control': 'private, no-cache' });
	return { preferences: locals.preferences, detected: !building, schools: await listSchools() };
}
