import type { Building, BuildingPart } from './drawing.ts';

export type Point = [x: number, y: number];
/** Left, top, right, bottom. */
export type Box = [number, number, number, number];

export function parsePoints(list: string): Point[] {
	return list.split(' ').map((pair) => pair.split(',').map(Number) as Point);
}

const round = (value: number) => Math.round(value * 10) / 10;
const at = ([x, y]: Point) => `${round(x)} ${round(y)}`;
const polygon = (points: Point[]) => `M${points.map(at).join('L')}Z`;

/** A curve through every point (Catmull-Rom), so that traced corners come out soft. */
export function curve(points: Point[], { closed = false, tension = 1 } = {}): string {
	const n = points.length;
	const point = (i: number) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
	const k = tension / 3;
	let path = `M${at(points[0])}`;
	for (let i = 0; i < (closed ? n : n - 1); i++) {
		const [before, from, to, after] = [point(i - 1), point(i), point(i + 1), point(i + 2)];
		path += `C${at([from[0] + (to[0] - before[0]) * k, from[1] + (to[1] - before[1]) * k])}`
			+ ` ${at([to[0] - (after[0] - from[0]) * k, to[1] - (after[1] - from[1]) * k])} ${at(to)}`;
	}
	return closed ? `${path}Z` : path;
}

/** The point on the way to the next corner where the rounding of this one ends. */
function towards(from: Point, to: Point, radius: number): Point {
	const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
	const step = Math.min(radius, length / 2) / length;
	return [from[0] + (to[0] - from[0]) * step, from[1] + (to[1] - from[1]) * step];
}

/** A line whose corners are rounded by up to `radius`. */
export function roundedLine(points: Point[], radius = 24): string {
	const bends = points.slice(1, -1).map((corner, i) =>
		`L${at(towards(corner, points[i], radius))}Q${at(corner)} ${at(towards(corner, points[i + 2], radius))}`);
	return `M${at(points[0])}${bends.join('')}L${at(points.at(-1)!)}`;
}

/** A polygon whose corners are rounded by up to `radius`. */
export function roundedPolygon(points: Point[], radius: number): string {
	return points
		.map((corner, i) => {
			const before = points.at(i - 1)!, after = points[(i + 1) % points.length];
			return `${i ? 'L' : 'M'}${at(towards(corner, before, radius))}Q${at(corner)} ${at(towards(corner, after, radius))}`;
		})
		.join('') + 'Z';
}

export interface PartShape {
	roof: string;
	hole?: string;
	/** Walls facing left, front and right: each side catches the light differently. */
	walls: [left: string, front: string, right: string];
	/** The lines between storeys. */
	floors: string;
}

/** The visible faces of one part: its walls hang below every edge that looks towards the viewer. */
export function partShape({ roof, height, round: curved, hole }: BuildingPart): PartShape {
	let outline = parsePoints(roof);
	const area = outline.reduce((sum, [x, y], i) => {
		const [nextX, nextY] = outline[(i + 1) % outline.length];
		return sum + x * nextY - nextX * y;
	}, 0);
	if (area < 0) outline = outline.reverse();

	const walls: [string, string, string] = ['', '', ''];
	let floors = '';
	outline.forEach((from, i) => {
		if (!height) return; // A playing field is flush with the ground.
		const to = outline[(i + 1) % outline.length];
		const normal: Point = [to[1] - from[1], from[0] - to[0]];
		const length = Math.hypot(...normal);
		if (normal[1] / length < 0.06) return;
		const side = normal[0] / length;
		walls[side < -0.35 ? 0 : side < 0.5 ? 1 : 2] += polygon([from, to, [to[0], to[1] + height], [from[0], from[1] + height]]);

		if (height < 14) return;
		const storeys = Math.max(2, Math.round(height / 8));
		const inset = 2 / length;
		const along = (t: number, drop: number): Point => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + drop];
		for (let storey = 1; storey < storeys; storey++) {
			const drop = (height * storey) / storeys;
			floors += `M${at(along(inset, drop))}L${at(along(1 - inset, drop))}`;
		}
	});

	return {
		roof: curved ? curve(outline, { closed: true, tension: 0.9 }) : polygon(outline),
		hole: hole && polygon(parsePoints(hole)),
		walls,
		floors
	};
}

export function boundsOf(parts: BuildingPart[]): Box {
	const points = parts.flatMap(({ roof, height }) => parsePoints(roof).flatMap(([x, y]): Point[] => [[x, y], [x, y + height]]));
	const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
	return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

export interface Label {
	text: string;
	x: number;
	y: number;
	width: number;
	height: number;
	/** Shown from this zoom on, where it no longer touches the labels before it. */
	zoom: number;
}

const ZOOM_STEPS = [0.29, 0.38, 0.46, 0.54, 0.62, 0.72, 0.85, 1, 1.2, 1.5];

/**
 * Gives every label the zoom at which it fits, the first ones first. `overview` labels already
 * show while the whole campus is on a phone, so they keep a wider distance.
 */
export function spreadLabels<T extends Omit<Label, 'zoom'>>(labels: T[], overview: (label: T) => boolean): (T & Label)[] {
	const placed: (T & Label)[] = [];
	const fits = (label: T, zoom: number, gap = 0) =>
		placed.every((other) => Math.abs(other.x - label.x) * zoom >= (other.width + label.width) / 2 + gap
			|| Math.abs(other.y - label.y) * zoom >= (other.height + label.height) / 2 + gap);

	let waiting = labels.filter((label) => {
		if (!overview(label) || !fits(label, 0.198, 5)) return true;
		placed.push({ ...label, zoom: 0.19 });
		return false;
	});
	for (const zoom of ZOOM_STEPS) {
		waiting = waiting.filter((label) => {
			if (!fits(label, zoom)) return true;
			placed.push({ ...label, zoom });
			return false;
		});
	}
	return placed;
}

/** Codes on the roofs, the main buildings ("E3") before their annexes ("E3-1"). */
export const codeLabels = (buildings: Building[]) => buildings.flatMap(({ code, parts }) => {
	if (!code) return [];
	const outlines = parts.map((part) => parsePoints(part.roof));
	const width = (outline: Point[]) => Math.max(...outline.map(([x]) => x)) - Math.min(...outline.map(([x]) => x));
	const widest = outlines.reduce((best, outline) => (width(outline) > width(best) ? outline : best));
	const middle = (axis: 0 | 1) => widest.reduce((sum, point) => sum + point[axis], 0) / widest.length;
	return [{ code, text: code, x: middle(0), y: middle(1), width: code.length * 6.6 + 5, height: 14 }];
}).sort((a, b) => Number(a.text.includes('-')) - Number(b.text.includes('-')));

export interface BuildingShape {
	code?: string;
	box: Box;
	parts: PartShape[];
}

export const shapesOf = (buildings: Building[]): BuildingShape[] =>
	buildings.map(({ code, parts }) => ({ code, box: boundsOf(parts), parts: parts.map(partShape) }));

/** Where each building with a code is. */
export const boxesOf = (shapes: BuildingShape[]) => new Map(shapes.flatMap(({ code, box }) => (code ? [[code, box] as const] : [])));
