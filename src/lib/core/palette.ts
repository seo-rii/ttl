import { lectureKey } from './lectures.ts';
import type { Lecture, LectureIdentity } from './types.ts';

/** Hues given to courses, in this order: each stays apart from the ones just before it. */
export const HUES = [258, 302, 205, 350, 160, 62, 282, 28, 230, 120, 326, 92] as const;

/** Greens, yellows and reds look stronger at the same chroma, so they get less of it. */
const CHROMA_WEIGHT: Partial<Record<number, number>> = {
	205: 0.72, 160: 0.74, 120: 0.7, 92: 0.8, 62: 0.86, 230: 0.85, 28: 0.9, 350: 0.88, 326: 0.9
};

/** The hue of the page's own light. Gradients lean towards it, so neighbours stay related. */
const LIGHT_HUE = 275;

/** What a course's colour is remembered by. Custom entries have no code, so title and time stand in. */
export function courseKey(lecture: LectureIdentity & Pick<Partial<Lecture>, 'title' | 'time'>): string {
	const key = lectureKey(lecture);
	return typeof key === 'string' ? key : JSON.stringify(['custom', lecture.title, lecture.time]);
}

/** The first unused hue, or the least used one when every hue is taken. */
export function pickHue(used: Iterable<number>): number {
	const counts = new Map<number, number>(HUES.map((hue) => [hue, 0]));
	for (const hue of used) counts.set(hue, (counts.get(hue) ?? 0) + 1);
	return HUES.reduce((best: number, hue) => (counts.get(hue)! < counts.get(best)! ? hue : best), HUES[0]);
}

/**
 * One hue per course, by `courseKey()`. Courses keep their hue from `previous`, whatever else was
 * added or removed; the others take unused hues in list order.
 */
export function assignHues(
	lectures: readonly Parameters<typeof courseKey>[0][],
	previous?: ReadonlyMap<string, number>
): Map<string, number> {
	const hues = new Map<string, number>();
	const keys = lectures.map(courseKey);
	for (const key of keys) {
		const hue = previous?.get(key);
		if (hue !== undefined) hues.set(key, hue);
	}
	for (const key of keys) {
		if (!hues.has(key)) hues.set(key, pickHue(hues.values()));
	}
	return hues;
}

/** Inline style for an element with the class `course`; styles/effects.css makes the colours. */
export function courseStyle(hue: number): string {
	const lean = (LIGHT_HUE - hue + 540) % 360 - 180 < 0 ? -1 : 1;
	return `--h:${hue};--w:${CHROMA_WEIGHT[hue] ?? 1};--s:${lean}`;
}

/** Pushes one patch of the timetable's glow a little out of place, always the same way. */
export function glowLean(course: string, day: number): string {
	let seed = day * 97 + 7;
	for (let i = 0; i < course.length; i++) seed = (seed * 31 + course.charCodeAt(i)) % 9973;
	const random = (k: number) => (((seed * (k * 37 + 11)) % 997) / 997) * 2 - 1;
	return `translate(${(random(1) * 16).toFixed(1)}px, ${(random(2) * 18).toFixed(1)}px)`
		+ ` rotate(${(random(3) * 24).toFixed(1)}deg)`
		+ ` scale(${(1.12 + random(4) * 0.24).toFixed(2)}, ${(1.04 + random(5) * 0.22).toFixed(2)})`;
}

const COURSE_COLORS = [
	'#F44336', '#E91E63', '#9C27B0', '#673AB7', '#3F51B5', '#2196F3',
	'#03A9F4', '#00BCD4', '#009688', '#4CAF50', '#8BC34A', '#CDDC39',
	'#FFEB3B', '#FFC107', '#FF9800', '#FF5722', '#795548', '#9E9E9E',
	'#607D8B',
	'#D32F2F', '#C62828', '#B71C1C', '#FF7043', '#F4511E', '#E64A19',
	'#FFEE58', '#FFEB3B', '#FDD835', '#66BB6A', '#4CAF50', '#388E3C',
	'#42A5F5', '#2196F3', '#1E88E5', '#AB47BC', '#8E24AA', '#7B1FA2',
	'#EC407A', '#D81B60', '#C2185B'
];

function hashString(value: string) {
	let hash = 0;
	for (let i = 0; i < value.length; i++) {
		hash = (hash << 5) - hash + value.charCodeAt(i);
		hash |= 0;
	}
	return Math.abs(hash);
}

/** A stable colour per course section. Custom entries are coloured by title. */
export function courseColor(lecture: LectureIdentity & { title?: string }) {
	const key = lecture.custom || !lecture.code ? `custom:${lecture.title ?? ''}` : `${lecture.code}${lecture.group ?? ''}`;
	return COURSE_COLORS[hashString(key) % COURSE_COLORS.length];
}
