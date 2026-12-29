type Point = [x: number, y: number];

export const WAVE_LENGTH = 34;
const WAVE_HEIGHT = 3.6;
/** Points per wave on each edge. */
const COUNT = 14;
const STEP = WAVE_LENGTH / COUNT;
const TURN = (2 * Math.PI) / WAVE_LENGTH;

const cents = (value: number) => Math.round(value * 100);

/** The way from one point to the next, between their rounded places, so that the rounding does not add up along the line. */
const way = (from: Point, to: Point) => ` ${(cents(to[0]) - cents(from[0])) / 100} ${(cents(to[1]) - cents(from[1])) / 100}`;

/** One wave of the two edges, each as the ways between its points. */
function edges(radius: number, height: number) {
	/** Beside the middle of the line at `x`: above it with -1, below it with 1. */
	const edge = (x: number, side: number): Point => {
		const slope = WAVE_HEIGHT * height * TURN * Math.cos(x * TURN);
		const away = (side * radius) / Math.hypot(1, slope);
		return [x - slope * away, WAVE_HEIGHT * height * Math.sin(x * TURN) + away];
	};
	const steps = Array.from({ length: COUNT }, (_, step) => step * STEP);
	return {
		radius, height, edge,
		above: steps.map((x) => way(edge(x, -1), edge(x + STEP, -1))),
		below: steps.map((x) => way(edge(x + STEP, 1), edge(x, 1)))
	};
}

let wave = edges(0, 0);

/**
 * The outline of a wavy line with round ends, as an SVG path. Bars draw it for every frame, so all but its ends is put
 * together from the parts of one wave.
 * @param end How far the line reaches from 0, with its round end.
 * @param height Of the waves, 1 for all and 0 for a straight line.
 * @param shift How far the waves have moved on, less than the length of one.
 * @param place Where the line starts.
 */
export function outline(end: number, thickness: number, height: number, shift: number, place: Point) {
	const radius = Math.min(end, thickness) / 2;
	if (wave.radius !== radius || wave.height !== height) wave = edges(radius, height);
	const { edge, above, below } = wave;
	const from = radius - shift;
	const to = end - radius - shift;
	const first = Math.floor(from / STEP) + 1;
	const last = Math.ceil(to / STEP) - 1;
	const start = edge(from, -1);
	let there = '';
	let back = '';
	if (first > last) {
		there = way(start, edge(to, -1));
		back = way(edge(to, 1), edge(from, 1));
	} else {
		for (let step = first; step < last; step++) {
			there += above[(step + COUNT) % COUNT];
			back = below[(step + COUNT) % COUNT] + back;
		}
		there = way(start, edge(first * STEP, -1)) + there + way(edge(last * STEP, -1), edge(to, -1));
		back = way(edge(to, 1), edge(last * STEP, 1)) + back + way(edge(first * STEP, 1), edge(from, 1));
	}
	const cap = `a${radius} ${radius} 0 0 1`;
	return `M${(start[0] + shift + place[0]).toFixed(2)} ${(start[1] + place[1]).toFixed(2)}`
		+ `l${there}${cap}${way(edge(to, -1), edge(to, 1))}l${back}${cap}${way(edge(from, 1), start)}z`;
}
