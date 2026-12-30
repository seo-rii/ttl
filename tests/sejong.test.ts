import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { utils, write } from 'xlsx';
import { attachments, parseTimes, rows, toCatalogs } from '../crawler/sejong.ts';
import { placesOf } from '../src/lib/campus/places.ts';
import { lectureKey, validSlot } from '../src/lib/core/lectures.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/sejong/campus.ts';
import school from '../src/schools/sejong/index.ts';
import { building, englishPlace, fullPlace, shortPlace } from '../src/schools/sejong/places.ts';

const catalog = (term: string, locale: string): Catalog => JSON.parse(readFileSync('static/sejong/' + locale + '/result_' + term + '.json', 'utf8'));

test('Sejong extracts both timetables from the notice, skipping the handbook', () => {
	const link = (n: number, name: string) => '<a href="?mode=download&amp;articleNo=891086&amp;attachNo=' + n + '"><span>' + name + '</span></a>';
	const ko = link(236784, '2026-2 강의시간표 (한국어)_20260813.xlsx');
	const en = link(236783, '2026 Fall Lecture Schedule(English)_20260813.xlsx');
	const pdf = link(236782, '2026-2학기 수강편람_20260812.pdf');
	const base = 'https://www.sejong.ac.kr/kor/intro/notice3.do?mode=download&articleNo=891086&attachNo=';
	assert.deepEqual(attachments(pdf + en + ko, '2026_3'), { ko: base + '236784', en: base + '236783' });
	assert.throws(() => attachments(pdf + ko, '2026_3'), /Missing/);
	assert.throws(() => attachments(en + ko, '2026_1'), /Missing/);
});

test('Sejong expands multi-day blocks and keeps additional evening meetings', () => {
	assert.deepEqual(parseTimes('월 수 10:30~12:00, 수 19:30~20:30'), [
		{ date: 0, sh: 10, sm: 30, eh: 12, em: 0 }, { date: 2, sh: 10, sm: 30, eh: 12, em: 0 },
		{ date: 2, sh: 19, sm: 30, eh: 20, em: 30 }
	]);
	assert.deepEqual(parseTimes(''), []);
	assert.throws(() => parseTimes('화 09:30'), /Unknown/);
	assert.throws(() => parseTimes('금 13:00~12:00'), /Invalid/);
});

test('Sejong uses the row number to pair translations of shared courses and preserves leading zeros', () => {
	const make = (n: number, major: string) => ({
		순번: n, 개설학과전공: major, 학수번호: '011614', 분반: '001', 교과목명: '세종인을위한진로설계',
		이수구분: '공통교양필수', 학점: '1.0', '요일 및 강의시간': '화 09:00~10:30, 화 18:00~19:00',
		강의실: '학대공연장, 집408', '메인\r\n교수명': '하진용'
	});
	const book = utils.book_new();
	utils.book_append_sheet(book, utils.json_to_sheet([make(1, '경영학부'), make(2, '컴퓨터공학과')]));
	const ko = rows(write(book, { type: 'buffer', bookType: 'xlsx' }));
	const english = (n: string, major: string) => ({
		'No.': n, 'Department/Major': major, 'Course No.': '011614', Class: '001',
		'Course Title': 'Career Path Design for Freshmen', Lecturer: 'Ha Jin-Yong'
	});
	const en = [english('2', 'Computer Engineering'), english('1', 'Business Administration')];
	const result = toCatalogs(ko, en, { 경영학부: 7 }, 42);
	assert.deepEqual(result.en.deptMap, { 7: 'Business Administration', 8: 'Computer Engineering' });
	assert.equal(result.en.data[0].where, 'Students Hall Grand Theater\nJiphyeon-gwan 408');
	assert.equal(result.ko.data[0].code, '011614');
	assert.equal(result.ko.data[0].group, '001');
	assert.deepEqual(result.ko.data[0].prof, ['하진용']);
	assert.notEqual(lectureKey(result.ko.data[0]), lectureKey(result.ko.data[1]));
	assert.throws(() => toCatalogs(ko, en.slice(1), {}, 42), /Missing/);
	assert.throws(() => toCatalogs(ko, [en[0], { ...en[1], Class: '002' }], {}, 42), /Inconsistent/);
	assert.throws(() => toCatalogs([ko[0], { ...ko[1], 개설학과전공: '경영학부' }], en, {}, 42), /Duplicate/);
});

test('Sejong recognizes room suffixes, basement levels and named rooms in both languages', () => {
	for (const [label, code, room] of [
		['군514(Lab-B)', '군', '514(Lab-B)'], ['센B104', '센', 'B104'], ['새101C', '새', '101C'],
		['대양홀강당', '대', '강당'], ['학대공연장', '학', '대공연장'], ['새실기실', '새', '실기실'], ['우214', '우', '214']
	]) {
		for (const line of [label, fullPlace(label), englishPlace(label)]) assert.deepEqual(building(line), { code, room }, line);
	}
	assert.equal(building('집 근처'), null);
	assert.equal(shortPlace('광개토관 1120B'), '광1120B');
	assert.equal(fullPlace('광B03\n우214'), '광개토관 B03\n우정당 214');
});

test('Sejong keeps every offering and its assigned rooms on the same map across locales', () => {
	for (const term of school.semesters.selectable) {
		const ko = catalog(term, 'ko'), en = catalog(term, 'en');
		assert.ok(ko.data.length > 0 && ko.data.some((course) => course.time.length));
		assert.equal(ko.data.length, en.data.length);
		assert.equal(new Set(ko.data.map(lectureKey)).size, ko.data.length);
		for (const [i, a] of ko.data.entries()) {
			const b = en.data[i];
			assert.equal(lectureKey(a), lectureKey(b));
			assert.ok(a.title && b.title && a.dept && ko.deptMap[a.dept] && en.deptMap[a.dept]);
			assert.ok(school.types.ko.includes(a.type!) && school.types.en.includes(b.type!));
			assert.equal(a.credit, b.credit);
			assert.deepEqual(a.time, b.time);
			assert.ok(a.time.every(validSlot));
			const places = placesOf(a.where, school, campus);
			assert.deepEqual(places, placesOf(b.where, school, campus));
			assert.equal(places.length, a.where?.split('\n').length ?? 0, a.where ?? undefined);
		}
	}
});
