import type { Locale } from '../../lib/core/preferences.ts';
import type { Place } from '../school.ts';

const hall = (ko: string, en: string, abbr: string, ...aliases: string[]) => ({ ko, en, abbr, aliases });

/** 수강편람 강의동 안내 and the bilingual codes in the portal's classroom column. */
export const BUILDINGS: Record<string, ReturnType<typeof hall>> = {
	외: hall('외솔관', 'Oesol Hall', 'OSH'),
	위: hall('위당관', 'Widang Hall', 'WDH'),
	상본: hall('대우관 본관', 'Daewoo Hall', 'DWHM', '대우관(본관)', '대우관본관', '대우관'),
	상별: hall('대우관 별관', 'Daewoo Hall Annex', 'DWHA', '대우관(별관)', '대우관별관', '대별'),
	경영: hall('경영관', 'School of Business', 'BizH'),
	과: hall('과학관', 'Science Hall', 'SciH'),
	과S: hall('과학원', 'Science Research Center', 'SRC'),
	공A: hall('제1공학관', 'Engineering Hall I', 'EngHA'),
	공B: hall('제2공학관', 'Engineering Hall II', 'EngHB'),
	공C: hall('제3공학관', 'Engineering Hall III', 'EngHC'),
	공D: hall('제4공학관', 'Engineering Hall IV', 'EngHD'),
	공학원: hall('공학원', 'Engineering Research Park', 'ERP'),
	첨: hall('첨단과학기술연구관', 'Advanced Science and Technology Center', '', '첨단과학관'),
	석: hall('GS칼텍스산학협력관', 'GS Caltex Research Hall', '', 'GS칼텍스 산학협력관'),
	신: hall('원두우신학관', 'Theology Hall', 'TheoH', '신학관'),
	연: hall('연희관', 'Yeonhui Hall', 'YHH', 'Yeonhi Hall'),
	광: hall('광복관', 'Gwangbok Hall', ''),
	음: hall('음악관', 'College of Music', 'Mus', '음(A)', '음A', '음악관 A', '음악관A', 'Mus(A)'),
	'음(B)': hall('음악관 B', 'College of Music B', 'Mus(B)', '음B', '음악관B'),
	중입자: hall('미래관(중입자치료센터)', 'Mirae Hall', '', '중입자치료센터', '미래관'),
	삼: hall('삼성관', 'Samsung Hall', 'SSH'),
	교: hall('교육과학관', 'Education Sciences Hall', 'Edu'),
	체: hall('체육교육관', 'Physical Education Center', 'PEC'),
	체육관: hall('체육관', 'Gymnasium', 'Gym'),
	스포츠: hall('스포츠과학관', 'Sports Science Complex', 'Spo', '스'),
	운동장: hall('대운동장', 'Main Field', '', '운동장(신촌)'),
	야구장: hall('야구장', 'Baseball Field', ''),
	테니스장: hall('테니스장', 'Tennis Courts', ''),
	백: hall('백양관', 'Baekyang Hall', 'BYH'),
	백양누리: hall('백양누리', 'Baekyang Nuri', ''),
	아: hall('아펜젤러관', 'Appenzeller Hall', 'APZH'),
	빌: hall('빌링슬리관', 'Billingsley Hall', 'BilHall'),
	루: hall('루스채플', 'Luce Chapel', ''),
	새천: hall('새천년관', 'New Millennium Hall', 'NMH'),
	유: hall('유억겸기념관', 'Yu Eok-Gyeom Memorial Hall', 'YEGH'),
	성: hall('성암관', 'Seongam Hall', ''),
	이윤재: hall('이윤재관', 'Lee Youn Jae Hall', 'LeeYounJae'),
	노천: hall('노천극장', 'Amphitheater', ''),
	학술: hall('연세·삼성 학술정보관', 'Yonsei-Samsung Library', '', '학술정보관'),
	학군단: hall('학군단', 'ROTC', 'ROTC'),
	KLI: hall('한국어학당', 'Korean Language Institute', 'KLI', 'KLI-'),
	의대: hall('의과대학 본관', 'College of Medicine', 'Med', '의과대학'),
	의대종합: hall('의료원 종합관', 'Medical Center Administration Building', '', '의대 종합관', '의대종합관', '연세의료원 종합관'),
	간호: hall('간호대학', 'College of Nursing', '', '간호대'),
	치대: hall('치과대학', 'College of Dentistry', ''),
	I자A: hall('자유관 A', 'Libertas Hall A', 'ILHA', '자유관A'),
	I자B: hall('자유관 B', 'Libertas Hall B', 'ILHB', '자유관B'),
	I진A: hall('진리관 A', 'Veritas Hall A', 'IVHA', '진리관A'),
	I진B: hall('진리관 B', 'Veritas Hall B', 'IVHB', '진리관B'),
	I진C: hall('진리관 C', 'Veritas Hall C', 'IVHC', '진리관C'),
	I진D: hall('진리관 D', 'Veritas Hall D', 'IVHD', '진리관D'),
	I지C: hall('지혜관 C', 'Wisdom Hall C', 'IWHC', '지혜관C'),
	I제: hall('제약바이오융합연구센터', 'Biopharma Research Center', 'IBC'),
	I종: hall('종합관', 'Vision Hall', 'IVH'),
	I크: hall('크리스틴채플', 'Christine Chapel', '', '크리스틴 채플'),
	I운동장: hall('국제캠퍼스 운동장', 'International Campus Field', 'YIC Field'),
	I테니스장: hall('국제캠퍼스 테니스장', 'International Campus Tennis Courts', '')
};

/** Named rooms share the outline of their host, including 원일한홀 in 루스채플. */
const rooms = [
	['루', '원', '원일한홀', 'Won Il-Han Hall'],
	['음(B)', '윤주용홀', '윤주용홀', 'Youn JooYong Hall'],
	['백', '백양관강당', '강당', 'Auditorium'],
	['백양누리', '글로벌라운지', '글로벌라운지', 'Global Lounge'],
	// https://summer.yonsei.ac.kr/summer/notice/notice.do?articleNo=448728&attachNo=191704&mode=download#page=3
	['백양누리', 'IBK기업은행홀', 'IBK기업은행홀 B145', 'IBK Hall B145'],
	['백양누리', '곽정환홀', '곽정환홀 B146', 'Kwak Joung-Hwan Challenge Hall B146'],
	['백양누리', '라제건홀', '라제건홀 B147', 'Jake Jeh Gun Lah Hall B147'],
	['공C', '공학관강당', '강당', 'Auditorium'],
	['경영', '용재홀', '용재홀', 'Yongjae Hall'],
	['경영', '경영B103(용재홀)', 'B103(용재홀)', 'B103 (Yongjae Hall)'],
	['석', '석산홀세미나실', '석산홀 세미나실', 'Seoksan Hall Seminar Room'],
	['신', '신예배실', '예배실', 'Chapel'],
	['I크', 'I크대예배실', '대예배실', 'Main Sanctuary'],
	['노천', '노천극장 제3연습실', '제3연습실', 'Practice Room 3'],
	['학군단', '학군단 제1강의실', '제1강의실', 'Lecture Room 1'],
	['체', '수영장(신촌)', '수영장', 'Swimming Pool'],
	['체', '무용실(체401)', '401', '401'],
	['체', '체조장(체308)', '308', '308'],
	['스포츠', '스포츠(휘트니스센터)', '휘트니스센터', 'Fitness Center'],
	['스포츠', '스포츠(구기장)', '구기장', 'Ball Court'],
	['스포츠', '스포츠(태권도장)', '태권도장', 'Taekwondo Hall'],
	['스포츠', '스포츠(유도장)', '유도장', 'Judo Hall'],
	...[1, 2, 3].map((i) => ['스포츠', '스포츠(다목적실' + i + ')', '다목적실' + i, 'Multipurpose Room ' + i]),
	['테니스장', '테니스장(클레이코트)', '클레이코트', 'Clay Court'],
	['테니스장', '테니스장(하드코트)', '하드코트', 'Hard Court']
];

const names = [
	...Object.entries(BUILDINGS).map(([code, { ko, en, abbr, aliases }]) =>
		({ code, short: code, names: [code, ko, en, abbr, ...aliases], ko: '', en: '' })),
	...rooms.map(([code, short, ko, en]) => ({
		code, short, ko, en,
		names: [short, BUILDINGS[code].ko + ' ' + ko, BUILDINGS[code].en + ' ' + en, ...(code === '루' ? [ko, en] : [])]
	}))
].flatMap(({ names, ...place }) => names.filter(Boolean).map((name) => ({ ...place, name })))
	.sort((a, b) => b.name.length - a.name.length);

const join = (...parts: string[]) => parts.filter(Boolean).join(' ');

function parse(line: string) {
	const label = line.trim().replace(/^\((.+)\)$/, '$1').replace(/^\|(?=[자진지종])/, 'I').replace(/_$/, '');
	const match = names.find(({ name }) => label.startsWith(name));
	if (!match) return null;
	const number = label.slice(match.name.length).trim().replace(/(\d)호(?:강의실)?$/, '$1');
	if (number && !/^[A-Z]*\d+[-~A-Z\d]*$/.test(number)) return null;
	const locale = /[가-힣]/.test(label) ? 'ko' : 'en';
	const { code } = match;
	const hall = BUILDINGS[code];
	const room = join(match[locale], number);
	const full = join(hall[locale], room);
	const short = locale === 'ko' ? match.short + number : hall.abbr && !match.en ? hall.abbr + number : full;
	return { code, room, full, short, en: join(hall.en, match.en, number) };
}

export function building(line: string): Place | null {
	const place = parse(line);
	return place && { code: place.code, room: place.room };
}

export const buildingName = (code: string, locale: Locale) => BUILDINGS[code]?.[locale] ?? code;
export const shortPlace = (line: string) => parse(line)?.short ?? line.trim();
export const fullPlace = (where: string) => where.split('\n').map((line) => parse(line)?.full ?? line.trim()).join('\n');

const translations: Record<string, string> = {
	동영상콘텐츠: 'Pre-recorded lecture',
	'동영상(중복수강불가)': 'Pre-recorded lecture (no overlap)',
	실시간온라인: 'Live online',
	외부: 'Off campus',
	I제207: 'IBC207',
	골프장: 'Golf Course',
	볼링장: 'Bowling Alley'
};

export const englishPlace = (line: string) => translations[line.trim()] ?? parse(line)?.en ?? line.trim();
