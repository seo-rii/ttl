import { addDialog, addSnackbar, closeDialog, closeSnackbar } from 'nunui';
import { CHECKED, normalize, type CourseIndex, type Offering } from '#lib/graduation/index.ts';
import type { Course, Need, Requirement, Translate } from '#lib/graduation/model.ts';
import type { Plan, Report, Rules } from '#lib/graduation/rules.ts';
import { shortTermName, termName, type Settings } from '#lib/settings.svelte.ts';
import type { School } from '#schools/school.ts';
import { untrack } from 'svelte';

/**
 * Everything the planner page knows: a plan, what follows from it, and what is on screen. A plan is
 * only ever saved after `load()`, so one that is just put in with `open()` leaves the storage alone.
 */
export class Planner<P extends object = any, R extends Report = any> {
	#settings: Settings;
	readonly school: School;
	readonly rules: Rules<P, R>;
	profile = $state() as P;
	courses = $state.raw<Course[]>([]);
	/** What was ticked off by hand. */
	ticks = $state.raw<string[]>([]);
	index = $state.raw<CourseIndex>();
	failed = $state(false);
	storage = $state<'loading' | 'ready' | 'error'>('loading');
	importing = $state(false);
	/** How many plans were put in as a whole, rather than changed step by step. */
	openings = $state(0);
	query = $state('');
	#term = $state('');
	#filter = $state('');
	#need = $state.raw<Need>();

	t = $derived.by<Translate>(() => (this.#settings.locale === 'ko' ? (ko) => ko : (_, en) => en));
	/** The rules for this profile. */
	counter = $derived.by(() => this.rules.count($state.snapshot(this.profile) as P, this.t));
	report = $derived(this.counter.report(this.courses, this.ticks));
	rows = $derived(this.report.rows);
	progress = $derived(this.counter.progress(this.report));
	taken = $derived(new Map(this.courses.map((course) => [this.key(course), course])));
	/** The term courses are added to. It stays until another one is chosen. */
	term = $derived.by(() => this.#term || this.rules.entry(this.profile));
	here = $derived(this.courses.filter((course) => course.semester === this.term));
	filter = $derived(this.#filter === 'other' || this.rows.some((row) => row.id === this.#filter) ? this.#filter : '');
	need = $derived(this.filter ? this.#need : undefined);

	#counted = $derived.by(() => {
		const counted = new Map<string, string>();
		for (const { used, id } of this.rows) for (const course of used) if (!counted.has(this.key(course))) counted.set(this.key(course), id);
		return counted;
	});
	#records = $derived.by(() => {
		const records = new Map<string, Offering>();
		for (const offering of this.index?.offerings ?? []) {
			if (!records.has(offering.code)) records.set(offering.code, offering);
		}
		return records;
	});

	/** Follows what is searched, not what is added: a course keeps its place when it is added. */
	groups = $derived.by(() => {
		const { index, term, query, filter, need } = this;
		const { counter } = this;
		return untrack(() => counter.list({
			index, term, query, filter, need, rows: this.rows,
			taken: (course) => (this.taken.get(this.key(course))?.semester ?? term) !== term
		}));
	});

	/** Courses in this term's saved timetable that are not in the plan. */
	importable = $derived.by(() => {
		if (!this.index) return 0;
		// Two sections of a course come over as one.
		return new Set(this.rules.saved.readCurrent(this.term).flatMap((saved) => {
			const record = saved.code && this.#records.get(this.rules.canonical(saved.code));
			if (!record) return [];
			// The saved list may not say which special topic it was.
			if (this.rules.varies(record.code)) return this.here.some((course) => course.code === record.code) ? [] : saved;
			const key = this.key({ ...record, semester: this.term });
			return this.taken.has(key) ? [] : key;
		})).size;
	});

	constructor(settings: Settings, school: School, rules: Rules<P, R>) {
		this.#settings = settings;
		this.school = school;
		this.rules = rules;
		this.profile = { ...rules.profile };
		$effect(() => {
			if (this.storage !== 'ready') return;
			try {
				localStorage.setItem(rules.key, rules.write({ profile: this.profile, courses: this.courses, ticks: this.ticks }));
			} catch {
				this.storage = 'error';
			}
		});
	}

	/** Reads the saved plan. The page calls this once it runs in the browser. */
	load() {
		this.loadIndex();
		try {
			const raw = localStorage.getItem(this.rules.key);
			if (raw !== null) {
				const plan = this.rules.parse(raw);
				if (!plan) {
					this.storage = 'error';
					return;
				}
				this.open(plan);
			}
			this.storage = 'ready';
		} catch {
			this.storage = 'error';
		}
	}

	/** Puts in a plan and goes to its last term. */
	open({ profile, courses, ticks = [] }: Plan<P>) {
		this.openings++;
		this.profile = profile;
		this.courses = courses;
		this.ticks = ticks;
		this.#term = courses.map((course) => course.semester).sort().at(-1) ?? '';
	}

	/** The plan as plain data. */
	get plan(): Plan<P> {
		return { profile: $state.snapshot(this.profile) as P, courses: this.courses, ticks: this.ticks };
	}

	/** A link that holds the whole plan. */
	link() {
		return this.rules.link(this.plan, this.index?.offerings ?? []);
	}

	async loadIndex() {
		this.failed = false;
		try {
			const response = await fetch(`/${this.school.id}/plan/catalog.json`);
			if (!response.ok) throw new Error();
			const data: CourseIndex = await response.json();
			if (!Array.isArray(data.offerings) || !data.semesters?.length) throw new Error();
			this.index = data;
		} catch {
			this.failed = true;
		}
	}

	goTo(term: string) {
		this.#term = term;
	}

	/** Narrows the course list to a requirement, or to one of its unmet conditions. */
	show(filter: string, need?: Need) {
		this.#filter = filter;
		this.#need = need;
		this.query = '';
	}

	/** Adds a course, or moves it to its new term. */
	add(course: Course) {
		const key = this.key(course);
		const before = this.taken.get(key);
		// Without this, the entry term would keep following the profile.
		this.#term = course.semester;
		this.courses = [...this.courses.filter((other) => this.key(other) !== key), {
			...course, preferredProgram: before?.preferredProgram, ...(before?.place && !course.place && { place: before.place })
		}];
		this.#unsettle(course.place);
		if (before) {
			const term = this.termLabel(course.semester);
			this.#undoable(this.t(this.#short(course) + ', ' + term + '로 이동됨', this.#short(course) + ' moved to ' + term), [before]);
		}
	}

	remove(course: Course) {
		this.courses = this.courses.filter((other) => this.key(other) !== this.key(course));
		this.#undoable(this.t(this.#short(course) + ' 삭제됨', this.#short(course) + ' removed'), [course]);
	}

	/** Changes where a course counts. */
	change(course: Course, placement: Pick<Course, 'preferredProgram' | 'place'>) {
		this.courses = this.courses.map((other) => (other === course ? { ...other, ...placement } : other));
		this.#unsettle(placement.place);
	}

	/** What was checked there was without this course. */
	#unsettle(place?: string) {
		if (place) this.tick(CHECKED + place, false);
	}

	/** Ticks something off, or takes that back. */
	tick(id: string, done: boolean) {
		this.ticks = done ? [...new Set([...this.ticks, id])] : this.ticks.filter((other) => other !== id);
	}

	/** Changes who the student is. Ticks only stay where they still mean the same. */
	enter(profile: P) {
		const before = this.counter;
		this.profile = profile;
		this.ticks = this.counter.keep?.(this.ticks, before) ?? this.ticks;
	}

	clear() {
		const { t } = this;
		addDialog({
			icon: 'delete_sweep',
			title: t('과목 모두 삭제', 'Remove all courses'),
			text: t('담은 과목 ' + this.courses.length + '개를 삭제할까요?', 'Remove ' + this.courses.length + (this.courses.length === 1 ? ' course' : ' courses') + ' from this plan?'),
			actions: [
				{ text: t('취소', 'Cancel'), onclick: closeDialog },
				{ text: t('모두 삭제', 'Remove all'), onclick: () => {
					const before = this.courses;
					this.courses = [];
					closeDialog();
					this.#undoable(t('과목 모두 삭제됨', 'All courses removed'), before);
				} }
			]
		});
	}

	/** Takes over a shared plan. Asks first if there are courses it would replace. */
	replace(plan: Plan<P>, onreplace: () => void) {
		const { t, plan: before } = this;
		const take = () => {
			this.open(plan);
			onreplace();
			this.#notify(t('공유받은 계획 가져옴', 'Shared plan copied'), () => this.open(before));
		};
		if (!before.courses.length) return take();
		addDialog({
			icon: 'file_copy',
			title: t('내 계획 바꾸기', 'Replace my plan'),
			text: t('내 정보와 담은 ' + before.courses.length + '과목을 덮어쓸까요?',
				'Replace your ' + before.courses.length + (before.courses.length === 1 ? ' course' : ' courses') + ' and settings with the shared plan?'),
			actions: [
				{ text: t('취소', 'Cancel'), onclick: closeDialog },
				{ text: t('바꾸기', 'Replace'), onclick: () => {
					closeDialog();
					take();
				} }
			]
		});
	}

	async importSaved() {
		const { term, t } = this;
		this.importing = true;
		try {
			const added = new Map<string, Course>();
			for (const course of await this.rules.import(term)) {
				if (!this.taken.has(this.key(course))) added.set(this.key(course), course);
			}
			this.#term = term;
			this.courses = [...this.courses, ...added.values()];
			if (added.size) {
				this.#notify(t(added.size + '과목 가져옴 · 못 딴 과목은 삭제', `${added.size} imported. Remove failed ones`), () => {
					this.courses = this.courses.filter((course) => !added.has(this.key(course)));
				});
			} else this.#notify(t('새로 가져올 과목 없음', 'Nothing new to import'));
		} catch {
			this.#notify(t('시간표 불러오기 실패', "Couldn't load the timetable"));
		} finally {
			this.importing = false;
		}
	}

	#notify(text: string, undo?: () => void) {
		// The newest change is the one to undo, so it does not wait for earlier notices.
		closeSnackbar();
		addSnackbar({
			text, dismissable: !undo, duration: 5000,
			actions: undo && [{ text: this.t('되돌리기', 'Undo'), onclick: () => { undo(); closeSnackbar(); } }]
		});
	}

	#undoable(text: string, before: Course[]) {
		this.#notify(text, () => {
			const keys = new Set(before.map((course) => this.key(course)));
			this.courses = [...this.courses.filter((course) => !keys.has(this.key(course))), ...before];
		});
	}

	/** Retakes of a course share a key. */
	key(course: Course) {
		return this.counter.key(course);
	}

	/** The colour of a requirement, for its card and for the courses that count towards it. */
	hue(id: string) {
		return this.rules.hue(id);
	}

	category(course: Course) {
		return this.#counted.get(this.key(course)) ?? 'other';
	}

	/** Imported courses have no English title of their own. */
	title(course: Course) {
		const record = this.#records.get(this.rules.canonical(course.code));
		return this.t(course.title, course.english || (record && normalize(record.title) === normalize(course.title) && record.english) || course.title);
	}

	#short(course: Course) {
		const title = this.title(course);
		return title.length > 16 ? title.slice(0, 15).trimEnd() + '…' : title;
	}

	needTitle(need: Need) {
		const [first, second] = need.options ?? [];
		const record = first && (!second || this.rules.canonical(need.label) === first) ? this.#records.get(first) : undefined;
		// The list has its own title. That of the catalog says more only in English.
		if (need.title) return this.t(need.title, record?.english || need.title);
		return record ? this.t(record.title, record.english || record.title) : need.label;
	}

	termLabel(term: string) {
		const [year, part] = term.split('_');
		return this.t(year + ' ' + termName(Number(part), this.#settings.messages), termName(Number(part), this.#settings.messages) + ' ' + year);
	}

	/** Without the word for "semester", for narrow places. */
	shortTerm(term: string) {
		const [year, part] = term.split('_');
		return this.t(year + ' ' + this.season(Number(part)), this.termLabel(term));
	}

	/** The name of a term, `1` to `4`, as short as it gets. */
	season(part: number) {
		const { messages } = this.#settings;
		return this.t(this.school.messages ? shortTermName(part, messages) : '봄 여름 가을 겨울'.split(' ')[part - 1], termName(part, messages));
	}

	amount(value: number, unit?: Requirement['unit']) {
		if (unit === 'AU') return value + ' AU';
		if (unit === 'courses') return this.t(value + '과목', value + (value === 1 ? ' course' : ' courses'));
		return this.t(value + '학점', value + (value === 1 ? ' credit' : ' credits'));
	}

	/** Credits, AU, or both, e.g. for a course or for a term. */
	credits(courses: readonly Pick<Course, 'credit' | 'au'>[]) {
		const credit = courses.reduce((sum, course) => sum + course.credit, 0);
		const au = courses.reduce((sum, course) => sum + course.au, 0);
		return [credit || !au ? this.amount(credit) : '', au ? this.amount(au, 'AU') : ''].filter(Boolean).join(' ');
	}

	/** One number for a term, where there is no room for two. */
	brief(courses: readonly Course[]) {
		return this.credits(courses.some((course) => course.credit) ? courses.map((course) => ({ ...course, au: 0 })) : courses);
	}
}

/** What is left of a requirement, in words, and whether that is good news. */
export function standing(row: Requirement, planner: Planner) {
	const { t } = planner;
	const left = row.target === null ? 0 : Math.max(0, row.target - row.earned);
	if (left) return { text: t(planner.amount(left, row.unit) + ' 남음', planner.amount(left, row.unit) + ' left'), state: 'left' } as const;
	if (row.target !== null && row.needs.length) return { text: t('남은 과목 있음', 'Courses left'), state: 'left' } as const;
	if (row.unknown) return { text: t('자료 없음', 'No data'), state: 'check' } as const;
	if (row.target === null || (row.review?.length && !row.settled)) return { text: t('확인 필요', 'Needs a check'), state: 'check' } as const;
	if (!row.target) return { text: t('의무 없음', 'Not required'), state: 'done' } as const;
	return { text: t('충족', 'Met'), state: 'done' } as const;
}

