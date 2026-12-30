import type { Locale, Messages } from '../settings.svelte.ts';
import { calendarDays, examDate, examRange, validPeriod, type Exam, type ExamCalendar, type ExamRange } from '../core/exams.ts';
import { DAY_KEYS } from '../core/time.ts';
import type { TimeSlot } from '../core/types.ts';
import { fill } from './fill.ts';
import { meetingSummary } from './schedule.ts';

function format(locale: Locale, date: Date, options: Intl.DateTimeFormatOptions) {
	return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(date);
}

/** Day of the month of each weekday in the exam week, "19일" or "19". Empty while they are not known. */
export function examDays(locale: Locale, semester: string, exam: Exam, calendar?: ExamCalendar): string[] {
	return calendarDays(examRange(semester, exam, calendar)).map((day) => format(locale, new Date(day), { day: 'numeric' }));
}

/** "10월 19일 월요일" or "Mon, Oct 19", and only the weekday while the date is not known. */
export function examDay(locale: Locale, semester: string, exam: Exam, weekday: number, calendar?: ExamCalendar): string {
	const width = locale === 'ko' ? 'long' : 'short';
	const date = examDate(semester, exam, weekday, calendar);
	if (date) return format(locale, date, { month: width, day: 'numeric', weekday: width });
	// 1 January 2024 was a Monday.
	return format(locale, new Date(Date.UTC(2024, 0, 1 + weekday)), { weekday: width });
}

/** The first and the last of some days: "10월 19일" and "22일". Undefined while either date is not known. */
function examDates(locale: Locale, from: Date, to: Date) {
	const month = locale === 'ko' ? 'long' : 'short';
	return {
		from: format(locale, from, { month, day: 'numeric' }),
		to: format(locale, to, { month: from.getUTCMonth() === to.getUTCMonth() ? undefined : month, day: 'numeric' })
	};
}

/** "10월 19일~22일" or "10월 19일 월요일", and only the weekdays while the dates are not known. */
export function examSpan(l: Messages, locale: Locale, semester: string, exam: Exam, days: number[], calendar?: ExamCalendar): string {
	if (!days.length) return '';
	const first = Math.min(...days), last = Math.max(...days);
	const from = examDay(locale, semester, exam, first, calendar);
	if (first === last) return from;
	const dates = days.map((d) => examDate(semester, exam, d, calendar)?.getTime());
	if (dates.every((d) => d !== undefined)) {
		return fill(l.EXAM_SPAN, examDates(locale, new Date(Math.min(...dates)), new Date(Math.max(...dates))));
	}
	return fill(l.EXAM_SPAN, { from, to: examDay(locale, semester, exam, last, calendar) });
}

/** "중간고사 10월 19일~23일", or nothing while the dates are not known. */
export function examPeriod(l: Messages, locale: Locale, semester: string, exam: Exam, calendar?: ExamCalendar): string {
	return periodText(l, locale, exam, examRange(semester, exam, calendar));
}

/** Public dates and personal periods may start on any weekday, span months, or be a single day. */
export function periodText(l: Messages, locale: Locale, exam: Exam, range?: ExamRange) {
	if (!validPeriod(range)) return '';
	const name = exam === 'midterm' ? l.MIDTERM : l.FINAL;
	const [start, end] = range.map((day) => new Date(day));
	const { from, to } = examDates(locale, start, end);
	if (range[0] === range[1]) return fill(l.EXAM_DATE, { exam: name, date: from });
	return fill(l.EXAM_PERIOD, { exam: name, from, to });
}

export function shortDate(day: string) {
	return day.slice(5).split('-').map(Number).join('/');
}

/** The days with two or more exams: "월·목 2개씩", "월요일 2개, 목요일 3개". Empty if there are none. */
export function busyExamDays(l: Messages, slots: TimeSlot[]): string {
	const counts = DAY_KEYS.flatMap((key, date) => {
		const same = slots.filter((slot) => slot.date === date);
		const dates = [...new Set(same.map((slot) => slot.on))];
		return dates.map((on) => ({
			day: on && dates.length > 1 ? shortDate(on) + ' ' + l[key] : l[key],
			n: same.filter((slot) => slot.on === on).length
		}));
	}).filter(({ n }) => n > 1);
	if (counts.length > 1 && counts.every(({ n }) => n === counts[0].n)) {
		return fill(l.EXAMS_ON_DAYS, { days: counts.map(({ day }) => day).join('·'), n: counts[0].n });
	}
	return counts.map((count) => fill(l.EXAMS_ON_DAY, count)).join(', ');
}

/** "목 9:00–11:45", "시간 미정" or "시험 없음". Takes what `Planner.examOf()` gives. */
export function examSummary(l: Messages, times: TimeSlot[] | null): string {
	if (!times) return l.NO_EXAM;
	const when = meetingSummary(l, { time: times });
	return times[0]?.on ? shortDate(times[0].on) + ' ' + when : when;
}

/** The same where nothing else says that it is about an exam: "시험 목 9:00–11:45". */
export function examLine(l: Messages, times: TimeSlot[] | null): string {
	if (times && !times.length) return l.EXAM_NO_TIME;
	return times ? `${l.EXAM} ${examSummary(l, times)}` : l.NO_EXAM;
}
