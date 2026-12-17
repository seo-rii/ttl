import type { Segment, TimeSlot } from './types.ts';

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
	return `${formatClock(toMinutes(slot.sh, slot.sm))} - ${formatClock(toMinutes(slot.eh, slot.em))}`;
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

/** Splits the day into the distinct segments that lecture start/end times create. */
export function timeSegments(lectures: Timed[], start = DAY_START): Segment[] {
	const boundaries = new Set<number>();
	for (const slot of lectures.flatMap((lecture) => lecture.time)) {
		boundaries.add(toMinutes(slot.sh, slot.sm));
		boundaries.add(toMinutes(slot.eh, slot.em));
	}
	const sorted = [...boundaries].filter((minute) => minute >= start).sort((a, b) => a - b);
	return sorted.slice(1).map((end, i) => [sorted[i], end]);
}

export function slotKey(date: number, start: number) {
	return `${date}-${start}`;
}

export function parseSlotKey(key: string | null | undefined): { date: number; start: number } | null {
	const match = /^(\d+)-(\d+)$/.exec(key || '');
	return match ? { date: +match[1], start: +match[2] } : null;
}

/** Whether the lecture is in session at the start of the given segment. No slot matches everything. */
export function inSlot(lecture: Timed, key: string | null | undefined) {
	const slot = parseSlotKey(key);
	if (!slot) return true;
	return lecture.time.some(
		(t) => t.date === slot.date && toMinutes(t.sh, t.sm) <= slot.start && toMinutes(t.eh, t.em) > slot.start
	);
}
