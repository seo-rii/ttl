import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { decodeShare, shareUrl } from '../src/lib/core/links.ts';
import { qrUrl } from '../src/lib/core/pack.ts';
import type { School } from '../src/schools/school.ts';
import snu from '../src/schools/snu/index.ts';

const hashOf = (url: string) => url.slice(url.indexOf('#'));

test('links keep the codes, sections and departments of any university', () => {
	const lectures = [
		{ code: 'M1522.000900', group: '001', dept: 31 },
		{ code: 'M1522.001100', group: '002', dept: 31 },
		{ code: '251.803A', group: '014', dept: 120 },
		{ code: 'F11.101', group: '078', dept: 7 },
		{ code: 'CSED101', group: '01', dept: 3 },
		{ code: 'GS1001/2-A', group: '', dept: 3 },
		{ code: '교양_101 b', group: '가', dept: 999_999 }
	];
	const named = lectures.map(({ code, group }) => ({ code, group }));
	for (const url of [shareUrl(lectures, '2026_3', lectures, snu), qrUrl(shareUrl(lectures, '2026_3', lectures, snu))]) {
		assert.match(hashOf(url), /^#\.-?[\dA-Za-z]+$/);
		assert.deepEqual(decodeShare(hashOf(url)), { semester: '2026_3', lectures: named });
	}

	// The department is only named where another course has the same code and section.
	const twin = { ...lectures[2], dept: 121 };
	assert.deepEqual(decodeShare(hashOf(shareUrl([lectures[0], twin], '2027_1', [...lectures, twin], snu))), {
		semester: '2027_1', lectures: [named[0], twin]
	});
	assert.deepEqual(decodeShare(hashOf(shareUrl([], '2026_4', [], snu))), { semester: '2026_4', lectures: [] });
});

test('links with codes of any form stay short, and damaged ones open nothing', () => {
	const lectures = ['M1522.000900', 'M1522.001000', 'M1522.002400', '033.019', '033.020', 'L0440.000400'].map((code) => ({ code, group: '001' }));
	const hash = hashOf(shareUrl(lectures, '2026_3', lectures, snu));
	assert.ok(hash.length < 70, hash);
	assert.equal(decodeShare(hash.slice(0, -1)), null);
	assert.equal(decodeShare(hash.replace('.', '')), null);
});

test('every university says all that the app reads', async () => {
	for (const id of readdirSync('src/schools', { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name)) {
		const { default: school }: { default: School } = await import(`../src/schools/${id}/index.ts`);
		assert.equal(school.id, id);
		assert.ok(school.semesters.selectable.includes(school.semesters.default), id);
		const root = id === 'kaist' ? 'static' : `static/${id}`;
		for (const locale of ['ko', 'en']) {
			for (const term of school.semesters.selectable) assert.ok(existsSync(`${root}/${locale}/result_${term}.json`), `${id} ${locale} ${term}`);
		}
	}
});
