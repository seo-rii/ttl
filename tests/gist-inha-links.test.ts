import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyExamRows } from '../crawler/gist-exams.ts';
import { parseRows, parseSeasonalRows } from '../crawler/inha.ts';
import type { Catalog, Lecture } from '../src/lib/core/types.ts';

const catalog = (school: string, term: number, language = 'ko'): Catalog =>
	JSON.parse(readFileSync(`static/${school}/${language}/result_2026_${term}.json`, 'utf8'));

test('Inha takes only the print link of the requested section and keeps the report value encoded', () => {
	const row = (link: string, season = false) => '<tr>' + (season ? '<td>교양</td>' : '') +
		`<td><a onclick="return ${link};">ABC1001-002</a></td>` + '<td></td>'.repeat(13) + '</tr>';
	const path = 'LecPlan_Rpt.aspx?Value=AA%2bb%2f%3d';
	assert.equal(parseRows(row(`OpenPrint('${path}')`))[0].syllabus, 'https://sugang.inha.ac.kr/STD/SU_65002/' + path);
	assert.equal(parseSeasonalRows(row(`OpenPrint('${path}')`, true))[0].row.syllabus, 'https://sugang.inha.ac.kr/STD/SU_65002/' + path);
	const abeek = 'http://abeek.inha.ac.kr/ReportCurrinfo.aspx?yearterm=20262&haksu_no=ABC1001&bunban=002';
	assert.equal(parseRows(row(`OpenPrintABEEK('${abeek}')`))[0].syllabus, abeek.replace('http:', 'https:'));
	assert.equal(parseRows(row(`OpenPrintABEEK('${abeek.slice(0, -1)}1')`))[0].syllabus, undefined);
	assert.equal(parseRows(row("OpenPrint('https://example.com/')"))[0].syllabus, undefined);
	assert.equal(parseRows(row(''))[0].syllabus, undefined);
});

test('Inha course plans and GIST exam assignments match across languages', () => {
	for (const [school, term] of [['inha', 3], ['inha', 4], ['gist', 3]] as const) {
		const a = catalog(school, term).data, b = catalog(school, term, 'en').data;
		for (const [i, item] of a.entries()) {
			assert.equal(item.syllabus, b[i].syllabus);
			if (item.syllabus) assert.match(item.syllabus, /^https:\/\/(sugang|abeek)\.inha\.ac\.kr\//);
			assert.deepEqual(item.examTimes, b[i].examTimes);
			assert.deepEqual(item.examSources, b[i].examSources);
		}
		if (school === 'inha') assert.ok(a.filter(({ syllabus }) => syllabus).length > a.length * 0.95);
	}
});

test('GIST follows revised room assignments, rescheduled exams and cancellations in the two notices', () => {
	const rows = catalog('gist', 3).data;
	const course = (code: string, group = '01') => rows.find((v) => v.code === code && v.group === group)!;
	assert.deepEqual(course('AI4101').examTimes?.midterm, [
		{ date: 2, on: '2026-10-14', sh: 13, sm: 0, eh: 14, em: 30, room: '전컴B 해림홀' }
	]);
	assert.equal(course('GS1102', '02').examTimes?.final?.[0].room, 'C 104');
	assert.equal(course('GS1102', '04').examTimes?.final?.[0].room, 'A 115');
	assert.equal(course('MM2701').examTimes?.final?.[0].room, 'A 115');
	assert.equal(course('CH2105').examTimes?.final, null);
	assert.equal(course('CH2105').examTimes?.midterm?.[0].sh, 19);
	assert.equal(course('IR2202').examTimes, undefined);
	assert.equal(course('AX5238').examTimes?.final, undefined);
	assert.match(course('AI4101').examSources?.midterm ?? '', /no=223893$/);
	assert.match(course('MM2701').examSources?.final ?? '', /no=224915$/);
});

test('GIST resolves cross-listings and multiple groups, leaving ambiguous and separate exams open', () => {
	const courses = ['GS1000-01', 'GS1000-02', 'GS1000-03', 'MM1000-01', 'GS1010-01'].map((id): Lecture => {
		const [code, group] = id.split('-');
		return { code, group, time: [], title: '수학', credit: 3 };
	});
	applyExamRows([
		['', '', 'Monday(10.19)', '', 'Tuesday(10.20)'],
		['1st Class (09:00-11:45)', 'Crs. No.', 'GS1000-01,02 / MM1000', 'GS1000', 'GS1010'],
		['', 'Instructor', '', '', ''], ['', 'Class Title', '수학', '수학', '수학'], [], [],
		['', 'Room', 'C 104', 'A 110', '별도실시']
	], courses, '2026', 'midterm', 'https://www.gist.ac.kr/');
	assert.deepEqual(courses.map((c) => c.examTimes?.midterm?.[0].room), ['C 104', 'C 104', undefined, 'C 104', undefined]);
});
