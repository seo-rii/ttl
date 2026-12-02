import { createContext, untrack } from 'svelte';
import type { Settings } from '../settings.svelte.ts';
import { resolveLectures, sameLecture, toggleLecture } from '../core/lectures.ts';
import { parseTermKey } from '../core/terms.ts';
import { timeSegments } from '../core/time.ts';
import type { Catalog, Lecture, LectureIdentity } from '../core/types.ts';
import { fetchCatalog } from './catalog.ts';
import { readSaved, writeSaved } from './storage.ts';

/**
 * Everything about the timetable being planned: the semester and its catalog, the selected and
 * favourite courses, and the transient UI state the timetable and the course list share.
 *
 * Create it during component initialisation, seeded with what the page's load function fetched
 * (on the server or at prerender time). In the browser it reads the saved lists after hydration,
 * reloads the catalog when the semester or locale changes, and saves the selection.
 */
export class Planner {
	/** Term key, e.g. `2026_3`. */
	semester: string = $state('');
	year = $derived(parseTermKey(this.semester).year);
	term = $derived(parseTermKey(this.semester).term);

	catalog: Catalog | null = $state.raw(null);
	status: 'loading' | 'ready' | 'error' = $state('loading');
	segments = $derived(this.catalog ? timeSegments(this.catalog.data) : []);

	selected: Lecture[] = $state.raw([]);
	favorites: Lecture[] = $state.raw([]);

	/** Course previewed in the timetable while it is hovered or focused in the list. */
	preview: Lecture | null = $state.raw(null);
	/** Course whose offering history is open in place of the list. */
	history: Lecture | null = $state.raw(null);
	/** Time filter for the list, as a `slotKey()`. */
	slot: string | null = $state(null);

	/** Semester whose saved lists are loaded; saving is paused while it is null. */
	#loaded: string | null = $state(null);
	/** `locale/semester` of the catalog held, so the server-provided one is not fetched again. */
	#source: string | null = null;
	#attempt = $state(0);

	constructor(settings: Settings, initial: { semester: string; catalog: Catalog | null }) {
		this.semester = initial.semester;
		this.catalog = initial.catalog;
		this.status = initial.catalog ? 'ready' : 'error';
		if (initial.catalog) this.#source = `${settings.locale}/${initial.semester}`;

		// Saved lists live in this browser, so they are only read after hydration.
		$effect(() => {
			untrack(() => {
				if (this.catalog && !this.#loaded) this.#restore(this.semester, this.catalog);
			});
		});

		$effect(() => {
			const semester = this.semester;
			const locale = settings.locale;
			void this.#attempt;
			const source = `${locale}/${semester}`;
			if (source === this.#source) return;

			const controller = new AbortController();
			this.#loaded = null;
			this.status = 'loading';
			fetchCatalog(locale, semester, { signal: controller.signal }).then(
				(catalog) => {
					this.#source = source;
					this.#restore(semester, catalog);
				},
				(error) => {
					if (controller.signal.aborted) return;
					console.error(error);
					this.status = 'error';
				}
			);
			return () => controller.abort();
		});

		$effect(() => {
			if (this.#loaded) writeSaved(this.#loaded, 'selected', this.selected);
		});
		$effect(() => {
			if (this.#loaded) writeSaved(this.#loaded, 'favorites', this.favorites);
		});
	}

	/** Shows a catalog with the selection and favourites saved for its semester. */
	#restore(semester: string, catalog: Catalog) {
		this.selected = resolveLectures(readSaved(semester, 'selected'), catalog.data);
		this.favorites = resolveLectures(readSaved(semester, 'favorites'), catalog.data);
		this.catalog = catalog;
		this.#loaded = semester;
		this.status = 'ready';
	}

	selectSemester(semester: string) {
		if (semester === this.semester) return;
		this.semester = semester;
		this.slot = null;
		this.history = null;
		this.preview = null;
	}

	retry() {
		this.#attempt++;
	}

	isSelected(lecture: LectureIdentity) {
		return this.selected.some((item) => sameLecture(item, lecture));
	}

	isFavorite(lecture: LectureIdentity) {
		return this.favorites.some((item) => sameLecture(item, lecture));
	}

	/** Adds or removes a course. Choosing a course also clears the time filter. */
	toggle(lecture: Lecture) {
		this.slot = null;
		this.selected = toggleLecture(this.selected, lecture);
	}

	remove(lecture: Lecture) {
		this.selected = this.selected.filter((item) => !sameLecture(item, lecture));
	}

	toggleFavorite(lecture: Lecture) {
		this.favorites = toggleLecture(this.favorites, lecture);
	}

	addCustom(entry: Omit<Lecture, 'custom' | 'credit'>) {
		this.selected = [...this.selected, { ...entry, custom: true, credit: 0 }];
	}

	/** Replaces the selection, e.g. with a shared timetable. */
	replace(lectures: Lecture[]) {
		this.selected = lectures;
	}

	/** Maps saved or shared course identities onto the loaded catalog. */
	resolve(identities: LectureIdentity[]): Lecture[] | null {
		return this.catalog ? resolveLectures(identities, this.catalog.data) : null;
	}

	toggleSlot(key: string) {
		this.slot = this.slot === key ? null : key;
	}
}

export const [getPlanner, setPlanner] = createContext<Planner>();
