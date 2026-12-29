import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeShare } from '../src/lib/core/links.ts';
import { START } from '../src/lib/core/start.ts';
import { decodePlan } from '../src/lib/graduation/share.ts';
import { SCHOOLS } from '../src/schools/index.ts';

/** Runs the script as a browser does on that address. Null if the page is shown. */
function open(address: string, storage: Record<string, string> | null = {}) {
	const url = new URL(address, 'https://ttl.seorii.page');
	let to: string | null = null;
	const window = {
		location: { pathname: url.pathname, search: url.search, hash: url.hash, replace: (next: string) => (to = next) },
		document: { documentElement: { style: {} } },
		get localStorage() {
			if (!storage) throw new Error('SecurityError');
			return storage;
		}
	};
	const script = START.slice('<script>'.length, -'</script>'.length);
	assert.ok(!script.includes('</'));
	new Function('window', `with (window) {${script}}`)(window);
	return to;
}

test('timetable links from before there were other universities open at KAIST, with all that they say', () => {
	const courses = [{ code: 'CS.20004', group: 'A' }, { code: 'CS.20006', group: '' }];
	for (const [address, semester, lectures] of [
		['/#263-CS20004A-CS20006', '2026_3', courses],
		['/#W3siY29kZSI6IkNTLjIwMDA0IiwiZ3JvdXAiOiJBIn0seyJjb2RlIjoiQ1MuMjAwMDYiLCJncm91cCI6IiJ9XQ==', '2026_3', courses],
		['/?semester=2026_2#W3siY29kZSI6IkNTLjIwMDA0IiwiZ3JvdXAiOiJBIn0seyJjb2RlIjoiQ1MuMjAwMDYiLCJncm91cCI6IiJ9XQ==', '2026_2', courses],
		['/#01HRPWvH4wQkYtiYJ', '2026_3', undefined],
		['/#-01', undefined, undefined]
	] as const) {
		const to = open(address);
		assert.equal(to, address.replace('/', '/kaist'));
		// Nor does it matter what else the browser knows.
		assert.equal(open(address, { 'ttl-school': 'snu' }), to);
		assert.equal(open(address, null), to);
		const url = new URL(to!, 'https://ttl.seorii.page'), share = decodeShare(url.hash, url.searchParams.get('semester'));
		assert.equal(share?.semester, semester);
		if (lectures) assert.deepEqual(share?.lectures, lectures);
	}
	assert.equal(open('/?semester=2026_2'), '/kaist?semester=2026_2');
	assert.equal(open('/?utm=a&semester=2026_2'), '/kaist?utm=a&semester=2026_2');
});

test('links of every version of the graduation planner open at KAIST', async () => {
	const second = '2HE75D2HGAJ952CHI60P8QDQMQ98NKCRNPFLMAB8A6QNREDDSB4OCE3H4MAGEBLF6LLNLK5LSDMFAN933LHHQ18T4KHHH06OB00-6BSAK0IIG547OURTQBHRWO050WE26J7KQBYW3LT0NVSXGF9';
	for (const hash of [second, '1abc', '01HRPWvH4wQkYtiYJ', '-01ABC']) {
		assert.equal(open('/plan#' + hash), '/kaist/plan#' + hash);
		assert.equal(open('/plan/#' + hash, { 'ttl-school': 'korea' }), '/kaist/plan#' + hash);
	}
	assert.ok(await decodePlan(new URL(open('/plan#' + second)!, 'https://ttl.seorii.page').hash, []));
	assert.equal(open('/plan'), '/kaist/plan');
});

test('visitors go on where they were, and new ones choose', () => {
	assert.equal(open('/'), null);
	assert.equal(open('/', null), null, 'without any storage');
	assert.equal(open('/', { 'image-qr': 'true', other: '1', '2026_3x': '[]' }), null);
	for (const id of SCHOOLS) assert.equal(open('/', { 'ttl-school': id }), '/' + id);
	assert.equal(open('/?utm=a', { 'ttl-school': 'snu' }), '/snu?utm=a');

	// Of those who were here before there was anything to choose, only the timetables tell.
	for (const key of ['2026_3data', '2025_1fav', '2026_3hue', '2026_2data:3', '2026_3tables', '2026_4exam', 'ttl-graduation-v1']) {
		assert.equal(open('/', { [key]: '[]' }), '/kaist', key);
		assert.equal(open('/', { [key]: '[]', 'ttl-school': 'gist' }), '/gist', key);
	}
	assert.equal(open('/', { 'snu:2026_3data': '[]' }), null);

	// The way to all universities from the menu of one.
	assert.equal(open('/?all', { 'ttl-school': 'snu' }), null);
	assert.equal(open('/?all#263-CS20004A', { 'ttl-school': 'snu' }), '/kaist?all#263-CS20004A');
	// What is saved is no address of another site.
	for (const value of ['', 'gone', '/evil.example', 'javascript:alert(1)']) assert.equal(open('/', { 'ttl-school': value }), null, value);
});

test('the pages of the universities stay where they are', () => {
	for (const address of ['/kaist', '/snu#263-CS20004A', '/kaist/plan#1abc', '/planner']) assert.equal(open(address, { 'ttl-school': 'gist' }), null, address);
});
