import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { utils } from 'xlsx';
import type { Catalog, Lecture } from '../src/lib/core/types.ts';
import { addMidterms } from '../crawler/ewha-exams.ts';
import { toCatalogs } from '../crawler/korea.ts';
import { syllabus } from '../src/schools/korea/links.ts';
import { addExams } from '../crawler/yonsei-exams.ts';

const read = (id: string, term: number, locale = 'ko'): Catalog =>
	JSON.parse(readFileSync(`static/${id}/${locale}/result_2026_${term}.json`, 'utf8'));

test('Korea passes the offering unit and section to its public syllabus in either language', () => {
	const row = {
		COUR_CD: 'ARDE110', COUR_CLS: '00', COUR_NM: '예술경영과전시기획', ISU_NM: '학문의기초',
		DEPARTMENT: '디자인조형학부', DEPT_CD: '5339', PROF_NM: '조은정', TIME_ROOM: '', CREDIT: '3'
	};
	const catalogs = toCatalogs({ ko: [row], en: [] }, {}, 1, '2026_3');
	for (const locale of ['ko', 'en'] as const) {
		const term = { year: 2026, term: 3, locale };
		const lecture = catalogs[locale].data[0];
		const url = new URL(syllabus(lecture, [], term)!);
		assert.equal(url.origin, 'https://ams.korea.ac.kr');
		assert.equal(url.searchParams.get('locale'), locale);
		assert.equal(url.searchParams.get('link'), 'lctreSylla');
		assert.deepEqual(JSON.parse(atob(url.searchParams.get('params')!)), {
			syy: '2026', smtDivcd: '2R', faclyGschDeptCd: '0136', estblDeprtCd: '5339', sbjtnb: 'ARDE110', dvcno: '00'
		});
		assert.equal(syllabus({ ...lecture, kcode: null }, [], term), undefined);
		for (const part of [2, 3, 4]) {
			for (const item of read('korea', part, locale).data) assert.ok(syllabus(item, [], { ...term, term: part }));
		}
	}
});

test('Ewha inherits merged exam dates, times, subject numbers and rooms, never another instructor’s exam', () => {
	const sheet = utils.aoa_to_sheet([
		['2026학년도 1학기 교양과목 중간시험 시간표(상세)'], [],
		['시험일', '시험시간', '학수번호', '분반', '교과목명', '담당교수', '', '', '', '강의실'],
		['2026-04-22 (수)', '10:10~11:00', '10098 ', '01', 'College English', 'Kim', '', '', '', '생활609'],
		['', '', '', '02 ', 'College English', 'Lee'],
		['2026-04-22 (수)', '12:10~13:00', '10098', '03', 'College English', 'Park']
	]);
	sheet['!merges'] = [0, 1, 2, 9].map((c) => ({ s: { r: 3, c }, e: { r: 4, c } }));
	const ko: Catalog = { deptMap: {}, version: 1, data: ['Kim', 'Lee', 'Choi'].map((name, i) => ({
		code: '10098', group: '0' + (i + 1), title: 'College English', prof: [name], credit: 3, time: []
	})) };
	const en = structuredClone(ko);
	assert.throws(() => addMidterms({ ko, en }, '2026_3', sheet));
	assert.equal(addMidterms({ ko, en }, '2026_1', sheet), 2);
	assert.deepEqual(ko.data[1].examTimes?.midterm, [{ on: '2026-04-22', date: 2, sh: 10, sm: 10, eh: 11, em: 0, room: '생활609' }]);
	assert.deepEqual(en.data[1].examTimes, ko.data[1].examTimes);
	assert.equal(ko.data[2].examTimes, undefined);
	for (const part of [1, 3]) {
		for (const lang of ['ko', 'en']) {
			const { data } = read('ewha', part, lang);
			const writing = data.find((l) => l.code === '11352' && l.group === '01')!;
			const time = writing.examTimes!.midterm![0];
			assert.equal(time.on, part === 1 ? '2026-04-24' : '2026-10-23');
			assert.deepEqual([time.sh, time.sm, time.eh, time.em], [11, 10, 13, 0]);
			assert.equal(data.filter((l) => l.examTimes?.midterm?.length).length, part === 1 ? 164 : 150);
			assert.equal(new URL(writing.examSources!.midterm!).searchParams.get('attachNo'), part === 1 ? '348305' : '353306');
			// The September 29 correction removed one section of Basic Spanish.
			if (part === 3) assert.equal(data.find((l) => l.code === '10571' && l.group === '02')!.examTimes?.midterm, undefined);
		}
	}
});

test('a shared Yonsei online plan does not appear on a classroom or military-only section', () => {
	const lecture: Lecture = { title: '기독교와세계문화', code: 'YCA1101', group: '12-00', prof: ['김학철'], where: '동영상(중복수강불가)', time: [], credit: 3 };
	const others = [{ ...lecture, group: '05-00' }, { ...lecture, where: 'I자A201' }, { ...lecture, prof: ['다른교수'] }];
	addExams('2026_3', [lecture, ...others]);
	assert.match(lecture.syllabus!, /1014188\/download.do#page=12$/);
	assert.ok(others.every((l) => !l.syllabus));
	for (const locale of ['ko', 'en']) {
		const spring = read('yonsei', 1, locale).data;
		assert.match(spring.find((l) => l.code === 'YCG1854')!.syllabus!, /1011767\/download.do#page=17$/);
		assert.ok(spring.filter((l) => l.code === 'YCS1013').every((l) => !l.syllabus));
	}
});
