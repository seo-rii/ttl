import type { Handle } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { COOKIES, DEFAULT_PREFERENCES, resolvePreferences } from '#lib/core/preferences.ts';

export const handle: Handle = async ({ event, resolve }) => {
	// Prerendering has no visitor; the browser applies their preferences after hydration.
	const preferences = building
		? DEFAULT_PREFERENCES
		: resolvePreferences({
				locale: event.cookies.get(COOKIES.locale),
				theme: event.cookies.get(COOKIES.theme),
				languages: event.request.headers.get('accept-language')
			});
	event.locals.preferences = preferences;

	// Render <html> with the right language and theme so there is no flash before hydration.
	const theme = preferences.theme === 'system' ? '' : ` data-theme="${preferences.theme}"`;
	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%ttl.lang%', preferences.locale).replace('%ttl.theme%', theme)
	});
};
