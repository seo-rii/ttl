interface Enrollment {
	cap?: number;
	reg?: number;
}

/** Applicants per seat. Zero when either number is unknown. */
export function competitionRatio(lecture: Enrollment) {
	return lecture.cap ? (lecture.reg || 0) / lecture.cap : 0;
}

/** "1.5:1", or a dash when nobody has applied yet. */
export function formatCompetition(lecture: Enrollment) {
	const ratio = competitionRatio(lecture);
	if (!ratio) return '–';
	return `${ratio < 0.1 ? '<0.1' : ratio.toFixed(1)}:1`;
}

/** Whether there are so many applicants that many of them will not get a seat. */
export function isCrowded(lecture: Enrollment) {
	return competitionRatio(lecture) >= 1.5;
}
