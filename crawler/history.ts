/** What the saved catalogs say about each course over the years. */
import type { Lecture } from '../src/lib/core/types.ts';

/** Group, professors, and the title where it is not the course's usual one. */
type Section = [group: string, prof: string | string[], title?: string];

/** The usual title, and the sections of each term, newest first. A term is 263 for 2026_3. */
export type History = [title: string, terms: [term: number, sections: Section[]][]];

/** Research and thesis courses, which every professor offers in every term. */
const LEFT_OUT = ['졸업연구', '개별연구', 'URP', '논문연구'];

/** The most frequent one. The first of those that are equally frequent. */
function mostFrequent(titles: string[]) {
	const counts = new Map<string, number>();
	for (const title of titles) counts.set(title, (counts.get(title) ?? 0) + 1);
	return [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
}

/** Takes each term's courses, and returns the history of every course and the number each former number became. */
export function collectHistory(catalogs: { term: string; data: Lecture[] }[]) {
	const courses = new Map<string, Map<number, Pick<Required<Lecture>, 'group' | 'prof' | 'title'>[]>>();
	const numbers: Record<string, string> = {};
	for (const { term, data } of catalogs) {
		const [year, part] = term.split('_').map(Number);
		const key = (year - 2000) * 10 + part;
		for (const { code, old, group, prof, title } of data as Required<Lecture>[]) {
			if (code.includes('URP')) continue;
			if (old) numbers[old] = code;
			if (!courses.has(code)) courses.set(code, new Map());
			const terms = courses.get(code)!;
			if (!terms.has(key)) terms.set(key, []);
			terms.get(key)!.push({ group, prof, title });
		}
	}

	const history: Record<string, History> = {};
	for (const [code, terms] of courses) {
		const usual = mostFrequent([...terms.values()].flat().map(({ title }) => title));
		if (LEFT_OUT.some((word) => usual.includes(word))) continue;
		history[code] = [
			usual,
			[...terms]
				.sort(([a], [b]) => b - a)
				.map(([term, sections]) => [
					term,
					sections.map(({ group, prof, title }): Section => {
						const names = prof.length === 1 ? prof[0] : prof;
						return title === usual ? [group, names] : [group, names, title];
					})
				])
		];
	}
	return { history, numbers };
}
