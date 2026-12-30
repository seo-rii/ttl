const DEPARTMENTS: Record<string, string> = {
	미래인재학부: '미래인재', 인문학부: '인문', 경영과학부: '경영', 기계공학과: '기계',
	에너지화학공학과: '에너지화공', 에너지화학공학부: '에너지화공', 지구환경도시건설공학과: '지구환경',
	인간중심디자인공학과: '디자인', 디자인학과: '디자인', 컴퓨터공학과: '컴공', 전기전자공학과: '전전',
	바이오메디컬공학과: '바이오메디', 의과학대학원: '의과학', 생명과학과: '생명', 수리과학과: '수리',
	탄소중립대학원: '탄소중립', '반도체 소재ㆍ부품 대학원': '반도체소재',
	'School of Exploratory Studies': 'SES', 'School of Liberal Arts': 'SLA', 'School of Business Administration': 'SBA',
	'Department of Mechanical Engineering': 'MEN', 'School of Energy and Chemical Engineering': 'ECHE',
	'Department of Civil, Urban, Earth, and Environmental Engineering': 'CUEE', 'Department of Nuclear Engineering': 'NE',
	'Department of Biomedical Engineering': 'BME', 'Department of Industrial Engineering': 'IE', 'Department of Design': 'DES',
	'Department of Computer Science and Engineering': 'CSE', 'Department of Electrical Engineering': 'EE',
	'Department of Physics': 'PHY', 'Department of Chemistry': 'CHM', 'Department of Biological Sciences': 'BIO',
	'Department of Mathematical Sciences': 'MTH', 'Department of Materials Science and Engineering': 'MSE',
	'Department of Semiconductor Engineering': 'SSE', 'Graduate School of Carbon Neutrality': 'CN',
	'Graduate School of Semiconductor Materials and Devices Engineering': 'SMDE',
	'Graduate School of Health Science and Technology': 'HST'
};

export const shortDept = (name: string) => DEPARTMENTS[name] ?? name.replace(/^(.{2,}?)(?:공학과|학과|학부)$/, '$1');
export const shortType = (type: string) => type === 'Liberal Arts' ? 'LA' : type;
