/** The list of all courses in KAIST's ERP (전체개설교과목조회). */
import type { Catalog, Lecture, TimeSlot } from '../src/lib/core/types.ts';
import { retry } from './retry.ts';

const URL = 'https://erp.kaist.ac.kr/sch/sles/SlesseCtr/findAllEstblSubjtList.do';

/** The answer is several megabytes and usually takes up to 20 seconds. */
const TIMEOUT = 120_000;

/** Every kind of course the search form offers. */
const COURSE_TYPES =
	'13,32,12,75,30,31,76,73,74,10,70,71,11,77,34,72,35,36,37,38,39,40,41,42,43,33,78,96,95,93,94,92,90,91,' +
	'ZM,ZN,ZQ,ZR,ZW,ZJ,ZV,ZZ,ZL,ZS,ZY,ZX,ZO,ZP,ZT,ZU,ZK';

/** One section, as far as it is used here. */
export interface Row {
	/** Year and term. */
	syy: string;
	smtDivCd: string;
	/** Department, as a number and by name. */
	deprtCd: string;
	deprtNm: string;
	/** Kind of course, course number, former number, title and section. */
	subjcDivNm: string;
	subjtCd: string;
	subjtNo: string;
	subjtNm: string;
	corseDvclsNo: string | null;
	/** Professors, separated by commas. */
	chrgInstrNmLisup: string | null;
	lecrmNm: string | null;
	/** Class and exam times, one a line. */
	lctreTm: string | null;
	examTm: string | null;
	cdt: number;
	actvtUnitHrs: number | null;
	osysCmptCd: string | null;
	/** Seats and applicants. */
	atnlcPercpCnt: number | null;
	atnlcPcnt: number | null;
}

/** The form as the ERP's own page sends it. */
export function searchForm(term: string) {
	const [year, part] = term.split('_');
	return new URLSearchParams({
		_menuId: 'MTI0ODU1MjEwNTgwMTA3ODAwMDA=',
		_menuNm: '전체개설교과목조회',
		_pgmId: 'NzU0MzkyMTUwMjY=',
		'@d1#syy': year,
		'@d1#smtDivCd': part,
		'@d1#deptCd': '806',
		'@d1#lwprtInclsYn': '1',
		'@d1#subjtCrseDivCd': '',
		'@d1#subjcDivCd': ',' + COURSE_TYPES,
		'@d1#subjtNm': '',
		'@d1#fromCdt': '',
		'@d1#toCdt': '',
		'@d1#englSubjtYn': '',
		'@d1#subjtCd': '',
		'@d1#chrgNm': '',
		'@d1#fromAtnlcPercpCnt': '',
		'@d1#toAtnlcPercpCnt': '',
		'@d#': '@d1#',
		'@d1#': 'dmCond',
		'@d1#tp': 'dm'
	});
}

async function requestRows(term: string, lang: string): Promise<Row[]> {
	const response = await fetch(URL, {
		method: 'POST',
		body: searchForm(term),
		headers: { Cookie: `locale=${lang}` },
		signal: AbortSignal.timeout(TIMEOUT)
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	const [rows] = Object.values(await response.json());
	if (!Array.isArray(rows)) throw new Error('unexpected answer');
	return rows;
}

const DAYS = [
	['월', '화', '수', '목', '금', '토', '일'],
	['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
];

/** "월 10:30~12:00" or "Mon 10:30~12:00", one a line. */
export function parseTimes(text: string | null): TimeSlot[] {
	return [...(text ?? '').matchAll(/^\s*(\S+) (\d+):(\d+)~(\d+):(\d+)/gm)].map(([, day, ...numbers]) => {
		const [sh, sm, eh, em] = numbers.map(Number);
		return { date: Math.max(...DAYS.map((names) => names.indexOf(day))), sh, sm, eh, em };
	});
}

export function toLecture(row: Row): Lecture {
	return {
		dept: Number(row.deprtCd),
		type: row.subjcDivNm,
		code: row.subjtCd,
		old: row.subjtNo,
		title: row.subjtNm,
		group: (row.corseDvclsNo ?? '').trim(),
		prof: (row.chrgInstrNmLisup ?? '').split(',').map((name) => name.trim()),
		where: row.lecrmNm,
		time: parseTimes(row.lctreTm),
		exam: parseTimes(row.examTm),
		credit: row.cdt,
		kcode: row.osysCmptCd,
		au: row.actvtUnitHrs || 0,
		cap: row.atnlcPercpCnt || 0,
		reg: row.atnlcPcnt || 0
	};
}

/**
 * Fetches one term's catalog. Returns null when KAIST has not published it yet: the ERP then
 * answers with no rows, or ignores the requested term and answers with another one.
 */
export async function fetchCatalog(term: string, lang: string): Promise<Catalog | null> {
	const name = `${term} ${lang}`;
	const rows = await retry(name, () => requestRows(term, lang));
	const terms = new Set(rows.map((row) => `${Number(row.syy)}_${Number(row.smtDivCd)}`));
	terms.delete(term);
	if (!rows.length || terms.size) {
		console.log(`${name}: not published yet${terms.size ? ` (the ERP answered with ${[...terms].join(', ')})` : ''}`);
		return null;
	}
	return {
		data: rows.map(toLecture),
		version: Date.now(),
		deptMap: Object.fromEntries(rows.map((row) => [row.deprtCd, row.deprtNm]))
	};
}
