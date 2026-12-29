import school from '#school';
import { validSlot } from './lectures.ts';
import { courseKey } from './palette.ts';
import type { Lecture, Segment, TimeSlot } from './types.ts';

export const EXAMS = ['midterm', 'final'] as const;
export type Exam = (typeof EXAMS)[number];

/** The usual hours of an exam, in minutes. KAIST's catalogs use hardly any others. */
export const EXAM_BANDS: readonly Segment[] = [[540, 705], [780, 945], [960, 1125], [1140, 1305]];

/**
 * Mondays of the exam weeks, as [month, day]. Catalogs name only the weekday of an exam, so a term
 * that is missing here has no dates. From the academic calendar, where each lasts Monday to Friday:
 * https://www.kaist.ac.kr/kr/html/edu/03110101.html (중간고사, 학기말 시험)
 */
const EXAM_WEEKS: Record<string, Record<Exam, [month: number, day: number]>> = {
	'2026_1': { midterm: [4, 20], final: [6, 15] },
	'2026_3': { midterm: [10, 19], final: [12, 14] },
	'2027_1': { midterm: [4, 19], final: [6, 14] },
	'2027_3': { midterm: [10, 18], final: [12, 13] }
};

/** Only spring and fall have midterm and final exams. */
export function hasExams(term: number) {
	return school.exams && (term === 1 || term === 3);
}

/** The date of a weekday (0 = Monday) in the exam week, as midnight UTC. Null while it is not known. */
export function examDate(semester: string, exam: Exam, weekday: number): Date | null {
	const monday = EXAM_WEEKS[semester]?.[exam];
	if (!monday || weekday > 4) return null;
	return new Date(Date.UTC(+semester.slice(0, 4), monday[0] - 1, monday[1] + weekday));
}

/** Exam times the user entered, by `courseKey()`. Null stands for a course without the exam. */
export type OwnExams = Record<Exam, ReadonlyMap<string, TimeSlot | null>>;

export const noOwnExams = (): OwnExams => ({ midterm: new Map(), final: new Map() });

/**
 * When a course has its exam: what the user entered, or else what the catalog says, which has one
 * time for both exams. Empty while the time is not known, null if there is no exam.
 */
export function examOf(lecture: Lecture, exam: Exam, own: OwnExams): TimeSlot[] | null {
	const entered = own[exam].get(courseKey(lecture));
	if (entered === undefined) return lecture.exam ?? [];
	return entered && [entered];
}

/** Enters a time, null for no exam, or undefined to go back to the catalog. Never mutates. */
export function enterExam(own: OwnExams, lecture: Lecture, exams: readonly Exam[], time: TimeSlot | null | undefined): OwnExams {
	const next = { ...own };
	for (const exam of exams) {
		const times = new Map(own[exam]);
		if (time === undefined) times.delete(courseKey(lecture));
		else times.set(courseKey(lecture), time);
		next[exam] = times;
	}
	return next;
}

/** Reads back what `JSON.stringify(serializeExams(own))` saved, without anything that is not valid. */
export function parseExams(saved: unknown): OwnExams {
	const own = noOwnExams();
	if (!saved || typeof saved !== 'object') return own;
	for (const exam of EXAMS) {
		const times = (saved as Partial<Record<Exam, unknown>>)[exam];
		if (!times || typeof times !== 'object') continue;
		own[exam] = new Map(Object.entries(times).filter(([, time]) => time === null || validSlot(time)));
	}
	return own;
}

export function serializeExams(own: OwnExams) {
	return Object.fromEntries(EXAMS.map((exam) => [exam, Object.fromEntries(own[exam])]));
}
