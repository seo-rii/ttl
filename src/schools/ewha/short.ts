/** The full names of the columns abbreviated in the public schedule, and the filters of the course list. */
export const TYPES: Record<string, string> = {
	전필: '전공필수', 전선: '전공선택', 전선교: '전공선택(교직)', 전기: '전공기초', 비교: '비사대교직',
	대기: '대학기초', 기교: '기초교양', 핵교: '핵심교양', 일교: '일반교양', 교환: '학점교환'
};

export const ENGLISH: Record<string, string> = {
	전공필수: 'Required Major', 전공선택: 'Elective Major', '전공선택(교직)': 'Teacher Training Major',
	전공기초: 'Major Foundation', 비사대교직: 'Teacher Training', 대학기초: 'College Foundation',
	기초교양: 'Basic Liberal Arts', 핵심교양: 'Core Liberal Arts', 일반교양: 'General Liberal Arts', 학점교환: 'Credit Exchange'
};

const SHORT = Object.fromEntries(Object.entries(TYPES).map(([code, title]) => [title, code]));
export function shortType(type: string): string {
	const base = type.replace(/\([^()]+\)$/, '');
	return SHORT[type] ?? SHORT[base] ?? base.replace(' Liberal Arts', ' LA');
}

const DEPARTMENTS: Record<string, string> = {
	호크마교양대학: '호크마', 인문과학대학: '인문대', 국어국문학과: '국문', 영어영문학부: '영문',
	중어중문학과: '중문', 불어불문학과: '불문', 독어독문학과: '독문', 정치외교학과: '정외',
	'커뮤니케이션·미디어학부': '커미', '국제학과(국제대학원)': '국제대원', 교육공학과: '교육공학',
	공공리더십과정의: '공공리더십', 과학기술경영: '과기경영', 글로벌스포츠산업: '글로벌체육', 글로벌한국학: '한국학전공',
	'도덕.윤리교육': '윤리교육', 미래산업약학: '미래약학', 약학과: '약학과', 사회과학대학: '사과대',
	사회적경제협동과정: '사회경제', 이화인문과학원: '인문과학원', 인문예술미디어: '예술미디어', 인문테크놀로지: '인문테크',
	일본언어문화: '일본문화', 지구과학교육: '지구교육', 학생군사교육단: '학군단', 신산업융합대학: '신산업대',
	건축도시시스템공학: '건축도시', 건축도시시스템공학과: '건축도시과', 식품생명공학: '식품공학',
	'기후·에너지시스템공학': '기후에너지', 기후에너지시스템공학과: '기후에너과',
	'화학·나노과학': '화학나노', '화학·나노과학과': '화학나노과', 화공신소재공학: '화공소재',
	휴먼기계바이오공학과: '휴먼기계과', 휴먼기계바이오공학부: '휴먼기계부', 지능형반도체공학: '지능반도체',
	전자전기공학: '전전', 전공특화소프트웨어: '특화SW', 컴퓨터공학과: '컴공과', 컴퓨터공학: '컴공',
	인공지능학과: '인공지능과', 사이버보안학과: '사이버보안과', 인공지능데이터사이언스학부: 'AI데이터',
	데이터사이언스학과: '데이터과', 데이터사이언스: '데이터',
	'국제교류팀(구 국제하계대학)': '국제교류', 융합전자반도체공학부: '전자반도체', 현장실습지원센터: '현장실습'
};

export const shortDept = (name: string) => DEPARTMENTS[name] ?? name.replace(/\(.*\)$/, '').replace(/^(.{2,}?)(?:공학과|공학부|학과|학부|과)$/, '$1');
