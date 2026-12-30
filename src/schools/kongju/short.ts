/** Section codes used in the course list, including the long forms from individual departments. */
const types: Record<string, [ko: string, en: string]> = {
	전필: ['전공필수', 'Major required'],
	전선: ['전공선택', 'Major elective'],
	전기: ['전공기초', 'Major foundation'],
	전핵: ['전공핵심', 'Major core'],
	전심: ['전공심화', 'Advanced major'],
	교필: ['교양필수', 'General required'],
	교선: ['교양선택', 'General elective'],
	일선: ['일반선택', 'Free elective'],
	일교: ['일반교직', 'Teaching theory'],
	교직: ['교직', 'Teacher training'],
	교실: ['교육실습', 'Student teaching'],
	콜라주: ['콜라주', 'Collage']
};

export const TYPES = { ko: Object.values(types).map(([ko]) => ko), en: Object.values(types).map(([, en]) => en) };
export const shortType = (type: string) => Object.keys(types)[TYPES.ko.indexOf(type)] ?? type;
export const englishType = (type: string) => TYPES.en[TYPES.ko.indexOf(type)] ?? type;

export function courseType(label: string) {
	const key = label.replace(/\(.*\)$/, '').replace(/^교직과목$/, '교직');
	const type = types[key]?.[0] || key;
	if (!TYPES.ko.includes(type)) throw new Error('Unknown KNU classification ' + label);
	return type;
}

export function shortDept(name: string) {
	const short = name.replace(/^.+학부\(?(.+전공)\)?$/, '$1').replace(/\(특성화고졸재직자[^)]*\)/, '(재직자)');
	return /^(.{2,}?)(?:공학과|공학부|공학전공|전공|학과|학부|과)$/.exec(short)?.[1] ?? short;
}
