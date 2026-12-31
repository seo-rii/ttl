import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';
import XLSX from 'xlsx';
import { readTimetable } from '../crawler/cje.ts';
import { cjeDescriptions } from '../crawler/cje-plans.ts';
import { placesOf } from '../src/lib/campus/places.ts';
import { lectureKey } from '../src/lib/core/lectures.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import { SchoolRules } from '../src/lib/graduation/school/evaluate.ts';
import type { Graduation } from '../src/lib/graduation/school/format.ts';
import { toCourse } from '../src/lib/graduation/school/storage.ts';
import campus from '../src/schools/cje/campus.ts';
import school from '../src/schools/cje/index.ts';
import { DEPARTMENTS } from '../src/schools/cje/short.ts';

const catalog = (term: string, lang = 'ko'): Catalog =>
	JSON.parse(readFileSync('static/cje/' + lang + '/result_' + term + '.json', 'utf8'));

test('uses only descriptions explicitly attributed to a CJE course, shared across languages', () => {
	const html = '<h4>국어교육과</h4><p>학과 소개. 이론은 국어과교육탐구에서, 교수&middot;학습방법은 국어과교수학습방법론에서 다루고 있다.</p>';
	assert.deepEqual(cjeDescriptions(html, ''), {
		국어과교육탐구: '이론을 다룬다.', 국어과교수학습방법론: '교수·학습방법을 다룬다.'
	});
	assert.deepEqual(cjeDescriptions(html.replace('국어교육과', '다른 학과'), ''), {});
	for (const term of ['2026_1', '2026_3']) {
		const ko = catalog(term).data, en = catalog(term, 'en').data;
		assert.deepEqual(ko.map((l) => l.plan), en.map((l) => l.plan));
		const focus = ko.filter((l) => ['CJ059', 'CJ061', 'CJ089', 'CJ094'].includes(l.code!));
		assert.equal(focus.length, 24);
		assert.ok(focus.every((l) => l.plan?.scope === 'course' && l.plan.overview && !l.plan.grading));
	}
});

// A tiny HWP5 with an uneven column grid and one choice spanning three physical
// rows but only two periods. It contains no actual document from the university.
function timetable() {
	const records: Buffer[] = [];
	function record(tag: number, level: number, data: Buffer) {
		const head = Buffer.alloc(4);
		head.writeUInt32LE(tag + (level << 10) + (data.length << 20));
		records.push(head, data);
	}
	function cell(c: number, r: number, value: string, width = 1, height = 1) {
		const header = Buffer.alloc(32);
		for (const [i, n] of [c, r, width, height].entries()) header.writeUInt16LE(n, 8 + i * 2);
		record(72, 2, header);
		record(67, 4, Buffer.from(value + '\r', 'utf16le'));
	}
	for (const grade of [1, 2, 3, 4]) {
		record(67, 1, Buffer.from('2026학년도 ' + grade + '학년 2학기', 'utf16le'));
		record(77, 2, Buffer.alloc(20));
		cell(1, 1, '\x1f심화 교시');
		for (const [i, [name]] of DEPARTMENTS.slice(0, 12).entries()) cell(2 + i * 2, 1, name.slice(0, -1), 2);
		if (grade !== 1) continue;
		cell(0, 2, '수', 1, 3);
		cell(1, 2, '2', 1, 2);
		cell(1, 4, '3');
		cell(2, 2, '미술실기A(교수명,미201)', 2, 2);
		cell(2, 4, '미술실기A(강사명,미301)', 2);
		cell(4, 2, '탐구와융합Ⅰ 생활속의물리A(교원,문501), 지구과학의이해A(교원,문407)', 10, 3);
	}
	const file = XLSX.CFB.utils.cfb_new();
	const body = Buffer.concat(records.map((record) => Uint8Array.from(record)));
	XLSX.CFB.utils.cfb_add(file, 'BodyText/Section0', deflateRawSync(Uint8Array.from(body)));
	return XLSX.CFB.write(file, { type: 'buffer' });
}

test('CJE reads grade, period spans, room changes and shared sections from HWP', () => {
	const file = timetable();
	const { ko, en } = readTimetable(file, '2026_3', 42);
	assert.equal(ko.data.length, 3);
	const [art, physics] = ko.data;
	assert.equal(art.dept, 1);
	assert.deepEqual(art.time.map((t) => [t.sh, t.room]), [[10, '미201'], [11, '미301']]);
	assert.deepEqual(art.prof, ['교수명', '강사명']);
	assert.equal(physics.dept, 13);
	assert.deepEqual(physics.time, [{ date: 2, sh: 10, sm: 10, eh: 12, em: 0 }]);
	assert.equal(en.data[0].type, 'Teaching Practice');
	assert.throws(() => readTimetable(file, '2026_1', 42), /Wrong CJE/);
});

test('CJE locates all campus classes in each language and keeps off-campus activities unpinned', () => {
	assert.deepEqual(school.building('문312'), { code: '문', room: '312' });
	assert.deepEqual(school.building('대000'), { code: '대', room: '' });
	assert.deepEqual(school.building('수영장'), { code: '수', room: '102' });
	assert.deepEqual(school.building('피트니스센터'), { code: '수', room: '202' });
	for (const term of ['2026_1', '2026_3']) {
		const ko = catalog(term), en = catalog(term, 'en');
		assert.ok(ko.data.length > 400);
		assert.equal(ko.data.length, en.data.length);
		assert.equal(new Set(ko.data.map(lectureKey)).size, ko.data.length);
		assert.equal(new Set(ko.data.map((lecture) => lecture.dept)).size, 13);
		for (const [i, lecture] of ko.data.entries()) {
			const other = en.data[i];
			assert.equal(lectureKey(lecture), lectureKey(other));
			assert.deepEqual(lecture.time, other.time);
			assert.ok(lecture.credit > 0 && lecture.credit === other.credit);
			assert.ok(lecture.time.every((t) => t.sh >= 9 && t.sh < t.eh && t.eh <= 20 && t.sm === 10 && t.em === 0));
			assert.ok(school.types.ko.includes(lecture.type!) && school.types.en.includes(other.type!));
			assert.deepEqual(placesOf(lecture.where, school, campus), placesOf(other.where, school, campus));
			for (const room of lecture.where!.split('\n')) {
				assert.equal(placesOf(room, school, campus).length, ['야영장', '스키장'].includes(room) ? 0 : 1, room);
			}
		}
	}
});

test('CJE respects period substitutions, science rotations, and repeated blocks of shared electives', () => {
	const fall = catalog('2026_3').data;
	const music = fall.find((l) => l.title === '음악실기B' && l.dept === 4)!;
	assert.deepEqual(music.time.map((t) => [t.sh, t.eh]), [[15, 16], [18, 19]]);
	assert.equal(fall.filter((l) => l.title === '교육사회학').length, 4);
	assert.ok(fall.some((l) => l.title === '창의적체험활동운영' && l.time[0].sh === 18 && l.time[0].eh === 20));
	const science = ['2026_1', '2026_3'].flatMap((term) => catalog(term).data.filter((l) => l.title === '초등과학교재연구'));
	assert.equal(science.length, 12);
	assert.ok(science.every((l) => l.credit === 3 && l.time.length === 4));
});

function count(department: string, year: number, titles: string[] = []) {
	const rules: Graduation = JSON.parse(readFileSync('src/schools/cje/graduation.json', 'utf8'));
	const courses = ['2026_1', '2026_3'].flatMap((term) => {
		const { data, deptMap } = catalog(term);
		return data.flatMap((lecture) => toCourse(lecture, deptMap, term) ?? []);
	});
	const report = new SchoolRules(rules, { department, year, path: 'single', second: '' }, (ko) => ko).evaluate({
		courses: titles.map((title) => {
			const course = courses.find((c) => c.title === title);
			assert.ok(course, title);
			return course;
		}), ticks: []
	});
	const row = (id: string) => {
		const found = report.rows.find((r) => r.id === id);
		assert.ok(found, id);
		return found;
	};
	return { report, row };
}

test('CJE distinguishes entry-year totals, common courses and concentration requirements', () => {
	const { report, row } = count('math', 2026, ['교육심리', '체육실기A', '음악실기B', '생활속의물리', '지구과학의이해', '교육사회학']);
	assert.equal(report.totalTarget, 140);
	assert.equal(row('theory').earned, 4);
	assert.equal(row('practice').earned, 4);
	assert.equal(row('inquiry').earned, 4);
	assert.equal(row('major.required').target, 6);
	assert.equal(row('major.elective').target, 12);
	assert.equal(count('science', 2025).report.totalTarget, 143);
	const old = count('math', 2024, ['수학문제해결', '수학과문명', '체육실기Ⅱ', '화학및실험']);
	assert.equal(old.report.totalTarget, 135);
	assert.equal(old.row('major').earned, 4);
	assert.equal(old.row('practice').earned, 2);
	assert.equal(count('math', 2022).row('major.required').target, 2);
	assert.equal(count('pe', 2023).row('major').target, 18);
});
