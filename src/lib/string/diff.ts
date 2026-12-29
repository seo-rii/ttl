import type { Messages } from '../settings.svelte.ts';
import type { CourseDiff } from '../core/lectures.ts';
import { fill } from './fill.ts';

const counts = ({ added, removed, moved }: CourseDiff) => [added.length, removed.length, moved.length];

/** What one would get and lose with the other timetable, for a narrow place: "+2 −1 · 분반 1". */
export function diffFigures(l: Messages, diff: CourseDiff): string {
	const [more, fewer, moved] = counts(diff);
	const courses = [more && `+${more}`, fewer && `−${fewer}`].filter(Boolean).join(' ');
	return [courses, moved && fill(l.SECTIONS_DIFFER, { n: moved })].filter(Boolean).join(' · ') || l.NO_DIFFERENCE;
}

/** The same in words. */
export function diffSentence(l: Messages, diff: CourseDiff): string {
	const [more, fewer, moved] = counts(diff);
	const parts = [more && fill(l.MORE_COURSES, { n: more }), fewer && fill(l.FEWER_COURSES, { n: fewer }), moved && fill(l.MOVED_COURSES, { n: moved })];
	return fill(l.COMPARED_TO_CURRENT, { diff: parts.filter(Boolean).join(', ') || l.NO_DIFFERENCE });
}
