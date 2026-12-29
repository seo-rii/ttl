import { createContext, untrack } from 'svelte';
import type { Locale, Settings } from '../settings.svelte.ts';
import { enterExam, examOf, hasExams, noOwnExams, type Exam, type OwnExams } from '../core/exams.ts';
import { commonCourses, resolveLectures, restoreLectures, sameLecture, toggleLecture } from '../core/lectures.ts';
import { shareUrl } from '../core/links.ts';
import { assignHues, courseKey, pickHue, sharedHues } from '../core/palette.ts';
import { parseTermKey } from '../core/terms.ts';
import { classPeriods, conflictsWith, formatRange, sameRange, tableDays } from '../core/time.ts';
import type { Catalog, Lecture, LectureIdentity, TimeRange, TimeSlot } from '../core/types.ts';
import { fetchCatalog } from './catalog.ts';
import { readExams, readHues, readSaved, writeExams, writeHues, writeSaved, type SavedList } from './storage.ts';

/** What the timetable's card shows. */
export type TableMode = 'class' | 'midterm' | 'final' | 'map';

type LoadedCatalog = Catalog & { semester: string; locale: Locale };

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
	// Keep the visible timetable labelled with its own term while the next catalog loads.
	catalog: LoadedCatalog | null = $state.raw(null);
	year = $derived(parseTermKey(this.catalog?.semester ?? this.semester).year);
	term = $derived(parseTermKey(this.catalog?.semester ?? this.semester).term);
	status: 'loading' | 'ready' | 'error' = $state('loading');
	/** The rows of the time filter: when this term's classes meet. */
	periods = $derived(classPeriods(this.catalog?.data ?? [], this.term));
	days = $derived(tableDays(this.catalog?.data ?? []));

	selected: Lecture[] = $state.raw([]);
	favorites: Lecture[] = $state.raw([]);
	#hidden: Record<SavedList, LectureIdentity[]> = { selected: [], favorites: [] };
	/** Colours of the selected courses. A shared timetable has its own, from `sharedHues()`. */
	#hues: ReadonlyMap<string, number> = $state.raw(new Map());

	#exams: OwnExams = $state.raw(noOwnExams());

	/** Course previewed in the timetable while it is hovered or focused in the list. */
	preview: Lecture | null = $state.raw(null);
	/** Course whose chip or block is hovered or focused. Its blocks light up. */
	pointed: Lecture | null = $state.raw(null);
	/** Course whose details, or exam time to change, are open, and the button that opened them. */
	details: { lecture: Lecture; anchor: HTMLElement; exam?: Exam } | null = $state.raw(null);
	/** Course whose offering history is open in place of the list. */
	history: Lecture | null = $state.raw(null);
	/** Time filter for the list. */
	slot: TimeRange | null = $state.raw(null);

	/** The mode chosen for the timetable, which shows the classes if it cannot offer this one. */
	mode = $state<TableMode>('class');
	/** The exams that the timetable and the course list show in place of the classes. */
	exam: Exam | null = $derived((this.mode === 'midterm' || this.mode === 'final') && hasExams(this.term) ? this.mode : null);

	#attempt = $state(0);

	constructor(settings: Settings, initial: { semester: string; catalog: Catalog | null }) {
		this.semester = initial.semester;
		this.catalog = initial.catalog && { ...initial.catalog, semester: initial.semester, locale: settings.locale };
		this.status = initial.catalog ? 'ready' : 'error';

		$effect(() => {
			const semester = this.semester;
			const locale = settings.locale;
			void this.#attempt;
			const cached = untrack(() => this.catalog);
			// Hydrating or returning to the last catalog after a failed or cancelled load.
			if (cached?.locale === locale && cached.semester === semester) {
				this.#restore(cached);
				return;
			}

			const controller = new AbortController();
			this.#leave();
			this.status = 'loading';
			fetchCatalog(locale, semester, { signal: controller.signal }).then(
				(catalog) => {
					if (controller.signal.aborted) return;
					this.#restore({ ...catalog, semester, locale });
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
	#restore(catalog: LoadedCatalog) {
		for (const list of ['selected', 'favorites'] as const) {
			const { visible, hidden } = restoreLectures(readSaved(catalog.semester, list), catalog.data);
			this[list] = visible;
			this.#hidden[list] = hidden;
			if (list === 'selected') this.#hues = assignHues([...visible, ...hidden], readHues(catalog.semester));
		}
		this.#exams = readExams(catalog.semester);
		this.catalog = catalog;
		this.status = 'ready';
	}

	#save(list: SavedList, lectures: Lecture[]) {
		if (this.status !== 'ready') return;
		this[list] = lectures;
		const saved = [...lectures, ...this.#hidden[list]];
		writeSaved(this.semester, list, saved);
		if (list === 'selected') {
			this.#hues = assignHues(saved, this.#hues);
			writeHues(this.semester, this.#hues);
		}
	}

	selectSemester(semester: string) {
		if (semester === this.semester) return;
		this.status = 'loading';
		this.semester = semester;
		this.slot = null;
		this.#leave();
	}

	/** Closes whatever is about a course of the catalog that is being replaced. */
	#leave() {
		this.preview = null;
		this.pointed = null;
		this.details = null;
		this.history = null;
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

	/** The hue of a selected course, or the one a course would get if it were added now. */
	hueOf(lecture: Lecture): number {
		return this.#hues.get(courseKey(lecture)) ?? pickHue(this.#hues.values());
	}

	/** The hues of a shared timetable, where the courses the user takes too have the same as here. */
	sharedHues(lectures: Lecture[]) {
		return sharedHues(lectures, this.#hues, commonCourses(this.selected, lectures));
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

	/** When the course has this exam: empty while the time is not known, null if there is none. */
	examOf(lecture: Lecture, exam: Exam): TimeSlot[] | null {
		return examOf(lecture, exam, this.#exams);
	}

	/** The times that a timetable of this exam, or of the classes, has for a course. */
	timesOf(lecture: Lecture, exam: Exam | null): TimeSlot[] {
		return exam ? this.examOf(lecture, exam) ?? [] : lecture.time;
	}

	/** The chosen courses whose exams, or classes, are at the same time as those of this one. */
	conflictsOf(lecture: Lecture, exam: Exam | null): Lecture[] {
		return conflictsWith(lecture, this.selected, (item) => this.timesOf(item, exam));
	}

	/** What the user entered in place of the catalog's time: another time, null for no exam, or nothing. */
	ownExam(lecture: Lecture, exam: Exam): TimeSlot | null | undefined {
		return this.#exams[exam].get(courseKey(lecture));
	}

	/** Enters an exam time, null for no exam, or undefined to go back to the catalog's. */
	enterExam(lecture: Lecture, exams: readonly Exam[], time: TimeSlot | null | undefined) {
		if (this.status !== 'ready') return;
		const [official] = lecture.exam ?? [];
		const same = time && official && time.date === official.date && formatRange(time) === formatRange(official);
		this.#exams = enterExam(this.#exams, lecture, exams, same ? undefined : time);
		writeExams(this.semester, this.#exams);
	}

	addCustom(entry: Omit<Lecture, 'custom' | 'credit'>) {
		// It has no exams, so it would not be seen among them.
		if (this.exam) this.mode = 'class';
		this.#save('selected', [...this.selected, { ...entry, custom: true, credit: 0 }]);
	}

	/** Replaces the selection, e.g. with a shared timetable. */
	replace(lectures: Lecture[]) {
		if (this.status !== 'ready') return;
		// The courses keep the colours they were shown in.
		this.#hues = this.sharedHues(lectures);
		this.#hidden.selected = [];
		this.#save('selected', lectures);
	}

	/** Maps saved or shared course identities onto the loaded catalog. */
	resolve(identities: LectureIdentity[]): Lecture[] | null {
		return this.catalog ? resolveLectures(identities, this.catalog.data) : null;
	}

	/** A link to these courses, which belong to the loaded catalog. */
	link(lectures: Lecture[]) {
		return this.catalog ? shareUrl(lectures, this.catalog.semester, this.catalog.data) : '';
	}

	/** With `exam`, opens the course's time of that exam instead of its details. */
	showDetails(lecture: Lecture, anchor: HTMLElement, exam?: Exam) {
		// After this click, or it would count as one outside the details and close them.
		setTimeout(() => {
			if (this.status === 'ready') this.details = { lecture, anchor, exam };
		});
	}

	/** Filters by this time, or by none if it is the one already chosen. */
	toggleSlot(range: TimeRange | null) {
		this.history = null;
		this.slot = sameRange(this.slot, range) ? null : range;
	}
}

export const [getPlanner, setPlanner] = createContext<Planner>();
