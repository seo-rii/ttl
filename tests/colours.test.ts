import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { toHex, toOklch } from '../src/lib/core/colour.ts';
import { COLOURS, lightOf, lightStyle, pageColour, type Colours } from '../src/schools/colours.ts';
import { loadSchool, SCHOOLS } from '../src/schools/index.ts';

const css = readFileSync('src/lib/styles/theme.css', 'utf8').replaceAll('\r\n', '\n').replace(/\/\*[^]*?\*\//g, '');
const block = (selector: string) => {
	const from = css.indexOf(selector + ' {');
	assert.ok(from >= 0, selector);
	return Object.fromEntries([...css.slice(from, css.indexOf('\n}', from)).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]));
};
const DEFAULTS = block('html:root'), TOKENS = block('html:root,\n.tinted');

interface Colour {
	hex: string;
	alpha: number;
}

/** Works out the tokens of theme.css as a browser does on the page of a university. */
function palette(colours: Colours, dark: boolean) {
	const own = Object.fromEntries(lightStyle(colours).split(';').map((part) => part.split(/:(.*)/s).slice(0, 2)));
	const values: Record<string, string> = { ...DEFAULTS, ...TOKENS, ...own };
	const resolve = (text: string): string => text.replace(/var\((--[\w-]+)\)/g, (_, name) => resolve(values[name]));
	const number = (text: string) => Number(new Function(`return ${text.replaceAll('calc', '')}`)());
	const pick = (text: string) => {
		const found = /^light-dark\((.*)\)$/s.exec(text);
		if (!found) return text;
		let depth = 0;
		const comma = [...found[1]].findIndex((letter) => {
			depth += Number(letter === '(') - Number(letter === ')');
			return letter === ',' && !depth;
		});
		return (dark ? found[1].slice(comma + 1) : found[1].slice(0, comma)).trim();
	};
	const colour = (text: string): Colour => {
		const one = pick(text);
		if (one.startsWith('#')) {
			const digits = one.length < 6 ? [...one.slice(1)].map((digit) => digit + digit).join('') : one.slice(1);
			return { hex: '#' + digits.slice(0, 6), alpha: digits.length > 6 ? parseInt(digits.slice(6), 16) / 255 : 1 };
		}
		const parts = /^oklch\((calc\([^]*?\)|[\d.]+) (calc\([^]*?\)|[\d.]+) (calc\([^]*?\)|[\d.]+)(?: \/ ([\d.]+))?\)$/.exec(one);
		assert.ok(parts, one);
		return { hex: toHex({ lightness: number(parts[1]), chroma: number(parts[2]), hue: number(parts[3]) }), alpha: Number(parts[4] ?? 1) };
	};
	/** One of its colours, or those of a gradient, over a solid one. */
	return (name: string, ...under: string[]): string => {
		const { hex, alpha } = colour(resolve(values[name]));
		if (alpha === 1) return hex;
		const below = palette(colours, dark)(under[0], ...under.slice(1));
		const channel = (of: string, i: number) => parseInt(of.slice(1 + 2 * i, 3 + 2 * i), 16);
		return '#' + [0, 1, 2].map((i) => Math.round(channel(hex, i) * alpha + channel(below, i) * (1 - alpha)).toString(16).padStart(2, '0')).join('');
	};
}

function contrast(a: string, b: string) {
	const [low, high] = [a, b].map((hex) => [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
		const value = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
		return sum + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
	}, 0)).sort((x, y) => x - y);
	return (high + 0.05) / (low + 0.05);
}

const TEXTS: [text: string, ...under: string[]][] = [
	...['--text', '--text-soft', '--text-muted'].flatMap((text): [string, ...string[]][] => [
		[text, '--page'], [text, '--page-near'], [text, '--page-far'], [text, '--list-page'], [text, '--card-solid'], [text, '--menu'], [text, '--fill', '--card-solid']
	]),
	['--ink', '--silk-near'], ['--ink', '--silk-far'], ['--ink-soft', '--silk-near'], ['--ink-soft', '--silk-far'],
	['--primary', '--card-solid'], ['--primary', '--page'], ['--primary', '--primary-soft'], ['--on-primary', '--primary'],
	['--hot', '--card-solid'], ['--hot-on-glass', '--menu'], ['--hot-on-glass', '--fill', '--card-solid']
];

test('texts can be read in the colours of every university, by day and by night', () => {
	const faint: string[] = [];
	for (const [id, colours] of Object.entries(COLOURS)) {
		for (const dark of [false, true]) {
			const of = palette(colours, dark);
			for (const [text, ...under] of TEXTS) {
				const ratio = contrast(of(text), of(under[0], ...under.slice(1)));
				if (ratio < 4.5) faint.push(`${id} ${dark ? 'dark' : 'light'} ${text} on ${under[0]}: ${ratio.toFixed(2)}`);
			}
		}
	}
	assert.deepEqual(faint, []);
});

test('what warns does not look like the colour of the university', () => {
	const place = (hex: string) => {
		const { lightness, chroma, hue } = toOklch(hex);
		return [lightness, chroma * Math.cos((hue * Math.PI) / 180), chroma * Math.sin((hue * Math.PI) / 180)];
	};
	for (const [id, colours] of Object.entries(COLOURS)) {
		for (const dark of [false, true]) {
			const of = palette(colours, dark);
			const [a, b] = [place(of('--hot')), place(of('--primary'))];
			const difference = Math.hypot(...a.map((value, i) => value - b[i]));
			assert.ok(difference > 0.1, `${id} ${dark ? 'dark' : 'light'} ${difference.toFixed(3)}`);
		}
	}
});

test('the bars of the browser have the colour of the page', () => {
	for (const colours of Object.values(COLOURS)) {
		for (const dark of [false, true]) assert.equal(pageColour(colours, dark), palette(colours, dark)('--page'));
	}
});

test('the pages of KAIST look as they always did', () => {
	const [light, dark] = [false, true].map((night) => palette(COLOURS.kaist, night));
	for (const [name, day, night] of [
		['--page', '#e9edf8', '#0e0f17'], ['--text', '#1a1c2b', '#f1f2f7'], ['--text-muted', '#5b6075', '#a9aec1'],
		['--primary', '#4a4e94', '#b3b8f5'], ['--secondary', '#3a5fae', '#9fb9f6'], ['--hot', '#c93a4c', '#ff8b97']
	]) {
		assert.equal(light(name), day);
		assert.equal(dark(name), night);
	}
	for (const [name, value] of Object.entries({ hue: '--hue', tint: '--tint', hue2: '--hue-2', tint2: '--tint-2', night2: '--night-2', lean: '--lean', neutral: '--neutral', depth: '--depth' })) {
		assert.equal(String(lightOf(COLOURS.kaist)[name as 'hue']), DEFAULTS[value]);
	}
});

test('no two universities have the same light', async () => {
	const lights = await Promise.all(SCHOOLS.map(async (id) => {
		const of = palette((await loadSchool(id)).colours, false);
		return [id, toOklch(of('--silk-near')), toOklch(of('--silk-far'))] as const;
	}));
	const vector = ({ lightness, chroma, hue }: ReturnType<typeof toOklch>) =>
		[lightness, chroma * Math.cos((hue * Math.PI) / 180), chroma * Math.sin((hue * Math.PI) / 180)];
	lights.forEach(([id, near, far], i) => {
		for (const [other, near2, far2] of lights.slice(i + 1)) {
			const [a, b] = [[...vector(near), ...vector(far)], [...vector(near2), ...vector(far2)]];
			assert.ok(Math.hypot(...a.map((value, k) => value - b[k])) > 0.025, `${id} and ${other}`);
		}
	});
});
