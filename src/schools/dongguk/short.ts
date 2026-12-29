/** Departments, colleges and offices that have a usual short name, or stay too long without their endings. */
const DEPARTMENTS: Record<string, string> = {
	// Colleges
	다르마칼리지: '다르마',
	경찰사법대학: '경찰사법',
	사회과학대학: '사과대',
	미래융합대학: '미래융합',
	열린전공학부: '열린전공',

	// Humanities, Buddhist studies, education and arts
	국어국문문예창작학부: '국문문창',
	영어통번역학전공: '통번역',
	영어문학전공: '영문학',
	영어영문학부: '영문',
	중어중문학과: '중문',
	문화유산학과: '문화유산',
	국어교육과: '국교',
	역사교육과: '역교',
	지리교육과: '지교',
	수학교육과: '수교',
	가정교육과: '가교',
	체육교육과: '체교',
	교육학과: '교육학',
	한국음악과: '한국음악',
	영화영상학과: '영화영상',
	스포츠문화학과: '스포츠',
	불교미술전공: '불교미술',
	'영상대학원 공연예술학과': '공연예술',

	// Social sciences, law and business
	미디어커뮤니케이션학전공: '미디어',
	식품산업관리학과: '식품산업',
	광고홍보학과: '광고홍보',
	사회복지상담학과: '복지상담',
	정치외교학전공: '정외',
	경찰행정학부: '경찰행정',
	국제통상학과: '국제통상',
	글로벌무역학과: '무역',
	경영정보학과: '경영정보',
	경영학과: '경영',
	경영학부: '경영학부',

	// Natural sciences, engineering and bio
	건축공학부: '건축학부',
	건축공학전공: '건축공학',
	건축학전공: '건축학',
	전자전기공학부: '전전',
	정보통신공학과: '정통',
	화공생물공학과: '화공생물',
	기계로봇에너지공학과: '기계로봇',
	건설환경공학과: '건설환경',
	산업시스템공학과: '산업',
	에너지신소재공학과: '신소재',
	'컴퓨터·AI학부': '컴퓨터AI',
	시스템반도체학부: '반도체',
	지능IoT학과: '지능IoT',
	의료인공지능공학과: '의료AI',
	지능형네트워크융합학과: '네트워크',
	생명과학과: '생명과학',
	의생명공학과: '의생명',
	융합환경과학과: '융합환경',
	식품바이오융합공학과: '식품바이오',

	// Interdisciplinary programmes
	소프트웨어AI: 'SW·AI',
	문화예술소프트웨어: '문화SW',
	데이터사이언스소프트웨어: '데이터SW',
	생명정보소프트웨어: '생명SW',
	서베이앤데이터사이언스: '서베이',
	그래픽커뮤니케이션사이언스: '그래픽',
	문화자원학: '문화자원',
	문화공학: '문화공학',
	로컬시너지: '로컬',

	// Offices with courses
	SW교육원: 'SW교육',
	학생역량개발팀: '학생역량',
	현장실습지원센터: '현장실습',
	글로벌학생팀: '글로벌',
	글로벌교류팀: '국제교류',
	창업교육센터: '창업교육',
	교수학습혁신센터: '교수학습',
	문화학술원: '문화학술',
	불교학술원: '불교학술',
	동국참사람봉사단사무국: '참사람',
	'융합교육운영팀(사물인터넷)': '사물넷'
};

/** "수학" for "수학과", and "사회" for "사회·언론정보학부 / 사회학전공". */
export function shortDept(name: string): string {
	const field = name.split(' / ').pop()!;
	return DEPARTMENTS[field] ?? /^(.{2,}?)(?:융합학부|공학과|공학부|학전공|학부|학과|전공|학|과)$/.exec(field)?.[1] ?? field;
}

/** As the list itself has them in another column. */
const TYPES: Record<string, string> = {
	전공필수: '전필',
	전공선택: '전선',
	대학전공기초: '대기',
	학문기초: '학기',
	공통교양: '공교',
	일반교양: '일교',
	교직필수: '직필',
	교직선택: '직선',
	군사학: '군사',
	나노디그리: '나노',
	평생교육필수: '평필',
	'Common Liberal Arts': 'Common LA',
	'General Liberal Arts': 'General LA',
	'College Major Basics': 'College Basics',
	'Lifelong Education Required': 'Lifelong Edu.'
};

/** "공교" for "공통교양(동국인성)", and "Major" for "Major (Basic)". */
export function shortType(type: string): string {
	const plain = type.replace(/ ?\(.*\)$/, '');
	return TYPES[plain] ?? plain;
}
