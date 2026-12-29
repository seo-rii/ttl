import { error } from '@sveltejs/kit';
import school from '#school';

export const prerender = __PRERENDER__ && school.graduation;

export function load() {
	if (!school.graduation) error(404);
}
