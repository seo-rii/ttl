/** Departments whose names have a usual short form, or stay too long without their endings. */
const DEPARTMENTS: Record<string, string> = {
	전인교육원: '전인',
	'경영학부(경영학전공)': '경영',
	국어국문학과: '국문',
	영미어문전공: '영미어문',
	정치외교학과: '정외',
	신문방송학과: '신방',
	컴퓨터공학과: '컴공',
	화공생명공학과: '화공생명',
	시스템반도체공학과: '시스템',
	지식융합미디어대학: '지식융합',
	'미디어&엔터테인먼트학과': '미디어',
	'아트&테크놀로지학과': '아트테크',
	'스포츠미디어 연계전공': '스포츠',
	융합소프트웨어연계전공: '융합SW',
	빅데이터사이언스연계전공: '빅데이터',
	디지털인문학연계전공: '디지털',
	차세대반도체연계전공: '차세대',
	'융합생명공학 연계전공': '융합생명',
	게페르트국제학부: '게페르트',
	한국발전과국제개발협력연계전공: '한국발전',
	'정치학/경제학/철학 연계전공': '정경철',
	인문학기반자유전공학부: '인문자유',
	SCIENCE기반자유전공학부: '과학자유',
	AI기반자유전공학부: 'AI자유',
	인문대학: '인문대',
	자연과학대학: '자연대'
};

/** "심리" for "심리학과", and "공공인재" for "공공인재 연계전공". */
export const shortDept = (name: string) => DEPARTMENTS[name] ?? /^(.{2,}?) ?(?:과학과|공학과|연계전공|전공|학과|학부|과)$/.exec(name)?.[1] ?? name;

/** "1학년" stays as it is, and "1-4학년" is "1-4년", which fits next to the credits. */
export const shortType = (type: string) => type.replace(/^(\d-\d)학년$/, '$1년');
