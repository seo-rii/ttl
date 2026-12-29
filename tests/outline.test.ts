import assert from 'node:assert/strict';
import test from 'node:test';
import { outline, WAVE_LENGTH } from '../src/routes/[school=school]/plan/outline.ts';

/** The corners of an outline, from its relative commands. */
function corners(path: string) {
	const [, x, y, rest] = /^M(\S+) ([^l]+)(.*)z$/.exec(path)!;
	const points = [[Number(x), Number(y)]];
	for (const [, command, values] of rest.matchAll(/([la])([^la]+)/g)) {
		const numbers = values.trim().split(' ').map(Number);
		// An arc's own first five values say how round it is.
		for (let at = command === 'a' ? 5 : 0; at < numbers.length; at += 2) {
			const [left, top] = points.at(-1)!;
			points.push([left + numbers[at], top + numbers[at + 1]]);
		}
	}
	return points;
}

test('the outline of a wavy line is closed and stays in its place', () => {
	for (const end of [0.5, 5, 20, 26.3, 180, 571.43]) for (const height of [1, 0.4, 0.001]) for (let shift = 0; shift < WAVE_LENGTH; shift += 1.7) {
		const thickness = 6.5 + 5.5 * (1 - height);
		const points = corners(outline(end, thickness, height, shift, [3, 9]));
		const [first, last] = [points[0], points.at(-1)!];
		assert.ok(Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.02, `open at ${end}, ${height}, ${shift}`);
		for (const [x, y] of points) {
			assert.ok(x > 2.97 && x < 3.03 + end, `${x} is outside of 3 to ${3 + end}`);
			assert.ok(Math.abs(y - 9) < 3.63 * height + thickness / 2, `${y} is too far from the middle`);
		}
	}
});
