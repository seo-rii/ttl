import { building } from '$app/env';

export function load({ locals, setHeaders }) {
	// The Workers response reflects the visitor's language and theme cookies.
	if (!building) setHeaders({ 'cache-control': 'private, no-cache' });
	return { preferences: locals.preferences, detected: !building };
}
