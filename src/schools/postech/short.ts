/** PLMS leaves some English types blank, including the humanities electives. */
const types: Record<string, [short: string, en: string]> = {
	교양필수: ['교필', 'General Required'],
	기초필수: ['기필', 'Basic Required'],
	기초선택: ['기선', 'Basic Elective'],
	전공필수: ['전필', 'Major Required'],
	전공선택: ['전선', 'Major Elective'],
	자유선택: ['자선', 'Free Elective'],
	연구과목: ['연구', 'Research'],
	실천필수: ['실필', 'Practical Required'],
	실천선택: ['실선', 'Practical Elective'],
	인문사회과학선택: ['인선', 'Humanities & Social Sciences Elective']
};

export const shortType = (type: string) => types[type]?.[0] ?? type;
export const englishType = (type: string) => types[type]?.[1] ?? type;
export const TYPES = { ko: Object.keys(types), en: Object.keys(types).map(englishType) };

const departments: Record<string, string> = {
	'포스텍-삼성전자 반도체 교육프로그램': 'PSSE',
	'스포츠 AIX 융복합 대학원 프로그램': '스포츠AI',
	인문사회과학부: '인문사회',
	생명과학과: '생명',
	화학공학과: '화공',
	산업경영공학과: '산경',
	전자전기공학과: '전자',
	시스템생명공학부: '시스템생명',
	첨단원자력공학부: '원자력',
	친환경소재학과: '친환경소재',
	인공지능대학원: 'AI대학원',
	반도체대학원: '반도체원',
	교육혁신센터: '교육혁신',
	대학공통과정: '대학공통'
};

export const shortDept = (name: string) => departments[name] ?? /^(.{2,}?)(?:공학과|공학부|학과|학부|대학원|과)$/.exec(name)?.[1] ?? name;
