import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { placesOf } from '../src/lib/campus/places.ts';
import { boundsOf } from '../src/lib/campus/shapes.ts';
import type { Catalog } from '../src/lib/core/types.ts';
import campus from '../src/schools/yonsei/campus.ts';
import { BUILDINGS, building, buildingName, englishPlace, fullPlace, shortPlace } from '../src/schools/yonsei/places.ts';

test('Yonsei classroom codes and bilingual labels select the same unique campus outlines', () => {
	const { buildings, names, width, height } = campus;
	assert.deepEqual(buildings.flatMap(({ code }) => code ? [code] : []).sort(), Object.keys(BUILDINGS).sort());
	for (const code of Object.keys(BUILDINGS)) {
		assert.deepEqual(names[code], [buildingName(code, 'ko'), buildingName(code, 'en')]);
		for (const text of [code, ...names[code]!]) assert.equal(building(text)?.code, code, text);
	}
	const [left, top, right, bottom] = boundsOf(buildings.flatMap(({ parts }) => parts));
	assert.ok(left >= 0 && top >= 0 && right <= width && bottom <= height);
	const hall = (code: string) => buildings.find((entry) => entry.code === code)!.parts;
	assert.ok(boundsOf(hall('새천'))[2] < boundsOf(hall('I자B'))[0]);
	for (const pitch of ['운동장', '야구장', '테니스장', 'I운동장', 'I테니스장']) assert.equal(hall(pitch)[0].height, 0);
});

test('Yonsei room suffixes survive portal abbreviations, English labels and timetable shortening', () => {
	for (const [label, code, room] of [
		['과B131', '과', 'B131'], ['(과SB202)', '과S', 'B202'], ['공A640', '공A', '640'],
		['EngHB043', '공B', '043'], ['백S402', '백', 'S402'], ['BYH N208-1', '백', 'N208-1'],
		['의대B102호강의실', '의대', 'B102'], ['의대 종합관 337호', '의대종합', '337'],
		['I자B507', 'I자B', '507'], ['|진B202-1', 'I진B', '202-1'], ['IVHD115', 'I진D', '115'],
		['IBC207', 'I제', '207'],
		['공학원170E', '공학원', '170E'], ['KLI-610호', 'KLI', '610']
	]) {
		for (const text of [label, englishPlace(label)]) {
			for (const value of [text, fullPlace(text), shortPlace(fullPlace(text))]) {
				assert.deepEqual(building(value), { code, room }, value);
			}
		}
	}
	assert.equal(fullPlace('I진A201'), '진리관 A 201');
	assert.equal(shortPlace('Libertas Hall A 401'), 'ILHA401');
});

test('named venues stay in the host building, with no spurious locations for online or unknown classes', () => {
	const lines = ['원101', '윤주용홀', '스포츠(다목적실2)', 'I크대예배실', '무용실(체401)', '테니스장(하드코트)_',
		'동영상콘텐츠', '동영상(중복수강불가)', '실시간온라인', 'T.B.A.', '제1강의실', '야외실습', '원격수업'];
	for (const source of [lines, lines.map(englishPlace)]) {
		const places = placesOf(source.join('\n'), { building, fullPlace }, campus);
		assert.deepEqual(places.map(({ code }) => code), ['루', '음(B)', '스포츠', 'I크', '체', '테니스장']);
		assert.ok(places.every(({ room }) => room));
	}
	assert.equal(building('원101')?.room, '원일한홀 101');
	assert.equal(building('무용실(체401)')?.room, '401');
});

test('Yonsei 2026 catalog locations resolve to the same campus in both languages', () => {
	const seen = new Set<string>();
	for (const term of ['2026_1', '2026_2', '2026_3', '2026_4']) {
		const read = (lang: string): Catalog => JSON.parse(readFileSync('static/yonsei/' + lang + '/result_' + term + '.json', 'utf8'));
		const ko = read('ko'), en = read('en');
		for (const [i, { where }] of ko.data.entries()) {
			if (!where || seen.has(where)) continue;
			seen.add(where);
			const codes = (text?: string | null) => placesOf(text, { building, fullPlace }, campus).map(({ code }) => code);
			assert.deepEqual(codes(en.data[i].where), codes(where), where);
			for (const line of where.split('\n')) {
				if (!codes(line).length) assert.match(line, /^(?:동영상콘텐츠|동영상\(중복수강불가\)|실시간온라인|T\.B\.A\.|골프장|볼링장)$/);
			}
		}
	}
});
