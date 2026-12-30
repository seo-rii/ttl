/**
 * Draws a campus from OpenStreetMap: `node scripts/campus.ts <school> [overpass.json]` reads
 * `src/schools/<school>/campus.json` and writes `src/schools/<school>/campus.ts`. The map data is
 * downloaded from the Overpass API and kept in the file named, or read from that if it exists.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Building, Campus, Ground, Landmark } from '../src/lib/campus/drawing.ts';

type Point = [x: number, y: number];

/** What `campus.json` says about a campus. */
export interface Survey {
	/** The part of the map to download: south, west, north, east. */
	bbox: [number, number, number, number];
	/** Outline of the campus: ids such as "way/123" or "relation/123", or [lat, lon] corners. The buildings' surroundings without it. */
	area?: string[] | [number, number][];
	/** How much around the buildings is drawn, in metres. The outline ends there. */
	margin?: number;
	/** The buildings with a code of their own, and where each is. */
	buildings: {
		code: string; ko: string; en: string; lat: number; lon: number; levels?: number;
		/** For classes on a sports field, the id of the pitch to highlight on the ground. */
		pitch?: string;
	}[];
	/** Buildings to be drawn as a plain block, in metres, as the map has no outline of them. */
	blocks?: Record<string, [width: number, depth: number]>;
	/** Outlines to leave out, by id. */
	without?: string[];
	landmarks?: (Omit<Landmark, 'x' | 'y'> & { lat: number; lon: number })[];
}

interface Node { lat: number; lon: number }
interface Element {
	type: string;
	id: number;
	tags?: Record<string, string>;
	geometry?: Node[];
	members?: { type: string; role: string; geometry?: Node[] }[];
}

const WIDTH = 1900;
/** The campus is seen at an angle from the south. */
const TILT = 0.76;
const PADDING = 24;
const NEAR = 25;
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const ROADS: Record<string, number> = {
	motorway: 14, trunk: 14, primary: 14, secondary: 13, tertiary: 12, unclassified: 9, residential: 8, living_street: 7, service: 6, pedestrian: 6
};

async function download([south, west, north, east]: Survey['bbox']): Promise<string> {
	const kinds = ['building', 'highway', 'natural', 'landuse', 'leisure', 'water', 'amenity~"^(parking|university)$"'];
	const query = `[out:json][timeout:90][bbox:${south},${west},${north},${east}];(${kinds.map((kind) => {
		const [key, value] = kind.split('~');
		const filter = value ? `["${key}"~${value}]` : `["${key}"]`;
		return `way${filter};${key === 'highway' ? '' : `rel${filter};`}`;
	}).join('')});out geom;`;
	for (let attempt = 0; attempt < 10; attempt++) {
		const url = ENDPOINTS[attempt % ENDPOINTS.length];
		try {
			const response = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'user-agent': 'campus-map-script' } });
			const text = await response.text();
			if (response.ok && text.includes('"elements"')) return text;
			console.warn(`${url}: HTTP ${response.status}`);
		} catch (error) {
			console.warn(`${url}: ${error}`);
		}
		await new Promise((resolve) => setTimeout(resolve, 20_000));
	}
	throw new Error('No answer from the Overpass API');
}

const closed = (points: Point[]) => (points.length > 1 && same(points[0], points.at(-1)!) ? points.slice(0, -1) : points);
const same = (a: Point, b: Point) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
const signedArea = (points: Point[]) =>
	points.reduce((sum, [x, y], i) => sum + x * points[(i + 1) % points.length][1] - points[(i + 1) % points.length][0] * y, 0) / 2;
const areaOf = (points: Point[]) => Math.abs(signedArea(points));
const middleOf = (points: Point[]): Point => {
	const area = signedArea(points);
	if (Math.abs(area) < 1) return points[0];
	const sum = [0, 1].map((axis) => points.reduce((total, [x, y], i) => {
		const [nextX, nextY] = points[(i + 1) % points.length];
		return total + ([x, y][axis] + [nextX, nextY][axis]) * (x * nextY - nextX * y);
	}, 0));
	return [sum[0] / (6 * area), sum[1] / (6 * area)];
};

function inside([x, y]: Point, polygon: Point[]): boolean {
	let within = false;
	polygon.forEach(([ax, ay], i) => {
		const [bx, by] = polygon[(i + 1) % polygon.length];
		if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) within = !within;
	});
	return within;
}

function distance([x, y]: Point, [ax, ay]: Point, [bx, by]: Point): number {
	const [dx, dy] = [bx - ax, by - ay];
	const t = dx || dy ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))) : 0;
	return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}

const distanceTo = (point: Point, polygon: Point[]) =>
	inside(point, polygon) ? 0 : Math.min(...polygon.map((from, i) => distance(point, from, polygon[(i + 1) % polygon.length])));

/** Douglas-Peucker: leaves out points that are nearer than `tolerance` to the line without them. */
function simplifyLine(points: Point[], tolerance: number): Point[] {
	if (points.length < 3) return points;
	let far = 0, at = 0;
	for (let i = 1; i < points.length - 1; i++) {
		const off = distance(points[i], points[0], points.at(-1)!);
		if (off > far) [far, at] = [off, i];
	}
	if (far <= tolerance) return [points[0], points.at(-1)!];
	return [...simplifyLine(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplifyLine(points.slice(at), tolerance)];
}

function simplify(points: Point[], tolerance: number): Point[] {
	if (points.length < 5) return points;
	const far = points.reduce((best, point, i) => (Math.hypot(point[0] - points[0][0], point[1] - points[0][1])
		> Math.hypot(points[best][0] - points[0][0], points[best][1] - points[0][1]) ? i : best), 0);
	const outline = [...simplifyLine(points.slice(0, far + 1), tolerance).slice(0, -1), ...simplifyLine([...points.slice(far), points[0]], tolerance).slice(0, -1)];
	return outline.length < 3 ? points : outline;
}

/** The part of a polygon in a box (Sutherland-Hodgman). */
function clip(points: Point[], [left, top, right, bottom]: number[]): Point[] {
	const sides: [axis: 0 | 1, at: number, sign: 1 | -1][] = [[0, left, 1], [0, right, -1], [1, top, 1], [1, bottom, -1]];
	return sides.reduce<Point[]>((polygon, [axis, at, sign]) => polygon.flatMap((to, i) => {
		const from = polygon.at(i - 1)!;
		const [wasIn, isIn] = [(from[axis] - at) * sign >= 0, (to[axis] - at) * sign >= 0];
		const t = (at - from[axis]) / (to[axis] - from[axis]);
		const cut: Point[] = wasIn === isIn ? [] : [[from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]];
		return isIn ? [...cut, to] : cut;
	}), points);
}

/** Puts lines that share an end together, as long as they go on in much the same direction. */
function join(lines: Point[][]): Point[][] {
	const open = lines.map((line) => [...line]);
	for (let merged = true; merged;) {
		merged = false;
		for (let i = 0; i < open.length && !merged; i++) {
			for (let j = 0; j < open.length && !merged; j++) {
				if (i === j) continue;
				for (const other of [open[j], [...open[j]].reverse()]) {
					const line = open[i];
					if (!same(line.at(-1)!, other[0])) continue;
					const [a, b, c] = [line.at(-2)!, line.at(-1)!, other[1]];
					const turn = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
					if (Math.cos(turn) < 0.35) continue;
					open[i] = [...line, ...other.slice(1)];
					open.splice(j, 1);
					merged = true;
					break;
				}
			}
		}
	}
	return open;
}

/** Rings of a way or a multipolygon, whose outer ones may be cut into several ways. */
function rings(element: Element, role: 'outer' | 'inner', project: (node: Node) => Point): Point[][] {
	if (element.type === 'way') return role === 'outer' && element.geometry ? [closed(element.geometry.map(project))] : [];
	const parts = (element.members ?? [])
		.filter((member) => member.type === 'way' && member.geometry && (member.role || 'outer') === role)
		.map((member) => member.geometry!.map(project));
	const done: Point[][] = [];
	while (parts.length) {
		let ring = parts.shift()!;
		while (!same(ring[0], ring.at(-1)!)) {
			const next = parts.findIndex((part) => same(part[0], ring.at(-1)!) || same(part.at(-1)!, ring.at(-1)!));
			if (next < 0) break;
			const [part] = parts.splice(next, 1);
			ring = [...ring, ...(same(part[0], ring.at(-1)!) ? part : part.reverse()).slice(1)];
		}
		done.push(closed(ring));
	}
	return done.filter((ring) => ring.length > 2);
}

/** An outline that goes around a hole too, there and back at the narrowest place. */
function cutOut(ring: Point[], hole: Point[]): Point[] {
	let best = [0, 0, Infinity];
	ring.forEach((a, i) => hole.forEach((b, j) => {
		const gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
		if (gap < best[2]) best = [i, j, gap];
	}));
	const [i, j] = best;
	const inner = signedArea(ring) * signedArea(hole) > 0 ? [...hole].reverse() : hole;
	const from = inner === hole ? j : hole.length - 1 - j;
	return [...ring.slice(0, i + 1), ...inner.slice(from), ...inner.slice(0, from + 1), ...ring.slice(i)];
}

const plain = (name: string) => name.normalize('NFKC').toLowerCase().replace(/\(.*?\)|\[.*?\]|서울대학교|\s|[·.,-]/g, '');

/** How alike two names are, from 0 to 1: the share of letter pairs that both have. */
function likeness(a: string, b: string): number {
	const pairs = (text: string) => new Set(Array.from({ length: Math.max(0, text.length - 1) }, (_, i) => text.slice(i, i + 2)));
	const [x, y] = [pairs(plain(a)), pairs(plain(b))];
	if (!x.size || !y.size) return 0;
	return (2 * [...x].filter((pair) => y.has(pair)).length) / (x.size + y.size);
}

/** The same numbers every time, from 0 to 1. */
function randomFrom(seed: number) {
	return () => {
		seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
		return seed / 2_147_483_648;
	};
}

const levelsOf = (tags: Record<string, string>) => {
	const levels = Number(tags['building:levels'] ?? tags.level);
	if (levels >= 1 && levels < 60) return levels;
	const metres = parseFloat(tags.height ?? '');
	return metres > 2 ? metres / 3.6 : undefined;
};

const text = (points: Point[]) => points.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).filter((pair, i, all) => pair !== all[i - 1]).join(' ');

export function drawCampus(survey: Survey, elements: Element[]): { campus: Campus; report: string[] } {
	const report: string[] = [];
	const [south, west, north, east] = survey.bbox;
	const metres = [111_320 * Math.cos((((south + north) / 2) * Math.PI) / 180), 110_950];
	const flat = ({ lat, lon }: Node): Point => [(lon - west) * metres[0], (north - lat) * metres[1]];
	const idOf = ({ type, id }: Element) => `${type}/${id}`;
	const tagged = (test: (tags: Record<string, string>) => unknown) => elements.filter(({ tags }) => tags && test(tags));

	// Which outline is which building, in metres on the flat map.
	const outlines = tagged((tags) => tags.building && tags.building !== 'no' && tags.location !== 'underground')
		.filter((element) => !survey.without?.includes(idOf(element)))
		.flatMap((element) => rings(element, 'outer', flat).map((ring) => {
			const tags = element.tags!;
			const hole = rings(element, 'inner', flat).filter((inner) => inside(inner[0], ring)).sort((a, b) => areaOf(b) - areaOf(a))[0];
			return { id: idOf(element), ring, hole, tags, names: [tags['name:ko'], tags.name, tags['name:en']].filter(Boolean), code: undefined as string | undefined, levels: levelsOf(tags) };
		}))
		.filter(({ ring }) => ring.length > 2 && areaOf(ring) > 30);
	const numbered = (names: string[]) => names.map((name) => /(?:^|[^\d-])(\d{1,3}(?:-\d+)?)\s*동/.exec(name)?.[1]).find(Boolean);
	const pairs = survey.buildings.filter(({ pitch }) => !pitch).flatMap((building) => outlines.map((outline) => {
		const off = distanceTo(flat(building), outline.ring);
		const number = outline.tags.ref ?? numbered(outline.names);
		const alike = Math.max(0, ...outline.names.map((name) => Math.max(likeness(name, building.ko), likeness(name, building.en))));
		const cost = number === building.code ? off / 8 - 40 : number && survey.buildings.some(({ code }) => code === number) ? Infinity : off - alike * 14;
		return { building, outline, off, alike, cost };
	})).filter(({ off, cost, building, outline }) => cost < Infinity && off <= ((outline.tags.ref ?? numbered(outline.names)) === building.code ? 120 : NEAR));
	const placed = new Set<string>();
	const within: Record<string, string> = {};
	for (const { building, outline, off, alike } of pairs.sort((a, b) => a.cost - b.cost)) {
		if (outline.code || placed.has(building.code)) continue;
		outline.code = building.code;
		outline.levels = building.levels ?? outline.levels;
		placed.add(building.code);
		if (off > 5 && alike < 0.5) report.push(`${building.code} ${building.ko}: ${off.toFixed(0)} m from "${outline.names[0] ?? ''}" ${outline.id}`);
	}
	for (const building of survey.buildings) {
		if (placed.has(building.code)) continue;
		if (building.pitch) {
			const field = elements.find((element) => idOf(element) === building.pitch && element.tags?.leisure === 'pitch');
			const ring = field && rings(field, 'outer', flat).find((outline) => inside(flat(building), outline));
			if (!ring) throw new Error(`No pitch ${building.pitch} at ${building.ko}`);
			outlines.push({ id: building.pitch, ring, hole: undefined!, tags: field!.tags!, names: [], code: building.code, levels: 0 });
			continue;
		}
		const size = survey.blocks?.[building.code];
		if (!size) {
			const [x, y] = flat(building);
			const shared = outlines.find(({ ring, code }) => code && inside([x, y], ring));
			if (shared) within[building.code] = shared.code!;
			report.push(`${building.code} ${building.ko}: no outline${shared ? `, within ${shared.code}` : ''}`);
			continue;
		}
		const [x, y] = flat(building), [w, h] = size.map((side) => side / 2);
		outlines.push({
			id: '', ring: [[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]], hole: undefined!, tags: {}, names: [], code: building.code, levels: building.levels
		});
	}

	// What is drawn: the campus as far as `margin` around its buildings.
	const known = outlines.filter(({ code }) => code).flatMap(({ ring }) => ring);
	const margin = survey.margin ?? 80;
	const frame = [
		Math.min(...known.map(([x]) => x)) - margin, Math.min(...known.map(([, y]) => y)) - margin,
		Math.max(...known.map(([x]) => x)) + margin, Math.max(...known.map(([, y]) => y)) + margin
	];
	const corners: Point[] = [[frame[0], frame[1]], [frame[2], frame[1]], [frame[2], frame[3]], [frame[0], frame[3]]];
	const area = (survey.area ?? []) as (string | [number, number])[];
	const areas = area.length && typeof area[0] !== 'string'
		? [(area as [number, number][]).map(([lat, lon]) => flat({ lat, lon }))]
		: elements.filter((element) => area.includes(idOf(element))).flatMap((element) => rings(element, 'outer', flat));
	const land = areas.length ? areas.map((ring) => clip(ring, frame)).filter((ring) => ring.length > 2 && areaOf(ring) > 2000) : [corners];
	// A building outside the campus gets a piece of ground.
	for (const { code, ring } of outlines) {
		const [x, y] = middleOf(ring);
		if (!code || land.some((shore) => inside([x, y], shore))) continue;
		const [left, right] = [Math.min(...ring.map(([at]) => at)) - 12, Math.max(...ring.map(([at]) => at)) + 12];
		const [top, bottom] = [Math.min(...ring.map(([, at]) => at)) - 12, Math.max(...ring.map(([, at]) => at)) + 12];
		land.push([[left, top], [right, top], [right, bottom], [left, bottom]]);
	}

	const xs = land.flat().map(([x]) => x), ys = land.flat().map(([, y]) => y);
	const scale = (WIDTH - 2 * PADDING) / (Math.max(...xs) - Math.min(...xs));
	const HEADROOM = 46;
	const draw = ([x, y]: Point): Point => [PADDING + (x - Math.min(...xs)) * scale, PADDING + HEADROOM + (y - Math.min(...ys)) * scale * TILT];
	const ground = (ring: Point[]) => clip(ring.map(draw), [-20, -20, WIDTH + 20, 9999]);
	const landDrawn = land.map((shore) => simplify(shore.map(draw), 4));
	const height = Math.ceil(Math.max(...landDrawn.flat().map(([, y]) => y)) + PADDING);
	const onLand = (point: Point) => landDrawn.some((shore) => inside(point, shore));
	const reaches = (ring: Point[]) => ring.some(onLand) || onLand(middleOf(ring));

	const buildings = outlines
		.filter(({ code, ring }) => code || (onLand(draw(middleOf(ring))) && areaOf(ring) > 70))
		.map(({ code, ring, hole, levels, tags }) => {
			const storeys = levels ?? (tags.building === 'roof' || areaOf(ring) < 250 ? 1.5 : 4);
			const wall = storeys === 0 ? 0 : Math.round(Math.min(48, 8 + storeys * 5) * Math.min(1.25, Math.max(0.75, scale)));
			// The outline is that of the ground, and the roof is above it.
			const lift = (points: Point[], tolerance: number) => text(simplify(points.map(draw), tolerance).map(([x, y]) => [x, y - wall]));
			const base = ring.map(draw);
			const building: Building = { code, parts: [{ height: wall, roof: lift(ring, 1.6), ...(hole && areaOf(hole) > 60 && { hole: lift(hole, 2) }) }] };
			return { building, front: (Math.max(...base.map(([, y]) => y)) + middleOf(base)[1]) / 2, base };
		})
		.sort((a, b) => a.front - b.front);

	const shapes = (test: (tags: Record<string, string>) => unknown, tolerance: number, least = 60) =>
		tagged((tags) => !tags.building && test(tags)).flatMap((element) => {
			const drawn = (role: 'outer' | 'inner') => rings(element, role, flat).map(ground).filter((ring) => ring.length > 2 && areaOf(ring) > least);
			const holes = drawn('inner');
			return drawn('outer').filter(reaches).map((ring) => holes.filter((hole) => inside(middleOf(hole), ring) || inside(hole[0], ring))
				.reduce((outline, hole) => cutOut(outline, simplify(hole, tolerance)), simplify(ring, tolerance)));
		});

	const roads = new Map<number, Point[][]>();
	for (const { tags, geometry } of tagged(({ highway, service, tunnel, area: square }) =>
		highway in ROADS && !square && tunnel !== 'yes' && service !== 'parking_aisle' && service !== 'drive-through')) {
		if (!geometry) continue;
		const line = geometry.map(flat).map(draw);
		// Only what is on the campus, to within a few metres.
		let run: Point[] = [];
		const runs: Point[][] = [];
		line.forEach((to, i) => {
			const from = line[i - 1] ?? to;
			const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 12));
			for (let step = i ? 1 : steps; step <= steps; step++) {
				const point: Point = [from[0] + ((to[0] - from[0]) * step) / steps, from[1] + ((to[1] - from[1]) * step) / steps];
				if (landDrawn.some((shore) => distanceTo(point, shore) < 6)) run.push(point);
				else if (run.length) [runs[runs.length], run] = [run, []];
			}
		});
		if (run.length) runs.push(run);
		const width = ROADS[tags!.highway];
		roads.set(width, [...(roads.get(width) ?? []), ...runs.filter((points) => points.length > 1)]);
	}
	const lengthOf = (line: Point[]) => line.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - line[i][0], y - line[i][1]), 0);
	const drawnRoads = [...roads].sort(([a], [b]) => a - b)
		.flatMap(([width, lines]) => join(lines).filter((line) => lengthOf(line) > 28).map((line) => ({ width, line: simplifyLine(line, 1.8) })));

	const woods = shapes((tags) => tags.natural === 'wood' || tags.natural === 'scrub' || tags.landuse === 'forest', 4, 300);
	const water = shapes((tags) => tags.natural === 'water' || tags.landuse === 'reservoir', 1.5, 50);
	const pitches = tagged((tags) => tags.leisure === 'pitch' && !tags.building);
	// Without a sport, a large one is taken for a sports field.
	const large = new Set(pitches.filter((pitch) => rings(pitch, 'outer', flat).some((ring) => areaOf(ring) > 4000)).map(({ tags }) => tags));
	const field = (tags: Record<string, string>) => (tags.sport ? /soccer|baseball|football|rugby|multi/.test(tags.sport) : large.has(tags));
	const lawns = shapes((tags) => /^(grass|meadow|recreation_ground|village_green)$/.test(tags.landuse ?? '') || tags.natural === 'grassland' || tags.leisure === 'garden' || tags.leisure === 'park', 3, 250);
	const fields = pitches.length ? shapes((tags) => tags.leisure === 'pitch' && field(tags), 2, 150) : [];
	const courts = shapes((tags) => tags.leisure === 'pitch' && !field(tags), 2, 100);
	const tracks = shapes((tags) => tags.leisure === 'track', 2, 800);
	const parking = shapes((tags) => tags.amenity === 'parking' && !/underground|multi-storey|street_side|lane/.test(tags.parking ?? ''), 2, 200);

	// Trees in the woods, clear of everything that is drawn over them.
	const random = randomFrom(7);
	const trees: [number, number, number][] = [];
	const solid = [...buildings.map(({ base }) => base), ...parking, ...fields, ...courts, ...tracks, ...water];
	for (let i = 0; i < 24_000 && trees.length < 520; i++) {
		const point: Point = [random() * WIDTH, random() * height];
		const radius = Math.round((4.5 + random() * 3.5) * 2) / 2;
		if (!woods.some((wood) => inside(point, wood)) || !onLand(point)) continue;
		if (trees.some(([x, y]) => Math.hypot(x - point[0], y - point[1]) < 15)) continue;
		if (solid.some((shape) => distanceTo(point, shape) < 9)) continue;
		if (drawnRoads.some(({ width, line }) => line.slice(1).some((to, j) => distance(point, line[j], to) < width / 2 + radius + 2))) continue;
		trees.push([Math.round(point[0]), Math.round(point[1]), radius]);
	}
	trees.sort((a, b) => a[1] - b[1]);

	const list = (all: Point[][]) => (all.length ? all.map(text) : undefined);
	const drawn: Ground = {
		traced: true,
		land: landDrawn.map(text),
		woods: list(woods),
		trees: trees.length ? trees.map((tree) => tree.join(',')).join(' ') : undefined,
		parking: list(parking),
		grass: list([...lawns, ...fields]),
		courts: list(courts),
		tracks: list(tracks),
		water: list(water),
		roads: drawnRoads.map(({ width, line }) => ({ width, path: text(line) }))
	};
	const coded = new Set(buildings.map(({ building }) => building.code));
	return {
		campus: {
			width: WIDTH,
			height,
			buildings: buildings.map(({ building }) => building),
			names: Object.fromEntries(survey.buildings.filter(({ code }) => coded.has(code)).map(({ code, ko, en }) => [code, [ko, en || ko] as const])),
			...(Object.keys(within).length && { within }),
			ground: drawn,
			landmarks: (survey.landmarks ?? []).map(({ lat, lon, ...landmark }) => {
				const [x, y] = draw(flat({ lat, lon })).map(Math.round);
				return { ...landmark, x, y };
			}),
			attribution: { text: '© OpenStreetMap', href: 'https://www.openstreetmap.org/copyright' }
		},
		report
	};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [school, saved] = process.argv.slice(2);
	if (!school) throw new Error('node scripts/campus.ts <school> [overpass.json]');
	const folder = `src/schools/${school}`;
	const survey: Survey = JSON.parse(readFileSync(`${folder}/campus.json`, 'utf8'));
	let data = saved && existsSync(saved) ? readFileSync(saved, 'utf8') : undefined;
	if (!data) {
		data = await download(survey.bbox);
		if (saved) writeFileSync(saved, data);
	}
	const { campus, report } = drawCampus(survey, JSON.parse(data).elements);
	const { buildings, names, within, ground, ...rest } = campus;
	const line = (value: unknown) => JSON.stringify(value);
	const lines = (values: unknown[], indent = '\t\t') => values.map((value) => `${indent}${line(value)}`).join(',\n');
	const source = `import type { Campus } from '../../lib/campus/drawing.ts';

/**
 * Drawn by scripts/campus.ts from campus.json and OpenStreetMap, whose data is available under the
 * Open Database License: https://www.openstreetmap.org/copyright
 */
const campus: Campus = {
	width: ${rest.width},
	height: ${rest.height},
	buildings: [
${lines(buildings)}
	],
	names: {
${Object.entries(names).map(([code, name]) => `\t\t${line(code)}: ${line(name)}`).join(',\n')}
	},
${within ? `	within: ${line(within)},\n` : ''}	ground: {
${Object.entries(ground).filter(([, value]) => value !== undefined).map(([key, value]) => `\t\t${key}: ${Array.isArray(value) ? `[\n${lines(value, '\t\t\t')}\n\t\t]` : line(value)}`).join(',\n')}
	},
	landmarks: [
${lines(rest.landmarks)}
	],
	attribution: ${line(rest.attribution)}
};

export default campus;
`;
	writeFileSync(`${folder}/campus.ts`, source);
	console.log(report.join('\n'));
	const coded = buildings.filter(({ code }) => code).length;
	console.log(`${rest.width}×${rest.height}, ${buildings.length} buildings, ${coded} of ${survey.buildings.length} with their code, ${(source.length / 1024).toFixed(0)} KB`);
	console.log(Object.entries(ground).map(([key, value]) => `${key} ${key === 'trees' ? String(value).split(' ').length : Array.isArray(value) ? value.length : ''}`).join(', '));
}
