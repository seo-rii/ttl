import { toPng } from 'html-to-image';
import qrcode from 'qrcode';

/** A QR code for `url`, drawn on a transparent background. */
export function qrCode(url: string, dark: boolean) {
	return qrcode.toDataURL(url, { color: { dark: dark ? '#fff' : '#000', light: '#00000000' }, width: 280 });
}

/** Renders a DOM node to a PNG and downloads it. */
export async function downloadImage(node: HTMLElement, filename: string) {
	const link = document.createElement('a');
	link.download = filename;
	link.href = await toPng(node, { quality: 0.95 });
	link.click();
}

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
