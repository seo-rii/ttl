/** Saves the catalogs of the current terms, and what is made from all catalogs. Runs before each build. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchCatalog } from './crawler/erp.ts';
import { collectHistory } from './crawler/history.ts';
import { fetchLiveCatalog } from './crawler/live.ts';
import { fetchOtlNumbers } from './crawler/otl.ts';
import { reason } from './crawler/retry.ts';
import { koreaDate, resolveTerms } from './src/lib/core/terms.ts';
import { SCHOOL } from './src/schools/build.ts';

if (SCHOOL !== 'kaist') {
	console.log(`${SCHOOL}: its catalogs are not saved before each build`);
	process.exit();
}

/** The ERP does not name this department in a term whose courses were all added by hand. */
const MATH = { ko: '수리과학과', en: 'Department of Mathematical Sciences' };

const read = (/** @type {string} */ path) => JSON.parse(readFileSync(path, 'utf8'));
const write = (/** @type {string} */ path, /** @type {unknown} */ value) => writeFileSync(path, JSON.stringify(value));

/**
 * @param {string} term
 * @param {'ko' | 'en'} lang
 * @param {import('./src/lib/core/types.ts').Catalog} catalog
 */
function saveCatalog(term, lang, { data, version, deptMap }) {
	const added = `static/${lang}/add_${term}.json`;
	const lectures = existsSync(added) ? [...data, ...read(added)] : data;
	write(`static/${lang}/result_${term}.json`, { data: lectures, version, deptMap: { 833: MATH[lang], ...deptMap } });
	console.log(`${term} ${lang}: ${lectures.length} courses`);
}

/** Saves a term in both languages, but only if both are published. Without KAIST, it stays as it is on the site. */
async function saveTerm(/** @type {string} */ term) {
	const both = (/** @type {typeof fetchCatalog} */ from) => Promise.all([from(term, 'ko'), from(term, 'en')]);
	const [ko, en] = await both(fetchCatalog).catch((error) => {
		console.warn(`${term}: KAIST does not answer: ${reason(error)}. Taking the courses from the site`);
		return both(fetchLiveCatalog);
	});
	if (!ko || !en) return false;
	saveCatalog(term, 'ko', ko);
	saveCatalog(term, 'en', en);
	return true;
}

const semesters = await resolveTerms({
	date: koreaDate(),
	isPublished: saveTerm,
	overrides: { terms: process.env.TTL_TERMS, default: process.env.TTL_DEFAULT_TERM }
});
writeFileSync('src/lib/core/semesters.json', JSON.stringify(semesters, null, 4) + '\n');
console.log(`semesters: ${semesters.selectable.join(', ')} (default ${semesters.default})`);

for (const lang of ['ko', 'en']) {
	const terms = readdirSync(`static/${lang}`).flatMap((name) => /^result_(\d+_\d)\.json$/.exec(name)?.[1] ?? []);
	const { history, numbers } = collectHistory(terms.map((term) => ({ term, data: read(`static/${lang}/result_${term}.json`).data })));
	write(`static/${lang}/other.json`, history);
	write(`static/${lang}/oldmap.json`, numbers);
}

// Courses that are no longer on OTL's list keep their number, and without OTL all of them do.
await fetchOtlNumbers().then(
	(numbers) => write('static/otl.json', { ...read('static/otl.json'), ...numbers }),
	(error) => console.warn(`OTL does not answer: ${reason(error)}. Keeping the numbers of its courses`)
);
