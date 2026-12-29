import { namedProfessors } from '../../lib/core/lectures.ts';
import type { Lecture } from '../../lib/core/types.ts';
import type { SyllabusTerm } from '../school.ts';

/**
 * The page of KAIST's ERP for a section's syllabus. It takes the text to search for and can open the
 * syllabus of the first result, but it cannot be asked for a section: "B" is ignored. So it opens the
 * syllabus only if the course and, among several `sections` of it in that term, a part of the
 * professor's name lead to one result. Otherwise it lists what it found.
 *
 * The names are those of the page's language, and `locale` sets that.
 */
export function syllabusUrl(
	{ code, prof }: Pick<Lecture, 'code' | 'prof'>,
	sections: Pick<Lecture, 'prof'>[],
	{ year, term, locale }: SyllabusTerm
) {
	let found = sections;
	let chrgNm: string | undefined;
	// English names are saved in two parts, "Kim" and "Jung-in". Either is enough if nobody else has it.
	for (const name of namedProfessors(prof)) {
		const matching = sections.filter((section) => section.prof?.some((other) => other.toLowerCase().includes(name.toLowerCase())));
		if (matching.length < found.length) [found, chrgNm] = [matching, name];
	}
	const search = { syy: String(year), smtDivCd: String(term), subjtCd: code, chrgNm, syllabusOpenYn: found.length === 1 ? '1' : '0' };
	// btoa() only takes Latin letters. JSON can have the others as \uXXXX.
	const json = JSON.stringify(search).replace(/[^\0-\x7f]/g, (letter) => `\\u${letter.charCodeAt(0).toString(16).padStart(4, '0')}`);
	return `https://erp.kaist.ac.kr/com/lgin/SsoCtr/initExtPageWork.do?${new URLSearchParams({ link: 'estblSubjt', locale, params: btoa(json) })}`;
}
