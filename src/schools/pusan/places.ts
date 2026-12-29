import type { Place } from '../school.ts';

/**
 * The buildings of the campus in Jangjeon-dong by their numbers, which rooms begin with, as the university's campus map has
 * them: https://www.pusan.ac.kr/kor/CMS/Contents/Contents.do?mCode=MN212
 */
export const BUILDINGS: Record<string, readonly [ko: string, en: string]> = {
	101: ['MEMS/NANO 클린룸동', 'MEMS/NANO Clean Room Building'],
	102: ['IT관', 'Information Technology Building'],
	103: ['제12공학관', 'Engineering Building 12'],
	105: ['제3공학관(융합기계관)', 'Engineering Building 3'],
	106: ['효원문화회관', 'Hyowon Hall'],
	107: ['제8공학관(항공관)', 'Engineering Building 8'],
	108: ['제9공학관(기전관)', 'Engineering Building 9'],
	110: ['에너지분야 실험실', 'Energy Systems Laboratory'],
	201: ['제6공학관(컴퓨터공학관)', 'Engineering Building 6'],
	202: ['운죽정', 'Woonjukjeong'],
	205: ['대학본부', 'Main Administration Building'],
	206: ['제11공학관(조선해양공학관)', 'Engineering Building 11'],
	207: ['제10공학관(특성화공학관)', 'Engineering Building 10'],
	208: ['기계기술연구동', 'Mechanical Technology Center'],
	209: ['상남국제관', 'Sangnam International House'],
	210: ['언어교육원', 'International Language Institute'],
	211: ['보육종합센터', 'Child Care Center'],
	301: ['구조실험동', 'Engineering Testing Building'],
	302: ['토조실험동', 'Geotechnical Engineering Laboratory'],
	303: ['기계관', 'Mechanical Engineering Building'],
	306: ['인문관', 'Humanities Building'],
	307: ['인문대교수연구동', 'Humanities Faculty Office Building'],
	308: ['제1물리관', 'Physics Building 1'],
	309: ['제2물리관', 'Physics Building 2'],
	310: ['문창회관', 'Moonchang Hall'],
	311: ['공동연구기기동', 'Research and Laboratory Building 2'],
	312: ['공동실험실습관', 'Core Research Facilities Building'],
	313: ['자연대 연구실험동', 'Research and Laboratory Building'],
	314: ['정보화교육관', 'Information Technology Education Center'],
	401: ['건설관', 'Construction Building'],
	403: ['10.16기념관', '10.16 Memorial Hall'],
	405: ['제2공학관(재료관)', 'Engineering Building 2'],
	406: ['제7공학관(화공관)', 'Engineering Building 7'],
	407: ['선박예인수조연구동', 'PNU Model Basin'],
	408: ['제5공학관(유기소재관)', 'Engineering Building 5'],
	409: ['교수회관', 'Professors\' Hall'],
	410: ['선박충격·피로·도장시험연구동', 'Impact Load Research Building'],
	412: ['박물관 A', 'PNU Museum A'],
	413: ['박물관 B', 'PNU Museum B'],
	414: ['지구관', 'Earth Science Building'],
	415: ['샛벌회관', 'Saetbeol Hall'],
	416: ['생물관', 'Biology Building'],
	417: ['제1사범관', 'Education Building 1'],
	418: ['제2교수연구동', 'Faculty Office Building 2'],
	419: ['금정회관', 'Geumjeong Hall'],
	420: ['새벽벌도서관', 'Saebyeokbeol Library'],
	421: ['사회관', 'Social Sciences Building'],
	422: ['성학관', 'Seonghak Hall'],
	501: ['첨단과학관', 'Advanced Science Building'],
	503: ['약학관', 'Pharmacy Building'],
	506: ['효원산학협동관', 'Hyowon Industry-University Cooperation Building'],
	507: ['인덕관', 'Indeok Hall'],
	508: ['산학협동관', 'Industry-University Cooperation Building'],
	509: ['박물관 별관', 'PNU Museum Annex'],
	510: ['중앙도서관', 'Central Library'],
	511: ['간이체육관', 'Gymnasium'],
	514: ['경영관', 'Business Building'],
	515: ['중앙도서관 및 AX·정보화혁신본부', 'Central Library and Information Technology Center'],
	516: ['경제통상관', 'Economics and International Trade Building'],
	601: ['예술관', 'Arts Building'],
	602: ['생활과학관 강의동', 'Human Ecology Building'],
	603: ['생활과학관 연구동', 'Human Ecology Laboratory Building'],
	605: ['학군단', 'ROTC'],
	606: ['화학관', 'Chemistry Building'],
	607: ['수학관·공동연구소동', 'Mathematics and Research Complex'],
	608: ['제2법학관', 'Law Building 2'],
	609: ['법학관', 'Law Building'],
	701: ['제2사범관', 'Education Building 2'],
	702: ['조소실', 'Sculpture Studio'],
	703: ['미술관', 'Fine Arts Building'],
	704: ['조형관', 'Plastic Arts Building'],
	705: ['경암체육관 교수연구동', 'Kyungam Gymnasium Faculty Research Center'],
	706: ['경암체육관', 'Kyungam Gymnasium'],
	707: ['음악관', 'Music Building'],
	708: ['학생회관', 'Student Union Building'],
	709: ['과학기술연구동', 'Science and Technology Building'],
	711: ['효원재', 'Hyowonjae'],
	712: ['웅비관 A동', 'Woongbee Hall A'],
	713: ['웅비관 B동', 'Woongbee Hall B'],
	714: ['진리관 관리동', 'Jilli Hall Management Building'],
	715: ['진리관 가동', 'Jilli Hall Ga'],
	716: ['진리관 나동', 'Jilli Hall Na'],
	717: ['진리관 다동', 'Jilli Hall Da']
};

/** Those on the other campuses that have courses, by the campus guide on the same page. */
const ELSEWHERE: Record<string, string> = {
	양산Y01: '경암의학관',
	양산Y02: '치의학전문대학원',
	양산Y03: '한의학전문대학원',
	양산Y04: '간호대학',
	양산Y09: '나래관',
	양산Y15: '첨단의생명융합센터',
	양산Y17: '경암공학관',
	밀양M02: '나노과학기술관',
	밀양M03: '생명자원과학관',
	밀양M09: '공동실험실습관'
};

/** The name without what is in brackets, "제6공학관" for "제6공학관(컴퓨터공학관)". */
const plain = (name: string) => name.replace(/\s*\(.*/, '');

const NAMES = Object.entries(BUILDINGS)
	.flatMap(([code, names]) => names.flatMap((name) => [name, plain(name)]).map((name) => ({ code, name })))
	.sort((a, b) => b.name.length - a.name.length);

/** The room after the building: "204", "11301-1", "B103", "L(B)101". */
const ROOM = /^[\s-]*((?:L\(B\))?[A-Z]?\d[\dA-Z]*(?:-\d+)?)(?:호(?!관))?(?=$|\s)/;

/** Reads "306-204", "306-204 (인문관)" and, from a custom entry, "인문관 204호" or "306동 204호". */
export function building(line: string): Place | null {
	const text = line.trim();
	const [, number] = /^(\d{3})(?=[-동]|$|\s\()/.exec(text) ?? [];
	if (number) {
		const [, room = ''] = ROOM.exec(text.slice(3).replace(/^동/, '')) ?? [];
		return BUILDINGS[number] ? { code: number, room } : null;
	}
	for (const { code, name } of NAMES) {
		const after = text.slice(name.length);
		if (!text.startsWith(name)) continue;
		const [, room = ''] = ROOM.exec(after) ?? [];
		if (room || !after) return { code, room };
	}
	return null;
}

/** A room as the English catalogs have it: "306-204 (Humanities Building)" and "Yangsan Y15-314". */
export function englishPlace(room: string): string {
	const found = /^\d{3}-/.test(room) && building(room);
	return found ? `${room} (${BUILDINGS[found.code][1]})` : room.replace(/^양산(?=Y\d)/, 'Yangsan ').replace(/^밀양(?=M\d)/, 'Miryang ');
}

/** Adds the building if it is not there: "306-204" is "306-204 (인문관)". */
export function fullPlace(where: string): string {
	return where.split('\n').map((line) => {
		const text = line.trim();
		const [, code] = /^(\d{3}|양산Y\d\d|밀양M\d\d)-\S+$/.exec(text) ?? [];
		const name = code && (BUILDINGS[code]?.[0] ?? ELSEWHERE[code]);
		return name ? `${text} (${plain(name)})` : text;
	}).join('\n');
}

/** "306-204", without the building. */
export const shortPlace = (line: string) => line.trim().replace(/(?<=\S)\s*\([^)]*\)$/, '');
