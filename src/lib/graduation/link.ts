import { powers } from '../core/pack.ts';

/* What the share links of all planners have in common. The weights are part of their format. */

/** The end of the plan, or 0 to 399 terms after the last one: mostly two, from one spring or fall to the next. */
export const STEP = powers('7269463'.padEnd(401, '0'));

/** Terms from 2000 to 2099, counted. */
export const termNumber = (term: string) => (Number(term.slice(0, 4)) - 2000) * 4 + Number(term.slice(5)) - 1;
export const termAt = (number: number) => `${2000 + Math.floor(number / 4)}_${(number % 4) + 1}`;

/** Links come from anyone. This is far more than any real plan needs. */
const MAX_TEXT = 200_000;

export async function deflate(text: string) {
	const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Stops early, as a few bytes can expand to gigabytes. */
export async function inflate(bytes: Uint8Array<ArrayBuffer>) {
	const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
	const decoder = new TextDecoder('utf-8', { fatal: true });
	let text = '';
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return text + decoder.decode();
		text += decoder.decode(value, { stream: true });
		if (text.length > MAX_TEXT) {
			await reader.cancel();
			throw new Error('Too long');
		}
	}
}

/** A number below 1024 that tells apart the few courses which share a code in one term. */
export function digest(title: string) {
	let hash = 0;
	for (const char of title) hash = (hash * 31 + char.codePointAt(0)!) % 1024;
	return hash;
}
