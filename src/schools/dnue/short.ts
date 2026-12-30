export const TYPES: Record<string, string> = {
	교양필수: 'General required', 교양선택: 'General elective', 교직이론: 'Teaching theory', 교직소양: 'Teaching skills',
	전공기본: 'Major foundation', 교과교육: 'Subject methods', 교과실기: 'Subject practice', 창의융합: 'Creative activities', 심화과정: 'Concentration'
};

/** The numbers are stable even when the college changes which concentration has two classes. */
export const DEPARTMENTS: Record<string, [number, string, string]> = {
	윤리: [1, '윤리교육', 'Ethics Education'],
	국어: [2, '국어교육', 'Korean Language Education'],
	사회: [3, '사회과교육', 'Social Studies Education'],
	수학: [4, '수학교육', 'Mathematics Education'],
	과학: [5, '과학교육', 'Science Education'],
	체육: [6, '체육교육', 'Physical Education'],
	음악: [7, '음악교육', 'Music Education'],
	미술: [8, '미술교육', 'Art Education'],
	실과: [9, '실과교육', 'Practical Arts Education'],
	교육: [10, '교육학', 'Education'],
	영어: [11, '영어교육', 'English Education'],
	컴퓨터: [12, '컴퓨터교육', 'Computer Education'],
	'특수(통합)': [13, '특수(통합)교육', 'Special and Inclusive Education'],
	공통: [14, '공통선택', 'Shared electives']
};
