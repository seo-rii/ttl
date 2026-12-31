import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { courseLinks, periodLink } from '../src/schools/courseLinks.ts';
import { SCHOOLS, loadSchool } from '../src/schools/index.ts';
import { parseTermKey } from '../src/lib/core/terms.ts';
import { validDay, weekdayOf } from '../src/lib/core/exams.ts';
import { validSlot } from '../src/lib/core/lectures.ts';
import type { Catalog, Lecture } from '../src/lib/core/types.ts';

const term = { year: 2026, term: 3, locale: 'ko' } as const;
const catalog = (id: string, semester: string, locale = 'ko'): Catalog =>
	JSON.parse(readFileSync('static/' + id + '/' + locale + '/result_' + semester + '.json', 'utf8'));

test('every school offers a syllabus or an explicit lookup route in both languages', async () => {
	for (const id of SCHOOLS) {
		const school = await loadSchool(id);
		for (const locale of ['ko', 'en'] as const) {
			const data = id === 'kaist'
				? [{ code: 'CS.30000', group: 'A', title: 'Algorithms', time: [], credit: 3 }]
				: catalog(id, '2026_3', locale).data;
			const links = courseLinks(school, data[0], data, { ...term, locale });
			assert.match(links[0]?.label ?? '', /SYLLABUS/, id);
			for (const { href } of links) assert.equal(new URL(href).protocol, 'https:', id);
			assert.deepEqual(courseLinks(school, { ...data[0], custom: true }, data, term), []);
		}
	}
});

test('a course URL, lookup and a sign-in page have different labels', async () => {
	const lecture: Lecture = { title: 'A', code: 'A', group: '1', credit: 1, time: [] };
	const sejong = await loadSchool('sejong');
	const link = (syllabus?: string) => courseLinks(sejong, { ...lecture, syllabus }, [], term)[0];
	assert.equal(link().label, 'PORTAL_SYLLABUS');
	assert.equal(link('javascript:alert(1)').label, 'PORTAL_SYLLABUS');
	assert.equal(link('https://www.sejong.ac.kr/plan').label, 'SYLLABUS');
	assert.equal(courseLinks(await loadSchool('gist'), lecture, [], term)[0].label, 'FIND_SYLLABUS');
	const snue = courseLinks(await loadSchool('snue'), lecture, [], term, 'final');
	assert.equal(snue[1].label, 'FIND_EXAMS');
	assert.equal(new URL(snue[1].href).searchParams.get('searchValue'), '기말고사');
});

test('full exam data in other catalogs has a source and survives switching language', async () => {
	for (const id of SCHOOLS) {
		if (id === 'kaist') continue;
		const school = await loadSchool(id);
		for (const semester of school.semesters.selectable) {
			const ko: Lecture[] = catalog(id, semester).data;
			const en: Lecture[] = catalog(id, semester, 'en').data;
			const options = { ...parseTermKey(semester), locale: 'ko' as const };
			for (const [i, lecture] of ko.entries()) {
				if (!(lecture.examTimes || lecture.examSources)) continue;
				assert.equal(lecture.code, en[i].code, id);
				assert.equal(lecture.group, en[i].group, id);
				assert.deepEqual(lecture.examTimes, en[i].examTimes, id);
				assert.deepEqual(lecture.examSources, en[i].examSources, id);
				for (const kind of ['midterm', 'final'] as const) {
					const times = lecture.examTimes?.[kind];
					if (times === undefined && !lecture.examSources?.[kind]) continue;
					const links = courseLinks(school, lecture, [lecture], options, kind);
					assert.ok(links.some(({ label }) => label === 'SYLLABUS_EXAMS' ||
						label === (kind === 'midterm' ? 'MIDTERM_TABLE' : 'FINAL_TABLE')), id + ' ' + lecture.code + ' ' + kind);
					for (const slot of times ?? []) {
						assert.ok(validSlot(slot) && validDay(slot.on));
						assert.equal(weekdayOf(slot.on), slot.date);
					}
				}
			}
		}
	}
});

test('a final-only official notice never appears in a midterm editor', async () => {
	for (const id of ['bnue', 'dnue']) {
		const school = await loadSchool(id);
		assert.equal(periodLink(school, '2026_3', 'midterm'), undefined);
		assert.equal(periodLink(school, '2026_3', 'final')?.label, 'FINAL_TABLE');
	}
	const ewha = await loadSchool('ewha');
	const data = catalog('ewha', '2026_3').data;
	const lecture = data.find((row) => row.examSources?.midterm)!;
	const finals = courseLinks(ewha, lecture, data, term, 'final');
	assert.ok(finals.every(({ href }) => href !== lecture.examSources?.midterm));
});

test('SNU links to the course archive separately from the term and section exam notice', async () => {
	const data = catalog('snu', '2026_3').data;
	const math = data.find(({ code, group }) => code === 'F31.105' && group === '001')!;
	const links = courseLinks(await loadSchool('snu'), math, data, term);
	const archive = links.find(({ label }) => label === 'PAST_SYLLABI')!;
	assert.equal(new URL(archive.href).searchParams.get('course_cd'), math.code);
	assert.ok(links.some(({ label }) => label === 'EXAM_NOTICE'));
});
