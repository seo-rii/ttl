/** Departments that have a usual short name, or stay too long without their endings. */
const DEPARTMENTS: Record<string, string> = {
	// Humanities, social sciences and education
	국어국문학과: '국문',
	한문학과: '한문',
	영어영문학과: '영문',
	독어독문학과: '독문',
	불어불문학과: '불문',
	중어중문학과: '중문',
	노어노문학과: '노문',
	일어일문학과: '일문',
	서어서문학과: '서문',
	한국사학과: '한국사',
	정치외교학과: '정외',
	통계학과: '통계',
	국제학부: '국제',
	글로벌한국융합학부: '글한융',
	글로벌엔터테인먼트학부: '글엔터',
	디자인조형학부: '디조',
	법학전문대학원: '로스쿨',
	국어교육과: '국교',
	영어교육과: '영교',
	수학교육과: '수교',
	지리교육과: '지교',
	역사교육과: '역교',
	가정교육과: '가교',
	체육교육과: '체교',

	// Sciences and engineering
	지구환경과학과: '지환',
	화공생명공학과: '화생공',
	신소재공학부: '신소재',
	건축사회환경공학부: '건사환',
	산업경영공학부: '산경공',
	전기전자공학부: '전전',
	융합에너지공학과: '융에공',
	차세대통신학과: '차통',
	사이버국방학과: '사국',
	스마트보안학부: '스보',
	스마트모빌리티학부: '스모빌',
	인공지능학과: '인공지능',
	데이터과학과: '데과',
	환경생태공학부: '환생공',
	식품자원경제학과: '식자경',
	생명공학부: '생공',
	생명과학대학: '생과대',

	// Medicine and health
	의예과: '의예',
	바이오의공학부: '바의공',
	바이오시스템의과학부: '바시의',
	보건환경융합과학부: '보환융',
	보건정책관리학부: '보정관',

	// Interdisciplinary majors and everything else
	문과대학: '문과대',
	이과대학: '이과대',
	공과대학: '공대',
	학부대학: '학부대',
	인문학과문화산업: '문화산업',
	인문학과정의: '인문정의',
	인문사회디지털: '인문디지털',
	인문사회디지털콘텐츠: '인문콘텐츠',
	패션디자인및머천다이징: '패션',
	다문화한국어교육: '다문화',
	통일과국제평화: '통일평화',
	소프트웨어벤처: 'SW벤처',
	메디컬융합공학: '메디컬',
	의료인문학: '의료인문',
	차세대반도체: '차반도체',
	개인정보보호: '개인정보',
	에코스마트시티: '에코시티',
	에너지신산업: '에너지신',
	뇌인지과학: '뇌인지',
	학생군사교육단: '학군단',
	현장실습지원센터: '현장실습'
};

/** "경영" for "경영학과", and "기후변화" for "기후변화융합전공". */
export function shortDept(name: string): string {
	const field = name.replace(/\s*융합전공$/, '');
	return DEPARTMENTS[field] ?? /^(.{2,}?)(?:과학부|과학과|공학부|공학과|학부|학과|대학|과|팀)$/.exec(field)?.[1] ?? field;
}

const TYPES: Record<string, string> = {
	전공필수: '전필',
	전공선택: '전선',
	학문의기초: '학문기초',
	학부공통: '공통',
	'교직(비사대)': '교직',
	군사학: '군사',
	'Academic Foundations': 'Foundations',
	'Undergraduate Common': 'Common',
	'Teacher Education': 'Teaching',
	'Teacher Education(Non Education Majors)': 'Teaching',
	'Military Studies': 'Military'
};

/** "전필" for "전공필수", and "Teaching" for "Teacher Education". */
export const shortType = (type: string) => TYPES[type] ?? type;
