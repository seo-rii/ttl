import type { School } from '../../schools/school.ts';

/** Common names that do not occur verbatim in the school's name or short name. */
const aliases: Record<string, string[]> = {
	kaist: ['카이스트'],
	yonsei: ['연대'],
	korea: ['고대'],
	gist: ['지스트'],
	konkuk: ['건대'],
	uos: ['시립대'],
	ewha: ['이대'],
	postech: ['포스텍', '포항공대'],
	unist: ['유니스트'],
	koreatech: ['코리아텍']
};

const compact = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s/g, '');

export function matchesSchool(school: Pick<School, 'id' | 'name' | 'shortName'>, query: string): boolean {
	const key = compact(query);
	// IDs are exact so SNU doesn't also select SNUE.
	if (!key || key === school.id) return true;
	const initials = /^[\u1100-\u1112]+$/.test(key);
	const names = [school.name.ko, school.name.en, school.shortName, ...(aliases[school.id] ?? [])];
	return names.some((name) => {
		const text = compact(name);
		// NFKC maps ㄱ to ᄀ. Decompose syllables and drop the vowels and final consonants.
		if (initials) return text.normalize('NFD').replace(/[\u1161-\u11c2]/g, '').startsWith(key);
		// A short Latin abbreviation like KU shouldn't match the middle of Konkuk.
		return /^[a-z]{1,2}$/.test(key) ? text.startsWith(key) : text.includes(key);
	});
}
