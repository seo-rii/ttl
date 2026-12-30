// Both groups, in the order of columns on the public year sheets.
export const DEPARTMENTS: Record<string, [number, string, string]> = {
	윤리: [1, '윤리교육과', 'Ethics Education'],
	국어: [2, '국어교육과', 'Korean Language Education'],
	사회: [3, '사회과교육과', 'Social Studies Education'],
	교육: [4, '교육학과', 'Education'],
	영어: [5, '영어교육과', 'English Education'],
	컴퓨터: [6, '컴퓨터교육과', 'Computer Education'],
	수학: [7, '수학교육과', 'Mathematics Education'],
	과학: [8, '과학교육과', 'Science Education'],
	실과: [9, '실과교육과', 'Practical Arts Education'],
	음악: [10, '음악교육과', 'Music Education'],
	미술: [11, '미술교육과', 'Art Education'],
	체육: [12, '체육교육과', 'Physical Education'],
	공통: [13, '공통선택', 'Shared electives']
};

export const TYPES: Record<string, string> = {
	인문과사회: 'Humanities and society',
	과학과미래: 'Science and the future',
	예술과체육: 'Arts and physical education',
	교직이론: 'Teaching theory',
	교직소양: 'Teaching skills',
	교과교육이론: 'Subject education theory',
	교과교육실제: 'Subject teaching methods',
	실기: 'Practical skills',
	창의적체험활동: 'Creative activities',
	심화과정: 'Concentration'
};
