/**
 * Makes src/schools/<id>/graduation.json from collected requirements: `node scripts/graduation.ts <id> <collected.json>`.
 * It says of each row what it is a part of, moves notes on credits to where they belong, and leaves out what was only
 * noted for whoever collects them. What was not found goes to docs/graduation/missing.json.
 *
 * Only for a new university. The files that are there were corrected by hand since, so it does not overwrite them.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Condition, DepartmentCohort, GeneralCohort, Graduation, MajorCredits, Part, Row, Second } from '../src/lib/graduation/school/format.ts';

type CollectedRow = Omit<Row, 'part'>;
type Collected = Omit<Graduation, 'types' | 'common' | 'colleges' | 'departments'> & {
	common: (Omit<GeneralCohort, 'rows'> & { rows: CollectedRow[] })[];
	colleges?: Record<string, { name: { ko: string; en?: string }; cohorts: (Omit<GeneralCohort, 'rows'> & { rows?: CollectedRow[] })[] }>;
	departments: Record<string, Omit<Graduation['departments'][string], 'cohorts'> & { cohorts: (Omit<DepartmentCohort, 'rows'> & { rows?: CollectedRow[] })[] }>;
	missing: string[];
};

/** By university, what a row is a part of, by its id. The first one that fits counts. */
const PARTS: Record<string, [ids: RegExp, part: Part][]> = {
	snu: [
		[/^ge-total$/, 'generalTotal'], [/^major-total$/, 'majorTotal'],
		[/^(writing|language|world|quant|science|computing|math|math-science|clavis|veritas|exploration|elective-ge|free)(-|$)/, 'general'],
		[/^(major-required|college-common|thesis-course)$/, 'required'],
		[/^(minor|second)-basics$/, 'second'],
		[/^(major-|period|history-common-|analysis$|linear-algebra$|fields$|track$|common-|groups$|reading$|essay$|special$)/, 'major'],
		[/^(subject-edu|teacher-basic)$/, 'within'], [/^(teaching|free-electives)$/, 'other']
	],
	korea: [
		[/^ge-total$/, 'generalTotal'], [/^(ge-|science$)/, 'general'], [/^required(-|$)/, 'required'], [/^foundation$/, 'basics'],
		[/^convergence-required$/, 'within'], [/^(convergence-governance|business-elective|teaching)$/, 'other']
	],
	sogang: [
		[/^ge-/, 'general'], [/^required(-|$)/, 'required'], [/^(premajor|base|college-team$|college-required$)/, 'basics'],
		[/^college-elective$/, 'within'], [/^sogang-competence$/, 'other']
	],
	gist: [[/^major-required(-|$)/, 'required'], [/^thesis-research$/, 'other'], [/./, 'general']],
	inha: [
		[/^major-required(-|$)/, 'required'], [/^basics(-|$)/, 'basics'], [/^teaching(-|$)/, 'other'],
		[/^(crossover|software|core|creative|liberal|basic|swai|english)(-|$)/, 'general']
	]
};

const TYPES: Record<string, Graduation['types']> = {
	snu: { major: ['전필', '전선'], required: ['전필'] },
	korea: { major: ['전공필수', '전공선택'], required: ['전공필수'] },
	/** The catalog only knows the year that a course is recommended for. */
	sogang: { major: [], required: [] },
	gist: { major: ['전공필수', '전공선택'], required: ['전공필수'] },
	inha: { major: ['전공필수', '전공선택'], required: ['전공필수'] }
};

/** A path that a department has no numbers for is not offered there, rather than not known. */
function offered(id: string, path: string, note = '') {
	if (id === 'inha') return false;
	if (id === 'sogang') return path !== 'applied';
	if (id === 'snu') return !(path === 'single' ? /단일전공 불가/ : /다른 전공 병행 해당 없음/).test(note);
	return true;
}

/** What was only noted for whoever collects the data: codes that the current catalog does not have, and how they were found. */
const ASIDE = [
	/(현재 카탈로그|\d{4}-\d·\d{4}-\d학기) 미개설: [\w., ]*/g,
	/(현재 )?개설 ?목록에 없음: [\w., ]*/g,
	/코드 없음은 카탈로그에서 확인 안 됨/g,
	/과목코드는 .+ 기준$/g,
	/코드(는 현재 개설과목만 기재| 구분은 개설목록 기준)/g,
	/GS1607\(영어 I: 학술영어\)은 개설목록 기준/g,
	/현재 개설목록의 교양선택으로만 대조/g,
	/창의 과목 안내\([^)]*\)의 21과목 코드가 모두 GEE4/g,
	/colleges의 교양 합계 우선|학과별 기준은 departments 우선/g,
	/원문 구분: /g
];
/*
 * Lines of a table that were read from a PDF have spaces in the middle of words, "과학기 술글쓰기". Two parts that are
 * a word of its own elsewhere belong together, unless they are both more common than that.
 */
const words = new Map<string, number>();

function countWords(text: string) {
	for (const word of text.match(/[가-힣]+/g) ?? []) words.set(word, (words.get(word) ?? 0) + 1);
}

function joinWords(text: string): string {
	if (id !== 'snu') return text;
	const joined = text.replace(/([가-힣]+) (?=([가-힣]+))/g, (found, one, other) => {
		const [together, first, second] = [one + other, one, other].map((word) => words.get(word) ?? 0);
		return together > 2 && together > Math.min(first, second) ? one : found;
	});
	return joined === text ? text : joinWords(joined);
}

const dropped = new Map<string, number>();

function cleaned(note: string | undefined, titles: string[] = []) {
	let text = note ?? '';
	for (const aside of ASIDE) {
		text = text.replace(aside, (found) => {
			const kind = found.replace(/[A-Z]*\d[\w.]*/g, '#').replace(/(#[, ]*)+/g, '#');
			dropped.set(kind, (dropped.get(kind) ?? 0) + 1);
			return '';
		});
	}
	text = joinWords(text).replace(/^[\s,;·]+|[\s,;:·]+$/g, '').replace(/([,;]|\s·)(\s*([,;]|·\s))+/g, '$1').trim();
	// Some notes only repeat the titles of the courses.
	return text && !titles.includes(text) ? text : undefined;
}

/** Parts of notes that say nothing a person has to check: what is counted anyway, and what is accepted too. */
const HARMLESS = [
	/^(\d영역 )?대체과목 인정: /, /^[^()]{1,60}대체 가능$/, /전필로 인정$/, /^(\S+ ?: ?)?(택 ?\d(과목)?|\d+과목 ?중 ?(택 ?\d+|\d+과목))( ?선택| ?필수| 이상)*$/, /전공학점 제외$/, /^(문과대학 )?계열교양/, /^교직이론영역/,
	/^\d+과목( 이상|중 1과목 3학점)$/, /^부전공 제외$/, /^2학기 이수$/, /^교양필수 19학점 (포함|별도)/, /^일반선택$/, /면제(\(0학점\))?$/, /^다전공\(타전공\) 제외$/
];
const harmless = (note: string) => note.split(/\s*[;·]\s+|, (?=\d영역|전공학점|일반선택)/).every((part) => HARMLESS.some((pattern) => pattern.test(part)));
const unsure = (note: string) => /해설서 기준|미확인|미기재|상이|어긋|표기|다름|확인된|출처에 없음/.test(note);

const [id, file] = process.argv.slice(2);
const target = `src/schools/${id}/graduation.json`;
if (existsSync(target)) throw new Error(`${target} is there already and edited by hand. This only makes the file of a new university.`);
if (!PARTS[id] || !file) throw new Error('node scripts/graduation.ts <id> <collected.json>');
const collected: Collected = JSON.parse(readFileSync(file, 'utf8'));

countWords(JSON.stringify(collected));
for (const name of readdirSync(`static/${id}/ko`)) countWords(readFileSync(`static/${id}/ko/${name}`, 'utf8'));

/** Some titles were cut out of a table badly. The same course has a whole one elsewhere in the file. */
const titles = new Map<string, string>();
const allRows = [collected, ...Object.values(collected.departments), ...Object.values(collected.colleges ?? {})]
	.flatMap((part) => ('common' in part ? part.common : part.cohorts)).flatMap((cohort) => cohort.rows ?? []);
const broken = (title: string) => /은 강의 내용이|만 수$/.test(title);
for (const { code, title } of allRows.flatMap((row) => row.all ?? [])) if (code && !broken(title)) titles.set(code, title);

function partOf(row: CollectedRow): Part {
	const part = PARTS[id].find(([ids]) => ids.test(row.id))?.[1];
	if (!part) throw new Error(`What is ${row.id}, ${row.label.ko}?`);
	return part;
}

/** "6영역 대체과목 인정: 이산수학": the course is required elsewhere, and accepted for this field as well. */
function toGroups(groups: Row['groups'], note = ''): Row['groups'] {
	const field = id === 'inha' && note.match(/(\d)영역 대체과목 인정/)?.[1];
	return groups?.map((group) => {
		if (!field || !group.label.ko.startsWith(field) || !group.of.prefixes) return group;
		const { codes, ...of } = group.of;
		return { ...group, of, ...(codes && { also: codes }) };
	});
}

function toRow({ note, match, all, groups, ...row }: CollectedRow): Row {
	const known = all?.map(({ code, title }) => ({ code, title: code && broken(title) ? titles.get(code) ?? title : title }));
	const listed = new Set(known?.flatMap(({ code, title }) => [code, title]));
	const same = known && match && Object.entries(match).every(([kind, values]) => /codes|titles/.test(kind) && values.every((value: string) => listed.has(value)));
	const text = cleaned(note, known && [known.map(({ title }) => title).join(', ')]);
	return {
		...row, part: partOf(row as CollectedRow),
		// The label says that three of the four fields are enough, but the format has no place for it.
		...(id === 'gist' && row.id === 'basic-science' && { choose: 3 }),
		...(id === 'gist' && /^2학기 이수/.test(note ?? '') && { repeat: true as const }),
		...(row.id === 'minor-basics' && { only: 'minor' as const }),
		...(known && { all: known }), ...(match && !same && (id === 'inha' && match.prefixes && match.codes && /^대체과목 인정/.test(note ?? '')
			? { match: { prefixes: match.prefixes }, also: match.codes } : { match })), ...(groups && { groups: toGroups(groups, note) }),
		...(text && { note: text, ...(harmless(text) && { aside: true as const }), ...(unsure(text) && { unsure: true as const }) })
	};
}

const ONLY: Record<string, Second> = { 'second-double': 'double', 'second-minor': 'minor' };

function toCondition(condition: Condition): Condition {
	const only = ONLY[condition.id] ?? (id === 'gist' && condition.id === 'minor' ? 'minor' : undefined);
	return { ...condition, ...(only && { only }), ...(/^(폐지|없음)/.test(condition.detail?.ko ?? '') && { none: true as const }) };
}

const general = <T extends { rows?: CollectedRow[]; conditions?: Condition[] }>(cohort: T) => ({
	...cohort, rows: (cohort.rows ?? []).map(toRow), conditions: cohort.conditions?.map(toCondition)
});

/** Null is what was not found, so a path without numbers has them all null. */
/** What the interface calls the paths in English, where the documents do not say. The rows keep the names they have there. */
const PATHS: Record<string, Record<string, string>> = {
	snu: { single: 'Single major', double: 'Double major', minor: 'Minor' },
	korea: { advanced: 'Advanced major', double: 'Double major', convergence: 'Interdisciplinary major', dual: 'Dual degree' },
	sogang: { single: 'Single major', applied: 'Applied major', double: 'Double major' },
	gist: { major: 'Single major' },
	inha: { linked: 'Interdisciplinary or student-designed major' }
};

function toPaths(paths: Record<string, MajorCredits>, note?: string) {
	return Object.fromEntries(Object.keys(collected.paths).flatMap((path) => {
		const credits = paths[path];
		if (credits) return [[path, credits]];
		return !Object.keys(paths).length || offered(id, path, note) ? [[path, { major: null }]] : [];
	}));
}

const departments = Object.fromEntries(Object.entries(collected.departments).map(([key, { cohorts, ...department }]) => {
	const secondOnly = cohorts.every(({ paths, asDouble, asMinor }) => !Object.keys(paths).length && (asDouble || asMinor));
	return [key, {
		...department, ...(secondOnly && { secondOnly: true as const }),
		cohorts: cohorts.map(({ rows = [], conditions = [], paths, ...cohort }) => {
			const about = rows.find((row) => row.id === 'major-credits')?.note;
			const credits = conditions.filter((condition) => condition.id === 'credit-note').map(({ label, detail }) => label.ko + ': ' + detail?.ko);
			const note = cleaned([about, ...credits].filter(Boolean).join(' · '));
			const kept = conditions.filter((condition) => condition.id !== 'credit-note').map(toCondition);
			const partial = rows.some((row) => row.id === 'pre-total') || /본과/.test(department.name.ko) || department.name.ko === '의학과' && id === 'snu'
				|| /석사과정 진입요건/.test(about ?? '');
			return {
				...cohort, paths: secondOnly ? {} : toPaths(paths, about),
				...(partial && { partial: true as const }), ...(/교양·다른 전공 병행 해당 없음/.test(about ?? '') && { noGeneral: true as const }),
				...(note && { note, ...(unsure(note) && { unsure: true as const }) }),
				rows: rows.filter((row) => !['major-credits', 'pre-total'].includes(row.id)).map(toRow),
				...(kept.length && { conditions: kept })
			};
		})
	}];
}));

const graduation: Graduation = {
	checked: collected.checked, years: collected.years, types: TYPES[id], sources: {},
	paths: Object.fromEntries(Object.entries(collected.paths).map(([path, { name, note, ...rules }]) => [path, {
		name: { ...name, ...(!name.en && PATHS[id]?.[path] && { en: PATHS[id][path] }) }, ...rules, ...(path === 'minor' && { minor: true as const }), ...(['linked', 'convergence'].includes(path) && { secondOnly: true as const }),
		...(note && { note }), ...(id === 'gist' && /출처 물리광과학과|까지만 졸업학점/.test(note ?? '') && { unsure: true as const })
	}])),
	common: collected.common.map(general),
	...(collected.colleges && {
		colleges: Object.fromEntries(Object.entries(collected.colleges).map(([key, college]) => [key, { ...college, cohorts: college.cohorts.map(general) }]))
	}),
	departments
};

// Only the sources that something refers to.
const cited = new Set(Array.from(JSON.stringify(graduation).matchAll(/"source":"([^"]+)"/g), ([, key]) => key));
graduation.sources = Object.fromEntries(Object.entries(collected.sources).filter(([key]) => cited.has(key))
	.map(([key, { title, url, date }]) => [key, { title, url, ...(date && { date }) }]));

const text = JSON.stringify(graduation);
writeFileSync(target, text + '\n');
const report = 'docs/graduation/missing.json';
const missing = existsSync(report) ? JSON.parse(readFileSync(report, 'utf8')) : {};
writeFileSync(report, JSON.stringify({ ...missing, [id]: collected.missing }, null, '\t') + '\n');
console.log(`${id}: ${Object.keys(departments).length} departments, ${Math.round(text.length / 1000)} kB`);
for (const [kind, count] of dropped) console.log(`  left out ${count} x ${kind}`);
