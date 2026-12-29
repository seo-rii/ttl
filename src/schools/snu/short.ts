/** Departments whose names have a usual short form, or stay too long without their endings. */
const DEPARTMENTS: Record<string, string> = {
	// Humanities and social sciences
	국어국문학과: '국문',
	중어중문학과: '중문',
	영어영문학과: '영문',
	불어불문학과: '불문',
	독어독문학과: '독문',
	노어노문학과: '노문',
	서어서문학과: '서문',
	아시아언어문명학부: '아언문',
	고고미술사학과: '고미사',
	정치외교학부: '정외',
	언론정보학과: '언정',

	// Sciences and engineering
	'물리·천문학부': '물천',
	수리정보과학과: '수리정보',
	건설환경도시공학부: '건환',
	'전기·정보공학부': '전정',
	컴퓨터공학부: '컴공',
	화학생물공학부: '화생공',
	조선해양공학과: '조선',
	항공우주공학과: '항공',
	에너지자원공학과: '에자공',
	에너지시스템공학부: '에시공',
	원자핵공학과: '원핵',
	공학전문대학원: '공전원',
	미래자동차모빌리티학과: '미래차',
	지능형우주항공시스템: '우주항공',

	// Agriculture and life sciences, human ecology
	농업생명과학대학: '농생대',
	농경제사회학부: '농경사',
	농림생물자원학부: '농림생물',
	식물생산과학부: '식물생산',
	'식품·동물생명공학부': '식동생',
	'바이오시스템·소재학부': '바시소',
	바이오시스템공학과: '바시공',
	'조경·지역시스템공학부': '조지시',
	'생태조경·지역시스템공학부': '생조지',
	응용생물화학부: '응생화',
	산업인력개발학과: '산인개',
	국제농업기술대학원: '국제농업',
	국제농업기술학과: '국제농업',
	블루푸드테크학과: '블루푸드',
	농생명유전체학: '농유전체',
	소비자아동학부: '소아',

	// Medicine and health
	'분자의학 및 바이오제약학과': '분자의학',
	응용바이오공학과: '응바공',
	의료기기산업학과: '의료기기',
	휴먼시스템의학과: '휴먼의학',
	헬스케어융합학과: '헬스케어',
	임상의과학과: '임상의과',
	의과학과: '의과학',
	치의과학과: '치의과학',
	수의과대학: '수의',
	과학기술의학: '과기의학',

	// Everything else
	데이터사이언스학과: '데사',
	데이터사이언스대학원: '데사',
	지능정보융합학과: '지능정보',
	스마트시스템과학과: '스마트',
	융합과학기술대학원: '융과기',
	융합학습과학: '융합학습',
	AI융합교육학과: 'AI교육',
	외국어교육과: '외국어교',
	지구과학교육과: '지구교육',
	법학전문대학원: '로스쿨',
	공기업정책학과: '공기업',
	글로벌환경경영학: '글환경',
	국가정책행정: '국가정책',
	글로벌교육협력: '글로벌교',
	'기술경영·경제·정책': '기경정',
	바이오엔지니어링: '바이오',
	줄기세포생물학: '줄기세포',
	'평화·통일학': '평화통일',
	혁신공유학부: '혁신공유'
};

/** "컴공" for "컴퓨터공학부", and for most others the name without its ending: "수리" for "수리과학부". */
export function shortDept(name: string): string {
	const field = name.replace(/^(?:협동과정|연합전공|연계전공|교직연합전공)\s+/, '').replace(/전공$/, '');
	return DEPARTMENTS[field] ?? /^(.{2,}?)(?:과학부|과학과|공학부|공학과|학부|학과|대학원|대학|과|부|학)$/.exec(field)?.[1] ?? field;
}

/** English names of the course types, which are too long for the course list. The Korean ones are short. */
const TYPES: Record<string, string> = {
	'Elective Subject for Major': 'Major Elective',
	'Requisite Subject for Major': 'Major Required',
	'Subject for Liberal Education': 'Liberal Education',
	'Core Subject for Liberal Education': 'Core Liberal',
	'Subject for Teaching Certification': 'Teaching',
	'Elective General Subject': 'General Elective',
	'Graduate Courses': 'Graduate'
};

export const shortType = (type: string) => TYPES[type] ?? type;
