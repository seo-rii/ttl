import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import type { Cohort, Condition, Graduation, MajorCredits, Match, Row, Texts } from '../src/lib/graduation/school/format.ts';
import type { Catalog } from '../src/lib/core/types.ts';

const ids = readdirSync('src/schools').filter((id) => existsSync(`src/schools/${id}/graduation.json`));

/** Fails with where it is. */
function shape(where: string, value: object, known: string[]) {
	assert.deepEqual(Object.keys(value).filter((key) => !known.includes(key)), [], `${where}: unknown fields`);
}

function texts(where: string, value: Texts | undefined) {
	assert.ok(value && value.ko.trim() && value.ko === value.ko.trim(), `${where}: no Korean text`);
	shape(where, value, ['ko', 'en']);
	assert.ok(value.en === undefined || value.en.trim(), `${where}: empty English text`);
}

function amount(where: string, value: unknown, nullable = false) {
	assert.ok(value === undefined || nullable && value === null || typeof value === 'number' && value > 0 && value < 300, `${where}: ${value}`);
}

for (const id of ids) {
	test(`the requirements of ${id} are complete and of the known format`, () => {
		const rules: Graduation = JSON.parse(readFileSync(`src/schools/${id}/graduation.json`, 'utf8'));
		const catalogs: Catalog[] = readdirSync(`static/${id}/ko`).filter((file) => /^result_\d{4}_\d\.json$/.test(file))
			.map((file) => JSON.parse(readFileSync(`static/${id}/ko/${file}`, 'utf8')));
		const departments = new Set(catalogs.flatMap((catalog) => Object.values(catalog.deptMap)));
		const types = new Set(catalogs.flatMap((catalog) => catalog.data.map((lecture) => lecture.type)));
		const codes = new Set(catalogs.flatMap((catalog) => catalog.data.map((lecture) => lecture.code)));

		const cited = (where: string, source: string | undefined) => assert.ok(source && Object.hasOwn(rules.sources, source), `${where}: source ${source}`);
		const matches = (where: string, match: Match) => {
			shape(where, match, ['types', 'codes', 'prefixes', 'titles', 'departments']);
			assert.ok(Object.values(match).some((values) => values.length), `${where}: matches nothing`);
			for (const type of match.types ?? []) assert.ok(types.has(type), `${where}: category ${type}`);
			for (const name of match.departments ?? []) assert.ok(departments.has(name), `${where}: department ${name}`);
			for (const text of [match.codes, match.prefixes, match.titles].flatMap((values) => values ?? [])) assert.ok(text.trim(), `${where}: empty text`);
		};
		const checkRows = (where: string, rows: Row[] = []) => {
			assert.equal(new Set(rows.map((row) => row.id)).size, rows.length, `${where}: a row is there twice`);
			for (const row of rows) {
				const at = `${where} ${row.id}`;
				shape(at, row, ['id', 'part', 'label', 'credits', 'courses', 'match', 'equivalents', 'all', 'groups', 'choose', 'also', 'repeat', 'only', 'source', 'page', 'note', 'aside', 'unsure']);
				assert.match(row.id, /^[a-z][a-z0-9-]*$/);
				assert.ok(['general', 'generalTotal', 'required', 'major', 'majorTotal', 'basics', 'other', 'within', 'second'].includes(row.part), at);
				texts(at, row.label);
				cited(at, row.source);
				amount(at, row.credits);
				amount(at, row.courses);
				assert.ok(row.credits || row.courses || row.match || row.all || row.groups || row.note, `${at}: says nothing`);
				if (row.match) matches(at, row.match);
				if (row.equivalents) {
					assert.equal(row.part, 'within', at);
					const codes = row.equivalents.flat();
					assert.equal(new Set(codes).size, codes.length, at);
					assert.ok(row.equivalents.every((group) => group.length > 1), at);
					for (const code of codes) assert.ok(row.match?.codes?.includes(code), at + ' ' + code);
				}
				for (const course of row.all ?? []) assert.ok(course.title.trim(), `${at}: a course without a title`);
				if (row.choose) assert.ok(row.groups && row.choose < row.groups.length, at);
				for (const group of row.groups ?? []) {
					shape(at, group, ['label', 'credits', 'courses', 'areas', 'of', 'also']);
					texts(at, group.label);
					amount(at, group.credits);
					amount(at, group.courses);
					matches(at, group.of);
				}
			}
		};
		const checkConditions = (where: string, conditions: Condition[] = []) => {
			assert.equal(new Set(conditions.map((condition) => condition.id)).size, conditions.length, `${where}: a condition is there twice`);
			for (const condition of conditions) {
				const at = `${where} ${condition.id}`;
				shape(at, condition, ['id', 'label', 'detail', 'source', 'page', 'only', 'none']);
				texts(at, condition.label);
				if (condition.detail) texts(at, condition.detail);
				cited(at, condition.source);
			}
		};
		const checkYears = (where: string, cohorts: Cohort[]) => {
			for (let year = rules.years[0]; year <= rules.years[1]; year++) {
				const now = cohorts.filter(({ from, to }) => from <= year && (to ?? 9999) >= year);
				assert.ok(now.length <= 1, `${where}: ${now.length} cohorts for ${year}`);
			}
		};
		const checkCredits = (where: string, credits: MajorCredits | undefined) => {
			if (!credits) return;
			shape(where, credits, ['major', 'required', 'elective']);
			for (const value of Object.values(credits)) assert.ok(value === null || value >= 0 && value < 300, `${where}: ${value}`);
			if (credits.major != null) assert.ok((credits.required ?? 0) + (credits.elective ?? 0) <= credits.major, `${where}: more than the major`);
		};

		assert.match(rules.checked, /^\d{4}-\d{2}-\d{2}$/);
		for (const [key, source] of Object.entries(rules.sources)) {
			assert.match(source.url, /^https?:\/\/[^\s"'<>]+$/, key);
			assert.ok(source.title.trim(), key);
		}
		for (const type of [...rules.types.major, ...rules.types.required]) assert.ok(types.has(type), `category ${type}`);
		for (const [path, { name }] of Object.entries(rules.paths)) texts(path, name);
		checkYears('common', rules.common);
		for (const [key, { cohorts }] of [['common', { cohorts: rules.common }], ...Object.entries(rules.colleges ?? {})] as const) {
			checkYears(key, cohorts);
			for (const cohort of cohorts) {
				shape(key, cohort, ['from', 'to', 'total', 'rows', 'conditions']);
				amount(key, cohort.total, true);
				checkRows(key, cohort.rows);
				checkConditions(key, cohort.conditions);
			}
		}
		let known = 0;
		let listed = 0;
		for (const [key, department] of Object.entries(rules.departments)) {
			assert.match(key, /^[A-Za-z0-9-]+$/);
			shape(key, department, ['name', 'college', 'catalog', 'secondOnly', 'cohorts']);
			texts(key, department.name);
			for (const name of department.catalog) assert.ok(departments.has(name), `${key}: ${name} is in no catalog`);
			checkYears(key, department.cohorts);
			for (const cohort of department.cohorts) {
				const at = `${key} ${cohort.from}`;
				shape(at, cohort, ['from', 'to', 'total', 'partial', 'noGeneral', 'paths', 'asDouble', 'asMinor', 'rows', 'conditions', 'source', 'page', 'note', 'unsure']);
				cited(at, cohort.source);
				amount(at, cohort.total, true);
				for (const [path, credits] of Object.entries(cohort.paths)) {
					assert.ok(rules.paths[path], `${at}: path ${path}`);
					checkCredits(`${at} ${path}`, credits);
				}
				checkCredits(at, cohort.asDouble);
				checkCredits(at, cohort.asMinor);
				checkRows(at, cohort.rows);
				checkConditions(at, cohort.conditions);
				const required = (cohort.rows ?? []).flatMap((row) => (row.part === 'required' ? row.all ?? [] : []));
				listed += required.length;
				known += required.filter(({ code }) => code && codes.has(code)).length;
			}
		}
		assert.ok(known > listed / 4, `${known} of ${listed} required courses are in the catalogs`);
	});
}
