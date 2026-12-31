import type { School } from '../school.ts';

export const TERMS = ['', '1R', '1S', '2R', '2W'];

/** The public 학수번호 link in https://sugang.korea.ac.kr/p/v/lectList?lang=ko.
 * The portal uses its own term code and the offering department's DEPT_CD, not TTL's department number. */
export const syllabus: NonNullable<School['syllabus']> = ({ code, group, kcode }, _, { year, term, locale }) => {
	if (!TERMS[term] || !code || !group || !kcode || !/^\d+$/.test(kcode) || !/^[A-Z0-9]+$/.test(code + group)) return;
	const params = btoa(JSON.stringify({
		syy: String(year), smtDivcd: TERMS[term], faclyGschDeptCd: '0136', estblDeprtCd: kcode, sbjtnb: code, dvcno: group
	}));
	const query = new URLSearchParams({ link: 'lctreSylla', locale, params, swit_call_browser: 'Y' });
	return 'https://ams.korea.ac.kr/com/lgin/SsoCtr/initExtPageWork.do?' + query;
};
