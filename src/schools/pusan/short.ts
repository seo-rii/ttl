/** Departments that have a usual short name, or stay too long without their endings. */
const DEPARTMENTS: Record<string, string> = {
	// Humanities, social sciences and education
	국어국문학과: '국문',
	중어중문학과: '중문',
	일어일문학과: '일문',
	영어영문학과: '영문',
	불어불문학과: '불문',
	독어독문학과: '독문',
	노어노문학과: '노문',
	사학과: '사학',
	정치외교학과: '정외',
	미디어커뮤니케이션학과: '미디어',
	사회과학대학: '사회과학',
	일반사회교육과: '사회교육',
	지구과학교육과: '지구교육',
	수학교육과: '수교',

	// Natural sciences and engineering
	생명과학과: '생명과학',
	지질환경과학과: '지질환경',
	대기환경과학과: '대기환경',
	건축학과: '건축학',
	건축공학과: '건축공학',
	산업공학과: '산업공학',
	도시공학과: '도시공학',
	조선·해양공학과: '조선해양',
	기계시스템설계전공: '기계설계',
	제어자동화시스템전공: '제어자동',
	에너지시스템전공: '에너지',
	원자력시스템전공: '원자력',
	반도체공학전공: '반도체',
	반도체융합전공: '반도체융합',
	환경공학전공: '환경전공',
	유기소재시스템공학과: '유기소재',
	사회기반시스템공학과: '사회기반',
	미래모빌리티전공: '미래모빌',
	해양미래산업전공: '해양산업',
	첨단모빌리티자율전공: '첨단모빌',
	스마트시티전공: '스마트시티',
	컴퓨터공학전공: '컴공',
	인공지능전공: 'AI',
	디자인테크놀로지전공: '디자인테크',
	의생명융합공학부: '의생명융합',
	데이터사이언스전공: '데이터',
	'의료인공지능 융합전공': '의료AI',

	// Convergence, bio and nanotechnology
	글로벌자유전공학부: '글로벌자전',
	자유전공학부: '자유전공',
	응용생명융합학부: '응용생명',
	광메카트로닉스공학전공: '광메카',
	나노소자첨단제조전공: '나노소자',
	그린바이오융합전공: '그린바이오',
	식물생명과학과: '식물생명',
	원예생명과학과: '원예생명',
	'원예생명과학과(재직자)': '원예재직',
	동물생명자원과학과: '동물생명',
	생명환경화학과: '생명환경',
	바이오소재과학과: '바이오소재',
	바이오산업기계공학과: '바이오기계',
	바이오환경에너지학과: '바이오환경',
	식품자원경제학과: '식품경제',
	'임상시험코디네이터(CRC)융합전공': 'CRC융합',

	// Economics, arts, human ecology and medicine
	관광컨벤션학과: '관광컨벤션',
	'글로벌스터디즈 프로그램': '글로벌스터',
	한국·동아시아학전공: '동아시아학',
	현악·성악전공: '현악성악',
	관악·타악전공: '관악타악',
	이론·작곡전공: '이론작곡',
	가구목조형전공: '가구목조형',
	디자인앤테크놀로지전공: '디자인앤텍',
	애니메이션전공: '애니',
	예술문화영상학과: '예문영',
	실내환경디자인학과: '실내디자인',
	스포츠과학과: '스포츠',

	// Offices, centres and institutes
	학생과: '학생과',
	학사과: '학사과',
	교양교육원: '교양교육원',
	교수학습지원센터: '교수학습',
	공학교육혁신센터: '공학교육',
	창업교육센터: '창업교육',
	현장실습지원센터: '현장실습',
	지역사회기여센터: '지역사회',
	AI융합교육원: 'AI교육원',
	부산대언론사: '언론사',
	경제통상연구원: '경제통상',
	기후과학연구소: '기후연구소',
	문화유산보존연구소: '문화유산',
	수소선박기술센터: '수소선박',
	인문학연구소: '인문연구소',
	점필재연구소: '점필재',
	통일한국연구원: '통일한국',
	한국민족문화연구소: '민족문화'
};

/** "기계" for "기계공학부", and "전자" for "전자공학전공". */
export const shortDept = (name: string): string =>
	DEPARTMENTS[name] ?? /^(.{2,}?)(?:융합전공|자율전공|공학과|공학전공|공학부|학전공|전공|학부|학과|과)$/.exec(name)?.[1] ?? name;

/** In Korean, as the course list has them above its search. */
const TYPES: Record<string, string> = {
	전공필수: '전필',
	전공선택: '전선',
	전공기초: '전기',
	효원핵심교양: '핵심',
	효원균형교양: '균형',
	효원창의교양: '창의',
	일반선택: '일선',
	교직과목: '교직',
	'Required Major Course': 'Major Required',
	'Elective Major Course': 'Major Elective',
	'Basic Major Course': 'Major Basic',
	'Hyowon Core Liberal Arts': 'Core GE',
	'Hyowon Balanced Liberal Arts': 'Balanced GE',
	'Hyowon Creative Liberal Arts': 'Creative GE',
	'General Elective Course': 'Free Elective',
	'Teaching Profession Course': 'Teaching'
};

/** "전필" for "전공필수", also in the second term of a summer or winter, "전공필수 (도약수업)". */
export function shortType(type: string): string {
	const usual = type.replace(/ \(.*\)$/, '');
	return TYPES[usual] ?? usual;
}
