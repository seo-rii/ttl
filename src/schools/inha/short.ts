/** Departments and fields that have a usual short name, or stay too long without their endings. */
const DEPARTMENTS: Record<string, string> = {
	// Engineering, software and bio
	항공우주공학과: '항공우주',
	산업경영공학과: '산업공학',
	화학공학과: '화공',
	건축공학: '건축공학',
	전기전자공학부: '전전',
	이차전지융합학과: '이차전지',
	첨단이차전지공학: '첨단전지',
	특성화이차전지공학: '특성화전지',
	반도체시스템공학과: '반도체',
	미래자동차공학: '미래차',
	스마트미래도시: '미래도시',
	데이터사이언스학과: '데이터',
	스마트모빌리티공학과: '모빌리티',
	디자인테크놀로지학과: '디자인테크',
	'연계전공(SCSC)': 'SCSC',
	'AI 바이오공정융합': '바이오공정',
	첨단바이오의약학과: '첨단바이오',

	// Natural sciences, business, humanities, social sciences and arts
	생명과학과: '생명과학',
	해양과학과: '해양과학',
	스포츠과학과: '스포츠',
	파이낸스경영학과: '파이낸스',
	정치외교학과: '정외',
	기후위기대응: '기후위기',
	미디어커뮤니케이션학과: '미디어',
	일본언어문화학과: '일본언어',
	영미유럽인문융합학부: '영미유럽',
	영어영문학: '영문',
	프랑스언어문화: '프랑스',
	문화콘텐츠문화경영학과: '문화콘텐츠',

	// Future convergence, international and interdisciplinary programmes
	소프트웨어융합공학과: 'SW융합',
	메카트로닉스공학과: '메카트로',
	반도체산업융합학과: '반도체산업',
	국제한국언어문화학: '한국언어',
	미래융합모빌리티: '융합모빌',
	AI융합데이터: 'AI데이터',
	'글로벌e-Commerce': '이커머스',
	'글로벌컬처&미디어융합': '컬처미디어',
	빅데이터사회과학: '빅데이터',
	심리테크놀로지: '심리테크',
	스마트팩토리: '팩토리',

	// Schools of undeclared students and lists of general courses
	공학융합학부: '공학융합',
	경영융합학부: '경영융합',
	인문융합학부: '인문융합',
	프런티어창의대학: '프런티어',
	'비사대교직/군사학': '교직·군사',
	인하공학교육혁신센터: '공학교육',
	'E-Learning': '이러닝'
};

/** "기계" for "기계공학과", and "항공드론" for "항공우주공학과 / 항공드론". */
export function shortDept(name: string): string {
	const field = name.split(' / ').pop()!;
	return DEPARTMENTS[field] ?? /^(.{2,}?)(?:융합학부|공학과|공학부|공학|학부|학과|학|과)$/.exec(field)?.[1] ?? field;
}

/** In Korean, as the course list has them above its search. */
const TYPES: Record<string, string> = {
	전공필수: '전필',
	전공선택: '전선',
	교양필수: '교필',
	교양선택: '교선',
	교직과정: '교직',
	일반선택: '일선',
	'Major-Required': 'Major Required',
	'Major-Elective': 'Major Elective',
	'Major-Foundation': 'Major Foundation',
	'General Education-Required': 'GE Required',
	'General Education-Elective': 'GE Elective',
	'Teacher Certificate Program': 'Teaching'
};

/** "전필" for "전공필수", and "Teaching" for "Teacher Certificate Program". */
export const shortType = (type: string) => TYPES[type] ?? type;
