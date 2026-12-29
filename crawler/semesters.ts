/**
 * The terms to choose from at a university whose catalogs a crawler has saved, `src/schools/<id>/semesters.json`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultTerm, koreaDate, koreaDay } from '../src/lib/core/terms.ts';
import type { Catalog } from '../src/lib/core/types.ts';

/**
 * Adds the terms just saved to those that are there, as long as their catalogs are, and picks the default among all of them.
 * The day is that of the oldest catalog, so it is true for each.
 */
export function addTerms(id: string, saved: string[], today = koreaDate(), root = '.') {
	const file = join(root, `src/schools/${id}/semesters.json`);
	const catalog = (term: string) => join(root, `static/${id}/ko/result_${term}.json`);
	const before: string[] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).selectable : [];
	const selectable = [...new Set([...before, ...saved])].filter((term) => existsSync(catalog(term))).sort();
	if (!selectable.length) throw new Error('No courses');
	const versions = selectable.map((term) => (JSON.parse(readFileSync(catalog(term), 'utf8')) as Catalog).version);
	const semesters = { selectable, default: defaultTerm(selectable, today), collected: koreaDay(new Date(Math.min(...versions))) };
	writeFileSync(file, JSON.stringify(semesters, null, '\t') + '\n');
	return semesters;
}
