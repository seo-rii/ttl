/** Classification labels in Sejong's two spreadsheets. */
const types: Record<string, [short: string, en: string]> = {
	전공기초: ['전기', 'Major: Basic'],
	전공필수: ['전필', 'Major: Required'],
	전공선택: ['전선', 'Major: Elective'],
	공통교양필수: ['공필', 'Required Courses'],
	학문기초교양필수: ['기필', 'Basic Science & Mathematics Courses'],
	균형교양필수: ['균필', 'Essential Electives Courses'],
	교양선택: ['교선', 'Liberal Arts: Elective'],
	교직: ['교직', 'Teaching'],
	무관후보생교육: ['군사', 'Military officer candidate training']
};

export const shortType = (type: string) => types[type]?.[0] ?? type;
export const englishType = (type: string) => types[type]?.[1] ?? type;
export const TYPES = { ko: Object.keys(types), en: Object.keys(types).map(englishType) };

const short: Record<string, string> = {
	대양휴머니티칼리지: '대양휴머니티',
	대양글로벌칼리지: 'DGC',
	컴퓨터공학과: '컴공',
	전자정보통신공학과: '전정통',
	미디어커뮤니케이션학과: '미컴',
	인공지능데이터사이언스학과: 'AI데이터',
	지능기전공학과: '지능기전',
	우주항공시스템공학부: '우주항공',
	호텔관광외식경영학부: '호텔관광외식',
	호텔외식관광프랜차이즈경영학과: '프랜차이즈'
};

export function shortDept(name: string) {
	if (short[name]) return short[name];
	const major = name.replace(/^.+학부 /, '').replace(/ 융합전공$/, '');
	return /^(.{2,}?)(?:공학과|공학부|공학전공|학전공|전공|학과|학부|과)$/.exec(major)?.[1] ?? major;
}
