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

/** "10월 19일 월요일부터 22일까지". */
export function examSpan(l: Messages, locale: Locale, semester: string, exam: Exam, days: number[]): string {
	const first = Math.min(...days), last = Math.max(...days);
	const from = examDay(locale, semester, exam, first);
	if (first === last) return fill(l.EXAM_ONE_DAY, { day: from });
	const [start, end] = [examDate(semester, exam, first), examDate(semester, exam, last)];
	const short = locale === 'ko' && end && start?.getUTCMonth() === end.getUTCMonth();
	return fill(l.EXAM_SPAN, { from, to: short ? format(locale, end, { day: 'numeric' }) : examDay(locale, semester, exam, last) });
}

/** "중간고사는 10월 19일부터 23일까지예요", or nothing while the dates are not known. */
export function examPeriod(l: Messages, locale: Locale, semester: string, exam: Exam): string {
	const [from, to] = [examDate(semester, exam, 0), examDate(semester, exam, 4)];
	if (!from || !to) return '';
	const width = locale === 'ko' ? 'long' : 'short';
	return fill(l.EXAM_PERIOD, {
		exam: exam === 'midterm' ? l.MIDTERM : l.FINAL,
		from: format(locale, from, { month: width, day: 'numeric' }),
		to: format(locale, to, { month: from.getUTCMonth() === to.getUTCMonth() ? undefined : width, day: 'numeric' })
	});
}

/** The days with two or more exams: "월·목에 2개씩", "월요일에 2개, 목요일에 3개". Empty if there are none. */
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
