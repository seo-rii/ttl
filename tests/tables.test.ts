import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { shareUrl } from '../src/lib/core/links.ts';
import kaist from '../src/schools/kaist/index.ts';
import { cleanName, freeId, freeName, isPlain, MAX_NAME, parseTables, shortName, tableNumber } from '../src/lib/core/tables.ts';
import { Saved } from '../src/lib/state/storage.ts';

/** The browser's storage, which can be made to refuse whatever it is given. */
class FakeStorage {
	[key: string]: unknown;
	getItem(key: string) {
		return Object.hasOwn(this, key) ? this[key] : null;
	}
	setItem(key: string, value: string) {
		if (full) throw new Error('QuotaExceededError');
		this[key] = value;
	}
	removeItem(key: string) {
		delete this[key];
	}
}

let full = false;
let storage: FakeStorage;

beforeEach(() => {
	full = false;
	storage = new FakeStorage();
	Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
});

const TERM = '2026_3';
const saved = new Saved('kaist');
const one = { current: '', tables: [{ id: '' }] };
const logic = { code: 'CS.20004', group: 'A', dept: 9945 };
const data = { code: 'CS.20006', group: '', dept: 9945 };
const from = new URL(shareUrl([logic], TERM, [], kaist)).hash.slice(1);

test('without an index there is one timetable, and reading writes nothing', () => {
	assert.deepEqual(saved.readTables(TERM), one);
	storage.setItem('2026_3data', JSON.stringify([logic]));
	storage.setItem('2026_3hue', '{"a":258}');
	const before = { ...storage };
	assert.deepEqual(saved.readTables(TERM), one);
	assert.deepEqual(saved.readCurrent(TERM), [logic]);
	assert.deepEqual([...saved.readHues(TERM)], [['a', 258]]);
	assert.deepEqual({ ...storage }, before);
});

test('the first timetable stays where the only one was, and the others have keys of their own', () => {
	saved.write(TERM, 'selected', [logic]);
	saved.write(TERM, 'selected', [data], '2');
	saved.write(TERM, 'favorites', [data]);
	saved.writeHues(TERM, new Map([['x', 302]]), '2');
	saved.writeTables(TERM, { current: '2', tables: [{ id: '' }, { id: '2', name: '플랜 B', from }] });
	assert.deepEqual(Object.keys(storage).sort(), ['2026_3data', '2026_3data:2', '2026_3fav', '2026_3hue:2', '2026_3tables']);
	assert.deepEqual(saved.readTables(TERM), { current: '2', tables: [{ id: '' }, { id: '2', name: '플랜 B', from }] });
	assert.deepEqual(saved.read(TERM, 'selected'), [logic]);
	assert.deepEqual(saved.readCurrent(TERM), [data], 'the graduation planner imports the current one');
	assert.deepEqual(saved.readTables('2026_2'), one, 'every semester has its own');

	saved.removeTable(TERM, '2');
	saved.writeTables(TERM, one);
	assert.deepEqual(Object.keys(storage).sort(), ['2026_3data', '2026_3fav'], 'nothing is left of the others');
});

test('an index that is corrupt or hostile reads as sane timetables', () => {
	for (const value of [null, undefined, 1, 'x', [], {}, { tables: 'x' }, { tables: {} }, { current: 'x', tables: [] }, { tables: [null, 1, {}, { id: 2 }] }]) {
		assert.deepEqual(parseTables(value), one, JSON.stringify(value));
	}
	assert.deepEqual(parseTables({
		current: '9',
		tables: [
			{ id: '3', name: '  a\n b ', from: 'no share link', extra: 1 }, { id: '3', name: 'again' }, { id: '1' }, { id: '02' }, { id: '-2' },
			{ id: '1e3' }, { id: '__proto__' }, { id: '2', name: 5, from: 5 }, { id: '4', name: ' ' }, { id: '5', name: '가'.repeat(99), from }
		]
	}), { current: '3', tables: [{ id: '3', name: 'a b' }, { id: '2' }, { id: '4' }, { id: '5', name: '가'.repeat(MAX_NAME), from }] });
	storage.setItem('2026_3tables', '{"tables":[');
	assert.deepEqual(saved.readTables(TERM), one);
});

test('courses of a timetable that the index misses are not lost', () => {
	saved.write(TERM, 'selected', [logic], '10');
	saved.write(TERM, 'selected', [data], '3');
	saved.write(TERM, 'selected', [], '4');
	storage.setItem('2026_3data:x', JSON.stringify([data]));
	storage.setItem('2026_30data:5', JSON.stringify([data]));
	assert.deepEqual(saved.readTables(TERM), { current: '3', tables: [{ id: '3' }, { id: '10' }] });
	saved.writeTables(TERM, { current: '10', tables: [{ id: '10', name: 'a' }] });
	// An older version of the site only knows the first one.
	saved.write(TERM, 'selected', [logic]);
	assert.deepEqual(saved.readTables(TERM), { current: '10', tables: [{ id: '10', name: 'a' }, { id: '' }, { id: '3' }] });
});

test('what the browser refuses to save lasts for the visit', (t) => {
	t.mock.method(console, 'warn', () => {});
	saved.write(TERM, 'selected', [logic]);
	full = true;
	saved.write(TERM, 'selected', [data], '2');
	saved.writeTables(TERM, { current: '2', tables: [{ id: '' }, { id: '2', name: 'b' }] });
	assert.deepEqual(saved.readTables(TERM), { current: '2', tables: [{ id: '' }, { id: '2', name: 'b' }] });
	assert.deepEqual(saved.readCurrent(TERM), [data]);
	assert.deepEqual(Object.keys(storage), ['2026_3data']);
	full = false;
	saved.removeTable(TERM, '2');
	saved.writeTables(TERM, one);
	assert.deepEqual(saved.readTables(TERM), one);
});

test('only what no index means is not saved as one', () => {
	assert.ok(isPlain(one));
	assert.ok(isPlain({ current: '', tables: [] }));
	for (const tables of [[{ id: '2' }], [{ id: '', name: 'a' }], [{ id: '', from }], [{ id: '' }, { id: '2' }]]) {
		assert.ok(!isPlain({ current: '', tables }));
	}
});

test('a new timetable gets a number that no other has', () => {
	assert.equal(tableNumber(''), 1);
	assert.equal(tableNumber('4'), 4);
	const ids = (...list: string[]) => freeId(list.map((id) => ({ id })));
	assert.equal(ids(''), '2');
	assert.equal(ids('', '2', '3'), '4');
	assert.equal(ids('', '3'), '4');
	assert.equal(ids('2', '3'), '4');
	assert.equal(ids('5'), '2');
	assert.equal(ids(), '');
});

test('a name that is taken gets a number', () => {
	const named = (...names: string[]) => names.map((name, i) => ({ id: String(i + 2), name }));
	assert.equal(freeName('공유받은 시간표', [{ id: '' }]), '공유받은 시간표');
	assert.equal(freeName('공유받은 시간표', named('공유받은 시간표')), '공유받은 시간표 2');
	assert.equal(freeName('공유받은 시간표', named('공유받은 시간표', '공유받은 시간표 2')), '공유받은 시간표 3');
	assert.equal(freeName('공유받은 시간표 2', named('공유받은 시간표', '공유받은 시간표 2')), '공유받은 시간표 3');
	const long = freeName('a'.repeat(MAX_NAME), named('a'.repeat(MAX_NAME)));
	assert.equal(cleanName(long), long, 'and still fits');
	assert.match(long, /^a+ 2$/);
});

test('a long name is cut in a notice', () => {
	for (const name of ['', '시간표 2', '공유받은 시간표 2', 'Shared timetable 2', '가'.repeat(12), 'a'.repeat(24)]) assert.equal(shortName(name), name);
	assert.equal(shortName('가'.repeat(13)), `${'가'.repeat(12)}…`);
	assert.equal(shortName('a'.repeat(25)), `${'a'.repeat(24)}…`);
	assert.equal(shortName(`${'가'.repeat(11)} 나다`), `${'가'.repeat(11)}…`);
});

test('a name is kept on one line, and an empty one is none', () => {
	assert.equal(cleanName(' 플랜\t B\n'), '플랜 B');
	assert.equal(cleanName('   '), undefined);
	assert.equal(cleanName(null), undefined);
	assert.equal(cleanName('🎓'.repeat(40)), '🎓'.repeat(MAX_NAME));
	assert.equal(cleanName('<b>x</b>'), '<b>x</b>');
});

test('universities keep their timetables apart, and those of KAIST are where they always were', () => {
	const snu = new Saved('snu'), korea = new Saved('korea');
	snu.write(TERM, 'selected', [data]);
	snu.writeTables(TERM, { current: '2', tables: [{ id: '' }, { id: '2' }] });
	korea.write(TERM, 'selected', [data, logic], '2');
	assert.deepEqual(saved.read(TERM, 'selected'), []);
	assert.deepEqual(saved.readTables(TERM), one);
	saved.write(TERM, 'selected', [logic]);
	assert.deepEqual(Object.keys(storage).sort(), ['2026_3data', 'korea:2026_3data:2', 'snu:2026_3data', 'snu:2026_3tables']);
	assert.deepEqual([saved, snu].map((own) => own.read(TERM, 'selected')), [[logic], [data]]);
	assert.deepEqual(korea.readTables(TERM).tables, [{ id: '2' }]);
	assert.ok(snu.isOf('snu:2026_3data', TERM) && !snu.isOf('2026_3data', TERM) && !saved.isOf('snu:2026_3data', TERM));
});
