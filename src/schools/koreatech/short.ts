/** The catalog gives one 대표이수구분 per section. */
const types: Record<string, [string, string]> = {
	학필: ['학부필수', 'School required'],
	학선: ['학부선택', 'School elective'],
	전필: ['전공필수', 'Major required'],
	전선: ['전공선택', 'Major elective'],
	전공기초: ['전공기초', 'Major foundation'],
	기초교양: ['기초교양', 'Basic education'],
	일반교양: ['일반교양', 'General education'],
	인문사회: ['인문사회', 'Humanities and social sciences'],
	HRD필수: ['HRD필수', 'HRD required'],
	HRD선택: ['HRD선택', 'HRD elective'],
	자선: ['자유선택', 'Free elective'],
	다전공: ['다전공', 'Additional major']
};

export const TYPES = { ko: Object.values(types).map(([ko]) => ko), en: Object.values(types).map(([, en]) => en) };
export const shortType = (value: string) => Object.keys(types)[TYPES.ko.indexOf(value)] ?? value;
export function courseType(label: string) {
	if (!Object.hasOwn(types, label)) throw new Error('Unknown KOREATECH category ' + label);
	return types[label][0];
}
export const englishType = (type: string) => TYPES.en[TYPES.ko.indexOf(type)] ?? type;

const departments: Record<string, string> = {
	'전기·전자·통신공학부': '전전통',
	에너지신소재화학공학부: '에신화',
	'디자인·건축공학부': '디자인·건축',
	'첨단 반도체 융합': '반도체융합'
};
export const shortDept = (name: string) => departments[name] ?? name.replace(/(?:공학부|공학과|학부|학과)$/, '');
