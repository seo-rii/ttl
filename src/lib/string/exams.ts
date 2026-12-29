import type { Locale, Messages } from '../settings.svelte.ts';
import { examDate, type Exam } from '../core/exams.ts';
import { DAY_KEYS, WEEKDAYS } from '../core/time.ts';
import type { TimeSlot } from '../core/types.ts';
import { fill } from './fill.ts';
import { meetingSummary } from './schedule.ts';

function format(locale: Locale, date: Date, options: Intl.DateTimeFormatOptions) {
	return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(date);
}

/** Day of the month of each weekday in the exam week, "19일" or "19". Empty while they are not known. */
export function examDays(locale: Locale, semester: string, exam: Exam): string[] {
	const dates = WEEKDAYS.map((day) => examDate(semester, exam, day)).filter((date) => date !== null);
	return dates.map((date) => format(locale, date, { day: 'numeric' }));
}

/** "10월 19일 월요일" or "Mon, Oct 19", and only the weekday while the date is not known. */
export function examDay(locale: Locale, semester: string, exam: Exam, weekday: number): string {
	const width = locale === 'ko' ? 'long' : 'short';
	const date = examDate(semester, exam, weekday);
	if (date) return format(locale, date, { month: width, day: 'numeric', weekday: width });
	// 1 January 2024 was a Monday.
	return format(locale, new Date(Date.UTC(2024, 0, 1 + weekday)), { weekday: width });
}

/** The first and the last of some days: "10월 19일" and "22일". Undefined while either date is not known. */
function examDates(locale: Locale, semester: string, exam: Exam, first: number, last: number) {
	const [from, to] = [examDate(semester, exam, first), examDate(semester, exam, last)];
	if (!from || !to) return;
	const month = locale === 'ko' ? 'long' : 'short';
	return {
		from: format(locale, from, { month, day: 'numeric' }),
		to: format(locale, to, { month: from.getUTCMonth() === to.getUTCMonth() ? undefined : month, day: 'numeric' })
	};
}

/** "10월 19일~22일" or "10월 19일 월요일", and only the weekdays while the dates are not known. */
export function examSpan(l: Messages, locale: Locale, semester: string, exam: Exam, days: number[]): string {
	const first = Math.min(...days), last = Math.max(...days);
	const from = examDay(locale, semester, exam, first);
	if (first === last) return from;
	return fill(l.EXAM_SPAN, examDates(locale, semester, exam, first, last) ?? { from, to: examDay(locale, semester, exam, last) });
}

/** "중간고사 10월 19일~23일", or nothing while the dates are not known. */
export function examPeriod(l: Messages, locale: Locale, semester: string, exam: Exam): string {
	const dates = examDates(locale, semester, exam, 0, 4);
	return dates ? fill(l.EXAM_PERIOD, { exam: exam === 'midterm' ? l.MIDTERM : l.FINAL, ...dates }) : '';
}

/** The days with two or more exams: "월·목 2개씩", "월요일 2개, 목요일 3개". Empty if there are none. */
export function busyExamDays(l: Messages, slots: TimeSlot[]): string {
	const counts = DAY_KEYS.map((key, date) => ({ day: l[key], n: slots.filter((slot) => slot.date === date).length })).filter(({ n }) => n > 1);
	if (counts.length > 1 && counts.every(({ n }) => n === counts[0].n)) {
		return fill(l.EXAMS_ON_DAYS, { days: counts.map(({ day }) => day).join('·'), n: counts[0].n });
	}
	return counts.map((count) => fill(l.EXAMS_ON_DAY, count)).join(', ');
}

/** "목 9:00–11:45", "시간 미정" or "시험 없음". Takes what `Planner.examOf()` gives. */
export function examSummary(l: Messages, times: TimeSlot[] | null): string {
	return times ? meetingSummary(l, { time: times }) : l.NO_EXAM;
}

/** The same where nothing else says that it is about an exam: "시험 목 9:00–11:45". */
export function examLine(l: Messages, times: TimeSlot[] | null): string {
	if (times && !times.length) return l.EXAM_NO_TIME;
	return times ? `${l.EXAM} ${examSummary(l, times)}` : l.NO_EXAM;
}
