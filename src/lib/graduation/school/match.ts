import type { Course } from '../model.ts';
import type { Match } from './format.ts';

const known = new Map<string, string>();

/** A title without what differs between a list of requirements and a catalog: spaces, signs, and the language of a section. */
export function plain(title: string) {
	let text = known.get(title);
	if (text === undefined) {
		text = title.normalize('NFKC').toLowerCase().replace(/\((영강|외국어강의|영어강의)\)/g, '').replace(/[\s.,·:;‧・&'"()[\]<>-]/g, '');
		known.set(title, text);
	}
	return text;
}

/** SNU puts a letter behind a code when the course changes. */
const bare = (code: string) => (/^[\w]+\.\d+[A-Z]$/.test(code) ? code.slice(0, -1) : code);

export const sameCode = (one: string, other: string) => one === other || bare(one) === bare(other);

export const sameTitle = (one: string, other: string) => plain(one) === plain(other);

/** Whether a course is one of those. With `own`, a title only says so in one of these departments. */
export function fits(course: Course, { types, departments, codes, prefixes, titles }: Match, own?: string[]) {
	const { code, dept, type, title } = course;
	return !!code && ((codes?.some((other) => sameCode(code, other)) ?? false) || (prefixes?.some((start) => code.startsWith(start)) ?? false))
		|| !!titles && (!own || !dept || own.includes(dept)) && titles.some((other) => sameTitle(title, other))
		|| !!(types || departments) && (!types || types.includes(type)) && (!departments || !dept || departments.includes(dept));
}
