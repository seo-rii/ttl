import { isAddedByHand } from '../lib/core/lectures.ts';
import type { Exam } from '../lib/core/exams.ts';
import type { Lecture } from '../lib/core/types.ts';
import type { School, SyllabusTerm } from './school.ts';

type Lookup = { href: string; login?: boolean };

/** Some universities open a syllabus only from inside their own search or student portal.
 * A portal is never a section URL. Keep that distinction visible in both timetable views. */
function lookup(id: string, { locale, term }: SyllabusTerm): Lookup | undefined {
	const publicSearch = (href: string) => ({ href });
	const portal = (href: string) => ({ href, login: true });
	switch (id) {
		case 'snu': return publicSearch('https://sugang.snu.ac.kr/');
		case 'yonsei': return publicSearch('https://underwood1.yonsei.ac.kr/com/lgin/SsoCtr/initExtPageWork.do?link=handbList&locale=' + locale);
		case 'korea': return publicSearch('https://sugang.korea.ac.kr/p/v/lectList?lang=' + locale);
		case 'sogang': return publicSearch('https://sis109.sogang.ac.kr/sap/bc/webdynpro/sap/zcmw9016?sap-language=' + locale.toUpperCase());
		case 'gist': return publicSearch('https://zeus.gist.ac.kr/sys/lecture/lecture_open.do');
		case 'inha': return publicSearch('https://sugang.inha.ac.kr/sugang/' + (term % 2 ? 'SU_51001/Lec_Time_Search.aspx' : 'SU_54002/S_Lec_Time_Search.aspx'));
		case 'dongguk': return publicSearch('https://www.dongguk.edu/sitemap/detail#:~:text=' + encodeURIComponent('시간표 및 강의계획서'));
		case 'uos': return portal('https://wise.uos.ac.kr/');
		case 'pusan': return publicSearch('https://onestop.pusan.ac.kr/page?menuCD=000000000000335');
		case 'ewha': return publicSearch('https://eureka.ewha.ac.kr/eureka/my/public.do?pgId=' + (locale === 'ko' ? 'P531005519' : 'P531005520'));
		case 'unist': return publicSearch('https://s4hana.unist.ac.kr/sap/bc/webdynpro/sap/zcmw5223_hp?sap-language=' + locale);
		case 'sejong': return portal('https://sjpt.sejong.ac.kr/');
		case 'kongju': return portal('https://portal.kongju.ac.kr/');
		case 'jbu': return portal('https://haksaweb.joongbu.ac.kr/');
		case 'koreatech': return portal('https://portal.koreatech.ac.kr/');
		case 'dnue': case 'cje': return portal(`https://${id}.koedu.ac.kr/coueLogin`);
		case 'bnue': case 'snue': case 'cnue': return portal(`https://${id}.koedu.ac.kr/`);
	}
}

/** These schools publish notices separately from the course list. A search may only return older notices. */
function notices(id: string, exam?: Exam | null) {
	const word = encodeURIComponent(exam === 'midterm' ? '중간고사' : exam === 'final' ? '기말고사' : '고사');
	switch (id) {
		case 'koreatech': return 'https://www.koreatech.ac.kr/notice/list.es?board_id=16&mid=a10604030000&classification=title&keyword=' + encodeURIComponent('고사');
		case 'jbu': return 'https://www.joongbu.ac.kr/board.es?mid=a10301000000&bid=0007&keyField=&keyWord=' + encodeURIComponent('고사');
		case 'cnue': return 'https://www.cnue.ac.kr/cnue/news/notice02.do?mode=list&srSearchKey=article_title&srSearchVal=' + word;
		case 'cje': return 'https://www.cje.ac.kr/web/board/brdList.do?menu_cd=000210&searchData=data&searchText=' + word;
		case 'snue': return 'https://www.snue.ac.kr/snue/na/ntt/selectNttList.do?mi=1280&bbsId=1081&searchType=all&searchValue=' + word;
		case 'kongju': return 'https://www.kongju.ac.kr/bbs/KNU/2132/artclList.do?srchColumn=sj&srchWrd=' + word;
	}
}

function publicUrl(value?: string) {
	if (!value || !URL.canParse(value)) return;
	const url = new URL(value);
	if (url.protocol === 'https:' && !url.username && !url.password) return value;
}

export type CourseLink = {
	href: string;
	label: 'SYLLABUS' | 'FIND_SYLLABUS' | 'PORTAL_SYLLABUS' | 'SCHOOL_CALENDAR' | 'EXAM_NOTICE' | 'MIDTERM_TABLE'
		| 'FINAL_TABLE' | 'SYLLABUS_EXAMS' | 'FIND_EXAMS' | 'PORTAL_EXAMS' | 'ACADEMIC_NOTICES' | 'PAST_SYLLABI';
};

/** A few calendar sources are actual notices for only one kind of exam. */
export function periodLink(school: School, key: string, exam?: Exam | null): CourseLink | undefined {
	const href = publicUrl(school.exams[key]?.source);
	if (!href) return;
	if (school.id === 'bnue' || school.id === 'dnue') {
		if (exam !== 'midterm') return { href, label: 'FINAL_TABLE' };
		return;
	}
	if (school.id === 'snu' && (key === '2026_3' || key === '2026_1')) return { href, label: 'EXAM_NOTICE' };
	return { href, label: 'SCHOOL_CALENDAR' };
}

function moreExams(school: School, key: string, exam?: Exam | null): CourseLink | undefined {
	const search = notices(school.id, exam);
	if (search) return { href: search, label: 'FIND_EXAMS' };
	switch (school.id) {
		case 'pusan': return { href: 'https://onestop.pusan.ac.kr/login', label: 'PORTAL_EXAMS' };
		case 'dongguk': return { href: 'https://www.dongguk.edu/article/HAKSANOTICE/list', label: 'ACADEMIC_NOTICES' };
		case 'uos': return { href: 'https://www.uos.ac.kr/korNotice/list.do?list_id=FA2&menuid=2000005009003000000&identified=anonymous', label: 'ACADEMIC_NOTICES' };
		case 'unist': return { href: 'https://ug.unist.ac.kr/ug/news/notice.do', label: 'ACADEMIC_NOTICES' };
		default: return periodLink(school, key, exam);
	}
}

/** One source may cover both exams, or be the syllabus itself. Do not call a calendar a section timetable. */
export function courseLinks(
	school: School, lecture: Lecture, catalog: Lecture[], term: SyllabusTerm, exam?: Exam | null
): CourseLink[] {
	if (lecture.custom || !lecture.code || isAddedByHand(lecture, school)) return [];
	const links: CourseLink[] = [];
	const syllabus = publicUrl(lecture.syllabus) ?? publicUrl(school.syllabus?.(
		lecture, catalog.filter((other) => other.code === lecture.code && !isAddedByHand(other, school)), term
	));
	if (syllabus) links.push({ href: syllabus, label: 'SYLLABUS' });
	else {
		const search = lookup(school.id, term);
		if (search) links.push({ href: search.href, label: search.login ? 'PORTAL_SYLLABUS' : 'FIND_SYLLABUS' });
		if (school.id === 'snu') {
			const query = new URLSearchParams({ course_cd: lecture.code, lang: term.locale });
			links.push({ href: 'https://likesnu.snu.ac.kr/usr/course/courseDetail.do?' + query, label: 'PAST_SYLLABI' });
		}
	}

	const key = term.year + '_' + term.term;
	for (const kind of exam ? [exam] : ['midterm', 'final'] as const) {
		let href = publicUrl(lecture.examSources?.[kind]);
		if (!href && lecture.examTimes?.[kind]?.length) {
			// These calendars point to the original exam tables. Other calendars only give dates.
			if (['snu', 'bnue', 'dnue'].includes(school.id)) href = periodLink(school, key, kind)?.href;
			if (['postech', 'konkuk', 'yonsei', 'korea', 'inha'].includes(school.id)) href = syllabus;
		}
		if (!href) continue;
		const match = links.find((link) => link.href === href);
		if (match) match.label = href === syllabus ? 'SYLLABUS_EXAMS' : 'EXAM_NOTICE';
		else links.push({ href, label: kind === 'midterm' ? 'MIDTERM_TABLE' : 'FINAL_TABLE' });
	}
	if (!links.some((link) => ['SYLLABUS_EXAMS', 'MIDTERM_TABLE', 'FINAL_TABLE', 'EXAM_NOTICE'].includes(link.label))) {
		const source = moreExams(school, key, exam);
		if (source && !links.some((link) => link.href === source.href)) links.push(source);
	}
	return links;
}
