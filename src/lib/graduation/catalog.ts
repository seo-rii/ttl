import type { Lecture } from '../core/types.ts';
import { canonical, departments, type Course } from './model.ts';

/** Group sections only when the transcript fields are identical. */
export interface Offering extends Omit<Course, 'semester'> {
	semesters: string[];
}

export interface CourseIndex {
	semesters: string[];
	offerings: Offering[];
}

export function fromLecture(lecture: Lecture, semester: string): Course | null {
	const { code, title, old, type, credit, au } = lecture;
	if (!code || !type || ['논문연구', '논문세미나', '연구필수', '공통필수'].includes(type)
		|| /\((박사|석사|석\/박사)\)/.test(title)) return null;
	const subtitle = title.match(/<(.+)>/)?.[1];
	return { code, old, title, type, credit, au: au ?? 0, semester, subtitle };
}

export function normalize(text: string) {
	return text.normalize('NFKC').toLowerCase().replace(/[.\s·-]/g, '').replaceAll('데이타', '데이터');
}

export function specialTopic(code: string) {
	return /\.\d99\d\d$/.test(code);
}

/** Retakes share a key, different special topics and repeatable research do not. */
export function courseKey(course: Course) {
	const code = canonical(course.code);
	const retakes: Record<string, string> = departments.CS.retakeFromFall2026;
	if (specialTopic(code)) return code + '/' + normalize(course.subtitle ?? '');
	if (['개별연구', '세미나'].includes(course.type) || code.startsWith('URP.')) {
		return code + '/' + course.semester;
	}
	return retakes[code] ?? code;
}

/** `query` is already normalized. */
export function matchesText(course: Omit<Course, 'semester'>, query: string) {
	return [course.code, course.old, course.title, course.english, course.type].some(s => s && normalize(s).includes(query));
}

export function matchCourses(
	offerings: Offering[], query: string, term: string, type: string, options?: string[]
) {
	const q = normalize(query);
	const matches: Course[] = [];
	const seen = new Set<string>();
	for (const { semesters, ...record } of offerings) {
		if (term && !semesters.includes(term)) continue;
		if (type && !record.type.startsWith(type)) continue;
		if (options && !options.includes(record.code) && !(record.old && options.includes(record.old))) continue;
		if (q && !matchesText(record, q)) continue;
		// Newest matching record per code. Choosing a term always uses its own classification.
		const course = { ...record, semester: term || semesters[0] || '' };
		const key = specialTopic(course.code) ? courseKey(course) : course.code;
		if (seen.has(key)) continue;
		seen.add(key);
		matches.push(course);
	}
	return matches;
}

const englishTypes: Record<string, string> = {
	기초필수: 'Basic required', 기초선택: 'Basic electives', 전공필수: 'Major required', 전공선택: 'Major electives',
	교양필수: 'General required', 인문사회선택: 'Humanities', 자유선택: 'Other electives', 졸업연구: 'Thesis',
	개별연구: 'Individual study', 세미나: 'Seminar', 인턴십: 'Internship', 전공: 'Major',
	'선택(석/박사)': 'Graduate electives', 현장실습및연구: 'Practicum', 학제간: 'Interdisciplinary'
};

export const courseTypes = Object.keys(englishTypes);

export function englishType(type: string) {
	return englishTypes[type] ?? englishTypes[type.split('(')[0]] ?? type;
}
