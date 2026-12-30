export const TYPES: Record<string, string> = {
	기교: 'General foundation', 핵교: 'Core general', 자교: 'General elective', 교직: 'Teacher training',
	전기: 'Major foundation', 전필: 'Major required', 전선: 'Major elective', 전공: 'Major', 특공: 'Special education'
};

export const shortDept = (name: string) => name.replace(/(학과|학부|전공)$/, '') || name;
