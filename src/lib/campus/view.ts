import type { Campus } from './drawing.ts';
import { boundsOf, parsePoints, type Box, type Point } from './shapes.ts';

/** How the map lies in its frame: a map point p is at p * zoom + (x, y), in pixels. */
export interface Camera {
	zoom: number;
	x: number;
	y: number;
}

/** The size of the frame, the edges that other things lie over, and which part of the map is to be seen in it. */
export interface Frame {
	campus: Box;
	width: number;
	height: number;
	side: number;
	top: number;
	bottom: number;
}

const MAX_ZOOM = 1.5;
const MARGIN = 8;

/** The part of the map that the campus takes up. */
export function campusBox({ ground, buildings: drawn }: Pick<Campus, 'ground' | 'buildings'>): Box {
	const land = ground.land.flatMap(parsePoints);
	const xs = land.map(([x]) => x), ys = land.map(([, y]) => y);
	const buildings = boundsOf(drawn.flatMap((building) => building.parts));
	return [
		Math.min(...xs, buildings[0]) - MARGIN,
		Math.min(...ys, buildings[1]) - MARGIN,
		Math.max(...xs, buildings[2]) + MARGIN,
		Math.max(...ys, buildings[3]) + MARGIN
	];
}

const clamp = (min: number, value: number, max: number) => Math.max(min, Math.min(max, value));

/** Keeps the campus from being dragged out of the frame, and centres it where it is the smaller one. */
export function holdCampus({ zoom, x, y }: Camera, { campus, width, height, side, top, bottom }: Frame): Camera {
	const axis = (offset: number, from: number, to: number, low: number, high: number) =>
		(high - low) * zoom <= to - from + 0.5
			? (from + to) / 2 - ((low + high) / 2) * zoom
			: clamp(to - high * zoom, offset, from - low * zoom);
	return {
		zoom,
		x: axis(x, side, width - side, campus[0], campus[2]),
		y: axis(y, top, height - bottom, campus[1], campus[3])
	};
}

export function wholeCampus(frame: Frame): Camera {
	const [left, top, right, bottom] = frame.campus;
	const zoom = Math.min(
		(frame.width - 2 * frame.side) / (right - left),
		(frame.height - frame.top - frame.bottom) / (bottom - top)
	);
	return holdCampus({ zoom: Math.max(0.05, zoom), x: 0, y: 0 }, frame);
}

export function centreOf(frame: Frame): Point {
	return [frame.width / 2, (frame.top + frame.height - frame.bottom) / 2];
}

export function mapPoint({ zoom, x, y }: Camera, [left, top]: Point): Point {
	return [(left - x) / zoom, (top - y) / zoom];
}

/** Zooms so that `target` on the map comes to `at` in the frame. Null once the whole campus fits. */
export function zoomTo(zoom: number, target: Point, at: Point, frame: Frame): Camera | null {
	const whole = wholeCampus(frame).zoom;
	if (zoom < whole * 1.02) return null;
	const next = Math.min(zoom, Math.max(whole, MAX_ZOOM));
	return holdCampus({ zoom: next, x: at[0] - target[0] * next, y: at[1] - target[1] * next }, frame);
}

/** A box on the map, in pixels of the frame. */
export function toFrame({ zoom, x, y }: Camera, [left, top, right, bottom]: Box): Box {
	return [left * zoom + x, top * zoom + y, right * zoom + x, bottom * zoom + y];
}

/** Moves the least that brings the box into view. */
export function reveal(camera: Camera, box: Box, frame: Frame): Camera {
	const [left, top, right, bottom] = toFrame(camera, box);
	const shift = (from: number, to: number, low: number, high: number) => (low < from ? from - low : high > to ? to - high : 0);
	const edge = frame.side + 36;
	return {
		...camera,
		x: camera.x + shift(edge, frame.width - edge, left, right),
		y: camera.y + shift(frame.top, frame.height - frame.bottom, top, bottom)
	};
}

export function overlapArea(a: Box, b: Box): number {
	return Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
}

export interface Tag {
	/** The building it belongs to, in pixels of the frame. */
	building: Box;
	width: number;
	height: number;
	/** Has to be read in full, so it may take any side of the building equally well. */
	large?: boolean;
}

const GAP = 8;
const EDGE = 12;

/**
 * Finds a place next to its building for each tag: above it if possible, clear of the tags before
 * it and of what is `taken`, and off the other marked buildings.
 */
export function placeTags(tags: Tag[], buildings: Box[], frame: Frame, taken: Box[] = []): Box[] {
	const placed = [...taken];
	for (const { building, width, height, large } of tags) {
		const [left, top, right, bottom] = building;
		const middle = (left + right) / 2 - width / 2, centre = (top + bottom) / 2 - height / 2;
		const spots: [x: number, y: number, cost: number][] = [
			[middle, top - height - GAP, 0],
			[right + GAP, centre, 30],
			[left - width - GAP, centre, 50],
			[middle, bottom + GAP, 60],
			// Where buildings with courses are close together:
			[right - width, top - height - GAP, 70],
			[left, top - height - GAP, 70],
			[right - width, bottom + GAP, 90],
			[left, bottom + GAP, 90],
			[middle, top - 2 * (height + GAP), 110],
			[middle, bottom + height + 2 * GAP, 130]
		];
		let best: Box = [0, 0, 0, 0], lowest = Infinity;
		for (const [wantedX, wantedY, cost] of spots) {
			const x = clamp(EDGE, wantedX, Math.max(EDGE, frame.width - EDGE - width));
			const y = clamp(frame.top - GAP, wantedY, Math.max(frame.top - GAP, frame.height - frame.bottom - height));
			const box: Box = [x, y, x + width, y + height];
			const total = (large ? 0 : cost)
				+ (Math.abs(x - wantedX) + Math.abs(y - wantedY)) * 0.4
				+ placed.reduce((sum, [l, t, r, b]) => sum + overlapArea(box, [l - 6, t - 6, r + 6, b + 6]) * 40, 0)
				+ buildings.reduce((sum, other) => sum + overlapArea(box, other) * (other === building ? 40 : 12), 0);
			if (total < lowest) [best, lowest] = [box, total];
		}
		placed.push(best);
	}
	return placed.slice(taken.length);
}
