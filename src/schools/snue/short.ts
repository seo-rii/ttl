export const TYPES: Record<string, string> = {
	교양: 'General education', 교직: 'Teaching', 전공: 'Major', 심화: 'Concentration',
	심화자유선택: 'Open concentration elective', 마이크로디그리: 'Microdegree'
};

// Department numbers in the curriculum, plus the shared offerings.
export const DEPARTMENTS: Record<number, [string, string]> = {
	10: ['공통', 'Shared'],
	11: ['윤리교육과', 'Ethics Education'],
	12: ['국어교육과', 'Korean Language Education'],
	13: ['사회과교육과', 'Social Studies Education'],
	14: ['수학교육과', 'Mathematics Education'],
	15: ['과학교육과', 'Science Education'],
	16: ['체육교육과', 'Physical Education'],
	17: ['음악교육과', 'Music Education'],
	18: ['미술교육과', 'Art Education'],
	19: ['생활과학교육과', 'Home Economics Education'],
	20: ['초등교육과', 'Elementary Education'],
	21: ['영어교육과', 'English Education'],
	22: ['정보교육과', 'Information Education'],
	23: ['유아특수교육과', 'Early Childhood and Special Education']
};
