import { weekdayOf } from '../src/lib/core/exams.ts';
import type { CoursePlan, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import outlines from './yonsei-plans.json' with { type: 'json' };

const sitting = (on: string, sh: number, eh: number): TimeSlot[] => [
	{ on, date: weekdayOf(on), sh, sm: 0, eh, em: 0 }
];

// Each PDF combines several syllabi. Include a GD-labelled plan only when its stated
// audience also includes regular students, and only for the matching online section.
export const syllabi: Record<string, { file: string; pages: Record<string, [string, number]> }> = {
	'2026_1': {
		file: '1011767',
		pages: {
			'ECO1104-01-00': ['박정재', 1], 'AIC2110-01-00': ['이동하', 5],
			'AIC2100-01-00': ['이병주', 9], 'AIC3100-01-00': ['황성재', 13],
			'YCG1854-01-00': ['김영훈', 17], 'YCI1853-01-00': ['김용호', 22],
			'YCA1101-12-00': ['김학철', 29], 'YCS1012-01-00': ['나정은', 36],
			'YCS1009-01-00': ['손의성', 44], 'YCG1804-01-00': ['양현정', 48],
			'YCD1654-01-00': ['유광수', 52], 'EAS3107-01-00': ['이준희', 70]
		}
	},
	'2026_3': {
		file: '1014188',
		pages: {
			'ECO1104-01-00': ['박정재', 1], 'AIC2120-01-00': ['김선주', 5],
			'YCA1101-12-00': ['김학철', 12], 'YCI1853-01-00': ['김용호', 19],
			'YCS1012-01-00': ['나정은', 27], 'YCS1009-01-00': ['손의성', 38],
			'YCG1804-01-00': ['양현정', 52]
		}
	}
};

/**
 * Online classes can meet for exams outside exam week. These plans distinguish the regular
 * student section from the military and visiting sections, which may have take-home assessments.
 * 2026 spring, pp. 17–20 and 48–51: https://www.yonsei.ac.kr/bbs/sc/58/1011767/download.do
 * 2026 fall, pp. 52–55: https://www.yonsei.ac.kr/bbs/sc/58/1014188/download.do
 */
export function addExams(term: string, lectures: Lecture[]) {
	const plans = syllabi[term];
	if (!plans) return;
	for (const lecture of lectures) {
		const plan = plans.pages[lecture.code + '-' + lecture.group];
		if (plan && lecture.prof?.includes(plan[0]) && lecture.where?.startsWith('동영상')) {
			lecture.syllabus = 'https://www.yonsei.ac.kr/bbs/sc/58/' + plans.file + '/download.do#page=' + plan[1];
			const content = (outlines as Record<string, Record<string, CoursePlan>>)[term]?.[lecture.code + '-' + lecture.group];
			if (content) lecture.plan = content;
		}
		if (lecture.group !== '01-00') continue;
		let times: Lecture['examTimes'];
		if (lecture.code === 'YCG1854' && lecture.prof?.includes('김영훈') && term === '2026_1') {
			times = { midterm: sitting('2026-04-21', 18, 20), final: sitting('2026-06-09', 18, 20) };
		}
		if (lecture.code === 'YCG1804' && lecture.prof?.includes('양현정')) {
			if (term === '2026_1') times = { final: sitting('2026-06-10', 19, 21) };
			if (term === '2026_3') times = { final: sitting('2026-12-10', 19, 21) };
		}
		if (times) lecture.examTimes = { ...times, ...lecture.examTimes };
	}
}
