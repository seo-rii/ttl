import type { Path, Profile, Translate } from '#lib/graduation/model.ts';

export function pathNames({ year }: Profile, t: Translate): Record<Path, string> {
	return {
		undecided: year < 2016 ? t('선택 안 함', 'None') : t('미정', 'Undecided'),
		advanced: t('심화전공', 'Advanced major'), minor: t('부전공', 'Minor'), double: t('복수전공', 'Double major'),
		flexible: t('자유융합전공', 'Individually designed major'),
		ai: t('AI 특별지정전공', 'Special major in AI'),
		semiconductor: t('반도체 특별지정전공', 'Special major in semiconductors')
	};
}
