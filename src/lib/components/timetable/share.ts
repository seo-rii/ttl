import { toBlob } from 'html-to-image';
import { addSnackbar } from 'nunui';
import qrcode from 'qrcode';
import { imageName } from '../../core/links.ts';
import type { Messages } from '../../settings.svelte.ts';

/** The size of a version 21 code. In a larger one the modules are too small for a phone to tell apart. */
const MAX_MODULES = 101;

/**
 * An image of a QR code for `url`, or an empty string if the URL is too long for a code that can be
 * scanned. Always dark on white, as not every scanner reads inverted codes.
 */
export async function qrCode(url: string) {
	const options = { errorCorrectionLevel: 'L' } as const;
	try {
		if (qrcode.create(url, options).modules.size > MAX_MODULES) return '';
	} catch {
		return ''; // Longer than any code can be.
	}
	const svg = await qrcode.toString(url, { ...options, type: 'svg', margin: 4 });
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Renders a DOM node to a PNG, at twice its size or more. */
export async function renderImage(node: HTMLElement) {
	const image = await toBlob(node, { pixelRatio: Math.max(2, devicePixelRatio) });
	if (!image) throw new Error('The browser made no image');
	return image;
}

function download(image: Blob) {
	const link = document.createElement('a');
	link.download = imageName(new Date());
	link.href = URL.createObjectURL(image);
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export const canCopyImages = () => 'ClipboardItem' in globalThis && !!navigator.clipboard;

/**
 * Downloads an image that is still being drawn, or copies it, and tells the user how that went.
 * Call this while the click is being handled: Safari refuses the clipboard to anything later.
 */
export async function deliverImage(image: Promise<Blob>, copy: boolean, l: Messages) {
	try {
		if (copy) {
			await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);
			addSnackbar({ text: l.IMAGE_COPIED });
		} else {
			download(await image);
		}
	} catch (error) {
		console.error(error);
		addSnackbar({ text: copy ? l.COPY_FAILED : l.SAVE_FAILED });
	}
}

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
