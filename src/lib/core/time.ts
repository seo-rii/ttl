import type { Segment, TimeRange, TimeSlot } from './types.ts';

/** The timetable normally starts at 09:00. */
export const DAY_START = 9 * 60;

/** Localised string keys for each weekday index used by the catalog (0 = Monday). */
export const DAY_KEYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;

/** Weekday indices rendered in the timetable grid. */
export const WEEKDAYS = [0, 1, 2, 3, 4];

interface Timed {
	time: TimeSlot[];
}

export function toMinutes(hour: number, minute: number) {
	return hour * 60 + minute;
}

export function formatClock(minutes: number) {
	return `${Math.floor(minutes / 60)}:${(minutes % 60).toString().padStart(2, '0')}`;
}

export function formatRange(slot: TimeSlot) {
	return `${formatClock(toMinutes(slot.sh, slot.sm))}–${formatClock(toMinutes(slot.eh, slot.em))}`;
}

/** The meetings of a lecture, with the days that share a time put together: Mon and Wed, 10:30–12:00. */
export function meetings({ time }: Timed): { days: number[]; range: string }[] {
	const byRange = new Map<string, number[]>();
	for (const slot of time) {
		const range = formatRange(slot);
		byRange.set(range, [...(byRange.get(range) ?? []), slot.date]);
	}
	return [...byRange].map(([range, days]) => ({ days, range }));
}

export function overlaps(a: TimeSlot, b: TimeSlot) {
	const as = toMinutes(a.sh, a.sm),
		ae = toMinutes(a.eh, a.em);
	const bs = toMinutes(b.sh, b.sm),
		be = toMinutes(b.eh, b.em);
	return a.date === b.date && ((as <= bs && bs < ae) || (as < be && be <= ae) || (bs <= as && ae <= be));
}

/**
 * For every time slot of every lecture (flattened in order), returns `[column, columns]`:
 * how many earlier slots it collides with and how many slots share its time in total,
 * so colliding blocks can sit side by side.
 */
export function overlapLevels(lectures: Timed[]): [column: number, columns: number][] {
	const slots = lectures.flatMap((lecture) => lecture.time);
	return slots.map((slot, i) => [
		slots.slice(0, i).filter((other) => overlaps(other, slot)).length,
		slots.filter((other) => overlaps(other, slot)).length
	]);
}

export interface Placement {
	slot: TimeSlot;
	/** Index among the blocks sharing this time, and how many share it. */
	column: number;
	columns: number;
}

/** Where each meeting of each lecture goes in the grid, in the order of `lectures`. */
export function layoutBlocks(lectures: Timed[]): Placement[][] {
	const levels = overlapLevels(lectures);
	let index = 0;
	return lectures.map((lecture) =>
		lecture.time.map((slot) => {
			const [column, columns] = levels[index++];
			return { slot, column, columns };
		})
	);
}

export function hasOverlap(lectures: Timed[]) {
	return overlapLevels(lectures).some(([, columns]) => columns > 1);
}

/** The selected lectures that meet at the same time as this one, or have another kind of time in common. */
export function conflictsWith<T extends Timed>(lecture: T, selected: T[], timesOf = (item: T) => item.time): T[] {
	const times = timesOf(lecture);
	return selected.filter((other) => other !== lecture && timesOf(other).some((a) => times.some((b) => overlaps(a, b))));
}

/** When a day is taken, in minutes, with overlapping and back-to-back classes merged. */
function busyTimes(lectures: Timed[], date: number): Segment[] {
	const busy: Segment[] = [];
	const slots = lectures.flatMap((lecture) => lecture.time).filter((slot) => slot.date === date);
	for (const slot of slots.sort((a, b) => toMinutes(a.sh, a.sm) - toMinutes(b.sh, b.sm))) {
		const start = toMinutes(slot.sh, slot.sm), end = toMinutes(slot.eh, slot.em);
		const last = busy.at(-1);
		if (last && start <= last[1]) last[1] = Math.max(last[1], end);
		else busy.push([start, end]);
	}
	return busy;
}

export function classMinutes(lectures: Timed[], date: number) {
	return busyTimes(lectures, date).reduce((sum, [start, end]) => sum + end - start, 0);
}

/** Breaks between two classes of a day that are worth pointing out: half an hour to two hours. */
export function freeTimes(lectures: Timed[], date: number): Segment[] {
	const busy = busyTimes(lectures, date);
	return busy
		.slice(1)
		.map(([start], i): Segment => [busy[i][1], start])
		.filter(([start, end]) => end - start >= 30 && end - start <= 120);
}

/** Expand the grid for early classes and for a weekend meeting when one is selected. */
export function tableStartHour(lectures: Timed[]) {
	return Math.min(DAY_START / 60, ...lectures.flatMap((lecture) => lecture.time).map((slot) => slot.sh));
}

export function tableDays(lectures: Timed[]) {
	const last = Math.max(WEEKDAYS.length - 1, ...lectures.flatMap((lecture) => lecture.time).map((slot) => slot.date));
	return DAY_KEYS.slice(0, last + 1).map((_, index) => index);
}

/** The last hour row the timetable needs to show, never earlier than `minimum`. */
export function tableEndHour(lectures: Timed[], minimum = 18) {
	return Math.max(minimum, ...lectures.flatMap((lecture) => lecture.time).map((slot) => (slot.em ? slot.eh + 1 : slot.eh)));
}

/** When classes usually start: in spring and fall, and in the shorter summer and winter terms. */
const REGULAR_STARTS = [540, 630, 720, 780, 870, 960, 1050, 1140];
const SHORT_STARTS = [540, 660, 780, 900, 1020, 1140];

/** The class periods of a term, without those in which no lecture meets. Classes before 9:00 get one more. */
export function classPeriods(lectures: Timed[], term: number): Segment[] {
	const slots = lectures.flatMap((lecture) => lecture.time);
	const first = Math.min(...slots.map((slot) => toMinutes(slot.sh, slot.sm)));
	const last = Math.max(...slots.map((slot) => toMinutes(slot.eh, slot.em)));
	const starts = term % 2 ? REGULAR_STARTS : SHORT_STARTS;
	const bounds = [...(first < DAY_START ? [first] : []), ...starts, last];
	return bounds
		.slice(1)
		.map((end, i): Segment => [bounds[i], end])
		.filter(([start, end]) => inRange({ time: slots }, { date: null, start, end }));
}

/** A whole day, for `TimeRange`. */
export const WHOLE_DAY: Segment = [0, 24 * 60];

export function sameRange(a: TimeRange | null, b: TimeRange | null) {
	return a?.date === b?.date && a?.start === b?.start && a?.end === b?.end;
}

/** Whether a part of the lecture is in this range. No range matches everything. */
export function inRange(lecture: Timed, range: TimeRange | null) {
	if (!range) return true;
	return lecture.time.some(
		({ date, sh, sm, eh, em }) =>
			(range.date === null || range.date === date) && toMinutes(sh, sm) < range.end && toMinutes(eh, em) > range.start
	);
}
