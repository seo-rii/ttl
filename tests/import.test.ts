import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { importsFor } from '../crawler/import.js';

test('each public timetable importer has its own cache and runs once for its terms', () => {
	assert.deepEqual(importsFor(['ewha,postech,ewha', '2026_3,2026_1,2026_3', 'cache']), [
		{ id: 'ewha', args: ['crawler/ewha.ts', '2026_1,2026_3', join('cache', 'ewha')] },
		{ id: 'postech', args: ['crawler/postech.ts', '2026_1,2026_3', join('cache', 'postech')] }
	]);
});

test('a typo or an incompatible crawler fails the whole command before any download', () => {
	for (const args of [[], ['ewha'], ['ewha,../other', '2026_3'], ['inha', '2026_1'], ['kaist', '2026_1'], ['postech', '2026_3,2026_5']]) {
		assert.throws(() => importsFor(args));
	}
});
