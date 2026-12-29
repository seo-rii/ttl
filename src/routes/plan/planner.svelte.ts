import { addDialog, addSnackbar, closeDialog, closeSnackbar } from 'nunui';
import { courseKey, normalize, specialTopic, type CourseIndex, type Offering } from '#lib/graduation/catalog.ts';
import { canonical, type Course, type Need, type Profile, type Requirement, type Translate } from '#lib/graduation/model.ts';
import { categorizer, listCourses } from '#lib/graduation/planner.ts';
import { progressOf } from '#lib/graduation/progress.ts';
import { defaultProfile, simulate } from '#lib/graduation/simulator.ts';
import { planUrl } from '#lib/graduation/share.ts';
import { importTimetable, parsePlan, storageKey, type Plan } from '#lib/graduation/storage.ts';
import { termName, type Settings } from '#lib/settings.svelte.ts';
import { readCurrent } from '#lib/state/storage.ts';
import { untrack } from 'svelte';

/** One hue per requirement, for its card and for the courses that count towards it. */
const HUE: Record<string, number> = {
	general: 326, required: 282, elective: 230, hss: 62, basic: 160, basicElective: 205,
	activities: 120, research: 28, advanced: 302, program: 350
};

/** The order of the cards: what the degree is about first. */
const ORDER = ['general', 'required', 'elective', 'advanced', 'program', 'hss', 'basic', 'basicElective', 'activities', 'research'];

export function hueOf(category: string) {
	return HUE[category] ?? 258;
}

/**
 * Everything the planner page knows: a plan, what follows from it, and what is on screen. A plan is
 * only ever saved after `load()`, so one that is just put in with `open()` leaves the storage alone.
 */
export class Planner {
	#settings: Settings;
	profile = $state<Profile>({ ...defaultProfile });
	courses = $state.raw<Course[]>([]);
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
	report = $derived(simulate(this.profile, this.courses, this.t));
	rows = $derived(this.report.rows.toSorted((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)));
	progress = $derived(progressOf(this.report, this.t));
	taken = $derived(new Map(this.courses.map((course) => [courseKey(course), course])));
	/** The term courses are added to. It stays until another one is chosen. */
	term = $derived(this.#term || this.profile.year + '_' + this.profile.term);
	here = $derived(this.courses.filter((course) => course.semester === this.term));
	filter = $derived(this.#filter === 'other' || this.rows.some((row) => row.id === this.#filter) ? this.#filter : '');
	need = $derived(this.filter ? this.#need : undefined);

	#categorize = $derived(categorizer($state.snapshot(this.profile) as Profile));
	#counted = $derived(new Map(this.report.rows.flatMap((row) => row.used.map((course) => [courseKey(course), row.id]))));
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
		const { major } = this.profile;
		const categorize = this.#categorize;
		return untrack(() => listCourses({
			index, major, categorize, term, query, filter, need, rows: this.rows,
			taken: (course) => (this.taken.get(courseKey(course))?.semester ?? term) !== term
		}));
	});

	/** Courses in this term's saved timetable that are not in the plan. */
	importable = $derived.by(() => {
		if (!this.index) return 0;
		return readCurrent(this.term).filter(({ code }) => {
			const record = code && this.#records.get(canonical(code));
			if (!record) return false;
			// The saved list may not say which special topic it was.
			return specialTopic(record.code) ? !this.here.some((course) => course.code === record.code)
				: !this.taken.has(courseKey({ ...record, semester: this.term }));
		}).length;
	});

	constructor(settings: Settings) {
		this.#settings = settings;
		$effect(() => {
			if (this.storage !== 'ready') return;
			try {
				localStorage.setItem(storageKey, JSON.stringify({ profile: this.profile, courses: this.courses }));
			} catch {
				this.storage = 'error';
			}
		});
	}

	/** Reads the saved plan. The page calls this once it runs in the browser. */
	load() {
		this.loadIndex();
		try {
			const raw = localStorage.getItem(storageKey);
			if (raw !== null) {
				const plan = parsePlan(raw);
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
	open({ profile, courses }: Plan) {
		this.openings++;
		this.profile = profile;
		this.courses = courses;
		this.#term = courses.map((course) => course.semester).sort().at(-1) ?? '';
	}

	/** The plan as plain data. */
	get plan(): Plan {
		return { profile: $state.snapshot(this.profile) as Profile, courses: this.courses };
	}

	/** A link that holds the whole plan. */
	link() {
		return planUrl(this.plan, this.index?.offerings ?? []);
	}

	async loadIndex() {
		this.failed = false;
		try {
			const response = await fetch('/plan/catalog.json');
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
		const key = courseKey(course);
		const before = this.taken.get(key);
		// Without this, the entry term would keep following the profile.
		this.#term = course.semester;
		this.courses = [...this.courses.filter((other) => courseKey(other) !== key), { ...course, preferredProgram: before?.preferredProgram }];
		if (before) {
			const term = this.termLabel(course.semester);
			this.#undoable(this.t(this.#short(course) + ', ' + term + '로 이동됨', this.#short(course) + ' moved to ' + term), [before]);
		}
	}

	remove(course: Course) {
		this.courses = this.courses.filter((other) => courseKey(other) !== courseKey(course));
		this.#undoable(this.t(this.#short(course) + ' 삭제됨', this.#short(course) + ' removed'), [course]);
	}

	prefer(course: Course, preferredProgram?: string) {
		this.courses = this.courses.map((other) => (other === course ? { ...other, preferredProgram } : other));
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
	replace(plan: Plan, onreplace: () => void) {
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
			for (const course of await importTimetable(term)) {
				if (!this.taken.has(courseKey(course))) added.set(courseKey(course), course);
			}
			this.#term = term;
			this.courses = [...this.courses, ...added.values()];
			if (added.size) {
				this.#notify(t(added.size + '과목 가져옴 · 못 딴 과목은 삭제', `${added.size} imported. Remove failed ones`), () => {
					this.courses = this.courses.filter((course) => !added.has(courseKey(course)));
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
			const keys = new Set(before.map(courseKey));
			this.courses = [...this.courses.filter((course) => !keys.has(courseKey(course))), ...before];
		});
	}

	category(course: Course) {
		return this.#counted.get(courseKey(course)) ?? 'other';
	}

	/** Imported courses have no English title of their own. */
	title(course: Course) {
		const record = this.#records.get(canonical(course.code));
		return this.t(course.title, course.english || (record && normalize(record.title) === normalize(course.title) && record.english) || course.title);
	}

	#short(course: Course) {
		const title = this.title(course);
		return title.length > 16 ? title.slice(0, 15).trimEnd() + '…' : title;
	}

	needTitle(need: Need) {
		const [first, second] = need.options ?? [];
		const record = first && (!second || canonical(need.label) === first) ? this.#records.get(first) : undefined;
		return record ? this.t(record.title, record.english || record.title) : need.label;
	}

	termLabel(term: string) {
		const [year, part] = term.split('_');
		return this.t(year + ' ' + termName(Number(part), this.#settings.messages), termName(Number(part), this.#settings.messages) + ' ' + year);
	}

	/** Without the word for "semester", for narrow places. */
	shortTerm(term: string) {
		const [year, part] = term.split('_');
		return this.t(year + ' ' + '봄 여름 가을 겨울'.split(' ')[Number(part) - 1], this.termLabel(term));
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
	if (row.target === null || row.review?.length) return { text: t('확인 필요', 'Needs a check'), state: 'check' } as const;
	if (!row.target) return { text: t('의무 없음', 'Not required'), state: 'done' } as const;
	return { text: t('충족', 'Met'), state: 'done' } as const;
}

