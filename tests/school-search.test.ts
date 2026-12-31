import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesSchool } from '../src/lib/core/schoolSearch.ts';
import { loadSchool, SCHOOLS } from '../src/schools/index.ts';

const schools = await Promise.all(SCHOOLS.map(loadSchool));
const search = (query: string) => schools.filter((school) => matchesSchool(school, query)).map(({ id }) => id);

test('an empty search keeps the original order, and either language or ID finds each school', () => {
	assert.deepEqual(search(' \t '), SCHOOLS);
	for (const school of schools) {
		for (const text of [school.name.ko, school.name.en, school.shortName, school.id.toUpperCase()]) {
			assert.ok(matchesSchool(school, text), text);
		}
	}
	assert.deepEqual(search('Pusan  NATIONAL'), ['pusan']);
	assert.deepEqual(search('s N u'), ['snu']);
	assert.deepEqual(search('kU'), ['korea']);
	assert.deepEqual(search('.*'), []);
});

test('common Korean names distinguish nearby schools and support Hangul initials', () => {
	for (const [query, school] of Object.entries({
		'서울 대': 'snu', '서울 교대': 'snue', 'ㅅㅇㄷ': 'snu', 'ㅅㅇ ㄱㄷ': 'snue',
		'카이스트': 'kaist', 'ㅋㅇㅅㅌ': 'kaist', '한기대': 'koreatech', 'ㅎㄱㄷ': 'koreatech',
		'포스텍': 'postech', '포항공대': 'postech', '지스트': 'gist', '유니스트': 'unist',
		'고대': 'korea', '이대': 'ewha', '건대': 'konkuk', '공주대': 'kongju', 'ㅅㄹㄷ': 'uos',
		'연대': 'yonsei', '연세대': 'yonsei', 'ㅇㅅㄷ': 'yonsei', 'Yonsei': 'yonsei'
	})) assert.deepEqual(search(query), [school], query);
	assert.deepEqual(search('서울'), ['snu', 'uos', 'snue']);
});
