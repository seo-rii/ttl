import { courseKey, courseTypes, englishType, specialTopic, type CourseIndex } from '#lib/graduation/catalog.ts';
import { canonical, type Profile, type Translate } from '#lib/graduation/model.ts';
import { categorizer, listCourses } from '#lib/graduation/planner.ts';
import { progressOf } from '#lib/graduation/progress.ts';
import type { Rules } from '#lib/graduation/rules.ts';
import { decodePlan, planUrl } from '#lib/graduation/share.ts';
import { defaultProfile, simulate, type Report } from '#lib/graduation/simulator.ts';
import { importTimetable, parsePlan, saved, storageKey, years } from '#lib/graduation/storage.ts';
import Notes from './Notes.svelte';
import { describeProfile } from './paths.ts';
import Placement from './Placement.svelte';
import Settings from './Settings.svelte';

/** One hue per requirement, for its card and for the courses that count towards it. */
const HUE: Record<string, number> = {
	general: 326, required: 282, elective: 230, hss: 62, basic: 160, basicElective: 205,
	activities: 120, research: 28, advanced: 302, program: 350
};

/** The order of the cards: what the degree is about first. */
const ORDER = ['general', 'required', 'elective', 'advanced', 'program', 'hss', 'basic', 'basicElective', 'activities', 'research'];

/** Categories that the catalog has in more detail. */
const MORE_TYPES: Record<string, string> = {
	'교양필수(체육)': 'Physical education',
	'인문사회선택(인문-일반)': 'Humanities · General',
	'인문사회선택(사회-일반)': 'Social sciences · General',
	'인문사회선택(문학예술-일반)': 'Literature and arts · General',
	'인문사회선택(인문-핵심)': 'Humanities · Core',
	'인문사회선택(사회-핵심)': 'Social sciences · Core',
	'인문사회선택(문학예술-핵심)': 'Literature and arts · Core'
};

/** KAIST's own rules, which know more than a file could say. */
export const rules: Rules<Profile, Report> = {
	profile: { ...defaultProfile },
	entry: ({ year, term }) => year + '_' + term,
	years, key: storageKey, saved,
	count(profile: Profile, t: Translate) {
		const categorize = categorizer(profile);
		return {
			report(courses) {
				const report = simulate(profile, courses, t);
				return { ...report, rows: report.rows.toSorted((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)) };
			},
			progress: (report) => progressOf(report, t),
			list: (search) => listCourses({ ...search, index: search.index as CourseIndex, major: profile.major, categorize }),
			key: courseKey,
			about: describeProfile(profile, t)
		};
	},
	hue: (id) => HUE[id] ?? 258,
	canonical, varies: specialTopic,
	/** The part before the parenthesis: "인문사회선택(문학예술-핵심)" does not fit. */
	category: ({ type }, t) => [t(type.split('(')[0], englishType(type)), t(type, englishType(type))],
	anyTerm: false,
	parse: parsePlan,
	write: ({ profile, courses }) => JSON.stringify({ profile, courses }),
	import: importTimetable,
	link: planUrl,
	open: decodePlan,
	form: {
		hint: (t) => t('학점과 이수구분은 성적표 기준. 특강은 과목명 뒤에 <부제> 입력', 'Credits and type as on your transcript. Append <subtitle> to special topics'),
		types: (t) => [...new Set([...courseTypes, ...Object.keys(MORE_TYPES)])].map((value) => ({ value, label: t(value, MORE_TYPES[value] ?? englishType(value)) })),
		type: '자유선택', units: true,
		tidy: (code) => canonical(code.toUpperCase()).replace(/^BIS\./, 'BiS.').replace(/^COE\./, 'CoE.')
	},
	parts: { Settings, Notes, Placement }
};
