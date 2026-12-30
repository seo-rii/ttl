import { validSlot } from './lectures.ts';
import { courseKey } from './palette.ts';
import { DAY_KEYS, WEEKDAYS } from './time.ts';
import type { Lecture, Segment, TimeSlot } from './types.ts';
import kaist from '../../schools/kaist/exams.json' with { type: 'json' };

export const EXAMS = ['midterm', 'final'] as const;
export type Exam = (typeof EXAMS)[number];

/** Inclusive local dates. JSON imports infer string[] for pairs. */
export type ExamRange = readonly string[];
export type Periods = Partial<Record<Exam, ExamRange>>;
export type ExamTerm = Periods & {
	source: string;
	midtermNote?: { ko: string; en: string };
	finalNote?: { ko: string; en: string };
};
export type ExamCalendar = Record<string, ExamTerm>;

/** Presets for KAIST's three-hour exam blocks only. */
export const EXAM_BANDS: readonly Segment[] = [[540, 705], [780, 945], [960, 1125], [1140, 1305]];

export function hasExams(term: number) {
	return term === 1 || term === 3;
}

export function examModes(term: number, periods?: Periods): readonly Exam[] {
	return hasExams(term) ? EXAMS : EXAMS.filter((key) => periods?.[key]);
}

export function validDay(day: unknown): day is string {
	return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day))
		&& new Date(day).toISOString().slice(0, 10) === day;
}

const DAY = 86_400_000;
export const weekdayOf = (day: string) => (new Date(day).getUTCDay() + 6) % 7;

export function validPeriod(value: unknown): value is ExamRange {
	return Array.isArray(value) && value.length === 2 && validDay(value[0]) && validDay(value[1])
		&& value[0] <= value[1] && Date.parse(value[1]) - Date.parse(value[0]) < 31 * DAY;
}

export function calendarDays(range?: ExamRange): string[] {
	if (!validPeriod(range)) return [];
	const start = Date.parse(range[0]);
	return Array.from({ length: 1 + (Date.parse(range[1]) - start) / DAY }, (_, i) =>
		new Date(start + i * DAY).toISOString().slice(0, 10));
}

/** A weekday is only enough to infer the date if it occurs exactly once. */
export function dateFor(days: readonly string[], weekday: number) {
	const matches = days.filter((d) => weekdayOf(d) === weekday);
	return matches.length === 1 ? matches[0] : undefined;
}

/** Existing callers with no calendar use the original KAIST dates. */
export function examRange(semester: string, exam: Exam, calendar: ExamCalendar = kaist) {
	return calendar[semester]?.[exam];
}

export function examDate(semester: string, exam: Exam, weekday: number, calendar?: ExamCalendar): Date | null {
	const day = dateFor(calendarDays(examRange(semester, exam, calendar)), weekday);
	return day ? new Date(day) : null;
}

export interface ExamColumn { date: number; on?: string }

/** Put a Tuesday–Monday period in that order. Keep any additional sittings, including exceptions outside the window. */
export function examColumns(days: readonly string[], times: TimeSlot[]): ExamColumn[] {
	const booked = new Set(times.flatMap((slot) => slot.on ? [slot.on] : []));
	const dates = new Set([...days, ...booked]);
	const undated = times.filter((slot) => !slot.on).map((slot) => slot.date);
	if (!dates.size) {
		return DAY_KEYS.slice(0, Math.max(WEEKDAYS.length, ...undated.map((n) => n + 1))).map((_, date) => ({ date }));
	}
	// For longer windows use the actual dates with exams instead of squeezing empty weeks into the grid.
	const visible = days.length > 7 && booked.size ? booked : dates;
	return [
		...[...visible].sort().map((on) => ({ date: weekdayOf(on), on })),
		...[...new Set(undated)].sort().map((date) => ({ date }))
	];
}

export function publishedExam(lecture: Lecture, exam: Exam) {
	const specific = lecture.examTimes?.[exam];
	return specific === undefined ? lecture.exam ?? [] : specific;
}

/** A linked midterm and final share a weekday and hours, but never their calendar date. */
export function sameExamTime(a: TimeSlot | null | undefined, b: TimeSlot | null | undefined) {
	if (!a || !b) return a === b;
	return a.date === b.date && a.sh === b.sh && a.sm === b.sm && a.eh === b.eh && a.em === b.em;
}

/** Keep single entries compatible with earlier saves. Null means no exam. */
type ExamEntry = TimeSlot | TimeSlot[] | null;
export type OwnExams = Record<Exam, ReadonlyMap<string, ExamEntry>> & { periods?: Periods };
export const noOwnExams = (): OwnExams => ({ midterm: new Map(), final: new Map() });

export function examOf(lecture: Lecture, exam: Exam, own: OwnExams, days: readonly string[] = []): TimeSlot[] | null {
	const entered = own[exam].get(courseKey(lecture));
	const times = entered === undefined ? publishedExam(lecture, exam) : Array.isArray(entered) ? entered : entered && [entered];
	if (!times?.length || !days.length) return times;
	return times.map((time) => {
		const on = !time.on && dateFor(days, time.date);
		return on ? { ...time, on } : time;
	});
}

export function enterExam(own: OwnExams, lecture: Lecture, exams: readonly Exam[], time: TimeSlot | null | undefined, index = 0): OwnExams {
	const next = { ...own };
	for (const exam of exams) {
		const times = new Map(own[exam]);
		const key = courseKey(lecture);
		const slots = examOf(lecture, exam, own);
		if (time === undefined) times.delete(key);
		else if (time && slots && slots.length > 1) {
			times.set(key, slots.map((slot, i) => i === index ? time : slot));
		} else times.set(key, time);
		next[exam] = times;
	}
	return next;
}

export function setPeriod(own: OwnExams, exam: Exam, range?: ExamRange): OwnExams {
	const periods = { ...own.periods };
	if (range === undefined) delete periods[exam];
	else if (validPeriod(range)) periods[exam] = range;
	else return own;
	return { ...own, periods };
}

/** Read back only valid dates that agree with the weekday. */
export function parseExams(saved: unknown): OwnExams {
	let own = noOwnExams();
	if (!saved || typeof saved !== 'object') return own;
	const data = saved as Partial<Record<Exam, Record<string, ExamEntry>>> & { periods?: Periods };
	const valid = (time: TimeSlot) => validSlot(time) && (time.room === undefined || typeof time.room === 'string') &&
		(time.on === undefined || (validDay(time.on) && weekdayOf(time.on) === time.date));
	for (const exam of EXAMS) {
		const period = data.periods?.[exam];
		if (validPeriod(period)) own = setPeriod(own, exam, period);
		const times = data[exam];
		if (!times || typeof times !== 'object') continue;
		own[exam] = new Map(Object.entries(times).filter(([, time]) => time === null ||
			(Array.isArray(time) ? time.length && time.every(valid) : valid(time))));
	}
	return own;
}

export function serializeExams(own: OwnExams) {
	return {
		...Object.fromEntries(EXAMS.map((exam) => [exam, Object.fromEntries(own[exam])])),
		...(own.periods && { periods: own.periods })
	};
}
