/**
 * node src/schools/jbu/draw.ts <overpass-directory>
 * Use the scripts/campus.ts query with each bbox below, saved as s<way>.json.
 * The two cities are separate insets. For halls missing OSM footprints the
 * markers and block sizes approximate the locations on the university plans.
 * AL: 234 Daehak-ro, Chubu-myeon, Geumsan-gun. The gaps between cities are illustrative.
 * https://www.joongbu.ac.kr/menu.es?mid=a10106020000
 * https://www.joongbu.ac.kr/menu.es?mid=a10107040000
 */
import { drawSites, type Site } from '../../../scripts/multi-campus.ts';
import { HALLS } from './places.ts';

const sites: Site[] = [
	{
		way: 1262435092, bbox: [36.184, 127.446, 36.201, 127.469], move: [0, 0],
		label: ['충청국제캠퍼스', 'Chungcheong', 36.19265, 127.45198],
		halls: {
			MB: 1436841000, C2: 1436841001, R1: 1436841002, IA: 1436841003, GM: 1393472973, R2: 1393472971,
			C1: [36.19256, 127.44925], C3: [36.19216, 127.44964], W1: [36.19198, 127.44818],
			C4: [36.19049, 127.44781], C5: [36.19041, 127.44629], GF: [36.19230, 127.44599],
			AL: [36.19422, 127.45332]
		}
	},
	{
		way: 469106967, bbox: [37.705, 126.884, 37.719, 126.908], move: [-1.522, 0.568],
		label: ['고양창의캠퍼스', 'Goyang', 37.71238, 126.89223],
		halls: {
			C6: 691163494, C7: 691163493, PB: [37.71598, 126.88753], R4: 1057877929
		}
	}
];

drawSites(sites, {
	bbox: [36.184, 127.44, 36.201, 127.47], margin: 85,
	blocks: {
		C1: [22, 75], C3: [59, 20], W1: [29, 18], C4: [80, 22], C5: [90, 52],
		GF: [22, 35], AL: [28, 16], PB: [23, 14]
	}
}, (code) => ({ ko: HALLS[code][0], en: HALLS[code][1] }), process.argv[2], new URL('./campus.ts', import.meta.url));
