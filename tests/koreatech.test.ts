import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseTimes, toCatalogs } from '../crawler/koreatech.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import { SchoolRules } from '../src/lib/graduation/school/evaluate.ts';
import type { Graduation } from '../src/lib/graduation/school/format.ts';
import { toCourse } from '../src/lib/graduation/school/storage.ts';
import { building, BUILDINGS, fullPlace } from '../src/schools/koreatech/places.ts';

const catalog = (term: number, locale = 'ko'): Catalog =>
	JSON.parse(readFileSync('static/koreatech/' + locale + '/result_2026_' + term + '.json', 'utf8'));
const spring = catalog(1), autumn = catalog(3);
const graduation: Graduation = JSON.parse(readFileSync('src/schools/koreatech/graduation.json', 'utf8'));

test('KOREATECH parses half-hours, inclusive periods and omitted weekdays', () => {
	assert.deepEqual(parseTimes('수07B,11A,금10A~11A(온라인)'), [
		{ date: 2, sh: 15, sm: 30, eh: 16, em: 0 },
		{ date: 2, sh: 19, sm: 0, eh: 19, em: 30 },
		{ date: 4, sh: 18, sm: 0, eh: 19, em: 30 }
	]);
	assert.deepEqual(parseTimes('0'), []);
	assert.throws(() => parseTimes('01A'));
	assert.throws(() => parseTimes('화03B~02A'));
});

test('KOREATECH registration corrections control sections, including closed and retitled courses', () => {
	const header = ['No.', '교과목명', '과목코드', '분반', '개설학부(과)', '학점', '대표이수구분', '특이사항'];
	const course = [1, '과목1', 'ABC001', 1, '학과', 3, '학필'];
	const guide = [header, course, [2, '과목2', 'ABC001', '02', '학과', 3, '학선'], [3, '과목3', 'ABC001', 3, '학과', 3, '학필', '폐강']];
	const initial = [[...header, '강의시간'], [...course, '', '월01A~01B'], [2, '과목1', 'ABC001', 2, '학과', 3, '학필', '', '화02A']];
	const { ko } = toCatalogs(guide, [], initial, {}, 1);
	assert.deepEqual(ko.data.map((c) => [c.group, c.time.length]), [['01', 1], ['02', 0]]);
	assert.throws(() => toCatalogs([...guide, course], [], initial, {}, 1), /Repeated/);
});

test('KOREATECH published catalogs and rooms agree in both locales', () => {
	for (const [term, expected, noTime, withRooms] of [[1, 898, 40, 36], [3, 748, 24, 47]]) {
		const ko = catalog(term);
		const en = catalog(term, 'en');
		const keys = ({ data }: Catalog) => data.map((c) => c.code + '/' + c.group);
		assert.equal(ko.data.length, expected);
		assert.equal(new Set(keys(ko)).size, expected);
		assert.deepEqual(keys(ko), keys(en));
		assert.equal(ko.data.filter((course) => !course.time.length).length, noTime);
		assert.equal(ko.data.filter((course) => course.where).length, withRooms);
		for (const [index, course] of ko.data.entries()) {
			const rooms = course.where?.split('\n') ?? [];
			for (const [i, room] of rooms.entries()) {
				const place = building(room);
				assert.ok(place && BUILDINGS[place.code], room);
				assert.deepEqual(building(en.data[index].where!.split('\n')[i]), place);
			}
			for (const slot of course.time) if (slot.room) assert.ok(rooms.includes(slot.room));
		}
	}
	const dual = autumn.data.find((c) => c.code === 'MCA670' && c.group === '01')!;
	assert.equal(dual.where, '3공3401\n1공C208');
	assert.deepEqual(dual.time.map((slot) => slot.room), ['3공3401', '1공C208']);
	assert.equal(fullPlace(dual.where!), '공학3관 3401\n공학1관 C208');
	assert.equal(building('C208'), null);
});

function report(department: string, year: number, codes: string[], path = 'single', second = '') {
	const courses = codes.map((code) => {
		const source = spring.data.some((c) => c.code === code) ? spring : autumn;
		const term = source === spring ? '2026_1' : '2026_3';
		return toCourse(source.data.find((c) => c.code === code)!, source.deptMap, term)!;
	});
	const rules = new SchoolRules(graduation, { department, year, path, second }, (ko) => ko);
	const result = rules.evaluate({ courses, ticks: [] });
	const row = (id: string) => result.rows.find((r) => r.id === id)!;
	return { result, row };
}

test('KOREATECH published degree totals and track requirements cover all five entering classes', () => {
	let profiles = 0;
	for (const [id, department] of Object.entries(graduation.departments)) {
		for (const cohort of department.cohorts) {
			const { result, row } = report(id, cohort.from, []);
			assert.ok(result.totalTarget === 150 || result.totalTarget === 140);
			assert.equal(row('major.required').target, cohort.paths.single.required);
			assert.equal(row('major.elective').target, cohort.paths.single.elective);
			assert.equal(row('hrd-required').target! + row('hrd-elective').target!, 14);
			const credits = (cohort.rows ?? []).filter((r) => r.part === 'required').reduce((sum, r) => sum + r.credits!, 0);
			assert.ok(credits <= cohort.paths.single.required!, id);
			if (id === 'chemical' && cohort.from === 2024) {
				// The 2024 guide sets a different total of 153 for this combination.
				assert.deepEqual(Object.keys(cohort.paths), ['single']);
				assert.match(cohort.note!, /153/);
			} else if (cohort.from >= 2024) {
				const general = row('ge-total').target! + (row('foundation')?.target ?? 0) + 14;
				assert.equal(general + cohort.paths.minor.major! + 18, result.totalTarget);
				assert.equal(general + cohort.paths.double.major! + 27, result.totalTarget);
			}
			profiles++;
		}
	}
	assert.equal(profiles, 94);
});

test('KOREATECH distinguishes the two 2026 computing programs and HRD cohorts using real sections', () => {
	const codes = ['CEC205', 'CEB101', 'CSB101', 'BSM102', 'HRD140', 'HRD030', 'HRD151', 'HRD012', 'HRD021'];
	const ce = report('ce', 2026, codes), sw = report('aisw', 2026, codes);
	assert.equal(ce.row('major.required').earned, 3);
	assert.equal(sw.row('major.required').earned, 0);
	assert.equal(ce.row('foundation').earned, 1);
	assert.equal(sw.row('foundation').earned, 1);
	assert.equal(ce.row('basic').earned, 3);
	assert.equal(ce.row('ge-total').earned, 3);
	assert.equal(ce.row('hrd-required').earned, 10);
	assert.equal(ce.row('hrd-elective').earned, 2);
	const old = report('iot', 2023, ['HRD021']);
	assert.equal(old.row('hrd-required').earned, 2);
	assert.equal(old.row('hrd-elective').earned, 0);
	const combined = report('ce', 2026, ['ESP130'], 'double', 'employment');
	assert.equal(combined.row('major.elective').target, 14);
	assert.equal(combined.row('second').target, 27);
	assert.equal(combined.row('second').earned, 3);
	assert.equal(report('info', 2026, ['HRD172']).row('hrd-elective').earned, 2);
	assert.equal(report('business', 2026, ['CCT781', 'CCT760', 'CCT770']).row('foundation').earned, 6);
});
