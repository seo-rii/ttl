import assert from 'node:assert/strict';
import test from 'node:test';
import type { Profile, Requirement } from '../src/lib/graduation/model.ts';
import { progressOf } from '../src/lib/graduation/progress.ts';
import { defaultProfile, simulate, type Report } from '../src/lib/graduation/simulator.ts';

const ko = (text: string) => text;
const en = (_: string, text: string) => text;
const row = (extra: Partial<Requirement> = {}): Requirement =>
	({ id: 'required', label: '', earned: 3, target: 3, needs: [], used: [], ...extra });
const met = row();
const short = row({ earned: 1 });
const named = row({ needs: [{ label: 'CS.30300' }] });
const noted = row({ review: ['?'] });
const unknown = row({ target: null, review: ['?'] });

const report = (rows: Requirement[], total = 140, missingProgram?: Report['missingProgram']): Report =>
	({ ...simulate(defaultProfile, [], ko), rows, total, remaining: Math.max(0, 138 - total), missingProgram });
const said = (...parameters: Parameters<typeof report>) => [ko, en].map((t) => progressOf(report(...parameters), t).sentence);

test('the headline tells what is in the way, one thing at a time', () => {
	assert.deepEqual(said([short, unknown], 126, 'any'), ['졸업까지 12학점 남았어요', '12 credits to graduation']);
	assert.deepEqual(said([met], 137), ['졸업까지 1학점 남았어요', '1 credit to graduation']);
	assert.deepEqual(said([met, short, named, noted], 140, 'any'), ['졸업까지 요건 2개 남았어요', '2 requirements left']);
	assert.deepEqual(said([met, named]), ['졸업까지 요건 1개 남았어요', '1 requirement left']);
	assert.deepEqual(said([met, unknown], 140, 'any'), ['추가전공을 정해야 해요', 'Program still undecided']);
	assert.deepEqual(said([met], 140, 'double'), ['복수전공이 필요해요', 'Double major needed']);
	assert.deepEqual(said([met, unknown]), ['확인할 요건이 1개 있어요', '1 requirement to check']);
	assert.deepEqual(said([met, met]), ['졸업요건을 다 채웠어요', 'All requirements met']);
});

test('only a plan with nothing left is complete, and only then the bar is full', () => {
	for (const open of [report([met], 137), report([met, short]), report([met, named]), report([met], 140, 'any'),
		report([met], 140, 'double'), report([met, unknown])]) {
		const { complete, value, caveat } = progressOf(open, ko);
		assert.equal(complete, false);
		assert.equal(caveat, undefined);
		assert.ok(value < 1);
	}
	// Questions that nobody can answer in the planner are named, but keep no plan open.
	const { complete, value, met: count, detail, caveat } = progressOf(report([met, noted]), ko);
	assert.deepEqual([complete, value, count], [true, 1, 2]);
	assert.equal(detail, '요건 2개를 다 채웠어요. 그중 1개와 평점, 영어 등은 따로 확인하세요');
	assert.equal(caveat, '요건 1개와 평점, 영어 등은 따로 확인하세요');
	assert.equal(progressOf(report([met]), en).detail, '140 credits, 1 requirement met. Check GPA, English etc. separately');
});

test('the bar moves with every credit and every requirement, and never back', () => {
	const values = [
		report([short, short, unknown], 69, 'any'), report([short, short, unknown], 138, 'any'), report([met, short, unknown], 138, 'any'),
		report([met, met, unknown], 138, 'any'), report([met, met, unknown], 138), report([met, met, met], 138)
	].map((each) => progressOf(each, ko).value);
	assert.deepEqual(values.map((value) => Math.round(value * 100)), [50, 84, 88, 92, 96, 100]);
});

test('the figures never say more than the headline', () => {
	const detail = (...parameters: Parameters<typeof report>) => progressOf(report(...parameters), ko).detail;
	assert.equal(detail([met, short, unknown], 100), '138학점 중 100학점을 들었고, 요건 3개 중 1개를 채웠어요');
	assert.equal(detail([met, short, unknown], 140, 'any'), '학점은 140학점으로 다 채웠고, 요건은 3개 중 1개를 채웠어요. 추가전공도 정해야 해요');
	assert.equal(detail([met, unknown, noted]), '학점은 140학점으로 다 채웠고, 나머지 요건도 다 채웠어요');
	assert.equal(progressOf(report([met, unknown, noted]), ko).headline.count, 2);
});

test('a program that the degree asks for is missing until the profile has it', () => {
	const missing = (profile: Partial<Profile>) => simulate({ ...defaultProfile, ...profile }, [], ko).missingProgram;
	assert.equal(missing({ path: 'undecided' }), 'any');
	assert.equal(missing({ path: 'undecided', year: 2015 }), undefined);
	assert.equal(missing({ path: 'minor' }), undefined);
	assert.equal(missing({ path: 'double', secondary: 'SSE' }), 'any');
	for (const major of ['MSB', 'AIF'] as const) {
		assert.equal(missing({ major, path: 'undecided' }), 'double');
		assert.equal(missing({ major, path: 'minor' }), 'double');
		assert.equal(missing({ major, path: 'double' }), undefined);
	}
});
