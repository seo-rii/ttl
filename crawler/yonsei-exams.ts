import { weekdayOf } from '../src/lib/core/exams.ts';
import type { Lecture, TimeSlot } from '../src/lib/core/types.ts';

const sitting = (on: string, sh: number, eh: number): TimeSlot[] => [
	{ on, date: weekdayOf(on), sh, sm: 0, eh, em: 0 }
];

/**
 * Online classes can meet for exams outside exam week. These plans distinguish the regular
 * student section from the military and visiting sections, which may have take-home assessments.
 * 2026 spring, pp. 17–20 and 48–51: https://www.yonsei.ac.kr/bbs/sc/58/1011767/download.do
 * 2026 fall, pp. 52–55: https://www.yonsei.ac.kr/bbs/sc/58/1014188/download.do
 */
export function addExams(term: string, lectures: Lecture[]) {
	for (const lecture of lectures) {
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
