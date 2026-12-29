import { SCHOOLS } from '../../schools/index.ts';

/**
 * Where the first two addresses of the site lead. They were KAIST's while it was the only university: links from that
 * time are opened by its pages, with all that follows the path. Whoever has been here before goes on with the university
 * that was open last. Null if `/` is to show all universities, as it does to anybody new, and to everybody at `/?all`.
 *
 * This runs before the page is drawn, as a script in its head, so it must not use anything from outside of itself.
 */
export function forward({ pathname, search, hash }: Pick<Location, 'pathname' | 'search' | 'hash'>, saved: () => Record<string, unknown>, schools: readonly string[]): string | null {
	if (/^\/plan\/?$/.test(pathname)) return '/kaist/plan' + search + hash;
	if (pathname !== '/') return null;
	if (hash.length > 1 || /[?&]semester=/.test(search)) return '/kaist' + search + hash;
	if (/[?&]all\b/.test(search)) return null;
	try {
		const storage = saved();
		const last = storage['ttl-school'];
		if (schools.includes(String(last))) return '/' + last + search;
		// What KAIST's pages have saved since before there were others.
		if (Object.keys(storage).some((key) => /^(\d{4}_[1-4](data|fav|hue|tables|exam)|ttl-graduation-v1$)/.test(key))) return '/kaist' + search;
	} catch {
		// The browser keeps nothing, or does not let us see it.
	}
	return null;
}

/** The script that takes a visitor there without showing the page they leave. */
export const START = `<script>{const to=(${forward})(location,()=>localStorage,${JSON.stringify(SCHOOLS)});if(to){document.documentElement.style.visibility='hidden';location.replace(to)}}</script>`;
