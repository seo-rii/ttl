import assert from 'node:assert/strict';
import test from 'node:test';
import { commonCourses } from '../src/lib/core/lectures.ts';
import { assignHues, courseKey, courseStyle, displayHue, glowLean, HUES, pickHue, sharedHues, timetablePalette } from '../src/lib/core/palette.ts';
import { COLOURS, lightOf } from '../src/schools/colours.ts';
import en from '../src/lib/string/en.ts';
import { fill } from '../src/lib/string/fill.ts';
import ko from '../src/lib/string/ko.ts';

const courses = Array.from({ length: 14 }, (_, i) => ({ code: `CS.${10000 + i}`, group: 'A', dept: 1 }));

test('the first course follows the school, with six easily distinguished colours and twelve different slots', () => {
	const distance = (a: number, b: number) => Math.abs((a - b + 540) % 360 - 180);
	for (const [id, colours] of Object.entries(COLOURS)) {
		const { hue } = lightOf(colours);
		const palette = timetablePalette(hue);
		const shown = HUES.map((h) => displayHue(palette, h));
		assert.equal(new Set(shown).size, 12, id);
		if (hue >= 230 && hue <= 280) assert.deepEqual(shown, HUES, id);
		else {
			assert.ok(distance(shown[0], hue) <= 7, id);
			for (const [i, value] of shown.entries()) {
				assert.ok(!HUES.some((original) => original === value), id);
				for (const previous of shown.slice(0, i)) assert.ok(distance(value, previous) >= (i < 6 ? 42 : 20), id);
			}
		}
	}
});

test('the original blue palette keeps the same saturation and gradient directions', () => {
	const weights = [1, 1, 0.72, 0.88, 0.74, 0.86, 1, 0.9, 0.85, 0.7, 0.9, 0.8];
	HUES.forEach((h, i) => assert.equal(courseStyle(h), `--h:${h};--w:${weights[i]};--s:${(275 - h + 540) % 360 < 180 ? -1 : 1}`));
});
const hueList = (list: typeof courses, hues: ReadonlyMap<string, number>) => list.map((course) => hues.get(courseKey(course)));

test('courses take the hues in list order, without repeats while any is unused', () => {
	const hues = assignHues(courses.slice(0, 12));
	assert.deepEqual(hueList(courses.slice(0, 12), hues), [...HUES]);
	assert.deepEqual(assignHues(courses.slice(0, 12)), hues, 'the same list always gets the same colours');
});

test('adding or removing a course leaves the colours of the others alone', () => {
	const [a, b, c, d] = courses;
	const before = assignHues([a, b, c]);
	const removed = assignHues([b, c], before);
	assert.deepEqual(hueList([b, c], removed), hueList([b, c], before));
	assert.equal(removed.size, 2);

	const added = assignHues([d, b, c], removed);
	assert.deepEqual(hueList([b, c], added), hueList([b, c], before));
	assert.equal(added.get(courseKey(d)), HUES[0], 'a new course takes the freed hue, wherever it is in the list');
	assert.equal(pickHue(removed.values()), HUES[0], 'and the preview shows it in advance');
});

test('a shared timetable has the same hues for the courses in both, and others for the rest', () => {
	const lectures = Array.from({ length: 14 }, (_, i) => ({ code: `CS.${10000 + i}`, group: 'A', dept: 1, title: `${i}`, credit: 3, time: [] }));
	const huesOf = (theirs: typeof lectures, mine: typeof lectures, own = assignHues(mine)) => {
		const hues = sharedHues(theirs, own, commonCourses(mine, theirs));
		return theirs.map((lecture) => hues.get(courseKey(lecture)));
	};
	const [a, b, c, d, e] = lectures;
	const otherB = { ...b, group: 'B' };

	const own = assignHues([a, b, c]);
	assert.deepEqual(huesOf([d, otherB, a, e], [a, b, c]), [HUES[11], HUES[1], HUES[0], HUES[8]]);
	assert.deepEqual(huesOf([d, otherB, a, e], [a, b, c, e], assignHues([a, b, c, e], own)), [HUES[11], HUES[1], HUES[0], HUES[3]], 'adding a course changes that one only');
	assert.deepEqual(huesOf([d, otherB, a, e], [a, c], assignHues([a, c], own)), [HUES[11], HUES[10], HUES[0], HUES[8]], 'and so does removing one');
	assert.deepEqual(huesOf([otherB, b], [b]), [HUES[11], HUES[0]], 'only one of two sections, the same one if it is there');
	assert.deepEqual(huesOf([a, b], []), [HUES[0], HUES[1]], 'on its own it has the usual hues');

	// 14 courses of one's own repeat two hues, but the shared timetable has room for different ones.
	assert.equal(new Set(huesOf([a, lectures[12], b, lectures[13]], lectures)).size, 4);
	assert.equal(new Set(huesOf(lectures.slice(2), [a, b, c])).size, 12);
	assert.equal(huesOf(lectures, [a, b, c]).filter((hue) => hue === undefined).length, 0);
});

test('with more courses than hues, the repeats are spread evenly', () => {
	const hues = assignHues(courses);
	assert.deepEqual(hueList(courses.slice(12), hues), [HUES[0], HUES[1]]);
	assert.equal(pickHue([]), HUES[0]);
});

test('custom entries keep their colour across a reload', () => {
	const entry = { custom: true, title: '동아리', time: [{ date: 0, sh: 19, sm: 0, eh: 21, em: 0 }] };
	assert.equal(courseKey(entry), courseKey(JSON.parse(JSON.stringify(entry))));
	assert.notEqual(courseKey(entry), courseKey({ ...entry, title: '과외' }));
	assert.equal(courseKey({ ...courses[0] }), courseKey(courses[0]));
});

test('course styles lean towards the light of the page', () => {
	assert.equal(courseStyle(258), '--h:258;--w:1;--s:1');
	assert.equal(courseStyle(302), '--h:302;--w:1;--s:-1');
	assert.equal(courseStyle(120), '--h:120;--w:0.7;--s:1');
	assert.equal(glowLean('CS.30000', 1), glowLean('CS.30000', 1));
	assert.notEqual(glowLean('CS.30000', 1), glowLean('CS.30000', 3));
	assert.match(glowLean('', 0), /^translate\(-?[\d.]+px, -?[\d.]+px\) rotate\(-?[\d.]+deg\) scale\([\d.]+, [\d.]+\)$/);
});

test('both languages fill the same placeholders', () => {
	assert.equal(fill(ko.CURRENT_CHOICE, { name: '구분', value: '전공필수' }), '구분: 전공필수');
	assert.equal(fill('{n}명', {}), '{n}명');
	const names = (message: string) => [...message.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();
	for (const key of Object.keys(ko) as (keyof typeof ko)[]) assert.deepEqual(names(en[key]), names(ko[key]), key);
});
