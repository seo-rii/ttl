import { toHex } from '../lib/core/colour.ts';
import { lightOf, type Colours } from './colours.ts';

/** The mark of the site, as in static/favicon.ico, in the colours of a university. */
export function iconOf(colours: Colours): string {
	const { hue, tint, depth } = lightOf(colours);
	const tone = (lightness: number, chroma: number) => toHex({ lightness: lightness - depth, chroma: chroma * tint, hue });
	const bars: [from: string, to: string, light: string, dark: string][] = [
		['82 50', '126 95', tone(0.9, 0.03), tone(0.7, 0.12)],
		['170 50', '126 95', tone(0.79, 0.075), tone(0.65, 0.14)],
		// Not quite level, as a level one would have no height for its gradient to be drawn in.
		['38 127', '218 128', tone(0.5, 0.05), tone(0.42, 0.11)],
		['86 205', '128 161', tone(0.79, 0.075), tone(0.69, 0.115)],
		['172 205', '128 161', tone(0.74, 0.1), tone(0.57, 0.16)]
	];
	const point = (at: string, n: number) => at.split(' ').map((value, i) => `${'xy'[i]}${n}="${value}"`).join(' ');
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" stroke-width="28" stroke-linecap="round"><defs>${
		bars.map(([from, to, light, dark], i) => `<linearGradient id="${i}" gradientUnits="userSpaceOnUse" ${point(from, 1)} ${point(to, 2)}><stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient>`).join('')
	}</defs>${bars.map(([from, to], i) => `<path d="M${from}L${to}" stroke="url(#${i})"/>`).join('')}</svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
