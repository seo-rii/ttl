import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import XLSX from 'xlsx';
import { addFinals, readWorkbook } from '../crawler/bnue.ts';
import { placesOf } from '../src/lib/campus/places.ts';
import { lectureKey } from '../src/lib/core/lectures.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/bnue/campus.ts';
import school from '../src/schools/bnue/index.ts';
import { DEPARTMENTS } from '../src/schools/bnue/short.ts';

const catalog = (term: string, locale = 'ko'): Catalog =>
	JSON.parse(readFileSync('static/bnue/' + locale + '/result_' + term + '.json', 'utf8'));

test('BNUE parses shared electives, explicit periods and merged cells after an optional class column', () => {
	const book = XLSX.utils.book_new();
	for (let grade = 1; grade <= 4; grade++) {
		const name = grade + '학년';
		const weekdays = [...'월화수목금'].flatMap((day) => [day, ...Array(8).fill('')]);
		const rows = [
			['2026학년도 1학기 ' + name + ' 시간표'], [name], ['심화\n과정', ...weekdays],
			['', ...weekdays.map((_, i) => i % 9 + 1)],
			...Object.keys(DEPARTMENTS).filter((k) => k !== '공통').map((key) => [key])
		];
		if (grade === 3) for (const row of rows) row.unshift('');
		const sheet = XLSX.utils.aoa_to_sheet(rows);
		if (grade === 3) {
			XLSX.utils.sheet_add_aoa(sheet, [['초등수학교재연구2\n홍길동8102', '', '교직블록\n(월34)\n교육평가(A)\n강교수\n(월45)\n교육방법및교육공학(B)\n김교수\n3103\n3103']], { origin: 'C5' });
			sheet['!merges'] = ['C5:D5', 'E5:G11'].map((m) => XLSX.utils.decode_range(m));
		}
		XLSX.utils.book_append_sheet(book, sheet, name);
	}
	const bytes = () => XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
	const { ko, en } = readWorkbook(bytes(), '2026_1', 1);
	assert.equal(ko.data.length, 3);
	assert.deepEqual(ko.data.map((l) => l.group), ['3-01', '3-A', '3-B']);
	assert.deepEqual(ko.data.map((l) => l.time[0].sh), [9, 11, 12]);
	assert.deepEqual(ko.data.map((l) => l.time[0].eh), [10, 12, 13]);
	assert.deepEqual(ko.data[0].prof, ['홍길동']);
	assert.equal(ko.data[0].credit, 1.5);
	assert.equal(ko.data[1].where, null);
	assert.equal(en.data[2].where, '3103 (Faculty Research Hall)');
	assert.throws(() => readWorkbook(bytes(), '2026_3', 1), /Wrong BNUE term/);
	book.Sheets['3학년'].C4.v = 9;
	assert.throws(() => readWorkbook(bytes(), '2026_1', 1), /Unexpected BNUE period/);
});

test('BNUE assigns rooms by the building prefix and resolves special rooms and sports grounds', () => {
	assert.deepEqual(school.building('8208'), { code: '8', room: '208' });
	assert.deepEqual(school.building('13105'), { code: '13', room: '105' });
	assert.deepEqual(school.building('한새공작소'), { code: '11', room: '한새공작소' });
	assert.deepEqual(school.building('체조실'), { code: '14', room: '체조실' });
	assert.equal(school.building('미정'), null);
	for (const room of ['무용실', '운동장', '테니스장', '1311', '2301', '제1체육관']) {
		assert.equal(placesOf(room, school, campus).length, 1, room);
	}
});

test('BNUE catalogs preserve section identities and locate every published room in both languages', () => {
	for (const term of ['2026_1', '2026_3']) {
		const ko = catalog(term), en = catalog(term, 'en');
		assert.equal(ko.data.length, en.data.length);
		assert.ok(ko.data.length > 400);
		assert.equal(new Set(ko.data.map(lectureKey)).size, ko.data.length);
		assert.equal(new Set(ko.data.map((l) => l.dept)).size, 14);
		for (const [i, lecture] of ko.data.entries()) {
			const other = en.data[i];
			assert.equal(lectureKey(lecture), lectureKey(other));
			assert.ok(lecture.dept && ko.deptMap[lecture.dept] && en.deptMap[lecture.dept]);
			assert.ok(lecture.credit > 0 && lecture.credit === other.credit);
			assert.deepEqual(lecture.time, other.time);
			assert.ok(lecture.time.length && lecture.time.every((m) => m.sh >= 9 && m.eh <= 17 && m.em === 50));
			assert.ok(school.types.ko.includes(lecture.type!) && school.types.en.includes(other.type!));
			assert.deepEqual(placesOf(lecture.where, school, campus), placesOf(other.where, school, campus));
			for (const line of lecture.where?.split('\n') ?? []) assert.equal(placesOf(line, school, campus).length, 1, line);
		}
	}
	const fall = catalog('2026_3').data;
	const music = fall.filter((l) => l.title === '음악실기2');
	assert.equal(music.length, 15);
	assert.ok(music.every((l) => l.dept === DEPARTMENTS.공통[0] && /^1-[A-O]$/.test(l.group!)));
	assert.equal(fall.filter((l) => l.title === '초등수학교재연구1').length, 13);
	assert.equal(fall.filter((l) => l.title === '체육실기2').length, 13);
	assert.deepEqual(fall.find((l) => l.title === '한국윤리와성리학')?.time, [{ date: 2, sh: 14, sm: 0, eh: 15, em: 50 }]);
});

test('BNUE finals remain separate from weekly classes and require an unambiguous section', () => {
	const workbook = XLSX.utils.book_new();
	const headers = ['학년', '분반', '교과목', '담당교수', '시험일자', '시작교시', '종료교시', '고사실'];
	const row = ['2', '국어', '초등미술교재연구2', '권성운', '20261208', '6', '7', '7304'];
	const paper = (...rows: string[][]) => {
		workbook.Sheets['2026-2'] = XLSX.utils.aoa_to_sheet([headers, ...rows]);
		return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
	};
	XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers]), '2026-2');
	const lecture = { title: row[2], group: '2-02', dept: 2, prof: ['권성운'], credit: 1.5, time: [] };
	const lectures: Catalog['data'] = [lecture, { ...lecture, group: '2-05', dept: 5 }];
	addFinals(lectures, paper(row, row), '2026_3');
	assert.ok(lectures.every((l) => !l.examTimes));
	for (const [column, value] of [[3, '다른교수'], [4, '20261205'], [5, '0'], [7, '미정']] as const) {
		const invalid = row.slice();
		invalid[column] = value;
		addFinals(lectures, paper(invalid), '2026_3');
		assert.ok(lectures.every((l) => !l.examTimes));
	}
	addFinals(lectures, paper(row), '2026_3');
	assert.deepEqual(lectures[0].examTimes?.final, [{ on: '2026-12-08', date: 1, sh: 14, sm: 0, eh: 15, em: 50, room: '7304' }]);
	assert.equal(lectures[1].examTimes, undefined);
	assert.deepEqual(lectures[0].time, []);
	assert.throws(() => addFinals(lectures, paper(row), '2026_1'), /Wrong BNUE exam term/);
});

test('BNUE spring clock times and fall periods locate the same finals in both languages', () => {
	for (const term of ['2026_1', '2026_3']) {
		const ko = catalog(term), en = catalog(term, 'en');
		const scheduled = ko.data.filter((l) => l.examTimes?.final);
		assert.ok(scheduled.length >= 220 && scheduled.length < ko.data.length);
		for (const [i, lecture] of ko.data.entries()) {
			assert.deepEqual(lecture.examTimes, en.data[i].examTimes);
			assert.equal(lecture.examTimes?.midterm, undefined);
			for (const exam of lecture.examTimes?.final ?? []) {
				assert.equal(exam.date, (new Date(exam.on! + 'T00:00:00Z').getUTCDay() + 6) % 7);
				assert.equal(placesOf(exam.room, school, campus).length, 1);
				assert.ok(exam.sh >= 9 && exam.eh >= exam.sh && exam.eh <= 17 && exam.sm === 0 && exam.em === 50);
			}
		}
	}
	const exam = (term: string, code: string, group: string) => {
		const lecture = catalog(term).data.find((l) => l.code === code && l.group === group);
		assert.ok(lecture);
		return lecture.examTimes?.final?.[0];
	};
	assert.deepEqual(exam('2026_1', 'BN071', '2-03'), { on: '2026-06-10', date: 2, sh: 16, sm: 0, eh: 16, em: 50, room: '8111' });
	assert.equal(exam('2026_1', 'BN105', '2-04')?.on, '2026-06-11');
	assert.equal(exam('2026_1', 'BN044', '3-A')?.on, '2026-06-15');
	assert.deepEqual(exam('2026_3', 'BN023', '1-D'), { on: '2026-12-08', date: 1, sh: 15, sm: 0, eh: 16, em: 50, room: '8304' });
	assert.equal(exam('2026_3', 'BN001', '1-E')?.room, '8103');
	assert.equal(exam('2026_3', 'BN097', '3-08')?.room, '8401');
	assert.equal(exam('2026_3', 'BN097', '3-06'), undefined);
	assert.equal(exam('2026_3', 'BN056', '1-01'), undefined);
});
