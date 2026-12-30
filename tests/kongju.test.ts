import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseTimes, readTables, toCatalogs } from '../crawler/kongju.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/kongju/campus.ts';
import { building, englishPlace, fullPlace, shortPlace, splitRooms } from '../src/schools/kongju/places.ts';
import { englishType } from '../src/schools/kongju/short.ts';

test('KNU HWP cells keep multiple paragraphs and indices of merged cells', () => {
	function record(tag: number, level: number, body: Buffer) {
		const header = Buffer.alloc(4);
		header.writeUInt32LE(tag + (level << 10) + (body.length << 20));
		return Uint8Array.from([...header, ...body]);
	}
	const title = (text: string, level = 3) => record(67, level, Buffer.from(text, 'utf16le'));
	const cell = Buffer.alloc(38);
	cell.writeUInt16LE(2, 8);
	const raw = Buffer.concat([title('1. 수학교육과', 1), record(77, 2, Buffer.alloc(0)), record(72, 2, cell), title('월1,2'), title('화3')]);
	const [table] = readTables(raw);
	assert.deepEqual(table.headings, ['1. 수학교육과']);
	assert.equal(table.rows[0][2], '월1,2\n화3');
	assert.throws(() => readTables(raw.subarray(0, -1)), /Truncated/);
});

test('KNU period notation respects evening and Saturday hours', () => {
	assert.deepEqual(parseTimes('월234 화1,2,3\n6,7'), [
		{ date: 0, sh: 10, sm: 0, eh: 12, em: 50 },
		{ date: 1, sh: 9, sm: 0, eh: 11, em: 50 },
		{ date: 1, sh: 14, sm: 0, eh: 15, em: 50 }
	]);
	assert.deepEqual(parseTimes('목9 목10 목11 토10~12'), [
		{ date: 3, sh: 17, sm: 0, eh: 19, em: 35 },
		{ date: 5, sh: 13, sm: 0, eh: 15, em: 25 }
	]);
	assert.deepEqual(parseTimes('원격수업'), []);
	assert.throws(() => parseTimes('금요일 오후'));
});

test('KNU combines repeated instructors and common offerings without losing a different meeting', () => {
	const header = ['이수구분', '과목번호', '과목명', '학점', '시수', '담당교수', '강의시간(강의실)', '', '비고'];
	const row = ['교선', '000131301', '한국의역사와문화', '3', '3', '정재윤', '목2,3,4', '교양301', ''];
	const online = ['교선', '000013101', '논리와비판적사고', '3', '3', '정태창', '원격수업', '', ''];
	const { ko, en } = toCatalogs([
		{ headings: ['Ⅰ. 신관캠퍼스'], rows: [header, row, [...row.slice(0, 5), '박초롱', ...row.slice(6)], online,
			[...row.slice(0, 6), '수2,3,4', '교양304', ''], ['〃', '000131302', '〃', '3', '3', '', '미개설', '', '']] },
		{ headings: ['Ⅱ. 예산캠퍼스'], rows: [header, online] }
	], {}, 123);
	assert.equal(ko.data.length, 3);
	assert.deepEqual(ko.data[0].prof, ['정재윤', '박초롱']);
	assert.equal(ko.deptMap[ko.data[1].dept!], '교양 (공통)');
	assert.notEqual(ko.data[0].group, ko.data[2].group);
	assert.equal(en.data[2].where, 'General Education 304');
});

test('KNU room abbreviations survive line breaks, room lists and localization', () => {
	assert.deepEqual(splitRooms('(간호보건\n예술213)\n(사범2관303호,생활미술301)'), ['간호보건예술213', '사범2관303', '생활미술301']);
	assert.deepEqual(splitRooms('(산업204/214)'), ['산업204', '산업214']);
	assert.deepEqual(building('천10공512'), { code: '10공', room: '512' });
	assert.equal(shortPlace('제1과학교육관 315호'), '1과315');
	assert.equal(fullPlace('교정301'), '교육정보관 301');
	assert.equal(building('실습실101'), null);
});

for (const term of ['2026_1', '2026_3']) test('KNU catalog and campus links ' + term, () => {
	const read = (lang: string): Catalog => JSON.parse(readFileSync('static/kongju/' + lang + '/result_' + term + '.json', 'utf8'));
	const ko = read('ko'), en = read('en');
	assert.ok(ko.data.length >= 2900);
	assert.equal(en.data.length, ko.data.length);
	assert.deepEqual(en.deptMap, ko.deptMap);
	assert.equal(new Set(ko.data.map(({ code, group, dept }) => [dept, code, group].join('/'))).size, ko.data.length);
	const mapped = new Set(campus.buildings.map((b) => b.code));
	const visited = new Set<string>();
	for (const [i, c] of ko.data.entries()) {
		assert.deepEqual(en.data[i], { ...c, type: englishType(c.type!), where: c.where?.split('\n').map(englishPlace).join('\n') ?? null });
		assert.ok(c.dept && ko.deptMap[c.dept] && c.title && c.type && c.credit >= 0);
		for (const line of c.where?.split('\n') ?? []) {
			const place = building(line);
			if (!place || !mapped.has(place.code)) {
				assert.match(line, /^(?:실습실101|주얼리실기관104)$/);
				continue;
			}
			assert.deepEqual(building(englishPlace(line)), place);
			assert.deepEqual(building(fullPlace(line)), place);
			visited.add(place.code);
		}
	}
	for (const code of ['교양', '10공', '생명']) assert.ok(visited.has(code));
	assert.ok(ko.data.some((c) => c.code === '2009095' && c.type === '교양필수' && !c.time.length));
});
