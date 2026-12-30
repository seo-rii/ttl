import assert from 'node:assert/strict';
import test from 'node:test';
import { drawCampus, type Survey } from '../scripts/campus.ts';

const LAT = 37, LON = 127;
/** Metres east and north of the south-west corner, as the map has them. */
const node = (x: number, y: number) => ({ lat: LAT + y / 110_950, lon: LON + x / (111_320 * Math.cos((LAT * Math.PI) / 180)) });
const box = (id: number, tags: Record<string, string>, [x, y, w, h]: number[]) => ({
	type: 'way', id, tags, geometry: [node(x, y), node(x + w, y), node(x + w, y + h), node(x, y + h), node(x, y)]
});
const building = (code: string, x: number, y: number, ko = '') => ({ code, ko, en: '', ...node(x, y) });

const survey: Survey = {
	bbox: [LAT, LON, node(0, 1000).lat, node(1000, 0).lon],
	area: ['way/1'],
	buildings: [
		building('1', 120, 110), building('2', 330, 110, '도서관'), building('2-1', 125, 115), building('3', 600, 600),
		building('4', 700, 700), building('5', 450, 455)
	],
	blocks: { 4: [30, 20] },
	landmarks: [{ name: ['정문', 'Main Gate'], kind: 'gate', ...node(500, 0) }]
};
const elements = [
	box(1, { amenity: 'university' }, [0, 0, 1000, 1000]),
	box(2, { building: 'yes', 'building:levels': '6' }, [100, 100, 40, 20]),
	box(3, { building: 'yes' }, [300, 100, 20, 20]),
	box(4, { building: 'yes', name: '도서관' }, [340, 100, 20, 20]),
	box(5, { building: 'yes', name: '5동' }, [500, 450, 40, 20]),
	box(6, { building: 'yes' }, [2000, 100, 40, 40]),
	box(7, { natural: 'wood' }, [200, 300, 300, 400]),
	box(8, { leisure: 'pitch', sport: 'tennis' }, [30, 600, 40, 60]),
	{ type: 'way', id: 9, tags: { highway: 'service' }, geometry: [node(50, 50), node(500, 50), node(900, 60)] },
	{ type: 'way', id: 10, tags: { highway: 'service' }, geometry: [node(900, 60), node(1500, 60)] }
];
const { campus, report } = drawCampus(survey, elements);
const left = (code: string) => Math.min(...campus.buildings.find((other) => other.code === code)!.parts[0].roof.split(' ').map((pair) => Number(pair.split(',')[0])));

test('finds the outline of a building by its place, its name and its number', () => {
	assert.deepEqual(campus.buildings.flatMap(({ code }) => code ?? []).sort(), ['1', '2', '4', '5']);
	// Nearer to another outline, but this one has its name.
	assert.ok(Math.abs(left('2') - 24 - 4 * (left('1') - 24)) < 8, 'at 340 m, not at 300 m');
	// The number in the name counts from farther away.
	assert.ok(left('5') > left('2'));
	assert.deepEqual(campus.within, { '2-1': '1' });
	assert.match(report.join('\n'), /^3 .*no outline$/m);
});

test('draws what is on the campus, back to front', () => {
	assert.equal(campus.width, 1900);
	assert.equal(campus.buildings.length, 5, 'one of them without a code, and none far away');
	assert.equal(campus.buildings[0].code, '4', 'the northernmost');
	assert.ok(campus.buildings.find(({ code }) => code === '1')!.parts[0].height > campus.buildings.find(({ code }) => code === '4')!.parts[0].height * 0.9);
	const { ground } = campus;
	assert.deepEqual([ground.woods?.length, ground.courts?.length, ground.water, ground.tracks], [1, 1, undefined, undefined]);
	assert.equal(ground.roads?.length, 1, 'two ways joined');
	assert.ok(ground.roads![0].path.split(' ').every((pair) => Number(pair.split(',')[0]) <= 1900));
	assert.ok(ground.trees!.split(' ').length > 50);
	assert.equal(campus.attribution?.text, '© OpenStreetMap');
});

test('a class on a sports field highlights the pitch without giving it walls', () => {
	const pitch = { ...building('T', 45, 620), pitch: 'way/8' };
	const { campus } = drawCampus({ ...survey, buildings: [...survey.buildings, pitch] }, elements);
	const court = campus.buildings.find(({ code }) => code === 'T');
	assert.deepEqual(court?.parts, [{ height: 0, roof: campus.ground.courts![0] }]);
	assert.throws(() => drawCampus({ ...survey, buildings: [pitch] }, elements.slice(0, 7)), /No pitch/);
});
