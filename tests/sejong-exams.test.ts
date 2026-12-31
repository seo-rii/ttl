import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
import { examTable, handbookText } from '../crawler/sejong-exams.ts';
import type { Catalog } from '../src/lib/core/types.ts';

test('Sejong reads embedded characters and glyph ranges only on the handbook exam page', () => {
	const stream = (id: number, text: string) =>
		id + ' 0 obj\n<< /Filter /FlateDecode >>\nstream\n' + deflateSync(text).toString('latin1') + '\nendstream\nendobj\n';
	const pages = Array.from({ length: 23 }, (_, i) =>
		(i + 1) + ' 0 obj\n<< /Type /Page /Contents ' + (i === 22 ? 92 : 91) + ' 0 R >>\nendobj\n');
	const pdf = '%PDF-1.4\n' + pages.join('') + '80 0 obj\n<< /Name /F3 /ToUnicode 90 0 R >>\nendobj\n'
		+ stream(90, '<0004> <ac15>\n<0005> <0007> <0031>\n')
		+ stream(92, 'BT\n/F3 75.0 Tf\n[<0004>3.3<000500060007>]TJ\nET');
	assert.equal(handbookText(Buffer.from(pdf, 'latin1')), '강123');
	assert.throws(() => handbookText(Buffer.from('<html>')), /exam page/);
});

test('Sejong checks the semester, day of week, course type, credits and online program before assigning exams', () => {
	const header = '구분 과목 학점 중간고사 기말고사 수강 대상';
	const row = '교선 과학사 3 10.21.(수) 18:00-18:50 12.16.(수) 18:00-18:50';
	const lookup = examTable(header + row, '2026_3', 'source');
	const course = { 교과목명: '과학사', 학점: '3.0', 이수구분: '교양선택', 사이버강좌: '본교 e-러닝강의' };
	assert.deepEqual(lookup(course)?.examTimes?.midterm, [{ on: '2026-10-21', date: 2, sh: 18, sm: 0, eh: 18, em: 50 }]);
	assert.equal(lookup({ ...course, 사이버강좌: '세종사이버대학 e-러닝(교환교류)' }), undefined);
	assert.equal(lookup({ ...course, 학점: '2' }), undefined);
	assert.equal(lookup({ ...course, 이수구분: '전공선택' }), undefined);
	assert.throws(() => examTable(header + row, '2026_1', 'source'), /date/);
	assert.throws(() => examTable(header + row.replace('수', '월'), '2026_3', 'source'), /Invalid/);
	assert.throws(() => examTable(header + row + row, '2026_3', 'source'), /Duplicate/);
});

test('Sejong links both locales to the same handbook and leaves unassigned alternatives undecided', () => {
	for (const term of ['2026_1', '2026_3']) {
		const catalog = (lang: string): Catalog => JSON.parse(readFileSync('static/sejong/' + lang + '/result_' + term + '.json', 'utf8'));
		const ko = catalog('ko').data, en = catalog('en').data;
		const spring = term === '2026_1';
		for (const [i, lecture] of ko.entries()) {
			assert.deepEqual(lecture.examSources, en[i].examSources);
			assert.deepEqual(lecture.examTimes, en[i].examTimes);
			if (!lecture.examSources) continue;
			const source = new URL(lecture.examSources.final!);
			assert.equal(source.hostname, 'www.sejong.ac.kr');
			assert.equal(source.searchParams.get('attachNo'), spring ? '232292' : '236782');
			assert.equal(source.hash, '#page=23');
			if (lecture.code === '011320') {
				assert.equal(lecture.examTimes?.midterm, null);
				assert.equal(lecture.examTimes?.final, undefined);
			} else assert.ok(lecture.examTimes?.final?.[0].on);
		}
		const ai = ko.find((lecture) => lecture.code === '011321');
		assert.equal(ai?.examTimes?.final?.[0].on, spring ? '2026-06-12' : '2026-12-11');
		assert.equal(ko.filter((c) => c.examSources).length, spring ? 46 : 57);
		assert.equal(ko.filter((c) => c.examTimes?.midterm?.length).length, spring ? 26 : 28);
		assert.equal(ko.filter((c) => c.examTimes?.final?.length).length, spring ? 40 : 41);
	}
});
