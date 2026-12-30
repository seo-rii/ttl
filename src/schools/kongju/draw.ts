/**
 * node src/schools/kongju/draw.ts <overpass-directory>
 *
 * Use one Overpass response per campus, s<way id>.json, with the same query
 * as scripts/campus.ts and the individual bboxes below. The campuses are in
 * three cities. Keep the scale and bearing of each and move whole sites into
 * adjacent insets before drawing. Do not interpret gaps as walking distances.
 *
 * Building key: 강의일람표, 캠퍼스별 강의실 안내. Campus plans:
 * https://homepage.kongju.ac.kr/bbs/ZA0330/1141/646194/download.do#page=21
 * https://www.kongju.ac.kr/bbs/KNU/2133/647172/download.do#page=7
 */
import { drawSites, type Site } from '../../../scripts/multi-campus.ts';
import { BUILDINGS } from './places.ts';

const sites: Site[] = [
	{
		way: 354075209, bbox: [36.46346, 127.13568, 36.47314, 127.14698], move: [0, 0],
		label: ['공주 신관캠퍼스', 'Singwan · Gongju', 36.4658, 127.1414],
		halls: {
			특문: 553421004, '1과': 553421010, '2과': 553420998, 한민족: 558663872,
			교육문화관: 553420992, 자연: 553420997, 간호보건예술: 553421007, 사범2관: 553421008,
			학군: [36.47164, 127.14207], 연구: 553241539, 생활미술: 553410964, 교양: 553412521,
			사범1관: 553421018, 교정: 553421016, 외상관: 553421017, '체육(신관)': 553252438,
			문체관: 555388871, 음악: 553420978, 무용: 553420979, 인문: 553186227,
			무용실습동: 553420981, 운동장본부석: 557268268,
			// Official location marker on https://keti.kongju.ac.kr/ko/intro/direction
			우정: [36.467924, 127.140072]
		}
	},
	{
		way: 122254432, bbox: [36.84829, 127.14673, 36.85519, 127.15601], move: [-0.38, -0.001],
		label: ['천안캠퍼스', 'Cheonan', 36.84894, 127.1502],
		halls: {
			'1공': 996525108, '2공': 478627036, '3공': 468678896, '4공': 478627026, '5공': 478627022,
			'6공': 478627024, '7공': 478627030, '8공': 478627018, '9공': 478627017, '10공': 478627001,
			// https://camp2.kongju.ac.kr/M02099/12660/subview.do
			기초: [36.853, 127.1517163], 금형열처리지원관: 477999678, 공장동: 477999677, '체육(천안)': 477999676
		}
	},
	{
		way: 334484496, bbox: [36.6647, 126.85446, 36.67397, 126.86756], move: [-0.204, 0.291],
		label: ['예산캠퍼스', 'Yesan', 36.669, 126.8583],
		halls: { 본관: 556900508, 산업: 556900507, 생명: 556900509, '체육(예산)': 556897482 }
	}
];

drawSites(sites, {
	bbox: [36.46, 127.135, 36.475, 127.16], margin: 90, blocks: { 학군: [32, 13], 우정: [33, 12], 기초: [45, 24] }
}, (code) => BUILDINGS[code], process.argv[2], new URL('./campus.ts', import.meta.url));
