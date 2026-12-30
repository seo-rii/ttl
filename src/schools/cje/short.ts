// Ordered as the two groups of six concentrations in the published timetable.
export const DEPARTMENTS = [
	['윤리교육과', 'Ethics Education'],
	['국어교육과', 'Korean Language Education'],
	['사회과교육과', 'Social Studies Education'],
	['수학교육과', 'Mathematics Education'],
	['과학교육과', 'Science Education'],
	['컴퓨터교육과', 'Computer Education'],
	['체육교육과', 'Physical Education'],
	['음악교육과', 'Music Education'],
	['미술교육과', 'Art Education'],
	['실과교육과', 'Practical Arts Education'],
	['교육학과', 'Education'],
	['영어교육과', 'English Education'],
	['공통선택', 'Shared electives']
] as const;

export const TYPES: Record<string, string> = {
	교양: 'General Education',
	교직이론: 'Teaching Theory',
	교직소양: 'Teaching Competencies',
	교과교육: 'Subject Pedagogy',
	교과실기: 'Teaching Practice',
	교과외교육: 'Extracurricular Education',
	심화과정: 'Concentration'
};
