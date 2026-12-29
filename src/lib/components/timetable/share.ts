import { addSnackbar, closeSnackbar } from 'nunui';
import qrcode from 'qrcode';
import { imageName } from '../../core/links.ts';
import { qrUrl } from '../../core/pack.ts';
import type { Messages } from '../../settings.svelte.ts';

/** The size of a version 21 code. In a larger one the modules are too small for a phone to tell apart. */
const MAX_MODULES = 101;

/** How round the corners are. A dot of its own is a circle at 0.5. */
const ROUND = 0.5;

/** A rectangle with these radii, clockwise from the upper left. */
function rounded(x: number, y: number, width: number, height: number, [a, b, c, d]: number[]) {
	const arc = (radius: number, dx: number, dy: number) => `a${radius} ${radius} 0 0 1 ${dx * radius} ${dy * radius}`;
	return `M${x + a} ${y}H${x + width - b}${arc(b, 1, 1)}V${y + height - c}${arc(c, -1, 1)}H${x + d}${arc(d, -1, -1)}V${y + a}${arc(a, 1, -1)}z`;
}

/**
 * An image of a QR code for `url`, or an empty string if the URL is too long for a code that can be
 * scanned. It is black and has no ground, which has to be light: not every scanner reads inverted codes.
 */
export function qrCode(url: string) {
	let modules;
	try {
		({ modules } = qrcode.create(qrUrl(url), { errorCorrectionLevel: 'L' }));
	} catch {
		return ''; // Longer than any code can be.
	}
	const { size } = modules;
	if (size > MAX_MODULES) return '';

	const inEye = (x: number, y: number) => (x < 7 && (y < 7 || y >= size - 7)) || (x >= size - 7 && y < 7);
	const dark = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && !inEye(x, y) && !!modules.get(y, x);
	const shapes: string[] = [];
	for (const [x, y] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
		for (const [inset, radius] of [[0, 1.6], [1, 1], [2, 0.7]]) {
			shapes.push(rounded(x + inset, y + inset, 7 - 2 * inset, 7 - 2 * inset, Array(4).fill(radius)));
		}
	}
	for (let y = 0; y < size; y++) {
		for (let x = 0, end; x < size; x = end + 1) {
			for (end = x; dark(end, y); end++);
			if (end === x) continue;
			// Dark modules in a row are one shape, round at the corners that no other shape touches.
			const joined = [dark(x, y - 1), dark(end - 1, y - 1), dark(end - 1, y + 1), dark(x, y + 1)];
			shapes.push(rounded(x, y, end - x, 1, joined.map((other) => (other ? 0 : ROUND))));
		}
	}
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${size + 8} ${size + 8}"><path fill-rule="evenodd" d="${shapes.join('')}"/></svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function download(image: Blob) {
	const link = document.createElement('a');
	link.download = imageName(new Date());
	link.href = URL.createObjectURL(image);
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export const canCopyImages = () => 'ClipboardItem' in globalThis && !!navigator.clipboard;

const writeImage = (image: Blob | Promise<Blob>) => navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);

/**
 * Copies an image that is still being drawn. Safari refuses it if anything else was copied meanwhile, on
 * another device too. The click may still count once the image is done, so it is tried again then.
 */
async function copyImage(image: Promise<Blob>) {
	try {
		await writeImage(image);
	} catch (error) {
		console.warn(error);
		await writeImage(await image);
	}
}

/** Tells how it went. Instead of an earlier notice, as only the newest one's button is of use. */
function notify(text: string, button?: string, onpress?: () => void) {
	closeSnackbar();
	addSnackbar({
		text, duration: button ? 15_000 : undefined,
		actions: button ? [{ text: button, onclick: () => { closeSnackbar(); onpress?.(); } }] : undefined
	});
}

/**
 * Downloads an image that is still being drawn, or copies it, and tells the user how that went.
 * Call this while the click is being handled: browsers refuse the clipboard to anything later.
 * `again` draws a new image, for when this one fails.
 */
export async function deliverImage(image: Promise<Blob>, copy: boolean, l: Messages, again: () => void) {
	try {
		if (copy) {
			await copyImage(image);
			notify(l.IMAGE_COPIED);
		} else {
			download(await image);
		}
	} catch (error) {
		console.error(error);
		const ready = await image.catch(() => null);
		if (ready) notify(l.COPY_FAILED, l.COPY_AGAIN, () => copyReady(ready, l));
		else notify(l.SAVE_FAILED, l.RETRY, again);
	}
}

/** Copies a finished image in a click of its own. If that fails too, the browser does not allow it. */
async function copyReady(image: Blob, l: Messages) {
	try {
		await writeImage(image);
		notify(l.IMAGE_COPIED);
	} catch (error) {
		console.error(error);
		download(image);
		notify(l.SAVED_INSTEAD);
	}
}
