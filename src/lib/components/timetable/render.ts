import { toSvg } from 'html-to-image';
import flow from '../../assets/textures/flow.webp';
import grain from '../../assets/textures/grain.png';
import sand from '../../assets/textures/sand.png';
import silk from '../../assets/textures/hstip.png';
import stipple from '../../assets/textures/stipple.png';
import { imageScale, once, within } from '../../core/image.ts';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Downloads a file, a second time if the connection drops or no answer comes. */
async function load(url: string, tries = 2): Promise<Blob> {
	try {
		const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
		if (!response.ok) throw new Error(`${response.status} for ${url}`);
		return await response.blob();
	} catch (error) {
		if (tries < 2) throw error;
		await wait(500);
		return load(url, tries - 1);
	}
}

/**
 * The textures of theme.css, kept in memory. html-to-image downloads them itself otherwise, and after
 * one failed download it leaves them out of every image until the page is loaded again.
 */
const loadTextures = once(() => Promise.all(
	Object.entries({ flow, grain, sand, silk, stipple })
		.map(async ([name, url]) => [`--texture-${name}`, `url(${URL.createObjectURL(await load(url))})`] as const)
));

/** The rule for the font of the page's text. Icons have a font of their own, larger than all the rest, and are not on any image. */
function textFont() {
	const used = getComputedStyle(document.body).fontFamily;
	for (const sheet of document.styleSheets) {
		try {
			for (const rule of sheet.cssRules) {
				if (rule instanceof CSSFontFaceRule && used.includes(rule.style.getPropertyValue('font-family').replace(/["']/g, ''))) return rule;
			}
		} catch {
			// A browser extension's sheet, for instance, which the page may not read.
		}
	}
	throw new Error('The font of the page is missing');
}

/** That rule with the font inside it, as an image cannot load anything. */
const loadFont = once(async () => {
	const { cssText, parentStyleSheet } = textFont();
	const [link, path] = /url\(["']?([^"')]+)["']?\)/.exec(cssText)!;
	const file = await load(new URL(path, parentStyleSheet?.href ?? location.href).href);
	return cssText.replace(link, `url(${await dataUrl(file)})`);
});

const dataUrl = (file: Blob) => new Promise((resolve, reject) => {
	const reader = new FileReader();
	reader.onload = () => resolve(reader.result);
	reader.onerror = () => reject(reader.error);
	reader.readAsDataURL(file);
});

/** Loads what every image needs. Called early, so that drawing one does not wait for the network. */
export const prepareImages = () => Promise.all([loadTextures(), loadFont().catch(() => '')]);

/** Renders a DOM node to a PNG, at twice its size or more. */
export async function renderImage(node: HTMLElement) {
	const [textures, fontEmbedCSS] = await prepareImages();
	for (const [name, value] of textures) node.style.setProperty(name, value);
	// The lines have to break as they will with the font. Without it the image looks like the page does.
	if (fontEmbedCSS) await within(5000, document.fonts.load(`16px ${getComputedStyle(node).fontFamily}`)).catch(() => {});

	// With reduced motion every change is a very short transition, and the copy would still get the values before it.
	for (const animation of node.getAnimations({ subtree: true })) if (animation instanceof CSSTransition) animation.finish();

	const { offsetWidth: width, offsetHeight: height } = node;
	const scale = imageScale(width, height, devicePixelRatio);
	const picture = new Image();
	const loaded = new Promise((resolve, reject) => {
		picture.onload = resolve;
		picture.onerror = () => reject(new Error('The browser cannot show the image'));
	});
	picture.src = await toSvg(node, { fontEmbedCSS });
	await loaded;

	const canvas = document.createElement('canvas');
	canvas.width = width * scale;
	canvas.height = height * scale;
	await draw(picture, canvas);
	const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
	if (!image) throw new Error('The browser made no image');
	return image;
}

/**
 * Safari only starts to decode the pictures and fonts inside an SVG when it is drawn, and leaves out
 * what is not ready (https://webkit.org/b/219770). So there it is drawn until that changes nothing.
 */
async function draw(picture: HTMLImageElement, canvas: HTMLCanvasElement) {
	const context = canvas.getContext('2d')!;
	const paint = () => {
		context.clearRect(0, 0, canvas.width, canvas.height);
		context.drawImage(picture, 0, 0, canvas.width, canvas.height);
	};
	paint();
	if (!navigator.vendor.startsWith('Apple')) return;
	const small = document.createElement('canvas');
	small.width = canvas.width / 4;
	small.height = canvas.height / 4;
	let before = '';
	for (let round = 0; round < 12; round++) {
		small.getContext('2d')!.drawImage(canvas, 0, 0, small.width, small.height);
		const now = small.toDataURL();
		if (round > 1 && now === before) return;
		before = now;
		await wait(100);
		paint();
	}
}
