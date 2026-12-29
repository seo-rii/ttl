/**
 * Packs many small choices into one large number, and that into the text of a link. Each option has a
 * weight, and a choice takes only log2(all weights / its own weight) bits. The weights and the order of
 * the choices are the format: changing any of them breaks every link made before.
 */

/**
 * Chooses one of the options with these `weights`, by index. Only those at `from` and later count.
 * While packing this puts down `option`, while unpacking it tells which one was put down. Either way
 * it returns that, so one function can describe a format for both directions.
 */
export type Choose = (weights: readonly number[], option?: number, from?: number) => number;

export const evenly = (options: number): readonly number[] => Array(options).fill(1);
/** One digit per option, for the powers of two from 1 to 512. */
export const powers = (digits: string): readonly number[] => Array.from(digits, (digit) => 2 ** Number(digit));

const THOUSAND = evenly(1000);

/** Any number below a million. */
export const chooseNumber = (choose: Choose, number = 0) =>
	choose(THOUSAND, Math.floor(number / 1000)) * 1000 + choose(THOUSAND, number % 1000);

const sum = (weights: readonly number[], from: number, to?: number) => weights.slice(from, to).reduce((total, weight) => total + weight, 0);

/* The arithmetic is that of asymmetric numeral systems. What is packed last is unpacked first. */

export function pack(write: (choose: Choose) => unknown): bigint {
	const choices: [start: bigint, weight: bigint, total: bigint][] = [];
	write((weights, option = 0, from = 0) => {
		choices.push([BigInt(sum(weights, from, option)), BigInt(weights[option]), BigInt(sum(weights, from))]);
		return option;
	});
	return choices.reduceRight((packed, [start, weight, total]) => (packed / weight) * total + (packed % weight) + start, 0n);
}

export function unpack<T>(packed: bigint, read: (choose: Choose) => T): T {
	const result = read((weights, _, from = 0) => {
		const total = BigInt(sum(weights, from));
		let rest = Number(packed % total);
		let option = from;
		while (rest >= weights[option]) rest -= weights[option++];
		packed = (packed / total) * BigInt(weights[option]) + BigInt(rest);
		return option;
	});
	if (packed) throw new Error('Too long');
	return result;
}

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const LINK = 62n;
const QR = 36n;
/**
 * Every number in a link leaves 1 when divided by this prime. That is never so with one character
 * wrong, two neighbours swapped or the last one missing, and by chance in one of 4093 other texts.
 */
const CHECK = 4093n;
/** Links come from anyone, and the time to read one grows with the square of its length. */
const MAX_TEXT = 20_000;

function toDigits(number: bigint, base: bigint) {
	let text = '';
	for (; number; number /= base) text = DIGITS[Number(number % base)] + text;
	return text;
}

/** The older links are `263` or `263-…`, or start with `W`, or on the planner with `1` or `2`. A zero in front keeps new ones apart. */
const OLDER = /^(?:[12W]|\d\d[1-4]$)/;

export function toText(packed: bigint) {
	const text = toDigits(packed * CHECK + 1n, LINK);
	return OLDER.test(text) ? '0' + text : text;
}

/** The number in a text from `toText()` or `qrUrl()`. Undefined if it is an older link or damaged. */
export function fromText(text: string): bigint | undefined {
	if (text.length > MAX_TEXT) return;
	const base = /^-[\dA-Z]+$/.test(text) ? QR : /^[\dA-Za-z]+$/.test(text) && !OLDER.test(text) ? LINK : undefined;
	if (!base) return;
	let number = 0n;
	for (const digit of text.replace('-', '')) number = number * base + BigInt(DIGITS.indexOf(digit));
	return number % CHECK === 1n ? number / CHECK : undefined;
}

/** The same link for a QR code, which holds capitals and digits in 5.5 bits each and small letters in 8. */
export function qrUrl(url: string) {
	const [page, hash = ''] = url.split('#');
	const [, mark, text] = /^(\.?)(.*)$/s.exec(hash)!;
	const packed = fromText(text);
	return packed === undefined ? url : `${page}#${mark}-${toDigits(packed * CHECK + 1n, QR)}`;
}
