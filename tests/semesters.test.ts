import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { addTerms } from '../crawler/semesters.ts';

test('a crawler keeps the terms that it was not asked for', (t) => {
	const root = mkdtempSync(join(tmpdir(), 'ttl-'));
	t.after(() => rmSync(root, { recursive: true }));
	mkdirSync(join(root, 'static/xyz/ko'), { recursive: true });
	mkdirSync(join(root, 'src/schools/xyz'), { recursive: true });
	const save = (term: string, day: string) => writeFileSync(join(root, `static/xyz/ko/result_${term}.json`), JSON.stringify({ data: [], version: Date.parse(day), deptMap: {} }));
	const add = (terms: string[], month = 12, day = 30) => addTerms('xyz', terms, { year: 2026, month, day }, root);

	assert.throws(() => add(['2026_3']), /No courses/);
	save('2026_3', '2026-12-29T16:00Z');
	save('2027_1', '2026-12-29T12:00Z');
	assert.deepEqual(add(['2026_3', '2027_1']), { selectable: ['2026_3', '2027_1'], default: '2027_1', collected: '2026-12-29' });
	save('2026_2', '2027-01-05T00:00Z');
	save('2026_4', '2027-01-05T00:00Z');
	const all = ['2026_2', '2026_3', '2026_4', '2027_1'];
	assert.deepEqual(add(['2026_4', '2026_2']), { selectable: all, default: '2027_1', collected: '2026-12-29' }, 'in order, with the oldest day');
	assert.deepEqual(JSON.parse(readFileSync(join(root, 'src/schools/xyz/semesters.json'), 'utf8')).selectable, all);

	// The day goes on once every term is collected again, by the calendar in Korea.
	for (const term of all) save(term, '2027-01-05T16:00Z');
	assert.equal(add(all).collected, '2027-01-06');
	rmSync(join(root, 'static/xyz/ko/result_2027_1.json'));
	assert.deepEqual(add(['2026_3']), { selectable: all.slice(0, 3), default: '2026_3', collected: '2027-01-06' }, 'winter is not the default');
});
