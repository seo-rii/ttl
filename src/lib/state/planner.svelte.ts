import { addSnackbar, closeSnackbar } from 'nunui';
import { createContext, untrack } from 'svelte';
import { on } from 'svelte/events';
import type { Locale, Settings } from '../settings.svelte.ts';
import { calendarDays, enterExam, examModes, examOf, noOwnExams, setPeriod, type Exam, type ExamRange, type OwnExams } from '../core/exams.ts';
import { commonCourses, resolveLectures, restoreLectures, sameLecture, toggleLecture } from '../core/lectures.ts';
import { shareUrl } from '../core/links.ts';
import { assignHues, courseKey, displayHue, pickHue, sharedHues, timetablePalette } from '../core/palette.ts';
import { lightOf } from '../../schools/colours.ts';
import { cleanName, freeId, freeName, shortName, tableNumber, type TableInfo } from '../core/tables.ts';
import { parseTermKey } from '../core/terms.ts';
import { classPeriods, conflictsWith, sameRange, tableDays } from '../core/time.ts';
import type { Catalog, Lecture, LectureIdentity, TimeRange, TimeSlot } from '../core/types.ts';
import { fetchCatalog } from './catalog.ts';
import { fill } from '../string/fill.ts';
import { Saved, type SavedList } from './storage.ts';
import type { School } from '../../schools/school.ts';

/** What the timetable's card shows. */
export type TableMode = 'class' | 'midterm' | 'final' | 'map';

type LoadedCatalog = Catalog & { semester: string; locale: Locale };

/** What a timetable is made of: the courses, also those that the current language does not have, and their colours. */
interface Contents {
	courses: LectureIdentity[];
	hues: ReadonlyMap<string, number>;
}

const NOTHING: Contents = { courses: [], hues: new Map() };

/**
 * Everything about the timetables being planned: the semester and its catalog, the timetables the user
 * has for it, the courses of the current one, the favourites, and the transient UI state that the
 * timetable and the course list share.
 *
 * Create it during component initialisation, seeded with what the page's load function fetched
 * (on the server or at prerender time). In the browser it reads the saved lists after hydration,
 * reloads the catalog when the semester or locale changes, and saves the selection.
 */
export class Planner {
	#settings: Settings;
	#school: School;
	#palette: readonly number[];
	#saved: Saved;

	/** Term key, e.g. `2026_3`. */
	semester: string = $state('');
	// Keep the visible timetable labelled with its own term while the next catalog loads.
	catalog: LoadedCatalog | null = $state.raw(null);
	year = $derived(parseTermKey(this.catalog?.semester ?? this.semester).year);
	term = $derived(parseTermKey(this.catalog?.semester ?? this.semester).term);
	status: 'loading' | 'ready' | 'error' = $state('loading');
	/** The rows of the time filter: when this term's classes meet. */
	periods = $derived.by(() => classPeriods(this.catalog?.data ?? [], this.term, this.#school.periods));
	days = $derived(tableDays(this.catalog?.data ?? []));

	/** The user's timetables of the semester. */
	tables: TableInfo[] = $state.raw([{ id: '' }]);
	/** The id of the current one. Another tab may have another one open. */
	table = $state('');
	/** What was saved is known, which the server never does. */
	restored = $state(false);
	/** The id of the timetable that is being compared with the current one. */
	compared: string | null = $state(null);

	/** The courses of the current timetable. */
	selected: Lecture[] = $state.raw([]);
	favorites: Lecture[] = $state.raw([]);
	#hidden: Record<SavedList, LectureIdentity[]> = { selected: [], favorites: [] };
	/** Colours of the selected courses. A timetable beside this one has its own, from `sharedHues()`. */
	#hues: ReadonlyMap<string, number> = $state.raw(new Map());

	#exams: OwnExams = $state.raw(noOwnExams());

	/** Course previewed in the timetable while it is hovered or focused in the list. */
	preview: Lecture | null = $state.raw(null);
	/** Course whose chip or block is hovered or focused. Its blocks light up. */
	pointed: Lecture | null = $state.raw(null);
	/** Course whose details, or exam time to change, are open, and the button that opened them. */
	details: { lecture: Lecture; anchor: HTMLElement; exam?: Exam; index?: number } | null = $state.raw(null);
	/** Course whose offering history is open in place of the list. */
	history: Lecture | null = $state.raw(null);
	/** Time filter for the list. */
	slot: TimeRange | null = $state.raw(null);

	announced = $derived.by(() => this.#school.exams[this.semester]);
	examModes = $derived(examModes(this.term, this.announced));
	periodsOfExams = $derived({
		midterm: this.#exams.periods?.midterm ?? this.announced?.midterm,
		final: this.#exams.periods?.final ?? this.announced?.final
	});
	examDays = $derived({
		midterm: calendarDays(this.periodsOfExams.midterm),
		final: calendarDays(this.periodsOfExams.final)
	});

	ownPeriod(exam: Exam) {
		return this.#exams.periods?.[exam];
	}

	changePeriod(exam: Exam, range?: ExamRange) {
		if (this.status !== 'ready') return;
		this.#exams = setPeriod(this.#exams, exam, range);
		this.#saved.writeExams(this.semester, this.#exams);
	}
	/** The mode chosen for the timetable, which shows the classes if it cannot offer this one. */
	mode = $state<TableMode>('class');
	/** The exams that the timetable and the course list show in place of the classes. */
	exam: Exam | null = $derived((this.mode === 'midterm' || this.mode === 'final') && this.examModes.includes(this.mode) ? this.mode : null);

	#attempt = $state(0);
	#customs = new Map<string, Lecture>();
	#fleeting = false;

	constructor(settings: Settings, school: School, initial: { semester: string; locale: Locale; catalog: Catalog | null }) {
		this.#settings = settings;
		this.#school = school;
		this.#palette = timetablePalette(lightOf(school.colours).hue);
		this.#saved = new Saved(school.id);
		this.semester = initial.semester;
		this.catalog = initial.catalog && { ...initial.catalog, semester: initial.semester, locale: initial.locale };
		this.status = initial.catalog ? 'ready' : 'error';

		$effect(() => {
			const semester = this.semester;
			const locale = settings.locale;
			void this.#attempt;
			const cached = untrack(() => this.catalog);
			// Hydrating or returning to the last catalog after a failed or cancelled load.
			if (cached?.locale === locale && cached.semester === semester) {
				untrack(() => this.#restore(cached));
				return;
			}

			const controller = new AbortController();
			this.#leave();
			this.status = 'loading';
			fetchCatalog(school, locale, semester, { signal: controller.signal }).then(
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

		// Another tab has changed something, which must not be overwritten with what is known here.
		$effect(() => on(window, 'storage', ({ key }) => {
			if (key !== null && !this.#saved.isOf(key, this.semester)) return;
			if (this.catalog && this.status === 'ready') this.#restore(this.catalog);
		}));
	}

	/** Restore without writing back. A different locale can hide some saved courses. */
	#restore(catalog: LoadedCatalog) {
		const { semester } = catalog;
		const stays = this.restored && this.catalog?.semester === semester;
		const { visible, hidden } = restoreLectures(this.#saved.read(semester, 'favorites'), catalog.data);
		this.favorites = visible;
		this.#hidden.favorites = hidden;
		this.#exams = this.#saved.readExams(semester);
		this.catalog = catalog;
		const { current, tables } = this.#saved.readTables(semester);
		this.tables = tables;
		const has = (id: string | null) => tables.some((table) => table.id === id);
		if (!has(this.compared)) this.compared = null;
		this.#open(stays && has(this.table) ? this.table : current);
		this.restored = true;
		this.status = 'ready';
	}

	/** Equal custom entries are the same object whenever they are read, or their blocks would come and go. */
	#steady(lectures: Lecture[]) {
		const used = new Set<string>();
		return lectures.map((lecture) => {
			if (!lecture.custom) return lecture;
			let key = courseKey(lecture) + (lecture.where ?? '');
			while (used.has(key)) key += '+';
			used.add(key);
			const known = this.#customs.get(key) ?? lecture;
			this.#customs.set(key, known);
			return known;
		});
	}

	#read(id: string, { semester, data }: LoadedCatalog) {
		const { visible, hidden } = restoreLectures(this.#saved.read(semester, 'selected', id), data);
		return { visible: this.#steady(visible), hidden };
	}

	/** Shows a timetable in place of the current one. */
	#open(id: string) {
		if (!this.catalog) return;
		const { visible, hidden } = this.#read(id, this.catalog);
		if (id !== this.table) this.#leaveCourses();
		this.table = id;
		this.selected = visible;
		this.#hidden.selected = hidden;
		this.#hues = assignHues([...visible, ...hidden], this.#saved.readHues(this.catalog.semester, id));
		if (this.compared === id) this.compared = null;
	}

	/**
	 * Changes which timetables a semester has, going by what is saved now rather than by what this tab knows.
	 * `open` is the one to go on with, if it is another one.
	 */
	#arrange(semester: string, change: (tables: TableInfo[]) => TableInfo[], open?: string) {
		const saved = this.#saved.readTables(semester);
		this.#saved.writeTables(semester, { current: open ?? saved.current, tables: change(saved.tables) });
		if (this.status !== 'ready' || semester !== this.semester) return;
		const { current, tables } = this.#saved.readTables(semester);
		this.tables = tables;
		if (open !== undefined) this.#open(current);
	}

	/**
	 * Adds a timetable and goes on with it. It gets a new id if it has none, or if another one has it by now.
	 * An unused timetable can give way to it.
	 */
	#insert(semester: string, table: Partial<TableInfo>, { courses, hues }: Contents, place = Infinity, unused?: string) {
		const others = this.#saved.readTables(semester).tables.filter(({ id }) => id !== unused);
		const id = table.id === undefined || others.some((other) => other.id === table.id) ? freeId(others) : table.id;
		if (unused !== undefined) this.#saved.removeTable(semester, unused);
		this.#saved.write(semester, 'selected', courses, id);
		this.#saved.writeHues(semester, hues, id);
		this.#arrange(semester, () => [...others.slice(0, place), { ...table, id }, ...others.slice(place)], id);
		return id;
	}

	#isUnused(semester: string, { id, name }: TableInfo) {
		return !name && !this.#saved.read(semester, 'selected', id).length;
	}

	#contents(): Contents {
		return { courses: [...this.selected, ...this.#hidden.selected], hues: this.#hues };
	}

	/** The courses of any of the timetables, as far as the current language has them. */
	lecturesOf(id: string): Lecture[] {
		if (id === this.table) return this.selected;
		// This is another list whenever something else than the current timetable has changed.
		void this.tables;
		return this.catalog ? this.#read(id, this.catalog).visible : [];
	}

	/** What a timetable is called: "시간표 2" in the current language, unless the user has named it. */
	nameOf({ id, name }: TableInfo) {
		return name ?? fill(this.#settings.messages.TABLE_NUMBER, { n: tableNumber(id) });
	}

	/** Makes another of the timetables the current one. */
	openTable(id: string) {
		if (this.status === 'ready' && id !== this.table) this.#arrange(this.semester, (tables) => tables, id);
	}

	/** Goes on with a new, empty timetable. */
	addTable() {
		if (this.status === 'ready') this.#insert(this.semester, {}, NOTHING);
	}

	/** Goes on with a copy of the current timetable, which is listed after it. */
	copyTable() {
		if (this.status !== 'ready') return;
		const place = this.tables.findIndex(({ id }) => id === this.table);
		const { name, from } = this.tables[place];
		const original = this.nameOf(this.tables[place]);
		this.#insert(this.semester, { name: name && freeName(name, this.tables), from }, this.#contents(), place + 1);
		this.#notify(fill(this.#settings.messages.TABLE_COPIED, { name: shortName(original) }));
	}

	/** Names the current timetable. Without a name it goes by its number again. */
	renameTable(name: string) {
		if (this.status !== 'ready') return;
		this.#settle();
		let chosen = cleanName(name);
		if (chosen === this.nameOf({ id: this.table })) chosen = undefined;
		this.#arrange(this.semester, (tables) => tables.map((table) => (table.id === this.table ? { ...table, name: chosen } : table)));
	}

	/** Deletes the current timetable and goes on with the one next to it or, if there is none, with an empty one. */
	deleteTable() {
		if (this.status !== 'ready') return;
		const { semester, tables } = this;
		const place = tables.findIndex(({ id }) => id === this.table);
		const table = tables[place];
		const contents = this.#contents();
		this.#saved.removeTable(semester, table.id);
		this.#arrange(semester, (saved) => saved.filter(({ id }) => id !== table.id), (tables[place + 1] ?? tables[place - 1])?.id ?? '');
		this.#notify(fill(this.#settings.messages.TABLE_DELETED, { name: shortName(this.nameOf(table)) }), () => {
			const [first, ...others] = this.#saved.readTables(semester).tables;
			// The empty one that took its place.
			const unused = !others.length && this.#isUnused(semester, first) ? first.id : undefined;
			this.#insert(semester, table, contents, place, unused);
		});
	}

	/**
	 * Goes on with a timetable made of shared courses, in the colours they were shown in. It is a new one, unless the
	 * current one is empty and has no name. `from` is the hash of the link.
	 */
	adopt(shared: LectureIdentity[], from: string, onundo: () => void) {
		if (this.status !== 'ready' || !this.catalog) return;
		const { semester, tables } = this;
		const place = tables.findIndex(({ id }) => id === this.table);
		const before = tables[place];
		const { visible, hidden } = restoreLectures(shared, this.catalog.data);
		const contents = { courses: [...visible, ...hidden], hues: this.sharedHues(visible) };
		const name = freeName(this.#settings.messages.RECEIVED_TABLE, tables);
		const unused = this.#isUnused(semester, before);
		const id = unused
			? this.#insert(semester, { id: before.id, name, from }, contents, place, before.id)
			: this.#insert(semester, { name, from }, contents);
		this.#notify(this.#settings.messages.TABLE_ADOPTED, () => {
			if (unused) this.#insert(semester, before, NOTHING, place, id);
			else {
				this.#saved.removeTable(semester, id);
				this.#arrange(semester, (saved) => saved.filter((table) => table.id !== id), before.id);
			}
			onundo();
		}, true);
	}

	/** With `fleeting`, undoing would take later changes with it, so the offer ends with the first of them. */
	#notify(text: string, undo?: () => void, fleeting = false) {
		// The newest change is the one to undo, so it does not wait for earlier notices.
		closeSnackbar();
		addSnackbar({
			text, dismissable: !undo, duration: 5000,
			actions: undo && [{ text: this.#settings.messages.UNDO, onclick: () => { closeSnackbar(); undo(); } }],
			onclose: () => (this.#fleeting = false)
		});
		this.#fleeting = fleeting;
	}

	#settle() {
		if (this.#fleeting) closeSnackbar();
	}

	#save(list: SavedList, lectures: Lecture[]) {
		if (this.status !== 'ready') return;
		this[list] = lectures;
		const saved = [...lectures, ...this.#hidden[list]];
		if (list === 'favorites') return this.#saved.write(this.semester, list, saved);
		this.#settle();
		this.#hues = assignHues(saved, this.#hues);
		this.#saved.write(this.semester, list, saved, this.table);
		this.#saved.writeHues(this.semester, this.#hues, this.table);
	}

	selectSemester(semester: string) {
		if (semester === this.semester) return;
		this.status = 'loading';
		this.semester = semester;
		this.slot = null;
		this.compared = null;
		this.#leave();
	}

	/** Closes whatever is about a course of the catalog that is being replaced. */
	#leave() {
		this.#leaveCourses();
		this.history = null;
	}

	/** Closes whatever is about a course on the timetable that is being replaced. */
	#leaveCourses() {
		this.preview = null;
		this.pointed = null;
		this.details = null;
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
	hueOf(lecture: Lecture, shared?: ReadonlyMap<string, number> | null): number {
		const key = courseKey(lecture);
		return displayHue(this.#palette, shared?.get(key) ?? this.#hues.get(key) ?? pickHue(this.#hues.values()));
	}

	/** The hues of another timetable, where the courses that are here too have the same as here. */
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
		return examOf(lecture, exam, this.#exams, this.examDays[exam]);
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
	ownExam(lecture: Lecture, exam: Exam, index = 0): TimeSlot | null | undefined {
		const own = this.#exams[exam].get(courseKey(lecture));
		return Array.isArray(own) ? own[index] : own;
	}

	/** Enters an exam time, null for no exam, or undefined to go back to the catalog's. */
	enterExam(lecture: Lecture, exams: readonly Exam[], time: TimeSlot | null | undefined, index = 0) {
		if (this.status !== 'ready') return;
		this.#exams = enterExam(this.#exams, lecture, exams, time, index);
		this.#saved.writeExams(this.semester, this.#exams);
	}

	addCustom(entry: Omit<Lecture, 'custom' | 'credit'>) {
		// It has no exams, so it would not be seen among them.
		if (this.exam) this.mode = 'class';
		this.#save('selected', this.#steady([...this.selected, { ...entry, custom: true, credit: 0 }]));
	}

	/** Maps saved or shared course identities onto the loaded catalog. */
	resolve(identities: LectureIdentity[]): Lecture[] | null {
		return this.catalog ? resolveLectures(identities, this.catalog.data) : null;
	}

	/** A link to these courses, which belong to the loaded catalog. */
	link(lectures: Lecture[]) {
		return this.catalog ? shareUrl(lectures, this.catalog.semester, this.catalog.data, this.#school) : '';
	}

	/** With `exam`, opens the course's time of that exam instead of its details. */
	showDetails(lecture: Lecture, anchor: HTMLElement, exam?: Exam, index = 0) {
		// After this click, or it would count as one outside the details and close them.
		setTimeout(() => {
			if (this.status === 'ready') this.details = { lecture, anchor, exam, index };
		});
	}

	/** Filters by this time, or by none if it is the one already chosen. */
	toggleSlot(range: TimeRange | null) {
		this.history = null;
		this.slot = sameRange(this.slot, range) ? null : range;
	}
}

export const [getPlanner, setPlanner] = createContext<Planner>();
