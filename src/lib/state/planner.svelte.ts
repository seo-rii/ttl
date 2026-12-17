import { createContext, untrack } from 'svelte';
import type { Settings } from '../settings.svelte.ts';
import { resolveLectures, restoreLectures, sameLecture, toggleLecture } from '../core/lectures.ts';
import { parseTermKey } from '../core/terms.ts';
import { tableDays, timeSegments } from '../core/time.ts';
import type { Catalog, Lecture, LectureIdentity } from '../core/types.ts';
import { fetchCatalog } from './catalog.ts';
import { readSaved, writeSaved, type SavedList } from './storage.ts';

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
	segments = $derived(this.catalog ? timeSegments(this.catalog.data, 0) : []);
	days = $derived(tableDays(this.catalog?.data ?? []));

	selected: Lecture[] = $state.raw([]);
	favorites: Lecture[] = $state.raw([]);
	#hidden: Record<SavedList, LectureIdentity[]> = { selected: [], favorites: [] };

	/** Course previewed in the timetable while it is hovered or focused in the list. */
	preview: Lecture | null = $state.raw(null);
	/** Course whose offering history is open in place of the list. */
	history: Lecture | null = $state.raw(null);
	/** Time filter for the list, as a `slotKey()`. */
	slot: string | null = $state(null);

	/** `locale/semester` of the catalog held, so the server-provided one is not fetched again. */
	#source: string | null = null;
	#attempt = $state(0);

	constructor(settings: Settings, initial: { semester: string; catalog: Catalog | null }) {
		this.semester = initial.semester;
		this.catalog = initial.catalog;
		this.status = initial.catalog ? 'ready' : 'error';
		if (initial.catalog) this.#source = `${settings.locale}/${initial.semester}`;

		$effect(() => {
			const semester = this.semester;
			const locale = settings.locale;
			void this.#attempt;
			const source = `${locale}/${semester}`;
			const cached = untrack(() => this.catalog);
			// Hydrating or returning to the last catalog after a failed or cancelled load.
			if (source === this.#source && cached) {
				this.#restore(semester, cached);
				return;
			}

			const controller = new AbortController();
			this.preview = null;
			this.history = null;
			this.status = 'loading';
			fetchCatalog(locale, semester, { signal: controller.signal }).then(
				(catalog) => {
					if (controller.signal.aborted) return;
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
	}

	/** Restore without writing back. A different locale can hide some saved courses. */
	#restore(semester: string, catalog: Catalog) {
		for (const list of ['selected', 'favorites'] as const) {
			const { visible, hidden } = restoreLectures(readSaved(semester, list), catalog.data);
			this[list] = visible;
			this.#hidden[list] = hidden;
		}
		this.catalog = catalog;
		this.status = 'ready';
	}

	#save(list: SavedList, lectures: Lecture[]) {
		if (this.status !== 'ready') return;
		this[list] = lectures;
		writeSaved(this.semester, list, [...lectures, ...this.#hidden[list]]);
	}

	selectSemester(semester: string) {
		if (semester === this.semester) return;
		this.status = 'loading';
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
		this.#save('selected', toggleLecture(this.selected, lecture));
	}

	remove(lecture: Lecture) {
		this.#save('selected', this.selected.filter((item) => !sameLecture(item, lecture)));
	}

	toggleFavorite(lecture: Lecture) {
		this.#save('favorites', toggleLecture(this.favorites, lecture));
	}

	addCustom(entry: Omit<Lecture, 'custom' | 'credit'>) {
		this.#save('selected', [...this.selected, { ...entry, custom: true, credit: 0 }]);
	}

	/** Replaces the selection, e.g. with a shared timetable. */
	replace(lectures: Lecture[]) {
		if (this.status !== 'ready') return;
		this.#hidden.selected = [];
		this.#save('selected', lectures);
	}

	/** Maps saved or shared course identities onto the loaded catalog. */
	resolve(identities: LectureIdentity[]): Lecture[] | null {
		return this.catalog ? resolveLectures(identities, this.catalog.data) : null;
	}

	toggleSlot(key: string) {
		this.history = null;
		this.slot = this.slot === key ? null : key;
	}
}

export const [getPlanner, setPlanner] = createContext<Planner>();
