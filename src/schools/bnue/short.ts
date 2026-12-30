// The year grids have one row per concentration. In spring, the third year sheet
// also gives the university's two-digit concentration numbers used here.
export const DEPARTMENTS: Record<string, [number, string, string]> = {
	윤리: [1, '윤리교육과', 'Ethics Education'],
	국어: [2, '국어교육과', 'Korean Language Education'],
	사회: [3, '사회교육과', 'Social Studies Education'],
	수학: [4, '수학교육과', 'Mathematics Education'],
	과학: [5, '과학교육과', 'Science Education'],
	체육: [6, '체육교육과', 'Physical Education'],
	음악: [7, '음악교육과', 'Music Education'],
	미술: [8, '미술교육과', 'Art Education'],
	실과: [9, '실과교육과', 'Practical Arts Education'],
	교육: [10, '교육학과', 'Education'],
	특수유아: [11, '초등특수·유아교육과', 'Elementary Special and Early Childhood Education'],
	영어: [12, '영어교육과', 'English Education'],
	컴퓨터: [13, '컴퓨터교육과', 'Computer Education'],
	공통: [14, '공통선택', 'Shared electives']
};

export const TYPES: Record<string, string> = {
	교직인성및전문성개발역량: 'Professional and personal development',
	공동체리더십역량: 'Community leadership',
	의사소통역량: 'Communication',
	자기관리역량: 'Self-management',
	다문화글로벌역량: 'Global and multicultural competency',
	정서적역량과공감: 'Emotional skills and empathy',
	창의융합역량: 'Creativity and convergence',
	교직: 'Teacher training',
	교과교육이론: 'Subject education theory',
	교과교육실제: 'Subject teaching methods',
	교과실기: 'Subject practice',
	심화과정: 'Concentration'
};
