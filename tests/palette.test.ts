import assert from 'node:assert/strict';
import test from 'node:test';
import { assignHues, courseKey, courseStyle, glowLean, HUES, pickHue } from '../src/lib/core/palette.ts';
import en from '../src/lib/string/en.ts';
import { fill } from '../src/lib/string/fill.ts';
import ko from '../src/lib/string/ko.ts';

const courses = Array.from({ length: 14 }, (_, i) => ({ code: `CS.${10000 + i}`, group: 'A', dept: 1 }));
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
	assert.equal(fill(ko.CURRENT_CHOICE, { name: '구분', value: '전공필수' }), '구분, 지금은 전공필수');
	assert.equal(fill('{n}명', {}), '{n}명');
	const names = (message: string) => [...message.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();
	for (const key of Object.keys(ko) as (keyof typeof ko)[]) assert.deepEqual(names(en[key]), names(ko[key]), key);
});
