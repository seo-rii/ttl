import { lectureKey, sameLecture } from './lectures.ts';
import type { Lecture, LectureIdentity } from './types.ts';

/** Hues given to courses, in this order: each stays apart from the ones just before it. */
export const HUES = [258, 302, 205, 350, 160, 62, 282, 28, 230, 120, 326, 92] as const;

/** HUES are also the keys in saved timetables. Keep those stable and translate
 * only when painting. The first six slots spread out first. The remaining six
 * fill the gaps for a busy timetable or a side-by-side comparison. */
const PALETTES = {
	rose:    [  6,  65, 307, 164, 248, 114,  35, 337, 204, 278,  89, 139],
	red:     [ 24, 329,  82, 188, 268, 132,  54, 357, 222, 298, 106, 159],
	orange:  [ 51, 356, 108, 214, 292, 161,  78, 324, 242,  23, 134, 188],
	gold:    [ 74,  15, 145, 226, 320, 271,  46, 108, 183, 349, 248, 295],
	green:   [155, 216,  90, 308,  29, 261, 183, 123, 335,  59, 239, 359],
	teal:    [177, 235, 112,  50, 299, 356, 146, 206, 267,  80,  22, 327]
} as const;

export function timetablePalette(hue: number): readonly number[] {
	if (hue >= 345 || hue < 15) return PALETTES.rose;
	if (hue < 40) return PALETTES.red;
	if (hue < 63) return PALETTES.orange;
	if (hue < 105) return PALETTES.gold;
	if (hue < 168) return PALETTES.green;
	if (hue < 204) return PALETTES.teal;
	return HUES;
}

export function displayHue(palette: readonly number[], saved: number) {
	return palette[(HUES as readonly number[]).indexOf(saved)] ?? saved;
}

/** Greens, yellows and reds look stronger at the same chroma, so they get less of it. */
const CHROMA_WEIGHT: Partial<Record<number, number>> = {
	205: 0.72, 160: 0.74, 120: 0.7, 92: 0.8, 62: 0.86, 230: 0.85, 28: 0.9, 350: 0.88, 326: 0.9
};

// Compact gradients keep a salmon block warm and a mint one green. Avoid
// pushing the yellow and green stops outside sRGB on pale backgrounds.
const schoolTones = new Set<number>(Object.values(PALETTES).flat());
function weight(hue: number) {
	if (!schoolTones.has(hue)) return CHROMA_WEIGHT[hue] ?? 1;
	if (hue >= 80 && hue < 150) return 0.76;
	if (hue >= 150 && hue < 220) return 0.8;
	if (hue >= 240 && hue < 310) return 0.88;
	return 0.92;
}

/** The hue of the page's own light. Gradients lean towards it, so neighbours stay related. */
const LIGHT_HUE = 275;

/** What a course's colour is remembered by. Custom entries have no code, so title and time stand in. */
export function courseKey(lecture: LectureIdentity & Pick<Partial<Lecture>, 'title' | 'time'>): string {
	const key = lectureKey(lecture);
	return typeof key === 'string' ? key : JSON.stringify(['custom', lecture.title, lecture.time]);
}

/** The first unused hue, or the least used one when every hue is taken. */
export function pickHue(used: Iterable<number>, hues: readonly number[] = HUES): number {
	const counts = new Map<number, number>(hues.map((hue) => [hue, 0]));
	for (const hue of used) counts.set(hue, (counts.get(hue) ?? 0) + 1);
	return hues.reduce((best, hue) => (counts.get(hue)! < counts.get(best)! ? hue : best), hues[0]);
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

/**
 * One hue per course of a shared timetable, by `courseKey()`, next to the user's `own` hues. A course that is in both,
 * going by `commonCourses()`, has the same hue in both. The others have hues that the user's own courses do not use,
 * while there are any: by their place in the list, counting the hues from the end, so that they seldom change when the
 * user adds or removes a course.
 */
export function sharedHues(
	lectures: readonly Lecture[],
	own: ReadonlyMap<string, number>,
	common: ReadonlyMap<unknown, Lecture>
): Map<string, number> {
	const hues = new Map<string, number>();
	const order = own.size ? [...HUES].reverse() : HUES;
	const taken = new Set(own.values());
	const free = new Set<number>(order);
	for (const lecture of lectures) {
		const mine = common.get(lectureKey(lecture));
		// If this is one of several sections of the course, only one of them gets the hue.
		if (!mine || !sameLecture(common.get(lectureKey(mine)), lecture)) continue;
		const hue = own.get(courseKey(mine));
		if (hue !== undefined && free.delete(hue)) hues.set(courseKey(lecture), hue);
	}
	lectures.forEach((lecture, i) => {
		if (hues.has(courseKey(lecture))) return;
		let hue: number = order[i % order.length];
		if (taken.has(hue) || !free.has(hue)) hue = free.size ? pickHue(own.values(), [...free]) : pickHue(hues.values());
		free.delete(hue);
		hues.set(courseKey(lecture), hue);
	});
	return hues;
}

/** Which way round the colour wheel the light is from a hue. */
const lean = (hue: number) => {
	if (schoolTones.has(hue)) return (hue < 45 || (hue >= 135 && hue < 250) || hue >= 315) ? 0.46 : -0.46;
	return (LIGHT_HUE - hue + 540) % 360 - 180 < 0 ? -1 : 1;
};

/** Inline style for an element with the class `course`; styles/effects.css makes the colours. */
export function courseStyle(hue: number): string {
	return `--h:${hue};--w:${weight(hue)};--s:${lean(hue)}`;
}

type Tone = readonly [lightness: number, chroma: number];

/** One colour of a course, for what mixes several of them. `turn` leans the hue towards the light. */
export function courseTone(hue: number, light: Tone, dark: Tone, turn = 0): string {
	const colour = ([lightness, chroma]: Tone) =>
		`oklch(${lightness} ${(chroma * weight(hue)).toFixed(4)} ${(hue + turn * lean(hue) + 360) % 360})`;
	return `light-dark(${colour(light)}, ${colour(dark)})`;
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
