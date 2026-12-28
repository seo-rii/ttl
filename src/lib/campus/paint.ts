import { courseTone } from '../core/palette.ts';

const mix = (a: number, b: number) => (a + b) / 2;

/** The three stops of a gradient over a building with courses of these hues. */
function stops(hues: number[], from: [light: [number, number], dark: [number, number]], to: typeof from): string[] {
	const tone = (hue: number) => courseTone(hue, from[0], from[1]);
	const [first] = hues, last = hues[hues.length - 1];
	if (hues.length > 2) return [tone(first), tone(hues[hues.length >> 1]), tone(last)];
	if (hues.length > 1) return [tone(first), `color-mix(in oklab, ${tone(first)}, ${tone(last)})`, tone(last)];
	const between = [0, 1].map((i) => [mix(from[i][0], to[i][0]), mix(from[i][1], to[i][1])] as [number, number]);
	return [tone(first), courseTone(first, between[0], between[1], 14), courseTone(first, to[0], to[1], 28)];
}

export const roofStops = (hues: number[]) => stops(hues, [[0.885, 0.062], [0.49, 0.08]], [[0.84, 0.08], [0.53, 0.1]]);
export const wallStops = (hues: number[]) => stops(hues, [[0.77, 0.09], [0.37, 0.072]], [[0.73, 0.105], [0.41, 0.088]]);

function wash(hues: number[], light: [number, number], dark: [number, number]) {
	const colours = hues.length > 1
		? hues.map((hue) => courseTone(hue, light, dark))
		: [courseTone(hues[0], light, dark, -16), courseTone(hues[0], light, dark, 45)];
	return `linear-gradient(120deg, ${colours.join(', ')})`;
}

/** The light around a building: a soft glow, the sand in it, and the sand that falls on the building. */
export function haloStyle(code: string, hues: number[]): string {
	let seed = 104;
	for (let i = 0; i < code.length; i++) seed = (seed * 31 + code.charCodeAt(i)) % 9973;
	const random = (k: number) => (((seed * (k * 37 + 11)) % 997) / 997) * 2 - 1;
	const spread = `translate(${(random(1) * 12).toFixed(1)}px, ${(random(2) * 12).toFixed(1)}px)`
		+ ` rotate(${(random(3) * 24).toFixed(1)}deg)`
		+ ` scale(${(1.12 + random(4) * 0.24).toFixed(2)}, ${(1.04 + random(5) * 0.22).toFixed(2)})`;
	return `--light:${wash(hues, [0.8, 0.13], [0.6, 0.145])};--sand:${wash(hues, [0.75, 0.15], [0.7, 0.125])}`
		+ `;--dust:${wash(hues, [0.6, 0.15], [0.8, 0.1])};--spread:${spread}`;
}
