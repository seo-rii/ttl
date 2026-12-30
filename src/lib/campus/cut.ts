import type { Campus } from './drawing.ts';
import { boundsOf, parsePoints, partShape } from './shapes.ts';

/** A small piece of a campus for a picture of it, without anything that the map does with it. */
export interface CampusCut {
	width: number;
	height: number;
	/** The walls towards the viewer, those to the right, and the roofs of each building, back to front. */
	buildings: [walls: string, shaded: string, roofs: string][];
}

/** How many buildings are to be seen in it, on a campus where they stand evenly. */
const BUILDINGS = 13;
const STEP = 40;

/** Cuts out the part of a campus where most of its ground is built on. */
export function cutCampus({ width, height, buildings }: Pick<Campus, 'width' | 'height' | 'buildings'>, ratio = 1.6): CampusCut {
	buildings = buildings.filter(({ parts }) => parts.some(({ height }) => height > 0));
	const wide = Math.min(width, Math.max(520, Math.sqrt((width * height * BUILDINGS) / buildings.length)));
	const high = Math.min(height, wide / ratio);
	const boxes = buildings.map(({ parts }) => boundsOf(parts));
	/** Counts what is well inside. Buildings that the edge cuts through do not look like any. */
	const built = (x: number, y: number) => boxes.reduce((sum, [left, top, right, bottom]) => {
		const inside = Math.max(0, Math.min(right, x + wide) - Math.max(left, x)) * Math.max(0, Math.min(bottom, y + high) - Math.max(top, y));
		return sum + (inside / ((right - left) * (bottom - top)) > 0.7 ? Math.sqrt(inside) : 0);
	}, 0);
	let best = [0, 0], most = -1;
	for (let y = 0; y <= height - high; y += STEP) {
		for (let x = 0; x <= width - wide; x += STEP) {
			const sum = built(x, y);
			if (sum > most) [best, most] = [[x, y], sum];
		}
	}
	const [x, y] = best;
	const move = (list: string) => parsePoints(list).map(([px, py]) => `${Math.round(px - x)},${Math.round(py - y)}`).join(' ');
	return {
		width: Math.round(wide),
		height: Math.round(high),
		buildings: buildings
			.filter((_, i) => boxes[i][2] > x && boxes[i][0] < x + wide && boxes[i][3] > y && boxes[i][1] < y + high)
			.map(({ parts }) => {
				const shapes = parts.map((part) => partShape({ ...part, roof: move(part.roof), hole: undefined }));
				return [
					shapes.map(({ walls: [left, front] }) => left + front).join(''),
					shapes.map(({ walls: [, , right] }) => right).join(''),
					shapes.map(({ roof }) => roof).join('')
				];
			})
	};
}
