import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseSchedule, toCatalogs, type Row } from '../crawler/yonsei.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import { englishPlace } from '../src/schools/yonsei/places.ts';
import semesters from '../src/schools/yonsei/semesters.json' with { type: 'json' };

test('Yonsei periods include practices, moves between rooms, and the -1 and 0 periods', () => {
	assert.deepEqual(parseSchedule('화1,2/(목1,2)', 'I자A401/(I자B507)'), {
		where: 'I자A401\nI자B507',
		time: [
			{ date: 1, sh: 9, sm: 0, eh: 10, em: 50, room: 'I자A401' },
			{ date: 3, sh: 9, sm: 0, eh: 10, em: 50, room: 'I자B507' }
		]
	});
	assert.deepEqual(parseSchedule('(목4)목5,금7,8', '(공B043)공B043'), {
		where: '공B043',
		time: [
			{ date: 3, sh: 12, sm: 0, eh: 13, em: 50 },
			{ date: 4, sh: 15, sm: 0, eh: 16, em: 50 }
		]
	});
	assert.deepEqual(parseSchedule('월-1,0(수5)', '교405(교405)'), {
		where: '교405',
		time: [
			{ date: 0, sh: 7, sm: 0, eh: 8, em: 50 },
			{ date: 2, sh: 13, sm: 0, eh: 13, em: 50 }
		]
	});
	assert.equal(parseSchedule('(금7,8)', '(테니스장(하드코트))').where, '테니스장(하드코트)');
	assert.throws(() => parseSchedule('토16', '체308'));
});

test('Yonsei only reserves recorded classes marked as prohibiting overlaps', () => {
	assert.deepEqual(parseSchedule('금3/금14,15', '경영101/동영상콘텐츠'), {
		where: '경영101\n동영상콘텐츠',
		time: [{ date: 4, sh: 11, sm: 0, eh: 11, em: 50, room: '경영101' }]
	});
	assert.deepEqual(parseSchedule('수11,12,13', '동영상(중복수강불가)').time,
		[{ date: 2, sh: 19, sm: 0, eh: 21, em: 50 }]);
	assert.deepEqual(parseSchedule('', ''), { where: null, time: [] });
});

test('Yonsei keeps distinct lab sections, merges cross-listings and removes graduate and cancelled classes', () => {
	const row: Row = {
		syy: '2026', smtDivCd: '10', campsBusnsCd: 's1', subjtnb: 'CHE1001', corseDvclsNo: '06', prctsCorseDvclsNo: '01',
		subjtNm: '일반화학및실험(1)', subjtEngNm: 'GENERAL CHEMISTRY AND EXPERIMENTS (1)', cdt: 3,
		estblDeprtCd: '30116', estblDeprtNm: '대학교양(2019학번~) 자연과우주', subsrtDivNm: '대교',
		cgprfNm: '김교수,이교수', cgprfEngNm: 'Kim, Jane/Lee, Alex', lctreTimeNm: '월2,3', lecrmNm: 'I자A401', rmvlcYn: '0'
	};
	const { ko, en } = toCatalogs([
		{ ...row, subsrtDivNm: '필교', estblDeprtNm: '필수교양(10~18학번) 자연과우주' },
		row, { ...row, prctsCorseDvclsNo: '02' }, { ...row, corseDvclsNo: '07', rmvlcYn: '1' },
		{ ...row, corseDvclsNo: '08', campsBusnsCd: 's3' }
	], '2026_1', 123);
	assert.deepEqual(ko.data.map(({ group }) => group), ['06-01', '06-02']);
	assert.equal(ko.data[0].type, '대교(자연과우주)');
	assert.deepEqual(ko.data[0].prof, ['김교수', '이교수']);
	assert.deepEqual(en.data[0].prof, ['Kim, Jane', 'Lee, Alex']);
	assert.equal(en.data[0].title, row.subjtEngNm);
	assert.equal(ko.deptMap[30116], row.estblDeprtNm);
});

test('The two international schools and summer internships use their published block times', () => {
	const section = (term: string, code: string, group: string) => {
		const catalog: Catalog = JSON.parse(readFileSync(`static/yonsei/ko/result_${term}.json`, 'utf8'));
		const found = catalog.data.find((row) => row.code === code && row.group === group);
		assert.ok(found);
		return found.time;
	};
	assert.deepEqual(section('2026_2', 'ECO1104', '11-00')[0], { date: 0, sh: 9, sm: 0, eh: 10, em: 40 });
	assert.deepEqual(section('2026_2', 'IEE3601', '02-00')[0], { date: 0, sh: 14, sm: 0, eh: 17, em: 30 });
	assert.deepEqual(section('2026_4', 'COM3134', '11-00')[0], { date: 0, sh: 9, sm: 30, eh: 12, em: 25 });
});

test('Yonsei language catalogs share term, section, credits, department, weekly schedule and exams', () => {
	for (const term of semesters.selectable) {
		const catalog = (locale: string): Catalog => JSON.parse(readFileSync(`static/yonsei/${locale}/result_${term}.json`, 'utf8'));
		const ko = catalog('ko'), en = catalog('en');
		assert.equal(ko.version, en.version);
		assert.equal(ko.data.length, en.data.length);
		assert.ok(ko.data.length > 0);
		assert.deepEqual(ko.deptMap, en.deptMap);
		assert.equal(new Set(ko.data.map(({ code, group }) => `${code}/${group}`)).size, ko.data.length);
		for (const [index, lecture] of ko.data.entries()) {
			const other = en.data[index];
			for (const key of ['code', 'group', 'dept', 'credit', 'examTimes'] as const) assert.deepEqual(lecture[key], other[key]);
			assert.ok(ko.deptMap[lecture.dept!]);
			assert.deepEqual(other.time, lecture.time.map((slot) => slot.room ? { ...slot, room: englishPlace(slot.room) } : slot));
			assert.equal(other.where, lecture.where?.split('\n').map(englishPlace).join('\n') ?? null);
		}
	}
});
