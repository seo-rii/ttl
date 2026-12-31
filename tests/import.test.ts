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

test('the optional syllabus scan follows a successful course import in the same school cache', () => {
	const [a, b, c] = importsFor(['konkuk,postech,gist', '2026_3,2026_4', 'data', '--syllabi']);
	for (const job of [a, b]) {
		assert.ok('syllabi' in job);
		assert.deepEqual(job.syllabi, ['crawler/syllabus-exams.ts', job.id, '2026_3,2026_4', join('data', job.id, 'syllabi')]);
	}
	assert.ok(!('syllabi' in c));
	assert.ok('syllabi' in importsFor(['korea', '2026_4', '--syllabi'])[0]);
	assert.throws(() => importsFor(['postech', '2026_3', '--syllabus']));
});

test('regular terms can be imported together for multiple universities', () => {
	const schools = ['yonsei', 'sejong', 'unist', 'dnue', 'kongju', 'bnue', 'snue', 'jbu', 'koreatech', 'cnue', 'cje'];
	const jobs = importsFor([schools.join(','), '2026_1,2026_3']);
	for (const [i, id] of schools.entries()) {
		assert.deepEqual(jobs[i], { id, args: ['crawler/' + id + '.ts', '2026_1,2026_3', join('node_modules/.cache', id)] });
	}
});
