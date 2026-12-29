/** Departments and majors that have a usual short name, or stay too long without their endings. */
const DEPARTMENTS: Record<string, string> = {
	// Colleges
	경영대학: '경영대',
	공과대학: '공대',
	도시과학대학: '도시과학대',
	예술체육대학: '예체대',
	인공지능융합대학: 'AI융합대',
	인문대학: '인문대',
	자연과학대학: '자연대',
	정경대학: '정경대',

	// Government, economics, humanities and arts
	국제관계학과: '국관',
	국어국문학과: '국문',
	영어영문학과: '영문',
	중국어문화학과: '중문',
	산업디자인전공: '산업디자인',
	시각디자인전공: '시각디자인',
	스포츠과학과: '스포츠',

	// Engineering, natural sciences and urban sciences
	전자전기컴퓨터공학부: '전전컴',
	컴퓨터과학부: '컴과',
	화학공학과: '화공',
	신소재공학과: '신소재',
	생명과학과: '생명과학',
	융합응용화학과: '응용화학',
	환경원예학과: '환경원예',
	건축학전공: '건축학',
	건축공학전공: '건축공학',
	도시공학과: '도시공학',
	'교통공학과(SMTE)': 'SMTE',

	// Majors across departments
	도시문화콘텐츠학: '도시문화',
	도시부동산기획경영학전공: '부동산',
	동아시아문화학전공: '동아시아',
	디지털융합영어영문학전공: '디지털영문',
	미디어콘텐츠학: '미디어',
	빅데이터분석학전공: '빅데이터',
	운영형AI에이전트전공: '에이전트',
	융합바이오헬스전공: '바이오헬스',
	지능형반도체전공: '반도체',
	첨단인공지능전공: '첨단AI',

	// General education
	교양교육부: '교양',
	교양수학: '교양수학',
	교양화학: '교양화학',
	교양컴퓨터: '교양컴',
	의사소통교실: '의사소통'
};

/** "행정" for "행정학과". */
export const shortDept = (name: string): string =>
	DEPARTMENTS[name] ?? /^(.{2,}?)(?:공학과|공학부|학부|학과|대학|학|과|부)$/.exec(name)?.[1] ?? name;

const TYPES: Record<string, string> = {
	전공필수: '전필',
	전공선택: '전선',
	교양필수: '교필',
	교양선택: '교선',
	'General Education Required': 'GE Required',
	'General Education Elective': 'GE Elective',
	'Teacher Education': 'Teaching'
};

/** "전필" for "전공필수", and "GE Required" for "General Education Required". */
export const shortType = (type: string) => TYPES[type] ?? type;
