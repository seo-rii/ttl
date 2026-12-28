import { toPng } from 'html-to-image';
import qrcode from 'qrcode';

/** An image of a QR code for `url`. Always dark on white, as not every scanner reads inverted codes. */
export async function qrCode(url: string) {
	const svg = await qrcode.toString(url, { type: 'svg', errorCorrectionLevel: 'L', margin: 4 });
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Renders a DOM node to a PNG, at twice its size or more, and downloads it. */
export async function downloadImage(node: HTMLElement, filename: string) {
	const link = document.createElement('a');
	link.download = filename;
	link.href = await toPng(node, { pixelRatio: Math.max(2, devicePixelRatio) });
	link.click();
}

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
