import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchCatalog, parseTimes, searchForm, type Row } from '../crawler/erp.ts';
import { collectHistory } from '../crawler/history.ts';
import { fetchLiveCatalog } from '../crawler/live.ts';
import { fetchOtlNumbers } from '../crawler/otl.ts';
import { Refusal, request, retry } from '../crawler/retry.ts';

const row: Row = {
	syy: '2026', smtDivCd: '3', deprtCd: '4421', deprtNm: '전산학부', subjcDivNm: '전공필수', subjtCd: 'CS.20004',
	subjtNo: 'CS204', subjtNm: '이산구조', corseDvclsNo: 'A ', chrgInstrNmLisup: '박진아, 김철수', lecrmNm: null,
	lctreTm: '화 13:00~14:30\n목 13:00~14:30', examTm: null, cdt: 3, actvtUnitHrs: null, osysCmptCd: null,
	atnlcPercpCnt: 80, atnlcPcnt: null
};
const answer = (rows: Row[]) => () => Promise.resolve(Response.json({ dsSles205: rows }));

test('a failed request is tried again, and the last failure is thrown', async (t) => {
	const warn = t.mock.method(console, 'warn', () => {});
	let tries = 0;
	const failing = (times: number) => async () => {
		if (tries++ < times) throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
		return 'done';
	};

	assert.equal(await retry('fall', failing(2), [0, 0, 0]), 'done');
	assert.equal(tries, 3);
	assert.equal(warn.mock.calls[1].arguments[0], 'fall: fetch failed (ECONNRESET), trying again in 0 s (2/3)');

	tries = 0;
	await assert.rejects(retry('fall', failing(9), [0, 0, 0]), /fetch failed/);
	assert.equal(tries, 4);
});

test('asks a server again that is out of order, but not one that refuses', async (t) => {
	t.mock.method(console, 'warn', () => {});
	const statuses: number[] = [];
	const fetch = t.mock.method(globalThis, 'fetch', async () => {
		const status = statuses.shift();
		if (!status) throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
		return new Response('answer', { status, headers: [['set-cookie', 'a=1'], ['set-cookie', 'b=2']] });
	});

	statuses.push(503, 0, 200);
	const answer = await request('list', 'https://example.com', undefined, [0, 0, 0]);
	assert.deepEqual([await answer.text(), answer.headers.getSetCookie(), fetch.mock.callCount()], ['answer', ['a=1', 'b=2'], 3]);

	for (const status of [401, 403, 404, 429]) {
		statuses.push(status, 200);
		const before = fetch.mock.callCount();
		await assert.rejects(request('list', 'https://example.com', undefined, [0, 0, 0]), (error: Error) =>
			error.message === `list: HTTP ${status}` && error.cause instanceof Refusal);
		assert.equal(fetch.mock.callCount() - before, 1);
		statuses.length = 0;
	}
});

test('error pages of the ERP are failures too, not empty catalogs', async (t) => {
	t.mock.method(console, 'warn', () => {});
	t.mock.timers.enable({ apis: ['setTimeout'] });
	const answers = [
		() => Promise.resolve(new Response('<html>', { status: 503 })),
		() => Promise.resolve(new Response('<html>')),
		() => Promise.resolve(Response.json({ error: 'busy' })),
		answer([row])
	];
	const fetch = t.mock.method(globalThis, 'fetch', () => answers[fetch.mock.callCount()]());
	const catalog = fetchCatalog('2026_3', 'ko');
	while (fetch.mock.callCount() < answers.length) {
		t.mock.timers.tick(32_000);
		await new Promise(setImmediate);
	}
	assert.equal((await catalog)?.data.length, 1);
});

test('the search form asks for one term', () => {
	const form = searchForm('2026_3');
	assert.equal(form.get('@d1#syy'), '2026');
	assert.equal(form.get('@d1#smtDivCd'), '3');
	assert.match(form.toString(), /%40d1%23subjcDivCd=%2C13%2C32%2C/);
});

test('a term without rows, or answered with another term, is not published', async (t) => {
	const log = t.mock.method(console, 'log', () => {});
	t.mock.method(globalThis, 'fetch', answer([]));
	assert.equal(await fetchCatalog('2027_2', 'ko'), null);
	t.mock.method(globalThis, 'fetch', answer([row]));
	assert.equal(await fetchCatalog('2027_2', 'ko'), null);
	assert.match(log.mock.calls[1].arguments[0], /answered with 2026_3/);
});

test('a row becomes a lecture', async (t) => {
	t.mock.method(globalThis, 'fetch', answer([row]));
	const catalog = await fetchCatalog('2026_3', 'ko');
	assert.deepEqual(catalog?.deptMap, { 4421: '전산학부' });
	assert.deepEqual(catalog?.data[0], {
		dept: 4421, type: '전공필수', code: 'CS.20004', old: 'CS204', title: '이산구조', group: 'A', prof: ['박진아', '김철수'],
		where: null, time: [{ date: 1, sh: 13, sm: 0, eh: 14, em: 30 }, { date: 3, sh: 13, sm: 0, eh: 14, em: 30 }], exam: [],
		credit: 3, kcode: null, au: 0, cap: 80, reg: 0
	});
});

test('times are read in both languages', () => {
	assert.deepEqual(parseTimes('Sun 09:00~11:45'), [{ date: 6, sh: 9, sm: 0, eh: 11, em: 45 }]);
	assert.deepEqual(parseTimes('일 09:00~11:45'), parseTimes('Sun 09:00~11:45'));
	assert.deepEqual(parseTimes(null), []);
});

test('the history has the usual title and the newest term first', () => {
	const course = (title: string, group: string, prof: string[]) => ({ code: 'CS.20004', old: 'CS204', title, group, prof, time: [], credit: 3 });
	const { history, numbers } = collectHistory([
		{ term: '2025_1', data: [course('이산구조', 'A', ['박진아'])] },
		{ term: '2026_3', data: [course('이산구조', 'A', ['박진아', '김철수']), course('이산구조<특강>', 'B', ['박진아'])] },
		{ term: '2026_1', data: [{ ...course('졸업연구', 'A', ['박진아']), code: 'CS.49000', old: 'CS490' }] }
	]);
	assert.deepEqual(history, {
		'CS.20004': ['이산구조', [[263, [['A', ['박진아', '김철수']], ['B', '박진아', '이산구조<특강>']]], [251, [['A', '박진아']]]]]
	});
	assert.deepEqual(numbers, { CS204: 'CS.20004', CS490: 'CS.49000' });
});

test('the live site gives its courses without those added by hand, or nothing for a term it lacks', async (t) => {
	const files: Record<string, unknown> = {
		'/ko/result_2027_1.json': { data: ['a', 'b', 'added'], version: 7, deptMap: { 833: '수리과학과' } },
		'/ko/add_2027_1.json': ['added'],
		'/ko/result_2026_3.json': { data: ['c'], version: 7, deptMap: {} }
	};
	t.mock.method(globalThis, 'fetch', async (url: string) => {
		const file = files[new URL(url).pathname];
		return file ? Response.json(file) : new Response('<html>', { headers: { 'content-type': 'text/html' } });
	});

	assert.deepEqual(await fetchLiveCatalog('2027_1', 'ko'), { data: ['a', 'b'], version: 7, deptMap: { 833: '수리과학과' } });
	assert.deepEqual((await fetchLiveCatalog('2026_3', 'ko'))?.data, ['c']);
	assert.equal(await fetchLiveCatalog('2027_2', 'ko'), null);
});

test('the numbers of all pages of OTL are taken, or none', async (t) => {
	const courses = Array.from({ length: 2300 }, (_, i) => ({ id: i + 7, code: `CS.${10000 + i}`, name: '과목' }));
	let broken = false;
	t.mock.method(globalThis, 'fetch', async (url: string) => {
		const offset = Number(new URL(url).searchParams.get('offset'));
		if (broken && offset === 2000) return new Response(null, { status: 502 });
		return Response.json({ courses: courses.slice(offset, offset + 1000), totalCount: courses.length });
	});
	t.mock.method(console, 'warn', () => {});

	const numbers = await fetchOtlNumbers([]);
	assert.equal(Object.keys(numbers).length, 2300);
	assert.equal(numbers['CS.12299'], 2306);
	broken = true;
	await assert.rejects(fetchOtlNumbers([1]), /HTTP 502/);
});
