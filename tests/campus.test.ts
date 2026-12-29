import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { placesOf as placesIn, visits as visitsIn } from '../src/lib/campus/places.ts';
import { boxesOf, codeLabels, shapesOf, spreadLabels, type Box } from '../src/lib/campus/shapes.ts';
import {
	campusBox, centreOf, holdCampus, mapPoint, overlapArea, placeTags, reveal, toFrame, wholeCampus, zoomTo
} from '../src/lib/campus/view.ts';
import type { Lecture } from '../src/lib/core/types.ts';
import kaist from '../src/schools/kaist/index.ts';
import campus from '../src/schools/kaist/campus.ts';

const { buildings: BUILDINGS, names: NAMES, width: WIDTH, height: HEIGHT } = campus;
const SHAPES = shapesOf(BUILDINGS), BOXES = boxesOf(SHAPES), CODE_LABELS = codeLabels(BUILDINGS);
const placesOf = (where?: string | null) => placesIn(where, kaist, campus);
const visits = <T extends { where?: string | null }>(lectures: T[]) => visitsIn(lectures, kaist, campus);

const whole = campusBox(campus);
const desktop = { campus: whole, width: 605, height: 874, side: 14, top: 138, bottom: 80 };
const phone = { campus: whole, width: 390, height: 666, side: 10, top: 66, bottom: 136, spare: 40 };

test('reads the building and room from the catalog and from custom entries', () => {
	assert.deepEqual(placesOf('(E3-1) 정보전자공학동 (1501호)강의실-데이터'), [{ code: 'E3-1', room: '1501호' }]);
	assert.deepEqual(placesOf('(E11) Creative Learning B/D 304'), [{ code: 'E11', room: '304' }]);
	assert.deepEqual(placesOf('(E6-0) 중앙부 (1322호)강의실'), [{ code: 'E6', room: '1322호' }]);
	assert.deepEqual(placesOf('(E11) 창의학습관 터만홀'), [{ code: 'E11', room: '' }]);
	assert.deepEqual(placesOf('(W14) 롯데 × 카이스트 R&D 센터 202호'), [{ code: 'W14', room: '202호' }]);
	assert.deepEqual(placesOf('(W14) 롯데 × 카이스트 R&D 센터 (202호)이상엽 강의실'), [{ code: 'W14', room: '202호' }]);
	assert.deepEqual(placesOf('(W14) LOTTE × KAIST R&D Center '), [{ code: 'W14', room: '' }]);
	assert.deepEqual(placesOf('n1 102호'), [{ code: 'N1', room: '102호' }]);
	assert.deepEqual(placesOf('창의 311'), [{ code: 'E11', room: '311호' }]);
	assert.deepEqual(placesOf('(N7) 기계공학동 2424\n(N7) 기계공학동 1418\n(N7) 기계공학동 2424'), [
		{ code: 'N7', room: '2424' },
		{ code: 'N7', room: '1418' }
	]);
});

test('leaves out places that are not on the main campus', () => {
	for (const where of [null, undefined, '', ' ', '(501) 본원캠퍼스기타 비대면강의', '(0) 기타 ', '(L) Main Building Lecture Wing L301', '(Z02) 여의도캠퍼스', 'E3-1동 근처', 'E99 101']) {
		assert.deepEqual(placesOf(where), [], String(where));
	}
	assert.deepEqual(placesOf('(E11) 창의학습관 310\n(0) 기타 '), [{ code: 'E11', room: '310' }]);
});

test('collects the courses of each building once', () => {
	const a = { where: '(N7) 기계공학동 2424\n(N7) 기계공학동 1418' }, b = { where: '(N7) 기계공학동 1418\n(E11) 창의학습관 101' };
	const found = visits([a, b, { where: null }]);
	assert.deepEqual([...found.keys()], ['N7', 'E11']);
	assert.deepEqual(found.get('N7'), [{ lecture: a, room: '2424, 1418' }, { lecture: b, room: '1418' }]);
});

test('every campus building of every catalog is on the map', () => {
	const codes = new Set(BUILDINGS.map(({ code }) => code));
	const missing = new Set<string>();
	for (const locale of ['ko', 'en']) {
		for (const file of readdirSync(`static/${locale}`).filter((name) => name.startsWith('result_'))) {
			const { data } = JSON.parse(readFileSync(`static/${locale}/${file}`, 'utf8')) as { data: Lecture[] };
			for (const { where } of data) {
				for (const [, code] of (where ?? '').matchAll(/^\s*\(([ENW]\d+(?:-\d+)?)\)/gm)) {
					if (!codes.has(code.replace(/-0$/, ''))) missing.add(code);
				}
			}
		}
	}
	assert.deepEqual([...missing], []);
});

test('every place of the timetables added by hand is on the map', () => {
	for (const locale of ['ko', 'en']) {
		for (const file of readdirSync(`static/${locale}`).filter((name) => name.startsWith('add_'))) {
			const lectures: Lecture[] = JSON.parse(readFileSync(`static/${locale}/${file}`, 'utf8'));
			for (const { where } of lectures) if (where?.trim()) assert.ok(placesOf(where).length, `${file}: ${where}`);
		}
	}
});

test('buildings are drawn once, inside the map, and named ones exist', () => {
	const codes = BUILDINGS.flatMap(({ code }) => code ?? []);
	assert.equal(new Set(codes).size, codes.length);
	for (const code of Object.keys(NAMES)) assert.ok(BOXES.has(code), code);
	for (const { code, box, parts } of SHAPES) {
		assert.ok(box[0] >= 0 && box[1] >= 0 && box[2] <= WIDTH && box[3] <= HEIGHT, code);
		for (const { roof, walls } of parts) {
			assert.match(roof, /^M[^N]+Z$/);
			assert.ok(walls.some(Boolean));
		}
	}
});

test('labels do not touch once they are shown', () => {
	const labels = spreadLabels(CODE_LABELS, ({ text }) => !text.includes('-'));
	assert.equal(new Set(labels.map(({ text }) => text)).size, labels.length);
	for (const zoom of [0.198, 0.29, 0.54, 1, 1.5]) {
		const boxes = labels.filter((label) => label.zoom <= zoom).map(({ x, y, width, height }): Box =>
			[x * zoom - width / 2, y * zoom - height / 2, x * zoom + width / 2, y * zoom + height / 2]);
		boxes.forEach((box, i) => boxes.slice(i + 1).forEach((other) => assert.ok(overlapArea(box, other) < 0.001)));
	}
});

test('the whole campus is in view at rest', () => {
	for (const frame of [desktop, phone, { ...phone, width: 320, height: 420 }, { ...desktop, width: 900 }]) {
		const view = wholeCampus(frame);
		for (const box of BOXES.values()) {
			const [left, top, right, bottom] = toFrame(view, box);
			assert.ok(left >= frame.side && right <= frame.width - frame.side && top >= frame.top && bottom <= frame.height - frame.bottom);
		}
	}
});

test('zooming keeps the point under the pointer and returns to the whole campus', () => {
	const rest = wholeCampus(desktop), at = centreOf(desktop);
	const target = mapPoint(rest, at);
	const near = zoomTo(rest.zoom * 2, target, at, desktop)!;
	const [x, y] = mapPoint(near, at);
	assert.ok(Math.hypot(x - target[0], y - target[1]) < 0.001);
	assert.equal(zoomTo(rest.zoom, target, at, desktop), null);
	assert.equal(zoomTo(9, target, at, desktop)!.zoom, 1.5);
});

test('the campus cannot be dragged out of the frame', () => {
	const near = { ...wholeCampus(desktop), zoom: 1 };
	const far = holdCampus({ ...near, x: 9999, y: -9999 }, desktop);
	assert.deepEqual(holdCampus(far, desktop), far);
	assert.ok(far.x < 100 && far.y > -2448);
	const box = BOXES.get('W1-3')!;
	const [left, top, right, bottom] = toFrame(reveal(far, box, desktop), box);
	assert.ok(left >= 50 - 0.001 && right <= 555.001 && top >= desktop.top - 0.001 && bottom <= desktop.height - desktop.bottom + 0.001);
});

test('tags stay in the frame and off each other', () => {
	const view = wholeCampus(desktop);
	const buildings = ['E3-1', 'E3-5', 'N1', 'W1-3', 'E11', 'N4'].map((code) => toFrame(view, BOXES.get(code)!));
	const boxes = placeTags(buildings.map((building) => ({ building, width: 170, height: 34 })), buildings, desktop);
	boxes.forEach((box, i) => {
		assert.ok(box[0] >= 12 && box[2] <= desktop.width - 12 && box[1] >= desktop.top - 8 && box[3] <= desktop.height - desktop.bottom);
		boxes.slice(i + 1).forEach((other) => assert.equal(overlapArea(box, other), 0));
	});
	const taken = boxes[0];
	const moved = placeTags(buildings.map((building) => ({ building, width: 170, height: 34 })), buildings, desktop, [taken]);
	assert.equal(moved.length, buildings.length);
	for (const box of moved) assert.equal(overlapArea(box, taken), 0);
});

test('tags do not cover each other on a phone, wherever six buildings are lit', () => {
	const zoomButtons: Box = [phone.width - 58, phone.height - phone.bottom - 100, phone.width - 12, phone.height - phone.bottom];
	const codes = [...BOXES.keys()];
	let nudged = 0;
	for (let i = 0; i < 400; i++) {
		// Also those next to each other, which are close in the list.
		const picked = Array.from({ length: 6 }, (_, k) => codes[(i * 7 + k * (1 + (i % 9))) % codes.length]);
		for (const zoom of [1, 1.6]) {
			const whole = wholeCampus(phone);
			const view = zoom === 1 ? whole : zoomTo(whole.zoom * zoom, [WIDTH / 2, HEIGHT / 2], centreOf(phone), phone)!;
			const lit = [...new Set(picked)].map((code) => toFrame(view, BOXES.get(code)!));
			const boxes = placeTags(lit.map((building, k) => ({ building, width: 130 + ((i * 31 + k * 47) % 130), height: 34 })), lit, phone, [zoomButtons]);
			for (const [k, box] of boxes.entries()) {
				assert.ok(box[0] >= 12 && box[2] <= phone.width - 12 && box[1] >= phone.top - 8 && box[3] <= phone.height - phone.bottom + phone.spare, 'in the frame');
				for (const other of [zoomButtons, ...boxes.slice(k + 1)]) assert.equal(overlapArea(box, other), 0, picked.join());
				if (Math.abs(box[1] - (lit[k][1] - 42)) > 1) nudged++;
			}
		}
	}
	assert.ok(nudged > 100, 'some of them have to move');
});
