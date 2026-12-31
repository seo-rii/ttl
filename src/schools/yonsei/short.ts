/** Category codes in the public handbook. UIC uses its own English codes. */
export const ENGLISH: Record<string, string> = {
	전필: 'Major Required', 전선: 'Major Elective', 전기: 'Major Foundation',
	교기: 'Basic Education', 대교: 'University Liberal Arts', 자율: 'Free Elective',
	RC: 'Residential College', 일반: 'General', 교직: 'Teacher Education', 공기: 'Common Foundation',
	필교: 'Required Liberal Arts', 선교: 'Elective Liberal Arts',
	CC: 'CC', UICE: 'UICE', MR: 'MR', ME: 'ME', MB: 'MB'
};

const areas: Record<string, string> = {
	문학과예술: 'Literature and Arts', 인간과역사: 'Humanity and History', 언어와표현: 'Language and Expression',
	가치와윤리: 'Values and Ethics', 국가와사회: 'State and Society', 지역과세계: 'Regions and the World',
	논리와수리: 'Logic and Mathematics', 자연과우주: 'Nature and the Universe', 생명과환경: 'Life and Environment',
	정보와기술: 'Information and Technology', 체육과건강: 'Physical Education and Health'
};

export function englishType(type: string) {
	const area = /^대교\((.+)\)$/.exec(type)?.[1];
	return area ? ENGLISH.대교 + ' (' + (areas[area] ?? area) + ')' : ENGLISH[type] ?? type;
}

const abbreviations: Record<string, string> = {
	'Major Required': 'Req.', 'Major Elective': 'Elec.', 'Major Foundation': 'Fdn.',
	'Basic Education': 'Basic', 'University Liberal Arts': 'LA', 'Free Elective': 'Free',
	'Residential College': 'RC', 'General': 'Gen.', 'Teacher Education': 'Educ.', 'Common Foundation': 'Common',
	'Required Liberal Arts': 'LA Req.', 'Elective Liberal Arts': 'LA Elec.'
};

export function shortType(type: string) {
	const base = type.replace(/\s*\(.*$/, '');
	return abbreviations[base] ?? base;
}

const departments: Record<string, string> = {
	국어국문학전공: '국문', 영어영문학전공: '영문', 정치외교학전공: '정외', 전기전자공학전공: '전전',
	컴퓨터과학전공: '컴과', 첨단컴퓨팅학부: '첨컴', 경영학전공: '경영', 경제학전공: '경제',
	'공통교과과정(신촌)': 'UIC 신촌', '공통교과과정(국제)': 'UIC 국제'
};

/** Keep the area or major in a narrow course row. The filter uses the entire department. */
export function shortDept(name: string) {
	if (name.startsWith('Study Abroad Course 국제하계대학')) return 'YISS';
	if (name.startsWith('Study Abroad Course 국제동계대학')) return 'WAY';
	const field = name.replace(/^(?:\S+대학|교양기초|대학교양|자율선택|RC교육|연계전공|교직과정|평생교육사과정|공통|의·치·간|Study Abroad Course)(?:\([^)]*\))?\s+/, '');
	const major = field.replace(/^[^-]+학부(?:\([^)]*\))?-/, '');
	return departments[major] ?? major.replace(/^(.{2,}?)(?:공학전공|학전공|전공|학과|학부)$/, '$1');
}
