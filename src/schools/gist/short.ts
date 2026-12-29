/** Departments whose names have a usual short form, or stay too long without their endings. */
const DEPARTMENTS: Record<string, string> = {
	전기전자컴퓨터공학과: '전컴',
	기계로봇공학과: '기계',
	물리광과학과: '물리',
	환경에너지공학과: '환경',
	인문사회과학부: '인사',
	'인문사회과학 부전공': '인사',
	'의생명공학 부전공': '의생명',
	융합신경생리학과: '신경생리',
	도전탐색과정: '도전탐색',
	기술경영전문대학원: '기술경영',
	AI정책전략대학원: 'AI정책',
	반도체특성화대학원: '반도체원',
	'에너지융합대학원(학과)': '에너지',
	'대학원 공통': '대학원',
	'대학 공통': '대학'
};

/** "수리" for "수리과학과", and "지능로봇" for "지능로봇 부전공" and "지능로봇 프로그램". */
export function shortDept(name: string): string {
	const field = name.replace(/ (?:부전공|프로그램)$/, '');
	return DEPARTMENTS[name] ?? /^(.{2,}?)(?:과학과|공학과|학부|학과|대학원|과|부)$/.exec(field)?.[1] ?? field;
}

/** The Korean ones are how GIST itself shortens them. */
const TYPES: Record<string, string> = {
	교양필수: '교필',
	교양선택: '교선',
	기초필수: '기필',
	기초선택: '기선',
	전공필수: '전필',
	전공선택: '전선',
	자유선택: '자유'
};

/** Graduate courses are only "대학원" and "Graduate", as there is no room for more in the course list. */
export const shortType = (type: string) => /^(?:대학원|Graduate)/.exec(type)?.[0] ?? TYPES[type] ?? type;
