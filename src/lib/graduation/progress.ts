import type { Translate } from './model.ts';
import { outstanding, type Report } from './simulator.ts';

/** How much of the bar each open condition keeps empty, whatever the credits say. */
const HELD_BACK = 0.04;

interface Words {
	/** One sentence, split around its number so that this can roll. */
	headline: { before: string; count?: number; after: string };
	/** The figures below it. They never say more than the headline. */
	detail: string;
	/** For a place with room for a few words only. */
	brief: [label: string, value: string];
	/** What a complete plan still says nothing about, where `detail` is not shown. */
	caveat?: string;
}

/**
 * How far a plan is from the degree, and how to say it. What is in the way is told one thing at a time: credits, then
 * requirements, then the additional program, then requirements whose rules are not known.
 */
export function progressOf(report: Report, t: Translate) {
	const { rows, total, totalTarget, remaining, missingProgram } = report;
	const open = rows.filter(outstanding).length;
	const unknown = rows.filter((row) => row.target === null).length;
	const met = rows.length - open - unknown;
	/** Cards that say "needs a check". A mere question about what is met keeps no plan open: nobody can answer it here. */
	const checks = rows.filter((row) => !outstanding(row) && (row.target === null || row.review?.length)).length;
	const unmet = open + unknown + (missingProgram ? 1 : 0);
	const phase = remaining ? 'credits' : open ? 'requirements' : missingProgram ? 'program' : unknown ? 'unknown' : 'complete';
	const complete = phase === 'complete';

	function words(): Words {
		const double = missingProgram === 'double';
		const plural = (count: number, word: string) => word + (count === 1 ? '' : 's');
		const enough = t(`학점은 ${total}학점으로 다 채웠고, `, `Enough credits (${total}), `);
		const share = t(`요건은 ${rows.length}개 중 ${met}개를 채웠어요`, `${met} of ${rows.length} requirements met`);
		switch (phase) {
			case 'credits': {
				const credits = plural(remaining, 'credit');
				return {
					headline: { before: t('졸업까지 ', ''), count: remaining, after: t('학점 남았어요', ` ${credits} to graduation`) },
					detail: t(`${totalTarget}학점 중 ${total}학점을 들었고, 요건 ${rows.length}개 중 ${met}개를 채웠어요`,
						`${total} of ${totalTarget} credits taken, ${met} of ${rows.length} requirements met`),
					brief: [t('졸업까지', 'To graduation'), t(`${remaining}학점`, `${remaining} ${credits}`)]
				};
			}
			case 'requirements': {
				const left = open + unknown;
				const program = double ? t('. 복수전공도 필요해요', '. A double major is needed too')
					: t('. 추가전공도 정해야 해요', '. The program is still undecided too');
				return {
					headline: { before: t('졸업까지 요건 ', ''), count: left, after: t('개 남았어요', ` ${plural(left, 'requirement')} left`) },
					detail: enough + share + (missingProgram ? program : ''),
					brief: [t('졸업까지', 'Requirements left'), t(`요건 ${left}개`, String(left))]
				};
			}
			case 'program':
				return {
					headline: { before: '', after: double ? t('복수전공이 필요해요', 'Double major needed') : t('추가전공을 정해야 해요', 'Program still undecided') },
					detail: enough + share,
					brief: double ? [t('복수전공', 'Double major'), t('필요', 'needed')] : [t('추가전공', 'Program'), t('미정', 'undecided')]
				};
			case 'unknown':
				return {
					headline: { before: t('확인할 요건이 ', ''), count: checks, after: t('개 있어요', ` ${plural(checks, 'requirement')} to check`) },
					detail: enough + t('나머지 요건도 다 채웠어요', 'all other requirements met'),
					brief: [t('확인할 요건', 'To check'), t(`${checks}개`, String(checks))]
				};
			case 'complete': {
				const count = plural(rows.length, 'requirement');
				return {
					headline: { before: '', after: t('졸업요건을 다 채웠어요', 'All requirements met') },
					// Never longer than the narrowest header, or that would grow at this very moment.
					detail: checks
						? t(`요건 ${rows.length}개를 다 채웠어요. 그중 ${checks}개와 평점, 영어 등은 따로 확인하세요`,
							`${rows.length} ${count} met. Check ${checks} of them, GPA, English etc. separately`)
						: t(`${total}학점으로 요건 ${rows.length}개를 다 채웠어요. 평점, 영어 등은 따로 확인하세요`,
							`${total} credits, ${rows.length} ${count} met. Check GPA, English etc. separately`),
					brief: [t('졸업요건', 'Requirements'), t('완료', 'met')],
					caveat: t(`${checks ? `요건 ${checks}개와 ` : ''}평점, 영어 등은 따로 확인하세요`,
						`Check ${checks ? `${checks} ${plural(checks, 'requirement')}, ` : ''}GPA, English etc. separately`)
				};
			}
		}
	}

	const said = words();
	const { before, count = '', after } = said.headline;
	return {
		complete, met, ...said,
		/** The headline in one piece. */
		sentence: before + count + after,
		/** Of the bar, from 0 to 1. Only a complete plan fills it. */
		value: complete ? 1 : Math.min(total / totalTarget, 1 - HELD_BACK * unmet)
	};
}
