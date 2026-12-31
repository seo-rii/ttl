import { toHex, toOklch } from '../lib/core/colour.ts';

/**
 * The colours of a university. The page takes their hues for its background, its light and its accents, and has a
 * lightness and strength of its own for each, so that any two colours will do.
 */
export interface Colours {
	/** The official one, or the one that the university is known by. */
	main: string;
	/** Another one of its colours. It is in the far light of the page and of the header. */
	second?: string;
	/** What does not simply follow from these. */
	light?: Partial<Light>;
}

/** The variables of styles/theme.css with the same names. KAIST's values are the defaults there. */
export interface Light {
	hue: number;
	tint: number;
	hue2: number;
	tint2: number;
	/** As `tint2`, but in the dark, where a beige would be a brown. */
	night2: number;
	lean: number;
	neutral: number;
	depth: number;
}

/** What the universities say about their colours. Those without a folder here are ready for whoever adds one. */
export const COLOURS = {
	/** What the site has always looked like. */
	kaist: { main: '#4a4e94', light: { hue: 268, tint: 1, hue2: 268, tint2: 1, night2: 1, lean: 1, neutral: 1, depth: 0 } },
	/** SNU Blue (Pantone 2748 C) and SNU Beige (453 C): https://identity.snu.ac.kr/color/1 */
	snu: { main: '#0f0f70', second: '#dcdab2', light: { hue2: 92, tint2: 0.8, lean: 0.3, depth: 0.05 } },
	/** Yonsei Blue and grey (Pantone 281 C and 7543 C): https://www.yonsei.ac.kr/en_sc/1804/subview.do */
	yonsei: { main: '#002366', second: '#98a4ae', light: { lean: -0.6, depth: 0.045 } },
	/** Crimson (Pantone 202 C, C0 M100 Y70 K60 in the UI manual of korea.ac.kr) and beige, as on screens in the university's symbol. */
	korea: { main: '#8b0029', second: '#d6cabc', light: { hue: 8, lean: -0.7, depth: 0.03 } },
	/** C0 M100 Y100 K30, and silver: https://www.sogang.ac.kr/intro/symbol/data/Sogang_UI_renewal.pdf */
	sogang: { main: '#b60005', second: '#c0c0c0', light: { lean: 0.15 } },
	/** The university only says red, for the G, and grey, without values. This orange keeps it apart from the two reds above. */
	gist: { main: '#e8561e', second: '#8a8c8f', light: { hue: 50, hue2: 250, tint2: 0.35, lean: 0.4 } },
	/** Deep blue and sky blue. The university's page was out of reach, so these are the values that Wikipedia has for it. */
	inha: { main: '#006eb8', second: '#04a9e0', light: { lean: -0.6 } },
	/** UOS Emerald (Pantone 3275 C), as the signature blue (293 C) is near those of others: https://www.uos.ac.kr/kor/html/auos/symbol/ui/ui3.do */
	uos: { main: '#00b398', second: '#004094' },
	/** The orange and the yellow of the logo that the university has for download: https://www.dongguk.edu/page/103 */
	dongguk: { main: '#f29300', second: '#fbc400', light: { hue: 74, hue2: 92, lean: 0.2 } },
	/**
	 * Green #00A651 is its second colour, and blue #005BAA the first: https://www.pusan.ac.kr/kor/CMS/Contents/Contents.do?mCode=MN156
	 * Green leads here, as the blue is all but Inha's.
	 */
	pusan: { main: '#00a651', second: '#005baa', light: { lean: 0.3 } },
	/**
	 * Heritage Green. The university names it without a value, so this is the one of its communication mark there:
	 * https://www.konkuk.ac.kr/konkuk/2109/subview.do
	 */
	konkuk: { main: '#00703e' },
	/** Ewha Green and Ewha Pear Blossom: https://ewha.ac.kr/ewha/intro/ui-si04.do */
	ewha: { main: '#00462a', second: '#fffdf1', light: { lean: -0.5 } },
	/** POSTECH Red and Orange: https://postech.ac.kr/kor/university-introduction/logo.do */
	postech: { main: '#a61955', second: '#f6a700', light: { lean: 0.4 } },
	/** Sejong Crimson Red and dark grey: https://www.sejong.ac.kr/news/promotion/basic-element.do */
	sejong: { main: '#c3002f', second: '#51626f', light: { lean: -0.4 } },
	/** UNIST Navy and Emerald: https://www.unist.ac.kr/unist/introduction/ui.do */
	unist: { main: '#001b54', second: '#44c1c4', light: { lean: -0.6 } },
	/** The blue and green of the wordmark: https://www.dnue.ac.kr/kor/CMS/Contents/Contents.do?mCode=MN050 */
	dnue: { main: '#008dd0', second: '#20b471', light: { lean: -0.25 } },
	/** https://www.kongju.ac.kr/sites/KNU/images/contents/kongju_symbol.png */
	kongju: { main: '#033884', light: { lean: -0.25, hue2: 35, tint2: 0.56 } },
	/** Blue and green in the university symbol: https://www.bnue.ac.kr/content/intro03_02 */
	bnue: { main: '#003894', second: '#007d3c', light: { lean: -0.3 } },
	/** RGB 0, 149, 218 on https://www.snue.ac.kr/snue/mm/menu/schoolSymbol.do?mi=1318 */
	snue: { main: '#0095da', light: { lean: -0.45, hue2: 310, tint2: 0.46 } },
	/** https://www.joongbu.ac.kr/menu.es?mid=a10105030300 */
	jbu: { main: '#992532', second: '#997e53', light: { lean: -0.5 } },
	/** https://www.koreatech.ac.kr/menu.es?mid=a10101030300 */
	koreatech: { main: '#183072', second: '#ff7f00', light: { lean: 0.5, hue2: 100, tint2: 0.99 } },
	/** https://www.cnue.ac.kr/cnue/intro/ui.do */
	cnue: { main: '#094b7b', light: { lean: 0.5, hue2: 265, tint2: 0.8 } },
	/** https://www.cje.ac.kr/web/content.do?menu_cd=000102 */
	cje: { main: '#002d46', light: { lean: -1, hue2: 120, tint2: 0.45 } },
	/** Pantone 655 C and 367 C: https://www.skku.edu/eng/About/symbol/symbol_01.do */
	skku: { main: '#072a60', second: '#8dc63f', light: { lean: -0.6 } },
	/** The values that Wikipedia has. The university's page was out of reach. */
	hanyang: { main: '#1d2475', second: '#3f3d42', light: { lean: -0.6 } },
	/** The value that Wikipedia has. */
	cau: { main: '#004c97', light: { lean: -0.6 } }
} satisfies Record<string, Colours>;

const clamp = (min: number, value: number, max: number) => Math.max(min, Math.min(max, value));
const round = (value: number) => Math.round(value * 100) / 100;

export function lightOf({ main, second, light }: Colours): Light {
	const one = toOklch(main), two = toOklch(second ?? main);
	return {
		hue: round(one.hue),
		tint: round(clamp(0.6, one.chroma / 0.16, 1.1)),
		hue2: round(two.hue),
		tint2: round(clamp(0, two.chroma / 0.03, 1)),
		night2: 0.25,
		lean: 1,
		neutral: 0.6,
		depth: 0,
		...light
	};
}

/** How far apart two hues are. */
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** The colours of the page, as CSS declarations for its root or for an element with the class `tinted`. */
export function lightStyle(colours: Colours): string {
	const { hue, tint, hue2, tint2, night2, lean, neutral, depth } = lightOf(colours);
	const style = `--hue:${hue};--tint:${tint};--hue-2:${hue2};--tint-2:${tint2};--night-2:${night2};--lean:${lean};--neutral:${neutral};--depth:${depth}`;
	return apart(hue, HOT) < 40 ? `${style};${hotStyle(hue)}` : style;
}

/** The hue of what warns, as theme.css has it. */
const HOT = 18;

/** On the pages of a red university red says nothing, so what warns is orange there, or crimson with an orange one. */
function hotStyle(hue: number) {
	return hue < 34
		? '--hot:light-dark(oklch(0.57 0.145 50),oklch(0.84 0.14 80));--hot-on-glass:light-dark(oklch(0.52 0.135 50),oklch(0.84 0.14 80))'
		: '--hot:light-dark(oklch(0.55 0.2 8),oklch(0.76 0.145 5));--hot-on-glass:light-dark(oklch(0.5 0.19 8),oklch(0.76 0.145 5))';
}

/** The colour of the page behind everything, for the browser's own bars. The same as `--page` in styles/theme.css. */
export function pageColour(colours: Colours, dark: boolean): string {
	const { hue, tint, neutral, lean } = lightOf(colours);
	return dark
		? toHex({ lightness: 0.171, chroma: 0.017 * neutral, hue: hue + 10 * lean })
		: toHex({ lightness: 0.946, chroma: 0.015 * tint, hue: hue + 2 * lean });
}
