import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';

interface Named {
	/** As the university's campus map has them. */
	ko: string;
	en: string;
	/** `ko` as a label on the map and on timetable blocks. */
	short?: string;
	/** What else the catalogs call it. */
	also?: string;
}

/** The buildings on the campus map by the university's codes, which the English catalogs write before a room. */
export const BUILDINGS: Record<string, Named> = {
	101: { ko: '본관', en: 'Main Building' },
	102: { ko: '중앙도서관(대학원)', en: 'Graduate School', short: '대학원' },
	103: { ko: '문과대학(서관)', en: 'College of Liberal Arts Building(West Hall)', short: '서관' },
	105: { ko: '사범대학 본관', en: 'College of Education Building 1', short: '사대본관' },
	106: { ko: '강당', en: 'Auditorium' },
	108: { ko: '우당교양관', en: 'Woodang Hall', short: '교양관' },
	109: { ko: '한투스퀘어(학생회관)', en: 'KIH Square Student Union', short: '학생회관' },
	110: { ko: '사범대학 신관', en: 'College of Education Building 2', short: '사대신관' },
	112: { ko: '아세아문제연구원', en: 'Asiatic Research Institute (ARI)' },
	115: { ko: '경영본관', en: 'Business School Main Building' },
	116: { ko: '중앙도서관(신관)', en: 'Main Library', short: '중앙도서관' },
	130: { ko: '법학관(구관)', en: 'College of Law Annex', short: '법학구관', also: '법학관구관' },
	131: { ko: '상남정경관', en: 'Sangnam Political Science & Economics Building', short: '정경관' },
	132: { ko: '체육생활관', en: 'Sports and Fitness Center' },
	133: { ko: '인촌기념관', en: 'Inchon Memorial Hall' },
	135: { ko: '교우회관', en: 'Alumni Hall' },
	136: { ko: '본관부속사무실', en: 'Main Building Annex', short: '본관부속' },
	137: { ko: '4.18기념관', en: '4.18 Memorial Hall' },
	138: { ko: '국제관', en: 'International Studies Building' },
	139: { ko: '법학관(신관)', en: 'College of Law Building', short: '법학신관', also: '법학관신관' },
	140: { ko: '라이시움(평생교육원)', en: 'Lyceum Building', short: '라이시움' },
	142: { ko: 'LG-POSCO경영관', en: 'LG-POSCO Hall', short: 'L-P' },
	143: { ko: '타이거플라자', en: 'Tiger Plaza Building' },
	144: { ko: '백주년기념삼성관/박물관', en: 'Centennial Memorial Samsung Hall / Korea University Museum', short: '백주년기념관' },
	145: { ko: '해송법학도서관', en: 'Haesong Law Library', short: '해송도서관' },
	146: { ko: '동원글로벌리더십홀', en: 'Dongwon Global Leadership Hall', short: '동원홀' },
	147: { ko: '청산MK문화관', en: 'Chungsan MK Cultural Hall' },
	148: { ko: '운초우선교육관', en: 'Uncho-Useon Hall', short: '교육관' },
	149: { ko: '미디어관', en: 'Media Building' },
	150: { ko: 'CJ법학관', en: 'CJ Law Hall' },
	151: { ko: '현대자동차경영관', en: 'Hyundai Motor Hall', short: '현차관' },
	152: { ko: 'SK미래관', en: 'SK Future Hall' },
	153: { ko: '파이빌99', en: 'π-Ville99', short: '파이빌' },
	154: { ko: '한국어교육관', en: 'Korean Education Center' },
	155: { ko: '수당삼양패컬티하우스', en: 'Sudang Samyang Faculty House', short: '패컬티하우스' },
	208: { ko: '생명과학관(서관)', en: 'College of Life Science & Biotechnology - West Building', short: '생명서관' },
	214: { ko: '송현스퀘어(애기능학생회관)', en: 'Songhyun Square Student Union', short: '송현스퀘어' },
	216: { ko: '과학도서관', en: 'Science & Engineering Library', short: '과도관' },
	220: { ko: '기초과학관', en: 'Korea Basic Science Institute Seoul Center' },
	223: { ko: '제2실험관', en: 'Laboratory Building 2' },
	240: { ko: '공학관', en: 'Engineering Building' },
	241: { ko: '산학관', en: 'Techno Complex' },
	242: { ko: '아산이학관', en: 'College of Science Building' },
	243: { ko: '애기능생활관', en: 'Aegineung Student Center' },
	244: { ko: '환경실험관', en: 'Environmental Laboratory Building' },
	245: { ko: '생명과학관(동관)', en: 'College of Life Science & Biotechnology - East Building', short: '생명동관' },
	246: { ko: '창의관', en: 'Innovation Building' },
	248: { ko: 'CJ식품안전관', en: 'CJ Food Safety Research Center', short: '식품안전관' },
	249: { ko: '미래융합기술관', en: 'Center for Future Converging Technology', short: '미래융합관' },
	250: { ko: '로봇융합관', en: 'Robot Convergence Building' },
	251: { ko: '우정정보관', en: 'Woojung Hall of Informatics', also: '정보통신관' },
	252: { ko: '하나과학관', en: 'Hana Science Hall' },
	253: { ko: '신공학관', en: 'New Engineering Building' },
	254: { ko: '메디힐지구환경관', en: 'Mediheal EES Center', short: '지구환경관' },
	255: { ko: '정운오 IT·교양관', en: 'Jung Woonoh IT & General Education Center', short: 'IT교양관', also: '정운오IT교양관' },
	301: { ko: '의과대학 제1의학관', en: 'College of Medicine Medical Building 1', short: '제1의학관' },
	303: { ko: '의학도서관', en: 'Medical Library' },
	310: { ko: '남학생동(1동)', en: 'Anam Men\'s Residence Hall 1', short: '남학생동 1동' },
	311: { ko: '관리동', en: 'Anam Residence Management Building' },
	312: { ko: '남학생동(2동)', en: 'Anam Men\'s Residence Hall 2', short: '남학생동 2동' },
	313: { ko: '여학생동', en: 'Anam Women\'s Residence Hall' },
	315: { ko: '안암학사 고시동', en: 'Residence Hall for Special Purposes', short: '고시동' },
	318: { ko: '어린이집(차고·창고)', en: 'Child Care Center (garage · storage)', short: '어린이집' },
	319: { ko: 'R&D센터', en: 'R&D Center', also: 'RnD센터' },
	320: { ko: '아이스링크', en: 'Ice Rink' },
	321: { ko: '민족문화관', en: 'Korean Studies Hall' },
	322: { ko: '학군단', en: 'R.O.T.C Building' },
	324: { ko: 'CJ인터내셔널하우스', en: 'CJ International House', short: 'CJ하우스' },
	325: { ko: '프런티어관', en: 'Frontier Hall' },
	327: { ko: '화정체육관', en: 'Hwajeong Tiger Dome' },
	330: { ko: '안암병원 장례식장', en: 'Korea University Anam Hospital Funeral Center', short: '장례식장' },
	340: { ko: '의료원(안암병원)', en: 'Korea University Anam Hospital', short: '안암병원' },
	351: { ko: '의과대학 본관', en: 'College of Medicine Main Building', short: '의대본관' },
	352: { ko: '우정간호학관', en: 'College of Nursing Woojung Hall', short: '간호학관' },
	353: { ko: '안암글로벌하우스', en: 'Anam Global House', short: '글로벌하우스' },
	354: { ko: '의과대학 문숙의학관', en: 'College of Medicine Moonsook Medical Building', short: '문숙의학관' },
	355: { ko: '안암인터내셔널하우스', en: 'Anam International House', short: '인터내셔널하우스' }
};

const labelOf = (code: string) => BUILDINGS[code].short ?? BUILDINGS[code].ko;

/** Every way to write a building in Korean, longest first. */
const NAMES = Object.entries(BUILDINGS)
	.flatMap(([code, { ko, short, also }]) => [ko, short, also].flatMap((name) => (name ? [{ code, name }] : [])))
	.sort((a, b) => b.name.length - a.name.length);

/** "142-206" of the English catalogs, also as "142 206" or without a room in a custom entry. */
const CODED = /^(\d{3})동?(?:[\s-]+([A-Z]?\d[\dA-Z]*)호?(?![^\s(])|$)/i;

/** The number in "B109호-전산실습실" and "지하 125호", which is B125. */
const ROOM = /^\s*(지하\s*)?([A-Z]?\d[\dA-Z]*)(?=호|[^\dA-Z]|$)/i;

/** Reads "L-P 206호", "LG-POSCO경영관 206호" and "142-206". */
function read(line: string) {
	const text = line.trim();
	const coded = CODED.exec(text);
	if (coded && BUILDINGS[coded[1]]) return { code: coded[1], room: coded[2] ?? '', coded: true, rest: text.slice(coded[0].length) };
	const found = NAMES.find(({ name }) => text.startsWith(name) && /^(?:$|\P{L}|[A-Z]\d)/u.test(text.slice(name.length)));
	const rest = found ? text.slice(found.name.length).trim() : text;
	const [, basement, number = ''] = ROOM.exec(rest) ?? [];
	return { code: found?.code, room: found ? (basement ? 'B' : '') + number : '', coded: false, rest };
}

/** The label on the map: the usual name in Korean, and the code in English, as the catalogs have it. */
export const buildingName = (code: string, locale: Locale) => (locale === 'ko' && BUILDINGS[code] ? labelOf(code) : code);

/** Writes the building out: "L-P 206호" is "LG-POSCO경영관 206호", and "142-206" is "142-206 (LG-POSCO Hall)". */
export function fullPlace(where: string): string {
	return where.split('\n').map((line) => {
		const { code, coded, rest } = read(line);
		if (!code) return line.trim();
		if (!coded) return `${BUILDINGS[code].ko} ${rest}`.trim();
		return rest ? line.trim() : `${line.trim()} (${BUILDINGS[code].en})`;
	}).join('\n');
}

/** "생명과학관(서관) 201호" is "생명서관 201", which still fits on a phone, and "142-206 (LG-POSCO Hall)" is "142-206". */
export function shortPlace(line: string): string {
	const { code, room, coded, rest } = read(line);
	if (!code) return line.trim();
	return coded ? [code, room].filter(Boolean).join('-') : [labelOf(code), room || rest].filter(Boolean).join(' ');
}

export function building(line: string): Place | null {
	const { code, room } = read(line);
	return code ? { code, room } : null;
}
