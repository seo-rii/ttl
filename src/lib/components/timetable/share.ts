import { addSnackbar, closeSnackbar } from 'nunui';
import qrcode from 'qrcode';
import { imageName } from '../../core/links.ts';
import { qrUrl } from '../../core/pack.ts';
import type { Messages } from '../../settings.svelte.ts';

/** The size of a version 21 code. In a larger one the modules are too small for a phone to tell apart. */
const MAX_MODULES = 101;

/**
 * An image of a QR code for `url`, or an empty string if the URL is too long for a code that can be
 * scanned. Always dark on light, as not every scanner reads inverted codes. The ground is white unless
 * `ground` says otherwise.
 */
export async function qrCode(url: string, ground = '#fff') {
	url = qrUrl(url);
	const options = { errorCorrectionLevel: 'L' } as const;
	try {
		if (qrcode.create(url, options).modules.size > MAX_MODULES) return '';
	} catch {
		return ''; // Longer than any code can be.
	}
	const svg = await qrcode.toString(url, { ...options, type: 'svg', margin: 4, color: { light: ground } });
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
