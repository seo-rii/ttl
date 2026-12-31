/**
 * node src/schools/yonsei/draw.ts <overpass-directory>
 *
 * Save the scripts/campus.ts Overpass query for each bbox as s<boundary id>.json.
 * For Sinchon include way(369559505); in the query for the medical campus.
 * Songdo is a separate inset to the right; the gap isn't a walking distance.
 * Halls are OSM outlines or official marker coordinates for multipolygons.
 *
 * https://www.yonsei.ac.kr/campusMap/sc/view.do?srchCampsFilter=sc
 * https://www.yonsei.ac.kr/campusMap/sc/view.do?srchCampsFilter=kj
 * https://mba.yonsei.ac.kr/ysb/news/notice.do?articleNo=54494&attachNo=17527&mode=download#page=63
 */
import { drawSites, type Site } from '../../../scripts/multi-campus.ts';
import { BUILDINGS } from './places.ts';

const sites: Site[] = [
	{
		relation: 18619603, bbox: [37.5603, 126.9302, 37.5739, 126.9454], move: [0, 0],
		otherAreas: ['way/369559505'],
		label: ['신촌캠퍼스', 'Sinchon', 37.560514, 126.936842],
		halls: {
			외: 246156112, 위: 246156119, 상본: 242897922, 상별: 242897923, 경영: [37.5649, 126.939],
			과: 222843398, 과S: [37.563542, 126.934565], 공A: 205583531, 공B: 256932940,
			공C: 224955691, 공D: 553898005, 석: 421415363, 신: 246156121, 연: 245623759,
			광: 468614722, 음: 429077789, '음(B)': 429077790, 삼: 256934222, 교: [37.56678, 126.937454],
			체: 421415365, 스포츠: 1499516893, 백: 256933753, 아: 246156116, 빌: 245623193,
			루: 429249499, 새천: 216487503, 유: 246156111, 이윤재: 1178743320, 노천: 1444457411,
			의대: [37.561053, 126.93964], 의대종합: 429249489, 간호: 429249494, 치대: 429249493,
			공학원: 218430716, 첨: 1494935775, 성: 246156117, 중입자: 1178727816,
			학술: 1595869114, 학군단: 421415359, KLI: 371403603, 체육관: 421415366,
			// The campus marker above the underground Global Lounge in Baekyang Nuri.
			// https://space.yonsei.ac.kr/popup.php?uid=34
			백양누리: [37.563093, 126.936749, 0],
			운동장: 553145594, 야구장: 421415364, 테니스장: 429077768
		}
	},
	{
		way: 314908138, bbox: [37.379, 126.6651, 37.3861, 126.6755], move: [0.181, 0.281],
		label: ['국제캠퍼스', 'International · Songdo', 37.380833, 126.667942],
		halls: {
			I자A: [37.382691, 126.669272], I자B: 377561217,
			I진A: 377561221, I진B: 377561222, I진C: 478869585, I진D: 478869584,
			I지C: 1098131937, I종: 478869586, I크: 479492300, I운동장: 318811185,
			// 801, approximate footprint from the research center's directions.
			// https://knibrt.com/fro_end/html/dep_01/1620.php
			// https://knibrt.com/fro_end/html/dep_06/6100.php?bbs_idx=3707&smode=view
			I제: [37.37944, 126.67218],
			// Approximate court footprint at marker 205, next to the field.
			// https://www.yonsei.ac.kr/sc/362/subview.do
			I테니스장: [37.384556, 126.669546, 0]
		}
	}
];

drawSites(sites, { bbox: [37.558, 126.93, 37.574, 126.956], margin: 98, blocks: { I테니스장: [33, 19], I제: [38, 36] } },
	(code) => BUILDINGS[code], process.argv[2], new URL('./campus.ts', import.meta.url));
