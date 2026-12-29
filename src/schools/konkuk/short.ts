/** Departments that have a usual short name, or stay too long without their endings. */
const DEPARTMENTS: Record<string, string> = {
	// Humanities, social sciences and business
	국어국문학과: '국문',
	영어영문학과: '영문',
	중어중문학과: '중문',
	미디어커뮤니케이션학과: '미컴',
	문화콘텐츠학과: '문콘',
	문화미디어학과: '문화미디어',
	정치외교학과: '정외',
	국제무역학과: '국제무역',
	응용통계학과: '응용통계',
	글로벌비즈니스학과: '글로벌비즈',
	국제통상비즈니스학과: '국제통상',
	융합인재학과: '융합인재',
	기술경영학과: '기술경영',
	부동산학과: '부동산',
	전체대학: '전체',

	// Science and engineering
	'건축학전공(5년제)': '건축5년제',
	건축공학전공: '건축공학',
	사회환경공학부: '사환공',
	'기계·로봇·자동차공학부': '기계로봇',
	전기전자공학부: '전전',
	컴퓨터공학부: '컴공',
	'화공·생명·에너지공학부': '화공생명',
	'항공우주·모빌리티공학과': '항공모빌',
	산업경영융합학부: '산업경영',
	산업공학과: '산공',
	재료공학과: '재료',
	생물공학과: '생물공학',
	K뷰티산업융합학과: 'K뷰티',
	KU융합과학기술원: '융합과기원',
	미래에너지공학과: '미래에너지',
	스마트운행체공학과: '운행체',
	화장품공학과: '화장품',
	첨단바이오공학부: '첨단바이오',
	시스템생명공학과: '시스템생명',
	융합생명공학과: '융합생명',
	의생명공학과: '의생명',

	// Life science and veterinary medicine
	상허생명과학대학: '생명대',
	생명과학특성학과: '생명과학',
	동물자원전공: '동물자원',
	식량자원과학과: '식량자원',
	식품과학전공: '식품과학',
	식품유통전공: '식품유통',
	산림조경전공: '산림조경',
	환경보건전공: '환경보건',
	수의예과: '수의예',

	// Education, art and design
	교육공학과: '교육공학',
	영어교육과: '영교',
	일어교육과: '일교',
	수학교육과: '수교',
	음악교육과: '음교',
	체육교육과: '체교',
	커뮤니케이션디자인학과: '커디',
	산업디자인학과: '산디',
	의상디자인학과: '의디',
	리빙디자인학과: '리디',
	AI디자인학과: 'AI디자인',
	현대미술학과: '현대미술',
	매체연기학과: '매체연기',

	// Colleges, and majors of several departments
	상허교양대학: '교양',
	경영대학: '경영대',
	건축대학: '건축대',
	문과대학: '문과대',
	사회과학대학: '사과대',
	부동산과학원: '부동산원',
	국제교류협력팀: '국제교류',
	휴먼ICT연계전공: '휴먼ICT',
	글로벌MICE연계전공: 'MICE',
	인문상담치유연계전공: '상담치유',
	실감미디어공학융합전공: '실감공학',
	실감미디어콘텐츠융합전공: '실감콘텐츠',
	에코스마트시티융합전공: '스마트시티',
	반려동물융합전공: '반려동물'
};

/** "철학" for "철학과", and "컴공" for "컴퓨터공학부". */
export const shortDept = (name: string): string => DEPARTMENTS[name] ?? /^(.{2,}?)(?:공학과|공학부|학부|학과|과|전공)$/.exec(name)?.[1] ?? name;

/** As the course list has them, and shorter forms of the names in the university's English guide. */
const TYPES: Record<string, string> = {
	전공기초: '전기',
	전공필수: '전필',
	전공선택: '전선',
	기초교양: '기교',
	심화교양: '심교',
	기반교양: '반교',
	지정교양: '지교',
	일반선택: '일선',
	융합전공필수: '융필',
	융합전공선택: '융선',
	'Basic General Education': 'Basic GE',
	'Advanced General Education': 'Advanced GE',
	'Fundamental General Education': 'Fundamental GE',
	'Teacher Training': 'Teaching',
	'Convergence Major Compulsory': 'Convergence Compulsory',
	'Convergence Major Elective': 'Convergence Elective'
};

/** "전필" for "전공필수". */
export const shortType = (type: string) => TYPES[type] ?? type;
