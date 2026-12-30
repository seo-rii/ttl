import type { Messages } from '../settings.svelte.ts';
import { lectureKey, sameLecture } from '../core/lectures.ts';
import { DAY_KEYS, formatRange, meetings } from '../core/time.ts';
import type { Lecture, TimeSlot } from '../core/types.ts';
import { fill } from './fill.ts';

export function weekLabel(l: Messages, slot: TimeSlot) {
	return slot.week === 'odd' ? l.ODD_WEEKS : slot.week === 'even' ? l.EVEN_WEEKS : undefined;
}

/** When a course meets, one line per distinct time: "월·수 10:30–12:00". */
export function meetingLines(l: Messages, lecture: { time: TimeSlot[] }): string[] {
	if (lecture.time.some((slot) => slot.week || slot.room)) {
		return lecture.time.map((slot) => [l[DAY_KEYS[slot.date]], formatRange(slot), weekLabel(l, slot), slot.room].filter(Boolean).join(' '));
	}
	return meetings(lecture).map(({ days, range }) => `${days.map((day) => l[DAY_KEYS[day]]).join('·')} ${range}`);
}

/** The same on a single line: "월·수 10:30–12:00 +1". */
export function meetingSummary(l: Messages, lecture: { time: TimeSlot[] }): string {
	const [first, ...others] = meetingLines(l, lecture);
	return first ? first + (others.length ? ` +${others.length}` : '') : l.NO_TIME;
}

/** "같은 분반" or "다른 분반" for a course that is in both timetables, going by `counterparts()`. */
export function commonSection(l: Messages, lecture: Lecture, common: ReadonlyMap<unknown, Lecture> | null | undefined): string | undefined {
	const other = common?.get(lectureKey(lecture));
	return other && !lecture.custom ? (sameLecture(lecture, other) ? l.SAME_SECTION : l.OTHER_SECTION) : undefined;
}

/** "1시간 반", "2시간", "45분" or "1시간 15분". */
export function duration(l: Messages, minutes: number): string {
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	if (!hours) return fill(l.MINUTES, { n: rest });
	if (!rest) return fill(l.HOURS, { n: hours });
	return rest === 30 ? fill(l.HOURS_HALF, { n: hours }) : `${fill(l.HOURS, { n: hours })} ${fill(l.MINUTES, { n: rest })}`;
}
