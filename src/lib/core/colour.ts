/** A colour as CSS writes it: `oklch(0.835 0.08 268)`. */
export interface Oklch {
	lightness: number;
	chroma: number;
	hue: number;
}

type Triple = [number, number, number];

const toLinear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const toGamma = (value: number) => (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055);
const linear = (hex: string) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255)) as Triple;

/** Of a colour like "#8b0029". The matrices are those of https://bottosson.github.io/posts/oklab/. */
export function toOklch(hex: string): Oklch {
	const [r, g, b] = linear(hex);
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
	return {
		lightness: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		chroma: Math.hypot(x, y),
		hue: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
	};
}

/** The nearest colour of a screen, as browsers draw it: each channel is cut off where it ends. */
export function toHex({ lightness, chroma, hue }: Oklch): string {
	const x = chroma * Math.cos((hue * Math.PI) / 180), y = chroma * Math.sin((hue * Math.PI) / 180);
	const l = (lightness + 0.3963377774 * x + 0.2158037573 * y) ** 3;
	const m = (lightness - 0.1055613458 * x - 0.0638541728 * y) ** 3;
	const s = (lightness - 0.0894841775 * x - 1.291485548 * y) ** 3;
	return '#' + [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
	].map((value) => Math.round(toGamma(Math.max(0, Math.min(1, value))) * 255).toString(16).padStart(2, '0')).join('');
}
