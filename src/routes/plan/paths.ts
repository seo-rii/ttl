import { departments, minorPrograms, type Path, type Profile, type Translate } from '#lib/graduation/model.ts';

export function pathNames({ year }: Profile, t: Translate): Record<Path, string> {
	return {
		undecided: year < 2016 ? t('선택 안 함', 'None') : t('미정', 'Undecided'),
		advanced: t('심화전공', 'Advanced major'), minor: t('부전공', 'Minor'), double: t('복수전공', 'Double major'),
		flexible: t('자유융합전공', 'Individually designed major'),
		ai: t('AI 특별지정전공', 'Special major in AI'),
		semiconductor: t('반도체 특별지정전공', 'Special major in semiconductors')
	};
}

/** The profile in a few words: entry, major and program. */
export function describeProfile(profile: Profile, t: Translate) {
	const { year, term, major, path, secondary, minorProgram } = profile;
	const names = pathNames(profile, t);
	const second = minorProgram ? t(minorPrograms[minorProgram].ko, minorPrograms[minorProgram].en) : t(departments[secondary].name, secondary);
	return [
		t(year + (term === 1 ? ' 봄' : ' 가을') + ' 입학', (term === 1 ? 'Spring ' : 'Fall ') + year + ' entry'),
		t(departments[major].name, major),
		path === 'undecided' ? t('추가전공 ' + names.undecided, year < 2016 ? 'No program' : 'Program undecided')
			: path === 'minor' || path === 'double' ? second + ' ' + t(names[path], names[path].toLowerCase()) : names[path]
	];
}
