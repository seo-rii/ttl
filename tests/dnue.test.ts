import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import XLSX from 'xlsx';
import { addFinals, readWorkbook } from '../crawler/dnue.ts';
import { placesOf } from '../src/lib/campus/places.ts';
import { lectureKey } from '../src/lib/core/lectures.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import { SchoolRules } from '../src/lib/graduation/school/evaluate.ts';
import type { Graduation } from '../src/lib/graduation/school/format.ts';
import { toCourse } from '../src/lib/graduation/school/storage.ts';
import en from '../src/lib/string/en.ts';
import ko from '../src/lib/string/ko.ts';
import { meetingLines } from '../src/lib/string/schedule.ts';
import campus from '../src/schools/dnue/campus.ts';
import school from '../src/schools/dnue/index.ts';

const catalog = (term: string, locale = 'ko'): Catalog =>
	JSON.parse(readFileSync('static/dnue/' + locale + '/result_' + term + '.json', 'utf8'));

test('DNUE reads a merged grade, a lab section and a shared elective from the weekday grid', () => {
	const book = XLSX.utils.book_new();
	for (const day of '월화수목금') {
		const cells = Array.from({ length: 9 }, (_, i) => [i + 1 + '교시 (' + (9 + i) + ':00~' + (9 + i) + ':50)', '', '', '']);
		const sheet = XLSX.utils.aoa_to_sheet([
			['학년', '', '', ...cells.flat()],
			['', '', '', ...cells.flatMap(() => ['교과목', '', '강의실', '교수명'])],
			['3학년', 6, '과학', '물리탐구(A)', '', '미243', '홍길동', '물리탐구(A)', '', '미243', '홍길동'],
			['', '', '', '물리탐구(B)', '', '미241', '김교수', '', '', '', '', '자연과학', '생활수학(1-4)', '교701', '이교수']
		]);
		sheet['!merges'] = ['A3:A4', 'B3:B4', 'C3:C4'].map((range) => XLSX.utils.decode_range(range));
		XLSX.utils.book_append_sheet(book, sheet, day);
	}
	const bytes = () => XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
	const { ko, en } = readWorkbook(bytes(), '2026_1', 1);
	assert.equal(ko.data.length, 3);
	assert.deepEqual(ko.data.map((l) => l.group), ['3-06A', '3-06B', '3-1-4']);
	assert.deepEqual(ko.data[0].time[0], { date: 0, sh: 9, sm: 0, eh: 10, em: 50 });
	assert.equal(ko.data[0].time.length, 5);
	assert.equal(ko.data[0].code, ko.data[1].code);
	assert.equal(en.data[2].credit, 3);
	assert.equal(en.data[2].type, 'General elective');
	book.Sheets['월'].D1.v = 'changed';
	assert.throws(() => readWorkbook(bytes(), '2026_1', 1), /Unexpected DNUE period/);
});

test('DNUE has matching English and Korean sections and a map location for every assigned room', () => {
	for (const term of school.semesters.selectable) {
		const ko = catalog(term), en = catalog(term, 'en');
		assert.equal(ko.data.length, en.data.length);
		assert.ok(ko.data.length > 400);
		assert.equal(new Set(ko.data.map(lectureKey)).size, ko.data.length);
		for (const [i, course] of ko.data.entries()) {
			const other = en.data[i];
			assert.equal(lectureKey(course), lectureKey(other));
			assert.ok(course.dept && ko.deptMap[course.dept] && en.deptMap[course.dept]);
			assert.ok(course.credit > 0 && course.credit === other.credit);
			assert.deepEqual(course.time, other.time);
			assert.ok(course.time.length && course.time.every((t) => t.sh >= 9 && t.eh <= 17 && t.em === 50));
			assert.ok(school.types.ko.includes(course.type!) && school.types.en.includes(other.type!));
			assert.deepEqual(placesOf(course.where, school, campus), placesOf(other.where, school, campus));
			for (const line of course.where?.split('\n') ?? []) assert.equal(placesOf(line, school, campus).length, 1, line);
		}
	}
	assert.deepEqual(school.building('P2'), { code: '미', room: '135' });
	assert.deepEqual(school.building('P4'), { code: '체', room: '2F' });
	assert.deepEqual(school.building('예436'), { code: '미', room: '예436' });
	assert.equal(school.building('교외'), null);
});

test('DNUE science meetings preserve each room and its odd or even week in both languages', () => {
	for (const term of ['2026_1', '2026_3']) {
		const labs = catalog(term).data.filter((course) => course.title === '자연과학개론');
		assert.equal(labs.length, 7);
		for (const lecture of labs) {
			assert.equal(lecture.credit, 2);
			assert.equal(lecture.time.reduce((hours, slot) => hours + slot.eh - slot.sh + 1, 0), 4);
			for (const slot of lecture.time) {
				assert.ok(slot.room && lecture.where?.includes(slot.room));
				assert.equal(slot.week, /미(24[23]|346)/.test(slot.room) ? 'odd' : 'even');
			}
			assert.ok(meetingLines(ko, lecture).some((line) => line.includes('홀수 주 미346')));
			assert.ok(meetingLines(en, lecture).some((line) => line.includes('Even weeks 미531')));
		}
	}
});

test('DNUE counts the combined labs once, with the teaching practicum and concentration checked separately', () => {
	const rules: Graduation = JSON.parse(readFileSync('src/schools/dnue/graduation.json', 'utf8'));
	const plan = (year: number) => new SchoolRules(rules, { year, department: 'computer', path: 'single', second: '' }, (ko) => ko);
	const { data, deptMap } = catalog('2026_1');
	const courses = ['독서와작문', '자연과학개론', '교직실무', '스마트콘텐츠개발'].map((name) => {
		const lecture = data.find((l) => l.title === name)!;
		return toCourse(lecture, deptMap, '2026_1')!;
	});
	assert.equal(courses[1].credit, 2);
	assert.equal(courses[2].credit, 2);
	const report = plan(2023).evaluate({ courses, ticks: [] });
	assert.equal(report.totalTarget, 140);
	assert.equal(report.total, 10);
	const amount = (id: string) => {
		const row = report.rows.find((r) => r.id === id)!;
		return [row.earned, row.target];
	};
	assert.deepEqual(amount('major'), [3, 82]);
	assert.deepEqual(amount('practice'), [0, 4]);
	assert.deepEqual(amount('core'), [3, 9]);
	assert.deepEqual(amount('nature'), [2, 7]);
	assert.deepEqual(amount('teaching'), [2, 6]);
	assert.ok(report.conditions.some(({ id }) => id === 'visit'));
	assert.ok(!plan(2022).evaluate({ courses: [], ticks: [] }).conditions.some(({ id }) => id === 'visit'));
});

test('DNUE finals use the published grade, instructor, elective group and exam room', () => {
	const lectures: Catalog['data'] = [
		{ title: '의사소통의이해', group: '2-8-10,14', dept: 14, prof: ['박종호'], time: [], credit: 3 },
		{ title: '의사소통의이해', group: '2-11-13', dept: 14, prof: ['다른교원'], time: [], credit: 3 },
		{ title: '의사소통의이해', group: '1-8-10,14', dept: 14, prof: ['박종호'], time: [], credit: 3 }
	];
	addFinals(lectures, '2026_1');
	assert.deepEqual(lectures[0].examTimes?.final, [
		{ on: '2026-06-15', date: 0, sh: 15, sm: 0, eh: 15, em: 50, room: '교602' }
	]);
	assert.equal(lectures[1].examTimes, undefined);
	assert.equal(lectures[2].examTimes, undefined);
	const ambiguous = [lectures[0], lectures[0]].map((l) => ({ ...l, examTimes: undefined }));
	addFinals(ambiguous, '2026_1');
	assert.ok(ambiguous.every((l) => !l.examTimes));
});

test('DNUE maps both lab papers and skips finals with unspecified minutes or conflicting teachers', () => {
	for (const term of ['2026_1', '2026_3']) {
		const spring = term === '2026_1';
		const ko = catalog(term), en = catalog(term, 'en');
		const sitting = (code: string, group: string) => {
			const lecture = ko.data.find((l) => l.code === code && l.group === group);
			assert.ok(lecture, code + ' ' + group);
			return lecture.examTimes?.final;
		};
		assert.equal(ko.data.filter((l) => l.examTimes).length, spring ? 142 : 152);
		for (const [i, lecture] of ko.data.entries()) {
			assert.deepEqual(lecture.examTimes, en.data[i].examTimes);
			assert.equal(lecture.examTimes?.midterm, undefined);
			for (const t of lecture.examTimes?.final ?? []) {
				assert.match(t.on!, spring ? /^2026-06-1[5-8]$/ : /^2026-12-1[5-8]$/);
				assert.equal(t.date, (new Date(t.on! + 'T00:00:00Z').getUTCDay() + 6) % 7);
				assert.ok([10, 11, 14, 15, 16, 17].includes(t.sh) && t.sh === t.eh && t.sm === 0 && t.em === 50);
				assert.equal(placesOf(t.room, school, campus).length, 1, t.room);
			}
			if (lecture.code === 'DN036') {
				assert.deepEqual(lecture.examTimes?.final?.map((t) => t.sh), [10, 11]);
				assert.equal(lecture.examTimes?.final?.[0].on, spring ? '2026-06-18' : '2026-12-16');
			}
		}
		if (spring) {
			assert.equal(sitting('DN036', '1-05')?.[0].room, '인303');
			assert.equal(sitting('DN028', '1-1-7')?.[0].room, '교1102');
			for (const group of ['2-08', '2-09', '2-14']) {
				assert.equal(ko.data.find((l) => l.title === '초등수학교육론' && l.group === group)!.examTimes, undefined);
			}
		} else {
			assert.equal(sitting('DN036', '1-08')?.[0].room, '인307');
			assert.equal(sitting('DN073', '3-08')?.[0].room, '인306');
			assert.equal(sitting('DN028', '1-8-11')?.[0].room, '인211');
			assert.equal(sitting('DN028', '1-12-14')?.[0].room, '인212');
			assert.equal(sitting('DN067', '4-01'), undefined);
			assert.equal(sitting('DN067', '4-05'), undefined);
		}
	}
});
