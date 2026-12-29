import school from '#school';
import { fetchCatalog } from '#lib/state/catalog.ts';

export async function load({ fetch, url, parent }) {
	const { semesters } = school;
	const { preferences } = await parent();
	// `?semester=` picks the semester on the server. A prerendered page cannot vary by query,
	// so the Pages build always renders the default and the page switches after hydration.
	const requested = __PRERENDER__ ? null : url.searchParams.get('semester');
	const semester = requested && semesters.selectable.includes(requested) ? requested : semesters.default;
	try {
		return { semester, catalog: await fetchCatalog(preferences.locale, semester, { fetch }) };
	} catch (error) {
		// Render the page anyway; it shows the error and can retry in the browser.
		console.error(error);
		return { semester, catalog: null };
	}
}
